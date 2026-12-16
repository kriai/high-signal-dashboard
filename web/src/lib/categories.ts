// Each category's ink, mark and picture, from the design's own list
// (static/js/design/categories.js, shared with /lab).
import '@static/js/design/categories.js';
import type { CategoryStyle } from '@static/js/design/categories.js';
import type { Article } from './types';

export const UNCATEGORIZED = 'Other';

const FALLBACK_STYLE: CategoryStyle = { name: UNCATEGORIZED, ink: 'char', symbol: 'cat-other', generator: 'radial' };

export function categoryStyle(name: string): CategoryStyle {
  return window.HSDesign ? window.HSDesign.categoryStyle(name) : FALLBACK_STYLE;
}

export function categoryNames(): string[] {
  return window.HSDesign ? window.HSDesign.categories.map((c) => c.name) : [];
}

export function inkClass(name: string): string {
  return 'hs-ink-' + categoryStyle(name).ink;
}

export function categoryOf(article: Article): string {
  return article.category || UNCATEGORIZED;
}

// The add-source form's choices.
export const KNOWN_CATEGORIES = [
  'Security', 'Policy & Regulation', 'Funding & M&A', 'Chips & Hardware',
  'Crypto & Fintech', 'Science & Space', 'AI Research', 'Models & Releases',
  'AI Tools & Agents', 'Engineering & Open Source', 'Big Tech',
  'Business & Markets', 'Other',
];

// The taxonomy's editorial order, which the Topics page follows.
export const CATEGORY_ORDER = [
  'Chips & Hardware', 'Funding & M&A', 'Big Tech', 'Models & Releases',
  'Policy & Regulation', 'Crypto & Fintech', 'Security', 'AI Research',
  'Enterprise AI', 'Data & Infrastructure', 'AI Tools & Agents',
  'Engineering & Open Source', 'Science & Space', 'Business & Markets', 'Other',
];
