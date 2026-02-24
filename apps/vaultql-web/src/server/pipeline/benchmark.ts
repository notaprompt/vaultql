/**
 * VaultQL -- Intent Classification Benchmark
 *
 * Loads benchmark queries and validates that classifyIntent() and
 * adaptSchema() produce the expected domain and table set for each
 * question + role combination.
 *
 * Run standalone:  npx tsx apps/vaultql-web/src/server/pipeline/benchmark.ts
 * Or import:       import { runBenchmark } from './benchmark.js';
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyIntent, adaptSchema } from './schema-adapter.js';
import type { IntentDomain } from './schema-adapter.js';
import type { Role } from './rbac.js';

// -- Types --

interface BenchmarkEntry {
  question: string;
  role: Role;
  expectedDomain: IntentDomain;
  expectedTables: string[];
}

interface CaseResult {
  index: number;
  question: string;
  role: Role;
  domainPass: boolean;
  tablesPass: boolean;
  expectedDomain: IntentDomain;
  actualDomain: IntentDomain;
  expectedTables: string[];
  actualTables: string[];
}

export interface BenchmarkResult {
  total: number;
  passed: number;
  failed: number;
  passRate: string;
  cases: CaseResult[];
}

// -- Helpers --

/**
 * Extracts the table names referenced in annotatedDDL by parsing
 * CREATE TABLE statements. This avoids coupling to internal
 * DOMAIN_TABLES structure.
 */
function extractTablesFromDDL(ddl: string): string[] {
  const matches = ddl.matchAll(/CREATE TABLE (\w+)/gi);
  return [...matches].map((m) => m[1]);
}

/**
 * Returns true if every item in `expected` appears in `actual`.
 */
function isSubset(expected: string[], actual: string[]): boolean {
  return expected.every((t) => actual.includes(t));
}

// -- Core --

export function runBenchmark(): BenchmarkResult {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = dirname(__filename);
  const queriesPath = resolve(__dirname, 'benchmark-queries.json');
  const entries: BenchmarkEntry[] = JSON.parse(readFileSync(queriesPath, 'utf-8'));

  const cases: CaseResult[] = [];
  let passed = 0;

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const actualDomain = classifyIntent(entry.question);
    const adapted = adaptSchema(entry.question, entry.role);
    const actualTables = extractTablesFromDDL(adapted.annotatedDDL);

    const domainPass = actualDomain === entry.expectedDomain;
    const tablesPass = isSubset(entry.expectedTables, actualTables);
    const bothPass = domainPass && tablesPass;

    if (bothPass) passed++;

    cases.push({
      index: i + 1,
      question: entry.question,
      role: entry.role,
      domainPass,
      tablesPass,
      expectedDomain: entry.expectedDomain,
      actualDomain,
      expectedTables: entry.expectedTables,
      actualTables,
    });
  }

  return {
    total: entries.length,
    passed,
    failed: entries.length - passed,
    passRate: ((passed / entries.length) * 100).toFixed(1) + '%',
    cases,
  };
}

// -- Standalone runner --

function printResults(result: BenchmarkResult): void {
  const SEP = '-'.repeat(100);
  const HEADER = `${'#'.padEnd(4)} ${'Role'.padEnd(18)} ${'Domain'.padEnd(8)} ${'Tables'.padEnd(8)} ${'Expected'.padEnd(20)} ${'Actual'.padEnd(20)} Question`;

  console.log('\nVaultQL Intent Classification Benchmark');
  console.log(SEP);
  console.log(HEADER);
  console.log(SEP);

  for (const c of result.cases) {
    const domainMark = c.domainPass ? 'PASS' : 'FAIL';
    const tablesMark = c.tablesPass ? 'PASS' : 'FAIL';
    const short = c.question.length > 48 ? c.question.slice(0, 45) + '...' : c.question;

    console.log(
      `${String(c.index).padEnd(4)} ${c.role.padEnd(18)} ${domainMark.padEnd(8)} ${tablesMark.padEnd(8)} ${c.expectedDomain.padEnd(20)} ${c.actualDomain.padEnd(20)} ${short}`
    );

    // Print table mismatch details on failure
    if (!c.tablesPass) {
      const missing = c.expectedTables.filter((t) => !c.actualTables.includes(t));
      console.log(`     -> missing tables: [${missing.join(', ')}]  actual: [${c.actualTables.join(', ')}]`);
    }
  }

  console.log(SEP);
  console.log(
    `Total: ${result.total}  Passed: ${result.passed}  Failed: ${result.failed}  Pass rate: ${result.passRate}`
  );
  console.log('');
}

// Auto-run when executed directly
const isMain =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  (process.argv[1].endsWith('benchmark.ts') || process.argv[1].endsWith('benchmark.js'));

if (isMain) {
  const result = runBenchmark();
  printResults(result);
  process.exit(result.failed > 0 ? 1 : 0);
}
