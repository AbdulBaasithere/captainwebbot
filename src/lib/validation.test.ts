import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeAccentColor,
  sanitizeDomainList,
  sanitizePromptConfigPatch,
  sanitizeWidgetConfigPatch,
  toSafeHttpUrl,
} from './validation';
import type { PromptConfig, WidgetConfig } from './types';

test('sanitizeAccentColor allows valid hex colors and rejects CSS injection', () => {
  assert.equal(sanitizeAccentColor('#DC2626'), '#DC2626');
  assert.equal(sanitizeAccentColor('#0f7'), '#0f7');
  assert.equal(sanitizeAccentColor('red; background: url(https://evil.example)'), '#DC2626');
  assert.equal(sanitizeAccentColor(''), '#DC2626');
  assert.equal(sanitizeAccentColor(null), '#DC2626');
});

test('toSafeHttpUrl allows only http and https URLs', () => {
  assert.equal(toSafeHttpUrl('https://example.com/path'), 'https://example.com/path');
  assert.equal(toSafeHttpUrl('http://shop.example.com'), 'http://shop.example.com/');
  assert.equal(toSafeHttpUrl('javascript:alert(1)'), null);
  assert.equal(toSafeHttpUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(toSafeHttpUrl('not a url'), null);
});

test('sanitizeDomainList normalizes hosts and strips protocols and paths', () => {
  assert.deepEqual(
    sanitizeDomainList(['https://Example.com/shop', 'example.com', 'evil"onclick=1', 'docs.example.com']),
    ['example.com', 'docs.example.com']
  );
});

test('sanitizePromptConfigPatch validates enums and clamps numeric fields', () => {
  const prev: PromptConfig = {
    tone: 'professional',
    warmth: 3,
    formality: 3,
    responseLength: 'balanced',
    customSystemPrompt: 'Be helpful',
    fallbackBehavior: 'strict_handoff',
    handoffEmail: 'help@example.com',
    includeCitations: true,
  };

  const next = sanitizePromptConfigPatch(prev, {
    tone: 'invalid_tone',
    warmth: 99,
    formality: -2,
    responseLength: 'detailed',
    includeCitations: false,
    language: 'ar',
  });

  assert.equal(next.tone, 'professional');
  assert.equal(next.warmth, 5);
  assert.equal(next.formality, 1);
  assert.equal(next.responseLength, 'detailed');
  assert.equal(next.includeCitations, false);
  assert.equal(next.language, 'ar');

  const fallback = sanitizePromptConfigPatch(next, { language: 'klingon' });
  assert.equal(fallback.language, 'ar');
});

test('sanitizeWidgetConfigPatch enforces safe colors, positions, bounds, and caps', () => {
  const prev: WidgetConfig = {
    accentColor: '#DC2626',
    position: 'bottom-left',
    bottomOffset: 20,
    avoidCornerOverlap: true,
    launcherLabel: 'Ask us',
    greeting: 'Hello!',
    placeholder: 'Type here...',
    starterQuestions: ['Hi'],
    allowedDomains: ['example.com'],
    collectFeedback: true,
  };

  const next = sanitizeWidgetConfigPatch(prev, {
    accentColor: '#000; position: fixed',
    position: 'center-top',
    bottomOffset: 999,
    starterQuestions: ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', ''],
    allowedDomains: ['https://store.myshopify.com/products'],
  });

  assert.equal(next.accentColor, '#DC2626');
  assert.equal(next.position, 'bottom-left');
  assert.equal(next.bottomOffset, 240);
  assert.deepEqual(next.starterQuestions, ['Q1', 'Q2', 'Q3', 'Q4']);
  assert.deepEqual(next.allowedDomains, ['store.myshopify.com']);
});
