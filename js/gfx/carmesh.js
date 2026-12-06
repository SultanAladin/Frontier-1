// Procedural wireframe vehicle mesh (line list). Units: metres. +Z = forward, +Y = up, +X = right.
// Every vertex is (x, y, z, group). Groups are recoloured at runtime via a 16-entry colour table,
// which is how the Configurator highlights subsystems and how Paint tints the body.
// C++ port: identical generator — emits a std::vector<WireVertex> uploaded once to a GPU buffer.
import { DEFAULT_CONFIG } from '../core/vehicle.js';
import { CV } from './controlvehicle.js';

export const G = { BODY: 0, GLASS: 1, FRAME: 2, ENGINE: 3, GEARBOX: 4, DRIVE_F: 5, DRIVE_R: 6, SUSP: 7, BRAKES: 8, FL: 9, FR: 10, RL: 11, RR: 12, AERO: 13, INTERIOR: 14, GROUND: 15 };

class Builder {
  constructor() { this.v = []; }
  seg(a, b, g) { this.v.push(a[0], a[1], a[2], g, b[0], b[1], b[2], g); }
  poly(pts, g, closed = false) { for (let i = 0; i < pts.length - 1; i++) this.seg(pts[i], pts[i + 1], g); if (closed) this.seg(pts[pts.length - 1], pts[0], g); }
  /** circle in the plane perpendicular to axis ('x' | 'y' | 'z') */
  circle(c, r, axis, n, g, a0 = 0, a1 = Math.PI * 2) {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + (a1 - a0) * (i / n), ca = Math.cos(a) * r, sa = Math.sin(a) * r;
      pts.push(axis === 'x' ? [c[0], c[1] + sa, c[2] + ca] : axis === 'y' ? [c[0] + ca, c[1], c[2] + sa] : [c[0] + ca, c[1] + sa, c[2]]);
    }
    this.poly(pts, g);
    return pts;
  }
  box(mn, mx, g, ribs = 0) {
    const [x0, y0, z0] = mn, [x1, y1, z1] = mx;
    const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(([a, b]) => this.seg(c[a], c[b], g));
    for (let i = 1; i <= ribs; i++) { const z = z0 + (z1 - z0) * (i / (ribs + 1)); this.poly([[x0, y0, z], [x0, y1, z], [x1, y1, z], [x1, y0, z]], g, true); }
  }
  helix(base, top, r, turns, g) {
    const pts = []; const n = Math.round(turns * 14);
    for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * Math.PI * 2; pts.push([base[0] + Math.cos(a) * r + (top[0] - base[0]) * t, base[1] + (top[1] - base[1]) * t, base[2] + Math.sin(a) * r + (top[2] - base[2]) * t]); }
    this.poly(pts, g);
  }
}

const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function spline(keys, u) {
  // Catmull-Rom through key points [(u, v)]
  let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
  const p0 = keys[Math.max(0, i - 1)], p1 = keys[i], p2 = keys[i + 1], p3 = keys[Math.min(keys.length - 1, i + 2)];
  const t = (u - p1[0]) / (p2[0] - p1[0] || 1);
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
}

export const DIMS = { L: 4.5, W: 1.96, wheelR: 0.345, wheelW: 0.3, track: 0.84, zF: 1.36, zR: -1.34, rideY: 0.345 };
/** Called once the Controlled Integrator binaries are decoded: internals snap to its real axle geometry. */
export function adoptControlVehicle() {
  if (!CV.ready) return;
  const w = CV.wheels;
  Object.assign(DIMS, { W: CV.bounds.max[0] * 2, wheelR: w[0].r, wheelW: 0.396 * 0.7234, track: Math.abs(w[0].x), zF: w[0].z, zR: w[2].z, rideY: w[0].y });
}
// FCT1 part-group code → wire colour group
const CV_GROUP = { 6: G.BODY, 7: G.GLASS, 8: G.BODY, 9: G.GLASS, 10: G.BRAKES, 11: G.BRAKES, 12: G.BODY, 13: G.AERO, 14: G.AERO, 15: G.AERO };
function cvShell(b, rideAdj) {
  const e = CV.edges.body;
  for (let i = 0; i < e.length; i += 4) b.v.push(e[i], e[i + 1] + rideAdj, e[i + 2], CV_GROUP[e[i + 3]] ?? G.BODY);
  const wg = [G.FL, G.FR, G.RL, G.RR];
  CV.edges.wheels.forEach((w, k) => {
    const t = w.tyre, r = w.rim;
    for (let i = 0; i < t.length; i += 4) b.v.push(t[i], t[i + 1], t[i + 2], wg[k]);
    for (let i = 0; i < r.length; i += 4) b.v.push(r[i], r[i + 1], r[i + 2], G.BRAKES);
  });
}

export function buildCarMesh(cfg = DEFAULT_CONFIG, { detail = 1 } = {}) {
  const b = new Builder();
  const L = DIMS.L, half = L / 2;
  const rideAdj = ((cfg.suspension.rideF + cfg.suspension.rideR) / 2 - 108) / 1000; // ride height affects body
  const topKeys = [[0, 0.78], [0.06, 0.88], [0.2, 0.93], [0.33, 1.07], [0.45, 1.13], [0.56, 1.05], [0.66, 0.76], [0.82, 0.62], [0.95, 0.5], [1, 0.42]];
  const width = (u) => 0.98 - 0.22 * sm(0.8, 1.0, u) ** 1.4 - 0.07 * sm(0.14, 0.0, u);
  const bottom = (u) => 0.13 + rideAdj + 0.07 * sm(0.86, 1.0, u) + 0.09 * sm(0.12, 0.0, u);
  const top = (u) => spline(topKeys, u) + rideAdj;
  const cabin = (u) => sm(0.24, 0.36, u) * (1 - sm(0.56, 0.68, u));

  const real = CV.ready && CV.edges;
  if (real) cvShell(b, rideAdj);
  const N = 30, M = Math.round(46 * detail);
  if (!real) {
  const rings = [];
  for (let j = 0; j <= M; j++) {
    const u = j / M, z = -half + u * L;
    const w = width(u), bt = bottom(u), tp = top(u), mid = (bt + tp) / 2, hh = (tp - bt) / 2;
    const belt = Math.min(0.72 + rideAdj, bt + (tp - bt) * 0.55), c = cabin(u);
    const ring = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      let x = w * Math.sign(ca) * Math.abs(ca) ** 0.32;
      const y = mid + hh * Math.sign(sa) * Math.abs(sa) ** 0.42;
      if (y > belt) { const t = (y - belt) / Math.max(0.01, tp - belt); x *= 1 - c * 0.4 * sm(0, 1, t) - 0.1 * sm(0, 1, t); }
      const glass = c > 0.5 && y > belt + 0.04 && u > 0.3 && u < 0.64;
      ring.push({ p: [x, y, z], glass });
    }
    rings.push(ring);
  }
  // cross-section rings (every other) + longitudinal lines
  for (let j = 0; j <= M; j += 2) for (let i = 0; i < N; i++) { const a = rings[j][i], c = rings[j][(i + 1) % N]; b.seg(a.p, c.p, a.glass && c.glass ? G.GLASS : G.BODY); }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = rings[j][i], c = rings[j + 1][i]; b.seg(a.p, c.p, a.glass && c.glass ? G.GLASS : G.BODY); }
  // nose & tail caps
  for (const j of [0, M]) for (let i = 0; i < N / 2; i++) b.seg(rings[j][i].p, rings[j][N - 1 - i].p, G.BODY);
  // headlights / taillights
  const hl = (s) => { const z = half - 0.28, y = 0.58 + rideAdj; b.poly([[s * 0.42, y, z + 0.18], [s * 0.78, y + 0.02, z - 0.05], [s * 0.82, y - 0.05, z - 0.12], [s * 0.45, y - 0.05, z + 0.12]], G.AERO, true); };
  hl(1); hl(-1);
  b.poly([[-0.85, 0.72 + rideAdj, -half + 0.03], [0.85, 0.72 + rideAdj, -half + 0.03]], G.AERO);
  }

  // ---- wheels, brakes, suspension ----
  const R = DIMS.wheelR, W = DIMS.wheelW, wy = DIMS.rideY + rideAdj * 0.2;
  const corners = [[DIMS.track, DIMS.zF, G.FL, 1], [-DIMS.track, DIMS.zF, G.FR, 1], [DIMS.track, DIMS.zR, G.RL, 0], [-DIMS.track, DIMS.zR, G.RR, 0]];
  for (const [x, z, g, front] of corners) {
    const s = Math.sign(x), wW = front ? W : W * 1.15;
    const o = [x + s * wW / 2, wy, z], i = [x - s * wW / 2, wy, z];
    const nT = Math.round(28 * detail);
    if (!real) {
    const outer = b.circle(o, R, 'x', nT, g), inner = b.circle(i, R, 'x', nT, g);
    b.circle([x + s * wW * 0.32, wy, z], R * 0.94, 'x', nT, g);
    b.circle([x - s * wW * 0.32, wy, z], R * 0.94, 'x', nT, g);
    for (let k = 0; k < nT; k += 1) b.seg(outer[k], inner[k], g);
    b.circle([x + s * wW / 2, wy, z], R * 0.66, 'x', nT, g);
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; b.seg([x + s * wW / 2, wy + Math.sin(a) * 0.06, z + Math.cos(a) * 0.06], [x + s * wW / 2, wy + Math.sin(a) * R * 0.64, z + Math.cos(a) * R * 0.64], g); }
    }
    // brake disc + caliper
    const bx = x - s * 0.02;
    b.circle([bx, wy, z], R * 0.56, 'x', 24, G.BRAKES); b.circle([bx, wy, z], R * 0.3, 'x', 16, G.BRAKES);
    b.box([bx - 0.04, wy + R * 0.25, z - 0.12], [bx + 0.04, wy + R * 0.6, z + 0.12], G.BRAKES);
    // wishbones
    const hub = [x - s * 0.12, wy, z], fx = s * 0.42;
    b.poly([[fx, wy - 0.12, z - 0.22], [x - s * 0.14, wy - 0.12, z], [fx, wy - 0.12, z + 0.22]], G.SUSP);
    b.poly([[fx, wy + 0.16, z - 0.18], [x - s * 0.14, wy + 0.14, z], [fx, wy + 0.16, z + 0.18]], G.SUSP);
    b.seg([x - s * 0.14, wy - 0.12, z], [x - s * 0.14, wy + 0.14, z], G.SUSP);
    // coilover
    const sb = [x - s * 0.3, wy - 0.1, z + (front ? -0.08 : 0.08)], st = [s * 0.48, wy + 0.38, z + (front ? -0.12 : 0.12)];
    const turns = 4 + Math.round(((front ? cfg.suspension.springF : cfg.suspension.springR) - 60) / 15);
    b.helix(sb, st, 0.055, Math.max(3, turns), G.SUSP);
    b.seg(sb, st, G.SUSP);
    b.seg(hub, [x - s * 0.14, wy, z], G.SUSP);
  }
  // ---- frame & roll structure ----
  const fy = 0.2 + rideAdj;
  for (const s of [1, -1]) {
    b.poly([[s * 0.42, fy, 2.0], [s * 0.46, fy, 1.0], [s * 0.6, fy, 0.6], [s * 0.6, fy, -0.4], [s * 0.46, fy, -0.8], [s * 0.42, fy, -1.95]], G.FRAME);
    b.poly([[s * 0.6, fy, 0.6], [s * 0.66, 0.68 + rideAdj, 0.85], [s * 0.5, 1.0 + rideAdj, 0.4], [s * 0.46, 1.06 + rideAdj, -0.05], [s * 0.6, 0.62 + rideAdj, -0.4]], G.FRAME);
  }
  for (const z of [2.0, 1.0, 0.6, -0.4, -0.8, -1.95]) { const x = z === 0.6 || z === -0.4 ? 0.6 : z === 1.0 || z === -0.8 ? 0.46 : 0.42; b.seg([-x, fy, z], [x, fy, z], G.FRAME); }
  b.poly([[-0.46, 1.06 + rideAdj, -0.05], [0.46, 1.06 + rideAdj, -0.05]], G.FRAME);

  // ---- engine (mid-mounted V8), gearbox, drivelines ----
  const ey = 0.32 + rideAdj;
  b.box([-0.26, ey - 0.12, -1.12], [0.26, ey + 0.2, -0.32], G.ENGINE, 4);
  for (const s of [1, -1]) {
    // cylinder banks
    const bx = s * 0.22;
    b.box([bx - 0.11, ey + 0.2, -1.08], [bx + 0.11, ey + 0.36, -0.36], G.ENGINE, 3);
    for (let k = 0; k < 4; k++) b.circle([bx, ey + 0.37, -0.98 + k * 0.19], 0.055, 'y', 12, G.ENGINE);
    // exhaust headers
    b.poly([[s * 0.34, ey + 0.1, -0.5], [s * 0.42, ey, -0.9], [s * 0.36, ey - 0.02, -1.5], [s * 0.18, ey + 0.02, -2.15]], G.ENGINE);
    b.circle([s * 0.18, ey + 0.02, -2.18], 0.05, 'z', 12, G.ENGINE);
  }
  b.box([-0.1, ey + 0.36, -1.0], [0.1, ey + 0.46, -0.44], G.ENGINE); // plenum
  b.box([-0.2, ey - 0.08, -1.62], [0.2, ey + 0.16, -1.12], G.GEARBOX, 3);
  b.box([-0.14, ey - 0.04, -1.42], [0.14, ey + 0.08, -1.24], G.GEARBOX);
  // rear driveline: half shafts + diff
  b.box([-0.1, wy - 0.07, DIMS.zR - 0.08], [0.1, wy + 0.07, DIMS.zR + 0.08], G.DRIVE_R);
  b.seg([-0.1, wy, DIMS.zR], [-DIMS.track + 0.1, wy, DIMS.zR], G.DRIVE_R); b.seg([0.1, wy, DIMS.zR], [DIMS.track - 0.1, wy, DIMS.zR], G.DRIVE_R);
  // front driveline: prop shaft + diff + half shafts
  b.box([-0.09, wy - 0.06, DIMS.zF - 0.08], [0.09, wy + 0.06, DIMS.zF + 0.08], G.DRIVE_F);
  b.seg([-0.09, wy, DIMS.zF], [-DIMS.track + 0.1, wy, DIMS.zF], G.DRIVE_F); b.seg([0.09, wy, DIMS.zF], [DIMS.track - 0.1, wy, DIMS.zF], G.DRIVE_F);
  for (let k = 0; k < 12; k++) { const z0 = -0.3 + k * 0.13; b.seg([0, ey - 0.06, z0], [0, ey - 0.06, z0 + 0.09], G.DRIVE_F); }

  if (!real) {
  // ---- aero: wing, splitter, diffuser ----
  const wingY = 1.0 + rideAdj + cfg.aero.rear * 0.012, ang = cfg.aero.rear * 0.035;
  const wz = -half + 0.2;
  const wingProfile = (x) => [[x, wingY, wz + 0.18], [x, wingY + 0.03 + ang * 0.1, wz], [x, wingY + 0.02 + ang * 0.4, wz - 0.18], [x, wingY - 0.01, wz]];
  b.poly(wingProfile(0.86), G.AERO, true); b.poly(wingProfile(-0.86), G.AERO, true);
  for (const k of [0, 1, 2]) b.seg(wingProfile(0.86)[k], wingProfile(-0.86)[k], G.AERO);
  for (const s of [1, -1]) { b.seg([s * 0.5, wingY, wz], [s * 0.45, 0.82 + rideAdj, wz + 0.2], G.AERO); b.box([s * 0.86 - 0.01, wingY - 0.1, wz - 0.24], [s * 0.86 + 0.01, wingY + 0.12, wz + 0.22], G.AERO); }
  const spl = 0.08 + cfg.aero.front * 0.012;
  b.poly([[-0.8, 0.1 + rideAdj, half - 0.1], [-0.5, 0.1 + rideAdj, half + spl], [0.5, 0.1 + rideAdj, half + spl], [0.8, 0.1 + rideAdj, half - 0.1]], G.AERO);
  for (let k = -3; k <= 3; k++) b.seg([k * 0.16, 0.14 + rideAdj, -half + 0.45], [k * 0.16, 0.24 + rideAdj, -half - 0.02], G.AERO);

  }
  // ---- interior ----
  for (const s of [1, -1]) {
    const sx = s * 0.33;
    b.box([sx - 0.2, 0.2 + rideAdj, 0.1], [sx + 0.2, 0.32 + rideAdj, 0.6], G.INTERIOR, 1);
    b.poly([[sx - 0.2, 0.32 + rideAdj, 0.12], [sx - 0.18, 0.86 + rideAdj, -0.08], [sx + 0.18, 0.86 + rideAdj, -0.08], [sx + 0.2, 0.32 + rideAdj, 0.12]], G.INTERIOR);
    b.poly([[sx - 0.2, 0.32 + rideAdj, 0.04], [sx - 0.18, 0.86 + rideAdj, -0.16], [sx + 0.18, 0.86 + rideAdj, -0.16], [sx + 0.2, 0.32 + rideAdj, 0.04]], G.INTERIOR);
  }
  b.circle([0.33, 0.66 + rideAdj, 0.86], 0.17, 'z', 22, G.INTERIOR);
  b.seg([0.33, 0.66 + rideAdj, 0.86], [0.33, 0.55 + rideAdj, 1.2], G.INTERIOR);
  b.poly([[-0.75, 0.62 + rideAdj, 1.05], [0.75, 0.62 + rideAdj, 1.05], [0.75, 0.56 + rideAdj, 1.3], [-0.75, 0.56 + rideAdj, 1.3]], G.INTERIOR, true);

  // ---- ground rings (HUD) ----
  for (const r of [2.8, 3.3]) b.circle([0, 0, 0], r, 'y', 96, G.GROUND);
  for (let k = 0; k < 72; k++) { const a = (k / 72) * Math.PI * 2, l = k % 6 === 0 ? 0.22 : 0.08; b.seg([Math.cos(a) * 3.3, 0, Math.sin(a) * 3.3], [Math.cos(a) * (3.3 + l), 0, Math.sin(a) * (3.3 + l)], G.GROUND); }

  return new Float32Array(b.v);
}
