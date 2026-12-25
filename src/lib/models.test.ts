import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_AI_MODEL,
  getModelOption,
  resolveBotModel,
  resolveBotThinkingLevel,
} from './models';

test('resolveBotModel accepts allowed models and falls back to default for unknown values', () => {
  assert.equal(resolveBotModel('gemini-helium'), 'gemini-helium');
  assert.equal(resolveBotModel('gemini-3.5-flash-lite'), 'gemini-3.5-flash-lite');
  assert.equal(resolveBotModel('gemini-4-hydrogen'), 'gemini-4-hydrogen');
  assert.equal(resolveBotModel('gemini-1.5-flash'), DEFAULT_AI_MODEL);
  assert.equal(resolveBotModel('arbitrary-model'), DEFAULT_AI_MODEL);
  assert.equal(resolveBotModel(undefined), DEFAULT_AI_MODEL);
});

test('resolveBotThinkingLevel enforces supported levels per model', () => {
  // gemini-4-hydrogen does not support minimal -> falls back to low
  assert.equal(resolveBotThinkingLevel('gemini-4-hydrogen', 'minimal'), 'low');
  assert.equal(resolveBotThinkingLevel('gemini-4-hydrogen', 'high'), 'high');

  // gemini-helium and gemini-3.5-flash-lite support minimal
  assert.equal(resolveBotThinkingLevel('gemini-helium', 'minimal'), 'minimal');
  assert.equal(resolveBotThinkingLevel('gemini-3.5-flash-lite', undefined), 'minimal');
  assert.equal(getModelOption('gemini-helium').supportedThinkingLevels.includes('minimal'), true);
});
