# ADR-01: Token Mapping Lifecycle -- Session vs Persistent

**Status:** Accepted  
**Date:** 2026-02-22  
**Amends:** PRD Section 13.1.1  

---

## Context

VaultQL's de-identification pipeline replaces PII with opaque tokens before query text reaches inference (local or external). For example, `"Maria Gonzales"` becomes `MBR_A3F8K2J1` during NLP-to-SQL translation, and the reverse mapping is applied to the final result set before display.

The open question: should the bidirectional mapping `MBR_A3F8K2J1 <-> "Maria Gonzales"` persist across user sessions, or be destroyed when the session ends?

Key tensions:

1. **Multi-turn workflow continuity.** A BSA/AML analyst investigating a single member may work across days -- opening a case Monday, pulling transaction history Tuesday, generating a SAR narrative Wednesday. If tokens reset between sessions, the LLM loses conversational context about which member is under investigation, and the analyst must re-specify the member each time.

2. **Key management burden.** Persistent mappings require encrypted-at-rest storage, access control, rotation schedules, and backup/recovery procedures. Session-scoped mappings reduce the blast radius of a breach to a single active session.

3. **Breach exposure window.** A persistent token store is a high-value target. If compromised, every mapped PII value is exposed. A session-scoped store limits exposure to tokens active at the time of breach.

4. **Regulatory posture.** NCUA examiners and state regulators will ask how PII is protected in the inference pipeline. A clear lifecycle policy with automatic purging is stronger than "we keep it forever."

## Decision

**Default to session-persistent mappings with a configurable Time-To-Live (TTL) and automatic purge.**

Specifically:

- Token mappings persist beyond individual user sessions into a **mapping store** with a default TTL of **7 calendar days** from last access.
- Each access (read or write) to a mapping resets its TTL clock.
- Expired mappings are purged by a background job running every hour.
- Institutions can configure TTL via an admin setting: minimum 1 hour, maximum 90 days.
- A manual purge endpoint allows admins or the user to destroy all mappings for a given user or investigation immediately.
- Mappings are scoped per-user: User A's tokens are never visible to User B, even if both users reference the same member.

## Rationale

1. **Multi-turn workflows are the primary use case.** BSA analysts do not complete investigations in a single sitting. Forcing re-specification of members, accounts, and date ranges on every session restart creates friction that will drive users back to manual SQL or existing BI tools, defeating the product's purpose.

2. **TTL bounds the risk.** A 7-day default means the mapping store contains at most one week of actively-used PII at any time. Inactive investigations auto-purge. This is far better than "persistent forever" and meaningfully better than "session only" for the analyst workflow.

3. **Per-user scoping prevents lateral exposure.** Compromising one user's token store does not reveal another user's investigation targets.

4. **The manual purge satisfies examiner concerns.** Regulators can be shown that (a) PII has a defined lifecycle, (b) automatic purging occurs, and (c) ad-hoc purging is available on demand.

5. **Session-only was rejected** because it breaks the core BSA workflow and forces the analyst into a degraded experience that undermines product value.

## Consequences

### Positive
- Analysts can resume multi-day investigations without friction.
- The TTL mechanism provides a defensible answer to examiner questions about PII retention.
- Per-user scoping limits blast radius of any single credential compromise.

### Negative
- Requires an encrypted-at-rest store for mappings (SQLite with SQLCipher or an encrypted column in the existing better-sqlite3 database).
- Background purge job adds operational complexity (cron-style scheduler in the Node.js process).
- TTL configuration is another admin surface to document and test.

### Risks
- If a user's session token or local credentials are compromised, the attacker can retrieve up to 7 days of that user's token mappings. Mitigation: per-user encryption keys derived from the user's authentication credential, so stealing the database file alone is insufficient.

## Implementation Notes

### Storage Schema

```sql
CREATE TABLE token_mappings (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       TEXT NOT NULL,
  token         TEXT NOT NULL,          -- e.g. MBR_A3F8K2J1
  entity_type   TEXT NOT NULL,          -- e.g. 'member_name', 'ssn', 'account_number'
  plaintext     BLOB NOT NULL,          -- encrypted at rest
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  last_accessed TEXT NOT NULL DEFAULT (datetime('now')),
  ttl_seconds   INTEGER NOT NULL,       -- per-mapping TTL, inherited from institution config
  UNIQUE(user_id, token)
);

CREATE INDEX idx_token_mappings_expiry ON token_mappings(last_accessed, ttl_seconds);
CREATE INDEX idx_token_mappings_lookup ON token_mappings(user_id, token);
```

### Encryption

- The `plaintext` column stores AES-256-GCM encrypted data.
- Encryption key: derive per-user from a master key using HKDF with the `user_id` as context. The master key is stored in the OS keychain (macOS Keychain on Apple Silicon targets).
### Purge Job

```typescript
// Run every 60 minutes via setInterval in the main Fastify process
async function purgeExpiredMappings(db: BetterSqlite3.Database): Promise<number> {
  const result = db.prepare(`
    DELETE FROM token_mappings
    WHERE datetime(last_accessed, '+' || ttl_seconds || ' seconds') < datetime('now')
  `).run();
  return result.changes;
}
```

### API Surface

- `POST /api/v1/tokens/purge` -- admin or user-initiated purge. Accepts optional `user_id` filter (admin only) or purges caller's own mappings.
- TTL configuration: `PUT /api/v1/admin/settings/token-ttl` with body `{ "ttl_seconds": 604800 }`. Validated: min 3600 (1 hour), max 7776000 (90 days).

### Token Format

- Prefix by entity type: `MBR_` (member name), `SSN_` (SSN), `ACT_` (account number), `ADR_` (address).
- Suffix: 8 random alphanumeric characters, generated via `crypto.randomBytes(6).toString('base36').slice(0, 8).toUpperCase()`.
- Collision check against existing active mappings before insertion.

### Migration Path

- v1.0 (MVP): implement with 7-day default, per-user scoping, background purge.
- v1.1: add institution-level TTL configuration in admin UI.
- v1.2: add per-investigation grouping (link related mappings to a case ID for bulk purge).
