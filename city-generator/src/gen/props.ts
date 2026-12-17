/**
 * Small procedural meshes used as props: tree crowns, rubble rocks.
 * Returned as plain indexed positions so they can be transformed and merged
 * into any channel of the model.
 */
import type { Rng } from '../core/rng';

export interface MeshData {
  pos: Float32Array;
  idx: Uint32Array;
}

const icoCache = new Map<number, MeshData>();

/** Unit icosphere with `subdiv` subdivision levels (0 = icosahedron). */
export function icosphere(subdiv: number): MeshData {
  const cached = icoCache.get(subdiv);
  if (cached) return cached;
  const t = (1 + Math.sqrt(5)) / 2;
  let verts: number[][] = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ].map((v) => normalise(v));
  let faces: number[][] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  for (let s = 0; s < subdiv; s++) {
    const cache = new Map<string, number>();
    const mid = (a: number, b: number): number => {
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      const hit = cache.get(k);
      if (hit !== undefined) return hit;
      const va = verts[a];
      const vb = verts[b];
      verts.push(normalise([(va[0] + vb[0]) / 2, (va[1] + vb[1]) / 2, (va[2] + vb[2]) / 2]));
      cache.set(k, verts.length - 1);
      return verts.length - 1;
    };
    const next: number[][] = [];
    for (const [a, b, c] of faces) {
      const ab = mid(a, b);
      const bc = mid(b, c);
      const ca = mid(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = next;
  }
  const data: MeshData = {
    pos: new Float32Array(verts.flat()),
    idx: new Uint32Array(faces.flat()),
  };
  icoCache.set(subdiv, data);
  verts = [];
  return data;
}

function normalise(v: number[]): number[] {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** Irregular rock: an icosphere with per-vertex radial noise, flattened slightly. */
export function rockGeometry(rng: Rng, radius: number): MeshData {
  const base = icosphere(1);
  const pos = new Float32Array(base.pos.length);
  for (let i = 0; i < base.pos.length; i += 3) {
    const k = 0.7 + 0.45 * rng.next();
    pos[i] = base.pos[i] * radius * k;
    pos[i + 1] = base.pos[i + 1] * radius * k * 0.6;
    pos[i + 2] = base.pos[i + 2] * radius * k;
  }
  return { pos, idx: base.idx };
}

/** A tree crown: lumpy icosphere, used at a given centre and radius. */
export function crownGeometry(rng: Rng, radius: number): MeshData {
  const base = icosphere(1);
  const pos = new Float32Array(base.pos.length);
  for (let i = 0; i < base.pos.length; i += 3) {
    const k = 0.82 + 0.3 * rng.next();
    pos[i] = base.pos[i] * radius * k;
    pos[i + 1] = base.pos[i + 1] * radius * k * 0.9;
    pos[i + 2] = base.pos[i + 2] * radius * k;
  }
  return { pos, idx: base.idx };
}
