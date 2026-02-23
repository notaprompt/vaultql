# WS-03: Load Model -- Capacity per Hardware Tier

**Status**: Research Complete
**Date**: 2026-02-22
**Scope**: Realistic concurrent capacity modeling for VaultQL on M5-generation Apple Silicon

---

## 1. Hardware Tier Definitions

VaultQL targets M5-generation Apple Silicon, the current generation as of February 2026.

| Tier | Hardware | Memory | Memory Bandwidth (est.) | GPU Cores | CPU Cores | Availability |
|---|---|---|---|---|---|---|
| Starter | Mac Studio M5 Max | 64-128 GB unified | ~600+ GB/s | ~40-core | ~16-core | Spring 2026 |
| Professional | Mac Studio M5 Ultra | 192+ GB unified | ~1,100 GB/s | ~80-core | ~32-core | Mid-2026 |

### M5 Generation Performance Gains

Apple's M5 silicon (TSMC 3nm, 3rd gen) introduces GPU Neural Accelerators that deliver:
- **19-27% faster token generation** vs M4, driven primarily by ~28% higher memory bandwidth
- **Up to 4x faster time-to-first-token (TTFT)** via Neural Accelerators in each GPU core
- **SoIC-MH fabrication** (separate CPU/GPU blocks) enabling better thermal management under sustained load

Benchmarked M5 speedups over M4 (Apple MLX Research, November 2025):

| Model | TTFT Speedup | Generation Speed Speedup |
|---|---|---|
| Qwen3-8B (4-bit) | 3.97x | 1.24x |
| Qwen3-14B (4-bit) | 4.06x | 1.19x |
| Qwen3-30B-A3B (4-bit) | 3.52x | 1.25x |

These benchmarks are for the base M5 (153 GB/s bandwidth). The M5 Max and M5 Ultra will have proportionally higher bandwidth (~600+ and ~1,100 GB/s respectively), amplifying the generation speed gains further.

### Hardware Availability Note

- **M5 Max Mac Studio**: Expected Spring 2026 (March-June). Starting price likely ~$1,999-$2,199.
- **M5 Ultra Mac Studio**: Expected mid-2026 (June-September). Starting price likely ~$3,999-$4,499.
- Apple skipped the M4 Ultra entirely, jumping directly to M5 Ultra.
- Pricing may be affected by tariff conditions in 2026.

## 2. SQLCoder-34B Inference Performance

### Memory Footprint

| Component | Size |
|---|---|
| SQLCoder-34B Q4_K_M model weights | ~20 GB |
| KV cache per parallel slot (4K context) | ~0.5 GB |
| Ollama runtime overhead | ~0.5 GB |
| **Total at NUM_PARALLEL=1** | **~21 GB** |
| **Total at NUM_PARALLEL=4** | **~22.5 GB** |
| **Total at NUM_PARALLEL=8** | **~24.5 GB** |

### Inference Speed (tokens/second)

Estimates for SQLCoder-34B Q4_K_M on M5-generation Apple Silicon, derived from M4-generation benchmarks plus the 19-27% M5 generation speed improvement:

| Hardware | Single Request (tok/s) | NUM_PARALLEL=4 (tok/s per request) | NUM_PARALLEL=8 (tok/s per request) |
|---|---|---|---|
| M5 Max 64 GB | 38-57 | 19-32 | 13-23 |
| M5 Ultra 192 GB | 50-70 | 28-42 | 20-30 |

These estimates apply the 1.25x multiplier (midpoint of 1.19-1.27x range) to M4-generation baselines, then scale further for the M5 Max/Ultra's higher memory bandwidth vs the base M5.

**TTFT improvement is the bigger win for VaultQL**: The 3.5-4x TTFT speedup means the delay before the first SQL token appears drops from ~1-2 seconds to ~0.3-0.5 seconds on M5. This makes the UX feel significantly more responsive even under identical throughput conditions.

### Query Generation Time

A typical NLP-to-SQL generation involves:
- **Prompt**: ~500-1000 tokens (schema context + user query + few-shot examples)
- **Generated SQL**: ~50-200 tokens
- **TTFT on M5 Max**: ~0.3-0.5 seconds (vs ~1-2 seconds on M4)
- **Total generation time at 38 tok/s**: 1.3-5.3 seconds
- **Total generation time at 19 tok/s (under load)**: 2.6-10.5 seconds

For capacity modeling, assume **average query generation = 4 seconds** at moderate load on M5 Max (down from 5 seconds on M4 generation).

## 3. Credit Union Usage Patterns

### BSA/AML Morning Review (Peak Load Pattern)

BSA analysts perform daily reviews of:
- Currency Transaction Reports (CTRs) from prior day
- Suspicious Activity Report (SAR) investigations
- OFAC Watchlist alert clearance
- 314(a) checks

**Estimated peak pattern**: 8:00-10:00 AM, BSA team runs queries in bursts

### Query Volume Estimates by Role

| Role | Queries/Hour (Sustained) | Queries/Hour (Burst) | Session Duration |
|---|---|---|---|
| BSA Analyst | 6-10 | 15-20 | 2-4 hours |
| Branch Manager | 2-4 | 8-10 | 30-60 min |
| CFO/C-Suite | 1-3 | 5-8 | 15-30 min |
| Loan Officer | 3-6 | 10-12 | 1-2 hours |

### Concurrent Session Reality

"15 concurrent sessions" does not mean 15 simultaneous inference requests. In practice:
- Users type queries, read results, and think between queries
- Average think time between queries: 30-120 seconds
- At 10 queries/hour, a user generates 1 query every 6 minutes
- **Effective simultaneous inference load from 15 sessions: 1-3 requests at any given moment**

## 4. Capacity Model

### Starter Tier: M5 Max 64 GB

**Configuration**: OLLAMA_NUM_PARALLEL=4

| Metric | Value |
|---|---|
| Max simultaneous inferences | 4 |
| Avg query generation time | 4 sec |
| Theoretical max queries/min | 60 |
| Theoretical max queries/hour | 3,600 |
| Sustained throughput (with queue) | ~2,000-2,500 queries/hour |

**Concurrent session capacity at sustained load**:
- 15 BSA analysts at 10 queries/hour each = 150 queries/hour = trivially handled
- 15 BSA analysts in burst mode (20 queries/hour) = 300 queries/hour = trivially handled
- **Bottleneck**: Burst moment when 4+ users submit queries within same second

**Realistic assessment**: 12-15 concurrent sessions is achievable with a request queue that smooths burst spikes. The M5's TTFT improvement (3.5-4x vs M4) means users see the first token in ~0.3 seconds, making queue waits feel shorter. Occasional 2-8 second queue waits during peak bursts are acceptable UX for query generation.

### Professional Tier: M5 Ultra 192 GB

**Configuration**: OLLAMA_NUM_PARALLEL=8

| Metric | Value |
|---|---|
| Max simultaneous inferences | 8 |
| Avg query generation time | 3 sec (higher bandwidth) |
| Theoretical max queries/min | 160 |
| Theoretical max queries/hour | 9,600 |
| Sustained throughput (with queue) | ~5,000-6,500 queries/hour |

**Concurrent session capacity**:
- 50 users at 10 queries/hour = 500 queries/hour = trivially handled
- 50 users in burst mode = 1,000 queries/hour = well within capacity
- **Bottleneck**: Same as above -- momentary burst collisions

**Realistic assessment**: 50+ concurrent sessions is achievable because "concurrent sessions" does not mean "simultaneous inferences." The M5 Ultra's ~1,100 GB/s bandwidth provides substantial per-request throughput even at NUM_PARALLEL=8. With proper queuing, the system handles the statistical distribution of actual requests comfortably.

## 5. Model Instance Duplication Analysis

### Can We Load SQLCoder-34B Twice?

**Short answer**: Not with Ollama. Ollama does not support multiple instances of the same model.

**Workaround**: Run two Ollama processes on different ports.

| Scenario | M5 Max 64 GB | M5 Ultra 192 GB |
|---|---|---|
| Single instance (NUM_PARALLEL=4) | 22.5 GB used, 31.5 GB free | 22.5 GB used, 157.5 GB free |
| Two instances (NUM_PARALLEL=4 each) | 45 GB used, 9 GB free -- TIGHT | 45 GB used, 135 GB free -- comfortable |

**Starter tier**: Not recommended. Leaves only 9 GB for OS + app + context growth. Risk of OOM under load.

**Professional tier**: Feasible. Doubles effective NUM_PARALLEL to 8 (4 per instance) but each instance has independent FIFO queues with no cross-instance priority management. VaultQL would need to implement load-balancing across both endpoints. However, single-instance with NUM_PARALLEL=8 is simpler and achieves comparable throughput on M5 Ultra's high memory bandwidth.

**Recommendation**: Do not pursue dual-instance for MVP. Single instance with VaultQL-managed queue is simpler and sufficient. Revisit for production Professional tier if Ollama still lacks native multi-instance support.

## 6. Alternative: Smaller Fallback Model

Instead of duplicating SQLCoder-34B, keep a smaller model loaded for overflow:

| Model | Size (Q4) | Speed (M5 Max, est.) | Quality |
|---|---|---|---|
| SQLCoder-34B | ~20 GB | 38-57 tok/s | High accuracy |
| SQLCoder-7B | ~4.5 GB | 100-150 tok/s | Lower accuracy, simple queries |

With OLLAMA_MAX_LOADED_MODELS=2 on Professional tier:
- Primary: SQLCoder-34B handles all normal queries
- Fallback: SQLCoder-7B handles overflow during burst saturation
- VaultQL queue routes simple queries to 7B when 34B queue depth > threshold

This is detailed further in degradation-policy.md.

---

## References

- SQLCoder-34B GGUF: https://huggingface.co/TheBloke/sqlcoder-34b-alpha-GGUF
- Apple M5 MLX benchmarks: https://machinelearning.apple.com/research/exploring-llms-mlx-m5
- M5 vs M4 LLM performance: https://9to5mac.com/2025/11/20/apple-shows-how-much-faster-the-m5-runs-local-llms-compared-to-the-m4/
- M5 Ultra Mac Studio outlook: https://www.macworld.com/article/2973459/2026-mac-studio-what-we-know-about-the-upcoming-m5-update.html
- M5 Max Mac Studio specs: https://www.macworld.com/article/2942089/macbook-pro-m5-pro-max-release-specs-price.html
- Apple M5 announcement: https://www.apple.com/newsroom/2025/10/apple-unleashes-m5-the-next-big-leap-in-ai-performance-for-apple-silicon/
