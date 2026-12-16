// Types for band.js, for the React reader (web/).
export interface Band {
  readonly webgl: boolean;
  setColor(next?: string): void;
  setSpeed(next: number): void;
  destroy(): void;
}

export function mountBand(host: HTMLElement, options?: { color?: string; cell?: number; speed?: number }): Band;
