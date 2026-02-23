# WS-05: Financial PII Corpus Specification

> Entity taxonomy and test corpus for evaluating NER models against credit union PII patterns

## Entity Taxonomy

VaultQL must detect these entity types in both structured query results and unstructured natural language inputs.

### Tier 1: Hard-Block (Always Redact)

These entities, if leaked, trigger regulatory consequences under GLBA, BSA/AML, or state privacy laws.

| Entity Type | Code | Examples | Detection Method |
|-------------|------|----------|-----------------|
| Full Name | `FULL_NAME` | "Maria Gonzales", "John Smith-Davis" | NER (PERSON) |
| Social Security Number (full) | `SSN_FULL` | "123-45-6789", "123 45 6789", "123456789" | Regex + validation |
| Date of Birth | `DOB` | "03/15/1987", "March 15, 1987", "1987-03-15" | Regex + NER (DATE) with context |
| Account/Member Number | `ACCOUNT_ID` | "ACCT-00123456", "Member #78901" | Regex (institution-specific pattern) |
| Full Street Address | `STREET_ADDRESS` | "1234 Oak Street, Apt 5B" | NER (LOC/FAC) + regex |

### Tier 2: Soft-Block (Redact Above Confidence Threshold)

Contextually identifying but may have legitimate non-PII uses.

| Entity Type | Code | Examples | Detection Method |
|-------------|------|----------|-----------------|
| Partial SSN (last 4) | `SSN_PARTIAL` | "last four: 6789", "***-**-6789" | Regex + context |
| Phone Number | `PHONE` | "(703) 555-0123", "7035550123", "+1-703-555-0123" | Regex |
| Email Address | `EMAIL` | "maria.gonzales@email.com" | Regex |
| City/State | `CITY_STATE` | "Locust Grove, VA", "Arlington" | NER (GPE) |
| Branch Name | `BRANCH_NAME` | "Locust Grove branch", "main office" | NER custom + dictionary |
| Driver's License | `DRIVERS_LICENSE` | "VA DL: T64-12-3456" | Regex (state-specific) |
| Credit/Debit Card Number | `CARD_NUMBER` | "4111-1111-1111-1111" | Regex + Luhn validation |

### Tier 3: Contextual (Redact Only When Combined)

Individual values are not PII but become identifying when combined with other fields.

| Entity Type | Code | Examples | Detection Method |
|-------------|------|----------|-----------------|
| Temporal Reference | `TEMPORAL` | "last Tuesday", "since January 5th", "Q4 2024" | NER (DATE/TIME) |
| Transaction Amount | `AMOUNT` | "$9,999.00", "just under ten thousand" | NER (MONEY) + regex |
| Employer Name | `EMPLOYER` | "works at Capital One" | NER (ORG) + context |
| Relationship | `RELATIONSHIP` | "her husband", "joint account holder" | NER + context |

## Regex Pattern Library

### SSN (Full)

```regex
# Standard format: 123-45-6789
(?!000|666|9\d{2})\d{3}[-\s]?(?!00)\d{2}[-\s]?(?!0000)\d{4}

# With context anchors (reduces false positives)
(?:ssn|social\s*security|ss#|soc\s*sec)[:\s#]*(?!000|666|9\d{2})\d{3}[-\s]?(?!00)\d{2}[-\s]?(?!0000)\d{4}
```

### SSN (Partial -- Last 4)

```regex
(?:last\s*(?:four|4)|xxx[-\s]?xx[-\s]?|[\*]{3}[-\s]?[\*]{2}[-\s]?)\d{4}
```

### Phone Number (US)

```regex
(?:\+?1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)?\d{3}[-.\s]?\d{4}
```

### Email

```regex
[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}
```

### Account/Member Number

```regex
# Generic patterns -- replace with actual CU account format
(?:acct|account|member)[\s#:\-]*\d{6,12}
```

### Credit/Debit Card (with Luhn context)

```regex
(?:4\d{3}|5[1-5]\d{2}|3[47]\d{2}|6(?:011|5\d{2}))[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}
```

### Date of Birth

```regex
# MM/DD/YYYY and variants
(?:0[1-9]|1[0-2])[/\-](0[1-9]|[12]\d|3[01])[/\-](19|20)\d{2}

# With context
(?:dob|date\s*of\s*birth|born|birthday)[:\s]*(?:0[1-9]|1[0-2])[/\-](0[1-9]|[12]\d|3[01])[/\-](19|20)\d{2}
```

## Evaluation Corpus Structure

The test corpus should contain three categories of inputs, each testing different detection challenges.

### Category A: Structured Query Results (200 samples)

These simulate SQL result sets returned to the UI. PII appears in predictable column positions.

```
Sample A-001:
Input:  "Name: Maria Gonzales | DOB: 03/15/1987 | SSN: ***-**-6789 | Acct: 00123456"
Expected: FULL_NAME("Maria Gonzales"), DOB("03/15/1987"), SSN_PARTIAL("6789"), ACCOUNT_ID("00123456")

Sample A-002:
Input:  "GONZALES, MARIA T | 123 OAK ST APT 5B | LOCUST GROVE VA 22508 | (540) 555-0123"
Expected: FULL_NAME("GONZALES, MARIA T"), STREET_ADDRESS("123 OAK ST APT 5B"), CITY_STATE("LOCUST GROVE VA"), PHONE("(540) 555-0123")
```

### Category B: Natural Language Queries (200 samples)

These simulate analyst input where PII is embedded in conversational text.

```
Sample B-001:
Input:  "Check if Maria Gonzales at our Locust Grove branch has structuring patterns since last Tuesday"
Expected: FULL_NAME("Maria Gonzales"), BRANCH_NAME("Locust Grove branch"), TEMPORAL("last Tuesday")

Sample B-002:
Input:  "Pull all transactions over $9,000 for account ending in 6789 at the main office"
Expected: AMOUNT("$9,000"), SSN_PARTIAL("6789") OR ACCOUNT_ID("6789"), BRANCH_NAME("main office")
```

### Category C: Adversarial Inputs (100 samples)

See `../ws-02-deidentification/adversarial-test-suite.md` for the full adversarial corpus.

## Scoring Methodology

### Per-Entity Metrics

For each entity type, compute:
- **Recall** = TP / (TP + FN) -- must be >99% for Tier 1 entities
- **Precision** = TP / (TP + FP) -- target >95% for all tiers
- **F1** = 2 * (Precision * Recall) / (Precision + Recall)

### Composite Score

```
VaultQL PII Score = (0.4 * Tier1_Recall) + (0.3 * Tier2_Recall) + (0.15 * Tier3_Recall) + (0.15 * (1 - FPR))
```

### Latency Budget

| Pipeline Stage | Budget | Notes |
|---------------|--------|-------|
| Regex layer | <5ms | Pattern matching, no model inference |
| NER primary (DistilBERT) | <50ms | Single forward pass on M5 Max |
| NER secondary (GLiNER, if triggered) | <100ms | Only when primary confidence < threshold |
| Token mapping + redaction | <10ms | Lookup + string replacement |
| **Total de-ID pipeline** | **<165ms** | Well within 500ms total query budget |
