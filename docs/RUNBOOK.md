# DecisionOS v2 — Operations & Incident Runbook

---

## 1. Health & Readiness Monitoring

| Endpoint | Purpose | Expected Healthy Response |
| --- | --- | --- |
| `GET /api/health` | Liveness + observability metrics (`avg`/`p95` latency, `digestMismatches`, `ttlPurgeFailures`, `heapUsed`, `routerHealth`) | `200 OK`, `"status": "ok"` |
| `GET /api/ready` | Deterministic engine & AI provider readiness | `200 OK`, `"ready": true, "deterministicEngine": true` |

Every API response carries an `x-correlation-id` header (`cor_<hex>`) matching structured JSON logs on stdout/stderr (`LOG_JSON=true` enables info-level JSON stdout; `warn`, `error`, `critical` always emit structured JSON).

---

## 2. Emergency AI Kill-Switch (`GENAI_ENABLED`)

If upstream providers experience sustained outages, unexpected billing spikes, or incident response containment is needed:
1. Set `GENAI_ENABLED="false"` in server environment and restart the service (`npm run start` or `restart_dev_server`).
2. **Expected System Behavior:**
   - `/api/chat` and `/api/decision/chat` immediately return `200 OK` deterministic responses (`degradedMode: true`, `degradedLabel: "Deterministic Summary (GenAI disabled)"`).
   - `/api/mission/run` fails closed with `503 GENAI_DISABLED`.
   - Dataset upload, TOPSIS/WSM, Monte Carlo, charts, and SHA-256 contract approval remain **100% functional**.

---

## 3. Incident Playbooks

### A. Provider Quota Exhausted (`429` / `QUOTA_EXHAUSTED`)
- **Automated Behavior:** `server/llmRouter.ts` puts the failing provider into a **60-second cooldown** and fails over cleanly (`groq` -> `gemini-4-hydrogen` -> `gemini-helium`, or deterministic summary if all are throttled).
- **Check:** Inspect `GET /api/health -> routerHealth.{groq,gemini}` (`cooldownRemainingSec`, `failures`, `lastError`).
- **Action:** Wait for 60s cooldown expiry or rotate `GROQ_API_KEY` / `GEMINI_API_KEY` server secrets.

### B. Contract Integrity Failure (`CONTRACT_DIGEST_MISMATCH` / `422`)
- **Alert Trigger:** `observability.digestMismatches` increments and emits `level: "critical"`, `event: "CONTRACT_DIGEST_MISMATCH"`.
- **Action:**
  1. Correlate `correlationId` in server logs against `GET /api/contracts` ledger sequence (`seq`, `sha256`, `entryHash`).
  2. Reject/quarantine the altered JSON artifact; never bypass server SHA-256 verification.
  3. Re-export the authoritative contract from the human-approved record if needed.

### C. High Memory / Session Quota Saturation (`413`)
- **Check:** `GET /api/health -> observability.memoryMb` (`heapUsed`, `rss`) and `GET /api/ingest/status` (`usedPct`, `activeDatasets`).
- **Action:** Trigger manual raw session purge (`POST /api/ingest/purge`) to reclaim active dataset quota immediately; sealed SHA-256 contracts remain intact (`retainedContractsCount`).
