import { runDeterministicDecisionEngine } from '../services/deterministicScoring.ts';
import type { DecisionMatrixInput } from '../services/deterministicScoring.ts';
import { runPredictiveBacktest } from '../services/predictiveEngine.ts';
import type { PredictiveEngineInput } from '../services/predictiveEngine.ts';
import type { ScoringMethod } from '../types/decisionPipeline.ts';

interface ScoreRequest {
  type: 'RUN_SCORING_AND_PREDICT';
  requestId: string;
  matrix: DecisionMatrixInput;
  method: ScoringMethod;
  calculationVersion: string;
  mcIterations: number;
  predictive: PredictiveEngineInput;
}

const ctx = self as unknown as {
  onmessage: (ev: MessageEvent<ScoreRequest>) => void;
  postMessage: (msg: unknown) => void;
};

ctx.onmessage = (ev) => {
  const msg = ev.data;
  if (!msg || msg.type !== 'RUN_SCORING_AND_PREDICT') return;
  try {
    const scoreResult = runDeterministicDecisionEngine(
      msg.matrix,
      msg.method,
      msg.calculationVersion,
      msg.mcIterations
    );
    const predictionReport = runPredictiveBacktest(msg.predictive);
    ctx.postMessage({
      type: 'complete',
      requestId: msg.requestId,
      scoreResult,
      predictionReport,
    });
  } catch (err) {
    ctx.postMessage({
      type: 'error',
      requestId: msg.requestId,
      error: (err as Error).message || 'Analytics worker failed.',
    });
  }
};
