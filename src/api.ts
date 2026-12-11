import { clearAccessToken, getAccessToken, setAccessToken, type AuthUser } from './lib/authSession';
import type {
  AnalyticsSummary,
  Chatbot,
  ChatCitation,
  ChatSession,
  KnowledgeSource,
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
  analytics: AnalyticsSummary;
}

async function requestJson<T>(
  url: string,
  init?: RequestInit & { skipAuth?: boolean }
): Promise<T> {
  const token = init?.skipAuth ? null : getAccessToken();
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<{ user: AuthUser }> {
  const res = await requestJson<{ accessToken: string; user: AuthUser }>('/api/auth/signin', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify({ email, password }),
  });
  setAccessToken(res.accessToken);
  return { user: res.user };
}

export async function signUpWithEmail(
  email: string,
  password: string
): Promise<{ user: AuthUser | null; requiresEmailConfirmation: boolean }> {
  const res = await requestJson<{
    accessToken: string | null;
    user: AuthUser | null;
    requiresEmailConfirmation: boolean;
  }>('/api/auth/signup', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify({ email, password }),
  });
  if (res.accessToken) {
    setAccessToken(res.accessToken);
  }
  return {
    user: res.user,
    requiresEmailConfirmation: res.requiresEmailConfirmation,
  };
}

export function signOutSession(): void {
  clearAccessToken();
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
  latencyMs: number;
  session: ChatSession;
}> {
  return requestJson(`/api/widget/${encodeURIComponent(botId)}/chat`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
