import { test } from 'node:test';
import assert from 'node:assert/strict';
import { naturalCompare, checkParams, checkFiles } from '../lib/check-input.mjs';
import { plainName } from '../lib/app-name.mjs';

const good = { app_name: 'Pocket Tide', what_it_does: 'Tracks tides for small boat owners.' };

test('plainName removes line breaks and escapes markdown characters', () => {
  assert.equal(plainName('a\nb\r\nc'), 'abc');
  assert.equal(plainName('A*B_C'), 'A\\*B\\_C');
  assert.equal(plainName('x\\`{}[]()<>#+-.!|~y'), 'x\\\\\\`\\{\\}\\[\\]\\(\\)\\<\\>\\#\\+\\-\\.\\!\\|\\~y');
  assert.equal(plainName('Plain Name 2'), 'Plain Name 2');
});

test('naturalCompare orders numbers naturally', () => {
  const l = ['10.png', '2.png', 'a/1.png', '1.png', 'a/10.png', 'a/2.png'].sort(naturalCompare);
  assert.deepEqual(l, ['1.png', '2.png', '10.png', 'a/1.png', 'a/2.png', 'a/10.png']);
  assert.equal(naturalCompare('a.png', 'a.png'), 0);
});

test('checkParams accepts good params', () => {
  assert.deepEqual(checkParams(good), { ok: true, job: { ...good, brand_color: null } });
  assert.equal(checkParams({ ...good, brand_color: '#A1b2C3' }).job.brand_color, '#A1b2C3');
  assert.equal(checkParams({ ...good, brand_color: '' }).job.brand_color, null);
  assert.equal(checkParams({ ...good, brand_color: null }).ok, true);
  assert.equal(checkParams({ app_name: 'x'.repeat(30), what_it_does: 'y'.repeat(200) }).ok, true);
  assert.equal(checkParams({ app_name: ' A ', what_it_does: good.what_it_does }).job.app_name, ' A ');
});

test('checkParams refusals', () => {
  const bad = (p) => {
    const r = checkParams(p);
    assert.equal(r.ok, false, JSON.stringify(p));
    assert.ok(r.reason && !r.reason.includes('\n'));
    assert.match(r.note, /^# /);
    return r;
  };
  bad({});
  bad({ ...good, app_name: undefined });
  bad({ ...good, app_name: '' });
  bad({ ...good, app_name: '   ' });
  bad({ ...good, app_name: 5 });
  bad({ ...good, app_name: 'x'.repeat(31) });
  bad({ ...good, what_it_does: 'too short' });
  bad({ ...good, what_it_does: ' '.repeat(20) });
  bad({ ...good, what_it_does: 'y'.repeat(201) });
  bad({ ...good, what_it_does: 5 });
  bad({ ...good, brand_color: '#fff' });
  bad({ ...good, brand_color: 'red' });
  bad({ ...good, brand_color: 12 });
  bad({ ...good, app_name: 'see www.x.com' });
  bad({ ...good, app_name: 'http://x' });
  bad({ ...good, what_it_does: 'Visit www.example.com today' });
  bad({ ...good, what_it_does: 'Go to https://example.com now' });
  const r = bad({ ...good, app_name: 'x'.repeat(31) });
  assert.ok(!r.note.includes('xxxxxxxx'));
  const r2 = bad({ app_name: 'Zed://', what_it_does: good.what_it_does });
  assert.ok(!r2.note.includes('Zed'));
});

const f = (path, w, h, extra = {}) => ({ path, bytes: 1000, readable: true, format: 'png', width: w, height: h, ...extra });
const phone = (p) => f(p, 1000, 2000);

test('checkFiles gives index, slot, kind in natural order', () => {
  const r = checkFiles({
    files: [phone('10.png'), phone('2.png'), f('tab/1.png', 1500, 2000), phone('sub/a.jpg'), phone('1.png')],
    others: ['notes.txt', 'z/readme.md'],
  });
  assert.equal(r.ok, true);
  assert.deepEqual(r.images.map((i) => i.path), ['1.png', '2.png', '10.png', 'sub/a.jpg', 'tab/1.png']);
  assert.deepEqual(r.images.map((i) => i.index), [1, 2, 3, 4, 5]);
  assert.deepEqual(r.images.map((i) => i.kind), ['phone', 'phone', 'phone', 'phone', 'tablet']);
  assert.deepEqual(r.images.map((i) => i.slot), [1, 2, 3, 4, 1]);
  assert.equal(r.images[3].name, 'a.jpg');
  assert.deepEqual(r.images[4], { index: 5, slot: 1, path: 'tab/1.png', name: '1.png', kind: 'tablet', width: 1500, height: 2000, bytes: 1000 });
  assert.deepEqual(r.notUsed, ['notes.txt', 'z/readme.md']);
});

test('checkFiles shape edges', () => {
  const kinds = (w, h) => {
    const r = checkFiles({ files: [phone('a.png'), phone('b.png'), phone('d.png'), f('z.png', w, h)], others: [] });
    return r.ok ? r.images[3].kind : 'refused';
  };
  assert.equal(kinds(800, 2000), 'phone'); // 0.40
  assert.equal(kinds(799, 2000), 'refused');
  assert.equal(kinds(1200, 2000), 'phone'); // 0.60
  assert.equal(kinds(1201, 2000), 'tablet');
  assert.equal(kinds(1600, 2000), 'tablet'); // 0.80
  assert.equal(kinds(1601, 2000), 'refused');
});

test('checkFiles refusals', () => {
  const ok3 = [phone('a.png'), phone('b.png'), phone('c.png')];
  const refuse = (files, others = []) => {
    const r = checkFiles({ files, others });
    assert.equal(r.ok, false);
    assert.ok(r.reason && !r.reason.includes('\n'));
    assert.match(r.note, /^# /);
    return r;
  };
  let r = refuse([...ok3, { path: 'we*ird.png', bytes: 5, readable: false }]);
  assert.ok(r.note.includes('we\\*ird\\.png'));
  assert.ok(!r.note.includes('`we'));
  assert.ok(!r.note.includes('`'));
  r = refuse([phone('a.png'), phone('b.png')]);
  assert.match(r.note, /\b2\b/);
  r = refuse([]);
  assert.match(r.note, /\b0\b/);
  r = refuse(Array.from({ length: 9 }, (_, i) => phone(`${i}.png`)));
  assert.match(r.note, /\b9\b/);
  assert.equal(checkFiles({ files: Array.from({ length: 8 }, (_, i) => phone(`${i}.png`)), others: [] }).ok, true);
  r = refuse([...ok3, f('big.png', 1000, 2000, { bytes: 10 * 1024 * 1024 + 1 })]);
  assert.ok(r.note.includes('big\\.png'));
  assert.equal(checkFiles({ files: [...ok3, f('edge.png', 1000, 2000, { bytes: 10 * 1024 * 1024 })], others: [] }).ok, true);
  r = refuse([...ok3, f('small.png', 599, 1300)]);
  assert.ok(r.note.includes('small\\.png'));
  assert.equal(checkFiles({ files: [...ok3, f('s.png', 600, 1300)], others: [] }).ok, true);
  r = refuse([...ok3, f('wide.png', 2000, 1000)]);
  assert.ok(r.note.includes('wide\\.png'));
  r = refuse([phone('a.png'), phone('b.png'), f('t1.png', 1500, 2000), f('t2.png', 1500, 2000)]);
  assert.match(r.reason, /phone/);
});
