// Pure checks of the buyer's input, before anything is paid for. No file access.
import { plainName } from './app-name.mjs';

const MAX_BYTES = 10 * 1024 * 1024;

/** Natural order: digit runs compare as numbers (`2.png` before `10.png`). */
export function naturalCompare(a, b) {
  const pa = String(a).match(/\d+|\D+/g) || [];
  const pb = String(b).match(/\d+|\D+/g) || [];
  for (let i = 0; i < Math.min(pa.length, pb.length); i++) {
    const x = pa[i];
    const y = pb[i];
    if (x === y) continue;
    if (/^\d/.test(x) && /^\d/.test(y)) {
      const d = BigInt(x) - BigInt(y);
      if (d !== 0n) return d < 0n ? -1 : 1;
      if (x.length !== y.length) return x.length < y.length ? -1 : 1;
    } else return x < y ? -1 : 1;
  }
  return pa.length === pb.length ? 0 : pa.length < pb.length ? -1 : 1;
}

const refuse = (reason, ...lines) => ({ ok: false, reason, note: `# Store Shots could not start\n\n${lines.join('\n\n')}\n` });

const empty = (s) => typeof s !== 'string' || s.trim() === '';
const hasAddress = (s) => s.includes('://') || s.includes('www.');

export function checkParams(params) {
  const p = params && typeof params === 'object' ? params : {};
  const { app_name, what_it_does, brand_color } = p;
  if (empty(app_name) || app_name.length > 30) {
    return refuse('app_name must be 1 to 30 characters', 'The app name is missing or is not between 1 and 30 characters.', 'Send the name of your app, 1 to 30 characters long.');
  }
  if (empty(what_it_does) || what_it_does.length < 10 || what_it_does.length > 200) {
    return refuse('what_it_does must be 10 to 200 characters', 'The description of what the app does is missing or is not between 10 and 200 characters.', 'Send one or two plain sentences about what the app does, 10 to 200 characters long.');
  }
  if (brand_color !== undefined && brand_color !== null && brand_color !== '' && !(typeof brand_color === 'string' && /^#[0-9a-fA-F]{6}$/.test(brand_color))) {
    return refuse('brand_color must be #rrggbb', 'The brand colour is not written as `#rrggbb`.', 'Send the colour as a hex code such as `#1a73e8`, or leave it out.');
  }
  if (hasAddress(app_name) || hasAddress(what_it_does)) {
    return refuse('app_name or what_it_does holds a web address', 'The app name or the description holds a web address (`://` or `www.`).', 'Send the name and the description as plain words, without web addresses.');
  }
  return { ok: true, job: { app_name, what_it_does, brand_color: brand_color || null } };
}

function kindOf(w, h) {
  const r = w / h;
  if (r >= 0.4 && r <= 0.6) return 'phone';
  if (r > 0.6 && r <= 0.8) return 'tablet';
  return null;
}

export function checkFiles(inspect) {
  const files = inspect?.files || [];
  const others = inspect?.others || [];
  const named = (list) => list.map((f) => plainName(f.path)).join(', ');

  const unreadable = files.filter((f) => !f.readable);
  if (unreadable.length) {
    return refuse('an image file cannot be read', `These files have an image extension but cannot be read as PNG, JPEG or WebP: ${named(unreadable)}.`, 'Send them again as PNG, JPEG or WebP files, or leave them out.');
  }
  if (files.length < 3 || files.length > 8) {
    return refuse(`found ${files.length} images, need 3 to 8`, `I found ${files.length} images (PNG, JPEG or WebP) in your files. Store Shots needs 3 to 8.`, 'Send between 3 and 8 screenshots.');
  }
  const sorted = [...files].sort((a, b) => naturalCompare(a.path, b.path));
  const big = sorted.filter((f) => f.bytes > MAX_BYTES);
  if (big.length) {
    return refuse('an image is over 10 MB', `These images are over 10 MB: ${named(big)}.`, 'Send each screenshot at 10 MB or less.');
  }
  const small = sorted.filter((f) => f.width < 600);
  if (small.length) {
    return refuse('an image is under 600 pixels wide', `These images are under 600 pixels wide: ${named(small)}.`, 'Send screenshots at least 600 pixels wide.');
  }
  const odd = sorted.filter((f) => !kindOf(f.width, f.height));
  if (odd.length) {
    return refuse('an image has the wrong shape', `These images are not shaped like a phone or tablet screenshot (width divided by height from 0.40 to 0.80, portrait): ${named(odd)}.`, 'Send portrait screenshots of a phone or tablet screen.');
  }
  const slots = { phone: 0, tablet: 0 };
  const images = sorted.map((f, i) => {
    const kind = kindOf(f.width, f.height);
    slots[kind] += 1;
    return { index: i + 1, slot: slots[kind], path: f.path, name: f.path.split('/').pop(), kind, width: f.width, height: f.height, bytes: f.bytes };
  });
  if (slots.phone < 3) {
    return refuse(`only ${slots.phone} phone-shaped images, need 3`, `Only ${slots.phone} of your images are phone-shaped. Store Shots needs at least 3 phone screenshots.`, 'Send at least 3 portrait phone screenshots (width divided by height from 0.40 to 0.60).');
  }
  return { ok: true, images, notUsed: [...others] };
}
