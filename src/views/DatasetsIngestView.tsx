import React, { useMemo, useRef, useState } from 'react';
import { Upload, Download, Trash2, AlertTriangle, Plus, RotateCcw } from 'lucide-react';
import { usePlatform } from '../services/platformStore.tsx';
import { parseUploadedFile } from '../services/fileParser.ts';
import { downloadSampleIngestionCsv } from '../services/platformExport.ts';
import { evaluateDataset } from '../services/scoringEngine.ts';
import { DatasetEntity, OperationalRecord } from '../types/decisionPlatform.ts';
import { formatUtcTimestamp } from '../components/StatusText.tsx';

interface DatasetsIngestViewProps {
  onNavigate: (view: string) => void;
}

interface ParsedPreview {
  fileName: string;
  columns: string[];
  rows: Record<string, any>[];
}

type FieldKey =
  | 'title'
  | 'category'
  | 'priority'
  | 'owner'
  | 'region'
  | 'period'
  | 'volumeCreated'
  | 'volumeClosed'
  | 'slaCompliancePct'
  | 'resolutionHrs'
  | 'satisfactionScore'
  | 'unitCostUsd';

const FIELD_LABELS: { key: FieldKey; label: string; required?: boolean }[] = [
  { key: 'title', label: 'Record Title', required: true },
  { key: 'category', label: 'Category' },
  { key: 'priority', label: 'Priority' },
  { key: 'owner', label: 'Owner' },
  { key: 'region', label: 'Region' },
  { key: 'period', label: 'Period (YYYY-MM)' },
  { key: 'volumeCreated', label: 'Volume Created', required: true },
  { key: 'volumeClosed', label: 'Volume Closed', required: true },
  { key: 'slaCompliancePct', label: 'SLA Compliance %', required: true },
  { key: 'resolutionHrs', label: 'Resolution Hrs', required: true },
  { key: 'satisfactionScore', label: 'CSAT (1–5)', required: true },
  { key: 'unitCostUsd', label: 'Unit Cost ($)' },
];

function autoMatchColumn(columns: string[], key: FieldKey): string {
  const candidates: Record<FieldKey, string[]> = {
    title: ['title', 'name', 'queue', 'incident', 'service', 'lane', 'item'],
    category: ['category', 'group', 'department', 'transport_mode', 'type', 'segment'],
    priority: ['priority', 'severity', 'tier'],
    owner: ['owner', 'agent', 'assignee', 'carrier', 'lead'],
    region: ['region', 'geo', 'location', 'zone'],
    period: ['period', 'month', 'date'],
    volumeCreated: ['volumecreated', 'volume_created', 'tickets_created', 'shipments', 'created', 'volume', 'count'],
    volumeClosed: ['volumeclosed', 'volume_closed', 'tickets_closed', 'closed', 'completed', 'delivered'],
    slaCompliancePct: ['slacompliancepct', 'sla_compliance_pct', 'sla', 'on_time_pct', 'compliance'],
    resolutionHrs: ['resolutionhrs', 'resolution_hrs', 'resolution', 'delay', 'lead_time', 'hrs', 'hours'],
    satisfactionScore: ['satisfactionscore', 'satisfaction_score', 'csat', 'satisfaction', 'rating', 'score'],
    unitCostUsd: ['unitcostusd', 'unit_cost_usd', 'cost', 'cost_usd', 'price'],
  };

  const lowerCols = columns.map((c) => ({ raw: c, norm: c.toLowerCase().replace(/[^a-z0-9]/g, '') }));
  for (const term of candidates[key]) {
    const cleanTerm = term.replace(/[^a-z0-9]/g, '');
    const exact = lowerCols.find((c) => c.norm === cleanTerm);
    if (exact) return exact.raw;
  }
  for (const term of candidates[key]) {
    const cleanTerm = term.replace(/[^a-z0-9]/g, '');
    const partial = lowerCols.find((c) => c.norm.includes(cleanTerm));
    if (partial) return partial.raw;
  }
  return '';
}

function toNum(v: unknown, fallback = 0): number {
  const n = Number(String(v ?? '').replace(/[$,%\s]/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

export const DatasetsIngestView: React.FC<DatasetsIngestViewProps> = ({ onNavigate }) => {
  const {
    state,
    activeDataset,
    setActiveDataset,
    ingestDataset,
    addSingleRecord,
    deleteDataset,
    resetToBaseline,
  } = usePlatform();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [preview, setPreview] = useState<ParsedPreview | null>(null);
  const [datasetName, setDatasetName] = useState('');
  const [datasetDomain, setDatasetDomain] = useState<DatasetEntity['domain']>('custom');
  const [mapping, setMapping] = useState<Record<FieldKey, string>>({} as Record<FieldKey, string>);

  // Single record manual entry state
  const [recForm, setRecForm] = useState({
    title: '',
    category: 'Infrastructure',
    priority: 'High' as OperationalRecord['priority'],
    workType: 'Incident',
    owner: 'David Wilson',
    region: 'NA-East',
    period: '2026-12',
    volumeCreated: 850,
    volumeClosed: 810,
    slaCompliancePct: 92.5,
    resolutionHrs: 5.9,
    satisfactionScore: 3.95,
    unitCostUsd: 58,
  });
  const [recError, setRecError] = useState<string | null>(null);

  // Confirm reset modal state (never window.confirm)
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const datasetStats = useMemo(() => {
    return state.datasets.map((ds) => {
      const dsRecords = state.records.filter((r) => r.datasetId === ds.id);
      const dsRuns = state.runs.filter((r) => r.datasetId === ds.id);
      const evalSummary = evaluateDataset(dsRecords, state.policy).summary;
      return { ds, recordCount: dsRecords.length, runCount: dsRuns.length, evalSummary };
    });
  }, [state.datasets, state.records, state.runs, state.policy]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setIsParsing(true);
    try {
      const result = await parseUploadedFile(file);
      const cols = Object.keys(result.data[0] || {});
      if (cols.length === 0) {
        throw new Error('Uploaded file has no readable columns.');
      }
      const nextMapping = {} as Record<FieldKey, string>;
      for (const f of FIELD_LABELS) {
        nextMapping[f.key] = autoMatchColumn(cols, f.key);
      }
      setMapping(nextMapping);
      setPreview({
        fileName: result.fileName,
        columns: cols,
        rows: result.data,
      });
      setDatasetName(result.fileName.replace(/\.(csv|tsv|txt|json|xlsx|xls|ods|xlsm)$/i, ''));
    } catch (err: any) {
      setPreview(null);
      setUploadError(err?.message || 'Failed to parse file.');
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCommitImport = () => {
    if (!preview) return;
    setUploadError(null);
    if (!datasetName.trim()) {
      setUploadError('Please enter a dataset name.');
      return;
    }

    const mappedRecords: Omit<OperationalRecord, 'id' | 'datasetId'>[] = preview.rows
      .map((row, idx) => {
        const volCreated = Math.max(1, Math.round(toNum(mapping.volumeCreated ? row[mapping.volumeCreated] : 100, 100)));
        const rawClosed = mapping.volumeClosed ? toNum(row[mapping.volumeClosed], volCreated) : volCreated;
        const volClosed = Math.min(volCreated, Math.max(0, Math.round(rawClosed)));
        const rawSla = mapping.slaCompliancePct ? toNum(row[mapping.slaCompliancePct], 95) : 95;
        const sla = Math.min(100, Math.max(0, rawSla));
        const resHrs = Math.max(0.1, mapping.resolutionHrs ? toNum(row[mapping.resolutionHrs], 3.0) : 3.0);
        const rawSat = mapping.satisfactionScore ? toNum(row[mapping.satisfactionScore], 4.2) : 4.2;
        const sat = Math.min(5, Math.max(1, rawSat));
        const unitCost = Math.max(1, mapping.unitCostUsd ? toNum(row[mapping.unitCostUsd], 40) : 40);
        const rawPriority = String(mapping.priority ? row[mapping.priority] || '' : '').toLowerCase();
        const priority: OperationalRecord['priority'] = rawPriority.includes('crit')
          ? 'Critical'
          : rawPriority.includes('high')
            ? 'High'
            : rawPriority.includes('low')
              ? 'Low'
              : 'Medium';

        return {
          title: String(mapping.title ? row[mapping.title] || `Record ${idx + 1}` : `Record ${idx + 1}`),
          category: String(mapping.category ? row[mapping.category] || 'General' : 'General'),
          priority,
          workType: 'Imported Record',
          owner: String(mapping.owner ? row[mapping.owner] || state.operatorName : state.operatorName),
          region: String(mapping.region ? row[mapping.region] || 'Global' : 'Global'),
          period: String(mapping.period ? row[mapping.period] || '2026-12' : '2026-12').slice(0, 7),
          volumeCreated: volCreated,
          volumeClosed: volClosed,
          slaCompliancePct: sla,
          resolutionHrs: resHrs,
          satisfactionScore: sat,
          unitCostUsd: unitCost,
        };
      });

    const res = ingestDataset(
      {
        name: datasetName.trim(),
        domain: datasetDomain,
        description: `Imported from ${preview.fileName} (${mappedRecords.length} rows).`,
        columnNames: preview.columns,
      },
      mappedRecords
    );

    if (!res.ok) {
      setUploadError(res.error || 'Import failed.');
      return;
    }

    setPreview(null);
    setDatasetName('');
    onNavigate('overview');
  };

  const handleAddRecord = (e: React.FormEvent) => {
    e.preventDefault();
    setRecError(null);
    const res = addSingleRecord({
      ...recForm,
      volumeCreated: Number(recForm.volumeCreated),
      volumeClosed: Number(recForm.volumeClosed),
      slaCompliancePct: Number(recForm.slaCompliancePct),
      resolutionHrs: Number(recForm.resolutionHrs),
      satisfactionScore: Number(recForm.satisfactionScore),
      unitCostUsd: Number(recForm.unitCostUsd),
    });
    if (!res.ok) {
      setRecError(res.error || 'Could not add record.');
      return;
    }
    setRecForm((p) => ({ ...p, title: '' }));
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#1E2733] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[#EDF2F7] tracking-tight">
            Datasets & Ingest
          </h1>
          <p className="mt-1 text-xs text-[#8492A6]">
            Upload CSV, JSON, or Excel datasets with magic-byte validation, add individual records, or reset state to baseline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={downloadSampleIngestionCsv}
            className="px-3 py-1.5 text-xs border border-[#2C3949] bg-[#10161E] hover:border-[#D4AD63] text-[#EDF2F7] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Sample CSV
          </button>
          <button
            onClick={() => setConfirmResetOpen(true)}
            className="px-3 py-1.5 text-xs border border-[#2C3949] bg-[#10161E] hover:border-[#EF4444] text-[#F87171] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Baseline
          </button>
        </div>
      </div>

      {/* Loaded Datasets Table */}
      <div className="border border-[#1E2733] bg-[#10161E] overflow-x-auto">
        <div className="px-4 py-3 border-b border-[#1E2733] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#EDF2F7]">Registered Datasets ({state.datasets.length})</h2>
          <span className="text-xs font-mono text-[#8492A6]">Evaluated against current policy</span>
        </div>
        <table className="w-full text-xs">
          <thead className="bg-[#0E141B] border-b border-[#1E2733] text-[#8492A6]">
            <tr>
              <th className="text-left px-4 py-2.5 font-medium">Dataset</th>
              <th className="text-left px-3 py-2.5 font-medium">Source</th>
              <th className="text-right px-3 py-2.5 font-medium">Records</th>
              <th className="text-right px-3 py-2.5 font-medium">Runs</th>
              <th className="text-right px-3 py-2.5 font-medium">Passing</th>
              <th className="text-right px-3 py-2.5 font-medium">Warning</th>
              <th className="text-right px-3 py-2.5 font-medium">Critical</th>
              <th className="text-left px-3 py-2.5 font-medium">Imported</th>
              <th className="text-right px-4 py-2.5 font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E2733]">
            {datasetStats.map(({ ds, recordCount, runCount, evalSummary }) => {
              const isActive = activeDataset?.id === ds.id;
              return (
                <tr key={ds.id} className={isActive ? 'bg-[#D4AD63]/8' : 'hover:bg-[#151D27]/60'}>
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-[#EDF2F7]">{ds.name}</div>
                    <div className="text-[11px] text-[#8492A6]">{ds.description}</div>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[#94A3B8] uppercase">{ds.sourceType}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#EDF2F7]">{recordCount}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#94A3B8]">{runCount}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#4ADE80]">{evalSummary.passingCount}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#FBBF24]">{evalSummary.warningCount}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#F87171]">{evalSummary.criticalCount}</td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-[#8492A6] whitespace-nowrap tabular-nums">
                    {formatUtcTimestamp(ds.importedAt)}
                  </td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      {!isActive ? (
                        <button
                          onClick={() => {
                            setActiveDataset(ds.id);
                            onNavigate('overview');
                          }}
                          className="text-xs font-medium text-[#D4AD63] hover:underline cursor-pointer"
                        >
                          Activate
                        </button>
                      ) : (
                        <span className="text-[11px] font-mono text-[#4ADE80]">Active</span>
                      )}
                      {state.datasets.length > 1 && (
                        <button
                          onClick={() => setConfirmDeleteId(ds.id)}
                          className="p-1 text-[#8492A6] hover:text-[#F87171] cursor-pointer"
                          title={`Delete ${ds.name}`}
                          aria-label={`Delete ${ds.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Two-Column Split: File Upload & Column Mapper + Manual Single Record Entry */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Upload & Map */}
        <div className="xl:col-span-7 border border-[#1E2733] bg-[#10161E] p-4 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[#EDF2F7]">Import File (CSV / JSON / XLSX)</h2>
            <p className="text-xs text-[#8492A6] mt-0.5">
              Files pass magic-byte signature checks before parsing. Executable and binary-corrupted files are blocked and logged.
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,.txt,.json,.xlsx,.xls,.ods"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isParsing}
            className="w-full py-6 border border-dashed border-[#2C3949] hover:border-[#D4AD63] bg-[#0B0F14] text-center transition-colors cursor-pointer space-y-1.5"
          >
            <Upload className="w-5 h-5 text-[#D4AD63] mx-auto" />
            <div className="text-xs font-medium text-[#EDF2F7]">
              {isParsing ? 'Validating & parsing file...' : 'Select CSV, JSON, or Excel dataset'}
            </div>
            <div className="text-[11px] font-mono text-[#8492A6]">
              Auto-maps operational columns and scores immediately under active policy
            </div>
          </button>

          {uploadError && (
            <div className="p-3 border border-[#EF4444]/40 bg-[#EF4444]/10 flex items-center gap-2 text-xs text-[#F87171]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}

          {preview && (
            <div className="space-y-4 border-t border-[#1E2733] pt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-[#94A3B8]">Dataset Name</label>
                  <input
                    type="text"
                    value={datasetName}
                    onChange={(e) => setDatasetName(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-[#94A3B8]">Domain</label>
                  <select
                    value={datasetDomain}
                    onChange={(e) => setDatasetDomain(e.target.value as DatasetEntity['domain'])}
                    className="w-full px-3 py-1.5 text-xs bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
                  >
                    <option value="custom">Custom Operations</option>
                    <option value="service_ops">IT Service Operations</option>
                    <option value="supply_chain">Supply Chain & Freight</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-[#C1CBD8] mb-2">
                  Column Mapping ({preview.rows.length} rows detected from {preview.fileName})
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {FIELD_LABELS.map((f) => (
                    <div key={f.key} className="space-y-1">
                      <label className="block text-[11px] text-[#8492A6]">
                        {f.label}{f.required ? ' *' : ''}
                      </label>
                      <select
                        value={mapping[f.key] || ''}
                        onChange={(e) => setMapping((p) => ({ ...p, [f.key]: e.target.value }))}
                        className="w-full px-2 py-1 text-xs font-mono bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
                      >
                        <option value="">Default</option>
                        {preview.columns.map((col) => (
                          <option key={col} value={col}>{col}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setPreview(null)}
                  className="px-3 py-1.5 text-xs border border-[#2C3949] text-[#C1CBD8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCommitImport}
                  className="px-4 py-1.5 text-xs font-semibold bg-[#D4AD63] hover:bg-[#E0BC76] text-[#0B0F14] cursor-pointer"
                >
                  Ingest & Score {preview.rows.length} Records
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Manual Single Record Entry */}
        <form onSubmit={handleAddRecord} className="xl:col-span-5 border border-[#1E2733] bg-[#10161E] p-4 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-[#EDF2F7]">Add Single Operational Record</h2>
            <p className="text-xs text-[#8492A6] mt-0.5">
              Appends directly to <span className="text-[#C1CBD8]">{activeDataset?.name}</span>, scores live, and writes an audit record.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="space-y-1">
              <label className="text-xs text-[#94A3B8]">Title *</label>
              <input
                type="text"
                value={recForm.title}
                onChange={(e) => setRecForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Database Failover Incident Queue"
                className="w-full px-2.5 py-1.5 text-xs bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-xs text-[#94A3B8]">Category</label>
                <input
                  type="text"
                  value={recForm.category}
                  onChange={(e) => setRecForm((p) => ({ ...p, category: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#94A3B8]">Priority</label>
                <select
                  value={recForm.priority}
                  onChange={(e) => setRecForm((p) => ({ ...p, priority: e.target.value as OperationalRecord['priority'] }))}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
                >
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <label className="text-xs text-[#94A3B8]">Owner</label>
                <input
                  type="text"
                  value={recForm.owner}
                  onChange={(e) => setRecForm((p) => ({ ...p, owner: e.target.value }))}
                  className="w-full px-2 py-1.5 text-xs bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#94A3B8]">Region</label>
                <input
                  type="text"
                  value={recForm.region}
                  onChange={(e) => setRecForm((p) => ({ ...p, region: e.target.value }))}
                  className="w-full px-2 py-1.5 text-xs bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#94A3B8]">Period</label>
                <input
                  type="text"
                  value={recForm.period}
                  onChange={(e) => setRecForm((p) => ({ ...p, period: e.target.value }))}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <label className="text-xs text-[#94A3B8]">Created</label>
                <input
                  type="number"
                  value={recForm.volumeCreated}
                  onChange={(e) => setRecForm((p) => ({ ...p, volumeCreated: Number(e.target.value) }))}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#94A3B8]">Closed</label>
                <input
                  type="number"
                  value={recForm.volumeClosed}
                  onChange={(e) => setRecForm((p) => ({ ...p, volumeClosed: Number(e.target.value) }))}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#94A3B8]">Unit Cost ($)</label>
                <input
                  type="number"
                  value={recForm.unitCostUsd}
                  onChange={(e) => setRecForm((p) => ({ ...p, unitCostUsd: Number(e.target.value) }))}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <label className="text-xs text-[#94A3B8]">SLA %</label>
                <input
                  type="number"
                  step="0.1"
                  value={recForm.slaCompliancePct}
                  onChange={(e) => setRecForm((p) => ({ ...p, slaCompliancePct: Number(e.target.value) }))}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#94A3B8]">Res (hrs)</label>
                <input
                  type="number"
                  step="0.1"
                  value={recForm.resolutionHrs}
                  onChange={(e) => setRecForm((p) => ({ ...p, resolutionHrs: Number(e.target.value) }))}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#94A3B8]">CSAT (1–5)</label>
                <input
                  type="number"
                  step="0.05"
                  value={recForm.satisfactionScore}
                  onChange={(e) => setRecForm((p) => ({ ...p, satisfactionScore: Number(e.target.value) }))}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-[#0B0F14] border border-[#2C3949] text-[#EDF2F7]"
                />
              </div>
            </div>
          </div>

          {recError && (
            <div className="flex items-center gap-2 text-xs text-[#F87171]">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{recError}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full py-2 text-xs font-semibold bg-[#D4AD63] hover:bg-[#E0BC76] text-[#0B0F14] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add & Score Record
          </button>
        </form>
      </div>

      {/* Confirm Reset Dialog */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-black/70" onClick={() => setConfirmResetOpen(false)} />
          <div className="relative w-full max-w-md bg-[#10161E] border border-[#2C3949] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[#EDF2F7]">Reset platform to baseline?</h3>
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              This will remove all uploaded datasets, committed simulation runs, manual overrides, and custom audit entries, restoring the seeded baseline datasets.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmResetOpen(false)}
                className="px-3 py-1.5 text-xs border border-[#2C3949] text-[#C1CBD8] cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  resetToBaseline();
                  setConfirmResetOpen(false);
                }}
                className="px-3 py-1.5 text-xs font-semibold bg-[#EF4444] text-white cursor-pointer"
              >
                Reset All Data
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Dataset Dialog */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-black/70" onClick={() => setConfirmDeleteId(null)} />
          <div className="relative w-full max-w-md bg-[#10161E] border border-[#2C3949] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[#EDF2F7]">Delete dataset?</h3>
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              Linked operational records, runs, and decisions for this dataset will be deleted and logged to the audit ledger.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="px-3 py-1.5 text-xs border border-[#2C3949] text-[#C1CBD8] cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  deleteDataset(confirmDeleteId);
                  setConfirmDeleteId(null);
                }}
                className="px-3 py-1.5 text-xs font-semibold bg-[#EF4444] text-white cursor-pointer"
              >
                Delete Dataset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
