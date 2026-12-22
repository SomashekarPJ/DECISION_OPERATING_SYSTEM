# DecisionOS v2 — User Guide

DecisionOS v2 turns operational spreadsheets (`CSV`, `XLSX`, `XLS`, `JSON`, `NDJSON`) into deterministic, verifiable business decisions.

---

## 1. Navigation Overview

- **Dashboard:** Executive KPIs, active dataset summary, TOPSIS/WSM winner ranking, Monte Carlo stability (`1,000` trials), anomaly alerts, and file upload trigger.
- **Charts:** Auto-generated analytical visualizations derived directly from your dataset schema with PNG/SVG export.
- **AI Agent:** Conversational **Decision Advisor** grounded strictly in your active dataset's metrics and deterministic scores, with clickable priority-weight adjustment suggestions (`Apply Weight Change`).
- **Decision Report:** Human approval workspace (`Approve Decision`), SHA-256 Decision Contract sealing, hash-chained audit verification, and full PDF/JSON/ZIP report export.
- **Settings:** Scoring method (`TOPSIS` vs `WSM`), goal weights (auto-normalized to `1.000000`), criterion direction (`Benefit` / `Cost`), readiness status, session TTL selector (`15`, `30`, `60`, `120` min), and immediate raw data purge (`Purge Now`).

---

## 2. Step-by-Step Workflow

1. **Upload or Select a Dataset**
   - Drop or browse `.csv`, `.xlsx`, `.json`, or `.ndjson` files (supports UTF-8 BOM and auto-labels blank CSV columns).
   - Profiling runs locally and rejects empty/malformed files with clear errors.

2. **Verify Criteria & Weights (`Settings` / `Dashboard`)**
   - Constant columns (`min === max`) and >80% null columns are automatically blocked by the readiness gate (`validateCriterionReadiness`) so they never distort rankings.
   - Adjust weights freely; DecisionOS normalizes weights precisely to `sum = 1.000000` and increments `calculationVersion` (`v1 -> v2 -> ...`) whenever priorities change.

3. **Analyze Charts & Consult Decision Advisor (`Charts` / `AI Agent`)**
   - Ask factual questions (e.g., *"Which option ranks #1?"*) for crisp 1–2 sentence answers, or strategic questions (e.g., *"Why does this option lead and what risks remain?"*) for plain-English takeaways, key stats, next steps, and optional `"Show reasoning"` drawer.
   - **Degraded / Offline Mode Notice:** If external AI quotas reach limits (`429`) or `GENAI_ENABLED=false` is configured, a non-blocking banner informs you and Decision Advisor switches automatically to **Deterministic Summary** mode using computed statistics only.

4. **Approve & Export Sealed Decision Contract (`Decision Report`)**
   - Enter Approver Name & Note and click **Approve Decision** (`x-user-role: approver`).
   - DecisionOS computes a canonical sorted-key SHA-256 digest (`crypto.subtle` + server ledger verification) and lets you export the complete PDF/JSON/PNG/CSV ZIP audit pack.
   - Even after your raw dataset's TTL expires or you click **Purge Now**, the sealed contract digest remains retained for audit verification.
