import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type {
  ChatCitation,
  ChatMessage,
  Chatbot,
  KnowledgeSource,
  ProductSuggestion,
} from '../src/lib/types';
import { buildBotSystemPrompt, retrieveRelevantChunks } from '../src/lib/knowledge';
import { extractProductSuggestions } from '../src/lib/widgetSecurity';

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

  const ai = getClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents,
    config: {
      systemInstruction,
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.LOW,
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
