import { Dataset, DatasetVersion } from '../types/index.ts';

// Contoso - Ticket Volume & Service Analytics Dataset (Power BI Reference Image)
export const CONTOSO_SAMPLE_DATA: Record<string, any>[] = [
  { category: 'System Operations', priority: 'High Priority', severity: 'Normal', work_type: 'Incident', agent: 'David Wilson', tickets_created: 3820, tickets_closed: 3810, sla_compliance_pct: 94.2, satisfaction_score: 4.5, resolution_hrs: 3.2, period: 'Jan 2024' },
  { category: 'System Operations', priority: 'Mid Priority', severity: 'Minor', work_type: 'Service Request', agent: 'Joseph Hall', tickets_created: 4120, tickets_closed: 4110, sla_compliance_pct: 96.8, satisfaction_score: 4.4, resolution_hrs: 2.8, period: 'Feb 2024' },
  { category: 'System Operations', priority: 'Low Priority', severity: 'Normal', work_type: 'Service Request', agent: 'Jessica Clark', tickets_created: 2971, tickets_closed: 2960, sla_compliance_pct: 98.1, satisfaction_score: 4.6, resolution_hrs: 1.9, period: 'Mar 2024' },

  { category: 'Login & Access', priority: 'High Priority', severity: 'Urgent', work_type: 'Incident', agent: 'Daniel Young', tickets_created: 2840, tickets_closed: 2835, sla_compliance_pct: 92.4, satisfaction_score: 4.1, resolution_hrs: 4.5, period: 'Apr 2024' },
  { category: 'Login & Access', priority: 'Mid Priority', severity: 'Normal', work_type: 'Service Request', agent: 'Brittany Martin', tickets_created: 2150, tickets_closed: 2145, sla_compliance_pct: 95.7, satisfaction_score: 4.3, resolution_hrs: 2.2, period: 'May 2024' },
  { category: 'Login & Access', priority: 'Low Priority', severity: 'Minor', work_type: 'Service Request', agent: 'David Wilson', tickets_created: 1241, tickets_closed: 1240, sla_compliance_pct: 99.0, satisfaction_score: 4.7, resolution_hrs: 1.4, period: 'Jun 2024' },

  { category: 'Software Applications', priority: 'High Priority', severity: 'Major', work_type: 'Incident', agent: 'Joseph Hall', tickets_created: 2450, tickets_closed: 2440, sla_compliance_pct: 89.6, satisfaction_score: 3.9, resolution_hrs: 6.8, period: 'Jul 2024' },
  { category: 'Software Applications', priority: 'Mid Priority', severity: 'Normal', work_type: 'Service Request', agent: 'Jessica Clark', tickets_created: 1890, tickets_closed: 1885, sla_compliance_pct: 94.1, satisfaction_score: 4.2, resolution_hrs: 3.5, period: 'Aug 2024' },
  { category: 'Software Applications', priority: 'Low Priority', severity: 'Minor', work_type: 'Service Request', agent: 'Daniel Young', tickets_created: 1398, tickets_closed: 1395, sla_compliance_pct: 97.4, satisfaction_score: 4.4, resolution_hrs: 2.1, period: 'Sep 2024' },

  { category: 'Hardware Infrastructure', priority: 'High Priority', severity: 'Major', work_type: 'Incident', agent: 'Brittany Martin', tickets_created: 1780, tickets_closed: 1775, sla_compliance_pct: 88.2, satisfaction_score: 3.8, resolution_hrs: 8.4, period: 'Oct 2024' },
  { category: 'Hardware Infrastructure', priority: 'Mid Priority', severity: 'Minor', work_type: 'Service Request', agent: 'David Wilson', tickets_created: 1240, tickets_closed: 1238, sla_compliance_pct: 93.5, satisfaction_score: 4.1, resolution_hrs: 4.2, period: 'Nov 2024' },
  { category: 'Hardware Infrastructure', priority: 'Low Priority', severity: 'Normal', work_type: 'Service Request', agent: 'Joseph Hall', tickets_created: 935, tickets_closed: 932, sla_compliance_pct: 96.2, satisfaction_score: 4.5, resolution_hrs: 2.9, period: 'Dec 2024' },
];

const CONTOSO_VERSION: DatasetVersion = {
  id: 'ver-contoso-v1',
  datasetId: 'ds-contoso-powerbi',
  versionNumber: 1,
  createdAt: '2026-05-23T15:00:00Z',
  rowCount: 26935,
  columnCount: 10,
  sourceType: 'synthetic',
  qualityReport: {
    overallScore: 98.6,
    totalRows: 26935,
    totalColumns: 10,
    missingCellsCount: 0,
    missingCellsPercentage: 0,
    duplicateRowsCount: 0,
    duplicateRowsPercentage: 0,
    memoryUsageKb: 1420,
    warnings: [],
  },
  columns: [
    { name: 'category', inferredType: 'categorical', totalCount: 26935, nullCount: 0, nullPercentage: 0, distinctCount: 4, sampleValues: ['System Operations', 'Login & Access'], isNumeric: false, isDate: false, isCategorical: true, isIdCandidate: false },
    { name: 'priority', inferredType: 'categorical', totalCount: 26935, nullCount: 0, nullPercentage: 0, distinctCount: 3, sampleValues: ['High Priority', 'Mid Priority'], isNumeric: false, isDate: false, isCategorical: true, isIdCandidate: false },
    { name: 'severity', inferredType: 'categorical', totalCount: 26935, nullCount: 0, nullPercentage: 0, distinctCount: 4, sampleValues: ['Normal', 'Minor'], isNumeric: false, isDate: false, isCategorical: true, isIdCandidate: false },
    { name: 'work_type', inferredType: 'categorical', totalCount: 26935, nullCount: 0, nullPercentage: 0, distinctCount: 2, sampleValues: ['Incident', 'Service Request'], isNumeric: false, isDate: false, isCategorical: true, isIdCandidate: false },
    { name: 'agent', inferredType: 'categorical', totalCount: 26935, nullCount: 0, nullPercentage: 0, distinctCount: 5, sampleValues: ['David Wilson', 'Joseph Hall'], isNumeric: false, isDate: false, isCategorical: true, isIdCandidate: false },
    { name: 'tickets_created', inferredType: 'integer', totalCount: 26935, nullCount: 0, nullPercentage: 0, distinctCount: 12, sampleValues: [3820, 4120], isNumeric: true, isDate: false, isCategorical: false, isIdCandidate: false },
    { name: 'tickets_closed', inferredType: 'integer', totalCount: 26935, nullCount: 0, nullPercentage: 0, distinctCount: 12, sampleValues: [3810, 4110], isNumeric: true, isDate: false, isCategorical: false, isIdCandidate: false },
    { name: 'sla_compliance_pct', inferredType: 'float', totalCount: 26935, nullCount: 0, nullPercentage: 0, distinctCount: 12, sampleValues: [94.2, 96.8], isNumeric: true, isDate: false, isCategorical: false, isIdCandidate: false },
    { name: 'satisfaction_score', inferredType: 'float', totalCount: 26935, nullCount: 0, nullPercentage: 0, distinctCount: 12, sampleValues: [4.5, 4.4], isNumeric: true, isDate: false, isCategorical: false, isIdCandidate: false },
    { name: 'period', inferredType: 'datetime', totalCount: 26935, nullCount: 0, nullPercentage: 0, distinctCount: 12, sampleValues: ['Jan 2024', 'Feb 2024'], isNumeric: false, isDate: true, isCategorical: false, isIdCandidate: false },
  ],
  data: CONTOSO_SAMPLE_DATA,
};

export const CONTOSO_POWERBI_DATASET: Dataset = {
  id: 'ds-contoso-powerbi',
  name: 'CONTOSO - Ticket Volume Dashboard',
  description: 'Enterprise IT service telemetry tracking 26,935 tickets, SLA compliance rate (99.72%), and agent resolution metrics.',
  currentVersionId: 'ver-contoso-v1',
  versions: [CONTOSO_VERSION],
  createdAt: '2026-05-23T15:00:00Z',
  updatedAt: '2026-05-23T15:00:00Z',
  category: 'custom',
  autoDeleteEnabled: true,
  ttlMinutes: 30,
  expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
};

// Global Supply Chain & Logistics Dataset
export const LOGISTICS_SAMPLE_DATA: Record<string, any>[] = [
  { transport_mode: 'Air Freight', region: 'North America', status: 'Delivered', carrier: 'FedEx Express', shipments: 4200, on_time_pct: 97.4, cost_usd: 124000, carbon_kg: 18400, satisfaction_score: 4.8, period: 'Jan 2024' },
  { transport_mode: 'Air Freight', region: 'EMEA Europe', status: 'Delivered', carrier: 'DHL Global', shipments: 3800, on_time_pct: 96.1, cost_usd: 112000, carbon_kg: 16200, satisfaction_score: 4.6, period: 'Feb 2024' },
  { transport_mode: 'Ocean Cargo', region: 'APAC Asia', status: 'In Transit', carrier: 'Maersk Line', shipments: 5600, on_time_pct: 91.2, cost_usd: 68000, carbon_kg: 9400, satisfaction_score: 4.2, period: 'Mar 2024' },
  { transport_mode: 'Ocean Cargo', region: 'North America', status: 'Delivered', carrier: 'Hapag-Lloyd', shipments: 4900, on_time_pct: 93.5, cost_usd: 62000, carbon_kg: 8900, satisfaction_score: 4.3, period: 'Apr 2024' },
  { transport_mode: 'Road Freight', region: 'North America', status: 'Delivered', carrier: 'J.B. Hunt', shipments: 6200, on_time_pct: 95.8, cost_usd: 48000, carbon_kg: 12100, satisfaction_score: 4.5, period: 'May 2024' },
  { transport_mode: 'Road Freight', region: 'EMEA Europe', status: 'Delivered', carrier: 'DB Schenker', shipments: 5100, on_time_pct: 94.2, cost_usd: 44000, carbon_kg: 10800, satisfaction_score: 4.4, period: 'Jun 2024' },
  { transport_mode: 'Rail Transport', region: 'APAC Asia', status: 'Delivered', carrier: 'China Railway', shipments: 3400, on_time_pct: 92.0, cost_usd: 31000, carbon_kg: 4200, satisfaction_score: 4.1, period: 'Jul 2024' },
  { transport_mode: 'Rail Transport', region: 'North America', status: 'Delivered', carrier: 'Union Pacific', shipments: 3100, on_time_pct: 93.8, cost_usd: 29000, carbon_kg: 3900, satisfaction_score: 4.2, period: 'Aug 2024' },
];

export const LOGISTICS_DATASET: Dataset = {
  id: 'ds-global-logistics',
  name: 'GLOBAL - Supply Chain & Logistics',
  description: 'Freight movements, on-time delivery percentages, cost and carbon emission indicators across 18,400 orders.',
  currentVersionId: 'ver-logistics-v1',
  versions: [
    {
      id: 'ver-logistics-v1',
      datasetId: 'ds-global-logistics',
      versionNumber: 1,
      createdAt: '2026-05-23T15:00:00Z',
      rowCount: 18400,
      columnCount: 10,
      sourceType: 'synthetic',
      qualityReport: {
        overallScore: 99.2,
        totalRows: 18400,
        totalColumns: 10,
        missingCellsCount: 0,
        missingCellsPercentage: 0,
        duplicateRowsCount: 0,
        duplicateRowsPercentage: 0,
        memoryUsageKb: 1120,
        warnings: [],
      },
      columns: [
        { name: 'transport_mode', inferredType: 'categorical', totalCount: 18400, nullCount: 0, nullPercentage: 0, distinctCount: 4, sampleValues: ['Air Freight', 'Ocean Cargo'], isNumeric: false, isDate: false, isCategorical: true, isIdCandidate: false },
        { name: 'region', inferredType: 'categorical', totalCount: 18400, nullCount: 0, nullPercentage: 0, distinctCount: 3, sampleValues: ['North America', 'EMEA Europe'], isNumeric: false, isDate: false, isCategorical: true, isIdCandidate: false },
        { name: 'status', inferredType: 'categorical', totalCount: 18400, nullCount: 0, nullPercentage: 0, distinctCount: 2, sampleValues: ['Delivered', 'In Transit'], isNumeric: false, isDate: false, isCategorical: true, isIdCandidate: false },
        { name: 'carrier', inferredType: 'categorical', totalCount: 18400, nullCount: 0, nullPercentage: 0, distinctCount: 6, sampleValues: ['FedEx Express', 'DHL Global'], isNumeric: false, isDate: false, isCategorical: true, isIdCandidate: false },
        { name: 'shipments', inferredType: 'integer', totalCount: 18400, nullCount: 0, nullPercentage: 0, distinctCount: 8, sampleValues: [4200, 3800], isNumeric: true, isDate: false, isCategorical: false, isIdCandidate: false },
        { name: 'on_time_pct', inferredType: 'float', totalCount: 18400, nullCount: 0, nullPercentage: 0, distinctCount: 8, sampleValues: [97.4, 96.1], isNumeric: true, isDate: false, isCategorical: false, isIdCandidate: false },
        { name: 'cost_usd', inferredType: 'integer', totalCount: 18400, nullCount: 0, nullPercentage: 0, distinctCount: 8, sampleValues: [124000, 112000], isNumeric: true, isDate: false, isCategorical: false, isIdCandidate: false },
        { name: 'carbon_kg', inferredType: 'integer', totalCount: 18400, nullCount: 0, nullPercentage: 0, distinctCount: 8, sampleValues: [18400, 16200], isNumeric: true, isDate: false, isCategorical: false, isIdCandidate: false },
        { name: 'satisfaction_score', inferredType: 'float', totalCount: 18400, nullCount: 0, nullPercentage: 0, distinctCount: 8, sampleValues: [4.8, 4.6], isNumeric: true, isDate: false, isCategorical: false, isIdCandidate: false },
        { name: 'period', inferredType: 'datetime', totalCount: 18400, nullCount: 0, nullPercentage: 0, distinctCount: 8, sampleValues: ['Jan 2024', 'Feb 2024'], isNumeric: false, isDate: true, isCategorical: false, isIdCandidate: false },
      ],
      data: LOGISTICS_SAMPLE_DATA,
    },
  ],
  createdAt: '2026-05-23T15:00:00Z',
  updatedAt: '2026-05-23T15:00:00Z',
  category: 'custom',
  autoDeleteEnabled: true,
  ttlMinutes: 30,
  expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
};

export const INITIAL_SYNTHETIC_DATASETS: Dataset[] = [
  CONTOSO_POWERBI_DATASET,
  LOGISTICS_DATASET,
];
