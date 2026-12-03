// The store text as markdown, its reading back, and the README for the zip. Pure.
import { STORE_FIELDS, countChars } from './rules.mjs';
import { plainName } from './app-name.mjs';

const STORES = { app_store: 'App Store', google_play: 'Google Play' };
const heading = (f, text) => `### ${f.label} (${countChars(text)} of ${f.max} characters)`;

export function buildStoreText({ appName, text }) {
  const out = [`# ${plainName(appName)}: store text`];
  let store = null;
  for (const f of STORE_FIELDS) {
    if (f.store !== store) {
      store = f.store;
      out.push('', `## ${STORES[store]}`);
    }
    const value = String(text?.[f.store]?.[f.key] ?? '');
    out.push('', heading(f, value), '', value);
  }
  return out.join('\n') + '\n';
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function parseStoreText(markdown) {
  const md = String(markdown);
  const titleLine = md.split('\n', 1)[0];
  const marks = [];
  let from = 0;
  for (const f of STORE_FIELDS) {
    const re = new RegExp(`^### ${escapeRe(f.label)} \\((\\d+) of ${f.max} characters\\)$`, 'gm');
    re.lastIndex = from;
    const m = re.exec(md);
    if (!m) throw new Error(`Heading for ${f.label} is missing.`);
    marks.push({ f, start: m.index, end: m.index + m[0].length, stated: Number(m[1]) });
    from = m.index + m[0].length;
  }
  const fields = marks.map((m, i) => {
    let body = md.slice(m.end + 2, i + 1 < marks.length ? marks[i + 1].start : md.length);
    const next = marks[i + 1];
    if (next && next.f.store !== m.f.store) {
      const cut = `\n\n## ${STORES[next.f.store]}\n\n`;
      if (body.endsWith(cut)) body = body.slice(0, -cut.length);
    } else if (next) {
      body = body.endsWith('\n\n') ? body.slice(0, -2) : body;
    } else {
      body = body.endsWith('\n') ? body.slice(0, -1) : body;
    }
    return { store: m.f.store, key: m.f.key, label: m.f.label, text: body, stated: m.stated, max: m.f.max };
  });
  return { titleLine, fields };
}

const SLOTS = {
  'iphone-6.9': ['App Store Connect: your app, the version, Media, iPhone 6.9" Display screenshots'],
  'iphone-6.5': ['App Store Connect: your app, the version, Media, iPhone 6.5" Display screenshots'],
  'ipad-13': ['App Store Connect: your app, the version, Media, iPad 13" Display screenshots'],
  'play-phone': ['Play Console: Main store listing, Phone screenshots'],
  'play-tablet-10': ['Play Console: Main store listing, 10-inch tablet screenshots'],
};

export function buildReadme({ sets, appName }) {
  const lines = [`${String(appName).replace(/[\r\n]+/g, ' ')}: store images and text`, '', 'Where each file goes', ''];
  for (const s of sets) lines.push(`${s.folder}/  (${s.width} x ${s.height})`, `  ${SLOTS[s.id]?.[0] ?? 'the matching screenshot slot'}. Upload the images in the order of their numbers.`, '');
  lines.push(
    'google-play/feature-graphic.png  (1024 x 500)',
    '  Play Console: Main store listing, Feature graphic.', '',
    'store-text.md',
    '  App Store Connect: Subtitle, Promotional text, Keywords and Description.',
    '  Play Console: Short description and Full description.',
    '  Each field has its own heading with its character count; copy the text under it.', '',
  );
  return lines.join('\n');
}
