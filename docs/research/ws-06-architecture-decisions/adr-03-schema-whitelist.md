# ADR-03: Schema Whitelist Management -- Static vs Dynamic

**Status:** Accepted  
**Date:** 2026-02-22  
**Amends:** PRD Section 13.1.3  

---

## Context

VaultQL generates SQL from natural language queries. The NLP-to-SQL engine needs to know which database tables and columns exist, their types, and their relationships. This metadata is the "schema whitelist" -- the set of tables the system is allowed to query.

The question: how does this whitelist get populated?

**Option A: Static (manual).** An IT admin manually specifies each table, column, and relationship. Pro: maximum control, minimum risk of exposing sensitive tables. Con: onboarding takes days or weeks, requires deep knowledge of the core banking system schema, and must be repeated for every schema change.

**Option B: Dynamic (auto-discover).** The system connects to the database, introspects the schema via `information_schema` or equivalent, and automatically populates the whitelist with all discovered tables. Pro: onboarding in minutes. Con: may expose tables that should not be queryable (audit logs, internal system tables, password hashes, encryption keys).

**Option C: Hybrid.** Auto-discover and propose, but require admin approval before any table is activated.

Credit union core systems (Symitar, Corelation, DNA, etc.) typically have 200-800 tables. Manual specification of even 50 relevant tables with column metadata is a multi-day effort that blocks deployment.

## Decision

**Hybrid: auto-discover with admin approval gate.** Different tiers get different defaults.

Specifically:

1. **Schema Discovery:** On initial setup (and on-demand thereafter), VaultQL connects to the configured database with read-only credentials and introspects all tables, columns, types, foreign keys, and indexes.

2. **Proposal Generation:** Discovered tables are classified into three categories using heuristic rules:
   - **Safe (auto-approve candidate):** Tables matching common core banking patterns (member, account, transaction, loan, share, etc.) that contain no columns with names suggesting sensitive infrastructure data.
   - **Review Required:** Tables that match no known pattern or contain columns with sensitive-sounding names (password, hash, key, token, secret, ssn, tin).
   - **Blocked:** System/infrastructure tables (migration history, job queues, audit logs of VaultQL itself). Auto-excluded, admin can override.

3. **Approval Gate:** No table is queryable until an admin explicitly approves it. The UI presents discovered tables grouped by category with a bulk-approve option for "Safe" tables.

4. **Per-deployment-tier defaults:**
   - **Pilot (single institution, <5 users):** Safe tables are pre-checked for approval but still require a single "Approve All Safe" click. Review Required tables are unchecked.
   - **Production (any institution):** All tables start unchecked. Admin must individually review and approve. Bulk-approve is available but requires typing a confirmation phrase.

5. **Schema Change Detection:** A nightly job (configurable schedule) re-runs discovery and flags new tables, dropped tables, and column changes. New tables enter the proposal queue. Dropped tables are flagged for admin review (auto-deactivated after 7 days if unaddressed).

## Rationale

1. **Pure static is a deployment killer.** Credit unions have small IT teams (often 1-3 people). Asking them to manually enumerate 50+ tables with column metadata before the product can be demoed is a non-starter. The first 15 minutes of onboarding must show value, not a spreadsheet.

2. **Pure dynamic is a security risk.** Auto-whitelisting all discovered tables could expose internal system tables, password stores, or audit logs to query. In a regulated environment, this is unacceptable -- an examiner finding that "any table is queryable" would be a material finding.

3. **Hybrid with heuristic classification** gives the best of both worlds. The system does the heavy lifting (discovery + classification), and the human confirms. Onboarding goes from days to ~30 minutes (review proposals, bulk-approve safe, individually review flagged).

4. **The approval gate is the compliance boundary.** The admin's explicit approval creates an auditable decision point. Examiners can see exactly which tables were approved, by whom, and when.

5. **Schema change detection** prevents drift. Core banking systems get schema updates during vendor upgrades. Without detection, new tables would be invisible to VaultQL (acceptable) and dropped tables would cause query errors (unacceptable).

## Consequences

### Positive
- Onboarding reduced from days to under an hour.
- Clear audit trail of which tables are approved and by whom.
- Schema drift is detected and surfaced automatically.
- Heuristic classification reduces admin cognitive load.

### Negative
- Heuristic classifier must be maintained as new core banking systems are encountered.
- False positives in "Review Required" may frustrate admins (too many flags).
- Requires read-only database credentials with `information_schema` access, which some DBAs may resist.

### Risks
- A heuristic misclassifies a sensitive table as "Safe." Mitigation: the admin must still click approve. The heuristic is a suggestion, not an auto-activation.
- Schema discovery reveals table/column names to VaultQL that the institution considers confidential metadata. Mitigation: discovery results are stored locally, never transmitted externally, and are subject to the same encryption-at-rest as other VaultQL data.

## Implementation Notes

### Discovery Query (PostgreSQL example, most core systems use PostgreSQL or SQL Server)

```sql
SELECT
  t.table_schema,
  t.table_name,
  c.column_name,
  c.data_type,
  c.is_nullable,
  tc.constraint_type,
  kcu.referenced_table_name
FROM information_schema.tables t
JOIN information_schema.columns c
  ON t.table_schema = c.table_schema AND t.table_name = c.table_name
LEFT JOIN information_schema.key_column_usage kcu
  ON c.table_schema = kcu.table_schema
  AND c.table_name = kcu.table_name
  AND c.column_name = kcu.column_name
LEFT JOIN information_schema.table_constraints tc
  ON kcu.constraint_name = tc.constraint_name
WHERE t.table_schema NOT IN ('pg_catalog', 'information_schema')
  AND t.table_type = 'BASE TABLE'
ORDER BY t.table_schema, t.table_name, c.ordinal_position;
```

### Heuristic Classification Rules

```typescript
const SAFE_TABLE_PATTERNS = [
  /^(member|account|transaction|loan|share|certificate|hold|address|phone|email)/i,
  /^(branch|employee|department|product|rate|fee)/i,
  /^(ach|wire|check|card|atm|eft)/i,
];

const SENSITIVE_COLUMN_PATTERNS = [
  /^(password|hash|salt|secret|token|key|pin|ssn|tin|encryption)/i,
  /_(password|hash|salt|secret|token|key|pin)$/i,
];

const BLOCKED_TABLE_PATTERNS = [
  /^(schema_migration|flyway|liquibase|__ef_migration)/i,
  /^(job_queue|background_job|sidekiq|delayed_job)/i,
  /^(vaultql_)/i,  // VaultQL's own tables
];

function classifyTable(
  tableName: string,
  columns: { name: string; type: string }[]
): 'safe' | 'review_required' | 'blocked' {
  if (BLOCKED_TABLE_PATTERNS.some(p => p.test(tableName))) return 'blocked';

  const hasSensitiveColumn = columns.some(c =>
    SENSITIVE_COLUMN_PATTERNS.some(p => p.test(c.name))
  );
  if (hasSensitiveColumn) return 'review_required';

  if (SAFE_TABLE_PATTERNS.some(p => p.test(tableName))) return 'safe';

  return 'review_required'; // default: require review for unknown tables
}
```

### Storage Schema

```sql
CREATE TABLE schema_whitelist (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  table_schema    TEXT NOT NULL,
  table_name      TEXT NOT NULL,
  classification  TEXT NOT NULL CHECK(classification IN ('safe', 'review_required', 'blocked')),
  status          TEXT NOT NULL CHECK(status IN ('proposed', 'approved', 'rejected', 'deactivated')),
  approved_by     TEXT,              -- user_id of approving admin
  approved_at     TEXT,
  discovered_at   TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at    TEXT NOT NULL DEFAULT (datetime('now')),
  column_metadata TEXT NOT NULL,     -- JSON blob of columns, types, constraints
  UNIQUE(table_schema, table_name)
);
```

### Admin UI Flow

1. **Onboarding wizard step 3:** "Review Database Schema"
   - Three collapsible sections: Safe (N tables), Review Required (N tables), Blocked (N tables).
   - Safe section: checkbox list, pre-checked in Pilot tier. "Approve All Safe" button.
   - Review Required section: checkbox list, unchecked. Each table expandable to show columns. Sensitive columns highlighted in amber.
   - Blocked section: collapsed by default. "These tables are excluded. Override if needed."
   - Submit button: "Activate N Selected Tables."

2. **Ongoing management:** Settings > Schema Management. Same UI, plus a "Re-scan" button and a "Pending Changes" badge when the nightly job detects drift.
