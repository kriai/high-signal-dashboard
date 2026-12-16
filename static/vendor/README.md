# Vendored libraries

Copied in as files, which the graphics modules in `static/js/gfx` import and
Vite bundles into the pages. Update by replacing the files from the named npm
release; do not edit them in place.

| Directory | Package | Version | Files | License |
|---|---|---|---|---|
| `anime/` | `animejs` | 5.0.0 | `dist/bundles/anime.esm.min.js` | MIT |
| `paper-shaders/` | `@paper-design/shaders` | 0.0.84 | `dist/shader-mount.js`, `dist/vertex-shader.js` (source map comments removed) | Apache-2.0 |
| `thinking-orbs/` | `thinking-orbs` | 0.3.2 | `dist/index-B8WsUNf5.js` as `engine.js` (a source header added) | MIT |

Only Paper Shaders' renderer (`ShaderMount`) is taken; the halftone band's
fragment shader is our own, in `static/js/gfx/band.js`.

Only Thinking Orbs' geometry is taken (the shared chunk behind its
`thinking-orbs/engine` export, so its exports keep the bundler's short names);
the painting, in our inks, is `static/js/gfx/orb.js`. The border beam in
`static/js/gfx/beam.js` is our own, after libraries.dev's Border beam.
