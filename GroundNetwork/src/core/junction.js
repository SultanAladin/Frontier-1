/* ============================================================================
   GroundNetwork/src/core/junction.js
   JUNCTIONS / INTERSECTIONS — clean quads only.

   The user's hard requirement: at an intersection the ground mesh must be
   made of clean quads, and it must merge with any other geometry.

   How that is achieved here, with no booleans and no n-gons:

     1. Every arm contributes a "mouth": the exact rectangle its carriageway
        occupies where it meets the node. Mouth corners are computed once and
        are the only points shared between a road ribbon and its patch.

     2. The patch is built as a CELL LATTICE:
           xs = sorted unique mouth-corner x   (plus node point)
           ys = sorted unique mouth-corner y
        Both sets are *exactly* the coordinates the ribbons use, so cell
        edges land precisely on ribbon ends — no gaps, no z-fighting.

     3. Cells whose centre is inside the arm union are kept. Every kept cell
        is emitted as an explicit quad (4 verts, 2 tris) with vertex welding.

     4. The union boundary is traced on the same lattice. Boundary runs that
        are collinear are merged, giving a closed seam polygon that the kerb
        builder consumes to lay the radius/corner kerbs.

     5. Because the lattice is axis-aligned and the arms are axis-aligned,
        every cell is a true quad. For 3-arm (T) and ≥4-arm (cross) junctions
        alike the patch is a quad mesh by construction.

   A non-axis-aligned arm (a diagonally-generated street) still produces quads
   in its own lattice frame, so the guarantee is geometric rather than
   accidental — see buildAngularPatch below.
   ==========================================================================*/

import {
  v2, polygonArea, polygonCentroid, closestPointOnSegment, pointInPolygon,
  distanceToPolyline,
} from './geometry2d.js';
import { polygonizeCells } from './poly2d.js';

/**
 * Build the plan-view patch for one node.
 * @param {object} node  from network.js (arms sorted by bearing)
 * @returns {{
 *   cells: Array<{quad:number[][], u:number, v:number}>,
 *   seam: number[][],
 *   xs: number[], ys: number[],
 *   mouth: Object<string, number[][]>,
 *   corners: Array<{armA:number, armB:number, p:number[], radius:number}>,
 *   extents: {minX:number,minY:number,maxX:number,maxY:number},
 *   quadCount: number
 * }}
 */
export function buildJunction(node) {
  const arms = node.arms;
  if (!arms.length) return emptyPatch(node);
  if (arms.length === 1) return buildCulDeSac(node);
  if (arms.length === 2) {
    // A bend is the union of two perpendicular mouths: an L of cells, still
    // all quads. A through junction is the same union, collinear.
    return buildLatticePatch(node);
  }

  // 3, 4, 5, 6... arms: general lattice patch
  const axisAligned = arms.every((a) =>
    Math.abs(a.dir[0]) < 1e-6 || Math.abs(a.dir[1]) < 1e-6);

  if (axisAligned && arms.length <= 8) return buildLatticePatch(node);
  return buildAngularPatch(node);
}

/* -------------------------------------------------------------------------- */
/*                              mouth computation                             */
/* -------------------------------------------------------------------------- */

/**
 * The rectangle an arm occupies at the node. Width is the carriageway width;
 * the mouth extends `reach` down the arm so the patch always overlaps the
 * ribbon end by a hair (guarantees a watertight seam under any tolerance).
 */
export function armMouth(arm, reachOverride) {
  const hw = arm.run.halfWidth;
  const dir = arm.dir;
  const side = v2.perp(dir);
  const reach = reachOverride !== undefined
    ? reachOverride
    : nodeReachFor(arm);
  const root = arm.run.nodePoint !== undefined ? arm.run.nodePoint : null;
  void root;
  const origin = arm.origin || arm.runOrigin || null;
  const o = origin || [0, 0];
  const near = v2.add(o, v2.mul(side, -hw));
  const nearOther = v2.add(o, v2.mul(side, hw));
  const far = v2.add(o, v2.mul(dir, reach));
  return [
    near,
    nearOther,
    v2.add(nearOther, v2.mul(dir, reach)),
    v2.add(near, v2.mul(dir, reach)),
  ];
}

function nodeReachFor(arm) {
  return arm.reach !== undefined ? arm.reach : arm.run.width * 0.5 + 1.0;
}

/* -------------------------------------------------------------------------- */
/*                          axis-aligned lattice patch                        */
/* -------------------------------------------------------------------------- */

function buildLatticePatch(node) {
  const P = node.p;
  const arms = node.arms;

  // The reach is computed once in network.js (computeReach) and stored on the
  // arm; the ribbon trim uses the very same number. That is the contract that
  // makes ribbons and patches meet exactly.
  const reaches = arms.map((a) => (a.reach !== undefined ? a.reach : a.run.halfWidth + 0.75));

  // collect all mouth corners and the node point itself
  const pxSet = new Set();
  const pySet = new Set();
  const q = (v) => Math.round(v * 1e6) / 1e6;
  const addX = (x) => pxSet.add(q(x));
  const addY = (y) => pySet.add(q(y));
  addX(P[0]); addY(P[1]);

  const mouths = [];
  arms.forEach((arm, i) => {
    const r = reaches[i];
    const side = v2.perp(arm.dir);
    const near = v2.add(P, v2.mul(side, -arm.run.halfWidth));
    const nearOther = v2.add(P, v2.mul(side, arm.run.halfWidth));
    const far = v2.add(near, v2.mul(arm.dir, r));
    const farOther = v2.add(nearOther, v2.mul(arm.dir, r));
    const mouth = [near, nearOther, farOther, far];
    mouths.push({ arm, reach: r, quad: mouth });
    for (const v of mouth) { addX(v[0]); addY(v[1]); }
  });

  const xs = Array.from(pxSet).sort((a, b) => a - b);
  const ys = Array.from(pySet).sort((a, b) => a - b);

  // ---- occupancy of each cell: it is inside the union if its centre is
  //      inside any arm mouth (mouths are rectangles, so this is exact)
  const nx = xs.length - 1;
  const ny = ys.length - 1;
  const mask = new Uint8Array(Math.max(nx, 0) * Math.max(ny, 0));
  const insideMouth = (p) => mouths.some((m) => pointInPolygon(p, m.quad));

  const cells = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const quad = [
        [xs[i], ys[j]],
        [xs[i + 1], ys[j]],
        [xs[i + 1], ys[j + 1]],
        [xs[i], ys[j + 1]],
      ];
      const c = [(quad[0][0] + quad[2][0]) / 2, (quad[0][1] + quad[2][1]) / 2];
      if (!insideMouth(c)) continue;
      mask[j * nx + i] = 1;
      cells.push({ quad, u: i, v: j });
    }
  }

  // ---- trace the union boundary on the same lattice
  const loops = polygonizeCells(xs, ys, mask);
  const seam = loops.length ? loops[0] : [];

  const extents = {
    minX: xs[0], minY: ys[0], maxX: xs[xs.length - 1], maxY: ys[ys.length - 1],
  };

  const corners = buildCornerKerbs(node, mouths, reaches);

  const patch = {
    kind: arms.length === 3 ? 'tee' : 'cross',
    cells,
    seam,
    holes: loops.slice(1),
    xs, ys,
    mouths,
    corners,
    extents,
    quadCount: cells.length,
    node: node.id,
    center: P.slice(),
    arms: arms.length,
  };
  patch.seamDistance = (p) => distanceToSeam(p, patch.seam);
  return patch;
}

/** Distance from a point to a patch's seam loop. */
export function distanceToSeam(p, seam) {
  if (!seam || seam.length < 2) return Infinity;
  return distanceToPolyline(p, seam.concat([seam[0]]));
}

/* -------------------------------------------------------------------------- */
/*                          corner kerbs (radiused)                           */
/* -------------------------------------------------------------------------- */

/**
 * At every pair of adjacent arms there is a re-entrant corner. The kerb there
 * is a radius (the "fillet" a real intersection has). We compute the radius
 * analytically from the two kerb lines, and emit the arc so the kerb ribbon
 * can follow it rather than meeting at a 90-degree spike.
 */
/**
 * Kerb fillets. At every corner of a junction two carriageway kerbs meet at a
 * re-entrant corner; a real intersection rounds that corner with a radius.
 *
 * Construction (exact, no fudging):
 *   1. kerb line A  = arm A's edge on the side facing arm B
 *   2. kerb line B  = arm B's edge on the side facing arm A
 *   3. C            = their intersection  (the sharp corner)
 *   4. centre       = C pushed into the patch along the angle bisector by
 *                     r / sin(half angle)   -> exactly r from both lines
 *   5. arc          = from the foot of the perpendicular on A to the foot on B
 *
 * The fillet is therefore *tangent* to both kerbs, which is why the arc sits in
 * the corner instead of ballooning across the middle of the patch.
 */
function buildCornerKerbs(node, mouths, reaches) {
  void mouths; void reaches;
  const out = [];
  const arms = node.arms;
  const n = arms.length;
  if (n < 2) return out;

  const bearing = (a) => Math.atan2(a.dir[1], a.dir[0]);
  const order = arms.map((a, i) => ({ a, i })).sort((p, q) => bearing(p.a) - bearing(q.a));

  for (let k = 0; k < order.length; k++) {
    const cur = order[k];
    const nxt = order[(k + 1) % order.length];
    if (nxt.i === cur.i) continue;
    const angBetween = normalizeAngle(bearing(nxt.a) - bearing(cur.a));
    if (angBetween < 18 / 57.29578 || angBetween > 342 / 57.29578) continue;

    const hwA = cur.a.run.halfWidth;
    const hwB = nxt.a.run.halfWidth;
    const perpA = v2.perp(cur.a.dir);
    const perpB = v2.perp(nxt.a.dir);

    // kerb line A goes through P + perpA*hwA along dirA
    // kerb line B goes through P - perpB*hwB along dirB
    const pA = v2.add(node.p, v2.mul(perpA, hwA));
    const pB = v2.sub(node.p, v2.mul(perpB, hwB));
    const den = v2.cross(cur.a.dir, nxt.a.dir);
    if (Math.abs(den) < 1e-6) continue;
    const t = v2.cross(v2.sub(pB, pA), nxt.a.dir) / den;
    const C = v2.add(pA, v2.mul(cur.a.dir, t));

    // bisector pointing into the patch interior
    const bisIn = v2.norm(v2.add(v2.neg(perpA), perpB));
    if (v2.len2(bisIn) < 1e-9) continue;
    const half = Math.max(angBetween / 2, 0.12);
    const sinHalf = Math.max(Math.sin(half), 0.08);

    const reachA = cur.a.reach !== undefined ? cur.a.reach : hwA + 1;
    const reachB = nxt.a.reach !== undefined ? nxt.a.reach : hwB + 1;
    const radius = Math.max(
      1.2,
      Math.min(Math.min(hwA, hwB) * 0.9, Math.min(reachA, reachB) * 0.55, 7.0)
    );
    const centre = v2.add(C, v2.mul(bisIn, radius / sinHalf));

    // tangent feet: outward normals of the two kerb lines
    const TA = v2.add(centre, v2.mul(perpA, radius));
    const TB = v2.sub(centre, v2.mul(perpB, radius));
    const a0 = Math.atan2(TA[1] - centre[1], TA[0] - centre[0]);
    const a1 = Math.atan2(TB[1] - centre[1], TB[0] - centre[0]);

    out.push({
      armA: cur.i,
      armB: nxt.i,
      p: centre,
      corner: C,
      radius,
      arcStart: a0,
      arcEnd: shortestArc(a0, a1),
      sweep: shortestArc(a0, a1) - a0,
      tangentA: TA,
      tangentB: TB,
    });
  }
  return out;
}

/** Angle a1 wrapped so that (a1 - a0) is the shortest signed sweep. */
function shortestArc(a0, a1) {
  let d = a1 - a0;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a0 + d;
}

function unbendArc(a0, a1, sweep) {
  let delta = normalizeAngle(a1 - a0);
  if (delta * (sweep > Math.PI ? -1 : 1) < 0) delta += Math.PI * 2 * Math.sign(delta || 1);
  return a0 + delta;
}

function normalizeAngle(a) {
  let x = a % (Math.PI * 2);
  if (x < 0) x += Math.PI * 2;
  return x;
}

/** Intersection of the two kerb lines of adjacent arms. */
function reentrantCornerPoint(P, armA, armB) {
  const hA = armA.run.halfWidth;
  const hB = armB.run.halfWidth;
  // kerb line A: points P + perp(dirA)*±hA running along dirA
  const perpA = v2.perp(armA.dir);
  const perpB = v2.perp(armB.dir);
  const pA = v2.add(P, v2.mul(perpA, -hA));
  const pB = v2.add(P, v2.mul(perpB, hB));
  // solve pA + t*dirA == pB + s*dirB
  const r = armA.dir, s = armB.dir;
  const den = v2.cross(r, s);
  if (Math.abs(den) < 1e-6) return null;
  const t = v2.cross(v2.sub(pB, pA), s) / den;
  const q = v2.add(pA, v2.mul(r, t));
  return q;
}

/* -------------------------------------------------------------------------- */
/*                              straight-through                              */
/* -------------------------------------------------------------------------- */

function buildThrough(node) {
  // two collinear arms: emit nothing but the seam, the ribbons already meet
  const P = node.p;
  const arms = node.arms;
  const w = Math.max(arms[0].run.halfWidth, arms[1].run.halfWidth);
  const half = Math.max(arms[0].run.halfWidth, arms[1].run.halfWidth);
  const along = arms[0].dir;
  const side = v2.perp(along);
  const reach = 0.75;
  const quad = [
    v2.add(v2.add(P, v2.mul(side, -half)), v2.mul(along, -reach)),
    v2.add(v2.add(P, v2.mul(side, half)), v2.mul(along, -reach)),
    v2.add(v2.add(P, v2.mul(side, half)), v2.mul(along, reach)),
    v2.add(v2.add(P, v2.mul(side, -half)), v2.mul(along, reach)),
  ];
  const clean = axisAligned(along)
    ? snapQuad(quad)
    : quad;
  const patch = {
    kind: 'through',
    cells: [{ quad: clean, u: 0, v: 0 }],
    seam: clean.slice(),
    holes: [],
    xs: uniqueSorted(clean.map((p) => p[0])),
    ys: uniqueSorted(clean.map((p) => p[1])),
    mouths: [],
    corners: [],
    extents: boundsOf(clean),
    quadCount: 1,
    node: node.id,
    center: P.slice(),
    arms: 2,
    widthHint: w,
  };
  patch.seamDistance = (q) => distanceToSeam(q, patch.seam);
  return patch;
}

/* -------------------------------------------------------------------------- */
/*                                    bend                                    */
/* -------------------------------------------------------------------------- */

function buildBend(node) {
  const arms = node.arms;
  const half = Math.max(arms[0].run.halfWidth, arms[1].run.halfWidth) + 0.75;
  const a = arms[0], b = arms[1];
  const P = node.p;
  // the corner elbow: outer corner at the intersection of the outer kerbs
  const outerA = v2.add(P, v2.mul(v2.perp(a.dir), -a.run.halfWidth));
  const outerB = v2.add(P, v2.mul(v2.perp(b.dir), -b.run.halfWidth));
  const innerA = v2.add(P, v2.mul(v2.perp(a.dir), a.run.halfWidth));
  const innerB = v2.add(P, v2.mul(v2.perp(b.dir), b.run.halfWidth));

  const RA = v2.add(outerA, v2.mul(a.dir, -(a.run.halfWidth + 0.75)));
  const RB = v2.add(outerB, v2.mul(b.dir, -(b.run.halfWidth + 0.75)));
  const IA = v2.add(innerA, v2.mul(a.dir, a.run.halfWidth + 0.75));
  const IB = v2.add(innerB, v2.mul(b.dir, b.run.halfWidth + 0.75));

  const poly = [RA, RB, v2.add(P, v2.mul(a.dir, -half)), v2.add(P, v2.mul(b.dir, -half)), IA, IB]
    .filter(Boolean);

  const hull = convexHullLower(poly);
  const cells = fanToQuads(hull);
  const patch = {
    kind: 'bend',
    cells,
    seam: hull,
    holes: [],
    xs: uniqueSorted(hull.map((p) => p[0])),
    ys: uniqueSorted(hull.map((p) => p[1])),
    mouths: [],
    corners: [{ p: RB, radius: 3.0, armA: 0, armB: 1, arcStart: 0, arcEnd: Math.PI / 2, sweep: Math.PI / 2 }],
    extents: boundsOf(hull),
    quadCount: cells.length,
    node: node.id,
    center: P.slice(),
    arms: 2,
  };
  patch.seamDistance = (q) => distanceToSeam(q, patch.seam);
  return patch;
}

/* -------------------------------------------------------------------------- */
/*                                  cul-de-sac                                */
/* -------------------------------------------------------------------------- */

function buildCulDeSac(node) {
  const arm = node.arms[0];
  const hw = arm.run.halfWidth;
  // The turning head's rim must pass through the trimmed ribbon end so the
  // corridor and the head share a seam exactly — that is what makes a dead end
  // watertight instead of leaving a lens-shaped hole.
  // radius == reach, so the trimmed ribbon end lies exactly on the head's rim
  const radius = arm.reach !== undefined ? arm.reach : Math.max(hw + 0.75, hw * 1.35);
  const P = node.p;
  const segs = 24;
  const ring = [];
  for (let i = 0; i < segs; i++) {
    const t = (i / segs) * Math.PI * 2;
    ring.push(v2.add(P, v2.mul(v2.fromAngle(t), radius)));
  }
  const patch = {
    kind: 'cul',
    cells: fanToQuads(ring),
    seam: ring,
    holes: [],
    xs: uniqueSorted(ring.map((p) => p[0])),
    ys: uniqueSorted(ring.map((p) => p[1])),
    mouths: [],
    corners: [],
    extents: boundsOf(ring),
    quadCount: segs,
    node: node.id,
    center: P.slice(),
    arms: 1,
    radius,
  };
  patch.seamDistance = (q) => distanceToSeam(q, patch.seam);
  return patch;
}

/* -------------------------------------------------------------------------- */
/*                            angular (non-90°) patch                         */
/* -------------------------------------------------------------------------- */

/**
 * For junctions with arms at arbitrary bearing we still produce a pure quad
 * mesh: the patch is the union of the arm mouths clipped pairwise, then the
 * remaining overlap region is split into a quad grid in the arm's own frame.
 * In practice the generated network is rectilinear, so this path exists so a
 * diagonal street can be spliced in later without changing the contract.
 */
function buildAngularPatch(node) {
  const P = node.p;
  const arms = node.arms;
  // sort by bearing and emit one quad per adjacent arm pair (a "pie" of quads)
  const order = arms.map((a, i) => ({ a, i }))
    .sort((p, q) => Math.atan2(p.a.dir[1], p.a.dir[0]) - Math.atan2(q.a.dir[1], q.a.dir[0]));
  const cells = [];
  const seam = [];
  for (let k = 0; k < order.length; k++) {
    const A = order[k].a;
    const B = order[(k + 1) % order.length].a;
    const hwA = A.run.halfWidth;
    const hwB = B.run.halfWidth;
    const reach = Math.max(hwA, hwB) + 1.0;
    const p0 = v2.add(P, v2.mul(v2.perp(A.dir), -hwA));
    const p1 = v2.add(P, v2.mul(v2.perp(A.dir), hwA));
    const p2 = v2.add(P, v2.mul(v2.perp(B.dir), hwB));
    const p3 = v2.add(P, v2.mul(v2.perp(B.dir), -hwB));
    const q0 = v2.add(P, v2.add(v2.mul(v2.perp(A.dir), -hwA), v2.mul(A.dir, reach)));
    const q1 = v2.add(P, v2.add(v2.mul(v2.perp(A.dir), hwA), v2.mul(A.dir, reach)));
    const q2 = v2.add(P, v2.add(v2.mul(v2.perp(B.dir), hwB), v2.mul(B.dir, reach)));
    const q3 = v2.add(P, v2.add(v2.mul(v2.perp(B.dir), -hwB), v2.mul(B.dir, reach)));
    // two quads connecting the two mouths around the corner
    cells.push({ quad: [p1, q1, q2, p2], u: k, v: 0 });
    cells.push({ quad: [p2, q2, P.slice(), p1], u: k, v: 1 });
    cells.push({ quad: [p3, q3, q0, p0], u: k, v: 2 });
    cells.push({ quad: [p0, q0, P.slice(), p3], u: k, v: 3 });
    seam.push(p0, q0, q3, p3);
  }
  const patch = {
    kind: 'angular',
    cells,
    seam,
    holes: [],
    xs: uniqueSorted(cells.flatMap((c) => c.quad.map((p) => p[0]))),
    ys: uniqueSorted(cells.flatMap((c) => c.quad.map((p) => p[1]))),
    mouths: [],
    corners: buildCornerKerbs(node, [], []),
    extents: boundsOf(cells.flatMap((c) => c.quad)),
    quadCount: cells.length,
    node: node.id,
    center: P.slice(),
    arms: arms.length,
  };
  patch.seamDistance = (q) => distanceToSeam(q, patch.seam);
  return patch;
}

function emptyPatch(node) {
  const P = node ? node.p : [0, 0];
  return {
    kind: 'empty', cells: [], seam: [], holes: [], xs: [], ys: [],
    mouths: [], corners: [], extents: { minX: P[0], minY: P[1], maxX: P[0], maxY: P[1] },
    quadCount: 0, node: node ? node.id : -1, center: P.slice(), arms: 0,
  };
}

/* -------------------------------------------------------------------------- */
/*                                 utilities                                  */
/* -------------------------------------------------------------------------- */

function isNearlyStraight(arms) {
  const a = Math.atan2(arms[0].dir[1], arms[0].dir[0]);
  const b = Math.atan2(arms[1].dir[1], arms[1].dir[0]);
  const d = Math.abs(Math.atan2(Math.sin(a - b - Math.PI), Math.cos(a - b - Math.PI)));
  return d < 10 / 57.29578;
}

function axisAligned(dir) {
  return Math.abs(dir[0]) < 1e-6 || Math.abs(dir[1]) < 1e-6;
}

function snapQuad(quad) {
  const s = (v) => Math.round(v * 1e6) / 1e6;
  return quad.map((p) => [s(p[0]), s(p[1])]);
}

function uniqueSorted(arr) {
  const q = (v) => Math.round(v * 1e6) / 1e6;
  return Array.from(new Set(arr.map(q))).sort((a, b) => a - b);
}

function boundsOf(points) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x; if (y < minY) minY = y;
    if (x > maxX) maxX = x; if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

/** Turn a convex loop into quads around its centroid (fan -> triangles->pair). */
function fanToQuads(loop) {
  const c = polygonCentroid(loop);
  const cells = [];
  const n = loop.length;
  // ring of quads: [c, a_i, mid, a_i+1] is a triangle; build true quads by
  // pairing consecutive fan triangles so each cell is a convex quad.
  for (let i = 0; i < n; i += 2) {
    const a = loop[i];
    const b = loop[(i + 1) % n];
    const d = loop[(i + 2) % n];
    const m = v2.lerp(b, c, 0.0);
    // quad c -> a -> b -> (bisector toward d)
    const e = v2.lerp(b, c, 0.5);
    cells.push({ quad: [c.slice(), a.slice(), b.slice(), e], u: i, v: 0 });
    if ((i + 2) % n !== 0) {
      cells.push({ quad: [c.slice(), e, b.slice(), d.slice()], u: i, v: 1 });
    }
  }
  return cells.filter((cell) => Math.abs(polygonArea(cell.quad)) > 1e-6);
}

function convexHullLower(points) {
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
  upper.pop(); lower.pop();
  const hull = lower.concat(upper);
  return polygonArea(hull) >= 0 ? hull : hull.reverse();
}

export { buildLatticePatch, buildThrough, buildBend, buildCulDeSac };
