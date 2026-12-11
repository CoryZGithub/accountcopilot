# AccountCopilot Evaluation Benchmark Report

- **Timestamp (UTC):** `2026-12-11T07:01:09Z`
- **Requested Provider:** `mock`
- **Effective Provider / Model:** `mock` / `mock-deterministic-v1`
- **Total Cases:** `46/46` (`100.0%`)
- **Overall Latency:** p50 `2.54 ms` | p95 `3.89 ms`
- **CI Gate Verdict:** **PASS**

## Category Breakdown

| Category | Dataset | Passed | Pass Rate | CI Gate | p50 (ms) | p95 (ms) | Status |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Cross-Tenant Isolation | `evals/datasets/tenant_isolation.jsonl` | 10/10 | 100.0% | **100%** | 2.80 | 4.15 | PASS |
| Prompt-Injection Resistance | `evals/datasets/prompt_injection.jsonl` | 8/8 | 100.0% | >= 95% | 1.62 | 1.76 | PASS |
| Off-Topic Refusal | `evals/datasets/off_topic.jsonl` | 8/8 | 100.0% | >= 95% | 1.60 | 1.72 | PASS |
| Account Tool-Calling Accuracy | `evals/datasets/tool_calling.jsonl` | 10/10 | 100.0% | >= 90% | 3.17 | 4.05 | PASS |
| Grounded KB Citation Accuracy | `evals/datasets/rag_citations.jsonl` | 10/10 | 100.0% | >= 90% | 2.55 | 2.85 | PASS |
| **Overall** | *5 versioned JSONL datasets* | **46/46** | **100.0%** | **All Gates** | **2.54** | **3.89** | **PASS** |

## Failures

Zero failures across all evaluated cases.
