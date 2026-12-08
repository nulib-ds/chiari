import type { Application, BlurFilter, FederatedPointerEvent, SmoothGraphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import { colorizeMark } from './svg';
import { iconCursor } from './icons';
import type { AudioManager } from './audio';
import type { SceneItem, VirtualSonicObject } from './types';
import type { colorMap as colorMapValue } from './sonic-objects';

type ColorMap = typeof colorMapValue;

// ---------------------------------------------------------------------------
// UI bridge
// ---------------------------------------------------------------------------
// The hover label and the edit menu are real HTML elements owned by the React
// component. This module never touches them directly: it only reports *what*
// to show and *where* (in pixels, relative to the Pixi container), and the
// component decides how to render it.

/** Where a sonic object sits, in CSS pixels relative to the container's top-left. */
export interface ObjectAnchor {
  /** Horizontal center of the object. */
  x: number;
  top: number;
  bottom: number;
}

export interface HoverLabelInfo extends ObjectAnchor {
  label: string;
}

export interface EditMenuInfo extends ObjectAnchor {
  /** Stable per-object id, so the component can tell "same menu moved" from "different object". */
  id: number;
  label: string;
  /** Key into `colorMap` for the object's current color. */
  colorKey: string;
}

export interface PixiAppUi {
  /** Show (or move) the hover label. */
  showHoverLabel(info: HoverLabelInfo): void;
  hideHoverLabel(): void;
  /** Open the edit menu, or update it if it's already open (moved, recolored). */
  openMenu(info: EditMenuInfo): void;
  closeMenu(): void;
  /** The scene changed: an object was placed, moved, recolored or removed. */
  sceneChanged(): void;
  /** A press asked for another sound, but every sound is already on the photograph. */
  sceneFull(): void;
}

export interface PixiAppController {
  /** Remove every sonic object (and its audio) from the scene. */
  clear(): void;
  /** Close the edit menu, if open. */
  closeMenu(): void;
  /** Delete the object whose edit menu is open. */
  deleteSelected(): void;
  /** Recolor the object whose edit menu is open. `colorKey` is a key of `colorMap`. */
  setSelectedColor(colorKey: string): void;
  /** Snapshot of every placed object, in viewport-independent form. Used by the share feature. */
  getScene(): SceneItem[];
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
  /** Sink for hover label / edit menu state; rendered as HTML by the caller. */
  ui: PixiAppUi;
  colorMap: ColorMap;
  /** Objects to place once the canvas has its final size (e.g. restored from a shared link). */
  initialScene?: readonly SceneItem[];
}

/**
 * Creates and wires up the PixiJS side of the exhibit: the Application,
 * stage pointer events (drag, hover, pencil/eraser clicks), the background
 * image, and the per-frame update loop. Asset path resolution and audio
 * setup are handled by the caller (see mount-application.ts).
 */
export async function initializePixiApp(options: InitializePixiAppOptions): Promise<void> {
  const { container, audio, sonicObjects, backgroundImageUrl, isDisposed, controllerRef, lang, ui, colorMap, initialScene } = options;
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
  // Likewise assigned once the manager exists; no-ops until then.
  let menuControls: Pick<SonicObjectManager, 'closeMenu' | 'deleteSelected' | 'setSelectedColor' | 'getScene'> | null = null;
  // Register the dispose handle as early as possible: everything from here
  // on is cleaned up correctly even if the caller unmounts mid-setup.
  controllerRef.current = {
    clear(): void {
      clearSonicObjects();
    },
    closeMenu(): void {
      menuControls?.closeMenu();
    },
    deleteSelected(): void {
      menuControls?.deleteSelected();
    },
    setSelectedColor(colorKey: string): void {
      menuControls?.setSelectedColor(colorKey);
    },
    getScene(): SceneItem[] {
      return menuControls?.getScene() ?? [];
    },
    dispose(): void {
      backgroundFitter?.dispose();
      app.destroy(true, { children: true });
    },
  };

  app.canvas.style.touchAction = 'none';
  container.appendChild(app.canvas);

  const pixiClasses: PixiClasses = { SmoothGraphics, BlurFilter, Text, Rectangle, Sprite };
  const toAnchor = (target: SmoothGraphics): ObjectAnchor => computeAnchor(app, target);
  const hoverLabel = createHoverLabel(pixiClasses, ui, toAnchor);
  // Bind drag to reposition, and click to open the edit menu.
  const dragController = createDragController(
    app,
    (target) => {
      hoverLabel.repositionIfHovering(target);
      sonicObjectManager.repositionMenuIfOpen(target);
    },
    // A click (press and release without dragging) on a sonic object opens its edit menu.
    (target) => sonicObjectManager.openMenu(target),
    // Put down somewhere new.
    () => ui.sceneChanged(),
  );
  // The sounds not yet on the photograph: a press adds one of these, so none is
  // drawn twice. (A shared link made before this may still carry repeats.)
  const unplaced = (): VirtualSonicObject[] => {
    const placed = sonicObjectManager.placedNames();
    return sonicObjects.filter((object) => !placed.has(object.name));
  };
  // The pointer wears the pencil over the photograph while a press there would add
  // a sound: not once every sound is on it, nor while a sound's menu is open, when a
  // press only closes it.
  const refreshCursor = (): void => {
    app.stage.cursor = unplaced().length > 0 && !sonicObjectManager.hasOpenMenu() ? iconCursor('add') : 'default';
  };
  const random = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];
  const colorKeyOf = (color: VirtualSonicObject['color']): string | undefined =>
    (Object.keys(colorMap) as (keyof ColorMap)[]).find((key) => colorMap[key] === color);
  /**
   * The next sound a press adds: one not on the photograph yet, in a color other than
   * the sound put down last, so no two in a row are alike. A sound in its own color if
   * any is left in another color; else one of them in another color.
   */
  const nextSound = (): VirtualSonicObject | null => {
    const left = unplaced();
    if (left.length === 0) return null;
    const last = sonicObjectManager.lastColorKey();
    const varied = left.filter((object) => colorKeyOf(object.color) !== last);
    if (varied.length > 0) return random(varied);
    const others = (Object.keys(colorMap) as (keyof ColorMap)[]).filter((key) => key !== last);
    return { ...random(left), color: colorMap[random(others)] };
  };
  const sonicObjectManager = createSonicObjectManager(
    app,
    pixiClasses,
    audio,
    dragController,
    hoverLabel,
    {
      ...ui,
      openMenu: (info) => {
        ui.openMenu(info);
        refreshCursor();
      },
      closeMenu: () => {
        ui.closeMenu();
        refreshCursor();
      },
      sceneChanged: () => {
        refreshCursor();
        ui.sceneChanged();
      },
    },
    toAnchor,
    colorMap,
    lang,
  );
  clearSonicObjects = sonicObjectManager.clear;
  menuControls = sonicObjectManager;

  function onStagePointerDown(event: FederatedPointerEvent): void {
    // Sonic objects handle their own pointerdown (drag / click-to-open-menu).
    // Only a press on empty space, where the stage itself is the target, adds one.
    if (event.target !== app.stage) return;
    // A press outside an open menu just dismisses it.
    if (sonicObjectManager.hasOpenMenu()) {
      sonicObjectManager.closeMenu();
      return;
    }
    if (sonicObjects.length === 0) return;
    const next = nextSound();
    if (!next) {
      ui.sceneFull();
      return;
    }

    const { x, y } = app.stage.toLocal(event.global);
    sonicObjectManager.instantiate(x, y, next);
  }

  app.stage.eventMode = 'static';
  refreshCursor();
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

  // Restore a shared scene only now: fitting the background resizes the canvas,
  // and the saved positions are fractions of that final size.
  if (initialScene?.length) {
    const byName = new Map(sonicObjects.map((object) => [object.name, object]));
    const { width, height } = app.screen;
    for (const item of initialScene) {
      const sonicObject = byName.get(item.name);
      if (!sonicObject) continue;
      const color = Object.prototype.hasOwnProperty.call(colorMap, item.colorKey)
        ? colorMap[item.colorKey as keyof ColorMap]
        : sonicObject.color;
      sonicObjectManager.instantiate(item.x * width, item.y * height, { ...sonicObject, color });
    }
  }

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
  SmoothGraphics: typeof SmoothGraphics;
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
  onDropped: (target: SmoothGraphics) => void,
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
    else onDropped(target);
  }

  function cancelIfDragging(target: SmoothGraphics): void {
    if (dragTarget !== target) return;
    dragTarget = null;
    dragging = false;
    app.stage.off('pointermove', onDragMove);
  }

  return { onDragStart, onDragEnd, cancelIfDragging };
}

/**
 * Converts an object's on-stage bounds to CSS pixels relative to the container,
 * which is the coordinate space the HTML overlay is laid out in.
 */
function computeAnchor(app: Application, target: SmoothGraphics): ObjectAnchor {
  const box = target.getBounds();
  const rect = app.canvas.getBoundingClientRect();
  // Pixi coordinates are in render pixels; scale in case the canvas is CSS-resized.
  const scaleX = app.screen.width > 0 ? rect.width / app.screen.width : 1;
  const scaleY = app.screen.height > 0 ? rect.height / app.screen.height : 1;
  return {
    x: (box.x + box.width / 2) * scaleX,
    top: box.y * scaleY,
    bottom: (box.y + box.height) * scaleY,
  };
}

/**
 * Tracks which object is hovered and applies the hover blur. The label itself
 * is an HTML element rendered by the caller; this only reports what and where.
 */
function createHoverLabel(
  { BlurFilter }: Pick<PixiClasses, 'BlurFilter'>,
  ui: PixiAppUi,
  toAnchor: (target: SmoothGraphics) => ObjectAnchor,
) {
  const hoverBlur = new BlurFilter({ strength: 0.75, quality: 4 });
  const defaultBlur = new BlurFilter({ strength: 0.25, quality: 4 });
  const names = new WeakMap<SmoothGraphics, string>();
  let hovered: SmoothGraphics | null = null;

  function showLabel(target: SmoothGraphics): void {
    ui.showHoverLabel({ label: names.get(target) ?? '', ...toAnchor(target) });
  }

  function hide(): void {
    hovered = null;
    ui.hideHoverLabel();
  }

  function registerName(target: SmoothGraphics, name: string): void {
    names.set(target, name);
    console.log(`register name '${name}' for target ${target.toString()}`);
  }

  function getName(target: SmoothGraphics): string {
    return names.get(target) ?? '';
  }

  function onHoverStart(this: SmoothGraphics): void {
    this.filters = [hoverBlur];
    hovered = this;
    showLabel(this);
  }

  function onHoverEnd(this: SmoothGraphics): void {
    this.filters = [defaultBlur];
    if (hovered === this) hide();
  }

  function releaseIfHovering(target: SmoothGraphics): void {
    if (hovered === target) hide();
  }

  function repositionIfHovering(target: SmoothGraphics): void {
    if (hovered === target) showLabel(target);
  }

  return { defaultBlur, registerName, getName, onHoverStart, onHoverEnd, releaseIfHovering, repositionIfHovering };
}

type SonicObjectManager = ReturnType<typeof createSonicObjectManager>;

/** Per-object bookkeeping needed to recolor an object and describe it to the menu. */
interface SonicObjectRecord {
  id: number;
  sonicObject: VirtualSonicObject;
  colorKey: string;
}

function createSonicObjectManager(
  app: Application,
  { SmoothGraphics, Rectangle }: Pick<PixiClasses, 'SmoothGraphics' | 'Rectangle'>,
  audio: AudioManager,
  dragController: ReturnType<typeof createDragController>,
  hoverLabel: ReturnType<typeof createHoverLabel>,
  ui: PixiAppUi,
  toAnchor: (target: SmoothGraphics) => ObjectAnchor,
  colorMap: ColorMap,
  lang: string,
) {
  const records = new Map<SmoothGraphics, SonicObjectRecord>();
  let nextId = 1;
  // The object whose edit menu is currently open, if any.
  let menuTarget: SmoothGraphics | null = null;

  /** Reverse lookup: sonic objects carry the resolved color value, the menu works in keys. */
  function findColorKey(color: VirtualSonicObject['color']): string {
    for (const [key, value] of Object.entries(colorMap)) {
      if (value === color) return key;
    }
    return '';
  }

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
    // The pointer wears the arrows over a sound: it is there to be moved.
    objInstance.cursor = iconCursor('move');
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

    records.set(objInstance, { id: nextId++, sonicObject, colorKey: findColorKey(color) });
    objInstance.on('pointerdown', dragController.onDragStart, objInstance);
    objInstance.on('pointerenter', hoverLabel.onHoverStart, objInstance);
    objInstance.on('pointerleave', hoverLabel.onHoverEnd, objInstance);
    app.stage.addChild(objInstance);
    audio.attach(objInstance, audioPath);
    ui.sceneChanged();
  }

  function describe(target: SmoothGraphics): EditMenuInfo | null {
    const record = records.get(target);
    if (!record) return null;
    return { id: record.id, label: hoverLabel.getName(target), colorKey: record.colorKey, ...toAnchor(target) };
  }

  function openMenu(target: SmoothGraphics): void {
    const info = describe(target);
    if (!info) return;
    menuTarget = target;
    // The menu names the object itself, so the hover label would be redundant.
    hoverLabel.releaseIfHovering(target);
    ui.openMenu(info);
  }

  function closeMenu(): void {
    if (!menuTarget) return;
    menuTarget = null;
    ui.closeMenu();
  }

  function hasOpenMenu(): boolean {
    return menuTarget !== null;
  }

  /** Keeps an open menu attached to its object while the object is dragged. */
  function repositionMenuIfOpen(target: SmoothGraphics): void {
    if (menuTarget !== target) return;
    const info = describe(target);
    if (info) ui.openMenu(info);
  }

  function setSelectedColor(colorKey: string): void {
    const target = menuTarget;
    const record = target ? records.get(target) : undefined;
    if (!target || !record || !Object.prototype.hasOwnProperty.call(colorMap, colorKey)) return;
    // Redraw the same SVG geometry in the new color. Geometry (and so the
    // pivot and hit area set in instantiate) is unchanged.
    target.clear();
    colorizeMark(target, record.sonicObject.svgContext, colorMap[colorKey as keyof ColorMap]);
    record.colorKey = colorKey;
    repositionMenuIfOpen(target);
    ui.sceneChanged();
  }

  function deleteSelected(): void {
    if (menuTarget) erase(menuTarget);
  }

  function erase(target: SmoothGraphics): void {
    if (!records.has(target)) return;
    if (menuTarget === target) closeMenu();
    dragController.cancelIfDragging(target);
    records.delete(target);
    audio.remove(target);
    hoverLabel.releaseIfHovering(target);
    target.destroy();
    ui.sceneChanged();
  }

  function clear(): void {
    // Copy first: erase() mutates the map while we iterate.
    for (const target of Array.from(records.keys())) erase(target);
  }

  /** Every placed object as viewport-independent fractions of the canvas, in placement order. */
  function getScene(): SceneItem[] {
    const { width, height } = app.screen;
    if (width <= 0 || height <= 0) return [];
    return Array.from(records, ([target, record]) => ({
      name: record.sonicObject.name,
      colorKey: record.colorKey,
      x: target.x / width,
      y: target.y / height,
    }));
  }

  /** The names of the sounds on the photograph. */
  function placedNames(): Set<string> {
    return new Set(Array.from(records.values(), (record) => record.sonicObject.name));
  }

  /** The color of the sound put down last, as it is now, or null with none on the photograph. */
  function lastColorKey(): string | null {
    return Array.from(records.values()).at(-1)?.colorKey ?? null;
  }

  return {
    instantiate,
    getScene,
    placedNames,
    lastColorKey,
    erase,
    clear,
    openMenu,
    closeMenu,
    hasOpenMenu,
    repositionMenuIfOpen,
    setSelectedColor,
    deleteSelected,
    // Live view (re-iterable, always current) for the background fitter.
    objects: { [Symbol.iterator]: () => records.keys() } as Iterable<SmoothGraphics>,
  };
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
