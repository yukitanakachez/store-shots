#!/usr/bin/env node
// Walks input/ and reports each image file's format and size. Writes work/inspect.json.
import { readdir, stat, mkdir, writeFile } from 'node:fs/promises';
import { join, extname, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { jobPaths } from '../lib/paths.mjs';

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const FORMATS = new Set(['png', 'jpeg', 'webp']);

async function walk(dir, out = []) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return out;
    throw e;
  }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) await walk(p, out);
    else if (e.isFile()) out.push(p);
  }
  return out;
}

export async function inspect(paths, options = {}) {
  const input = paths.input || join(paths.job, 'input');
  const all = (await walk(input)).map((p) => ({ abs: p, rel: relative(input, p).split(sep).join('/') }));
  all.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
  const files = [];
  const others = [];
  for (const f of all) {
    if (!IMAGE_EXT.has(extname(f.rel).toLowerCase())) {
      others.push(f.rel);
      continue;
    }
    const { size } = await stat(f.abs);
    const entry = { path: f.rel, bytes: size, readable: false };
    try {
      const m = await sharp(f.abs).metadata();
      if (FORMATS.has(m.format) && m.width && m.height) {
        const turned = m.orientation >= 5 && m.orientation <= 8;
        entry.readable = true;
        entry.format = m.format;
        entry.width = turned ? m.height : m.width;
        entry.height = turned ? m.width : m.height;
      }
    } catch {
      // unreadable: stays false
    }
    files.push(entry);
  }
  const report = { files, others };
  await mkdir(paths.work, { recursive: true });
  await writeFile(join(paths.work, 'inspect.json'), JSON.stringify(report, null, 2));
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const paths = jobPaths(process.env);
    const r = await inspect({ ...paths, input: join(paths.job, 'input') });
    console.log(`inspect: ${r.files.length} image files, ${r.others.length} other files`);
  } catch (e) {
    console.error(`inspect failed: ${e.message}`);
    process.exit(1);
  }
}
