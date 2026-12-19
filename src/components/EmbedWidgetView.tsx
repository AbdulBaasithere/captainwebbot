import { useState, type FormEvent } from 'react';
import { Check, Copy, ExternalLink, Plus, X, MessageCircle } from 'lucide-react';
import {
  buildEmbedSnippet,
  buildManualInitSnippet,
  buildShopifyThemeSnippet,
} from '../lib/snippet';
import { sanitizeAccentColor } from '../lib/validation';
import type { Chatbot, WidgetConfig } from '../lib/types';

interface EmbedWidgetViewProps {
  bot: Chatbot;
  onSaveWidget: (widgetConfig: WidgetConfig) => Promise<void>;
}

const ACCENT_PRESETS = ['#DC2626', '#0A0A0A', '#0F766E', '#2563EB', '#7C3AED', '#D97706'];

export function EmbedWidgetView({ bot, onSaveWidget }: EmbedWidgetViewProps) {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://your-app.example';

  const [snippetMode, setSnippetMode] = useState<'oneline' | 'shopify' | 'async'>('oneline');
  const [copied, setCopied] = useState(false);

  const [accentColor, setAccentColor] = useState(bot.widgetConfig.accentColor);
  const [position, setPosition] = useState<'bottom-right' | 'bottom-left'>(
    bot.widgetConfig.position
  );
  const [bottomOffset, setBottomOffset] = useState<number>(
    bot.widgetConfig.bottomOffset ?? 20
  );
  const [avoidCornerOverlap, setAvoidCornerOverlap] = useState<boolean>(
    bot.widgetConfig.avoidCornerOverlap ?? true
  );
  const [launcherStyle, setLauncherStyle] = useState<'pill' | 'icon'>(
    bot.widgetConfig.launcherStyle === 'pill' ? 'pill' : 'icon'
  );
  const [launcherLogoUrl, setLauncherLogoUrl] = useState(bot.widgetConfig.launcherLogoUrl ?? '');
  const [launcherLabel, setLauncherLabel] = useState(bot.widgetConfig.launcherLabel);
  const [greeting, setGreeting] = useState(bot.widgetConfig.greeting);
  const [placeholder, setPlaceholder] = useState(bot.widgetConfig.placeholder);
  const [starterQuestions, setStarterQuestions] = useState<string[]>(
    bot.widgetConfig.starterQuestions
  );
  const [newStarter, setNewStarter] = useState('');
  const [allowedDomainsText, setAllowedDomainsText] = useState(
    bot.widgetConfig.allowedDomains.join(', ')
  );
  const [collectFeedback, setCollectFeedback] = useState(bot.widgetConfig.collectFeedback);
  const [enableLeadCapture, setEnableLeadCapture] = useState(
    bot.widgetConfig.enableLeadCapture ?? true
  );
  const [leadPromptText, setLeadPromptText] = useState(
    bot.widgetConfig.leadPromptText ?? 'Want our team to follow up? Leave your name and email.'
  );

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(true);
  const [simulateCornerIcon, setSimulateCornerIcon] = useState(true);
  const safePreviewAccent = sanitizeAccentColor(accentColor, '#DC2626');

  const snippet =
    snippetMode === 'oneline'
      ? buildEmbedSnippet(origin, bot.id)
      : snippetMode === 'shopify'
        ? buildShopifyThemeSnippet(origin, bot.id)
        : buildManualInitSnippet(origin, bot.id);

  async function handleCopySnippet() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback if clipboard API blocked
      setCopied(false);
    }
  }

  function handleAddStarter() {
    const trimmed = newStarter.trim();
    if (!trimmed || starterQuestions.length >= 4) return;
    setStarterQuestions((prev) => [...prev, trimmed]);
    setNewStarter('');
  }

  function handleRemoveStarter(idx: number) {
    setStarterQuestions((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    setSaveError(null);
    try {
      const domains = allowedDomainsText
        .split(',')
        .map((d) => d.trim())
        .filter(Boolean);
      const validAccent = sanitizeAccentColor(accentColor, '#DC2626');
      setAccentColor(validAccent);
      await onSaveWidget({
        accentColor: validAccent,
        position,
        bottomOffset: Math.max(12, Math.min(240, Math.round(bottomOffset || 20))),
        avoidCornerOverlap,
        launcherStyle,
        launcherLogoUrl: launcherLogoUrl.trim(),
        launcherLabel: launcherLabel.trim() || 'Chat with us',
        greeting: greeting.trim() || 'Hi! How can I help?',
        placeholder: placeholder.trim() || 'Ask a question...',
        starterQuestions,
        allowedDomains: domains,
        collectFeedback,
        enableLeadCapture,
        leadPromptText:
          leadPromptText.trim() || 'Want our team to follow up? Leave your name and email.',
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save widget settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Embed Code Section */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Install JavaScript Snippet on Your Website
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Paste this single script tag before the closing <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">&lt;/body&gt;</code> tag of any HTML, React, Next.js, Shopify, or WordPress site.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setSnippetMode('oneline')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  snippetMode === 'oneline'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                One-Line Script
              </button>
              <button
                type="button"
                onClick={() => setSnippetMode('shopify')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  snippetMode === 'shopify'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Shopify
              </button>
              <button
                type="button"
                onClick={() => setSnippetMode('async')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  snippetMode === 'async'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Manual Loader
              </button>
            </div>
            <a
              href={`/demo-site?botId=${encodeURIComponent(bot.id)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Open Live Demo Page
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="mt-4 bg-slate-900 text-slate-100 rounded-xl overflow-hidden border border-slate-800">
          <div className="px-4 py-2.5 bg-slate-800/70 border-b border-slate-800 flex items-center justify-between gap-4">
            <span className="text-xs font-mono text-slate-300">
              {snippetMode === 'shopify' ? 'Shopify theme.liquid Tag' : 'HTML Embed Tag'}
            </span>
            <button
              type="button"
              onClick={handleCopySnippet}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-sans font-medium bg-white text-slate-900 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy Snippet
                </>
              )}
            </button>
          </div>
          <pre className="p-4 font-mono text-xs overflow-x-auto leading-relaxed">{snippet}</pre>
        </div>

        {snippetMode === 'shopify' && (
          <div className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 space-y-1.5">
            <div className="font-semibold text-slate-900">
              How to install on your Shopify store:
            </div>
            <p>
              1. In Shopify Admin, open <strong>Online Store → Themes → ... → Edit code</strong>.
            </p>
            <p>
              2. Under <strong>Layout</strong>, open <code className="font-mono bg-white px-1.5 py-0.5 border border-slate-200 rounded">theme.liquid</code> and paste the snippet right before <code className="font-mono bg-white px-1.5 py-0.5 border border-slate-200 rounded">&lt;/body&gt;</code>, then click <strong>Save</strong>.
            </p>
            <p className="text-slate-500">
              No-code alternative: in <strong>Themes → Customize</strong>, add a <strong>Custom Liquid</strong> block to your Footer section and paste the same snippet.
            </p>
          </div>
        )}
      </section>

      {/* Customization & Live Host Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <form
          onSubmit={handleSave}
          className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Widget Appearance & Starters
              </h3>
              <p className="text-sm text-slate-500 mt-0.5">
                Updates apply live to any site running your embed snippet
              </p>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {savedNotice ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  Saved
                </>
              ) : saving ? (
                'Saving...'
              ) : (
                'Save Widget'
              )}
            </button>
          </div>

          {saveError && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {saveError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Accent Color
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_PRESETS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Select color ${color}`}
                    onClick={() => setAccentColor(color)}
                    className={`w-7 h-7 shrink-0 rounded-full border-2 transition-transform ${
                      accentColor.toLowerCase() === color.toLowerCase()
                        ? 'border-slate-900 scale-110'
                        : 'border-transparent'
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
                <input
                  type="text"
                  aria-label="Custom hex color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="w-24 px-2 py-1 text-xs font-mono border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Screen Position
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setPosition('bottom-left')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    position === 'bottom-left'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Bottom Left
                </button>
                <button
                  type="button"
                  onClick={() => setPosition('bottom-right')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    position === 'bottom-right'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Bottom Right
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <label htmlFor="widget-bottom-offset" className="block text-xs font-medium text-slate-700 mb-1">
                Base Bottom Offset ({bottomOffset}px)
              </label>
              <input
                id="widget-bottom-offset"
                type="range"
                min={12}
                max={160}
                step={4}
                value={bottomOffset}
                onChange={(e) => setBottomOffset(Number(e.target.value))}
                className="w-full accent-red-600"
              />
            </div>
            <div>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer py-2">
                <input
                  type="checkbox"
                  checked={avoidCornerOverlap}
                  onChange={(e) => setAvoidCornerOverlap(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-red-600"
                />
                <span>Auto-stack above WhatsApp / corner icons</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Launcher Style
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setLauncherStyle('icon')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    launcherStyle === 'icon'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Icon + Logo
                </button>
                <button
                  type="button"
                  onClick={() => setLauncherStyle('pill')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    launcherStyle === 'pill'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Text Pill
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="widget-logo-url" className="block text-xs font-medium text-slate-700 mb-1">
                Launcher Logo URL (optional)
              </label>
              <input
                id="widget-logo-url"
                type="text"
                value={launcherLogoUrl}
                onChange={(e) => setLauncherLogoUrl(e.target.value)}
                placeholder="Defaults to CAPTAIN logo"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="widget-launcher-label" className="block text-xs font-medium text-slate-700 mb-1">
                Launcher Button Label
              </label>
              <input
                id="widget-launcher-label"
                type="text"
                value={launcherLabel}
                onChange={(e) => setLauncherLabel(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>
            <div>
              <label htmlFor="widget-placeholder" className="block text-xs font-medium text-slate-700 mb-1">
                Input Placeholder
              </label>
              <input
                id="widget-placeholder"
                type="text"
                value={placeholder}
                onChange={(e) => setPlaceholder(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="widget-greeting" className="block text-xs font-medium text-slate-700 mb-1">
              Welcome Greeting Message
            </label>
            <textarea
              id="widget-greeting"
              rows={2}
              value={greeting}
              onChange={(e) => setGreeting(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              Quick-Reply Starter Questions ({starterQuestions.length}/4)
            </span>
            <div className="space-y-2">
              {starterQuestions.map((q, idx) => (
                <div
                  key={`${q}-${idx}`}
                  className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                >
                  <span className="truncate">{q}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveStarter(idx)}
                    aria-label={`Remove starter question ${q}`}
                    className="text-slate-400 hover:text-red-600"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
              {starterQuestions.length < 4 && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newStarter}
                    onChange={(e) => setNewStarter(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddStarter();
                      }
                    }}
                    placeholder="Add suggested question..."
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                  <button
                    type="button"
                    onClick={handleAddStarter}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Add
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label htmlFor="widget-domains" className="block text-xs font-medium text-slate-700 mb-1">
                Allowed Host Domains
              </label>
              <input
                id="widget-domains"
                type="text"
                value={allowedDomainsText}
                onChange={(e) => setAllowedDomainsText(e.target.value)}
                placeholder="example.com, docs.example.com"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Enforced on live widget requests (subdomains allowed; leave blank to allow all sites).
              </p>
            </div>
            <div className="flex flex-col justify-end gap-1.5">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={collectFeedback}
                  onChange={(e) => setCollectFeedback(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-red-600"
                />
                <span>Collect visitor helpfulness ratings</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={enableLeadCapture}
                  onChange={(e) => setEnableLeadCapture(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-red-600"
                />
                <span>Enable lead capture / human handoff form</span>
              </label>
            </div>
          </div>

          {enableLeadCapture && (
            <div>
              <label htmlFor="widget-lead-prompt" className="block text-xs font-medium text-slate-700 mb-1">
                Human Handoff Follow-Up Prompt
              </label>
              <input
                id="widget-lead-prompt"
                type="text"
                value={leadPromptText}
                onChange={(e) => setLeadPromptText(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>
          )}
        </form>

        {/* Interactive Host Website Widget Preview */}
        <section className="lg:col-span-6 bg-slate-100 border border-slate-200 rounded-xl p-5 flex flex-col justify-between min-h-[540px] relative overflow-hidden">
          {/* Mock Host Website Chrome */}
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <span className="text-xs font-mono text-slate-500 truncate">
                {bot.websiteUrl}
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSimulateCornerIcon((v) => !v)}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
                >
                  {simulateCornerIcon ? 'Hide Corner Icon' : 'Simulate WhatsApp Icon'}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOpen((v) => !v)}
                  className="text-xs font-medium text-red-600 hover:underline whitespace-nowrap shrink-0"
                >
                  {previewOpen ? 'Collapse Widget' : 'Expand Widget'}
                </button>
              </div>
            </div>
            <div className="mt-4 space-y-2.5">
              <div className="h-4 w-48 bg-slate-200 rounded" />
              <div className="h-3 w-full bg-slate-100 rounded" />
              <div className="h-3 w-5/6 bg-slate-100 rounded" />
              <div className="h-3 w-2/3 bg-slate-100 rounded" />
            </div>
          </div>

          {/* Widget Preview Positioned Above Simulated Corner Icon */}
          <div
            className={`mt-6 flex flex-col gap-3 ${
              position === 'bottom-left' ? 'items-start' : 'items-end'
            }`}
          >
            {previewOpen && (
              <div className="w-80 max-w-full bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
                <div
                  className="px-4 py-3 text-white flex items-center justify-between"
                  style={{ backgroundColor: safePreviewAccent }}
                >
                  <span className="text-sm font-semibold">{bot.name}</span>
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(false)}
                    aria-label="Close widget preview"
                    className="text-white/80 hover:text-white text-sm"
                  >
                    ×
                  </button>
                </div>
                <div className="p-3.5 bg-slate-50 space-y-3">
                  <div className="bg-white border border-slate-200 rounded-lg p-3 text-xs text-slate-800 leading-relaxed">
                    {greeting}
                  </div>
                  {starterQuestions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {starterQuestions.map((q) => (
                        <span
                          key={q}
                          className="text-[11px] bg-white border border-slate-200 text-slate-700 px-2.5 py-1 rounded-md"
                        >
                          {q}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                {enableLeadCapture && (
                  <div className="px-3 py-1.5 bg-white border-t border-slate-100 flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">Helpful? Yes / No</span>
                    <span className="font-semibold" style={{ color: safePreviewAccent }}>
                      Talk to human
                    </span>
                  </div>
                )}
                <div className="p-2.5 bg-white border-t border-slate-200 flex gap-2">
                  <div className="flex-1 px-2.5 py-1.5 text-xs text-slate-400 border border-slate-200 rounded-md truncate">
                    {placeholder}
                  </div>
                  <span
                    className="px-3 py-1.5 text-xs font-medium text-white rounded-md"
                    style={{ backgroundColor: safePreviewAccent }}
                  >
                    Send
                  </span>
                </div>
              </div>
            )}

            {launcherStyle === 'icon' ? (
              <button
                type="button"
                onClick={() => setPreviewOpen((v) => !v)}
                aria-label={previewOpen ? 'Close chat preview' : launcherLabel}
                className="w-14 h-14 p-1.5 rounded-full bg-white shadow-md border-2 flex items-center justify-center transition-transform hover:-translate-y-0.5"
                style={{ borderColor: safePreviewAccent }}
              >
                {previewOpen ? (
                  <X className="w-5 h-5" style={{ color: safePreviewAccent }} aria-hidden="true" />
                ) : (
                  <img
                    src={launcherLogoUrl.trim() || '/assets/aistudio/web-logo_d6af1701.png'}
                    alt="Widget brand icon"
                    className="w-full h-full object-contain rounded"
                    referrerPolicy="no-referrer"
                  />
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setPreviewOpen((v) => !v)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium text-white shadow-md transition-transform hover:-translate-y-0.5"
                style={{ backgroundColor: safePreviewAccent }}
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>{previewOpen ? 'Close' : launcherLabel}</span>
              </button>
            )}

            {simulateCornerIcon && (
              <div
                aria-label="Simulated existing corner icon"
                className="w-11 h-11 rounded-full bg-emerald-500 text-white text-[11px] font-bold flex items-center justify-center shadow"
              >
                WA
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
