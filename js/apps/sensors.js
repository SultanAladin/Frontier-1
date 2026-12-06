// Sensors — the car's perception and chassis sensors in one place, organised by what the driver is
// doing: Park Assist (12 ultrasonic sensors), Radar (front long-range + 4 corner radars, blind spot,
// cross traffic), Off-road (steer arc + distance rings, inclinometers, compass, drift G-meter,
// altitude), Tyres (TPMS), Chassis (locking diffs, rear-wheel steering, crab walk, axle torque,
// hood / tailgate), Environment (barometer, altitude terrain, temperature, rain, light, air) and
// Diagnostics (front-to-rear self-test scan of every sensor).
// Every view says what the sensor is, what it currently sees and what the car does with it.
// Data: services/sensors.js (scenario-driven simulation). C++ port: SensorsActivity, one view per
// section, all drawing is 2D vector (SVG here → Skia / NanoVG paths).
import { OS } from '../core/os.js';
import { h, esc, Loop, clamp } from '../core/util.js';
import { icon } from '../core/icons.js';
import { Seg, Switch, SliderRow, toast } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Vehicle } from '../core/vehicle.js';
import { Sensors, US, SCENARIOS, INVENTORY } from '../services/sensors.js';
import { offroad, tyres, chassis, environment, diagnostics } from './sensors2.js';
import { ZC, ZN, pt, sector, arc, carTop, DEFS, card } from './sensorkit.js';

/* ======================= Park Assist ======================= */
// Image refs: segmented front/rear distance arcs around a line-art car (grey idle → white → amber →
// orange → red as the obstacle gets nearer), Opel-style orbit rings + orange direction triangles.
const FRONT = { cx: 500, cy: 300, a0: -158, a1: -22 }, REAR = { cx: 500, cy: 470, a0: 22, a1: 158 };
const WTS = [0.72, 1, 1, 1, 1, 0.72];
function sectors(end) {
  const tot = WTS.reduce((a, b) => a + b, 0), out = []; let a = end.a0;
  for (const w of WTS) { const span = (end.a1 - end.a0) * w / tot; out.push([a + 1.6, a + span - 1.6]); a += span; }
  return out;
}
const FS = sectors(FRONT), RS = sectors(REAR).reverse(); // rear listed left→right like the sensors

function park() {
  const S = Sensors;
  const stage = h('div.sn-park');
  const svg = h('div.sn-svg');
  const standby = h('div.sn-standby', { html: `${icon('parking')}<b>Park assist on standby</b><span>Ultrasonic sensors switch on automatically below 15 km/h.</span>` });
  stage.append(svg, standby);
  const side = h('div.sn-side');
  const near = h('div.sn-near');
  const grid = h('div.sn-usgrid');
  const sens = Seg([{ id: 'near', label: 'Near' }, { id: 'normal', label: 'Normal' }, { id: 'far', label: 'Far' }], S.prefs.sens, (v) => S.setPref('sens', v));
  side.append(
    card('Nearest obstacle', near),
    card('Sensors · distance in cm', grid),
    card('Settings',
      h('div.sn-row', h('div', h('b', 'Audible warning'), h('small', 'Chime speeds up as you get closer')), Switch(S.prefs.beep, (v) => S.setPref('beep', v))),
      h('div.sn-row', h('div', h('b', 'Auto-activate'), h('small', 'Show this view when reversing or < 15 km/h')), Switch(S.prefs.autoPark, (v) => S.setPref('autoPark', v))),
      h('div.sn-row', h('div', h('b', 'Warning distance'), h('small', 'Where the arcs start to light up')), sens)),
  );
  let lastBeep = 0;
  const RB = [148, 182, 216, 250], BW = 26;
  function draw() {
    const b = S.bands, active = S.parkActive;
    standby.classList.toggle('on', !active);
    const seg = (end, list, idx0) => list.map(([a0, a1], k) => {
      const i = idx0 + k, cm = S.us[i], z = active ? S.zone(cm) : 4;
      return RB.map((r, band) => {
        // band at the obstacle's distance is lit strongly, bands beyond it softly
        const on = z < 4 && band >= z, strong = band === z;
        const col = on ? ZC[z] : '#2a2d33';
        return `<path d="${sector(end.cx, end.cy, r, r + BW, a0, a1)}" fill="${col}" fill-opacity="${on ? (strong ? 1 : 0.32) : 0.55}" ${strong ? 'filter="url(#snGlow)"' : ''}/>`;
      }).join('') + (active && cm != null && z < 4 ? (() => { const [x, y] = pt(end.cx, end.cy, RB[3] + BW + 26, (a0 + a1) / 2); return `<text x="${x.toFixed(0)}" y="${(y + 6).toFixed(0)}" class="sn-cm" fill="${ZC[z]}">${cm}</text>`; })() : '');
    }).join('');
    const sideL = Math.min(S.us[0] ?? 999, S.us[6] ?? 999), sideR = Math.min(S.us[5] ?? 999, S.us[11] ?? 999);
    const zl = active ? S.zone(sideL < 999 ? sideL : null) : 4, zr = active ? S.zone(sideR < 999 ? sideR : null) : 4;
    const fN = S.nearest('F'), rN = S.nearest('R');
    const tri = (x, y, rot, on, z) => `<path d="M-11 -8L11 -8L0 10Z" transform="translate(${x} ${y}) rotate(${rot})" fill="${on ? ZC[z] : '#ff8a1a'}" fill-opacity="${on ? 1 : 0.55}" ${on ? 'filter="url(#snGlow)"' : ''}/>`;
    svg.innerHTML = `<svg viewBox="0 -14 1000 784">${DEFS}
      <ellipse cx="500" cy="385" rx="420" ry="360" fill="url(#snFloor)"/>
      <circle cx="500" cy="385" r="352" fill="none" stroke="#fff" stroke-opacity=".07"/>
      <circle cx="500" cy="385" r="378" fill="none" stroke="#fff" stroke-opacity=".04" stroke-dasharray="2 6"/>
      <path d="M40 385H118M882 385H960" stroke="#fff" stroke-opacity=".18"/><circle cx="118" cy="385" r="3" fill="#fff" fill-opacity=".3"/><circle cx="882" cy="385" r="3" fill="#fff" fill-opacity=".3"/>
      <path d="${sector(500, 385, 300, 318, 160, 200)}" fill="${zl < 3 ? ZC[zl] : '#3a3e47'}" fill-opacity="${zl < 3 ? 0.95 : 0.8}" ${zl < 3 ? 'filter="url(#snGlow)"' : ''}/>
      <path d="${sector(500, 385, 300, 318, -20, 20)}" fill="${zr < 3 ? ZC[zr] : '#3a3e47'}" fill-opacity="${zr < 3 ? 0.95 : 0.8}" ${zr < 3 ? 'filter="url(#snGlow)"' : ''}/>
      <path d="${arc(500, 385, 286, 165, 195)}" fill="none" stroke="#fff" stroke-opacity=".12"/><path d="${arc(500, 385, 286, -15, 15)}" fill="none" stroke="#fff" stroke-opacity=".12"/>
      ${seg(FRONT, FS, 0)}${seg(REAR, RS, 6)}
      <g transform="translate(410 190) scale(.9)">${carTop({ tail: 0.85 })}</g>
      ${tri(500, 160, 0, fN && S.zone(fN.cm) < 3, fN ? S.zone(fN.cm) : 4)}${tri(500, 612, 180, rN && S.zone(rN.cm) < 3, rN ? S.zone(rN.cm) : 4)}
      ${tri(350, 385, -90, zl < 3, zl)}${tri(650, 385, 90, zr < 3, zr)}
      <text x="500" y="122" class="sn-lbl" text-anchor="middle">FRONT</text><text x="500" y="660" class="sn-lbl" text-anchor="middle">REAR</text>
      <text x="40" y="372" class="sn-lbl">LEFT</text><text x="960" y="372" class="sn-lbl" text-anchor="end">RIGHT</text>
    </svg>`;
    // nearest card
    const n = S.nearest(), z = active && n ? S.zone(n.cm) : 4;
    near.innerHTML = active && n ? `<div class="sn-near-v" style="color:${ZC[z]}"><b class="num">${n.cm}</b><small>cm</small></div>
      <div class="sn-near-m"><span class="sn-chip" style="--c:${ZC[z]}">${ZN[z]}</span><b>${esc(n.s.name)}</b><small>${n.s.end === 'F' ? 'Front' : 'Rear'} sensor ${n.s.id} · bands ${b.join(' / ')} cm</small></div>
      <div class="sn-near-bar"><i style="width:${(100 - clamp(n.cm / b[3], 0, 1) * 100).toFixed(0)}%;background:${ZC[z]}"></i></div>`
      : `<div class="sn-near-v dim"><b class="num">—</b></div><div class="sn-near-m"><span class="sn-chip" style="--c:#39e08a">${active ? 'ALL CLEAR' : 'STANDBY'}</span><b>${active ? 'Nothing within 2.5 m' : `Driving at ${Math.round(S.speed)} km/h`}</b><small>${active ? 'Sensors are listening' : 'Active below 15 km/h'}</small></div>`;
    const cell = (i) => { const cm = S.us[i], zz = active ? S.zone(cm) : 4; return `<div class="sn-us" style="--c:${ZC[zz]}"><i></i><b class="num">${active && cm != null ? cm : '—'}</b><small>${US[i].id}</small></div>`; };
    grid.innerHTML = `<div class="sn-usrow"><span>Front</span>${[0, 1, 2, 3, 4, 5].map(cell).join('')}</div><div class="sn-usrow"><span>Rear</span>${[6, 7, 8, 9, 10, 11].map(cell).join('')}</div>`;
  }
  return {
    stage, side,
    update() { draw(); },
    frame() {
      // park-distance chime: interval by nearest zone (continuous in the stop zone)
      if (!S.prefs.beep || !S.parkActive) return;
      const n = S.nearest(); if (!n) return; const z = S.zone(n.cm); if (z > 2) return;
      const iv = [0.24, 0.32, 0.62][z], now = performance.now() / 1000;
      if (now - lastBeep > iv) { lastBeep = now; Sound.park(z === 0); }
    },
  };
}

/* ======================= Radar ======================= */
// Top-down perception view: lanes, ego car, sensor fields of view, tracked objects with distance /
// closing speed / time-to-collision, blind-spot triangles and rear cross-traffic arrows.
function radar() {
  const S = Sensors;
  const stage = h('div.sn-radar');
  const cv = h('canvas'); const ego = h('div.sn-ego', { html: `<svg viewBox="-4 0 208 440">${carTop({ stroke: '#cfd6df', lamps: '#eaf6ff', tail: 0.9 })}</svg>` });
  const legend = h('div.sn-legend', { html: `<span><i style="background:#2ee6d6"></i>Long-range radar · 160 m</span><span><i style="background:#7c8cff"></i>Corner radars · 80 m</span><span><i style="background:#ffb020"></i>Blind spot</span><span><i style="background:#ff2d3a"></i>Collision risk</span>` });
  stage.append(cv, ego, legend);
  const side = h('div.sn-side');
  const status = h('div.sn-rstat'), list = h('div.sn-tlist');
  side.append(card('Driver assistance', status), card('Tracked objects', list),
    card('Settings',
      h('div.sn-row', h('div', h('b', 'Blind-spot monitor'), h('small', 'Lights the mirror triangle, chimes if you signal')), Switch(S.prefs.bsd, (v) => S.setPref('bsd', v))),
      h('div.sn-row', h('div', h('b', 'Rear cross-traffic alert'), h('small', 'Warns of traffic crossing behind you')), Switch(S.prefs.rcta, (v) => S.setPref('rcta', v))),
      h('div.sn-row', h('div', h('b', 'Forward collision warning')), Seg([{ id: 'early', label: 'Early' }, { id: 'normal', label: 'Normal' }, { id: 'late', label: 'Late' }], S.prefs.fcw, (v) => S.setPref('fcw', v)))));
  let scroll = 0;
  const K = 180, my = (y) => Math.sign(y) * K * Math.log(1 + Math.abs(y) / 8);
  const sx = (y) => 30 / (1 + Math.max(0, y) / 40);
  function frame(dt) {
    const r = cv.getBoundingClientRect(); if (!r.width) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const ex = W / 2, ey = H * 0.68;
    const P = (x, y) => [ex + x * sx(y), ey - my(y)];
    scroll = (scroll + S.speed / 3.6 * dt) % 12;
    // distance rings
    g.lineWidth = 1;
    for (const d of [5, 10, 25, 50, 100]) {
      const rr = my(d); g.strokeStyle = 'rgba(255,255,255,.07)'; g.setLineDash(d === 25 || d === 100 ? [] : [2, 6]);
      g.beginPath(); g.ellipse(ex, ey, rr * 1.15, rr, 0, 0, Math.PI * 2); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.32)'; g.font = '500 13px Inter'; g.textAlign = 'left'; g.fillText(d + ' m', ex + rr * 1.15 * 0.71 + 6, ey - rr * 0.71);
    }
    g.setLineDash([]);
    // lanes (3 lanes of 3.6 m, ego in the middle)
    for (const lx of [-5.4, -1.8, 1.8, 5.4]) {
      const edge = Math.abs(lx) > 5; g.strokeStyle = edge ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.22)'; g.lineWidth = edge ? 2 : 1.6;
      if (edge) { g.beginPath(); for (let y = -40; y <= 160; y += 2) { const [x, yy] = P(lx, y); y === -40 ? g.moveTo(x, yy) : g.lineTo(x, yy); } g.stroke(); continue; }
      for (let y = -40 - scroll; y < 160; y += 12) { const [x0, y0] = P(lx, y), [x1, y1] = P(lx, y + 5); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
    }
    // fields of view
    const fan = (ox, oy, dir, half, range, col, active) => {
      g.beginPath(); const [x0, y0] = P(ox, oy); g.moveTo(x0, y0);
      for (let a = dir - half; a <= dir + half + 0.01; a += 3) { const d = range, ar = a * Math.PI / 180; const x = ox + Math.sin(ar) * d, y = oy + Math.cos(ar) * d; const [px, py] = P(x, y); g.lineTo(px, py); }
      g.closePath();
      const gr = g.createRadialGradient(x0, y0, 0, x0, y0, Math.max(60, my(Math.abs(range)) * 1.1)); gr.addColorStop(0, col + (active ? '55' : '33')); gr.addColorStop(1, col + '00');
      g.fillStyle = gr; g.fill(); g.strokeStyle = col + (active ? '88' : '33'); g.lineWidth = 1; g.stroke();
    };
    const tracking = new Set(S.targets.map((t) => t.src));
    fan(0, 2.3, 0, 9, 160, '#2ee6d6', tracking.has('FLR'));
    fan(-0.9, 1.9, -45, 38, 40, '#7c8cff', tracking.has('CFL')); fan(0.9, 1.9, 45, 38, 40, '#7c8cff', tracking.has('CFR'));
    fan(-0.9, -2.2, -135, 38, 40, '#7c8cff', tracking.has('CRL')); fan(0.9, -2.2, 135, 38, 40, '#7c8cff', tracking.has('CRR'));
    // targets
    for (const t of S.targets) {
      const risk = (t.ttc != null && t.ttc < 4) || (S.aeb === 'warn' && t.src === 'FLR' && Math.abs(t.x) < 1.6);
      const blind = !t.parked && !t.cross && ((S.bsdL && t.x < -2 && t.x > -5 && t.y > -9 && t.y < 3) || (S.bsdR && t.x > 2 && t.x < 5 && t.y > -9 && t.y < 3));
      const col = risk ? '#ff2d3a' : blind ? '#ffb020' : t.cross && S.rcta ? '#ffb020' : t.parked ? '#8a909b' : '#e9edf2';
      const [x, y] = P(t.x, t.y); const s = sx(t.y);
      g.save(); g.shadowColor = col; g.shadowBlur = risk || blind ? 18 : 6; g.fillStyle = col + '22'; g.strokeStyle = col; g.lineWidth = 2;
      if (t.kind === 'ped') { g.beginPath(); g.arc(x, y, Math.max(5, 0.5 * s), 0, Math.PI * 2); g.fill(); g.stroke(); }
      else {
        const [w, l] = t.kind === 'truck' ? [2.5, t.l || 12] : t.kind === 'bike' ? [0.8, 2] : [1.9, 4.6];
        const pw = Math.max(8, w * s), ph = Math.max(10, my(t.y + l / 2) - my(t.y - l / 2));
        const rot = t.cross ? Math.PI / 2 : 0;
        g.translate(x, y); g.rotate(rot); g.beginPath(); g.roundRect(-pw / 2, -ph / 2, pw, ph, Math.min(6, pw / 3)); g.fill(); g.stroke();
      }
      g.restore();
      const lx = t.x < 0 ? x - Math.max(16, 1.2 * s) : x + Math.max(16, 1.2 * s); g.textAlign = t.x < 0 ? 'right' : 'left';
      g.fillStyle = col; g.font = '600 13px Inter';
      g.fillText(`${t.id} · ${t.d.toFixed(t.d < 10 ? 1 : 0)} m`, lx, y - 2);
      g.fillStyle = 'rgba(255,255,255,.45)'; g.font = '500 12px Inter';
      g.fillText(t.parked ? 'stationary' : `${t.dv > 0 ? '+' : ''}${t.dv.toFixed(0)} km/h${t.ttc != null && t.ttc < 10 ? ` · TTC ${t.ttc.toFixed(1)} s` : ''}`, lx, y + 13);
    }
    // blind-spot triangles beside the ego car (Opel-style orange markers)
    const tri = (x, y, rot, on) => { g.save(); g.translate(x, y); g.rotate(rot); g.beginPath(); g.moveTo(-10, -8); g.lineTo(10, -8); g.lineTo(0, 9); g.closePath(); g.fillStyle = on ? '#ffb020' : 'rgba(255,138,26,.28)'; if (on) { g.shadowColor = '#ffb020'; g.shadowBlur = 16; } g.fill(); g.restore(); };
    const mo = 1.25 * sx(0) + 14; tri(ex - mo, ey - 0.8 * sx(0), -Math.PI / 2, S.bsdL); tri(ex + mo, ey - 0.8 * sx(0), Math.PI / 2, S.bsdR);
    if (S.rcta) { g.fillStyle = '#ffb020'; g.font = '700 15px Inter'; g.textAlign = 'center'; g.fillText(`${S.rcta === 'L' ? '◀◀  ' : ''}CROSS TRAFFIC${S.rcta === 'R' ? '  ▶▶' : ''}`, ex, ey + my(-9) * -1 + 34); }
    // ego position (DOM car)
    const cw = 1.95 * sx(0) * 1.06, ch = cw * 440 / 208;
    Object.assign(ego.style, { left: `${ex - cw / 2}px`, top: `${ey - ch / 2}px`, width: `${cw}px`, height: `${ch}px` });
  }
  function update() {
    const lead = S.targets.find((t) => t.src === 'FLR' && Math.abs(t.x) < 1.6 && t.y > 0);
    const chip = (on, label, val, c) => `<div class="sn-rs${on ? ' on' : ''}" style="--c:${c}"><i></i><div><b>${label}</b><small>${val}</small></div></div>`;
    status.innerHTML = [
      chip(S.aeb === 'warn', 'Emergency braking', S.aeb === 'warn' ? 'Warning — closing fast' : 'Ready', S.aeb === 'warn' ? '#ff2d3a' : '#39e08a'),
      chip(!!lead, 'Lead vehicle', lead ? `${lead.d.toFixed(0)} m · ${(lead.d / Math.max(1, S.speed / 3.6)).toFixed(1)} s gap` : 'None in lane', '#2ee6d6'),
      chip(S.bsdL || S.bsdR, 'Blind spot', !S.prefs.bsd ? 'Off' : S.bsdL && S.bsdR ? 'Both sides occupied' : S.bsdL ? 'Vehicle on the LEFT' : S.bsdR ? 'Vehicle on the RIGHT' : 'Clear', '#ffb020'),
      chip(!!S.rcta, 'Cross traffic', !S.prefs.rcta ? 'Off' : S.rcta ? `Approaching from the ${S.rcta === 'L' ? 'left' : 'right'}` : 'Clear', '#ffb020'),
    ].join('');
    const kind = { car: 'Car', truck: 'Truck', bike: 'Cyclist', ped: 'Pedestrian' };
    list.innerHTML = S.targets.length ? `<div class="sn-tr hd"><span>ID</span><span>Object</span><span>Distance</span><span>Δ speed</span><span>Sensor</span></div>` + [...S.targets].sort((a, b) => a.d - b.d).map((t) => `<div class="sn-tr${t.ttc != null && t.ttc < 4 ? ' risk' : ''}"><span class="num">${t.id}</span><span>${kind[t.kind]}${t.parked ? ' · parked' : ''}</span><span class="num">${t.d.toFixed(1)} m</span><span class="num">${t.parked ? '—' : (t.dv > 0 ? '+' : '') + t.dv.toFixed(0) + ' km/h'}</span><span>${t.src}</span></div>`).join('') : '<div class="dim">No objects tracked</div>';
  }
  return { stage, side, update, frame };
}

/* ======================= the app ======================= */
const SECTIONS = [
  { id: 'park', name: 'Park Assist', icon: 'parking', make: park, sub: () => { const n = Sensors.nearest(); return !Sensors.parkActive ? 'Standby' : n ? `${n.cm} cm · ${n.s.id}` : 'All clear'; }, alert: () => { const n = Sensors.nearest(); return Sensors.parkActive && n && Sensors.zone(n.cm) <= 1; } },
  { id: 'radar', name: 'Radar', icon: 'crosshair', make: radar, sub: () => `${Sensors.targets.length} object${Sensors.targets.length === 1 ? '' : 's'}${Sensors.bsdL || Sensors.bsdR ? ' · blind spot' : ''}`, alert: () => Sensors.aeb === 'warn' || Sensors.bsdL || Sensors.bsdR || !!Sensors.rcta },
  { id: 'offroad', name: 'Off-road', icon: 'compass', make: offroad, sub: () => `Pitch ${Math.round(Sensors.pitch)}° · Roll ${Math.round(Math.abs(Sensors.roll))}°`, alert: () => Math.abs(Sensors.roll) > 15 || Math.abs(Sensors.pitch) > 20 },
  { id: 'tyres', name: 'Tyres', icon: 'tire', make: tyres, sub: () => { const t = Sensors.tyres(); const low = t.filter((x) => x.state !== 'ok'); return low.length ? `${low.map((x) => x.pos).join(', ')} low` : `All ${Sensors.fmtP(t[0].bar)} ${Sensors.unitLabel()}`; }, alert: () => Sensors.tyres().some((x) => x.state === 'crit' || x.state === 'low') },
  { id: 'chassis', name: 'Chassis', icon: 'gear', make: chassis, sub: () => { const c = Sensors.chassis; const n = [c.diffF, c.diffC, c.diffR].filter(Boolean).length; return `${n ? n + ' locked' : 'Open diffs'} · RWS ${c.rws.toUpperCase()}`; } },
  { id: 'env', name: 'Environment', icon: 'thermo', make: environment, sub: () => `${Sensors.baro.toFixed(1)} kPa · ${Math.round(Sensors.alt)} m` },
  { id: 'diag', name: 'Diagnostics', icon: 'shield', make: diagnostics, sub: () => { const s = Sensors.summary; return Sensors.scan ? 'Scanning…' : s.warn ? `${s.warn} warning${s.warn > 1 ? 's' : ''} · ${s.ok + s.off + s.info} fine` : `${s.ok + s.off + s.info}/${s.total} OK${s.off ? ` · ${s.off} standby` : ''}`; }, alert: () => Sensors.summary.warn > 0 },
];

OS.register({
  id: 'sensors', name: 'Sensors', category: 'Vehicle', version: '1.0.0', size: 26, rating: 4.9, dev: 'Frontier Motorsport', preinstalled: true,
  icon: { bg: ['#1b2230', '#090c12'] },
  desc: 'Everything your car senses, explained: park distance with 12 ultrasonic sensors, radar objects and blind spots, off-road inclinometers and compass, tyre pressures, locking diffs and rear-wheel steering, barometer and weather sensors, and a full sensor self-test.',
  create(ctx) {
    const root = ctx.root; root.classList.add('sn');
    const S = Sensors;
    let cur = null, curId = 'park', rm = null, acc = 0, accRail = 0;

    const sum = h('div.sn-sum');
    const scen = Seg(SCENARIOS.map((s) => ({ id: s.id, label: s.name, icon: s.icon })), S.scenario, (v) => { S.setScenario(v); toast(SCENARIOS.find((s) => s.id === v).desc, 3200); }, 'sn-scen');
    const head = h('div.sn-head', h('div.sn-title', h('b', 'Sensors'), sum), h('div.grow'), h('span.cap', 'Simulate'), scen);

    const rail = h('div.sn-rail');
    const items = SECTIONS.map((s) => {
      const b = h('button.sn-nav', { dataset: { s: s.id }, html: `<i>${icon(s.icon)}</i><div><b>${s.name}</b><small></small></div><em></em>` });
      b.onclick = () => { Sound.tick(); open(s.id); };
      rail.append(b); return b;
    });
    const stageWrap = h('div.sn-stage'), sideWrap = h('div.sn-sidewrap');
    root.append(head, h('div.sn-body', rail, stageWrap, sideWrap));

    function open(id) {
      curId = id; const def = SECTIONS.find((s) => s.id === id);
      cur?.destroy?.();
      cur = def.make();
      stageWrap.innerHTML = ''; sideWrap.innerHTML = '';
      stageWrap.append(h('div.sn-stitle', h('b', def.name), h('span', SUBS[id])), cur.stage); sideWrap.append(cur.side);
      stageWrap.classList.remove('in'); void stageWrap.offsetWidth; stageWrap.classList.add('in');
      items.forEach((b) => b.classList.toggle('on', b.dataset.s === id));
      cur.update(); railUpd();
    }
    function railUpd() {
      const s = S.summary;
      sum.innerHTML = `<span class="num">${s.total}</span> sensors · <span class="${s.warn ? 'warn' : 'ok'}">${s.warn ? s.warn + ' need attention' : 'all healthy'}</span> · ${Math.round(S.speed)} km/h`;
      SECTIONS.forEach((d, i) => { items[i].querySelector('small').textContent = d.sub(); items[i].classList.toggle('alert', !!d.alert?.()); });
    }
    const frame = (dt) => {
      cur?.frame?.(dt);
      acc += dt; accRail += dt;
      if (acc > 0.1) { acc = 0; cur?.update(); }
      if (accRail > 0.5) { accRail = 0; railUpd(); }
    };
    const start = () => { if (!rm) rm = Loop.add(frame); };
    const stop = () => { Loop.remove(rm); rm = null; };
    ctx.own(S.on('scenario', () => { scen.set(S.scenario); open(curId); }));
    ctx.own(S.on('chassis', () => cur?.update()));
    ctx.own(S.on('scandone', (r) => { Sound.success(); toast(`Self-test complete — ${r.pass}/${r.total} sensors passed${r.warn ? `, ${r.warn} warning` : ''}`); }));
    open('park');
    return {
      onResume: start, onPause: stop, onDestroy: () => { stop(); cur?.destroy?.(); },
      onIntent: (it) => { if (it?.section && SECTIONS.some((s) => s.id === it.section)) open(it.section); },
    };
  },
});

const SUBS = {
  park: '12 ultrasonic sensors · 0.2 – 2.5 m',
  radar: 'Front long-range radar + 4 corner radars',
  offroad: 'Steering, inclinometers, compass & altitude',
  tyres: 'Tyre pressure monitoring · tap a tyre',
  chassis: 'Differentials, rear-wheel steering & body',
  env: 'Barometer, weather & air sensors',
  diag: 'Self-test of every sensor, front to rear',
};
