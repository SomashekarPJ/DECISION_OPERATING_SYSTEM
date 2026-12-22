# Security Summary

During the release-readiness and hardening pass for DecisionOS v2, the full client, server, and governance boundary was reviewed and reinforced against common web, API, data-handling, and LLM integration risks:

1. **Strict Server-Side API Key Isolation & Failover (`server/llmRouter.ts`, `server/aiRoutes.ts`)**:
   - External AI credentials (`GEMINI_API_KEY`, `GROQ_API_KEY`) are read exclusively from server environment variables (`process.env`) and are never injected into Vite browser bundles. An automated scan over `dist/assets/*.js` verifies zero credential patterns appear in compiled client output.
   - Multi-provider failover prioritizes Groq for Decision Advisor chat and transparently falls back across Gemini (`gemini-4-hydrogen` -> `gemini-helium`) with 60-second cooldown isolation on `429`/timeout failures, falling back cleanly to deterministic summaries when `GENAI_ENABLED=false` or all quotas are exhausted.

2. **Zero-Raw-Row LLM Boundary & Prompt-Injection Defense (`src/services/securitySanitizer.ts`, `server/aiRoutes.ts`)**:
   - Prompts contain strictly sanitized compact aggregate profiles (`sanitizeCompactProfile`), never raw spreadsheet rows.
   - Untrusted user inputs are stripped of control characters, bounded to safe length, scanned for override patterns, escaped, and encapsulated inside `<user_inquiry origin="untrusted_client">` delimiters with explicit system invariants.

3. **Transport, CORS & HTTP Security Headers (`server/securityMiddleware.ts`)**:
   - Strict origin allowlisting (`strictCorsMiddleware`) rejects unauthorized cross-origin `/api/*` requests with `403`.
   - Every response includes `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `X-DNS-Prefetch-Control: off`, iframe-compatible `Content-Security-Policy` (`object-src 'none'`), and disabled `X-Powered-By`, plus HSTS and reverse-proxy HTTPS redirects in production (`NODE_ENV=production`).

4. **Upload Input Validation, Quota Enforcement & Rate Limiting (`server/ingestRoutes.ts`, `src/services/dosProtection.ts`)**:
   - File upload initialization strictly enforces allowed extensions (`.csv`, `.xlsx`, `.xls`, `.json`, `.ndjson`), rejects path-traversal sequences (`..`, `/`, `\`), enforces the 100 GiB total session byte quota (`413`), and enforces per-IP sliding-window throttling (`120 req/min` general API, `30 req/min` compute tier).

5. **Role Separation & Cryptographic Decision Contract Integrity (`server/governanceRoutes.ts`, `src/services/contractCrypto.ts`)**:
   - Approval, revision, and rejection routes enforce explicit `approver` role checks (`analyst` requests receive `403 FORBIDDEN_ROLE`).
   - Approved contracts are verified server-side against canonical deterministic JSON SHA-256 digests and recorded in a frozen, hash-chained append-only audit ledger (`POST /api/contracts/verify` immediately flags any single-field mutation with `422 DIGEST_MISMATCH` and logs a critical observability alert).

## PoC Verification

All security and functional hardening controls were verified through automated execution (`npm test` -> `10/10` passing tests) and live HTTP checks against the running Express server on port `3000`:

- **Type-Check & Production Bundle Check:** `npm run lint` (`tsc --noEmit`) passed with exit code `0`; `npm run build` compiled client (`dist/assets/index-BHjGjeAO.js`) and server (`dist/server.cjs`) cleanly; automated bundle scan confirmed zero API keys or secret patterns in `dist/assets/*.js`.
- **RBAC Enforcement Verification (Live Server & Automated Integration Test):**
  - Sending `POST /api/contracts/approve` with `x-user-role: analyst` returned `HTTP 403 Forbidden` with `code: "FORBIDDEN_ROLE"`, plus `x-correlation-id`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, and `Content-Security-Policy` headers.
  - Sending the same canonical payload with `x-user-role: approver` returned `HTTP 201 Created` with matching 64-char SHA-256 digest and ledger entry hash.
- **Tamper Detection Verification:** Submitting the approved payload with `selectedAlternative` altered by one value to `POST /api/contracts/verify` returned `HTTP 422` (`DIGEST_MISMATCH`) and recorded a critical audit event.
- **CORS, Upload Validation & Prompt Injection Verification:** Cross-origin API calls from `https://evil-attacker.example` returned `403`; `.exe` extensions returned `415`; `../../etc/passwd.csv` traversal filenames returned `400`; oversized `>100 GiB` uploads returned `413`; `sanitizeUserInputForPrompt` neutralized `<system>` breakout and override strings; and `GENAI_ENABLED=false` routed chat cleanly to Deterministic Mode (`200`, `usedLlm: false`, `degradedMode: true`) while failing closed (`503 GENAI_DISABLED`) on the 4-agent pipeline.
