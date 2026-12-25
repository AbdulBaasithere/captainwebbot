import {
  AI_MODEL_OPTIONS,
  DEFAULT_AI_MODEL,
  resolveBotModel,
  resolveBotThinkingLevel,
  type AiThinkingLevel,
} from './models';

export type AiProviderId =
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'groq'
  | 'openrouter'
  | 'mistral'
  | 'deepseek';

export interface ProviderModelOption {
  id: string;
  label: string;
  speedLabel: string;
}

export interface AiProviderDefinition {
  id: AiProviderId;
  label: string;
  envVar: string;
  protocol: 'gemini' | 'anthropic' | 'openai_compatible';
  endpoint?: string;
  description: string;
  defaultModel: string;
  models: ProviderModelOption[];
}

export interface ProviderChainEntry {
  id: string;
  provider: AiProviderId;
  model: string;
  enabled: boolean;
  thinkingLevel?: AiThinkingLevel;
}

export type ProviderFailureKind =
  | 'rate_limit'
  | 'credits_exhausted'
  | 'auth_error'
  | 'unavailable'
  | 'other';

export interface ProviderStatusInfo {
  id: AiProviderId;
  label: string;
  envVar: string;
  configured: boolean;
  onCooldown: boolean;
  cooldownRemainingSeconds: number;
  lastErrorKind: ProviderFailureKind | null;
  lastErrorSummary: string | null;
}

export const AI_PROVIDER_DEFINITIONS: readonly AiProviderDefinition[] = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    envVar: 'GEMINI_API_KEY',
    protocol: 'gemini',
    description: 'Fast, grounded website and multilingual chat replies.',
    defaultModel: DEFAULT_AI_MODEL,
    models: AI_MODEL_OPTIONS.map((m) => ({
      id: m.id,
      label: m.label,
      speedLabel: m.speedLabel,
    })),
  },
  {
    id: 'openai',
    label: 'OpenAI',
    envVar: 'OPENAI_API_KEY',
    protocol: 'openai_compatible',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    description: 'Reliable GPT chat models ideal as primary or backup.',
    defaultModel: 'gpt-4o-mini',
    models: [
      { id: 'gpt-4o-mini', label: 'GPT-4o Mini', speedLabel: 'Fast' },
      { id: 'gpt-4.1-mini', label: 'GPT-4.1 Mini', speedLabel: 'Balanced' },
      { id: 'gpt-4o', label: 'GPT-4o', speedLabel: 'High quality' },
    ],
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    envVar: 'ANTHROPIC_API_KEY',
    protocol: 'anthropic',
    endpoint: 'https://api.anthropic.com/v1/messages',
    description: 'Nuanced customer support and policy-accurate answers.',
    defaultModel: 'claude-3-5-haiku-latest',
    models: [
      { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku', speedLabel: 'Fast' },
      { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4', speedLabel: 'Balanced' },
    ],
  },
  {
    id: 'groq',
    label: 'Groq',
    envVar: 'GROQ_API_KEY',
    protocol: 'openai_compatible',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    description: 'Ultra-low-latency Llama inference with generous free tier.',
    defaultModel: 'llama-3.3-70b-versatile',
    models: [
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B', speedLabel: 'Fast' },
      { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant', speedLabel: 'Instant' },
    ],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    envVar: 'OPENROUTER_API_KEY',
    protocol: 'openai_compatible',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    description: 'Unified gateway to multiple models with one backup key.',
    defaultModel: 'openai/gpt-4o-mini',
    models: [
      { id: 'openai/gpt-4o-mini', label: 'GPT-4o Mini (OR)', speedLabel: 'Fast' },
      { id: 'google/gemini-2.5-flash', label: 'Gemini 2.5 Flash (OR)', speedLabel: 'Fast' },
      { id: 'anthropic/claude-3.5-haiku', label: 'Claude 3.5 Haiku (OR)', speedLabel: 'Balanced' },
    ],
  },
  {
    id: 'mistral',
    label: 'Mistral AI',
    envVar: 'MISTRAL_API_KEY',
    protocol: 'openai_compatible',
    endpoint: 'https://api.mistral.ai/v1/chat/completions',
    description: 'Strong multilingual support including Arabic and European languages.',
    defaultModel: 'mistral-small-latest',
    models: [
      { id: 'mistral-small-latest', label: 'Mistral Small', speedLabel: 'Fast' },
      { id: 'mistral-large-latest', label: 'Mistral Large', speedLabel: 'High quality' },
    ],
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    envVar: 'DEEPSEEK_API_KEY',
    protocol: 'openai_compatible',
    endpoint: 'https://api.deepseek.com/chat/completions',
    description: 'Cost-effective fallback models for high-volume chat widgets.',
    defaultModel: 'deepseek-chat',
    models: [
      { id: 'deepseek-chat', label: 'DeepSeek Chat', speedLabel: 'Fast' },
      { id: 'deepseek-reasoner', label: 'DeepSeek Reasoner', speedLabel: 'Balanced' },
    ],
  },
];

const PROVIDER_MAP = new Map<AiProviderId, AiProviderDefinition>(
  AI_PROVIDER_DEFINITIONS.map((def) => [def.id, def])
);

export function getProviderDefinition(providerId: unknown): AiProviderDefinition | null {
  if (typeof providerId !== 'string') return null;
  return PROVIDER_MAP.get(providerId as AiProviderId) ?? null;
}

export function resolveProviderModel(providerId: AiProviderId, rawModel: unknown): string {
  const def = PROVIDER_MAP.get(providerId)!;
  if (providerId === 'gemini') {
    return resolveBotModel(rawModel);
  }
  if (typeof rawModel === 'string') {
    const trimmed = rawModel.trim();
    if (def.models.some((m) => m.id === trimmed)) {
      return trimmed;
    }
  }
  return def.defaultModel;
}

export function buildDefaultProviderChain(
  legacyModel?: string,
  legacyThinkingLevel?: AiThinkingLevel
): ProviderChainEntry[] {
  const model = resolveBotModel(legacyModel);
  const thinkingLevel = resolveBotThinkingLevel(model, legacyThinkingLevel);
  return [
    {
      id: 'prov_gemini_primary',
      provider: 'gemini',
      model,
      enabled: true,
      thinkingLevel,
    },
  ];
}

export function sanitizeProviderChain(
  raw: unknown,
  fallbackModel?: string,
  fallbackThinkingLevel?: AiThinkingLevel
): ProviderChainEntry[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return buildDefaultProviderChain(fallbackModel, fallbackThinkingLevel);
  }

  const out: ProviderChainEntry[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < raw.length && out.length < 8; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const def = getProviderDefinition(obj.provider);
    if (!def) continue;

    const model = resolveProviderModel(def.id, obj.model);
    const rawId =
      typeof obj.id === 'string' && /^[a-zA-Z0-9_-]{3,48}$/.test(obj.id.trim())
        ? obj.id.trim()
        : `prov_${def.id}_${i + 1}`;
    const id = seenIds.has(rawId) ? `${rawId}_${i + 1}` : rawId;
    seenIds.add(id);

    const entry: ProviderChainEntry = {
      id,
      provider: def.id,
      model,
      enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
    };

    if (def.id === 'gemini') {
      entry.thinkingLevel = resolveBotThinkingLevel(
        resolveBotModel(model),
        obj.thinkingLevel ?? fallbackThinkingLevel
      );
    }

    out.push(entry);
  }

  if (out.length === 0) {
    return buildDefaultProviderChain(fallbackModel, fallbackThinkingLevel);
  }

  return out;
}

export function classifyProviderError(
  statusCode?: number,
  rawMessage?: string
): ProviderFailureKind {
  const msg = String(rawMessage || '');

  if (
    statusCode === 402 ||
    /insufficient_quota|credit balance|out of credits|quota exceeded|billing|payment required|exceeded your current quota/i.test(
      msg
    )
  ) {
    return 'credits_exhausted';
  }

  if (
    statusCode === 429 ||
    /RESOURCE_EXHAUSTED|rate[_ ]limit|too many requests/i.test(msg)
  ) {
    return 'rate_limit';
  }

  if (
    statusCode === 401 ||
    statusCode === 403 ||
    /API_KEY_INVALID|API key not valid|invalid_api_key|PERMISSION_DENIED|not configured/i.test(msg)
  ) {
    return 'auth_error';
  }

  if (
    statusCode === 500 ||
    statusCode === 502 ||
    statusCode === 503 ||
    statusCode === 504 ||
    /overloaded|temporarily unavailable|timeout|aborted|fetch failed|ECONNRESET|ETIMEDOUT/i.test(
      msg
    )
  ) {
    return 'unavailable';
  }

  return 'other';
}

export function shouldFailoverOnError(kind: ProviderFailureKind): boolean {
  return (
    kind === 'rate_limit' ||
    kind === 'credits_exhausted' ||
    kind === 'auth_error' ||
    kind === 'unavailable'
  );
}

interface CooldownRecord {
  untilMs: number;
  kind: ProviderFailureKind;
  summary: string;
}

const DEFAULT_COOLDOWN_MS: Record<ProviderFailureKind, number> = {
  rate_limit: 60_000, // 1 minute
  credits_exhausted: 30 * 60_000, // 30 minutes
  auth_error: 10 * 60_000, // 10 minutes
  unavailable: 45_000, // 45 seconds
  other: 0,
};

export class ProviderCooldownTracker {
  private readonly records = new Map<AiProviderId, CooldownRecord>();

  markFailure(
    provider: AiProviderId,
    kind: ProviderFailureKind,
    summary: string,
    retryAfterSeconds?: number,
    nowMs = Date.now()
  ): void {
    const baseMs = DEFAULT_COOLDOWN_MS[kind] ?? 0;
    const retryMs =
      retryAfterSeconds && Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
        ? Math.min(Math.max(Math.round(retryAfterSeconds * 1000), 10_000), 30 * 60_000)
        : 0;
    const durationMs = Math.max(baseMs, retryMs);
    if (durationMs <= 0) return;

    this.records.set(provider, {
      untilMs: nowMs + durationMs,
      kind,
      summary: summary.slice(0, 180),
    });
  }

  markSuccess(provider: AiProviderId): void {
    this.records.delete(provider);
  }

  isOnCooldown(provider: AiProviderId, nowMs = Date.now()): boolean {
    const rec = this.records.get(provider);
    if (!rec) return false;
    if (nowMs >= rec.untilMs) {
      this.records.delete(provider);
      return false;
    }
    return true;
  }

  getCooldownState(
    provider: AiProviderId,
    nowMs = Date.now()
  ): {
    onCooldown: boolean;
    cooldownRemainingSeconds: number;
    lastErrorKind: ProviderFailureKind | null;
    lastErrorSummary: string | null;
  } {
    const rec = this.records.get(provider);
    if (!rec || nowMs >= rec.untilMs) {
      if (rec) this.records.delete(provider);
      return {
        onCooldown: false,
        cooldownRemainingSeconds: 0,
        lastErrorKind: null,
        lastErrorSummary: null,
      };
    }
    return {
      onCooldown: true,
      cooldownRemainingSeconds: Math.max(1, Math.ceil((rec.untilMs - nowMs) / 1000)),
      lastErrorKind: rec.kind,
      lastErrorSummary: rec.summary,
    };
  }

  clear(provider?: AiProviderId): void {
    if (provider) {
      this.records.delete(provider);
    } else {
      this.records.clear();
    }
  }

  orderCandidates(
    chain: ProviderChainEntry[],
    isConfigured: (provider: AiProviderId) => boolean,
    nowMs = Date.now()
  ): ProviderChainEntry[] {
    const enabledConfigured = chain.filter(
      (entry) => entry.enabled && isConfigured(entry.provider)
    );
    const ready: ProviderChainEntry[] = [];
    const cooling: ProviderChainEntry[] = [];

    for (const entry of enabledConfigured) {
      if (this.isOnCooldown(entry.provider, nowMs)) {
        cooling.push(entry);
      } else {
        ready.push(entry);
      }
    }

    // Try ready providers in exact user priority order first; keep cooling ones as last resort
    return [...ready, ...cooling];
  }
}
