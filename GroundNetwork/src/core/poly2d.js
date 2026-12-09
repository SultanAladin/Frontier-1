/* ============================================================================
   GroundNetwork/src/core/poly2d.js
   Polygon operations used by the ground network.

   Deliberately dependency-free and exact wherever it matters:

   * splitPolygonByLine     — one line, two halves (basis for everything)
   * clipPolygonToConvex    — Sutherland–Hodgman, exact for convex clip regions
   * subtractConvex         — polygon minus a convex region (used for kerbs,
                              pavement holes, ramp cut-outs)
   * offsetPolygon          — mitred inward/outward offset with corner clamping
   * resamplePolygon        — even vertex spacing along a loop
   * polygonizeCells        — rectilinear/parallelogram cell mask -> boundary
                              loops (this is what makes junctions all-quads:
                              the arm union is a cell mask, so every face of the
                              patch is a cell, i.e. a true quad)
   * bandIntervals          — scanline spans, used to clip paving courses
   ==========================================================================*/

import {
  v2, EPS, polygonArea, polygonCCW, polygonCW, pointInPolygon,
  closestPointOnSegment, polylineParams, samplePolyline, clamp, lerp,
} from './geometry2d.js';

/* -------------------------------------------------------------------------- */
/*                        polygon splitting by a line                         */
/* -------------------------------------------------------------------------- */

/**
 * Split a polygon by the infinite line through p with normal n.
 * Returns { front, back } where "front" is the side n points to.
 */
export function splitPolygonByLine(poly, p, n) {
  if (!poly || poly.length < 3) return { front: null, back: null };
  const side = (q) => (q[0] - p[0]) * n[0] + (q[1] - p[1]) * n[1];
  const front = [];
  const back = [];
  const d = poly.map(side);
  const n0 = poly.length;
  let hasF = false, hasB = false;

  for (let i = 0; i < n0; i++) {
    const a = poly[i], b = poly[(i + 1) % n0];
    const da = d[i], db = d[(i + 1) % n0];
    if (da >= -EPS) { front.push(a); hasF = true; }
    if (da <= EPS) { back.push(a); hasB = true; }
    const crosses = (da > EPS && db < -EPS) || (da < -EPS && db > EPS);
    if (crosses) {
      const t = da / (da - db);
      const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      front.push(q);
      back.push(q);
    }
  }
  const clean = (out) => {
    if (!out || out.length < 3) return null;
    // remove duplicates introduced by the split
    const res = [];
    for (const q of out) {
      if (!res.length || v2.dist2(q, res[res.length - 1]) > 1e-14) res.push(q);
    }
    if (res.length > 2 && v2.dist2(res[0], res[res.length - 1]) < 1e-14) res.pop();
    return res.length >= 3 ? res : null;
  };
  return { front: hasF ? clean(front) : null, back: hasB ? clean(back) : null };
}

/* -------------------------------------------------------------------------- */
/*                       Sutherland–Hodgman convex clip                       */
/* -------------------------------------------------------------------------- */

/** Clip polygon to one half-plane: inside when dot(q-p, n) >= 0. */
export function clipHalfPlane(poly, p, n) {
  if (!poly || poly.length < 3) return null;
  const out = [];
  const d = poly.map((q) => (q[0] - p[0]) * n[0] + (q[1] - p[1]) * n[1]);
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length;
    const di = d[i], dj = d[j];
    const a = poly[i], b = poly[j];
    if (di >= -EPS) out.push(a);
    if ((di > EPS && dj < -EPS) || (di < -EPS && dj > EPS)) {
      const t = di / (di - dj);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out.length >= 3 ? out : null;
}

/**
 * Clip polygon to a convex region given as a CCW loop (or list of half-planes).
 */
export function clipPolygonToConvex(poly, convex) {
  let cur = poly;
  const planes = Array.isArray(convex[0]) && typeof convex[0][0] === 'number'
    ? halfPlanesFromConvex(convex) : convex;
  for (const { p, n } of planes) {
    cur = clipHalfPlane(cur, p, n);
    if (!cur) return null;
  }
  return cur;
}

/** Half-planes (inside = left of each CCW edge) of a convex loop. */
export function halfPlanesFromConvex(convex) {
  const loop = polygonArea(convex) >= 0 ? convex : convex.slice().reverse();
  const planes = [];
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length];
    const e = v2.norm(v2.sub(b, a));
    if (v2.len2(e) < EPS) continue;
    planes.push({ p: a, n: v2.perp(e) }); // left normal points inside for CCW
  }
  return planes;
}

/**
 * Subtract a convex region from a polygon.
 * Returns an array of pieces (0..n) that tile `poly` minus `convex`.
 */
export function subtractConvex(poly, convex) {
  const planes = halfPlanesFromConvex(convex);
  const out = [];
  const recurse = (piece, k) => {
    if (!piece) return;
    if (k >= planes.length) return; // fully inside the convex: discard
    const { p, n } = planes[k];
    // if the piece is entirely outside this plane, keep it whole
    let maxSide = -Infinity, minSide = Infinity;
    for (const q of piece) {
      const s = (q[0] - p[0]) * n[0] + (q[1] - p[1]) * n[1];
      if (s > maxSide) maxSide = s;
      if (s < minSide) minSide = s;
    }
    if (minSide >= -EPS) { out.push(piece); return; }   // outside this plane
    if (maxSide <= EPS) { recurse(piece, k + 1); return; } // inside: test others
    const { front, back } = splitPolygonByLine(piece, p, n);
    if (front) out.push(front);
    if (back) recurse(back, k + 1);
  };
  recurse(poly, 0);
  return out.filter((q) => q && Math.abs(polygonArea(q)) > 1e-7);
}

/** Intersect a polygon with a convex region. */
export function intersectConvex(poly, convex) {
  return clipPolygonToConvex(poly, convex);
}

/** Union of a polygon with a convex region, returned as pieces. */
export function unionConvex(poly, convex) {
  const pieces = subtractConvex(convex, poly);
  const out = poly ? [poly] : [];
  // pieces of convex outside poly, plus the shared interior region
  const shared = clipPolygonToConvex(poly, convex);
  if (shared) out.push(shared);
  return out.concat(pieces.filter(Boolean));
}

/* -------------------------------------------------------------------------- */
/*                                 offsetting                                */
/* -------------------------------------------------------------------------- */

/**
 * Offset a loop by `dist` (positive = toward the interior for a CCW loop).
 * Corners are mitred and clamped so spikes cannot explode.
 */
export function offsetPolygon(poly, dist, opts = {}) {
  const { clampRatio = 3.0, miter = true } = opts;
  const loop = polygonArea(poly) >= 0 ? poly : poly.slice().reverse();
  const n = loop.length;
  if (n < 3) return [];
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = loop[(i - 1 + n) % n];
    const cur = loop[i];
    const next = loop[(i + 1) % n];
    const e0 = v2.norm(v2.sub(cur, prev));
    const e1 = v2.norm(v2.sub(next, cur));
    // inward normals for a CCW loop are the left normals
    const n0 = v2.perp(e0);
    const n1 = v2.perp(e1);
    if (!miter) {
      out.push(v2.add(cur, v2.mul(v2.norm(v2.add(n0, n1)), dist)));
      continue;
    }
    const bis = v2.add(n0, n1);
    const bl = v2.len(bis);
    if (bl < 1e-6) { // 180-degree spike: fall back to the single normal
      out.push(v2.add(cur, v2.mul(n0, dist)));
      continue;
    }
    const bn = v2.mul(bis, 1 / bl);
    const cosHalf = v2.dot(bn, n0);
    const ratio = clamp(1 / Math.max(cosHalf, 1e-3), 1, clampRatio);
    out.push(v2.add(cur, v2.mul(bn, dist * ratio)));
  }
  return out;
}

/** Convenience: inward offset by `d`, sanitised. */
export function insetPolygon(poly, d, opts) {
  return sanitizeLoop(offsetPolygon(poly, d, opts));
}

export function outsetPolygon(poly, d, opts) {
  return sanitizeLoop(offsetPolygon(poly, -d, opts));
}

/** Drop near-duplicate and collinear vertices; ensure a non-degenerate loop. */
export function sanitizeLoop(poly, tol = 1e-4) {
  if (!poly || poly.length < 3) return [];
  const out = [];
  for (const q of poly) {
    if (!out.length || v2.dist(q, out[out.length - 1]) > tol) out.push(q);
  }
  while (out.length > 1 && v2.dist(out[0], out[out.length - 1]) <= tol) out.pop();
  if (out.length < 3) return [];
  // remove collinear
  const res = [];
  for (let i = 0; i < out.length; i++) {
    const a = out[(i - 1 + out.length) % out.length];
    const b = out[i];
    const c = out[(i + 1) % out.length];
    const cross = Math.abs(v2.cross(v2.norm(v2.sub(b, a)), v2.norm(v2.sub(c, b))));
    const turn = polygonArea([a, b, c]);
    if (cross > 1e-6 || Math.abs(turn) > 1e-6) res.push(b);
  }
  if (res.length < 3) return [];
  if (Math.abs(polygonArea(res)) < tol * tol) return [];
  return polygonArea(res) >= 0 ? res : res.reverse();
}

/** Resample a loop to `count` evenly spaced vertices, starting at vertex 0. */
export function resamplePolygon(poly, count) {
  const loop = polygonCCW(poly);
  const closed = loop.concat([loop[0]]);
  const params = polylineParams(closed);
  const total = params[params.length - 1];
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push(samplePolyline(closed, params, (total * i) / count).point);
  }
  return out;
}

/** Shrink a loop toward its centroid by factor t (0 = original, 1 = centre). */
export function shrinkPolygon(poly, t) {
  const c = poly.reduce((acc, q) => [acc[0] + q[0] / poly.length, acc[1] + q[1] / poly.length], [0, 0]);
  return poly.map((q) => [lerp(q[0], c[0], t), lerp(q[1], c[1], t)]);
}

/* -------------------------------------------------------------------------- */
/*                      rectilinear / lattice cell polygonizer                */
/* -------------------------------------------------------------------------- */

/**
 * Given a compressed lattice (sorted xs, ys) and a cell mask, extract the
 * boundary loops of the occupied region.
 *
 * Cell (i,j) spans xs[i]..xs[i+1] x ys[j]..ys[j+1].
 * Loops are returned in lattice coordinates (CCW outer, CW holes), and every
 * loop runs along lattice lines — which is precisely why junction patches made
 * this way are guaranteed to be made of whole cells, i.e. quads.
 */
export function polygonizeCells(xs, ys, mask) {
  const nx = xs.length - 1;
  const ny = ys.length - 1;
  const at = (i, j) => (i >= 0 && j >= 0 && i < nx && j < ny ? !!mask[j * nx + i] : false);

  // directed boundary edges, CCW around occupied cells
  const edges = new Map(); // key "x,y" -> list of {to, from}
  const key = (ix, iy) => ix + ',' + iy;
  const addEdge = (a, b) => {
    const k = key(a[0], a[1]);
    if (!edges.has(k)) edges.set(k, []);
    edges.get(k).push({ from: a, to: b });
  };
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      if (!at(i, j)) continue;
      // bottom (j) edge, left->right
      if (!at(i, j - 1)) addEdge([i, j], [i + 1, j]);
      // right (i+1) edge, bottom->top
      if (!at(i + 1, j)) addEdge([i + 1, j], [i + 1, j + 1]);
      // top (j+1) edge, right->left
      if (!at(i, j + 1)) addEdge([i + 1, j + 1], [i, j + 1]);
      // left (i) edge, top->bottom
      if (!at(i - 1, j)) addEdge([i, j + 1], [i, j]);
    }
  }

  const loops = [];
  const used = new Set();
  const edgeId = (e) => key(e.from[0], e.from[1]) + '>' + key(e.to[0], e.to[1]);
  let guard = 0;
  for (const [, list] of edges) {
    for (const start of list) {
      if (used.has(edgeId(start))) continue;
      const loop = [];
      let cur = start;
      let steps = 0;
      while (cur && steps++ < 100000) {
        used.add(edgeId(cur));
        loop.push(cur.from);
        const outs = edges.get(key(cur.to[0], cur.to[1])) || [];
        // at a lattice vertex several edges can start; prefer the one that
        // keeps the boundary on one side (turn right first for outer loops)
        let next = outs.find((e) => !used.has(edgeId(e)));
        if (outs.length > 1) {
          const dirIn = [cur.to[0] - cur.from[0], cur.to[1] - cur.from[1]];
          let best = null, bestScore = Infinity;
          for (const e of outs) {
            if (used.has(edgeId(e))) continue;
            const dirOut = [e.to[0] - e.from[0], e.to[1] - e.from[1]];
            // prefer a right turn, then straight, then left (keeps regions tight)
            const cross = dirIn[0] * dirOut[1] - dirIn[1] * dirOut[0];
            const dot = dirIn[0] * dirOut[0] + dirIn[1] * dirOut[1];
            const score = (cross === 0 ? (dot > 0 ? 0 : 3) : cross < 0 ? 1 : 2);
            if (score < bestScore) { bestScore = score; best = e; }
          }
          next = best;
        }
        if (!next) break;
        cur = next;
        if (cur.from[0] === start.from[0] && cur.from[1] === start.from[1]) break;
      }
      if (loop.length >= 3) {
        const pts = loop.map(([ix, iy]) => [xs[ix], ys[iy]]);
        // strip collinear lattice points so loops are minimal
        const simp = [];
        for (let i = 0; i < pts.length; i++) {
          const a = pts[(i - 1 + pts.length) % pts.length];
          const b = pts[i];
          const c = pts[(i + 1) % pts.length];
          if (Math.abs(v2.cross(v2.sub(b, a), v2.sub(c, b))) > 1e-12) simp.push(b);
        }
        if (simp.length >= 3) loops.push(polygonCCW(simp));
      }
      if (++guard > 50000) break;
    }
  }
  // sort: biggest area first (outer), rest are holes
  loops.sort((a, b) => Math.abs(polygonArea(b)) - Math.abs(polygonArea(a)));
  return loops;
}

/* -------------------------------------------------------------------------- */
/*                              scanline spans                                */
/* -------------------------------------------------------------------------- */

/**
 * Horizontal spans of a polygon within the band [y0, y1].
 * Used to clip paving courses to a block without any boolean surgery —
 * the pavers are laid in rows and each row is trimmed to the block's spans.
 */
export function bandIntervals(poly, y0, y1, yProbe) {
  const y = yProbe !== undefined ? yProbe : (y0 + y1) * 0.5;
  const xs = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if ((a[1] > y) === (b[1] > y)) continue;
    const t = (y - a[1]) / (b[1] - a[1]);
    xs.push(a[0] + (b[0] - a[0]) * t);
  }
  xs.sort((p, q) => p - q);
  const spans = [];
  for (let i = 0; i + 1 < xs.length; i += 2) {
    if (xs[i + 1] - xs[i] > 1e-6) spans.push([xs[i], xs[i + 1]]);
  }
  return spans;
}

/**
 * Split a polygon into horizontal bands clipped to the polygon itself.
 * Each band is a convex-ish quad/polygon; the paver layouter then chops bands
 * into courses. Works for concave blocks because each band uses real spans.
 */
export function bandClip(poly, ys) {
  const out = [];
  for (let i = 0; i < ys.length - 1; i++) {
    const y0 = ys[i], y1 = ys[i + 1];
    const spans = bandIntervals(poly, y0, y1, (y0 + y1) * 0.5);
    for (const [x0, x1] of spans) {
      out.push({ y0, y1, x0, x1, rect: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
    }
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/*                              misc predicates                               */
/* -------------------------------------------------------------------------- */

export function polygonInside(poly, container, samples = 7) {
  for (let i = 0; i < poly.length; i++) {
    if (!pointInPolygon(poly[i], container)) return false;
    if (i > 0) {
      for (let k = 1; k < samples; k++) {
        const q = v2.lerp(poly[i - 1], poly[i], k / samples);
        if (!pointInPolygon(q, container)) return false;
      }
    }
  }
  return true;
}

export function polygonIntersectsPolygon(a, b) {
  for (let i = 0; i < a.length; i++) {
    const p = a[i], q = a[(i + 1) % a.length];
    for (let j = 0; j < b.length; j++) {
      const r = b[j], s = b[(j + 1) % b.length];
      const hit = segSeg(p, q, r, s);
      if (hit) return true;
    }
  }
  return pointInPolygon(a[0], b) || pointInPolygon(b[0], a);
}

function segSeg(a, b, c, d) {
  const r = v2.sub(b, a), s = v2.sub(d, c);
  const den = v2.cross(r, s);
  if (Math.abs(den) < 1e-12) return false;
  const t = v2.cross(v2.sub(c, a), s) / den;
  const u = v2.cross(v2.sub(c, a), r) / den;
  return t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9;
}

export function distancePointToPolygonEdge(p, poly) {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const c = closestPointOnSegment(p, poly[i], poly[(i + 1) % poly.length]);
    if (c.dist < best) best = c.dist;
  }
  return best;
}

export function convexHull(points) {
  const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  const hull = lower.concat(upper);
  return polygonArea(hull) >= 0 ? hull : hull.reverse();
}

export function isConvex(poly, tol = 1e-6) {
  const loop = poly;
  let sign = 0;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length], c = loop[(i + 2) % loop.length];
    const cr = v2.cross(v2.sub(b, a), v2.sub(c, b));
    if (Math.abs(cr) < tol) continue;
    const s = Math.sign(cr);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

export { polygonCW };

/* -------------------------------------------------------------------------- */
/*                      subtract a straight corridor band                     */
/* -------------------------------------------------------------------------- */

/**
 * Remove a straight strip (centreline a->b, half width hw) from a polygon.
 * Returns the surviving pieces. Used to cut alleys through a block so the
 * paving genuinely stops at the alley mouth instead of sliding over it.
 */
export function subtractBand(poly, a, b, halfWidth, extend = 1.0) {
  const dir = v2.norm(v2.sub(b, a));
  if (v2.len2(dir) < EPS) return [poly];
  const n = v2.perp(dir);
  const start = v2.sub(a, v2.mul(dir, extend));
  const end = v2.add(b, v2.mul(dir, extend));

  const leftPlane = { p: v2.add(a, v2.mul(n, halfWidth)), n };      // outside = dot >= 0
  const rightPlane = { p: v2.sub(a, v2.mul(n, halfWidth)), n: v2.neg(n) };
  const startPlane = { p: start, n: v2.neg(dir) };                   // outside = behind start
  const endPlane = { p: end, n: dir };

  const pieces = [];
  const outside = (piece, k) => {
    if (!piece) return;
    if (k >= 4) return; // inside all four planes => inside the band, drop it
    const plane = [leftPlane, rightPlane, startPlane, endPlane][k];
    let minS = Infinity, maxS = -Infinity;
    for (const q of piece) {
      const s = (q[0] - plane.p[0]) * plane.n[0] + (q[1] - plane.p[1]) * plane.n[1];
      if (s < minS) minS = s;
      if (s > maxS) maxS = s;
    }
    if (minS >= -EPS) { pieces.push(piece); return; }   // wholly outside
    if (maxS <= EPS) { outside(piece, k + 1); return; } // wholly inside
    const { front, back } = splitPolygonByLine(piece, plane.p, plane.n);
    if (front) pieces.push(front);
    if (back) outside(back, k + 1);
  };
  outside(poly, 0);
  return pieces.filter((q) => q && Math.abs(polygonArea(q)) > 1e-6 && q.length >= 3);
}

/** Split a polygon by several corridor bands in sequence. */
export function subtractBands(poly, bands) {
  let pieces = [poly];
  for (const band of bands) {
    const next = [];
    for (const p of pieces) next.push(...subtractBand(p, band.a, band.b, band.halfWidth));
    pieces = next;
  }
  return pieces;
}
