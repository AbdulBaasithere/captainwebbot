import { useState } from 'react';
import {
  Search,
  CheckCircle2,
  AlertTriangle,
  ThumbsUp,
  ThumbsDown,
  BookPlus,
  ExternalLink,
} from 'lucide-react';
import { filterSessions } from '../lib/analytics';
import { toSafeHttpUrl } from '../lib/validation';
import type { ChatSession, SessionStatus } from '../lib/types';

interface ConversationsViewProps {
  sessions: ChatSession[];
  initialSelectedSessionId: string | null;
  onUpdateStatus: (sessionId: string, status: SessionStatus) => Promise<void>;
  onPromoteToFaq: (question: string, suggestedAnswer: string) => Promise<void>;
}

export function ConversationsView({
  sessions,
  initialSelectedSessionId,
  onUpdateStatus,
  onPromoteToFaq,
}: ConversationsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | SessionStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedSessionId ?? sessions[0]?.id ?? null
  );
  const [promotedMsgId, setPromotedMsgId] = useState<string | null>(null);

  const filtered = filterSessions(sessions, statusFilter, searchQuery);
  const activeSession =
    filtered.find((s) => s.id === selectedId) ?? filtered[0] ?? null;

  async function handlePromote(msgId: string, question: string, answer: string) {
    await onPromoteToFaq(question, answer);
    setPromotedMsgId(msgId);
    setTimeout(() => setPromotedMsgId(null), 3000);
  }

  return (
    <div className="space-y-4">
      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'all', label: `All (${sessions.length})` },
              {
                id: 'resolved',
                label: `Resolved (${sessions.filter((s) => s.status === 'resolved').length})`,
              },
              {
                id: 'needs_review',
                label: `Needs Review (${sessions.filter((s) => s.status === 'needs_review').length})`,
              },
              {
                id: 'escalated',
                label: `Escalated (${sessions.filter((s) => s.status === 'escalated').length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <label htmlFor="conversations-search" className="sr-only">
            Search conversations
          </label>
          <input
            id="conversations-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search questions or page URL..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
          />
        </div>
      </div>

      {/* Master-Detail Inbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filtered.length === 0 ? (
            <div className="py-12 px-6 text-center text-sm text-slate-500">
              No matching conversations found.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
              {filtered.map((session) => {
                const isSelected = activeSession?.id === session.id;
                const firstUser =
                  session.messages.find((m) => m.role === 'user')?.content ||
                  'Empty conversation';
                return (
                  <li key={session.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(session.id)}
                      className={`w-full text-left px-4 py-3.5 transition-colors ${
                        isSelected ? 'bg-red-50/70' : 'hover:bg-neutral-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {session.visitorLabel}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-slate-500">
                          {new Date(session.updatedAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                        {firstUser}
                      </p>
                      <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-500">
                        {session.status === 'resolved' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            Resolved
                          </span>
                        ) : session.status === 'escalated' ? (
                          <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                            <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                            Escalated
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                            <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                            Needs Review
                          </span>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{session.messages.length} msgs</span>
                        {session.feedback && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              {session.feedback === 'positive' ? (
                                <ThumbsUp className="w-3 h-3 text-red-600" aria-hidden="true" />
                              ) : (
                                <ThumbsDown className="w-3 h-3 text-red-600" aria-hidden="true" />
                              )}
                              {session.feedback === 'positive' ? 'Helpful' : 'Unhelpful'}
                            </span>
                          </>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Right: Transcript Inspector */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {activeSession ? (
            <>
              <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {activeSession.visitorLabel}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                    <span>
                      {activeSession.sourceChannel === 'simulator'
                        ? 'Prompt Studio'
                        : 'Embedded Widget'}
                    </span>
                    <span aria-hidden="true">·</span>
                    {toSafeHttpUrl(activeSession.pageUrl) ? (
                      <a
                        href={toSafeHttpUrl(activeSession.pageUrl)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-red-600 hover:underline break-all"
                      >
                        {activeSession.pageUrl}
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="break-all">{activeSession.pageUrl}</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <label htmlFor="session-status-select" className="text-xs font-medium text-slate-600">
                    Status
                  </label>
                  <select
                    id="session-status-select"
                    value={activeSession.status}
                    onChange={(e) =>
                      onUpdateStatus(activeSession.id, e.target.value as SessionStatus)
                    }
                    className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-red-600"
                  >
                    <option value="resolved">Resolved</option>
                    <option value="needs_review">Needs Review</option>
                    <option value="escalated">Escalated</option>
                  </select>
                </div>
              </div>

              <div className="p-6 space-y-4 bg-slate-50/50 max-h-[540px] overflow-y-auto">
                {activeSession.messages.map((msg, idx) => {
                  const nextAssistant =
                    msg.role === 'user' && activeSession.messages[idx + 1]?.role === 'assistant'
                      ? activeSession.messages[idx + 1]
                      : null;

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        msg.role === 'user' ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div className="text-[11px] text-slate-500 mb-1">
                        {msg.role === 'user' ? activeSession.visitorLabel : 'Chatbot'} ·{' '}
                        <span className="font-mono tabular-nums">
                          {new Date(msg.createdAt).toLocaleTimeString('en-US', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <div
                        className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                          msg.role === 'user'
                            ? 'bg-slate-900 text-white'
                            : 'bg-white border border-slate-200 text-slate-900'
                        }`}
                      >
                        {msg.content}
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="mt-2.5 pt-2 border-t border-slate-100 text-xs text-slate-500">
                            Cited: {msg.citations.map((c) => c.sourceTitle).join(' · ')}
                          </div>
                        )}
                      </div>

                      {msg.role === 'user' && (
                        <button
                          type="button"
                          onClick={() =>
                            handlePromote(
                              msg.id,
                              msg.content,
                              nextAssistant?.content || ''
                            )
                          }
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-red-600 hover:text-red-700"
                        >
                          <BookPlus className="w-3 h-3" aria-hidden="true" />
                          {promotedMsgId === msg.id
                            ? 'Saved to Knowledge Base'
                            : 'Save Question to Knowledge Base'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="py-20 text-center text-sm text-slate-500">
              Select a conversation from the left list to inspect messages and citations.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
