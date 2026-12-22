import React, { useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import {
  ColumnarDataset,
  RowOverride,
  SemanticRole,
  SnapshotEvaluation,
  ThresholdRule,
  WorkflowStatus,
} from '../types/engine.ts';
import {
  formatCompactNumber,
  getCellDisplayValue,
  getEffectiveRole,
  STATUS_FROM_CODE,
} from '../services/columnarEngine.ts';
import { StatusBadge } from './StatusBadge.tsx';

interface VirtualizedDataTableProps {
  dataset: ColumnarDataset;
  evaluation: SnapshotEvaluation;
  rules: ThresholdRule[];
  overrides: Record<number, RowOverride>;
  roleOverrides: Record<string, SemanticRole>;
  droppedColumns: string[];
  onRowClick: (rowIndex: number) => void;
  height?: number;
}

const ROW_HEIGHT = 38;
const OVERSCAN = 12;

export function statusTextColor(status: WorkflowStatus): string {
  switch (status) {
    case 'critical':
    case 'escalated':
      return 'text-critical';
    case 'warning':
    case 'review':
      return 'text-warning';
    case 'override':
      return 'text-signal';
    default:
      return 'text-pass';
  }
}

export const VirtualizedDataTable: React.FC<VirtualizedDataTableProps> = React.memo(({
  dataset,
  evaluation,
  rules,
  overrides,
  roleOverrides,
  droppedColumns,
  onRowClick,
  height = 500,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [sortKey, setSortKey] = useState<string>('__risk__');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const visibleColumns = useMemo(
    () =>
      dataset.profile.columns
        .filter((c) => getEffectiveRole(c, roleOverrides, droppedColumns) !== 'ignored')
        .slice(0, 8),
    [dataset.profile.columns, roleOverrides, droppedColumns]
  );

  const activeRules = useMemo(() => rules.filter((r) => r.enabled), [rules]);

  // Fast index sorting directly on TypedArrays
  const sortedIndices = useMemo(() => {
    const src = Array.from(evaluation.matchedIndices);
    const dir = sortDir === 'asc' ? 1 : -1;

    if (sortKey === '__risk__') {
      src.sort((a, b) => (evaluation.riskScores[a] - evaluation.riskScores[b]) * dir);
    } else if (sortKey === '__status__') {
      src.sort((a, b) => (evaluation.effectiveStatusCodes[a] - evaluation.effectiveStatusCodes[b]) * dir);
    } else if (sortKey === '__row__') {
      src.sort((a, b) => (a - b) * dir);
    } else {
      const col = dataset.profile.columns.find((c) => c.name === sortKey);
      if (col) {
        const vec = dataset.vectors[col.index];
        if (vec.kind === 'dictionary') {
          src.sort((a, b) => {
            const sa = vec.codes[a] === 0 ? '' : vec.dictionary[vec.codes[a] - 1] || '';
            const sb = vec.codes[b] === 0 ? '' : vec.dictionary[vec.codes[b] - 1] || '';
            return sa.localeCompare(sb) * dir;
          });
        } else {
          src.sort((a, b) => {
            const va = vec.data[a];
            const vb = vec.data[b];
            const na = Number.isNaN(va);
            const nb = Number.isNaN(vb);
            if (na && nb) return 0;
            if (na) return 1;
            if (nb) return -1;
            return (va - vb) * dir;
          });
        }
      }
    }
    return src;
  }, [evaluation.matchedIndices, evaluation.riskScores, evaluation.effectiveStatusCodes, sortKey, sortDir, dataset]);

  const toggleSort = (key: string) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const totalRows = sortedIndices.length;
  const totalHeight = totalRows * ROW_HEIGHT;
  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const visibleCount = Math.ceil(height / ROW_HEIGHT) + OVERSCAN * 2;
  const endIdx = Math.min(totalRows, startIdx + visibleCount);

  const visibleSlice = sortedIndices.slice(startIdx, endIdx);

  const renderSortIcon = (key: string) => {
    if (sortKey !== key) return null;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 inline ml-1 text-signal" aria-hidden="true" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ml-1 text-signal" aria-hidden="true" />
    );
  };

  const minTableWidth = 460 + visibleColumns.length * 132;

  return (
    <div className="rounded-[6px] border border-hairline bg-panel flex flex-col overflow-hidden">
      {/* Info strip */}
      <div className="px-4 py-2 border-b border-hairline bg-elevated/50 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-ink-secondary">
        <span>
          <span className="text-ink-primary tabular-nums">{totalRows.toLocaleString()}</span> matched rows
          {totalRows > 0 && (
            <span className="text-ink-secondary"> · rendering {startIdx + 1}–{endIdx}</span>
          )}
        </span>
        <span className="text-ink-secondary">Select row to inspect &amp; override</span>
      </div>

      {/* Scroll viewport */}
      <div
        ref={scrollRef}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        style={{ height }}
        className="overflow-auto relative"
        role="region"
        aria-label="Evaluated records table"
      >
        <div style={{ minWidth: minTableWidth }} role="table">
          {/* Sticky Header */}
          <div
            role="row"
            className="sticky top-0 z-10 flex items-center h-9 bg-elevated border-b border-hairline text-[10px] font-mono uppercase tracking-wider text-ink-secondary"
          >
            <button
              type="button"
              onClick={() => toggleSort('__row__')}
              className="w-16 shrink-0 h-full px-3 text-left hover:text-ink-primary cursor-pointer truncate"
            >
              Row{renderSortIcon('__row__')}
            </button>
            <button
              type="button"
              onClick={() => toggleSort('__status__')}
              className="w-28 shrink-0 h-full px-2 text-left hover:text-ink-primary cursor-pointer truncate"
            >
              Status{renderSortIcon('__status__')}
            </button>
            <button
              type="button"
              onClick={() => toggleSort('__risk__')}
              className="w-16 shrink-0 h-full px-2 text-right hover:text-ink-primary cursor-pointer truncate"
            >
              Risk{renderSortIcon('__risk__')}
            </button>
            <div className="w-52 shrink-0 px-3 text-left truncate">Triggered Rule / Driver</div>
            {visibleColumns.map((col) => (
              <button
                key={col.name}
                type="button"
                onClick={() => toggleSort(col.name)}
                className="flex-1 min-w-[116px] h-full px-3 text-left hover:text-ink-primary cursor-pointer truncate"
                title={col.name}
              >
                {col.name}
                {renderSortIcon(col.name)}
              </button>
            ))}
          </div>

          {totalRows === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-ink-secondary">
              No records match the active filters or search query.
            </div>
          ) : (
            <div style={{ height: totalHeight, position: 'relative' }} role="rowgroup">
              <div style={{ transform: `translateY(${startIdx * ROW_HEIGHT}px)` }}>
                {visibleSlice.map((rowIdx) => {
                  const status = STATUS_FROM_CODE[evaluation.effectiveStatusCodes[rowIdx]];
                  const risk = evaluation.riskScores[rowIdx];
                  const ruleIdx = evaluation.primaryRuleIndex[rowIdx];
                  const rule = ruleIdx >= 0 ? activeRules[ruleIdx] : undefined;
                  const ov = overrides[rowIdx];

                  let driverText = 'Within thresholds';
                  if (ov) {
                    driverText = `Override: ${ov.reason}`;
                  } else if (rule && status !== 'pass') {
                    const colIdx = dataset.columnNames.indexOf(rule.columnName);
                    const val = colIdx >= 0 ? getCellDisplayValue(dataset, colIdx, rowIdx) : '—';
                    const thr = status === 'critical' ? rule.criticalThreshold : rule.warningThreshold;
                    driverText = `${rule.columnName} (${val}) ${rule.operator} ${formatCompactNumber(thr)}`;
                  }

                  return (
                    <div
                      key={rowIdx}
                      role="row"
                      tabIndex={0}
                      onClick={() => onRowClick(rowIdx)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onRowClick(rowIdx);
                        }
                      }}
                      style={{ height: ROW_HEIGHT }}
                      className="flex items-center border-b border-hairline/70 text-[12px] hover:bg-elevated/80 focus-visible:bg-elevated cursor-pointer transition-colors duration-100 ease-out"
                    >
                      <div className="w-16 shrink-0 px-3 font-mono text-[11px] text-ink-secondary tabular-nums">
                        #{rowIdx + 1}
                      </div>
                      <div className="w-28 shrink-0 px-2">
                        <StatusBadge status={status} compact />
                      </div>
                      <div className="w-16 shrink-0 px-2 font-mono text-[11px] text-right tabular-nums text-ink-primary">
                        {risk.toFixed(1)}
                      </div>
                      <div className="w-52 shrink-0 px-3 font-mono text-[11px] text-ink-secondary truncate" title={driverText}>
                        {driverText}
                      </div>
                      {visibleColumns.map((col) => (
                        <div
                          key={col.name}
                          className={`flex-1 min-w-[116px] px-3 truncate ${
                            col.detectedType === 'numeric' || col.detectedType === 'datetime'
                              ? 'font-mono text-[11px] text-ink-primary/90 tabular-nums'
                              : 'text-[12px] text-ink-primary/90'
                          }`}
                        >
                          {getCellDisplayValue(dataset, col.index, rowIdx)}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

VirtualizedDataTable.displayName = 'VirtualizedDataTable';
