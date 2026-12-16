// Types for categories.js, a classic script that sets window.HSDesign. The
// React reader imports it for that side effect.
export interface CategoryStyle {
  name: string;
  ink: 'orange' | 'blue' | 'olive' | 'char';
  symbol: string;
  generator: string;
  short?: string;
}

declare global {
  interface Window {
    HSDesign?: {
      categories: CategoryStyle[];
      categoryStyle(name: string): CategoryStyle;
    };
  }
}
