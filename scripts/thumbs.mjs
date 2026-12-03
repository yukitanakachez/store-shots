#!/usr/bin/env node
// Writes a small JPEG (as wrapped base64) and the dominant colour of each accepted image.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { jobPaths } from '../lib/paths.mjs';

const hex = (n) => n.toString(16).padStart(2, '0');

export async function thumbs(paths, options = {}) {
  const input = paths.input || join(paths.job, 'input');
  const job = JSON.parse(await readFile(join(paths.work, 'job.json'), 'utf8'));
  await mkdir(join(paths.work, 'thumbs'), { recursive: true });
  const colours = [];
  for (const img of job.images) {
    const file = join(input, img.path);
    const jpeg = await sharp(file)
      .rotate()
      .resize({ width: 768, height: 768, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 80 })
      .toBuffer();
    const nn = String(img.index).padStart(2, '0');
    const wrapped = jpeg.toString('base64').match(/.{1,76}/g).join('\n') + '\n';
    await writeFile(join(paths.work, 'thumbs', `${nn}.b64`), wrapped);
    const { dominant } = await sharp(file).stats();
    colours.push({ index: img.index, dominant: `#${hex(dominant.r)}${hex(dominant.g)}${hex(dominant.b)}` });
  }
  await writeFile(join(paths.work, 'colours.json'), JSON.stringify(colours, null, 2));
  return colours;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const paths = jobPaths(process.env);
    const r = await thumbs({ ...paths, input: join(paths.job, 'input') });
    console.log(`thumbs: ${r.length} images prepared`);
  } catch (e) {
    console.error(`thumbs failed: ${e.message}`);
    process.exit(1);
  }
}
