// The reader's pictures: React's side of static/js/gfx. The graphics
// modules stay plain ESM (shared with /lab); these mount them into elements
// in effects and destroy them when the element goes.
//
// Motion follows the design's rules: every picture paints a still frame
// first; a story's picture draws itself in the first time it is seen, once
// a session; after that it shows still. What keeps moving is chosen so the
// page never has more than a few things in motion at once, all slow:
//   - the masthead band
//   - the lead's picture, and the two side cards beside it at half its pace
//   - the header of the topic being read (the one the index marks), alone
// Posters stay still until hovered. Anything off screen pauses, and reduced
// motion keeps everything still (gfx/core.js).
//
// Two things move only while something is happening:
//   - a thinking orb wherever the reader waits: the loading view, a summary
//     on its way, a source being tested. It goes when the wait does.
//   - a beam runs three laps round the new-headlines pill when it appears
//     or its count goes up, then fades.
//
// The band's shader renderer and the orbs' engine are the two heavy pieces,
// so they load on their own, after the page.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { seedFrom } from '@static/js/gfx/core.js';
import { mountGraphic, type Graphic, type GraphicParams } from '@static/js/gfx/mount.js';
import { drawIn, growBars, onFirstView, revealInOrder } from '@static/js/gfx/motion.js';
import { mountBeam, type Beam } from '@static/js/gfx/beam.js';

const DRIFT = { lead: 0.6, side: 0.3, topic: 0.35 };

// Pictures already drawn in this session, by generator and seed.
const drawn = new Set<string>();
// Everything mounted, so a theme switch can repaint it: pictures read their
// colours from CSS once, when they paint.
const mounted = new Set<{ repaint(): void }>();
const themeWatchers = new Set<() => void>();

new MutationObserver(() => {
  mounted.forEach((art) => art.repaint());
  themeWatchers.forEach((watch) => watch());
}).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

function useMounted(host: RefObject<HTMLElement | null>, mount: (host: HTMLElement) => Graphic | null, deps: unknown[]) {
  useEffect(() => {
    if (!host.current) return;
    const art = mount(host.current);
    if (!art) return;
    mounted.add(art);
    return () => {
      mounted.delete(art);
      art.destroy();
    };
  }, deps);
}

export type PictureRole = 'lead' | 'side' | 'poster' | 'topic';

/**
 * A story's or topic's line picture, seeded so it keeps its picture.
 * `host` is watched for first view; `target` (default: host) receives it.
 * Returns `hover`, for the card that holds it.
 */
export function usePicture(host: RefObject<HTMLElement | null>, generator: string, seed: string, role: PictureRole,
  options: { target?: RefObject<HTMLElement | null>; active?: boolean } = {}) {
  const art = useRef<Graphic | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const hostNode = host.current;
    const target = options.target?.current || hostNode;
    if (!hostNode || !target) return;
    let graphic: Graphic;
    try {
      graphic = mountGraphic(target, generator, {
        seed: seedFrom(seed),
        stroke: role === 'lead' ? 1.1 : 1.2,
        density: role === 'lead' || role === 'topic' ? 0.5 : 0.2,
        speed: 0.6,
      });
    } catch {
      return; // an unknown generator name leaves the plate plain
    }
    art.current = graphic;
    mounted.add(graphic);

    let live = true;
    const settle = () => {
      if (!live) return;
      if (role === 'lead') graphic.update({ state: 'running', speed: DRIFT.lead });
      else if (role === 'side') graphic.update({ state: 'running', speed: DRIFT.side });
      else if (role === 'topic') setReady(true);
    };
    const key = generator + '|' + seed;
    let stop: (() => void) | undefined;
    if (drawn.has(key)) settle();
    else stop = onFirstView(hostNode, () => { drawn.add(key); drawIn(graphic.node).then(settle); });

    return () => {
      live = false;
      stop?.();
      mounted.delete(graphic);
      graphic.destroy();
      art.current = null;
      setReady(false);
    };
  }, [generator, seed, role]);

  // Only the topic being read drifts, once it has drawn; the one before it stops.
  const on = role === 'topic' && Boolean(options.active) && ready;
  useEffect(() => {
    const graphic = art.current;
    if (role !== 'topic' || !graphic) return;
    if (on !== (graphic.params.state === 'running')) {
      graphic.update(on ? { state: 'running', speed: DRIFT.topic } : { state: 'paused' });
    }
  }, [on, role]);

  // Hovering a poster or side card quickens its picture; leaving returns a
  // side card to its drift and stops a poster.
  return {
    hover(entering: boolean) {
      const graphic = art.current;
      if (!graphic) return;
      if (entering) graphic.update({ state: 'running', speed: 2 });
      else graphic.update(role === 'side' ? { state: 'running', speed: DRIFT.side } : { state: 'paused' });
    },
  };
}

/** A halftone dot field standing in for a headline while the feed loads. */
export function Dots({ index, className }: { index: number; className: string }) {
  const host = useRef<HTMLElement>(null);
  useMounted(host, (node) => mountGraphic(node, 'dots', {
    seed: 5 + index, density: 0.85, distortion: 0.1, speed: 1.4,
    state: 'running', color: 'var(--hs-muted)',
  } as Partial<GraphicParams>), [index]);
  return className === 'hs-skel__score'
    ? <span className="hs-skel__score" data-dots="" ref={host as RefObject<HTMLSpanElement>} />
    : <div className={className} data-dots="" ref={host as RefObject<HTMLDivElement>} />;
}

/** The quiet landscape above an empty or error state. */
export function Field() {
  const host = useRef<HTMLDivElement>(null);
  useMounted(host, (node) => mountGraphic(node, 'landscape', {
    seed: 7, density: 0.6, speed: 0.5, state: 'running', color: 'var(--hs-muted)',
  }), []);
  return <div className="hs-state__field" data-field="" ref={host} />;
}

// The top picks rise in, in order, the first time the front page shows.
let revealed = false;

export function useRevealPosters(list: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const node = list.current;
    if (revealed || !node) return;
    if (!node.querySelector('.hs-poster')) return;
    return onFirstView(node, () => {
      revealed = true;
      revealInOrder(Array.from(node.querySelectorAll('.hs-poster')));
    });
  }, [list]);
}

/** A score breakdown grows its bars when it opens, not on every re-render. */
export function useGrowBars(chart: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    if (chart.current) growBars(Array.from(chart.current.querySelectorAll('.hs-why__piece')));
  }, [chart]);
}

/** The thinking orb: a small dotted sphere that stands for "working on it". */
export function Orb({ size }: { size: 20 | 32 }) {
  const host = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let orb: { destroy(): void } | null = null;
    let live = true;
    import('@static/js/gfx/orb.js').then(({ mountOrb }) => {
      if (!live || !host.current) return;
      orb = mountOrb(host.current, {
        state: 'searching', size,
        // The small inline orb sits beside muted text; a shallower fade keeps
        // the back of it from washing out.
        ink: 'currentColor', paper: 'auto', fade: size > 20 ? 0.7 : 0.5,
      });
    }).catch(() => {});
    return () => {
      live = false;
      orb?.destroy();
    };
  }, [size]);
  return <span className="hs-orb-host" data-orb={size} ref={host} />;
}

/** The masthead's halftone band, the one thing that moves all the time.
    /lab sets its own class, a coarser cell for its demo, and pauses it. */
export function Band({ className = 'hs-mast__band', id = 'band', cell, running = true }: {
  className?: string; id?: string; cell?: number; running?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const band = useRef<{ setColor(): void; setSpeed(next: number): void; destroy(): void } | null>(null);
  const speed = useRef(running ? 1 : 0);
  speed.current = running ? 1 : 0;
  useEffect(() => {
    let live = true;
    const recolour = () => band.current?.setColor();
    import('@static/js/gfx/band.js').then(({ mountBand }) => {
      if (!live || !host.current) return;
      band.current = mountBand(host.current, cell ? { cell } : undefined);
      if (speed.current !== 1) band.current.setSpeed(speed.current);
      themeWatchers.add(recolour);
    }).catch(() => {});
    return () => {
      live = false;
      themeWatchers.delete(recolour);
      band.current?.destroy();
      band.current = null;
    };
  }, [cell]);
  useEffect(() => { band.current?.setSpeed(running ? 1 : 0); }, [running]);
  return <div className={className} id={id} aria-hidden="true" ref={host} />;
}

/** Three laps of a beam round `pill` whenever `said` changes while shown. */
export function useBeam(pill: RefObject<HTMLElement | null>, shown: boolean, said: string) {
  const beam = useRef<Beam | null>(null);
  const last = useRef('');
  useEffect(() => {
    if (!pill.current) return;
    beam.current = mountBeam(pill.current, { color: 'var(--hs-on-blue)', laps: 3, autoplay: false });
    return () => {
      beam.current?.destroy();
      beam.current = null;
    };
  }, [pill]);
  useEffect(() => {
    if (!beam.current) return;
    if (!shown) {
      last.current = '';
      beam.current.stop();
      return;
    }
    if (said && said !== last.current) {
      last.current = said;
      beam.current.play();
    }
  }, [shown, said]);
}
