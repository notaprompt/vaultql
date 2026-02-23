/**
 * VaultQL — Role-Based Access Control
 *
 * Defines what each role can see and query.
 */

import type Database from 'better-sqlite3';

export type Role = 'aml_analyst' | 'cfo' | 'member_solutions';

export interface RoleConfig {
  allowedTables: string[];
  columnBlacklist: Record<string, string[]>;
  rowFilters: Record<string, string>;
  maxRows: number;
}

const ROLES: Record<Role, RoleConfig> = {
  aml_analyst: {
    allowedTables: ['members', 'accounts', 'loans', 'transactions', 'audit_log'],
    columnBlacklist: {},
    rowFilters: {},
    maxRows: 10000,
  },
  cfo: {
    allowedTables: ['members', 'accounts', 'loans'],
    columnBlacklist: {
      members: ['ssn_last4'],
    },
    rowFilters: {},
    maxRows: 5000,
  },
  member_solutions: {
    allowedTables: ['members', 'accounts'],
    columnBlacklist: {
      members: ['ssn_last4'],
    },
    rowFilters: {},
    maxRows: 100,
  },
};

const VALID_ROLES = new Set<string>(Object.keys(ROLES));

export function isValidRole(role: string): role is Role {
  return VALID_ROLES.has(role);
}

export function getRoleConfig(role: Role): RoleConfig {
  return ROLES[role];
}

/**
 * Returns filtered CREATE TABLE statements showing only what the role can access.
 */
export function getVisibleSchema(role: Role, db: Database.Database): string {
  const config = ROLES[role];
  const statements: string[] = [];

  for (const table of config.allowedTables) {
    const columns = db.prepare(`PRAGMA table_info(${table})`).all() as {
      name: string;
      type: string;
      notnull: number;
      pk: number;
    }[];

    const blacklist = config.columnBlacklist[table] || [];
    const visibleCols = columns.filter((c) => !blacklist.includes(c.name));

    const colDefs = visibleCols.map((c) => {
      let def = `  ${c.name} ${c.type || 'TEXT'}`;
      if (c.pk) def += ' PRIMARY KEY';
      if (c.notnull && !c.pk) def += ' NOT NULL';
      return def;
    });

    statements.push(`CREATE TABLE ${table} (\n${colDefs.join(',\n')}\n);`);
  }

  return statements.join('\n\n');
}
