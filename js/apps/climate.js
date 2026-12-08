// Climate — dual-zone automatic climate control of the vehicle.
//   left / right   driver and passenger temperature dials (LO 16 °C … HI 30 °C, 0.5° steps): drag round
//                  the ring or tap the chevrons; current cabin air, seat heating / ventilation (3 levels),
//                  heated steering wheel, SYNC.
//   centre         OUR car in the engine's X-Ray Sensor shell (gfx/xray.js) with live airflow: particles
//                  leave the real vent positions (face / feet / windscreen) coloured by the air
//                  temperature, seats and wheel glow when heated (amber) or ventilated (blue), defrost
//                  grids light up. Drag to orbit.
//   bottom         blower (AUTO or 1–7), air distribution, AUTO, A/C, MAX A/C, recirculation, front and
//                  rear defrost, ECO.
// State: services/climate.js (Vehicle.s keeps the set points, so Control Centre + widget stay in sync).
// C++ port: ClimateScreen — TempDial ×2, XrayViewport + particle emitter, HVAC button strip.
import { OS } from '../core/os.js';
import { h, clamp } from '../core/util.js';
import { icon } from '../core/icons.js';
import { toast } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Settings } from '../core/store.js';
import { Climate, T_MIN, T_MAX } from '../services/climate.js';
import { XrayView } from '../gfx/xray.js';

const sv = (d, fill = false) => `<svg viewBox="0 0 24 24" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const WAVES = '<path d="M8 3.5c-1 1 1 2 0 3M12 3.5c-1 1 1 2 0 3M16 3.5c-1 1 1 2 0 3"/>';
const SEAT = '<path d="M7 20l1.2-6.6M8.2 13.4L6.5 6.3a1.6 1.6 0 0 1 3.1-.9l2 7.4h5.2a1.5 1.5 0 0 1 1.4 2l-1.6 4.8"/><path d="M8.6 17h8.6"/>';
const IC = {
  power: sv('<path d="M12 3v8"/><path d="M6.4 6.6a8 8 0 1 0 11.2 0"/>'),
  auto: sv('<circle cx="12" cy="12" r="9"/><path d="M8.6 16l3.4-8.4 3.4 8.4M9.8 13.3h4.4"/>'),
  ac: sv('<path d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6"/><path d="M9.5 4.2 12 6.5l2.5-2.3M9.5 19.8 12 17.5l2.5 2.3M3.6 10.5 6.8 9.3 6.1 6M20.4 13.5l-3.2 1.2.7 3.3M3.6 13.5l3.2 1.2-.7 3.3M20.4 10.5l-3.2-1.2.7-3.3"/>'),
  max: sv('<path d="M12 4v10M6.5 7l11 6M6.5 13l11-6"/><path d="M5 20h3.2M6.6 18.2V20M11 20h3M16 20h3"/>'),
  recirc: sv('<path d="M3.5 15.5l1.6-4.3a2 2 0 0 1 1.9-1.3h10a2 2 0 0 1 1.9 1.3l1.6 4.3v2.5h-17z"/><path d="M8.5 7.5a4.5 4.5 0 0 1 7.6-1.2M16.3 3.8l-.2 2.5-2.5-.2"/>'),
  defF: sv('<path d="M3.5 18.5 6 7.5h12l2.5 11z"/><path d="M9 16.5c-.8-1 .8-2 0-3s.8-2 0-3M12 16.5c-.8-1 .8-2 0-3s.8-2 0-3M15 16.5c-.8-1 .8-2 0-3s.8-2 0-3"/>'),
  defR: sv('<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="M7 10h10M7 14h10"/><path d="M9 21c-.6-.7.6-1.3 0-2M12 21c-.6-.7.6-1.3 0-2M15 21c-.6-.7.6-1.3 0-2"/>'),
  eco: sv('<path d="M5 19c0-8 5-13.5 15-14-.4 10-6 14.5-13 14.5"/><path d="M5 19c3.5-4.5 6.5-7 10-9"/>'),
  face: sv('<circle cx="15.5" cy="5" r="2.2"/><path d="M14 9.5l-1.6 6.3h5.2l1.6 4.7M3 9.5h7.5M7.5 6.5l3 3-3 3"/>'),
  feet: sv('<circle cx="15.5" cy="5" r="2.2"/><path d="M14 9.5l-1.6 6.3h5.2l1.6 4.7M3 17h6.5M6.5 14l3 3-3 3"/>'),
  screen: sv('<path d="M4 20 9 4"/><path d="M11 15c2.5-1 3.5-3 3-6M14 17c2.5-1 3.5-3 3-6M8.5 13.5c1.6-.6 2.5-2 2.2-4"/>'),
  seatHeat: sv(SEAT + WAVES.replace(/M8/g, 'M14').replace(/M12/g, 'M17.5').replace(/M16/g, 'M21')),
  seatVent: sv(SEAT + '<path d="M17.5 3v6M14.9 4.5l5.2 3M14.9 7.5l5.2-3"/>'),
  wheel: sv('<circle cx="12" cy="13.5" r="7.5"/><circle cx="12" cy="13.5" r="2"/><path d="M4.6 12.4h5.4M14 12.4h5.4M12 15.5V21"/><path d="M8.5 4.2c-.6-.7.6-1.3 0-2M12 4.2c-.6-.7.6-1.3 0-2M15.5 4.2c-.6-.7.6-1.3 0-2"/>'),
  fan: sv('<circle cx="12" cy="12" r="1.8"/><path d="M12 10.2C11 6 12.5 3.5 15 3.8c2.4.3 2.2 3.6-1.3 6.9M13.8 12.4c4.2-.6 6.5 1.2 6 3.6-.5 2.3-3.8 1.9-6.8-1.7M10.4 13c-3 3.1-5.9 3.3-6.8 1-.8-2.2 2-3.8 6.4-2.4"/>'),
  sync: sv('<path d="M4 9a8 8 0 0 1 14.2-3.2M20 15a8 8 0 0 1-14.2 3.2"/><path d="M18.6 2.6l-.3 3.4-3.4-.3M5.4 21.4l.3-3.4 3.4.3"/>'),
  up: sv('<path d="M6 15l6-6 6 6"/>'), down: sv('<path d="M6 9l6 6 6-6"/>'),
  minus: sv('<path d="M6 12h12"/>'), plus: sv('<path d="M12 6v12M6 12h12"/>'),
};

const isF = () => Settings.get('system.tempUnit') === 'F';
const fmtT = (c) => (isF() ? Math.round(c * 9 / 5 + 32) : (Math.round(c * 2) / 2).toFixed(1));
const setLabel = (c) => (c <= T_MIN ? 'LO' : c >= T_MAX ? 'HI' : fmtT(c));
/** Air temperature → colour (cold blue → neutral white → warm amber → hot red). */
function tempRGB(t) {
  const st = [[6, [0.12, 0.45, 1]], [14, [0.3, 0.75, 1]], [21, [0.82, 0.92, 1]], [28, [1, 0.62, 0.25]], [40, [1, 0.3, 0.16]]];
  if (t <= st[0][0]) return st[0][1]; if (t >= st[4][0]) return st[4][1];
  for (let i = 0; i < 4; i++) { const [a, ca] = st[i], [b, cb] = st[i + 1]; if (t <= b) { const k = (t - a) / (b - a); return ca.map((v, j) => v + (cb[j] - v) * k); } }
  return [1, 1, 1];
}
const css = (c, a = 1) => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`;

/* --------------------------------- temperature dial -------------------------------- */
// 270° ring of 57 ticks (one per 0.25 °C) coloured cold → hot, lit up to the set point; a thumb marks it.
function TempDial(zone) {
  const el = h('div.cl-dial'); const N = 56, A0 = 135, SPAN = 270;
  const val = () => Climate.setPoint(zone);
  const ang = (t) => A0 + ((t - T_MIN) / (T_MAX - T_MIN)) * SPAN;
  const P = (r, a) => [160 + Math.cos(a * Math.PI / 180) * r, 160 + Math.sin(a * Math.PI / 180) * r];
  function render() {
    const t = val(), on = Climate.s.power, a = ang(t);
    let ticks = '';
    for (let i = 0; i <= N; i++) {
      const tt = T_MIN + (i / N) * (T_MAX - T_MIN), aa = ang(tt), lit = on && tt <= t + 0.01, big = i % 8 === 0;
      const [x0, y0] = P(big ? 118 : 122, aa), [x1, y1] = P(142, aa);
      ticks += `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}" stroke="${css(tempRGB(tt + (tt - 21) * 0.6), lit ? 1 : 0.16)}" stroke-width="${big ? 4 : 3}" stroke-linecap="round"/>`;
    }
    const [tx, ty] = P(132, a), col = tempRGB(t + (t - 21) * 0.6);
    el.innerHTML = `<svg viewBox="0 0 320 320">
      <defs><radialGradient id="clDg${zone}" cx="50%" cy="38%"><stop offset="0" stop-color="#26272c"/><stop offset="1" stop-color="#121215"/></radialGradient>
      <filter id="clDf${zone}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter></defs>
      ${ticks}
      <circle cx="160" cy="160" r="100" fill="url(#clDg${zone})" stroke="rgba(255,255,255,.06)"/>
      ${on ? `<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="16" fill="${css(col, 0.7)}" filter="url(#clDf${zone})"/>` : ''}
      <circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="11" fill="${on ? '#fff' : '#55575e'}" stroke="${css(col, on ? 1 : 0)}" stroke-width="4"/>
      <text x="64" y="292" text-anchor="middle" class="cl-dl">LO</text><text x="256" y="292" text-anchor="middle" class="cl-dl">HI</text>
    </svg><div class="cl-dv${on ? '' : ' off'}"><b>${setLabel(t)}</b>${t > T_MIN && t < T_MAX ? `<small>°${isF() ? 'F' : 'C'}</small>` : ''}</div>`;
  }
  let drag = false;
  const fromPt = (e) => {
    const r = el.getBoundingClientRect(), x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
    let a = Math.atan2(y, x) * 180 / Math.PI; if (a < 90) a += 360;              // 135° … 405°
    a = clamp(a, A0, A0 + SPAN); Climate.setTemp(zone, T_MIN + ((a - A0) / SPAN) * (T_MAX - T_MIN));
  };
  el.addEventListener('pointerdown', (e) => { drag = true; try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } fromPt(e); Sound.tick(); });
  el.addEventListener('pointermove', (e) => { if (drag) fromPt(e); });
  const up = () => { drag = false; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  render();
  return { el, render };
}

/* ------------------------------------- airflow ------------------------------------- */
// Vent positions on our car (HMI metres: +x left, +y up, +z forward). The dash face sits at z ≈ 0.45.
const PATHS = {
  face: (s, c) => [[s * c, 0.76, 0.46], [s * c * 0.9, 0.86, 0.05], [s * 0.36, 0.98, -0.42]],
  feet: (s, c) => [[s * (0.2 + c * 0.4), 0.5, 0.38], [s * (0.24 + c * 0.3), 0.36, 0.2], [s * 0.36, 0.38, -0.18]],
  screen: (s, c) => [[s * c, 0.84, 0.56], [s * c * 1.05, 0.98, 0.62], [s * c * 0.95, 1.18, 0.3]],
};
const COLS = [0.14, 0.58];                 // centre and outer vent columns (|x|)
const bez = (p, t) => { const u = 1 - t; return [0, 1, 2].map((i) => u * u * p[0][i] + 2 * u * t * p[1][i] + t * t * p[2][i]); };
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function Airflow(view) {
  const P = []; const MAX = 640;
  for (let i = 0; i < MAX; i++) P.push({ t: rnd(), kind: ['face', 'feet', 'screen'][i % 3], side: i % 2 ? 1 : -1, col: COLS[(i >> 1) % 2], j: [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], sp: 0.7 + rnd() * 0.6 });
  return (dt, time) => {
    const C = Climate, buf = view.particles; let n = 0;
    const glow = (p, size, col, a) => { if (n >= view.pMax || a <= 0.004) return; buf.set([p[0], p[1], p[2], size, col[0], col[1], col[2], a], n * 8); n++; };
    const fan = C.fanLevel(), flow = C.flow(), on = C.s.power && fan > 0;
    const vt = [C.ventTemp(0), C.ventTemp(1)], vc = vt.map(tempRGB);
    const active = ['face', 'feet', 'screen'].filter((k) => flow[k]).length || 1;
    for (const q of P) {
      q.t += dt * q.sp * (0.18 + fan * 0.09);
      if (q.t > 1) { q.t -= 1; q.j = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]; }
      if (!on || !flow[q.kind]) continue;
      const z = q.side > 0 ? 0 : 1, path = PATHS[q.kind](q.side, q.col), p = bez(path, q.t);
      const spread = 0.04 + q.t * 0.16;
      p[0] += q.j[0] * spread; p[1] += q.j[1] * spread * 0.7; p[2] += q.j[2] * spread * 0.5;
      const fade = Math.sin(Math.PI * Math.min(1, q.t * 1.15)) * (0.32 + fan * 0.06) * (2.2 / (1 + active * 0.6));
      glow(p, 0.05 + q.t * 0.07, vc[z], fade);
    }
    // vents themselves
    if (on) for (const s of [1, -1]) { const z = s > 0 ? 0 : 1; for (const c of COLS) { if (flow.face) glow([s * c, 0.76, 0.46], 0.12, vc[z], 0.5); if (flow.screen) glow([s * c, 0.84, 0.56], 0.1, vc[z], 0.35); } if (flow.feet) glow([s * 0.4, 0.5, 0.38], 0.14, vc[z], 0.35); }
    // seats: heat (amber, pulsing) / ventilation (blue)
    const S = C.v;
    for (const [s, lvH, lvV] of [[1, S.seatHeatL, C.s.ventL], [-1, S.seatHeatR, C.s.ventR]]) {
      const lv = lvH || lvV; if (!lv) continue;
      const col = lvH ? [1, 0.45, 0.12] : [0.25, 0.65, 1], a = (0.18 + lv * 0.12) * (0.8 + 0.2 * Math.sin(time * 3 + s));
      for (let k = 0; k < 5; k++) { glow([s * 0.36 + (k - 2) * 0.07, 0.48, -0.3 + (k % 2) * 0.12], 0.2, col, a); glow([s * 0.36 + (k - 2) * 0.06, 0.62 + k * 0.06, -0.58 - k * 0.012], 0.18, col, a * 0.9); }
    }
    if (C.s.wheel) { const a = 0.2 + C.s.wheel * 0.12; for (let k = 0; k < 14; k++) { const th = (k / 14) * Math.PI * 2; glow([0.36 + Math.cos(th) * 0.165, 0.8 + Math.sin(th) * 0.15, 0.4 - Math.sin(th) * 0.07], 0.07, [1, 0.45, 0.12], a); } }
    // defrost grids
    if (C.s.defrostF && C.s.power) for (let k = 0; k < 18; k++) { const x = -0.68 + k * 0.08; glow([x, 0.87, 0.86], 0.07, [1, 0.5, 0.18], 0.16 + 0.06 * Math.sin(time * 4 + k)); }
    if (C.s.defrostR) for (let r = 0; r < 4; r++) for (let k = 0; k < 12; k++) glow([-0.55 + k * 0.1, 1.08 - r * 0.045, -0.72 - r * 0.07], 0.06, [1, 0.42, 0.14], 0.4);
    view.pCount = n;
  };
}

/* --------------------------------------- app --------------------------------------- */
OS.register({
  id: 'climate', name: 'Climate', category: 'Vehicle', version: '1.0.0', size: 9, rating: 4.8, dev: 'Frontier Motorsport', preinstalled: true,
  icon: { bg: ['#13202b', '#070b10'] },
  desc: 'Dual-zone automatic climate control: driver and passenger temperature, AUTO blower and air distribution, A/C and MAX A/C, recirculation, front and rear defrost, ECO, heated and ventilated seats and a heated steering wheel — with live airflow on an x-ray view of your car.',
  create(ctx) {
    const root = ctx.root; root.classList.add('cl');
    const C = Climate;

    // ---- centre: x-ray car with airflow
    const canvas = h('canvas.cl-stage');
    const view = new XrayView(canvas, { yaw: Math.PI - 0.55, pitch: 0.66, dist: 7.6, target: [0, 0.55, -0.05], fov: 0.6, zone: 'none', interactive: true, maxParticles: 1600, shiftY: 0.24 });
    if (view.ok) view.onFrame = Airflow(view);
    const status = h('div.cl-status');

    // ---- top bar
    const back = h('button.cl-ib', { html: icon('left'), 'aria-label': 'Back', onclick: () => OS.back() });
    const outside = h('div.cl-out');
    const power = h('button.cl-pw', { html: IC.power, onclick: () => { Sound.tick(); C.set('power', !C.s.power); } });
    const top = h('div.cl-top', back, h('div.cl-title', 'Climate'), h('div.cl-tr', outside, power));

    // ---- zone columns
    const zoneCol = (z) => {
      const dial = TempDial(z);
      const upB = h('button.cl-chev', { html: IC.up, onclick: () => { Sound.tick(); C.nudge(z, 0.5); } });
      const dnB = h('button.cl-chev', { html: IC.down, onclick: () => { Sound.tick(); C.nudge(z, -0.5); } });
      const cabin = h('div.cl-cabin');
      const heat = h('button.cl-sq', { onclick: () => { Sound.tick(); C.cycleSeat(z, 'heat'); } });
      const vent = h('button.cl-sq', { onclick: () => { Sound.tick(); C.cycleSeat(z, 'vent'); } });
      const extra = z === 0
        ? h('button.cl-sq', { onclick: () => { Sound.tick(); C.cycleWheel(); } })
        : h('button.cl-sq', { onclick: () => { Sound.tick(); C.setSync(!C.v.sync); } });
      const col = h('div.cl-zone', h('div.cl-zl', z ? 'PASSENGER' : 'DRIVER'), h('div.cl-dw', dial.el, h('div.cl-chevs', upB, dnB)), cabin, h('div.cl-sqs', heat, vent, extra));
      const lv = (n, cls) => `<i class="cl-lv ${cls}">${[1, 2, 3].map((k) => `<b class="${k <= n ? 'on' : ''}"></b>`).join('')}</i>`;
      col.upd = () => {
        dial.render();
        const t = C.cabin[z], sp = C.setPoint(z), d = sp - t;
        cabin.innerHTML = `<span>Cabin air</span><b>${fmtT(t)}°</b><em style="color:${css(tempRGB(C.ventTemp(z)))}">${!C.s.power ? 'off' : Math.abs(d) < 0.4 ? 'at set point' : d > 0 ? '▲ warming' : '▼ cooling'}</em>`;
        const hs = z ? C.v.seatHeatR : C.v.seatHeatL, vs = z ? C.s.ventR : C.s.ventL;
        heat.className = 'cl-sq' + (hs ? ' heat' : ''); heat.innerHTML = `${IC.seatHeat}<span>Seat heat</span>${lv(hs, 'h')}`;
        vent.className = 'cl-sq' + (vs ? ' cool' : ''); vent.innerHTML = `${IC.seatVent}<span>Seat vent</span>${lv(vs, 'c')}`;
        if (z === 0) { extra.className = 'cl-sq' + (C.s.wheel ? ' heat' : ''); extra.innerHTML = `${IC.wheel}<span>Wheel heat</span>${lv(C.s.wheel, 'h')}`; }
        else { extra.className = 'cl-sq' + (C.v.sync ? ' on' : ''); extra.innerHTML = `${IC.sync}<span>Sync</span><i class="cl-lv"><em>${C.v.sync ? 'ON' : 'OFF'}</em></i>`; }
      };
      return col;
    };
    const left = zoneCol(0), right = zoneCol(1);

    // ---- bottom strip: blower + distribution + modes
    const fanEl = h('div.cl-fan');
    fanEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-f]'); if (!b) return; Sound.tick();
      const f = b.dataset.f; if (f === '-') C.setFan(Math.max(1, Math.round(C.fanLevel()) - 1)); else if (f === '+') C.setFan(Math.round(C.fanLevel()) + 1); else C.setFan(+f);
    });
    const flowEl = h('div.cl-flow');
    flowEl.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) { Sound.tick(); C.toggleFlow(b.dataset.k); } });
    const MODES = [['auto', 'Auto', IC.auto], ['ac', 'A/C', IC.ac], ['maxAc', 'Max A/C', IC.max], ['recirc', 'Recirculate', IC.recirc], ['defrostF', 'Front defrost', IC.defF], ['defrostR', 'Rear defrost', IC.defR], ['eco', 'Eco', IC.eco]];
    const modes = h('div.cl-modes');
    const mbs = MODES.map(([k, l, ic]) => {
      const b = h('button.cl-mb', { html: ic, onclick: () => { Sound.tick(); const cur = k === 'ac' ? C.v.ac : C.s[k]; C.set(k, !cur); if (k === 'maxAc' && !cur) toast('Max A/C — full blower, recirculating'); } });
      modes.append(h('div.cl-mw', b, h('span', l))); return [k, b];
    });
    const bottom = h('div.cl-bottom', h('div.cl-blk', h('div.cl-bl', 'FAN'), fanEl), h('div.cl-blk', h('div.cl-bl', 'AIRFLOW'), flowEl), modes);

    const centre = h('div.cl-centre', status, h('div.grow'), bottom);
    root.append(canvas, h('div.cl-glow'), top, h('div.cl-body', left, centre, right));

    function upd() {
      const s = C.s, v = C.v, fan = C.fanLevel();
      root.classList.toggle('off', !s.power);
      power.classList.toggle('on', s.power);
      outside.innerHTML = `<span>Outside</span><b>${fmtT(v.outside)}°</b>`;
      left.upd(); right.upd();
      const avg = (C.cabin[0] + C.cabin[1]) / 2;
      status.innerHTML = `<b>${C.status()}</b><span>Cabin ${fmtT(avg)}° · set ${setLabel(v.cabinL)}${v.sync ? '' : ` / ${setLabel(v.cabinR)}`}${s.power ? ` · fan ${s.auto && !s.maxAc ? 'auto ' : ''}${Math.round(fan)}` : ''}</span>`;
      const fl = Math.round(fan);
      fanEl.innerHTML = `<button class="cl-fb" data-f="-">${IC.minus}</button><div class="cl-bars">${[1, 2, 3, 4, 5, 6, 7].map((k) => `<b data-f="${k}" class="${s.power && k <= fl ? 'on' : ''}" style="height:${14 + k * 5}px"></b>`).join('')}</div><button class="cl-fb" data-f="+">${IC.plus}</button><em class="${s.auto && s.power ? 'on' : ''}">${s.auto ? 'AUTO' : fl || 'OFF'}</em>`;
      const f = C.flow();
      flowEl.innerHTML = [['face', 'Face', IC.face], ['feet', 'Feet', IC.feet], ['screen', 'Screen', IC.screen]].map(([k, l, ic]) => `<button data-k="${k}" class="cl-fl${s.power && f[k] ? ' on' : ''}">${ic}<span>${l}</span></button>`).join('');
      for (const [k, b] of mbs) b.classList.toggle('on', !!(k === 'ac' ? v.ac && s.power : s[k] && (s.power || k === 'defrostR')));
      // page tint follows the air coming out of the vents
      const vc = tempRGB((C.ventTemp(0) + C.ventTemp(1)) / 2);
      root.style.setProperty('--clg', `${Math.round(vc[0] * 255)},${Math.round(vc[1] * 255)},${Math.round(vc[2] * 255)}`);
    }
    let acc = 0;
    ctx.own(C.on('change', upd));
    ctx.own(C.on('tick', () => { if (++acc % 2 === 0) upd(); }));
    upd();
    if (!view.ok) canvas.replaceWith(h('div.cl-nogl', '3D renderer unavailable on this display'));
    return {
      onDestroy: () => view.destroy(),
      onIntent: (it) => { if (it?.temp) C.setTemp(0, +it.temp); },
    };
  },
});
