// Sections 01 to 05: direction, colour, type, symbols and shape. Everything
// shown is read from the tokens, the sprite and categories.js, so the page
// cannot drift from the files the app uses.
import { useEffect, useState, type CSSProperties, type JSX } from 'react';
import { Icon, SPRITE } from '@/components/Icon';
import { useApp } from '@/state/store';
import { feedArticles, type Feed } from './feed';
import { Section, Seg, token } from './parts';

/* == 01 Direction ======================================================== */

export function Direction() {
  return (
    <Section id="direction" title="Direction" num="01">
      <div className="lab-cols">
        <div>
          <h3 className="lab-h3">Chosen, part by part</h3>
          <dl className="lab-dl">
            {[
              ['Ground', 'Plain warm paper'], ['Masthead', 'Halftone band and a blue info line'],
              ['View tabs', 'Cut corners, numbered'], ['Cards', 'Cut corners on 2px seams'],
              ['Card colour', 'Each category has one ink'], ['Graphics', 'Thin line drawings'],
              ['Lead story', 'Large ink panel beside the headline'], ['Top picks', 'Posters: mark on top, headline at the foot'],
              ['Section labels', '◇ label, dotted leader, range'], ['Rank numbers', 'None; section ranges only'],
            ].map(([dt, dd]) => <div key={dt}><dt>{dt}</dt><dd>{dd}</dd></div>)}
          </dl>
        </div>
        <div>
          <h3 className="lab-h3">Fixed rules</h3>
          <ul className="lab-rules">
            <li>What is fetched and what text is shown do not change. The design is built around today's data and copy.</li>
            <li>No photographs. Each story's mark comes from its category and its id, so it is the same on every load.</li>
            <li>Generated graphics never carry numbers, axes or scales. Only real data is charted.</li>
            <li>Mono annotations show real fields only. No invented coordinates, IDs or telemetry.</li>
            <li>Motion is slow and paused off screen. Nothing moves behind text. Reduced motion means still frames.</li>
            <li>Roughly 80% editorial, 20% technical.</li>
          </ul>
        </div>
      </div>

      <h3 className="lab-h3">What the references gave</h3>
      <ol className="lab-refs">
        <li><b>Chamfered cards on charcoal</b> Cut corners, diamond joints, ◇ dotted leaders, corner ticks around a picture on a dot grid.</li>
        <li><b>Blue on sand poster</b> One ink on paper; halftone, hatching and dot-matrix fills.</li>
        <li><b>Slashwork cards</b> The card as a poster: mark, headline, short text, dotted rule, signature row; running text on the edge.</li>
        <li><b>Symbol sheet</b> A family of marks on one grid and one stroke.</li>
        <li><b>Particle wave</b> One generated field per page, for the masthead and empty states only.</li>
        <li><b>Technical sheet</b> The voice of small mono labels.</li>
        <li><b>Streetwear sheet</b> Crosshairs, registration marks and corner ticks as furniture.</li>
      </ol>
    </Section>
  );
}

/* == 02 Colour =========================================================== */

function luminance(hex: string): number {
  const value = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const GROUNDS = [
  ['--hs-paper', 'Paper', 'Page'],
  ['--hs-sand', 'Sand', 'Quiet cards, fields, tab rail'],
  ['--hs-ink', 'Ink', 'Text, rules, open tab'],
  ['--hs-muted', 'Muted', 'Meta on paper and sand'],
];

const INKS = [['orange', 'Signal Orange'], ['blue', 'Electric Blue'], ['olive', 'Muted Olive'], ['char', 'Charcoal']];

const PAIRS = [
  ['--hs-ink', '--hs-paper'], ['--hs-ink', '--hs-sand'],
  ['--hs-muted', '--hs-paper'], ['--hs-muted', '--hs-sand'],
  ['--hs-orange-text', '--hs-paper'], ['--hs-blue-text', '--hs-paper'],
  ['--hs-olive-text', '--hs-paper'], ['--hs-anno', '--hs-paper'],
  ['--hs-on-orange', '--hs-orange'], ['--hs-on-blue', '--hs-blue'],
  ['--hs-on-olive', '--hs-olive'], ['--hs-on-char', '--hs-char'],
  ['--hs-on-ink', '--hs-ink'],
];

export function Colour() {
  useApp((s) => s.theme); // recomputed from the live tokens on every switch
  const categories = window.HSDesign?.categories || [];
  return (
    <Section id="colour" title="Colour" num="02">
      <h3 className="lab-h3">Grounds</h3>
      <div className="lab-swatches" id="grounds">
        {GROUNDS.map(([name, label, role]) => {
          const value = token(name);
          const text = contrast(value, '#F0EADC') > contrast(value, '#222222') ? '#F0EADC' : '#222222';
          return (
            <div key={name} className="lab-swatch" style={{ background: value, color: text }}>
              <span className="lab-swatch__name">{label}</span>
              <span className="lab-swatch__meta">{name}<br />{value.toUpperCase() + ' · ' + role}</span>
            </div>
          );
        })}
      </div>

      <h3 className="lab-h3">Inks and the categories that wear them</h3>
      <div className="lab-inks" id="inks">
        {INKS.map(([ink, label]) => (
          <div key={ink} className={'lab-ink hs-cut hs-inked hs-ink-' + ink}>
            <div className="lab-ink__head"><span>{'--hs-' + ink}</span><span>{token('--hs-' + ink).toUpperCase()}</span></div>
            <span className="lab-ink__name">{label}</span>
            <ul>{categories.filter((c) => c.ink === ink).map((m) => <li key={m.name}><Icon id={m.symbol} />{m.name}</li>)}</ul>
          </div>
        ))}
      </div>

      <h3 className="lab-h3">Contrast in this theme <span className="lab-h3__note">computed from the live tokens; switch the theme to recheck</span></h3>
      <table className="lab-table" id="contrast">
        <thead><tr><th>Text</th><th>On</th><th>Sample</th><th>Ratio</th><th>Body text (4.5)</th></tr></thead>
        <tbody>
          {PAIRS.map(([fg, bg]) => {
            const ratio = contrast(token(fg), token(bg));
            return (
              <tr key={fg + bg}>
                <td><code>{fg}</code></td><td><code>{bg}</code></td>
                <td><span className="lab-sample" style={{ color: token(fg), background: token(bg) }}>Signal 89 · 4h ago</span></td>
                <td className="lab-ratio">{ratio.toFixed(2)}</td>
                <td>{ratio >= 4.5
                  ? <span className="lab-pass"><Icon id="ui-read" />Pass</span>
                  : <span className="lab-fail"><Icon id="st-broken" />Fail</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Section>
  );
}

/* == 03 Type =============================================================
   Set with the live feed when there is one. The fallback is plainly not
   news: invented headlines would be fictional reporting. */

const JUNK_SUMMARY = /not a robot|click the box|^welcome to|subscribe now|^curated weekly/i;

function usableSummary(article: { summary?: string | null; summary_source?: string | null }): string {
  const raw = String(article.summary || '').trim();
  if (!raw || !article.summary_source) return '';
  if (raw.startsWith('Headline picked up from ')) return '';
  const decoder = document.createElement('textarea');
  decoder.innerHTML = raw;
  const text = decoder.value.replace(/\s+/g, ' ').trim();
  return text && !JUNK_SUMMARY.test(text) ? text : '';
}

const PLACEHOLDER = {
  lead: 'A lead headline at this size runs to three or four lines',
  side: 'The two stories beside the lead set a step smaller',
  poster: 'A top pick sits at the foot of its poster',
  row: 'A headline in the Worth a look list',
  rest: 'A headline in the three columns of the rest',
  reading: 'The publisher\'s summary, shown when a story is opened, set for reading at about sixty-six characters a line.',
  summary: 'A short publisher summary, clipped to three lines on a poster.',
  source: 'Source', age: '4h', also: '+1',
};

// The app's short age: a real publish time when there is one, else when
// High Signal first saw the story.
function shortAge(article: { published?: string | null; first_seen?: string | null; timestamp?: string | null }): string {
  const when = Date.parse(article.published || article.first_seen || article.timestamp || '');
  if (Number.isNaN(when)) return '';
  const minutes = Math.round((Date.now() - when) / 60000);
  if (minutes < 60) return Math.max(minutes, 1) + 'm';
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours + 'h';
  const days = Math.round(hours / 24);
  if (days < 8) return days + 'd';
  return days < 42 ? Math.round(days / 7) + 'w' : Math.round(days / 30) + 'mo';
}

function typeSamples(feed: Feed): typeof PLACEHOLDER {
  const articles = feedArticles(feed);
  if (!articles.length) return PLACEHOLDER;
  const ranked = articles.slice().sort((a, b) =>
    (b.signal_score || 0) - (a.signal_score || 0) || a.source.localeCompare(b.source));
  const withSummary = ranked.filter((a) => usableSummary(a));
  const longSummary = withSummary.find((a) => usableSummary(a).length > 180) || withSummary[0];
  return {
    lead: ranked[0].title,
    side: ranked[1]?.title || PLACEHOLDER.side,
    poster: ranked[4]?.title || PLACEHOLDER.poster,
    row: ranked[9]?.title || PLACEHOLDER.row,
    rest: ranked[22]?.title || PLACEHOLDER.rest,
    reading: longSummary ? usableSummary(longSummary) : PLACEHOLDER.reading,
    summary: withSummary[2] ? usableSummary(withSummary[2]) : PLACEHOLDER.summary,
    source: ranked[0].source,
    age: shortAge(ranked[0]),
    also: (ranked[0].also_in || []).length ? '+' + ranked[0].also_in!.length : '',
  };
}

export function Type({ feed }: { feed: Feed }) {
  const live = feedArticles(feed).length > 0;
  const samples = typeSamples(feed);
  const rows: [string, string, JSX.Element][] = [
    ['Masthead', 'Instrument Serif · clamp 44–82 / 0.9', <p className="t-masthead">High Signal</p>],
    ['Lead headline', 'Instrument Serif · clamp 30–50 / 1.04', <p className="t-lead">{samples.lead}</p>],
    ['Beside the lead', 'Newsreader 500 · 21 / 1.2', <p className="t-side">{samples.side}</p>],
    ['Top pick poster', 'Newsreader 500 · 18.5 / 1.2', <p className="t-poster">{samples.poster}</p>],
    ['Opened summary', 'Geist 400 · 16.5 / 1.55 · 66ch', <p className="t-reading">{samples.reading}</p>],
    ['Worth a look', 'Geist 600 · 16 / 1.3', <p className="t-row">{samples.row}</p>],
    ['The rest', 'Geist 400 · 14 / 1.35', <p className="t-rest">{samples.rest}</p>],
    ['Poster summary', 'Geist 400 · 13.5 / 1.45', <p className="t-summary">{samples.summary}</p>],
    ['Section label', 'Plex Mono 400 · 12', <p className="t-label">◇ Top picks ··· #4–8</p>],
    ['Meta', 'Plex Mono 400 · 12', <p className="t-meta">{[samples.source, samples.age, samples.also].filter(Boolean).map((part, i) => <span key={i}>{part}</span>)}</p>],
  ];
  return (
    <Section id="type" title="Type" num="03">
      <div className="lab-families">
        <div><p className="lab-fam lab-fam--display">Instrument Serif</p><p className="lab-cap">The wordmark, the lead and dialog titles: 28px and up, where its hairlines hold.</p></div>
        <div><p className="lab-fam lab-fam--headline">Newsreader</p><p className="lab-cap">Every smaller headline: side cards, posters, topics, sources. A serif made for text, at 500.</p></div>
        <div><p className="lab-fam lab-fam--ui">Geist</p><p className="lab-cap">Everything scanned: list headlines, summaries, controls.</p></div>
        <div><p className="lab-fam lab-fam--mono">IBM Plex Mono</p><p className="lab-cap">Sources, ages, scores, section labels, keys.</p></div>
      </div>

      <h3 className="lab-h3">The scale, set with <span id="typeSource">{live || feed.state === 'loading' ? "today's headlines" : 'placeholder text (the feed did not load)'}</span></h3>
      <div className="lab-scale" id="scale">
        {rows.map(([name, spec, sample]) => <div key={name}><p className="lab-cap"><b>{name}</b>{spec}</p>{sample}</div>)}
      </div>
    </Section>
  );
}

/* == 04 Symbols ========================================================== */

const GROUP_NAMES: Record<string, string> = { cat: 'Categories', ui: 'Interface', st: 'Source status', orn: 'Ornaments' };

export function Symbols() {
  const [symbols, setSymbols] = useState<{ id: string; title: string }[]>([]);
  const [size, setSize] = useState('24');
  const [stroke, setStroke] = useState('1.5');
  const [custom, setCustom] = useState(false);
  useEffect(() => {
    fetch(SPRITE).then((r) => r.text()).then((text) => {
      const sprite = new DOMParser().parseFromString(text, 'image/svg+xml');
      setSymbols([...sprite.querySelectorAll('symbol')].map((node) => ({
        id: node.id, title: node.querySelector('title')?.textContent || '',
      })));
    }).catch(() => {});
  }, []);
  const groups: Record<string, { id: string; title: string }[]> = {};
  symbols.forEach((s) => { (groups[s.id.split('-')[0]] ||= []).push(s); });
  const categories = window.HSDesign?.categories || [];
  return (
    <Section id="symbols" title="Symbols" num={<span id="symCount">04</span>}>
      <div className="lab-controls">
        <Seg id="symSize" label="Symbol size" value={size} onChange={(v) => { setSize(v); setCustom(true); }} options={[['16', '16'], ['24', '24'], ['48', '48']]} />
        <Seg id="symStroke" label="Stroke" value={stroke} onChange={(v) => { setStroke(v); setCustom(true); }} options={[['1', 'Fine'], ['1.5', 'Regular'], ['2', 'Bold']]} />
        <p className="lab-cap">{symbols.length
          ? `${symbols.length} marks on one 24-unit grid with one stroke. Size and stroke change the whole set at once.`
          : 'One 24-unit grid, one stroke. Size and stroke change the whole set at once.'}</p>
      </div>
      <div id="symbolGroups" style={custom ? { '--lab-sym-size': size + 'px', '--hs-sym-stroke': stroke } as CSSProperties : undefined}>
        {Object.entries(groups).map(([prefix, items]) => (
          <div className="lab-symgroup" key={prefix}><h3>{(GROUP_NAMES[prefix] || prefix) + ' · ' + items.length}</h3>
            <div className="lab-symgrid">{items.map((s) => {
              const category = prefix === 'cat' ? categories.find((c) => c.symbol === s.id) : null;
              return (
                <div key={s.id} className={'lab-sym ' + (category ? 'hs-cut hs-inked hs-ink-' + category.ink : 'hs-cut')}>
                  <Icon id={s.id} />
                  <p className="lab-sym__id">{s.id}<span>{s.title}</span></p>
                </div>
              );
            })}</div></div>
        ))}
      </div>
    </Section>
  );
}

/* == 05 Shape ============================================================ */

export function Shape() {
  return (
    <Section id="shape" title="Shape" num="05">
      <div className="lab-shapes">
        <figure>
          <div className="lab-seams">
            <div className="hs-cut hs-inked hs-ink-orange"></div>
            <div className="hs-cut hs-inked hs-ink-blue"></div>
            <div className="hs-cut hs-inked hs-ink-olive"></div>
            <div className="hs-cut hs-sanded"></div>
          </div>
          <figcaption className="lab-cap">Cards: 12px cut, 2px seams. Controls use a 7px cut.</figcaption>
        </figure>
        <figure>
          <div className="hs-frame lab-frame"><span className="hs-frame__ticks"></span><Icon id="cat-bigtech" /></div>
          <figcaption className="lab-cap">A picture in corner ticks over a 7px dot grid.</figcaption>
        </figure>
        <figure>
          <div className="lab-rules-demo">
            <div className="lab-rule lab-rule--strong"></div>
            <div className="lab-rule"></div>
            <div className="lab-rule lab-rule--dotted"></div>
            <div className="lab-rule lab-rule--anno"></div>
          </div>
          <figcaption className="lab-cap">Rules: ink 1.5px above a list, hairline between rows, dotted inside cards, blue under the masthead.</figcaption>
        </figure>
      </div>
    </Section>
  );
}
