import React, { useEffect, useRef, useState } from 'react';
import { mountApplication, type ApplicationHandle } from './suonare-la-citta/mount-app';
import type { ToolMode } from './suonare-la-citta/types';

const toolButtonStyle: React.CSSProperties = {
  display: 'grid',
  placeItems: 'center',
  width: 44,
  height: 44,
  padding: 0,
  borderRadius: 8,
  border: '1px solid rgba(0, 0, 0, 0.2)',
  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15)',
  cursor: 'pointer',
  touchAction: 'manipulation',
};

export default function SuonareLaCitta() {
  const containerRef = useRef<HTMLDivElement>(null);
  const modeRef = useRef<ToolMode>('move');
  const appRef = useRef<ApplicationHandle | null>(null);
  const [mode, setMode] = useState<ToolMode>('move');
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const app = mountApplication(element, () => modeRef.current);
    appRef.current = app;
    return () => {
      appRef.current = null;
      app.dispose();
    };
  }, []);

  function togglePaused(): void {
    const next = !paused;
    setPaused(next);
    appRef.current?.setPaused(next);
  }

  function selectMode(nextMode: ToolMode): void {
    modeRef.current = nextMode;
    setMode(nextMode);
  }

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
      <div ref={containerRef} style={{
        position: 'absolute',
        width: '100vw',
        marginLeft: 'calc(50% - 50vw)',
        inset: 0
      }}
      />

      {/* Position is relative to the app container, not the Pixi scene. */}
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
        <div className="fx-strada__compare" role="group" style={{ justifySelf:'start'}}>
          <button
          type="button"
          className="fx-strada__segment"
          aria-label="Move tool"
          aria-pressed={mode === 'move'}
          title="Move: drag sonic annotations around the canvas"
          onClick={() => selectMode('move')}
          >
          <i className="nf nf-cod-move" aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }} /> Move
          </button>
          <button
            type="button"
            className="fx-strada__segment"
            aria-label="Pencil tool"
            aria-pressed={mode === 'pencil'}
            title="Pencil: click the canvas to add a sonic annotation"
            onClick={() => selectMode('pencil')}
          >
          <i className="nf nf-fa-pencil" aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }} /> Add
          </button>
          <button
            type="button"
            className="fx-strada__segment"
            aria-label="Eraser tool"
            aria-pressed={mode === 'eraser'}
            title="Eraser: click within 10 pixels of a sonic annotation to remove it"
            onClick={() => selectMode('eraser')}
          >
          <i className="nf nf-fa-eraser" aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }} /> Delete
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
      </div>
    </section>
  );
}
