import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  ExternalLink,
  ChevronDown,
} from 'lucide-react';
import { buildEmbedSnippet } from '../lib/snippet';
import type { Chatbot, ChatSession, KnowledgeSource } from '../lib/types';

type TargetTab = 'overview' | 'knowledge' | 'prompt' | 'conversations' | 'embed';

interface GuideViewProps {
  bot: Chatbot | null;
  sources: KnowledgeSource[];
  sessions: ChatSession[];
  onNavigate: (tab: TargetTab) => void;
  onOpenNewBot: () => void;
}

interface GuideStep {
  id: string;
  number: string;
  title: string;
  summary: string;
  actionLabel: string;
  targetTab: TargetTab;
  details: string[];
  tip: string;
}

const GUIDE_STEPS: GuideStep[] = [
  {
    id: 'crawl',
    number: '01',
    title: 'Create a Bot & Crawl Your Website',
    summary:
      'Connect your website URL so captainAI Chat Agent automatically discovers same-origin pages, strips navigation noise, and indexes clean text chunks.',
    actionLabel: 'Open Knowledge Base',
    targetTab: 'knowledge',
    details: [
      'Click "New Chat Agent" in the left sidebar and enter your agent name and website URL (e.g., https://yourdomain.com or https://yourstore.myshopify.com).',
      'Leave "Auto-crawl website pages immediately" checked and choose how many pages to scan (1, 5, or 10).',
      'For Shopify stores, captainAI Chat Agent automatically detects your storefront, indexes your /products.json product catalog (titles, prices, availability, descriptions), and prioritizes shipping and refund policy pages.',
      'Inside Knowledge Base, click any crawled page row to inspect its extracted text and confirm word and chunk counts.',
    ],
    tip: 'Point the crawler at your docs, pricing, or FAQ landing page first so same-origin links pull your highest-value support pages.',
  },
  {
    id: 'extra-knowledge',
    number: '02',
    title: 'Add Extra FAQs, Policies & Files',
    summary:
      'Supplement crawled web pages with structured Q&A pairs, internal support notes, or uploaded Markdown and text files.',
    actionLabel: 'Add Extra Knowledge',
    targetTab: 'knowledge',
    details: [
      'Open Knowledge Base and click "Add Extra Knowledge" to create a Q&A Pair or a Policy / Note.',
      'Use Q&A Pairs for high-priority questions where you want an exact approved answer (refund windows, promo terms, SLA details).',
      'Click "Import File" to load .txt, .md, .csv, or .json documentation directly into the bot index.',
      'You can also promote real visitor questions straight from the Conversations inbox into FAQs with one click.',
    ],
    tip: 'Q&A pairs receive a relevance boost during retrieval, making them ideal for overriding outdated page copy.',
  },
  {
    id: 'prompt-tone',
    number: '03',
    title: 'Customize Prompts & Tone of Voice',
    summary:
      'Define how your assistant sounds, set warmth and formality levels, add custom brand rules, and test replies live in the sandbox.',
    actionLabel: 'Open Prompt & Tone',
    targetTab: 'prompt',
    details: [
      'Pick a base Tone of Voice preset: Professional, Friendly, Concise, Playful, or Technical.',
      'Adjust Warmth (1–5), Formality (1–5), and Answer Length (Concise, Balanced, or Detailed) to match your brand voice.',
      'Write custom instructions or load a starter template (Customer Support, SaaS Onboarding, or E-Commerce Concierge).',
      'Set your Human Handoff Email and choose "Strict" fallback if you want the bot to admit gaps instead of guessing.',
      'Click "Save Changes", then send test messages in the right-hand Live Test Sandbox to verify tone and source citations.',
    ],
    tip: 'Always click "Save Changes" before sending messages in the Live Test Sandbox so your newest tone and prompt rules take effect.',
  },
  {
    id: 'embed',
    number: '04',
    title: 'Embed the Snippet on Your Site',
    summary:
      'Paste a single JavaScript tag into your site and customize your launcher color, position, greeting, and starter questions.',
    actionLabel: 'Open Embed & Widget',
    targetTab: 'embed',
    details: [
      'Open Embed & Widget and copy the One-Line Script tag shown at the top.',
      'Paste the <script> tag right before the closing </body> tag of your HTML, React, Next.js, WordPress, or Shopify template.',
      'The widget mounts inside an isolated Shadow DOM so its styles never conflict with your website CSS.',
      'Customize the accent color, screen corner (Bottom Right or Bottom Left), greeting, and up to 4 quick-reply starter questions.',
      'Click "Open Live Demo Page" to test the exact embedded script on a standalone host page.',
    ],
    tip: 'Appearance and starter question updates apply live to every site running your snippet—no re-pasting required.',
  },
  {
    id: 'monitor',
    number: '05',
    title: 'Monitor User Chats & Analytics',
    summary:
      'Track conversation volume, resolution rates, visitor satisfaction, and review flagged threads to improve bot accuracy over time.',
    actionLabel: 'Open Conversations',
    targetTab: 'conversations',
    details: [
      'Check Overview for total conversations, automated resolution rate, visitor satisfaction, average reply latency, and top questions.',
      'Open Conversations and filter by "Needs Review" or "Escalated" to spot questions your documentation did not cover.',
      'Click any visitor message and choose "Save Question to Knowledge Base" to turn an unanswered question into a trained FAQ.',
      'Update a conversation status to "Resolved" once you have reviewed or handled the follow-up.',
    ],
    tip: 'Reviewing "Needs Review" sessions once a week is the fastest way to raise your automated resolution rate.',
  },
];

const PLATFORM_GUIDES = [
  {
    name: 'Plain HTML / Static Site',
    instruction: 'Paste the <script> tag immediately before the closing </body> tag in your HTML files.',
  },
  {
    name: 'React / Vite (index.html)',
    instruction: 'Add the <script> tag inside index.html right below <div id="root"></div>.',
  },
  {
    name: 'Next.js (App Router)',
    instruction: 'Use next/script inside app/layout.tsx with strategy="afterInteractive" and the same src and data-bot-id.',
  },
  {
    name: 'Shopify (theme.liquid or Custom Liquid)',
    instruction:
      'In Shopify Admin, open Online Store → Themes → Edit code → layout/theme.liquid and paste the Shopify tab snippet before </body> (or add a Custom Liquid block to the Footer in Theme Customizer).',
  },
  {
    name: 'WordPress / Webflow',
    instruction: 'Paste the snippet into your Theme Footer Scripts or Custom Code Footer injection field and publish.',
  },
];

const FAQ_ITEMS = [
  {
    q: 'What happens if a website blocks automated crawling or uses heavy client-side rendering?',
    a: 'If a page returns a 403 error or minimal HTML text, you can paste the text directly under Knowledge Base > Add Extra Knowledge (Policy / Note) or import a .txt / .md file.',
  },
  {
    q: 'Will the chatbot widget interfere with my website CSS or layout?',
    a: 'No. The widget renders inside an isolated Shadow DOM container anchored to the bottom corner you select, keeping host styles and widget styles completely separated.',
  },
  {
    q: 'How does the chatbot handle questions outside its knowledge base?',
    a: 'In Prompt & Tone, select "Strict — Admit gap & offer handoff" and provide a Human Handoff Email. When documentation is missing, the bot transparently directs visitors to your team and flags the chat as Needs Review.',
  },
];

export function GuideView({
  bot,
  sources,
  sessions,
  onNavigate,
  onOpenNewBot,
}: GuideViewProps) {
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://your-app.example';
  const snippet = bot
    ? buildEmbedSnippet(origin, bot.id)
    : `<script src="${origin}/widget.js" data-bot-id="YOUR_BOT_ID" async></script>`;

  const hasTrainedSources = sources.length > 0;
  const hasCustomPrompt = Boolean(
    bot && (bot.promptConfig.customSystemPrompt.trim() || bot.promptConfig.handoffEmail.trim())
  );
  const hasConversations = sessions.length > 0;
  const hasWidgetReady = Boolean(bot);

  const checklist = [
    {
      label: 'Train knowledge base (site crawl or extra docs)',
      done: hasTrainedSources,
      tab: 'knowledge' as TargetTab,
      cta: 'Go to Knowledge',
    },
    {
      label: 'Configure custom prompt, tone & handoff email',
      done: hasCustomPrompt,
      tab: 'prompt' as TargetTab,
      cta: 'Tune Prompt',
    },
    {
      label: 'Test or collect visitor chat transcripts',
      done: hasConversations,
      tab: 'prompt' as TargetTab,
      cta: 'Open Sandbox',
    },
    {
      label: 'Copy embed snippet for your website',
      done: hasWidgetReady,
      tab: 'embed' as TargetTab,
      cta: 'View Snippet',
    },
  ];

  const completedCount = checklist.filter((c) => c.done).length;
  const currentStep = GUIDE_STEPS[activeStepIdx];

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 2500);
    } catch {
      setCopiedSnippet(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Intro & Live Readiness Checklist */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <h2 className="text-xl font-semibold text-slate-900">
              How to Build, Train & Embed Your Website Chatbot
            </h2>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Follow this five-step walkthrough to crawl your website content, refine your assistant&apos;s tone of voice, embed the single-line JavaScript widget on your site, and monitor visitor conversations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenNewBot}
              className="px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors whitespace-nowrap"
            >
              Create New Chat Agent
            </button>
            {bot && (
              <a
                href={`/demo-site?botId=${encodeURIComponent(bot.id)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Open Live Demo Page
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        {/* Live Readiness Strip */}
        <div className="mt-6 pt-5 border-t border-slate-100">
          <div className="flex items-center justify-between gap-4 mb-3">
            <span className="text-xs font-medium text-slate-700">
              {bot ? `Setup Checklist for ${bot.name}` : 'Setup Checklist'}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {completedCount}/{checklist.length} ready
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {checklist.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => onNavigate(item.tab)}
                className="p-3.5 text-left border border-slate-200 rounded-lg hover:border-red-600 transition-colors flex flex-col justify-between gap-2 bg-slate-50/50"
              >
                <div className="flex items-start gap-2">
                  {item.done ? (
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className="w-4 h-4 text-slate-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  )}
                  <span className="text-xs font-medium text-slate-800 leading-snug">
                    {item.label}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-red-600 pl-6">
                  {item.cta}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive 5-Step Walkthrough */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Step Navigation Column */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
          <div className="px-2 pb-2 text-xs font-medium text-slate-500 border-b border-slate-100">
            Walkthrough Steps
          </div>
          {GUIDE_STEPS.map((step, idx) => {
            const active = idx === activeStepIdx;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setActiveStepIdx(idx)}
                className={`w-full text-left px-3 py-3 rounded-lg transition-colors flex items-start gap-3 ${
                  active
                    ? 'bg-red-50 text-red-900'
                    : 'hover:bg-neutral-50 text-neutral-700'
                }`}
              >
                <span
                  className={`font-mono tabular-nums text-xs font-semibold mt-0.5 ${
                    active ? 'text-red-700' : 'text-slate-400'
                  }`}
                >
                  {step.number}.
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-medium leading-snug">{step.title}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Step Detail Panel */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="min-w-0">
                <div className="text-xs font-mono text-slate-500">
                  Step {currentStep.number} of 05
                </div>
                <h3 className="text-lg font-semibold text-slate-900 mt-1">
                  {currentStep.number}. {currentStep.title}
                </h3>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  {currentStep.summary}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(currentStep.targetTab)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
              >
                {currentStep.actionLabel}
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <ol className="mt-5 space-y-3">
              {currentStep.details.map((line, i) => (
                <li key={line} className="flex items-start gap-3 text-sm text-slate-700 leading-relaxed">
                  <span className="w-5 h-5 rounded-md bg-slate-100 text-slate-700 font-mono tabular-nums text-xs font-medium flex items-center justify-center shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>

            {/* Show ready-to-copy embed snippet directly on Step 04 */}
            {currentStep.id === 'embed' && (
              <div className="mt-5 bg-slate-900 text-slate-100 rounded-xl overflow-hidden border border-slate-800">
                <div className="px-4 py-2 bg-slate-800/70 border-b border-slate-800 flex items-center justify-between gap-4">
                  <span className="text-xs font-mono text-slate-300">
                    {bot ? `Embed Tag for ${bot.name}` : 'Sample Embed Tag'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-sans font-medium bg-white text-slate-900 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    {copiedSnippet ? (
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
                <pre className="p-3.5 font-mono text-xs overflow-x-auto">{snippet}</pre>
              </div>
            )}

            <div className="mt-5 p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 leading-relaxed">
              <span className="font-semibold text-slate-900">Best practice: </span>
              {currentStep.tip}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              disabled={activeStepIdx === 0}
              onClick={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Previous Step
            </button>
            <button
              type="button"
              disabled={activeStepIdx === GUIDE_STEPS.length - 1}
              onClick={() =>
                setActiveStepIdx((i) => Math.min(GUIDE_STEPS.length - 1, i + 1))
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors"
            >
              Next Step
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Bottom Split: Framework Embed Placement & Common Questions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-base font-semibold text-slate-900">
            Where to Paste the JavaScript Snippet
          </h3>
          <p className="text-sm text-slate-500 mt-0.5">
            Quick installation reference by website stack
          </p>
          <dl className="mt-4 divide-y divide-slate-100">
            {PLATFORM_GUIDES.map((item) => (
              <div key={item.name} className="py-3">
                <dt className="text-sm font-medium text-slate-900">{item.name}</dt>
                <dd className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {item.instruction}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-base font-semibold text-slate-900">
            Frequently Asked Questions
          </h3>
          <p className="text-sm text-slate-500 mt-0.5">
            Troubleshooting crawling, styling, and unanswered visitor prompts
          </p>
          <div className="mt-4 divide-y divide-slate-100">
            {FAQ_ITEMS.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={faq.q} className="py-3">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full flex items-start justify-between gap-4 text-left text-sm font-medium text-slate-900 hover:text-red-600 transition-colors"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                      {faq.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
