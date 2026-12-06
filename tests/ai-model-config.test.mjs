import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_AI_MODEL_SETTINGS,
  mergeAiModelSettings,
  parseAiModelSettingsInput,
} from '../lib/ai-model-config.ts';

test('defaults to the replacements for the retired gpt-5 family', () => {
  assert.deepEqual(DEFAULT_AI_MODEL_SETTINGS, {
    classification: { model: 'gpt-6-luna', reasoningEffort: 'low' },
    standard_search: { model: 'gpt-6-luna', reasoningEffort: 'low' },
    report_generation: { model: 'gpt-6.2-sol', reasoningEffort: 'medium' },
  });
});

test('accepts max reasoning effort', () => {
  const result = parseAiModelSettingsInput({
    ...DEFAULT_AI_MODEL_SETTINGS,
    report_generation: { model: 'gpt-6.2-sol', reasoningEffort: 'max' },
  });
  assert.equal(result.ok, true);
});

test('overlays valid stored rows on defaults and ignores invalid ones', () => {
  const merged = mergeAiModelSettings([
    { feature: 'classification', model: 'gpt-5-mini', reasoning_effort: 'high' },
    { feature: 'unknown_feature', model: 'gpt-5', reasoning_effort: 'low' },
    { feature: 'standard_search', model: 'bad model name!', reasoning_effort: 'low' },
    { feature: 'report_generation', model: 'gpt-5', reasoning_effort: 'turbo' },
    null,
  ]);

  assert.deepEqual(merged, {
    ...DEFAULT_AI_MODEL_SETTINGS,
    classification: { model: 'gpt-5-mini', reasoningEffort: 'high' },
  });
});

test('accepts a complete settings payload and trims model names', () => {
  const result = parseAiModelSettingsInput({
    classification: { model: ' gpt-6-luna ', reasoningEffort: 'none' },
    standard_search: { model: 'gpt-5-mini', reasoningEffort: 'low' },
    report_generation: { model: 'gpt-6.2-sol', reasoningEffort: 'xhigh' },
  });

  assert.equal(result.ok, true);
  assert.equal(result.value.classification.model, 'gpt-6-luna');
  assert.equal(result.value.report_generation.reasoningEffort, 'xhigh');
});

test('rejects payloads with a missing feature, bad model, or bad effort', () => {
  const valid = structuredClone(DEFAULT_AI_MODEL_SETTINGS);

  const missing = { ...valid };
  delete missing.report_generation;
  assert.equal(parseAiModelSettingsInput(missing).ok, false);

  assert.equal(parseAiModelSettingsInput({ ...valid, classification: { model: '', reasoningEffort: 'low' } }).ok, false);
  assert.equal(parseAiModelSettingsInput({ ...valid, classification: { model: 'gpt 5', reasoningEffort: 'low' } }).ok, false);
  assert.equal(parseAiModelSettingsInput({ ...valid, classification: { model: 'gpt-6-luna', reasoningEffort: 'ultra' } }).ok, false);
  assert.equal(parseAiModelSettingsInput(null).ok, false);
});
