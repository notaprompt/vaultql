# WS-03: Ollama Concurrency Report

**Status**: Research Complete
**Date**: 2026-02-22
**Scope**: How Ollama handles concurrent requests, relevant configuration, and implications for VaultQL

---

## 1. Ollama Concurrency Model

Ollama provides three environment variables that govern concurrency behavior:

| Variable | Default | Purpose |
|---|---|---|
| `OLLAMA_NUM_PARALLEL` | Auto (4 or 1 based on memory) | Max concurrent requests **per loaded model** |
| `OLLAMA_MAX_QUEUE` | 512 | Max queued requests before 503 rejection |
| `OLLAMA_MAX_LOADED_MODELS` | 3 x GPU count (or 3 for CPU) | Max models resident in memory simultaneously |

### Request Lifecycle

1. Request arrives at Ollama HTTP API
2. If a slot is available (< `NUM_PARALLEL` active for that model), request begins immediately
3. If all slots are occupied, request enters a FIFO queue
4. If queue exceeds `MAX_QUEUE`, Ollama returns **503 Server Overloaded**
5. Ollama does **not** intentionally wait to fill a batch -- processing starts as soon as slots free up

### Batching Behavior

When multiple requests for the same model arrive simultaneously, Ollama groups them for joint processing. This is dynamic batch formation, not threshold-based. The server processes available requests together when GPU cycles are free.

### Memory Scaling Under Parallelism

**Critical**: Memory scales linearly with `NUM_PARALLEL`:

```
Required Memory = Base Model Size + (NUM_PARALLEL * Context Window * KV Cache per token)
```

Example for SQLCoder-34B Q4_K_M with 4K context:
- Base model: ~20 GB
- KV cache per parallel slot (4K ctx): ~0.5 GB
- At NUM_PARALLEL=1: ~20.5 GB
- At NUM_PARALLEL=4: ~22 GB
- At NUM_PARALLEL=8: ~24 GB

## 2. Performance Under Load

### Red Hat Benchmark Data (Ollama vs vLLM, August 2025)

| Metric | Ollama (default) | Ollama (tuned, NUM_PARALLEL=32) | vLLM |
|---|---|---|---|
| Peak throughput | 41 TPS | Plateaus below vLLM | 793 TPS |
| P99 latency | 673 ms | Improved but erratic | 80 ms |
| TTFT scaling | Rises dramatically with load | Improved | Stays low |
| ITL stability | Erratic above ~8 concurrent | Massive spikes at high concurrency | Stable to ~16 concurrent |

### Key Findings

1. **TTFT degrades sharply** as concurrency increases -- each queued request waits longer to begin
2. **Inter-token latency becomes erratic** at higher concurrency, with "head-of-line blocking" where one stalled request delays the entire batch
3. **Throughput plateaus** even when tuned for parallelism -- Ollama was designed primarily for single-user scenarios
4. At concurrency > 8, Ollama shows significant stability challenges

### Practical Concurrency Ceiling

Based on available benchmarks:
- **NUM_PARALLEL=1 to 4**: Stable, predictable latency
- **NUM_PARALLEL=4 to 8**: Usable but latency variance increases
- **NUM_PARALLEL > 8**: Erratic behavior, not recommended for production UX

## 3. Multiple Model Instances

Ollama does **not** support loading multiple instances of the same model. This is a known limitation and open feature request (GitHub issues #11196, #9054).

- You cannot load SQLCoder-34B twice to double throughput
- Ollama only allows multiple *different* models concurrently
- The only workaround is running multiple Ollama server processes on different ports, each binding to different hardware (relevant for multi-GPU, not for unified memory Apple Silicon)

For Apple Silicon with unified memory, running two Ollama processes would compete for the same memory bus -- no parallelism benefit, only contention.

## 4. Implications for VaultQL

### What This Means

1. Ollama is a **single-user-oriented inference server** that tolerates modest concurrency (4-8 parallel)
2. The PRD claim of "12-15 concurrent sessions" on Starter tier cannot be achieved via raw Ollama parallelism alone
3. VaultQL **must** implement its own request queue with priority management on top of Ollama
4. The queue is non-blocking for MVP (1-2 demo users) but is **production-critical architecture**

## 5. Recommended Ollama Configuration per Tier

### Starter Tier (Mac Studio M5 Max, 64 GB)

```bash
OLLAMA_NUM_PARALLEL=4
OLLAMA_MAX_QUEUE=64
OLLAMA_MAX_LOADED_MODELS=1
```

Rationale: 64 GB minus OS overhead (~8 GB) minus VaultQL app (~2 GB) leaves ~54 GB for inference. SQLCoder-34B Q4 at NUM_PARALLEL=4 uses ~22 GB, leaving headroom for context growth. The M5 Max's improved memory bandwidth (~600+ GB/s estimated, up from M4 Max's 546 GB/s) and GPU Neural Accelerators provide 19-27% faster token generation and up to 4x TTFT improvement vs M4.

### Professional Tier (Mac Studio M5 Ultra, 192 GB)

```bash
OLLAMA_NUM_PARALLEL=8
OLLAMA_MAX_QUEUE=128
OLLAMA_MAX_LOADED_MODELS=2
```

Rationale: 192 GB minus overhead (~12 GB) leaves ~180 GB. SQLCoder-34B Q4 at NUM_PARALLEL=8 uses ~24 GB. Can also keep a smaller fallback model loaded. The M5 Ultra's estimated ~1,100 GB/s memory bandwidth (up from M3 Ultra's 800 GB/s) provides substantial headroom for parallel inference slots.

> **Note on hardware availability**: The M5 Max Mac Studio is expected Spring 2026. The M5 Ultra Mac Studio is expected mid-2026 (June-September). Starter tier hardware is available at launch; Professional tier may require a short wait depending on VaultQL's go-to-market timeline.

---

## References

- Ollama FAQ: https://docs.ollama.com/faq
- Ollama parallel request handling (Glukhov, 2025): https://www.glukhov.org/post/2025/05/how-ollama-handles-parallel-requests/
- Ollama vs vLLM benchmarks (Red Hat, 2025): https://developers.redhat.com/articles/2025/08/08/ollama-vs-vllm-deep-dive-performance-benchmarking
- Multiple instances issue: https://github.com/ollama/ollama/issues/11196
- Parallel request issue: https://github.com/ollama/ollama/issues/358
