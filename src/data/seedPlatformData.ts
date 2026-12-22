import {
  AuditEntry,
  DatasetEntity,
  DecisionRecord,
  OperationalRecord,
  PlatformState,
  PolicyConfig,
  SimulationRun,
} from '../types/decisionPlatform.ts';
import { evaluateDataset } from '../services/scoringEngine.ts';

export const BASELINE_POLICY: PolicyConfig = {
  id: 'pol-ops-default-v1',
  name: 'Enterprise SLA Policy v1.0',
  slaTargetPct: 94.0,
  slaWarningPct: 96.5,
  maxResolutionHrs: 5.5,
  resolutionWarningHrs: 3.2,
  minSatisfactionScore: 4.1,
  satisfactionWarningScore: 4.35,
  backlogCriticalPct: 3.0,
  backlogWarningPct: 1.2,
  riskThresholdCritical: 58,
  riskThresholdWarning: 28,
  weights: {
    sla: 35,
    resolution: 25,
    satisfaction: 25,
    backlog: 15,
  },
  updatedAt: '2026-12-01T09:00:00.000Z',
  updatedBy: 'Elara Vance',
};

export const SEED_DATASETS: DatasetEntity[] = [
  {
    id: 'ds-contoso-ops',
    name: 'Contoso Service Operations',
    domain: 'service_ops',
    description: 'Monthly IT incident & service request performance across infrastructure, identity, applications, network, and endpoint queues.',
    sourceType: 'seeded',
    importedAt: '2026-12-01T08:30:00.000Z',
    columnNames: [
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
    ],
  },
  {
    id: 'ds-global-freight',
    name: 'Global Freight & Fulfillment',
    domain: 'supply_chain',
    description: 'Regional carrier fulfillment performance mapped to SLA delivery compliance, delay hours, partner CSAT, and open backlog.',
    sourceType: 'seeded',
    importedAt: '2026-12-02T10:15:00.000Z',
    columnNames: [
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
    ],
  },
];

export const SEED_RECORDS: OperationalRecord[] = [
  // Dataset 1: Contoso Service Operations (20 balanced passing / warning / critical records across 2026-07..2026-12)
  { id: 'REC-101', datasetId: 'ds-contoso-ops', title: 'Core Compute Cluster — High Priority Incidents', category: 'Infrastructure', priority: 'Critical', workType: 'Incident', owner: 'David Wilson', region: 'NA-East', period: '2026-07', volumeCreated: 1840, volumeClosed: 1828, slaCompliancePct: 97.4, resolutionHrs: 2.4, satisfactionScore: 4.55, unitCostUsd: 48 },
  { id: 'REC-102', datasetId: 'ds-contoso-ops', title: 'SSO & MFA Token Failures', category: 'Identity & Access', priority: 'High', workType: 'Incident', owner: 'Daniel Young', region: 'NA-West', period: '2026-07', volumeCreated: 1620, volumeClosed: 1582, slaCompliancePct: 93.1, resolutionHrs: 4.9, satisfactionScore: 4.02, unitCostUsd: 54 },
  { id: 'REC-103', datasetId: 'ds-contoso-ops', title: 'ERP Billing Batch Queue Delays', category: 'Core Applications', priority: 'Critical', workType: 'Incident', owner: 'Joseph Hall', region: 'EMEA', period: '2026-07', volumeCreated: 1410, volumeClosed: 1352, slaCompliancePct: 89.4, resolutionHrs: 6.9, satisfactionScore: 3.78, unitCostUsd: 72 },
  { id: 'REC-104', datasetId: 'ds-contoso-ops', title: 'Standard Laptop Provisioning', category: 'Endpoint Support', priority: 'Low', workType: 'Service Request', owner: 'Jessica Clark', region: 'NA-East', period: '2026-08', volumeCreated: 2210, volumeClosed: 2201, slaCompliancePct: 98.6, resolutionHrs: 1.8, satisfactionScore: 4.68, unitCostUsd: 26 },
  { id: 'REC-105', datasetId: 'ds-contoso-ops', title: 'Branch WAN Packet Loss Triage', category: 'Network & Edge', priority: 'High', workType: 'Incident', owner: 'Brittany Martin', region: 'APAC', period: '2026-08', volumeCreated: 980, volumeClosed: 958, slaCompliancePct: 94.8, resolutionHrs: 3.9, satisfactionScore: 4.24, unitCostUsd: 61 },
  { id: 'REC-106', datasetId: 'ds-contoso-ops', title: 'Storage Replication Alerts', category: 'Infrastructure', priority: 'High', workType: 'Incident', owner: 'David Wilson', region: 'EMEA', period: '2026-08', volumeCreated: 1350, volumeClosed: 1326, slaCompliancePct: 95.3, resolutionHrs: 3.6, satisfactionScore: 4.30, unitCostUsd: 52 },
  { id: 'REC-107', datasetId: 'ds-contoso-ops', title: 'Role Entitlement Access Reviews', category: 'Identity & Access', priority: 'Medium', workType: 'Service Request', owner: 'Daniel Young', region: 'NA-East', period: '2026-09', volumeCreated: 1790, volumeClosed: 1776, slaCompliancePct: 97.9, resolutionHrs: 2.1, satisfactionScore: 4.52, unitCostUsd: 28 },
  { id: 'REC-108', datasetId: 'ds-contoso-ops', title: 'CRM Sync Timeout Exceptions', category: 'Core Applications', priority: 'High', workType: 'Incident', owner: 'Joseph Hall', region: 'NA-West', period: '2026-09', volumeCreated: 1290, volumeClosed: 1236, slaCompliancePct: 91.2, resolutionHrs: 5.8, satisfactionScore: 3.94, unitCostUsd: 66 },
  { id: 'REC-109', datasetId: 'ds-contoso-ops', title: 'VPN Gateway Cert Rotation', category: 'Network & Edge', priority: 'Medium', workType: 'Change Request', owner: 'Brittany Martin', region: 'EMEA', period: '2026-09', volumeCreated: 740, volumeClosed: 734, slaCompliancePct: 96.8, resolutionHrs: 2.7, satisfactionScore: 4.44, unitCostUsd: 39 },
  { id: 'REC-110', datasetId: 'ds-contoso-ops', title: 'MDM Compliance Quarantine Tickets', category: 'Endpoint Support', priority: 'Medium', workType: 'Incident', owner: 'Jessica Clark', region: 'APAC', period: '2026-10', volumeCreated: 1510, volumeClosed: 1479, slaCompliancePct: 94.5, resolutionHrs: 3.8, satisfactionScore: 4.21, unitCostUsd: 34 },
  { id: 'REC-111', datasetId: 'ds-contoso-ops', title: 'Kubernetes Node Eviction Incidents', category: 'Infrastructure', priority: 'Critical', workType: 'Incident', owner: 'David Wilson', region: 'NA-West', period: '2026-10', volumeCreated: 1120, volumeClosed: 1068, slaCompliancePct: 88.7, resolutionHrs: 7.4, satisfactionScore: 3.69, unitCostUsd: 88 },
  { id: 'REC-112', datasetId: 'ds-contoso-ops', title: 'Privileged Access Escalations', category: 'Identity & Access', priority: 'High', workType: 'Incident', owner: 'Daniel Young', region: 'EMEA', period: '2026-10', volumeCreated: 860, volumeClosed: 851, slaCompliancePct: 96.9, resolutionHrs: 2.6, satisfactionScore: 4.48, unitCostUsd: 45 },
  { id: 'REC-113', datasetId: 'ds-contoso-ops', title: 'Payroll Integration Reconciliation', category: 'Core Applications', priority: 'Critical', workType: 'Incident', owner: 'Joseph Hall', region: 'NA-East', period: '2026-11', volumeCreated: 940, volumeClosed: 912, slaCompliancePct: 94.1, resolutionHrs: 4.4, satisfactionScore: 4.18, unitCostUsd: 74 },
  { id: 'REC-114', datasetId: 'ds-contoso-ops', title: 'Zero-Trust Proxy Latency Spikes', category: 'Network & Edge', priority: 'High', workType: 'Incident', owner: 'Brittany Martin', region: 'NA-West', period: '2026-11', volumeCreated: 1240, volumeClosed: 1179, slaCompliancePct: 90.6, resolutionHrs: 6.2, satisfactionScore: 3.86, unitCostUsd: 69 },
  { id: 'REC-115', datasetId: 'ds-contoso-ops', title: 'Patch Deployment Rollback Queue', category: 'Endpoint Support', priority: 'High', workType: 'Incident', owner: 'Jessica Clark', region: 'EMEA', period: '2026-11', volumeCreated: 1680, volumeClosed: 1666, slaCompliancePct: 97.6, resolutionHrs: 2.3, satisfactionScore: 4.59, unitCostUsd: 31 },
  { id: 'REC-116', datasetId: 'ds-contoso-ops', title: 'Backup Integrity Verification Jobs', category: 'Infrastructure', priority: 'Medium', workType: 'Service Request', owner: 'David Wilson', region: 'APAC', period: '2026-11', volumeCreated: 1180, volumeClosed: 1173, slaCompliancePct: 98.9, resolutionHrs: 1.6, satisfactionScore: 4.74, unitCostUsd: 29 },
  { id: 'REC-117', datasetId: 'ds-contoso-ops', title: 'API Key Rotation Service Requests', category: 'Identity & Access', priority: 'Medium', workType: 'Service Request', owner: 'Daniel Young', region: 'APAC', period: '2026-12', volumeCreated: 1460, volumeClosed: 1435, slaCompliancePct: 95.1, resolutionHrs: 3.4, satisfactionScore: 4.28, unitCostUsd: 36 },
  { id: 'REC-118', datasetId: 'ds-contoso-ops', title: 'Analytics Warehouse Job Failures', category: 'Core Applications', priority: 'High', workType: 'Incident', owner: 'Joseph Hall', region: 'APAC', period: '2026-12', volumeCreated: 1090, volumeClosed: 1039, slaCompliancePct: 92.8, resolutionHrs: 5.9, satisfactionScore: 3.98, unitCostUsd: 78 },
  { id: 'REC-119', datasetId: 'ds-contoso-ops', title: 'SD-WAN Failover Drill Exceptions', category: 'Network & Edge', priority: 'Medium', workType: 'Change Request', owner: 'Brittany Martin', region: 'NA-East', period: '2026-12', volumeCreated: 690, volumeClosed: 685, slaCompliancePct: 98.2, resolutionHrs: 1.9, satisfactionScore: 4.63, unitCostUsd: 42 },
  { id: 'REC-120', datasetId: 'ds-contoso-ops', title: 'Remote Peripheral Replacement Queue', category: 'Endpoint Support', priority: 'Low', workType: 'Service Request', owner: 'Jessica Clark', region: 'NA-West', period: '2026-12', volumeCreated: 1520, volumeClosed: 1510, slaCompliancePct: 97.1, resolutionHrs: 2.5, satisfactionScore: 4.46, unitCostUsd: 24 },

  // Dataset 2: Global Freight & Fulfillment (8 records)
  { id: 'REC-201', datasetId: 'ds-global-freight', title: 'NA Express Air Lane — FedEx', category: 'Air Freight', priority: 'High', workType: 'Express Shipment', owner: 'Maya Lin', region: 'NA-East', period: '2026-09', volumeCreated: 4200, volumeClosed: 4168, slaCompliancePct: 97.4, resolutionHrs: 2.1, satisfactionScore: 4.72, unitCostUsd: 34 },
  { id: 'REC-202', datasetId: 'ds-global-freight', title: 'EMEA Priority Air — DHL Global', category: 'Air Freight', priority: 'High', workType: 'Express Shipment', owner: 'Lukas Weber', region: 'EMEA', period: '2026-10', volumeCreated: 3800, volumeClosed: 3754, slaCompliancePct: 96.1, resolutionHrs: 2.8, satisfactionScore: 4.58, unitCostUsd: 31 },
  { id: 'REC-203', datasetId: 'ds-global-freight', title: 'Trans-Pacific Container — Maersk', category: 'Ocean Cargo', priority: 'Critical', workType: 'Bulk Freight', owner: 'Kenji Sato', region: 'APAC', period: '2026-10', volumeCreated: 5600, volumeClosed: 5280, slaCompliancePct: 90.4, resolutionHrs: 7.2, satisfactionScore: 3.92, unitCostUsd: 19 },
  { id: 'REC-204', datasetId: 'ds-global-freight', title: 'Atlantic Port Lane — Hapag-Lloyd', category: 'Ocean Cargo', priority: 'High', workType: 'Bulk Freight', owner: 'Lukas Weber', region: 'NA-East', period: '2026-11', volumeCreated: 4900, volumeClosed: 4782, slaCompliancePct: 94.3, resolutionHrs: 4.6, satisfactionScore: 4.22, unitCostUsd: 18 },
  { id: 'REC-205', datasetId: 'ds-global-freight', title: 'Midwest Linehaul — J.B. Hunt', category: 'Road Freight', priority: 'Medium', workType: 'Ground Freight', owner: 'Maya Lin', region: 'NA-West', period: '2026-11', volumeCreated: 6200, volumeClosed: 6155, slaCompliancePct: 96.8, resolutionHrs: 2.5, satisfactionScore: 4.51, unitCostUsd: 12 },
  { id: 'REC-206', datasetId: 'ds-global-freight', title: 'EU Cross-Border — DB Schenker', category: 'Road Freight', priority: 'Medium', workType: 'Ground Freight', owner: 'Lukas Weber', region: 'EMEA', period: '2026-12', volumeCreated: 5100, volumeClosed: 4990, slaCompliancePct: 94.6, resolutionHrs: 3.7, satisfactionScore: 4.29, unitCostUsd: 13 },
  { id: 'REC-207', datasetId: 'ds-global-freight', title: 'Eurasia Intermodal — China Rail', category: 'Rail Transport', priority: 'High', workType: 'Intermodal', owner: 'Kenji Sato', region: 'APAC', period: '2026-12', volumeCreated: 3400, volumeClosed: 3240, slaCompliancePct: 91.8, resolutionHrs: 6.1, satisfactionScore: 4.01, unitCostUsd: 15 },
  { id: 'REC-208', datasetId: 'ds-global-freight', title: 'West Corridor Rail — Union Pacific', category: 'Rail Transport', priority: 'Medium', workType: 'Intermodal', owner: 'Maya Lin', region: 'NA-West', period: '2026-12', volumeCreated: 3100, volumeClosed: 3064, slaCompliancePct: 95.9, resolutionHrs: 3.0, satisfactionScore: 4.41, unitCostUsd: 14 },
];

export function createSeedState(): PlatformState {
  const defaultDatasetId = 'ds-contoso-ops';
  const baselineTimestamp = '2026-12-05T09:15:00.000Z';
  const activeRecords = SEED_RECORDS.filter((r) => r.datasetId === defaultDatasetId);
  const freightRecords = SEED_RECORDS.filter((r) => r.datasetId === 'ds-global-freight');

  const opsEval = evaluateDataset(activeRecords, BASELINE_POLICY);
  const freightEval = evaluateDataset(freightRecords, BASELINE_POLICY);

  const run1Id = 'RUN-2026-001';
  const run2Id = 'RUN-2026-002';

  const makeDecisions = (
    runId: string,
    records: OperationalRecord[],
    evaluations: typeof opsEval.evaluations,
    createdAt: string
  ): DecisionRecord[] =>
    records.map((rec, idx) => {
      const ev = evaluations[idx];
      const decId = `DEC-${runId.slice(-3)}-${rec.id.slice(-3)}`;
      return {
        id: decId,
        runId,
        datasetId: rec.datasetId,
        recordId: rec.id,
        recordTitle: rec.title,
        category: rec.category,
        priority: rec.priority,
        owner: rec.owner,
        region: rec.region,
        period: rec.period,
        volumeCreated: rec.volumeCreated,
        volumeClosed: rec.volumeClosed,
        backlogCount: ev.backlogCount,
        backlogRatioPct: ev.backlogRatioPct,
        slaCompliancePct: rec.slaCompliancePct,
        resolutionHrs: rec.resolutionHrs,
        satisfactionScore: rec.satisfactionScore,
        unitCostUsd: rec.unitCostUsd,
        policySnapshot: { ...BASELINE_POLICY, weights: { ...BASELINE_POLICY.weights } },
        computedStatus: ev.status,
        effectiveStatus: ev.status,
        riskScore: ev.riskScore,
        confidence: ev.confidence,
        confidenceDrivers: ev.confidenceDrivers,
        primaryDriver: ev.primaryDriver,
        recommendedAction: ev.recommendedAction,
        breaches: ev.breaches,
        components: ev.components,
        workflowState: 'open',
        createdAt,
        updatedAt: createdAt,
        history: [
          {
            id: `TR-${decId}-0`,
            timestamp: createdAt,
            actor: 'Scoring Engine',
            actionType: 'created',
            fromState: null,
            toState: 'open',
            fromStatus: ev.status,
            toStatus: ev.status,
            reason: `Evaluated under ${BASELINE_POLICY.name} (Risk score: ${ev.riskScore}/100).`,
          },
        ],
      };
    });

  const opsDecisions = makeDecisions(run1Id, activeRecords, opsEval.evaluations, baselineTimestamp);
  const freightDecisions = makeDecisions(run2Id, freightRecords, freightEval.evaluations, '2026-12-06T11:30:00.000Z');

  // Apply 3 realistic prior governance transitions so Audit Trail & queue states are immediately rich
  const auditLog: AuditEntry[] = [
    {
      id: 'AUD-001',
      timestamp: '2026-12-01T08:30:00.000Z',
      actor: 'Elara Vance',
      entityType: 'dataset',
      entityId: 'ds-contoso-ops',
      action: 'DATASET_LOADED',
      summary: 'Loaded Contoso Service Operations (20 queue periods)',
      details: 'Verified schema across 13 required operational fields with 0 null records.',
    },
    {
      id: 'AUD-002',
      timestamp: '2026-12-01T09:00:00.000Z',
      actor: 'Elara Vance',
      entityType: 'policy',
      entityId: BASELINE_POLICY.id,
      action: 'POLICY_BASELINE_SET',
      summary: `Established ${BASELINE_POLICY.name}`,
      details: `SLA >= ${BASELINE_POLICY.slaTargetPct}%, Resolution <= ${BASELINE_POLICY.maxResolutionHrs}h, CSAT >= ${BASELINE_POLICY.minSatisfactionScore}, Backlog <= ${BASELINE_POLICY.backlogCriticalPct}%.`,
    },
    {
      id: 'AUD-003',
      timestamp: baselineTimestamp,
      actor: 'Elara Vance',
      entityType: 'run',
      entityId: run1Id,
      action: 'SIMULATION_COMMITTED',
      summary: `Committed ${run1Id} on Contoso Service Operations`,
      details: `${opsEval.summary.passingCount} passing · ${opsEval.summary.warningCount} warning · ${opsEval.summary.criticalCount} critical · Avg risk ${opsEval.summary.avgRiskScore}.`,
    },
    {
      id: 'AUD-004',
      timestamp: '2026-12-06T11:30:00.000Z',
      actor: 'Elara Vance',
      entityType: 'run',
      entityId: run2Id,
      action: 'SIMULATION_COMMITTED',
      summary: `Committed ${run2Id} on Global Freight & Fulfillment`,
      details: `${freightEval.summary.passingCount} passing · ${freightEval.summary.warningCount} warning · ${freightEval.summary.criticalCount} critical · Avg risk ${freightEval.summary.avgRiskScore}.`,
    },
  ];

  // Mark REC-103 as escalated
  const rec103 = opsDecisions.find((d) => d.recordId === 'REC-103');
  if (rec103) {
    rec103.workflowState = 'escalated';
    rec103.updatedAt = '2026-12-07T14:20:00.000Z';
    rec103.history.push({
      id: `TR-${rec103.id}-1`,
      timestamp: '2026-12-07T14:20:00.000Z',
      actor: 'Elara Vance',
      actionType: 'escalated',
      fromState: 'open',
      toState: 'escalated',
      fromStatus: rec103.effectiveStatus,
      toStatus: rec103.effectiveStatus,
      reason: 'ERP billing batch breach persisted 2 consecutive cycles; escalated to VP Engineering.',
    });
    auditLog.push({
      id: 'AUD-005',
      timestamp: '2026-12-07T14:20:00.000Z',
      actor: 'Elara Vance',
      entityType: 'decision',
      entityId: rec103.id,
      action: 'DECISION_ESCALATED',
      summary: `Escalated ${rec103.recordTitle}`,
      details: 'ERP billing batch breach persisted 2 consecutive cycles; escalated to VP Engineering.',
      previousValue: 'open',
      nextValue: 'escalated',
    });
  }

  // Mark REC-104 as approved
  const rec104 = opsDecisions.find((d) => d.recordId === 'REC-104');
  if (rec104) {
    rec104.workflowState = 'approved';
    rec104.updatedAt = '2026-12-08T10:05:00.000Z';
    rec104.history.push({
      id: `TR-${rec104.id}-1`,
      timestamp: '2026-12-08T10:05:00.000Z',
      actor: 'Elara Vance',
      actionType: 'approved',
      fromState: 'open',
      toState: 'approved',
      fromStatus: rec104.effectiveStatus,
      toStatus: rec104.effectiveStatus,
      reason: 'All four metrics exceed target band; approved for standard quarterly close.',
    });
    auditLog.push({
      id: 'AUD-006',
      timestamp: '2026-12-08T10:05:00.000Z',
      actor: 'Elara Vance',
      entityType: 'decision',
      entityId: rec104.id,
      action: 'DECISION_APPROVED',
      summary: `Approved ${rec104.recordTitle}`,
      details: 'All four metrics exceed target band; approved for standard quarterly close.',
      previousValue: 'open',
      nextValue: 'approved',
    });
  }

  // Mark REC-102 as resolved after mitigation
  const rec102 = opsDecisions.find((d) => d.recordId === 'REC-102');
  if (rec102) {
    const prevStatus = rec102.effectiveStatus;
    rec102.workflowState = 'resolved';
    rec102.effectiveStatus = 'passing';
    rec102.overrideReason = 'SSO fallback identity provider deployed and verified; post-incident SLA recovered above 97%.';
    rec102.updatedAt = '2026-12-10T16:45:00.000Z';
    rec102.history.push({
      id: `TR-${rec102.id}-1`,
      timestamp: '2026-12-10T16:45:00.000Z',
      actor: 'Elara Vance',
      actionType: 'resolved',
      fromState: 'open',
      toState: 'resolved',
      fromStatus: prevStatus,
      toStatus: 'passing',
      reason: rec102.overrideReason,
    });
    auditLog.push({
      id: 'AUD-007',
      timestamp: '2026-12-10T16:45:00.000Z',
      actor: 'Elara Vance',
      entityType: 'decision',
      entityId: rec102.id,
      action: 'DECISION_RESOLVED',
      summary: `Resolved ${rec102.recordTitle}`,
      details: rec102.overrideReason,
      previousValue: `open (${prevStatus})`,
      nextValue: 'resolved (passing)',
    });
  }

  const runs: SimulationRun[] = [
    {
      id: run1Id,
      name: 'FY26 H2 Baseline Run',
      datasetId: defaultDatasetId,
      policySnapshot: { ...BASELINE_POLICY, weights: { ...BASELINE_POLICY.weights } },
      createdAt: baselineTimestamp,
      createdBy: 'Elara Vance',
      note: 'Baseline policy evaluation across 20 IT operations records (Jul–Dec 2026).',
      summary: opsEval.summary,
      decisionIds: opsDecisions.map((d) => d.id),
    },
    {
      id: run2Id,
      name: 'Global Freight Baseline',
      datasetId: 'ds-global-freight',
      policySnapshot: { ...BASELINE_POLICY, weights: { ...BASELINE_POLICY.weights } },
      createdAt: '2026-12-06T11:30:00.000Z',
      createdBy: 'Elara Vance',
      note: 'Initial cross-lane carrier evaluation under shared SLA policy.',
      summary: freightEval.summary,
      decisionIds: freightDecisions.map((d) => d.id),
    },
  ];

  // Newest audit entries first
  auditLog.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  return {
    version: 1,
    operatorName: 'Elara Vance',
    datasets: SEED_DATASETS,
    activeDatasetId: defaultDatasetId,
    records: SEED_RECORDS,
    policy: { ...BASELINE_POLICY, weights: { ...BASELINE_POLICY.weights } },
    runs,
    decisions: [...opsDecisions, ...freightDecisions],
    auditLog,
    lastUpdatedAt: '2026-12-10T16:45:00.000Z',
  };
}
