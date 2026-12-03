import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildResult, headlineBlock, resultHeading, stopNote } from '../lib/result.mjs';

const phone = (i, name) => ({ index: i, name, kind: 'phone', path: name });
const tablet = (i, name) => ({ index: i, name, kind: 'tablet', path: name });
const plan = (n) => ({ images: Array.from({ length: n }, (_, k) => ({ index: k + 1, headline: `Headline ${k + 1}` })) });
const EVIDENCE = 'EVIDENCE (read back from the written files)\nChecks (1):\n  x: pass';

const PHONES = [phone(1, 'a.png'), phone(2, 'b.png'), phone(3, 'c.png')];
const BOTH = [...PHONES, tablet(4, 'd.png'), tablet(5, 'e.png')];

function make(images, extra = {}) {
  const p = plan(images.length);
  return buildResult({ appName: 'Lapwing', images, notUsed: [], plan: p, evidence: EVIDENCE, headlines: headlineBlock(images, p), ...extra });
}

test('the heading and the first sentence name the app', () => {
  const md = make(PHONES);
  const lines = md.split('\n');
  assert.equal(lines[0], '# Store listing images for Lapwing');
  assert.equal(resultHeading('Lapwing'), lines[0]);
  assert.match(lines[2], /Lapwing/);
});

test('a phone-only job lists its sets and says the tablet sets were left out', () => {
  const md = make(PHONES);
  assert.match(md, /app-store\/iphone-6\.9\/.*1290 x 2796.*3 images/);
  assert.match(md, /google-play\/phone\/.*1080 x 1920.*3 images/);
  assert.match(md, /google-play\/feature-graphic\.png.*1024 x 500/);
  assert.match(md, /overview\.png.*2000 x 880/);
  assert.doesNotMatch(md, /ipad-13\/.*\d+ images/);
  assert.match(md, /Left out[\s\S]*no tablet screenshots/i);
  assert.match(md, /App Store Connect/);
  assert.match(md, /Play Console/);
});

test('a phone-and-tablet job lists the tablet sets with their counts', () => {
  const md = make(BOTH);
  assert.match(md, /app-store\/ipad-13\/.*2064 x 2752.*2 images/);
  assert.match(md, /google-play\/tablet-10\/.*1440 x 2560.*2 images/);
  assert.doesNotMatch(md, /no tablet screenshots/i);
});

test('the table, the unused files, the evidence in a fence and the headlines list', () => {
  const md = make(BOTH, { notUsed: ['notes.txt'] });
  assert.match(md, /\| Input file \| Kind \| Headline \|/);
  assert.match(md, /\| a\\\.png \| phone \| Headline 1 \|/);
  assert.match(md, /\| d\\\.png \| tablet \| Headline 4 \|/);
  assert.match(md, /Not used[\s\S]*notes\\\.txt/);
  assert.ok(md.includes('```\n' + EVIDENCE + '\n```'));
  assert.ok(md.includes('Headlines (5):\n'));
  assert.match(md, /a\.png \(phone\): Headline 1/);
});

test('markdown characters in a name and a headline are escaped', () => {
  const images = [phone(1, 'a|b.png'), phone(2, 'b.png'), phone(3, 'c.png')];
  const p = plan(3);
  p.images[0].headline = 'Fast | *loud*\nline';
  const md = buildResult({ appName: 'My_App *1* [x]\nnext', images, notUsed: [], plan: p, evidence: EVIDENCE, headlines: headlineBlock(images, p) });
  assert.equal(md.split('\n')[0], '# Store listing images for My\\_App \\*1\\* \\[x\\]next');
  assert.ok(md.includes('a\\|b\\.png'));
  assert.ok(!/\| a\|b/.test(md));
  assert.ok(md.includes('Fast \\| \\*loud\\* line'));
});

test('a FAIL in the evidence stays visible and the file is still written', () => {
  const md = make(PHONES, { evidence: EVIDENCE.replace('pass', 'FAIL') });
  assert.match(md, /x: FAIL/);
});

test('headlineBlock gives one line for each input file', () => {
  const t = headlineBlock(BOTH, plan(5));
  assert.equal(t.split('\n').length, 6);
  assert.equal(t.split('\n')[0], 'Headlines (5):');
});

test('stop notes are plain and say what to do', () => {
  const r = stopNote('refusal');
  assert.match(r, /^# /);
  assert.match(r, /the headlines could not be written for these screenshots/);
  const i = stopNote('invalid');
  assert.match(i, /could not be written within the stores' rules this time/);
  assert.match(i, /try again/i);
  for (const n of [r, i]) assert.doesNotMatch(n, /Error|\/home|sk-/);
});
