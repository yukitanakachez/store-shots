import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageAsksNoOtherSite, pageLinksToAgent } from '../lib/page-check.mjs';

const pass = ['<path fill="url(#sw-gold)"/>', 'a{b:url("data:image/svg+xml;utf8,<svg xmlns=\'x\'/>")}', 'a{b:url(data:font/woff2;base64,AAAA)}',
  '<img src="data:image/jpeg;base64,AAAA">', '<a href="https://starwish.ing">x</a>', '<a href="https://starwish.ing/@yukitanaka/store-shots">x</a>'];
const fail = ['a{b:url("https://x.com/a.png")}', 'a{b:url(//x.com/a.png)}', "a{b:URL( 'HTTP://x.com')}", '<img srcset="https://x.com/a.png 2x">',
  '<link rel="stylesheet" href="https://x.com/a.css">', '@import "a.css";', '<img src="https://example.com/a.png">',
  '<a href="https://example.com/">x</a>'];

test('allowed cases pass', () => {
  for (const h of pass) assert.equal(pageAsksNoOtherSite(h).pass, true, h);
});
test('other-site cases fail, with short notes', () => {
  for (const h of fail) {
    const r = pageAsksNoOtherSite(h);
    assert.equal(r.pass, false, h);
    assert.ok(r.found.length > 0 && r.found.every((s) => s.length < 100));
  }
});
test('link to the agent', () => {
  assert.equal(pageLinksToAgent('<a class="x" href="https://starwish.ing/@yukitanaka/store-shots" t>'), true);
  assert.equal(pageLinksToAgent('<a href="https://starwish.ing">'), false);
});
