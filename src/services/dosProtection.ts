import { Request, Response, NextFunction } from 'express';
import { addDiagnosticEntry } from './debugEngine.ts';

/**
 * Resource Exhaustion & Denial of Service (DoS) Defense Module for DecisionOS
 * Provides sliding-window rate limiting, computational concurrency control,
 * stream parameter bounding, and event-loop unblocking utilities.
 */

interface ClientBucket {
  count: number;
  resetTime: number;
}

interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  tierName: string;
}

// In-memory sliding-window stores
const ipBuckets = new Map<string, ClientBucket>();

// Periodic cleanup worker to prevent memory leakage from stored client IPs
const ipCleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of ipBuckets.entries()) {
    if (bucket.resetTime <= now) {
      ipBuckets.delete(key);
    }
  }
}, 60000);
if (typeof ipCleanupTimer.unref === 'function') ipCleanupTimer.unref();

/**
 * Express Middleware: Sliding-window rate limiter per client IP
 */
export function createRateLimiter(config: RateLimitConfig) {
  const { windowMs, maxRequests, tierName } = config;

  return (req: Request, res: Response, next: NextFunction): void => {
    // Determine client identifier safely (handles proxies and localhost)
    const clientIp =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      'unknown-client';

    const bucketKey = `${tierName}:${clientIp}`;
    const now = Date.now();
    const existing = ipBuckets.get(bucketKey);

    if (!existing || existing.resetTime <= now) {
      // New or expired window
      ipBuckets.set(bucketKey, {
        count: 1,
        resetTime: now + windowMs,
      });

      res.setHeader('X-RateLimit-Limit', maxRequests);
      res.setHeader('X-RateLimit-Remaining', maxRequests - 1);
      res.setHeader('X-RateLimit-Reset', Math.ceil((now + windowMs) / 1000));
      return next();
    }

    if (existing.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetTime - now) / 1000));
      res.setHeader('Retry-After', retryAfterSec);
      res.setHeader('X-RateLimit-Limit', maxRequests);
      res.setHeader('X-RateLimit-Remaining', 0);
      res.setHeader('X-RateLimit-Reset', Math.ceil(existing.resetTime / 1000));

      addDiagnosticEntry(
        'SECURITY_AUDIT_LOG',
        'warning',
        'DosProtection::RateLimiter',
        `Rate limit exceeded for client [${clientIp}] on tier '${tierName}'. Requests: ${existing.count}/${maxRequests}. Throttling with 429.`,
        { clientIp, tier: tierName, retryAfterSec }
      );

      res.status(429).json({
        status: 'error',
        code: 'TOO_MANY_REQUESTS',
        message: `High request volume detected on '${tierName}' endpoint. Please throttle requests. Retry allowed in ${retryAfterSec}s.`,
        retryAfter: retryAfterSec,
      });
      return;
    }

    existing.count++;
    res.setHeader('X-RateLimit-Limit', maxRequests);
    res.setHeader('X-RateLimit-Remaining', maxRequests - existing.count);
    res.setHeader('X-RateLimit-Reset', Math.ceil(existing.resetTime / 1000));
    return next();
  };
}

/**
 * Computational Concurrency Semaphore
 * Caps simultaneous execution of heavy AI/analytical tasks to protect Node.js CPU & RAM
 */
class ConcurrencySemaphore {
  private activeCount = 0;
  private readonly maxConcurrent: number;

  constructor(maxConcurrent = 4) {
    this.maxConcurrent = maxConcurrent;
  }

  async acquire(taskName: string): Promise<boolean> {
    if (this.activeCount >= this.maxConcurrent) {
      addDiagnosticEntry(
        'MEMORY_THROTTLE_WARNING',
        'warning',
        'ConcurrencySemaphore',
        `Heavy pipeline '${taskName}' hit max concurrent limit (${this.maxConcurrent}). Throttling incoming task.`,
        { activeCount: this.activeCount, maxConcurrent: this.maxConcurrent }
      );
      return false;
    }
    this.activeCount++;
    return true;
  }

  release(): void {
    if (this.activeCount > 0) {
      this.activeCount--;
    }
  }

  getActiveCount(): number {
    return this.activeCount;
  }
}

export const heavyPipelineSemaphore = new ConcurrencySemaphore(4);

/**
 * Defensive Parameter Guard for Streaming Engine
 * Prevents integer overflow, infinite loops, or zero-allocation crashing payloads
 */
export function sanitizeStreamParameters(
  rawTargetRows: any,
  rawChunkSize: any
): { targetRows: number; chunkSize: number; bounded: boolean; note?: string } {
  let bounded = false;
  let notes: string[] = [];

  // 1. Sanitize targetRows (bound strictly between 1,000 and 10,000,000)
  let targetRows = parseInt(rawTargetRows, 10);
  if (isNaN(targetRows) || !isFinite(targetRows) || targetRows <= 0) {
    targetRows = 10000000;
    bounded = true;
    notes.push('targetRows was invalid; reset to default 10,000,000');
  } else if (targetRows > 10000000) {
    targetRows = 10000000;
    bounded = true;
    notes.push('targetRows exceeded 10,000,000 max capacity; capped to 10,000,000');
  } else if (targetRows < 1000) {
    targetRows = 1000;
    bounded = true;
    notes.push('targetRows below minimum 1,000; raised to 1,000');
  }

  // 2. Sanitize chunkSize (bound strictly between 5,000 and 500,000)
  let chunkSize = parseInt(rawChunkSize, 10);
  if (isNaN(chunkSize) || !isFinite(chunkSize) || chunkSize <= 0) {
    chunkSize = 100000;
    bounded = true;
    notes.push('chunkSize was invalid; reset to default 100,000');
  } else if (chunkSize > 500000) {
    chunkSize = 500000;
    bounded = true;
    notes.push('chunkSize exceeded 500,000 threshold; capped to 500,000');
  } else if (chunkSize < 5000) {
    chunkSize = 5000;
    bounded = true;
    notes.push('chunkSize was below minimum 5,000; raised to 5,000');
  }

  // If chunk size exceeds target rows, clamp it
  if (chunkSize > targetRows) {
    chunkSize = targetRows;
    bounded = true;
  }

  if (bounded) {
    addDiagnosticEntry(
      'SECURITY_AUDIT_LOG',
      'info',
      'StreamParamGuard',
      `Stream parameters bounded for resource protection: ${notes.join('; ')}`,
      { targetRows, chunkSize }
    );
  }

  return {
    targetRows,
    chunkSize,
    bounded,
    note: notes.join('; '),
  };
}

/**
 * Event-loop yield utility: allows other I/O events, health checks, and GC to run
 * during long-running data processing loops
 */
export function yieldEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}
