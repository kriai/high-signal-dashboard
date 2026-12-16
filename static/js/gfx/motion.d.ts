// Types for motion.js, for the React reader (web/).
export function drawIn(svgNode: Element, options?: { duration?: number; each?: number; delay?: number }): Promise<void>;
export function onFirstView(element: Element, play: () => void): () => void;
export function revealInOrder(elements: Iterable<Element>, options?: { each?: number; duration?: number }): Promise<void>;
export function ripple(dots: Iterable<Element>, options?: { each?: number }): Promise<void>;
export function growBars(bars: Iterable<Element>, options?: { each?: number; duration?: number }): Promise<void>;
