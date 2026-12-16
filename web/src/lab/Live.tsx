// Sections 09 to 11: the live screens in frames, the thinking orbs and the
// border beam.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { mountBeam, type Beam as BeamHandle } from '@static/js/gfx/beam.js';
import { ORB_NOTES, ORB_STATES, mountOrb, type Orb, type OrbParams, type OrbState } from '@static/js/gfx/orb.js';
import { useApp } from '@/state/store';
import { Section, Seg } from './parts';

/* == 09 Screens ==========================================================
   /lab-screens, the real reader in a memory-only sandbox, in two frames:
   a desktop one scaled to fit and a phone one at true size. The frames load
   when the section first comes near the screen, since each runs the whole
   page. */

const DESK_WIDTH = 1360;
const DESK_HEIGHT = 900;
type View = 'today' | 'latest' | 'topics' | 'sources';

export function Screens() {
  const [view, setView] = useState<View>('today');
  const [started, setStarted] = useState(false);
  const [scale, setScale] = useState(1);
  const viewport = useRef<HTMLDivElement>(null);
  const desk = useRef<HTMLIFrameElement>(null);
  const phone = useRef<HTMLIFrameElement>(null);
  const theme = useApp((s) => s.theme);
  const url = '/lab-screens?view=' + view;

  useEffect(() => {
    const node = viewport.current;
    if (!node) return;
    // Next frame: setting the height inside the observer would re-trigger it.
    const resize = new ResizeObserver(() => requestAnimationFrame(() => setScale(node.clientWidth / DESK_WIDTH)));
    resize.observe(node);
    const near = new IntersectionObserver((entries, observer) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      setStarted(true);
    }, { rootMargin: '400px' });
    near.observe(node);
    return () => { resize.disconnect(); near.disconnect(); };
  }, []);

  // The frames read the theme from the same storage key; tell them when the
  // lab's switch changes it.
  useEffect(() => {
    [desk.current, phone.current].forEach((frame) => {
      try { frame?.contentWindow?.postMessage({ hsTheme: theme }, location.origin); } catch { /* not loaded */ }
    });
  }, [theme]);

  return (
    <Section id="screens" title="Screens" num="09">
      <p className="lab-cap lab-lede">The four views, working, on today's feed: the reader itself, with its reading state kept in the frame's memory, so nothing here touches the real page. Keyboard shortcuts work inside a frame once you click into it.</p>
      <div className="lab-screens__bar">
        <Seg id="screenView" label="View" value={view} onChange={setView}
          options={[['today', 'Today'], ['latest', 'Latest'], ['topics', 'Topics'], ['sources', 'Sources']]} />
        <a className="lab-btn hs-cut-sm" id="screenOpen" href={url} target="_blank" rel="noopener">Open full page ↗</a>
      </div>
      <div className="lab-screens">
        <figure className="lab-screen lab-screen--desk">
          <div className="lab-screen__viewport" id="deskViewport" ref={viewport} style={{ height: Math.round(DESK_HEIGHT * scale) + 'px' }}>
            <iframe id="deskFrame" title="Desktop, 1360 pixels wide" loading="lazy" ref={desk}
              src={started ? url : 'about:blank'} style={{ transform: 'scale(' + scale + ')' }}></iframe>
          </div>
          <figcaption className="lab-cap">Desktop · 1360px, shown scaled</figcaption>
        </figure>
        <figure className="lab-screen lab-screen--phone">
          <div className="lab-screen__viewport lab-screen__viewport--phone">
            <iframe id="phoneFrame" title="Phone, 390 pixels wide" loading="lazy" ref={phone} src={started ? url : 'about:blank'}></iframe>
          </div>
          <figcaption className="lab-cap">Phone · 390px</figcaption>
        </figure>
      </div>
    </Section>
  );
}

/* == 10 Orbs =============================================================
   One active item: in the specimen grid only the picked orb plays (others
   play while pointed at), and the three in-place demos show the picked one. */

function useOrb(host: RefObject<HTMLElement | null>, initial: Partial<OrbParams>, next: Partial<OrbParams>) {
  const orb = useRef<Orb | null>(null);
  const latest = useRef(next);
  latest.current = next;
  useEffect(() => {
    if (!host.current) return;
    orb.current = mountOrb(host.current, { ...initial, ...latest.current });
    return () => { orb.current?.destroy(); orb.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const key = JSON.stringify(next);
  useEffect(() => { orb.current?.update(latest.current); }, [key]);
  return orb;
}

function OrbCard({ state, index, picked, ink, size, speed, onPick }: {
  state: OrbState; index: number; picked: boolean; ink: string; size: number; speed: number; onPick: () => void;
}) {
  const host = useRef<HTMLSpanElement>(null);
  const [hover, setHover] = useState(false);
  useOrb(host, { state, paper: 'var(--hs-sand)' }, { size, ink, speed, paused: !picked && !hover });
  return (
    <button type="button" className="lab-orbs__card hs-cut-sm" role="radio" aria-checked={picked ? 'true' : 'false'} data-state={state}
      onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)} onClick={onPick}>
      <span className="lab-orbs__stage" ref={host}></span>
      <span className="lab-orbs__name"><span>{String(index + 1).padStart(2, '0')}</span>{state}</span>
      <span className="lab-orbs__note">{ORB_NOTES[state]}</span>
    </button>
  );
}

function InPlaceOrb({ params, next }: { params: Partial<OrbParams>; next: Partial<OrbParams> }) {
  const host = useRef<HTMLSpanElement>(null);
  useOrb(host, params, next);
  return <span ref={host}></span>;
}

export function Orbs() {
  const [state, setState] = useState<OrbState>('searching');
  const [ink, setInk] = useState('var(--hs-ink)');
  const [size, setSize] = useState(64);
  const [speed, setSpeed] = useState(0.5);
  return (
    <Section id="orbs" title="Orbs" num="10">
      <p className="lab-cap lab-lede">Thinking orbs from libraries.dev: nine dotted spheres, one for each kind of waiting. Their geometry comes from the library; the dots are painted in our inks, fading into the paper behind them. Pick one to see it below in the places the app waits. The app uses searching, in those same places.</p>

      <div className="lab-orbs__bar">
        <Seg id="orbInk" label="Ink" value={ink} onChange={setInk}
          options={[['var(--hs-ink)', 'Ink'], ['var(--hs-orange)', 'Orange'], ['var(--hs-anno)', 'Blue'], ['var(--hs-olive-text)', 'Olive']]} />
        <Seg id="orbSize" label="Size" value={size} onChange={setSize} options={[[64, '64'], [32, '32'], [20, '20']]} />
        <label className="lab-range lab-orbs__speed"><span>Speed</span>
          <input id="orbSpeed" type="range" min="0.1" max="1.5" step="0.05" value={speed} onChange={(e) => setSpeed(Number(e.target.value))} />
          <output id="orbSpeedOut">{speed + '×'}</output></label>
      </div>

      <div className="lab-orbs" id="orbGrid" role="radiogroup" aria-label="Orb">
        {ORB_STATES.map((s, i) => (
          <OrbCard key={s} state={s} index={i} picked={s === state} ink={ink} size={size} speed={speed} onPick={() => setState(s)} />
        ))}
      </div>

      <h3 className="lab-h3">In place</h3>
      <div className="lab-demos">
        <article className="lab-demo lab-demo--wide">
          <header className="lab-demo__head"><h3><span>01</span>Feed loading</h3></header>
          <div className="lab-demo__stage lab-orbs-load">
            {/* The first takes the picked ink; the inline ones stay in the text's colour. */}
            <div className="lab-orbs-load__head"><InPlaceOrb params={{ size: 32 }} next={{ state, speed, ink }} /><span>Gathering today's headlines</span></div>
            <div className="hs-skel hs-cut" id="orbSkel">
              {[0, 1, 2, 3].map((r) => (
                <div className="hs-skel__row" key={r}><span className="hs-skel__score"></span>
                  <div><div className="hs-skel__line"></div><div className="hs-skel__line"></div></div></div>
              ))}
            </div>
          </div>
          <p className="lab-cap">One orb above the placeholder rows while the feed loads: the only thing moving until the stories arrive.</p>
        </article>
        <article className="lab-demo">
          <header className="lab-demo__head"><h3><span>02</span>Summary on its way</h3></header>
          <div className="lab-demo__stage">
            <p className="hs-detail__summary lab-orbs-inline"><InPlaceOrb params={{ size: 20, paper: 'var(--hs-sand)' }} next={{ state, speed }} />Fetching publisher summary…</p>
          </div>
          <p className="lab-cap">The story panel, before the publisher's summary arrives. 20px orb in line with the text.</p>
        </article>
        <article className="lab-demo">
          <header className="lab-demo__head"><h3><span>03</span>Testing a source</h3></header>
          <div className="lab-demo__stage">
            <p className="hs-preview__pending"><InPlaceOrb params={{ size: 20, ink: 'var(--hs-muted)', paper: 'var(--hs-sand)' }} next={{ state, speed }} />Fetching…</p>
          </div>
          <p className="lab-cap">Settings, while a new source is fetched for a preview.</p>
        </article>
      </div>
    </Section>
  );
}

/* == 11 Beam ============================================================= */

export function Beam() {
  const [lap, setLap] = useState(2.6);
  const [tail, setTail] = useState(0.28);
  const [pending, setPending] = useState(0);
  const [leadOn, setLeadOn] = useState(true);
  const pill = useRef<HTMLButtonElement>(null);
  const lead = useRef<HTMLDivElement>(null);
  const pillBeam = useRef<BeamHandle | null>(null);
  const leadBeam = useRef<BeamHandle | null>(null);
  const tune = useRef({ lap, tail });
  tune.current = { lap, tail };

  useEffect(() => {
    if (!pill.current || !lead.current) return;
    pillBeam.current = mountBeam(pill.current, { color: 'var(--hs-on-blue)', laps: 3, autoplay: false, lap: 2.6, tail: 0.28 });
    // Slower than the pill: four times its lap.
    leadBeam.current = mountBeam(lead.current, { color: 'var(--hs-on-fill)', cut: '--hs-cut', lap: 2.6 * 4, width: 1.5, tail: 0.28 });
    return () => { pillBeam.current?.destroy(); leadBeam.current?.destroy(); };
  }, []);

  useEffect(() => {
    if (pillBeam.current?.running) pillBeam.current.play({ lap, tail });
    if (leadBeam.current?.running) leadBeam.current.play({ lap: lap * 4, tail });
  }, [lap, tail]);

  // The pill's words are the app's own.
  const arrive = () => {
    const next = pending + 1 + Math.floor(Math.random() * 4);
    setPending(next);
    // After the words change, as the app's beam waits for its pill.
    requestAnimationFrame(() => pillBeam.current?.play(tune.current));
  };

  return (
    <Section id="beam" title="Beam" num="11">
      <p className="lab-cap lab-lede">A soft light that travels round an edge, after libraries.dev's Border beam. Rebuilt here rather than copied: theirs follows rounded corners, ours turns our cut ones. The app runs it on the new-headlines pill; the lead panel is the alternative, not used.</p>

      <div className="lab-orbs__bar">
        <label className="lab-range lab-orbs__speed"><span>Lap</span>
          <input id="beamLap" type="range" min="1" max="12" step="0.1" value={lap} onChange={(e) => setLap(Number(e.target.value))} />
          <output id="beamLapOut">{lap + 's'}</output></label>
        <label className="lab-range lab-orbs__speed"><span>Tail</span>
          <input id="beamTail" type="range" min="0.08" max="0.5" step="0.01" value={tail} onChange={(e) => setTail(Number(e.target.value))} />
          <output id="beamTailOut">{Math.round(tail * 100) + '%'}</output></label>
      </div>

      <div className="lab-demos">
        <article className="lab-demo">
          <header className="lab-demo__head"><h3><span>01</span>New headlines</h3>
            <button className="lab-btn hs-cut-sm" type="button" id="beamArrive" onClick={arrive}>Simulate new stories</button></header>
          <div className="lab-demo__stage lab-beam-stage">
            <button className="hs-newpill hs-cut-sm" type="button" id="beamPill" hidden={!pending} ref={pill}
              onClick={() => { setPending(0); pillBeam.current?.stop(); }}>
              {pending === 1 ? '1 new headline — show' : pending ? pending + ' new headlines — show' : ''}
            </button>
            <p className="lab-cap" id="beamPillNote" hidden={pending > 0}>No new stories yet.</p>
          </div>
          <p className="lab-cap">When polling finds new stories the pill appears and the beam runs three laps, then fades. It runs again only when more stories arrive, so it never becomes background motion.</p>
        </article>
        <article className="lab-demo">
          <header className="lab-demo__head"><h3><span>02</span>Lead panel</h3>
            <button className="lab-btn hs-cut-sm" type="button" id="beamLeadToggle" onClick={() => {
              if (leadOn) leadBeam.current?.stop(); else leadBeam.current?.play({ lap: lap * 4, tail });
              setLeadOn(!leadOn);
            }}>{leadOn ? 'Pause' : 'Play'}</button></header>
          <div className="lab-demo__stage lab-beam-stage">
            <div className="lab-beam-lead hs-cut hs-ink-char hs-inked" id="beamLead" ref={lead}><span className="lab-demo-lead__tag">Lead</span></div>
          </div>
          <p className="lab-cap">A slow, continuous beam on the lead panel instead. It would count as one of the page's few moving things, and under reduced motion becomes a still hairline.</p>
        </article>
      </div>
    </Section>
  );
}
