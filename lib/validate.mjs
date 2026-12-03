// Pure checks of Claude's replies. No Claude call, no file access.
import {
  LIMITS, FONTS, FRAMES, CLAIM_PATTERNS, PLATFORM_WORDS, ADDRESS_MARKS, WHITE, NEAR_BLACK, MIN_CONTRAST,
  STORE_FIELDS, countChars, wholeWords,
} from './rules.mjs';

const buyerWords = (buyer) => [buyer?.request, buyer?.app_name, buyer?.what_it_does].filter((s) => typeof s === 'string').join('\n');
const globally = (re) => new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
const squash = (s) => s.toLowerCase().replace(/\s+/g, ' ');
const isString = (v) => typeof v === 'string';

const DIGITS = /\d+(?:,\d{3}(?!\d))*/g;
const digitRuns = (text) => [...String(text).matchAll(DIGITS)].map((m) => m[0]);
const plainRun = (run) => run.replaceAll(',', '');

/** The digit runs in `text` that are not in the buyer's words (`1,500` equals `1500`). */
export function madeUpNumbers(text, buyer) {
  const allowed = new Set();
  for (const run of digitRuns(buyerWords(buyer))) {
    allowed.add(plainRun(run));
    for (const part of run.split(',')) allowed.add(part);
  }
  const found = [];
  for (const run of digitRuns(text)) if (!allowed.has(plainRun(run)) && !found.includes(run)) found.push(run);
  return found;
}

/** The claim patterns found in `text`, unless the same words are in the buyer's words. */
export function claimWords(text, buyer) {
  const own = new Set();
  for (const c of CLAIM_PATTERNS) for (const m of buyerWords(buyer).matchAll(globally(c.regex))) own.add(squash(m[0]));
  const found = [];
  for (const c of CLAIM_PATTERNS) {
    for (const m of String(text).matchAll(globally(c.regex))) {
      if (!own.has(squash(m[0])) && !found.includes(m[0])) found.push(m[0]);
    }
  }
  return found;
}

const platformRegex = (name) => wholeWords(name.replace(/\s+/g, String.raw`\s+`));

/** The other store's names found as whole words in `text`, unless in the buyer's words. */
export function platformWords(text, store, buyer) {
  const own = buyerWords(buyer);
  return (PLATFORM_WORDS[store] ?? []).filter((name) => {
    const re = platformRegex(name);
    return re.test(String(text)) && !re.test(own);
  });
}

/** Which of ADDRESS_MARKS the text holds. */
export function addressMarks(text) {
  const lower = String(text).toLowerCase();
  return ADDRESS_MARKS.filter((mark) => lower.includes(mark));
}

// The checks for a text the buyer receives, as problems for `field`.
function coveredProblems(field, text, buyer, store = null) {
  const out = [];
  for (const t of madeUpNumbers(text, buyer)) out.push({ field, rule: 'number', text: t });
  for (const t of claimWords(text, buyer)) out.push({ field, rule: 'claim', text: t });
  for (const t of addressMarks(text)) out.push({ field, rule: 'address', text: t });
  if (store) for (const t of platformWords(text, store, buyer)) out.push({ field, rule: 'platform', text: t });
  return out;
}

function lengthProblems(field, text, limit, out) {
  const n = countChars(text);
  if (limit.min !== undefined && n < limit.min) out.push({ field, rule: 'length', text: `${n} characters, at least ${limit.min}` });
  if (limit.max !== undefined && n > limit.max) out.push({ field, rule: 'length', text: `${n} characters, at most ${limit.max}` });
}

const HEX = /^#[0-9a-fA-F]{6}$/;

export function validatePlan(plan, { imageCount, buyer }) {
  const out = [];
  const p = plan && typeof plan === 'object' ? plan : {};

  const theme = p.theme && typeof p.theme === 'object' ? p.theme : {};
  for (const key of ['background_from', 'background_to']) {
    if (!isString(theme[key]) || !HEX.test(theme[key])) out.push({ field: `theme.${key}`, rule: 'color', text: String(theme[key]) });
  }
  if (!FONTS.includes(theme.font)) out.push({ field: 'theme.font', rule: 'font', text: String(theme.font) });
  if (!FRAMES.includes(theme.frame)) out.push({ field: 'theme.frame', rule: 'frame', text: String(theme.frame) });

  const images = Array.isArray(p.images) ? p.images : null;
  if (!images) out.push({ field: 'images', rule: 'index', text: 'no list of images' });
  const seen = new Set();
  (images ?? []).forEach((img, i) => {
    const at = `images[${i}]`;
    const e = img && typeof img === 'object' ? img : {};
    if (!Number.isInteger(e.index) || e.index < 1 || e.index > imageCount) {
      out.push({ field: `${at}.index`, rule: 'index', text: String(e.index) });
    } else if (seen.has(e.index)) {
      out.push({ field: `${at}.index`, rule: 'index', text: `${e.index} is used twice` });
    } else seen.add(e.index);

    if (!isString(e.headline)) out.push({ field: `${at}.headline`, rule: 'missing', text: '' });
    else {
      lengthProblems(`${at}.headline`, e.headline, LIMITS.headline, out);
      const words = e.headline.split(/\s+/).filter(Boolean).length;
      if (words > LIMITS.headline.words) out.push({ field: `${at}.headline`, rule: 'words', text: `${words} words, at most ${LIMITS.headline.words}` });
      out.push(...coveredProblems(`${at}.headline`, e.headline, buyer));
    }
    if (e.subline !== undefined && e.subline !== null) {
      if (!isString(e.subline)) out.push({ field: `${at}.subline`, rule: 'missing', text: '' });
      else {
        lengthProblems(`${at}.subline`, e.subline, LIMITS.subline, out);
        out.push(...coveredProblems(`${at}.subline`, e.subline, buyer));
      }
    }
    if (!isString(e.shows)) out.push({ field: `${at}.shows`, rule: 'missing', text: '' });
    else {
      lengthProblems(`${at}.shows`, e.shows, LIMITS.shows, out);
      for (const t of addressMarks(e.shows)) out.push({ field: `${at}.shows`, rule: 'address', text: t });
    }
  });
  for (let n = 1; n <= imageCount; n++) {
    if (images && !seen.has(n)) out.push({ field: 'images', rule: 'index', text: `no entry for image ${n}` });
  }

  if (!isString(p.feature_tagline)) out.push({ field: 'feature_tagline', rule: 'missing', text: '' });
  else {
    lengthProblems('feature_tagline', p.feature_tagline, LIMITS.feature_tagline, out);
    out.push(...coveredProblems('feature_tagline', p.feature_tagline, buyer));
  }
  return out;
}

/** The same keywords without whole trailing ones until they are at most 100 characters (joined by commas). */
export function trimKeywords(keywords) {
  if (!isString(keywords) && !Array.isArray(keywords)) return keywords;
  const asString = isString(keywords);
  const list = asString ? keywords.split(',').map((k) => k.trim()).filter(Boolean) : [...keywords];
  while (list.length && countChars(list.join(',')) > LIMITS.keywords.max) list.pop();
  return asString ? list.join(',') : list;
}

const nameRegex = (name) => wholeWords(name.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(String.raw`\s+`));

export function validateText(text, buyer) {
  const out = [];
  for (const f of STORE_FIELDS) {
    const field = `${f.store}.${f.key}`;
    const value = text?.[f.store]?.[f.key];
    if (!isString(value)) { out.push({ field, rule: 'missing', text: '' }); continue; }
    lengthProblems(field, value, f, out);
    if (f.key === 'keywords') {
      const entries = value.split(',').map((k) => k.trim());
      if (/[;|\n\r\t]/.test(value) || entries.some((k) => k === '')) out.push({ field, rule: 'keywords_format', text: value });
      const name = String(buyer?.app_name ?? '').trim();
      if (name && nameRegex(name).test(value)) out.push({ field, rule: 'app_name', text: buyer.app_name });
    }
    out.push(...coveredProblems(field, value, buyer, f.store));
  }
  return out;
}

const channel = (v) => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};

/** WCAG contrast ratio of two `#rrggbb` colours. */
export function contrastRatio(hexA, hexB) {
  const [a, b] = [luminance(hexA), luminance(hexB)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

/** A new theme with the brand colour, the headline colour and the contrast fixed in code. */
export function finishTheme(theme, brandColor) {
  const out = { ...theme };
  if (brandColor) out.background_from = brandColor;
  if (!HEX.test(out.background_to ?? '')) out.background_to = out.background_from;
  const worst = (color, ends) => Math.min(...ends.map((e) => contrastRatio(color, e)));
  const pick = (ends) => {
    const w = worst(WHITE, ends);
    const d = worst(NEAR_BLACK, ends);
    return d > w ? [NEAR_BLACK, d] : [WHITE, w];
  };
  let [color, contrast] = pick([out.background_from, out.background_to]);
  if (contrast < MIN_CONTRAST) {
    out.background_to = out.background_from;
    [color, contrast] = pick([out.background_from]);
  }
  return { ...out, headline_color: color, contrast };
}

/** Every text the buyer receives, for the checks on the finished files. */
export function coveredTexts(plan, text) {
  const list = [];
  (plan?.images ?? []).forEach((img, i) => {
    list.push({ field: `images[${i}].headline`, store: null, text: img.headline });
    if (isString(img.subline) && img.subline !== '') list.push({ field: `images[${i}].subline`, store: null, text: img.subline });
  });
  list.push({ field: 'feature_tagline', store: null, text: plan?.feature_tagline });
  for (const f of STORE_FIELDS) list.push({ field: `${f.store}.${f.key}`, store: f.store, text: text?.[f.store]?.[f.key] });
  return list;
}
