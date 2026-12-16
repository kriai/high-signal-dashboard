// The reader (/) is a Vite + React app in web/. It builds into dist/, the
// directory Wrangler serves as static assets; scripts/build_static.py then
// adds the /lab pages and static/ beside it (they stay on the old code until
// they are ported).
//
// `npm run dev` runs this with /api and /feed.xml (and the lab pages)
// proxied to `wrangler dev`, and /static served straight from the repo, so
// the sprite and the lab files are the same ones the build ships.

import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));
const staticDir = resolve(root, 'static');
const worker = process.env.WRANGLER_URL || 'http://127.0.0.1:8787';

const TYPES: Record<string, string> = {
  '.svg': 'image/svg+xml', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
};

// Dev only: /static/* from the repo's static/ directory, as the build will
// serve it from dist/static/.
function serveStatic(): Plugin {
  return {
    name: 'high-signal-static',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/static', (req, res, next) => {
        const path = normalize(decodeURIComponent((req.url || '/').split('?')[0]));
        const file = join(staticDir, path);
        if (!file.startsWith(staticDir) || !existsSync(file) || !statSync(file).isFile()) return next();
        res.setHeader('Content-Type', TYPES[extname(file)] || 'application/octet-stream');
        createReadStream(file).pipe(res);
      });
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
  },
  server: {
    port: 5173,
    fs: { allow: [root] },
    // changeOrigin, so WRANGLER_URL can also be a deployed Worker.
    proxy: {
      '/api': { target: worker, changeOrigin: true },
      '/feed.xml': { target: worker, changeOrigin: true },
      '^/lab': { target: worker, changeOrigin: true },
    },
  },
  preview: { port: 4173 },
});
