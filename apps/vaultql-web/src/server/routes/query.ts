/**
 * VaultQL — NLP-to-SQL Query Route
 *
 * POST /api/query
 * Pipeline: RBAC -> prompt -> ForgeFrame LLM -> validate SQL -> execute -> audit -> respond
 */

import type { FastifyInstance } from 'fastify';
import {
  ForgeFrameRouter,
  OpenAIProvider,
  ProviderRegistry,
  type ConfigStore,
  type KeyStore,
  type Model,
} from '@vaultql/forgeframe';
import { getDb } from '../db/index.js';
import { isValidRole, getRoleConfig } from '../pipeline/rbac.js';
import { adaptSchema } from '../pipeline/schema-adapter.js';
import { buildPrompt } from '../pipeline/prompt-builder.js';
import { validateSql } from '../pipeline/sql-validator.js';
import { executeQuery } from '../pipeline/executor.js';
import { logQuery } from '../pipeline/audit.js';
import { matchFallback } from '../pipeline/fallback.js';

// ── LLM infrastructure (initialized once) ──

const LLM_BASE_URL = process.env.VAULTQL_LLM_BASE_URL || '';
const LLM_API_KEY = process.env.VAULTQL_LLM_API_KEY || '';
const LLM_MODEL = process.env.VAULTQL_LLM_MODEL || '';

const configStore: ConfigStore = {
  read: <T>(_key: string, fallback: T): T => fallback,
  write: () => {},
};

const keyStore: KeyStore = {
  getKey: () => LLM_API_KEY || null,
};

const registry = new ProviderRegistry();
const router = new ForgeFrameRouter({ configStore });

let llmConfigured = false;

if (LLM_BASE_URL && LLM_MODEL) {
  const provider = new OpenAIProvider({
    keyStore,
    baseUrl: LLM_BASE_URL,
    name: 'vaultql-llm',
    keyName: 'vaultql',
    noAuth: !LLM_API_KEY,
  });

  registry.register('openai-compatible', provider);

  const model: Model = {
    id: LLM_MODEL,
    label: LLM_MODEL,
    provider: 'openai-compatible',
    providerType: 'openai-compatible',
    baseUrl: LLM_BASE_URL,
    description: 'VaultQL SQL generation model',
    tier: 'balanced',
  };

  router.loadModels([model]);
  llmConfigured = true;
  console.log(`[vaultql] LLM configured: ${LLM_MODEL} via ${LLM_BASE_URL}`);
}

/**
 * Collects all text_delta events from a ForgeFrame provider stream into a single string.
 */
function collectLlmResponse(
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
  system: string,
  modelId: string,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const emitter = registry.sendMessage('openai-compatible', messages, {
      model: modelId,
      system,
      maxTokens: 512,
      stream: false,
    });

    let text = '';

    emitter.on('text_delta', (evt: { text: string }) => {
      text += evt.text;
    });

    emitter.on('message_stop', () => {
      resolve(text.trim());
    });

    emitter.on('error', (evt: { error: string }) => {
      reject(new Error(evt.error));
    });

    emitter.on('done', () => {
      if (text) resolve(text.trim());
    });
  });
}

// ── Route ──

interface QueryBody {
  question: string;
  role: string;
}

export async function queryRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: QueryBody }>('/api/query', async (request, reply) => {
    const { question, role } = request.body || {};

    if (!question || typeof question !== 'string') {
      reply.status(400);
      return { error: 'Missing or invalid "question" field' };
    }

    if (!role || !isValidRole(role)) {
      reply.status(400);
      return { error: 'Invalid or missing role. Valid roles: aml_analyst, cfo, member_solutions' };
    }

    if (!llmConfigured) {
      reply.status(503);
      return {
        error: 'LLM not configured. Set VAULTQL_LLM_BASE_URL, VAULTQL_LLM_API_KEY, and VAULTQL_LLM_MODEL environment variables.',
      };
    }

    const db = getDb();
    const roleConfig = getRoleConfig(role);

    // 1. Adapt schema: classify intent, select relevant tables, pick few-shot examples
    const adapted = adaptSchema(question, role);
    const { system, messages } = buildPrompt({
      question,
      schema: adapted.annotatedDDL,
      role,
      fewShot: adapted.fewShot,
    });

    // 2. Call LLM via ForgeFrame
    let rawSql: string;
    try {
      const resolved = router.resolveModel(question);
      const modelId = resolved?.modelId || LLM_MODEL;
      rawSql = await collectLlmResponse(messages, system, modelId);
    } catch (e: any) {
      reply.status(502);
      return { error: `LLM error: ${e.message}` };
    }

    if (!rawSql) {
      reply.status(502);
      return { error: 'LLM returned empty response' };
    }

    // 3. Validate SQL against RBAC
    const validation = validateSql(rawSql, roleConfig);
    if (!validation.valid) {
      // Validation failed -- try Plan B fallback before giving up
      const fb = matchFallback(question, role);
      if (fb) {
        let fbResult;
        try {
          fbResult = executeQuery(db, fb.sql);
        } catch {
          // Fallback SQL also failed -- return the original validation error
          logQuery(db, { role, nlQuery: question, generatedSql: rawSql, rowCount: 0 });
          reply.status(422);
          return { error: validation.error, rawSql };
        }

        logQuery(db, {
          role,
          nlQuery: question,
          generatedSql: `[fallback:${fb.matched}] ${fb.sql}`,
          rowCount: fbResult.rowCount,
        });

        return {
          sql: fb.sql,
          columns: fbResult.columns,
          rows: fbResult.rows,
          rowCount: fbResult.rowCount,
          fallback: true,
        };
      }

      logQuery(db, { role, nlQuery: question, generatedSql: rawSql, rowCount: 0 });
      reply.status(422);
      return { error: validation.error, rawSql };
    }

    // 4. Execute
    let result;
    try {
      result = executeQuery(db, validation.sql);
    } catch (e: any) {
      // Execution failed -- try Plan B fallback before giving up
      const fb = matchFallback(question, role);
      if (fb) {
        let fbResult;
        try {
          fbResult = executeQuery(db, fb.sql);
        } catch {
          // Fallback SQL also failed -- return the original execution error
          logQuery(db, { role, nlQuery: question, generatedSql: validation.sql, rowCount: 0 });
          reply.status(500);
          return { error: `Query execution error: ${e.message}`, sql: validation.sql };
        }

        logQuery(db, {
          role,
          nlQuery: question,
          generatedSql: `[fallback:${fb.matched}] ${fb.sql}`,
          rowCount: fbResult.rowCount,
        });

        return {
          sql: fb.sql,
          columns: fbResult.columns,
          rows: fbResult.rows,
          rowCount: fbResult.rowCount,
          fallback: true,
        };
      }

      logQuery(db, { role, nlQuery: question, generatedSql: validation.sql, rowCount: 0 });
      reply.status(500);
      return { error: `Query execution error: ${e.message}`, sql: validation.sql };
    }

    // 5. Audit
    logQuery(db, {
      role,
      nlQuery: question,
      generatedSql: validation.sql,
      rowCount: result.rowCount,
    });

    return {
      sql: validation.sql,
      columns: result.columns,
      rows: result.rows,
      rowCount: result.rowCount,
    };
  });
}
