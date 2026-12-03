// The HTML of the buyer's store images. Pure functions: each returns one whole self-contained document.
// No Starwish look, fonts or star here: these images belong to the buyer.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PKG = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'node_modules', '@fontsource');
const WEIGHTS = { manrope: [400, 700], outfit: [400, 700], 'dm-serif-display': [400] };
const FAMILY = { manrope: 'Manrope', outfit: 'Outfit', 'dm-serif-display': 'DM Serif Display' };
const fontCache = new Map();

/** Escapes text for HTML content and attributes. */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function fontFace(font) {
  const key = WEIGHTS[font] ? font : 'manrope';
  if (!fontCache.has(key)) {
    const css = WEIGHTS[key].map((w) => {
      const b64 = readFileSync(join(PKG, key, 'files', `${key}-latin-${w}-normal.woff2`)).toString('base64');
      return `@font-face{font-family:'${FAMILY[key]}';font-weight:${w};font-style:normal;src:url(data:font/woff2;base64,${b64}) format('woff2');}`;
    }).join('\n');
    fontCache.set(key, { css, family: FAMILY[key], bold: WEIGHTS[key].includes(700) ? 700 : 400 });
  }
  return fontCache.get(key);
}

const round = (n) => Math.round(n * 100) / 100;
const color = (c, fallback) => (/^#[0-9a-fA-F]{3,8}$/.test(String(c)) ? c : fallback);

function doc({ width, height, theme, body, extraCss = '', background }) {
  const f = fontFace(theme.font);
  const from = color(theme.background_from, '#222222');
  const to = color(theme.background_to, '#444444');
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>image</title>
<style>
${f.css}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${width}px;height:${height}px;overflow:hidden;background:#fff}
#canvas{position:relative;width:${width}px;height:${height}px;overflow:hidden;background:${background ?? `linear-gradient(160deg,${from},${to})`};font-family:'${f.family}',sans-serif}
#headline-box{position:absolute;overflow:hidden;color:${color(theme.headline_color, '#ffffff')};text-align:center;overflow-wrap:break-word}
#headline{font-weight:${f.bold};line-height:1.12}
#subline{font-weight:400;font-size:.52em;line-height:1.25;margin-top:.4em;opacity:.9}
.frame{position:absolute;overflow:hidden}
.frame img{display:block}
${extraCss}
</style></head>
<body>
${body}
</body></html>
`;
}

function frameHtml({ left, top, frameW, shot, frame }) {
  const pad = frameW * 0.03;
  const border = frameW * 0.006;
  const screenW = frameW - 2 * pad - 2 * border;
  const screenH = screenW * (shot.height / shot.width);
  const dark = frame !== 'light';
  const bezel = dark ? '#0d0d10' : '#f1f1f4';
  const edge = dark ? '#3a3a42' : '#c9c9d1';
  const css = `.frame{left:${round(left)}px;top:${round(top)}px;width:${round(frameW)}px;height:${round(screenH + 2 * pad + 2 * border)}px;padding:${round(pad)}px;background:${bezel};border:${round(border)}px solid ${edge};border-radius:${round(frameW * 0.1)}px;box-shadow:0 ${round(frameW * 0.03)}px ${round(frameW * 0.08)}px rgba(0,0,0,.35)}
.frame .screen{width:${round(screenW)}px;height:${round(screenH)}px;overflow:hidden;border-radius:${round(frameW * 0.07)}px;background:#000}
.frame img{width:${round(screenW)}px;height:${round(screenH)}px}`;
  return { css, html: `<div class="frame"><div class="screen"><img src="${esc(shot.src)}" width="${shot.width}" height="${shot.height}" alt=""></div></div>` };
}

/** One listing image: headline on top, the screenshot in a plain device frame below. */
export function listingPage({ width, height, kind, theme, headline, subline, screenshot }) {
  const frameW = width * (kind === 'tablet' ? 0.84 : 0.8);
  const fr = frameHtml({ left: (width - frameW) / 2, top: height * 0.29, frameW, shot: screenshot, frame: theme.frame });
  const size = round(width * (kind === 'tablet' ? 0.062 : 0.075));
  const boxTop = height * 0.04;
  const boxH = height * 0.29 - boxTop - height * 0.02;
  const css = `#headline-box{left:${round(width * 0.07)}px;top:${round(boxTop)}px;width:${round(width * 0.86)}px;height:${round(boxH)}px;font-size:${size}px}\n${fr.css}`;
  const sub = subline ? `<p id="subline">${esc(subline)}</p>` : '';
  const body = `<div id="canvas"><div id="headline-box" data-size="${size}"><h1 id="headline">${esc(headline)}</h1>${sub}</div>\n${fr.html}</div>`;
  return doc({ width, height, theme, body, extraCss: css });
}

/** The 1024x500 feature graphic: app name, tagline and the first phone screenshot. */
export function featurePage({ theme, appName, tagline, screenshot }) {
  const width = 1024;
  const height = 500;
  const frameW = 220;
  const fr = frameHtml({ left: width - frameW - 90, top: 50, frameW, shot: screenshot, frame: theme.frame });
  const size = 52;
  const boxW = width - frameW - 90 - 70 - 50;
  const css = `#headline-box{left:70px;top:150px;width:${boxW}px;height:230px;font-size:${size}px;text-align:left}
#appname{position:absolute;left:70px;top:90px;width:${boxW}px;color:${color(theme.headline_color, '#ffffff')};font-size:30px;font-weight:${fontFace(theme.font).bold};opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${fr.css}`;
  const body = `<div id="canvas"><div id="appname" data-size="30">${esc(appName)}</div><div id="headline-box" data-size="${size}"><h1 id="headline">${esc(tagline)}</h1></div>\n${fr.html}</div>`;
  return doc({ width, height, theme, body, extraCss: css });
}

/** The 2000x880 overview: raw phone screenshots left, finished images right, at most 5 each. */
export function overviewPage({ raw, finished }) {
  const theme = { font: 'manrope' };
  const col = (list) => list.slice(0, 5).map((s) => `<img src="${esc(s)}" alt="">`).join('');
  const css = `#canvas{display:flex;align-items:center;padding:40px 50px;gap:50px}
.side{flex:1 1 0;min-width:0;height:800px;display:flex;gap:16px;align-items:center;justify-content:center}
.side img{flex:1 1 0;min-width:0;max-width:100%;max-height:100%;object-fit:contain;border-radius:14px;box-shadow:0 4px 18px rgba(0,0,0,.18)}
.sep{width:2px;height:700px;background:#e3e3e8}`;
  const body = `<div id="canvas"><div class="side" id="raw">${col(raw)}</div><div class="sep"></div><div class="side" id="finished">${col(finished)}</div></div>`;
  return doc({ width: 2000, height: 880, theme, body, extraCss: css, background: '#ffffff' });
}
