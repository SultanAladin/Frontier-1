/**
 * 2D footprint utilities. Footprints live in the XZ plane and are stored as
 * arrays of [x, z] points. Counter-clockwise (positive signed area) is the
 * canonical orientation: for a CCW polygon the interior lies to the left of
 * each edge, so the outward normal of edge (dx, dz) is (dz, -dx).
 */

export type Pt = [number, number];
export type Poly = Pt[];

export interface Box2 {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export function signedArea(poly: readonly Pt[]): number {
  let a = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % n];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function ccw(poly: readonly Pt[]): Poly {
  return signedArea(poly) >= 0 ? poly.map((p) => [p[0], p[1]] as Pt) : poly.map((p) => [p[0], p[1]] as Pt).reverse();
}

export function area(poly: readonly Pt[]): number {
  return Math.abs(signedArea(poly));
}

export function bounds(poly: readonly Pt[]): Box2 {
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  for (const [x, z] of poly) {
    x0 = Math.min(x0, x);
    z0 = Math.min(z0, z);
    x1 = Math.max(x1, x);
    z1 = Math.max(z1, z);
  }
  return { x0, z0, x1, z1 };
}

export function boxPoly(b: Box2): Poly {
  return [
    [b.x0, b.z0],
    [b.x1, b.z0],
    [b.x1, b.z1],
    [b.x0, b.z1],
  ];
}

export function centroid(poly: readonly Pt[]): Pt {
  const a = signedArea(poly);
  if (Math.abs(a) < 1e-9) {
    const b = bounds(poly);
    return [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
  }
  let cx = 0;
  let cz = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % n];
    const f = p[0] * q[1] - q[0] * p[1];
    cx += (p[0] + q[0]) * f;
    cz += (p[1] + q[1]) * f;
  }
  return [cx / (6 * a), cz / (6 * a)];
}

/** Even-odd point test against one or more polygons (holes work naturally). */
export function insideRegion(x: number, z: number, polys: readonly Poly[]): boolean {
  let inside = false;
  for (const poly of polys) {
    const n = poly.length;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [xi, zi] = poly[i];
      const [xj, zj] = poly[j];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) {
        inside = !inside;
      }
    }
  }
  return inside;
}

/** Distance from a point to the boundary of a polygon. */
export function distanceToBoundary(x: number, z: number, poly: readonly Pt[]): number {
  let best = Infinity;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const [ax, az] = poly[i];
    const [bx, bz] = poly[(i + 1) % n];
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
    const px = ax + dx * t - x;
    const pz = az + dz * t - z;
    best = Math.min(best, Math.hypot(px, pz));
  }
  return best;
}

/**
 * Intersections of an axis-aligned line with the edges of polygons, paired
 * with the even-odd rule. `axis: 'z'` means the line z = c and the returned
 * intervals are ranges of x. `axis: 'x'` means x = c and ranges of z.
 */
export function scanIntervals(polys: readonly Poly[], axis: 'x' | 'z', c: number): Array<[number, number]> {
  const hits: number[] = [];
  for (const poly of polys) {
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      const aw = axis === 'z' ? a[1] : a[0];
      const bw = axis === 'z' ? b[1] : b[0];
      const ap = axis === 'z' ? a[0] : a[1];
      const bp = axis === 'z' ? b[0] : b[1];
      if (aw <= c !== bw <= c) {
        const t = (c - aw) / (bw - aw);
        hits.push(ap + t * (bp - ap));
      }
    }
  }
  hits.sort((p, q) => p - q);
  const out: Array<[number, number]> = [];
  for (let i = 0; i + 1 < hits.length; i += 2) {
    if (hits[i + 1] - hits[i] > 1e-6) out.push([hits[i], hits[i + 1]]);
  }
  return out;
}

/**
 * Offsets a polygon by d along its inward normal (d > 0 shrinks a CCW polygon).
 * Uses miter intersections of adjacent offset edges, which is exact for the
 * rectilinear footprints this generator produces.
 */
export function offsetPoly(poly: readonly Pt[], d: number): Poly {
  const p = ccw(poly);
  const n = p.length;
  const out: Poly = [];
  for (let i = 0; i < n; i++) {
    const prev = p[(i - 1 + n) % n];
    const cur = p[i];
    const next = p[(i + 1) % n];
    const d1 = unit2(cur[0] - prev[0], cur[1] - prev[1]);
    const d2 = unit2(next[0] - cur[0], next[1] - cur[1]);
    const n1 = [-d1[1], d1[0]];
    const n2 = [-d2[1], d2[0]];
    const q1 = [prev[0] + n1[0] * d, prev[1] + n1[1] * d];
    const q2 = [cur[0] + n2[0] * d, cur[1] + n2[1] * d];
    const cr = d1[0] * d2[1] - d1[1] * d2[0];
    if (Math.abs(cr) < 1e-9) {
      out.push([cur[0] + n1[0] * d, cur[1] + n1[1] * d]);
      continue;
    }
    const wx = q2[0] - q1[0];
    const wz = q2[1] - q1[1];
    const t = (wx * d2[1] - wz * d2[0]) / cr;
    out.push([q1[0] + t * d1[0], q1[1] + t * d1[1]]);
  }
  return out;
}

export function unit2(x: number, z: number): [number, number] {
  const l = Math.hypot(x, z) || 1;
  return [x / l, z / l];
}

/** Returns the rectangle of `poly` that is fully inside it, centred on `c`, if any. */
export function fitRectInside(poly: readonly Pt[], c: Pt, w: number, d: number, margin: number): Box2 | null {
  const hw = w / 2 + margin;
  const hd = d / 2 + margin;
  const corners: Pt[] = [
    [c[0] - hw, c[1] - hd],
    [c[0] + hw, c[1] - hd],
    [c[0] + hw, c[1] + hd],
    [c[0] - hw, c[1] + hd],
  ];
  if (!corners.every(([x, z]) => insideRegion(x, z, [poly as Poly]))) return null;
  return { x0: c[0] - w / 2, z0: c[1] - d / 2, x1: c[0] + w / 2, z1: c[1] + d / 2 };
}

/** Pole-of-inaccessibility style search: the interior point farthest from edges. */
export function interiorPole(poly: readonly Pt[], step = 1): Pt {
  const b = bounds(poly);
  let best: Pt = centroid(poly);
  let bestD = -1;
  for (let x = b.x0 + step / 2; x < b.x1; x += step) {
    for (let z = b.z0 + step / 2; z < b.z1; z += step) {
      if (!insideRegion(x, z, [poly as Poly])) continue;
      const dd = distanceToBoundary(x, z, poly);
      if (dd > bestD) {
        bestD = dd;
        best = [x, z];
      }
    }
  }
  return best;
}

export function rectPoly(x0: number, z0: number, x1: number, z1: number): Poly {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}
