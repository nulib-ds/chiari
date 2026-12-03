import type { GraphicsContext } from 'pixi.js';

export type ToolMode = 'move' | 'pencil' | 'eraser';

export type VirtualSonicObject = {
  name: string;
  audioPath: string;
  svgContext: GraphicsContext;
  color: number;
  label_en: string;
  label_it: string;
};
