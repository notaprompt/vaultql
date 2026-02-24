/**
 * VaultQL -- Query Plan Route
 *
 * POST /api/query/plan
 * Returns an interpretation of the user's question without calling the LLM,
 * so the user can review and confirm before SQL generation.
 */

import type { FastifyInstance } from 'fastify';
import { adaptSchema } from '../pipeline/schema-adapter.js';
import type { IntentDomain } from '../pipeline/schema-adapter.js';
import { isValidRole } from '../pipeline/rbac.js';

// -- Domain descriptions for building the interpretation string --

const DOMAIN_DESCRIPTIONS: Record<IntentDomain, string> = {
  member_lookup: 'look up member information and demographics',
  deposit_inquiry: 'check account balances and deposit activity',
  loan_status: 'review loan portfolios and payment status',
  transaction_search: 'search through transaction records',
  bsa_aml: 'analyze transaction patterns for BSA/AML compliance',
  regulatory: 'pull regulatory and compliance metrics',
  audit: 'review the audit trail of past queries',
  card_eft: 'examine card and electronic fund transfers',
  gl: 'aggregate general ledger data',
  loan_transactions: 'trace loan payment activity',
};

const ROLE_NAMES: Record<string, string> = {
  aml_analyst: 'AML Analyst',
  cfo: 'CFO',
  member_solutions: 'Member Solutions',
};

/**
 * Extracts a simplified field list from annotated DDL by parsing
 * column names and their inline comments.
 */
function extractFields(ddl: string): string[] {
  const fields: string[] = [];
  const lines = ddl.split('\n');
  for (const line of lines) {
    const match = line.match(/^\s+(\w+)\s+\w+.*?--\s*(.+)$/);
    if (match && match[1] !== 'id') {
      fields.push(match[2].trim());
    }
  }
  return fields;
}

/**
 * Joins a list of strings with commas and "and" before the last item.
 */
function joinWithAnd(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
}

// -- Route --

interface PlanBody {
  question: string;
  role: string;
}

export async function planRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: PlanBody }>('/api/query/plan', async (request, reply) => {
    const { question, role } = request.body || {};

    if (!question || typeof question !== 'string') {
      reply.status(400);
      return { error: 'Missing or invalid "question" field' };
    }

    if (!role || !isValidRole(role)) {
      reply.status(400);
      return { error: 'Invalid or missing role. Valid roles: aml_analyst, cfo, member_solutions' };
    }

    const adapted = adaptSchema(question, role);
    const { domain, annotatedDDL } = adapted;

    // Extract table names from the DDL (CREATE TABLE <name>)
    const tableMatches = annotatedDDL.matchAll(/CREATE TABLE (\w+)/g);
    const tables = [...tableMatches].map((m) => m[1]);

    const fields = extractFields(annotatedDDL);

    const roleName = ROLE_NAMES[role] || role;
    const tableNames = joinWithAnd(tables);

    const interpretation = `I'll ${DOMAIN_DESCRIPTIONS[domain]} using data from ${tableNames}. As ${roleName}, you have access to these fields. Review the details below and confirm when ready, or edit your question to refine.`;

    return {
      domain,
      tables,
      fields,
      interpretation,
    };
  });
}
