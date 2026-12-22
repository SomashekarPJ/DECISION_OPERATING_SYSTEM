import type {
  ConfidenceBreakdown,
  DeterministicScoreResult,
  PredictionAccuracyReport,
} from '../types/decisionPipeline.ts';

export interface SuccessProbabilityModel {
  pct: number;
  formulaText: string;
  assumptions: string[];
  caveats: string[];
}

/**
 * Deterministic modeled Success Probability (%) derived transparently from:
 *  - 50% Monte Carlo Rank-#1 stability (winner robustness under weight perturbation)
 *  - 30% Predictive validation accuracy (or neutral 50% prior when history is insufficient)
 *  - 20% Confidence score adjusted for anomaly penalty
 * Explicitly reports assumptions and caveats so users never confuse modeled probability with certainty.
 */
export function computeModeledSuccessProbability(
  scoreResult: DeterministicScoreResult | null,
  prediction: PredictionAccuracyReport | null,
  confidence: ConfidenceBreakdown | null
): SuccessProbabilityModel | null {
  if (!scoreResult?.winner || !confidence) return null;

  const mcPct = Math.max(0, Math.min(100, scoreResult.monteCarlo.winnerStabilityPct));
  const hasAccuracy = prediction?.status === 'Valid' && prediction.modelAccuracyPct != null;
  const accPct = hasAccuracy ? Math.max(0, Math.min(100, prediction!.modelAccuracyPct!)) : 50;
  const confPct = Math.max(0, Math.min(100, confidence.overallPct));

  const raw = mcPct * 0.5 + accPct * 0.3 + confPct * 0.2;
  const pct = Math.round(Math.max(5, Math.min(99, raw)) * 10) / 10;

  const assumptions = [
    `Winner stability (${mcPct.toFixed(1)}%) measured across ${scoreResult.monteCarlo.iterations.toLocaleString()} seeded weight-perturbation runs.`,
    hasAccuracy
      ? `Holdout predictive accuracy (${accPct.toFixed(1)}%) estimated via ${prediction!.method}.`
      : 'Insufficient historical depth for backtest accuracy; neutral 50.0% prior applied to accuracy component.',
    `Assumes historical distributions of ${scoreResult.criteria.length} active criteria remain stationary over the decision horizon.`,
  ];

  const caveats: string[] = [];
  if (!hasAccuracy) {
    caveats.push('Predictive accuracy is N/A — upload >=8 sequential periods or >=20 tabular records for empirical validation.');
  }
  if (confidence.outlierPenaltyPct > 0) {
    caveats.push(`Anomaly/outlier penalty reduced Decision Confidence by ${confidence.outlierPenaltyPct.toFixed(1)} pts.`);
  }
  if (scoreResult.marginVsRunnerUp < 0.08) {
    caveats.push(`Narrow margin (+${scoreResult.marginVsRunnerUp.toFixed(3)}) vs runner-up "${scoreResult.runnerUp?.alternative || 'none'}" increases rank-reversal sensitivity.`);
  }
  if (caveats.length === 0) {
    caveats.push('Modeled probability reflects internal dataset evidence only; external macro or vendor events are unmodeled.');
  }

  return {
    pct,
    formulaText: `0.50×${mcPct.toFixed(1)}% (MC Rank-#1) + 0.30×${accPct.toFixed(1)}% (${hasAccuracy ? 'Backtest Acc.' : 'Prior'}) + 0.20×${confPct.toFixed(1)}% (Confidence) = ${pct.toFixed(1)}%`,
    assumptions,
    caveats,
  };
}
