// Sensor-app drawing kit: zone colours, SVG arc/sector helpers, the shared top-view car line art and
// small DOM helpers. Pure functions — C++ port: SensorDrawKit (path builders).
import { h } from '../core/util.js';

/* ======================= shared drawing helpers ======================= */
export const ZC = ['#ff2d3a', '#ff6a1a', '#ffb020', '#e9edf2', '#3a3e47']; // zone colours: stop, close, caution, far, idle
export const ZN = ['STOP', 'CLOSE', 'CAUTION', 'CLEAR', 'CLEAR'];
const rad = (d) => d * Math.PI / 180;
export const pt = (cx, cy, r, a) => [cx + Math.cos(rad(a)) * r, cy + Math.sin(rad(a)) * r];
/** Annular sector path (angles in degrees, SVG orientation). */
export function sector(cx, cy, r0, r1, a0, a1) {
  const [x0, y0] = pt(cx, cy, r1, a0), [x1, y1] = pt(cx, cy, r1, a1), [x2, y2] = pt(cx, cy, r0, a1), [x3, y3] = pt(cx, cy, r0, a0);
  const lg = Math.abs(a1 - a0) > 180 ? 1 : 0;
  return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r1} ${r1} 0 ${lg} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}A${r0} ${r0} 0 ${lg} 0 ${x3.toFixed(1)} ${y3.toFixed(1)}Z`;
}
export function arc(cx, cy, r, a0, a1) {
  const [x0, y0] = pt(cx, cy, r, a0), [x1, y1] = pt(cx, cy, r, a1);
  return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 > a0 ? 1 : 0} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}

/** Top-view car line art in a 200×440 box (nose up). Used by every section for consistency. */
export function carTop(o = {}) {
  const st = o.stroke || '#e9edf2', sw = o.sw || 2.2, xr = o.xray;
  const tf = o.tyres || ['#16181d', '#16181d', '#16181d', '#16181d'];
  const wa = o.wheels || { f: 0, r: 0 };
  const W = [[26, 95, wa.f], [174, 95, wa.f], [26, 345, wa.r], [174, 345, wa.r]];
  const wheel = ([x, y, a], i) => `<g transform="rotate(${a.toFixed(1)} ${x} ${y})"><rect x="${x - 12}" y="${y - 32}" width="24" height="64" rx="7" fill="${tf[i]}" stroke="${o.tyreStroke?.[i] || (xr ? st : '#000')}" stroke-width="${xr ? 1.6 : 1}" ${o.tyreGlow?.[i] ? `filter="url(#snGlow)"` : ''}/>${xr ? `<path d="M${x - 12} ${y - 14}h24M${x - 12} ${y}h24M${x - 12} ${y + 14}h24" stroke="${st}" stroke-opacity=".3" stroke-width="1"/>` : ''}</g>`;
  const body = 'M100,10 C128,10 156,14 166,30 C174,44 176,62 177,80 L180,128 C181,150 178,170 177,190 L177,300 C178,320 181,338 180,360 L178,398 C176,418 164,430 140,432 L60,432 C36,430 24,418 22,398 L20,360 C19,338 22,320 23,300 L23,190 C22,170 19,150 20,128 L23,80 C24,62 26,44 34,30 C44,14 72,10 100,10 Z';
  const fill = o.fill || (xr ? 'rgba(46,140,255,.08)' : '#0b0c0f');
  return `<g class="sn-car">
    ${xr ? W.map(wheel).join('') : ''}
    ${!xr ? W.map(wheel).join('') : ''}
    <path d="${body}" fill="${fill}" stroke="${st}" stroke-width="${sw}" stroke-linejoin="round"/>
    ${o.hood ? `<path d="M34,30 C44,14 72,10 100,10 C128,10 156,14 166,30 C174,44 176,62 177,80 L178,140 L22,140 L23,80 C24,62 26,44 34,30Z" fill="${o.hood}" fill-opacity=".28" stroke="${o.hood}" stroke-width="2"/>` : ''}
    ${o.trunk ? `<path d="M22,384 L178,384 L178,398 C176,418 164,430 140,432 L60,432 C36,430 24,418 22,398Z" fill="${o.trunk}" fill-opacity=".3" stroke="${o.trunk}" stroke-width="2"/>` : ''}
    <path d="M60,42 C70,90 72,118 70,140 M140,42 C130,90 128,118 130,140" fill="none" stroke="${st}" stroke-opacity=".35" stroke-width="1.4"/>
    <path d="M44,150 C70,136 130,136 156,150 L146,206 C118,198 82,198 54,206 Z" fill="${xr ? 'rgba(46,140,255,.12)' : '#15171c'}" stroke="${st}" stroke-width="${sw * 0.8}" stroke-linejoin="round"/>
    <path d="M54,212 C82,204 118,204 146,212 L146,318 C118,324 82,324 54,318 Z" fill="${xr ? 'rgba(46,140,255,.05)' : '#0e1013'}" stroke="${st}" stroke-opacity=".55" stroke-width="${sw * 0.6}"/>
    <path d="M54,326 C82,332 118,332 146,326 L156,372 C128,384 72,384 44,372 Z" fill="${xr ? 'rgba(46,140,255,.12)' : '#15171c'}" stroke="${st}" stroke-width="${sw * 0.8}" stroke-linejoin="round"/>
    <path d="M40,158 L47,322 M160,158 L153,322" stroke="${st}" stroke-opacity=".45" stroke-width="1.4"/>
    <path d="M22,168 L6,176 L8,190 L24,186 Z M178,168 L194,176 L192,190 L176,186 Z" fill="${fill}" stroke="${st}" stroke-width="${sw * 0.8}" stroke-linejoin="round"/>
    <path d="M30,42 C40,26 60,20 74,22 L70,33 C56,34 42,40 34,52 Z M170,42 C160,26 140,20 126,22 L130,33 C144,34 158,40 166,52 Z" fill="${o.lamps || st}" fill-opacity="${o.lamps ? 0.9 : 0.25}" stroke="${st}" stroke-width="1"/>
    <path d="M26,398 C40,418 66,425 84,424 L84,415 C64,415 42,409 30,394 Z M174,398 C160,418 134,425 116,424 L116,415 C136,415 158,409 170,394 Z" fill="#ff2d3a" fill-opacity="${o.tail ?? 0.55}"/>
    ${xr ? `<path d="M60,150V330M100,140V340M140,150V330M30,240H170M30,280H170" stroke="${st}" stroke-opacity=".08" stroke-width="1"/><rect x="74" y="60" width="52" height="62" rx="8" fill="none" stroke="${st}" stroke-opacity=".25"/><rect x="62" y="226" width="30" height="40" rx="8" fill="none" stroke="${st}" stroke-opacity=".22"/><rect x="108" y="226" width="30" height="40" rx="8" fill="none" stroke="${st}" stroke-opacity=".22"/><rect x="62" y="282" width="76" height="30" rx="8" fill="none" stroke="${st}" stroke-opacity=".22"/>` : ''}
  </g>`;
}
export const DEFS = `<defs>
  <filter id="snGlow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <filter id="snSoft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="10"/></filter>
  <pattern id="snHatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="9" height="9" fill="rgba(255,45,58,.12)"/><path d="M0 0V9" stroke="#ff2d3a" stroke-width="3.2" stroke-opacity=".7"/></pattern>
  <radialGradient id="snFloor" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#1b1e24"/><stop offset="1" stop-color="#1b1e24" stop-opacity="0"/></radialGradient>
</defs>`;
export const card = (title, ...kids) => h('div.sn-card', title ? h('div.sn-ct', title) : null, ...kids);
export const stat = (k, v, u = '', cls = '') => `<div class="sn-stat ${cls}"><span>${k}</span><b class="num">${v}<small>${u}</small></b></div>`;
export const compassPt = (deg) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((deg % 360) + 360) % 360 / 45) % 8];

