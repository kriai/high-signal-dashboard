// /lab: the design system's specimen page. Everything it shows is read from
// the tokens, the sprite, categories.js and the reader's own components, so
// the page cannot drift from the files the app uses. Reading state is kept
// in memory (lib/storage.ts), so trying things here never changes the real
// page; the theme is shared with it on purpose.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/styles/lab.css';
import { setSprite } from '@static/js/gfx/generators.js';
import { SPRITE } from '@/components/Icon';
import { Toasts } from '@/components/Toasts';
import { useMemoryStorage } from '@/lib/storage';
import { applyTheme, storedTheme } from '@/state/actions';
import { startStore } from '@/state/initial';
import { Colour, Direction, Shape, Symbols, Type } from './Basics';
import { Components } from './Components';
import { useFeed } from './feed';
import { Generators, Motion } from './Graphics';
import { Beam, Orbs, Screens } from './Live';
import { LabMasthead } from './Masthead';

useMemoryStorage();
startStore({ status: 'loading' });
setSprite(SPRITE);
applyTheme(storedTheme());

function Lab() {
  const feed = useFeed();
  return (
    <>
      <LabMasthead />
      <main className="lab">
        <Direction />
        <Colour />
        <Type feed={feed} />
        <Symbols />
        <Shape />
        <Generators feed={feed} />
        <Motion feed={feed} />
        <Components feed={feed} />
        <Screens />
        <Orbs />
        <Beam />
      </main>
      <Toasts />
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Lab />
  </StrictMode>,
);
