// Controlled Integrator ("ControlVehicle") — the Frontier engine's reference vehicle, loaded from the
// engine's own FCT1 binaries (assets/vehicle/*.face, copied from Content/Geometry/Vehicles in the
// Frontier engine repository). This is a straight port of Engine/Codecs/ControlVehicleSurfaceDecoder:
//   header  : 'FCT1' u32 vertexCount, u32 faceCount, u32 flags (bit0 = corner normals), 32 B bounds/pad
//   payload : f32[3·V] positions · u32[3·F] indices · u32[F] part-group codes · (f32[9·F] corner normals)
// One body + one rim + one tyre stream are instanced onto the four canonical axle mounts (right side
// mirrored laterally), exactly like DecodeAssembledVehicle().
//
// Authored space: +X forward, +Y left, +Z up (metres). HMI space: +X = vehicle left, +Y up, +Z forward
// (same handedness, matching carmesh.js where the FL corner sits at +X),
// scaled so the 6.22 m body matches the HMI's 4.5 m display length (S below) and the tyres rest on y = 0.
// C++ port: use ControlVehicleSurfaceDecoder directly; this file only exists for the browser build.

export const SLOT = { BODY: 0, CANOPY: 1, GLASS: 2, PLASTIC: 3, TYRE: 4, RIM: 5, CAP: 6, BRAKE: 7, TRIM: 8, HEAD: 9, TAIL: 10 };
export const SLOT_NAMES = ['Body coat', 'Canopy gloss', 'Glass', 'Intake polymer', 'Tyre rubber', 'Rim alloy', 'Wheel cap', 'Brake disc', 'Satin trim', 'Headlamp', 'Tail-lamp'];
/** Material base colours from Content/Materials/Automotive/*.MaterialSpace (linear → sRGB-ish hex). */
export const SLOT_COLORS = ['#1f5fd6', '#0b0c0f', '#1a2a3a', '#16171a', '#0f1012', '#d6dbe5', '#c78a3d', '#a9adb5', '#2b2e33', '#eef4ff', '#d4141c'];

export const PART = { BODY: 0, FL: 1, FR: 2, RL: 3, RR: 4 };
const MOUNTS = [ // authored axle mounts (ControlVehicleSurfaceDecoder.cpp · CanonicalAxleMounts)
  { p: [1.7274, 1.0475, 0.0914], mirror: false, part: PART.FL },
  { p: [1.7274, -1.0475, 0.0914], mirror: true, part: PART.FR },
  { p: [-1.6686, 1.0475, 0.0914], mirror: false, part: PART.RL },
  { p: [-1.6686, -1.0475, 0.0914], mirror: true, part: PART.RR },
];
const RIM_SCALE = 0.34460 / 0.344818;
const TYRE_R = 0.50857;
const GROUND_Z = 0.0914 - TYRE_R;     // authored Z of the tyre contact patch
export const S = 4.5 / 6.22018;        // authored metres → HMI display metres

const bodySlot = (c) => ({ 6: SLOT.BODY, 7: SLOT.GLASS, 8: SLOT.PLASTIC, 9: SLOT.CANOPY, 10: SLOT.CAP, 11: SLOT.BRAKE, 12: SLOT.TRIM, 13: SLOT.HEAD, 14: SLOT.TAIL }[c] ?? SLOT.TRIM);

/** Decode one FCT1 buffer. Returns { V, F, pos: Float32Array, idx: Uint32Array, code: Uint32Array }. */
export function decodeFCT1(buf) {
  const dv = new DataView(buf);
  if (dv.byteLength < 48 || String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'FCT1') throw new Error('Payload magic is not FCT1');
  const V = dv.getUint32(4, true), F = dv.getUint32(8, true), flags = dv.getUint32(12, true);
  const expected = 48 + V * 12 + F * 12 + F * 4 + (flags & 1 ? F * 36 : 0);
  if (dv.byteLength !== expected) throw new Error('FCT1 binary byte length mismatch');
  let o = 48;
  const pos = new Float32Array(V * 3); for (let i = 0; i < pos.length; i++, o += 4) pos[i] = dv.getFloat32(o, true);
  const idx = new Uint32Array(F * 3); for (let i = 0; i < idx.length; i++, o += 4) idx[i] = dv.getUint32(o, true);
  const code = new Uint32Array(F); for (let i = 0; i < F; i++, o += 4) code[i] = dv.getUint32(o, true);
  return { V, F, pos, idx, code };
}

/** Feature edges of a stream: boundaries, part-code borders and creases sharper than `deg`. */
function featureEdges(st, deg) {
  const { F, pos, idx, code } = st;
  const fn = new Float32Array(F * 3);
  for (let f = 0; f < F; f++) {
    const a = idx[f * 3] * 3, b = idx[f * 3 + 1] * 3, c = idx[f * 3 + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
    fn[f * 3] = nx / l; fn[f * 3 + 1] = ny / l; fn[f * 3 + 2] = nz / l;
  }
  const map = new Map();
  for (let f = 0; f < F; f++) for (let k = 0; k < 3; k++) {
    const i = idx[f * 3 + k], j = idx[f * 3 + (k + 1) % 3];
    const key = i < j ? i * 1e6 + j : j * 1e6 + i;
    const e = map.get(key); if (e) e.push(f); else map.set(key, [f]);
  }
  const cos = Math.cos(deg * Math.PI / 180), out = [];
  for (const [key, fs] of map) {
    let keep = fs.length !== 2;
    if (!keep) { const [p, q] = fs; keep = code[p] !== code[q] || fn[p * 3] * fn[q * 3] + fn[p * 3 + 1] * fn[q * 3 + 1] + fn[p * 3 + 2] * fn[q * 3 + 2] < cos; }
    if (keep) out.push(Math.floor(key / 1e6), key % 1e6, code[fs[0]]);
  }
  return out;
}

/** Authored (+ mount / mirror / scale) → HMI display coordinates. */
function xf(st, i, m, scale) {
  const sy = m && m.mirror ? -1 : 1, mp = m ? m.p : [0, 0, 0];
  const ax = mp[0] + st.pos[i * 3] * scale, ay = mp[1] + st.pos[i * 3 + 1] * scale * sy, az = mp[2] + st.pos[i * 3 + 2] * scale;
  return [ay * S, (az - GROUND_Z) * S, ax * S];
}

export const CV = {
  ready: false, error: null,
  name: 'Controlled Integrator', code: 'ControlVehicle',
  stats: null,
  /** Triangles in HMI space: pos (9/tri), nrm (9/tri, flat), slot (1/tri), part (1/tri). */
  tris: null,
  /** Edge line-list in HMI space: { body: [x,y,z,code…], wheels: [{part, tyre:[…], rim:[…]}] } */
  edges: null,
  /** Wheel centres in HMI space, FL FR RL RR. */
  wheels: MOUNTS.map((m) => ({ part: m.part, x: m.p[1] * S, y: (m.p[2] - GROUND_Z) * S, z: m.p[0] * S, r: TYRE_R * S })),
  bounds: null,

  async load(base = 'assets/vehicle/') {
    if (this._p) return this._p;
    this._p = (async () => {
      try {
        const get = (n) => fetch(base + 'ControlVehicle' + n + '.face').then((r) => { if (!r.ok) throw new Error(n + ' ' + r.status); return r.arrayBuffer(); });
        const [b, r, t] = await Promise.all([get('Body'), get('Rim'), get('Tyre')]);
        this.assemble(decodeFCT1(b), decodeFCT1(r), decodeFCT1(t));
        this.ready = true;
      } catch (e) { this.error = e; console.warn('ControlVehicle unavailable, using procedural vehicle', e); }
      return this.ready;
    })();
    return this._p;
  },

  assemble(body, rim, tyre) {
    const pos = [], nrm = [], slot = [], part = [];
    const push = (st, m, scale, prt, slotOf) => {
      const flip = m && m.mirror;
      for (let f = 0; f < st.F; f++) {
        const order = flip ? [0, 2, 1] : [0, 1, 2];
        const P = order.map((k) => xf(st, st.idx[f * 3 + k], m, scale));
        const [a, b, c] = P;
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        pos.push(...a, ...b, ...c); nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
        slot.push(slotOf(st.code[f])); part.push(prt);
      }
    };
    push(body, null, 1, PART.BODY, bodySlot);
    for (const m of MOUNTS) { push(tyre, m, 1, m.part, () => SLOT.TYRE); push(rim, m, RIM_SCALE, m.part, (c) => (c === 10 ? SLOT.CAP : SLOT.RIM)); }
    this.tris = { pos: new Float32Array(pos), nrm: new Float32Array(nrm), slot: new Uint8Array(slot), part: new Uint8Array(part), count: slot.length };
    // bounds
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pos[i + k]); mx[k] = Math.max(mx[k], pos[i + k]); }
    this.bounds = { min: mn, max: mx };
    // feature edges (computed once in authored space, instanced per wheel)
    const be = featureEdges(body, 2), te = featureEdges(tyre, 14), re = featureEdges(rim, 16);
    const line = (st, list, m, scale) => { const o = []; for (let i = 0; i < list.length; i += 3) o.push(...xf(st, list[i], m, scale), list[i + 2], ...xf(st, list[i + 1], m, scale), list[i + 2]); return o; };
    this.edges = { body: line(body, be, null, 1), wheels: MOUNTS.map((m) => ({ part: m.part, tyre: line(tyre, te, m, 1), rim: line(rim, re, m, RIM_SCALE) })) };
    this.stats = { triangles: slot.length, bodyTriangles: body.F, rimTriangles: rim.F * 4, tyreTriangles: tyre.F * 4, vertices: body.V + 4 * (rim.V + tyre.V), lengthM: 6.22, widthM: 2.5, wheelbaseM: 3.396, trackM: 2.095, tyreDiaM: 1.017 };
  },
};
