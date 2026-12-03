// The rules for Claude's replies, as constants. lib/validate.mjs checks them and the prompts are built from them.

/** The one way lengths are measured everywhere: the number of code points. */
export const countChars = (text) => [...String(text ?? '')].length;

export const LIMITS = {
  headline: { min: 8, max: 34, words: 6 },
  subline: { max: 60 },
  shows: { max: 140 },
  feature_tagline: { max: 40 },
  subtitle: { max: 30 },
  promotional_text: { max: 170 },
  keywords: { max: 100 },
  description: { min: 300, max: 4000 },
  full_description: { min: 300, max: 4000 },
  short_description: { max: 80 },
};

export const FONTS = ['manrope', 'outfit', 'dm-serif-display'];
export const FRAMES = ['dark', 'light'];

// A word is a run of letters, digits, apostrophes and hyphens. These edges keep a match to whole words, so a
// hyphenated word such as `ad-free` is one word. A quote mark around a word is not part of it.
const START = String.raw`(?<![\p{L}\p{N}-])(?<![\p{L}\p{N}]['’])`;
const END = String.raw`(?![\p{L}\p{N}-])(?!['’][\p{L}\p{N}])`;
export const wholeWords = (source) => new RegExp(`${START}(?:${source})${END}`, 'iu');

/** The made-up-fact claim patterns. Matched case-insensitive; `allowed` are examples that match nothing. */
export const CLAIM_PATTERNS = [
  { id: 'number-one', label: '#1, no. 1, number one', allowed: [],
    regex: new RegExp(String.raw`(?<![\p{L}\p{N}])#\s?1(?![\p{L}\p{N}-])|(?<![\p{L}\p{N}-])no\.\s*1(?!\p{N})|${START}number\s+one${END}`, 'iu') },
  { id: 'best-the', label: '"the best" or "world\'s best"', allowed: ['personal best', 'your best', 'best so far', 'best time'],
    regex: wholeWords(String.raw`the\s+best|world['’]s\s+best`) },
  { id: 'best-before', label: '"best" directly before app, way, tool, tracker, choice or in', allowed: ['personal best', 'your best', 'best so far', 'best time'],
    regex: wholeWords(String.raw`best\s+(?:app|way|tool|tracker|choice|in)`) },
  { id: 'free', label: '"free" as a whole word standing alone (free, for free, free to download, free trial)', allowed: ['ad-free', 'freestyle', 'free-form', 'hands-free', 'carefree'],
    regex: wholeWords('free') },
  { id: 'award', label: 'award, award-winning', allowed: [],
    regex: wholeWords(String.raw`awards?(?:-winning)?`) },
  { id: 'top-rated', label: 'top-rated, top rated', allowed: [],
    regex: wholeWords(String.raw`top[-\s]rated`) },
  { id: 'off', label: '% off, percent off', allowed: [],
    regex: new RegExp(String.raw`%\s*off${END}|${START}percent\s+off${END}`, 'iu') },
  { id: 'sale', label: 'sale', allowed: ['sales team'], regex: wholeWords('sale') },
  { id: 'discount', label: 'discount', allowed: [], regex: wholeWords('discount') },
  { id: 'price', label: 'a currency sign ($, €, £, ¥) next to a digit', allowed: [],
    regex: /[$€£¥]\s?\d|\d\s?[$€£¥]/u },
];

export const PLATFORM_WORDS = {
  app_store: ['Android', 'Google Play'],
  google_play: ['iPhone', 'iPad', 'iOS', 'App Store'],
};

export const ADDRESS_MARKS = ['http', '://', 'www.'];

export const WHITE = '#ffffff';
export const NEAR_BLACK = '#050505';
export const MIN_CONTRAST = 4.5;

export const STORE_FIELDS = [
  { store: 'app_store', key: 'subtitle', label: 'Subtitle', max: LIMITS.subtitle.max },
  { store: 'app_store', key: 'promotional_text', label: 'Promotional text', max: LIMITS.promotional_text.max },
  { store: 'app_store', key: 'keywords', label: 'Keywords', max: LIMITS.keywords.max },
  { store: 'app_store', key: 'description', label: 'Description', max: LIMITS.description.max, min: LIMITS.description.min },
  { store: 'google_play', key: 'short_description', label: 'Short description', max: LIMITS.short_description.max },
  { store: 'google_play', key: 'full_description', label: 'Full description', max: LIMITS.full_description.max, min: LIMITS.full_description.min },
];
