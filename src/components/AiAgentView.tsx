import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Loader2,
  RotateCcw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  ApprovedDecisionContract,
  CompactDatasetProfile,
  DeterministicScoreResult,
  KeyStatChip,
  PlainReasoningSteps,
  ProposedWeightChange,
} from '../types/decisionPipeline';

export interface BriefMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  timestamp: string;
  responseMode?: 'simple' | 'brief';
  degradedMode?: boolean;
  degradedLabel?: string;
  keyStats?: KeyStatChip[];
  plainReasoning?: PlainReasoningSteps;
  nextBestDecision?: string;
  operationalPractices?: string[];
  caveats?: string[];
  proposedChanges?: ProposedWeightChange[];
  changeSummary?: string;
  applied?: boolean;
  retryQuestion?: string;
  verifierNotes?: string;
  verifierPassed?: boolean;
}

export interface RiskSummaryItem {
  id: string;
  severity: 'risk' | 'warning' | 'info';
  title: string;
  detail: string;
  source: string;
}

interface AiAgentViewProps {
  datasetName: string;
  profile: CompactDatasetProfile | null;
  scoreResult: DeterministicScoreResult | null;
  latestContract: ApprovedDecisionContract | null;
  isCurrentApproved: boolean;
  messages: BriefMessage[];
  busy: boolean;
  degradedBanner?: string | null;
  onSendMessage: (question: string) => void;
  onApplyProposedChanges: (messageId: string, changes: ProposedWeightChange[]) => void;
  onApproveAndSeal: (approverName: string, approverNote: string) => Promise<void>;
  onDownloadContract: (contract: ApprovedDecisionContract) => void;
}

const WELCOME_TOPICS = [
  {
    title: 'What should I do first?',
    subtitle: 'Get a clear recommendation and immediate next step.',
    prompt: 'What should I do first based on this data?',
  },
  {
    title: 'Is my data safe to trust?',
    subtitle: 'Check data quality, gaps, and unusual entries.',
    prompt: 'Is my data safe to trust? Highlight any quality gaps or unusual entries.',
  },
  {
    title: 'What happens next?',
    subtitle: 'See the forecast, likely range, and confidence level.',
    prompt: 'What happens next? Share the forecast and how confident we should be.',
  },
  {
    title: 'Compare my top options',
    subtitle: 'See how your leading choices stack up side by side.',
    prompt: 'Compare my top options and explain why the leader ranks first.',
  },
];

const SUBTLE_FOLLOWUPS = [
  'Check data risks',
  'Compare top options',
  'What happens next?',
];

export const AiAgentView: React.FC<AiAgentViewProps> = ({
  datasetName,
  profile,
  scoreResult,
  latestContract,
  isCurrentApproved,
  messages,
  busy,
  degradedBanner,
  onSendMessage,
  onApplyProposedChanges,
  onApproveAndSeal,
  onDownloadContract,
}) => {
  const [input, setInput] = useState('');
  const [sealOpen, setSealOpen] = useState(false);
  const [approverName, setApproverName] = useState('Elena Vance');
  const [approverNote, setApproverNote] = useState('');
  const [sealing, setSealing] = useState(false);
  const [expandedReasoning, setExpandedReasoning] = useState<Record<string, boolean>>({});
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, busy]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q || busy) return;
    setInput('');
    onSendMessage(q);
  };

  const handleConfirmSeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approverName.trim() || sealing) return;
    setSealing(true);
    try {
      await onApproveAndSeal(approverName.trim(), approverNote.trim());
      setSealOpen(false);
      setApproverNote('');
    } finally {
      setSealing(false);
    }
  };

  const toggleReasoning = (id: string) => {
    setExpandedReasoning((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 pb-4">
      {/* Compact 1-Line Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
          <h1 className="text-[22px] font-bold tracking-tight text-ink-primary">Decision Advisor</h1>
          <span className="truncate text-[13.5px] text-ink-muted">
            {datasetName}
            {profile ? ` · ${profile.rowCount.toLocaleString()} rows` : ''}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 no-print">
          {isCurrentApproved && latestContract ? (
            <button
              type="button"
              onClick={() => onDownloadContract(latestContract)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-pass/30 bg-pass-soft px-3.5 py-2 text-[13px] font-semibold text-pass transition-colors hover:bg-pass-soft/80 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Approved
            </button>
          ) : (
            <button
              type="button"
              disabled={!scoreResult?.winner}
              onClick={() => setSealOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-card px-3.5 py-2 text-[13px] font-semibold text-ink-primary shadow-xs transition-colors hover:border-accent/40 hover:text-accent disabled:opacity-45 whitespace-nowrap"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-accent" />
              Approve Decision
            </button>
          )}
        </div>
      </div>

      {/* Non-blocking Deterministic Degraded-Mode Notice */}
      {degradedBanner && (
        <div className="rounded-xl border border-warning/30 bg-warning-soft/75 px-4 py-2.5 text-[13px] font-medium text-warning">
          {degradedBanner}
        </div>
      )}

      {/* Quiet Approval Form (only shown when user clicks Approve Decision) */}
      {sealOpen && scoreResult?.winner && (
        <form onSubmit={handleConfirmSeal} className="dos-card p-5 space-y-3.5">
          <div className="text-[15px] font-semibold text-ink-primary">
            Approve &ldquo;{scoreResult.winner.alternative}&rdquo; as your final decision
          </div>
          <p className="text-[13.5px] leading-relaxed text-ink-secondary">
            Saves a locked, tamper-evident copy of your current ranking and forecast to Decision Report.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={approverName}
              onChange={(e) => setApproverName(e.target.value)}
              placeholder="Your name"
              className="rounded-lg border border-hairline bg-surface-subtle px-3.5 py-2 text-[14px] text-ink-primary focus:border-accent focus:bg-card focus:outline-none"
            />
            <input
              type="text"
              value={approverNote}
              onChange={(e) => setApproverNote(e.target.value)}
              placeholder="Short note (optional)"
              className="rounded-lg border border-hairline bg-surface-subtle px-3.5 py-2 text-[14px] text-ink-primary focus:border-accent focus:bg-card focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSealOpen(false)}
              className="rounded-lg border border-hairline bg-card px-3.5 py-1.5 text-[13px] font-medium text-ink-secondary hover:text-ink-primary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sealing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-accent-hover"
            >
              {sealing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              Confirm Approval
            </button>
          </div>
        </form>
      )}

      {/* Conversation Thread or Airy Welcome State */}
      {messages.length === 0 ? (
        <div className="dos-card px-7 py-8 space-y-6">
          <div className="space-y-1.5">
            <h2 className="text-[18px] font-semibold text-ink-primary">How can I help you decide?</h2>
            <p className="text-[15px] leading-[1.6] text-ink-secondary">
              Ask anything about your data, what&rsquo;s going wrong, or what you should do next.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {WELCOME_TOPICS.map((topic) => (
              <button
                key={topic.title}
                type="button"
                disabled={busy || !profile}
                onClick={() => onSendMessage(topic.prompt)}
                className="group rounded-xl border border-hairline bg-surface-subtle/60 p-4 text-left transition-all hover:border-accent/40 hover:bg-card hover:shadow-xs disabled:opacity-45"
              >
                <div className="text-[15px] font-semibold text-ink-primary group-hover:text-accent">
                  {topic.title}
                </div>
                <div className="mt-1 text-[13.5px] leading-[1.5] text-ink-muted">
                  {topic.subtitle}
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {messages.map((m) => {
            if (m.role === 'user') {
              return (
                <div
                  key={m.id}
                  className="ml-auto w-fit max-w-[75%] rounded-2xl rounded-tr-sm bg-[#DCEAFE] px-4 py-3 text-[15px] leading-[1.55] text-ink-primary"
                >
                  {m.text}
                </div>
              );
            }

            if (m.role === 'error') {
              return (
                <div
                  key={m.id}
                  className="dos-card flex flex-wrap items-center justify-between gap-3 border border-risk/25 px-6 py-4"
                >
                  <p className="text-[15px] leading-[1.6] text-risk">{m.text}</p>
                  {m.retryQuestion && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onSendMessage(m.retryQuestion!)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-card px-3.5 py-1.5 text-[13px] font-semibold text-ink-primary hover:border-accent/40 hover:text-accent disabled:opacity-45"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Retry
                    </button>
                  )}
                </div>
              );
            }

            const isSimple =
              m.responseMode === 'simple' &&
              !m.nextBestDecision &&
              (!m.keyStats || m.keyStats.length === 0) &&
              (!m.operationalPractices || m.operationalPractices.length === 0);

            const reasoningOpen = Boolean(expandedReasoning[m.id]);

            return (
              <div key={m.id} className="dos-card px-6 py-6 space-y-5">
                {m.degradedMode && m.degradedLabel && (
                  <div className="text-[12px] font-semibold text-ink-muted">
                    {m.degradedLabel}
                  </div>
                )}

                {/* 1. Short Answer */}
                <p className="whitespace-pre-wrap text-[15.5px] leading-[1.65] text-ink-primary">
                  {m.text}
                </p>

                {/* 2. Key Numbers (inline clean stats strip, only when relevant) */}
                {!isSimple && m.keyStats && m.keyStats.length > 0 && (
                  <div className="grid grid-cols-2 gap-4 border-t border-hairline/75 pt-4 sm:grid-cols-4">
                    {m.keyStats.map((stat, idx) => (
                      <div key={idx} className="min-w-0">
                        <div className="text-[11.5px] font-medium text-ink-muted">{stat.label}</div>
                        <div className="mt-0.5 truncate text-[15.5px] font-semibold text-ink-primary">
                          {stat.value}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* 3. What You Should Do Next */}
                {!isSimple && m.nextBestDecision && (
                  <div className="border-t border-hairline/75 pt-4 space-y-1">
                    <div className="text-[12px] font-semibold text-accent">What You Should Do Next</div>
                    <p className="text-[15px] font-medium leading-[1.6] text-ink-primary">
                      {m.nextBestDecision}
                    </p>
                  </div>
                )}

                {/* 4. Practical Steps */}
                {!isSimple && m.operationalPractices && m.operationalPractices.length > 0 && (
                  <div className="border-t border-hairline/75 pt-4 space-y-2">
                    <div className="text-[12px] font-semibold text-ink-muted">Practical Steps</div>
                    <ul className="space-y-1.5 text-[14.5px] leading-[1.6] text-ink-secondary">
                      {m.operationalPractices.map((step, i) => (
                        <li key={i} className="flex items-start gap-2.5">
                          <span className="mt-2 h-1.5 w-1.5 rounded-full bg-accent shrink-0" />
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Gentle Caveat Note (if present) */}
                {!isSimple && m.caveats && m.caveats.length > 0 && (
                  <p className="text-[13.5px] leading-[1.55] text-ink-muted">
                    Keep in mind: {m.caveats.join(' ')}
                  </p>
                )}

                {/* Explicit Weight Change Action (when requested) */}
                {m.proposedChanges && m.proposedChanges.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline/75 pt-4">
                    <div className="flex items-center gap-2 text-[14px] text-ink-secondary min-w-0">
                      <SlidersHorizontal className="h-4 w-4 text-accent shrink-0" />
                      <span className="truncate">
                        {m.changeSummary || 'Suggested priority update is ready to apply.'}
                      </span>
                    </div>
                    {m.applied ? (
                      <span className="text-[13px] font-semibold text-pass">Applied</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onApplyProposedChanges(m.id, m.proposedChanges!)}
                        className="rounded-lg bg-accent px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-accent-hover shrink-0"
                      >
                        Apply Weight Change
                      </button>
                    )}
                  </div>
                )}

                {/* 5. Collapsed "How I Figured This Out" Plain-English Toggle */}
                {!isSimple && m.plainReasoning && (
                  <div className="border-t border-hairline/75 pt-3">
                    <button
                      type="button"
                      onClick={() => toggleReasoning(m.id)}
                      className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-muted transition-colors hover:text-ink-primary"
                    >
                      {reasoningOpen ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                      <span>How I Figured This Out</span>
                    </button>

                    {reasoningOpen && (
                      <div className="mt-3 space-y-2 text-[13.5px] leading-[1.55] text-ink-secondary">
                        {[
                          { label: 'Checked your data', detail: m.plainReasoning.checkedData },
                          { label: 'Found patterns', detail: m.plainReasoning.foundPatterns },
                          { label: 'Spotted risks', detail: m.plainReasoning.spottedRisks },
                          { label: 'Built advice', detail: m.plainReasoning.builtAdvice },
                        ].map((row) => (
                          <div key={row.label} className="flex items-start gap-2.5">
                            <span className="mt-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-pass-soft text-pass shrink-0">
                              <Check className="h-2.5 w-2.5" />
                            </span>
                            <div>
                              <span className="font-semibold text-ink-primary">{row.label}: </span>
                              <span>{row.detail}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {busy && (
            <div className="dos-card inline-flex w-fit items-center gap-2.5 px-5 py-3.5 text-[14.5px] text-ink-secondary">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              <span>Thinking through your data…</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      )}

      {/* Clean Interactive Input Bar */}
      <div className="sticky bottom-3 z-10 space-y-2.5 no-print">
        <form
          onSubmit={handleSubmit}
          className="dos-card flex items-center gap-2.5 border border-hairline px-3.5 py-2.5 shadow-sm focus-within:border-accent/60"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question about your data..."
            className="flex-1 bg-transparent px-1.5 py-1.5 text-[15px] text-ink-primary placeholder:text-ink-muted focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || busy || !profile}
            aria-label="Send question"
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-[13.5px] font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-45 shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Send</span>
          </button>
        </form>

        {messages.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-1">
            {SUBTLE_FOLLOWUPS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={busy || !profile}
                onClick={() => onSendMessage(chip)}
                className="rounded-lg border border-hairline bg-card/85 px-3 py-1 text-[12.5px] font-medium text-ink-secondary transition-colors hover:border-accent/40 hover:text-accent disabled:opacity-45"
              >
                {chip}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
