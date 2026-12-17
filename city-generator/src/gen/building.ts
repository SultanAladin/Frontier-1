/**
 * Building orchestrator. Builds one building from its plan into the model:
 *  - splits the height into tiers (podium, body, crown) with setbacks
 *  - per storey: slab, columns, beams, core, envelope, interior, MEP
 *  - roof, terraces, roof plant, solar, antenna and garden
 *  - optional post-nuclear damage (truncation, collapse, rubble)
 */
import type { Model } from '../core/model';
import { Rng } from '../core/rng';
import type { Box2, Poly } from '../core/geom';
import { area, boxPoly, bounds, fitRectInside, insideRegion, interiorPole, offsetPoly } from '../core/geom';
import {
  BASEMENT_H,
  CROWN_H,
  GROUND_H,
  PODIUM_H,
  SLAB_T,
  TYPICAL_H,
  type Act,
  type BuildCtx,
  type BuildingPlan,
  type Detail,
  type Tier,
  beginEl,
  detailSpacing,
} from './context';
import { planBuildingDamage, type DamagePlan, damageSummary } from './damage';
import {
  genBasementFrame,
  genBeams,
  genColumns,
  genCore,
  genPilesAndBasement,
  genSlab,
  genSoil,
  slabHoles,
} from './structure';
import { edgeFrames, facadePlane, genStoreyEnvelope } from './envelope';
import { genMEP, genStoreyInterior } from './interior';
import { rockGeometry } from './props';
import { buildBuildingTimeline, type BuildingTimeline } from './timeline';

export interface BuildingReport {
  id: number;
  kind: BuildingPlan['kind'];
  storeys: number;
  generatedStoreys: number;
  damage: string;
  footprintArea: number;
  elementsBefore: number;
  elementsAfter: number;
  timeline: BuildingTimeline;
}

/** Insets a polygon without letting it collapse. Falls back to the original when the inset is too small. */
export function safeInset(poly: Poly, d: number): Poly {
  const a = area(poly);
  for (const dd of [d, d * 0.6, d * 0.3]) {
    const p = offsetPoly(poly, dd);
    if (area(p) > a * 0.35 && area(p) > 30) return p;
  }
  return poly;
}

export function planTiers(plan: BuildingPlan, G: number): Tier[] {
  const F = plan.footprint;
  const tiers: Tier[] = [];
  const crown = G >= 6;
  const hasPodium = plan.podium > 0 && G > plan.podium + 3;
  const podiumEnd = hasPodium ? plan.podium : 0;
  const bodyPoly = hasPodium ? safeInset(F, 3.5) : F;
  if (hasPodium) tiers.push({ g0: 0, g1: podiumEnd, poly: F, kind: 'podium', style: 'punch' });
  const bodyEnd = crown ? G - 1 : G;
  if (bodyEnd > podiumEnd) tiers.push({ g0: podiumEnd, g1: bodyEnd, poly: bodyPoly, kind: 'body', style: plan.style });
  if (crown) tiers.push({ g0: G - 1, g1: G, poly: safeInset(bodyPoly, 3.5), kind: 'crown', style: 'curtain' });
  return tiers;
}

/** Lift and stair core: the largest rectangle that fits inside the top footprint. */
export function planCore(poly: Poly, tower: boolean): { core: Box2; corePoly: Poly } {
  const b = bounds(poly);
  const pole = interiorPole(poly, 1);
  let w = Math.min(tower ? 14 : 9, (b.x1 - b.x0) * 0.42);
  let d = Math.min(tower ? 16 : 11, (b.z1 - b.z0) * 0.42);
  for (let i = 0; i < 10; i++) {
    const r = fitRectInside(poly, pole, w, d, 2.0);
    if (r) return { core: r, corePoly: boxPoly(r) };
    w *= 0.9;
    d *= 0.9;
  }
  const r: Box2 = { x0: pole[0] - 1.5, z0: pole[1] - 1.5, x1: pole[0] + 1.5, z1: pole[1] + 1.5 };
  return { core: r, corePoly: boxPoly(r) };
}

export function generateBuilding(m: Model, plan: BuildingPlan, opts: { damage: number; detail: Detail }): BuildingReport {
  const elementsBefore = m.elementCount;
  const rng = new Rng(plan.seed);
  const dmg: DamagePlan | null =
    opts.damage > 0
      ? planBuildingDamage({ floors: plan.floors, footprint: plan.footprint, rng: rng.fork('damage'), intensity: opts.damage })
      : null;
  const G = dmg?.cutStorey ?? plan.floors;
  const truncated = G < plan.floors;
  const tiers = planTiers(plan, G);
  const topTier = tiers[tiers.length - 1];
  const { core, corePoly } = planCore(topTier.poly, plan.tower);

  // Storey levels: index g+1 holds the finished floor of storey g. Index 0 is the basement floor.
  const levels: number[] = new Array(G + 2).fill(0);
  levels[0] = plan.basement ? -BASEMENT_H : 0;
  levels[1] = 0;
  const tierOf = (g: number): Tier => {
    const t = tiers.find((tt) => g >= tt.g0 && g < tt.g1);
    return t ?? tiers[tiers.length - 1];
  };
  for (let g = 0; g < G; g++) {
    const t = tierOf(g);
    const h = g === 0 ? GROUND_H : t.kind === 'crown' ? CROWN_H : t.kind === 'podium' ? PODIUM_H : TYPICAL_H;
    levels[g + 2] = levels[g + 1] + h;
  }
  const Y = (g: number): number => levels[g + 1];

  const ctx: BuildCtx = {
    m,
    rng,
    plan,
    tl: buildBuildingTimeline(plan.id, plan.startDay, G, plan.basement),
    detail: opts.detail,
    spacing: detailSpacing(opts.detail),
    G,
    tiers,
    core,
    corePoly,
    basement: plan.basement,
    damage: dmg,
    truncated,
    Y,
    tierOf,
  };

  // ------------------------------------------------ site and substructure
  genSoil(ctx);
  genPilesAndBasement(ctx);
  genBasementFrame(ctx);

  // ------------------------------------------------ superstructure
  for (let g = 0; g < G; g++) {
    const t = tierOf(g);
    const floorPoly = g === 0 ? tiers[0].poly : tierOf(g - 1).poly;
    const rebar: Act = ['rebar', g];
    const pour: Act = ['pour', g];

    genSlab(ctx, floorPoly, slabHoles(ctx, g), Y(g), rebar, pour, dmg?.collapse?.storey === g);
    genColumns(ctx, g, t.poly, rebar, pour);
    if (!(truncated && g === G - 1)) genBeams(ctx, g, t.poly, rebar, pour);
    genCore(ctx, g, rebar, pour);
    genStoreyEnvelope(ctx, g, t);
    genStoreyInterior(ctx, g, t);
    genMEP(ctx, g, t);
    terraceAt(ctx, g);
  }

  if (!truncated) {
    genRoof(ctx);
  } else {
    stubsAtBrokenTop(ctx);
  }

  if (dmg) {
    collapsedFragment(ctx, dmg);
    rubble(ctx, dmg);
  }

  const report: BuildingReport = {
    timeline: ctx.tl,
    id: plan.id,
    kind: plan.kind,
    storeys: plan.floors,
    generatedStoreys: G,
    damage: damageSummary(dmg),
    footprintArea: area(plan.footprint),
    elementsBefore,
    elementsAfter: m.elementCount,
  };
  return report;
}

/** A terrace where a tier steps back: membrane on the exposed slab and a low parapet around the lower tier. */
function terraceAt(ctx: BuildCtx, g: number): void {
  if (g === 0 || g >= ctx.G) return;
  const lower = ctx.tierOf(g - 1);
  const upper = ctx.tierOf(g);
  if (lower === upper) return;
  const m = ctx.m;
  const y = ctx.Y(g);
  const act: Act = ['facade', g];
  beginEl(ctx, 'membrane', `Terrace membrane (storey ${g})`, act, 0.95);
  m.prism('membrane', lower.poly, [upper.poly], y + 0.004, y + 0.03);
  parapet(ctx, lower.poly, y, 1.0, act);
}

/** Parapet wall around an outline, with a metal coping. */
function parapet(ctx: BuildCtx, poly: Poly, y: number, h: number, act: Act): void {
  const m = ctx.m;
  const plane = poly;
  const edges = edgeFrames(plane);
  beginEl(ctx, 'parapet', 'Parapet wall', act, 0.97);
  for (const e of edges) {
    const mx = e.mid[0] - e.n[0] * 0.15;
    const mz = e.mid[1] - e.n[2] * 0.15;
    m.obox('concrete', [mx, y + h / 2, mz], e.t, [0, 1, 0], e.n, e.len / 2 + 0.15, h / 2, 0.15);
  }
  beginEl(ctx, 'parapet', 'Parapet coping', act, 0.99);
  for (const e of edges) {
    const mx = e.mid[0] - e.n[0] * 0.15;
    const mz = e.mid[1] - e.n[2] * 0.15;
    m.obox('alu_light', [mx, y + h + 0.02, mz], e.t, [0, 1, 0], e.n, e.len / 2 + 0.2, 0.02, 0.2);
  }
}

/** Roof slab, waterproofing, parapet and roof plant. */
function genRoof(ctx: BuildCtx): void {
  const m = ctx.m;
  const rng = ctx.rng;
  const G = ctx.G;
  const top = ctx.Y(G);
  const poly = ctx.tierOf(G - 1).poly;
  const act: Act = ['roof', G - 1];
  genSlab(ctx, poly, [], top, act, act);

  beginEl(ctx, 'membrane', 'Roof waterproofing membrane', act, 0.6);
  m.prism('membrane', poly, [], top + 0.004, top + 0.03);
  parapet(ctx, poly, top, 1.1, act);

  const plane = facadePlane(poly);
  const b = bounds(plane);
  const count = ctx.plan.tower ? rng.int(3, 5) : rng.int(2, 3);
  let placed = 0;
  for (let attempt = 0; attempt < 60 && placed < count; attempt++) {
    const x = rng.range(b.x0 + 3, b.x1 - 3);
    const z = rng.range(b.z0 + 3, b.z1 - 3);
    if (!insideRegion(x, z, [plane])) continue;
    if (x > ctx.core.x0 - 2 && x < ctx.core.x1 + 2 && z > ctx.core.z0 - 2 && z < ctx.core.z1 + 2) continue;
    placed++;
    beginEl(ctx, 'roof_plant', 'Air-handling unit', act, 0.7 + placed * 0.03);
    m.instBox('metal_panel', [x, top + 1.0, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], 1.8, 1.0, 1.2);
    beginEl(ctx, 'roof_plant', 'AHU louvre', act, 0.75 + placed * 0.03);
    m.instQuad('alu', [x + 1.81, top + 1.0, z], [0, 0, -1], [0, 1, 0], 2.2, 1.4);
  }

  if (ctx.plan.solar) {
    beginEl(ctx, 'solar', 'Rooftop PV array', act, 0.9);
    const tilt = 0.26;
    const row = Math.max(3, Math.round((b.x1 - b.x0 - 8) / 2.2));
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < row; i++) {
        const x = b.x0 + 4 + i * 2.2;
        const z = (b.z0 + b.z1) / 2 + (r === 0 ? -1.4 : 1.4);
        if (!insideRegion(x, z, [plane])) continue;
        const u: [number, number, number] = [0, Math.cos(tilt), Math.sin(tilt)];
        m.instQuad('solar', [x, top + 0.7, z], [1, 0, 0], u, 2.0, 1.1);
      }
    }
  }

  if (ctx.plan.roofGarden) {
    const inset = offsetPoly(poly, 3.2);
    beginEl(ctx, 'garden', 'Roof garden substrate', act, 0.92);
    m.prism('grass', inset, [], top + 0.03, top + 0.25);
  }

  if (ctx.plan.tower || ctx.plan.antenna) {
    beginEl(ctx, 'antenna', 'Roof mast', act, 0.99);
    const pole = interiorPole(plane, 2);
    m.tube('steel', [pole[0], top, pole[1]], [pole[0], top + 9, pole[1]], 0.14, 8, true);
    m.tube('steel', [pole[0], top + 5, pole[1]], [pole[0] + 1.2, top + 5, pole[1]], 0.05, 6, true);
  }
}

/** Rebar stubs and jagged slab edges on a truncated top storey. */
function stubsAtBrokenTop(ctx: BuildCtx): void {
  const m = ctx.m;
  const rng = ctx.rng;
  const g = ctx.G - 1;
  const act: Act = ['pour', g];
  beginEl(ctx, 'damage_stub', 'Broken top: exposed rebar stubs', act, 0.9, true);
  // Scatter a few bent rebar stubs along the broken top.
  const plane = facadePlane(ctx.tierOf(g).poly);
  const edges = edgeFrames(plane);
  for (const e of edges) {
    const n = Math.max(1, Math.round(e.len / 4));
    for (let i = 0; i < n; i++) {
      const s = ((i + rng.next()) / n) * e.len;
      const x = e.a[0] + ((e.b[0] - e.a[0]) * s) / e.len;
      const z = e.a[1] + ((e.b[1] - e.a[1]) * s) / e.len;
      const top = ctx.Y(g + 1) - SLAB_T;
      const L = rng.range(0.8, 2.2);
      m.bar('rebar', [x, top - 0.6, z], [x + rng.range(-0.4, 0.4), top + L, z + rng.range(-0.4, 0.4)], 0.025, [0.72, 0.52, 0.38]);
    }
  }
}

/** A slab piece that has fallen and hangs at an angle from the collapsed floor. */
function collapsedFragment(ctx: BuildCtx, dmg: DamagePlan): void {
  if (!dmg.collapse) return;
  const m = ctx.m;
  const rng = ctx.rng;
  const r = dmg.collapse.rect;
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.z0 + r.z1) / 2;
  const w = (r.x1 - r.x0) * 0.9;
  const d = (r.z1 - r.z0) * 0.8;
  const a = rng.range(0.3, 0.5);
  const y = ctx.Y(dmg.collapse.storey) - 1.6;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const act: Act = ['pour', dmg.collapse.storey];
  beginEl(ctx, 'damage_fragment', 'Fallen slab fragment (rebar exposed)', act, 0.99, true);
  // Tilted about Z: the slab sags and rests on the floor below.
  m.obox('concrete', [cx, y, cz], [ca, sa, 0], [-sa, ca, 0], [0, 0, 1], w / 2, 0.15, d / 2);
  // Bent rebar protruding from the broken edge.
  for (let i = 0; i < 6; i++) {
    const x0 = cx - w / 2 + (i / 5) * w;
    m.bar('rebar', [x0, y + 0.05, cz + d / 2], [x0 + rng.range(-0.6, 0.6), y + rng.range(0.4, 1.0), cz + d / 2 + rng.range(0.5, 1.2)], 0.02, [0.7, 0.5, 0.35]);
  }
}

/** Rubble and fallen rebar around the footprint, on the ground. */
function rubble(ctx: BuildCtx, dmg: DamagePlan): void {
  const m = ctx.m;
  const rng = ctx.rng;
  const act: Act = ['finishes', 0];
  const plane = facadePlane(ctx.tiers[0].poly);
  const b = bounds(ctx.tiers[0].poly);
  beginEl(ctx, 'rubble', 'Rubble pile', act, 0.99, true);
  for (let i = 0; i < dmg.rubbleRocks; i++) {
    const x = rng.range(b.x0 - 6, b.x1 + 6);
    const z = rng.range(b.z0 - 6, b.z1 + 6);
    if (insideRegion(x, z, [plane])) continue;
    const r = rng.range(0.25, 1.1);
    const geo = rockGeometry(rng, r);
    m.mesh('rubble', geo.pos, geo.idx, {
      x: [1, 0, 0],
      y: [0, 1, 0],
      z: [0, 0, 1],
      t: [x, r * 0.35, z],
    });
  }
  for (let i = 0; i < dmg.rebarDebris; i++) {
    const x = rng.range(b.x0 - 4, b.x1 + 4);
    const z = rng.range(b.z0 - 4, b.z1 + 4);
    if (insideRegion(x, z, [plane])) continue;
    const a = rng.range(0, Math.PI * 2);
    m.bar('rebar', [x, 0.1, z], [x + Math.cos(a) * 2.2, 0.25, z + Math.sin(a) * 2.2], 0.028, [0.68, 0.45, 0.3]);
  }
}

