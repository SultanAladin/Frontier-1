// LightStage — the Lighting app's 3D scene: OUR vehicle (the engine's Controlled Integrator mesh from
// CV.tris, in the owner's paint) at night, with real 3D lamp hardware mounted on the mesh's own lamp
// surfaces and lit from the Lighting service every frame.
//   front  projector low-beam lenses in chrome bezels, a Matrix LED module (2×5 LED cells per side) or
//          a reflector + LED chip, an LED light-guide DRL tube, sequential indicator cells, bumper fog
//          lamps — plus additive light cones and ground light pools (low / high / masked high / fog)
//   rear   full-width LED light bar, C-shaped tail light guides, brake panels, reverse lamps, rear
//          sequential indicators, third brake light, lit number plate, LED underglow tubes + pool
//   cabin  floor, seats, dash, steering wheel, console and door cards inside the (now transparent)
//          canopy, with RGB LED strip tubes per ambient zone, a fibre-optic starlight roof, dome and
//          reading lamps
// Fixture positions are ray-cast onto the vehicle mesh (front / rear faces, roof underside), so the
// hardware sits on the real body. Glow = additive billboards (cheap bloom).
// C++ port: same meshes through the engine renderer; glow billboards → bloom pass; light cones →
// volumetric spot lights.
import { GL3D, MeshBuilder, Geo, M4, rgb, mulc } from './gl3d.js';
import { CV, SLOT_COLORS } from './controlvehicle.js';
import { Vehicle } from '../core/vehicle.js';
import { Lighting, ZONES, TECH } from '../services/lighting.js';
import { Loop, Display } from '../core/util.js';

/* ------------------------------ small vector kit ------------------------------ */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scl = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mat = (x, y, z, p) => { const m = new Float32Array(16); m.set([...x, 0, ...y, 0, ...z, 0, ...p, 1]); return m; };
/** Frame whose local +Z faces n (plates, cells). */
const faceZ = (p, n) => { const z = norm(n), x = norm(sub([1, 0, 0], scl(z, z[0]))); return mat(x, cross(z, x), z, p); };
/** Frame whose local +Y points along d (cylinders, cones, discs, tori). */
const alongY = (p, d) => { const y = norm(d), h = Math.abs(y[0]) > 0.9 ? [0, 0, 1] : [1, 0, 0], x = norm(sub(h, scl(y, dot(h, y)))); return mat(x, y, cross(x, y), p); };
const apply = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const hex = (h) => rgb(h || '#ffffff');
const WHITE = [1, 1, 1];

/** Flat disc in XZ (radius 1, normal +Y) with rings, for ground light pools. */
function disc(rings = 8, seg = 40) {
  const p = [0, 0, 0], n = [0, 1, 0], i = [];
  for (let r = 1; r <= rings; r++) for (let s = 0; s < seg; s++) { const a = (s / seg) * Math.PI * 2, k = r / rings; p.push(Math.cos(a) * k, 0, Math.sin(a) * k); n.push(0, 1, 0); }
  for (let s = 0; s < seg; s++) i.push(0, 1 + ((s + 1) % seg), 1 + s);
  for (let r = 1; r < rings; r++) for (let s = 0; s < seg; s++) {
    const a = 1 + (r - 1) * seg + s, b = 1 + (r - 1) * seg + ((s + 1) % seg), c = a + seg, d = b + seg;
    i.push(a, b, c, b, d, c);
  }
  return { p, n, i };
}

/* -------------------------------- ray casting -------------------------------- */
// Body triangles only (part 0). Hits along Z (front/rear faces) and along Y (roof).
function caster() {
  const t = CV.tris, idx = [];
  for (let i = 0; i < t.count; i++) if (t.part[i] === 0) idx.push(i);
  const P = t.pos;
  const hit = (u, v, axU, axV, axW, pick) => {
    let best = null;
    for (const i of idx) {
      const o = i * 9, ax = P[o + axU], ay = P[o + axV], bx = P[o + 3 + axU], by = P[o + 3 + axV], cx = P[o + 6 + axU], cy = P[o + 6 + axV];
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-10) continue;
      const l1 = ((by - cy) * (u - cx) + (cx - bx) * (v - cy)) / d, l2 = ((cy - ay) * (u - cx) + (ax - cx) * (v - cy)) / d, l3 = 1 - l1 - l2;
      if (l1 < 0 || l2 < 0 || l3 < 0) continue;
      const w = l1 * P[o + axW] + l2 * P[o + 3 + axW] + l3 * P[o + 6 + axW];
      if (best === null || pick(w, best)) best = w;
    }
    return best;
  };
  return {
    /** z of the front (front=true, max z) or rear face at (x, y). */
    face(x, y, front) { return hit(x, y, 0, 1, 2, front ? (a, b) => a > b : (a, b) => a < b); },
    /** highest y (roof / canopy) at (x, z). */
    top(x, z) { return hit(x, z, 0, 2, 1, (a, b) => a > b); },
  };
}

/* ---------------------------------- stage ----------------------------------- */
const POSES = {
  head: { t: [0, 0.62, 0.9], yaw: 0.62, pitch: 0.12, dist: 8.2 },
  ext: { t: [0, 0.66, -0.9], yaw: Math.PI - 0.66, pitch: 0.14, dist: 8.2 },
  int: { t: [0, 0.5, 0.15], yaw: 2.6, pitch: 1.02, dist: 11.2 },
};

export class LightStage {
  constructor(canvas) {
    this.canvas = canvas; this.mode = 'head'; this.test = {}; this.sweep0 = -1e9;
    this.cam = { ...POSES.head, t: [...POSES.head.t] }; this.off = { yaw: 0, pitch: 0 };
    this.R = new GL3D(canvas);
    this.ok = this.R.ok && CV.ready && !!CV.tris;
    this.pBuf = new Float32Array(2048 * 9);
    if (!this.ok) return;
    this._build();
    this._input();
    this.t0 = performance.now();
    this._loop = (dt) => this._frame(dt);
    Loop.add(this._loop);
  }
  setMode(m) { this.mode = m; this.off.yaw = 0; this.off.pitch = 0; }
  playSweep() { this.sweep0 = performance.now(); }
  destroy() { Loop.remove(this._loop); this.dead = true; this.R.destroy(); }

  /* ------------------------------ geometry ------------------------------ */
  _build() {
    const R = this.R, cast = caster(), groups = new Map();
    const G = (name) => { let mb = groups.get(name); if (!mb) { mb = new MeshBuilder(); groups.set(name, mb); } return mb; };
    const z = Vehicle.paint?.zones || {};
    const slotCol = [z.body, z.roof, z.glass, null, null, z.rims, z.calipers, null, z.mirrors, '#101114', '#1c0507'].map((c, i) => hex(c || SLOT_COLORS[i]));
    slotCol[2] = hex('#0c1218'); slotCol[1] = hex(z.roof || '#0b0c0f');

    // --- the vehicle mesh (flat normals oriented outwards)
    const T = CV.tris, P = T.pos, N = T.nrm;
    for (let i = 0; i < T.count; i++) {
      const s = T.slot[i], prt = T.part[i], o = i * 9;
      const a = [P[o], P[o + 1], P[o + 2]], b = [P[o + 3], P[o + 4], P[o + 5]], c = [P[o + 6], P[o + 7], P[o + 8]];
      let n = [N[o], N[o + 1], N[o + 2]];
      const cen = scl(add(add(a, b), c), 1 / 3);
      const ref = prt > 0 ? (() => { const w = CV.wheels[prt - 1]; return [w.x, w.y, w.z]; })() : [0, 0.62, 0];
      const d = sub(cen, ref); if (prt > 0) { d[1] *= 0.2; d[2] *= 0.2; }
      if (dot(n, d) < 0) n = scl(n, -1);
      const g = s === 1 ? 'canopy' : s === 2 ? 'glass' : s === 9 ? 'headGlass' : s === 10 ? 'tailGlass' : 'body';
      G(g).tri(a, b, c, n, slotCol[s] || slotCol[0]);
    }

    // --- placement on the real body
    const place = (x, y, front, off) => {
      const def = front ? 2.2 : -2.2, h = 0.02;
      const zf = cast.face(x, y, front) ?? def, zx = cast.face(x + h, y, front) ?? zf, zy = cast.face(x, y + h, front) ?? zf;
      const dx = Math.max(-3, Math.min(3, (zx - zf) / h)), dy = Math.max(-3, Math.min(3, (zy - zf) / h));
      const n = front ? norm([-dx, -dy, 1]) : norm([dx, dy, -1]);
      return { p: add([x, y, zf], scl(n, off)), n };
    };
    const roofY = (x, zz) => (cast.top(x, zz) ?? 1.2);
    this.pts = { lens: [], hi: [], drl: [], fog: [], ind: [[], [], [], [], [], []], tail: [], brake: [], rev: [], cbl: [], plate: [], zone: {}, stars: [], dome: [], reading: [] };
    const DARK = hex('#0b0c0e'), CHROME = hex('#8c9098'), CABIN = hex('#141518'), LEATHER = hex('#1d1e22');

    for (const s of [1, -1]) {
      /* ---------- front lamp hardware ---------- */
      const L = place(s * 0.56, 0.69, true, 0.004);
      G('chrome').add(Geo.torus(0.07, 0.011, 28, 8), alongY(L.p, L.n), CHROME);
      G('dark').add(Geo.cyl(0.064, 0.064, 0.028, 24, true), alongY(sub(L.p, scl(L.n, 0.022)), L.n), DARK);
      G('lowLens').add(Geo.sphere(20, 10), M4.S(alongY(add(L.p, scl(L.n, 0.004)), L.n), 0.056, 0.026, 0.056), WHITE);
      this.pts.lens.push(add(L.p, scl(L.n, 0.03)));
      // Matrix LED module: black plate + 2×5 cells (cells k=0,1 aim right → masked for oncoming traffic)
      const M = place(s * 0.31, 0.69, true, 0.004), MF = faceZ(M.p, M.n);
      G('dark').add(Geo.rbox(0.25, 0.08, 0.02, 0.012, 1), MF, DARK);
      for (let k = 0; k < 5; k++) for (const r of [-1, 1]) {
        const cm = faceZ(apply(MF, [-0.096 + k * 0.048, r * 0.019, 0.012]), M.n);
        G(k < 2 ? 'hiMask' : 'hiOn').add(Geo.rbox(0.036, 0.028, 0.01, 0.004, 1), cm, WHITE);
      }
      G('hiRefl').add(Geo.lathe([[0.002, 0], [0.03, 0.006], [0.06, 0.022], [0.085, 0.045]], 24, 'refl'), alongY(sub(M.p, scl(M.n, 0.04)), M.n), CHROME);
      G('hiChip').add(Geo.rbox(0.03, 0.03, 0.01, 0.004, 1), faceZ(sub(M.p, scl(M.n, 0.03)), M.n), WHITE);
      this.pts.hi.push(add(M.p, scl(M.n, 0.03)));
      // LED light-guide DRL: along the top edge, turning down at the outer corner
      const drl = [];
      for (let k = 0; k <= 12; k++) { const x = 0.1 + k * 0.052; drl.push(place(s * x, 0.778, true, 0.01).p); }
      for (const [x, y] of [[0.77, 0.75], [0.785, 0.71], [0.79, 0.67], [0.79, 0.635]]) drl.push(place(s * x, y, true, 0.01).p);
      G('drl').add(Geo.tube(drl, 0.0085, 8), null, WHITE);
      drl.forEach((q, k) => { if (k % 3 === 0) this.pts.drl.push(q); });
      // sequential indicator cells (outer, lower), i = 0 inner → 5 outer
      for (let i = 0; i < 6; i++) {
        const q = place(s * (0.64 + i * 0.03), 0.612, true, 0.01);
        G('ind' + i).add(Geo.rbox(0.024, 0.014, 0.01, 0.004, 1), faceZ(q.p, q.n), WHITE); this.pts.ind[i].push(q.p);
      }
      // bumper fog lamps
      const F = place(s * 0.62, 0.43, true, 0.004);
      G('chrome').add(Geo.torus(0.046, 0.008, 24, 8), alongY(F.p, F.n), CHROME);
      G('dark').add(Geo.cyl(0.044, 0.044, 0.03, 20, true), alongY(sub(F.p, scl(F.n, 0.025)), F.n), DARK);
      G('fog').add(Geo.sphere(16, 8), M4.S(alongY(F.p, F.n), 0.04, 0.014, 0.04), WHITE);
      this.pts.fog.push(add(F.p, scl(F.n, 0.03)));
      // light cones + ground pools (additive; vertex colour = falloff)
      const cone = Geo.cyl(1, 0.03, 1, 28, false), fall = (x, y, zz, nx, ny, nz, lx, ly) => { const k = Math.pow(1 - ly, 1.6); return [k, k, k]; };
      const pool = disc(10, 48), pfall = (x, y, zz, nx, ny, nz, lx, ly, lz) => { const r = Math.min(1, Math.hypot(lx, lz)), k = Math.pow(1 - r, 1.8); return [k, k, k]; };
      const beam = (g, dir, len, rad) => G(g).add(cone, M4.S(alongY(L.p, norm(dir)), rad, len, rad), fall);
      beam('lowBeam', [s * 0.05, -0.1, 1], 5.5, 0.85);
      beam('hiBeamA', [s * 0.02, -0.035, 1], 10, 1.0);
      beam('hiBeamB', [-0.2, -0.035, 1], 9, 0.7);
      G('fogBeam').add(cone, M4.S(alongY(F.p, norm([s * 0.25, -0.06, 1])), 1.8, 3.5, 0.9), fall);
      G('lowPool').add(pool, M4.S(M4.at(s * 0.7, 0.012, 5.6), 1.2, 1, 2.6), pfall);
      G('hiPoolA').add(pool, M4.S(M4.at(s * 0.55, 0.011, 10.5), 1.7, 1, 4.6), pfall);
      G('hiPoolB').add(pool, M4.S(M4.at(-1.9 + s * 0.3, 0.011, 9.5), 1.0, 1, 3.4), pfall);
      G('fogPool').add(pool, M4.S(M4.at(s * 1.0, 0.013, 3.7), 1.8, 1, 1.5), pfall);

      /* ---------- rear lamp hardware ---------- */
      const H = place(s * 0.68, 0.722, false, 0.003);
      G('dark').add(Geo.rbox(0.34, 0.13, 0.012, 0.02, 1), faceZ(H.p, H.n), hex('#140607'));
      const Bp = place(s * 0.68, 0.722, false, 0.011);
      G('brake').add(Geo.rbox(0.24, 0.062, 0.006, 0.01, 1), faceZ(Bp.p, Bp.n), WHITE); this.pts.brake.push(Bp.p);
      const guide = [[0.52, 0.786], [0.62, 0.786], [0.72, 0.786], [0.8, 0.786], [0.83, 0.765], [0.84, 0.72], [0.83, 0.68], [0.8, 0.662], [0.7, 0.662], [0.6, 0.662]].map(([x, y]) => place(s * x, y, false, 0.014).p);
      G('tailGuide').add(Geo.tube(guide, 0.0075, 8), null, WHITE); guide.forEach((q, k) => { if (k % 2 === 0) this.pts.tail.push(q); });
      const Rv = place(s * 0.47, 0.71, false, 0.012);
      G('rev').add(Geo.rbox(0.07, 0.045, 0.008, 0.008, 1), faceZ(Rv.p, Rv.n), WHITE); this.pts.rev.push(Rv.p);
      for (let i = 0; i < 6; i++) {
        const q = place(s * (0.6 + i * 0.045), 0.632, false, 0.012);
        G('ind' + i).add(Geo.rbox(0.034, 0.012, 0.008, 0.004, 1), faceZ(q.p, q.n), WHITE); this.pts.ind[i].push(q.p);
      }
      // underglow LED tubes along the sills
      G('underTube').add(Geo.tube([[s * 0.76, 0.16, -1.55], [s * 0.79, 0.16, 0], [s * 0.76, 0.16, 1.55]], 0.012, 8), null, WHITE);

      /* ---------- cabin ---------- */
      const seat = M4.at(s * 0.36, 0.42, -0.32);
      G('leather').add(Geo.rbox(0.46, 0.1, 0.5, 0.04, 1), seat, LEATHER);
      const back = M4.RX(M4.at(s * 0.36, 0.72, -0.6), 0.22);
      G('leather').add(Geo.rbox(0.46, 0.58, 0.1, 0.04, 1), back, LEATHER);
      G('leather').add(Geo.rbox(0.26, 0.13, 0.09, 0.03, 1), M4.T(M4.clone(back), 0, 0.38, 0), LEATHER);
      G('cabin').add(Geo.rbox(0.06, 0.34, 1.45, 0.02, 1), M4.at(s * 0.74, 0.6, -0.05), CABIN);
      G('z_seats').add(Geo.tube([[-0.21, -0.25, 0.056], [-0.22, 0.1, 0.056], [-0.17, 0.27, 0.056], [0.17, 0.27, 0.056], [0.22, 0.1, 0.056], [0.21, -0.25, 0.056]].map((q) => apply(back, q)), 0.008, 6), null, WHITE);
      this.pts.zone.seats = (this.pts.zone.seats || []).concat([apply(back, [0, 0.27, 0.06]), apply(back, [-0.22, 0, 0.06]), apply(back, [0.22, 0, 0.06])]);
      G('z_doors').add(Geo.tube([[s * 0.705, 0.775, -0.7], [s * 0.705, 0.78, 0], [s * 0.705, 0.775, 0.62]], 0.008, 6), null, WHITE);
      this.pts.zone.doors = (this.pts.zone.doors || []).concat([[s * 0.7, 0.78, -0.4], [s * 0.7, 0.78, 0.3]]);
      G('z_foot').add(Geo.tube([[s * 0.12, 0.56, 0.44], [s * 0.62, 0.56, 0.44]], 0.008, 6), null, WHITE);
      G('z_footPool').add(pool, M4.S(M4.at(s * 0.36, 0.345, 0.22), 0.32, 1, 0.3), pfall);
      this.pts.zone.foot = (this.pts.zone.foot || []).concat([[s * 0.36, 0.5, 0.36]]);
      G('z_console').add(Geo.tube([[s * 0.115, 0.56, -0.5], [s * 0.115, 0.56, 0.5]], 0.007, 6), null, WHITE);
      this.pts.zone.console = (this.pts.zone.console || []).concat([[s * 0.115, 0.56, 0]]);
      this.pts.reading.push([s * 0.22, roofY(s * 0.22, 0.38) - 0.035, 0.38]);
      G('reading').add(Geo.sphere(12, 6), M4.S(M4.at(s * 0.22, roofY(s * 0.22, 0.38) - 0.03, 0.38), 0.03, 0.01, 0.03), WHITE);
    }
    // centre pieces (built once)
    G('cabin').add(Geo.rbox(1.42, 0.04, 1.9, 0.02, 1), M4.at(0, 0.33, -0.05), CABIN);
    G('cabin').add(Geo.rbox(1.42, 0.16, 0.34, 0.05, 1), M4.at(0, 0.7, 0.62), CABIN);
    G('cabin').add(Geo.rbox(0.22, 0.18, 1.05, 0.04, 1), M4.at(0, 0.44, -0.02), CABIN);
    G('trim').add(Geo.torus(0.165, 0.02, 28, 8), alongY([-0.36, 0.8, 0.4], [0, 0.45, -1]), hex('#2a2c31'));
    G('z_dash').add(Geo.tube([[-0.66, 0.785, 0.452], [-0.3, 0.79, 0.445], [0, 0.792, 0.44], [0.3, 0.79, 0.445], [0.66, 0.785, 0.452]], 0.008, 6), null, WHITE);
    this.pts.zone.dash = [[-0.4, 0.79, 0.44], [0, 0.79, 0.44], [0.4, 0.79, 0.44]];
    const domeP = [0, roofY(0, 0.05) - 0.03, 0.05];
    G('dome').add(Geo.sphere(16, 8), M4.S(M4.at(...domeP), 0.07, 0.012, 0.07), WHITE); this.pts.dome.push(sub(domeP, [0, 0.03, 0]));
    let sd = 11; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 46; k++) { const x = -0.5 + rnd(), zz = -0.62 + rnd() * 1.05; this.pts.stars.push([x, roofY(x, zz) - 0.03, zz, rnd() * 6.28]); }
    // rear centre: light bar, third brake light, number plate
    const bar = []; for (let k = 0; k <= 10; k++) bar.push(place(-0.52 + k * 0.104, 0.786, false, 0.012).p);
    G('tailBar').add(Geo.tube(bar, 0.0065, 8), null, WHITE); bar.forEach((q, k) => { if (k % 2 === 1) this.pts.tail.push(q); });
    const C = place(0, 0.9, false, 0.012);
    G('cbl').add(Geo.rbox(0.42, 0.018, 0.008, 0.006, 1), faceZ(C.p, C.n), WHITE); this.pts.cbl.push(C.p);
    const Pl = place(0, 0.56, false, 0.01);
    G('plate').add(Geo.rbox(0.47, 0.11, 0.008, 0.01, 1), faceZ(Pl.p, Pl.n), WHITE); this.pts.plate.push(Pl.p);
    const pool = disc(10, 48), pfall = (x, y, zz, nx, ny, nz, lx, ly, lz) => { const r = Math.min(1, Math.hypot(lx, lz)), k = Math.pow(1 - r, 1.5); return [k, k, k]; };
    G('underPool').add(pool, M4.S(M4.at(0, 0.014, 0), 1.65, 1, 3.0), pfall);
    // ground: dark floor, darker contact shadow under the car (vertex colour, no extra pass)
    G('ground').add(disc(36, 72), M4.S(M4.at(0, 0, 0), 26, 1, 26), (x, y, zz) => {
      const e = Math.hypot(x / 1.15, zz / 2.45), sh = Math.min(1, Math.max(0, (e - 0.75) / 0.75));
      const k = 0.075 * (0.18 + 0.82 * sh) * Math.max(0.25, 1 - Math.hypot(x, zz) / 22);
      return [k, k, k * 1.1];
    });

    // meshes → items
    this.items = {};
    const I = (name, o = {}) => { const mb = groups.get(name); if (!mb || mb.empty) return; this.items[name] = { mesh: R.mesh(mb), m: M4.I(), tint: [1, 1, 1], spec: 0, ...o }; };
    I('ground', { spec: 0.15 });
    I('body', { spec: 0.9 }); I('headGlass', { spec: 1.4 }); I('tailGlass', { spec: 1.2 });
    I('chrome', { spec: 1.6 }); I('dark', { spec: 0.8 }); I('trim', { spec: 0.5 });
    I('cabin', { spec: 0.2 }); I('leather', { spec: 0.35 });
    I('canopy', { spec: 1.3, alpha: 1 }); I('glass', { spec: 1.5, trans: true, alpha: 0.82 });
    for (const n of ['lowLens', 'hiOn', 'hiMask', 'hiRefl', 'hiChip', 'drl', 'fog', 'brake', 'tailGuide', 'tailBar', 'rev', 'cbl', 'plate', 'underTube', 'dome', 'reading',
      'z_dash', 'z_doors', 'z_foot', 'z_console', 'z_seats', 'ind0', 'ind1', 'ind2', 'ind3', 'ind4', 'ind5']) I(n);
    for (const n of ['lowBeam', 'hiBeamA', 'hiBeamB', 'fogBeam', 'lowPool', 'hiPoolA', 'hiPoolB', 'fogPool', 'underPool', 'z_footPool']) I(n, { add: true, emit: 1, alpha: 1 });
  }

  /* ------------------------------- input -------------------------------- */
  _input() {
    let d = null;
    this.canvas.addEventListener('pointerdown', (e) => { d = { x: e.clientX, y: e.clientY, yaw: this.off.yaw, pitch: this.off.pitch }; try { this.canvas.setPointerCapture(e.pointerId); } catch { /* synthetic */ } });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!d) return; const s = Display.scale || 1;
      this.off.yaw = Math.max(-1.2, Math.min(1.2, d.yaw - (e.clientX - d.x) / s * 0.005));
      this.off.pitch = Math.max(-0.08, Math.min(0.7, d.pitch + (e.clientY - d.y) / s * 0.003));
    });
    const up = () => { d = null; }; this.canvas.addEventListener('pointerup', up); this.canvas.addEventListener('pointercancel', up);
  }
  visible() {
    const c = this.canvas; if (!c.isConnected || c.offsetParent === null) return false;
    const dev = document.getElementById('device'); if (dev?.dataset.saver === 'on') return false;
    const win = c.closest('.app-window'); if (win && !win.classList.contains('active')) return false;
    return true;
  }

  /* ------------------------------- frame -------------------------------- */
  _frame(dt) {
    if (this.dead || !this.visible()) return;
    const t = (performance.now() - this.t0) / 1000, S = Lighting.s, e = S.ext, hd = Lighting.head(), it = this.items;
    // camera
    const P = POSES[this.mode], c = this.cam, k = 1 - Math.exp(-dt * 2.6);
    c.yaw += (P.yaw + this.off.yaw + Math.sin(t * 0.17) * 0.035 - c.yaw) * k; c.pitch += (P.pitch + this.off.pitch - c.pitch) * k; c.dist += (P.dist - c.dist) * k;
    for (let i = 0; i < 3; i++) c.t[i] += (P.t[i] - c.t[i]) * k;
    const eye = [c.t[0] + Math.sin(c.yaw) * Math.cos(c.pitch) * c.dist, c.t[1] + Math.sin(c.pitch) * c.dist, c.t[2] + Math.cos(c.yaw) * Math.cos(c.pitch) * c.dist];

    // lamp states
    const on = (name, col, kk, spec = 0) => { const x = it[name]; if (!x) return; x.hidden = false; x.tint = mulc(col, kk); x.emit = 1; x.spec = spec; };
    const off = (name, grey = 0.16, spec = 1.2) => { const x = it[name]; if (!x) return; x.hidden = false; x.tint = [grey, grey, grey * 1.05]; x.emit = 0; x.spec = spec; };
    const vis = (name, v) => { if (it[name]) it[name].hidden = !v; };
    const lowC = hex(e.low.color), highC = hex(e.high.color), drlC = hex(e.drl.color), fogC = hex(e.fog.color), indC = hex(e.indicator.color);
    const brkC = hex(e.brake.color), revC = hex(e.reverse.color), undC = hex(e.under.color);
    const lvl = 0.35 + 0.65 * (S.extLevel ?? 0.8), kLow = Math.min(1.25, TECH[e.low.tech]?.k ?? 1);
    const matrix = e.high.tech === 'matrix' || e.high.tech === 'laser', masked = hd.high && matrix && S.autoHigh;
    const fogOn = e.fog.on && S.headMode !== 'off', brk = !!this.test.brake, rev = !!this.test.reverse;
    const sw = (performance.now() - this.sweep0) / 1000, sweeping = sw >= 0 && sw < 2.2;
    const pos = hd.park ? lvl : 0;

    hd.low ? on('lowLens', lowC, 0.95 * kLow) : off('lowLens', 0.07, 1.6);
    vis('lowBeam', hd.low); vis('lowPool', hd.low);
    if (hd.low) { it.lowBeam.tint = mulc(lowC, 0.022 * kLow); it.lowPool.tint = mulc(lowC, 0.2 * kLow); }
    vis('hiOn', matrix); vis('hiMask', matrix); vis('hiRefl', !matrix); vis('hiChip', !matrix);
    if (matrix) { hd.high ? on('hiOn', highC, 1) : off('hiOn', 0.1); hd.high && !masked ? on('hiMask', highC, 1) : off('hiMask', 0.1); }
    else { hd.high ? on('hiChip', highC, 0.9) : off('hiChip', 0.18); it.hiRefl.tint = hd.high ? mulc(highC, 0.6) : [0.55, 0.57, 0.6]; it.hiRefl.emit = hd.high ? 0.2 : 0; }
    vis('hiBeamA', hd.high); vis('hiPoolA', hd.high); vis('hiBeamB', hd.high && !masked); vis('hiPoolB', hd.high && !masked);
    if (hd.high) { it.hiBeamA.tint = mulc(highC, 0.02); it.hiPoolA.tint = mulc(highC, 0.17); if (it.hiBeamB) { it.hiBeamB.tint = mulc(highC, 0.018); it.hiPoolB.tint = mulc(highC, 0.15); } }
    const drlI = sweeping ? Math.min(1, sw / 1.2) : hd.drl;
    drlI > 0 ? on('drl', drlC, 0.4 + 0.6 * drlI) : off('drl', 0.2, 0.6);
    fogOn ? on('fog', fogC, 1) : off('fog', 0.08, 1.4);
    vis('fogBeam', fogOn); vis('fogPool', fogOn); if (fogOn) { it.fogBeam.tint = mulc(fogC, 0.02); it.fogPool.tint = mulc(fogC, 0.18); }
    // sequential indicators (hazard), or the welcome sweep
    const ph = (t % 0.9) / 0.9, seqOn = (i) => (S.hazard && ph > 0.05 + i * 0.07 && ph < 0.58) || (sweeping && sw > i * 0.12 && sw < 1.4 + i * 0.05);
    for (let i = 0; i < 6; i++) seqOn(i) ? on('ind' + i, indC, 1) : off('ind' + i, 0.13, 0.8);
    // rear
    const barI = sweeping ? Math.min(1, sw / 1.6) : brk ? 1 : pos;
    barI > 0 ? on('tailBar', brkC, 0.35 + 0.65 * barI) : off('tailBar', 0.12);
    barI > 0 ? on('tailGuide', brkC, 0.35 + 0.65 * barI) : off('tailGuide', 0.12);
    brk ? on('brake', brkC, 1) : pos ? on('brake', brkC, 0.22 + 0.25 * pos) : off('brake', 0.09, 1);
    if (!brk && !pos && it.brake) it.brake.tint = [0.16, 0.02, 0.03];
    rev ? on('rev', revC, 1) : off('rev', 0.14, 1);
    brk ? on('cbl', brkC, 1) : off('cbl', 0.1, 1);
    if (it.cbl && !brk) it.cbl.tint = [0.14, 0.02, 0.03];
    hd.park ? on('plate', [0.95, 0.96, 1], 0.34) : off('plate', 0.2, 0.4);
    vis('underPool', e.under.on); e.under.on ? on('underTube', undC, lvl) : off('underTube', 0.1);
    if (e.under.on) it.underPool.tint = mulc(undC, 0.85 * lvl);
    // cabin: glass becomes transparent in the Interior view
    const tA = this.mode === 'int' ? 0.12 : 1, gA = this.mode === 'int' ? 0.1 : 0.82;
    it.canopy.alpha += (tA - it.canopy.alpha) * k; it.glass.alpha += (gA - it.glass.alpha) * k;
    if (Math.abs(it.canopy.alpha - tA) < 0.004) it.canopy.alpha = tA;
    it.canopy.trans = it.canopy.alpha < 0.999;
    const showCabin = it.canopy.alpha < 0.85;
    for (const n of ['cabin', 'leather', 'trim']) vis(n, showCabin);
    const zI = {};
    ZONES.forEach((zn, i) => { const zs = S.zones[zn.id], lit = S.on && zs.on; zI[zn.id] = lit ? Math.max(0.08, S.brightness * Lighting.fxLevel(i, t)) : 0; });
    for (const zn of ['dash', 'doors', 'foot', 'console', 'seats']) {
      const name = 'z_' + zn; if (!showCabin) { vis(name, false); continue; }
      zI[zn] > 0 ? on(name, hex(S.zones[zn].color), 0.45 + 0.75 * zI[zn]) : off(name, 0.14, 0.5);
    }
    vis('z_footPool', showCabin && zI.foot > 0); if (zI.foot > 0) it.z_footPool.tint = mulc(hex(S.zones.foot.color), 0.7 * zI.foot);
    vis('dome', showCabin); vis('reading', showCabin);
    if (showCabin) { S.dome ? on('dome', [1, 0.95, 0.85], 1) : off('dome', 0.25, 0.6); S.reading ? on('reading', [1, 0.95, 0.85], 1) : off('reading', 0.25, 0.6); }

    // glow billboards (cheap bloom)
    const pb = this.pBuf; let n = 0;
    const glow = (p, size, col, a) => { if (n >= 2040 || a <= 0.003) return; pb.set([p[0], p[1], p[2], size, col[0], col[1], col[2], Math.min(1, a), 0], n * 9); n++; };
    if (hd.low) for (const p of this.pts.lens) { glow(p, 0.15, [1, 1, 1], 0.8); glow(p, 0.42, lowC, 0.3 * kLow); glow(p, 1.4, lowC, 0.07); }
    if (hd.high) for (const p of this.pts.hi) { glow(p, 0.15, [1, 1, 1], 0.55); glow(p, 0.5, highC, 0.18); }
    if (drlI > 0) for (const p of this.pts.drl) glow(p, 0.11, drlC, 0.45 * drlI);
    if (fogOn) for (const p of this.pts.fog) { glow(p, 0.16, [1, 1, 1], 0.8); glow(p, 0.5, fogC, 0.35); }
    for (let i = 0; i < 6; i++) if (seqOn(i)) for (const p of this.pts.ind[i]) glow(p, 0.13, indC, 0.75);
    if (barI > 0) for (const p of this.pts.tail) glow(p, 0.16, brkC, 0.32 * barI + (brk ? 0.25 : 0));
    if (brk) { for (const p of this.pts.brake) { glow(p, 0.5, brkC, 0.6); glow(p, 1.4, brkC, 0.14); } for (const p of this.pts.cbl) glow(p, 0.45, brkC, 0.5); }
    if (rev) for (const p of this.pts.rev) { glow(p, 0.2, [1, 1, 1], 0.9); glow(p, 0.8, revC, 0.3); }
    if (hd.park) for (const p of this.pts.plate) glow(p, 0.35, [1, 1, 1], 0.12);
    if (sweeping) { const bx = -0.6 + (sw / 1.6) * 1.2; if (sw < 1.7) glow([bx, 0.79, -2.25], 0.4, [1, 1, 1], 0.75); }
    if (showCabin) {
      for (const zn of ['dash', 'doors', 'foot', 'console', 'seats']) if (zI[zn] > 0) for (const p of this.pts.zone[zn] || []) glow(p, 0.42, hex(S.zones[zn].color), 0.3 * zI[zn]);
      if (zI.roof > 0) { const rc = hex(S.zones.roof.color); for (const s of this.pts.stars) glow(s, 0.03 + 0.012 * Math.sin(s[3] * 3), rc, zI.roof * (0.55 + 0.45 * Math.sin(t * 2.2 + s[3]))); }
      if (S.dome) for (const p of this.pts.dome) { glow(p, 0.3, [1, 0.96, 0.88], 0.8); glow(p, 1.2, [1, 0.93, 0.8], 0.22); }
      if (S.reading) for (const p of this.pts.reading) { glow(p, 0.16, [1, 0.96, 0.88], 0.8); glow(p, 0.6, [1, 0.93, 0.8], 0.2); }
    }

    const items = [];
    for (const name in it) { const x = it[name]; if (!x.hidden) items.push(x); }
    const w = this.canvas.offsetWidth || 1, h = this.canvas.offsetHeight || 1;
    this.R.render({
      w, h, ratio: Math.min(1.25, (window.devicePixelRatio || 1) * (Display.scale || 1)),
      eye, target: c.t, fov: 0.56, near: 0.05, far: 80, time: t, wind: 0, shiftY: this.shiftY ?? 0.39,
      sunDir: norm([0.35, 0.85, 0.4]), sunCol: [0.33, 0.35, 0.4], sunGlow: [0, 0, 0],
      sky: [[0.012, 0.012, 0.016], [0.03, 0.03, 0.036], [0.004, 0.004, 0.006]], sunScreen: [-3, -3], horizon: 0.42,
      hemiSky: [0.13, 0.14, 0.17], hemiGround: [0.02, 0.02, 0.025], fog: [0.006, 0.006, 0.008], fogRange: [9, 30],
      items, particles: pb, pCount: n, pSplit: 0,
    });
  }
}
