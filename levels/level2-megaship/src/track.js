// Level 2 race line. Everything is authored in SHIP-LOCAL space:
//   +Z = towards the bow, +Y = ship "up" (deck normal), +X = port→starboard.
// The whole level hangs under `shipRoot`, which tumbles (roll ~90°, pitch ~40°).
import * as THREE from 'three/webgpu';

const D2R = Math.PI / 180;

// ------------------------------------------------------------------ waypoints
function helix(cx, cz, R, y0, y1, a0, a1, steps) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = (a0 + (a1 - a0) * t) * D2R;
    pts.push([cx + R * Math.cos(a), y0 + (y1 - y0) * t, cz + R * Math.sin(a)]);
  }
  return pts;
}

export const WAYPOINTS = [
  // Z1 hangar bay (start grid)
  [0, 0, -1150], [0, 0, -1100], [-14, 0, -1045], [-28, 1, -990],
  // Z2 engine spine – S-bends, climbs and dips outside along the spine truss
  [-30, 2, -960], [-8, 10, -905], [30, 18, -855], [44, 18, -800], [20, 10, -745], [-22, 2, -695], [-38, -2, -650],
  // Z3 cargo hold – snaking elevated deck between stacks & swinging containers
  [-30, -4, -608], [0, -8, -570], [45, -8, -525], [62, 0, -470], [45, 12, -415], [0, 20, -370], [-45, 14, -325], [-48, 6, -285],
  // Z4 the break – skeleton tunnel, detachable bridge across the gap, torn front section
  [-30, 2, -252], [-6, 0, -222], [12, 0, -196], [14, -4, -130], [8, -7, -75], [40, -8, 5],
  // Z5 reactor corkscrew – one full descending helix around the unstable core
  ...helix(0, 80, 60, -8, -48, 0, 360, 8),
  // Z6 re-entry gallery – climbing S along the hull, huge windows into the fire
  [62, -48, 150], [40, -40, 225], [0, -28, 300], [-30, -18, 375], [-15, -8, 450], [20, 0, 520],
  // Z7 bow escape bay – finish
  [24, 2, 566], [10, 4, 615], [0, 5, 665], [0, 5, 728],
];
// helix() duplicates nothing, but [40,-8,5] -> helix start (60,-8,80) is fine.

// Segment kinds are switched where the line crosses module walls (z planes).
export const Z_BOUNDS = [
  { z: -965, kind: 'tunnel' },     // hangar -> spine
  { z: -612, kind: 'hold' },       // spine  -> cargo hold
  { z: -258, kind: 'skeleton' },   // hold   -> exposed break
  { z: -196, kind: 'bridge' },     // detachable bridge
  { z: -128, kind: 'skeleton' },   // torn front section
  { z: -15, kind: 'corkscrew' },   // reactor module
  { z: 175, kind: 'gallery' },     // re-entry gallery
  { z: 562, kind: 'bow' },         // escape bay
];

export const ZONES = [
  { id: 1, name: 'HANGAR BAY 07', sub: 'Stern · artificial gravity failing', env: 0, z0: -Infinity },
  { id: 2, name: 'ENGINE SPINE', sub: 'Vacuum outside · grav-plating flicker', env: 0, z0: -965 },
  { id: 3, name: 'CARGO HOLD C', sub: 'Hull breached · decompression', env: 0, z0: -612 },
  { id: 4, name: 'THE BREAK', sub: 'Ship snapped in two · zero-g · debris', env: 0.45, z0: -258 },
  { id: 5, name: 'REACTOR CORKSCREW', sub: 'Atmosphere contact · core unstable', env: 1, z0: -15 },
  { id: 6, name: 'RE-ENTRY GALLERY', sub: 'Hull burning · structure collapsing', env: 1, z0: 175 },
  { id: 7, name: 'BOW ESCAPE BAY', sub: 'Finish · launch doors', env: 1, z0: 562 },
];

export const PROFILES = {
  // drivable half width, ceiling height, render profile id
  hangar: { half: 9, height: 40 },
  tunnel: { half: 7.2, height: 10.5 },
  hold: { half: 9, height: 40 },
  skeleton: { half: 7.2, height: 10.5 },
  bridge: { half: 7.2, height: 10 },
  corkscrew: { half: 7.2, height: 10.5 },
  gallery: { half: 10, height: 16 },
  bow: { half: 9, height: 40 },
};

// ------------------------------------------------------------------ Track
export class Track {
  constructor() {
    const pts = WAYPOINTS.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    this.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    this.step = 1.0;
    this._sample();
  }

  _sample() {
    const curve = this.curve;
    // dense param sampling -> arc length table
    const M = 20000;
    const tmp = new THREE.Vector3(), prev = curve.getPoint(0);
    const lens = new Float32Array(M + 1);
    for (let i = 1; i <= M; i++) {
      curve.getPoint(i / M, tmp);
      lens[i] = lens[i - 1] + tmp.distanceTo(prev);
      prev.copy(tmp);
    }
    this.length = lens[M];
    const n = Math.floor(this.length / this.step) + 1;
    this.n = n;
    this.P = new Float32Array(n * 3);
    this.T = new Float32Array(n * 3);
    this.N = new Float32Array(n * 3);
    this.B = new Float32Array(n * 3);
    this.kind = new Array(n);
    this.half = new Float32Array(n);
    this.curv = new Float32Array(n);
    this.vmax = new Float32Array(n);
    let j = 0;
    const p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const s = i * this.step;
      while (j < M && lens[j + 1] < s) j++;
      const f = (s - lens[j]) / Math.max(1e-6, lens[j + 1] - lens[j]);
      const t = (j + Math.min(1, Math.max(0, f))) / M;
      curve.getPoint(t, p);
      this.P[i * 3] = p.x; this.P[i * 3 + 1] = p.y; this.P[i * 3 + 2] = p.z;
    }
    // tangents by central differences
    const T = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      T.set(this.P[b * 3] - this.P[a * 3], this.P[b * 3 + 1] - this.P[a * 3 + 1], this.P[b * 3 + 2] - this.P[a * 3 + 2]).normalize();
      this.T[i * 3] = T.x; this.T[i * 3 + 1] = T.y; this.T[i * 3 + 2] = T.z;
    }
    // lateral curvature (signed, in the ship-up frame) -> auto banking
    const up = new THREE.Vector3(0, 1, 0);
    const B0 = new THREE.Vector3(), Ta = new THREE.Vector3(), Tb = new THREE.Vector3();
    const kLat = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 4), b = Math.min(n - 1, i + 4);
      Ta.fromArray(this.T, a * 3); Tb.fromArray(this.T, b * 3);
      T.fromArray(this.T, i * 3);
      B0.crossVectors(T, up).normalize();
      const dT = Tb.sub(Ta).multiplyScalar(1 / ((b - a) * this.step));
      kLat[i] = dT.dot(B0);
      this.curv[i] = dT.length();
    }
    const W = 30;
    const bank = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let acc = 0, c = 0;
      for (let k = -W; k <= W; k++) { const q = i + k; if (q >= 0 && q < n) { acc += kLat[q]; c++; } }
      bank[i] = THREE.MathUtils.clamp((acc / c) * 900, -32, 32) * D2R;
    }
    this.bank = bank;
    // frames: N = up rotated about T by bank, orthonormalised
    const N = new THREE.Vector3(), B = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      T.fromArray(this.T, i * 3);
      B0.crossVectors(T, up).normalize(); // right
      N.crossVectors(B0, T).normalize();   // up ⟂ T
      // tilt N toward the inside of the turn
      const c = Math.cos(bank[i]), s = Math.sin(bank[i]);
      const Nn = N.clone().multiplyScalar(c).addScaledVector(B0, s).normalize();
      B.crossVectors(T, Nn).normalize();
      this.N[i * 3] = Nn.x; this.N[i * 3 + 1] = Nn.y; this.N[i * 3 + 2] = Nn.z;
      this.B[i * 3] = B.x; this.B[i * 3 + 1] = B.y; this.B[i * 3 + 2] = B.z;
    }
    // kinds via z-plane crossings
    this.bounds = [];
    let bi = 0, kind = 'hangar';
    for (let i = 0; i < n; i++) {
      const z = this.P[i * 3 + 2];
      while (bi < Z_BOUNDS.length && z >= Z_BOUNDS[bi].z) {
        this.bounds.push({ s: i * this.step, z: Z_BOUNDS[bi].z, from: kind, to: Z_BOUNDS[bi].kind, i });
        kind = Z_BOUNDS[bi].kind; bi++;
      }
      this.kind[i] = kind;
      this.half[i] = PROFILES[kind].half;
    }
    // segments
    this.segments = [];
    let s0 = 0, k0 = this.kind[0];
    for (let i = 1; i <= n; i++) {
      if (i === n || this.kind[i] !== k0) {
        this.segments.push({ kind: k0, s0, s1: Math.min(this.length, i * this.step) });
        if (i < n) { s0 = i * this.step; k0 = this.kind[i]; }
      }
    }
    // zones by z
    this.zoneStarts = ZONES.map((zn) => {
      if (zn.z0 === -Infinity) return 0;
      const b = this.bounds.find((x) => x.z === zn.z0);
      return b ? b.s : 0;
    });
    // speed limit from curvature (sci-fi grip: ~42 m/s² lateral)
    for (let i = 0; i < n; i++) {
      let k = 0;
      for (let q = Math.max(0, i - 6); q < Math.min(n, i + 6); q++) k = Math.max(k, this.curv[q]);
      this.vmax[i] = Math.min(92, Math.sqrt(42 / Math.max(1e-4, k)));
    }
    this.startS = 30;
    this.finishS = this.sAtZ(700);
  }

  sAtZ(z) {
    for (let i = 0; i < this.n; i++) if (this.P[i * 3 + 2] >= z) return i * this.step;
    return this.length;
  }

  segmentOf(s) {
    for (const g of this.segments) if (s >= g.s0 && s < g.s1) return g;
    return this.segments[this.segments.length - 1];
  }

  zoneIndex(s) {
    let z = 0;
    for (let i = 0; i < this.zoneStarts.length; i++) if (s >= this.zoneStarts[i]) z = i;
    return z;
  }

  idx(s) { return Math.max(0, Math.min(this.n - 1, Math.round(s / this.step))); }

  // interpolated frame (P,T,N,B) at arc length s
  frame(s, o) {
    const x = Math.max(0, Math.min(this.length - 1e-3, s)) / this.step;
    const i = Math.min(this.n - 2, Math.floor(x));
    const f = x - i;
    const lerp3 = (arr, out) => out.set(
      arr[i * 3] + (arr[i * 3 + 3] - arr[i * 3]) * f,
      arr[i * 3 + 1] + (arr[i * 3 + 4] - arr[i * 3 + 1]) * f,
      arr[i * 3 + 2] + (arr[i * 3 + 5] - arr[i * 3 + 2]) * f);
    lerp3(this.P, o.P); lerp3(this.T, o.T).normalize(); lerp3(this.N, o.N).normalize(); lerp3(this.B, o.B).normalize();
    return o;
  }

  // local point: d = right offset, h = height above floor
  point(s, d, h, out, fr = this._fr) {
    this.frame(s, fr);
    return out.copy(fr.P).addScaledVector(fr.B, d).addScaledVector(fr.N, h);
  }

  // rigid matrix with basis (left, up, forward) – right-handed (no mirroring)
  matrix(s, out, d = 0, h = 0, fr = this._fr) {
    this.frame(s, fr);
    const L = this._L.copy(fr.B).negate();
    const P = this._p.copy(fr.P).addScaledVector(fr.B, d).addScaledVector(fr.N, h);
    out.makeBasis(L, fr.N, fr.T);
    out.setPosition(P);
    return out;
  }

  // nearest s to a local point (windowed search around hint)
  nearestS(p, hint = null, win = 120) {
    let best = 0, bd = Infinity;
    const a = hint == null ? 0 : Math.max(0, this.idx(hint) - win);
    const b = hint == null ? this.n : Math.min(this.n, this.idx(hint) + win);
    const st = hint == null ? 4 : 1;
    for (let i = a; i < b; i += st) {
      const dx = this.P[i * 3] - p.x, dy = this.P[i * 3 + 1] - p.y, dz = this.P[i * 3 + 2] - p.z;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < bd) { bd = d; best = i; }
    }
    if (hint == null) return this.nearestS(p, best * this.step, 8);
    return best * this.step;
  }
}
Track.prototype._fr = { P: new THREE.Vector3(), T: new THREE.Vector3(), N: new THREE.Vector3(), B: new THREE.Vector3() };
Track.prototype._L = new THREE.Vector3();
Track.prototype._p = new THREE.Vector3();

export function newFrame() {
  return { P: new THREE.Vector3(), T: new THREE.Vector3(), N: new THREE.Vector3(), B: new THREE.Vector3() };
}
