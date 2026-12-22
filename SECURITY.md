# Security Policy

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for suspected security vulnerabilities, exposed secrets, or contract integrity bypasses.

Instead, report vulnerabilities privately to the repository maintainers with:
1. Affected route, module, or file path
2. Clear reproduction steps or proof-of-concept request
3. Impact assessment and suggested remediation (if available)

Maintainers will acknowledge receipt promptly, investigate severity, and coordinate a verified patch before public disclosure.

---

## Secret Handling Rules

- Never commit `.env`, `.env.local`, API keys (`GEMINI_API_KEY`, `GROQ_API_KEY`), or credentials to Git history.
- Only `.env.example` placeholder templates are tracked in version control.
- All AI provider calls execute strictly on the Express backend (`server/llmRouter.ts`, `server.ts`) and must never be exposed via `VITE_*` variables or bundled into `dist/assets/*.js`.
- CI runs automated repository secret scans and post-build client bundle scans on every push and pull request.

---

## Data TTL, Untrusted Uploads & AI Boundary Posture

- **Untrusted File Uploads:** `/api/ingest/init` enforces an extension allowlist (`.csv`, `.xlsx`, `.xls`, `.json`, `.ndjson`), rejects path-traversal characters (`..`, `/`, `\`), and enforces the `100 GiB` quota limit (`413`).
- **Ephemeral Data Lifecycle:** Raw uploaded sessions expire automatically per user TTL (`15`, `30`, `60`, or `120` min) or on immediate `Purge Now` (`POST /api/ingest/purge`), leaving sealed SHA-256 contracts retained independently.
- **Zero-Raw-Row LLM Boundary & Prompt Injection Defense:** LLMs receive only sanitized compact aggregate statistics (`sanitizeCompactProfile`). Untrusted text is bounded, scanned, escaped, and encapsulated inside `<user_inquiry origin="untrusted_client">` delimiters (`src/services/securitySanitizer.ts`).
- **API & Contract Controls:** Strict origin CORS (`strictCorsMiddleware`), OWASP response headers (`nosniff`, `Permissions-Policy`, `CSP`), IP rate limiting, `approver` RBAC separation (`403 FORBIDDEN_ROLE` for `analyst`), and SHA-256 tamper verification (`422 DIGEST_MISMATCH`) protect API and governance integrity.
- **Known Upstream Advisories:** See [`KNOWN_LIMITATIONS.md`](./KNOWN_LIMITATIONS.md) and [`docs/SECURITY_REVIEW.md`](./docs/SECURITY_REVIEW.md) for current `npm audit` / `bun audit` disclosures (e.g., `xlsx@0.18.5`) and runtime mitigations.
