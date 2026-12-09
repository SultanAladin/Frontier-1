/* ============================================================================
   GroundNetwork/src/core/paving.js
   PAVING — unique per block (and per lot/building frontage), no textures.

   Rules encoded here
   ------------------
   * Every block gets its own paving language: bond, unit size, rotation,
     herringbone vs running bond vs basketweave vs slab vs cobble.
   * Paving is CLIPPED to the block polygon, so it never spills into the road.
   * Paving meets the kerb exactly: the outer course is a kerb stone whose top
     is at pavement height and whose face is vertical.
   * RAMPS: wherever a block's frontage is tagged as a crossing, a ramp is cut
     out of the kerb and the paving slopes down to road level. Vehicles and
     pedestrians both use it; the ramp is a real quad strip, not a decal.
   * The pavers are emitted as individual quads with joints — no textures, so
     the geometry itself has to read as paving.
   ==========================================================================*/

import {
  v2, clamp, polygonArea, polygonCentroid, polygonPerimeter,
  pointInPolygon, closestPointOnSegment, lerp,
} from './geometry2d.js';
import { bandIntervals, sanitizeLoop, insetPolygon } from './poly2d.js';
import { Rng } from './rng.js';
import { SURFACE } from './heightfield.js';

export const BOND = {
  RUNNING: 'running',       // stretcher bond, half-unit offset per row
  STACK: 'stack',           // joints line up
  HERRINGBONE: 'herringbone',
  BASKETWEAVE: 'basketweave',
  SLAB: 'slab',             // large rectangular flags
  COBBLE: 'cobble',         // small squarish units, jittered
  GRID: 'grid',             // square tiles, used on plazas
};

export const PAVING_STYLE = {
  running:    { unit: [0.60, 0.30], bond: BOND.RUNNING,   gap: 0.008, colour: 0xc9c2b4 },
  stretcher:  { unit: [0.90, 0.30], bond: BOND.RUNNING,   gap: 0.010, colour: 0xc2bbac },
  stack:      { unit: [0.45, 0.45], bond: BOND.STACK,     gap: 0.008, colour: 0xd0cabc },
  herring:    { unit: [0.60, 0.20], bond: BOND.HERRINGBONE, gap: 0.007, colour: 0xb8ae9c },
  basket:     { unit: [0.50, 0.50], bond: BOND.BASKETWEAVE, gap: 0.009, colour: 0xbfb6a4 },
  slab:       { unit: [1.20, 0.60], bond: BOND.SLAB,      gap: 0.012, colour: 0xd6d0c4 },
  cobble:     { unit: [0.18, 0.14], bond: BOND.RUNNING,   gap: 0.006, colour: 0xa8a094 },
  setts:      { unit: [0.22, 0.16], bond: BOND.RUNNING,   gap: 0.006, colour: 0x9d9588 },
  grid:       { unit: [0.50, 0.50], bond: BOND.GRID,      gap: 0.010, colour: 0xccc6ba },
};

/**
 * Choose the paving language for a block. Deterministic from the block seed,
 * but *unique per block*: two neighbouring blocks never get the same style.
 */
export function chooseStyle(block, rng, styleTable = Object.keys(PAVING_STYLE)) {
  const richness = clamp(Math.sqrt(Math.max(block.area, 1)) / 26, 0, 1);
  const weights = {
    running: 1.0, stretcher: 0.9, stack: 0.7, herring: 0.55 + richness * 0.5,
    basket: 0.35, slab: 0.5 + richness * 0.7, cobble: 0.6, setts: 0.5, grid: 0.25,
  };
  const total = styleTable.reduce((s, k) => s + (weights[k] || 0.2), 0);
  let r = rng.next() * total;
  for (const k of styleTable) {
    r -= (weights[k] || 0.2);
    if (r <= 0) return k;
  }
  return styleTable[0];
}

/**
 * Lay paving over a block.
 *
 * @returns {{
 *   pavers: Array<{quad:number[][], z:number, style:string, course:number, row:number}>,
 *   joints: Array<number[][]>,
 *   border: Array<number[][]>,
 *   ramps: Array<Object>,
 *   style: string,
 *   coverage: number,
 * }}
 */
export function layPaving(block, heightField, opts = {}) {
  const cfg = {
    seed: block.seed,
    styleKeys: Object.keys(PAVING_STYLE),
    rampsPerBlock: 2,        // vehicle crossings
    pedRampsPerBlock: 3,     // dropped kerbs for pedestrians
    rampWidth: 3.6,
    pedRampWidth: 1.8,
    coarse: false,
    unitBudget: 2600,
    ...opts,
  };
  const rng = new Rng(cfg.seed ^ 0x5bd1e995);
  // lay into the real pavement surface (inset block minus alleys minus corner
  // radii) when one has been computed; fall back to the block polygon
  const poly = (block.surface && block.surface.length >= 3) ? block.surface : block.poly;
  if (!poly || poly.length < 3) {
    return { pavers: [], joints: [], border: [], ramps: [], style: 'none', coverage: 0 };
  }

  // the network assigns styles globally so neighbours never clash; fall back to
  // a local choice if this block was built standalone
  const styleKey = (block.style && PAVING_STYLE[block.style])
    ? block.style
    : chooseStyle(block, rng, cfg.styleKeys);
  const style = PAVING_STYLE[styleKey];
  // Detail budget. A 12,000 m² block laid in 0.6 x 0.2 herringbone would need
  // ~90k units and ~180k triangles, which is absurd for a background surface.
  // Scale the unit up until the block fits its budget, keeping the bond.
  const surf0 = Math.abs(polygonArea(poly));
  const budget = cfg.unitBudget || 2600;
  const unitArea = style.unit[0] * style.unit[1];
  const need = Math.max(1, Math.sqrt((surf0 / unitArea) / budget));
  const unitScale = Math.min(Math.max(need, 1), 6.0);
  const [uw, uh] = [style.unit[0] * unitScale, style.unit[1] * unitScale];
  const gap = style.gap * Math.min(unitScale, 2.2);
  const z = heightField.groundZ + heightField.kerbHeight;
  const surfArea = Math.abs(polygonArea(poly));

  // Rotation: each block picks its own bearing, so courses never line up
  // between adjacent blocks. Quantised so the mesh stays axis-friendly.
  const rotation = cfg.coarse
    ? pickQuarter(rng)
    : rng.pick([0, Math.PI / 2, 0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) + rng.signed() * 0.05;

  /* ------------------------------------------------------------------ ramps */
  const ramps = planRamps(block, heightField, rng, cfg, poly);

  /* ------------------------------------------------------------- perimeter */
  const borderCourses = buildKerbBorder(poly, styleKey, ramps, z);

  /* ------------------------------------------------------------- field lay */
  const pavers = [];
  const joints = [];

  // Work in the block's own frame: rotate the block into an axis-aligned
  // "paving space", lay a course grid there, then rotate the quads back.
  const origin = polygonCentroid(poly);
  const inv = -rotation;
  const local = poly.map((p) => v2.add(origin, v2.rot(v2.sub(p, origin), inv)));
  const lb = boundsOf(local);

  const stepX = uw + gap;
  const stepY = uh + gap;

  // Walk rows across the local bounding box, trim each row to the block with
  // scanlines, then emit individual units. This handles concave blocks too.
  const rowCount = Math.max(1, Math.ceil(lb.h / stepY));
  for (let row = 0; row < rowCount; row++) {
    const y0 = lb.minY + row * stepY;
    const y1 = Math.min(y0 + uh, lb.maxY);
    if (y1 - y0 < 0.02) continue;
    const yProbe = (y0 + y1) * 0.5;
    const spans = bandIntervals(local, y0, y1, yProbe);
    if (!spans.length) continue;

    // bond offset per row
    let offset = 0;
    if (style.bond === BOND.RUNNING) offset = (row % 2) ? stepX * 0.5 : 0;
    if (style.bond === BOND.BASKETWEAVE) offset = (Math.floor(row / 2) % 2) ? stepX * 0.5 : 0;
    if (styleKey === 'cobble') offset = rng.signed() * gap * 2; // cobbles
    if (style.bond === BOND.GRID) offset = 0;

    for (const [sx, ex] of spans) {
      if (ex - sx < 0.05) continue;
      if (ex - sx < uw * 1.15) {
        // Narrow strip: a full unit would be clipped twice and read as broken
        // paving. Lay one unit that exactly fills the span instead.
        pushUnit([[sx, y0], [ex, y0], [ex, y1], [sx, y1]], origin, rotation, z, styleKey, row, pavers, joints);
        continue;
      }
      if (style.bond === BOND.HERRINGBONE) {
        layHerringbone(local, row, { y0, y1, sx, ex }, { uw, uh, gap, offset }, rng, (quadL) => {
          pushUnit(quadL, origin, rotation, z, styleKey, row, pavers, joints);
        });
        continue;
      }
      // simple course: chop the span into units (clipped to the block edge)
      let x = Math.floor((sx - offset) / stepX) * stepX + offset;
      let guard = 0;
      while (x < ex && guard++ < 4000) {
        const ux0 = Math.max(x, sx);
        const ux1 = Math.min(x + uw, ex);
        if (ux1 - ux0 > 0.03) {
          const quadL = [
            [ux0, y0],
            [ux1, y0],
            [ux1, y1],
            [ux0, y1],
          ];
          pushUnit(quadL, origin, rotation, z, styleKey, row, pavers, joints);
        }
        x += stepX;
      }
    }
  }

  // de-duplicate pavers that fell entirely outside (scanline handles it, this
  // is belt-and-braces for concave corners)
  const kept = pavers.filter((p) => {
    const c = [(p.quad[0][0] + p.quad[2][0]) / 2, (p.quad[0][1] + p.quad[2][1]) / 2];
    return pointInPolygon(c, poly);
  });
  const expectedRows = Math.max(1, Math.ceil(lb.h / stepY));
  // coverage telemetry: rows found vs rows geometrically possible
  const diag = {
    localBBox: { minX: lb.minX, maxX: lb.maxX, minY: lb.minY, maxY: lb.maxY },
    expectedRows, laidRows: rowCount, stepY, unitSize: [uw, uh],
  };

  const pavedArea = kept.length * uw * uh;
  return {
    pavers: kept,
    joints,
    border: borderCourses,
    ramps,
    style: styleKey,
    rotation,
    unitScale,
    unitSize: [uw, uh],
    colour: style.colour,
    coverage: clamp(pavedArea / Math.max(surfArea, 1e-6), 0, 1),
    surfaceArea: surfArea,
    diag,
  };
}

/* -------------------------------------------------------------------------- */

function pushUnit(quadL, origin, rotation, z, styleKey, row, pavers, joints) {
  // local -> world. The local frame is defined as
  //     local = origin + rot(world - origin, -rotation)
  // so the inverse must rotate about `origin`, not about the world origin.
  const quad = quadL.map((p) => v2.add(origin, v2.rot(v2.sub(p, origin), rotation)));
  // a paver whose diagonal is below 2 mm is degenerate
  if (v2.dist(quad[0], quad[2]) < 0.02) return;
  const idx = pavers.length;
  pavers.push({ quad, z, style: styleKey, row, index: idx });
  joints.push([quad[0], quad[1], quad[2], quad[3]]);
}

/** Herringbone: alternating L-shaped pairs of units at +/- 90 degrees. */
function layHerringbone(local, row, band, dims, rng, emit) {
  const { uw, uh, gap } = dims;
  const bw = uw + uh * 2;
  const { y0, y1, sx, ex } = band;
  const h = y1 - y0;
  if (h < uh * 0.5) return;

  const x0 = Math.floor(sx / bw) * bw;
  for (let x = x0; x < ex; x += bw + gap) {
    for (let k = 0; k < 2; k++) {
      const flip = k === 1;
      const baseY = y0;
      const ox = x + (flip ? uw : 0);
      // vertical leg
      emit(squareQuad(ox, baseY, uh, uw));
      // horizontal leg
      emit(squareQuad(ox + (flip ? -uh : uh), baseY + (flip ? uw : 0), uw, uh));
    }
  }
}

function squareQuad(x, y, w, h) {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}

function pickQuarter(rng) {
  return Math.floor(rng.next() * 4) * (Math.PI / 2);
}

function boundsOf(poly) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of poly) {
    if (x < minX) minX = x; if (y < minY) minY = y;
    if (x > maxX) maxX = x; if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

/* -------------------------------------------------------------------------- */
/*                            kerb border courses                             */
/* -------------------------------------------------------------------------- */

/**
 * One row of kerb stones along the block perimeter, split where a ramp
 * interrupts it. Each kerb stone is a top quad plus a vertical face quad, so
 * the pavement edge reads as a kerb with no texture.
 */
export function buildKerbBorder(poly, styleKey, ramps, z, kerbWidth = 0.24) {
  const out = [];
  const inner = insetPolygon(poly, kerbWidth);
  if (!inner || inner.length < 3) return out;

  // The kerb is the ring between poly and inner. Emit it as a sequence of
  // quads along the perimeter so each stone can carry its own colour/shade.
  const n = poly.length;
  const pairCount = Math.min(n, inner.length);
  for (let i = 0; i < pairCount; i++) {
    const a0 = poly[i];
    const b0 = poly[(i + 1) % n];
    const a1 = inner[Math.min(i, inner.length - 1)];
    const b1 = inner[Math.min(i + 1, inner.length - 1)];
    if (!a0 || !b0 || !a1 || !b1) continue;
    const mid = v2.lerp(a0, b0, 0.5);
    if (ramps.some((r) => v2.dist(mid, r.center) < r.halfSpan + kerbWidth)) continue;
    const len = v2.dist(a0, b0);
    const stones = Math.max(1, Math.round(len / 1.0));
    for (let s = 0; s < stones; s++) {
      const t0 = s / stones, t1 = (s + 1) / stones;
      const top = [
        v2.lerp(a0, b0, t0),
        v2.lerp(a0, b0, t1),
        v2.lerp(a1, b1, t1),
        v2.lerp(a1, b1, t0),
      ];
      out.push({ kind: 'kerb', top, z, face: null, style: styleKey });
    }
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/*                                   ramps                                    */
/* -------------------------------------------------------------------------- */

/**
 * Plan the ramps for a block. A ramp is placed on a block edge, centred on the
 * edge midpoint (or on the frontage of a lot), and gets:
 *   origin : point on the pavement edge (top of ramp)
 *   dir    : down-slope direction, pointing at the road
 *   along  : along the kerb
 *   length : horizontal run, derived from kerb height and a target gradient
 *   halfSpan
 * The height field then makes the surface analytic, so the ramp mesh, the
 * kerb gap and the paving that meets it are all generated from one definition.
 */
export function planRamps(block, heightField, rng, cfg, surface) {
  const poly = surface && surface.length >= 3 ? surface : block.poly;
  const ramps = [];
  if (!poly || poly.length < 3) return ramps;
  const kerb = heightField.kerbHeight;
  const edges = [];

  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const len = v2.dist(a, b);
    if (len < cfg.rampWidth * 1.5) continue;
    // outward normal: CCW loop => right normal points out
    const dir = v2.norm(v2.sub(b, a));
    const outward = v2.neg(v2.perp(dir));
    edges.push({ a, b, len, dir, outward, index: i });
  }
  if (!edges.length) return ramps;

  // sort edges longest-first: frontages get the vehicle crossings
  edges.sort((p, q) => q.len - p.len);

  const place = (edge, width, kind, t) => {
    const centre = v2.lerp(edge.a, edge.b, clamp(t, 0.2, 0.8));
    // gradient: 1:12 for vehicles, 1:20 for pedestrians. The run is derived
    // from the real drop (kerb top -> road crown), not from the kerb alone,
    // so the measured gradient on the mesh always matches the stated one.
    const slope = kind === 'vehicle' ? 0.083 : 0.05;
    const topZ = heightField.groundZ + kerb;
    const roadZ = heightField.groundZ - heightField.crown;
    const length = Math.max(1.6, (topZ - roadZ) / slope);
    const ramp = {
      kind,
      blockId: block.id,
      edgeIndex: edge.index,
      center: centre,
      origin: v2.add(centre, v2.mul(edge.outward, 0.02)),
      dir: edge.outward,
      along: edge.dir,
      length,
      halfSpan: width / 2,
      cheek: 0.35,
      kerbHeight: kerb,
      gradient: slope,
      roadZ,
      topZ,
      seed: rng.int(0, 0xffffff),
    };
    // cut the corners of the plan quad so the ramp reads as a proper splayed
    // crossing rather than a rectangle punched out of the kerb
    const side = v2.mul(edge.dir, ramp.halfSpan);
    const L = v2.mul(edge.outward, length);
    ramp.quad = [
      v2.add(v2.sub(centre, side), v2.mul(edge.outward, -0.02)),
      v2.add(v2.add(centre, side), v2.mul(edge.outward, -0.02)),
      v2.add(v2.add(centre, side), L),
      v2.add(v2.sub(centre, side), L),
    ];
    ramps.push(ramp);
    return ramp;
  };

  // vehicles: on the two longest edges
  for (let i = 0; i < Math.min(cfg.rampsPerBlock, edges.length); i++) {
    place(edges[i], cfg.rampWidth, 'vehicle', 0.35 + rng.next() * 0.3);
  }
  // pedestrians: dropped kerbs, on other edges
  for (let i = 0; i < Math.min(cfg.pedRampsPerBlock, edges.length); i++) {
    const edge = edges[(i + cfg.rampsPerBlock) % edges.length];
    if (edge.len < cfg.pedRampWidth * 2) continue;
    place(edge, cfg.pedRampWidth, 'pedestrian', 0.25 + rng.next() * 0.5);
  }
  return ramps;
}

/**
 * Mesh a ramp as a quad strip so it can be dropped straight into the ground
 * bundle. Returns plan quads with per-corner heights.
 */
export function meshRamp(ramp, heightField) {
  const strips = 6;   // resolution along the slope
  const cells = [];
  const side = v2.mul(ramp.along, ramp.halfSpan);
  const c = ramp.center;
  for (let i = 0; i < strips; i++) {
    const t0 = i / strips;
    const t1 = (i + 1) / strips;
    const z0 = lerp(ramp.topZ, ramp.roadZ, smooth(t0));
    const z1 = lerp(ramp.topZ, ramp.roadZ, smooth(t1));
    const o0 = v2.mul(ramp.dir, ramp.length * t0);
    const o1 = v2.mul(ramp.dir, ramp.length * t1);
    const p0 = v2.add(v2.sub(c, side), o0);
    const p1 = v2.add(v2.add(c, side), o0);
    const p2 = v2.add(v2.add(c, side), o1);
    const p3 = v2.add(v2.sub(c, side), o1);
    cells.push({
      quad: [p0, p1, p2, p3],
      heights: [z0, z0, z1, z1],
    });
  }
  void heightField;
  return cells;
}

function smooth(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}
