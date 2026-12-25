import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type {
  ChatCitation,
  ChatMessage,
  Chatbot,
  KnowledgeSource,
  ProductSuggestion,
} from '../src/lib/types';
import { buildBotSystemPrompt, retrieveRelevantChunks } from '../src/lib/knowledge';
import { resolveBotModel, resolveBotThinkingLevel, type AiThinkingLevel } from '../src/lib/models';
import { extractProductSuggestions } from '../src/lib/widgetSecurity';

const THINKING_LEVEL_MAP: Record<AiThinkingLevel, ThinkingLevel> = {
  minimal: ThinkingLevel.MINIMAL,
  low: ThinkingLevel.LOW,
  medium: ThinkingLevel.MEDIUM,
  high: ThinkingLevel.HIGH,
};

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function formatGeminiError(error: unknown): string {
  const message =
    error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED|\b403\b/i.test(message)) {
    return 'Gemini API key was rejected. Check GEMINI_API_KEY in Settings → Secrets and restart the server.';
  }
  if (/RESOURCE_EXHAUSTED|\b429\b/i.test(message)) {
    return 'Gemini rate limit or quota exceeded. Wait a moment, switch to a faster model, or update your billing-enabled key in Settings → Secrets.';
  }
  if (/NOT_FOUND|\b404\b/i.test(message)) {
    return 'Selected Gemini model was not found or is unavailable for this server key. Try Gemini 4 Hydrogen or Gemini Helium.';
  }
  return message || 'Unable to reach the Gemini API right now.';
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function testModelConnection(args: {
  model?: string;
  thinkingLevel?: string;
}): Promise<{ model: string; thinkingLevel: AiThinkingLevel; latencyMs: number; reply: string }> {
  const startedAt = Date.now();
  const selectedModel = resolveBotModel(args.model);
  const selectedThinking = resolveBotThinkingLevel(selectedModel, args.thinkingLevel);
  const ai = getClient();
  const response = await ai.models.generateContent({
    model: selectedModel,
    contents: 'Reply with a short confirmation: Ready.',
    config: {
      thinkingConfig: {
        thinkingLevel: THINKING_LEVEL_MAP[selectedThinking],
      },
    },
  });
  const reply = (response.text ?? '').trim().slice(0, 120) || 'Ready.';
  return {
    model: selectedModel,
    thinkingLevel: selectedThinking,
    latencyMs: Math.max(1, Date.now() - startedAt),
    reply,
  };
}

export async function callGeminiRaw(args: {
  model?: string;
  thinkingLevel?: string;
  systemInstruction: string;
  history: ChatMessage[];
  userMessage: string;
}): Promise<string> {
  const selectedModel = resolveBotModel(args.model);
  const selectedThinking = resolveBotThinkingLevel(selectedModel, args.thinkingLevel);
  const recentHistory = args.history.slice(-10).map((msg) => ({
    role: msg.role === 'user' ? ('user' as const) : ('model' as const),
    parts: [{ text: msg.content }],
  }));
  const contents = [
    ...recentHistory,
    { role: 'user' as const, parts: [{ text: args.userMessage }] },
  ];
  const ai = getClient();
  const response = await ai.models.generateContent({
    model: selectedModel,
    contents,
    config: {
      systemInstruction: args.systemInstruction || undefined,
      thinkingConfig: {
        thinkingLevel: THINKING_LEVEL_MAP[selectedThinking],
      },
    },
  });
  const reply = (response.text ?? '').trim();
  if (!reply) {
    throw new Error('The AI model returned an empty response.');
  }
  return reply;
}

export async function generateBotReply(args: {
  bot: Chatbot;
  sources: KnowledgeSource[];
  history: ChatMessage[];
  userMessage: string;
}): Promise<{
  reply: string;
  citations: ChatCitation[];
  suggestions: ProductSuggestion[];
  latencyMs: number;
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

  const recentHistory = history.slice(-10).map((msg) => ({
    role: msg.role === 'user' ? ('user' as const) : ('model' as const),
    parts: [{ text: msg.content }],
  }));

  const contents = [
    ...recentHistory,
    {
      role: 'user' as const,
      parts: [{ text: userMessage }],
    },
  ];

  const selectedModel = resolveBotModel(bot.promptConfig.model);
  const selectedThinking = resolveBotThinkingLevel(
    selectedModel,
    bot.promptConfig.thinkingLevel
  );

  const ai = getClient();
  const response = await ai.models.generateContent({
    model: selectedModel,
    contents,
    config: {
      systemInstruction,
      thinkingConfig: {
        thinkingLevel: THINKING_LEVEL_MAP[selectedThinking],
      },
    },
  });

  const reply = (response.text ?? '').trim();
  if (!reply) {
    throw new Error('The AI model returned an empty response.');
  }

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
  };
}
