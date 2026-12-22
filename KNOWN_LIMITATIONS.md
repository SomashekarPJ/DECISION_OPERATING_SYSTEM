# Known Limitations & Residual Risk Register

This document provides an honest accounting of residual engineering, dependency, scale, and operational limitations observed during the DecisionOS v2 Release Readiness pass, along with concrete mitigations.

---

## 1. Upstream npm Dependency Advisories (`bun audit`)

Running `bun audit` against `bun.lock` identifies `22` upstream advisories (`2 critical, 8 high, 8 moderate, 4 low`). Most cannot be resolved cleanly via `npm audit fix` or semver bumps on the npm public registry without breaking changes:

1. **`xlsx@0.18.5` (Prototype Pollution & ReDoS — 2 High advisories)**
   - *Cause:* SheetJS stopped publishing newer releases (`0.19.3+` / `0.20.2+`) to the public npm registry; `0.18.5` is the newest version available on npmjs.org.
   - *Mitigation:* Workbook parsing runs strictly client-side inside the user's browser session on user-supplied spreadsheets; server routes only accept validated extensions (`.csv`, `.xlsx`, `.xls`, `.json`, `.ndjson`), strip path-traversal characters, and enforce rate/payload limits. Future release roadmap: evaluate replacing `xlsx` with `exceljs` or SheetJS CDN tarball with pinned integrity hash.

2. **`vite@6.4.3` & `source-map-js@1.2.1` (Development-time advisories — 1 Critical, 1 High, 3 Moderate, 1 Low)**
   - *Cause:* `vite@6.x` dev-server middleware vulnerabilities (`GHSA-p4f5-76q4-ffq7` fixed in `6.4.6`) and transitive `postcss -> source-map-js`.
   - *Mitigation:* Production deployments run `npm run build` followed by `npm run start` (`node dist/server.cjs`), where Vite dev middleware is completely inactive (`NODE_ENV=production`). Furthermore, HMR/WebSockets are disabled in the sandbox, and strict CORS + security headers are applied to all endpoints.

3. **`express` transitive dependencies (`proxy-addr@2.0.7`, `body-parser@1.20.8`, `qs@6.15.3/6.16.0`)**
   - *Cause:* Locked inside Express `4.21.2`.
   - *Mitigation:* Express runs with `app.set('trust proxy', 1)`, `app.disable('x-powered-by')`, JSON body size limit (`20mb`), and sliding-window rate limiting (`120 req/min` general API, `30 req/min` compute tier).

4. **`papaparse@5.7.0` (1 High ReDoS on pathological quoted CSV)** & **`jspdf > dompurify@3.4.16` (5 advisories)** & **`@google/genai > ws@8.21.3` (1 High)**
   - *Mitigation:* CSV parsing executes locally inside browser memory, `jsPDF` only renders deterministic platform-generated text/charts (never arbitrary untrusted HTML), and outbound GenAI WebSockets are not opened unless explicitly invoked on server SDK transport.

---

## 2. Persistence & Multi-Instance State (`In-Memory` Session & Ledger Store)

- **Limitation:** Upload session metadata (`server/ingestRoutes.ts`), TTL purge state, provider cooldown tracking (`server/llmRouter.ts`), observability counters (`server/observability.ts`), and the append-only governance ledger (`server/governanceRoutes.ts`) are stored in Node process memory (`Map` / frozen array), while browser sessions also cache sealed contracts locally in IndexedDB/`localStorage`.
- **Impact:** Restarting the Node.js server clears in-memory upload sessions and resets `/api/contracts` server memory; horizontal scaling across multiple containers does not share ledger entries or quota counters.
- **Mitigation:** Sealed Decision Contracts downloaded as JSON/ZIP carry full canonical payloads and deterministic SHA-256 digests verifiable via `POST /api/contracts/verify` even after server restarts. For multi-replica enterprise deployment, back `governanceRoutes.ts` and `ingestRoutes.ts` with a persistent relational store (e.g., PostgreSQL / Cloud SQL) or append-only storage bucket.

---

## 3. Authentication vs Role Header Enforcement

- **Limitation:** The `POST /api/contracts/approve` and `POST /api/ingest/contracts/register` RBAC gate enforces separation between `analyst` (`403 FORBIDDEN_ROLE`) and `approver` (`201`) using explicit `x-user-role` request headers rather than a full external OAuth/JWT identity provider (IdP).
- **Mitigation:** In multi-user production environments behind an identity-aware proxy or SSO gateway, map authenticated IdP claims (`roles: ['approver']`) into a signed server session or verified JWT middleware before hitting `/api/contracts/approve`.

---

## 4. Monte Carlo Tail Latency & Very Large Local Spreadsheets

- **Benchmark Observation (`npm run benchmark`):** On a 2-core, 4 GB Linux container (`Node v22.24.0`), `10x8` deterministic MCDA recalculation averaged **0.72 ms** (well under `< 12 ms`), while `1,000`-iteration Monte Carlo simulation averaged **13.21 ms** with a **p95 of 38.20 ms** (0.20 ms over the `38 ms` p95 nominal budget during V8 GC pauses).
- **Large File Ceiling:** Client-side Web Worker CSV/XLSX parsing streams cleanly at `~173k rows/sec` in memory (`~37.4 MB` heap peak for `50,000` rows), but multi-hundred-MB single files on low-RAM browsers can hit browser tab memory limits. Chunked `/api/ingest/init` -> `/chunk` tracks the 100 GiB session quota, while extremely large tabular workloads (`> 500k` rows) should be pre-aggregated or sampled before browser upload.

---

## 5. esbuild CJS `import.meta.url` Build Warning

- **Observation:** `npm run build` bundles `server.ts` with `--format=cjs`, emitting one esbuild warning at `server.ts:56` (`import.meta.url` empty in CJS). Static file fallback uses `process.cwd()` / resolved `dist/` path rather than crashing; switching server bundling to ESM or `import.meta.dirname` polyfill eliminates the warning in future releases.
