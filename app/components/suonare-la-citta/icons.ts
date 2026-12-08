/**
 * The exhibit's three icons, after Material's (Apache 2.0), on a 24 by 24 grid: a
 * pencil for adding a sound, arrows four ways for moving one, a bin for deleting.
 * The tip shows them beside its lines, and the pointer wears them where each
 * applies: the pencil over the photograph, the arrows over a sound, the bin over
 * Delete and Clear.
 */
export const ICONS = {
  add: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  move: 'M10 9h4V6h3l-5-5-5 5h3v3zm-1 1H6V7l-5 5 5 5v-3h3v-4zm14 2l-5-5v3h-3v4h3v3l5-5zm-9 3h-4v3H7l5 5 5-5h-3v-3z',
  remove: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
};

export type Icon = keyof typeof ICONS;

/** Where each cursor points, in its 32px picture, and the cursor a browser falls back to. */
const POINTS: Record<Icon, { x: number; y: number; fallback: string }> = {
  // The pencil's tip.
  add: { x: 6, y: 26, fallback: 'crosshair' },
  move: { x: 16, y: 16, fallback: 'move' },
  remove: { x: 16, y: 16, fallback: 'pointer' },
};

/**
 * An icon as a CSS `cursor` value: black, edged in white so it shows over light and
 * dark parts of the photograph alike, 32px square, with a keyword to fall back to.
 */
export function iconCursor(icon: Icon): string {
  const { x, y, fallback } = POINTS[icon];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="-2 -2 28 28">` +
    `<path d="${ICONS[icon]}" fill="#000" stroke="#fff" stroke-width="2.5" stroke-linejoin="round" paint-order="stroke"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${x} ${y}, ${fallback}`;
}
