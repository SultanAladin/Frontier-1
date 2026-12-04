// Procedural texture factory: everything is generated at load time on 2D canvases
// so the level ships with zero bitmap assets (except the vehicles).
import * as THREE from 'three/webgpu';

// ---------------------------------------------------------------- helpers
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// periodic value noise (tileable over `period` lattice cells)
function makeNoise(seed, period) {
  const r = rng(seed);
  const P = period;
  const lat = new Float32Array(P * P);
  for (let i = 0; i < lat.length; i++) lat[i] = r();
  const sm = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const x0 = ((xi % P) + P) % P, y0 = ((yi % P) + P) % P;
    const x1 = (x0 + 1) % P, y1 = (y0 + 1) % P;
    const a = lat[y0 * P + x0], b = lat[y0 * P + x1], c = lat[y1 * P + x0], d = lat[y1 * P + x1];
    const u = sm(xf), v = sm(yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

function fbmFactory(seed, basePeriod, octaves = 5) {
  const ns = [];
  for (let o = 0; o < octaves; o++) ns.push(makeNoise(seed + o * 101, basePeriod << o));
  return (u, v) => { // u,v in [0,1)
    let a = 0.5, f = basePeriod, sum = 0, norm = 0;
    for (let o = 0; o < octaves; o++) {
      sum += a * ns[o](u * f, v * f);
      norm += a; a *= 0.5; f *= 2;
    }
    return sum / norm;
  };
}

function toTexture(c, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

// height (Float32Array, w*h, 0..1) -> tangent space normal map canvas
function heightToNormal(height, w, h, strength = 4) {
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const H = (x, y) => height[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      let nx = -dx, ny = dy, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const i = (y * w + x) * 4;
      img.data[i] = (nx * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// ---------------------------------------------------------------- sci-fi panel sets
// Generates color + normal + roughness for a modular panel surface.
export function panelSet({
  seed = 1, size = 512, base = [150, 156, 164], variance = 18, grid = 4,
  seam = 0.55, grime = 0.35, decals = true, hazard = false, accent = null, vents = true,
} = {}) {
  const r = rng(seed);
  const w = size, h = size;
  const height = new Float32Array(w * h).fill(0.5);
  const col = canvas(w, h);
  const ctx = col.getContext('2d');
  const rough = canvas(w, h);
  const rctx = rough.getContext('2d');
  const fbm = fbmFactory(seed * 7 + 3, 4, 5);

  // base fill
  ctx.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
  ctx.fillRect(0, 0, w, h);
  rctx.fillStyle = 'rgb(120,120,120)';
  rctx.fillRect(0, 0, w, h);

  const cell = w / grid;
  const panels = [];
  // subdivide grid cells into random panels (tileable since grid divides size)
  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      const x0 = gx * cell, y0 = gy * cell;
      const split = r();
      if (split < 0.35) panels.push([x0, y0, cell, cell]);
      else if (split < 0.65) { panels.push([x0, y0, cell, cell / 2]); panels.push([x0, y0 + cell / 2, cell, cell / 2]); }
      else if (split < 0.85) { panels.push([x0, y0, cell / 2, cell]); panels.push([x0 + cell / 2, y0, cell / 2, cell]); }
      else { for (let k = 0; k < 4; k++) panels.push([x0 + (k % 2) * cell / 2, y0 + (k >> 1) * cell / 2, cell / 2, cell / 2]); }
    }
  }
  const setH = (x, y, v) => { if (x >= 0 && y >= 0 && x < w && y < h) height[y * w + x] = v; };
  for (const [px, py, pw, ph] of panels) {
    const v = (r() - 0.5) * variance;
    const c = base.map((b) => Math.max(0, Math.min(255, b + v)));
    ctx.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
    ctx.fillRect(px + 2, py + 2, pw - 4, ph - 4);
    const rv = 90 + r() * 90;
    rctx.fillStyle = `rgb(${rv | 0},${rv | 0},${rv | 0})`;
    rctx.fillRect(px + 2, py + 2, pw - 4, ph - 4);
    // raised / recessed panel height with bevel
    const lift = r() < 0.5 ? 0.62 : 0.42;
    for (let y = py + 2; y < py + ph - 2; y++) {
      for (let x = px + 2; x < px + pw - 2; x++) {
        const e = Math.min(x - px - 2, px + pw - 3 - x, y - py - 2, py + ph - 3 - y);
        const bev = Math.min(1, e / 4);
        setH(x, y, 0.5 + (lift - 0.5) * bev);
      }
    }
    // seam lines (dark)
    ctx.strokeStyle = `rgba(10,12,16,${seam})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);
    for (let x = px; x < px + pw; x++) { setH(x, py, 0.2); setH(x, py + ph - 1, 0.2); }
    for (let y = py; y < py + ph; y++) { setH(px, y, 0.2); setH(px + pw - 1, y, 0.2); }
    // rivets
    if (pw >= cell / 2 && r() < 0.7) {
      ctx.fillStyle = 'rgba(40,44,50,0.8)';
      for (const [rx, ry] of [[px + 7, py + 7], [px + pw - 8, py + 7], [px + 7, py + ph - 8], [px + pw - 8, py + ph - 8]]) {
        ctx.beginPath(); ctx.arc(rx, ry, 2.2, 0, Math.PI * 2); ctx.fill();
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 4) setH((rx + dx) | 0, (ry + dy) | 0, 0.75);
      }
    }
    // vents / grilles
    if (vents && r() < 0.18 && pw > 40 && ph > 40) {
      const vx = px + pw * 0.2, vy = py + ph * 0.25, vw = pw * 0.6, vh = ph * 0.5;
      ctx.fillStyle = 'rgba(20,22,26,0.9)';
      ctx.fillRect(vx, vy, vw, vh);
      for (let y = vy; y < vy + vh; y += 6) {
        ctx.fillStyle = 'rgba(110,115,122,0.9)';
        ctx.fillRect(vx + 2, y, vw - 4, 2);
        for (let x = vx | 0; x < vx + vw; x++) { setH(x, y | 0, 0.7); setH(x, (y | 0) + 1, 0.7); setH(x, (y | 0) + 3, 0.3); }
      }
    }
    // decals
    if (decals && r() < 0.16 && pw > 60) {
      ctx.fillStyle = accent || (r() < 0.5 ? 'rgba(230,180,40,0.85)' : 'rgba(240,240,240,0.8)');
      ctx.font = `bold ${Math.max(10, (ph * 0.14) | 0)}px monospace`;
      const labels = ['A-07', 'MK-IV', 'P/04', 'HV 4.8kV', 'SEC-3', 'NO STEP', 'O2', 'LV-2', '7G', 'ULF-9'];
      ctx.fillText(labels[(r() * labels.length) | 0], px + 10, py + ph * 0.3);
    }
    if (accent && r() < 0.12) {
      ctx.fillStyle = accent;
      ctx.fillRect(px + 4, py + ph - 12, pw - 8, 5);
    }
  }
  if (hazard) {
    const hh = h * 0.08;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, h - hh, w, hh); ctx.clip();
    ctx.fillStyle = '#e8b21a'; ctx.fillRect(0, h - hh, w, hh);
    ctx.fillStyle = '#16161a';
    for (let x = -hh; x < w + hh; x += hh) {
      ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + hh * 0.5, h); ctx.lineTo(x + hh * 1.5, h - hh); ctx.lineTo(x + hh, h - hh); ctx.fill();
    }
    ctx.restore();
  }
  // grime overlay
  const img = ctx.getImageData(0, 0, w, h);
  const rimg = rctx.getImageData(0, 0, w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x / w, y / h);
      const g = 1 - grime * Math.max(0, n - 0.35) * 1.6;
      const i = (y * w + x) * 4;
      img.data[i] *= g; img.data[i + 1] *= g; img.data[i + 2] *= g;
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = Math.min(255, rimg.data[i] + n * 70);
      height[y * w + x] += (n - 0.5) * 0.04;
    }
  }
  ctx.putImageData(img, 0, 0);
  rctx.putImageData(rimg, 0, 0);
  return {
    map: toTexture(col),
    normalMap: toTexture(heightToNormal(height, w, h, 6), { srgb: false }),
    roughnessMap: toTexture(rough, { srgb: false }),
  };
}

// dark grippy floor plates
export function floorSet(seed = 11) {
  const s = panelSet({ seed, size: 512, base: [52, 56, 62], variance: 10, grid: 2, seam: 0.9, grime: 0.5, decals: false, vents: false });
  // overlay diamond tread on the color canvas
  const c = s.map.image;
  const ctx = c.getContext('2d');
  ctx.globalAlpha = 0.25;
  ctx.strokeStyle = '#9aa3ad';
  ctx.lineWidth = 1;
  for (let y = 0; y < c.height; y += 12) {
    for (let x = (y / 12) % 2 ? 6 : 0; x < c.width; x += 12) {
      ctx.beginPath(); ctx.moveTo(x, y + 3); ctx.lineTo(x + 5, y); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  s.map.needsUpdate = true;
  return s;
}

// emissive chevrons (scrolled in the shader for a "flow" effect)
export function chevronTexture(color = '#25e6ff') {
  const c = canvas(64, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 64, 256);
  ctx.strokeStyle = color; ctx.lineWidth = 9; ctx.lineCap = 'square';
  for (let i = 0; i < 4; i++) {
    const y = i * 64 + 44;
    ctx.beginPath(); ctx.moveTo(6, y); ctx.lineTo(32, y - 26); ctx.lineTo(58, y); ctx.stroke();
  }
  return toTexture(c);
}

// segmented light strip
export function stripTexture(color = '#bfefff', gaps = 8) {
  const c = canvas(32, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, 32, 256);
  const seg = 256 / gaps;
  for (let i = 0; i < gaps; i++) {
    const g = ctx.createLinearGradient(0, 0, 32, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.2, color); g.addColorStop(0.8, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(2, i * seg + 3, 28, seg - 6);
  }
  return toTexture(c);
}

export function hazardTexture() {
  const c = canvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e9b313'; ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#141418';
  for (let i = -2; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 64, 128); ctx.lineTo(i * 64 + 32, 128); ctx.lineTo(i * 64 + 160, 0); ctx.lineTo(i * 64 + 128, 0); ctx.fill();
  }
  return toTexture(c);
}

export function containerSet(hex, seed = 5, label = 'NOVA-LOG') {
  const w = 256, h = 128;
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  const height = new Float32Array(w * h);
  ctx.fillStyle = hex; ctx.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x++) {
    const v = 0.5 + 0.5 * Math.sin((x / w) * Math.PI * 2 * 24);
    ctx.fillStyle = `rgba(0,0,0,${0.18 * (1 - v)})`;
    ctx.fillRect(x, 0, 1, h);
    for (let y = 0; y < h; y++) height[y * w + x] = v * 0.6;
  }
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(label, 14, 34);
  ctx.font = '11px monospace';
  ctx.fillText('MAX GROSS 32,500KG  TARE 3,900KG', 14, 54);
  ctx.fillStyle = 'rgba(20,20,20,0.6)';
  ctx.fillRect(0, 0, w, 6); ctx.fillRect(0, h - 6, w, 6);
  const fbm = fbmFactory(seed, 4, 4);
  const img = ctx.getImageData(0, 0, w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = fbm(x / w, y / h);
    const g = 1 - 0.45 * Math.max(0, n - 0.45) * 2;
    const i = (y * w + x) * 4;
    img.data[i] *= g; img.data[i + 1] *= g * 0.97; img.data[i + 2] *= g * 0.92;
  }
  ctx.putImageData(img, 0, 0);
  return { map: toTexture(c), normalMap: toTexture(heightToNormal(height, w, h, 3), { srgb: false }) };
}

// faint smudges for glass (used as alpha/roughness)
export function glassTexture(seed = 3) {
  const w = 256;
  const c = canvas(w, w);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, w);
  const fbm = fbmFactory(seed, 3, 5);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const n = fbm(x / w, y / w);
    const v = 40 + Math.max(0, n - 0.4) * 300;
    const i = (y * w + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.min(255, v);
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // scratches
  const r = rng(seed);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 40; i++) {
    ctx.lineWidth = r() * 1.2;
    ctx.beginPath(); const x = r() * w, y = r() * w; ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 60, y + (r() - 0.5) * 20); ctx.stroke();
  }
  return toTexture(c, { srgb: false });
}

export function softSprite(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 128) {
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner); g.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.55)')); g.addColorStop(1, outer);
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  return toTexture(c, { repeat: false });
}

export function fireSprite(seed = 9) {
  const s = 128;
  const c = canvas(s, s);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(s, s);
  const fbm = fbmFactory(seed, 4, 5);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = x / s - 0.5, dy = y / s - 0.5;
    const d = Math.hypot(dx, dy) * 2;
    const n = fbm(x / s, y / s);
    const a = Math.max(0, 1 - d * (0.8 + n * 0.6));
    const i = (y * s + x) * 4;
    const heat = Math.pow(a, 0.7);
    img.data[i] = 255 * Math.min(1, heat * 1.6);
    img.data[i + 1] = 255 * Math.min(1, heat * heat * 1.2);
    img.data[i + 2] = 255 * Math.pow(heat, 4) * 0.9;
    img.data[i + 3] = 255 * Math.min(1, a * 1.8);
  }
  ctx.putImageData(img, 0, 0);
  return toTexture(c, { repeat: false });
}

export function smokeSprite(seed = 21) {
  const s = 128;
  const c = canvas(s, s);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(s, s);
  const fbm = fbmFactory(seed, 4, 5);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const d = Math.hypot(x / s - 0.5, y / s - 0.5) * 2;
    const n = fbm(x / s, y / s);
    const a = Math.max(0, 1 - d) * (0.4 + n * 0.8);
    const i = (y * s + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = 255 * Math.min(1, a);
  }
  ctx.putImageData(img, 0, 0);
  return toTexture(c, { repeat: false });
}

// streaky tileable noise used for re-entry plasma and force fields
export function plasmaTexture(seed = 33) {
  const w = 256, h = 256;
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const fa = fbmFactory(seed, 2, 5);
  const fb = fbmFactory(seed + 9, 8, 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = fa(x / w, (y / h) * 0.25 + fb(x / w, y / h) * 0.15);
    const streak = fb(x / w, y / h * 0.125);
    const v = Math.pow(Math.max(0, n * 0.7 + streak * 0.5 - 0.25), 1.6) * 2.2;
    const i = (y * w + x) * 4;
    img.data[i] = 255 * Math.min(1, v * 1.2);
    img.data[i + 1] = 255 * Math.min(1, v * 0.55);
    img.data[i + 2] = 255 * Math.min(1, v * 0.22);
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return toTexture(c);
}

export function signTexture(lines, { fg = '#3ff0ff', bg = '#03080c', w = 1024, h = 256, border = true } = {}) {
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  if (border) { ctx.strokeStyle = fg; ctx.lineWidth = 8; ctx.strokeRect(10, 10, w - 20, h - 20); }
  ctx.fillStyle = fg;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const n = lines.length;
  lines.forEach((t, i) => {
    const size = i === 0 ? h * (n > 1 ? 0.34 : 0.5) : h * 0.18;
    ctx.font = `bold ${size | 0}px "Segoe UI", Arial, sans-serif`;
    ctx.fillText(t, w / 2, (h / (n + 0.4)) * (i + 0.7));
  });
  return toTexture(c, { repeat: false });
}

export function checkerTexture() {
  const c = canvas(256, 64);
  const ctx = c.getContext('2d');
  for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) {
    ctx.fillStyle = (x + y) % 2 ? '#ffffff' : '#101010';
    ctx.fillRect(x * 32, y * 32, 32, 32);
  }
  return toTexture(c);
}

// ---------------------------------------------------------------- Earth
export function earthTextures() {
  const w = 2048, h = 1024;
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const land = fbmFactory(4242, 4, 7);
  const detail = fbmFactory(99, 16, 4);
  const cw = 1024, ch = 512;
  const cc = canvas(cw, ch);
  const cctx = cc.getContext('2d');
  const cimg = cctx.createImageData(cw, ch);
  const cloud = fbmFactory(777, 6, 6);
  const swirl = fbmFactory(31, 3, 3);
  for (let y = 0; y < h; y++) {
    const lat = (y / h - 0.5) * Math.PI;
    const polar = Math.abs(lat) / (Math.PI / 2);
    for (let x = 0; x < w; x++) {
      const u = x / w, v = y / h;
      const e = land(u, v * 0.5 + 0.25) + (detail(u, v) - 0.5) * 0.08;
      const i = (y * w + x) * 4;
      let r, g, b;
      if (e < 0.52) { // ocean
        const d = Math.max(0, Math.min(1, (0.52 - e) * 6));
        r = 8 + 20 * (1 - d); g = 40 + 50 * (1 - d); b = 90 + 60 * (1 - d);
      } else {
        const m = detail(u * 0.5, v * 0.5);
        const hgt = (e - 0.52) * 5;
        const dry = Math.max(0, Math.min(1, (1 - Math.abs(lat) * 2.2) * 0.9 + (m - 0.5)));
        r = 40 + 120 * dry + hgt * 60; g = 70 + 60 * dry - hgt * 10 + 20; b = 30 + 40 * dry;
        if (e < 0.535) { r += 40; g += 30; b += 20; } // beaches/shallows
      }
      if (polar > 0.82 + (detail(u, v) - 0.5) * 0.1) { r = g = b = 235; }
      img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const u = x / cw, v = y / ch;
    const sw = swirl(u, v) * 0.3;
    const n = cloud(u + sw, v * 0.5 + 0.25 + sw * 0.5);
    const a = Math.max(0, Math.min(1, (n - 0.5) * 3.2));
    const i = (y * cw + x) * 4;
    cimg.data[i] = cimg.data[i + 1] = cimg.data[i + 2] = 255;
    cimg.data[i + 3] = a * 255;
  }
  cctx.putImageData(cimg, 0, 0);
  const map = toTexture(c);
  map.wrapT = THREE.ClampToEdgeWrapping;
  const clouds = toTexture(cc);
  clouds.wrapT = THREE.ClampToEdgeWrapping;
  return { map, clouds };
}
