import type { Assets, Application, BlurFilter, FederatedPointerEvent, Graphics, GraphicsContext, Text, Texture, Sprite } from 'pixi.js';
import React, { useEffect, useRef, useState } from 'react';
import { withBasePath } from '@nulib/canopy/base-path';
import { createAudioManager, type AudioManager } from './SuonareLaCittaAudio';
import { colorizeMark, loadSafeSvgGraphicsContext, saturatedColor } from './SuonareLaCittaSvg';

// ---------------------------------------------------------------------------
// The exhibit
// ---------------------------------------------------------------------------
// TODO
// Rework ../scripts/glyphs/annotations.py to accept an aspect ratio param.
// Test out effects for making audio sound 'far' away or through a wall at low volume.
// Add background 'circle' to annotations, making it significantly easier to drag.
// Test out visual response to eq.
// Test out tempo instead of pitch.
// Implement title label on SonicObject drag.
// Randomize audio start times.

type ToolMode = 'move' | 'pencil' | 'eraser';

type VirtualSonicObject = {
  name: string;
  audioPath: string;
  svgContext: GraphicsContext;
  color: number;
};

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
    <section style={{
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
        aria-label="Sonic object tools"
        style={{
          position: 'absolute',
          top: 48,
          right: 3,
          zIndex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <button
        type="button"
        aria-label="Move tool"
        aria-pressed={mode === 'move'}
        title="Move: drag sonic annotations around the canvas"
        onClick={() => selectMode('move')}
        style={{
          ...toolButtonStyle,
          background: mode === 'move' ? '#2b405e' : 'rgba(255, 255, 255, 0.93)',
          color: mode === 'move' ? '#fff' : '#2b2d35',
        }}
        >
        <i className="nf nf-cod-move" aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }} />
        </button>
        <button
          type="button"
          aria-label="Pencil tool"
          aria-pressed={mode === 'pencil'}
          title="Pencil: click the canvas to add a sonic annotation"
          onClick={() => selectMode('pencil')}
          style={{
            ...toolButtonStyle,
            background: mode === 'pencil' ? '#2b405e' : 'rgba(255, 255, 255, 0.93)',
            color: mode === 'pencil' ? '#fff' : '#2b2d35',
          }}
        >
          <i className="nf nf-fa-pencil" aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }} />
        </button>
        <button
          type="button"
          aria-label="Eraser tool"
          aria-pressed={mode === 'eraser'}
          title="Eraser: click within 10 pixels of a sonic annotation to remove it"
          onClick={() => selectMode('eraser')}
          style={{
            ...toolButtonStyle,
            background: mode === 'eraser' ? '#2b405e' : 'rgba(255, 255, 255, 0.93)',
            color: mode === 'eraser' ? '#fff' : '#2b2d35',
          }}
        >
          <i className="nf nf-fa-eraser" aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }} />
        </button>
      </div>
    </section>
  );
}

function shuffled<T>(values: readonly T[]): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function mountApplication(container: HTMLElement, getMode: () => ToolMode): () => void {
  let disposed = false;
  let app: Application | null = null;
  let audio: AudioManager | null = null;
  let resizeObserver: ResizeObserver | null = null;

  const unlockAudio = (): void => {
    void audio?.start().catch((error: unknown) => console.error('Unable to start audio:', error));
  };
  // TODO this is a hack, as withBasePath doesn't handle the website root being website.com/chiari well.
  // Determine if withBasePath() returns https://*\/chiari\/*, if so, append "/chairi" to the marksPath and audioFilesPath variable
  const isLiveSite = withBasePath('').endsWith('/chiari');
  const marksPath = isLiveSite ? '/chiari/images/marks/' : '/images/marks/';
  const slcAssetsPath = isLiveSite ? '/chiari/images/slc/' : '/images/slc/';
  const audioFilesPath = isLiveSite ? '/chiari/audio/' : '/suonarelacitta/audio/';
  const colorMap = {
    "b": "#2463E6",
    "g": "#00885A",
    "y": "#FAD000",
    "p": "#E5199A"
  }
  const sonicObjects = [];
  const sonicObjectArray = [
    {
      "audioFile": "airshow",
      "svg": "01",
      "color": "b"
    },
    {
      "audioFile": "beethovencarspeaker",
      "svg": "02",
      "color": "g"
    },
    {
      "audioFile": "birdsbugsplanes",
      "svg": "03",
      "color": "y"
    },
    {
      "audioFile": "churchbellsflorence",
      "svg": "04",
      "color": "p"
    },
    {
      "audioFile": "classicaloutdoors",
      "svg": "05",
      "color": "b"
    },
    {
      "audioFile": "comedyclub",
      "svg": "16", // Would be 06, but that SVG seems messed up.
      "color": "g"
    },
    {
      "audioFile": "construction",
      "svg": "07",
      "color": "y"
    },
    {
      "audioFile": "ctabrownline",
      "svg": "08",
      "color": "p"
    },
    {
      "audioFile": "folkfestival",
      "svg": "09",
      "color": "b"
    },
    {
      "audioFile": "lakemichiganwaves",
      "svg": "10",
      "color": "g"
    },
    {
      "audioFile": "percussion",
      "svg": "11",
      "color": "y"
    },
    {
      "audioFile": "policesirens",
      "svg": "12",
      "color": "b"
    },
    {
      "audioFile": "radioad",
      "svg": "13",
      "color": "g"
    },
    {
      "audioFile": "sirenchicago",
      "svg": "14",
      "color": "y"
    },
    {
      "audioFile": "streetnoises",
      "svg": "15",
      "color": "p"
    },
  ];

  void (async (): Promise<void> => {
    const { Assets, Application, BlurFilter, Graphics, Rectangle, Sprite, Text, Texture } = await import('pixi.js');
    const newApp = new Application();
    await newApp.init({ background: '#acb0be', resizeTo: container });
    const newAudio = await createAudioManager();

    if (disposed) {
      newApp.destroy(true, { children: true });
      newAudio.dispose();
      return;
    }

    app = newApp;
    audio = newAudio;
    app.canvas.style.touchAction = 'none';
    container.appendChild(app.canvas);
    container.addEventListener('pointerdown', unlockAudio, { once: true });

    let dragTarget: Graphics | null = null;
    const contexts = new WeakMap<Graphics, GraphicsContext>();
    const graphicsMap = new Set<Graphics>();

    // Hover effects: blur plus a name label.
    const hoverBlur = new BlurFilter({ strength: 5, quality: 4 });
    const defaultBlur = new BlurFilter({ strength: 0.25, quality: 4 });
    const names = new WeakMap<Graphics, string>();
    let hovered: Graphics | null = null;

    // One shared label, kept on the stage so it isn't scaled, faded or blurred with the object.
    const nameLabel = new Text({
      text: '',
      style: {
        fontFamily: 'Courier Prime',
        fontSize: 16,
        fontWeight: '600',
        fill: 0x2b2d35,
        stroke: { color: 0xffffff, width: 2 },
      },
    });
    nameLabel.anchor.set(0.5, 1);
    nameLabel.eventMode = 'none';
    nameLabel.visible = false;
    app.stage.addChild(nameLabel);

    function positionLabel(target: Graphics): void {
      const box = target.getBounds();
      // Centered above the object, clamped so it never leaves the top of the canvas.
      // nameLabel.position.set(box.x + box.width / 2, Math.max(nameLabel.height + 4, box.y - 6));
      nameLabel.position.set(
        box.x + box.width / 2,
        box.y + box.height / 2
      );
    }

    function hideLabel(): void {
      hovered = null;
      nameLabel.visible = false;
    }

    function onHoverStart(this: Graphics): void {
      this.filters = [hoverBlur];
      hovered = this;
      nameLabel.text = names.get(this) ?? '';
      nameLabel.visible = true;
      // Re-adding moves the label to the top of the stage, above every object.
      app?.stage.addChild(nameLabel);
      positionLabel(this);
    }

    function onHoverEnd(this: Graphics): void {
      this.filters = [defaultBlur];
      if (hovered === this) hideLabel();
    }
    function onDragMove(event: FederatedPointerEvent): void {
      if (!dragTarget || !dragTarget.parent || !app || getMode() !== 'move') return;

      dragTarget.parent.toLocal(event.global, undefined, dragTarget.position);
      // Retain label on drag.
      if (hovered === dragTarget) positionLabel(dragTarget);

      const x = Math.min(1, Math.max(0, dragTarget.x / app.screen.width));
      const y = Math.min(1, Math.max(0, dragTarget.y / app.screen.height));
      const svgContext = contexts.get(dragTarget);

      // Change the actual vector fills/strokes instead of multiplying a tint.
      // if (svgContext) colorizeMark(dragTarget, svgContext, saturatedColor(x * 360));

      //dragTarget.alpha = Math.min(1, Math.max(0.25, 1 - (0.75 * y)));
    }

    function onDragStart(this: Graphics): void {
      if (getMode() !== 'move') return;
      dragTarget = this;
      app?.stage.on('pointermove', onDragMove);
    }

    function onDragEnd(): void {
      if (!dragTarget) return;
      dragTarget = null;
      app?.stage.off('pointermove', onDragMove);
    }

    function instantiateSonicObject(
      x: number,
      y: number,
      sonicObject: VirtualSonicObject,
    ): void {
      console.log(`Instantancing...`);
      const { name, audioPath, svgContext, color } = sonicObject;
      console.log(`Instantiating ${audioPath} at ${x}, ${y} (${color}).`);
      const objInstance = new Graphics();
      colorizeMark(objInstance, svgContext, color);

      // Graphics has no `anchor` property: center using its geometry bounds.
      const bounds = objInstance.getLocalBounds();
      objInstance.pivot.set(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      objInstance.position.set(x, y);
      objInstance.scale.set(0.75);
      objInstance.eventMode = 'static';
      objInstance.cursor = 'pointer';
      objInstance.hitArea = new Rectangle(bounds.x, bounds.y, bounds.width, bounds.height);
      objInstance.filters = [defaultBlur];
      names.set(objInstance, name);

      contexts.set(objInstance, svgContext);
      graphicsMap.add(objInstance);
      objInstance.on('pointerdown', onDragStart, objInstance);
      objInstance.on('pointerenter', onHoverStart, objInstance);
      objInstance.on('pointerleave', onHoverEnd, objInstance);
      app?.stage.addChild(objInstance);
      audio?.attach(objInstance, audioPath);
    }

    function eraseClosestSonicObject(x: number, y: number): void {
      const margin = 10;
      let closest: Graphics | null = null;
      let closestBoundsDistance = Infinity;
      let closestCenterDistance = Infinity;

      for (const sonicObject of graphicsMap) {
        // Test the visible SVG bounds, expanded by +/- 10 screen units.
        const box = sonicObject.getBounds();
        const dx = Math.max(box.x - x, 0, x - (box.x + box.width));
        const dy = Math.max(box.y - y, 0, y - (box.y + box.height));
        if (dx > margin || dy > margin) continue;

        const boundsDistance = dx * dx + dy * dy;
        const centerDistance = (sonicObject.x - x) ** 2 + (sonicObject.y - y) ** 2;
        if (
          boundsDistance < closestBoundsDistance ||
          (boundsDistance === closestBoundsDistance && centerDistance < closestCenterDistance)
        ) {
          closest = sonicObject;
          closestBoundsDistance = boundsDistance;
          closestCenterDistance = centerDistance;
        }
      }

      if (!closest) return;
      if (dragTarget === closest) onDragEnd();
      graphicsMap.delete(closest);
      audio?.remove(closest);
      if (hovered === closest) hideLabel();
      closest.destroy();
    }

    function onStagePointerDown(event: FederatedPointerEvent): void {
      if (!app || getMode() === 'move') return;
      const { x, y } = app.stage.toLocal(event.global);

      if (getMode() === 'pencil') {
        console.log("Pencil click");
        // Generate random index
        const randomIndex = Math.floor(Math.random() * sonicObjects.length);
        console.log(`Picked index ${randomIndex}`);
        // instantiate sonicObject
        instantiateSonicObject(x, y, sonicObjects[randomIndex]);
      } else if (getMode() === 'eraser') {
        console.log("Eraser click");
        eraseClosestSonicObject(x, y);
      }
    }

    app.stage.eventMode = 'static';
    app.stage.hitArea = app.screen;
    app.stage.on('pointerdown', onStagePointerDown);
    app.stage.on('pointerup', onDragEnd);
    app.stage.on('pointerupoutside', onDragEnd);

    // Generate background image
    const backgroundTexture = await Assets.load(withBasePath(`${slcAssetsPath}bg-2.jpg`));
    if (disposed) return;
    const backgroundSprite = new Sprite(backgroundTexture);
    backgroundSprite.anchor.set(0.5);
    backgroundSprite.eventMode = 'none';
    app.stage.addChild(backgroundSprite);
    // Axis labels, centered in the margin around the paper.
    const axisStyle = {
      fontFamily: 'Courier Prime',
      fontSize: 20,
      fontWeight: '600',
      letterSpacing: 2,
      fill: 0x2b2d35,
    } as const;

    const volumeLabel = new Text({ text: '<--volume-->', style: axisStyle });
    volumeLabel.anchor.set(0.5);
    volumeLabel.rotation = -Math.PI / 2; // reads bottom to top
    volumeLabel.eventMode = 'none';
    app.stage.addChild(volumeLabel);

    const pitchLabel = new Text({ text: '<--tempo & pitch-->', style: axisStyle });
    pitchLabel.anchor.set(0.5);
    pitchLabel.eventMode = 'none';
    app.stage.addChild(pitchLabel);

    let backgroundScreenWidth = -1;
    let backgroundScreenHeight = -1;
    function updateBackground(): void {
      if (!app) return;
      const { width, height } = app.screen;
      if (width === backgroundScreenWidth && height === backgroundScreenHeight) return;
      console.log(`Updating Background Image to ${width}x${height}`);

      const backgroundMargin = 48;
      // Make the app's height follow the image's aspect ratio, keeping the width as it is.
      const host = container.parentElement as HTMLElement; // the <section>
      let lastFitWidth = -1;
      function fitHeightToBackground(): void {
        const width = container.clientWidth;
        if (!app || width === 0 || width === lastFitWidth) return;
        lastFitWidth = width;

        const scale = (width - backgroundMargin * 2) / backgroundTexture.width;
        host.style.height = `${Math.round(backgroundTexture.height * scale + backgroundMargin * 2)}px`;
        app.resize(); // have Pixi re-read the container size now
      }
      fitHeightToBackground();

      resizeObserver = new ResizeObserver(fitHeightToBackground);
      resizeObserver.observe(container);
      // "Contain" scaling inside the margin: the whole image is visible, aspect ratio preserved.
      const availableWidth = Math.max(0, width - backgroundMargin * 2);
      const availableHeight = Math.max(0, height - backgroundMargin * 2);
      console.log(backgroundTexture);
      console.log(`backgroundTexture: ${backgroundTexture.width}x${backgroundTexture.height}, available ${availableWidth}x${availableHeight}`);
      backgroundSprite.scale.set(Math.min(availableWidth / backgroundTexture.width, availableHeight / backgroundTexture.height));
      backgroundSprite.position.set(width / 2, height / 2);
      // Reposition Labels
      volumeLabel.position.set(backgroundMargin / 2, height / 2);
      pitchLabel.position.set(width / 2, height - backgroundMargin / 2);
      app.stage.hitArea = app.screen;
      backgroundScreenWidth = width;
      backgroundScreenHeight = height;

      return;
    }
    updateBackground();

    // Fetch and repair malformed point-only paths before PixiJS parses SVG geometry.
    try {
      // For each sonicObject in sonicObjectArr
      sonicObjectArray.forEach(async (sonicObject) => {
        // Fetch the sonicObject's SVG context
        const { svg, audioFile, color } = sonicObject;
        // Get the sonicObject's SVG's path
        const svgPath = withBasePath(`${marksPath}annotate-${svg}.svg`);
        // Load the context
        const svgContext = await loadSafeSvgGraphicsContext(svgPath);
        // Resolve audiofile path
        const audioPath = withBasePath(`${audioFilesPath}${audioFile}.mp3`);
        // Add the entry to sonicObjects
        sonicObjects.push({
          "name": audioFile,
          "audioPath": audioPath,
          "svgContext": svgContext,
          "color": colorMap[color]
        });
      });
      console.log('sonicObjects:', sonicObjects);
    } catch (error) {
      console.error('Unable to load SVG marks:', error);
      return;
    }

    if (disposed) return;

    app.ticker.add(() => {
      updateBackground();
      audio?.updateAudio(app!.screen.height, app!.screen.width);
    });
  })().catch((error) => {
    console.error('Unable to initialize SuonareLaCitta:', error);
  });

  return () => {
    disposed = true;
    container.removeEventListener('pointerdown', unlockAudio);
    audio?.dispose();
    audio = null;
    resizeObserver?.disconnect();
    resizeObserver = null;
    if (app) {
      app.destroy(true, { children: true });
      app = null;
    }
  };
}
