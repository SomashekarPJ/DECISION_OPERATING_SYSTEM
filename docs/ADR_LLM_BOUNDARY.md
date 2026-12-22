# ADR-001: Deterministic Core vs Advisory LLM Boundary

- **Status:** Accepted & Enforced
- **Scope:** DecisionOS v2 Scoring, Forecasting, 4-Agent Pipeline, Decision Advisor Chat, Contract Governance

## Context
Enterprise and analytical decision platforms face two unacceptable failure modes when LLMs compute scores directly or ingest arbitrary raw records:
1. **Non-determinism & Hallucinated Numbers:** Identical inputs yield varying weights/winners across model calls or rate limits.
2. **Data Leakage & Prompt Injection:** Sending raw customer/vendor rows exposes sensitive PII/operational tables and allows untrusted cell values to hijack instructions.

## Decision
DecisionOS enforces a strict architectural boundary between the **Deterministic Decision Engine** and the **Advisory AI Layer**:

1. **Deterministic Engine Owns Truth (`src/services/deterministicScoring.ts`, `predictiveEngine.ts`, `columnarEngine.ts`)**:
   - Columnar type/role detection, IQR/MAD outlier counts, correlation matrices, criterion readiness gates (constant-column & high-missingness rejection), 6-decimal `normalizeWeights`, Shannon entropy, TOPSIS & WSM closeness/scores, seeded `mulberry32` Monte Carlo simulations (`1,000` iterations, `seed = 20261221`), and holdout backtests execute **100% deterministically without any LLM**.
   - Every decision contract is serialized canonically (`canonicalJsonStringify`) and hashed via SHA-256 (`crypto.subtle.digest` on client, Node `crypto` verification on server).

2. **LLM Pipeline Is Strictly Advisory & Schema-Bound (`server/aiRoutes.ts`, `server/llmRouter.ts`)**:
   - Requests to `/api/mission/run` and `/api/chat` transmit **only** `CompactDatasetProfile` aggregate statistics (`min`, `max`, `mean`, `median`, `nullRatePct`, `iqrOutlierCount`, `topValues`) — **never raw dataset rows**.
   - All agent outputs must pass strict JSON schema + semantic validation (`validateStagePayload`). Any invalid/rate-limited stage halts with `failedStage` rather than substituting fake completion data.
   - Numeric claims returned by Decision Advisor chat are cross-checked against `structuredContext` (`verifierPassed`, `numbersChecked`).

3. **Graceful Offline / Degraded Fallback**:
   - When `GENAI_ENABLED=false` or all providers (`groq`, `gemini-4-hydrogen`, `gemini-helium`) are in 60s cooldown, `/api/chat` responds cleanly with explicitly badged deterministic summaries (`degradedMode: true`, `usedLlm: false`), preserving 100% core analytical usability.

## Consequences
- **Positive:** 100% reproducible mathematical rankings across runs (`50/50` verified), zero dependence on external LLM uptime to approve or audit contracts, minimal prompt token footprint, and clear separation of human governance responsibility.
- **Trade-off:** When GenAI is disabled or exhausted, the 4-agent narrative pipeline returns `503`/`429` rather than mimicking AI synthesis; users continue using deterministic rankings, charts, chat summary mode, and contract sealing uninterrupted.
