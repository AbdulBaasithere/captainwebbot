import { useState, type FormEvent } from 'react';
import { BookOpen, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { signInWithEmail, signUpWithEmail } from '../api';
import type { AuthUser } from '../lib/authSession';
import { GuideView } from './GuideView';

interface AuthGateProps {
  onAuthenticated: (user: AuthUser) => void;
}

const CAPTAIN_HIGHLIGHTS = [
  {
    index: '01.',
    title: 'Automatic Website & Shopify Training',
    detail: 'Crawl pages, /products.json catalogs, FAQs, and policy docs in seconds.',
  },
  {
    index: '02.',
    title: 'Brand-Matched Prompt & Tone Studio',
    detail: 'Fine-tune warmth, formality, citations, and handoff rules in a live sandbox.',
  },
  {
    index: '03.',
    title: 'One-Line Embed & Conversation Analytics',
    detail: 'Install cleanly via Shadow DOM on Shopify or any site and track every chat.',
  },
];

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [showGuidePreview, setShowGuidePreview] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);

    try {
      const cleanEmail = email.trim();
      if (mode === 'signin') {
        const { user } = await signInWithEmail(cleanEmail, password);
        onAuthenticated(user);
      } else {
        const result = await signUpWithEmail(cleanEmail, password);
        if (result.user) {
          onAuthenticated(result.user);
        } else if (result.requiresEmailConfirmation) {
          setInfoMsg(
            'Account created. Check your email inbox to confirm your address, then sign in.'
          );
          setMode('signin');
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Authentication failed. Please check your credentials.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (showGuidePreview) {
    return (
      <div className="min-h-screen bg-neutral-50 text-neutral-950">
        <header className="h-16 bg-white border-b border-neutral-200 px-3 sm:px-8 flex items-center justify-between gap-2 sm:gap-6">
          <a
            href="/"
            className="inline-flex items-center gap-2 sm:gap-3 min-w-0 shrink"
          >
            <img
              src="/assets/aistudio/web-logo_d6af1701.png"
              alt="CAPTAIN"
              className="h-6 sm:h-8 w-auto object-contain shrink-0"
              referrerPolicy="no-referrer"
            />
            <span className="text-sm sm:text-base font-bold tracking-tight text-neutral-950 truncate">
              captainAI Chat Agent
            </span>
          </a>
          <button
            type="button"
            onClick={() => setShowGuidePreview(false)}
            className="px-3 sm:px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
          >
            Back to Sign In
          </button>
        </header>
        <main className="max-w-[1280px] mx-auto p-4 sm:p-8">
          <GuideView
            bot={null}
            sources={[]}
            sessions={[]}
            onNavigate={() => setShowGuidePreview(false)}
            onOpenNewBot={() => setShowGuidePreview(false)}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-950 flex flex-col">
      <header className="h-16 bg-white border-b border-neutral-200 px-3 sm:px-8 flex items-center justify-between gap-2 sm:gap-6">
        <a
          href="/"
          className="inline-flex items-center gap-2 sm:gap-3 min-w-0 shrink"
        >
          <img
            src="/assets/aistudio/web-logo_d6af1701.png"
            alt="CAPTAIN"
            className="h-6 sm:h-8 w-auto object-contain shrink-0"
            referrerPolicy="no-referrer"
          />
          <span className="text-sm sm:text-base font-bold tracking-tight text-neutral-950 truncate">
            captainAI Chat Agent
          </span>
        </a>
        <button
          type="button"
          onClick={() => setShowGuidePreview(true)}
          className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs font-medium text-neutral-700 border border-neutral-200 rounded-lg hover:bg-neutral-100 transition-colors whitespace-nowrap shrink-0"
        >
          <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
          Guide & Tutorial
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left: CAPTAIN Brand Showcase */}
          <section className="lg:col-span-6 bg-white border border-neutral-200 rounded-2xl overflow-hidden flex flex-col justify-between">
            <div>
              {/* Signature CAPTAIN twin crimson bands */}
              <div aria-hidden="true">
                <div className="h-2 bg-red-600" />
                <div className="h-0.5 bg-red-600 mt-1" />
              </div>

              <div className="p-8 space-y-6">
                <div className="space-y-4">
                  <div className="inline-block bg-white">
                    <img
                      src="/assets/aistudio/web-logo_d6af1701.png"
                      alt="CAPTAIN — We create bonds"
                      className="h-14 w-auto object-contain"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div>
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-neutral-950 leading-tight">
                      captainAI Chat Agent
                    </h1>
                    <p className="text-sm text-neutral-600 mt-2 leading-relaxed">
                      Build and deploy custom website & Shopify AI agents trained automatically on your pages, policies, and product catalog.
                    </p>
                  </div>
                </div>

                <ul className="divide-y divide-neutral-100 border-t border-neutral-100">
                  {CAPTAIN_HIGHLIGHTS.map((item) => (
                    <li key={item.index} className="py-3.5 flex items-start gap-3">
                      <span className="font-mono tabular-nums text-xs font-semibold text-red-600 mt-0.5 shrink-0">
                        {item.index}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-neutral-900">
                          {item.title}
                        </div>
                        <p className="text-xs text-neutral-600 mt-0.5 leading-relaxed">
                          {item.detail}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="px-6 sm:px-8 py-4 bg-neutral-50 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-4 text-xs text-neutral-500">
              <span>Multi-agent workspace · Unlimited chatbots per account</span>
              <span className="font-medium text-neutral-700 whitespace-nowrap">We create bonds</span>
            </div>
          </section>

          {/* Right: Sign In / Create Account Card */}
          <section className="lg:col-span-6 bg-white border border-neutral-200 rounded-2xl p-8 flex flex-col justify-center space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-neutral-950">
                {mode === 'signin'
                  ? 'Sign in to captainAI Chat Agent'
                  : 'Create your captainAI Chat Agent account'}
              </h2>
              <p className="text-sm text-neutral-500 mt-1">
                Access your AI chat agents, training sources, prompt studio, and live analytics.
              </p>
            </div>

            <div className="grid grid-cols-2 p-1 bg-neutral-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`py-2 text-xs font-medium rounded-md transition-colors ${
                  mode === 'signin'
                    ? 'bg-white text-neutral-950 shadow-sm'
                    : 'text-neutral-600 hover:text-neutral-950'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`py-2 text-xs font-medium rounded-md transition-colors ${
                  mode === 'signup'
                    ? 'bg-white text-neutral-950 shadow-sm'
                    : 'text-neutral-600 hover:text-neutral-950'
                }`}
              >
                Create Account
              </button>
            </div>

            {errorMsg && (
              <div className="px-3.5 py-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
                {errorMsg}
              </div>
            )}

            {infoMsg && (
              <div className="px-3.5 py-2.5 text-xs text-neutral-900 bg-neutral-100 border border-neutral-200 rounded-lg">
                {infoMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-neutral-700 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full pl-9 pr-3.5 py-2.5 text-sm border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600 focus:border-red-600"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-neutral-700 mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full pl-9 pr-10 py-2.5 text-sm border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600 focus:border-red-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-700"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 transition-colors"
              >
                {submitting
                  ? mode === 'signin'
                    ? 'Signing in...'
                    : 'Creating account...'
                  : mode === 'signin'
                    ? 'Sign In'
                    : 'Create Account'}
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
