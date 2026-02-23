/**
 * VaultQL — Database Initialization
 *
 * Opens SQLite, runs schema, seeds if empty.
 */

import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { seedDatabase } from './seed.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (db) return db;

  db = new Database('vaultql.db');
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  // Run schema
  const schema = readFileSync(join(__dirname, 'schema.sql'), 'utf-8');
  db.exec(schema);

  // Seed if empty
  const count = db.prepare('SELECT COUNT(*) AS n FROM members').get() as { n: number };
  if (count.n === 0) {
    seedDatabase(db);
    console.log('[vaultql] Database seeded with demo data');
  }

  return db;
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}
