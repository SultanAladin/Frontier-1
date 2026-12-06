// Small DOM + math utilities shared by the OS and every app.
// (C++ port: these become helpers in ui/Util.h — nothing here depends on the browser beyond DOM creation.)

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
export const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const rndi = (a, b) => Math.floor(rnd(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const uid = () => Math.random().toString(36).slice(2, 10);

/** Deterministic PRNG (mulberry32) so procedural content (maps, art) is stable between boots. */
export function seeded(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/** Create an element from an HTML string (single root). */
export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
/** Hyperscript-ish element creation: h('div.card.row#id', {props}, ...children) */
export function h(sel, props, ...kids) {
  const m = sel.match(/^([a-z0-9-]+)?((?:[.#][\w-]+)*)$/i);
  const node = document.createElement((m && m[1]) || 'div');
  if (m && m[2]) m[2].replace(/([.#])([\w-]+)/g, (_, k, v) => { if (k === '.') node.classList.add(v); else node.id = v; });
  if (props != null && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null; }
  if (props) for (const k in props) {
    const v = props[k];
    if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') { for (const sk in v) sk.startsWith('--') ? node.style.setProperty(sk, v[sk]) : (node.style[sk] = v[sk]); }
    else if (k === 'html') node.innerHTML = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (v !== false && v != null) node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return node;
}
export const $ = (root, s) => root.querySelector(s);
export const $$ = (root, s) => [...root.querySelectorAll(s)];
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function timeAgo(ts) {
  const s = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return s + 's';
  if (s < 3600) return Math.floor(s / 60) + 'm';
  if (s < 86400) return Math.floor(s / 3600) + 'h';
  return Math.floor(s / 86400) + 'd';
}
export function fmtDur(sec) {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
export function fmtMs(ms) {
  const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000), c = Math.floor((ms % 1000) / 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
}

/** Device scale is set by main.js; canvases render at (layout px * dpr * scale) for crispness. */
export const Display = { scale: 1 };
export function fitCanvas(canvas, maxRatio = 2) {
  const w = canvas.offsetWidth || canvas.clientWidth || 1, hgt = canvas.offsetHeight || canvas.clientHeight || 1;
  const ratio = Math.min(maxRatio, (window.devicePixelRatio || 1) * Display.scale);
  const W = Math.max(1, Math.round(w * ratio)), H = Math.max(1, Math.round(hgt * ratio));
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  return { w, h: hgt, ratio };
}
/** Convert a pointer event into canvas-local layout coordinates (handles the device CSS scale). */
export function localPoint(e, elmt) {
  const r = elmt.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (elmt.offsetWidth / r.width), y: (e.clientY - r.top) * (elmt.offsetHeight / r.height) };
}

/** Global frame loop. Callbacks receive (dt seconds, t ms). Return false to auto-remove. */
const loopFns = new Set();
let last = performance.now();
export const Loop = {
  add(fn) { loopFns.add(fn); const rm = () => loopFns.delete(fn); rm.fn = fn; return rm; },
  /** Accepts either the callback or the remover returned by add(). */
  remove(x) { if (!x) return; loopFns.delete(x); if (x.fn) loopFns.delete(x.fn); },
  fps: 60,
};
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  Loop.fps = Loop.fps * 0.95 + (1 / Math.max(dt, 1e-3)) * 0.05;
  for (const fn of [...loopFns]) { try { if (fn(dt, t) === false) loopFns.delete(fn); } catch (err) { console.error(err); loopFns.delete(fn); } }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/** Color helpers */
export function hexToRgb(hex) { const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export function rgbToHex(r, g, b) { return '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join(''); }
export function hsvToRgb(h, s, v) {
  const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5) * 255, f(3) * 255, f(1) * 255];
}
export function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let hh = 0;
  if (d) { if (mx === r) hh = ((g - b) / d) % 6; else if (mx === g) hh = (b - r) / d + 2; else hh = (r - g) / d + 4; hh *= 60; if (hh < 0) hh += 360; }
  return [hh, mx ? d / mx : 0, mx];
}
export function shade(hex, amt) { const [r, g, b] = hexToRgb(hex); return amt >= 0 ? rgbToHex(r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt) : rgbToHex(r * (1 + amt), g * (1 + amt), b * (1 + amt)); }

/** Pointer drag helper (works with the scaled device). */
export function onDrag(target, { start, move, end }) {
  target.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const p0 = localPoint(e, target);
    if (start && start(p0, e) === false) return;
    target.setPointerCapture?.(e.pointerId);
    const mv = (ev) => { const p = localPoint(ev, target); move && move(p, { dx: p.x - p0.x, dy: p.y - p0.y }, ev); };
    const up = (ev) => { target.removeEventListener('pointermove', mv); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', up); const p = localPoint(ev, target); end && end(p, { dx: p.x - p0.x, dy: p.y - p0.y }, ev); };
    target.addEventListener('pointermove', mv); target.addEventListener('pointerup', up); target.addEventListener('pointercancel', up);
  });
}
