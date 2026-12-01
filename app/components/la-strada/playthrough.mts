/**
 * La strada's score, and its playthrough as IIIF: what the exhibit
 * (../LaStrada.client.tsx) plays and shares, and what the build publishes for the
 * original order (app/scripts/la-strada/playthrough.mts). Nothing here touches the
 * page, so the browser and Node run the same code: it is plain TypeScript that
 * Node 24 runs as it is (erasable syntax only, `import type`, extensions in imports; `.mts`, so Node knows it for a module).
 *
 * - readScore reads the score's manifest (assets/la-strada/manifest.json) into
 *   pieces, a grid and a clock.
 * - perform walks the sheet in the order of the times where things stand.
 * - playthroughManifest makes that performance a manifest of one canvas, of sound
 *   alone, with a Range for every action.
 * - encodeVariation and decodeVariation carry an arrangement in a few characters,
 *   the page's `?variation=`, so that any of them can be shared and rebuilt.
 *
 * Positions are in page-width units: the sheet is 100 wide.
 */

/**
 * A recording: where the manifest names it, where this site serves it, its format and
 * how long it lasts, in seconds, as the manifest says.
 */
export type Take = {id: string; src: string; format?: string; duration: number};

export type Piece = {
  id: string;
  text: string;
  /** The language it is typed in, as the manifest says, where a page in another marks it. */
  lang?: string;
  /** Seconds of silence to perform in place of a recording, when the action is silent. */
  silent?: number;
  /** How long it is heard for, in seconds: its recordings end to end, its silence, or its saying. */
  length: number;
  /** Its recordings, when the manifest has any: parts played one after another, each a list of takes to choose from. */
  sounds: Take[][];
  /** When it comes in the original, and when it ends, in seconds on the piece's clock. */
  start: number;
  end: number;
  /** The annotation it came from, to be given a new target when it moves. */
  note: any;
  /** Where it sits on the sheet, and its size. */
  x: number;
  y: number;
  w: number;
  h: number;
};

/**
 * The typewriter's grid, in page widths. Columns run along the typing and lines
 * across it, which may be tilted a little in a scan: u = x + skew*y runs
 * along a line and v = y - skew*x across, and a slip's corner stands where
 * (u0 + column*char, v0 + line*height) says.
 */
export type Grid = {char: number; line: number; skew: number; u0: number; v0: number; tab?: number};

export type Place = {x: number; y: number; z: number; delay: number; dur: number};
export type Places = Record<string, Place>;

export type Score = {
  /** The manifest as it was loaded, for making others like it. */
  manifest: any;
  /** Where this site serves what the manifest names: its images and sounds. */
  rebase: (url: string) => string;
  image: string;
  ground: string;
  /** The actions' type alone, on transparency; what a slip is off the paper. */
  ink: string;
  /** Height of the sheet in page-width units. */
  pageH: number;
  /** Length of the piece in seconds. */
  duration: number;
  /** The sheet's canvas, its size in canvas units, and the manifest's address, which new ids hang from. */
  canvas: string;
  width: number;
  base: string;
  /** Top and bottom of the typed area, the clock's face, in page-width units. */
  span: [number, number];
  grid: Grid;
  /** What the caption under the sheet says, from the manifest's own metadata. */
  credit: {title: string; link?: string; creator?: string; date?: string; source?: string; sourceLink?: string; rights?: string};
  actions: Piece[];
  frame: Piece[];
};

// ---------------------------------------------------------------------------
// The manifest
// ---------------------------------------------------------------------------

const purposes = (body: any): string[] => [].concat(body.purpose ?? []);

function region(target: any): number[] | null {
  const raw = typeof target === "string" ? target : target?.selector?.value ?? "";
  const match = /xywh=(\d+),(\d+),(\d+),(\d+)/.exec(raw);
  return match ? match.slice(1).map(Number) : null;
}

/** When an annotation's target says it is: t=start,end, in seconds. */
function seconds(target: any): number[] {
  const raw = typeof target === "string" ? target : target?.selector?.value ?? "";
  const match = /t=([\d.]+),([\d.]+)/.exec(raw);
  return match ? [Number(match[1]), Number(match[2])] : [0, 0];
}

/** One line to say aloud: line breaks become pauses. */
export const sayable = (text: string) =>
  text.replace(/([^.!?,;:])\s*\n\s*/g, "$1, ").replace(/\s*\n\s*/g, " ");

/** How long a voice takes to say something, in milliseconds. */
export const reading = (speech: string) => 900 + speech.length * 70;

export function readScore(manifest: any, rebase: (url: string) => string): Score {
  const [sheet, bare = sheet, typed = sheet] = manifest.items;
  const paint = (canvas: any) => rebase(canvas.items[0].items[0].body.id);
  const unit = 100 / sheet.width;
  const pieces = (pages: any[]): Piece[] =>
    pages.flatMap((page) =>
      (page.items ?? []).flatMap((note: any) => {
        const box = region(note.target);
        const bodies: any[] = [].concat(note.body ?? []);
        const typed = bodies.filter((b) => b.type === "TextualBody");
        const shown = typed.find((b) => !purposes(b).some((p) => p === "speech" || p === "silence")) ?? typed[0];
        if (!box || !shown) return [];
        const spoken = typed.find((b) => purposes(b).includes("speech")) ?? shown;
        const silent = Number(typed.find((b) => purposes(b).includes("silence"))?.value) || undefined;
        // A part lasts as long as its longest take, as the manifest gives each Sound's duration.
        const takes = (b: any): any[] => (b.type === "Choice" ? (b.items ?? []) : b.type === "Sound" ? [b] : []);
        const recorded = bodies
          .map((b) => Math.max(0, ...takes(b).map((t) => Number(t.duration) || 0)))
          .filter((seconds, i) => takes(bodies[i]).length)
          .reduce((sum, seconds) => sum + seconds, 0);
        // A Sound is a part; a Choice is a part to take one of the Sounds of.
        const take = (b: any): Take => ({id: b.id, src: rebase(b.id), format: b.format, duration: Number(b.duration) || 0});
        const sounds = bodies
          .flatMap((b) =>
            b.type === "Sound"
              ? [[take(b)]]
              : b.type === "Choice"
                ? [(b.items ?? []).filter((i: any) => i.type === "Sound").map(take)]
                : []
          )
          .filter((part) => part.length);
        const [start, end] = seconds(note.target);
        const [x, y, w, h] = box.map((v) => v * unit);
        return [
          {
            id: String(note.id).split("/").pop() as string,
            text: shown.value,
            lang: typeof shown.language === "string" ? shown.language : undefined,
            note,
            silent,
            length: silent ?? (recorded || reading(sayable(spoken.value)) / 1000),
            sounds,
            start,
            end,
            x, y, w, h,
          },
        ];
      })
    );
  const pages: any[] = sheet.annotations ?? [];
  const isFrame = (page: any) => /frame$/.test(page.id);
  const actions = pieces(pages.filter((p) => !isFrame(p)));
  const service = [].concat(sheet.service ?? []).find((s: any) => s.type === "TypewriterGrid") as any;
  // Without a measured grid, a plain one from the first actions' corner.
  const grid: Grid = service
    ? {
        char: service.characterWidth * unit,
        line: service.lineHeight * unit,
        skew: service.skew ?? 0,
        u0: service.originX * unit,
        v0: service.originY * unit,
        tab: service.tab,
      }
    : {char: 0.71, line: 1.5, skew: 0, u0: Math.min(...actions.map((p) => p.x)), v0: Math.min(...actions.map((p) => p.y))};
  const said = (map: any): string | undefined => (map ? (Object.values(map).flat() as string[])[0] : undefined);
  const field = (label: string) =>
    said(((manifest.metadata ?? []) as any[]).find((m) => said(m.label)?.toLowerCase() === label.toLowerCase())?.value);
  const home = ([] as any[]).concat(manifest.homepage ?? [])[0];
  const provider = ([] as any[]).concat(manifest.provider ?? [])[0];
  return {
    manifest,
    rebase,
    image: paint(sheet),
    ground: paint(bare),
    ink: paint(typed),
    pageH: sheet.height * unit,
    duration: sheet.duration ?? 0,
    canvas: sheet.id,
    width: sheet.width,
    base: String(manifest.id).replace(/[^/]*$/, ""),
    span: [Math.min(...actions.map((p) => p.y)), Math.max(...actions.map((p) => p.y + p.h))],
    grid,
    credit: {
      title: said(home?.label) ?? said(manifest.label) ?? "",
      link: home && rebase(home.id),
      creator: field("Creator"),
      date: field("Date"),
      source: said(provider?.label),
      sourceLink: provider?.id,
      rights: manifest.rights,
    },
    actions,
    frame: pieces(pages.filter(isFrame)),
  };
}

/**
 * Resources a manifest names under its own address are served from wherever
 * this site is deployed, so follow the manifest rather than its ids. That
 * keeps one manifest working on localhost, on Pages and under a base path.
 */
export function rebaser(manifest: any, fetched: string) {
  const own = String(manifest.id).replace(/[^/]*$/, "");
  const here = fetched.replace(/[^/]*$/, "");
  // The site the manifest sits in, too, so a link to a page of it works wherever it is.
  const site = own.replace(/[^/]+\/$/, "");
  const there = here.replace(/[^/]+\/$/, "");
  return (url: string) =>
    url.startsWith(own) ? here + url.slice(own.length) : url.startsWith(site) ? there + url.slice(site.length) : url;
}

/**
 * A manifest for this page to show or play. Its images and sounds are named where the
 * site is published, and are given from wherever this page is served, as the exhibit's
 * own are; the ids that only name things stay as they are.
 */
export function localise(value: any, rebase: (url: string) => string): any {
  if (Array.isArray(value)) return value.map((v) => localise(v, rebase));
  if (!value || typeof value !== "object") return value;
  const out: any = {};
  for (const [key, v] of Object.entries(value)) out[key] = localise(v, rebase);
  if (["Image", "Sound", "Video"].includes(value.type) && typeof value.id === "string") out.id = rebase(value.id);
  return out;
}

// ---------------------------------------------------------------------------
// The clock
// ---------------------------------------------------------------------------

/** The sheet is the clock: how far down the typed area a line stands is when it comes. */
export function timeAt(score: Score, y: number): number {
  const [top, bottom] = score.span;
  return score.duration * Math.min(Math.max((y - top) / (bottom - top), 0), 1);
}

/** Where on the sheet a time falls. */
export function yAt(score: Score, seconds: number): number {
  const [top, bottom] = score.span;
  return top + (seconds / score.duration) * (bottom - top);
}

/** The order of time: when a line comes, then how far down it stands, then how far across. */
export const inTime = (score: Score, at: (p: Piece) => {x: number; y: number}) => (a: Piece, b: Piece) =>
  timeAt(score, at(a).y) - timeAt(score, at(b).y) || at(a).y - at(b).y || at(a).x - at(b).x;

// ---------------------------------------------------------------------------
// The grid
// ---------------------------------------------------------------------------

/** Where a column and a line of the grid put a slip's corner. */
export function cell(grid: Grid, column: number, line: number): {x: number; y: number} {
  const u = grid.u0 + column * grid.char;
  const v = grid.v0 + line * grid.line;
  const s = grid.skew;
  return {x: (u - s * v) / (1 + s * s), y: (v + s * u) / (1 + s * s)};
}

/** The column and line a position is nearest to, counting a tab stop as one column if there is one. */
export function nearest(grid: Grid, x: number, y: number): {column: number; line: number} {
  const u = x + grid.skew * y;
  const v = y - grid.skew * x;
  const stride = grid.tab || 1;
  return {column: Math.round((u - grid.u0) / (grid.char * stride)) * stride, line: Math.round((v - grid.v0) / grid.line)};
}

/** A position, settled onto the grid. */
export function snap(grid: Grid, x: number, y: number): {x: number; y: number} {
  const {column, line} = nearest(grid, x, y);
  return cell(grid, column, line);
}

/** A position, moved by whole columns (tab stops, if there are any) and lines. */
export function nudge(grid: Grid, x: number, y: number, columns: number, lines: number): {x: number; y: number} {
  const at = nearest(grid, x, y);
  return cell(grid, at.column + columns * (grid.tab || 1), at.line + lines);
}

/** Whether two slips' type would overlap, allowing the half a character or line the scan's tilt may cost. */
export function overlaps(grid: Grid, a: {x: number; y: number; w: number; h: number}, b: {x: number; y: number; w: number; h: number}) {
  const ex = grid.char / 2;
  const ey = grid.line / 2;
  return a.x < b.x + b.w - ex && b.x < a.x + a.w - ex && a.y < b.y + b.h - ey && b.y < a.y + a.h - ey;
}

// ---------------------------------------------------------------------------
// The arrangement
// ---------------------------------------------------------------------------

/** The actions standing on the sheet, in the order of the times where they stand. */
export function arrangement(score: Score, places: Places): Piece[] {
  return score.actions
    .filter((p) => {
      const x = places[p.id].x + p.w / 2;
      const y = places[p.id].y + p.h / 2;
      return x >= 0 && x <= 100 && y >= 0 && y <= score.pageH;
    })
    .sort(inTime(score, (p) => places[p.id]));
}

/** An action as it now stands: where and when, written as a IIIF target (xywh=...&t=...). */
export type Placed = {piece: Piece; target: string};

/**
 * Where and when each action on the sheet now is, in the order of time. The
 * annotations are made from this one list. An action runs as long as it did in the
 * original and no further than the end of the piece.
 */
export function placed(score: Score, places: Places): Placed[] {
  const unit = score.width / 100;
  return arrangement(score, places).map((piece) => {
    const at = places[piece.id];
    const start = timeAt(score, at.y);
    const end = Math.min(start + (piece.end - piece.start), score.duration);
    const [x, y, w, h] = [at.x, at.y, piece.w, piece.h].map((v) => Math.round(v * unit));
    return {piece, target: `${score.canvas}#xywh=${x},${y},${w},${h}&t=${start.toFixed(1)},${end.toFixed(1)}`};
  });
}

/** Where a visit's arrangement hangs its ids, for the exhibit's own use: a new one each time the page opens. */
export const arrangementId = (score: Score, session: string) => `${score.base}arrangement/${session}`;

/** The performance's canvas, of sound alone: a Timeline, to Presentation 4 and to Clover. */
export const performanceId = (score: Score, session: string) => `${arrangementId(score, session)}/canvas/performance`;

/** The Range that is an action's chapter. */
export const rangeId = (score: Score, session: string, id: string) => `${arrangementId(score, session)}/range/${id}`;

/**
 * The arrangement as an ordered IIIF annotation page, built afresh from where
 * everything stands. Each action keeps its text and sounds and takes a new target.
 */
export function annotationPage(score: Score, items: Placed[], session: string) {
  const page = arrangementId(score, session);
  return {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: `${page}.json`,
    type: "AnnotationPage",
    label: {en: ["La strada, in the order made"]},
    items: items.map(({piece, target}) => ({...piece.note, id: `${page}/annotation/${piece.id}`, target})),
  };
}

// ---------------------------------------------------------------------------
// Where things stand
// ---------------------------------------------------------------------------

export const between = (low: number, high: number) => low + Math.random() * (high - low);

/** Every action where it was typed. */
export function origin(score: Score, delay = 0, dur = 0): Places {
  const places: Places = {};
  for (const p of score.actions) {
    places[p.id] = {x: p.x, y: p.y, z: 1, delay: between(0, delay), dur};
  }
  return places;
}

/**
 * Lay the actions in rows on the floor, in the order given: where each one's row
 * starts, and how deep under the sheet the last row ends, with a margin under it.
 */
export function rows(score: Score, order: Piece[]): {at: {p: Piece; x: number; y: number}[]; floor: number} {
  const at: {p: Piece; x: number; y: number}[] = [];
  let x = 2;
  let y = score.pageH + 4;
  let row = 0;
  for (const p of order) {
    if (x + p.w > 98) {
      x = 2;
      y += row + 2.4;
      row = 0;
    }
    at.push({p, x, y});
    x += p.w + 2.2;
    row = Math.max(row, p.h);
  }
  // The jitter a scattering adds (below) lowers a slip by 0.8 at most.
  return {at, floor: y + row + 0.8 + 4 - score.pageH};
}

// ---------------------------------------------------------------------------
// The performance
// ---------------------------------------------------------------------------

/** Which take is heard of each part that has several, by `${action}:${part}`. */
export type Takes = Record<string, number>;

/** A recording as it is performed: which, and from when to when on the piece's clock. */
export type Sounded = {take: Take; start: number; end: number};

/** An action as it is performed: when it comes, when it ends, and its recordings in turn. */
export type Performed = {piece: Piece; start: number; end: number; sounds: Sounded[]};

/**
 * An arrangement, performed: its actions in turn, how long it all lasts, and a key
 * that is the same for the same performance.
 */
export type Performance = {actions: Performed[]; duration: number; key: string};

/** A time to the hundredth of a second, as the manifest gives its recordings' lengths. */
export const cent = (seconds: number) => Math.round(seconds * 100) / 100;

/** How long a recording is taken to last where the manifest does not say, so the next can follow it. */
export const UNSAID = 5;

/** A short name for a text, the same for the same text. */
export function named(text: string): string {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
}

/** A take of each part that has several: any of them, or any but the one `before` had. */
export function draw(score: Score, before: Takes = {}): Takes {
  const takes: Takes = {};
  for (const piece of score.actions) {
    piece.sounds.forEach((part, i) => {
      if (part.length < 2) return;
      const key = `${piece.id}:${i}`;
      const others = part.map((_, n) => n).filter((n) => n !== before[key]);
      takes[key] = others[Math.floor(Math.random() * others.length)];
    });
  }
  return takes;
}

/**
 * The arrangement, performed: the actions on the sheet, in the order of the times
 * where they stand, each as long as its recordings, end to end, each coming as the
 * one before it ends. The sheet's clock gives the order and no more: the silences
 * it would leave between the actions are left out, so a performance lasts as long as
 * it sounds, not the score's 30'. Only what stands on the sheet is performed: with
 * the sheet clear there is nothing to play.
 */
export function perform(score: Score, places: Places, takes: Takes): Performance {
  let at = 0; // where the performance has got to
  const actions = arrangement(score, places).map((piece): Performed => {
    const start = at;
    const sounds = (piece.silent ? [] : piece.sounds).map((part, i): Sounded => {
      const take = part[takes[`${piece.id}:${i}`] ?? 0] ?? part[0];
      const from = at;
      at = cent(from + (take.duration || UNSAID));
      return {take, start: from, end: at};
    });
    // An action with no recording keeps its time in silence.
    if (!sounds.length) at = cent(start + piece.length);
    return {piece, start, end: at, sounds};
  });
  const heard = actions.map((a) => `${a.piece.id}${a.sounds.map((s) => `+${s.take.id.split("/").pop()}`).join("")}`);
  return {actions, duration: at, key: named(heard.join("|"))};
}

// ---------------------------------------------------------------------------
// The playthrough
// ---------------------------------------------------------------------------

/**
 * Where a playthrough hangs its ids, its label, and the page that rebuilds it; and the
 * words whoever shared it left with it, if any: a title, which is then its label, and
 * a note, which is a comment on its canvas, in the language of the page they wrote it on.
 */
export type Playthrough = {at: string; label: string; homepage?: string; title?: string; note?: string; lang?: string};

/** The words a variation may carry: a title and a note, both optional, and how long each may be. */
export type Words = {title: string; note: string; date?: string};
export const TITLE_MAX = 100;
export const NOTE_MAX = 500;

/** At most `max` characters, counting a character the size of an emoji as one. */
const cut = (text: string, max: number) => Array.from(text).slice(0, max).join("");

// Control characters, and the marks that turn a line's direction round, which have no
// place in a title or a note and could make one read as something it is not.
const STRAY = /[\u0000-\u0008\u000b-\u001f\u007f‎‏‪-‮⁦-⁩]/g;

/** A title as it is kept: on one line, its spaces single, and no longer than TITLE_MAX. */
export const cleanTitle = (text: unknown) => cut(String(text ?? "").replace(STRAY, "").replace(/\s+/g, " ").trim(), TITLE_MAX);

/** A note as it is kept: its lines kept, a blank line at most between them, and no longer than NOTE_MAX. */
export const cleanNote = (text: unknown) =>
  cut(
    String(text ?? "")
      .replace(/\r\n?/g, "\n")
      .replace(STRAY, "")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
    NOTE_MAX
  );

/**
 * The day a variation was shared, as it is kept: a calendar date, YYYY-MM-DD, the
 * sharer's own, or nothing if it is not one.
 */
export const cleanDate = (text: unknown) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text ?? "").trim());
  if (!match) return "";
  const [year, month, day] = match.slice(1).map(Number);
  const at = new Date(Date.UTC(year, month - 1, day));
  return at.getUTCFullYear() === year && at.getUTCMonth() === month - 1 && at.getUTCDate() === day ? match[0] : "";
};

/** The words in a page's address (`title`, `note`, and the day they were shared, `date`), cleaned. */
export const wordsOf = (params: URLSearchParams): Words => ({
  title: cleanTitle(params.get("title")),
  note: cleanNote(params.get("note")),
  date: cleanDate(params.get("date")),
});

/** The playthrough of the sheet as typed, which the build publishes at `${at}.json`. */
export const ORIGINAL = "original";

/**
 * Where a shareable playthrough hangs its ids: the same for everyone with the same
 * variation. Only the original's is published (`original.json`); a variation's is
 * rebuilt by the page its homepage names.
 */
export const playthroughAt = (score: Score, variation: string | null, words?: Words) =>
  `${score.base}playthrough/${variation ?? ORIGINAL}${words && (words.title || words.note) ? `-${named(`${words.title}\n${words.note}`)}` : ""}`;

/**
 * The performance as a manifest of one canvas, of sound alone, as long as the
 * performance: each recording painted on its time, one after another, and a Range for
 * each action naming its time, so a viewer lists the actions, marks them on the
 * timeline and plays from them. Presentation 4 calls such a canvas a Timeline, and
 * Clover plays its recordings as one. A Range's label is the action as it was typed,
 * its lines broken where the typescript breaks them, which the seek bar's popover
 * keeps (app/styles/la-strada.css). With the sheet clear there is nothing performed,
 * and the manifest has neither canvas nor chapters.
 *
 * The page that rebuilds it is its homepage, and the score it was made from is its
 * seeAlso. Everything else at its top comes from the score's manifest.
 */
export function playthroughManifest(score: Score, performance: Performance, {at, label, homepage, title, note, lang}: Playthrough) {
  const canvas = `${at}/canvas/performance`;
  const [sheet] = score.manifest.items;
  const {structures: _structures, items: _items, ...source} = score.manifest;
  const performed = performance.actions.length > 0;
  // A title is the visitor's, in the language of the page they wrote it on.
  const called = title ? {[lang || "none"]: [title]} : {en: [label]};
  return {
    ...source,
    id: `${at}.json`,
    label: called,
    ...(homepage ? {homepage: [{id: homepage, type: "Text", label: called, format: "text/html"}]} : {}),
    seeAlso: [
      {
        id: score.manifest.id,
        type: "Dataset",
        label: {en: [score.manifest.label?.en?.[0] ?? "La strada"]},
        format: "application/ld+json",
        profile: "https://iiif.io/api/presentation/3/context.json",
      },
    ],
    items: performed
      ? [
          {
            id: canvas,
            type: "Canvas",
            label: sheet.label ?? score.manifest.label,
            duration: performance.duration,
            // The note left with it, as a comment on the whole performance.
            ...(note
              ? {
                  annotations: [
                    {
                      id: `${canvas}/notes`,
                      type: "AnnotationPage",
                      items: [
                        {
                          id: `${canvas}/notes/note`,
                          type: "Annotation",
                          motivation: "commenting",
                          body: {type: "TextualBody", value: note, format: "text/plain", ...(lang ? {language: lang} : {})},
                          target: canvas,
                        },
                      ],
                    },
                  ],
                }
              : {}),
            items: [
              {
                id: `${canvas}/page`,
                type: "AnnotationPage",
                items: performance.actions.flatMap(({piece, sounds}) =>
                  sounds.map(({take, start, end}, part) => ({
                    id: `${canvas}/painting/${piece.id}${sounds.length > 1 ? `/${part + 1}` : ""}`,
                    type: "Annotation",
                    motivation: "painting",
                    body: {
                      id: take.id,
                      type: "Sound",
                      ...(take.format ? {format: take.format} : {}),
                      ...(take.duration ? {duration: take.duration} : {}),
                    },
                    // Written out as a selector, not as a fragment on the canvas's id: the
                    // chapters' Ranges name the same stretches by such ids, and an upgrade to
                    // Presentation 4 (@iiif/parser's, which Clover uses) then reads a target
                    // of the same id as that Range item and loses its time.
                    target: {
                      type: "SpecificResource",
                      source: {id: canvas, type: "Canvas"},
                      selector: {type: "FragmentSelector", conformsTo: "http://www.w3.org/TR/media-frags/", value: `t=${start},${end}`},
                    },
                  }))
                ),
              },
            ],
          },
        ]
      : [],
    ...(performed
      ? {
          structures: [
            {
              id: `${at}/range/score`,
              type: "Range",
              label: {en: [score.manifest.label?.en?.[0] ?? "La strada"]},
              items: performance.actions.map(({piece, start, end}) => ({
                id: `${at}/range/${piece.id}`,
                type: "Range",
                label: {en: [piece.text]},
                items: [{id: `${canvas}#t=${start},${end}`, type: "Canvas"}],
              })),
            },
          ],
        }
      : {}),
  };
}

// ---------------------------------------------------------------------------
// The variation: an arrangement in a few characters
// ---------------------------------------------------------------------------

/*
 * A variation is the playthrough in order: the actions standing on the sheet, in the
 * order they are heard, each with its top-left on the typewriter's grid. It is
 * written as `1`, the version of the format, then base64url of these bits:
 *
 *   5 bits   how many actions stand on the sheet
 *   then, for each, in the order of time:
 *   5 bits   which action: its place in the manifest's order (cards, object-put-down, ...)
 *   1 bit    1 if it is where it was typed, and nothing more; or 0, then
 *   6 bits   its tab stop, counted from the left margin, plus TAB_FROM
 *   7 bits   its line, counted from the first action's, plus LINE_FROM
 *
 * Grid places need no pixels: a slip put down settles on a tab stop and a line, as the
 * exhibit sets it. A slip where it was typed keeps one bit instead, because Chiari
 * turned the platen freely and several blocks stand between the grid's lines; snapped,
 * they would move. Actions that are not listed lie on the floor. The sheet is the
 * clock, so the order comes from where things stand: a variation made by hand that
 * lists them otherwise is heard in the order of its places, not of its list. It runs
 * from 3 characters (all on the floor) to 81 (all 25 moved), and the sheet as typed
 * has none. A score of more than 31 actions would need a new version.
 */

const VERSION = "1";
/** How far left of the margin, in tab stops, and above the first line, in lines, a place may be and still be written. */
const TAB_FROM = 4;
const LINE_FROM = 12;
const ROOM = 31;

/** Whether an action stands exactly where it was typed. */
const asTyped = (piece: Piece, at: {x: number; y: number}) => Math.abs(at.x - piece.x) < 1e-6 && Math.abs(at.y - piece.y) < 1e-6;

/** Whether the sheet is as it was typed: every action on it, where it was typed. */
export const isOriginal = (score: Score, places: Places) => score.actions.every((p) => places[p.id] && asTyped(p, places[p.id]));

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function toBase64url(bits: number[]): string {
  let out = "";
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

/** The variation of the sheet as it stands, or null for the sheet as typed. */
export function encodeVariation(score: Score, places: Places): string | null {
  if (isOriginal(score, places) || score.actions.length > ROOM) return null;
  const stride = score.grid.tab || 1;
  const bits: number[] = [];
  const put = (value: number, width: number) => {
    for (let j = width - 1; j >= 0; j--) bits.push((value >> j) & 1);
  };
  const clamp = (value: number, high: number) => Math.min(Math.max(value, 0), high);
  const order = arrangement(score, places);
  put(order.length, 5);
  for (const piece of order) {
    put(score.actions.indexOf(piece), 5);
    const at = places[piece.id];
    if (asTyped(piece, at)) {
      put(1, 1);
      continue;
    }
    const {column, line} = nearest(score.grid, at.x, at.y);
    put(0, 1);
    put(clamp(Math.round(column / stride) + TAB_FROM, 63), 6);
    put(clamp(line + LINE_FROM, 127), 7);
  }
  return VERSION + toBase64url(bits);
}

/**
 * Where everything stands in a variation, or null if it is not one of this score's:
 * another version, a character out of place, an action named twice or not at all, or
 * bits to spare. The actions it lists stand where it says; the rest lie on the floor,
 * in rows, in the manifest's order.
 */
export function decodeVariation(score: Score, code: string | null | undefined): Places | null {
  if (!code || code[0] !== VERSION || score.actions.length > ROOM) return null;
  const bits = fromBase64url(code.slice(1));
  if (!bits) return null;
  let read = 0;
  const take = (width: number) => {
    if (read + width > bits.length) throw new RangeError("short");
    let value = 0;
    for (let j = 0; j < width; j++) value = value * 2 + bits[read++];
    return value;
  };
  const stride = score.grid.tab || 1;
  try {
    const count = take(5);
    if (count > score.actions.length) return null;
    const places: Places = {};
    let z = 1;
    for (let i = 0; i < count; i++) {
      const piece = score.actions[take(5)];
      if (!piece || places[piece.id]) return null;
      const at = take(1) ? {x: piece.x, y: piece.y} : cell(score.grid, (take(6) - TAB_FROM) * stride, take(7) - LINE_FROM);
      places[piece.id] = {x: at.x, y: at.y, z: z++, delay: 0, dur: 0};
    }
    // What is left is the padding of the last character, and only that.
    if (bits.length - read >= 6 || bits.slice(read).some(Boolean)) return null;
    const fallen = score.actions.filter((p) => !places[p.id]);
    for (const {p, x, y} of rows(score, fallen).at) places[p.id] = {x, y, z: z++, delay: 0, dur: 0};
    return places;
  } catch {
    return null;
  }
}
