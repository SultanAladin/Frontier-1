// Glimmer Legends — a 3D platformer for lobby waits (Game Center), in the spirit of Rayman Legends.
// The world, hero, enemies and props are real 3D models rendered with WebGL2 (see glimmer3d.js +
// gfx/gl3d.js: sun shadows, fog, ink outlines, a camera that flies in, leads your run and orbits you on
// stage clear). Movement stays on one plane like Rayman Legends. If WebGL2 is unavailable, the original
// painted 2.5D canvas renderer below is used as a fallback:
//   • platforms are extruded blocks (grass top face, soil front face, side walls) seen from slightly above;
//   • the background is built from hills and billboards placed at real depths (parallax, haze and
//     depth-of-field blur come from the projection), with blurred foreground foliage in front of the camera;
//   • light shafts, floating motes and a vignette make it look painted.
// Hero "Pip" is limbless (floating gloves & sneakers): run (auto-sprint), jump, wall-slide & wall-jump,
// helicopter-hair glide (updrafts lift you), and a punch that can be charged. Punched/stomped enemies are
// trapped in bubbles that pop into Lums. Collect Lums (red King Lums double them for a while), break the
// 3 cages per stage to free the Teensies, bounce on mushrooms, ride moving planks, reach the trophy.
// Game contract: create(host, api) -> { pause(), resume(), destroy(), restart() }.
// C++ port: the same projection (k(z) = F / (D + z)) maps 1:1 onto a perspective camera; billboards and
// block faces become quads, sprites are pre-baked textures.
import { h, fitCanvas, Loop, clamp, seeded } from '../core/util.js';
import { Sound } from '../core/sound.js';
import { createGlimmerScene } from './glimmer3d.js';

/* --------------------------------- tuning --------------------------------- */
const T = 64, ROWS = 14, VIS = 10.2;                  // tile size (world units), level height, visible rows
const ZF = -44, ZB = 118, CAM_D = 1000, EYE = 170;    // block front/back depth, camera distance, eye height above the look-at point
const G = 2700, JUMP = 1040, RUN = 430, SPRINT = 560, ACC = 3000, AIR = 2100, FRIC = 2900;
const GLIDE = 150, WALL_SLIDE = 190, SPRING = 1520, WIND_LIFT = 360;
const INK = '#1d1233';
const G0 = (ROWS - 4) * T;                             // default ground height

/* --------------------------------- biomes --------------------------------- */
const BIOMES = [
  {
    name: 'Jungle Grove', sky: ['#4fb8f0', '#a6e4ff', '#fff1c4'], sun: '#fffbe2', fog: '#dff5dc', ray: '255,244,196',
    ridges: [
      { z: 7200, base: 300, amp: 1700, f: 1 / 2400, c: ['#a7d9cf', '#e6f6e4'], blur: 2.5, fog: 0.55 },
      { z: 3400, base: 470, amp: 1000, f: 1 / 1400, c: ['#6dbd96', '#cdeccf'], props: ['tree', 'tree', 'mush', 'tree'], gap: 540, sc: 1.25, blur: 1.6, fog: 0.38 },
      { z: 1500, base: 400, amp: 480, f: 1 / 820, c: ['#3c9a64', '#9fd7a8'], props: ['tree', 'fern', 'mush', 'bush'], gap: 380, sc: 0.85, blur: 0.8, fog: 0.18 },
      { z: 520, base: 280, amp: 170, f: 1 / 460, c: ['#2a6c45', '#4f9a68'], props: ['bush', 'fern', 'rock', 'bush'], gap: 250, sc: 0.62, blur: 0, fog: 0.05 },
    ],
    soil: ['#7c4a28', '#4c2914', '#a46c3c'], grass: ['#a6ea52', '#5fbf38', '#d6fa86'], plank: ['#d39552', '#8a5a2c'], thorn: ['#7a3fbf', '#c08cff'],
    canopy: ['#2c9244', '#69cd4b', '#b6f070'], trunk: ['#6b4631', '#3f281b'], accent: ['#ff5a8a', '#ffd23f', '#ffffff', '#ff8a3d'], fg: ['#123a22', '#1f5a33'], mote: '255,250,200',
  },
  {
    name: 'Twilight Ruins', sky: ['#1b1446', '#5d3c8f', '#ffa27c'], sun: '#ffe6c8', fog: '#8f6fb0', ray: '255,206,170',
    ridges: [
      { z: 7200, base: 260, amp: 1500, f: 1 / 2100, c: ['#6c5296', '#a383b8'], blur: 2.5, fog: 0.5 },
      { z: 3400, base: 430, amp: 900, f: 1 / 1300, c: ['#4a3a7a', '#86689e'], props: ['column', 'column', 'crystal', 'tree'], gap: 560, sc: 1.2, blur: 1.6, fog: 0.36 },
      { z: 1500, base: 390, amp: 440, f: 1 / 800, c: ['#33285e', '#5f4a86'], props: ['column', 'lantern', 'crystal', 'bush'], gap: 400, sc: 0.85, blur: 0.8, fog: 0.16 },
      { z: 520, base: 280, amp: 170, f: 1 / 460, c: ['#221a42', '#3a2d62'], props: ['bush', 'lantern', 'rock', 'fern'], gap: 260, sc: 0.62, blur: 0, fog: 0.04 },
    ],
    soil: ['#4f3f72', '#2a2046', '#6d5a96'], grass: ['#5ff0d2', '#26a596', '#b4fff0'], plank: ['#a07a5a', '#5e4430'], thorn: ['#ff4d8d', '#ffb0d0'],
    canopy: ['#2a6a7a', '#3fa3a0', '#7fe0c8'], trunk: ['#4a3a5a', '#2a2036'], accent: ['#ffd23f', '#5ff0d2', '#ffffff', '#ff8a3d'], fg: ['#120c26', '#22184a'], mote: '255,214,150',
  },
  {
    name: 'Cloud Peaks', sky: ['#2f86e6', '#8ccfff', '#eaf8ff'], sun: '#ffffff', fog: '#e4f3ff', ray: '255,255,255',
    ridges: [
      { z: 7200, base: 380, amp: 1900, f: 1 / 2000, c: ['#c9def2', '#f2f9ff'], blur: 2.5, fog: 0.5, snow: true },
      { z: 3400, base: 430, amp: 900, f: 1 / 1300, c: ['#93badf', '#dcecfa'], props: ['island', 'cloud', 'column', 'island'], gap: 600, sc: 1.2, blur: 1.6, fog: 0.34, snow: true },
      { z: 1500, base: 420, amp: 320, f: 1 / 700, c: ['#f4f8ff', '#ffffff'], props: ['cloud', 'island', 'cloud'], gap: 420, sc: 0.9, blur: 0.8, fog: 0.1, cloudy: true },
      { z: 520, base: 330, amp: 120, f: 1 / 380, c: ['#ffffff', '#eaf4ff'], props: ['cloud', 'cloud'], gap: 300, sc: 0.7, blur: 0, fog: 0, cloudy: true },
    ],
    soil: ['#d9c49a', '#a4855a', '#f0dcb4'], grass: ['#7fe3a0', '#3fb878', '#c4ffd8'], plank: ['#ff8a5a', '#b4502e'], thorn: ['#3a6fd8', '#9cc4ff'],
    canopy: ['#3fb878', '#7fe3a0', '#c4ffd8'], trunk: ['#9a7a5a', '#6a4e36'], accent: ['#ff5a8a', '#ffd23f', '#ffffff', '#5ab4ff'], fg: ['#c8dcf0', '#ffffff'], mote: '255,255,255',
  },
];

/* --------------------------------- helpers -------------------------------- */
const hash = (i, s = 0) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
const smooth = (t) => t * t * (3 - 2 * t);
const noise = (x, s) => { const i = Math.floor(x), f = x - i; return hash(i, s) + (hash(i + 1, s) - hash(i, s)) * smooth(f); };
const fbm = (x, s) => noise(x, s) * 0.62 + noise(x * 2.13, s + 7) * 0.27 + noise(x * 4.7, s + 13) * 0.11;
const mix = (a, b, t) => { const p = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; const A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`; };
const keys = new Set();
const kd = (e) => { if (e.target?.matches?.('input,textarea')) return; keys.add(e.key.toLowerCase()); if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(e.key.toLowerCase())) e.preventDefault(); };
const ku = (e) => keys.delete(e.key.toLowerCase());

/* ---------------------------- sprite baking ------------------------------- */
// Billboards are drawn once per biome/layer into offscreen canvases (with that layer's haze and blur baked in).
const spriteCache = new Map();
function bake(key, w, hgt, draw, blur, fogCol, fog) {
  if (spriteCache.has(key)) return spriteCache.get(key);
  const pad = Math.ceil(blur * 3) + 2;
  const a = document.createElement('canvas'); a.width = w + pad * 2; a.height = hgt + pad * 2;
  const g = a.getContext('2d'); g.translate(pad, pad); draw(g, w, hgt);
  if (fog > 0) { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = fog; g.fillStyle = fogCol; g.fillRect(-pad, -pad, a.width, a.height); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  let out = a;
  if (blur > 0) { out = document.createElement('canvas'); out.width = a.width; out.height = a.height; const o = out.getContext('2d'); o.filter = `blur(${blur}px)`; o.drawImage(a, 0, 0); }
  const s = { c: out, pad, w, h: hgt };
  if (window.createImageBitmap) createImageBitmap(out).then((b) => (s.bm = b), () => {});
  spriteCache.set(key, s); return s;
}
// Pre-scaled copies: the software / low-end GPU path chokes on large per-frame downscales, so each baked
// sprite keeps cached copies at quantised screen scales (≈15 % steps) and draws from the nearest larger one.
function atScale(s, sc) {
  if (sc >= 0.9) return s.bm || s.c;
  const q = Math.pow(1.15, Math.ceil(Math.log(sc) / Math.log(1.15)));
  s.m = s.m || new Map();
  let c = s.m.get(q);
  if (!c) { c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(s.c.width * q)); c.height = Math.max(1, Math.ceil(s.c.height * q)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(s.c, 0, 0, c.width, c.height); s.m.set(q, c);
    // swap in an ImageBitmap once decoded: canvas→canvas draws force a flush per call on some GPU/software paths
    if (window.createImageBitmap) createImageBitmap(c).then((b) => s.m.set(q, b), () => {}); }
  return c;
}
const blob = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const ART = {
  tree(g, w, H, B, r) {
    const tx = w / 2 + (r() - 0.5) * 30;
    g.fillStyle = B.trunk[0]; g.beginPath(); g.moveTo(tx - 26, H); g.bezierCurveTo(tx - 18, H * 0.7, tx - 30 + r() * 20, H * 0.5, tx - 10, H * 0.34); g.lineTo(tx + 12, H * 0.34); g.bezierCurveTo(tx + 26, H * 0.55, tx + 14, H * 0.72, tx + 30, H); g.fill();
    g.fillStyle = B.trunk[1]; g.beginPath(); g.moveTo(tx + 6, H); g.bezierCurveTo(tx + 14, H * 0.7, tx + 4, H * 0.5, tx + 10, H * 0.36); g.lineTo(tx + 14, H * 0.36); g.bezierCurveTo(tx + 24, H * 0.56, tx + 14, H * 0.72, tx + 30, H); g.fill();
    const n = 6 + Math.floor(r() * 3), cy = H * 0.3;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, rr = w * (0.16 + r() * 0.08); blob(g, w / 2 + Math.cos(a) * w * 0.24, cy + Math.sin(a) * H * 0.12, rr, B.canopy[0]); }
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.4, rr = w * (0.12 + r() * 0.06); blob(g, w / 2 + Math.cos(a) * w * 0.18 - 8, cy + Math.sin(a) * H * 0.08 - 14, rr, B.canopy[1]); }
    for (let i = 0; i < 4; i++) blob(g, w / 2 - w * 0.12 + r() * w * 0.14, cy - H * 0.08 + r() * 20, w * 0.06, B.canopy[2]);
  },
  mush(g, w, H, B, r) {
    const cx = w / 2; g.fillStyle = '#f4ead2'; g.beginPath(); g.moveTo(cx - 22, H); g.quadraticCurveTo(cx - 8, H * 0.6, cx - 16, H * 0.42); g.lineTo(cx + 16, H * 0.42); g.quadraticCurveTo(cx + 6, H * 0.6, cx + 24, H); g.fill();
    g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(cx + 4, H * 0.44, 12, H * 0.56);
    const cap = B.accent[0]; g.fillStyle = cap; g.beginPath(); g.ellipse(cx, H * 0.42, w * 0.46, H * 0.3, 0, Math.PI, 0); g.quadraticCurveTo(cx, H * 0.5, cx - w * 0.46, H * 0.42); g.fill();
    g.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 6; i++) blob(g, cx - w * 0.3 + r() * w * 0.6, H * 0.2 + r() * H * 0.16, 6 + r() * 9, 'rgba(255,255,255,.85)');
  },
  fern(g, w, H, B, r) {
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.32 + (r() - 0.5) * 0.2, L = H * (0.6 + r() * 0.4);
      g.strokeStyle = i % 2 ? B.canopy[0] : B.canopy[1]; g.lineWidth = 14; g.lineCap = 'round';
      g.beginPath(); g.moveTo(w / 2, H); g.quadraticCurveTo(w / 2 + Math.cos(a) * L * 0.4, H + Math.sin(a) * L * 0.7, w / 2 + Math.cos(a) * L * 0.7, H + Math.sin(a) * L); g.stroke();
    }
  },
  bush(g, w, H, B, r) { for (let i = 0; i < 7; i++) blob(g, w * 0.18 + r() * w * 0.64, H * 0.55 + r() * H * 0.3, w * (0.14 + r() * 0.1), i < 4 ? B.canopy[0] : B.canopy[1]); for (let i = 0; i < 3; i++) blob(g, w * 0.3 + r() * w * 0.4, H * 0.5 + r() * 10, w * 0.06, B.canopy[2]); },
  rock(g, w, H, B, r) { g.fillStyle = mix(B.soil[2], '#8f8f9f', 0.5); g.beginPath(); g.moveTo(w * 0.08, H); g.quadraticCurveTo(w * 0.1, H * 0.4, w * 0.45, H * 0.3); g.quadraticCurveTo(w * 0.9, H * 0.35, w * 0.94, H); g.fill(); g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.ellipse(w * 0.4, H * 0.48, w * 0.2, H * 0.1, -0.3, 0, 7); g.fill(); },
  column(g, w, H, B, r) {
    const cw = w * 0.36, x0 = (w - cw) / 2, top = H * (0.08 + r() * 0.25);
    g.fillStyle = '#b9a9d6'; g.fillRect(x0, top, cw, H - top); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x0 + cw * 0.62, top, cw * 0.38, H - top);
    g.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 1; i < 4; i++) g.fillRect(x0 + (cw / 4) * i - 2, top, 4, H - top);
    g.fillStyle = '#d8cceb'; g.fillRect(x0 - 16, top - 22, cw + 32, 24); g.fillRect(x0 - 10, H - 26, cw + 20, 26);
    g.strokeStyle = B.canopy[1]; g.lineWidth = 7; g.beginPath(); g.moveTo(x0 + 4, top); for (let y = top; y < H; y += 40) g.quadraticCurveTo(x0 + (r() * cw), y + 20, x0 + r() * cw, y + 40); g.stroke();
    if (r() < 0.5) { g.fillStyle = 'rgba(0,0,0,.0)'; g.clearRect(x0 - 20, top - 30, cw * 0.5, 40); }
  },
  crystal(g, w, H, B, r) { for (let i = 0; i < 4; i++) { const x = w * (0.25 + r() * 0.5), hh = H * (0.4 + r() * 0.6), ww = 18 + r() * 22; g.fillStyle = i % 2 ? B.grass[0] : B.accent[1]; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(x - ww, H); g.lineTo(x - ww * 0.5, H - hh * 0.85); g.lineTo(x, H - hh); g.lineTo(x + ww * 0.5, H - hh * 0.85); g.lineTo(x + ww, H); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.moveTo(x - ww * 0.2, H); g.lineTo(x - ww * 0.15, H - hh * 0.8); g.lineTo(x, H - hh); g.lineTo(x + ww * 0.05, H); g.fill(); } g.globalAlpha = 1; },
  lantern(g, w, H, B) {
    const cx = w / 2; g.fillStyle = '#3a2d4a'; g.fillRect(cx - 5, H * 0.25, 10, H * 0.75); g.fillRect(cx - 5, H * 0.25, 46, 8);
    const gl = g.createRadialGradient(cx + 40, H * 0.36, 4, cx + 40, H * 0.36, 90); gl.addColorStop(0, 'rgba(255,200,110,.9)'); gl.addColorStop(1, 'rgba(255,160,80,0)'); g.fillStyle = gl; g.beginPath(); g.arc(cx + 40, H * 0.36, 90, 0, 7); g.fill();
    g.fillStyle = '#ffcf6e'; g.beginPath(); g.roundRect(cx + 28, H * 0.28, 24, 34, 8); g.fill(); g.fillStyle = '#fff4cc'; g.fillRect(cx + 36, H * 0.31, 8, 24);
  },
  island(g, w, H, B, r) {
    const cx = w / 2, ty = H * 0.55;
    g.fillStyle = B.soil[1]; g.beginPath(); g.moveTo(cx - w * 0.42, ty); g.quadraticCurveTo(cx - w * 0.2, H * 0.98, cx, H); g.quadraticCurveTo(cx + w * 0.25, H * 0.95, cx + w * 0.42, ty); g.fill();
    g.fillStyle = B.soil[0]; g.beginPath(); g.moveTo(cx - w * 0.42, ty); g.quadraticCurveTo(cx - w * 0.2, H * 0.85, cx - 10, H * 0.9); g.quadraticCurveTo(cx + w * 0.1, H * 0.75, cx + w * 0.42, ty); g.fill();
    g.fillStyle = B.grass[1]; g.beginPath(); g.ellipse(cx, ty, w * 0.44, 22, 0, 0, 7); g.fill(); g.fillStyle = B.grass[0]; g.beginPath(); g.ellipse(cx, ty - 6, w * 0.4, 14, 0, 0, 7); g.fill();
    g.save(); g.translate(cx - 40, 0); g.scale(0.5, 0.58); ART.tree(g, w * 0.9, H * 0.95, B, r); g.restore();
  },
  cloud(g, w, H, B, r) { for (let i = 0; i < 8; i++) blob(g, w * 0.15 + r() * w * 0.7, H * 0.55 + r() * H * 0.2, w * (0.1 + r() * 0.1), i < 5 ? '#ffffff' : '#f1f7ff'); g.fillStyle = 'rgba(160,190,230,.25)'; g.fillRect(w * 0.1, H * 0.72, w * 0.8, H * 0.05); },
  fgleaf(g, w, H, B, r) {
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.38 + (r() - 0.5) * 0.2, L = H * (0.65 + r() * 0.35), bx = w / 2, by = H;
      const ex = bx + Math.cos(a) * L, ey = by + Math.sin(a) * L, nx = -Math.sin(a) * L * 0.18, ny = Math.cos(a) * L * 0.18;
      g.fillStyle = i % 2 ? B.fg[0] : B.fg[1]; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo((bx + ex) / 2 + nx, (by + ey) / 2 + ny, ex, ey); g.quadraticCurveTo((bx + ex) / 2 - nx, (by + ey) / 2 - ny, bx, by); g.fill();
    }
  },
  vine(g, w, H, B, r) {
    g.strokeStyle = B.fg[0]; g.lineWidth = 10; g.beginPath(); g.moveTo(w / 2, 0); for (let y = 0; y < H; y += 60) g.quadraticCurveTo(w / 2 + (r() - 0.5) * 60, y + 30, w / 2 + (r() - 0.5) * 20, y + 60); g.stroke();
    for (let y = 40; y < H; y += 46) { g.fillStyle = r() < 0.5 ? B.fg[0] : B.fg[1]; const s = r() < 0.5 ? -1 : 1; g.beginPath(); g.ellipse(w / 2 + s * 26, y, 30, 12, s * 0.5, 0, 7); g.fill(); }
  },
};
const SIZES = { tree: [360, 560], mush: [240, 260], fern: [220, 200], bush: [260, 150], rock: [200, 130], column: [220, 620], crystal: [220, 300], lantern: [200, 340], island: [420, 380], cloud: [420, 220], fgleaf: [520, 620], vine: [160, 900] };
const WORLD_H = { tree: 980, mush: 420, fern: 260, bush: 200, rock: 150, column: 1100, crystal: 480, lantern: 420, island: 700, cloud: 360, fgleaf: 1100, vine: 1500 };

/* ----------------------------- level generator ---------------------------- */
function genLevel(n) {
  const r = seeded(n * 7919 + 17), ri = (a, b) => a + Math.floor(r() * (b - a + 1));
  const W = 200 + Math.min(n, 6) * 16, diff = Math.min(1, n / 5);
  const tiles = new Uint8Array(W * ROWS);              // 0 air · 1 solid · 2 one-way plank · 3 brambles
  const set = (x, y, v) => { if (x >= 0 && x < W && y >= 0 && y < ROWS) tiles[y * W + x] = v; };
  const ents = [];
  const lum = (x, y, red = false) => ents.push({ k: 'lum', x, y, red, t: r() * 6 });
  const ground = (x0, len, y) => { for (let i = x0; i < x0 + len; i++) for (let j = y; j < ROWS; j++) set(i, j, 1); };
  const arc = (x0, len, y, hgt) => { for (let i = 0; i <= len; i++) lum((x0 + i) * T + T / 2, (y - 1.2 - Math.sin((i / len) * Math.PI) * hgt) * T); };
  const row = (x0, len, y) => { for (let i = 0; i < len; i++) lum((x0 + i) * T + T / 2, y * T - T * 0.6); };
  let x = 0, gy = ROWS - 4; const cages = [], cps = [];
  ground(0, 15, gy); row(5, 6, gy);
  x = 15;
  let windShown = false;
  while (x < W - 22) {
    const c = r();
    if (c < 0.13) {                                      // meadow with a toad
      const len = ri(7, 11); ground(x, len, gy);
      ents.push({ k: 'toad', x: (x + len / 2) * T, y: gy * T, vx: -(70 + diff * 50) });
      if (r() < 0.6) arc(x + 1, len - 2, gy, 1.3);
      x += len;
    } else if (c < 0.24) {                               // gap
      const gap = ri(2, 3 + Math.round(diff)); arc(x - 1, gap + 1, gy, 2.5); x += gap;
      ground(x, ri(4, 6), gy); x += 4;
    } else if (c < 0.33) {                               // step up / down
      const ny = clamp(gy + (r() < 0.55 ? -ri(1, 2) : ri(1, 2)), 5, ROWS - 3); const len = ri(5, 8); ground(x, len, ny); gy = ny;
      if (r() < 0.5) row(x + 1, 3, gy); x += len;
    } else if (c < 0.42) {                               // floating planks + buzzer
      const segs = ri(2, 3); let px = x, py = gy;
      for (let s = 0; s < segs; s++) { px += ri(2, 3); py = clamp(py - ri(-1, 2), 5, ROWS - 4); const pl = ri(2, 4); for (let i = 0; i < pl; i++) set(px + i, py, 2); row(px, pl, py); px += pl; }
      if (r() < 0.45 + diff * 0.4) ents.push({ k: 'flyer', x: ((x + px) / 2) * T, y: (py - 3) * T, by: (py - 3) * T, t: r() * 6 });
      x = px + ri(2, 3); gy = clamp(py + ri(0, 2), 5, ROWS - 3); ground(x, 5, gy); x += 5;
    } else if (c < 0.5) {                                // bramble pit with a plank bridge
      const len = ri(5, 7); ground(x, len, gy); for (let i = 1; i < len - 1; i++) set(x + i, gy, 3);
      for (let i = 0; i < len; i++) set(x + i, gy - 3, 2); arc(x, len - 1, gy - 3, 0.6);
      x += len; ground(x, 3, gy); x += 3;
    } else if (c < 0.58) {                               // bounce mushroom to a high ledge (often with a cage)
      const len = 9; ground(x, len, gy); ents.push({ k: 'spring', x: (x + 2.5) * T, y: gy * T, sq: 0 });
      const ly = gy - 6; for (let i = 4; i < 8; i++) set(x + i, ly, 2);
      if (cages.length < 3 && r() < 0.7) { const cg = { k: 'cage', x: (x + 6) * T, y: ly * T, hp: 2, shake: 0 }; cages.push(cg); ents.push(cg); row(x + 4, 1, ly); }
      else { row(x + 4, 4, ly); lum((x + 6) * T, (ly - 2) * T, true); }
      for (let i = 0; i < 4; i++) lum((x + 2.5) * T, (gy - 2 - i * 1.2) * T);
      x += len;
    } else if (c < 0.66) {                               // moving plank over a wide pit
      const gap = ri(6, 8); const y = gy * T - 30;
      ents.push({ k: 'mover', x0: (x + 1.3) * T, x1: (x + gap - 1.3) * T, x: (x + 1.3) * T, y, w: T * 2.4, t: r() * 6, sp: 0.55 + r() * 0.25, dx: 0 });
      for (let i = 1; i < gap; i++) lum((x + i) * T + T / 2, y - T * 1.4);
      x += gap; ground(x, 5, gy); x += 5;
    } else if (c < 0.74) {                               // updraft over a pit — glide!
      const gap = ri(7, 9); const wy0 = (gy - 8) * T;
      ents.push({ k: 'wind', x: (x + gap / 2) * T, w: (gap - 2) * T, y0: wy0, y1: ROWS * T + 200, tip: !windShown }); windShown = true;
      for (let i = 0; i < 5; i++) lum((x + gap / 2) * T, (gy - 2 - i * 1.3) * T);
      x += gap; ground(x, 5, gy); x += 5;
    } else if (c < 0.82 && gy >= 9) {                    // wall-jump shaft up a cliff
      ground(x, 7, gy);
      for (let j = gy - 7; j <= gy - 3; j++) set(x + 2, j, 1);           // floating pillar (walk under it)
      const ny = gy - 5; ground(x + 5, 7, ny);
      lum((x + 3.5) * T, (gy - 2) * T); lum((x + 3.5) * T, (gy - 4) * T); lum((x + 3.5) * T, (gy - 6) * T);
      if (cages.length < 3 && r() < 0.5) { const cg = { k: 'cage', x: (x + 9) * T, y: ny * T, hp: 2, shake: 0 }; cages.push(cg); ents.push(cg); }
      else row(x + 7, 4, ny);
      gy = ny; x += 12;
    } else if (c < 0.9) {                                // thornback guarding a step
      const len = ri(7, 9); ground(x, len, gy); ents.push({ k: 'spiky', x: (x + len / 2) * T, y: gy * T, t: r() * 6 });
      arc(x + 1, len - 2, gy, 2.6); x += len;
    } else {                                             // staircase
      const steps = ri(3, 4); for (let s = 0; s < steps && gy - s > 4; s++) { ground(x, 2, gy - s); x += 2; }
      gy = Math.max(5, gy - steps + 1); lum(x * T, (gy - 2) * T, r() < 0.3);
    }
    if (r() < 0.06) ents.push({ k: 'heart', x: (x - 1) * T, y: (gy - 1.5) * T, t: 0 });
    if (x > (cps.length + 1) * (W / 4) && cps.length < 3) { ground(x, 3, gy); const cp = { k: 'cp', x: (x + 1.5) * T, y: gy * T, on: false, t: 0 }; cps.push(cp); ents.push(cp); x += 3; }
  }
  while (cages.length < 3) { ground(x, 5, gy); const cg = { k: 'cage', x: (x + 2.5) * T, y: gy * T, hp: 2, shake: 0 }; cages.push(cg); ents.push(cg); x += 5; }
  ground(x, W - x, gy);
  ents.push({ k: 'goal', x: (W - 9) * T, y: gy * T, t: 0 });
  const total = ents.filter((e) => e.k === 'lum').length + ents.filter((e) => /toad|flyer|spiky/.test(e.k)).length * 3;
  return { W, tiles, ents, start: { x: 3 * T, y: (ROWS - 4) * T }, biome: BIOMES[n % BIOMES.length], n, total };
}

/* ---------------------------------- game ---------------------------------- */
export function glimmerRun(host, api) {
  // 3D renderer (WebGL2) with a transparent 2D HUD canvas on top; painted 2.5D canvas as the fallback
  const glCv = h('canvas.game-canvas'); host.append(glCv);
  let scene = null;
  try { scene = createGlimmerScene(glCv, { T, ROWS, VIS, BIOMES, fbm, G0, SIZES_H: WORLD_H }); } catch (e) { console.warn('[Glimmer] 3D renderer unavailable, using 2.5D canvas', e); scene = null; }
  let cv;
  if (scene) { cv = h('canvas.game-canvas.pf-hud'); host.append(cv); } else { glCv.remove(); cv = h('canvas.game-canvas'); host.append(cv); }
  const pad = h('div.pf-pad');
  const btn = (cls, label, k) => { const b = h('button.pf-btn.' + cls, label); const on = (e) => { e.preventDefault(); keys.add(k); }; const off = () => keys.delete(k); b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off); return b; };
  pad.append(h('div.pf-l', btn('l', '◀', 'arrowleft'), btn('r', '▶', 'arrowright')), h('div.pf-r', btn('p', 'PUNCH', 'x'), btn('j', 'JUMP', ' ')));
  host.append(pad);
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);

  let L, P, cam, parts, fists, flying, score, hearts, lums, teens, levelN, paused = false, over = false, banner, t = 0, last = {}, shake = 0, hitStop = 0, kingT = 0, clear = null, bump = 0, tip = null, introT = 0;
  let W = 0, H = 0, W2 = 0, H2 = 0, F = 1, k0 = 1, eyeY = 0, vOff = 0, RAT = 1, ema = 1 / 60, warm = 0, lite = false;
  const kz = (z) => F / (CAM_D + z);
  const startLevel = (n) => {
    levelN = n; L = genLevel(n); parts = []; fists = []; flying = []; teens = 0; lums = 0; kingT = 0; clear = null; introT = 0;
    P = { x: L.start.x, y: L.start.y, vx: 0, vy: 0, w: 34, h: 60, on: false, coyote: 0, buf: 0, face: 1, inv: 0, sq: 1, run: 0, cp: { ...L.start }, heli: false, wall: 0, wallT: 0, lock: 0, charge: 0, punchT: 0, sprintT: 0, plat: null, win: 0 };
    cam = { x: P.x, y: P.y - 120 };
    banner = { text: `${n + 1}-${(n % 3) + 1}  ${L.biome.name}`, sub: 'Free the Teensies · collect the Lums', t: 3 };
  };
  const reset = () => { score = 0; hearts = 3; over = false; startLevel(0); api.setScore(0); };
  reset();

  const tile = (tx, ty) => (tx < 0 || tx >= L.W ? 1 : ty >= ROWS || ty < 0 ? 0 : L.tiles[ty * L.W + tx]);
  const solid = (tx, ty) => tile(tx, ty) === 1;
  const burst = (x, y, col, n = 12, sp = 300, g = 900) => { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = sp * (0.3 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120, life: 0.5 + Math.random() * 0.5, max: 1, col, r: 3 + Math.random() * 5, g }); } };
  const stars = (x, y) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; parts.push({ x, y, vx: Math.cos(a) * 380, vy: Math.sin(a) * 380, life: 0.35, max: 0.35, col: '#fff', r: 6, g: 0, star: true }); } };
  const addScore = (v) => { score += v; api.setScore(score); };
  const toScreen = (x, y) => (scene ? scene.project(x, y) : [W2 + (x - cam.x) * k0, H2 + (y - cam.y) * k0]);
  const gainLum = (x, y, n = 1) => { for (let i = 0; i < n; i++) { const [sx, sy] = toScreen(x + (Math.random() - 0.5) * 30, y + (Math.random() - 0.5) * 30); flying.push({ sx, sy, t: -i * 0.06, v: kingT > 0 ? 2 : 1 }); } };
  const hurt = (dir = -P.face) => {
    if (P.inv > 0 || clear) return; hearts--; P.inv = 1.8; P.vy = -640; P.vx = dir * 320; P.lock = 0.25; shake = 0.35; Sound.error?.(); burst(P.x, P.y - 30, '#ff4d6d', 16);
    if (hearts <= 0) { over = true; api.gameOver({ score, label: 'pts' }); }
  };
  const bubble = (e, dir = 1) => { e.bub = 0; e.vx = dir * 60; e.vy = -90; hitStop = 0.06; shake = 0.15; stars(e.x, e.y - 30); Sound.blip?.('media', 240, 0.12, 'square', 0.06, 520); };

  /* -------------------------------- physics -------------------------------- */
  function physics(dt) {
    const left = keys.has('arrowleft') || keys.has('a'), right = keys.has('arrowright') || keys.has('d');
    const jump = keys.has(' ') || keys.has('arrowup') || keys.has('w') || keys.has('z'), punch = keys.has('x') || keys.has('j') || keys.has('f');
    const jp = jump && !last.jump, pr = !punch && last.punch; last = { jump, punch };
    const dir = P.lock > 0 || clear ? 0 : (right ? 1 : 0) - (left ? 1 : 0);
    P.lock -= dt;
    // run / auto-sprint
    P.sprintT = dir && P.on ? P.sprintT + dt : dir ? P.sprintT : 0;
    const top = keys.has('shift') || P.sprintT > 0.9 ? SPRINT : RUN;
    if (dir) { P.vx += dir * (P.on ? ACC : AIR) * dt; P.face = dir; } else if (P.on) { const f = FRIC * dt; P.vx = Math.abs(P.vx) <= f ? 0 : P.vx - Math.sign(P.vx) * f; }
    P.vx = clamp(P.vx, -top, top);
    // jumping, coyote time, buffer, wall jump, helicopter
    if (jp) P.buf = 0.15; P.buf -= dt; P.coyote -= dt;
    if (P.buf > 0 && (P.on || P.coyote > 0)) { P.vy = -JUMP; P.on = false; P.coyote = 0; P.buf = 0; P.sq = 1.35; P.heli = false; P.plat = null; Sound.blip?.('media', 520, 0.08, 'square', 0.04, 900); }
    else if (P.buf > 0 && P.wall) { P.vy = -JUMP * 0.95; P.vx = -P.wall * 470; P.face = -P.wall; P.lock = 0.16; P.buf = 0; P.sq = 1.3; P.heli = false; burst(P.x + P.wall * 18, P.y - 30, 'rgba(255,255,255,.8)', 6, 140); Sound.blip?.('media', 640, 0.08, 'square', 0.04, 1000); }
    else if (jp && !P.on && !P.wall) P.heli = true;
    if (!jump) P.heli = false;
    if (!jump && P.vy < -320) P.vy += G * 1.3 * dt;   // variable jump height
    P.vy += G * dt;
    // updrafts
    let inWind = false;
    for (const e of L.ents) if (e.k === 'wind' && Math.abs(P.x - e.x) < e.w / 2 && P.y > e.y0 && P.y - P.h < e.y1) inWind = true;
    if (P.heli && P.vy > -WIND_LIFT) { if (inWind) P.vy = Math.max(P.vy - 3600 * dt, -WIND_LIFT); else if (P.vy > GLIDE) P.vy = GLIDE; }
    else if (inWind && !P.on) P.vy -= 1500 * dt;
    if (P.wall && P.vy > WALL_SLIDE && !P.on) P.vy = WALL_SLIDE;
    P.vy = Math.min(P.vy, 1500);
    // punch: tap = jab, hold = charged
    if (punch) P.charge += dt;
    if (pr && fists.length < 2 && !clear) {
      const big = P.charge > 0.35; P.punchT = 0.2;
      fists.push({ x: P.x + P.face * 26, y: P.y - 36, vx: P.face * (big ? 1300 : 1050), out: big ? 0.42 : 0.28, back: false, big, hit: new Set() });
      Sound.blip?.('media', big ? 180 : 300, 0.1, 'sawtooth', 0.05, big ? 900 : 700); P.charge = 0;
    }
    if (!punch) P.charge = 0;
    P.punchT -= dt;
    // carried by a moving plank
    if (P.plat) P.x += P.plat.dx;
    // move X
    P.x += P.vx * dt;
    const hw = P.w / 2;
    for (let ty = Math.floor((P.y - P.h) / T); ty <= Math.floor((P.y - 1) / T); ty++) {
      const tx = Math.floor((P.x + (P.vx > 0 ? hw : -hw)) / T);
      if (solid(tx, ty)) { P.x = P.vx > 0 ? tx * T - hw - 0.01 : (tx + 1) * T + hw + 0.01; P.vx = 0; }
    }
    // move Y
    const prevBottom = P.y; P.y += P.vy * dt; const wasOn = P.on; P.on = false;
    for (let tx = Math.floor((P.x - hw + 3) / T); tx <= Math.floor((P.x + hw - 3) / T); tx++) {
      if (P.vy >= 0) {
        const ty = Math.floor(P.y / T), v = tile(tx, ty);
        if (v === 1 || (v === 2 && prevBottom <= ty * T + 2)) { P.y = ty * T; land(); }
        else if (v === 3 && P.y > ty * T + T * 0.4) hurt(-Math.sign(P.vx || P.face));
      } else {
        const ty = Math.floor((P.y - P.h) / T);
        if (solid(tx, ty)) { P.y = (ty + 1) * T + P.h; P.vy = 0; }
      }
    }
    // moving planks (one-way)
    P.plat = null;
    for (const e of L.ents) if (e.k === 'mover' && P.vy >= 0 && Math.abs(P.x - e.x) < e.w / 2 + hw - 6 && prevBottom <= e.y + 4 && P.y >= e.y) { P.y = e.y; land(); P.plat = e; }
    if (wasOn && !P.on && P.vy >= 0) P.coyote = 0.1;
    // wall contact
    P.wall = 0;
    if (!P.on) for (const d of [-1, 1]) { const tx = Math.floor((P.x + d * (hw + 3)) / T); if (solid(tx, Math.floor((P.y - P.h * 0.3) / T)) && solid(tx, Math.floor((P.y - P.h * 0.8) / T))) P.wall = d; }
    if (P.wall && P.vy > 0 && Math.random() < 0.3) parts.push({ x: P.x + P.wall * hw, y: P.y - 20, vx: -P.wall * 30, vy: -40, life: 0.3, max: 0.3, col: 'rgba(255,255,255,.7)', r: 3, g: 0 });
    P.sq += (1 - P.sq) * Math.min(1, dt * 12);
    P.run += Math.abs(P.vx) * dt * 0.03;
    P.inv = Math.max(0, P.inv - dt);
    if (P.y > ROWS * T + 260) {
      hearts--; shake = 0.3; Sound.error?.();
      if (hearts <= 0) { over = true; api.gameOver({ score, label: 'pts' }); return; }
      Object.assign(P, { x: P.cp.x, y: P.cp.y, vx: 0, vy: 0, inv: 1.4, heli: false }); cam.x = P.x; cam.y = P.y - 120;
    }
    // fists
    for (const f of fists) {
      if (!f.back) { f.x += f.vx * dt; f.out -= dt; if (f.out <= 0 || solid(Math.floor(f.x / T), Math.floor(f.y / T))) f.back = true; }
      else { const dx = P.x - f.x, dy = P.y - 36 - f.y, d = Math.hypot(dx, dy); if (d < 30) f.done = true; else { f.x += (dx / d) * 1400 * dt; f.y += (dy / d) * 1400 * dt; } }
    }
    fists = fists.filter((f) => !f.done);
  }
  function land() {
    if (P.vy > 760) { P.sq = 0.68; burst(P.x, P.y, 'rgba(255,255,255,.7)', 6, 120); if (P.vy > 1200) shake = 0.12; }
    P.vy = 0; P.on = true; P.heli = false;
  }

  /* ------------------------------- entities -------------------------------- */
  function entities(dt) {
    kingT = Math.max(0, kingT - dt); bump = Math.max(0, bump - dt * 4);
    const near = (ex, ey, rx, ry) => Math.abs(P.x - ex) < rx && Math.abs(P.y - P.h / 2 - ey) < ry;
    const fistHit = (e, ex, ey, r) => { for (const f of fists) if (!f.hit.has(e) && Math.hypot(f.x - ex, f.y - ey) < r * (f.big ? 1.4 : 1)) { f.hit.add(e); return f; } return null; };
    for (const e of L.ents) {
      if (e.dead) continue;
      if (e.k === 'lum') {
        e.t += dt;
        if (near(e.x, e.y, 34, 46) || fistHit(e, e.x, e.y, 34)) {
          e.dead = true;
          if (e.red) { kingT = 8; banner = { text: 'KING LUM!', sub: 'Lums are worth double', t: 1.6 }; Sound.success?.(); burst(e.x, e.y, '#ff4d6d', 18, 260); }
          gainLum(e.x, e.y); burst(e.x, e.y, kingT > 0 ? '#ff7a9a' : '#ffe36e', 5, 120, 200);
          Sound.blip?.('media', 980 + (lums % 8) * 70, 0.05, 'sine', 0.05, 1500);
        }
      } else if (e.k === 'toad' || e.k === 'flyer' || e.k === 'spiky') {
        if (e.bub !== undefined) {               // trapped in a bubble: float, then pop into Lums
          e.bub += dt; e.x += e.vx * dt; e.y += e.vy * dt; e.vy = Math.max(e.vy - 40 * dt, -120);
          if (e.bub > 1.3 || near(e.x, e.y - 30, 44, 44)) { e.dead = true; burst(e.x, e.y - 30, 'rgba(200,240,255,.9)', 14, 260, 300); gainLum(e.x, e.y - 30, 3); addScore(5); Sound.blip?.('media', 900, 0.08, 'triangle', 0.05, 1600); }
          continue;
        }
        e.t = (e.t || 0) + dt;
        if (e.k === 'toad') {
          e.vy = (e.vy || 0) + G * dt; e.x += e.vx * dt; e.y += e.vy * dt;
          const ty = Math.floor(e.y / T); if (solid(Math.floor(e.x / T), ty)) { e.y = ty * T; e.vy = 0; }
          const ahead = Math.floor((e.x + Math.sign(e.vx) * 26) / T);
          if (solid(ahead, Math.floor((e.y - 10) / T)) || (e.vy === 0 && tile(ahead, Math.floor(e.y / T)) === 0)) e.vx = -e.vx;
          if (e.y > ROWS * T + 100) e.dead = true;
        } else if (e.k === 'flyer') { e.x += Math.sin(e.t * 0.7) * 90 * dt; e.y = e.by + Math.sin(e.t * 2.3) * 46; }
        const ey = e.y - 30, f = fistHit(e, e.x, ey, 44);
        if (f) { bubble(e, Math.sign(f.vx)); f.back = true; continue; }
        if (near(e.x, ey, 40, 42)) {
          if (e.k !== 'spiky' && P.vy > 150 && P.y - 16 < ey) { bubble(e, P.face); P.vy = -760; P.heli = false; Sound.blip?.('media', 620, 0.1, 'triangle', 0.06, 900); }
          else hurt(Math.sign(P.x - e.x) || 1);
        }
      } else if (e.k === 'cage') {
        e.shake = Math.max(0, e.shake - dt * 3);
        const f = fistHit(e, e.x, e.y - 50, 56);
        if (f && !e.open) {
          e.hp -= f.big ? 2 : 1; e.shake = 1; f.back = true; hitStop = 0.05; shake = 0.12; burst(e.x, e.y - 50, '#c98a4b', 8, 260);
          Sound.blip?.('media', 160, 0.1, 'square', 0.06, 260);
          if (e.hp <= 0) { e.open = true; e.ot = 0; teens++; addScore(50); burst(e.x, e.y - 50, '#c98a4b', 22, 420); burst(e.x, e.y - 50, '#7ff3ff', 20, 320, 200); Sound.success?.(); banner = { text: `Teensy freed!  ${teens}/3`, t: 1.6 }; shake = 0.25; }
        }
        if (e.open) e.ot += dt;
      } else if (e.k === 'spring') {
        e.sq = Math.max(0, e.sq - dt * 4);
        if (P.vy > 0 && Math.abs(P.x - e.x) < 52 && P.y >= e.y - 70 && P.y <= e.y - 30) { P.y = e.y - 70; P.vy = -SPRING; P.on = false; P.heli = false; P.sq = 1.5; e.sq = 1; Sound.blip?.('media', 300, 0.25, 'sine', 0.08, 1100); burst(e.x, e.y - 70, B().accent[0], 8, 200); }
      } else if (e.k === 'mover') {
        e.t += dt * e.sp; const nx = e.x0 + (e.x1 - e.x0) * (0.5 - Math.cos(e.t) * 0.5); e.dx = nx - e.x; e.x = nx;
      } else if (e.k === 'wind') {
        if (Math.random() < dt * 30) parts.push({ x: e.x + (Math.random() - 0.5) * e.w, y: ROWS * T, vx: 0, vy: -500 - Math.random() * 300, life: 1.4, max: 1.4, col: 'rgba(255,255,255,.55)', r: 3, g: 0, streak: true });
        if (e.tip && Math.abs(P.x - e.x) < e.w) { e.tip = false; tip = { text: 'Hold JUMP in the air to glide — updrafts lift you!', t: 4 }; }
      } else if (e.k === 'heart') {
        e.t += dt; if (near(e.x, e.y, 40, 46)) { e.dead = true; hearts = Math.min(3, hearts + 1); burst(e.x, e.y, '#ff4d6d', 14); Sound.success?.(); }
      } else if (e.k === 'cp') {
        e.t += dt; if (!e.on && near(e.x, e.y - 40, 40, 80)) { e.on = true; P.cp = { x: e.x, y: e.y - 2 }; burst(e.x, e.y - 110, '#ffd23f', 18, 220); Sound.tick?.(); banner = { text: 'Checkpoint', t: 1.1 }; }
      } else if (e.k === 'goal') {
        e.t += dt;
        if (!clear && near(e.x, e.y - 70, 60, 110)) {
          const pctL = lums / Math.max(1, L.total), cup = pctL >= 0.8 && teens === 3 ? 3 : pctL >= 0.55 ? 2 : pctL >= 0.3 ? 1 : 0;
          const bonus = 100 + teens * 50 + cup * 100; addScore(bonus);
          clear = { t: 0, cup, bonus, lums, teens }; P.win = 1; P.vx = 0; Sound.success?.(); burst(e.x, e.y - 150, '#ffd23f', 40, 520);
          api.gameOver({ score, label: 'pts', soft: true });
        }
      }
    }
    // Lums flying to the HUD counter
    for (const f of flying) { f.t += dt; if (f.t >= 0.55 && !f.done) { f.done = true; lums += f.v; addScore(f.v); bump = 1; } }
    flying = flying.filter((f) => !f.done);
    for (const p of parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; }
    parts = parts.filter((p) => p.life > 0);
    if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
    if (tip) { tip.t -= dt; if (tip.t <= 0) tip = null; }
    if (clear) {
      clear.t += dt;
      const jumpKey = keys.has(' ') || keys.has('arrowup') || keys.has('w');
      if (clear.t > 5.5 || (clear.t > 1.6 && jumpKey && !clear.held)) { const keep = { score, hearts }; startLevel(levelN + 1); score = keep.score; hearts = Math.min(3, keep.hearts + 1); }
      if (!jumpKey) clear.held = false; else if (clear.t < 0.2) clear.held = true;
    }
  }
  const B = () => L.biome;

  /* ------------------------------ render (3D) ------------------------------ */
  function render3d(dt) {
    const fc = fitCanvas(cv, 1.5); W = fc.w; H = fc.h; W2 = W / 2; H2 = H * 0.5; RAT = fc.ratio;
    k0 = H / (VIS * T);
    // camera look-at on the play plane: look-ahead, vertical dead-zone, clamped to the level
    const vw = W / k0, vh = H / k0;
    const tx = clamp(P.x + P.face * 150 + P.vx * 0.25, vw * 0.5 - T, L.W * T - vw * 0.5 + T);
    const ty = Math.min(P.y - vh * 0.1, ROWS * T - vh * 0.5 + T * 0.2);
    cam.x += (tx - cam.x) * Math.min(1, dt * 4.5); cam.y += (ty - cam.y) * Math.min(1, dt * (P.on ? 3.5 : 1.6));
    introT += dt;
    scene.render({ P, L, cam, t, dt, fists, parts, clear, kingT, shake, intro: introT / 2.6, RUN, SPRINT });
    const g = cv.getContext('2d'); g.setTransform(RAT, 0, 0, RAT, 0, 0); g.clearRect(0, 0, W, H);
    lightRays(g, 0.7);
    const vg = g.createRadialGradient(W2, H2, H * 0.4, W2, H2, H * 1.08); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,0,30,.38)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    if (kingT > 0) { g.fillStyle = `rgba(255,60,120,${0.07 + Math.sin(t * 8) * 0.03})`; g.fillRect(0, 0, W, H); }
    // "Thanks!" from freed Teensies, anchored to their 3D position
    for (const e of L.ents) if (e.k === 'cage' && e.open && e.ot < 1.4) { const [sx, sy] = scene.project(e.x, e.y - 160 - e.ot * 30); g.globalAlpha = Math.min(1, (1.4 - e.ot) * 3); txt(g, 'Thanks!', sx, sy, 30, 'center', '#fff'); g.globalAlpha = 1; }
    hud(g);
  }

  /* -------------------------------- render --------------------------------- */
  function render(dt) {
    const fc = fitCanvas(cv, 1.5); W = fc.w; H = fc.h; W2 = W / 2; H2 = H * 0.5;
    const g = cv.getContext('2d'), ratio = fc.ratio; RAT = ratio;
    k0 = H / (VIS * T); F = k0 * CAM_D;
    const Bm = B();
    // camera: look-ahead, vertical dead-zone, clamp to the level
    const vw = W / k0, vh = H / k0;
    const tx = clamp(P.x + P.face * 150 + P.vx * 0.25, vw * 0.5 - T, L.W * T - vw * 0.5 + T);
    const ty = Math.min(P.y - vh * 0.12, ROWS * T - vh * 0.5 + T * 0.6);
    cam.x += (tx - cam.x) * Math.min(1, dt * 4.5); cam.y += (ty - cam.y) * Math.min(1, dt * (P.on ? 3.5 : 1.6));
    if (clear) { const zt = Math.min(1, clear.t / 1.2); k0 *= 1 + zt * 0.12; F = k0 * CAM_D; }
    const sh = shake > 0 ? shake * 14 : 0; const sx0 = (Math.random() - 0.5) * sh, sy0 = (Math.random() - 0.5) * sh;
    W2 += sx0; H2 += sy0;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    eyeY = cam.y - EYE; vOff = -EYE * k0;
    const PX = (x, z) => W2 + (x - cam.x) * kz(z), PY = (y, z) => H2 + vOff + (y - eyeY) * kz(z);

    /* sky, sun, far haze */
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, Bm.sky[0]); sky.addColorStop(0.55, Bm.sky[1]); sky.addColorStop(1, Bm.sky[2]);
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const sunX = W * 0.72 - ((cam.x * kz(20000)) % W) * 0.05, sunY = H * 0.16 + (cam.y - G0) * kz(20000);
    const sg = g.createRadialGradient(sunX, sunY, 0, sunX, sunY, H * 0.5); sg.addColorStop(0, Bm.sun); sg.addColorStop(0.12, Bm.sun + 'cc'); sg.addColorStop(0.35, Bm.sun + '33'); sg.addColorStop(1, Bm.sun + '00');
    g.fillStyle = sg; g.fillRect(0, 0, W, H);

    /* background: ridges + billboards at real depths */
    Bm.ridges.forEach((R, li) => {
      const k = kz(R.z), base = G0 + R.base;
      if (R.props && li < 2 && !lite) props(g, R, li, k, base, PX, PY);
      const top = H2 + vOff + (base - R.amp - eyeY) * k, bot = H2 + vOff + (base + 200 - eyeY) * k;
      const lg = g.createLinearGradient(0, top, 0, Math.max(top + 1, bot)); lg.addColorStop(0, R.c[0]); lg.addColorStop(1, R.c[1]);
      g.fillStyle = lg; g.beginPath(); g.moveTo(-20, H + 20);
      const step = 22;
      for (let sx = -20; sx <= W + step; sx += step) {
        const wx = cam.x + (sx - W2) / k; let wy = base - R.amp * fbm(wx * R.f, li * 17 + Bm.name.length);
        if (R.cloudy) wy += Math.sin(wx * 0.01 + t * 0.6) * 10 - Math.abs(Math.sin(wx * 0.004)) * 60;
        g.lineTo(sx, H2 + vOff + (wy - eyeY) * k);
      }
      g.lineTo(W + 20, H + 20); g.closePath(); g.fill();
      if (R.snow) { g.save(); g.clip(); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, top - 10, W, (bot - top) * 0.18); g.restore(); }
      if (R.props && li >= 2) props(g, R, li, k, base, PX, PY);
      // haze between layers
      if (li < Bm.ridges.length - 1) { const hz = g.createLinearGradient(0, H2 - H * 0.1, 0, H); hz.addColorStop(0, Bm.fog + '00'); hz.addColorStop(1, Bm.fog + '40'); g.fillStyle = hz; g.fillRect(0, 0, W, H); }
    });
    lightRays(g);

    /* the play field: extruded blocks */
    drawBlocks(g, PX, PY, ratio);

    /* entities & hero on the play plane */
    g.setTransform(ratio * k0, 0, 0, ratio * k0, ratio * (W2 - cam.x * k0), ratio * (H2 - cam.y * k0));
    for (const e of L.ents) drawEntity(g, e);
    for (const f of fists) drawFist(g, f);
    drawShadow(g);
    drawPip(g);
    for (const p of parts) {
      g.globalAlpha = clamp(p.life / p.max, 0, 1) * (p.streak ? 0.6 : 1); g.fillStyle = p.col;
      if (p.streak) g.fillRect(p.x - 1.5, p.y, 3, 34);
      else if (p.star) { g.save(); g.translate(p.x, p.y); g.rotate(t * 8); star(g, 0, 0, p.r * 1.6, p.r * 0.6); g.restore(); }
      else { g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); }
    }
    g.globalAlpha = 1;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);

    /* foreground foliage (in front of the camera plane → big, fast, blurred) */
    foreground(g, PX, PY);
    motes(g);
    // grade + vignette
    const vg = g.createRadialGradient(W2, H2, H * 0.35, W2, H2, H * 1.05); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,0,30,.42)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    if (kingT > 0) { g.fillStyle = `rgba(255,60,120,${0.08 + Math.sin(t * 8) * 0.03})`; g.fillRect(0, 0, W, H); }
    hud(g);
  }

  function props(g, R, li, k, base, PX, PY) {
    const Bm = B(); const bi = BIOMES.indexOf(Bm);
    const span = W2 / k + 600, x0 = Math.floor((cam.x - span) / R.gap), x1 = Math.ceil((cam.x + span) / R.gap);
    for (let i = x0; i <= x1; i++) {
      if (hash(i, li * 3 + bi) < 0.28) continue;
      const type = R.props[Math.floor(hash(i, li + 9) * R.props.length)], v = Math.floor(hash(i, li + 4) * 3);
      const wx = i * R.gap + (hash(i, li + 2) - 0.5) * R.gap * 0.7;
      const wy = base - R.amp * fbm(wx * R.f, li * 17 + Bm.name.length) + 30;
      const [sw, shh] = SIZES[type];
      const s = bake(`${bi}:${type}:${v}:${li}`, sw, shh, (gg, w, hh) => ART[type](gg, w, hh, Bm, seeded(bi * 100 + v * 7 + li + type.length)), R.blur, Bm.fog, R.fog);
      const wh = WORLD_H[type] * R.sc * (0.8 + hash(i, li + 5) * 0.45), sc = (wh * k) / shh;
      const floatY = type === 'island' || type === 'cloud' ? -wh * (0.6 + hash(i, 33) * 0.9) + Math.sin(t * 0.5 + i) * 12 : 0;
      const sx = W2 + (wx - cam.x) * k, sy = H2 + vOff + (wy + floatY - eyeY) * k;
      g.drawImage(atScale(s, sc * RAT), sx - (s.pad + sw / 2) * sc, sy - (s.pad + shh) * sc, s.c.width * sc, s.c.height * sc);
    }
  }
  function lightRays(g, k = 1) {
    const Bm = B(); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = k;
    for (let i = 0; i < 5; i++) {
      const bx = ((i * 0.23 + 0.1) * W - cam.x * 0.03 * k0 + W * 4) % (W * 1.3) - W * 0.15, w0 = 40 + hash(i, 3) * 90, sway = Math.sin(t * 0.3 + i) * 30;
      const a = 0.05 + Math.sin(t * 0.5 + i * 1.7) * 0.025;
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, `rgba(${Bm.ray},${a})`); gr.addColorStop(1, `rgba(${Bm.ray},0)`);
      g.fillStyle = gr; g.beginPath(); g.moveTo(bx, -10); g.lineTo(bx + w0, -10); g.lineTo(bx + w0 * 2.4 + 220 + sway, H); g.lineTo(bx + 200 + sway, H); g.fill();
    }
    g.restore();
  }
  function foreground(g) {
    const Bm = B(), bi = BIOMES.indexOf(Bm);
    for (const [z, type, gap, yOff, li] of [[-420, 'fgleaf', 1500, ROWS * T + 15, 10], [-560, 'vine', 2300, -120, 11]]) {
      const k = kz(z); if (k <= 0) continue;
      const span = W2 / k + 800, i0 = Math.floor((cam.x - span) / gap), i1 = Math.ceil((cam.x + span) / gap);
      for (let i = i0; i <= i1; i++) {
        if (hash(i, li) < 0.45 || (lite && type === 'vine')) continue;
        const wx = i * gap + hash(i, li + 1) * gap * 0.5; const [sw, shh] = SIZES[type];
        const s = bake(`${bi}:${type}:${i & 1}:fg`, sw, shh, (gg, w, hh) => ART[type](gg, w, hh, Bm, seeded(bi * 31 + (i & 1) + li)), 7, Bm.fog, 0);
        const wh = WORLD_H[type] * (type === 'vine' ? 0.42 : 0.3), sc = (wh * k) / shh;
        const sx = W2 + (wx - cam.x) * k, sy = H2 + vOff + (yOff - eyeY) * k;
        g.globalAlpha = type === 'vine' ? 0.9 : 0.95;
        if (type === 'vine') g.drawImage(atScale(s, sc * RAT), sx - (s.pad + sw / 2) * sc, -s.pad * sc - 40 + Math.sin(t * 0.7 + i) * 8, s.c.width * sc, s.c.height * sc);
        else g.drawImage(atScale(s, sc * RAT), sx - (s.pad + sw / 2) * sc, sy - (s.pad + shh) * sc, s.c.width * sc, s.c.height * sc);
      }
    }
    g.globalAlpha = 1;
  }
  function motes(g) {
    const Bm = B(); g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 34; i++) {
      const z = -200 + hash(i, 1) * 1400, k = kz(z), par = k / k0;
      const x = ((hash(i, 2) * W * 2 - cam.x * k * 0.6 + Math.sin(t * 0.4 + i) * 40) % (W + 80) + W + 80) % (W + 80) - 40;
      const y = ((hash(i, 3) * H - t * 12 * par - cam.y * k * 0.2) % H + H) % H;
      const r = 1.2 + par * 2.4, a = 0.25 + Math.sin(t * 2 + i) * 0.2;
      const gr = g.createRadialGradient(x, y, 0, x, y, r * 4); gr.addColorStop(0, `rgba(${Bm.mote},${a})`); gr.addColorStop(1, `rgba(${Bm.mote},0)`);
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 4, 0, 7); g.fill();
    }
    g.restore();
  }

  /* blocks: tops/sides (3D, behind), then front faces in the front plane, grass lips and props */
  let soilPat = null, soilFor = null;
  function soilPattern(g) {
    const Bm = B(); if (soilFor === Bm) return soilPat;
    const c = document.createElement('canvas'); c.width = 256; c.height = 256; const p = c.getContext('2d'); const r = seeded(77 + BIOMES.indexOf(Bm));
    p.fillStyle = Bm.soil[0]; p.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 26; i++) { p.fillStyle = r() < 0.5 ? Bm.soil[1] + '55' : Bm.soil[2] + '44'; p.beginPath(); p.ellipse(r() * 256, r() * 256, 10 + r() * 26, 6 + r() * 14, r() * 3, 0, 7); p.fill(); }
    for (let i = 0; i < 12; i++) { const x = r() * 256, y = r() * 256, rr = 6 + r() * 12; p.fillStyle = 'rgba(0,0,0,.22)'; p.beginPath(); p.ellipse(x + 2, y + 3, rr, rr * 0.75, 0, 0, 7); p.fill(); p.fillStyle = mix(Bm.soil[2], '#b0a8a0', 0.4); p.beginPath(); p.ellipse(x, y, rr, rr * 0.75, 0, 0, 7); p.fill(); p.fillStyle = 'rgba(255,255,255,.2)'; p.beginPath(); p.ellipse(x - rr * 0.3, y - rr * 0.3, rr * 0.4, rr * 0.25, 0, 0, 7); p.fill(); }
    p.strokeStyle = Bm.soil[1]; p.lineWidth = 4; for (let i = 0; i < 5; i++) { p.beginPath(); let x = r() * 256, y = r() * 256; p.moveTo(x, y); for (let j = 0; j < 4; j++) { x += (r() - 0.5) * 60; y += 20 + r() * 20; p.lineTo(x, y); } p.stroke(); }
    soilPat = g.createPattern(c, 'repeat'); soilFor = Bm; return soilPat;
  }
  function drawBlocks(g, PX, PY, ratio) {
    const Bm = B();
    const kb = kz(ZB), kf = kz(ZF);
    const xa = Math.max(0, Math.floor((cam.x - W2 / kb) / T) - 1), xb = Math.min(L.W - 1, Math.ceil((cam.x + W2 / kb) / T) + 1);
    const tl = (x, y) => (x < 0 || x >= L.W ? 0 : y >= ROWS ? (L.tiles[(ROWS - 1) * L.W + x] === 1 ? 1 : 0) : y < 0 ? 0 : L.tiles[y * L.W + x]);
    const S = (x, y) => tl(x, y) === 1;
    const quad = (a, b, c, d) => { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); g.fill(); };
    // side walls (merged vertical runs)
    for (let x = xa; x <= xb; x++) {
      for (const d of [-1, 1]) {
        const fx = (d < 0 ? x : x + 1) * T; if ((d < 0 && cam.x > fx) || (d > 0 && cam.x < fx)) continue;
        let y = 0;
        while (y < ROWS + 3) {
          if (S(x, y) && !S(x + d, y)) { let y1 = y; while (y1 < ROWS + 3 && S(x, y1) && !S(x + d, y1)) y1++; const top = y * T, bot = y1 * T;
            const gr = g.createLinearGradient(PX(fx, ZF), 0, PX(fx, ZB), 0); gr.addColorStop(0, Bm.soil[1]); gr.addColorStop(1, mix(Bm.soil[1], Bm.fog, 0.35));
            g.fillStyle = gr; quad([PX(fx, ZF), PY(top, ZF)], [PX(fx, ZB), PY(top, ZB)], [PX(fx, ZB), PY(bot, ZB)], [PX(fx, ZF), PY(bot, ZF)]); y = y1;
          } else y++;
        }
      }
    }
    // undersides (ceilings) and grassy top faces (merged horizontal spans)
    for (let y = 0; y < ROWS; y++) {
      let x = xa;
      while (x <= xb) {
        const v = tl(x, y);
        const surf = v === 1 && !S(x, y - 1) && tl(x, y - 1) !== 1;
        if (!surf) { x++; continue; }
        let x1 = x; while (x1 <= xb && tl(x1, y) === 1 && !S(x1, y - 1)) x1++;
        const X0 = x * T, X1 = x1 * T, Y = y * T;
        if (Y > eyeY) {
          const gr = g.createLinearGradient(0, PY(Y, ZB), 0, PY(Y, ZF)); gr.addColorStop(0, mix(Bm.grass[1], Bm.fog, 0.35)); gr.addColorStop(1, Bm.grass[0]);
          g.fillStyle = gr; quad([PX(X0, ZF), PY(Y, ZF)], [PX(X1, ZF), PY(Y, ZF)], [PX(X1, ZB), PY(Y, ZB)], [PX(X0, ZB), PY(Y, ZB)]);
          // grass tufts & flowers standing on the top face
          for (let i = x; i < x1; i++) {
            const hv = hash(i, y * 3 + 1); if (hv < 0.35) continue;
            const zz = ZF + (ZB - ZF) * (0.3 + hash(i, 7) * 0.6), kk = kz(zz), bx = PX(i * T + T * hash(i, 5), zz), by = PY(Y, zz);
            if (hv > 0.82) { g.fillStyle = Bm.accent[Math.floor(hash(i, 2) * 4)]; g.strokeStyle = Bm.grass[1]; g.lineWidth = 3 * kk; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by - 26 * kk); g.stroke(); for (let p = 0; p < 5; p++) { const a = (p / 5) * Math.PI * 2 + t * 0.3; g.beginPath(); g.arc(bx + Math.cos(a) * 6 * kk, by - 26 * kk + Math.sin(a) * 6 * kk, 4.5 * kk, 0, 7); g.fill(); } g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(bx, by - 26 * kk, 3.5 * kk, 0, 7); g.fill(); }
            else { g.fillStyle = hv > 0.6 ? Bm.grass[1] : Bm.grass[2]; const sw = Math.sin(t * 2 + i) * 3 * kk; g.beginPath(); g.moveTo(bx - 10 * kk, by); g.quadraticCurveTo(bx - 6 * kk + sw, by - 20 * kk, bx - 2 * kk + sw * 1.5, by - 28 * kk); g.quadraticCurveTo(bx, by - 12 * kk, bx + 3 * kk, by); g.moveTo(bx, by); g.quadraticCurveTo(bx + 6 * kk + sw, by - 16 * kk, bx + 12 * kk + sw, by - 22 * kk); g.quadraticCurveTo(bx + 8 * kk, by - 8 * kk, bx + 9 * kk, by); g.fill(); }
          }
        }
        x = x1;
      }
      // ceilings
      x = xa;
      while (x <= xb) {
        if (!(S(x, y) && !S(x, y + 1) && y + 1 < ROWS + 3 && tl(x, y + 1) !== 1)) { x++; continue; }
        let x1 = x; while (x1 <= xb && S(x1, y) && !S(x1, y + 1)) x1++;
        const Y = (y + 1) * T; if (Y < eyeY) { g.fillStyle = Bm.soil[1]; quad([PX(x * T, ZF), PY(Y, ZF)], [PX(x1 * T, ZF), PY(Y, ZF)], [PX(x1 * T, ZB), PY(Y, ZB)], [PX(x * T, ZB), PY(Y, ZB)]); }
        x = x1;
      }
    }
    // planks (one-way) — thin 3D boards
    for (let y = 0; y < ROWS; y++) for (let x = xa; x <= xb; x++) if (tl(x, y) === 2) {
      const X0 = x * T + 1, X1 = (x + 1) * T - 1, Y = y * T, zf = ZF * 0.55, zb = ZB * 0.55;
      g.fillStyle = mix(Bm.plank[0], Bm.fog, 0.15); if (Y > eyeY) quad([PX(X0, zf), PY(Y, zf)], [PX(X1, zf), PY(Y, zf)], [PX(X1, zb), PY(Y, zb)], [PX(X0, zb), PY(Y, zb)]);
      g.fillStyle = Bm.plank[1]; quad([PX(X0, zf), PY(Y, zf)], [PX(X1, zf), PY(Y, zf)], [PX(X1, zf), PY(Y + 18, zf)], [PX(X0, zf), PY(Y + 18, zf)]);
      g.fillStyle = 'rgba(255,255,255,.18)'; quad([PX(X0 + 4, zf), PY(Y + 3, zf)], [PX(X1 - 4, zf), PY(Y + 3, zf)], [PX(X1 - 4, zf), PY(Y + 6, zf)], [PX(X0 + 4, zf), PY(Y + 6, zf)]);
      g.fillStyle = INK; for (const nx of [X0 + 8, X1 - 8]) { g.beginPath(); g.arc(PX(nx, zf), PY(Y + 9, zf), 2.4 * kz(zf), 0, 7); g.fill(); }
    }
    // front faces in the front plane (affine): soil pattern + depth shading + grass lip
    g.save();
    g.setTransform(ratio * kf, 0, 0, ratio * kf, ratio * (W2 - cam.x * kf), ratio * (H2 + vOff - eyeY * kf));
    const pat = soilPattern(g);
    for (let y = 0; y < ROWS + 3; y++) {
      let x = xa;
      while (x <= xb) {
        if (!S(x, y)) { x++; continue; }
        let x1 = x; while (x1 <= xb && S(x1, y)) x1++;
        g.fillStyle = pat; g.fillRect(x * T, y * T, (x1 - x) * T, T + 0.5);
        // shade by depth under the surface
        let dpt = 0; while (dpt < 6 && S(x, y - dpt - 1)) dpt++;
        const gr = g.createLinearGradient(0, y * T, 0, (y + 1) * T); gr.addColorStop(0, `rgba(10,0,20,${Math.min(0.62, dpt * 0.14)})`); gr.addColorStop(1, `rgba(10,0,20,${Math.min(0.62, (dpt + 1) * 0.14)})`);
        g.fillStyle = gr; g.fillRect(x * T, y * T, (x1 - x) * T, T + 0.5);
        x = x1;
      }
    }
    // brambles
    for (let y = 0; y < ROWS; y++) for (let x = xa; x <= xb; x++) if (tl(x, y) === 3) {
      const X = x * T, Y = y * T; g.fillStyle = Bm.soil[1]; g.fillRect(X, Y + T * 0.55, T, T * 0.45);
      g.strokeStyle = Bm.thorn[0]; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(X, Y + T * 0.62); g.bezierCurveTo(X + T * 0.3, Y + T * 0.2, X + T * 0.7, Y + T * 0.9, X + T, Y + T * 0.5); g.stroke();
      g.fillStyle = Bm.thorn[1]; for (let i = 0; i < 4; i++) { const px = X + 8 + i * 15, py = Y + T * (0.45 + (i % 2) * 0.18); g.beginPath(); g.moveTo(px - 5, py); g.lineTo(px, py - 16); g.lineTo(px + 5, py); g.fill(); }
    }
    // grass lip overhanging the front edge of every surface
    for (let y = 0; y < ROWS; y++) {
      let x = xa;
      while (x <= xb) {
        const surf = S(x, y) && tl(x, y - 1) !== 1; if (!surf) { x++; continue; }
        let x1 = x; while (x1 <= xb && S(x1, y) && tl(x1, y - 1) !== 1) x1++;
        const X0 = x * T - (S(x - 1, y) ? 0 : 8), X1 = x1 * T + (S(x1, y) ? 0 : 8), Y = y * T;
        g.fillStyle = Bm.grass[1]; g.beginPath(); g.moveTo(X0, Y - 4);
        for (let px = X0; px <= X1; px += 16) { const dd = 12 + hash(px, y) * 14; g.quadraticCurveTo(px + 8, Y + dd + 6, Math.min(X1, px + 16), Y + 6); }
        g.lineTo(X1, Y - 4); g.closePath(); g.fill();
        g.fillStyle = Bm.grass[0]; g.fillRect(X0, Y - 5, X1 - X0, 9);
        g.fillStyle = Bm.grass[2]; g.fillRect(X0 + 4, Y - 4, X1 - X0 - 8, 2.5);
        if (!S(x - 1, y)) { g.fillStyle = Bm.grass[1]; g.beginPath(); g.arc(X0 + 6, Y + 4, 11, 0, 7); g.fill(); }
        if (!S(x1, y)) { g.fillStyle = Bm.grass[1]; g.beginPath(); g.arc(X1 - 6, Y + 4, 11, 0, 7); g.fill(); }
        x = x1;
      }
    }
    g.restore();
  }

  /* --------------------------- characters & props --------------------------- */
  const ink = (g, w = 4) => { g.lineWidth = w; g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke(); };
  function star(g, x, y, R, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r : R; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); }
  function lumShape(g, x, y, s, red, tt) {
    const wf = Math.abs(Math.sin(tt * 18));
    const gl = g.createRadialGradient(x, y, 0, x, y, 26 * s); gl.addColorStop(0, red ? 'rgba(255,90,120,.6)' : 'rgba(255,230,110,.65)'); gl.addColorStop(1, 'rgba(255,230,110,0)');
    g.fillStyle = gl; g.beginPath(); g.arc(x, y, 26 * s, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(x - 11 * s, y - 6 * s, 9 * s, (3 + wf * 4) * s, -0.6, 0, 7); g.ellipse(x + 11 * s, y - 6 * s, 9 * s, (3 + wf * 4) * s, 0.6, 0, 7); g.fill();
    g.fillStyle = red ? '#ff3b5c' : '#ffd23f'; g.beginPath(); g.arc(x, y, 10 * s, 0, 7); g.fill(); ink(g, 2.4 * s);
    g.fillStyle = red ? '#ffb0c0' : '#fff7c2'; g.beginPath(); g.arc(x - 3 * s, y - 3 * s, 3.5 * s, 0, 7); g.fill();
    g.fillStyle = INK; g.beginPath(); g.arc(x - 3 * s, y + 1 * s, 1.6 * s, 0, 7); g.arc(x + 3 * s, y + 1 * s, 1.6 * s, 0, 7); g.fill();
    if (red) { g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(x - 7 * s, y - 9 * s); g.lineTo(x - 7 * s, y - 17 * s); g.lineTo(x - 3 * s, y - 12 * s); g.lineTo(x, y - 18 * s); g.lineTo(x + 3 * s, y - 12 * s); g.lineTo(x + 7 * s, y - 17 * s); g.lineTo(x + 7 * s, y - 9 * s); g.fill(); }
  }
  function drawEntity(g, e) {
    const vwh = W / k0;
    if (e.k !== 'wind' && e.k !== 'mover' && (e.x < cam.x - vwh * 0.7 || e.x > cam.x + vwh * 0.7)) return;
    const Bm = B();
    if (e.k === 'lum' && !e.dead) { lumShape(g, e.x, e.y + Math.sin(e.t * 3) * 5, 1, e.red, e.t); return; }
    if ((e.k === 'toad' || e.k === 'flyer' || e.k === 'spiky') && !e.dead) {
      g.save(); g.translate(e.x, e.y);
      if (e.bub !== undefined) { const wob = Math.sin(e.bub * 12) * 0.06; g.translate(0, -30); g.rotate(Math.sin(e.bub * 3) * 0.3); g.scale(0.7 + wob, 0.7 - wob); g.translate(0, 30); }
      if (e.k === 'toad') {
        const d = Math.sign(e.vx) || 1, hop = Math.abs(Math.sin((e.t || 0) * 9)) * 6;
        g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, 0, 26, 6, 0, 0, 7); g.fill();
        g.fillStyle = '#3b1a6e'; for (const fx of [-14, 12]) { g.beginPath(); g.ellipse(fx + Math.sin((e.t || 0) * 18 + fx) * 4, -4, 10, 6, 0, 0, 7); g.fill(); ink(g, 3); }
        g.fillStyle = '#c0392b'; g.beginPath(); g.ellipse(0, -30 - hop, 28, 26, 0, 0, 7); g.fill(); ink(g);
        g.fillStyle = '#ff8a7a'; g.beginPath(); g.ellipse(d * 4, -22 - hop, 16, 12, 0, 0, 7); g.fill();
        for (const ex of [-10, 10]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(ex + d * 6, -50 - hop, 11, 0, 7); g.fill(); ink(g, 3); g.fillStyle = INK; g.beginPath(); g.arc(ex + d * 9, -49 - hop, 4.5, 0, 7); g.fill(); }
        g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.arc(d * 6, -30 - hop, 9, 0.2, Math.PI - 0.2); g.stroke();
        g.fillStyle = '#fff'; g.beginPath(); g.moveTo(d * 2, -26 - hop); g.lineTo(d * 5, -20 - hop); g.lineTo(d * 8, -26 - hop); g.fill();
      } else if (e.k === 'flyer') {
        const fl = Math.sin(t * 22 + e.x) * 0.7;
        g.translate(0, -30);
        g.fillStyle = 'rgba(220,240,255,.7)'; g.beginPath(); g.ellipse(-20, -16 - fl * 8, 22, 10, -0.6 - fl * 0.4, 0, 7); g.ellipse(20, -16 - fl * 8, 22, 10, 0.6 + fl * 0.4, 0, 7); g.fill(); ink(g, 2);
        g.fillStyle = '#ffb02e'; g.beginPath(); g.ellipse(0, 0, 22, 18, 0, 0, 7); g.fill(); ink(g);
        g.fillStyle = INK; g.fillRect(-6, -17, 5, 34); g.fillRect(6, -15, 5, 30);
        g.fillStyle = '#fff'; g.beginPath(); g.arc(-8, -4, 7, 0, 7); g.arc(8, -4, 7, 0, 7); g.fill(); g.fillStyle = INK; g.beginPath(); g.arc(-7, -3, 3, 0, 7); g.arc(9, -3, 3, 0, 7); g.fill();
        g.beginPath(); g.moveTo(0, 18); g.lineTo(-4, 28); g.lineTo(4, 28); g.fill();
      } else {
        const br = 1 + Math.sin((e.t || 0) * 3) * 0.04;
        g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, 0, 32, 7, 0, 0, 7); g.fill();
        g.fillStyle = '#e8ecf2'; for (let i = 0; i < 9; i++) { const a = Math.PI + (i / 8) * Math.PI; g.beginPath(); g.moveTo(Math.cos(a - 0.18) * 28, -24 + Math.sin(a - 0.18) * 24 * br); g.lineTo(Math.cos(a) * 48, -24 + Math.sin(a) * 44 * br); g.lineTo(Math.cos(a + 0.18) * 28, -24 + Math.sin(a + 0.18) * 24 * br); g.fill(); ink(g, 2.5); }
        g.fillStyle = '#4caf50'; g.beginPath(); g.ellipse(0, -24, 32, 26 * br, 0, 0, 7); g.fill(); ink(g);
        g.fillStyle = '#ffeb3b'; g.beginPath(); g.arc(-10, -30, 7, 0, 7); g.arc(10, -30, 7, 0, 7); g.fill(); g.fillStyle = INK; g.beginPath(); g.ellipse(-10, -30, 2, 5, 0, 0, 7); g.ellipse(10, -30, 2, 5, 0, 0, 7); g.fill();
      }
      g.restore();
      if (e.bub !== undefined) {
        const bx = e.x, by = e.y - 30, r = 46 + Math.sin(e.bub * 10) * 3;
        const bg = g.createRadialGradient(bx - 14, by - 16, 4, bx, by, r); bg.addColorStop(0, 'rgba(255,255,255,.55)'); bg.addColorStop(0.7, 'rgba(160,220,255,.12)'); bg.addColorStop(1, 'rgba(200,240,255,.5)');
        g.fillStyle = bg; g.beginPath(); g.arc(bx, by, r, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2.5; g.stroke();
        g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(bx - 18, by - 22, 10, 5, -0.6, 0, 7); g.fill();
      }
      return;
    }
    if (e.k === 'cage') {
      const ox = e.x + (e.shake ? Math.sin(t * 60) * e.shake * 6 : 0), oy = e.y;
      if (!e.open) {
        const au = g.createRadialGradient(ox, oy - 50, 10, ox, oy - 50, 110); au.addColorStop(0, 'rgba(180,90,255,.35)'); au.addColorStop(1, 'rgba(180,90,255,0)'); g.fillStyle = au; g.beginPath(); g.arc(ox, oy - 50, 110, 0, 7); g.fill();
        drawTeensy(g, ox, oy - 14, 0.9, Math.sin(t * 6) * 0.2, true);
        g.fillStyle = '#8a5a2c'; g.strokeStyle = INK;
        for (let i = -2; i <= 2; i++) { g.beginPath(); g.roundRect(ox + i * 14 - 4, oy - 96, 8, 92, 3); g.fill(); ink(g, 2.5); }
        g.fillStyle = '#c98a4b'; g.beginPath(); g.roundRect(ox - 42, oy - 108, 84, 18, 6); g.fill(); ink(g, 3); g.beginPath(); g.roundRect(ox - 42, oy - 10, 84, 14, 6); g.fill(); ink(g, 3);
        g.fillStyle = '#7a3fbf'; g.beginPath(); g.arc(ox, oy - 99, 7, 0, 7); g.fill(); ink(g, 2);
        if (e.hp === 1) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(ox - 20, oy - 90); g.lineTo(ox - 8, oy - 60); g.lineTo(ox - 16, oy - 40); g.stroke(); }
      } else if (e.ot < 2.4) {
        const a = Math.min(1, 2.4 - e.ot); g.globalAlpha = a;
        drawTeensy(g, ox, oy - 14 - Math.min(e.ot, 0.5) * 80 - Math.max(0, e.ot - 0.6) * 260, 0.9, Math.sin(t * 14) * 0.4, false);
        g.font = '800 26px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 6;
        if (e.ot < 1.4) { g.strokeText('Thanks!', ox, oy - 150 - e.ot * 30); g.fillText('Thanks!', ox, oy - 150 - e.ot * 30); }
        g.globalAlpha = 1;
      }
      return;
    }
    if (e.k === 'spring') {
      const sq = Math.sin(e.sq * Math.PI * 3) * e.sq * 0.35, ox = e.x, oy = e.y;
      g.fillStyle = '#f4ead2'; g.beginPath(); g.roundRect(ox - 12, oy - 40, 24, 40, 8); g.fill(); ink(g, 3);
      g.save(); g.translate(ox, oy - 44); g.scale(1 + sq, 1 - sq);
      g.fillStyle = Bm.accent[0]; g.beginPath(); g.ellipse(0, 0, 58, 32, 0, Math.PI, 0); g.quadraticCurveTo(0, 14, -58, 0); g.fill(); ink(g);
      g.fillStyle = 'rgba(255,255,255,.9)'; for (const [dx, dy, r] of [[-26, -12, 8], [4, -22, 10], [30, -8, 7], [-6, -6, 5]]) { g.beginPath(); g.arc(dx, dy, r, 0, 7); g.fill(); }
      g.restore(); return;
    }
    if (e.k === 'mover') {
      const x0 = e.x - e.w / 2, y = e.y;
      g.strokeStyle = 'rgba(60,40,30,.8)'; g.lineWidth = 3; for (const rx of [x0 + 14, x0 + e.w - 14]) { g.beginPath(); g.moveTo(rx, y); g.lineTo(rx, cam.y - 900); g.stroke(); }
      g.fillStyle = Bm.plank[1]; g.beginPath(); g.roundRect(x0, y, e.w, 22, 7); g.fill(); ink(g, 3.5);
      g.fillStyle = Bm.plank[0]; g.beginPath(); g.roundRect(x0 + 4, y + 2, e.w - 8, 8, 4); g.fill();
      g.fillStyle = INK; for (const nx of [x0 + 14, x0 + e.w - 14]) { g.beginPath(); g.arc(nx, y + 12, 3, 0, 7); g.fill(); }
      return;
    }
    if (e.k === 'wind') {
      const top = e.y0, bot = Math.min(e.y1, cam.y + 900);
      const gr = g.createLinearGradient(0, top, 0, bot); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.4, 'rgba(255,255,255,.10)'); gr.addColorStop(1, 'rgba(255,255,255,.18)');
      g.fillStyle = gr; g.fillRect(e.x - e.w / 2, top, e.w, bot - top);
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 4; g.lineCap = 'round';
      for (let i = 0; i < 6; i++) { const px = e.x - e.w / 2 + ((i + 0.5) / 6) * e.w, ph = (t * 1.6 + i * 0.37) % 1, py = bot - ph * (bot - top); g.beginPath(); g.moveTo(px + Math.sin(t * 3 + i) * 10, py); g.quadraticCurveTo(px + 18, py - 40, px + Math.sin(t * 3 + i + 1) * 10, py - 80); g.stroke(); }
      for (let i = 0; i < 4; i++) { const ph = (t * 0.5 + i * 0.25) % 1, px = e.x + Math.sin(t * 2 + i * 2) * e.w * 0.35, py = bot - ph * (bot - top); g.fillStyle = Bm.canopy[1]; g.save(); g.translate(px, py); g.rotate(t * 5 + i); g.beginPath(); g.ellipse(0, 0, 10, 4, 0, 0, 7); g.fill(); g.restore(); }
      return;
    }
    if (e.k === 'heart' && !e.dead) { const s = 1 + Math.sin(e.t * 5) * 0.08; g.save(); g.translate(e.x, e.y + Math.sin(e.t * 3) * 5); g.scale(s, s); g.fillStyle = '#ff3b5c'; heart(g, 0, 0, 20); ink(g, 3); g.restore(); return; }
    if (e.k === 'cp') {
      g.fillStyle = '#5a4030'; g.beginPath(); g.roundRect(e.x - 5, e.y - 110, 10, 110, 4); g.fill(); ink(g, 3);
      g.fillStyle = e.on ? '#ffcf4a' : '#8a8f9a'; g.beginPath(); g.roundRect(e.x - 16, e.y - 138, 32, 34, 9); g.fill(); ink(g, 3);
      if (e.on) { const fl = 1 + Math.sin(e.t * 12) * 0.1; const gl = g.createRadialGradient(e.x, e.y - 121, 2, e.x, e.y - 121, 70); gl.addColorStop(0, 'rgba(255,220,120,.7)'); gl.addColorStop(1, 'rgba(255,200,90,0)'); g.fillStyle = gl; g.beginPath(); g.arc(e.x, e.y - 121, 70, 0, 7); g.fill(); g.fillStyle = '#fff4c2'; g.beginPath(); g.ellipse(e.x, e.y - 121, 6, 10 * fl, 0, 0, 7); g.fill(); }
      return;
    }
    if (e.k === 'goal') {
      const ox = e.x, oy = e.y, bob = Math.sin(e.t * 2) * 6;
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + e.t * 0.4; g.fillStyle = 'rgba(255,230,120,.16)'; g.beginPath(); g.moveTo(ox, oy - 170); g.lineTo(ox + Math.cos(a) * 260, oy - 170 + Math.sin(a) * 260); g.lineTo(ox + Math.cos(a + 0.18) * 260, oy - 170 + Math.sin(a + 0.18) * 260); g.fill(); }
      g.fillStyle = '#6b4a8a'; g.beginPath(); g.roundRect(ox - 54, oy - 60, 108, 60, 10); g.fill(); ink(g); g.fillStyle = '#8f6bb5'; g.fillRect(ox - 46, oy - 54, 92, 10);
      g.save(); g.translate(ox, oy - 170 + bob);
      const cg = g.createLinearGradient(-50, 0, 50, 0); cg.addColorStop(0, '#d18a12'); cg.addColorStop(0.45, '#ffe680'); cg.addColorStop(1, '#c47a08');
      g.fillStyle = cg; g.beginPath(); g.moveTo(-48, -60); g.lineTo(48, -60); g.quadraticCurveTo(46, 20, 10, 34); g.lineTo(10, 64); g.lineTo(32, 76); g.lineTo(-32, 76); g.lineTo(-10, 64); g.lineTo(-10, 34); g.quadraticCurveTo(-46, 20, -48, -60); g.fill(); ink(g);
      g.strokeStyle = '#e3a92a'; g.lineWidth = 9; g.beginPath(); g.arc(-50, -24, 22, Math.PI * 0.5, Math.PI * 1.5); g.stroke(); g.beginPath(); g.arc(50, -24, 22, -Math.PI * 0.5, Math.PI * 0.5); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(-22, -24, 6, 26, 0.1, 0, 7); g.fill();
      g.restore();
    }
  }
  function drawTeensy(g, x, y, s, wave, caged) {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.fillStyle = '#4fa3ff'; g.beginPath(); g.ellipse(0, -18, 15, 18, 0, 0, 7); g.fill(); ink(g, 3);
    g.fillStyle = '#7fc0ff'; g.beginPath(); g.ellipse(0, -44, 17, 15, 0, 0, 7); g.fill(); ink(g, 3);
    g.fillStyle = '#ff9ec0'; g.beginPath(); g.ellipse(6, -38, 9, 7, 0, 0, 7); g.fill(); ink(g, 2);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(-4, -48, 4.5, 0, 7); g.arc(8, -50, 4, 0, 7); g.fill(); g.fillStyle = INK; g.beginPath(); g.arc(-3, -48, 2, 0, 7); g.arc(9, -50, 1.8, 0, 7); g.fill();
    g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(-10, -56); g.lineTo(-10, -68); g.lineTo(-4, -62); g.lineTo(0, -70); g.lineTo(4, -62); g.lineTo(10, -68); g.lineTo(10, -56); g.fill(); ink(g, 2);
    g.fillStyle = '#fff'; for (const sd of [-1, 1]) { g.beginPath(); g.arc(sd * 22, -24 - (caged ? Math.abs(wave) * 30 : 20 + wave * 20), 6, 0, 7); g.fill(); ink(g, 2); }
    g.restore();
  }
  function heart(g, x, y, r) { g.beginPath(); g.moveTo(x, y + r * 0.9); g.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.6, y - r * 1.3, x, y - r * 0.4); g.bezierCurveTo(x + r * 0.6, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r * 0.9); g.closePath(); g.fill(); }
  function drawFist(g, f) {
    const s = f.big ? 1.45 : 1, d = Math.sign(f.vx) || 1;
    g.fillStyle = 'rgba(255,255,255,.3)'; for (let i = 1; i <= 3; i++) { g.beginPath(); g.arc(f.x - d * i * 14, f.y, 12 * s - i * 2, 0, 7); g.fill(); }
    if (f.big) { const gl = g.createRadialGradient(f.x, f.y, 4, f.x, f.y, 40); gl.addColorStop(0, 'rgba(255,200,80,.7)'); gl.addColorStop(1, 'rgba(255,160,40,0)'); g.fillStyle = gl; g.beginPath(); g.arc(f.x, f.y, 40, 0, 7); g.fill(); }
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(f.x, f.y, 16 * s, 14 * s, 0, 0, 7); g.fill(); ink(g, 3.5);
    g.strokeStyle = INK; g.lineWidth = 2.5; for (const k of [-5, 1, 7]) { g.beginPath(); g.moveTo(f.x + d * 6 * s, f.y + k * s); g.lineTo(f.x + d * 13 * s, f.y + k * s); g.stroke(); }
  }
  function drawShadow(g) {
    let gy = null; for (let ty = Math.floor(P.y / T); ty < ROWS && ty < Math.floor(P.y / T) + 7; ty++) { if (tile(Math.floor(P.x / T), ty) === 1 || tile(Math.floor(P.x / T), ty) === 2) { gy = ty * T; break; } }
    if (gy === null) return; const d = clamp((gy - P.y) / 400, 0, 1);
    g.fillStyle = `rgba(20,0,40,${0.3 * (1 - d)})`; g.beginPath(); g.ellipse(P.x, gy, 26 * (1 - d * 0.5), 7 * (1 - d * 0.5), 0, 0, 7); g.fill();
  }
  function drawPip(g) {
    if (P.inv > 0 && Math.floor(P.inv * 14) % 2) return;
    const x = P.x, y = P.y, f = P.face, sq = P.sq, run = P.run, moving = Math.abs(P.vx) > 40 && P.on, air = !P.on;
    const sprint = Math.abs(P.vx) > RUN + 20;
    const lean = moving ? f * (sprint ? 10 : 5) : air ? f * 3 : 0;
    const bob = moving ? Math.abs(Math.sin(run * 2)) * 4 : Math.sin(t * 2.4) * 1.5;
    const bx = x + lean, by = y - 32 * sq - bob;
    // feet (floating sneakers)
    const ph = run * 2;
    const foot = (o, side) => {
      let fx, fy;
      if (P.win) { fx = x + side * 12; fy = y - 4 - Math.abs(Math.sin(t * 8)) * 20; }
      else if (air) { fx = x + side * 10 - f * 6; fy = y - 8 + (P.vy < 0 ? -side * 6 : 4); }
      else if (moving) { fx = x + Math.cos(ph + o) * (sprint ? 20 : 15) * f; fy = y - 5 - Math.max(0, Math.sin(ph + o)) * (sprint ? 14 : 10); }
      else { fx = x + side * 11; fy = y - 5; }
      g.fillStyle = '#ffcf33'; g.beginPath(); g.ellipse(fx + f * 4, fy, 13, 8, 0, 0, 7); g.fill(); ink(g, 3);
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(fx + f * 4, fy + 4, 12, 3, 0, 0, Math.PI); g.fill();
    };
    foot(Math.PI, -1);
    // scarf
    g.strokeStyle = '#ff3b4e'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(bx - f * 6, by - 12);
    for (let i = 1; i <= 4; i++) g.lineTo(bx - f * (6 + i * 11) - P.vx * 0.02 * i, by - 12 + Math.sin(t * 13 + i) * 4 + (P.heli ? -i * 3 : i * 2));
    g.stroke(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke();
    // torso (hoodie)
    const tw = 18 / Math.sqrt(sq), th = 20 * sq;
    g.save(); g.translate(bx, by); g.rotate(lean * 0.012);
    g.fillStyle = '#7d4be0'; g.beginPath(); g.ellipse(0, 0, tw, th, 0, 0, 7); g.fill(); ink(g);
    g.fillStyle = '#a07cf0'; g.beginPath(); g.ellipse(-5, -7, tw * 0.45, th * 0.4, 0, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(f * 3, 2, 7, 0, 7); g.fill(); ink(g, 2.5); g.fillStyle = '#7d4be0'; g.beginPath(); g.arc(f * 3, 2, 3, 0, 7); g.fill();
    g.restore();
    // head
    const hx = bx + f * 4, hy = by - th - 18;
    // hair: helicopter when gliding, tuft otherwise
    if (P.heli) {
      const a = t * 34;
      g.fillStyle = 'rgba(255,170,40,.25)'; g.beginPath(); g.ellipse(hx, hy - 30, 46, 9, 0, 0, 7); g.fill();
      for (const k of [0, Math.PI]) { const c = Math.cos(a + k); g.fillStyle = '#ffa62b'; g.beginPath(); g.ellipse(hx + c * 24, hy - 30, Math.abs(c) * 22 + 4, 7, 0, 0, 7); g.fill(); ink(g, 2.5); }
      g.fillStyle = '#ff8c1a'; g.beginPath(); g.arc(hx, hy - 26, 6, 0, 7); g.fill(); ink(g, 2.5);
    } else {
      const sway = Math.sin(t * 5) * 3 - P.vx * 0.012;
      g.fillStyle = '#ffa62b'; g.beginPath(); g.moveTo(hx - 12, hy - 14); g.quadraticCurveTo(hx - f * 10 + sway - 6, hy - 46, hx - f * 26 + sway, hy - 40); g.quadraticCurveTo(hx - f * 6, hy - 30, hx + 10, hy - 16); g.fill(); ink(g, 3);
      g.beginPath(); g.moveTo(hx - 4, hy - 16); g.quadraticCurveTo(hx + f * 4 + sway, hy - 44, hx - f * 12 + sway, hy - 50); g.quadraticCurveTo(hx + f * 2, hy - 34, hx + 8, hy - 15); g.fill(); ink(g, 3);
    }
    g.fillStyle = '#ffdcb8'; g.beginPath(); g.arc(hx, hy, 20, 0, 7); g.fill(); ink(g);
    g.fillStyle = '#ffb48a'; g.beginPath(); g.ellipse(hx + f * 16, hy + 4, 10, 8, 0, 0, 7); g.fill(); ink(g, 3);
    const blink = (t % 3.4) < 0.12;
    for (const ex of [2, 12]) { if (blink) { g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(hx + f * ex - 4, hy - 6); g.lineTo(hx + f * ex + 4, hy - 6); g.stroke(); } else { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(hx + f * ex, hy - 7, 5.5, 8, 0, 0, 7); g.fill(); ink(g, 2); g.fillStyle = INK; g.beginPath(); g.arc(hx + f * (ex + 2), hy - 6, 2.6, 0, 7); g.fill(); } }
    g.strokeStyle = INK; g.lineWidth = 2.5; g.beginPath(); g.arc(hx + f * 6, hy + 10, 6, 0.2, Math.PI - 0.6); g.stroke();
    foot(0, 1);
    // gloves (floating)
    const glove = (gx, gy, big) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(gx, gy, big ? 13 : 10, 0, 7); g.fill(); ink(g, 3); g.fillStyle = '#e8e2f2'; g.beginPath(); g.arc(gx - 2, gy + 3, big ? 6 : 4, 0, 7); g.fill(); };
    if (P.win) { glove(bx - 22, by - 40 - Math.abs(Math.sin(t * 8)) * 16); glove(bx + 22, by - 44 - Math.abs(Math.cos(t * 8)) * 16); }
    else if (P.heli) { glove(bx - 20, by - 16); glove(bx + 20, by - 16); }
    else if (P.wall) { glove(bx + P.wall * 22, by - 18); glove(bx + P.wall * 18, by + 4); }
    else {
      const sw = moving ? Math.sin(ph + 1.5) * (sprint ? 16 : 10) : Math.sin(t * 3) * 2;
      const charging = P.charge > 0.12;
      if (fists.length === 0) glove(bx + f * (P.punchT > 0 ? 34 : 24) + (charging ? -f * 10 : sw), by + 2 + (air ? -14 : 0), charging);
      if (charging) { const gl = g.createRadialGradient(bx - f * 2, by, 2, bx - f * 2, by, 30); gl.addColorStop(0, `rgba(255,200,80,${Math.min(0.8, P.charge)})`); gl.addColorStop(1, 'rgba(255,180,60,0)'); g.fillStyle = gl; g.beginPath(); g.arc(bx - f * 2, by, 30, 0, 7); g.fill(); }
      glove(bx - f * 20 - sw, by + 6 + (air ? -16 : 0));
    }
  }

  /* ----------------------------------- HUD ---------------------------------- */
  function hud(g) {
    const s = clamp(H / 760, 0.7, 1.3);
    // Lum counter
    const lx = 54 * s, ly = 52 * s, b = 1 + bump * 0.35;
    g.save(); g.translate(lx, ly); g.scale(b * s * 1.5, b * s * 1.5); lumShape(g, 0, 0, 1, kingT > 0, t); g.restore();
    txt(g, `${lums}`, lx + 34 * s, ly + 2, 44 * s * (1 + bump * 0.15), 'left', '#fff');
    // hearts
    for (let i = 0; i < 3; i++) { g.fillStyle = i < hearts ? '#ff3b5c' : 'rgba(255,255,255,.25)'; heart(g, lx - 10 * s + i * 40 * s, ly + 56 * s, 14 * s); g.lineWidth = 3; g.strokeStyle = INK; g.stroke(); }
    if (kingT > 0) { g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(lx - 20 * s, ly + 82 * s, 130 * s, 8 * s); g.fillStyle = '#ff3b5c'; g.fillRect(lx - 20 * s, ly + 82 * s, 130 * s * (kingT / 8), 8 * s); }
    // Teensies
    for (let i = 0; i < 3; i++) {
      const tx = W - (150 - i * 50) * s, ty = 72 * s;
      g.globalAlpha = i < teens ? 1 : 0.35; drawTeensy(g, tx, ty, 0.62 * s, i < teens ? Math.sin(t * 5 + i) * 0.3 : 0, true); g.globalAlpha = 1;
    }
    // level progress
    const prog = clamp(P.x / ((L.W - 9) * T), 0, 1), pw = 280 * s;
    g.fillStyle = 'rgba(20,0,40,.35)'; g.beginPath(); g.roundRect(W / 2 - pw / 2, 28 * s, pw, 10 * s, 5 * s); g.fill();
    g.fillStyle = '#ffd23f'; g.beginPath(); g.roundRect(W / 2 - pw / 2, 28 * s, Math.max(10 * s, pw * prog), 10 * s, 5 * s); g.fill();
    // flying Lums
    for (const f of flying) {
      if (f.t < 0) continue; const k = smooth(Math.min(1, f.t / 0.55)), cx = (f.sx + lx) / 2, cy = Math.min(f.sy, ly) - 160 * s;
      const px = (1 - k) * (1 - k) * f.sx + 2 * (1 - k) * k * cx + k * k * lx, py = (1 - k) * (1 - k) * f.sy + 2 * (1 - k) * k * cy + k * k * ly;
      lumShape(g, px, py, s * (1.1 - k * 0.3), f.v > 1, t + f.t);
    }
    if (banner) {
      const a = Math.min(1, banner.t * 2.2), pop = 1 + Math.max(0, banner.t - (banner.t > 2 ? 2.6 : 1.2)) * 0.6;
      g.globalAlpha = a; g.save(); g.translate(W / 2, H * 0.28); g.scale(pop, pop); g.rotate(Math.sin(t * 2) * 0.015);
      txt(g, banner.text, 0, 0, 64 * s, 'center', '#fff'); if (banner.sub) txt(g, banner.sub, 0, 54 * s, 24 * s, 'center', '#ffe680'); g.restore(); g.globalAlpha = 1;
    }
    if (tip) { g.globalAlpha = Math.min(1, tip.t * 2); g.fillStyle = 'rgba(20,0,40,.55)'; const tw = Math.min(W - 60, 760 * s); g.beginPath(); g.roundRect(W / 2 - tw / 2, H - 200 * s, tw, 56 * s, 28 * s); g.fill(); txt(g, tip.text, W / 2, H - 172 * s, 24 * s, 'center', '#fff'); g.globalAlpha = 1; }
    if (clear) results(g, s);
    if (over) { g.fillStyle = 'rgba(20,0,40,.6)'; g.fillRect(0, 0, W, H); txt(g, 'GAME OVER', W / 2, H * 0.42, 84 * s, 'center', '#ff5a7a'); txt(g, `${score} pts · ${lums} Lums`, W / 2, H * 0.42 + 70 * s, 30 * s, 'center', '#fff'); }
  }
  function txt(g, s, x, y, size, align, col) {
    g.font = `900 ${size}px Inter, "Rajdhani", system-ui, sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = size * 0.2; g.strokeStyle = INK; g.strokeText(s, x, y + size * 0.06); g.strokeText(s, x, y);
    g.fillStyle = col; g.fillText(s, x, y);
  }
  function results(g, s) {
    const c = clear, k = smooth(Math.min(1, c.t / 0.6));
    g.fillStyle = `rgba(20,0,40,${0.5 * k})`; g.fillRect(0, 0, W, H);
    const cw = Math.min(W - 80, 760 * s), ch = 380 * s, cx = W / 2, cy = H / 2 + (1 - k) * 200;
    g.save(); g.globalAlpha = k; g.fillStyle = '#fff6e0'; g.beginPath(); g.roundRect(cx - cw / 2, cy - ch / 2, cw, ch, 36 * s); g.fill(); g.lineWidth = 6 * s; g.strokeStyle = INK; g.stroke();
    txt(g, 'STAGE CLEAR!', cx, cy - ch / 2 + 6 * s, 58 * s, 'center', '#ffd23f');
    const shown = Math.floor(c.lums * smooth(clamp((c.t - 0.5) / 1.2, 0, 1)));
    g.save(); g.translate(cx - cw / 2 + 90 * s, cy - 40 * s); g.scale(1.8 * s, 1.8 * s); lumShape(g, 0, 0, 1, false, t); g.restore();
    txt(g, `${shown}`, cx - cw / 2 + 140 * s, cy - 40 * s, 52 * s, 'left', '#fff');
    for (let i = 0; i < 3; i++) { const show = c.t > 1.8 + i * 0.25; const sc = show ? 1 + Math.max(0, 0.3 - (c.t - 1.8 - i * 0.25)) * 2 : 0; if (sc) { g.globalAlpha = i < c.teens ? 1 : 0.3; drawTeensy(g, cx - cw / 2 + 110 * s + i * 70 * s, cy + 100 * s, 0.9 * s * sc, i < c.teens ? Math.sin(t * 6 + i) * 0.4 : 0, true); g.globalAlpha = k; } }
    if (c.t > 2.6) {
      const ps = 1 + Math.max(0, 0.35 - (c.t - 2.6)) * 3, col = ['#9aa3b5', '#cd7f32', '#cfd8e6', '#ffd23f'][c.cup];
      g.save(); g.translate(cx + cw / 2 - 150 * s, cy + 10 * s); g.scale(ps * s, ps * s);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + t * 0.5; g.fillStyle = 'rgba(255,210,63,.22)'; g.beginPath(); g.moveTo(0, -20); g.lineTo(Math.cos(a) * 150, -20 + Math.sin(a) * 150); g.lineTo(Math.cos(a + 0.2) * 150, -20 + Math.sin(a + 0.2) * 150); g.fill(); }
      g.fillStyle = col; g.beginPath(); g.moveTo(-44, -80); g.lineTo(44, -80); g.quadraticCurveTo(42, 0, 9, 14); g.lineTo(9, 40); g.lineTo(28, 52); g.lineTo(-28, 52); g.lineTo(-9, 40); g.lineTo(-9, 14); g.quadraticCurveTo(-42, 0, -44, -80); g.fill(); ink(g, 5);
      g.restore();
      txt(g, ['Keep trying!', 'Bronze cup', 'Silver cup', 'Gold cup!'][c.cup], cx + cw / 2 - 150 * s, cy + 130 * s, 26 * s, 'center', col);
    }
    txt(g, `+${c.bonus} bonus · total ${score}`, cx, cy + ch / 2 - 34 * s, 22 * s, 'center', '#ffe680');
    g.restore();
  }

  const loop = Loop.add((dt) => {
    if (!api.visible()) return;
    // adaptive quality: weak GPUs / software rasterisers drop the far billboard layers
    ema = ema * 0.92 + Math.min(dt, 0.25) * 0.08; warm += dt;
    if (warm > 1.5) { if (!lite && ema > 1 / 24) lite = true; else if (lite && ema < 1 / 50) lite = false; }
    dt = Math.min(dt, 0.1);
    const draw = scene ? render3d : render;
    if (paused || over) { draw(0); return; }
    // fixed-step simulation (≤ 1/60 s per step) so game speed is frame-rate independent
    const n = Math.max(1, Math.ceil(dt / (1 / 60))), h = dt / n;
    for (let i = 0; i < n && !over; i++) {
      t += h; shake = Math.max(0, shake - h);
      if (hitStop > 0) { hitStop -= h; continue; }
      physics(h); if (!over) entities(h);
    }
    draw(dt);
  });
  return {
    pause() { paused = true; }, resume() { paused = false; },
    restart() { reset(); },
    destroy() { loop(); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); keys.clear(); scene?.destroy(); },
    /** QA: 0 = full (shadows 2048, 1.5× res), 1 = balanced, 2 = fast (no shadows); auto-adapts unless locked. */
    setQuality(q, lock = true) { scene?.setQuality(q, lock); },
    /** QA: jump straight to stage n (0-based; biome = n % 3). */
    stage(n) { startLevel(n | 0); },
    get renderer() { return scene ? `3d (tier ${scene.tier})` : '2.5d canvas'; },
  };
}
