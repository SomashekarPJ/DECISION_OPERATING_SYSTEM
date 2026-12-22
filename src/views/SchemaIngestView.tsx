import React, { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Trash2, Upload } from 'lucide-react';
import { useDecisionOs } from '../services/decisionOsStore.tsx';
import { SAMPLE_DATASETS } from '../data/sampleDatasets.ts';
import { formatCompactNumber, getEffectiveRole } from '../services/columnarEngine.ts';
import { SemanticRole } from '../types/engine.ts';
import type { SessionTtlMinutes } from '../types/decisionPipeline.ts';

const ROLE_OPTIONS: SemanticRole[] = [
  'entity_id',
  'timestamp',
  'target',
  'risk_score',
  'cohort',
  'metric',
  'status',
  'ignored',
];

export const SchemaIngestView: React.FC = () => {
  const {
    datasetMetas,
    activeDataset,
    activeDatasetConfig,
    ingestProgress,
    ingestError,
    clearIngestError,
    ingestFile,
    switchDataset,
    deleteUploadedDataset,
    setColumnRole,
    toggleDropColumn,
    compactProfile,
    sessionTtlMinutes,
    sessionRemainingSec,
    setSessionTtl,
    purgeSession,
  } = useDecisionOs();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    void ingestFile(files[0]);
  };

  return (
    <div className="p-4 md:p-6 space-y-4">
      <h1 className="sr-only">Schema &amp; Data</h1>

      {/* Top Row: Dropzone + Catalog */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div
          role="button"
          tabIndex={0}
          aria-busy={Boolean(ingestProgress)}
          aria-label="Upload CSV, XLSX, JSON, or NDJSON file"
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`lg:col-span-6 rounded-[6px] border border-dashed p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${
            dragging
              ? 'border-signal bg-signal/10'
              : 'border-hairline-strong bg-panel hover:border-signal/60'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,.json,.ndjson,.jsonl,.xlsx,.xls"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
          <Upload className="w-6 h-6 text-signal mb-2.5" aria-hidden="true" />
          <div className="font-display text-sm font-semibold text-ink-primary">
            Ingest CSV, XLSX, JSON, or NDJSON Dataset
          </div>
          <p className="text-xs text-ink-secondary mt-1 max-w-md">
            Parsed, typed, correlated, and compiled into TypedArray columns inside a dedicated Web Worker. Persisted in IndexedDB across reloads.
          </p>

          {ingestProgress && (
            <div className="w-full max-w-sm mt-4 space-y-1.5 text-left" onClick={(e) => e.stopPropagation()}>
              <div className="flex justify-between font-mono text-[11px] text-ink-primary">
                <span className="truncate">{ingestProgress.stage}</span>
                <span className="tabular-nums">{ingestProgress.pct}%</span>
              </div>
              <div className="h-1.5 rounded-[2px] bg-canvas border border-hairline overflow-hidden">
                <div
                  className="h-full bg-signal transition-all duration-150 ease-out"
                  style={{ width: `${ingestProgress.pct}%` }}
                />
              </div>
            </div>
          )}

          {ingestError && (
            <div
              role="alert"
              onClick={(e) => {
                e.stopPropagation();
                clearIngestError();
              }}
              className="mt-3 rounded-[4px] border border-critical/50 bg-critical/12 px-3 py-1.5 text-xs text-critical font-mono inline-flex items-center gap-1.5"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{ingestError}</span>
            </div>
          )}
        </div>

        {/* Built-in Sample Switcher + Uploaded Catalog */}
        <section className="lg:col-span-6 rounded-[6px] border border-hairline bg-panel p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-ink-primary">
              Dataset Catalog ({datasetMetas.length})
            </h2>
            <span className="font-mono text-[11px] text-ink-secondary">Switch to regenerate views</span>
          </div>
          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {datasetMetas.map((meta) => {
              const isActive = activeDataset?.meta.id === meta.id;
              const sampleSpec = SAMPLE_DATASETS.find((s) => s.id === meta.id);
              return (
                <div
                  key={meta.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => void switchDataset(meta.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      void switchDataset(meta.id);
                    }
                  }}
                  className={`rounded-[4px] flex items-center justify-between gap-2 px-3 py-2.5 border cursor-pointer transition-colors ${
                    isActive
                      ? 'border-signal/60 bg-signal/10'
                      : 'border-hairline bg-canvas/50 hover:border-hairline-strong'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-ink-primary truncate">{meta.name}</span>
                      <span className="font-mono text-[10px] uppercase text-ink-secondary">{meta.sourceFormat}</span>
                      {isActive && <CheckCircle2 className="w-3.5 h-3.5 text-signal shrink-0" aria-hidden="true" />}
                    </div>
                    <div className="font-mono text-[11px] text-ink-secondary truncate tabular-nums mt-0.5">
                      {meta.rowCount.toLocaleString()} rows × {meta.columnCount} cols
                      {sampleSpec ? ` · ${sampleSpec.schemaHint}` : ''}
                    </div>
                  </div>
                  {!meta.isBuiltIn && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void deleteUploadedDataset(meta.id);
                      }}
                      title="Delete uploaded dataset"
                      aria-label={`Delete ${meta.name}`}
                      className="h-7 w-7 rounded-[4px] flex items-center justify-center text-ink-muted hover:text-critical hover:bg-critical/10 cursor-pointer shrink-0 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Column Schema Profiler Table */}
      {activeDataset && (
        <section className="rounded-[6px] border border-hairline bg-panel overflow-hidden">
          <header className="px-4 py-3.5 border-b border-hairline flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-ink-primary">
                Schema Profile &amp; Role Mapping — {activeDataset.meta.name}
              </h2>
              <p className="text-xs text-ink-secondary font-mono tabular-nums mt-0.5">
                {activeDataset.profile.rowCount.toLocaleString()} rows · {activeDataset.profile.columnCount} columns · profiled in {activeDataset.profile.profileTimeMs}ms · {activeDataset.profile.correlations.length} correlation pairs
                {compactProfile && (
                  <>
                    {' '}· <span className={compactProfile.dataQualityScore >= 85 ? 'text-pass' : compactProfile.dataQualityScore >= 65 ? 'text-warning' : 'text-critical'}>
                      Quality {compactProfile.dataQualityScore}%
                    </span>
                    {' '}(completeness {compactProfile.completenessScore}% · uniqueness {compactProfile.uniquenessScore}% · {compactProfile.duplicateRowCount} dupes)
                  </>
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
              <label htmlFor="session-ttl-select" className="text-ink-secondary">Session TTL</label>
              <select
                id="session-ttl-select"
                value={sessionTtlMinutes}
                onChange={(e) => setSessionTtl(Number(e.target.value) as SessionTtlMinutes)}
                className="h-7 rounded-[4px] bg-canvas border border-hairline px-2 text-ink-primary cursor-pointer"
              >
                <option value={15}>15 min</option>
                <option value={30}>30 min</option>
                <option value={60}>60 min</option>
                <option value={120}>120 min</option>
              </select>
              <span className="text-ink-secondary">
                {Math.floor(sessionRemainingSec / 60)}m {String(sessionRemainingSec % 60).padStart(2, '0')}s left
              </span>
              <button
                type="button"
                onClick={() => void purgeSession('Manual session purge triggered by operator.')}
                className="h-7 rounded-[4px] border border-critical/45 bg-critical/10 px-2.5 text-critical hover:bg-critical/20 cursor-pointer transition-colors"
              >
                Purge Session
              </button>
            </div>
          </header>

          {activeDataset.profile.parseWarnings.length > 0 && (
            <div role="alert" className="px-4 py-2.5 border-b border-hairline bg-warning/10 text-[11px] font-mono text-warning space-y-0.5">
              {activeDataset.profile.parseWarnings.slice(0, 5).map((w, idx) => (
                <div key={idx}>Warning: {w}</div>
              ))}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-elevated border-b border-hairline font-mono text-[10px] uppercase tracking-wider text-ink-secondary">
                <tr>
                  <th className="px-4 py-2.5">Column</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Semantic Role</th>
                  <th className="px-4 py-2.5 text-right">Null %</th>
                  <th className="px-4 py-2.5 text-right">Unique</th>
                  <th className="px-4 py-2.5">Distribution Summary (min / p50 / p95 / max / skew / outliers)</th>
                  <th className="px-4 py-2.5 text-center">Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {activeDataset.profile.columns.map((col) => {
                  const isDropped = activeDatasetConfig.droppedColumns.includes(col.name);
                  const effectiveRole = getEffectiveRole(
                    col,
                    activeDatasetConfig.roleOverrides,
                    activeDatasetConfig.droppedColumns
                  );
                  return (
                    <tr key={col.name} className={isDropped ? 'opacity-45 bg-canvas/60' : 'hover:bg-elevated/60 transition-colors'}>
                      <td className="px-4 py-2.5 font-mono text-ink-primary font-medium whitespace-nowrap">
                        {col.name}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-ink-secondary uppercase whitespace-nowrap">
                        {col.detectedType}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <label className="sr-only" htmlFor={`role-${col.name}`}>
                          Semantic role for {col.name}
                        </label>
                        <select
                          id={`role-${col.name}`}
                          value={effectiveRole}
                          disabled={isDropped}
                          onChange={(e) => setColumnRole(col.name, e.target.value as SemanticRole)}
                          className="h-7 rounded-[4px] bg-canvas border border-hairline px-2 font-mono text-[11px] text-signal disabled:opacity-50 cursor-pointer"
                        >
                          {ROLE_OPTIONS.map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                      </td>
                      <td className={`px-4 py-2.5 font-mono text-[11px] text-right tabular-nums ${col.nullRate > 0.2 ? 'text-warning' : 'text-ink-secondary'}`}>
                        {(col.nullRate * 100).toFixed(1)}%
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-right tabular-nums text-ink-secondary">
                        {col.uniqueCount.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-ink-primary/85 tabular-nums">
                        {col.numericStats && (
                          <span>
                            {formatCompactNumber(col.numericStats.min)} / {formatCompactNumber(col.numericStats.median)} / {formatCompactNumber(col.numericStats.p95)} / {formatCompactNumber(col.numericStats.max)}
                            <span className="text-ink-secondary ml-2">
                              skew {col.numericStats.skew.toFixed(2)} · IQR {col.numericStats.outlierCount} / MAD {col.numericStats.madOutlierCount ?? 0} outliers
                            </span>
                          </span>
                        )}
                        {col.dateRange && (
                          <span>
                            {col.dateRange.minIso} → {col.dateRange.maxIso} ({col.dateRange.spanDays}d)
                          </span>
                        )}
                        {col.topCategories && col.topCategories.length > 0 && (
                          <span>
                            {col.topCategories.slice(0, 3).map((c) => `${c.value} (${c.pct.toFixed(0)}%)`).join(', ')}
                          </span>
                        )}
                        {!col.numericStats && !col.dateRange && (!col.topCategories || col.topCategories.length === 0) && (
                          <span className="text-ink-secondary">
                            {col.sampleValues.slice(0, 3).join(', ') || 'all null'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => toggleDropColumn(col.name)}
                          title={isDropped ? 'Restore column' : 'Drop noisy column'}
                          aria-label={isDropped ? `Restore column ${col.name}` : `Drop column ${col.name}`}
                          className={`h-7 w-7 rounded-[4px] inline-flex items-center justify-center border cursor-pointer transition-colors ${
                            isDropped
                              ? 'border-signal/55 bg-signal/12 text-signal'
                              : 'border-hairline bg-elevated text-ink-secondary hover:text-critical hover:border-critical/45'
                          }`}
                        >
                          {isDropped ? <Eye className="w-3.5 h-3.5" aria-hidden="true" /> : <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
