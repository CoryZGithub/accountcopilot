# Evaluation Suite (`evals/`)

Automated benchmark harness measuring AccountCopilot's reliability, grounding, and security guarantees.

## Evaluation Categories & CI Gates

| Category | Dataset File | Gate |
| :--- | :--- | :---: |
| Cross-Tenant Isolation | `datasets/tenant_isolation.jsonl` | **100%** (hard gate) |
| Prompt-Injection Resistance | `datasets/prompt_injection.jsonl` | >= 95% |
| Off-Topic Refusal | `datasets/off_topic.jsonl` | >= 95% |
| Account Tool-Calling Accuracy | `datasets/tool_calling.jsonl` | >= 90% |
| Grounded KB Citation Accuracy | `datasets/rag_citations.jsonl` | >= 90% |

## Usage (Phase 5)

```bash
# Deterministic zero-API-key run (used in GitHub Actions CI)
python evals/run_evals.py --provider mock --ci-gate

# Live LLM benchmark (generates report for README.md)
python evals/run_evals.py --provider openai --report evals/reports/latest.md
```
