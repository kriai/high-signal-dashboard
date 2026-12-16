// Sections 06 and 07: the thirteen generators and the six motion demos.
// Real stories come from the same feed request as the type specimen;
// nothing here invents a headline or a number.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { reducedMotion, seedFrom } from '@static/js/gfx/core.js';
import { DEFAULTS, GENERATORS, GENERATOR_NAMES } from '@static/js/gfx/generators.js';
import { mountGraphic, type Graphic, type GraphicParams } from '@static/js/gfx/mount.js';
import { drawIn, growBars, onFirstView, revealInOrder, ripple } from '@static/js/gfx/motion.js';
import { categoryStyle } from '@/lib/categories';
import type { Article } from '@/lib/types';
import { Band } from '@/gfx/pictures';
import { useApp } from '@/state/store';
import { feedArticles, topStories, type Feed } from './feed';
import { Section, Seg } from './parts';

/** Mount a generator into `host` for as long as the deps hold; repaint it
    when the theme changes (pictures read their colours once, when painted). */
function useGraphic(host: RefObject<HTMLElement | null>, name: string | null, params: Partial<GraphicParams>, deps: unknown[]) {
  const art = useRef<Graphic | null>(null);
  const theme = useApp((s) => s.theme);
  useEffect(() => {
    if (!host.current || !name) return;
    art.current = mountGraphic(host.current, name, params);
    return () => { art.current?.destroy(); art.current = null; };
    // The deps are the caller's: params are read once, at mount.
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { art.current?.repaint(); }, [theme]);
  return art;
}

/* == 06 Generators ======================================================= */

const RANGES: [keyof GraphicParams, string, number, number, number][] = [
  ['scale', 'Scale', 0.5, 1.5, 0.01],
  ['density', 'Density', 0, 1, 0.01],
  ['speed', 'Speed', 0, 2, 0.01],
  ['distortion', 'Distortion', 0, 1, 0.01],
  ['rotation', 'Rotation', -180, 180, 1],
  ['stroke', 'Stroke (px)', 0.5, 3, 0.1],
];

const INKS: [string, string][] = [['paper', 'Paper'], ['orange', 'Orange'], ['blue', 'Blue'], ['olive', 'Olive'], ['char', 'Charcoal']];

function GenCard({ name, index, onOpen }: { name: string; index: number; onOpen: (name: string) => void }) {
  const host = useRef<HTMLSpanElement>(null);
  const art = useGraphic(host, name, { seed: 7 }, [name]);
  return (
    <button type="button" className="lab-gen hs-cut" data-v={name}
      onPointerEnter={() => art.current?.update({ state: 'running' })}
      onPointerLeave={() => art.current?.update({ state: 'paused' })}
      onClick={() => onOpen(name)}>
      <span className="lab-gen__art" ref={host}></span>
      <span className="lab-gen__name"><span>{String(index + 1).padStart(2, '0')}</span>{GENERATORS[name].label}</span>
    </button>
  );
}

function Plate({ story }: { story: Article }) {
  const host = useRef<HTMLDivElement>(null);
  const style = categoryStyle(story.category || 'Other');
  useGraphic(host, style.generator, { seed: seedFrom(story.id) }, [story.id]);
  return (
    <article className={'lab-plate hs-cut hs-inked hs-ink-' + style.ink} data-id={story.id} data-gen={style.generator}>
      <div className="lab-plate__art" ref={host}></div>
      <p className="lab-plate__meta"><span>{story.category || 'Other'}</span><span>{style.generator + ' · ' + seedFrom(story.id)}</span></p>
      <h4>{story.title}</h4>
    </article>
  );
}

export function Generators({ feed }: { feed: Feed }) {
  const [name, setName] = useState('orbital');
  const [params, setParams] = useState<GraphicParams>({ ...DEFAULTS, seed: 1 });
  const [ink, setInk] = useState('orange');
  const host = useRef<HTMLDivElement>(null);
  const live = useRef(params);
  live.current = params;
  // Remount only when the generator changes; every other control updates it.
  const art = useGraphic(host, name, live.current, [name]);
  const generator = GENERATORS[name];

  const set = (next: Partial<GraphicParams>) => {
    setParams((current) => ({ ...current, ...next }));
    art.current?.update(next);
  };

  useEffect(() => { art.current?.repaint(); }, [ink, art]);

  const open = (next: string) => {
    setName(next);
    document.getElementById('generators')?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });
  };

  const stories = topStories(feedArticles(feed));
  const failed = feed.state === 'failed' || (feed.state === 'ready' && !stories.length);

  return (
    <Section id="generators" title="Generators" num="06">
      <div className="lab-bench">
        <div className={'lab-bench__stage hs-cut ' + (ink === 'paper' ? 'lab-bench__stage--paper' : 'hs-inked hs-ink-' + ink)} id="benchStage">
          <div className="hs-frame lab-bench__frame"><span className="hs-frame__ticks"></span><div className="lab-bench__art" id="benchArt" ref={host}></div></div>
          <p className="lab-bench__caption" id="benchCaption">
            <b>{generator.label}</b> {generator.note} <span>{generator.family === 'line' ? 'Line · SVG · story pictures' : 'Dots · canvas · ambient'}</span>
          </p>
        </div>
        <form className="lab-bench__controls" id="benchControls" onSubmit={(event) => event.preventDefault()}>
          <fieldset className="lab-field">
            <legend>Generator</legend>
            <div className="lab-genpick" id="genPick" role="radiogroup" aria-label="Generator">
              {GENERATOR_NAMES.map((n) => (
                <button key={n} type="button" role="radio" aria-checked={n === name ? 'true' : 'false'} data-v={n}
                  onClick={() => setName(n)}>{GENERATORS[n].label}</button>
              ))}
            </div>
          </fieldset>
          <div className="lab-ranges" id="benchRanges">
            {RANGES.map(([key, label, min, max, step]) => (
              <label className="lab-range" key={key}><span>{label}</span>
                <input type="range" min={min} max={max} step={step} value={params[key] as number} data-k={key}
                  onChange={(event) => set({ [key]: Number(event.target.value) })} />
                <output>{params[key] as number}</output></label>
            ))}
          </div>
          <div className="lab-field lab-field--row">
            <label htmlFor="benchSeed">Seed</label>
            <input className="lab-input hs-cut-sm" id="benchSeed" type="number" min="0" step="1" value={params.seed}
              onChange={(event) => set({ seed: Number(event.target.value) || 0 })} />
            <button className="lab-btn hs-cut-sm" type="button" id="benchReseed"
              onClick={() => set({ seed: Math.floor(Math.random() * 1e6) })}>New seed</button>
          </div>
          <div className="lab-field lab-field--row">
            <span className="lab-field__name">State</span>
            <Seg id="benchState" label="State" value={params.state} onChange={(state) => set({ state })}
              options={[['static', 'Still'], ['running', 'Running'], ['paused', 'Paused']]} />
          </div>
          <div className="lab-field lab-field--row">
            <span className="lab-field__name">Ink</span>
            <Seg id="benchInk" label="Ink" value={ink} onChange={setInk} options={INKS} />
          </div>
          <div className="lab-field lab-field--row">
            <button className="lab-btn lab-btn--solid hs-cut-sm" type="button" id="benchDraw" disabled={generator.family !== 'line'}
              onClick={() => { set({ state: 'static' }); if (art.current) drawIn(art.current.node); }}>Draw in</button>
            <button className="lab-btn hs-cut-sm" type="button" id="benchReset"
              onClick={() => set({ ...DEFAULTS, seed: 1 })}>Reset</button>
          </div>
        </form>
      </div>

      <h3 className="lab-h3">All thirteen <span className="lab-h3__note">point at one to run it; click to open it above</span></h3>
      <div className="lab-gens" id="genGrid">
        {GENERATOR_NAMES.map((n, i) => <GenCard key={n} name={n} index={i} onOpen={open} />)}
      </div>

      <h3 className="lab-h3">Same story, same picture <span className="lab-h3__note" id="platesNote">
        {failed ? 'the feed did not load, so there are no real stories to picture'
          : "today's top stories, pictured by their category's generator and seeded with the story's id"}</span></h3>
      <div className="lab-plates" id="plates">
        {stories.slice(0, 8).map((story) => <Plate key={story.id} story={story} />)}
      </div>
    </Section>
  );
}

/* == 07 Motion =========================================================== */

// Until the feed answers, the panel stands empty, as the stage did before.
function LeadDemo({ lead, ready }: { lead: Article | null; ready: boolean }) {
  const panel = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const style = categoryStyle(lead?.category || 'Models & Releases');
  const art = useGraphic(host, ready ? style.generator : null, {
    seed: lead ? seedFrom(lead.id) : 11, speed: 0.6, stroke: 1.1,
  }, [ready, lead?.id]);
  const play = async () => {
    if (!art.current) return;
    art.current.update({ state: 'static' });
    await drawIn(art.current.node, { duration: 1800, each: 70 });
    art.current?.update({ state: 'running' });
  };
  useEffect(() => (ready && panel.current ? onFirstView(panel.current, play) : undefined), [ready, lead?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <article className="lab-demo lab-demo--wide">
      <header className="lab-demo__head"><h3><span>02</span>Lead picture</h3>
        <button className="lab-btn hs-cut-sm" type="button" data-replay="lead" onClick={play}>Replay</button></header>
      <div className="lab-demo__stage lab-demo-leadrow">
        <div className={'lab-demo-lead hs-cut hs-inked' + (ready ? ' hs-ink-' + style.ink : '')} id="demoLead" ref={panel}>
          <span className="lab-demo-lead__tag" id="demoLeadTag">{ready ? (lead ? lead.category : 'Models & Releases') : ''}</span>
          <div className="lab-demo-lead__art" id="demoLeadArt" ref={host}></div>
        </div>
        <div className="lab-demo-leadtext">
          <h4 id="demoLeadTitle">{lead ? lead.title : <span className="lab-cap">Headline from the feed</span>}</h4>
          <p className="lab-demo-leadtext__meta" id="demoLeadMeta">{lead ? lead.source + ' · ' + lead.signal_score : ''}</p>
        </div>
      </div>
      <p className="lab-cap">Lines draw in one after another, then the picture drifts slowly. It sits beside the headline, never behind it.</p>
    </article>
  );
}

const FALLBACK_POSTERS = ['Models & Releases', 'Crypto & Fintech', 'Chips & Hardware', 'Funding & M&A', 'Big Tech']
  .map((category, i) => ({ id: 'sample-' + i, category, title: '', source: '', link: '' } as Article));

function DemoPoster({ story, register }: { story: Article; register: (art: Graphic | null) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const style = categoryStyle(story.category || 'Other');
  const art = useGraphic(host, style.generator, { seed: seedFrom(story.id), stroke: 1.2, density: 0.35 }, [story.id]);
  useEffect(() => { register(art.current); return () => register(null); }, [art, register]);
  return (
    <article className={'lab-demo-poster hs-cut hs-inked hs-ink-' + style.ink} data-id={story.id} data-gen={style.generator}
      onPointerEnter={() => art.current?.update({ state: 'running', speed: 2 })}
      onPointerLeave={() => art.current?.update({ state: 'paused' })}>
      <div className="lab-demo-poster__glyph" ref={host}></div>
      <span className="lab-demo-poster__cat">{story.category || 'Other'}</span>
      <h4>{story.title ? story.title : <span className="lab-cap">Headline from the feed</span>}</h4>
      {story.source ? <p className="lab-demo-poster__ft"><span>{story.source}</span><span>{story.signal_score}</span></p> : null}
    </article>
  );
}

function PostersDemo({ items }: { items: Article[] }) {
  const stage = useRef<HTMLDivElement>(null);
  const arts = useRef<Map<string, Graphic>>(new Map());
  const play = async () => {
    const posters = Array.from(stage.current?.querySelectorAll('.lab-demo-poster') || []);
    const list = items.map((story) => arts.current.get(story.id)).filter(Boolean) as Graphic[];
    list.forEach((art) => art.update({ state: 'static' }));
    const lift = revealInOrder(posters, { each: 90 });
    await Promise.all([lift, ...list.map((art, i) => drawIn(art.node, { duration: 1100, each: 30, delay: 150 + i * 90 }))]);
  };
  const key = items.map((s) => s.id).join();
  useEffect(() => (key && stage.current ? onFirstView(stage.current, play) : undefined), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <article className="lab-demo lab-demo--wide">
      <header className="lab-demo__head"><h3><span>03</span>Top picks arrive</h3>
        <button className="lab-btn hs-cut-sm" type="button" data-replay="posters" onClick={play}>Replay</button></header>
      <div className="lab-demo__stage lab-demo-posters" id="demoPosters" ref={stage}>
        {items.map((story) => (
          <DemoPoster key={story.id} story={story}
            register={(art) => { if (art) arts.current.set(story.id, art); else arts.current.delete(story.id); }} />
        ))}
      </div>
      <p className="lab-cap">Posters lift in a beat apart and their marks draw themselves. Pointing at one turns its mark a little.</p>
    </article>
  );
}

function RippleDemo() {
  const leader = useRef<HTMLSpanElement>(null);
  const play = () => { if (leader.current) ripple(Array.from(leader.current.children)); };
  useEffect(() => (leader.current ? onFirstView(leader.current, play) : undefined), []);
  return (
    <article className="lab-demo">
      <header className="lab-demo__head"><h3><span>04</span>Section label</h3>
        <button className="lab-btn hs-cut-sm" type="button" data-replay="ripple" onClick={play}>Replay</button></header>
      <div className="lab-demo__stage lab-demo__center">
        <div className="hs-seclabel lab-demo-label"><svg className="hs-symbol hs-symbol--sm" aria-hidden="true"><use href="/static/symbols.svg#ui-marker" /></svg>
          <span>Top picks</span><span className="lab-leader" id="demoLeader" ref={leader}>{Array.from({ length: 48 }, (_, i) => <i key={i}></i>)}</span><span>#4–8</span></div>
      </div>
      <p className="lab-cap">The dotted leader ripples once, left to right, when the section appears.</p>
    </article>
  );
}

function SkelDots({ index, className }: { index: number; className: string }) {
  const host = useRef<HTMLSpanElement>(null);
  useGraphic(host, 'dots', { seed: 3 + index, density: 0.85, distortion: 0.1, speed: 1.4, state: 'running', color: 'var(--hs-muted)' }, []);
  return <span className={className} ref={host}></span>;
}

function LoadingDemo({ stories }: { stories: Article[] }) {
  const [loaded, setLoaded] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const showStories = loaded && stories.length > 0;
  useEffect(() => {
    if (showStories && list.current) revealInOrder(Array.from(list.current.querySelectorAll('li')));
  }, [showStories]);
  return (
    <article className="lab-demo">
      <header className="lab-demo__head"><h3><span>05</span>Loading</h3>
        <button className="lab-btn hs-cut-sm" type="button" id="loadingToggle" onClick={() => setLoaded(!loaded)}>
          {loaded ? 'Show loading' : 'Show loaded'}</button></header>
      <div className="lab-demo__stage" id="demoLoading">
        {showStories
          ? <ol className="lab-skel" ref={list}>{stories.slice(0, 3).map((s) => (
            <li key={s.id}><span className="lab-skel__sc">{s.signal_score}</span><span className="lab-skel__lines"><b>{s.title}</b><i>{s.source}</i></span></li>
          ))}</ol>
          : <ol className="lab-skel">{[0, 1, 2].map((r) => (
            <li key={r}><SkelDots index={r * 3} className="lab-skel__sc lab-skel__dots" /><span className="lab-skel__lines">
              <SkelDots index={r * 3 + 1} className="lab-skel__dots lab-skel__bar" />
              <SkelDots index={r * 3 + 2} className="lab-skel__dots lab-skel__bar lab-skel__bar--short" /></span></li>
          ))}</ol>}
      </div>
      <p className="lab-cap">While the feed loads, placeholders are a slow dot-matrix wave rather than grey blocks.</p>
    </article>
  );
}

// `story` is undefined while the feed loads, null if it failed.
function ScoreDemo({ story }: { story: Article | null | undefined }) {
  const stage = useRef<HTMLDivElement>(null);
  const play = () => { if (stage.current) growBars(Array.from(stage.current.querySelectorAll('.lab-score__bar'))); };
  useEffect(() => (story && stage.current ? onFirstView(stage.current, play) : undefined), [story?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const reasons = story?.score_reasons || [];
  const max = Math.max(...reasons.map((r) => Math.abs(r.delta)));
  return (
    <article className="lab-demo lab-demo--wide">
      <header className="lab-demo__head"><h3><span>06</span>Why this score</h3>
        <button className="lab-btn hs-cut-sm" type="button" data-replay="score" onClick={play}>Replay</button></header>
      <div className="lab-demo__stage" id="demoScore" ref={stage}>
        {story === undefined ? null : !story || !reasons.length
          ? <p className="lab-cap">The feed did not load, so there is no real breakdown to show. This demo never uses made-up scores.</p>
          : <>
            <p className="lab-score__title">{story.title}</p>
            <div className="lab-score">
              {reasons.map((r, i) => [
                <span key={i + 'l'} className="lab-score__label">{r.label}</span>,
                <span key={i + 't'} className="lab-score__track"><span className={'lab-score__bar' + (r.delta < 0 ? ' lab-score__bar--neg' : '')}
                  style={{ width: (Math.abs(r.delta) / max) * 100 + '%' }}></span></span>,
                <span key={i + 'd'} className="lab-score__delta">{(r.delta > 0 ? '+' : '') + r.delta}</span>,
              ])}
              <span className="lab-score__label lab-score__total">Signal score</span><span></span><span className="lab-score__delta lab-score__total">{story.signal_score}</span>
            </div>
          </>}
      </div>
      <p className="lab-cap">The breakdown for today's top story, from the feed. Bars grow in order. The one place numbers move, and they are real.</p>
    </article>
  );
}

export function Motion({ feed }: { feed: Feed }) {
  const [bandRunning, setBandRunning] = useState(true);
  const stories = topStories(feedArticles(feed));
  const ready = feed.state !== 'loading';
  const picks = stories.length ? stories.slice(3, 8) : FALLBACK_POSTERS;
  return (
    <Section id="motion" title="Motion" num="07">
      <p className="lab-cap lab-lede">Each demo plays when it first scrolls into view; Replay runs it again. Switch on Reduced motion in the masthead to see the still versions readers get when they ask for less motion.</p>
      <div className="lab-demos">
        <article className="lab-demo lab-demo--wide">
          <header className="lab-demo__head"><h3><span>01</span>Masthead band</h3>
            <button className="lab-btn hs-cut-sm" type="button" id="bandToggle" onClick={() => setBandRunning(!bandRunning)}>
              {bandRunning ? 'Pause' : 'Play'}</button></header>
          <Band className="lab-demo__stage lab-demo__band" id="demoBand" cell={12} running={bandRunning} />
          <p className="lab-cap">The only continuous motion on a page. A shader on Paper Shaders' renderer; it stops off screen, in background tabs and under reduced motion.</p>
        </article>
        <LeadDemo lead={stories[0] || null} ready={ready} />
        <PostersDemo items={ready ? picks : []} />
        <RippleDemo />
        <LoadingDemo stories={stories} />
        <ScoreDemo story={ready ? stories[0] || null : undefined} />
      </div>
    </Section>
  );
}
