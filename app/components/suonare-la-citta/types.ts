import type { GraphicsContext } from 'pixi.js';

export type VirtualSonicObject = {
  name: string;
  audioPath: string;
  svgContext: GraphicsContext;
  color: number;
  label_en: string;
  label_it: string;
};

/**
 * One placed sonic object, in a form that is independent of screen size.
 * `x` and `y` are fractions (0..1) of the canvas width and height, which is
 * also what the audio engine maps to pitch/tempo and volume, so a restored
 * scene sounds the same on any viewport.
 */
export type SceneItem = {
  /** `audioFile` identifier of the sonic object (VirtualSonicObject.name). */
  name: string;
  /** Key into `colorMap`. */
  colorKey: string;
  x: number;
  y: number;
};
