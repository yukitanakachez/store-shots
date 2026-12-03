import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, copyFile, writeFile, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { findChrome } from '../local/find-chrome.mjs';
import { jobPaths } from '../lib/paths.mjs';
import { SETS, FEATURE, OVERVIEW } from '../lib/sizes.mjs';

const chrome = findChrome();
if (!chrome) console.log('render.test: skipped, no Chrome found on this computer');

test('render draws sets, feature and overview', { skip: chrome ? false : 'no Chrome found', timeout: 240000 }, async () => {
  process.env.CHROME_PATH = chrome;
  const { render } = await import('../scripts/render.mjs');
  const job = await mkdtemp(join(tmpdir(), 'render-'));
  if (process.env.KEEP) console.log(job);
  const paths = { ...jobPaths({ AGENT_JOB_ROOT: job, AGENT_ROOT: process.cwd() }), input: join(job, 'input') };
  await mkdir(join(paths.input, 'shots'), { recursive: true });
  await mkdir(paths.work, { recursive: true });
  const names = [['phone', 'phone-1-swim.png'], ['phone', 'phone-2-history.png'], ['phone', 'phone-3-goals.png'],
    ['tablet', 'tablet-1-dashboard.png'], ['tablet', 'tablet-2-goals.png']];
  const images = [];
  for (const [i, [kind, name]] of names.entries()) {
    await copyFile(join('samples/lapwing', name), join(paths.input, 'shots', name));
    const m = await sharp(join('samples/lapwing', name)).metadata();
    images.push({ index: i + 1, slot: kind === 'phone' ? i + 1 : i - 2, path: `shots/${name}`, name, kind, width: m.width, height: m.height, bytes: 1 });
  }
  await writeFile(join(paths.work, 'job.json'), JSON.stringify({ request: 'r', params: { app_name: 'Lapwing', what_it_does: 'x', brand_color: '#2255aa' }, images, notUsed: [] }));
  await writeFile(join(paths.work, 'plan.json'), JSON.stringify({
    theme: { background_from: '#102a54', background_to: '#2e6bd1', font: 'outfit', frame: 'dark', headline_color: '#ffffff', contrast: 10 },
    images: images.map((i) => ({ index: i.index, headline: 'Track every lap you swim, in 34 chars', subline: 'Simple <and> clear', shows: 's' })),
    feature_tagline: 'Swim smarter every day',
  }));

  const wanted = [['play-phone', SETS.find((s) => s.id === 'play-phone'), ['google-play/phone/01.png', 'google-play/phone/03.png']],
    ['ipad-13', SETS.find((s) => s.id === 'ipad-13'), ['app-store/ipad-13/01.png', 'app-store/ipad-13/02.png']],
    ['feature', FEATURE, ['google-play/feature-graphic.png']],
    ['iphone-6.9', SETS.find((s) => s.id === 'iphone-6.9'), ['app-store/iphone-6.9/01.png']],
    ['overview', OVERVIEW, ['overview.png']]];
  for (const [id, size, files] of wanted) {
    const report = await render(paths, { set: id });
    assert.equal(report.set, id);
    assert.equal(report.width, size.width);
    assert.ok(report.images.length >= 1 && report.images.every((i) => i.fitted === true), `${id} fitted`);
    const saved = JSON.parse(await readFile(join(paths.work, `render-${id}.json`), 'utf8'));
    assert.deepEqual(saved, report);
    for (const f of files) {
      const buf = await readFile(join(paths.work, f === 'overview.png' ? '' : 'out', f));
      assert.equal(buf.readUInt32BE(16), size.width, f);
      assert.equal(buf.readUInt32BE(20), size.height, f);
      assert.equal(buf[24], 8, f); // bit depth
      assert.equal(buf[25], 2, f); // colour type: RGB
      const meta = await sharp(buf).metadata();
      assert.equal(meta.space, 'srgb', f);
    }
  }
  // A long app name in capitals must shrink to fit, and the report must say so.
  const jobJson = JSON.parse(await readFile(join(paths.work, 'job.json'), 'utf8'));
  jobJson.params.app_name = 'MARATHON SWIM WORKOUT LOG PLUS';
  assert.equal(jobJson.params.app_name.length, 30);
  await writeFile(join(paths.work, 'job.json'), JSON.stringify(jobJson));
  const wide = await render(paths, { set: 'feature' });
  assert.ok(wide.images.every((i) => i.fitted === true), 'long app name fitted');
  assert.ok(wide.images[0].scale < 1, 'long app name was shrunk');
  assert.equal((await readdir(join(paths.work, 'out/app-store/iphone-6.9'))).length, 3);
});
