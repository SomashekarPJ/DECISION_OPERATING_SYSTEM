import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Download, RotateCcw } from 'lucide-react';
import { usePlatform } from '../services/platformStore.tsx';
import {
  exportAuditLedgerToCsv,
  exportAuditLedgerToJson,
  exportDecisionsToCsv,
  exportDecisionsToJson,
} from '../services/platformExport.ts';
import {
  formatUtcTimestamp,
  statusColorClass,
  statusLabel,
  workflowColorClass,
  workflowLabel,
} from '../components/StatusText.tsx';
import { RiskStatus, WorkflowState } from '../types/decisionPlatform.ts';

type SortKey =
  | 'recordTitle'
  | 'category'
  | 'period'
  | 'slaCompliancePct'
  | 'resolutionHrs'
  | 'satisfactionScore'
  | 'riskScore'
  | 'effectiveStatus'
  | 'workflowState'
  | 'updatedAt';

export const AuditGovernanceView: React.FC = () => {
  const {
    state,
    activeDatasetRuns,
    activeRunDecisions,
    filteredDecisions,
    filters,
    setFilters,
    resetFilters,
    setActiveRun,
    openDecisionDrawer,
  } = usePlatform();

  const [tab, setTab] = useState<'decisions' | 'ledger'>('decisions');
  const [sortKey, setSortKey] = useState<SortKey>('riskScore');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [ledgerEntityFilter, setLedgerEntityFilter] = useState<string>('all');
  const [ledgerSearch, setLedgerSearch] = useState('');

  const categories = useMemo(
    () => Array.from(new Set(activeRunDecisions.map((d) => d.category))).sort(),
    [activeRunDecisions]
  );

  const owners = useMemo(
    () => Array.from(new Set(activeRunDecisions.map((d) => d.owner))).sort(),
    [activeRunDecisions]
  );

  const sortedDecisions = useMemo(() => {
    const statusRank: Record<RiskStatus, number> = { passing: 1, warning: 2, critical: 3 };
    return [...filteredDecisions].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'effectiveStatus') {
        cmp = statusRank[a.effectiveStatus] - statusRank[b.effectiveStatus];
      } else if (sortKey === 'slaCompliancePct' || sortKey === 'resolutionHrs' || sortKey === 'satisfactionScore' || sortKey === 'riskScore') {
        cmp = a[sortKey] - b[sortKey];
      } else {
        cmp = String(a[sortKey]).localeCompare(String(b[sortKey]));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filteredDecisions, sortKey, sortDir]);

  const filteredLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return state.auditLog.filter((e) => {
      if (ledgerEntityFilter !== 'all' && e.entityType !== ledgerEntityFilter) return false;
      if (q) {
        const hay = `${e.id} ${e.action} ${e.entityId} ${e.summary} ${e.details} ${e.actor}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.auditLog, ledgerEntityFilter, ledgerSearch]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'recordTitle' || key === 'category' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return null;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 inline ml-1 text-[#D4AD63]" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ml-1 text-[#D4AD63]" />
    );
  };

  const statusCounts = useMemo(() => {
    let critical = 0;
    let warning = 0;
    let passing = 0;
    for (const d of sortedDecisions) {
      if (d.effectiveStatus === 'critical') critical++;
      else if (d.effectiveStatus === 'warning') warning++;
      else passing++;
    }
    return { critical, warning, passing };
  }, [sortedDecisions]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#1E2733] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[#EDF2F7] tracking-tight">
            Audit & Governance
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-mono text-[#8492A6]">
            <span>{sortedDecisions.length} decision records</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#F87171]">{statusCounts.critical} critical</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#FBBF24]">{statusCounts.warning} warning</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#4ADE80]">{statusCounts.passing} passing</span>
            <span aria-hidden="true">·</span>
            <span>{state.auditLog.length} immutable events</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'decisions' ? (
            <>
              <button
                onClick={() => exportDecisionsToCsv(sortedDecisions)}
                disabled={sortedDecisions.length === 0}
                className="px-3 py-1.5 text-xs border border-[#2C3949] bg-[#10161E] hover:border-[#D4AD63] text-[#EDF2F7] flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                onClick={() => exportDecisionsToJson(sortedDecisions)}
                disabled={sortedDecisions.length === 0}
                className="px-3 py-1.5 text-xs border border-[#2C3949] bg-[#10161E] hover:border-[#D4AD63] text-[#EDF2F7] flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => exportAuditLedgerToCsv(filteredLedger)}
                disabled={filteredLedger.length === 0}
                className="px-3 py-1.5 text-xs border border-[#2C3949] bg-[#10161E] hover:border-[#D4AD63] text-[#EDF2F7] flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                onClick={() => exportAuditLedgerToJson(filteredLedger)}
                disabled={filteredLedger.length === 0}
                className="px-3 py-1.5 text-xs border border-[#2C3949] bg-[#10161E] hover:border-[#D4AD63] text-[#EDF2F7] flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#1E2733]">
        <button
          onClick={() => setTab('decisions')}
          className={`px-4 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'decisions'
              ? 'border-[#D4AD63] text-[#EDF2F7]'
              : 'border-transparent text-[#8492A6] hover:text-[#EDF2F7]'
          }`}
        >
          Decision Records ({activeRunDecisions.length})
        </button>
        <button
          onClick={() => setTab('ledger')}
          className={`px-4 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'ledger'
              ? 'border-[#D4AD63] text-[#EDF2F7]'
              : 'border-transparent text-[#8492A6] hover:text-[#EDF2F7]'
          }`}
        >
          Immutable Event Ledger ({state.auditLog.length})
        </button>
      </div>

      {tab === 'decisions' ? (
        <div className="space-y-3">
          {/* Filter Bar */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-2 border border-[#1E2733] bg-[#10161E] p-3">
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
              placeholder="Search title, ID, driver..."
              className="col-span-2 md:col-span-1 lg:col-span-2 px-2.5 py-1.5 text-xs bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7] placeholder:text-[#64748B]"
            />
            <select
              value={filters.runId}
              onChange={(e) => setActiveRun(e.target.value)}
              className="px-2 py-1.5 text-xs font-mono bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
              aria-label="Simulation run filter"
            >
              {activeDatasetRuns.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.id} ({r.summary.totalRecords})
                </option>
              ))}
            </select>
            <select
              value={filters.status}
              onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value as RiskStatus | 'all' }))}
              className="px-2 py-1.5 text-xs bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
              aria-label="Status filter"
            >
              <option value="all">All Statuses</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="passing">Passing</option>
            </select>
            <select
              value={filters.workflowState}
              onChange={(e) => setFilters((prev) => ({ ...prev, workflowState: e.target.value as WorkflowState | 'all' }))}
              className="px-2 py-1.5 text-xs bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
              aria-label="Workflow state filter"
            >
              <option value="all">All Workflow</option>
              <option value="open">Open</option>
              <option value="approved">Approved</option>
              <option value="overridden">Overridden</option>
              <option value="flagged">Flagged</option>
              <option value="escalated">Escalated</option>
              <option value="resolved">Resolved</option>
            </select>
            <select
              value={filters.category}
              onChange={(e) => setFilters((prev) => ({ ...prev, category: e.target.value }))}
              className="px-2 py-1.5 text-xs bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
              aria-label="Category filter"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <div className="flex gap-1.5">
              <select
                value={filters.owner}
                onChange={(e) => setFilters((prev) => ({ ...prev, owner: e.target.value }))}
                className="flex-1 min-w-0 px-2 py-1.5 text-xs bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
                aria-label="Owner filter"
              >
                <option value="all">All Owners</option>
                {owners.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
              <button
                onClick={resetFilters}
                className="px-2 py-1.5 text-xs border border-[#2C3949] text-[#C1CBD8] hover:text-[#EDF2F7] cursor-pointer"
                title="Reset all filters"
                aria-label="Reset all filters"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Sortable Table */}
          <div className="border border-[#1E2733] bg-[#10161E] overflow-x-auto">
            {sortedDecisions.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-sm text-[#C1CBD8]">No decision records match your active filter criteria.</p>
                <button
                  onClick={resetFilters}
                  className="px-3 py-1.5 text-xs border border-[#2C3949] text-[#EDF2F7] hover:border-[#D4AD63] cursor-pointer"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <table className="w-full text-xs">
                <thead className="bg-[#0E141B] border-b border-[#1E2733] text-[#8492A6]">
                  <tr>
                    <th className="text-left px-3 py-2.5 font-medium whitespace-nowrap">
                      <button onClick={() => handleSort('recordTitle')} className="hover:text-[#EDF2F7] cursor-pointer">
                        Record {renderSortIcon('recordTitle')}
                      </button>
                    </th>
                    <th className="text-left px-3 py-2.5 font-medium whitespace-nowrap">
                      <button onClick={() => handleSort('category')} className="hover:text-[#EDF2F7] cursor-pointer">
                        Category {renderSortIcon('category')}
                      </button>
                    </th>
                    <th className="text-left px-3 py-2.5 font-medium whitespace-nowrap">
                      <button onClick={() => handleSort('period')} className="hover:text-[#EDF2F7] cursor-pointer">
                        Period {renderSortIcon('period')}
                      </button>
                    </th>
                    <th className="text-right px-3 py-2.5 font-medium whitespace-nowrap">
                      <button onClick={() => handleSort('slaCompliancePct')} className="hover:text-[#EDF2F7] cursor-pointer">
                        SLA % {renderSortIcon('slaCompliancePct')}
                      </button>
                    </th>
                    <th className="text-right px-3 py-2.5 font-medium whitespace-nowrap">
                      <button onClick={() => handleSort('resolutionHrs')} className="hover:text-[#EDF2F7] cursor-pointer">
                        Res (h) {renderSortIcon('resolutionHrs')}
                      </button>
                    </th>
                    <th className="text-right px-3 py-2.5 font-medium whitespace-nowrap">
                      <button onClick={() => handleSort('satisfactionScore')} className="hover:text-[#EDF2F7] cursor-pointer">
                        CSAT {renderSortIcon('satisfactionScore')}
                      </button>
                    </th>
                    <th className="text-right px-3 py-2.5 font-medium whitespace-nowrap">
                      <button onClick={() => handleSort('riskScore')} className="hover:text-[#EDF2F7] cursor-pointer">
                        Risk {renderSortIcon('riskScore')}
                      </button>
                    </th>
                    <th className="text-left px-3 py-2.5 font-medium whitespace-nowrap">
                      <button onClick={() => handleSort('effectiveStatus')} className="hover:text-[#EDF2F7] cursor-pointer">
                        Status {renderSortIcon('effectiveStatus')}
                      </button>
                    </th>
                    <th className="text-left px-3 py-2.5 font-medium whitespace-nowrap">
                      <button onClick={() => handleSort('workflowState')} className="hover:text-[#EDF2F7] cursor-pointer">
                        Workflow {renderSortIcon('workflowState')}
                      </button>
                    </th>
                    <th className="text-left px-3 py-2.5 font-medium whitespace-nowrap">
                      <button onClick={() => handleSort('updatedAt')} className="hover:text-[#EDF2F7] cursor-pointer">
                        Updated {renderSortIcon('updatedAt')}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2733]">
                  {sortedDecisions.map((d) => (
                    <tr
                      key={d.id}
                      onClick={() => openDecisionDrawer(d.id)}
                      className="hover:bg-[#151D27] transition-colors cursor-pointer"
                    >
                      <td className="px-3 py-2.5 min-w-[210px]">
                        <div className="font-medium text-[#EDF2F7]">{d.recordTitle}</div>
                        <div className="text-[11px] font-mono text-[#8492A6]">
                          {d.recordId} · {d.owner}
                          {d.effectiveStatus !== d.computedStatus && (
                            <span className="text-[#FBBF24]"> · overridden</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-[#C1CBD8] whitespace-nowrap">{d.category}</td>
                      <td className="px-3 py-2.5 font-mono text-[#94A3B8] whitespace-nowrap tabular-nums">{d.period}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#EDF2F7] whitespace-nowrap">
                        {d.slaCompliancePct.toFixed(1)}%
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#EDF2F7] whitespace-nowrap">
                        {d.resolutionHrs.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#EDF2F7] whitespace-nowrap">
                        {d.satisfactionScore.toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-[#EDF2F7] whitespace-nowrap">
                        {d.riskScore.toFixed(1)}
                      </td>
                      <td className={`px-3 py-2.5 font-mono uppercase whitespace-nowrap ${statusColorClass(d.effectiveStatus)}`}>
                        {statusLabel(d.effectiveStatus)}
                      </td>
                      <td className={`px-3 py-2.5 font-mono uppercase whitespace-nowrap ${workflowColorClass(d.workflowState)}`}>
                        {workflowLabel(d.workflowState)}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-[#8492A6] whitespace-nowrap tabular-nums">
                        {formatUtcTimestamp(d.updatedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Ledger Filters */}
          <div className="flex flex-wrap items-center gap-2 border border-[#1E2733] bg-[#10161E] p-3">
            <input
              type="text"
              value={ledgerSearch}
              onChange={(e) => setLedgerSearch(e.target.value)}
              placeholder="Search event action, actor, summary, ID..."
              className="flex-1 min-w-[220px] px-2.5 py-1.5 text-xs bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7] placeholder:text-[#64748B]"
            />
            <select
              value={ledgerEntityFilter}
              onChange={(e) => setLedgerEntityFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
              aria-label="Entity type filter"
            >
              <option value="all">All Entities</option>
              <option value="decision">Decision</option>
              <option value="run">Simulation Run</option>
              <option value="policy">Policy</option>
              <option value="dataset">Dataset</option>
              <option value="record">Record</option>
            </select>
          </div>

          <div className="border border-[#1E2733] bg-[#10161E] overflow-x-auto">
            {filteredLedger.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#8492A6]">
                No audit ledger events match the current filter.
              </div>
            ) : (
              <table className="w-full text-xs">
                <thead className="bg-[#0E141B] border-b border-[#1E2733] text-[#8492A6]">
                  <tr>
                    <th className="text-left px-3 py-2.5 font-medium whitespace-nowrap">Timestamp</th>
                    <th className="text-left px-3 py-2.5 font-medium whitespace-nowrap">Action</th>
                    <th className="text-left px-3 py-2.5 font-medium whitespace-nowrap">Entity</th>
                    <th className="text-left px-3 py-2.5 font-medium">Summary & Rationale</th>
                    <th className="text-left px-3 py-2.5 font-medium whitespace-nowrap">Transition</th>
                    <th className="text-left px-3 py-2.5 font-medium whitespace-nowrap">Actor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2733]">
                  {filteredLedger.map((entry) => (
                    <tr key={entry.id} className="hover:bg-[#151D27]/60">
                      <td className="px-3 py-2.5 font-mono text-[11px] text-[#8492A6] whitespace-nowrap tabular-nums">
                        {formatUtcTimestamp(entry.timestamp)}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-[#C1CBD8] whitespace-nowrap">
                        {entry.action}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-[#8492A6] whitespace-nowrap">
                        {entry.entityType} · {entry.entityId}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="text-[#EDF2F7] font-medium">{entry.summary}</div>
                        <div className="text-[11px] text-[#8492A6] mt-0.5">{entry.details}</div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-[#94A3B8] whitespace-nowrap">
                        {entry.previousValue ? `${entry.previousValue} → ` : ''}
                        {entry.nextValue || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-[#C1CBD8] whitespace-nowrap">{entry.actor}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
