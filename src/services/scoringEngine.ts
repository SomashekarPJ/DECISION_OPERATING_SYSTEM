import {
  DecisionRecord,
  FindingEvaluation,
  OperationalRecord,
  PolicyConfig,
  RiskStatus,
  RuleBreach,
  RunSummary,
  ScenarioComparison,
  ScenarioFlip,
  ScoringWeights,
} from '../types/decisionPlatform.ts';

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function round(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function normalizeWeights(weights: ScoringWeights): ScoringWeights {
  const safeSla = Math.max(0, weights.sla);
  const safeRes = Math.max(0, weights.resolution);
  const safeSat = Math.max(0, weights.satisfaction);
  const safeBack = Math.max(0, weights.backlog);
  const sum = safeSla + safeRes + safeSat + safeBack;

  if (sum <= 0) {
    return { sla: 0.25, resolution: 0.25, satisfaction: 0.25, backlog: 0.25 };
  }

  return {
    sla: safeSla / sum,
    resolution: safeRes / sum,
    satisfaction: safeSat / sum,
    backlog: safeBack / sum,
  };
}

export function validatePolicy(policy: PolicyConfig): string[] {
  const errors: string[] = [];

  if (policy.slaTargetPct < 50 || policy.slaTargetPct > 100) {
    errors.push('SLA Critical Threshold must be between 50% and 100%.');
  }
  if (policy.slaWarningPct < policy.slaTargetPct || policy.slaWarningPct > 100) {
    errors.push('SLA Warning Threshold must be >= SLA Critical Threshold and <= 100%.');
  }
  if (policy.maxResolutionHrs <= 0 || policy.maxResolutionHrs > 120) {
    errors.push('Max Resolution Hours must be between 0.5 and 120 hrs.');
  }
  if (policy.resolutionWarningHrs <= 0 || policy.resolutionWarningHrs > policy.maxResolutionHrs) {
    errors.push('Resolution Warning Hours must be > 0 and <= Max Resolution Hours.');
  }
  if (policy.minSatisfactionScore < 1 || policy.minSatisfactionScore > 5) {
    errors.push('Min Satisfaction Score must be between 1.0 and 5.0.');
  }
  if (policy.satisfactionWarningScore < policy.minSatisfactionScore || policy.satisfactionWarningScore > 5) {
    errors.push('Satisfaction Warning Score must be >= Min Satisfaction Score and <= 5.0.');
  }
  if (policy.backlogCriticalPct <= 0 || policy.backlogCriticalPct > 50) {
    errors.push('Backlog Critical Ratio must be between 0.1% and 50%.');
  }
  if (policy.backlogWarningPct < 0 || policy.backlogWarningPct > policy.backlogCriticalPct) {
    errors.push('Backlog Warning Ratio must be >= 0% and <= Backlog Critical Ratio.');
  }
  if (policy.riskThresholdWarning <= 0 || policy.riskThresholdWarning >= policy.riskThresholdCritical) {
    errors.push('Warning Risk Cutoff must be > 0 and strictly lower than Critical Risk Cutoff.');
  }
  if (policy.riskThresholdCritical > 100) {
    errors.push('Critical Risk Cutoff cannot exceed 100.');
  }
  const weightSum =
    policy.weights.sla +
    policy.weights.resolution +
    policy.weights.satisfaction +
    policy.weights.backlog;
  if (weightSum <= 0) {
    errors.push('At least one scoring weight must be greater than 0.');
  }

  return errors;
}

/**
 * Deterministic scoring engine for a single operational record under a given policy.
 * Zero randomness: identical inputs always produce identical scores, breaches, and recommendations.
 */
export function evaluateRecord(
  record: OperationalRecord,
  policy: PolicyConfig
): FindingEvaluation {
  const w = normalizeWeights(policy.weights);
  const volumeCreated = Math.max(0, record.volumeCreated);
  const volumeClosed = clamp(record.volumeClosed, 0, volumeCreated);
  const backlogCount = Math.max(0, volumeCreated - volumeClosed);
  const backlogRatioPct = volumeCreated > 0 ? round((backlogCount / volumeCreated) * 100, 2) : 0;

  // 1. SLA Compliance Risk (0-100)
  let slaSeverity: RiskStatus = 'passing';
  let slaRisk = 0;
  let slaGap = 0;
  if (record.slaCompliancePct < policy.slaTargetPct) {
    slaSeverity = 'critical';
    slaGap = round(record.slaCompliancePct - policy.slaTargetPct, 2);
    const shortfall = policy.slaTargetPct - record.slaCompliancePct;
    slaRisk = clamp(65 + shortfall * 7.5, 65, 100);
  } else if (record.slaCompliancePct < policy.slaWarningPct) {
    slaSeverity = 'warning';
    const warnSpan = Math.max(0.1, policy.slaWarningPct - policy.slaTargetPct);
    const pos = (policy.slaWarningPct - record.slaCompliancePct) / warnSpan;
    slaRisk = clamp(25 + pos * 35, 25, 60);
  } else {
    const headroom = clamp(record.slaCompliancePct - policy.slaWarningPct, 0, 5);
    slaRisk = clamp(18 - headroom * 3.5, 0, 18);
  }

  // 2. Resolution / Cycle Time Risk (0-100)
  let resSeverity: RiskStatus = 'passing';
  let resolutionRisk = 0;
  let resGap = 0;
  if (record.resolutionHrs > policy.maxResolutionHrs) {
    resSeverity = 'critical';
    resGap = round(record.resolutionHrs - policy.maxResolutionHrs, 2);
    const overrunRatio = resGap / Math.max(0.5, policy.maxResolutionHrs);
    resolutionRisk = clamp(65 + overrunRatio * 55, 65, 100);
  } else if (record.resolutionHrs > policy.resolutionWarningHrs) {
    resSeverity = 'warning';
    const warnSpan = Math.max(0.1, policy.maxResolutionHrs - policy.resolutionWarningHrs);
    const pos = (record.resolutionHrs - policy.resolutionWarningHrs) / warnSpan;
    resolutionRisk = clamp(25 + pos * 35, 25, 60);
  } else {
    const ratio = record.resolutionHrs / Math.max(0.1, policy.resolutionWarningHrs);
    resolutionRisk = clamp(ratio * 20, 0, 20);
  }

  // 3. Satisfaction / CSAT Risk (0-100)
  let satSeverity: RiskStatus = 'passing';
  let satisfactionRisk = 0;
  let satGap = 0;
  if (record.satisfactionScore < policy.minSatisfactionScore) {
    satSeverity = 'critical';
    satGap = round(record.satisfactionScore - policy.minSatisfactionScore, 2);
    const shortfall = policy.minSatisfactionScore - record.satisfactionScore;
    satisfactionRisk = clamp(65 + shortfall * 45, 65, 100);
  } else if (record.satisfactionScore < policy.satisfactionWarningScore) {
    satSeverity = 'warning';
    const warnSpan = Math.max(0.1, policy.satisfactionWarningScore - policy.minSatisfactionScore);
    const pos = (policy.satisfactionWarningScore - record.satisfactionScore) / warnSpan;
    satisfactionRisk = clamp(25 + pos * 35, 25, 60);
  } else {
    const margin = clamp(record.satisfactionScore - policy.satisfactionWarningScore, 0, 1);
    satisfactionRisk = clamp(18 - margin * 18, 0, 18);
  }

  // 4. Backlog Ratio Risk (0-100)
  let backSeverity: RiskStatus = 'passing';
  let backlogRisk = 0;
  let backGap = 0;
  if (backlogRatioPct > policy.backlogCriticalPct) {
    backSeverity = 'critical';
    backGap = round(backlogRatioPct - policy.backlogCriticalPct, 2);
    const overrunRatio = backGap / Math.max(0.5, policy.backlogCriticalPct);
    backlogRisk = clamp(65 + overrunRatio * 45, 65, 100);
  } else if (backlogRatioPct > policy.backlogWarningPct) {
    backSeverity = 'warning';
    const warnSpan = Math.max(0.1, policy.backlogCriticalPct - policy.backlogWarningPct);
    const pos = (backlogRatioPct - policy.backlogWarningPct) / warnSpan;
    backlogRisk = clamp(25 + pos * 35, 25, 60);
  } else {
    const ratio = backlogRatioPct / Math.max(0.1, policy.backlogWarningPct);
    backlogRisk = clamp(ratio * 18, 0, 18);
  }

  const breaches: RuleBreach[] = [
    {
      ruleId: 'sla_compliance',
      metricLabel: 'SLA Compliance',
      operator: '>=',
      actualValue: round(record.slaCompliancePct, 2),
      warningThreshold: policy.slaWarningPct,
      criticalThreshold: policy.slaTargetPct,
      unit: '%',
      severity: slaSeverity,
      gap: slaGap,
      subScore: round(slaRisk, 1),
      normalizedWeight: round(w.sla, 3),
      contributionPts: round(slaRisk * w.sla, 1),
      explanation:
        slaSeverity === 'critical'
          ? `${record.slaCompliancePct.toFixed(1)}% is ${Math.abs(slaGap).toFixed(1)} pts below critical floor (${policy.slaTargetPct.toFixed(1)}%).`
          : slaSeverity === 'warning'
            ? `${record.slaCompliancePct.toFixed(1)}% is inside warning band (${policy.slaTargetPct.toFixed(1)}%–${policy.slaWarningPct.toFixed(1)}%).`
            : `${record.slaCompliancePct.toFixed(1)}% meets target (${policy.slaWarningPct.toFixed(1)}%+).`,
    },
    {
      ruleId: 'resolution_time',
      metricLabel: 'Resolution Time',
      operator: '<=',
      actualValue: round(record.resolutionHrs, 2),
      warningThreshold: policy.resolutionWarningHrs,
      criticalThreshold: policy.maxResolutionHrs,
      unit: 'hrs',
      severity: resSeverity,
      gap: resGap,
      subScore: round(resolutionRisk, 1),
      normalizedWeight: round(w.resolution, 3),
      contributionPts: round(resolutionRisk * w.resolution, 1),
      explanation:
        resSeverity === 'critical'
          ? `${record.resolutionHrs.toFixed(1)}h exceeds max cap (${policy.maxResolutionHrs.toFixed(1)}h) by +${resGap.toFixed(1)}h.`
          : resSeverity === 'warning'
            ? `${record.resolutionHrs.toFixed(1)}h exceeds warning cap (${policy.resolutionWarningHrs.toFixed(1)}h).`
            : `${record.resolutionHrs.toFixed(1)}h is within target (≤${policy.resolutionWarningHrs.toFixed(1)}h).`,
    },
    {
      ruleId: 'satisfaction',
      metricLabel: 'Satisfaction (CSAT)',
      operator: '>=',
      actualValue: round(record.satisfactionScore, 2),
      warningThreshold: policy.satisfactionWarningScore,
      criticalThreshold: policy.minSatisfactionScore,
      unit: 'pts',
      severity: satSeverity,
      gap: satGap,
      subScore: round(satisfactionRisk, 1),
      normalizedWeight: round(w.satisfaction, 3),
      contributionPts: round(satisfactionRisk * w.satisfaction, 1),
      explanation:
        satSeverity === 'critical'
          ? `${record.satisfactionScore.toFixed(2)} is ${Math.abs(satGap).toFixed(2)} below critical floor (${policy.minSatisfactionScore.toFixed(2)}).`
          : satSeverity === 'warning'
            ? `${record.satisfactionScore.toFixed(2)} is inside warning band (${policy.minSatisfactionScore.toFixed(2)}–${policy.satisfactionWarningScore.toFixed(2)}).`
            : `${record.satisfactionScore.toFixed(2)} meets target (${policy.satisfactionWarningScore.toFixed(2)}+).`,
    },
    {
      ruleId: 'backlog_ratio',
      metricLabel: 'Open Backlog Ratio',
      operator: '<=',
      actualValue: backlogRatioPct,
      warningThreshold: policy.backlogWarningPct,
      criticalThreshold: policy.backlogCriticalPct,
      unit: '%',
      severity: backSeverity,
      gap: backGap,
      subScore: round(backlogRisk, 1),
      normalizedWeight: round(w.backlog, 3),
      contributionPts: round(backlogRisk * w.backlog, 1),
      explanation:
        backSeverity === 'critical'
          ? `${backlogRatioPct.toFixed(2)}% (${backlogCount.toLocaleString()} open) exceeds critical cap (${policy.backlogCriticalPct.toFixed(1)}%).`
          : backSeverity === 'warning'
            ? `${backlogRatioPct.toFixed(2)}% (${backlogCount.toLocaleString()} open) exceeds warning cap (${policy.backlogWarningPct.toFixed(1)}%).`
            : `${backlogRatioPct.toFixed(2)}% (${backlogCount.toLocaleString()} open) within tolerance.`,
    },
  ];

  // Composite risk score (0-100)
  const riskScore = round(
    clamp(
      slaRisk * w.sla +
        resolutionRisk * w.resolution +
        satisfactionRisk * w.satisfaction +
        backlogRisk * w.backlog,
      0,
      100
    ),
    1
  );

  // Deterministic status classification
  const criticalBreaches = breaches.filter((b) => b.severity === 'critical');
  const warningBreaches = breaches.filter((b) => b.severity === 'warning');

  let status: RiskStatus = 'passing';
  if (riskScore >= policy.riskThresholdCritical || criticalBreaches.length > 0) {
    status = 'critical';
  } else if (riskScore >= policy.riskThresholdWarning || warningBreaches.length > 0) {
    status = 'warning';
  }

  // Sort breaches by weighted contribution descending to surface root driver
  const topDriver = [...breaches].sort((a, b) => b.contributionPts - a.contributionPts)[0];
  const primaryDriver =
    status === 'passing'
      ? `All 4 thresholds met (lowest headroom: ${topDriver.metricLabel})`
      : `${topDriver.metricLabel}: ${topDriver.explanation}`;

  // Deterministic confidence from sample volume + metric signal agreement
  const volumeScore = volumeCreated >= 2000 ? 0.96 : volumeCreated >= 1000 ? 0.91 : volumeCreated >= 300 ? 0.85 : 0.76;
  const criticalCount = criticalBreaches.length;
  const warningCount = warningBreaches.length;
  const passingCount = breaches.filter((b) => b.severity === 'passing').length;

  let agreementAdj = 0;
  const confidenceDrivers: string[] = [];
  confidenceDrivers.push(`Sample size: ${volumeCreated.toLocaleString()} units (${volumeCreated >= 1000 ? 'high statistical weight' : 'moderate sample'})`);

  if (criticalCount >= 2 || passingCount === 4) {
    agreementAdj = 0.03;
    confidenceDrivers.push(`Strong cross-metric consensus (${criticalCount >= 2 ? `${criticalCount} critical breaches` : '4/4 rules passing'})`);
  } else if (criticalCount === 1 && warningCount === 0) {
    agreementAdj = -0.06;
    confidenceDrivers.push(`Isolated single-rule breach; 3 metrics passing`);
  } else if (Math.abs(riskScore - policy.riskThresholdCritical) < 4 || Math.abs(riskScore - policy.riskThresholdWarning) < 4) {
    agreementAdj = -0.05;
    confidenceDrivers.push(`Composite score (${riskScore}) sits within 4 pts of cutoff boundary`);
  } else {
    confidenceDrivers.push(`Mixed signal profile: ${criticalCount} critical / ${warningCount} warning / ${passingCount} passing`);
  }

  const confidence = round(clamp(volumeScore + agreementAdj, 0.62, 0.99), 2);

  // Explicit, evidence-backed recommended action
  let recommendedAction = `Maintain current staffing and routing cadence for ${record.category} (${record.owner}).`;
  if (status === 'critical') {
    if (criticalBreaches.length >= 2) {
      const names = criticalBreaches.map((b) => b.metricLabel).join(' & ');
      recommendedAction = `Escalate to ${record.owner} for immediate remediation plan covering ${names} in ${record.category}. Reallocate surge capacity until risk score drops below ${policy.riskThresholdWarning}.`;
    } else if (topDriver.ruleId === 'sla_compliance') {
      recommendedAction = `Tighten escalation routing for ${record.category}: recover +${Math.abs(slaGap).toFixed(1)} pts SLA compliance to restore >=${policy.slaTargetPct.toFixed(1)}% floor.`;
    } else if (topDriver.ruleId === 'resolution_time') {
      recommendedAction = `Add Tier-2 triage capacity in ${record.category} (${record.owner}) to cut mean resolution by ${resGap.toFixed(1)}h below ${policy.maxResolutionHrs.toFixed(1)}h cap.`;
    } else if (topDriver.ruleId === 'satisfaction') {
      recommendedAction = `Audit closed case quality in ${record.category} (${record.period}) to lift CSAT by +${Math.abs(satGap).toFixed(2)} pts above ${policy.minSatisfactionScore.toFixed(2)}.`;
    } else {
      recommendedAction = `Run backlog burn-down sprint for ${backlogCount.toLocaleString()} open items (${backlogRatioPct.toFixed(2)}%) to return under ${policy.backlogCriticalPct.toFixed(1)}%.`;
    }
  } else if (status === 'warning') {
    recommendedAction = `Place ${record.category} (${record.period}) on monitoring watch under ${record.owner}; address ${topDriver.metricLabel} (${topDriver.actualValue}${topDriver.unit}) before crossing critical threshold (${topDriver.criticalThreshold}${topDriver.unit}).`;
  }

  return {
    recordId: record.id,
    datasetId: record.datasetId,
    riskScore,
    status,
    confidence,
    confidenceDrivers,
    primaryDriver,
    recommendedAction,
    backlogCount,
    backlogRatioPct,
    breaches,
    components: {
      slaRisk: round(slaRisk, 1),
      resolutionRisk: round(resolutionRisk, 1),
      satisfactionRisk: round(satisfactionRisk, 1),
      backlogRisk: round(backlogRisk, 1),
    },
  };
}

export function summarizeEvaluations(
  records: OperationalRecord[],
  evaluations: FindingEvaluation[]
): RunSummary {
  const evalMap = new Map(evaluations.map((e) => [e.recordId, e]));
  let passingCount = 0;
  let warningCount = 0;
  let criticalCount = 0;
  let breachCount = 0;
  let totalRisk = 0;
  let totalVolumeCreated = 0;
  let totalVolumeClosed = 0;
  let estimatedExposureUsd = 0;

  for (const record of records) {
    const ev = evalMap.get(record.id);
    if (!ev) continue;
    totalVolumeCreated += record.volumeCreated;
    totalVolumeClosed += record.volumeClosed;
    totalRisk += ev.riskScore;
    breachCount += ev.breaches.filter((b) => b.severity === 'critical').length;

    if (ev.status === 'critical') {
      criticalCount++;
      const slaPenaltyShare = Math.max(0.02, (100 - record.slaCompliancePct) / 100);
      estimatedExposureUsd += record.volumeCreated * record.unitCostUsd * slaPenaltyShare;
    } else if (ev.status === 'warning') {
      warningCount++;
      const warnShare = Math.max(0.008, (100 - record.slaCompliancePct) / 200);
      estimatedExposureUsd += record.volumeCreated * record.unitCostUsd * warnShare;
    } else {
      passingCount++;
    }
  }

  const totalRecords = passingCount + warningCount + criticalCount;
  return {
    totalRecords,
    passingCount,
    warningCount,
    criticalCount,
    breachCount,
    avgRiskScore: totalRecords > 0 ? round(totalRisk / totalRecords, 1) : 0,
    complianceRatePct: totalRecords > 0 ? round((passingCount / totalRecords) * 100, 1) : 0,
    totalVolumeCreated,
    totalVolumeClosed,
    totalBacklog: Math.max(0, totalVolumeCreated - totalVolumeClosed),
    estimatedExposureUsd: Math.round(estimatedExposureUsd),
  };
}

export function evaluateDataset(records: OperationalRecord[], policy: PolicyConfig) {
  const evaluations = records.map((r) => evaluateRecord(r, policy));
  const summary = summarizeEvaluations(records, evaluations);
  return { evaluations, summary };
}

/**
 * Reconciles Overview KPIs directly from live DecisionRecord[] using effectiveStatus
 * (reflecting manual overrides and resolved items immediately).
 */
export function computeMetricsFromDecisions(decisions: DecisionRecord[]) {
  const totalRecords = decisions.length;
  let passingCount = 0;
  let warningCount = 0;
  let criticalCount = 0;
  let openCriticalCount = 0;
  let openWarningCount = 0;
  let resolvedCount = 0;
  let approvedCount = 0;
  let overriddenCount = 0;
  let escalatedCount = 0;
  let flaggedCount = 0;
  let totalRisk = 0;
  let totalVolumeCreated = 0;
  let totalVolumeClosed = 0;
  let totalBacklog = 0;
  let breachCount = 0;
  let estimatedExposureUsd = 0;

  for (const d of decisions) {
    totalRisk += d.riskScore;
    totalVolumeCreated += d.volumeCreated;
    totalVolumeClosed += d.volumeClosed;
    totalBacklog += d.backlogCount;
    breachCount += d.breaches.filter((b) => b.severity === 'critical').length;

    const isClosed = d.workflowState === 'resolved' || d.workflowState === 'approved';
    if (d.workflowState === 'resolved') resolvedCount++;
    if (d.workflowState === 'approved') approvedCount++;
    if (d.workflowState === 'overridden') overriddenCount++;
    if (d.workflowState === 'escalated') escalatedCount++;
    if (d.workflowState === 'flagged') flaggedCount++;

    if (d.effectiveStatus === 'critical') {
      criticalCount++;
      if (!isClosed) openCriticalCount++;
      const slaPenaltyShare = Math.max(0.02, (100 - d.slaCompliancePct) / 100);
      estimatedExposureUsd += d.volumeCreated * d.unitCostUsd * slaPenaltyShare;
    } else if (d.effectiveStatus === 'warning') {
      warningCount++;
      if (!isClosed) openWarningCount++;
      const warnShare = Math.max(0.008, (100 - d.slaCompliancePct) / 200);
      estimatedExposureUsd += d.volumeCreated * d.unitCostUsd * warnShare;
    } else {
      passingCount++;
    }
  }

  return {
    totalRecords,
    passingCount,
    warningCount,
    criticalCount,
    openCriticalCount,
    openWarningCount,
    resolvedCount,
    approvedCount,
    overriddenCount,
    escalatedCount,
    flaggedCount,
    breachCount,
    avgRiskScore: totalRecords > 0 ? round(totalRisk / totalRecords, 1) : 0,
    complianceRatePct: totalRecords > 0 ? round((passingCount / totalRecords) * 100, 1) : 0,
    totalVolumeCreated,
    totalVolumeClosed,
    totalBacklog,
    estimatedExposureUsd: Math.round(estimatedExposureUsd),
  };
}

export function compareScenarios(
  records: OperationalRecord[],
  baselinePolicy: PolicyConfig,
  candidatePolicy: PolicyConfig
): ScenarioComparison {
  const baselineRes = evaluateDataset(records, baselinePolicy);
  const candidateRes = evaluateDataset(records, candidatePolicy);

  const baselineMap = new Map(baselineRes.evaluations.map((e) => [e.recordId, e]));
  const flips: ScenarioFlip[] = [];

  for (const record of records) {
    const b = baselineMap.get(record.id);
    const c = candidateRes.evaluations.find((e) => e.recordId === record.id);
    if (!b || !c) continue;
    if (b.status !== c.status || Math.abs(b.riskScore - c.riskScore) >= 0.5) {
      flips.push({
        recordId: record.id,
        title: record.title,
        category: record.category,
        owner: record.owner,
        period: record.period,
        baselineStatus: b.status,
        candidateStatus: c.status,
        baselineRisk: b.riskScore,
        candidateRisk: c.riskScore,
        deltaRisk: round(c.riskScore - b.riskScore, 1),
        primaryDriver: c.primaryDriver,
      });
    }
  }

  flips.sort((a, b) => Math.abs(b.deltaRisk) - Math.abs(a.deltaRisk));

  return {
    baseline: baselineRes.summary,
    candidate: candidateRes.summary,
    deltas: {
      criticalCount: candidateRes.summary.criticalCount - baselineRes.summary.criticalCount,
      warningCount: candidateRes.summary.warningCount - baselineRes.summary.warningCount,
      passingCount: candidateRes.summary.passingCount - baselineRes.summary.passingCount,
      avgRiskScore: round(candidateRes.summary.avgRiskScore - baselineRes.summary.avgRiskScore, 1),
      complianceRatePct: round(candidateRes.summary.complianceRatePct - baselineRes.summary.complianceRatePct, 1),
      breachCount: candidateRes.summary.breachCount - baselineRes.summary.breachCount,
    },
    flips,
    candidateEvaluations: candidateRes.evaluations,
  };
}

/**
 * Generates exact sensitivity curve points by sweeping SLA critical threshold across 86%–98%.
 */
export function computeSlaSensitivityCurve(records: OperationalRecord[], basePolicy: PolicyConfig) {
  const points: { threshold: number; critical: number; warning: number; passing: number; avgRisk: number }[] = [];
  for (let t = 86; t <= 98; t += 1) {
    const sweptPolicy: PolicyConfig = {
      ...basePolicy,
      slaTargetPct: t,
      slaWarningPct: Math.min(100, Math.max(t + 1.5, basePolicy.slaWarningPct)),
    };
    const { summary } = evaluateDataset(records, sweptPolicy);
    points.push({
      threshold: t,
      critical: summary.criticalCount,
      warning: summary.warningCount,
      passing: summary.passingCount,
      avgRisk: summary.avgRiskScore,
    });
  }
  return points;
}

export function groupDecisionsByPeriod(decisions: DecisionRecord[]) {
  const map = new Map<
    string,
    { period: string; passing: number; warning: number; critical: number; total: number; avgRisk: number; riskSum: number }
  >();

  for (const d of decisions) {
    const existing = map.get(d.period) || {
      period: d.period,
      passing: 0,
      warning: 0,
      critical: 0,
      total: 0,
      avgRisk: 0,
      riskSum: 0,
    };
    existing[d.effectiveStatus]++;
    existing.total++;
    existing.riskSum += d.riskScore;
    map.set(d.period, existing);
  }

  return Array.from(map.values())
    .map((item) => ({
      ...item,
      avgRisk: item.total > 0 ? round(item.riskSum / item.total, 1) : 0,
    }))
    .sort((a, b) => a.period.localeCompare(b.period));
}

export function groupDecisionsByCategory(decisions: DecisionRecord[]) {
  const map = new Map<
    string,
    { category: string; passing: number; warning: number; critical: number; total: number; avgRisk: number; riskSum: number; volume: number }
  >();

  for (const d of decisions) {
    const existing = map.get(d.category) || {
      category: d.category,
      passing: 0,
      warning: 0,
      critical: 0,
      total: 0,
      avgRisk: 0,
      riskSum: 0,
      volume: 0,
    };
    existing[d.effectiveStatus]++;
    existing.total++;
    existing.riskSum += d.riskScore;
    existing.volume += d.volumeCreated;
    map.set(d.category, existing);
  }

  return Array.from(map.values())
    .map((item) => ({
      ...item,
      avgRisk: item.total > 0 ? round(item.riskSum / item.total, 1) : 0,
    }))
    .sort((a, b) => b.avgRisk - a.avgRisk);
}
