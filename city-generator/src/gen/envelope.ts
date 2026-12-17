/**
 * Building envelope: modern facades per style, the clean ground floor
 * (glazed lobby storefront, entrance canopy, stone plinth), balconies, and
 * rainwater downpipes at the corners.
 *
 * Facade geometry is laid out on an inset plane (FACADE_INSET inside the
 * slab edge) so the slab edge and beams stay hidden behind spandrels.
 */
import { SLAB_T, FACADE_INSET, type Act, type BuildCtx, type Tier, beginEl } from './context';
import type { Poly, Pt } from '../core/geom';
import { offsetPoly } from '../core/geom';
import type { V3 } from '../core/model';

const SPANDREL_H = 0.9;
const BAY = 2.0;

interface EdgeFrame {
  a: Pt;
  b: Pt;
  /** Facade-plane tangent (points so that t x up is the outward normal). */
  t: V3;
  /** Outward normal (horizontal). */
  n: V3;
  len: number;
  mid: Pt;
  /** Index of the edge in the polygon. */
  index: number;
}

/** Edge frames of a CCW polygon. Outward normal of (dx, dz) is (dz, -dx). */
export function edgeFrames(poly: Poly): EdgeFrame[] {
  const out: EdgeFrame[] = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) continue;
    const ux = dx / len;
    const uz = dz / len;
    out.push({
      a,
      b,
      t: [-ux, 0, -uz],
      n: [uz, 0, -ux],
      len,
      mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      index: i,
    });
  }
  return out;
}

/** Outward normal of the polygon's convex corners (used for downpipes). */
export function convexCorners(poly: Poly): Array<{ p: Pt; inward: Pt }> {
  const out: Array<{ p: Pt; inward: Pt }> = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const prev = poly[(i - 1 + n) % n];
    const cur = poly[i];
    const next = poly[(i + 1) % n];
    const d1 = [cur[0] - prev[0], cur[1] - prev[1]];
    const d2 = [next[0] - cur[0], next[1] - cur[1]];
    const cr = d1[0] * d2[1] - d1[1] * d2[0];
    if (cr <= 1e-9) continue; // reflex corner (CCW polygon turns left at convex corners)
    const n1 = [-d1[1], d1[0]];
    const n2 = [-d2[1], d2[0]];
    const l1 = Math.hypot(n1[0], n1[1]) || 1;
    const l2 = Math.hypot(n2[0], n2[1]) || 1;
    out.push({ p: cur, inward: [n1[0] / l1 + n2[0] / l2, n1[1] / l1 + n2[1] / l2] });
  }
  return out;
}

/** Glass / panel plane for a tier. */
export function facadePlane(poly: Poly): Poly {
  return offsetPoly(poly, FACADE_INSET);
}

function at(e: EdgeFrame, s: number): Pt {
  return [e.a[0] + ((e.b[0] - e.a[0]) * s) / e.len, e.a[1] + ((e.b[1] - e.a[1]) * s) / e.len];
}

/** Position on the facade plane, offset outward by `out` metres. */
function facePoint(p: Pt, n: V3, out: number, y: number): V3 {
  return [p[0] + n[0] * out, y, p[1] + n[2] * out];
}

export function genStoreyEnvelope(ctx: BuildCtx, g: number, tier: Tier): void {
  const m = ctx.m;
  const rng = ctx.rng;
  const dmg = ctx.damage;
  const plane = facadePlane(tier.poly);
  const y0 = ctx.Y(g);
  const y1 = ctx.Y(g + 1);
  const topSlab = y1 - SLAB_T;
  const act: Act = ['facade', g];
  const frames = edgeFrames(plane);
  const frontDot = (e: EdgeFrame): number => e.n[0] * ctx.plan.front[0] + e.n[2] * ctx.plan.front[1];

  // ------------------------------------------------ clean ground floor
  if (g === 0) {
    const cover = 0.12;
    for (const e of frames) {
      const isFront = tier.kind !== 'crown' && frontDot(e) > 0.7;
      if (isFront) {
        groundFrontage(ctx, e, y0, topSlab, act);
      } else {
        // Plinth: stone or metal panels, full storey height, with the slab edge hidden behind.
        beginEl(ctx, 'plinth', 'Ground-floor plinth', act, 0.3);
        const ch = ctx.plan.plinth === 'stone' ? 'stone' : 'metal_panel';
        const sp = 1.2;
        const cnt = Math.max(1, Math.round(e.len / sp));
        for (let i = 0; i < cnt; i++) {
          const s0 = (i / cnt) * e.len;
          const s1 = ((i + 1) / cnt) * e.len;
          const c = at(e, (s0 + s1) / 2);
          const w = (s1 - s0) / 2 - 0.02;
          m.instBox(ch, facePoint(c, e.n, 0.14, (y0 + topSlab) / 2), e.t, [0, 1, 0], e.n, w, (topSlab - y0) / 2, 0.14);
        }
        void cover;
      }
    }
    // Lobby-level canopy and entrance
    const front = frames.filter(frontDot_(ctx)).sort((p, q) => q.len - p.len)[0];
    if (front) entranceCanopy(ctx, front, y0);
    return;
  }

  for (const e of frames) {
    switch (tier.style) {
      case 'curtain':
        curtainEdge(ctx, e, g, y0, y1, dmg?.glassLoss ?? 0, dmg?.spandrelLoss ?? 0, act, tier);
        break;
      case 'ribbon':
        ribbonEdge(ctx, e, g, y0, y1, dmg?.glassLoss ?? 0, act);
        break;
      case 'punch':
        punchEdge(ctx, e, g, y0, y1, tier, act, rng);
        break;
    }
  }
  void topSlab;
  downpipes(ctx, g, tier, y0, y1);
}

function frontDot_(ctx: BuildCtx): (e: EdgeFrame) => boolean {
  return (e) => e.n[0] * ctx.plan.front[0] + e.n[2] * ctx.plan.front[1] > 0.7;
}

/** Full-width curtain wall with spandrel band and mullions per bay. */
function curtainEdge(
  ctx: BuildCtx,
  e: EdgeFrame,
  g: number,
  y0: number,
  y1: number,
  glassLoss: number,
  spandrelLoss: number,
  act: Act,
  tier: Tier,
): void {
  const m = ctx.m;
  const rng = ctx.rng;
  const ySpan = y1 - SLAB_T;
  const glassBot = y0 + 0.1;
  const glassTop = ySpan - SPANDREL_H;
  const nb = Math.max(1, Math.round(e.len / BAY));
  const bw = e.len / nb;
  const glassColor: [number, number, number] | undefined = tier.kind === 'crown' ? [0.85, 0.95, 1.0] : undefined;
  beginEl(ctx, 'glazing', `Curtain wall storey ${g}`, act, 0.35);
  for (let i = 0; i < nb; i++) {
    const c = at(e, (i + 0.5) * bw);
    if (!rng.chance(glassLoss)) {
      m.instQuad('glass', facePoint(c, e.n, 0.0, (glassBot + glassTop) / 2), e.t, [0, 1, 0], bw - 0.06, glassTop - glassBot, glassColor);
    }
    // Mullion at the bay start.
    const mp = at(e, i * bw);
    m.instBox('alu', facePoint(mp, e.n, 0.06, (y0 + ySpan) / 2), e.t, [0, 1, 0], e.n, 0.05, (ySpan - y0) / 2, 0.07);
  }
  beginEl(ctx, 'spandrel', `Spandrel storey ${g}`, act, 0.6);
  if (!rng.chance(spandrelLoss)) {
    m.instBox('spandrel', facePoint(e.mid as Pt, e.n, 0.1, ySpan - SPANDREL_H / 2), e.t, [0, 1, 0], e.n, e.len / 2, SPANDREL_H / 2, 0.13);
  }
}

/** Precast fins with ribbon glazing between them. */
function ribbonEdge(ctx: BuildCtx, e: EdgeFrame, g: number, y0: number, y1: number, glassLoss: number, act: Act): void {
  const m = ctx.m;
  const rng = ctx.rng;
  const ySpan = y1 - SLAB_T;
  const nb = Math.max(1, Math.round(e.len / 4.2));
  const bw = e.len / nb;
  beginEl(ctx, 'glazing', `Ribbon glazing storey ${g}`, act, 0.35);
  for (let i = 0; i < nb; i++) {
    const c = at(e, (i + 0.5) * bw);
    if (!rng.chance(glassLoss)) {
      m.instQuad('glass', facePoint(c, e.n, 0.0, (y0 + 0.9 + ySpan - SPANDREL_H) / 2), e.t, [0, 1, 0], bw - 0.3, ySpan - SPANDREL_H - y0 - 0.9, undefined);
    }
  }
  beginEl(ctx, 'precast', `Precast spandrel & fins storey ${g}`, act, 0.6);
  m.instBox('precast', facePoint(e.mid, e.n, 0.1, ySpan - SPANDREL_H / 2), e.t, [0, 1, 0], e.n, e.len / 2, SPANDREL_H / 2, 0.14);
  for (let i = 0; i <= nb; i++) {
    const p = at(e, Math.min(e.len - 0.01, i * bw));
    m.instBox('precast', facePoint(p, e.n, 0.22, (y0 + ySpan) / 2), e.t, [0, 1, 0], e.n, 0.16, (ySpan - y0) / 2, 0.3);
  }
}

/** Solid precast wall with punched windows; balconies on a share of bays. */
function punchEdge(ctx: BuildCtx, e: EdgeFrame, g: number, y0: number, y1: number, tier: Tier, act: Act, rng: typeof ctx.rng): void {
  const m = ctx.m;
  const ySpan = y1 - SLAB_T;
  const wallCh = tier.kind === 'podium' ? 'stone' : 'precast';
  const nb = Math.max(1, Math.round(e.len / BAY));
  const bw = e.len / nb;
  beginEl(ctx, 'wall_panel', `Facade panel storey ${g}`, act, 0.3);
  m.instBox(wallCh, facePoint(e.mid, e.n, 0.14, (y0 + ySpan) / 2), e.t, [0, 1, 0], e.n, e.len / 2, (ySpan - y0) / 2, 0.14);
  beginEl(ctx, 'window', `Windows storey ${g}`, act, 0.5);
  for (let i = 0; i < nb; i++) {
    const c = at(e, (i + 0.5) * bw);
    const wy = (y0 + 0.9 + ySpan - 0.5) / 2;
    if (!rng.chance(ctx.damage?.glassLoss ?? 0)) {
      m.instQuad('glass', facePoint(c, e.n, 0.285, wy), e.t, [0, 1, 0], bw * 0.62, Math.max(0.6, ySpan - 0.5 - (y0 + 0.9)), undefined);
    }
    m.instBox('alu', facePoint(c, e.n, 0.3, wy - (ySpan - 0.5 - (y0 + 0.9)) / 2 - 0.03), e.t, [0, 1, 0], e.n, bw * 0.34, 0.03, 0.04);
    if (tier.kind !== 'crown' && rng.chance(0.35)) {
      beginEl(ctx, 'balcony', `Balcony storey ${g}`, act, 0.7);
      const by = ySpan - 0.1;
      m.instBox('precast', facePoint(c, e.n, 0.9, by), e.t, [0, 1, 0], e.n, bw * 0.45, 0.12, 0.9);
      m.instQuad('glass', facePoint(c, e.n, 1.8, by + 0.55), e.t, [0, 1, 0], bw * 0.9, 1.0, undefined);
    }
  }
}

/** Ground-floor storefront: clear glazing, mullions, head fascia, entrance doors. */
function groundFrontage(ctx: BuildCtx, e: EdgeFrame, y0: number, topSlab: number, act: Act): void {
  const m = ctx.m;
  const h = topSlab - (y0 + 0.05);
  const nb = Math.max(3, Math.round(e.len / 2.4));
  const bw = e.len / nb;
  const doorBay = Math.floor(nb / 2);
  beginEl(ctx, 'storefront', 'Ground-floor storefront glazing', act, 0.2);
  for (let i = 0; i < nb; i++) {
    const c = at(e, (i + 0.5) * bw);
    const yy = y0 + 0.05 + h / 2;
    if (i === doorBay) {
      // Entrance: two glass leaves with a tall rebated opening.
      m.instQuad('glass_clear', facePoint(c, e.n, 0.0, yy), e.t, [0, 1, 0], bw - 0.04, h, undefined);
      m.instBox('alu', facePoint(c, e.n, 0.05, y0 + 0.05 + h * 0.5), e.t, [0, 1, 0], e.n, 0.05, h / 2, 0.06);
    } else {
      m.instQuad('glass_clear', facePoint(c, e.n, 0.0, yy), e.t, [0, 1, 0], bw - 0.04, h, undefined);
    }
  }
  beginEl(ctx, 'storefront', 'Storefront mullions & fascia', act, 0.4);
  for (let i = 0; i <= nb; i++) {
    const p = at(e, Math.min(e.len - 0.01, i * bw));
    m.instBox('alu', facePoint(p, e.n, 0.04, y0 + 0.05 + h / 2), e.t, [0, 1, 0], e.n, 0.05, h / 2, 0.07);
  }
  m.instBox('alu', facePoint(e.mid, e.n, 0.05, topSlab - 0.12), e.t, [0, 1, 0], e.n, e.len / 2, 0.12, 0.08);
  // Stone base below the glazing.
  m.instBox('stone', facePoint(e.mid, e.n, 0.12, y0 + 0.12), e.t, [0, 1, 0], e.n, e.len / 2, 0.12, 0.14);
}

/** Cantilevered canopy with two slender steel posts over the entrance. */
function entranceCanopy(ctx: BuildCtx, e: EdgeFrame, y0: number): void {
  const m = ctx.m;
  const act: Act = ['finishes', 0];
  beginEl(ctx, 'canopy', 'Entrance canopy', act, 0.3);
  const w = Math.min(7.5, e.len * 0.45);
  const cy = y0 + 3.55;
  const depth = 3.2;
  const c = e.mid;
  const center: V3 = [c[0] + e.n[0] * (depth / 2 + 0.05), cy, c[1] + e.n[2] * (depth / 2 + 0.05)];
  m.instBox('alu_light', center, e.t, [0, 1, 0], e.n, w / 2, 0.13, depth / 2);
  m.instBox('timber', [center[0], cy - 0.14, center[2]], e.t, [0, 1, 0], e.n, w / 2 - 0.05, 0.02, depth / 2 - 0.08);
  // Posts at the outer corners of the canopy.
  for (const sgn of [-1, 1]) {
    const along = sgn * (w / 2 - 0.35);
    const px = c[0] + e.n[0] * (depth - 0.4) + e.t[0] * along * -1;
    const pz = c[1] + e.n[2] * (depth - 0.4) + e.t[2] * along * -1;
    beginEl(ctx, 'canopy', 'Canopy post', act, 0.5);
    m.tube('steel', [px, y0, pz], [px, cy - 0.13, pz], 0.09, 8, true);
  }
  // Lobby signage band above the canopy.
  beginEl(ctx, 'signage', 'Lobby signage', act, 0.7);
  m.instBox('light_emit', [c[0] + e.n[0] * 0.12, y0 + 4.5, c[1] + e.n[2] * 0.12], e.t, [0, 1, 0], e.n, Math.min(6, e.len * 0.35), 0.18, 0.04);
}

/** Rainwater downpipes at convex corners of the tier, one segment per storey. */
function downpipes(ctx: BuildCtx, g: number, tier: Tier, y0: number, y1: number): void {
  const m = ctx.m;
  const corners = convexCorners(facadePlane(tier.poly));
  corners.forEach((c, i) => {
    const x = c.p[0] + c.inward[0] * 0.2;
    const z = c.p[1] + c.inward[1] * 0.2;
    beginEl(ctx, 'downpipe', `Rainwater downpipe ${i} storey ${g}`, ['mep', g], 0.8);
    m.tube('pipe_drain', [x, y0 + 0.4, z], [x, y1 - 0.2, z], 0.07, 10, false);
  });
}
