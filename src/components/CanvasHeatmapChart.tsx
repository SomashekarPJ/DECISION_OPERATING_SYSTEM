import React, { useEffect, useRef, useState } from 'react';
import { CorrelationMatrix } from '../types/engine.ts';

interface CanvasHeatmapChartProps {
  matrix: CorrelationMatrix;
  onCellClick?: (colA: string, colB: string, r: number) => void;
}

function rToColor(r: number): string {
  const clamped = Math.max(-1, Math.min(1, r));
  if (clamped >= 0) {
    // Elevated slate -> Emerald (#10B981)
    const t = clamped;
    const red = Math.round(23 + (16 - 23) * t);
    const green = Math.round(28 + (185 - 28) * t);
    const blue = Math.round(36 + (129 - 36) * t);
    return `rgba(${red}, ${green}, ${blue}, ${0.28 + t * 0.62})`;
  }
  // Elevated slate -> Rose (#F43F5E)
  const t = -clamped;
  const red = Math.round(23 + (244 - 23) * t);
  const green = Math.round(28 + (63 - 28) * t);
  const blue = Math.round(36 + (94 - 36) * t);
  return `rgba(${red}, ${green}, ${blue}, ${0.28 + t * 0.62})`;
}

export const CanvasHeatmapChart: React.FC<CanvasHeatmapChartProps> = React.memo(({ matrix, onCellClick }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 420, height: 240 });
  const [hover, setHover] = useState<{ row: number; col: number; r: number } | null>(null);

  const n = matrix.cols.length;
  const labelPadLeft = 96;
  const labelPadBottom = 42;
  const padTop = 8;
  const padRight = 10;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(220, Math.floor(entry.contentRect.width));
        const h = Math.max(200, Math.floor(entry.contentRect.height));
        setSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || n === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);

    const gridW = Math.max(1, size.width - labelPadLeft - padRight);
    const gridH = Math.max(1, size.height - padTop - labelPadBottom);
    const cellW = gridW / n;
    const cellH = gridH / n;

    ctx.font = '10px "IBM Plex Mono", monospace';
    for (let r = 0; r < n; r++) {
      const rawName = matrix.cols[r];
      const shortName = rawName.length > 13 ? `${rawName.slice(0, 12)}…` : rawName;
      ctx.fillStyle = '#9AA6B8';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(shortName, labelPadLeft - 8, padTop + r * cellH + cellH / 2);

      for (let c = 0; c < n; c++) {
        const val = matrix.values[r]?.[c] ?? 0;
        const x = labelPadLeft + c * cellW;
        const y = padTop + r * cellH;
        ctx.fillStyle = r === c ? '#171C24' : rToColor(val);
        ctx.fillRect(x + 1, y + 1, Math.max(1, cellW - 2), Math.max(1, cellH - 2));

        if (hover && hover.row === r && hover.col === c) {
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 1, y + 1, Math.max(1, cellW - 2), Math.max(1, cellH - 2));
        }

        if (cellW >= 34 && cellH >= 20) {
          ctx.fillStyle = r === c ? '#6E7B90' : '#EEF2F7';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(val.toFixed(2), x + cellW / 2, y + cellH / 2);
        }
      }
    }

    ctx.fillStyle = '#9AA6B8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let c = 0; c < n; c++) {
      const rawName = matrix.cols[c];
      const shortName = rawName.length > 9 ? `${rawName.slice(0, 8)}…` : rawName;
      ctx.fillText(shortName, labelPadLeft + c * cellW + cellW / 2, padTop + gridH + 8);
    }
  }, [matrix, n, size, hover]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (n === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left - labelPadLeft;
    const my = e.clientY - rect.top - padTop;
    const gridW = Math.max(1, size.width - labelPadLeft - padRight);
    const gridH = Math.max(1, size.height - padTop - labelPadBottom);
    if (mx < 0 || my < 0 || mx >= gridW || my >= gridH) {
      setHover(null);
      return;
    }
    const col = Math.floor((mx / gridW) * n);
    const row = Math.floor((my / gridH) * n);
    if (row >= 0 && row < n && col >= 0 && col < n) {
      setHover({ row, col, r: matrix.values[row][col] });
    } else {
      setHover(null);
    }
  };

  return (
    <div ref={containerRef} className="relative h-60 w-full select-none">
      <canvas
        ref={canvasRef}
        aria-label="Numeric correlation matrix heatmap"
        style={{ width: size.width, height: size.height }}
        className="block w-full h-full cursor-pointer"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHover(null)}
        onClick={() => {
          if (hover && hover.row !== hover.col && onCellClick) {
            onCellClick(matrix.cols[hover.col], matrix.cols[hover.row], hover.r);
          }
        }}
      />
      {hover && (
        <div className="pointer-events-none absolute right-2 top-1 rounded-[4px] border border-hairline-strong bg-elevated px-2.5 py-1 font-mono text-[11px] text-ink-primary">
          {matrix.cols[hover.row]} × {matrix.cols[hover.col]}:{' '}
          <span className={hover.r >= 0 ? 'text-pass' : 'text-critical'}>
            r = {hover.r.toFixed(3)}
          </span>
        </div>
      )}
    </div>
  );
});

CanvasHeatmapChart.displayName = 'CanvasHeatmapChart';
