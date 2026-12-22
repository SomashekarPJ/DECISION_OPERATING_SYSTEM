export type ColumnType = 'integer' | 'float' | 'string' | 'boolean' | 'datetime' | 'categorical' | 'id';

export interface ColumnProfile {
  name: string;
  inferredType: ColumnType;
  totalCount: number;
  nullCount: number;
  nullPercentage: number;
  distinctCount: number;
  sampleValues: any[];
  min?: number | string;
  max?: number | string;
  mean?: number;
  median?: number;
  stdDev?: number;
  isNumeric: boolean;
  isDate: boolean;
  isCategorical: boolean;
  isIdCandidate: boolean;
}

export interface SystemDiagnosticEntry {
  id: string;
  category:
    | 'DATA_PARSING_ERROR'
    | 'DIVIDE_BY_ZERO_SAFEGUARD'
    | 'MEMORY_THROTTLE_WARNING'
    | 'SCHEMA_TYPE_MISMATCH'
    | 'STREAM_CLOSURE_AUDIT'
    | 'PROMPT_INJECTION_ALERT'
    | 'SECURITY_AUDIT_LOG'
    | 'MAGIC_BYTE_MISMATCH';
  severity: 'critical' | 'warning' | 'info';
  module: string;
  message: string;
  details?: Record<string, any>;
  timestamp: string;
}

export interface DataQualityReport {
  overallScore: number; // 0 - 100
  totalRows: number;
  totalColumns: number;
  missingCellsCount: number;
  missingCellsPercentage: number;
  duplicateRowsCount: number;
  duplicateRowsPercentage: number;
  memoryUsageKb: number;
  warnings: string[];
  systemDiagnostics?: SystemDiagnosticEntry[];
}

export interface DatasetVersion {
  id: string;
  datasetId: string;
  versionNumber: number;
  createdAt: string;
  rowCount: number;
  columnCount: number;
  columns: ColumnProfile[];
  qualityReport: DataQualityReport;
  data: Record<string, any>[];
  sourceType: 'csv' | 'xlsx' | 'synthetic';
}

export interface Dataset {
  id: string;
  name: string;
  description: string;
  currentVersionId: string;
  versions: DatasetVersion[];
  createdAt: string;
  updatedAt: string;
  category: 'sales' | 'saas' | 'marketing' | 'supply_chain' | 'custom';
  profile?: {
    rowCount?: number;
    columnCount?: number;
    summaryMetrics?: Record<string, any>;
    [key: string]: any;
  };
  data?: Record<string, any>[];
  columns?: ColumnProfile[] | string[] | any[];
  // Ephemeral Data Retention & 30-min Auto-Expiry (TTL)
  expiresAt?: string; // ISO timestamp when dataset is automatically purged
  ttlMinutes?: number; // Configured TTL duration in minutes (e.g. 30, 15, 60, 1440, null)
  autoDeleteEnabled?: boolean;
}

export interface MetricDefinition {
  id: string;
  name: string;
  description: string;
  formula: string;
  sourceColumns: string[];
  aggregation: 'sum' | 'avg' | 'count' | 'min' | 'max' | 'calculated';
  unit: '$' | '%' | 'count' | 'x' | 'score' | 'days';
  direction: 'maximize' | 'minimize';
  format: string;
}

export interface CandidateInsight {
  id: string;
  title: string;
  category: 'divergence' | 'anomaly' | 'underperformer' | 'top_performer' | 'risk' | 'opportunity';
  severity: 'critical' | 'warning' | 'info' | 'positive';
  summary: string;
  metricImpact: string;
  evidenceId: string;
  recommendedDecisionObjective?: string;
  suggestedAlternatives?: string[];
  suggestedCriteria?: { name: string; weight: number; direction: 'maximize' | 'minimize'; field?: string }[];
  detectedAt: string;
}

export interface EvidencePackage {
  id: string;
  insightId?: string;
  decisionId?: string;
  claim: string;
  sourceDatasetName: string;
  datasetVersionNumber: number;
  relevantMetrics: string[];
  formula?: string;
  calculatedValues: Record<string, { baseline?: any; current: any; delta?: any; deltaPct?: string }>;
  sampleRecords: Record<string, any>[];
  aggregationMethod: string;
  timestamp: string;
  traceHash: string;
}

export interface Criterion {
  id: string;
  name: string;
  field: string;
  weight: number; // 0 to 1, all weights sum to 1.0
  direction: 'maximize' | 'minimize';
  unit: string;
  description?: string;
}

export interface HardConstraint {
  id: string;
  field: string;
  operator: '<' | '<=' | '=' | '>=' | '>';
  value: number;
  label: string;
}

export interface AlternativeData {
  id: string;
  name: string;
  values: Record<string, number>; // criterion field -> raw value
  attributes?: Record<string, any>;
}

export interface DecisionModel {
  id: string;
  objective: string;
  datasetVersionId?: string;
  alternatives: AlternativeData[];
  criteria: Criterion[];
  constraints: HardConstraint[];
  assumptions: string[];
  missingInfo: string[];
  status: 'draft' | 'reviewed' | 'evaluated' | 'approved' | 'overridden' | 'rejected';
  createdAt: string;
  updatedAt: string;
  originInsightId?: string;
  sourceInsightId?: string;
}

export interface ConstraintCheck {
  constraintId: string;
  field: string;
  operator: string;
  threshold: number;
  actualValue: number;
  passed: boolean;
}

export interface AlternativeEvaluation {
  alternativeId: string;
  alternativeName: string;
  rawValues: Record<string, number>;
  normalizedValues: Record<string, number>;
  weightedContributions: Record<string, number>;
  compositeScore: number;
  rank: number;
  constraintsPassed: boolean;
  constraintDetails: ConstraintCheck[];
}

export interface MCDAResult {
  decisionId: string;
  evaluatedAt: string;
  winner: string;
  winnerScore: number;
  ranking: AlternativeEvaluation[];
  normalizedMatrix: Record<string, Record<string, number>>;
  weightedMatrix: Record<string, Record<string, number>>;
  normalizationMethod: 'min_max';
  allAlternativesValid: boolean;
  disqualifiedCount: number;
  deterministicHash: string;
}

export interface ScenarioDefinition {
  id: string;
  name: string;
  description: string;
  weightOverrides: Record<string, number>; // criterionId -> modified weight
  constraintOverrides: Record<string, number>; // constraintId -> modified value
  valueShifts: Record<string, Record<string, number>>; // alternativeId -> { field: shiftAmount }
}

export interface SensitivityThreshold {
  criterionId: string;
  criterionName: string;
  baselineWeight: number;
  switchingThresholdWeight: number | null; // Weight at which runner up overtakes winner
  runnerUpOvertaking: string | null;
  stabilityImpact: 'HIGH' | 'MEDIUM' | 'LOW';
}

export interface SensitivityReport {
  stability: 'HIGH' | 'MEDIUM' | 'LOW';
  stabilityScore: number; // 0 to 100
  dominantCriterion: string;
  thresholds: SensitivityThreshold[];
  summary: string;
}

export interface StressTestItem {
  id: string;
  question: string;
  result: 'PASS' | 'WARNING' | 'FAIL';
  detail: string;
  severity: 'low' | 'medium' | 'high';
}

export interface StrategyTournamentEntry {
  strategyName: string;
  description: string;
  winner: string;
  topScore: number;
  weightsSummary: string;
}

export interface Recommendation {
  id: string;
  decisionId: string;
  recommendedAlternative: string;
  compositeScore: number;
  runnerUp: string;
  runnerUpScore: number;
  marginOfVictory: number;
  keyStrengths: string[];
  tradeOffs: string[];
  stability: 'HIGH' | 'MEDIUM' | 'LOW';
  evidencePackageId: string;
  aiExplanation?: string;
  createdAt: string;
}

export interface DecisionContract {
  id: string;
  decisionId: string;
  objective: string;
  chosenAlternative: string;
  baselineMetricValue: string;
  targetMetricValue: string;
  expectedFinancialImpact: string;
  deadline: string;
  riskClassification: string;
  reversibility: string;
  owner: string;
  status: 'PENDING' | 'APPROVED' | 'OVERRIDDEN' | 'ACTIVE' | 'COMPLETED' | string;
  approvedBy?: string;
  approvedAt?: string;
  overrideReason?: string;
  hash: string;
}

export type AuditEventType =
  | 'DECISION_CREATED'
  | 'ALTERNATIVE_ADDED'
  | 'CRITERION_ADDED'
  | 'WEIGHT_CHANGED'
  | 'CONSTRAINT_ADDED'
  | 'MODEL_CONFIRMED'
  | 'DECISION_EVALUATED'
  | 'SCENARIO_CREATED'
  | 'SENSITIVITY_TESTED'
  | 'RECOMMENDATION_GENERATED'
  | 'APPROVED'
  | 'REJECTED'
  | 'OVERRIDDEN'
  | 'DATASET_INGESTED'
  | 'DATASET_DELETED'
  | 'EPHEMERAL_DATASET_PURGED';

export interface AuditEvent {
  id: string;
  decisionId: string;
  eventType: AuditEventType;
  description: string;
  actor: string;
  timestamp: string;
  payload: Record<string, any>;
  stateHash: string;
}

export interface BusinessHealthSummary {
  healthScore: number;
  activeDecisionsCount: number;
  pendingApprovalsCount: number;
  criticalRisksCount: number;
  growthOpportunitiesCount: number;
  totalValueCreatedEst: string;
  topDecision: {
    id: string;
    title: string;
    potentialImpact: string;
    stability: 'HIGH' | 'MEDIUM' | 'LOW';
    urgency: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  };
}
