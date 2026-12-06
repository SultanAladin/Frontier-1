// Vehicle — live car status: x-ray hologram with TPMS, doors & locks, lights, drive modes, climate,
// trip computer, parking sensors (radial view) and G-meter. Launched from the home vehicle widget.
import { OS } from '../core/os.js';
import { Settings, Store } from '../core/store.js';
import { h, el, esc, $, $$, fitCanvas, clamp, Loop } from '../core/util.js';
import { icon } from '../core/icons.js';
import { Seg, Switch, SliderRow, toast, dialog } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Vehicle } from '../core/vehicle.js';
import { WireView } from '../gfx/wire.js';
import { buildCarMesh, G } from '../gfx/carmesh.js';

const DRIVE_MODES = [
  { id: 'eco', label: 'Eco', icon: 'bolt', c: '#3dffa8' },
  { id: 'comfort', label: 'Comfort', icon: 'seat', c: '#22d3ee' },
  { id: 'sport', label: 'Sport', icon: 'gauge', c: '#ff6a1a' },
  { id: 'track', label: 'Track', icon: 'flag', c: '#ff2d46' },
];

OS.register({
  id: 'vehicle', name: 'Vehicle', category: 'Vehicle', version: '1.1.0', size: 20, rating: 4.8, dev: 'Frontier Motorsport', system: true,
  icon: { bg: ['#1d2a33', '#0c1217'] },
  desc: 'Live vehicle status: x-ray hologram, tyre pressures & temperatures, doors and locks, lights, drive modes, climate, trip computer and parking sensors.',
  create(ctx) {
    const root = ctx.root; root.classList.add('veh');
    const s = Vehicle.s;
    const units = () => Settings.get('system.units') === 'imperial';
    const spd = (v) => (units() ? Math.round(v * 0.621) : Math.round(v));
    const dist = (v) => (units() ? (v * 0.621).toFixed(1) + ' mi' : v.toFixed(1) + ' km');
    const temp = (v) => (Settings.get('system.tempUnit') === 'F' ? Math.round(v * 9 / 5 + 32) + '°F' : v.toFixed(1) + '°');

    /* ---------------- left: hologram stage ---------------- */
    const stage = h('div.veh-stage.hud-frame');
    const cv = h('canvas.veh-canvas');
    const view = new WireView(cv, { mesh: buildCarMesh(Vehicle.config), yaw: 0.8, pitch: 0.5, dist: 8.2, target: [0, 0.4, 0] });
    const head = h('div.veh-head');
    const tireEls = ['FL', 'FR', 'RL', 'RR'].map((n) => h('div.veh-tire', { dataset: { pos: n } }));
    const gauges = h('div.veh-gauges');
    stage.append(cv, head, ...tireEls, gauges);
    const colorize = () => {
      const lay = Vehicle.config.drivetrain.layout;
      const doorOpen = Object.values(s.doors).some(Boolean);
      view.setColors({ [G.BODY]: [doorOpen ? '#ff8a1a' : '#2ee6d6', 0.6], [G.GLASS]: ['#2ee6d6', 0.28], [G.FRAME]: ['#2e7bff', 0.22], [G.ENGINE]: ['#3dffa8', 0.8], [G.GEARBOX]: ['#3dffa8', 0.65], [G.DRIVE_F]: ['#3dffa8', lay === 'RWD' ? 0.08 : 0.65], [G.DRIVE_R]: ['#3dffa8', lay === 'FWD' ? 0.08 : 0.65], [G.SUSP]: ['#3dffa8', 0.45], [G.BRAKES]: [Vehicle.paint.zones.calipers, 0.6], [G.FL]: [tireCol(0), 0.95], [G.FR]: [tireCol(1), 0.95], [G.RL]: [tireCol(2), 0.95], [G.RR]: [tireCol(3), 0.95], [G.AERO]: ['#2ee6d6', 0.6], [G.INTERIOR]: ['#2ee6d6', 0.18], [G.GROUND]: ['#2ee6d6', 0.22] });
    };
    const tireCol = (i) => { const t = s.tires[i], target = Vehicle.config.tires.pressure[i]; return Math.abs(t.p - target) > 0.25 ? '#ff3b4e' : t.t > 70 ? '#ff8a1a' : '#2ee6d6'; };
    const viewSeg = Seg([{ id: '3d', label: '3D' }, { id: 'top', label: 'Top' }, { id: 'side', label: 'Side' }], '3d', (v) => { const p = { '3d': [0.8, 0.5, 8.2], top: [0, 1.5, 8.6], side: [1.57, 0.08, 7.4] }[v]; view.view(...p); });
    head.append(h('div.grow', h('div.h1', { id: 'veh-name' }), h('div.dim', { id: 'veh-sub' })), viewSeg);

    /* ---------------- right: tabbed panel ---------------- */
    const panel = h('div.veh-panel');
    const body = h('div.veh-body.scroll');
    let tab = 'status';
    const tabs = Seg([{ id: 'status', label: 'Status', icon: 'car' }, { id: 'climate', label: 'Climate', icon: 'fan' }, { id: 'trip', label: 'Trip', icon: 'route' }, { id: 'sensors', label: 'Sensors', icon: 'crosshair' }], tab, (v) => { tab = v; render(); }, 'block');
    panel.append(tabs, body);
    root.append(stage, panel);

    const card = (title, ...kids) => h('div.card.veh-card', title ? h('div.cap', title) : null, ...kids);
    const toggle = (ic, label, on, fn, cls = '') => { const b = h('button.veh-tog' + (on ? '.on' : '') + cls, { html: `${icon(ic)}<span>${label}</span>` }); b.onclick = () => { Sound.tick(); fn(); render(); colorize(); }; return b; };

    const R = {
      status() {
        const locked = s.locked;
        const lock = h('button.veh-lock' + (locked ? '.on' : ''), { html: `${icon(locked ? 'lock' : 'unlock')}<b>${locked ? 'Locked' : 'Unlocked'}</b><span>Tap to ${locked ? 'unlock' : 'lock'}</span>` });
        lock.onclick = () => { s.locked = !s.locked; if (s.locked) Object.keys(s.doors).forEach((k) => (s.doors[k] = false)); Sound.blip('alerts', s.locked ? 900 : 600, 0.12, 'square', 0.08); toast(s.locked ? 'Vehicle locked' : 'Vehicle unlocked'); Vehicle.emit('state', s); render(); colorize(); };
        const doors = h('div.veh-doors');
        [['fl', 'Front left'], ['fr', 'Front right'], ['rl', 'Rear left'], ['rr', 'Rear right'], ['hood', 'Bonnet'], ['trunk', 'Boot']].forEach(([k, l]) => doors.append(toggle('door', l, s.doors[k], () => { if (s.locked) { Sound.error(); return toast('Unlock the vehicle first'); } s.doors[k] = !s.doors[k]; Vehicle.emit('state', s); })));
        const lights = Seg([{ id: 'off', label: 'Off' }, { id: 'auto', label: 'Auto' }, { id: 'low', label: 'Low' }, { id: 'high', label: 'High' }], s.lights, (v) => { s.lights = v; Vehicle.emit('state', s); }, 'block');
        const modes = h('div.veh-modes');
        DRIVE_MODES.forEach((m) => { const b = h('button.veh-mode' + (s.driveMode === m.id ? '.on' : ''), { html: `${icon(m.icon)}<b>${m.label}</b>`, style: '--c:' + m.c }); b.onclick = () => { Sound.tick(); s.driveMode = m.id; Vehicle.emit('state', s); render(); }; modes.append(b); });
        const fuel = h('div.veh-fuel', { html: `<div class="row"><span class="cap grow">Fuel</span><b class="num">${Math.round(s.fuel * 100)}%</b></div><div class="progress"><i style="width:${s.fuel * 100}%"></i></div><div class="row"><span class="dim grow">${units() ? Math.round(Vehicle.rangeKm * 0.621) + ' mi' : Vehicle.rangeKm + ' km'} range</span><span class="tag accent">${icon('fuel')} Refuel</span></div>` });
        fuel.style.cursor = 'pointer'; fuel.onclick = () => OS.launch('exchange', { tab: 'materials' });
        const drive = h('button.btn.lg.block' + (Vehicle.driving ? '.danger' : '.primary'), { html: icon(Vehicle.driving ? 'stop' : 'play') + (Vehicle.driving ? 'End test drive' : 'Start test drive') });
        drive.onclick = () => { testDrive(!Vehicle.driving); render(); };
        return [
          h('div.row.veh-top', lock, fuel),
          card('Drive mode', modes),
          card('Doors', doors),
          card('Exterior lights', lights),
          card('Simulation', h('div.dim', 'Drive the vehicle model to see live speed, gears, RPM and tyre temps. Audio can follow it (“Link to vehicle”).'), drive),
        ];
      },
      climate() {
        const zone = (side) => {
          const key = side === 'L' ? 'cabinL' : 'cabinR', seat = side === 'L' ? 'seatHeatL' : 'seatHeatR';
          const t = h('div.veh-ctemp.num', temp(s[key]));
          const adj = (d) => { s[key] = clamp(s[key] + d, 16, 30); if (s.sync) { s.cabinL = s.cabinR = s[key]; } Vehicle.emit('climate'); render(); };
          const seatB = h('button.veh-tog' + (s[seat] ? '.on' : ''), { html: `${icon('seat')}<span>Seat ${['off', 'low', 'med', 'high'][s[seat]]}</span>` });
          seatB.onclick = () => { Sound.tick(); s[seat] = (s[seat] + 1) % 4; Vehicle.emit('climate'); render(); };
          return card(side === 'L' ? 'Driver' : 'Passenger', h('div.row.veh-cz', h('button.icon-btn.lg', { html: icon('minus'), onclick: () => adj(-0.5) }), t, h('button.icon-btn.lg', { html: icon('plus'), onclick: () => adj(0.5) })), seatB);
        };
        const sw = (k, l, ic) => toggle(ic, l, !!s[k], () => { s[k] = !s[k]; if (k === 'sync' && s.sync) s.cabinR = s.cabinL; Vehicle.emit('climate'); });
        return [
          h('div.row.veh-zones', zone('L'), zone('R')),
          card('Fan', SliderRow('Speed', { min: 0, max: 7, step: 1, value: s.fan, onInput: (v) => { s.fan = v; Vehicle.emit('climate'); } }, (v) => (v ? v : 'Off'))),
          card('Controls', h('div.veh-doors', sw('ac', 'A/C', 'thermo'), sw('auto', 'Auto', 'refresh'), sw('recirc', 'Recirculate', 'refresh'), sw('defrost', 'Defrost', 'wind'), sw('sync', 'Sync', 'copy'), sw('wheelHeat', 'Wheel heat', 'steering'))),
          card('Outside', h('div.row', h('div.h1.num', temp(s.outside)), h('div.dim', 'Ambient · humidity 41%'))),
        ];
      },
      trip() {
        const trips = Store.get('veh.trips', []);
        const st = (l, v, u) => h('div.veh-stat', h('span.cap', l), h('b.num', v), u ? h('small', u) : null);
        const reset = h('button.btn', { html: icon('refresh') + 'Reset trip' });
        reset.onclick = async () => { if (await dialog({ title: 'Reset trip A?', buttons: [{ id: 'n', label: 'Cancel' }, { id: 'y', label: 'Reset', danger: true }] }) === 'y') { if (s.trip > 0.1) Store.set('veh.trips', [{ km: s.trip, at: Date.now() }, ...trips].slice(0, 8)); s.trip = 0; render(); } };
        return [
          card('Trip A', h('div.veh-stats', st('Distance', dist(s.trip)), st('Odometer', Math.round(units() ? s.odo * 0.621 : s.odo).toLocaleString(), units() ? 'mi' : 'km'), st('Speed', spd(s.speed), units() ? 'mph' : 'km/h'), st('Gear', s.gear === 'D' ? 'D' + s.gearIdx : s.gear), st('RPM', Math.round(s.rpm)), st('Consumption', (8.4 + Vehicle.config.engine.boost * 1.6).toFixed(1), 'L/100km')), reset),
          card('Previous trips', trips.length ? h('div.col', ...trips.map((t) => h('div.row.veh-trip', el(icon('route')), h('div.grow', dist(t.km)), h('span.faint', new Date(t.at).toLocaleDateString())))) : h('div.dim', 'No saved trips.')),
          card('Service', h('div.veh-stats', st('Next service', '8,420', 'km'), st('Oil life', '74', '%'), st('Brake pads', Vehicle.config.brakes.discs === 'carbon' ? '91' : '62', '%'))),
        ];
      },
      sensors() {
        const radial = h('canvas.veh-radial'), gm = h('canvas.veh-gmeter');
        sensorsCanvas = { radial, gm };
        return [card('Parking sensors', radial), card('G-meter', gm, h('div.dim', 'Live lateral / longitudinal acceleration')),
          h('button.btn.primary', { style: 'grid-column:1/-1;justify-self:start', onclick: () => OS.launch('sensors') }, 'Open the Sensors app — radar, off-road, tyres, chassis & diagnostics')];
      },
    };
    let sensorsCanvas = null;
    const render = () => { sensorsCanvas = null; body.innerHTML = ''; body.append(...R[tab]()); };

    // test drive: varying target speed + steering
    let driveT = 0;
    const testDrive = (on) => {
      if (on && s.locked) { s.locked = false; }
      Vehicle.driving = on; if (!on) Vehicle.targetSpeed = 0;
      toast(on ? 'Test drive started' : 'Test drive ended');
    };

    const updStage = () => {
      $(head, '#veh-name').textContent = Vehicle.config.name;
      $(head, '#veh-sub').textContent = `${Vehicle.config.drivetrain.layout} · ${Vehicle.config.gearbox.mode === 'auto' ? 'Automatic' : 'Manual'} ${Vehicle.config.gearbox.gears}-speed · ${s.driveMode.toUpperCase()}`;
      s.tires.forEach((t, i) => { const bad = Math.abs(t.p - Vehicle.config.tires.pressure[i]) > 0.25; tireEls[i].className = 'veh-tire' + (bad ? ' bad' : t.t > 70 ? ' hot' : ''); tireEls[i].innerHTML = `<span class="cap">${['FL', 'FR', 'RL', 'RR'][i]}</span><b class="num">${t.p.toFixed(2)}</b><small>bar</small><span class="dim">${Math.round(t.t)}°C</span>`; });
      gauges.innerHTML = `<div><span class="cap">Speed</span><b class="num">${spd(s.speed)}</b><small>${units() ? 'mph' : 'km/h'}</small></div><div><span class="cap">Gear</span><b class="num">${s.gear === 'D' ? s.gearIdx : s.gear}</b></div><div><span class="cap">RPM</span><b class="num">${Math.round(s.rpm)}</b></div><div><span class="cap">Range</span><b class="num">${units() ? Math.round(Vehicle.rangeKm * 0.621) : Vehicle.rangeKm}</b><small>${units() ? 'mi' : 'km'}</small></div>`;
    };
    let tt = 0;
    const rm = Loop.add((dt) => {
      if (Vehicle.driving) {
        driveT += dt;
        Vehicle.targetSpeed = 60 + Math.sin(driveT * 0.18) * 45 + Math.sin(driveT * 0.05) * 30;
        s.steer = Math.sin(driveT * 0.4) * 0.6;
        // parking sensors drift as traffic moves
        s.parking = s.parking.map((v, i) => clamp(v + Math.sin(driveT * 0.7 + i) * dt * 0.4, 0.25, 2.5));
      }
      if (!ctx.visible) return;
      tt += dt;
      if (tt > 0.25) { tt = 0; updStage(); if (tab === 'trip') { const b = body.scrollTop; render(); body.scrollTop = b; } }
      if (sensorsCanvas) drawSensors(sensorsCanvas);
    });
    ctx.own(() => { Loop.remove(rm); view.destroy(); });
    ctx.own(Vehicle.on('config', () => { view.setMesh(buildCarMesh(Vehicle.config)); colorize(); updStage(); }));
    ctx.own(Vehicle.on('paint', colorize));
    ctx.own(Vehicle.on('state', colorize));
    ctx.own(Vehicle.on('climate', () => { if (tab === 'climate' && ctx.visible) render(); }));

    function drawSensors({ radial, gm }) {
      const acc = getComputedStyle(document.getElementById('device')).getPropertyValue('--accent').trim();
      { // radial parking view (Opel-style concentric arcs around the car)
        const { w, h: H, ratio } = fitCanvas(radial); const g = radial.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, H);
        const cx = w / 2, cy = H / 2, cw = 64, ch = 140;
        // 8 sectors: 4 front (angles around -90°) and 4 rear (around 90°)
        const sectors = [[-150, -120], [-120, -90], [-90, -60], [-60, -30], [30, 60], [60, 90], [90, 120], [120, 150]];
        sectors.forEach(([a0, a1], i) => {
          const d = s.parking[i];
          for (let r = 0; r < 4; r++) {
            const lit = d < 2.4 - r * 0.55;
            const col = r >= 3 ? '#ff3b4e' : r >= 2 ? '#ff8a1a' : r >= 1 ? '#e8d84a' : '#3dffa8';
            g.strokeStyle = lit ? col : 'rgba(255,255,255,.07)'; g.lineWidth = 12; g.shadowColor = col; g.shadowBlur = lit ? 10 : 0;
            const rad = 170 - r * 22;
            g.beginPath(); g.ellipse(cx, cy, rad * 0.78, rad, 0, (a0 + 2) * Math.PI / 180, (a1 - 2) * Math.PI / 180); g.stroke();
          }
          g.shadowBlur = 0;
        });
        g.fillStyle = '#1b1f26'; g.strokeStyle = acc; g.lineWidth = 2; g.beginPath(); g.roundRect(cx - cw / 2, cy - ch / 2, cw, ch, 22); g.fill(); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.15)'; g.beginPath(); g.roundRect(cx - cw / 2 + 8, cy - ch / 2 + 30, cw - 16, 26, 6); g.fill(); g.beginPath(); g.roundRect(cx - cw / 2 + 8, cy + ch / 2 - 46, cw - 16, 20, 6); g.fill();
        const mn = Math.min(...s.parking.slice(0, 4)), mr = Math.min(...s.parking.slice(4));
        g.fillStyle = '#fff'; g.font = '600 22px Rajdhani'; g.textAlign = 'left'; g.textBaseline = 'top';
        g.fillText(`Front ${mn.toFixed(1)} m`, 16, 12); g.textBaseline = 'bottom'; g.fillText(`Rear ${mr.toFixed(1)} m`, 16, H - 12);
      }
      { // G-meter
        const { w, h: H, ratio } = fitCanvas(gm); const g = gm.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, H);
        const cx = w / 2, cy = H / 2, R = Math.min(w, H) / 2 - 14;
        g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1.5;
        for (let i = 1; i <= 3; i++) { g.beginPath(); g.arc(cx, cy, R * i / 3, 0, 7); g.stroke(); }
        g.beginPath(); g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.stroke();
        const x = cx + clamp(s.gLat / 1.5, -1, 1) * R, y = cy - clamp(s.gLong / 1.5, -1, 1) * R;
        g.fillStyle = acc; g.shadowColor = acc; g.shadowBlur = 16; g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); g.shadowBlur = 0;
        g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '600 18px Rajdhani'; g.textAlign = 'center'; g.fillText(`${Math.hypot(s.gLat, s.gLong).toFixed(2)} g`, cx, cy + R - 10);
      }
    }

    colorize(); updStage(); render();
    return { onResume() { updStage(); render(); }, onIntent(i) { if (i?.tab) { tab = i.tab; tabs.set(tab); render(); } } };
  },
});
