// Lighting — the car's real lights, in the calm style of a smart-lamp app: the lit car in the middle,
// a rotary knob under it and four round buttons along the bottom. The car is a live 3D scene
// (gfx/lightstage.js): our vehicle mesh with 3D lamp hardware, light cones and ground pools.
//   Headlights  front three-quarter: projector low beam, LED / Matrix LED high beam (glare-free cells
//               when Auto high beam is on), LED light-guide DRL, sequential indicators, fog lamps.
//               The knob IS the dashboard light switch: 0 · AUTO · parking · low beam.
//   Exterior    rear three-quarter: LED light bar, tail light guides, brake / reverse test, sequential
//               indicators, third brake light, plate lamp, LED underglow. Knob = exterior LED intensity.
//   Interior    looking down through the glass: RGB LED strips (dash, doors, footwells, console, seat
//               backs), starlight roof, dome and reading lamps. Knob = ambient brightness.
// The page background takes the colour and strength of whatever is lit, like light spilling into a
// dark room. All state lives in services/lighting.js (the 3D car follows it via SolidView emissive).
// C++ port: LightingScreen — hero = LightStage (engine renderer + bloom), Knob = RotaryControl.
import { OS } from '../core/os.js';
import { h, clamp, hexToRgb } from '../core/util.js';
import { icon } from '../core/icons.js';
import { toast, dialog, contextMenu } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Wallet } from '../services/wallet.js';
import { Lighting, ZONES, EFFECTS, SETS, TECH, LAMPS, INT_COLORS, HEAD_MODES } from '../services/lighting.js';
import { LightStage } from '../gfx/lightstage.js';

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

/* ------------------------------------------- app --------------------------------------------- */
OS.register({
  id: 'lighting', name: 'Lighting', category: 'Vehicle', version: '2.1.0', size: 14, rating: 4.8, dev: 'Frontier Motorsport', preinstalled: true,
  icon: { bg: ['#1c1a17', '#0a0908'] },
  desc: 'Your car\u2019s real lights in one calm place: the headlight switch (0 · AUTO · parking · low beam), high beam and glare-free Matrix LED, DRL signature, fog and hazard lights, the rear LED light bar, brake and reverse test, underglow, and RGB LED ambient lighting for the cabin with scenes and effects.',
  create(ctx) {
    const root = ctx.root; root.classList.add('lx');
    const L = Lighting;
    let mode = 'head', sel = { head: 'low', ext: 'tail', int: 'ambient' }, rm = null;
    const test = { brake: false, reverse: false }, testT = {};

    const glow = h('div.lx-glow');
    const hero = h('div.lx-hero');
    const canvas = h('canvas.lx-stage');
    let stage = null;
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
      glow.style.opacity = (0.06 + 0.4 * l.i).toFixed(2);
      glow.classList.toggle('dark', l.i < 0.05);
      state.textContent = l.text;
      return l;
    }
    function drawHero() {
      if (stage?.ok) { stage.setMode(mode); stage.test = test; }
      else hero.replaceChildren(h('div.lx-nogl', '3D renderer unavailable on this display'));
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
      stage?.playSweep();
    }
    function setMode(m) { mode = m; root.dataset.mode = m; refresh(); }
    function refresh() { drawHero(); drawGlow(); drawKnob(); drawKval(); drawLeft(); drawRight(); drawModes(); }

    // the 3D stage renders itself from the Lighting service every frame (effects, hazards, sweep)
    const start = () => { if (!rm) rm = true; };
    const stop = () => { rm = null; };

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

    root.append(canvas, glow,
      h('div.lx-top', back, h('div.lx-title', 'Lighting'), more),
      h('div.lx-body', left, h('div.lx-center', hero, state, h('div.lx-kw', knob.el, kval), modes), right));
    ctx.own(L.on('change', () => { if (!knob.dragging || mode === 'head') refresh(); }));
    stage = new LightStage(canvas);
    setMode('head');
    return {
      onResume: start, onPause: stop,
      onDestroy: () => { stop(); stage?.destroy(); for (const k in testT) clearTimeout(testT[k]); },
      onIntent: (it) => { if (it?.mode && ['head', 'ext', 'int'].includes(it.mode)) setMode(it.mode); },
    };
  },
});
