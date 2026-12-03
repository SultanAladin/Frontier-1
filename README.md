# Frontier
General Purpose Editor

## Level 2 — "Leviathan-9 Descent" (WebGPU demo)

A race/navigate course through a collapsing megaship falling through Earth's
atmosphere, rendered with WebGPU. Six AI ghost pilots race the course while you
spectate with an Unreal-style WASD fly camera (or fly it yourself).

- **Run**: `node level2/tools/bundle.mjs` then serve the folder, e.g.
  `python3 -m http.server 8000 --bind 0.0.0.0 -d level2` → open
  `http://localhost:8000/` (needs a WebGPU browser: Chrome/Edge 113+,
  Firefox 141+, Safari 26+).
- **Docs**: [`docs/level2-design.md`](docs/level2-design.md) — full design,
  systems, uniform contracts, validation status.
- **Tests**: `node test/smoke.mjs` (headless sim regression),
  `node level2/tools/bundle-check.mjs` (bundle boot check),
  `node level2/tools/wgsl-check.mjs <naga-bin>` (shader validation).