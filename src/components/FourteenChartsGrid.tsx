import React, { useMemo } from 'react';
import { SvgChartFrame } from './SvgChartFrame';
import type { DashboardChartData } from '../services/dashboardChartData';
import { CHART_PALETTE } from '../services/dashboardChartData';

const SVG_FONT = "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";
const SVG_MONO = "'IBM Plex Mono', ui-monospace, monospace";
const W = 400;
const H = 235;

export interface ChartDefinition {
  id: string;
  title: string;
  subtitle: string;
  group: 'main';
}

export const FOURTEEN_CHART_DEFS: ChartDefinition[] = [
  { id: 'c01_vertical_bar', title: '1. Vertical Bar', subtitle: 'Revenue by active entity', group: 'main' },
  { id: 'c02_scatter_ols', title: '2. Scatter + Trend Line', subtitle: 'Cost vs income with OLS R²', group: 'main' },
  { id: 'c03_stacked_hbar', title: '3. Horizontal Stacked Bar', subtitle: 'Direct ops, contracts & margin', group: 'main' },
  { id: 'c04_multi_line', title: '4. Multi-Series Line', subtitle: 'Income, expense & target trend', group: 'main' },
  { id: 'c05_area', title: '5. Area Chart', subtitle: 'Net cash flow trajectory', group: 'main' },
  { id: 'c06_bubble', title: '6. Bubble Chart', subtitle: 'Risk vs net contribution (size: rev)', group: 'main' },
  { id: 'c07_candlestick', title: '7. Candlestick (OHLC)', subtitle: 'Period index volatility range', group: 'main' },
  { id: 'c08_combo', title: '8. Combo Bar + Line', subtitle: 'Income volume & growth %', group: 'main' },
  { id: 'c09_grouped_bar', title: '9. Grouped Vertical Bar', subtitle: 'Revenue, cost & net comparison', group: 'main' },
  { id: 'c10_pie', title: '10. Pie Chart', subtitle: 'Share of total revenue', group: 'main' },
  { id: 'c11_donut', title: '11. Donut Chart', subtitle: 'Expense mix with total center', group: 'main' },
  { id: 'c12_venn', title: '12. Venn Overlap', subtitle: 'Quantitative 3-segment coverage', group: 'main' },
  { id: 'c13_pyramid', title: '13. Pyramid Chart', subtitle: 'Tiered priority spend hierarchy', group: 'main' },
  { id: 'c14_radar', title: '14. Radar / Spider', subtitle: 'Normalized top-3 criteria profile', group: 'main' },
];

function fmtShort(v: number): string {
  const a = Math.abs(v);
  if (a >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (a >= 1_000) return `${Math.round(v / 1_000)}K`;
  return String(Math.round(v));
}

function polar(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcPath(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const clampedEnd = Math.min(startAngle + 359.9, endAngle);
  const s = polar(cx, cy, r, clampedEnd);
  const e = polar(cx, cy, r, startAngle);
  const large = clampedEnd - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 ${large} 0 ${e.x.toFixed(2)} ${e.y.toFixed(2)} Z`;
}

function donutArcPath(cx: number, cy: number, outerR: number, innerR: number, startAngle: number, endAngle: number) {
  const clampedEnd = Math.min(startAngle + 359.9, endAngle);
  const so = polar(cx, cy, outerR, clampedEnd);
  const eo = polar(cx, cy, outerR, startAngle);
  const si = polar(cx, cy, innerR, startAngle);
  const ei = polar(cx, cy, innerR, clampedEnd);
  const large = clampedEnd - startAngle <= 180 ? '0' : '1';
  return `M ${so.x.toFixed(2)} ${so.y.toFixed(2)} A ${outerR} ${outerR} 0 ${large} 0 ${eo.x.toFixed(2)} ${eo.y.toFixed(2)} L ${si.x.toFixed(2)} ${si.y.toFixed(2)} A ${innerR} ${innerR} 0 ${large} 1 ${ei.x.toFixed(2)} ${ei.y.toFixed(2)} Z`;
}

function rowsToCsv(headers: string[], rows: (string | number)[][]): string {
  return [headers.join(','), ...rows.map((r) => r.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))).join(','))].join('\n');
}

interface FourteenChartsGridProps {
  data: DashboardChartData;
  footerStamp: string;
  svgRefs: Record<string, React.RefObject<SVGSVGElement | null>>;
  selectedChartIds: string[];
  onToggleSelectChart: (chartId: string) => void;
  onExportLogged?: (label: string, format: 'PNG' | 'CSV') => void;
  onExplainChart?: (chartId: string) => void;
  filterIds?: string[];
}

export const FourteenChartsGrid: React.FC<FourteenChartsGridProps> = ({
  data,
  footerStamp,
  svgRefs,
  selectedChartIds,
  onToggleSelectChart,
  onExportLogged,
  onExplainChart,
  filterIds,
}) => {
  const visible = useMemo(
    () => (filterIds ? FOURTEEN_CHART_DEFS.filter((d) => filterIds.includes(d.id)) : FOURTEEN_CHART_DEFS),
    [filterIds]
  );

  const renderChart = (id: string) => {
    const ref = svgRefs[id];
    switch (id) {
      case 'c01_vertical_bar': {
        const items = data.verticalBars;
        const maxV = Math.max(1, ...items.map((d) => d.value));
        const pL = 44, pR = 14, pT = 16, pB = 34;
        const pW = W - pL - pR, pH = H - pT - pB;
        const step = pW / Math.max(1, items.length);
        const bw = Math.min(34, step * 0.62);
        return (
          <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" style={{ fontFamily: SVG_FONT }}>
            <rect width={W} height={H} fill="#FFFFFF" />
            {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
              const y = pT + pH - t * pH;
              return (
                <g key={i}>
                  <line x1={pL} x2={W - pR} y1={y} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                  <text x={pL - 6} y={y + 3.5} textAnchor="end" fontSize="9.5" fill="#627D98" fontFamily={SVG_MONO}>{fmtShort(t * maxV)}</text>
                </g>
              );
            })}
            {items.map((d, i) => {
              const x = pL + i * step + (step - bw) / 2;
              const h = (d.value / maxV) * pH;
              const y = pT + pH - h;
              return (
                <g key={i}>
                  <rect x={x} y={y} width={bw} height={Math.max(2, h)} rx="3" fill={d.color}>
                    <title>{`${d.label}: ${fmtShort(d.value)}`}</title>
                  </rect>
                  <text x={x + bw / 2} y={H - 12} textAnchor="middle" fontSize="9" fill="#486581">{d.label.slice(0, 7)}</text>
                </g>
              );
            })}
          </svg>
        );
      }

      case 'c02_scatter_ols': {
        const { points, slope, intercept, r2, xLabel, yLabel } = data.scatter;
        const pL = 46, pR = 16, pT = 22, pB = 34;
        const pW = W - pL - pR, pH = H - pT - pB;
        const xs = points.map((p) => p.x);
        const ys = points.map((p) => p.y);
        const minX = Math.min(...xs, 0), maxX = Math.max(...xs, 1);
        const minY = Math.min(...ys, 0), maxY = Math.max(...ys, 1);
        const sx = (v: number) => pL + ((v - minX) / Math.max(1e-6, maxX - minX)) * pW;
        const sy = (v: number) => pT + pH - ((v - minY) / Math.max(1e-6, maxY - minY)) * pH;
        const tx1 = minX, tx2 = maxX;
        const ty1 = slope * tx1 + intercept, ty2 = slope * tx2 + intercept;
        return (
          <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" style={{ fontFamily: SVG_FONT }}>
            <rect width={W} height={H} fill="#FFFFFF" />
            <text x={W - pR} y={13} textAnchor="end" fontSize="10" fontWeight="600" fill="#102A43" fontFamily={SVG_MONO}>R² = {r2.toFixed(3)}</text>
            {[0, 0.5, 1].map((t, i) => {
              const y = pT + pH - t * pH;
              const x = pL + t * pW;
              return (
                <g key={i}>
                  <line x1={pL} x2={W - pR} y1={y} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                  <text x={pL - 6} y={y + 3.5} textAnchor="end" fontSize="9" fill="#627D98" fontFamily={SVG_MONO}>{fmtShort(minY + t * (maxY - minY))}</text>
                  <text x={x} y={H - 16} textAnchor="middle" fontSize="9" fill="#627D98" fontFamily={SVG_MONO}>{fmtShort(minX + t * (maxX - minX))}</text>
                </g>
              );
            })}
            <line
              x1={sx(tx1)}
              y1={Math.max(pT, Math.min(pT + pH, sy(ty1)))}
              x2={sx(tx2)}
              y2={Math.max(pT, Math.min(pT + pH, sy(ty2)))}
              stroke={CHART_PALETTE.orange}
              strokeWidth="2"
              strokeDasharray="5 3"
            />
            {points.map((p, i) => (
              <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r="3.6" fill={CHART_PALETTE.blue} fillOpacity="0.72">
                <title>{`${p.label}: (${fmtShort(p.x)}, ${fmtShort(p.y)})`}</title>
              </circle>
            ))}
            <text x={pL + pW / 2} y={H - 4} textAnchor="middle" fontSize="9" fill="#486581">{xLabel} → {yLabel}</text>
          </svg>
        );
      }

      case 'c03_stacked_hbar': {
        const { rows, keys } = data.stackedHorizontal;
        const maxSum = Math.max(1, ...rows.map((r) => r.values.reduce((s, v) => s + v, 0)));
        const pL = 78, pR = 14, pT = 26, pB = 18;
        const pW = W - pL - pR, pH = H - pT - pB;
        const rowH = pH / Math.max(1, rows.length);
        const bh = Math.min(18, rowH * 0.62);
        return (
          <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" style={{ fontFamily: SVG_FONT }}>
            <rect width={W} height={H} fill="#FFFFFF" />
            {keys.map((k, i) => (
              <g key={k.key} transform={`translate(${pL + i * 94}, 10)`}>
                <rect width="8" height="8" rx="2" fill={k.color} />
                <text x="12" y="8" fontSize="9.5" fill="#486581">{k.label}</text>
              </g>
            ))}
            {rows.map((r, idx) => {
              let xAcc = pL;
              const y = pT + idx * rowH + (rowH - bh) / 2;
              return (
                <g key={idx}>
                  <text x={pL - 6} y={y + bh / 2 + 3.5} textAnchor="end" fontSize="9.5" fill="#102A43">{r.label.slice(0, 11)}</text>
                  {r.values.map((v, kIdx) => {
                    const w = (v / maxSum) * pW;
                    const x = xAcc;
                    xAcc += w;
                    return (
                      <rect key={kIdx} x={x} y={y} width={Math.max(1, w)} height={bh} fill={keys[kIdx].color}>
                        <title>{`${r.label} ${keys[kIdx].label}: ${fmtShort(v)}`}</title>
                      </rect>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        );
      }

      case 'c04_multi_line': {
        const { labels, series } = data.multiLine;
        const all = series.flatMap((s) => s.values);
        const maxV = Math.max(1, ...all);
        const pL = 46, pR = 14, pT = 26, pB = 28;
        const pW = W - pL - pR, pH = H - pT - pB;
        return (
          <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" style={{ fontFamily: SVG_FONT }}>
            <rect width={W} height={H} fill="#FFFFFF" />
            {series.map((s, i) => (
              <g key={s.label} transform={`translate(${pL + i * 76}, 10)`}>
                <line x1="0" x2="12" y1="4" y2="4" stroke={s.color} strokeWidth="2.2" />
                <text x="16" y="7.5" fontSize="9.5" fill="#486581">{s.label}</text>
              </g>
            ))}
            {[0, 0.5, 1].map((t, i) => {
              const y = pT + pH - t * pH;
              return (
                <g key={i}>
                  <line x1={pL} x2={W - pR} y1={y} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                  <text x={pL - 6} y={y + 3.5} textAnchor="end" fontSize="9.5" fill="#627D98" fontFamily={SVG_MONO}>{fmtShort(t * maxV)}</text>
                </g>
              );
            })}
            {series.map((s) => {
              const path = s.values
                .map((v, i) => {
                  const x = pL + (s.values.length > 1 ? (i / (s.values.length - 1)) * pW : pW / 2);
                  const y = pT + pH - (v / maxV) * pH;
                  return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(' ');
              return <path key={s.label} d={path} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" />;
            })}
            {labels.map((l, i) =>
              i % Math.max(1, Math.ceil(labels.length / 6)) === 0 ? (
                <text key={i} x={pL + (labels.length > 1 ? (i / (labels.length - 1)) * pW : pW / 2)} y={H - 8} textAnchor="middle" fontSize="9" fill="#627D98" fontFamily={SVG_MONO}>
                  {l.slice(-2)}
                </text>
              ) : null
            )}
          </svg>
        );
      }

      case 'c05_area': {
        const { labels, values } = data.areaSeries;
        const maxV = Math.max(1, ...values);
        const minV = Math.min(0, ...values);
        const pL = 46, pR = 14, pT = 16, pB = 28;
        const pW = W - pL - pR, pH = H - pT - pB;
        const pts = values.map((v, i) => ({
          x: pL + (values.length > 1 ? (i / (values.length - 1)) * pW : pW / 2),
          y: pT + pH - ((v - minV) / Math.max(1, maxV - minV)) * pH,
          l: labels[i],
          v,
        }));
        const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
        const area = pts.length > 0 ? `${line} L${pts[pts.length - 1].x.toFixed(1)},${(pT + pH).toFixed(1)} L${pts[0].x.toFixed(1)},${(pT + pH).toFixed(1)} Z` : '';
        return (
          <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" style={{ fontFamily: SVG_FONT }}>
            <rect width={W} height={H} fill="#FFFFFF" />
            {[0, 0.5, 1].map((t, i) => {
              const y = pT + pH - t * pH;
              return (
                <g key={i}>
                  <line x1={pL} x2={W - pR} y1={y} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                  <text x={pL - 6} y={y + 3.5} textAnchor="end" fontSize="9.5" fill="#627D98" fontFamily={SVG_MONO}>{fmtShort(minV + t * (maxV - minV))}</text>
                </g>
              );
            })}
            {area && <path d={area} fill="#D5EFEA" />}
            {line && <path d={line} fill="none" stroke={CHART_PALETTE.teal} strokeWidth="2.1" strokeLinejoin="round" />}
            {pts.map((p, i) =>
              i % Math.max(1, Math.ceil(pts.length / 6)) === 0 ? (
                <text key={i} x={p.x} y={H - 8} textAnchor="middle" fontSize="9" fill="#627D98" fontFamily={SVG_MONO}>{p.l.slice(-2)}</text>
              ) : null
            )}
          </svg>
        );
      }

      case 'c06_bubble': {
        const { points, xLabel, yLabel } = data.bubbles;
        const pL = 46, pR = 20, pT = 18, pB = 34;
        const pW = W - pL - pR, pH = H - pT - pB;
        const maxX = Math.max(1, ...points.map((p) => p.x)) * 1.15;
        const maxY = Math.max(1, ...points.map((p) => p.y)) * 1.15;
        const maxR = Math.max(1, ...points.map((p) => p.rValue));
        return (
          <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" style={{ fontFamily: SVG_FONT }}>
            <rect width={W} height={H} fill="#FFFFFF" />
            {[0, 0.5, 1].map((t, i) => {
              const y = pT + pH - t * pH;
              return (
                <g key={i}>
                  <line x1={pL} x2={W - pR} y1={y} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                  <text x={pL - 6} y={y + 3.5} textAnchor="end" fontSize="9" fill="#627D98" fontFamily={SVG_MONO}>{fmtShort(t * maxY)}</text>
                </g>
              );
            })}
            {points.map((p, i) => {
              const cx = pL + (p.x / maxX) * pW;
              const cy = pT + pH - (Math.max(0, p.y) / maxY) * pH;
              const r = 6 + Math.sqrt(p.rValue / maxR) * 18;
              return (
                <g key={i}>
                  <circle cx={cx} cy={cy} r={r} fill={p.color} fillOpacity="0.62" stroke={p.color} strokeWidth="1.2">
                    <title>{`${p.label}: Risk ${p.x}, Net ${p.y}K`}</title>
                  </circle>
                  <text x={cx} y={cy + 3} textAnchor="middle" fontSize="8" fontWeight="600" fill="#102A43">{p.label.split(' ')[0].slice(0, 6)}</text>
                </g>
              );
            })}
            <text x={pL + pW / 2} y={H - 6} textAnchor="middle" fontSize="9" fill="#486581">{xLabel} → {yLabel}</text>
          </svg>
        );
      }

      case 'c07_candlestick': {
        const pts = data.candles;
        const lows = pts.map((p) => p.low);
        const highs = pts.map((p) => p.high);
        const minV = Math.min(...lows) * 0.96;
        const maxV = Math.max(...highs, minV + 1) * 1.03;
        const pL = 44, pR = 14, pT = 16, pB = 28;
        const pW = W - pL - pR, pH = H - pT - pB;
        const sy = (v: number) => pT + pH - ((v - minV) / Math.max(1e-6, maxV - minV)) * pH;
        const step = pW / Math.max(1, pts.length);
        const cw = Math.max(5, Math.min(14, step * 0.56));
        return (
          <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" style={{ fontFamily: SVG_FONT }}>
            <rect width={W} height={H} fill="#FFFFFF" />
            {[0, 0.5, 1].map((t, i) => {
              const v = minV + t * (maxV - minV);
              const y = sy(v);
              return (
                <g key={i}>
                  <line x1={pL} x2={W - pR} y1={y} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                  <text x={pL - 6} y={y + 3.5} textAnchor="end" fontSize="9" fill="#627D98" fontFamily={SVG_MONO}>{fmtShort(v)}</text>
                </g>
              );
            })}
            {pts.map((p, i) => {
              const cx = pL + i * step + step / 2;
              const up = p.close >= p.open;
              const color = up ? CHART_PALETTE.teal : CHART_PALETTE.orange;
              const top = Math.min(sy(p.open), sy(p.close));
              const bodyH = Math.max(2.5, Math.abs(sy(p.close) - sy(p.open)));
              return (
                <g key={i}>
                  <line x1={cx} x2={cx} y1={sy(p.high)} y2={sy(p.low)} stroke={color} strokeWidth="1.4" />
                  <rect x={cx - cw / 2} y={top} width={cw} height={bodyH} fill={color} rx="1.5">
                    <title>{`${p.label}: O ${p.open} H ${p.high} L ${p.low} C ${p.close}`}</title>
                  </rect>
                  {i % Math.max(1, Math.ceil(pts.length / 6)) === 0 && (
                    <text x={cx} y={H - 8} textAnchor="middle" fontSize="9" fill="#627D98" fontFamily={SVG_MONO}>{p.label.slice(-2)}</text>
                  )}
                </g>
              );
            })}
          </svg>
        );
      }

      case 'c08_combo': {
        const { labels, bars, line, barLabel, lineLabel } = data.comboBarLine;
        const maxB = Math.max(1, ...bars);
        const maxL = Math.max(1, ...line);
        const minL = Math.min(0, ...line);
        const pL = 44, pR = 34, pT = 26, pB = 28;
        const pW = W - pL - pR, pH = H - pT - pB;
        const step = pW / Math.max(1, bars.length);
        const bw = Math.max(6, Math.min(18, step * 0.56));
        const linePath = line
          .map((v, i) => {
            const x = pL + i * step + step / 2;
            const y = pT + pH - ((v - minL) / Math.max(1, maxL - minL)) * pH;
            return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ');
        return (
          <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" style={{ fontFamily: SVG_FONT }}>
            <rect width={W} height={H} fill="#FFFFFF" />
            <g transform={`translate(${pL}, 10)`}>
              <rect width="8" height="8" rx="1.5" fill={CHART_PALETTE.blue} />
              <text x="12" y="8" fontSize="9.5" fill="#486581">{barLabel}</text>
              <line x1="74" x2="88" y1="4" y2="4" stroke={CHART_PALETTE.navy} strokeWidth="2" />
              <text x="92" y="8" fontSize="9.5" fill="#486581">{lineLabel}</text>
            </g>
            {[0, 0.5, 1].map((t, i) => {
              const y = pT + pH - t * pH;
              return (
                <g key={i}>
                  <line x1={pL} x2={W - pR} y1={y} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                  <text x={pL - 6} y={y + 3.5} textAnchor="end" fontSize="9" fill="#627D98" fontFamily={SVG_MONO}>{fmtShort(t * maxB)}</text>
                  <text x={W - pR + 5} y={y + 3.5} fontSize="9" fill="#486581" fontFamily={SVG_MONO}>{Math.round(minL + t * (maxL - minL))}%</text>
                </g>
              );
            })}
            {bars.map((v, i) => {
              const x = pL + i * step + (step - bw) / 2;
              const h = (v / maxB) * pH;
              return <rect key={i} x={x} y={pT + pH - h} width={bw} height={Math.max(2, h)} rx="2" fill={CHART_PALETTE.blue} fillOpacity="0.72" />;
            })}
            {linePath && <path d={linePath} fill="none" stroke={CHART_PALETTE.navy} strokeWidth="2" strokeLinejoin="round" />}
            {labels.map((l, i) =>
              i % Math.max(1, Math.ceil(labels.length / 6)) === 0 ? (
                <text key={i} x={pL + i * step + step / 2} y={H - 8} textAnchor="middle" fontSize="9" fill="#627D98" fontFamily={SVG_MONO}>{l.slice(-2)}</text>
              ) : null
            )}
          </svg>
        );
      }

      case 'c09_grouped_bar': {
        const { categories, series } = data.groupedBars;
        const maxV = Math.max(1, ...series.flatMap((s) => s.values));
        const pL = 44, pR = 14, pT = 26, pB = 30;
        const pW = W - pL - pR, pH = H - pT - pB;
        const groupStep = pW / Math.max(1, categories.length);
        const bw = Math.max(4, Math.min(12, (groupStep * 0.72) / Math.max(1, series.length)));
        return (
          <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" style={{ fontFamily: SVG_FONT }}>
            <rect width={W} height={H} fill="#FFFFFF" />
            {series.map((s, i) => (
              <g key={s.label} transform={`translate(${pL + i * 74}, 10)`}>
                <rect width="8" height="8" rx="1.5" fill={s.color} />
                <text x="12" y="8" fontSize="9.5" fill="#486581">{s.label}</text>
              </g>
            ))}
            {[0, 0.5, 1].map((t, i) => {
              const y = pT + pH - t * pH;
              return (
                <g key={i}>
                  <line x1={pL} x2={W - pR} y1={y} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                  <text x={pL - 6} y={y + 3.5} textAnchor="end" fontSize="9" fill="#627D98" fontFamily={SVG_MONO}>{fmtShort(t * maxV)}</text>
                </g>
              );
            })}
            {categories.map((cat, cIdx) => {
              const gStart = pL + cIdx * groupStep + (groupStep - bw * series.length - 4) / 2;
              return (
                <g key={cat}>
                  {series.map((s, sIdx) => {
                    const v = s.values[cIdx] ?? 0;
                    const h = (v / maxV) * pH;
                    return (
                      <rect key={s.label} x={gStart + sIdx * (bw + 2)} y={pT + pH - h} width={bw} height={Math.max(2, h)} rx="1.5" fill={s.color} />
                    );
                  })}
                  <text x={pL + cIdx * groupStep + groupStep / 2} y={H - 10} textAnchor="middle" fontSize="8.5" fill="#486581">{cat.slice(0, 7)}</text>
                </g>
              );
            })}
          </svg>
        );
      }

      case 'c10_pie': {
        const slices = data.pieSlices;
        const total = Math.max(1, slices.reduce((s, d) => s + d.value, 0));
        let angle = 0;
        const cx = 122, cy = 118, r = 82;
        return (
          <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" style={{ fontFamily: SVG_FONT }}>
            <rect width={W} height={H} fill="#FFFFFF" />
            {slices.map((s, i) => {
              const sweep = (s.value / total) * 360;
              const d = arcPath(cx, cy, r, angle, angle + sweep);
              angle += sweep;
              return <path key={i} d={d} fill={s.color} stroke="#FFFFFF" strokeWidth="1.5"><title>{`${s.label}: ${Math.round((s.value / total) * 100)}%`}</title></path>;
            })}
            {slices.map((s, i) => (
              <g key={i} transform={`translate(230, ${44 + i * 32})`}>
                <rect width="10" height="10" rx="2" fill={s.color} />
                <text x="16" y="9" fontSize="11" fill="#102A43">{s.label.slice(0, 14)}</text>
                <text x="150" y="9" textAnchor="end" fontSize="10" fill="#627D98" fontFamily={SVG_MONO}>{Math.round((s.value / total) * 100)}%</text>
              </g>
            ))}
          </svg>
        );
      }

      case 'c11_donut': {
        const slices = data.donutSlices;
        const total = Math.max(1, data.donutTotal);
        let angle = 0;
        const cx = 122, cy = 118, outerR = 82, innerR = 49;
        return (
          <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" style={{ fontFamily: SVG_FONT }}>
            <rect width={W} height={H} fill="#FFFFFF" />
            {slices.map((s, i) => {
              const sweep = (s.value / total) * 360;
              const d = donutArcPath(cx, cy, outerR, innerR, angle, angle + sweep);
              angle += sweep;
              return <path key={i} d={d} fill={s.color} stroke="#FFFFFF" strokeWidth="1.5" />;
            })}
            <text x={cx} y={cy - 2} textAnchor="middle" fontSize="15" fontWeight="700" fill="#102A43" fontFamily={SVG_MONO}>${fmtShort(total)}</text>
            <text x={cx} y={cy + 14} textAnchor="middle" fontSize="9.5" fill="#627D98">Total Cost</text>
            {slices.map((s, i) => (
              <g key={i} transform={`translate(230, ${44 + i * 32})`}>
                <rect width="10" height="10" rx="2" fill={s.color} />
                <text x="16" y="9" fontSize="11" fill="#102A43">{s.label.slice(0, 14)}</text>
                <text x="150" y="9" textAnchor="end" fontSize="10" fill="#627D98" fontFamily={SVG_MONO}>${fmtShort(s.value)}</text>
              </g>
            ))}
          </svg>
        );
      }

      case 'c12_venn': {
        const v = data.venn;
        return (
          <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" style={{ fontFamily: SVG_FONT }}>
            <rect width={W} height={H} fill="#FFFFFF" />
            <circle cx="164" cy="94" r="58" fill={CHART_PALETTE.blue} fillOpacity="0.28" stroke={CHART_PALETTE.blue} strokeWidth="1.8" />
            <circle cx="236" cy="94" r="58" fill={CHART_PALETTE.teal} fillOpacity="0.28" stroke={CHART_PALETTE.teal} strokeWidth="1.8" />
            <circle cx="200" cy="146" r="58" fill={CHART_PALETTE.orange} fillOpacity="0.26" stroke={CHART_PALETTE.orange} strokeWidth="1.8" />
            {/* Quantitative region counts */}
            <text x="136" y="78" textAnchor="middle" fontSize="12" fontWeight="700" fill="#102A43" fontFamily={SVG_MONO}>{v.onlyA}</text>
            <text x="264" y="78" textAnchor="middle" fontSize="12" fontWeight="700" fill="#102A43" fontFamily={SVG_MONO}>{v.onlyB}</text>
            <text x="200" y="182" textAnchor="middle" fontSize="12" fontWeight="700" fill="#102A43" fontFamily={SVG_MONO}>{v.onlyC}</text>
            <text x="200" y="80" textAnchor="middle" fontSize="11" fontWeight="700" fill="#102A43" fontFamily={SVG_MONO}>{v.ab}</text>
            <text x="166" y="132" textAnchor="middle" fontSize="11" fontWeight="700" fill="#102A43" fontFamily={SVG_MONO}>{v.ac}</text>
            <text x="234" y="132" textAnchor="middle" fontSize="11" fontWeight="700" fill="#102A43" fontFamily={SVG_MONO}>{v.bc}</text>
            <text x="200" y="116" textAnchor="middle" fontSize="13" fontWeight="700" fill="#102A43" fontFamily={SVG_MONO}>{v.abc}</text>
            {/* Labels */}
            <text x="104" y="28" textAnchor="middle" fontSize="10.5" fontWeight="600" fill={CHART_PALETTE.blue}>{v.labelA} ({v.totalA})</text>
            <text x="296" y="28" textAnchor="middle" fontSize="10.5" fontWeight="600" fill={CHART_PALETTE.teal}>{v.labelB} ({v.totalB})</text>
            <text x="200" y="224" textAnchor="middle" fontSize="10.5" fontWeight="600" fill={CHART_PALETTE.orange}>{v.labelC} ({v.totalC})</text>
          </svg>
        );
      }

      case 'c13_pyramid': {
        const layers = data.pyramid;
        const topY = 20, totalH = 188, cx = 148;
        const lh = totalH / Math.max(1, layers.length);
        return (
          <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" style={{ fontFamily: SVG_FONT }}>
            <rect width={W} height={H} fill="#FFFFFF" />
            {layers.map((l, i) => {
              const wTop = 36 + (i / Math.max(1, layers.length)) * 188;
              const wBot = 36 + ((i + 1) / Math.max(1, layers.length)) * 188;
              const y1 = topY + i * lh;
              const y2 = y1 + lh - 4;
              const pts = `${(cx - wTop / 2).toFixed(1)},${y1.toFixed(1)} ${(cx + wTop / 2).toFixed(1)},${y1.toFixed(1)} ${(cx + wBot / 2).toFixed(1)},${y2.toFixed(1)} ${(cx - wBot / 2).toFixed(1)},${y2.toFixed(1)}`;
              return (
                <g key={i}>
                  <polygon points={pts} fill={l.color} />
                  <text x={cx} y={(y1 + y2) / 2 + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#FFFFFF" fontFamily={SVG_MONO}>{l.pct}%</text>
                  <line x1={cx + (wTop + wBot) / 4 + 4} x2="262" y1={(y1 + y2) / 2} y2={(y1 + y2) / 2} stroke="#CBD5E1" strokeWidth="1" />
                  <text x="268" y={(y1 + y2) / 2 + 3.5} fontSize="10" fontWeight="600" fill="#102A43">{l.label.slice(0, 16)}</text>
                  <text x="268" y={(y1 + y2) / 2 + 15} fontSize="9" fill="#627D98" fontFamily={SVG_MONO}>${fmtShort(l.value)}</text>
                </g>
              );
            })}
          </svg>
        );
      }

      case 'c14_radar': {
        const { axes, series } = data.radar;
        const cx = 148, cy = 122, rMax = 76;
        const n = axes.length;
        const pt = (idx: number, ratio: number) => {
          const ang = (Math.PI * 2 * idx) / n - Math.PI / 2;
          return { x: cx + rMax * ratio * Math.cos(ang), y: cy + rMax * ratio * Math.sin(ang) };
        };
        return (
          <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" style={{ fontFamily: SVG_FONT }}>
            <rect width={W} height={H} fill="#FFFFFF" />
            {[0.25, 0.5, 0.75, 1].map((lvl) => (
              <polygon
                key={lvl}
                points={axes.map((_, i) => {
                  const p = pt(i, lvl);
                  return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                }).join(' ')}
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="1"
              />
            ))}
            {axes.map((ax, i) => {
              const p = pt(i, 1);
              const lp = pt(i, 1.24);
              return (
                <g key={ax}>
                  <line x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="#E2E8F0" strokeWidth="1" />
                  <text x={lp.x} y={lp.y + 3} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#486581">{ax}</text>
                </g>
              );
            })}
            {series.map((s) => {
              const poly = s.values
                .map((val, i) => {
                  const p = pt(i, Math.max(0.05, Math.min(1, val / 100)));
                  return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                })
                .join(' ');
              return (
                <polygon key={s.name} points={poly} fill={s.color} fillOpacity="0.18" stroke={s.color} strokeWidth="2" />
              );
            })}
            {series.map((s, i) => (
              <g key={s.name} transform={`translate(274, ${64 + i * 28})`}>
                <rect width="10" height="10" rx="2" fill={s.color} />
                <text x="16" y="9" fontSize="10.5" fill="#102A43">{s.name.slice(0, 14)}</text>
              </g>
            ))}
          </svg>
        );
      }

      default:
        return null;
    }
  };

  const getCsv = (id: string): string => {
    switch (id) {
      case 'c01_vertical_bar':
        return rowsToCsv(['Entity', 'Revenue'], data.verticalBars.map((d) => [d.label, d.value]));
      case 'c02_scatter_ols':
        return rowsToCsv(['Label', data.scatter.xLabel, data.scatter.yLabel], data.scatter.points.map((p) => [p.label, p.x, p.y]));
      case 'c03_stacked_hbar':
        return rowsToCsv(['Entity', ...data.stackedHorizontal.keys.map((k) => k.label)], data.stackedHorizontal.rows.map((r) => [r.label, ...r.values]));
      case 'c04_multi_line':
        return rowsToCsv(['Period', ...data.multiLine.series.map((s) => s.label)], data.multiLine.labels.map((l, i) => [l, ...data.multiLine.series.map((s) => s.values[i] ?? 0)]));
      case 'c05_area':
        return rowsToCsv(['Period', 'NetCashFlow'], data.areaSeries.labels.map((l, i) => [l, data.areaSeries.values[i] ?? 0]));
      case 'c06_bubble':
        return rowsToCsv(['Entity', 'Risk', 'NetK', 'RevenueK'], data.bubbles.points.map((p) => [p.label, p.x, p.y, p.rValue]));
      case 'c07_candlestick':
        return rowsToCsv(['Period', 'Open', 'High', 'Low', 'Close'], data.candles.map((c) => [c.label, c.open, c.high, c.low, c.close]));
      case 'c08_combo':
        return rowsToCsv(['Period', data.comboBarLine.barLabel, data.comboBarLine.lineLabel], data.comboBarLine.labels.map((l, i) => [l, data.comboBarLine.bars[i] ?? 0, data.comboBarLine.line[i] ?? 0]));
      case 'c09_grouped_bar':
        return rowsToCsv(['Entity', ...data.groupedBars.series.map((s) => s.label)], data.groupedBars.categories.map((c, i) => [c, ...data.groupedBars.series.map((s) => s.values[i] ?? 0)]));
      case 'c10_pie':
        return rowsToCsv(['Entity', 'Revenue'], data.pieSlices.map((s) => [s.label, s.value]));
      case 'c11_donut':
        return rowsToCsv(['Entity', 'Cost'], data.donutSlices.map((s) => [s.label, s.value]));
      case 'c12_venn':
        return rowsToCsv(['Region', 'Count'], [['Only ' + data.venn.labelA, data.venn.onlyA], ['Only ' + data.venn.labelB, data.venn.onlyB], ['Only ' + data.venn.labelC, data.venn.onlyC], ['A∩B', data.venn.ab], ['A∩C', data.venn.ac], ['B∩C', data.venn.bc], ['A∩B∩C', data.venn.abc]]);
      case 'c13_pyramid':
        return rowsToCsv(['Tier', 'Value', 'SharePct'], data.pyramid.map((p) => [p.label, p.value, p.pct]));
      case 'c14_radar':
        return rowsToCsv(['Alternative', ...data.radar.axes], data.radar.series.map((s) => [s.name, ...s.values]));
      default:
        return '';
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {visible.map((def) => (
        <SvgChartFrame
          key={def.id}
          chartId={def.id}
          title={def.title}
          subtitle={def.subtitle}
          footerStamp={footerStamp}
          svgRef={svgRefs[def.id]}
          selectedForReport={selectedChartIds.includes(def.id)}
          onToggleSelectForReport={onToggleSelectChart}
          csvContent={getCsv(def.id)}
          onExportLogged={onExportLogged}
          onExplain={onExplainChart}
        >
          {renderChart(def.id)}
        </SvgChartFrame>
      ))}
    </div>
  );
};
