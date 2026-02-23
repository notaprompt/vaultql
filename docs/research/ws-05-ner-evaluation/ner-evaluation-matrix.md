# WS-05: NER Model Evaluation Matrix

> VaultQL De-identification Pipeline -- NER engine selection for financial PII detection
> Target: >99% recall on regulated identifiers, <5% FPR, <500ms latency on Apple Silicon M5 Max

## Evaluation Criteria

| Criterion | Weight | Rationale |
|-----------|--------|-----------|
| Recall on regulated PII | 40% | Missing PII = compliance failure; recall is the primary metric |
| False positive rate | 20% | Over-redaction degrades analyst usability |
| Inference latency (M5 Max) | 20% | <500ms budget shared with SQL gen + rendering |
| Fine-tuning feasibility | 10% | Must adapt to CU-specific entity patterns |
| Deployment complexity | 10% | Local-only, no cloud dependencies, reproducible builds |

## Candidate Models

### 1. spaCy en_core_web_trf (RoBERTa-base backbone)

| Attribute | Assessment |
|-----------|------------|
| **Architecture** | Transformer pipeline (RoBERTa-base), ~125M params |
| **Default entity types** | PERSON, ORG, GPE, DATE, CARDINAL, MONEY, LOC, FAC |
| **PII recall (out-of-box)** | ~92-95% on standard PERSON/LOC; poor on SSN, phone, email, account ID (no built-in recognizers) |
| **False positive rate** | Moderate (~8-12%); struggles with ambiguous names (e.g., "Hope", "Justice") where precision=1.0 but recall=0.307 on PERSON |
| **Latency (M5 Max est.)** | ~25-40ms per sentence (extrapolated from M2 Max BERT-base at 38ms; M5 Max ~1.5-2x faster) |
| **Fine-tuning** | Mature ecosystem; spaCy train CLI, prodigy annotation; well-documented |
| **Gaps** | No SSN/phone/email/account-ID detection without regex augmentation; no financial-domain pretraining |

**Verdict**: Strong NER backbone for names/locations/orgs. Must be paired with regex layer for structured PII patterns. Viable as Presidio's NER backend.

### 2. Stanza (Stanford NLP)

| Attribute | Assessment |
|-----------|------------|
| **Architecture** | BiLSTM-CRF with gazetteer features, ~50-80M params depending on language pack |
| **Default entity types** | PERSON, ORG, GPE, LOC, DATE, NORP, FAC, EVENT, WORK_OF_ART, LAW |
| **PII recall (out-of-box)** | PERSON F1=0.870 (best among traditional tools), LOC F1=0.857; robust on ambiguous entities |
| **False positive rate** | Lower than spaCy on ambiguous names due to gazetteer augmentation |
| **Latency (M5 Max est.)** | ~15-30ms per sentence (BiLSTM lighter than transformer; benefits from M5 Neural Engine) |
| **Fine-tuning** | Supported but less ergonomic than spaCy; requires custom training scripts |
| **Gaps** | Same as spaCy -- no structured PII patterns (SSN, phone, email). Smaller community than spaCy. |

**Verdict**: Best traditional NER for person/location recall. Slightly faster than transformer-based options. Fine-tuning ecosystem less mature. Good alternative if spaCy trf recall proves insufficient.

### 3. GLiNER (Zero-Shot NER) -- Knowledgator PII Family

| Attribute | Assessment |
|-----------|------------|
| **Architecture** | Bidirectional transformer; entity types specified at inference time (zero-shot) |
| **Model variants** | Edge (smallest/fastest), Small, Base (F1=80.99%), Large (highest recall) |
| **PII entity types** | 60+ categories including full_name, ssn, phone_number, email, street_address, credit_card, date_of_birth, bank_account, national_id |
| **PII recall (out-of-box)** | Base model F1=80.99% on synthetic-multi-pii-ner-v1; recall estimated 78-83% |
| **False positive rate** | ~15-20% estimated (zero-shot trades precision for coverage) |
| **Latency (M5 Max est.)** | Edge: ~10-20ms; Base: ~30-50ms; supports ONNX quantized (FP16/UINT8) and GLiNER.cpp (4x faster than Python) |
| **Fine-tuning** | Supported; Gretel has published fine-tuning pipelines for PII-specific GLiNER models |
| **Gaps** | F1 of 81% insufficient alone for >99% recall target; zero-shot nature means lower precision |

**Verdict**: Best breadth of PII entity types out-of-box. The only model that natively detects SSN, phone, email, account numbers without regex. But 81% F1 is too low standalone. Ideal as a second-pass "catch-all" detector behind a high-precision primary layer.

**Also noted**: NVIDIA gliner-PII model available on HuggingFace -- purpose-built variant worth benchmarking.

### 4. Microsoft Presidio (Framework + NER Backend)

| Attribute | Assessment |
|-----------|------------|
| **Architecture** | Framework, not a model. Orchestrates NER backends (spaCy, Stanza, HuggingFace) + regex recognizers + custom recognizers |
| **Default backends** | spaCy en_core_web_lg (default); supports en_core_web_trf, Stanza, GLiNER, custom transformers |
| **Built-in recognizers** | 20+ including: US_SSN, PHONE_NUMBER, EMAIL_ADDRESS, CREDIT_CARD, US_BANK_NUMBER, US_DRIVER_LICENSE, IP_ADDRESS, DATE_TIME, PERSON, LOCATION |
| **PII recall (composite)** | ~96% with default config; customizable per-recognizer thresholds |
| **False positive rate** | Tunable via score thresholds; default ~5-10% |
| **Latency (M5 Max est.)** | Depends on NER backend; with spaCy trf: ~40-60ms total pipeline; with en_core_web_lg: ~15-25ms |
| **Fine-tuning** | Add custom recognizers via Python; swap NER backend; adjust scoring weights |
| **Gaps** | Framework overhead; no financial-domain pretraining; regex recognizers are US-centric by default |

**Verdict**: Strongest overall framework. Combines regex precision on structured patterns with NER recall on unstructured text. The hybrid architecture is exactly what VaultQL needs. Can swap/upgrade NER backend independently.

### 5. Fine-Tuned DistilBERT-NER

| Attribute | Assessment |
|-----------|------------|
| **Architecture** | Distilled BERT, ~66M params, 6 transformer layers |
| **Default entity types** | Depends on fine-tuning dataset; typically PERSON, ORG, LOC, MISC |
| **PII recall (fine-tuned)** | 96.2% accuracy reported on financial transactional SMS with 20 entity types |
| **False positive rate** | Low (~3-5%) when fine-tuned on domain data |
| **Latency (M5 Max est.)** | ~12-20ms per sentence (40% fewer params than BERT-base; strong M5 Neural Engine utilization) |
| **Fine-tuning** | Straightforward with HuggingFace Trainer; recommended to validate pipeline with distilbert-base-cased first |
| **Gaps** | Requires labeled training data; no zero-shot capability; smaller context window than full BERT |

**Verdict**: Best latency-to-accuracy ratio for a fine-tuned solution. Ideal candidate if we build a VaultQL-specific training corpus. The 96.2% on financial SMS is promising but requires replication on CU-specific data.

### 6. Purpose-Built Financial NER (Hybrid Rule+ML)

| Attribute | Assessment |
|-----------|------------|
| **Architecture** | Custom NER + rule-based NLP + ML classifier (as described in Nature 2025 paper) |
| **Performance** | Precision 94.7%, Recall 89.4%, F1 91.1% on synthetic financial documents |
| **Gaps** | Not publicly available as a model; research-only. Validates the hybrid approach. |

**Verdict**: Confirms that purpose-built financial NER achieves 89-95% recall. No off-the-shelf model exists for credit union domain specifically. Fine-tuning is required regardless of base model choice.

## Comparative Matrix

| Model | Recall (PII) | FPR | Latency (M5 est.) | Entity Breadth | Fine-Tune | Deploy Complexity |
|-------|-------------|-----|-------------------|----------------|-----------|-------------------|
| spaCy trf | 92-95% (names/loc) | 8-12% | 25-40ms | Low (4-6 types) | Easy | Low |
| Stanza | 87-92% (names/loc) | 6-10% | 15-30ms | Low (4-6 types) | Medium | Low |
| GLiNER PII Base | 78-83% (all PII) | 15-20% | 30-50ms | High (60+ types) | Medium | Medium |
| GLiNER PII Edge | 70-76% (all PII) | 18-25% | 10-20ms | High (60+ types) | Medium | Low |
| Presidio (spaCy trf) | ~96% (composite) | 5-10% | 40-60ms | High (20+ built-in) | Easy (add recognizers) | Medium |
| DistilBERT (fine-tuned) | 96%+ (domain-tuned) | 3-5% | 12-20ms | Custom | Easy | Low |
| Financial Hybrid (research) | 89% | ~5% | Unknown | Medium | N/A | N/A |

## Recommendation

**Primary architecture: Presidio framework with dual NER backend**

```
Layer 1: Regex recognizers (SSN, phone, email, account ID, credit card)
    - Near-100% recall on structured patterns
    - <1ms per pattern match

Layer 2: Fine-tuned DistilBERT (PERSON, ORG, LOC, DATE, BRANCH_NAME)
    - High recall on unstructured text entities
    - ~15ms on M5 Max

Layer 3: GLiNER PII Base (catch-all second pass)
    - Zero-shot detection of missed entities
    - Activated only when Layer 1+2 confidence is below threshold
    - ~35ms on M5 Max, skipped when unnecessary
```

**Total estimated latency: 50-80ms** (well within 500ms budget, leaving room for SQL generation and rendering).

**Rationale**:
- Presidio provides the orchestration framework with battle-tested regex recognizers
- DistilBERT fine-tuned on CU-specific data provides the recall floor for names/locations/branches
- GLiNER as optional third pass catches edge cases without paying latency cost on every query
- All three run locally on M5 Max with no cloud dependencies
