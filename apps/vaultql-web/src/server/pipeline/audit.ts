/**
 * VaultQL — Audit Logging
 *
 * Records all NLP-to-SQL queries for compliance.
 */

import type Database from 'better-sqlite3';

interface AuditEntry {
  role: string;
  nlQuery: string;
  generatedSql: string;
  rowCount: number;
}

export function logQuery(db: Database.Database, entry: AuditEntry): void {
  db.prepare(
    'INSERT INTO audit_log (user_role, nl_query, generated_sql, row_count) VALUES (?, ?, ?, ?)',
  ).run(entry.role, entry.nlQuery, entry.generatedSql, entry.rowCount);
}

export function getAuditLog(db: Database.Database, limit = 50): unknown[] {
  return db.prepare('SELECT * FROM audit_log ORDER BY timestamp DESC LIMIT ?').all(limit);
}
