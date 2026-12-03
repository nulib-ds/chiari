import React, { useEffect, useRef, useState } from 'react';
import { mountApplication } from './suonare-la-citta/mount-app';
import type { ToolMode } from './suonare-la-citta/types';

/**
 * The tools' words, in English. A page in another language passes its own
 * through `labels` (see content/it/play/suonare-la-citta/index.mdx). Each
 * button is named by the word it shows, so its name matches what is seen
 * (WCAG 2.5.3); the title says what the tool does.
 */
const LABELS = {
  toolbar: 'Sonic object tools',
  move: 'Move',
  moveTitle: 'Move: drag sonic annotations around the canvas',
  add: 'Add',
  addTitle: 'Add: click the canvas to add a sonic annotation',
  remove: 'Delete',
  removeTitle: 'Delete: click within 10 pixels of a sonic annotation to remove it',
};

export default function SuonareLaCitta({ labels }: { labels?: Partial<typeof LABELS> } = {}) {
  const text = { ...LABELS, ...(labels || {}) };
  const containerRef = useRef<HTMLDivElement>(null);
  const modeRef = useRef<ToolMode>('move');
  const [mode, setMode] = useState<ToolMode>('move');

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    return mountApplication(element, () => modeRef.current);
  }, []);

  function selectMode(nextMode: ToolMode): void {
    modeRef.current = nextMode;
    setMode(nextMode);
  }

  return (
    <section
    style={{
      position: 'relative',
      // Break out of parent columns' allowed width.
      width: '100vw',
      marginLeft: 'calc(50% - 50vw)',
      // Default aspect ratio, will be overridden by app.
      aspectRatio: '1 / 1',
    }}>
      {/* Nerd Fonts official webfont stylesheet, for browsers without local fonts. */}
      <link rel="stylesheet" href="https://www.nerdfonts.com/assets/css/webfont.css" />
      <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />

      {/* Position is relative to the app container, not the Pixi scene. */}
      <div
        role="toolbar"
        className="fx-strada__tools"
        aria-label={text.toolbar}
      >
        <div className="fx-strada__compare" role="group">
          <button
          type="button"
          className="fx-strada__segment"
          aria-pressed={mode === 'move'}
          title={text.moveTitle}
          onClick={() => selectMode('move')}
          >
          <i className="nf nf-cod-move" aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }} /> {text.move}
          </button>
          <button
            type="button"
            className="fx-strada__segment"
            aria-pressed={mode === 'pencil'}
            title={text.addTitle}
            onClick={() => selectMode('pencil')}
          >
          <i className="nf nf-fa-pencil" aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }} /> {text.add}
          </button>
          <button
            type="button"
            className="fx-strada__segment"
            aria-pressed={mode === 'eraser'}
            title={text.removeTitle}
            onClick={() => selectMode('eraser')}
          >
          <i className="nf nf-fa-eraser" aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }} /> {text.remove}
          </button>
        </div>
      </div>
    </section>
  );
}
