// Lighting service — interior ambient lighting (zones, colour, brightness, effects, purchasable light
// sets) and exterior lamps (low/high beam, DRL, fog, brake, indicators, reverse, underglow) with a
// colour and a lamp technology (halogen, xenon, LED, matrix, laser, neon, OLED).
// v1.9: real vehicle light controls — a rotary headlight switch (OFF · AUTO · parking · low beam),
// high beam / auto high beam, front fog, hazard, dome and reading lamps, and one exterior LED
// intensity that scales the tail light bar and underglow.
// Persisted under frontier.lighting.*; premium sets/technologies are bought with Credits through the
// Wallet (ids "light:set:<id>" / "light:tech:<id>").
// C++ port: LightingService — the same state object drives the body-controller CAN frames
// (ambient PWM per zone, lamp driver profiles) and the renderer's emissive uniforms.
import { Store, Emitter } from '../core/store.js';
import { Wallet } from './wallet.js';
import { Vehicle } from '../core/vehicle.js';

export const ZONES = [
  { id: 'dash', name: 'Dashboard strip', short: 'Dash' },
  { id: 'doors', name: 'Door panels', short: 'Doors' },
  { id: 'foot', name: 'Footwells', short: 'Footwell' },
  { id: 'console', name: 'Centre console', short: 'Console' },
  { id: 'roof', name: 'Roof liner', short: 'Roof' },
  { id: 'seats', name: 'Seat backs', short: 'Seats' },
];

export const EFFECTS = [
  { id: 'static', name: 'Static' },
  { id: 'breathe', name: 'Breathe' },
  { id: 'flow', name: 'Colour flow' },
  { id: 'pulse', name: 'Engine pulse' },
  { id: 'twinkle', name: 'Starlight' },
];

/** Interior lighting sets — a palette + effect per set, applied to all zones. */
export const SETS = [
  { id: 'stock', name: 'Frontier Stock', price: 0, fx: 'static', colors: ['#ffffff', '#ffd9a8', '#ffffff', '#ffd9a8', '#ffffff', '#ffd9a8'], desc: 'Warm white factory ambience.' },
  { id: 'ember', name: 'Ember Cockpit', price: 0, fx: 'breathe', colors: ['#ff6a1a', '#ff3d1a', '#ff8a3d', '#ff6a1a', '#ff3d1a', '#ff8a3d'], desc: 'Classic Frontier orange, breathing slowly.' },
  { id: 'aurora', name: 'Aurora Drift', price: 180, fx: 'flow', colors: ['#00ffa3', '#00c8ff', '#7c5cff', '#00ffa3', '#00c8ff', '#7c5cff'], desc: 'Northern-lights greens and blues that drift around the cabin.' },
  { id: 'neotokyo', name: 'Neo Tokyo', price: 240, fx: 'flow', colors: ['#ff2bd6', '#22d3ee', '#ff2bd6', '#22d3ee', '#ff2bd6', '#22d3ee'], desc: 'Magenta and cyan neon — a night drive through Shibuya.' },
  { id: 'starlight', name: 'Starlight Roof', price: 320, fx: 'twinkle', colors: ['#cfe2ff', '#9ab8ff', '#cfe2ff', '#9ab8ff', '#ffffff', '#9ab8ff'], desc: 'A twinkling fibre-optic star field in the roof liner.' },
  { id: 'inferno', name: 'Inferno', price: 210, fx: 'pulse', colors: ['#ff1a1a', '#ff5a00', '#ff1a1a', '#ff5a00', '#ff1a1a', '#ff5a00'], desc: 'Red-hot glow that pulses with engine RPM.' },
  { id: 'monaco', name: 'Monaco Gold', price: 160, fx: 'static', colors: ['#e8b04a', '#fff1c9', '#e8b04a', '#fff1c9', '#e8b04a', '#fff1c9'], desc: 'Champagne gold for the harbour promenade.' },
  { id: 'arctic', name: 'Arctic Ice', price: 140, fx: 'breathe', colors: ['#bdf4ff', '#5ad1ff', '#bdf4ff', '#5ad1ff', '#bdf4ff', '#5ad1ff'], desc: 'Glacier blue with a slow, cold breathe.' },
  { id: 'synth', name: 'Synthwave', price: 260, fx: 'flow', colors: ['#ff4d8d', '#8b5cf6', '#ffb020', '#ff4d8d', '#8b5cf6', '#ffb020'], desc: 'Sunset pink, violet and amber — straight out of 1986.' },
];

/** Lamp technologies. `k` = brightness multiplier on the 3D model, `free` = no purchase needed. */
export const TECH = {
  halogen: { name: 'Halogen', price: 0, k: 0.75, desc: 'Warm 3200 K filament' },
  xenon: { name: 'Xenon HID', price: 120, k: 1.05, desc: 'Crisp 4300–6000 K arc' },
  led: { name: 'LED', price: 0, k: 1.1, desc: 'Efficient, instant-on' },
  matrix: { name: 'Matrix LED', price: 260, k: 1.25, desc: 'Adaptive glare-free segments' },
  laser: { name: 'Laser', price: 480, k: 1.6, desc: '600 m reach, razor-sharp' },
  neon: { name: 'Neon tube', price: 220, k: 1.2, desc: 'Retro glowing gas tubes' },
  oled: { name: 'OLED', price: 300, k: 1.15, desc: 'Animated 3D light panels' },
};

/** Exterior lamps: allowed technologies and colour palettes. */
export const LAMPS = [
  { id: 'low', name: 'Low beam', group: 'head', techs: ['halogen', 'xenon', 'led', 'matrix', 'laser'], colors: ['#fff3d6', '#ffffff', '#e6f0ff', '#cfe0ff', '#ffe08a'] },
  { id: 'high', name: 'High beam', group: 'head', techs: ['halogen', 'xenon', 'led', 'matrix', 'laser'], colors: ['#fff3d6', '#ffffff', '#e6f0ff', '#cfe0ff', '#9ec5ff'] },
  { id: 'drl', name: 'Daytime running', group: 'head', techs: ['led', 'neon', 'oled'], colors: ['#ffffff', '#9ec5ff', '#22d3ee', '#ff6a1a', '#ffb020', '#3dffa8', '#ff2bd6'] },
  { id: 'fog', name: 'Fog lights', group: 'head', techs: ['halogen', 'led'], colors: ['#ffe08a', '#ffffff', '#ffb020'] },
  { id: 'brake', name: 'Brake lights', group: 'tail', techs: ['halogen', 'led', 'oled', 'neon'], colors: ['#ff1a2a', '#ff3d00', '#ff0055', '#c4001a'] },
  { id: 'indicator', name: 'Indicators', group: 'side', techs: ['halogen', 'led', 'oled'], colors: ['#ffa21a', '#ff7a00', '#ffd000'] },
  { id: 'reverse', name: 'Reverse lights', group: 'tail', techs: ['halogen', 'led'], colors: ['#ffffff', '#e6f0ff'] },
  { id: 'under', name: 'Underglow', group: 'under', techs: ['led', 'neon'], colors: ['#22d3ee', '#ff2bd6', '#3dffa8', '#8b5cf6', '#ff6a1a', '#ff1a2a', '#ffffff'] },
];

/** Interior RGB LED palette (first two are tunable-white: 2700 K warm and 5000 K neutral). */
export const INT_COLORS = ['#ffd9a8', '#ffffff', '#cfe2ff', '#22d3ee', '#2f7bff', '#8b5cf6', '#ff2bd6', '#ff2d46', '#ffb020', '#3dffa8'];
/** Rotary headlight switch detents (left → right), as on the dashboard. */
export const HEAD_MODES = ['off', 'auto', 'park', 'low'];

const DEF = {
  on: true, brightness: 0.75, fx: 'static', speed: 0.5, sync: true, welcome: true, set: 'stock',
  headMode: 'auto', highReq: false, autoHigh: true, auto: true, hazard: false, extLevel: 0.8, dome: false, reading: false,
  zones: Object.fromEntries(ZONES.map((z, i) => [z.id, { on: true, color: SETS[0].colors[i], level: 1 }])),
  ext: {
    low: { tech: 'led', color: '#ffffff', on: true }, high: { tech: 'led', color: '#ffffff', on: false },
    drl: { tech: 'led', color: '#ffffff', on: true }, fog: { tech: 'halogen', color: '#ffe08a', on: false },
    brake: { tech: 'led', color: '#ff1a2a', on: false }, indicator: { tech: 'led', color: '#ffa21a', on: false },
    reverse: { tech: 'led', color: '#ffffff', on: false }, under: { tech: 'led', color: '#22d3ee', on: false },
  },
};

class LightingImpl extends Emitter {
  constructor() {
    super();
    const s = Store.get('lighting', {});
    this.s = { ...structuredClone(DEF), ...s, zones: { ...structuredClone(DEF.zones), ...(s.zones || {}) }, ext: { ...structuredClone(DEF.ext), ...(s.ext || {}) } };
    this.derive();
  }
  /** Simulated ambient-light sensor: dark before 07:00 and from 18:00. */
  isDark() { const hr = new Date().getHours(); return hr < 7 || hr >= 18; }
  /** What the headlight switch actually lights right now. */
  head() {
    const m = this.s.headMode, dark = this.isDark();
    const low = m === 'low' || (m === 'auto' && dark);
    const park = low || m === 'park';
    const high = low && this.s.highReq;               // auto high beam only shapes the beam (glare-free mask)
    return { low, park, high, drl: this.s.ext.drl.on && m !== 'off' && !low ? 1 : this.s.ext.drl.on && low ? 0.6 : 0 };
  }
  /** keep the derived lamp flags (used by emissive() and the 3D car) in step with the switch */
  derive() {
    const hd = this.head();
    this.s.ext.low.on = hd.low; this.s.ext.high.on = hd.high; this.s.ext.indicator.on = !!this.s.hazard;
  }
  save() { this.derive(); Store.set('lighting', this.s); this.emit('change', this.s); }
  set(k, v) { this.s[k] = v; this.save(); }
  zone(id, patch) { Object.assign(this.s.zones[id], patch); if (this.s.sync && patch.color) for (const z of ZONES) this.s.zones[z.id].color = patch.color; this.save(); }
  lamp(id, patch) { Object.assign(this.s.ext[id], patch); this.save(); }

  ownsSet(id) { const st = SETS.find((x) => x.id === id); return !!st && (st.price === 0 || Wallet.owns('light:set:' + id)); }
  buySet(id) { const st = SETS.find((x) => x.id === id); return Wallet.purchase('light:set:' + id, st.price, st.name + ' lighting set', 'CR', 'Lighting'); }
  applySet(id) {
    const st = SETS.find((x) => x.id === id); if (!st || !this.ownsSet(id)) return false;
    this.s.set = id; this.s.fx = st.fx; this.s.sync = false; this.s.on = true;
    ZONES.forEach((z, i) => { this.s.zones[z.id].color = st.colors[i % st.colors.length]; this.s.zones[z.id].on = true; });
    this.save(); return true;
  }
  ownsTech(t) { return TECH[t].price === 0 || Wallet.owns('light:tech:' + t); }
  buyTech(t) { return Wallet.purchase('light:tech:' + t, TECH[t].price, TECH[t].name + ' lamps', 'CR', 'Lighting'); }

  /** Effect intensity multiplier for zone index i at time t (seconds). */
  fxLevel(i, t) {
    const sp = 0.4 + this.s.speed * 1.6;
    switch (this.s.fx) {
      case 'breathe': return 0.55 + 0.45 * Math.sin(t * sp * 1.4);
      case 'flow': return 0.5 + 0.5 * Math.sin(t * sp * 2 - i * 1.05);
      case 'pulse': { const rpm = Vehicle.s.rpm || 900; return 0.45 + 0.55 * Math.abs(Math.sin(t * (2 + rpm / 900) * sp)); }
      case 'twinkle': return 0.6 + 0.4 * Math.sin(t * 7 * sp + i * 13.7) * Math.sin(t * 3.1 + i * 5);
      default: return 1;
    }
  }
  /** Average interior colour (for the 3D cabin glow), [r,g,b] 0..1. */
  cabinRGB() {
    const on = ZONES.filter((z) => this.s.zones[z.id].on);
    if (!this.s.on || !on.length) return [0, 0, 0];
    const acc = [0, 0, 0];
    for (const z of on) { const c = this.s.zones[z.id].color; acc[0] += parseInt(c.slice(1, 3), 16); acc[1] += parseInt(c.slice(3, 5), 16); acc[2] += parseInt(c.slice(5, 7), 16); }
    return acc.map((v) => v / on.length / 255);
  }
  /** Emissive values for the SolidView (head, tail, cabin, underglow) — rgb + intensity. */
  emissive(brakeTest = false) {
    const e = this.s.ext, rgb = (hex) => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
    const hd = this.head(), lvl = 0.4 + 0.6 * (this.s.extLevel ?? 0.8);
    const headLamp = hd.high ? e.high : hd.low ? e.low : hd.drl ? e.drl : null;
    const head = headLamp ? [...rgb(headLamp.color), (e.high.on ? 2.3 : headLamp === e.drl ? 1.1 : 1.6) * TECH[headLamp.tech].k] : [0.2, 0.22, 0.25, 0.05];
    const brk = e.brake.on || brakeTest;
    const tail = [...rgb(e.brake.color), (brk ? 2.4 : hd.park ? 0.9 * lvl : 0.25) * TECH[e.brake.tech].k];
    const cab = this.cabinRGB();
    const cabin = [...cab, this.s.on ? this.s.brightness * 0.9 : 0];
    const under = e.under.on ? [...rgb(e.under.color), TECH[e.under.tech].k * 0.85 * lvl] : [0, 0, 0, 0];
    return { head, tail, cabin, under };
  }
}
export const Lighting = new LightingImpl();
