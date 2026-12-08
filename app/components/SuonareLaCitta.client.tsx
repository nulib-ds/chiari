import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { mountApplication, type ApplicationHandle } from './suonare-la-citta/mount-app';
import { colorMap } from './suonare-la-citta/sonic-objects';
import {
  addressFor,
  cleanNote,
  cleanTitle,
  dated,
  decodeScene,
  MAX_SHARED_OBJECTS,
  NO_WORDS,
  NOTE_MAX,
  sceneAskedFor,
  TITLE_MAX,
  today,
  withWords,
  wordsAsked,
  writeAddress,
  type Words,
} from './suonare-la-citta/share';
import { ICONS, iconCursor } from './suonare-la-citta/icons';
import type { SceneItem } from './suonare-la-citta/types';
import type { EditMenuInfo, HoverLabelInfo } from './suonare-la-citta/app';

/*
 * Suonare la città. Its bar, its Share dialog, the note a shared scene brings and the
 * tip that says how to play are La Strada's (LaStrada.client.tsx), drawn with its
 * classes (app/styles/la-strada.css): the bar, sticky over the canvas, with the
 * work's credit and the tools at the row's end; Share, a dialog for a title and a
 * note, both optional, then the link they make, and Copy; the note, on a slip of
 * paper over the exhibit, for whoever opens a link someone shared; and the tip, over
 * the canvas each time the page opens on no scene, until Start or its × closes it.
 */

/** The words the exhibit prints, in the page's language. Italian, where La Strada has them, as its Italian page gives them. */
const LABELS = {
  en: {
    by: 'by',
    photo: 'Photograph',
    photoSource: 'Public domain, via Wikimedia Commons',
    tools: 'Sonic object tools',
    clear: 'Clear',
    clearTitle: 'Clear all sonic objects from the scene.',
    play: 'Play',
    playTitle: 'Resume audio playback.',
    pause: 'Pause',
    pauseTitle: 'Pause audio playback.',
    share: 'Share',
    shareTitle: 'Share a link to the scene as it stands',
    linkCopied: 'Link copied',
    sceneFull: 'Every sound is on the photo',
    shareHeading: 'Share your creation',
    titleLabel: 'Title (optional)',
    noteLabel: 'Note (optional)',
    shareHint: 'Add optional title and note.',
    truncated: `Only the first ${MAX_SHARED_OBJECTS} objects fit in the link.`,
    linkLabel: 'Link to share',
    cancel: 'Cancel',
    copy: 'Copy',
    sharedNote: 'Shared note',
    dateLocale: 'en-US',
    dismissNote: 'Dismiss the shared note',
    howTo: 'How to play',
    add: 'Click the photo to add a sound.',
    move: 'Drag a sound: up is louder, right is faster.',
    remove: 'Click a sound to recolor or delete it.',
    start: 'Start',
    dismissTip: 'Dismiss tip',
    edit: 'Edit',
    closeMenu: 'Close menu',
    color: 'Color',
    colors: { b: 'Blue', g: 'Green', y: 'Yellow', p: 'Pink' } as Record<string, string>,
    delete: 'Delete',
  },
  it: {
    by: 'di',
    photo: 'Fotografia',
    photoSource: 'pubblico dominio, da Wikimedia Commons',
    tools: 'Strumenti degli oggetti sonori',
    clear: 'Svuota',
    clearTitle: 'Togli tutti gli oggetti sonori dalla scena.',
    play: 'Riproduci',
    playTitle: 'Riprendi la riproduzione.',
    pause: 'Pausa',
    pauseTitle: 'Metti in pausa la riproduzione.',
    share: 'Condividi',
    shareTitle: "Condividi un link alla scena così com'è",
    linkCopied: 'Link copiato',
    sceneFull: 'Tutti i suoni sono sulla foto',
    shareHeading: 'Condividi la tua creazione',
    titleLabel: 'Titolo (facoltativo)',
    noteLabel: 'Nota (facoltativa)',
    shareHint: 'Aggiungi, se vuoi, un titolo e una nota.',
    truncated: `Nel link entrano solo i primi ${MAX_SHARED_OBJECTS} oggetti.`,
    linkLabel: 'Link da condividere',
    cancel: 'Annulla',
    copy: 'Copia',
    sharedNote: 'Nota condivisa',
    dateLocale: 'it-IT',
    dismissNote: 'Chiudi la nota condivisa',
    howTo: 'Come si gioca',
    add: 'Clicca sulla foto per aggiungere un suono.',
    move: 'Trascina un suono: in alto è più forte, a destra più veloce.',
    remove: 'Clicca su un suono per cambiarne il colore o eliminarlo.',
    start: 'Inizia',
    dismissTip: 'Chiudi il suggerimento',
    edit: 'Modifica',
    closeMenu: 'Chiudi il menu',
    color: 'Colore',
    colors: { b: 'Blu', g: 'Verde', y: 'Giallo', p: 'Rosa' } as Record<string, string>,
    delete: 'Elimina',
  },
};
type Labels = typeof LABELS.en;

/** The photograph under the canvas, and where it comes from. */
const PHOTO = 'https://commons.wikimedia.org/wiki/File:Florens_-_KMB_-_16001000114324.jpg';

/** The page's language, as Canopy sets it on <html> for each locale. */
const pageLabels = (): Labels =>
  typeof document !== 'undefined' && document.documentElement.lang.startsWith('it') ? LABELS.it : LABELS.en;

// Same geometry as the Pixi container, so pixel coordinates reported by the
// app (relative to the container) can be used as-is by the overlay.
const fullBleedStyle: React.CSSProperties = {
  position: 'absolute',
  width: '100vw',
  marginLeft: 'calc(50% - 50vw)',
  inset: 0,
};

/** How long the address waits after the scene's last change before it is written, as La Strada's does. */
const ADDRESS_MS = 250;

/**
 * The scene the page was opened on: the objects in `?scene=`, or none. `asked` says
 * whether the address had a code at all, so one that is not a scene can be dropped.
 */
function sceneOpened(): { asked: boolean; scene: SceneItem[] } {
  if (typeof window === 'undefined') return { asked: false, scene: [] };
  const code = sceneAskedFor(window.location.search);
  return { asked: code !== null, scene: decodeScene(code) ?? [] };
}

const EDGE_MARGIN = 8;
const ANCHOR_GAP = 6;

const COLOR_KEYS = Object.keys(colorMap);

/** colorMap values may be 0xRRGGBB numbers or CSS strings; the swatches need CSS. */
function toCssColor(value: unknown): string {
  return typeof value === 'number' ? `#${value.toString(16).padStart(6, '0')}` : String(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}

// The hover label and the edit menu sit over the photograph, so they are white on
// black, readable over any part of it. What stands over the page instead (the
// dialog, the note, the tip) is La Strada's, in ink on paper.
const overlayCss = `
.slc-box {
  background: #000;
  color: #fff;
  font-family: 'Courier Prime', ui-monospace, monospace;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.3;
  border-radius: 3px;
}
.slc-hover-label {
  position: absolute;
  padding: 4px 8px;
  white-space: nowrap;
  transform: translate(-50%, -100%);
  pointer-events: none;
}
.slc-menu {
  position: absolute;
  min-width: 200px;
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  pointer-events: auto;
  z-index: 10;
}
.slc-menu:focus { outline: none; }
.slc-menu__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
/* The sound's name as it is written, not in the capitals the site's headings take. */
.slc-menu__title { margin: 0; font-size: inherit; font-weight: inherit; color: #fff; text-transform: none; letter-spacing: normal; }
/* The colors, then Delete at the row's end. */
.slc-menu__row { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.slc-menu__colors {
  display: flex;
  gap: 10px;
  margin: 0;
  padding: 0;
  border: 0;
}
.slc-swatch { position: relative; display: inline-block; cursor: pointer; }
.slc-swatch input {
  position: absolute;
  inset: 0;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}
.slc-swatch__chip {
  display: block;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  box-sizing: border-box;
  border: 2px solid #000;
  box-shadow: 0 0 0 1px #777;
}
.slc-swatch input:checked + .slc-swatch__chip { box-shadow: 0 0 0 2px #fff; }
.slc-swatch input:focus-visible + .slc-swatch__chip { outline: 2px solid #fff; outline-offset: 3px; }
.slc-menu__button {
  font: inherit;
  color: inherit;
  background: transparent;
  border: 1px solid #fff;
  border-radius: 3px;
  padding: 4px 10px;
  cursor: pointer;
}
.slc-menu__button:hover { background: #fff; color: #000; }
.slc-menu__button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.slc-menu__close { padding: 0 8px; line-height: 1.2; }
/* Delete: the bin alone, 32px square, more than the 24px a target needs (WCAG 2.5.8);
 * its name is said to a screen reader and shown under the pointer. The pointer
 * wears the bin over it, and over Clear. */
.slc-menu__delete { display: grid; place-items: center; width: 32px; height: 32px; padding: 0; cursor: ${iconCursor('remove')}; }
.slc-menu__delete svg { width: 20px; height: 20px; fill: currentColor; }
.slc-bar .slc-clear:not(:disabled) { cursor: ${iconCursor('remove')}; }
.slc-start {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 20px;
  font-size: 20px;
  border: 2px solid #fff;
  cursor: pointer;
  pointer-events: auto;
  z-index: 5;
}
.slc-start:hover { text-decoration: underline; }
/* A white ring in a black band, seen over light and dark parts of the photo alike. */
.slc-start:focus-visible { outline: 2px solid #fff; outline-offset: 2px; box-shadow: 0 0 0 6px #000; }
/* While the tip is up the photograph is veiled in the page's paper and takes no
 * presses, as La Strada's sheet is held under its tip. */
.slc-veil {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--fx-paper) 55%, transparent);
  pointer-events: auto;
  z-index: 4;
}
/* The tip across the canvas's head, where it is seen as the canvas comes into view,
 * not over one action as La Strada's is: each step on a line of its own where the
 * window has room. */
.slc-tip.fx-strada__tip {
  left: 50%;
  top: max(4rem, 12%);
  translate: -50% 0;
  max-width: min(36rem, calc(100vw - 2rem));
  z-index: 6;
  pointer-events: auto;
  box-shadow: 0 6px 16px rgb(0 0 0 / 0.14);
}
.slc-tip__steps { margin: 0.25rem 0; padding: 0; list-style: none; display: grid; gap: 0.35rem; }
.slc-tip__steps li { display: flex; align-items: center; gap: 0.6rem; margin: 0; }
.slc-tip__steps svg { flex: none; width: 1.25rem; height: 1.25rem; fill: currentColor; }
.slc-bar .fx-strada__tools { justify-content: flex-end; }
`;

export default function SuonareLaCitta() {
  const containerRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  const shareDialog = useRef<HTMLDialogElement>(null);
  const shareButton = useRef<HTMLButtonElement>(null);
  const shareField = useRef<HTMLInputElement>(null);
  const appRef = useRef<ApplicationHandle | null>(null);
  const [text] = useState(pageLabels);
  // The scene from the link, read once, before anything is placed and the address
  // starts to follow the scene.
  const [opened] = useState(sceneOpened);
  // Whether sound is going out. Until the first press it is not: browsers start audio
  // only from one, unless the visitor has let the site play sound.
  const [audible, setAudible] = useState(false);
  // A shared scene, until it is first heard, offers Play over the canvas.
  const [unheard, setUnheard] = useState(opened.scene.length > 0);
  // The tip, each time the page opens on no scene, until Start or its × closes it.
  // Not on a scene someone shared: that is there to hear, as La Strada's is.
  const [tip, setTip] = useState(opened.scene.length === 0);
  const addressTimer = useRef<number | undefined>(undefined);
  // The words left with the scene, a title and a note, both optional, and the day
  // they were shared: from the page's address, and from whoever shares it here.
  // Shown, as the shared note, only as they came with the address: to whoever opens a
  // link someone shared, not to the one who has just shared it.
  const [words, setWords] = useState<Words>(() =>
    typeof window === 'undefined' ? NO_WORDS : wordsAsked(window.location.search),
  );
  const wordsRef = useRef(words);
  wordsRef.current = words;
  const [received, setReceived] = useState(true);
  // What the Share dialog holds while it is open: the scene as it was when Share was
  // pressed, the words typed, and the link to copy by hand where there is no clipboard.
  const [shared, setShared] = useState<SceneItem[]>([]);
  const [draft, setDraft] = useState<Words>(NO_WORDS);
  const [byHand, setByHand] = useState<string | null>(null);
  // A notice, such as the link copied, for a moment.
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);
  // Both are driven by the Pixi app; null means "not shown".
  const [hoverLabel, setHoverLabel] = useState<HoverLabelInfo | null>(null);
  const [menu, setMenu] = useState<EditMenuInfo | null>(null);
  // Where the edit menu sits, in overlay pixels; null until it has been measured.
  const [menuPos, setMenuPos] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    // A code in the address that is not a scene opens the page blank, and leaves
    // the address, as La Strada does with a variation that is not its score's.
    if (opened.asked && opened.scene.length === 0) {
      writeAddress(addressFor([], window.location.href, wordsRef.current).url);
    }

    // The address is always a link to the scene as it stands, and its words, written
    // a moment after each change, so a reload keeps the scene.
    const followScene = (): void => {
      window.clearTimeout(addressTimer.current);
      addressTimer.current = window.setTimeout(() => {
        const scene = appRef.current?.getScene();
        if (scene) writeAddress(addressFor(scene, window.location.href, wordsRef.current).url);
      }, ADDRESS_MS);
    };

    // The app places the shared scene itself once the canvas is sized and the
    // assets are loaded, and starts its sound.
    const app = mountApplication(
      element,
      {
        showHoverLabel: setHoverLabel,
        hideHoverLabel: () => setHoverLabel(null),
        openMenu: setMenu,
        closeMenu: () => setMenu(null),
        sceneChanged: followScene,
        sceneFull: () => say(text.sceneFull),
      },
      {
        initialScene: opened.scene,
        onAudibleChange: (next) => {
          setAudible(next);
          if (next) setUnheard(false);
        },
      },
    );
    appRef.current = app;

    return () => {
      window.clearTimeout(addressTimer.current);
      window.clearTimeout(noticeTimer.current);
      appRef.current = null;
      app.dispose();
    };
  }, [opened]);

  /** A notice under the bar for a moment, said to a screen reader too. */
  function say(words: string): void {
    window.clearTimeout(noticeTimer.current);
    setNotice(words);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2000);
  }

  /** Focus on the bar's first control, for what closed from the keyboard and would leave focus on nothing. */
  const focusTools = () => toolsRef.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus();

  /**
   * The tip, closed by Start or its ×. Start also starts the sound, as a press may,
   * so the first object put down is heard at once.
   */
  const closeTip = (keyed: boolean, start: boolean) => {
    setTip(false);
    if (start) appRef.current?.play();
    if (keyed) window.setTimeout(focusTools);
  };

  /**
   * Share opens a dialog first, for a title and a note to leave with the scene, both
   * optional and both empty each time it opens, over the link they make with it, shown
   * as it will be copied. Copy puts them in the page's address with the scene, copies
   * that link, closes the dialog, and the bar says so.
   */
  const openShare = () => {
    if (tip) return;
    setShared(appRef.current?.getScene() ?? []);
    setDraft(NO_WORDS);
    setByHand(null);
    shareDialog.current?.showModal();
  };

  const draftWords = (): Words => ({ title: cleanTitle(draft.title), note: cleanNote(draft.note) });
  const sharing = typeof window === 'undefined' ? null : addressFor(shared, window.location.href, draftWords());

  const copyShare = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // With the day it is shared, which whoever opens the link sees over the words; the
    // dialog's link, shown as it is made, leaves it out.
    const left = { ...draftWords(), date: today() };
    setWords(left);
    wordsRef.current = left;
    setReceived(false);
    window.clearTimeout(addressTimer.current);
    const { url } = addressFor(shared, window.location.href, left);
    writeAddress(url);
    try {
      // Straight from the press, with no wait before it, as a browser asks.
      await navigator.clipboard.writeText(url);
    } catch {
      // No clipboard here: the dialog stays, its link selected, to copy by hand.
      setByHand(url);
      if (shareField.current) shareField.current.value = url;
      shareField.current?.focus();
      shareField.current?.select();
      return;
    }
    shareDialog.current?.close();
    say(text.linkCopied);
  };

  /**
   * The words left with a scene, dismissed: off the page and off its address, so a
   * reload does not bring them back and a share of the scene starts with none.
   */
  const dismissWords = (keyed: boolean) => {
    setWords(NO_WORDS);
    wordsRef.current = NO_WORDS;
    const url = new URL(window.location.href);
    withWords(url.searchParams, NO_WORDS);
    writeAddress(url.href);
    if (keyed) focusTools();
  };

  // Place the menu under its object (above it when there's no room below), kept
  // inside the canvas. Runs before paint, so the menu never flashes at (0, 0).
  useLayoutEffect(() => {
    const menuEl = menuRef.current;
    const overlayEl = overlayRef.current;
    if (!menu || !menuEl || !overlayEl) {
      setMenuPos(null);
      return;
    }
    const { offsetWidth: width, offsetHeight: height } = menuEl;
    const { clientWidth, clientHeight } = overlayEl;

    const left = clamp(menu.x - width / 2, EDGE_MARGIN, Math.max(EDGE_MARGIN, clientWidth - width - EDGE_MARGIN));
    const below = menu.bottom + ANCHOR_GAP;
    const above = menu.top - ANCHOR_GAP - height;
    const preferred = below + height + EDGE_MARGIN <= clientHeight || above < EDGE_MARGIN ? below : above;
    const top = clamp(preferred, EDGE_MARGIN, Math.max(EDGE_MARGIN, clientHeight - height - EDGE_MARGIN));

    setMenuPos((prev) => (prev && prev.left === left && prev.top === top ? prev : { left, top }));
  }, [menu?.id, menu?.x, menu?.top, menu?.bottom]);

  // Move keyboard focus into the menu when it opens for a (different) object.
  const menuId = menu?.id;
  useEffect(() => {
    if (menuId !== undefined) menuRef.current?.focus({ preventScroll: true });
  }, [menuId]);

  function togglePlaying(): void {
    if (audible) appRef.current?.pause();
    else appRef.current?.play();
  }

  return (
    <div
      className="slc"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && tip) closeTip(true, false);
      }}
    >
      {/* Nerd Fonts official webfont stylesheet, for browsers without local fonts. */}
      <link rel="stylesheet" href="https://www.nerdfonts.com/assets/css/webfont.css" />
      <style>{overlayCss}</style>

      {/* The note whoever shared this scene left with it, from the page's address: a
          title, a note, or both, and the day, on a slip of paper first in the exhibit,
          as La Strada's is. Named Shared note for a screen reader. Its cross comes
          after the words, so they are read first. */}
      {received && (words.title || words.note) && (
        <aside className="fx-strada__words" aria-labelledby="slc-words">
          <p id="slc-words" className="sr-only">
            {text.sharedNote}
          </p>
          <div className="fx-strada__words-body">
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

      {/* The bar, as La Strada's: the work's credit, then the tools at the row's end,
          staying at the window's top as the canvas scrolls under it. A notice, such as
          the link copied, stands for a moment just under it. Held by the tip, the
          tools are disabled. */}
      <div className="fx-strada__bar slc-bar">
        <p className="fx-strada__credit">
          “Suonare la città” {text.by} Giuseppe Chiari. {text.photo}: <a href={PHOTO}>Berit Wallenberg</a>,{' '}
          {text.photoSource}.
        </p>
        <div ref={toolsRef} role="toolbar" className="fx-strada__tools" aria-label={text.tools}>
          <div className="fx-strada__compare" role="group">
            <button
              type="button"
              className="fx-strada__segment slc-clear"
              title={text.clearTitle}
              disabled={tip}
              onClick={() => appRef.current?.clear()}
            >
              <i className="nf nf-fa-trash" aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }} /> {text.clear}
            </button>
          </div>
          <div className="fx-strada__compare" role="group">
            <button
              type="button"
              className="fx-strada__segment"
              title={audible ? text.pauseTitle : text.playTitle}
              disabled={tip}
              onClick={togglePlaying}
            >
              <i className="nf nf-md-play_pause" aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }} />{' '}
              {audible ? text.pause : text.play}
            </button>
          </div>
          <div className="fx-strada__compare" role="group">
            <button
              ref={shareButton}
              type="button"
              className="fx-strada__segment"
              title={text.shareTitle}
              disabled={tip}
              onClick={openShare}
            >
              <i className="nf nf-oct-share" aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }} /> {text.share}
            </button>
          </div>
          {notice && (
            <p className="fx-strada__caption" aria-hidden="true">
              {notice}
            </p>
          )}
        </div>
        {/* The notice above is for the eye; a screen reader is told it here. */}
        <p className="sr-only" aria-live="polite">
          {notice ?? ''}
        </p>
      </div>

      <section
        style={{
          position: 'relative',
          // Break out of parent columns' allowed width.
          width: '100%',
          // Default aspect ratio, will be overridden by app.
          aspectRatio: '1 / 1',
        }}
      >
        {/* Main app container. */}
        <div ref={containerRef} style={fullBleedStyle} />

        {/* HTML overlay: same box as the container, so it never blocks the canvas except where a child opts in. */}
        <div ref={overlayRef} style={{ ...fullBleedStyle, pointerEvents: 'none' }}>
          {/* The tip, each time the page opens on no scene: how to play, in three lines,
              over the photograph veiled in paper, until Start or its × closes it, or
              Escape. A screen reader reads it as a note named How to play. */}
          {tip && (
            <>
              <div className="slc-veil" aria-hidden="true" />
              <div className="fx-strada__tip slc-tip" role="note" aria-label={text.howTo}>
                <div className="fx-strada__tip-body">
                  <ul className="slc-tip__steps">
                    {(['add', 'move', 'remove'] as const).map((step) => (
                      <li key={step}>
                        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                          <path d={ICONS[step]} />
                        </svg>
                        {text[step]}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    className="fx-strada__button fx-strada__tip-start"
                    onClick={(e) => closeTip(e.detail === 0, true)}
                  >
                    {text.start}
                  </button>
                </div>
                <button
                  type="button"
                  className="fx-strada__tip-close"
                  aria-label={text.dismissTip}
                  title={text.dismissTip}
                  onClick={(e) => closeTip(e.detail === 0, false)}
                >
                  <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                    <path d="M4 4l8 8M12 4l-8 8" />
                  </svg>
                </button>
              </div>
            </>
          )}

          {/* A shared scene opens silent where the browser holds its sound until a
              press: Play over the canvas, until it is first heard. */}
          {unheard && !audible && (
            <button type="button" className="slc-box slc-start" onClick={() => appRef.current?.play()}>
              <i className="nf nf-md-play" aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }} /> {text.play}
            </button>
          )}

          {/* Hover label: black box, white text, shown above the hovered object. */}
          {hoverLabel && (
            <div
              className="slc-box slc-hover-label"
              role="tooltip"
              style={{
                left: hoverLabel.x,
                // Never leaves the top of the canvas.
                top: Math.max(hoverLabel.top - ANCHOR_GAP, 36),
              }}
            >
              {hoverLabel.label}
            </div>
          )}

          {/* Edit object menu: opens on click, replaces the old click-to-delete. */}
          {menu && (
            <div
              ref={menuRef}
              className="slc-box slc-menu"
              role="dialog"
              aria-label={`${text.edit} ${menu.label}`}
              tabIndex={-1}
              style={{
                left: menuPos?.left ?? 0,
                top: menuPos?.top ?? 0,
                visibility: menuPos ? 'visible' : 'hidden',
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') appRef.current?.closeMenu();
              }}
            >
              <div className="slc-menu__header">
                <h2 className="slc-menu__title">{menu.label}</h2>
                <button
                  type="button"
                  className="slc-menu__button slc-menu__close"
                  aria-label={text.closeMenu}
                  title={text.closeMenu}
                  onClick={() => appRef.current?.closeMenu()}
                >
                  ×
                </button>
              </div>

              <div className="slc-menu__row">
                {/* Named Color for a screen reader; the swatches say it to the eye. */}
                <fieldset className="slc-menu__colors" aria-label={text.color}>
                  {COLOR_KEYS.map((key) => (
                    <label key={key} className="slc-swatch" title={text.colors[key] ?? key}>
                      <input
                        type="radio"
                        name="sonic-object-color"
                        value={key}
                        checked={menu.colorKey === key}
                        onChange={() => appRef.current?.setSelectedColor(key)}
                      />
                      <span
                        className="slc-swatch__chip"
                        style={{ background: toCssColor((colorMap as Record<string, unknown>)[key]) }}
                      />
                      <span className="sr-only">{text.colors[key] ?? key}</span>
                    </label>
                  ))}
                </fieldset>

                <button
                  type="button"
                  className="slc-menu__button slc-menu__delete"
                  aria-label={text.delete}
                  title={text.delete}
                  onClick={() => appRef.current?.deleteSelected()}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path d={ICONS.remove} />
                  </svg>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Share's dialog, as La Strada's: a title and a note to leave with the scene,
          both optional, then the link they make with it, as it will be copied, and
          Copy. A modal dialog: the keys stay in it, and Escape or Cancel closes it with
          nothing copied and nothing changed. */}
      <dialog
        ref={shareDialog}
        className="fx-strada__dialog"
        aria-labelledby="slc-share"
        // Closed, by Escape, Cancel or copying, focus goes back to Share, which a press
        // does not always give it (Safari's does not).
        onClose={() => shareButton.current?.focus()}
      >
        <form onSubmit={copyShare}>
          <h2 id="slc-share" className="fx-strada__dialog-heading">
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
                setDraft((was) => ({ ...was, title: e.target.value }));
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
                setDraft((was) => ({ ...was, note: e.target.value }));
              }}
            />
          </label>
          <p className="fx-strada__dialog-hint">
            {text.shareHint}
            {sharing?.truncated ? ` ${text.truncated}` : ''}
          </p>
          {/* The link as Copy will copy it, remade as the words are typed: read only,
              and selected whole when reached, to copy by hand as well. */}
          <input
            ref={shareField}
            className="fx-strada__link"
            type="text"
            readOnly
            spellCheck={false}
            aria-label={text.linkLabel}
            value={byHand ?? sharing?.url ?? ''}
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => e.currentTarget.select()}
          />
          <div className="fx-strada__dialog-actions">
            <button
              type="button"
              className="fx-strada__button fx-strada__button--quiet"
              onClick={() => shareDialog.current?.close()}
            >
              {text.cancel}
            </button>
            <button type="submit" className="fx-strada__button">
              {text.copy}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
