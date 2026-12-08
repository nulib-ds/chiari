import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { mountApplication, type ApplicationHandle } from './suonare-la-citta/mount-app';
import { colorMap } from './suonare-la-citta/sonic-objects';
import { addressFor, decodeScene, sceneAskedFor, writeAddress } from './suonare-la-citta/share';
import type { SceneItem } from './suonare-la-citta/types';
import type { EditMenuInfo, HoverLabelInfo } from './suonare-la-citta/app';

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

//TODO This can be moved to utilize tailwind definitions
// To adhere to the "Black Background with white text" guidelines, I couldn't reuse fx-strada__dialog styles. Feel free to get rid of overlayCss in place of prod-ready tailwind definitions.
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
.slc-menu__title { margin: 0; font-size: inherit; font-weight: inherit; color: #fff; }
.slc-menu__colors {
  display: flex;
  gap: 10px;
  margin: 0;
  padding: 0;
  border: 0;
}
.slc-menu__legend { padding: 0; margin-bottom: 6px; font-size: 14px; font-weight: 400; }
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
.slc-share {
  color: #fff;
  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  width: min(480px, calc(100% - 32px));
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  pointer-events: auto;
  z-index: 10;
}
.slc-share:focus { outline: none; }
.slc-share__row { display: flex; gap: 8px; }
.slc-share__url {
  flex: 1;
  min-width: 0;
  font: inherit;
  font-size: 14px;
  color: #fff;
  background: #111;
  border: 1px solid #777;
  border-radius: 3px;
  padding: 4px 8px;
}
.slc-share__url:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.slc-share__status { margin: 0; font-size: 14px; font-weight: 400; color: inherit; }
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
`;

interface ShareDialogState {
  /** The shareable link, or null when there was nothing to share. */
  url: string | null;
  /** Whether the link was copied to the clipboard automatically. */
  copied: boolean;
  /** Whether some objects were left out to keep the link short. */
  truncated: boolean;
}

export default function SuonareLaCitta() {
  const containerRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const shareDialogRef = useRef<HTMLDivElement>(null);
  const shareInputRef = useRef<HTMLInputElement>(null);
  const appRef = useRef<ApplicationHandle | null>(null);
  // The scene from the link, read once, before anything is placed and the address
  // starts to follow the scene.
  const [opened] = useState(sceneOpened);
  // Whether sound is going out. Until the first press it is not: browsers start audio
  // only from one, unless the visitor has let the site play sound.
  const [audible, setAudible] = useState(false);
  // A shared scene, until it is first heard, offers Play over the canvas.
  const [unheard, setUnheard] = useState(opened.scene.length > 0);
  const addressTimer = useRef<number | undefined>(undefined);
  // Both are driven by the Pixi app; null means "not shown".
  const [hoverLabel, setHoverLabel] = useState<HoverLabelInfo | null>(null);
  const [menu, setMenu] = useState<EditMenuInfo | null>(null);
  // Where the edit menu sits, in overlay pixels; null until it has been measured.
  const [menuPos, setMenuPos] = useState<{ left: number; top: number } | null>(null);
  // null means the share dialog is closed.
  const [share, setShare] = useState<ShareDialogState | null>(null);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    // A code in the address that is not a scene opens the page blank, and leaves
    // the address, as La Strada does with a variation that is not its score's.
    if (opened.asked && opened.scene.length === 0) writeAddress(addressFor([], window.location.href).url);

    // The address is always a link to the scene as it stands, written a moment after
    // each change, so a reload keeps the scene and Share only has to copy it.
    const followScene = (): void => {
      window.clearTimeout(addressTimer.current);
      addressTimer.current = window.setTimeout(() => {
        const scene = appRef.current?.getScene();
        if (scene) writeAddress(addressFor(scene, window.location.href).url);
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
      appRef.current = null;
      app.dispose();
    };
  }, [opened]);

  /** Write the scene into the address now, copy that link, and show it in the share dialog. */
  async function shareScene(): Promise<void> {
    const scene = appRef.current?.getScene() ?? [];
    if (scene.length === 0) {
      setShare({ url: null, copied: false, truncated: false });
      return;
    }
    window.clearTimeout(addressTimer.current);
    const { url, truncated } = addressFor(scene, window.location.href);
    writeAddress(url);
    let copied = false;
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch {
      // Clipboard can be unavailable (insecure context, denied permission);
      // the dialog still shows the link for manual copying.
    }
    setShare({ url, copied, truncated });
  }

  // Select the link when the dialog opens so it can be copied immediately.
  const shareOpen = share !== null;
  useEffect(() => {
    if (!shareOpen) return;
    if (shareInputRef.current) {
      shareInputRef.current.focus({ preventScroll: true });
      shareInputRef.current.select();
    } else {
      shareDialogRef.current?.focus({ preventScroll: true });
    }
  }, [shareOpen]);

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

  // Construct toolbar

  return (
    <section
      style={{
        position: 'relative',
        // Break out of parent columns' allowed width.
        width: '100%',
        // Default aspect ratio, will be overridden by app.
        aspectRatio: '1 / 1',
      }}>
      {/* Nerd Fonts official webfont stylesheet, for browsers without local fonts. */}
      <link rel="stylesheet" href="https://www.nerdfonts.com/assets/css/webfont.css" />
      <style>{overlayCss}</style>
      {/* Main app container. */}
      <div ref={containerRef} style={fullBleedStyle} />

      {/* HTML overlay: same box as the container, so it never blocks the canvas except where a child opts in. */}
      <div ref={overlayRef} style={{ ...fullBleedStyle, pointerEvents: 'none' }}>
        {/* A shared scene opens silent where the browser holds its sound until a
            press: Play over the canvas, until it is first heard. */}
        {unheard && !audible && (
          <button type="button" className="slc-box slc-start" onClick={() => appRef.current?.play()}>
            <i className="nf nf-md-play" aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }} /> Play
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
            aria-label={`Edit ${menu.label}`}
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
                aria-label="Close menu"
                title="Close menu"
                onClick={() => appRef.current?.closeMenu()}
              >
                ×
              </button>
            </div>

            <fieldset className="slc-menu__colors">
              <legend className="slc-menu__legend">Color</legend>
              {COLOR_KEYS.map((key) => (
                <label key={key} className="slc-swatch" title={key}>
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
                  <span
                    style={{
                      position: 'absolute',
                      width: 1,
                      height: 1,
                      overflow: 'hidden',
                      clip: 'rect(0 0 0 0)',
                    }}
                  >
                    {key}
                  </span>
                </label>
              ))}
            </fieldset>

            <button
              type="button"
              className="slc-menu__button"
              onClick={() => appRef.current?.deleteSelected()}
            >
              Delete
            </button>
          </div>
        )}

        {/* Share dialog: shows the link (already copied when the browser allows it). */}
        {share && (
          <div
            ref={shareDialogRef}
            className="slc-box slc-share"
            role="dialog"
            aria-label="Share your creation"
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setShare(null);
            }}
          >
            <div className="slc-menu__header">
              <h2 className="slc-menu__title">Share</h2>
              <button
                type="button"
                className="slc-menu__button slc-menu__close"
                aria-label="Close share dialog"
                title="Close"
                onClick={() => setShare(null)}
              >
                ×
              </button>
            </div>
            {share.url === null ? (
              <p className="slc-share__status" role="status">
                Add some sonic objects first, then share.
              </p>
            ) : (
              <>
                <p className="slc-share__status" role="status">
                  {share.copied ? 'Link copied. ' : 'Copy this link to share your creation. '}
                  {share.truncated ? 'Only the first objects fit in the link.' : ''}
                </p>
                <div className="slc-share__row">
                  <input
                    ref={shareInputRef}
                    className="slc-share__url"
                    type="text"
                    readOnly
                    value={share.url}
                    aria-label="Shareable link"
                    onFocus={(event) => event.currentTarget.select()}
                  />
                  <button
                    type="button"
                    className="slc-menu__button"
                    onClick={() => {
                      const url = share.url;
                      if (!url) return;
                      navigator.clipboard
                        .writeText(url)
                        .then(() => setShare({ ...share, copied: true }))
                        .catch(() => shareInputRef.current?.select());
                    }}
                  >
                    Copy
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Toolbar */}
      <div
        role="toolbar"
        className="fx-strada__tools"
        aria-label="Sonic object tools"
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr auto 1fr',
          alignItems: 'center',
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        {/* Three buttons, each inside its own fx-strada__compare div */}
        <div className="fx-strada__compare" role="group" style={{ justifySelf: 'start' }}>
          <button
            type="button"
            className="fx-strada__segment"
            aria-label="Clear all"
            title="Clear all sonic objects from the scene."
            onClick={() => appRef.current?.clear()}
          >
            <i className="nf nf-fa-trash" aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }} /> Clear
          </button>
        </div>
        <div className="fx-strada__compare" role="group" style={{ justifySelf: 'center' }}>
          <button
            type="button"
            className="fx-strada__segment"
            aria-label={audible ? 'Pause' : 'Play'}
            title={audible ? 'Pause audio playback.' : 'Resume audio playback.'}
            onClick={togglePlaying}
          >
            <i className="nf nf-md-play_pause" aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }} /> {audible ? 'Pause' : 'Play'}
          </button>
        </div>
        <div className="fx-strada__compare" role="group" style={{ justifySelf: 'end' }}>
          <button
            type="button"
            className="fx-strada__segment"
            aria-label="Share"
            title="Share your creation with friends. Opens a dialog to view the shareable link."
            onClick={() => void shareScene()}
          >
            <i className="nf nf-oct-share" aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }} /> Share
          </button>
        </div>
        {/* End three buttons */}
      </div>
      {/* End toolbar */}
    </section>
  );
}
