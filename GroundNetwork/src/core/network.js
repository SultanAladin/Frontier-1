/* ============================================================================
   GroundNetwork/src/core/network.js
   THE ROAD NETWORK.

   Generation pipeline (each stage is pure and deterministic):

     1. axis lattice      — a jittered set of N-S and E-W street axes
     2. lane classes      — arterials / collectors / locals / alleys
     3. blocks            — rectangular cells between consecutive axes
     4. node pinning      — every crossing axis pair pins an exact node point
     5. trimming          — axes are cut exactly at their nodes (no over-shoot)
     6. T-node promotion  — a dead-end meeting another axis becomes a T node
     7. alleys            — mid-block cuts that always land on an axis
     8. block subdiv      — blocks are split into lots

   The output is a planar graph whose edges are axis-aligned polyline runs and
   whose nodes carry a sorted list of incident arms with exact bearings. The
   junction builder consumes that node data and is why intersections come out
   as clean quad lattices instead of boolean slop.
   ==========================================================================*/

import { v2, clamp, lerp, angleDelta, DEG, polygonArea } from './geometry2d.js';
import { Rng } from './rng.js';
import { PAVING_STYLE } from './paving.js';

const PAVING_STYLE_KEYS = PAVING_STYLE;

export const ROAD_CLASS = {
  ARTERIAL: 'arterial',
  COLLECTOR: 'collector',
  LOCAL: 'local',
  ALLEY: 'alley',
};

export const CLASS_PROFILE = {
  [ROAD_CLASS.ARTERIAL]: {
    width: 16.0, lanes: 4, speed: 60, sidewalk: 3.2, rank: 0,
  },
  [ROAD_CLASS.COLLECTOR]: {
    width: 11.0, lanes: 2, speed: 45, sidewalk: 2.4, rank: 1,
  },
  [ROAD_CLASS.LOCAL]: {
    width: 7.4, lanes: 2, speed: 30, sidewalk: 1.8, rank: 2,
  },
  [ROAD_CLASS.ALLEY]: {
    width: 3.6, lanes: 1, speed: 15, sidewalk: 0.0, rank: 3,
  },
};

/* -------------------------------------------------------------------------- */

export function generateNetwork(config = {}) {
  const cfg = {
    seed: 1337,
    sizeX: 640,
    sizeY: 560,
    arterialCount: 4,        // in each direction including perimeter
    spacingMin: 62,
    spacingMax: 104,
    jitter: 12,              // axis wobble, metres
    roadsPerAxis: 1,         // how many parallel carriageways per axis
    alleyDensity: 0.82,
    alleyWidthScale: 1.0,
    deadEndChance: 0.14,
    curvature: 0.0,          // 0 = strictly rectilinear
    ...config,
  };
  const rng = new Rng(cfg.seed);
  const rngGlobal = new Rng(cfg.seed ^ 0xa5a5a5a5);

  /* ---------------------------------------------------------------- axes -- */

  const xsSet = stratifiedAxis(cfg.arterialCount, -cfg.sizeX / 2, cfg.sizeX / 2, cfg.spacingMin, cfg.spacingMax, cfg.jitter, rng.fork(11));
  const ysSet = stratifiedAxis(cfg.arterialCount, -cfg.sizeY / 2, cfg.sizeY / 2, cfg.spacingMin, cfg.spacingMax, cfg.jitter, rng.fork(12));

  const xs = xsSet.values;
  const ys = ysSet.values;
  const nx = xs.length;
  const ny = ys.length;

  /* ------------------------------------------------------- node pinning -- */
  // Every crossing pins a node. Because the axes are straight this is a
  // regular lattice; the jitter is applied per axis so crossings stay exact
  // and intersections remain simple quadrilaterals.

  /** @type {Map<string, Node>} */
  const nodes = new Map();
  const nodeKey = (i, j) => i + '_' + j;

  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const x = xs[i];
      const y = ys[j];
      const node = {
        id: nodes.size,
        ix: i,
        iy: j,
        p: [x, y],
        axesX: true,
        axesY: true,
        arms: [],
        kind: 'cross',
        junction: null,
      };
      nodes.set(nodeKey(i, j), node);
    }
  }

  /* ---------------------------------------------------- edge / arm build -- */
  // Horizontal runs: between consecutive nodes along an x axis.
  // Vertical runs: between consecutive nodes along a y axis.
  /** @type {Run[]} */
  const runs = [];

  const classFor = (i, n, arterialFlags) => {
    if (arterialFlags[i]) return ROAD_CLASS.ARTERIAL;
    // deterministic but irregular distribution of collectors/locals
    const h = (i * 2654435761) >>> 0;
    return (h % 3 === 0) ? ROAD_CLASS.COLLECTOR : ROAD_CLASS.LOCAL;
  };

  const xArterial = xsSet.arterial;
  const yArterial = ysSet.arterial;

  for (let j = 0; j < ny; j++) {
    const cls = classFor(j, ny, yArterial);
    for (let i = 0; i < nx - 1; i++) {
      runs.push(makeRun('H', i, j, i + 1, j, cls, cfg, rng.fork(j * 131 + i)));
    }
  }
  for (let i = 0; i < nx; i++) {
    const cls = classFor(i, nx, xArterial);
    for (let j = 0; j < ny - 1; j++) {
      runs.push(makeRun('V', i, j, i, j + 1, cls, cfg, rng.fork(9000 + i * 137 + j)));
    }
  }

  function makeRun(orient, i0, j0, i1, j1, cls, cfg, runRng) {
    const a = [xs[i0], ys[j0]];
    const b = [xs[i1], ys[j1]];
    const profile = CLASS_PROFILE[cls];
    return {
      id: runs.length,
      orient,
      i0, j0, i1, j1,
      a, b,
      cls,
      width: profile.width,
      halfWidth: profile.width / 2,
      sidewalk: profile.sidewalk,
      lanes: profile.lanes,
      speed: profile.speed,
      length: v2.dist(a, b),
      seed: runRng.int(0, 0xffffff),
      from: null,
      to: null,
      trimmedA: null,
      trimmedB: null,
      deadEnds: [],
    };
  }

  /* ---------------------------------------------- dead-end pruning pass -- */

  if (cfg.deadEndChance > 0) {
    pruneDeadEnds(runs, nodes, nodeKey, cfg, rng.fork(77));
  }

  /* ------------------------------- register arms & trim exact extents -- */
  // ORDER MATTERS: arms must be registered on both nodes before reach is
  // computed, because a junction's reach depends on the *other* arms there.
  const runById = new Map();

  for (const r of runs) {
    if (r.removed) continue;
    const na = nodes.get(nodeKey(r.i0, r.j0));
    const nb = nodes.get(nodeKey(r.i1, r.j1));
    r.from = na ? na.id : -1;
    r.to = nb ? nb.id : -1;
    r.fromNode = na || null;
    r.toNode = nb || null;
    runById.set(r.id, r);
    if (na) na.arms.push({ runId: r.id, end: 'a', dir: v2.norm(v2.sub(r.b, r.a)), run: r, node: na });
    if (nb) nb.arms.push({ runId: r.id, end: 'b', dir: v2.norm(v2.sub(r.a, r.b)), run: r, node: nb });
  }

  // sort arms by bearing and compute the patch reach on each arm once.
  for (const node of nodes.values()) {
    node.arms.sort((p, q) => Math.atan2(p.dir[1], p.dir[0]) - Math.atan2(q.dir[1], q.dir[0]));
    for (const arm of node.arms) {
      arm.origin = node.p;
      arm.reach = computeReach(node, arm);
    }
  }

  // Now trim each run to the reach lines of its two nodes. This is the single
  // source of truth: road ribbon ends and junction patch mouths agree exactly.
  for (const r of runs) {
    if (r.removed) continue;
    const na = r.fromNode, nb = r.toNode;
    const armA = na ? na.arms.find((a) => a.run === r && a.end === 'a') : null;
    const armB = nb ? nb.arms.find((a) => a.run === r && a.end === 'b') : null;
    r.dir = v2.norm(v2.sub(r.b, r.a));
    r.trimmedA = armA ? v2.add(r.a, v2.mul(r.dir, armA.reach)) : r.a.slice();
    r.trimmedB = armB ? v2.sub(r.b, v2.mul(r.dir, armB.reach)) : r.b.slice();
    r.armA = armA;
    r.armB = armB;
    r.rawLength = v2.dist(r.a, r.b);
    r.length = v2.dist(r.trimmedA, r.trimmedB);
    r.ribbon = [r.trimmedA.slice(), r.trimmedB.slice()];
    r.clipped = r.length <= 0.01;
  }

  /* ---------------------------------------------------- classify nodes -- */
  for (const node of nodes.values()) {
    const n = node.arms.length;
    node.degree = n;
    if (n === 0) node.kind = 'isolated';
    else if (n === 1) node.kind = 'cul';
    else if (n === 2) node.kind = isStraight(node.arms) ? 'through' : 'bend';
    else if (n === 3) node.kind = 'tee';
    else node.kind = 'cross';
    node.maxArmWidth = node.arms.reduce((m, a) => Math.max(m, a.run.width), 0);
  }

  /* ------------------------------------------------------------- blocks -- */
  const blocks = buildBlocks(xs, ys, runs, nodes, nodeKey, cfg, rng.fork(4242));

  /* ------------------------------------------------------------- alleys -- */
  const alleys = carveAlleys(blocks, xs, ys, runs, nodes, nodeKey, cfg, rng.fork(909));

  /* -------------------------------------------------------- subdivision -- */
  for (const b of blocks) subdivideBlock(b, cfg, rng.fork(5000 + b.id));

  /* --------------------------------------------------- paving style pass -- */
  // Neighbouring blocks must never share a paving language, so the style is
  // assigned here (globally) rather than inside layPaving.
  const styleKeys = Object.keys(PAVING_STYLE_KEYS);
  const assigned = new Map();
  for (const b of blocks) {
    const rng = rngGlobal.fork(b.id * 977 + 13);
    const blocked = [];
    for (const [di, dj] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const s2 = assigned.get((b.i + di) + ',' + (b.j + dj));
      if (s2) blocked.push(s2);
    }
    const shuffled = styleKeys.filter((k) => !blocked.includes(k));
    const pool = shuffled.length ? shuffled : styleKeys;
    b.style = pickWeighted(pool, rng, b);
    assigned.set(b.i + ',' + b.j, b.style);
  }

  const bounds = { minX: xs[0], minY: ys[0], maxX: xs[nx - 1], maxY: ys[ny - 1] };

  const graph = {
    config: cfg,
    bounds,
    xs, ys,
    nodes: Array.from(nodes.values()),
    runs: runs.filter((r) => !r.removed),
    blocks,
    alleys,
    nodeKey,
    stats: {},
  };
  graph.stats = graphStats(graph);
  return graph;
}

/* ========================================================================== */
/*                                 helpers                                    */
/* ========================================================================== */

/**
 * Stratified axis positions: guaranteed-spaced bands, jittered inside the band.
 * Positions are then snapped to a 0.5 m grid so exported geometry has clean
 * numbers and so junction patches never land on floating-point dust.
 */
function stratifiedAxis(count, lo, hi, spacingMin, spacingMax, jitter, rng) {
  const values = [];
  const arterial = {};
  const span = hi - lo;
  const idealCount = Math.max(count, Math.round(span / ((spacingMin + spacingMax) / 2)));
  const bands = idealCount - 1;
  values.push(quantise(lo));
  for (let b = 0; b < bands; b++) {
    const t0 = (b + 0.5) / bands;
    const bandW = span / bands;
    const frac = clamp(0.5 + rng.signed() * (jitter / Math.max(bandW, 1)), 0.12, 0.88);
    const v = lo + (b + frac) * bandW;
    values.push(quantise(v));
  }
  values.push(quantise(hi));
  // which axes are arterials: first, last, and roughly-equal interior spacing
  arterial[0] = true;
  arterial[values.length - 1] = true;
  const interior = [];
  for (let i = 1; i < values.length - 1; i++) interior.push(i);
  const wanted = Math.max(0, count - 2);
  for (let k = 0; k < wanted && interior.length; k++) {
    const pick = interior[Math.floor(((k + 0.5) / wanted) * interior.length)];
    if (pick !== undefined) arterial[pick] = true;
  }
  // de-duplicate keep-sorted
  const sorted = Array.from(new Set(values)).sort((a, b) => a - b);
  const artOut = {};
  sorted.forEach((v, i) => {
    const orig = values.indexOf(v);
    artOut[i] = !!arterial[orig];
  });
  return { values: sorted, arterial: artOut };
}

function quantise(v, step = 0.5) {
  return Math.round(v / step) * step;
}

function isStraight(arms) {
  if (arms.length !== 2) return false;
  return angleDelta(
    Math.atan2(arms[0].dir[1], arms[0].dir[0]),
    Math.atan2(arms[1].dir[1], arms[1].dir[0]) + Math.PI
  ) < 12 / DEG;
}

/**
 * How far down a run the junction patch reaches from the node point.
 * This is the *only* place the road/junction split is decided, so the road
 * ribbon and the junction patch always meet on exactly the same line.
 */
export function computeReach(node, arm) {
  // A dead end becomes a turning head whose rim is the ribbon end, so its
  // radius *is* the reach. Make sure that radius is big enough to turn in.
  if (node.arms.length === 1) return Math.max(arm.run.halfWidth + 0.75, arm.run.halfWidth * 1.35);
  let reach = arm.run.halfWidth + 0.75;
  for (const other of node.arms) {
    if (other === arm) continue;
    // arms on the far side of the node push the seam outward
    if (v2.dot(other.dir, arm.dir) > 0.2) continue;
    reach = Math.max(reach, other.run.halfWidth + 0.75);
  }
  return reach;
}

/**
 * Dead-end pruning: thin out short stubs at the perimeter so the network reads
 * as a city edge rather than a comb. Interior culs-de-sac are kept — they are
 * legitimate street ends and the junction builder handles them.
 */
function pruneDeadEnds(runs, nodes, nodeKey, cfg, rng) {
  const degree = new Map();
  const bump = (i, j, d) => {
    const k = nodeKey(i, j);
    degree.set(k, (degree.get(k) || 0) + d);
  };
  for (const r of runs) {
    bump(r.i0, r.j0, 1);
    bump(r.i1, r.j1, 1);
  }
  for (const r of runs) {
    if (r.removed) continue;
    if (r.length > 46) continue;
    const kA = nodeKey(r.i0, r.j0);
    const kB = nodeKey(r.i1, r.j1);
    const perimeterA = r.i0 === 0 || r.j0 === 0;
    const perimeterB = r.i1 === 0 || r.j1 === 0;
    const degA = degree.get(kA) || 0;
    const degB = degree.get(kB) || 0;
    const stub = (degA <= 2 && perimeterA) || (degB <= 2 && perimeterB);
    if (stub && rng.chance(cfg.deadEndChance)) {
      r.removed = true;
      degree.set(kA, (degree.get(kA) || 1) - 1);
      degree.set(kB, (degree.get(kB) || 1) - 1);
    }
  }
}

/* ========================================================================== */
/*                                  blocks                                    */
/* ========================================================================== */

function buildBlocks(xs, ys, runs, nodes, nodeKey, cfg, rng) {
  const blocks = [];
  // Index the surviving runs once: scanning all runs per cell is O(cells*runs)
  // and, worse, gave a different answer for a cell than the neighbours used.
  const hRun = new Map();   // "j,i" -> run  (horizontal edge along ys[j], xs[i]..xs[i+1])
  const vRun = new Map();   // "i,j" -> run  (vertical edge along xs[i],   ys[j]..ys[j+1])
  for (const r of runs) {
    if (r.removed) continue;
    if (r.orient === 'H') hRun.set(r.j0 + ',' + Math.min(r.i0, r.i1), r);
    else vRun.set(r.i0 + ',' + Math.min(r.j0, r.j1), r);
  }
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      const edges = [
        hRun.get(j + ',' + i),
        vRun.get(i + 1 + ',' + j),
        hRun.get(j + 1 + ',' + i),
        vRun.get(i + ',' + j),
      ].filter(Boolean);
      // A block needs all four bounding streets. If dead-end pruning removed
      // one, this cell is a hole in the city, not a block — and any alley cut
      // through it would end in mid-air.
      if (edges.length < 4) continue;
      const nA = nodes.get(nodeKey(i, j));
      const nB = nodes.get(nodeKey(i + 1, j));
      const nC = nodes.get(nodeKey(i + 1, j + 1));
      const nD = nodes.get(nodeKey(i, j + 1));
      const corners = [nA, nB, nC, nD].filter(Boolean).map((n) => n.p);
      if (corners.length < 4) continue;

      // inset the block polygon by the widest incident road's half width plus
      // its footway, so the paving edge sits exactly on the kerb line
      const inset = [];
      for (let k = 0; k < 4; k++) {
        const n = [nA, nB, nC, nD][k];
        if (!n) continue;
        const widest = n.arms.reduce((m, a) => Math.max(m, a.run.halfWidth + a.run.sidewalk), 1.4);
        const prev = corners[(k + 3) % 4];
        const cur = corners[k];
        const next = corners[(k + 1) % 4];
        const e0 = v2.norm(v2.sub(cur, prev));
        const e1 = v2.norm(v2.sub(next, cur));
        const inward0 = v2.perp(e0);
        const inward1 = v2.perp(e1);
        const bis = v2.norm(v2.add(inward0, inward1));
        const cosHalf = Math.max(v2.dot(bis, inward0), 0.4);
        inset.push(v2.add(cur, v2.mul(bis, widest / cosHalf)));
      }
      const block = {
        id: blocks.length,
        i, j,
        corners,
        margin: corners.reduce((m, cur, k) => {
          const n = [nA, nB, nC, nD][k];
          const widest = n ? n.arms.reduce((mm, a) => Math.max(mm, a.run.halfWidth + a.run.sidewalk), 1.4) : 1.4;
          return Math.max(m, widest);
        }, 1.4),
        poly: inset,
        lots: [],
        alleys: [],
        seed: rng.int(0, 0xffffff),
        area: Math.abs(polygonArea(inset)),
        district: (i + j) % 2 ? 'inner' : 'outer',
      };
      if (block.poly.length >= 3 && block.area > 40) blocks.push(block);
    }
  }
  return blocks;
}

/* ========================================================================== */
/*                                  alleys                                    */
/* ========================================================================== */

/**
 * Alleys are mid-block cuts. Key rule (the user asked for it): an alley MUST
 * terminate on a real axis so it always has somewhere to go. We therefore cut
 * alleys parallel to an axis, from block edge to block edge, and record which
 * run each end lands on.
 */
function carveAlleys(blocks, xs, ys, runs, nodes, nodeKey, cfg, rng) {
  const alleys = [];
  for (const b of blocks) {
    if (!rng.chance(cfg.alleyDensity)) continue;
    const poly = b.poly;
    const bb = boundsOf(poly);
    const alongX = bb.w > bb.h;
    const span = alongX ? bb.w : bb.h;
    if (span < 34) continue;

    const count = span > 110 ? 2 : 1;
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count + rng.signed() * 0.11;
      const inset = cfg.alleyWidthScale;
      const w = CLASS_PROFILE[ROAD_CLASS.ALLEY].width * inset;
      // An alley spans its block from the street on one side to the street on
      // the other. Its ends are therefore *exactly* the two axes that bound the
      // block: no measuring, no guessing, and the validator can prove it.
      let a, bb2;
      if (alongX) {
        const y = clamp(lerp(bb.minY, bb.maxY, t), bb.minY + 2.5, bb.maxY - 2.5);
        a = [xs[b.i], y];
        bb2 = [xs[b.i + 1], y];
      } else {
        const x = clamp(lerp(bb.minX, bb.maxX, t), bb.minX + 2.5, bb.maxX - 2.5);
        a = [x, ys[b.j]];
        bb2 = [x, ys[b.j + 1]];
      }
      const alley = {
        id: alleys.length,
        blockId: b.id,
        a, b: bb2,
        width: w,
        halfWidth: w / 2,
        cls: ROAD_CLASS.ALLEY,
        seed: rng.int(0, 0xffffff),
        orient: alongX ? 'H' : 'V',
        // both ends are guaranteed to be on an axis by construction
        endsOnAxis: true,
      };
      alleys.push(alley);
      b.alleys.push(alley.id);
    }
  }
  return alleys;
}

function boundsOf(poly) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of poly) {
    if (x < minX) minX = x; if (y < minY) minY = y;
    if (x > maxX) maxX = x; if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

/* ========================================================================== */
/*                            block subdivision                               */
/* ========================================================================== */

function subdivideBlock(block, cfg, rng) {
  const bb = boundsOf(block.poly);
  const lots = [];
  // A simple squarish lot pattern with irregular row depths; buildings are
  // placed into lots later, so lots are the contract between ground and mass.
  const depth = rng.range(11, 17);
  const rows = Math.max(1, Math.floor(bb.h / depth));
  for (let r = 0; r < rows; r++) {
    const y0 = bb.minY + (bb.h / rows) * r;
    const y1 = bb.minY + (bb.h / rows) * (r + 1);
    const frontage = rng.range(9, 18);
    let x = bb.minX;
    let guard = 0;
    while (x < bb.maxX - 6 && guard++ < 64) {
      const w = Math.min(frontage * rng.range(0.7, 1.5), bb.maxX - x);
      if (w < 5) break;
      lots.push({
        id: lots.length,
        blockId: block.id,
        rect: [[x, y0], [x + w, y0], [x + w, y1], [x, y1]],
        w, h: y1 - y0,
        row: r,
        seed: rng.int(0, 0xffffff),
      });
      x += w + rng.range(0.4, 2.2);
    }
  }
  block.lots = lots;
}

/* ========================================================================== */

function graphStats(graph) {
  const byClass = {};
  let totalLen = 0;
  for (const r of graph.runs) {
    byClass[r.cls] = (byClass[r.cls] || 0) + 1;
    totalLen += r.length;
  }
  const nodesByKind = {};
  for (const n of graph.nodes) nodesByKind[n.kind] = (nodesByKind[n.kind] || 0) + 1;
  return {
    runs: graph.runs.length,
    nodes: graph.nodes.length,
    blocks: graph.blocks.length,
    alleys: graph.alleys.length,
    lots: graph.blocks.reduce((s, b) => s + b.lots.length, 0),
    totalRoadMetres: totalLen,
    byClass,
    nodesByKind,
  };
}

/**
 * Weighted style pick, preferring richer paving for bigger blocks. Kept here so
 * the style assignment happens once, globally, with neighbour exclusion.
 */
function pickWeighted(keys, rng, block) {
  const richness = clamp(Math.sqrt(Math.max(block.area, 1)) / 26, 0, 1);
  const weights = {
    running: 1.0, stretcher: 0.9, stack: 0.7, herring: 0.55 + richness * 0.5,
    basket: 0.35, slab: 0.5 + richness * 0.7, cobble: 0.6, setts: 0.5, grid: 0.25,
  };
  const total = keys.reduce((s, k) => s + (weights[k] || 0.2), 0);
  let r = rng.next() * total;
  for (const k of keys) {
    r -= (weights[k] || 0.2);
    if (r <= 0) return k;
  }
  return keys[0];
}

/**
 * Nearest street axis (perpendicular to the alley) in the given search
 * direction. Returns the axis coordinate so the alley can terminate exactly on
 * that street's centreline.
 */
function nearestPerpAxis(runs, wantOrient, alongCoord, probe, sign) {
  let best = null;
  let bestD = Infinity;
  for (const r of runs) {
    if (r.removed || r.orient !== wantOrient) continue;
    // coordinate of this axis
    const axis = wantOrient === 'V' ? r.a[0] : r.a[1];
    const other = wantOrient === 'V' ? r.a[1] : r.a[0];
    void other;
    const d = (axis - alongCoord) * sign;
    if (d <= 0) continue;           // wrong side
    if (d < bestD) { bestD = d; best = axis; }
  }
  void probe;
  return best;
}
