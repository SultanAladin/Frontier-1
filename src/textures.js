// All textures are generated procedurally at boot on canvases, so the level has
// no external asset dependencies. They are tileable and shared by every chunk.

import * as THREE from 'three';
import { RNG, clamp, lerp, tileFbm2 } from './util.js';

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function tex(c, { srgb = false, wrap = THREE.RepeatWrapping } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = wrap;
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

function normalFromHeight(heights, size, strength) {
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const at = (x, y) => heights[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      // normal = normalize(-dx, -dy, 1)
      const nx = -dx;
      const ny = -dy;
      const nz = 1;
      const inv = 1 / Math.hypot(nx, ny, nz);
      const i = (y * size + x) * 4;
      d[i] = (nx * inv * 0.5 + 0.5) * 255;
      d[i + 1] = (ny * inv * 0.5 + 0.5) * 255;
      d[i + 2] = (nz * inv * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// --- forest floor / dirt ---------------------------------------------------

export function makeGroundTextures() {
  const S = 512;
  const heights = new Float32Array(S * S);
  const albedo = canvas(S);
  const rough = canvas(S);
  const actx = albedo.getContext('2d');
  const rctx = rough.getContext('2d');
  const aimg = actx.createImageData(S, S);
  const rimg = rctx.createImageData(S, S);
  const da = aimg.data;
  const dr = rimg.data;

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = (x / S) * 16;
      const v = (y / S) * 16;
      const fine = tileFbm2(u * 3, v * 3, 48, 4, 11);
      const mid = tileFbm2(u, v, 16, 4, 3);
      const coarse = tileFbm2(u * 0.35, v * 0.35, 5.6, 3, 9);
      // pebbles
      const peb = tileFbm2(u * 9, v * 9, 144, 2, 21);
      const grain = (peb - 0.5) * 0.5 + (fine - 0.5) * 0.35;
      const h = mid * 0.55 + fine * 0.2 + coarse * 0.25 + (peb > 0.68 ? 0.22 : 0);
      heights[y * S + x] = h;
      const shade = 0.93 + (mid - 0.5) * 0.3 + grain * 0.2 + (peb > 0.7 ? 0.1 : 0);
      const i = (y * S + x) * 4;
      const c = clamp(shade, 0.6, 1.25) * 255;
      da[i] = c * 1.02;
      da[i + 1] = c * 0.99;
      da[i + 2] = c * 0.95;
      da[i + 3] = 255;
      const rr = clamp(0.72 + (1 - mid) * 0.2 + (peb - 0.5) * 0.2, 0.55, 1) * 255;
      dr[i] = rr;
      dr[i + 1] = rr;
      dr[i + 2] = rr;
      dr[i + 3] = 255;
    }
  }
  actx.putImageData(aimg, 0, 0);
  rctx.putImageData(rimg, 0, 0);

  // a few twigs / leaf scraps baked into the detail map
  const r = new RNG(90210);
  actx.globalAlpha = 0.5;
  for (let i = 0; i < 70; i++) {
    const x = r.range(0, S);
    const y = r.range(0, S);
    const a = r.range(0, Math.PI * 2);
    const l = r.range(5, 26);
    actx.strokeStyle = `rgba(${60 + r.range(0, 30) | 0},${45 + r.range(0, 25) | 0},${30 + r.range(0, 18) | 0},0.65)`;
    actx.lineWidth = r.range(0.6, 1.8);
    actx.beginPath();
    actx.moveTo(x, y);
    actx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    actx.stroke();
  }
  actx.globalAlpha = 1;

  return {
    map: tex(albedo, { srgb: true }),
    normalMap: tex(normalFromHeight(heights, S, 2.2)),
    roughnessMap: tex(rough),
  };
}

// --- bark ------------------------------------------------------------------

export function makeBarkTextures() {
  const S = 512;
  const heights = new Float32Array(S * S);
  const c = canvas(S);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  const d = img.data;

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = (x / S) * 8;
      const v = (y / S) * 24;
      const ridges = tileFbm2(u * 2.0, v * 0.35, 16, 4, 7);
      const crack = tileFbm2(u * 6.0, v * 1.2, 48, 3, 17);
      const h = ridges * 0.75 + crack * 0.25;
      heights[y * S + x] = h;
      const i = (y * S + x) * 4;
      const dark = crack < 0.3 ? 0.45 : 1;
      const tone = (0.5 + ridges * 0.65) * dark;
      d[i] = clamp(tone * 72, 14, 98);
      d[i + 1] = clamp(tone * 62, 11, 86);
      d[i + 2] = clamp(tone * 48, 8, 74);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // mossy patches
  const r = new RNG(4242);
  for (let i = 0; i < 130; i++) {
    const x = r.range(0, S);
    const y = r.range(0, S);
    const rad = r.range(2, 12);
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(${50 + r.range(0, 30) | 0},${62 + r.range(0, 26) | 0},${34 + r.range(0, 16) | 0},0.4)`);
    g.addColorStop(1, 'rgba(60,70,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  return {
    map: tex(c, { srgb: true }),
    normalMap: tex(normalFromHeight(heights, S, 3.4)),
  };
}

// --- leaves ----------------------------------------------------------------

export function makeLeafAtlas() {
  const S = 512;
  const c = canvas(S);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  const r = new RNG(777);
  // draw a dense spray of leaves
  const drawLeaf = (x, y, len, wid, ang, hue, sat, lig, alpha = 1) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.globalAlpha = alpha;
    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, `hsl(${hue},${sat}%,${lig * 0.62}%)`);
    g.addColorStop(0.6, `hsl(${hue},${sat}%,${lig}%)`);
    g.addColorStop(1, `hsl(${hue + 8},${sat}%,${lig * 0.86}%)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.36, -wid, len, 0);
    ctx.quadraticCurveTo(len * 0.36, wid, 0, 0);
    ctx.fill();
    // midrib
    ctx.strokeStyle = `hsla(${hue - 8},${sat * 0.8}%,${lig * 0.55}%,0.55)`;
    ctx.lineWidth = Math.max(0.6, wid * 0.12);
    ctx.beginPath();
    ctx.moveTo(1, 0);
    ctx.lineTo(len * 0.92, 0);
    ctx.stroke();
    ctx.restore();
  };

  for (let i = 0; i < 330; i++) {
    const x = r.range(20, S - 20);
    const y = r.range(20, S - 20);
    const len = r.range(26, 76);
    drawLeaf(
      x,
      y,
      len,
      len * r.range(0.16, 0.3),
      r.range(0, Math.PI * 2),
      r.range(72, 112),
      r.range(28, 52),
      r.range(22, 42),
      r.range(0.82, 1),
    );
  }
  // a few golden/dry leaves for variation
  for (let i = 0; i < 18; i++) {
    const x = r.range(20, S - 20);
    const y = r.range(20, S - 20);
    const len = r.range(24, 52);
    drawLeaf(x, y, len, len * 0.24, r.range(0, Math.PI * 2), r.range(36, 52), r.range(40, 62), r.range(34, 48), 0.95);
  }
  // soften the border so the crossed cards do not show hard edges
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(S / 2, S / 2, S * 0.38, S / 2, S / 2, S * 0.52);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mask;
  ctx.globalAlpha = 1;
  ctx.fillRect(0, 0, S, S);
  ctx.globalCompositeOperation = 'source-over';
  return tex(c, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

export function makeFernTexture() {
  const S = 256;
  const c = canvas(S);
  const ctx = c.getContext('2d');
  const r = new RNG(31415);
  ctx.clearRect(0, 0, S, S);
  const stem = (x0, y0, ang, len, hue, lig) => {
    ctx.save();
    ctx.translate(x0, y0);
    ctx.rotate(ang);
    ctx.strokeStyle = `hsl(${hue},32%,${lig * 0.6}%)`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -len * 0.1, len, -len * 0.24);
    ctx.stroke();
    const n = 12;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const px = len * t;
      const py = -len * 0.24 * t * t - len * 0.05 * t;
      const ll = len * 0.28 * (1 - t * 0.7);
      for (const s of [-1, 1]) {
        ctx.fillStyle = `hsl(${hue + r.range(-6, 6)},${34 + r.range(0, 14)}%,${lig + r.range(-6, 6)}%)`;
        ctx.beginPath();
        ctx.ellipse(px, py, ll * 0.55, ll * 0.16, 0.5 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  };
  for (let i = 0; i < 11; i++) {
    stem(S * 0.5, S * 0.86, -Math.PI * 0.5 + r.range(-1.0, 1.0), r.range(70, 120), r.range(70, 100), r.range(26, 38));
  }
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(S / 2, S * 0.7, S * 0.2, S / 2, S * 0.7, S * 0.5);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, S, S);
  return tex(c, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

// --- particles -------------------------------------------------------------

export function makeSoftSprite(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const S = 64;
  const c = canvas(S);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, inner.replace(/[\d.]+\)$/, '0.55)'));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return tex(c, { wrap: THREE.ClampToEdgeWrapping });
}

export function makeFissureTexture() {
  const S = 256;
  const c = canvas(S);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  const r = new RNG(60606);
  ctx.strokeStyle = 'rgba(24,18,12,0.9)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    let x = S / 2;
    let y = S / 2;
    let a = (i / 5) * Math.PI * 2 + r.range(-0.3, 0.3);
    for (let s = 0; s < 22; s++) {
      a += r.range(-0.35, 0.35);
      const len = r.range(6, 14);
      const nx = x + Math.cos(a) * len;
      const ny = y + Math.sin(a) * len;
      ctx.lineWidth = r.range(1, 3.4) * (1 - s / 26);
      ctx.globalAlpha = 0.85 * (1 - s / 24);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      if (r.chance(0.22)) {
        ctx.save();
        ctx.translate(nx, ny);
        ctx.rotate(r.range(-1, 1));
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(r.range(8, 20), r.range(-8, 8));
        ctx.stroke();
        ctx.restore();
      }
      x = nx;
      y = ny;
    }
  }
  ctx.globalAlpha = 1;
  return tex(c, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

// --- tyre tread ------------------------------------------------------------

export function makeTyreTextures() {
  const S = 512;
  const heights = new Float32Array(S * S);
  const albedo = canvas(S);
  const ctx = albedo.getContext('2d');
  const img = ctx.createImageData(S, S);
  const d = img.data;
  const r = new RNG(88);
  const blocks = 26;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      // staggered tread blocks (u = around circumference)
      const bi = Math.floor(u * blocks);
      const off = (bi % 2) * 0.5;
      const bv = (v * 6 + off) % 1;
      const bu = (u * blocks) % 1;
      const groove = bu < 0.14 || bv < 0.12 ? 0 : 1;
      const sipes = Math.sin((u * blocks * 6 + v * 12) * Math.PI) * 0.5 + 0.5;
      const h = groove * (0.6 + sipes * 0.4);
      heights[y * S + x] = h;
      const tone = 26 + h * 32 + r.range(-4, 4);
      const i = (y * S + x) * 4;
      d[i] = tone;
      d[i + 1] = tone;
      d[i + 2] = tone * 1.04;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return {
    map: tex(albedo, { srgb: true }),
    normalMap: tex(normalFromHeight(heights, S, 5.5)),
  };
}
