import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertOctagon, CheckCircle2, RotateCcw, X } from 'lucide-react';
import { useDecisionOs } from '../services/decisionOsStore.tsx';
import { formatCompactNumber, getEffectiveRole, roundSmart } from '../services/columnarEngine.ts';
import { RuleOperator } from '../types/engine.ts';
import { DecisionPipelinePanel } from '../components/DecisionPipelinePanel.tsx';

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: '#171C24',
  border: '1px solid #323C4C',
  borderRadius: '4px',
  fontSize: '11px',
  fontFamily: '"IBM Plex Mono", monospace',
  color: '#EEF2F7',
};

export const WorkbenchView: React.FC = () => {
  const {
    activeDataset,
    activeDatasetConfig,
    effectiveRules,
    evaluation,
    filters,
    toggleCategoryFilter,
    clearAllFilters,
    hasActiveFilters,
    updateRule,
    resetRulesToAuto,
    commitRun,
  } = useDecisionOs();

  const [runName, setRunName] = useState('');
  const [runNote, setRunNote] = useState('');
  const [commitMsg, setCommitMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const cohortCols = useMemo(() => {
    if (!activeDataset) return [];
    return activeDataset.profile.columns.filter(
      (c) =>
        getEffectiveRole(c, activeDatasetConfig.roleOverrides, activeDatasetConfig.droppedColumns) !== 'ignored' &&
        (c.detectedType === 'categorical' || c.detectedType === 'boolean') &&
        c.uniqueCount >= 2 &&
        c.uniqueCount <= 16
    );
  }, [activeDataset, activeDatasetConfig]);

  const breakdownData = useMemo(() => {
    if (!evaluation) return [];
    return [
      { label: 'Pass', count: evaluation.summary.passCount, color: '#10B981' },
      { label: 'Warning', count: evaluation.summary.warningCount, color: '#F59E0B' },
      { label: 'Critical', count: evaluation.summary.criticalCount, color: '#F43F5E' },
      { label: 'Review', count: evaluation.summary.reviewCount, color: '#F59E0B' },
      { label: 'Escalated', count: evaluation.summary.escalatedCount, color: '#F43F5E' },
      { label: 'Override', count: evaluation.summary.overrideCount, color: '#38BDF8' },
    ].filter((d) => d.count > 0 || d.label === 'Pass' || d.label === 'Warning' || d.label === 'Critical');
  }, [evaluation]);

  const recommendations = useMemo(() => {
    if (!evaluation || !activeDataset) return [];
    return effectiveRules
      .filter((r) => r.enabled)
      .map((r) => {
        const b = evaluation.summary.ruleBreachCounts[r.id] || { warning: 0, critical: 0 };
        const pct = evaluation.summary.totalRows > 0 ? (b.critical / evaluation.summary.totalRows) * 100 : 0;
        const action =
          b.critical === 0
            ? `No critical breaches on ${r.columnName}. Threshold ${r.operator} ${formatCompactNumber(r.criticalThreshold)} holds across active records.`
            : pct >= 15
              ? `High breach concentration (${pct.toFixed(1)}%): prioritize root-cause audit on ${r.columnName} (${r.operator} ${formatCompactNumber(r.criticalThreshold)}) or recalibrate policy.`
              : `Inspect ${b.critical.toLocaleString()} flagged record(s) violating ${r.columnName} ${r.operator} ${formatCompactNumber(r.criticalThreshold)} in Audit & Governance.`;
        return { rule: r, warning: b.warning, critical: b.critical, pct, action };
      })
      .sort((a, b) => b.critical - a.critical);
  }, [effectiveRules, evaluation, activeDataset]);

  if (!activeDataset || !evaluation) {
    return (
      <div className="p-6 font-mono text-xs text-ink-secondary" aria-busy="true">
        Loading workbench...
      </div>
    );
  }

  const handleCommit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = commitRun(runName, runNote);
    if (!res.ok) {
      setCommitMsg({ ok: false, text: res.error || 'Failed to commit run.' });
      return;
    }
    setCommitMsg({ ok: true, text: `Run "${runName.trim()}" appended to Audit & Governance log.` });
    setRunName('');
    setRunNote('');
  };

  return (
    <div className="p-4 md:p-6 space-y-4">
      {/* Header Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-hairline bg-panel px-4 py-3.5">
        <div>
          <h1 className="font-display text-base font-semibold text-ink-primary">Decision &amp; Simulation Workbench</h1>
          <p className="text-xs text-ink-secondary mt-0.5">
            Parameters bound to <span className="font-mono text-ink-primary">{activeDataset.meta.name}</span>. Dragging thresholds recalculates outcomes live.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="h-8 rounded-[4px] inline-flex items-center gap-1.5 px-3 border border-critical/45 bg-critical/12 font-mono text-[11px] text-critical hover:bg-critical/20 cursor-pointer transition-colors"
            >
              <X className="w-3 h-3" aria-hidden="true" />
              Clear Filters
            </button>
          )}
          <button
            type="button"
            onClick={resetRulesToAuto}
            className="h-8 rounded-[4px] inline-flex items-center gap-1.5 px-3 border border-hairline bg-elevated font-mono text-[11px] text-ink-primary hover:border-hairline-strong cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            Reset to Quantiles
          </button>
        </div>
      </header>

      {/* 4-Agent Mission, Deterministic Scoring, Accuracy/Confidence & SHA-256 Approval */}
      <DecisionPipelinePanel />

      {/* Categorical Cohort Filters */}
      {cohortCols.length > 0 && (
        <section aria-label="Cohort filters" className="rounded-[6px] border border-hairline bg-panel p-4 space-y-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-ink-secondary">Cohort Filters</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {cohortCols.slice(0, 4).map((col) => {
              const selected = filters.categories[col.name] || '__all__';
              return (
                <div key={col.name} className="space-y-1">
                  <label htmlFor={`wb-filter-${col.name}`} className="block font-mono text-[11px] text-ink-secondary">
                    {col.name}
                  </label>
                  <select
                    id={`wb-filter-${col.name}`}
                    value={selected}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__all__' && filters.categories[col.name]) {
                        toggleCategoryFilter(col.name, filters.categories[col.name]);
                      } else if (val !== '__all__') {
                        toggleCategoryFilter(col.name, val);
                      }
                    }}
                    className="w-full h-9 rounded-[4px] bg-canvas border border-hairline px-2.5 font-mono text-xs text-ink-primary hover:border-hairline-strong cursor-pointer"
                  >
                    <option value="__all__">All ({col.uniqueCount})</option>
                    {col.topCategories?.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {cat.value} ({cat.count})
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Threshold Controls */}
        <section aria-label="Threshold parameters" className="lg:col-span-7 space-y-3">
          {effectiveRules.length === 0 ? (
            <div className="rounded-[6px] border border-dashed border-hairline-strong bg-panel p-8 text-center text-xs text-ink-secondary">
              No active numeric metric/risk columns detected. Assign a role to Metric, Target, or Risk Score in Schema &amp; Data.
            </div>
          ) : (
            effectiveRules.map((rule) => {
              const colProfile = activeDataset.profile.columns.find((c) => c.name === rule.columnName);
              const stats = colProfile?.numericStats;
              const min = stats?.min ?? 0;
              const max = stats?.max ?? 100;
              const span = Math.max(1e-4, max - min);
              const step = span >= 100 ? 0.5 : span >= 10 ? 0.1 : 0.01;
              const breach = evaluation.summary.ruleBreachCounts[rule.id] || { warning: 0, critical: 0 };

              return (
                <div
                  key={rule.id}
                  className={`rounded-[6px] border p-4 bg-panel space-y-3.5 transition-opacity ${
                    rule.enabled ? 'border-hairline' : 'border-hairline/60 opacity-60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <input
                        id={`enable-${rule.id}`}
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={(e) => updateRule(rule.id, { enabled: e.target.checked })}
                        className="accent-signal w-4 h-4 cursor-pointer"
                      />
                      <label htmlFor={`enable-${rule.id}`} className="font-mono text-sm font-semibold text-ink-primary cursor-pointer">
                        {rule.columnName}
                      </label>
                      <label className="sr-only" htmlFor={`op-${rule.id}`}>
                        Operator for {rule.columnName}
                      </label>
                      <select
                        id={`op-${rule.id}`}
                        value={rule.operator}
                        onChange={(e) => updateRule(rule.id, { operator: e.target.value as RuleOperator })}
                        className="h-7 rounded-[4px] bg-canvas border border-hairline px-2 font-mono text-[11px] text-ink-primary cursor-pointer"
                      >
                        <option value=">">&gt; (higher worse)</option>
                        <option value=">=">&gt;= (higher worse)</option>
                        <option value="<">&lt; (lower worse)</option>
                        <option value="<=">&lt;= (lower worse)</option>
                      </select>
                    </div>
                    <div className="font-mono text-[11px] tabular-nums flex items-center gap-3">
                      <span className="text-warning">{breach.warning.toLocaleString()} warn</span>
                      <span className="text-critical">{breach.critical.toLocaleString()} crit</span>
                    </div>
                  </div>

                  {/* Warning Slider */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between font-mono text-[11px]">
                      <label htmlFor={`warn-${rule.id}`} className="text-warning">Warning Threshold</label>
                      <span className="text-ink-primary tabular-nums">{formatCompactNumber(rule.warningThreshold)}</span>
                    </div>
                    <input
                      id={`warn-${rule.id}`}
                      type="range"
                      data-tone="warning"
                      min={min}
                      max={max}
                      step={step}
                      value={rule.warningThreshold}
                      onChange={(e) =>
                        updateRule(rule.id, { warningThreshold: roundSmart(Number(e.target.value), span) })
                      }
                      className="w-full"
                    />
                  </div>

                  {/* Critical Slider */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between font-mono text-[11px]">
                      <label htmlFor={`crit-${rule.id}`} className="text-critical">Critical Threshold</label>
                      <span className="text-ink-primary tabular-nums">{formatCompactNumber(rule.criticalThreshold)}</span>
                    </div>
                    <input
                      id={`crit-${rule.id}`}
                      type="range"
                      data-tone="critical"
                      min={min}
                      max={max}
                      step={step}
                      value={rule.criticalThreshold}
                      onChange={(e) =>
                        updateRule(rule.id, { criticalThreshold: roundSmart(Number(e.target.value), span) })
                      }
                      className="w-full"
                    />
                  </div>

                  {/* Bounds & Weight */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-hairline font-mono text-[11px] text-ink-secondary tabular-nums">
                    <span>
                      min {formatCompactNumber(min)} · p50 {formatCompactNumber(stats?.median ?? 0)} · p95 {formatCompactNumber(stats?.p95 ?? 0)} · max {formatCompactNumber(max)}
                    </span>
                    <label className="flex items-center gap-2 text-ink-secondary">
                      Weight
                      <input
                        type="number"
                        min={0.1}
                        max={5}
                        step={0.1}
                        value={rule.weight}
                        onChange={(e) => updateRule(rule.id, { weight: Math.max(0.1, Number(e.target.value) || 0.1) })}
                        className="w-16 h-7 rounded-[4px] bg-canvas border border-hairline px-2 text-right text-ink-primary"
                      />
                    </label>
                  </div>
                </div>
              );
            })
          )}
        </section>

        {/* Live Impact, Actions, Commit Run */}
        <div className="lg:col-span-5 space-y-4">
          <section className="rounded-[6px] border border-hairline bg-panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-ink-primary">
                Live Status Distribution
              </h2>
              <span className="font-mono text-[11px] text-ink-secondary tabular-nums">
                {evaluation.summary.filteredRows.toLocaleString()} rows · {evaluation.evalTimeMs}ms
              </span>
            </div>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={breakdownData} margin={{ top: 8, right: 8, left: 0, bottom: 2 }}>
                  <CartesianGrid stroke="#232A35" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#9AA6B8', fontSize: 10, fontFamily: '"IBM Plex Mono", monospace' }} axisLine={{ stroke: '#232A35' }} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#9AA6B8', fontSize: 10, fontFamily: '"IBM Plex Mono", monospace' }} axisLine={false} tickLine={false} width={38} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="count" radius={[2, 2, 0, 0]} isAnimationActive={false}>
                    {breakdownData.map((d) => (
                      <Cell key={d.label} fill={d.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-3 border-t border-hairline pt-3 font-mono text-center tabular-nums">
              <div>
                <div className="text-[10px] text-ink-secondary uppercase">Pass</div>
                <div className="text-sm font-semibold text-pass">{evaluation.summary.passCount.toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[10px] text-ink-secondary uppercase">Warning</div>
                <div className="text-sm font-semibold text-warning">{evaluation.summary.warningCount.toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[10px] text-ink-secondary uppercase">Critical</div>
                <div className="text-sm font-semibold text-critical">{evaluation.summary.criticalCount.toLocaleString()}</div>
              </div>
            </div>
          </section>

          <section className="rounded-[6px] border border-hairline bg-panel p-4 space-y-2.5">
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-ink-primary">
              Recommended Actions
            </h2>
            {recommendations.length === 0 ? (
              <div className="text-xs text-ink-secondary">Enable at least one rule to generate actions.</div>
            ) : (
              <div className="space-y-2.5">
                {recommendations.map((rec) => (
                  <div
                    key={rec.rule.id}
                    className={`border-l-2 pl-3 py-1 text-xs ${
                      rec.critical > 0 ? 'border-critical' : 'border-pass'
                    }`}
                  >
                    <div className="font-mono text-[11px] text-ink-primary tabular-nums">
                      {rec.rule.columnName}:{' '}
                      <span className={rec.critical > 0 ? 'text-critical' : 'text-pass'}>
                        {rec.critical.toLocaleString()} crit
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-secondary mt-0.5 leading-snug">{rec.action}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <form onSubmit={handleCommit} className="rounded-[6px] border border-hairline bg-panel p-4 space-y-3">
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-ink-primary">
              Commit Simulation Run
            </h2>
            <div className="space-y-1">
              <label htmlFor="run-name" className="block font-mono text-[11px] text-ink-secondary">Run Label</label>
              <input
                id="run-name"
                type="text"
                value={runName}
                onChange={(e) => setRunName(e.target.value)}
                placeholder="e.g., Strict Q4 Thresholds"
                className="w-full h-9 rounded-[4px] bg-canvas border border-hairline px-3 text-xs text-ink-primary placeholder:text-ink-muted"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="run-note" className="block font-mono text-[11px] text-ink-secondary">Governance Note (optional)</label>
              <textarea
                id="run-note"
                value={runNote}
                onChange={(e) => setRunNote(e.target.value)}
                rows={2}
                placeholder="Document policy intent or context..."
                className="w-full rounded-[4px] bg-canvas border border-hairline px-3 py-2 text-xs text-ink-primary placeholder:text-ink-muted"
              />
            </div>
            {commitMsg && (
              <div
                role={commitMsg.ok ? 'status' : 'alert'}
                className={`text-[11px] font-mono inline-flex items-center gap-1.5 ${
                  commitMsg.ok ? 'text-pass' : 'text-critical'
                }`}
              >
                {commitMsg.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertOctagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{commitMsg.text}</span>
              </div>
            )}
            <button
              type="submit"
              className="w-full h-10 rounded-[4px] border border-signal bg-signal text-canvas font-display text-xs font-semibold hover:opacity-90 cursor-pointer transition-opacity"
            >
              Commit Run to Audit Log
            </button>
          </form>
        </div>
      </div>

      {/* Committed Runs History */}
      {activeDatasetConfig.runs.length > 0 && (
        <section className="rounded-[6px] border border-hairline bg-panel overflow-hidden">
          <div className="px-4 py-2.5 border-b border-hairline bg-elevated/50 font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
            Committed Runs ({activeDatasetConfig.runs.length})
          </div>
          <div className="divide-y divide-hairline">
            {activeDatasetConfig.runs.slice(0, 6).map((run) => (
              <div key={run.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-ink-primary">{run.name}</span>
                  <span className="ml-2 font-mono text-[11px] text-ink-secondary tabular-nums">
                    {new Date(run.createdAt).toLocaleString()}
                  </span>
                  {run.note && <div className="text-[11px] text-ink-secondary mt-0.5">{run.note}</div>}
                </div>
                <div className="font-mono text-[11px] tabular-nums flex items-center gap-3">
                  <span className="text-pass">{run.passCount} pass</span>
                  <span className="text-warning">{run.warningCount} warn</span>
                  <span className="text-critical">{run.criticalCount} crit</span>
                  <span className="text-ink-primary">risk {run.avgRisk}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
