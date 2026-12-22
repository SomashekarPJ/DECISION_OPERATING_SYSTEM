import { SystemDiagnosticEntry } from '../types/index.ts';

/**
 * Defensive Debugging & System Diagnostics Framework for DecisionOS
 * Surfaces execution exceptions, prevents divide-by-zero/NaN math errors,
 * monitors memory usage thresholds, audits stream closures, and logs structured error telemetry.
 */

// In-memory diagnostic store
const diagnosticLog: SystemDiagnosticEntry[] = [];
const MAX_LOG_SIZE = 100;

import { sanitizeLogDetails, redactSensitiveData } from './sensitiveDataSanitizer.ts';

export function addDiagnosticEntry(
  category: SystemDiagnosticEntry['category'],
  severity: SystemDiagnosticEntry['severity'],
  moduleName: string,
  message: string,
  details?: Record<string, any>
): SystemDiagnosticEntry {
  const cleanMessage = redactSensitiveData(message);
  const cleanDetails = details ? sanitizeLogDetails(details) : undefined;

  const entry: SystemDiagnosticEntry = {
    id: `diag-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    category,
    severity,
    module: moduleName,
    message: cleanMessage,
    details: cleanDetails,
    timestamp: new Date().toISOString(),
  };

  diagnosticLog.unshift(entry);
  if (diagnosticLog.length > MAX_LOG_SIZE) {
    diagnosticLog.pop();
  }

  // Also output to console in development
  if (process.env.NODE_ENV !== 'production') {
    const icon = severity === 'critical' ? '🔴' : severity === 'warning' ? '🟡' : '🔵';
    console.warn(`${icon} [DecisionOS DebugEngine::${moduleName}] [${category}] ${cleanMessage}`, cleanDetails || '');
  }

  return entry;
}

export function getDiagnosticLogs(): SystemDiagnosticEntry[] {
  return [...diagnosticLog];
}

export function clearDiagnosticLogs(): void {
  diagnosticLog.length = 0;
}

/**
 * Safe Mathematical Operations
 * Guarantees zero divide-by-zero, NaN, Infinity, or overflow crashes.
 */
export function safeDivide(numerator: number, denominator: number, fallback = 0): number {
  if (
    denominator === 0 ||
    isNaN(denominator) ||
    isNaN(numerator) ||
    !isFinite(numerator) ||
    !isFinite(denominator)
  ) {
    addDiagnosticEntry(
      'DIVIDE_BY_ZERO_SAFEGUARD',
      'info',
      'MathSafeguard',
      `Safeguarded division: ${numerator} / ${denominator}. Substituted default fallback: ${fallback}`,
      { numerator, denominator, fallback }
    );
    return fallback;
  }
  const result = numerator / denominator;
  if (isNaN(result) || !isFinite(result)) {
    return fallback;
  }
  return result;
}

export function safePct(part: number, total: number, fallback = 0): number {
  const val = safeDivide(part, total, fallback) * 100;
  if (isNaN(val) || !isFinite(val)) return fallback;
  return Number(val.toFixed(2));
}

export function safeNumber(val: any, fallback = 0): number {
  if (val === null || val === undefined || val === '') return fallback;
  if (typeof val === 'number') {
    if (isNaN(val) || !isFinite(val)) {
      addDiagnosticEntry(
        'DIVIDE_BY_ZERO_SAFEGUARD',
        'info',
        'MathSafeguard',
        `Replaced non-finite number (${val}) with fallback (${fallback})`
      );
      return fallback;
    }
    return val;
  }
  const cleanStr = String(val).trim().replace(/^[$\s€£¥]+/, '').replace(/[%\s]+$/, '').replace(/,/g, '');
  const parsed = Number(cleanStr);
  if (isNaN(parsed) || !isFinite(parsed)) return fallback;
  return parsed;
}

/**
 * Memory Exhaustion & Dynamic Throttle Safeguard
 */
export interface MemoryStatus {
  heapUsedMb: number;
  heapTotalMb: number;
  rssMb: number;
  shouldThrottle: boolean;
  recommendedChunkSize: number;
}

export function checkMemoryAndThrottle(baseChunkSize = 100000): MemoryStatus {
  let heapUsedMb = 0;
  let heapTotalMb = 0;
  let rssMb = 0;

  if (typeof process !== 'undefined' && process.memoryUsage) {
    const mem = process.memoryUsage();
    heapUsedMb = Math.round(mem.heapUsed / 1024 / 1024);
    heapTotalMb = Math.round(mem.heapTotal / 1024 / 1024);
    rssMb = Math.round(mem.rss / 1024 / 1024);
  }

  // If Heap Used > 800MB or RSS > 1.2GB, activate throttle
  const highMemoryPressure = heapUsedMb > 800 || rssMb > 1200;
  let recommendedChunkSize = baseChunkSize;

  if (highMemoryPressure) {
    recommendedChunkSize = Math.max(10000, Math.floor(baseChunkSize / 4));
    addDiagnosticEntry(
      'MEMORY_THROTTLE_WARNING',
      'warning',
      'MemoryAuditor',
      `Memory pressure detected (Heap: ${heapUsedMb}MB / RSS: ${rssMb}MB). Throttling batch chunk size from ${baseChunkSize.toLocaleString()} to ${recommendedChunkSize.toLocaleString()}`,
      { heapUsedMb, heapTotalMb, rssMb, baseChunkSize, recommendedChunkSize }
    );
  }

  return {
    heapUsedMb,
    heapTotalMb,
    rssMb,
    shouldThrottle: highMemoryPressure,
    recommendedChunkSize,
  };
}

/**
 * File Stream Closure Auditor
 */
export async function auditStreamScope<T>(
  streamName: string,
  executionBlock: () => Promise<T>,
  cleanupCallback?: () => void | Promise<void>
): Promise<T> {
  const startTime = Date.now();
  try {
    const result = await executionBlock();
    addDiagnosticEntry(
      'STREAM_CLOSURE_AUDIT',
      'info',
      'StreamAuditor',
      `Stream scope '${streamName}' completed cleanly in ${Date.now() - startTime}ms.`
    );
    return result;
  } catch (err: any) {
    addDiagnosticEntry(
      'STREAM_CLOSURE_AUDIT',
      'critical',
      'StreamAuditor',
      `Stream scope '${streamName}' threw an unhandled error: ${err?.message || err}. Initiating teardown.`,
      { error: String(err) }
    );
    throw err;
  } finally {
    if (cleanupCallback) {
      try {
        await cleanupCallback();
        addDiagnosticEntry(
          'STREAM_CLOSURE_AUDIT',
          'info',
          'StreamAuditor',
          `Stream scope '${streamName}' programmatically closed descriptors and released buffer memory.`
        );
      } catch (cleanupErr: any) {
        addDiagnosticEntry(
          'STREAM_CLOSURE_AUDIT',
          'warning',
          'StreamAuditor',
          `Cleanup error during stream teardown '${streamName}': ${cleanupErr?.message || cleanupErr}`
        );
      }
    }
  }
}
