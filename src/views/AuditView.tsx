import React, { useState } from 'react';
import { Download, Search, X } from 'lucide-react';
import { useDecisionOs } from '../services/decisionOsStore.tsx';
import { VirtualizedDataTable } from '../components/VirtualizedDataTable.tsx';
import {
  exportAuditLogCsv,
  exportAuditLogJson,
  exportFilteredRowsCsv,
  exportFilteredRowsJson,
} from '../services/engineExport.ts';

export const AuditView: React.FC = () => {
  const {
    activeDataset,
    activeDatasetConfig,
    effectiveRules,
    evaluation,
    filters,
    rawSearchInput,
    setRawSearchInput,
    setStatusFilter,
    clearAllFilters,
    hasActiveFilters,
    auditLog,
    openRowDrawer,
  } = useDecisionOs();

  const [tab, setTab] = useState<'records' | 'ledger'>('records');

  if (!activeDataset || !evaluation) {
    return (
      <div className="p-6 font-mono text-xs text-ink-secondary" aria-busy="true">
        Loading audit snapshot...
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-4">
      <h1 className="sr-only">Audit &amp; Governance</h1>

      {/* Sub-navigation & Export Controls */}
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-hairline bg-panel px-3 py-2">
        <div className="flex items-center gap-1" role="tablist" aria-label="Audit sections">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'records'}
            onClick={() => setTab('records')}
            className={`h-8 rounded-[4px] px-3 font-mono text-xs cursor-pointer border transition-colors ${
              tab === 'records'
                ? 'border-signal/55 bg-signal/12 text-signal'
                : 'border-transparent text-ink-secondary hover:text-ink-primary hover:bg-elevated'
            }`}
          >
            Decisions ({evaluation.summary.filteredRows.toLocaleString()})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'ledger'}
            onClick={() => setTab('ledger')}
            className={`h-8 rounded-[4px] px-3 font-mono text-xs cursor-pointer border transition-colors ${
              tab === 'ledger'
                ? 'border-signal/55 bg-signal/12 text-signal'
                : 'border-transparent text-ink-secondary hover:text-ink-primary hover:bg-elevated'
            }`}
          >
            Audit Log ({auditLog.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {tab === 'records' ? (
            <>
              <button
                type="button"
                onClick={() => exportFilteredRowsCsv(activeDataset, evaluation, effectiveRules, activeDatasetConfig.overrides)}
                className="h-8 rounded-[4px] inline-flex items-center gap-1.5 px-3 border border-hairline bg-elevated font-mono text-[11px] text-ink-primary hover:border-hairline-strong cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" /> CSV
              </button>
              <button
                type="button"
                onClick={() => exportFilteredRowsJson(activeDataset, evaluation, effectiveRules, activeDatasetConfig.overrides)}
                className="h-8 rounded-[4px] inline-flex items-center gap-1.5 px-3 border border-hairline bg-elevated font-mono text-[11px] text-ink-primary hover:border-hairline-strong cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" /> JSON
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => exportAuditLogCsv(auditLog)}
                className="h-8 rounded-[4px] inline-flex items-center gap-1.5 px-3 border border-hairline bg-elevated font-mono text-[11px] text-ink-primary hover:border-hairline-strong cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" /> CSV
              </button>
              <button
                type="button"
                onClick={() => exportAuditLogJson(auditLog)}
                className="h-8 rounded-[4px] inline-flex items-center gap-1.5 px-3 border border-hairline bg-elevated font-mono text-[11px] text-ink-primary hover:border-hairline-strong cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" /> JSON
              </button>
            </>
          )}
        </div>
      </header>

      {tab === 'records' ? (
        <div className="space-y-3">
          {/* Search & Status Filter Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <label htmlFor="audit-search" className="sr-only">Search records</label>
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <input
                id="audit-search"
                type="text"
                value={rawSearchInput}
                onChange={(e) => setRawSearchInput(e.target.value)}
                placeholder="Search any categorical or ID field..."
                className="w-full h-9 rounded-[4px] pl-9 pr-3 bg-panel border border-hairline text-xs text-ink-primary placeholder:text-ink-muted"
              />
            </div>
            <label htmlFor="audit-status-filter" className="sr-only">Filter by status</label>
            <select
              id="audit-status-filter"
              value={filters.statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof filters.statusFilter)}
              className="h-9 rounded-[4px] bg-panel border border-hairline px-3 font-mono text-xs text-ink-primary cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="flagged">Flagged (non-pass)</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="pass">Pass</option>
              <option value="overridden">Manually Overridden</option>
            </select>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="h-9 rounded-[4px] inline-flex items-center gap-1.5 px-3 border border-critical/45 bg-critical/12 font-mono text-[11px] text-critical hover:bg-critical/20 cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" /> Clear Filters
              </button>
            )}
          </div>

          <VirtualizedDataTable
            dataset={activeDataset}
            evaluation={evaluation}
            rules={effectiveRules}
            overrides={activeDatasetConfig.overrides}
            roleOverrides={activeDatasetConfig.roleOverrides}
            droppedColumns={activeDatasetConfig.droppedColumns}
            onRowClick={openRowDrawer}
            height={520}
          />
        </div>
      ) : (
        <div className="rounded-[6px] border border-hairline bg-panel overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-elevated border-b border-hairline font-mono text-[10px] uppercase tracking-wider text-ink-secondary">
              <tr>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">Dataset</th>
                <th className="px-4 py-2.5">Event</th>
                <th className="px-4 py-2.5">Summary</th>
                <th className="px-4 py-2.5">Details / Reason</th>
                <th className="px-4 py-2.5">Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {auditLog.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-ink-secondary">
                    No governance events yet. Override a row, adjust a column role, ingest a file, or commit a simulation run to populate the audit log.
                  </td>
                </tr>
              ) : (
                auditLog.map((e) => (
                  <tr key={e.id} className="hover:bg-elevated/60 transition-colors">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-ink-secondary whitespace-nowrap tabular-nums">
                      {new Date(e.timestamp).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-ink-primary/90 whitespace-nowrap">
                      {e.datasetName}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[10px] uppercase text-signal whitespace-nowrap">
                      {e.type.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-2.5 text-ink-primary font-medium whitespace-nowrap">
                      {e.summary}
                    </td>
                    <td className="px-4 py-2.5 text-ink-secondary max-w-md">
                      {e.details}
                      {(e.previousValue || e.nextValue) && (
                        <span className="ml-2 font-mono text-[10px] text-ink-secondary">
                          [{e.previousValue || '—'} → {e.nextValue || '—'}]
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-ink-secondary whitespace-nowrap">
                      {e.actor}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
