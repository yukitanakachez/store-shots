#!/usr/bin/env node
// Reads back what is on disk (the zip, the page, the store text, the render reports) and writes work/verify.json.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { unzipSync } from 'fflate';
import { jobPaths } from '../lib/paths.mjs';
import { setsFor, FEATURE, OVERVIEW } from '../lib/sizes.mjs';
import { STORE_FIELDS, MIN_CONTRAST, countChars } from '../lib/rules.mjs';
import { pngHeader } from '../lib/png-header.mjs';
import { parseStoreText } from '../lib/store-text.mjs';
import { pageAsksNoOtherSite, pageLinksToAgent } from '../lib/page-check.mjs';
import { madeUpNumbers, claimWords, contrastRatio } from '../lib/validate.mjs';

const FILES = ['store-shots.zip', 'preview.html', 'store-text.md', 'overview.png'];
const STORE_NAMES = { app_store: 'App Store', google_play: 'Google Play' };
const HEX = /^#[0-9a-f]{6}$/i;
const nn = (n) => String(n).padStart(2, '0');

const readOr = async (p, fallback = null) => { try { return await readFile(p); } catch { return fallback; } };
const readJson = async (p, name) => {
  try { return JSON.parse(await readFile(p, 'utf8')); } catch { throw new Error(`${name} is missing or unreadable`); }
};
const readJsonOr = async (p) => { try { return JSON.parse(await readFile(p, 'utf8')); } catch { return null; } };

function unzip(buf) {
  if (!buf) return {};
  try { return unzipSync(new Uint8Array(buf)); } catch { return {}; }
}

export async function verify(paths) {
  const { work, output } = paths;
  const job = await readJson(join(work, 'job.json'), 'work/job.json');
  const plan = await readJson(join(work, 'plan.json'), 'work/plan.json');
  const images = job.images ?? [];
  const sets = setsFor(images);

  const disk = {};
  const files = [];
  for (const f of FILES) {
    disk[f] = await readOr(join(output, f));
    files.push({ path: f, bytes: disk[f]?.length ?? 0 });
  }
  const zip = unzip(disk['store-shots.zip']);
  const zipEntries = Object.keys(zip).map((name) => ({ name, bytes: zip[name].length }));
  const entry = (name) => zip[name];
  const pngs = Object.keys(zip).filter((n) => n.toLowerCase().endsWith('.png'));

  const checks = [];
  const add = (name, pass) => checks.push({ name, pass: pass === true });

  for (const s of sets) {
    const count = images.filter((i) => i.kind === s.kind).length;
    const inside = Object.keys(zip).filter((n) => n.startsWith(`${s.folder}/`));
    const want = Array.from({ length: count }, (_, k) => `${s.folder}/${nn(k + 1)}.png`);
    add(`${s.folder}: ${count} images, one for each ${s.kind} screenshot`,
      count > 0 && inside.length === count && want.every((n) => inside.includes(n)));
    add(`${s.folder}: every image is ${s.width} x ${s.height}`, want.length > 0 && want.every((n) => {
      const h = entry(n) && pngHeader(entry(n));
      return h && h.width === s.width && h.height === s.height;
    }));
  }
  add('every image is 8-bit RGB without alpha', pngs.length > 0 && pngs.every((n) => {
    const h = pngHeader(zip[n]);
    return h && h.bitDepth === 8 && h.colourType === 2;
  }));
  const sizeIs = (bytes, w, h) => { const p = bytes && pngHeader(bytes); return !!p && p.width === w && p.height === h; };
  add(`${FEATURE.file} is ${FEATURE.width} x ${FEATURE.height}`, sizeIs(entry(FEATURE.file), FEATURE.width, FEATURE.height));
  add(`${OVERVIEW.file} is ${OVERVIEW.width} x ${OVERVIEW.height}`, sizeIs(disk['overview.png'], OVERVIEW.width, OVERVIEW.height));

  const reports = await Promise.all([...sets.map((s) => s.id), FEATURE.id].map((id) => readJsonOr(join(work, `render-${id}.json`))));
  add('every headline fits its box', reports.every((r) => Array.isArray(r?.images) && r.images.length > 0 && r.images.every((i) => i.fitted === true)));

  const t = plan.theme ?? {};
  const ends = [t.background_from, t.background_to];
  add(`headline contrast is at least ${MIN_CONTRAST}:1`, [t.headline_color, ...ends].every((c) => HEX.test(c ?? ''))
    && ends.every((e) => contrastRatio(t.headline_color, e) >= MIN_CONTRAST));

  let parsed = null;
  const md = zip['store-text.md'];
  if (md) { try { parsed = parseStoreText(new TextDecoder().decode(md)); } catch { parsed = null; } }
  for (const f of STORE_FIELDS) {
    const found = parsed?.fields.find((x) => x.store === f.store && x.key === f.key);
    const n = found ? countChars(found.text) : null;
    const range = f.min ? `${f.min} to ${f.max}` : `at most ${f.max}`;
    add(`${STORE_NAMES[f.store]} ${f.label.toLowerCase()} is ${range} characters`,
      n !== null && n <= f.max && n >= (f.min ?? 0));
  }

  const buyer = { request: job.request, app_name: job.params?.app_name, what_it_does: job.params?.what_it_does };
  const covered = parsed ? [
    ...parsed.fields.map((f) => f.text),
    ...(plan.images ?? []).flatMap((i) => [i.headline, i.subline]),
    plan.feature_tagline,
  ].filter((x) => typeof x === 'string' && x !== '') : null;
  add('no number in the text that is not in the request', covered && covered.every((x) => madeUpNumbers(x, buyer).length === 0));
  add('no claim word in the text', covered && covered.every((x) => claimWords(x, buyer).length === 0));

  const page = disk['preview.html']?.toString('utf8');
  add("preview.html links to the agent's page", page !== undefined && pageLinksToAgent(page));
  add('preview.html asks no other site for anything', page !== undefined && pageAsksNoOtherSite(page).pass);

  const result = { files, zipEntries, checks };
  await mkdir(work, { recursive: true });
  await writeFile(join(work, 'verify.json'), JSON.stringify(result, null, 2));
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const r = await verify(jobPaths(process.env));
    const bad = r.checks.filter((c) => !c.pass).length;
    console.log(`verify: ${r.checks.length} checks, ${bad} FAIL`);
  } catch (e) {
    console.error(`verify failed: ${e.message}`);
    process.exit(1);
  }
}
