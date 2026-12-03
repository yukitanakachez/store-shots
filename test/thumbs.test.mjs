import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { thumbs } from '../scripts/thumbs.mjs';

test('thumbs writes wrapped base64 JPEGs and colours.json', async () => {
  const job = mkdtempSync(join(tmpdir(), 'ss-thumbs-'));
  const p = { job, work: join(job, 'work'), input: join(job, 'input') };
  mkdirSync(p.input, { recursive: true });
  mkdirSync(p.work, { recursive: true });
  await sharp({ create: { width: 1000, height: 2000, channels: 3, background: '#ff0000' } }).png().toFile(join(p.input, 'a.png'));
  await sharp({ create: { width: 300, height: 600, channels: 3, background: '#0000ff' } }).png().toFile(join(p.input, 'b.png'));
  const img = (index, path, w, h) => ({ index, slot: index, path, name: path, kind: 'phone', width: w, height: h, bytes: 1 });
  writeFileSync(join(p.work, 'job.json'), JSON.stringify({
    request: 'r', params: { app_name: 'A', what_it_does: 'does things well', brand_color: null },
    images: [img(1, 'a.png', 1000, 2000), img(2, 'b.png', 300, 600)], notUsed: [],
  }));
  await thumbs(p);
  const t1 = readFileSync(join(p.work, 'thumbs/01.b64'), 'utf8');
  const lines = t1.trimEnd().split('\n');
  assert.ok(lines.length > 1);
  for (const l of lines.slice(0, -1)) assert.equal(l.length, 76);
  assert.ok(lines.at(-1).length <= 76 && lines.at(-1).length > 0);
  const m = await sharp(Buffer.from(lines.join(''), 'base64')).metadata();
  assert.equal(m.format, 'jpeg');
  assert.equal(Math.max(m.width, m.height), 768);
  const m2 = await sharp(Buffer.from(readFileSync(join(p.work, 'thumbs/02.b64'), 'utf8').replace(/\n/g, ''), 'base64')).metadata();
  assert.equal(Math.max(m2.width, m2.height), 600); // not enlarged
  const colours = JSON.parse(readFileSync(join(p.work, 'colours.json'), 'utf8'));
  assert.equal(colours.length, 2);
  assert.equal(colours[0].index, 1);
  assert.match(colours[0].dominant, /^#[0-9a-f]{6}$/);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colours[0].dominant.slice(i, i + 2), 16));
  assert.ok(r > 200 && g < 60 && b < 60);
  assert.equal(colours[1].index, 2);
  rmSync(job, { recursive: true });
});
