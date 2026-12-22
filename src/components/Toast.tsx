import React from 'react';
import { AlertOctagon, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message: string;
}

interface ToastProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastProps> = React.memo(({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      id="toast-container"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-3"
    >
      {toasts.map((toast) => {
        let borderClass = 'border-hairline-strong';
        let Icon = Info;
        let iconColor = 'text-signal';

        if (toast.type === 'success') {
          borderClass = 'border-pass/45';
          Icon = CheckCircle2;
          iconColor = 'text-pass';
        } else if (toast.type === 'error') {
          borderClass = 'border-critical/50';
          Icon = AlertOctagon;
          iconColor = 'text-critical';
        } else if (toast.type === 'warning') {
          borderClass = 'border-warning/50';
          Icon = AlertTriangle;
          iconColor = 'text-warning';
        }

        return (
          <div
            key={toast.id}
            id={`toast-${toast.id}`}
            role="status"
            className={`flex items-start gap-2.5 p-3 rounded-[6px] border bg-elevated text-ink-primary transition-opacity duration-150 ease-out ${borderClass}`}
          >
            <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <h4 className="text-xs font-semibold text-ink-primary">{toast.title}</h4>
              <p className="text-[11px] text-ink-secondary mt-0.5 leading-snug">{toast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="h-6 w-6 rounded-[4px] flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-panel cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
});

ToastContainer.displayName = 'ToastContainer';
