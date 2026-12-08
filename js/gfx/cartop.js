// Top-view images of OUR vehicle (the engine's Controlled Integrator mesh) for 2D HMI views such as the
// Sensors app. Everything is baked once from the top-view rasteriser (topview.js), so it is the
// same car the Paint app and the 3D home use:
//   solid(): the car wearing the owner's current paint, with tyres cut out (tyres are drawn
//            separately so they can steer, crab-walk or show a tyre state)
//   xray(c): technical x-ray line art: part boundaries (glass, canopy, lamps, trim) plus shading
//            creases, extracted from the mesh raster and tinted with colour c
//   overlay(kind, c): hood/trunk/head-lamp/tail-lamp masks tinted with c
// Images are PNG blob: URLs (short strings) so SVG views can re-render every frame cheaply.
// Geometry (TOP.wheels, TOP.box) is in the 200×440 "car box" used by the sensor drawings (nose up).
// C++ port: bake to RGBA8 textures at load; TOP.* come from the same raster pass.
import { TV, buildTopView, renderTop, CW, CH } from './topview.js';
import { Vehicle } from '../core/vehicle.js';
import { CV, SLOT } from './controlvehicle.js';
import { hexToRgb } from '../core/util.js';

const RES = 2;                       // topview mask supersampling (masks are CW*RES × CH*RES)
const BOX = 200 / CW;                // paint space → car box (200×440)
export const TOP = { ready: false, wheels: null, box: null };
const cache = new Map();

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function toURL(c) {
  const d = c.toDataURL('image/png'), bin = atob(d.slice(d.indexOf(',') + 1)), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([u8], { type: 'image/png' }));
}
function memo(key, make) { let u = cache.get(key); if (!u) { u = toURL(make()); cache.set(key, u); } return u; }
function tinted(mask, color, alpha = 1) {
  const c = canvas(mask.width, mask.height), g = c.getContext('2d');
  g.globalAlpha = alpha; g.drawImage(mask, 0, 0); g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  return c;
}

/** Bake the rasteriser and measure the wheels/silhouette. False until the vehicle mesh has loaded. */
export function ensureTop() {
  if (TOP.ready) return true;
  if (!(TV.ready || buildTopView())) return false;
  const W = CW * RES, H = CH * RES, ids = TV.ids, TYRE = 9, RIM = 10;
  // wheel boxes: tyre+rim pixels per quadrant
  const q = [0, 1, 2, 3].map(() => ({ x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, n: 0 }));
  let sx0 = 1e9, sx1 = -1e9, sy0 = 1e9, sy1 = -1e9;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const id = ids[y * W + x]; if (!id) continue;
    sx0 = Math.min(sx0, x); sx1 = Math.max(sx1, x); sy0 = Math.min(sy0, y); sy1 = Math.max(sy1, y);
    if (id !== TYRE && id !== RIM) continue;
    const b = q[(y < H / 2 ? 0 : 2) + (x < W / 2 ? 0 : 1)];
    b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); b.n++;
  }
  const k = BOX / RES;
  TOP.box = { x0: sx0 * k, x1: sx1 * k, y0: sy0 * k, y1: sy1 * k };
  // tyres hidden under the bodywork from above: fall back to typical positions inside the silhouette
  const bw = TOP.box.x1 - TOP.box.x0, bl = TOP.box.y1 - TOP.box.y0;
  const guess = (i) => ({ x: i % 2 ? TOP.box.x1 - bw * 0.1 : TOP.box.x0 + bw * 0.1, y: TOP.box.y0 + bl * (i < 2 ? 0.2 : 0.79) });
  TOP.wheels = q.map((b, i) => {
    if (b.n < 6) { const g = guess(i); return { x: g.x, y: g.y, w: bw * 0.13, h: bl * 0.15 }; }
    return { x: ((b.x0 + b.x1) / 2) * k, y: ((b.y0 + b.y1) / 2) * k, w: Math.max(bw * 0.1, (b.x1 - b.x0) * k), h: Math.max(bl * 0.12, (b.y1 - b.y0) * k) };
  });
  // tyres sit at the outer edge; keep a believable contact patch width
  for (const w of TOP.wheels) { w.w = Math.min(w.w, bw * 0.16); w.h = Math.min(Math.max(w.h, bl * 0.13), bl * 0.17); }
  // mirror-symmetric per axle (one side is often partly hidden under the bodywork)
  const cx = (TOP.box.x0 + TOP.box.x1) / 2;
  for (const [l, r] of [[0, 1], [2, 3]]) {
    const A = TOP.wheels[l], B = TOP.wheels[r], half = Math.max(cx - A.x, B.x - cx), y = (A.y + B.y) / 2, w = Math.max(A.w, B.w), hh = Math.max(A.h, B.h);
    Object.assign(A, { x: cx - half, y, w, h: hh }); Object.assign(B, { x: cx + half, y, w, h: hh });
  }
  TOP.ready = true;
  return true;
}

/** Our car in its current paint, tyres removed (drawn separately). */
export function solid() {
  const p = Vehicle.paint;
  return memo('solid:' + JSON.stringify([p.zones, p.finish, p.livery]), () => {
    const c = canvas(CW * RES, CH * RES), g = c.getContext('2d');
    g.scale(RES, RES); renderTop(g, { ...p, strokes: null }, null); g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'destination-out';
    for (const m of [TV.masks.tyre, TV.masks.rim]) if (m) g.drawImage(m, 0, 0);
    return c;
  });
}

/** X-ray line art of our car: silhouette, part boundaries and shading creases in `color`. */
export function xray(color = '#9fb6d6') {
  return memo('xray:' + color, () => {
    const W = CW * RES, H = CH * RES, ids = TV.ids, TYRE = 9, RIM = 10;
    const sh = TV.shade.getContext('2d').getImageData(0, 0, W, H).data;
    const c = canvas(W, H), g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data;
    const m = /^#?([0-9a-f]{6})$/i.exec(color), n = m ? parseInt(m[1], 16) : 0x9fb6d6, R = n >> 16, G = (n >> 8) & 255, B = n & 255;
    const body = (id) => id && id !== TYRE && id !== RIM;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, id = ids[i]; if (!body(id)) continue;
      const l = ids[i - 1], r = ids[i + 1], u = ids[i - W], dn = ids[i + W];
      let a = 0.08 + (sh[i * 4] / 255) * 0.1;                                    // faint volume fill
      if (!body(l) || !body(r) || !body(u) || !body(dn)) a = 1;                     // silhouette
      else if (l !== id || r !== id || u !== id || dn !== id) a = Math.max(a, 0.8);  // part boundary
      else {                                                                        // shading crease
        const gx = sh[(i + 1) * 4] - sh[(i - 1) * 4], gy = sh[(i + W) * 4] - sh[(i - W) * 4];
        const e = Math.hypot(gx, gy) / 255; if (e > 0.05) a = Math.max(a, Math.min(0.6, e * 2.2));
      }
      d[i * 4] = R; d[i * 4 + 1] = G; d[i * 4 + 2] = B; d[i * 4 + 3] = Math.round(a * 255);
    }
    g.putImageData(im, 0, 0);
    return c;
  });
}

/** World half-extents (HMI metres) covered by the 200×440 top-view image — for the live x-ray layer. */
export function topExtent() { return { hw: CW / (2 * TV.k), hh: CH / (2 * TV.k) }; }

/** Tinted part overlay: 'hood' | 'trunk' | 'head' | 'tail'. */
export function overlay(kind, color, alpha = 1) {
  return memo(`ov:${kind}:${color}:${alpha}`, () => {
    let mask = kind === 'hood' ? TV.masks.hood : kind === 'head' ? TV.masks.head : kind === 'tail' ? TV.masks.tail : null;
    if (kind === 'trunk') {          // rear deck: paintable area behind the canopy, last ~14 % of the length
      const W = CW * RES, H = CH * RES, y0 = Math.round((TOP.box.y1 - (TOP.box.y1 - TOP.box.y0) * 0.14) / BOX * RES);
      mask = canvas(W, H); const g = mask.getContext('2d'); g.drawImage(TV.paintable, 0, 0); g.globalCompositeOperation = 'destination-in'; g.fillRect(0, y0, W, H - y0);
    }
    if (!mask) return canvas(2, 2);
    return tinted(mask, color, alpha);
  });
}

// repaint invalidates the solid image (keep x-ray/overlays, they don't depend on paint)
Vehicle.on?.('paint', () => { for (const [k, u] of cache) if (k.startsWith('solid:')) { URL.revokeObjectURL(u); cache.delete(k); } });

/* ------------------------------- side view -------------------------------- */
// Side elevation of our car (nose LEFT), software-rasterised from the engine mesh with the owner's
// paint per material slot. Also returns the roof-line profile so 2D views can swing the hood and
// tailgate open along the real body shape. Units: SVG px in a 260-wide box (height follows).
export const SIDE_W = 260;
let sideCache = null;
export function side() {
  if (!CV.ready) return null;
  const p = Vehicle.paint, key = JSON.stringify(p.zones);
  if (sideCache && sideCache.key === key) return sideCache;
  if (sideCache) URL.revokeObjectURL(sideCache.url);
  const S = 2, { min, max } = CV.bounds, len = max[2] - min[2], k = (SIDE_W * S) / len;
  const W = SIDE_W * S, H = Math.ceil((max[1] - min[1]) * k) + 4;
  const z = p.zones, col = {
    [SLOT.BODY]: z.body, [SLOT.CANOPY]: z.roof, [SLOT.GLASS]: '#0d141c', [SLOT.PLASTIC]: '#16171a', [SLOT.TYRE]: '#0c0c0e',
    [SLOT.RIM]: z.rims, [SLOT.CAP]: z.calipers, [SLOT.BRAKE]: '#8d929a', [SLOT.TRIM]: z.mirrors, [SLOT.HEAD]: '#eef6ff', [SLOT.TAIL]: '#ff2338',
  };
  const rgb = {}; for (const s in col) rgb[s] = hexToRgb(col[s]);
  const { pos, nrm, slot, count } = CV.tris, depth = new Float32Array(W * H).fill(-1e9), img = new Uint8ClampedArray(W * H * 4);
  const L = [0.35, 0.8, 0.48], Ll = Math.hypot(...L); L.forEach((v, i) => (L[i] = v / Ll));
  const P = (t, j) => [(max[2] - pos[t * 9 + j * 3 + 2]) * k, (max[1] - pos[t * 9 + j * 3 + 1]) * k + 2, pos[t * 9 + j * 3]];
  for (let t = 0; t < count; t++) {
    const nx = nrm[t * 9]; if (nx < -0.02) continue;          // faces looking at the viewer (+x side)
    const a = P(t, 0), b = P(t, 1), c = P(t, 2), area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-6) continue;
    const lam = Math.max(0, nx * L[0] + nrm[t * 9 + 1] * L[1] + nrm[t * 9 + 2] * L[2]);
    const sl = slot[t], base = rgb[sl] || [120, 120, 120], glossy = sl === SLOT.BODY || sl === SLOT.CANOPY || sl === SLOT.GLASS;
    const sh = 0.38 + 0.62 * lam, spec = glossy ? Math.pow(Math.max(0, nrm[t * 9 + 1]), 6) * 60 : 0;
    const emit = sl === SLOT.HEAD || sl === SLOT.TAIL;
    const cr = emit ? base[0] : base[0] * sh + spec, cg = emit ? base[1] : base[1] * sh + spec, cb = emit ? base[2] : base[2] * sh + spec;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area, w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area, w2 = 1 - w0 - w1;
      if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
      const d = w0 * a[2] + w1 * b[2] + w2 * c[2], i = y * W + x;
      if (d <= depth[i]) continue;
      depth[i] = d; img[i * 4] = cr; img[i * 4 + 1] = cg; img[i * 4 + 2] = cb; img[i * 4 + 3] = 255;
    }
  }
  // roof-line profile (top-most body pixel per SVG column)
  const prof = new Float32Array(SIDE_W).fill(NaN);
  for (let u = 0; u < SIDE_W; u++) for (let y = 0; y < H; y++) if (img[(y * W + u * S) * 4 + 3]) { prof[u] = y / S; break; }
  const cv = canvas(W, H); cv.getContext('2d').putImageData(new ImageData(img, W, H), 0, 0);
  // hood ends at the windshield base (topview measured it), tailgate = rear ~14 %
  const hoodU = TV.ready && Number.isFinite(TV.hoodZ) ? Math.round(((max[2] - TV.hoodZ) * k) / S) : Math.round(SIDE_W * 0.3);
  sideCache = { key, url: toURL(cv), w: SIDE_W, h: H / S, prof, hoodU: Math.max(20, Math.min(SIDE_W * 0.45, hoodU)), tailU: Math.round(SIDE_W * 0.86) };
  return sideCache;
}
