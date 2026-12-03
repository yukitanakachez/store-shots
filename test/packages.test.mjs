import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { SETS, FEATURE, OVERVIEW, setsFor } from '../lib/sizes.mjs';
import { MODEL } from '../lib/model.mjs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const require = createRequire(import.meta.url);

test('every dependency version is exact and there is no type', () => {
  assert.equal(pkg.type, undefined);
  for (const group of [pkg.dependencies, pkg.devDependencies]) {
    for (const [name, v] of Object.entries(group)) assert.match(v, /^\d+\.\d+\.\d+$/, name);
  }
  assert.ok(pkg.devDependencies.yaml);
  assert.match(pkg.dependencies['@anthropic-ai/sdk'], /^1\./);
});

test('each named package can be imported or resolved', async () => {
  for (const name of ['@anthropic-ai/sdk', 'puppeteer-core', 'sharp', 'fflate']) {
    assert.ok(pkg.dependencies[name], name);
    await import(name);
  }
  for (const name of ['manrope', 'outfit', 'dm-serif-display']) {
    const p = `@fontsource/${name}`;
    assert.ok(pkg.dependencies[p], p);
    assert.ok(require.resolve(`${p}/package.json`));
  }
});

test('SETS, FEATURE and OVERVIEW hold the store sizes', () => {
  assert.deepEqual(SETS, [
    { id: 'iphone-6.9', folder: 'app-store/iphone-6.9', width: 1290, height: 2796, kind: 'phone' },
    { id: 'iphone-6.5', folder: 'app-store/iphone-6.5', width: 1242, height: 2688, kind: 'phone' },
    { id: 'play-phone', folder: 'google-play/phone', width: 1080, height: 1920, kind: 'phone' },
    { id: 'ipad-13', folder: 'app-store/ipad-13', width: 2064, height: 2752, kind: 'tablet' },
    { id: 'play-tablet-10', folder: 'google-play/tablet-10', width: 1440, height: 2560, kind: 'tablet' },
  ]);
  assert.deepEqual(FEATURE, { id: 'feature', file: 'google-play/feature-graphic.png', width: 1024, height: 500 });
  assert.deepEqual(OVERVIEW, { id: 'overview', file: 'overview.png', width: 2000, height: 880, most: 5 });
});

test('setsFor keeps the sets whose kind has an image', () => {
  assert.equal(setsFor([{ kind: 'phone' }]).length, 3);
  assert.equal(setsFor([{ kind: 'phone' }, { kind: 'tablet' }]).length, 5);
  assert.equal(setsFor([{ kind: 'tablet' }]).map((s) => s.id).join(), 'ipad-13,play-tablet-10');
  assert.equal(setsFor([]).length, 0);
});

test('MODEL', () => assert.equal(MODEL, 'claude-opus-5-5'));
