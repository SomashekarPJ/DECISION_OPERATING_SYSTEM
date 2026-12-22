import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bot,
  Compass,
  Database,
  FileSignature,
  Flame,
  GitBranch,
  History,
  Layers,
  LayoutDashboard,
  PieChart,
  Scale,
  Search,
  Sliders,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { Dataset } from '../types/index.ts';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  datasets: Dataset[];
  selectedDataset: Dataset;
  onSelectDataset: (ds: Dataset) => void;
  onNavigate: (view: string) => void;
  onOpenUpload: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  datasets,
  selectedDataset,
  onSelectDataset,
  onNavigate,
  onOpenUpload,
}) => {
  const [query, setQuery] = useState('');

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (isOpen) {
          onClose();
        }
      }
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const navigationCommands = [
    { id: 'dashboard', label: 'Generated Dashboard', group: 'Navigation', icon: LayoutDashboard, desc: 'Interactive dynamic charts, metrics & 13 visual tiles' },
    { id: 'data', label: 'Data Ingestion & Audit', group: 'Navigation', icon: Database, desc: 'Inspect schemas, data hygiene, and upload files' },
    { id: 'pipeline', label: 'Workflow Engine', group: 'Analytics', icon: Bot, desc: 'Stage-gated multi-step data analysis and decision execution' },
    { id: 'copilot', label: 'Decision Copilot', group: 'Analytics', icon: Bot, desc: 'Scenario analysis and MCDA inquiries' },
  ];

  const filteredNav = navigationCommands.filter((cmd) =>
    cmd.label.toLowerCase().includes(query.toLowerCase()) ||
    cmd.desc.toLowerCase().includes(query.toLowerCase()) ||
    cmd.group.toLowerCase().includes(query.toLowerCase())
  );

  const filteredDatasets = datasets.filter((ds) =>
    (ds?.name || '').toLowerCase().includes(query.toLowerCase()) ||
    (ds?.description || '').toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div
      id="command-palette-backdrop"
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-start justify-center pt-20 px-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="command-palette-modal"
        className="w-full max-w-2xl rounded-lg bg-[#FFFFFF] border border-[#CBD5E1] shadow-2xl overflow-hidden flex flex-col max-h-[80vh] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Bar Header */}
        <div className="p-3.5 border-b border-[#E2E8F0] flex items-center gap-3 bg-[#F8FAFC]">
          <Search className="w-4 h-4 text-[#4F46E5] shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search commands, datasets, or navigation targets (e.g. 'War Room', 'MCDA', 'Copilot')..."
            className="flex-1 bg-transparent text-xs text-[#0B1C30] placeholder:text-[#94A3B8] focus:outline-none font-medium"
          />
          <kbd className="text-[10px] font-mono font-medium px-1.5 py-0.5 rounded bg-white text-[#464555] border border-[#CBD5E1]">
            ESC
          </kbd>
          <button
            onClick={onClose}
            className="p-1 rounded text-[#94A3B8] hover:text-[#0B1C30] hover:bg-[#E2E8F0] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results List */}
        <div className="overflow-y-auto p-3 space-y-3 divide-y divide-[#E2E8F0]">
          {/* Quick Actions */}
          <div className="space-y-1">
            <div className="text-[10px] font-mono font-bold text-[#64748B] uppercase px-2">
              Quick Actions
            </div>
            <button
              onClick={() => {
                onClose();
                onOpenUpload();
              }}
              className="w-full flex items-center justify-between p-2 rounded hover:bg-[#F1F5F9] text-left transition-colors group cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded bg-[#EEF2FF] border border-[#4F46E5]/20 flex items-center justify-center text-[#4F46E5]">
                  <Upload className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#0B1C30] group-hover:text-[#4F46E5]">
                    Upload New Dataset (.xlsx / .csv / .json)
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    Ingest tabular records and automatically run semantic profiler
                  </div>
                </div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] group-hover:text-[#4F46E5] group-hover:translate-x-0.5 transition-all" />
            </button>
          </div>

          {/* Datasets */}
          {filteredDatasets.length > 0 && (
            <div className="pt-2 space-y-1">
              <div className="text-[10px] font-mono font-bold text-[#64748B] uppercase px-2">
                Available Datasets ({filteredDatasets.length})
              </div>
              {filteredDatasets.map((ds) => {
                const isSelected = selectedDataset ? ds.id === selectedDataset.id : false;
                return (
                  <button
                    key={ds.id}
                    onClick={() => {
                      onSelectDataset(ds);
                      onClose();
                    }}
                    className={`w-full flex items-center justify-between p-2 rounded text-left transition-colors group cursor-pointer ${
                      isSelected
                        ? 'bg-[#EEF2FF] border border-[#4F46E5]/30'
                        : 'hover:bg-[#F8FAFC] border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-7 h-7 rounded flex items-center justify-center ${
                          isSelected
                            ? 'bg-[#4F46E5] text-white font-bold'
                            : 'bg-[#F1F5F9] text-[#64748B]'
                        }`}
                      >
                        <Database className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#0B1C30] group-hover:text-[#4F46E5]">
                            {ds?.name || 'Dataset'}
                          </span>
                          {isSelected && (
                            <span className="badge-verified-pi">Active</span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#64748B] truncate max-w-md">
                          {ds?.description || 'Data repository'}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-[#94A3B8]">
                      {ds.versions?.[0]?.rowCount || 0} rows
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Views Navigation */}
          <div className="pt-2 space-y-1">
            <div className="text-[10px] font-mono font-bold text-[#64748B] uppercase px-2">
              Navigation & Commands ({filteredNav.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
              {filteredNav.map((cmd) => {
                const Icon = cmd.icon;
                return (
                  <button
                    key={cmd.id}
                    onClick={() => {
                      onNavigate(cmd.id);
                      onClose();
                    }}
                    className="flex items-center gap-2.5 p-2 rounded hover:bg-[#F8FAFC] text-left transition-colors group cursor-pointer border border-transparent hover:border-[#E2E8F0]"
                  >
                    <div className="w-6 h-6 rounded bg-[#F1F5F9] group-hover:bg-[#EEF2FF] text-[#64748B] group-hover:text-[#4F46E5] flex items-center justify-center shrink-0 transition-colors">
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[#0B1C30] group-hover:text-[#4F46E5] truncate">
                        {cmd.label}
                      </div>
                      <div className="text-[10px] text-[#94A3B8] truncate">{cmd.group}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
