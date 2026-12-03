import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { inspect } from '../scripts/inspect.mjs';

const mk = () => {
  const job = mkdtempSync(join(tmpdir(), 'ss-inspect-'));
  return { job, work: join(job, 'work'), input: join(job, 'input') };
};
const raw = (w, h) => ({ create: { width: w, height: h, channels: 3, background: '#336699' } });

test('inspect reads sub-folders, formats, sizes and others', async () => {
  const p = mk();
  mkdirSync(join(p.input, 'sub/deep'), { recursive: true });
  await sharp(raw(40, 80)).png().toFile(join(p.input, 'a.PNG'));
  await sharp(raw(30, 60)).jpeg().toFile(join(p.input, 'sub/b.jpg'));
  await sharp(raw(20, 50)).webp().toFile(join(p.input, 'sub/deep/c.webp'));
  writeFileSync(join(p.input, 'broken.png'), 'not an image');
  writeFileSync(join(p.input, 'notes.txt'), 'hello');
  await sharp(raw(10, 10)).gif().toFile(join(p.input, 'g.jpeg')).catch(() => {});
  const r = await inspect(p);
  const by = Object.fromEntries(r.files.map((x) => [x.path, x]));
  assert.equal(by['a.PNG'].format, 'png');
  assert.equal(by['a.PNG'].width, 40);
  assert.equal(by['a.PNG'].height, 80);
  assert.equal(by['a.PNG'].readable, true);
  assert.ok(by['a.PNG'].bytes > 0);
  assert.equal(by['sub/b.jpg'].format, 'jpeg');
  assert.equal(by['sub/deep/c.webp'].format, 'webp');
  assert.equal(by['sub/deep/c.webp'].height, 50);
  assert.equal(by['broken.png'].readable, false);
  assert.equal(by['broken.png'].width, undefined);
  assert.deepEqual(r.others, ['notes.txt']);
  assert.deepEqual(JSON.parse(readFileSync(join(p.work, 'inspect.json'), 'utf8')), r);
  rmSync(p.job, { recursive: true });
});

test('inspect applies EXIF orientation to the sizes', async () => {
  const p = mk();
  mkdirSync(p.input, { recursive: true });
  await sharp(raw(40, 80)).withMetadata({ orientation: 6 }).jpeg().toFile(join(p.input, 'r.jpg'));
  const r = await inspect(p);
  assert.equal(r.files[0].width, 80);
  assert.equal(r.files[0].height, 40);
  rmSync(p.job, { recursive: true });
});

test('inspect treats an unsupported format as unreadable', async () => {
  const p = mk();
  mkdirSync(p.input, { recursive: true });
  await sharp(raw(10, 10)).gif().toFile(join(p.input, 'x.png'));
  const r = await inspect(p);
  assert.equal(r.files[0].readable, false);
  rmSync(p.job, { recursive: true });
});

test('inspect on a missing or empty input folder gives empty lists', async () => {
  const p = mk();
  assert.deepEqual(await inspect(p), { files: [], others: [] });
  mkdirSync(p.input, { recursive: true });
  assert.deepEqual(await inspect(p), { files: [], others: [] });
  rmSync(p.job, { recursive: true });
});
