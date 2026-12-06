// Top-down "paint space" of the Controlled Integrator. The engine mesh is rasterised once (software
// z-buffer, height as depth) into per-material masks + a lighting layer in a CW×CH canvas space. The
// Paint app composites zone colours, livery, finish and brush strokes through those masks, and the same
// livery layer is projected (planar, from above) onto the 3D solid model — so what you paint in 2D is
// exactly what the 3D vehicle wears.
// C++ port: identical — rasterise once at load into R8 masks, livery is an RGBA8 texture.
import { drawSkin } from '../services/skins.js';
import { CV, SLOT, PART } from './controlvehicle.js';
import { seeded, hexToRgb } from '../core/util.js';

export const CW = 400, CH = 880;   // paint space (front of the car = top)
const RES = 2;                      // mask supersampling
export const TV = { ready: false, k: 1, masks: {}, shade: null, sil: null, ids: null, anchors: null };
const CAT = { body: 1, hood: 2, canopy: 3, glass: 4, plastic: 5, trim: 6, head: 7, tail: 8, tyre: 9, rim: 10 };
export const CAT_NAMES = Object.fromEntries(Object.entries(CAT).map(([k, v]) => [v, k]));

/** HMI (x, z) → paint-space pixel. */
export const toTop = (x, z) => [CW / 2 - x * TV.k, CH / 2 - z * TV.k];

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

export function buildTopView() {
  if (TV.ready || !CV.ready) return TV.ready;
  const W = CW * RES, H = CH * RES;
  TV.k = (CH - 36) / (CV.bounds.max[2] - CV.bounds.min[2]);
  const { pos, nrm, slot, part, count } = CV.tris;
  // windshield front edge → hood starts ahead of it
  let gz = -1e9; for (let t = 0; t < count; t++) if (slot[t] === SLOT.GLASS && nrm[t * 9 + 1] > 0.3) gz = Math.max(gz, (pos[t * 9 + 2] + pos[t * 9 + 5] + pos[t * 9 + 8]) / 3);
  TV.hoodZ = gz;
  const ids = new Uint8Array(W * H), depth = new Float32Array(W * H).fill(-1e9), shade = new Uint8Array(W * H);
  const L = [0.3, 0.86, 0.42], Ll = Math.hypot(...L); L[0] /= Ll; L[1] /= Ll; L[2] /= Ll;
  for (let t = 0; t < count; t++) {
    const ny = nrm[t * 9 + 1]; if (ny < -0.05) continue;
    const s = slot[t], p = part[t];
    const cz = (pos[t * 9 + 2] + pos[t * 9 + 5] + pos[t * 9 + 8]) / 3;
    let cat = s === SLOT.BODY ? (p === PART.BODY && cz > gz && ny > 0.3 ? CAT.hood : CAT.body) : s === SLOT.CANOPY ? CAT.canopy : s === SLOT.GLASS ? CAT.glass : s === SLOT.PLASTIC ? CAT.plastic : s === SLOT.TRIM || s === SLOT.BRAKE ? CAT.trim : s === SLOT.HEAD ? CAT.head : s === SLOT.TAIL ? CAT.tail : s === SLOT.TYRE ? CAT.tyre : CAT.rim;
    const lam = Math.max(0, nrm[t * 9] * L[0] + ny * L[1] + nrm[t * 9 + 2] * L[2]);
    const sh = Math.round(255 * Math.min(1, (0.42 + 0.58 * lam) * (0.62 + 0.38 * Math.max(0, ny))));
    // project
    const P = [0, 1, 2].map((k) => { const [u, v] = toTop(pos[t * 9 + k * 3], pos[t * 9 + k * 3 + 2]); return [u * RES, v * RES, pos[t * 9 + k * 3 + 1]]; });
    const [a, b, c] = P;
    const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), maxX = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), maxY = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-6) continue;
    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5;
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
        const w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
        const d = w0 * a[2] + w1 * b[2] + w2 * c[2], i = y * W + x;
        if (d > depth[i]) { depth[i] = d; ids[i] = cat; shade[i] = sh; }
      }
    }
  }
  // masks
  for (const [name, id] of Object.entries(CAT)) {
    const c = canvas(W, H), g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data;
    let any = false;
    for (let i = 0; i < ids.length; i++) if (ids[i] === id) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = 255; any = true; }
    g.putImageData(im, 0, 0); TV.masks[name] = any ? c : null;
  }
  { // body + hood union (paintable area), whole silhouette, lighting
    const mk = (pred, val) => { const c = canvas(W, H), g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data; for (let i = 0; i < ids.length; i++) if (pred(ids[i])) { const v = val ? val(i) : 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); return c; };
    TV.paintable = mk((id) => id === CAT.body || id === CAT.hood);
    TV.sil = mk((id) => id > 0);
    TV.shade = mk((id) => id > 0, (i) => shade[i]);
  }
  TV.ids = ids;
  // anchors for race numbers: hood centre & canopy centre
  const centre = (id) => { let sx = 0, sy = 0, n = 0, y0 = 1e9, y1 = -1e9; for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (ids[y * W + x] === id) { sx += x; sy += y; n++; y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return n ? { x: sx / n / RES, y: sy / n / RES, h: (y1 - y0) / RES } : null; };
  const hd = centre(CAT.hood), cn = centre(CAT.canopy);
  TV.anchors = { hood: hd ? [CW / 2, hd.y, Math.min(48, hd.h * 0.3)] : [200, 150, 46], roof: cn ? [CW / 2, cn.y, Math.min(44, cn.h * 0.22)] : [200, 450, 44] };
  TV.ready = true;
  return true;
}

/** Category under a paint-space point ('body', 'hood', 'canopy', … or null). */
export function catAt(x, y) {
  if (!TV.ready) return null;
  const X = Math.floor(x * RES), Y = Math.floor(y * RES);
  if (X < 0 || Y < 0 || X >= CW * RES || Y >= CH * RES) return null;
  return CAT_NAMES[TV.ids[Y * CW * RES + X]] || null;
}

/* ------------------------------ livery layer ------------------------------ */
export const PATTERNS = [['none', 'None'], ['stripes', 'Racing stripes'], ['side', 'Side stripes'], ['chevron', 'Chevrons'], ['split', 'Split tone'], ['fade', 'Gradient fade'], ['hex', 'Hex camo'], ['flames', 'Flames'], ['checker', 'Checkered']];

export function drawPattern(g, L) {
  const c1 = L.color, c2 = L.color2;
  g.save();
  switch (L.pattern) {
    case 'stripes': g.fillStyle = c1; g.fillRect(162, 0, 30, CH); g.fillRect(208, 0, 30, CH); g.fillStyle = c2; g.fillRect(158, 0, 4, CH); g.fillRect(192, 0, 4, CH); g.fillRect(204, 0, 4, CH); g.fillRect(238, 0, 4, CH); break;
    case 'side': g.fillStyle = c1; for (const x of [34, 346]) { g.beginPath(); g.moveTo(x - 10, 140); g.bezierCurveTo(x + (x < 200 ? 30 : -30), 400, x + (x < 200 ? 30 : -30), 500, x - (x < 200 ? -4 : 4), 780); g.lineTo(x + (x < 200 ? 22 : -22), 780); g.bezierCurveTo(x + (x < 200 ? 52 : -52), 500, x + (x < 200 ? 52 : -52), 400, x + (x < 200 ? 16 : -16), 140); g.fill(); } break;
    case 'chevron': g.strokeStyle = c1; g.lineWidth = 26; for (let y = 120; y < 860; y += 110) { g.beginPath(); g.moveTo(20, y + 70); g.lineTo(200, y); g.lineTo(380, y + 70); g.stroke(); } break;
    case 'split': g.fillStyle = c1; g.beginPath(); g.moveTo(200, 0); g.lineTo(400, 0); g.lineTo(400, CH); g.lineTo(200, CH); g.fill(); g.strokeStyle = c2; g.lineWidth = 6; g.beginPath(); g.moveTo(200, 0); g.lineTo(200, CH); g.stroke(); break;
    case 'fade': { const lg = g.createLinearGradient(0, CH, 0, 260); lg.addColorStop(0, c1); lg.addColorStop(1, c1 + '00'); g.fillStyle = lg; g.fillRect(0, 0, CW, CH); break; }
    case 'hex': { const r = seeded(5); const s = 34; for (let y = 0; y < CH + s; y += s * 0.86) for (let x = 0; x < CW + s; x += s) { if (r() < 0.45) continue; const ox = (Math.round(y / (s * 0.86)) % 2) * s / 2; g.fillStyle = r() < 0.5 ? c1 : c2; g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k + Math.PI / 6; g.lineTo(x + ox + Math.cos(a) * s * 0.52, y + Math.sin(a) * s * 0.52); } g.fill(); } break; }
    case 'flames': g.fillStyle = c1; for (const s of [1, -1]) { g.save(); if (s < 0) { g.translate(CW, 0); g.scale(-1, 1); } g.beginPath(); g.moveTo(120, 20); for (let k = 0; k < 5; k++) { const y = 140 + k * 70; g.bezierCurveTo(130 + k * 6, y - 40, 180 - k * 4, y - 20, 150 + k * 20, y + 40 + k * 12); g.bezierCurveTo(140 + k * 10, y + 10, 110, y, 100 - k * 4, y + 20); } g.lineTo(40, 120); g.closePath(); g.fill(); g.restore(); } g.fillStyle = c2; g.globalAlpha = 0.6; g.beginPath(); g.ellipse(200, 120, 60, 40, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; break;
    case 'checker': { const s = 28; for (let y = 640; y < CH; y += s) for (let x = 0; x < CW; x += s) { g.fillStyle = (x / s + y / s) % 2 ? c1 : c2; g.fillRect(x, y, s, s); } break; }
    default: if (L.pattern && L.pattern.startsWith('skin:')) drawSkin(g, L);
  }
  g.restore();
}

/** Tinted copy of a mask (cached per mask + colour — brush strokes redraw every frame). */
const tintCache = new Map(); let maskSeq = 0;
function tint(mask, color) {
  if (!mask._id) mask._id = ++maskSeq;
  const key = mask._id + color; let c = tintCache.get(key);
  if (c) return c;
  if (tintCache.size > 48) tintCache.clear();
  c = canvas(mask.width, mask.height); const g = c.getContext('2d');
  g.drawImage(mask, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  tintCache.set(key, c);
  return c;
}

/**
 * Livery layer: everything that is "paint" on the body (base, hood, pattern, numbers, freehand strokes),
 * un-masked, in CW×CH space. Used directly as the 3D model's planar-projected paint texture.
 */
export function renderLivery(g, paint, strokes, { numbers = true } = {}) {
  const z = paint.zones, L = paint.livery;
  g.save();
  g.fillStyle = z.body; g.fillRect(0, 0, CW, CH);
  if (TV.masks.hood && z.hood !== z.body) g.drawImage(tint(TV.masks.hood, z.hood), 0, 0, CW, CH);
  drawPattern(g, L);
  if (numbers && L.numberOn && L.number) {
    for (const [x, y, r] of [TV.anchors.hood]) {
      g.fillStyle = '#f4f4f4'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#111'; g.font = `700 ${r * 1.15}px Orbitron, Rajdhani, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(L.number, x, y + 2);
    }
  }
  if (strokes) g.drawImage(strokes, 0, 0, CW, CH);
  g.restore();
}

let flakes = null;
function flakePattern(g) {
  if (!flakes) { flakes = canvas(128, 128); const x = flakes.getContext('2d'); const r = seeded(9); for (let i = 0; i < 1400; i++) { x.fillStyle = `rgba(255,255,255,${r() * 0.35})`; x.fillRect(r() * 128, r() * 128, 1.2, 1.2); } for (let i = 0; i < 600; i++) { x.fillStyle = `rgba(0,0,0,${r() * 0.3})`; x.fillRect(r() * 128, r() * 128, 1.2, 1.2); } }
  return g.createPattern(flakes, 'repeat');
}

let work = null;
/** Full photoreal-ish top view of the Controlled Integrator wearing `paint`. Draws into g (CW×CH space). */
export function renderTop(g, paint, strokes) {
  const z = paint.zones, f = paint.finish, W = CW * RES, H = CH * RES;
  if (!work) work = { a: canvas(W, H), b: canvas(W, H) };
  const A = work.a.getContext('2d'), B = work.b.getContext('2d');
  A.setTransform(1, 0, 0, 1, 0, 0); A.globalCompositeOperation = 'source-over'; A.clearRect(0, 0, W, H);
  // 1. paint layer clipped to paintable body
  B.setTransform(1, 0, 0, 1, 0, 0); B.globalCompositeOperation = 'source-over'; B.clearRect(0, 0, W, H);
  B.save(); B.scale(RES, RES); renderLivery(B, paint, strokes); B.restore();
  // finish effects on the paint
  B.save(); B.scale(RES, RES);
  if (f === 'metallic' || f === 'pearl') { B.globalCompositeOperation = 'overlay'; B.fillStyle = flakePattern(B); B.fillRect(0, 0, CW, CH); }
  if (f === 'pearl') { const pg = B.createLinearGradient(0, 0, CW, CH); pg.addColorStop(0, 'rgba(255,80,200,.18)'); pg.addColorStop(0.5, 'rgba(80,220,255,.16)'); pg.addColorStop(1, 'rgba(255,240,120,.16)'); B.globalCompositeOperation = 'screen'; B.fillStyle = pg; B.fillRect(0, 0, CW, CH); }
  if (f === 'chrome') { const cg = B.createLinearGradient(0, 0, CW, 0); [0, 0.12, 0.25, 0.38, 0.5, 0.62, 0.75, 0.88, 1].forEach((s, i) => cg.addColorStop(s, i % 2 ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.45)')); B.globalCompositeOperation = 'overlay'; B.fillStyle = cg; B.fillRect(0, 0, CW, CH); }
  B.restore();
  B.globalCompositeOperation = 'destination-in'; B.drawImage(TV.paintable, 0, 0);
  A.drawImage(work.b, 0, 0);
  // 2. other materials
  const layer = (m, color) => { if (!m) return; A.drawImage(tint(m, color), 0, 0); };
  layer(TV.masks.canopy, z.roof); layer(TV.masks.glass, z.glass); layer(TV.masks.plastic, '#141518'); layer(TV.masks.trim, z.mirrors);
  layer(TV.masks.tyre, '#0d0d0f'); layer(TV.masks.rim, z.rims); layer(TV.masks.head, '#eef6ff'); layer(TV.masks.tail, '#ff2338');
  // 3. lighting (multiply) — transparent outside the silhouette so nothing leaks
  A.globalCompositeOperation = 'multiply'; A.drawImage(TV.shade, 0, 0);
  // 4. specular sheen + glass reflections
  A.globalCompositeOperation = 'screen';
  if (f !== 'matte') {
    const spec = { gloss: 0.34, metallic: 0.28, pearl: 0.3, satin: 0.14, chrome: 0.45 }[f] || 0.28;
    B.globalCompositeOperation = 'source-over'; B.clearRect(0, 0, W, H);
    const sg = B.createLinearGradient(W * 0.22, 0, W * 0.78, 0); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.45, `rgba(255,255,255,${spec * 0.6})`); sg.addColorStop(0.5, `rgba(255,255,255,${spec})`); sg.addColorStop(0.58, `rgba(255,255,255,${spec * 0.4})`); sg.addColorStop(1, 'rgba(255,255,255,0)');
    B.fillStyle = sg; B.fillRect(0, 0, W, H);
    B.globalCompositeOperation = 'destination-in'; B.drawImage(TV.paintable, 0, 0);
    A.drawImage(work.b, 0, 0);
  }
  for (const m of [TV.masks.glass, TV.masks.canopy]) {
    if (!m) continue;
    B.globalCompositeOperation = 'source-over'; B.clearRect(0, 0, W, H);
    const gg = B.createLinearGradient(W * 0.2, H * 0.3, W * 0.8, H * 0.7); gg.addColorStop(0, 'rgba(255,255,255,.28)'); gg.addColorStop(0.35, 'rgba(255,255,255,0)'); gg.addColorStop(0.65, 'rgba(255,255,255,.1)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
    B.fillStyle = gg; B.fillRect(0, 0, W, H); B.globalCompositeOperation = 'destination-in'; B.drawImage(m, 0, 0);
    A.drawImage(work.b, 0, 0);
  }
  A.globalCompositeOperation = 'source-over';
  // compose onto target: soft shadow, car, lamp glow
  g.save();
  g.save(); g.filter = 'blur(16px)'; g.globalAlpha = 0.75; g.drawImage(TV.sil, 0, 8, CW, CH); g.restore();
  g.drawImage(work.a, 0, 0, CW, CH);
  g.globalCompositeOperation = 'screen'; g.filter = 'blur(6px)';
  if (TV.masks.head) g.drawImage(tint(TV.masks.head, '#bfe3ff'), 0, 0, CW, CH);
  if (TV.masks.tail) g.drawImage(tint(TV.masks.tail, '#ff2338'), 0, 0, CW, CH);
  g.restore();
}

/** Clip helper for the brush: keep only pixels inside the paintable body. */
export function clipToPaintable(g) { g.save(); g.globalCompositeOperation = 'destination-in'; g.drawImage(TV.paintable, 0, 0, CW, CH); g.restore(); }
/** Outline a category for zone highlighting. */
export function outlineCat(g, names, s) {
  for (const n of names) {
    const m = TV.masks[n]; if (!m) continue;
    g.save(); g.globalAlpha = 0.55; g.globalCompositeOperation = 'screen'; g.drawImage(tint(m, 'rgba(255,255,255,.35)'), 0, 0, CW, CH); g.restore();
  }
}
export function liveryRGB(paint, strokes) {
  const c = canvas(CW, CH), g = c.getContext('2d'); renderLivery(g, paint, strokes); return c;
}
export { hexToRgb };
