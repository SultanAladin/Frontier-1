/**
 * City layout: a grid of streets, blocks split into lots, and one building
 * plan per lot (or a park). Plans are deterministic for a given seed.
 */
import { Rng } from '../core/rng';
import type { Box2, Poly, Pt } from '../core/geom';
import { rectPoly } from '../core/geom';
import type { BuildingPlan, FacadeStyle } from './context';

export interface CityParams {
  seed: number;
  blocksX: number;
  blocksZ: number;
  /** Tallest allowed building (storeys). */
  maxFloors: number;
  /** 0..1, how built-up the city is. */
  density: number;
}

export const STREET_W = 16;
export const BLOCK_W = 64;
export const BLOCK_D = 52;
export const LOT_GAP = 2;
const SIDEWALK = 3;
const SETBACK = 2.5;

export interface Lot {
  box: Box2;
  block: Box2;
  park: boolean;
  plan: BuildingPlan | null;
}

export interface CityLayout {
  params: CityParams;
  extent: Box2;
  /** Horizontal and vertical road rectangles (no overlaps). */
  roads: Box2[];
  /** Intersections (for crosswalks). */
  intersections: Pt[];
  blocks: Box2[];
  lots: Lot[];
  parks: Box2[];
  plans: BuildingPlan[];
}

export function planLayout(p: CityParams): CityLayout {
  const rng = new Rng(p.seed);
  const W = p.blocksX * BLOCK_W + (p.blocksX + 1) * STREET_W;
  const D = p.blocksZ * BLOCK_D + (p.blocksZ + 1) * STREET_W;
  const extent: Box2 = { x0: -W / 2, z0: -D / 2, x1: W / 2, z1: D / 2 };

  const roads: Box2[] = [];
  const intersections: Pt[] = [];
  const zc = (j: number): number => -D / 2 + STREET_W / 2 + j * (BLOCK_D + STREET_W);
  const xc = (i: number): number => -W / 2 + STREET_W / 2 + i * (BLOCK_W + STREET_W);
  for (let j = 0; j <= p.blocksZ; j++) {
    roads.push({ x0: extent.x0, z0: zc(j) - STREET_W / 2, x1: extent.x1, z1: zc(j) + STREET_W / 2 });
  }
  for (let i = 0; i <= p.blocksX; i++) {
    for (let j = 0; j < p.blocksZ; j++) {
      const z0 = zc(j) + STREET_W / 2;
      const z1 = zc(j + 1) - STREET_W / 2;
      roads.push({ x0: xc(i) - STREET_W / 2, z0, x1: xc(i) + STREET_W / 2, z1 });
    }
    for (let j = 0; j <= p.blocksZ; j++) intersections.push([xc(i), zc(j)]);
  }

  const blocks: Box2[] = [];
  const lots: Lot[] = [];
  const parks: Box2[] = [];
  const plans: BuildingPlan[] = [];
  const maxDist = Math.hypot(W, D) / 2;

  for (let i = 0; i < p.blocksX; i++) {
    for (let j = 0; j < p.blocksZ; j++) {
      const bx0 = -W / 2 + STREET_W + i * (BLOCK_W + STREET_W);
      const bz0 = -D / 2 + STREET_W + j * (BLOCK_D + STREET_W);
      const block: Box2 = { x0: bx0, z0: bz0, x1: bx0 + BLOCK_W, z1: bz0 + BLOCK_D };
      blocks.push(block);
      const inner: Box2 = {
        x0: block.x0 + SIDEWALK,
        z0: block.z0 + SIDEWALK,
        x1: block.x1 - SIDEWALK,
        z1: block.z1 - SIDEWALK,
      };
      const lw = (inner.x1 - inner.x0 - LOT_GAP) / 2;
      const ld = (inner.z1 - inner.z0 - LOT_GAP) / 2;
      for (let a = 0; a < 2; a++) {
        for (let b = 0; b < 2; b++) {
          const box: Box2 = {
            x0: inner.x0 + a * (lw + LOT_GAP),
            z0: inner.z0 + b * (ld + LOT_GAP),
            x1: inner.x0 + a * (lw + LOT_GAP) + lw,
            z1: inner.z0 + b * (ld + LOT_GAP) + ld,
          };
          const cx = (box.x0 + box.x1) / 2;
          const cz = (box.z0 + box.z1) / 2;
          const dist = Math.hypot(cx, cz) / maxDist;
          const park = rng.chance(0.12 * (1 - p.density) + 0.04);
          if (park) {
            parks.push(box);
            lots.push({ box, block, park: true, plan: null });
            continue;
          }
          const plan = makePlan(rng, p, box, block, dist, plans.length);
          plans.push(plan);
          lots.push({ box, block, park: false, plan });
        }
      }
    }
  }
  assignStartDays(plans, extent, rng);
  return { params: p, extent, roads, intersections, blocks, lots, parks, plans };
}

function makePlan(rng: Rng, p: CityParams, lot: Box2, block: Box2, dist: number, id: number): BuildingPlan {
  const towerChance = (0.12 + 0.5 * p.density) * (1 - dist * 0.8);
  const kindRoll = rng.next();
  let kind: BuildingPlan['kind'];
  let floors: number;
  if (kindRoll < towerChance && p.maxFloors >= 12) {
    kind = 'tower';
    floors = rng.int(Math.min(14, p.maxFloors), p.maxFloors);
  } else if (kindRoll < 0.8 || p.maxFloors < 6) {
    kind = 'midrise';
    floors = rng.int(4, Math.min(10, p.maxFloors));
  } else {
    kind = 'lowrise';
    floors = rng.int(2, 4);
  }

  // Footprint: rectangle, L or U, set back from the lot.
  const x0 = lot.x0 + SETBACK;
  const x1 = lot.x1 - SETBACK;
  const z0 = lot.z0 + SETBACK;
  const z1 = lot.z1 - SETBACK;
  const w = (x1 - x0) * rng.range(0.7, 1.0);
  const d = (z1 - z0) * rng.range(0.7, 1.0);
  const cx = (x0 + x1) / 2 + rng.range(-1, 1) * ((x1 - x0 - w) / 2);
  const cz = (z0 + z1) / 2 + rng.range(-1, 1) * ((z1 - z0 - d) / 2);
  const fx0 = cx - w / 2;
  const fx1 = cx + w / 2;
  const fz0 = cz - d / 2;
  const fz1 = cz + d / 2;
  const shape = rng.next();
  let footprint: Poly;
  if (shape < 0.5 || kind === 'lowrise') {
    footprint = rectPoly(fx0, fz0, fx1, fz1);
  } else if (shape < 0.8) {
    const cw = w * rng.range(0.3, 0.45);
    const cd = d * rng.range(0.3, 0.45);
    footprint = [
      [fx0, fz0],
      [fx1, fz0],
      [fx1, fz1 - cd],
      [fx1 - cw, fz1 - cd],
      [fx1 - cw, fz1],
      [fx0, fz1],
    ];
  } else {
    const nw = w * rng.range(0.25, 0.35);
    const nd = d * rng.range(0.3, 0.4);
    const xa = cx - nw / 2;
    const xb = cx + nw / 2;
    footprint = [
      [fx0, fz0],
      [fx1, fz0],
      [fx1, fz1],
      [xb, fz1],
      [xb, fz1 - nd],
      [xa, fz1 - nd],
      [xa, fz1],
      [fx0, fz1],
    ];
  }

  // Street front: the block side nearest the building.
  const bcx = (block.x0 + block.x1) / 2;
  const bcz = (block.z0 + block.z1) / 2;
  const ox = (cx - bcx) / (BLOCK_W / 2);
  const oz = (cz - bcz) / (BLOCK_D / 2);
  const front: Pt = Math.abs(ox) > Math.abs(oz) ? [Math.sign(ox) || 1, 0] : [0, Math.sign(oz) || 1];

  const tower = kind === 'tower';
  const basement = floors >= 3;
  const podium = floors >= 10 && rng.chance(0.4) ? rng.int(2, 3) : 0;
  const styleRoll = rng.next();
  let style: FacadeStyle;
  if (kind === 'tower') style = styleRoll < 0.6 ? 'curtain' : styleRoll < 0.8 ? 'ribbon' : 'punch';
  else if (kind === 'midrise') style = styleRoll < 0.5 ? 'punch' : styleRoll < 0.8 ? 'ribbon' : 'curtain';
  else style = 'punch';

  return {
    id,
    footprint,
    front,
    floors,
    style,
    podium,
    basement,
    startDay: 0,
    seed: (p.seed * 2654435761 + id * 40503 + 12345) >>> 0,
    tower,
    antenna: tower && rng.chance(0.6),
    roofGarden: rng.chance(0.15),
    solar: rng.chance(0.35),
    plinth: rng.chance(0.5) ? 'stone' : 'metal',
    kind,
  };
}

/** Buildings near the centre start first, sweeping outwards with a little noise. */
function assignStartDays(plans: BuildingPlan[], extent: Box2, rng: Rng): void {
  const cx = (extent.x0 + extent.x1) / 2;
  const cz = (extent.z0 + extent.z1) / 2;
  const scored = plans.map((pl) => {
    const b = pl.footprint;
    const x = b.reduce((s, p) => s + p[0], 0) / b.length;
    const z = b.reduce((s, p) => s + p[1], 0) / b.length;
    return { pl, d: Math.hypot(x - cx, z - cz) + rng.range(0, 25) };
  });
  scored.sort((a, b) => a.d - b.d);
  const N = Math.max(1, scored.length);
  scored.forEach((s, i) => {
    s.pl.startDay = 35 + (i / N) * 120;
  });
}
