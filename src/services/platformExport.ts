import { AuditEntry, DecisionRecord } from '../types/decisionPlatform.ts';

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportDecisionsToCsv(decisions: DecisionRecord[], filename?: string): void {
  const headers = [
    'Decision ID',
    'Run ID',
    'Record ID',
    'Title',
    'Category',
    'Priority',
    'Owner',
    'Region',
    'Period',
    'Volume Created',
    'Volume Closed',
    'Backlog Count',
    'Backlog %',
    'SLA Compliance %',
    'Resolution Hrs',
    'CSAT Score',
    'Risk Score',
    'Computed Status',
    'Effective Status',
    'Workflow State',
    'Confidence',
    'Primary Driver',
    'Recommended Action',
    'Override Reason',
    'Updated At',
  ];

  const rows = decisions.map((d) => [
    d.id,
    d.runId,
    d.recordId,
    d.recordTitle,
    d.category,
    d.priority,
    d.owner,
    d.region,
    d.period,
    d.volumeCreated,
    d.volumeClosed,
    d.backlogCount,
    d.backlogRatioPct,
    d.slaCompliancePct,
    d.resolutionHrs,
    d.satisfactionScore,
    d.riskScore,
    d.computedStatus,
    d.effectiveStatus,
    d.workflowState,
    d.confidence,
    d.primaryDriver,
    d.recommendedAction,
    d.overrideReason || '',
    d.updatedAt,
  ]);

  const csv = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');

  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(filename || `decision-os-audit-${stamp}.csv`, csv, 'text/csv;charset=utf-8;');
}

export function exportDecisionsToJson(decisions: DecisionRecord[], filename?: string): void {
  const stamp = new Date().toISOString().slice(0, 10);
  const payload = {
    exportedAt: new Date().toISOString(),
    recordCount: decisions.length,
    decisions,
  };
  triggerDownload(
    filename || `decision-os-audit-${stamp}.json`,
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8;'
  );
}

export function exportAuditLedgerToCsv(entries: AuditEntry[], filename?: string): void {
  const headers = ['Audit ID', 'Timestamp', 'Actor', 'Entity Type', 'Entity ID', 'Action', 'Summary', 'Details', 'Previous Value', 'Next Value'];
  const rows = entries.map((e) => [
    e.id,
    e.timestamp,
    e.actor,
    e.entityType,
    e.entityId,
    e.action,
    e.summary,
    e.details,
    e.previousValue || '',
    e.nextValue || '',
  ]);
  const csv = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');

  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(filename || `decision-os-ledger-${stamp}.csv`, csv, 'text/csv;charset=utf-8;');
}

export function exportAuditLedgerToJson(entries: AuditEntry[], filename?: string): void {
  const stamp = new Date().toISOString().slice(0, 10);
  const payload = {
    exportedAt: new Date().toISOString(),
    eventCount: entries.length,
    events: entries,
  };
  triggerDownload(
    filename || `decision-os-ledger-${stamp}.json`,
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8;'
  );
}

export function downloadSampleIngestionCsv(): void {
  const headers = [
    'title',
    'category',
    'priority',
    'workType',
    'owner',
    'region',
    'period',
    'volumeCreated',
    'volumeClosed',
    'slaCompliancePct',
    'resolutionHrs',
    'satisfactionScore',
    'unitCostUsd',
  ];
  const sampleRows = [
    ['Payment Gateway Timeout Queue', 'Payments', 'Critical', 'Incident', 'Priya Nair', 'NA-East', '2026-10', 1420, 1345, 90.8, 6.4, 3.82, 85],
    ['Card Settlement Batch Runs', 'Payments', 'High', 'Service Request', 'Priya Nair', 'EMEA', '2026-11', 2180, 2158, 97.6, 2.2, 4.62, 44],
    ['KYC Document Verification', 'Onboarding', 'High', 'Service Request', 'Marco Silva', 'NA-West', '2026-11', 1650, 1598, 94.4, 4.1, 4.18, 52],
    ['Fraud Alert Manual Review', 'Risk Ops', 'Critical', 'Incident', 'Hannah Cho', 'APAC', '2026-12', 1120, 1064, 88.9, 7.1, 3.74, 96],
    ['Chargeback Dispute Filing', 'Risk Ops', 'Medium', 'Service Request', 'Hannah Cho', 'NA-East', '2026-12', 890, 881, 96.9, 2.6, 4.49, 41],
    ['Merchant Webhook Retries', 'Platform', 'Medium', 'Incident', 'Marco Silva', 'EMEA', '2026-12', 1310, 1286, 95.2, 3.5, 4.26, 38],
  ];
  const csv = [
    headers.join(','),
    ...sampleRows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');
  triggerDownload('decision-os-sample-dataset.csv', csv, 'text/csv;charset=utf-8;');
}
