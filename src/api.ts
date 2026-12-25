import type { AuthUser } from './lib/authSession';
import type { ProviderStatusInfo } from './lib/providers';
import type {
  AnalyticsSummary,
  Chatbot,
  ChatCitation,
  ChatSession,
  KnowledgeSource,
  LeadRecord,
  LeadStatus,
  ProductSuggestion,
  PromptConfig,
  SessionStatus,
  SourceType,
  WidgetConfig,
} from './lib/types';

export interface BotListItem extends Chatbot {
  stats: {
    sourceCount: number;
    sessionCount: number;
  };
}

export interface BotWorkspaceResponse {
  bot: Chatbot;
  sources: KnowledgeSource[];
  sessions: ChatSession[];
  leads: LeadRecord[];
  analytics: AnalyticsSummary;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'captainai',
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 404 && !data.error) {
      throw new Error(
        `Backend API endpoint not found (${url}). If you are using a shared or published link, make sure the full-stack server is published and up to date, then refresh.`
      );
    }
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export interface ServerHealthResponse {
  ok: boolean;
  service?: string;
  configured: boolean;
  aiConfigured?: boolean;
  defaultModel?: string;
}

export async function fetchServerHealth(): Promise<ServerHealthResponse> {
  try {
    return await requestJson<ServerHealthResponse>('/api/health');
  } catch {
    return { ok: false, configured: false, aiConfigured: false };
  }
}

export function fetchProvidersStatus(): Promise<{ providers: ProviderStatusInfo[] }> {
  return requestJson('/api/providers/status');
}

export function resetProviderCooldowns(
  provider?: string
): Promise<{ ok: boolean; providers: ProviderStatusInfo[] }> {
  return requestJson('/api/providers/reset-cooldowns', {
    method: 'POST',
    body: JSON.stringify(provider ? { provider } : {}),
  });
}

export function testBotModel(
  botId: string,
  payload: { provider?: string; model: string; thinkingLevel?: string }
): Promise<{
  ok: boolean;
  provider?: string;
  providerLabel?: string;
  model: string;
  thinkingLevel?: string;
  latencyMs: number;
  reply: string;
}> {
  return requestJson(`/api/bots/${encodeURIComponent(botId)}/test-model`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchCurrentSession(): Promise<{ user: AuthUser | null }> {
  try {
    return await requestJson<{ user: AuthUser | null }>('/api/auth/session');
  } catch {
    return { user: null };
  }
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<{ user: AuthUser }> {
  return requestJson<{ user: AuthUser }>('/api/auth/signin', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function signUpWithEmail(
  email: string,
  password: string
): Promise<{ user: AuthUser | null; requiresEmailConfirmation: boolean }> {
  return requestJson<{
    user: AuthUser | null;
    requiresEmailConfirmation: boolean;
  }>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function signOutSession(): Promise<void> {
  await requestJson<{ ok: boolean }>('/api/auth/signout', { method: 'POST' }).catch(() => undefined);
}

export function fetchBots(): Promise<{ bots: BotListItem[] }> {
  return requestJson('/api/bots');
}

export function fetchBotWorkspace(botId: string): Promise<BotWorkspaceResponse> {
  return requestJson(`/api/bots/${encodeURIComponent(botId)}`);
}

export function createSampleBot(): Promise<{ bot: Chatbot }> {
  return requestJson('/api/bots/sample', { method: 'POST' });
}

export function createBot(payload: {
  name: string;
  websiteUrl: string;
  description?: string;
  autoCrawl?: boolean;
  maxPages?: number;
}): Promise<{ bot: Chatbot; crawledCount: number; crawlWarnings: string[] }> {
  return requestJson('/api/bots', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateBot(
  botId: string,
  payload: Partial<{
    name: string;
    websiteUrl: string;
    description: string;
    promptConfig: Partial<PromptConfig>;
    widgetConfig: Partial<WidgetConfig>;
  }>
): Promise<{ bot: Chatbot }> {
  return requestJson(`/api/bots/${encodeURIComponent(botId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteBot(botId: string): Promise<{ ok: boolean }> {
  return requestJson(`/api/bots/${encodeURIComponent(botId)}`, {
    method: 'DELETE',
  });
}

export function crawlBotWebsite(
  botId: string,
  payload: { url: string; maxPages: number }
): Promise<{
  bot: Chatbot;
  addedSources: KnowledgeSource[];
  warnings: string[];
  sources: KnowledgeSource[];
}> {
  return requestJson(`/api/bots/${encodeURIComponent(botId)}/crawl`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function addKnowledgeSource(
  botId: string,
  payload: {
    type: Exclude<SourceType, 'website'>;
    title: string;
    question?: string;
    content: string;
  }
): Promise<{
  source: KnowledgeSource;
  bot: Chatbot;
  sources: KnowledgeSource[];
}> {
  return requestJson(`/api/bots/${encodeURIComponent(botId)}/sources`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteKnowledgeSource(
  botId: string,
  sourceId: string
): Promise<{ ok: boolean; sources: KnowledgeSource[] }> {
  return requestJson(
    `/api/bots/${encodeURIComponent(botId)}/sources/${encodeURIComponent(sourceId)}`,
    { method: 'DELETE' }
  );
}

export function updateSessionStatus(
  botId: string,
  sessionId: string,
  status: SessionStatus
): Promise<{ session: ChatSession; analytics: AnalyticsSummary }> {
  return requestJson(
    `/api/bots/${encodeURIComponent(botId)}/sessions/${encodeURIComponent(sessionId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }
  );
}

export function updateLeadStatus(
  botId: string,
  leadId: string,
  status: LeadStatus
): Promise<{ lead: LeadRecord; leads: LeadRecord[] }> {
  return requestJson(
    `/api/bots/${encodeURIComponent(botId)}/leads/${encodeURIComponent(leadId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }
  );
}

export function deleteLead(
  botId: string,
  leadId: string
): Promise<{ ok: boolean; leads: LeadRecord[] }> {
  return requestJson(
    `/api/bots/${encodeURIComponent(botId)}/leads/${encodeURIComponent(leadId)}`,
    { method: 'DELETE' }
  );
}

export function sendChatTestMessage(
  botId: string,
  payload: {
    sessionId?: string | null;
    message: string;
    pageUrl?: string;
    sourceChannel?: 'widget' | 'simulator';
  }
): Promise<{
  sessionId: string;
  reply: string;
  citations: ChatCitation[];
  suggestions?: ProductSuggestion[];
  needsFollowUp?: boolean;
  latencyMs: number;
  session: ChatSession;
}> {
  return requestJson(`/api/widget/${encodeURIComponent(botId)}/chat`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
