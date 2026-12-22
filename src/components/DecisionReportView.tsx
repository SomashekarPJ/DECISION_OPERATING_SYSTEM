import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  Copy,
  Download,
  FileArchive,
  Loader2,
  Printer,
  ShieldCheck,
  Square,
} from 'lucide-react';
import { FOURTEEN_CHART_DEFS } from './FourteenChartsGrid';
import {
  blobToDataUrl,
  buildChartExplanationsMarkdown,
  buildExecutiveReportHtml,
  exportUniversalZip,
  recordsToCsvString,
  svgElementToPngBlob,
  type ReportChartSection,
  type UniversalZipItem,
} from '../services/svgPngExporter';
import { explainSelectedCharts } from '../services/chartExplainer';
import type { DashboardChartData } from '../services/dashboardChartData';
import type { BriefMessage } from './AiAgentView';
import type { SuccessProbabilityModel } from '../services/decisionBrief';
import type {
  ApprovedDecisionContract,
  CompactDatasetProfile,
  ConfidenceBreakdown,
  DeterministicScoreResult,
  PredictionAccuracyReport,
} from '../types/decisionPipeline';

export interface ExportHistoryEntry {
  id: string;
  label: string;
  format: 'PNG' | 'CSV' | 'ZIP' | 'CONTRACT JSON' | 'REPORT';
  timestamp: string;
  detail: string;
}

interface DecisionReportViewProps {
  datasetName: string;
  records: Record<string, unknown>[];
  chartData: DashboardChartData;
  profile: CompactDatasetProfile | null;
  calculationVersion: string;
  footerStamp: string;
  topSvgRefs: {
    income: React.RefObject<SVGSVGElement | null>;
    growth: React.RefObject<SVGSVGElement | null>;
    expense: React.RefObject<SVGSVGElement | null>;
  };
  chartSvgRefs: Record<string, React.RefObject<SVGSVGElement | null>>;
  selectedChartIds: string[];
  onSetSelectedChartIds: (ids: string[]) => void;
  scoreResult: DeterministicScoreResult | null;
  prediction: PredictionAccuracyReport | null;
  confidence: ConfidenceBreakdown | null;
  successProb: SuccessProbabilityModel | null;
  contracts: ApprovedDecisionContract[];
  latestContract: ApprovedDecisionContract | null;
  messages: BriefMessage[];
  exportHistory: ExportHistoryEntry[];
  onDownloadContract: (c: ApprovedDecisionContract) => void;
  onZipCompleted: (summary: { fileCount: number; byteSize: number; filename: string }) => void;
}

export const DecisionReportView: React.FC<DecisionReportViewProps> = ({
  datasetName,
  records,
  chartData,
  profile,
  calculationVersion,
  footerStamp,
  topSvgRefs,
  chartSvgRefs,
  selectedChartIds,
  onSetSelectedChartIds,
  scoreResult,
  prediction,
  confidence,
  successProb,
  contracts,
  latestContract,
  messages,
  exportHistory,
  onDownloadContract,
  onZipCompleted,
}) => {
  const assistantMessages = messages.filter((m) => m.role === 'assistant');
  const [selectedTopIds, setSelectedTopIds] = useState<string[]>(['income', 'growth', 'expense']);
  const [selectedMsgIds, setSelectedMsgIds] = useState<string[]>(() => assistantMessages.map((m) => m.id));
  const [includeCsv, setIncludeCsv] = useState(true);
  const [includeJsonSummary, setIncludeJsonSummary] = useState(true);
  const [includeHtmlReport, setIncludeHtmlReport] = useState(true);
  const [includeContracts, setIncludeContracts] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ pct: 0, label: '' });
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const toggleIn = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const effectiveSelectedMsgIds = selectedMsgIds.filter((id) => assistantMessages.some((m) => m.id === id));

  const totalAssets =
    selectedTopIds.length +
    selectedChartIds.length +
    (effectiveSelectedMsgIds.length > 0 ? 1 : 0) +
    (includeCsv ? 1 : 0) +
    (includeJsonSummary ? 1 : 0) +
    (includeHtmlReport ? 1 : 0) +
    (includeContracts && contracts.length > 0 ? 1 : 0);

  const handleSelectAll = () => {
    setSelectedTopIds(['income', 'growth', 'expense']);
    onSetSelectedChartIds(FOURTEEN_CHART_DEFS.map((c) => c.id));
    setSelectedMsgIds(assistantMessages.map((m) => m.id));
    setIncludeCsv(true);
    setIncludeJsonSummary(true);
    setIncludeHtmlReport(true);
    setIncludeContracts(true);
  };

  const handleClearAll = () => {
    setSelectedTopIds([]);
    onSetSelectedChartIds([]);
    setSelectedMsgIds([]);
    setIncludeCsv(false);
    setIncludeJsonSummary(false);
    setIncludeHtmlReport(false);
    setIncludeContracts(false);
  };

  const copyHash = async (id: string, sha256: string) => {
    await navigator.clipboard.writeText(sha256);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const selectedExplanations = useMemo(() => {
    const picked: { chartId: string; chartTitle?: string; subtitle?: string }[] = [];
    if (selectedTopIds.includes('income')) picked.push({ chartId: 'top_income', chartTitle: 'Income Area Chart', subtitle: datasetName });
    if (selectedTopIds.includes('growth')) picked.push({ chartId: 'top_growth', chartTitle: 'Growth Bar Chart', subtitle: datasetName });
    if (selectedTopIds.includes('expense')) picked.push({ chartId: 'top_expense', chartTitle: 'Expense Utilization Meters', subtitle: datasetName });
    for (const def of FOURTEEN_CHART_DEFS) {
      if (selectedChartIds.includes(def.id)) {
        picked.push({ chartId: def.id, chartTitle: def.title, subtitle: `${def.subtitle} · ${datasetName}` });
      }
    }
    return explainSelectedCharts({
      chartItems: picked,
      data: chartData,
      profile,
      scoreResult,
      confidence,
    });
  }, [selectedTopIds, selectedChartIds, datasetName, chartData, profile, scoreResult, confidence]);

  const handleDownloadZip = async () => {
    if (totalAssets === 0 || busy) return;
    setBusy(true);
    setError(null);
    const items: UniversalZipItem[] = [];
    const svgChartMeta: {
      chartId: string;
      label: string;
      subtitle: string;
      getSvg: () => SVGSVGElement | null;
    }[] = [];

    if (selectedTopIds.includes('income')) {
      const m = { chartId: 'top_income', label: 'Income Area Chart', subtitle: datasetName, getSvg: () => topSvgRefs.income.current };
      svgChartMeta.push(m);
      items.push({ id: 'top-income', label: m.label, folder: 'charts/overview', type: 'svg-png', getSvg: m.getSvg, subtitle: m.subtitle });
    }
    if (selectedTopIds.includes('growth')) {
      const m = { chartId: 'top_growth', label: 'Growth Bar Chart', subtitle: datasetName, getSvg: () => topSvgRefs.growth.current };
      svgChartMeta.push(m);
      items.push({ id: 'top-growth', label: m.label, folder: 'charts/overview', type: 'svg-png', getSvg: m.getSvg, subtitle: m.subtitle });
    }
    if (selectedTopIds.includes('expense')) {
      const m = { chartId: 'top_expense', label: 'Expense Utilization Meters', subtitle: datasetName, getSvg: () => topSvgRefs.expense.current };
      svgChartMeta.push(m);
      items.push({ id: 'top-expense', label: m.label, folder: 'charts/overview', type: 'svg-png', getSvg: m.getSvg, subtitle: m.subtitle });
    }

    for (const def of FOURTEEN_CHART_DEFS) {
      if (selectedChartIds.includes(def.id)) {
        const m = {
          chartId: def.id,
          label: def.title,
          subtitle: `${def.subtitle} · ${datasetName}`,
          getSvg: () => chartSvgRefs[def.id]?.current ?? null,
        };
        svgChartMeta.push(m);
        items.push({
          id: def.id,
          label: m.label,
          folder: 'charts/suite',
          type: 'svg-png',
          getSvg: m.getSvg,
          subtitle: m.subtitle,
        });
      }
    }

    if (selectedExplanations.length > 0) {
      items.push({
        id: 'chart-explanations',
        label: 'chart-explanations',
        folder: 'reports',
        type: 'md',
        content: buildChartExplanationsMarkdown(selectedExplanations, datasetName),
      });
    }

    if (effectiveSelectedMsgIds.length > 0) {
      const pickedTurns = assistantMessages.filter((m) => effectiveSelectedMsgIds.includes(m.id));
      const transcript = pickedTurns
        .map((m, idx) => {
          const parts = [
            `### Decision Brief #${idx + 1} (${m.timestamp})`,
            m.text,
            m.nextBestDecision ? `Next Best Decision: ${m.nextBestDecision}` : '',
            m.operationalPractices?.length ? `Operational Practices:\n- ${m.operationalPractices.join('\n- ')}` : '',
            m.caveats?.length ? `Caveats: ${m.caveats.join(' · ')}` : '',
            m.verifierNotes ? `Verification: ${m.verifierNotes}` : '',
          ].filter(Boolean);
          return parts.join('\n');
        })
        .join('\n\n---\n\n');
      items.push({ id: 'ai-briefs', label: 'selected-ai-decision-briefs', folder: 'reports', type: 'text', content: transcript });
    }

    if (includeCsv) {
      items.push({ id: 'dataset-csv', label: `${datasetName}-dataset`, folder: 'data', type: 'csv', content: recordsToCsvString(records) });
    }

    if (includeJsonSummary) {
      items.push({
        id: 'summary-json',
        label: 'executive-decision-summary',
        folder: 'reports',
        type: 'json',
        content: JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            datasetName,
            rowCount: records.length,
            calculationVersion,
            scoreResult,
            prediction,
            confidence,
            successProbability: successProb,
            selectedBriefCount: effectiveSelectedMsgIds.length,
            chartExplanations: selectedExplanations,
          },
          null,
          2
        ),
      });
    }

    if (includeHtmlReport) {
      const chartSections: ReportChartSection[] = [];
      for (let i = 0; i < svgChartMeta.length; i++) {
        const meta = svgChartMeta[i];
        const explanation = selectedExplanations[i];
        if (!explanation) continue;
        let pngDataUrl: string | undefined;
        try {
          const svg = meta.getSvg();
          if (svg) {
            const blob = await svgElementToPngBlob(svg, {
              title: meta.label,
              subtitle: meta.subtitle,
              footer: footerStamp,
              scale: 2,
            });
            pngDataUrl = await blobToDataUrl(blob);
          }
        } catch {
          // continue cleanly without embedded PNG if SVG rasterization is unavailable
        }
        chartSections.push({
          title: meta.label,
          subtitle: meta.subtitle,
          pngDataUrl,
          explanation,
        });
      }

      items.push({
        id: 'summary-html',
        label: 'executive-decision-report-printable',
        folder: 'reports',
        type: 'html',
        content: buildExecutiveReportHtml({
          datasetName,
          rowCount: records.length,
          calculationVersion,
          scoreResult,
          prediction,
          confidence,
          latestContract,
          chartSections,
        }),
      });
    }

    if (includeContracts && contracts.length > 0) {
      items.push({
        id: 'contracts-ledger',
        label: 'sealed-sha256-decision-contracts',
        folder: 'governance',
        type: 'json',
        content: JSON.stringify(contracts, null, 2),
      });
    }

    const slug = datasetName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'decisionos';
    const filename = `${slug}-decision-report-${new Date().toISOString().slice(0, 10)}.zip`;
    try {
      const res = await exportUniversalZip(filename, items, footerStamp, (pct, label) => setProgress({ pct, label }));
      onZipCompleted({ ...res, filename });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ZIP export failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-[20px] font-bold text-ink-primary">Decision Report</h1>
          <p className="text-[12.5px] text-ink-muted">Executive summary, custom ZIP builder, sealed SHA-256 contracts, and export audit history</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-card px-3.5 py-2 text-[12.5px] font-semibold text-ink-primary hover:border-accent/40 hover:text-accent whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            Print / Save as PDF
          </button>
          <button
            type="button"
            disabled={totalAssets === 0 || busy}
            onClick={handleDownloadZip}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-accent-hover disabled:opacity-45 whitespace-nowrap"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileArchive className="h-4 w-4" />}
            {busy ? `Packaging ${progress.pct}%…` : `Download Complete Report (ZIP · ${totalAssets})`}
          </button>
        </div>
      </div>

      {/* Executive Summary Card */}
      <div className="dos-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
          <div>
            <h2 className="text-[15px] font-semibold text-ink-primary">Executive Summary — {datasetName}</h2>
            <p className="font-mono text-[11px] text-ink-muted tabular-nums">
              {records.length.toLocaleString()} records · Calculation {calculationVersion} · Method {scoreResult?.method.toUpperCase() || 'TOPSIS'}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold ${
              latestContract && latestContract.payload.calculationVersion === calculationVersion
                ? 'bg-pass-soft text-pass'
                : 'bg-accent-soft text-accent'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {latestContract && latestContract.payload.calculationVersion === calculationVersion ? 'Approved Decision' : 'Recommendation'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-hairline bg-surface-subtle p-3">
            <div className="text-[10.5px] font-semibold uppercase text-ink-muted">Best Alternative</div>
            <div className="mt-1 truncate text-[16px] font-bold text-ink-primary">{scoreResult?.winner?.alternative || 'N/A'}</div>
          </div>
          <div className="rounded-lg border border-hairline bg-surface-subtle p-3">
            <div className="text-[10.5px] font-semibold uppercase text-ink-muted">Confidence Score</div>
            <div className="mt-1 font-mono text-[18px] font-bold text-ink-primary tabular-nums">{confidence ? `${confidence.overallPct}%` : 'N/A'}</div>
          </div>
          <div className="rounded-lg border border-hairline bg-surface-subtle p-3">
            <div className="text-[10.5px] font-semibold uppercase text-ink-muted">Prediction Accuracy</div>
            <div className="mt-1 font-mono text-[18px] font-bold text-ink-primary tabular-nums">{prediction?.modelAccuracyPct != null ? `${prediction.modelAccuracyPct}%` : 'N/A'}</div>
          </div>
          <div className="rounded-lg border border-hairline bg-surface-subtle p-3">
            <div className="text-[10.5px] font-semibold uppercase text-ink-muted">Success Probability</div>
            <div className="mt-1 font-mono text-[18px] font-bold text-ink-primary tabular-nums">{successProb ? `${successProb.pct}%` : 'N/A'}</div>
          </div>
        </div>

        {scoreResult && scoreResult.ranking.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-hairline text-[11px] font-semibold uppercase text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">Rank</th>
                  <th className="py-2 pr-3">Alternative</th>
                  <th className="py-2 pr-3 text-right">Score</th>
                  <th className="py-2 pr-3 text-right">P(#1)</th>
                  <th className="py-2 text-right">MC Range</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {scoreResult.ranking.slice(0, 7).map((r) => (
                  <tr key={r.alternative}>
                    <td className="py-2 pr-3 font-mono font-semibold text-accent tabular-nums">#{r.rank}</td>
                    <td className="py-2 pr-3 font-semibold text-ink-primary">{r.alternative}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">{r.activeScore.toFixed(4)}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">{r.rank1ProbabilityPct.toFixed(1)}%</td>
                    <td className="py-2 text-right font-mono text-ink-muted tabular-nums">{r.mcMin.toFixed(3)} – {r.mcMax.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Custom Report Builder */}
      <div className="dos-card p-5 space-y-5 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-ink-primary">Custom Report Builder</h2>
            <p className="text-[12px] text-ink-muted">Select exact AI briefs, rendered 2× PNG charts, CSVs, and governance records to bundle in your ZIP</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleSelectAll} className="rounded-lg border border-hairline px-2.5 py-1 text-[12px] font-medium text-ink-primary hover:bg-surface-subtle">Select All</button>
            <button type="button" onClick={handleClearAll} className="rounded-lg border border-hairline px-2.5 py-1 text-[12px] font-medium text-ink-secondary hover:bg-surface-subtle">Clear</button>
          </div>
        </div>

        {/* 1. AI Agent Briefs selection */}
        <div>
          <h3 className="mb-2 text-[11.5px] font-semibold uppercase tracking-wider text-ink-muted">AI Agent Discussion &amp; Decision Briefs ({effectiveSelectedMsgIds.length}/{assistantMessages.length})</h3>
          {assistantMessages.length === 0 ? (
            <p className="rounded-lg border border-dashed border-hairline bg-surface-subtle px-3 py-2.5 text-[12px] text-ink-muted">No AI Agent responses recorded yet. Ask a question in AI Agent or the bottom-right assistant to include individual briefs.</p>
          ) : (
            <div className="space-y-1.5">
              {assistantMessages.map((m, idx) => {
                const active = effectiveSelectedMsgIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleIn(effectiveSelectedMsgIds, m.id, setSelectedMsgIds)}
                    className={`flex w-full items-start gap-2.5 rounded-lg border px-3 py-2 text-left text-[12px] ${
                      active ? 'border-accent/50 bg-accent-soft/40 text-ink-primary' : 'border-hairline text-ink-secondary hover:bg-surface-subtle'
                    }`}
                  >
                    {active ? <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> : <Square className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />}
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-ink-primary">Brief #{idx + 1} · {m.timestamp}</div>
                      <div className="truncate text-ink-secondary">{m.text}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. Rendered Charts selection */}
        <div>
          <h3 className="mb-2 text-[11.5px] font-semibold uppercase tracking-wider text-ink-muted">Overview &amp; Suite Charts (Exact 2× PNG · {selectedTopIds.length + selectedChartIds.length}/17)</h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 mb-2">
            {[
              { id: 'income', label: 'Income Area Chart' },
              { id: 'growth', label: 'Growth Bar Chart' },
              { id: 'expense', label: 'Expense Utilization Meters' },
            ].map((t) => {
              const active = selectedTopIds.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => toggleIn(selectedTopIds, t.id, setSelectedTopIds)}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-left text-[12px] font-medium ${
                    active ? 'border-accent/50 bg-accent-soft/40 text-ink-primary' : 'border-hairline text-ink-secondary hover:bg-surface-subtle'
                  }`}
                >
                  {active ? <CheckSquare className="h-3.5 w-3.5 shrink-0 text-accent" /> : <Square className="h-3.5 w-3.5 shrink-0 text-ink-muted" />}
                  {t.label}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {FOURTEEN_CHART_DEFS.map((c) => {
              const active = selectedChartIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    onSetSelectedChartIds(active ? selectedChartIds.filter((id) => id !== c.id) : [...selectedChartIds, c.id])
                  }
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[12px] ${
                    active ? 'border-accent/50 bg-accent-soft/40 text-ink-primary' : 'border-hairline text-ink-secondary hover:bg-surface-subtle'
                  }`}
                >
                  {active ? <CheckSquare className="h-3.5 w-3.5 shrink-0 text-accent" /> : <Square className="h-3.5 w-3.5 shrink-0 text-ink-muted" />}
                  <span className="truncate">{c.title}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Data, Summary & Contract */}
        <div>
          <h3 className="mb-2 text-[11.5px] font-semibold uppercase tracking-wider text-ink-muted">Datasets, Summaries &amp; Governance</h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {[
              { label: 'Underlying Dataset (CSV)', checked: includeCsv, set: setIncludeCsv },
              { label: 'Scoring & Accuracy Summary (JSON)', checked: includeJsonSummary, set: setIncludeJsonSummary },
              { label: 'Formatted Executive Report (HTML / Printable PDF)', checked: includeHtmlReport, set: setIncludeHtmlReport },
              { label: `Sealed SHA-256 Decision Contracts (${contracts.length})`, checked: includeContracts, set: setIncludeContracts },
            ].map((o) => (
              <button
                key={o.label}
                type="button"
                onClick={() => o.set(!o.checked)}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-[12px] font-medium ${
                  o.checked ? 'border-accent/50 bg-accent-soft/40 text-ink-primary' : 'border-hairline text-ink-secondary hover:bg-surface-subtle'
                }`}
              >
                {o.checked ? <CheckSquare className="h-4 w-4 shrink-0 text-accent" /> : <Square className="h-4 w-4 shrink-0 text-ink-muted" />}
                {o.label}
              </button>
            ))}
          </div>
        </div>

        {busy && (
          <div className="rounded-lg border border-hairline bg-surface-subtle p-3">
            <div className="mb-1 flex items-center justify-between text-[12px]">
              <span className="text-ink-secondary">{progress.label}</span>
              <span className="font-mono font-semibold text-ink-primary tabular-nums">{progress.pct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-hairline">
              <div className="h-full bg-accent transition-all duration-150" style={{ width: `${progress.pct}%` }} />
            </div>
          </div>
        )}
        {error && <div className="rounded-lg border border-risk/30 bg-risk-soft px-3 py-2 text-[12px] text-risk">{error}</div>}
      </div>

      {/* Print-only Chart Explanations so Print / Save as PDF captures plain-English commentary alongside summary */}
      {selectedExplanations.length > 0 && (
        <div className="hidden print:block dos-card p-5 space-y-3">
          <h2 className="text-[15px] font-semibold text-ink-primary">Selected Chart Explanations</h2>
          <div className="space-y-3">
            {selectedExplanations.map((exp) => (
              <div key={exp.chartId} className="rounded-lg border border-hairline p-3 space-y-1">
                <div className="text-[13.5px] font-bold text-ink-primary">
                  {exp.chartTitle} <span className="font-normal text-ink-muted">({exp.chartKindLabel})</span>
                </div>
                <p className="text-[12px] text-ink-secondary">{exp.whatItShows}</p>
                <p className="text-[12px] font-medium text-ink-primary">{exp.decisionTakeaway}</p>
                <div className="text-[11px] font-mono text-ink-muted">
                  {exp.keyNumbers.map((k) => `${k.label}: ${k.value}`).join(' · ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sealed SHA-256 Decision Contracts (relocated from old Archive) */}
      <div className="dos-card p-5 space-y-3">
        <h2 className="text-[15px] font-semibold text-ink-primary">Sealed SHA-256 Decision Contracts ({contracts.length})</h2>
        {contracts.length === 0 ? (
          <p className="text-[12.5px] text-ink-muted">No contracts sealed yet. Approve &amp; seal a decision in the AI Agent view to lock its cryptographic digest here.</p>
        ) : (
          <div className="space-y-2.5">
            {contracts.map((c) => (
              <div key={c.id} className="rounded-lg border border-hairline bg-surface-subtle p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-pass-soft px-2 py-0.5 text-[10.5px] font-semibold text-pass">
                      <CheckCircle2 className="h-3 w-3" /> Approved Decision
                    </span>
                    <span className="font-mono text-[12.5px] font-bold text-ink-primary">{c.id}</span>
                    <span className="text-[11.5px] text-ink-muted">· {c.payload.selectedAlternative} ({c.payload.calculationVersion})</span>
                  </div>
                  <div className="flex items-center gap-1.5 no-print">
                    <button type="button" onClick={() => copyHash(c.id, c.sha256)} className="inline-flex items-center gap-1 rounded-md border border-hairline bg-card px-2 py-1 text-[11px] font-medium text-ink-secondary hover:text-accent">
                      <Copy className="h-3 w-3" /> {copiedId === c.id ? 'Copied' : 'Copy SHA-256'}
                    </button>
                    <button type="button" onClick={() => onDownloadContract(c)} className="inline-flex items-center gap-1 rounded-md border border-hairline bg-card px-2 py-1 text-[11px] font-medium text-ink-primary hover:text-accent">
                      <Download className="h-3 w-3" /> JSON
                    </button>
                  </div>
                </div>
                <div className="truncate font-mono text-[11px] text-ink-muted">{c.sha256}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Export Audit History (relocated from old Send) */}
      <div className="dos-card overflow-x-auto no-print">
        <div className="border-b border-hairline px-5 py-3">
          <h2 className="text-[14px] font-semibold text-ink-primary">Export Audit History</h2>
        </div>
        <table className="w-full text-left text-[12.5px]">
          <thead className="border-b border-hairline bg-surface-subtle text-[10.5px] font-semibold uppercase text-ink-muted">
            <tr>
              <th className="px-5 py-2.5">Asset</th>
              <th className="px-5 py-2.5">Format</th>
              <th className="px-5 py-2.5">Detail</th>
              <th className="px-5 py-2.5 text-right">Time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {exportHistory.length === 0 ? (
              <tr><td colSpan={4} className="px-5 py-6 text-center text-ink-muted">No exports logged in this session yet.</td></tr>
            ) : (
              exportHistory.map((h) => (
                <tr key={h.id}>
                  <td className="px-5 py-2.5 font-semibold text-ink-primary">{h.label}</td>
                  <td className="px-5 py-2.5 font-mono text-[11px] font-semibold text-accent">{h.format}</td>
                  <td className="px-5 py-2.5 text-ink-secondary">{h.detail}</td>
                  <td className="px-5 py-2.5 text-right font-mono text-[11px] text-ink-muted tabular-nums">{h.timestamp}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
