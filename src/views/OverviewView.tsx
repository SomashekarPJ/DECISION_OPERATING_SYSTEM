import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useDecisionOs } from '../services/decisionOsStore.tsx';
import { DynamicChartCard } from '../components/DynamicChartCard.tsx';
import { DecisionChartsSuite } from '../components/DecisionChartsSuite.tsx';
import { getEffectiveRole } from '../services/columnarEngine.ts';

interface OverviewViewProps {
  onNavigate: (tab: 'overview' | 'workbench' | 'audit' | 'schema') => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({ onNavigate }) => {
  const {
    activeDataset,
    activeDatasetConfig,
    effectiveRules,
    synthesizedCharts,
    hiddenChartsCount,
    evaluation,
    filters,
    hasActiveFilters,
    toggleCategoryFilter,
    setTimeRangeFilter,
    setNumericRangeFilter,
    setStatusFilter,
    clearAllFilters,
    updateChartPref,
    restoreHiddenCharts,
    openRowDrawer,
    loadingDataset,
    forecastOverlay,
    clearForecastOverlay,
    scoreResult,
    predictionReport,
    confidenceBreakdown,
    calculationVersion,
    approvedContract,
  } = useDecisionOs();

  if (loadingDataset || !activeDataset || !evaluation) {
    return (
      <div className="p-4 md:p-6 space-y-4" aria-busy="true" aria-label="Loading overview">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 rounded-[6px] border border-hairline bg-panel divide-y md:divide-y-0 md:divide-x divide-hairline overflow-hidden">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="p-4 space-y-2">
              <div className="h-3 w-16 rounded-[4px] bg-elevated" />
              <div className="h-6 w-20 rounded-[4px] bg-elevated" />
              <div className="h-3 w-14 rounded-[4px] bg-elevated/70" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-80 rounded-[6px] border border-hairline bg-panel p-4">
              <div className="h-4 w-40 rounded-[4px] bg-elevated mb-3" />
              <div className="h-60 w-full rounded-[4px] bg-elevated/50" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const { summary } = evaluation;
  const activeCols = activeDataset.profile.columns.filter(
    (c) => getEffectiveRole(c, activeDatasetConfig.roleOverrides, activeDatasetConfig.droppedColumns) !== 'ignored'
  );
  const hasDateCol = activeCols.some((c) => c.detectedType === 'datetime');

  return (
    <div className="p-4 md:p-6 space-y-4">
      <h1 className="sr-only">Executive Overview</h1>

      {/* Compact Live KPI Strip */}
      <section
        aria-label="Key metrics"
        className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 rounded-[6px] border border-hairline bg-panel divide-y md:divide-y-0 md:divide-x divide-hairline overflow-hidden"
      >
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`p-4 text-left hover:bg-elevated/80 cursor-pointer transition-colors ${
            filters.statusFilter === 'all' ? 'bg-elevated/50' : ''
          }`}
        >
          <div className="text-[11px] font-mono uppercase tracking-wider text-ink-secondary">Matched</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-ink-primary tabular-nums">
            {summary.filteredRows.toLocaleString()}
          </div>
          <div className="mt-1 font-mono text-[11px] text-ink-secondary tabular-nums">
            of {summary.totalRows.toLocaleString()} rows
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(filters.statusFilter === 'pass' ? 'all' : 'pass')}
          className={`p-4 text-left hover:bg-elevated/80 cursor-pointer transition-colors ${
            filters.statusFilter === 'pass' ? 'bg-pass/10' : ''
          }`}
        >
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-ink-secondary">
            <CheckCircle2 className="w-3.5 h-3.5 text-pass" aria-hidden="true" />
            Pass Rate
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-pass tabular-nums">
            {summary.passRatePct.toFixed(1)}%
          </div>
          <div className="mt-1 font-mono text-[11px] text-ink-secondary tabular-nums">
            {summary.passCount.toLocaleString()} passing
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(filters.statusFilter === 'warning' ? 'all' : 'warning')}
          className={`p-4 text-left hover:bg-elevated/80 cursor-pointer transition-colors ${
            filters.statusFilter === 'warning' ? 'bg-warning/10' : ''
          }`}
        >
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-ink-secondary">
            <AlertTriangle className="w-3.5 h-3.5 text-warning" aria-hidden="true" />
            Warning
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-warning tabular-nums">
            {summary.warningCount.toLocaleString()}
          </div>
          <div className="mt-1 font-mono text-[11px] text-ink-secondary tabular-nums">
            {summary.reviewCount > 0 ? `+ ${summary.reviewCount} review` : 'warn band'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(filters.statusFilter === 'critical' ? 'all' : 'critical')}
          className={`p-4 text-left hover:bg-elevated/80 cursor-pointer transition-colors ${
            filters.statusFilter === 'critical' ? 'bg-critical/10' : ''
          }`}
        >
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-ink-secondary">
            <AlertOctagon className="w-3.5 h-3.5 text-critical" aria-hidden="true" />
            Critical
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-critical tabular-nums">
            {summary.criticalCount.toLocaleString()}
          </div>
          <div className="mt-1 font-mono text-[11px] text-ink-secondary tabular-nums">
            {summary.escalatedCount > 0 ? `+ ${summary.escalatedCount} escalated` : 'breached rule'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(filters.statusFilter === 'overridden' ? 'all' : 'overridden')}
          className={`p-4 text-left hover:bg-elevated/80 cursor-pointer transition-colors ${
            filters.statusFilter === 'overridden' ? 'bg-signal/10' : ''
          }`}
        >
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-ink-secondary">
            <SlidersHorizontal className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
            Overrides
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-signal tabular-nums">
            {Object.keys(activeDatasetConfig.overrides).length}
          </div>
          <div className="mt-1 font-mono text-[11px] text-ink-secondary tabular-nums">
            {summary.flaggedCount.toLocaleString()} flagged
          </div>
        </button>

        <div className="p-4 text-left">
          <div className="text-[11px] font-mono uppercase tracking-wider text-ink-secondary">Mean Risk</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-ink-primary tabular-nums">
            {summary.avgRisk.toFixed(1)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-ink-secondary tabular-nums">
            {effectiveRules.filter((r) => r.enabled).length} rules · {evaluation.evalTimeMs}ms
          </div>
        </div>
      </section>

      {/* Active Cross-Filter & Synthesis Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-hairline bg-panel px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="font-mono text-[11px] text-ink-secondary">
            {synthesizedCharts.length} valid view{synthesizedCharts.length === 1 ? '' : 's'}
            {!hasDateCol && ' · no datetime column (time-series omitted)'}
          </span>

          {Object.entries(filters.categories).map(([col, val]) => (
            <button
              type="button"
              key={col}
              onClick={() => toggleCategoryFilter(col, val)}
              className="h-6 rounded-[4px] inline-flex items-center gap-1.5 border border-signal/50 bg-signal/12 px-2 font-mono text-[11px] text-signal hover:bg-signal/20 cursor-pointer transition-colors"
            >
              {col}={val} <X className="w-3 h-3" aria-hidden="true" />
            </button>
          ))}

          {filters.timeRange && (
            <button
              type="button"
              onClick={() =>
                setTimeRangeFilter(
                  filters.timeRange!.col,
                  filters.timeRange!.minMs,
                  filters.timeRange!.maxMs,
                  filters.timeRange!.label
                )
              }
              className="h-6 rounded-[4px] inline-flex items-center gap-1.5 border border-signal/50 bg-signal/12 px-2 font-mono text-[11px] text-signal hover:bg-signal/20 cursor-pointer transition-colors"
            >
              {filters.timeRange.col}: {filters.timeRange.label} <X className="w-3 h-3" aria-hidden="true" />
            </button>
          )}

          {filters.numericRange && (
            <button
              type="button"
              onClick={() =>
                setNumericRangeFilter(
                  filters.numericRange!.col,
                  filters.numericRange!.min,
                  filters.numericRange!.max,
                  filters.numericRange!.label
                )
              }
              className="h-6 rounded-[4px] inline-flex items-center gap-1.5 border border-signal/50 bg-signal/12 px-2 font-mono text-[11px] text-signal hover:bg-signal/20 cursor-pointer transition-colors"
            >
              {filters.numericRange.col}: {filters.numericRange.label} <X className="w-3 h-3" aria-hidden="true" />
            </button>
          )}

          {filters.statusFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className="h-6 rounded-[4px] inline-flex items-center gap-1.5 border border-signal/50 bg-signal/12 px-2 font-mono text-[11px] text-signal hover:bg-signal/20 cursor-pointer transition-colors"
            >
              status={filters.statusFilter} <X className="w-3 h-3" aria-hidden="true" />
            </button>
          )}

          {forecastOverlay && (
            <button
              type="button"
              onClick={clearForecastOverlay}
              className="h-6 rounded-[4px] inline-flex items-center gap-1.5 border border-pass/50 bg-pass/12 px-2 font-mono text-[11px] text-pass hover:bg-pass/20 cursor-pointer transition-colors"
            >
              forecast={forecastOverlay.metric} (+{forecastOverlay.horizon}) <X className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hiddenChartsCount > 0 && (
            <button
              type="button"
              onClick={restoreHiddenCharts}
              className="h-7 rounded-[4px] inline-flex items-center gap-1.5 px-2.5 border border-hairline bg-elevated font-mono text-[11px] text-ink-primary hover:border-hairline-strong cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Restore {hiddenChartsCount}
            </button>
          )}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="h-7 rounded-[4px] inline-flex items-center gap-1.5 px-2.5 border border-critical/45 bg-critical/12 font-mono text-[11px] text-critical hover:bg-critical/20 cursor-pointer transition-colors"
            >
              <X className="w-3 h-3" aria-hidden="true" />
              Clear Filters
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('audit')}
            className="h-7 rounded-[4px] inline-flex items-center gap-1.5 px-2.5 border border-hairline bg-elevated font-mono text-[11px] text-ink-primary hover:border-signal/60 cursor-pointer transition-colors"
          >
            Inspect {summary.flaggedCount.toLocaleString()} flagged
            <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Ingestion Warnings */}
      {activeDataset.profile.parseWarnings.length > 0 && (
        <div role="alert" className="rounded-[6px] border border-warning/40 bg-warning/10 px-4 py-2.5 flex items-start gap-2 text-xs text-ink-primary">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-warning" aria-hidden="true" />
          <div className="font-mono text-[11px]">
            {activeDataset.profile.parseWarnings.length} ingestion warning(s): {activeDataset.profile.parseWarnings[0]}
          </div>
        </div>
      )}

      {/* Chart Grid / Zero-match & Empty States */}
      {summary.filteredRows === 0 ? (
        <div className="rounded-[6px] border border-dashed border-hairline-strong bg-panel p-12 text-center space-y-3">
          <h2 className="font-display text-base font-semibold text-ink-primary">
            No rows match the active cross-filters
          </h2>
          <p className="text-xs text-ink-secondary max-w-md mx-auto">
            Reset active cohort, time, numeric range, or status filters to restore all synthesized views.
          </p>
          <button
            type="button"
            onClick={clearAllFilters}
            className="h-9 rounded-[4px] px-4 border border-signal/55 bg-signal/15 font-mono text-xs font-medium text-signal hover:bg-signal/25 cursor-pointer transition-colors"
          >
            Clear All Filters
          </button>
        </div>
      ) : synthesizedCharts.length === 0 ? (
        <div className="rounded-[6px] border border-dashed border-hairline-strong bg-panel p-12 text-center space-y-3">
          <h2 className="font-display text-base font-semibold text-ink-primary">
            No valid charts for active column roles
          </h2>
          <p className="text-xs text-ink-secondary max-w-md mx-auto">
            Restore hidden charts or adjust semantic role mappings in Schema &amp; Data.
          </p>
          <div className="flex items-center justify-center gap-2">
            {hiddenChartsCount > 0 && (
              <button
                type="button"
                onClick={restoreHiddenCharts}
                className="h-9 rounded-[4px] px-3.5 border border-hairline bg-elevated font-mono text-xs text-ink-primary hover:border-hairline-strong cursor-pointer"
              >
                Restore Hidden Charts
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('schema')}
              className="h-9 rounded-[4px] px-3.5 border border-signal/55 bg-signal/15 font-mono text-xs font-medium text-signal hover:bg-signal/25 cursor-pointer"
            >
              Open Schema Profiler
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Compact Decision Confidence & Predictive Accuracy Readout Strip */}
          {scoreResult?.winner && confidenceBreakdown && (
            <section
              aria-label="Decision confidence and accuracy summary"
              className="rounded-[6px] border border-hairline bg-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] tabular-nums"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className={`uppercase px-1.5 py-0.5 rounded-[4px] border text-[10px] ${
                  approvedContract
                    ? 'border-pass/50 bg-pass/12 text-pass'
                    : 'border-signal/50 bg-signal/12 text-signal'
                }`}>
                  {confidenceBreakdown.stateBadge}
                </span>
                <span className="text-ink-primary">
                  Winner: <strong className="text-pass">{scoreResult.winner.alternative}</strong> ({scoreResult.winner.activeScore})
                </span>
                <span className="text-ink-secondary">· {calculationVersion} · {scoreResult.method.toUpperCase()}</span>
                <span className="text-ink-secondary">· Confidence <strong className="text-ink-primary">{confidenceBreakdown.overallPct}%</strong></span>
                <span className="text-ink-secondary">· Stability <strong className="text-ink-primary">{scoreResult.monteCarlo.winnerStabilityPct}%</strong></span>
                <span className="text-ink-secondary">
                  · Accuracy <strong className="text-ink-primary">{predictionReport?.modelAccuracyPct != null ? `${predictionReport.modelAccuracyPct}%` : 'N/A'}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('workbench')}
                className="h-7 rounded-[4px] inline-flex items-center gap-1 px-2.5 border border-hairline bg-elevated text-[11px] text-ink-primary hover:border-signal/60 cursor-pointer"
              >
                Pipeline &amp; Seal
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </button>
            </section>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {synthesizedCharts.map((spec) => (
              <DynamicChartCard
                key={spec.id}
                spec={spec}
                dataset={activeDataset}
                evaluation={evaluation}
                rules={effectiveRules}
                filters={filters}
                forecastOverlay={forecastOverlay}
                onUpdatePref={updateChartPref}
                onCategoryFilter={toggleCategoryFilter}
                onTimeFilter={setTimeRangeFilter}
                onNumericRangeFilter={setNumericRangeFilter}
                onRowClick={openRowDrawer}
              />
            ))}
          </div>

          <DecisionChartsSuite />
        </div>
      )}
    </div>
  );
};
