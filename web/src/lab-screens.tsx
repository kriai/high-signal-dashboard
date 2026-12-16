// /lab-screens: the real reader, shown in /lab's preview frames (section 09)
// and openable on its own. It reads the same published feed and behaves
// exactly like /, but keeps reading state in memory, so trying it never
// touches the real page's read, hidden or pinned lists.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/styles/app.css';
import { App } from '@/app/App';
import { useMemoryStorage } from '@/lib/storage';
import { applyTheme } from '@/state/actions';
import { startStore } from '@/state/initial';
import { openSources } from '@/state/sources';

useMemoryStorage();
startStore();

// /lab's theme switch reaches its preview frames as a message.
window.addEventListener('message', (event) => {
  const theme = (event.data as { hsTheme?: string } | null)?.hsTheme;
  if (event.origin !== location.origin || (theme !== 'light' && theme !== 'dark')) return;
  applyTheme(theme);
});

if (import.meta.env.DEV || import.meta.env.VITE_HS_HOOKS) Object.assign(window, { __hs: { openSources } });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
