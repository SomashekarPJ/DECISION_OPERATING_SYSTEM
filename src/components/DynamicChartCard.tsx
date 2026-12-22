import React, { useMemo, useRef, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeftRight, Download, Pin, PinOff, X } from 'lucide-react';
import {
  AggregationFn,
  ChartPref,
  ChartSpec,
  ColumnarDataset,
  CrossFilterState,
  SnapshotEvaluation,
  ThresholdRule,
} from '../types/engine.ts';
import type { ForecastOutput } from '../types/agent.ts';
import {
  buildBoxPlotData,
  buildCohortBarData,
  buildControlChartData,
  buildForecastChartData,
  buildFunnelData,
  buildHistogramData,
  buildParetoData,
  buildPivotHeatmapData,
  buildScatterSample,
  buildStackedOutcomeData,
  buildTargetBulletData,
  buildTimeSeriesData,
  buildVarianceBridgeData,
} from '../services/chartSynthesis.ts';
import { formatCompactNumber } from '../services/columnarEngine.ts';
import { CanvasScatterChart } from './CanvasScatterChart.tsx';
import { CanvasHeatmapChart } from './CanvasHeatmapChart.tsx';
import { CanvasBoxPlotChart } from './CanvasBoxPlotChart.tsx';
import { CanvasPivotHeatmap } from './CanvasPivotHeatmap.tsx';
import { exportChartAsCsv, exportChartAsPng, exportChartAsSvg } from '../services/chartExport.ts';

interface DynamicChartCardProps {
  spec: ChartSpec;
  dataset: ColumnarDataset;
  evaluation: SnapshotEvaluation;
  rules: ThresholdRule[];
  filters: CrossFilterState;
  forecastOverlay?: ForecastOutput | null;
  onUpdatePref: (chartId: string, patch: Partial<ChartPref>) => void;
  onCategoryFilter: (col: string, value: string) => void;
  onTimeFilter: (col: string, minMs: number, maxMs: number, label: string) => void;
  onNumericRangeFilter: (col: string, min: number, max: number, label: string) => void;
  onRowClick: (rowIndex: number) => void;
}

const AGG_OPTIONS: AggregationFn[] = ['avg', 'sum', 'median', 'p95', 'count'];
const STACK_PALETTE = ['#10B981', '#F43F5E', '#F59E0B', '#38BDF8', '#9AA6B8', '#34D399', '#FB923C', '#6E7B90'];

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: '#171C24',
  border: '1px solid #323C4C',
  borderRadius: '4px',
  fontSize: '11px',
  fontFamily: '"IBM Plex Mono", monospace',
  color: '#EEF2F7',
};

const AXIS_TICK = {
  fill: '#9AA6B8',
  fontSize: 10,
  fontFamily: '"IBM Plex Mono", monospace',
};

export const DynamicChartCard: React.FC<DynamicChartCardProps> = React.memo(({
  spec,
  dataset,
  evaluation,
  rules,
  filters,
  forecastOverlay,
  onUpdatePref,
  onCategoryFilter,
  onTimeFilter,
  onNumericRangeFilter,
  onRowClick,
}) => {
  const disableAnim = dataset.meta.rowCount > 500;
  const animDuration = disableAnim ? 0 : 120;
  const [stackedShareMode, setStackedShareMode] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  const matchingRule = useMemo(() => {
    const targetCol = spec.kind === 'histogram' ? spec.xCol : spec.yCol;
    return rules.find((r) => r.enabled && r.columnName === targetCol);
  }, [rules, spec.kind, spec.xCol, spec.yCol]);

  const activeForecastOverlay = useMemo(() => {
    if (!forecastOverlay || !spec.yCol) return null;
    if (forecastOverlay.metric !== spec.yCol) return null;
    return forecastOverlay;
  }, [forecastOverlay, spec.yCol]);

  const timeSeries = useMemo(() => {
    if (spec.kind !== 'timeseries' || !spec.xCol || !spec.yCol) return null;
    return buildTimeSeriesData(dataset, evaluation, spec.xCol, spec.yCol, spec.aggregation, matchingRule);
  }, [spec.kind, spec.xCol, spec.yCol, spec.aggregation, dataset, evaluation, matchingRule]);

  const timeSeriesWithOverlay = useMemo(() => {
    if (!timeSeries) return null;
    if (!activeForecastOverlay || activeForecastOverlay.points.length === 0) return null;
    const base: Array<Record<string, string | number | boolean | undefined>> = timeSeries.points.slice(-36).map((p, idx, arr) => ({
      label: p.label,
      minMs: p.minMs,
      maxMs: p.maxMs,
      value: p.value,
      baseline: p.baseline,
      forecast: idx === arr.length - 1 ? p.value : undefined,
      ciLower: idx === arr.length - 1 ? p.value : undefined,
      ciBand: idx === arr.length - 1 ? 0 : undefined,
      isAnomaly: p.isAnomaly,
    }));
    for (const fp of activeForecastOverlay.points) {
      base.push({
        label: fp.label,
        minMs: 0,
        maxMs: 0,
        value: undefined,
        baseline: undefined,
        forecast: fp.value,
        ciLower: fp.lower,
        ciBand: Math.max(0, Math.round((fp.upper - fp.lower) * 100) / 100),
        isAnomaly: false,
      });
    }
    return base;
  }, [timeSeries, activeForecastOverlay]);

  const forecastData = useMemo(() => {
    if (spec.kind !== 'forecast_band' || !spec.xCol || !spec.yCol) return null;
    return buildForecastChartData(dataset, evaluation, spec.xCol, spec.yCol, spec.aggregation, activeForecastOverlay);
  }, [spec.kind, spec.xCol, spec.yCol, spec.aggregation, dataset, evaluation, activeForecastOverlay]);

  const controlData = useMemo(() => {
    if (spec.kind !== 'control_chart' || !spec.xCol || !spec.yCol) return null;
    return buildControlChartData(dataset, evaluation, spec.xCol, spec.yCol, spec.aggregation);
  }, [spec.kind, spec.xCol, spec.yCol, spec.aggregation, dataset, evaluation]);

  const cohortBar = useMemo(() => {
    if (spec.kind !== 'cohort_bar' || !spec.xCol || !spec.yCol) return null;
    return buildCohortBarData(dataset, evaluation, spec.xCol, spec.yCol, spec.aggregation, 12);
  }, [spec.kind, spec.xCol, spec.yCol, spec.aggregation, dataset, evaluation]);

  const paretoData = useMemo(() => {
    if (spec.kind !== 'pareto' || !spec.xCol || !spec.yCol) return null;
    return buildParetoData(dataset, evaluation, spec.xCol, spec.yCol, spec.aggregation, 12);
  }, [spec.kind, spec.xCol, spec.yCol, spec.aggregation, dataset, evaluation]);

  const boxPlotData = useMemo(() => {
    if (spec.kind !== 'box_plot' || !spec.xCol || !spec.yCol) return null;
    return buildBoxPlotData(dataset, evaluation, spec.xCol, spec.yCol, 10);
  }, [spec.kind, spec.xCol, spec.yCol, dataset, evaluation]);

  const varianceData = useMemo(() => {
    if (spec.kind !== 'variance_bridge' || !spec.xCol || !spec.yCol || !spec.groupCol) return null;
    return buildVarianceBridgeData(dataset, evaluation, spec.xCol, spec.yCol, spec.groupCol, spec.aggregation, 10);
  }, [spec.kind, spec.xCol, spec.yCol, spec.groupCol, spec.aggregation, dataset, evaluation]);

  const targetBulletData = useMemo(() => {
    if (spec.kind !== 'target_bullet' || !spec.xCol || !spec.yCol) return null;
    return buildTargetBulletData(dataset, evaluation, spec.xCol, spec.yCol, spec.aggregation, matchingRule);
  }, [spec.kind, spec.xCol, spec.yCol, spec.aggregation, dataset, evaluation, matchingRule]);

  const funnelData = useMemo(() => {
    if (spec.kind !== 'funnel' || !spec.xCol) return null;
    return buildFunnelData(dataset, evaluation, spec.xCol);
  }, [spec.kind, spec.xCol, dataset, evaluation]);

  const pivotData = useMemo(() => {
    if (spec.kind !== 'pivot_heatmap' || !spec.xCol || !spec.groupCol || !spec.yCol) return null;
    return buildPivotHeatmapData(dataset, evaluation, spec.xCol, spec.groupCol, spec.yCol, spec.aggregation);
  }, [spec.kind, spec.xCol, spec.groupCol, spec.yCol, spec.aggregation, dataset, evaluation]);

  const histogram = useMemo(() => {
    if (spec.kind !== 'histogram' || !spec.xCol) return null;
    return buildHistogramData(dataset, evaluation, spec.xCol, 24);
  }, [spec.kind, spec.xCol, dataset, evaluation]);

  const histogramColStats = useMemo(() => {
    if (spec.kind !== 'histogram' || !spec.xCol) return null;
    return dataset.profile.columns.find((c) => c.name === spec.xCol)?.numericStats ?? null;
  }, [spec.kind, spec.xCol, dataset.profile.columns]);

  const stacked = useMemo(() => {
    if (spec.kind !== 'stacked_outcome' || !spec.xCol || !spec.groupCol) return null;
    return buildStackedOutcomeData(dataset, evaluation, spec.xCol, spec.groupCol);
  }, [spec.kind, spec.xCol, spec.groupCol, dataset, evaluation]);

  const stackedRowsDisplay = useMemo(() => {
    if (!stacked) return [];
    if (!stackedShareMode) return stacked.rows;
    return stacked.rows.map((row) => {
      const total = Math.max(1, Number(row._total) || 1);
      const next: Record<string, string | number> = { category: row.category, _total: total };
      for (const k of stacked.seriesKeys) {
        next[k] = Math.round(((Number(row[k]) || 0) / total) * 1000) / 10;
      }
      return next;
    });
  }, [stacked, stackedShareMode]);

  const scatter = useMemo(() => {
    if (spec.kind !== 'scatter' || !spec.xCol || !spec.yCol) return null;
    return buildScatterSample(dataset, evaluation, spec.xCol, spec.yCol, 1500);
  }, [spec.kind, spec.xCol, spec.yCol, dataset, evaluation]);

  const formulaText = useMemo(() => {
    if (spec.kind === 'timeseries') return `${spec.aggregation}(${spec.yCol}) / ${timeSeries?.bucketLabel || 'bucket'} · ${spec.xCol}`;
    if (spec.kind === 'forecast_band') return `${forecastData?.forecast?.method || 'Statistical forecast'} · h=${forecastData?.forecast?.horizon ?? 6}`;
    if (spec.kind === 'control_chart') return `${spec.aggregation}(${spec.yCol}) · UCL=${formatCompactNumber(controlData?.ucl ?? 0)} LCL=${formatCompactNumber(controlData?.lcl ?? 0)}`;
    if (spec.kind === 'cohort_bar') return `${spec.aggregation}(${spec.yCol}) by ${spec.xCol}`;
    if (spec.kind === 'pareto') return `pareto(${spec.aggregation}(${spec.yCol})) by ${spec.xCol}`;
    if (spec.kind === 'box_plot') return `IQR(${spec.yCol}) by ${spec.xCol}`;
    if (spec.kind === 'variance_bridge') return `Δ ${spec.aggregation}(${spec.yCol}) split @ ${varianceData?.midpointLabel || 'mid'}`;
    if (spec.kind === 'target_bullet') return `actual vs rule (${spec.yCol})`;
    if (spec.kind === 'funnel') return `count(${spec.xCol}) stage drop-off`;
    if (spec.kind === 'pivot_heatmap') return `${spec.aggregation}(${spec.yCol}): ${spec.xCol} × ${spec.groupCol}`;
    if (spec.kind === 'scatter') return `${spec.xCol} × ${spec.yCol} · r=${scatter?.r.toFixed(2) ?? '0'}`;
    if (spec.kind === 'histogram') return `hist(${spec.xCol}, 24 bins)`;
    if (spec.kind === 'stacked_outcome') return `${stackedShareMode ? '100% share' : 'count'}(${spec.groupCol}) by ${spec.xCol}`;
    return `corr(${dataset.profile.correlationMatrix.cols.length} numeric cols)`;
  }, [spec, timeSeries?.bucketLabel, forecastData?.forecast, controlData?.ucl, controlData?.lcl, varianceData?.midpointLabel, scatter?.r, stackedShareMode, dataset.profile.correlationMatrix.cols.length]);

  const canChangeAgg =
    spec.kind === 'timeseries' ||
    spec.kind === 'forecast_band' ||
    spec.kind === 'control_chart' ||
    spec.kind === 'cohort_bar' ||
    spec.kind === 'pareto' ||
    spec.kind === 'variance_bridge' ||
    spec.kind === 'target_bullet' ||
    spec.kind === 'pivot_heatmap';
  const canSwap = spec.kind === 'scatter';
  const exportRows = useMemo<Record<string, unknown>[]>(() => {
    if (spec.kind === 'timeseries' && timeSeries) return timeSeries.points as unknown as Record<string, unknown>[];
    if (spec.kind === 'forecast_band' && forecastData) return forecastData.points as unknown as Record<string, unknown>[];
    if (spec.kind === 'control_chart' && controlData) return controlData.points as unknown as Record<string, unknown>[];
    if (spec.kind === 'cohort_bar' && cohortBar) return cohortBar.points as unknown as Record<string, unknown>[];
    if (spec.kind === 'pareto' && paretoData) return paretoData.points as unknown as Record<string, unknown>[];
    if (spec.kind === 'box_plot' && boxPlotData) return boxPlotData.segments as unknown as Record<string, unknown>[];
    if (spec.kind === 'variance_bridge' && varianceData) return varianceData.points as unknown as Record<string, unknown>[];
    if (spec.kind === 'target_bullet' && targetBulletData) return targetBulletData.points as unknown as Record<string, unknown>[];
    if (spec.kind === 'funnel' && funnelData) return funnelData.stages as unknown as Record<string, unknown>[];
    if (spec.kind === 'pivot_heatmap' && pivotData) {
      const out: Record<string, unknown>[] = [];
      pivotData.rows.forEach((rLabel, ri) => {
        pivotData.cols.forEach((cLabel, ci) => {
          out.push({ row: rLabel, col: cLabel, value: pivotData.values[ri]?.[ci] ?? null });
        });
      });
      return out;
    }
    if (spec.kind === 'histogram' && histogram) return histogram.bins as unknown as Record<string, unknown>[];
    if (spec.kind === 'stacked_outcome' && stackedRowsDisplay.length > 0) return stackedRowsDisplay as unknown as Record<string, unknown>[];
    if (spec.kind === 'scatter' && scatter) return scatter.points as unknown as Record<string, unknown>[];
    if (spec.kind === 'correlation_heatmap') {
      const m = dataset.profile.correlationMatrix;
      const out: Record<string, unknown>[] = [];
      m.cols.forEach((r, ri) => {
        m.cols.forEach((c, ci) => out.push({ row: r, col: c, r: m.values[ri]?.[ci] ?? 0 }));
      });
      return out;
    }
    return [];
  }, [spec.kind, timeSeries, forecastData, controlData, cohortBar, paretoData, boxPlotData, varianceData, targetBulletData, funnelData, pivotData, histogram, stackedRowsDisplay, scatter, dataset.profile.correlationMatrix]);

  const exportMeta = useMemo(
    () => ({
      title: spec.title,
      subtitle: formulaText,
      columns: [spec.xCol, spec.yCol, spec.groupCol].filter((v): v is string => Boolean(v)),
    }),
    [spec.title, spec.xCol, spec.yCol, spec.groupCol, formulaText]
  );

  const activeCategoryFilter = spec.xCol ? filters.categories[spec.xCol] : undefined;

  return (
    <section
      aria-label={spec.title}
      className={`rounded-[6px] border bg-panel flex flex-col transition-colors duration-150 ease-out ${
        spec.pinned ? 'border-signal/60' : 'border-hairline hover:border-hairline-strong'
      }`}
    >
      {/* Card Header */}
      <header className="flex items-start justify-between gap-3 px-4 py-3 border-b border-hairline">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-display text-[14px] font-semibold text-ink-primary truncate">{spec.title}</h3>
            {spec.pinned && (
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-medium text-signal shrink-0">
                <Pin className="w-3 h-3" aria-hidden="true" />
                PINNED
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-ink-secondary">
            <span className="text-ink-primary/90">{formulaText}</span>
            <span aria-hidden="true" className="text-ink-muted">·</span>
            <span className="truncate">{spec.reason}</span>
          </div>
        </div>

        {/* Inline Chart Controls (>= 28x28 touch target) */}
        <div className="flex items-center gap-1.5 shrink-0">
          {canChangeAgg && (
            <label className="sr-only" htmlFor={`agg-${spec.id}`}>
              Aggregation for {spec.title}
            </label>
          )}
          {spec.kind === 'stacked_outcome' && (
            <button
              type="button"
              onClick={() => setStackedShareMode((v) => !v)}
              aria-pressed={stackedShareMode}
              title="Toggle 100% stacked share vs raw count"
              className={`h-7 rounded-[4px] border px-2 font-mono text-[11px] cursor-pointer transition-colors ${
                stackedShareMode
                  ? 'border-signal/60 bg-signal/15 text-signal'
                  : 'border-hairline bg-elevated text-ink-secondary hover:text-ink-primary hover:border-hairline-strong'
              }`}
            >
              {stackedShareMode ? '%' : 'Count'}
            </button>
          )}
          {canChangeAgg && (
            <select
              id={`agg-${spec.id}`}
              value={spec.aggregation}
              onChange={(e) => onUpdatePref(spec.id, { aggregation: e.target.value as AggregationFn })}
              className="h-7 rounded-[4px] bg-elevated border border-hairline px-2 font-mono text-[11px] text-ink-primary hover:border-hairline-strong cursor-pointer"
            >
              {AGG_OPTIONS.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          )}
          {canSwap && (
            <button
              type="button"
              title="Swap axes"
              aria-label={`Swap axes for ${spec.title}`}
              onClick={() => onUpdatePref(spec.id, { swapped: !spec.swapped, xCol: spec.yCol, yCol: spec.xCol })}
              className="h-7 w-7 rounded-[4px] flex items-center justify-center border border-hairline bg-elevated text-ink-secondary hover:text-ink-primary hover:border-hairline-strong cursor-pointer transition-colors"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            title="Download chart as 2x PNG"
            aria-label={`Download ${spec.title} as PNG`}
            onClick={() => void exportChartAsPng(bodyRef.current, exportMeta)}
            className="h-7 rounded-[4px] border border-hairline bg-elevated px-1.5 font-mono text-[10px] text-ink-secondary hover:text-ink-primary hover:border-hairline-strong inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" aria-hidden="true" />
            PNG
          </button>
          <button
            type="button"
            title="Download chart as SVG"
            aria-label={`Download ${spec.title} as SVG`}
            onClick={() => exportChartAsSvg(bodyRef.current, exportMeta)}
            className="h-7 rounded-[4px] border border-hairline bg-elevated px-1.5 font-mono text-[10px] text-ink-secondary hover:text-ink-primary hover:border-hairline-strong cursor-pointer transition-colors"
          >
            SVG
          </button>
          <button
            type="button"
            title="Download chart data as CSV"
            aria-label={`Download ${spec.title} as CSV`}
            onClick={() => exportChartAsCsv(exportRows, exportMeta)}
            className="h-7 rounded-[4px] border border-hairline bg-elevated px-1.5 font-mono text-[10px] text-ink-secondary hover:text-ink-primary hover:border-hairline-strong cursor-pointer transition-colors"
          >
            CSV
          </button>
          <button
            type="button"
            title={spec.pinned ? 'Unpin chart' : 'Pin chart to top'}
            aria-label={spec.pinned ? `Unpin ${spec.title}` : `Pin ${spec.title}`}
            onClick={() => onUpdatePref(spec.id, { pinned: !spec.pinned })}
            className={`h-7 w-7 rounded-[4px] flex items-center justify-center border cursor-pointer transition-colors ${
              spec.pinned
                ? 'border-signal/60 bg-signal/15 text-signal'
                : 'border-hairline bg-elevated text-ink-secondary hover:text-ink-primary hover:border-hairline-strong'
            }`}
          >
            {spec.pinned ? <PinOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Pin className="w-3.5 h-3.5" aria-hidden="true" />}
          </button>
          <button
            type="button"
            title="Remove chart"
            aria-label={`Remove ${spec.title}`}
            onClick={() => onUpdatePref(spec.id, { hidden: true })}
            className="h-7 w-7 rounded-[4px] flex items-center justify-center border border-hairline bg-elevated text-ink-secondary hover:text-critical hover:border-critical/50 cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Body */}
      <div ref={bodyRef} className="p-4 flex-1">
        {spec.kind === 'timeseries' && timeSeries && (
          timeSeries.points.length === 0 ? (
            <EmptyChart message="No matching time-series points for current filters." />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={(timeSeriesWithOverlay ?? timeSeries.points) as Array<Record<string, unknown>>}
                  margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                  onClick={(e) => {
                    const label = e?.activeLabel ? String(e.activeLabel) : '';
                    const hit = timeSeries.points.find((p) => p.label === label);
                    if (hit && spec.xCol) {
                      onTimeFilter(spec.xCol, hit.minMs, hit.maxMs, `${hit.label}`);
                    }
                  }}
                >
                  <CartesianGrid stroke="#232A35" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: '#232A35' }} tickLine={false} minTickGap={24} />
                  <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} width={46} tickFormatter={(v) => formatCompactNumber(Number(v))} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val: unknown, name: unknown) => [formatCompactNumber(Number(val)), String(name)]}
                  />
                  {timeSeries.thresholdLine !== undefined && (
                    <ReferenceLine
                      y={timeSeries.thresholdLine}
                      stroke="#F43F5E"
                      strokeDasharray="4 4"
                      label={{ value: 'Critical', position: 'insideTopRight', fill: '#F43F5E', fontSize: 10, fontFamily: '"IBM Plex Mono", monospace' }}
                    />
                  )}
                  {timeSeriesWithOverlay && (
                    <>
                      <Area type="monotone" dataKey="ciLower" stackId="ci" stroke="none" fill="transparent" legendType="none" isAnimationActive={false} />
                      <Area type="monotone" dataKey="ciBand" stackId="ci" name="95% CI" stroke="none" fill="rgba(56, 189, 248, 0.16)" isAnimationActive={false} />
                    </>
                  )}
                  <Line
                    type="monotone"
                    dataKey="baseline"
                    name="Rolling baseline"
                    stroke="#6E7B90"
                    strokeDasharray="3 3"
                    strokeWidth={1.25}
                    dot={false}
                    connectNulls={false}
                    isAnimationActive={!disableAnim}
                    animationDuration={animDuration}
                  />
                  <Line
                    type="monotone"
                    dataKey="value"
                    name={`${spec.aggregation}(${spec.yCol})`}
                    stroke="#38BDF8"
                    strokeWidth={1.85}
                    connectNulls={false}
                    isAnimationActive={!disableAnim}
                    animationDuration={animDuration}
                    dot={(props: { cx?: number; cy?: number; payload?: { isAnomaly?: boolean }; index?: number }) => {
                      if (!props.payload?.isAnomaly || props.cx == null || props.cy == null) return <g key={props.index} />;
                      return <circle key={props.index} cx={props.cx} cy={props.cy} r={3.5} fill="#F43F5E" stroke="#11151B" strokeWidth={1.25} />;
                    }}
                  />
                  {timeSeriesWithOverlay && (
                    <Line
                      type="monotone"
                      dataKey="forecast"
                      name="Agent forecast"
                      stroke="#10B981"
                      strokeDasharray="4 3"
                      strokeWidth={2}
                      dot={{ r: 2.5, fill: '#10B981' }}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )
        )}

        {spec.kind === 'forecast_band' && forecastData && (
          forecastData.points.length === 0 ? (
            <EmptyChart message="At least 6 time buckets are required for statistical forecasting." />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={forecastData.points} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid stroke="#232A35" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: '#232A35' }} tickLine={false} minTickGap={22} />
                  <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} width={46} tickFormatter={(v) => formatCompactNumber(Number(v))} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val: unknown, name: unknown) => [formatCompactNumber(Number(val)), String(name)]}
                  />
                  <Area type="monotone" dataKey="ciLower" stackId="fc-ci" stroke="none" fill="transparent" isAnimationActive={false} />
                  <Area type="monotone" dataKey="ciBand" stackId="fc-ci" name="95% CI width" stroke="none" fill="rgba(56, 189, 248, 0.16)" isAnimationActive={false} />
                  <Line type="monotone" dataKey="actual" name="Actual" stroke="#38BDF8" strokeWidth={1.85} dot={false} connectNulls={false} isAnimationActive={!disableAnim} animationDuration={animDuration} />
                  <Line type="monotone" dataKey="forecast" name="Forecast" stroke="#10B981" strokeWidth={2} strokeDasharray="4 3" dot={{ r: 2.5, fill: '#10B981' }} connectNulls={false} isAnimationActive={!disableAnim} animationDuration={animDuration} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )
        )}

        {spec.kind === 'control_chart' && controlData && (
          controlData.points.length === 0 ? (
            <EmptyChart message="No matching control-chart observations." />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={controlData.points}
                  margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                  onClick={(e) => {
                    const label = e?.activeLabel ? String(e.activeLabel) : '';
                    const hit = controlData.points.find((p) => p.label === label);
                    if (hit && spec.xCol) {
                      onTimeFilter(spec.xCol, hit.minMs, hit.maxMs, `${hit.label}`);
                    }
                  }}
                >
                  <CartesianGrid stroke="#232A35" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: '#232A35' }} tickLine={false} minTickGap={24} />
                  <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} width={46} tickFormatter={(v) => formatCompactNumber(Number(v))} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown, name: unknown) => [formatCompactNumber(Number(val)), String(name)]} />
                  <ReferenceLine y={controlData.ucl} stroke="#F43F5E" strokeDasharray="4 4" label={{ value: 'UCL +2σ', position: 'insideTopRight', fill: '#F43F5E', fontSize: 9, fontFamily: '"IBM Plex Mono", monospace' }} />
                  <ReferenceLine y={controlData.mean} stroke="#6E7B90" strokeDasharray="3 3" />
                  <ReferenceLine y={controlData.lcl} stroke="#F59E0B" strokeDasharray="4 4" label={{ value: 'LCL −2σ', position: 'insideBottomRight', fill: '#F59E0B', fontSize: 9, fontFamily: '"IBM Plex Mono", monospace' }} />
                  <Line
                    type="monotone"
                    dataKey="value"
                    name={`${spec.aggregation}(${spec.yCol})`}
                    stroke="#38BDF8"
                    strokeWidth={1.65}
                    isAnimationActive={!disableAnim}
                    animationDuration={animDuration}
                    dot={(props: { cx?: number; cy?: number; payload?: { isAnomaly?: boolean }; index?: number }) => {
                      if (!props.payload?.isAnomaly || props.cx == null || props.cy == null) return <g key={props.index} />;
                      return <circle key={props.index} cx={props.cx} cy={props.cy} r={4} fill="#F43F5E" stroke="#11151B" strokeWidth={1.25} />;
                    }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )
        )}

        {spec.kind === 'cohort_bar' && cohortBar && (
          cohortBar.points.length === 0 ? (
            <EmptyChart message="No matching cohort values for current filters." />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={cohortBar.points}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 6, bottom: 4 }}
                >
                  <CartesianGrid stroke="#232A35" strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tick={AXIS_TICK} axisLine={{ stroke: '#232A35' }} tickLine={false} tickFormatter={(v) => formatCompactNumber(Number(v))} />
                  <YAxis type="category" dataKey="category" width={108} tick={{ fill: '#EEF2F7', fontSize: 10, fontFamily: '"IBM Plex Mono", monospace' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val: unknown) => [formatCompactNumber(Number(val)), `${spec.aggregation}(${spec.yCol})`]}
                  />
                  <Bar
                    dataKey="value"
                    radius={[0, 2, 2, 0]}
                    className="cursor-pointer"
                    isAnimationActive={!disableAnim}
                    animationDuration={animDuration}
                    onClick={(entry) => {
                      const payload = (entry as { payload?: { category?: string; isOther?: boolean } })?.payload;
                      if (payload?.category && !payload.isOther && spec.xCol) {
                        onCategoryFilter(spec.xCol, payload.category);
                      }
                    }}
                  >
                    {cohortBar.points.map((pt) => {
                      const isSel = activeCategoryFilter === pt.category;
                      const critShare = pt.count > 0 ? pt.criticalCount / pt.count : 0;
                      const fill = pt.isOther ? '#6E7B90' : critShare >= 0.25 ? '#F43F5E' : critShare >= 0.08 ? '#F59E0B' : '#10B981';
                      return (
                        <Cell
                          key={pt.category}
                          fill={fill}
                          fillOpacity={!activeCategoryFilter || isSel ? 0.9 : 0.3}
                          stroke={isSel ? '#38BDF8' : 'none'}
                          strokeWidth={isSel ? 2 : 0}
                        />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )
        )}

        {spec.kind === 'histogram' && histogram && (
          histogram.bins.length === 0 ? (
            <EmptyChart message="No valid numeric observations in current filter." />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={histogram.bins} margin={{ top: 14, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid stroke="#232A35" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: '#232A35' }} tickLine={false} minTickGap={16} />
                  <YAxis allowDecimals={false} tick={AXIS_TICK} axisLine={false} tickLine={false} width={38} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  {histogramColStats && (() => {
                    const findBin = (v: number) => histogram.bins.find((b) => v >= b.min && v <= b.max);
                    const meanBin = findBin(histogramColStats.mean);
                    const medBin = findBin(histogramColStats.median);
                    const p95Bin = findBin(histogramColStats.p95);
                    return (
                      <>
                        {meanBin && (
                          <ReferenceLine
                            x={meanBin.label}
                            stroke="#38BDF8"
                            strokeDasharray="2 2"
                            strokeWidth={1.25}
                            label={{ value: 'μ', position: 'insideTop', fill: '#38BDF8', fontSize: 9, fontFamily: '"IBM Plex Mono", monospace' }}
                          />
                        )}
                        {medBin && (
                          <ReferenceLine
                            x={medBin.label}
                            stroke="#10B981"
                            strokeDasharray="2 2"
                            strokeWidth={1.25}
                            label={{ value: 'med', position: 'insideTop', fill: '#10B981', fontSize: 9, fontFamily: '"IBM Plex Mono", monospace' }}
                          />
                        )}
                        {p95Bin && (
                          <ReferenceLine
                            x={p95Bin.label}
                            stroke="#9AA6B8"
                            strokeDasharray="3 3"
                            strokeWidth={1.1}
                            label={{ value: 'p95', position: 'insideBottom', fill: '#9AA6B8', fontSize: 9, fontFamily: '"IBM Plex Mono", monospace' }}
                          />
                        )}
                      </>
                    );
                  })()}
                  {matchingRule && (() => {
                    const warnBin = histogram.bins.find((b) => matchingRule.warningThreshold >= b.min && matchingRule.warningThreshold <= b.max);
                    const critBin = histogram.bins.find((b) => matchingRule.criticalThreshold >= b.min && matchingRule.criticalThreshold <= b.max);
                    return (
                      <>
                        {warnBin && (
                          <ReferenceLine
                            x={warnBin.label}
                            stroke="#F59E0B"
                            strokeDasharray="3 3"
                            strokeWidth={1.5}
                            label={{ value: 'Warn', position: 'top', fill: '#F59E0B', fontSize: 9, fontFamily: '"IBM Plex Mono", monospace' }}
                          />
                        )}
                        {critBin && (
                          <ReferenceLine
                            x={critBin.label}
                            stroke="#F43F5E"
                            strokeDasharray="4 4"
                            strokeWidth={1.5}
                            label={{ value: 'Crit', position: 'top', fill: '#F43F5E', fontSize: 9, fontFamily: '"IBM Plex Mono", monospace' }}
                          />
                        )}
                      </>
                    );
                  })()}
                  <Bar
                    dataKey="pass"
                    stackId="h"
                    name="Pass"
                    fill="#10B981"
                    className="cursor-pointer"
                    isAnimationActive={!disableAnim}
                    animationDuration={animDuration}
                    onClick={(entry) => {
                      const b = (entry as { payload?: { min: number; max: number } })?.payload;
                      if (b && spec.xCol) {
                        onNumericRangeFilter(spec.xCol, b.min, b.max, `${formatCompactNumber(b.min)}–${formatCompactNumber(b.max)}`);
                      }
                    }}
                  />
                  <Bar dataKey="warning" stackId="h" name="Warning" fill="#F59E0B" isAnimationActive={!disableAnim} animationDuration={animDuration} />
                  <Bar dataKey="critical" stackId="h" name="Critical" fill="#F43F5E" isAnimationActive={!disableAnim} animationDuration={animDuration} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )
        )}

        {spec.kind === 'pareto' && paretoData && (
          paretoData.points.length === 0 ? (
            <EmptyChart message="No positive values available for Pareto concentration analysis." />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={paretoData.points} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid stroke="#232A35" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="category" tick={{ fill: '#EEF2F7', fontSize: 10, fontFamily: '"IBM Plex Mono", monospace' }} axisLine={{ stroke: '#232A35' }} tickLine={false} />
                  <YAxis yAxisId="left" tick={AXIS_TICK} axisLine={false} tickLine={false} width={44} tickFormatter={(v) => formatCompactNumber(Number(v))} />
                  <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={AXIS_TICK} axisLine={false} tickLine={false} width={36} tickFormatter={(v) => `${v}%`} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <ReferenceLine yAxisId="right" y={80} stroke="#F59E0B" strokeDasharray="3 3" />
                  <Bar
                    yAxisId="left"
                    dataKey="value"
                    name={`${spec.aggregation}(${spec.yCol})`}
                    fill="#38BDF8"
                    fillOpacity={0.85}
                    radius={[2, 2, 0, 0]}
                    className="cursor-pointer"
                    isAnimationActive={!disableAnim}
                    animationDuration={animDuration}
                    onClick={(entry) => {
                      const p = (entry as { payload?: { category?: string; isOther?: boolean } })?.payload;
                      if (p?.category && !p.isOther && spec.xCol) onCategoryFilter(spec.xCol, p.category);
                    }}
                  />
                  <Line yAxisId="right" type="monotone" dataKey="cumPct" name="Cumulative %" stroke="#F59E0B" strokeWidth={1.85} dot={{ r: 2.5, fill: '#F59E0B' }} isAnimationActive={!disableAnim} animationDuration={animDuration} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )
        )}

        {spec.kind === 'box_plot' && boxPlotData && (
          boxPlotData.segments.length === 0 ? (
            <EmptyChart message="No matching values for segment spread box plot." />
          ) : (
            <CanvasBoxPlotChart
              segments={boxPlotData.segments}
              onSegmentClick={(cat) => {
                if (spec.xCol) onCategoryFilter(spec.xCol, cat);
              }}
            />
          )
        )}

        {spec.kind === 'variance_bridge' && varianceData && (
          varianceData.points.length === 0 ? (
            <EmptyChart message="Insufficient dated segments on both sides of the midpoint." />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={varianceData.points} layout="vertical" margin={{ top: 4, right: 16, left: 6, bottom: 4 }}>
                  <CartesianGrid stroke="#232A35" strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tick={AXIS_TICK} axisLine={{ stroke: '#232A35' }} tickLine={false} tickFormatter={(v) => formatCompactNumber(Number(v))} />
                  <YAxis type="category" dataKey="category" width={104} tick={{ fill: '#EEF2F7', fontSize: 10, fontFamily: '"IBM Plex Mono", monospace' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => [formatCompactNumber(Number(val)), 'Period Δ']} />
                  <ReferenceLine x={0} stroke="#6E7B90" />
                  <Bar
                    dataKey="delta"
                    name="Second half − First half"
                    radius={[0, 2, 2, 0]}
                    className="cursor-pointer"
                    isAnimationActive={!disableAnim}
                    animationDuration={animDuration}
                    onClick={(entry) => {
                      const p = (entry as { payload?: { category?: string } })?.payload;
                      if (p?.category && spec.xCol) onCategoryFilter(spec.xCol, p.category);
                    }}
                  >
                    {varianceData.points.map((pt) => (
                      <Cell key={pt.category} fill={pt.delta >= 0 ? '#F43F5E' : '#10B981'} fillOpacity={0.85} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )
        )}

        {spec.kind === 'target_bullet' && targetBulletData && (
          targetBulletData.points.length === 0 ? (
            <EmptyChart message="No matching cohort values for target comparison." />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={targetBulletData.points} layout="vertical" margin={{ top: 4, right: 16, left: 6, bottom: 4 }}>
                  <CartesianGrid stroke="#232A35" strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tick={AXIS_TICK} axisLine={{ stroke: '#232A35' }} tickLine={false} tickFormatter={(v) => formatCompactNumber(Number(v))} />
                  <YAxis type="category" dataKey="category" width={104} tick={{ fill: '#EEF2F7', fontSize: 10, fontFamily: '"IBM Plex Mono", monospace' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  {targetBulletData.warn !== undefined && (
                    <ReferenceLine x={targetBulletData.warn} stroke="#F59E0B" strokeDasharray="3 3" label={{ value: 'Warn', position: 'top', fill: '#F59E0B', fontSize: 9, fontFamily: '"IBM Plex Mono", monospace' }} />
                  )}
                  {targetBulletData.crit !== undefined && (
                    <ReferenceLine x={targetBulletData.crit} stroke="#F43F5E" strokeDasharray="4 4" label={{ value: 'Crit', position: 'top', fill: '#F43F5E', fontSize: 9, fontFamily: '"IBM Plex Mono", monospace' }} />
                  )}
                  <Bar
                    dataKey="actual"
                    name={`${spec.aggregation}(${spec.yCol})`}
                    radius={[0, 2, 2, 0]}
                    className="cursor-pointer"
                    isAnimationActive={!disableAnim}
                    animationDuration={animDuration}
                    onClick={(entry) => {
                      const p = (entry as { payload?: { category?: string } })?.payload;
                      if (p?.category && spec.xCol) onCategoryFilter(spec.xCol, p.category);
                    }}
                  >
                    {targetBulletData.points.map((pt) => (
                      <Cell
                        key={pt.category}
                        fill={pt.status === 'critical' ? '#F43F5E' : pt.status === 'warning' ? '#F59E0B' : '#10B981'}
                        fillOpacity={0.88}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )
        )}

        {spec.kind === 'funnel' && funnelData && (
          funnelData.stages.length === 0 ? (
            <EmptyChart message="No matching stages for funnel view." />
          ) : (
            <div className="h-60 w-full flex flex-col justify-center gap-2">
              {funnelData.stages.map((st, idx) => (
                <button
                  key={st.stage}
                  type="button"
                  onClick={() => spec.xCol && onCategoryFilter(spec.xCol, st.stage)}
                  className="w-full text-left flex items-center gap-3 group cursor-pointer"
                >
                  <span className="w-24 font-mono text-[11px] text-ink-primary truncate group-hover:text-signal">
                    {st.stage}
                  </span>
                  <div className="flex-1 h-5 rounded-[3px] bg-elevated overflow-hidden border border-hairline">
                    <div
                      className="h-full bg-signal/70 group-hover:bg-signal transition-colors"
                      style={{ width: `${Math.max(4, st.pctOfTop)}%` }}
                    />
                  </div>
                  <span className="w-24 font-mono text-[11px] text-ink-secondary text-right tabular-nums shrink-0">
                    {st.count.toLocaleString()} ({idx === 0 ? '100%' : `${st.pctOfTop}%`})
                  </span>
                </button>
              ))}
            </div>
          )
        )}

        {spec.kind === 'pivot_heatmap' && pivotData && (
          pivotData.rows.length === 0 || pivotData.cols.length === 0 ? (
            <EmptyChart message="No matching category pairs for contingency heatmap." />
          ) : (
            <CanvasPivotHeatmap
              data={pivotData}
              onCellClick={(rVal) => {
                if (spec.xCol) onCategoryFilter(spec.xCol, rVal);
              }}
            />
          )
        )}

        {spec.kind === 'stacked_outcome' && stacked && (
          stacked.rows.length === 0 ? (
            <EmptyChart message="No matching category × outcome rows." />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stackedRowsDisplay} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid stroke="#232A35" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="category" tick={{ fill: '#EEF2F7', fontSize: 10, fontFamily: '"IBM Plex Mono", monospace' }} axisLine={{ stroke: '#232A35' }} tickLine={false} />
                  <YAxis
                    allowDecimals={false}
                    domain={stackedShareMode ? [0, 100] : ['auto', 'auto']}
                    tickFormatter={stackedShareMode ? (v) => `${v}%` : undefined}
                    tick={AXIS_TICK}
                    axisLine={false}
                    tickLine={false}
                    width={40}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val: unknown, name: unknown) => [
                      stackedShareMode ? `${val}%` : Number(val).toLocaleString(),
                      String(name),
                    ]}
                  />
                  {stacked.seriesKeys.map((key, idx) => {
                    const lower = key.toLowerCase();
                    const fill =
                      lower === 'true' || lower === 'dropout' || lower === 'fail' || lower === 'critical'
                        ? '#F43F5E'
                        : lower === 'false' || lower === 'responder' || lower === 'pass'
                          ? '#10B981'
                          : lower === 'stable' || lower === 'warning'
                            ? '#F59E0B'
                            : STACK_PALETTE[idx % STACK_PALETTE.length];
                    return (
                      <Bar
                        key={key}
                        dataKey={key}
                        stackId="s"
                        name={key}
                        fill={fill}
                        className="cursor-pointer"
                        isAnimationActive={!disableAnim}
                        animationDuration={animDuration}
                        onClick={(entry) => {
                          const p = (entry as { payload?: { category?: string } })?.payload;
                          if (p?.category && spec.xCol) {
                            onCategoryFilter(spec.xCol, p.category);
                          }
                        }}
                      />
                    );
                  })}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )
        )}

        {spec.kind === 'scatter' && scatter && spec.xCol && spec.yCol && (
          scatter.points.length === 0 ? (
            <EmptyChart message="No paired numeric values in current filter." />
          ) : (
            <CanvasScatterChart
              points={scatter.points}
              xLabel={spec.xCol}
              yLabel={spec.yCol}
              xMin={scatter.xMin}
              xMax={scatter.xMax}
              yMin={scatter.yMin}
              yMax={scatter.yMax}
              onPointClick={onRowClick}
            />
          )
        )}

        {spec.kind === 'correlation_heatmap' && (
          <CanvasHeatmapChart
            matrix={dataset.profile.correlationMatrix}
            onCellClick={(colA, colB) => {
              const scatterSpec = dataset.profile.correlations.length > 0 ? `scatter-${dataset.profile.correlations[0].colA}-${dataset.profile.correlations[0].colB}` : null;
              if (scatterSpec) {
                onUpdatePref(scatterSpec, { xCol: colA, yCol: colB, swapped: false });
              }
            }}
          />
        )}
      </div>

      {/* Footer */}
      <footer className="px-4 py-2 border-t border-hairline flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-ink-secondary tabular-nums">
        <span>
          {spec.kind === 'timeseries' && timeSeries && `${timeSeries.totalRows.toLocaleString()} rows → ${timeSeries.points.length} pts (LTTB)${timeSeriesWithOverlay ? ' · Forecast overlay active' : ''}`}
          {spec.kind === 'forecast_band' && forecastData && (forecastData.forecast ? `RMSE ${forecastData.forecast.rmse}${forecastData.forecast.mape !== null ? ` · MAPE ${forecastData.forecast.mape}%` : ''} · R² ${forecastData.forecast.rSquared}` : `${forecastData.totalRows.toLocaleString()} rows`)}
          {spec.kind === 'control_chart' && controlData && `${controlData.totalRows.toLocaleString()} rows · ${controlData.anomalyCount} outside ±2σ`}
          {spec.kind === 'cohort_bar' && cohortBar && `${cohortBar.totalRows.toLocaleString()} rows${cohortBar.truncated ? ' · Top 12 + Other' : ''}`}
          {spec.kind === 'pareto' && paretoData && `${paretoData.totalRows.toLocaleString()} rows · ${paretoData.top80Count} segment${paretoData.top80Count === 1 ? '' : 's'} drive ≥80%`}
          {spec.kind === 'box_plot' && boxPlotData && `${boxPlotData.totalRows.toLocaleString()} rows · IQR & Tukey outliers · Canvas`}
          {spec.kind === 'variance_bridge' && varianceData && `${varianceData.totalRows.toLocaleString()} rows · Split @ ${varianceData.midpointLabel}`}
          {spec.kind === 'target_bullet' && targetBulletData && `${targetBulletData.totalRows.toLocaleString()} rows · Warn ${formatCompactNumber(targetBulletData.warn ?? 0)} / Crit ${formatCompactNumber(targetBulletData.crit ?? 0)}`}
          {spec.kind === 'funnel' && funnelData && `${funnelData.totalRows.toLocaleString()} rows · ${funnelData.stages.length} stages`}
          {spec.kind === 'pivot_heatmap' && pivotData && `${pivotData.rows.length}×${pivotData.cols.length} cells · ${pivotData.totalRows.toLocaleString()} rows · Canvas`}
          {spec.kind === 'histogram' && histogram && `${histogram.totalRows.toLocaleString()} rows${histogramColStats ? ` · μ ${formatCompactNumber(histogramColStats.mean)} · med ${formatCompactNumber(histogramColStats.median)} · p95 ${formatCompactNumber(histogramColStats.p95)}` : ''}`}
          {spec.kind === 'stacked_outcome' && stacked && `${stacked.totalRows.toLocaleString()} rows · ${stackedShareMode ? '100% normalized' : 'Raw counts'}`}
          {spec.kind === 'scatter' && scatter && `${scatter.sampled ? `Showing ${scatter.points.length.toLocaleString()} sampled of ` : ''}${scatter.totalValid.toLocaleString()} rows · Canvas`}
          {spec.kind === 'correlation_heatmap' && `${dataset.profile.correlationMatrix.cols.length}×${dataset.profile.correlationMatrix.cols.length} matrix · Click cell to plot`}
        </span>
        <span className="text-ink-secondary">
          {spec.kind === 'scatter' ? 'Click point to inspect' : spec.kind === 'correlation_heatmap' ? 'Emerald +r / Rose −r' : spec.kind === 'forecast_band' ? '95% CI expands w/ horizon' : 'Click to cross-filter'}
        </span>
      </footer>
    </section>
  );
});

DynamicChartCard.displayName = 'DynamicChartCard';

const EmptyChart: React.FC<{ message: string }> = ({ message }) => (
  <div className="h-60 w-full rounded-[4px] flex items-center justify-center border border-dashed border-hairline-strong text-xs text-ink-secondary">
    {message}
  </div>
);
