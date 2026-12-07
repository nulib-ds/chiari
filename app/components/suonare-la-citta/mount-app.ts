import { withBasePath } from '@nulib/canopy/base-path';
import { createAudioManager, type AudioManager } from './audio';
import { loadSafeSvgGraphicsContext } from './svg';
import { colorMap, sonicObjectArray } from './sonic-objects';
import { initializePixiApp, type PixiAppController, type PixiAppControllerRef, type PixiAppUi } from './app';
import type { SceneItem, VirtualSonicObject } from './types';

// ---------------------------------------------------------------------------
// The exhibit
// ---------------------------------------------------------------------------
export interface ApplicationHandle {
  dispose(): void;
  setPaused(paused: boolean): void;
  clear(): void;
  /** Close the edit menu, if open. */
  closeMenu(): void;
  /** Delete the object whose edit menu is open. */
  deleteSelected(): void;
  /** Recolor the object whose edit menu is open. `colorKey` is a key of `colorMap`. */
  setSelectedColor(colorKey: string): void;
  /** Snapshot of every placed object (name, color, relative position). Used by the share feature. */
  getScene(): SceneItem[];
}

export interface MountOptions {
  /** Objects to place as soon as the exhibit is ready, e.g. decoded from a shared link. */
  initialScene?: readonly SceneItem[];
}

/**
 * @param ui Receives hover label / edit menu state. The caller renders these as
 *           HTML; coordinates are CSS pixels relative to `container`.
 */
export function mountApplication(
  container: HTMLElement,
  ui: PixiAppUi,
  { initialScene }: MountOptions = {},
): ApplicationHandle {
  let disposed = false;
  // Remembered so a pause requested before the audio manager exists still applies.
  let paused = false;
  let audio: AudioManager | null = null;
  const controllerRef: PixiAppControllerRef = { current: null };

  const unlockAudio = (): void => {
    void audio?.start().catch((error: unknown) => console.error('Unable to start audio:', error));
  };
  container.addEventListener('pointerdown', unlockAudio, { once: true });

  // TODO this is a hack, as withBasePath doesn't handle the website root being website.com/chiari well.
  // Determine if withBasePath() returns https://*\/chiari\/*, if so, append "/chairi" to the marksPath and audioFilesPath variable
  const isLiveSite = withBasePath('').endsWith('/chiari');
  // Relative (to GIT_ROOT/assets/)
  const marksPath = isLiveSite ? '/chiari/images/marks/' : '/images/marks/';
  const slcAssetsPath = isLiveSite ? '/chiari/images/slc/' : '/images/slc/';
  const audioFilesPath = isLiveSite ? '/chiari/audio/' : '/suonarelacitta/audio/';
  const backgroundImageUrl = withBasePath(`${slcAssetsPath}bg-2.jpg`);

  const sonicObjects: VirtualSonicObject[] = [];

  void (async (): Promise<void> => {
    const newAudio = await createAudioManager();
    if (disposed) {
      newAudio.dispose();
      return;
    }
    audio = newAudio;
    if (paused) void newAudio.setPaused(true).catch((error: unknown) => console.error('Unable to pause audio:', error));

    // Fetch and repair malformed point-only paths before PixiJS parses SVG geometry,
    // and resolve each sonic object's audio file path.
    // Wait for every SVG before starting Pixi: restoring a shared scene needs the
    // full list, and Promise.all keeps it in sonicObjectArray order.
    try {
      const loaded = await Promise.all(
        sonicObjectArray.map(async (sonicObject): Promise<VirtualSonicObject> => {
          const { svg, audioFile, color, label_en, label_it } = sonicObject;
          const svgPath = withBasePath(`${marksPath}annotate-${svg}.svg`);
          const svgContext = await loadSafeSvgGraphicsContext(svgPath);
          const audioPath = withBasePath(`${audioFilesPath}${audioFile}.mp3`);
          return {
            name: audioFile,
            audioPath,
            svgContext,
            color: colorMap[color as keyof typeof colorMap],
            label_en,
            label_it,
          };
        }),
      );
      sonicObjects.push(...loaded);
      console.log(`Loaded ${sonicObjects.length} sonic objects.`);
    } catch (error) {
      console.error('Unable to load SVG marks:', error);
      return;
    }

    if (disposed) return;
    const lang = container.closest('[lang]')?.getAttribute('lang') ?? document.documentElement.lang;
    // Init PixiApp
    await initializePixiApp({
      container,
      audio: newAudio,
      sonicObjects,
      backgroundImageUrl,
      isDisposed: () => disposed,
      controllerRef, // Pass dipose reference.
      lang,
      ui,
      colorMap,
      initialScene,
    });
    console.log(`Initialized pixi with lang=${lang}`);
  })().catch((error) => {
    console.error('Unable to initialize SuonareLaCitta:', error);
  });

  return {
    clear(): void {
      controllerRef.current?.clear();
    },
    closeMenu(): void {
      controllerRef.current?.closeMenu();
    },
    deleteSelected(): void {
      controllerRef.current?.deleteSelected();
    },
    setSelectedColor(colorKey: string): void {
      controllerRef.current?.setSelectedColor(colorKey);
    },
    setPaused(next: boolean): void {
      paused = next;
      void audio?.setPaused(next).catch((error: unknown) => console.error('Unable to pause audio:', error));
    },
    dispose(): void {
      disposed = true;
      container.removeEventListener('pointerdown', unlockAudio);
      audio?.dispose();
      audio = null;
      controllerRef.current?.dispose();
      controllerRef.current = null;
    },
    getScene(): SceneItem[] {
      return controllerRef.current?.getScene() ?? [];
    },
  };
}
