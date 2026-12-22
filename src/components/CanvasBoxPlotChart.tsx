import React, { useEffect, useRef, useState } from 'react';
import { formatCompactNumber } from '../services/columnarEngine.ts';

export interface BoxPlotSegment {
  category: string;
  count: number;
  min: number;
  p25: number;
  median: number;
  p75: number;
  max: number;
  outlierCount: number;
}

interface CanvasBoxPlotChartProps {
  segments: BoxPlotSegment[];
  onSegmentClick?: (category: string) => void;
}

const PAD_LEFT = 50;
const PAD_RIGHT = 16;
const PAD_TOP = 16;
const PAD_BOTTOM = 38;

export const CanvasBoxPlotChart: React.FC<CanvasBoxPlotChartProps> = React.memo(({ segments, onSegmentClick }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 460, height: 240 });
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(220, Math.floor(entry.contentRect.width));
        const h = Math.max(180, Math.floor(entry.contentRect.height));
        setSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const globalMin = segments.length ? Math.min(...segments.map((s) => s.min)) : 0;
  const globalMax = segments.length ? Math.max(...segments.map((s) => s.max)) : 1;
  const ySpan = Math.max(1e-6, globalMax - globalMin);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || segments.length === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);

    const plotW = Math.max(1, size.width - PAD_LEFT - PAD_RIGHT);
    const plotH = Math.max(1, size.height - PAD_TOP - PAD_BOTTOM);
    const yOf = (v: number) => PAD_TOP + plotH - ((v - globalMin) / ySpan) * plotH;

    // Gridlines
    ctx.strokeStyle = '#232A35';
    ctx.lineWidth = 1;
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#9AA6B8';
    for (let t = 0; t <= 4; t++) {
      const f = t / 4;
      const y = PAD_TOP + plotH - f * plotH;
      ctx.beginPath();
      ctx.moveTo(PAD_LEFT, Math.round(y) + 0.5);
      ctx.lineTo(PAD_LEFT + plotW, Math.round(y) + 0.5);
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatCompactNumber(globalMin + f * ySpan), PAD_LEFT - 8, y);
    }

    // Boxes
    const slotW = plotW / segments.length;
    const boxW = Math.min(38, Math.max(12, slotW * 0.48));
    segments.forEach((seg, i) => {
      const cx = PAD_LEFT + i * slotW + slotW / 2;
      const yMin = yOf(seg.min);
      const yQ1 = yOf(seg.p25);
      const yMed = yOf(seg.median);
      const yQ3 = yOf(seg.p75);
      const yMax = yOf(seg.max);
      const isHover = hoverIdx === i;

      // Whisker stem
      ctx.strokeStyle = isHover ? '#38BDF8' : '#6E7B90';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(cx, yMin);
      ctx.lineTo(cx, yMax);
      ctx.stroke();

      // Min/Max caps
      ctx.beginPath();
      ctx.moveTo(cx - boxW * 0.3, yMin);
      ctx.lineTo(cx + boxW * 0.3, yMin);
      ctx.moveTo(cx - boxW * 0.3, yMax);
      ctx.lineTo(cx + boxW * 0.3, yMax);
      ctx.stroke();

      // IQR Box
      ctx.fillStyle = isHover ? 'rgba(56, 189, 248, 0.25)' : 'rgba(56, 189, 248, 0.14)';
      ctx.strokeStyle = isHover ? '#38BDF8' : '#38BDF8';
      ctx.lineWidth = isHover ? 2 : 1.25;
      const boxTop = Math.min(yQ1, yQ3);
      const boxH = Math.max(2, Math.abs(yQ1 - yQ3));
      ctx.fillRect(cx - boxW / 2, boxTop, boxW, boxH);
      ctx.strokeRect(cx - boxW / 2, boxTop, boxW, boxH);

      // Median line
      ctx.strokeStyle = '#EEF2F7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - boxW / 2, yMed);
      ctx.lineTo(cx + boxW / 2, yMed);
      ctx.stroke();

      // Category label
      const label = seg.category.length > 10 ? `${seg.category.slice(0, 9)}…` : seg.category;
      ctx.fillStyle = '#9AA6B8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(label, cx, PAD_TOP + plotH + 8);
    });
  }, [segments, size, globalMin, ySpan, hoverIdx]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!segments.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left - PAD_LEFT;
    const plotW = Math.max(1, size.width - PAD_LEFT - PAD_RIGHT);
    if (mx < 0 || mx >= plotW) {
      setHoverIdx(null);
      return;
    }
    const idx = Math.floor((mx / plotW) * segments.length);
    setHoverIdx(idx >= 0 && idx < segments.length ? idx : null);
  };

  const active = hoverIdx !== null ? segments[hoverIdx] : null;

  return (
    <div ref={containerRef} className="relative h-60 w-full select-none">
      <canvas
        ref={canvasRef}
        aria-label="Segment spread box plot"
        style={{ width: size.width, height: size.height }}
        className="block w-full h-full cursor-pointer"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
        onClick={() => {
          if (active && onSegmentClick) onSegmentClick(active.category);
        }}
      />
      {active && (
        <div className="pointer-events-none absolute right-2 top-1 rounded-control border border-hairline-strong bg-elevated px-2.5 py-1.5 font-mono text-[10px] text-ink-primary tabular-nums">
          <div className="text-signal font-medium">{active.category} (n={active.count})</div>
          <div>min {formatCompactNumber(active.min)} · q1 {formatCompactNumber(active.p25)} · med {formatCompactNumber(active.median)}</div>
          <div>q3 {formatCompactNumber(active.p75)} · max {formatCompactNumber(active.max)} · {active.outlierCount} outliers</div>
        </div>
      )}
    </div>
  );
});

CanvasBoxPlotChart.displayName = 'CanvasBoxPlotChart';
