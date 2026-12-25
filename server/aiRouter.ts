import { buildBotSystemPrompt, retrieveRelevantChunks } from '../src/lib/knowledge';
import {
  AI_PROVIDER_DEFINITIONS,
  ProviderCooldownTracker,
  classifyProviderError,
  getProviderDefinition,
  resolveProviderModel,
  sanitizeProviderChain,
  shouldFailoverOnError,
  type AiProviderId,
  type ProviderChainEntry,
  type ProviderStatusInfo,
} from '../src/lib/providers';
import type {
  ChatCitation,
  ChatMessage,
  Chatbot,
  KnowledgeSource,
  ProductSuggestion,
} from '../src/lib/types';
import { extractProductSuggestions } from '../src/lib/widgetSecurity';
import { callGeminiRaw } from './gemini';

const cooldownTracker = new ProviderCooldownTracker();

class ProviderCallError extends Error {
  statusCode?: number;
  retryAfterSeconds?: number;
  provider: AiProviderId;

  constructor(
    provider: AiProviderId,
    message: string,
    statusCode?: number,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = 'ProviderCallError';
    this.provider = provider;
    this.statusCode = statusCode;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function isProviderConfigured(providerId: AiProviderId): boolean {
  const def = getProviderDefinition(providerId);
  if (!def) return false;
  const val = process.env[def.envVar]?.trim();
  return Boolean(val && !val.startsWith('MY_'));
}

export function hasAnyAiProviderConfigured(): boolean {
  return AI_PROVIDER_DEFINITIONS.some((def) => isProviderConfigured(def.id));
}

export function getProvidersStatusSnapshot(): ProviderStatusInfo[] {
  const now = Date.now();
  return AI_PROVIDER_DEFINITIONS.map((def) => {
    const configured = isProviderConfigured(def.id);
    const cd = cooldownTracker.getCooldownState(def.id, now);
    return {
      id: def.id,
      label: def.label,
      envVar: def.envVar,
      configured,
      onCooldown: cd.onCooldown,
      cooldownRemainingSeconds: cd.cooldownRemainingSeconds,
      lastErrorKind: cd.lastErrorKind,
      lastErrorSummary: cd.lastErrorSummary,
    };
  });
}

export function clearProviderCooldowns(provider?: AiProviderId): void {
  cooldownTracker.clear(provider);
}

function parseRetryAfter(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  const numeric = Number(trimmed);
  if (Number.isFinite(numeric) && numeric > 0) {
    return numeric;
  }
  const parsedDate = Date.parse(trimmed);
  if (Number.isFinite(parsedDate)) {
    const diffSec = Math.ceil((parsedDate - Date.now()) / 1000);
    return diffSec > 0 ? diffSec : undefined;
  }
  return undefined;
}

function formatFriendlyProviderError(
  providerId: AiProviderId,
  statusCode: number | undefined,
  rawMessage: string
): string {
  const def = getProviderDefinition(providerId);
  const label = def?.label ?? providerId;
  const envVar = def?.envVar ?? 'API key';
  const kind = classifyProviderError(statusCode, rawMessage);

  if (kind === 'auth_error') {
    return `${label} key is missing or rejected. Check ${envVar} in Settings → Secrets and restart the server.`;
  }
  if (kind === 'credits_exhausted') {
    return `${label} credits or quota are exhausted (${envVar}). Automatically switching if another provider is configured.`;
  }
  if (kind === 'rate_limit') {
    return `${label} rate limit reached temporarily (${envVar}). Automatically switching if another provider is configured.`;
  }
  if (statusCode === 404) {
    return `Selected ${label} model was not found or is unavailable for ${envVar}.`;
  }
  return rawMessage || `Unable to reach ${label} right now.`;
}

async function callOpenAiCompatible(args: {
  provider: AiProviderId;
  endpoint: string;
  apiKey: string;
  model: string;
  systemInstruction: string;
  history: ChatMessage[];
  userMessage: string;
}): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);

  try {
    const messages = [
      ...(args.systemInstruction ? [{ role: 'system', content: args.systemInstruction }] : []),
      ...args.history.slice(-10).map((m) => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        content: m.content,
      })),
      { role: 'user', content: args.userMessage },
    ];

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${args.apiKey}`,
    };
    if (args.provider === 'openrouter') {
      headers['X-Title'] = 'captainAI Chat Agent';
    }

    const res = await fetch(args.endpoint, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: args.model,
        messages,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      choices?: Array<{ message?: { content?: string | null } }>;
      error?: { message?: string } | string;
    };

    if (!res.ok) {
      const msg =
        typeof data.error === 'string'
          ? data.error
          : data.error?.message || `HTTP ${res.status}`;
      throw new ProviderCallError(
        args.provider,
        msg,
        res.status,
        parseRetryAfter(res.headers.get('retry-after'))
      );
    }

    const reply = String(data.choices?.[0]?.message?.content ?? '').trim();
    if (!reply) {
      throw new ProviderCallError(args.provider, 'The model returned an empty response.', 502);
    }
    return reply;
  } catch (err) {
    if (err instanceof ProviderCallError) throw err;
    const msg = err instanceof Error ? err.message : 'Network error calling AI provider.';
    throw new ProviderCallError(args.provider, msg, 503);
  } finally {
    clearTimeout(timeout);
  }
}

async function callAnthropic(args: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  history: ChatMessage[];
  userMessage: string;
}): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);

  try {
    const messages = [
      ...args.history.slice(-10).map((m) => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        content: m.content,
      })),
      { role: 'user', content: args.userMessage },
    ];

    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': args.apiKey,
        'anthropic-version': '2023-06-01',
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: args.model,
        max_tokens: 1024,
        system: args.systemInstruction || undefined,
        messages,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      content?: Array<{ type?: string; text?: string }>;
      error?: { message?: string };
    };

    if (!res.ok) {
      throw new ProviderCallError(
        'anthropic',
        data.error?.message || `HTTP ${res.status}`,
        res.status,
        parseRetryAfter(res.headers.get('retry-after'))
      );
    }

    const reply = (data.content ?? [])
      .filter((part) => part.type === 'text' && typeof part.text === 'string')
      .map((part) => part.text)
      .join('')
      .trim();

    if (!reply) {
      throw new ProviderCallError('anthropic', 'Anthropic returned an empty response.', 502);
    }
    return reply;
  } catch (err) {
    if (err instanceof ProviderCallError) throw err;
    const msg = err instanceof Error ? err.message : 'Network error calling Anthropic.';
    throw new ProviderCallError('anthropic', msg, 503);
  } finally {
    clearTimeout(timeout);
  }
}

async function invokeSingleProvider(args: {
  entry: ProviderChainEntry;
  systemInstruction: string;
  history: ChatMessage[];
  userMessage: string;
}): Promise<string> {
  const def = getProviderDefinition(args.entry.provider);
  if (!def) {
    throw new ProviderCallError(args.entry.provider, 'Unsupported AI provider.', 400);
  }

  const apiKey = process.env[def.envVar]?.trim();
  if (!apiKey || apiKey.startsWith('MY_')) {
    throw new ProviderCallError(
      def.id,
      `${def.envVar} is not configured in server secrets.`,
      401
    );
  }

  const safeModel = resolveProviderModel(def.id, args.entry.model);

  if (def.protocol === 'gemini') {
    try {
      return await callGeminiRaw({
        model: safeModel,
        thinkingLevel: args.entry.thinkingLevel,
        systemInstruction: args.systemInstruction,
        history: args.history,
        userMessage: args.userMessage,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gemini API error.';
      const statusMatch = /\b(400|401|402|403|404|429|500|502|503|504)\b/.exec(msg);
      const statusCode = statusMatch ? Number(statusMatch[1]) : undefined;
      throw new ProviderCallError('gemini', msg, statusCode);
    }
  }

  if (def.protocol === 'anthropic') {
    return callAnthropic({
      apiKey,
      model: safeModel,
      systemInstruction: args.systemInstruction,
      history: args.history,
      userMessage: args.userMessage,
    });
  }

  return callOpenAiCompatible({
    provider: def.id,
    endpoint: def.endpoint!,
    apiKey,
    model: safeModel,
    systemInstruction: args.systemInstruction,
    history: args.history,
    userMessage: args.userMessage,
  });
}

export async function testProviderConnection(args: {
  provider?: string;
  model?: string;
  thinkingLevel?: string;
}): Promise<{
  provider: AiProviderId;
  providerLabel: string;
  model: string;
  latencyMs: number;
  reply: string;
}> {
  const def = getProviderDefinition(args.provider ?? 'gemini');
  if (!def) {
    throw new Error('Selected AI provider is not supported.');
  }
  const entry: ProviderChainEntry = {
    id: `test_${def.id}`,
    provider: def.id,
    model: resolveProviderModel(def.id, args.model),
    enabled: true,
    thinkingLevel: args.thinkingLevel as ProviderChainEntry['thinkingLevel'],
  };

  const startedAt = Date.now();
  try {
    const reply = await invokeSingleProvider({
      entry,
      systemInstruction: 'Respond concisely.',
      history: [],
      userMessage: 'Reply with a short confirmation: Ready.',
    });
    cooldownTracker.markSuccess(def.id);
    return {
      provider: def.id,
      providerLabel: def.label,
      model: entry.model,
      latencyMs: Math.max(1, Date.now() - startedAt),
      reply: reply.slice(0, 120),
    };
  } catch (err) {
    const status = err instanceof ProviderCallError ? err.statusCode : undefined;
    const rawMsg = err instanceof Error ? err.message : 'Unable to reach AI provider.';
    const kind = classifyProviderError(status, rawMsg);
    if (shouldFailoverOnError(kind)) {
      cooldownTracker.markFailure(
        def.id,
        kind,
        rawMsg,
        err instanceof ProviderCallError ? err.retryAfterSeconds : undefined
      );
    }
    throw new Error(formatFriendlyProviderError(def.id, status, rawMsg));
  }
}

export async function generateReplyWithFailover(args: {
  bot: Chatbot;
  sources: KnowledgeSource[];
  history: ChatMessage[];
  userMessage: string;
}): Promise<{
  reply: string;
  citations: ChatCitation[];
  suggestions: ProductSuggestion[];
  latencyMs: number;
  providerUsed: AiProviderId;
  modelUsed: string;
  failovers: number;
}> {
  const startedAt = Date.now();
  const { bot, sources, history, userMessage } = args;

  const relevantChunks = retrieveRelevantChunks(userMessage, sources, 5);
  const systemInstruction = buildBotSystemPrompt({
    botName: bot.name,
    websiteUrl: bot.websiteUrl,
    promptConfig: bot.promptConfig,
    relevantChunks,
  });

  const chain = sanitizeProviderChain(
    bot.promptConfig.providerChain,
    bot.promptConfig.model,
    bot.promptConfig.thinkingLevel
  );

  // Build ordered list: ready configured entries first, cooling-down entries as last resort
  const candidates = cooldownTracker.orderCandidates(chain, isProviderConfigured);

  // Also include any other globally configured provider if the bot's configured chain has zero keys set
  if (candidates.length === 0) {
    for (const def of AI_PROVIDER_DEFINITIONS) {
      if (isProviderConfigured(def.id)) {
        candidates.push({
          id: `auto_${def.id}`,
          provider: def.id,
          model: def.defaultModel,
          enabled: true,
        });
      }
    }
  }

  if (candidates.length === 0) {
    throw new Error(
      'No AI provider key is configured on the server yet. Add GEMINI_API_KEY (or another provider key) in Settings → Secrets.'
    );
  }

  const failures: string[] = [];
  let failovers = 0;

  for (let i = 0; i < candidates.length; i++) {
    const entry = candidates[i];
    const def = getProviderDefinition(entry.provider)!;
    try {
      const reply = await invokeSingleProvider({
        entry,
        systemInstruction,
        history,
        userMessage,
      });

      cooldownTracker.markSuccess(entry.provider);

      const citationMap = new Map<string, ChatCitation>();
      if (bot.promptConfig.includeCitations) {
        for (const chunk of relevantChunks.slice(0, 3)) {
          if (!citationMap.has(chunk.sourceId)) {
            citationMap.set(chunk.sourceId, {
              sourceId: chunk.sourceId,
              sourceTitle: chunk.sourceTitle,
              sourceUrl: chunk.sourceUrl,
            });
          }
        }
      }

      const suggestions = extractProductSuggestions(relevantChunks, 3);

      return {
        reply,
        citations: Array.from(citationMap.values()),
        suggestions,
        latencyMs: Math.max(50, Date.now() - startedAt),
        providerUsed: entry.provider,
        modelUsed: entry.model,
        failovers,
      };
    } catch (err) {
      const statusCode = err instanceof ProviderCallError ? err.statusCode : undefined;
      const retryAfter =
        err instanceof ProviderCallError ? err.retryAfterSeconds : undefined;
      const rawMsg = err instanceof Error ? err.message : 'Provider error.';
      const kind = classifyProviderError(statusCode, rawMsg);

      const friendly = formatFriendlyProviderError(entry.provider, statusCode, rawMsg);
      failures.push(`${def.label}: ${friendly}`);

      if (shouldFailoverOnError(kind)) {
        cooldownTracker.markFailure(entry.provider, kind, friendly, retryAfter);
        if (i < candidates.length - 1) {
          failovers += 1;
          console.warn(
            `[AI Failover] ${def.label} (${kind}) unavailable; switching to ${candidates[i + 1].provider}.`
          );
          continue;
        }
      } else {
        throw new Error(friendly);
      }
    }
  }

  throw new Error(
    `All configured AI providers hit limits or failed. ${failures.join(' | ')}`
  );
}
