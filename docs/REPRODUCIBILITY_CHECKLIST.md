# DecisionOS v2 — Reproducibility & Determinism Checklist

Verification evidence confirming deterministic reproducibility across runs, weights, contracts, and environments:

- [x] **Seeded Monte Carlo Determinism:** Fixed PRNG (`mulberry32`, default `seed = 20261221`, `iterations = 1000`) verified bit-identical across **50 consecutive executions** (`tests/decisionos.test.ts` Test #4).
- [x] **Independent Mathematical Parity (`>= 6` decimals):** `minMaxNormalize`, `normalizeWeights`, `computeShannonEntropyWeights`, `computeTopsisScores`, and `computeWsmScores` verified to `<= 0.5e-6` tolerance against independent closed-form formulas (`tests/decisionos.test.ts` Tests #1 & #2).
- [x] **Exact Weight Normalization:** `normalizeWeights` allocates any IEEE-754 floating-point rounding residual to the largest-weight criterion so `sum === 1.000000` holds exactly.
- [x] **Criterion Readiness Gate:** Constant columns (`min === max` / zero std) and high-missingness columns (`> 80%` null) are rejected deterministically (`validateCriterionReadiness`) rather than silently distorting normalized ranks (`tests/decisionos.test.ts` Test #3).
- [x] **Immutable Sealed Contract Snapshots:** Weight or method updates increment `calculationVersion` (`v1 -> v2 -> ...`) on new calculations while preserving previously sealed `ApprovedDecisionContract` snapshots (`canonicalJsonStringify` sorted-key JSON + Web Crypto / Node `crypto` SHA-256 digest).
- [x] **CSV/JSON/XLSX Parsing Consistency:** UTF-8 BOM stripped (`\uFEFF`), blank CSV headers deterministically named `column_1`, `column_2`, ..., and `NaN`/`Infinity` treated uniformly as missing (`tests/decisionos.test.ts` Tests #5 & #6).
- [x] **Reproducible Verification Commands:**
  - `npm run lint` (`tsc --noEmit`)
  - `npm run build` (`vite build && esbuild server.ts`)
  - `npm test` (`tsx --test tests/decisionos.test.ts` — 10/10 pass)
  - `npm run benchmark` (`tsx scripts/benchmark.ts`)
