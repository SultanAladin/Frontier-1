/**
 * Structural frame: piles, basement, slabs with two-way rebar mesh, columns
 * with rebar cages and ties, beams with cages, core walls and stairs.
 *
 * Each concrete member is an element with two activities: its rebar cage is
 * placed (rebar activity) before the member is poured (pour activity). The
 * renderer shows the cage during construction and the concrete afterwards.
 */
import { BEAM_D, BEAM_W, COVER, PILE_LEN, PILE_R, SLAB_T, type Act, type BuildCtx, beginEl } from './context';
import type { Box2, Poly, Pt } from '../core/geom';
import { bounds, insideRegion, offsetPoly, scanIntervals, distanceToBoundary } from '../core/geom';
import { subtractBox, type Box3 } from './damage';

const BAR_TIE = 0.012;
const BAR_MAIN = 0.032;
const BAR_SLAB = 0.016;
const BAR_BEAM = 0.025;
const BAR_WALL = 0.016;
export const SPAN = 7.5;

export interface GridNodes {
  perimeter: Pt[];
  interior: Pt[];
  sx: number;
  sz: number;
}

/**
 * Column grid for a footprint. Perimeter columns sit on the inset outline;
 * interior columns form a regular grid kept clear of the core.
 */
export function gridNodes(poly: Poly, core: Box2, span = SPAN): GridNodes {
  const inner = offsetPoly(poly, 0.75);
  const b = bounds(inner);
  const W = b.x1 - b.x0;
  const D = b.z1 - b.z0;
  const nx = Math.max(2, Math.round(W / span));
  const nz = Math.max(2, Math.round(D / span));
  const sx = W / nx;
  const sz = D / nz;
  const grow = 1.2;
  const inCore = (p: Pt): boolean =>
    p[0] > core.x0 - grow && p[0] < core.x1 + grow && p[1] > core.z0 - grow && p[1] < core.z1 + grow;

  const perimeter: Pt[] = [];
  const n = inner.length;
  for (let e = 0; e < n; e++) {
    const a = inner[e];
    const c = inner[(e + 1) % n];
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const m = Math.max(1, Math.round(L / span));
    for (let i = 0; i < m; i++) {
      const t = i / m;
      const p: Pt = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
      if (!inCore(p)) perimeter.push(p);
    }
  }
  const interior: Pt[] = [];
  for (let i = 1; i < nx; i++) {
    for (let j = 1; j < nz; j++) {
      const p: Pt = [b.x0 + i * sx, b.z0 + j * sz];
      if (!insideRegion(p[0], p[1], [inner])) continue;
      if (distanceToBoundary(p[0], p[1], inner) < 2.4) continue;
      if (inCore(p)) continue;
      interior.push(p);
    }
  }
  return { perimeter, interior, sx, sz };
}

/** Installation sweep runs diagonally across the footprint. */
function sweep(nodes: Pt[]): Pt[] {
  return nodes.slice().sort((p, q) => p[0] + p[1] - (q[0] + q[1]) || p[0] - q[0]);
}

export function columnSize(kind: string): number {
  if (kind === 'crown') return 0.6;
  if (kind === 'podium') return 0.9;
  if (kind === 'basement') return 1.0;
  return 0.8;
}

/** Four corner bars plus rectangular ties around a square column section. */
function columnCage(ctx: BuildCtx, cx: number, cz: number, size: number, y0: number, y1: number, stub = 0): void {
  const m = ctx.m;
  const cc = size / 2 - COVER - BAR_TIE;
  const corners: Pt[] = [
    [cx - cc, cz - cc],
    [cx + cc, cz - cc],
    [cx + cc, cz + cc],
    [cx - cc, cz + cc],
  ];
  for (const [x, z] of corners) {
    m.bar('rebar', [x, y0 + 0.1, z], [x, y1 - 0.1 + stub, z], BAR_MAIN);
  }
  const tieSp = 0.6 * ctx.spacing;
  for (let y = y0 + 0.15; y <= y1 - 0.15; y += tieSp) {
    for (let k = 0; k < 4; k++) {
      const a = corners[k];
      const b = corners[(k + 1) % 4];
      m.bar('rebar', [a[0], y, a[1]], [b[0], y, b[1]], BAR_TIE);
    }
  }
}

/** Soil block under the footprint. Removed when excavation finishes (open pit). */
export function genSoil(ctx: BuildCtx): void {
  beginEl(ctx, 'soil', 'Undisturbed ground (removed by excavation)', ['excavation', -1], 1);
  ctx.m.prism('soil', ctx.tiers[0].poly, [], -(ctx.basement ? 12 : 3), 0);
}

/** Bored piles under the basement grid, then retaining walls and the basement floor slab. */
export function genPilesAndBasement(ctx: BuildCtx): void {
  if (!ctx.basement) return;
  const m = ctx.m;
  const f0 = ctx.tiers[0].poly;
  const floorBot = ctx.Y(-1) - SLAB_T; // underside of basement slab
  const { perimeter, interior } = gridNodes(f0, ctx.core);
  const nodes = sweep([...perimeter, ...interior]);
  const N = Math.max(1, nodes.length);

  nodes.forEach((p, i) => {
    const frac = i / N;
    beginEl(ctx, 'pile_cage', `Pile P${i} rebar cage`, ['piling', -1], frac * 0.5);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const r = PILE_R - 0.1;
      const x = p[0] + Math.cos(a) * r;
      const z = p[1] + Math.sin(a) * r;
      m.bar('rebar', [x, floorBot - 0.9 - PILE_LEN, z], [x, floorBot - 0.9, z], BAR_MAIN);
    }
    beginEl(ctx, 'pile', `Bored pile P${i}`, ['piling', -1], 0.5 + frac * 0.5);
    m.tube('concrete', [p[0], floorBot - 0.9, p[1]], [p[0], floorBot - 0.9 - PILE_LEN, p[1]], PILE_R, 14, true);
    beginEl(ctx, 'pile_cap', `Pile cap PC${i}`, ['basement', -1], 0.6 * frac);
    m.box('concrete', [p[0] - 0.9, floorBot - 0.9, p[1] - 0.9], [p[0] + 0.9, floorBot, p[1] + 0.9]);
  });

  // Retaining walls on the footprint perimeter, from the pile caps up to the ground slab.
  const wallPoly = offsetPoly(f0, 0.25);
  const wn = wallPoly.length;
  for (let e = 0; e < wn; e++) {
    const a = wallPoly[e];
    const c = wallPoly[(e + 1) % wn];
    wallSegment(ctx, a, c, 0.5, floorBot, ctx.Y(0) - SLAB_T, ['basement', -1], ['basement', -1], e / wn * 0.6, 'Basement retaining wall', 0.5, 0.9);
  }

  // Basement floor slab over the footprint, with the lift core open.
  genSlab(ctx, f0, [ctx.corePoly], ctx.Y(-1), ['basement', -1], ['basement', -1]);
}

/**
 * Two-way rebar mesh inside a slab. `regions` use even-odd semantics, so the
 * holes (lift core, collapse openings) are excluded automatically.
 */
export function slabRebar(ctx: BuildCtx, regions: Poly[], y0: number, y1: number, sp: number): void {
  const m = ctx.m;
  const b = bounds(regions[0]);
  for (let z = b.z0 + 0.15; z <= b.z1 - 0.15; z += sp) {
    for (const [x0, x1] of scanIntervals(regions, 'z', z)) {
      if (x1 - x0 < 0.3) continue;
      m.bar('rebar', [x0 + 0.1, y0 + 0.05, z], [x1 - 0.1, y0 + 0.05, z], BAR_SLAB);
      m.bar('rebar', [x0 + 0.1, y1 - 0.08, z], [x1 - 0.1, y1 - 0.08, z], BAR_SLAB);
    }
  }
  for (let x = b.x0 + 0.15; x <= b.x1 - 0.15; x += sp) {
    for (const [z0, z1] of scanIntervals(regions, 'x', x)) {
      if (z1 - z0 < 0.3) continue;
      m.bar('rebar', [x, y0 + 0.1, z0 + 0.1], [x, y0 + 0.1, z1 - 0.1], BAR_SLAB);
      m.bar('rebar', [x, y1 - 0.05, z0 + 0.1], [x, y1 - 0.05, z1 - 0.1], BAR_SLAB);
    }
  }
}

/** Concrete slab whose top surface is at y1. */
export function genSlab(ctx: BuildCtx, poly: Poly, holes: Poly[], y1: number, rebarAct: Act, pourAct: Act, exposed = false): void {
  const m = ctx.m;
  const y0 = y1 - SLAB_T;
  beginEl(ctx, 'slab_rebar', `Slab mesh (level ${pourAct[1]})`, rebarAct, 0.5, exposed);
  slabRebar(ctx, [poly, ...holes], y0, y1, 0.5 * ctx.spacing);
  beginEl(ctx, 'slab', `Floor slab (level ${pourAct[1]})`, pourAct, 0.9, exposed);
  m.prism('concrete', poly, holes, y0, y1);
}

/** Concrete wall between a and b with a rebar cage on both faces. */
export function wallSegment(
  ctx: BuildCtx,
  a: Pt,
  b: Pt,
  thick: number,
  y0: number,
  y1: number,
  rebarAct: Act,
  pourAct: Act,
  frac: number,
  label: string,
  vSp: number,
  hSp: number,
  exposed = false,
): void {
  const m = ctx.m;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (L < 0.2) return;
  const tx = (b[0] - a[0]) / L;
  const tz = (b[1] - a[1]) / L;
  const nx = -tz;
  const nz = tx;
  const offs = thick / 2 - COVER - BAR_WALL;
  beginEl(ctx, 'wall_rebar', `${label} rebar`, rebarAct, frac, exposed);
  for (let s = 0.15; s <= L - 0.15; s += vSp * ctx.spacing) {
    for (const side of [-1, 1]) {
      const px = a[0] + tx * s + nx * offs * side;
      const pz = a[1] + tz * s + nz * offs * side;
      m.bar('rebar', [px, y0 + 0.1, pz], [px, y1 - 0.1, pz], BAR_WALL);
    }
  }
  for (let y = y0 + 0.3; y <= y1 - 0.3; y += hSp * ctx.spacing) {
    for (const side of [-1, 1]) {
      const ox = nx * offs * side;
      const oz = nz * offs * side;
      m.bar('rebar', [a[0] + tx * 0.1 + ox, y, a[1] + tz * 0.1 + oz], [b[0] - tx * 0.1 + ox, y, b[1] - tz * 0.1 + oz], BAR_WALL);
    }
  }
  beginEl(ctx, 'wall', label, pourAct, frac, exposed);
  const cx = (a[0] + b[0]) / 2;
  const cz = (a[1] + b[1]) / 2;
  m.obox('concrete', [cx, (y0 + y1) / 2, cz], [tx, 0, tz], [0, 1, 0], [nx, 0, nz], L / 2 + thick / 2, (y1 - y0) / 2, thick / 2);
}

/** Basement columns and beams (storey -1). */
export function genBasementFrame(ctx: BuildCtx): void {
  if (!ctx.basement) return;
  genColumns(ctx, -1, ctx.tiers[0].poly, ['basement', -1], ['basement', -1]);
  genBeams(ctx, -1, ctx.tiers[0].poly, ['basement', -1], ['basement', -1]);
}

/** Columns for storey g: from its floor level up to the underside of the beams. */
export function genColumns(ctx: BuildCtx, g: number, poly: Poly, rebarAct: Act, pourAct: Act): void {
  const m = ctx.m;
  const tier = ctx.tierOf(g);
  const bottom = ctx.Y(g);
  const beamSoffit = ctx.Y(g + 1) - SLAB_T - BEAM_D;
  const { perimeter, interior } = gridNodes(poly, ctx.core);
  const nodes = sweep([...perimeter, ...interior]);
  const N = Math.max(1, nodes.length);
  const size = columnSize(g === -1 ? 'basement' : tier.kind);
  const rng = ctx.rng;
  const truncatedTop = ctx.truncated && g === ctx.G - 1;

  nodes.forEach((p, i) => {
    const frac = i / N;
    const spall = ctx.damage !== null && g >= 0 && rng.chance(ctx.damage.spallChance);
    const topCut = truncatedTop ? beamSoffit - rng.range(0.1, 1.2) : beamSoffit;
    const stub = truncatedTop ? rng.range(0.9, 2.4) : 0;
    const exposed = spall || truncatedTop;

    beginEl(ctx, 'column_rebar', `Column ${g}.${i} rebar cage`, rebarAct, frac * 0.6, exposed);
    columnCage(ctx, p[0], p[1], size, bottom, topCut, stub);

    beginEl(ctx, 'column', `Column ${g}.${i}`, pourAct, 0.4 + frac * 0.5, exposed);
    const box: Box3 = {
      min: [p[0] - size / 2, bottom, p[1] - size / 2],
      max: [p[0] + size / 2, topCut, p[1] + size / 2],
    };
    if (spall) {
      // A chipped corner: the notch removes concrete cover and exposes the cage.
      const sx = rng.chance(0.5) ? 1 : -1;
      const sz = rng.chance(0.5) ? 1 : -1;
      const depth = rng.range(0.07, 0.14);
      const h = rng.range(0.6, 1.6);
      const yA = rng.range(bottom + 0.2, Math.max(bottom + 0.3, topCut - h - 0.2));
      const notch: Box3 = {
        min: [
          sx > 0 ? p[0] + size / 2 - depth : p[0] - size / 2 - 1,
          yA,
          sz > 0 ? p[1] + size / 2 - depth : p[1] - size / 2 - 1,
        ],
        max: [
          sx > 0 ? p[0] + size / 2 + 1 : p[0] - size / 2 + depth,
          yA + h,
          sz > 0 ? p[1] + size / 2 + 1 : p[1] - size / 2 + depth,
        ],
      };
      for (const b of subtractBox(box, notch)) m.box('concrete', b.min, b.max);
    } else {
      m.box('concrete', box.min, box.max);
    }
  });
}

/** Beams under slab g+1 along the grid lines of storey g. */
export function genBeams(ctx: BuildCtx, g: number, poly: Poly, rebarAct: Act, pourAct: Act): void {
  const m = ctx.m;
  const { perimeter, interior, sx, sz } = gridNodes(poly, ctx.core);
  const yc = ctx.Y(g + 1) - SLAB_T - BEAM_D / 2;
  const pairs: Array<[Pt, Pt, string]> = [];

  // Perimeter beams join consecutive outline columns.
  for (let i = 0; i < perimeter.length; i++) {
    const a = perimeter[i];
    const c = perimeter[(i + 1) % perimeter.length];
    const d = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (d > 0.5 && d < SPAN * 1.6) pairs.push([a, c, 'edge']);
  }

  // Interior beams run along both grid directions between neighbouring columns.
  const key = (x: number, z: number): string => `${Math.round(x * 100)}|${Math.round(z * 100)}`;
  const lookup = new Set(interior.map((p) => key(p[0], p[1])));
  for (const p of interior) {
    for (const [dx, dz] of [
      [sx, 0],
      [0, sz],
    ] as const) {
      const q: Pt = [p[0] + dx, p[1] + dz];
      if (!lookup.has(key(q[0], q[1]))) continue;
      const mid: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const inCore =
        mid[0] > ctx.core.x0 && mid[0] < ctx.core.x1 && mid[1] > ctx.core.z0 && mid[1] < ctx.core.z1;
      if (!inCore && insideRegion(mid[0], mid[1], [offsetPoly(poly, 0.75)])) pairs.push([p, q, 'grid']);
    }
  }

  pairs.forEach(([a, c, kind], i) => {
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (L < 0.5) return;
    const frac = i / Math.max(1, pairs.length);
    const tx = (c[0] - a[0]) / L;
    const tz = (c[1] - a[1]) / L;
    const nx = -tz;
    const nz = tx;
    const hw = BEAM_W / 2 - COVER - BAR_BEAM;
    const hh = BEAM_D / 2 - COVER - BAR_BEAM;

    beginEl(ctx, 'beam_rebar', `Beam ${kind} ${g}.${i} rebar cage`, rebarAct, frac * 0.6);
    for (const sw of [-1, 1]) {
      for (const sh of [-1, 1]) {
        const ox = nx * hw * sw;
        const oz = nz * hw * sw;
        const oy = hh * sh;
        m.bar(
          'rebar',
          [a[0] + ox + tx * 0.05, yc + oy, a[1] + oz + tz * 0.05],
          [c[0] + ox - tx * 0.05, yc + oy, c[1] + oz - tz * 0.05],
          BAR_BEAM,
        );
      }
    }
    if (ctx.detail !== 'light') {
      const step = 1.2 * ctx.spacing;
      const sec: Array<[number, number]> = [
        [hw, hh],
        [-hw, hh],
        [-hw, -hh],
        [hw, -hh],
      ];
      for (let s = 0.4; s < L - 0.3; s += step) {
        const px = a[0] + tx * s;
        const pz = a[1] + tz * s;
        for (let k = 0; k < 4; k++) {
          const [u0, v0] = sec[k];
          const [u1, v1] = sec[(k + 1) % 4];
          m.bar('rebar', [px + nx * u0, yc + v0, pz + nz * u0], [px + nx * u1, yc + v1, pz + nz * u1], BAR_TIE);
        }
      }
    }

    beginEl(ctx, 'beam', `Beam ${kind} ${g}.${i}`, pourAct, 0.4 + frac * 0.5);
    m.obox('concrete', [(a[0] + c[0]) / 2, yc, (a[1] + c[1]) / 2], [tx, 0, tz], [0, 1, 0], [nx, 0, nz], L / 2, BEAM_D / 2, BEAM_W / 2);
  });
}

/** Four concrete core walls around the lift and stair core, through the full storey. */
export function genCore(ctx: BuildCtx, g: number, rebarAct: Act, pourAct: Act): void {
  const c = ctx.core;
  const y0 = ctx.Y(g);
  const y1 = ctx.Y(g + 1) - SLAB_T;
  const corners: Pt[] = [
    [c.x0, c.z0],
    [c.x1, c.z0],
    [c.x1, c.z1],
    [c.x0, c.z1],
  ];
  for (let k = 0; k < 4; k++) {
    wallSegment(ctx, corners[k], corners[(k + 1) % 4], 0.3, y0, y1, rebarAct, pourAct, (k / 4) * 0.6, `Core wall ${g}.${k}`, 0.5, 1.0);
  }
  if (ctx.detail !== 'light') genStair(ctx, g, pourAct);
}

function genStair(ctx: BuildCtx, g: number, pourAct: Act): void {
  const c = ctx.core;
  const run = Math.min(4.6, c.x1 - c.x0 - 2.6);
  if (run < 2.5) return;
  const y0 = ctx.Y(g);
  const y1 = ctx.Y(g + 1) - SLAB_T;
  const rise = y1 - y0;
  const L = Math.hypot(run, rise);
  const ang = Math.atan2(rise, run);
  const cosA = Math.cos(ang);
  const sinA = Math.sin(ang);
  const cx = c.x0 + 0.9 + run / 2;
  const cz = (c.z0 + c.z1) / 2 - 1.0;
  beginEl(ctx, 'stair', `Stair flight ${g}`, pourAct, 0.7);
  ctx.m.obox('concrete', [cx, (y0 + y1) / 2, cz], [cosA, sinA, 0], [-sinA, cosA, 0], [0, 0, 1], L / 2, 0.14, 1.0);
}

/** Openings in the slab at level `level`: the lift core, plus any collapsed region. */
export function slabHoles(ctx: BuildCtx, level: number): Poly[] {
  const holes: Poly[] = [ctx.corePoly];
  const col = ctx.damage?.collapse;
  if (col && col.storey === level) {
    const r = col.rect;
    holes.push([
      [r.x0, r.z0],
      [r.x1, r.z0],
      [r.x1, r.z1],
      [r.x0, r.z1],
    ]);
  }
  return holes;
}
