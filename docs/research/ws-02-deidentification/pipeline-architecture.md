# WS-02: De-Identification Pipeline Architecture

> End-to-end design from raw input to sanitized output for VaultQL

## System Context

VaultQL processes two types of text containing PII:

1. **Inbound**: Natural language queries from analysts ("Check if Maria Gonzales at Locust Grove branch has structuring patterns since last Tuesday")
2. **Outbound**: SQL result sets rendered for display ("Name: Maria Gonzales | DOB: 03/15/1987 | Acct: 00123456")

Both must pass through the de-identification pipeline before being:
- Sent to the LLM for SQL generation (inbound)
- Displayed to the analyst in the UI (outbound, with role-gated re-identification)

## Architecture Overview

```
                        +-----------------+
                        |   Analyst UI    |
                        +--------+--------+
                                 |
                    Raw query (may contain PII)
                                 |
                        +--------v--------+
                        |  De-ID Pipeline |
                        |  (this system)  |
                        +--------+--------+
                                 |
                    Sanitized query (PII replaced with tokens)
                                 |
                        +--------v--------+
                        |   ForgeFrame    |
                        |   Orchestrator  |
                        +--------+--------+
                                 |
                        +--------v--------+
                        |  SQL Generator  |
                        |  (local LLM)    |
                        +--------+--------+
                                 |
                    SQL query (references tokens, not PII)
                                 |
                        +--------v--------+
                        |   SQL Executor  |
                        |  (direct DB)    |
                        +--------+--------+
                                 |
                    Raw result set (contains PII from DB)
                                 |
                        +--------v--------+
                        |  De-ID Pipeline |
                        |  (outbound)     |
                        +--------+--------+
                                 |
                    Sanitized result (PII tokenized)
                                 |
                        +--------v--------+
                        |  Re-ID Engine   |
                        |  (RBAC-gated)   |
                        +--------+--------+
                                 |
                    Display result (PII visible per role permissions)
                                 |
                        +--------v--------+
                        |   Analyst UI    |
                        +-----------------+
```

## Pipeline Components

### 1. Preprocessor

**Input**: Raw text (query string or result set row).
**Output**: Normalized text + metadata.

Operations:
- Unicode normalization (NFKC) -- collapse homoglyphs, normalize whitespace
- Strip control characters and zero-width characters
- Detect and flag encoding anomalies (base64 segments, URL-encoded strings, hex sequences)
- Split long result sets into processable chunks (max 512 tokens per chunk for NER)
- Preserve original character offsets for accurate span mapping

```python
class Preprocessor:
    def process(self, raw_text: str) -> PreprocessedInput:
        normalized = unicodedata.normalize('NFKC', raw_text)
        normalized = strip_control_chars(normalized)
        anomalies = detect_encoding_anomalies(normalized)
        chunks = chunk_by_token_limit(normalized, max_tokens=512)
        return PreprocessedInput(
            text=normalized,
            chunks=chunks,
            anomalies=anomalies,
            char_offsets=compute_offsets(raw_text, normalized)
        )
```

### 2. Detection Engine

**Input**: PreprocessedInput.
**Output**: List of PII spans with entity type, confidence, and source.

This is the hybrid pipeline described in `../ws-05-ner-evaluation/hybrid-pipeline.md`:
- Layer 1: Regex recognizers (SSN, phone, email, card, account ID, DOB)
- Layer 2: Fine-tuned DistilBERT NER (names, locations, branches, temporal, amounts)
- Layer 3: GLiNER catch-all (conditional, confidence-gated)

Implementation uses Microsoft Presidio's `AnalyzerEngine` with custom recognizers.

### 3. Span Merger

**Input**: PII spans from all detection layers.
**Output**: Deduplicated, priority-resolved span list.

See hybrid-pipeline.md for merge logic. Key rules:
- Regex spans take priority over NER spans at same position
- Adjacent same-type spans merge (handles split names)
- Overlapping different-type spans use higher-priority source

### 4. Token Mapper

**Input**: Merged PII spans.
**Output**: Token assignments (PII value -> replacement token).

See `token-mapping-spec.md` for full specification. Key behaviors:
- Each unique PII value gets a deterministic token within the session
- Same PII value always maps to same token within a query session
- Tokens are formatted as `[ENTITY_TYPE_N]` (e.g., `[PERSON_1]`, `[SSN_1]`)
- Mapping stored in encrypted session-scoped vault

### 5. Redactor

**Input**: Original text + token assignments.
**Output**: Sanitized text with PII replaced by tokens.

```python
class Redactor:
    def redact(self, text: str, spans: list[PIISpan], token_map: TokenMap) -> str:
        # Sort spans by start position descending (replace from end to preserve offsets)
        sorted_spans = sorted(spans, key=lambda s: s.start, reverse=True)
        result = text
        for span in sorted_spans:
            token = token_map.get_token(span.value, span.entity_type)
            result = result[:span.start] + token + result[span.end:]
        return result
```

### 6. Re-Identification Engine (Outbound Only)

**Input**: Sanitized result text + RBAC context.
**Output**: Partially or fully re-identified text based on role permissions.

```python
class ReIdentifier:
    def reidentify(self, sanitized: str, token_map: TokenMap, role: str) -> str:
        permissions = rbac.get_permissions(role)
        result = sanitized
        for token, pii_value, entity_type in token_map.entries():
            if permissions.can_view(entity_type):
                result = result.replace(token, pii_value)
            # else: leave token in place (analyst sees "[PERSON_1]")
        return result
```

**RBAC permission matrix** (example):

| Role | FULL_NAME | SSN | DOB | ACCOUNT_ID | ADDRESS | PHONE | EMAIL |
|------|-----------|-----|-----|------------|---------|-------|-------|
| BSA Analyst | View | Partial (last 4) | View | View | View | View | View |
| Teller | View | Never | Never | View | Never | View | Never |
| CFO | View | Never | Never | Aggregate only | Never | Never | Never |
| C-Suite | Never | Never | Never | Aggregate only | Never | Never | Never |
| Member Solutions | View | Partial (last 4) | View | View | View | View | View |

## Data Flow: Inbound Query

```
Analyst types: "Check if Maria Gonzales at our Locust Grove branch has structuring patterns since last Tuesday"

1. Preprocessor:
   - Normalize unicode
   - No encoding anomalies
   - Single chunk (< 512 tokens)

2. Detection:
   - Regex: no structured PII detected
   - NER: FULL_NAME("Maria Gonzales", 0.97), BRANCH_NAME("Locust Grove branch", 0.91), TEMPORAL("last Tuesday", 0.88)
   - GLiNER: skipped (all spans above confidence threshold)

3. Token Mapper:
   - "Maria Gonzales" -> [PERSON_1]
   - "Locust Grove branch" -> [BRANCH_1]
   - "last Tuesday" -> [DATE_1] (with resolved date: 2026-02-17)

4. Redactor output:
   "Check if [PERSON_1] at our [BRANCH_1] has structuring patterns since [DATE_1]"

5. ForgeFrame receives sanitized query for SQL generation.

6. SQL Generator uses [PERSON_1] as a reference:
   SELECT * FROM transactions WHERE member_name = '[PERSON_1]' AND branch = '[BRANCH_1]' AND date >= '[DATE_1]'

7. SQL Executor resolves tokens back to real values for DB query via secure token vault lookup.
```

## Data Flow: Outbound Results

```
DB returns: "Maria Gonzales | 03/15/1987 | 00123456 | $9,850.00 | Locust Grove"

1. Detection:
   - Regex: DOB("03/15/1987"), ACCOUNT_ID("00123456")
   - NER: FULL_NAME("Maria Gonzales"), AMOUNT("$9,850.00"), BRANCH_NAME("Locust Grove")

2. Token Mapper:
   - Reuses session tokens: "Maria Gonzales" -> [PERSON_1] (same as inbound)
   - New mappings: DOB, account ID, amount

3. Redactor output:
   "[PERSON_1] | [DOB_1] | [ACCT_1] | [AMOUNT_1] | [BRANCH_1]"

4. Re-ID Engine (BSA Analyst role):
   "Maria Gonzales | 03/15/1987 | 00123456 | $9,850.00 | Locust Grove"
   (BSA Analyst has full view permissions)

5. Re-ID Engine (CFO role):
   "[PERSON_1] | [DOB_1] | [ACCT_1] | $9,850.00 | [BRANCH_1]"
   (CFO sees amounts but not individual PII)
```

## Error States

| Error | Pipeline Behavior |
|-------|-------------------|
| NER model fails to load | Fall back to regex-only mode. Log critical alert. Reduced recall on names/locations. |
| Token vault unavailable | Block all queries. Cannot safely process PII without token storage. |
| Regex timeout (>50ms on single pattern) | Kill pattern, continue with remaining patterns. Log timeout for investigation. |
| Re-ID engine gets invalid role | Deny re-identification. Return fully tokenized output. |
| Input exceeds max length (10K chars) | Reject with error. Analyst must refine query. |

## Performance Budget

| Component | Target | Hard Max |
|-----------|--------|----------|
| Preprocessor | 2ms | 10ms |
| Detection (all layers) | 50ms | 150ms |
| Span merger | 2ms | 5ms |
| Token mapping | 3ms | 10ms |
| Redaction | 2ms | 5ms |
| **Total inbound** | **59ms** | **180ms** |
| Re-identification | 3ms | 10ms |
| **Total outbound** | **62ms** | **190ms** |

## Security Properties

1. **PII never reaches the LLM**: Inbound queries are sanitized before ForgeFrame dispatch
2. **PII never leaves local machine**: All processing is on-device, no cloud APIs
3. **Token vault is encrypted at rest**: AES-256 with key derived from device keychain
4. **Session isolation**: Token mappings are scoped to individual query sessions
5. **Audit trail**: Every de-ID and re-ID operation is logged with timestamp, role, entity types
6. **No PII in logs**: Application logs contain only tokens, never raw PII values

