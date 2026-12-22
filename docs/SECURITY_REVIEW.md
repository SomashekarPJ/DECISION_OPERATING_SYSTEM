# DecisionOS v2 — Security Review (OWASP & NIST Alignment)

- **Scope:** Express API (`server.ts`, `server/*.ts`), Client Engine & Sanitization (`src/services/*.ts`), Production Build (`dist/`)
- **Standards Referenced:** OWASP Top 10 (API/Web), NIST SP 800-53 / SSDF Practices

---

## 1. Secret Management & Bundle Hygiene
- **Control:** `GEMINI_API_KEY` and `GROQ_API_KEY` are accessed strictly via `process.env` inside server modules (`server/llmRouter.ts`, `server.ts`). No `VITE_*` prefixes are used for credentials.
- **Verification:** `tests/decisionos.test.ts` scans all generated JS files in `dist/assets/*.js` after `npm run build` for credential prefixes (`AIza`, `gsk_`) and environment variable names (`GEMINI_API_KEY`, `GROQ_API_KEY`). **Result: 0 matches.**

## 2. Transport, CORS & HTTP Security Headers (`server/securityMiddleware.ts`)
- **Strict CORS Allowlist:** Cross-origin browser calls to `/api/*` from non-allowlisted origins are rejected with `HTTP 403 CORS_FORBIDDEN` (`Vary: Origin` included). Allowed origins are restricted to `APP_URL`, `ALLOWED_ORIGINS`, same-host origin, and `localhost:3000`.
- **Hardened Headers:** `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(), microphone=(), camera=()`, `X-DNS-Prefetch-Control: off`, `Content-Security-Policy` (`object-src 'none'`, `base-uri 'self'`), and `X-Powered-By` disabled.
- **Production TLS Enforcement:** `Strict-Transport-Security` header + HTTP-to-HTTPS redirect (`301`) when `NODE_ENV=production` and `x-forwarded-proto === 'http'` (health probes `/api/health` and `/api/ready` exempted for orchestrators).

## 3. Input Validation, Upload Hardening & DoS Protection
- **Ingest Validation (`server/ingestRoutes.ts`):** Rejects non-allowlisted extensions (`.exe`, etc. -> `415 UNSUPPORTED_FILE_TYPE`), blocks path-traversal characters (`..`, `/`, `\` -> `400 INVALID_FILENAME`), and enforces the `100 GiB` quota ceiling (`413`).
- **Rate Limiting (`src/services/dosProtection.ts`):** Sliding-window IP limiters throttle `/api/*` at `120 req/min` and `/api/mission/run`, `/api/chat`, `/api/decision/chat` at `30 req/min` (`429 TOO_MANY_REQUESTS` + `Retry-After`).
- **Prompt Injection Encapsulation (`src/services/securitySanitizer.ts`):** Control characters are stripped, prompt length bounded, override patterns redacted, XML delimiters escaped, and untrusted queries wrapped in `<user_inquiry origin="untrusted_client">`.

## 4. Access Control & Tamper-Evident Audit Ledger (`server/governanceRoutes.ts`)
- **RBAC:** Governance endpoints (`POST /api/contracts/approve`, `POST /api/ingest/contracts/register`) require `x-user-role: approver`. Unprivileged `analyst` or missing-role requests are denied with `403 FORBIDDEN_ROLE`.
- **Cryptographic Integrity:** Canonical sorted-key JSON SHA-256 digests (`canonicalJsonStringify`) are recomputed server-side and chained (`prevEntryHash -> entryHash`) in an `Object.freeze` append-only ledger. `POST /api/contracts/verify` immediately flags any single-field tampering with `422 DIGEST_MISMATCH`.

## 5. Dependency Audit Summary (`bun audit`)
- **`bun audit` Baseline:** `22` upstream advisories (`2 critical, 8 high, 8 moderate, 4 low`) across `bun.lock`:
  - Direct dependencies: `xlsx@0.18.5` (2 high — no patched version on npm public registry), `papaparse@5.7.0` (1 high), `vite@6.4.3` (1 critical, 1 high, 3 moderate, 1 low — dev-only; inactive in `npm run start`).
  - Transitive dependencies: `express` (`proxy-addr@2.0.7`, `body-parser@1.20.8`, `qs`), `jspdf` (`dompurify@3.4.16`), `@google/genai` (`ws@8.21.3`), `@tailwindcss/vite` (`source-map-js@1.2.1`, `semver@6.3.1`).
- See `/KNOWN_LIMITATIONS.md` for full compensating controls and future upgrade path.
