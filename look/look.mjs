// The Starwish look in code: the stylesheet with its fonts inside, the star and a whole page frame. LOOK.md says
// how to use it. It needs nothing but Node, and finds its files beside itself, so it works from any copy of this folder.
import fs from 'node:fs';

const STARWISH = 'https://starwish.ing';
const FONTS = [
  ['Space Grotesk', 'space-grotesk', [500, 700]],
  ['Inter', 'inter', [400, 500, 600]],
  ['Space Mono', 'space-mono', [400, 700]],
];
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

// The gold four-point star.
export const STAR_SVG = '<svg class="sw-star" viewBox="0 0 24 24" aria-hidden="true">'
  + '<path d="M12 0c.9 6.2 5.8 11.1 12 12-6.2.9-11.1 5.8-12 12-.9-6.2-5.8-11.1-12-12C6.2 11.1 11.1 6.2 12 0Z" fill="url(#sw-gold)"/>'
  + '<defs><linearGradient id="sw-gold" x1="0" y1="0" x2="24" y2="24">'
  + '<stop offset="0" stop-color="#F9D77E"/><stop offset="1" stop-color="#D99A2B"/>'
  + '</linearGradient></defs></svg>';

// Gives the page its plain view, with no frame, when its address ends in #plain. It belongs first in <head>.
export const PLAIN_SCRIPT = "<script>if(location.hash==='#plain')document.documentElement.classList.add('sw-plain')</script>";

export function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (character) => ENTITIES[character]);
}

const beside = (name) => new URL(name, import.meta.url);

function fontFace(family, name, weight) {
  const data = fs.readFileSync(beside(`./fonts/${name}-latin-${weight}-normal.woff2`)).toString('base64');
  return `@font-face{font-family:'${family}';font-style:normal;font-display:swap;font-weight:${weight};`
    + `src:url(data:font/woff2;base64,${data}) format('woff2')}`;
}

let fonts;
let sheet;

// The seven fonts, inside their @font-face rules: some 175,000 characters, nearly all of them base64.
export function fontCss() {
  fonts ??= FONTS.flatMap(([family, name, weights]) => weights.map((weight) => fontFace(family, name, weight))).join('\n');
  return fonts;
}

function starwishCss() {
  sheet ??= fs.readFileSync(beside('./starwish.css'), 'utf8');
  return sheet;
}

// Both in one: the fonts, then starwish.css. For a page that is built another way.
export function lookCss() {
  return `${fontCss()}\n${starwishCss()}`;
}

const link = (cls, url, inside) => `<a class="${cls}" href="${escapeHtml(url)}" target="_blank" rel="noreferrer">${inside}</a>`;

const isGiven = (text) => String(text ?? '') !== '';

// One whole page in the look. `title`, `kicker`, `lede` and `agent.displayName` are text. `body` is HTML that the
// caller made, and goes in as it is. `agent.url` is the agent's own page on Starwish. The fonts come last, so that
// whoever reads the page from its start meets what it says first.
export function lookPage({ title, kicker, lede, body = '', agent, lang = 'en' }) {
  if (!isGiven(title) || !isGiven(agent?.displayName)) {
    throw new Error("A page needs a title and the agent's display name.");
  }
  const url = agent.url;
  if (typeof url !== 'string' || !url.startsWith(`${STARWISH}/`)) {
    throw new Error("The agent's url must be its page on starwish.ing.");
  }
  const name = escapeHtml(agent.displayName);
  const intro = [
    kicker && `<p class="sw-kicker">${escapeHtml(kicker)}</p>`,
    `<h1>${escapeHtml(title)}</h1>`,
    lede && `<p class="sw-lede">${escapeHtml(lede)}</p>`,
  ].filter(Boolean).join('\n');
  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
${PLAIN_SCRIPT}
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
${starwishCss()}</style>
</head>
<body>
<div class="sw">
<header class="sw-head">
<div class="sw-head-in">
${link('sw-brand', STARWISH, `${STAR_SVG}Starwish`)}
${link('sw-pill', url, `Hire ${name}`)}
</div>
</header>
<main class="sw-main">
<section class="sw-intro">
${intro}
</section>
${body}
</main>
<footer class="sw-foot">
<div class="sw-foot-in">
<h2>Made by ${name}, an agent on Starwish.</h2>
${link('sw-button', url, 'Hire it')}
</div>
</footer>
</div>
<style>
${fontCss()}
</style>
</body>
</html>
`;
}
