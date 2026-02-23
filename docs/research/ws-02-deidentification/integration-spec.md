# WS-02: ForgeFrame Integration Specification

> How the de-identification pipeline integrates with VaultQL's ForgeFrame orchestrator

## Integration Overview

The de-identification pipeline sits as a middleware layer within the ForgeFrame orchestration flow. It intercepts text at two points:

1. **Pre-LLM** (inbound): Sanitize analyst queries before they reach the SQL generation model
2. **Post-SQL** (outbound): Sanitize database result sets before they reach the UI

The pipeline is NOT a standalone service. It is a synchronous function call within the ForgeFrame request processing chain.

## ForgeFrame Request Lifecycle (with De-ID)

```
Step  Component              Action
----  ---------------------  -----------------------------------------------
 1    UI                     Analyst submits natural language query
 2    ForgeFrame Router      Receives query, creates session context
 3    >>> DE-ID INBOUND <<<  Sanitize query, create token mappings
 4    Schema Adapter         Map sanitized query to target schema
 5    SQL Generator (LLM)    Generate SQL from sanitized query
 6    Token Resolver         Replace tokens in SQL with real values (parameterized)
 7    SQL Executor           Execute parameterized query against CU database
 8    >>> DE-ID OUTBOUND <<< Sanitize result set, extend token mappings
 9    Re-ID Engine           Apply RBAC-gated re-identification
10    UI                     Display result to analyst
```

## Module Interface

### DeIdentificationPipeline

```python
class DeIdentificationPipeline:
    """
    Stateless pipeline. Session state lives in TokenVault.
    """

    def __init__(self, config: DeIDConfig):
        self.analyzer = build_presidio_analyzer(config)
        self.token_vault = TokenVault(config.encryption)
        self.reid_engine = ReIdentificationEngine(config.rbac)

    def sanitize(self, text: str, session_id: str) -> SanitizedResult:
        """
        Detect and replace PII in text with tokens.

        Args:
            text: Raw input (query or result text)
            session_id: Current query session identifier

        Returns:
            SanitizedResult with sanitized text and detection metadata
        """
        ...

    def resolve_tokens_for_sql(self, sql: str, session_id: str) -> str:
        """
        Replace tokens in generated SQL with parameterized real values.

        Args:
            sql: SQL string containing tokens (e.g., WHERE name = '[PERSON_1]')
            session_id: Current query session identifier

        Returns:
            SQL string with tokens replaced by parameterized values
        """
        ...

    def reidentify(self, text: str, session_id: str, role: str) -> str:
        """
        Replace tokens with real PII values based on role permissions.

        Args:
            text: Sanitized text containing tokens
            session_id: Current query session identifier
            role: RBAC role of the requesting analyst

        Returns:
            Text with tokens resolved per role permissions
        """
        ...

    def end_session(self, session_id: str) -> None:
        """
        Purge token mappings and clean up session state.
        """
        ...
```

### SanitizedResult

```python
@dataclass
class SanitizedResult:
    sanitized_text: str             # Text with PII replaced by tokens
    detections: list[Detection]     # List of detected PII spans
    token_count: int                # Number of unique tokens generated
    latency_ms: float               # Pipeline processing time
    layers_used: list[str]          # Which detection layers fired ("regex", "ner", "gliner")

@dataclass
class Detection:
    entity_type: str                # e.g., "FULL_NAME", "SSN_FULL"
    original_value: str             # The detected PII (for audit, NOT for logging)
    token: str                      # e.g., "[PERSON_1]"
    start: int                      # Character offset in original text
    end: int                        # Character offset in original text
    confidence: float               # Composite confidence score
    source: str                     # "regex", "ner", or "gliner"
```

## ForgeFrame Hook Points

### Hook 1: Pre-LLM Sanitization

Called by ForgeFrame after receiving the analyst query, before dispatching to the SQL generator.

```python
# In ForgeFrame orchestrator
async def process_query(self, query: str, session: Session) -> QueryResult:
    # Step 3: Sanitize inbound query
    sanitized = self.deid_pipeline.sanitize(query, session.id)

    # Step 4-5: Generate SQL from sanitized query
    sql = await self.sql_generator.generate(
        sanitized.sanitized_text,
        schema=session.schema_context
    )

    # Step 6: Resolve tokens to real values for DB execution
    resolved_sql = self.deid_pipeline.resolve_tokens_for_sql(sql, session.id)

    # Step 7: Execute query
    raw_results = await self.sql_executor.execute(resolved_sql)

    # Step 8: Sanitize outbound results
    sanitized_results = self.deid_pipeline.sanitize(
        format_results(raw_results),
        session.id
    )

    # Step 9: Re-identify based on analyst role
    display_results = self.deid_pipeline.reidentify(
        sanitized_results.sanitized_text,
        session.id,
        session.role
    )

    return QueryResult(
        display_text=display_results,
        detections=sanitized.detections + sanitized_results.detections,
        latency=sanitized.latency_ms + sanitized_results.latency_ms
    )
```

### Hook 2: Session Management

ForgeFrame manages session lifecycle. The de-ID pipeline responds to session events.

```python
# Session start
session = forgeframe.create_session(analyst_id, role)
# Token vault initializes automatically on first sanitize() call

# Session end (explicit)
forgeframe.end_session(session.id)
deid_pipeline.end_session(session.id)  # Purge token mappings

# Session timeout (implicit)
# ForgeFrame's session manager calls end_session after SESSION_TTL idle
```

## Configuration

### DeIDConfig

```python
@dataclass
class DeIDConfig:
    # Detection
    ner_model_path: str = "models/deid/distilbert-vaultql-ner"
    gliner_model_path: str = "models/deid/gliner-pii-base-v1.0-onnx"
    enable_gliner_catchall: bool = True
    confidence_threshold: float = 0.6
    gliner_trigger_threshold: float = 0.7

    # Token mapping
    session_ttl_minutes: int = 30
    max_tokens_per_session: int = 500

    # Encryption
    encryption_algorithm: str = "AES-256-GCM"
    keychain_service: str = "com.vaultql.token-vault"

    # RBAC
    rbac_config_path: str = "config/rbac-permissions.json"

    # Performance
    max_input_length: int = 10000
    regex_timeout_ms: int = 50
    total_pipeline_timeout_ms: int = 200
```

### RBAC Permissions File

```json
{
  "roles": {
    "bsa_analyst": {
      "view": ["FULL_NAME", "DOB", "ACCOUNT_ID", "STREET_ADDRESS", "CITY_STATE", "PHONE", "EMAIL", "BRANCH_NAME", "TEMPORAL", "AMOUNT"],
      "view_partial": ["SSN_FULL"],
      "deny": []
    },
    "teller": {
      "view": ["FULL_NAME", "ACCOUNT_ID", "PHONE"],
      "view_partial": [],
      "deny": ["SSN_FULL", "SSN_PARTIAL", "DOB", "STREET_ADDRESS", "EMAIL"]
    },
    "cfo": {
      "view": ["AMOUNT", "TEMPORAL", "BRANCH_NAME"],
      "view_partial": [],
      "deny": ["FULL_NAME", "SSN_FULL", "SSN_PARTIAL", "DOB", "ACCOUNT_ID", "STREET_ADDRESS", "PHONE", "EMAIL"]
    },
    "c_suite": {
      "view": ["AMOUNT", "TEMPORAL"],
      "view_partial": [],
      "deny": ["FULL_NAME", "SSN_FULL", "SSN_PARTIAL", "DOB", "ACCOUNT_ID", "STREET_ADDRESS", "CITY_STATE", "PHONE", "EMAIL", "BRANCH_NAME"]
    },
    "member_solutions": {
      "view": ["FULL_NAME", "DOB", "ACCOUNT_ID", "STREET_ADDRESS", "CITY_STATE", "PHONE", "EMAIL", "BRANCH_NAME"],
      "view_partial": ["SSN_FULL"],
      "deny": []
    }
  },
  "default_deny": true,
  "view_partial_behavior": {
    "SSN_FULL": "show_last_4"
  }
}
```

## Model Loading Strategy

NER models are loaded once at application startup and shared across all sessions. This avoids per-request model loading latency.

```python
class ModelRegistry:
    """
    Loaded at ForgeFrame init. Models persist in memory for application lifetime.
    """

    def __init__(self, config: DeIDConfig):
        self.ner_model = load_distilbert_ner(config.ner_model_path)      # ~250MB
        self.gliner_model = load_gliner_onnx(config.gliner_model_path)   # ~150MB
        # Total: ~400MB resident memory (fits easily in M5 Max 128GB)

    def get_ner_model(self):
        return self.ner_model

    def get_gliner_model(self):
        return self.gliner_model
```

## Error Propagation

| Error Source | ForgeFrame Behavior |
|-------------|-------------------|
| De-ID pipeline timeout (>200ms) | Return partial results (regex + NER only, skip GLiNER). Set warning flag on response. |
| NER model not loaded | Fallback to regex-only mode. Set degraded flag. Log critical alert. |
| Token vault encryption failure | Block query entirely. Return error to analyst. |
| RBAC role not found | Deny all re-identification. Return fully tokenized output. |
| Session expired mid-query | Create new session transparently. Log session renewal. |

## Metrics and Observability

The pipeline exposes metrics to ForgeFrame's observability layer:

```python
@dataclass
class DeIDMetrics:
    # Per-request metrics
    sanitize_latency_ms: float
    reidentify_latency_ms: float
    detections_count: int
    tokens_created: int
    layers_used: list[str]
    gliner_triggered: bool

    # Aggregate metrics (per session)
    total_pii_detected: int
    unique_entities: int
    false_positive_reports: int    # Analyst-reported
    missed_pii_reports: int        # Analyst-reported
```

These metrics feed into:
1. **Latency monitoring**: Alert if p95 latency exceeds 150ms
2. **Recall tracking**: Track missed PII reports over time to identify model degradation
3. **Usage analytics**: Which entity types are most frequently detected (informs fine-tuning priority)

## Deployment Checklist

Before the de-ID pipeline is activated in production:

- [ ] DistilBERT NER model fine-tuned and validated (see finetuning-assessment.md)
- [ ] GLiNER ONNX model downloaded and validated
- [ ] Regex patterns configured for target CU (account format, branch names)
- [ ] RBAC permissions file reviewed and approved by CU admin
- [ ] Device keychain initialized with master encryption key
- [ ] Token vault SQLite database created and encrypted
- [ ] Adversarial test suite passes minimum thresholds (see adversarial-test-suite.md)
- [ ] Latency benchmarks confirm <200ms total pipeline on target hardware
- [ ] Audit logging confirmed operational
- [ ] Session TTL and retention policies configured per CU compliance requirements

