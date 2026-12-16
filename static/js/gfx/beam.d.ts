// Types for beam.js, for the React reader (web/).
export interface BeamParams {
  color: string;
  cut: string;
  lap: number;
  laps: number;
  width: number;
  tail: number;
  autoplay: boolean;
}

export interface Beam {
  readonly node: SVGSVGElement;
  readonly running: boolean;
  play(next?: Partial<BeamParams>): void;
  stop(): void;
  destroy(): void;
}

export function mountBeam(host: HTMLElement, params?: Partial<BeamParams>): Beam;
