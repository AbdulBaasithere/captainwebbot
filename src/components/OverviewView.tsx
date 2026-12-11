import { useState } from 'react';
import { ArrowRight, BookOpen, MessageSquare, ThumbsUp, Clock, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { AnalyticsSummary, Chatbot, ChatSession, KnowledgeSource } from '../lib/types';

interface OverviewViewProps {
  bot: Chatbot;
  analytics: AnalyticsSummary;
  sources: KnowledgeSource[];
  sessions: ChatSession[];
  onNavigate: (tab: 'knowledge' | 'prompt' | 'conversations' | 'embed') => void;
  onSelectSession: (sessionId: string) => void;
}

export function OverviewView({
  bot,
  analytics,
  sources,
  sessions,
  onNavigate,
  onSelectSession,
}: OverviewViewProps) {
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null);

  const maxDaily = Math.max(
    1,
    ...analytics.dailySeries.map((d) => d.conversations)
  );

  const websiteCount = sources.filter((s) => s.type === 'website').length;
  const extraCount = sources.filter((s) => s.type !== 'website').length;
  const totalWords = sources.reduce((sum, s) => sum + s.wordCount, 0);

  const hoveredDay =
    hoveredDayIndex !== null ? analytics.dailySeries[hoveredDayIndex] : null;

  return (
    <div className="space-y-6">
      {/* Top 4 KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Conversations</span>
            <MessageSquare className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </div>
          <div className="mt-3 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
            {analytics.totalConversations}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {analytics.totalMessages} total messages exchanged
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Resolution Rate</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
          </div>
          <div className="mt-3 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
            {analytics.resolutionRate}%
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {analytics.needsReviewCount} review · {analytics.escalatedCount} escalated
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Visitor Satisfaction</span>
            <ThumbsUp className="w-4 h-4 text-red-600" aria-hidden="true" />
          </div>
          <div className="mt-3 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
            {analytics.positiveFeedbackRate !== null
              ? `${analytics.positiveFeedbackRate}%`
              : '—'}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {analytics.feedbackCount > 0
              ? `Based on ${analytics.feedbackCount} ratings`
              : 'No visitor ratings yet'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Avg Reply Latency</span>
            <Clock className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </div>
          <div className="mt-3 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
            {analytics.avgLatencyMs > 0 ? `${analytics.avgLatencyMs}ms` : '—'}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {sources.length} sources · {totalWords.toLocaleString()} words trained
          </div>
        </div>
      </div>

      {/* Main Analytics Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* 7-Day Activity Chart */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                7-Day Conversation Volume
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Daily visitor sessions and automated resolutions for {bot.name}
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-200 inline-block" />
                Total Chats
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-red-600 inline-block" />
                Resolved
              </span>
            </div>
          </div>

          <div className="mt-6">
            <div className="h-52 flex items-end gap-3 border-b border-slate-200 pb-3 pt-4">
              {analytics.dailySeries.map((day, idx) => {
                const totalHeightPct = Math.round((day.conversations / maxDaily) * 100);
                const resolvedHeightPct =
                  day.conversations > 0
                    ? Math.round((day.resolved / maxDaily) * 100)
                    : 0;
                const isHovered = hoveredDayIndex === idx;
                return (
                  <button
                    key={day.date}
                    type="button"
                    onMouseEnter={() => setHoveredDayIndex(idx)}
                    onMouseLeave={() => setHoveredDayIndex(null)}
                    onFocus={() => setHoveredDayIndex(idx)}
                    onBlur={() => setHoveredDayIndex(null)}
                    aria-label={`${day.label}: ${day.conversations} conversations, ${day.resolved} resolved`}
                    className={`flex-1 h-full flex flex-col justify-end items-center group rounded-lg px-1 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 ${
                      isHovered ? 'bg-slate-50' : ''
                    }`}
                  >
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 mb-1.5">
                      {day.conversations}
                    </div>
                    <div className="w-full max-w-[40px] h-36 bg-slate-100 rounded-t-md relative overflow-hidden flex items-end">
                      <div
                        className="w-full bg-slate-300/80 transition-all duration-200 rounded-t-md relative"
                        style={{ height: `${Math.max(day.conversations > 0 ? 10 : 0, totalHeightPct)}%` }}
                      >
                        <div
                          className="w-full bg-red-600 absolute bottom-0 left-0 right-0 rounded-t-md transition-all duration-200"
                          style={{
                            height:
                              day.conversations > 0
                                ? `${Math.round((resolvedHeightPct / Math.max(1, totalHeightPct)) * 100)}%`
                                : '0%',
                          }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="flex gap-3 mt-2">
              {analytics.dailySeries.map((day) => (
                <div
                  key={day.date}
                  className="flex-1 text-center text-xs text-slate-500 font-mono tabular-nums"
                >
                  {day.label}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            {hoveredDay ? (
              <span className="font-mono tabular-nums text-slate-700">
                {hoveredDay.label}: {hoveredDay.conversations} chats · {hoveredDay.resolved} resolved · {hoveredDay.messages} messages
              </span>
            ) : (
              <span>Hover any day bar to inspect conversation breakdown</span>
            )}
            <button
              type="button"
              onClick={() => onNavigate('conversations')}
              className="text-red-600 hover:text-red-700 font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              Open Inbox
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Top Visitor Questions */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-slate-900">
                Top Visitor Questions
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {analytics.topQuestions.length} topics
              </span>
            </div>
            <p className="text-sm text-slate-500 mt-0.5">
              Most frequently asked prompts from your site visitors
            </p>

            {analytics.topQuestions.length === 0 ? (
              <div className="mt-8 py-8 text-center border border-dashed border-slate-200 rounded-lg">
                <p className="text-sm text-slate-600">No visitor questions recorded yet.</p>
                <button
                  type="button"
                  onClick={() => onNavigate('prompt')}
                  className="mt-3 px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors"
                >
                  Test in Prompt Studio
                </button>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100">
                {analytics.topQuestions.map((item) => (
                  <li key={item.question} className="py-3 flex items-start justify-between gap-4">
                    <div className="text-sm text-slate-800 leading-snug">
                      {item.question}
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0">
                      {item.count}×
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>
              {websiteCount} crawled pages · {extraCount} extra docs
            </span>
            <button
              type="button"
              onClick={() => onNavigate('knowledge')}
              className="text-red-600 hover:text-red-700 font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              Manage Knowledge
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>

      {/* Bottom Row: Recent Conversations & Quick Setup Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Recent Visitor Sessions
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Click any session to inspect the full transcript or resolve escalations
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('conversations')}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              View All Chats
            </button>
          </div>

          {sessions.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-slate-200 rounded-lg">
              <p className="text-sm text-slate-600">No chat sessions yet for this bot.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-4">Visitor</th>
                    <th className="py-2.5 pr-4">First Question</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Messages</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {sessions.slice(0, 5).map((session) => {
                    const firstUserMsg =
                      session.messages.find((m) => m.role === 'user')?.content || '—';
                    return (
                      <tr
                        key={session.id}
                        className="hover:bg-slate-50 transition-colors"
                      >
                        <td className="py-3 pr-4 whitespace-nowrap font-medium text-slate-900">
                          <button
                            type="button"
                            onClick={() => onSelectSession(session.id)}
                            className="text-left hover:text-red-600 transition-colors"
                          >
                            {session.visitorLabel}
                          </button>
                        </td>
                        <td className="py-3 pr-4 text-slate-600 max-w-xs truncate">
                          {firstUserMsg}
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          {session.status === 'resolved' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Resolved
                            </span>
                          ) : session.status === 'escalated' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
                              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                              Escalated
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                              Needs Review
                            </span>
                          )}
                        </td>
                        <td className="py-3 text-right font-mono tabular-nums text-slate-600">
                          {session.messages.length}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <BookOpen className="w-4 h-4 text-slate-400" aria-hidden="true" />
              <span>Bot Configuration Snapshot</span>
            </div>
            <h2 className="text-base font-semibold text-slate-900 mt-2">
              {bot.name}
            </h2>
            <p className="text-xs text-slate-500 mt-1 break-all">
              {bot.websiteUrl}
            </p>

            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Tone of Voice</dt>
                <dd className="font-medium text-slate-900 capitalize">
                  {bot.promptConfig.tone}
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Response Style</dt>
                <dd className="font-medium text-slate-900 capitalize">
                  {bot.promptConfig.responseLength}
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Source Citations</dt>
                <dd className="font-medium text-slate-900">
                  {bot.promptConfig.includeCitations ? 'Enabled' : 'Hidden'}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Widget Position</dt>
                <dd className="font-medium text-slate-900">
                  {bot.widgetConfig.position === 'bottom-left' ? 'Bottom Left' : 'Bottom Right'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-6 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onNavigate('embed')}
              className="w-full py-2 px-4 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors"
            >
              Get Embed Snippet
            </button>
            <button
              type="button"
              onClick={() => onNavigate('prompt')}
              className="w-full py-2 px-4 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Adjust Tone & Prompt
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
