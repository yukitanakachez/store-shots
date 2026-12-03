import test from 'node:test';
import assert from 'node:assert/strict';
import { planSystemPrompt, textSystemPrompt, retryNote, PLAN_SCHEMA, TEXT_SCHEMA } from '../lib/prompts.mjs';
import { LIMITS, CLAIM_PATTERNS, PLATFORM_WORDS, ADDRESS_MARKS, FONTS, FRAMES } from '../lib/rules.mjs';
import { BUYER } from './fixtures/fake-client.mjs';

const numbers = (keys) => keys.flatMap((k) => Object.values(LIMITS[k]));

for (const [name, build, keys] of [
  ['plan', planSystemPrompt, ['headline', 'subline', 'shows', 'feature_tagline']],
  ['text', textSystemPrompt, ['subtitle', 'promotional_text', 'keywords', 'description', 'short_description']],
]) {
  test(`${name} prompt holds every limit, claim label, platform word and address mark`, () => {
    const p = build(BUYER);
    for (const n of numbers(keys)) assert.ok(p.includes(String(n)), `limit ${n}`);
    for (const c of CLAIM_PATTERNS) {
      assert.ok(p.includes(c.label), c.label);
      for (const a of c.allowed) assert.ok(p.includes(a), `allowed ${a}`);
    }
    for (const m of ADDRESS_MARKS) assert.ok(p.includes(m), m);
    assert.match(p, /English/);
    if (name === 'text') for (const w of Object.values(PLATFORM_WORDS).flat()) assert.ok(p.includes(w), w);
  });

  test(`${name} prompt names the buyer's own number and words`, () => {
    const buyer = { request: 'Show our 1,500 members. It is free.', app_name: 'Club7', what_it_does: 'Runs a club' };
    const p = build(buyer);
    assert.ok(p.includes('1,500'));
    assert.ok(p.includes('Club7'));
    assert.ok(p.includes('Show our 1,500 members. It is free.'));
  });
}

test('plan prompt names fonts and frames, text prompt does not need them', () => {
  const p = planSystemPrompt(BUYER);
  for (const f of [...FONTS, ...FRAMES]) assert.ok(p.includes(f));
});

test('retry note repeats rules and lists each problem with field and text', () => {
  const note = retryNote([{ field: 'images[0].headline', rule: 'length', text: '45 characters, at most 34' }, { field: 'feature_tagline', rule: 'claim', text: 'best app' }]);
  assert.ok(note.includes('images[0].headline') && note.includes('45 characters, at most 34'));
  assert.ok(note.includes('feature_tagline') && note.includes('best app'));
  assert.ok(note.includes(String(LIMITS.headline.max)));
});

test('schemas are strict and carry no length keywords', () => {
  const walk = (s) => {
    if (s && typeof s === 'object') {
      for (const k of ['minLength', 'maxLength', 'minItems', 'maxItems', 'pattern', 'minimum', 'maximum']) assert.ok(!(k in s), k);
      if (s.type === 'object') assert.equal(s.additionalProperties, false);
      Object.values(s).forEach(walk);
    }
  };
  walk(PLAN_SCHEMA); walk(TEXT_SCHEMA);
  assert.deepEqual(PLAN_SCHEMA.properties.theme.properties.font.enum, FONTS);
  assert.deepEqual(PLAN_SCHEMA.properties.theme.properties.frame.enum, FRAMES);
  assert.deepEqual(PLAN_SCHEMA.properties.images.items.required, ['index', 'headline', 'shows']);
  assert.deepEqual(Object.keys(TEXT_SCHEMA.properties), ['app_store', 'google_play']);
});
