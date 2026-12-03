import type { Application, BlurFilter, FederatedPointerEvent, SmoothGraphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import { colorizeMark } from './svg';
import type { AudioManager } from './audio';
import type { VirtualSonicObject } from './types';

export interface PixiAppController {
  /** Remove every sonic object (and its audio) from the scene. */
  clear(): void;
  dispose(): void;
}

/**
 * A mutable box the caller passes in and this module fills as soon as the
 * Application exists, so the caller can dispose of it even if cleanup
 * happens before `initializePixiApp`'s own promise has resolved.
 */
export interface PixiAppControllerRef {
  current: PixiAppController | null;
}

export interface InitializePixiAppOptions {
  container: HTMLElement;
  audio: AudioManager;
  // Shared, mutable: new entries may still be pushed onto this by the caller
  // after loading completes, so random picks always see the latest contents.
  sonicObjects: VirtualSonicObject[];
  backgroundImageUrl: string;
  isDisposed: () => boolean;
  controllerRef: PixiAppControllerRef;
  lang: string;
}

/**
 * Creates and wires up the PixiJS side of the exhibit: the Application,
 * stage pointer events (drag, hover, pencil/eraser clicks), the background
 * image, and the per-frame update loop. Asset path resolution and audio
 * setup are handled by the caller (see mount-application.ts).
 */
export async function initializePixiApp(options: InitializePixiAppOptions): Promise<void> {
  const { container, audio, sonicObjects, backgroundImageUrl, isDisposed, controllerRef, lang } = options;
  const { Assets, Application, BlurFilter, SmoothGraphics, Rectangle, Sprite, Text } = await import('pixi.js');

  const app = new Application();
  await app.init({ background: '#fbfbf9', backgroundAlpha: 0, resizeTo: container });

  if (isDisposed()) {
    app.destroy(true, { children: true });
    return;
  }

  let backgroundFitter: BackgroundFitter | null = null;
  // Assigned once the sonic object manager exists, below.
  let clearSonicObjects: () => void = () => {};
  // Register the dispose handle as early as possible: everything from here
  // on is cleaned up correctly even if the caller unmounts mid-setup.
  controllerRef.current = {
    clear(): void {
      clearSonicObjects();
    },
    dispose(): void {
      backgroundFitter?.dispose();
      app.destroy(true, { children: true });
    },
  };

  app.canvas.style.touchAction = 'none';
  container.appendChild(app.canvas);

  const pixiClasses: PixiClasses = { SmoothGraphics, BlurFilter, Text, Rectangle, Sprite };
  const hoverLabel = createHoverLabel(app, pixiClasses);
  // Bind drag to reposition, and click to erase()
  const dragController = createDragController(
    app,
    (target) => hoverLabel.repositionIfHovering(target),
    // A click (press and release without dragging) on a sonic object deletes it.
    (target) => sonicObjectManager.erase(target),
  );
  const sonicObjectManager = createSonicObjectManager(app, pixiClasses, audio, dragController, hoverLabel, lang);
  clearSonicObjects = sonicObjectManager.clear;

  function onStagePointerDown(event: FederatedPointerEvent): void {
    // Sonic objects handle their own pointerdown (drag / click-to-delete).
    // Only a press on empty space, where the stage itself is the target, adds one.
    if (event.target !== app.stage) return;
    if (sonicObjects.length === 0) return;

    const { x, y } = app.stage.toLocal(event.global);
    const randomIndex = Math.floor(Math.random() * sonicObjects.length);
    sonicObjectManager.instantiate(x, y, sonicObjects[randomIndex]);
  }

  app.stage.eventMode = 'static';
  app.stage.hitArea = app.screen;
  app.stage.on('pointerdown', onStagePointerDown);
  app.stage.on('pointerup', dragController.onDragEnd);
  app.stage.on('pointerupoutside', dragController.onDragEnd);

  // Generate background image
  const backgroundTexture = await Assets.load(backgroundImageUrl);
  if (isDisposed()) return;

  backgroundFitter = createBackgroundFitter(app, container, pixiClasses, backgroundTexture, sonicObjectManager.objects);
  backgroundFitter.update();

  if (isDisposed()) return;

  app.ticker.add(() => {
    backgroundFitter?.update();
    audio.updateAudio(app.screen.height, app.screen.width);
  });
}

// ---------------------------------------------------------------------------
// Sub-factories
// ---------------------------------------------------------------------------
// Each of these owns one slice of per-instance mutable state (drag target,
// hover/label state, the set of placed sonic objects, or background sizing)
// instead of that state living as module-level `let`s, which would be
// shared across every mounted instance of the exhibit.

/** The subset of dynamically-imported pixi.js classes the factories below need. */
interface PixiClasses {
  SmoothGraphics: typeof Graphics;
  BlurFilter: typeof BlurFilter;
  Text: typeof Text;
  Rectangle: typeof Rectangle;
  Sprite: typeof Sprite;
}

/** Pointer travel (in screen pixels) before a press on an object counts as a drag, not a click. */
const DRAG_THRESHOLD = 5;

function createDragController(
  app: Application,
  onDragged: (target: SmoothGraphics) => void,
  onClick: (target: SmoothGraphics) => void,
) {
  let dragTarget: SmoothGraphics | null = null;
  let dragging = false;
  let startX = 0;
  let startY = 0;
  // Keeps the object from jumping so its center is under the pointer when grabbed.
  let grabOffsetX = 0;
  let grabOffsetY = 0;

  function onDragMove(event: FederatedPointerEvent): void {
    if (!dragTarget || !dragTarget.parent) return;
    if (!dragging) {
      if (Math.hypot(event.global.x - startX, event.global.y - startY) < DRAG_THRESHOLD) return;
      dragging = true;
    }
    const local = dragTarget.parent.toLocal(event.global);
    dragTarget.position.set(local.x + grabOffsetX, local.y + grabOffsetY);
    onDragged(dragTarget);
  }

  function onDragStart(this: SmoothGraphics, event: FederatedPointerEvent): void {
    if (!this.parent) return;
    dragTarget = this;
    dragging = false;
    startX = event.global.x;
    startY = event.global.y;
    const local = this.parent.toLocal(event.global);
    grabOffsetX = this.x - local.x;
    grabOffsetY = this.y - local.y;
    app.stage.on('pointermove', onDragMove);
  }

  function onDragEnd(): void {
    if (!dragTarget) return;
    const target = dragTarget;
    const wasDrag = dragging;
    dragTarget = null;
    dragging = false;
    app.stage.off('pointermove', onDragMove);
    // Released without moving past the threshold: treat it as a click.
    if (!wasDrag) onClick(target);
  }

  function cancelIfDragging(target: SmoothGraphics): void {
    if (dragTarget !== target) return;
    dragTarget = null;
    dragging = false;
    app.stage.off('pointermove', onDragMove);
  }

  return { onDragStart, onDragEnd, cancelIfDragging };
}

function createHoverLabel(app: Application, { Text, BlurFilter }: Pick<PixiClasses, 'Text' | 'BlurFilter'>) {
  const hoverBlur = new BlurFilter({ strength: 0.75, quality: 4 });
  const defaultBlur = new BlurFilter({ strength: 0.25, quality: 4 });
  const names = new WeakMap<SmoothGraphics, string>();
  let hovered: SmoothGraphics | null = null;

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

  function positionLabel(target: SmoothGraphics): void {
    const box = target.getBounds();
    // Centered above the object, clamped so it never leaves the top of the canvas.
    // nameLabel.position.set(box.x + box.width / 2, Math.max(nameLabel.height + 4, box.y - 6));
    nameLabel.position.set(
      box.x + box.width / 2,
      box.y + box.height / 2
    );
  }

  function hide(): void {
    hovered = null;
    nameLabel.visible = false;
  }

  function registerName(target: SmoothGraphics, name: string): void {
    names.set(target, name);
    console.log(`register name '${name}' for target ${target.toString()}`);
  }

  function onHoverStart(this: SmoothGraphics): void {
    this.filters = [hoverBlur];
    hovered = this;
    nameLabel.text = names.get(this) ?? '';
    nameLabel.visible = true;
    // Re-adding moves the label to the top of the stage, above every object.
    app.stage.addChild(nameLabel);
    positionLabel(this);
  }

  function onHoverEnd(this: SmoothGraphics): void {
    this.filters = [defaultBlur];
    if (hovered === this) hide();
  }

  function releaseIfHovering(target: SmoothGraphics): void {
    if (hovered === target) hide();
  }

  function repositionIfHovering(target: SmoothGraphics): void {
    if (hovered === target) positionLabel(target);
  }

  return { defaultBlur, registerName, onHoverStart, onHoverEnd, releaseIfHovering, repositionIfHovering };
}

function createSonicObjectManager(
  app: Application,
  { SmoothGraphics, Rectangle }: Pick<PixiClasses, 'Graphics' | 'Rectangle'>,
  audio: AudioManager,
  dragController: ReturnType<typeof createDragController>,
  hoverLabel: ReturnType<typeof createHoverLabel>,
  lang: string,
) {
  const graphicsMap = new Set<SmoothGraphics>();

  function instantiate(x: number, y: number, sonicObject: VirtualSonicObject): void {
    console.log(`Instantancing...`);
    const { audioPath, svgContext, color, label_en, label_it } = sonicObject;
    console.log(`Instantiating ${audioPath} at ${x}, ${y} (${color}).`);
    const objInstance = new SmoothGraphics();
    colorizeMark(objInstance, svgContext, color);

    // SmoothGraphics has no `anchor` property: center using its geometry bounds.
    const bounds = objInstance.getLocalBounds();
    objInstance.pivot.set(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    objInstance.position.set(x, y);
    objInstance.scale.set(0.75);
    objInstance.eventMode = 'static';
    objInstance.cursor = 'pointer';
    objInstance.hitArea = new Rectangle(bounds.x, bounds.y, bounds.width, bounds.height);
    objInstance.filters = [hoverLabel.defaultBlur];
    // Use correct label depending on language.
    if (lang === 'it') {
      hoverLabel.registerName(objInstance, label_it);
    } else if (lang === 'en') {
      hoverLabel.registerName(objInstance, label_en);
    } else {
      // Debugging helper; if lang isn't it or en, show the name instead.
      console.warn(`No label for ${lang} - showing ${sonicObject.name} instead.`);
      hoverLabel.registerName(objInstance, sonicObject.name);
    }

    graphicsMap.add(objInstance);
    objInstance.on('pointerdown', dragController.onDragStart, objInstance);
    objInstance.on('pointerenter', hoverLabel.onHoverStart, objInstance);
    objInstance.on('pointerleave', hoverLabel.onHoverEnd, objInstance);
    app.stage.addChild(objInstance);
    audio.attach(objInstance, audioPath);
  }

  function erase(target: SmoothGraphics): void {
    if (!graphicsMap.has(target)) return;
    dragController.cancelIfDragging(target);
    graphicsMap.delete(target);
    audio.remove(target);
    hoverLabel.releaseIfHovering(target);
    target.destroy();
  }

  function clear(): void {
    // Copy first: erase() mutates the set while we iterate.
    for (const target of Array.from(graphicsMap)) erase(target);
  }

  return { instantiate, erase, clear, objects: graphicsMap as ReadonlySet<SmoothGraphics> };
}

type BackgroundFitter = ReturnType<typeof createBackgroundFitter>;

function createBackgroundFitter(
  app: Application,
  container: HTMLElement,
  { Sprite, Text }: Pick<PixiClasses, 'Sprite' | 'Text'>,
  backgroundTexture: Texture,
  sonicObjects: Iterable<SmoothGraphics>,
) {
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
  let resizeObserver: ResizeObserver | null = null;
  // Track abs scale/pos to calculate new relative scale/pos
  let prevScale: number | null = null;
  let prevX = 0;
  let prevY = 0;

  const backgroundMargin = 48;
  // The <section> host; its height follows the image's aspect ratio.
  const host = container.parentElement as HTMLElement;
  let lastFitWidth = -1;

  function fitHeightToBackground(): void {
    const width = container.clientWidth;
    if (width === 0 || width === lastFitWidth) return;
    lastFitWidth = width;

    const scale = (width - backgroundMargin * 2) / backgroundTexture.width;
    host.style.height = `${Math.round(backgroundTexture.height * scale + backgroundMargin * 2)}px`;
    app.resize(); // have Pixi re-read the container size now
  }

  function update(): void {
    if (!resizeObserver) {
      // Set up once (previously a new observer was created on every size change).
      resizeObserver = new ResizeObserver(fitHeightToBackground);
      resizeObserver.observe(container);
    }
    if (app.screen.width === backgroundScreenWidth && app.screen.height === backgroundScreenHeight) return;

    fitHeightToBackground();
    // Read the size after fitting, since app.resize() may have changed it.
    const { width, height } = app.screen;
    console.log(`Updating Background Image to ${width}x${height}`);

    // "Contain" scaling inside the margin: the whole image is visible, aspect ratio preserved.
    const availableWidth = Math.max(0, width - backgroundMargin * 2);
    const availableHeight = Math.max(0, height - backgroundMargin * 2);
    const newScale = Math.min(availableWidth / backgroundTexture.width, availableHeight / backgroundTexture.height);
    const newX = width / 2;
    const newY = height / 2;

    // Maintain sonic object relative pos and scale.
    if (prevScale !== null && prevScale > 0 && newScale > 0) {
      const ratio = newScale / prevScale;
      for (const obj of sonicObjects) {
        obj.position.set((obj.x - prevX) * ratio + newX, (obj.y - prevY) * ratio + newY);
        obj.scale.set(obj.scale.x * ratio, obj.scale.y * ratio);
      }
    }
    if (newScale > 0) {
      prevScale = newScale;
      prevX = newX;
      prevY = newY;
    }

    backgroundSprite.scale.set(newScale);
    backgroundSprite.position.set(newX, newY);
    // Reposition Labels
    volumeLabel.position.set(backgroundMargin / 2, height / 2);
    pitchLabel.position.set(width / 2, height - backgroundMargin / 2);
    app.stage.hitArea = app.screen;
    backgroundScreenWidth = width;
    backgroundScreenHeight = height;
  }

  function dispose(): void {
    resizeObserver?.disconnect();
    resizeObserver = null;
  }

  return { update, dispose };
}
