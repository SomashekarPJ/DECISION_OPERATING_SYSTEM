import { AgentCohortStat, AgentDatasetBrief, AgentSeriesPoint, ForecastOutput, ForecastPoint } from '../types/agent.ts';
import {
  CategoricalColumnVector,
  ColumnarDataset,
  NumericColumnVector,
  SemanticRole,
  SnapshotEvaluation,
  ThresholdRule,
} from '../types/engine.ts';
import {
  aggregateValues,
  formatCompactNumber,
  getCellDisplayValue,
  getEffectiveRole,
  getEvaluatedRowDetail,
} from './columnarEngine.ts';

function roundVal(v: number): number {
  if (!Number.isFinite(v)) return 0;
  const abs = Math.abs(v);
  if (abs >= 100) return Math.round(v * 10) / 10;
  if (abs >= 10) return Math.round(v * 100) / 100;
  return Math.round(v * 1000) / 1000;
}

function fitLinearRegression(values: number[]): { intercept: number; slope: number; rSquared: number; residuals: number[] } {
  const n = values.length;
  if (n < 2) {
    return { intercept: values[0] || 0, slope: 0, rSquared: 0, residuals: [0] };
  }
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumX2 = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumX2 += i * i;
  }
  const den = n * sumX2 - sumX * sumX;
  const slope = den !== 0 ? (n * sumXY - sumX * sumY) / den : 0;
  const intercept = (sumY - slope * sumX) / n;
  const meanY = sumY / n;

  let ssRes = 0;
  let ssTot = 0;
  const residuals: number[] = [];
  for (let i = 0; i < n; i++) {
    const pred = intercept + slope * i;
    const err = values[i] - pred;
    residuals.push(err);
    ssRes += err * err;
    ssTot += (values[i] - meanY) ** 2;
  }
  const rSquared = ssTot > 1e-12 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0;
  return { intercept, slope, rSquared, residuals };
}

function runHoltDamped(
  values: number[],
  horizon: number,
  alpha = 0.42,
  beta = 0.22,
  phi = 0.88
): { fitted: number[]; forecasts: number[] } {
  const n = values.length;
  let level = values[0];
  let trend = n > 1 ? values[1] - values[0] : 0;
  const fitted: number[] = [level];

  for (let i = 1; i < n; i++) {
    const prevLevel = level;
    level = alpha * values[i] + (1 - alpha) * (level + phi * trend);
    trend = beta * (level - prevLevel) + (1 - beta) * phi * trend;
    fitted.push(level);
  }

  const forecasts: number[] = [];
  for (let h = 1; h <= horizon; h++) {
    let dampSum = 0;
    for (let k = 1; k <= h; k++) dampSum += Math.pow(phi, k);
    forecasts.push(level + dampSum * trend);
  }
  return { fitted, forecasts };
}

function computeErrors(actual: number[], predicted: number[]): { rmse: number; mape: number | null } {
  const n = Math.min(actual.length, predicted.length);
  if (n === 0) return { rmse: 0, mape: null };
  let sqSum = 0;
  let apeSum = 0;
  let apeCount = 0;
  for (let i = 0; i < n; i++) {
    const err = actual[i] - predicted[i];
    sqSum += err * err;
    if (Math.abs(actual[i]) > 1e-6) {
      apeSum += Math.abs(err / actual[i]);
      apeCount++;
    }
  }
  return {
    rmse: roundVal(Math.sqrt(sqSum / n)),
    mape: apeCount > 0 ? roundVal((apeSum / apeCount) * 100) : null,
  };
}

/**
 * Deterministic statistical forecasting engine shared between UI charts and /api/agent.
 * Compares OLS Linear Trend vs Damped Holt Exponential Smoothing on a tail holdout split
 * and selects the lower-RMSE model with expanding 95% confidence bounds.
 */
export function computeTimeSeriesForecast(
  series: AgentSeriesPoint[],
  metric: string,
  dateCol: string,
  bucketLabel: string,
  horizon = 6
): ForecastOutput | null {
  const clean = series.filter((p) => Number.isFinite(p.value));
  if (clean.length < 6) return null;

  const safeHorizon = Math.max(1, Math.min(24, Math.round(horizon)));
  const values = clean.map((p) => p.value);
  const n = values.length;

  // Holdout split (last ~20%, clamped 2..8 points)
  const holdout = Math.max(2, Math.min(8, Math.floor(n * 0.2)));
  const train = values.slice(0, n - holdout);
  const test = values.slice(n - holdout);

  // Evaluate OLS Linear on holdout
  const lrTrain = fitLinearRegression(train);
  const lrTestPred = test.map((_, i) => lrTrain.intercept + lrTrain.slope * (train.length + i));
  const lrErr = computeErrors(test, lrTestPred);

  // Evaluate Damped Holt on holdout
  const holtTrain = runHoltDamped(train, holdout);
  const holtErr = computeErrors(test, holtTrain.forecasts);

  const useHolt = holtErr.rmse <= lrErr.rmse;
  const selectedErr = useHolt ? holtErr : lrErr;
  const lrFull = fitLinearRegression(values);
  const holtFull = runHoltDamped(values, safeHorizon);

  const residualStd = Math.sqrt(
    Math.max(
      1e-6,
      (useHolt
        ? values.map((v, i) => v - (holtFull.fitted[i] ?? v))
        : lrFull.residuals
      ).reduce((acc, e) => acc + e * e, 0) / Math.max(1, n - 2)
    )
  );

  // Infer average time step between points for future date labels
  let stepMs = 86_400_000;
  if (clean.length >= 2) {
    const span = clean[clean.length - 1].x - clean[0].x;
    if (span > 0) stepMs = Math.max(3_600_000, span / (clean.length - 1));
  }
  const lastX = clean[clean.length - 1].x;
  const allowNegative = values.some((v) => v < 0);

  const points: ForecastPoint[] = [];
  for (let h = 1; h <= safeHorizon; h++) {
    const rawPred = useHolt ? holtFull.forecasts[h - 1] : lrFull.intercept + lrFull.slope * (n - 1 + h);
    const pred = allowNegative ? rawPred : Math.max(0, rawPred);
    const margin = 1.96 * residualStd * Math.sqrt(1 + h * 0.22);
    const lowerRaw = pred - margin;
    const lower = allowNegative ? lowerRaw : Math.max(0, lowerRaw);
    const upper = pred + margin;

    const futureDate = new Date(lastX + h * stepMs);
    const label =
      bucketLabel === 'hour'
        ? `${futureDate.toISOString().slice(5, 10)} ${futureDate.toISOString().slice(11, 16)}`
        : futureDate.toISOString().slice(0, 10);

    points.push({
      label,
      value: roundVal(pred),
      lower: roundVal(lower),
      upper: roundVal(upper),
      step: h,
    });
  }

  return {
    metric,
    dateCol,
    method: useHolt ? 'Damped Holt Exponential Smoothing' : 'OLS Linear Trend Regression',
    horizon: safeHorizon,
    historyCount: n,
    slope: roundVal(lrFull.slope),
    rSquared: roundVal(lrFull.rSquared),
    rmse: selectedErr.rmse,
    mape: selectedErr.mape,
    assumptions: [
      `Selected via tail holdout validation (${holdout} ${bucketLabel}s): ${useHolt ? 'Holt RMSE' : 'OLS RMSE'} ${selectedErr.rmse} vs ${useHolt ? 'OLS' : 'Holt'} ${useHolt ? lrErr.rmse : holtErr.rmse}.`,
      `95% confidence band expands with horizon (√(1 + 0.22h) × residual σ=${roundVal(residualStd)}).`,
      allowNegative
        ? 'Metric allows negative values; intervals remain symmetric.'
        : 'Non-negative metric domain enforced (lower bound clamped at 0).',
    ],
    points,
  };
}

/**
 * Builds a compact, exact, zero-bloat brief from the active columnar dataset
 * for the server-side 5-agent /api/agent orchestration pipeline.
 */
export function buildAgentDatasetBrief(
  dataset: ColumnarDataset,
  evaluation: SnapshotEvaluation,
  rules: ThresholdRule[],
  roleOverrides: Record<string, SemanticRole>,
  droppedColumns: string[]
): AgentDatasetBrief {
  const activeCols = dataset.profile.columns.filter(
    (c) => getEffectiveRole(c, roleOverrides, droppedColumns) !== 'ignored'
  );

  const dateCol = activeCols.find((c) => c.detectedType === 'datetime' && c.dateRange);
  const numericCols = activeCols
    .filter((c) => c.detectedType === 'numeric' && c.numericStats && c.numericStats.count > 0)
    .sort((a, b) => {
      const rank = (role: SemanticRole) => (role === 'risk_score' ? 0 : role === 'target' ? 1 : 2);
      return (
        rank(getEffectiveRole(a, roleOverrides, droppedColumns)) -
        rank(getEffectiveRole(b, roleOverrides, droppedColumns))
      );
    });
  const cohortCols = activeCols.filter(
    (c) => c.detectedType === 'categorical' && c.uniqueCount >= 2 && c.uniqueCount <= 20
  );
  const outcomeCol = activeCols.find(
    (c) =>
      (c.detectedType === 'boolean' || getEffectiveRole(c, roleOverrides, droppedColumns) === 'status') &&
      c.uniqueCount >= 2 &&
      c.uniqueCount <= 8
  );

  const primaryMetric = numericCols[0]?.name;
  const primaryCohort = cohortCols[0]?.name;

  const vMap = new Map<string, NumericColumnVector | CategoricalColumnVector>();
  dataset.vectors.forEach((v) => vMap.set(v.name, v));

  // Cohort aggregations for primary metric (and up to 2 cohorts)
  const cohortsByMetric: Record<string, AgentCohortStat[]> = {};
  const indices = evaluation.matchedIndices;

  if (primaryMetric) {
    const mVec = vMap.get(primaryMetric) as NumericColumnVector | undefined;
    if (mVec?.kind === 'numeric') {
      for (const cCol of cohortCols.slice(0, 2)) {
        const cVec = vMap.get(cCol.name) as CategoricalColumnVector | undefined;
        if (!cVec || cVec.kind !== 'dictionary') continue;
        const map = new Map<string, { vals: number[]; crit: number }>();
        for (let k = 0; k < indices.length; k++) {
          const i = indices[k];
          const code = cVec.codes[i];
          const v = mVec.data[i];
          if (code === 0 || Number.isNaN(v)) continue;
          const label = cVec.dictionary[code - 1];
          let g = map.get(label);
          if (!g) {
            g = { vals: [], crit: 0 };
            map.set(label, g);
          }
          g.vals.push(v);
          if (evaluation.effectiveStatusCodes[i] === 2 || evaluation.effectiveStatusCodes[i] === 4) g.crit++;
        }
        const stats: AgentCohortStat[] = Array.from(map.entries())
          .map(([category, g]) => ({
            category,
            count: g.vals.length,
            avg: roundVal(aggregateValues(g.vals, 'avg')),
            sum: roundVal(aggregateValues(g.vals, 'sum')),
            median: roundVal(aggregateValues(g.vals, 'median')),
            p95: roundVal(aggregateValues(g.vals, 'p95')),
            criticalCount: g.crit,
          }))
          .sort((a, b) => b.avg - a.avg)
          .slice(0, 12);
        cohortsByMetric[cCol.name] = stats;
      }
    }
  }

  // Chronological time-series buckets for up to 3 numeric columns (only if datetime exists)
  const timeSeriesByMetric: AgentDatasetBrief['timeSeriesByMetric'] = {};
  if (dateCol) {
    const dtVec = vMap.get(dateCol.name) as NumericColumnVector | undefined;
    if (dtVec?.kind === 'datetime') {
      let minMs = Infinity;
      let maxMs = -Infinity;
      for (let k = 0; k < indices.length; k++) {
        const t = dtVec.data[indices[k]];
        if (Number.isNaN(t)) continue;
        if (t < minMs) minMs = t;
        if (t > maxMs) maxMs = t;
      }
      if (Number.isFinite(minMs) && Number.isFinite(maxMs)) {
        const spanDays = Math.max(1, (maxMs - minMs) / 86_400_000);
        const bucketMs =
          spanDays <= 10 ? 86_400_000 : spanDays <= 90 ? 3 * 86_400_000 : spanDays <= 360 ? 7 * 86_400_000 : 30 * 86_400_000;
        const bucketLabel =
          spanDays <= 10 ? 'day' : spanDays <= 90 ? '3-day' : spanDays <= 360 ? 'week' : 'month';

        for (const nCol of numericCols.slice(0, 3)) {
          const valVec = vMap.get(nCol.name) as NumericColumnVector | undefined;
          if (!valVec || valVec.kind !== 'numeric') continue;
          const buckets = new Map<number, number[]>();
          for (let k = 0; k < indices.length; k++) {
            const i = indices[k];
            const t = dtVec.data[i];
            const v = valVec.data[i];
            if (Number.isNaN(t) || Number.isNaN(v)) continue;
            const b = Math.floor((t - minMs) / bucketMs);
            let arr = buckets.get(b);
            if (!arr) {
              arr = [];
              buckets.set(b, arr);
            }
            arr.push(v);
          }
          const points: AgentSeriesPoint[] = Array.from(buckets.keys())
            .sort((a, b) => a - b)
            .slice(-60)
            .map((b) => {
              const vals = buckets.get(b)!;
              const x = minMs + b * bucketMs;
              return {
                x,
                label: new Date(x).toISOString().slice(0, 10),
                value: roundVal(aggregateValues(vals, 'avg')),
                count: vals.length,
              };
            });
          if (points.length >= 2) {
            timeSeriesByMetric[nCol.name] = { dateCol: dateCol.name, bucketLabel, points };
          }
        }
      }
    }
  }

  // Top 5 highest-risk anomalies
  const topIndices = Array.from(indices)
    .sort((a, b) => evaluation.riskScores[b] - evaluation.riskScores[a])
    .slice(0, 5);
  const topAnomalies = topIndices.map((rowIndex) => {
    const detail = getEvaluatedRowDetail(dataset, rowIndex, rules, evaluation, undefined, roleOverrides, droppedColumns);
    const values: Record<string, string | number> = {};
    for (const col of activeCols.slice(0, 5)) {
      const vec = dataset.vectors[col.index];
      if (vec.kind === 'numeric' && !Number.isNaN(vec.data[rowIndex])) {
        values[col.name] = roundVal(vec.data[rowIndex]);
      } else {
        values[col.name] = getCellDisplayValue(dataset, col.index, rowIndex);
      }
    }
    return {
      rowIndex,
      entityId: detail.entityId,
      riskScore: detail.riskScore,
      status: detail.effectiveStatus,
      primaryDriver: detail.primaryDriver,
      values,
    };
  });

  return {
    datasetId: dataset.meta.id,
    datasetName: dataset.meta.name,
    rowCount: dataset.meta.rowCount,
    filteredRows: evaluation.summary.filteredRows,
    dateRange: dateCol?.dateRange
      ? {
          minIso: dateCol.dateRange.minIso,
          maxIso: dateCol.dateRange.maxIso,
          spanDays: dateCol.dateRange.spanDays,
          column: dateCol.name,
        }
      : undefined,
    primaryMetric,
    primaryCohort,
    outcomeColumn: outcomeCol?.name,
    columns: activeCols.map((c) => ({
      name: c.name,
      type: c.detectedType,
      role: getEffectiveRole(c, roleOverrides, droppedColumns),
      nullRatePct: roundVal(c.nullRate * 100),
      uniqueCount: c.uniqueCount,
      min: c.numericStats ? roundVal(c.numericStats.min) : undefined,
      max: c.numericStats ? roundVal(c.numericStats.max) : undefined,
      mean: c.numericStats ? roundVal(c.numericStats.mean) : undefined,
      median: c.numericStats ? roundVal(c.numericStats.median) : undefined,
      std: c.numericStats ? roundVal(c.numericStats.std) : undefined,
      p95: c.numericStats ? roundVal(c.numericStats.p95) : undefined,
      skew: c.numericStats ? roundVal(c.numericStats.skew) : undefined,
      outlierCount: c.numericStats?.outlierCount,
    })),
    correlations: dataset.profile.correlations.slice(0, 8).map((c) => ({
      colA: c.colA,
      colB: c.colB,
      r: roundVal(c.r),
    })),
    summary: {
      passCount: evaluation.summary.passCount,
      warningCount: evaluation.summary.warningCount,
      criticalCount: evaluation.summary.criticalCount,
      flaggedCount: evaluation.summary.flaggedCount,
      avgRisk: evaluation.summary.avgRisk,
      passRatePct: evaluation.summary.passRatePct,
    },
    rules: rules.map((r) => ({
      id: r.id,
      columnName: r.columnName,
      operator: r.operator,
      warningThreshold: r.warningThreshold,
      criticalThreshold: r.criticalThreshold,
      enabled: r.enabled,
      warningCount: evaluation.summary.ruleBreachCounts[r.id]?.warning ?? 0,
      criticalCount: evaluation.summary.ruleBreachCounts[r.id]?.critical ?? 0,
    })),
    cohortsByMetric,
    timeSeriesByMetric,
    topAnomalies,
  };
}

export function buildDynamicQuickPrompts(brief: AgentDatasetBrief | null): string[] {
  if (!brief) return [];
  const metric = brief.primaryMetric || brief.columns.find((c) => c.type === 'numeric')?.name;
  const cohort = brief.primaryCohort;
  const prompts: string[] = [];
  if (brief.dateRange && metric) {
    prompts.push(`Forecast ${metric} for next 6 periods`);
  }
  if (cohort && metric) {
    prompts.push(`Top drivers of ${metric} by ${cohort}`);
  }
  if (metric) {
    prompts.push(`Flag anomalies in ${metric} and recommend action`);
  }
  if (brief.rules.some((r) => r.enabled)) {
    prompts.push(`What decisions reduce critical breaches right now?`);
  }
  return prompts.slice(0, 4);
}

export { formatCompactNumber };
