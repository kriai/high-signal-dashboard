import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/styles/app.css';
import { App } from '@/app/App';
import { startStore } from '@/state/initial';
import { openSources } from '@/state/sources';

startStore();

// The sources dialog has no way in from the page (the status chip that led
// to it is parked); in development, or a build made with VITE_HS_HOOKS=1,
// it opens from the console with __hs.openSources().
if (import.meta.env.DEV || import.meta.env.VITE_HS_HOOKS) Object.assign(window, { __hs: { openSources } });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
