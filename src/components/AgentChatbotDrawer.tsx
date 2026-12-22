import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Loader2,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useDecisionOs } from '../services/decisionOsStore.tsx';
import type { DecisionChatResponse, ProposedWeightChange } from '../types/decisionPipeline.ts';

const CHAT_STORAGE_KEY = 'decision_os_agent_chats_v1';

type NavTab = 'overview' | 'workbench' | 'audit' | 'schema';

interface ChatItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  error?: string;
  response?: DecisionChatResponse;
  applied?: boolean;
  timestamp: string;
}

interface AgentChatbotDrawerProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: NavTab) => void;
}

function loadAllChats(): Record<string, ChatItem[]> {
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, ChatItem[]>) : {};
  } catch {
    return {};
  }
}

function saveAllChats(chats: Record<string, ChatItem[]>) {
  try {
    window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chats));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function makeMsgId(): string {
  return `MSG-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export const AgentChatbotDrawer: React.FC<AgentChatbotDrawerProps> = ({ open, onClose, onNavigate }) => {
  const {
    activeDataset,
    compactProfile,
    mission,
    calculationVersion,
    scoreResult,
    predictionReport,
    confidenceBreakdown,
    applyCriteriaWeightChanges,
    logAgentDecision,
  } = useDecisionOs();

  const datasetId = activeDataset?.meta.id ?? '';
  const [chatsByDataset, setChatsByDataset] = useState<Record<string, ChatItem[]>>(() => loadAllChats());
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  const messages = useMemo(() => (datasetId ? chatsByDataset[datasetId] || [] : []), [chatsByDataset, datasetId]);

  const quickPrompts = useMemo(() => {
    const prompts = [
      'Propose criteria for this dataset',
      'What risks and anomalies stand out?',
      'Explain why the winner ranked #1 and show its confidence breakdown',
      'What is the predicted output accuracy and why?',
    ];
    const costLike = scoreResult?.criteria.find((c) => c.direction === 'cost') || scoreResult?.criteria[0];
    if (costLike) {
      prompts.push(`Raise ${costLike.columnName} weight to 0.4`);
    }
    return prompts;
  }, [scoreResult]);

  useEffect(() => {
    saveAllChats(chatsByDataset);
  }, [chatsByDataset]);

  // Reload from storage when session purge clears localStorage
  useEffect(() => {
    if (open) {
      setChatsByDataset(loadAllChats());
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open]);

  useEffect(() => {
    if (open) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages.length, busy]);

  if (!open) return null;

  const appendMessage = (dsId: string, msg: ChatItem) => {
    setChatsByDataset((prev) => ({
      ...prev,
      [dsId]: [...(prev[dsId] || []), msg].slice(-40),
    }));
  };

  const handleSend = async (rawText?: string) => {
    const question = (rawText ?? input).trim();
    if (!question || busy || !datasetId || !compactProfile) return;

    setInput('');
    appendMessage(datasetId, {
      id: makeMsgId(),
      role: 'user',
      content: question,
      timestamp: new Date().toISOString(),
    });

    setBusy(true);
    try {
      const resp = await fetch('/api/decision/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          profile: compactProfile,
          missionId: mission.missionId,
          agentOutputs: {
            data: mission.stages.data.output,
            analysis: mission.stages.analysis.output,
            risk: mission.stages.risk.output,
            recommendation: mission.stages.recommendation.output,
          },
          scoreResult,
          prediction: predictionReport,
          confidence: confidenceBreakdown,
        }),
      });
      const data = (await resp.json()) as DecisionChatResponse & { error?: string };
      if (!resp.ok || !data.ok) {
        appendMessage(datasetId, {
          id: makeMsgId(),
          role: 'assistant',
          content: '',
          error: data.error || `Request failed (${resp.status}).`,
          timestamp: new Date().toISOString(),
        });
      } else {
        appendMessage(datasetId, {
          id: makeMsgId(),
          role: 'assistant',
          content: data.answer,
          response: data,
          timestamp: new Date().toISOString(),
        });
      }
    } catch {
      appendMessage(datasetId, {
        id: makeMsgId(),
        role: 'assistant',
        content: '',
        error: 'Unable to reach /api/decision/chat. Verify the server is running and try again.',
        timestamp: new Date().toISOString(),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleClearHistory = () => {
    if (!datasetId) return;
    setChatsByDataset((prev) => {
      const next = { ...prev };
      delete next[datasetId];
      return next;
    });
  };

  const handleApplyChanges = (msgId: string, changes: ProposedWeightChange[], summary?: string) => {
    applyCriteriaWeightChanges(changes, summary);
    setChatsByDataset((prev) => ({
      ...prev,
      [datasetId]: (prev[datasetId] || []).map((m) => (m.id === msgId ? { ...m, applied: true } : m)),
    }));
    onNavigate('workbench');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="AI Decision & Forecasting Agent">
      <div className="absolute inset-0 bg-canvas/75" onClick={onClose} />
      <aside className="relative z-10 w-full max-w-xl h-full bg-panel border-l border-hairline flex flex-col">
        {/* Header */}
        <header className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-mono text-[11px] text-ink-secondary">
              Grounded Decision Chat · {calculationVersion} · {activeDataset?.meta.name || 'No dataset'}
            </div>
            <h2 className="font-display text-lg font-semibold text-ink-primary truncate">
              Decision &amp; Forecasting Agent
            </h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleClearHistory}
                title="Clear dataset chat history"
                aria-label="Clear chat history"
                className="h-8 w-8 rounded-[4px] flex items-center justify-center border border-hairline bg-elevated text-ink-secondary hover:text-critical hover:border-critical/50 cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close agent drawer"
              className="h-8 w-8 rounded-[4px] flex items-center justify-center border border-hairline bg-elevated text-ink-secondary hover:text-ink-primary hover:border-hairline-strong cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Dataset Scope Strip */}
        <div className="px-5 py-2.5 border-b border-hairline bg-elevated/50 font-mono text-[11px] text-ink-secondary flex flex-wrap items-center justify-between gap-2 tabular-nums">
          <span>
            {compactProfile
              ? `${compactProfile.rowCount.toLocaleString()} rows · ${compactProfile.columnCount} cols · Quality ${compactProfile.dataQualityScore}%`
              : 'No active dataset loaded'}
          </span>
          <span className="inline-flex items-center gap-1 text-pass">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            Compact profile only
          </span>
        </div>

        {/* Scrollable Message Feed */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!activeDataset || !compactProfile ? (
            <div className="rounded-[6px] border border-dashed border-hairline-strong bg-canvas/40 p-6 text-center text-xs text-ink-secondary">
              Load or ingest a dataset to query the grounded decision chat.
            </div>
          ) : messages.length === 0 ? (
            <div className="space-y-4">
              <div className="rounded-[6px] border border-hairline bg-elevated/50 p-4 text-xs text-ink-secondary space-y-1.5">
                <div className="font-display font-semibold text-ink-primary">Grounded business-design helper</div>
                <p>
                  Uses only the compact DatasetProfile, validated 4-agent JSON, deterministic TOPSIS/WSM scores, and holdout accuracy metrics. Weight proposals require explicit confirmation via Apply Change and never auto-approve.
                </p>
              </div>
              <div className="space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-ink-secondary">Suggested prompts</div>
                <div className="flex flex-col gap-2">
                  {quickPrompts.map((qp) => (
                    <button
                      key={qp}
                      type="button"
                      onClick={() => void handleSend(qp)}
                      className="text-left rounded-[4px] border border-hairline bg-canvas/60 px-3 py-2.5 text-xs text-ink-primary hover:border-signal/60 hover:bg-elevated cursor-pointer transition-colors"
                    >
                      {qp}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-[6px] border p-3.5 space-y-3 text-xs ${
                  msg.role === 'user'
                    ? 'border-signal/40 bg-signal/10 ml-6'
                    : msg.error
                      ? 'border-critical/45 bg-critical/10'
                      : 'border-hairline bg-elevated/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-ink-secondary">
                  <span>
                    {msg.role === 'user'
                      ? 'Operator'
                      : msg.response?.verifierPassed
                        ? 'Agent · Verified'
                        : 'Agent · Grounded'}
                  </span>
                  <span className="tabular-nums">
                    {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>

                {msg.error ? (
                  <div className="inline-flex items-start gap-2 text-critical">
                    <AlertOctagon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{msg.error}</span>
                  </div>
                ) : (
                  <p className="text-ink-primary leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                )}

                {msg.response && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-ink-secondary tabular-nums">
                      <span>{msg.response.contextStamp.calculationVersion}</span>
                      <span>·</span>
                      <span>fp:{msg.response.contextStamp.datasetFingerprint.slice(0, 8)}</span>
                      <span className="inline-flex items-center gap-1 text-pass">
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                        {msg.response.numbersChecked} numbers verified
                      </span>
                    </div>

                    {msg.response.proposedChanges.length > 0 && (
                      <div className="rounded-[4px] border border-signal/45 bg-canvas/60 p-3 space-y-2">
                        <div className="font-mono text-[10px] uppercase tracking-wider text-signal">
                          Proposed Weight Change (recomputes scoring + Monte Carlo live)
                        </div>
                        <div className="font-mono text-[11px] text-ink-primary">
                          {msg.response.proposedChanges
                            .map((c) => `${c.columnName} → ${(c.newWeight * 100).toFixed(1)}%${c.direction ? ` (${c.direction})` : ''}`)
                            .join(' · ')}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={msg.applied}
                            onClick={() => handleApplyChanges(msg.id, msg.response!.proposedChanges, msg.response!.changeSummary)}
                            className="h-8 rounded-[4px] inline-flex items-center gap-1.5 px-3 border border-signal bg-signal text-canvas font-display text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                            {msg.applied ? 'Applied' : 'Apply Change'}
                          </button>
                          <button
                            type="button"
                            onClick={() => logAgentDecision('Chat advice logged', msg.content)}
                            className="h-8 rounded-[4px] inline-flex items-center gap-1.5 px-2.5 border border-hairline bg-elevated font-mono text-[10px] text-ink-primary hover:border-hairline-strong cursor-pointer"
                          >
                            <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                            Log to Audit
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}

          {busy && (
            <div className="rounded-[6px] border border-hairline bg-elevated/45 p-3.5 inline-flex items-center gap-2 font-mono text-xs text-ink-secondary">
              <Loader2 className="w-4 h-4 animate-spin text-signal" aria-hidden="true" />
              Evaluating grounded decision context...
            </div>
          )}
          <div ref={scrollEndRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="p-4 border-t border-hairline bg-panel flex items-center gap-2"
        >
          <label htmlFor="agent-prompt-input" className="sr-only">
            Ask a question about the active dataset
          </label>
          <input
            id="agent-prompt-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={!compactProfile || busy}
            maxLength={1000}
            placeholder={compactProfile ? 'Ask about rankings, risks, accuracy, or weight changes...' : 'Load a dataset first'}
            className="flex-1 h-10 rounded-[4px] bg-canvas border border-hairline px-3 text-xs text-ink-primary placeholder:text-ink-muted disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!compactProfile || busy || !input.trim()}
            aria-label="Send question"
            className="h-10 px-3.5 rounded-[4px] inline-flex items-center gap-1.5 border border-signal bg-signal text-canvas font-display text-xs font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer transition-opacity"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            Run
          </button>
        </form>
      </aside>
    </div>
  );
};
