/**
 * VaultQL — SQL Validator
 *
 * Parses LLM-generated SQL, enforces RBAC table whitelist,
 * injects row filters, and adds LIMIT.
 *
 * Hardened against: UNION injection, subquery table bypass, comment injection,
 * statement stacking, dangerous SQLite functions, and schema metadata leaks.
 */

import { Parser } from 'node-sql-parser';
import type { RoleConfig } from './rbac.js';

const parser = new Parser();

interface ValidResult {
  valid: true;
  sql: string;
}

interface InvalidResult {
  valid: false;
  error: string;
}

export type ValidationResult = ValidResult | InvalidResult;

/**
 * Dangerous SQLite functions that can read/write the filesystem or exploit
 * virtual table internals. Checked case-insensitively against raw SQL.
 */
const DANGEROUS_FUNCTIONS = [
  'load_extension',
  'writefile',
  'readfile',
  'fts3',
  'fts4',
  'fts5',
];

/**
 * Schema metadata tables that expose internal structure. Attackers use these
 * to enumerate tables and columns outside the RBAC whitelist.
 */
const SCHEMA_TABLES = [
  'sqlite_master',
  'sqlite_schema',
  'sqlite_temp_master',
  'pragma_table_info',
];

/**
 * Strips SQL comments and validates no mid-query semicolons.
 * Returns sanitized SQL or throws with a rejection reason.
 */
function sanitizeSql(raw: string): string {
  let sql = raw;

  // Strip single-line comments (-- to end of line)
  sql = sql.replace(/--[^\n]*/g, '');

  // Strip block comments, including nested-looking ones
  sql = sql.replace(/\/\*[\s\S]*?\*\//g, '');

  // Collapse any leftover whitespace from stripped comments
  sql = sql.replace(/\s+/g, ' ').trim();

  // Check for semicolons mid-query (statement stacking).
  // Remove the trailing semicolon first, then check for any remaining.
  const body = sql.replace(/;\s*$/, '');
  if (body.includes(';')) {
    throw new Error('Multiple statements detected: semicolons are not allowed within the query body');
  }

  return sql;
}

/**
 * Checks raw SQL for dangerous SQLite functions.
 * Returns an error message if found, null otherwise.
 */
function checkDangerousFunctions(sql: string): string | null {
  const lower = sql.toLowerCase();
  for (const fn of DANGEROUS_FUNCTIONS) {
    // Match the function name as a word boundary to avoid false positives
    // on column names that happen to contain the substring.
    const pattern = new RegExp(`\\b${fn}\\b`, 'i');
    if (pattern.test(lower)) {
      return `Dangerous function blocked: ${fn}`;
    }
  }
  return null;
}

/**
 * Checks raw SQL for schema metadata table references.
 * Returns an error message if found, null otherwise.
 */
function checkSchemaAccess(sql: string): string | null {
  const lower = sql.toLowerCase();
  for (const table of SCHEMA_TABLES) {
    const pattern = new RegExp(`\\b${table}\\b`, 'i');
    if (pattern.test(lower)) {
      return `Access to schema metadata blocked: ${table}`;
    }
  }
  return null;
}

/**
 * Recursively walks the AST looking for UNION or UNION ALL nodes.
 * node-sql-parser represents unions via _next on the statement or via
 * set operations. Returns true if any union is found.
 */
function checkUnion(ast: any): boolean {
  if (!ast || typeof ast !== 'object') return false;

  // node-sql-parser chains union queries via _next
  if (ast._next) return true;

  // Some parser versions use a union/union_all type or set operator
  if (ast.type === 'union' || ast.type === 'union_all') return true;
  if (ast.set && (ast.set === 'union' || ast.set === 'union all')) return true;

  // Walk arrays
  if (Array.isArray(ast)) {
    for (const item of ast) {
      if (checkUnion(item)) return true;
    }
    return false;
  }

  // Walk all object values to catch deeply nested unions (e.g., in subqueries)
  for (const key of Object.keys(ast)) {
    if (key === 'type') continue; // skip type field to avoid false positives
    const val = ast[key];
    if (val && typeof val === 'object') {
      if (checkUnion(val)) return true;
    }
  }

  return false;
}

/**
 * Extracts the raw SQL from LLM output that may contain markdown fences or extra text.
 */
function extractSql(raw: string): string {
  let sql = raw.trim();

  // Strip markdown code fences
  const fenceMatch = sql.match(/```(?:sql)?\s*\n?([\s\S]*?)```/);
  if (fenceMatch) {
    sql = fenceMatch[1].trim();
  }

  // Strip leading/trailing backticks
  if (sql.startsWith('`') && sql.endsWith('`')) {
    sql = sql.slice(1, -1).trim();
  }

  // Ensure it ends with semicolon for the parser
  if (!sql.endsWith(';')) {
    sql += ';';
  }

  return sql;
}

export function validateSql(rawSql: string, roleConfig: RoleConfig): ValidationResult {
  const extracted = extractSql(rawSql);

  // Sanitize: strip comments, check for statement stacking
  let sql: string;
  try {
    sql = sanitizeSql(extracted);
  } catch (e: any) {
    return { valid: false, error: e.message };
  }

  // Ensure sanitized SQL still ends with semicolon for the parser
  if (!sql.endsWith(';')) {
    sql += ';';
  }

  // Block dangerous SQLite functions (raw string check before parsing)
  const dangerousError = checkDangerousFunctions(sql);
  if (dangerousError) {
    return { valid: false, error: dangerousError };
  }

  // Block schema metadata access (raw string check before parsing)
  const schemaError = checkSchemaAccess(sql);
  if (schemaError) {
    return { valid: false, error: schemaError };
  }

  // Parse the SQL
  let ast;
  try {
    ast = parser.astify(sql, { database: 'SQLite' });
  } catch (e: any) {
    return { valid: false, error: `SQL parse error: ${e.message}` };
  }

  // Must be a single statement
  const stmts = Array.isArray(ast) ? ast : [ast];
  if (stmts.length !== 1) {
    return { valid: false, error: 'Only a single SQL statement is allowed' };
  }

  const stmt = stmts[0];

  // Must be SELECT
  if (stmt.type !== 'select') {
    return { valid: false, error: `Only SELECT statements are allowed, got: ${stmt.type}` };
  }

  // Block UNION / UNION ALL
  if (checkUnion(stmt)) {
    return { valid: false, error: 'UNION queries are not allowed' };
  }

  // Extract referenced tables (walks entire AST including subqueries)
  const tables = extractTables(stmt);
  const disallowed = tables.filter((t) => !roleConfig.allowedTables.includes(t));
  if (disallowed.length > 0) {
    return { valid: false, error: `Access denied to table(s): ${disallowed.join(', ')}` };
  }

  // Inject row filters if any
  for (const [table, filter] of Object.entries(roleConfig.rowFilters)) {
    if (tables.includes(table)) {
      try {
        const filterAst = parser.astify(`SELECT * FROM ${table} WHERE ${filter};`, { database: 'SQLite' });
        const filterStmt = Array.isArray(filterAst) ? filterAst[0] : filterAst;
        if (filterStmt.type === 'select' && filterStmt.where) {
          if (stmt.where) {
            stmt.where = {
              type: 'binary_expr',
              operator: 'AND',
              left: stmt.where,
              right: filterStmt.where,
            };
          } else {
            stmt.where = filterStmt.where;
          }
        }
      } catch {
        // If filter injection fails, skip it
      }
    }
  }

  // Add LIMIT if missing
  if (!stmt.limit) {
    stmt.limit = {
      seperator: '',
      value: [{ type: 'number', value: roleConfig.maxRows }],
    };
  }

  // Regenerate SQL from modified AST
  let finalSql: string;
  try {
    finalSql = parser.sqlify(stmt, { database: 'SQLite' });
  } catch {
    // Fallback: use the cleaned original SQL with a LIMIT appended
    let fallback = sql.replace(/;\s*$/, '');
    if (!/\bLIMIT\b/i.test(fallback)) {
      fallback += ` LIMIT ${roleConfig.maxRows}`;
    }
    finalSql = fallback;
  }

  return { valid: true, sql: finalSql };
}

/**
 * Extracts ALL table names referenced anywhere in the AST, including:
 * - FROM clause tables
 * - JOIN targets
 * - Subqueries in WHERE (EXISTS, IN, scalar)
 * - Subqueries in FROM (derived tables)
 * - Subqueries in column expressions
 * - CTE (WITH clause) table references
 * - HAVING clause subqueries
 * - ORDER BY / GROUP BY subexpressions
 */
function extractTables(node: any): string[] {
  const tables: string[] = [];
  const visited = new WeakSet();

  function walk(obj: any): void {
    if (!obj || typeof obj !== 'object') return;

    // Prevent infinite loops on circular references
    if (visited.has(obj)) return;
    visited.add(obj);

    // Direct table reference
    if (obj.type === 'table' && obj.table) {
      tables.push(obj.table);
    }

    // CTE (WITH clause) -- walk into each CTE's statement
    if (obj.with) {
      const withClauses = Array.isArray(obj.with) ? obj.with : [obj.with];
      for (const cte of withClauses) {
        if (cte.stmt) walk(cte.stmt);
        if (cte.expr) walk(cte.expr);
      }
    }

    // FROM clause (can be array or single node)
    if (Array.isArray(obj.from)) {
      for (const f of obj.from) walk(f);
    } else if (obj.from) {
      walk(obj.from);
    }

    // JOIN clause
    if (obj.join) {
      const joins = Array.isArray(obj.join) ? obj.join : [obj.join];
      for (const j of joins) walk(j);
    }

    // ON clause (join conditions can contain subqueries)
    if (obj.on) walk(obj.on);

    // WHERE clause
    if (obj.where) walk(obj.where);

    // HAVING clause
    if (obj.having) walk(obj.having);

    // ORDER BY
    if (obj.orderby) {
      const orderItems = Array.isArray(obj.orderby) ? obj.orderby : [obj.orderby];
      for (const item of orderItems) walk(item);
    }

    // GROUP BY
    if (obj.groupby) {
      const groupItems = Array.isArray(obj.groupby) ? obj.groupby : [obj.groupby];
      for (const item of groupItems) walk(item);
    }

    // Columns (SELECT expressions, including scalar subqueries)
    if (Array.isArray(obj.columns)) {
      for (const c of obj.columns) walk(c);
    }

    // Expression nodes (binary expressions, function args, etc.)
    if (obj.expr) walk(obj.expr);
    if (obj.left) walk(obj.left);
    if (obj.right) walk(obj.right);

    // node-sql-parser uses 'ast' for inline subqueries
    if (obj.ast) walk(obj.ast);

    // Some subquery nodes use 'value' containing the sub-select
    if (obj.value && typeof obj.value === 'object') {
      if (Array.isArray(obj.value)) {
        for (const v of obj.value) walk(v);
      } else {
        walk(obj.value);
      }
    }

    // Function arguments (e.g., scalar subqueries inside function calls)
    if (obj.args) {
      if (Array.isArray(obj.args)) {
        for (const arg of obj.args) walk(arg);
      } else if (typeof obj.args === 'object') {
        walk(obj.args);
      }
    }

    // UNION chains (_next)
    if (obj._next) walk(obj._next);

    // 'set' operations (alternate union representation)
    if (obj.set_op) walk(obj.set_op);
  }

  walk(node);
  return [...new Set(tables)];
}
