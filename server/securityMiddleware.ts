import type { Request, Response, NextFunction } from 'express';
import { createCorrelationId, logStructured, recordHttpLatency } from './observability.ts';

function getAllowedOrigins(): Set<string> {
  const allowed = new Set<string>([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && appUrl !== 'MY_APP_URL') {
    try {
      allowed.add(new URL(appUrl).origin);
    } catch {
      /* ignore invalid APP_URL */
    }
  }
  const extraRaw = [process.env.ALLOWED_ORIGIN, process.env.ALLOWED_ORIGINS].filter(Boolean).join(',');
  const extra = extraRaw.split(',').map((s) => s.trim()).filter(Boolean);
  for (const o of extra) {
    try {
      allowed.add(new URL(o).origin);
    } catch {
      allowed.add(o);
    }
  }
  return allowed;
}

export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader('X-DNS-Prefetch-Control', 'off');

  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  // CSP crafted cleanly so React + Vite SPA, Google Fonts, inline SVGs, and client PNG/ZIP blobs work without breaking iframe hosting
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob:",
      "connect-src 'self' https://api.groq.com https://generativelanguage.googleapis.com",
      "object-src 'none'",
      "base-uri 'self'",
    ].join('; ')
  );

  // Enforce HTTPS behind reverse proxy in production (exempt liveness/readiness probes)
  if (
    process.env.NODE_ENV === 'production' &&
    req.path !== '/api/health' &&
    req.path !== '/api/ready' &&
    req.headers['x-forwarded-proto'] === 'http'
  ) {
    const host = req.headers.host || '';
    if (host) {
      return res.redirect(301, `https://${host}${req.originalUrl}`);
    }
    return res.status(403).json({ ok: false, error: 'HTTPS is required in production.' });
  }

  next();
}

export function strictCorsMiddleware(req: Request, res: Response, next: NextFunction) {
  const origin = req.headers.origin;
  if (!origin) {
    return next();
  }

  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
  const hostOriginHttps = hostHeader ? `https://${hostHeader}` : null;
  const hostOriginHttp = hostHeader ? `http://${hostHeader}` : null;
  const allowed = getAllowedOrigins();

  const isAllowed =
    allowed.has(origin) ||
    origin === hostOriginHttps ||
    origin === hostOriginHttp;

  res.setHeader('Vary', 'Origin');

  if (!isAllowed) {
    logStructured({
      level: 'warn',
      event: 'CORS_ORIGIN_BLOCKED',
      correlationId: (req as any).correlationId,
      details: { origin, path: req.path },
    });
    if (req.path.startsWith('/api/')) {
      return res.status(403).json({ ok: false, code: 'CORS_FORBIDDEN', error: 'Origin not allowed.' });
    }
    return next();
  }

  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-upload-id, x-user-role, x-actor-name, x-correlation-id');
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  next();
}

export function correlationObservabilityMiddleware(req: Request, res: Response, next: NextFunction) {
  const t0 = performance.now();
  const cid =
    typeof req.headers['x-correlation-id'] === 'string' && req.headers['x-correlation-id'].trim()
      ? req.headers['x-correlation-id'].trim().slice(0, 64)
      : createCorrelationId();
  (req as any).correlationId = cid;
  res.setHeader('x-correlation-id', cid);

  res.on('finish', () => {
    const latencyMs = performance.now() - t0;
    recordHttpLatency(latencyMs, res.statusCode);
    if (req.path.startsWith('/api/')) {
      logStructured({
        level: res.statusCode >= 500 ? 'error' : res.statusCode === 429 ? 'warn' : 'info',
        event: 'API_REQUEST',
        correlationId: cid,
        latencyMs: Math.round(latencyMs * 10) / 10,
        statusCode: res.statusCode,
        details: { method: req.method, path: req.path },
      });
    }
  });
  next();
}
