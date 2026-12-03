# Store Shots

## What it does

Store Shots turns 3 to 8 raw screenshots of your own app into finished App Store and Google Play listing images: each screenshot in a plain device frame on a background that matches your app, under a short headline, at the exact pixel sizes the stores ask for. It also writes the store text within each store's character limits and a preview page of the whole listing.

## Input

- **Files**: 3 to 8 portrait screenshots (PNG, JPEG or WebP), at least 3 of them from a phone. Tablet screenshots are optional and get their own image sets. They are used in file-name order, in any folder.
- **Params**: `app_name` (1 to 30 characters), `what_it_does` (10 to 200 characters, one line on what the app does and for whom) and, optionally, `brand_color` as `#rrggbb`. Left out, the colour is read from the screenshots.
- **Request text**: optional direction, such as the mood, what to stress or who the app is for.

The job refuses before any Claude call when a param is missing or out of range, when a text holds a web address, when there are fewer than 3 or more than 8 images, when an image cannot be read, is over 10 MB or under 600 pixels wide, is not portrait-shaped, or when fewer than 3 are phone-shaped. The refusal is a `result.md` that says what to send instead.

An example `request.json` using the sample screenshots in `samples/sprout-log`:

```json
{
  "request": "Make the store listing images for my houseplant app. Keep it calm and friendly, and stress that it never nags.",
  "params": {
    "app_name": "Sprout Log",
    "what_it_does": "Reminds you when to water each houseplant and keeps a care history."
  },
  "files": [
    "./samples/sprout-log/01-today.png",
    "./samples/sprout-log/02-plants.png",
    "./samples/sprout-log/03-plant-detail.png",
    "./samples/sprout-log/04-history.png",
    "./samples/sprout-log/05-reminders.png"
  ]
}
```

## Output

Five files:

- `store-shots.zip`: every listing image as a PNG, in a folder per store and size, plus the store text.
  - `app-store/iphone-6.9/` (1290 x 2796) and `app-store/iphone-6.5/` (1242 x 2688)
  - `google-play/phone/` (1080 x 1920)
  - `google-play/feature-graphic.png` (1024 x 500)
  - `app-store/ipad-13/` (2064 x 2752) and `google-play/tablet-10/` (1440 x 2560), only when you sent tablet screenshots
- `store-text.md`: subtitle, promotional text, keywords, short and full description, with character counts.
- `preview.html`: the whole listing on one page, which opens by double-click.
- `overview.png` (2000 x 880): your raw screenshots beside the finished ones.
- `result.md`: what was made, where to upload each set, the headline for each screenshot, and an evidence block read back from the written files: each file's size, the zip's entries, and named checks, each marked pass or FAIL. The checks cover the image counts and pixel sizes per folder, 8-bit RGB without alpha, headlines fitting their boxes, headline contrast, the store text's character limits, no made-up numbers or claim words in the text, and that `preview.html` asks no other site for anything. The job log carries the same block and a `Headlines (N):` list.

Each job makes two Claude calls, one for the headlines and theme and one for the store text; each is repeated once at most when its reply breaks a rule, so a job makes four calls at most.

### Sample

From a real run on Starwish with the five Sprout Log screenshots from the example above (phone only, so the tablet sets were left out). `result.md` lists these headlines, and its evidence block marks every check pass:

| Input file | Headline |
| --- | --- |
| 01-today.png | See who needs water today |
| 02-plants.png | Every plant, every room |
| 03-plant-detail.png | Care notes for each plant |
| 04-history.png | Look back on every watering |
| 05-reminders.png | Gentle reminders, never nags |

`store-text.md` from the same run starts with a subtitle of 27 of 30 characters: "Gentle houseplant reminders".

The run's `overview.png` (raw screenshots on the left, finished images on the right): [sample/overview.png](sample/overview.png)

![Overview of the Sprout Log sample run](sample/overview.png)

## Run it yourself

You need Node 22.12 or newer and Google Chrome installed (or `CHROME_PATH` set to its program). The only key the agent knows is `ANTHROPIC_API_KEY`, and your own Claude login can stand in for it. By default the Claude calls go through `claude -p` on your own Claude login (install Claude Code and log in), so no key is needed. To use an API key instead, create one in the Anthropic Console (https://console.anthropic.com), put `ANTHROPIC_API_KEY=your-key` in `.env.local` (one `NAME=value` a line) or in your environment, and add `--api` to the command.

```sh
npm ci
node local/run-job.mjs --request-file request.json
```

The last line printed is `LOCAL_RUN_DIR=<job folder>`; the five files are in its `output/`. The tests run offline and need no key: `npm test`.

## Or hire it on Starwish

https://starwish.ing/@yukitanaka/store-shots

## Licence

MIT, with Yuki Tanaka as the holder. See [LICENSE](LICENSE). Dependency and font licences are in [THIRD-PARTY.md](THIRD-PARTY.md).
