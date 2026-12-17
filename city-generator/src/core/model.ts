/**
 * Scene model: the single place where geometry is emitted.
 *
 * Geometry is stored in two forms:
 *  - Merged channels (one per material family): arbitrary triangles such as
 *    concrete members, prisms with holes, pipes, ground and roads.
 *  - Instanced families (bars, boxes, quads): repeated primitives such as
 *    rebar, mullions, glazing panes and desks. Instancing keeps dense rebar
 *    cages affordable.
 *
 * Every emitted primitive belongs to an element (a structural member, a pipe
 * run, a facade bay...). Elements carry an install day, and every vertex and
 * instance stores it. The renderer uses it to show the construction sequence
 * in a shader clip, and the exporter writes it into the schedule.
 */
import { ShapeUtils, Vector2 } from 'three';
import { Rng } from './rng';
import type { Poly, Pt } from './geom';
import { ccw } from './geom';

export type V3 = [number, number, number];

/** Growable Float32 buffer. */
export class GrowF32 {
  private arr: Float32Array;
  n = 0;
  constructor(cap = 256) {
    this.arr = new Float32Array(cap);
  }
  push(...values: number[]): void {
    for (const v of values) {
      if (this.n >= this.arr.length) {
        const next = new Float32Array(this.arr.length * 2);
        next.set(this.arr);
        this.arr = next;
      }
      this.arr[this.n++] = v;
    }
  }
  toArray(): Float32Array {
    return this.arr.slice(0, this.n);
  }
}

/** Growable Uint32 buffer. */
export class GrowU32 {
  private arr: Uint32Array;
  n = 0;
  constructor(cap = 256) {
    this.arr = new Uint32Array(cap);
  }
  push(...values: number[]): void {
    for (const v of values) {
      if (this.n >= this.arr.length) {
        const next = new Uint32Array(this.arr.length * 2);
        next.set(this.arr);
        this.arr = next;
      }
      this.arr[this.n++] = v;
    }
  }
  toArray(): Uint32Array {
    return this.arr.slice(0, this.n);
  }
}

export interface ElementInit {
  kind: string;
  label: string;
  building: number;
  storey: number;
  activity: string;
  /** Install day (absolute, in days since the project start). */
  day: number;
  /** Rebar that is exposed (by damage or by design) is also drawn in the final-state layer. */
  exposed?: boolean;
}

export interface ElementRecord extends ElementInit {
  id: number;
}

interface Channel {
  name: string;
  pos: GrowF32;
  nrm: GrowF32;
  uv: GrowF32;
  col: GrowF32;
  time: GrowF32;
  idx: GrowU32;
  tri: GrowU32;
  verts: number;
}

export type FamilyType = 'bar' | 'box' | 'quad';

interface Family {
  key: string;
  type: FamilyType;
  channel: string;
  matrix: GrowF32;
  time: GrowF32;
  elem: GrowU32;
  color: GrowF32;
  count: number;
}

export interface ChannelOutput {
  name: string;
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  color: Float32Array;
  time: Float32Array;
  index: Uint32Array;
  triElement: Uint32Array;
  triangles: number;
}

export interface FamilyOutput {
  key: string;
  type: FamilyType;
  channel: string;
  count: number;
  matrix: Float32Array;
  time: Float32Array;
  elem: Uint32Array;
  color: Float32Array;
}

export interface ModelOutput {
  elements: ElementRecord[];
  channels: ChannelOutput[];
  families: FamilyOutput[];
  totalDays: number;
}

export interface GeomOpts {
  /** Extra colour multiplier (per element). */
  color?: [number, number, number];
  /** Explicitly forces the element to be exposed. */
  exposed?: boolean;
  /** Overrides the soot tint at this primitive. */
  flat?: boolean;
}

function sub(a: V3, b: V3): V3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function add(a: V3, b: V3): V3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
function mul(a: V3, s: number): V3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}
function dot(a: V3, b: V3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function len(a: V3): number {
  return Math.hypot(a[0], a[1], a[2]);
}
export function norm(a: V3): V3 {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

/** Any unit vector perpendicular to v. */
export function perpendicular(v: V3): V3 {
  const helper: V3 = Math.abs(v[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  return norm(cross(v, helper));
}

export class Model {
  readonly elements: ElementRecord[] = [];
  private channels = new Map<string, Channel>();
  private families = new Map<string, Family>();
  private cur: { id: number; day: number; tint: number; exposed: boolean; storey: number; building: number } = {
    id: -1,
    day: 0,
    tint: 1,
    exposed: false,
    storey: 0,
    building: 0,
  };
  private tintRng: Rng;
  /** Multiplier for vertex colour as a function of world position (soot, damage). */
  soot: (x: number, y: number, z: number) => number = () => 1;

  constructor(seed = 1) {
    this.tintRng = new Rng(seed);
  }

  // ---------------------------------------------------------------- elements

  begin(init: ElementInit): number {
    const id = this.elements.length;
    this.elements.push({ id, ...init });
    this.cur = {
      id,
      day: init.day,
      tint: 0.95 + 0.1 * this.tintRng.next(),
      exposed: !!init.exposed,
      storey: init.storey,
      building: init.building,
    };
    return id;
  }

  /** Element id currently being emitted. */
  get currentElement(): number {
    return this.cur.id;
  }

  private channel(name: string): Channel {
    let ch = this.channels.get(name);
    if (!ch) {
      ch = {
        name,
        pos: new GrowF32(3072),
        nrm: new GrowF32(3072),
        uv: new GrowF32(2048),
        col: new GrowF32(3072),
        time: new GrowF32(1024),
        idx: new GrowU32(3072),
        tri: new GrowU32(1024),
        verts: 0,
      };
      this.channels.set(name, ch);
    }
    return ch;
  }

  private family(type: FamilyType, channel: string): Family {
    const key = `${type}:${channel}`;
    let f = this.families.get(key);
    if (!f) {
      f = {
        key,
        type,
        channel,
        matrix: new GrowF32(1024),
        time: new GrowF32(256),
        elem: new GrowU32(256),
        color: new GrowF32(768),
        count: 0,
      };
      this.families.set(key, f);
    }
    return f;
  }

  // ------------------------------------------------------- merged geometry

  private vertex(ch: Channel, p: V3, n: V3, u: number, v: number): void {
    ch.pos.push(p[0], p[1], p[2]);
    ch.nrm.push(n[0], n[1], n[2]);
    ch.uv.push(u, v);
    const s = this.cur.tint * this.soot(p[0], p[1], p[2]);
    ch.col.push(s, s, s);
    ch.time.push(this.cur.day);
    ch.verts++;
  }

  /** Planar quad (four points in order around the face) with outward normal n. */
  quad(channel: string, p: [V3, V3, V3, V3], n: V3): void {
    const ch = this.channel(channel);
    let q = p;
    if (dot(cross(sub(p[1], p[0]), sub(p[2], p[0])), n) < 0) q = [p[0], p[3], p[2], p[1]];
    const t1 = norm(sub(q[1], q[0]));
    const t2 = cross(n, t1);
    const base = ch.verts;
    for (const v of q) this.vertex(ch, v, n, dot(v, t1), dot(v, t2));
    ch.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    ch.tri.push(this.cur.id, this.cur.id);
  }

  triangle(channel: string, a: V3, b: V3, c: V3, n: V3): void {
    const ch = this.channel(channel);
    let q = [a, b, c];
    if (dot(cross(sub(b, a), sub(c, a)), n) < 0) q = [a, c, b];
    const t1 = norm(sub(q[1], q[0]));
    const t2 = cross(n, t1);
    const base = ch.verts;
    for (const v of q) this.vertex(ch, v, n, dot(v, t1), dot(v, t2));
    ch.idx.push(base, base + 1, base + 2);
    ch.tri.push(this.cur.id);
  }

  /** Oriented box given by centre, orthonormal right-handed axes and half sizes. */
  obox(channel: string, c: V3, ax: V3, ay: V3, az: V3, hx: number, hy: number, hz: number): void {
    const axes: [V3, V3, V3] = [ax, ay, az];
    const halves: [number, number, number] = [hx, hy, hz];
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      const k = (i + 2) % 3;
      for (const s of [-1, 1]) {
        const n = mul(axes[i], s);
        const fc = add(c, mul(axes[i], s * halves[i]));
        const tj = mul(axes[j], halves[j]);
        const tk = mul(axes[k], halves[k]);
        const p: [V3, V3, V3, V3] = [
          add(fc, add(mul(tj, -1), mul(tk, -1))),
          add(fc, add(tj, mul(tk, -1))),
          add(fc, add(tj, tk)),
          add(fc, add(mul(tj, -1), tk)),
        ];
        this.quad(channel, p, n);
      }
    }
  }

  /** Axis-aligned box between two corners. */
  box(channel: string, min: V3, max: V3): void {
    const c: V3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
    this.obox(
      channel,
      c,
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
      (max[0] - min[0]) / 2,
      (max[1] - min[1]) / 2,
      (max[2] - min[2]) / 2,
    );
  }

  /**
   * Prism extruded from a polygon in XZ between y0 and y1, with holes (the
   * polygon and holes are interpreted with even-odd semantics).
   */
  prism(channel: string, outer: readonly Pt[], holes: readonly Poly[], y0: number, y1: number): void {
    const o = ccw(outer);
    const hs = holes.map((h) => ccw(h));
    const rings = [o, ...hs];
    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      const n = ring.length;
      for (let i = 0; i < n; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % n];
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const l = Math.hypot(dx, dz) || 1;
        // Outer rings: outward is right of travel. Holes: the solid lies outside the hole, so flip.
        const nx = r === 0 ? dz / l : -dz / l;
        const nz = r === 0 ? -dx / l : dx / l;
        this.quad(
          channel,
          [
            [a[0], y0, a[1]],
            [b[0], y0, b[1]],
            [b[0], y1, b[1]],
            [a[0], y1, a[1]],
          ],
          [nx, 0, nz],
        );
      }
    }
    this.caps(channel, o, hs, y1, [0, 1, 0]);
    this.caps(channel, o, hs, y0, [0, -1, 0]);
  }

  /** Flat polygon at height y (for paving, lawns, floor finishes). */
  flat(channel: string, outer: readonly Pt[], holes: readonly Poly[], y: number, up: V3 = [0, 1, 0]): void {
    this.caps(channel, ccw(outer), holes.map((h) => ccw(h)), y, up);
  }

  private caps(channel: string, outer: Poly, holes: Poly[], y: number, n: V3): void {
    const contour = outer.map(([x, z]) => new Vector2(x, z));
    const holeVecs = holes.map((h) => h.map(([x, z]) => new Vector2(x, z)));
    const flatPts: Pt[] = [...outer, ...holes.flat()];
    const faces = ShapeUtils.triangulateShape(contour, holeVecs);
    for (const f of faces) {
      const a = flatPts[f[0]];
      const b = flatPts[f[1]];
      const c = flatPts[f[2]];
      this.triangle(channel, [a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], n);
    }
  }

  /** Round tube from a to b (open ends by default, caps optional). */
  tube(channel: string, a: V3, b: V3, radius: number, sides = 10, caps = true): void {
    const axis = sub(b, a);
    const L = len(axis);
    if (L < 1e-6) return;
    const d = mul(axis, 1 / L);
    const u = perpendicular(d);
    const v = cross(d, u);
    const ring = (p: V3, th: number): V3 => {
      const nn = add(mul(u, Math.cos(th)), mul(v, Math.sin(th)));
      return add(p, mul(nn, radius));
    };
    for (let k = 0; k < sides; k++) {
      const t0 = (k / sides) * Math.PI * 2;
      const t1 = ((k + 1) / sides) * Math.PI * 2;
      const tm = (t0 + t1) / 2;
      const nm = add(mul(u, Math.cos(tm)), mul(v, Math.sin(tm)));
      this.quad(channel, [ring(a, t0), ring(b, t0), ring(b, t1), ring(a, t1)], nm);
    }
    if (caps) {
      for (let k = 0; k < sides; k++) {
        const t0 = (k / sides) * Math.PI * 2;
        const t1 = ((k + 1) / sides) * Math.PI * 2;
        this.triangle(channel, a, ring(a, t0), ring(a, t1), mul(d, -1));
        this.triangle(channel, b, ring(b, t1), ring(b, t0), d);
      }
    }
  }

  /** Appends an indexed mesh transformed by a 3x4 affine (column-major 3 axes + translation). */
  mesh(channel: string, pos: ArrayLike<number>, idx: ArrayLike<number>, m: { x: V3; y: V3; z: V3; t: V3 }): void {
    const ch = this.channel(channel);
    const base = ch.verts;
    const count = pos.length / 3;
    for (let i = 0; i < count; i++) {
      const lx = pos[i * 3];
      const ly = pos[i * 3 + 1];
      const lz = pos[i * 3 + 2];
      const p: V3 = [
        m.x[0] * lx + m.y[0] * ly + m.z[0] * lz + m.t[0],
        m.x[1] * lx + m.y[1] * ly + m.z[1] * lz + m.t[1],
        m.x[2] * lx + m.y[2] * ly + m.z[2] * lz + m.t[2],
      ];
      // Normals: for a rotation plus uniform scale, transform by the same matrix and renormalise.
      const nrm = norm([
        m.x[0] * lx + m.y[0] * ly + m.z[0] * lz,
        m.x[1] * lx + m.y[1] * ly + m.z[1] * lz,
        m.x[2] * lx + m.y[2] * ly + m.z[2] * lz,
      ]);
      this.vertex(ch, p, nrm, p[0] + p[2], p[1]);
    }
    for (let i = 0; i + 2 < idx.length; i += 3) {
      ch.idx.push(base + idx[i], base + idx[i + 1], base + idx[i + 2]);
      ch.tri.push(this.cur.id);
    }
  }

  // ---------------------------------------------------- instanced families

  private pushInstance(f: Family, matrix: number[], center: V3, color?: [number, number, number]): void {
    f.matrix.push(...matrix);
    f.time.push(this.cur.day);
    f.elem.push(this.cur.id);
    const s = this.cur.tint * this.soot(center[0], center[1], center[2]);
    const c = color ?? [1, 1, 1];
    f.color.push(c[0] * s, c[1] * s, c[2] * s);
    f.count++;
  }

  /**
   * Rebar bar (or any cylinder) from a to b with diameter d. Stored as an
   * instance of a unit cylinder along +Y.
   */
  bar(channel: string, a: V3, b: V3, diameter: number, color?: [number, number, number]): void {
    const axis = sub(b, a);
    const L = len(axis);
    if (L < 1e-4) return;
    const y = mul(axis, 1 / L);
    const x = perpendicular(y);
    const z = cross(x, y);
    const mid = mul(add(a, b), 0.5);
    const m = [
      x[0] * diameter, x[1] * diameter, x[2] * diameter, 0,
      y[0] * L, y[1] * L, y[2] * L, 0,
      z[0] * diameter, z[1] * diameter, z[2] * diameter, 0,
      mid[0], mid[1], mid[2], 1,
    ];
    this.pushInstance(this.family('bar', channel), m, mid, color);
    if (this.cur.exposed) {
      this.pushInstance(this.family('bar', `${channel}_exposed`), m, mid, color);
    }
  }

  /** Oriented instanced box (unit cube scaled to the given half sizes). */
  instBox(channel: string, c: V3, ax: V3, ay: V3, az: V3, hx: number, hy: number, hz: number, color?: [number, number, number]): void {
    const m = [
      ax[0] * 2 * hx, ax[1] * 2 * hx, ax[2] * 2 * hx, 0,
      ay[0] * 2 * hy, ay[1] * 2 * hy, ay[2] * 2 * hy, 0,
      az[0] * 2 * hz, az[1] * 2 * hz, az[2] * 2 * hz, 0,
      c[0], c[1], c[2], 1,
    ];
    this.pushInstance(this.family('box', channel), m, c, color);
  }

  /**
   * Instanced planar quad centred at c, spanning tangent t (width w) and up u (height h).
   * The normal is t x u, so pass the tangents so that the normal faces outwards.
   */
  instQuad(channel: string, c: V3, t: V3, u: V3, w: number, h: number, color?: [number, number, number]): void {
    const n = norm(cross(t, u));
    const m = [
      t[0] * w, t[1] * w, t[2] * w, 0,
      u[0] * h, u[1] * h, u[2] * h, 0,
      n[0], n[1], n[2], 0,
      c[0], c[1], c[2], 1,
    ];
    this.pushInstance(this.family('quad', channel), m, c, color);
  }

  // ----------------------------------------------------------------- output

  /** Number of elements (members) created so far. */
  get elementCount(): number {
    return this.elements.length;
  }

  finalize(totalDays: number): ModelOutput {
    const inv = 1 / Math.max(1e-6, totalDays);
    const channels: ChannelOutput[] = [];
    for (const ch of this.channels.values()) {
      const time = ch.time.toArray();
      for (let i = 0; i < time.length; i++) time[i] *= inv;
      const idx = ch.idx.toArray();
      channels.push({
        name: ch.name,
        position: ch.pos.toArray(),
        normal: ch.nrm.toArray(),
        uv: ch.uv.toArray(),
        color: ch.col.toArray(),
        time,
        index: idx,
        triElement: ch.tri.toArray(),
        triangles: idx.length / 3,
      });
    }
    const families: FamilyOutput[] = [];
    for (const f of this.families.values()) {
      const time = f.time.toArray();
      for (let i = 0; i < time.length; i++) time[i] *= inv;
      families.push({
        key: f.key,
        type: f.type,
        channel: f.channel,
        count: f.count,
        matrix: f.matrix.toArray(),
        time,
        elem: f.elem.toArray(),
        color: f.color.toArray(),
      });
    }
    return { elements: this.elements, channels, families, totalDays };
  }
}
