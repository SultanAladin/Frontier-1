// The forest trail is a purely analytic "road" so that terrain meshes, physics
// raycasts, obstacle placement and camera logic all agree exactly.

import { RNG, clamp, smoothstep } from './util.js';

export class ForestPath {
  constructor(seed = 1337) {
    const r = new RNG(seed);
    // lateral slope harmonics: x'(z) = sum(a_i * sin(z / L_i + phase_i))
    this.harm = [
      { a: r.range(0.34, 0.46), L: r.range(40, 50), p: r.range(0, Math.PI * 2) },
      { a: r.range(0.12, 0.19), L: r.range(19, 24), p: r.range(0, Math.PI * 2) },
      { a: r.range(0.04, 0.08), L: r.range(8.5, 11), p: r.range(0, Math.PI * 2) },
    ];
    // vertical harmonics
    this.vharm = [
      { a: r.range(1.4, 2.4), L: r.range(80, 108), p: r.range(0, Math.PI * 2) },
      { a: r.range(0.5, 0.95), L: r.range(38, 52), p: r.range(0, Math.PI * 2) },
      { a: r.range(0.12, 0.28), L: r.range(15, 22), p: r.range(0, Math.PI * 2) },
    ];
    // width harmonics
    this.wharm = [
      { a: r.range(0.85, 1.15), L: r.range(52, 70), p: r.range(0, Math.PI * 2) },
      { a: r.range(0.28, 0.5), L: r.range(18, 26), p: r.range(0, Math.PI * 2) },
    ];
    this.baseWidth = r.range(4.3, 4.8);

    // normalise x(0) and h(0) to 0
    this.x0 = this._xRaw(0);
    this.h0 = this._hRaw(0);
    this.seed = seed;
    this._nseed = (seed ^ 0x9e3779b9) >>> 0;
  }

  _xRaw(z) {
    let x = 0;
    for (const h of this.harm) x -= h.a * h.L * Math.cos(z / h.L + h.p);
    return x;
  }
  _hRaw(z) {
    let h = 0;
    for (const v of this.vharm) h += v.a * Math.sin(z / v.L + v.p);
    return h;
  }

  x(z) {
    return this._xRaw(z) - this.x0;
  }
  slope(z) {
    let s = 0;
    for (const h of this.harm) s += h.a * Math.sin(z / h.L + h.p);
    return s;
  }
  // half width of the drivable trail
  halfWidth(z) {
    let w = this.baseWidth;
    for (const h of this.wharm) w += h.a * Math.sin(z / h.L + h.p);
    return w;
  }
  height(z) {
    return this._hRaw(z) - this.h0;
  }
  // world-space yaw for a car aligned with the trail at z
  yaw(z) {
    return Math.atan2(this.slope(z), 1);
  }

  // terrain height field. `u` is signed lateral offset from the trail centre.
  groundY(x, z) {
    const u = x - this.x(z);
    const hw = this.halfWidth(z);
    const roadY = this.height(z);
    const uc = Math.min(Math.abs(u), hw);
    const roadCrown = -0.018 * uc * uc;
    const ruts =
      -0.085 * Math.exp(-((Math.abs(u) - 1.34) ** 2) / 0.16) -
      0.035 * Math.exp(-((Math.abs(u) - 1.34) ** 2) / 0.9);
    // banks rising away from the trail
    const bank = 0.16 * Math.max(0, Math.abs(u) - hw);
    // uneven forest floor
    const n = this.noise(x, z);
    const outside = smoothstep(hw - 0.25, hw + 3.2, Math.abs(u));
    const forestY = roadY + 0.55 + bank + n * 1.35 + smoothstep(hw + 1.0, hw + 18, Math.abs(u)) * 2.6;
    const y = roadY + roadCrown + ruts * (1 - outside) + (forestY - roadY) * outside;
    return y;
  }

  // cheap deterministic fbm used by the terrain (independent of three.js)
  noise(x, z) {
    const s = this._nseed;
    const n1 = this._vn(x * 0.075 + 13.1, z * 0.075 + 7.7, s) * 0.6;
    const n2 = this._vn(x * 0.21 + 3.3, z * 0.21 + 19.2, s + 7) * 0.3;
    const n3 = this._vn(x * 0.62 + 11.9, z * 0.62 + 2.2, s + 19) * 0.1;
    return n1 + n2 + n3 - 0.5;
  }

  _vn(x, y, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const h = (a, b) => {
      let hh = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(seed, 2246822519);
      hh = Math.imul(hh ^ (hh >>> 13), 1274126177);
      return ((hh ^ (hh >>> 16)) >>> 0) / 4294967296;
    };
    const a = h(xi, yi);
    const b = h(xi + 1, yi);
    const c = h(xi, yi + 1);
    const d = h(xi + 1, yi + 1);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  }

  // surface normal on the trail, finite differences
  normal(x, z, out = { x: 0, y: 1, z: 0 }) {
    const e = 0.35;
    const hx = (this.groundY(x + e, z) - this.groundY(x - e, z)) / (2 * e);
    const hz = (this.groundY(x, z + e) - this.groundY(x, z - e)) / (2 * e);
    const inv = 1 / Math.hypot(hx, 1, hz);
    out.x = -hx * inv;
    out.y = inv;
    out.z = -hz * inv;
    return out;
  }

  // point at lateral offset u (metres from centre) at station z
  pointAt(z, u = 0) {
    const x = this.x(z) + u;
    return { x, y: this.groundY(x, z), z };
  }

  // k = perpendicular offset, meters; gives position relative to trail frame
  // (useful for placing scenery outside the trail)
  placeAt(z, u) {
    return this.pointAt(z, u);
  }
}
