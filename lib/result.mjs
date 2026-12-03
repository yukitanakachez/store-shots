// result.md and the other buyer-facing notes. Pure: everything comes from what the job read back.
import { FEATURE, OVERVIEW, setsFor, SETS } from './sizes.mjs';
import { plainName } from './app-name.mjs';

const cell = (s) => plainName(String(s ?? '').replace(/\s+/g, ' ').trim());
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const line = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

export const resultHeading = (appName) => `# Store listing images for ${plainName(appName)}`;

const UPLOAD = (folder) => (folder.startsWith('app-store/') ? 'App Store Connect' : 'Google Play Console');

/** `Headlines (N):` and one line for each input file: name, phone or tablet, headline. */
export function headlineBlock(images, plan) {
  const lines = images.map((img) => {
    const found = (plan?.images ?? []).find((p) => p.index === img.index);
    return `  ${line(img.name)} (${img.kind}): ${line(found?.headline)}`;
  });
  return [`Headlines (${images.length}):`, ...lines].join('\n');
}

export function buildResult({ appName, images, notUsed = [], plan, evidence, headlines }) {
  const name = plainName(appName);
  const made = setsFor(images);
  const left = SETS.filter((s) => !made.includes(s));
  const count = (kind) => images.filter((i) => i.kind === kind).length;
  const out = [resultHeading(appName), '', `Here are the store listing images and the store text for ${name}.`, '', '## What was made', ''];
  for (const s of made) out.push(`- \`${s.folder}/\`: ${s.width} x ${s.height} pixels, ${plural(count(s.kind), 'image')}`);
  out.push(`- \`${FEATURE.file}\`: ${FEATURE.width} x ${FEATURE.height} pixels, 1 image`);
  out.push(`- \`${OVERVIEW.file}\`: ${OVERVIEW.width} x ${OVERVIEW.height} pixels, a picture of your screenshots next to the finished images`);
  out.push('- `store-text.md`: the text for both stores, and `preview.html`: the whole listing on one page', '- `store-shots.zip`: all of it in one file');
  if (left.length) {
    const kinds = [...new Set(left.map((s) => s.kind))];
    out.push('', '## Left out', '');
    for (const k of kinds) out.push(`- ${left.filter((s) => s.kind === k).map((s) => `\`${s.folder}/\``).join(' and ')}: no ${k} screenshots were sent.`);
  }
  out.push('', '## Where to upload', '');
  for (const s of made) out.push(`- \`${s.folder}/\`: ${UPLOAD(s.folder)}`);
  out.push(`- \`${FEATURE.file}\`: Google Play Console (feature graphic)`);
  out.push('', '## Headlines', '', '| Input file | Kind | Headline |', '| --- | --- | --- |');
  for (const img of images) {
    const found = (plan?.images ?? []).find((p) => p.index === img.index);
    out.push(`| ${cell(img.name)} | ${img.kind} | ${cell(found?.headline)} |`);
  }
  if (notUsed.length) {
    out.push('', '## Not used', '', 'These files are not images, so they were not used:', '');
    for (const f of notUsed) out.push(`- ${cell(f)}`);
  }
  out.push('', '## Evidence', '', '```', evidence, '```', '', headlines, '');
  return out.join('\n');
}

/** A plain note for a job that stopped after the input was accepted. */
export function stopNote(reason) {
  if (reason === 'refusal') {
    return '# The listing images could not be made\n\nNothing was made: the headlines could not be written for these screenshots.\n\nYou can try again with different screenshots, for example ones that show the app on its own screens, or add a short note about what the app does.\n';
  }
  return "# The listing images could not be made\n\nNothing was made: the text could not be written within the stores' rules this time.\n\nPlease try again.\n";
}
