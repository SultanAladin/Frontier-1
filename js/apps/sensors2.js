// Sensors app — Off-road, Tyres, Chassis, Environment and Diagnostics sections.
// Each section returns { stage, side, update(), frame?(dt), destroy?() } like the ones in sensors.js.
import { h, esc, clamp } from '../core/util.js';
import { icon } from '../core/icons.js';
import { Seg, SliderRow, toast } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Vehicle } from '../core/vehicle.js';
import { Sensors, INVENTORY } from '../services/sensors.js';
import { Settings } from '../core/store.js';

// active-state highlight follows the user's accent (neutral by default since v1.8.3)
const ACC = () => Settings.get('display.accent') || '#e8eaed';
import { ZC, pt, sector, arc, carTop, carSide, DEFS, card, stat, compassPt } from './sensorkit.js';
import { XrayLayer } from '../gfx/xray.js';
import { ensureTop, topExtent } from '../gfx/cartop.js';

/** Live X-Ray Sensor shader (engine workbench port) behind a 2D view's x-ray car, or null without WebGL2. */
const xrayLayer = (host, zone) => (ensureTop() ? new XrayLayer(host, { zone, ...topExtent() }) : null);

const setH = (el, s) => { if (el._h !== s) { el._h = s; el.innerHTML = s; } };
const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
const sgn = (v, d = 0) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d);

/* ======================= Off-road ======================= */
// Audi off-road cluster: steer arc + 25/50/75/100 cm rings with hatched obstacle zones, roll & pitch
// inclinometers with limit ticks, compass tape; Hummer widgets: drift-angle G-meter, altitude tape.
const REAR_SIL = `<path d="M18 74 L20 42 Q22 27 36 23 L84 23 Q98 27 100 42 L102 74 Z" fill="#e9edf2" fill-opacity=".9"/><path d="M30 31 H90 L95 47 H25 Z" fill="#0b0c0f"/><rect x="12" y="66" width="18" height="26" rx="4" fill="#e9edf2"/><rect x="90" y="66" width="18" height="26" rx="4" fill="#e9edf2"/><rect x="36" y="56" width="48" height="8" rx="2" fill="#0b0c0f"/><path d="M60 23V8" stroke="#e9edf2" stroke-width="1.5"/><rect x="24" y="52" width="12" height="5" fill="#ff2d3a"/><rect x="84" y="52" width="12" height="5" fill="#ff2d3a"/>`;
const SIDE_SIL = `<path d="M6 66 L8 48 Q10 41 20 39 L40 26 Q46 22 56 22 L102 22 Q110 22 113 30 L116 48 L117 66 Z" fill="#e9edf2" fill-opacity=".9"/><path d="M44 29 L56 26 H74 V40 H34 Z M78 26 H100 Q106 26 108 32 L110 40 H78 Z" fill="#0b0c0f"/><circle cx="30" cy="68" r="12" fill="#0b0c0f" stroke="#e9edf2" stroke-width="4"/><circle cx="96" cy="68" r="12" fill="#0b0c0f" stroke="#e9edf2" stroke-width="4"/><path d="M80 22V7" stroke="#e9edf2" stroke-width="1.5"/>`;

function incl(kind, deg, limit) {
  const tilt = Math.abs(deg) > (kind === 'roll' ? 15 : 20);
  const ticks = []; for (let a = -60; a <= 60; a += 6) { const big = a % 30 === 0; const [x0, y0] = pt(150, 128, 112, 180 + a), [x1, y1] = pt(150, 128, big ? 98 : 104, 180 + a), [x2, y2] = pt(150, 128, 112, a), [x3, y3] = pt(150, 128, big ? 98 : 104, a); ticks.push(`<path d="M${x0} ${y0}L${x1} ${y1}M${x2} ${y2}L${x3} ${y3}" stroke="#fff" stroke-opacity="${big ? 0.5 : 0.2}" stroke-width="${big ? 2 : 1}"/>`); }
  const lim = [180 - limit, 180 + limit, -limit, limit].map((a) => { const [x0, y0] = pt(150, 128, 120, a), [x1, y1] = pt(150, 128, 92, a); return `<path d="M${x0} ${y0}L${x1} ${y1}" stroke="#ff2d3a" stroke-width="3"/>`; }).join('');
  const segs = [-1, 1].map((sd) => [0, 1, 2, 3, 4, 5].map((k) => `<path d="${sector(150, 128, 116, 128, (sd < 0 ? 180 : 0) - 54 + k * 18 + 1.5, (sd < 0 ? 180 : 0) - 54 + k * 18 + 16.5)}" fill="#fff" fill-opacity=".08"/>`).join('')).join('');
  const r = clamp(deg, -45, 45);
  const [hx0, hy0] = pt(150, 128, 120, 180 + r), [hx1, hy1] = pt(150, 128, 120, r);
  return `<svg viewBox="0 0 300 250">
    ${segs}${ticks.join('')}${lim}
    <path d="M${hx0.toFixed(1)} ${hy0.toFixed(1)}L${hx1.toFixed(1)} ${hy1.toFixed(1)}" stroke="#ff2d3a" stroke-width="1.6"/>
    <path d="M${hx0.toFixed(1)} ${hy0.toFixed(1)}L${hx1.toFixed(1)} ${hy1.toFixed(1)}L${hx1.toFixed(1)} 250L${hx0.toFixed(1)} 250Z" fill="#fff" fill-opacity=".05"/>
    <g transform="translate(150 128) rotate(${r.toFixed(1)}) translate(-60 -${kind === 'roll' ? 70 : 62})">${kind === 'roll' ? REAR_SIL : SIDE_SIL}</g>
    <text x="22" y="232" class="sn-ilbl">${kind === 'roll' ? 'ROLL' : 'PITCH'}</text>
    <text x="278" y="232" text-anchor="end" class="sn-ival${tilt ? ' tilt' : ''}">${sgn(deg)}°</text>
    ${tilt ? `<text x="150" y="232" text-anchor="middle" class="sn-tilt">*TILT*</text>` : ''}
  </svg>`;
}

export function offroad() {
  const S = Sensors;
  const rings = h('div.sn-rings'), inR = h('div.sn-incl'), inP = h('div.sn-incl'), tape = h('div.sn-tape');
  const stage = h('div.sn-off', rings, h('div.sn-incls', inR, inP), tape);
  const gm = h('div.sn-gm'), alt = h('div.sn-alt'), gps = h('div.sn-gps');
  const side = h('div.sn-side', card('Drift angle · G-meter', gm), card('Altitude', alt), card('Position', gps));
  const cmR = (cm) => 108 + cm * 2.3; // 25 cm → 165 px … 100 cm → 338 px
  function update() {
    // ---- steer arc + rings ----
    const st = S.steer, sa = clamp(st, -35, 35) / 35 * 50;
    const cx = 380, cy = 470;
    const ticks = []; for (let a = -50; a <= 50; a += 2.5) { const big = a % 12.5 === 0; const [x0, y0] = pt(cx, cy, 372, -90 + a), [x1, y1] = pt(cx, cy, big ? 352 : 362, -90 + a); ticks.push(`<path d="M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}" stroke="#fff" stroke-opacity="${big ? 0.55 : 0.22}" stroke-width="${big ? 2 : 1}"/>`); }
    const fill = Math.abs(sa) > 0.5 ? `<path d="${sector(cx, cy, 352, 376, -90 + Math.min(0, sa), -90 + Math.max(0, sa))}" fill="#ff2d3a" fill-opacity=".85"/>` : '';
    const [nx, ny] = pt(cx, cy, 380, -90 + sa), [nx2, ny2] = pt(cx, cy, 240, -90 + sa);
    // projected path of the front wheels
    const bend = st * 4.2;
    const path = [-62, 62].map((ox) => `<path d="M${cx + ox} ${cy - 40} Q${cx + ox + bend * 0.4} ${cy - 210} ${cx + ox + bend} ${cy - 330}" fill="none" stroke="#ff2d3a" stroke-opacity=".55" stroke-width="2.5" stroke-dasharray="10 8"/>`).join('');
    // obstacle zones from front ultrasonic sensors
    const angs = [-162, -130, -102, -78, -50, -18];
    const obs = [0, 1, 2, 3, 4, 5].map((i) => { const cm = S.us[i]; if (cm == null || cm > 100 || !S.parkActive) return ''; const r0 = cmR(cm) - 10; return `<path d="${sector(cx, cy, r0, r0 + 62, angs[i] - 13, angs[i] + 13)}" fill="url(#snHatch)" stroke="#ff2d3a" stroke-width="1.6" stroke-dasharray="5 4"/>`; }).join('');
    const ringsSvg = [25, 50, 75, 100].map((cm, k) => `<circle cx="${cx}" cy="${cy}" r="${cmR(cm)}" fill="none" stroke="#fff" stroke-opacity="${0.16 - k * 0.025}" stroke-width="${k ? 14 : 2}" ${k ? '' : 'stroke-dasharray="6 6"'}/><text x="${cx}" y="${cy - cmR(cm) + 4}" text-anchor="middle" class="sn-rl">${cm}cm</text>`).join('');
    rings.innerHTML = `<svg viewBox="0 0 760 520">${DEFS}
      <clipPath id="snOffClip"><rect width="760" height="520"/></clipPath>
      <g clip-path="url(#snOffClip)">
      ${ringsSvg}${obs}${path}
      <path d="${arc(cx, cy, 376, -140, -40)}" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="1"/>
      ${ticks.join('')}${fill}
      <path d="M${nx2.toFixed(1)} ${ny2.toFixed(1)}L${nx.toFixed(1)} ${ny.toFixed(1)}" stroke="#ff2d3a" stroke-width="3"/>
      <g transform="translate(${cx - 115} ${cy - 92}) scale(1.15)">${carTop({ wheels: { f: clamp(st, -35, 35) * 0.9, r: 0 }, stroke: '#d9dee6', fill: '#1a1c21', lamps: '#fff' })}</g>
      </g>
      <text x="${cx - 18}" y="58" text-anchor="end" class="sn-steerl">Steer</text><text x="${cx - 6}" y="60" class="sn-steerv">${Math.round(Math.abs(st))}°${st > 0.5 ? ' R' : st < -0.5 ? ' L' : ''}</text>
      <circle cx="680" cy="80" r="40" fill="#fff" stroke="#e1252f" stroke-width="9"/><text x="680" y="94" text-anchor="middle" class="sn-limit">${S.scenario === 'highway' ? 120 : S.scenario === 'city' ? 30 : 40}</text>
    </svg>`;
    inR.innerHTML = incl('roll', S.roll, 35);
    inP.innerHTML = incl('pitch', S.pitch, 30);
    // ---- compass tape ----
    const hd = S.heading; const tk = [];
    for (let d = Math.ceil((hd - 64) / 5) * 5; d <= hd + 64; d += 5) {
      const x = 500 + (d - hd) * 7.2, n = ((d % 360) + 360) % 360, big = n % 30 === 0;
      tk.push(`<path d="M${x.toFixed(1)} ${big ? 30 : 38}V54" stroke="#fff" stroke-opacity="${big ? 0.7 : 0.3}" stroke-width="${big ? 2 : 1}"/>`);
      if (big) tk.push(`<text x="${x.toFixed(1)}" y="22" text-anchor="middle" class="sn-tk${n % 90 === 0 ? ' card' : ''}">${n % 90 === 0 ? ['N', 'E', 'S', 'W'][n / 90] : n}</text>`);
    }
    tape.innerHTML = `<svg viewBox="0 0 1000 66"><defs><linearGradient id="snTapeF" x1="0" x2="1"><stop offset="0" stop-color="#000"/><stop offset=".15" stop-color="#fff"/><stop offset=".85" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><mask id="snTapeM"><rect width="1000" height="66" fill="url(#snTapeF)"/></mask></defs>
      <g mask="url(#snTapeM)">${tk.join('')}<path d="M40 54H960" stroke="#fff" stroke-opacity=".2"/></g>
      <rect x="494" y="44" width="12" height="12" fill="#ff2d3a"/></svg><div class="sn-hdg"><b class="num">${Math.round(hd)}°</b> ${compassPt(hd)}</div>`;
    // ---- G-meter ----
    const gx = clamp(S.gLat, -1, 1) * 92, gy = clamp(-S.gLong, -1, 1) * 92, gTot = Math.hypot(S.gLat, S.gLong);
    const da = clamp(S.drift, 0, 30) / 30 * 50;
    gm.innerHTML = `<svg viewBox="-30 0 380 250">
      ${[30, 60, 92].map((r) => `<circle cx="160" cy="120" r="${r}" fill="none" stroke="#fff" stroke-opacity="${r === 92 ? 0.25 : 0.1}"/>`).join('')}
      <path d="M60 120H260M160 20V220" stroke="#fff" stroke-opacity=".12"/>
      ${[...Array(24)].map((_, i) => { const [x0, y0] = pt(160, 120, 92, i * 15), [x1, y1] = pt(160, 120, 86, i * 15); return `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}" stroke="#ff8a1a" stroke-opacity=".5"/>`; }).join('')}
      <path d="${arc(160, 120, 104, 90 - 50, 90 + 50)}" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="8"/>
      <path d="${arc(160, 120, 104, 90 - da / 2 - 1, 90 + da / 2 + 1)}" fill="none" stroke="#ff8a1a" stroke-width="8"/>
      <circle cx="${(160 + gx).toFixed(1)}" cy="${(120 + gy).toFixed(1)}" r="9" fill="none" stroke="#ff8a1a" stroke-width="2.5"/><circle cx="${(160 + gx).toFixed(1)}" cy="${(120 + gy).toFixed(1)}" r="3.5" fill="#ff8a1a"/>
      <text x="-22" y="26" class="sn-gml">[${gTot.toFixed(1)}<tspan class="u">g</tspan>]</text><text x="-22" y="44" class="sn-gms">G-FORCE</text>
      <text x="342" y="104" text-anchor="end" class="sn-gms">MAX DRIFT</text><text x="342" y="128" text-anchor="end" class="sn-gml">[${Math.round(S.maxDrift)}°]</text>
      <text x="160" y="246" text-anchor="middle" class="sn-gms">DRIFT ANGLE ${Math.round(S.drift)}°</text>
    </svg>`;
    // ---- altitude tape ----
    const a = S.alt, step = a > 500 ? 50 : 5; const at = [];
    for (let v = Math.floor((a - step * 4) / step) * step; v <= a + step * 4; v += step) { const y = 100 - (v - a) / step * 20; at.push(`<path d="M${v % (step * 2) === 0 ? 20 : 30} ${y.toFixed(1)}H44" stroke="#fff" stroke-opacity=".4"/>${v % (step * 2) === 0 ? `<text x="52" y="${(y + 4).toFixed(1)}" class="sn-atl">${v.toLocaleString()}</text>` : ''}`); }
    alt.innerHTML = `<svg viewBox="0 25 320 150"><defs><linearGradient id="snAltF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset=".2" stop-color="#fff"/><stop offset=".8" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><mask id="snAltM"><rect width="320" height="200" fill="url(#snAltF)"/></mask></defs>
      <g mask="url(#snAltM)">${at.join('')}</g>
      <path d="M4 100l12-7v14z" fill="#ff8a1a"/>
      <rect x="120" y="76" width="186" height="48" rx="6" fill="#0b0c0f" stroke="#ff8a1a" stroke-width="1.5"/>
      <text x="294" y="111" text-anchor="end" class="sn-altv">${Math.round(a).toLocaleString()}<tspan class="u"> m</tspan></text>
      <text x="306" y="160" text-anchor="end" class="sn-gms">${Math.round(a * 3.281).toLocaleString()} FT · ${S.baro.toFixed(1)} kPa</text>
    </svg>`;
    const c = S.coords;
    gps.innerHTML = stat('Latitude', `N ${c.lat.toFixed(5)}`) + stat('Longitude', `E ${c.lon.toFixed(5)}`) + stat('Heading', `${Math.round(S.heading)}° ${compassPt(S.heading)}`) + stat('Speed', Math.round(S.speed), ' km/h');
  }
  return { stage, side, update };
}

/* ======================= Tyres ======================= */
const TC = { ok: '#2e8cff', low: '#ff8a1a', crit: '#ff2d3a', hot: '#ffb020' };
const TN = { ok: 'OK', low: 'Low', crit: 'Very low', hot: 'Hot' };
export function tyres() {
  const S = Sensors; let sel = 0;
  const svg = h('div.sn-svg.sn-tyres');
  const stage = h('div.sn-tyrestage', svg);
  const xr = xrayLayer(svg, 'wheels');
  svg.addEventListener('pointerdown', (e) => { const g = e.target.closest('[data-t]'); if (g) { sel = +g.dataset.t; Sound.tick(); update(); } });
  const detail = h('div.sn-tdet');
  const units = Seg([{ id: 'psi', label: 'PSI' }, { id: 'kpa', label: 'kPa' }, { id: 'bar', label: 'bar' }], S.prefs.units, (v) => { S.setPref('units', v); update(); });
  const tp = Vehicle.config.tires.pressure;
  const fr = SliderRow('Front target', { min: 0.8, max: 3, step: 0.05, value: tp[0], onInput: (v) => { tp[0] = tp[1] = v; Vehicle.saveConfig(); } }, (v) => `${v.toFixed(2)} bar · ${Math.round(v * 14.5)} PSI`);
  const rr = SliderRow('Rear target', { min: 0.8, max: 3, step: 0.05, value: tp[2], onInput: (v) => { tp[2] = tp[3] = v; Vehicle.saveConfig(); } }, (v) => `${v.toFixed(2)} bar · ${Math.round(v * 14.5)} PSI`);
  const preset = (name, f, r) => h('button.btn.sm', { onclick: () => { tp[0] = tp[1] = f; tp[2] = tp[3] = r; Vehicle.saveConfig(); fr.set(f); rr.set(r); Sound.tick(); toast(`Target pressures: ${name}`); } }, name);
  const side = h('div.sn-side', card(null, detail),
    card('Target pressure', fr, rr, h('div.sn-presets', preset('Road', 2.25, 2.05), preset('Track', 1.9, 1.8), preset('Trail · air down', 1.2, 1.2))),
    card('Units', units));
  const POS = [[150, 175, 'end'], [850, 175, 'start'], [150, 575, 'end'], [850, 575, 'start']];
  function update() {
    const T = S.tyres(), u = S.unitLabel();
    const call = (t, i) => {
      const [x, y, an] = POS[i], c = TC[t.state], L = an === 'end';
      const bx = L ? x - 4 : x + 4;
      return `<g data-t="${i}" class="sn-tap">
        <rect x="${L ? x - 200 : x - 10}" y="${y - 80}" width="210" height="150" fill="transparent"/>
        <path d="M${L ? x - 170 : x + 170} ${y - 50}h${L ? -12 : 12}v86h${L ? 12 : -12}" fill="none" stroke="${c}" stroke-width="2" opacity=".7"/>
        <text x="${bx}" y="${y + 6}" text-anchor="${an}" class="sn-tp" fill="${c}">${S.fmtP(t.bar)}</text>
        <text x="${bx}" y="${y + 32}" text-anchor="${an}" class="sn-tu">${u} · target ${S.fmtP(t.target)}</text>
        <text x="${bx}" y="${y - 44}" text-anchor="${an}" class="sn-tpos">${t.pos} · ${TN[t.state].toUpperCase()}</text>
        <text x="${bx}" y="${y + 56}" text-anchor="${an}" class="sn-tu">${Math.round(t.temp)} °C · tread ${t.tread} mm</text>
      </g>`;
    };
    const wheelsHit = [[26, 95], [174, 95], [26, 345], [174, 345]].map(([x, y], i) => `<rect data-t="${i}" class="sn-tap" x="${x - 26}" y="${y - 46}" width="52" height="92" fill="transparent"/>`).join('');
    svg.innerHTML = `<svg viewBox="0 0 1000 760">${DEFS}
      <ellipse cx="500" cy="380" rx="330" ry="360" fill="url(#snFloor)"/>
      <g transform="translate(360 72) scale(1.4)">
        ${carTop({ xray: true, stroke: '#9fb6d6', tyres: T.map((t) => TC[t.state] + 'cc'), tyreStroke: T.map((t, i) => (i === sel ? '#fff' : TC[t.state])), tyreGlow: T.map((t) => t.state !== 'ok') })}
        ${(() => { const [x, y] = [[26, 95], [174, 95], [26, 345], [174, 345]][sel]; return `<rect x="${x - 20}" y="${y - 40}" width="40" height="80" rx="11" fill="none" stroke="#fff" stroke-width="1.5" stroke-dasharray="4 4"/>`; })()}
        ${wheelsHit}
      </g>
      ${T.map(call).join('')}
      <path d="M160 175H330M840 175H670M160 575H330M840 575H670" stroke="#fff" stroke-opacity=".12" stroke-dasharray="3 5"/>
    </svg>`;
    // selected tyre detail with a ring gauge (Hummer "35" ring)
    const t = T[sel], c = TC[t.state], frac = clamp(t.bar / (t.target * 1.3), 0, 1), tf = clamp(t.target / (t.target * 1.3), 0, 1);
    const advice = { ok: 'Pressure and temperature are within range.', low: `About ${Math.round((1 - t.bar / t.target) * 100)}% below target — top up at the next stop.`, crit: `${Math.round((1 - t.bar / t.target) * 100)}% below target. Reduce speed and check for a puncture.`, hot: 'Running hot — ease off to let the tyre cool.' }[t.state];
    detail.innerHTML = `<div class="sn-tdh"><svg viewBox="0 0 160 160"><circle cx="80" cy="80" r="64" fill="none" stroke="#24272e" stroke-width="12"/>
      <path d="${arc(80, 80, 64, -225, -225 + frac * 270)}" fill="none" stroke="${c}" stroke-width="12" stroke-linecap="round"/>
      ${(() => { const [x0, y0] = pt(80, 80, 52, -225 + tf * 270), [x1, y1] = pt(80, 80, 76, -225 + tf * 270); return `<path d="M${x0} ${y0}L${x1} ${y1}" stroke="#fff" stroke-width="2.5"/>`; })()}
      <text x="80" y="88" text-anchor="middle" class="sn-ring" fill="${c}">${S.fmtP(t.bar)}</text><text x="80" y="110" text-anchor="middle" class="sn-tu">${S.unitLabel()}</text></svg>
      <div><span class="sn-chip" style="--c:${c}">${t.pos} · ${TN[t.state]}</span><p>${advice}</p></div></div>
      <div class="sn-stats">${stat('Pressure', f1(t.bar), ' bar')}${stat('Target', f1(t.target), ' bar')}${stat('Temperature', Math.round(t.temp), ' °C')}${stat('Tread', t.tread, ' mm', t.tread < 5.5 ? 'warn' : '')}${stat('Sensor battery', t.batt, ' %')}${stat('Updated', 'now')}</div>`;
  }
  return { stage, side, update, destroy: () => xr?.destroy() };
}

/* ======================= Chassis ======================= */
// Hummer EV widget grid: locking diffs, rear-wheel steering, crab walk, axle torque / regen octagon,
// hood and tailgate. Every tile is a control, not just a picture.
const SIDE_CAR = (hood, trunk) => `<g transform="translate(20 40) scale(1.7)">
  <path d="M6 66 L8 48 Q10 41 20 39 L40 26 Q46 22 56 22 L102 22 Q110 22 113 30 L116 48 L117 66 Z" fill="#e9edf2" fill-opacity=".14" stroke="#e9edf2" stroke-width="1.4"/>
  <path d="M44 29 L56 26 H74 V40 H34 Z M78 26 H100 Q106 26 108 32 L110 40 H78 Z" fill="#e9edf2" fill-opacity=".1" stroke="#e9edf2" stroke-opacity=".5"/>
  <path d="${hood ? 'M8 46 L4 22 L36 34' : 'M8 46 L22 39 L38 38'}" fill="none" stroke="${hood ? ACC() : '#e9edf2'}" stroke-width="${hood ? 3 : 1.4}" stroke-linejoin="round"/>
  <path d="${trunk ? 'M116 48 L122 22 L112 24' : 'M113 31 L116 48'}" fill="none" stroke="${trunk ? ACC() : '#e9edf2'}" stroke-width="${trunk ? 3 : 1.4}" stroke-linejoin="round"/>
  <circle cx="30" cy="68" r="11" fill="#0b0c0f" stroke="#e9edf2" stroke-width="3"/><circle cx="96" cy="68" r="11" fill="#0b0c0f" stroke="#e9edf2" stroke-width="3"/>
  <ellipse cx="62" cy="82" rx="70" ry="5" fill="#000" opacity=".5"/>
</g>`;
export function chassis() {
  const S = Sensors;
  const grid = h('div.sn-cgrid');
  const stage = h('div.sn-chassis', grid);
  const sum = h('div.sn-csum');
  const side = h('div.sn-side', card('Status', sum),
    card('Presets', h('div.sn-presets.col',
      h('button.btn', { html: `${icon('compass')}<span>Trail — lock centre + rear, RWS on</span>`, onclick: () => { S.setChassis('diffC', true); S.setChassis('diffR', true); S.setChassis('rws', 'on'); Sound.success(); toast('Trail preset applied'); } }),
      h('button.btn', { html: `${icon('route')}<span>Road — open diffs, RWS auto</span>`, onclick: () => { S.setChassis('diffF', false); S.setChassis('diffC', false); S.setChassis('diffR', false); S.setChassis('crab', false); S.setChassis('rws', 'auto'); Sound.tick(); toast('Road preset applied'); } }))),
    card('How it works', h('p.sn-help', 'Lock the differentials only on loose or slippery ground at low speed — they unlock automatically above 40 km/h. Rear-wheel steering turns the rear wheels opposite to the fronts at low speed (tighter turns) and with them at speed (stability). Crab walk steers all four wheels the same way to move diagonally.')));
  grid.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const [k, v] = b.dataset.act.split(':');
    Sound.tick();
    if (k.startsWith('diff')) { if (S.speed > 40 && !S.chassis[k]) { toast('Slow below 40 km/h to lock the differential'); return; } S.setChassis(k, !S.chassis[k]); }
    else if (k === 'rws') S.setChassis('rws', v);
    else if (k === 'crab') { if (!S.chassis.crab && S.speed > 20) { toast('Crab walk is available below 20 km/h'); return; } S.setChassis('crab', !S.chassis.crab); }
    else if (k === 'hood' || k === 'trunk') { if (S.speed > 5) { toast('Stop the car first'); return; } Vehicle.s.doors[k] = !Vehicle.s.doors[k]; Vehicle.emit('state', Vehicle.s); update(); }
  });
  const tile = (title, svg, ctl, on) => `<div class="sn-tile${on ? ' on' : ''}"><div class="sn-tt">${title}</div><div class="sn-tsvg">${svg}</div><div class="sn-tctl">${ctl}</div></div>`;
  function update() {
    const c = S.chassis, st = S.steer, spd = S.speed;
    const diff = (k, x, y, label) => `<g data-act="${k}" class="sn-tap"><rect x="${x - 70}" y="${y - 26}" width="140" height="52" fill="transparent"/><path d="M${x} ${y - 20}l17 10v20l-17 10-17-10v-20z" fill="${c[k] ? ACC() : '#11141a'}" stroke="${c[k] ? '#ffb27a' : '#4a8fe0'}" stroke-width="2" ${c[k] ? 'filter="url(#snGlow)"' : ''}/>${c[k] ? `<path d="M${x - 6} ${y - 1}h12v9h-12z M${x - 3.5} ${y - 1}v-3a3.5 3.5 0 0 1 7 0v3" fill="none" stroke="#fff" stroke-width="2"/>` : ''}<text x="${x + 30}" y="${y - 3}" class="sn-dl">${label}</text><text x="${x + 30}" y="${y + 15}" class="sn-ds" fill="${c[k] ? ACC() : '#5aa0ff'}">${c[k] ? 'LOCKED' : 'UNLOCKED'}</text></g>`;
    const diffs = `<svg viewBox="0 0 300 230">${DEFS}<path d="M70 40H130M70 190H130M100 40V190" stroke="#e9edf2" stroke-opacity=".5" stroke-width="3"/><rect x="56" y="22" width="14" height="36" rx="4" fill="#2a2d33"/><rect x="130" y="22" width="14" height="36" rx="4" fill="#2a2d33"/><rect x="56" y="172" width="14" height="36" rx="4" fill="#2a2d33"/><rect x="130" y="172" width="14" height="36" rx="4" fill="#2a2d33"/>${diff('diffF', 100, 40, 'FRONT')}${diff('diffC', 100, 115, 'CENTRE')}${diff('diffR', 100, 190, 'REAR')}</svg>`;
    const rwsAng = c.crab ? st * 0.9 : c.rws === 'off' ? 0 : c.rws === 'on' ? -clamp(st, -35, 35) * 0.28 : spd < 60 ? -clamp(st, -35, 35) * 0.22 : clamp(st, -35, 35) * 0.08;
    const rwsSvg = `<svg viewBox="0 0 300 230">${DEFS}<g transform="translate(108 8) scale(.48)">${carTop({ wheels: { f: clamp(st, -35, 35) * 0.9, r: rwsAng }, tyres: ['#2a2d33', '#2a2d33', Math.abs(rwsAng) > 0.5 ? ACC() : '#2a2d33', Math.abs(rwsAng) > 0.5 ? ACC() : '#2a2d33'], stroke: '#cfd6df' })}</g>
      ${Math.abs(rwsAng) > 0.5 ? `<path d="${arc(150, 175, 80, 120, 160)}" fill="none" stroke="${ACC()}" stroke-width="3"/><path d="${arc(150, 175, 80, 20, 60)}" fill="none" stroke="${ACC()}" stroke-width="3"/>` : ''}
      <text x="150" y="226" text-anchor="middle" class="sn-dl">REAR ${sgn(rwsAng, 1)}°</text></svg>`;
    const rwsCtl = ['auto', 'on', 'off'].map((m) => `<button data-act="rws:${m}" class="${c.rws === m ? 'on' : ''}">${m.toUpperCase()}</button>`).join('');
    const crabSvg = `<svg viewBox="0 0 300 230">${DEFS}<g transform="translate(108 8) scale(.48)">${carTop({ wheels: { f: c.crab ? 18 : 0, r: c.crab ? 18 : 0 }, stroke: '#cfd6df', tyres: c.crab ? [ACC(), ACC(), ACC(), ACC()] : undefined })}</g>
      ${[-1, 1].map((sd) => `<path d="M${150 + sd * 90} ${150} l${28} -44" stroke="${c.crab ? ACC() : '#3a3e47'}" stroke-width="4" stroke-linecap="round"/><path d="M${150 + sd * 90 + 28} ${106} l-14 2 m14 -2 l2 14" stroke="${c.crab ? ACC() : '#3a3e47'}" stroke-width="4" stroke-linecap="round"/>`).join('')}</svg>`;
    const tq = S.torque;
    const oct = (r) => [...Array(8)].map((_, i) => pt(150, 112, r, 22.5 + i * 45).map((v) => v.toFixed(1)).join(' ')).join(' L');
    const torqueSvg = `<svg viewBox="0 0 300 230"><path d="M${oct(100)}Z" fill="#0d1014" stroke="#4a8fe0" stroke-opacity=".5" stroke-width="2"/><path d="M${oct(88)}Z" fill="none" stroke="#4a8fe0" stroke-opacity=".2"/>
      <rect x="120" y="${82 - tq.f * 50}" width="60" height="${tq.f * 50}" rx="4" fill="#4a8fe0"/><rect x="120" y="142" width="60" height="${tq.r * 50}" rx="4" fill="#4a8fe0"/>
      <text x="150" y="102" text-anchor="middle" class="sn-dl">F ${Math.round(tq.f * 100)}%</text><text x="150" y="134" text-anchor="middle" class="sn-dl">R ${Math.round(tq.r * 100)}%</text>
      ${tq.regen > 0.04 ? `<path d="${arc(150, 112, 74, 200, 200 + tq.regen * 140)}" fill="none" stroke="#39e08a" stroke-width="8" stroke-linecap="round"/><text x="150" y="40" text-anchor="middle" class="sn-ds" fill="#39e08a">REGEN ${Math.round(tq.regen * 100)}%</text>` : ''}
      <text x="150" y="226" text-anchor="middle" class="sn-ds" fill="${ACC()}">AXLE TORQUE</text></svg>`;
    const d = Vehicle.s.doors;
    grid.innerHTML = [
      tile('Locking differentials', diffs, '<span class="sn-hint">Tap a differential to lock or unlock it</span>', c.diffF || c.diffC || c.diffR),
      tile('Rear-wheel steering', rwsSvg, `<div class="sn-mini">${rwsCtl}</div>`, c.rws !== 'off'),
      tile('Crab walk', crabSvg, `<button class="sn-big${c.crab ? ' on' : ''}" data-act="crab">${c.crab ? 'ON · tap to exit' : 'Activate'}</button>`, c.crab),
      tile('Axle torque & regen', torqueSvg, `<span class="sn-hint">Live split · ${Math.round(spd)} km/h</span>`, false),
      tile(d.hood ? 'Hood open' : 'Hood', `<svg viewBox="0 0 300 230">${carSide({ hood: d.hood }) || SIDE_CAR(d.hood, false)}</svg>`, `<button class="sn-big${d.hood ? ' on' : ''}" data-act="hood">${d.hood ? 'Close hood' : 'Open hood'}</button>`, d.hood),
      tile(d.trunk ? 'Tailgate open' : 'Tailgate', `<svg viewBox="0 0 300 230">${carSide({ trunk: d.trunk }) || SIDE_CAR(false, d.trunk)}</svg>`, `<button class="sn-big${d.trunk ? ' on' : ''}" data-act="trunk">${d.trunk ? 'Close tailgate' : 'Open tailgate'}</button>`, d.trunk),
    ].join('');
    setH(sum, stat('Front diff', c.diffF ? 'Locked' : 'Open', '', c.diffF ? 'warn' : '') + stat('Centre diff', c.diffC ? 'Locked' : 'Open', '', c.diffC ? 'warn' : '') + stat('Rear diff', c.diffR ? 'Locked' : 'Open', '', c.diffR ? 'warn' : '') + stat('Rear steer', `${c.rws.toUpperCase()} · ${sgn(rwsAng, 1)}°`) + stat('Crab walk', c.crab ? 'On' : 'Off', '', c.crab ? 'warn' : '') + stat('Body', d.hood || d.trunk ? [d.hood && 'Hood', d.trunk && 'Tailgate'].filter(Boolean).join(' + ') + ' open' : 'Closed', '', d.hood || d.trunk ? 'warn' : ''));
  }
  return { stage, side, update };
}

/* ======================= Environment ======================= */
// Topographic terrain with an orange elevation ridge (altitude history), barometer + altitude
// readouts; side list explains what each weather sensor drives.
export function environment() {
  const S = Sensors;
  const cv = h('canvas'); const ov = h('div.sn-envov');
  const stage = h('div.sn-env', cv, ov);
  const list = h('div.sn-envlist');
  const side = h('div.sn-side', card('Weather & air sensors', list));
  const hist = { temp: [], hum: [], rain: [], lux: [], aq: [] };
  let acc = 1;
  function frame(dt) {
    acc += dt; if (acc < 0.2) return; acc = 0;
    const W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const t = S.t;
    // contour lines
    g.lineWidth = 1;
    for (let k = 0; k < 34; k++) {
      g.beginPath();
      for (let x = 0; x <= W; x += 12) {
        const y = k * (H / 26) - 60 + Math.sin(x * 0.006 + k * 0.5) * 34 + Math.sin(x * 0.0021 - k * 0.27 + t * 0.03) * 52 + Math.cos(x * 0.013 + k) * 6;
        x ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.strokeStyle = `rgba(255,255,255,${k % 5 === 0 ? 0.09 : 0.04})`; g.stroke();
    }
    // orange elevation ridge — altitude history as a stacked wireframe mountain
    const A = S.altHist, mn = Math.min(...A), mx = Math.max(...A), rng = Math.max(4, mx - mn);
    const x0 = W * 0.08, x1 = W * 0.62, base = H * 0.5;
    for (let layer = 0; layer < 9; layer++) {
      const sh = layer * 7, sc = 1 - layer * 0.09;
      g.beginPath();
      A.forEach((v, i) => { const x = x0 + (i / (A.length - 1)) * (x1 - x0) + sh * 1.6; const y = base + sh - ((v - mn) / rng) * H * 0.28 * sc - Math.sin(i * 0.7 + layer) * 3 * sc; i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.strokeStyle = `rgba(255,${150 - layer * 6},40,${0.95 - layer * 0.09})`; g.lineWidth = layer ? 1 : 2; g.stroke();
    }
    g.beginPath(); g.moveTo(x0, base); g.lineTo(x1 + 14, base + 56); g.strokeStyle = 'rgba(255,255,255,.18)'; g.stroke();
    const lx = x1, ly = base - ((A[A.length - 1] - mn) / rng) * H * 0.28;
    g.fillStyle = '#ff8a1a'; g.beginPath(); g.arc(lx, ly, 6, 0, Math.PI * 2); g.fill();
    g.shadowColor = '#ff8a1a'; g.shadowBlur = 18; g.beginPath(); g.arc(lx, ly, 3, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
    g.fillStyle = 'rgba(255,255,255,.5)'; g.font = '500 13px Inter'; g.textAlign = 'left';
    g.fillText(`${Math.round(mx)} m`, x0, base - H * 0.3); g.fillText(`${Math.round(mn)} m`, x0, base + 22); g.fillText('last 90 s', x1 - 50, base + 70);
  }
  function update() {
    const E = S.env;
    for (const k of Object.keys(hist)) { hist[k].push(E[k]); if (hist[k].length > 60) hist[k].shift(); }
    ov.innerHTML = `<div class="sn-envbig"><i>${icon('gauge')}</i><div><b class="num">${S.baro.toFixed(1)} <small>kPa</small></b><span>Air pressure</span></div></div>
      <div class="sn-envbig"><i>${icon('compass')}</i><div><b class="num">${f1(S.alt)} <small>M</small></b><span>Altitude</span></div></div>
      <div class="sn-envbig"><i>${icon('thermo')}</i><div><b class="num">${f1(E.temp)} <small>°C</small></b><span>Outside</span></div></div>`;
    const spark = (arr, col) => { if (arr.length < 2) return ''; const mn = Math.min(...arr), mx = Math.max(...arr), r = mx - mn || 1; return `<svg viewBox="0 0 120 34" preserveAspectRatio="none"><path d="${arr.map((v, i) => `${i ? 'L' : 'M'}${(i / (arr.length - 1) * 120).toFixed(1)} ${(30 - (v - mn) / r * 26).toFixed(1)}`).join('')}" fill="none" stroke="${col}" stroke-width="2"/></svg>`; };
    const row = (ic, name, val, what, arr, col) => `<div class="sn-er"><i style="--c:${col}">${icon(ic)}</i><div><b>${name}</b><small>${what}</small></div>${spark(arr, col)}<em class="num">${val}</em></div>`;
    const rainTxt = E.rain > 0.5 ? 'Heavy' : E.rain > 0.15 ? 'Drizzle' : 'Dry';
    list.innerHTML = [
      row('thermo', 'Outside temperature', `${f1(E.temp)}°`, E.temp < 4 ? 'Ice warning armed below 4 °C' : 'Climate & ice warning', hist.temp, '#ff8a1a'),
      row('wind', 'Humidity', `${Math.round(E.hum)}%`, E.hum > 75 ? 'Windscreen demist pre-emptively on' : 'Anti-fog for the windscreen', hist.hum, '#2ee6d6'),
      row('wave', 'Rain sensor', rainTxt, E.rain > 0.15 ? `Auto wipers · interval ${E.rain > 0.5 ? 'fast' : 'slow'}` : 'Auto wipers idle', hist.rain, '#5aa0ff'),
      row('sun', 'Ambient light', `${E.lux > 1000 ? (E.lux / 1000).toFixed(1) + 'k' : Math.round(E.lux)} lx`, E.lux < 400 ? 'Auto headlights ON' : 'Auto headlights off', hist.lux, '#ffd23f'),
      row('fan', 'Air quality · PM2.5', `${Math.round(E.aq)} µg`, E.aq > 20 ? 'Recirculation engaged' : 'Fresh air mode', hist.aq, E.aq > 20 ? '#ffb020' : '#39e08a'),
      row('compass', 'Barometer', `${S.baro.toFixed(1)}`, `Altitude ${Math.round(S.alt).toLocaleString()} m · UV ${E.uv}`, S.altHist.slice(-60), '#c4b5fd'),
    ].join('');
  }
  return { stage, side, update, frame };
}

/* ======================= Diagnostics ======================= */
// GM / Perception-style x-ray top view: a glowing scan band sweeps front → rear testing each sensor
// (dots pop green / amber), the bottom slots summarise each sensor family.
export function diagnostics() {
  const S = Sensors; let focus = null;
  const svg = h('div.sn-svg.sn-diagsvg');
  const xr = xrayLayer(svg, 'all');
  const run = h('button.btn.primary.sn-run', { html: `${icon('refresh')}<span>Run self-test</span>`, onclick: () => { Sound.open(); S.startScan(); } });
  const slots = h('div.sn-slots');
  const stage = h('div.sn-diag', svg, run, slots);
  const list = h('div.sn-ilist');
  const side = h('div.sn-side', card('Sensor inventory', list));
  list.addEventListener('pointerdown', (e) => { const r = e.target.closest('[data-id]'); if (r) { focus = focus === r.dataset.id ? null : r.dataset.id; Sound.tick(); update(); } });
  const COL = { ok: '#39e08a', warn: '#ffb020', off: '#5a5f6a', info: '#2e8cff', pend: '#3a3e47' };
  function update() {
    const sc = S.scan, p = sc ? sc.p : null;
    // shader sensor bands follow the focused sensor (front / rear / wheels), or the scan position
    const fs = focus && INVENTORY.find((s) => s.id === focus);
    xr?.setZone(fs ? (fs.group === 'TPMS' ? 'wheels' : fs.y < 0.4 ? 'front' : fs.y > 0.6 ? 'rear' : 'all') : sc ? (p < 0.33 ? 'front' : p > 0.66 ? 'rear' : 'wheels') : 'all');
    // car occupies x 330..670, y 30..770 (scale 1.7)
    const X = (x) => 500 + x * 150, Y = (y) => 30 + 17 + y * (720);
    const dots = INVENTORY.map((s) => {
      const hh = S.health(s.id), tested = !sc || sc.done.has(s.id), c = tested ? COL[hh.s] : COL.pend, f = focus === s.id;
      return `<g><circle cx="${X(s.x).toFixed(0)}" cy="${Y(s.y).toFixed(0)}" r="${f ? 11 : 6}" fill="${c}" ${tested && hh.s !== 'off' ? 'filter="url(#snGlow)"' : ''}/>${f ? `<circle cx="${X(s.x).toFixed(0)}" cy="${Y(s.y).toFixed(0)}" r="20" fill="none" stroke="#fff" stroke-width="1.5" stroke-dasharray="3 3"/>` : ''}</g>`;
    }).join('');
    const band = sc ? `<rect x="300" y="${(Y(p) - 60).toFixed(0)}" width="400" height="120" fill="url(#snScanG)" clip-path="url(#snCarClip)"/><rect x="300" y="${(Y(p) - 3).toFixed(0)}" width="400" height="6" fill="#bfe4ff" clip-path="url(#snCarClip)" filter="url(#snGlow)"/>
      <rect x="300" y="0" width="400" height="${Math.max(0, Y(p) - 60).toFixed(0)}" fill="#2e8cff" fill-opacity=".08" clip-path="url(#snCarClip)"/>` : '';
    svg.innerHTML = `<svg viewBox="0 0 1000 800">${DEFS}
      <defs><linearGradient id="snScanG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2e8cff" stop-opacity="0"/><stop offset=".5" stop-color="#5ab4ff" stop-opacity=".75"/><stop offset="1" stop-color="#2e8cff" stop-opacity="0"/></linearGradient>
      <clipPath id="snCarClip"><path transform="translate(330 30) scale(1.7)" d="M100,10 C128,10 156,14 166,30 C174,44 176,62 177,80 L180,128 C181,150 178,170 177,190 L177,300 C178,320 181,338 180,360 L178,398 C176,418 164,430 140,432 L60,432 C36,430 24,418 22,398 L20,360 C19,338 22,320 23,300 L23,190 C22,170 19,150 20,128 L23,80 C24,62 26,44 34,30 C44,14 72,10 100,10 Z"/></clipPath></defs>
      <path d="M40 40V18H62M960 40V18H938M40 760V782H62M960 760V782H938" stroke="#fff" stroke-opacity=".35" stroke-width="2" fill="none"/>
      <g transform="translate(330 30) scale(1.7)">${carTop({ xray: true, stroke: '#7fb2ff', sw: 1.4, tyres: ['#2e8cff33', '#2e8cff33', '#2e8cff33', '#2e8cff33'], tail: 0.3 })}</g>
      ${band}${dots}
    </svg>`;
    run.disabled = !!sc;
    run.innerHTML = sc ? `${icon('refresh')}<span>Scanning ${Math.round(Math.min(1, p) * 100)}%</span>` : `${icon('refresh')}<span>${S.lastScan ? 'Run again' : 'Run self-test'}</span>`;
    const groups = {}; INVENTORY.forEach((s) => { (groups[s.group] ||= []).push(s); });
    setH(slots, ['Ultrasonic', 'Radar', 'Camera', 'TPMS'].map((gname) => { const arr = groups[gname]; const ok = arr.filter((s) => S.health(s.id).s === 'ok').length; const w = arr.some((s) => S.health(s.id).s === 'warn'); return `<div class="sn-slot${w ? ' warn' : ''}"><b class="num">${ok}<small>/${arr.length}</small></b><span>${gname}</span></div>`; }).join(''));
    setH(list, (S.lastScan ? `<div class="sn-last">${icon('check')} Last self-test ${new Date(S.lastScan.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${S.lastScan.pass ?? S.lastScan.ok}/${S.lastScan.total} passed</div>` : '') + Object.entries(groups).map(([gname, arr]) => `<div class="sn-ig"><div class="sn-igh">${gname}<span>${arr.length}</span></div>${arr.map((s) => { const hh = S.health(s.id), tested = !sc || sc.done.has(s.id); return `<div class="sn-ir${focus === s.id ? ' on' : ''}" data-id="${s.id}"><i style="background:${tested ? COL[hh.s] : COL.pend}"></i><div><b>${esc(s.name)}</b>${hh.note ? `<small>${esc(hh.note)}</small>` : ''}</div><em>${tested ? { ok: 'OK', warn: 'Check', off: 'Standby', info: 'Note' }[hh.s] : '…'}</em></div>`; }).join('')}</div>`).join(''));
  }
  return { stage, side, update, destroy: () => xr?.destroy() };
}
