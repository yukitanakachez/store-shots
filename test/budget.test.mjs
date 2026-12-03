import test from 'node:test';
import assert from 'node:assert/strict';
import { createBudget } from '../lib/budget.mjs';
import { planCall } from '../lib/plan-call.mjs';
import { textCall } from '../lib/text-call.mjs';
import { createFakeClient, reply, fixture, JOB, IMAGES, THUMBS, COLOURS, createSaver } from './fixtures/fake-client.mjs';

test('the fifth call throws', () => {
  const b = createBudget();
  for (let i = 0; i < 4; i++) b.spend('x');
  assert.equal(b.used(), 4);
  assert.throws(() => b.spend('x'));
  assert.equal(b.used(), 4);
});

test('max can be set', () => {
  const b = createBudget(1);
  b.spend('a');
  assert.throws(() => b.spend('b'));
});

test('both calls with their retries use exactly 4', async () => {
  const budget = createBudget();
  const { save } = createSaver();
  const client = createFakeClient([
    reply(fixture('plan-long-headline.json')), reply(fixture('plan-good.json')),
    reply(fixture('text-made-up-number.json')), reply(fixture('text-good.json')),
  ]);
  const p = await planCall({ client, budget, job: JOB, images: IMAGES, thumbs: THUMBS, colours: COLOURS, save, log() {} });
  assert.equal(p.ok, true);
  const t = await textCall({ client, budget, job: JOB, plan: p.plan, save, log() {} });
  assert.equal(t.ok, true);
  assert.equal(budget.used(), 4);
  assert.equal(client.calls.length, 4);
});
