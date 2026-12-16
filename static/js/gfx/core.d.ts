// Types for core.js, for the React reader (web/). The module itself stays
// plain ESM so /lab can load it without a build.
export function seededRandom(seed: number): () => number;
export function seedFrom(value: unknown): number;
export function createNoise(seed: number): (x: number, y: number, z?: number) => number;
export function reducedMotion(): boolean;
export function onMotionPreferenceChange(callback: (reduced: boolean) => void): () => boolean;
export function forceStill(still: boolean): void;
export function watchVisibility(element: Element, callback: (visible: boolean) => void): () => void;
export function resolveColor(element: Element, color: string): string;
export function fmt(n: number): string;
