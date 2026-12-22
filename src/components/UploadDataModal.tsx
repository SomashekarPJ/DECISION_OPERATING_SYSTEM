import React, { useRef, useState } from 'react';
import { UploadCloud, X, AlertCircle, Loader2, FileSpreadsheet } from 'lucide-react';
import type { SessionTtlMinutes } from '../types/decisionPipeline';

interface UploadDataModalProps {
  open: boolean;
  onClose: () => void;
  quotaUsedBytes: number;
  quotaTotalBytes: number;
  defaultTtlMinutes: SessionTtlMinutes;
  onUploadFile: (file: File, ttlMinutes: SessionTtlMinutes) => Promise<void>;
}

function fmtBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export const UploadDataModal: React.FC<UploadDataModalProps> = ({
  open,
  onClose,
  quotaUsedBytes,
  quotaTotalBytes,
  defaultTtlMinutes,
  onUploadFile,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [ttl, setTtl] = useState<SessionTtlMinutes>(defaultTtlMinutes);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const remaining = Math.max(0, quotaTotalBytes - quotaUsedBytes);
  const usedPct = Math.min(100, (quotaUsedBytes / Math.max(1, quotaTotalBytes)) * 100);

  const processFile = async (file: File) => {
    setError(null);
    const ext = file.name.toLowerCase().split('.').pop() || '';
    if (!['csv', 'xlsx', 'xls', 'json', 'ndjson'].includes(ext)) {
      setError('Unsupported file format. Upload a CSV, XLSX, JSON, or NDJSON file.');
      return;
    }
    if (file.size > remaining) {
      setError(`File (${fmtBytes(file.size)}) exceeds remaining 100 GB session quota (${fmtBytes(remaining)} available).`);
      return;
    }
    setBusy(true);
    try {
      await onUploadFile(file, ttl);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-primary/35 p-4">
      <div className="dos-card w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-accent" />
            <div>
              <h2 className="text-[16px] font-semibold text-ink-primary">Upload Data</h2>
              <p className="text-[12px] text-ink-muted">CSV, XLSX, or JSON · Parsed locally &amp; tracked against 100 GB quota</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close upload modal" className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-subtle hover:text-ink-primary">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Quota Meter */}
          <div className="rounded-lg border border-hairline bg-surface-subtle p-3">
            <div className="mb-1.5 flex items-center justify-between text-[12px]">
              <span className="font-medium text-ink-secondary">Session Ingestion Quota</span>
              <span className="font-mono font-semibold text-ink-primary tabular-nums">{fmtBytes(quotaUsedBytes)} / 100 GB</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-hairline">
              <div className="h-full bg-accent" style={{ width: `${Math.max(0.5, usedPct)}%` }} />
            </div>
          </div>

          {/* TTL selector */}
          <div className="flex items-center justify-between gap-3">
            <label className="text-[12px] font-semibold text-ink-secondary">Session TTL Retention</label>
            <div className="flex items-center gap-1.5">
              {([15, 30, 60, 120] as SessionTtlMinutes[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTtl(m)}
                  className={`rounded-md border px-2.5 py-1 font-mono text-[11.5px] font-semibold transition-colors ${
                    ttl === m ? 'border-accent bg-accent text-white' : 'border-hairline bg-card text-ink-secondary hover:bg-surface-subtle'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>

          {/* Drop zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void processFile(f);
            }}
            onClick={() => !busy && inputRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
              dragging ? 'border-accent bg-accent-soft/40' : 'border-hairline-strong bg-surface-subtle hover:border-accent/60'
            }`}
          >
            {busy ? (
              <Loader2 className="h-8 w-8 animate-spin text-accent" />
            ) : (
              <UploadCloud className="h-8 w-8 text-accent" />
            )}
            <p className="mt-3 text-[13px] font-semibold text-ink-primary">
              {busy ? 'Ingesting & profiling dataset…' : 'Drag & drop CSV, XLSX, or JSON here'}
            </p>
            <p className="mt-1 text-[12px] text-ink-muted">or click to browse local files (raw rows stay out of localStorage &amp; LLM prompts)</p>
            <input
              ref={inputRef}
              type="file"
              accept=".csv,.xlsx,.xls,.json,.ndjson"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void processFile(f);
                e.target.value = '';
              }}
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-risk/30 bg-risk-soft px-3 py-2 text-[12px] text-risk">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
