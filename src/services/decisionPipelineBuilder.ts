import type {
  CategoricalColumnVector,
  ColumnarDataset,
  NumericColumnVector,
  SemanticRole,
  SnapshotEvaluation,
} from '../types/engine.ts';
import type { CriterionConfig, RecommendationAgentOutput } from '../types/decisionPipeline.ts';
import type { DecisionMatrixInput } from './deterministicScoring.ts';
import type { PredictiveEngineInput } from './predictiveEngine.ts';
import { aggregateValues, getEffectiveRole } from './columnarEngine.ts';
import type { AgentSeriesPoint } from '../types/agent.ts';

function inferDirection(colName: string, role: SemanticRole): 'benefit' | 'cost' {
  if (role === 'risk_score') return 'cost';
  const lower = colName.toLowerCase();
  if (/(latency|error|cost|cogs|delay|defect|risk|adverse|refund|churn|burn|duration|loss|discount|drop|failure)/.test(lower)) {
    return 'cost';
  }
  return 'benefit';
}

/**
 * Builds a deterministic DecisionMatrixInput from the active columnar dataset
 * (respecting user overrides, dropped columns, and optional Recommendation Agent hints).
 */
export function buildDecisionMatrixFromDataset(
  dataset: ColumnarDataset,
  evaluation: SnapshotEvaluation,
  roleOverrides: Record<string, SemanticRole>,
  droppedColumns: string[],
  customCriteria?: CriterionConfig[] | null,
  recHint?: RecommendationAgentOutput | null
): DecisionMatrixInput {
  const activeCols = dataset.profile.columns.filter(
    (c) => getEffectiveRole(c, roleOverrides, droppedColumns) !== 'ignored'
  );
  const numericCols = activeCols.filter(
    (c) => c.detectedType === 'numeric' && c.numericStats && c.numericStats.min < c.numericStats.max
  );
  const cohortCols = activeCols.filter(
    (c) =>
      (c.detectedType === 'categorical' || getEffectiveRole(c, roleOverrides, droppedColumns) === 'cohort') &&
      c.uniqueCount >= 2 &&
      c.uniqueCount <= 16
  );

  // Choose cohort column (alternatives)
  const hintCohort = recHint?.proposedCohortColumn
    ? cohortCols.find((c) => c.name === recHint.proposedCohortColumn)
    : undefined;
  const cohortCol = hintCohort || cohortCols.find((c) => c.uniqueCount >= 3 && c.uniqueCount <= 10) || cohortCols[0];

  // Choose criteria (user custom -> recommendation hint -> auto numeric columns)
  let criteria: CriterionConfig[] = [];
  if (customCriteria && customCriteria.length > 0) {
    const activeSet = new Set(numericCols.map((c) => c.name));
    criteria = customCriteria.filter((c) => activeSet.has(c.columnName));
  }
  if (criteria.length === 0 && recHint?.proposedCriteria && recHint.proposedCriteria.length > 0) {
    const valid = recHint.proposedCriteria.filter((pc) => numericCols.some((nc) => nc.name === pc.columnName));
    if (valid.length > 0) {
      const totalPct = valid.reduce((a, b) => a + Math.max(1, b.suggestedWeightPct), 0) || 1;
      criteria = valid.slice(0, 6).map((pc, idx) => ({
        id: `crit-${idx + 1}-${pc.columnName}`,
        columnName: pc.columnName,
        label: pc.label || pc.columnName,
        direction: pc.direction === 'cost' ? 'cost' : 'benefit',
        weight: Math.max(1, pc.suggestedWeightPct) / totalPct,
        entropyWeight: 1 / valid.length,
        enabled: true,
      }));
    }
  }
  if (criteria.length === 0) {
    const picked = numericCols.slice(0, 5);
    const eq = picked.length > 0 ? 1 / picked.length : 1;
    criteria = picked.map((col, idx) => ({
      id: `crit-${idx + 1}-${col.name}`,
      columnName: col.name,
      label: col.name,
      direction: inferDirection(col.name, getEffectiveRole(col, roleOverrides, droppedColumns)),
      weight: eq,
      entropyWeight: eq,
      enabled: true,
    }));
  }

  if (criteria.length === 0) {
    return { cohortColumn: cohortCol?.name || 'record', alternatives: [], criteria: [] };
  }

  const vMap = new Map<string, NumericColumnVector | CategoricalColumnVector>();
  dataset.vectors.forEach((v) => vMap.set(v.name, v));
  const indices = evaluation.matchedIndices;

  if (cohortCol) {
    const cVec = vMap.get(cohortCol.name) as CategoricalColumnVector | undefined;
    if (cVec && cVec.kind === 'dictionary') {
      const groups = new Map<string, number[]>();
      for (let k = 0; k < indices.length; k++) {
        const i = indices[k];
        const code = cVec.codes[i];
        if (code === 0) continue;
        const label = cVec.dictionary[code - 1];
        let arr = groups.get(label);
        if (!arr) {
          arr = [];
          groups.set(label, arr);
        }
        arr.push(i);
      }
      const alternatives = Array.from(groups.entries())
        .sort((a, b) => b[1].length - a[1].length)
        .slice(0, 12)
        .map(([name, rowIdxs]) => {
          const values: Record<string, number> = {};
          for (const crit of criteria) {
            const nVec = vMap.get(crit.columnName) as NumericColumnVector | undefined;
            if (!nVec || nVec.kind !== 'numeric') {
              values[crit.columnName] = 0;
              continue;
            }
            const vals: number[] = [];
            for (const ri of rowIdxs) {
              const v = nVec.data[ri];
              if (!Number.isNaN(v)) vals.push(v);
            }
            values[crit.columnName] = vals.length > 0 ? aggregateValues(vals, 'avg') : 0;
          }
          return { name, rowCount: rowIdxs.length, values };
        });

      return { cohortColumn: cohortCol.name, alternatives, criteria };
    }
  }

  // Fallback when no cohort column exists: evaluate top 8 highest-risk rows as candidate alternatives
  const topRows = Array.from(indices)
    .sort((a, b) => evaluation.riskScores[b] - evaluation.riskScores[a])
    .slice(0, 8);
  const alternatives = topRows.map((ri) => {
    const values: Record<string, number> = {};
    for (const crit of criteria) {
      const nVec = vMap.get(crit.columnName) as NumericColumnVector | undefined;
      values[crit.columnName] = nVec && !Number.isNaN(nVec.data[ri]) ? nVec.data[ri] : 0;
    }
    return { name: `ROW-${ri + 1}`, rowCount: 1, values };
  });

  return { cohortColumn: 'row', alternatives, criteria };
}

/**
 * Builds deterministic PredictiveEngineInput (time-series, regression, or classification)
 * from the active dataset strictly respecting active filters and roles.
 */
export function buildPredictiveInputFromDataset(
  dataset: ColumnarDataset,
  evaluation: SnapshotEvaluation,
  roleOverrides: Record<string, SemanticRole>,
  droppedColumns: string[]
): PredictiveEngineInput {
  const activeCols = dataset.profile.columns.filter(
    (c) => getEffectiveRole(c, roleOverrides, droppedColumns) !== 'ignored'
  );
  const dateCol = activeCols.find((c) => c.detectedType === 'datetime' && c.dateRange);
  const numericCols = activeCols
    .filter((c) => c.detectedType === 'numeric' && c.numericStats && c.numericStats.min < c.numericStats.max)
    .sort((a, b) => {
      const rank = (r: SemanticRole) => (r === 'risk_score' ? 0 : r === 'target' ? 1 : 2);
      return rank(getEffectiveRole(a, roleOverrides, droppedColumns)) - rank(getEffectiveRole(b, roleOverrides, droppedColumns));
    });
  const outcomeCol = activeCols.find(
    (c) =>
      (c.detectedType === 'boolean' || getEffectiveRole(c, roleOverrides, droppedColumns) === 'status') &&
      c.uniqueCount >= 2 &&
      c.uniqueCount <= 6
  );

  const vMap = new Map<string, NumericColumnVector | CategoricalColumnVector>();
  dataset.vectors.forEach((v) => vMap.set(v.name, v));
  const indices = evaluation.matchedIndices;

  const targetNum = numericCols[0];

  // 1. Try time series if datetime + numeric exist
  let timeSeries: PredictiveEngineInput['timeSeries'] = null;
  if (dateCol && targetNum) {
    const dVec = vMap.get(dateCol.name) as NumericColumnVector | undefined;
    const tVec = vMap.get(targetNum.name) as NumericColumnVector | undefined;
    if (dVec?.kind === 'datetime' && tVec?.kind === 'numeric') {
      let minMs = Infinity;
      let maxMs = -Infinity;
      for (let k = 0; k < indices.length; k++) {
        const t = dVec.data[indices[k]];
        if (Number.isNaN(t)) continue;
        if (t < minMs) minMs = t;
        if (t > maxMs) maxMs = t;
      }
      if (Number.isFinite(minMs) && Number.isFinite(maxMs) && maxMs > minMs) {
        const spanDays = Math.max(1, (maxMs - minMs) / 86_400_000);
        const bucketMs = spanDays <= 10 ? 86_400_000 : spanDays <= 90 ? 3 * 86_400_000 : spanDays <= 360 ? 7 * 86_400_000 : 30 * 86_400_000;
        const bucketLabel = spanDays <= 10 ? 'day' : spanDays <= 90 ? '3-day' : spanDays <= 360 ? 'week' : 'month';
        const buckets = new Map<number, number[]>();
        for (let k = 0; k < indices.length; k++) {
          const i = indices[k];
          const t = dVec.data[i];
          const v = tVec.data[i];
          if (Number.isNaN(t) || Number.isNaN(v)) continue;
          const b = Math.floor((t - minMs) / bucketMs);
          const arr = buckets.get(b) || [];
          arr.push(v);
          buckets.set(b, arr);
        }
        const points: AgentSeriesPoint[] = Array.from(buckets.keys())
          .sort((a, b) => a - b)
          .slice(-60)
          .map((b) => {
            const vals = buckets.get(b)!;
            const x = minMs + b * bucketMs;
            return { x, label: new Date(x).toISOString().slice(0, 10), value: aggregateValues(vals, 'avg'), count: vals.length };
          });
        if (points.length >= 8) {
          timeSeries = { dateCol: dateCol.name, bucketLabel, points };
        }
      }
    }
  }

  // 2. Regression input (numeric target + remaining numeric features, capped to 600 rows for speed)
  let regression: PredictiveEngineInput['regression'] = null;
  if (targetNum && numericCols.length >= 2) {
    const featCols = numericCols.slice(1, 6);
    const tVec = vMap.get(targetNum.name) as NumericColumnVector | undefined;
    const fVecs = featCols.map((c) => vMap.get(c.name) as NumericColumnVector | undefined);
    if (tVec && fVecs.every((v) => v?.kind === 'numeric')) {
      const X: number[][] = [];
      const y: number[] = [];
      const step = Math.max(1, Math.floor(indices.length / 600));
      for (let k = 0; k < indices.length; k += step) {
        const i = indices[k];
        const tv = tVec.data[i];
        if (Number.isNaN(tv)) continue;
        const row: number[] = [];
        let ok = true;
        for (const fv of fVecs) {
          const val = fv!.data[i];
          if (Number.isNaN(val)) {
            ok = false;
            break;
          }
          row.push(val);
        }
        if (ok) {
          X.push(row);
          y.push(tv);
        }
      }
      if (X.length >= 20) {
        regression = { featureNames: featCols.map((c) => c.name), X, y };
      }
    }
  }

  // 3. Classification input (boolean/categorical outcome + numeric features)
  let classification: PredictiveEngineInput['classification'] = null;
  if (outcomeCol && numericCols.length >= 1) {
    const oVec = vMap.get(outcomeCol.name) as CategoricalColumnVector | undefined;
    const featCols = numericCols.slice(0, 5);
    const fVecs = featCols.map((c) => vMap.get(c.name) as NumericColumnVector | undefined);
    if (oVec?.kind === 'dictionary' && fVecs.every((v) => v?.kind === 'numeric')) {
      const X: number[][] = [];
      const labels: string[] = [];
      const step = Math.max(1, Math.floor(indices.length / 600));
      for (let k = 0; k < indices.length; k += step) {
        const i = indices[k];
        const code = oVec.codes[i];
        if (code === 0) continue;
        const row: number[] = [];
        let ok = true;
        for (const fv of fVecs) {
          const val = fv!.data[i];
          if (Number.isNaN(val)) {
            ok = false;
            break;
          }
          row.push(val);
        }
        if (ok) {
          X.push(row);
          labels.push(oVec.dictionary[code - 1]);
        }
      }
      if (X.length >= 20) {
        classification = { featureNames: featCols.map((c) => c.name), X, labels };
      }
    }
  }

  const targetColumn = timeSeries ? targetNum?.name ?? null : regression ? targetNum?.name ?? null : classification ? outcomeCol?.name ?? null : targetNum?.name ?? null;

  return {
    targetColumn,
    timeSeries,
    regression,
    classification,
  };
}
