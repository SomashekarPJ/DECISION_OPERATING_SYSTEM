import React, { useState } from 'react';
import { Bot, ExternalLink, Loader2, Send, SlidersHorizontal, X } from 'lucide-react';
import type { BriefMessage } from './AiAgentView';
import type { ProposedWeightChange } from '../types/decisionPipeline';

interface FloatingHeliumBotProps {
  datasetName: string;
  messages: BriefMessage[];
  busy: boolean;
  onSendMessage: (question: string) => void;
  onApplyProposedChanges: (messageId: string, changes: ProposedWeightChange[]) => void;
  onOpenFullWorkspace: () => void;
}

export const FloatingHeliumBot: React.FC<FloatingHeliumBotProps> = ({
  datasetName,
  messages,
  busy,
  onSendMessage,
  onApplyProposedChanges,
  onOpenFullWorkspace,
}) => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q || busy) return;
    setInput('');
    onSendMessage(q);
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 no-print">
      {open ? (
        <div className="dos-card-bordered flex h-[430px] w-[360px] max-w-[92vw] flex-col overflow-hidden shadow-xl">
          <div className="flex items-center justify-between border-b border-hairline bg-card px-4 py-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-accent-soft text-accent shrink-0">
                <Bot className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="truncate text-[13px] font-semibold text-ink-primary">Decision Assistant</div>
                <div className="truncate text-[10.5px] text-ink-muted">{datasetName}</div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenFullWorkspace();
                }}
                title="Open full AI Agent workspace"
                className="rounded-md p-1.5 text-ink-muted hover:bg-surface-subtle hover:text-accent"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Minimize assistant"
                className="rounded-md p-1.5 text-ink-muted hover:bg-surface-subtle hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5 bg-surface-subtle/60">
            {messages.length === 0 ? (
              <div className="rounded-lg border border-dashed border-hairline-strong bg-card p-3 text-[12.5px] text-ink-secondary space-y-2">
                <p>Ask anything about your data, risks, or next steps.</p>
                <div className="flex flex-col gap-1.5">
                  {['What should I do first?', 'What happens next?', 'Is my data safe to trust?'].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onSendMessage(q)}
                      className="rounded-md border border-hairline bg-surface-subtle px-2.5 py-1.5 text-left text-[12px] font-medium text-ink-primary hover:border-accent/40 hover:text-accent"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.slice(-8).map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg px-3 py-2 text-[12.5px] leading-relaxed ${
                    m.role === 'user'
                      ? 'ml-auto max-w-[88%] bg-accent text-white'
                      : m.role === 'error'
                        ? 'border border-risk/30 bg-risk-soft text-risk'
                        : 'border border-hairline bg-card text-ink-primary space-y-1.5'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.text}</p>
                  {m.responseMode !== 'simple' && m.nextBestDecision && (
                    <p className="border-t border-hairline pt-1.5 text-[11.5px] font-medium text-accent">
                      Next: {m.nextBestDecision}
                    </p>
                  )}
                  {m.proposedChanges && m.proposedChanges.length > 0 && !m.applied && (
                    <button
                      type="button"
                      onClick={() => onApplyProposedChanges(m.id, m.proposedChanges!)}
                      className="mt-1 inline-flex items-center gap-1 rounded-md bg-accent px-2 py-1 text-[10.5px] font-semibold text-white"
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      Apply Weight Change
                    </button>
                  )}
                </div>
              ))
            )}
            {busy && (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-card px-3 py-1.5 text-[11.5px] text-ink-secondary">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                Analyzing…
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-hairline bg-card p-2.5">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask DecisionOS…"
              className="flex-1 rounded-lg border border-hairline bg-surface-subtle px-3 py-1.5 text-[12.5px] text-ink-primary placeholder:text-ink-muted focus:border-accent focus:bg-card focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || busy}
              aria-label="Send message"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white hover:bg-accent-hover disabled:opacity-45 shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Decision Assistant"
          className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-[13px] font-semibold text-white shadow-lg transition-transform hover:scale-[1.03] hover:bg-accent-hover"
        >
          <Bot className="h-4 w-4" />
          <span>Ask AI</span>
        </button>
      )}
    </div>
  );
};
