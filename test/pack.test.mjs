import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { unzipSync } from 'fflate';
import sharp from 'sharp';
import { pack } from '../scripts/pack.mjs';
import { setsFor } from '../lib/sizes.mjs';
import { pageAsksNoOtherSite } from '../lib/page-check.mjs';

const png = (w = 20, h = 40) => sharp({ create: { width: w, height: h, channels: 3, background: '#336699' } }).png().toBuffer();
const long = 'Sentence one. '.repeat(30);

async function makeJob(kinds) {
  const job = mkdtempSync(join(tmpdir(), 'ss-pack-'));
  const paths = { job, work: join(job, 'work'), output: join(job, 'output') };
  const images = kinds.map((kind, k) => ({ index: k + 1, slot: k + 1, path: `${k}.png`, name: `${k}.png`, kind, width: 20, height: 40, bytes: 1 }));
  const w = (rel, data) => { mkdirSync(dirname(join(paths.work, rel)), { recursive: true }); writeFileSync(join(paths.work, rel), data); };
  w('job.json', JSON.stringify({ request: 'r', params: { app_name: 'Lapwing *Run*', what_it_does: 'x', brand_color: '#336699' }, images, notUsed: [] }));
  w('plan.json', JSON.stringify({ theme: {}, images: images.map((i) => ({ index: i.index, headline: `Headline ${i.index}`, shows: 's' })), feature_tagline: 'Tag' }));
  w('text.json', JSON.stringify({ app_store: { subtitle: 'Sub', promotional_text: 'Promo', keywords: 'a,b', description: long }, google_play: { short_description: 'Short', full_description: long } }));
  const expected = ['README.txt', 'store-text.md', 'google-play/feature-graphic.png'];
  for (const s of setsFor(images)) for (const i of images.filter((x) => x.kind === s.kind)) {
    const rel = `${s.folder}/${String(i.slot).padStart(2, '0')}.png`;
    w(`out/${rel}`, await png()); expected.push(rel);
  }
  w('out/google-play/feature-graphic.png', await png(60, 30));
  w('overview.png', await png(80, 30));
  return { job, paths, expected: expected.sort() };
}

for (const [name, kinds] of [['phone only', ['phone', 'phone']], ['phone and tablet', ['phone', 'tablet', 'phone']]]) {
  test(`pack: ${name}`, async () => {
    const { job, paths, expected } = await makeJob(kinds);
    const report = await pack(paths);
    const zip = unzipSync(new Uint8Array(readFileSync(join(paths.output, 'store-shots.zip'))));
    assert.deepEqual(Object.keys(zip).sort(), expected);
    assert.equal(Buffer.from(zip['app-store/iphone-6.9/01.png']).compare(readFileSync(join(paths.work, 'out/app-store/iphone-6.9/01.png'))), 0);
    for (const f of ['store-shots.zip', 'preview.html', 'store-text.md', 'overview.png']) assert.ok(existsSync(join(paths.output, f)), f);
    assert.ok(readFileSync(join(paths.output, 'store-text.md'), 'utf8').startsWith('# Lapwing \\*Run\\*: store text\n'));
    assert.equal(pageAsksNoOtherSite(readFileSync(join(paths.output, 'preview.html'), 'utf8')).pass, true);
    assert.deepEqual(JSON.parse(readFileSync(join(paths.work, 'pack.json'), 'utf8')), report);
    assert.equal(Object.keys(zip).some((n) => n.includes('tablet') || n.includes('ipad')), kinds.includes('tablet'));
    rmSync(job, { recursive: true });
  });
}

test('pack: a missing image is an error and nothing is packed', async () => {
  const { job, paths } = await makeJob(['phone']);
  rmSync(join(paths.work, 'out/app-store/iphone-6.5/01.png'));
  await assert.rejects(() => pack(paths), /missing/);
  assert.equal(existsSync(join(paths.output, 'store-shots.zip')), false);
  rmSync(job, { recursive: true });
});
