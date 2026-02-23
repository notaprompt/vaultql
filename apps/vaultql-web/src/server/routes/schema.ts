/**
 * VaultQL — Schema Introspection Route
 */

import type { FastifyInstance } from 'fastify';
import { getDb } from '../db/index.js';
import { isValidRole, getVisibleSchema } from '../pipeline/rbac.js';

export async function schemaRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: { role?: string } }>('/api/schema', async (request, reply) => {
    const role = request.query.role;

    if (!role || !isValidRole(role)) {
      reply.status(400);
      return { error: 'Invalid or missing role. Valid roles: aml_analyst, cfo, member_solutions' };
    }

    const db = getDb();
    const schema = getVisibleSchema(role, db);
    return { role, schema };
  });
}
