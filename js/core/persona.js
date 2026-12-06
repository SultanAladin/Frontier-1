// Procedural flat-illustration avatars ("personas"). Deterministic per name, pure SVG so the C++ port can
// rasterise them once into an atlas. personaSVG(name) -> svg string; personaURL(name) -> cached data: URL.
import { seeded } from './util.js';

const BG = ['#19c3a6', '#ff8a65', '#f7b733', '#7c8cff', '#ff5d8f', '#30b7ff', '#b38cff', '#5bd88a', '#ffb3c1', '#ffd166', '#4dd0e1', '#ff7043'];
const SKIN = ['#ffdbc2', '#f5c6a5', '#e5a982', '#c98b62', '#a86b45', '#7b4a2e', '#5a3420'];
const HAIR = ['#1b1b1f', '#2e1d14', '#5a3a22', '#8a5a2b', '#c48a3f', '#e8c37a', '#b8412e', '#d9d9de', '#6b4bd6', '#ff5d8f'];
const SHIRT = ['#1f2937', '#ff6a1a', '#2563eb', '#0f766e', '#f43f5e', '#f8fafc', '#7c3aed', '#facc15', '#111827', '#22c55e'];

function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

export function personaSVG(name, opts = {}) {
  const r = seeded(hash(name)), pick = (a) => a[Math.floor(r() * a.length)];
  const bg = opts.bg || pick(BG), skin = pick(SKIN), hair = pick(HAIR), shirt = pick(SHIRT);
  const style = Math.floor(r() * 7), glasses = r() < 0.22, beard = r() < 0.18 && style < 3, earring = r() < 0.2;
  const sk2 = skin; // shading
  let back = '', front = '';
  switch (style) {
    case 0: front = `<path d="M19 27c0-9 6-14 13-14s13 5 13 14c-3-4-8-6-13-6s-10 2-13 6z" fill="${hair}"/>`; break;                       // short
    case 1: back = `<path d="M16 30c0-12 7-18 16-18s16 6 16 18v16c-3 2-6 2-8 1V30H24v17c-2 1-5 1-8-1z" fill="${hair}"/>`; front = `<path d="M19 28c1-8 7-13 13-13 7 0 12 5 13 13-5-2-9-6-11-9-3 4-9 8-15 9z" fill="${hair}"/>`; break; // long
    case 2: back = `<circle cx="32" cy="11" r="6" fill="${hair}"/>`; front = `<path d="M19 28c0-9 6-14 13-14s13 5 13 14c-2-5-7-8-13-8s-11 3-13 8z" fill="${hair}"/>`; break; // bun
    case 3: back = `<g fill="${hair}">${[...Array(11)].map((_, i) => { const a = Math.PI + (i / 10) * Math.PI; return `<circle cx="${32 + Math.cos(a) * 14}" cy="${27 + Math.sin(a) * 13}" r="6.5"/>`; }).join('')}<circle cx="32" cy="16" r="9"/></g>`; break; // curly
    case 4: front = `<path d="M20 25c1-7 6-11 12-11s11 4 12 11c-3-2-7-3-12-3s-9 1-12 3z" fill="${hair}" opacity=".85"/>`; break;         // buzz
    case 5: front = `<path d="M18 25c0-8 6-13 14-13s14 5 14 13z" fill="${shirt === '#f8fafc' ? '#ff6a1a' : shirt}"/><path d="M18 25h30c3 0 5 1 5 2H18z" fill="#00000055"/><path d="M18 25h34v2H18z" fill="${shirt === '#f8fafc' ? '#ff6a1a' : shirt}"/>`; back = `<path d="M18 30v8h4v-8z M42 30v8h4v-8z" fill="${hair}"/>`; break; // cap
    default: back = `<path d="M17 30c0-11 7-17 15-17s15 6 15 17v6l-4-2V29H21v5l-4 2z" fill="${hair}"/>`; front = `<path d="M20 27c1-7 6-12 12-12 4 0 9 2 11 7-6 0-14-1-17 2-2 1-4 2-6 3z" fill="${hair}"/>`; // side part
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><clipPath id="c"><circle cx="32" cy="32" r="32"/></clipPath></defs>
<g clip-path="url(#c)"><rect width="64" height="64" fill="${bg}"/>${back}
<path d="M10 64c1-11 10-17 22-17s21 6 22 17z" fill="${shirt}"/><path d="M27 41h10v8c-2 2-8 2-10 0z" fill="${sk2}"/><path d="M27 46c3 2 7 2 10 0v2c-3 2-7 2-10 0z" fill="#00000022"/>
<ellipse cx="32" cy="31" rx="12" ry="13.5" fill="${skin}"/><ellipse cx="19.8" cy="32" rx="2.2" ry="3" fill="${skin}"/><ellipse cx="44.2" cy="32" rx="2.2" ry="3" fill="${skin}"/>
${earring ? '<circle cx="20" cy="36" r="1.3" fill="#ffd166"/>' : ''}
${front}
<circle cx="27.3" cy="32" r="1.5" fill="#1b1b1f"/><circle cx="36.7" cy="32" r="1.5" fill="#1b1b1f"/>
<path d="M25 28.5c1.3-.8 3-.8 4.2 0M34.8 28.5c1.3-.8 3-.8 4.2 0" stroke="${hair}" stroke-width="1.1" fill="none" stroke-linecap="round"/>
${glasses ? '<g fill="none" stroke="#111" stroke-width="1.2"><circle cx="27.3" cy="32" r="3.6"/><circle cx="36.7" cy="32" r="3.6"/><path d="M30.9 32h2.2"/></g>' : ''}
${beard ? `<path d="M21 34c1 7 5 10.5 11 10.5S42 41 43 34c-2 3-5 4-11 4s-9-1-11-4z" fill="${hair}"/>` : ''}
<path d="M28.5 38.2c2 1.6 5 1.6 7 0" stroke="#7a2e2e" stroke-width="1.3" fill="none" stroke-linecap="round"/>
</g></svg>`;
}

const cache = new Map();
export function personaURL(name, opts) {
  const k = name + (opts?.bg || '');
  if (!cache.has(k)) cache.set(k, 'data:image/svg+xml;utf8,' + encodeURIComponent(personaSVG(name, opts)));
  return cache.get(k);
}

/** Procedural "photo" thumbnails for shared media (race shots, liveries, scenery). */
const SCENES = [
  ['#ff9a1a', '#ff5e3a'], ['#0f172a', '#38bdf8'], ['#fde68a', '#f472b6'], ['#14532d', '#a3e635'], ['#1e1b4b', '#a78bfa'],
  ['#fca5a5', '#fecaca'], ['#0e7490', '#67e8f9'], ['#7c2d12', '#fb923c'], ['#f1f5f9', '#cbd5e1'], ['#be185d', '#fb7185'], ['#111827', '#f59e0b'], ['#365314', '#fef08a'],
];
export function photoSVG(seed) {
  const r = seeded(hash('photo' + seed)), [a, b] = SCENES[Math.floor(r() * SCENES.length)], kind = Math.floor(r() * 4);
  let art = '';
  if (kind === 0) { // car side silhouette on track
    art = `<path d="M0 74h100v26H0z" fill="#00000040"/><path d="M14 66l10-12c4-4 10-6 18-6h14c8 0 14 3 20 8l10 4c4 1 6 4 6 8v4H14z" fill="${r() < 0.5 ? '#fff' : '#111'}"/><path d="M34 52h22l10 8H28z" fill="#9ad7ff" opacity=".8"/><circle cx="32" cy="72" r="8" fill="#111"/><circle cx="32" cy="72" r="3.5" fill="#bbb"/><circle cx="74" cy="72" r="8" fill="#111"/><circle cx="74" cy="72" r="3.5" fill="#bbb"/>`;
  } else if (kind === 1) { // mountains + sun
    art = `<circle cx="${30 + r() * 40}" cy="34" r="12" fill="#fff" opacity=".85"/><path d="M0 80l22-30 14 16 18-28 22 30 24-12v44H0z" fill="#00000055"/><path d="M0 90l30-16 30 10 40-14v30H0z" fill="#00000077"/>`;
  } else if (kind === 2) { // still life: bottle / plant
    art = `<rect x="${30 + r() * 20}" y="30" width="18" height="50" rx="7" fill="#fff" opacity=".9"/><rect x="${36 + r() * 20}" y="20" width="7" height="14" rx="2" fill="#fff" opacity=".7"/><ellipse cx="50" cy="82" rx="34" ry="5" fill="#00000030"/>`;
  } else { // neon track lines
    art = [...Array(6)].map((_, i) => `<path d="M${-10 + i * 8} 100 Q50 ${40 + i * 3} ${110 - i * 8} 100" stroke="#fff" stroke-opacity="${0.15 + i * 0.12}" stroke-width="2" fill="none"/>`).join('') + `<circle cx="50" cy="44" r="6" fill="#fff"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/>${art}</svg>`;
}
export function photoURL(seed) { const k = 'p' + seed; if (!cache.has(k)) cache.set(k, 'data:image/svg+xml;utf8,' + encodeURIComponent(photoSVG(seed))); return cache.get(k); }
