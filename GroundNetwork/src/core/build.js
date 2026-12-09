/* ============================================================================
   GroundNetwork/src/core/build.js
   Assemble the whole ground network into one model.

   Order of operations (and why):

     1. network          — axes, runs, nodes, blocks, alleys, lots
     2. junctions        — patches built from the same arm data the runs use
     3. corridors        — runs + alleys become ribbon corridors
     4. height field     — one analytic surface built from 1..3
     5. blocks           — inset block polygons registered as pavement
     6. paving           — per-block unique paving, clipped, with kerbs
     7. ramps            — crossings cut out of kerbs, sloped to road level
     8. cracks           — line cracks on roads, junctions and paving
     9. meshes           — welded quad meshes + a data-only manifest

   The result is JSON-safe, so the editor can load it and the validator can
   assert on it without a renderer.
   ==========================================================================*/

import { generateNetwork, ROAD_CLASS, CLASS_PROFILE } from './network.js';
import { buildJunction } from './junction.js';
import { HeightField, SURFACE } from './heightfield.js';
import { layPaving, meshRamp, PAVING_STYLE } from './paving.js';
import { crackPolygon, crackTerminatesOnBoundary } from './cracks.js';
import { subtractConvex, subtractBands } from './poly2d.js';
import { MeshBuilder, junctionToMesh } from './mesh.js';
import { v2, polygonArea, polygonCentroid, pointInPolygon, clamp } from './geometry2d.js';
import { Rng } from './rng.js';

export const PALETTE = {
  asphalt:        [0.106, 0.110, 0.118],
  asphaltJunction:[0.128, 0.132, 0.140],
  kerb:           [0.72, 0.70, 0.66],
  kerbShadow:     [0.55, 0.53, 0.50],
  crackFloor:     [0.035, 0.030, 0.026],
  crackLip:       [0.30, 0.28, 0.25],
  ramp:           [0.42, 0.40, 0.37],
  alley:          [0.16, 0.155, 0.145],
  ground:         [0.24, 0.235, 0.215],
};

export function buildGroundNetwork(options = {}) {
  const netCfg = {
    seed: 1337,
    sizeX: 620,
    sizeY: 520,
    ...(options.network || {}),
  };
  const pavCfg = {
    enabled: true,
    rampsPerBlock: 2,
    pedRampsPerBlock: 3,
    coarse: false,
    // Per-block unit budget. Paving is a background surface: once buildings
    // fill the lots only the kerb strip and courtyards are visible, so the
    // budget keeps the whole city's paving at a sane triangle count while
    // still giving every block its own bond, size and rotation.
    unitBudget: 900,
    ...(options.paving || {}),
  };
  const crackCfg = {
    enabled: true,
    roadDensity: 0.35,
    junctionDensity: 0.5,
    pavingDensity: 0.18,
    depth: 1,
    ...(options.cracks || {}),
  };
  const heightCfg = {
    kerbHeight: 0.18,
    crown: 0.022,
    groundZ: 0,
    ...(options.height || {}),
  };

  /* 1 ------------------------------------------------------------------- */
  const graph = generateNetwork(netCfg);

  /* 2 ------------------------------------------------------------------- */
  const patches = [];
  for (const node of graph.nodes) {
    const patch = buildJunction(node);
    patch.center = node.p;
    patch.armsSorted = node.arms;
    node.patch = patch;
    patches.push(patch);
  }

  /* 3 ------------------------------------------------------------------- */
  const heightField = new HeightField(heightCfg);
  const corridors = [];

  for (const r of graph.runs) {
    if (r.removed || r.clipped) continue;
    corridors.push({
      id: 'run:' + r.id,
      pts: r.ribbon,
      halfWidth: r.halfWidth,
      cls: r.cls,
      run: r,
      kind: SURFACE.ROAD,
      junctionIds: [r.from, r.to],
    });
  }
  for (const a of graph.alleys) {
    // alleys are corridors too, running from block edge to block edge
    corridors.push({
      id: 'alley:' + a.id,
      pts: [a.a, a.b],
      halfWidth: a.halfWidth,
      cls: ROAD_CLASS.ALLEY,
      alley: a,
      kind: SURFACE.ALLEY,
    });
  }
  for (const c of corridors) heightField.addCorridor(c.pts, c.halfWidth, c.kind);

  /* 4 ------------------------------------------------------------------- */
  // Jetty: the ground under every area that is neither road nor pavement.
  // Registered after roads so pavement wins in the height field.

  /* 5 + 6 + 7 ------------------------------------------------------------ */
  const pavingResults = [];
  const allRamps = [];

  if (pavCfg.enabled) {
    for (const block of graph.blocks) {
      // The *real* pavement surface: the inset block, minus the alley slot,
      // minus the corner radius zones of the junctions it touches. Paving is
      // clipped to this, so it stops at the alley mouth and at the kerb fillet
      // instead of sliding underneath them.
      const surface = pavementSurface(block, graph, patches);
      block.surface = surface;
      if (surface.length >= 3) heightField.addPavement(surface, block.id);
      const rng = new Rng(block.seed ^ 0x9e3779b9);
      const ramps = [];
      const res = layPaving(block, heightField, {
        seed: block.seed,
        coarse: pavCfg.coarse,
        unitBudget: pavCfg.unitBudget,
        rampsPerBlock: pavCfg.rampsPerBlock,
        pedRampsPerBlock: pavCfg.pedRampsPerBlock,
      });
      for (const r of res.ramps) {
        ramps.push(r);
        allRamps.push(r);
        heightField.addRamp(r);
      }
      res.blockId = block.id;
      block.paving = res;
      pavingResults.push(res);
      void rng;
    }
  }

  /* 8 ------------------------------------------------------------------- */
  const cracks = { road: [], junction: [], paving: [], all: [] };
  if (crackCfg.enabled) {
    // 8a. junction patches: cracks may cross patches but stop at kerbs
    let cid = 0;
    for (const patch of patches) {
      if (!patch.cells.length) continue;
      if (patch.kind === 'through' && !hashChance(crackCfg.junctionDensity, patch.node)) continue;
      if (patch.kind !== 'through' && !hashChance(crackCfg.junctionDensity, patch.node)) continue;
      // surface for cracking: the union of the patch cells as one region
      const region = patch.seam && patch.seam.length >= 3 ? patch.seam : null;
      if (!region) continue;
      const res = crackPolygon(region, {
        seed: 9000 + patch.node * 7,
        count: patch.kind === 'cross' ? 2 : 1,
        depth: crackCfg.depth,
        minArea: 14,
        throughBias: 0.8,
        width: 0.06,
        meander: 0.16,
        angleJitter: 0.75,
      });
      for (const c of res.cracks) {
        c.id = cid++;
        c.surface = 'junction';
        c.junction = patch.node;
        c.termination = crackTerminatesOnBoundary(c, region);
        cracks.junction.push(c);
        cracks.all.push(c);
      }
    }

    // 8b. road corridors: cracks run with the flow and across it
    for (const r of graph.runs) {
      if (r.removed || r.clipped) continue;
      const roll = hashChance(crackCfg.roadDensity, r.id * 31 + 5);
      if (!roll) continue;
      const rect = corridorRect(r);
      const res = crackPolygon(rect, {
        seed: 4000 + r.id * 13,
        count: 1,
        depth: crackCfg.depth,
        minArea: 30,
        throughBias: 0.85,
        width: r.cls === ROAD_CLASS.ALLEY ? 0.04 : 0.055,
        meander: 0.3,
        angleJitter: 0.9,
      });
      for (const c of res.cracks) {
        c.id = cid++;
        c.surface = 'road';
        c.run = r.id;
        c.termination = crackTerminatesOnBoundary(c, rect);
        cracks.road.push(c);
        cracks.all.push(c);
      }
    }

    // 8c. paving: short cracks that stop at the block edge
    for (const block of graph.blocks) {
      if (!hashChance(crackCfg.pavingDensity, block.id * 17 + 3)) continue;
      const res = crackPolygon(block.poly, {
        seed: 7000 + block.id * 29,
        count: 1,
        depth: 0,
        minArea: 40,
        throughBias: 0.5,
        width: 0.035,
        meander: 0.2,
        angleJitter: 1.1,
      });
      for (const c of res.cracks) {
        c.id = cid++;
        c.surface = 'paving';
        c.block = block.id;
        c.termination = crackTerminatesOnBoundary(c, block.poly);
        cracks.paving.push(c);
        cracks.all.push(c);
      }
    }
  }

  /* 9 ------------------------------------------------------------------- */
  const meshes = buildMeshes({
    graph, patches, corridors, heightField, cracks, pavingResults, allRamps,
  });

  /* ---------------------------------------------------------------------- */
  return {
    version: 1,
    seed: netCfg.seed,
    config: { network: netCfg, paving: pavCfg, cracks: crackCfg, height: heightCfg },
    graph,
    heightField,
    patches,
    corridors,
    cracks,
    paving: pavingResults,
    ramps: allRamps,
    meshes,
    summary: summarize(graph, patches, pavingResults, cracks, meshes),
  };
}

/* ========================================================================== */
/*                             pavement surface                               */
/* ========================================================================== */

/**
 * The polygon a block's paving is actually laid into:
 *   inset block  −  alley slots  −  junction corner zones
 * All three subtractions are exact band/plane cuts, so the paving edge lands on
 * the alley kerb and swings around the corner radius rather than under it.
 */
export function pavementSurface(block, graph, patches) {
  let pieces = [block.poly];

  // alleys of this block are a straight slot right through it
  const bands = [];
  for (const id of block.alleys || []) {
    const a = graph.alleys[id];
    if (!a) continue;
    bands.push({ a: a.a, b: a.b, halfWidth: a.halfWidth });
  }
  if (bands.length) pieces = subtractBands(block.poly, bands);

  // corner radius zones: subtract a small disc-ish square at each junction
  // corner that the block touches, so the paving follows the kerb fillet
  const corners = [];
  for (const node of graph.nodes) {
    if (!node.patch || !node.patch.corners) continue;
    for (const c of node.patch.corners) {
      if (!pointNearPolygon(c.p, block.poly, c.radius + 6)) continue;
      corners.push({ c, r: c.radius });
    }
  }
  if (corners.length) {
    const next = [];
    for (const piece of pieces) {
      let cur = [piece];
      for (const { c, r } of corners) {
        const out = [];
        const square = [
          [c.p[0] - r, c.p[1] - r], [c.p[0] + r, c.p[1] - r],
          [c.p[0] + r, c.p[1] + r], [c.p[0] - r, c.p[1] + r],
        ];
        for (const p of cur) out.push(...subtractConvex(p, square));
        cur = out;
      }
      next.push(...cur);
    }
    pieces = next;
  }

  // largest surviving piece is the block's pavement; small slivers are dropped
  pieces = pieces.filter((p) => Math.abs(polygonArea(p)) > 2.0);
  if (!pieces.length) return block.poly;
  pieces.sort((a, b) => Math.abs(polygonArea(b)) - Math.abs(polygonArea(a)));
  return pieces[0];
}

function pointNearPolygon(p, poly, d) {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ab = v2.sub(b, a);
    const l2 = v2.len2(ab) || 1;
    let t = v2.dot(v2.sub(p, a), ab) / l2;
    t = Math.max(0, Math.min(1, t));
    const q = [a[0] + ab[0] * t, a[1] + ab[1] * t];
    if (v2.dist(p, q) <= d) return true;
  }
  return pointInPolygon(p, poly);
}

/* ========================================================================== */
/*                                  meshing                                   */
/* ========================================================================== */

function buildMeshes({ graph, patches, corridors, heightField, cracks, pavingResults, allRamps }) {
  const road = new MeshBuilder();
  const paving = new MeshBuilder();
  const kerbs = new MeshBuilder();
  const crackMesh = new MeshBuilder();

  const zGround = heightField.groundZ;
  const crown = heightField.crown;

  /* ---------------------------------------------------------- road ribbons */
  for (const c of corridors) {
    if (c.kind === SURFACE.ALLEY) continue;
    const pts = c.pts;
    if (pts.length < 2) continue;
    const hw = c.halfWidth;
    const dir = v2.norm(v2.sub(pts[1], pts[0]));
    const side = v2.perp(dir);
    const a = pts[0], b = pts[1];
    const aL = v2.add(a, v2.mul(side, hw));
    const aR = v2.sub(a, v2.mul(side, hw));
    const bL = v2.add(b, v2.mul(side, hw));
    const bR = v2.sub(b, v2.mul(side, hw));
    const zEdge = zGround - crown;
    const zMid = zGround;
    // two quads with a crown ridge down the centreline
    road.quad([aL[0], aL[1], zEdge], [a[0], a[1], zMid], [b[0], b[1], zMid], [bL[0], bL[1], zEdge], PALETTE.asphalt);
    road.quad([a[0], a[1], zMid], [aR[0], aR[1], zEdge], [bR[0], bR[1], zEdge], [b[0], b[1], zMid], PALETTE.asphalt);
  }

  /* ----------------------------------------------------------------- alleys */
  for (const c of corridors) {
    if (c.kind !== SURFACE.ALLEY) continue;
    const [a, b] = c.pts;
    const hw = c.halfWidth;
    const dir = v2.norm(v2.sub(b, a));
    const side = v2.perp(dir);
    const aL = v2.add(a, v2.mul(side, hw));
    const aR = v2.sub(a, v2.mul(side, hw));
    const bL = v2.add(b, v2.mul(side, hw));
    const bR = v2.sub(b, v2.mul(side, hw));
    const z = zGround - crown * 0.6;
    road.quad([aL[0], aL[1], z], [aR[0], aR[1], z], [bR[0], bR[1], z], [bL[0], bL[1], z], PALETTE.alley);
  }

  /* ---------------------------------------------------------- junctions */
  for (const patch of patches) {
    junctionToMesh(road, patch, heightField, PALETTE.asphaltJunction);
    for (const corner of patch.corners) {
      // radiused kerb arc at every re-entrant corner, drawn as a quad strip
      arcKerb(kerbs, corner, heightField);
    }
  }

  /* ------------------------------------------------------------- paving */
  for (const res of pavingResults) {
    const style = resolveStyleColour(res);
    for (const p of res.pavers) {
      const q = p.quad;
      // tiny per-unit tint variation: no textures, so variation must be in
      // vertex colour
      const t = 0.94 + ((p.index * 37) % 13) / 100;
      const col = [style[0] * t, style[1] * t, style[2] * t];
      paving.quad(
        [q[0][0], q[0][1], p.z - 0.004],
        [q[1][0], q[1][1], p.z - 0.004],
        [q[2][0], q[2][1], p.z - 0.004],
        [q[3][0], q[3][1], p.z - 0.004],
        col
      );
    }
    // kerbs: top + vertical face
    for (const k of res.border) {
      const top = k.top;
      const z = k.z;
      kerbs.quad(
        [top[0][0], top[0][1], z],
        [top[1][0], top[1][1], z],
        [top[2][0], top[2][1], z],
        [top[3][0], top[3][1], z],
        PALETTE.kerb
      );
      // outer face drops to road level
      const outerA = top[0], outerB = top[1];
      kerbs.wall(
        [outerA[0], outerA[1], z - heightField.kerbHeight],
        [outerB[0], outerB[1], z - heightField.kerbHeight],
        [outerB[0], outerB[1], z],
        [outerA[0], outerA[1], z],
        PALETTE.kerbShadow
      );
    }
  }

  /* -------------------------------------------------------------- ramps */
  for (const ramp of allRamps) {
    const cells = meshRamp(ramp, heightField);
    for (const cell of cells) {
      const q = cell.quad;
      const h = cell.heights;
      paving.quad(
        [q[0][0], q[0][1], h[0]],
        [q[1][0], q[1][1], h[1]],
        [q[2][0], q[2][1], h[2]],
        [q[3][0], q[3][1], h[3]],
        PALETTE.ramp
      );
      // ramp cheeks: side walls from ramp height down to the kerb face
      kerbs.wall(
        [q[0][0], q[0][1], h[0] - heightField.kerbHeight],
        [q[0][0], q[0][1], h[0]],
        [q[3][0], q[3][1], h[3]],
        [q[3][0], q[3][1], h[3] - heightField.kerbHeight],
        PALETTE.kerbShadow
      );
    }
  }

  /* ------------------------------------------------------------- cracks */
  for (const c of cracks.all) {
    const z = c.surface === 'junction' ? zGround : zGround - 0.001;
    const width = c.width;
    const depth = c.depth;
    for (let i = 0; i < c.points.length - 1; i++) {
      const a = c.points[i], b = c.points[i + 1];
      const dir = v2.norm(v2.sub(b, a));
      const side = v2.mul(v2.perp(dir), width * 0.5);
      const aL = v2.add(a, side), aR = v2.sub(a, side);
      const bL = v2.add(b, side), bR = v2.sub(b, side);
      // dark floor of the crack
      crackMesh.quad(
        [aL[0], aL[1], z - depth], [aR[0], aR[1], z - depth],
        [bR[0], bR[1], z - depth], [bL[0], bL[1], z - depth],
        PALETTE.crackFloor
      );
      // two walls up to the surface
      crackMesh.wall(
        [aL[0], aL[1], z], [aR[0], aR[1], z],
        [bR[0], bR[1], z - depth], [bL[0], bL[1], z - depth],
        PALETTE.crackFloor
      );
      void aL; void aR;
    }
  }

  return {
    road: road.toArrays(),
    paving: paving.toArrays(),
    kerbs: kerbs.toArrays(),
    cracks: crackMesh.toArrays(),
  };
}

function resolveStyleColour(res) {
  const c = res.colour;
  if (Array.isArray(c)) return c;
  if (typeof c === 'number') {
    return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
  }
  return [0.78, 0.75, 0.70];
}

function arcKerb(mesh, corner, heightField) {
  const { p, radius } = corner;
  const z = heightField.groundZ + heightField.kerbHeight;
  const zRoad = heightField.groundZ - heightField.crown;
  const segs = 6;
  const a0 = corner.arcStart;
  const a1 = corner.arcEnd !== undefined ? corner.arcEnd : a0 + Math.PI / 2;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const ang0 = a0 + (a1 - a0) * t0;
    const ang1 = a0 + (a1 - a0) * t1;
    const o0 = v2.add(p, v2.mul(v2.fromAngle(ang0), radius));
    const o1 = v2.add(p, v2.mul(v2.fromAngle(ang1), radius));
    const i0 = v2.add(p, v2.mul(v2.fromAngle(ang0), radius - 0.24));
    const i1 = v2.add(p, v2.mul(v2.fromAngle(ang1), radius - 0.24));
    mesh.quad(
      [o0[0], o0[1], z], [o1[0], o1[1], z],
      [i1[0], i1[1], z], [i0[0], i0[1], z],
      PALETTE.kerb
    );
    mesh.wall(
      [o0[0], o0[1], zRoad], [o1[0], o1[1], zRoad],
      [o1[0], o1[1], z], [o0[0], o0[1], z],
      PALETTE.kerbShadow
    );
  }
}

function corridorRect(r) {
  const a = r.trimmedA, b = r.trimmedB;
  const dir = v2.norm(v2.sub(b, a));
  const side = v2.perp(dir);
  const hw = r.halfWidth;
  return [
    v2.add(a, v2.mul(side, hw)),
    v2.add(b, v2.mul(side, hw)),
    v2.sub(b, v2.mul(side, hw)),
    v2.sub(a, v2.mul(side, hw)),
  ];
}

function hashChance(p, n) {
  if (p <= 0) return false;
  if (p >= 1) return true;
  const h = Math.abs(Math.sin((n + 1) * 127.1) * 43758.5453) % 1;
  return h < p;
}

/* ========================================================================== */

function summarize(graph, patches, paving, cracks, meshes) {
  const quadTotal = ['road', 'paving', 'kerbs', 'cracks']
    .reduce((s, k) => s + (meshes[k].stats ? meshes[k].stats.quads : 0), 0);
  const triTotal = ['road', 'paving', 'kerbs', 'cracks']
    .reduce((s, k) => s + (meshes[k].stats ? meshes[k].stats.triangles : 0), 0);
  return {
    junctions: patches.length,
    junctionKinds: patches.reduce((m, p) => { m[p.kind] = (m[p.kind] || 0) + 1; return m; }, {}),
    junctionQuads: patches.reduce((s, p) => s + p.quadCount, 0),
    blocks: graph.blocks.length,
    pavingUnits: paving.reduce((s, p) => s + p.pavers.length, 0),
    pavingStyles: Array.from(new Set(paving.map((p) => p.style))),
    cracks: cracks.all.length,
    crackSurfaces: {
      road: cracks.road.length,
      junction: cracks.junction.length,
      paving: cracks.paving.length,
    },
    ramps: patches.length && graph.blocks.length
      ? graph.blocks.reduce((s, b) => s + (b.paving ? b.paving.ramps.length : 0), 0)
      : 0,
    quads: quadTotal,
    triangles: triTotal,
    graph: graph.stats,
  };
}
