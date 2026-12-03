import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildStoreText, parseStoreText, buildReadme } from '../lib/store-text.mjs';
import { STORE_FIELDS, countChars } from '../lib/rules.mjs';
import { SETS } from '../lib/sizes.mjs';

const desc = 'First paragraph.\n\nSecond paragraph\nwith a break.\n\n- a list\n- of things';
const text = {
  app_store: { subtitle: 'Run, log, repeat', promotional_text: 'Promo ✨ text', keywords: 'a,b,c', description: desc },
  google_play: { short_description: 'Short one', full_description: desc + '\n\nMore.' },
};

test('title line escapes markdown characters in the name', () => {
  const md = buildStoreText({ appName: '*My_App* [1] #x', text });
  assert.equal(md.split('\n')[0], '# \\*My\\_App\\* \\[1\\] \\#x: store text');
  assert.ok(md.includes('\n## App Store\n'));
  assert.ok(md.includes('\n## Google Play\n'));
});

test('counts are measured by code points', () => {
  const md = buildStoreText({ appName: 'A', text });
  assert.ok(md.includes('### Promotional text (12 of 170 characters)\n\nPromo ✨ text'));
  assert.equal(countChars('Promo ✨ text'), 12);
});

test('build then parse gives the texts back', () => {
  const md = buildStoreText({ appName: 'A', text });
  const { titleLine, fields } = parseStoreText(md);
  assert.equal(titleLine, '# A: store text');
  assert.equal(fields.length, STORE_FIELDS.length);
  for (const f of fields) {
    assert.equal(f.text, text[f.store][f.key]);
    assert.equal(f.stated, countChars(f.text));
  }
  assert.equal(fields[3].text, desc);
  assert.equal(fields[3].max, 4000);
});

test('README names only the made sets', () => {
  const phone = SETS.filter((s) => s.kind === 'phone');
  const r = buildReadme({ sets: phone, appName: 'A' });
  assert.ok(r.includes('app-store/iphone-6.9/') && r.includes('google-play/phone/'));
  assert.ok(r.includes('feature-graphic.png') && r.includes('store-text.md'));
  assert.ok(!r.includes('ipad-13') && !r.includes('tablet-10'));
  assert.ok(buildReadme({ sets: SETS, appName: 'A' }).includes('iPad 13'));
});
