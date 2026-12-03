import { test } from 'node:test';
import assert from 'node:assert/strict';
import { previewPage } from '../lib/preview-page.mjs';
import { pageAsksNoOtherSite, pageLinksToAgent } from '../lib/page-check.mjs';

const thumb = 'data:image/jpeg;base64,/9j/AAAA';
const text = { app_store: { subtitle: 's', promotional_text: 'p', keywords: 'k', description: 'd\n\nd2' }, google_play: { short_description: 'x', full_description: 'f' } };
const make = (headline = 'Plan your week') => previewPage({
  appName: 'Lapwing <b>', text, files: ['store-shots.zip'],
  sets: [{ folder: 'app-store/iphone-6.9', width: 1290, height: 2796, kind: 'phone', images: [{ file: '01.png', headline, thumb }] }],
  feature: { thumb, tagline: 'Tag line' },
});

test('page passes the check, links the agent, holds the parts', () => {
  const html = make();
  assert.equal(pageAsksNoOtherSite(html).pass, true);
  assert.equal(pageLinksToAgent(html), true);
  assert.ok(html.includes('app-store/iphone-6.9') && html.includes('1290 x 2796'));
  assert.ok(html.includes('class="rows"') && html.includes('class="files"') && html.includes('1 of 30 characters'));
  assert.ok(html.includes('Lapwing &lt;b&gt;'));
});
test('a page that asks another site fails', () => {
  const r = pageAsksNoOtherSite(make().replace('</body>', '<img src="https://example.com/a.png"></body>'));
  assert.equal(r.pass, false);
});
test('a script in a headline is escaped', () => {
  const html = make('<script>alert(1)</script>');
  assert.equal(html.includes('<script>alert(1)'), false);
  assert.ok(html.includes('&lt;script&gt;alert(1)'));
});
