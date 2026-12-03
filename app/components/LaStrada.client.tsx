import {withBasePath} from "@nulib/canopy/base-path";
import {PanelGlyph, Split, SplitPane, Timeline, chaptersOf, initCloverI18n} from "./clover";
import React, {useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState} from "react";
import {
  annotationPage,
  arrangementId,
  between,
  cell,
  cleanNote,
  cleanTitle,
  decodeVariation,
  draw,
  encodeVariation,
  isOriginal,
  localise,
  nearest,
  nudge,
  origin,
  overlaps,
  perform,
  performanceId,
  placed,
  playthroughAt,
  playthroughManifest,
  rangeId,
  readScore,
  rebaser,
  rows,
  snap,
  wordsOf,
  NOTE_MAX,
  TITLE_MAX,
} from "./la-strada/playthrough.mts";
import type {Performance, Piece, Places, Score, Takes, Words} from "./la-strada/playthrough.mts";

/**
 * La strada (Giuseppe Chiari, 1964) as something to play with. The typescript
 * is shown whole; on Clear its actions go off the sheet into a tray beside it, at
 * the head of the Actions panel, and the visitor puts them back anywhere, in
 * whatever order, then has them performed. A line can be taken off the sheet by
 * hand too: carried off it, or with Delete.
 *
 * Everything comes from a IIIF Presentation 3 manifest (see
 * app/scripts/la-strada): canvas 1 is the sheet, canvas 2 the same sheet with
 * its actions erased, canvas 3 the actions' type alone on transparency (what
 * a slip becomes once it has left the paper), and each action is an
 * annotation on canvas 1 whose target is a place and a time, xywh=...&t=...:
 * the region is the slip that falls, and the time is when it comes. The sheet
 * is the clock. The canvas lasts the piece's duration (the score's 30'), the
 * typed area runs from 0 at its top to the end at its bottom, and so wherever
 * a slip is put it has a time, and a performance walks the sheet in the order
 * of those times. The original order is the order of the manifest's own times.
 * Original and Variation show the score as typed or the sheet as arranged, one or
 * the other, as tabs do, the arrangement kept while the original is compared with
 * it; Reset puts every action back where it was typed, Clear takes them all off, and
 * Shuffle lays them on the sheet at random and plays them, saying Stop while it
 * does. Play, on the bar, plays whichever sheet is shown.
 * The annotation's Sound bodies are what is performed, one after another, and a
 * Choice among them offers takes of which one is played; its text is what a
 * screen reader says of the slip when it is reached, and nothing else says it
 * aloud. An action with no sound keeps its time in silence. Annotations on the page whose id
 * ends in /frame (the instructions and title) stay on the sheet.
 *
 * <LaStrada manifest="/la-strada/manifest.json" />
 *
 * A page in another language gives its own words in `labels` and the work's page
 * in that language as `work`. The actions stay as they were typed, in English,
 * and are marked as English there: each slip and each line of the transcription
 * takes the language its annotation's text declares.
 *
 * Things snap to the typewriter's grid. The manifest carries it as a service on
 * the canvas (see app/scripts/la-strada): the width of a character, the height
 * of a line, and the tilt of the typing in the scan, measured from the typing
 * itself. Slips are cut on the grid, and settle on a column and a line; the
 * arrow keys move a slip a tab stop along (a column, if the manifest names
 * none) or a line up or down. Type never lands on type: a slip put down over
 * another, or over the title and instructions, goes to the nearest place on the
 * grid that is clear, and one moved by the keys into another slides on past it
 * to the next clear place that way.
 *
 * The arrangement is played through as a manifest of its own, rebuilt whenever it
 * changes (./la-strada/playthrough.mts), and Clover 4's Timeline (via ./clover)
 * loads that manifest and plays it: it is the seek bar, fixed along the foot of
 * the window. The playthrough is one canvas of sound alone (a Timeline, to
 * Presentation 4 and to Clover) on which the actions' recordings are painted end
 * to end, in the order of the times where their slips stand. The sheet's clock
 * gives the order and no more: the silences it would leave between the actions
 * are left out, so a performance lasts as long as it sounds, not the score's 30'.
 * Its `structures` say what the performance is made of: a Range for every action,
 * naming its time in the performance. Clover reads the Ranges as chapters, so the
 * seek bar marks each action and names it under the pointer, and plays the
 * recordings one after another as one. While a slip is carried the bar already
 * shows the chapters of the playthrough as it would be, the slip's own marked
 * out, so where it would land is seen before it is put down. Only what stands on
 * the sheet is in the playthrough and on the bar: an action in the tray is in
 * neither, and with the sheet clear the bar is empty.
 *
 * Every arrangement is also a variation, a few characters that say where each
 * action stands, which the page's address carries (`?variation=`), so the
 * address bar is always a link to the sheet as it is; Share gives it away. A page
 * opened on one lays the sheet out as it was left, at once. The playthrough is
 * announced as a "la-strada:manifest" event under ids that are the variation's,
 * the same for everyone; the sheet as typed has none, and its playthrough is
 * published with the site (playthrough/original.json).
 *
 * The arrangement is itself a IIIF annotation page too, rebuilt from where things
 * stand every time one moves: the same annotations, in the order of their
 * times, each with a new target (xywh=...&t=...) where it now is. It is
 * announced as a "la-strada:arrangement" event on the section, with the page as
 * the event's detail (and the playthrough is shown in Clover's viewer by
 * LaStradaDebug.client.tsx).
 *
 * Positions are kept in page-width units (the sheet is 100 wide) and drawn
 * with container units, so the board scales with its container and nothing
 * needs measuring except while dragging. Styles: app/styles/la-strada.css.
 */

const LABELS = {
  clear: "Clear",
  stop: "Stop",
  play: "Play",
  pause: "Pause",
  original: "Original",
  variation: "Variation",
  reset: "Reset",
  shuffle: "Shuffle",
  /** The menu that drops down under Variation, holding Reset, Clear and Shuffle: its button's name. */
  variationMenu: "Variation options",
  /** What Original and Variation say of themselves under the pointer, and the menu's
   * items under their names. */
  originalTitle: "The score as it was typed",
  variationTitle: "The sheet as it has been arranged",
  /** What a screen reader calls Original and Variation together. */
  compare: "Compare",
  resetTitle: "Put every action back where it was typed",
  clearTitle: "Take every action off the sheet, into the panel beside it",
  shuffleTitle: "Lay the actions on the sheet in a random order, and play them",
  share: "Share",
  shareTitle: "Share a link to the sheet as it stands",
  linkCopied: "Link copied",
  shareHeading: "Share your variation",
  titleLabel: "Title (optional)",
  noteLabel: "Note (optional)",
  shareHint: "Add optional title and note.",
  /** What a screen reader calls the link shown in Share's dialog, which Copy copies. */
  linkLabel: "Link to share",
  cancel: "Cancel",
  sharedNote: "Shared note",
  /**
   * The locale (a BCP 47 tag) the day a variation was shared is written in, at the
   * head of its shared note, as it was typed at the head of a letter in the 1960s:
   * "May 14, 1964" in en-US, "14 maggio 1964" in it-IT. Named in full, region and
   * all, so it is not left to how a browser reads a bare language.
   */
  dateLocale: "en-US",
  dismissNote: "Dismiss the shared note",
  /**
   * The chapters panel, named as Chiari names what is on the sheet ("All these
   * actions"): its button and its heading, and what it says with nothing on the sheet.
   */
  actions: "Actions",
  noActions: "Nothing on the sheet to play.",
  /** The tray, at the head of the Actions panel: what is off the sheet, and how to put a line back. */
  offSheet: "Off the sheet",
  trayHint: "Press Enter to put it back on the sheet, or drag it there.",
  intro: "Drag a line, or move it with the arrow keys. Delete takes it off the sheet.",
  fallen: "They are off the sheet, in the panel beside it. Drag them onto the sheet, or press Enter on one, then press play.",
  arranged: "In a new order. Move them as you like.",
  by: "by",
  rights: "Rights",
  copy: "Copy",
  failed: "The score could not be loaded.",
  tip: "Move typed actions of the La Strada score to compose the desired order.",
  dismissTip: "Dismiss tip",
  start: "Start",
};
type Labels = typeof LABELS;

type Mode = "original" | "fallen" | "shuffled";

type Phase = "intact" | "falling" | "free" | "rising" | "shuffling";

/** A place in page-width units on the board, as a slip's or a tray card's top left. */
type At = {x: number; y: number};

// ---------------------------------------------------------------------------
// Sounds
// ---------------------------------------------------------------------------

/**
 * A sound in progress: `done` settles when it ends, or at once if stopped. It
 * can be paused and resumed; `done` waits while it is paused.
 */
type Playing = {done: Promise<void>; stop: () => void; pause: () => void; resume: () => void; progress: () => number};
type Controls = {stop?: () => void; pause?: () => void; resume?: () => void; progress?: () => number};

function sounding(begin: (end: () => void) => Controls | void): Playing {
  let end = () => {};
  const done = new Promise<void>((resolve) => (end = resolve));
  const controls = begin(end) || {};
  return {
    done,
    stop: () => {
      controls.stop?.();
      end();
    },
    pause: () => controls.pause?.(),
    resume: () => controls.resume?.(),
    // How far through it is, from 0 to 1.
    progress: () => Math.min(1, Math.max(0, controls.progress?.() ?? 0)),
  };
}

/** A timer that can be paused, keeping what it had left. */
function countdown(ms: number, then: () => void) {
  let left = ms;
  let since = Date.now();
  let running = true;
  let timer = window.setTimeout(then, left);
  return {
    stop: () => window.clearTimeout(timer),
    pause: () => {
      window.clearTimeout(timer);
      left -= Date.now() - since;
      running = false;
    },
    resume: () => {
      since = Date.now();
      running = true;
      timer = window.setTimeout(then, Math.max(0, left));
    },
    /** How long it has run, pauses left out. */
    spent: () => ms - (running ? left - (Date.now() - since) : left),
  };
}

function recording(url: string): Playing {
  return sounding((end) => {
    const audio = new Audio(url);
    audio.onended = () => end();
    audio.onerror = () => end();
    audio.play().catch(() => end());
    return {
      stop: () => audio.pause(),
      pause: () => audio.pause(),
      resume: () => void audio.play().catch(() => end()),
      progress: () => (audio.duration ? audio.currentTime / audio.duration : 0),
    };
  });
}

/** Sounds one after another, each starting when the one before has ended. */
function sequence(steps: (() => Playing)[], gap = 600): Playing {
  return sounding((end) => {
    let current: Playing | null = null;
    let live = true;
    let at = 0;
    const hold = holding();
    (async () => {
      for (let i = 0; live && i < steps.length; i++) {
        await hold.passed();
        if (!live) break;
        at = i;
        current = steps[i]();
        await current.done;
        if (live && i < steps.length - 1) await wait(gap);
      }
      end();
    })();
    return {
      stop: () => {
        live = false;
        current?.stop();
        hold.release();
      },
      pause: () => {
        hold.hold();
        current?.pause();
      },
      resume: () => {
        current?.resume();
        hold.release();
      },
      progress: () => (at + (current?.progress() ?? 0)) / steps.length,
    };
  });
}

/** Silence, for as long as the score gives it. */
function hush(seconds: number): Playing {
  return sounding((end) => {
    const quiet = countdown(seconds * 1000, end);
    return {...quiet, progress: () => quiet.spent() / (seconds * 1000)};
  });
}

/** A gate a run of sounds waits at while it is paused. */
function holding() {
  let held = false;
  let release = () => {};
  return {
    hold: () => {
      held = true;
    },
    release: () => {
      held = false;
      release();
    },
    passed: () => new Promise<void>((resolve) => (held ? (release = resolve) : resolve())),
    get held() {
      return held;
    },
  };
}


/** The take last heard in each part of each action, so that an action never repeats itself. */
const lastTake = new Map<string, number>();

function play(piece: Piece): Playing {
  if (piece.silent || !piece.sounds.length) return hush(piece.length);
  // The parts come one after another; of the takes in a part, any but the one just heard.
  return sequence(
    piece.sounds.map((takes, part) => () => {
      const key = `${piece.id}:${part}`;
      const others = takes.map((_, i) => i).filter((i) => i !== lastTake.get(key));
      const take = others.length ? others[Math.floor(Math.random() * others.length)] : 0;
      lastTake.set(key, take);
      return recording(takes[take].src);
    })
  );
}

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/**
 * How far into its cell, in characters, a typed letter's ink begins: a slip is cut
 * on the typewriter's grid, so its type starts this far in from its left edge.
 */
const BEARING = 0.1;

// ---------------------------------------------------------------------------
// Where things fall
// ---------------------------------------------------------------------------

function shuffled<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Every action off the sheet, in no order: into the tray, beside the sheet. Each is
 * given a place past the sheet's foot, as `arrangement` counts off the sheet (and as
 * a variation lays out what it leaves off), and goes in the order of its `z`, the
 * newest first in the tray.
 */
function scatter(score: Score, z: number): Places {
  const places: Places = {};
  for (const {p, x, y} of rows(score, shuffled(score.actions)).at) {
    places[p.id] = {
      x,
      y,
      z: z++,
      // The lower the line sat on the sheet, the sooner it goes.
      delay: (1 - p.y / score.pageH) * 600 + between(0, 400),
      dur: between(650, 900),
    };
  }
  return places;
}

/** Whether an action stands off the sheet, its middle past the sheet's edges, as `arrangement` has it: in the tray. */
const offSheet = (score: Score, piece: Piece, at: At) => {
  const x = at.x + piece.w / 2;
  const y = at.y + piece.h / 2;
  return x < 0 || x > 100 || y < 0 || y > score.pageH;
};

/**
 * Where the tip's foot rests, in page widths: on the foot of the line typed last above
 * its action, if that is within three lines of it, so that the tip lines up with the
 * lines beside it (on the sheet as typed, "Noises of the people living in the floor
 * above"), a line or so over its action. Null with none so near, and the tip stands
 * just over its action.
 */
function footAbove(score: Score, places: Places, piece: Piece): number | null {
  const at = places[piece.id];
  if (!at) return null;
  let foot = -Infinity;
  for (const p of [...score.actions, ...score.frame]) {
    if (p.id === piece.id) continue;
    const where = places[p.id] ?? p;
    if (offSheet(score, p, where)) continue;
    const bottom = where.y + p.h;
    if (bottom <= at.y + 0.01 && bottom > foot) foot = bottom;
  }
  return foot > -Infinity && at.y - foot <= 3 * score.grid.line ? foot : null;
}

/**
 * Lay every action on the sheet in a random order, as it would have been
 * typed: on lines of its own, indented any number of spaces (or tab stops, if
 * Chiari had any), with blank lines left here and there, all on the
 * typewriter's grid and within the margins and extent the original actions
 * kept to. Reading order is the order of performance, so the order is made
 * first and the placing follows from it.
 */
function arrange(score: Score, z: number): Places {
  const {grid} = score;
  const stride = grid.tab || 1;
  const actions = shuffled(score.actions);
  const left = Math.min(...score.actions.map((p) => p.x));
  const right = Math.max(...score.actions.map((p) => p.x + p.w));
  const top = Math.min(...score.actions.map((p) => p.y));
  const bottom = Math.max(...score.actions.map((p) => p.y + p.h));
  // A slip is cut a whole number of lines high, which is how many it was typed on
  // (its text may wrap otherwise).
  const lines = (p: Piece) => Math.max(1, Math.round(p.h / grid.line));
  const spare = Math.max(0, Math.floor((bottom - top) / grid.line) - actions.reduce((n, p) => n + lines(p), 0));
  // Each spare line goes to a place picked at random, so blanks come singly
  // and in runs, as they do on the page.
  const blank = new Array(actions.length + 1).fill(0);
  for (let i = 0; i < spare; i++) blank[Math.floor(Math.random() * blank.length)]++;
  const places: Places = {};
  let line = 0;
  actions.forEach((p, i) => {
    line += blank[i];
    const room = Math.max(0, Math.floor((right - left - p.w) / (grid.char * stride)));
    const at = cell(grid, Math.floor(between(0, room + 1)) * stride, line);
    places[p.id] = {x: at.x, y: at.y, z: z++, delay: between(0, 500), dur: between(800, 1100)};
    line += lines(p);
  });
  return places;
}

const settles = (places: Places) =>
  Math.max(...Object.values(places).map((p) => p.delay + p.dur)) + 150;

// ---------------------------------------------------------------------------
// The marker
// ---------------------------------------------------------------------------

type Point = [number, number];

/** A stream of random numbers that is the same for the same text, so a line is drawn the same way every time. */
function seeded(text: string): () => number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Points along a straight line from a to b, a few pixels apart: close enough for
 * the marker to bend smoothly where the line turns, far enough apart for its rough
 * edge to be its texture rather than noise.
 */
function straight(a: Point, b: Point): Point[] {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
  return Array.from({length: n + 1}, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
}

/** Points along a cubic curve from a to d. */
function curve(a: Point, b: Point, c: Point, d: Point, n: number): Point[] {
  return Array.from({length: n + 1}, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return [k[0] * a[0] + k[1] * b[0] + k[2] * c[0] + k[3] * d[0], k[0] * a[1] + k[1] * b[1] + k[2] * c[1] + k[3] * d[1]];
  });
}

/**
 * Points along straight runs from point to point, turning at each point between
 * round a short curve, as a hand turns, rather than at a sharp corner. A turn begins
 * `round` pixels before its point and ends as far after it, or less where a run is short.
 */
function rounded(points: Point[], round: number): Point[] {
  const run = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const toward = (a: Point, b: Point, d: number): Point => [a[0] + ((b[0] - a[0]) * d) / (run(a, b) || 1), a[1] + ((b[1] - a[1]) * d) / (run(a, b) || 1)];
  const path: Point[] = [points[0]];
  let from = points[0];
  points.slice(1, -1).forEach((at, i) => {
    const [before, after] = [points[i], points[i + 2]];
    const r = Math.min(round, run(before, at) / 2, run(at, after) / 2);
    const [enter, leave] = [toward(at, before, r), toward(at, after, r)];
    // The cubic that is the quadratic curve from enter to leave, bending toward the point.
    const pull = (p: Point): Point => [p[0] + ((at[0] - p[0]) * 2) / 3, p[1] + ((at[1] - p[1]) * 2) / 3];
    path.push(...straight(from, enter).slice(1), ...curve(enter, pull(enter), pull(leave), leave, Math.max(4, Math.round(r / 2))).slice(1));
    from = leave;
  });
  path.push(...straight(from, points[points.length - 1]).slice(1));
  // No point twice, where a run was too short to leave any of it straight.
  return path.filter((p, i) => i === 0 || run(path[i - 1], p) > 0.5);
}

/**
 * A box drawn round a rectangle in one stroke, as a hand draws one quickly: the pen
 * comes down a little way along the top, goes round, and runs on past where it came
 * down before it lifts. Its corners are each a little off the rectangle's, as
 * `random` has it, by at most `rough` pixels, and turned round a short curve. The
 * middle of its foot, where a line can meet it, is where the rectangle's is.
 */
function roughBox(left: number, top: number, right: number, bottom: number, rough: number, random: () => number): Point[] {
  const off = () => (random() * 2 - 1) * rough;
  const wide = right - left;
  // The foot's corners are off by the same amount up or down, the other way each,
  // so the foot is a little tilted and its middle stays where it is.
  const tilt = off() * 0.6;
  const corners: Point[] = [
    [right + off(), top + off()],
    [right + off(), bottom + tilt],
    [left + off(), bottom - tilt],
    [left + off(), top + off()],
  ];
  const down: Point = [left + wide * (0.06 + 0.06 * random()), top + off() * 0.5];
  const up: Point = [left + wide * (0.16 + 0.1 * random()), top + off() * 0.5];
  return rounded([down, ...corners, up], rough);
}

/**
 * The way the marker goes from the seek bar to what it points at: straight up out of
 * the bar for a little (90px at most), across at an angle, and straight up again for
 * the last little (50px at most), both shorter where there is less room, turning into
 * and out of the angle round a short curve.
 */
function route(start: Point, end: Point): Point[] {
  const up = end[1] - start[1];
  const out: Point = [start[0], start[1] + Math.sign(up) * Math.min(90, 0.4 * Math.abs(up))];
  const into: Point = [end[0], end[1] - Math.sign(up) * Math.min(50, 0.2 * Math.abs(up))];
  return rounded([start, out, into, end], 20);
}

/**
 * The marker's line carried on straight down from where it starts, in its chapter on
 * the seek bar, for 400px, far more than a page moves in a frame: under the rail and
 * the bar's black from the rail's middle down (.fx-strada__timeline::before), and on
 * past the window's foot, so out of sight. The bar is
 * fixed to the window and the line scrolls with the page, and while the page is
 * scrolled the browser shows it a moment before the line is drawn again, the line
 * then standing a little higher or lower than it should. Higher, this is what shows
 * between it and its chapter; lower, its foot goes under the black. Either way it
 * still comes out of its chapter.
 */
function below([x, y]: Point, width: number, run = 400): string {
  const half = width * 0.45;
  const far = y + run;
  return `M${(x - half).toFixed(1)} ${y.toFixed(1)}H${(x + half).toFixed(1)}V${far.toFixed(1)}H${(x - half).toFixed(1)}Z`;
}

/**
 * How far under the rail a line may be carried on, from `rail`, the rail's middle (in
 * the window's pixels). The bar is held to the window's foot until the end of the
 * sheet comes up, and then rests under it, going up with the page: held, all under it
 * is out of sight, and the line goes on 400px; resting, the line and the bar go with
 * the page together, and the line goes only to the bar's own foot, never on over what
 * follows it.
 */
function runOn(exhibit: HTMLElement | null, rail: number): number {
  const bar = exhibit?.querySelector(".fx-strada__timeline")?.getBoundingClientRect();
  if (!bar) return 400;
  return bar.bottom >= window.innerHeight - 1 ? 400 : Math.max(0, bar.bottom - rail);
}

/**
 * Whether the marker's line from the seek bar can arrive at `foot`, the foot of an
 * action (in the window's pixels), whose typed lines are `line` pixels apart. Only
 * while its last line is in sight, under the controls that stay at the window's top:
 * scrolled out of sight above them, the line would run on up the window, to nothing
 * to be seen. Nor while it stands close over the
 * bar, or under it, where the line would have no room to rise and would only run
 * sideways across the type between.
 */
function reachable(exhibit: HTMLElement | null, foot: number, line: number): boolean {
  const controls = exhibit?.querySelector(".fx-strada__bar")?.getBoundingClientRect();
  const ground = exhibit?.querySelector(".fx-strada__foot")?.getBoundingClientRect();
  if (foot - line < Math.max(0, controls?.bottom ?? 0)) return false;
  return !ground || ground.top - foot >= Math.max(72, 4 * line);
}

/**
 * A line of points cut into the dots of a dotted line: runs `dot` pixels long with
 * `gap` pixels between them, each its own short line of points.
 */
function dotted(points: Point[], dot: number, gap: number): Point[][] {
  const dots: Point[][] = [];
  let run: Point[] = [points[0]];
  let on = true;
  let left = dot; // how far the current dot or gap has still to go
  for (let i = 1; i < points.length; i++) {
    let a = points[i - 1];
    const b = points[i];
    let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (d > left) {
      const t = left / d;
      const p: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (on) dots.push([...run, p]);
      else run = [p];
      on = !on;
      d -= left;
      a = p;
      left = on ? dot : gap;
    }
    left -= d;
    if (on) run.push(b);
  }
  if (on && run.length > 1) dots.push(run);
  return dots;
}

/**
 * A marker stroke along a line of points, as the outline of its ink: fuller in the
 * middle than where the pen came down and where it lifted, swelling and thinning a
 * little as the hand presses, its course not quite steady and its edges a little
 * rough, as a hand draws it. A `pinned` stroke is steady where the pen comes down
 * and where it lifts, so that it starts and ends exactly at its first and last points.
 */
function marker(points: Point[], width: number, random: () => number, pinned = false): string {
  // A few slow waves of random phase, for the hand's unsteadiness.
  const waves = (amount: number) => {
    const parts = [1, 2, 3].map((k) => [(amount * (random() - 0.5)) / k, random() * 2 * Math.PI, k]);
    return (t: number) => parts.reduce((sum, [a, phase, k]) => sum + a * Math.sin(2 * Math.PI * k * t + phase), 0);
  };
  const last = points.length - 1;
  const length = points.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - points[i][0], y - points[i][1]), 0);
  // Unsteady by less than the stroke is wide, and by little of a short one, so a box keeps clear of what it rings.
  const drift = waves(Math.min(width * 0.9, length * 0.025));
  const settle = (t: number) => (pinned ? Math.min(1, (t * length) / 40, ((1 - t) * length) / 20) : 1);
  const swell = waves(0.7);
  const left: Point[] = [];
  const right: Point[] = [];
  points.forEach(([x, y], i) => {
    const t = i / last;
    const [x0, y0] = points[Math.max(i - 1, 0)];
    const [x1, y1] = points[Math.min(i + 1, last)];
    const along = Math.hypot(x1 - x0, y1 - y0) || 1;
    const [nx, ny] = [-(y1 - y0) / along, (x1 - x0) / along];
    const half = (width / 2) * (0.45 + 0.55 * Math.sin(Math.PI * t) ** 0.4) * (1 + 0.25 * swell(t)) * (0.94 + 0.12 * random());
    const off = drift(t) * settle(t);
    left.push([x + nx * (off + half), y + ny * (off + half)]);
    right.push([x + nx * (off - half), y + ny * (off - half)]);
  });
  const at = ([x, y]: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  // Each edge as a smooth curve: through the middle of each pair of points, bending at the points.
  const smooth = (edge: Point[]) =>
    edge.slice(1, -1).map((p, i) => `Q${at(p)} ${at([(p[0] + edge[i + 2][0]) / 2, (p[1] + edge[i + 2][1]) / 2])}`).join("") + `L${at(edge[edge.length - 1])}`;
  const cap = ((width / 2) * 0.45).toFixed(1);
  const back = right.slice().reverse();
  return `M${at(left[0])}${smooth(left)}A${cap} ${cap} 0 0 0 ${at(back[0])}${smooth(back)}A${cap} ${cap} 0 0 0 ${at(left[0])}Z`;
}

// ---------------------------------------------------------------------------
// The exhibit
// ---------------------------------------------------------------------------

/**
 * The arrangement, shared: a variation (./la-strada/playthrough.mts) in the page's
 * address, `?variation=`, which opens the sheet as it was left and rebuilds its
 * playthrough. A query, as the Watch page's `?iiif-content=` is, so the page never
 * scrolls to it, and another link opened in the same tab is a fresh page.
 */
const PARAM = "variation";
/** How long the address waits after the sheet's last change before it is written. */
const ADDRESS_MS = 250;

/** The variation the page was opened on, if any: null with none in the address. */
const askedFor = () => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get(PARAM));

/**
 * The words the page was opened with, if any: a title and a note, from `?title=` and
 * `?note=`, and the day they were shared, from `?date=`.
 */
const NO_WORDS: Words = {title: "", note: "", date: ""};
const wordsAsked = (): Words => (typeof window === "undefined" ? NO_WORDS : wordsOf(new URLSearchParams(window.location.search)));

/** An address's query, with a variation and words in it, or with none, keeping whatever else it has. */
function withVariation(params: URLSearchParams, variation: string | null, words: Words) {
  const put = (name: string, value: string | null) => (value ? params.set(name, value) : params.delete(name));
  put(PARAM, variation);
  put("title", words.title);
  put("note", words.note);
  put("date", words.date ?? "");
  return params;
}

/** Today, as the sharer's own calendar has it: YYYY-MM-DD. */
const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

/**
 * A day as it was typed at the head of a letter in the 1960s, in the page's locale
 * (`dateLocale`): "14 maggio 1964", "May 14, 1964". Written as the calendar date it
 * is, whatever the reader's time zone.
 */
function dated(date: string, locale: string): string {
  const [year, month, day] = date.split("-").map(Number);
  try {
    return new Intl.DateTimeFormat(locale, {day: "numeric", month: "long", year: "numeric", timeZone: "UTC"}).format(Date.UTC(year, month - 1, day));
  } catch {
    return date;
  }
}

/**
 * Put `address` in the address bar in place of the page's own, if it is not there
 * already: replaced, not added to the history. Never throwing: Safari refuses more
 * than 100 changes of the address in 30 seconds, and throws, and an effect that threw
 * would take the exhibit down with it (Chrome quietly drops them past its own limit).
 */
function writeAddress(address: string) {
  if (address === window.location.href) return;
  try {
    window.history.replaceState(window.history.state, "", address);
  } catch (_) {
    // Past the browser's limit: the next change writes it.
  }
}

/**
 * The score's manifest, asked for again after a moment should the network drop it, as
 * a phone's will: three tries, each given up after 15 seconds, so that a request that
 * never answers does not leave the page empty for good. One the server says is not
 * there (4xx) is not asked for again.
 */
async function fetchScore(url: string, visit: {live: boolean}): Promise<unknown> {
  let last: unknown = null;
  for (const wait of [0, 1000, 3000]) {
    if (wait) await new Promise((resolve) => window.setTimeout(resolve, wait));
    if (!visit.live) break;
    const abort = new AbortController();
    const timer = window.setTimeout(() => abort.abort(), 15000);
    try {
      const response = await fetch(url, {signal: abort.signal});
      if (response.ok) return await response.json();
      last = response.status;
      if (response.status < 500) break;
    } catch (error) {
      last = error;
    } finally {
      window.clearTimeout(timer);
    }
  }
  throw last;
}

/** The page's own address with a variation in it, or with none for the sheet as typed, and the words left with it. */
function addressFor(variation: string | null, words: Words = NO_WORDS): string {
  const url = new URL(window.location.href);
  withVariation(url.searchParams, variation, words);
  return url.href;
}

/**
 * This page where the site is published, with a variation and its words in its
 * address: the link that rebuilds a playthrough, which is its homepage. The site is
 * where the score's manifest sits (one level up), and the page is wherever it is under
 * the site here.
 */
function exhibitAt(score: Score, variation: string | null, words: Words = NO_WORDS): string {
  const site = score.base.replace(/[^/]+\/$/, "");
  const root = withBasePath("/");
  const {pathname} = window.location;
  const path = pathname.startsWith(root) ? pathname.slice(root.length) : pathname.replace(/^\//, "");
  const query = withVariation(new URLSearchParams(), variation, words).toString();
  return `${site}${path}${query ? `?${query}` : ""}`;
}

/** What a playthrough is called: the sheet as typed, or as a visitor has put it. */
const AS_TYPED = "La strada, as typed";
const AS_MADE = "La strada, in the order made";

/** A time on the bar, in whole seconds, as minutes and seconds: 7:05. */
const stamp = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;


/** Whether the visitor has asked for less motion. */
const motionless = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** How the chapters panel slides, and the sheet with it: how long, and how it eases. */
const SLIDE_MS = 260;
const SLIDE_EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

/**
 * The chapters panel sliding out from the window's end, or back. The sheet takes its
 * new width in one layout rather than as the panel comes: drawn again at every width
 * on the way, the scan and its twenty-five slips would make every frame of the slide
 * a slow one. So the panel moves by a transform, and the sheet is scaled by one from
 * the width it had to the width it has, paper and type as one picture (`scaleSheet`),
 * its end going with the panel's edge; neither costs a frame anything. Under reduced
 * motion it is there, or gone, at once. `done` follows either way, once, and never
 * waits on the animation: a browser holds animations back in a page it is not
 * showing, and the panel would be left half closed until it showed it again.
 */
function slide(pane: HTMLElement | null, opening: boolean, done?: () => void) {
  let over = false;
  const finish = () => {
    if (over) return;
    over = true;
    done?.();
  };
  if (!pane || motionless() || typeof pane.animate !== "function" || document.visibilityState === "hidden") return finish();
  const frames: Keyframe[] = [
    {transform: "translateX(100%)", opacity: 0},
    {transform: "none", opacity: 1},
  ];
  const run = pane.animate(opening ? frames : [...frames].reverse(), {duration: SLIDE_MS, easing: SLIDE_EASE});
  run.onfinish = finish;
  run.oncancel = finish;
  window.setTimeout(finish, 400);
}

/**
 * The sheet scaled, as one picture, from one width to another as the panel slides:
 * from as wide as `from` to as it is laid out, or (`to`) from as it is laid out to as
 * wide as `to`, held there until let go. Anchored at its top left, its end keeps to the
 * panel's edge all the way, both easing alike. Not under reduced motion, nor in a page
 * not shown.
 */
function scaleSheet(sheet: HTMLElement | null, widths: {from?: number; to?: number}): Animation | null {
  if (!sheet || motionless() || typeof sheet.animate !== "function" || document.visibilityState === "hidden") return null;
  const laid = laidWidth(sheet);
  const from = (widths.from ?? laid) / laid;
  const to = (widths.to ?? laid) / laid;
  if (!laid || Math.abs(from - to) < 0.001) return null;
  return sheet.animate([{transform: `scale(${from})`}, {transform: `scale(${to})`}], {duration: SLIDE_MS, easing: SLIDE_EASE, fill: "forwards"});
}

/** The sheet's width as it is laid out, to the fraction of a pixel, whatever scales it meanwhile. */
const laidWidth = (sheet: HTMLElement) => parseFloat(getComputedStyle(sheet).width) || 0;

/**
 * The page's language, as Canopy sets it on <html> for each locale. Clover's
 * controls speak it.
 */
const pageLanguage = () => (typeof document !== "undefined" && document.documentElement.lang) || "en";

/** The Timeline's transport stays in sight: it is the page's seek bar, not a picture's. */
const TIMELINE = {hideDelay: Infinity};

export default function LaStrada({
  manifest,
  work,
  labels,
  tipFor = "churchill",
}: {
  /** The exhibit's IIIF manifest. */
  manifest: string;
  /**
   * The action the tip stands over, by its id (the last part of its
   * annotation's id), and the dotted line goes to from its chapter on the seek bar.
   * The first action, if there is none of that id.
   */
  tipFor?: string;
  /**
   * The work's own page, which the credit's title links to: the manifest's homepage,
   * unless this names another, as a page in another language does.
   */
  work?: string;
  /** Interface text, to translate or reword. */
  labels?: Partial<Labels>;
}) {
  const text = {...LABELS, ...labels};
  const [score, setScore] = useState<Score | null>(null);
  const [failed, setFailed] = useState(false);
  const [phase, setPhase] = useState<Phase>("intact");
  const [places, setPlaces] = useState<Places>({});
  const [lifted, setLifted] = useState<string | null>(null);
  // The take each part with several has in the performance: another after each
  // performance, so that none repeats itself.
  const [takes, setTakes] = useState<Takes>({});
  // What Clover's Timeline is given to play: the recomposed manifest, as this page
  // serves it, and the performance it carries. With the sheet clear there is no
  // manifest to play, and no Timeline.
  const [live, setLive] = useState<{manifest: any | null; performance: Performance} | null>(null);
  // The Timeline's own media element, by which the exhibit starts, stops and follows it.
  const [media, setMedia] = useState<HTMLVideoElement | null>(null);
  // Whether a performance is under way: begun, and neither over nor stopped, though it
  // may be paused; and whether it is sounding now.
  const [underway, setUnderway] = useState(false);
  const [playing, setPlaying] = useState(false);
  // The action being heard: in the performance, as the Timeline reaches it...
  const [now, setNow] = useState<string | null>(null);
  // ...or alone, as its slip's own key plays it.
  const [alone, setAlone] = useState<string | null>(null);
  // The action pointed at, or reached with the keyboard, on the seek bar or on the
  // sheet, whose chapter and type a line ties together.
  const [pointing, setPointing] = useState<string | null>(null);
  // Let go of, the pointing goes back to the slip that has focus.
  const unpoint = (id: string) =>
    setPointing((was) => {
      if (was !== id) return was;
      const focused = document.activeElement as HTMLElement | null;
      if (!focused || !section.current?.contains(focused)) return null;
      return focused.dataset.action ?? null;
    });
  // What the marker draws between them, in the page's pixels: a line from the chapter
  // to the action, and a box round the action, where the line ends.
  // They are written straight into the drawing, as the tip's are, rather than through
  // React: React would draw them a frame after the page has scrolled, and meanwhile
  // the line, which scrolls with the page, would come away from the chapter on the
  // bar, which does not.
  const sketch = useRef<SVGSVGElement>(null);
  const sketchLine = useRef<SVGPathElement>(null);
  const sketchRing = useRef<SVGPathElement>(null);
  const sketchWarp = useRef<SVGFEDisplacementMapElement>(null);
  // `aside` is whether the pointer is on another slip than the boxed one, which the
  // box then shows in black, the pink being the line's.
  const paint = (drawn: {line: string | null; ringed: string | null; aside: boolean; rough: number} | null) => {
    sketchLine.current?.setAttribute("d", drawn?.line ?? "");
    sketchRing.current?.setAttribute("d", drawn?.ringed ?? "");
    sketchRing.current?.classList.toggle("is-aside", !!drawn?.aside);
    if (drawn) sketchWarp.current?.setAttribute("scale", drawn.rough.toFixed(2));
  };
  // The slip that has focus, reached by Tab or by a press: only it is boxed; pointed
  // at otherwise, a slip gets only the line.
  const [focused, setFocused] = useState<string | null>(null);
  const [resized, setResized] = useState(0);
  // Which of the three arrangements the sheet is in: as typed, as it fell (or as the
  // visitor has since put it) or shuffled.
  const [mode, setMode] = useState<Mode>("original");
  // The arrangement kept aside while the original is shown in its place, to compare
  // the two: where everything stood, and which arrangement it was, to come back to.
  const [kept, setKept] = useState<{places: Places; mode: Mode} | null>(null);

  // What the controls say for a moment in place of their guide, as Share's dialog has
  // them say once it has copied the link.
  const [notice, setNotice] = useState<string | null>(null);
  // The words left with the variation, a title and a note, both optional: from the
  // address the page was opened on, and from whoever shares it here (the Share dialog).
  // Shown, as the shared note, only as they came with the address: to whoever opens a
  // link someone shared, not to the one who has just shared it, whose words go into
  // the link and the address and stay out of sight.
  const [words, setWords] = useState<Words>(wordsAsked);
  const [received, setReceived] = useState(true);
  const shareDialog = useRef<HTMLDialogElement>(null);
  const shareButton = useRef<HTMLButtonElement>(null);
  const shareField = useRef<HTMLInputElement>(null);
  // Variation's menu, dropping down under it in the header: what makes a variation of
  // the sheet below, or lets it go (Reset, Clear, Shuffle). Open or not; where focus
  // goes in it as it opens (its first item, or from ArrowUp its last); and its button,
  // which focus comes back to as it closes.
  const [menuOpen, setMenuOpen] = useState(false);
  const menuFrom = useRef<"first" | "last">("first");
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuList = useRef<HTMLDivElement>(null);
  const menuItems = () => [...(menuList.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
  useLayoutEffect(() => {
    if (!menuOpen) return;
    const items = menuItems();
    (menuFrom.current === "last" ? items[items.length - 1] : items[0])?.focus();
    // A press anywhere else, Variation beside it too, closes it, leaving focus where the
    // press puts it.
    const away = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.(".fx-strada__menu-button, .fx-strada__menu-list")) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [menuOpen]);
  // The chapters panel, beside the sheet: open or not, and the parts of it handled here.
  // Out from the start wherever it stands beside the sheet (a window wider than 64rem,
  // app/styles/la-strada.css); in a narrower one, where it would lie over the sheet,
  // only when asked for.
  const [chaptersOpen, setChaptersOpen] = useState(
    () => typeof window !== "undefined" && !!window.matchMedia?.("(min-width: 64.0625rem)").matches,
  );
  const chaptersPane = useRef<HTMLElement>(null);
  const chaptersList = useRef<HTMLElement>(null);
  const chaptersButton = useRef<HTMLButtonElement>(null);
  // Whether the pointer is over it, when the chapter playing is not to be scrolled to,
  // and whether, opened from the keyboard, focus is to go into it.
  const overChapters = useRef(false);
  const focusChapters = useRef(false);
  // While it slides back, a press waits for it to have gone.
  const closingChapters = useRef(false);
  // The sheet's width as the panel was asked out, to scale it from as the panel comes;
  // and the sheet's scaling as the panel goes, let go of once the sheet is laid out at
  // the width it was growing to.
  const sheetFrom = useRef<number | null>(null);
  const sheetGrow = useRef<Animation | null>(null);
  // As the sheet's width changes, its lines go with the paper, at once, rather than in
  // their own short step after it (data-resizing, la-strada.css), for the next two
  // frames: their places are in page widths, which the width changes. Not while they are
  // on their way somewhere or carried, when that is theirs to do.
  const holdFrame = useRef(0);
  const holdLines = () => {
    const exhibit = section.current;
    if (!exhibit) return;
    const settled = exhibit.dataset.phase === "free" || exhibit.dataset.phase === "intact";
    if (!settled || exhibit.querySelector(".fx-slip:is([data-flying], [data-launch], .is-lifted)")) return;
    exhibit.setAttribute("data-resizing", "");
    // Taken up now, so that no line already setting off goes on.
    void getComputedStyle(exhibit.querySelector(".fx-slip") ?? exhibit).left;
    cancelAnimationFrame(holdFrame.current);
    holdFrame.current = requestAnimationFrame(() => {
      holdFrame.current = requestAnimationFrame(() => exhibit.removeAttribute("data-resizing"));
    });
  };
  // The sheet as the scan is: the chapters pane stands as tall as it
  // (--fx-strada-sheet-h, la-strada.css).
  const stage = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<Words>(NO_WORDS);
  // The link to copy by hand, the day it is shared in it, where the browser has no
  // clipboard to give it to; until then the dialog's link is remade as it is typed.
  const [byHand, setByHand] = useState<string | null>(null);
  const uid = useId();

  // The tip, shown each time the page is opened, over its action on the sheet, until
  // it is closed (Start, its ×, or Escape). Until then the sheet is held: no slip can
  // be moved, reached, pointed at or heard, its chapters on the bar are not marked
  // out, and the arrangement buttons wait. What the marker draws for it: a box round
  // it and a dotted line up from the action's chapter on the bar to the action.
  // Not when the page is opened on a variation someone has shared: the sheet is laid
  // out as they left it, at once, and is there to hear (`askedFor`, below).
  const [tip, setTip] = useState(() => askedFor() === null);
  const tipBox = useRef<HTMLDivElement>(null);
  // The time beside the bar, written as the performance goes (below).
  const clock = useRef<HTMLSpanElement>(null);
  const tipDrawing = useRef<SVGSVGElement>(null);
  const tipPath = useRef<SVGPathElement>(null);
  const tipDots = useRef<SVGPathElement>(null);
  const tipStart = useRef<SVGPathElement>(null);
  const tipWarp = useRef<SVGFEDisplacementMapElement>(null);
  // Where the tip's box is cut off: at the top of the seek bar's black, under which the
  // tip itself goes as the sheet scrolls.
  const tipClip = useRef<SVGRectElement>(null);
  const dismissTip = () => setTip(false);
  // While the tip is up, its action itself shows over and over how a line is moved,
  // lifting off the paper and going to the margin, then back in its place to go again;
  // closing the tip stops it (WCAG 2.2.2). The seek bar stays as the sheet is
  // meanwhile: its blue chapter, where the dotted line starts, does not move.
  const demo = tip;
  // Where the demonstration had the line as the tip was closed: it goes home from there
  // rather than jumping (the effect below).
  const demoWas = useRef<{id: string; translate: string; transform: string; paper: string; ink: string} | null>(null);
  const catchDemo = () => {
    const slip = board.current?.querySelector<HTMLElement>(".fx-slip.is-demo");
    if (!slip) return;
    const style = getComputedStyle(slip);
    demoWas.current = {
      id: slip.dataset.action!,
      translate: style.translate,
      transform: style.transform,
      paper: getComputedStyle(slip, "::before").opacity,
      ink: getComputedStyle(slip, "::after").opacity,
    };
  };
  // Closed from the keyboard, focus would be left on nothing: it goes on to the sheet's
  // first line, which is what the tip is about, once the sheet is let go (below).
  const focusAfterTip = useRef(false);
  const closeTip = (keyed: boolean) => {
    focusAfterTip.current = keyed;
    catchDemo();
    dismissTip();
  };

  // Clover's controls on the seek bar (play, seek, volume, the chapters, the keys)
  // speak the page's language rather than the browser's, as the projector's do.
  const [language] = useState(pageLanguage);
  useEffect(() => {
    initCloverI18n().chooseInterfaceLanguage(language);
  }, [language]);

  const section = useRef<HTMLElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const session = useRef(new Date().toISOString().replace(/\D/g, "").slice(0, 14));
  const board = useRef<HTMLDivElement>(null);
  // A press on a slip, or on its card in the tray (`tray`): where it started, where the
  // pointer is, and whether it has moved. `dx` is in page-width units, `dy` in pixels
  // from the slip's top.
  const drag = useRef<{id: string; dx: number; dy: number; x: number; y: number; from: number[]; moved: boolean; tray?: boolean} | null>(
    null,
  );
  // A card carried out of the tray is not pressed as well, as the click that follows
  // the drag would have it.
  const carried = useRef(false);
  // The tray's list, and what is to have focus once it is drawn: a card, sent off the
  // sheet from the keyboard, or a slip, put back on it.
  const tray = useRef<HTMLUListElement>(null);
  const focusNext = useRef<{card?: string; slip?: string} | null>(null);
  // Lines going between the sheet and the tray, as they go: where everything stood
  // (`before`), where the cards stood in the tray as it began, for those coming out of
  // it (`launch`), and where their cards stand now, for those going into it (`land`).
  const [before, setBefore] = useState<Places | null>(null);
  const [launch, setLaunch] = useState<Record<string, At> | null>(null);
  const [land, setLand] = useState<Record<string, At> | null>(null);
  // The panel opened for lines going into its tray opens at once, without sliding, so
  // their cards are where they are to land.
  const openAtOnce = useRef(false);
  const top = useRef(100);
  // An action being heard alone.
  const current = useRef<Playing | null>(null);
  const timers = useRef<number[]>([]);
  // The timers of the words shown for a moment, by name (`awhile`, below).
  const moments = useRef<Record<string, number>>({});
  // What the Timeline is to do once it holds the arrangement as it now stands: go to a
  // time, or to as far into an action as it had got, and play or not.
  const wanted = useRef<{play: boolean; time?: number; action?: string; offset?: number} | null>(null);
  // The performance the media element in hand plays, by its key.
  const held = useRef<string | null>(null);
  // The action the seek bar last pointed at, to let go of when the pointer leaves it.
  const barred = useRef<string | null>(null);

  useEffect(() => {
    const url = new URL(withBasePath(manifest), window.location.href).href;
    const visit = {live: true};
    fetchScore(url, visit)
      .then((json) => {
        if (!visit.live) return;
        const next = readScore(json, rebaser(json, url));
        // A variation in the address is laid out in the same render as the score, so
        // the first the visitor sees of the sheet is the sheet as it was shared: no
        // sheet as typed first, no fall, no tip. One that is not this score's opens the
        // sheet as typed, with its tip, and leaves the address.
        const asked = askedFor();
        const shared = decodeVariation(next, asked);
        const sharing = !!shared && !isOriginal(next, shared);
        setScore(next);
        setPlaces(sharing ? shared : origin(next));
        setTakes(draw(next));
        if (sharing) {
          setPhase("free");
          setMode("fallen");
        } else if (asked !== null) {
          setTip(true);
          writeAddress(addressFor(null, wordsAsked()));
        }
      })
      .catch(() => visit.live && setFailed(true));
    return () => {
      visit.live = false;
    };
  }, [manifest]);

  // The controls stick to the window's top while the sheet scrolls under them, so a
  // slip the keys bring into view must stop short of them, or it would have focus
  // where it cannot be seen (WCAG 2.4.11). They wrap onto more lines in a narrow
  // window, so the page is told how tall they are as that changes
  // (app/styles/la-strada.css).
  // They lie over the marker's drawing, which lies over the seek bar's black ground,
  // so in a short window, where they stand down at the bar before the page is
  // scrolled (a phone, as the page opens), they would cover the ground and leave the
  // bar's rail lying across them. While they reach down to the bar the exhibit says
  // so (`data-low`), and the ground is raised over them. The marker draws nothing
  // there meanwhile: a line only goes to an action below the controls and well clear
  // of the bar (`reachable`).
  useLayoutEffect(() => {
    const bar = controls.current;
    const exhibit = section.current;
    const ground = exhibit?.querySelector(".fx-strada__foot");
    if (!bar) return;
    const root = document.documentElement;
    const low = () => ground && exhibit?.toggleAttribute("data-low", bar.getBoundingClientRect().bottom > ground.getBoundingClientRect().top);
    const tell = () => {
      root.style.setProperty("--fx-strada-controls", `${Math.ceil(bar.getBoundingClientRect().height)}px`);
      low();
    };
    tell();
    const watch = new ResizeObserver(tell);
    watch.observe(bar);
    window.addEventListener("scroll", low, {passive: true});
    window.addEventListener("resize", low);
    return () => {
      watch.disconnect();
      window.removeEventListener("scroll", low);
      window.removeEventListener("resize", low);
      root.style.removeProperty("--fx-strada-controls");
    };
  }, [score]);

  // Clover draws the mark of the current time as its slider's thumb, which the chapter
  // marked out lies over. The exhibit draws it again over everything on the bar
  // (app/styles/la-strada.css), at the place the slider gives its thumb, which is
  // copied here as it changes. Only when it changes: the copy is itself a change of
  // style under the watch, and copying it again would never end. The time beside
  // the bar is written here too, from the slider, as YouTube writes it: how far in,
  // and how long the whole is. It is kept as wide as it will ever be in
  // this performance, so the rail never shifts as its figures come and go.
  // And the gaps between the chapters are put on whole pixels. Clover cuts its rail
  // into chapters with gaps where each one begins, at whatever fraction of a pixel
  // that falls on, and each gap then smudges into the pixels beside it in its own
  // way, so that no two look quite alike. Here each is the same number of pixels
  // wide and stands on whole ones, written as a mask of the exhibit's own in place
  // of Clover's (--fx-strada-gaps, app/styles/la-strada.css), and the chapter
  // marked out is drawn from the edge of one gap to the edge of the next.
  useEffect(() => {
    const seek = section.current?.querySelector<HTMLElement>(".fx-strada__seek");
    if (!seek) return;
    const set = (el: HTMLElement, name: string, value: string) => {
      if (el.style.getPropertyValue(name) === value) return;
      if (value) el.style.setProperty(name, value);
      else el.style.removeProperty(name);
    };
    // The fraction of the way along that Clover gives a place on the rail, last in its calc().
    const along = (calc: string) => Number(/\*\s*([-+0-9.eE]+)\s*\)\s*$/.exec(calc)?.[1]);
    const snap = (slider: HTMLInputElement | null) => {
      const spans = seek.querySelectorAll<HTMLElement>(".clover-canvas-transport-chapter-span");
      if (!slider) return set(seek, "--fx-strada-gaps", "");
      const style = getComputedStyle(slider);
      const thumb = parseFloat(style.getPropertyValue("--clover-transport-thumb")) || 12;
      const ratio = window.devicePixelRatio || 1;
      const gap = Math.max(1, Math.round((parseFloat(style.getPropertyValue("--clover-transport-gap")) || 2) * ratio)) / ratio;
      const wide = slider.getBoundingClientRect().width;
      const whole = (x: number) => Number((Math.round(x * ratio) / ratio).toFixed(3));
      const place = (f: number) => thumb / 2 + (wide - thumb) * f;
      // Where the gap at a chapter's start begins.
      const opens = (f: number) => whole(place(f) - gap / 2);
      const starts = [...slider.style.getPropertyValue("--clover-transport-gaps").matchAll(/\*\s*([-+0-9.eE]+)\s*-\s*var\(--clover-transport-gap\)/g)].map((m) => Number(m[1]));
      const cuts = starts.map((f) => `#000 0 ${opens(f)}px, transparent 0 ${whole(opens(f) + gap)}px`);
      set(seek, "--fx-strada-gaps", cuts.length ? `linear-gradient(to right, ${cuts.join(", ")}, #000 0)` : "");
      spans.forEach((span) => {
        const first = along(span.style.left);
        const last = first + along(span.style.width);
        if (!Number.isFinite(first) || !Number.isFinite(last)) return span.removeAttribute("data-snapped");
        const from = first > 1e-6 ? whole(opens(first) + gap) : whole(place(first));
        const to = last < 1 - 1e-6 ? opens(last) : whole(place(last));
        set(span, "--fx-strada-left", `${from}px`);
        set(span, "--fx-strada-width", `${Math.max(0, whole(to - from))}px`);
        if (!span.hasAttribute("data-snapped")) span.setAttribute("data-snapped", "");
      });
    };
    const follow = () => {
      const slider = seek.querySelector<HTMLInputElement>(".clover-canvas-transport-seek");
      // While the tip holds the sheet the rail is held too, as the slips are: not to be
      // pointed at or reached, so none of its chapters is named or marked out yet.
      const rail = seek.querySelector<HTMLElement>(".clover-canvas-transport-seek-area");
      if (rail && rail.inert !== tip) rail.inert = tip;
      set(seek, "--fx-strada-at", slider?.style.getPropertyValue("--clover-transport-at") ?? "");
      const total = slider ? Math.floor(Number(slider.max) || 0) : 0;
      const now = slider ? Math.min(total, Math.floor(Number(slider.value) || 0)) : 0;
      const told = total > 0 ? `${stamp(now)} / ${stamp(total)}` : "";
      const face = clock.current;
      const size = face ? getComputedStyle(face).fontSize : "";
      if (face && (face.dataset.total !== String(total) || face.dataset.size !== size)) {
        // As wide as it is at the end, which is as wide as it gets.
        face.dataset.total = String(total);
        face.dataset.size = size;
        face.style.minWidth = "";
        face.textContent = total > 0 ? `${stamp(total)} / ${stamp(total)}` : "";
        face.dataset.wide = String(face.getBoundingClientRect().width);
      }
      if (face && face.textContent !== told) face.textContent = told;
      // And a little wider, by less than a pixel, so the rail after it begins on a
      // whole pixel, and the gaps put on whole pixels of the rail are on the window's.
      // Worked out from where the time begins and the gap after it, which its own
      // width does not move: worked out from where the rail then stood, it could be
      // put back and forth between two widths, the rail and its gaps with it, for ever.
      if (face && slider && total > 0) {
        const ratio = window.devicePixelRatio || 1;
        const wide = Number(face.dataset.wide) || 0;
        const row = face.parentElement;
        const gap = row ? parseFloat(getComputedStyle(row).columnGap) || 0 : 0;
        const rail = face.getBoundingClientRect().left + wide + gap;
        const width = `${Number((wide + Math.ceil(rail * ratio - 0.001) / ratio - rail).toFixed(3))}px`;
        if (face.style.minWidth !== width) face.style.minWidth = width;
      }
      snap(slider);
    };
    follow();
    // Only Clover's changes are followed, not the ones this makes itself: those are
    // taken off the watch once each pass is done, so it can never set itself going.
    const watch = new MutationObserver(() => {
      follow();
      watch.takeRecords();
    });
    watch.observe(seek, {subtree: true, childList: true, attributes: true, attributeFilter: ["style"]});
    // The rail's length, and so where its gaps fall, changes with the window's, and
    // what a whole pixel is with the screen the window is on.
    const sized = new ResizeObserver(follow);
    sized.observe(seek);
    window.addEventListener("resize", follow);
    // The time is measured in the typeface it is set in, which can come after it is
    // first written: measured again once the page's fonts have come, so its width,
    // and the whole pixel the rail begins on, are the typeface's own.
    let alive = true;
    const refit = () => {
      if (!alive) return;
      if (clock.current) clock.current.dataset.total = "";
      follow();
    };
    document.fonts?.addEventListener?.("loadingdone", refit);
    void document.fonts?.ready.then(refit);
    return () => {
      alive = false;
      watch.disconnect();
      sized.disconnect();
      window.removeEventListener("resize", follow);
      document.fonts?.removeEventListener?.("loadingdone", refit);
    };
  }, [score, tip]);

  // The annotation page, the performance and its playthrough are made anew whenever
  // anything moves, with the variation the sheet now stands in (null as typed). The
  // playthrough is made twice over, the same but for its ids: `manifest`, under this
  // visit's own, is what the Timeline plays and the bar's chapters are read from;
  // `shared`, under the variation's, is what is downloaded and announced, the same for
  // everyone with the same variation, its homepage the link that rebuilds it.
  const compose = (score: Score, places: Places) => {
    const items = placed(score, places);
    const performance = perform(score, places, takes);
    const variation = encodeVariation(score, places);
    return {
      page: annotationPage(score, items, session.current),
      manifest: playthroughManifest(score, performance, {at: arrangementId(score, session.current), label: AS_MADE}),
      shared: playthroughManifest(score, performance, {
        at: playthroughAt(score, variation, words),
        label: variation ? AS_MADE : AS_TYPED,
        homepage: exhibitAt(score, variation, words),
        title: words.title,
        note: words.note,
        lang: language,
      }),
      variation,
      performance,
    };
  };
  const arranged = useMemo(
    () => (score && Object.keys(places).length ? compose(score, places) : null),
    [score, places, takes, words, language],
  );
  // While the original is shown to compare, the arrangement kept aside is still the
  // visitor's: it is what the address says, Share gives away and the events
  // announce, so nothing of it is lost while the two are compared. The
  // sheet, the bar and its lines have what is shown (`arranged`).
  const keptArranged = useMemo(
    () => (score && kept ? compose(score, kept.places) : null),
    [score, kept, takes, words, language],
  );
  const made = keptArranged ?? arranged;
  const page = made?.page ?? null;

  // While the sheet is ahead of the Timeline (a slip is being carried, or has just
  // been put down), the seek bar already shows the arrangement as it now stands: its
  // chapters, read back out of the recomposed manifest's Ranges as Clover reads them
  // (chaptersOf), so that where a slip would land in the performance shows on the bar
  // as it is carried. They are set on the performance the Timeline still holds, each
  // at its own share of the bar, should the two not last the same. Made anew only as
  // the order changes, not with every move.
  const aheadKey = arranged && live && arranged.performance.key !== live.performance.key ? arranged.performance.key : null;
  const ahead = useMemo(() => {
    if (!score || !arranged || !live?.manifest || !aheadKey) return undefined;
    const {duration} = arranged.performance;
    const share = duration ? live.performance.duration / duration : 1;
    return chaptersOf(arranged.manifest, performanceId(score, session.current), duration).map((chapter) => ({
      id: chapter.id,
      label: (Object.values(chapter.label ?? {}).flat() as string[]).join("\n"),
      start: chapter.start * share,
      end: (chapter.end ?? duration) * share,
    }));
    // `aheadKey` stands in for the arrangement, which is made anew with every move.
  }, [score, aheadKey, live]);

  // What the handlers below, and those the Timeline calls, read as it now is.
  const latest = useRef({score, arranged, live, media, underway, tip});
  latest.current = {score, arranged, live, media, underway, tip};

  // ...and announced once the slip being moved is let go: the page, and the
  // playthrough as it is shared. The page's address says the variation too, so the
  // address bar is always a link to the sheet as it stands: replaced, not added to the
  // history, and never while a slip is carried. The sheet as typed has none. It is
  // written a moment after the last change rather than with each: an arrow key held
  // down moves a slip some thirty times a second, far past what a browser allows.
  useEffect(() => {
    if (!made || lifted) return;
    section.current?.dispatchEvent(new CustomEvent("la-strada:arrangement", {detail: made.page, bubbles: true}));
    section.current?.dispatchEvent(new CustomEvent("la-strada:manifest", {detail: made.shared, bubbles: true}));
    const address = addressFor(made.variation, words);
    const timer = window.setTimeout(() => writeAddress(address), ADDRESS_MS);
    return () => window.clearTimeout(timer);
  }, [made, lifted, words]);

  // How tall the sheet stands: the sheet's width, which the chapters pane and the
  // window decide, times the scan's own proportion (--fx-strada-sheet-h, la-strada.css).
  // As that width changes, by the window, its lines are held to the paper (`holdLines`),
  // before the page is drawn; the panel holds them before it changes the width itself.
  useLayoutEffect(() => {
    const sheet = stage.current;
    const exhibit = section.current;
    if (!sheet || !exhibit || !score) return;
    let was = 0;
    // Its width to the fraction of a pixel, as the scan is drawn at, not rounded, and as
    // it is laid out, whatever scales it as the panel slides.
    const tell = () => {
      const width = laidWidth(sheet);
      exhibit.style.setProperty("--fx-strada-sheet-h", `${(width / 100) * score.pageH}px`);
      if (was && Math.abs(width - was) > 0.5) holdLines();
      was = width;
    };
    tell();
    const watch = new ResizeObserver(tell);
    watch.observe(sheet);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(holdFrame.current);
    };
  }, [score]);

  // Opened, the panel slides out; opened from the keyboard, focus goes into it, to the
  // chapter playing or else the first (with nothing on the sheet, the words saying
  // so), since the sheet's lines come between its button and it in the order of the
  // page.
  useLayoutEffect(() => {
    const from = sheetFrom.current;
    sheetFrom.current = null;
    if (!chaptersOpen) return;
    if (openAtOnce.current) openAtOnce.current = false;
    else {
      slide(chaptersPane.current, true);
      // From as wide as it was, the sheet narrows as the panel comes.
      if (from) {
        const run = scaleSheet(stage.current, {from});
        if (run) run.onfinish = () => run.cancel();
      }
    }
    if (!focusChapters.current) return;
    focusChapters.current = false;
    const list = chaptersList.current;
    const to =
      list?.querySelector<HTMLElement>('[aria-current="true"]') ??
      list?.querySelector<HTMLElement>(".clover-contents-entry") ??
      list?.querySelector<HTMLElement>(".fx-strada__chapters-empty");
    to?.focus({preventScroll: true});
  }, [chaptersOpen]);

  // While it plays, the chapter being heard is kept in view in the panel: scrolled to
  // within the panel alone, never the page, and not while the pointer or focus is in
  // the panel, where the visitor is finding their own way through it.
  useEffect(() => {
    const list = chaptersList.current;
    if (!chaptersOpen || !now || !list || overChapters.current || list.contains(document.activeElement)) return;
    const row = list.querySelector<HTMLElement>(`[data-action="${now}"]`);
    if (!row) return;
    const box = list.getBoundingClientRect();
    const at = row.getBoundingClientRect();
    const head = list.querySelector<HTMLElement>(".fx-strada__chapters-heading")?.getBoundingClientRect().height ?? 0;
    if (at.top >= box.top + head && at.bottom <= box.bottom) return;
    list.scrollBy({top: at.top - box.top - box.height / 3, behavior: motionless() ? "auto" : "smooth"});
  }, [now, chaptersOpen]);

  /** Stop an action being heard alone. */
  const quiet = useCallback(() => {
    current.current?.stop();
    current.current = null;
    setAlone(null);
  }, []);

  /**
   * Once the Timeline holds the arrangement as it now stands, and its media element is
   * in hand, do what was wanted of it: go to a time, or as far into an action as the
   * performance had got before it was recomposed, and play if that was asked.
   */
  const fulfil = useCallback(() => {
    const {arranged, live, media} = latest.current;
    const ask = wanted.current;
    if (!ask || !media || !live || !arranged) return;
    if (live.performance.key !== arranged.performance.key || held.current !== live.performance.key) return;
    wanted.current = null;
    const action = ask.action ? live.performance.actions.find((a) => a.piece.id === ask.action) : undefined;
    const time = action ? Math.min(action.start + (ask.offset ?? 0), Math.max(action.start, action.end - 0.1)) : ask.time;
    if (time !== undefined && Math.abs(media.currentTime - time) > 0.05) media.currentTime = time;
    // A browser may refuse to play what no press has just asked for: then it is paused.
    if (ask.play) void media.play()?.catch(() => setPlaying(false));
  }, []);

  // The Timeline is given the arrangement once it has settled: not while a slip is
  // carried, and only when the performance itself has changed, which a move along a
  // line does not do. Clover knows a manifest by its id and would play the first
  // arrangement for ever, so each performance is given to it under an id of its own.
  // A performance under way goes on from where it was, in the action it had reached.
  useEffect(() => {
    if (!score || !arranged || lifted) return;
    if (latest.current.live?.performance.key === arranged.performance.key) return void fulfil();
    const give = () => {
      const {live, media, underway} = latest.current;
      const ask = wanted.current;
      const empty = !arranged.performance.actions.length;
      if (empty) {
        // The sheet is clear: nothing is wanted of a Timeline that is not there, and
        // a performance under way is over.
        wanted.current = null;
        held.current = null;
        latest.current.underway = false;
        setMedia(null);
        setUnderway(false);
        setPlaying(false);
        setNow(null);
      } else if (live && media && underway && ask?.time === undefined) {
        const time = media.currentTime;
        const action = live.performance.actions.find((a) => time >= a.start && time < a.end);
        wanted.current = {play: ask?.play ?? !media.paused, time, action: action?.piece.id, offset: action ? time - action.start : 0};
      }
      setLive({
        manifest: empty
          ? null
          : {...localise(arranged.manifest, score.rebase), id: `${arranged.manifest.id}?performance=${arranged.performance.key}`},
        performance: arranged.performance,
      });
    };
    if (!latest.current.live) return void give();
    const timer = window.setTimeout(give, 300);
    return () => window.clearTimeout(timer);
  }, [score, arranged, lifted, fulfil]);

  /** The Timeline's media element as it comes and goes: a new one for each performance. */
  const hold = useCallback((element: HTMLVideoElement | null) => {
    held.current = element ? latest.current.live?.performance.key ?? null : null;
    setMedia(element);
  }, []);

  // Follow the Timeline: a performance is under way from its first play until it ends
  // (or is stopped, below), and the action it has reached is the one being heard.
  useEffect(() => {
    if (!media) return;
    const follow = () => {
      const time = media.currentTime;
      const action = latest.current.live?.performance.actions.find((a) => time >= a.start - 0.01 && time < a.end);
      setNow(latest.current.underway || !media.paused ? action?.piece.id ?? null : null);
    };
    const played = () => {
      quiet();
      // Where the last action ends the performance is over: played again it starts
      // from the top, where the element alone would play only its last recording over.
      const actions = latest.current.live?.performance.actions ?? [];
      const last = actions[actions.length - 1];
      if (last && media.currentTime >= last.end - 0.25) media.currentTime = 0;
      latest.current.underway = true;
      setUnderway(true);
      setPlaying(true);
      follow();
    };
    const paused = () => setPlaying(false);
    const ended = () => {
      latest.current.underway = false;
      setUnderway(false);
      setPlaying(false);
      setNow(null);
      // Another take of anything with several, next time.
      setTakes((before) => (latest.current.score ? draw(latest.current.score, before) : before));
    };
    media.addEventListener("play", played);
    media.addEventListener("pause", paused);
    media.addEventListener("timeupdate", follow);
    media.addEventListener("seeked", follow);
    media.addEventListener("ended", ended);
    fulfil();
    return () => {
      // Recomposed as it plays, the performance goes on in the element that follows.
      if (!wanted.current?.play) setPlaying(false);
      media.removeEventListener("play", played);
      media.removeEventListener("pause", paused);
      media.removeEventListener("timeupdate", follow);
      media.removeEventListener("seeked", follow);
      media.removeEventListener("ended", ended);
    };
  }, [media, quiet, fulfil]);

  /** The chapter under the pointer on the seek bar: its action is pointed at. */
  const mark = useCallback((range: string | null) => {
    // While the tip holds the sheet, a chapter pointed at on the bar points at nothing.
    if (latest.current.tip) return;
    const id = range?.split("/").pop();
    const action = id && latest.current.score?.actions.some((p) => p.id === id) ? id : null;
    const before = barred.current;
    barred.current = action;
    if (action) setPointing(action);
    else if (before)
      setPointing((was) => {
        if (was !== before) return was;
        const focused = document.activeElement as HTMLElement | null;
        return (focused && section.current?.contains(focused) && focused.dataset.action) || null;
      });
  }, []);

  useEffect(
    () => () => {
      current.current?.stop();
      timers.current.forEach(window.clearTimeout);
      Object.values(moments.current).forEach(window.clearTimeout);
    },
    []
  );

  // While a slip is held, follow the pointer wherever it goes, over the panel too, and
  // scroll when it nears the edge: the sheet is taller than the window. Where it is let
  // go decides where it goes (`drop`).
  useEffect(() => {
    if (!lifted || !score || !board.current) return;
    const piece = score.actions.find((p) => p.id === lifted)!;
    let frame = 0;
    const tick = () => {
      const d = drag.current;
      if (d?.moved) {
        const edge = 90;
        if (d.y < edge) window.scrollBy(0, -Math.min(28, 2 + (edge - d.y) / 3));
        else if (d.y > window.innerHeight - edge) window.scrollBy(0, Math.min(28, 2 + (d.y - (window.innerHeight - edge)) / 3));
        const rect = board.current!.getBoundingClientRect();
        const unit = rect.width / 100;
        const x = (d.x - rect.left) / unit - d.dx;
        const y = (d.y - rect.top - d.dy) / unit;
        setPlaces((prev) => ({...prev, [piece.id]: {...prev[piece.id], x, y}}));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [lifted, score]);

  // Where the cards in the tray stand, in page-width units on the board: where a line
  // going into it lands, and where one coming out of it sets off from. A card scrolled
  // out of sight in the panel is taken to be at the edge of what is in sight of it, so
  // the line still goes into the panel, or comes out of it, where it is seen. None
  // while the panel is closed.
  const cardsAt = useCallback(() => {
    const out: Record<string, At> = {};
    const sheet = board.current?.getBoundingClientRect();
    const list = chaptersList.current?.getBoundingClientRect();
    if (!sheet || !tray.current || !list) return out;
    const unit = sheet.width / 100;
    const top = Math.max(list.top, 0);
    const bottom = Math.min(list.bottom, window.innerHeight);
    for (const card of tray.current.querySelectorAll<HTMLElement>("[data-card]")) {
      const r = card.getBoundingClientRect();
      if (!r.width) continue;
      const y = Math.min(Math.max(r.top, top), Math.max(top, bottom - r.height));
      out[card.dataset.card!] = {x: (r.left - sheet.left) / unit, y: (y - sheet.top) / unit};
    }
    return out;
  }, []);

  // As lines go between the sheet and the tray: drawn first where they set off from (a
  // card's place, for those coming out of the tray, or where they stood, for those going
  // into it), then given where they go, the cards of those going in being drawn by now.
  useLayoutEffect(() => {
    if (!before || !score) return;
    // The slips as they set off, for their moves to start from.
    board.current?.getBoundingClientRect();
    const cards = cardsAt();
    const going: Record<string, At> = {};
    for (const p of score.actions) {
      if (!offSheet(score, p, before[p.id]) && offSheet(score, p, places[p.id]) && cards[p.id]) going[p.id] = cards[p.id];
    }
    setLaunch(null);
    setLand(going);
  }, [before]);

  // Once the sheet settles from moving, no line is on its way anywhere. Not as it goes
  // from as typed to free, which a line sent off from the sheet as typed does, on its
  // way into the tray.
  const phaseWas = useRef(phase);
  useEffect(() => {
    const was = phaseWas.current;
    phaseWas.current = phase;
    const settled = (p: Phase) => p === "free" || p === "intact";
    if (!settled(phase) || settled(was)) return;
    setBefore(null);
    setLand(null);
    setLaunch(null);
  }, [phase]);

  // Focus goes on to a card sent into the tray from the keyboard, or to a slip put back
  // on the sheet from its card, once it is drawn.
  useLayoutEffect(() => {
    const next = focusNext.current;
    if (!next) return;
    focusNext.current = null;
    const to = next.card
      ? tray.current?.querySelector<HTMLElement>(`[data-card="${next.card}"]`)
      : board.current?.querySelector<HTMLElement>(`[data-action="${next.slip}"]`);
    to?.focus({preventScroll: !next.card});
  }, [places]);

  useEffect(() => {
    const resize = () => setResized((n) => n + 1);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  // Draw the box round the slip that has focus, and the line for the action pointed
  // at, from where its chapter stands on the seek bar and its slip on the sheet now.
  // The bar is fixed to the window and the sheet scrolls, so it is drawn again as
  // the page scrolls; and as a slip is carried the line goes with it, from wherever
  // its chapter then stands on the bar, so where it would land is plain to see.
  useLayoutEffect(() => {
    // The action pointed at, which the line goes to, and the one with focus, which is
    // boxed. They are the same slip unless the pointer rests on one slip while another
    // has focus, and then the focused one keeps its box, as focus keeps its ring, in
    // black, so that the pink is only where the line goes.
    const find = (id: string | null) => (id && places[id] ? score?.actions.find((p) => p.id === id) : undefined);
    const pointed = find(pointing);
    const held = find(focused);
    if (!score || (!pointed && !held) || !sketch.current || !board.current) return void paint(null);
    const paper = board.current;
    const drawing = sketch.current;
    const drawAt = (where: (piece: Piece) => At) => {
      const box = drawing.getBoundingClientRect();
      const sheet = paper.getBoundingClientRect();
      const unit = sheet.width / 100;
      const line = score.grid.line * unit; // one typed line, in pixels
      const ink = Math.max(3, 0.3 * line);
      // The box round an action's type, standing well clear of it: a stroke's width
      // and more out from its first character and the last of its longest line, and
      // above the top of its cell and below its foot by half that, which is all the
      // room the lines above and below leave.
      // `under` is the middle of its last typed line, from its first character to its
      // last: the lines of an action all begin at its first column, and the last is as
      // long as its text's last line, or the slip's own width, for a line of one.
      const around = (piece: Piece) => {
        const at = where(piece);
        const top = sheet.top - box.top + at.y * unit;
        const pad = ink * 1.2;
        const columns = Math.round(piece.w / score.grid.char);
        const length = piece.text.includes("\n") ? Math.min(columns, piece.text.split("\n").pop()!.length) : columns;
        return {
          left: sheet.left - box.left + (at.x + score.grid.char * BEARING) * unit - pad,
          right: sheet.left - box.left + (at.x + piece.w - score.grid.char * BEARING) * unit + pad,
          under: sheet.left - box.left + (at.x + (score.grid.char * length) / 2) * unit,
          head: top - pad / 2,
          foot: top + piece.h * unit + pad / 2,
        };
      };
      // Focused, the slip is boxed, roughly, as a hand rings a line on a page, and the
      // box is its focus ring. Each slip's box has a hand of its own, so it is drawn
      // the same way wherever the slip stands.
      let ringed: string | null = null;
      if (held) {
        const {left, right, head, foot} = around(held);
        const hand = seeded(`${held.id} []`);
        ringed = marker(roughBox(left, head, right, foot, ink * 0.5, hand), ink * 0.7, hand, true);
      }
      // The action's chapter, as Clover marks it out on the seek bar while it is
      // pointed at there or here. The line starts in its middle and comes straight up
      // out of the bar, angles across, and runs straight up again for the last 50px
      // (both shorter where there is less room) to arrive under the action: under the
      // middle of its last line, at the foot of its box, drawn or not, turning into and
      // out of the angle round a short curve. With no chapter to start from (the action is off the
      // sheet, or the bar is not drawn yet), no line. Nor is there one while the action
      // is out of sight above, or stands close over the bar or under it (`reachable`).
      const chapter = pointed && section.current?.querySelector(".fx-strada__timeline .clover-canvas-transport-chapter-span");
      const from = chapter ? chapter.getBoundingClientRect() : null;
      let path: Point[] | null = null;
      const {under, foot} = pointed ? around(pointed) : {under: 0, foot: 0};
      if (pointed && from && from.width > 0 && reachable(section.current, box.top + foot, line)) {
        const start: Point = [from.left - box.left + from.width / 2, from.top - box.top + from.height / 2];
        path = route(start, [under, foot]);
      }
      paint({
        line: path && pointed && from ? marker(path, ink, seeded(pointed.id), true) + below(path[0], ink, runOn(section.current, from.top + from.height / 2)) : null,
        ringed,
        aside: !!held && !!pointed && held.id !== pointed.id,
        rough: ink * 0.35,
      });
    };
    // A slip nudged by the keys slides to its new place (left and top, 140ms): the
    // marker goes with it, drawn each frame from where the slip stands on the way.
    const placed = (piece: Piece): At => places[piece.id];
    const standing = (piece: Piece): At => {
      const slip = paper.querySelector<HTMLElement>(`[data-action="${piece.id}"]`);
      if (!slip) return placed(piece);
      const unit = paper.getBoundingClientRect().width / 100;
      const style = getComputedStyle(slip);
      return {x: parseFloat(style.left) / unit, y: parseFloat(style.top) / unit};
    };
    const began = performance.now();
    let frame = 0;
    const tick = () => {
      const moving = [pointed, held].some((piece) => {
        if (!piece) return false;
        const [now, at] = [standing(piece), placed(piece)];
        return Math.abs(now.x - at.x) > 0.001 || Math.abs(now.y - at.y) > 0.001;
      });
      if (moving && performance.now() - began < 400) {
        drawAt(standing);
        frame = requestAnimationFrame(tick);
      } else drawAt(placed);
    };
    tick();
    const again = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(tick);
    };
    window.addEventListener("scroll", again, {passive: true});
    // And again whenever Clover marks the chapter out, or moves it: it draws the bar
    // in its own time, a little after a manifest is loaded into it.
    const bar = section.current?.querySelector(".fx-strada__timeline");
    const marked = bar ? new MutationObserver(again) : null;
    if (bar) marked?.observe(bar, {subtree: true, childList: true, attributes: true, attributeFilter: ["style"]});
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", again);
      marked?.disconnect();
    };
  }, [pointing, focused, places, score, resized, live, ahead]);

  // Escape closes the tip from anywhere in the exhibit, as from the tip itself.
  useEffect(() => {
    const exhibit = section.current;
    if (!tip || !exhibit) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      focusAfterTip.current = true;
      catchDemo();
      setTip(false);
    };
    exhibit.addEventListener("keydown", escape);
    return () => exhibit.removeEventListener("keydown", escape);
  }, [tip, score]);

  // Once the tip goes, closed from the keyboard, focus goes on to the sheet's first
  // line, now that it can have it.
  useEffect(() => {
    if (tip) return;
    if (focusAfterTip.current) {
      focusAfterTip.current = false;
      board.current?.querySelector<HTMLElement>(".fx-slip")?.focus();
    }
  }, [tip]);

  // Closed while the demonstration had its line away, the line goes home from where it
  // was, in a third of a second, and takes its paper again as it arrives.
  useLayoutEffect(() => {
    const was = demoWas.current;
    if (tip || !was) return;
    demoWas.current = null;
    const slip = board.current?.querySelector<HTMLElement>(`[data-action="${was.id}"]`);
    if (!slip || motionless() || typeof slip.animate !== "function") return;
    if (was.translate === "none" && was.transform === "none") return;
    const timing = {duration: 320, easing: "cubic-bezier(0.2, 0, 0.2, 1)"};
    slip.animate([{translate: was.translate, transform: was.transform}, {translate: "0px 0px", transform: "none"}], timing);
    try {
      slip.animate([{opacity: was.paper}, {opacity: was.paper, offset: 0.7}, {opacity: 1}], {...timing, pseudoElement: "::before"});
      slip.animate([{opacity: was.ink}, {opacity: was.ink, offset: 0.7}, {opacity: 0}], {...timing, pseudoElement: "::after"});
    } catch {
      // A browser that cannot animate the slip's layers puts its paper back at once.
    }
  }, [tip]);

  // Draw the tip's box, and its dotted line up from its action's chapter on the bar
  // to the action, as the pink line goes, in a drawing that lies over the exhibit and
  // scrolls with it, as the tip and its action do. Fixed to the window, the box would
  // be left behind for a moment wherever the tip had been each time the page was
  // scrolled, which the browser shows before anything can be drawn again; the dotted
  // line is carried on down under the bar's black, as the pink line is (`below`), so
  // it still comes out of its chapter meanwhile.
  useLayoutEffect(() => {
    const tipped = score && (score.actions.find((p) => p.id === tipFor) ?? score.actions[0]);
    if (!tip || !score || !tipped || !tipBox.current || !board.current) return;
    const pop = tipBox.current;
    const sheet = board.current;
    const slip = sheet.querySelector<HTMLElement>(`[data-action="${tipped.id}"]`);
    const draw = () => {
      const drawing = tipDrawing.current;
      if (!drawing) return;
      // Everything is measured in the window and drawn in the drawing's own pixels.
      const o = drawing.getBoundingClientRect();
      const local = (b: DOMRect) => ({left: b.left - o.left, right: b.right - o.left, top: b.top - o.top, bottom: b.bottom - o.top, width: b.width, height: b.height});
      // The rail itself, which mute follows.
      const seen = (
        section.current?.querySelector(".fx-strada__seek .clover-canvas-transport-seek") ?? section.current?.querySelector(".fx-strada__seek")
      )?.getBoundingClientRect();
      const seek = seen && local(seen);
      const typed = slip?.getBoundingClientRect();
      const s = typed && local(typed);
      const paper = sheet.getBoundingClientRect();
      const line = (score.grid.line * paper.width) / 100;
      const ink = Math.max(3, 0.3 * line);
      // The box stands a little out from the tip.
      const out = ink * 0.8;
      // Where the action stands, which the demonstration does not change.
      const home = places[tipped.id];
      const unit = paper.width / 100;
      // Over its action if the sheet has room for it there, as it has in any window
      // but a narrow one, its box's foot on the foot of the line typed last above the
      // action (`footAbove`); otherwise just under it, where the dotted line comes to
      // it instead, so that it never stands off the sheet over the credit.
      const foot = home ? footAbove(score, places, tipped) : null;
      const lift = home && foot !== null ? (home.y - foot) * unit + out : 16;
      if (home) pop.toggleAttribute("data-under", home.y * unit < pop.offsetHeight + lift + 2 * out);
      const under = pop.hasAttribute("data-under");
      const r = local(pop.getBoundingClientRect());
      const hand = seeded("La strada, the tip");
      const d = marker(roughBox(r.left - out, r.top - out, r.right + out, r.bottom + out, ink * 0.5, hand), ink * 0.7, hand, true);
      let dots = "";
      // The Start button's edge, drawn by the same hand in a heavier stroke, in ink.
      const pressed = pop.querySelector(".fx-strada__tip-start")?.getBoundingClientRect();
      const go = pressed && local(pressed);
      const press = seeded("La strada, start");
      tipStart.current?.setAttribute(
        "d",
        go && go.width > 0 ? marker(roughBox(go.left, go.top, go.right, go.bottom, ink * 0.45, press), ink * 1.05, press, true) : "",
      );
      // The line, from the middle of the action's chapter, as the bar marks it out in
      // blue, to arrive under the middle of its last line as the pink line does, a
      // little under its foot. None while the action is off the sheet (it has no
      // chapter), out of sight above, or close over the bar or under it, where the pink
      // line has none either (`reachable`). While the demonstration has the action away,
      // the line follows it all the way from the chapter, which stays where it is, and
      // goes while the action is out of sight.
      const exhibit = section.current;
      const lit = exhibit?.hasAttribute("data-tip-marked")
        ? exhibit.querySelector(".fx-strada__player .clover-canvas-transport-chapter-span")?.getBoundingClientRect()
        : null;
      const marked = lit && local(lit);
      const heard = live?.performance.actions.find((a) => a.piece.id === tipped.id);
      const along = heard && live.performance.duration ? (heard.start + heard.end) / 2 / live.performance.duration : null;
      const start: Point | null =
        marked && marked.width > 0
          ? [marked.left + marked.width / 2, marked.top + marked.height / 2]
          : seek && along !== null
            ? [seek.left + seek.width * along, seek.top + seek.height / 2]
            : null;
      // Whether the demonstration has the action away from its place: the slip as drawn
      // (which its moves are part of) somewhere else than where it stands.
      const away = !!typed && !!home && Math.hypot(typed.left - (paper.left + home.x * unit), typed.top - (paper.top + home.y * unit)) > 1;
      if (start && s) {
        const columns = Math.round(tipped.w / score.grid.char);
        const length = tipped.text.includes("\n") ? Math.min(columns, tipped.text.split("\n").pop()!.length) : columns;
        const end: Point =
          under && !away
            ? [Math.min(Math.max(start[0], r.left + 3 * ink), r.right - 3 * ink), r.bottom + out]
            : [s.left + (s.width * length) / columns / 2, s.bottom + ink * 0.6];
        if (reachable(exhibit ?? null, end[1] + o.top, line)) {
          // Carried on down out of sight for a whole number of dots and gaps, about
          // 400px, so a dot still begins in the chapter, as it would without it; with
          // the bar resting under the sheet, no further than the bar's own foot.
          const step = ink * 1.1 + ink * 1.3;
          const run = runOn(exhibit ?? null, start[1] + o.top);
          const tail = straight([start[0], start[1] + (run >= 400 ? Math.ceil(400 / step) : Math.floor(run / step)) * step], start);
          dots = dotted([...tail.slice(0, -1), ...route(start, end)], ink * 1.1, ink * 1.3)
            .map((dot) => marker(dot, ink * 0.8, hand))
            .join("");
        }
      }
      // Drawn straight into the page rather than through React: while the
      // demonstration runs this is every frame. The box is roughened by the filter;
      // the dots are not, being marker strokes rough enough of their own, and the
      // filter would have to be worked out afresh, every frame, over everything the
      // line spans, which in a wide window is most of the sheet.
      tipPath.current?.setAttribute("d", d);
      // The box, and Start's edge, go under the seek bar's black with the tip, rather
      // than over it; the dotted line comes up out of the bar, as the pink line does.
      const ground = exhibit?.querySelector(".fx-strada__foot")?.getBoundingClientRect();
      tipClip.current?.setAttribute("height", String(Math.max(0, (ground ? ground.top - o.top : 1e5) + 1e5)));
      tipDots.current?.setAttribute("d", dots);
      tipWarp.current?.setAttribute("scale", (ink * 0.35).toFixed(2));
    };
    let frame = 0;
    // Drawn again on what changes it (below), except while the demonstration runs,
    // when it is drawn every frame anyway, and stopping that would leave the line behind.
    let looping = demo;
    const again = () => {
      if (looping) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    };
    // While the demonstration runs, every frame, so the line keeps up with the action.
    // A watchdog stands over it, timing the drawing itself, which is all of the work
    // that is the demonstration's own: should one frame's take more than 200ms, or
    // twenty running take more than a frame's worth (16ms) on average once the first
    // ten are done (a slow machine, a vast window), the demonstration stops, as it
    // does under reduced motion (data-calm, app/styles/la-strada.css), and the tip is
    // drawn only as things change, so the page is never held up by it. The page's
    // own work as it loads (images, the bar) is not counted against it.
    let draws = 0;
    const recent: number[] = [];
    const run = () => {
      const began = performance.now();
      draw();
      const spent = performance.now() - began;
      if (++draws > 10) {
        recent.push(spent);
        if (recent.length > 20) recent.shift();
        const mean = recent.reduce((sum, ms) => sum + ms, 0) / recent.length;
        if (spent > 200 || (recent.length === 20 && mean > 16)) {
          looping = false;
          section.current?.setAttribute("data-calm", "");
          return void (frame = requestAnimationFrame(draw));
        }
      }
      frame = requestAnimationFrame(run);
    };
    if (looping) run();
    else draw();
    // The tip and its action scroll with the sheet and the bar is fixed to the window,
    // so it is drawn again as the page scrolls, as the window or the tip changes size,
    // and as Clover draws its chapters, a little after a manifest is loaded.
    window.addEventListener("scroll", again, {passive: true});
    window.addEventListener("resize", again);
    const sized = new ResizeObserver(again);
    sized.observe(pop);
    const bar = section.current?.querySelector(".fx-strada__timeline");
    const marked = bar ? new MutationObserver(again) : null;
    if (bar) marked?.observe(bar, {subtree: true, childList: true});
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", again);
      window.removeEventListener("resize", again);
      sized.disconnect();
      marked?.disconnect();
    };
  }, [tip, tipFor, score, places, live, resized, demo]);

  if (failed) return <p className="fx-strada__caption">{text.failed}</p>;
  if (!score) return null;

  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  // A word shown for a moment, as the controls' "Link copied" is: shown again before
  // it has gone, it stays its full time from then, rather than going when the first
  // would have (`moments`, above).
  const awhile = (name: string, ms: number, show: () => void, hide: () => void) => {
    window.clearTimeout(moments.current[name]);
    show();
    moments.current[name] = window.setTimeout(hide, ms);
  };

  const move = (piece: Piece, x: number, y: number) =>
    setPlaces((prev) => ({
      ...prev,
      [piece.id]: {
        ...prev[piece.id],
        x: Math.min(Math.max(x, 0), 100 - piece.w),
        y: Math.min(Math.max(y, 0), score.pageH - piece.h),
      },
    }));

  /** Whether a slip may stand here: wholly on the sheet, and its type over no one else's. */
  const fits = (piece: Piece, x: number, y: number) => {
    const slack = 0.01;
    if (x < -slack || x > 100 - piece.w + slack) return false;
    if (y < -slack || y > score.pageH - piece.h + slack) return false;
    const box = {x, y, w: piece.w, h: piece.h};
    return (
      score.frame.every((f) => !overlaps(score.grid, box, f)) &&
      score.actions.every((p) => p.id === piece.id || !places[p.id] || !overlaps(score.grid, box, {...places[p.id], w: p.w, h: p.h}))
    );
  };

  /** Put down here, a slip settles on the grid; over other type, on the nearest clear place. */
  const settle = (piece: Piece, x: number, y: number) => {
    const {grid} = score;
    const at = nearest(grid, x, y);
    const stride = grid.tab || 1;
    for (let ring = 0; ring <= 60; ring++) {
      const around: {x: number; y: number; d: number}[] = [];
      for (let c = -ring; c <= ring; c++) {
        for (let l = -ring; l <= ring; l++) {
          if (Math.max(Math.abs(c), Math.abs(l)) !== ring) continue;
          const spot = cell(grid, at.column + c * stride, at.line + l);
          around.push({...spot, d: Math.hypot(spot.x - x, spot.y - y)});
        }
      }
      const clear = around.sort((a, b) => a.d - b.d).find((spot) => fits(piece, spot.x, spot.y));
      if (clear) return clear;
    }
    return snap(grid, x, y);
  };

  /** Moved by the keys, a slip goes a step that way, or on past whatever is there to the next clear place. */
  const step = (piece: Piece, columns: number, lines: number) => {
    const from = places[piece.id];
    for (let n = 1; n < 400; n++) {
      const at = nudge(score.grid, from.x, from.y, columns * n, lines * n);
      if (at.x < -0.01 || at.x > 100 - piece.w + 0.01) return null;
      if (at.y < -0.01 || at.y > score.pageH - piece.h + 0.01) return null;
      if (fits(piece, at.x, at.y)) return at;
    }
    return null;
  };

  const raise = (piece: Piece) =>
    setPlaces((prev) => ({...prev, [piece.id]: {...prev[piece.id], z: ++top.current}}));

  // The arrangement being performed, if one is: the sheet's own, while the Timeline
  // has a performance under way.
  const performing = underway ? mode : null;

  /** Stop whatever sounds, and put the performance back at its start. */
  const stop = () => {
    quiet();
    wanted.current = null;
    if (media) {
      media.pause();
      if (media.currentTime > 0) media.currentTime = 0;
    }
    // Another take of anything with several, for the performance after the one stopped.
    if (latest.current.underway) setTakes((before) => draw(score, before));
    latest.current.underway = false;
    setUnderway(false);
    setNow(null);
  };

  /**
   * Play the sheet's arrangement from its start, as soon as the Timeline holds it.
   * With the sheet clear there is nothing to play, and nothing is kept waiting for
   * the first slip put back: that is for play to start.
   */
  const start = () => {
    quiet();
    wanted.current = latest.current.arranged?.performance.actions.length ? {play: true, time: 0} : null;
    fulfil();
  };

  /**
   * Play and pause, at the head of the seek bar: play the sheet as it is, in whichever
   * arrangement it is in, from where the bar stands; pause it there; and go on from there.
   */
  const playPause = () => {
    if (media && !media.paused) return media.pause();
    // Pressed while the tip is up, play lets the sheet go as Start does, and plays.
    // Focus stays on play, where the visitor is.
    if (tip) closeTip(false);
    quiet();
    wanted.current = {...wanted.current, play: true};
    fulfil();
  };

  /**
   * Original and Variation, one or the other, as tabs are: the score as it was typed,
   * or the sheet as it has been arranged. Shown the original, an arrangement is kept
   * aside, as it was left, and Variation brings it back, so the two can be compared
   * as often as liked; meanwhile the original's lines can be heard but not moved, so
   * nothing is lost to a stray drag. Neither plays: play, on the bar, plays whichever
   * is shown. Clear takes every action off the sheet, and Shuffle lays them on it
   * in a random order and plays them, saying Stop while it does; each makes the
   * variation, in place of any kept. Clear has nothing to do with nothing on the
   * sheet. Reset puts every action back where it was typed, and keeps no variation.
   * Before anything is moved there is no variation to show; a slip moved on the sheet
   * as typed makes one, the visitor's own.
   */
  const COMPARE_MS = 380;
  const COMPARE_STAGGER = 100;

  /**
   * Everything to where `next` has it. Those coming out of the tray set off from their
   * cards, and those going into it land on theirs (the effects above), the panel
   * opening at once for them if it is closed; then the sheet takes the phase `to`, if
   * given, in which they move. Moved in a settled sheet, as one line is by hand, its
   * slip goes in the sheet's own short step, and the journey is over a moment later.
   */
  const relay = (next: Places, to?: Phase) => {
    const goingIn = score.actions.some((p) => !offSheet(score, p, places[p.id]) && offSheet(score, p, next[p.id]));
    if (goingIn && !chaptersOpen) {
      openAtOnce.current = true;
      setChaptersOpen(true);
    }
    setLaunch(cardsAt());
    setBefore(places);
    setLand(null);
    setPlaces(next);
    if (to) setPhase(to);
    else
      awhile(
        "journey",
        450,
        () => {},
        () => {
          setBefore(null);
          setLand(null);
        },
      );
  };

  const showOriginal = () => {
    if (!ready || tip || mode === "original") return;
    stop();
    setKept({places, mode});
    setMode("original");
    const home = origin(score, COMPARE_STAGGER, COMPARE_MS);
    relay(home, "rising");
    later(() => setPhase("intact"), settles(home));
  };

  const showVariation = () => {
    if (!ready || tip || !kept) return;
    stop();
    const back: Places = {};
    for (const [id, at] of Object.entries(kept.places)) back[id] = {...at, delay: between(0, COMPARE_STAGGER), dur: COMPARE_MS};
    setMode(kept.mode);
    setKept(null);
    relay(back, "shuffling");
    later(() => setPhase("free"), settles(back));
  };

  /** Every action back where it was typed, rising from wherever it is; then, if given, what follows. */
  const putBack = (then?: () => void) => {
    stop();
    setKept(null);
    setMode("original");
    const home = origin(score, 350, 800);
    relay(home, "rising");
    later(() => {
      setPhase("intact");
      then?.();
    }, settles(home));
  };

  // Shown the original beside a variation, Reset lets the variation go; anywhere
  // else it puts the sheet back as typed.
  const reset = () => {
    if (!ready || tip || !varied) return;
    if (mode === "original") setKept(null);
    else putBack();
  };

  const clearSheet = () => {
    if (!ready || tip || !standing) return;
    stop();
    setKept(null);
    setMode("fallen");
    const fallen = scatter(score, ++top.current);
    top.current += score.actions.length;
    relay(fallen, "falling");
    later(() => setPhase("free"), settles(fallen));
  };

  const shuffleSheet = () => {
    if (!ready || tip) return;
    if (performing === "shuffled") return stop();
    stop();
    setKept(null);
    setMode("shuffled");
    const next = arrange(score, top.current + 1);
    top.current += score.actions.length;
    relay(next, "shuffling");
    later(() => {
      setPhase("free");
      start();
    }, settles(next));
  };

  /** One action, heard alone, as its slip's own key plays it: the performance waits. */
  const hear = (piece: Piece) => {
    quiet();
    media?.pause();
    const voice = play(piece);
    current.current = voice;
    setAlone(piece.id);
    voice.done.then(() => {
      if (current.current === voice) {
        current.current = null;
        setAlone(null);
      }
    });
  };

  /**
   * The chapters panel, from its button: out, or back. Closed from inside it (Escape),
   * focus goes back to the button, never left on what has gone.
   */
  const toggleChapters = (keyed: boolean) => {
    if (tip || closingChapters.current) return;
    if (chaptersOpen) return closeChapters(false);
    focusChapters.current = keyed;
    if (stage.current) sheetFrom.current = laidWidth(stage.current);
    holdLines();
    setChaptersOpen(true);
  };

  const closeChapters = (refocus: boolean) => {
    if (closingChapters.current) return;
    closingChapters.current = true;
    const pane = chaptersPane.current;
    // Beside the sheet (not over it, in a narrow window), the panel leaves the sheet
    // the whole of their row: the sheet grows to that as the panel goes.
    const row = section.current?.querySelector<HTMLElement>(".fx-strada__split");
    if (pane && row && getComputedStyle(pane).position !== "absolute") {
      sheetGrow.current = scaleSheet(stage.current, {to: laidWidth(row)});
    }
    slide(pane, false, () => {
      // Gone, at once, in the same frame as the sheet is let go of at the width it grew
      // to, so that neither the panel nor the narrower sheet shows again meanwhile.
      holdLines();
      if (pane) pane.hidden = true;
      sheetGrow.current?.cancel();
      sheetGrow.current = null;
      closingChapters.current = false;
      setChaptersOpen(false);
      overChapters.current = false;
      if (refocus) chaptersButton.current?.focus({preventScroll: true});
    });
  };

  /** A chapter chosen in the panel: the performance played from its start. */
  const playFrom = (piece: Piece) => {
    if (tip) return;
    quiet();
    wanted.current = {play: true, action: piece.id, offset: 0};
    fulfil();
  };

  /**
   * Share opens a dialog first, for a title and a note to leave with the variation,
   * both optional and both empty each time it opens, whatever the page's address or
   * an earlier share left, over the link they make with it, shown as it will be
   * copied. Copy puts them in the page's address with the variation, copies that
   * link, closes the dialog, and the controls say so.
   */
  const openShare = () => {
    if (!ready || tip) return;
    setDraft(NO_WORDS);
    setByHand(null);
    shareDialog.current?.showModal();
  };

  /**
   * Variation's menu, as a menu button is (WAI-ARIA APG): Enter, Space or ArrowDown on
   * its button opens it on its first item, ArrowUp on its last; in it, the arrows go
   * round its items, Home and End to the ends, Escape closes it back to its button,
   * and Tab closes it and goes on from its button. An item waiting (aria-disabled)
   * can be reached but does nothing.
   */
  const openMenu = (from: "first" | "last") => {
    menuFrom.current = from;
    setMenuOpen(true);
  };
  const closeMenu = () => {
    menuButton.current?.focus();
    setMenuOpen(false);
  };
  const menuButtonKeys = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    openMenu(e.key === "ArrowUp" ? "last" : "first");
  };
  const menuKeys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = menuItems();
    const at = items.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => items[(i + items.length) % items.length]?.focus();
    if (e.key === "ArrowDown") go(at + 1);
    else if (e.key === "ArrowUp") go(at - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(items.length - 1);
    else if (e.key === "Escape") {
      e.stopPropagation();
      closeMenu();
    } else if (e.key === "Tab") {
      // Focus on the button first, so the browser's Tab goes on from there.
      closeMenu();
      return;
    } else return;
    e.preventDefault();
  };
  // An item chosen closes the menu, focus back on its button, then does what it says.
  const choose = (waiting: boolean, act: () => void) => {
    if (waiting) return;
    closeMenu();
    act();
  };

  const draftWords = (): Words => ({title: cleanTitle(draft.title), note: cleanNote(draft.note)});

  /**
   * The words left with a variation, dismissed: off the page, and off its address and
   * its playthrough too, so a reload does not bring them back and a share of the sheet
   * starts with none. Dismissed from the keyboard, focus would be left on nothing: it
   * goes on to what comes next, the header's first link or control.
   */
  const dismissWords = (keyed: boolean) => {
    setWords(NO_WORDS);
    if (!keyed) return;
    controls.current?.querySelector<HTMLElement>("a[href], button:not(:disabled)")?.focus();
  };

  const copyShare = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // With the day it is shared, which whoever opens the link sees over the words; the
    // dialog's link, shown as it is made, leaves it out.
    const left = {...draftWords(), date: today()};
    setWords(left);
    setReceived(false);
    const url = addressFor(made?.variation ?? null, left);
    writeAddress(url);
    try {
      // Straight from the press, with no wait before it, as a browser asks.
      await navigator.clipboard.writeText(url);
    } catch (_) {
      // No clipboard here: the dialog stays, its link selected, to copy by hand.
      // The link as it was made, the day in it, there at once to be selected; and kept
      // as the field's own until the words are typed again.
      setByHand(url);
      if (shareField.current) shareField.current.value = url;
      shareField.current?.focus();
      shareField.current?.select();
      return;
    }
    shareDialog.current?.close();
    awhile("notice", 2000, () => setNotice(text.linkCopied), () => setNotice(null));
  };

  const grab = (e: React.PointerEvent<HTMLButtonElement>, piece: Piece) => {
    // Shown beside a variation, the original is there to compare, not to be moved.
    if (!touchable || kept || e.button !== 0) return;
    e.preventDefault();
    // Held back from the browser so it starts no drag of its own, the press focuses
    // the slip itself: the arrow keys move it from here.
    e.currentTarget.focus({preventScroll: true});
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = board.current!.getBoundingClientRect();
    const unit = rect.width / 100;
    const at = places[piece.id];
    drag.current = {
      id: piece.id,
      dx: (e.clientX - rect.left) / unit - at.x,
      dy: e.clientY - rect.top - at.y * unit,
      x: e.clientX,
      y: e.clientY,
      from: [e.clientX, e.clientY],
      moved: false,
    };
    // On the sheet as typed, a line is lifted only once it is carried.
    if (phase === "intact") return;
    raise(piece);
    setLifted(piece.id);
  };

  /**
   * A press on a card in the tray: carried, its line comes out of the tray under the
   * pointer, held where its card was taken hold of, as far as the slip's own size goes.
   * Only once it moves; a press that goes nowhere is the card's click, which puts the
   * line back on the sheet (`placeBack`).
   */
  const pick = (e: React.PointerEvent<HTMLButtonElement>, piece: Piece) => {
    carried.current = false;
    if (!touchable || kept || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const unit = board.current!.getBoundingClientRect().width / 100;
    const card = e.currentTarget.getBoundingClientRect();
    drag.current = {
      id: piece.id,
      dx: Math.min(Math.max((e.clientX - card.left) / unit, 0), piece.w),
      dy: Math.min(Math.max(e.clientY - card.top, 0), piece.h * unit),
      x: e.clientX,
      y: e.clientY,
      from: [e.clientX, e.clientY],
      moved: false,
      tray: true,
    };
  };

  const drift = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    d.x = e.clientX;
    d.y = e.clientY;
    if (d.moved || Math.hypot(e.clientX - d.from[0], e.clientY - d.from[1]) <= 4) return;
    d.moved = true;
    // Carried off the sheet as typed, or out of the tray, a line comes away: lift it.
    // Out of the tray, its card keeps its place there until the line is let go (the
    // card holds the pointer, and moved in the list, or gone, would let it go): it is
    // not raised meanwhile, as it would go first in the tray, but drawn over the rest
    // while carried (la-strada.css).
    if (d.tray) setLifted(d.id);
    else if (phase === "intact") {
      setPhase("free");
      raise(score.actions.find((p) => p.id === d.id)!);
      setLifted(d.id);
    }
  };

  /** A move by hand makes the arrangement the visitor's own, which is Clear's: the variation. */
  const moved = () => setMode("fallen");

  /** Whether the pointer is over the sheet, and not over the panel where it lies over the sheet's end. */
  const overSheet = (x: number, y: number) => {
    const sheet = board.current?.getBoundingClientRect();
    if (!sheet || x < sheet.left || x > sheet.right || y < sheet.top || y > sheet.bottom) return false;
    const panel = chaptersOpen ? chaptersPane.current?.getBoundingClientRect() : null;
    return !(panel && panel.width && x >= panel.left && x <= panel.right && y >= panel.top && y <= panel.bottom);
  };

  /**
   * Let go of: over the sheet, a line settles onto the grid there; anywhere else, over
   * the panel or off the sheet's edges, it goes into the tray. A press that goes nowhere
   * only focuses the slip (Enter or Space plays it).
   */
  const drop = (piece: Piece) => {
    const d = drag.current;
    drag.current = null;
    setLifted(null);
    if (!d?.moved) return;
    if (d.tray) carried.current = true;
    if (!overSheet(d.x, d.y)) {
      sendOff(piece);
      return;
    }
    const at = places[piece.id];
    const to = settle(piece, Math.min(Math.max(at.x, 0), 100 - piece.w), Math.min(Math.max(at.y, 0), score.pageH - piece.h));
    move(piece, to.x, to.y);
    if (d.tray) raise(piece);
    moved();
  };

  /** A line off the sheet, into the tray, the first there; from the keyboard, focus goes with it to its card. */
  const sendOff = (piece: Piece, keyed = false) => {
    const off = {...places[piece.id], ...cell(score.grid, 0, 0), y: score.pageH + 4, z: ++top.current, delay: 0, dur: 0};
    relay({...places, [piece.id]: off});
    moved();
    if (keyed) focusNext.current = {card: piece.id};
  };

  /**
   * A card pressed (or Enter or Space on it): its line back on the sheet where it was
   * typed, or on the nearest clear place to that, setting off from its card. From the
   * keyboard, focus goes with it to its slip, which the arrow keys then move.
   */
  const placeBack = (piece: Piece, keyed: boolean) => {
    if (!keyed && carried.current) {
      carried.current = false;
      return;
    }
    if (!touchable || kept) return;
    // Exactly where it was typed, off the grid as the typing is, if that is clear, so a
    // sheet put back line by line is the sheet as typed again.
    const to = fits(piece, piece.x, piece.y) ? {x: piece.x, y: piece.y} : settle(piece, piece.x, piece.y);
    relay({...places, [piece.id]: {...places[piece.id], x: to.x, y: to.y, z: ++top.current, delay: 0, dur: 0}});
    moved();
    if (keyed) focusNext.current = {slip: piece.id};
  };

  const key = (e: React.KeyboardEvent<HTMLButtonElement>, piece: Piece) => {
    if (!touchable) return;
    // A tab stop along, or a line up or down.
    const by: Record<string, number[]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      hear(piece);
    } else if ((e.key === "Delete" || e.key === "Backspace") && !kept) {
      // Off the sheet, into the tray.
      e.preventDefault();
      if (phase === "intact") setPhase("free");
      sendOff(piece, true);
    } else if (by[e.key]) {
      e.preventDefault();
      if (kept) return; // the original, shown to compare: heard, not moved
      setPointing(piece.id);
      const at = step(piece, by[e.key][0], by[e.key][1]);
      if (!at) return; // nowhere clear that way before the edge
      if (phase === "intact") setPhase("free");
      move(piece, at.x, at.y);
      moved();
    }
  };

  const settled = phase === "free";
  const ready = phase === "intact" || settled; // not in the middle of moving
  // A line can be heard and moved: on the sheet as typed, or once things have
  // settled, and not while the tip holds the sheet.
  const touchable = ready && !tip;
  // What the sheet asks of the visitor in each arrangement: all a screen reader is told
  // as the arrangement changes, how to move a line with the keys among it. Nothing is
  // said while the original is compared, where the controls say enough.
  const someOff = !!score && !!arranged && arranged.performance.actions.length < score.actions.length;
  const guide = kept ? "" : mode === "original" ? text.intro : someOff ? text.fallen : text.arranged;
  // A variation to show: kept aside while the original is shown, or on the sheet.
  const varied = !!kept || mode !== "original";
  // Anything on the sheet, for Clear to let fall.
  const standing = !!arranged && arranged.performance.actions.length > 0;

  // What is typed on the sheet besides the actions, in the order it is read.
  const framed = [...score.frame].sort((a, b) => a.y - b.y || a.x - b.x);

  // The action the tip stands over, and where it stands now. The tip opens to the
  // right from the action's first character, over the paper beside the lines above,
  // wherever that leaves it 14rem (224px) to read in; otherwise to the left from its
  // last. The sheet is as wide as the window, and drawn again as that changes.
  const tipped = score.actions.find((p) => p.id === tipFor) ?? score.actions[0];
  const tipAt = tipped ? places[tipped.id] : undefined;
  const tipFoot = tipped && tipAt ? footAbove(score, places, tipped) : null;
  const sheetWidth = board.current?.clientWidth ?? document.documentElement.clientWidth;
  const opensRight = !!tipAt && ((100 - tipAt.x) / 100) * sheetWidth - 16 >= 224;
  // The chapter Clover marks out on the seek bar: the one pointed at, in pink, or
  // while nothing is and the tip is up, the tip's action's, in blue, where its dotted
  // line starts.
  const tipMarked = !pointing && tip && !!tipped && !!live?.performance.actions.some((a) => a.piece.id === tipped.id);
  const marked = pointing ?? (tipMarked ? tipped.id : null);
  // The chapters, as the bar has them: the sheet shown, in the order it is heard.
  const chapterList = arranged?.performance.actions ?? [];
  // What is off the sheet, in the tray: the newest first; and a line being carried out
  // of it, whose card stays where it is until the line is let go.
  const fromTray = lifted && drag.current?.tray && drag.current.id === lifted ? lifted : null;
  const trayed = score.actions
    .filter((p) => p.id === fromTray || offSheet(score, p, places[p.id]))
    .sort((a, b) => places[b.id].z - places[a.id].z);
  // Where the demonstration carries the tip's action: to the left margin (the grid's
  // first column), three lines above the first action typed, on the bare paper over
  // the block that begins the score; or the nearest clear place to that.
  const shown = tip && demo && ready && !!tipped && !!tipAt && tipAt.y < score.pageH;
  const margin = cell(score.grid, 0, -3);
  const demoTo = shown ? (fits(tipped, margin.x, margin.y) ? margin : settle(tipped, margin.x, margin.y)) : null;

  // One of Variation's menu's items: its glyph and its name, and what it does under the
  // pointer (title).
  const menuItem = (
    key: string,
    label: string,
    note: string | null,
    waiting: boolean,
    act: () => void,
    glyph: React.ReactNode,
  ) => (
    <button
      key={key}
      type="button"
      role="menuitem"
      tabIndex={-1}
      className="fx-strada__menu-item"
      aria-disabled={waiting || undefined}
      title={note ?? undefined}
      onClick={() => choose(waiting, act)}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        {glyph}
      </svg>
      {label}
    </button>
  );

  return (
    <section
      ref={section}
      className="fx-strada"
      data-phase={phase}
      data-mode={mode}
      data-held={tip || undefined}
      data-compare={kept ? "" : undefined}
      data-tip-marked={tipMarked || undefined}
    >
      {/* The note whoever shared this variation left with it, from the page's address:
          a title, a note, or both, as a reply to Chiari. Typed on a slip of the
          sheet's own paper, as he typed his title and dedication at its foot ("La
          strada" / by Giuseppe Chiari / 1964 / to George Maciunas): the title as it
          was typed, underlined, the note under it, from the slip's left (la-strada.css). First in the exhibit, under the
          page's own words and over the header, scrolling away with them rather than
          staying with the header. It comes with the sheet's first drawing, so nothing
          under it moves. Named Shared note for a screen reader, which the slip says for
          the eye. A cross, as the tip has, dismisses it; it comes after the words, so
          they are read first. */}
      {received && (words.title || words.note) && (
        <aside className="fx-strada__words" aria-labelledby={`${uid}-words`}>
          <p id={`${uid}-words`} className="sr-only">
            {text.sharedNote}
          </p>
          <div className="fx-strada__words-body">
            {/* The day it was shared, two lines over the words, as a letter's date is typed. */}
            {words.date && (
              <p className="fx-strada__words-date">
                <time dateTime={words.date}>{dated(words.date, text.dateLocale)}</time>
              </p>
            )}
            {words.title && <h2 className="fx-strada__words-title">{words.title}</h2>}
            {words.note && <p className="fx-strada__words-note">{words.note}</p>}
          </div>
          <button
            type="button"
            className="fx-strada__words-close"
            aria-label={text.dismissNote}
            title={text.dismissNote}
            onClick={(e) => dismissWords(e.detail === 0)}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </aside>
      )}

      {/* The header, over the sheet and staying at the window's top as the sheet
          scrolls under it: the work's credit, then what changes the sheet below,
          together at the end of the row. Original and Variation are one control in
          two, as tabs are: the score as typed, or the sheet as arranged, the
          arrangement kept while the original is shown, to compare. In Variation's
          pill, its menu, a menu button dropping down under it: Reset puts the sheet
          back as it was typed and keeps no variation; Clear and Shuffle make the sheet
          a variation of their own, and Shuffle plays its own, and says Stop while it
          does. Each says what it does under the pointer. Then Share, which gives a link
          to the sheet as it stands, and last the Actions panel's button. Held by the
          tip, the controls are disabled; while the sheet moves the menu's items and
          Share only say they wait (aria-disabled) and ignore a press. The same
          controls in every state, so the header never changes height and nothing
          under it moves; a notice, such as the link copied, stands for a moment just
          under it. */}
      <div ref={controls} className="fx-strada__bar">
        {/* Credit for the original, in the manner of Creative Commons: the title,
            linked to its item, who made it, when, and any rights. */}
        <p className="fx-strada__credit">
          {work || score.credit.link ? (
            <a href={work ? withBasePath(work) : score.credit.link}>“{score.credit.title}”</a>
          ) : (
            <>“{score.credit.title}”</>
          )}
          {score.credit.creator && ` ${text.by} ${score.credit.creator}`}
          {score.credit.date && `, ${score.credit.date}`}
          {score.credit.rights && (
            <>
              . {text.rights}: <a href={score.credit.rights}>{score.credit.rights.replace(/^https?:\/\/(www\.)?/, "")}</a>
            </>
          )}
          .
        </p>
        <div className="fx-strada__tools">
          <div className="fx-strada__compare" role="group" aria-label={text.compare}>
            <button
              type="button"
              className="fx-strada__segment"
              aria-pressed={mode === "original"}
              disabled={tip}
              aria-disabled={!ready || undefined}
              title={text.originalTitle}
              onClick={showOriginal}
            >
              {text.original}
            </button>
            {/* Variation, and beside it in the same pill, its menu's button (a split
                button): what makes a variation of the sheet, or lets it go, dropping
                down under Variation. Variation itself shows the variation, as it did. */}
            <div className={`fx-strada__variation fx-strada__menu${mode !== "original" ? " is-pressed" : ""}`}>
              <button
                type="button"
                className="fx-strada__segment"
                aria-pressed={mode !== "original"}
                disabled={tip}
                aria-disabled={!ready || !varied || undefined}
                title={text.variationTitle}
                onClick={showVariation}
              >
                {text.variation}
              </button>
              <button
                ref={menuButton}
                id={`${uid}-menu-button`}
                type="button"
                className="fx-strada__menu-button"
                aria-label={text.variationMenu}
                title={text.variationMenu}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-controls={`${uid}-menu`}
                disabled={tip}
                onClick={() => (menuOpen ? closeMenu() : openMenu("first"))}
                onKeyDown={menuButtonKeys}
              >
                <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                  <path d="M4 6.2 8 10.2l4-4" />
                </svg>
              </button>
              <div
                ref={menuList}
                id={`${uid}-menu`}
                className="fx-strada__menu-list"
                role="menu"
                aria-labelledby={`${uid}-menu-button`}
                hidden={!menuOpen}
                onKeyDown={menuKeys}
              >
                {menuItem("reset", text.reset, text.resetTitle, !ready || !varied, reset, (
                  <>
                    <path d="M3.2 6.2A5 5 0 1 1 3 9.5" />
                    <path d="M2.8 2.6v3.8h3.8" />
                  </>
                ))}
                {menuItem("clear", text.clear, text.clearTitle, !ready || !standing, clearSheet, (
                  <>
                    <path d="M2.5 2.8h11M2.5 5.6h7" />
                    <path d="M8 8.2v5.4M5.7 11.3 8 13.6l2.3-2.3" />
                  </>
                ))}
                {performing === "shuffled"
                  ? menuItem("shuffle", text.stop, null, !ready, shuffleSheet, <path d="M4.5 4.5h7v7h-7z" />)
                  : menuItem("shuffle", text.shuffle, text.shuffleTitle, !ready, shuffleSheet, (
                      <>
                        <path d="M2 4.5h2.2c3.2 0 4.4 7 7.6 7H14M2 11.5h2.2c1.3 0 2.2-1.1 3-2.4M9 6.8c.8-1.3 1.6-2.3 2.8-2.3H14" />
                        <path d="M12.2 2.7 14 4.5l-1.8 1.8M12.2 9.7l1.8 1.8-1.8 1.8" />
                      </>
                    ))}
              </div>
            </div>
          </div>
          <button
            ref={shareButton}
            type="button"
            className="fx-strada__share"
            title={text.shareTitle}
            aria-haspopup="dialog"
            disabled={tip}
            aria-disabled={!ready || undefined}
            onClick={openShare}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <path d="M8 10V2.4" />
              <path d="M5.2 5.2 8 2.4l2.8 2.8" />
              <path d="M5.6 7H4.6a1.1 1.1 0 0 0-1.1 1.1v5.3a1.1 1.1 0 0 0 1.1 1.1h6.8a1.1 1.1 0 0 0 1.1-1.1V8.1A1.1 1.1 0 0 0 11.4 7h-1" />
            </svg>
            <span>{text.share}</span>
          </button>
          {/* The chapters panel's button, last, at the header's end over the sheet's,
              where the panel comes out: Clover's panel glyph, filled while the panel is
              out, and its name. */}
          <button
            ref={chaptersButton}
            type="button"
            className="fx-strada__chapters-button"
            aria-expanded={chaptersOpen}
            aria-controls={`${uid}-chapters`}
            disabled={tip}
            onClick={(e) => toggleChapters(e.detail === 0)}
          >
            <svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" viewBox="0 0 512 512">
              <PanelGlyph open={chaptersOpen} />
            </svg>
            <span>{text.actions}</span>
          </button>
          {notice && (
            <p className="fx-strada__caption" aria-hidden="true">
              {notice}
            </p>
          )}
        </div>
        {/* The caption above is for the eye. A screen reader is told the guide in every
            arrangement, here, when it changes, the sheet as typed's too, which says how
            the keys move a line: the action heard is already the sound itself, and its
            text is what a screen reader says of its slip on reaching it. While the tip
            is up it is told the tip first, once the sheet is ready. A notice, such as
            the link copied, is said and shown in place of the guide for a moment. */}
        <p className="fx-strada__said" aria-live="polite">
          {notice ?? (ready ? (tip ? `${text.tip} ${guide}` : guide) : "")}
        </p>
      </div>

      {/* Share's dialog: a title and a note to leave with the variation, both optional,
          then the link they make with it, as it will be copied, and Copy. A modal
          dialog: the keys stay in it, and Escape or Cancel closes it with nothing
          copied and nothing changed. Each field says what it is for in its placeholder,
          and keeps a label a screen reader says whatever the field holds. */}
      <dialog
        ref={shareDialog}
        className="fx-strada__dialog"
        aria-labelledby={`${uid}-share`}
        // Closed, by Escape, Cancel or copying, focus goes back to Share, which a press
        // does not always give it (Safari's does not).
        onClose={() => shareButton.current?.focus()}
      >
        <form onSubmit={copyShare}>
          <h2 id={`${uid}-share`} className="fx-strada__dialog-heading">
            {text.shareHeading}
          </h2>
          <label className="fx-strada__field">
            <span className="sr-only">{text.titleLabel}</span>
            <input
              type="text"
              name="title"
              placeholder={text.titleLabel}
              maxLength={TITLE_MAX}
              autoComplete="off"
              value={draft.title}
              onChange={(e) => {
                setByHand(null);
                setDraft((was) => ({...was, title: e.target.value}));
              }}
            />
          </label>
          <label className="fx-strada__field">
            <span className="sr-only">{text.noteLabel}</span>
            <textarea
              name="note"
              placeholder={text.noteLabel}
              rows={4}
              maxLength={NOTE_MAX}
              value={draft.note}
              onChange={(e) => {
                setByHand(null);
                setDraft((was) => ({...was, note: e.target.value}));
              }}
            />
          </label>
          <p className="fx-strada__dialog-hint">{text.shareHint}</p>
          {/* The link as Copy will copy it, remade as the words are typed: read only,
              and selected whole when reached, to copy by hand as well. */}
          <input
            ref={shareField}
            className="fx-strada__link"
            type="text"
            readOnly
            spellCheck={false}
            aria-label={text.linkLabel}
            value={byHand ?? (typeof window === "undefined" ? "" : addressFor(made?.variation ?? null, draftWords()))}
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => e.currentTarget.select()}
          />
          <div className="fx-strada__dialog-actions">
            <button type="button" className="fx-strada__button fx-strada__button--quiet" onClick={() => shareDialog.current?.close()}>
              {text.cancel}
            </button>
            <button type="submit" className="fx-strada__button">
              {text.copy}
            </button>
          </div>
        </form>
      </dialog>

      {/* The seek bar, along the foot of the window, with play and pause at its head,
          on a black bar as Clover's player is: held to the window's foot until the end
          of the sheet and its chapters comes up, and then resting under them, going up
          with the page (sticky, and drawn after the sheet, la-strada.css). The bar is Clover's Timeline,
          playing the arrangement as a manifest of its own, recomposed and loaded again
          whenever the performance changes, and of Clover's player only its seek bar is
          shown (app/styles/la-strada.css): its chapters are the actions, from the
          manifest's Ranges, each named under the pointer. While a slip is carried, the
          chapters are those of the manifest as it would be (`ahead`), before it is
          loaded. With the sheet clear there is no performance, and no bar. It stands here, before the sheet, so the keys reach play and the bar
          before the sheet's twenty-five slips. While a chapter or its action is
          pointed at, or its slip carried, Clover marks the chapter out on the bar, and
          the marker draws a line from it to the action (see the sketch, below). The
          bar's black ground is an element of its own (the foot), so that line can lie
          over the ground and under what is on it. */}
      <div className="fx-strada__foot" aria-hidden="true" />
      <div className="fx-strada__timeline">
        <button
          type="button"
          className="fx-strada__play"
          aria-label={playing ? text.pause : text.play}
          title={playing ? text.pause : text.play}
          disabled={!ready || !live?.manifest}
          onClick={playPause}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            {playing ? <path d="M4 3h3v10H4zM9 3h3v10H9z" /> : <path d="M5 2.5v11l9-5.5z" />}
          </svg>
        </button>
        {/* How far in, and of how long (see the effect that writes it). A screen
            reader hears the time from the slider, which Clover gives how far in and of
            how long, so this is for the eye only. After the rail comes Clover's own
            mute, from its row of controls (app/styles/la-strada.css). */}
        <span ref={clock} className="fx-strada__time" aria-hidden="true" />
        <div className="fx-strada__seek">
          {live?.manifest && (
            <Timeline
              iiifContent={live.manifest}
              language={language}
              className="fx-strada__player"
              controls={false}
              options={TIMELINE}
              chapters={ahead}
              highlightedChapter={marked ? rangeId(score, session.current, marked) : null}
              onChapterHighlight={mark}
              onMediaElement={hold}
            />
          )}
        </div>
      </div>

      {/* The tip's box and dotted line, drawn by the marker in blue (see the effect
          that draws them), over the exhibit and scrolling with it, as the pink line's
          drawing does. The tip itself is on the sheet, over its action (below). */}
      {tip && (
        <svg ref={tipDrawing} className="fx-strada__tipline" aria-hidden="true" focusable="false">
          <filter id="fx-strada-tip-marker" x="-5%" y="-20%" width="110%" height="140%">
            <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="1964" />
            <feDisplacementMap ref={tipWarp} in="SourceGraphic" xChannelSelector="R" yChannelSelector="G" />
          </filter>
          <clipPath id="fx-strada-tip-clip">
            <rect ref={tipClip} x="-100000" y="-100000" width="200000" height="200000" />
          </clipPath>
          <g clipPath="url(#fx-strada-tip-clip)">
            <path ref={tipPath} filter="url(#fx-strada-tip-marker)" />
            <path ref={tipStart} className="is-start" filter="url(#fx-strada-tip-marker)" />
          </g>
          {/* The dotted line, unfiltered (see the effect that draws it). */}
          <path ref={tipDots} />
        </svg>
      )}

      {/* The sheet, and beside it, asked for, its chapters: Clover's Split, the sheet in
          one pane and the chapters in the other, 320px wide and not resized. Its
          button is the header's last (above). The panel is Clover's table of
          contents, drawn as it draws a recording's chapters, of the playthrough as it stands: the chapter being heard marked,
          and each chosen to play from its start, pointed at as the bar's chapters are,
          with its line to its action. In a window too narrow to give it room without
          shrinking the sheet, it lies over the sheet's end instead. */}
      <Split className="fx-strada__split">
        <SplitPane className="fx-strada__sheet" min="16rem">
          <div ref={stage} className="fx-strada__stage" style={{"--page-h": score.pageH} as React.CSSProperties}>
            <div
              ref={board}
              className="fx-strada__board"
              style={
                {
                  "--score": `url("${score.image}")`,
                  "--ink": `url("${score.ink}")`,
                } as React.CSSProperties
              }
            >
              <img className="fx-strada__ground" src={score.ground} alt="" draggable={false} />
              {/* What the sheet has typed on it besides the actions, its instructions
                  and its title, which only the scan bears: told to a screen reader here,
                  each in the language it is typed in, as the slips tell theirs. */}
              <div className="sr-only">
                {framed.map((piece) => (
                  <p key={piece.id} lang={piece.lang}>
                    {piece.text}
                  </p>
                ))}
              </div>
              {/* While the tip is up, the score is veiled in the page's paper, clear round
                  the tip's action and fading out from it, and the veil lifts once the tip is
                  closed. The tip, its action and any slip pointed at or with focus stand
                  over it; it takes no presses, so every slip can still be carried through
                  it. */}
              {tipped && tipAt && (
                <div
                  className={`fx-strada__veil${tip ? " is-on" : ""}`}
                  aria-hidden="true"
                  style={{"--cx": tipAt.x + tipped.w / 2, "--cy": tipAt.y} as React.CSSProperties}
                />
              )}
              {/* The tip, each time the page opens: what to do, just over its action on the sheet,
                  opening to the right where it has room, with a dotted blue line
                  from the action's chapter on the bar to the action. It stands first on the
                  sheet, and while it is up the slips are inert, so Tab goes from the bar to
                  Start and its ×. A screen reader is told it once, with the guide
                  (fx-strada__said). Escape anywhere in the exhibit closes it too, and closed
                  from the keyboard, focus goes on to the sheet's first line. */}
              {tip && tipAt && tipped && (
                <div
                  ref={tipBox}
                  className="fx-strada__tip"
                  role="note"
                  style={
                    {
                      ...(opensRight
                        ? {left: `${tipAt.x}cqw`, maxWidth: `min(21rem, calc(${100 - tipAt.x}cqw - 1rem))`}
                        : {right: `${100 - tipAt.x - tipped.w}cqw`, maxWidth: `min(21rem, calc(${tipAt.x + tipped.w}cqw - 1rem))`}),
                      top: `${tipAt.y}cqw`,
                      "--slip-h": `${tipped.h}cqw`,
                      // How far out from it the marker draws its box (`out`, in the effect
                      // that draws it), which its paper runs out to.
                      "--tip-out": `max(2.4px, ${0.24 * score.grid.line}cqw)`,
                      // Over the action, its box's foot on the foot of the line typed last
                      // above (`footAbove`), or just over it.
                      ...(tipFoot !== null ? {"--tip-lift": `calc(${tipAt.y - tipFoot}cqw + var(--tip-out))`} : {}),
                    } as React.CSSProperties
                  }
                >
                  <div className="fx-strada__tip-body">
                    <p>{text.tip}</p>
                    {/* Start closes the tip, as × does; its edge is drawn by the marker. */}
                    <button type="button" className="fx-strada__tip-start" onClick={(e) => closeTip(e.detail === 0)}>
                      {/* Bold as the typewriter rules allow it: a key struck hard (DESIGN.md). */}
                      <strong>{text.start}</strong>
                    </button>
                  </div>
                  <button
                    type="button"
                    className="fx-strada__tip-close"
                    aria-label={text.dismissTip}
                    title={text.dismissTip}
                    onClick={(e) => closeTip(e.detail === 0)}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                      <path d="M4 4l8 8M12 4l-8 8" />
                    </svg>
                  </button>
                </div>
              )}
              {score.actions.map((piece) => {
                // Where it is drawn: where it stands, or on its way between the sheet and
                // the tray, setting off from its card or landing on it. Off the sheet, and
                // neither carried nor on its way, it is not drawn: its card is in the tray.
                const stood = places[piece.id];
                const off = offSheet(score, piece, stood);
                const carriedNow = lifted === piece.id;
                const launching = !off && !carriedNow && !!launch?.[piece.id];
                const flying = off && !carriedNow && !!before && !offSheet(score, piece, before[piece.id]);
                const at = launching ? {...stood, ...launch![piece.id]} : flying ? {...stood, ...(land?.[piece.id] ?? before![piece.id])} : stood;
                const away = off && !flying && !carriedNow;
                const reachable = touchable && !away && !flying;
                // The demonstration, on the tip's action itself: it lifts off the paper, goes
                // up and to the left to a clear place, and is put down there; a second later
                // it is back in its place and goes again (la-strada.css). For the eye only:
                // it goes with the tip when that is closed (WCAG 2.2.2), and does not run at
                // all under reduced motion.
                const demoing = shown && !!demoTo && piece.id === tipped?.id;
                return (
                  <button
                    key={piece.id}
                    type="button"
                    className={`fx-slip${lifted === piece.id ? " is-lifted" : ""}${pointing === piece.id && !lifted ? " is-pointed" : ""}${tip && piece.id === tipped?.id ? " is-tipped" : ""}${demoing ? " is-demo" : ""}`}
                    data-action={piece.id}
                    data-off={away ? "" : undefined}
                    data-launch={launching ? "" : undefined}
                    data-flying={flying ? "" : undefined}
                    style={
                      {
                        "--x": at.x,
                        "--y": at.y,
                        "--w": piece.w,
                        "--h": piece.h,
                        "--bx": piece.x,
                        "--by": piece.y,
                        "--z": at.z,
                        "--delay": `${at.delay}ms`,
                        "--dur": `${at.dur}ms`,
                        ...(demoing ? {"--dx": `${demoTo!.x - at.x}cqw`, "--dy": `${demoTo!.y - at.y}cqw`} : {}),
                      } as React.CSSProperties
                    }
                    aria-label={piece.text.replace(/\n/g, " ")}
                    lang={piece.lang}
                    // Held while the tip is up: not to be carried, reached, pointed at or heard.
                    inert={tip}
                    aria-hidden={reachable ? undefined : true}
                    tabIndex={reachable ? 0 : -1}
                    onPointerDown={(e) => grab(e, piece)}
                    onPointerMove={drift}
                    onPointerUp={() => drop(piece)}
                    onPointerCancel={() => drop(piece)}
                    onKeyDown={(e) => key(e, piece)}
                    onPointerEnter={() => !tip && setPointing(piece.id)}
                    onPointerLeave={() => unpoint(piece.id)}
                    onFocus={() => {
                      if (tip) return;
                      setFocused(piece.id);
                      setPointing(piece.id);
                    }}
                    onBlur={() => {
                      setFocused((was) => (was === piece.id ? null : was));
                      unpoint(piece.id);
                    }}
                  />
                );
              })}
            </div>
          </div>
        </SplitPane>
        <SplitPane
          ref={chaptersPane}
          className="fx-strada__chapters-pane"
          name="chapters"
          size="320px"
          max="320px"
          hidden={!chaptersOpen}
        >
          <nav
            ref={chaptersList}
            id={`${uid}-chapters`}
            className="fx-strada__chapters clover-contents"
            aria-labelledby={`${uid}-chapters-heading`}
            // Held with the sheet while the tip is up: not to be reached or pointed at.
            inert={tip}
            onPointerEnter={() => (overChapters.current = true)}
            onPointerLeave={() => (overChapters.current = false)}
            onKeyDown={(e) => {
              if (e.key !== "Escape") return;
              e.stopPropagation();
              closeChapters(true);
            }}
          >
            {/* Its name, for a screen reader alone: the panel's button, just above it,
                says it for the eye. */}
            <h2 id={`${uid}-chapters-heading`} className="fx-strada__chapters-heading sr-only">
              {text.actions}
            </h2>
            {/* The tray: what is off the sheet, at the panel's head, the newest first, each
                line a card to carry back onto the sheet, or to press (or Enter) to put it
                back where it was typed. Each comes in as its slip lands on it. */}
            {trayed.length > 0 && (
              <section className="fx-strada__tray" aria-labelledby={`${uid}-tray`}>
                <h3 id={`${uid}-tray`} className="fx-strada__tray-head">
                  {text.offSheet}
                </h3>
                <p id={`${uid}-tray-hint`} className="sr-only">
                  {text.trayHint}
                </p>
                <ul ref={tray} className="fx-strada__tray-list">
                  {trayed.map((piece) => {
                    const at = places[piece.id];
                    const arriving = !!before && !offSheet(score, piece, before[piece.id]);
                    return (
                      <li key={piece.id}>
                        <button
                          type="button"
                          className={`fx-strada__card${lifted === piece.id ? " is-out" : ""}`}
                          data-card={piece.id}
                          lang={piece.lang}
                          aria-describedby={`${uid}-tray-hint`}
                          aria-disabled={!touchable || undefined}
                          style={{"--arrive": `${arriving ? at.delay + at.dur : 0}ms`} as React.CSSProperties}
                          onPointerDown={(e) => pick(e, piece)}
                          onPointerMove={drift}
                          onPointerUp={() => drop(piece)}
                          onPointerCancel={() => drop(piece)}
                          onClick={(e) => placeBack(piece, e.detail === 0)}
                        >
                          {piece.text}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
            {chapterList.length ? (
              <ol className="clover-contents-list">
                {chapterList.map(({piece, start}) => (
                  <li key={piece.id} className="clover-contents-item">
                    <div className="clover-contents-row" data-current={now === piece.id ? "true" : undefined}>
                      {/* A button that plays from here, drawn as a row of Clover's
                          contents: since Clover 4.12.7 its row (clover-contents-entry)
                          is a radio, marked with data-selected; this one stays a
                          button, so arrowing through the list never plays each. */}
                      <button
                        type="button"
                        className="clover-contents-entry"
                        data-timed="true"
                        data-action={piece.id}
                        data-selected={now === piece.id ? "true" : undefined}
                        aria-current={now === piece.id ? "true" : undefined}
                        data-highlighted={marked === piece.id ? "true" : undefined}
                        onClick={() => playFrom(piece)}
                        onPointerEnter={() => setPointing(piece.id)}
                        onPointerLeave={() => unpoint(piece.id)}
                        onFocus={() => setPointing(piece.id)}
                        onBlur={() => unpoint(piece.id)}
                      >
                        <span className="clover-cue-time clover-contents-time">{stamp(Math.floor(start))}</span>
                        <span className="clover-cue-text" lang={piece.lang}>
                          {piece.text}
                        </span>
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="fx-strada__chapters-empty" tabIndex={-1}>
                {text.noActions}
              </p>
            )}
          </nav>
        </SplitPane>
      </Split>

      {/* The marker's line between the pointed chapter and its action, and its box,
          their edges roughened a little, as felt-tip is on paper. It stands here, out
          of the sheet's own stacking, so the line can run over the bar's black ground
          to the chapter it starts from, under the rail and the popover. */}
      <svg ref={sketch} className="fx-strada__sketch" aria-hidden="true" focusable="false">
        <filter id="fx-strada-marker" x="-5%" y="-20%" width="110%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="1964" />
          <feDisplacementMap ref={sketchWarp} in="SourceGraphic" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        {/* Drawn into by the effect that draws them, which writes their outlines. The
            box is roughened by the filter; the line, a marker stroke rough enough of
            its own, is not, or the filter would be worked out afresh over everything it
            spans each time it is drawn, every frame of a scroll. */}
        <path ref={sketchLine} />
        <g filter="url(#fx-strada-marker)">
          <path ref={sketchRing} className="fx-strada__ring" />
        </g>
      </svg>

    </section>
  );
}
