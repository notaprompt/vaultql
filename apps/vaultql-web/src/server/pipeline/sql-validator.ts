/**
 * VaultQL — SQL Validator
 *
 * Parses LLM-generated SQL, enforces RBAC table whitelist,
 * injects row filters, and adds LIMIT.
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
  const sql = extractSql(rawSql);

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

  // Extract referenced tables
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

function extractTables(node: any): string[] {
  const tables: string[] = [];

  function walk(obj: any): void {
    if (!obj || typeof obj !== 'object') return;

    if (obj.type === 'table' && obj.table) {
      tables.push(obj.table);
    }
    // FROM clause
    if (Array.isArray(obj.from)) {
      for (const f of obj.from) walk(f);
    }
    if (obj.from && !Array.isArray(obj.from)) walk(obj.from);
    // JOIN
    if (obj.join) {
      if (Array.isArray(obj.join)) {
        for (const j of obj.join) walk(j);
      }
    }
    // Subqueries
    if (obj.expr) walk(obj.expr);
    if (obj.left) walk(obj.left);
    if (obj.right) walk(obj.right);
    if (obj.where) walk(obj.where);
    if (obj.having) walk(obj.having);
    if (Array.isArray(obj.columns)) {
      for (const c of obj.columns) walk(c);
    }
  }

  walk(node);
  return [...new Set(tables)];
}
