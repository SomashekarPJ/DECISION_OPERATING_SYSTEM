import React from 'react';
import { X, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import type { LedgerEntry } from '../services/dashboardChartData';

interface BalanceHistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  ledger: LedgerEntry[];
  currentBalance: number;
  datasetName: string;
}

function fmtMoney(v: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(v);
}

export const BalanceHistoryDrawer: React.FC<BalanceHistoryDrawerProps> = ({
  open,
  onClose,
  ledger,
  currentBalance,
  datasetName,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-ink-primary/30">
      <div className="flex h-full w-full max-w-md flex-col bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
          <div>
            <h2 className="text-[16px] font-semibold text-ink-primary">Balance History Ledger</h2>
            <p className="text-[12px] text-ink-muted truncate">{datasetName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ledger drawer"
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-subtle hover:text-ink-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-hairline bg-surface-subtle px-5 py-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Current Treasury Balance</div>
          <div className="mt-1 font-mono text-[26px] font-bold text-ink-primary tabular-nums">{fmtMoney(currentBalance)}</div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-3">
          {ledger.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-ink-muted">No period settlements available for the active dataset.</div>
          ) : (
            <div className="divide-y divide-hairline">
              {ledger.map((entry) => (
                <div key={entry.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                        entry.type === 'credit' ? 'bg-pass-soft text-pass' : 'bg-risk-soft text-risk'
                      }`}
                    >
                      {entry.type === 'credit' ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-ink-primary">{entry.category}</div>
                      <div className="mt-0.5 text-[11px] text-ink-muted">{entry.description}</div>
                      <div className="mt-0.5 font-mono text-[10.5px] text-ink-muted tabular-nums">Period {entry.date} · {entry.id}</div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`font-mono text-[13px] font-semibold tabular-nums ${entry.type === 'credit' ? 'text-pass' : 'text-risk'}`}>
                      {entry.type === 'credit' ? '+' : '-'}{fmtMoney(entry.amount)}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                      Bal {fmtMoney(entry.runningBalance)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
