// Types for generators.js, for the React pages (web/).
import type { GraphicParams } from './mount.js';

export interface Generator {
  label: string;
  family: 'line' | 'dot';
  note: string;
}

export const DEFAULTS: GraphicParams;
export const GENERATORS: Record<string, Generator>;
export const GENERATOR_NAMES: string[];
export function setSprite(url: string): void;
