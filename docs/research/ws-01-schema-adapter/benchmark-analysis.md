# SQLCoder-34B Benchmark Analysis for Episys Schemas

> **PRD Sections Amended**: 4.2 (Schema Adapter), 5.2 (Query Accuracy), 6.1 (Performance Requirements)

---

## SQLCoder Model Family Overview

| Model | Parameters | Base Model | Context Window | Hardware Req |
|-------|-----------|------------|----------------|-------------|
| SQLCoder-70B | 70B | CodeLlama-70B | 16K tokens | 4x A10 or equiv |
| SQLCoder-34B | 34B | CodeLlama-34B | 16K tokens | 4x A10 / RTX 4090 / M2 Pro+ (20GB+) |
| SQLCoder-7B-2 | 7B | CodeLlama-7B | 16K tokens | Single GPU 8GB+ / M2 8GB+ |
| Llama-3-SQLCoder-8B | 8B | Llama-3-8B | 8K tokens | Single GPU 8GB+ |

**VaultQL target**: SQLCoder-34B via Ollama on Apple Silicon (M2 Pro/Max with 32GB+)

---

## Published Benchmark Performance (sql-eval)

### SQLCoder-34B vs Competitors (on novel schemas)

| Category | SQLCoder-34B | GPT-4 | GPT-4-Turbo | SQLCoder-7B-2 |
|----------|-------------|-------|-------------|---------------|
| Simple SELECT | ~90% | ~85% | ~88% | ~82% |
| WHERE clauses | ~88% | ~82% | ~86% | ~80% |
| GROUP BY | ~91% | ~84% | ~88% | ~82% |
| ORDER BY | ~94% | ~88% | ~91% | ~87% |
| JOINs | ~74% | ~72% | ~76% | ~68% |
| Ratios/Math | ~80% | ~70% | ~78% | ~65% |
| Date operations | ~85% | ~78% | ~82% | ~72% |
| **Overall** | **~84%** | **~72%** | **~76%** | **~75%** |

Key observation: JOINs are the weakest category at ~74%. This is directly relevant to Episys queries where ACCOUNT-to-SHARE and ACCOUNT-to-LOAN joins are required in nearly every query.

### SQLCoder-70B Performance (for comparison)

| Category | SQLCoder-70B |
|----------|-------------|
| JOINs | 97.1% |
| GROUP BY | 91.4% |
| ORDER BY | 97.1% |
| Date | 96.0% |
| Ratios | 85.7% |

The 70B model closes the JOIN gap significantly. This is a potential upgrade path post-MVP.

---

## Known Failure Modes Relevant to Episys

### 1. Cryptic Column Names

**Risk**: HIGH

SQLCoder was trained on Spider/WikiSQL schemas with readable column names like `customer_name`, `total_amount`, `order_date`. Episys uses `SHORTNAME`, `DIVYTD`, `FMHRECORDTYPE`, `LNSEGMENT`, `SSNTINOVERRIDE`.

**Expected failure pattern**: Model may:
- Hallucinate column names (e.g., `member_name` instead of `SHORTNAME`)
- Misinterpret abbreviations (e.g., treat `DIVYTD` as a division operation)
- Fail to use correct field for semantic intent (e.g., not recognizing `PASTDUEAMOUNT` means "amount past due")

**Mitigation**: Annotated DDL with column comments (see schema-adapter-spec.md Approach A). Few-shot examples showing the mapping between natural language concepts and Episys fields.

### 2. Integer Code Columns (Enum-like)

**Risk**: HIGH

Episys uses integer codes instead of string enums: `SHARETYPE=0` means savings, `MBRSTATUSCODE=2` means closed, `TRANSCODE=17` means ATM withdrawal. SQLCoder has no way to infer these mappings without explicit instruction.

**Expected failure pattern**: Model may:
- Generate `WHERE SHARETYPE = 'savings'` (string comparison on integer column)
- Use wrong integer value for the intended category
- Omit the code filter entirely and return all types

**Mitigation**: Column comments in DDL that enumerate valid codes and their meanings. Few-shot examples that demonstrate correct integer code usage.

### 3. Denormalized/Nested Record Structure

**Risk**: MEDIUM

Episys is not a standard normalized RDBMS. Records are nested under ACCOUNT with locator-based addressing. The "join" between ACCOUNT and SHARE is always on ACCOUNTNUMBER, and SHARE sub-records are identified by SHAREID within that account.

**Expected failure pattern**: Model may:
- Attempt JOINs on incorrect columns
- Miss the compound key pattern (ACCOUNTNUMBER + SHAREID/LOANID)
- Not understand that FMHISTORY.FMHSUBRECORDID references a SHARE or LOAN ID

**Mitigation**: Explicit foreign key constraints in DDL. Few-shot examples that demonstrate the ACCOUNTNUMBER-based join pattern consistently.

### 4. Multi-Step Analytical Queries

**Risk**: MEDIUM

BSA/AML queries often require subqueries, CTEs, or multi-step aggregation (e.g., "find structuring patterns" requires grouping transactions by member/date, then filtering on count/amount thresholds).

**Expected failure pattern**: Model may:
- Generate overly simplified queries that miss the analytical requirement
- Produce syntactically correct but semantically wrong queries
- Fail on window functions or complex date arithmetic

**Mitigation**: Few-shot examples for BSA/AML patterns that demonstrate the required subquery/CTE structure. Intent-specific prompt templates.

### 5. SQLite vs Other SQL Dialects

**Risk**: LOW-MEDIUM

VaultQL uses SQLite. SQLCoder was primarily trained on PostgreSQL and MySQL syntax. Differences include date functions (`DATE('now')` vs `NOW()`), string functions, and type casting.

**Expected failure pattern**: Model may:
- Use PostgreSQL syntax: `CURRENT_DATE`, `INTERVAL '30 days'`, `::INTEGER`
- Use MySQL syntax: `DATE_SUB()`, `IFNULL()` vs `COALESCE()`
- Use features not in SQLite: `FULL OUTER JOIN`, `LATERAL`, `ILIKE`

**Mitigation**: System prompt explicitly stating "Use SQLite syntax." Few-shot examples using only SQLite-compatible functions. Post-processing to catch and rewrite common dialect mismatches.

---

## Projected Performance on Episys Schema

### Without Schema Adapter (Baseline)

Estimated accuracy if we feed raw Episys DDL without annotations or few-shot examples:

| Category | Estimated Accuracy | Reasoning |
|----------|-------------------|-----------|
| Simple member lookup | 40-50% | Cryptic names, may hallucinate column names |
| Deposit balance query | 30-45% | SHARETYPE codes unknown, may use wrong fields |
| Loan status | 35-45% | Integer codes, compound keys |
| Transaction search | 20-35% | Complex: source codes, transaction codes, date functions |
| BSA/AML patterns | 10-20% | Multi-step, requires domain knowledge of thresholds |
| Regulatory reporting | 15-25% | Aggregation + code lookups + multi-table |
| Audit queries | 20-30% | FMHISTORY structure is highly domain-specific |
| **Overall** | **~25-35%** | Unusable for production |

### With Hybrid Schema Adapter (Projected)

Estimated accuracy with annotated DDL + intent-matched few-shot examples:

| Category | Estimated Accuracy | Delta vs Baseline |
|----------|-------------------|-------------------|
| Simple member lookup | 85-92% | +40-45% |
| Deposit balance query | 80-88% | +45-50% |
| Loan status | 78-86% | +40-45% |
| Transaction search | 72-82% | +45-50% |
| BSA/AML patterns | 55-70% | +40-50% |
| Regulatory reporting | 65-75% | +45-50% |
| Audit queries | 60-72% | +40-45% |
| **Overall** | **~70-80%** | **+40-45%** |

### With Fine-Tuning (Post-MVP Target)

If we fine-tune SQLCoder-34B on accumulated Episys query pairs:

| Category | Estimated Accuracy | Notes |
|----------|-------------------|-------|
| Simple queries | 92-97% | Near-deterministic for seen patterns |
| Complex/analytical | 75-85% | BSA patterns still require multi-step reasoning |
| **Overall** | **~85-92%** | Defog reports "near 99%" with enterprise fine-tuning |

---

## Context Window Budget Validation

### Worst-Case Prompt Size Test

Scenario: BSA/AML query requiring 4 tables + 5 few-shot examples

| Component | Tokens (estimated) |
|-----------|-------------------|
| System instructions | 180 |
| DDL: ACCOUNT (22 columns, annotated) | 350 |
| DDL: NAME (22 columns, annotated) | 320 |
| DDL: SHARE_TRANSACTION (18 columns, annotated) | 280 |
| DDL: TRACKING (14 columns, annotated) | 220 |
| Few-shot example 1 (structuring) | 200 |
| Few-shot example 2 (rapid in-out) | 250 |
| Few-shot example 3 (wire patterns) | 180 |
| Few-shot example 4 (CTR threshold) | 170 |
| Few-shot example 5 (high-frequency ATM) | 160 |
| Question + formatting | 120 |
| **Total prompt** | **~2,430** |
| Reserved for SQL generation | 800 |
| **Grand total** | **~3,230** |
| **Remaining context** | **~13,150** |

Result: Even the worst-case BSA/AML prompt uses only ~20% of the 16K context window. There is ample room for additional examples or longer queries.

---

## Quantization Impact

SQLCoder-34B on Apple Silicon via Ollama typically uses 4-bit (Q4_K_M) or 5-bit (Q5_K_M) quantization.

| Quantization | VRAM | Speed (tokens/s) | Accuracy Impact |
|-------------|------|-------------------|-----------------|
| FP16 | ~68GB | Baseline | Baseline |
| 8-bit (Q8_0) | ~34GB | ~0.8x baseline | Negligible |
| 5-bit (Q5_K_M) | ~24GB | ~1.0x baseline | ~1-2% drop |
| 4-bit (Q4_K_M) | ~20GB | ~1.1x baseline | ~2-4% drop |
| 3-bit (Q3_K_M) | ~15GB | ~1.2x baseline | ~5-8% drop |

**Recommendation**: Use Q4_K_M for MVP (fits in 32GB M2 Pro with room for OS and Electron). The 2-4% accuracy loss is acceptable given the significant gains from the schema adapter layer.

---

## Benchmark Test Plan

### Metrics

1. **Execution Accuracy (EX)**: Does the generated SQL produce the correct result set?
2. **Exact Match (EM)**: Does the SQL match the gold standard exactly?
3. **Valid SQL Rate**: Does the generated SQL parse without errors?
4. **Table/Column Accuracy**: Does the SQL reference only valid tables and columns?

### Test Matrix

| Test Suite | Examples | Source |
|-----------|----------|--------|
| Member lookup | 10 | few-shot-examples.md Section 1 |
| Deposit inquiry | 12 | few-shot-examples.md Section 2 |
| Loan status | 10 | few-shot-examples.md Section 3 |
| Transaction search | 10 | few-shot-examples.md Section 4 |
| Loan transactions | 5 | few-shot-examples.md Section 5 |
| BSA/AML | 12 | few-shot-examples.md Section 6 |
| Regulatory | 8 | few-shot-examples.md Section 7 |
| Audit/FM | 6 | few-shot-examples.md Section 8 |
| Card/EFT | 6 | few-shot-examples.md Section 9 |
| GL | 6 | few-shot-examples.md Section 10 |
| **Total** | **85** | |

### Procedure

1. Populate synthetic SQLite database with representative data (100 members, 300 shares, 200 loans, 5000 transactions)
2. For each test example, remove it from the few-shot pool (leave-one-out)
3. Run the Schema Adapter pipeline: intent classification -> schema pruning -> prompt building -> SQLCoder inference
4. Compare generated SQL output against gold SQL
5. Execute both queries against the test database and compare result sets
6. Record EX, EM, Valid SQL, and Table/Column accuracy metrics
7. Analyze failure modes by category

### MVP Acceptance Criteria

| Metric | Target |
|--------|--------|
| Valid SQL Rate | >= 95% |
| Table/Column Accuracy | >= 90% |
| Execution Accuracy (simple queries) | >= 80% |
| Execution Accuracy (BSA/AML) | >= 60% |
| Execution Accuracy (overall) | >= 75% |

---
