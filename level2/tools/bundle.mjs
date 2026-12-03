// ============================================================================
// bundle.mjs — concatenates the ES modules in level2/src into a single
// self-contained index.html (inline CSS + one classic <script>, no imports,
// no network). The preview iframe is sandboxed with allow-scripts only and
// opaque origin, so module fetches / CDN resources would fail — everything
// must be inline.
//
//   node level2/tools/bundle.mjs
// ============================================================================

const TEMPLATE = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>FRONTIER — LEVEL 2 : LEVIATHAN-9 DESCENT</title>
<style>
  :root {
    --cy: #57e6ff; --cy-dim: #2b8ba3; --am: #ffb347; --red: #ff5470;
    --bg: #04070c; --panel: rgba(6, 14, 22, 0.72); --line: rgba(87, 230, 255, 0.22);
  }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: 100%; height: 100%; overflow: hidden; background: var(--bg); }
  body { font-family: ui-monospace, 'Cascadia Mono', 'Segoe UI Mono', Menlo, Consolas, monospace; color: #cfe9f2; }
  #view { position: fixed; inset: 0; width: 100vw; height: 100vh; display: block; background: #000; }

  /* ---------- atmosphere overlays ---------- */
  #fx-vignette { position: fixed; inset: 0; pointer-events: none; z-index: 2;
    background: radial-gradient(ellipse at center, transparent 58%, rgba(0,0,0,0.55) 100%); }
  #fx-scan { position: fixed; inset: 0; pointer-events: none; z-index: 3; opacity: 0.16;
    background: repeating-linear-gradient(0deg, transparent 0 2px, rgba(120,220,255,0.05) 2px 3px); }

  /* ---------- HUD ---------- */
  #hud { position: fixed; inset: 0; pointer-events: none; z-index: 5; }
  .panel { position: absolute; background: var(--panel); border: 1px solid var(--line);
    border-radius: 4px; padding: 10px 12px; backdrop-filter: blur(3px); }
  .panel h3 { font-size: 10px; letter-spacing: 2px; color: var(--cy); margin-bottom: 8px; font-weight: 600; }

  #telemetry { top: 14px; left: 14px; min-width: 240px; }
  .trow { display: flex; justify-content: space-between; gap: 18px; font-size: 11px; line-height: 1.75; }
  .trow .k { color: #6d8b99; letter-spacing: 1px; }
  .trow .v { color: #dff4fb; font-variant-numeric: tabular-nums; }
  .v.bad { color: var(--red); } .v.warn { color: var(--am); }
  #t-mode { color: var(--am); }

  #standings { top: 14px; right: 14px; min-width: 250px; }
  .stand-row { display: flex; align-items: center; gap: 8px; font-size: 11px; line-height: 1.9; }
  .stand-row .rank { width: 14px; color: #6d8b99; }
  .stand-row .dot { width: 8px; height: 8px; border-radius: 50%; box-shadow: 0 0 6px currentColor; }
  .stand-row .rname { flex: 1; letter-spacing: 1px; color: #dff4fb; }
  .stand-row .rstat { color: #8fb4c2; font-variant-numeric: tabular-nums; }

  #feed { left: 14px; bottom: 64px; max-width: 460px; }
  #feed h3 { margin-bottom: 4px; }
  .feed-line { font-size: 10.5px; line-height: 1.7; color: #9fc3d0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .feed-line.warn { color: var(--am); }
  .feed-line.crit { color: var(--red); }

  #progress { left: 50%; transform: translateX(-50%); bottom: 14px; width: min(640px, 60vw); text-align: center; }
  #prog-track { height: 6px; background: rgba(87,230,255,0.10); border: 1px solid var(--line); border-radius: 3px; overflow: hidden; }
  #prog-fill { height: 100%; width: 0%; background: linear-gradient(90deg, var(--cy-dim), var(--cy)); box-shadow: 0 0 10px var(--cy); transition: width 0.15s linear; }
  #prog-label { font-size: 9.5px; letter-spacing: 2px; color: #7fa8b8; margin-top: 6px; }

  #hint { right: 14px; bottom: 14px; font-size: 10px; line-height: 1.8; color: #6d8b99; text-align: right; }
  #hint b { color: #bfe6f2; font-weight: 600; }

  /* ---------- overlays ---------- */
  .overlay { position: fixed; inset: 0; z-index: 10; display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 18px; text-align: center;
    background: rgba(2, 5, 9, 0.82); backdrop-filter: blur(4px); cursor: pointer; }
  .overlay.hidden { display: none; }
  .title { font-size: clamp(22px, 4vw, 44px); letter-spacing: 10px; color: var(--cy);
    text-shadow: 0 0 24px rgba(87,230,255,0.55); font-weight: 700; }
  .subtitle { font-size: 12px; letter-spacing: 4px; color: var(--am); }
  .blurb { max-width: 620px; font-size: 12px; line-height: 1.9; color: #9fc3d0; padding: 0 20px; }
  .controls { display: grid; grid-template-columns: auto auto; gap: 4px 22px; font-size: 11.5px; color: #bfe6f2; text-align: left; }
  .controls .k { color: var(--cy); }
  .cta { margin-top: 8px; font-size: 13px; letter-spacing: 3px; color: #eaffff;
    border: 1px solid var(--line); padding: 10px 26px; border-radius: 3px;
    animation: pulse 1.6s ease-in-out infinite; }
  @keyframes pulse { 0%,100% { box-shadow: 0 0 0 rgba(87,230,255,0.0); } 50% { box-shadow: 0 0 22px rgba(87,230,255,0.35); } }

  #paused { z-index: 9; }
  #paused .title { font-size: 20px; letter-spacing: 6px; }

  #boot { z-index: 11; cursor: default; background: var(--bg); }
  #boot-msg { font-size: 12px; letter-spacing: 3px; color: var(--cy-dim); animation: pulse 1.2s infinite; }

  #fatal { z-index: 20; display: none; cursor: default; background: rgba(10, 2, 4, 0.92); }
  #fatal .title { color: var(--red); text-shadow: 0 0 24px rgba(255,84,112,0.5); font-size: 20px; letter-spacing: 6px; }
  .fatal-msg { max-width: 760px; font-size: 11px; line-height: 1.7; color: #ffb9c6;
    white-space: pre-wrap; text-align: left; padding: 14px 18px; border: 1px solid rgba(255,84,112,0.4);
    border-radius: 4px; max-height: 60vh; overflow: auto; }
</style>
</head>
<body>
<canvas id="view"></canvas>
<div id="fx-vignette"></div>
<div id="fx-scan"></div>

<div id="hud">
  <div class="panel" id="telemetry">
    <h3>LEVIATHAN-9 // TELEMETRY</h3>
    <div class="trow"><span class="k">MODE</span><span class="v" id="t-mode">—</span></div>
    <div class="trow"><span class="k">SPEED</span><span class="v" id="t-speed">—</span></div>
    <div class="trow"><span class="k">POS</span><span class="v" id="t-pos">—</span></div>
    <div class="trow"><span class="k">ZONE</span><span class="v" id="t-zone">—</span></div>
    <div class="trow"><span class="k">PHASE</span><span class="v" id="t-phase">—</span></div>
    <div class="trow"><span class="k">CLOCK</span><span class="v" id="t-clock">—</span></div>
    <div class="trow"><span class="k">ALT</span><span class="v" id="t-alt">—</span></div>
    <div class="trow"><span class="k">VEL</span><span class="v" id="t-vel">—</span></div>
    <div class="trow"><span class="k">HULL</span><span class="v" id="t-hull">—</span></div>
    <div class="trow"><span class="k">PRESS</span><span class="v" id="t-press">—</span></div>
    <div class="trow"><span class="k">GRAV</span><span class="v" id="t-grav">—</span></div>
    <div class="trow"><span class="k">ROLL</span><span class="v" id="t-roll">—</span></div>
    <div class="trow"><span class="k">FPS</span><span class="v" id="t-fps">—</span></div>
  </div>

  <div class="panel" id="standings">
    <h3>GHOST PILOT STANDINGS</h3>
    <div id="stand-list"></div>
  </div>

  <div class="panel" id="feed">
    <h3>SHIP FEED</h3>
    <div id="feed-list"></div>
  </div>

  <div class="panel" id="progress">
    <div id="prog-track"><div id="prog-fill"></div></div>
    <div id="prog-label">AFT HANGAR ▸ — ▸ FORE DECK</div>
  </div>

  <div class="panel" id="hint">
    <b>WASD</b> fly · <b>SPACE/C</b> up/down · <b>SHIFT</b> boost<br>
    <b>MOUSE</b> look · <b>WHEEL</b> speed · <b>F</b> spectate · <b>R</b> reset · <b>ESC</b> release
  </div>
</div>

<div class="overlay hidden" id="paused">
  <div class="title">SIGNAL PAUSED</div>
  <div class="blurb">Pointer released — the ship keeps falling. Click to resume.</div>
</div>

<div class="overlay" id="overlay">
  <div class="title">LEVEL 2 — LEVIATHAN-9</div>
  <div class="subtitle">MEGASHIP DESCENT :: RACE COURSE :: WEBGPU</div>
  <div class="blurb">
    The collapsing megaship is falling through the atmosphere — sections tearing away,
    cargo adrift, airlocks cycling, hull windows showing space giving way to plasma fire.
    Six ghost pilots race it from the aft hangar to the fore deck.
    You are a camera: spectate the race, or break formation and fly the wreck yourself.
  </div>
  <div class="controls">
    <span class="k">W A S D</span><span>fly (relative to look)</span>
    <span class="k">SPACE / C</span><span>up / down</span>
    <span class="k">SHIFT</span><span>boost</span>
    <span class="k">MOUSE</span><span>free look</span>
    <span class="k">F</span><span>toggle spectate-follow</span>
    <span class="k">R</span><span>reset camera</span>
  </div>
  <div class="cta">CLICK TO ENTER</div>
</div>

<div class="overlay" id="boot">
  <div class="title" style="font-size:16px; letter-spacing:6px;">FRONTIER</div>
  <div id="boot-msg">LOADING…</div>
</div>

<div class="overlay" id="fatal">
  <div class="title">LAUNCH FAILURE</div>
  <div class="fatal-msg"></div>
</div>

<script>
"use strict";
(function(){
/*__JS__*/
})();
</script>
</body>
</html>
`;
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ORDER = [
  'mathx.js', 'level.js', 'builder.js', 'shaders.js',
  'sim.js', 'gpucore.js', 'renderer.js', 'main.js',
];

let js = '';
for (const f of ORDER) {
  let src = readFileSync(join(root, 'src', f), 'utf8');
  // strip ESM imports (single- or multi-line)
  src = src.replace(/import\s*\{[\s\S]*?\}\s*from\s*['"][^'"]+['"];?/g, '');
  // de-export top-level declarations
  src = src.replace(/^export\s+/gm, '');
  js += `\n// ======== ${f} ========\n` + src + '\n';
}

if (js.includes('</script')) throw new Error('JS contains a </script sequence');

const html = TEMPLATE.replace('/*__JS__*/', () => js);
if (html.includes('/*__JS__*/')) throw new Error('placeholder not replaced');
writeFileSync(join(root, 'index.html'), html);
console.log('wrote', join(root, 'index.html'), (html.length / 1024).toFixed(0) + ' KB');

