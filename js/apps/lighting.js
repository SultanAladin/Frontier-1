// Lighting — the car's real lights, in the calm style of a smart-lamp app: one glowing fixture in the
// middle, a rotary knob under it and four round buttons along the bottom.
//   Headlights  a real headlamp unit: projector low beam with cut-off shield, LED / Matrix LED high
//               beam (glare-free segments when Auto high beam is on), LED light-guide DRL, sequential
//               indicator and front fog. The knob IS the dashboard light switch: 0 · AUTO · parking ·
//               low beam.
//   Exterior    the rear: full-width LED light bar, tail units with brake / reverse / sequential
//               indicators, third brake light, plate lamp and LED underglow. Knob = exterior LED
//               intensity.
//   Interior    our car from above (x-ray) with the RGB LED ambient strips (dash, doors, footwells,
//               console, starlight roof, seat backs), dome and reading lamps. Knob = brightness.
// The page background takes the colour and strength of whatever is lit, like light spilling into a
// dark room. All state lives in services/lighting.js (the 3D car follows it via SolidView emissive).
// C++ port: LightingScreen — hero = vector scene + bloom pass, Knob = RotaryControl with detents.
import { OS } from '../core/os.js';
import { h, clamp, hexToRgb, Loop } from '../core/util.js';
import { icon } from '../core/icons.js';
import { toast, dialog, contextMenu } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Wallet } from '../services/wallet.js';
import { Lighting, ZONES, EFFECTS, SETS, TECH, LAMPS, INT_COLORS, HEAD_MODES } from '../services/lighting.js';
import { carTop } from './sensorkit.js';
import { TOP, ensureTop } from '../gfx/cartop.js';

/* ------------------------------- glyphs (ISO 2575-style telltales) ------------------------------- */
const sv = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const DL = '<path d="M13 5.5c4.6 0 7.5 2.9 7.5 6.5s-2.9 6.5-7.5 6.5c-.9 0-1.5-.6-1.5-1.5V7c0-.9.6-1.5 1.5-1.5z"/>';
const G = {
  auto: sv('<circle cx="12" cy="12" r="9"/><path d="M8.6 16.2 12 7.6l3.4 8.6M9.9 13.1h4.2"/>'),
  interior: sv('<path d="M7 20.5h9.5"/><path d="M8.5 20.5 7 13.5V5.8C7 4.5 8 3.5 9.3 3.5S11.6 4.5 11.6 5.8v6.7h4.6c1 0 1.8.7 2 1.7l.8 6.3"/>'),
  exterior: sv('<path d="M3.5 16.5v-3.2c0-.8.4-1.5 1.1-1.9L7 7.8c.4-.6 1-.9 1.7-.9h6.6c.7 0 1.3.3 1.7.9l2.4 3.6c.7.4 1.1 1.1 1.1 1.9v3.2z"/><path d="M5.8 13.6h2.6M15.6 13.6h2.6" stroke-width="2.6"/><path d="M5.5 16.5v2.2M18.5 16.5v2.2"/>'),
  low: sv(DL + '<path d="M3 8.2l5.5 1.4M3 12l5.5 1.4M3 15.8l5.5 1.4"/>'),
  high: sv(DL + '<path d="M3 8.5h5.5M3 12h5.5M3 15.5h5.5"/>'),
  autohigh: sv(DL + '<path d="M3 8.5h5.5M3 12h5.5M3 15.5h5.5"/><path d="M14.2 14.8l1.7-5 1.7 5M14.8 13.3h2.2" stroke-width="1.4"/>'),
  drl: sv('<path d="M8 6.5h8a3.2 3.2 0 0 1 0 6.4H8a3.2 3.2 0 0 1 0-6.4z"/><path d="M7 16.5l-1.2 2.5M12 16.5v2.8M17 16.5l1.2 2.5"/>'),
  fog: sv(DL + '<path d="M3 8.2l5.5 1.4M3 12l5.5 1.4M3 15.8l5.5 1.4"/><path d="M6.3 4.5c-1.3 1.6 1.3 3.4 0 5s1.3 3.4 0 5 1.3 3.4 0 5"/>'),
  park: sv('<path d="M9.5 8.3a3.7 3.7 0 0 0 0 7.4M14.5 8.3a3.7 3.7 0 0 1 0 7.4"/><path d="M3 8.8l3 1.1M3 15.2l3-1.1M3 12h3M21 8.8l-3 1.1M21 15.2l-3-1.1M21 12h-3"/>'),
  brake: sv('<circle cx="12" cy="12" r="5.5"/><path d="M12 9.3v3.3M12 14.7v.1"/><path d="M5.2 6.5a8.5 8.5 0 0 0 0 11M18.8 6.5a8.5 8.5 0 0 1 0 11"/>'),
  reverse: sv('<path d="M9 6 5 10l4 4"/><path d="M5 10h9a5 5 0 0 1 0 10h-2.5"/>'),
  hazard: sv('<path d="M12 3.8 21 19.5H3z"/><path d="M12 8.8l4.4 7.6H7.6z"/>'),
  under: sv('<path d="M4 12.5v-2c0-.6.3-1.1.8-1.4L7 7.6c.4-.3.9-.4 1.3-.4h7.4c.5 0 .9.1 1.3.4l2.2 1.5c.5.3.8.8.8 1.4v2z"/><path d="M4 16.3h16M6.5 19.5h11" stroke-opacity=".6"/>'),
  welcome: sv('<path d="M12 4v3.5M5.6 6.6l2.5 2.5M18.4 6.6l-2.5 2.5M3.5 12.5h3M17.5 12.5h3"/><ellipse cx="12" cy="17.5" rx="6" ry="2"/>'),
  dome: sv('<path d="M4 9h16"/><path d="M6.5 9a5.5 5.5 0 0 0 11 0"/><path d="M12 17.2v2.6M7.2 16l-1.6 2.1M16.8 16l1.6 2.1"/>'),
  reading: sv('<circle cx="12" cy="5.5" r="2.5"/><path d="M10 7.9 5.5 20h13L14 7.9"/>'),
  strip: sv('<rect x="2.5" y="9" width="19" height="6" rx="3"/><circle cx="7" cy="12" r=".9" fill="currentColor"/><circle cx="12" cy="12" r=".9" fill="currentColor"/><circle cx="17" cy="12" r=".9" fill="currentColor"/>'),
};
/** Nest a 24×24 glyph inside an outer SVG at (x, y) with size s. */
const nest = (g, x, y, s) => g.replace('<svg ', `<svg x="${x}" y="${y}" width="${s}" height="${s}" `);

/* ----------------------------------------- naming ------------------------------------------- */
const CNAME = {
  '#fff3d6': '3200 K warm', '#ffffff': '5000 K white', '#e6f0ff': '6000 K cool', '#cfe0ff': '6500 K daylight', '#ffe08a': 'Selective yellow',
  '#9ec5ff': 'Ice blue', '#22d3ee': 'Cyan', '#ff6a1a': 'Orange', '#ffb020': 'Amber', '#3dffa8': 'Mint', '#ff2bd6': 'Magenta', '#8b5cf6': 'Violet',
  '#ff1a2a': 'Signal red', '#ff3d00': 'Deep orange-red', '#ff0055': 'Crimson', '#c4001a': 'Dark red', '#ffa21a': 'Amber', '#ff7a00': 'Orange', '#ffd000': 'Yellow',
  '#ffd9a8': '2700 K warm white', '#cfe2ff': 'Moonlight', '#2f7bff': 'Azure', '#ff2d46': 'Red',
};
const cname = (c) => CNAME[c] || c.toUpperCase();
const lampDef = (id) => LAMPS.find((l) => l.id === id);
const HEAD_LABEL = { off: 'OFF', auto: 'AUTO', park: 'PARKING LIGHTS', low: 'LOW BEAM' };
const avgHex = (cols) => {
  if (!cols.length) return '#ffffff';
  const a = [0, 0, 0]; for (const c of cols) { const r = hexToRgb(c); a[0] += r[0]; a[1] += r[1]; a[2] += r[2]; }
  return '#' + a.map((v) => Math.round(v / cols.length).toString(16).padStart(2, '0')).join('');
};

/* ------------------------------------------ knob --------------------------------------------- */
// Rotary control, 270° sweep. `detents` = [{label|glyph}] snaps to N positions (light switch).
function Knob({ detents = null, onInput, onChange }) {
  const el = h('div.lx-knob');
  const A0 = -135, A1 = 135;
  let v = 0, col = '#ffffff', drag = false, dets = detents;
  const P = (r, a) => [150 + r * Math.sin(a * Math.PI / 180), 150 - r * Math.cos(a * Math.PI / 180)];
  const arcD = (r, a0, a1) => {
    if (a1 - a0 < 0.5) return 'M0 0';
    const [x0, y0] = P(r, a0), [x1, y1] = P(r, a1);
    return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  };
  const render = () => {
    const a = A0 + (A1 - A0) * v;
    let marks = '';
    if (dets) {
      const n = dets.length - 1;
      dets.forEach((d, i) => {
        const aa = A0 + (A1 - A0) * (i / n), on = Math.round(v * n) === i;
        const [dx, dy] = P(112, aa), [lx, ly] = P(138, aa);
        marks += `<circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="2.6" fill="${on ? col : '#3a3a40'}"/>`;
        marks += d.glyph
          ? `<g class="lx-kl${on ? ' on' : ''}">${nest(d.glyph, (lx - 15).toFixed(1), (ly - 15).toFixed(1), 30)}</g>`
          : `<text class="lx-kl${on ? ' on' : ''}" x="${lx.toFixed(1)}" y="${(ly + 7).toFixed(1)}" text-anchor="middle">${d.label}</text>`;
      });
    }
    el.innerHTML = `<svg viewBox="0 0 300 300">
      <defs>
        <radialGradient id="lxKb" cx="50%" cy="30%" r="75%"><stop offset="0" stop-color="#36363c"/><stop offset=".55" stop-color="#1c1c20"/><stop offset="1" stop-color="#0f0f12"/></radialGradient>
        <filter id="lxKs" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
        <filter id="lxKg" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
      </defs>
      <path d="${arcD(100, A0, A1)}" fill="none" stroke="#26262b" stroke-width="3.5" stroke-linecap="round"/>
      <path d="${arcD(100, A0, a)}" fill="none" stroke="${col}" stroke-width="9" stroke-opacity=".45" stroke-linecap="round" filter="url(#lxKg)"/>
      <path d="${arcD(100, A0, a)}" fill="none" stroke="${col}" stroke-width="3.5" stroke-linecap="round"/>
      ${marks}
      <circle cx="150" cy="160" r="74" fill="#000" fill-opacity=".7" filter="url(#lxKs)"/>
      <circle cx="150" cy="150" r="72" fill="url(#lxKb)" stroke="#2e2e34" stroke-width="1.5"/>
      <circle cx="150" cy="150" r="63" fill="none" stroke="#ffffff" stroke-opacity=".05"/>
      <path d="M100 118a62 62 0 0 1 100 0" fill="none" stroke="#ffffff" stroke-opacity=".07" stroke-width="2"/>
      <g transform="rotate(${a.toFixed(1)} 150 150)"><line x1="150" y1="88" x2="150" y2="101" stroke="#ececef" stroke-width="3" stroke-linecap="round"/></g>
    </svg>`;
  };
  const upd = (e) => {
    const r = el.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    if (Math.hypot(dx, dy) < r.width * 0.06) return;
    let a = Math.atan2(dx, -dy) * 180 / Math.PI;
    if (a > A1 || a < A0) a = a > 0 ? A1 : A0;
    let nv = (a - A0) / (A1 - A0);
    if (dets) { const n = dets.length - 1; nv = Math.round(nv * n) / n; if (nv === v) return; Sound.tick(); }
    v = nv; render(); onInput && onInput(v);
  };
  el.addEventListener('pointerdown', (e) => { e.stopPropagation(); drag = true; try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } upd(e); });
  el.addEventListener('pointermove', (e) => { if (drag) upd(e); });
  const end = () => { if (!drag) return; drag = false; onChange && onChange(v); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  return {
    el,
    set(nv, c, d) { if (drag) return; v = clamp(nv, 0, 1); col = c || col; if (d !== undefined) dets = d; render(); },
    get dragging() { return drag; },
  };
}

/* ------------------------------------------ heroes ------------------------------------------- */
const BLOOM = `<filter id="lxB1" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="16"/></filter>
  <filter id="lxB2" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5"/></filter>
  <filter id="lxB3" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="34"/></filter>`;

/** Front headlamp unit (left-hand lamp seen from ahead; the outer edge is on the right). */
function heroHead() {
  const S = Lighting.s, e = S.ext, hd = Lighting.head();
  const lowC = e.low.color, highC = e.high.color, drlC = e.drl.color, fogC = e.fog.color, indC = e.indicator.color;
  const lowI = hd.low ? Math.min(1, 0.8 * TECH[e.low.tech].k) : 0, highI = hd.high ? 1 : 0, drlI = hd.drl, fogI = e.fog.on && S.headMode !== 'off' ? 1 : 0;
  const tech = e.high.tech, matrix = tech === 'matrix' || tech === 'laser';
  // high beam module: Matrix LED = 2×7 individually switched segments; masked ones = oncoming car
  let hi = '';
  if (matrix) {
    const mask = highI && S.autoHigh ? new Set([3, 4, 10, 11]) : new Set();
    for (let r = 0; r < 2; r++) for (let c = 0; c < 7; c++) {
      const i = r * 7 + c, x = 432 + c * 30, y = 196 + r * 30, on = highI && !mask.has(i);
      hi += `<rect x="${x}" y="${y}" width="22" height="22" rx="4" fill="${on ? highC : '#16181c'}" stroke="${on ? '#ffffff' : '#2a2d33'}" stroke-opacity="${on ? 0.7 : 1}" stroke-width="1.2"/>`;
      if (on) hi += `<rect x="${x + 6}" y="${y + 6}" width="10" height="10" rx="2" fill="#ffffff"/>`;
    }
    if (tech === 'laser') hi += `<circle cx="537" cy="222" r="9" fill="${highI ? '#7fb2ff' : '#141a26'}" stroke="#2f4f86" stroke-width="2"/>`;
  } else {
    hi = `<ellipse cx="537" cy="222" rx="104" ry="38" fill="url(#lxRefl)" stroke="#2c2f35" stroke-width="2"/>
      <ellipse cx="537" cy="222" rx="70" ry="25" fill="none" stroke="#ffffff" stroke-opacity=".07" stroke-width="2"/>
      <ellipse cx="537" cy="222" rx="38" ry="13" fill="none" stroke="#ffffff" stroke-opacity=".08" stroke-width="2"/>
      <rect x="523" y="214" width="28" height="16" rx="4" fill="${highI ? '#ffffff' : '#1d2025'}" stroke="${highI ? highC : '#33363c'}" stroke-width="2"/>`;
  }
  const seg = Array.from({ length: 10 }, (_, i) => `<rect class="lx-seq" style="animation-delay:${(i * 0.045).toFixed(3)}s" x="${222 + i * 44}" y="300" width="36" height="8" rx="4" fill="${S.hazard ? indC : '#24211c'}"/>`).join('');
  const segGlow = S.hazard ? `<rect class="lx-seq" x="222" y="296" width="432" height="16" rx="8" fill="${indC}" filter="url(#lxB2)" opacity=".8"/>` : '';
  const techLbl = { halogen: 'HALOGEN', xenon: 'XENON HID', led: 'LED', matrix: 'MATRIX LED', laser: 'LASER LIGHT' }[tech] || 'LED';
  const DRL = 'M132 170C250 130 560 112 756 136C770 178 744 252 690 290';
  return `<svg viewBox="0 0 860 420" class="lx-svg">
    <defs>${BLOOM}
      <linearGradient id="lxHous" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d1e22"/><stop offset="1" stop-color="#0a0a0c"/></linearGradient>
      <linearGradient id="lxChrome" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8a8e96"/><stop offset=".45" stop-color="#2b2d31"/><stop offset="1" stop-color="#5e6168"/></linearGradient>
      <linearGradient id="lxGlass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".13"/><stop offset=".35" stop-color="#ffffff" stop-opacity="0"/></linearGradient>
      <radialGradient id="lxLens" cx="42%" cy="40%" r="62%">${lowI
        ? `<stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="${lowC}"/><stop offset="1" stop-color="${lowC}" stop-opacity=".55"/>`
        : '<stop offset="0" stop-color="#2c3036"/><stop offset=".7" stop-color="#121418"/><stop offset="1" stop-color="#08090b"/>'}</radialGradient>
      <radialGradient id="lxRefl" cx="50%" cy="50%" r="55%"><stop offset="0" stop-color="${highI ? highC : '#2a2d33'}" stop-opacity="${highI ? 0.9 : 1}"/><stop offset="1" stop-color="#0d0e11"/></radialGradient>
      <radialGradient id="lxHalo" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${lowC}" stop-opacity=".55"/><stop offset="1" stop-color="${lowC}" stop-opacity="0"/></radialGradient>
    </defs>
    <ellipse cx="300" cy="222" rx="300" ry="150" fill="url(#lxHalo)" opacity="${(lowI * 0.9 + highI * 0.3).toFixed(2)}"/>
    <path d="M90 150C170 100 560 78 770 112C790 116 800 132 796 150C780 240 720 300 640 318L190 326C130 326 92 290 84 230C80 200 80 168 90 150Z" fill="url(#lxHous)" stroke="url(#lxChrome)" stroke-width="3"/>
    <path d="M110 160C190 120 560 100 760 128C772 132 778 142 776 154C760 232 708 288 636 304L196 310C146 310 112 280 104 230C101 205 102 175 110 160Z" fill="none" stroke="#ffffff" stroke-opacity=".05" stroke-width="1.5"/>
    <path d="${DRL}" fill="none" stroke="${drlI ? drlC : '#2c2e33'}" stroke-width="10" stroke-linecap="round"/>
    ${drlI ? `<path d="${DRL}" fill="none" stroke="${drlC}" stroke-width="28" stroke-linecap="round" opacity="${(0.65 * drlI).toFixed(2)}" filter="url(#lxB1)"/><path d="${DRL}" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="${(0.85 * drlI).toFixed(2)}"/>` : ''}
    <circle cx="285" cy="222" r="64" fill="#0b0c0e" stroke="url(#lxChrome)" stroke-width="7"/>
    ${lowI ? `<circle cx="285" cy="222" r="70" fill="${lowC}" opacity=".7" filter="url(#lxB1)"/>` : ''}
    <circle cx="285" cy="222" r="50" fill="url(#lxLens)"/>
    <path d="M238 229H282L291 221H332" fill="none" stroke="#000" stroke-opacity="${lowI ? 0.22 : 0.5}" stroke-width="2"/>
    <ellipse cx="268" cy="203" rx="20" ry="11" fill="#ffffff" opacity="${lowI ? 0.55 : 0.12}" transform="rotate(-25 268 203)"/>
    <rect x="418" y="182" width="238" height="80" rx="24" fill="#0c0d10" stroke="url(#lxChrome)" stroke-width="3"/>
    ${highI ? `<rect x="418" y="182" width="238" height="80" rx="24" fill="${highC}" opacity=".75" filter="url(#lxB1)"/>` : ''}
    ${hi}
    ${highI ? `<ellipse cx="537" cy="222" rx="360" ry="4" fill="#ffffff" opacity=".55" filter="url(#lxB2)"/>` : ''}
    ${segGlow}${seg}
    <path d="M160 132L262 118L196 332L122 320Z" fill="#ffffff" opacity=".028"/>
    <path d="M90 150C170 100 560 78 770 112C790 116 800 132 796 150C780 240 720 300 640 318L190 326C130 326 92 290 84 230C80 200 80 168 90 150Z" fill="url(#lxGlass)"/>
    <text x="700" y="380" text-anchor="end" class="lx-etch">${techLbl}</text>
    <rect x="196" y="352" width="190" height="48" rx="24" fill="#0b0c0e" stroke="#25272c" stroke-width="2"/>
    ${fogI ? `<circle cx="291" cy="376" r="30" fill="${fogC}" opacity=".8" filter="url(#lxB1)"/>` : ''}
    <circle cx="291" cy="376" r="17" fill="${fogI ? fogC : '#16181c'}" stroke="${fogI ? '#ffffff' : '#2c2f35'}" stroke-width="2"/>
    ${fogI ? '<circle cx="291" cy="376" r="7" fill="#ffffff"/>' : ''}
    <path d="M222 376h34M326 376h34" stroke="#25272c" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
}

/** Rear of the car: LED light bar, tail units, third brake light, plate lamp, underglow. */
function heroTail(test) {
  const S = Lighting.s, e = S.ext, hd = Lighting.head(), lvl = 0.35 + 0.65 * (S.extLevel ?? 0.8);
  const bC = e.brake.color, uC = e.under.color, iC = e.indicator.color, rC = e.reverse.color;
  const pos = hd.park ? lvl : 0, brk = !!test.brake, rev = !!test.reverse, und = e.under.on ? lvl : 0;
  const unitI = brk ? 1 : pos * 0.55;
  const UNIT = 'M78 150L300 146C306 146 308 152 304 158L290 196C288 200 284 202 278 202L96 206C84 206 76 198 76 188Z';
  const GUIDE = 'M300 153L104 157C94 157 89 162 89 170L89 188';
  const unit = (mir) => {
    const seq = Array.from({ length: 6 }, (_, i) => `<rect class="lx-seq" style="animation-delay:${(i * 0.06).toFixed(2)}s" x="${222 - i * 24}" y="190" width="18" height="6" rx="3" fill="${S.hazard ? iC : '#211d18'}"/>`).join('');
    return `<g${mir ? ' transform="translate(860 0) scale(-1 1)"' : ''}>
      ${unitI ? `<path d="${UNIT}" fill="${bC}" opacity="${(0.85 * unitI).toFixed(2)}" filter="url(#lxB1)"/>` : ''}
      <path d="${UNIT}" fill="${unitI ? bC : '#1a0b0d'}" fill-opacity="${unitI ? (0.25 + 0.75 * unitI).toFixed(2) : 1}" stroke="#2c2e33" stroke-width="2"/>
      <path d="${GUIDE}" fill="none" stroke="${pos || brk ? bC : '#3a1a1e'}" stroke-width="6" stroke-linecap="round"/>
      ${pos || brk ? `<path d="${GUIDE}" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="${brk ? 0.9 : (0.5 * lvl).toFixed(2)}"/><path d="${GUIDE}" fill="none" stroke="${bC}" stroke-width="18" stroke-linecap="round" opacity=".6" filter="url(#lxB2)"/>` : ''}
      ${rev ? `<rect x="236" y="166" width="50" height="18" rx="5" fill="${rC}" opacity=".9" filter="url(#lxB2)"/>` : ''}
      <rect x="240" y="168" width="42" height="14" rx="4" fill="${rev ? rC : '#1b1c1f'}" stroke="${rev ? '#ffffff' : '#2b2d31'}" stroke-width="1.5"/>
      ${S.hazard ? `<rect class="lx-seq" x="96" y="186" width="150" height="14" rx="7" fill="${iC}" filter="url(#lxB2)"/>` : ''}
      ${seq}
    </g>`;
  };
  return `<svg viewBox="0 0 860 420" class="lx-svg">
    <defs>${BLOOM}
      <linearGradient id="lxBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#191a1e"/><stop offset="1" stop-color="#0b0c0e"/></linearGradient>
      <linearGradient id="lxSw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <clipPath id="lxBar"><rect x="76" y="140" width="708" height="70"/></clipPath>
    </defs>
    ${und ? `<ellipse cx="430" cy="352" rx="380" ry="34" fill="${uC}" opacity="${(0.75 * und).toFixed(2)}" filter="url(#lxB3)"/><ellipse cx="430" cy="346" rx="300" ry="10" fill="${uC}" opacity="${(0.6 * und).toFixed(2)}" filter="url(#lxB2)"/>` : ''}
    <path d="M230 122C300 54 560 54 630 122Z" fill="#0a0b0d" stroke="#202227" stroke-width="2"/>
    <path d="M262 108C320 70 540 70 598 108" fill="none" stroke="#ffffff" stroke-opacity=".05" stroke-width="3"/>
    ${brk ? `<rect x="372" y="60" width="116" height="12" rx="6" fill="${bC}" filter="url(#lxB2)"/>` : ''}
    <rect x="380" y="63" width="100" height="6" rx="3" fill="${brk ? bC : '#2a1316'}"/>
    <path d="M70 128C200 112 660 112 790 128C806 130 812 142 810 158L800 262C796 290 770 304 740 306L120 306C90 304 64 290 60 262L50 158C48 142 54 130 70 128Z" fill="url(#lxBody)" stroke="#27292e" stroke-width="2"/>
    <path d="M72 136C200 121 660 121 788 136" fill="none" stroke="#ffffff" stroke-opacity=".06" stroke-width="2"/>
    ${pos || brk ? `<rect x="296" y="148" width="268" height="9" rx="4.5" fill="${bC}" opacity=".7" filter="url(#lxB2)"/>` : ''}
    <rect x="300" y="150" width="260" height="5" rx="2.5" fill="${pos || brk ? bC : '#2a1316'}" opacity="${pos || brk ? Math.max(brk ? 1 : 0, 0.4 + 0.6 * pos).toFixed(2) : 1}"/>
    ${unit(false)}${unit(true)}
    <g clip-path="url(#lxBar)"><rect class="lx-swp" x="-260" y="140" width="260" height="70" fill="url(#lxSw)"/></g>
    <text x="430" y="190" text-anchor="middle" class="lx-etch">FRONTIER</text>
    <rect x="356" y="216" width="148" height="48" rx="6" fill="#0d0e10" stroke="#2a2c30" stroke-width="2"/>
    <rect x="364" y="222" width="132" height="36" rx="4" fill="${hd.park ? '#e6e8ec' : '#4a4d54'}"/>
    <text x="430" y="247" text-anchor="middle" class="lx-plate">FRN · 01</text>
    ${hd.park ? '<rect x="380" y="214" width="100" height="4" rx="2" fill="#ffffff" opacity=".8" filter="url(#lxB2)"/>' : ''}
    <path d="M110 306L750 306L728 334L132 334Z" fill="#0b0c0e" stroke="#202226" stroke-width="2"/>
    <path d="M300 312v18M340 312v18M380 312v18M420 312v18M460 312v18M500 312v18M540 312v18" stroke="#1c1e22" stroke-width="3"/>
    <path d="M140 336L720 336" stroke="${und ? uC : '#1a1c20'}" stroke-width="3" stroke-linecap="round" opacity="${und ? 0.9 : 1}"/>
  </svg>`;
}

/** Cabin from above (our car's x-ray) with the RGB LED ambient strips, dome and reading lamps. */
function cabinGeo() {
  ensureTop();
  const B = TOP.box || { x0: 22, x1: 178, y0: 8, y1: 432 };
  const W = B.x1 - B.x0, L = B.y1 - B.y0, cx = (B.x0 + B.x1) / 2;
  const yF = TOP.wheels?.[0]?.y ?? B.y0 + 0.2 * L, yR = TOP.wheels?.[2]?.y ?? B.y0 + 0.79 * L;
  const c0 = yF + 0.1 * L, c1 = yR - 0.08 * L, cl = c1 - c0;
  return { B, W, L, cx, c0, c1, cl };
}
function heroCabin() {
  const S = Lighting.s, g = cabinGeo(), { W, cx, c0, cl } = g, f = (n) => n.toFixed(1);
  const zc = (id) => S.zones[id], live = (id) => S.on && zc(id).on;
  const doorX = [g.B.x0 + 0.13 * W, g.B.x1 - 0.13 * W];
  const seatY = c0 + 0.62 * cl;
  // [zone id, core path(s)]
  const P = {
    dash: [`M${f(cx - 0.31 * W)} ${f(c0 + 6)}Q${f(cx)} ${f(c0 - 10)} ${f(cx + 0.31 * W)} ${f(c0 + 6)}`],
    doors: doorX.map((x) => `M${f(x)} ${f(c0 + 0.12 * cl)}L${f(x)} ${f(c0 + 0.72 * cl)}`),
    foot: [-1, 1].map((s) => `M${f(cx + s * 0.08 * W)} ${f(c0 + 0.1 * cl)}L${f(cx + s * 0.27 * W)} ${f(c0 + 0.1 * cl)}`),
    console: [`M${f(cx)} ${f(c0 + 0.1 * cl)}L${f(cx)} ${f(c0 + 0.78 * cl)}`],
    roof: [], seats: [-1, 1].map((s) => `M${f(cx + s * 0.07 * W)} ${f(seatY)}Q${f(cx + s * 0.17 * W)} ${f(seatY + 9)} ${f(cx + s * 0.28 * W)} ${f(seatY)}`),
  };
  let zones = '';
  ZONES.forEach((z, i) => {
    const on = live(z.id), c = zc(z.id).color, k = S.brightness;
    let core = '';
    if (z.id === 'roof') {
      // fibre-optic starlight: seeded points over the roof liner
      let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      for (let n = 0; n < 26; n++) {
        const x = cx - 0.24 * W + rnd() * 0.48 * W, y = c0 + 0.2 * cl + rnd() * 0.42 * cl, r = 0.7 + rnd() * 1.1;
        core += `<circle cx="${f(x)}" cy="${f(y)}" r="${r.toFixed(2)}" fill="${on ? c : '#2c2f36'}" class="lx-star" style="animation-delay:-${(rnd() * 3).toFixed(2)}s"/>`;
      }
      zones += `<g data-z="${i}" opacity="${on ? f(0.45 + 0.55 * k) : 1}">${on ? `<rect x="${f(cx - 0.25 * W)}" y="${f(c0 + 0.18 * cl)}" width="${f(0.5 * W)}" height="${f(0.46 * cl)}" rx="10" fill="${c}" opacity=".18" filter="url(#lxB2)"/>` : ''}${core}</g>`;
      return;
    }
    for (const d of P[z.id]) {
      core += on
        ? `<path d="${d}" fill="none" stroke="${c}" stroke-width="9" stroke-linecap="round" opacity=".7" filter="url(#lxB2)"/><path d="${d}" fill="none" stroke="${c}" stroke-width="3.2" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity=".7"/>`
        : `<path d="${d}" fill="none" stroke="#2c2f36" stroke-width="2.4" stroke-linecap="round"/>`;
    }
    zones += `<g data-z="${i}" opacity="${on ? f(0.3 + 0.7 * k) : 1}">${core}</g>`;
  });
  const cab = Lighting.cabinRGB().map((v) => Math.round(v * 255)), cabHex = '#' + cab.map((v) => v.toString(16).padStart(2, '0')).join('');
  const domeY = c0 + 0.36 * cl, readY = c0 + 0.2 * cl;
  const lamp = (x, y, r, on, big) => `${on ? `<circle cx="${f(x)}" cy="${f(y)}" r="${big}" fill="#fff1d6" opacity=".55" filter="url(#lxB1)"/>` : ''}<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="${on ? '#fff6e6' : '#30333a'}" fill-opacity="${on ? 1 : 0.6}" stroke="${on ? '#ffffff' : '#565b65'}" stroke-width="1"/>`;
  const inner = `${S.on ? `<ellipse cx="${f(cx)}" cy="${f(c0 + 0.45 * cl)}" rx="${f(0.42 * W)}" ry="${f(0.6 * cl)}" fill="${cabHex}" opacity="${(0.32 * S.brightness).toFixed(2)}" filter="url(#lxB1)"/>` : ''}
    <g opacity=".15">${carTop({})}</g>
    ${carTop({ xray: true, stroke: '#8a93a3', tail: 0, tyres: ['#121418', '#121418', '#121418', '#121418'] })}
    ${zones}
    ${lamp(cx, domeY, 5, S.dome, 30)}
    ${lamp(cx - 0.11 * W, readY, 3.5, S.reading, 16)}${lamp(cx + 0.11 * W, readY, 3.5, S.reading, 16)}`;
  // car box (nose up) → rotated nose-right and scaled to the hero
  return `<svg viewBox="0 0 860 420" class="lx-svg"><defs>${BLOOM}</defs>
    <g transform="translate(46 36) scale(1.75) matrix(0 1 -1 0 440 0)">${inner}</g></svg>`;
}

/* ------------------------------------------- app --------------------------------------------- */
OS.register({
  id: 'lighting', name: 'Lighting', category: 'Vehicle', version: '2.0.0', size: 14, rating: 4.8, dev: 'Frontier Motorsport', preinstalled: true,
  icon: { bg: ['#1c1a17', '#0a0908'] },
  desc: 'Your car\u2019s real lights in one calm place: the headlight switch (0 · AUTO · parking · low beam), high beam and glare-free Matrix LED, DRL signature, fog and hazard lights, the rear LED light bar, brake and reverse test, underglow, and RGB LED ambient lighting for the cabin with scenes and effects.',
  create(ctx) {
    const root = ctx.root; root.classList.add('lx');
    const L = Lighting;
    let mode = 'head', sel = { head: 'low', ext: 'tail', int: 'ambient' }, rm = null, sweepT = 0;
    const test = { brake: false, reverse: false }, testT = {};

    const glow = h('div.lx-glow');
    const hero = h('div.lx-hero');
    const state = h('div.lx-state');
    const kval = h('div.lx-kval');
    const left = h('div.lx-side.lx-left');
    const right = h('div.lx-side.lx-right');
    const modes = h('div.lx-modes');

    const knob = Knob({
      onInput: (v) => {
        if (mode === 'head') { const m = HEAD_MODES[Math.round(v * 3)]; L.s.headMode = m; L.s.auto = m === 'auto'; L.save(); return; }
        if (mode === 'int') L.s.brightness = Math.max(0.05, v); else L.s.extLevel = Math.max(0.05, v);
        drawHero(); drawGlow(); drawKval();
      },
      onChange: () => { if (mode !== 'head') L.save(); },
    });
    const HEAD_DETENTS = [{ label: '0' }, { label: 'AUTO' }, { glyph: G.park }, { glyph: G.low }];

    /* ---- what is lit right now: page glow colour + strength, status line ---- */
    function lit() {
      const S = L.s, e = S.ext, hd = L.head();
      if (mode === 'head') {
        const c = hd.high ? e.high.color : hd.low ? e.low.color : hd.drl ? e.drl.color : '#ffffff';
        const i = hd.high ? 1 : hd.low ? 0.75 : hd.drl ? 0.32 : e.fog.on && S.headMode !== 'off' ? 0.25 : 0;
        const what = hd.high ? 'HIGH BEAM ON' : hd.low ? 'LOW BEAM ON' : hd.park ? 'PARKING LIGHTS' : hd.drl ? 'DAYTIME RUNNING LIGHTS' : 'ALL OFF';
        const sub = S.headMode === 'auto' ? `AUTO · ${L.isDark() ? 'DARK OUTSIDE' : 'DAYLIGHT'}` : HEAD_LABEL[S.headMode];
        return { c, i, text: `${sub}  ·  ${what}`, kc: hd.low || hd.drl ? c : '#8b8f97' };
      }
      if (mode === 'ext') {
        const lvl = S.extLevel ?? 0.8;
        if (test.brake) return { c: e.brake.color, i: 0.9, text: 'BRAKE LIGHT TEST', kc: e.brake.color };
        if (test.reverse) return { c: e.reverse.color, i: 0.6, text: 'REVERSE LIGHT TEST', kc: e.brake.color };
        if (e.under.on) return { c: e.under.color, i: 0.35 + 0.55 * lvl, text: `UNDERGLOW ${cname(e.under.color).toUpperCase()}  ·  ${hd.park ? 'TAIL LIGHTS ON' : 'TAIL LIGHTS OFF'}${S.hazard ? '  ·  HAZARD' : ''}`, kc: e.under.color };
        return { c: e.brake.color, i: hd.park ? 0.2 + 0.4 * lvl : S.hazard ? 0.25 : 0, text: `${hd.park ? 'LED LIGHT BAR ON' : 'TAIL LIGHTS OFF'}${S.hazard ? '  ·  HAZARD' : ''}`, kc: e.brake.color };
      }
      const on = ZONES.filter((z) => S.zones[z.id].on);
      const c = avgHex(on.map((z) => S.zones[z.id].color));
      const fx = EFFECTS.find((x) => x.id === S.fx)?.name || 'Static';
      return { c, i: S.on ? 0.2 + 0.7 * S.brightness : S.dome || S.reading ? 0.3 : 0, text: S.on ? `AMBIENT ${on.length}/${ZONES.length} ZONES  ·  ${fx.toUpperCase()}${S.dome ? '  ·  DOME' : ''}` : `AMBIENT OFF${S.dome ? '  ·  DOME ON' : ''}`, kc: c };
    }
    function drawGlow() {
      const l = lit(), [r, g, b] = hexToRgb(l.c);
      glow.style.setProperty('--g', `${r},${g},${b}`);
      glow.style.opacity = (0.15 + 0.85 * l.i).toFixed(2);
      glow.classList.toggle('dark', l.i < 0.05);
      state.textContent = l.text;
      return l;
    }
    function drawHero() {
      hero.innerHTML = mode === 'head' ? heroHead() : mode === 'ext' ? heroTail(test) : heroCabin();
      hero.classList.toggle('lx-hz', !!L.s.hazard);
      if (sweepT > performance.now()) hero.classList.add('lx-sweep');
    }
    function drawKval() {
      const S = L.s;
      if (mode === 'head') kval.innerHTML = `<b>${S.headMode === 'auto' ? 'AUTO' : S.headMode === 'off' ? 'OFF' : S.headMode === 'park' ? 'PARK' : 'LOW'}</b><span>Light switch</span>`;
      else if (mode === 'int') kval.innerHTML = `<b class="num">${Math.round(S.brightness * 100)}<small>%</small></b><span>Ambient brightness</span>`;
      else kval.innerHTML = `<b class="num">${Math.round((S.extLevel ?? 0.8) * 100)}<small>%</small></b><span>Exterior LED intensity</span>`;
    }
    function drawKnob() {
      const l = lit(), S = L.s;
      if (mode === 'head') knob.set(HEAD_MODES.indexOf(S.headMode) / 3, l.kc, HEAD_DETENTS);
      else knob.set(mode === 'int' ? S.brightness : (S.extLevel ?? 0.8), l.kc, null);
    }

    /* ---- left: the lights of this mode, each with a round switch ---- */
    function rows() {
      const S = L.s, e = S.ext, hd = L.head();
      const lamp = (id) => `${TECH[e[id].tech].name} · ${cname(e[id].color)}`;
      if (mode === 'head') return [
        { id: 'low', g: G.low, name: 'Low beam', sub: lamp('low'), on: hd.low, c: e.low.color, tap: () => { S.headMode = hd.low ? 'park' : 'low'; S.auto = false; L.save(); } },
        { id: 'high', g: G.high, name: 'High beam', sub: hd.low ? lamp('high') : 'Needs low beam', on: hd.high, c: e.high.color, tap: () => { if (!hd.low) { S.headMode = 'low'; S.auto = false; toast('Low beam switched on for high beam'); } S.highReq = !hd.high; L.save(); } },
        { id: 'autohigh', g: G.autohigh, name: 'Auto high beam', sub: ['matrix', 'laser'].includes(e.high.tech) ? 'Glare-free · masks oncoming cars' : 'Dips for oncoming cars', on: S.autoHigh, c: '#9ec5ff', tap: () => L.set('autoHigh', !S.autoHigh) },
        { id: 'drl', g: G.drl, name: 'Daytime running lights', sub: `${TECH[e.drl.tech].name} light guide · ${cname(e.drl.color)}`, on: e.drl.on, c: e.drl.color, tap: () => L.lamp('drl', { on: !e.drl.on }) },
        { id: 'fog', g: G.fog, name: 'Front fog lights', sub: lamp('fog'), on: e.fog.on && S.headMode !== 'off', c: e.fog.color, tap: () => { if (S.headMode === 'off') { S.headMode = 'park'; } L.lamp('fog', { on: !e.fog.on }); } },
      ];
      if (mode === 'ext') return [
        { id: 'tail', g: G.park, name: 'Tail & position lights', sub: `LED light bar · ${cname(e.brake.color)}`, on: hd.park, c: e.brake.color, tap: () => { S.headMode = hd.park ? 'off' : 'park'; S.auto = false; L.save(); } },
        { id: 'brake', g: G.brake, name: 'Brake lights', sub: 'Tap to test for 3 s', on: test.brake, c: e.brake.color, tap: () => runTest('brake') },
        { id: 'reverse', g: G.reverse, name: 'Reverse lights', sub: 'Tap to test for 3 s', on: test.reverse, c: e.reverse.color, tap: () => runTest('reverse') },
        { id: 'hazard', g: G.hazard, name: 'Hazard lights', sub: `Sequential ${TECH[e.indicator.tech].name} indicators`, on: S.hazard, c: e.indicator.color, tap: () => L.set('hazard', !S.hazard) },
        { id: 'under', g: G.under, name: 'Underglow', sub: lamp('under'), on: e.under.on, c: e.under.color, tap: () => L.lamp('under', { on: !e.under.on }) },
        { id: 'welcome', g: G.welcome, name: 'Welcome light show', sub: 'Light-bar sweep on unlock', on: S.welcome, c: '#ffffff', tap: () => { L.set('welcome', !S.welcome); if (S.welcome) sweep(); } },
      ];
      return [
        { id: 'ambient', g: G.strip, name: 'Ambient LED', sub: S.on ? `${ZONES.filter((z) => S.zones[z.id].on).length} of ${ZONES.length} zones · RGB` : 'Off', on: S.on, c: avgHex(ZONES.map((z) => S.zones[z.id].color)), tap: () => L.set('on', !S.on) },
        { id: 'dome', g: G.dome, name: 'Dome light', sub: 'Warm white LED', on: S.dome, c: '#fff1d6', tap: () => L.set('dome', !S.dome) },
        { id: 'reading', g: G.reading, name: 'Reading lights', sub: 'Front spot LEDs', on: S.reading, c: '#fff1d6', tap: () => L.set('reading', !S.reading) },
        ...ZONES.map((z) => ({ id: 'z:' + z.id, g: G.strip, name: z.name, sub: `RGB LED strip · ${cname(S.zones[z.id].color)}`, on: S.on && S.zones[z.id].on, c: S.zones[z.id].color, tap: () => { const was = S.on && S.zones[z.id].on; S.on = true; L.zone(z.id, { on: !was }); } })),
      ];
    }
    function drawLeft() {
      const title = { head: 'Headlights', ext: 'Exterior', int: 'Interior' }[mode];
      left.replaceChildren(h('div.lx-sh', title), ...rows().map((r) => {
        const btn = h('button.lx-rb' + (r.on ? '.on' : ''), { html: r.g, 'aria-label': r.name });
        btn.style.setProperty('--c', r.c);
        btn.onclick = (ev) => { ev.stopPropagation(); Sound.tap(); sel[mode] = r.id; r.tap(); };
        const row = h('div.lx-row' + (sel[mode] === r.id ? '.sel' : ''), btn, h('div.lx-rt', h('b', r.name), h('span', r.sub)), h('i.lx-dot' + (r.on ? '.on' : '')));
        row.querySelector('.lx-dot').style.setProperty('--c', r.c);
        row.onclick = () => { Sound.tick(); sel[mode] = r.id; drawLeft(); drawRight(); };
        return row;
      }));
    }

    /* ---- right: LED colour / technology / effects for the selected light ---- */
    const sw = (colors, cur, pick) => h('div.lx-sws', ...colors.map((c) => {
      const b = h('button.lx-swc' + (c === cur ? '.on' : ''), { title: cname(c) });
      b.style.setProperty('--c', c); b.onclick = () => { Sound.tick(); pick(c); };
      return b;
    }));
    function techChips(id) {
      const l = lampDef(id), cur = L.s.ext[id].tech;
      return h('div.lx-chips', ...l.techs.map((t) => {
        const own = L.ownsTech(t), T = TECH[t];
        const b = h('button.lx-chip' + (t === cur ? '.on' : '') + (own ? '' : '.lock'), { html: `${own ? '' : icon('lock')}<span>${T.name}</span>${own ? '' : `<small>${T.price} CR</small>`}` });
        b.onclick = async () => {
          Sound.tick();
          if (!own) {
            const r = await dialog({ title: `${T.name} lamps`, body: `${T.desc}. Unlock for <b>${T.price} CR</b>? You have ${Math.floor(Wallet.balance('CR'))} CR.`, buttons: [{ id: 'c', label: 'Cancel' }, { id: 'b', label: `Buy · ${T.price} CR`, primary: true }] });
            if (r !== 'b') return;
            if (!L.buyTech(t)) { Sound.error(); return toast('Not enough Credits — top up in Wallet'); }
            Sound.success(); toast(`${T.name} unlocked`);
          }
          L.lamp(id, { tech: t });
        };
        return b;
      }));
    }
    const sec = (t, ...kids) => h('div.lx-sec', h('div.lx-sh', t), ...kids);
    function lampPanel(id, title, colourTitle, note) {
      const l = lampDef(id), e = L.s.ext[id];
      return [h('div.lx-ph', h('b', title), h('span', `${TECH[e.tech].name} · ${TECH[e.tech].desc}`)),
        sec(colourTitle, sw(l.colors, e.color, (c) => L.lamp(id, { color: c })), h('div.lx-cn', cname(e.color))),
        sec('Lamp technology', techChips(id)),
        ...(note ? [h('div.lx-note', note)] : [])];
    }
    function drawRight() {
      const S = L.s, s = sel[mode];
      let kids = [];
      if (mode === 'head') {
        if (s === 'autohigh') kids = [h('div.lx-ph', h('b', 'Auto high beam'), h('span', 'Camera-controlled high beam')),
          h('div.lx-note', ['matrix', 'laser'].includes(S.ext.high.tech)
            ? 'Matrix LED splits the high beam into 14 segments. With Auto high beam on, the camera switches off only the segments that would dazzle oncoming drivers, so the rest of the road stays lit.'
            : 'Dips to low beam when the camera sees oncoming headlights or tail lights ahead. Upgrade the high beam to Matrix LED for glare-free segments that stay on around other cars.'),
          sec('High beam technology', techChips('high'))];
        else if (s === 'high') kids = lampPanel('high', 'High beam', 'Colour temperature');
        else if (s === 'drl') kids = lampPanel('drl', 'Daytime running lights', 'LED signature colour', 'The light guide doubles as the parking light and dims to 60 % when the low beam is on.');
        else if (s === 'fog') kids = lampPanel('fog', 'Front fog lights', 'Colour', 'Fog lights work with the parking lights or low beam.');
        else kids = lampPanel('low', 'Low beam', 'Colour temperature', 'Projector beam with a sharp cut-off line. In AUTO it turns on below the light-sensor threshold and in tunnels.');
      } else if (mode === 'ext') {
        if (s === 'reverse') kids = lampPanel('reverse', 'Reverse lights', 'Colour');
        else if (s === 'hazard') kids = lampPanel('indicator', 'Hazard & indicators', 'Colour', 'Sequential LED segments sweep outwards, as on the real car.');
        else if (s === 'under') kids = lampPanel('under', 'Underglow', 'LED colour', 'Underglow is for shows and parking — it switches off above 30 km/h.');
        else if (s === 'welcome') {
          const play = h('button.btn', { html: `${G.welcome}<span>Play light show</span>` }); play.onclick = () => { Sound.tap(); sweep(); };
          kids = [h('div.lx-ph', h('b', 'Welcome light show'), h('span', 'Unlock & lock animation')), h('div.lx-note', 'When you unlock, the rear light bar sweeps across the car and the tail units, DRL and underglow fade up together. Locking plays it in reverse.'), play];
        } else kids = lampPanel('brake', s === 'brake' ? 'Brake lights' : 'Tail & position lights', 'LED colour', 'The light bar, tail units and third brake light share one LED colour.');
      } else {
        const zid = s.startsWith('z:') ? s.slice(2) : null;
        const target = zid ? ZONES.find((z) => z.id === zid).name : 'All zones';
        const cur = zid ? S.zones[zid].color : S.zones[ZONES[0].id].color;
        const pick = (c) => {
          if (zid && !S.sync) L.zone(zid, { color: c, on: true });
          else { for (const z of ZONES) S.zones[z.id].color = c; S.set = null; L.save(); }
        };
        const syncB = h('button.lx-chip' + (S.sync ? '.on' : ''), { html: '<span>Same colour everywhere</span>' });
        syncB.onclick = () => { Sound.tick(); L.set('sync', !S.sync); };
        const fx = h('div.lx-chips', ...EFFECTS.map((x) => { const b = h('button.lx-chip' + (S.fx === x.id ? '.on' : ''), { html: `<span>${x.name}</span>` }); b.onclick = () => { Sound.tick(); L.set('fx', x.id); }; return b; }));
        const scenes = h('div.lx-scenes', ...SETS.map((st) => {
          const own = L.ownsSet(st.id);
          const b = h('button.lx-scene' + (S.set === st.id ? '.on' : ''), { html: `<i style="background:linear-gradient(90deg,${st.colors.slice(0, 3).join(',')})"></i><span><b>${st.name}</b>${own ? '' : `<small>${icon('lock')}${st.price} CR</small>`}</span>` });
          b.onclick = async () => {
            Sound.tick();
            if (!own) {
              const r = await dialog({ title: st.name, body: `${st.desc}<br>Unlock this lighting scene for <b>${st.price} CR</b>?`, buttons: [{ id: 'c', label: 'Cancel' }, { id: 'b', label: `Buy · ${st.price} CR`, primary: true }] });
              if (r !== 'b') return;
              if (!L.buySet(st.id)) { Sound.error(); return toast('Not enough Credits — top up in Wallet'); }
              Sound.success();
            }
            L.applySet(st.id); toast(`${st.name} applied`);
          };
          return b;
        }));
        kids = [h('div.lx-ph', h('b', 'RGB LED'), h('span', `Colour for ${S.sync ? 'all zones' : target.toLowerCase()}`)),
          sec('LED colour', sw(INT_COLORS, cur, pick), h('div.lx-cn', cname(cur)), syncB),
          sec('Effect', fx),
          sec('Scenes', scenes)];
      }
      right.replaceChildren(...kids);
    }

    /* ---- bottom: Auto + the three areas, round buttons like a lamp remote ---- */
    function drawModes() {
      const S = L.s;
      const mb = (id, g, label, on, tap) => {
        const b = h('button.lx-mb' + (on ? (id === 'auto' ? '.tog' : '.on') : ''), { html: g, 'aria-label': label });
        b.onclick = () => { Sound.tap(); tap(); };
        return h('div.lx-mw', b, h('span', label));
      };
      modes.replaceChildren(
        mb('auto', G.auto, 'Auto', S.auto && S.headMode === 'auto', () => {
          const on = !(S.auto && S.headMode === 'auto');
          S.auto = on; if (on) { S.headMode = 'auto'; S.autoHigh = true; } else if (S.headMode === 'auto') S.headMode = 'low';
          L.save(); toast(on ? 'Auto lights on — headlights follow the light sensor' : 'Auto lights off');
        }),
        mb('int', G.interior, 'Interior', mode === 'int', () => setMode('int')),
        mb('ext', G.exterior, 'Exterior', mode === 'ext', () => setMode('ext')),
        mb('head', G.low, 'Headlights', mode === 'head', () => setMode('head')),
      );
    }

    function runTest(k) {
      clearTimeout(testT[k]); test[k] = !test[k];
      if (k === 'brake') L.s.ext.brake.on = test.brake;
      if (k === 'reverse') L.s.ext.reverse.on = test.reverse;
      L.save();
      if (test[k]) testT[k] = setTimeout(() => { test[k] = false; L.s.ext[k].on = false; L.save(); }, 3000);
    }
    function sweep() {
      if (mode !== 'ext') setMode('ext');
      sweepT = performance.now() + 2200;
      hero.classList.remove('lx-sweep'); void hero.offsetWidth; hero.classList.add('lx-sweep');
      setTimeout(() => hero.classList.remove('lx-sweep'), 2300);
    }
    function setMode(m) { mode = m; root.dataset.mode = m; refresh(); }
    function refresh() { drawHero(); drawGlow(); drawKnob(); drawKval(); drawLeft(); drawRight(); drawModes(); }

    // live interior effects (breathe, colour flow, engine pulse, starlight)
    const frame = (dt, t) => {
      if (mode !== 'int' || !L.s.on || L.s.fx === 'static') return;
      const ts = t / 1000;
      hero.querySelectorAll('[data-z]').forEach((g) => { const i = +g.dataset.z; g.setAttribute('opacity', (Math.max(0.12, L.s.brightness) * L.fxLevel(i, ts)).toFixed(3)); });
    };
    const start = () => { if (!rm) rm = Loop.add(frame); };
    const stop = () => { Loop.remove(rm); rm = null; };

    const more = h('button.lx-ib', { html: icon('more'), 'aria-label': 'More' });
    more.onclick = () => contextMenu(1520, 120, [
      { label: 'Play welcome light show', icon: 'light', action: sweep },
      { label: 'Reset lighting', icon: 'refresh', danger: true, action: async () => {
        if (await dialog({ title: 'Reset lighting?', body: 'Headlights go back to AUTO and the cabin to warm white. Purchased technologies and scenes stay unlocked.', buttons: [{ id: 'c', label: 'Cancel' }, { id: 'r', label: 'Reset', danger: true }] }) !== 'r') return;
        Object.assign(L.s, { headMode: 'auto', auto: true, highReq: false, autoHigh: true, hazard: false, extLevel: 0.8, dome: false, reading: false, on: true, brightness: 0.75, fx: 'static', sync: true });
        L.applySet('stock'); toast('Lighting reset');
      } },
    ]);
    const back = h('button.lx-ib', { html: icon('left'), 'aria-label': 'Back' });
    back.onclick = () => OS.back();

    root.append(glow,
      h('div.lx-top', back, h('div.lx-title', 'Lighting'), more),
      h('div.lx-body', left, h('div.lx-center', hero, state, h('div.lx-kw', knob.el, kval), modes), right));
    ctx.own(L.on('change', () => { if (!knob.dragging || mode === 'head') refresh(); }));
    setMode('head');
    return {
      onResume: start, onPause: stop,
      onDestroy: () => { stop(); for (const k in testT) clearTimeout(testT[k]); },
      onIntent: (it) => { if (it?.mode && ['head', 'ext', 'int'].includes(it.mode)) setMode(it.mode); },
    };
  },
});
