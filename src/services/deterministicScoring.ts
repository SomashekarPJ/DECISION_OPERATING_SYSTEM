import type {
  AlternativeScoreRow,
  CompactColumnProfile,
  CompactDatasetProfile,
  ConfidenceBreakdown,
  CriterionConfig,
  DeterministicScoreResult,
  ScoringMethod,
  SensitivitySweepItem,
} from '../types/decisionPipeline.ts';

export interface DecisionMatrixInput {
  cohortColumn: string;
  alternatives: { name: string; rowCount: number; values: Record<string, number> }[];
  criteria: CriterionConfig[];
}

function roundNum(v: number, digits = 4): number {
  if (!Number.isFinite(v)) return 0;
  const p = 10 ** digits;
  return Math.round(v * p) / p;
}

/**
 * Deterministic seeded PRNG (Mulberry32) so Monte Carlo stability runs are reproducible.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Min-Max normalization safely handling constant columns (max === min -> 0.5).
 */
export function minMaxNormalize(values: number[], direction: 'benefit' | 'cost'): number[] {
  if (values.length === 0) return [];
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (!Number.isFinite(min) || !Number.isFinite(max) || Math.abs(max - min) < 1e-12) {
    return values.map(() => 0.5);
  }
  const span = max - min;
  return values.map((v) => {
    const safe = Number.isFinite(v) ? v : min;
    const raw = (safe - min) / span;
    return direction === 'benefit' ? raw : 1 - raw;
  });
}

export function inferCriterionUnit(columnName: string): string {
  const lower = columnName.toLowerCase();
  if (/(pct|percent|rate|ratio|margin|yield|score)/.test(lower)) return '%';
  if (/(revenue|profit|cost|price|spend|budget|income|expense|salary|amount|usd|value)/.test(lower)) return 'USD';
  if (/(day|days|lead_time|duration|latency|ms|sec|hours)/.test(lower)) return 'time';
  if (/(ppm)/.test(lower)) return 'PPM';
  return 'units';
}

export function validateCriterionReadiness(
  col: CompactColumnProfile | undefined,
  alternativesValues: number[]
): { ready: boolean; reason: string; missingValuePolicy: 'cohort_mean_imputation' | 'exclude_nan' } {
  const finiteVals = alternativesValues.filter((v) => Number.isFinite(v));
  if (finiteVals.length < 2) {
    return { ready: false, reason: 'Fewer than 2 valid alternatives', missingValuePolicy: 'exclude_nan' };
  }
  const min = Math.min(...finiteVals);
  const max = Math.max(...finiteVals);
  if (Math.abs(max - min) < 1e-12) {
    return { ready: false, reason: 'Constant across all alternatives (zero variance)', missingValuePolicy: 'exclude_nan' };
  }
  if (col) {
    if (col.nullRatePct > 80) {
      return { ready: false, reason: `High missingness (${col.nullRatePct}% null)`, missingValuePolicy: 'exclude_nan' };
    }
    if (col.std !== undefined && col.std <= 1e-12) {
      return { ready: false, reason: 'Zero column standard deviation', missingValuePolicy: 'exclude_nan' };
    }
  }
  return {
    ready: true,
    reason: 'Non-constant variance & bounded missingness verified',
    missingValuePolicy: 'cohort_mean_imputation',
  };
}

/**
 * Normalize any array of non-negative weights so sum === 1.000000 (6-decimal precision).
 */
export function normalizeWeights(weights: number[]): number[] {
  if (weights.length === 0) return [];
  const safe = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const sum = safe.reduce((a, b) => a + b, 0);
  if (sum <= 1e-12) {
    const eq = Math.floor((1 / weights.length) * 1_000_000) / 1_000_000;
    const out = weights.map(() => eq);
    const rem = Math.round((1 - out.reduce((a, b) => a + b, 0)) * 1_000_000) / 1_000_000;
    out[0] = Math.round((out[0] + rem) * 1_000_000) / 1_000_000;
    return out;
  }
  const out = safe.map((w) => Math.round((w / sum) * 1_000_000) / 1_000_000);
  const residual = Math.round((1 - out.reduce((a, b) => a + b, 0)) * 1_000_000) / 1_000_000;
  if (Math.abs(residual) > 0) {
    let maxIdx = 0;
    for (let i = 1; i < out.length; i++) {
      if (out[i] > out[maxIdx]) maxIdx = i;
    }
    out[maxIdx] = Math.round((out[maxIdx] + residual) * 1_000_000) / 1_000_000;
  }
  return out;
}

/**
 * Shannon Entropy objective weighting from the normalized decision matrix (alternatives x criteria).
 * Safely handles zeros, constants, and single-alternative inputs.
 */
export function computeShannonEntropyWeights(normMatrix: number[][]): number[] {
  const m = normMatrix.length;
  const n = normMatrix[0]?.length ?? 0;
  if (m <= 1 || n === 0) {
    return n > 0 ? Array.from({ length: n }, () => 1 / n) : [];
  }
  const k = 1 / Math.log(m);
  const divergences: number[] = [];

  for (let j = 0; j < n; j++) {
    let colSum = 0;
    for (let i = 0; i < m; i++) {
      colSum += Math.max(0, normMatrix[i][j]) + 1e-9;
    }
    let entropy = 0;
    for (let i = 0; i < m; i++) {
      const p = (Math.max(0, normMatrix[i][j]) + 1e-9) / colSum;
      entropy -= p * Math.log(p);
    }
    const eJ = Math.max(0, Math.min(1, k * entropy));
    divergences.push(Math.max(1e-6, 1 - eJ));
  }

  return normalizeWeights(divergences);
}

/**
 * Compute TOPSIS closeness coefficient (0..1) on a normalized matrix (higher = better).
 */
export function computeTopsisScores(normMatrix: number[][], weights: number[]): number[] {
  const m = normMatrix.length;
  const n = normMatrix[0]?.length ?? 0;
  if (m === 0 || n === 0) return [];
  const normW = normalizeWeights(weights);

  const weighted = normMatrix.map((row) => row.map((v, j) => v * normW[j]));
  const idealBest: number[] = [];
  const idealWorst: number[] = [];

  for (let j = 0; j < n; j++) {
    let mx = -Infinity;
    let mn = Infinity;
    for (let i = 0; i < m; i++) {
      if (weighted[i][j] > mx) mx = weighted[i][j];
      if (weighted[i][j] < mn) mn = weighted[i][j];
    }
    idealBest.push(mx);
    idealWorst.push(mn);
  }

  return weighted.map((row) => {
    let dPlusSq = 0;
    let dMinusSq = 0;
    for (let j = 0; j < n; j++) {
      dPlusSq += (row[j] - idealBest[j]) ** 2;
      dMinusSq += (row[j] - idealWorst[j]) ** 2;
    }
    const dPlus = Math.sqrt(dPlusSq);
    const dMinus = Math.sqrt(dMinusSq);
    const denom = dPlus + dMinus;
    return denom > 1e-12 ? dMinus / denom : 0.5;
  });
}

/**
 * Compute Weighted Sum Model (WSM) scores (0..1) on a normalized matrix (higher = better).
 */
export function computeWsmScores(normMatrix: number[][], weights: number[]): number[] {
  const normW = normalizeWeights(weights);
  return normMatrix.map((row) => {
    let sum = 0;
    for (let j = 0; j < row.length; j++) sum += row[j] * normW[j];
    return sum;
  });
}

/**
 * Pure deterministic scoring, sensitivity sweep (±10% / ±20% / ±50%),
 * and Monte Carlo weight perturbation (default 1,000 iterations).
 */
export function runDeterministicDecisionEngine(
  input: DecisionMatrixInput,
  method: ScoringMethod,
  calculationVersion: string,
  mcIterations = 1000,
  seed = 20261221
): DeterministicScoreResult {
  const activeCriteria = input.criteria.filter((c) => c.enabled);
  const alts = input.alternatives;

  if (alts.length === 0 || activeCriteria.length === 0) {
    return {
      calculationVersion,
      method,
      cohortColumn: input.cohortColumn,
      criteria: input.criteria,
      ranking: [],
      winner: null,
      runnerUp: null,
      marginVsRunnerUp: 0,
      sensitivity: [],
      monteCarlo: { iterations: 0, seed, winnerStabilityPct: 0, durationMs: 0 },
      computedAt: new Date().toISOString(),
    };
  }

  // Build raw matrix (alts x criteria) and normalize each column
  const normCols: number[][] = activeCriteria.map((crit) => {
    const colVals = alts.map((a) => (Number.isFinite(a.values[crit.columnName]) ? a.values[crit.columnName] : 0));
    return minMaxNormalize(colVals, crit.direction);
  });

  const normMatrix: number[][] = alts.map((_, i) => activeCriteria.map((__, j) => normCols[j][i]));

  // Shannon entropy weights
  const entropyW = computeShannonEntropyWeights(normMatrix);
  const activeW = normalizeWeights(activeCriteria.map((c) => c.weight));

  const updatedCriteria = input.criteria.map((c) => {
    const idx = activeCriteria.findIndex((a) => a.id === c.id);
    if (idx === -1) return { ...c, enabled: false };
    const gate = validateCriterionReadiness(
      undefined,
      alts.map((a) => a.values[c.columnName])
    );
    return {
      ...c,
      unit: c.unit || inferCriterionUnit(c.columnName),
      missingValuePolicy: c.missingValuePolicy || gate.missingValuePolicy,
      readinessStatus: gate.ready ? ('ready' as const) : ('rejected' as const),
      readinessReason: gate.reason,
      entropyWeight: roundNum(entropyW[idx], 6),
      weight: roundNum(activeW[idx], 6),
    };
  });

  const topsisScores = computeTopsisScores(normMatrix, activeW);
  const wsmScores = computeWsmScores(normMatrix, activeW);
  const activeScores = method === 'topsis' ? topsisScores : wsmScores;

  // Baseline winner index
  let baseWinnerIdx = 0;
  for (let i = 1; i < activeScores.length; i++) {
    if (activeScores[i] > activeScores[baseWinnerIdx]) baseWinnerIdx = i;
  }
  const baseWinnerName = alts[baseWinnerIdx].name;
  const baseWinnerScore = activeScores[baseWinnerIdx];

  // Sensitivity sweep (±10% / ±20% / ±50%)
  const deltas = [-50, -20, -10, 10, 20, 50];
  const sensitivity: SensitivitySweepItem[] = [];
  for (let j = 0; j < activeCriteria.length; j++) {
    for (const deltaPct of deltas) {
      const perturbed = [...activeW];
      perturbed[j] = Math.max(0.001, perturbed[j] * (1 + deltaPct / 100));
      const pScores = method === 'topsis' ? computeTopsisScores(normMatrix, perturbed) : computeWsmScores(normMatrix, perturbed);
      let wIdx = 0;
      for (let i = 1; i < pScores.length; i++) {
        if (pScores[i] > pScores[wIdx]) wIdx = i;
      }
      sensitivity.push({
        criterionId: activeCriteria[j].id,
        columnName: activeCriteria[j].columnName,
        deltaPct,
        adjustedWinner: alts[wIdx].name,
        winnerChanged: alts[wIdx].name !== baseWinnerName,
        topScoreDelta: roundNum(pScores[baseWinnerIdx] - baseWinnerScore, 4),
      });
    }
  }

  // Monte Carlo weight perturbation (multiplicative uniform [0.55, 1.45] re-normalized)
  const mcStart = performance.now();
  const safeIter = Math.max(100, Math.min(5000, Math.round(mcIterations)));
  const rng = mulberry32(seed);
  const m = alts.length;
  const rankCounts: number[][] = Array.from({ length: m }, () => new Array(m).fill(0));
  const scoreSums = new Float64Array(m);
  const scoreMins = new Float64Array(m).fill(Infinity);
  const scoreMaxs = new Float64Array(m).fill(-Infinity);
  const tmpW = new Array<number>(activeCriteria.length);
  const orderIdx = Array.from({ length: m }, (_, i) => i);

  for (let it = 0; it < safeIter; it++) {
    let wSum = 0;
    for (let j = 0; j < activeCriteria.length; j++) {
      const factor = 0.55 + rng() * 0.9; // ±45% perturbation
      const v = activeW[j] * factor;
      tmpW[j] = v;
      wSum += v;
    }
    const inv = wSum > 0 ? 1 / wSum : 1 / activeCriteria.length;
    for (let j = 0; j < activeCriteria.length; j++) tmpW[j] *= inv;

    const iterScores = method === 'topsis' ? computeTopsisScores(normMatrix, tmpW) : computeWsmScores(normMatrix, tmpW);
    for (let i = 0; i < m; i++) {
      const s = iterScores[i];
      scoreSums[i] += s;
      if (s < scoreMins[i]) scoreMins[i] = s;
      if (s > scoreMaxs[i]) scoreMaxs[i] = s;
    }
    orderIdx.sort((a, b) => iterScores[b] - iterScores[a]);
    for (let r = 0; r < m; r++) {
      rankCounts[orderIdx[r]][r]++;
    }
  }
  const mcDurationMs = Math.round((performance.now() - mcStart) * 10) / 10;

  // Assemble ranked rows
  const rows: AlternativeScoreRow[] = alts.map((alt, i) => {
    const rawValues: Record<string, number> = {};
    const normalizedValues: Record<string, number> = {};
    const contributions: Record<string, number> = {};
    activeCriteria.forEach((c, j) => {
      rawValues[c.columnName] = roundNum(alt.values[c.columnName] ?? 0, 3);
      normalizedValues[c.columnName] = roundNum(normMatrix[i][j], 4);
      contributions[c.columnName] = roundNum(normMatrix[i][j] * activeW[j], 4);
    });
    const probs = rankCounts[i].map((cnt) => roundNum((cnt / safeIter) * 100, 1));
    return {
      alternative: alt.name,
      rowCount: alt.rowCount,
      rawValues,
      normalizedValues,
      contributions,
      topsisScore: roundNum(topsisScores[i], 4),
      wsmScore: roundNum(wsmScores[i], 4),
      activeScore: roundNum(activeScores[i], 4),
      rank: 0,
      rank1ProbabilityPct: probs[0] ?? 0,
      rankProbabilitiesPct: probs,
      mcMean: roundNum(scoreSums[i] / safeIter, 4),
      mcMin: roundNum(Number.isFinite(scoreMins[i]) ? scoreMins[i] : 0, 4),
      mcMax: roundNum(Number.isFinite(scoreMaxs[i]) ? scoreMaxs[i] : 0, 4),
    };
  });

  rows.sort((a, b) => b.activeScore - a.activeScore);
  rows.forEach((r, idx) => {
    r.rank = idx + 1;
  });

  const winner = rows[0] ?? null;
  const runnerUp = rows[1] ?? null;
  const marginVsRunnerUp = winner && runnerUp ? roundNum(winner.activeScore - runnerUp.activeScore, 4) : winner ? winner.activeScore : 0;

  return {
    calculationVersion,
    method,
    cohortColumn: input.cohortColumn,
    criteria: updatedCriteria,
    ranking: rows,
    winner,
    runnerUp,
    marginVsRunnerUp,
    sensitivity,
    monteCarlo: {
      iterations: safeIter,
      seed,
      winnerStabilityPct: winner?.rank1ProbabilityPct ?? 0,
      durationMs: mcDurationMs,
    },
    computedAt: new Date().toISOString(),
  };
}

/**
 * Explicit auditable composite Decision Confidence Score (0–100%):
 *  - 45% Monte Carlo Rank-#1 Stability (%)
 *  - 25% Normalized Score Margin vs #2 (scaled: margin >= 0.25 -> 100%)
 *  - 30% Data Completeness & Quality Score (%)
 *  - Minus capped Anomaly / IQR-MAD Outlier Penalty (up to 15 pts)
 */
export function computeConfidenceBreakdown(
  scoreResult: DeterministicScoreResult,
  profile: CompactDatasetProfile,
  approved: boolean
): ConfidenceBreakdown {
  const stabilityPct = Math.max(0, Math.min(100, scoreResult.monteCarlo.winnerStabilityPct));
  const marginPct = Math.max(0, Math.min(100, (scoreResult.marginVsRunnerUp / 0.25) * 100));
  const qualityPct = Math.max(0, Math.min(100, profile.dataQualityScore));
  const outlierPenaltyPct = roundNum(Math.min(15, profile.anomalyRatePct * 1.25), 1);

  const raw = stabilityPct * 0.45 + marginPct * 0.25 + qualityPct * 0.30 - outlierPenaltyPct;
  const overallPct = roundNum(Math.max(0, Math.min(100, raw)), 1);

  return {
    overallPct,
    stabilityComponentPct: roundNum(stabilityPct, 1),
    marginComponentPct: roundNum(marginPct, 1),
    qualityComponentPct: roundNum(qualityPct, 1),
    outlierPenaltyPct,
    weights: { stability: 0.45, margin: 0.25, quality: 0.30 },
    formulaText: `0.45×${stabilityPct.toFixed(1)}% (MC Stability) + 0.25×${marginPct.toFixed(1)}% (Margin) + 0.30×${qualityPct.toFixed(1)}% (Quality) − ${outlierPenaltyPct.toFixed(1)}% (Outlier Penalty) = ${overallPct.toFixed(1)}%`,
    stateBadge: approved ? 'Approved Decision' : 'Recommendation',
  };
}
