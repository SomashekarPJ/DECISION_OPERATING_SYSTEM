import React, { useState } from 'react';
import { CheckSquare, Download, FileSpreadsheet, Info, Square } from 'lucide-react';
import { downloadCsvString, downloadSvgChartAsPng } from '../services/svgPngExporter';

interface SvgChartFrameProps {
  chartId: string;
  title: string;
  subtitle?: string;
  footerStamp: string;
  svgRef: React.RefObject<SVGSVGElement | null>;
  selectedForReport: boolean;
  onToggleSelectForReport: (chartId: string) => void;
  csvContent?: string;
  onExportLogged?: (label: string, format: 'PNG' | 'CSV') => void;
  onExplain?: (chartId: string) => void;
  children: React.ReactNode;
  className?: string;
  headerRightExtra?: React.ReactNode;
}

export const SvgChartFrame: React.FC<SvgChartFrameProps> = ({
  chartId,
  title,
  subtitle,
  footerStamp,
  svgRef,
  selectedForReport,
  onToggleSelectForReport,
  csvContent,
  onExportLogged,
  onExplain,
  children,
  className = '',
  headerRightExtra,
}) => {
  const [busy, setBusy] = useState(false);

  const handlePng = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!svgRef.current || busy) return;
    setBusy(true);
    try {
      await downloadSvgChartAsPng(svgRef.current, `decisionos-${chartId}`, {
        title,
        subtitle,
        footer: footerStamp,
      });
      onExportLogged?.(title, 'PNG');
    } catch {
      // ignore export abort
    } finally {
      setBusy(false);
    }
  };

  const handleCsv = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!csvContent) return;
    downloadCsvString(csvContent, `decisionos-${chartId}.csv`);
    onExportLogged?.(title, 'CSV');
  };

  return (
    <div
      className={`dos-card flex flex-col p-4 transition-shadow ${
        selectedForReport ? 'ring-1 ring-accent/40' : ''
      } ${className}`}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-[14px] font-semibold leading-snug text-ink-primary">{title}</h3>
          {subtitle && (
            <p className="mt-0.5 truncate text-[11px] text-ink-muted">{subtitle}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1 no-print">
          {headerRightExtra}
          {onExplain && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onExplain(chartId);
              }}
              title="Explain this chart in plain English"
              aria-label={`Explain ${title}`}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-transparent px-1.5 text-[10.5px] font-semibold text-ink-muted transition-colors hover:border-hairline hover:bg-surface-subtle hover:text-accent whitespace-nowrap shrink-0"
            >
              <Info className="h-3.5 w-3.5" />
              <span>Explain</span>
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelectForReport(chartId);
            }}
            title={selectedForReport ? 'Included in Decision Report (click to remove)' : 'Include in Decision Report'}
            aria-label={selectedForReport ? `Remove ${title} from Decision Report` : `Include ${title} in Decision Report`}
            className={`inline-flex h-7 items-center gap-1 rounded-lg border px-1.5 text-[10.5px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
              selectedForReport
                ? 'border-accent/40 bg-accent-soft text-accent'
                : 'border-transparent text-ink-muted hover:border-hairline hover:bg-surface-subtle hover:text-ink-primary'
            }`}
          >
            {selectedForReport ? <CheckSquare className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
            <span>Report</span>
          </button>
          {csvContent && (
            <button
              type="button"
              onClick={handleCsv}
              title="Download CSV data"
              aria-label={`Download ${title} CSV`}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-ink-muted transition-colors hover:border-hairline hover:bg-surface-subtle hover:text-ink-primary whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handlePng}
            disabled={busy}
            title="Download exact 2× PNG"
            aria-label={`Download ${title} PNG`}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-ink-muted transition-colors hover:border-hairline hover:bg-surface-subtle hover:text-accent disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <div
        className={`flex-1 flex items-center justify-center min-h-0 ${
          onExplain ? 'cursor-pointer rounded-lg transition-opacity hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-accent/40' : ''
        }`}
        onClick={onExplain ? () => onExplain(chartId) : undefined}
        onKeyDown={
          onExplain
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onExplain(chartId);
                }
              }
            : undefined
        }
        role={onExplain ? 'button' : undefined}
        tabIndex={onExplain ? 0 : undefined}
        title={onExplain ? `Click to explain ${title}` : undefined}
      >
        {children}
      </div>
    </div>
  );
};
