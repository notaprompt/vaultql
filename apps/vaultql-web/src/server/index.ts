/**
 * VaultQL — Fastify Server Entry Point
 */

import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { getDb, closeDb } from './db/index.js';
import { healthRoutes } from './routes/health.js';
import { schemaRoutes } from './routes/schema.js';
import { queryRoutes } from './routes/query.js';
import { auditRoutes } from './routes/audit.js';
import { planRoutes } from './routes/plan.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

async function start(): Promise<void> {
  const app = Fastify({ logger: true });

  // CORS for dev
  await app.register(cors, { origin: true });

  // Serve static client build in production
  const clientDist = resolve(__dirname, '../../dist/client');
  if (existsSync(clientDist)) {
    await app.register(fastifyStatic, {
      root: clientDist,
      prefix: '/',
      wildcard: false,
    });

    // SPA fallback: serve index.html for non-API routes
    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith('/api/')) {
        reply.status(404).send({ error: 'Not found' });
      } else {
        reply.sendFile('index.html');
      }
    });
  }

  // Initialize database
  getDb();
  console.log('[vaultql] Database initialized');

  // Register routes
  await app.register(healthRoutes);
  await app.register(schemaRoutes);
  await app.register(queryRoutes);
  await app.register(auditRoutes);
  await app.register(planRoutes);

  // Graceful shutdown
  const shutdown = () => {
    closeDb();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await app.listen({ port: PORT, host: '0.0.0.0' });
  console.log(`[vaultql] Server running on port ${PORT}`);
}

start().catch((err) => {
  console.error('[vaultql] Failed to start:', err);
  process.exit(1);
});
