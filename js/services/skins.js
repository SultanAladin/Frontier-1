// Skins & premium paints — the cosmetic item shop (Fortnite-style, for cars).
//  • SKINS: full-vehicle liveries with bespoke artwork, sold for crypto (PixelCoin / NitroCoin).
//    A skin is a regular paint record whose livery.pattern is 'skin:<id>'; drawSkin() renders the artwork
//    in the shared top-view livery space (400×880, front = top), so the 2D view, the 3D projection and the
//    C++ port all reuse one code path.
//  • PAINTS: premium colours that unlock in the Paint picker once bought.
//  • The shop rotates daily: 2 featured + 6 daily slots, seeded by the date.
import { Emitter, Store } from '../core/store.js';
import { seeded } from '../core/util.js';
import { Wallet } from './wallet.js';

export const RARITY = {
  legendary: { name: 'Legendary', c1: '#ffb347', c2: '#b4400f' },
  epic: { name: 'Epic', c1: '#c77dff', c2: '#4b1d8f' },
  rare: { name: 'Rare', c1: '#4cc9f0', c2: '#173f8a' },
  uncommon: { name: 'Uncommon', c1: '#80ed99', c2: '#1d6b3a' },
};

const W = 400, H = 880;
const mk = (zones, finish, color, color2) => ({ zones: { body: zones[0], roof: zones[1], hood: zones[0], mirrors: zones[2], rims: zones[3], calipers: zones[4], glass: '#0b1620' }, finish, color, color2 });

export const SKINS = [
  { id: 'rx-frame', name: 'RX Mobile Frame', series: 'Mecha Series', rarity: 'legendary', price: { PXC: 2.4 }, desc: 'Gundam-style armour plating: white hull, cobalt side armour, crimson chin and a golden V-fin crest across the hood. Panel lines and thruster vents included.', ...mk(['#eef1f5', '#1d3f9e', '#1d3f9e', '#e8eaee', '#ffd23f'], 'satin', '#1d3f9e', '#d7263d') },
  { id: 'apex-predator', name: 'Apex Predator', series: 'Wild Series', rarity: 'legendary', price: { PXC: 2.6 }, desc: 'Midnight carbon with molten claw slashes, tiger striping and glowing predator eyes on the hood. The grid knows you are coming.', ...mk(['#121214', '#0b0b0d', '#1b1b1f', '#121214', '#ff3b1f'], 'satin', '#ff5a1f', '#ffb020') },
  { id: 'crimson-comet', name: 'Crimson Comet', series: 'Mecha Series', rarity: 'epic', price: { PXC: 1.4 }, desc: 'Commander-unit red with a mono-eye hood sensor and spiked shoulder armour. Three times faster, allegedly.', ...mk(['#c81d3a', '#7a0f22', '#7a0f22', '#2a2d33', '#ffd23f'], 'gloss', '#ff8fa3', '#3a0610') },
  { id: 'neon-ronin', name: 'Neon Ronin', series: 'Cyber Series', rarity: 'epic', price: { PXC: 1.2 }, desc: 'Deep violet with pulsing pink and cyan circuit traces. Looks best at night on Neon Harbor.', ...mk(['#1a0b2e', '#0c0618', '#0c0618', '#1a0b2e', '#ff2bd6'], 'pearl', '#ff2bd6', '#22e1ff') },
  { id: 'inferno', name: 'Inferno', series: 'Classic Series', rarity: 'epic', price: { PXC: 1.1 }, desc: 'Hand-licked hot-rod flames rolling back from the nose over a gloss black base.', ...mk(['#0d0d0f', '#0d0d0f', '#0d0d0f', '#1a1a1d', '#ff6a1a'], 'gloss', '#ff6a1a', '#ffd23f') },
  { id: 'galaxy-drift', name: 'Galaxy Drift', series: 'Cosmos Series', rarity: 'epic', price: { PXC: 1.3 }, desc: 'A full nebula wrap with star fields, dust lanes and a pearl clear coat.', ...mk(['#120a2a', '#0a0618', '#0a0618', '#2a2d33', '#8b5cf6'], 'pearl', '#8b5cf6', '#22d3ee') },
  { id: 'golden-emperor', name: 'Golden Emperor', series: 'Prestige Series', rarity: 'legendary', price: { PXC: 3.0 }, desc: 'Polished gold chrome with black filigree. Not subtle. Never subtle.', ...mk(['#d4a017', '#1a1406', '#1a1406', '#d4a017', '#111111'], 'chrome', '#1a1406', '#fff1b8') },
  { id: 'heritage-69', name: 'Heritage 69', series: 'Classic Series', rarity: 'rare', price: { NTR: 28 }, desc: 'Endurance-racing legend: powder blue with a marigold centre stripe and race roundels.', ...mk(['#8ec9e8', '#8ec9e8', '#e8e8e8', '#e8e8e8', '#ff8a1a'], 'gloss', '#ff8a1a', '#14213d') },
  { id: 'arctic-ghost', name: 'Arctic Ghost', series: 'Tactical Series', rarity: 'rare', price: { NTR: 24 }, desc: 'Digital snow camo in whites, greys and glacier blue. Satin finish to kill reflections.', ...mk(['#e9eef3', '#b9c4cf', '#8a97a5', '#e9eef3', '#5ec8ff'], 'satin', '#b9c4cf', '#5ec8ff') },
  { id: 'koi-wave', name: 'Koi Wave', series: 'Art Series', rarity: 'rare', price: { NTR: 26 }, desc: 'Two koi swim against indigo waves across a pearl white body.', ...mk(['#f6f3ec', '#1b2a5c', '#1b2a5c', '#f6f3ec', '#ff5a36'], 'pearl', '#ff5a36', '#1b2a5c') },
  { id: 'toxic-hazard', name: 'Toxic Hazard', series: 'Tactical Series', rarity: 'uncommon', price: { NTR: 14 }, desc: 'Lime and black hazard chevrons with warning roundels. Keep your distance.', ...mk(['#a3e635', '#111111', '#111111', '#111111', '#a3e635'], 'gloss', '#111111', '#a3e635') },
  { id: 'carbon-stealth', name: 'Carbon Stealth', series: 'Tactical Series', rarity: 'uncommon', price: { NTR: 12 }, desc: 'Exposed carbon weave with a single red pinstripe. Matte.', ...mk(['#1d1f23', '#111214', '#111214', '#1d1f23', '#e5283a'], 'matte', '#e5283a', '#2a2d33') },
];

export const PAINTS = [
  { id: 'chameleon', name: 'Chameleon Violet', hex: '#5b2a86', finish: 'pearl', price: { NTR: 6 } },
  { id: 'liquid-mercury', name: 'Liquid Mercury', hex: '#c9ced6', finish: 'chrome', price: { NTR: 9 } },
  { id: 'candy-apple', name: 'Candy Apple', hex: '#b5121b', finish: 'gloss', price: { NTR: 4 } },
  { id: 'ultraviolet', name: 'Ultraviolet', hex: '#7b2ff7', finish: 'metallic', price: { NTR: 5 } },
  { id: 'acid-lime', name: 'Acid Lime', hex: '#b8f400', finish: 'gloss', price: { NTR: 4 } },
  { id: 'rose-gold', name: 'Rose Gold', hex: '#e0a899', finish: 'metallic', price: { NTR: 7 } },
  { id: 'deep-ocean', name: 'Deep Ocean', hex: '#0a3d62', finish: 'pearl', price: { NTR: 5 } },
  { id: 'solar-flare', name: 'Solar Flare', hex: '#ff7b00', finish: 'pearl', price: { NTR: 6 } },
  { id: 'nardo', name: 'Nardo Concrete', hex: '#8d9093', finish: 'satin', price: { NTR: 3 } },
  { id: 'obsidian', name: 'Obsidian Black', hex: '#07070a', finish: 'gloss', price: { PXC: 0.08 } },
  { id: 'aurora', name: 'Aurora Teal', hex: '#00b3a4', finish: 'pearl', price: { PXC: 0.1 } },
  { id: 'imperial-gold', name: 'Imperial Gold', hex: '#cfa230', finish: 'chrome', price: { PXC: 0.18 } },
];

/** Paint record for a skin (fed to Vehicle.paint / renderTop / SolidView). */
export function skinPaint(s, number = '27') {
  return { zones: { ...s.zones }, finish: s.finish, livery: { pattern: 'skin:' + s.id, color: s.color, color2: s.color2, number, numberOn: false }, strokes: null, skin: s.id, skinName: s.name };
}

/* ------------------------------ skin artwork ------------------------------ */
const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
const mirror = (g, fn) => { fn(); g.save(); g.translate(W, 0); g.scale(-1, 1); fn(); g.restore(); };
const ART = {
  'rx-frame'(g, L) {
    // cobalt side armour
    g.fillStyle = '#1d3f9e'; mirror(g, () => { poly(g, [[0, 250], [70, 270], [86, 420], [70, 600], [0, 640]]); g.fill(); });
    // crimson chin + tail
    g.fillStyle = '#d7263d'; poly(g, [[60, 0], [340, 0], [320, 70], [240, 96], [160, 96], [80, 70]]); g.fill();
    poly(g, [[70, 860], [330, 860], [310, 800], [90, 800]]); g.fill();
    // golden V-fin crest
    g.fillStyle = '#ffd23f'; poly(g, [[200, 210], [70, 110], [90, 104], [200, 178], [310, 104], [330, 110]]); g.fill();
    g.fillStyle = '#d7263d'; poly(g, [[184, 188], [216, 188], [210, 236], [190, 236]]); g.fill();
    // chest vents (yellow slats)
    g.fillStyle = '#ffd23f'; mirror(g, () => { for (let i = 0; i < 4; i++) { g.fillRect(118, 130 + i * 18, 44, 9); } });
    // blue hood plate + panel lines
    g.fillStyle = '#1d3f9e'; poly(g, [[150, 250], [250, 250], [262, 300], [138, 300]]); g.fill();
    g.strokeStyle = 'rgba(20,24,34,.55)'; g.lineWidth = 2.2;
    const lines = [[[100, 240], [300, 240]], [[96, 320], [140, 320], [150, 360]], [[304, 320], [260, 320], [250, 360]], [[110, 640], [290, 640]], [[200, 640], [200, 800]], [[130, 700], [180, 720], [180, 790]], [[270, 700], [220, 720], [220, 790]], [[86, 420], [120, 430], [120, 600]], [[314, 420], [280, 430], [280, 600]]];
    for (const l of lines) { g.beginPath(); l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
    // thruster vents
    g.fillStyle = '#2a2d33'; mirror(g, () => { g.beginPath(); g.roundRect(130, 740, 46, 46, 8); g.fill(); g.fillStyle = '#ff8a1a'; g.beginPath(); g.arc(153, 763, 12, 0, 7); g.fill(); g.fillStyle = '#2a2d33'; });
    // unit number
    g.fillStyle = '#d7263d'; g.font = '700 34px Orbitron, Rajdhani, sans-serif'; g.textAlign = 'center'; g.fillText('RX-78', 200, 680);
  },
  'apex-predator'(g) {
    // tiger stripes
    g.fillStyle = '#26262b'; const r = seeded(11);
    mirror(g, () => { for (let y = 120; y < 840; y += 46) { const w = 50 + r() * 70; g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(w * 0.6, y + 6, w, y + 18 + r() * 10); g.quadraticCurveTo(w * 0.5, y + 22, 0, y + 30); g.fill(); } });
    // claw slashes (molten gradient)
    const cg = g.createLinearGradient(80, 300, 320, 640); cg.addColorStop(0, '#ffb020'); cg.addColorStop(0.5, '#ff5a1f'); cg.addColorStop(1, '#b3120f');
    g.fillStyle = cg;
    for (let i = 0; i < 3; i++) { const o = i * 46; g.beginPath(); g.moveTo(110 + o, 330); g.quadraticCurveTo(170 + o, 470, 150 + o, 640); g.quadraticCurveTo(190 + o, 470, 128 + o, 326); g.fill(); }
    // predator eyes on hood
    mirror(g, () => {
      g.save(); g.shadowColor = '#ff3b1f'; g.shadowBlur = 24; g.fillStyle = '#ffcf3f';
      g.beginPath(); g.moveTo(110, 170); g.quadraticCurveTo(150, 130, 186, 168); g.quadraticCurveTo(150, 190, 110, 170); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.ellipse(152, 166, 5, 14, 0, 0, 7); g.fill(); g.restore();
    });
    g.fillStyle = '#ff5a1f'; g.font = '700 30px Orbitron, Rajdhani, sans-serif'; g.textAlign = 'center'; g.fillText('APEX', 200, 760);
  },
  'crimson-comet'(g) {
    g.fillStyle = '#7a0f22'; mirror(g, () => { poly(g, [[0, 260], [60, 250], [96, 330], [60, 360], [0, 360]]); g.fill(); poly(g, [[0, 560], [70, 540], [90, 640], [0, 700]]); g.fill(); });
    // shoulder spikes
    g.fillStyle = '#ff8fa3'; mirror(g, () => { for (let i = 0; i < 3; i++) { poly(g, [[20 + i * 22, 300], [32 + i * 22, 270], [44 + i * 22, 300]]); g.fill(); } });
    // mono-eye visor
    g.fillStyle = '#1a0408'; g.beginPath(); g.roundRect(90, 140, 220, 44, 22); g.fill();
    g.save(); g.shadowColor = '#ff2a4a'; g.shadowBlur = 30; g.fillStyle = '#ff6b81'; g.beginPath(); g.arc(230, 162, 15, 0, 7); g.fill(); g.restore();
    // commander antenna
    g.fillStyle = '#ffd23f'; poly(g, [[196, 230], [204, 230], [214, 120], [200, 100], [186, 120]]); g.fill();
    g.strokeStyle = 'rgba(30,0,6,.5)'; g.lineWidth = 2; for (const y of [240, 640]) { g.beginPath(); g.moveTo(80, y); g.lineTo(320, y); g.stroke(); }
  },
  'neon-ronin'(g, L) {
    const r = seeded(21);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let k = 0; k < 26; k++) {
      const col = k % 2 ? L.color : L.color2; g.strokeStyle = col; g.lineWidth = 3; g.shadowColor = col; g.shadowBlur = 12;
      let x = 30 + r() * 340, y = r() * H; g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 5; s++) { if (r() < 0.5) y += (r() < 0.5 ? -1 : 1) * (30 + r() * 70); else { const d = 30 + r() * 50; x += (r() < 0.5 ? -d : d); y += d; } g.lineTo(x, y); }
      g.stroke(); g.shadowBlur = 0; g.fillStyle = col; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
    }
    g.save(); g.shadowColor = L.color; g.shadowBlur = 20; g.strokeStyle = L.color; g.lineWidth = 6; g.beginPath(); g.moveTo(200, 60); g.lineTo(200, 840); g.stroke(); g.restore();
  },
  inferno(g) {
    const fg = g.createLinearGradient(0, 0, 0, 620); fg.addColorStop(0, '#ffe066'); fg.addColorStop(0.35, '#ff9a1a'); fg.addColorStop(0.75, '#e5283a'); fg.addColorStop(1, '#7a0f22');
    const flame = (sc, col) => { g.fillStyle = col; mirror(g, () => { g.beginPath(); g.moveTo(200, 0); g.lineTo(0, 0); g.lineTo(0, 160 * sc);
      const tips = [[40, 520], [80, 380], [110, 600], [150, 420], [176, 560], [200, 300]];
      let px = 0; for (const [tx, ty] of tips) { g.quadraticCurveTo(px + (tx - px) * 0.2, ty * sc * 0.55, tx, ty * sc); g.quadraticCurveTo(tx + 6, ty * sc * 0.6, tx + 14, ty * sc * 0.45); px = tx; }
      g.lineTo(200, 0); g.fill(); }); };
    flame(1, fg); flame(0.62, 'rgba(255,240,180,.55)');
    g.strokeStyle = '#3a0a00'; g.lineWidth = 2; g.globalAlpha = 0.4; flame(1, 'rgba(0,0,0,0)'); g.globalAlpha = 1;
  },
  'galaxy-drift'(g) {
    const r = seeded(33);
    for (const [x, y, rad, c] of [[120, 220, 260, 'rgba(139,92,246,.55)'], [300, 520, 300, 'rgba(34,211,238,.4)'], [160, 760, 240, 'rgba(255,77,141,.45)'], [280, 120, 160, 'rgba(255,176,32,.25)']]) { const rg = g.createRadialGradient(x, y, 0, x, y, rad); rg.addColorStop(0, c); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H); }
    g.fillStyle = 'rgba(10,6,24,.5)'; g.beginPath(); g.moveTo(0, 400); g.bezierCurveTo(140, 340, 260, 520, 400, 440); g.lineTo(400, 470); g.bezierCurveTo(260, 560, 140, 380, 0, 440); g.fill();
    for (let i = 0; i < 420; i++) { const s = r() < 0.05 ? 2.6 : r() * 1.4 + 0.4; g.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.6})`; g.beginPath(); g.arc(r() * W, r() * H, s, 0, 7); g.fill(); }
    for (let i = 0; i < 6; i++) { const x = r() * W, y = r() * H; g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - 9, y); g.lineTo(x + 9, y); g.moveTo(x, y - 9); g.lineTo(x, y + 9); g.stroke(); }
  },
  'golden-emperor'(g) {
    g.strokeStyle = '#1a1406'; g.lineWidth = 3;
    const scroll = (cx, cy, s) => { g.beginPath(); for (let a = 0; a < Math.PI * 4; a += 0.1) { const rr = s * (1 - a / (Math.PI * 4)); g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.stroke(); };
    mirror(g, () => { for (let y = 160; y < 820; y += 120) { scroll(70, y, 34); scroll(130, y + 60, 22); g.beginPath(); g.moveTo(40, y + 40); g.bezierCurveTo(100, y + 10, 140, y + 100, 190, y + 60); g.stroke(); } });
    g.fillStyle = '#1a1406'; g.beginPath(); g.arc(200, 170, 46, 0, 7); g.fill();
    g.fillStyle = '#fff1b8'; poly(g, [[170, 186], [176, 152], [188, 170], [200, 146], [212, 170], [224, 152], [230, 186]]); g.fill();
    g.strokeStyle = '#1a1406'; g.lineWidth = 8; g.beginPath(); g.moveTo(200, 240); g.lineTo(200, 840); g.stroke();
  },
  'heritage-69'(g) {
    g.fillStyle = '#ff8a1a'; g.fillRect(150, 0, 100, H);
    g.fillStyle = '#14213d'; g.fillRect(142, 0, 8, H); g.fillRect(250, 0, 8, H);
    for (const [y, r] of [[170, 54], [700, 48]]) { g.fillStyle = '#f4f4f4'; g.beginPath(); g.arc(200, y, r, 0, 7); g.fill(); g.fillStyle = '#111'; g.font = `700 ${r}px Orbitron, Rajdhani, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('69', 200, y + 2); }
  },
  'arctic-ghost'(g, L) {
    const r = seeded(44), s = 22, cols = ['#ffffff', '#b9c4cf', '#8a97a5', '#5ec8ff', '#dfe6ec'];
    for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) { const n = Math.sin(x * 0.015 + r() * 0.6) + Math.cos(y * 0.011 + x * 0.004); if (n > 0.6) { g.fillStyle = cols[Math.floor(r() * 3) + (n > 1.3 ? 1 : 0)]; g.fillRect(x, y, s, s); } }
    g.fillStyle = '#5ec8ff'; g.font = '700 26px Orbitron, Rajdhani, sans-serif'; g.textAlign = 'center'; g.fillText('GHOST', 200, 760);
  },
  'koi-wave'(g, L) {
    g.fillStyle = '#1b2a5c';
    for (let row = 0; row < 3; row++) { const y0 = 620 + row * 70; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 50) { g.arc(x + 25, y0, 25, Math.PI, 0); } g.lineTo(W, H); g.fill(); g.strokeStyle = '#f6f3ec'; g.lineWidth = 3; for (let x = 0; x <= W; x += 50) { g.beginPath(); g.arc(x + 25, y0 + 6, 14, Math.PI, 0); g.stroke(); } }
    const koi = (x, y, a, col) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.ellipse(0, 0, 30, 80, 0, 0, 7); g.fill(); poly(g, [[0, 70], [-34, 130], [0, 108], [34, 130]]); g.fill(); g.fillStyle = '#f6f3ec'; g.beginPath(); g.ellipse(-8, -20, 12, 22, 0.3, 0, 7); g.ellipse(10, 20, 10, 18, -0.3, 0, 7); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(-12, -62, 4, 0, 7); g.arc(12, -62, 4, 0, 7); g.fill(); g.restore(); };
    koi(130, 300, 0.4, L.color); koi(270, 420, -2.7, '#ffb020');
  },
  'toxic-hazard'(g) {
    g.save(); g.beginPath(); g.rect(0, 0, W, 120); g.rect(0, 760, W, 120); g.clip();
    g.fillStyle = '#111'; for (let x = -H; x < W + H; x += 60) { poly(g, [[x, 0], [x + 30, 0], [x + 30 + H, H], [x + H, H]]); g.fill(); }
    g.restore();
    for (const y of [300, 560]) { g.fillStyle = '#111'; g.beginPath(); g.arc(200, y, 62, 0, 7); g.fill(); g.fillStyle = '#a3e635'; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(200, y); g.arc(200, y, 50, k * 2.094 - 0.5, k * 2.094 + 0.5); g.fill(); } g.fillStyle = '#111'; g.beginPath(); g.arc(200, y, 14, 0, 7); g.fill(); }
  },
  'carbon-stealth'(g, L) {
    const s = 12; for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) { const o = ((x / s + y / s) % 2); const lg = g.createLinearGradient(x, y, o ? x + s : x, o ? y : y + s); lg.addColorStop(0, '#26292e'); lg.addColorStop(1, '#141619'); g.fillStyle = lg; g.fillRect(x, y, s, s); }
    g.fillStyle = L.color; g.fillRect(118, 0, 4, H); g.fillRect(278, 0, 4, H);
  },
};
export function drawSkin(g, L) {
  const id = (L.pattern || '').slice(5), fn = ART[id];
  if (!fn) return;
  g.save(); fn(g, L); g.restore();
}

/* --------------------------------- shop ---------------------------------- */
class SkinShop extends Emitter {
  get day() { return Math.floor(Date.now() / 864e5); }
  get resetsIn() { return 864e5 - (Date.now() % 864e5); }
  rotation() {
    const r = seeded(this.day * 97 + 3), pool = [...SKINS];
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const leg = pool.filter((s) => s.rarity === 'legendary' || s.rarity === 'epic');
    const featured = [SKINS.find((s) => s.id === (this.day % 2 ? 'apex-predator' : 'rx-frame')), leg.find((s) => s.id !== 'apex-predator' && s.id !== 'rx-frame')];
    const daily = pool.filter((s) => !featured.includes(s)).slice(0, 6);
    return { featured, daily };
  }
  owns(id) { return Wallet.owns('skin:' + id) || Wallet.owns('paint:' + id); }
  ownsPaint(id) { return Wallet.owns('paint:' + id); }
  buy(kind, item) {
    const key = kind + ':' + item.id;
    if (Wallet.owns(key)) return true;
    if (!Wallet.spend(item.price, `${kind === 'skin' ? 'Skin' : 'Paint'} · ${item.name}`, 'purchase')) return false;
    Wallet.grant(key); this.emit('change'); return true;
  }
}
export const Skins = new SkinShop();
export const priceStr = (p) => Object.entries(p).map(([id, v]) => `${v} ${id}`).join(' + ');
