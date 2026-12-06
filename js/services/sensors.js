// Sensors service — the car's perception & chassis sensor suite as one live, simulated data model:
// 12 ultrasonic park sensors, 5 radars (front long-range + 4 corner), 5 cameras, IMU (pitch / roll /
// yaw / G), steering angle, GNSS + compass, barometric altitude, TPMS ×4, rain / light, outside
// temperature & humidity, air quality — plus the driver-controlled chassis components (locking
// differentials, rear-wheel steering, crab walk) and a front-to-rear self-test scan.
//
// A "scenario" (Garage, City, Trail, Highway) drives the simulation so every view has something
// meaningful to show. On a real car the same structure is filled from the CAN / Ethernet sensor
// gateway instead of _tick().
// C++ port: SensorHub (one struct, 30 Hz update) — field names map 1:1.
import { Store, Emitter } from '../core/store.js';
import { Loop, clamp, lerp } from '../core/util.js';
import { Vehicle } from '../core/vehicle.js';

/** Ultrasonic sensor layout, front (index 0–5) then rear (6–11), left → right. */
export const US = [
  { id: 'FLS', name: 'Front left side', end: 'F' }, { id: 'FL', name: 'Front left', end: 'F' }, { id: 'FCL', name: 'Front centre-left', end: 'F' },
  { id: 'FCR', name: 'Front centre-right', end: 'F' }, { id: 'FR', name: 'Front right', end: 'F' }, { id: 'FRS', name: 'Front right side', end: 'F' },
  { id: 'RLS', name: 'Rear left side', end: 'R' }, { id: 'RL', name: 'Rear left', end: 'R' }, { id: 'RCL', name: 'Rear centre-left', end: 'R' },
  { id: 'RCR', name: 'Rear centre-right', end: 'R' }, { id: 'RR', name: 'Rear right', end: 'R' }, { id: 'RRS', name: 'Rear right side', end: 'R' },
];
export const US_MAX = 250; // cm — beyond this no echo

export const SCENARIOS = [
  { id: 'garage', name: 'Garage', icon: 'parking', desc: 'Creeping into a tight garage — wall ahead, pillar behind, cross traffic in the aisle.' },
  { id: 'city', name: 'City', icon: 'traffic', desc: 'Parallel parking on a busy street — kerb, cars ahead and behind, a pedestrian crossing.' },
  { id: 'trail', name: 'Trail', icon: 'compass', desc: 'Rock crawling at altitude — steep pitch and roll, aired-down tyres, lockers.' },
  { id: 'highway', name: 'Highway', icon: 'route', desc: 'Cruising at 110 km/h in drizzle — lead car, blind-spot traffic, a truck ahead.' },
];

/** Sensor inventory (for Diagnostics). `y` = longitudinal position, 0 front bumper → 1 rear bumper. */
export const INVENTORY = [
  ...US.map((u, i) => ({ id: 'us:' + u.id, group: 'Ultrasonic', name: u.name, y: u.end === 'F' ? 0.02 : 0.98, x: [-1, -0.62, -0.2, 0.2, 0.62, 1][i % 6] })),
  { id: 'radar:FLR', group: 'Radar', name: 'Front long-range radar · 77 GHz', y: 0.01, x: 0 },
  { id: 'radar:CFL', group: 'Radar', name: 'Corner radar front-left', y: 0.06, x: -0.9 },
  { id: 'radar:CFR', group: 'Radar', name: 'Corner radar front-right', y: 0.06, x: 0.9 },
  { id: 'radar:CRL', group: 'Radar', name: 'Corner radar rear-left', y: 0.95, x: -0.9 },
  { id: 'radar:CRR', group: 'Radar', name: 'Corner radar rear-right', y: 0.95, x: 0.9 },
  { id: 'cam:F', group: 'Camera', name: 'Front camera · grille', y: 0.03, x: 0 },
  { id: 'cam:L', group: 'Camera', name: 'Left mirror camera', y: 0.36, x: -1 },
  { id: 'cam:R', group: 'Camera', name: 'Right mirror camera', y: 0.36, x: 1 },
  { id: 'cam:U', group: 'Camera', name: 'Underbody camera', y: 0.3, x: 0 },
  { id: 'cam:B', group: 'Camera', name: 'Rear camera · tailgate', y: 0.99, x: 0 },
  { id: 'imu', group: 'Chassis', name: 'IMU · 6-axis (pitch, roll, yaw, G)', y: 0.5, x: 0 },
  { id: 'steer', group: 'Chassis', name: 'Steering angle sensor', y: 0.3, x: -0.3 },
  { id: 'gnss', group: 'Chassis', name: 'GNSS + compass', y: 0.45, x: 0.1 },
  ...['FL', 'FR', 'RL', 'RR'].map((p, i) => ({ id: 'tpms:' + p, group: 'TPMS', name: `Tyre pressure ${p}`, y: i < 2 ? 0.18 : 0.8, x: i % 2 ? 0.95 : -0.95 })),
  { id: 'env:baro', group: 'Environment', name: 'Barometric altimeter', y: 0.42, x: 0 },
  { id: 'env:rain', group: 'Environment', name: 'Rain & light sensor', y: 0.33, x: 0 },
  { id: 'env:temp', group: 'Environment', name: 'Outside temperature & humidity', y: 0.12, x: 0.6 },
  { id: 'env:aq', group: 'Environment', name: 'Air quality · PM2.5', y: 0.15, x: -0.4 },
];

const P = { bar2psi: 14.5038 };
const TREAD = [6.8, 6.9, 5.2, 5.4], TPMS_BATT = [92, 88, 95, 90];
const GPS = { garage: [51.21932, 4.40256], city: [51.18103, 4.39744], trail: [46.53412, 7.96211], highway: [51.08655, 4.36912] };
const ALT = { garage: 12, city: 36.4, trail: 1965, highway: 18 };

class SensorsImpl extends Emitter {
  constructor() {
    super();
    const st = Store.get('sensors', {});
    this.scenario = SCENARIOS.some((s) => s.id === st.scenario) ? st.scenario : 'garage';
    this.prefs = { beep: true, autoPark: true, sens: 'normal', bsd: true, rcta: true, fcw: 'normal', units: 'psi', ...(st.prefs || {}) };
    this.chassis = { diffF: false, diffC: false, diffR: false, rws: 'auto', crab: false, ...(st.chassis || {}) };
    this.t = 0;
    this.us = new Array(12).fill(null);
    this.speed = 0; this.steer = 0; this.heading = 117; this.pitch = 0; this.roll = 0; this.gLat = 0; this.gLong = 0; this.drift = 0; this.maxDrift = 0; this.yawRate = 0;
    this.alt = ALT[this.scenario]; this.altHist = Array.from({ length: 90 }, (_, i) => this.alt + Math.sin(i * 0.21) * 3);
    this.targets = []; this.bsdL = false; this.bsdR = false; this.rcta = null; this.aeb = 'ready';
    this.env = { temp: 23, hum: 48, rain: 0, lux: 12000, aq: 14, uv: 3 };
    this.torque = { f: 0.4, r: 0.6, regen: 0 };
    this.scan = null; this.lastScan = Store.get('sensors.lastScan', null);
    this._acc = 0;
    Loop.add((dt) => this._tick(dt));
  }
  save() { Store.set('sensors', { scenario: this.scenario, prefs: this.prefs, chassis: this.chassis }); }
  setScenario(id) { if (id === this.scenario) return; this.scenario = id; this.alt = ALT[id]; this.altHist = this.altHist.map(() => ALT[id]); this.maxDrift = 0; this.save(); this.emit('scenario', id); }
  setPref(k, v) { this.prefs[k] = v; this.save(); this.emit('prefs'); }
  setChassis(k, v) { this.chassis[k] = v; if (k === 'crab' && v) this.chassis.rws = 'on'; if (k === 'rws' && v !== 'on') this.chassis.crab = false; this.save(); this.emit('chassis'); }

  /* ---------------- derived helpers ---------------- */
  get parkActive() { return this.speed < 15; }
  /** Thresholds in cm for the 4 bands (inner → outer), scaled by sensitivity. */
  get bands() { const k = { near: 0.8, normal: 1, far: 1.25 }[this.prefs.sens] || 1; return [30, 60, 100, 150].map((v) => Math.round(v * k)); }
  zone(cm) { if (cm == null) return 4; const b = this.bands; return cm <= b[0] ? 0 : cm <= b[1] ? 1 : cm <= b[2] ? 2 : cm <= b[3] ? 3 : 4; }
  nearest(end) { let best = null; this.us.forEach((d, i) => { if (d == null || (end && US[i].end !== end)) return; if (!best || d < best.cm) best = { cm: d, i, s: US[i] }; }); return best; }
  get coords() { const [la, lo] = GPS[this.scenario]; const d = this.t * 0.000004 * this.speed; return { lat: la + d * Math.cos(this.heading * Math.PI / 180), lon: lo + d * Math.sin(this.heading * Math.PI / 180) }; }
  get baro() { return 101.325 * Math.pow(1 - 2.25577e-5 * this.alt, 5.25588); }
  tyres() {
    return Vehicle.s.tires.map((t, i) => {
      const target = Vehicle.config.tires.pressure[i];
      const p = t.p - (this.scenario === 'trail' && i === 0 ? 0.62 : 0); // trail: slow puncture on FL
      const psi = p * P.bar2psi, tpsi = target * P.bar2psi;
      const state = psi < tpsi * 0.6 ? 'crit' : psi < tpsi * 0.85 ? 'low' : t.t > 85 ? 'hot' : 'ok';
      return { pos: ['FL', 'FR', 'RL', 'RR'][i], bar: p, psi, kpa: p * 100, target, tpsi, temp: t.t, tread: TREAD[i], batt: TPMS_BATT[i], state };
    });
  }
  fmtP(bar, unit = this.prefs.units) { return unit === 'kpa' ? Math.round(bar * 100) : unit === 'bar' ? bar.toFixed(2) : Math.round(bar * P.bar2psi); }
  unitLabel(unit = this.prefs.units) { return { psi: 'PSI', kpa: 'kPa', bar: 'bar' }[unit]; }
  /** Health of every inventory sensor in the current conditions. */
  health(id) {
    if (this.scenario === 'trail' && id === 'cam:B') return { s: 'warn', note: 'Lens dirty — mud on rear camera' };
    if (this.scenario === 'highway' && id === 'radar:FLR' && this.env.rain > 0.2) return { s: 'warn', note: 'Range reduced by rain (≈ 170 m)' };
    if (id.startsWith('tpms:')) { const t = this.tyres()[['FL', 'FR', 'RL', 'RR'].indexOf(id.slice(5))]; if (t.state === 'crit' || t.state === 'low') return { s: 'info', note: `Pressure ${Math.round(t.psi)} PSI — ${t.state === 'crit' ? 'aired down' : 'below target'}` }; }
    if (id.startsWith('us:') && !this.parkActive) return { s: 'off', note: 'Standby above 15 km/h' };
    if (id === 'radar:CRL' && !this.prefs.rcta && !this.prefs.bsd) return { s: 'off', note: 'Disabled in settings' };
    return { s: 'ok', note: '' };
  }
  get summary() { const hs = INVENTORY.map((s) => this.health(s.id).s); return { total: INVENTORY.length, ok: hs.filter((s) => s === 'ok').length, warn: hs.filter((s) => s === 'warn').length, off: hs.filter((s) => s === 'off').length, info: hs.filter((s) => s === 'info').length, get pass() { return this.total - this.warn; } }; }

  startScan() { if (this.scan) return; this.scan = { p: 0, done: new Set() }; this.emit('scan'); }

  /* ---------------- simulation ---------------- */
  _tick(dt) {
    this.t += dt; const t = this.t, sc = this.scenario;
    const wob = (f, a, o = 0) => Math.sin(t * f + o) * a;
    // vehicle motion per scenario
    const tgtSpeed = sc === 'garage' ? 2.5 + wob(0.25, 2.2) : sc === 'city' ? Math.max(0, 6 + wob(0.18, 7)) : sc === 'trail' ? 6 + wob(0.4, 3) : 110 + wob(0.07, 6);
    const prevSpeed = this.speed;
    this.speed = Vehicle.driving ? Vehicle.s.speed : lerp(this.speed, tgtSpeed, Math.min(1, dt * 1.5));
    const acc = (this.speed - prevSpeed) / 3.6 / Math.max(dt, 1e-3);
    this.steer = sc === 'trail' ? 18 + wob(0.3, 9) : sc === 'city' ? wob(0.22, 28) : sc === 'garage' ? wob(0.17, 6) : wob(0.11, 2.5);
    this.heading = (this.heading + this.steer * this.speed * dt * 0.0045 + 360) % 360;
    if (sc !== 'highway' && sc !== 'city') this.heading = lerp(this.heading, 117 + wob(0.05, 12), dt * 0.2);
    this.pitch = lerp(this.pitch, sc === 'trail' ? 12 + wob(0.33, 4) : wob(0.3, 0.6) - acc * 0.25, dt * 2);
    this.roll = lerp(this.roll, sc === 'trail' ? 18 * Math.sin(t * 0.21) + wob(0.9, 1.5) : wob(0.4, 0.8) - this.gLat * 3, dt * 2);
    this.gLat = lerp(this.gLat, clamp(this.steer * this.speed * 0.0004, -1.2, 1.2) + wob(1.7, 0.03), dt * 3);
    this.gLong = lerp(this.gLong, acc / 9.81, dt * 3);
    this.yawRate = this.steer * this.speed * 0.012;
    this.drift = sc === 'trail' ? Math.abs(wob(0.37, 9)) + 2 : sc === 'highway' ? Math.abs(wob(0.2, 0.8)) : Math.abs(wob(0.3, 2.5));
    this.maxDrift = Math.max(this.maxDrift, this.drift);
    // altitude & barometer
    const altTarget = ALT[sc] + (sc === 'trail' ? wob(0.06, 60) + wob(0.017, 40) : wob(0.08, 2.5));
    this.alt = lerp(this.alt, altTarget, dt * 0.6);
    this._acc += dt; if (this._acc > 1) { this._acc = 0; this.altHist.push(this.alt); this.altHist.shift(); }
    // environment
    const E = this.env, eT = { garage: [18, 55, 0, 60, 18, 0], city: [23, 48, 0, 14000, 22, 4], trail: [9, 34, 0, 52000, 4, 8], highway: [14, 86, 0.35 + wob(0.2, 0.15), 6000, 12, 1] }[sc];
    E.temp = lerp(E.temp, eT[0] + wob(0.03, 0.4), dt * 0.5); E.hum = lerp(E.hum, eT[1], dt * 0.5); E.rain = lerp(E.rain, eT[2], dt); E.lux = lerp(E.lux, eT[3], dt); E.aq = lerp(E.aq, eT[4] + wob(0.5, 2), dt); E.uv = eT[5];
    // ultrasonic echoes (cm)
    const us = new Array(12).fill(null);
    if (this.speed < 15) {
      const n = (v) => Math.max(8, v + wob(7.3, 1.2) + (Math.random() - 0.5) * 1.5);
      if (sc === 'garage') {
        const wall = 70 + wob(0.25, 52); us[2] = n(wall); us[3] = n(wall + 2); us[1] = n(wall + 16); us[4] = n(wall + 18); us[0] = n(wall + 70); us[5] = n(wall + 74);
        const pil = 48 + wob(0.19, 14); us[10] = n(pil); us[11] = n(pil + 26); us[9] = n(pil + 38);
        us[6] = n(165);
      } else if (sc === 'city') {
        const kerb = 32 + wob(0.15, 6); us[5] = n(kerb); us[11] = n(kerb + 4);
        const behind = 62 + wob(0.2, 28); us[8] = n(behind); us[9] = n(behind + 3); us[7] = n(behind + 14); us[10] = n(behind + 12);
        const ahead = 118 + wob(0.2, 22, 1.2); us[2] = n(ahead); us[3] = n(ahead + 4); us[4] = n(ahead + 12);
      } else if (sc === 'trail') {
        const rock = 44 + wob(0.33, 16); us[1] = n(rock); us[0] = n(rock + 10); us[2] = n(rock + 26);
        us[7] = n(108 + wob(0.4, 10)); us[6] = n(140);
      }
    }
    this.us = us.map((v) => (v == null || v > US_MAX ? null : Math.round(v)));
    // radar targets (x lateral m, + right; y longitudinal m, + ahead)
    const T = [];
    if (sc === 'highway') {
      T.push({ id: 'T1', kind: 'car', x: 0, y: 42 + wob(0.15, 6), dv: -3 + wob(0.15, 3), src: 'FLR' });
      const by = ((t * 3.2) % 46) - 22; T.push({ id: 'T2', kind: 'car', x: -3.6, y: by, dv: 11, src: by < 4 ? 'CRL' : 'CFL' });
      T.push({ id: 'T3', kind: 'truck', x: 3.6, y: 74 + wob(0.05, 8), dv: -18, src: 'FLR', l: 12 });
      T.push({ id: 'T4', kind: 'car', x: 3.6, y: -34 + wob(0.12, 6), dv: 4, src: 'CRR' });
    } else if (sc === 'city') {
      T.push({ id: 'T1', kind: 'car', x: 0.2, y: 11 + wob(0.2, 2), dv: -1, src: 'FLR' });
      const px = ((t * 1.3) % 14) - 7; T.push({ id: 'P1', kind: 'ped', x: px, y: 24, dv: 0, src: 'FLR' });
      T.push({ id: 'T2', kind: 'car', x: 3.2, y: 4, dv: 0, src: 'CFR', parked: true }); T.push({ id: 'T3', kind: 'car', x: 3.2, y: -7, dv: 0, src: 'CRR', parked: true });
      T.push({ id: 'B1', kind: 'bike', x: -2.4, y: -14 + ((t * 2.4) % 30), dv: 8, src: 'CRL' });
    } else if (sc === 'garage') {
      const cx = ((t * 2.2) % 30) - 15; T.push({ id: 'X1', kind: 'car', x: cx, y: -7.5, dv: 7, src: cx < 0 ? 'CRL' : 'CRR', cross: true });
      T.push({ id: 'T1', kind: 'car', x: -2.8, y: 1, dv: 0, src: 'CFL', parked: true }); T.push({ id: 'T2', kind: 'car', x: 2.8, y: 1, dv: 0, src: 'CFR', parked: true });
    } else {
      T.push({ id: 'B1', kind: 'bike', x: 0.6 + wob(0.2, 0.6), y: 28 + wob(0.1, 6), dv: -1, src: 'FLR' });
    }
    for (const g of T) { g.d = Math.hypot(g.x, g.y); g.ttc = g.dv < -0.5 && g.y > 0 ? g.y / (-g.dv / 3.6) : null; }
    this.targets = T;
    const inBs = (g) => !g.parked && !g.cross && Math.abs(g.x) > 2 && Math.abs(g.x) < 5 && g.y > -9 && g.y < 3;
    this.bsdL = this.prefs.bsd && T.some((g) => g.x < 0 && inBs(g));
    this.bsdR = this.prefs.bsd && T.some((g) => g.x > 0 && inBs(g));
    const cross = T.find((g) => g.cross && Math.abs(g.x) < 12 && Math.abs(g.x) > 1.5);
    this.rcta = this.prefs.rcta && cross ? (cross.x < 0 ? 'L' : 'R') : null;
    const lead = T.find((g) => g.src === 'FLR' && Math.abs(g.x) < 1.6 && g.y > 0);
    this.aeb = lead && lead.y < (this.speed / 3.6) * 1.2 ? 'warn' : 'ready';
    // drivetrain torque split & regen
    const lockBias = (this.chassis.diffC ? 0.5 : sc === 'trail' ? 0.45 : 0.38);
    this.torque.f = lerp(this.torque.f, lockBias + wob(0.6, 0.04), dt * 2); this.torque.r = 1 - this.torque.f;
    this.torque.regen = lerp(this.torque.regen, acc < -0.2 ? clamp(-acc * 0.25, 0, 1) : 0, dt * 3);
    // self-test scan (front → rear sweep, ~6 s)
    if (this.scan) {
      this.scan.p += dt / 6;
      for (const s of INVENTORY) if (s.y <= this.scan.p) this.scan.done.add(s.id);
      if (this.scan.p >= 1.08) { const sm = this.summary; this.lastScan = { t: Date.now(), total: sm.total, ok: sm.ok, warn: sm.warn, off: sm.off, info: sm.info, pass: sm.pass }; Store.set('sensors.lastScan', this.lastScan); this.scan = null; this.emit('scandone', this.lastScan); }
    }
  }
}
export const Sensors = new SensorsImpl();
