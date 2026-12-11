import type { AnalyticsSummary, ChatSession, DailyMetricBucket, SessionStatus } from './types';

function formatDayLabel(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(year, (month || 1) - 1, day || 1));
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    timeZone: 'UTC',
  });
}

function toUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function computeAnalytics(
  sessions: ChatSession[],
  now: Date = new Date(),
  days = 7
): AnalyticsSummary {
  const totalConversations = sessions.length;
  let totalMessages = 0;
  let resolvedCount = 0;
  let needsReviewCount = 0;
  let escalatedCount = 0;
  let positiveFeedback = 0;
  let feedbackCount = 0;
  let latencySum = 0;
  let latencyCount = 0;

  const questionCounts = new Map<string, { display: string; count: number; lastAskedAt: string }>();

  // Build day buckets
  const bucketMap = new Map<string, DailyMetricBucket>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - i);
    const key = toUtcDateKey(d);
    bucketMap.set(key, {
      date: key,
      label: formatDayLabel(key),
      conversations: 0,
      resolved: 0,
      messages: 0,
    });
  }

  for (const session of sessions) {
    totalMessages += session.messages.length;
    if (session.status === 'resolved') resolvedCount++;
    else if (session.status === 'needs_review') needsReviewCount++;
    else if (session.status === 'escalated') escalatedCount++;

    if (session.feedback === 'positive') {
      positiveFeedback++;
      feedbackCount++;
    } else if (session.feedback === 'negative') {
      feedbackCount++;
    }

    const dayKey = session.startedAt.slice(0, 10);
    const bucket = bucketMap.get(dayKey);
    if (bucket) {
      bucket.conversations += 1;
      bucket.messages += session.messages.length;
      if (session.status === 'resolved') {
        bucket.resolved += 1;
      }
    }

    let capturedFirstUserQuestion = false;
    for (const msg of session.messages) {
      if (msg.role === 'assistant' && typeof msg.latencyMs === 'number' && msg.latencyMs > 0) {
        latencySum += msg.latencyMs;
        latencyCount += 1;
      }
      if (msg.role === 'user' && !capturedFirstUserQuestion) {
        capturedFirstUserQuestion = true;
        const cleanQ = msg.content.trim();
        if (cleanQ.length >= 3) {
          const normalized = cleanQ.toLowerCase().replace(/[?.!]+$/, '').trim();
          const existing = questionCounts.get(normalized);
          if (existing) {
            existing.count += 1;
            if (msg.createdAt > existing.lastAskedAt) {
              existing.lastAskedAt = msg.createdAt;
            }
          } else {
            questionCounts.set(normalized, {
              display: cleanQ,
              count: 1,
              lastAskedAt: msg.createdAt,
            });
          }
        }
      }
    }
  }

  const resolutionRate =
    totalConversations > 0 ? Math.round((resolvedCount / totalConversations) * 100) : 0;

  const positiveFeedbackRate =
    feedbackCount > 0 ? Math.round((positiveFeedback / feedbackCount) * 100) : null;

  const avgLatencyMs = latencyCount > 0 ? Math.round(latencySum / latencyCount) : 0;

  const topQuestions = Array.from(questionCounts.values())
    .sort((a, b) => b.count - a.count || b.lastAskedAt.localeCompare(a.lastAskedAt))
    .slice(0, 6)
    .map((item) => ({
      question: item.display,
      count: item.count,
      lastAskedAt: item.lastAskedAt,
    }));

  return {
    totalConversations,
    totalMessages,
    resolutionRate,
    positiveFeedbackRate,
    feedbackCount,
    avgLatencyMs,
    needsReviewCount,
    escalatedCount,
    dailySeries: Array.from(bucketMap.values()),
    topQuestions,
  };
}

export function filterSessions(
  sessions: ChatSession[],
  statusFilter: 'all' | SessionStatus,
  searchQuery: string
): ChatSession[] {
  const q = searchQuery.trim().toLowerCase();
  return sessions
    .filter((s) => (statusFilter === 'all' ? true : s.status === statusFilter))
    .filter((s) => {
      if (!q) return true;
      if (s.visitorLabel.toLowerCase().includes(q)) return true;
      if (s.pageUrl.toLowerCase().includes(q)) return true;
      return s.messages.some((m) => m.content.toLowerCase().includes(q));
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
