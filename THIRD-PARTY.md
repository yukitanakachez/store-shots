# Third-party licences

Store Shots itself is MIT (see [LICENSE](LICENSE)). It installs the packages below; the version is the exact one in
`package.json`, and the licence is the one read from the package's own `package.json` in `node_modules`.

| Package | Version | Licence |
| --- | --- | --- |
| `@anthropic-ai/sdk` | 1.14.0 | Apache-2.0 |
| `puppeteer-core` | 25.19.0 | Apache-2.0 |
| `sharp` | 0.35.6 | Apache-2.0 |
| `fflate` | 0.8.3 | MIT |
| `@fontsource/dm-serif-display` | 5.3.0 | OFL-1.1 |
| `@fontsource/manrope` | 5.3.0 | OFL-1.1 |
| `@fontsource/outfit` | 5.3.0 | OFL-1.1 |

`yaml` 2.9.1 (ISC) is a development dependency used only by the tests; it is not installed for a job.

## sharp and libvips

`sharp` installs the libvips build for the machine as a package of its own (on Linux x64
`@img/sharp-libvips-linux-x64` 1.3.5, licence LGPL-3.0-or-later, with `@img/sharp-linux-x64` 0.35.6, Apache-2.0, and
`@img/colour` 1.1.0, MIT). libvips is used as a separate, unmodified library; the README.md of that package names the licence of libvips (LGPLv3) and of each library built into it.

## Fonts

- The three `@fontsource` packages (DM Serif Display, Manrope, Outfit) are under the SIL Open Font License 1.1.
  Their licence texts ship in their packages in `node_modules`.
- The Starwish look in `look/` embeds three fonts, with their licence texts in `look/fonts/`:
  Space Grotesk (`look/fonts/space-grotesk-OFL.txt`), Inter (`look/fonts/inter-OFL.txt`) and Space Mono
  (`look/fonts/space-mono-OFL.txt`), all under the SIL Open Font License 1.1.

The listing images embed no font file, only drawn text.
