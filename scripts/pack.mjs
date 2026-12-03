#!/usr/bin/env node
// Packs work/out/ with the store text and the README into output/store-shots.zip, and makes the preview page.
import { readdir, readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { zipSync } from 'fflate';
import sharp from 'sharp';
import { jobPaths } from '../lib/paths.mjs';
import { setsFor, FEATURE } from '../lib/sizes.mjs';
import { buildStoreText, buildReadme } from '../lib/store-text.mjs';
import { previewPage } from '../lib/preview-page.mjs';

async function walk(dir, out = []) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) await walk(p, out);
    else if (e.isFile()) out.push(p);
  }
  return out;
}

const readJson = async (p, name) => {
  try { return JSON.parse(await readFile(p, 'utf8')); } catch { throw new Error(`${name} is missing or unreadable`); }
};
const need = async (p, name) => {
  try { return await readFile(p); } catch { throw new Error(`${name} is missing`); }
};

const thumb = async (buf) => `data:image/jpeg;base64,${(await sharp(buf).resize({ width: 300 }).flatten({ background: '#ffffff' }).jpeg({ quality: 75 }).toBuffer()).toString('base64')}`;

export async function pack(paths, options = {}) {
  const { work, output } = paths;
  const job = await readJson(join(work, 'job.json'), 'work/job.json');
  const plan = await readJson(join(work, 'plan.json'), 'work/plan.json');
  const text = await readJson(join(work, 'text.json'), 'work/text.json');
  const appName = job.params.app_name;
  const sets = setsFor(job.images);
  const nn = (n) => String(n).padStart(2, '0');

  // Read every input first: nothing half-made is packed.
  const png = new Map();
  const setImages = [];
  for (const s of sets) {
    const images = [];
    for (const img of job.images.filter((i) => i.kind === s.kind)) {
      const rel = `${s.folder}/${nn(img.slot)}.png`;
      const buf = await need(join(work, 'out', ...rel.split('/')), `work/out/${rel}`);
      png.set(rel, buf);
      const p = plan.images.find((x) => x.index === img.index);
      images.push({ file: `${nn(img.slot)}.png`, headline: p?.headline ?? '', buf });
    }
    setImages.push({ ...s, images });
  }
  const featureBuf = await need(join(work, 'out', ...FEATURE.file.split('/')), `work/out/${FEATURE.file}`);
  const overview = await need(join(work, 'overview.png'), 'work/overview.png');
  const everything = new Map();
  for (const p of await walk(join(work, 'out'))) everything.set(relative(join(work, 'out'), p).split(sep).join('/'), await readFile(p));
  everything.set(FEATURE.file, featureBuf);

  const storeText = buildStoreText({ appName, text });
  const readme = buildReadme({ sets, appName });
  await mkdir(output, { recursive: true });
  await writeFile(join(work, 'store-text.md'), storeText);
  await writeFile(join(work, 'README.txt'), readme);

  const entries = {};
  for (const [name, buf] of [...everything].sort((a, b) => (a[0] < b[0] ? -1 : 1))) entries[name] = [new Uint8Array(buf), { level: 0 }];
  entries['store-text.md'] = [new TextEncoder().encode(storeText), { level: 6 }];
  entries['README.txt'] = [new TextEncoder().encode(readme), { level: 6 }];
  await writeFile(join(output, 'store-shots.zip'), zipSync(entries));
  await writeFile(join(output, 'store-text.md'), storeText);
  await copyFile(join(work, 'overview.png'), join(output, 'overview.png'));

  const pageSets = [];
  for (const s of setImages) {
    pageSets.push({ folder: s.folder, width: s.width, height: s.height, kind: s.kind,
      images: await Promise.all(s.images.map(async (i) => ({ file: i.file, headline: i.headline, thumb: await thumb(i.buf) }))) });
  }
  const files = ['store-shots.zip', 'preview.html', 'store-text.md', 'overview.png'];
  const html = previewPage({ appName, sets: pageSets, feature: { thumb: await thumb(featureBuf), tagline: plan.feature_tagline }, text, files });
  await writeFile(join(output, 'preview.html'), html);

  const report = { zip: Object.keys(entries), output: files, sets: sets.map((s) => s.folder) };
  await writeFile(join(work, 'pack.json'), JSON.stringify(report, null, 2));
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const r = await pack(jobPaths(process.env));
    console.log(`pack: ${r.zip.length} files in the zip, ${r.output.length} files in output`);
  } catch (e) {
    console.error(`pack failed: ${e.message}`);
    process.exit(1);
  }
}
