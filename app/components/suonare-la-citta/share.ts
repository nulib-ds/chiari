import { colorMap, sonicObjectArray } from './sonic-objects';
import type { SceneItem } from './types';

/** Query-string parameter that carries the shared scene. */
export const SHARE_PARAM = 'sonic-objects';

/** Cap on shared objects: keeps URLs short and bounds work done on untrusted input. */
export const MAX_SHARED_OBJECTS = 50;

// Compact wire format, one item per object:
//
//   <name>.<colorKey>.<x>.<y>      items joined with "_"
//   e.g. airshow.b.512.340_comedyclub.g.100.800
//
// x and y are integers in 0..1000 (tenths of a percent of the canvas size).
// Every separator and character used here is left unescaped by URLSearchParams,
// so the link stays readable. Names are plain [a-z0-9] audio file identifiers.
const ITEM_SEP = '_';
const FIELD_SEP = '.';
const SCALE = 1000;

const defaultColorKeyByName = new Map<string, string>(
  sonicObjectArray.map((object) => [object.audioFile, object.color]),
);

function isColorKey(key: string): boolean {
  return Object.prototype.hasOwnProperty.call(colorMap, key);
}

function toWire(fraction: number): number {
  if (!Number.isFinite(fraction)) return 0;
  return Math.round(Math.min(1, Math.max(0, fraction)) * SCALE);
}

/** Encode a scene into the value of the `sonic-objects` parameter. */
export function encodeScene(items: readonly SceneItem[]): { value: string; truncated: boolean } {
  const known = items.filter((item) => defaultColorKeyByName.has(item.name));
  const kept = known.slice(0, MAX_SHARED_OBJECTS);

  const value = kept
    .map((item) => {
      const colorKey = isColorKey(item.colorKey) ? item.colorKey : defaultColorKeyByName.get(item.name)!;
      return [item.name, colorKey, toWire(item.x), toWire(item.y)].join(FIELD_SEP);
    })
    .join(ITEM_SEP);

  return { value, truncated: known.length > kept.length };
}

/**
 * Decode a parameter value. The input is untrusted (anyone can edit a URL), so
 * malformed or unknown entries are skipped instead of failing the whole scene.
 */
export function decodeScene(value: string | null | undefined): SceneItem[] {
  if (!value) return [];

  const items: SceneItem[] = [];
  for (const part of value.split(ITEM_SEP).slice(0, MAX_SHARED_OBJECTS)) {
    const [name, colorKey, rawX, rawY, ...extra] = part.split(FIELD_SEP);
    const defaultColorKey = defaultColorKeyByName.get(name ?? '');
    if (extra.length > 0 || defaultColorKey === undefined) continue;
    if (!/^\d{1,4}$/.test(rawX ?? '') || !/^\d{1,4}$/.test(rawY ?? '')) continue;

    items.push({
      name,
      colorKey: colorKey && isColorKey(colorKey) ? colorKey : defaultColorKey,
      x: Math.min(SCALE, Number(rawX)) / SCALE,
      y: Math.min(SCALE, Number(rawY)) / SCALE,
    });
  }
  return items;
}

/** Read the shared scene out of a `location.search` string. */
export function readSharedScene(search: string): SceneItem[] {
  return decodeScene(new URLSearchParams(search).get(SHARE_PARAM));
}

/**
 * Return `href` without the scene parameter, keeping every other query
 * parameter and the hash. Returns the input unchanged if the parameter is absent.
 */
export function removeShareParam(href: string): string {
  const url = new URL(href);
  if (!url.searchParams.has(SHARE_PARAM)) return href;
  url.searchParams.delete(SHARE_PARAM);
  return url.toString();
}

/**
 * Build a shareable link for the current page. Other query parameters and the
 * hash are preserved; only the scene parameter is replaced.
 */
export function buildShareUrl(
  items: readonly SceneItem[],
  href: string,
): { url: string; truncated: boolean } {
  const { value, truncated } = encodeScene(items);
  const url = new URL(href);
  if (value) url.searchParams.set(SHARE_PARAM, value);
  else url.searchParams.delete(SHARE_PARAM);
  return { url: url.toString(), truncated };
}
