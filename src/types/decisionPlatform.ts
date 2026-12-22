export type RiskStatus = 'passing' | 'warning' | 'critical';

export type WorkflowState =
  | 'open'
  | 'approved'
  | 'overridden'
  | 'flagged'
  | 'escalated'
  | 'resolved';

export type AuditEntityType = 'dataset' | 'record' | 'policy' | 'run' | 'decision' | 'system';

export type DecisionActionType =
  | 'created'
  | 'approved'
  | 'overridden'
  | 'flagged'
  | 'escalated'
  | 'resolved'
  | 'reopened';

export interface ScoringWeights {
  sla: number;
  resolution: number;
  satisfaction: number;
  backlog: number;
}

export interface PolicyConfig {
  id: string;
  name: string;
  slaTargetPct: number;          // e.g. 95.0 (below -> breach/risk)
  slaWarningPct: number;         // e.g. 97.0 (below -> warning)
  maxResolutionHrs: number;      // e.g. 6.0 (above -> critical breach)
  resolutionWarningHrs: number;  // e.g. 3.5 (above -> warning)
  minSatisfactionScore: number;  // e.g. 4.0 (below -> critical breach)
  satisfactionWarningScore: number; // e.g. 4.3 (below -> warning)
  backlogCriticalPct: number;    // e.g. 4.0% unclosed ratio (above -> critical breach)
  backlogWarningPct: number;     // e.g. 1.5% unclosed ratio (above -> warning)
  riskThresholdCritical: number; // e.g. 60 composite score
  riskThresholdWarning: number;  // e.g. 30 composite score
  weights: ScoringWeights;
  updatedAt: string;
  updatedBy: string;
}

export interface DatasetEntity {
  id: string;
  name: string;
  domain: 'service_ops' | 'supply_chain' | 'custom';
  description: string;
  sourceType: 'seeded' | 'uploaded';
  importedAt: string;
  columnNames: string[];
}

export interface OperationalRecord {
  id: string;
  datasetId: string;
  title: string;
  category: string;
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  workType: string;
  owner: string;
  region: string;
  period: string; // YYYY-MM for exact chronological sorting
  volumeCreated: number;
  volumeClosed: number;
  slaCompliancePct: number;
  resolutionHrs: number;
  satisfactionScore: number;
  unitCostUsd: number;
}

export interface RuleBreach {
  ruleId: 'sla_compliance' | 'resolution_time' | 'satisfaction' | 'backlog_ratio';
  metricLabel: string;
  operator: '>=' | '<=';
  actualValue: number;
  warningThreshold: number;
  criticalThreshold: number;
  unit: '%' | 'hrs' | 'pts';
  severity: RiskStatus;
  gap: number;              // Signed shortfall relative to critical threshold (0 if passing)
  subScore: number;         // 0-100 risk score for this dimension
  normalizedWeight: number; // 0-1 weight used in composite score
  contributionPts: number;  // Weighted contribution to total riskScore
  explanation: string;
}

export interface RiskComponents {
  slaRisk: number;
  resolutionRisk: number;
  satisfactionRisk: number;
  backlogRisk: number;
}

export interface FindingEvaluation {
  recordId: string;
  datasetId: string;
  riskScore: number; // 0-100 composite deterministic score
  status: RiskStatus;
  confidence: number; // 0-1 deterministic confidence from volume + signal agreement
  confidenceDrivers: string[];
  primaryDriver: string;
  recommendedAction: string;
  backlogCount: number;
  backlogRatioPct: number;
  breaches: RuleBreach[];
  components: RiskComponents;
}

export interface RunSummary {
  totalRecords: number;
  passingCount: number;
  warningCount: number;
  criticalCount: number;
  breachCount: number;
  avgRiskScore: number;
  complianceRatePct: number;
  totalVolumeCreated: number;
  totalVolumeClosed: number;
  totalBacklog: number;
  estimatedExposureUsd: number;
}

export interface SimulationRun {
  id: string;
  name: string;
  datasetId: string;
  policySnapshot: PolicyConfig;
  createdAt: string;
  createdBy: string;
  note: string;
  summary: RunSummary;
  decisionIds: string[];
}

export interface DecisionTransition {
  id: string;
  timestamp: string;
  actor: string;
  actionType: DecisionActionType;
  fromState: WorkflowState | null;
  toState: WorkflowState;
  fromStatus: RiskStatus;
  toStatus: RiskStatus;
  reason: string;
}

export interface DecisionRecord {
  id: string;
  runId: string;
  datasetId: string;
  recordId: string;
  recordTitle: string;
  category: string;
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  owner: string;
  region: string;
  period: string;
  volumeCreated: number;
  volumeClosed: number;
  backlogCount: number;
  backlogRatioPct: number;
  slaCompliancePct: number;
  resolutionHrs: number;
  satisfactionScore: number;
  unitCostUsd: number;
  policySnapshot: PolicyConfig;
  computedStatus: RiskStatus;
  effectiveStatus: RiskStatus;
  riskScore: number;
  confidence: number;
  confidenceDrivers: string[];
  primaryDriver: string;
  recommendedAction: string;
  breaches: RuleBreach[];
  components: RiskComponents;
  workflowState: WorkflowState;
  overrideReason?: string;
  updatedAt: string;
  createdAt: string;
  history: DecisionTransition[];
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  entityType: AuditEntityType;
  entityId: string;
  action: string;
  summary: string;
  details: string;
  previousValue?: string;
  nextValue?: string;
}

export interface PlatformState {
  version: number;
  operatorName: string;
  datasets: DatasetEntity[];
  activeDatasetId: string;
  records: OperationalRecord[];
  policy: PolicyConfig;
  runs: SimulationRun[];
  decisions: DecisionRecord[];
  auditLog: AuditEntry[];
  lastUpdatedAt: string;
}

export interface ScenarioFlip {
  recordId: string;
  title: string;
  category: string;
  owner: string;
  period: string;
  baselineStatus: RiskStatus;
  candidateStatus: RiskStatus;
  baselineRisk: number;
  candidateRisk: number;
  deltaRisk: number;
  primaryDriver: string;
}

export interface ScenarioComparison {
  baseline: RunSummary;
  candidate: RunSummary;
  deltas: {
    criticalCount: number;
    warningCount: number;
    passingCount: number;
    avgRiskScore: number;
    complianceRatePct: number;
    breachCount: number;
  };
  flips: ScenarioFlip[];
  candidateEvaluations: FindingEvaluation[];
}

export interface SharedFilters {
  datasetId: string;
  search: string;
  status: RiskStatus | 'all';
  workflowState: WorkflowState | 'all';
  category: string;
  owner: string;
  period: string;
  runId: string;
}
