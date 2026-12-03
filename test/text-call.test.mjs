import test from 'node:test';
import assert from 'node:assert/strict';
import { createBudget } from '../lib/budget.mjs';
import { textCall } from '../lib/text-call.mjs';
import { MODEL } from '../lib/model.mjs';
import { createFakeClient, reply, fixture, JOB, createSaver } from './fixtures/fake-client.mjs';

const plan = fixture('plan-good.json');
const run = async (replies) => {
  const events = [];
  const { saved, save } = createSaver(events);
  const client = createFakeClient(replies, events);
  const budget = createBudget();
  const result = await textCall({ client, budget, job: JOB, plan, save, log() {} });
  return { result, client, budget, saved, events };
};
const good = () => reply(fixture('text-good.json'));
const bad = () => reply(fixture('text-made-up-number.json'));

test('a good reply: 1 call, text-only request, raw saved before text.json', async () => {
  const { result, client, saved, events } = await run([good()]);
  assert.equal(result.ok, true);
  assert.deepEqual(result.text, fixture('text-good.json'));
  assert.equal(client.calls.length, 1);
  const c = client.calls[0];
  assert.equal(c.model, MODEL);
  assert.equal(c.max_tokens, 4000);
  assert.equal(c.output_config.format.type, 'json_schema');
  assert.equal(c.messages.length, 1);
  const content = c.messages[0].content;
  const text = typeof content === 'string' ? content : content.map((b) => { assert.equal(b.type, 'text'); return b.text; }).join('\n');
  for (const s of ['LapTimer', JOB.what_it_does, JOB.request, plan.images[0].headline, plan.images[4].shows]) assert.ok(text.includes(s), s);
  assert.deepEqual(events, ['call', 'save:text-raw.json', 'save:text.json']);
  assert.deepEqual(saved.map((s) => s.name), ['text-raw.json', 'text.json']);
});

test('bad then good: 2 calls, a single retry turn with the problems', async () => {
  const { result, client, saved } = await run([bad(), good()]);
  assert.equal(result.ok, true);
  assert.equal(client.calls.length, 2);
  assert.deepEqual(saved.map((s) => s.name), ['text-raw.json', 'text-raw-2.json', 'text.json']);
  const c = client.calls[1];
  assert.equal(c.messages.length, 1);
  assert.equal(c.messages[0].role, 'user');
  assert.ok(JSON.stringify(c.messages[0].content).includes('50000'));
});

test('two bad replies: invalid, 2 calls', async () => {
  const { result, client } = await run([bad(), bad()]);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'invalid');
  assert.ok(result.problems.some((p) => p.text === '50000'));
  assert.equal(client.calls.length, 2);
});

test('a refusal stops with 1 call', async () => {
  const { result, client } = await run([fixture('refusal.json'), good()]);
  assert.deepEqual(result, { ok: false, reason: 'refusal' });
  assert.equal(client.calls.length, 1);
});

test('keywords over 100 are trimmed without a retry', async () => {
  const t = fixture('text-good.json');
  t.app_store.keywords = Array.from({ length: 30 }, (_, i) => `keyword${String.fromCharCode(97 + i % 26)}`).join(',');
  const { result, client, saved } = await run([reply(t)]);
  assert.equal(result.ok, true);
  assert.equal(client.calls.length, 1);
  assert.ok([...result.text.app_store.keywords].length <= 100);
  assert.equal(saved[0].value.app_store.keywords, t.app_store.keywords);
});

test('a thrown error is retried once then thrown on', async () => {
  const client = createFakeClient([new Error('a'), new Error('b')]);
  await assert.rejects(textCall({ client, budget: createBudget(), job: JOB, plan, save: async () => {}, log() {} }), /b/);
  assert.equal(client.calls.length, 2);
});
