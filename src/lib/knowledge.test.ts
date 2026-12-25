import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBotSystemPrompt,
  chunkText,
  retrieveRelevantChunks,
  validateCrawlUrl,
} from './knowledge';
import type { KnowledgeSource, PromptConfig } from './types';

test('validateCrawlUrl allows public https/http URLs and normalizes missing protocol', () => {
  const res1 = validateCrawlUrl('https://northstarcloud.io/docs');
  assert.equal(res1.valid, true);
  assert.equal(res1.normalizedUrl, 'https://northstarcloud.io/docs');

  const res2 = validateCrawlUrl('example.com/pricing');
  assert.equal(res2.valid, true);
  assert.equal(res2.normalizedUrl, 'https://example.com/pricing');
});

test('validateCrawlUrl blocks loopback, metadata, private IPs, and non-http schemes', () => {
  assert.equal(validateCrawlUrl('http://localhost:3000').valid, false);
  assert.equal(validateCrawlUrl('http://127.0.0.1/admin').valid, false);
  assert.equal(validateCrawlUrl('http://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateCrawlUrl('http://192.168.1.10').valid, false);
  assert.equal(validateCrawlUrl('http://10.0.0.5').valid, false);
  assert.equal(validateCrawlUrl('javascript:alert(1)').valid, false);
  assert.equal(validateCrawlUrl('file:///etc/passwd').valid, false);
});

test('chunkText splits long text cleanly without losing words', () => {
  const longText = Array.from({ length: 30 }, (_, i) => `Paragraph ${i + 1} explains SSO setup and billing policies.`).join('\n\n');
  const chunks = chunkText(longText, 300, 40);
  assert.ok(chunks.length > 2);
  assert.ok(chunks.every((c) => c.length <= 300));
});

test('retrieveRelevantChunks ranks matching sources above unrelated sources', () => {
  const sources: KnowledgeSource[] = [
    {
      id: 's1',
      botId: 'b1',
      type: 'website',
      title: 'About Our Team',
      url: 'https://example.com/about',
      content: 'Our company was founded in Seattle in 2021 by a team of engineers.',
      wordCount: 13,
      chunkCount: 1,
      status: 'trained',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    {
      id: 's2',
      botId: 'b1',
      type: 'faq',
      title: 'Refund & Cancellation Policy',
      question: 'How do refunds work?',
      content: 'We offer a full 30-day money-back guarantee on all annual and monthly plans.',
      wordCount: 15,
      chunkCount: 1,
      status: 'trained',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
  ];

  const results = retrieveRelevantChunks('What is your refund policy?', sources, 2);
  assert.equal(results[0].sourceId, 's2');
});

test('buildBotSystemPrompt injects tone, custom instructions, and retrieved knowledge', () => {
  const promptConfig: PromptConfig = {
    tone: 'friendly',
    warmth: 4,
    formality: 2,
    responseLength: 'concise',
    customSystemPrompt: 'Always mention our 24/7 live chat support when billing comes up.',
    fallbackBehavior: 'strict_handoff',
    handoffEmail: 'support@acme.io',
    includeCitations: true,
  };

  const prompt = buildBotSystemPrompt({
    botName: 'Acme Helper',
    websiteUrl: 'https://acme.io',
    promptConfig,
    relevantChunks: [
      {
        id: 'c1',
        sourceId: 's1',
        sourceTitle: 'Pricing',
        sourceUrl: 'https://acme.io/pricing',
        content: 'Pro plan costs $29/month.',
        wordCount: 4,
      },
    ],
  });

  assert.match(prompt, /Acme Helper/);
  assert.match(prompt, /Tone of Voice \(friendly\)/);
  assert.match(prompt, /24\/7 live chat support/);
  assert.match(prompt, /support@acme\.io/);
  assert.match(prompt, /Pro plan costs \$29\/month/);
});

test('supports Arabic retrieval and Arabic-only reply instructions', () => {
  const sources: KnowledgeSource[] = [
    {
      id: 's1',
      botId: 'b1',
      type: 'faq',
      title: 'About',
      content: 'Company overview and office hours.',
      wordCount: 5,
      chunkCount: 1,
      status: 'trained',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    {
      id: 's2',
      botId: 'b1',
      type: 'faq',
      title: 'سياسة الشحن',
      question: 'كم مدة التوصيل؟',
      content: 'يتم التوصيل خلال يومين إلى أربعة أيام عمل داخل الإمارات.',
      wordCount: 10,
      chunkCount: 1,
      status: 'trained',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
  ];

  const results = retrieveRelevantChunks('مدة التوصيل', sources, 2);
  assert.equal(results[0].sourceId, 's2');

  const prompt = buildBotSystemPrompt({
    botName: 'مساعد كابتن',
    websiteUrl: 'https://example.com',
    promptConfig: {
      tone: 'professional',
      warmth: 3,
      formality: 3,
      responseLength: 'balanced',
      customSystemPrompt: '',
      fallbackBehavior: 'strict_handoff',
      handoffEmail: '',
      includeCitations: true,
      language: 'ar',
    },
    relevantChunks: [],
  });
  assert.match(prompt, /Always respond strictly in clear, natural Arabic/);
});
