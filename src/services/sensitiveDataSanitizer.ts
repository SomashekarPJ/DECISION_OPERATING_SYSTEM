/**
 * Sensitive Data & Error Sanitization Utility for DecisionOS
 * Redacts API keys, credentials, and sensitive headers from logs, telemetry, and error responses.
 */

// Patterns matching common credential and key formats
const SENSITIVE_PATTERNS = [
  /gsk_[a-zA-Z0-9]{20,}/gi,                          // Groq API keys
  /AIza[0-9A-Za-z\-_]{35}/g,                         // Google / Gemini API keys
  /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi,               // Authorization Bearer tokens
  /(api[_-]?key|secret|token|password|auth)["']?\s*[:=]\s*["']?([^"',\s]+)/gi, // Generic key-value credentials
];

/**
 * Strips known API keys and sensitive tokens from strings.
 */
export function redactSensitiveData(input: string): string {
  if (!input || typeof input !== 'string') return '';
  let sanitized = input;

  for (const pattern of SENSITIVE_PATTERNS) {
    sanitized = sanitized.replace(pattern, (match, prefix, secret) => {
      if (prefix && secret) {
        return `${prefix}="[REDACTED]"`;
      }
      if (match.toLowerCase().startsWith('bearer ')) {
        return 'Bearer [REDACTED]';
      }
      return '[REDACTED_API_KEY]';
    });
  }

  return sanitized;
}

/**
 * Recursively deep-redacts sensitive keys from objects and records before serializing.
 */
export function sanitizeLogDetails(details: any, maxDepth = 4): any {
  if (maxDepth <= 0 || details === null || details === undefined) {
    return details;
  }

  if (typeof details === 'string') {
    return redactSensitiveData(details);
  }

  if (typeof details === 'number' || typeof details === 'boolean') {
    return details;
  }

  if (Array.isArray(details)) {
    return details.map((item) => sanitizeLogDetails(item, maxDepth - 1));
  }

  if (typeof details === 'object') {
    const sanitizedObj: Record<string, any> = {};
    const sensitiveKeyNames = ['authorization', 'apikey', 'api_key', 'secret', 'token', 'password', 'bearer'];

    for (const [key, value] of Object.entries(details)) {
      const lowerKey = key.toLowerCase();
      if (sensitiveKeyNames.some((sk) => lowerKey.includes(sk))) {
        sanitizedObj[key] = '[REDACTED]';
      } else {
        sanitizedObj[key] = sanitizeLogDetails(value, maxDepth - 1);
      }
    }
    return sanitizedObj;
  }

  return String(details);
}

/**
 * Sanitizes an error object into a client-safe response payload without exposing internal stack traces or keys.
 */
export function formatClientSafeError(
  err: any,
  fallbackMessage = 'Internal operational request failed'
): { status: 'error'; message: string; code?: string } {
  const rawMsg = err?.message || String(err) || fallbackMessage;
  const sanitizedMsg = redactSensitiveData(rawMsg);

  // Strip file system paths from message to avoid path disclosure
  const pathCleanedMsg = sanitizedMsg.replace(/\/app\/[a-zA-Z0-9_\-\.\/]+/g, '[internal_path]');

  return {
    status: 'error',
    message: pathCleanedMsg,
    code: err?.code || 'OPERATION_FAILED',
  };
}
