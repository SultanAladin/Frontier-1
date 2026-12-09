/* ============================================================================
   GroundNetwork/src/core/cracks.js
   LINE CRACKS — not Voronoi, not cell fracture.

   The user's requirement: the roads+paving can have fractures, but they must
   be *lines running through the surface in different directions*, not a
   cellular / Voronoi / shattered-cell pattern.

   Model
   -----
   A crack is an oriented line crossing a surface polygon. We:

     1. pick a direction and an offset for the line,
     2. clip the polygon into the two half-spaces,
     3. keep both halves as *separate chunks* (they share vertices exactly, so
        the seam is watertight),
     4. repeat recursively at reduced depth to get a line network, then
     5. give each running crack a width, a meander and (optionally) a raised
        lip, plus termination behaviour:
           - crack stops at a free edge (a kerb or a block edge)
           - crack stops at an existing crack (T-junction of cracks)
           - crack runs all the way through when told to

   Each crack carries a stable id so the mesh exporter can turn it into a
   lowered strip with a dark inner face: with no textures, the only way to read
   a crack is by geometry + vertex colour, which is exactly what this emits.
   ==========================================================================*/

import { v2, clamp, polygonArea, polygonCentroid, segmentIntersection } from './geometry2d.js';
import { splitPolygonByLine } from './poly2d.js';
import { Rng } from './rng.js';

/**
 * @param {number[][]} poly      plan-view chunk to crack
 * @param {object} opts
 * @param {number} opts.seed
 * @param {number} [opts.count]        number of primary cracks (1..n)
 * @param {number} [opts.depth]        recursive splitting depth (0 = lines only)
 * @param {number} [opts.minArea]      stop splitting below this chunk area
 * @param {number} [opts.angleJitter]  radians of direction wobble
 * @param {number} [opts.throughBias]  probability a crack runs edge to edge
 * @param {number} [opts.width]        crack width, metres
 * @param {number} [opts.meander]      metres of lateral wobble along the crack
 * @param {number} [opts.lip]          raised lip height on each side, metres
 * @param {(p:number[])=>boolean} [opts.blocked]  termination predicate
 * @returns {{chunks:Array<{poly:number[][], area:number, cracks:number[]}>, cracks:Array}}
 */
export function crackPolygon(poly, opts = {}) {
  const cfg = {
    seed: 7,
    count: 2,
    depth: 1,
    minArea: 6.0,
    angleJitter: 0.55,
    throughBias: 0.65,
    width: 0.055,
    meander: 0.22,
    lip: 0.012,
    lengthBias: 0.5,
    blocked: null,
    ...opts,
  };
  const rng = new Rng(cfg.seed);
  const cracks = [];
  let chunkId = 0;

  const c0 = polygonCentroid(poly);
  let chunks = [{ id: chunkId++, poly, area: Math.abs(polygonArea(poly)), cracks: [] }];

  const makeCrack = (target, depth) => {
    const area = Math.abs(polygonArea(target.poly));
    if (area < cfg.minArea) return null;
    const cen = polygonCentroid(target.poly);
    // direction: seeded per chunk, biased towards crossing the long axis so
    // cracks read as running through the surface rather than clipping a corner
    const bb = bounds(target.poly);
    const longAxis = bb.w > bb.h ? 0 : Math.PI / 2;
    const angle = longAxis + rng.signed() * cfg.angleJitter + (rng.chance(0.25) ? Math.PI / 2 : 0);
    const n = [Math.sin(angle), -Math.cos(angle)]; // line normal
    // offset the line from the centroid so it does not always bisect
    const off = rng.signed() * Math.min(bb.w, bb.h) * 0.22;
    const point = v2.add(cen, v2.mul(n, off));
    const { front, back } = splitPolygonByLine(target.poly, point, n);
    if (!front || !back) return null;
    if (Math.abs(polygonArea(front)) < cfg.minArea * 0.4) return null;
    if (Math.abs(polygonArea(back)) < cfg.minArea * 0.4) return null;

    // crack polyline: the intersection of the splitting line with the polygon,
    // sampled with a meander so it is not a mathematically straight cut
    const span = lineSpan(target.poly, point, n);
    if (!span) return null;
    const samples = Math.max(2, Math.ceil(span.length / 0.9));
    const pts = [];
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const base = v2.lerp(span.a, span.b, t);
      const wobble = v2.mul(n, Math.sin(t * Math.PI) * cfg.meander * rng.signed());
      const p = v2.add(base, wobble);
      if (cfg.blocked && cfg.blocked(p)) break;
      pts.push(p);
    }
    if (pts.length < 2) return null;

    const id = cracks.length;
    cracks.push({
      id,
      chunkId: target.id,
      points: pts,
      width: cfg.width * rng.range(0.6, 1.5),
      lip: cfg.lip * rng.range(0.5, 1.4),
      depth: cfg.depth * rng.range(1.5, 4.5),
      angle,
      through: rng.chance(cfg.throughBias),
      parent: target.cracks.length ? target.cracks[target.cracks.length - 1] : -1,
      branch: depth,
      seed: rng.int(0, 0xffffff),
    });

    // split into two chunks that share the crack seam exactly
    const A = { id: chunkId++, poly: front, area: Math.abs(polygonArea(front)), cracks: target.cracks.concat([id]) };
    const B = { id: chunkId++, poly: back, area: Math.abs(polygonArea(back)), cracks: target.cracks.concat([id]) };
    return [A, B];
  };

  for (let pass = 0; pass <= cfg.depth; pass++) {
    const next = [];
    for (const ch of chunks) {
      // pass 0 makes the primary cracks, later passes branch off them
      const tries = pass === 0 ? cfg.count : (rng.chance(0.45) ? 1 : 0);
      let current = [ch];
      for (let k = 0; k < tries; k++) {
        const produced = [];
        for (const piece of current) {
          const split = makeCrack(piece, pass);
          if (split) produced.push(...split);
          else produced.push(piece);
        }
        current = produced;
      }
      next.push(...current);
    }
    chunks = next;
  }

  return { chunks, cracks };
}

/** Clip the infinite line through (p, normal n) against a polygon -> chord. */
function lineSpan(poly, p, n) {
  const dir = v2.perp(n);
  let tMin = Infinity, tMax = -Infinity;
  const n0 = poly.length;
  for (let i = 0; i < n0; i++) {
    const a = poly[i], b = poly[(i + 1) % n0];
    const da = (a[0] - p[0]) * n[0] + (a[1] - p[1]) * n[1];
    const db = (b[0] - p[0]) * n[0] + (b[1] - p[1]) * n[1];
    if ((da > 0) === (db > 0)) continue;
    const t = da / (da - db);
    const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const s = v2.dot(v2.sub(q, p), dir);
    if (s < tMin) tMin = s;
    if (s > tMax) tMax = s;
  }
  if (!isFinite(tMin) || !isFinite(tMax) || tMax - tMin < 1e-6) return null;
  return {
    a: v2.add(p, v2.mul(dir, tMin)),
    b: v2.add(p, v2.mul(dir, tMax)),
    length: tMax - tMin,
    dir,
  };
}

function bounds(poly) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of poly) {
    if (x < minX) minX = x; if (y < minY) minY = y;
    if (x > maxX) maxX = x; if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

/**
 * Does a crack cross the chunk, i.e. does it create a real line through it?
 * Used by the validator: every emitted crack must have both endpoints on the
 * chunk boundary (a running line) unless it was explicitly stopped.
 */
export function crackTerminatesOnBoundary(crack, poly, tol = 0.25) {
  const near = (p) => {
    let best = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const ab = v2.sub(b, a);
      const l2 = v2.len2(ab) || 1;
      let t = v2.dot(v2.sub(p, a), ab) / l2;
      t = clamp(t, 0, 1);
      const q = [a[0] + ab[0] * t, a[1] + ab[1] * t];
      best = Math.min(best, v2.dist(p, q));
    }
    return best;
  };
  const first = crack.points[0];
  const last = crack.points[crack.points.length - 1];
  return { start: near(first) <= tol, end: near(last) <= tol, startDist: near(first), endDist: near(last) };
}

/**
 * Merge cracks from adjacent chunks that share a seam so a line that crosses
 * two paving panels reads as ONE crack rather than two.
 */
export function stitchCracks(cracks, tol = 0.05) {
  const merged = new Map();
  for (const c of cracks) {
    if (merged.has(c.id)) continue;
    let current = { ...c, points: c.points.slice() };
    let changed = true;
    while (changed) {
      changed = false;
      for (const other of cracks) {
        if (other.id <= c.id) continue;
        if (merged.has(other.id)) continue;
        const dEnd = v2.dist(current.points[current.points.length - 1], other.points[0]);
        const dStart = v2.dist(current.points[0], other.points[other.points.length - 1]);
        if (dEnd <= tol) {
          current.points = current.points.concat(other.points.slice(1));
          merged.set(other.id, current.id);
          changed = true;
        } else if (dStart <= tol) {
          current.points = other.points.slice(0, -1).concat(current.points);
          merged.set(other.id, current.id);
          changed = true;
        }
      }
    }
    merged.set(c.id, current);
  }
  return merged;
}
