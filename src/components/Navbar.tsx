import React from 'react';
import { Database } from 'lucide-react';
import { usePlatform } from '../services/platformStore.tsx';

interface NavbarProps {
  activeView: string;
  onSelectView: (view: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activeView, onSelectView }) => {
  const {
    state,
    activeDataset,
    activeDatasetRuns,
    filters,
    setActiveDataset,
    setActiveRun,
    overviewMetrics,
  } = usePlatform();

  const viewLabels: Record<string, string> = {
    overview: 'Overview',
    workbench: 'Workbench',
    audit: 'Audit & Governance',
    datasets: 'Datasets & Ingest',
  };

  return (
    <header className="w-full h-13 bg-[#0E141B] border-b border-[#1E2733] px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0 z-30">
      {/* Left: Breadcrumb + Dataset/Run Selectors */}
      <div className="flex items-center gap-3 min-w-0">
        <span className="hidden sm:inline text-xs font-mono text-[#8492A6] whitespace-nowrap">
          {viewLabels[activeView] || 'Overview'}
        </span>
        <span className="hidden sm:inline text-[#2C3949]" aria-hidden="true">/</span>

        <div className="flex items-center gap-2 min-w-0">
          <Database className="w-3.5 h-3.5 text-[#D4AD63] shrink-0" />
          <select
            value={activeDataset?.id || ''}
            onChange={(e) => setActiveDataset(e.target.value)}
            aria-label="Active dataset"
            className="bg-[#10161E] border border-[#2C3949] px-2.5 py-1 text-xs font-medium text-[#EDF2F7] max-w-[230px] truncate cursor-pointer"
          >
            {state.datasets.map((ds) => (
              <option key={ds.id} value={ds.id}>
                {ds.name}
              </option>
            ))}
          </select>
        </div>

        {activeDatasetRuns.length > 0 && (
          <select
            value={filters.runId}
            onChange={(e) => setActiveRun(e.target.value)}
            aria-label="Active simulation run"
            className="hidden md:block bg-[#10161E] border border-[#2C3949] px-2.5 py-1 text-xs font-mono text-[#C1CBD8] max-w-[220px] truncate cursor-pointer"
          >
            {activeDatasetRuns.map((run) => (
              <option key={run.id} value={run.id}>
                {run.id} · {run.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Right: Reconciled Snapshot + Quick Ingest Action */}
      <div className="flex items-center gap-4 shrink-0">
        <div className="hidden lg:flex items-center gap-2 text-xs font-mono text-[#8492A6] tabular-nums whitespace-nowrap">
          <span className="text-[#F87171]">{overviewMetrics.openCriticalCount} open critical</span>
          <span aria-hidden="true">·</span>
          <span>{overviewMetrics.complianceRatePct.toFixed(1)}% compliant</span>
        </div>

        <button
          onClick={() => onSelectView('datasets')}
          className="px-3 py-1.5 text-xs font-semibold bg-[#D4AD63] hover:bg-[#E0BC76] text-[#0B0F14] cursor-pointer whitespace-nowrap"
        >
          Import Data
        </button>
      </div>
    </header>
  );
};

export default Navbar;
