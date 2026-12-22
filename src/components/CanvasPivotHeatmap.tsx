import React, { useEffect, useRef, useState } from 'react';
import { formatCompactNumber } from '../services/columnarEngine.ts';

export interface PivotMatrixData {
  rows: string[];
  cols: string[];
  values: number[][];
  counts: number[][];
  min: number;
  max: number;
  totalRows: number;
}

interface CanvasPivotHeatmapProps {
  data: PivotMatrixData;
  onCellClick?: (rowVal: string, colVal: string) => void;
}

export const CanvasPivotHeatmap: React.FC<CanvasPivotHeatmapProps> = React.memo(({ data, onCellClick }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 460, height: 240 });
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);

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

  const padLeft = 98;
  const padBottom = 38;
  const padTop = 10;
  const padRight = 10;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || data.rows.length === 0 || data.cols.length === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);

    const gridW = Math.max(1, size.width - padLeft - padRight);
    const gridH = Math.max(1, size.height - padTop - padBottom);
    const cellW = gridW / data.cols.length;
    const cellH = gridH / data.rows.length;
    const span = Math.max(1e-6, data.max - data.min);

    ctx.font = '10px "IBM Plex Mono", monospace';
    for (let r = 0; r < data.rows.length; r++) {
      const rName = data.rows[r].length > 13 ? `${data.rows[r].slice(0, 12)}…` : data.rows[r];
      ctx.fillStyle = '#9AA6B8';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(rName, padLeft - 8, padTop + r * cellH + cellH / 2);

      for (let c = 0; c < data.cols.length; c++) {
        const cnt = data.counts[r][c];
        const val = data.values[r][c];
        const x = padLeft + c * cellW;
        const y = padTop + r * cellH;
        if (cnt === 0) {
          ctx.fillStyle = '#171C24';
        } else {
          const t = Math.max(0, Math.min(1, (val - data.min) / span));
          ctx.fillStyle = `rgba(56, 189, 248, ${(0.14 + t * 0.68).toFixed(2)})`;
        }
        ctx.fillRect(x + 1, y + 1, Math.max(1, cellW - 2), Math.max(1, cellH - 2));

        if (hover && hover.r === r && hover.c === c) {
          ctx.strokeStyle = '#EEF2F7';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x + 1, y + 1, Math.max(1, cellW - 2), Math.max(1, cellH - 2));
        }

        if (cnt > 0 && cellW >= 42 && cellH >= 20) {
          ctx.fillStyle = '#EEF2F7';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(formatCompactNumber(val), x + cellW / 2, y + cellH / 2);
        }
      }
    }

    ctx.fillStyle = '#9AA6B8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let c = 0; c < data.cols.length; c++) {
      const cName = data.cols[c].length > 10 ? `${data.cols[c].slice(0, 9)}…` : data.cols[c];
      ctx.fillText(cName, padLeft + c * cellW + cellW / 2, padTop + gridH + 8);
    }
  }, [data, size, hover]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!data.rows.length || !data.cols.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left - padLeft;
    const my = e.clientY - rect.top - padTop;
    const gridW = Math.max(1, size.width - padLeft - padRight);
    const gridH = Math.max(1, size.height - padTop - padBottom);
    if (mx < 0 || my < 0 || mx >= gridW || my >= gridH) {
      setHover(null);
      return;
    }
    const c = Math.floor((mx / gridW) * data.cols.length);
    const r = Math.floor((my / gridH) * data.rows.length);
    if (r >= 0 && r < data.rows.length && c >= 0 && c < data.cols.length) setHover({ r, c });
    else setHover(null);
  };

  return (
    <div ref={containerRef} className="relative h-60 w-full select-none">
      <canvas
        ref={canvasRef}
        aria-label="Category pivot heatmap"
        style={{ width: size.width, height: size.height }}
        className="block w-full h-full cursor-pointer"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHover(null)}
        onClick={() => {
          if (hover && onCellClick) onCellClick(data.rows[hover.r], data.cols[hover.c]);
        }}
      />
      {hover && (
        <div className="pointer-events-none absolute right-2 top-1 rounded-control border border-hairline-strong bg-elevated px-2.5 py-1 font-mono text-[10px] text-ink-primary tabular-nums">
          {data.rows[hover.r]} × {data.cols[hover.c]}: {data.counts[hover.r][hover.c] > 0 ? formatCompactNumber(data.values[hover.r][hover.c]) : '—'} (n={data.counts[hover.r][hover.c]})
        </div>
      )}
    </div>
  );
});

CanvasPivotHeatmap.displayName = 'CanvasPivotHeatmap';
