// Types for orb.js, for the React reader (web/).
export type OrbState = 'working' | 'searching' | 'solving' | 'listening' | 'connecting'
  | 'weaving' | 'composing' | 'breathing' | 'shaping';

export interface OrbParams {
  state: OrbState;
  size: number;
  speed: number;
  ink: string;
  paper: string;
  fade: number;
  paused: boolean;
}

export interface Orb {
  readonly node: HTMLCanvasElement;
  readonly params: OrbParams;
  update(next: Partial<OrbParams>): void;
  destroy(): void;
}

export const ORB_STATES: OrbState[];
export const ORB_NOTES: Record<OrbState, string>;
export function mountOrb(host: HTMLElement, params?: Partial<OrbParams>): Orb;
