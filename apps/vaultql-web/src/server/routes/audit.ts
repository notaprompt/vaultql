/**
 * VaultQL — Audit Log Route
 *
 * GET /api/audit
 * Returns recent audit log entries with optional filtering and pagination.
 */

import type { FastifyInstance } from 'fastify';
import { getDb } from '../db/index.js';

interface AuditQuery {
  limit?: string;
  offset?: string;
  role?: string;
}

export async function auditRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: AuditQuery }>('/api/audit', async (request, reply) => {
    const rawLimit = Number(request.query.limit) || 50;
    const limit = Math.min(Math.max(rawLimit, 1), 200);
    const offset = Math.max(Number(request.query.offset) || 0, 0);
    const role = request.query.role || null;

    const db = getDb();

    let entries: unknown[];
    let total: number;

    if (role) {
      entries = db
        .prepare(
          'SELECT id, timestamp, user_role, nl_query, generated_sql, row_count FROM audit_log WHERE user_role = ? ORDER BY timestamp DESC LIMIT ? OFFSET ?',
        )
        .all(role, limit, offset);

      total = (
        db.prepare('SELECT COUNT(*) AS n FROM audit_log WHERE user_role = ?').get(role) as {
          n: number;
        }
      ).n;
    } else {
      entries = db
        .prepare(
          'SELECT id, timestamp, user_role, nl_query, generated_sql, row_count FROM audit_log ORDER BY timestamp DESC LIMIT ? OFFSET ?',
        )
        .all(limit, offset);

      total = (db.prepare('SELECT COUNT(*) AS n FROM audit_log').get() as { n: number }).n;
    }

    return {
      entries,
      total,
      limit,
      offset,
    };
  });
}
