/**
 * Post-nuclear damage model. Damage is decided per building from a seed and
 * an intensity, then applied by the structural and envelope generators:
 *
 *  - truncated towers: upper storeys are gone, columns end in bent rebar stubs
 *  - collapsed slab sections with a tilted slab piece hanging from the floor below
 *  - spalled columns: concrete cover chipped off, exposing the rebar cage
 *  - broken glazing and missing spandrel panels
 *  - rubble and fallen rebar around the base
 *  - soot streaks and base staining (vertex colour, applied model-wide)
 */
import type { Box2, Poly } from '../core/geom';
import { bounds } from '../core/geom';
import { Rng, fbm2 } from '../core/rng';
import type { V3 } from '../core/model';

export interface DamagePlan {
  intensity: number;
  /** Storeys with index >= cutStorey are missing (broken top). */
  cutStorey: number | null;
  /** Slab missing inside `rect` on storey `storey`. */
  collapse: { storey: number; rect: Box2 } | null;
  spallChance: number;
  glassLoss: number;
  spandrelLoss: number;
  rubbleRocks: number;
  rebarDebris: number;
  sootSeed: number;
  sootStrength: number;
}

export interface Box3 {
  min: V3;
  max: V3;
}

export function planBuildingDamage(opts: {
  floors: number;
  footprint: Poly;
  rng: Rng;
  intensity: number;
}): DamagePlan {
  const { floors, footprint, rng } = opts;
  const k = Math.max(0, Math.min(1, opts.intensity));
  const b = bounds(footprint);

  let cutStorey: number | null = null;
  if (floors >= 5 && rng.chance(0.25 + 0.5 * k)) {
    const lost = rng.int(2, Math.max(2, Math.round(floors * (0.25 + 0.35 * k))));
    cutStorey = Math.max(3, floors - lost);
  }
  const generated = cutStorey ?? floors;

  let collapse: DamagePlan['collapse'] = null;
  if (generated >= 4 && rng.chance(0.2 + 0.6 * k)) {
    const storey = rng.int(Math.max(1, Math.floor(generated * 0.35)), generated - 1);
    const w = (b.x1 - b.x0) * rng.range(0.25, 0.5);
    const d = (b.z1 - b.z0) * rng.range(0.25, 0.5);
    const cx = rng.range(b.x0 + w / 2, b.x1 - w / 2);
    const cz = rng.range(b.z0 + d / 2, b.z1 - d / 2);
    collapse = { storey, rect: { x0: cx - w / 2, z0: cz - d / 2, x1: cx + w / 2, z1: cz + d / 2 } };
  }

  return {
    intensity: k,
    cutStorey,
    collapse,
    spallChance: 0.04 + 0.35 * k,
    glassLoss: 0.05 + 0.5 * k,
    spandrelLoss: 0.02 + 0.2 * k,
    rubbleRocks: Math.round(6 + 26 * k),
    rebarDebris: Math.round(2 + 8 * k),
    sootSeed: rng.int(1, 1e6),
    sootStrength: 0.25 + 0.55 * k,
  };
}

/**
 * Soot and staining factor for vertex colour. Darker at the base (splash and
 * ash), with vertical streaks from broken windows higher up.
 */
export function sootFactor(seed: number, strength: number, x: number, y: number, z: number): number {
  const base = 1 - 0.3 * Math.max(0, Math.min(1, (7 - y) / 7));
  const streak = fbm2(x * 0.45 + z * 0.22, y * 0.07, seed, 4);
  const streakDark = Math.pow(Math.max(0, Math.min(1, (streak - 0.42) * 2.4)), 1.4);
  const f = base * (1 - strength * 0.55 * streakDark);
  return Math.max(0.18, Math.min(1, f));
}

/**
 * Subtracts an axis-aligned notch from a box and returns up to six boxes that
 * cover the remainder exactly. Used for spalled concrete.
 */
export function subtractBox(outer: Box3, inner: Box3): Box3[] {
  const ix0 = Math.max(outer.min[0], inner.min[0]);
  const ix1 = Math.min(outer.max[0], inner.max[0]);
  const iy0 = Math.max(outer.min[1], inner.min[1]);
  const iy1 = Math.min(outer.max[1], inner.max[1]);
  const iz0 = Math.max(outer.min[2], inner.min[2]);
  const iz1 = Math.min(outer.max[2], inner.max[2]);
  if (ix0 >= ix1 || iy0 >= iy1 || iz0 >= iz1) return [outer];

  const out: Box3[] = [];
  const o = outer;
  const push = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void => {
    if (x1 - x0 > 1e-6 && y1 - y0 > 1e-6 && z1 - z0 > 1e-6) {
      out.push({ min: [x0, y0, z0], max: [x1, y1, z1] });
    }
  };
  // X slabs take the full height and depth.
  push(o.min[0], o.min[1], o.min[2], ix0, o.max[1], o.max[2]);
  push(ix1, o.min[1], o.min[2], o.max[0], o.max[1], o.max[2]);
  // Y slabs inside the notch's X range.
  push(ix0, o.min[1], o.min[2], ix1, iy0, o.max[2]);
  push(ix0, iy1, o.min[2], ix1, o.max[1], o.max[2]);
  // Z slabs inside the notch's X and Y range.
  push(ix0, iy0, o.min[2], ix1, iy1, iz0);
  push(ix0, iy0, iz1, ix1, iy1, o.max[2]);
  return out;
}

export function damageSummary(plan: DamagePlan | null): string {
  if (!plan) return 'undamaged';
  const parts: string[] = [];
  if (plan.cutStorey !== null) parts.push(`top removed above storey ${plan.cutStorey}`);
  if (plan.collapse) parts.push(`slab collapse on storey ${plan.collapse.storey}`);
  parts.push(`spall ${(plan.spallChance * 100).toFixed(0)}%`);
  return parts.join(', ');
}
