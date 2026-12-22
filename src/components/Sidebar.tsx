import React from 'react';
import { LayoutGrid, SlidersHorizontal, ClipboardList, Database } from 'lucide-react';
import { usePlatform } from '../services/platformStore.tsx';

interface SidebarProps {
  activeView: string;
  onSelectView: (view: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeView, onSelectView }) => {
  const { state, overviewMetrics, activeDatasetRuns } = usePlatform();

  const navItems = [
    {
      id: 'overview',
      label: 'Overview',
      meta: `${overviewMetrics.openCriticalCount} open critical`,
      icon: LayoutGrid,
    },
    {
      id: 'workbench',
      label: 'Workbench',
      meta: `${activeDatasetRuns.length} committed runs`,
      icon: SlidersHorizontal,
    },
    {
      id: 'audit',
      label: 'Audit & Governance',
      meta: `${state.auditLog.length} events`,
      icon: ClipboardList,
    },
    {
      id: 'datasets',
      label: 'Datasets & Ingest',
      meta: `${state.datasets.length} loaded`,
      icon: Database,
    },
  ];

  return (
    <aside className="w-60 bg-[#0E141B] border-r border-[#1E2733] flex flex-col shrink-0 h-full select-none">
      {/* Brand Wordmark */}
      <div className="h-13 px-5 border-b border-[#1E2733] flex items-center">
        <span className="text-sm font-semibold tracking-tight text-[#EDF2F7] whitespace-nowrap">
          Decision OS
        </span>
      </div>

      {/* Primary Navigation */}
      <nav className="p-3 space-y-1 flex-1" aria-label="Primary navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectView(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors cursor-pointer border ${
                isActive
                  ? 'bg-[#151D27] border-[#2C3949] text-[#EDF2F7]'
                  : 'bg-transparent border-transparent text-[#8492A6] hover:text-[#EDF2F7] hover:bg-[#10161E]'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#D4AD63]' : 'text-[#64748B]'}`} />
              <div className="min-w-0">
                <div className="text-xs font-medium whitespace-nowrap truncate">{item.label}</div>
                <div className="text-[11px] font-mono text-[#64748B] truncate tabular-nums">{item.meta}</div>
              </div>
            </button>
          );
        })}
      </nav>

      {/* Active Policy Snapshot */}
      <div className="p-4 border-t border-[#1E2733] space-y-1.5 text-[11px] font-mono text-[#8492A6]">
        <div className="text-[#C1CBD8] font-medium truncate">{state.policy.name}</div>
        <div className="tabular-nums">SLA ≥ {state.policy.slaTargetPct.toFixed(1)}% · Res ≤ {state.policy.maxResolutionHrs.toFixed(1)}h</div>
        <div className="tabular-nums">CSAT ≥ {state.policy.minSatisfactionScore.toFixed(2)} · Backlog ≤ {state.policy.backlogCriticalPct.toFixed(1)}%</div>
      </div>

      {/* Operator */}
      <div className="px-4 py-3 border-t border-[#1E2733] flex items-center justify-between text-xs">
        <span className="text-[#C1CBD8] font-medium truncate">{state.operatorName}</span>
        <span className="text-[11px] font-mono text-[#64748B]">Local</span>
      </div>
    </aside>
  );
};

export default Sidebar;
