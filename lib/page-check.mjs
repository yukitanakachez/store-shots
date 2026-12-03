// Searches a page's text for what makes a browser ask another site. It never returns the page, only short notes.
export const AGENT_PAGE = 'https://starwish.ing/@yukitanaka/store-shots';
const ALLOWED = new Set(['https://starwish.ing', AGENT_PAGE]);
const OTHER = String.raw`(?:https?:|//)`;
const short = (s) => s.replace(/\s+/g, ' ').slice(0, 60);

export function pageAsksNoOtherSite(html) {
  const page = String(html);
  const found = [];
  const rules = [
    ['src=', new RegExp(String.raw`\bsrc\s*=\s*["']?\s*${OTHER}`, 'gi')],
    ['srcset=', new RegExp(String.raw`\bsrcset\s*=\s*["']?\s*${OTHER}`, 'gi')],
    ['<link href=', new RegExp(String.raw`<link\b[^>]*?\bhref\s*=\s*["']?\s*${OTHER}`, 'gi')],
    ['@import', /@import\b/gi],
    ['url()', new RegExp(String.raw`url\(\s*["']?\s*${OTHER}`, 'gi')],
  ];
  for (const [name, re] of rules) {
    if (re.test(page)) found.push(`request: ${name}`);
  }
  for (const m of page.matchAll(/https?:\/\/[^"'\s)<>]*/gi)) {
    if (!ALLOWED.has(m[0])) found.push(`address: ${short(m[0])}`);
  }
  return { pass: found.length === 0, found: [...new Set(found)].slice(0, 20) };
}

export function pageLinksToAgent(html) {
  return new RegExp(String.raw`<a\b[^>]*\bhref="${AGENT_PAGE}"`, 'i').test(String(html));
}
