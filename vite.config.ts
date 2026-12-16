// Three pages, one Vite + React build in web/: the reader (/), the design
// lab (/lab) and the lab's live screens (/lab-screens). It builds into dist/,
// the directory Wrangler serves as static assets; Workers Static Assets
// answers /lab with lab.html.
//
// The few files pages ask for by URL (the icon sprite, the favicon, the
// manifest) stay in static/ and are copied to dist/static/. `npm run dev`
// serves them from there, with /api and /feed.xml proxied to `wrangler dev`.

import { copyFileSync, createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));
const staticDir = resolve(root, 'static');
const worker = process.env.WRANGLER_URL || 'http://127.0.0.1:8787';

// Served by URL rather than bundled. symbols.svg is generated
// (scripts/design_symbols.py) and referenced by <use href>.
const STATIC_FILES = ['symbols.svg', 'favicon.svg', 'manifest.webmanifest'];

const TYPES: Record<string, string> = {
  '.svg': 'image/svg+xml', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
};

// /static/<file> from the repo's static/ directory: served in dev, copied
// into dist/static/ by the build.
function serveStatic(): Plugin {
  return {
    name: 'high-signal-static',
    configureServer(server) {
      // /lab and /lab-screens, as Workers Static Assets answers them.
      server.middlewares.use((req, _res, next) => {
        const [path, query] = (req.url || '/').split('?');
        if (path === '/lab' || path === '/lab-screens') req.url = path + '.html' + (query ? '?' + query : '');
        next();
      });
      server.middlewares.use('/static', (req, res, next) => {
        const path = normalize(decodeURIComponent((req.url || '/').split('?')[0])).replace(/^\/+/, '');
        const file = join(staticDir, path);
        if (!STATIC_FILES.includes(path) || !existsSync(file) || !statSync(file).isFile()) return next();
        res.setHeader('Content-Type', TYPES[extname(file)] || 'application/octet-stream');
        createReadStream(file).pipe(res);
      });
    },
    writeBundle(options) {
      const out = join(options.dir || resolve(root, 'dist'), 'static');
      mkdirSync(out, { recursive: true });
      STATIC_FILES.forEach((name) => copyFileSync(join(staticDir, name), join(out, name)));
    },
  };
}

export default defineConfig({
  root: resolve(root, 'web'),
  publicDir: false,
  plugins: [react(), tailwindcss(), serveStatic()],
  resolve: {
    alias: {
      '@': resolve(root, 'web/src'),
      '@static': staticDir,
    },
  },
  build: {
    outDir: resolve(root, 'dist'),
    emptyOutDir: true,
    target: 'es2022',
    assetsDir: 'assets',
    rolldownOptions: {
      input: {
        index: resolve(root, 'web/index.html'),
        lab: resolve(root, 'web/lab.html'),
        'lab-screens': resolve(root, 'web/lab-screens.html'),
      },
    },
  },
  server: {
    port: 5173,
    fs: { allow: [root] },
    // changeOrigin, so WRANGLER_URL can also be a deployed Worker.
    proxy: {
      '/api': { target: worker, changeOrigin: true },
      '/feed.xml': { target: worker, changeOrigin: true },
    },
  },
  preview: { port: 4173 },
});
