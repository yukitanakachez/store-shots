// The system prompts, the retry note and the JSON schemas. Every rule is read from lib/rules.mjs.
import { LIMITS, FONTS, FRAMES, CLAIM_PATTERNS, PLATFORM_WORDS, ADDRESS_MARKS } from './rules.mjs';

const str = { type: 'string' };

export const PLAN_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    theme: {
      type: 'object',
      additionalProperties: false,
      properties: { background_from: str, background_to: str, font: { type: 'string', enum: FONTS }, frame: { type: 'string', enum: FRAMES } },
      required: ['background_from', 'background_to', 'font', 'frame'],
    },
    images: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: { index: { type: 'integer' }, headline: str, subline: str, shows: str },
        required: ['index', 'headline', 'shows'],
      },
    },
    feature_tagline: str,
  },
  required: ['theme', 'images', 'feature_tagline'],
};

const obj = (props) => ({ type: 'object', additionalProperties: false, properties: Object.fromEntries(props.map((p) => [p, str])), required: props });

export const TEXT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    app_store: obj(['subtitle', 'promotional_text', 'keywords', 'description']),
    google_play: obj(['short_description', 'full_description']),
  },
  required: ['app_store', 'google_play'],
};

const buyerBlock = (buyer) => [
  "The buyer's own words are always allowed, so a number, a claim word or a platform name that appears in them may be used:",
  `- App name: ${buyer?.app_name ?? ''}`,
  `- What it does: ${buyer?.what_it_does ?? ''}`,
  `- The buyer's request: ${buyer?.request ?? ''}`,
];

const claimLines = () => [
  'Never make a claim the buyer did not make. These are claims (matched as whole words, any case); the examples after "ok:" are fine:',
  ...CLAIM_PATTERNS.map((c) => `- ${c.label}${c.allowed.length ? ` (ok: ${c.allowed.join(', ')})` : ''}`),
];

const commonRules = () => [
  'English only. Plain text, no emoji.',
  `Digits: use no number that is not in the buyer's words below. Do not invent counts, ratings, years or prices. Numbers with thousands separators are the same as without (1,500 = 1500).`,
  ...claimLines(),
  `Never write ${ADDRESS_MARKS.map((m) => `"${m}"`).join(', ')}: no web address or link.`,
];

const length = (name, l) => {
  const parts = [];
  if (l.min !== undefined) parts.push(`at least ${l.min}`);
  if (l.max !== undefined) parts.push(`at most ${l.max}`);
  return `- ${name}: ${parts.join(' and ')} characters`;
};

const planRules = () => [
  'Length limits (counted in characters):',
  length('headline', LIMITS.headline) + `, and at most ${LIMITS.headline.words} words`,
  length('subline (optional)', LIMITS.subline),
  length('shows', LIMITS.shows),
  length('feature_tagline', LIMITS.feature_tagline),
  `theme.background_from and theme.background_to are colours written #rrggbb. theme.font is one of: ${FONTS.join(', ')}. theme.frame is one of: ${FRAMES.join(', ')}.`,
  'The claim and digit rules cover every headline, subline and the feature_tagline. They do not cover "shows".',
  '"shows" is one sentence on what that screen shows. It is a note for a later step, never shown to the buyer. It may repeat what is on the screen, but never holds a web address or link.',
];

export function planSystemPrompt(buyer) {
  return [
    'You write the headlines for the App Store and Google Play screenshots of a mobile app. You see the buyer\'s screenshots, one after another.',
    'Reply as JSON with: theme, one entry in images for each screenshot (its index as given, a headline, an optional subline, and shows), and a feature_tagline for the feature image.',
    'Look at each screenshot and write a headline about what it really shows.',
    '',
    'Rules. Your reply is checked against every one of them:',
    ...planRules(),
    ...commonRules(),
    '',
    ...buyerBlock(buyer),
  ].join('\n');
}

const textRules = () => [
  'Length limits (counted in characters):',
  length('app_store.subtitle', LIMITS.subtitle),
  length('app_store.promotional_text', LIMITS.promotional_text),
  length('app_store.keywords', LIMITS.keywords) + ', separated by commas only, without the app name',
  length('app_store.description', LIMITS.description),
  length('google_play.short_description', LIMITS.short_description),
  length('google_play.full_description', LIMITS.full_description),
  'The claim and digit rules cover all six fields.',
  `Platforms: the App Store fields never use the whole words ${PLATFORM_WORDS.app_store.map((w) => `"${w}"`).join(' or ')}; the Google Play fields never use ${PLATFORM_WORDS.google_play.map((w) => `"${w}"`).join(', ')}.`,
];

export function textSystemPrompt(buyer) {
  return [
    'You write the store listing text for a mobile app: the App Store fields and the Google Play fields.',
    'Reply as JSON with app_store (subtitle, promotional_text, keywords, description) and google_play (short_description, full_description).',
    'Base the text on what the app does and on the headlines and screen notes you are given. Write facts the buyer gave, nothing more.',
    '',
    'Rules. Your reply is checked against every one of them:',
    ...textRules(),
    ...commonRules(),
    '',
    ...buyerBlock(buyer),
  ].join('\n');
}

/** The note for the one retry: the rules again, then each broken one with its field and the text that broke it. */
export function retryNote(problems, kind = 'plan') {
  const rules = kind === 'text' ? textRules() : planRules();
  return [
    'Your last reply broke these rules. Write the whole reply again and fix every one:',
    ...(problems ?? []).map((p) => `- ${p.field}: ${p.rule}: "${p.text}"`),
    '',
    'The rules again:',
    ...rules,
    ...commonRules(),
  ].join('\n');
}
