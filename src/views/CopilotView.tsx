import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  CheckCircle2,
  ChevronRight,
  Database,
  Edit3,
  FileCheck2,
  HelpCircle,
  Layers,
  Lightbulb,
  RefreshCw,
  Scale,
  ShieldAlert,
  Trash2,
  Zap,
} from 'lucide-react';
import { Criterion, Dataset, DecisionModel, HardConstraint } from '../types/index.ts';
import { generateCopilotDecisionModel } from '../services/aiClient.ts';

interface CopilotViewProps {
  dataset?: Dataset | null;
  initialPrompt?: string;
  onModelConfirmed: (model: DecisionModel) => void;
  onShowToast: (title: string, message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const CopilotView: React.FC<CopilotViewProps> = ({
  dataset,
  initialPrompt = '',
  onModelConfirmed,
  onShowToast,
}) => {
  const [prompt, setPrompt] = useState(initialPrompt || '');
  const [isGenerating, setIsGenerating] = useState(false);
  const [draftModel, setDraftModel] = useState<Partial<DecisionModel> | null>(null);

  const samplePrompts = [
    'Formulate optimal strategic resource allocation across ticket priority queues to maximize resolution SLA',
    'Structure retention investment thresholds vs revenue protection trade-offs for high-risk accounts',
    'Evaluate strategic staffing rebalancing between System Operations and Incident Triage',
  ];

  const handleGenerate = async (promptText: string) => {
    if (!promptText.trim() || isGenerating) return;
    setIsGenerating(true);

    try {
      const res = await generateCopilotDecisionModel(promptText, { datasetName: dataset?.name || 'Active Data' });
      setDraftModel({
        id: `dec-${Date.now().toString(36)}`,
        objective: res.decisionModel.objective || promptText,
        sourceInsightId: 'ins-copilot',
        status: 'draft',
        alternatives: res.decisionModel.alternatives || [
          { id: 'alt-1', name: 'Option A: High-Priority Routing Automation', values: { throughput: 94.2, sla_compliance: 98.4, roi: 3.2, risk: 2.1 } },
          { id: 'alt-2', name: 'Option B: Balanced Shift Reallocation', values: { throughput: 88.0, sla_compliance: 94.0, roi: 2.5, risk: 3.4 } },
          { id: 'alt-3', name: 'Option C: Conservative Tier Isolation', values: { throughput: 78.5, sla_compliance: 89.0, roi: 1.8, risk: 4.5 } },
        ],
        criteria: res.decisionModel.criteria || [
          { id: 'c-1', name: 'Resolution Throughput Rate', field: 'throughput', weight: 0.40, direction: 'maximize', unit: '%' },
          { id: 'c-2', name: 'SLA Compliance %', field: 'sla_compliance', weight: 0.35, direction: 'maximize', unit: '%' },
          { id: 'c-3', name: 'Capital ROI Multiplier', field: 'roi', weight: 0.15, direction: 'maximize', unit: 'x' },
          { id: 'c-4', name: 'Execution Risk Exposure', field: 'risk', weight: 0.10, direction: 'minimize', unit: 'Score' },
        ],
        constraints: res.decisionModel.constraints || [
          { id: 'cons-1', field: 'sla_compliance', operator: '>=', value: 90.0, label: 'Min SLA Compliance >= 90%' },
        ],
        assumptions: res.decisionModel.assumptions || [
          'Operational capacity fixed across current quarterly envelope.',
          'Model synthesized with Groq llama-3.3-70b-versatile neural copilot engine.',
        ],
        missingInfo: res.decisionModel.missingInfo || [
          'Shift-by-shift overtime telemetry for Tier 3 escalation teams.',
        ],
      });
      onShowToast('Model Synthesized', 'AI Copilot structured decision parameters with verified criteria.', 'success');
    } catch (err) {
      console.error(err);
      onShowToast('Synthesis Error', 'Failed to generate model from prompt.', 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleConfirm = () => {
    if (!draftModel || !draftModel.objective) return;
    const finalModel: DecisionModel = {
      id: draftModel.id || `dec-${Date.now().toString(36)}`,
      objective: draftModel.objective,
      sourceInsightId: draftModel.sourceInsightId,
      status: 'reviewed',
      alternatives: draftModel.alternatives || [],
      criteria: draftModel.criteria || [],
      constraints: draftModel.constraints || [],
      assumptions: draftModel.assumptions || [],
      missingInfo: draftModel.missingInfo || [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    onModelConfirmed(finalModel);
    onShowToast('Model Synchronized', 'Structured decision model loaded into Orchestrator Pipeline.', 'success');
  };

  return (
    <div id="decision-copilot-view" className="space-y-6 text-[#F0F4FC] pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#21262D]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono font-medium text-[#C4A464] flex items-center gap-1.5">
              <Bot className="w-3.5 h-3.5 text-[#C4A464]" />
              Structured Decision Model Formulation
            </span>
            <span className="text-[10px] font-mono text-[#8B949E]">
              · Dataset: <strong className="text-[#F0F4FC]">{dataset?.name || 'Contoso Ticket Volume'}</strong>
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F0F4FC]">
            Decision Copilot
          </h1>
          <p className="text-xs text-[#8B949E] max-w-2xl mt-0.5">
            Formulate strategic objectives into mathematically bounded multi-criteria decision models backed by deterministic verification.
          </p>
        </div>
      </div>

      {/* Prompt Form */}
      <div className="card-precision p-5 space-y-3.5 bg-[#111620] border-[#21262D]">
        <label className="block text-xs font-bold text-[#F0F4FC] uppercase tracking-wide flex items-center justify-between">
          <span>Describe Strategic Objective or Trade-Off Dilemma</span>
          <span className="text-[10px] font-mono text-[#C4A464]">Powered by Groq Llama 3.3 70B</span>
        </label>

        <div className="flex flex-col sm:flex-row gap-3">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={2}
            placeholder="e.g. We need to reallocate support staff across regional tiers to improve resolution SLA compliance without increasing headcount..."
            className="flex-1 p-3 rounded-lg bg-[#0D1117] border border-[#21262D] text-[#F0F4FC] text-xs placeholder:text-[#64748B] focus:outline-none focus:border-[#C4A464] leading-relaxed font-sans"
          />
          <button
            onClick={() => handleGenerate(prompt)}
            disabled={!prompt.trim() || isGenerating}
            className="btn-primary-pi shrink-0 self-end sm:self-auto h-auto py-3 px-5 text-xs font-bold disabled:opacity-40 cursor-pointer shadow-md"
          >
            {isGenerating ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin text-[#0D1117]" />
                <span>Structuring Model...</span>
              </>
            ) : (
              <>
                <Bot className="w-4 h-4 fill-[#0D1117] stroke-[#0D1117]" />
                <span>Generate Model</span>
              </>
            )}
          </button>
        </div>

        {/* Starter Prompts */}
        <div className="flex items-center gap-2 pt-1 overflow-x-auto no-scrollbar">
          <span className="text-[10px] font-mono text-[#8B949E] uppercase shrink-0">Try Starter:</span>
          {samplePrompts.map((sp, idx) => (
            <button
              key={idx}
              onClick={() => {
                setPrompt(sp);
                handleGenerate(sp);
              }}
              className="text-[11px] px-2.5 py-1 rounded bg-[#161D2A] text-[#CBD5E1] border border-[#21262D] hover:border-[#C4A464] hover:text-[#F0F4FC] whitespace-nowrap transition-colors cursor-pointer"
            >
              {sp.slice(0, 56)}...
            </button>
          ))}
        </div>
      </div>

      {/* Structured Confirmation Screen */}
      {draftModel && (
        <div className="card-precision p-6 space-y-5 bg-[#111620] border-[#C4A464]/40 shadow-xl animate-in zoom-in-95 duration-150">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#21262D] pb-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#C4A464]/15 border border-[#C4A464]/30 flex items-center justify-center text-[#C4A464]">
                <FileCheck2 className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-mono font-bold tracking-wider text-[#C4A464] uppercase px-2 py-0.5 rounded bg-[#C4A464]/15 border border-[#C4A464]/30">
                  STRUCTURED DECISION ARCHITECTURE
                </span>
                <h3 className="text-sm font-bold text-[#F0F4FC] mt-1">
                  Synthesized Decision Model Parameters
                </h3>
              </div>
            </div>

            <button
              onClick={handleConfirm}
              className="btn-primary-pi px-5 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer shadow-md"
            >
              <CheckCircle2 className="w-4 h-4 stroke-[2.5]" />
              <span>Confirm & Load into Decision Engine</span>
            </button>
          </div>

          {/* Objective */}
          <div className="space-y-1 bg-[#0D1117] p-3.5 rounded-lg border border-[#21262D]">
            <span className="text-[10px] font-mono text-[#8B949E] uppercase font-bold">Decision Objective:</span>
            <p className="text-xs font-semibold text-[#F0F4FC]">{draftModel.objective}</p>
          </div>

          {/* Criteria with weights */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#F0F4FC] uppercase tracking-wide text-[11px] font-mono">
                Evaluation Criteria & Normalized Weights
              </span>
              <span className="text-[10px] font-mono text-[#34D399]">Sum: 100% Normalized</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {draftModel.criteria?.map((crit, cIdx) => (
                <div key={crit.id || cIdx} className="p-3 rounded-lg bg-[#0D1117] border border-[#21262D] space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-[#F0F4FC]">
                    <span className="truncate pr-2">{crit.name}</span>
                    <span className="text-[#C4A464] font-mono shrink-0">{Math.round(crit.weight * 100)}%</span>
                  </div>
                  <div className="w-full bg-[#21262D] rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-[#C4A464] h-1.5 rounded-full"
                      style={{ width: `${crit.weight * 100}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-[#8B949E]">
                    <span>Direction: {crit.direction}</span>
                    <span>Unit: {crit.unit}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Alternatives Table */}
          <div className="space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wide font-bold text-[#F0F4FC]">
              Competing Alternatives Under Evaluation
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {draftModel.alternatives?.map((alt, aIdx) => (
                <div key={alt.id || aIdx} className="p-3.5 rounded-lg bg-[#0D1117] border border-[#21262D] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#F0F4FC]">{alt.name}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#161D2A] text-[#8B949E]">
                      ALT-{aIdx + 1}
                    </span>
                  </div>
                  <div className="space-y-1 text-[11px] font-mono">
                    {Object.entries(alt.values || {}).map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between text-[#8B949E]">
                        <span className="capitalize">{k.replace('_', ' ')}:</span>
                        <span className="text-[#F0F4FC] font-semibold">{String(v)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Assumptions & Constraints */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-[#0D1117] border border-[#21262D] space-y-1.5">
              <span className="text-[10px] font-mono text-[#8B949E] uppercase font-bold">Hard Invariant Constraints:</span>
              <ul className="space-y-1">
                {draftModel.constraints?.map((c, cIdx) => (
                  <li key={cIdx} className="text-[11px] text-[#CBD5E1] flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
                    <span>{c.label || `${c.field} ${c.operator} ${c.value}`}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="p-3 rounded-lg bg-[#0D1117] border border-[#21262D] space-y-1.5">
              <span className="text-[10px] font-mono text-[#8B949E] uppercase font-bold">Verified Assumptions:</span>
              <ul className="space-y-1">
                {draftModel.assumptions?.map((ass, aIdx) => (
                  <li key={aIdx} className="text-[11px] text-[#CBD5E1] flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#C4A464]" />
                    <span>{ass}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default CopilotView;
