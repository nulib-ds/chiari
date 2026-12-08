import { colorMap, sonicObjectArray } from './sonic-objects';
import { wordsOf, type Words } from '../la-strada/playthrough.mts';
import type { SceneItem } from './types';

export type { Words };
export { cleanNote, cleanTitle, NOTE_MAX, TITLE_MAX } from '../la-strada/playthrough.mts';

/*
 * The scene, shared, as La Strada shares its variation (LaStrada.client.tsx and
 * la-strada/playthrough.mts): a few characters in the page's address, `?scene=`,
 * which is always a link to the scene as it stands. The address is rewritten (not
 * added to the history) a moment after each change, so Share only copies it, and a
 * page opened on one places every object where it was left, at once. A code that
 * is not a scene opens the page blank and leaves the address. A title and a note may
 * go with it, and the day they were shared (`?title=`, `?note=`, `?date=`), kept and
 * cleaned as La Strada keeps its own (wordsOf, in la-strada/playthrough.mts).
 *
 * A scene is written as `1`, the version of the format, then base64url of these
 * bits:
 *
 *   6 bits   how many objects are placed (at most MAX_SHARED_OBJECTS)
 *   then, for each, in the order they were placed (the last one on top):
 *   5 bits   which sound: its place in sonicObjectArray
 *   3 bits   its color: its place in colorMap's keys
 *   10 bits  x, as a fraction of the canvas width, 0..1023
 *   10 bits  y, as a fraction of the canvas height, 0..1023
 *
 * The canvas is what the audio maps to tempo and volume, so the scene sounds the
 * same on any screen. 28 bits an object: about five characters each, 3 for an
 * empty scene. New sounds and colors go at the end of their lists, so the places
 * of those already shared stay put; a 33rd sound or a 9th color would need a new
 * version.
 */

/** Query-string parameter that carries the shared scene. */
export const SHARE_PARAM = 'scene';

/** Cap on shared objects: keeps links short and bounds work done on untrusted input. */
export const MAX_SHARED_OBJECTS = 50;

const VERSION = '1';
const COUNT_BITS = 6;
const SOUND_BITS = 5;
const COLOR_BITS = 3;
const PLACE_BITS = 10;
const PLACE_MAX = (1 << PLACE_BITS) - 1;

const SOUNDS = sonicObjectArray.map((object) => object.audioFile);
const COLORS = Object.keys(colorMap);

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function toBase64url(bits: number[]): string {
  let out = '';
  for (let i = 0; i < bits.length; i += 6) {
    let value = 0;
    for (let j = 0; j < 6; j++) value = value * 2 + (bits[i + j] ?? 0);
    out += ALPHABET[value];
  }
  return out;
}

function fromBase64url(text: string): number[] | null {
  const bits: number[] = [];
  for (const c of text) {
    const value = ALPHABET.indexOf(c);
    if (value < 0) return null;
    for (let j = 5; j >= 0; j--) bits.push((value >> j) & 1);
  }
  return bits;
}

function toPlace(fraction: number): number {
  if (!Number.isFinite(fraction)) return 0;
  return Math.round(Math.min(1, Math.max(0, fraction)) * PLACE_MAX);
}

/** The code for a scene, and whether objects past the cap were left out. */
export function encodeScene(items: readonly SceneItem[]): { code: string; truncated: boolean } {
  const known = items.filter((item) => SOUNDS.includes(item.name));
  const kept = known.slice(0, MAX_SHARED_OBJECTS);
  const bits: number[] = [];
  const put = (value: number, width: number) => {
    for (let j = width - 1; j >= 0; j--) bits.push((value >> j) & 1);
  };
  put(kept.length, COUNT_BITS);
  for (const item of kept) {
    const sound = SOUNDS.indexOf(item.name);
    const color = COLORS.indexOf(item.colorKey);
    put(sound, SOUND_BITS);
    // An unknown color is written as the sound's own.
    put(color >= 0 ? color : Math.max(0, COLORS.indexOf(sonicObjectArray[sound].color)), COLOR_BITS);
    put(toPlace(item.x), PLACE_BITS);
    put(toPlace(item.y), PLACE_BITS);
  }
  return { code: VERSION + toBase64url(bits), truncated: known.length > kept.length };
}

/**
 * The scene in a code, or null if it is not one: another version, a character out
 * of place, a sound or color that isn't listed, too many objects, or bits to spare.
 * Anyone can edit an address, so nothing in it is trusted.
 */
export function decodeScene(code: string | null | undefined): SceneItem[] | null {
  if (!code || code[0] !== VERSION) return null;
  const bits = fromBase64url(code.slice(1));
  if (!bits) return null;
  let read = 0;
  const take = (width: number) => {
    if (read + width > bits.length) throw new RangeError('short');
    let value = 0;
    for (let j = 0; j < width; j++) value = value * 2 + bits[read++];
    return value;
  };
  try {
    const count = take(COUNT_BITS);
    if (count > MAX_SHARED_OBJECTS) return null;
    const items: SceneItem[] = [];
    for (let i = 0; i < count; i++) {
      const name = SOUNDS[take(SOUND_BITS)];
      const colorKey = COLORS[take(COLOR_BITS)];
      if (name === undefined || colorKey === undefined) return null;
      items.push({ name, colorKey, x: take(PLACE_BITS) / PLACE_MAX, y: take(PLACE_BITS) / PLACE_MAX });
    }
    // What is left is the padding of the last character, and only that.
    if (bits.length - read >= 6 || bits.slice(read).some(Boolean)) return null;
    return items;
  } catch {
    return null;
  }
}

/** No words: no title, no note, no day. */
export const NO_WORDS: Words = { title: '', note: '', date: '' };

/** The words the page was opened with, if any. */
export function wordsAsked(search: string): Words {
  return wordsOf(new URLSearchParams(search));
}

/** Today, as the sharer's own calendar has it: YYYY-MM-DD. */
export function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/**
 * A day as it was typed at the head of a letter in the 1960s, in `locale`:
 * "14 maggio 1964", "May 14, 1964". Written as the calendar date it is, whatever the
 * reader's time zone.
 */
export function dated(date: string, locale: string): string {
  const [year, month, day] = date.split('-').map(Number);
  try {
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
      Date.UTC(year, month - 1, day),
    );
  } catch {
    return date;
  }
}

/** The code the page was opened on, if any: null with none in the address. */
export function sceneAskedFor(search: string): string | null {
  return new URLSearchParams(search).get(SHARE_PARAM);
}

/** A query with the words in it, or with none, keeping whatever else it has. */
export function withWords(params: URLSearchParams, words: Words): URLSearchParams {
  const put = (name: string, value: string | undefined) => (value ? params.set(name, value) : params.delete(name));
  put('title', words.title);
  put('note', words.note);
  put('date', words.date);
  return params;
}

/**
 * `href` with the scene in its query, or with none for an empty scene, and the words
 * left with it, keeping every other parameter and the hash.
 */
export function addressFor(
  items: readonly SceneItem[],
  href: string,
  words: Words = NO_WORDS,
): { url: string; truncated: boolean } {
  const url = new URL(href);
  let truncated = false;
  if (items.length === 0) url.searchParams.delete(SHARE_PARAM);
  else {
    const encoded = encodeScene(items);
    url.searchParams.set(SHARE_PARAM, encoded.code);
    truncated = encoded.truncated;
  }
  withWords(url.searchParams, words);
  return { url: url.href, truncated };
}

/**
 * Put `address` in the address bar in place of the page's own, if it is not there
 * already: replaced, not added to the history. Never throwing: Safari refuses more
 * than 100 changes of the address in 30 seconds, and throws.
 */
export function writeAddress(address: string): void {
  if (address === window.location.href) return;
  try {
    window.history.replaceState(window.history.state, '', address);
  } catch {
    // Past the browser's limit: the next change writes it.
  }
}
