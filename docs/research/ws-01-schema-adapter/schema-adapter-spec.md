# Schema Adapter Specification

> **PRD Sections Amended**: 3.1 (Core Processing), 4.2 (Schema Adapter), 4.3 (Prompt Engineering Pipeline)
>
> **Status**: MVP-BLOCKING -- required before CULytics March 17 demo

---

## Problem Statement

SQLCoder-34B was benchmarked on Spider/WikiSQL with clean, human-readable schemas. Symitar Episys uses:

- **Cryptic abbreviated field names**: `FMHRECORDTYPE`, `LNSEGMENT`, `DIVYTD`, `SSNTINOVERRIDE`
- **Denormalized record families**: Everything nests under ACCOUNT via locator-based keys, not normalized foreign keys
- **Integer code columns instead of enums**: `SHARETYPE=0` means savings, `MBRSTATUSCODE=2` means closed
- **Institution-specific custom fields**: `USERCHAR01`-`USERCHAR04` with meanings that vary per credit union
- **22+ record types** in the ACCOUNT family alone, far exceeding what fits in a single prompt

SQLCoder's 16K token context window cannot hold the full schema for 22 tables simultaneously. The schema adapter must dynamically select, annotate, and prune schema information per query.

---

## Evaluated Approaches

### A. Pre-query Alias Injection (System Prompt Enrichment)

**Mechanism**: Inject human-readable column descriptions as SQL comments in the CREATE TABLE DDL passed to SQLCoder's system prompt.

```sql
CREATE TABLE SHARE (
    ACCOUNTNUMBER  CHARACTER(10) NOT NULL, -- Member account number
    SHAREID        CHARACTER(4) NOT NULL,  -- Deposit sub-account ID (0000=primary savings)
    SHARETYPE      INTEGER NOT NULL,       -- Deposit type: 0=Savings, 1=Checking, 2=CD, 3=IRA, 4=MMA
    BALANCE        MONEY DEFAULT 0,        -- Current balance in dollars
    DIVRATE        REAL DEFAULT 0,         -- Dividend/interest rate (annual %)
    DIVYTD         MONEY DEFAULT 0,        -- Year-to-date dividends earned
    ...
);
```

**Pros**: No schema transformation; SQLCoder generates queries against real table/column names. Comments consume tokens but are well-understood by the model.

**Cons**: Token-expensive -- 22 annotated tables exceed 16K tokens. Requires dynamic pruning to stay within budget.

**Verdict**: Best approach for the annotated DDL itself, but must be combined with pruning.

### B. Virtual View Layer (Human-Readable Aliases)

**Mechanism**: Create SQL VIEWs that rename cryptic columns:

```sql
CREATE VIEW member_deposits AS
SELECT
    ACCOUNTNUMBER  AS member_id,
    SHAREID        AS deposit_id,
    SHARETYPE      AS deposit_type,
    BALANCE        AS current_balance,
    DIVRATE        AS interest_rate,
    DIVYTD         AS ytd_dividends
FROM SHARE;
```

SQLCoder writes queries against the views using readable names. The view definition handles the translation.

**Pros**: Cleanest separation. SQLCoder sees a "normal" schema. No column-comment token overhead.

**Cons**: Adds a view layer to maintain. If SQLCoder generates a query referencing the original table, it breaks. Every institution's view set must be regenerated from their specific schema. Performance overhead on complex joins through views.

**Verdict**: Viable for MVP as a complement to approach A, but risky as the sole strategy. The model may hallucinate column names not in the view.

### C. Few-Shot Fine-Tuning with Episys Examples

**Mechanism**: Include 5-10 curated NL-to-SQL pairs in the prompt showing queries against the actual Episys schema.

```
-- Question: What is member 12345's checking balance?
SELECT s.BALANCE FROM SHARE s
WHERE s.ACCOUNTNUMBER = '0000012345' AND s.SHARETYPE = 1;

-- Question: Show all loans past due more than 30 days
SELECT l.ACCOUNTNUMBER, l.LOANID, l.BALANCE, l.PASTDUEAMOUNT, l.DELINQUENTDATE
FROM LOAN l WHERE l.PASTDUEAMOUNT > 0 AND l.DELINQUENTDATE < DATE('now', '-30 days');
```

**Pros**: Directly teaches the model the mapping between natural language and Episys schema. Few-shot dramatically improves accuracy on novel schemas per Defog's own findings.

**Cons**: Each example consumes ~100-200 tokens. 10 examples = 1-2K tokens of context budget. Must be dynamically selected to match query intent.

**Verdict**: Highest-impact technique. Must be combined with intent classification to select relevant examples.

### D. Hybrid Architecture (Recommended)

Combine A + C with dynamic pruning:

1. **Intent Classification** -- Lightweight classifier (or keyword match) determines query domain: member lookup, deposit inquiry, loan status, transaction search, BSA/AML, regulatory reporting
2. **Schema Pruning** -- Select only the 2-5 tables relevant to the classified intent
3. **Annotated DDL** -- Inject pruned tables with column comments (Approach A)
4. **Few-Shot Selection** -- Select 3-5 examples matching the intent domain (Approach C)
5. **Query Generation** -- SQLCoder generates SQL against pruned, annotated schema
6. **Post-Processing** -- Validate generated SQL against full schema, catch hallucinated columns

---

## Recommended Architecture: Hybrid Adapter

### Component Diagram

```
User NL Query
     |
     v
[Intent Classifier]  -->  domain: "loan_status"
     |
     v
[Schema Pruner]  -->  selects: ACCOUNT, LOAN, LOAN_TRANSACTION
     |
     v
[Prompt Builder]
  |-- Annotated DDL for selected tables (~800-1200 tokens)
  |-- 3-5 domain-matched few-shot examples (~400-800 tokens)
  |-- Task instructions + question (~200 tokens)
  |-- Total: ~1400-2200 tokens (well within 16K)
     |
     v
[SQLCoder-34B]  -->  generates SQL
     |
     v
[SQL Validator]
  |-- Check table/column existence against full schema
  |-- Check JOIN conditions
  |-- Check WHERE clause types
     |
     v
[Query Executor]  -->  SQLite / Episys data store
```

### Intent Classifier Design

For MVP, use a rule-based classifier with keyword matching. Post-MVP, train a small classifier on labeled query intents.

| Intent Domain | Trigger Keywords | Tables Selected |
|---------------|-----------------|-----------------|
| `member_lookup` | member, name, address, SSN, phone, email | ACCOUNT, NAME |
| `deposit_inquiry` | balance, savings, checking, CD, deposit, dividend, share, available | ACCOUNT, SHARE |
| `loan_status` | loan, payment, due, delinquent, past due, rate, payoff | ACCOUNT, LOAN |
| `transaction_search` | transaction, deposit, withdrawal, transfer, wire, ACH, history | ACCOUNT, SHARE, SHARE_TRANSACTION |
| `loan_transaction` | loan payment, disbursement, advance, payoff transaction | ACCOUNT, LOAN, LOAN_TRANSACTION |
| `bsa_aml` | suspicious, CTR, SAR, cash, structuring, threshold, pattern | ACCOUNT, NAME, SHARE_TRANSACTION, TRACKING |
| `regulatory` | delinquency, charge-off, call report, NCUA, 5300 | ACCOUNT, SHARE, LOAN |
| `audit` | change, modification, who changed, FM, maintenance | ACCOUNT, FMHISTORY |
| `card_eft` | card, debit, ATM, stolen, lost | ACCOUNT, CARD, EFT |
| `general_ledger` | GL, ledger, asset, liability, income, expense | GLACCOUNT, GLHISTORY |

### Schema Pruning Budget

Target: **3000 tokens max** for schema DDL in the prompt, leaving room for few-shot examples and instructions within the 16K window.

| Tables Selected | Approx Token Count | Remaining for Few-Shot |
|----------------|-------------------|----------------------|
| 2 tables       | 400-600           | ~2400                |
| 3 tables       | 600-900           | ~2100                |
| 4 tables       | 800-1200          | ~1800                |
| 5 tables       | 1000-1500         | ~1500                |

### Prompt Template

```
### Task
Generate a SQL query to answer [QUESTION]{user_question}[/QUESTION]

### Instructions
- Use only tables and columns defined in the schema below
- Use SQLite syntax
- For date comparisons use DATE() function
- Integer code columns: refer to the comments for value meanings
- If the question cannot be answered with the given schema, respond with 'I do not know'

### Database Schema
{pruned_annotated_ddl}

### Examples
{selected_few_shot_examples}

### Answer
Given the database schema, here is the SQL query that answers [QUESTION]{user_question}[/QUESTION]
[SQL]
```

### SQL Validator Rules

Post-generation validation catches common SQLCoder failure modes:

1. **Column existence check**: Every column in SELECT, WHERE, JOIN, ORDER BY must exist in the referenced table
2. **Table existence check**: Every table in FROM/JOIN must be in the pruned schema
3. **Join condition check**: JOINs must use the correct key columns (ACCOUNTNUMBER is the universal join key)
4. **Type check**: Numeric comparisons on MONEY/REAL columns, string comparisons on CHARACTER columns
5. **Code value check**: WHERE clauses on integer code columns should use valid enum values

If validation fails, the system can:
- **Auto-correct** obvious issues (e.g., wrong column name with close Levenshtein match)
- **Re-prompt** with the error and a corrected schema hint
- **Fall back** to a wider schema selection and retry

---

## Token Budget Analysis

### SQLCoder-34B Context: 16,384 tokens

| Component | Token Range | Notes |
|-----------|------------|-------|
| System instructions | 150-200 | Fixed overhead |
| Annotated DDL (3 tables) | 600-900 | Variable by table complexity |
| Few-shot examples (3-5) | 400-1000 | ~100-200 per example |
| Question + formatting | 100-200 | User query + template tokens |
| **Total prompt** | **1250-2300** | Well within budget |
| Reserved for generation | 500-1000 | SQL output tokens |
| **Safety margin** | **~13K** | Ample headroom |

The hybrid approach keeps prompts at ~15% of context window utilization, leaving substantial room for longer queries or additional examples when needed.

---

## Institution Onboarding Flow

Each credit union deployment requires a one-time schema adaptation:

1. **Schema Export**: Extract the institution's Episys schema via PowerOn specfile or SymXchange WSDL introspection
2. **Custom Field Mapping**: CU admin maps their `USERCHAR`/`USERNUMBER` fields to semantic names
3. **Code Table Import**: Import the institution's integer-to-label mappings (share types, loan codes, transaction codes, tracking types)
4. **Annotation Generation**: Auto-generate annotated DDL with column comments from the mapping tables
5. **Few-Shot Curation**: Select/adapt few-shot examples relevant to the CU's product set
6. **Validation Test**: Run the benchmark suite (see `benchmark-analysis.md`) against the adapted schema

---

## Implementation Phases

### Phase 1 -- MVP (Target: March 17 CULytics demo)

- Hardcoded intent classifier (keyword matching)
- Static schema annotations for synthetic Episys schema
- 50 curated few-shot examples (see `few-shot-examples.md`)
- Basic SQL validation (column/table existence)
- SQLCoder-34B via Ollama on Apple Silicon

### Phase 2 -- Beta

- Trained intent classifier (small BERT or similar)
- Dynamic schema annotation from institution mapping tables
- 200+ few-shot examples with CU-specific customization
- Full SQL validator with auto-correction
- Query performance telemetry

### Phase 3 -- GA

- Institution self-service schema onboarding portal
- Automated few-shot generation from query logs
- Fine-tuned SQLCoder on accumulated CU query data
- Multi-institution schema registry
