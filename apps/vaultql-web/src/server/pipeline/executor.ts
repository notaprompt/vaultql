/**
 * VaultQL — SQL Executor
 *
 * Runs validated SQL against the database.
 */

import type Database from 'better-sqlite3';

export interface QueryResult {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
}

export function executeQuery(db: Database.Database, sql: string): QueryResult {
  const stmt = db.prepare(sql);
  const rows = stmt.all() as Record<string, unknown>[];
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  return {
    columns,
    rows,
    rowCount: rows.length,
  };
}
