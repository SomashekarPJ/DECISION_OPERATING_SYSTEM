import React from 'react';
import { RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import type {
  CriterionConfig,
  DeterministicScoreResult,
  ScoringMethod,
  SessionTtlMinutes,
} from '../types/decisionPipeline';

interface SettingsViewProps {
  method: ScoringMethod;
  criteria: CriterionConfig[];
  useEntropyWeights: boolean;
  mcIterations: number;
  ttlMinutes: SessionTtlMinutes;
  retainedContractsCount: number;
  scoreResult: DeterministicScoreResult | null;
  onSetMethod: (m: ScoringMethod) => void;
  onToggleEntropy: (v: boolean) => void;
  onUpdateCriterion: (id: string, patch: Partial<CriterionConfig>) => void;
  onSetMcIterations: (n: number) => void;
  onSetTtl: (m: SessionTtlMinutes) => void;
  onExtendLimit: () => void;
  onPurgeNow: () => void;
  onRestoreDefault: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  method,
  criteria,
  useEntropyWeights,
  mcIterations,
  ttlMinutes,
  retainedContractsCount,
  scoreResult,
  onSetMethod,
  onToggleEntropy,
  onUpdateCriterion,
  onSetMcIterations,
  onSetTtl,
  onExtendLimit,
  onPurgeNow,
  onRestoreDefault,
}) => (
  <div className="space-y-4">
    <div>
      <h1 className="text-[20px] font-bold text-ink-primary">Settings</h1>
      <p className="text-[12.5px] text-ink-muted">Deterministic MCDA scoring controls, Monte Carlo iterations, and session TTL retention</p>
    </div>

    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="dos-card p-5 space-y-3">
        <h3 className="text-[14px] font-semibold text-ink-primary">MCDA Method</h3>
        <div className="flex gap-2">
          {(['topsis', 'wsm'] as ScoringMethod[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onSetMethod(m)}
              className={`flex-1 rounded-lg border px-3 py-2 text-[13px] font-semibold uppercase ${
                method === m ? 'border-accent bg-accent text-white' : 'border-hairline text-ink-secondary hover:bg-surface-subtle'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 pt-2 text-[12.5px] text-ink-secondary cursor-pointer">
          <input type="checkbox" checked={useEntropyWeights} onChange={(e) => onToggleEntropy(e.target.checked)} className="h-4 w-4 accent-accent" />
          Use Shannon entropy weights
        </label>
      </div>

      <div className="dos-card p-5 space-y-3">
        <h3 className="text-[14px] font-semibold text-ink-primary">Monte Carlo Iterations</h3>
        <div className="flex gap-2">
          {[500, 1000, 2000].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => onSetMcIterations(n)}
              className={`flex-1 rounded-lg border px-3 py-2 font-mono text-[12.5px] font-semibold tabular-nums ${
                mcIterations === n ? 'border-accent bg-accent text-white' : 'border-hairline text-ink-secondary hover:bg-surface-subtle'
              }`}
            >
              {n}
            </button>
          ))}
        </div>
        <p className="text-[11.5px] text-ink-muted font-mono tabular-nums">
          Winner stability: {scoreResult ? `${scoreResult.monteCarlo.winnerStabilityPct}%` : 'N/A'}
        </p>
      </div>

      <div className="dos-card p-5 space-y-3">
        <h3 className="text-[14px] font-semibold text-ink-primary">Session TTL Retention</h3>
        <div className="flex gap-1.5">
          {([15, 30, 60, 120] as SessionTtlMinutes[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onSetTtl(m)}
              className={`flex-1 rounded-lg border px-2 py-2 font-mono text-[12px] font-semibold tabular-nums ${
                ttlMinutes === m ? 'border-accent bg-accent text-white' : 'border-hairline text-ink-secondary hover:bg-surface-subtle'
              }`}
            >
              {m}m
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          <button type="button" onClick={onExtendLimit} className="inline-flex items-center gap-1 rounded-md border border-hairline bg-surface-subtle px-2.5 py-1 text-[11.5px] font-semibold text-ink-primary hover:text-accent">
            <RefreshCw className="h-3 w-3" /> Extend
          </button>
          <button type="button" onClick={onPurgeNow} className="inline-flex items-center gap-1 rounded-md border border-risk/30 bg-risk-soft px-2.5 py-1 text-[11.5px] font-semibold text-risk">
            <Trash2 className="h-3 w-3" /> Purge Now
          </button>
          <button type="button" onClick={onRestoreDefault} className="inline-flex items-center gap-1 rounded-md border border-hairline bg-card px-2.5 py-1 text-[11.5px] font-medium text-ink-secondary">
            <RotateCcw className="h-3 w-3" /> Sample
          </button>
        </div>
        <p className="text-[10.5px] text-ink-muted">Purging retains all {retainedContractsCount} sealed contract(s).</p>
      </div>
    </div>

    <div className="dos-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-[14px] font-semibold text-ink-primary">Criterion Directions &amp; Weights</h3>
        <span className="font-mono text-[11.5px] text-ink-muted">Auto-normalized to 100%</span>
      </div>
      <div className="space-y-2.5">
        {criteria.map((c) => (
          <div key={c.id} className="grid grid-cols-1 items-center gap-3 rounded-lg border border-hairline bg-surface-subtle p-3 sm:grid-cols-12">
            <div className="flex items-center gap-2 sm:col-span-3">
              <input type="checkbox" checked={c.enabled} onChange={(e) => onUpdateCriterion(c.id, { enabled: e.target.checked })} className="h-4 w-4 accent-accent" />
              <span className="truncate text-[13px] font-semibold text-ink-primary">{c.columnName}</span>
            </div>
            <div className="flex gap-1.5 sm:col-span-2">
              {(['benefit', 'cost'] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => onUpdateCriterion(c.id, { direction: dir })}
                  className={`rounded-md border px-2 py-1 text-[11px] font-semibold capitalize ${
                    c.direction === dir
                      ? dir === 'benefit'
                        ? 'border-pass/30 bg-pass-soft text-pass'
                        : 'border-risk/30 bg-risk-soft text-risk'
                      : 'border-hairline bg-card text-ink-muted'
                  }`}
                >
                  {dir}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 sm:col-span-5">
              <input
                type="range"
                min={5}
                max={100}
                step={1}
                disabled={useEntropyWeights}
                value={Math.round(c.weight * 100)}
                onChange={(e) => onUpdateCriterion(c.id, { weight: Number(e.target.value) / 100 })}
                className="w-full"
              />
            </div>
            <div className="text-right font-mono text-[12.5px] font-semibold text-ink-primary tabular-nums sm:col-span-2">
              {Math.round(c.weight * 100)}%
              <span className="ml-1 text-[10.5px] font-normal text-ink-muted">ent {Math.round(c.entropyWeight * 100)}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);
