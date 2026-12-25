import type {
  Chatbot,
  ChatCitation,
  ChatMessage,
  ChatSession,
  KnowledgeSource,
  LeadRecord,
  PromptConfig,
  WidgetConfig,
} from './types';
import { resolveBotModel, resolveBotThinkingLevel } from './models';
import { sanitizeProviderChain } from './providers';

export interface ChatbotRow {
  id: string;
  owner_id: string;
  name: string;
  website_url: string;
  description: string;
  prompt_config: Partial<PromptConfig> | null;
  widget_config: Partial<WidgetConfig> | null;
  last_trained_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeSourceRow {
  id: string;
  bot_id: string;
  owner_id: string;
  type: KnowledgeSource['type'];
  title: string;
  url: string | null;
  question: string | null;
  content: string;
  word_count: number;
  chunk_count: number;
  status: KnowledgeSource['status'];
  error_message: string | null;
  updated_at: string;
}

export interface ChatSessionRow {
  id: string;
  bot_id: string;
  visitor_label: string;
  page_url: string;
  source_channel: ChatSession['sourceChannel'];
  status: ChatSession['status'];
  feedback: ChatSession['feedback'];
  started_at: string;
  updated_at: string;
}

export interface ChatMessageRow {
  id: string;
  session_id: string;
  bot_id: string;
  role: ChatMessage['role'];
  content: string;
  latency_ms: number | null;
  citations: ChatCitation[] | null;
  created_at: string;
}

export interface LeadRow {
  id: string;
  bot_id: string;
  session_id: string | null;
  name: string;
  email: string;
  phone: string | null;
  note: string | null;
  page_url: string;
  status: LeadRecord['status'];
  created_at: string;
  updated_at: string;
}

export function isValidSupabaseUrl(value: string | undefined | null): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('MY_')) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isNonEmptyEnv(value: string | undefined | null): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  return Boolean(trimmed) && !trimmed.startsWith('MY_');
}

export function detectSupabaseKeyRole(key: string | undefined | null): 'service_role' | 'anon' | 'unknown' {
  if (!key) return 'unknown';
  const trimmed = key.trim();
  if (trimmed.startsWith('sb_secret_')) return 'service_role';
  if (trimmed.startsWith('sb_publishable_')) return 'anon';
  const parts = trimmed.split('.');
  if (parts.length !== 3) return 'unknown';
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const json =
      typeof Buffer !== 'undefined'
        ? Buffer.from(padded, 'base64').toString('utf8')
        : atob(padded);
    const parsed = JSON.parse(json) as { role?: unknown };
    if (parsed.role === 'service_role') return 'service_role';
    if (parsed.role === 'anon') return 'anon';
  } catch {
    return 'unknown';
  }
  return 'unknown';
}

export function formatSupabaseStoreError(action: string, error: unknown): string {
  const errObj =
    error && typeof error === 'object'
      ? (error as { code?: unknown; message?: unknown; details?: unknown; hint?: unknown })
      : null;

  const code = typeof errObj?.code === 'string' ? errObj.code.trim() : '';
  const message =
    typeof errObj?.message === 'string'
      ? errObj.message.trim()
      : error instanceof Error
        ? error.message.trim()
        : '';
  const details = typeof errObj?.details === 'string' ? errObj.details.trim() : '';

  if (
    code === '42P01' ||
    code === 'PGRST205' ||
    /does not exist|could not find the table/i.test(message)
  ) {
    return `Database table missing while ${action} (${message || code}). Run supabase/schema.sql in your Supabase SQL Editor.`;
  }

  if (/permission denied for (table|schema|relation)/i.test(message)) {
    return `Supabase permission denied while ${action} (${message}). Re-run supabase/schema.sql in your Supabase SQL Editor to grant table privileges, and check that SUPABASE_SERVICE_ROLE_KEY is your Supabase service_role secret key (not the anon/publishable key).`;
  }

  if (code === '42501' || /row-level security/i.test(message)) {
    return `Supabase Row-Level Security blocked ${action}. Set SUPABASE_SERVICE_ROLE_KEY in your backend Secrets to the Supabase service_role secret key and ensure supabase/schema.sql policies are applied.`;
  }

  if (code === 'PGRST204' || code === '42703' || /column .* does not exist/i.test(message)) {
    return `Database schema mismatch while ${action} (${message || code}). Re-run supabase/schema.sql in your Supabase SQL Editor.`;
  }

  if (code === '22P02' || code === '23502' || code === '23503' || code === '23505') {
    const suffix = details ? ` — ${details}` : '';
    return `Database constraint error while ${action}: ${message || code}${suffix}.`;
  }

  if (message) {
    return `Database error while ${action}: ${message}`;
  }

  return `Database error while ${action}.`;
}

export function buildDefaultPromptConfig(partial?: Partial<PromptConfig> | null): PromptConfig {
  const model = resolveBotModel(partial?.model);
  const thinkingLevel = resolveBotThinkingLevel(model, partial?.thinkingLevel);
  return {
    tone: partial?.tone ?? 'professional',
    warmth: Number.isFinite(partial?.warmth) ? Number(partial?.warmth) : 3,
    formality: Number.isFinite(partial?.formality) ? Number(partial?.formality) : 3,
    responseLength: partial?.responseLength ?? 'balanced',
    customSystemPrompt: partial?.customSystemPrompt ?? '',
    fallbackBehavior: partial?.fallbackBehavior ?? 'strict_handoff',
    handoffEmail: partial?.handoffEmail ?? '',
    includeCitations: partial?.includeCitations ?? true,
    model,
    thinkingLevel,
    language:
      partial?.language === 'ar' || partial?.language === 'en' ? partial.language : 'auto',
    providerChain: sanitizeProviderChain(partial?.providerChain, model, thinkingLevel),
  };
}

export function buildDefaultWidgetConfig(
  botName: string,
  websiteUrl: string,
  partial?: Partial<WidgetConfig> | null
): WidgetConfig {
  let hostname = '';
  try {
    hostname = new URL(websiteUrl).hostname;
  } catch {
    hostname = '';
  }

  return {
    accentColor: partial?.accentColor ?? '#DC2626',
    position: partial?.position ?? 'bottom-left',
    bottomOffset: Number.isFinite(partial?.bottomOffset)
      ? Math.max(12, Math.min(240, Math.round(Number(partial?.bottomOffset))))
      : 20,
    avoidCornerOverlap: partial?.avoidCornerOverlap ?? true,
    launcherStyle: partial?.launcherStyle === 'pill' ? 'pill' : 'icon',
    launcherLogoUrl: partial?.launcherLogoUrl ?? '',
    launcherLabel: partial?.launcherLabel ?? `Ask ${botName.split(' ')[0] || 'Bot'}`,
    greeting: partial?.greeting ?? `Hi! I am ${botName}. Ask me anything about our website.`,
    placeholder: partial?.placeholder ?? 'Ask a question...',
    starterQuestions: Array.isArray(partial?.starterQuestions)
      ? partial.starterQuestions
      : ['What services or products do you offer?', 'How can I contact support?'],
    allowedDomains: Array.isArray(partial?.allowedDomains)
      ? partial.allowedDomains
      : hostname
        ? [hostname]
        : [],
    collectFeedback: partial?.collectFeedback ?? true,
    enableLeadCapture: partial?.enableLeadCapture ?? true,
    leadPromptText:
      partial?.leadPromptText ?? 'Want our team to follow up? Leave your name and email.',
  };
}

export function mapChatbotRow(row: ChatbotRow): Chatbot {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    websiteUrl: row.website_url,
    description: row.description ?? '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastTrainedAt: row.last_trained_at ?? null,
    promptConfig: buildDefaultPromptConfig(row.prompt_config),
    widgetConfig: buildDefaultWidgetConfig(row.name, row.website_url, row.widget_config),
  };
}

export function mapChatbotToRow(bot: Chatbot, ownerId: string): ChatbotRow {
  return {
    id: bot.id,
    owner_id: ownerId,
    name: bot.name,
    website_url: bot.websiteUrl,
    description: bot.description,
    prompt_config: bot.promptConfig,
    widget_config: bot.widgetConfig,
    last_trained_at: bot.lastTrainedAt,
    created_at: bot.createdAt,
    updated_at: bot.updatedAt,
  };
}

export function mapSourceRow(row: KnowledgeSourceRow): KnowledgeSource {
  return {
    id: row.id,
    botId: row.bot_id,
    type: row.type,
    title: row.title,
    url: row.url ?? undefined,
    question: row.question ?? undefined,
    content: row.content,
    wordCount: row.word_count,
    chunkCount: row.chunk_count,
    status: row.status,
    errorMessage: row.error_message ?? undefined,
    updatedAt: row.updated_at,
  };
}

export function mapSourceToRow(
  source: KnowledgeSource,
  ownerId: string
): KnowledgeSourceRow {
  return {
    id: source.id,
    bot_id: source.botId,
    owner_id: ownerId,
    type: source.type,
    title: source.title,
    url: source.url ?? null,
    question: source.question ?? null,
    content: source.content,
    word_count: source.wordCount,
    chunk_count: source.chunkCount,
    status: source.status,
    error_message: source.errorMessage ?? null,
    updated_at: source.updatedAt,
  };
}

export function mapMessageRow(row: ChatMessageRow): ChatMessage {
  return {
    id: row.id,
    role: row.role,
    content: row.content,
    createdAt: row.created_at,
    latencyMs: row.latency_ms ?? undefined,
    citations: Array.isArray(row.citations) && row.citations.length > 0 ? row.citations : undefined,
  };
}

export function mapMessageToRow(
  msg: ChatMessage,
  sessionId: string,
  botId: string
): ChatMessageRow {
  return {
    id: msg.id,
    session_id: sessionId,
    bot_id: botId,
    role: msg.role,
    content: msg.content,
    latency_ms: msg.latencyMs ?? null,
    citations: msg.citations ?? [],
    created_at: msg.createdAt,
  };
}

export function mapSessionRow(
  row: ChatSessionRow,
  messageRows: ChatMessageRow[]
): ChatSession {
  return {
    id: row.id,
    botId: row.bot_id,
    visitorLabel: row.visitor_label,
    pageUrl: row.page_url,
    sourceChannel: row.source_channel,
    status: row.status,
    feedback: row.feedback ?? null,
    startedAt: row.started_at,
    updatedAt: row.updated_at,
    messages: messageRows
      .slice()
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map(mapMessageRow),
  };
}

export function mapSessionToRow(session: ChatSession): ChatSessionRow {
  return {
    id: session.id,
    bot_id: session.botId,
    visitor_label: session.visitorLabel,
    page_url: session.pageUrl,
    source_channel: session.sourceChannel,
    status: session.status,
    feedback: session.feedback,
    started_at: session.startedAt,
    updated_at: session.updatedAt,
  };
}

export function mapLeadRow(row: LeadRow): LeadRecord {
  return {
    id: row.id,
    botId: row.bot_id,
    sessionId: row.session_id ?? null,
    name: row.name,
    email: row.email,
    phone: row.phone ?? undefined,
    note: row.note ?? undefined,
    pageUrl: row.page_url,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapLeadToRow(lead: LeadRecord): LeadRow {
  return {
    id: lead.id,
    bot_id: lead.botId,
    session_id: lead.sessionId ?? null,
    name: lead.name,
    email: lead.email,
    phone: lead.phone ?? null,
    note: lead.note ?? null,
    page_url: lead.pageUrl,
    status: lead.status,
    created_at: lead.createdAt,
    updated_at: lead.updatedAt,
  };
}
