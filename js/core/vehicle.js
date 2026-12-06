// Vehicle abstraction layer. In the browser it is a small simulation; in the C++ build this is the
// bridge to the game / vehicle bus (CAN, shared memory, or network replication).
import { Emitter, Store } from './store.js';
import { clamp, lerp, Loop } from './util.js';

export const DEFAULT_CONFIG = {
  name: 'Controlled Integrator',
  suspension: { rideF: 105, rideR: 112, springF: 85, springR: 95, bumpF: 6, reboundF: 7, bumpR: 6, reboundR: 8, arbF: 6, arbR: 4, camberF: -2.6, camberR: -1.8, toeF: 0.0, toeR: 0.15, travel: 'sport' },
  drivetrain: { layout: 'AWD', split: 35, diffFront: 'open', diffCenter: 'viscous', diffRear: 'lsd', preload: 60, lockAccel: 45, lockDecel: 25, tc: 4, esc: 'sport' },
  gearbox: { mode: 'auto', gears: 7, final: 3.7, ratios: [3.25, 2.21, 1.65, 1.29, 1.04, 0.86, 0.72], shiftRpm: 7300, style: 'sport', launch: true, paddles: true, clutch: 'dct' },
  engine: { map: 'sport', boost: 1.3, limiter: 7900, response: 'sharp', power: 640 },
  tires: { compound: 'soft', pressure: [2.25, 2.25, 2.05, 2.05], widthF: 265, widthR: 325 },
  brakes: { bias: 57, pressure: 90, abs: 3, discs: 'carbon' },
  aero: { front: 4, rear: 6 },
  weight: 1490,
};
export const DEFAULT_PAINT = {
  zones: { body: '#d01a2a', roof: '#111317', hood: '#d01a2a', mirrors: '#111317', rims: '#22252b', calipers: '#ffb020', glass: '#0d1a24' },
  finish: 'metallic',
  livery: { pattern: 'stripes', color: '#f4f4f4', color2: '#111317', number: '27', numberOn: true },
  strokes: null,
};

const clone = (o) => JSON.parse(JSON.stringify(o));
function merge(def, v) { if (!v) return clone(def); const o = clone(def); for (const k in v) o[k] = (typeof def[k] === 'object' && !Array.isArray(def[k]) && def[k]) ? { ...def[k], ...v[k] } : v[k]; return o; }

class VehicleImpl extends Emitter {
  constructor() {
    super();
    this.config = merge(DEFAULT_CONFIG, Store.get('vehicle.config'));
    if (this.config.name === 'Frontier GT-R') this.config.name = DEFAULT_CONFIG.name; // migrate to the engine's reference vehicle
    this.paint = merge(DEFAULT_PAINT, Store.get('vehicle.paint'));
    this.s = {
      speed: 0, rpm: 850, gear: 'P', gearIdx: 0, throttle: 0, brake: 0, fuel: 0.68, odo: Store.get('vehicle.odo', 12873.4), trip: 0,
      tires: [0, 1, 2, 3].map((i) => ({ p: this.config.tires.pressure[i], t: 26 })),
      outside: 23, cabinL: 21.5, cabinR: 22, fan: 3, ac: true, heading: 117, pitch: 0, roll: 0, gLat: 0, gLong: 0, steer: 0,
      locked: true, doors: { fl: false, fr: false, rl: false, rr: false, hood: false, trunk: false }, lights: 'auto', driveMode: 'sport',
      parking: [1.8, 1.2, 1.4, 2.0, 2.0, 0.9, 0.6, 1.7], seatHeatL: 0, seatHeatR: 0,
    };
    this.targetSpeed = 0; this.driving = false; this.manualThrottle = null;
    this._t = 0;
    Loop.add((dt) => this._tick(dt));
  }
  saveConfig() { Store.set('vehicle.config', this.config); this.emit('config', this.config); }
  savePaint() { Store.set('vehicle.paint', this.paint); this.emit('paint', this.paint); }
  resetConfig() { this.config = clone(DEFAULT_CONFIG); this.saveConfig(); }
  set(k, v) { this.s[k] = v; this.emit('state', this.s); }

  /** Estimated performance figures derived from the setup (shown in the configurator). */
  performance(c = this.config) {
    const power = c.engine.power * ({ eco: 0.78, comfort: 0.9, sport: 1, track: 1.06 }[c.engine.map] || 1) * (0.85 + c.engine.boost * 0.12);
    const grip = ({ hard: 0.92, medium: 1, soft: 1.07, wet: 0.85 }[c.tires.compound] || 1);
    const awd = c.drivetrain.layout === 'AWD' ? 1 : c.drivetrain.layout === 'RWD' ? 0.9 : 0.82;
    const drag = 0.30 + (c.aero.front + c.aero.rear) * 0.012;
    const top = Math.round(Math.cbrt(power * 1000 / (0.5 * 1.2 * 2.0 * drag)) * 3.6 * 0.86 * (c.gearbox.final < 3.4 ? 1.04 : c.gearbox.final > 4 ? 0.95 : 1));
    const p2w = power / c.weight;
    const accel = +(Math.max(2.1, 1.25 / (p2w * awd * grip) + 0.6 + (c.gearbox.mode === 'manual' ? 0.15 : 0))).toFixed(1);
    const stiff = (c.suspension.springF + c.suspension.springR) / 2;
    const handling = clamp(Math.round(40 + grip * 25 + (c.aero.front + c.aero.rear) * 1.6 + (stiff - 60) * 0.18 + (c.suspension.arbF + c.suspension.arbR) * 0.6 - Math.abs(c.suspension.camberF + 2.5) * 3), 0, 100);
    const braking = clamp(Math.round(50 + grip * 18 + (c.brakes.discs === 'carbon' ? 12 : 4) + c.aero.front * 1.5 - Math.abs(c.brakes.bias - 58) * 1.2), 0, 100);
    const stability = clamp(Math.round(45 + c.aero.rear * 3.4 + (c.drivetrain.layout === 'AWD' ? 14 : 0) + c.drivetrain.tc * 2 - Math.abs(c.drivetrain.split - 40) * 0.15), 0, 100);
    const comfort = clamp(Math.round(100 - (stiff - 40) * 0.7 - (c.suspension.bumpF + c.suspension.bumpR) * 2 + (c.suspension.rideF - 90) * 0.4), 0, 100);
    return { power: Math.round(power), top, accel, handling, braking, stability, comfort, speedScore: clamp(Math.round((top - 200) / 1.6), 0, 100), accelScore: clamp(Math.round((6 - accel) * 25), 0, 100) };
  }

  ratios() { const g = this.config.gearbox; return g.ratios.slice(0, g.gears); }
  _tick(dt) {
    const s = this.s; this._t += dt;
    // target speed from navigation guidance (or manual throttle from the Audio rev simulator)
    const tgt = this.driving ? this.targetSpeed : 0;
    const accel = tgt > s.speed ? 9 : -14;
    const prev = s.speed;
    s.speed = clamp(s.speed + Math.sign(tgt - s.speed) * Math.min(Math.abs(tgt - s.speed), Math.abs(accel) * dt * 3.6 / 3.6 * 2.2), 0, 340);
    const a = (s.speed - prev) / 3.6 / Math.max(dt, 1e-3);
    s.gLong = lerp(s.gLong, a / 9.81, 0.1);
    s.throttle = clamp(a > 0.2 ? 0.3 + a * 0.15 : s.speed > 1 ? 0.12 : 0, 0, 1);
    // gears
    const ratios = this.ratios(), fin = this.config.gearbox.final;
    if (s.speed < 0.5 && !this.driving) { s.gear = 'P'; s.gearIdx = 0; }
    else {
      if (s.gear === 'P' || s.gear === 'N') { s.gear = 'D'; s.gearIdx = 1; }
      const wheelRpm = (s.speed / 3.6) / (2 * Math.PI * 0.34) * 60;
      let r = wheelRpm * ratios[s.gearIdx - 1] * fin;
      if (r > this.config.gearbox.shiftRpm * 0.62 && s.gearIdx < ratios.length) s.gearIdx++;
      else if (r < 1700 && s.gearIdx > 1) s.gearIdx--;
      r = wheelRpm * ratios[s.gearIdx - 1] * fin;
      s.rpm = lerp(s.rpm, Math.max(900, r), 0.2);
    }
    if (s.gear === 'P') s.rpm = lerp(s.rpm, 850 + Math.sin(this._t * 3) * 12, 0.1);
    s.odo += s.speed / 3600 * dt; s.trip += s.speed / 3600 * dt;
    s.fuel = Math.max(0.03, s.fuel - s.speed * dt * 1.5e-7);
    s.gLat = lerp(s.gLat, s.steer * s.speed * 0.0006, 0.1);
    s.roll = lerp(s.roll, -s.gLat * 4, 0.05); s.pitch = lerp(s.pitch, -s.gLong * 2.2 + Math.sin(this._t * 0.3) * 0.4, 0.05);
    for (let i = 0; i < 4; i++) { const t = s.tires[i]; const target = 26 + s.speed * 0.18 + (i < 2 ? 2 : 0); t.t = lerp(t.t, target, dt * 0.05); t.p = this.config.tires.pressure[i] + (t.t - 26) * 0.006; }
    if (Math.floor(this._t * 2) !== Math.floor((this._t - dt) * 2)) { this.emit('state', s); if (Math.floor(this._t) % 10 === 0) Store.set('vehicle.odo', s.odo); }
  }
  get rangeKm() { return Math.round(this.s.fuel * 640); }
}
export const Vehicle = new VehicleImpl();
