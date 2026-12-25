import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ProviderCooldownTracker,
  buildDefaultProviderChain,
  classifyProviderError,
  sanitizeProviderChain,
  shouldFailoverOnError,
} from './providers';

test('classifyProviderError distinguishes credits exhausted, rate limits, auth, and outages', () => {
  assert.equal(classifyProviderError(402, 'Payment required'), 'credits_exhausted');
  assert.equal(
    classifyProviderError(429, 'You exceeded your current quota, please check billing'),
    'credits_exhausted'
  );
  assert.equal(classifyProviderError(429, 'rate_limit_exceeded'), 'rate_limit');
  assert.equal(classifyProviderError(401, 'Invalid API key'), 'auth_error');
  assert.equal(classifyProviderError(503, 'Service overloaded'), 'unavailable');
  assert.equal(classifyProviderError(400, 'Malformed request'), 'other');
  assert.equal(shouldFailoverOnError('credits_exhausted'), true);
  assert.equal(shouldFailoverOnError('rate_limit'), true);
  assert.equal(shouldFailoverOnError('other'), false);
});

test('sanitizeProviderChain validates providers/models and preserves order', () => {
  const chain = sanitizeProviderChain([
    { id: 'p1', provider: 'gemini', model: 'gemini-helium', enabled: true },
    { id: 'bad', provider: 'unknown_provider', model: 'x', enabled: true },
    { id: 'p2', provider: 'openai', model: 'invalid-model', enabled: true },
    { id: 'p3', provider: 'groq', model: 'llama-3.3-70b-versatile', enabled: false },
  ]);

  assert.equal(chain.length, 3);
  assert.equal(chain[0].provider, 'gemini');
  assert.equal(chain[0].model, 'gemini-helium');
  assert.equal(chain[1].provider, 'openai');
  assert.equal(chain[1].model, 'gpt-4o-mini'); // falls back safely
  assert.equal(chain[2].provider, 'groq');
  assert.equal(chain[2].enabled, false);

  const fallback = sanitizeProviderChain([]);
  assert.deepEqual(fallback[0].provider, buildDefaultProviderChain()[0].provider);
});

test('ProviderCooldownTracker switches automatically across 3 providers and recovers after cooldown', () => {
  const tracker = new ProviderCooldownTracker();
  const chain = sanitizeProviderChain([
    { id: 'c1', provider: 'gemini', model: 'gemini-4-hydrogen', enabled: true },
    { id: 'c2', provider: 'openai', model: 'gpt-4o-mini', enabled: true },
    { id: 'c3', provider: 'groq', model: 'llama-3.3-70b-versatile', enabled: true },
  ]);
  const allConfigured = () => true;

  // Initially Gemini -> OpenAI -> Groq
  assert.deepEqual(
    tracker.orderCandidates(chain, allConfigured, 1000).map((c) => c.provider),
    ['gemini', 'openai', 'groq']
  );

  // Gemini hits rate limit (60s cooldown) -> OpenAI becomes #1
  tracker.markFailure('gemini', 'rate_limit', '429 limit reached', undefined, 1000);
  assert.deepEqual(
    tracker.orderCandidates(chain, allConfigured, 2000).map((c) => c.provider),
    ['openai', 'groq', 'gemini']
  );

  // OpenAI runs out of credits (30m cooldown) -> Groq becomes #1
  tracker.markFailure('openai', 'credits_exhausted', 'No credits remaining', undefined, 2000);
  assert.deepEqual(
    tracker.orderCandidates(chain, allConfigured, 3000).map((c) => c.provider),
    ['groq', 'gemini', 'openai']
  );

  // After 61s, Gemini cooldown expires while OpenAI stays cooled down -> Gemini -> Groq -> OpenAI
  assert.deepEqual(
    tracker.orderCandidates(chain, allConfigured, 62_000).map((c) => c.provider),
    ['gemini', 'groq', 'openai']
  );

  // Clearing cooldowns restores original order immediately
  tracker.clear();
  assert.deepEqual(
    tracker.orderCandidates(chain, allConfigured, 62_000).map((c) => c.provider),
    ['gemini', 'openai', 'groq']
  );
});
