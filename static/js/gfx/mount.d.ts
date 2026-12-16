// Types for mount.js, for the React reader (web/).
export type GraphicState = 'static' | 'running' | 'paused';

export interface GraphicParams {
  seed: number;
  color: string;
  scale: number;
  density: number;
  speed: number;
  distortion: number;
  rotation: number;
  stroke: number;
  state: GraphicState;
}

export interface Graphic {
  readonly node: SVGSVGElement | HTMLCanvasElement;
  readonly generator: { family: 'line' | 'dot' };
  readonly params: GraphicParams;
  readonly time: number;
  update(next: Partial<GraphicParams>): void;
  repaint(): void;
  destroy(): void;
}

export function mountGraphic(host: Element, name: string, params?: Partial<GraphicParams>): Graphic;
