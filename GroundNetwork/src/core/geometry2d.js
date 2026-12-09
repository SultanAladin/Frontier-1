/* ============================================================================
   GroundNetwork/src/core/geometry2d.js
   Plan-view (XY) geometry kernel for the ground network.

   All road/paving authoring is 2D; Z is applied once at extrude time so the
   same polygons can drive the cracker, the pavers, the ramps and the SVG/PNG
   proofs without ever diverging.

   Conventions
   -----------
   * Plan axes are X (east) and Y (north). Z is up, applied by the extruder.
   * Polygons are arrays of [x, y] pairs, counter-clockwise.
   * "Corridor" = a centreline polyline plus a half-width. Roads and alleys
     are corridors; their solid geometry is the union of the corridors.
   ==========================================================================*/

export const EPS = 1e-9;

export const v2 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1]],
  mul: (a, s) => [a[0] * s, a[1] * s],
  neg: (a) => [-a[0], -a[1]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1],
  cross: (a, b) => a[0] * b[1] - a[1] * b[0],
  len: (a) => Math.hypot(a[0], a[1]),
  len2: (a) => a[0] * a[0] + a[1] * a[1],
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]),
  dist2: (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2,
  norm: (a) => {
    const l = Math.hypot(a[0], a[1]);
    return l < EPS ? [0, 0] : [a[0] / l, a[1] / l];
  },
  /** left-hand normal of a unit-ish direction */
  perp: (a) => [-a[1], a[0]],
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
  angle: (a) => Math.atan2(a[1], a[0]),
  fromAngle: (r, l = 1) => [Math.cos(r) * l, Math.sin(r) * l],
  rot: (a, r) => {
    const c = Math.cos(r), s = Math.sin(r);
    return [a[0] * c - a[1] * s, a[0] * s + a[1] * c];
  },
};

/** Signed area, positive when CCW. */
export function polygonArea(poly) {
  let a = 0;
  for (let i = 0, n = poly.length; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a * 0.5;
}

export function polygonCCW(poly) {
  return polygonArea(poly) < 0 ? poly.slice().reverse() : poly;
}

export function polygonCW(poly) {
  return polygonArea(poly) > 0 ? poly.slice().reverse() : poly;
}

export function polygonCentroid(poly) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, n = poly.length; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n];
    const f = p[0] * q[1] - q[0] * p[1];
    a += f;
    cx += (p[0] + q[0]) * f;
    cy += (p[1] + q[1]) * f;
  }
  if (Math.abs(a) < EPS) {
    // degenerate: average the vertices
    let x = 0, y = 0;
    for (const p of poly) { x += p[0]; y += p[1]; }
    return [x / poly.length, y / poly.length];
  }
  a *= 0.5;
  return [cx / (6 * a), cy / (6 * a)];
}

export function polygonPerimeter(poly) {
  let d = 0;
  for (let i = 0, n = poly.length; i < n; i++) {
    d += v2.dist(poly[i], poly[(i + 1) % n]);
  }
  return d;
}

export function polygonBounds(poly) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of poly) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

/** Winding-number point-in-polygon; boundary counts as inside. */
export function pointInPolygon(pt, poly) {
  const [x, y] = pt;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (pointOnSegment(pt, poly[i], poly[j], 1e-7)) return true;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function pointOnSegment(p, a, b, tol = 1e-6) {
  const ab = v2.sub(b, a);
  const ap = v2.sub(p, a);
  const l2 = v2.len2(ab);
  if (l2 < EPS) return v2.dist2(p, a) <= tol * tol;
  let t = v2.dot(ap, ab) / l2;
  if (t < -tol || t > 1 + tol) return false;
  t = Math.min(1, Math.max(0, t));
  const proj = [a[0] + ab[0] * t, a[1] + ab[1] * t];
  return v2.dist2(p, proj) <= tol * tol;
}

export function closestPointOnSegment(p, a, b) {
  const ab = v2.sub(b, a);
  const l2 = v2.len2(ab);
  if (l2 < EPS) return { point: a.slice(), t: 0, dist: v2.dist(p, a) };
  let t = v2.dot(v2.sub(p, a), ab) / l2;
  t = Math.min(1, Math.max(0, t));
  const point = [a[0] + ab[0] * t, a[1] + ab[1] * t];
  return { point, t, dist: v2.dist(p, point) };
}

/** Distance from point to a polyline (open path). */
export function distanceToPolyline(p, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const c = closestPointOnSegment(p, pts[i], pts[i + 1]);
    if (c.dist < best) best = c.dist;
  }
  return best;
}

/** Signed distance: negative inside, positive outside. Robust for simple polys. */
export function signedDistance(p, poly) {
  let best = Infinity;
  for (let i = 0, n = poly.length; i < n; i++) {
    const c = closestPointOnSegment(p, poly[i], poly[(i + 1) % n]);
    if (c.dist < best) best = c.dist;
  }
  return pointInPolygon(p, poly) ? -best : best;
}

/* -------------------------------------------------------------------------- */
/*                         segment / segment intersection                     */
/* -------------------------------------------------------------------------- */

/**
 * Intersection of segments a-b and c-d.
 * Returns { t, u, point, parallel } where t is along ab, u along cd.
 */
export function segmentIntersection(a, b, c, d) {
  const r = v2.sub(b, a);
  const s = v2.sub(d, c);
  const denom = v2.cross(r, s);
  const qp = v2.sub(c, a);
  if (Math.abs(denom) < 1e-12) {
    return { hit: false, parallel: true, collinear: Math.abs(v2.cross(qp, r)) < 1e-9, t: 0, u: 0, point: null };
  }
  const t = v2.cross(qp, s) / denom;
  const u = v2.cross(qp, r) / denom;
  const hit = t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9;
  return {
    hit,
    parallel: false,
    collinear: false,
    t,
    u,
    point: hit ? [a[0] + r[0] * t, a[1] + r[1] * t] : null,
  };
}

/* -------------------------------------------------------------------------- */
/*                             polyline resampling                            */
/* -------------------------------------------------------------------------- */

export function polylineLength(pts) {
  let d = 0;
  for (let i = 0; i < pts.length - 1; i++) d += v2.dist(pts[i], pts[i + 1]);
  return d;
}

/** Arc-length parameters (cumulative distances) of a polyline. */
export function polylineParams(pts) {
  const out = [0];
  for (let i = 0; i < pts.length - 1; i++) out.push(out[i] + v2.dist(pts[i], pts[i + 1]));
  return out;
}

/**
 * Sample a polyline at arc-length s. Returns { point, tangent, normal, index }.
 * Tangents are unit; normals are left-hand.
 */
export function samplePolyline(pts, params, s) {
  const n = pts.length;
  if (n === 1) return { point: pts[0].slice(), tangent: [1, 0], normal: [0, 1], index: 0 };
  const total = params[params.length - 1];
  s = Math.min(Math.max(s, 0), total);
  let i = 0;
  while (i < n - 2 && params[i + 1] < s) i++;
  const segLen = params[i + 1] - params[i];
  const t = segLen < EPS ? 0 : (s - params[i]) / segLen;
  const point = v2.lerp(pts[i], pts[i + 1], t);
  const tangent = v2.norm(v2.sub(pts[i + 1], pts[i]));
  return { point, tangent, normal: v2.perp(tangent), index: i, t };
}

/** Uniformly resample a polyline to a fixed spacing, preserving endpoints. */
export function resamplePolyline(pts, spacing) {
  const params = polylineParams(pts);
  const total = params[params.length - 1];
  if (total < spacing) return [pts[0].slice(), pts[pts.length - 1].slice()];
  const count = Math.max(1, Math.round(total / spacing));
  const out = [];
  for (let i = 0; i <= count; i++) {
    out.push(samplePolyline(pts, params, (total * i) / count).point);
  }
  return out;
}

/**
 * Split a polyline into segments shorter than maxLen, so that long straight
 * roads still get intermediate vertices (needed for ramps and for junction
 * snapping).
 */
export function subdividePolyline(pts, maxLen) {
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const d = v2.dist(a, b);
    const steps = Math.max(1, Math.ceil(d / maxLen));
    for (let k = 1; k <= steps; k++) out.push(v2.lerp(a, b, k / steps));
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/*                     offsetting a corridor into a ribbon                    */
/* -------------------------------------------------------------------------- */

/**
 * Build the left/right rail polylines of a corridor.
 * widthFn(s) lets a corridor taper (used for taper mouths where an alley
 * meets a road, and for junction approach flares).
 */
export function corridorRails(pts, halfWidthFn) {
  const params = polylineParams(pts);
  const left = [];
  const right = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const s = params[i];
    // average the incoming and outgoing tangents for a mitred offset
    let tangent;
    if (i === 0) tangent = v2.norm(v2.sub(pts[1], pts[0]));
    else if (i === n - 1) tangent = v2.norm(v2.sub(pts[n - 1], pts[n - 2]));
    else {
      const t0 = v2.norm(v2.sub(pts[i], pts[i - 1]));
      const t1 = v2.norm(v2.sub(pts[i + 1], pts[i]));
      const sum = v2.norm(v2.add(t0, t1));
      tangent = v2.len2(sum) < EPS ? t1 : sum;
    }
    const normal = v2.perp(tangent);
    const hw = typeof halfWidthFn === 'function' ? halfWidthFn(s) : halfWidthFn;
    left.push(v2.add(pts[i], v2.mul(normal, hw)));
    right.push(v2.sub(pts[i], v2.mul(normal, hw)));
  }
  return { left, right, params };
}

/** Joined ribbon polygon of a corridor (left rail forward, right rail back). */
export function corridorPolygon(pts, halfWidthFn) {
  const { left, right } = corridorRails(pts, halfWidthFn);
  return left.concat(right.slice().reverse());
}

/* -------------------------------------------------------------------------- */
/*                          simplification / cleanup                          */
/* -------------------------------------------------------------------------- */

export function dedupePolyline(pts, tol = 1e-6) {
  if (!pts.length) return [];
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (v2.dist(pts[i], out[out.length - 1]) > tol) out.push(pts[i]);
  }
  return out;
}

/** Ramer–Douglas–Peucker, used to keep exported ground meshes lean. */
export function simplifyPolyline(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [i0, i1] = stack.pop();
    let worst = -1, worstD = 0;
    for (let i = i0 + 1; i < i1; i++) {
      const d = closestPointOnSegment(pts[i], pts[i0], pts[i1]).dist;
      if (d > worstD) { worstD = d; worst = i; }
    }
    if (worst !== -1 && worstD > tol) {
      keep[worst] = 1;
      stack.push([i0, worst], [worst, i1]);
    }
  }
  const out = [];
  for (let i = 0; i < pts.length; i++) if (keep[i]) out.push(pts[i]);
  return out;
}

/* -------------------------------------------------------------------------- */
/*                              angle helpers                                 */
/* -------------------------------------------------------------------------- */

export const TAU = Math.PI * 2;
export const DEG = 180 / Math.PI;

/** Smallest absolute difference between two angles, in [0, PI]. */
export function angleDelta(a, b) {
  let d = ((a - b + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return Math.abs(d);
}

export function snapAngle(rad, step) {
  return Math.round(rad / step) * step;
}

export function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a || EPS), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Rotate point p about c by r radians. */
export function rotateAbout(p, c, r) {
  return v2.add(c, v2.rot(v2.sub(p, c), r));
}
