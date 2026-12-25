export type AiModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-helium'
  | 'gemini-3.5-flash-lite';

export type AiThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

export interface AiModelOption {
  id: AiModelId;
  label: string;
  tagline: string;
  description: string;
  speedLabel: string;
  supportedThinkingLevels: AiThinkingLevel[];
  defaultThinkingLevel: AiThinkingLevel;
}

export const DEFAULT_AI_MODEL: AiModelId = 'gemini-4-hydrogen';
export const DEFAULT_THINKING_LEVEL: AiThinkingLevel = 'low';

export const AI_MODEL_OPTIONS: readonly AiModelOption[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    tagline: 'Balanced default',
    description:
      'Recommended for most websites and Shopify stores. Strong accuracy on policies, FAQs, and multi-step customer questions.',
    speedLabel: 'Balanced',
    supportedThinkingLevels: ['low', 'medium', 'high'],
    defaultThinkingLevel: 'low',
  },
  {
    id: 'gemini-helium',
    label: 'Gemini Helium',
    tagline: 'Fast & versatile',
    description:
      'Quick responses for straightforward support Q&A, product lookup, and general website assistance.',
    speedLabel: 'Fast',
    supportedThinkingLevels: ['minimal', 'low', 'medium', 'high'],
    defaultThinkingLevel: 'low',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    tagline: 'Lowest latency',
    description:
      'Built for instant, high-volume chat widgets where ultra-fast replies matter most.',
    speedLabel: 'Instant',
    supportedThinkingLevels: ['minimal', 'low', 'medium', 'high'],
    defaultThinkingLevel: 'minimal',
  },
];

const MODEL_MAP = new Map<string, AiModelOption>(
  AI_MODEL_OPTIONS.map((option) => [option.id, option])
);

export function getModelOption(modelId?: string): AiModelOption {
  if (modelId && MODEL_MAP.has(modelId)) {
    return MODEL_MAP.get(modelId)!;
  }
  return MODEL_MAP.get(DEFAULT_AI_MODEL)!;
}

export function resolveBotModel(raw?: unknown): AiModelId {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (MODEL_MAP.has(trimmed)) {
      return trimmed as AiModelId;
    }
  }
  return DEFAULT_AI_MODEL;
}

export function resolveBotThinkingLevel(
  modelId: AiModelId,
  raw?: unknown
): AiThinkingLevel {
  const option = getModelOption(modelId);
  if (typeof raw === 'string') {
    const normalized = raw.trim().toLowerCase() as AiThinkingLevel;
    if (option.supportedThinkingLevels.includes(normalized)) {
      return normalized;
    }
  }
  return option.defaultThinkingLevel;
}
