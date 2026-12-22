import {
  AuditLogEntry,
  ColumnarDataset,
  RowOverride,
  SnapshotEvaluation,
  ThresholdRule,
} from '../types/engine.ts';
import {
  getCellDisplayValue,
  getEvaluatedRowDetail,
  STATUS_FROM_CODE,
} from './columnarEngine.ts';

function escapeCsvCell(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function triggerDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportFilteredRowsCsv(
  dataset: ColumnarDataset,
  evaluation: SnapshotEvaluation,
  rules: ThresholdRule[],
  overrides: Record<number, RowOverride> | undefined
) {
  const headers = [
    'row_index',
    'effective_status',
    'computed_status',
    'risk_score',
    'primary_driver',
    'override_reason',
    ...dataset.columnNames,
  ];
  const lines = [headers.map(escapeCsvCell).join(',')];
  const limit = Math.min(evaluation.matchedIndices.length, 25000);

  for (let k = 0; k < limit; k++) {
    const idx = evaluation.matchedIndices[k];
    const detail = getEvaluatedRowDetail(dataset, idx, rules, evaluation, overrides);
    const cells = [
      idx + 1,
      detail.effectiveStatus,
      detail.computedStatus,
      detail.riskScore,
      detail.primaryDriver,
      detail.override?.reason || '',
      ...dataset.columnNames.map((_, ci) => getCellDisplayValue(dataset, ci, idx)),
    ];
    lines.push(cells.map(escapeCsvCell).join(','));
  }

  triggerDownload(
    lines.join('\n'),
    `${dataset.meta.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-decisions.csv`,
    'text/csv;charset=utf-8'
  );
}

export function exportFilteredRowsJson(
  dataset: ColumnarDataset,
  evaluation: SnapshotEvaluation,
  rules: ThresholdRule[],
  overrides: Record<number, RowOverride> | undefined
) {
  const limit = Math.min(evaluation.matchedIndices.length, 15000);
  const records = [];
  for (let k = 0; k < limit; k++) {
    const idx = evaluation.matchedIndices[k];
    const rowObj: Record<string, unknown> = {
      rowIndex: idx + 1,
      effectiveStatus: STATUS_FROM_CODE[evaluation.effectiveStatusCodes[idx]],
      computedStatus: STATUS_FROM_CODE[evaluation.computedStatusCodes[idx]],
      riskScore: evaluation.riskScores[idx],
      override: overrides?.[idx] || null,
    };
    const detail = getEvaluatedRowDetail(dataset, idx, rules, evaluation, overrides);
    rowObj.primaryDriver = detail.primaryDriver;
    dataset.columnNames.forEach((name, ci) => {
      rowObj[name] = getCellDisplayValue(dataset, ci, idx);
    });
    records.push(rowObj);
  }

  triggerDownload(
    JSON.stringify({ dataset: dataset.meta.name, exportedAt: new Date().toISOString(), rows: records }, null, 2),
    `${dataset.meta.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-decisions.json`,
    'application/json'
  );
}

export function exportAuditLogCsv(entries: AuditLogEntry[]) {
  const headers = ['id', 'timestamp', 'datasetName', 'type', 'actor', 'summary', 'details', 'previousValue', 'nextValue'];
  const lines = [headers.join(',')];
  for (const e of entries) {
    lines.push(
      [e.id, e.timestamp, e.datasetName, e.type, e.actor, e.summary, e.details, e.previousValue || '', e.nextValue || '']
        .map(escapeCsvCell)
        .join(',')
    );
  }
  triggerDownload(lines.join('\n'), `decision-os-audit-log.csv`, 'text/csv;charset=utf-8');
}

export function exportAuditLogJson(entries: AuditLogEntry[]) {
  triggerDownload(
    JSON.stringify({ exportedAt: new Date().toISOString(), entries }, null, 2),
    `decision-os-audit-log.json`,
    'application/json'
  );
}
