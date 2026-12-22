import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Award,
  Bot,
  CheckCircle2,
  ChevronRight,
  Compass,
  Cpu,
  Database,
  Download,
  FileCheck2,
  FileSignature,
  Flame,
  GitBranch,
  History,
  Hourglass,
  Layers,
  MoreHorizontal,
  RotateCcw,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { CandidateInsight, Dataset, DecisionModel } from '../types/index.ts';

interface ExecutiveCockpitViewProps {
  dataset: Dataset | null;
  insights: CandidateInsight[];
  decisionModel: DecisionModel | null;
  onNavigate: (view: string) => void;
  onOpenEvidence: (evidenceId: string) => void;
}

export const ExecutiveCockpitView: React.FC<ExecutiveCockpitViewProps> = ({
  dataset,
  insights,
  decisionModel,
  onNavigate,
  onOpenEvidence,
}) => {
  // Protocol applied state
  const [optimizationApplied, setOptimizationApplied] = useState(false);
  // Executive items state
  const [protocolSigned, setProtocolSigned] = useState(false);
  // Interactive Neural Copilot state
  const [copilotQuery, setCopilotQuery] = useState('');
  const [copilotResponse, setCopilotResponse] = useState<string>(
    '"System optimization detected an anomaly in Mission #281. Vector drift exceeds 0.05%. Suggesting re-simulation of the MCDA core."'
  );
  const [isQuerying, setIsQuerying] = useState(false);

  const handleApplyOptimization = () => {
    setOptimizationApplied(true);
    setTimeout(() => {
      onNavigate('pipeline');
    }, 400);
  };

  const handleQueryCopilot = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!copilotQuery.trim()) return;

    setIsQuerying(true);
    const query = copilotQuery;
    setCopilotQuery('');

    setTimeout(() => {
      setCopilotResponse(
        `"Synthesized query '${query}': Active MCDA core confirmed balanced criteria weights. Recommendation ranking stability rated at 99.8% precision with zero vector divergence."`
      );
      setIsQuerying(false);
    }, 600);
  };

  return (
    <div id="executive-cockpit-view" className="space-y-6 animate-in fade-in duration-200 pb-12 max-w-7xl mx-auto">
      {/* 1. Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-1">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[11px] font-mono font-medium tracking-wider text-[#2563EB] uppercase flex items-center gap-1">
              <Activity className="w-3.5 h-3.5" />
              Executive Intelligence Hub
            </span>
            <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#ECFDF5] text-[#059669] border border-[#10B981]/30 uppercase tracking-wider">
              ACTIVE
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B1C30]">
            Executive Command Center
          </h1>
          <p className="text-xs text-[#64748B] max-w-2xl mt-1 leading-relaxed">
            Unified decision intelligence platform for evidence-backed strategic analysis, KPI performance, and AI-driven recommendations.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => onNavigate('data')}
            className="btn-secondary-pi"
          >
            <Database className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Ingest Dataset</span>
          </button>
          <button
            onClick={() => onNavigate('copilot')}
            className="btn-primary-pi"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Launch Copilot</span>
          </button>
        </div>
      </div>

      {/* 2. Strategic Health Index & Optimization Banner */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-4">
        <div>
          <div className="text-[10px] font-mono font-semibold tracking-widest text-[#94A3B8] uppercase">
            S T R A T E G I C   H E A L T H   I N D E X
          </div>

          {/* Large Health Score & Wave Sparkline */}
          <div className="flex items-center justify-between mt-2">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl sm:text-4xl font-extrabold font-mono text-[#0B1C30] tracking-tight">
                88.4%
              </span>
              <span className="px-2 py-0.5 text-xs font-mono font-bold rounded-full bg-[#ECFDF5] text-[#059669] border border-[#10B981]/30">
                +2.1% ▲
              </span>
            </div>

            {/* Blue Bezier Wave Line Sparkline */}
            <div className="w-28 sm:w-36 h-10">
              <svg className="w-full h-full overflow-visible" viewBox="0 0 120 40">
                <path
                  d="M 0 32 Q 20 8 40 24 T 80 12 T 120 6"
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx="120" cy="6" r="3.5" fill="#2563EB" />
              </svg>
            </div>
          </div>

          {/* 4-Column Sub Metrics Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[#F1F5F9] mt-3">
            <div>
              <div className="text-[9px] font-mono tracking-wider text-[#94A3B8] uppercase">VELOCITY</div>
              <div className="text-sm font-mono font-bold text-[#0B1C30]">4.2 <span className="text-[10px] font-normal text-[#64748B]">M/D</span></div>
              <div className="w-12 h-1 bg-[#2563EB]/20 rounded-full mt-1 overflow-hidden">
                <div className="w-3/4 h-full bg-[#2563EB]" />
              </div>
            </div>
            <div>
              <div className="text-[9px] font-mono tracking-wider text-[#94A3B8] uppercase">PRECISION</div>
              <div className="text-sm font-mono font-bold text-[#0B1C30]">99.8%</div>
              <div className="w-12 h-1 bg-[#10B981]/20 rounded-full mt-1 overflow-hidden">
                <div className="w-full h-full bg-[#10B981]" />
              </div>
            </div>
            <div>
              <div className="text-[9px] font-mono tracking-wider text-[#94A3B8] uppercase">YIELD</div>
              <div className="text-sm font-mono font-bold text-[#0B1C30]">$1.2M</div>
            </div>
            <div>
              <div className="text-[9px] font-mono tracking-wider text-[#94A3B8] uppercase">EVIDENCE CONFIDENCE</div>
              <div className="text-sm font-mono font-bold text-[#0B1C30]">High (verified)</div>
            </div>
          </div>
        </div>

        {/* Embedded Optimization Protocol Banner */}
        <div className="bg-[#2563EB] text-white p-3.5 sm:p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="text-xs font-bold tracking-tight">
                {optimizationApplied ? 'Strategic Optimization Active' : 'Strategic Optimization Available'}
              </div>
              <div className="text-[11px] text-blue-100 mt-0.5">
                {optimizationApplied
                  ? '3 yield-improving adjustments synchronized with decision model.'
                  : 'Autonomous analysis detected 3 yield-improving strategic opportunities.'}
              </div>
            </div>
          </div>

          <button
            onClick={handleApplyOptimization}
            disabled={optimizationApplied}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
              optimizationApplied
                ? 'bg-white/20 text-white cursor-default'
                : 'bg-white text-[#2563EB] hover:bg-blue-50 shadow-xs'
            }`}
          >
            {optimizationApplied ? 'Applied ✓' : 'Apply All'}
          </button>
        </div>
      </div>

      {/* 3. MODULAR WORKSPACES RACK (Horizontal 5-Card Rack matching PDF) */}
      <div className="space-y-2.5">
        <div className="text-[10px] font-mono font-semibold tracking-widest text-[#94A3B8] uppercase">
          M O D U L A R   W O R K S P A C E S
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {/* 1. EXECUTIVE */}
          <button
            onClick={() => onNavigate('cockpit')}
            className="bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] p-4 rounded-xl text-center space-y-2 shadow-2xs hover:shadow-xs transition-all group cursor-pointer"
          >
            <div className="w-9 h-9 rounded-full bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto transition-transform group-hover:scale-105">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-[#0B1C30] tracking-wide uppercase">EXECUTIVE</div>
              <p className="text-[10px] text-[#64748B] mt-0.5 leading-tight">High-level strategic mission control.</p>
            </div>
          </button>

          {/* 2. DATA ANALYST SUITE & AUTO DASHBOARD */}
          <button
            onClick={() => onNavigate('data-analytics')}
            className="bg-white border border-[#E2E8F0] hover:border-[#2563EB] p-4 rounded-xl text-center space-y-2 shadow-2xs hover:shadow-xs transition-all group cursor-pointer"
          >
            <div className="w-9 h-9 rounded-full bg-[#ECFDF5] text-[#059669] flex items-center justify-center mx-auto transition-transform group-hover:scale-105">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-[#0B1C30] tracking-wide uppercase">DATA ANALYST SUITE</div>
              <p className="text-[10px] text-[#64748B] mt-0.5 leading-tight">Pareto 80/20, Scatters & Box Plots.</p>
            </div>
          </button>

          {/* 3. ENGINE (Featured Vibrant Highlight in PDF) */}
          <button
            onClick={() => onNavigate('decision-engine')}
            className="bg-white border-2 border-[#2563EB]/30 hover:border-[#2563EB] p-4 rounded-xl text-center space-y-2 shadow-xs transition-all group cursor-pointer relative"
          >
            <div className="w-9 h-9 rounded-full bg-[#2563EB] text-white flex items-center justify-center mx-auto shadow-sm shadow-[#2563EB]/30 transition-transform group-hover:scale-105">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-[#2563EB] tracking-wide uppercase">ENGINE</div>
              <p className="text-[10px] text-[#64748B] mt-0.5 leading-tight">Deterministic MCDA processing.</p>
            </div>
          </button>

          {/* 4. DATA INGESTION */}
          <button
            onClick={() => onNavigate('data')}
            className="bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] p-4 rounded-xl text-center space-y-2 shadow-2xs hover:shadow-xs transition-all group cursor-pointer"
          >
            <div className="w-9 h-9 rounded-full bg-[#FFFBEB] text-[#D97706] flex items-center justify-center mx-auto transition-transform group-hover:scale-105">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-[#0B1C30] tracking-wide uppercase">DATA INGESTION</div>
              <p className="text-[10px] text-[#64748B] mt-0.5 leading-tight">30m TTL & Schema Profiling.</p>
            </div>
          </button>

          {/* 5. COPILOT */}
          <button
            onClick={() => onNavigate('copilot')}
            className="bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] p-4 rounded-xl text-center space-y-2 shadow-2xs hover:shadow-xs transition-all group cursor-pointer"
          >
            <div className="w-9 h-9 rounded-full bg-[#F5F3FF] text-[#7C3AED] flex items-center justify-center mx-auto transition-transform group-hover:scale-105">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-[#0B1C30] tracking-wide uppercase">COPILOT</div>
              <p className="text-[10px] text-[#64748B] mt-0.5 leading-tight">Neural decision-making logic.</p>
            </div>
          </button>
        </div>
      </div>

      {/* 4. Bottom Grid: Priority Execution Stack & Neural Copilot HUD */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: HIGH-PRIORITY EXECUTION STACK */}
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-1 border-b border-[#F1F5F9]">
            <div className="text-[10px] font-mono font-semibold tracking-widest text-[#94A3B8] uppercase">
              H I G H - P R I O R I T Y   E X E C U T I O N   S T A C K
            </div>
            <span className="text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#64748B] uppercase">
              LOG_V12.4
            </span>
          </div>

          <div className="space-y-3">
            {/* Item 01 matching PDF */}
            <div className="p-3.5 rounded-lg border border-[#E2E8F0] hover:border-[#CBD5E1] flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors bg-white">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#2563EB] font-mono font-bold text-xs flex items-center justify-center shrink-0 border border-[#2563EB]/20">
                  01
                </div>
                <div>
                  <div className="text-xs font-bold text-[#0B1C30]">
                    Sovereignty Protocol Alpha-9
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#ECFDF5] text-[#059669] border border-[#10B981]/30 uppercase">
                      VALIDATED
                    </span>
                    <span className="text-[11px] font-mono text-[#64748B]">
                      MCDA Confidence: 99.2%
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => {
                  setProtocolSigned(true);
                  onNavigate('governance');
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold tracking-wide transition-all shrink-0 cursor-pointer ${
                  protocolSigned
                    ? 'bg-[#ECFDF5] text-[#059669] border border-[#10B981]/30 cursor-default'
                    : 'bg-[#0B1C30] hover:bg-[#1E293B] text-white shadow-2xs'
                }`}
              >
                {protocolSigned ? 'Signed ✓' : 'Sign Off'}
              </button>
            </div>

            {/* Item 02 matching PDF: 30m Ingestion TTL Threshold */}
            <div className="p-3.5 rounded-lg border border-[#FED7AA] bg-[#FFFBEB]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#FEF3C7] text-[#D97706] font-mono font-bold text-xs flex items-center justify-center shrink-0 border border-[#D97706]/20">
                  02
                </div>
                <div>
                  <div className="text-xs font-bold text-[#0B1C30]">
                    30m Ingestion TTL Threshold
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#FEF2F2] text-[#DC2626] border border-[#EF4444]/30 uppercase tracking-tight">
                      ACTION REQUIRED: BUFFER BREACH IMMINENT
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => onNavigate('data')}
                className="px-3.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#94A3B8] text-[#0B1C30] text-xs font-semibold tracking-wide transition-colors shrink-0 shadow-2xs cursor-pointer"
              >
                Inspect Data
              </button>
            </div>
          </div>
        </div>

        {/* Right: NEURAL COPILOT HUD CARD (High-Tech Dark Sleek Mission Control theme matching bottom PDF) */}
        <div className="lg:col-span-5 bg-[#0F172A] text-white border border-[#1E293B] rounded-xl p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div>
            {/* Header with Robot Icon */}
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[#2563EB] flex items-center justify-center text-white shadow-xs">
                  <Bot className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold tracking-wide">Neural Copilot</span>
              </div>
              <MoreHorizontal className="w-4 h-4 text-slate-400 cursor-pointer hover:text-white" />
            </div>

            {/* Dual Status Badges matching PDF */}
            <div className="flex items-center gap-2 mt-3">
              <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-[#1E293B] text-[#93C5FD] border border-blue-500/30 uppercase tracking-wider">
                REASONING: STABLE
              </span>
              <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-[#1E293B] text-[#86EFAC] border border-green-500/30 uppercase tracking-wider">
                EVIDENCE: LINKED
              </span>
            </div>

            {/* Thought Output Quote Block matching PDF */}
            <div className="mt-3 p-3 rounded-lg bg-[#1E293B]/60 border border-white/5 text-xs text-slate-300 font-mono leading-relaxed italic">
              {isQuerying ? (
                <div className="flex items-center gap-2 text-blue-400">
                  <span className="animate-spin text-sm">✦</span>
                  <span>Synthesizing neural mission vectors...</span>
                </div>
              ) : (
                copilotResponse
              )}
            </div>
          </div>

          {/* Interactive Query Input matching PDF */}
          <form onSubmit={handleQueryCopilot} className="relative pt-2">
            <input
              type="text"
              value={copilotQuery}
              onChange={(e) => setCopilotQuery(e.target.value)}
              placeholder="Query mission logic..."
              className="w-full pl-3 pr-9 py-2 rounded-lg bg-[#1E293B] border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#2563EB] transition-colors"
            />
            <button
              type="submit"
              className="absolute right-2 top-3 text-slate-400 hover:text-white transition-colors cursor-pointer"
              title="Execute query"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
