#!/usr/bin/env node
// `npm run dev`: the reader on Vite (http://localhost:5173, with hot reload)
// in front of `wrangler dev` (the Worker API on :8787). Vite proxies /api,
// /feed.xml and the lab pages to Wrangler (vite.config.ts), so the reader
// talks to the same Worker it is deployed with.
//
// Wrangler serves dist/ as its assets, so the lab pages are built into it
// first. Set WRANGLER_URL to point Vite at another Worker instead.
import { spawn, spawnSync } from 'node:child_process';

const build = spawnSync('python3', ['scripts/build_static.py'], { stdio: 'inherit' });
if (build.status !== 0) process.exit(build.status ?? 1);

const children = [];
const run = (command, args, onExit) => {
  const child = spawn(command, args, { stdio: 'inherit', shell: process.platform === 'win32' });
  child.on('exit', onExit);
  children.push(child);
  return child;
};

// Vite going ends the session. Wrangler going does not: the reader still
// loads, and the message says how to point it at another Worker.
const vite = run('npx', ['vite'], (code) => {
  children.forEach((child) => child !== vite && child.kill());
  process.exit(code ?? 0);
});
if (!process.env.WRANGLER_URL) {
  run('npx', ['wrangler', 'dev', '--port', '8787'], (code) => {
    if (code) {
      console.error('\nwrangler dev stopped, so /api has nothing to answer it. Vite is still up;\n' +
        'to read from a deployed Worker instead, run:\n' +
        '  WRANGLER_URL=https://high-signal-dashboard.krishayd.workers.dev npm run dev\n');
    }
  });
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => children.forEach((child) => child.kill(signal)));
}
