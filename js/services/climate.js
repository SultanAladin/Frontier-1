// Climate service — dual-zone automatic climate control of the vehicle.
// Owns the HVAC state and simulates the cabin: each zone's air temperature moves toward its set point
// at a rate set by the blower, A/C, recirculation and power, and drifts toward the outside air when the
// system is off. AUTO picks blower speed and air distribution from the zone error, like a real ECU.
// The legacy fields on Vehicle.s (cabinL/R, sync, fan, ac, seatHeatL/R) stay the source of truth for the
// set points, so the Control Centre tiles and the home widget keep working; everything emits
// Vehicle 'climate'.
// C++ port: ClimateService (HVAC ECU model) publishing on the vehicle bus.
import { Store, Emitter } from '../core/store.js';
import { Vehicle } from '../core/vehicle.js';
import { Loop, clamp } from '../core/util.js';

export const T_MIN = 16, T_MAX = 30;            // °C; 16 = LO (max cool), 30 = HI (max heat)
const DEF = {
  power: true, auto: true, recirc: false, maxAc: false, eco: false, defrostF: false, defrostR: false,
  flow: { face: true, feet: true, screen: false }, ventL: 0, ventR: 0, wheel: 0, ion: true,
};

class ClimateImpl extends Emitter {
  constructor() {
    super();
    const s = Store.get('climate', {});
    this.s = { ...structuredClone(DEF), ...s, flow: { ...DEF.flow, ...(s.flow || {}) } };
    const v = Vehicle.s, saved = Store.get('climate.vehicle', null);
    if (saved) Object.assign(v, saved);
    if (v.sync === undefined) v.sync = false;
    // simulated cabin air (°C) per zone: starts near outside, as if the car has been parked
    this.cabin = [v.outside + 2.5, v.outside + 2.8];
    this.autoFan = v.fan;
    Vehicle.on('climate', () => this._save());
    let acc = 0;
    Loop.add((dt) => { acc += dt; if (acc >= 0.25) { this._tick(acc); acc = 0; } });
  }
  get v() { return Vehicle.s; }
  _save() {
    Store.set('climate', this.s);
    const v = this.v; Store.set('climate.vehicle', { cabinL: v.cabinL, cabinR: v.cabinR, sync: v.sync, fan: v.fan, ac: v.ac, seatHeatL: v.seatHeatL, seatHeatR: v.seatHeatR });
  }
  /** Notify every listener (app, Control Centre, widget). */
  changed() { Vehicle.emit('climate'); this.emit('change'); }

  /* ------------------------------- actions ------------------------------- */
  setTemp(zone, t) {
    const v = this.v; t = clamp(Math.round(t * 2) / 2, T_MIN, T_MAX);
    if (zone === 0 || v.sync) v.cabinL = t;
    if (zone === 1 || v.sync) v.cabinR = t;
    if (!this.s.power) this.s.power = true;
    this.changed();
  }
  nudge(zone, d) { this.setTemp(zone, (zone ? this.v.cabinR : this.v.cabinL) + d); }
  setSync(on) { const v = this.v; v.sync = !!on; if (on) v.cabinR = v.cabinL; this.changed(); }
  setFan(n) { const v = this.v; v.fan = clamp(Math.round(n), 0, 7); this.s.auto = false; if (v.fan > 0) this.s.power = true; this.changed(); }
  set(k, val) {
    const s = this.s, v = this.v;
    if (k === 'ac') v.ac = !!val;
    else s[k] = val;
    if (k === 'maxAc' && val) { v.ac = true; s.recirc = true; s.power = true; s.auto = false; v.fan = 7; s.flow = { face: true, feet: false, screen: false }; }
    if (k === 'maxAc' && !val) s.recirc = false;
    if (k === 'defrostF' && val) { s.power = true; v.ac = true; s.recirc = false; }
    if (k === 'auto' && val) { s.power = true; s.maxAc = false; }
    if (k === 'power' && val && v.fan === 0) v.fan = 3;
    this.changed();
  }
  toggleFlow(k) {
    const f = this.s.flow; f[k] = !f[k];
    if (!f.face && !f.feet && !f.screen) f.face = true;
    this.s.auto = false; this.s.maxAc = false; this.changed();
  }
  cycleSeat(side, kind) {          // kind 'heat' | 'vent'; 0..3, heat and vent are exclusive
    const v = this.v, s = this.s, hk = side ? 'seatHeatR' : 'seatHeatL', vk = side ? 'ventR' : 'ventL';
    if (kind === 'heat') { v[hk] = (v[hk] + 1) % 4; if (v[hk]) s[vk] = 0; }
    else { s[vk] = (s[vk] + 1) % 4; if (s[vk]) v[hk] = 0; }
    this.changed();
  }
  cycleWheel() { this.s.wheel = (this.s.wheel + 1) % 4; this.changed(); }

  /* ------------------------------- derived ------------------------------- */
  /** Effective blower level 0..7 (AUTO computes it from the largest zone error). */
  fanLevel() {
    const s = this.s, v = this.v;
    if (!s.power) return 0;
    if (s.maxAc) return 7;
    if (s.defrostF && !s.auto) return Math.max(5, v.fan);
    if (s.auto) return this.autoFan;
    return v.fan;
  }
  /** Air distribution in effect (AUTO: cool → face, heat → feet + screen). */
  flow() {
    const s = this.s;
    if (s.defrostF) return { face: false, feet: false, screen: true };
    if (!s.auto) return s.flow;
    const err = this.setPoint(0) - this.cabin[0];
    return err > 1.5 ? { face: false, feet: true, screen: true } : err < -1.5 ? { face: true, feet: false, screen: false } : { face: true, feet: true, screen: false };
  }
  setPoint(z) { return z ? this.v.cabinR : this.v.cabinL; }
  /** Temperature of the air leaving the vents for a zone (°C) — drives the airflow colours. */
  ventTemp(z) {
    if (!this.s.power) return this.cabin[z];
    const sp = this.setPoint(z), err = sp - this.cabin[z];
    if (sp <= T_MIN) return 6; if (sp >= T_MAX) return 55;
    const t = sp + err * 3.2;
    return clamp(this.v.ac ? t : Math.max(t, this.cabin[z] - 1), 5, 58);
  }
  /** Human status line for the current HVAC action. */
  status() {
    const s = this.s, v = this.v;
    if (!s.power) return 'Climate off';
    if (s.defrostF) return 'Max defrost · windscreen';
    if (s.maxAc) return 'Max A/C · recirculating';
    const e = (this.setPoint(0) + this.setPoint(1)) / 2 - (this.cabin[0] + this.cabin[1]) / 2;
    const act = Math.abs(e) < 0.4 ? 'Holding' : e > 0 ? 'Heating' : 'Cooling';
    return `${s.auto ? 'Auto · ' : ''}${act}${v.ac ? '' : ' · A/C off'}`;
  }

  /* ------------------------------ simulation ----------------------------- */
  _tick(dt) {
    const s = this.s, v = this.v, out = v.outside;
    if (s.auto && s.power) {
      const err = Math.max(Math.abs(this.setPoint(0) - this.cabin[0]), Math.abs(this.setPoint(1) - this.cabin[1]));
      const want = clamp(Math.round(1 + err * 1.4 - (s.eco ? 1 : 0)), 1, s.eco ? 5 : 7);
      this.autoFan += clamp(want - this.autoFan, -dt * 1.5, dt * 1.5);
      this.autoFan = Math.round(this.autoFan * 4) / 4;
    }
    const fan = this.fanLevel();
    for (let z = 0; z < 2; z++) {
      const c = this.cabin[z], sp = this.setPoint(z);
      // passive exchange with the outside (stronger with fresh air), solar gain
      let d = (out + 2 - c) * 0.004 * (s.recirc ? 0.5 : 1);
      if (s.power && fan > 0) {
        let target = sp <= T_MIN ? 10 : sp >= T_MAX ? 36 : sp;
        if (!v.ac && target < c) target = Math.max(target, out + 1);    // no A/C: can't cool below ambient
        const k = 0.012 * fan * (s.recirc ? 1.25 : 1) * (s.eco ? 0.75 : 1) * (s.maxAc && target < c ? 1.4 : 1);
        d += (target - c) * k;
      }
      this.cabin[z] = c + d * dt;
    }
    // zones bleed into each other a little
    const m = (this.cabin[0] - this.cabin[1]) * 0.02 * dt; this.cabin[0] -= m; this.cabin[1] += m;
    this.emit('tick');
  }
}
export const Climate = new ClimateImpl();
