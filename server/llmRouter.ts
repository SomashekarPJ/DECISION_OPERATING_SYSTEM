import { GoogleGenAI } from '@google/genai';
import { logStructured, recordAgentMetric } from './observability.ts';

export type LlmProvider = 'gemini' | 'groq';
export type RouterStage = 'data' | 'analysis' | 'risk' | 'recommendation' | 'chat';

export interface ProviderStatusSnapshot {
  configured: boolean;
  healthy: boolean;
  cooldownRemainingSec: number;
  successes: number;
  failures: number;
  lastError: string | null;
}

export interface LlmCallOptions<T = Record<string, unknown>> {
  systemInstruction: string;
  input: string;
  jsonSchema: Record<string, unknown>;
  stage?: RouterStage;
  preferredProvider?: LlmProvider;
  validate?: (parsed: Record<string, unknown>) => T | null;
  timeoutMs?: number;
  // Optional dependency injection for deterministic unit tests of failover
  _overrideCallers?: Partial<Record<LlmProvider, (args: {
    systemInstruction: string;
    input: string;
    jsonSchema: Record<string, unknown>;
    modelName?: string;
  }) => Promise<{ rawText: string; modelName: string }>>>;
}

export interface LlmCallResult<T = Record<string, unknown>> {
  ok: true;
  provider: LlmProvider;
  modelName: string;
  data: T;
  fallbackUsed: boolean;
  attempts: { provider: LlmProvider; modelName?: string; ok: boolean; reason?: string }[];
}

export interface LlmRouterFailure {
  ok: false;
  code: 'GENAI_DISABLED' | 'MISSING_API_KEYS' | 'QUOTA_EXHAUSTED' | 'UPSTREAM_LLM_ERROR' | 'SCHEMA_VALIDATION_ERROR';
  error: string;
  cooldownRemainingSec?: number;
  attempts: { provider: LlmProvider; modelName?: string; ok: boolean; reason?: string }[];
}

export function isGenAiEnabled(): boolean {
  const raw = String(process.env.GENAI_ENABLED ?? 'true').trim().toLowerCase();
  return raw !== 'false' && raw !== '0' && raw !== 'off';
}

const COOLDOWN_MS = 60_000;
export const GEMINI_FALLBACK_MODELS = ['gemini-4-hydrogen', 'gemini-helium'] as const;
const DEFAULT_GROQ_MODELS = [
  ...(process.env.GROQ_MODEL ? [process.env.GROQ_MODEL] : []),
  'llama-3.3-70b-versatile',
  'openai/gpt-oss-120b',
  'llama-3.1-8b-instant',
];

let cachedGeminiClient: GoogleGenAI | null = null;
let cachedGeminiKey: string | null = null;
let cachedGroqModel: string | null = null;

const providerHealth: Record<
  LlmProvider,
  { cooldownUntil: number; lastError: string | null; successes: number; failures: number }
> = {
  gemini: { cooldownUntil: 0, lastError: null, successes: 0, failures: 0 },
  groq: { cooldownUntil: 0, lastError: null, successes: 0, failures: 0 },
};

function isProviderConfigured(provider: LlmProvider): boolean {
  if (provider === 'gemini') return Boolean(process.env.GEMINI_API_KEY?.trim());
  return Boolean(process.env.GROQ_API_KEY?.trim());
}

function isProviderHealthy(provider: LlmProvider, now = Date.now()): boolean {
  return providerHealth[provider].cooldownUntil <= now;
}

function markFailure(provider: LlmProvider, reason: string, now = Date.now()) {
  providerHealth[provider].failures += 1;
  providerHealth[provider].lastError = reason.slice(0, 220);
  providerHealth[provider].cooldownUntil = now + COOLDOWN_MS;
  if (reason.includes('429') || reason.toLowerCase().includes('resource_exhausted') || reason.toLowerCase().includes('quota')) {
    recordAgentMetric('rate_limit');
  } else if (reason.toLowerCase().includes('timeout') || reason.toLowerCase().includes('abort')) {
    recordAgentMetric('timeout');
    logStructured({ level: 'critical', event: 'AGENT_PROVIDER_TIMEOUT', details: { provider, reason: reason.slice(0, 120) } });
  } else {
    recordAgentMetric('stage_error');
  }
}

function markSuccess(provider: LlmProvider) {
  providerHealth[provider].successes += 1;
  providerHealth[provider].lastError = null;
  providerHealth[provider].cooldownUntil = 0;
}

export function resetRouterHealthForTests() {
  for (const p of ['gemini', 'groq'] as LlmProvider[]) {
    providerHealth[p] = { cooldownUntil: 0, lastError: null, successes: 0, failures: 0 };
  }
}

export function getRouterHealth(): Record<LlmProvider, ProviderStatusSnapshot> {
  const now = Date.now();
  return {
    gemini: {
      configured: isProviderConfigured('gemini'),
      healthy: isProviderHealthy('gemini', now),
      cooldownRemainingSec: Math.max(0, Math.ceil((providerHealth.gemini.cooldownUntil - now) / 1000)),
      successes: providerHealth.gemini.successes,
      failures: providerHealth.gemini.failures,
      lastError: providerHealth.gemini.lastError,
    },
    groq: {
      configured: isProviderConfigured('groq'),
      healthy: isProviderHealthy('groq', now),
      cooldownRemainingSec: Math.max(0, Math.ceil((providerHealth.groq.cooldownUntil - now) / 1000)),
      successes: providerHealth.groq.successes,
      failures: providerHealth.groq.failures,
      lastError: providerHealth.groq.lastError,
    },
  };
}

function extractGeminiText(interaction: any): string {
  if (!interaction) return '';
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  if (Array.isArray(interaction.outputs)) {
    const joined = interaction.outputs
      .map((o: any) => (typeof o?.text === 'string' ? o.text : typeof o?.content === 'string' ? o.content : ''))
      .filter(Boolean)
      .join('\n')
      .trim();
    if (joined) return joined;
  }
  if (Array.isArray(interaction.steps)) {
    const joined = interaction.steps
      .flatMap((s: any) => (Array.isArray(s?.content) ? s.content : [s]))
      .map((c: any) => (typeof c?.text === 'string' ? c.text : ''))
      .filter(Boolean)
      .join('\n')
      .trim();
    if (joined) return joined;
  }
  return '';
}

export function parseStrictJson(raw: string): Record<string, unknown> | null {
  if (!raw) return null;
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    const parsed = JSON.parse(cleaned);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(cleaned.slice(start, end + 1));
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>)
          : null;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callSingleGeminiModel(args: {
  modelName: string;
  systemInstruction: string;
  input: string;
  jsonSchema: Record<string, unknown>;
}): Promise<{ rawText: string; modelName: string }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY missing');
  }
  if (!cachedGeminiClient || cachedGeminiKey !== apiKey) {
    cachedGeminiKey = apiKey;
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  const interaction = await cachedGeminiClient.interactions.create({
    model: args.modelName,
    store: false,
    system_instruction: args.systemInstruction,
    input: args.input,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: args.jsonSchema,
    },
  });

  return {
    rawText: extractGeminiText(interaction),
    modelName: args.modelName,
  };
}

async function callGroqProvider(args: {
  systemInstruction: string;
  input: string;
  jsonSchema: Record<string, unknown>;
  timeoutMs: number;
}): Promise<{ rawText: string; modelName: string }> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY missing');
  }

  const schemaGuide = JSON.stringify(args.jsonSchema);
  const fullSystem = `${args.systemInstruction}\n\nRespond ONLY with valid JSON matching this JSON schema:\n${schemaGuide}`;

  const models = Array.from(
    new Set([
      ...(cachedGroqModel ? [cachedGroqModel] : []),
      ...DEFAULT_GROQ_MODELS,
    ])
  );

  let lastErr: Error | null = null;
  for (const modelName of models) {
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: modelName,
          messages: [
            { role: 'system', content: fullSystem },
            { role: 'user', content: args.input },
          ],
          response_format: { type: 'json_object' },
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(args.timeoutMs),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        // If only this specific model alias is retired/unavailable, try next model alias
        if (response.status === 404 || errBody.includes('model_not_found') || errBody.includes('does not exist')) {
          lastErr = new Error(`Groq model ${modelName} unavailable (${response.status})`);
          continue;
        }
        throw new Error(`Groq HTTP ${response.status}`);
      }

      const json = (await response.json()) as any;
      const content = json?.choices?.[0]?.message?.content;
      if (typeof content === 'string' && content.trim()) {
        cachedGroqModel = modelName;
        return { rawText: content.trim(), modelName };
      }
      lastErr = new Error(`Groq empty response from ${modelName}`);
    } catch (err: any) {
      lastErr = err instanceof Error ? err : new Error(String(err));
      // Fail fast to Gemini fallback on rate limits, auth errors, server errors, or timeouts
      if (
        lastErr.message.includes('Groq HTTP 429') ||
        lastErr.message.includes('Groq HTTP 401') ||
        lastErr.message.includes('Groq HTTP 403') ||
        lastErr.message.includes('Groq HTTP 5') ||
        lastErr.name === 'TimeoutError' ||
        lastErr.name === 'AbortError'
      ) {
        throw lastErr;
      }
    }
  }

  throw lastErr || new Error('Groq call failed');
}

function chooseProviderOrder(
  stage: RouterStage | undefined,
  preferredProvider: LlmProvider | undefined,
  hasOverride: Partial<Record<LlmProvider, unknown>> | undefined
): LlmProvider[] {
  const configured = (['groq', 'gemini'] as LlmProvider[]).filter(
    (p) => Boolean(hasOverride?.[p]) || isProviderConfigured(p)
  );
  if (configured.length === 0) return [];
  if (configured.length === 1) return configured;

  let primary: LlmProvider;
  if (preferredProvider && configured.includes(preferredProvider)) {
    primary = preferredProvider;
  } else if (stage === 'analysis' || stage === 'recommendation') {
    // Deep reasoning stages can prefer Gemini while fast data/risk/chat start on Groq
    primary = 'gemini';
  } else {
    // Default & chatbot priority #1: Groq first, Gemini second fallback
    primary = 'groq';
  }

  const secondary: LlmProvider = primary === 'groq' ? 'gemini' : 'groq';
  const now = Date.now();
  // In the background, skip primary if it is currently in cooldown and secondary is healthy
  if (!isProviderHealthy(primary, now) && isProviderHealthy(secondary, now)) {
    return [secondary, primary];
  }
  return [primary, secondary];
}

export async function callModelWithFallback<T = Record<string, unknown>>(
  options: LlmCallOptions<T>
): Promise<LlmCallResult<T> | LlmRouterFailure> {
  if (!isGenAiEnabled()) {
    return {
      ok: false,
      code: 'GENAI_DISABLED',
      error: 'GenAI is disabled (GENAI_ENABLED=false). Deterministic analytics remain 100% functional.',
      attempts: [],
    };
  }

  const order = chooseProviderOrder(options.stage, options.preferredProvider, options._overrideCallers);
  if (order.length === 0) {
    return {
      ok: false,
      code: 'MISSING_API_KEYS',
      error: 'No AI provider keys are configured on the server. Deterministic scoring and charts remain available locally.',
      attempts: [],
    };
  }

  const timeoutMs = options.timeoutMs ?? 15_000;
  const attempts: { provider: LlmProvider; modelName?: string; ok: boolean; reason?: string }[] = [];
  let sawSchemaFailure = false;
  let sawRateLimit = false;

  for (let idx = 0; idx < order.length; idx++) {
    const provider = order[idx];

    if (provider === 'groq') {
      try {
        const override = options._overrideCallers?.groq;
        const result = override
          ? await override({
              systemInstruction: options.systemInstruction,
              input: options.input,
              jsonSchema: options.jsonSchema,
            })
          : await callGroqProvider({
              systemInstruction: options.systemInstruction,
              input: options.input,
              jsonSchema: options.jsonSchema,
              timeoutMs,
            });

        const parsed = parseStrictJson(result.rawText);
        if (!parsed) {
          sawSchemaFailure = true;
          const reason = 'groq returned malformed JSON';
          markFailure('groq', reason);
          attempts.push({ provider: 'groq', modelName: result.modelName, ok: false, reason });
          continue;
        }

        const validated = options.validate ? options.validate(parsed) : (parsed as T);
        if (!validated) {
          sawSchemaFailure = true;
          const reason = 'groq output failed schema validation';
          markFailure('groq', reason);
          attempts.push({ provider: 'groq', modelName: result.modelName, ok: false, reason });
          continue;
        }

        markSuccess('groq');
        attempts.push({ provider: 'groq', modelName: result.modelName, ok: true });
        return {
          ok: true,
          provider: 'groq',
          modelName: result.modelName,
          data: validated,
          fallbackUsed: idx > 0,
          attempts,
        };
      } catch (err: any) {
        const reason = err instanceof Error ? err.message : String(err);
        if (reason.includes('429') || reason.toLowerCase().includes('quota') || reason.toLowerCase().includes('rate limit')) {
          sawRateLimit = true;
        }
        markFailure('groq', reason);
        attempts.push({ provider: 'groq', ok: false, reason: reason.includes('429') ? 'Rate limit 429' : 'Provider request failed' });
        continue;
      }
    }

    // Gemini provider: tries gemini-4-hydrogen, then automatically falls back to gemini-helium
    let geminiLastReason = 'Gemini request failed';
    for (let mIdx = 0; mIdx < GEMINI_FALLBACK_MODELS.length; mIdx++) {
      const modelName = GEMINI_FALLBACK_MODELS[mIdx];
      try {
        const override = options._overrideCallers?.gemini;
        const result = override
          ? await override({
              systemInstruction: options.systemInstruction,
              input: options.input,
              jsonSchema: options.jsonSchema,
              modelName,
            })
          : await callSingleGeminiModel({
              modelName,
              systemInstruction: options.systemInstruction,
              input: options.input,
              jsonSchema: options.jsonSchema,
            });

        const parsed = parseStrictJson(result.rawText);
        if (!parsed) {
          sawSchemaFailure = true;
          geminiLastReason = `${modelName} returned malformed JSON`;
          attempts.push({ provider: 'gemini', modelName, ok: false, reason: geminiLastReason });
          continue;
        }

        const validated = options.validate ? options.validate(parsed) : (parsed as T);
        if (!validated) {
          sawSchemaFailure = true;
          geminiLastReason = `${modelName} output failed schema validation`;
          attempts.push({ provider: 'gemini', modelName, ok: false, reason: geminiLastReason });
          continue;
        }

        markSuccess('gemini');
        attempts.push({ provider: 'gemini', modelName: result.modelName, ok: true });
        return {
          ok: true,
          provider: 'gemini',
          modelName: result.modelName,
          data: validated,
          fallbackUsed: idx > 0 || mIdx > 0,
          attempts,
        };
      } catch (err: any) {
        geminiLastReason = err instanceof Error ? err.message : String(err);
        if (geminiLastReason.includes('429') || geminiLastReason.toLowerCase().includes('resource_exhausted') || geminiLastReason.toLowerCase().includes('quota')) {
          sawRateLimit = true;
        }
        attempts.push({ provider: 'gemini', modelName, ok: false, reason: geminiLastReason.includes('429') ? 'Rate limit 429' : 'Model request failed' });
      }
    }

    markFailure('gemini', geminiLastReason);
  }

  const now = Date.now();
  const minCooldownSec = Math.max(
    1,
    Math.min(
      ...order.map((p) => Math.max(0, Math.ceil((providerHealth[p].cooldownUntil - now) / 1000))).filter((s) => s > 0),
      60
    )
  );

  return {
    ok: false,
    code: sawRateLimit
      ? 'QUOTA_EXHAUSTED'
      : sawSchemaFailure && attempts.every((a) => a.reason?.includes('JSON') || a.reason?.includes('validation'))
        ? 'SCHEMA_VALIDATION_ERROR'
        : 'UPSTREAM_LLM_ERROR',
    cooldownRemainingSec: minCooldownSec,
    error: sawRateLimit
      ? `AI quota limit reached — running in Deterministic Mode; try again in ${minCooldownSec}s or switch provider.`
      : 'The AI service is temporarily unavailable across configured providers. Deterministic analytics remain active.',
    attempts,
  };
}
