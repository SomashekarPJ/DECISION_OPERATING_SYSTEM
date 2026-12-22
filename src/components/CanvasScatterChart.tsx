import React, { useEffect, useRef, useState } from 'react';
import { ScatterSamplePoint } from '../services/chartSynthesis.ts';
import { formatCompactNumber, STATUS_FROM_CODE } from '../services/columnarEngine.ts';

interface CanvasScatterChartProps {
  points: ScatterSamplePoint[];
  xLabel: string;
  yLabel: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  onPointClick?: (rowIndex: number) => void;
}

const PAD_LEFT = 50;
const PAD_RIGHT = 16;
const PAD_TOP = 14;
const PAD_BOTTOM = 30;

function statusColor(code: number): string {
  if (code === 2 || code === 4) return 'rgba(244, 63, 94, 0.80)'; // --color-critical (#F43F5E)
  if (code === 1 || code === 3) return 'rgba(245, 158, 11, 0.80)'; // --color-warning (#F59E0B)
  if (code === 5) return 'rgba(56, 189, 248, 0.88)'; // --color-signal (#38BDF8)
  return 'rgba(16, 185, 129, 0.65)'; // --color-pass (#10B981)
}

export const CanvasScatterChart: React.FC<CanvasScatterChartProps> = React.memo(
  ({ points, xLabel, yLabel, xMin, xMax, yMin, yMax, onPointClick }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [size, setSize] = useState({ width: 480, height: 240 });
    const [hover, setHover] = useState<{
      pt: ScatterSamplePoint;
      px: number;
      py: number;
    } | null>(null);

    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      const obs = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.max(200, Math.floor(entry.contentRect.width));
          const h = Math.max(180, Math.floor(entry.contentRect.height));
          setSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
        }
      });
      obs.observe(el);
      return () => obs.disconnect();
    }, []);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = size.width * dpr;
      canvas.height = size.height * dpr;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.width, size.height);

      const plotW = Math.max(1, size.width - PAD_LEFT - PAD_RIGHT);
      const plotH = Math.max(1, size.height - PAD_TOP - PAD_BOTTOM);

      // Grid lines
      ctx.strokeStyle = '#232A35';
      ctx.lineWidth = 1;
      ctx.font = '10px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#9AA6B8';

      const ticks = 4;
      for (let t = 0; t <= ticks; t++) {
        const frac = t / ticks;
        const y = PAD_TOP + plotH - frac * plotH;
        ctx.beginPath();
        ctx.moveTo(PAD_LEFT, Math.round(y) + 0.5);
        ctx.lineTo(PAD_LEFT + plotW, Math.round(y) + 0.5);
        ctx.stroke();

        const yVal = yMin + frac * (yMax - yMin);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(formatCompactNumber(yVal), PAD_LEFT - 8, y);

        const x = PAD_LEFT + frac * plotW;
        const xVal = xMin + frac * (xMax - xMin);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(formatCompactNumber(xVal), x, PAD_TOP + plotH + 8);
      }

      // Axes
      ctx.strokeStyle = '#323C4C';
      ctx.beginPath();
      ctx.moveTo(PAD_LEFT + 0.5, PAD_TOP);
      ctx.lineTo(PAD_LEFT + 0.5, PAD_TOP + plotH + 0.5);
      ctx.lineTo(PAD_LEFT + plotW, PAD_TOP + plotH + 0.5);
      ctx.stroke();

      // Points
      const xSpan = Math.max(1e-12, xMax - xMin);
      const ySpan = Math.max(1e-12, yMax - yMin);
      for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        const px = PAD_LEFT + ((pt.x - xMin) / xSpan) * plotW;
        const py = PAD_TOP + plotH - ((pt.y - yMin) / ySpan) * plotH;
        ctx.fillStyle = statusColor(pt.statusCode);
        ctx.beginPath();
        ctx.arc(px, py, 2.75, 0, Math.PI * 2);
        ctx.fill();
      }

      // Highlight hovered point with Signal Blue ring
      if (hover) {
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(hover.px, hover.py, 5.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }, [points, size, xMin, xMax, yMin, yMax, hover]);

    const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const plotW = Math.max(1, size.width - PAD_LEFT - PAD_RIGHT);
      const plotH = Math.max(1, size.height - PAD_TOP - PAD_BOTTOM);
      const xSpan = Math.max(1e-12, xMax - xMin);
      const ySpan = Math.max(1e-12, yMax - yMin);

      let best: { pt: ScatterSamplePoint; px: number; py: number; d2: number } | null = null;
      for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        const px = PAD_LEFT + ((pt.x - xMin) / xSpan) * plotW;
        const py = PAD_TOP + plotH - ((pt.y - yMin) / ySpan) * plotH;
        const d2 = (px - mx) ** 2 + (py - my) ** 2;
        if (d2 < 100 && (!best || d2 < best.d2)) {
          best = { pt, px, py, d2 };
        }
      }
      setHover(best ? { pt: best.pt, px: best.px, py: best.py } : null);
    };

    return (
      <div ref={containerRef} className="relative h-60 w-full select-none">
        <canvas
          ref={canvasRef}
          aria-label={`Scatter plot of ${xLabel} versus ${yLabel}`}
          style={{ width: size.width, height: size.height }}
          className="block w-full h-full cursor-crosshair"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHover(null)}
          onClick={() => {
            if (hover && onPointClick) onPointClick(hover.pt.rowIndex);
          }}
        />
        {hover && (
          <div
            className="pointer-events-none absolute z-20 rounded-[4px] border border-hairline-strong bg-elevated px-2.5 py-1.5 font-mono text-[11px] text-ink-primary"
            style={{
              left: Math.min(size.width - 180, Math.max(8, hover.px + 10)),
              top: Math.max(8, hover.py - 58),
            }}
          >
            <div className="text-ink-secondary">
              Row #{hover.pt.rowIndex + 1} · {STATUS_FROM_CODE[hover.pt.statusCode]}
            </div>
            <div>
              {xLabel}: <span className="tabular-nums text-ink-primary">{formatCompactNumber(hover.pt.x)}</span>
            </div>
            <div>
              {yLabel}: <span className="tabular-nums text-ink-primary">{formatCompactNumber(hover.pt.y)}</span>
            </div>
          </div>
        )}
      </div>
    );
  }
);

CanvasScatterChart.displayName = 'CanvasScatterChart';
