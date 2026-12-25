import type { AiModelId, AiThinkingLevel } from './models';
import type { ProviderChainEntry } from './providers';

export type { AiModelId, AiThinkingLevel, ProviderChainEntry };

export type TonePreset =
  | 'professional'
  | 'friendly'
  | 'concise'
  | 'playful'
  | 'technical';

export type ResponseLength = 'concise' | 'balanced' | 'detailed';

export type BotLanguage = 'auto' | 'en' | 'ar';

export type SourceType = 'website' | 'faq' | 'text' | 'file';

export type SourceStatus = 'trained' | 'crawling' | 'error';

export type SessionStatus = 'resolved' | 'needs_review' | 'escalated';

export type LeadStatus = 'new' | 'contacted' | 'closed';

export type FeedbackRating = 'positive' | 'negative' | null;

export interface KnowledgeChunk {
  id: string;
  sourceId: string;
  sourceTitle: string;
  sourceUrl?: string;
  content: string;
  wordCount: number;
}

export interface KnowledgeSource {
  id: string;
  botId: string;
  type: SourceType;
  title: string;
  url?: string;
  question?: string;
  content: string;
  wordCount: number;
  chunkCount: number;
  status: SourceStatus;
  errorMessage?: string;
  updatedAt: string;
}

export interface PromptConfig {
  tone: TonePreset;
  warmth: number; // 1 to 5
  formality: number; // 1 to 5
  responseLength: ResponseLength;
  customSystemPrompt: string;
  fallbackBehavior: 'strict_handoff' | 'helpful_caution';
  handoffEmail: string;
  includeCitations: boolean;
  model?: AiModelId;
  thinkingLevel?: AiThinkingLevel;
  language?: BotLanguage;
  providerChain?: ProviderChainEntry[];
}

export interface WidgetConfig {
  accentColor: string;
  position: 'bottom-right' | 'bottom-left';
  bottomOffset?: number;
  avoidCornerOverlap?: boolean;
  launcherStyle?: 'pill' | 'icon';
  launcherLogoUrl?: string;
  launcherLabel: string;
  greeting: string;
  placeholder: string;
  starterQuestions: string[];
  allowedDomains: string[];
  collectFeedback: boolean;
  enableLeadCapture?: boolean;
  leadPromptText?: string;
}

export interface Chatbot {
  id: string;
  ownerId?: string;
  name: string;
  websiteUrl: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  lastTrainedAt: string | null;
  promptConfig: PromptConfig;
  widgetConfig: WidgetConfig;
}

export interface ChatCitation {
  sourceId: string;
  sourceTitle: string;
  sourceUrl?: string;
}

export interface ProductSuggestion {
  title: string;
  url: string;
  price?: string;
}

export interface LeadRecord {
  id: string;
  botId: string;
  sessionId?: string | null;
  name: string;
  email: string;
  phone?: string;
  note?: string;
  pageUrl: string;
  status: LeadStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  latencyMs?: number;
  citations?: ChatCitation[];
  suggestions?: ProductSuggestion[];
}

export interface ChatSession {
  id: string;
  botId: string;
  visitorLabel: string;
  pageUrl: string;
  sourceChannel: 'widget' | 'simulator';
  status: SessionStatus;
  feedback: FeedbackRating;
  startedAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface DailyMetricBucket {
  date: string; // YYYY-MM-DD
  label: string; // e.g. Dec 04
  conversations: number;
  resolved: number;
  messages: number;
}

export interface TopQuestionItem {
  question: string;
  count: number;
  lastAskedAt: string;
}

export interface AnalyticsSummary {
  totalConversations: number;
  totalMessages: number;
  resolutionRate: number;
  positiveFeedbackRate: number | null;
  feedbackCount: number;
  avgLatencyMs: number;
  needsReviewCount: number;
  escalatedCount: number;
  dailySeries: DailyMetricBucket[];
  topQuestions: TopQuestionItem[];
}
