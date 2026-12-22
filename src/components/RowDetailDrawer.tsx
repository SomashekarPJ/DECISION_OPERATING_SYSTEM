import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Eye,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useDecisionOs } from '../services/decisionOsStore.tsx';
import {
  formatCompactNumber,
  getCellDisplayValue,
  getEvaluatedRowDetail,
} from '../services/columnarEngine.ts';
import { WorkflowStatus } from '../types/engine.ts';
import { StatusBadge } from './StatusBadge.tsx';

export const RowDetailDrawer: React.FC = () => {
  const {
    activeDataset,
    activeDatasetConfig,
    effectiveRules,
    evaluation,
    selectedRowIndex,
    closeRowDrawer,
    applyRowOverride,
    clearRowOverride,
  } = useDecisionOs();

  const [targetStatus, setTargetStatus] = useState<WorkflowStatus>('review');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const detail = useMemo(() => {
    if (!activeDataset || !evaluation || selectedRowIndex === null) return null;
    if (selectedRowIndex < 0 || selectedRowIndex >= activeDataset.meta.rowCount) return null;
    return getEvaluatedRowDetail(
      activeDataset,
      selectedRowIndex,
      effectiveRules,
      evaluation,
      activeDatasetConfig.overrides,
      activeDatasetConfig.roleOverrides,
      activeDatasetConfig.droppedColumns
    );
  }, [activeDataset, evaluation, selectedRowIndex, effectiveRules, activeDatasetConfig]);

  useEffect(() => {
    if (detail) {
      setTargetStatus(detail.effectiveStatus === 'pass' ? 'review' : detail.effectiveStatus);
      setReason(detail.override?.reason || '');
      setError(null);
    }
  }, [detail?.rowIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!activeDataset || !detail) return null;

  const handleApply = (status: WorkflowStatus) => {
    const res = applyRowOverride(detail.rowIndex, detail.entityId, status, detail.effectiveStatus, reason);
    if (!res.ok) {
      setError(res.error || 'Could not update status.');
      return;
    }
    setError(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={`Record detail for ${detail.entityId}`}>
      <div className="absolute inset-0 bg-canvas/75" onClick={closeRowDrawer} />
      <aside className="relative z-10 w-full max-w-lg h-full bg-panel border-l border-hairline flex flex-col">
        {/* Header */}
        <header className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-mono text-[11px] text-ink-secondary">
              Row #{detail.rowIndex + 1} · {activeDataset.meta.name}
            </div>
            <h2 className="font-display text-lg font-semibold text-ink-primary truncate">{detail.entityId}</h2>
          </div>
          <button
            type="button"
            onClick={closeRowDrawer}
            aria-label="Close detail drawer"
            className="h-8 w-8 rounded-[4px] flex items-center justify-center border border-hairline bg-elevated text-ink-secondary hover:text-ink-primary hover:border-hairline-strong cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Status Summary */}
          <div className="grid grid-cols-3 rounded-[6px] border border-hairline bg-elevated divide-x divide-hairline overflow-hidden">
            <div className="p-3.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-ink-secondary">Effective</div>
              <div className="mt-1.5">
                <StatusBadge status={detail.effectiveStatus} />
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-ink-secondary">Computed</div>
              <div className="mt-1.5">
                <StatusBadge status={detail.computedStatus} />
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-ink-secondary">Risk Score</div>
              <div className="mt-1.5 font-mono text-sm font-semibold text-ink-primary tabular-nums">
                {detail.riskScore.toFixed(1)} <span className="text-ink-muted font-normal">/ 100</span>
              </div>
            </div>
          </div>

          {/* Triggered Rules */}
          <section className="rounded-[6px] border border-hairline bg-canvas/40 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-hairline bg-elevated/60 text-[11px] font-mono uppercase tracking-wider text-ink-secondary">
              Triggered Rules ({detail.triggeredRules.length})
            </div>
            {detail.triggeredRules.length === 0 ? (
              <div className="p-4 text-xs text-pass inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>All enabled threshold rules passed for this row.</span>
              </div>
            ) : (
              <div className="divide-y divide-hairline">
                {detail.triggeredRules.map((tr) => (
                  <div key={tr.ruleId} className="px-4 py-3 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-mono font-medium text-ink-primary">{tr.columnName}</span>
                      <span className="text-ink-secondary ml-2 font-mono tabular-nums">
                        {formatCompactNumber(tr.actualValue)} {tr.operator} {formatCompactNumber(tr.threshold)}
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 font-mono uppercase text-[10px] font-medium shrink-0 ${
                        tr.severity === 'critical' ? 'text-critical' : 'text-warning'
                      }`}
                    >
                      {tr.severity === 'critical' ? (
                        <AlertOctagon className="w-3 h-3" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                      )}
                      {tr.severity}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Status Transition & Override Form */}
          <section className="rounded-[6px] border border-hairline bg-elevated/50 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-ink-primary">
                Governance Action
              </h3>
              {detail.override && (
                <button
                  type="button"
                  onClick={() => clearRowOverride(detail.rowIndex, detail.entityId)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-mono text-signal hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  Revert Override
                </button>
              )}
            </div>

            {detail.override && (
              <div className="rounded-[4px] border border-signal/35 bg-signal/10 p-3 text-[11px] font-mono text-ink-primary">
                Override by {detail.override.actor} ({new Date(detail.override.updatedAt).toLocaleString()}): &ldquo;{detail.override.reason}&rdquo;
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="override-reason" className="block font-mono text-[11px] text-ink-secondary">
                Audit Reason Note (required for Override or Escalate, min 5 chars)
              </label>
              <textarea
                id="override-reason"
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (error) setError(null);
                }}
                rows={2}
                placeholder="Document root cause or justification..."
                className="w-full rounded-[4px] bg-canvas border border-hairline px-3 py-2 text-xs text-ink-primary placeholder:text-ink-muted"
              />
            </div>

            {error && (
              <div role="alert" className="text-xs text-critical font-mono inline-flex items-center gap-1.5">
                <AlertOctagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {error}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleApply('pass')}
                className="h-10 rounded-[4px] inline-flex items-center justify-center gap-1.5 border border-pass/45 bg-pass/12 text-pass text-xs font-medium hover:bg-pass/20 cursor-pointer transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                Pass
              </button>
              <button
                type="button"
                onClick={() => handleApply('review')}
                className="h-10 rounded-[4px] inline-flex items-center justify-center gap-1.5 border border-warning/45 bg-warning/12 text-warning text-xs font-medium hover:bg-warning/20 cursor-pointer transition-colors"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                Review
              </button>
              <button
                type="button"
                onClick={() => handleApply('escalated')}
                className="h-10 rounded-[4px] inline-flex items-center justify-center gap-1.5 border border-critical/45 bg-critical/12 text-critical text-xs font-medium hover:bg-critical/20 cursor-pointer transition-colors"
              >
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                Escalate
              </button>
              <button
                type="button"
                onClick={() => handleApply('override')}
                className="h-10 rounded-[4px] inline-flex items-center justify-center gap-1.5 border border-signal/50 bg-signal/15 text-signal text-xs font-medium hover:bg-signal/25 cursor-pointer transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                Override
              </button>
            </div>
            <div className="text-[11px] font-mono text-ink-secondary">
              Target preview: {targetStatus.toUpperCase()}. Transitions immediately recompute KPIs and log to the audit trail.
            </div>
          </section>

          {/* All Raw Column Values */}
          <section className="rounded-[6px] border border-hairline bg-canvas/40 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-hairline bg-elevated/60 text-[11px] font-mono uppercase tracking-wider text-ink-secondary">
              Record Fields ({activeDataset.columnNames.length})
            </div>
            <dl className="divide-y divide-hairline">
              {activeDataset.profile.columns.map((col) => (
                <div key={col.name} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <dt className="min-w-0">
                    <span className="font-mono text-ink-secondary">{col.name}</span>
                    <span className="ml-2 text-[10px] font-mono text-ink-secondary uppercase">{col.detectedType}</span>
                  </dt>
                  <dd className="font-mono text-ink-primary tabular-nums text-right truncate max-w-[54%]">
                    {getCellDisplayValue(activeDataset, col.index, detail.rowIndex)}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </aside>
    </div>
  );
};
