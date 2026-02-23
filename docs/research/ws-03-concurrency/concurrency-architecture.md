# WS-03: Concurrency Architecture

**Status**: Research Complete
**Date**: 2026-02-22
**Scope**: Request queuing architecture for VaultQL to manage concurrent NLP-to-SQL inference

---

## 1. Problem Statement

Ollama provides basic FIFO queuing and limited parallelism (NUM_PARALLEL=4-8 practical max). VaultQL needs:

1. **Priority-aware queuing** -- BSA compliance queries must not wait behind ad-hoc analytics
2. **ABAC-scoped priority** -- Role determines queue priority lane
3. **User-facing queue transparency** -- Users see position and estimated wait
4. **Graceful degradation** -- Overflow routes to smaller model or returns helpful messaging
5. **Rate limiting** -- Prevent a single user/role from monopolizing inference capacity

Ollama's built-in queue is a black box FIFO with no priority support. VaultQL must own the queue.

## 2. Architecture Decision: Queue Strategy

### Options Evaluated

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| **Redis-backed task queue** | Battle-tested, persistent, pub/sub, sorted sets for priority | External dependency, operational overhead, overkill for single-node | Reject for MVP |
| **In-process async queue** | Zero dependencies, low latency, simple | Lost on process crash, no persistence | **Select for MVP** |
| **ForgeFrame-native queue** | Integrated with ABAC context, schema-aware | Does not exist yet, would need to be built | Defer to v2 |
| **BullMQ (Node.js)** | Priority queues, rate limiting, retries | Redis dependency | Reject for MVP |

### Selected: In-Process Priority Queue

For MVP and Starter tier, an in-process priority queue in the VaultQL backend is the right choice:
- No external dependencies
- Sub-millisecond queue operations
- Full control over priority, rate limiting, and degradation
- Sufficient for single-node deployment (Mac Studio)

For production Professional tier, consider migrating to Redis-backed queue if multi-process or crash recovery becomes important.

## 3. Queue Architecture

### Component Diagram

```
[User Session] --> [VaultQL API Gateway]
                        |
                        v
              [ABAC Policy Engine]
                  |           |
                  v           v
          [Priority Router]  [Rate Limiter]
                  |
                  v
          [Priority Queue]
          /       |       \
     [P0 Lane] [P1 Lane] [P2 Lane]
          \       |       /
                  v
          [Ollama Dispatcher]
          (manages NUM_PARALLEL slots)
                  |
                  v
          [Ollama Server]
```

### Priority Lanes

| Lane | Priority | Roles | Use Cases | Max Queue Depth |
|---|---|---|---|---|
| P0 - Critical | Highest | BSA Analyst, Compliance Officer | CTR review, SAR investigation, OFAC checks | 32 |
| P1 - Standard | Medium | Branch Manager, Loan Officer, CFO | Portfolio queries, member lookups, financial reports | 64 |
| P2 - Background | Lowest | All roles | Ad-hoc analytics, exploratory queries, scheduled reports | 128 |

### Dispatch Logic

```
function dispatch(request):
    lane = assignLane(request.user.role, request.queryType)

    if rateLimiter.isThrottled(request.user):
        return 429 Too Many Requests

    if queue[lane].isFull():
        return degradation.handle(request, lane)

    queue[lane].enqueue(request)

    // Dispatcher pulls from P0 first, then P1, then P2
    // Uses weighted fair queuing to prevent P2 starvation
```

### Weighted Fair Queuing

To prevent lower-priority lanes from starving:
- For every 4 requests dispatched from P0, dispatch 2 from P1 and 1 from P2
- Weights: P0=4, P1=2, P2=1
- If a higher-priority lane is empty, its slots flow to lower lanes
- Maximum wait time for any lane: configurable (default P2 max wait = 60 seconds)

## 4. Rate Limiting

### Per-User Limits

| Tier | Queries/Minute/User | Burst Allowance |
|---|---|---|
| Starter | 5 | 10 (token bucket, refills at 5/min) |
| Professional | 10 | 20 |

### Per-Role Aggregate Limits

| Role Group | Max Concurrent In-Flight | Rationale |
|---|---|---|
| BSA/Compliance | No limit | Regulatory work must not be throttled |
| Operations | 50% of NUM_PARALLEL slots | Prevent ops queries from blocking compliance |
| Ad-hoc | 25% of NUM_PARALLEL slots | Background work gets remaining capacity |

## 5. Queue State and Observability

### Queue Metadata (Per Request)

```typescript
interface QueuedRequest {
  id: string;
  userId: string;
  role: string;
  lane: 'P0' | 'P1' | 'P2';
  enqueuedAt: number;       // timestamp
  estimatedWait: number;    // seconds, computed from queue depth and avg generation time
  queryHash: string;        // for deduplication
  status: 'queued' | 'processing' | 'completed' | 'degraded' | 'rejected';
}
```

### Metrics to Track

| Metric | Purpose |
|---|---|
| Queue depth per lane | Capacity planning, degradation trigger |
| Average wait time per lane | SLA monitoring |
| P99 wait time | UX quality |
| Queries/minute by role | Usage patterns |
| Degradation events | Capacity adequacy |
| Ollama slot utilization | Infrastructure sizing |

### Admin Dashboard (Post-MVP)

- Real-time queue depth visualization
- Historical throughput charts
- Per-role usage breakdown
- Degradation event log

## 6. Deduplication

If two users submit identical queries within a short window, the second should receive the cached result rather than generating it again.

### Strategy

1. Hash the normalized query text (lowercase, trimmed, whitespace-collapsed)
2. Check in-flight request cache (TTL: 30 seconds)
3. If match found, attach second requester as a subscriber to the same inference
4. Both receive the result when generation completes

This is most valuable during morning BSA review when multiple analysts may run similar CTR queries.

## 7. Implementation Plan

### MVP (Phase 1) -- Non-Blocking

The queue is simple enough that MVP can use Ollama's built-in FIFO for 1-2 demo users. No custom queue needed for demo.

### Production (Phase 2) -- Required

| Component | Effort | Priority |
|---|---|---|
| In-process priority queue | 2-3 days | High |
| ABAC-to-lane mapping | 1 day | High |
| Rate limiter (token bucket) | 1 day | Medium |
| Queue position SSE endpoint | 1 day | Medium |
| Deduplication cache | 1 day | Low |
| Metrics collection | 1-2 days | Medium |
| Degradation routing | 1-2 days | High |

**Total estimated effort**: 8-12 engineering days for full production queue

### Phase 3 -- Scale (If Needed)

- Migrate to Redis-backed queue for crash recovery
- Multi-process support for Professional tier
- Evaluate llama.cpp server as Ollama replacement for better concurrency

---

## References

- Ollama concurrency model: see ollama-concurrency-report.md
- Load capacity per tier: see load-model.md
- Degradation policy: see degradation-policy.md
