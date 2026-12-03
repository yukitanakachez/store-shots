import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SETS, FEATURE, OVERVIEW } from '../lib/sizes.mjs';
import { FONTS } from '../lib/rules.mjs';
import { listingPage, featurePage, overviewPage } from '../lib/template.mjs';

const theme = (font = 'manrope', frame = 'dark') => ({
  background_from: '#112244', background_to: '#3366aa', font, frame, headline_color: '#ffffff', contrast: 9,
});
const shot = { src: 'file:///tmp/in/a.png', width: 1170, height: 2532 };
const bad = '<b>Swim & "win"</b>';

function check(html, w, h) {
  assert.match(html, /^<!doctype html>/i);
  assert.ok(html.includes(`width:${w}px`) && html.includes(`height:${h}px`), 'canvas size');
  assert.ok(!/http/i.test(html), 'no http');
  assert.ok(!/look\/|starwish/i.test(html), 'nothing from look');
  assert.ok(!html.includes('<b>Swim'), 'headline escaped');
}

for (const s of SETS) {
  test(`listingPage ${s.id}`, () => {
    const html = listingPage({ width: s.width, height: s.height, kind: s.kind, theme: theme(), headline: bad, subline: '<i>x</i>', screenshot: shot });
    check(html, s.width, s.height);
    assert.ok(html.includes('&lt;b&gt;Swim &amp; &quot;win&quot;&lt;/b&gt;'));
    assert.ok(html.includes('&lt;i&gt;x&lt;/i&gt;'));
    assert.ok(html.includes('id="headline"') && html.includes('id="headline-box"'));
    assert.ok(html.includes(shot.src));
  });
}

const FAMILIES = { manrope: 'Manrope', outfit: 'Outfit', 'dm-serif-display': 'DM Serif Display' };
function checkFamily(html, font) {
  const own = FAMILIES[font];
  assert.ok(html.includes(`@font-face{font-family:'${own}'`), `${font} @font-face`);
  assert.ok(html.includes(`font-family:'${own}',sans-serif`), `${font} canvas font-family`);
  for (const [f, name] of Object.entries(FAMILIES)) if (f !== font) assert.ok(!html.includes(name), `${name} in ${font} page`);
}

test('each font is inlined', () => {
  for (const f of FONTS) {
    for (const frame of ['dark', 'light']) {
      const html = listingPage({ width: 1080, height: 1920, kind: 'phone', theme: theme(f, frame), headline: 'Hi', screenshot: shot });
      assert.ok(html.includes('data:font/woff2;base64,'), f);
      assert.ok(!/http/i.test(html));
    }
    checkFamily(listingPage({ width: 1080, height: 1920, kind: 'phone', theme: theme(f), headline: 'Hi', screenshot: shot }), f);
    checkFamily(featurePage({ theme: theme(f), appName: 'A', tagline: 'T', screenshot: shot }), f);
    const html = featurePage({ theme: theme(f), appName: 'A', tagline: 'T', screenshot: shot });
    assert.ok(html.includes('data:font/woff2;base64,'), f);
  }
});

function frameNumbers(html) {
  const num = (re) => {
    const m = re.exec(html);
    assert.ok(m, String(re));
    return parseFloat(m[1]);
  };
  const frame = (prop) => num(new RegExp(`\\.frame\\{[^}]*?[;{]${prop}:([\\d.]+)px`));
  return {
    fw: frame('width'), fh: frame('height'), pad: frame('padding'), border: frame('border'),
    sw: num(/\.frame \.screen\{width:([\d.]+)px/), sh: num(/\.frame \.screen\{[^}]*?;height:([\d.]+)px/),
  };
}

function checkFrame(html, shotSize, frameW) {
  const { fw, fh, pad, border, sw, sh } = frameNumbers(html);
  const eps = 0.05;
  if (frameW) assert.ok(Math.abs(fw - frameW) < eps, `frame width ${fw} vs ${frameW}`);
  assert.ok(Math.abs(fw - (sw + 2 * pad + 2 * border)) < eps, 'frame width');
  assert.ok(Math.abs(fh - (sh + 2 * pad + 2 * border)) < eps, 'frame height');
  assert.ok(Math.abs(sw / sh - shotSize.width / shotSize.height) < 0.001, 'screen shape');
}

for (const s of SETS) {
  test(`frame is even ${s.id}`, () => {
    const html = listingPage({ width: s.width, height: s.height, kind: s.kind, theme: theme(), headline: 'x', screenshot: shot });
    checkFrame(html, shot, s.width * (s.kind === 'tablet' ? 0.84 : 0.8));
  });
}

test('frame is even in the feature graphic', () => {
  checkFrame(featurePage({ theme: theme(), appName: 'A', tagline: 'T', screenshot: shot }), shot);
});

test('featurePage', () => {
  const html = featurePage({ theme: theme(), appName: '<b>App</b>', tagline: bad, screenshot: shot });
  check(html, FEATURE.width, FEATURE.height);
  assert.ok(html.includes('&lt;b&gt;App&lt;/b&gt;'));
  assert.ok(html.includes('id="headline-box"'));
  assert.match(html, /<div id="appname" data-size="30">/);
});

test('overviewPage', () => {
  const srcs = Array.from({ length: 7 }, (_, i) => `file:///tmp/${i}.png`);
  const html = overviewPage({ raw: srcs, finished: srcs });
  check(html, OVERVIEW.width, OVERVIEW.height);
  assert.equal((html.match(/<img /g) || []).length, 10);
  assert.ok(!html.includes('file:///tmp/5.png'));
});

test('template does not import look/', () => {
  assert.ok(!/look\//.test(readFileSync(new URL('../lib/template.mjs', import.meta.url), 'utf8')));
});
