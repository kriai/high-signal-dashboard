import { clsx, type ClassValue } from 'clsx';

// shadcn's class joiner. Its usual tailwind-merge step is left out: these
// components take the design's hs- classes, which never fight over a
// utility, and it would cost 9 KB gzipped for nothing.
export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}
