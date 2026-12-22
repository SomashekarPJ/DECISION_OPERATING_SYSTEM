import crypto from 'crypto';

export interface StructuredLogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'critical';
  event: string;
  correlationId?: string;
  missionId?: string;
  latencyMs?: number;
  statusCode?: number;
  details?: Record<string, unknown>;
}

const metrics = {
  startedAtMs: Date.now(),
  totalRequests: 0,
  totalErrors5xx: 0,
  totalRateLimits429: 0,
  agentStageErrors: 0,
  agentTimeouts: 0,
  digestMismatches: 0,
  ttlPurgeFailures: 0,
  ttlPurgedSessions: 0,
  recentLatenciesMs: [] as number[],
  recentAlerts: [] as StructuredLogEntry[],
};

export function createCorrelationId(): string {
  return `cor_${crypto.randomBytes(6).toString('hex')}`;
}

export function logStructured(entry: Omit<StructuredLogEntry, 'timestamp'>): StructuredLogEntry {
  const full: StructuredLogEntry = {
    timestamp: new Date().toISOString(),
    ...entry,
  };
  if (entry.level === 'critical' || entry.level === 'error') {
    metrics.recentAlerts.unshift(full);
    if (metrics.recentAlerts.length > 50) metrics.recentAlerts.length = 50;
  }
  const line = JSON.stringify(full);
  if (entry.level === 'error' || entry.level === 'critical') {
    console.error(line);
  } else if (entry.level === 'warn') {
    console.warn(line);
  } else if (process.env.LOG_JSON === 'true') {
    console.log(line);
  }
  return full;
}

export function recordHttpLatency(ms: number, statusCode: number) {
  metrics.totalRequests += 1;
  if (statusCode >= 500) metrics.totalErrors5xx += 1;
  if (statusCode === 429) metrics.totalRateLimits429 += 1;
  metrics.recentLatenciesMs.push(Math.round(ms * 10) / 10);
  if (metrics.recentLatenciesMs.length > 200) metrics.recentLatenciesMs.shift();
}

export function recordAgentMetric(kind: 'stage_error' | 'timeout' | 'rate_limit') {
  if (kind === 'stage_error') metrics.agentStageErrors += 1;
  if (kind === 'timeout') metrics.agentTimeouts += 1;
  if (kind === 'rate_limit') metrics.totalRateLimits429 += 1;
}

export function recordDigestMismatch(contractId: string, correlationId?: string) {
  metrics.digestMismatches += 1;
  logStructured({
    level: 'critical',
    event: 'CONTRACT_DIGEST_MISMATCH',
    correlationId,
    details: { contractId },
  });
}

export function recordTtlPurge(purgedCount: number, failed = false, correlationId?: string) {
  if (failed) {
    metrics.ttlPurgeFailures += 1;
    logStructured({
      level: 'critical',
      event: 'TTL_PURGE_FAILURE',
      correlationId,
    });
  } else {
    metrics.ttlPurgedSessions += purgedCount;
  }
}

export function getObservabilitySnapshot() {
  const sorted = [...metrics.recentLatenciesMs].sort((a, b) => a - b);
  const p95 = sorted.length > 0 ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;
  const avg = sorted.length > 0 ? Math.round((sorted.reduce((a, b) => a + b, 0) / sorted.length) * 10) / 10 : 0;
  const mem = process.memoryUsage();
  return {
    uptimeSec: Math.round((Date.now() - metrics.startedAtMs) / 1000),
    totalRequests: metrics.totalRequests,
    totalErrors5xx: metrics.totalErrors5xx,
    totalRateLimits429: metrics.totalRateLimits429,
    agentStageErrors: metrics.agentStageErrors,
    agentTimeouts: metrics.agentTimeouts,
    digestMismatches: metrics.digestMismatches,
    ttlPurgeFailures: metrics.ttlPurgeFailures,
    ttlPurgedSessions: metrics.ttlPurgedSessions,
    latencyMs: { avg, p95, sampleCount: sorted.length },
    memoryMb: {
      heapUsed: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
      heapTotal: Math.round((mem.heapTotal / (1024 * 1024)) * 10) / 10,
      rss: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
    },
    recentAlerts: metrics.recentAlerts.slice(0, 10),
  };
}
