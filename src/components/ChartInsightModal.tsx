import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  Download,
  Eye,
  Loader2,
  MessageSquare,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import type { ChartExplanation } from '../services/chartExplainer';
import { downloadSvgChartAsPng } from '../services/svgPngExporter';
import type {
  CompactDatasetProfile,
  ConfidenceBreakdown,
  DeterministicScoreResult,
} from '../types/decisionPipeline';

interface ChartInsightModalProps {
  open: boolean;
  onClose: () => void;
  explanation: ChartExplanation | null;
  svgEl: SVGSVGElement | null;
  footerStamp: string;
  sessionId: string;
  profile: CompactDatasetProfile | null;
  scoreResult: DeterministicScoreResult | null;
  confidence: ConfidenceBreakdown | null;
  onAskAdvisor: (prompt: string) => void;
  onExportLogged?: (label: string, format: 'PNG') => void;
}

export const ChartInsightModal: React.FC<ChartInsightModalProps> = ({
  open,
  onClose,
  explanation,
  svgEl,
  footerStamp,
  sessionId,
  profile,
  scoreResult,
  confidence,
  onAskAdvisor,
  onExportLogged,
}) => {
  const [svgPreviewUrl, setSvgPreviewUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiDeepDive, setAiDeepDive] = useState<string | null>(null);
  const [aiNote, setAiNote] = useState<string | null>(null);

  // Reset AI commentary state whenever the inspected chart changes
  useEffect(() => {
    setAiDeepDive(null);
    setAiNote(null);
    setAiLoading(false);
  }, [explanation?.chartId, open]);

  // Serialize exact SVG clone into a crisp, CSP-safe Blob URL preview
  useEffect(() => {
    if (!open || !svgEl) {
      setSvgPreviewUrl(null);
      return;
    }
    const vb = svgEl.viewBox.baseVal;
    const w = vb && vb.width > 0 ? vb.width : svgEl.getBoundingClientRect().width || 480;
    const h = vb && vb.height > 0 ? vb.height : svgEl.getBoundingClientRect().height || 260;

    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(w));
    clone.setAttribute('height', String(h));
    if (!clone.getAttribute('viewBox')) {
      clone.setAttribute('viewBox', `0 0 ${w} ${h}`);
    }
    const serialized = new XMLSerializer().serializeToString(clone);
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    setSvgPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [open, svgEl, explanation?.chartId]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const statsSummaryLine = useMemo(() => {
    if (!explanation) return '';
    return explanation.keyNumbers.map((k) => `${k.label}: ${k.value}`).join(' | ');
  }, [explanation]);

  if (!open || !explanation) return null;

  const handleDownloadPng = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!svgEl || downloading) return;
    setDownloading(true);
    try {
      await downloadSvgChartAsPng(svgEl, `decisionos-${explanation.chartId}`, {
        title: explanation.chartTitle,
        subtitle: explanation.subtitle,
        footer: footerStamp,
      });
      onExportLogged?.(explanation.chartTitle, 'PNG');
    } catch {
      // ignore cancelled export
    } finally {
      setDownloading(false);
    }
  };

  const handleFetchDeepDive = async () => {
    if (aiLoading) return;
    setAiLoading(true);
    setAiNote(null);
    try {
      const prompt = [
        `Provide a concise 2-3 sentence plain-English executive business takeaway for the "${explanation.chartTitle}" (${explanation.chartKindLabel}) chart.`,
        `Use ONLY these exact plotted metrics (never invent numbers): ${statsSummaryLine}.`,
        `Deterministic takeaway: ${explanation.decisionTakeaway}`,
      ].join(' ');

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          message: prompt,
          profile,
          scoreResult,
          confidence,
          history: [],
        }),
      });

      const payload = await res.json();
      if (!res.ok) {
        setAiNote('AI deeper commentary is currently unavailable; the grounded numbers above remain active.');
        return;
      }

      const textParts = [payload?.narrative, payload?.nextBestDecision ? `Recommended step: ${payload.nextBestDecision}` : '']
        .filter(Boolean)
        .join(' ');
      setAiDeepDive(textParts || explanation.decisionTakeaway);
      if (payload?.degraded) {
        setAiNote('Displayed using deterministic fallback because external AI quota is cooling down.');
      }
    } catch {
      setAiNote('AI deeper commentary is currently unavailable; the grounded numbers above remain active.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-primary/40 p-3 sm:p-6 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chart-insight-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-hairline bg-canvas shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-hairline bg-card px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">
                {explanation.chartKindLabel}
              </span>
              <span className="font-mono text-[11px] text-ink-muted">Chart Inspector</span>
            </div>
            <h2 id="chart-insight-modal-title" className="mt-1 truncate text-[18px] font-bold text-ink-primary">
              {explanation.chartTitle}
            </h2>
            <p className="truncate text-[12.5px] text-ink-muted">{explanation.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chart explanation"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-hairline bg-surface-subtle text-ink-secondary transition-colors hover:border-accent/40 hover:text-ink-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body: Large Crisp Chart Preview + 5 Plain-English Sections */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 sm:p-5 lg:grid-cols-12">
          {/* Left Column: Crisp Exact SVG Preview & Quick Export */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <div className="dos-card flex flex-col p-4">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-ink-muted">
                  <Eye className="h-3.5 w-3.5 text-accent" />
                  Live Chart Preview
                </span>
                {svgEl && (
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    disabled={downloading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface-subtle px-2.5 py-1 text-[11.5px] font-semibold text-ink-secondary transition-colors hover:border-accent/40 hover:text-accent disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {downloading ? 'Saving…' : 'Download 2× PNG'}
                  </button>
                )}
              </div>
              <div className="flex min-h-[220px] items-center justify-center rounded-lg border border-hairline bg-card p-3">
                {svgPreviewUrl ? (
                  <img
                    src={svgPreviewUrl}
                    alt={`${explanation.chartTitle} preview`}
                    className="h-auto w-full max-h-[300px] object-contain"
                  />
                ) : (
                  <span className="text-[12px] text-ink-muted">Preview rendered from live chart metrics</span>
                )}
              </div>
            </div>

            {/* Section 3: Key Numbers Found in This Chart (100% Grounded) */}
            <div className="dos-card p-4 space-y-2.5">
              <div className="text-[11.5px] font-semibold uppercase tracking-wider text-ink-muted">
                Key Numbers Found in This Chart
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                {explanation.keyNumbers.map((stat) => (
                  <div
                    key={stat.label}
                    className="flex items-baseline justify-between gap-3 rounded-lg border border-hairline bg-surface-subtle px-3 py-2"
                  >
                    <span className="text-[12px] text-ink-secondary">{stat.label}</span>
                    <span className="font-mono text-[12.5px] font-bold text-ink-primary tabular-nums text-right">
                      {stat.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Plain-English Breakdown + Advisor Trigger */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            {/* 1. What This Chart Is Showing */}
            <div className="dos-card p-4 space-y-1.5">
              <h3 className="inline-flex items-center gap-1.5 text-[13px] font-bold text-ink-primary">
                <BookOpen className="h-4 w-4 text-accent" />
                What This Chart Is Showing
              </h3>
              <p className="text-[13.5px] leading-relaxed text-ink-secondary">
                {explanation.whatItShows}
              </p>
            </div>

            {/* 2. How To Read It at a Glance */}
            <div className="dos-card p-4 space-y-1.5">
              <h3 className="inline-flex items-center gap-1.5 text-[13px] font-bold text-ink-primary">
                <Compass className="h-4 w-4 text-accent" />
                How To Read It at a Glance
              </h3>
              <p className="text-[13.5px] leading-relaxed text-ink-secondary">
                {explanation.howToRead}
              </p>
            </div>

            {/* 4. What This Means for Your Decision */}
            <div className="dos-card p-4 space-y-2.5">
              <h3 className="inline-flex items-center gap-1.5 text-[13px] font-bold text-ink-primary">
                <Target className="h-4 w-4 text-accent" />
                What This Means for Your Decision
              </h3>
              <p className="text-[13.5px] leading-relaxed text-ink-primary font-medium">
                {explanation.decisionTakeaway}
              </p>
              <div className="space-y-1.5 border-t border-hairline pt-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Recommended Next Steps
                </div>
                <ul className="space-y-1.5">
                  {explanation.nextSteps.map((step, i) => (
                    <li key={i} className="flex items-start gap-2 text-[13px] text-ink-secondary">
                      <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded bg-accent-soft font-mono text-[10px] font-bold text-accent">
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* 5. Optional Deeper Business Takeaway + Ask Advisor */}
            <div className="dos-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-primary">
                  <Sparkles className="h-4 w-4 text-accent" />
                  Optional AI Business Takeaway
                </div>
                <button
                  type="button"
                  onClick={handleFetchDeepDive}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface-subtle px-2.5 py-1.5 text-[12px] font-semibold text-ink-primary transition-colors hover:border-accent/40 hover:text-accent disabled:opacity-50"
                >
                  {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-accent" />}
                  {aiLoading ? 'Analyzing chart…' : aiDeepDive ? 'Refresh AI Takeaway' : 'Generate AI Takeaway'}
                </button>
              </div>

              {aiDeepDive && (
                <div className="rounded-lg border border-accent/20 bg-accent-soft/30 px-3.5 py-2.5 text-[13px] leading-relaxed text-ink-primary">
                  {aiDeepDive}
                </div>
              )}
              {aiNote && (
                <p className="text-[11.5px] text-ink-muted">{aiNote}</p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
                <span className="text-[11.5px] text-ink-muted">
                  Want scenario advice tailored to these exact numbers?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAskAdvisor(explanation.advisorPrompt);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-[12.5px] font-semibold text-white transition-colors hover:bg-accent-hover whitespace-nowrap"
                >
                  <MessageSquare className="h-4 w-4" />
                  Ask Decision Advisor About This Chart
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
