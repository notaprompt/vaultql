# ADR-04: Multi-Tenant Isolation Model

**Status:** Accepted  
**Date:** 2026-02-22  
**Amends:** PRD Section 13.1.4  

---

## Context

VaultQL is initially deployed as a single-tenant, on-premise product: one credit union, one VaultQL instance, running on their hardware. However, the product roadmap and business model contemplate a future where VaultQL serves multiple institutions, either through:

- A managed service (VaultQL hosts infrastructure, institutions connect remotely).
- A CUSO or shared-services model (a Credit Union Service Organization runs VaultQL for its member CUs).
- A reseller/MSP model (a managed service provider deploys VaultQL for multiple small CUs).

The question: when multi-institution deployment arrives, should each institution get **dedicated compute** (separate process, separate database, separate inference runtime) or **shared compute with logical isolation** (single process, shared database with row-level tenancy, shared inference queue)?

This decision has implications for security, compliance, cost, and examiner perception.

## Decision

**Dedicated compute per institution with a shared orchestration layer.**

Specifically:

1. **Each institution gets its own isolated runtime:**
   - Separate Fastify process (or container).
   - Separate SQLite database file (schema whitelist, token mappings, audit logs, user accounts).
   - Separate inference queue (requests from Institution A never share queue position with Institution B).
   - Separate encryption keys (derived from institution-specific master key).

2. **A shared orchestration layer manages multi-instance lifecycle:**
   - Provisioning: spin up a new instance for a new institution.
   - Health monitoring: detect crashed or unresponsive instances.
   - Updates: rolling deployment of new VaultQL versions across instances.
   - Resource allocation: CPU/memory limits per instance.

3. **No shared database.** Institution data never co-mingles at the storage layer. There is no row-level tenant ID pattern.

4. **The orchestration layer does NOT have access to institution data.** It manages process lifecycle only. It cannot read institution databases, token mappings, or query logs.

## Rationale

1. **Examiner perception is the primary driver.** Credit union examiners (NCUA, state regulators) will ask: "Can another institution access your data?" With dedicated compute, the answer is unambiguous: "No. Our data is in a separate process with separate encryption keys on separate storage." With shared compute and logical isolation, the answer is: "No, because our row-level security is correctly implemented." The first answer is categorically stronger.

2. **Breach containment.** If an attacker compromises one institution's VaultQL instance, they gain access to that institution's data only. With shared compute, a vulnerability in the application layer could expose all tenants simultaneously.

3. **Compliance simplification.** Each institution's data residency, retention policy, and audit requirements can differ. With dedicated compute, each instance is independently configurable. With shared compute, these variations require complex conditional logic in a shared codebase.

4. **Performance isolation.** A large institution running heavy analytical queries does not degrade inference or query response times for other institutions.

5. **Cost is manageable at target scale.** See analysis below.

### Cost Analysis

Assumptions: Apple Silicon Mac Studio M4 Ultra (target hardware), 192GB RAM, ~$5,000 purchase cost. VaultQL process: ~500MB RAM baseline, ~2GB under load with a 7B parameter model.

| Scale | Dedicated Model | Shared Model | Notes |
|-------|----------------|--------------|-------|
| 10 institutions | 10 processes, ~20GB RAM | 1 process, ~4GB RAM | Both fit on single hardware. Dedicated uses 10x RAM but still <15% of 192GB. |
| 50 institutions | 50 processes, ~100GB RAM | 1 process, ~10GB RAM | Dedicated approaches 50% RAM. May need 2 hardware units. |
| 100 institutions | 100 processes, ~200GB RAM | 1 process, ~15GB RAM | Dedicated exceeds single hardware. Needs 2-3 units or move to containers on rack servers. |

At the 10-institution CUSO scale (realistic near-term), dedicated compute is trivially feasible on a single Mac Studio. At 50+, dedicated compute requires additional hardware or a shift to containerized deployment on rack-mount Apple Silicon (Mac Pro or Orchard-style clusters). This is a reasonable scaling point to have solved a revenue-funded infrastructure expansion.

**Shared compute was rejected** despite cost efficiency because the security and compliance downsides are disproportionate for a product serving regulated financial institutions. The incremental hardware cost is small relative to the per-institution revenue.

## Consequences

### Positive
- Strongest possible data isolation posture for examiner conversations.
- Breach containment is architectural, not logical.
- Each institution can be independently configured, updated, or rolled back.
- Simple mental model for support and debugging: one institution = one process.

### Negative
- Higher resource consumption (RAM, storage) per institution.
- Orchestration layer is additional infrastructure to build and maintain.
- Updates must be rolled across N instances (mitigated by rolling deployment).
- At 100+ institutions, requires infrastructure investment beyond a single machine.

### Risks
- At very large scale (500+ institutions), dedicated compute may become economically infeasible on Apple Silicon hardware. Mitigation: this is a good problem to have and would justify re-evaluation, likely moving to containerized deployment on standard server hardware with hardware security modules (HSMs) replacing Secure Enclave.

## Implementation Notes

### MVP (1-10 institutions)

MVP is single-tenant. No orchestration layer needed. The architecture is already "dedicated compute" -- there is only one instance.

The key MVP decision is: **do not introduce any multi-tenant patterns into the codebase.** No tenant ID columns, no tenant middleware, no shared connection pools. Keep the codebase single-tenant and add multi-tenancy at the orchestration layer later.

### Phase 2: CUSO Deployment (10-50 institutions)

Introduce a lightweight orchestration process:

```typescript
// orchestrator/src/instance-manager.ts

interface InstitutionInstance {
  institution_id: string;
  process_pid: number;
  port: number;
  data_dir: string;         // isolated data directory per institution
  status: 'starting' | 'running' | 'stopped' | 'error';
  version: string;          // VaultQL version running
  resource_limits: {
    max_memory_mb: number;  // RSS limit, enforced via OS cgroup or ulimit
    max_cpu_percent: number;
  };
}
```

The orchestrator:
- Starts each institution as a child process with `--data-dir` and `--port` flags.
- Monitors health via HTTP healthcheck endpoint per instance.
- Routes incoming requests via a reverse proxy (nginx or Caddy) based on institution subdomain or path prefix.
- Stores instance metadata in its own SQLite database (NOT in any institution database).

### Networking

Each institution instance listens on a unique port (e.g., 3001, 3002, ...). The orchestrator's reverse proxy maps:

```
cu-alpha.vaultql.local:443  -> localhost:3001
cu-beta.vaultql.local:443   -> localhost:3002
```

Or path-based:
```
vaultql.local/cu-alpha/*    -> localhost:3001
vaultql.local/cu-beta/*     -> localhost:3002
```

### Data Directory Structure

```
/var/vaultql/
  orchestrator/
    orchestrator.db           # instance metadata only
    orchestrator.log
  institutions/
    cu-alpha/
      vaultql.db              # institution data, schema, users
      token_mappings.db       # encrypted token store
      audit.db                # audit log
      inference.log
    cu-beta/
      vaultql.db
      token_mappings.db
      audit.db
      inference.log
```

### Migration Path from Single-Tenant

1. v1.0 (MVP): Single-tenant. Data in `~/.vaultql/data/`.
2. v2.0 (CUSO): Orchestrator introduced. Existing single-tenant deployment migrated to `institutions/<id>/` directory structure. Zero-downtime migration: copy data dir, start orchestrated instance, cut over DNS, decommission old process.
3. v3.0 (Scale): If 100+ institutions, evaluate containerization (Docker on Apple Silicon or move to standard rack servers with HSM).
