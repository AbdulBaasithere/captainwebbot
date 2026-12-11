import { useState, type FormEvent } from 'react';
import { Send, RotateCcw, Check, Sparkles } from 'lucide-react';
import type { Chatbot, ChatCitation, PromptConfig, ResponseLength, TonePreset } from '../lib/types';
import { sendChatTestMessage } from '../api';

interface PromptStudioViewProps {
  bot: Chatbot;
  onSavePrompt: (updates: {
    name: string;
    promptConfig: PromptConfig;
  }) => Promise<void>;
  onChatRecorded: () => void;
}

const TONE_OPTIONS: Array<{ id: TonePreset; label: string; hint: string }> = [
  { id: 'professional', label: 'Professional', hint: 'Clear, polished, business-ready' },
  { id: 'friendly', label: 'Friendly', hint: 'Warm, welcoming, conversational' },
  { id: 'concise', label: 'Concise', hint: 'Direct, brief, scannable' },
  { id: 'playful', label: 'Playful', hint: 'Upbeat, light, approachable' },
  { id: 'technical', label: 'Technical', hint: 'Exact specs, structured steps' },
];

const PROMPT_TEMPLATES: Array<{ label: string; prompt: string }> = [
  {
    label: 'Customer Support',
    prompt:
      'Focus on resolving customer questions quickly using verified site documentation. Summarize troubleshooting steps cleanly and offer human escalation when an account-specific check is required.',
  },
  {
    label: 'SaaS Onboarding',
    prompt:
      'Guide new visitors through plans, setup steps, and integration workflows. Encourage trying the starter tier or booking a quick walkthrough when they ask about enterprise features.',
  },
  {
    label: 'E-Commerce Concierge',
    prompt:
      'Help shoppers compare products, check shipping timelines, and understand return policies. Keep recommendations specific to what is in our catalog.',
  },
];

interface SimMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  latencyMs?: number;
  citations?: ChatCitation[];
  isError?: boolean;
}

export function PromptStudioView({
  bot,
  onSavePrompt,
  onChatRecorded,
}: PromptStudioViewProps) {
  const [botName, setBotName] = useState(bot.name);
  const [tone, setTone] = useState<TonePreset>(bot.promptConfig.tone);
  const [warmth, setWarmth] = useState<number>(bot.promptConfig.warmth);
  const [formality, setFormality] = useState<number>(bot.promptConfig.formality);
  const [responseLength, setResponseLength] = useState<ResponseLength>(
    bot.promptConfig.responseLength
  );
  const [customSystemPrompt, setCustomSystemPrompt] = useState(
    bot.promptConfig.customSystemPrompt
  );
  const [fallbackBehavior, setFallbackBehavior] = useState<
    'strict_handoff' | 'helpful_caution'
  >(bot.promptConfig.fallbackBehavior);
  const [handoffEmail, setHandoffEmail] = useState(bot.promptConfig.handoffEmail);
  const [includeCitations, setIncludeCitations] = useState(
    bot.promptConfig.includeCitations
  );

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Live Sandbox Simulator State
  const [simSessionId, setSimSessionId] = useState<string | null>(null);
  const [simMessages, setSimMessages] = useState<SimMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: bot.widgetConfig.greeting,
    },
  ]);
  const [simInput, setSimInput] = useState('');
  const [simLoading, setSimLoading] = useState(false);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSavedNotice(false);
    try {
      await onSavePrompt({
        name: botName,
        promptConfig: {
          tone,
          warmth,
          formality,
          responseLength,
          customSystemPrompt,
          fallbackBehavior,
          handoffEmail,
          includeCitations,
        },
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save prompt settings.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSimSend(textToSend: string) {
    const trimmed = textToSend.trim();
    if (!trimmed || simLoading) return;

    const userEntry: SimMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    setSimMessages((prev) => [...prev, userEntry]);
    setSimInput('');
    setSimLoading(true);

    try {
      const res = await sendChatTestMessage(bot.id, {
        sessionId: simSessionId,
        message: trimmed,
        pageUrl: bot.websiteUrl,
        sourceChannel: 'simulator',
      });
      setSimSessionId(res.sessionId);
      setSimMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          latencyMs: res.latencyMs,
          citations: res.citations,
        },
      ]);
      onChatRecorded();
    } catch (err) {
      setSimMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          content: err instanceof Error ? err.message : 'Failed to generate reply.',
          isError: true,
        },
      ]);
    } finally {
      setSimLoading(false);
    }
  }

  function handleResetSim() {
    setSimSessionId(null);
    setSimMessages([
      {
        id: 'welcome_reset',
        role: 'assistant',
        content: bot.widgetConfig.greeting,
      },
    ]);
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left: Prompt & Tone Configuration */}
      <form
        onSubmit={handleSave}
        className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900">
              Custom Prompts & Tone of Voice
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Shape how your chatbot speaks, handles edge cases, and cites your site content.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {savedNotice ? (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                Saved
              </>
            ) : saving ? (
              'Saving...'
            ) : (
              'Save Changes'
            )}
          </button>
        </div>

        {saveError && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
            {saveError}
          </div>
        )}

        {/* Bot Identity & Handoff */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prompt-bot-name" className="block text-xs font-medium text-slate-700 mb-1">
              Chatbot Display Name
            </label>
            <input
              id="prompt-bot-name"
              type="text"
              value={botName}
              onChange={(e) => setBotName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>
          <div>
            <label htmlFor="prompt-handoff-email" className="block text-xs font-medium text-slate-700 mb-1">
              Human Handoff Email
            </label>
            <input
              id="prompt-handoff-email"
              type="email"
              value={handoffEmail}
              onChange={(e) => setHandoffEmail(e.target.value)}
              placeholder="support@yourdomain.com"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>
        </div>

        {/* Tone Preset */}
        <div>
          <span className="block text-xs font-medium text-slate-700 mb-2">
            Tone of Voice
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {TONE_OPTIONS.map((option) => {
              const active = tone === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setTone(option.id)}
                  className={`p-3 text-left rounded-lg border transition-colors ${
                    active
                      ? 'border-red-600 bg-red-50/70 text-neutral-950'
                      : 'border-slate-200 hover:border-slate-300 text-slate-700'
                  }`}
                >
                  <div className="text-xs font-semibold">{option.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    {option.hint}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Warmth, Formality & Length */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              Warmth ({warmth}/5)
            </span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {[1, 2, 3, 4, 5].map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setWarmth(level)}
                  aria-label={`Set warmth to ${level}`}
                  className={`flex-1 py-1.5 text-xs font-mono rounded-md transition-colors ${
                    warmth === level
                      ? 'bg-white text-slate-900 shadow-sm font-semibold'
                      : 'text-slate-600'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              Formality ({formality}/5)
            </span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {[1, 2, 3, 4, 5].map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setFormality(level)}
                  aria-label={`Set formality to ${level}`}
                  className={`flex-1 py-1.5 text-xs font-mono rounded-md transition-colors ${
                    formality === level
                      ? 'bg-white text-slate-900 shadow-sm font-semibold'
                      : 'text-slate-600'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              Answer Length
            </span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['concise', 'balanced', 'detailed'] as const).map((len) => (
                <button
                  key={len}
                  type="button"
                  onClick={() => setResponseLength(len)}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                    responseLength === len
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  {len}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Custom System Prompt */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label htmlFor="custom-system-prompt" className="text-xs font-medium text-slate-700">
              Custom System Prompt
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {PROMPT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => setCustomSystemPrompt(tpl.prompt)}
                  className="text-[11px] font-medium text-red-600 hover:text-red-700 px-2 py-1 rounded bg-red-50 hover:bg-red-100 transition-colors"
                >
                  Use {tpl.label}
                </button>
              ))}
            </div>
          </div>
          <textarea
            id="custom-system-prompt"
            rows={5}
            value={customSystemPrompt}
            onChange={(e) => setCustomSystemPrompt(e.target.value)}
            placeholder="Add specific rules, brand guidelines, or escalation instructions..."
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600 leading-relaxed"
          />
        </div>

        {/* Fallback & Citations */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
          <div>
            <label htmlFor="fallback-behavior" className="block text-xs font-medium text-slate-700 mb-1">
              When Answer Is Missing from Knowledge Base
            </label>
            <select
              id="fallback-behavior"
              value={fallbackBehavior}
              onChange={(e) =>
                setFallbackBehavior(
                  e.target.value as 'strict_handoff' | 'helpful_caution'
                )
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-red-600"
            >
              <option value="strict_handoff">Strict — Admit gap & offer handoff</option>
              <option value="helpful_caution">Helpful — Guide cautiously & confirm</option>
            </select>
          </div>

          <div className="flex items-end">
            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer py-2">
              <input
                type="checkbox"
                checked={includeCitations}
                onChange={(e) => setIncludeCitations(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-red-600 focus:ring-red-600"
              />
              <span>Show cited knowledge sources in chat replies</span>
            </label>
          </div>
        </div>
      </form>

      {/* Right: Live Prompt & Tone Test Simulator */}
      <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden min-h-[560px]">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-red-600" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Live Test Sandbox
              </h3>
              <p className="text-xs text-slate-500">
                Save changes to test updated tone and prompt rules
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetSim}
            aria-label="Reset sandbox conversation"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 bg-white rounded-lg hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>

        <div className="flex-1 p-4 space-y-3 overflow-y-auto bg-slate-50/50">
          {simMessages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-red-600 text-white'
                    : msg.isError
                      ? 'bg-red-50 border border-red-200 text-red-800'
                      : 'bg-white border border-slate-200 text-slate-900'
                }`}
              >
                {msg.content}
                {msg.citations && msg.citations.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                    Sources: {msg.citations.map((c) => c.sourceTitle).join(' · ')}
                  </div>
                )}
              </div>
              {msg.latencyMs && (
                <span className="text-[11px] font-mono tabular-nums text-slate-400 mt-1">
                  {msg.latencyMs}ms
                </span>
              )}
            </div>
          ))}
          {simLoading && (
            <div className="flex items-start">
              <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-500">
                Generating response...
              </div>
            </div>
          )}
        </div>

        {/* Starter Question Chips */}
        {bot.widgetConfig.starterQuestions.length > 0 && (
          <div className="px-4 py-2.5 border-t border-slate-100 bg-white flex flex-wrap gap-1.5">
            {bot.widgetConfig.starterQuestions.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleSimSend(q)}
                disabled={simLoading}
                className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:border-red-600 hover:text-red-600 transition-colors text-left"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSimSend(simInput);
          }}
          className="p-3 border-t border-slate-200 bg-white flex gap-2"
        >
          <label htmlFor="sandbox-chat-input" className="sr-only">
            Test message input
          </label>
          <input
            id="sandbox-chat-input"
            type="text"
            value={simInput}
            onChange={(e) => setSimInput(e.target.value)}
            placeholder="Ask a test question..."
            className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
          />
          <button
            type="submit"
            disabled={simLoading || !simInput.trim()}
            aria-label="Send test message"
            className="inline-flex items-center justify-center px-3.5 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>
      </section>
    </div>
  );
}
