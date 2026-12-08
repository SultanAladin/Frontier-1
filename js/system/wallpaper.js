// Wallpapers. Four types (Settings › Display › Wallpaper type):
//   static   — procedural images generated once per selection and cached (topo, rain, wire…)
//   live     — GPU particle simulations (koi ribbon, silk strands, abyss burst, neon bloom, nebula, galaxy, vortex, shoal —
//              js/gfx/particles.js) + animated canvas wallpapers (aurora flow, warp, rain on glass, horizon, embers, plexus)
//   gradient — two user colours + angle
//   solid    — one flat colour
// C++ port: static = baked texture, live = small fragment-shader/particle pass rendered at half res
// only while the launcher is visible.
import { seeded, Loop, hexToRgb } from '../core/util.js';
import { ParticleField, PARTICLE_PRESETS, PARTICLE_IDS, particleThumb } from '../gfx/particles.js';

const cache = {};
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function topo(accent) {
  const c = canvas(1920, 1080), g = c.getContext('2d'), r = seeded(7);
  g.fillStyle = '#07080a'; g.fillRect(0, 0, 1920, 1080);
  // value-noise height field, then marching-squares-ish contour by thresholding
  const W = 192, H = 108, f = new Float32Array(W * H);
  const blobs = Array.from({ length: 14 }, () => [r() * W, r() * H, 10 + r() * 40, r() * 1.2 + 0.3]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (const [bx, by, br, bh] of blobs) v += bh * Math.exp(-((x - bx) ** 2 + (y - by) ** 2) / (br * br)); f[y * W + x] = v; }
  g.lineWidth = 1.2;
  for (let lv = 0.1; lv < 2.2; lv += 0.09) {
    g.strokeStyle = `rgba(255,255,255,${0.035 + lv * 0.02})`;
    g.beginPath();
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
      const a = f[y * W + x] > lv, b = f[y * W + x + 1] > lv, cc = f[(y + 1) * W + x] > lv, d = f[(y + 1) * W + x + 1] > lv;
      const s = 10; const X = x * s, Y = y * s;
      if (a !== b && a !== cc) { g.moveTo(X + s / 2, Y); g.lineTo(X, Y + s / 2); }
      else if (a !== b && b !== d) { g.moveTo(X + s / 2, Y); g.lineTo(X + s, Y + s / 2); }
      else if (a !== b) { g.moveTo(X + s / 2, Y); g.lineTo(X + s / 2, Y + s); }
      else if (a !== cc && cc !== d) { g.moveTo(X, Y + s / 2); g.lineTo(X + s / 2, Y + s); }
      else if (a !== cc) { g.moveTo(X, Y + s / 2); g.lineTo(X + s, Y + s / 2); }
      else if (b !== d && cc !== d) { g.moveTo(X + s, Y + s / 2); g.lineTo(X + s / 2, Y + s); }
    }
    g.stroke();
  }
  const rg = g.createRadialGradient(1500, 300, 0, 1500, 300, 900); rg.addColorStop(0, accent + '22'); rg.addColorStop(1, 'transparent');
  g.fillStyle = rg; g.fillRect(0, 0, 1920, 1080);
  return c.toDataURL('image/jpeg', 0.9);
}
function rain() {
  const c = canvas(1920, 1080), g = c.getContext('2d'), r = seeded(3);
  const lg = g.createLinearGradient(0, 0, 0, 1080); lg.addColorStop(0, '#0c1a3c'); lg.addColorStop(0.55, '#1f2a5c'); lg.addColorStop(1, '#5a3d6a');
  g.fillStyle = lg; g.fillRect(0, 0, 1920, 1080);
  g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1.2;
  for (let i = 0; i < 700; i++) { const x = r() * 2100, y = r() * 1080, l = 10 + r() * 40; g.globalAlpha = 0.2 + r() * 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x - l * 0.35, y + l); g.stroke(); }
  g.globalAlpha = 1;
  return c.toDataURL('image/jpeg', 0.9);
}
function wire(accent) {
  const c = canvas(1920, 1080), g = c.getContext('2d');
  g.fillStyle = '#040506'; g.fillRect(0, 0, 1920, 1080);
  // perspective grid floor
  g.strokeStyle = 'rgba(46,230,214,.12)'; g.lineWidth = 1;
  const hy = 520;
  for (let i = -40; i <= 40; i++) { g.beginPath(); g.moveTo(960 + i * 12, hy); g.lineTo(960 + i * 160, 1080); g.stroke(); }
  for (let k = 0; k < 24; k++) { const y = hy + Math.pow(k / 24, 2.2) * 560; g.globalAlpha = 0.3 + k / 30; g.beginPath(); g.moveTo(0, y); g.lineTo(1920, y); g.stroke(); }
  g.globalAlpha = 1;
  const rg = g.createRadialGradient(960, hy, 0, 960, hy, 900); rg.addColorStop(0, accent + '30'); rg.addColorStop(1, 'transparent');
  g.fillStyle = rg; g.fillRect(0, 0, 1920, 1080);
  return c.toDataURL('image/jpeg', 0.9);
}

export function wallpaperCSS(id, accent = '#ff6a1a') {
  switch (id) {
    case 'topo': return `url(${cache['topo' + accent] ||= topo(accent)})`;
    case 'rain': return `url(${cache.rain ||= rain()})`;
    case 'wire': return `url(${cache['wire' + accent] ||= wire(accent)})`;
    case 'carbon': return 'radial-gradient(ellipse at 70% 20%, rgba(255,255,255,.06), transparent 60%), repeating-linear-gradient(45deg, #0d0e10 0 6px, #141518 6px 12px), #0d0e10';
    case 'black': return '#000';
    default: return `radial-gradient(900px 700px at 8% 0%, rgba(20, 120, 130, .55), transparent 70%), radial-gradient(900px 700px at 100% 100%, rgba(20, 60, 160, .55), transparent 70%), radial-gradient(600px 400px at 60% 40%, ${accent}14, transparent 70%), #070809`;
  }
}
export const WALLPAPERS = [
  { id: 'aurora', name: 'Aurora' }, { id: 'topo', name: 'Topographic' }, { id: 'wire', name: 'Grid Horizon' },
  { id: 'rain', name: 'Night Rain' }, { id: 'carbon', name: 'Carbon' }, { id: 'black', name: 'Pure Black' },
];

/* ============================ wallpaper types ============================ */
export const WALL_TYPES = [
  { id: 'static', name: 'Static', desc: 'Procedural artwork' },
  { id: 'live', name: 'Live', desc: 'Animated, runs on home' },
  { id: 'gradient', name: 'Gradient', desc: 'Two colours + angle' },
  { id: 'solid', name: 'Solid colour', desc: 'One flat colour' },
];
export const LIVE_WALLPAPERS = [
  // GPU particle simulations (js/gfx/particles.js) — X-Particles-style
  ...PARTICLE_IDS.map((id) => ({ id, name: PARTICLE_PRESETS[id].name, particles: true })),
  { id: 'aurora', name: 'Aurora Flow' }, { id: 'warp', name: 'Warp Speed' }, { id: 'rain', name: 'Rain on Glass' },
  { id: 'horizon', name: 'Synth Horizon' }, { id: 'embers', name: 'Embers' }, { id: 'plexus', name: 'Plexus' },
];
export const GRADIENTS = [
  ['#0f2027', '#2c5364', 160], ['#1a0b2e', '#ff2bd6', 135], ['#000000', '#ff6a1a', 200], ['#0b1d0f', '#3dffa8', 150],
  ['#141e30', '#243b55', 180], ['#2b0a0a', '#ff3b4e', 140], ['#0a0a0a', '#4a4a4a', 180], ['#1e130c', '#9a8478', 160],
];
export const parseGrad = (s) => { const [a, b, ang] = String(s || '').split(','); return [a || '#0f2027', b || '#2c5364', +ang || 160]; };
export const gradCSS = (s) => { const [a, b, ang] = parseGrad(s); return `linear-gradient(${ang}deg, ${a}, ${b})`; };
/** Static preview for a live wallpaper (settings & store thumbnails). */
export function livePreviewCSS(id, accent = '#ff6a1a') {
  if (PARTICLE_PRESETS[id]) return `${particleThumb(id, accent)} center/cover, ${PARTICLE_PRESETS[id].thumb}`;
  return {
    aurora: `radial-gradient(60% 80% at 20% 30%, rgba(0,255,163,.55), transparent 60%), radial-gradient(60% 80% at 80% 60%, rgba(124,92,255,.6), transparent 60%), #05070a`,
    warp: `radial-gradient(circle at 50% 50%, rgba(160,200,255,.5), transparent 30%), repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,255,255,.12) 0 1deg, transparent 1deg 9deg), #03040a`,
    rain: `linear-gradient(180deg, #0c1a3c, #4a3560)`,
    horizon: `linear-gradient(180deg, #12002a 0 55%, transparent 55%), repeating-linear-gradient(90deg, rgba(255,43,214,.5) 0 2px, transparent 2px 40px), linear-gradient(180deg, #12002a, #2a0040)`,
    embers: `radial-gradient(80% 60% at 50% 110%, ${accent}aa, transparent 60%), #0a0503`,
    plexus: `radial-gradient(70% 70% at 50% 50%, rgba(34,211,238,.25), transparent), #040608`,
  }[id] || '#000';
}

/** Animated wallpaper renderer: one half-resolution canvas inside #wallpaper, ~30 fps, home only. */
export const LiveWallpaper = {
  id: null, cv: null, rm: null, acc: 0, t: 0, st: null,
  start(id, accent) {
    if (!PARTICLE_PRESETS[id] && !LIVE[id]) id = 'koi';   // retired ids (e.g. 'sea') → default simulation
    const host = document.getElementById('wallpaper');
    if (this.id === id && this.accent === accent && this.cv?.isConnected) return;
    this.stop(); this.id = id; this.accent = accent;
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.className = 'live-wall'; host.append(c); return c; };
    this.st = {}; this.t = 0; this.pf = null; this.g = null;
    if (PARTICLE_PRESETS[id]) {
      // GPU particle simulation at 1280×720 (CSS-scaled); falls back to the 2D aurora without WebGL2.
      this.cv = mk(1280, 720);
      const pf = new ParticleField(this.cv, { preset: id, accent });
      if (pf.ok) this.pf = pf; else { pf.destroy(); this.cv.remove(); this.cv = mk(960, 540); this.g = this.cv.getContext('2d'); this.fallback = 'aurora'; }
    } else { this.cv = mk(960, 540); this.g = this.cv.getContext('2d'); this.fallback = null; }
    this.t = 9 + Math.random() * 20;   // start mid-flow, never on an empty first frame
    this.rm = Loop.add((dt) => {
      const dev = document.getElementById('device');
      if (dev.dataset.mode === 'app' || dev.dataset.saver === 'on' || document.hidden) return;
      this.t += Math.min(dt, 0.1); this.acc += dt; if (this.acc < 1 / 30 && this.drawn) return; this.acc = 0; this.drawn = true;
      try { if (this.pf) this.pf.render(this.t); else LIVE[this.fallback || this.id]?.(this.g, this.t, this.st, this.accent); } catch (e) { console.warn(e); this.stop(); }
    });
  },
  stop() { Loop.remove(this.rm); this.rm = null; this.pf?.destroy(); this.pf = null; this.cv?.remove(); this.cv = null; this.id = null; this.drawn = false; },
};

const W = 960, H = 540;
const LIVE = {
  aurora(g, t, st, acc) {
    g.fillStyle = '#04060a'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    const blobs = [['0,255,163', 0], ['0,180,255', 2.1], ['124,92,255', 4.2], [hexToRgb(acc).join(','), 1.1]];
    for (const [c, ph] of blobs) {
      const x = W * (0.5 + 0.38 * Math.sin(t * 0.13 + ph)), y = H * (0.45 + 0.3 * Math.cos(t * 0.11 + ph * 1.7)), r = 300 + 80 * Math.sin(t * 0.2 + ph);
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${c},.32)`); gr.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    g.globalCompositeOperation = 'source-over';
  },
  warp(g, t, st) {
    if (!st.s) st.s = Array.from({ length: 260 }, () => ({ a: Math.random() * 6.283, z: Math.random(), sp: 0.15 + Math.random() * 0.35 }));
    g.fillStyle = 'rgba(2,3,8,.35)'; g.fillRect(0, 0, W, H);
    g.lineCap = 'round';
    for (const p of st.s) {
      const z0 = p.z; p.z += p.sp / 30; if (p.z > 1) { p.z = 0.02; p.a = Math.random() * 6.283; }
      const r0 = Math.pow(z0, 2.2) * 620, r1 = Math.pow(p.z, 2.2) * 620;
      g.strokeStyle = `rgba(${170 + p.z * 85 | 0},${200 + p.z * 55 | 0},255,${p.z})`; g.lineWidth = 0.5 + p.z * 2.5;
      g.beginPath(); g.moveTo(W / 2 + Math.cos(p.a) * r0, H / 2 + Math.sin(p.a) * r0); g.lineTo(W / 2 + Math.cos(p.a) * r1, H / 2 + Math.sin(p.a) * r1); g.stroke();
    }
  },
  rain(g, t, st) {
    if (!st.bg) { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); const lg = x.createLinearGradient(0, 0, 0, H); lg.addColorStop(0, '#0c1a3c'); lg.addColorStop(0.6, '#1f2a5c'); lg.addColorStop(1, '#5a3d6a'); x.fillStyle = lg; x.fillRect(0, 0, W, H); for (let i = 0; i < 36; i++) { const px = Math.random() * W, py = H * 0.55 + Math.random() * H * 0.45, r = 10 + Math.random() * 40; const gr = x.createRadialGradient(px, py, 0, px, py, r); const c2 = ['255,180,90', '255,60,90', '90,160,255'][i % 3]; gr.addColorStop(0, `rgba(${c2},.35)`); gr.addColorStop(1, `rgba(${c2},0)`); x.fillStyle = gr; x.fillRect(px - r, py - r, r * 2, r * 2); } st.bg = c; st.d = Array.from({ length: 90 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 1.5 + Math.random() * 4, v: 10 + Math.random() * 60 })); }
    g.drawImage(st.bg, 0, 0);
    for (const d of st.d) {
      d.y += d.v / 30 * (d.r > 4 ? 2 : 0.4); if (d.y > H + 10) { d.y = -10; d.x = Math.random() * W; }
      g.fillStyle = 'rgba(200,220,255,.18)'; g.beginPath(); g.ellipse(d.x, d.y, d.r * 0.8, d.r, 0, 0, 6.283); g.fill();
      g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(d.x - d.r * 0.25, d.y - d.r * 0.3, d.r * 0.25, 0, 6.283); g.fill();
      if (d.r > 4) { g.strokeStyle = 'rgba(200,220,255,.08)'; g.lineWidth = d.r; g.beginPath(); g.moveTo(d.x, d.y - d.r); g.lineTo(d.x, d.y - d.r - 40); g.stroke(); }
    }
  },
  horizon(g, t) {
    const hy = H * 0.56;
    const sky = g.createLinearGradient(0, 0, 0, hy); sky.addColorStop(0, '#0a0018'); sky.addColorStop(1, '#3a0050'); g.fillStyle = sky; g.fillRect(0, 0, W, hy);
    const sun = g.createLinearGradient(0, hy - 220, 0, hy); sun.addColorStop(0, '#ffd23f'); sun.addColorStop(1, '#ff2bd6');
    g.save(); g.beginPath(); g.arc(W / 2, hy, 150, Math.PI, 0); g.clip(); g.fillStyle = sun; g.fillRect(W / 2 - 150, hy - 150, 300, 150);
    g.fillStyle = '#3a0050'; for (let i = 0; i < 6; i++) { const y = hy - 12 - i * 22, hh = 2 + i * 1.2; g.fillRect(W / 2 - 150, y, 300, hh); } g.restore();
    g.fillStyle = '#12001f'; g.fillRect(0, hy, W, H - hy);
    g.strokeStyle = 'rgba(255,43,214,.75)'; g.lineWidth = 1.4;
    for (let i = -24; i <= 24; i++) { g.beginPath(); g.moveTo(W / 2 + i * 8, hy); g.lineTo(W / 2 + i * 90, H); g.stroke(); }
    const off = (t * 0.6) % 1;
    for (let k = 0; k < 14; k++) { const z = (k + off) / 14, y = hy + Math.pow(z, 2.4) * (H - hy); g.globalAlpha = 0.25 + z * 0.75; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.globalAlpha = 1;
  },
  embers(g, t, st, acc) {
    if (!st.p) st.p = Array.from({ length: 120 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 10 + Math.random() * 40, r: 0.6 + Math.random() * 2.4, ph: Math.random() * 6 }));
    const lg = g.createLinearGradient(0, 0, 0, H); lg.addColorStop(0, '#060302'); lg.addColorStop(1, '#1a0904'); g.fillStyle = lg; g.fillRect(0, 0, W, H);
    const gr = g.createRadialGradient(W / 2, H * 1.15, 0, W / 2, H * 1.15, H * 0.9); gr.addColorStop(0, acc + 'aa'); gr.addColorStop(1, acc + '00'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    for (const p of st.p) {
      p.y -= p.v / 30; p.x += Math.sin(t + p.ph) * 0.4; if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
      const a = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + p.ph)) * (p.y / H);
      g.fillStyle = `rgba(255,${140 + p.r * 30 | 0},60,${a})`; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 6.283); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  },
  plexus(g, t, st, acc) {
    if (!st.p) st.p = Array.from({ length: 70 }, () => ({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 12, vy: (Math.random() - 0.5) * 12 }));
    g.fillStyle = '#040608'; g.fillRect(0, 0, W, H);
    const [r, gg, b] = hexToRgb(acc);
    for (const p of st.p) { p.x += p.vx / 30; p.y += p.vy / 30; if (p.x < 0 || p.x > W) p.vx *= -1; if (p.y < 0 || p.y > H) p.vy *= -1; }
    g.lineWidth = 1;
    for (let i = 0; i < st.p.length; i++) for (let j = i + 1; j < st.p.length; j++) {
      const a = st.p[i], c = st.p[j], d = Math.hypot(a.x - c.x, a.y - c.y);
      if (d < 120) { g.strokeStyle = `rgba(${r},${gg},${b},${(1 - d / 120) * 0.35})`; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(c.x, c.y); g.stroke(); }
    }
    g.fillStyle = `rgba(${r},${gg},${b},.8)`; for (const p of st.p) { g.beginPath(); g.arc(p.x, p.y, 1.8, 0, 6.283); g.fill(); }
  },
};
