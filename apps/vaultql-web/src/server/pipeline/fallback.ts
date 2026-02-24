/**
 * VaultQL -- Plan B Fallback
 *
 * Fuzzy-matches incoming NL questions against 7 pre-written demo queries
 * using token overlap scoring. If the LLM-generated SQL fails validation
 * or execution, this provides a known-good fallback so the demo still works.
 *
 * Scoring: normalize to lowercase, split on whitespace, count shared tokens
 * divided by total unique tokens (Jaccard similarity). Threshold: 0.5.
 */

import type { Role } from './rbac.js';
import { getRoleConfig } from './rbac.js';

// -- Types --

export interface FallbackMatch {
  sql: string;
  matched: string;
}

interface DemoQuery {
  question: string;
  sql: string;
  /** Tables referenced by the pre-baked SQL */
  tables: string[];
}

// -- Pre-baked demo queries --
// Each SQL is hand-verified against schema.sql and includes a LIMIT clause.

const DEMO_QUERIES: DemoQuery[] = [
  {
    question: 'How many active members do we have?',
    sql: `SELECT COUNT(*) AS active_member_count FROM members WHERE status = 'active' LIMIT 1;`,
    tables: ['members'],
  },
  {
    question: 'Show me members who joined in the last 12 months',
    sql: [
      'SELECT id, first_name, last_name, email, membership_date, status',
      'FROM members',
      `WHERE membership_date >= date('now', '-12 months')`,
      'ORDER BY membership_date DESC',
      'LIMIT 100;',
    ].join(' '),
    tables: ['members'],
  },
  {
    question: 'What is the total balance across all checking accounts?',
    sql: [
      'SELECT SUM(balance) AS total_checking_balance',
      'FROM accounts',
      `WHERE account_type = 'checking' AND status = 'open'`,
      'LIMIT 1;',
    ].join(' '),
    tables: ['accounts'],
  },
  {
    question: 'Show all delinquent loans with member details',
    sql: [
      'SELECT l.id AS loan_id, l.loan_type, l.current_balance, l.interest_rate,',
      'l.originated_date, m.first_name, m.last_name, m.email',
      'FROM loans l',
      'JOIN members m ON l.member_id = m.id',
      `WHERE l.status = 'delinquent'`,
      'ORDER BY l.current_balance DESC',
      'LIMIT 100;',
    ].join(' '),
    tables: ['loans', 'members'],
  },
  {
    question:
      'Members with 5 or more cash deposits under $10,000 in the last 90 days',
    sql: [
      'SELECT m.id AS member_id, m.first_name, m.last_name,',
      'COUNT(*) AS deposit_count, SUM(t.amount) AS total_deposited',
      'FROM transactions t',
      'JOIN accounts a ON t.account_id = a.id',
      'JOIN members m ON a.member_id = m.id',
      `WHERE t.type = 'deposit'`,
      'AND t.amount < 10000',
      `AND t.transaction_date >= date('now', '-90 days')`,
      'GROUP BY m.id, m.first_name, m.last_name',
      'HAVING COUNT(*) >= 5',
      'ORDER BY deposit_count DESC',
      'LIMIT 100;',
    ].join(' '),
    tables: ['transactions', 'accounts', 'members'],
  },
  {
    question: 'Show all transactions over $10,000 for CTR reporting',
    sql: [
      'SELECT t.id AS transaction_id, t.transaction_date, t.type, t.amount,',
      't.description, a.account_type, m.first_name, m.last_name',
      'FROM transactions t',
      'JOIN accounts a ON t.account_id = a.id',
      'JOIN members m ON a.member_id = m.id',
      'WHERE t.amount >= 10000',
      'ORDER BY t.transaction_date DESC',
      'LIMIT 100;',
    ].join(' '),
    tables: ['transactions', 'accounts', 'members'],
  },
  {
    question: 'Total outstanding loan balance by loan type',
    sql: [
      'SELECT loan_type, COUNT(*) AS loan_count,',
      'SUM(current_balance) AS total_outstanding,',
      'AVG(interest_rate) AS avg_rate',
      'FROM loans',
      `WHERE status = 'active'`,
      'GROUP BY loan_type',
      'ORDER BY total_outstanding DESC',
      'LIMIT 100;',
    ].join(' '),
    tables: ['loans'],
  },
];

// -- Token overlap scoring --

/**
 * Tokenizes a string: lowercase, split on whitespace, strip punctuation.
 * Drops tokens shorter than 2 characters to filter noise.
 */
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

/**
 * Jaccard similarity: |intersection| / |union| of two token sets.
 */
function tokenOverlap(a: string[], b: string[]): number {
  const setA = new Set(a);
  const setB = new Set(b);

  let shared = 0;
  for (const token of setA) {
    if (setB.has(token)) shared++;
  }

  const union = new Set([...setA, ...setB]).size;
  if (union === 0) return 0;

  return shared / union;
}

// -- Exported matcher --

const THRESHOLD = 0.5;

/**
 * Attempts to match a user question against pre-baked demo queries.
 *
 * Returns the best-matching fallback SQL if:
 *   1. Token overlap score exceeds the threshold (0.5)
 *   2. All tables in the pre-baked SQL are allowed for the given role
 *
 * Returns null if no suitable match is found.
 */
export function matchFallback(question: string, role: string): FallbackMatch | null {
  const inputTokens = tokenize(question);
  if (inputTokens.length === 0) return null;

  const roleConfig = getRoleConfig(role as Role);

  let bestScore = 0;
  let bestMatch: DemoQuery | null = null;

  for (const demo of DEMO_QUERIES) {
    // Skip if the role cannot access all tables in this query
    const allowed = demo.tables.every((t) => roleConfig.allowedTables.includes(t));
    if (!allowed) continue;

    const demoTokens = tokenize(demo.question);
    const score = tokenOverlap(inputTokens, demoTokens);

    if (score > bestScore) {
      bestScore = score;
      bestMatch = demo;
    }
  }

  if (bestScore >= THRESHOLD && bestMatch) {
    return { sql: bestMatch.sql, matched: bestMatch.question };
  }

  return null;
}
