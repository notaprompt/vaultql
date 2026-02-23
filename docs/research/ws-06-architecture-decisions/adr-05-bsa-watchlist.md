# ADR-05: BSA Watchlist Source and Integration

**Status:** Accepted  
**Date:** 2026-02-22  
**Amends:** PRD Section 13.1.5  

---

## Context

VaultQL's BSA/AML module includes watchlist screening: checking member names, transaction counterparties, and beneficiaries against government and institution-maintained lists of sanctioned, blocked, or suspicious entities.

Three categories of watchlists exist:

1. **OFAC SDN (Specially Designated Nationals and Blocked Persons List)**
   - Published by the U.S. Treasury's Office of Foreign Assets Control.
   - Freely available as XML/CSV/JSON downloads.
   - Updated frequently (multiple times per week).
   - Screening against OFAC SDN is **mandatory** for all U.S. financial institutions.

2. **FinCEN 314(a)**
   - Distributed by FinCEN to financial institutions under Section 314(a) of the USA PATRIOT Act.
   - **Restricted distribution.** Institutions receive the list via secure portal (FinCEN Secure Information Sharing System). Lists must not be shared, stored beyond the required matching period, or disclosed.
   - Matching is event-driven: FinCEN sends a batch, institution has 14 days to respond with matches.
   - Cannot be cached indefinitely or pre-loaded in bulk.

3. **Internal watchlists**
   - Institution-maintained lists of members, accounts, or counterparties flagged by internal investigations.
   - Format varies wildly per institution (spreadsheets, core system flags, compliance software exports).
   - No standard schema.

The open questions:
- Which lists should VaultQL support in MVP?
- Should list data be stored as a local copy refreshed on a schedule, or queried at runtime via API?
- How does air-gap mode affect watchlist freshness?

## Decision

**MVP: OFAC SDN only, stored as a local copy with scheduled refresh. FinCEN 314(a) and internal lists deferred to v1.1+.**

Specifically:

### MVP Scope (v1.0)

1. **OFAC SDN only.** This is the universal, mandatory screening requirement. Every credit union must do it. The data is freely available with no access restrictions.

2. **Local copy, scheduled refresh:**
   - On initial setup, VaultQL downloads the OFAC SDN list from Treasury's public endpoint.
   - A scheduled job refreshes the local copy daily (configurable: hourly to weekly).
   - The local copy is stored in a dedicated SQLite table, indexed for fast fuzzy matching.
   - In air-gap mode, the local copy persists indefinitely. A manual import mechanism allows admins to update via USB/file transfer.

3. **No runtime API calls for screening.** All matching is performed against the local copy. This ensures screening works in air-gap environments and eliminates latency from external API calls during query execution.

### Post-MVP (v1.1+)

4. **FinCEN 314(a)** -- manual batch import. The BSA officer downloads the 314(a) list from FinCEN's secure portal, uploads it to VaultQL via a dedicated import UI. VaultQL runs the match, produces the response report, and **purges the 314(a) data after the 14-day response window** (enforced by the system, not discretionary). This respects FinCEN's data handling restrictions.

5. **Internal watchlists** -- CSV/JSON import with configurable schema mapping. The admin maps columns from their export to VaultQL's standard fields (name, date_of_birth, account_number, reason_code).

## Rationale

1. **OFAC SDN is the right MVP scope.** It is mandatory, freely available, and standardized. Supporting it alone covers the core compliance screening requirement. FinCEN 314(a) has restricted distribution and handling requirements that add implementation complexity without broadening the addressable market (every institution already does OFAC; 314(a) is a narrower workflow).

2. **Local copy over runtime API** because:
   - Air-gap deployments cannot call external APIs.
   - Screening latency must be predictable (local SQLite query: <10ms; API call: 100-500ms).
   - The OFAC SDN list is small enough to store locally (~15,000 entries, ~5MB parsed).
   - Treasury's download endpoint has no rate limits for public access.

3. **Scheduled refresh with air-gap fallback** balances freshness with availability. In connected mode, the list updates daily. In air-gap mode, the admin can update manually. The system tracks list staleness and warns when the local copy is older than a configurable threshold (default: 7 days).

4. **FinCEN 314(a) deferred** because it requires a fundamentally different workflow (event-driven batch, not persistent screening) and has strict data purge requirements. Building it right takes additional design work. Building it wrong creates regulatory risk.

5. **Internal watchlists deferred** because there is no standard format. MVP should not try to solve the "import from any compliance system" problem. After deploying to 3-5 institutions, patterns will emerge that inform a practical import specification.

## Consequences

### Positive
- MVP covers the universal, mandatory screening requirement.
- Air-gap compatible from day one.
- Fast screening (local SQLite, no network dependency).
- Small implementation surface (one list source, one refresh mechanism).

### Negative
- Institutions that rely heavily on 314(a) or internal lists cannot use VaultQL for those workflows at launch.
- Local copy can be stale if refresh fails silently. Must surface staleness prominently.

### Risks
- OFAC changes their download format or endpoint. Mitigation: the parser is isolated behind an adapter interface; format changes require updating only the parser, not the matching engine.
- An institution operates under the assumption that VaultQL handles 314(a) screening because it "does BSA." Mitigation: clear documentation and onboarding messaging that MVP covers OFAC SDN only. The 314(a) gap must be explicitly communicated during sales.

## Implementation Notes

### OFAC SDN Data Source

**Primary endpoint:** Treasury publishes the SDN list in multiple formats.

- XML (most complete): `https://www.treasury.gov/ofac/downloads/sdn.xml`
- CSV (simpler): `https://www.treasury.gov/ofac/downloads/sdn.csv` + `add.csv` (addresses) + `alt.csv` (alternate names)
- JSON (via sanctions list service): available but less stable.

**Recommended: CSV format** (sdn.csv + add.csv + alt.csv). Reasons:
- Simpler to parse than XML.
- Smaller download size.
- Three files cover all needed data: primary names, addresses, and alternate names/aliases.

### Storage Schema

```sql
CREATE TABLE ofac_sdn (
  id              INTEGER PRIMARY KEY,
  ent_num         INTEGER NOT NULL,        -- OFAC entity number
  sdn_name        TEXT NOT NULL,           -- primary name
  sdn_type        TEXT,                    -- 'individual', 'entity', 'vessel', 'aircraft'
  program         TEXT,                    -- sanctions program (e.g., 'SDGT', 'IRAN')
  title           TEXT,
  remarks         TEXT,
  last_updated    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE ofac_sdn_alt (
  id              INTEGER PRIMARY KEY,
  ent_num         INTEGER NOT NULL,        -- FK to ofac_sdn.ent_num
  alt_num         INTEGER NOT NULL,
  alt_type        TEXT,                    -- 'aka', 'fka', 'nka'
  alt_name        TEXT NOT NULL,
  FOREIGN KEY (ent_num) REFERENCES ofac_sdn(ent_num)
);

CREATE TABLE ofac_sdn_address (
  id              INTEGER PRIMARY KEY,
  ent_num         INTEGER NOT NULL,        -- FK to ofac_sdn.ent_num
  address         TEXT,
  city            TEXT,
  state           TEXT,
  zip             TEXT,
  country         TEXT,
  FOREIGN KEY (ent_num) REFERENCES ofac_sdn(ent_num)
);

CREATE INDEX idx_sdn_name ON ofac_sdn(sdn_name COLLATE NOCASE);
CREATE INDEX idx_sdn_alt_name ON ofac_sdn_alt(alt_name COLLATE NOCASE);
CREATE INDEX idx_sdn_ent ON ofac_sdn(ent_num);

-- Metadata table for tracking freshness
CREATE TABLE watchlist_metadata (
  list_id         TEXT PRIMARY KEY,        -- e.g., 'ofac_sdn'
  last_refresh    TEXT NOT NULL,
  record_count    INTEGER NOT NULL,
  source_hash     TEXT NOT NULL,           -- SHA-256 of downloaded file for change detection
  stale_threshold_hours INTEGER NOT NULL DEFAULT 168  -- 7 days
);
```

### Refresh Job

```typescript
import { createHash } from 'crypto';

interface RefreshResult {
  updated: boolean;
  recordCount: number;
  sourceHash: string;
}

async function refreshOFACSDN(db: Database): Promise<RefreshResult> {
  const SDN_URL = 'https://www.treasury.gov/ofac/downloads/sdn.csv';
  const ALT_URL = 'https://www.treasury.gov/ofac/downloads/alt.csv';
  const ADD_URL = 'https://www.treasury.gov/ofac/downloads/add.csv';

  // Download all three files
  const [sdnCsv, altCsv, addCsv] = await Promise.all([
    fetch(SDN_URL).then(r => r.text()),
    fetch(ALT_URL).then(r => r.text()),
    fetch(ADD_URL).then(r => r.text()),
  ]);

  // Check if content changed
  const sourceHash = createHash('sha256')
    .update(sdnCsv + altCsv + addCsv)
    .digest('hex');

  const existing = db.prepare(
    "SELECT source_hash FROM watchlist_metadata WHERE list_id = 'ofac_sdn'"
  ).get() as { source_hash: string } | undefined;

  if (existing?.source_hash === sourceHash) {
    // Update last_refresh timestamp even if content unchanged
    db.prepare(
      "UPDATE watchlist_metadata SET last_refresh = datetime('now') WHERE list_id = 'ofac_sdn'"
    ).run();
    return { updated: false, recordCount: 0, sourceHash };
  }

  // Parse and reload (within a transaction)
  const reload = db.transaction(() => {
    db.prepare('DELETE FROM ofac_sdn_address').run();
    db.prepare('DELETE FROM ofac_sdn_alt').run();
    db.prepare('DELETE FROM ofac_sdn').run();

    const sdnCount = parseAndInsertSDN(db, sdnCsv);
    parseAndInsertAlt(db, altCsv);
    parseAndInsertAddress(db, addCsv);

    db.prepare(`
      INSERT OR REPLACE INTO watchlist_metadata (list_id, last_refresh, record_count, source_hash)
      VALUES ('ofac_sdn', datetime('now'), ?, ?)
    `).run(sdnCount, sourceHash);

    return sdnCount;
  });

  const count = reload();
  return { updated: true, recordCount: count, sourceHash };
}
```

### Matching Algorithm

Screening requires fuzzy matching, not exact string comparison. Names may be transliterated, abbreviated, or misspelled.

**MVP matching strategy:**

1. **Exact match** (case-insensitive): `WHERE LOWER(sdn_name) = LOWER(?)` -- fast, covers obvious matches.
2. **Token-based match:** Split both query name and SDN name into tokens, match if 80%+ tokens overlap. Handles name order variations ("Gonzales, Maria" vs "Maria Gonzales").
3. **Soundex/phonetic match:** Apply Soundex to both query name and SDN names, match on phonetic similarity. Catches transliteration differences.

Matching is performed in application code (not pure SQL) to support the fuzzy algorithms. The SQLite index narrows candidates for steps 2 and 3.

```typescript
interface ScreeningResult {
  match_type: 'exact' | 'token' | 'phonetic';
  confidence: number;       // 0.0 - 1.0
  sdn_entry: {
    ent_num: number;
    name: string;
    type: string;
    program: string;
  };
}

function screenName(name: string, db: Database): ScreeningResult[] {
  const results: ScreeningResult[] = [];

  // Step 1: Exact match against primary names and aliases
  // Step 2: Token overlap match (fetch candidates by first token, compare)
  // Step 3: Phonetic match (Soundex comparison)

  return results.sort((a, b) => b.confidence - a.confidence);
}
```

### Air-Gap Manual Import

For air-gapped deployments, the admin downloads the OFAC files on a connected machine, transfers via USB, and imports:

```
Settings > Watchlists > OFAC SDN > Import from File
  [Select sdn.csv] [Select alt.csv] [Select add.csv]
  [Import]
```

The UI validates file format before import and shows a diff summary (N new entries, N removed, N modified).

### Staleness Warning

When the local OFAC copy exceeds the configured staleness threshold:

```
[!] OFAC SDN watchlist was last updated 12 days ago (threshold: 7 days).
    Update the list to ensure screening accuracy.
    [Update Now] [Import from File]
```

This warning appears on the dashboard and on any screening result page.
