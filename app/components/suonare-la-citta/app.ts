import type { Application, BlurFilter, FederatedPointerEvent, Graphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import { colorizeMark } from './svg';
import type { AudioManager } from './audio';
import type { ToolMode, VirtualSonicObject } from './types';

export interface PixiAppController {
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
  getMode: () => ToolMode;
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
  const { container, getMode, audio, sonicObjects, backgroundImageUrl, isDisposed, controllerRef, lang } = options;
  const { Assets, Application, BlurFilter, Graphics, Rectangle, Sprite, Text } = await import('pixi.js');

  const app = new Application();
  await app.init({ background: '#fbfbf9', backgroundAlpha: 0, resizeTo: container });

  if (isDisposed()) {
    app.destroy(true, { children: true });
    return;
  }

  let backgroundFitter: BackgroundFitter | null = null;
  // Register the dispose handle as early as possible: everything from here
  // on is cleaned up correctly even if the caller unmounts mid-setup.
  controllerRef.current = {
    dispose(): void {
      backgroundFitter?.dispose();
      app.destroy(true, { children: true });
    },
  };

  app.canvas.style.touchAction = 'none';
  container.appendChild(app.canvas);

  const pixiClasses: PixiClasses = { Graphics, BlurFilter, Text, Rectangle, Sprite };
  const hoverLabel = createHoverLabel(app, pixiClasses);
  const dragController = createDragController(app, getMode, (target) => hoverLabel.repositionIfHovering(target));
  const sonicObjectManager = createSonicObjectManager(app, pixiClasses, audio, dragController, hoverLabel, lang);

  function onStagePointerDown(event: FederatedPointerEvent): void {
    if (getMode() === 'move') return;
    const { x, y } = app.stage.toLocal(event.global);

    if (getMode() === 'pencil') {
      console.log("Pencil click");
      // Generate random index
      const randomIndex = Math.floor(Math.random() * sonicObjects.length);
      console.log(`Picked index ${randomIndex}`);
      // instantiate sonicObject
      sonicObjectManager.instantiate(x, y, sonicObjects[randomIndex]);
    } else if (getMode() === 'eraser') {
      console.log("Eraser click");
      sonicObjectManager.eraseClosestTo(x, y);
    }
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
  Graphics: typeof Graphics;
  BlurFilter: typeof BlurFilter;
  Text: typeof Text;
  Rectangle: typeof Rectangle;
  Sprite: typeof Sprite;
}

function createDragController(
  app: Application,
  getMode: () => ToolMode,
  onDragged: (target: Graphics) => void,
) {
  let dragTarget: Graphics | null = null;

  function onDragMove(event: FederatedPointerEvent): void {
    if (!dragTarget || !dragTarget.parent || getMode() !== 'move') return;
    dragTarget.parent.toLocal(event.global, undefined, dragTarget.position);
    onDragged(dragTarget);
  }

  function onDragStart(this: Graphics): void {
    if (getMode() !== 'move') return;
    dragTarget = this;
    app.stage.on('pointermove', onDragMove);
  }

  function onDragEnd(): void {
    if (!dragTarget) return;
    dragTarget = null;
    app.stage.off('pointermove', onDragMove);
  }

  function cancelIfDragging(target: Graphics): void {
    if (dragTarget === target) onDragEnd();
  }

  return { onDragStart, onDragEnd, cancelIfDragging };
}

function createHoverLabel(app: Application, { Text, BlurFilter }: Pick<PixiClasses, 'Text' | 'BlurFilter'>) {
  const hoverBlur = new BlurFilter({ strength: 0.75, quality: 4 });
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

  function hide(): void {
    hovered = null;
    nameLabel.visible = false;
  }

  function registerName(target: Graphics, name: string): void {
    names.set(target, name);
    console.log(`register name '${name}' for target ${target.toString()}`);
  }

  function onHoverStart(this: Graphics): void {
    this.filters = [hoverBlur];
    hovered = this;
    nameLabel.text = names.get(this) ?? '';
    nameLabel.visible = true;
    // Re-adding moves the label to the top of the stage, above every object.
    app.stage.addChild(nameLabel);
    positionLabel(this);
  }

  function onHoverEnd(this: Graphics): void {
    this.filters = [defaultBlur];
    if (hovered === this) hide();
  }

  function releaseIfHovering(target: Graphics): void {
    if (hovered === target) hide();
  }

  function repositionIfHovering(target: Graphics): void {
    if (hovered === target) positionLabel(target);
  }

  return { defaultBlur, registerName, onHoverStart, onHoverEnd, releaseIfHovering, repositionIfHovering };
}

function createSonicObjectManager(
  app: Application,
  { Graphics, Rectangle }: Pick<PixiClasses, 'Graphics' | 'Rectangle'>,
  audio: AudioManager,
  dragController: ReturnType<typeof createDragController>,
  hoverLabel: ReturnType<typeof createHoverLabel>,
  lang: string,
) {
  const graphicsMap = new Set<Graphics>();

  function instantiate(x: number, y: number, sonicObject: VirtualSonicObject): void {
    console.log(`Instantancing...`);
    const { audioPath, svgContext, color, label_en, label_it } = sonicObject;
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

  function eraseClosestTo(x: number, y: number): void {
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
    dragController.cancelIfDragging(closest);
    graphicsMap.delete(closest);
    audio.remove(closest);
    hoverLabel.releaseIfHovering(closest);
    closest.destroy();
  }

  return { instantiate, eraseClosestTo, objects: graphicsMap as ReadonlySet<Graphics> };
}

type BackgroundFitter = ReturnType<typeof createBackgroundFitter>;

function createBackgroundFitter(
  app: Application,
  container: HTMLElement,
  { Sprite, Text }: Pick<PixiClasses, 'Sprite' | 'Text'>,
  backgroundTexture: Texture,
  sonicObjects: Iterable<Graphics>,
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
