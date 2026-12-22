import React, { useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Loader2,
  Lock,
  Play,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useDecisionOs } from '../services/decisionOsStore.tsx';
import { exportDecisionReportBundle } from '../services/chartExport.ts';
import type { AgentStageName } from '../types/decisionPipeline.ts';

const STAGE_ORDER: { key: AgentStageName; label: string }[] = [
  { key: 'data', label: 'Data' },
  { key: 'analysis', label: 'Analysis' },
  { key: 'risk', label: 'Risk' },
  { key: 'recommendation', label: 'Recommendation' },
];

export const DecisionPipelinePanel: React.FC = () => {
  const {
    compactProfile,
    mission,
    scoringMethod,
    calculationVersion,
    scoreResult,
    predictionReport,
    confidenceBreakdown,
    analyticsBusy,
    approvedContract,
    synthesizedCharts,
    runMission,
    toggleScoringMethod,
    updateCriterionWeight,
    toggleCriterionDirection,
    resetCustomCriteria,
    customCriteria,
    approveDecisionContract,
  } = useDecisionOs();

  const [expandedStage, setExpandedStage] = useState<AgentStageName | null>(null);
  const [showFormula, setShowFormula] = useState(false);
  const [approverNote, setApproverNote] = useState('');
  const [approvalMsg, setApprovalMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedDigest, setCopiedDigest] = useState(false);

  if (!compactProfile) return null;

  const isRunning = mission.status === 'running' || mission.status === 'retrying';

  const handleDownloadBundle = () => {
    exportDecisionReportBundle({
      profile: compactProfile,
      mission,
      scoreResult,
      prediction: predictionReport,
      confidence: confidenceBreakdown,
      contract: approvedContract,
      chartManifest: synthesizedCharts.map((c) => ({
        id: c.id,
        title: c.title,
        kind: c.kind,
        reason: c.reason,
      })),
    });
  };

  const handleApprove = async () => {
    const res = await approveDecisionContract(approverNote);
    if (!res.ok) {
      setApprovalMsg({ ok: false, text: res.error || 'Approval failed.' });
      return;
    }
    setApprovalMsg({ ok: true, text: `Sealed SHA-256 contract ${res.contract?.id}.` });
    setApproverNote('');
  };

  const handleCopyContract = async () => {
    if (!approvedContract) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(approvedContract, null, 2));
      setCopiedDigest(true);
      window.setTimeout(() => setCopiedDigest(false), 1800);
    } catch {
      // clipboard blocked in restricted iframes — ignore gracefully
    }
  };

  const handleDownloadContract = () => {
    if (!approvedContract) return;
    const blob = new Blob([JSON.stringify(approvedContract, null, 2)], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${approvedContract.id.toLowerCase()}-contract.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const stateBadge = approvedContract ? 'Approved Decision' : 'Recommendation';

  return (
    <section aria-label="DecisionOS Pipeline & Governance" className="rounded-[6px] border border-hairline bg-panel overflow-hidden">
      {/* Header Control Bar */}
      <header className="px-4 py-3 border-b border-hairline flex flex-wrap items-center justify-between gap-3 bg-elevated/40">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-sm font-semibold text-ink-primary">
              4-Agent Pipeline &amp; Deterministic Scoring
            </h2>
            <span
              className={`font-mono text-[10px] uppercase px-2 py-0.5 rounded-[4px] border ${
                approvedContract
                  ? 'border-pass/50 bg-pass/12 text-pass'
                  : 'border-signal/50 bg-signal/12 text-signal'
              }`}
            >
              {stateBadge}
            </span>
            <span className="font-mono text-[10px] text-ink-secondary tabular-nums">
              {calculationVersion} · schema {mission.schemaVersion}
              {mission.missionId ? ` · ${mission.missionId}` : ''}
            </span>
          </div>
          <div className="font-mono text-[11px] text-ink-secondary tabular-nums">
            Fingerprint {compactProfile.fingerprint} · Quality {compactProfile.dataQualityScore}% · {compactProfile.totalAnomalyCandidates} outlier candidates (IQR/MAD)
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* TOPSIS / WSM Method Toggle */}
          <div className="inline-flex rounded-[4px] border border-hairline bg-canvas p-0.5" role="group" aria-label="Scoring method">
            {(['topsis', 'wsm'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => toggleScoringMethod(m)}
                aria-pressed={scoringMethod === m}
                className={`h-7 px-2.5 rounded-[3px] font-mono text-[11px] uppercase cursor-pointer transition-colors ${
                  scoringMethod === m
                    ? 'bg-signal text-canvas font-semibold'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={isRunning}
            onClick={() => void runMission()}
            className="h-8 rounded-[4px] inline-flex items-center gap-1.5 px-3 border border-signal bg-signal text-canvas font-display text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer transition-opacity"
          >
            {isRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
            {isRunning ? 'Running...' : 'Run 4-Agent Mission'}
          </button>

          <button
            type="button"
            onClick={handleDownloadBundle}
            className="h-8 rounded-[4px] inline-flex items-center gap-1.5 px-3 border border-hairline bg-elevated font-mono text-[11px] text-ink-primary hover:border-hairline-strong cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Report Bundle
          </button>
        </div>
      </header>

      <div className="p-4 space-y-4">
        {/* 4-Stage Sequential Status Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {STAGE_ORDER.map(({ key, label }, idx) => {
            const st = mission.stages[key];
            const isExpanded = expandedStage === key;
            const tone =
              st.status === 'completed'
                ? 'border-pass/45 text-pass'
                : st.status === 'failed'
                  ? 'border-critical/45 text-critical'
                  : st.status === 'running' || st.status === 'retrying'
                    ? 'border-signal/45 text-signal'
                    : 'border-hairline text-ink-secondary';
            return (
              <div key={key} className={`rounded-[4px] border bg-canvas/60 p-2.5 space-y-1 ${tone}`}>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedStage(isExpanded ? null : key)}
                    className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-ink-primary hover:text-signal cursor-pointer"
                  >
                    {isExpanded ? <ChevronDown className="w-3 h-3" aria-hidden="true" /> : <ChevronRight className="w-3 h-3" aria-hidden="true" />}
                    <span>{idx + 1}. {label}</span>
                  </button>
                  <span className="font-mono text-[10px] uppercase">
                    {st.status}
                  </span>
                </div>
                <div className="font-mono text-[10px] text-ink-secondary tabular-nums flex items-center justify-between">
                  <span>{st.output ? `${st.durationMs}ms · att ${st.attempts}` : 'Advisory only'}</span>
                  {st.status === 'failed' && (
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => void runMission(key)}
                      className="text-critical underline hover:opacity-80 cursor-pointer"
                    >
                      Retry
                    </button>
                  )}
                </div>
                {st.error && <div className="font-mono text-[10px] text-critical">{st.error}</div>}
              </div>
            );
          })}
        </div>

        {/* Expandable Stage JSON Preview */}
        {expandedStage && mission.stages[expandedStage].output && (
          <div className="rounded-[4px] border border-hairline bg-canvas p-3 space-y-1.5">
            <div className="font-mono text-[10px] uppercase text-ink-secondary flex items-center justify-between">
              <span>Validated JSON Handoff · {expandedStage} stage</span>
              <button
                type="button"
                onClick={() => setExpandedStage(null)}
                className="text-ink-secondary hover:text-ink-primary cursor-pointer"
              >
                Close
              </button>
            </div>
            <pre className="max-h-48 overflow-auto font-mono text-[10px] text-ink-primary/90 whitespace-pre-wrap">
              {JSON.stringify(mission.stages[expandedStage].output, null, 2)}
            </pre>
          </div>
        )}

        {mission.error && (
          <div role="alert" className="rounded-[4px] border border-critical/45 bg-critical/10 px-3 py-2 font-mono text-[11px] text-critical flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{mission.error}</span>
          </div>
        )}

        {/* Active Criteria Weights Bar */}
        {scoreResult && scoreResult.criteria.length > 0 && (
          <div className="rounded-[4px] border border-hairline bg-canvas/40 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono text-[10px] uppercase tracking-wider text-ink-secondary">
                Deterministic Criteria Weights ({scoreResult.cohortColumn} · sum = 100%)
              </div>
              {customCriteria && (
                <button
                  type="button"
                  onClick={resetCustomCriteria}
                  className="inline-flex items-center gap-1 font-mono text-[10px] text-signal hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  Reset to Entropy
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {scoreResult.criteria.map((c) => (
                <div key={c.id} className="rounded-[4px] border border-hairline bg-panel px-2.5 py-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-ink-primary truncate" title={c.columnName}>
                      {c.columnName}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleCriterionDirection(c.id)}
                      className={`font-mono text-[10px] px-1.5 py-0.5 rounded-[3px] border cursor-pointer ${
                        c.direction === 'benefit'
                          ? 'border-pass/40 text-pass'
                          : 'border-warning/40 text-warning'
                      }`}
                    >
                      {c.direction}
                    </button>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[10px] text-ink-secondary tabular-nums">
                    <input
                      type="range"
                      min={0.05}
                      max={1}
                      step={0.05}
                      value={c.weight}
                      aria-label={`Weight for ${c.columnName}`}
                      onChange={(e) => updateCriterionWeight(c.id, Number(e.target.value))}
                      className="flex-1"
                    />
                    <span className="w-11 text-right text-ink-primary">{(c.weight * 100).toFixed(1)}%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Standardized Confidence & Accuracy Summary Table */}
        <div className="rounded-[4px] border border-hairline bg-canvas/40 overflow-hidden">
          <div className="px-3 py-2 border-b border-hairline flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-[11px] text-ink-primary">
              <span>
                Best Option:{' '}
                <strong className="text-pass">{scoreResult?.winner?.alternative ?? '—'}</strong>
                {scoreResult?.winner ? ` (${scoreResult.winner.activeScore})` : ''}
              </span>
              {analyticsBusy && <Loader2 className="w-3 h-3 animate-spin text-signal" aria-hidden="true" />}
            </div>
            {confidenceBreakdown && (
              <button
                type="button"
                onClick={() => setShowFormula((v) => !v)}
                className="font-mono text-[11px] text-signal hover:underline cursor-pointer tabular-nums"
              >
                Decision Confidence: {confidenceBreakdown.overallPct}% {showFormula ? '▴' : '▾'}
              </button>
            )}
          </div>

          {showFormula && confidenceBreakdown && (
            <div className="px-3 py-2 border-b border-hairline bg-elevated/50 font-mono text-[10px] text-ink-secondary">
              {confidenceBreakdown.formulaText}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-[11px] tabular-nums">
              <thead className="bg-elevated/60 border-b border-hairline text-[10px] uppercase tracking-wider text-ink-secondary">
                <tr>
                  <th className="px-3 py-2">Metric</th>
                  <th className="px-3 py-2">Predicted Output</th>
                  <th className="px-3 py-2">95% Interval</th>
                  <th className="px-3 py-2 text-right">Confidence %</th>
                  <th className="px-3 py-2 text-right">Accuracy %</th>
                  <th className="px-3 py-2 text-right">Error (RMSE / MAPE)</th>
                  <th className="px-3 py-2 text-right">Stability %</th>
                  <th className="px-3 py-2">Method</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                <tr className="text-ink-primary">
                  <td className="px-3 py-2.5 whitespace-nowrap">{predictionReport?.targetColumn || '—'}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{predictionReport?.predictedValue ?? 'N/A'}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-ink-secondary">
                    {predictionReport?.ciLower != null && predictionReport?.ciUpper != null
                      ? `${predictionReport.ciLower} – ${predictionReport.ciUpper}`
                      : 'N/A'}
                  </td>
                  <td className="px-3 py-2.5 text-right text-pass">
                    {confidenceBreakdown ? `${confidenceBreakdown.overallPct}%` : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {predictionReport?.modelAccuracyPct != null ? `${predictionReport.modelAccuracyPct}%` : 'N/A'}
                  </td>
                  <td className="px-3 py-2.5 text-right text-ink-secondary whitespace-nowrap">
                    {predictionReport?.rmse != null
                      ? `${predictionReport.rmse}${predictionReport.mape != null ? ` / ${predictionReport.mape}%` : ''}`
                      : 'N/A'}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {scoreResult ? `${scoreResult.monteCarlo.winnerStabilityPct}%` : '—'}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-ink-secondary">
                    {predictionReport?.method || '—'}
                  </td>
                  <td className={`px-3 py-2.5 whitespace-nowrap ${predictionReport?.status === 'Valid' ? 'text-pass' : 'text-warning'}`}>
                    {predictionReport?.status || 'Pending'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          {predictionReport && (
            <div className="px-3 py-2 border-t border-hairline bg-elevated/30 font-mono text-[10px] text-ink-secondary flex flex-wrap items-center justify-between gap-2 tabular-nums">
              <span>{predictionReport.validationBasis}</span>
              <span>
                {predictionReport.task === 'classification'
                  ? `Precision ${predictionReport.precision ?? 'N/A'} · Recall ${predictionReport.recall ?? 'N/A'} · F1 ${predictionReport.f1 ?? 'N/A'}`
                  : predictionReport.status === 'Valid'
                    ? `R² ${predictionReport.rSquared ?? 'N/A'} · MAE ${predictionReport.mae ?? 'N/A'}${predictionReport.beatsBaseline != null ? ` · ${predictionReport.beatsBaseline ? 'Beats baseline' : 'Matches/below baseline'}` : ''}`
                    : 'No valid target or insufficient history for holdout split'}
              </span>
            </div>
          )}
        </div>

        {/* Human Approval Contract Seal (Real Web Crypto SHA-256) */}
        <div className="rounded-[4px] border border-hairline bg-canvas/40 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-ink-primary">
              <Lock className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
              Human Approval &amp; SHA-256 Contract Seal
            </div>
            <span className="font-mono text-[10px] text-ink-secondary">
              AI &amp; math recommend; only explicit approval seals the decision.
            </span>
          </div>

          {approvedContract ? (
            <div className="rounded-[4px] border border-pass/45 bg-pass/10 p-3 space-y-2 font-mono text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-pass font-semibold">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  Approved Decision: {approvedContract.payload.selectedAlternative} ({approvedContract.id})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyContract()}
                    className="h-7 px-2 rounded-[4px] border border-hairline bg-panel text-[10px] text-ink-primary hover:border-hairline-strong inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" aria-hidden="true" />
                    {copiedDigest ? 'Copied' : 'Copy JSON'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadContract}
                    className="h-7 px-2 rounded-[4px] border border-hairline bg-panel text-[10px] text-ink-primary hover:border-hairline-strong inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" aria-hidden="true" />
                    Download
                  </button>
                </div>
              </div>
              <div className="text-[10px] text-ink-secondary break-all">
                SHA-256: <span className="text-ink-primary">{approvedContract.sha256}</span>
              </div>
              <div className="text-[10px] text-ink-secondary">
                Signed by {approvedContract.payload.approverName} at {new Date(approvedContract.payload.timestamp).toLocaleString()} · {approvedContract.payload.approverNote}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={approverNote}
                onChange={(e) => setApproverNote(e.target.value)}
                placeholder="Approval rationale or sign-off note (optional)..."
                aria-label="Approval rationale"
                className="flex-1 min-w-[220px] h-9 rounded-[4px] bg-canvas border border-hairline px-3 text-xs text-ink-primary placeholder:text-ink-muted"
              />
              <button
                type="button"
                disabled={!scoreResult?.winner}
                onClick={() => void handleApprove()}
                className="h-9 rounded-[4px] inline-flex items-center gap-1.5 px-3.5 border border-pass/60 bg-pass/15 font-display text-xs font-semibold text-pass hover:bg-pass/25 disabled:opacity-40 cursor-pointer transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                Approve &amp; Seal (SHA-256)
              </button>
            </div>
          )}

          {approvalMsg && (
            <div role={approvalMsg.ok ? 'status' : 'alert'} className={`font-mono text-[10px] ${approvalMsg.ok ? 'text-pass' : 'text-critical'}`}>
              {approvalMsg.text}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
