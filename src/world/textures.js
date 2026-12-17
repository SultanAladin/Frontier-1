// Procedural canvas texture library — concrete, stone, metal, asphalt, glass,
// rubble, earth, foliage… all generated at runtime, no external assets.
//
// The canvas factory is injected so the same code runs in the browser
// (document.createElement) and in headless smoke tests (@napi-rs/canvas).

import * as THREE from 'three';
import { Rng, clamp, lerp } from '../core/rng.js';

let _createCanvas = null;
export function setCanvasFactory(fn) { _createCanvas = fn; }

export function createCanvas(w, h) {
  if (!_createCanvas) throw new Error('Canvas factory not set');
  return _createCanvas(w, h);
}

/* ------------------------------------------------------------------ noise */

function valueNoise(seed) {
  const perm = new Uint8Array(512);
  const r = new Rng(seed);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  r.shuffle(p);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

  const grad = (xi, yi) => perm[(perm[xi & 255] + yi) & 255] / 255;

  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = grad(xi, yi), b = grad(xi + 1, yi);
    const c = grad(xi, yi + 1), d = grad(xi + 1, yi + 1);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }

  function fbm(x, y, oct = 4, lac = 2.02, gain = 0.5) {
    let amp = 1, freq = 1, sum = 0, norm = 0;
    for (let i = 0; i < oct; i++) {
      sum += amp * noise(x * freq, y * freq);
      norm += amp; amp *= gain; freq *= lac;
    }
    return sum / norm;
  }

  function ridged(x, y, oct = 4) {
    let amp = 1, freq = 1, sum = 0, norm = 0;
    for (let i = 0; i < oct; i++) {
      const n = 1 - Math.abs(noise(x * freq, y * freq) * 2 - 1);
      sum += amp * n * n; norm += amp; amp *= 0.5; freq *= 2.1;
    }
    return sum / norm;
  }

  return { noise, fbm, ridged, rnd: r };
}

/* --------------------------------------------------------------- helpers */

function fillPixels(ctx, w, h, fn) {
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const c = fn(x, y, x / w, y / h);
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = c[3] === undefined ? 255 : c[3];
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Convert a luminance canvas to a tangent-space normal map canvas. */
export function heightToNormal(srcCanvas, strength = 2.0) {
  const w = srcCanvas.width, h = srcCanvas.height;
  const sctx = srcCanvas.getContext('2d');
  const src = sctx.getImageData(0, 0, w, h).data;
  const out = createCanvas(w, h);
  const octx = out.getContext('2d');
  const img = octx.createImageData(w, h);
  const d = img.data;
  const H = (x, y) => {
    const xi = ((x % w) + w) % w, yi = ((y % h) + h) % h;
    const i = (yi * w + xi) * 4;
    return (src[i] + src[i + 1] + src[i + 2]) / 765;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x - 1, y) - H(x + 1, y)) * strength;
      const dy = (H(x, y - 1) - H(x, y + 1)) * strength;
      const nz = 1;
      const len = Math.sqrt(dx * dx + dy * dy + nz * nz);
      const i = (y * w + x) * 4;
      d[i] = ((dx / len) * 0.5 + 0.5) * 255;
      d[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      d[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

function toTex(canvas, { srgb = false, repeat = 1, aniso = 8, name = '' } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.name = name;
  t.needsUpdate = true;
  return t;
}

/* ---------------------------------------------------- texture generators */

function genConcrete(size, seed, { base = [148, 148, 145], rough = 0.85, stain = 0.5, ties = false } = {}) {
  const n = valueNoise(seed);
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  fillPixels(ctx, size, size, (x, y) => {
    const f = n.fbm(x / 46, y / 46, 5);
    const g = n.fbm(x / 7 + 40, y / 7 + 9, 3);
    const speck = n.noise(x / 1.4, y / 1.4);
    let v = (f - 0.5) * 34 + (g - 0.5) * 16 + (speck - 0.5) * 14;
    // vertical weathering streaks
    const streak = n.fbm(x / 9, y / 90, 3);
    v -= Math.max(0, streak - 0.58) * 60 * stain;
    return [
      clamp(base[0] + v, 0, 255),
      clamp(base[1] + v, 0, 255),
      clamp(base[2] + v * 0.96, 0, 255),
    ];
  });
  if (ties) {
    ctx.fillStyle = 'rgba(70,70,68,0.55)';
    const step = size / 4;
    for (let ty = 1; ty < 4; ty++)
      for (let tx = 1; tx < 4; tx++) {
        ctx.beginPath();
        ctx.arc(tx * step, ty * step, size * 0.011, 0, Math.PI * 2);
        ctx.fill();
      }
    // form-panel seams
    ctx.strokeStyle = 'rgba(90,90,88,0.35)';
    ctx.lineWidth = Math.max(1, size / 512);
    ctx.beginPath(); ctx.moveTo(0, size / 2); ctx.lineTo(size, size / 2); ctx.stroke();
  }
  // roughness from same noise
  const rc = createCanvas(size, size);
  const rctx = rc.getContext('2d');
  fillPixels(rctx, size, size, (x, y) => {
    const f = n.fbm(x / 30 + 7, y / 30 + 3, 4);
    const v = clamp(0.72 + (f - 0.5) * 0.4, 0.3, 1) * 255;
    return [v, v, v];
  });
  return { albedo: canvas, rough: rc, normalStrength: 1.6 };
}

function genStone(size, seed) {
  const n = valueNoise(seed);
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  fillPixels(ctx, size, size, (x, y) => {
    // horizontal travertine banding
    const band = n.fbm(x / 140, y / 16, 5);
    const vein = n.ridged(x / 60, y / 10, 4);
    const speck = n.noise(x / 1.3 + 5, y / 1.3);
    let v = (band - 0.5) * 30 + (vein - 0.5) * 26 + (speck - 0.5) * 10;
    const base = [214, 205, 189];
    return [
      clamp(base[0] + v, 0, 255),
      clamp(base[1] + v * 0.98, 0, 255),
      clamp(base[2] + v * 0.9, 0, 255),
    ];
  });
  const rc = createCanvas(size, size);
  fillPixels(rc.getContext('2d'), size, size, (x, y) => {
    const f = n.fbm(x / 40 + 2, y / 40 + 9, 3);
    const v = clamp(0.55 + (f - 0.5) * 0.35, 0.25, 0.95) * 255;
    return [v, v, v];
  });
  return { albedo: canvas, rough: rc, normalStrength: 1.1 };
}

function genMetalPanel(size, seed) {
  const n = valueNoise(seed);
  const canvas = createCanvas(size, size);
  fillPixels(canvas.getContext('2d'), size, size, (x, y) => {
    const brush = n.fbm(x / 3, y / 90, 3);
    const grime = n.fbm(x / 60, y / 60, 4);
    let v = (brush - 0.5) * 18 - Math.max(0, grime - 0.6) * 40;
    const base = [116, 120, 126];
    return [clamp(base[0] + v, 0, 255), clamp(base[1] + v, 0, 255), clamp(base[2] + v * 1.03, 0, 255)];
  });
  const rc = createCanvas(size, size);
  fillPixels(rc.getContext('2d'), size, size, (x, y) => {
    const brush = n.fbm(x / 2.5, y / 80, 2);
    const v = clamp(0.42 + (brush - 0.5) * 0.3, 0.2, 0.8) * 255;
    return [v, v, v];
  });
  return { albedo: canvas, rough: rc, normalStrength: 0.7 };
}

function genAsphalt(size, seed) {
  const n = valueNoise(seed);
  const canvas = createCanvas(size, size);
  fillPixels(canvas.getContext('2d'), size, size, (x, y) => {
    const agg = n.noise(x / 1.6, y / 1.6);
    const patch = n.fbm(x / 70, y / 70, 4);
    const crack = n.ridged(x / 90 + 3, y / 90, 3);
    let v = 34 + (agg - 0.5) * 26 + (patch - 0.5) * 18;
    if (crack > 0.86) v -= 16;
    return [clamp(v, 0, 255), clamp(v * 1.01, 0, 255), clamp(v * 1.05, 0, 255)];
  });
  const rc = createCanvas(size, size);
  fillPixels(rc.getContext('2d'), size, size, (x, y) => {
    const agg = n.noise(x / 1.6 + 9, y / 1.6 + 4);
    const v = clamp(0.86 + (agg - 0.5) * 0.2, 0.6, 1) * 255;
    return [v, v, v];
  });
  return { albedo: canvas, rough: rc, normalStrength: 2.4 };
}

function genSidewalk(size, seed) {
  const n = valueNoise(seed);
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  fillPixels(ctx, size, size, (x, y) => {
    const agg = n.noise(x / 1.8, y / 1.8);
    const stain = n.fbm(x / 55 + 2, y / 55, 4);
    let v = 150 + (agg - 0.5) * 22 - Math.max(0, stain - 0.6) * 46;
    return [clamp(v, 0, 255), clamp(v * 0.995, 0, 255), clamp(v * 0.97, 0, 255)];
  });
  // expansion joints (4 slabs)
  ctx.strokeStyle = 'rgba(88,88,86,0.8)';
  ctx.lineWidth = Math.max(2, size / 300);
  ctx.strokeRect(0, 0, size, size);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0); ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2); ctx.lineTo(size, size / 2);
  ctx.stroke();
  const rc = createCanvas(size, size);
  fillPixels(rc.getContext('2d'), size, size, (x, y) => {
    const agg = n.noise(x / 1.8 + 3, y / 1.8 + 7);
    let v = clamp(0.8 + (agg - 0.5) * 0.25, 0.5, 1);
    const xi = Math.floor((x / size) * 2), yi = Math.floor((y / size) * 2);
    const fx = Math.abs((x / size) * 2 - xi - 0.5) * 2;
    const fy = Math.abs((y / size) * 2 - yi - 0.5) * 2;
    if (fx > 0.985 || fy > 0.985) v = 0.95;
    return [v * 255, v * 255, v * 255];
  });
  return { albedo: canvas, rough: rc, normalStrength: 1.4 };
}

function genGlass(size, seed) {
  const n = valueNoise(seed);
  const rc = createCanvas(size, size);
  // roughness: mostly very smooth with subtle streaks/smudges
  fillPixels(rc.getContext('2d'), size, size, (x, y) => {
    const streak = n.fbm(x / 40, y / 5, 3);
    const smudge = n.fbm(x / 26 + 11, y / 26 + 5, 4);
    let r = 0.045 + Math.max(0, streak - 0.62) * 0.5 + Math.max(0, smudge - 0.66) * 0.4;
    const v = clamp(r, 0.02, 0.85) * 255;
    return [v, v, v];
  });
  const albedo = createCanvas(size, size);
  fillPixels(albedo.getContext('2d'), size, size, (x, y) => {
    const dust = n.fbm(x / 30 + 20, y / 30, 4);
    const v = 236 - Math.max(0, dust - 0.55) * 60;
    return [v, v, v * 1.01];
  });
  return { albedo, rough: rc, normalStrength: 0.25 };
}

/** Alpha texture of a shattered pane: jagged shards clinging to the frame. */
function genBrokenGlass(size, seed) {
  const n = valueNoise(seed);
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  // ragged remaining shards around the border
  const shards = 26;
  for (let i = 0; i < shards; i++) {
    const side = i % 4;
    const t = (Math.floor(i / 4) + n.rnd.float()) / Math.ceil(shards / 4);
    const depth = size * (0.04 + n.rnd.float() * 0.3);
    const spread = size * (0.05 + n.rnd.float() * 0.16);
    ctx.save();
    ctx.translate(
      side === 0 ? t * size : side === 2 ? t * size : side === 1 ? size : 0,
      side === 1 ? t * size : side === 3 ? t * size : side === 0 ? 0 : size
    );
    const rot = [Math.PI / 2, Math.PI, -Math.PI / 2, 0][side];
    ctx.rotate(rot + (n.rnd.float() - 0.5) * 0.5);
    ctx.beginPath();
    ctx.moveTo(-spread, 0);
    ctx.lineTo(spread * (n.rnd.float() * 0.6 + 0.4), 0);
    ctx.lineTo(spread * (n.rnd.float() - 0.3), depth);
    ctx.lineTo(-spread * (n.rnd.float() * 0.7 + 0.3), depth * (0.4 + n.rnd.float() * 0.7));
    ctx.closePath();
    const a = 0.32 + n.rnd.float() * 0.4;
    ctx.fillStyle = `rgba(198, 224, 232, ${a})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255,255,255,${a * 0.8})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }
  // faint cracks radiating
  ctx.strokeStyle = 'rgba(235,248,252,0.5)';
  for (let i = 0; i < 14; i++) {
    ctx.lineWidth = 0.8 + n.rnd.float();
    ctx.beginPath();
    let x = n.rnd.float() * size, y = n.rnd.float() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (n.rnd.float() - 0.5) * size * 0.3;
      y += (n.rnd.float() - 0.5) * size * 0.3;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  return canvas;
}

function genRoof(size, seed) {
  const n = valueNoise(seed);
  const canvas = createCanvas(size, size);
  fillPixels(canvas.getContext('2d'), size, size, (x, y) => {
    const granule = n.noise(x / 1.5, y / 1.5);
    const patch = n.fbm(x / 48, y / 48, 4);
    let v = 62 + (granule - 0.5) * 34 + (patch - 0.5) * 20;
    return [clamp(v, 0, 255), clamp(v * 1.02, 0, 255), clamp(v * 1.02, 0, 255)];
  });
  return { albedo: canvas, rough: null, normalStrength: 2.0 };
}

function genEarth(size, seed, { base = [96, 78, 58], dark = false } = {}) {
  const n = valueNoise(seed);
  const canvas = createCanvas(size, size);
  fillPixels(canvas.getContext('2d'), size, size, (x, y) => {
    const f = n.fbm(x / 40, y / 40, 5);
    const g = n.fbm(x / 9 + 6, y / 9, 3);
    const pebble = n.noise(x / 1.7, y / 1.7);
    let v = (f - 0.5) * 44 + (g - 0.5) * 22 + (pebble - 0.5) * 18;
    const k = dark ? 0.45 : 1;
    return [
      clamp((base[0] + v) * k, 0, 255),
      clamp((base[1] + v * 0.95) * k, 0, 255),
      clamp((base[2] + v * 0.85) * k, 0, 255),
    ];
  });
  const rc = createCanvas(size, size);
  fillPixels(rc.getContext('2d'), size, size, (x, y) => {
    const f = n.fbm(x / 24 + 4, y / 24 + 8, 4);
    const v = clamp(0.9 + (f - 0.5) * 0.2, 0.55, 1) * 255;
    return [v, v, v];
  });
  return { albedo: canvas, rough: rc, normalStrength: 2.2 };
}

function genGrass(size, seed) {
  const n = valueNoise(seed);
  const canvas = createCanvas(size, size);
  fillPixels(canvas.getContext('2d'), size, size, (x, y) => {
    const blade = n.noise(x / 1.2, y / 2.6);
    const patch = n.fbm(x / 60, y / 60, 4);
    const dry = n.fbm(x / 24 + 30, y / 24, 3);
    let r = 62 + (blade - 0.5) * 40 + (patch - 0.5) * 26 + Math.max(0, dry - 0.6) * 60;
    let g = 96 + (blade - 0.5) * 50 + (patch - 0.5) * 30 + Math.max(0, dry - 0.6) * 30;
    let b = 44 + (blade - 0.5) * 26 + (patch - 0.5) * 16;
    return [clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255)];
  });
  const rc = createCanvas(size, size);
  fillPixels(rc.getContext('2d'), size, size, (x, y) => {
    const f = n.fbm(x / 20, y / 20, 3);
    const v = clamp(0.94 - (f - 0.5) * 0.2, 0.7, 1) * 255;
    return [v, v, v];
  });
  return { albedo: canvas, rough: rc, normalStrength: 1.0 };
}

function genMarble(size, seed) {
  const n = valueNoise(seed);
  const canvas = createCanvas(size, size);
  fillPixels(canvas.getContext('2d'), size, size, (x, y) => {
    const vein = n.ridged(x / 90 + y / 160, y / 46, 5);
    const fine = n.fbm(x / 30, y / 30, 4);
    let v = 34 + (fine - 0.5) * 14;
    if (vein > 0.72) v += (vein - 0.72) * 260;
    if (vein > 0.9) v += 40;
    return [clamp(v * 1.0, 0, 255), clamp(v * 1.02, 0, 255), clamp(v * 1.1, 0, 255)];
  });
  return { albedo: canvas, rough: null, normalStrength: 0.3 };
}

function genRubble(size, seed) {
  const n = valueNoise(seed);
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  fillPixels(ctx, size, size, (x, y) => {
    const f = n.fbm(x / 24, y / 24, 5);
    const chunk = n.fbm(x / 8 + 12, y / 8, 3);
    let v = 118 + (f - 0.5) * 70 + (chunk - 0.5) * 50;
    return [clamp(v, 0, 255), clamp(v * 0.99, 0, 255), clamp(v * 0.95, 0, 255)];
  });
  // dark crevices
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 60; i++) {
    const x = n.rnd.float() * size, y = n.rnd.float() * size;
    const r = size * (0.01 + n.rnd.float() * 0.05);
    ctx.fillStyle = `rgba(30,28,26,${0.2 + n.rnd.float() * 0.4})`;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.4 + n.rnd.float()), n.rnd.float() * 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  return { albedo: canvas, rough: null, normalStrength: 3.0 };
}

/** Excavation pit walls: layered soil with dig marks. */
function genPitWall(size, seed) {
  const n = valueNoise(seed);
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  fillPixels(ctx, size, size, (x, y) => {
    const strata = Math.floor(y / (size / 6));
    const f = n.fbm(x / 30, y / 30, 4);
    const base = [86, 66, 48];
    const tint = [10, -6, -14][strata % 3];
    let v = (f - 0.5) * 40 + tint;
    const depthShade = 1 - (y / size) * 0.45; // darker deeper
    return [
      clamp((base[0] + v) * depthShade, 0, 255),
      clamp((base[1] + v) * depthShade, 0, 255),
      clamp((base[2] + v) * depthShade, 0, 255),
    ];
  });
  // dig scratches
  ctx.strokeStyle = 'rgba(40,30,22,0.4)';
  for (let i = 0; i < 40; i++) {
    ctx.lineWidth = 1 + n.rnd.float() * 3;
    ctx.beginPath();
    const x = n.rnd.float() * size;
    ctx.moveTo(x, n.rnd.float() * size * 0.3);
    ctx.quadraticCurveTo(x + (n.rnd.float() - 0.5) * 40, size * 0.5, x + (n.rnd.float() - 0.5) * 60, size * (0.6 + n.rnd.float() * 0.4));
    ctx.stroke();
  }
  return { albedo: canvas, rough: null, normalStrength: 2.4 };
}

/** Big soft radial scorch / blast mark with alpha. */
function genScorch(size, seed) {
  const n = valueNoise(seed);
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const cx = size / 2, cy = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - cx) / cx, dy = (y - cy) / cy;
      const r = Math.sqrt(dx * dx + dy * dy);
      const turb = n.fbm(x / 46, y / 46, 5);
      const rr = r * (0.82 + turb * 0.42);
      let a = clamp(1 - rr, 0, 1);
      a = Math.pow(a, 0.62);
      // hot ring of heavier soot
      const ring = Math.max(0, 1 - Math.abs(rr - 0.55) * 4) * 0.4;
      a = clamp(a + ring * turb, 0, 1);
      const soot = 16 + n.fbm(x / 20, y / 20, 4) * 26;
      const i = (y * size + x) * 4;
      d[i] = soot; d[i + 1] = soot * 0.94; d[i + 2] = soot * 0.9;
      d[i + 3] = a * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Ash / dust particle sprite (soft blob). */
function genParticle(size) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

/** Billowing smoke plume sprite. */
function genSmoke(size, seed) {
  const n = valueNoise(seed);
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const cx = size / 2, cy = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - cx) / cx, dy = (y - cy) / cy;
      const r = Math.sqrt(dx * dx + dy * dy);
      const turb = n.fbm(x / 34, y / 34, 5);
      let a = clamp(1 - r * (1.1 - turb * 0.5), 0, 1);
      a = Math.pow(a, 1.5) * (0.55 + turb * 0.45);
      const v = 74 + turb * 60;
      const i = (y * size + x) * 4;
      d[i] = v; d[i + 1] = v * 0.97; d[i + 2] = v * 0.94;
      d[i + 3] = a * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Lumpy foliage alpha card. */
function genFoliage(size, seed) {
  const n = valueNoise(seed);
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const cx = size / 2, cy = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - cx) / cx, dy = (y - cy) / cy;
      const r = Math.sqrt(dx * dx + dy * dy);
      const turb = n.fbm(x / 18, y / 18, 4);
      const edge = 0.72 + (turb - 0.5) * 0.55;
      const a = r < edge ? 1 : 0;
      const leaf = n.noise(x / 2.2, y / 2.2);
      const shade = 0.62 + leaf * 0.5 + (1 - r) * 0.25;
      const i = (y * size + x) * 4;
      d[i] = clamp(58 * shade + 26, 0, 255);
      d[i + 1] = clamp(116 * shade + 30, 0, 255);
      d[i + 2] = clamp(44 * shade + 14, 0, 255);
      d[i + 3] = a * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Fine crack overlay for damaged concrete (alpha). */
function genCracks(size, seed) {
  const n = valueNoise(seed);
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(20,18,16,0.85)';
  for (let i = 0; i < 18; i++) {
    ctx.lineWidth = 0.6 + n.rnd.float() * 2.2;
    ctx.beginPath();
    let x = n.rnd.float() * size, y = n.rnd.float() * size;
    ctx.moveTo(x, y);
    const segs = 6 + Math.floor(n.rnd.float() * 8);
    for (let s = 0; s < segs; s++) {
      x += (n.rnd.float() - 0.5) * size * 0.22;
      y += (n.rnd.float() - 0.5) * size * 0.22;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  return canvas;
}

/** Lobby signage: building name plate with glowing text. */
export function genSignage(text, w = 512, h = 128, fg = '#ffd98a', bg = '#101418') {
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const grd = ctx.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, 'rgba(255,255,255,0.10)');
  grd.addColorStop(0.5, 'rgba(255,255,255,0.02)');
  grd.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, w, h);
  ctx.font = `600 ${Math.floor(h * 0.44)}px 'Segoe UI', Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fg;
  ctx.shadowColor = fg;
  ctx.shadowBlur = 18;
  ctx.letterSpacing = '10px';
  ctx.fillText(text, w / 2, h / 2 + 2);
  ctx.shadowBlur = 0;
  const t = toTex(canvas, { srgb: true, name: `sign:${text}` });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/* -------------------------------------------------- texture set singleton */

let _set = null;

export function buildTextureSet() {
  if (_set) return _set;
  const S = 512;

  const concrete = genConcrete(S, 101, { ties: true });
  const concreteFin = genConcrete(S, 202, { base: [176, 174, 168], stain: 0.22 });
  const stone = genStone(S, 303);
  const metal = genMetalPanel(S, 404);
  const asphalt = genAsphalt(S, 505);
  const sidewalk = genSidewalk(S, 606);
  const glass = genGlass(256, 707);
  const brokenGlass = genBrokenGlass(256, 717);
  const roof = genRoof(S, 808);
  const earth = genEarth(S, 909);
  const pitWall = genPitWall(S, 919);
  const grass = genGrass(S, 1010);
  const marble = genMarble(S, 1111);
  const rubble = genRubble(S, 1212);
  const scorch = genScorch(1024, 1313);
  const particle = genParticle(64);
  const smoke = genSmoke(256, 1414);
  const foliage = genFoliage(256, 1515);
  const cracks = genCracks(256, 1616);
  const scorchedEarth = genEarth(S, 1717, { base: [58, 50, 44], dark: true });

  const T = {
    concrete: { map: toTex(concrete.albedo, { srgb: true, name: 'concrete' }), roughnessMap: toTex(concrete.rough, { name: 'concreteR' }), normalMap: toTex(heightToNormal(concrete.albedo, concrete.normalStrength), { name: 'concreteN' }) },
    concreteFin: { map: toTex(concreteFin.albedo, { srgb: true, name: 'concFin' }), roughnessMap: toTex(concreteFin.rough, { name: 'concFinR' }), normalMap: toTex(heightToNormal(concreteFin.albedo, concreteFin.normalStrength), { name: 'concFinN' }) },
    stone: { map: toTex(stone.albedo, { srgb: true, name: 'stone' }), roughnessMap: toTex(stone.rough, { name: 'stoneR' }), normalMap: toTex(heightToNormal(stone.albedo, stone.normalStrength), { name: 'stoneN' }) },
    metal: { map: toTex(metal.albedo, { srgb: true, name: 'metal' }), roughnessMap: toTex(metal.rough, { name: 'metalR' }), normalMap: toTex(heightToNormal(metal.albedo, metal.normalStrength), { name: 'metalN' }) },
    asphalt: { map: toTex(asphalt.albedo, { srgb: true, repeat: 1, name: 'asphalt' }), roughnessMap: toTex(asphalt.rough, { name: 'asphaltR' }), normalMap: toTex(heightToNormal(asphalt.albedo, asphalt.normalStrength), { name: 'asphaltN' }) },
    sidewalk: { map: toTex(sidewalk.albedo, { srgb: true, name: 'sidewalk' }), roughnessMap: toTex(sidewalk.rough, { name: 'sidewalkR' }), normalMap: toTex(heightToNormal(sidewalk.albedo, sidewalk.normalStrength), { name: 'sidewalkN' }) },
    glass: { map: toTex(glass.albedo, { srgb: true, name: 'glass' }), roughnessMap: toTex(glass.rough, { name: 'glassR' }), normalMap: toTex(heightToNormal(glass.albedo, glass.normalStrength), { name: 'glassN' }) },
    brokenGlass: { map: toTex(brokenGlass, { srgb: true, name: 'brokenGlass' }) },
    roof: { map: toTex(roof.albedo, { srgb: true, name: 'roof' }), normalMap: toTex(heightToNormal(roof.albedo, roof.normalStrength), { name: 'roofN' }) },
    earth: { map: toTex(earth.albedo, { srgb: true, name: 'earth' }), roughnessMap: toTex(earth.rough, { name: 'earthR' }), normalMap: toTex(heightToNormal(earth.albedo, earth.normalStrength), { name: 'earthN' }) },
    pitWall: { map: toTex(pitWall.albedo, { srgb: true, name: 'pitWall' }), normalMap: toTex(heightToNormal(pitWall.albedo, pitWall.normalStrength), { name: 'pitWallN' }) },
    grass: { map: toTex(grass.albedo, { srgb: true, name: 'grass' }), roughnessMap: toTex(grass.rough, { name: 'grassR' }), normalMap: toTex(heightToNormal(grass.albedo, grass.normalStrength), { name: 'grassN' }) },
    marble: { map: toTex(marble.albedo, { srgb: true, name: 'marble' }), normalMap: toTex(heightToNormal(marble.albedo, marble.normalStrength), { name: 'marbleN' }) },
    rubble: { map: toTex(rubble.albedo, { srgb: true, name: 'rubble' }), normalMap: toTex(heightToNormal(rubble.albedo, rubble.normalStrength), { name: 'rubbleN' }) },
    scorch: { map: toTex(scorch, { srgb: true, name: 'scorch' }) },
    scorchedEarth: { map: toTex(scorchedEarth.albedo, { srgb: true, name: 'scorchEarth' }), normalMap: toTex(heightToNormal(scorchedEarth.albedo, scorchedEarth.normalStrength), { name: 'scorchEarthN' }) },
    particle: { map: toTex(particle, { name: 'particle' }) },
    smoke: { map: toTex(smoke, { srgb: true, name: 'smoke' }) },
    foliage: { map: toTex(foliage, { srgb: true, name: 'foliage' }) },
    cracks: { map: toTex(cracks, { srgb: true, name: 'cracks' }) },
  };
  for (const k in T) for (const t of Object.values(T[k])) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  // broken glass + scorch keep alpha, clamp edges
  T.brokenGlass.map.wrapS = T.brokenGlass.map.wrapT = THREE.ClampToEdgeWrapping;
  T.scorch.map.wrapS = T.scorch.map.wrapT = THREE.ClampToEdgeWrapping;
  T.particle.map.wrapS = T.particle.map.wrapT = THREE.ClampToEdgeWrapping;
  T.smoke.map.wrapS = T.smoke.map.wrapT = THREE.ClampToEdgeWrapping;
  T.foliage.map.wrapS = T.foliage.map.wrapT = THREE.ClampToEdgeWrapping;

  _set = T;
  return T;
}
