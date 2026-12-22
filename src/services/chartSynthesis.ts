import {
  AggregationFn,
  CategoricalColumnVector,
  ChartPref,
  ChartSpec,
  ColumnProfile,
  ColumnVector,
  ColumnarDataset,
  NumericColumnVector,
  SemanticRole,
  SnapshotEvaluation,
  ThresholdRule,
} from '../types/engine.ts';
import {
  aggregateValues,
  formatCompactNumber,
  getEffectiveRole,
  lttbDownsample,
} from './columnarEngine.ts';
import { computeTimeSeriesForecast } from './forecastEngine.ts';
import type { BoxPlotSegment } from '../components/CanvasBoxPlotChart.tsx';
import type { PivotMatrixData } from '../components/CanvasPivotHeatmap.tsx';
import type { ForecastOutput } from '../types/agent.ts';

function pickPrimaryMetric(
  cols: ColumnProfile[],
  roleOverrides?: Record<string, SemanticRole>,
  droppedColumns?: string[]
): ColumnProfile | undefined {
  const rank = (c: ColumnProfile) => {
    const r = getEffectiveRole(c, roleOverrides, droppedColumns);
    if (r === 'risk_score') return 0;
    if (r === 'target') return 1;
    if (r === 'metric') return 2;
    return 3;
  };
  return cols
    .filter((c) => c.detectedType === 'numeric' && c.numericStats && c.numericStats.count > 0)
    .sort((a, b) => rank(a) - rank(b))[0];
}

/**
 * Deterministic chart synthesis registry.
 * Reads the active dataset profile (respecting role overrides and dropped columns)
 * and emits ONLY charts that are mathematically valid for that dataset's columns.
 */
export function synthesizeCharts(
  dataset: ColumnarDataset,
  roleOverrides?: Record<string, SemanticRole>,
  droppedColumns?: string[],
  chartPrefs?: Record<string, ChartPref>
): ChartSpec[] {
  const activeCols = dataset.profile.columns.filter(
    (c) => getEffectiveRole(c, roleOverrides, droppedColumns) !== 'ignored'
  );

  const dateCols = activeCols.filter(
    (c) =>
      c.detectedType === 'datetime' &&
      c.dateRange &&
      c.dateRange.spanDays >= 0 &&
      c.nullRate < 0.95
  );
  const numericCols = activeCols.filter(
    (c) =>
      c.detectedType === 'numeric' &&
      c.numericStats &&
      c.numericStats.count >= 1 &&
      c.numericStats.std >= 0
  );
  const continuousNumericCols = numericCols.filter(
    (c) => c.numericStats && c.numericStats.min < c.numericStats.max
  );
  const cohortCols = activeCols.filter(
    (c) =>
      (c.detectedType === 'categorical' || getEffectiveRole(c, roleOverrides, droppedColumns) === 'cohort') &&
      c.uniqueCount >= 2 &&
      c.uniqueCount <= 20 &&
      c.nullRate < 0.95
  );
  const outcomeCols = activeCols.filter(
    (c) =>
      (c.detectedType === 'boolean' || getEffectiveRole(c, roleOverrides, droppedColumns) === 'status') &&
      c.uniqueCount >= 2 &&
      c.uniqueCount <= 8
  );

  const primaryMetric = pickPrimaryMetric(activeCols, roleOverrides, droppedColumns);
  const activeNumericNames = new Set(continuousNumericCols.map((c) => c.name));

  const specs: ChartSpec[] = [];

  // 1. Datetime + Numeric -> Time-Series Trend + Forecast Confidence Band + Anomaly Control Chart
  if (dateCols.length > 0 && primaryMetric) {
    const dtCol = dateCols[0];
    specs.push({
      id: `ts-${dtCol.name}-${primaryMetric.name}`,
      kind: 'timeseries',
      title: `${primaryMetric.name} Trend`,
      reason: `Datetime (${dtCol.dateRange!.spanDays}d span) + Numeric (${getEffectiveRole(primaryMetric, roleOverrides, droppedColumns)})`,
      xCol: dtCol.name,
      yCol: primaryMetric.name,
      aggregation: 'avg',
    });

    if (dtCol.dateRange!.spanDays >= 7 && dtCol.uniqueCount >= 6) {
      specs.push({
        id: `fc-${dtCol.name}-${primaryMetric.name}`,
        kind: 'forecast_band',
        title: `${primaryMetric.name} Forecast (6-Step)`,
        reason: `Statistical holdout forecast + 95% confidence band`,
        xCol: dtCol.name,
        yCol: primaryMetric.name,
        aggregation: 'avg',
      });
    }

    specs.push({
      id: `ctrl-${dtCol.name}-${primaryMetric.name}`,
      kind: 'control_chart',
      title: `${primaryMetric.name} Control Chart`,
      reason: `Mean ± 2σ UCL/LCL bands flagging spikes & drops`,
      xCol: dtCol.name,
      yCol: primaryMetric.name,
      aggregation: 'avg',
    });
  }

  // 2. Categorical (2-20 unique) + Numeric -> Cohort Comparison + Pareto 80/20 + Box Plot + Variance Bridge
  if (cohortCols.length > 0 && primaryMetric) {
    const bestCohort =
      cohortCols.find((c) => c.uniqueCount >= 3 && c.uniqueCount <= 12) || cohortCols[0];
    specs.push({
      id: `bar-${bestCohort.name}-${primaryMetric.name}`,
      kind: 'cohort_bar',
      title: `${primaryMetric.name} by ${bestCohort.name}`,
      reason: `Categorical (${bestCohort.uniqueCount} unique) + Numeric`,
      xCol: bestCohort.name,
      yCol: primaryMetric.name,
      aggregation: 'avg',
    });

    specs.push({
      id: `pareto-${bestCohort.name}-${primaryMetric.name}`,
      kind: 'pareto',
      title: `Pareto Drivers: ${primaryMetric.name} by ${bestCohort.name}`,
      reason: `Sorted share + cumulative 80/20 line`,
      xCol: bestCohort.name,
      yCol: primaryMetric.name,
      aggregation: 'sum',
    });

    if (primaryMetric.numericStats!.min < primaryMetric.numericStats!.max) {
      specs.push({
        id: `box-${bestCohort.name}-${primaryMetric.name}`,
        kind: 'box_plot',
        title: `${primaryMetric.name} Spread by ${bestCohort.name}`,
        reason: `Median, IQR, min/max & outlier count`,
        xCol: bestCohort.name,
        yCol: primaryMetric.name,
        aggregation: 'median',
      });

      if (dateCols.length > 0) {
        specs.push({
          id: `var-${bestCohort.name}-${primaryMetric.name}`,
          kind: 'variance_bridge',
          title: `Period Variance: ${primaryMetric.name} by ${bestCohort.name}`,
          reason: `First-half vs second-half delta by segment`,
          xCol: bestCohort.name,
          yCol: primaryMetric.name,
          groupCol: dateCols[0].name,
          aggregation: 'avg',
        });
      }
    }

    // Target vs Actual Bullet Bar
    specs.push({
      id: `bullet-${bestCohort.name}-${primaryMetric.name}`,
      kind: 'target_bullet',
      title: `Target Attainment: ${primaryMetric.name}`,
      reason: `Cohort actuals vs active warning/critical threshold`,
      xCol: bestCohort.name,
      yCol: primaryMetric.name,
      aggregation: 'avg',
    });

    const secondCohort = cohortCols.find((c) => c.name !== bestCohort.name);
    if (secondCohort && primaryMetric) {
      specs.push({
        id: `pivot-${bestCohort.name}-${secondCohort.name}-${primaryMetric.name}`,
        kind: 'pivot_heatmap',
        title: `${primaryMetric.name}: ${bestCohort.name} × ${secondCohort.name}`,
        reason: `Contingency heatmap across two cohorts`,
        xCol: bestCohort.name,
        groupCol: secondCohort.name,
        yCol: primaryMetric.name,
        aggregation: 'avg',
      });
    }
  }

  // 3. Numeric + Numeric -> Highest |r| Correlation Scatter (Canvas-rendered)
  const validCorrs = dataset.profile.correlations.filter(
    (c) => activeNumericNames.has(c.colA) && activeNumericNames.has(c.colB)
  );
  if (validCorrs.length > 0) {
    const top = validCorrs[0];
    specs.push({
      id: `scatter-${top.colA}-${top.colB}`,
      kind: 'scatter',
      title: `${top.colA} vs ${top.colB}`,
      reason: `Strongest correlation (r = ${top.r.toFixed(2)}, n = ${top.n.toLocaleString()})`,
      xCol: top.colA,
      yCol: top.colB,
      aggregation: 'avg',
    });
  } else if (continuousNumericCols.length >= 2) {
    specs.push({
      id: `scatter-${continuousNumericCols[0].name}-${continuousNumericCols[1].name}`,
      kind: 'scatter',
      title: `${continuousNumericCols[0].name} vs ${continuousNumericCols[1].name}`,
      reason: `Numeric pair distribution`,
      xCol: continuousNumericCols[0].name,
      yCol: continuousNumericCols[1].name,
      aggregation: 'avg',
    });
  }

  // 4. Numeric (continuous) -> Histogram / Quantile Distribution with Threshold Lines
  if (continuousNumericCols.length > 0) {
    const histCol =
      primaryMetric && primaryMetric.numericStats!.min < primaryMetric.numericStats!.max
        ? primaryMetric
        : continuousNumericCols[0];
    specs.push({
      id: `hist-${histCol.name}`,
      kind: 'histogram',
      title: `${histCol.name} Distribution`,
      reason: `Continuous numeric (skew ${histCol.numericStats!.skew.toFixed(2)}, ${histCol.numericStats!.outlierCount} outliers)`,
      xCol: histCol.name,
      aggregation: 'count',
    });

    if (dateCols.length === 0 && continuousNumericCols.length >= 2) {
      const altHist = continuousNumericCols.find((c) => c.name !== histCol.name);
      if (altHist) {
        specs.push({
          id: `hist-${altHist.name}`,
          kind: 'histogram',
          title: `${altHist.name} Distribution`,
          reason: `Continuous numeric (p95 = ${formatCompactNumber(altHist.numericStats!.p95)})`,
          xCol: altHist.name,
          aggregation: 'count',
        });
      }
    }
  }

  // 5. Categorical + Status/Outcome -> 100% / Count Stacked Share Breakdown + Stage Funnel
  if (cohortCols.length > 0 && outcomeCols.length > 0) {
    const groupCol = cohortCols.find((c) => c.name !== outcomeCols[0].name) || cohortCols[0];
    const outcomeCol = outcomeCols[0];
    if (groupCol.name !== outcomeCol.name) {
      specs.push({
        id: `stack-${groupCol.name}-${outcomeCol.name}`,
        kind: 'stacked_outcome',
        title: `${outcomeCol.name} Share by ${groupCol.name}`,
        reason: `Categorical (${groupCol.uniqueCount}) × Outcome (${outcomeCol.uniqueCount})`,
        xCol: groupCol.name,
        groupCol: outcomeCol.name,
        aggregation: 'count',
      });
    }
  }

  const funnelCol = activeCols.find(
    (c) =>
      c.detectedType === 'categorical' &&
      c.uniqueCount >= 3 &&
      c.uniqueCount <= 8 &&
      /(stage|status|phase|step|funnel|tier|arm|response)/i.test(c.name)
  );
  if (funnelCol) {
    specs.push({
      id: `funnel-${funnelCol.name}`,
      kind: 'funnel',
      title: `Stage Funnel: ${funnelCol.name}`,
      reason: `Ordered volume & step-down conversion share`,
      xCol: funnelCol.name,
      aggregation: 'count',
    });
  }

  // 6. Multiple Numerics (>= 3) -> Correlation Matrix Heatmap (Canvas-rendered)
  if (continuousNumericCols.length >= 3) {
    specs.push({
      id: `heatmap-correlations`,
      kind: 'correlation_heatmap',
      title: `Numeric Correlation Matrix`,
      reason: `${Math.min(12, continuousNumericCols.length)} numeric columns (Pearson r)`,
      aggregation: 'avg',
    });
  }

  // Apply user preferences (pin, hide, swap axes, aggregation override, custom cols)
  const merged = specs.map((spec) => {
    const pref = chartPrefs?.[spec.id];
    if (!pref) return spec;
    const next: ChartSpec = {
      ...spec,
      pinned: pref.pinned ?? spec.pinned,
      hidden: pref.hidden ?? spec.hidden,
      aggregation: pref.aggregation ?? spec.aggregation,
      swapped: pref.swapped ?? spec.swapped,
      xCol: pref.xCol ?? spec.xCol,
      yCol: pref.yCol ?? spec.yCol,
      groupCol: pref.groupCol ?? spec.groupCol,
    };
    if (pref.swapped && next.kind === 'scatter' && spec.xCol && spec.yCol) {
      next.xCol = pref.xCol ?? spec.yCol;
      next.yCol = pref.yCol ?? spec.xCol;
      next.title = `${next.xCol} vs ${next.yCol}`;
    }
    return next;
  });

  // Sort pinned charts first while preserving deterministic registry order
  return merged.sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
}

function getVecMap(dataset: ColumnarDataset): Map<string, ColumnVector> {
  const m = new Map<string, ColumnVector>();
  dataset.vectors.forEach((v) => m.set(v.name, v));
  return m;
}

// =========================================================================
// Fast Pre-Aggregated Data Builders (capped to prevent main-thread SVG lag)
// =========================================================================

export interface TimeSeriesPoint {
  x: number;
  label: string;
  minMs: number;
  maxMs: number;
  value: number;
  y: number;
  baseline: number;
  count: number;
  isAnomaly: boolean;
}

export function buildTimeSeriesData(
  dataset: ColumnarDataset,
  evaluation: SnapshotEvaluation,
  dateCol: string,
  metricCol: string,
  agg: AggregationFn,
  rule?: ThresholdRule
): { points: TimeSeriesPoint[]; totalRows: number; bucketLabel: string; thresholdLine?: number } {
  const vMap = getVecMap(dataset);
  const dtVec = vMap.get(dateCol) as NumericColumnVector | undefined;
  const valVec = vMap.get(metricCol) as NumericColumnVector | undefined;
  if (!dtVec || !valVec || dtVec.kind !== 'datetime' || valVec.kind !== 'numeric') {
    return { points: [], totalRows: 0, bucketLabel: 'day' };
  }

  const indices = evaluation.matchedIndices;
  let minMs = Infinity;
  let maxMs = -Infinity;
  for (let k = 0; k < indices.length; k++) {
    const i = indices[k];
    const t = dtVec.data[i];
    if (Number.isNaN(t)) continue;
    if (t < minMs) minMs = t;
    if (t > maxMs) maxMs = t;
  }
  if (!Number.isFinite(minMs) || !Number.isFinite(maxMs)) {
    return { points: [], totalRows: 0, bucketLabel: 'day' };
  }

  const spanMs = Math.max(86_400_000, maxMs - minMs);
  const spanDays = spanMs / 86_400_000;
  let bucketMs = 86_400_000;
  let bucketLabel = 'day';
  if (spanDays <= 3) {
    bucketMs = 3_600_000;
    bucketLabel = 'hour';
  } else if (spanDays <= 180) {
    bucketMs = 86_400_000;
    bucketLabel = 'day';
  } else if (spanDays <= 730) {
    bucketMs = 7 * 86_400_000;
    bucketLabel = 'week';
  } else {
    bucketMs = 30 * 86_400_000;
    bucketLabel = 'month';
  }

  // Ensure <= 360 initial buckets before LTTB
  if (spanMs / bucketMs > 360) {
    bucketMs = Math.ceil(spanMs / 360);
    bucketLabel = 'bucket';
  }

  const buckets = new Map<number, number[]>();
  let totalValid = 0;
  for (let k = 0; k < indices.length; k++) {
    const i = indices[k];
    const t = dtVec.data[i];
    const v = valVec.data[i];
    if (Number.isNaN(t) || Number.isNaN(v)) continue;
    totalValid++;
    const bIdx = Math.floor((t - minMs) / bucketMs);
    let arr = buckets.get(bIdx);
    if (!arr) {
      arr = [];
      buckets.set(bIdx, arr);
    }
    arr.push(v);
  }

  const sortedKeys = Array.from(buckets.keys()).sort((a, b) => a - b);
  const rawPoints: TimeSeriesPoint[] = sortedKeys.map((bIdx) => {
    const vals = buckets.get(bIdx)!;
    const value = aggregateValues(vals, agg);
    const bMin = minMs + bIdx * bucketMs;
    const bMax = bMin + bucketMs;
    const d = new Date(bMin);
    const label =
      bucketLabel === 'hour'
        ? `${d.toISOString().slice(5, 10)} ${d.toISOString().slice(11, 16)}`
        : d.toISOString().slice(0, 10);
    return {
      x: bMin,
      label,
      minMs: bMin,
      maxMs: bMax,
      value: Math.round(value * 100) / 100,
      y: Math.round(value * 100) / 100,
      baseline: 0,
      count: vals.length,
      isAnomaly: false,
    };
  });

  // LTTB cap to <= 300 points
  const downsampled = lttbDownsample(rawPoints, 300);

  // Rolling baseline (window 7) & anomaly detection (> mean + 1.8*std or rule critical)
  const values = downsampled.map((p) => p.value);
  const mean = values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, values.length);
  const std = Math.sqrt(variance);

  for (let i = 0; i < downsampled.length; i++) {
    const wStart = Math.max(0, i - 3);
    const wEnd = Math.min(downsampled.length - 1, i + 3);
    let wSum = 0;
    let wCount = 0;
    for (let j = wStart; j <= wEnd; j++) {
      wSum += downsampled[j].value;
      wCount++;
    }
    downsampled[i].baseline = Math.round((wSum / Math.max(1, wCount)) * 100) / 100;
    const zAnomaly = std > 0 && Math.abs(downsampled[i].value - mean) > 1.85 * std;
    const ruleAnomaly =
      rule && rule.enabled && agg !== 'count' && agg !== 'sum'
        ? rule.operator === '>' || rule.operator === '>='
          ? downsampled[i].value >= rule.criticalThreshold
          : downsampled[i].value <= rule.criticalThreshold
        : false;
    downsampled[i].isAnomaly = zAnomaly || ruleAnomaly;
  }

  return {
    points: downsampled,
    totalRows: totalValid,
    bucketLabel,
    thresholdLine: rule && rule.enabled && agg !== 'count' && agg !== 'sum' ? rule.criticalThreshold : undefined,
  };
}

export interface CohortBarPoint {
  category: string;
  value: number;
  count: number;
  criticalCount: number;
  isOther?: boolean;
}

export function buildCohortBarData(
  dataset: ColumnarDataset,
  evaluation: SnapshotEvaluation,
  catCol: string,
  metricCol: string,
  agg: AggregationFn,
  maxCategories = 12
): { points: CohortBarPoint[]; totalRows: number; truncated: boolean } {
  const vMap = getVecMap(dataset);
  const cVec = vMap.get(catCol) as CategoricalColumnVector | undefined;
  const mVec = vMap.get(metricCol) as NumericColumnVector | undefined;
  if (!cVec || !mVec || cVec.kind !== 'dictionary' || mVec.kind !== 'numeric') {
    return { points: [], totalRows: 0, truncated: false };
  }

  const groups = new Map<string, { vals: number[]; criticalCount: number }>();
  const indices = evaluation.matchedIndices;
  let totalRows = 0;

  for (let k = 0; k < indices.length; k++) {
    const i = indices[k];
    const code = cVec.codes[i];
    const v = mVec.data[i];
    if (code === 0 || Number.isNaN(v)) continue;
    totalRows++;
    const label = cVec.dictionary[code - 1] ?? 'Unknown';
    let g = groups.get(label);
    if (!g) {
      g = { vals: [], criticalCount: 0 };
      groups.set(label, g);
    }
    g.vals.push(v);
    if (evaluation.effectiveStatusCodes[i] === 2) g.criticalCount++;
  }

  const all: CohortBarPoint[] = Array.from(groups.entries()).map(([category, g]) => ({
    category,
    value: Math.round(aggregateValues(g.vals, agg) * 100) / 100,
    count: g.vals.length,
    criticalCount: g.criticalCount,
  }));

  all.sort((a, b) => b.value - a.value);

  if (all.length <= maxCategories) {
    return { points: all, totalRows, truncated: false };
  }

  const top = all.slice(0, maxCategories);
  const rest = all.slice(maxCategories);
  const restVals: number[] = [];
  let restCrit = 0;
  let restCount = 0;
  for (const r of rest) {
    const rawGroup = groups.get(r.category);
    if (rawGroup) {
      restVals.push(...rawGroup.vals);
      restCrit += rawGroup.criticalCount;
      restCount += rawGroup.vals.length;
    }
  }
  top.push({
    category: `Other (${rest.length})`,
    value: Math.round(aggregateValues(restVals, agg) * 100) / 100,
    count: restCount,
    criticalCount: restCrit,
    isOther: true,
  });

  return { points: top, totalRows, truncated: true };
}

export interface HistogramBin {
  label: string;
  min: number;
  max: number;
  count: number;
  pass: number;
  warning: number;
  critical: number;
}

export function buildHistogramData(
  dataset: ColumnarDataset,
  evaluation: SnapshotEvaluation,
  colName: string,
  binCount = 24
): { bins: HistogramBin[]; totalRows: number; min: number; max: number } {
  const vMap = getVecMap(dataset);
  const vec = vMap.get(colName) as NumericColumnVector | undefined;
  if (!vec || vec.kind !== 'numeric') {
    return { bins: [], totalRows: 0, min: 0, max: 0 };
  }

  const indices = evaluation.matchedIndices;
  let min = Infinity;
  let max = -Infinity;
  let count = 0;
  for (let k = 0; k < indices.length; k++) {
    const v = vec.data[indices[k]];
    if (Number.isNaN(v)) continue;
    count++;
    if (v < min) min = v;
    if (v > max) max = v;
  }

  if (count === 0 || !Number.isFinite(min) || !Number.isFinite(max)) {
    return { bins: [], totalRows: 0, min: 0, max: 0 };
  }

  const safeBinCount = min === max ? 1 : Math.min(40, Math.max(10, binCount));
  const width = min === max ? 1 : (max - min) / safeBinCount;
  const bins: HistogramBin[] = Array.from({ length: safeBinCount }, (_, b) => {
    const bMin = min + b * width;
    const bMax = bMin + width;
    return {
      label: formatCompactNumber(bMin),
      min: bMin,
      max: bMax,
      count: 0,
      pass: 0,
      warning: 0,
      critical: 0,
    };
  });

  for (let k = 0; k < indices.length; k++) {
    const idx = indices[k];
    const v = vec.data[idx];
    if (Number.isNaN(v)) continue;
    let b = min === max ? 0 : Math.floor((v - min) / width);
    if (b >= safeBinCount) b = safeBinCount - 1;
    if (b < 0) b = 0;
    bins[b].count++;
    const code = evaluation.effectiveStatusCodes[idx];
    if (code === 2 || code === 4) bins[b].critical++;
    else if (code === 1 || code === 3) bins[b].warning++;
    else bins[b].pass++;
  }

  return { bins, totalRows: count, min, max };
}

export interface StackedOutcomeData {
  rows: Record<string, string | number>[];
  seriesKeys: string[];
  totalRows: number;
}

export function buildStackedOutcomeData(
  dataset: ColumnarDataset,
  evaluation: SnapshotEvaluation,
  groupCol: string,
  outcomeCol: string
): StackedOutcomeData {
  const vMap = getVecMap(dataset);
  const gVec = vMap.get(groupCol) as CategoricalColumnVector | undefined;
  const oVec = vMap.get(outcomeCol) as CategoricalColumnVector | undefined;
  if (!gVec || !oVec || gVec.kind !== 'dictionary' || oVec.kind !== 'dictionary') {
    return { rows: [], seriesKeys: [], totalRows: 0 };
  }

  const outcomeSet = new Set<string>();
  const map = new Map<string, Record<string, number>>();
  const indices = evaluation.matchedIndices;
  let totalRows = 0;

  for (let k = 0; k < indices.length; k++) {
    const i = indices[k];
    const gCode = gVec.codes[i];
    const oCode = oVec.codes[i];
    if (gCode === 0 || oCode === 0) continue;
    totalRows++;
    const gLabel = gVec.dictionary[gCode - 1];
    const oLabel = oVec.dictionary[oCode - 1];
    outcomeSet.add(oLabel);
    let rec = map.get(gLabel);
    if (!rec) {
      rec = {};
      map.set(gLabel, rec);
    }
    rec[oLabel] = (rec[oLabel] || 0) + 1;
  }

  const seriesKeys = Array.from(outcomeSet).slice(0, 8);
  const rows = Array.from(map.entries())
    .map(([category, counts]) => {
      const total = seriesKeys.reduce((a, k) => a + (counts[k] || 0), 0);
      const entry: Record<string, string | number> = { category, _total: total };
      for (const key of seriesKeys) {
        entry[key] = counts[key] || 0;
      }
      return entry;
    })
    .sort((a, b) => Number(b._total) - Number(a._total))
    .slice(0, 12);

  return { rows, seriesKeys, totalRows };
}

export interface ScatterSamplePoint {
  rowIndex: number;
  x: number;
  y: number;
  statusCode: number;
}

/**
 * Deterministic stratified scatter sampler capped at maxPoints (default 1,500)
 * so Canvas scatter rendering stays crisp and instantaneous even for 100k+ rows.
 */
export function buildScatterSample(
  dataset: ColumnarDataset,
  evaluation: SnapshotEvaluation,
  xCol: string,
  yCol: string,
  maxPoints = 1500
): { points: ScatterSamplePoint[]; totalValid: number; sampled: boolean; xMin: number; xMax: number; yMin: number; yMax: number; r: number } {
  const vMap = getVecMap(dataset);
  const xVec = vMap.get(xCol) as NumericColumnVector | undefined;
  const yVec = vMap.get(yCol) as NumericColumnVector | undefined;
  if (!xVec || !yVec || xVec.kind !== 'numeric' || yVec.kind !== 'numeric') {
    return { points: [], totalValid: 0, sampled: false, xMin: 0, xMax: 1, yMin: 0, yMax: 1, r: 0 };
  }

  const indices = evaluation.matchedIndices;
  let validCount = 0;
  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumX2 = 0;
  let sumY2 = 0;

  for (let k = 0; k < indices.length; k++) {
    const i = indices[k];
    const x = xVec.data[i];
    const y = yVec.data[i];
    if (Number.isNaN(x) || Number.isNaN(y)) continue;
    validCount++;
    if (x < xMin) xMin = x;
    if (x > xMax) xMax = x;
    if (y < yMin) yMin = y;
    if (y > yMax) yMax = y;
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumX2 += x * x;
    sumY2 += y * y;
  }

  if (validCount === 0) {
    return { points: [], totalValid: 0, sampled: false, xMin: 0, xMax: 1, yMin: 0, yMax: 1, r: 0 };
  }

  const num = validCount * sumXY - sumX * sumY;
  const den = Math.sqrt(Math.max(0, (validCount * sumX2 - sumX * sumX) * (validCount * sumY2 - sumY * sumY)));
  const r = den > 1e-12 ? Math.max(-1, Math.min(1, num / den)) : 0;

  const step = validCount <= maxPoints ? 1 : validCount / maxPoints;
  const points: ScatterSamplePoint[] = [];
  let seen = 0;
  let nextPick = 0;

  for (let k = 0; k < indices.length; k++) {
    const i = indices[k];
    const x = xVec.data[i];
    const y = yVec.data[i];
    if (Number.isNaN(x) || Number.isNaN(y)) continue;
    if (seen >= nextPick && points.length < maxPoints) {
      points.push({
        rowIndex: i,
        x,
        y,
        statusCode: evaluation.effectiveStatusCodes[i],
      });
      nextPick += step;
    }
    seen++;
  }

  return {
    points,
    totalValid: validCount,
    sampled: validCount > maxPoints,
    xMin,
    xMax: xMax === xMin ? xMin + 1 : xMax,
    yMin,
    yMax: yMax === yMin ? yMin + 1 : yMax,
    r: Math.round(r * 1000) / 1000,
  };
}

// =========================================================================
// Extended Analytical Chart Data Builders
// =========================================================================

export interface ForecastChartPoint {
  label: string;
  actual?: number;
  forecast?: number;
  ciLower?: number;
  ciBand?: number;
  isForecast: boolean;
}

export function buildForecastChartData(
  dataset: ColumnarDataset,
  evaluation: SnapshotEvaluation,
  dateCol: string,
  metricCol: string,
  agg: AggregationFn,
  customForecast?: ForecastOutput | null
): { points: ForecastChartPoint[]; forecast: ForecastOutput | null; totalRows: number; bucketLabel: string } {
  const ts = buildTimeSeriesData(dataset, evaluation, dateCol, metricCol, agg);
  if (ts.points.length < 6) {
    return { points: [], forecast: null, totalRows: ts.totalRows, bucketLabel: ts.bucketLabel };
  }

  const forecast =
    customForecast && customForecast.metric === metricCol && customForecast.points.length > 0
      ? customForecast
      : computeTimeSeriesForecast(
          ts.points.map((p) => ({ label: p.label, x: p.x, value: p.value, count: p.count })),
          metricCol,
          dateCol,
          ts.bucketLabel,
          6
        );

  const histTail = ts.points.slice(-36);
  const points: ForecastChartPoint[] = histTail.map((p, idx) => {
    const isLast = idx === histTail.length - 1;
    return {
      label: p.label,
      actual: p.value,
      forecast: isLast ? p.value : undefined,
      ciLower: isLast ? p.value : undefined,
      ciBand: isLast ? 0 : undefined,
      isForecast: false,
    };
  });

  if (forecast) {
    for (const fp of forecast.points) {
      points.push({
        label: fp.label,
        forecast: fp.value,
        ciLower: fp.lower,
        ciBand: Math.max(0, Math.round((fp.upper - fp.lower) * 100) / 100),
        isForecast: true,
      });
    }
  }

  return { points, forecast, totalRows: ts.totalRows, bucketLabel: ts.bucketLabel };
}

export interface ControlChartPoint {
  label: string;
  minMs: number;
  maxMs: number;
  value: number;
  mean: number;
  ucl: number;
  lcl: number;
  count: number;
  isAnomaly: boolean;
}

export function buildControlChartData(
  dataset: ColumnarDataset,
  evaluation: SnapshotEvaluation,
  dateCol: string,
  metricCol: string,
  agg: AggregationFn
): { points: ControlChartPoint[]; mean: number; ucl: number; lcl: number; anomalyCount: number; totalRows: number; bucketLabel: string } {
  const ts = buildTimeSeriesData(dataset, evaluation, dateCol, metricCol, agg);
  if (ts.points.length === 0) {
    return { points: [], mean: 0, ucl: 0, lcl: 0, anomalyCount: 0, totalRows: 0, bucketLabel: ts.bucketLabel };
  }
  const vals = ts.points.map((p) => p.value);
  const mean = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
  const std = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, vals.length));
  const ucl = Math.round((mean + 2 * std) * 100) / 100;
  const lcl = Math.round((mean - 2 * std) * 100) / 100;
  const roundedMean = Math.round(mean * 100) / 100;

  let anomalyCount = 0;
  const points: ControlChartPoint[] = ts.points.map((p) => {
    const isAnomaly = std > 0 && (p.value > ucl || p.value < lcl);
    if (isAnomaly) anomalyCount++;
    return {
      label: p.label,
      minMs: p.minMs,
      maxMs: p.maxMs,
      value: p.value,
      mean: roundedMean,
      ucl,
      lcl,
      count: p.count,
      isAnomaly,
    };
  });

  return { points, mean: roundedMean, ucl, lcl, anomalyCount, totalRows: ts.totalRows, bucketLabel: ts.bucketLabel };
}

export interface ParetoPoint {
  category: string;
  value: number;
  cumPct: number;
  sharePct: number;
  count: number;
  isOther?: boolean;
}

export function buildParetoData(
  dataset: ColumnarDataset,
  evaluation: SnapshotEvaluation,
  catCol: string,
  metricCol: string,
  agg: AggregationFn,
  maxCategories = 12
): { points: ParetoPoint[]; totalRows: number; totalValue: number; top80Count: number } {
  const bar = buildCohortBarData(dataset, evaluation, catCol, metricCol, agg, maxCategories);
  const positiveSum = bar.points.reduce((acc, p) => acc + Math.max(0, p.value), 0);
  if (positiveSum <= 0) {
    return { points: [], totalRows: bar.totalRows, totalValue: 0, top80Count: 0 };
  }

  let running = 0;
  let top80Count = 0;
  let hit80 = false;
  const points: ParetoPoint[] = bar.points.map((p) => {
    const v = Math.max(0, p.value);
    running += v;
    const sharePct = Math.round((v / positiveSum) * 1000) / 10;
    const cumPct = Math.min(100, Math.round((running / positiveSum) * 1000) / 10);
    if (!hit80) {
      top80Count++;
      if (cumPct >= 80) hit80 = true;
    }
    return {
      category: p.category,
      value: p.value,
      sharePct,
      cumPct,
      count: p.count,
      isOther: p.isOther,
    };
  });

  return { points, totalRows: bar.totalRows, totalValue: Math.round(positiveSum * 100) / 100, top80Count };
}

function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * p;
  const base = Math.floor(pos);
  const rest = pos - base;
  return sorted[base + 1] !== undefined ? sorted[base] + rest * (sorted[base + 1] - sorted[base]) : sorted[base];
}

export function buildBoxPlotData(
  dataset: ColumnarDataset,
  evaluation: SnapshotEvaluation,
  catCol: string,
  metricCol: string,
  maxSegments = 10
): { segments: BoxPlotSegment[]; totalRows: number } {
  const vMap = getVecMap(dataset);
  const cVec = vMap.get(catCol) as CategoricalColumnVector | undefined;
  const mVec = vMap.get(metricCol) as NumericColumnVector | undefined;
  if (!cVec || !mVec || cVec.kind !== 'dictionary' || mVec.kind !== 'numeric') {
    return { segments: [], totalRows: 0 };
  }

  const groups = new Map<string, number[]>();
  const indices = evaluation.matchedIndices;
  let totalRows = 0;

  for (let k = 0; k < indices.length; k++) {
    const i = indices[k];
    const code = cVec.codes[i];
    const v = mVec.data[i];
    if (code === 0 || Number.isNaN(v)) continue;
    totalRows++;
    const label = cVec.dictionary[code - 1] ?? 'Unknown';
    let arr = groups.get(label);
    if (!arr) {
      arr = [];
      groups.set(label, arr);
    }
    arr.push(v);
  }

  const segments: BoxPlotSegment[] = Array.from(groups.entries())
    .map(([category, vals]) => {
      vals.sort((a, b) => a - b);
      const p25 = quantile(vals, 0.25);
      const median = quantile(vals, 0.5);
      const p75 = quantile(vals, 0.75);
      const iqr = p75 - p25;
      const lowFence = p25 - 1.5 * iqr;
      const highFence = p75 + 1.5 * iqr;
      let outlierCount = 0;
      for (const v of vals) {
        if (v < lowFence || v > highFence) outlierCount++;
      }
      return {
        category,
        count: vals.length,
        min: vals[0],
        p25,
        median,
        p75,
        max: vals[vals.length - 1],
        outlierCount,
      };
    })
    .sort((a, b) => b.median - a.median)
    .slice(0, maxSegments);

  return { segments, totalRows };
}

export interface VarianceBridgePoint {
  category: string;
  firstHalf: number;
  secondHalf: number;
  delta: number;
  deltaPct: number;
  count: number;
}

export function buildVarianceBridgeData(
  dataset: ColumnarDataset,
  evaluation: SnapshotEvaluation,
  catCol: string,
  metricCol: string,
  dateCol: string,
  agg: AggregationFn,
  maxCategories = 10
): { points: VarianceBridgePoint[]; midpointLabel: string; totalRows: number } {
  const vMap = getVecMap(dataset);
  const cVec = vMap.get(catCol) as CategoricalColumnVector | undefined;
  const mVec = vMap.get(metricCol) as NumericColumnVector | undefined;
  const dVec = vMap.get(dateCol) as NumericColumnVector | undefined;
  if (!cVec || !mVec || !dVec || cVec.kind !== 'dictionary' || mVec.kind !== 'numeric' || dVec.kind !== 'datetime') {
    return { points: [], midpointLabel: '', totalRows: 0 };
  }

  const indices = evaluation.matchedIndices;
  let minMs = Infinity;
  let maxMs = -Infinity;
  for (let k = 0; k < indices.length; k++) {
    const t = dVec.data[indices[k]];
    if (Number.isNaN(t)) continue;
    if (t < minMs) minMs = t;
    if (t > maxMs) maxMs = t;
  }
  if (!Number.isFinite(minMs) || !Number.isFinite(maxMs) || minMs === maxMs) {
    return { points: [], midpointLabel: '', totalRows: 0 };
  }

  const midMs = (minMs + maxMs) / 2;
  const groups = new Map<string, { first: number[]; second: number[] }>();
  let totalRows = 0;

  for (let k = 0; k < indices.length; k++) {
    const i = indices[k];
    const code = cVec.codes[i];
    const v = mVec.data[i];
    const t = dVec.data[i];
    if (code === 0 || Number.isNaN(v) || Number.isNaN(t)) continue;
    totalRows++;
    const label = cVec.dictionary[code - 1] ?? 'Unknown';
    let g = groups.get(label);
    if (!g) {
      g = { first: [], second: [] };
      groups.set(label, g);
    }
    if (t < midMs) g.first.push(v);
    else g.second.push(v);
  }

  const points: VarianceBridgePoint[] = Array.from(groups.entries())
    .filter(([, g]) => g.first.length > 0 && g.second.length > 0)
    .map(([category, g]) => {
      const firstHalf = Math.round(aggregateValues(g.first, agg) * 100) / 100;
      const secondHalf = Math.round(aggregateValues(g.second, agg) * 100) / 100;
      const delta = Math.round((secondHalf - firstHalf) * 100) / 100;
      const deltaPct = Math.abs(firstHalf) > 1e-6 ? Math.round((delta / Math.abs(firstHalf)) * 1000) / 10 : 0;
      return {
        category,
        firstHalf,
        secondHalf,
        delta,
        deltaPct,
        count: g.first.length + g.second.length,
      };
    })
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, maxCategories);

  return {
    points,
    midpointLabel: new Date(midMs).toISOString().slice(0, 10),
    totalRows,
  };
}

export interface TargetBulletPoint {
  category: string;
  actual: number;
  warn: number;
  crit: number;
  status: 'pass' | 'warning' | 'critical';
  count: number;
}

export function buildTargetBulletData(
  dataset: ColumnarDataset,
  evaluation: SnapshotEvaluation,
  catCol: string,
  metricCol: string,
  agg: AggregationFn,
  rule?: ThresholdRule
): { points: TargetBulletPoint[]; warn?: number; crit?: number; operator?: string; totalRows: number } {
  const bar = buildCohortBarData(dataset, evaluation, catCol, metricCol, agg, 10);
  if (bar.points.length === 0) {
    return { points: [], totalRows: 0 };
  }
  const col = dataset.profile.columns.find((c) => c.name === metricCol);
  const fallbackWarn = col?.numericStats?.p75 ?? 0;
  const fallbackCrit = col?.numericStats?.p95 ?? fallbackWarn;
  const warn = rule && rule.enabled ? rule.warningThreshold : fallbackWarn;
  const crit = rule && rule.enabled ? rule.criticalThreshold : fallbackCrit;
  const op = rule?.operator ?? '>=';

  const evalStatus = (val: number): 'pass' | 'warning' | 'critical' => {
    const isHighBad = op === '>' || op === '>=';
    if (isHighBad) {
      if (val >= crit) return 'critical';
      if (val >= warn) return 'warning';
      return 'pass';
    }
    if (val <= crit) return 'critical';
    if (val <= warn) return 'warning';
    return 'pass';
  };

  return {
    points: bar.points.map((p) => ({
      category: p.category,
      actual: p.value,
      warn,
      crit,
      status: evalStatus(p.value),
      count: p.count,
    })),
    warn,
    crit,
    operator: op,
    totalRows: bar.totalRows,
  };
}

export interface FunnelStagePoint {
  stage: string;
  count: number;
  pctOfTop: number;
  dropOffPct: number;
}

export function buildFunnelData(
  dataset: ColumnarDataset,
  evaluation: SnapshotEvaluation,
  colName: string
): { stages: FunnelStagePoint[]; totalRows: number } {
  const vMap = getVecMap(dataset);
  const cVec = vMap.get(colName) as CategoricalColumnVector | undefined;
  if (!cVec || cVec.kind !== 'dictionary') {
    return { stages: [], totalRows: 0 };
  }

  const counts = new Map<string, number>();
  const indices = evaluation.matchedIndices;
  let totalRows = 0;

  for (let k = 0; k < indices.length; k++) {
    const code = cVec.codes[indices[k]];
    if (code === 0) continue;
    totalRows++;
    const label = cVec.dictionary[code - 1] ?? 'Unknown';
    counts.set(label, (counts.get(label) || 0) + 1);
  }

  const sorted = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);
  const topCount = Math.max(1, sorted[0]?.[1] ?? 1);

  const stages: FunnelStagePoint[] = sorted.map(([stage, count], idx) => {
    const prev = idx > 0 ? sorted[idx - 1][1] : count;
    const pctOfTop = Math.round((count / topCount) * 1000) / 10;
    const dropOffPct = idx > 0 && prev > 0 ? Math.round(((prev - count) / prev) * 1000) / 10 : 0;
    return { stage, count, pctOfTop, dropOffPct };
  });

  return { stages, totalRows };
}

export function buildPivotHeatmapData(
  dataset: ColumnarDataset,
  evaluation: SnapshotEvaluation,
  rowCol: string,
  colCol: string,
  metricCol: string,
  agg: AggregationFn
): PivotMatrixData {
  const vMap = getVecMap(dataset);
  const rVec = vMap.get(rowCol) as CategoricalColumnVector | undefined;
  const cVec = vMap.get(colCol) as CategoricalColumnVector | undefined;
  const mVec = vMap.get(metricCol) as NumericColumnVector | undefined;
  if (!rVec || !cVec || !mVec || rVec.kind !== 'dictionary' || cVec.kind !== 'dictionary' || mVec.kind !== 'numeric') {
    return { rows: [], cols: [], values: [], counts: [], min: 0, max: 0, totalRows: 0 };
  }

  const rowCounts = new Map<string, number>();
  const colCounts = new Map<string, number>();
  const cellVals = new Map<string, number[]>();
  const indices = evaluation.matchedIndices;
  let totalRows = 0;

  for (let k = 0; k < indices.length; k++) {
    const i = indices[k];
    const rc = rVec.codes[i];
    const cc = cVec.codes[i];
    const v = mVec.data[i];
    if (rc === 0 || cc === 0 || Number.isNaN(v)) continue;
    totalRows++;
    const rl = rVec.dictionary[rc - 1];
    const cl = cVec.dictionary[cc - 1];
    rowCounts.set(rl, (rowCounts.get(rl) || 0) + 1);
    colCounts.set(cl, (colCounts.get(cl) || 0) + 1);
    const key = `${rl}\u0000${cl}`;
    let arr = cellVals.get(key);
    if (!arr) {
      arr = [];
      cellVals.set(key, arr);
    }
    arr.push(v);
  }

  const rows = Array.from(rowCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([k]) => k);
  const cols = Array.from(colCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([k]) => k);

  let min = Infinity;
  let max = -Infinity;
  const values: number[][] = [];
  const counts: number[][] = [];

  for (const rl of rows) {
    const vRow: number[] = [];
    const cRow: number[] = [];
    for (const cl of cols) {
      const arr = cellVals.get(`${rl}\u0000${cl}`);
      if (!arr || arr.length === 0) {
        vRow.push(0);
        cRow.push(0);
      } else {
        const val = Math.round(aggregateValues(arr, agg) * 100) / 100;
        vRow.push(val);
        cRow.push(arr.length);
        if (val < min) min = val;
        if (val > max) max = val;
      }
    }
    values.push(vRow);
    counts.push(cRow);
  }

  return {
    rows,
    cols,
    values,
    counts,
    min: Number.isFinite(min) ? min : 0,
    max: Number.isFinite(max) ? max : 1,
    totalRows,
  };
}

