import React, { useEffect, useRef, useState } from 'react';
import { mountApplication, type ApplicationHandle } from './suonare-la-citta/mount-app';

export default function SuonareLaCitta() {
  const containerRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<ApplicationHandle | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const app = mountApplication(element);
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
      {/* Main app container. */}
      <div ref={containerRef} style={{
        position: 'absolute',
        width: '100vw',
        marginLeft: 'calc(50% - 50vw)',
        inset: 0
      }}
      />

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
