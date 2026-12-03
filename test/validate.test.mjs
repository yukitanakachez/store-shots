import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS, FONTS, FRAMES, CLAIM_PATTERNS, PLATFORM_WORDS, ADDRESS_MARKS, WHITE, NEAR_BLACK, MIN_CONTRAST, STORE_FIELDS, countChars } from '../lib/rules.mjs';
import {
  madeUpNumbers, claimWords, platformWords, addressMarks, validatePlan, trimKeywords,
  validateText, contrastRatio, finishTheme, coveredTexts,
} from '../lib/validate.mjs';

const buyer = { request: '', app_name: 'Lapwise', what_it_does: 'Tracks swim laps and pace.' };
const withReq = (request) => ({ ...buyer, request });
const long = (n) => 'word '.repeat(Math.ceil(n / 5)).slice(0, n).trim().padEnd(n, 'x');

const goodPlan = () => ({
  theme: { background_from: '#112233', background_to: '#223344', font: 'manrope', frame: 'dark' },
  images: [1, 2, 3].map((i) => ({ index: i, headline: `Count every lap ${i === 1 ? 'easily' : 'well'}`, subline: 'Swim smarter', shows: 'A lap list' })),
  feature_tagline: 'Swim smarter',
});
const goodText = () => ({
  app_store: {
    subtitle: 'Swim lap tracking',
    promotional_text: 'Track your swims and see your pace at a glance.',
    keywords: 'swim,laps,pace,pool',
    description: 'x'.repeat(300),
  },
  google_play: { short_description: 'Track swim laps and pace.', full_description: 'y'.repeat(300) },
});
const rulesOf = (problems) => problems.map((p) => p.rule);

test('rules: constants', () => {
  assert.equal(countChars('a😀b'), 3);
  assert.deepEqual(FONTS, ['manrope', 'outfit', 'dm-serif-display']);
  assert.deepEqual(FRAMES, ['dark', 'light']);
  assert.equal(MIN_CONTRAST, 4.5);
  assert.equal(WHITE, '#ffffff');
  assert.match(NEAR_BLACK, /^#[0-9a-f]{6}$/);
  assert.deepEqual(ADDRESS_MARKS, ['http', '://', 'www.']);
  assert.deepEqual(PLATFORM_WORDS.app_store, ['Android', 'Google Play']);
  assert.deepEqual(STORE_FIELDS.map((f) => f.label), ['Subtitle', 'Promotional text', 'Keywords', 'Description', 'Short description', 'Full description']);
  assert.equal(LIMITS.headline.max, 34);
  for (const c of CLAIM_PATTERNS) assert.ok(c.id && c.label && c.regex instanceof RegExp && Array.isArray(c.allowed));
});

test('numbers: digit runs not in the buyer words', () => {
  assert.deepEqual(madeUpNumbers('Over 500 users and 12 laps', buyer), ['500', '12']);
  assert.deepEqual(madeUpNumbers('Trusted by 1,500 swimmers', withReq('we have 1500 users')), []);
  assert.deepEqual(madeUpNumbers('Trusted by 1500 swimmers', withReq('we have 1,500 users')), []);
  assert.deepEqual(madeUpNumbers('Top 10', { ...buyer, app_name: 'Ten10' }), []);
  assert.deepEqual(madeUpNumbers('No digits here', buyer), []);
});

test('claims: words that match nothing', () => {
  for (const t of ['freestyle', 'ad-free', 'carefree', 'bestseller', 'hands-free', 'free-form', 'personal best', 'your best', 'best so far', 'best time', 'Sales team', 'Freestyle swimming'])
    assert.deepEqual(claimWords(t, buyer), [], t);
});

test('claims: each pattern is found', () => {
  const hits = ['the best', "world's best", 'best app', 'best way', 'best tool', 'best tracker', 'best choice', 'best in class', 'free', 'for free',
    'free trial', 'free to download', '#1', 'no. 1', 'No.1', 'number one', 'award', 'award-winning', 'top rated', 'top-rated', '50% off',
    '20 percent off', 'sale', 'discount', '$5', '5€', '£ 3', '¥100', 'THE BEST'];
  for (const t of hits) assert.ok(claimWords(`Try it: ${t}!`, buyer).length > 0, t);
  assert.equal(CLAIM_PATTERNS.length >= 8, true);
  assert.deepEqual(claimWords('Try it for free today', buyer).map((s) => s.toLowerCase()), ['free']);
});

test('claims: the buyer own words are allowed', () => {
  assert.deepEqual(claimWords('Free to start', withReq('make it clear that it is free')), []);
  assert.deepEqual(claimWords('A free app, the best app', withReq('it is FREE')).map((s) => s.toLowerCase()), ['the best', 'best app']);
});

test('platforms: whole words, buyer exemption', () => {
  assert.deepEqual(platformWords('Now on Android', 'app_store', buyer), ['Android']);
  assert.deepEqual(platformWords('Get it on Google Play', 'app_store', buyer), ['Google Play']);
  assert.deepEqual(platformWords('For iPhone and iPad', 'google_play', buyer), ['iPhone', 'iPad']);
  assert.deepEqual(platformWords('Works on Androids', 'app_store', buyer), []);
  assert.deepEqual(platformWords('Now on Android', 'app_store', withReq('also for android')), []);
  assert.deepEqual(platformWords('Now on Android', 'google_play', buyer), []);
});

test('address marks', () => {
  assert.deepEqual(addressMarks('visit www.x.io'), ['www.']);
  assert.deepEqual(addressMarks('https://x.io'), ['http', '://']);
  assert.deepEqual(addressMarks('plain words'), []);
});

test('plan: a good plan has no problems', () => {
  assert.deepEqual(validatePlan(goodPlan(), { imageCount: 3, buyer }), []);
});

test('plan: image entries must be complete and unique', () => {
  const missing = goodPlan(); missing.images.pop();
  assert.ok(rulesOf(validatePlan(missing, { imageCount: 3, buyer })).includes('index'));
  const dup = goodPlan(); dup.images[2].index = 2;
  assert.ok(validatePlan(dup, { imageCount: 3, buyer }).some((p) => p.rule === 'index'));
  const extra = goodPlan(); extra.images.push({ ...extra.images[0], index: 4 });
  assert.ok(rulesOf(validatePlan(extra, { imageCount: 3, buyer })).includes('index'));
  assert.ok(rulesOf(validatePlan({ ...goodPlan(), images: undefined }, { imageCount: 3, buyer })).includes('index'));
});

test('plan: each limit', () => {
  const cases = [
    ['headline', 'Too short', 'ok', 8, 34],
  ];
  void cases;
  const check = (mutate, field, rule) => {
    const p = goodPlan(); mutate(p);
    const found = validatePlan(p, { imageCount: 3, buyer }).filter((x) => x.field === field && x.rule === rule);
    assert.equal(found.length, 1, `${field} ${rule}`);
    return found[0];
  };
  check((p) => { p.images[1].headline = 'Short'; }, 'images[1].headline', 'length');
  check((p) => { p.images[1].headline = 'a'.repeat(35); }, 'images[1].headline', 'length');
  check((p) => { p.images[1].headline = 'one two three four five six seven'; }, 'images[1].headline', 'words');
  check((p) => { p.images[1].subline = 'a'.repeat(61); }, 'images[1].subline', 'length');
  check((p) => { p.images[1].shows = 'a'.repeat(141); }, 'images[1].shows', 'length');
  check((p) => { p.feature_tagline = 'a'.repeat(41); }, 'feature_tagline', 'length');
  const ok = goodPlan(); ok.images[0].headline = 'a'.repeat(34); ok.images[0].subline = 'a'.repeat(60); ok.images[0].shows = 'a'.repeat(140); ok.feature_tagline = 'a'.repeat(40);
  assert.deepEqual(validatePlan(ok, { imageCount: 3, buyer }), []);
  const emoji = goodPlan(); emoji.images[0].headline = '😀'.repeat(8);
  assert.deepEqual(validatePlan(emoji, { imageCount: 3, buyer }), []);
});

test('plan: colours, font, frame', () => {
  const p = goodPlan(); p.theme = { background_from: '#abc', background_to: '112233', font: 'comic', frame: 'neon' };
  const rules = validatePlan(p, { imageCount: 3, buyer }).map((x) => `${x.field}:${x.rule}`);
  assert.deepEqual(rules.sort(), ['theme.background_from:color', 'theme.background_to:color', 'theme.font:font', 'theme.frame:frame']);
});

test('plan: named cases for headlines and shows', () => {
  for (const h of ['Freestyle made easy', 'Go ad-free today', 'Beat your personal best']) {
    const p = goodPlan(); p.images[0].headline = h;
    assert.deepEqual(validatePlan(p, { imageCount: 3, buyer }), [], h);
  }
  for (const [h, rule] of [['The best app for laps', 'claim'], ['Always free for you', 'claim'], ['Count 25 laps easily', 'number'], ['See www.swim.io now', 'address']]) {
    const p = goodPlan(); p.images[0].headline = h;
    assert.ok(rulesOf(validatePlan(p, { imageCount: 3, buyer })).includes(rule), h);
  }
  const shows = goodPlan(); shows.images[0].shows = 'Shows 25 laps and Best so far, freestyle, the best app';
  assert.deepEqual(validatePlan(shows, { imageCount: 3, buyer }), []);
  const bad = goodPlan(); bad.images[0].shows = 'Banner says www.swim.io';
  const probs = validatePlan(bad, { imageCount: 3, buyer });
  assert.deepEqual(probs.map((x) => [x.field, x.rule]), [['images[0].shows', 'address']]);
  const num = goodPlan(); num.images[0].headline = 'Count 25 laps easily';
  assert.equal(validatePlan(num, { imageCount: 3, buyer })[0].field, 'images[0].headline');
});

test('plan: numbers and claims on subline and feature_tagline; buyer words allowed', () => {
  const p = goodPlan(); p.images[1].subline = 'Over 500 swimmers'; p.feature_tagline = 'Free laps';
  const fields = validatePlan(p, { imageCount: 3, buyer }).map((x) => `${x.field}:${x.rule}`);
  assert.deepEqual(fields, ['images[1].subline:number', 'feature_tagline:claim']);
  const q = goodPlan(); q.images[0].headline = 'Count 1,500 laps free';
  assert.deepEqual(validatePlan(q, { imageCount: 3, buyer: withReq('up to 1500 laps, it is free') }), []);
});

test('trimKeywords drops whole trailing keywords', () => {
  const kw = ['swim', 'laps', 'pace', 'pool'];
  assert.deepEqual(trimKeywords(kw), kw);
  const many = Array.from({ length: 20 }, (_, i) => `keyword${String(i).padStart(2, '0')}`);
  const out = trimKeywords(many);
  assert.ok(countChars(out.join(',')) <= 100);
  assert.deepEqual(out, many.slice(0, out.length));
  assert.ok(countChars([...out, many[out.length]].join(',')) > 100);
  assert.deepEqual(trimKeywords(['a'.repeat(101)]), []);
  assert.equal(trimKeywords('swim, laps, pace'), 'swim,laps,pace');
});

test('text: a good reply has no problems', () => {
  assert.deepEqual(validateText(goodText(), buyer), []);
});

test('text: each limit', () => {
  const run = (store, key, value) => {
    const t = goodText(); t[store][key] = value;
    return validateText(t, buyer).filter((p) => p.field === `${store}.${key}`);
  };
  assert.deepEqual(rulesOf(run('app_store', 'subtitle', 'a'.repeat(31))), ['length']);
  assert.deepEqual(run('app_store', 'subtitle', 'a'.repeat(30)), []);
  assert.deepEqual(rulesOf(run('app_store', 'promotional_text', 'a'.repeat(171))), ['length']);
  assert.deepEqual(rulesOf(run('app_store', 'keywords', `${'a,'.repeat(50)}a`)), ['length']);
  assert.deepEqual(rulesOf(run('app_store', 'description', 'a'.repeat(299))), ['length']);
  assert.deepEqual(rulesOf(run('app_store', 'description', 'a'.repeat(4001))), ['length']);
  assert.deepEqual(run('app_store', 'description', 'a'.repeat(4000)), []);
  assert.deepEqual(rulesOf(run('google_play', 'short_description', 'a'.repeat(81))), ['length']);
  assert.deepEqual(rulesOf(run('google_play', 'full_description', 'a'.repeat(299))), ['length']);
  assert.deepEqual(rulesOf(run('google_play', 'full_description', 'a'.repeat(4001))), ['length']);
  assert.deepEqual(rulesOf(run('google_play', 'full_description', undefined)), ['missing']);
});

test('text: keywords are comma-separated and without the app name', () => {
  const t = goodText(); t.app_store.keywords = 'swim; laps; pace';
  assert.deepEqual(rulesOf(validateText(t, buyer)), ['keywords_format']);
  const n = goodText(); n.app_store.keywords = 'swim,lapwise,pace';
  assert.deepEqual(rulesOf(validateText(n, buyer)), ['app_name']);
  const nl = goodText(); nl.app_store.keywords = 'swim\nlaps';
  assert.deepEqual(rulesOf(validateText(nl, buyer)), ['keywords_format']);
});

test('text: named cases in a description', () => {
  for (const d of ['Freestyle, ad-free and built for your personal best. ', 'Track your best so far. ']) {
    const t = goodText(); t.app_store.description = d.repeat(20); t.google_play.full_description = d.repeat(20);
    assert.deepEqual(validateText(t, buyer), [], d);
  }
  const t = goodText(); t.app_store.description = 'The best app. '.repeat(30);
  assert.ok(rulesOf(validateText(t, buyer)).includes('claim'));
  const f = goodText(); f.google_play.short_description = 'free';
  assert.deepEqual(validateText(f, buyer).map((p) => [p.field, p.rule, p.text]), [['google_play.short_description', 'claim', 'free']]);
  assert.deepEqual(validateText(f, withReq('it is free')), []);
});

test('text: numbers, address marks and platform words', () => {
  const t = goodText(); t.app_store.subtitle = 'Over 99 swims';
  assert.deepEqual(rulesOf(validateText(t, buyer)), ['number']);
  const a = goodText(); a.google_play.full_description = 'See www.swim.io. '.repeat(20);
  assert.ok(rulesOf(validateText(a, buyer)).includes('address'));
  const and = goodText(); and.app_store.promotional_text = 'Also on Android';
  assert.deepEqual(validateText(and, buyer).map((p) => [p.field, p.rule]), [['app_store.promotional_text', 'platform']]);
  const gp = goodText(); gp.google_play.short_description = 'Best on iPhone';
  assert.ok(validateText(gp, buyer).some((p) => p.field === 'google_play.short_description' && p.rule === 'platform'));
  const ok = goodText(); ok.google_play.short_description = 'Works on Android'; ok.app_store.subtitle = 'Made for iPhone';
  assert.deepEqual(validateText(ok, buyer), []);
});

test('contrast ratio (WCAG)', () => {
  assert.equal(contrastRatio('#000000', '#ffffff'), 21);
  assert.equal(contrastRatio('#ffffff', '#ffffff'), 1);
  assert.ok(Math.abs(contrastRatio('#777777', '#ffffff') - 4.48) < 0.01);
});

test('finishTheme: brand colour, text colour and contrast', () => {
  const dark = finishTheme({ background_from: '#ff00ff', background_to: '#001133', font: 'outfit', frame: 'light' }, '#112244');
  assert.equal(dark.background_from, '#112244');
  assert.equal(dark.background_to, '#001133');
  assert.equal(dark.headline_color, WHITE);
  assert.equal(dark.font, 'outfit');
  assert.ok(dark.contrast >= MIN_CONTRAST);
  const light = finishTheme({ background_from: '#f0f0ff', background_to: '#ffffff', font: 'manrope', frame: 'dark' }, null);
  assert.equal(light.background_from, '#f0f0ff');
  assert.equal(light.headline_color, NEAR_BLACK);
  assert.ok(light.contrast >= MIN_CONTRAST);
});

test('finishTheme: a mid-grey gradient goes flat and reaches 4.5', () => {
  const t = { background_from: '#707070', background_to: '#858585', font: 'manrope', frame: 'dark' };
  const out = finishTheme(t, null);
  assert.equal(out.background_to, out.background_from);
  assert.ok(out.contrast >= MIN_CONTRAST);
  assert.equal(t.background_to, '#858585', 'input is not changed');
});

test('finishTheme: some end of every grey reaches 4.5 when flat', () => {
  for (let g = 0; g < 256; g++) {
    const h = `#${g.toString(16).padStart(2, '0').repeat(3)}`;
    const out = finishTheme({ background_from: h, background_to: h, font: 'manrope', frame: 'dark' }, null);
    assert.ok(out.contrast >= MIN_CONTRAST, h);
  }
});

test('coveredTexts lists what the buyer receives, never shows', () => {
  const plan = goodPlan(); delete plan.images[1].subline;
  const list = coveredTexts(plan, goodText());
  assert.ok(list.every((x) => 'field' in x && 'store' in x && typeof x.text === 'string'));
  assert.ok(!list.some((x) => x.field.endsWith('.shows')));
  assert.ok(!list.some((x) => x.field === 'images[1].subline'));
  assert.deepEqual(list.filter((x) => x.store === null).map((x) => x.field),
    ['images[0].headline', 'images[0].subline', 'images[1].headline', 'images[2].headline', 'images[2].subline', 'feature_tagline']);
  assert.deepEqual(list.filter((x) => x.store).map((x) => `${x.store}:${x.field}`), [
    'app_store:app_store.subtitle', 'app_store:app_store.promotional_text', 'app_store:app_store.keywords', 'app_store:app_store.description',
    'google_play:google_play.short_description', 'google_play:google_play.full_description']);
  void long;
});

const withName = (app_name) => ({ ...buyer, app_name });
const kwProblems = (keywords, b = buyer) => {
  const t = goodText(); t.app_store.keywords = keywords;
  return validateText(t, b).filter((p) => p.field === 'app_store.keywords');
};

test('keywords: the app name is matched as whole words', () => {
  assert.deepEqual(kwProblems('swimming,laps,pace', withName('Swim')), []);
  assert.deepEqual(kwProblems('golf,laps', withName('Go')), []);
  assert.deepEqual(rulesOf(kwProblems('swim,laps', withName('Swim'))), ['app_name']);
  assert.deepEqual(rulesOf(kwProblems('laps,Swim Pro,pace', withName('swim pro'))), ['app_name']);
  assert.doesNotThrow(() => kwProblems('laps,pace', withName('C++ (Pro)')));
  assert.deepEqual(rulesOf(kwProblems('laps,c++ (pro),pace', withName('C++ (Pro)'))), ['app_name']);
});

test('keywords: empty keywords and empty entries are a format problem', () => {
  assert.deepEqual(rulesOf(kwProblems('')), ['keywords_format']);
  assert.deepEqual(rulesOf(kwProblems(' , ')), ['keywords_format']);
  assert.deepEqual(rulesOf(kwProblems('swim,,laps')), ['keywords_format']);
  const trimmed = trimKeywords('a; '.repeat(40));
  assert.equal(trimmed, '');
  assert.deepEqual(rulesOf(kwProblems(trimmed)), ['keywords_format']);
});

test('trimKeywords returns other values unchanged', () => {
  assert.doesNotThrow(() => trimKeywords(undefined));
  assert.equal(trimKeywords(undefined), undefined);
  assert.equal(trimKeywords(null), null);
  assert.equal(trimKeywords(5), 5);
  const t = goodText(); t.app_store.keywords = trimKeywords(undefined);
  assert.ok(validateText(t, buyer).some((p) => p.field === 'app_store.keywords' && p.rule === 'missing'));
});

test('numbers: a comma list in the buyer words is not one run', () => {
  assert.deepEqual(madeUpNumbers('Swim 25 or 100', withReq('sets of 25,100 or 200 m')), []);
  assert.deepEqual(madeUpNumbers('Swim 25100', withReq('sets of 25,100 or 200 m')), []);
  assert.deepEqual(madeUpNumbers('Trusted by 1,500 swimmers', withReq('we have 1500 users')), []);
  assert.deepEqual(madeUpNumbers('Swim 5 or 1000', withReq('sets of 5,1000')), []);
  assert.deepEqual(madeUpNumbers('Swim 100', withReq('sets of 5,1000')), ['100']);
});
