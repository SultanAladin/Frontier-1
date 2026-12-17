/**
 * Interior fit-out and building services:
 *  - lobby: terrazzo floor, double-height ceiling, pendant lights, reception desk
 *  - typical floors: carpet, suspended ceilings, desk clusters
 *  - MEP: vertical risers in the core (water, drainage, sprinkler, power),
 *    horizontal sprinkler and water mains, power tray and HVAC duct on the ceiling
 */
import { BEAM_D, SLAB_T, type Act, type BuildCtx, type Tier, beginEl } from './context';
import type { Poly } from '../core/geom';
import { bounds, distanceToBoundary, insideRegion, scanIntervals } from '../core/geom';
import { edgeFrames, facadePlane } from './envelope';

const LOBBY_CEILING = 4.1;

export function genStoreyInterior(ctx: BuildCtx, g: number, tier: Tier): void {
  const m = ctx.m;
  const rng = ctx.rng;
  const plane = facadePlane(tier.poly);
  const holes: Poly[] = [ctx.corePoly];
  const floorY = ctx.Y(g);
  const ceilY = ctx.Y(g + 1) - SLAB_T - BEAM_D - 0.08;

  if (g === 0) {
    genLobby(ctx, tier, plane);
    return;
  }

  const act: Act = ['interior', g];
  beginEl(ctx, 'carpet', `Floor finish storey ${g}`, act, 0.2);
  m.prism('carpet', plane, holes, floorY + 0.004, floorY + 0.02);

  beginEl(ctx, 'ceiling', `Suspended ceiling storey ${g}`, act, 0.5);
  m.prism('ceiling', plane, holes, ceilY - 0.04, ceilY);

  if (tier.kind === 'crown') return;
  const b = bounds(plane);
  const area = (b.x1 - b.x0) * (b.z1 - b.z0);
  const count = Math.max(4, Math.min(24, Math.round(area / 45)));
  let placed = 0;
  for (let attempt = 0; attempt < count * 8 && placed < count; attempt++) {
    const x = rng.range(b.x0 + 1.5, b.x1 - 1.5);
    const z = rng.range(b.z0 + 1.5, b.z1 - 1.5);
    if (!insideRegion(x, z, [plane])) continue;
    if (x > ctx.core.x0 - 1.5 && x < ctx.core.x1 + 1.5 && z > ctx.core.z0 - 1.5 && z < ctx.core.z1 + 1.5) continue;
    if (distanceToBoundary(x, z, plane) < 2.2) continue;
    const ang = rng.chance(0.5) ? 0 : Math.PI / 2;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    beginEl(ctx, 'desk', `Workstation storey ${g}`, act, 0.7 + (placed / count) * 0.25);
    m.instBox('desk', [x, floorY + 0.38, z], [c, 0, s], [0, 1, 0], [-s, 0, c], 0.8, 0.38, 0.4, [0.92, 0.9, 0.86]);
    placed++;
  }
}

/** Lobby: terrazzo floor, double ceiling, lights, reception desk and wall panel. */
function genLobby(ctx: BuildCtx, tier: Tier, plane: Poly): void {
  const m = ctx.m;
  const rng = ctx.rng;
  const y0 = ctx.Y(0);
  const act: Act = ['finishes', 0];
  beginEl(ctx, 'terrazzo', 'Lobby terrazzo floor', act, 0.1);
  m.prism('terrazzo', plane, [ctx.corePoly], y0 + 0.004, y0 + 0.03);

  beginEl(ctx, 'ceiling', 'Lobby ceiling', act, 0.4);
  m.prism('ceiling', plane, [ctx.corePoly], y0 + LOBBY_CEILING - 0.05, y0 + LOBBY_CEILING);

  const b = bounds(plane);
  const nx = Math.max(2, Math.round((b.x1 - b.x0) / 5));
  const nz = Math.max(2, Math.round((b.z1 - b.z0) / 5));
  let lit = 0;
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const x = b.x0 + ((i + 0.5) * (b.x1 - b.x0)) / nx;
      const z = b.z0 + ((j + 0.5) * (b.z1 - b.z0)) / nz;
      if (!insideRegion(x, z, [plane])) continue;
      if (x > ctx.core.x0 - 1 && x < ctx.core.x1 + 1 && z > ctx.core.z0 - 1 && z < ctx.core.z1 + 1) continue;
      beginEl(ctx, 'light', 'Pendant light', act, 0.5 + (lit % 10) * 0.03);
      m.instBox('light_emit', [x, y0 + LOBBY_CEILING - 0.1, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.6, 0.04, 0.6);
      lit++;
    }
  }

  // Reception desk, set back from the front glazing.
  const frames = edgeFrames(plane);
  const front = frames
    .map((e) => ({ e, d: e.n[0] * ctx.plan.front[0] + e.n[2] * ctx.plan.front[1] }))
    .sort((p, q) => q.d - p.d)[0];
  if (front && front.d > 0.5) {
    const e = front.e;
    const cx = e.mid[0] - e.n[0] * 6.5;
    const cz = e.mid[1] - e.n[2] * 6.5;
    beginEl(ctx, 'reception', 'Reception desk', act, 0.7);
    m.obox('timber', [cx, y0 + 0.55, cz], e.t, [0, 1, 0], e.n, 3.2, 0.5, 0.6);
    m.obox('stone', [cx, y0 + 1.08, cz], e.t, [0, 1, 0], e.n, 3.25, 0.04, 0.65);
    // Feature panel wall behind the desk.
    beginEl(ctx, 'feature_wall', 'Lobby feature wall', act, 0.8);
    m.instBox('timber', [cx - e.n[0] * 1.2, y0 + 1.9, cz - e.n[2] * 1.2], e.t, [0, 1, 0], e.n, 4.5, 1.6, 0.08, [0.9, 0.82, 0.72]);
  }
  void tier;
  void rng;
}

/** Vertical risers in the core and horizontal services at ceiling level. */
export function genMEP(ctx: BuildCtx, g: number, tier: Tier): void {
  const m = ctx.m;
  const c = ctx.core;
  const y0 = ctx.Y(g);
  const yTop = ctx.Y(g + 1) - SLAB_T - 0.1;
  const act: Act = ['mep', g];

  const corners: Array<[number, number]> = [
    [c.x0 + 0.6, c.z0 + 0.6],
    [c.x1 - 0.6, c.z0 + 0.6],
    [c.x1 - 0.6, c.z1 - 0.6],
    [c.x0 + 0.6, c.z1 - 0.6],
  ];
  const risers: Array<{ label: string; ch: string; r: number }> = [
    { label: 'Domestic water riser', ch: 'pipe_water', r: 0.045 },
    { label: 'Drainage stack', ch: 'pipe_drain', r: 0.09 },
    { label: 'Sprinkler riser', ch: 'pipe_fire', r: 0.04 },
    { label: 'Electrical riser', ch: 'pipe_power', r: 0.07 },
  ];
  risers.forEach((rs, i) => {
    const [x, z] = corners[i];
    beginEl(ctx, 'pipe', `${rs.label} (storey ${g})`, act, 0.05 + i * 0.12);
    m.tube(rs.ch, [x, y0, z], [x, yTop, z], rs.r, 12, false);
  });

  // Horizontal mains at ceiling level, running across the plate outside the core.
  const plane = facadePlane(tier.poly);
  const cy = yTop - 0.2;
  const mains: Array<{ z: number; ch: string; r: number; label: string }> = [
    { z: c.z0 - 1.6, ch: 'pipe_fire', r: 0.05, label: 'Sprinkler main' },
    { z: c.z1 + 1.6, ch: 'pipe_water', r: 0.04, label: 'Water main' },
  ];
  for (const mn of mains) {
    for (const [x0, x1] of scanIntervals([plane], 'z', mn.z)) {
      if (x1 - x0 < 2) continue;
      beginEl(ctx, 'pipe', `${mn.label} (storey ${g})`, act, 0.45 + (mn.z > c.z1 ? 0.1 : 0));
      m.tube(mn.ch, [x0 + 0.3, cy, mn.z], [x1 - 0.3, cy, mn.z], mn.r, 10, false);
    }
  }
  // Power tray and HVAC duct on the east side of the core.
  const xd = c.x1 + 2.4;
  for (const [z0, z1] of scanIntervals([plane], 'x', xd)) {
    if (z1 - z0 < 2) continue;
    beginEl(ctx, 'duct', `HVAC supply duct (storey ${g})`, act, 0.7);
    m.box('duct', [xd - 0.35, cy - 0.5, z0 + 0.3], [xd + 0.35, cy, z1 - 0.3]);
    beginEl(ctx, 'pipe', `Power conduit tray (storey ${g})`, act, 0.8);
    m.tube('pipe_power', [xd + 0.7, cy - 0.1, z0 + 0.4], [xd + 0.7, cy - 0.1, z1 - 0.4], 0.05, 8, false);
  }
}
