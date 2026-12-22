# Contributing to DecisionOS v2

Thank you for contributing to DecisionOS v2! Please follow these guidelines to keep the deterministic math core, security boundary, and UI consistent.

---

## Architectural Guardrails

1. **Preserve the Deterministic Core vs. Advisory AI Boundary:**
   - Official rankings (TOPSIS/WSM), normalized weights (`sum === 1.000000`), Monte Carlo trials, anomaly flags, and SHA-256 contract digests must remain 100% deterministic in TypeScript (`src/services/`).
   - Never send raw spreadsheet rows to LLM endpoints; keep all prompt payloads strictly within compact aggregate profiles.
2. **Preserve Existing UI & Visual System:**
   - Do not modify core theme tokens, spacing, or navigation structure without explicit design approval.
3. **Zero Committed Secrets:**
   - Copy `.env.example` to `.env` locally. Never commit `.env` or real API keys.

---

## Local Development Workflow

1. Fork or create a feature branch from `main` (e.g., `feat/export-audit-check`, `fix/csv-edge-case`).
2. Install and verify baseline health:
   ```bash
   cp .env.example .env
   npm install
   npm test
   ```
3. Make clean, well-typed TypeScript changes with unit and/or integration tests in `tests/`.

---

## Required Pre-PR Checks

Run all checks locally before opening a Pull Request:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

All 4 commands must exit cleanly with zero errors, and `dist/assets/*.js` must contain zero leaked secret patterns (verified automatically by `npm test` and `.github/workflows/ci.yml`).
