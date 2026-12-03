// The whole job end to end with the real scripts and Chrome, without Claude (the fake client answers).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { runJob } from '../agent.mjs';
import { startFakeToolServer } from '../local/fake-tool-server.mjs';
import { findChrome } from '../local/find-chrome.mjs';
import { createMcpClient } from '../lib/mcp.mjs';
import { createFakeClient, fixture, reply } from './fixtures/fake-client.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const LAPWING = ['phone-1-swim.png', 'phone-2-history.png', 'phone-3-goals.png', 'tablet-1-dashboard.png', 'tablet-2-goals.png'];
const CHROME = findChrome();

function jobFolder() {
  const job = mkdtempSync(join(tmpdir(), 'ss-local-'));
  for (const d of ['input', 'work', 'output', 'tool-output']) mkdirSync(join(job, d), { recursive: true });
  return job;
}

test('a full Lapwing job with the fake client gives the five output files and no FAIL', { skip: CHROME ? false : 'no Chrome found on this machine', timeout: 400_000 }, async () => {
  const job = jobFolder();
  const paths = { job, agent: ROOT, work: join(job, 'work'), output: join(job, 'output'), toolOutput: join(job, 'tool-output') };
  for (const f of LAPWING) copyFileSync(join(ROOT, 'samples', 'lapwing', f), join(job, 'input', f));
  const server = await startFakeToolServer({ paths, commandEnv: { CHROME_PATH: CHROME } });
  try {
    const mcp = createMcpClient({ url: server.url, token: server.token });
    await mcp.init();
    const client = createFakeClient([reply(fixture('plan-lapwing.json')), reply(fixture('text-lapwing.json'))]);
    const logs = [];
    const request = { request: 'Sporty and clear, for people who swim laps to stay fit.', params: { app_name: 'Lapwing', what_it_does: 'Counts your pool laps and shows your swimming progress week by week.', brand_color: '#1273c4' } };
    const out = await runJob({ request, mcp, paths, getClient: async () => client, log: (l) => logs.push(l) });
    assert.equal(out.ok, true, logs.join('\n'));
    assert.equal(client.calls.length, 2);

    const names = readdirSync(paths.output).sort();
    assert.deepEqual(names, ['overview.png', 'preview.html', 'result.md', 'store-shots.zip', 'store-text.md']);
    const md = readFileSync(join(paths.output, 'result.md'), 'utf8');
    assert.equal(md.split('\n')[0], '# Store listing images for Lapwing');
    assert.ok(!md.includes('FAIL'), md);
    const entries = Object.keys(unzipSync(new Uint8Array(readFileSync(join(paths.output, 'store-shots.zip')))));
    const under = (p) => entries.filter((e) => e.startsWith(p) && e.endsWith('.png')).length;
    assert.equal(under('app-store/iphone-6.9/'), 3);
    assert.equal(under('google-play/phone/'), 3);
    assert.equal(under('app-store/ipad-13/'), 2);
    assert.equal(under('google-play/tablet-10/'), 2);
    assert.match(md, /app-store\/iphone-6\.9\/.*3 images/);
    assert.match(md, /google-play\/phone\/.*3 images/);
    assert.match(md, /app-store\/ipad-13\/.*2 images/);
    assert.match(md, /google-play\/tablet-10\/.*2 images/);
  } finally {
    await server.close();
    rmSync(job, { recursive: true, force: true });
  }
});

test('the local runner ends with LOCAL_RUN_DIR and says what to send when a job is refused', { timeout: 60_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ss-req-'));
  const requestFile = join(dir, 'request.json');
  writeFileSync(requestFile, JSON.stringify({
    request: 'Listing images please',
    params: { what_it_does: 'Counts your pool laps and shows your swimming progress week by week.' },
    files: LAPWING.slice(0, 3).map((f) => `samples/lapwing/${f}`),
  }));
  const runs = join(ROOT, 'local-runs');
  const existed = existsSync(runs);
  const listing = existed ? new Set(readdirSync(runs)) : new Set();
  let stdout = '';
  try {
    const child = spawn(process.execPath, [join(ROOT, 'local/run-job.mjs'), '--request-file', requestFile], {
      cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
      env: { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR ?? tmpdir() },
    });
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', () => {});
    const code = await new Promise((done) => child.on('close', done));
    assert.equal(code, 0, stdout);
    const last = stdout.trimEnd().split('\n').at(-1);
    assert.match(last, /^LOCAL_RUN_DIR=/);
    const folder = last.slice('LOCAL_RUN_DIR='.length);
    const md = readFileSync(join(folder, 'output', 'result.md'), 'utf8');
    assert.match(md, /app name/i);
    assert.match(md, /Send/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    // Remove only what this test made: the printed folder's stamp, else whatever is new since the listing.
    const printed = /^LOCAL_RUN_DIR=(.*)$/m.exec(stdout)?.[1];
    const stamps = printed ? [relative(runs, resolve(printed, '..'))] : existsSync(runs) ? readdirSync(runs).filter((d) => !listing.has(d)) : [];
    for (const s of stamps) if (s && !s.startsWith('..') && !s.includes('/')) rmSync(join(runs, s), { recursive: true, force: true });
    if (!existed && existsSync(runs) && readdirSync(runs).length === 0) rmSync(runs, { recursive: true, force: true });
  }
});
