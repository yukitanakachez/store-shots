// Store image sizes, in pixels.
// Apple sizes: App Store Connect Help, 'Screenshot specifications'.
// Google sizes: Play Console Help, 'Add preview assets to showcase your app'.
export const SETS = [
  // Apple, 'Screenshot specifications': iPhone 6.9-inch display
  { id: 'iphone-6.9', folder: 'app-store/iphone-6.9', width: 1290, height: 2796, kind: 'phone' },
  // Apple, 'Screenshot specifications': iPhone 6.5-inch display
  { id: 'iphone-6.5', folder: 'app-store/iphone-6.5', width: 1242, height: 2688, kind: 'phone' },
  // Google, 'Add preview assets to showcase your app': phone screenshots (9:16)
  { id: 'play-phone', folder: 'google-play/phone', width: 1080, height: 1920, kind: 'phone' },
  // Apple, 'Screenshot specifications': iPad 13-inch display
  { id: 'ipad-13', folder: 'app-store/ipad-13', width: 2064, height: 2752, kind: 'tablet' },
  // Google, 'Add preview assets to showcase your app': 10-inch tablet screenshots (9:16)
  { id: 'play-tablet-10', folder: 'google-play/tablet-10', width: 1440, height: 2560, kind: 'tablet' },
];

// Google, 'Add preview assets to showcase your app': feature graphic, 1024 x 500
export const FEATURE = { id: 'feature', file: 'google-play/feature-graphic.png', width: 1024, height: 500 };

// The agent's own overview picture (not a store size); shows at most 5 screens.
export const OVERVIEW = { id: 'overview', file: 'overview.png', width: 2000, height: 880, most: 5 };

/** The sets for which at least one image of the set's kind exists. */
export function setsFor(images) {
  const kinds = new Set(images.map((i) => i.kind));
  return SETS.filter((s) => kinds.has(s.kind));
}
