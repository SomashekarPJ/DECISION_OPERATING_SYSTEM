# DecisionOS v2

Deterministic Multi-Criteria Decision Analysis (TOPSIS / WSM), Predictive Backtesting, and Bounded Multi-Agent Decision Intelligence Platform.

---

## Key Capabilities

- **Dataset Ingestion, 100 GiB Quota & TTL Lifecycle:** Parses `CSV`, `XLSX`, `XLS`, `JSON`, and `NDJSON` files (including UTF-8 BOM stripping and blank header sanitization) via non-blocking Web Worker / columnar profiling, paired with server-tracked `100 GiB` quota enforcement, configurable TTL retention (`15 / 30 / 60 / 120` min), and instant raw data purge (`/api/ingest/*`) that leaves sealed contracts intact.
- **4-Agent Orchestra Pipeline + Groq/Gemini Failover:** Runs structured `Data -> Analysis -> Risk -> Recommendation` JSON stages (`/api/mission/run`) and plain-English Decision Advisor chat (`/api/chat`) strictly server-side. Decision Advisor prioritizes `GROQ_API_KEY` first with automatic 60-second cooldown failover to `GEMINI_API_KEY` (`gemini-4-hydrogen` -> `gemini-helium`), and seamlessly enters **Deterministic Mode** (`"Deterministic Summary"`) when quotas exhaust or `GENAI_ENABLED="false"`.
- **Deterministic TOPSIS/WSM & Monte Carlo Engine:** Executes `minMaxNormalize`, Shannon entropy weights, 6-decimal normalized criterion weights (`sum === 1.000000`), constant-column readiness gates, TOPSIS & WSM ranking, sensitivity sweeps (`±10% / ±20% / ±50%`), seeded Monte Carlo stability (`mulberry32`, `1,000` trials), and holdout predictive backtesting.
- **14 Exportable Chart Primitives & Selective ZIP Pack:** Synthesizes dataset-driven visualizations across 14 chart kinds (`timeseries`, `forecast_band`, `control_chart`, `pareto`, `variance_bridge`, `cohort_bar`, `scatter`, `histogram`, `box_plot`, `target_bullet`, `stacked_outcome`, `funnel`, `pivot_heatmap`, `correlation_heatmap`) with PNG/SVG export and selective PDF/JSON/PNG/CSV ZIP packaging.
- **Canonical SHA-256 Decision Contracts & Ledger:** Seals human approvals (`approve / revise / reject`) with deterministic sorted-key JSON SHA-256 digests (`crypto.subtle` + server `crypto` verification) in an append-only hash-chained ledger (`POST /api/contracts/approve`, `POST /api/contracts/verify`) enforcing `approver` RBAC (`analyst` receives `403 FORBIDDEN_ROLE`).

---

## Architecture Boundary: Deterministic Math vs. Advisory LLM

```text
+-----------------------------------------------------------------------------+
|                        CLIENT (React + TypeScript SPA)                      |
|  File Upload -> Web Worker Columnar Engine -> Pure MCDA & Confidence Math   |
|  (TOPSIS/WSM, Shannon Entropy, Seeded Monte Carlo, 14 Charts, Web Crypto)   |
+--------------------------------------+--------------------------------------+
                                       | Compact Aggregate Profile ONLY
                                       | (NO raw spreadsheet rows transmitted)
                                       v
+-----------------------------------------------------------------------------+
|                         EXPRESS SERVER (server.ts)                          |
|                                                                             |
|  Security Layer: Strict CORS Allowlist | CSP/HSTS/nosniff | Rate Limiters   |
|  Ingest & Governance: 100 GiB TTL Sessions | Approver RBAC | SHA-256 Ledger |
|                                                                             |
|  AI Router (server/llmRouter.ts):                                           |
|    Chat Priority #1: GROQ_API_KEY  --(429/err, 60s cooldown)--> GEMINI      |
|    Gemini Models:    gemini-4-hydrogen  --(fallback)-->  gemini-helium      |
|    Offline Fallback: GENAI_ENABLED=false / Exhausted --> Deterministic Chat |
+-----------------------------------------------------------------------------+
```

Official scores, rankings, probabilities, anomaly flags, and SHA-256 digests are **never** computed by LLMs.

---

## Prerequisites

- **Node.js:** `>= 20.0.0` (`v22.24.0` verified)
- **npm:** `>= 10.0.0`

---

## Quick Start

```bash
git clone <your-repo-url>
cd decision-os-v2
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:3000`. External AI keys in `.env` (`GROQ_API_KEY`, `GEMINI_API_KEY`) are optional—if omitted or if `GENAI_ENABLED="false"` is set, DecisionOS operates cleanly in Deterministic Mode.

### Fresh-Clone CI Verification

```bash
cp .env.example .env && npm install && npm test && npm run build
```

---

## Available Scripts

| Script | Command | Purpose |
| --- | --- | --- |
| `npm run dev` | `tsx server.ts` | Start full-stack Express + Vite middleware dev server on `PORT` (default `3000`) |
| `npm run build` | `vite build && esbuild server.ts ...` | Build production SPA (`dist/`) and bundled Express entry (`dist/server.cjs`) |
| `npm run start` | `node dist/server.cjs` | Run built production server (`NODE_ENV=production`) |
| `npm run lint` | `tsc --noEmit` | Run static verification checks |
| `npm run typecheck` | `tsc --noEmit` | TypeScript compilation check with zero emit |
| `npm test` | `tsx --test tests/decisionos.test.ts` | Run unit, HTTP integration, RBAC, failover, tamper, and bundle secret tests |
| `npm run benchmark` | `tsx scripts/benchmark.ts` | Benchmark 10×8 MCDA, 1,000-trial Monte Carlo, and 50K-row profiling |

---

## Deployment Notes

1. Set `NODE_ENV=production`, `PORT=3000` (or platform port), `APP_URL`, `ALLOWED_ORIGIN`, and server AI credentials (`GROQ_API_KEY`, `GEMINI_API_KEY`, or `GENAI_ENABLED="false"`).
2. Run `npm ci && npm run build && npm run start`.
3. Configure platform health probes against `GET /api/health` and readiness checks against `GET /api/ready`. In `NODE_ENV=production`, strict transport headers (`Strict-Transport-Security`) and reverse-proxy HTTPS redirects are enabled automatically (with health/ready endpoints exempted for probes).

---

## Honest Known Limitations

- **Upstream npm Dependency Advisories:** `xlsx@0.18.5` carries upstream high advisories with no newer patched release published to the public npm registry; `vite@6.x` carries dev-server middleware advisories (inactive in `npm run start` production mode). Parsing is bounded locally with strict extension and quota guards.
- **In-Memory Server Session & Ledger Store:** Server-side TTL upload sessions and the hash-chained governance ledger (`/api/contracts`) live in Node process memory (`Map` / frozen array), while browser sessions cache artifacts locally. Single-instance restarts clear server memory; downloaded JSON/ZIP contracts remain independently verifiable via `POST /api/contracts/verify`.
- **Header-Based RBAC Gate:** `/api/contracts/approve` validates `x-user-role: approver` vs `analyst`; enterprise multi-tenant deployments should pair this route with an authenticated SSO/JWT proxy.
- **VM Tail Latency on 1,000-Trial Monte Carlo:** `10×8` base MCDA averages `0.72 ms` (`< 12 ms`), and `1,000`-trial Monte Carlo averages `13.21 ms` with a `38.20 ms` p95 GC tail on shared 2-core VMs.

See [`KNOWN_LIMITATIONS.md`](./KNOWN_LIMITATIONS.md), [`SECURITY.md`](./SECURITY.md), and [`docs/RELEASE_READINESS_REPORT.md`](./docs/RELEASE_READINESS_REPORT.md) for full details.
