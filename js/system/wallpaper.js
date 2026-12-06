// Procedural wallpapers (generated once per selection, cached as images).
import { seeded } from '../core/util.js';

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
