# WS-02: Token Mapping Specification

> Generation, storage, lifecycle, and encryption of PII replacement tokens

## Overview

When the de-identification pipeline detects PII, it replaces each PII value with a **token** -- a surrogate string that preserves referential integrity without exposing the underlying data. The token mapping system must ensure:

1. **Consistency**: Same PII value always maps to same token within a session
2. **Isolation**: Token mappings from one session cannot leak to another
3. **Reversibility**: Authorized re-identification can resolve tokens back to PII
4. **Security**: Token vault is encrypted at rest and in transit within the application
5. **Purgeability**: Token mappings can be destroyed on session end or on demand

## Token Format

```
[ENTITY_TYPE_N]
```

Where:
- `ENTITY_TYPE` is the PII category (e.g., PERSON, SSN, DOB, ACCT, PHONE, EMAIL, BRANCH, ADDRESS, AMOUNT, DATE)
- `N` is a monotonically increasing counter per entity type within the session

Examples:
```
Maria Gonzales      -> [PERSON_1]
John Smith-Davis    -> [PERSON_2]
123-45-6789         -> [SSN_1]
03/15/1987          -> [DOB_1]
00123456            -> [ACCT_1]
Locust Grove branch -> [BRANCH_1]
last Tuesday        -> [DATE_1]
$9,850.00           -> [AMOUNT_1]
```

### Design Decisions

**Why bracket notation?** Tokens must be unambiguously distinguishable from natural language. Bracket notation with uppercase entity types is unlikely to appear in analyst queries or SQL result text. The LLM can also learn to handle bracketed tokens as placeholders.

**Why not UUIDs?** UUIDs (e.g., `a1b2c3d4-...`) are opaque and make debugging difficult. Typed tokens (`[PERSON_1]`) are human-readable, which helps analysts understand what was redacted and enables the LLM to reason about entity types in SQL generation.

**Why not hashing?** Hash-based tokens (e.g., `SHA256(value)[:8]`) are deterministic across sessions, which creates a cross-session correlation risk. An attacker who knows a member's name could compute the hash and search for it across session logs.

## Token Generation

```python
class TokenGenerator:
    def __init__(self):
        self._counters: dict[str, int] = {}
        self._value_to_token: dict[str, str] = {}
        self._token_to_value: dict[str, str] = {}

    def get_or_create(self, pii_value: str, entity_type: str) -> str:
        # Normalize: strip whitespace, lowercase for lookup (preserve original for storage)
        key = f"{entity_type}:{pii_value.strip().lower()}"

        if key in self._value_to_token:
            return self._value_to_token[key]

        # Increment counter for this entity type
        type_prefix = ENTITY_TYPE_MAP.get(entity_type, "PII")
        count = self._counters.get(type_prefix, 0) + 1
        self._counters[type_prefix] = count

        token = f"[{type_prefix}_{count}]"
        self._value_to_token[key] = token
        self._token_to_value[token] = pii_value.strip()  # Store original case

        return token
```

### Entity Type Mapping

| Detection Entity | Token Prefix | Example |
|-----------------|-------------|---------|
| FULL_NAME | PERSON | [PERSON_1] |
| SSN_FULL | SSN | [SSN_1] |
| SSN_PARTIAL | SSN_LAST4 | [SSN_LAST4_1] |
| DOB | DOB | [DOB_1] |
| ACCOUNT_ID | ACCT | [ACCT_1] |
| STREET_ADDRESS | ADDR | [ADDR_1] |
| CITY_STATE | CITY | [CITY_1] |
| PHONE | PHONE | [PHONE_1] |
| EMAIL | EMAIL | [EMAIL_1] |
| BRANCH_NAME | BRANCH | [BRANCH_1] |
| CARD_NUMBER | CARD | [CARD_1] |
| TEMPORAL | DATE | [DATE_1] |
| AMOUNT | AMOUNT | [AMOUNT_1] |
| EMPLOYER | ORG | [ORG_1] |

## Storage Architecture

### Session-Scoped Vault

Each query session gets an isolated token vault. The vault is an in-memory data structure backed by encrypted persistence.

```
Session Vault
+----------------------------------------------+
| session_id: UUID                             |
| created_at: timestamp                        |
| expires_at: timestamp (session_ttl)          |
| encryption_key: derived from device keychain |
|                                              |
| mappings: {                                  |
|   "[PERSON_1]": {                            |
|     value: "Maria Gonzales",                 |
|     entity_type: "FULL_NAME",                |
|     detected_at: timestamp,                  |
|     source: "ner",                           |
|     confidence: 0.97                         |
|   },                                         |
|   "[SSN_1]": { ... },                        |
|   ...                                        |
| }                                            |
+----------------------------------------------+
```

### Persistence Layer

Token mappings persist for the duration of the session to support:
- Multi-turn queries (analyst asks follow-up questions referencing same entities)
- Result pagination (same token used across paginated result sets)
- Audit trail (which PII was accessed, by whom, when)

**Storage backend**: SQLite (via better-sqlite3, already in VaultQL stack) with encrypted columns.

```sql
CREATE TABLE token_sessions (
    session_id TEXT PRIMARY KEY,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    encryption_key_ref TEXT NOT NULL  -- reference to keychain entry, NOT the key itself
);

CREATE TABLE token_mappings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL REFERENCES token_sessions(session_id),
    token TEXT NOT NULL,
    encrypted_value BLOB NOT NULL,     -- AES-256-GCM encrypted PII value
    entity_type TEXT NOT NULL,
    detected_at INTEGER NOT NULL,
    source TEXT NOT NULL,               -- "regex", "ner", "gliner"
    confidence REAL NOT NULL,
    UNIQUE(session_id, token)
);

CREATE INDEX idx_token_mappings_session ON token_mappings(session_id);
```

## Encryption

### At Rest

- **Algorithm**: AES-256-GCM (authenticated encryption)
- **Key derivation**: Session-specific key derived from device keychain master key + session_id using HKDF-SHA256
- **IV**: Random 12-byte nonce per encryption operation (stored with ciphertext)
- **Tag**: 16-byte authentication tag (stored with ciphertext)

```python
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
import os

def derive_session_key(master_key: bytes, session_id: str) -> bytes:
    hkdf = HKDF(
        algorithm=hashes.SHA256(),
        length=32,
        salt=session_id.encode(),
        info=b"vaultql-token-vault"
    )
    return hkdf.derive(master_key)

def encrypt_value(key: bytes, plaintext: str) -> bytes:
    aesgcm = AESGCM(key)
    nonce = os.urandom(12)
    ciphertext = aesgcm.encrypt(nonce, plaintext.encode(), None)
    return nonce + ciphertext  # 12 bytes nonce + ciphertext + 16 bytes tag

def decrypt_value(key: bytes, data: bytes) -> str:
    aesgcm = AESGCM(key)
    nonce = data[:12]
    ciphertext = data[12:]
    return aesgcm.decrypt(nonce, ciphertext, None).decode()
```

### In Memory

- Token mappings are held in Python dictionaries during active sessions
- Memory is not swapped to disk (use `mlock` on supported platforms, or accept risk on macOS where swap is already encrypted by FileVault)
- On session end, in-memory mappings are explicitly zeroed before deallocation

## Lifecycle Management

### Session Lifecycle

```
1. SESSION_START
   - Analyst initiates a query
   - New session_id generated (UUID v4)
   - Session key derived from device keychain
   - Empty token vault created
   - expires_at = now + SESSION_TTL

2. ACTIVE
   - Token mappings created as PII is detected
   - Same PII value reuses existing token (consistency)
   - Re-identification uses vault for RBAC-gated resolution

3. SESSION_END (explicit)
   - Analyst closes query session or starts new one
   - Token mappings moved to audit log (encrypted, separate key)
   - Active vault purged

4. SESSION_EXPIRE (implicit)
   - expires_at reached without activity
   - Same as SESSION_END but logged as timeout
```

### TTL Configuration

| Parameter | Default | Range | Notes |
|-----------|---------|-------|-------|
| SESSION_TTL | 30 minutes | 5min - 4hr | Idle timeout before automatic purge |
| AUDIT_RETENTION | 90 days | 30-365 days | How long audit entries are kept |
| MAX_TOKENS_PER_SESSION | 500 | 50-2000 | Safety cap to prevent memory exhaustion |

### Purge Procedures

**Session purge** (on session end/expire):
1. Encrypt mapping snapshot to audit log
2. Delete all rows from `token_mappings` for the session
3. Delete session row from `token_sessions`
4. Zero in-memory mapping dictionaries
5. Destroy derived session key

**Full purge** (on analyst request or admin action):
1. Execute session purge for all active sessions
2. Vacuum SQLite database to reclaim space
3. Destroy and regenerate device keychain entry
4. Log purge event to immutable audit log

**Audit log purge** (scheduled, based on AUDIT_RETENTION):
1. Delete audit entries older than retention period
2. Vacuum audit database
3. Log retention purge event

## Cross-Session Behavior

**Tokens are NOT persistent across sessions.** If an analyst queries "Maria Gonzales" in Session A and again in Session B:
- Session A: "Maria Gonzales" -> [PERSON_1]
- Session B: "Maria Gonzales" -> [PERSON_1] (counter resets, same token by coincidence, NOT by reference)

This is a deliberate security choice. Cross-session token persistence would enable:
- Token correlation attacks (observing which sessions reference the same entities)
- Token accumulation (building a mapping table over many sessions)

### Exception: Persistent Aliases (Post-MVP)


## Integration Points

### With Detection Engine

```python
# Detection engine calls token mapper for each detected span
for span in detected_spans:
    token = token_generator.get_or_create(span.value, span.entity_type)
    span.replacement = token
```

### With Re-Identification Engine

```python
# Re-ID engine resolves tokens based on RBAC permissions
for token in tokens_in_output:
    if rbac.can_view(role, token.entity_type):
        resolved = token_vault.decrypt(session_id, token.text)
        output = output.replace(token.text, resolved)
```

### With SQL Executor

```python
# SQL executor resolves tokens in generated SQL before execution
for token in tokens_in_sql:
    resolved = token_vault.decrypt(session_id, token.text)
    sql = sql.replace(token.text, db.escape(resolved))  # parameterized query
```

### With Audit Logger

```python
# Every token operation is logged
audit.log(
    event="token_created" | "token_resolved" | "token_purged",
    session_id=session_id,
    token=token_text,
    entity_type=entity_type,
    role=requesting_role,       # for resolution events
    timestamp=now()
)
# NOTE: Audit log stores token text and entity type, NEVER the raw PII value
```

