import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import sharp from 'sharp';
import { pack } from '../scripts/pack.mjs';
import { verify } from '../scripts/verify.mjs';
import { pngHeader } from '../lib/png-header.mjs';
import { setsFor, FEATURE, OVERVIEW } from '../lib/sizes.mjs';

const cache = new Map();
const png = async (w, h, channels = 3) => {
  const k = `${w}x${h}x${channels}`;
  if (!cache.has(k)) cache.set(k, await sharp({ create: { width: w, height: h, channels, background: channels === 4 ? { r: 50, g: 90, b: 140, alpha: 0.5 } : '#336699' } }).png({ compressionLevel: 9 }).toBuffer());
  return cache.get(k);
};
const long = 'Sentence one. '.repeat(30);
const TEXT = { app_store: { subtitle: 'Sub', promotional_text: 'Promo', keywords: 'a,b', description: long }, google_play: { short_description: 'Short', full_description: long } };

// One phone and one tablet screenshot, so all five sets are made.
async function makeJob(text = TEXT) {
  const job = mkdtempSync(join(tmpdir(), 'ss-verify-'));
  const paths = { job, work: join(job, 'work'), output: join(job, 'output') };
  const images = [{ index: 1, slot: 1, name: 'a.png', kind: 'phone' }, { index: 2, slot: 1, name: 'b.png', kind: 'tablet' }];
  const w = (rel, data) => { mkdirSync(dirname(join(paths.work, rel)), { recursive: true }); writeFileSync(join(paths.work, rel), data); };
  w('job.json', JSON.stringify({ request: 'Make my images for screens 1 and 2', params: { app_name: 'Lapwing', what_it_does: 'Tracks runs', brand_color: '#102030' }, images, notUsed: [] }));
  w('plan.json', JSON.stringify({
    theme: { background_from: '#102030', background_to: '#203040', headline_color: '#ffffff' },
    images: images.map((i) => ({ index: i.index, headline: `Run ${i.index} times`, subline: 'Keep going', shows: 's' })), feature_tagline: 'Run more' }));
  w('text.json', JSON.stringify(text));
  for (const s of setsFor(images)) w(`out/${s.folder}/01.png`, await png(s.width, s.height));
  w(`out/${FEATURE.file}`, await png(FEATURE.width, FEATURE.height));
  w('overview.png', await png(OVERVIEW.width, OVERVIEW.height));
  for (const s of setsFor(images)) w(`render-${s.id}.json`, JSON.stringify({ images: [{ fitted: true }] }));
  w('render-feature.json', JSON.stringify({ images: [{ fitted: true }] }));
  await pack(paths);
  return { job, paths, images, w };
}

const status = (r) => Object.fromEntries(r.checks.map((c) => [c.name, c.pass]));
const failing = (r) => r.checks.filter((c) => !c.pass).map((c) => c.name);

test('pngHeader reads the IHDR chunk', async () => {
  assert.deepEqual(pngHeader(await png(7, 9)), { width: 7, height: 9, bitDepth: 8, colourType: 2 });
  assert.equal(pngHeader(await png(7, 9, 4)).colourType, 6);
  assert.equal(pngHeader(Buffer.from('not a png at all, really not')), null);
  assert.equal(pngHeader(new Uint8Array(0)), null);
});

test('verify: a good job passes every check and lists files and entries', async () => {
  const { job, paths } = await makeJob();
  const r = await verify(paths);
  assert.deepEqual(failing(r), []);
  assert.deepEqual(r.files.map((f) => f.path), ['store-shots.zip', 'preview.html', 'store-text.md', 'overview.png']);
  assert.ok(r.files.every((f) => f.bytes > 0));
  const names = r.zipEntries.map((e) => e.name).sort();
  assert.deepEqual(names, ['README.txt', 'app-store/ipad-13/01.png', 'app-store/iphone-6.5/01.png', 'app-store/iphone-6.9/01.png',
    'google-play/feature-graphic.png', 'google-play/phone/01.png', 'google-play/tablet-10/01.png', 'store-text.md']);
  const s = status(r);
  for (const n of ['app-store/iphone-6.9: 1 images, one for each phone screenshot', 'app-store/ipad-13: every image is 2064 x 2752',
    'every image is 8-bit RGB without alpha', 'google-play/feature-graphic.png is 1024 x 500', 'overview.png is 2000 x 880',
    'every headline fits its box', 'headline contrast is at least 4.5:1', 'App Store subtitle is at most 30 characters',
    'App Store description is 300 to 4000 characters', 'Google Play short description is at most 80 characters',
    'no number in the text that is not in the request', 'no claim word in the text', "preview.html links to the agent's page",
    'preview.html asks no other site for anything']) assert.equal(s[n], true, n);
  assert.deepEqual(JSON.parse(readFileSync(join(paths.work, 'verify.json'), 'utf8')), r);
  rmSync(job, { recursive: true });
});

test('verify: a wrong-sized PNG fails that set only', async () => {
  const { job, paths, w } = await makeJob();
  w('out/google-play/phone/01.png', await png(1080, 1900));
  await pack(paths);
  const r = await verify(paths);
  assert.deepEqual(failing(r), ['google-play/phone: every image is 1080 x 1920']);
  rmSync(job, { recursive: true });
});

test('verify: a PNG with alpha fails the RGB check', async () => {
  const { job, paths, w } = await makeJob();
  w('out/app-store/iphone-6.5/01.png', await png(1242, 2688, 4));
  await pack(paths);
  assert.deepEqual(failing(await verify(paths)), ['every image is 8-bit RGB without alpha']);
  rmSync(job, { recursive: true });
});

test('verify: a missing image fails the count check, and verify does not crash', async () => {
  const { job, paths } = await makeJob();
  rmSync(join(paths.output, 'store-shots.zip'));
  const { zipSync } = await import('fflate');
  const entries = { 'README.txt': new Uint8Array([65]), 'store-text.md': new TextEncoder().encode(readFileSync(join(paths.output, 'store-text.md'))) };
  entries['app-store/iphone-6.9/02.png'] = new Uint8Array([1]);
  writeFileSync(join(paths.output, 'store-shots.zip'), zipSync(entries));
  const r = await verify(paths);
  const s = status(r);
  assert.equal(s['app-store/iphone-6.9: 1 images, one for each phone screenshot'], false);
  assert.equal(s['app-store/ipad-13: 1 images, one for each tablet screenshot'], false);
  rmSync(join(paths.output, 'overview.png'));
  const r2 = await verify(paths);
  assert.deepEqual(r2.files.find((f) => f.path === 'overview.png'), { path: 'overview.png', bytes: 0 });
  assert.equal(status(r2)['overview.png is 2000 x 880'], false);
  rmSync(paths.output, { recursive: true });
  const r3 = await verify(paths);
  assert.ok(r3.files.every((f) => f.bytes === 0));
  assert.equal(status(r3)['preview.html links to the agent\'s page'], false);
  rmSync(job, { recursive: true });
});

async function withStoreText(edit) {
  const j = await makeJob();
  const p = join(j.paths.output, 'store-text.md');
  const md = edit(readFileSync(p, 'utf8'));
  // Put the edited store-text.md into the zip, as the harness would read it.
  const { unzipSync, zipSync } = await import('fflate');
  const zp = join(j.paths.output, 'store-shots.zip');
  const zip = unzipSync(new Uint8Array(readFileSync(zp)));
  zip['store-text.md'] = new TextEncoder().encode(md);
  writeFileSync(zp, zipSync(Object.fromEntries(Object.entries(zip).map(([k, v]) => [k, [v, { level: 0 }]]))));
  return j;
}

test('verify: a 31-character subtitle fails its check', async () => {
  const { job, paths } = await withStoreText((md) => md.replace('\nSub\n', `\n${'x'.repeat(31)}\n`));
  assert.deepEqual(failing(await verify(paths)), ['App Store subtitle is at most 30 characters']);
  rmSync(job, { recursive: true });
});

test('verify: a made-up number fails', async () => {
  const { job, paths } = await withStoreText((md) => md.replace('\nPromo\n', '\nJoin 5000 runners\n'));
  assert.deepEqual(failing(await verify(paths)), ['no number in the text that is not in the request']);
  rmSync(job, { recursive: true });
});

test('verify: the word free fails', async () => {
  const { job, paths } = await withStoreText((md) => md.replace('\nShort\n', '\nFree to use\n'));
  assert.deepEqual(failing(await verify(paths)), ['no claim word in the text']);
  rmSync(job, { recursive: true });
});

test('verify: a claim word in a headline fails', async () => {
  const { job, paths, w } = await makeJob();
  const plan = JSON.parse(readFileSync(join(paths.work, 'plan.json'), 'utf8'));
  plan.feature_tagline = 'The best app';
  w('plan.json', JSON.stringify(plan));
  assert.deepEqual(failing(await verify(paths)), ['no claim word in the text']);
  rmSync(job, { recursive: true });
});

test('verify: a render report with fitted false fails, and so does a missing one', async () => {
  const { job, paths, w } = await makeJob();
  w('render-play-phone.json', JSON.stringify({ images: [{ fitted: true }, { fitted: false }] }));
  assert.deepEqual(failing(await verify(paths)), ['every headline fits its box']);
  w('render-play-phone.json', JSON.stringify({ images: [{ fitted: true }] }));
  rmSync(join(paths.work, 'render-feature.json'));
  assert.deepEqual(failing(await verify(paths)), ['every headline fits its box']);
  rmSync(job, { recursive: true });
});

test('verify: low headline contrast fails', async () => {
  const { job, paths, w } = await makeJob();
  const plan = JSON.parse(readFileSync(join(paths.work, 'plan.json'), 'utf8'));
  plan.theme.background_to = '#eeeeee';
  w('plan.json', JSON.stringify(plan));
  assert.deepEqual(failing(await verify(paths)), ['headline contrast is at least 4.5:1']);
  rmSync(job, { recursive: true });
});

test('verify: a page that asks another site fails, the real page passes', async () => {
  const { job, paths } = await makeJob();
  const name = 'preview.html asks no other site for anything';
  assert.equal(status(await verify(paths))[name], true);
  const p = join(paths.output, 'preview.html');
  writeFileSync(p, readFileSync(p, 'utf8').replace('</body>', '<img src="https://example.com/a.png"></body>'));
  const r = await verify(paths);
  assert.equal(status(r)[name], false);
  assert.ok(!JSON.stringify(r).includes('example.com'));
  rmSync(job, { recursive: true });
});
