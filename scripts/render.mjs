#!/usr/bin/env node
// Draws one set of listing images (or the feature graphic, or the overview) with Chrome.
// Usage: node scripts/render.mjs --set <id>. Writes work/pages/*.html, work/out/... and work/render-<id>.json.
import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { jobPaths } from '../lib/paths.mjs';
import { SETS, FEATURE, OVERVIEW } from '../lib/sizes.mjs';
import { listingPage, featurePage, overviewPage } from '../lib/template.mjs';

const readJson = async (p) => JSON.parse(await readFile(p, 'utf8'));
const pad2 = (n) => String(n).padStart(2, '0');

// Runs in the page: shrink the headline in steps of 4% of its start size, down to 60%, until its box fits.
const FIT = () => {
  // Shrinks one element in steps of 4% of its start size, down to 60%, until `fits(el)`.
  const shrink = (el, fits) => {
    const start = parseFloat(el.dataset.size);
    for (let step = 0; step <= 10; step++) {
      const scale = Math.round((1 - 0.04 * step) * 100) / 100;
      el.style.fontSize = `${start * scale}px`;
      if (fits(el)) return { fitted: true, scale };
    }
    return { fitted: false, scale: 0.6 };
  };
  const head = shrink(document.getElementById('headline-box'), (b) => b.scrollHeight <= b.clientHeight + 1 && b.scrollWidth <= b.clientWidth + 1);
  const name = document.getElementById('appname');
  if (!name) return head;
  const app = shrink(name, (n) => n.scrollWidth <= n.clientWidth + 1);
  return { fitted: head.fitted && app.fitted, scale: Math.min(head.scale, app.scale) };
};

async function draw(browser, { width, height, html, pageFile, outFile, fit }) {
  await mkdir(join(pageFile, '..'), { recursive: true });
  await mkdir(join(outFile, '..'), { recursive: true });
  await writeFile(pageFile, html);
  const page = await browser.newPage();
  try {
    await page.setViewport({ width, height, deviceScaleFactor: 1 });
    await page.goto(pathToFileURL(pageFile).href, { waitUntil: 'load' });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.decode()));
    });
    const result = fit ? await page.evaluate(FIT) : { fitted: true, scale: 1 };
    await page.evaluate(() => document.fonts.ready);
    const png = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width, height } });
    await sharp(png).removeAlpha().toColourspace('srgb').png({ palette: false }).toFile(outFile);
    return result;
  } finally {
    await page.close();
  }
}

export async function render(paths, { set } = {}) {
  const input = paths.input || join(paths.job, 'input');
  const job = await readJson(join(paths.work, 'job.json'));
  const plan = await readJson(join(paths.work, 'plan.json'));
  const pagesDir = join(paths.work, 'pages');
  const src = (img) => pathToFileURL(join(input, img.path)).href;
  const shot = (img) => ({ src: src(img), width: img.width, height: img.height });
  const phones = job.images.filter((i) => i.kind === 'phone');

  const jobs = []; // { file (below work/), index, size, html, fit }
  let size;
  if (set === 'feature') {
    size = FEATURE;
    if (!phones.length) throw new Error('no phone screenshot for the feature graphic');
    jobs.push({ file: FEATURE.file, index: phones[0].index, html: featurePage({ theme: plan.theme, appName: job.params.app_name, tagline: plan.feature_tagline, screenshot: shot(phones[0]) }), fit: true, page: 'feature.html', out: join('out', FEATURE.file) });
  } else if (set === 'overview') {
    size = OVERVIEW;
    const dir = join(paths.work, 'out', 'app-store', 'iphone-6.9');
    const done = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith('.png')).sort().slice(0, OVERVIEW.most);
    if (!done.length) throw new Error('no finished iphone-6.9 images for the overview');
    const html = overviewPage({ raw: phones.slice(0, OVERVIEW.most).map(src), finished: done.map((f) => pathToFileURL(join(dir, f)).href) });
    jobs.push({ file: OVERVIEW.file, index: 1, html, fit: false, page: 'overview.html', out: OVERVIEW.file });
  } else {
    size = SETS.find((s) => s.id === set);
    if (!size) throw new Error(`unknown set: ${set}`);
    for (const img of job.images.filter((i) => i.kind === size.kind)) {
      const p = plan.images.find((x) => x.index === img.index);
      if (!p) throw new Error(`no plan for image ${img.index}`);
      const file = `${size.folder}/${pad2(img.slot)}.png`;
      jobs.push({ file, index: img.index, fit: true, page: `${size.id}-${pad2(img.slot)}.html`, out: join('out', file),
        html: listingPage({ width: size.width, height: size.height, kind: size.kind, theme: plan.theme, headline: p.headline, subline: p.subline, screenshot: shot(img) }) });
    }
  }

  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });
  const images = [];
  try {
    for (const j of jobs) {
      const r = await draw(browser, { width: size.width, height: size.height, html: j.html, pageFile: join(pagesDir, j.page), outFile: join(paths.work, j.out), fit: j.fit });
      images.push({ file: relative(paths.work, join(paths.work, j.out)).split(sep).join('/'), index: j.index, fitted: r.fitted, scale: r.scale });
    }
  } finally {
    await browser.close();
  }
  const report = { set, width: size.width, height: size.height, images };
  await writeFile(join(paths.work, `render-${set}.json`), JSON.stringify(report, null, 2));
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const i = process.argv.indexOf('--set');
    const set = i > 0 ? process.argv[i + 1] : undefined;
    if (!set) throw new Error('usage: node scripts/render.mjs --set <id>');
    const paths = jobPaths(process.env);
    const r = await render({ ...paths, input: join(paths.job, 'input') }, { set });
    console.log(`render ${set}: ${r.images.length} images, ${r.images.filter((x) => !x.fitted).length} not fitted`);
  } catch (e) {
    console.error(`render failed: ${e.message}`);
    process.exit(1);
  }
}
