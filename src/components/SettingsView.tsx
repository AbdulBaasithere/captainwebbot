import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Check,
  Cpu,
  Globe,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  fetchProvidersStatus,
  fetchServerHealth,
  resetProviderCooldowns,
  testBotModel,
  type ServerHealthResponse,
} from '../api';
import {
  getModelOption,
  resolveBotModel,
  resolveBotThinkingLevel,
  type AiThinkingLevel,
} from '../lib/models';
import {
  AI_PROVIDER_DEFINITIONS,
  getProviderDefinition,
  resolveProviderModel,
  sanitizeProviderChain,
  type AiProviderId,
  type ProviderChainEntry,
  type ProviderStatusInfo,
} from '../lib/providers';
import type { BotLanguage, Chatbot, PromptConfig } from '../lib/types';

interface SettingsViewProps {
  bot: Chatbot | null;
  onSaveModelSettings: (promptConfig: PromptConfig) => Promise<void>;
}

const THINKING_LEVEL_LABELS: Record<AiThinkingLevel, string> = {
  minimal: 'Minimal (fastest)',
  low: 'Low (quick chat)',
  medium: 'Medium (balanced)',
  high: 'High (deepest)',
};

const BOT_LANGUAGE_OPTIONS: ReadonlyArray<{
  id: BotLanguage;
  label: string;
  nativeLabel: string;
  description: string;
}> = [
  {
    id: 'auto',
    label: 'Match Visitor',
    nativeLabel: 'Auto',
    description: 'Automatically replies in whatever language the visitor writes.',
  },
  {
    id: 'ar',
    label: 'Arabic',
    nativeLabel: 'العربية · RTL',
    description: 'Always replies in Arabic and switches the chat widget to right-to-left with Arabic labels.',
  },
  {
    id: 'en',
    label: 'English',
    nativeLabel: 'LTR',
    description: 'Always replies in English with standard left-to-right chat layout.',
  },
];

function resolveBotLanguage(raw?: BotLanguage): BotLanguage {
  return raw === 'ar' || raw === 'en' ? raw : 'auto';
}

function makeChainEntryId(provider: AiProviderId): string {
  return `prov_${provider}_${Math.random().toString(36).slice(2, 7)}`;
}

export function SettingsView({ bot, onSaveModelSettings }: SettingsViewProps) {
  const initialChain = useMemo(
    () =>
      sanitizeProviderChain(
        bot?.promptConfig.providerChain,
        bot?.promptConfig.model,
        bot?.promptConfig.thinkingLevel
      ),
    [bot?.promptConfig.providerChain, bot?.promptConfig.model, bot?.promptConfig.thinkingLevel]
  );

  const [chain, setChain] = useState<ProviderChainEntry[]>(initialChain);
  const [language, setLanguage] = useState<BotLanguage>(
    resolveBotLanguage(bot?.promptConfig.language)
  );

  const [addProviderId, setAddProviderId] = useState<AiProviderId>('openai');
  const [addModelId, setAddModelId] = useState<string>('gpt-4o-mini');

  const [saving, setSaving] = useState(false);
  const [testingEntryId, setTestingEntryId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    entryId: string;
    label: string;
    model: string;
    latencyMs: number;
    reply: string;
  } | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [health, setHealth] = useState<ServerHealthResponse | null>(null);
  const [providerStatuses, setProviderStatuses] = useState<ProviderStatusInfo[]>([]);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [resettingCooldowns, setResettingCooldowns] = useState(false);

  useEffect(() => {
    setChain(initialChain);
    setLanguage(resolveBotLanguage(bot?.promptConfig.language));
    setTestResult(null);
    setSavedNotice(null);
    setErrorMsg(null);
  }, [bot?.id, initialChain, bot?.promptConfig.language]);

  async function loadStatus() {
    setLoadingStatus(true);
    try {
      const [h, ps] = await Promise.all([
        fetchServerHealth(),
        fetchProvidersStatus().catch(() => ({ providers: [] })),
      ]);
      setHealth(h);
      setProviderStatuses(ps.providers);
    } finally {
      setLoadingStatus(false);
    }
  }

  useEffect(() => {
    loadStatus();
  }, []);

  const statusByProvider = useMemo(() => {
    const map = new Map<AiProviderId, ProviderStatusInfo>();
    for (const s of providerStatuses) map.set(s.id, s);
    return map;
  }, [providerStatuses]);

  const addProviderDef = getProviderDefinition(addProviderId) ?? AI_PROVIDER_DEFINITIONS[0];

  function handleChangeAddProvider(nextId: AiProviderId) {
    setAddProviderId(nextId);
    const def = getProviderDefinition(nextId);
    if (def) setAddModelId(def.defaultModel);
  }

  function handleAddProvider() {
    if (chain.length >= 8) {
      setErrorMsg('You can add up to 8 providers in the automatic failover chain.');
      return;
    }
    const def = getProviderDefinition(addProviderId);
    if (!def) return;
    const safeModel = resolveProviderModel(def.id, addModelId);
    const newEntry: ProviderChainEntry = {
      id: makeChainEntryId(def.id),
      provider: def.id,
      model: safeModel,
      enabled: true,
      ...(def.id === 'gemini'
        ? { thinkingLevel: resolveBotThinkingLevel(resolveBotModel(safeModel), 'low') }
        : {}),
    };
    setChain((prev) => [...prev, newEntry]);
    setSavedNotice(null);
    setErrorMsg(null);
  }

  function handleMove(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= chain.length) return;
    setChain((prev) => {
      const copy = prev.slice();
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
    setSavedNotice(null);
  }

  function handleUpdateEntry(
    entryId: string,
    patch: Partial<Pick<ProviderChainEntry, 'model' | 'enabled' | 'thinkingLevel'>>
  ) {
    setChain((prev) =>
      prev.map((item) => {
        if (item.id !== entryId) return item;
        const nextModel = patch.model
          ? resolveProviderModel(item.provider, patch.model)
          : item.model;
        const nextThinking =
          item.provider === 'gemini'
            ? resolveBotThinkingLevel(
                resolveBotModel(nextModel),
                patch.thinkingLevel ?? item.thinkingLevel
              )
            : undefined;
        return {
          ...item,
          model: nextModel,
          enabled: typeof patch.enabled === 'boolean' ? patch.enabled : item.enabled,
          ...(item.provider === 'gemini' ? { thinkingLevel: nextThinking } : {}),
        };
      })
    );
    setSavedNotice(null);
    setTestResult(null);
  }

  function handleRemoveEntry(entryId: string) {
    if (chain.length <= 1) return;
    setChain((prev) => prev.filter((item) => item.id !== entryId));
    setSavedNotice(null);
  }

  async function handleTestEntry(entry: ProviderChainEntry) {
    if (!bot || testingEntryId) return;
    setTestingEntryId(entry.id);
    setTestResult(null);
    setErrorMsg(null);
    try {
      const result = await testBotModel(bot.id, {
        provider: entry.provider,
        model: entry.model,
        thinkingLevel: entry.thinkingLevel,
      });
      setTestResult({
        entryId: entry.id,
        label: result.providerLabel || entry.provider,
        model: result.model,
        latencyMs: result.latencyMs,
        reply: result.reply,
      });
      await loadStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Provider test failed.');
      await loadStatus();
    } finally {
      setTestingEntryId(null);
    }
  }

  async function handleResetCooldowns() {
    setResettingCooldowns(true);
    setErrorMsg(null);
    try {
      const res = await resetProviderCooldowns();
      setProviderStatuses(res.providers);
      setSavedNotice('Cleared all provider cooldowns. Primary priority order is active again.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reset cooldowns.');
    } finally {
      setResettingCooldowns(false);
    }
  }

  async function handleSave() {
    if (!bot || saving) return;
    const enabledCount = chain.filter((c) => c.enabled).length;
    if (enabledCount === 0) {
      setErrorMsg('Keep at least one AI provider enabled in the failover chain.');
      return;
    }

    setSaving(true);
    setSavedNotice(null);
    setErrorMsg(null);
    try {
      const primaryGemini = chain.find((c) => c.provider === 'gemini');
      const syncModel = resolveBotModel(primaryGemini?.model ?? bot.promptConfig.model);
      const syncThinking = resolveBotThinkingLevel(
        syncModel,
        primaryGemini?.thinkingLevel ?? bot.promptConfig.thinkingLevel
      );
      await onSaveModelSettings({
        ...bot.promptConfig,
        model: syncModel,
        thinkingLevel: syncThinking,
        language,
        providerChain: chain,
      });
      const langLabel =
        language === 'ar' ? 'Arabic' : language === 'en' ? 'English' : 'Match Visitor';
      setSavedNotice(
        `Saved ${enabledCount} active provider(s) and language (${langLabel}) for "${bot.name}".`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save AI settings.');
    } finally {
      setSaving(false);
    }
  }

  const savedLanguage = resolveBotLanguage(bot?.promptConfig.language);
  const isDirty =
    Boolean(bot) &&
    (JSON.stringify(chain) !== JSON.stringify(initialChain) || language !== savedLanguage);

  const anyCooldown = providerStatuses.some((p) => p.onCooldown);

  return (
    <div className="space-y-6 max-w-4xl">
      {/* AI Providers & Automatic Failover Chain */}
      <section className="bg-white border border-neutral-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-neutral-100 pb-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-neutral-950">
              <Cpu className="w-4 h-4 text-red-600" aria-hidden="true" />
              <h2 className="text-base font-semibold">AI Providers & Automatic Failover</h2>
            </div>
            <p className="text-sm text-neutral-500">
              {bot
                ? `Add multiple providers for "${bot.name}". When #1 hits a rate limit or runs out of credits, the server automatically switches to #2, then #3, and resumes once limits reset.`
                : 'Select or create a chat agent to configure automatic AI failover.'}
            </p>
          </div>
          {bot && (
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !isDirty}
              className="px-4 py-2 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {saving ? 'Saving...' : isDirty ? 'Save Changes' : 'Saved'}
            </button>
          )}
        </div>

        {savedNotice && (
          <div className="px-3.5 py-2.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{savedNotice}</span>
          </div>
        )}

        {testResult && (
          <div className="px-3.5 py-2.5 text-xs text-neutral-900 bg-neutral-100 border border-neutral-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>{testResult.label}</strong> ({testResult.model}) responded cleanly:{' '}
              {testResult.reply}
            </span>
            <span className="font-mono tabular-nums text-neutral-600">
              {testResult.latencyMs} ms
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="px-3.5 py-2.5 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg">
            {errorMsg}
          </div>
        )}

        {/* Ordered Failover Chain List */}
        <div className="space-y-3">
          {chain.map((entry, idx) => {
            const def = getProviderDefinition(entry.provider);
            const status = statusByProvider.get(entry.provider);
            const isGemini = entry.provider === 'gemini';
            const geminiOpt = isGemini ? getModelOption(entry.model) : null;

            return (
              <div
                key={entry.id}
                className={`p-4 rounded-xl border transition-colors ${
                  entry.enabled
                    ? 'border-neutral-200 bg-white'
                    : 'border-neutral-200 bg-neutral-50 opacity-70'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-neutral-950 text-white text-xs font-mono font-semibold flex items-center justify-center shrink-0">
                      #{idx + 1}
                    </span>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-neutral-950">
                          {def?.label ?? entry.provider}
                        </span>
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded border whitespace-nowrap ${
                            !status
                              ? 'bg-neutral-100 text-neutral-500 border-neutral-200'
                              : status.onCooldown
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : status.configured
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-neutral-100 text-neutral-600 border-neutral-200'
                          }`}
                        >
                          {!status
                            ? 'Checking'
                            : status.onCooldown
                              ? `Cooldown (${status.cooldownRemainingSeconds}s)`
                              : status.configured
                                ? 'Ready'
                                : `Set ${def?.envVar ?? 'key'}`}
                        </span>
                        {idx === 0 && entry.enabled && (
                          <span className="text-[11px] font-medium text-red-700">Primary</span>
                        )}
                        {idx > 0 && entry.enabled && (
                          <span className="text-[11px] text-neutral-500">
                            Fallback {idx}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-neutral-500 mt-0.5">
                        {def?.envVar}
                      </div>
                    </div>
                  </div>

                  {/* Per-row Model + Reasoning + Controls */}
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Model for ${def?.label ?? entry.provider}`}
                      value={entry.model}
                      disabled={!bot}
                      onChange={(e) => handleUpdateEntry(entry.id, { model: e.target.value })}
                      className="px-2.5 py-1.5 text-xs font-medium bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-900 focus:outline-none focus:ring-2 focus:ring-red-600"
                    >
                      {(def?.models ?? []).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label} ({m.speedLabel})
                        </option>
                      ))}
                    </select>

                    {isGemini && geminiOpt && (
                      <select
                        aria-label="Gemini reasoning depth"
                        value={resolveBotThinkingLevel(resolveBotModel(entry.model), entry.thinkingLevel)}
                        disabled={!bot}
                        onChange={(e) =>
                          handleUpdateEntry(entry.id, {
                            thinkingLevel: e.target.value as AiThinkingLevel,
                          })
                        }
                        className="px-2.5 py-1.5 text-xs font-medium bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-900 focus:outline-none focus:ring-2 focus:ring-red-600"
                      >
                        {geminiOpt.supportedThinkingLevels.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {THINKING_LEVEL_LABELS[lvl]}
                          </option>
                        ))}
                      </select>
                    )}

                    <label className="inline-flex items-center gap-1.5 text-xs text-neutral-700 px-2 py-1 border border-neutral-200 rounded-lg cursor-pointer select-none bg-neutral-50">
                      <input
                        type="checkbox"
                        checked={entry.enabled}
                        disabled={!bot}
                        onChange={(e) =>
                          handleUpdateEntry(entry.id, { enabled: e.target.checked })
                        }
                        className="accent-red-600"
                      />
                      Active
                    </label>

                    <button
                      type="button"
                      disabled={!bot || testingEntryId !== null}
                      onClick={() => handleTestEntry(entry)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-neutral-800 border border-neutral-200 rounded-lg hover:bg-neutral-50 disabled:opacity-50"
                    >
                      <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                      {testingEntryId === entry.id ? 'Testing...' : 'Test'}
                    </button>

                    <div className="inline-flex items-center border border-neutral-200 rounded-lg overflow-hidden">
                      <button
                        type="button"
                        disabled={!bot || idx === 0}
                        onClick={() => handleMove(idx, -1)}
                        aria-label={`Move ${def?.label ?? entry.provider} up`}
                        className="p-1.5 text-neutral-600 hover:bg-neutral-100 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={!bot || idx === chain.length - 1}
                        onClick={() => handleMove(idx, 1)}
                        aria-label={`Move ${def?.label ?? entry.provider} down`}
                        className="p-1.5 text-neutral-600 hover:bg-neutral-100 border-l border-neutral-200 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={!bot || chain.length <= 1}
                      onClick={() => handleRemoveEntry(entry.id)}
                      aria-label={`Remove ${def?.label ?? entry.provider}`}
                      className="p-1.5 text-neutral-400 hover:text-red-600 border border-neutral-200 rounded-lg disabled:opacity-30"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add AI Provider Bar */}
        <div className="p-4 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 space-y-3">
          <div className="text-xs font-semibold text-neutral-900">
            Add Backup AI Provider to Failover Chain
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <select
              aria-label="Choose AI provider to add"
              value={addProviderId}
              disabled={!bot}
              onChange={(e) => handleChangeAddProvider(e.target.value as AiProviderId)}
              className="flex-1 px-3 py-2 text-xs font-medium bg-white border border-neutral-300 rounded-lg text-neutral-900 focus:outline-none focus:ring-2 focus:ring-red-600"
            >
              {AI_PROVIDER_DEFINITIONS.map((def) => {
                const st = statusByProvider.get(def.id);
                const suffix = st?.configured ? ' — Key configured' : ` — Add ${def.envVar}`;
                return (
                  <option key={def.id} value={def.id}>
                    {def.label}
                    {suffix}
                  </option>
                );
              })}
            </select>

            <select
              aria-label="Choose model for new provider"
              value={addModelId}
              disabled={!bot}
              onChange={(e) => setAddModelId(e.target.value)}
              className="flex-1 px-3 py-2 text-xs font-medium bg-white border border-neutral-300 rounded-lg text-neutral-900 focus:outline-none focus:ring-2 focus:ring-red-600"
            >
              {addProviderDef.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} ({m.speedLabel})
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={!bot || chain.length >= 8}
              onClick={handleAddProvider}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-neutral-950 rounded-lg hover:bg-neutral-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add Provider
            </button>
          </div>
          <p className="text-[11px] text-neutral-500">
            {addProviderDef.description} Secret name:{' '}
            <code className="font-mono text-neutral-800">{addProviderDef.envVar}</code> in{' '}
            <strong>Settings &rarr; Secrets</strong>.
          </p>
        </div>

        {/* Bot Language */}
        <div className="space-y-2.5 pt-4 border-t border-neutral-100">
          <div>
            <div className="inline-flex items-center gap-2 text-neutral-950">
              <Globe className="w-4 h-4 text-red-600" aria-hidden="true" />
              <h3 className="text-sm font-semibold">Bot Language</h3>
            </div>
            <p className="text-xs text-neutral-500 mt-0.5">
              Set whether replies should stay in Arabic (with right-to-left widget layout), English, or match each visitor automatically.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {BOT_LANGUAGE_OPTIONS.map((opt) => {
              const active = language === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={!bot}
                  onClick={() => {
                    setLanguage(opt.id);
                    setSavedNotice(null);
                    setErrorMsg(null);
                  }}
                  aria-pressed={active}
                  className={`text-left p-3.5 rounded-xl border transition-colors disabled:opacity-60 ${
                    active
                      ? 'border-red-600 bg-red-50/40 ring-1 ring-red-600'
                      : 'border-neutral-200 bg-white hover:border-neutral-300 hover:bg-neutral-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-neutral-950">{opt.label}</span>
                    <span
                      className={`text-[11px] font-medium px-2 py-0.5 rounded border whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-red-600 text-white border-red-600'
                          : 'bg-neutral-100 text-neutral-700 border-neutral-200'
                      }`}
                    >
                      {opt.nativeLabel}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-600 mt-1.5 leading-relaxed">
                    {opt.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Server-Managed API Keys & Live Provider Status (Read-Only) */}
      <section className="bg-white border border-neutral-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-neutral-100 pb-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-neutral-950">
              <Lock className="w-4 h-4 text-neutral-700" aria-hidden="true" />
              <h2 className="text-base font-semibold">Provider Keys & Live Status</h2>
            </div>
            <p className="text-sm text-neutral-500">
              All provider API keys stay strictly on the backend server in <strong>Settings &rarr; Secrets</strong> and are never entered in the browser.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {anyCooldown && (
              <button
                type="button"
                onClick={handleResetCooldowns}
                disabled={resettingCooldowns}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 disabled:opacity-60 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                {resettingCooldowns ? 'Resetting...' : 'Reset Cooldowns'}
              </button>
            )}
            <button
              type="button"
              onClick={loadStatus}
              disabled={loadingStatus}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 border border-neutral-200 rounded-lg hover:bg-neutral-50 disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Refresh
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {AI_PROVIDER_DEFINITIONS.map((def) => {
            const st = statusByProvider.get(def.id);
            const badgeClass = loadingStatus
              ? 'bg-neutral-100 text-neutral-500 border-neutral-200'
              : st?.onCooldown
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : st?.configured
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-neutral-100 text-neutral-600 border-neutral-200';
            const badgeText = loadingStatus
              ? 'Checking...'
              : st?.onCooldown
                ? `Cooldown ${st.cooldownRemainingSeconds}s`
                : st?.configured
                  ? 'Configured'
                  : 'Not set';

            return (
              <div
                key={def.id}
                className="p-3.5 rounded-lg border border-neutral-200 bg-neutral-50 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-neutral-900 truncate">
                    {def.label}
                  </span>
                  <span
                    className={`text-[11px] font-medium px-2 py-0.5 rounded border whitespace-nowrap shrink-0 ${badgeClass}`}
                  >
                    {badgeText}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-neutral-500 truncate">
                  {def.envVar}
                </div>
                {st?.onCooldown && st.lastErrorSummary && (
                  <p className="text-[11px] text-amber-800 leading-snug">
                    {st.lastErrorSummary}
                  </p>
                )}
              </div>
            );
          })}

          <div className="p-3.5 rounded-lg border border-neutral-200 bg-neutral-50 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-neutral-900">
                Database & Auth
              </span>
              <span
                className={`text-[11px] font-medium px-2 py-0.5 rounded border whitespace-nowrap shrink-0 ${
                  loadingStatus
                    ? 'bg-neutral-100 text-neutral-500 border-neutral-200'
                    : health?.configured
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {loadingStatus
                  ? 'Checking...'
                  : health?.configured
                    ? 'Connected'
                    : 'Not configured'}
              </span>
            </div>
            <div className="text-[11px] font-mono text-neutral-500">Supabase Backend</div>
          </div>
        </div>
      </section>
    </div>
  );
}
