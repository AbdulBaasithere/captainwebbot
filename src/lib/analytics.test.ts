import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAnalytics, filterSessions } from './analytics';
import type { ChatSession } from './types';

const SAMPLE_SESSIONS: ChatSession[] = [
  {
    id: 'sess_1',
    botId: 'bot_1',
    visitorLabel: 'Visitor #101',
    pageUrl: 'https://acme.io/pricing',
    sourceChannel: 'widget',
    status: 'resolved',
    feedback: 'positive',
    startedAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:03:00.000Z',
    messages: [
      {
        id: 'm1',
        role: 'user',
        content: 'Do you support SAML SSO?',
        createdAt: '2026-12-10T10:00:00.000Z',
      },
      {
        id: 'm2',
        role: 'assistant',
        content: 'Yes, SAML SSO is included on the Enterprise plan.',
        createdAt: '2026-12-10T10:00:02.000Z',
        latencyMs: 800,
      },
    ],
  },
  {
    id: 'sess_2',
    botId: 'bot_1',
    visitorLabel: 'Visitor #102',
    pageUrl: 'https://acme.io/docs',
    sourceChannel: 'widget',
    status: 'needs_review',
    feedback: 'negative',
    startedAt: '2026-12-09T14:00:00.000Z',
    updatedAt: '2026-12-09T14:02:00.000Z',
    messages: [
      {
        id: 'm3',
        role: 'user',
        content: 'Do you support SAML SSO',
        createdAt: '2026-12-09T14:00:00.000Z',
      },
      {
        id: 'm4',
        role: 'assistant',
        content: 'Let me connect you with support.',
        createdAt: '2026-12-09T14:00:03.000Z',
        latencyMs: 1200,
      },
    ],
  },
];

test('computeAnalytics calculates resolution rate, feedback rate, latency, and top questions', () => {
  const summary = computeAnalytics(SAMPLE_SESSIONS, new Date('2026-12-10T18:00:00.000Z'), 7);
  assert.equal(summary.totalConversations, 2);
  assert.equal(summary.totalMessages, 4);
  assert.equal(summary.resolutionRate, 50);
  assert.equal(summary.positiveFeedbackRate, 50);
  assert.equal(summary.avgLatencyMs, 1000);
  assert.equal(summary.needsReviewCount, 1);
  assert.equal(summary.dailySeries.length, 7);
  assert.equal(summary.topQuestions[0].count, 2);
});

test('filterSessions filters by status and search text', () => {
  const reviewOnly = filterSessions(SAMPLE_SESSIONS, 'needs_review', '');
  assert.equal(reviewOnly.length, 1);
  assert.equal(reviewOnly[0].id, 'sess_2');

  const searchPricing = filterSessions(SAMPLE_SESSIONS, 'all', 'pricing');
  assert.equal(searchPricing.length, 1);
  assert.equal(searchPricing[0].id, 'sess_1');
});
