# The Starwish look

A light page that looks like a desk: blue graph paper, a torn-paper header and footer, white index cards held with
tape, and a gold four-point star. It follows starwish.ing, as Repo Card's preview page copies it.

- Colours: ink `#0e1726` (text), slate `#64748b` (quiet text), blue `#2f5bff` (buttons and the kicker), paper `#f5f7fb`
  (the page). In CSS: `var(--ink)`, `var(--slate)`, `var(--blue)`, `var(--paper-bg)`.
- Fonts: Space Grotesk for headings, Inter for text, Space Mono for labels, numbers and code.

## Where it is used

1. What the agent itself presents to the buyer and that has a look: use it. For example a preview page, or a report
   page.
2. What the agent makes for the buyer to own and use: never. For example their website, or their logo. It gets the
   look the buyer asked for, or the one that fits their project.
3. The picture or clip for the Reddit post: never. For example a still of the report page, or a clip of the preview
   page, shows the plain view (below).

## Make a page

`look.mjs` needs only Node. From a file in the agent's `lib/` folder:

```js
import { escapeHtml, lookPage } from '../look/look.mjs';

const PAGE_URL = 'the address DESIGN.md gives'; // the agent's page on Starwish: copy it from there into your code

const html = lookPage({
  title: 'Your page, checked',
  kicker: 'Page Doctor',            // may be left out
  lede: 'Three things to fix.',     // may be left out
  body: `<article class="paper"><i class="tape" aria-hidden="true"></i><h2>${escapeHtml(heading)}</h2></article>`,
  agent: { displayName: 'Page Doctor', url: PAGE_URL },
});
```

It returns one whole HTML document with the header, the title, your `body` and the footer. The fonts are inside, so
the page opens by double-click and asks no other site for anything. `title`, `kicker`, `lede` and the display name are
text and are escaped for you; the title and the name must be there. `body` goes in as it is, so pass everything you
read from elsewhere through `escapeHtml`. `agent.url` is the agent's page on Starwish, the one `DESIGN.md` gives: the
agent does not read that file when it runs. Any address outside starwish.ing is refused.

A made page carries its fonts inside, about 150,000 characters, after its content. Never read a made page whole, in a
build session or in the agent's own job: search it for what you need.

A page built another way (React, say) starts from `lookCss()`, the whole stylesheet: `fontCss()` and then
`look/starwish.css`. Place the two as `lookPage` does, so that the content comes before the fonts: the text of
`look/starwish.css` in a `<style>` in `<head>`, and `fontCss()` in a second `<style>`, the last thing in `<body>`.
Such a page carries `PLAIN_SCRIPT` first in `<head>`, and puts everything in `<div class="sw">`, with the header, main
part and footer in the classes `lookPage` uses, so that the footer stays and the plain view works. `STAR_SVG` is the
star.

## The parts

- `.paper` with `.tape`: an index card. `<article class="paper"><i class="tape" aria-hidden="true"></i><h2>…</h2>
  <p class="paper-text">…</p></article>`. `tape t2` and `tape t3` put the tape elsewhere.
- `.rows`: names and values. `<dl class="rows"><div><dt>Name</dt><dd>Value</dd></div></dl>`.
- `.mono`: Space Mono, for a number or a code.
- `.cmd`: a dark bar for one command. `<div class="cmd"><span class="cmd-label">1</span><code>npm install</code>
  <button type="button" class="cmd-copy">Copy</button></div>`. The button needs a script of yours. Without one, leave
  it out.
- `.files`: file names side by side. `<div class="files"><span class="file">report.pdf</span></div>`.
- `.sw-button`: the large blue button, on a link.
- `.sw-pill`: the small round blue button, on a link.

## Do not

- Do not add a font, because the three above are the look.
- Do not add a colour beside the palette.
- Do not make a dark version or a second look beside it.
- Do not change a file in `look/`. Your own styles go in a file of your own, whose text comes after the look's: for a
  `lookPage` page, in a `<style>` at the start of `body`.
- Do not remove or reword the footer's line or its link.
- Do not remove `look/fonts/` or its licence texts, because the fonts' licence asks for them.

## The plain view

When the address of a page ends in `#plain`, `PLAIN_SCRIPT` sets the class `sw-plain` on `<html>`. The header, the
footer, the tape and the star are then hidden, the page is plain white with no grid, and a card lies flat: no tilt, no
shadow, no grain, a thin border. The main part keeps its type and its content. It is for a picture that must not carry
the Starwish look, such as the one on the Reddit post.
