import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runJob, runMain } from '../agent.mjs';
import { createFakeClient, fixture, reply } from './fixtures/fake-client.mjs';

const PATHS = { job: '/job', agent: '/agent', work: '/job/work', output: '/job/output' };
const PARAMS = { app_name: 'Lapwing', what_it_does: 'Counts your pool laps and shows your swimming progress week by week.', brand_color: '#1273c4' };
const REQUEST = { request: 'Sporty and clear, for people who swim laps to stay fit.', params: PARAMS };

const img = (path, width, height) => ({ path, bytes: 1000, readable: true, format: 'png', width, height });
const INSPECT = { files: [img('phone-1.png', 1000, 2000), img('phone-2.png', 1000, 2000), img('phone-3.png', 1000, 2000), img('tablet-1.png', 1500, 2000), img('tablet-2.png', 1500, 2000)], others: ['notes.txt'] };

const VERIFY = {
  files: [{ path: 'store-shots.zip', bytes: 5000 }, { path: 'preview.html', bytes: 900 }, { path: 'store-text.md', bytes: 800 }, { path: 'overview.png', bytes: 700 }],
  zipEntries: [{ name: 'app-store/iphone-6.9/01.png', bytes: 100 }],
  checks: [{ name: 'every image is 8-bit RGB without alpha', pass: true }],
};

/** A fake tool server: records calls in `events`, answers from a file map, and plays each script's part. */
function fakeMcp({ events = [], inspect = INSPECT, exitCodes = {}, throwOn = null, storeTextTitle = '# Lapwing: store text' } = {}) {
  const files = new Map();
  const calls = [];
  const put = (p, t) => files.set(p, t);
  const scripts = {
    inspect: () => put('/job/work/inspect.json', JSON.stringify(inspect)),
    thumbs: () => {
      for (let i = 1; i <= 5; i++) put(`/job/work/thumbs/0${i}.b64`, 'QUJD\nREVG\n');
      put('/job/work/colours.json', JSON.stringify([1, 2, 3, 4, 5].map((index) => ({ index, dominant: '#102030' }))));
    },
    render: () => {},
    pack: () => put('/job/output/store-text.md', `${storeTextTitle}\n\nbody\n`),
    verify: () => put('/job/work/verify.json', JSON.stringify(VERIFY)),
  };
  return {
    files, calls,
    async init() {},
    async call(name, args) {
      calls.push({ name, args });
      if (name === 'progress') { events.push(`progress:${args.message}`); return { text: 'ok', isError: false }; }
      if (name === 'write_file') { put(args.path, args.content); events.push(`write:${args.path.replace('/job/', '')}`); return { text: '{}', isError: false }; }
      if (name === 'read_file') {
        if (!files.has(args.path)) return { text: 'no such file', isError: true };
        const text = files.get(args.path);
        return { text: JSON.stringify({ text, total_lines: text.split('\n').length, binary: false, size_bytes: text.length }), isError: false };
      }
      if (name === 'run_command') {
        const m = /scripts\/(\w+)\.mjs/.exec(args.command);
        const script = m[1];
        const set = /--set (\S+)/.exec(args.command)?.[1];
        events.push(set ? `${script}:${set}` : script);
        if (throwOn === script) throw new Error('tool server went away at /secret/path');
        scripts[script]();
        const exit_code = exitCodes[script] ?? 0;
        return { text: JSON.stringify({ exit_code, timed_out: false, stdout: '', stderr: 'boom at /secret/path' }), isError: false };
      }
      throw new Error(`unexpected tool ${name}`);
    },
  };
}

function clientSource(replies, events = []) {
  const client = createFakeClient(replies, events);
  const state = { asked: 0, client };
  state.getClient = async () => { state.asked += 1; return client; };
  return state;
}

const goodReplies = () => [reply(fixture('plan-lapwing.json')), reply(fixture('text-lapwing.json'))];
const result = (mcp) => mcp.files.get('/job/output/result.md');
const CRASH = /^# The job could not be finished/;
const run = (args) => runJob({ request: REQUEST, paths: PATHS, log: () => {}, ...args });

for (const [label, request] of [
  ['a missing app_name', { request: 'x', params: { what_it_does: PARAMS.what_it_does } }],
]) {
  test(`${label} is refused with no client and no Claude call`, async () => {
    const mcp = fakeMcp();
    const src = clientSource([]);
    const logs = [];
    const out = await run({ request, mcp, getClient: src.getClient, log: (l) => logs.push(l) });
    assert.equal(out.ok, false);
    assert.notEqual(out.failed, true);
    assert.equal(src.asked, 0);
    assert.equal(src.client.calls.length, 0);
    assert.match(result(mcp), /^# /);
    assert.ok(logs.some((l) => l.startsWith('stopped: ')));
    assert.equal(mcp.calls.filter((c) => c.name === 'run_command').length, 0);
  });
}

test('two images are refused after inspect, with no client and no Claude call', async () => {
  const mcp = fakeMcp({ inspect: { files: INSPECT.files.slice(0, 2), others: [] } });
  const src = clientSource([]);
  const logs = [];
  const out = await run({ mcp, getClient: src.getClient, log: (l) => logs.push(l) });
  assert.equal(out.ok, false);
  assert.notEqual(out.failed, true);
  assert.equal(src.asked, 0);
  assert.match(result(mcp), /found 2 images|I found 2 images/);
  assert.ok(logs.some((l) => l.startsWith('stopped: ')));
  assert.ok(!mcp.files.has('/job/work/job.json'));
  assert.equal(mcp.calls.filter((c) => c.name === 'progress').length, 0);
});

test('a good job: progress, scripts, calls and result.md in the design order', async () => {
  const events = [];
  const mcp = fakeMcp({ events });
  const src = clientSource(goodReplies(), events);
  const logs = [];
  const out = await run({ mcp, getClient: src.getClient, log: (l) => logs.push(l) });
  assert.equal(out.ok, true);
  assert.equal(src.asked, 1);
  assert.equal(src.client.calls.length, 2);

  const progress = mcp.calls.filter((c) => c.name === 'progress').map((c) => c.args.message);
  assert.deepEqual(progress, ['Checking your screenshots', 'Writing the headlines', 'Writing the store text', 'Drawing the listing images', 'Packing the files', 'Done']);

  const steps = events.filter((e) => !e.startsWith('write:') || e === 'write:output/result.md').filter((e) => !e.startsWith('save:'));
  const calls = steps.filter((e) => /^(inspect|thumbs|render|pack|verify|call)/.test(e) || e === 'write:output/result.md');
  assert.deepEqual(calls, ['inspect', 'thumbs', 'call', 'call', 'render:iphone-6.9', 'render:iphone-6.5', 'render:play-phone', 'render:ipad-13', 'render:play-tablet-10', 'render:feature', 'render:overview', 'pack', 'verify', 'write:output/result.md']);
  const firstRender = events.findIndex((e) => e.startsWith('render:'));
  assert.ok(events.indexOf('progress:Writing the store text') < firstRender);
  assert.equal(events.filter((e) => e === 'call').length, 2);
  assert.ok(events.lastIndexOf('call') < firstRender);

  for (const c of mcp.calls.filter((c) => c.name === 'run_command')) {
    assert.equal(c.args.timeout_seconds, 240);
    assert.match(c.args.command, /^node "\/agent\/scripts\/\w+\.mjs"/);
  }
  const job = JSON.parse(mcp.files.get('/job/work/job.json'));
  assert.equal(job.request, REQUEST.request);
  assert.deepEqual(job.params, PARAMS);
  assert.equal(job.images.length, 5);
  assert.deepEqual(job.notUsed, ['notes.txt']);

  const md = result(mcp);
  assert.equal(md.split('\n')[0], '# Store listing images for Lapwing');
  assert.match(md, /result\.md and store-text\.md name the app: pass/);
  assert.match(md, /Headlines \(5\):/);
  assert.match(md, /phone-1\.png \(phone\): Count every pool lap/);
  assert.ok(!md.includes('FAIL'));
  const evidence = logs.find((l) => l.startsWith('EVIDENCE'));
  assert.ok(evidence);
  assert.ok(evidence.includes('result.md and store-text.md name the app: pass'));
  assert.ok(logs.some((l) => l.startsWith('Headlines (5):')));
});

test('a store-text.md that does not name the app shows a FAIL and the job still delivers', async () => {
  const mcp = fakeMcp({ storeTextTitle: '# Other: store text' });
  const out = await run({ mcp, getClient: clientSource(goodReplies()).getClient });
  assert.equal(out.ok, true);
  assert.match(result(mcp), /result\.md and store-text\.md name the app: FAIL/);
});

test('a phone-only job renders only the phone sets, feature and overview', async () => {
  const events = [];
  const mcp = fakeMcp({ events, inspect: { files: INSPECT.files.slice(0, 3), others: [] } });
  const plan = fixture('plan-lapwing.json');
  plan.images = plan.images.slice(0, 3);
  await run({ mcp, getClient: clientSource([reply(plan), reply(fixture('text-lapwing.json'))], events).getClient });
  assert.deepEqual(events.filter((e) => e.startsWith('render:')), ['render:iphone-6.9', 'render:iphone-6.5', 'render:play-phone', 'render:feature', 'render:overview']);
});

test('a Claude refusal writes the plain note after one call and delivers nothing', async () => {
  const events = [];
  const mcp = fakeMcp({ events });
  const src = clientSource([reply(null, { stop_reason: 'refusal' })], events);
  const logs = [];
  const out = await run({ mcp, getClient: src.getClient, log: (l) => logs.push(l) });
  assert.equal(out.ok, false);
  assert.equal(out.failed, true);
  assert.equal(out.reason, 'refusal');
  assert.equal(src.client.calls.length, 1);
  assert.match(result(mcp), /the headlines could not be written for these screenshots/);
  assert.ok(logs.includes('stopped: refusal'));
  assert.ok(!events.some((e) => e.startsWith('render:')));
});

test('a twice-broken text reply stops with the plain note and no drawing', async () => {
  const events = [];
  const mcp = fakeMcp({ events });
  const bad = fixture('text-made-up-number.json');
  const src = clientSource([reply(fixture('plan-lapwing.json')), reply(bad), reply(bad)], events);
  const out = await run({ mcp, getClient: src.getClient });
  assert.equal(out.failed, true);
  assert.equal(out.reason, 'invalid');
  assert.match(result(mcp), /could not be written within the stores' rules this time/);
  assert.ok(!events.some((e) => e.startsWith('render:')));
});

// main()'s path: the request is read from a file, and a crash leaves exactly the plain note and exit code 1.
async function mainWith(opts, replies = []) {
  const dir = mkdtempSync(join(tmpdir(), 'ss-main-'));
  const requestFile = join(dir, 'request.json');
  writeFileSync(requestFile, JSON.stringify(REQUEST));
  const mcp = fakeMcp(opts);
  const src = clientSource(replies);
  const realError = console.error;
  const errors = [];
  console.error = (...a) => errors.push(a.join(' '));
  try {
    const code = await runMain({ mcp, paths: PATHS, requestFile, getClient: src.getClient, log: () => {} });
    return { code, mcp, src, errors };
  } finally {
    console.error = realError;
    rmSync(dir, { recursive: true, force: true });
  }
}

const PLAIN_CRASH = '# The job could not be finished\n\nSomething went wrong on our side. Please try again.\n';

for (const [label, opts] of [['an exit code of 1', { exitCodes: { render: 1 } }], ['a thrown error', { throwOn: 'thumbs' }]]) {
  test(`${label} from run_command gives exit code 1 and exactly the plain crash note`, async () => {
    const { code, mcp, errors } = await mainWith(opts, goodReplies());
    assert.equal(code, 1);
    assert.equal(result(mcp), PLAIN_CRASH);
    assert.ok(!/secret|\/job|\/agent|Error|boom/.test(result(mcp)));
    assert.ok(errors.length > 0, 'the error goes to stderr');
  });
}

test('main gives exit code 1 after a Claude refusal and 0 after an input refusal', async () => {
  const refused = await mainWith({}, [reply(null, { stop_reason: 'refusal' })]);
  assert.equal(refused.code, 1);
  assert.match(result(refused.mcp), /the headlines could not be written/);
  const good = await mainWith({}, goodReplies());
  assert.equal(good.code, 0);
});
