import type { BotLanguage, PromptConfig, ResponseLength, TonePreset, WidgetConfig } from './types';
import { resolveBotModel, resolveBotThinkingLevel } from './models';
import { sanitizeProviderChain } from './providers';

const VALID_TONES: ReadonlySet<TonePreset> = new Set([
  'professional',
  'friendly',
  'concise',
  'playful',
  'technical',
]);

const VALID_LENGTHS: ReadonlySet<ResponseLength> = new Set([
  'concise',
  'balanced',
  'detailed',
]);

const VALID_FALLBACKS: ReadonlySet<PromptConfig['fallbackBehavior']> = new Set([
  'strict_handoff',
  'helpful_caution',
]);

const VALID_LANGUAGES: ReadonlySet<BotLanguage> = new Set(['auto', 'en', 'ar']);

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function sanitizeAccentColor(value: unknown, fallback = '#DC2626'): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : fallback;
}

export function toSafeHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeDomainList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const cleaned = item
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '')
      .slice(0, 120);
    if (!cleaned || !/^[a-z0-9.-]+(?::\d{1,5})?$/.test(cleaned)) continue;
    if (!seen.has(cleaned)) {
      seen.add(cleaned);
      out.push(cleaned);
    }
    if (out.length >= 20) break;
  }
  return out;
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function sanitizePromptConfigPatch(
  prev: PromptConfig,
  rawPatch: unknown
): PromptConfig {
  if (!rawPatch || typeof rawPatch !== 'object') return prev;
  const patch = rawPatch as Record<string, unknown>;

  const tone =
    typeof patch.tone === 'string' && VALID_TONES.has(patch.tone as TonePreset)
      ? (patch.tone as TonePreset)
      : prev.tone;

  const responseLength =
    typeof patch.responseLength === 'string' &&
    VALID_LENGTHS.has(patch.responseLength as ResponseLength)
      ? (patch.responseLength as ResponseLength)
      : prev.responseLength;

  const fallbackBehavior =
    typeof patch.fallbackBehavior === 'string' &&
    VALID_FALLBACKS.has(patch.fallbackBehavior as PromptConfig['fallbackBehavior'])
      ? (patch.fallbackBehavior as PromptConfig['fallbackBehavior'])
      : prev.fallbackBehavior;

  const handoffEmail =
    typeof patch.handoffEmail === 'string'
      ? patch.handoffEmail.trim().slice(0, 160)
      : prev.handoffEmail;

  const model = resolveBotModel(patch.model ?? prev.model);
  const thinkingLevel = resolveBotThinkingLevel(
    model,
    patch.thinkingLevel ?? prev.thinkingLevel
  );

  const language: BotLanguage =
    typeof patch.language === 'string' && VALID_LANGUAGES.has(patch.language as BotLanguage)
      ? (patch.language as BotLanguage)
      : prev.language && VALID_LANGUAGES.has(prev.language)
        ? prev.language
        : 'auto';

  const providerChain = sanitizeProviderChain(
    patch.providerChain ?? prev.providerChain,
    model,
    thinkingLevel
  );

  return {
    tone,
    warmth: clampNumber(patch.warmth, 1, 5, prev.warmth),
    formality: clampNumber(patch.formality, 1, 5, prev.formality),
    responseLength,
    customSystemPrompt:
      typeof patch.customSystemPrompt === 'string'
        ? patch.customSystemPrompt.slice(0, 4000)
        : prev.customSystemPrompt,
    fallbackBehavior,
    handoffEmail,
    includeCitations:
      typeof patch.includeCitations === 'boolean'
        ? patch.includeCitations
        : prev.includeCitations,
    model,
    thinkingLevel,
    language,
    providerChain,
  };
}

export function sanitizeWidgetConfigPatch(
  prev: WidgetConfig,
  rawPatch: unknown
): WidgetConfig {
  if (!rawPatch || typeof rawPatch !== 'object') return prev;
  const patch = rawPatch as Record<string, unknown>;

  const position: WidgetConfig['position'] =
    patch.position === 'bottom-left' || patch.position === 'bottom-right'
      ? patch.position
      : prev.position;

  const starterQuestions = Array.isArray(patch.starterQuestions)
    ? patch.starterQuestions
        .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
        .map((q) => q.trim().slice(0, 120))
        .slice(0, 4)
    : prev.starterQuestions;

  const allowedDomains = Array.isArray(patch.allowedDomains)
    ? sanitizeDomainList(patch.allowedDomains)
    : prev.allowedDomains;

  const launcherStyle: WidgetConfig['launcherStyle'] =
    patch.launcherStyle === 'icon' || patch.launcherStyle === 'pill'
      ? patch.launcherStyle
      : prev.launcherStyle ?? 'icon';

  const rawLogoUrl =
    typeof patch.launcherLogoUrl === 'string' ? patch.launcherLogoUrl.trim() : undefined;
  const launcherLogoUrl =
    rawLogoUrl === ''
      ? ''
      : rawLogoUrl !== undefined
        ? toSafeHttpUrl(rawLogoUrl) ??
          (rawLogoUrl.startsWith('/') && !rawLogoUrl.startsWith('//') ? rawLogoUrl.slice(0, 300) : prev.launcherLogoUrl)
        : prev.launcherLogoUrl;

  return {
    accentColor: sanitizeAccentColor(patch.accentColor, prev.accentColor),
    position,
    bottomOffset: clampNumber(patch.bottomOffset, 12, 240, prev.bottomOffset ?? 20),
    avoidCornerOverlap:
      typeof patch.avoidCornerOverlap === 'boolean'
        ? patch.avoidCornerOverlap
        : prev.avoidCornerOverlap ?? true,
    launcherStyle,
    launcherLogoUrl,
    launcherLabel:
      typeof patch.launcherLabel === 'string' && patch.launcherLabel.trim()
        ? patch.launcherLabel.trim().slice(0, 40)
        : prev.launcherLabel,
    greeting:
      typeof patch.greeting === 'string' && patch.greeting.trim()
        ? patch.greeting.trim().slice(0, 400)
        : prev.greeting,
    placeholder:
      typeof patch.placeholder === 'string' && patch.placeholder.trim()
        ? patch.placeholder.trim().slice(0, 100)
        : prev.placeholder,
    starterQuestions,
    allowedDomains,
    collectFeedback:
      typeof patch.collectFeedback === 'boolean'
        ? patch.collectFeedback
        : prev.collectFeedback,
    enableLeadCapture:
      typeof patch.enableLeadCapture === 'boolean'
        ? patch.enableLeadCapture
        : prev.enableLeadCapture ?? true,
    leadPromptText:
      typeof patch.leadPromptText === 'string' && patch.leadPromptText.trim()
        ? patch.leadPromptText.trim().slice(0, 160)
        : prev.leadPromptText ?? 'Want our team to follow up? Leave your name and email.',
  };
}
