# Vendored libraries

Copied in as files so the Flask app and the Worker serve them with no build
step. Update by replacing the files from the named npm release; do not edit
them in place.

| Directory | Package | Version | Files | License |
|---|---|---|---|---|
| `anime/` | `animejs` | 5.0.0 | `dist/bundles/anime.esm.min.js` | MIT |
| `paper-shaders/` | `@paper-design/shaders` | 0.0.84 | `dist/shader-mount.js`, `dist/vertex-shader.js` (source map comments removed) | Apache-2.0 |

Only Paper Shaders' renderer (`ShaderMount`) is taken; the halftone band's
fragment shader is our own, in `static/js/gfx/band.js`.
