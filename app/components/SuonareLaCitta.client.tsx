import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { mountApplication, type ApplicationHandle } from './suonare-la-citta/mount-app';
import { colorMap } from './suonare-la-citta/sonic-objects';
import type { EditMenuInfo, HoverLabelInfo } from './suonare-la-citta/app';

// Same geometry as the Pixi container, so pixel coordinates reported by the
// app (relative to the container) can be used as-is by the overlay.
const fullBleedStyle: React.CSSProperties = {
  position: 'absolute',
  width: '100vw',
  marginLeft: 'calc(50% - 50vw)',
  inset: 0,
};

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
  color: #fff;
  background: transparent;
  border: 1px solid #fff;
  border-radius: 3px;
  padding: 4px 10px;
  cursor: pointer;
}
.slc-menu__button:hover { background: #fff; color: #000; }
.slc-menu__button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.slc-menu__close { padding: 0 8px; line-height: 1.2; }
`;

export default function SuonareLaCitta() {
  const containerRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<ApplicationHandle | null>(null);
  const [paused, setPaused] = useState(false);
  // Both are driven by the Pixi app; null means "not shown".
  const [hoverLabel, setHoverLabel] = useState<HoverLabelInfo | null>(null);
  const [menu, setMenu] = useState<EditMenuInfo | null>(null);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const app = mountApplication(element, {
      showHoverLabel: setHoverLabel,
      hideHoverLabel: () => setHoverLabel(null),
      openMenu: setMenu,
      closeMenu: () => setMenu(null),
    });
    appRef.current = app;
    return () => {
      appRef.current = null;
      app.dispose();
    };
  }, []);

  // overlay. Runs before paint, so the menu never flashes at the wrong spot.
  useLayoutEffect(() => {
    const el = menuRef.current;
    const overlay = overlayRef.current;
    // Ensure menu, el and overlay exist
    if (!menu || !el || !overlay) return;

    const width = el.offsetWidth;
    const height = el.offsetHeight;
    // Keep the menu within the bounds of the overlay.
    const left = clamp(menu.x - width / 2, EDGE_MARGIN, overlay.clientWidth - width - EDGE_MARGIN);
    let top = menu.bottom + ANCHOR_GAP;
    if (top + height > overlay.clientHeight - EDGE_MARGIN) {
      top = Math.max(EDGE_MARGIN, menu.top - ANCHOR_GAP - height);
    }
    // Move the menu to the screen.
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }, [menu]);

  // Move keyboard focus into the menu when it opens for a (different) object.
  const menuId = menu?.id;
  useEffect(() => {
    if (menuId !== undefined) menuRef.current?.focus({ preventScroll: true });
  }, [menuId]);

  function togglePaused(): void {
    const next = !paused;
    setPaused(next);
    appRef.current?.setPaused(next);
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
        <div className="fx-strada__compare" role="group" style={{ justifySelf:'start'}}>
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
        <div className="fx-strada__compare" role="group" style={{ justifySelf:'center'}}>
          <button
          type="button"
          className="fx-strada__segment"
          aria-label={paused ? 'Play' : 'Pause'}
          aria-pressed={paused}
          title={paused ? 'Resume audio playback.' : 'Pause audio playback.'}
          onClick={togglePaused}
          >
          <i className="nf nf-md-play_pause" aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }} /> {paused ? 'Play' : 'Pause'}
          </button>
        </div>
        <div className="fx-strada__compare" role="group" style={{ justifySelf:'end'}}>
          <button
          type="button"
          className="fx-strada__segment"
          aria-label="Share"
          title="Share your creation"
          onClick={() => console.log("Share")}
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
