export const SCHEMA_VERSION = '1.0.0';

export type MissionStatus = 'idle' | 'running' | 'retrying' | 'failed' | 'completed';
export type AgentStageName = 'data' | 'analysis' | 'risk' | 'recommendation';
export type ScoringMethod = 'topsis' | 'wsm';
export type SessionTtlMinutes = 15 | 30 | 60 | 120;

export interface CompactColumnProfile {
  name: string;
  detectedType: 'numeric' | 'categorical' | 'datetime' | 'boolean' | 'id' | 'text';
  effectiveRole: string;
  nullCount: number;
  nullRatePct: number;
  uniqueCount: number;
  min?: number;
  max?: number;
  mean?: number;
  median?: number;
  std?: number;
  p95?: number;
  skew?: number;
  iqr?: number;
  mad?: number;
  iqrOutlierCount: number;
  madOutlierCount: number;
  iqrOutlierIndices: number[];
  madOutlierIndices: number[];
  topValues?: { value: string; count: number; pct: number }[];
  dateSpanDays?: number;
  dateMinIso?: string;
  dateMaxIso?: string;
}

export interface CompactDatasetProfile {
  schemaVersion: string;
  datasetId: string;
  datasetName: string;
  fingerprint: string;
  rowCount: number;
  columnCount: number;
  duplicateRowCount: number;
  dataQualityScore: number; // 0..100
  completenessScore: number; // 0..100
  uniquenessScore: number; // 0..100
  anomalyRatePct: number; // 0..100
  totalAnomalyCandidates: number;
  columns: CompactColumnProfile[];
  correlations: { colA: string; colB: string; r: number }[];
  untrustedDataNotice: string;
  profiledAt: string;
}

// =========================================================================
// Strictly Typed Advisory Agent Stage JSON Outputs (NO Official Scores!)
// =========================================================================

export interface DataAgentOutput {
  stage: 'data';
  missionId: string;
  schemaVersion: string;
  timestamp: string;
  fitnessStatus: 'fit' | 'partial' | 'limited';
  entityIdCandidates: string[];
  cohortAlternativeCandidates: string[];
  timeColumns: string[];
  targetColumns: string[];
  numericFeatureColumns: string[];
  dataGaps: string[];
  summary: string;
}

export interface AnalysisAgentOutput {
  stage: 'analysis';
  missionId: string;
  schemaVersion: string;
  timestamp: string;
  keyDrivers: { column: string; observation: string; strength: 'high' | 'medium' | 'low' }[];
  notableCorrelations: { colA: string; colB: string; r: number; note: string }[];
  anomalyHighlights: { column: string; iqrCount: number; madCount: number; note: string }[];
  predictiveSuitability: {
    timeSeriesReady: boolean;
    regressionReady: boolean;
    classificationReady: boolean;
    recommendedTarget: string | null;
    rationale: string;
  };
  summary: string;
}

export interface RiskAgentOutput {
  stage: 'risk';
  missionId: string;
  schemaVersion: string;
  timestamp: string;
  overallRiskBand: 'low' | 'medium' | 'high';
  risks: {
    id: string;
    title: string;
    severity: 'low' | 'medium' | 'high';
    evidenceMetric: string;
    mitigation: string;
  }[];
  missingnessConcerns: string[];
  biasConcerns: string[];
  constraintFlags: string[];
  summary: string;
}

export interface RecommendationAgentOutput {
  stage: 'recommendation';
  missionId: string;
  schemaVersion: string;
  timestamp: string;
  proposedCohortColumn: string | null;
  proposedAlternatives: string[];
  proposedCriteria: {
    columnName: string;
    label: string;
    direction: 'benefit' | 'cost';
    suggestedWeightPct: number;
    suggestedThreshold: number | null;
    rationale: string;
  }[];
  advisoryNotice: string;
  summary: string;
}

export interface AgentStageState<T> {
  status: MissionStatus;
  attempts: number;
  durationMs: number;
  error: string | null;
  output: T | null;
  updatedAt: string | null;
}

export interface MissionState {
  missionId: string | null;
  datasetId: string | null;
  schemaVersion: string;
  calculationVersion: string;
  status: MissionStatus;
  usedLlm: boolean;
  modelName: string | null;
  startedAt: string | null;
  completedAt: string | null;
  failedStage: AgentStageName | null;
  error: string | null;
  stages: {
    data: AgentStageState<DataAgentOutput>;
    analysis: AgentStageState<AnalysisAgentOutput>;
    risk: AgentStageState<RiskAgentOutput>;
    recommendation: AgentStageState<RecommendationAgentOutput>;
  };
}

// =========================================================================
// Deterministic Multi-Criteria Scoring, Sensitivity & Monte Carlo
// =========================================================================

export interface CriterionConfig {
  id: string;
  columnName: string;
  label: string;
  direction: 'benefit' | 'cost';
  weight: number; // normalized to sum = 1.000000
  entropyWeight: number; // Shannon entropy baseline weight
  enabled: boolean;
  unit?: string;
  missingValuePolicy?: 'cohort_mean_imputation' | 'exclude_nan';
  readinessStatus?: 'ready' | 'rejected';
  readinessReason?: string;
}

export interface AlternativeScoreRow {
  alternative: string;
  rowCount: number;
  rawValues: Record<string, number>;
  normalizedValues: Record<string, number>;
  contributions: Record<string, number>;
  topsisScore: number; // 0..1
  wsmScore: number; // 0..1
  activeScore: number; // 0..1
  rank: number;
  rank1ProbabilityPct: number;
  rankProbabilitiesPct: number[];
  mcMean: number;
  mcMin: number;
  mcMax: number;
}

export interface SensitivitySweepItem {
  criterionId: string;
  columnName: string;
  deltaPct: number; // -50, -20, -10, +10, +20, +50
  adjustedWinner: string;
  winnerChanged: boolean;
  topScoreDelta: number;
}

export interface MonteCarloSummary {
  iterations: number;
  seed: number;
  winnerStabilityPct: number;
  durationMs: number;
}

export interface DeterministicScoreResult {
  calculationVersion: string;
  method: ScoringMethod;
  cohortColumn: string;
  criteria: CriterionConfig[];
  ranking: AlternativeScoreRow[];
  winner: AlternativeScoreRow | null;
  runnerUp: AlternativeScoreRow | null;
  marginVsRunnerUp: number;
  sensitivity: SensitivitySweepItem[];
  monteCarlo: MonteCarloSummary;
  computedAt: string;
}

// =========================================================================
// Deterministic Predictive Output, Accuracy & Decision Confidence
// =========================================================================

export type PredictionTask = 'time_series' | 'regression' | 'classification' | 'insufficient';

export interface PredictionAccuracyReport {
  task: PredictionTask;
  status: 'Valid' | 'Insufficient Data — N/A';
  targetColumn: string | null;
  method: string;
  predictedValue: number | string | null;
  ciLower: number | null;
  ciUpper: number | null;
  modelAccuracyPct: number | null; // 0..100
  rSquared: number | null;
  mae: number | null;
  rmse: number | null;
  mape: number | null;
  precision: number | null;
  recall: number | null;
  f1: number | null;
  trainCount: number;
  testCount: number;
  horizon: number | null;
  baselineError: number | null;
  beatsBaseline: boolean | null;
  validationBasis: string;
  forecastPoints?: { label: string; value: number; lower: number; upper: number }[];
  notes: string[];
}

export interface ConfidenceBreakdown {
  overallPct: number; // 0..100
  stabilityComponentPct: number;
  marginComponentPct: number;
  qualityComponentPct: number;
  outlierPenaltyPct: number;
  weights: { stability: number; margin: number; quality: number };
  formulaText: string;
  stateBadge: 'Recommendation' | 'Approved Decision';
}

// =========================================================================
// Grounded Decision Chat & Proposed Weight Refinements
// =========================================================================

export interface ProposedWeightChange {
  criterionId?: string;
  columnName: string;
  direction?: 'benefit' | 'cost';
  newWeight: number; // raw or normalized
}

export interface KeyStatChip {
  label: string;
  value: string;
}

export interface PlainReasoningSteps {
  checkedData: string;
  foundPatterns: string;
  spottedRisks: string;
  builtAdvice: string;
}

export interface DecisionChatResponse {
  ok: boolean;
  answer: string;
  responseMode?: 'simple' | 'brief';
  usedLlm: boolean;
  providerUsed?: 'gemini' | 'groq' | 'deterministic';
  modelName?: string;
  degradedMode?: boolean;
  degradedLabel?: string;
  cooldownRemainingSec?: number;
  bannerMessage?: string;
  verifierPassed: boolean;
  numbersChecked: number;
  verifierNotes: string;
  keyStats?: KeyStatChip[];
  plainReasoning?: PlainReasoningSteps;
  proposedChanges: ProposedWeightChange[];
  changeSummary?: string;
  nextBestDecision?: string;
  operationalPractices?: string[];
  caveats?: string[];
  contextStamp: {
    missionId: string | null;
    calculationVersion: string;
    datasetFingerprint: string;
  };
}

// =========================================================================
// Sealed Human Approval Decision Contract (Real SHA-256 Digest)
// =========================================================================

export interface CanonicalDecisionContractPayload {
  missionId: string;
  schemaVersion: string;
  calculationVersion: string;
  datasetId: string;
  datasetName: string;
  datasetFingerprint: string;
  method: ScoringMethod;
  criteria: { columnName: string; label: string; direction: 'benefit' | 'cost'; weight: number }[];
  fullRanking: { rank: number; alternative: string; score: number; rank1ProbabilityPct: number }[];
  selectedAlternative: string;
  selectedScore: number;
  predictedOutput: {
    targetColumn: string | null;
    value: number | string | null;
    ciLower: number | null;
    ciUpper: number | null;
    status: string;
  };
  confidenceScorePct: number;
  accuracyMetrics: {
    task: PredictionTask;
    modelAccuracyPct: number | null;
    rSquared: number | null;
    mae: number | null;
    rmse: number | null;
    mape: number | null;
    f1: number | null;
    validationBasis: string;
  };
  approverName: string;
  approverNote: string;
  timestamp: string;
}

export interface ApprovedDecisionContract {
  id: string;
  sha256: string;
  payload: CanonicalDecisionContractPayload;
}
