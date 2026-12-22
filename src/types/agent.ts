export type AgentIntent =
  | 'explore_metric'
  | 'root_cause'
  | 'anomaly_check'
  | 'decision_recommendation'
  | 'future_forecast'
  | 'what_if_scenario';

export interface AgentSeriesPoint {
  label: string;
  x: number;
  value: number;
  count: number;
}

export interface AgentCohortStat {
  category: string;
  count: number;
  avg: number;
  sum: number;
  median: number;
  p95: number;
  criticalCount: number;
}

export interface AgentRuleSummary {
  id: string;
  columnName: string;
  operator: '>' | '>=' | '<' | '<=';
  warningThreshold: number;
  criticalThreshold: number;
  enabled: boolean;
  warningCount: number;
  criticalCount: number;
}

export interface AgentDatasetBrief {
  datasetId: string;
  datasetName: string;
  rowCount: number;
  filteredRows: number;
  dateRange?: { minIso: string; maxIso: string; spanDays: number; column: string };
  primaryMetric?: string;
  primaryCohort?: string;
  outcomeColumn?: string;
  columns: {
    name: string;
    type: string;
    role: string;
    nullRatePct: number;
    uniqueCount: number;
    min?: number;
    max?: number;
    mean?: number;
    median?: number;
    std?: number;
    p95?: number;
    skew?: number;
    outlierCount?: number;
  }[];
  correlations: { colA: string; colB: string; r: number }[];
  summary: {
    passCount: number;
    warningCount: number;
    criticalCount: number;
    flaggedCount: number;
    avgRisk: number;
    passRatePct: number;
  };
  rules: AgentRuleSummary[];
  cohortsByMetric: Record<string, AgentCohortStat[]>;
  timeSeriesByMetric: Record<string, { dateCol: string; bucketLabel: string; points: AgentSeriesPoint[] }>;
  topAnomalies: {
    rowIndex: number;
    entityId: string;
    riskScore: number;
    status: string;
    primaryDriver: string;
    values: Record<string, string | number>;
  }[];
}

export interface ForecastPoint {
  label: string;
  value: number;
  lower: number;
  upper: number;
  step: number;
}

export interface ForecastOutput {
  metric: string;
  dateCol: string;
  method: string;
  horizon: number;
  historyCount: number;
  slope: number;
  rSquared: number;
  rmse: number;
  mape: number | null;
  assumptions: string[];
  points: ForecastPoint[];
}

export interface DecisionOption {
  rank: number;
  action: string;
  expectedImpact: string;
  riskLevel: 'low' | 'medium' | 'high';
  triggeringMetric: string;
  triggeringThreshold: string;
  evidence: string;
  suggestedRule?: {
    ruleId: string;
    warningThreshold?: number;
    criticalThreshold?: number;
  };
}

export interface PipelineStepTrace {
  agent: 'Router / Planner' | 'Data Query Tool' | 'Forecasting Engine' | 'Decision Evaluator' | 'Verifier Guardrail';
  status: 'completed' | 'skipped' | 'refused';
  durationMs: number;
  summary: string;
  columnsQueried: string[];
  rowsAnalyzed: number;
  method: string;
}

export interface AgentChatResponse {
  ok: boolean;
  intent: AgentIntent;
  refused?: boolean;
  answer: string;
  usedLlm: boolean;
  modelName?: string;
  columnsUsed: string[];
  rowsAnalyzed: number;
  dateWindow?: string;
  forecast?: ForecastOutput;
  decisions: DecisionOption[];
  verifier: {
    passed: boolean;
    numbersChecked: number;
    unverifiedCount: number;
    notes: string;
  };
  pipeline: PipelineStepTrace[];
}

export interface AgentChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  response?: AgentChatResponse;
  error?: string;
}
