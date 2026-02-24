/**
 * VaultQL -- Schema Adapter
 *
 * Sits between the user's NL question and the prompt builder.
 * Classifies intent, returns annotated DDL for relevant tables,
 * and selects few-shot NL-to-SQL examples by domain.
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Role } from './rbac.js';
import { getRoleConfig } from './rbac.js';

// -- Types --

export type IntentDomain =
  | 'member_lookup'
  | 'deposit_inquiry'
  | 'loan_status'
  | 'transaction_search'
  | 'bsa_aml'
  | 'regulatory'
  | 'audit'
  | 'card_eft'
  | 'gl'
  | 'loan_transactions';

export interface FewShotExample {
  domain: IntentDomain;
  question: string;
  sql: string;
}

export interface AdaptedSchema {
  domain: IntentDomain;
  annotatedDDL: string;
  fewShot: FewShotExample[];
}

// -- Few-shot bank (loaded once at module level) --

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const bankPath = resolve(__dirname, 'few-shot-bank.json');
const FEW_SHOT_BANK: FewShotExample[] = JSON.parse(readFileSync(bankPath, 'utf-8'));

// -- Domain-to-table mapping --

const DOMAIN_TABLES: Record<IntentDomain, string[]> = {
  member_lookup: ['members', 'accounts'],
  deposit_inquiry: ['members', 'accounts', 'transactions'],
  loan_status: ['members', 'loans'],
  transaction_search: ['accounts', 'transactions'],
  bsa_aml: ['members', 'accounts', 'transactions', 'loans'],
  regulatory: ['members', 'accounts', 'loans'],
  audit: ['audit_log'],
  card_eft: ['accounts', 'transactions'],
  gl: ['accounts', 'transactions'],
  loan_transactions: ['members', 'accounts', 'loans', 'transactions'],
};

// -- Keyword patterns for intent classification --

const INTENT_PATTERNS: { domain: IntentDomain; keywords: RegExp }[] = [
  {
    domain: 'bsa_aml',
    keywords: /\b(structuring|cash deposit|suspicious|sar\b|ctr\b|bsa\b|aml\b|\$10k|under \$10,000|money laundering|large cash|currency transaction)\b/i,
  },
  {
    domain: 'audit',
    keywords: /\b(audit|log\b|history|who queried|query log)\b/i,
  },
  {
    domain: 'loan_transactions',
    keywords: /\b(loan payment|loan repayment)\b/i,
  },
  {
    domain: 'loan_status',
    keywords: /\b(loan|delinquent|mortgage|heloc|default(ed)?|auto loan|personal loan|interest rate|term months|originated|paid.?off)\b/i,
  },
  {
    domain: 'card_eft',
    keywords: /\b(card|debit card|pos\b|eft\b|point of sale|swipe)\b/i,
  },
  {
    domain: 'deposit_inquiry',
    keywords: /\b(balance|deposit|savings|checking|money.?market|cd\b|certificate|account balance|total deposits)\b/i,
  },
  {
    domain: 'gl',
    keywords: /\b(general ledger|gl\b|net flow|account type breakdown|by account type)\b/i,
  },
  {
    domain: 'regulatory',
    keywords: /\b(regulatory|compliance|assets under management|loan.to.deposit|ratio|total assets|capital)\b/i,
  },
  {
    domain: 'transaction_search',
    keywords: /\b(transaction|withdrawal|transfer|purchase|wire|atm|fee|bill pay)\b/i,
  },
  {
    domain: 'member_lookup',
    keywords: /\b(member|joined|active|inactive|suspended|membership|who is|find member)\b/i,
  },
];

// -- Annotated DDL per table --

const ANNOTATED_DDL: Record<string, string> = {
  members: `CREATE TABLE members (
  id INTEGER PRIMARY KEY AUTOINCREMENT, -- Unique member ID
  first_name TEXT NOT NULL, -- Member's first name
  last_name TEXT NOT NULL, -- Member's last name
  email TEXT NOT NULL, -- Contact email address
  phone TEXT NOT NULL, -- Phone number (format: 703-555-1234)
  ssn_last4 TEXT NOT NULL, -- Last 4 digits of SSN (PII, restricted by role)
  date_of_birth TEXT NOT NULL, -- Date of birth (YYYY-MM-DD)
  membership_date TEXT NOT NULL, -- Date the member joined the credit union (YYYY-MM-DD)
  status TEXT NOT NULL DEFAULT 'active' -- Membership status: active, inactive, or suspended
);`,

  accounts: `CREATE TABLE accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, -- Unique account ID
  member_id INTEGER NOT NULL REFERENCES members(id), -- FK to the owning member
  account_type TEXT NOT NULL, -- Type: checking, savings, money_market, or cd
  balance REAL NOT NULL DEFAULT 0, -- Current account balance in USD
  opened_date TEXT NOT NULL, -- Date the account was opened (YYYY-MM-DD)
  status TEXT NOT NULL DEFAULT 'open' -- Account status: open, closed, or frozen
);`,

  loans: `CREATE TABLE loans (
  id INTEGER PRIMARY KEY AUTOINCREMENT, -- Unique loan ID
  member_id INTEGER NOT NULL REFERENCES members(id), -- FK to the borrowing member
  loan_type TEXT NOT NULL, -- Type: auto, mortgage, personal, or heloc
  original_amount REAL NOT NULL, -- Original loan principal in USD
  current_balance REAL NOT NULL, -- Remaining balance owed in USD
  interest_rate REAL NOT NULL, -- Annual interest rate as a percentage (e.g. 5.25)
  term_months INTEGER NOT NULL, -- Loan term length in months
  originated_date TEXT NOT NULL, -- Date the loan was originated (YYYY-MM-DD)
  status TEXT NOT NULL DEFAULT 'active' -- Loan status: active, paid_off, delinquent, or default
);`,

  transactions: `CREATE TABLE transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, -- Unique transaction ID
  account_id INTEGER NOT NULL REFERENCES accounts(id), -- FK to the account
  transaction_date TEXT NOT NULL, -- Date of the transaction (YYYY-MM-DD)
  type TEXT NOT NULL, -- Transaction type: deposit, withdrawal, transfer, payment, or fee
  amount REAL NOT NULL, -- Transaction amount in USD (always positive)
  description TEXT NOT NULL, -- Human-readable description (e.g. "Direct Deposit - Payroll")
  running_balance REAL NOT NULL -- Account balance after this transaction
);`,

  audit_log: `CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, -- Unique audit entry ID
  user_role TEXT NOT NULL, -- Role of the user who ran the query
  nl_query TEXT NOT NULL, -- Original natural language question
  generated_sql TEXT NOT NULL, -- SQL that was generated and executed
  row_count INTEGER NOT NULL DEFAULT 0, -- Number of rows returned
  timestamp TEXT NOT NULL DEFAULT (datetime('now')) -- When the query was executed (ISO 8601)
);`,
};

// -- Exported functions --

/**
 * Classifies a natural language question into an intent domain
 * using keyword matching. Falls back to member_lookup.
 */
export function classifyIntent(question: string): IntentDomain {
  for (const { domain, keywords } of INTENT_PATTERNS) {
    if (keywords.test(question)) {
      return domain;
    }
  }
  return 'member_lookup';
}

/**
 * Returns annotated CREATE TABLE DDL for the given tables.
 * Each column includes a plain-English comment.
 */
export function getAnnotatedDDL(tables: string[]): string {
  return tables
    .filter((t) => t in ANNOTATED_DDL)
    .map((t) => ANNOTATED_DDL[t])
    .join('\n\n');
}

/**
 * Selects few-shot NL-to-SQL examples for a given domain.
 * Returns up to `count` examples from the bank.
 */
export function selectFewShot(domain: IntentDomain, count: number): FewShotExample[] {
  return FEW_SHOT_BANK.filter((ex) => ex.domain === domain).slice(0, count);
}

/**
 * Main entry point. Classifies intent, determines relevant tables
 * (intersected with the role's allowed tables), and returns annotated
 * DDL plus few-shot examples.
 */
export function adaptSchema(question: string, role: Role): AdaptedSchema {
  const domain = classifyIntent(question);
  const roleConfig = getRoleConfig(role);

  // Determine tables for this domain, fall back to all role-visible tables
  const domainTables = DOMAIN_TABLES[domain] ?? roleConfig.allowedTables;

  // Intersect with role's allowed tables
  const tables = domainTables.filter((t) => roleConfig.allowedTables.includes(t));

  // If intersection is empty (role can't see any domain tables), use all allowed
  const finalTables = tables.length > 0 ? tables : roleConfig.allowedTables;

  const annotatedDDL = getAnnotatedDDL(finalTables);
  const fewShot = selectFewShot(domain, 5);

  return { domain, annotatedDDL, fewShot };
}
