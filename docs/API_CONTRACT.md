# DecisionOS v2 — HTTP API Contract

All `/api/*` endpoints attach an `x-correlation-id` response header, emit structured JSON logs (`server/observability.ts`), enforce strict origin CORS allowlists, set OWASP security headers, and apply sliding-window rate limits (`120 req/min` default API tier, `30 req/min` heavy AI/compute tier).

---

## 1. Health & Readiness

### `GET /api/health`
Returns liveness, active GenAI kill-switch flag, per-provider router cooldown/health counters, HTTP latency (`avg`, `p95`), error/429 counters, digest mismatch count, TTL purge metrics, and process memory (`heapUsed`, `heapTotal`, `rss` in MB).

- **Response `200 OK`:**
  ```json
  {
    "status": "ok",
    "version": "2.1.0",
    "genaiEnabled": true,
    "geminiConfigured": true,
    "groqConfigured": true,
    "routerHealth": { "gemini": { "healthy": true, "cooldownRemainingSec": 0 }, "groq": { "healthy": true, "cooldownRemainingSec": 0 } },
    "observability": { "uptimeSec": 4, "totalRequests": 0, "digestMismatches": 0, "ttlPurgeFailures": 0, "memoryMb": { "heapUsed": 120.2 } }
  }
  ```

### `GET /api/ready`
Readiness check confirming deterministic engine readiness (`always true`) alongside per-provider AI availability.

- **Response `200 OK`:**
  ```json
  {
    "ready": true,
    "deterministicEngine": true,
    "genaiEnabled": true,
    "providersReady": { "groq": true, "gemini": true }
  }
  ```

---

## 2. Dataset Session & 100 GiB Quota Lifecycle (`/api/ingest/*`)

### `GET /api/ingest/status`
Sweeps expired TTL sessions and returns active datasets, `bytesUsed`, `quotaTotalBytes` (`107374182400` bytes / 100 GiB), `usedPct`, and `retainedContractsCount`.

### `POST /api/ingest/init`
Initializes a chunked upload session with validation.
- **Request JSON:** `{ "fileName": "vendors.csv", "expectedBytes": 1024, "ttlMinutes": 60, "datasetId": "optional_id" }`
- **Validation & Error Codes:**
  - `400 INVALID_FILENAME`: path traversal (`..`, `/`, `\`) or empty filename
  - `415 UNSUPPORTED_FILE_TYPE`: extension outside `.csv`, `.xlsx`, `.xls`, `.json`, `.ndjson`
  - `413`: `usedBytes + expectedBytes > QUOTA_TOTAL_BYTES`
- **Response `201 Created`:** `{ "ok": true, "uploadId": "upl_...", "datasetId": "...", "ttlMinutes": 60, "expiresAt": "ISO8601" }`

### `POST /api/ingest/chunk` & `POST /api/ingest/complete`
Streams chunk byte metadata (`404` if session expired/missing, `413` if quota exceeded) and marks session `active` with `rowCount` and dataset `fingerprint`.

### `POST /api/ingest/:id/extend` | `POST /api/ingest/purge` | `DELETE /api/ingest/:id`
Extends TTL (`15 | 30 | 60 | 120` minutes), purges all raw sessions immediately while preserving sealed contracts (`retainedContractsCount`), or deletes one session by ID.

### `POST /api/ingest/contracts/register`
Retains a sealed SHA-256 contract reference independently of TTL purge.
- **Header:** `x-user-role: approver` (`analyst` receives `403 FORBIDDEN_ROLE`)
- **Body:** `{ "id": "CTR-...", "sha256": "<64 hex>", "datasetId": "...", "datasetName": "..." }`

---

## 3. Governance & SHA-256 Audit Ledger (`/api/contracts/*`)

### `GET /api/contracts`
Returns append-only hash-chained governance ledger entries (most recent first), filterable by `?datasetId=...`.

### `POST /api/contracts/approve`
Records an explicit human `approve`, `revise`, or `reject` decision into the frozen hash-chained ledger.
- **Required Header:** `x-user-role: approver`
  - `analyst` or missing role -> `403 FORBIDDEN_ROLE` / `403 MISSING_ACTOR_ROLE`
- **Body:** `{ "action": "approve" | "revise" | "reject", "sha256": "<optional client digest>", "note": "...", "payload": CanonicalDecisionContractPayload }`
- **Verification:** Recomputes canonical sorted-key JSON SHA-256 digest on the server; returns `400 DIGEST_MISMATCH` if `clientSha256` disagrees.
- **Response `201 Created`:** `{ "ok": true, "contract": { "id", "sha256", "action", "seq", "entryHash", "recordedAt", "payload" } }`

### `POST /api/contracts/verify`
Recomputes canonical SHA-256 digest of a submitted `payload` and checks ledger membership.
- **Body:** `{ "sha256": "<64 hex>", "payload": { ... } }`
- **Response `200 OK`:** `{ "ok": true, "valid": true, "computedSha256": "...", "recordedInLedger": true, "ledgerSeq": 1 }`
- **Response `422 Unprocessable Entity`:** `{ "ok": false, "valid": false, "code": "DIGEST_MISMATCH", "computedSha256": "...", "expectedSha256": "..." }`

---

## 4. 4-Agent Advisory Pipeline & Grounded Chat

### `POST /api/mission/run` (Rate-limited: `30 req/min`)
Runs `Data -> Analysis -> Risk -> Recommendation` strictly over `CompactDatasetProfile` (no raw rows).
- Supports partial retry via `retryStage` + `existingOutputs`.
- Fails closed cleanly without fabricating completed stages:
  - `429 QUOTA_EXHAUSTED` (includes `cooldownRemainingSec`, `failedStage`)
  - `503 GENAI_DISABLED` / `MISSING_API_KEYS`
  - `422 SCHEMA_VALIDATION_ERROR`
  - `502 UPSTREAM_LLM_ERROR`

### `POST /api/chat` and `POST /api/decision/chat` (Rate-limited: `30 req/min`)
Answers business questions using **Decision Advisor** grounded strictly in computed `structuredContext`.
- **Priority & Failover:** Groq primary -> Gemini (`gemini-4-hydrogen` -> `gemini-helium`) fallback.
- **Validation:** `400` if `question` is empty or `> 1000` chars, or `profile` is missing.
- **Degraded Offline Mode (`200 OK`):** When `GENAI_ENABLED=false`, API keys are absent, or all AI quotas are exhausted, returns `degradedMode: true`, `usedLlm: false`, `providerUsed: "deterministic"`, `degradedLabel` (`"Deterministic Summary (AI quota exhausted)"` or `"Deterministic Summary (GenAI disabled)"`), and `bannerMessage` computed strictly from local MCDA/forecast numbers.
