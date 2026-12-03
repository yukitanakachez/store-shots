import test from 'node:test';
import assert from 'node:assert/strict';
import { createBudget } from '../lib/budget.mjs';
import { planCall } from '../lib/plan-call.mjs';
import { MODEL } from '../lib/model.mjs';
import { createFakeClient, reply, fixture, JOB, IMAGES, THUMBS, COLOURS, createSaver } from './fixtures/fake-client.mjs';

const run = async (replies, job = JOB) => {
  const events = [];
  const { saved, save } = createSaver(events);
  const client = createFakeClient(replies, events);
  const budget = createBudget();
  const result = await planCall({ client, budget, job, images: IMAGES, thumbs: THUMBS, colours: COLOURS, save, log() {} });
  return { result, client, budget, saved, events };
};
const good = () => reply(fixture('plan-good.json'));
const bad = () => reply(fixture('plan-long-headline.json'));
const imageBlocks = (call) => call.messages[0].content.filter((b) => b.type === 'image');

test('a good reply: 1 call, saved raw then validated, theme finished', async () => {
  const { result, client, budget, saved, events } = await run([good()]);
  assert.equal(result.ok, true);
  assert.equal(client.calls.length, 1);
  assert.equal(budget.used(), 1);
  assert.deepEqual(saved.map((s) => s.name), ['plan-raw.json', 'plan.json']);
  assert.deepEqual(events, ['call', 'save:plan-raw.json', 'save:plan.json']);
  assert.match(result.plan.theme.headline_color, /^#/);
  assert.equal(typeof result.plan.theme.contrast, 'number');
  assert.equal(saved[0].value.theme.headline_color, undefined);
  assert.deepEqual(saved[1].value, result.plan);
});

test('the request: model, max_tokens, schema, one user turn with index/kind/colour, image, then the buyer text', async () => {
  const { client } = await run([good()], { ...JOB, brand_color: '#336699' });
  const c = client.calls[0];
  assert.equal(c.model, MODEL);
  assert.equal(c.max_tokens, 2000);
  assert.equal(typeof c.system, 'string');
  assert.equal(c.output_config.format.type, 'json_schema');
  assert.equal(c.messages.length, 1);
  assert.equal(c.messages[0].role, 'user');
  const content = c.messages[0].content;
  assert.equal(content.length, 11);
  assert.equal(content[0].type, 'text');
  assert.match(content[0].text, /1/);
  assert.match(content[0].text, /png/);
  assert.match(content[0].text, /10, ?20, ?30|#0a141e/i);
  assert.deepEqual(content[1], { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'QUJD1' } });
  const last = content.at(-1);
  assert.equal(last.type, 'text');
  for (const s of ['LapTimer', 'A stopwatch that records laps for runners', 'Make store images for my running app', '#336699']) assert.ok(last.text.includes(s), s);
});

test('brand colour is applied to the saved plan', async () => {
  const { result } = await run([good()], { ...JOB, brand_color: '#336699' });
  assert.equal(result.plan.theme.background_from, '#336699');
});

test('bad then good: 2 calls, raw replies saved first, retry is one user turn with the images and the note', async () => {
  const { result, client, saved, events } = await run([bad(), good()]);
  assert.equal(result.ok, true);
  assert.equal(client.calls.length, 2);
  assert.deepEqual(saved.map((s) => s.name), ['plan-raw.json', 'plan-raw-2.json', 'plan.json']);
  assert.deepEqual(events, ['call', 'save:plan-raw.json', 'call', 'save:plan-raw-2.json', 'save:plan.json']);
  const c = client.calls[1];
  assert.equal(c.messages.length, 1);
  assert.equal(c.messages[0].role, 'user');
  assert.equal(imageBlocks(c).length, 5);
  const text = c.messages[0].content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  assert.ok(text.includes('images[0].headline'));
  assert.ok(/characters, at most 34/.test(text));
});

test('two bad replies: invalid with problems, 2 calls', async () => {
  const { result, client } = await run([bad(), bad()]);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'invalid');
  assert.ok(result.problems.length > 0);
  assert.equal(client.calls.length, 2);
});

test('a refusal stops at once with no retry, and nothing is validated', async () => {
  const { result, client, budget } = await run([fixture('refusal.json'), good()]);
  assert.deepEqual(result, { ok: false, reason: 'refusal' });
  assert.equal(client.calls.length, 1);
  assert.equal(budget.used(), 1);
});

test('no parsed_output or max_tokens counts as a failed attempt', async () => {
  const a = await run([reply(null), good()]);
  assert.equal(a.result.ok, true);
  assert.equal(a.client.calls.length, 2);
  const b = await run([reply(fixture('plan-good.json'), { stop_reason: 'max_tokens' }), reply(null, { stop_reason: 'max_tokens' })]);
  assert.deepEqual([b.result.ok, b.result.reason], [false, 'invalid']);
});

test('a thrown error is retried once, then thrown on', async () => {
  const a = await run([new Error('boom'), good()]);
  assert.equal(a.result.ok, true);
  assert.equal(a.client.calls.length, 2);
  const events = [];
  const client = createFakeClient([new Error('boom'), new Error('boom2')], events);
  await assert.rejects(planCall({ client, budget: createBudget(), job: JOB, images: IMAGES, thumbs: THUMBS, colours: COLOURS, save: async () => {}, log() {} }), /boom2/);
  assert.equal(client.calls.length, 2);
});

test('the budget is spent before each call', async () => {
  const budget = createBudget(1);
  const client = createFakeClient([bad(), good()]);
  await assert.rejects(planCall({ client, budget, job: JOB, images: IMAGES, thumbs: THUMBS, colours: COLOURS, save: async () => {}, log() {} }), /budget|call/i);
  assert.equal(client.calls.length, 1);
});
