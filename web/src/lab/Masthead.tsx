// The lab's masthead: its own band, the reduced-motion preview, the theme
// switch, and section tabs that follow the section in view.
import { useEffect, useState } from 'react';
import { forceStill } from '@static/js/gfx/core.js';
import { Icon } from '@/components/Icon';
import { Band } from '@/gfx/pictures';
import { applyTheme } from '@/state/actions';
import { useApp } from '@/state/store';

export const SECTIONS: [string, string][] = [
  ['direction', 'Direction'], ['colour', 'Colour'], ['type', 'Type'], ['symbols', 'Symbols'],
  ['shape', 'Shape'], ['generators', 'Generators'], ['motion', 'Motion'], ['components', 'Components'],
  ['screens', 'Screens'], ['orbs', 'Orbs'], ['beam', 'Beam'],
];

function useSectionInView(): string | null {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => { if (entry.isIntersecting) setCurrent(entry.target.id); });
    }, { rootMargin: '-20% 0px -70% 0px' });
    document.querySelectorAll('.lab-sec').forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);
  return current;
}

export function LabMasthead() {
  const theme = useApp((s) => s.theme);
  const [still, setStill] = useState(false);
  const current = useSectionInView();
  return (
    <header className="lab-mast">
      <div className="lab-mast__row">
        <p className="lab-mast__word">High Signal <em>Lab</em></p>
        <Band className="lab-mast__band" />
      </div>
      <div className="lab-mast__info">
        <span>Design system · work in progress · not linked from the app</span>
        <div className="lab-mast__tools">
          <button className="lab-btn hs-cut-sm" id="stillBtn" type="button" aria-pressed={still ? 'true' : 'false'}
            title="Show what readers who ask for reduced motion see"
            onClick={() => { setStill(!still); forceStill(!still); }}>
            <Icon id="ui-hide" />
            <span>Reduced motion</span>
          </button>
          <button className="lab-btn hs-cut-sm" id="themeBtn" type="button"
            onClick={() => applyTheme(theme === 'dark' ? 'light' : 'dark')}>
            <Icon id="ui-theme" />
            <span id="themeLabel">{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </div>
      <nav className="lab-tabs" aria-label="Sections">
        {SECTIONS.map(([id, name], i) => (
          <a key={id} className="lab-tab hs-cut-sm" href={'#' + id}
            aria-current={current === null ? undefined : String(current === id) as 'true' | 'false'}>
            {name} <span>{String(i + 1).padStart(2, '0')}</span>
          </a>
        ))}
        <span className="lab-tabs__fill hs-cut-sm"></span>
      </nav>
    </header>
  );
}
