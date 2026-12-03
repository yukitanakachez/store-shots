# Store Shots: design

Raw app screenshots in; finished App Store and Google Play listing images, the store text and a preview page out.
The agent's page on Starwish is https://starwish.ing/@yukitanaka/store-shots.

## In

- Files: 3 to 8 images (PNG, JPEG, WebP), found anywhere under the job's `input/` folder, sub-folders included, any
  names. Used in natural file-name order (`2.png` before `10.png`), compared on the path below `input/`.
- `params.app_name` (1 to 30 characters), `params.what_it_does` (10 to 200), optional `params.brand_color` (`#rrggbb`).
- The request text: free direction (mood, what to stress, audience). It may be empty.

Each image is sorted by its shape, r = width / height, read from the file:
phone when 0.40 <= r <= 0.60, tablet when 0.60 < r <= 0.80, anything else is refused.

## Out (all in `output/`)

| File | What |
|---|---|
| `store-shots.zip` | every listing image, `store-text.md` and `README.txt` (which folder is uploaded where) |
| `preview.html` | the whole listing on one page, in the Starwish look |
| `store-text.md` | starts with the title line `# <app name>: store text`; then the listing text, each field with its measured character count and its limit |
| `overview.png` | 2000x880, plain white: the raw phone screenshots on the left, the finished iPhone images on the right (5 each at most) |
| `result.md` | first lines: the heading `# Store listing images for <app name>` and a sentence naming the app again; then what was made, a table of input file, kind and headline, and the evidence block |

Image sets inside the zip. Every image is an 8-bit RGB PNG without alpha, named `01.png`, `02.png`, ... in input order.
The sizes are constants in `lib/sizes.mjs`, each with a comment naming the store's own help page it comes from.

| Set id | Folder in the zip | Pixels | Made from |
|---|---|---|---|
| `iphone-6.9` | `app-store/iphone-6.9/` | 1290 x 2796 | each phone screenshot |
| `iphone-6.5` | `app-store/iphone-6.5/` | 1242 x 2688 | each phone screenshot |
| `play-phone` | `google-play/phone/` | 1080 x 1920 | each phone screenshot |
| `ipad-13` | `app-store/ipad-13/` | 2064 x 2752 | each tablet screenshot (set left out when there are none) |
| `play-tablet-10` | `google-play/tablet-10/` | 1440 x 2560 | each tablet screenshot (set left out when there are none) |
| `feature` | `google-play/feature-graphic.png` | 1024 x 500 | app name, tagline and the first phone screenshot |

One image: a background gradient, a headline (and an optional subline) at the top, and below it the screenshot in a
plain drawn device frame (a rounded bezel in CSS: no notch, no logo, no named device). The frame's screen has the
screenshot's own shape, so nothing is cropped out of it or stretched. The frame is 80% of the canvas width (tablet
84%), starts at 29% of the height and may run off the bottom edge. These images are the buyer's: they never carry the
Starwish look, its fonts or its star.

The app's name in both files is `params.app_name` exactly as given, written as plain text: markdown's special
characters are escaped with a backslash and line breaks are removed. Every finished job names the app this way; a
refusal for a bad `app_name` does not.

## The job program's steps (`agent.mjs`, in the starter's order)

The harness only orchestrates. Everything that touches image bytes runs on the workspace machine, through
`run_command` with `node <paths.agent>/scripts/<name>.mjs`, a `timeout_seconds` of 240, and `exit_code` checked each
time. Scripts take folders from `jobPaths()`, write a JSON report under `work/`, and the harness reads it with
`readText`.

1. **Check the params** (pure, `lib/check-input.mjs`): the three rules above. Bad: refuse.
2. **Check the files**: `scripts/inspect.mjs` walks `input/`, and for each image file reads format, width and height
   with sharp. It writes `work/inspect.json`. `lib/check-input.mjs` then applies the refusal rules below. Bad: refuse.
3. Progress `Checking your screenshots`. `scripts/thumbs.mjs` writes, for each accepted image, a JPEG at most 768
   pixels on its long side as base64 text wrapped at 76 characters (`work/thumbs/NN.b64`), and its dominant colour
   (sharp `stats().dominant`) into `work/colours.json`.
4. Progress `Writing the headlines`. **Claude call A** (vision, `lib/plan-call.mjs`): the thumbnails, app name, what it
   does, the request text, the dominant colours and `brand_color`. Structured output: `theme` (`background_from`,
   `background_to` as hex, `font` one of the three below, `frame` dark or light), one entry for each input image
   (`index`, `headline`, optional `subline`, `shows`: one sentence on what the screen shows) and `feature_tagline`.
   The reply is saved to `work/plan-raw.json` at once, then validated (below), then saved as `work/plan.json`.
5. Progress `Writing the store text`. **Claude call B** (text only, `lib/text-call.mjs`): app name, what it does, the
   request, and call A's headlines and `shows` lines. Structured output: `app_store` (`subtitle`, `promotional_text`,
   `keywords`, `description`) and `google_play` (`short_description`, `full_description`). Saved to
   `work/text-raw.json` at once, validated, saved as `work/text.json`.
6. Progress `Drawing the listing images`. `scripts/render.mjs --set <id>` once for each set that applies, then for
   `feature` and `overview`. It builds one HTML page for each image (`lib/template.mjs`, a pure function), opens it in
   Chrome through puppeteer-core (`process.env.CHROME_PATH`, else `/usr/bin/google-chrome`; viewport of the exact
   size, scale 1), waits for fonts and images, shrinks the headline in steps of 4% (down to 60%) until it fits its
   box, takes the screenshot, strips alpha with sharp and writes `work/out/<folder>/NN.png`. It reports for each image
   whether the headline fitted.
7. Progress `Packing the files`. `scripts/pack.mjs` writes `store-text.md` and `README.txt`, zips `work/out/` and
   both with fflate into `output/store-shots.zip`, copies `store-text.md` and `overview.png` to `output/`, and builds
   `output/preview.html` (`lib/preview-page.mjs`).
8. **Evidence**: `scripts/verify.mjs` reads back only what is on disk in `output/`: each file's size, the zip's
   entries (unzipped again with fflate), each PNG's header inside the zip, the text fields inside the zip's
   `store-text.md`, and a search of `preview.html`. It writes `work/verify.json`. The harness prints the evidence
   block (`lib/evidence.mjs`) to the log.
9. **`result.md`**, written with `write_file`, then progress `Done`.
10. A crash anywhere: the starter's plain note in `result.md`, exit code 1. No error text, path or key in it.

Progress lines are exactly the fixed phrases above: six a job, none with the buyer's words.

## Outside services, tools, models, credentials

- **Claude**, model `claude-opus-5-5` (one constant in `lib/model.mjs`), through `messages.parse` with
  `output_config.format` of type `json_schema`: the only call the local stand-in covers. Call A: `max_tokens` 2000.
  Call B: `max_tokens` 4000.
- **Credential**: `ANTHROPIC_API_KEY` only, under `harness.credentials`, hosts `api.anthropic.com`, header
  `Authorization: Bearer {value}`. So that the code sends that header whatever the SDK's default is, make the client
  with `new Anthropic({ apiKey: null, authToken: process.env.ANTHROPIC_API_KEY })`. When `AGENT_CLAUDE_PLAN` is `1`,
  use `createClaudePlanClient()` instead, imported inside that check.
- A retry is a new single user turn (the images again, plus the list of broken rules), never a conversation with
  earlier turns: the stand-in folds earlier turns to text and would drop the images.
- **No other service.** Nothing is fetched at run time. No entry under `tools:`.
- **Packages** (exact versions pinned at build, in `dependencies`, each licence checked for MIT shipping):
  `@anthropic-ai/sdk` 1.x, `puppeteer-core` (drives the Chrome already on the workspace machine; it downloads none),
  `sharp`, `fflate`, and three OFL font packages for the buyer's images: `@fontsource/manrope`,
  `@fontsource/outfit`, `@fontsource/dm-serif-display`. `lib/template.mjs` inlines the chosen font's latin woff2 as
  base64, so a page asks no site for anything.
- `workspace.install` and `harness.install` are both `npm ci --omit=dev`: the scripts run on the workspace machine
  and need the same packages.

## Paid calls: at most 4 a job

Call A once, plus at most one retry. Call B once, plus at most one retry. Nothing else costs money. Both calls
finish before any image is drawn. The counter lives in one place (`lib/budget.mjs`) and throws on a fifth call.

Before reading a reply: `stop_reason` of `refusal` stops the job with a plain `result.md` ("the headlines could not be
written for these screenshots") and no retry.

Validation (`lib/validate.mjs`, pure). A broken rule goes into the retry; broken again after the retry, the job stops
with a plain `result.md` and exit code 1, and nothing half-made is delivered.

- Call A: one entry for each input image, indexes complete and unique; `headline` 8 to 34 characters and at most 6
  words; `subline` at most 60; `shows` at most 140; `feature_tagline` at most 40; colours are `#rrggbb`; `font` and
  `frame` are from their lists.
- Call B: `subtitle` <= 30; `promotional_text` <= 170; `keywords` <= 100, comma-separated, without the app's name;
  `description` and `full_description` 300 to 4000; `short_description` <= 80.
- The made-up-fact rules, below, on the text the buyer receives.

**The made-up-fact rules.** They cover only the text the buyer receives: `headline`, `subline`, `feature_tagline` and
the six store text fields. They never cover `shows`, which is an internal note for call B and may repeat anything on
the screen (a lap count, "Best so far", "freestyle").

- Digits: every run of digits in a covered field must also be in the buyer's request or params (`app_name`,
  `what_it_does`). Runs are compared after removing thousands separators, so `1,500` and `1500` are the same run.
- Claims: a fixed list of patterns in `lib/validate.mjs`, each matched case-insensitive on whole words, never as a
  substring. A word is a run of letters, digits, apostrophes and hyphens, so `freestyle`, `ad-free`, `carefree` and
  `bestseller` are each one word and match nothing. The patterns:
  - `#1`, `no. 1`, `number one`;
  - `best` only as a claim: `the best`, `world's best`, or `best` directly before `app`, `way`, `tool`, `tracker`,
    `choice` or `in`. `personal best`, `your best`, `best so far` and `best time` are allowed;
  - `free` only as the whole word standing alone (`free`, `for free`, `free to download`, `free trial`). `ad-free`,
    `freestyle`, `free-form` and `hands-free` are allowed, because a hyphenated word is one word;
  - `award`, `award-winning`, `top-rated`, `top rated`, `% off`, `percent off`, `sale`, `discount`;
  - a currency sign (`$`, `€`, `£`, `¥`) next to a digit.
- Platforms: the App Store fields do not hold the whole words `Android` or `Google Play`; the Google Play fields do
  not hold `iPhone`, `iPad`, `iOS` or `App Store`.
- The buyer's own words are always allowed: a claim pattern, a platform name or a number that is in the buyer's
  request or params (compared case-insensitive) is not a broken rule. A buyer who writes "it is free" may get "free".

**The prompts state every rule up front.** The system prompts of call A and call B are built from the same constants
that `lib/validate.mjs` checks (`lib/rules.mjs`: each length limit, the word limit, the digits rule, the claim
patterns with the allowed examples, the platform rule), and they name the buyer's own numbers and words that are
allowed. So a first reply normally passes and the retry is the exception. The retry repeats the rules and lists each
broken one with its field and the offending text.

Fixed in code with no extra call: `keywords` over 100 loses whole trailing keywords until it fits. With
`brand_color` given, `background_from` is set to it. The headline colour is white or near-black, whichever has the
higher contrast with the background; when neither reaches 4.5:1 against both ends of the gradient, the gradient is
made flat (`background_to` = `background_from`), where one of the two always does.

## Refused before anything is paid for

Each refusal writes `result.md` with a heading, the plain reason and what to send instead, logs `stopped: <reason>`,
makes no Claude call and ends with exit code 0.

- `app_name` or `what_it_does` missing, empty or outside its length; `brand_color` not `#rrggbb`.
- Fewer than 3 images, or more than 8 (the note says how many were found).
- A file with an image extension that cannot be read as PNG, JPEG or WebP (named in the note).
- `app_name` or `what_it_does` holding a web address (`://` or `www.`).
- An image over 10 MB, under 600 pixels wide, or with a shape outside 0.40 to 0.80 (landscape): named in the note.
- Fewer than 3 phone-shaped images.

Files that are not images are ignored, and `result.md` lists them as not used.

## Evidence in the job log and `result.md`

All of it comes from `work/verify.json`, so from the files as written:

- Files: `store-shots.zip`, `preview.html`, `store-text.md`, `overview.png`, each with its bytes.
- Zip entries: every entry with its bytes.
- Checks, each `pass` or `FAIL`:
  - for each set made: `<folder>: N images, one for each <phone|tablet> screenshot`;
  - for each set made: `<folder>: every image is W x H` (from the PNG headers in the zip);
  - `every image is 8-bit RGB without alpha`;
  - `google-play/feature-graphic.png is 1024 x 500`; `overview.png is 2000 x 880`;
  - `every headline fits its box` (from the render reports);
  - `headline contrast is at least 4.5:1`;
  - one for each text limit, such as `App Store subtitle is at most 30 characters`;
  - `no number in the text that is not in the request`; `no claim word in the text`;
  - `result.md and store-text.md name the app` (the harness checks `store-text.md`'s first line from the zip and the
    heading it is about to write);
  - `preview.html links to the agent's page`;
  - `preview.html asks no other site for anything`, defined below.

**The check `preview.html asks no other site for anything`** (`lib/page-check.mjs`, a pure function over the page's
text, used by `scripts/verify.mjs`; it searches the page and never prints it). It looks only for what makes a browser
ask another site. It passes when both hold:

1. No request to another site: no `src=`, no `srcset=`, no `<link ... href=`, no `@import` and no `url(...)` whose
   value, after optional spaces and an optional `"` or `'`, starts with `http:`, `https:` or `//` (case-insensitive).
   `url(#...)` (the star's `url(#sw-gold)`) and `url(data:...)`, with or without quotes (the look's
   `url("data:image/svg+xml...` and its `url(data:font/woff2...` fonts), are allowed, as are `src="data:..."`
   thumbnails.
2. `<a href>` links are not requests and are allowed. The only `http:` or `https:` addresses anywhere in the page are
   `https://starwish.ing` and `https://starwish.ing/@yukitanaka/store-shots`: the look's own three links (the header's
   brand link, the header's Hire pill and the footer's button). An address is read up to the next quote, space, `)`,
   `<` or `>`.

So that the buyer's or Claude's words cannot break point 2: `app_name` and `what_it_does` holding `://` or `www.` are
refused before anything is paid for, and the made-up-fact rules also ban `http`, `://` and `www.` in every covered
field and in `shows` (stated in both prompts).
- After the block, `result.md` and the log list `Headlines (N):` with one line for each input file: its name, phone or
  tablet, and its headline, read back from `work/plan.json`.

`result.md` also says which sets were left out and why (no tablet screenshots), and where each folder is uploaded.

## The look

`look/` is copied from the kit and stays untouched. Only the preview page uses it: `lib/preview-page.mjs` (calls
`lookPage` from `look/look.mjs`, kicker `Store Shots`, `agent: { displayName: 'Store Shots', url:
'https://starwish.ing/@yukitanaka/store-shots' }`), with the agent's own styles in `lib/preview.css`, placed in a
`<style>` at the start of `body`. The page shows one card for each set (the images as JPEG thumbnails 300 pixels
wide, inlined as `data:` addresses, each with its headline), a card for the feature graphic, the store text as
`.rows`, and the file names as `.files`. Every text from the buyer or from Claude goes through `escapeHtml`. The page
opens by double-click and asks no site for anything. Never read a made page whole: search it.

The listing images, `overview.png`, `store-text.md` and the zip never get the look.

## Offline tests (`npm test`: no network, no money, no `claude`)

Stand-ins: a fake Anthropic client that answers from hand-written replies in `test/fixtures/` (a good plan, a plan
with a long headline, a text reply with a made-up number, a refusal), and a fake `mcp` that records calls.

- `check-input.test.mjs`: every refusal rule, the shape sorting, natural order, files in sub-folders.
- `validate.test.mjs`: each limit, the digits rule, the claim patterns, the keyword trimming, the contrast fallback.
  Named cases: `freestyle`, `ad-free` and `personal best` in a headline and in a description pass; `the best app`
  and `free` alone fail; a digit in `shows` passes while the same digit in a headline fails; `1,500` passes when the
  request holds `1500`; `free` passes when the buyer's request holds it; `Android` fails in an App Store field.
- `rules.test.mjs`: each prompt holds every limit and every claim pattern that `lib/validate.mjs` checks.
- `plan-call.test.mjs`, `text-call.test.mjs`: a good reply; one bad reply then a good one (2 calls); two bad replies
  (stops, 2 calls); a refusal (stops, 1 call); the retry is a single user turn that carries the images.
- `budget.test.mjs`: a fifth call throws. `client.test.mjs`: with a fake `fetch`, the SDK client sends the key in
  `Authorization: Bearer`.
- `template.test.mjs`: the HTML for each set has the exact canvas size, the escaped headline, an inlined font and
  no `http` address.
- `inspect.test.mjs`, `pack.test.mjs`, `verify.test.mjs`: run on tiny images made with sharp in a temp folder; the
  zip holds the expected entries; `verify` marks a wrong-sized or alpha PNG as FAIL.
- `verify.test.mjs` and `preview-page.test.mjs` both run the check `preview.html asks no other site for anything` on
  a page made by the real `lookPage` from `look/look.mjs` (through `lib/preview-page.mjs`, with `data:` thumbnails)
  and get pass; on the same page with an added `<img src="https://example.com/a.png">` they get FAIL.
  `page-check.test.mjs` covers each case alone: `url(#sw-gold)`, `url("data:...")` and `url(data:...)` pass;
  `url("https://...")`, `url(//...)`, `srcset=`, `<link href="https://...">` and `@import` fail; an `<a href>` to a
  third address fails point 2.
- `preview-page.test.mjs` also: the page holds the agent's link and escapes a `<script>` in a headline. It searches
  the page, never prints it.
- `render.test.mjs`: draws one set from the samples with the local Chrome and checks the PNG headers. It is skipped
  with a logged reason when `local/find-chrome.mjs` finds no Chrome.
- `agent.test.mjs`: `runJob` end to end with the fakes: a refusal makes no Claude call and still writes `result.md`;
  a good job calls the steps in order, writes the evidence and starts `result.md` with the app's name; a crash leaves the plain note.

## Left out

- Landscape screenshots and games' landscape listings. Languages other than English, and non-Latin scripts.
- Google Play's 7-inch tablet set, and Apple Watch, Apple TV, Mac and Vision Pro sets.
- Named device mockups, tilted or 3D frames, app preview videos, the app icon.
- Uploading to the stores, and any check that the app is the buyer's own.
- Reordering or choosing among the screenshots: all are used, in file-name order.
- More than 8 screenshots or more than one app in a request.
