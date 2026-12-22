import React, { useMemo } from 'react';
import { ArrowUpRight, ArrowDownRight, Download, History, Info } from 'lucide-react';
import type { DashboardChartData } from '../services/dashboardChartData';
import { CHART_PALETTE } from '../services/dashboardChartData';
import { downloadSvgChartAsPng } from '../services/svgPngExporter';

const SVG_FONT = "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";
const SVG_MONO = "'IBM Plex Mono', ui-monospace, monospace";

function fmtMoney(v: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(v);
}

function fmtShortMoney(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `$${Math.round(v / 1_000)}K`;
  return `$${Math.round(v)}`;
}

interface TopRowVisualsProps {
  data: DashboardChartData;
  footerStamp: string;
  incomeSvgRef: React.RefObject<SVGSVGElement | null>;
  growthSvgRef: React.RefObject<SVGSVGElement | null>;
  expenseSvgRef: React.RefObject<SVGSVGElement | null>;
  onOpenHistory: () => void;
  onExportLogged?: (label: string, format: 'PNG' | 'CSV') => void;
  onSelectRankedItem?: (name: string) => void;
  onExplainChart?: (chartId: 'top_income' | 'top_growth' | 'top_expense') => void;
}

export const TopRowVisuals: React.FC<TopRowVisualsProps> = ({
  data,
  footerStamp,
  incomeSvgRef,
  growthSvgRef,
  expenseSvgRef,
  onOpenHistory,
  onExportLogged,
  onSelectRankedItem,
  onExplainChart,
}) => {
  // Income area geometry
  const incomeGeom = useMemo(() => {
    const W = 680;
    const H = 216;
    const padL = 52;
    const padR = 16;
    const padT = 14;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const pts = data.periodSeries;
    const maxV = Math.max(1, ...pts.map((p) => p.income));
    const minV = 0;
    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
      v: minV + t * (maxV - minV),
      y: padT + plotH - t * plotH,
    }));
    const coords = pts.map((p, i) => ({
      x: padL + (pts.length > 1 ? (i / (pts.length - 1)) * plotW : plotW / 2),
      y: padT + plotH - ((p.income - minV) / Math.max(1, maxV - minV)) * plotH,
      label: p.label,
      value: p.income,
    }));
    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const areaPath =
      coords.length > 0
        ? `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`
        : '';
    return { W, H, padL, padR, padT, padB, plotH, yTicks, coords, linePath, areaPath };
  }, [data.periodSeries]);

  // Growth bar geometry
  const growthGeom = useMemo(() => {
    const W = 340;
    const H = 190;
    const padL = 36;
    const padR = 10;
    const padT = 14;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const pts = data.periodSeries;
    const vals = pts.map((p) => p.growthPct);
    const maxV = Math.max(10, ...vals);
    const minV = Math.min(0, ...vals);
    const range = Math.max(1, maxV - minV);
    const zeroY = padT + plotH - ((0 - minV) / range) * plotH;
    const step = plotW / Math.max(1, pts.length);
    const barW = Math.max(6, Math.min(18, step * 0.58));
    return { W, H, padL, padR, padT, padB, plotH, minV, maxV, range, zeroY, step, barW, pts };
  }, [data.periodSeries]);

  const handleDownload = async (ref: React.RefObject<SVGSVGElement | null>, id: string, title: string, subtitle: string) => {
    if (!ref.current) return;
    await downloadSvgChartAsPng(ref.current, `decisionos-${id}`, { title, subtitle, footer: footerStamp });
    onExportLogged?.(title, 'PNG');
  };

  return (
    <div className="space-y-4">
      {/* Row 1: Income (~68%) + Balance (~32%) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="dos-card p-5 lg:col-span-8 flex flex-col">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-ink-primary">Income</h2>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="font-mono text-[26px] font-bold leading-none text-ink-primary tabular-nums">
                  {fmtMoney(data.totals.income)}
                </span>
                <span className="text-[12px] text-ink-muted">
                  across {data.periodSeries.length} periods · {data.sourceColumns.incomeCol}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 no-print shrink-0">
              {onExplainChart && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onExplainChart('top_income');
                  }}
                  title="Explain Income chart in plain English"
                  aria-label="Explain Income chart"
                  className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-surface-subtle px-2.5 py-1.5 text-[12px] font-medium text-ink-secondary transition-colors hover:border-accent/40 hover:text-accent whitespace-nowrap shrink-0"
                >
                  <Info className="h-3.5 w-3.5" />
                  Explain
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDownload(incomeSvgRef, 'income-area', 'Income', `Cumulative ${data.sourceColumns.incomeCol} over ${data.periodSeries.length} periods`);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface-subtle px-2.5 py-1.5 text-[12px] font-medium text-ink-secondary transition-colors hover:border-accent/40 hover:text-accent whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                PNG
              </button>
            </div>
          </div>

          <div
            className={`w-full overflow-hidden ${
              onExplainChart ? 'cursor-pointer rounded-lg transition-opacity hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-accent/40' : ''
            }`}
            onClick={onExplainChart ? () => onExplainChart('top_income') : undefined}
            onKeyDown={
              onExplainChart
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onExplainChart('top_income');
                    }
                  }
                : undefined
            }
            role={onExplainChart ? 'button' : undefined}
            tabIndex={onExplainChart ? 0 : undefined}
            title={onExplainChart ? 'Click chart to explain Income Trend' : undefined}
          >
            <svg
              ref={incomeSvgRef}
              viewBox={`0 0 ${incomeGeom.W} ${incomeGeom.H}`}
              className="h-auto w-full block"
              role="img"
              aria-label="Income area chart"
              style={{ fontFamily: SVG_FONT }}
            >
              <rect x="0" y="0" width={incomeGeom.W} height={incomeGeom.H} fill="#FFFFFF" />
              {incomeGeom.yTicks.map((t, idx) => (
                <g key={idx}>
                  <line
                    x1={incomeGeom.padL}
                    x2={incomeGeom.W - incomeGeom.padR}
                    y1={t.y}
                    y2={t.y}
                    stroke="#E2E8F0"
                    strokeWidth="1"
                  />
                  <text
                    x={incomeGeom.padL - 8}
                    y={t.y + 4}
                    textAnchor="end"
                    fill="#627D98"
                    fontSize="10"
                    fontFamily={SVG_MONO}
                  >
                    {fmtShortMoney(t.v)}
                  </text>
                </g>
              ))}
              {incomeGeom.areaPath && (
                <path d={incomeGeom.areaPath} fill="#DCEAFE" opacity="0.92" />
              )}
              {incomeGeom.linePath && (
                <path
                  d={incomeGeom.linePath}
                  fill="none"
                  stroke="#2B7DE9"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}
              {incomeGeom.coords.map((c, idx) => (
                <g key={idx}>
                  <circle cx={c.x} cy={c.y} r="3" fill="#FFFFFF" stroke="#2B7DE9" strokeWidth="1.8">
                    <title>{`${c.label}: ${fmtMoney(c.value)}`}</title>
                  </circle>
                  {(idx % Math.max(1, Math.ceil(incomeGeom.coords.length / 8)) === 0 || idx === incomeGeom.coords.length - 1) && (
                    <text
                      x={c.x}
                      y={incomeGeom.H - 9}
                      textAnchor="middle"
                      fill="#627D98"
                      fontSize="10"
                      fontFamily={SVG_MONO}
                    >
                      {c.label}
                    </text>
                  )}
                </g>
              ))}
            </svg>
          </div>
        </div>

        <div className="dos-card p-5 lg:col-span-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-ink-primary">Balance</h2>
              <span className="text-[12px] font-medium text-pass inline-flex items-center gap-0.5">
                {data.totals.growthLatestPct >= 0 ? (
                  <ArrowUpRight className="h-3.5 w-3.5" />
                ) : (
                  <ArrowDownRight className="h-3.5 w-3.5 text-risk" />
                )}
                <span className={data.totals.growthLatestPct >= 0 ? 'text-pass font-mono tabular-nums' : 'text-risk font-mono tabular-nums'}>
                  {data.totals.growthLatestPct >= 0 ? '+' : ''}{data.totals.growthLatestPct}%
                </span>
              </span>
            </div>
            <p className="mt-4 font-mono text-[32px] font-bold tracking-tight text-ink-primary tabular-nums leading-tight">
              {fmtMoney(data.totals.balance)}
            </p>
            <p className="mt-1.5 text-[12px] text-ink-muted">
              Cumulative net treasury position across {data.totals.rowCount.toLocaleString()} records
            </p>

            <div className="mt-5 space-y-2.5 border-t border-hairline pt-4">
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-ink-secondary">Total Inflow</span>
                <span className="font-mono font-semibold text-ink-primary tabular-nums">{fmtMoney(data.totals.income)}</span>
              </div>
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-ink-secondary">Total Outflow</span>
                <span className="font-mono font-semibold text-ink-secondary tabular-nums">{fmtMoney(data.totals.expense)}</span>
              </div>
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-ink-secondary">Operating Margin</span>
                <span className="font-mono font-semibold text-pass tabular-nums">
                  {data.totals.income > 0 ? `${(((data.totals.income - data.totals.expense) / data.totals.income) * 100).toFixed(1)}%` : '0.0%'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenHistory}
            className="no-print mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-accent-hover whitespace-nowrap"
          >
            <History className="h-4 w-4" />
            See history
          </button>
        </div>
      </div>

      {/* Row 2: Growth | Expense (3 circular meters: 80 / 75 / 50) | Most viewed item */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Growth Bar Chart */}
        <div className="dos-card p-5 flex flex-col">
          <div className="mb-2 flex items-start justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-semibold text-ink-primary">Growth</h3>
              <p className="mt-0.5 font-mono text-[18px] font-bold text-ink-primary tabular-nums">
                {data.totals.growthAvgPct >= 0 ? '+' : ''}{data.totals.growthAvgPct}%
                <span className="ml-1.5 font-sans text-[11px] font-normal text-ink-muted">avg period</span>
              </p>
            </div>
            <div className="flex items-center gap-1 no-print shrink-0">
              {onExplainChart && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onExplainChart('top_growth');
                  }}
                  title="Explain Growth chart in plain English"
                  aria-label="Explain Growth chart"
                  className="inline-flex h-7 items-center gap-1 rounded-lg px-1.5 text-[11px] font-medium text-ink-muted hover:bg-surface-subtle hover:text-accent shrink-0"
                >
                  <Info className="h-3.5 w-3.5" />
                  <span>Explain</span>
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDownload(growthSvgRef, 'growth-bars', 'Growth', `Average period growth ${data.totals.growthAvgPct}%`);
                }}
                aria-label="Download Growth PNG"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-accent shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div
            className={`flex-1 flex items-center ${
              onExplainChart ? 'cursor-pointer rounded-lg transition-opacity hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-accent/40' : ''
            }`}
            onClick={onExplainChart ? () => onExplainChart('top_growth') : undefined}
            onKeyDown={
              onExplainChart
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onExplainChart('top_growth');
                    }
                  }
                : undefined
            }
            role={onExplainChart ? 'button' : undefined}
            tabIndex={onExplainChart ? 0 : undefined}
            title={onExplainChart ? 'Click chart to explain Growth' : undefined}
          >
            <svg
              ref={growthSvgRef}
              viewBox={`0 0 ${growthGeom.W} ${growthGeom.H}`}
              className="h-auto w-full block"
              role="img"
              aria-label="Growth vertical bar chart"
              style={{ fontFamily: SVG_FONT }}
            >
            <rect x="0" y="0" width={growthGeom.W} height={growthGeom.H} fill="#FFFFFF" />
            {[growthGeom.minV, 0, growthGeom.maxV].filter((v, i, a) => a.indexOf(v) === i).map((val, i) => {
              const y = growthGeom.padT + growthGeom.plotH - ((val - growthGeom.minV) / growthGeom.range) * growthGeom.plotH;
              return (
                <g key={i}>
                  <line x1={growthGeom.padL} x2={growthGeom.W - growthGeom.padR} y1={y} y2={y} stroke={val === 0 ? '#CBD5E1' : '#E2E8F0'} strokeWidth="1" />
                  <text x={growthGeom.padL - 6} y={y + 3.5} textAnchor="end" fontSize="9.5" fill="#627D98" fontFamily={SVG_MONO}>
                    {Math.round(val)}%
                  </text>
                </g>
              );
            })}
            {growthGeom.pts.map((p, idx) => {
              const x = growthGeom.padL + idx * growthGeom.step + (growthGeom.step - growthGeom.barW) / 2;
              const valY = growthGeom.padT + growthGeom.plotH - ((p.growthPct - growthGeom.minV) / growthGeom.range) * growthGeom.plotH;
              const y = Math.min(valY, growthGeom.zeroY);
              const h = Math.max(2, Math.abs(growthGeom.zeroY - valY));
              return (
                <g key={idx}>
                  <rect
                    x={x}
                    y={y}
                    width={growthGeom.barW}
                    height={h}
                    rx="3"
                    fill={p.growthPct >= 0 ? CHART_PALETTE.blue : CHART_PALETTE.orange}
                  >
                    <title>{`${p.label}: ${p.growthPct}%`}</title>
                  </rect>
                  {idx % Math.max(1, Math.ceil(growthGeom.pts.length / 6)) === 0 && (
                    <text
                      x={x + growthGeom.barW / 2}
                      y={growthGeom.H - 8}
                      textAnchor="middle"
                      fontSize="9"
                      fill="#627D98"
                      fontFamily={SVG_MONO}
                    >
                      {p.label.slice(-2)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          </div>
        </div>

        {/* Expense: 3 Circular Progress Meters (80 / 75 / 50 dynamic) */}
        <div className="dos-card p-5 flex flex-col">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-semibold text-ink-primary">Expense</h3>
              <p className="mt-0.5 text-[11px] text-ink-muted">Top 3 operating budget utilization ratios</p>
            </div>
            <div className="flex items-center gap-1 no-print shrink-0">
              {onExplainChart && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onExplainChart('top_expense');
                  }}
                  title="Explain Expense chart in plain English"
                  aria-label="Explain Expense chart"
                  className="inline-flex h-7 items-center gap-1 rounded-lg px-1.5 text-[11px] font-medium text-ink-muted hover:bg-surface-subtle hover:text-accent shrink-0"
                >
                  <Info className="h-3.5 w-3.5" />
                  <span>Explain</span>
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDownload(expenseSvgRef, 'expense-meters', 'Expense Utilization', 'Top 3 expense budget ratios');
                }}
                aria-label="Download Expense PNG"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-accent shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div
            className={`flex-1 flex items-center justify-center ${
              onExplainChart ? 'cursor-pointer rounded-lg transition-opacity hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-accent/40' : ''
            }`}
            onClick={onExplainChart ? () => onExplainChart('top_expense') : undefined}
            onKeyDown={
              onExplainChart
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onExplainChart('top_expense');
                    }
                  }
                : undefined
            }
            role={onExplainChart ? 'button' : undefined}
            tabIndex={onExplainChart ? 0 : undefined}
            title={onExplainChart ? 'Click chart to explain Expense Utilization' : undefined}
          >
            <svg
              ref={expenseSvgRef}
              viewBox="0 0 360 176"
              className="h-auto w-full block"
              role="img"
              aria-label="Expense circular utilization meters"
              style={{ fontFamily: SVG_FONT }}
            >
              <rect x="0" y="0" width="360" height="176" fill="#FFFFFF" />
              {data.expenseMeters.slice(0, 3).map((m, idx) => {
                const cx = 62 + idx * 118;
                const cy = 72;
                const r = 42;
                const circ = 2 * Math.PI * r;
                const offset = circ * (1 - Math.max(0, Math.min(100, m.pct)) / 100);
                return (
                  <g key={m.id}>
                    <circle cx={cx} cy={cy} r={r} fill="none" stroke="#E2E8F0" strokeWidth="9" />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill="none"
                      stroke={m.color}
                      strokeWidth="9"
                      strokeLinecap="round"
                      strokeDasharray={circ.toFixed(2)}
                      strokeDashoffset={offset.toFixed(2)}
                      transform={`rotate(-90 ${cx} ${cy})`}
                    />
                    <text
                      x={cx}
                      y={cy + 6}
                      textAnchor="middle"
                      fontSize="19"
                      fontWeight="700"
                      fill="#102A43"
                      fontFamily={SVG_MONO}
                    >
                      {m.pct}
                    </text>
                    <text x={cx} y="136" textAnchor="middle" fontSize="11.5" fontWeight="600" fill="#102A43">
                      {m.label}
                    </text>
                    <text x={cx} y="153" textAnchor="middle" fontSize="10" fill="#627D98" fontFamily={SVG_MONO}>
                      {fmtShortMoney(m.spend)} / {fmtShortMoney(m.budget)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Most viewed item (MCDA Ranked Alternatives with blue numbered badges) */}
        <div className="dos-card p-5 flex flex-col">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-semibold text-ink-primary">Most viewed item</h3>
              <p className="mt-0.5 text-[11px] text-ink-muted">Top-ranked alternatives (deterministic MCDA)</p>
            </div>
          </div>
          <ol className="flex-1 space-y-2.5">
            {data.mostViewed.map((item) => (
              <li key={item.rank}>
                <button
                  type="button"
                  onClick={() => onSelectRankedItem?.(item.label)}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-subtle"
                >
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-accent text-[11px] font-bold text-white font-mono tabular-nums">
                    {item.rank}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-semibold text-ink-primary">{item.label}</div>
                    <div className="truncate text-[11px] text-ink-muted font-mono tabular-nums">{item.subtitle}</div>
                  </div>
                  <span className="shrink-0 font-mono text-[12px] font-semibold text-ink-primary tabular-nums">
                    {item.formattedValue}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
};
