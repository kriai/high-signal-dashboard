// Pieces every lab section uses.
import type { ReactNode } from 'react';
import { Icon } from '@/components/Icon';

export function Section({ id, title, num, children }: { id: string; title: string; num: ReactNode; children: ReactNode }) {
  return (
    <section className="lab-sec" id={id} aria-labelledby={id + '-h'}>
      <div className="hs-seclabel"><Icon id="ui-marker" className="hs-symbol--sm" />
        <h2 id={id + '-h'}>{title}</h2><span className="hs-seclabel__leader"></span><span>{num}</span></div>
      {children}
    </section>
  );
}

/** A row of radio buttons, the lab's segmented control. */
export function Seg<T extends string | number>({ label, options, value, onChange, id }: {
  label: string; options: [T, string][]; value: T; onChange: (value: T) => void; id?: string;
}) {
  return (
    <div className="lab-seg" role="radiogroup" aria-label={label} id={id}>
      {options.map(([v, text]) => (
        <button key={String(v)} type="button" role="radio" aria-checked={v === value ? 'true' : 'false'} data-v={v}
          onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}

// A token's value as tokens.css writes it. The build's CSS minifier shortens
// and lowercases colours (#222222 becomes #222), so hex is spelled out again.
export function token(name: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const short = value.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
  if (short) return ('#' + short[1] + short[1] + short[2] + short[2] + short[3] + short[3]).toUpperCase();
  return /^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : value;
}
