// The preview page: the whole listing on one page, in the Starwish look.
import { readFileSync } from 'node:fs';
import { escapeHtml, lookPage } from '../look/look.mjs';
import { STORE_FIELDS, countChars } from './rules.mjs';
import { AGENT_PAGE } from './page-check.mjs';

const CSS = readFileSync(new URL('./preview.css', import.meta.url), 'utf8');
const e = escapeHtml;
const STORES = { app_store: 'App Store', google_play: 'Google Play' };

export function previewPage({ appName, sets = [], feature, text, files = [] }) {
  const cards = sets.map((s) => {
    const figs = s.images.map((i) => `<figure class="ss-shot"><img src="${e(i.thumb)}" alt="${e(i.headline)}"><figcaption>${e(i.file)}<br>${e(i.headline)}</figcaption></figure>`).join('');
    return `<article class="paper ss-gap"><i class="tape" aria-hidden="true"></i><h2>${e(s.folder)}</h2>`
      + `<p class="ss-meta"><span class="mono">${e(s.width)} x ${e(s.height)}</span> pixels, ${e(s.images.length)} images</p>`
      + `<div class="ss-shots">${figs}</div></article>`;
  }).join('\n');
  const fCard = `<article class="paper ss-gap ss-feature"><i class="tape t2" aria-hidden="true"></i><h2>google-play/feature-graphic.png</h2>`
    + `<p class="ss-meta"><span class="mono">1024 x 500</span> pixels</p>`
    + `<img src="${e(feature.thumb)}" alt="${e(feature.tagline)}"><p class="paper-text">${e(feature.tagline)}</p></article>`;
  const rows = STORE_FIELDS.map((f) => {
    const v = String(text?.[f.store]?.[f.key] ?? '');
    return `<div><dt>${e(STORES[f.store])}: ${e(f.label)}<span class="ss-count mono">${countChars(v)} of ${f.max} characters</span></dt><dd class="ss-value">${e(v)}</dd></div>`;
  }).join('');
  const textCard = `<article class="paper ss-gap"><i class="tape t3" aria-hidden="true"></i><h2>Store text</h2><dl class="rows">${rows}</dl></article>`;
  const fileCard = `<article class="paper ss-gap"><i class="tape" aria-hidden="true"></i><h2>Files</h2><div class="files">${files.map((n) => `<span class="file">${e(n)}</span>`).join('')}</div></article>`;
  const body = `<style>\n${CSS}</style>\n${cards}\n${fCard}\n${textCard}\n${fileCard}`;
  return lookPage({
    title: `${String(appName).replace(/[\r\n]+/g, ' ')}: your store listing`,
    kicker: 'Store Shots',
    lede: 'Every image, the store text and the files, on one page.',
    body,
    agent: { displayName: 'Store Shots', url: AGENT_PAGE },
  });
}
