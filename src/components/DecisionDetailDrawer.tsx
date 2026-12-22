import React, { useEffect, useState } from 'react';
import { X, AlertTriangle, Check, Flag, ArrowUpRight, RotateCcw, Edit3 } from 'lucide-react';
import { DecisionActionType, RiskStatus } from '../types/decisionPlatform.ts';
import { usePlatform } from '../services/platformStore.tsx';
import {
  formatUtcTimestamp,
  statusColorClass,
  statusLabel,
  workflowColorClass,
  workflowLabel,
} from './StatusText.tsx';

export const DecisionDetailDrawer: React.FC = () => {
  const { selectedDecision, closeDecisionDrawer, transitionDecision } = usePlatform();
  const [actionMode, setActionMode] = useState<'none' | 'override' | 'escalate' | 'flag' | 'resolve'>('none');
  const [overrideTarget, setOverrideTarget] = useState<RiskStatus>('passing');
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setActionMode('none');
    setReason('');
    setValidationError(null);
    if (selectedDecision) {
      setOverrideTarget(selectedDecision.effectiveStatus === 'critical' ? 'warning' : 'passing');
    }
  }, [selectedDecision?.id]);

  if (!selectedDecision) return null;

  const d = selectedDecision;

  const executeQuickAction = (actionType: Exclude<DecisionActionType, 'created'>, customReason: string) => {
    setValidationError(null);
    const res = transitionDecision({
      decisionId: d.id,
      actionType,
      targetStatus: actionType === 'overridden' ? overrideTarget : undefined,
      reason: customReason,
    });
    if (!res.ok) {
      setValidationError(res.error || 'Action failed.');
      return;
    }
    setActionMode('none');
    setReason('');
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (actionMode === 'override') {
      executeQuickAction('overridden', reason);
    } else if (actionMode === 'escalate') {
      executeQuickAction('escalated', reason);
    } else if (actionMode === 'flag') {
      executeQuickAction('flagged', reason);
    } else if (actionMode === 'resolve') {
      executeQuickAction('resolved', reason);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Decision detail">
      <div className="fixed inset-0 bg-black/60" onClick={closeDecisionDrawer} />
      <aside className="relative w-full max-w-2xl h-full bg-[#0E141B] border-l border-[#232E3C] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#1E2733] flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-mono text-[#8492A6]">
              <span>{d.id}</span>
              <span aria-hidden="true">·</span>
              <span>{d.runId}</span>
              <span aria-hidden="true">·</span>
              <span>{d.recordId}</span>
            </div>
            <h2 className="mt-1 text-base font-semibold text-[#EDF2F7] leading-snug">
              {d.recordTitle}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
              <span>{d.category}</span>
              <span aria-hidden="true">·</span>
              <span>{d.owner}</span>
              <span aria-hidden="true">·</span>
              <span>{d.region}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{d.period}</span>
            </div>
          </div>
          <button
            onClick={closeDecisionDrawer}
            className="p-2 text-[#8492A6] hover:text-[#EDF2F7] border border-transparent hover:border-[#2C3949] transition-colors cursor-pointer shrink-0"
            aria-label="Close drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Summary Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 border border-[#1E2733] divide-y sm:divide-y-0 sm:divide-x divide-[#1E2733] bg-[#10161E]">
            <div className="p-3.5">
              <div className="text-[11px] text-[#8492A6]">Effective Status</div>
              <div className={`mt-1 font-mono text-sm font-semibold uppercase ${statusColorClass(d.effectiveStatus)}`}>
                {statusLabel(d.effectiveStatus)}
              </div>
              {d.effectiveStatus !== d.computedStatus && (
                <div className="text-[11px] font-mono text-[#8492A6] mt-0.5">
                  Engine: {statusLabel(d.computedStatus)}
                </div>
              )}
            </div>
            <div className="p-3.5">
              <div className="text-[11px] text-[#8492A6]">Composite Risk</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#EDF2F7] tabular-nums">
                {d.riskScore.toFixed(1)}<span className="text-xs text-[#8492A6] font-normal"> / 100</span>
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] text-[#8492A6]">Workflow State</div>
              <div className={`mt-1 font-mono text-sm font-semibold uppercase ${workflowColorClass(d.workflowState)}`}>
                {workflowLabel(d.workflowState)}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] text-[#8492A6]">Confidence</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#EDF2F7] tabular-nums">
                {Math.round(d.confidence * 100)}%
              </div>
            </div>
          </div>

          {/* Override Reason Notice */}
          {d.overrideReason && (
            <div className="p-3.5 border border-[#2C3949] bg-[#151D27]">
              <div className="text-[11px] font-mono uppercase tracking-wide text-[#FBBF24]">
                Active Governance Note
              </div>
              <p className="mt-1 text-xs text-[#EDF2F7] leading-relaxed">{d.overrideReason}</p>
            </div>
          )}

          {/* Root Cause & Recommended Action */}
          <div className="space-y-2 border-b border-[#1E2733] pb-5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#94A3B8]">
              Explainability & Recommended Action
            </h3>
            <p className="text-sm text-[#EDF2F7] leading-relaxed">{d.recommendedAction}</p>
            <div className="pt-2 space-y-1 text-xs text-[#94A3B8]">
              <div>
                <span className="text-[#C1CBD8] font-medium">Primary driver: </span>
                <span>{d.primaryDriver}</span>
              </div>
              <div>
                <span className="text-[#C1CBD8] font-medium">Confidence basis: </span>
                <span>{d.confidenceDrivers.join(' · ')}</span>
              </div>
              <div className="font-mono text-[11px] text-[#8492A6] pt-1">
                Volume: {d.volumeCreated.toLocaleString()} created · {d.volumeClosed.toLocaleString()} closed · {d.backlogCount.toLocaleString()} open ({d.backlogRatioPct.toFixed(2)}%) · Unit cost: ${d.unitCostUsd}
              </div>
            </div>
          </div>

          {/* Rule-by-Rule Threshold Breakdown */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#94A3B8]">
              Threshold Checks & Risk Contribution
            </h3>
            <div className="border border-[#1E2733] overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#10161E] border-b border-[#1E2733] text-[#8492A6]">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">Rule</th>
                    <th className="text-right px-3 py-2 font-medium">Actual</th>
                    <th className="text-right px-3 py-2 font-medium">Target</th>
                    <th className="text-right px-3 py-2 font-medium">Weight</th>
                    <th className="text-right px-3 py-2 font-medium">Risk Pts</th>
                    <th className="text-left px-3 py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2733]">
                  {d.breaches.map((b) => (
                    <tr key={b.ruleId} className="hover:bg-[#151D27]/60">
                      <td className="px-3 py-2.5 text-[#EDF2F7]">
                        <div className="font-medium">{b.metricLabel}</div>
                        <div className="text-[11px] text-[#8492A6]">{b.explanation}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#EDF2F7] whitespace-nowrap">
                        {b.actualValue}{b.unit === 'pts' ? '' : b.unit}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#94A3B8] whitespace-nowrap">
                        {b.operator} {b.criticalThreshold}{b.unit === 'pts' ? '' : b.unit}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#94A3B8] whitespace-nowrap">
                        {Math.round(b.normalizedWeight * 100)}%
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#EDF2F7] font-medium whitespace-nowrap">
                        {b.contributionPts.toFixed(1)}
                      </td>
                      <td className={`px-3 py-2.5 font-mono uppercase whitespace-nowrap ${statusColorClass(b.severity)}`}>
                        {statusLabel(b.severity)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Risk composition horizontal stacked bar */}
            <div className="pt-1">
              <div className="h-2 w-full bg-[#151D27] border border-[#1E2733] flex overflow-hidden">
                {d.breaches.map((b) => {
                  const pct = d.riskScore > 0 ? (b.contributionPts / 100) * 100 : 0;
                  const bg =
                    b.ruleId === 'sla_compliance'
                      ? 'bg-[#EF4444]'
                      : b.ruleId === 'resolution_time'
                        ? 'bg-[#F59E0B]'
                        : b.ruleId === 'satisfaction'
                          ? 'bg-[#D4AD63]'
                          : 'bg-[#64748B]';
                  return (
                    <div
                      key={b.ruleId}
                      style={{ width: `${pct}%` }}
                      className={`${bg} h-full`}
                      title={`${b.metricLabel}: ${b.contributionPts.toFixed(1)} pts`}
                    />
                  );
                })}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-[#8492A6]">
                <span>SLA: {d.breaches[0]?.contributionPts.toFixed(1)}</span>
                <span>Resolution: {d.breaches[1]?.contributionPts.toFixed(1)}</span>
                <span>CSAT: {d.breaches[2]?.contributionPts.toFixed(1)}</span>
                <span>Backlog: {d.breaches[3]?.contributionPts.toFixed(1)}</span>
                <span className="text-[#C1CBD8]">Total: {d.riskScore.toFixed(1)} / 100</span>
              </div>
            </div>
          </div>

          {/* Governance Actions */}
          <div className="space-y-3 border-t border-[#1E2733] pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#94A3B8]">
              Governance Actions
            </h3>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => executeQuickAction('approved', `Approved ${d.computedStatus} classification and action plan.`)}
                className="px-3 py-1.5 text-xs font-medium bg-[#151D27] border border-[#2C3949] hover:border-[#22C55E] text-[#4ADE80] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                Approve
              </button>
              <button
                onClick={() => {
                  setActionMode('resolve');
                  setValidationError(null);
                  setReason('');
                }}
                className="px-3 py-1.5 text-xs font-medium bg-[#151D27] border border-[#2C3949] hover:border-[#22C55E] text-[#EDF2F7] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                Resolve to Passing
              </button>
              <button
                onClick={() => {
                  setActionMode('override');
                  setValidationError(null);
                  setReason('');
                }}
                className="px-3 py-1.5 text-xs font-medium bg-[#D4AD63] hover:bg-[#E0BC76] text-[#0B0F14] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Manual Override
              </button>
              <button
                onClick={() => {
                  setActionMode('flag');
                  setValidationError(null);
                  setReason('');
                }}
                className="px-3 py-1.5 text-xs font-medium bg-[#151D27] border border-[#2C3949] hover:border-[#F59E0B] text-[#FBBF24] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Flag className="w-3.5 h-3.5" />
                Flag
              </button>
              <button
                onClick={() => {
                  setActionMode('escalate');
                  setValidationError(null);
                  setReason('');
                }}
                className="px-3 py-1.5 text-xs font-medium bg-[#151D27] border border-[#2C3949] hover:border-[#EF4444] text-[#F87171] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Escalate
              </button>
              {d.workflowState !== 'open' && (
                <button
                  onClick={() => executeQuickAction('reopened', 'Reopened decision and restored engine-computed status.')}
                  className="px-3 py-1.5 text-xs font-medium bg-transparent border border-[#2C3949] hover:border-[#8492A6] text-[#C1CBD8] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reopen
                </button>
              )}
            </div>

            {/* Action Note Form */}
            {actionMode !== 'none' && (
              <form onSubmit={handleSubmitForm} className="p-4 border border-[#2C3949] bg-[#10161E] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#EDF2F7]">
                    {actionMode === 'override'
                      ? 'Manual Status Override'
                      : actionMode === 'resolve'
                        ? 'Resolve Finding to Passing'
                        : actionMode === 'escalate'
                          ? 'Escalate Decision'
                          : 'Flag for Review'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setActionMode('none');
                      setValidationError(null);
                    }}
                    className="text-xs text-[#8492A6] hover:text-[#EDF2F7] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>

                {actionMode === 'override' && (
                  <div className="space-y-1">
                    <label htmlFor="override-status" className="block text-xs text-[#94A3B8]">
                      Override target status
                    </label>
                    <select
                      id="override-status"
                      value={overrideTarget}
                      onChange={(e) => setOverrideTarget(e.target.value as RiskStatus)}
                      className="w-full px-3 py-2 text-xs font-mono bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
                    >
                      <option value="passing">Passing</option>
                      <option value="warning">Warning</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>
                )}

                <div className="space-y-1">
                  <label htmlFor="transition-reason" className="block text-xs text-[#94A3B8]">
                    Required audit reason note
                  </label>
                  <textarea
                    id="transition-reason"
                    rows={3}
                    value={reason}
                    onChange={(e) => {
                      setReason(e.target.value);
                      if (validationError) setValidationError(null);
                    }}
                    placeholder={
                      actionMode === 'override'
                        ? 'Document justification, mitigating evidence, and approver context (min 8 chars)...'
                        : 'Document why this state change is being recorded...'
                    }
                    className="w-full px-3 py-2 text-xs bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7] placeholder:text-[#64748B]"
                  />
                </div>

                {validationError && (
                  <div className="flex items-center gap-2 text-xs text-[#F87171]">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{validationError}</span>
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-semibold bg-[#D4AD63] hover:bg-[#E0BC76] text-[#0B0F14] cursor-pointer"
                  >
                    Commit to Audit Log
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Per-Decision Immutable History */}
          <div className="space-y-2 border-t border-[#1E2733] pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#94A3B8]">
              Decision Transition History ({d.history.length})
            </h3>
            <div className="divide-y divide-[#1E2733] border border-[#1E2733] bg-[#10161E]">
              {[...d.history].reverse().map((h) => (
                <div key={h.id} className="p-3 space-y-1 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-medium uppercase text-[#EDF2F7]">
                      {h.actionType}
                    </span>
                    <span className="font-mono text-[11px] text-[#8492A6] tabular-nums">
                      {formatUtcTimestamp(h.timestamp)} · {h.actor}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-[#94A3B8]">
                    {h.fromState ? `${h.fromState} (${h.fromStatus})` : 'new'} →{' '}
                    <span className={statusColorClass(h.toStatus)}>
                      {h.toState} ({h.toStatus})
                    </span>
                  </div>
                  <p className="text-[#C1CBD8] leading-relaxed">{h.reason}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
