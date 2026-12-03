// ============================================================================
// builder.js — procedural geometry for LEVEL 2 "LEVIATHAN-9".
// Builds merged static meshes (interior corridor + outer hull shell), glass
// window panes, unit primitives for instancing, swaying/detachable section
// meshes, and "fixtures" (specs) that the simulation turns into animated
// dynamic instances: airlock doors, hatches, bulkheads, breach patches,
// hull plates, cargo spawn spots.
//
// Pure JS (typed arrays only) — testable in Node.
// Vertex layout (matches WGSL): pos[3] nrm[3] albCol[4: rgb + fxSeed] emis[4: rgb + 0]
//   = 13 floats per vertex.
// ============================================================================

import {
  v3add, v3sub, v3scale, v3cross, v3dot, v3norm, v3len, lerp, clamp, smoothstep,
  quatToMat4, m4mul, m4translation, m4rotZ, m4rotX, m4ident, rng, DEG,
} from './mathx.js';
import {
  frames, frameAt, DS, zoneAt, pathLength, TUNNEL, AIRLOCKS, BULKHEADS,
  HATCHES, BREACH_POINTS, SECTIONS, START_S, FINISH_S, FIRE_BAYS,
} from './level.js';

// ------------------------------------------------------------- profile ----
// Cross-section points in frame space (x = right, y = up), base tunnel scale.
// 8 points -> 8 edges: 0 floor, 1 lower-right, 2 right wall, 3 upper-right,
// 4 ceiling, 5 upper-left, 6 left wall, 7 lower-left.
const PROFILE = [
  [-1.7, -2.5],
  [1.7, -2.5],
  [3.6, -1.2],
  [3.6, 0.9],
  [2.3, 2.9],
  [-2.3, 2.9],
  [-3.6, 0.9],
  [-3.6, -1.2],
];
const EDGE_SIDE = { 2: -1, 6: 1 }; // edge index -> side (-1 right wall, 1 left wall)

const HULL_K = { A: 2.1, B: 3.6, C: 2.7, D: 3.4, E: 2.1 };

function zoneById(id) { return { A: 0, B: 1, C: 2, D: 3, E: 4 }[id]; }
function zoneAtIdx(i) {
  const Z = [
    { profile: 2.7, kind: 'space', windows: 'both', id: 'A' },
    { profile: 1.0, kind: 'space', windows: 'left', id: 'B' },
    { profile: 1.55, kind: 'space', windows: 'none', id: 'C' },
    { profile: 1.05, kind: 'mixed', windows: 'right', id: 'D' },
    { profile: 2.2, kind: 'atmo', windows: 'both', id: 'E' },
  ];
  return Z[clamp(i, 0, 4)];
}
function zoneIndexAt(s) {
  const z = zoneAt(s);
  return zoneById(z.id);
}

// smooth blended profile / hull scale around s
function profileBlend(s) {
  const L = pathLength();
  const i = zoneIndexAt(s);
  const a = zoneAtIdx(i - 1).profile, b = zoneAtIdx(i).profile, c = zoneAtIdx(i + 1).profile;
  return (a + 2 * b + c) / 4;
}
export function hullKAt(s) {
  const i = zoneIndexAt(s);
  const ids = ['A', 'B', 'C', 'D', 'E'];
  const a = HULL_K[ids[clamp(i - 1, 0, 4)]], b = HULL_K[ids[i]], c = HULL_K[ids[clamp(i + 1, 0, 4)]];
  return (a + 2 * b + c) / 4;
}

// frame-space point -> world (ship-local) point
function fp(f, x, y) {
  return [
    f.p[0] + f.r[0] * x + f.u[0] * y,
    f.p[1] + f.r[1] * x + f.u[1] * y,
    f.p[2] + f.r[2] * x + f.u[2] * y,
  ];
}
function h3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

// ------------------------------------------------------------- meshbuf ----
class MeshBuf {
  constructor() { this.P = []; this.N = []; this.C = []; this.E = []; this.I = []; }
  get vc() { return this.P.length / 3; }
  vert(p, n, c, fx, e) {
    this.P.push(p[0], p[1], p[2]);
    this.N.push(n[0], n[1], n[2]);
    this.C.push(c[0], c[1], c[2], fx || 0);
    const ee = e || [0, 0, 0];
    this.E.push(ee[0], ee[1], ee[2], 0);
    return this.vc - 1;
  }
  quad(a, b, c, d, n, col, fx, e) {
    const i0 = this.vert(a, n, col, fx, e);
    const i1 = this.vert(b, n, col, fx, e);
    const i2 = this.vert(c, n, col, fx, e);
    const i3 = this.vert(d, n, col, fx, e);
    this.I.push(i0, i1, i2, i0, i2, i3);
  }
  tri(a, b, c, n, col, fx, e) {
    const i0 = this.vert(a, n, col, fx, e);
    const i1 = this.vert(b, n, col, fx, e);
    const i2 = this.vert(c, n, col, fx, e);
    this.I.push(i0, i1, i2);
  }
  // box from center + half-axis vectors
  box(c, ex, ey, ez, col, fx = 0, e = null) {
    const P = (a, b, cc) => [
      c[0] + ex[0] * a + ey[0] * b + ez[0] * cc,
      c[1] + ex[1] * a + ey[1] * b + ez[1] * cc,
      c[2] + ex[2] * a + ey[2] * b + ez[2] * cc,
    ];
    const nx = v3norm(ex), ny = v3norm(ey), nz = v3norm(ez);
    this.quad(P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1), nx, col, fx, e);
    this.quad(P(-1, -1, -1), P(-1, 1, -1), P(-1, 1, 1), P(-1, -1, 1), v3scale(nx, -1), col, fx, e);
    this.quad(P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), ny, col, fx, e);
    this.quad(P(-1, -1, -1), P(-1, -1, 1), P(1, -1, 1), P(1, -1, -1), v3scale(ny, -1), col, fx, e);
    this.quad(P(-1, -1, 1), P(-1, 1, 1), P(1, 1, 1), P(1, -1, 1), nz, col, fx, e);
    this.quad(P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1), v3scale(nz, -1), col, fx, e);
  }
  finish() {
    return {
      pos: new Float32Array(this.P),
      nrm: new Float32Array(this.N),
      col: new Float32Array(this.C),
      emis: new Float32Array(this.E),
      idx: new Uint32Array(this.I),
      vc: this.vc,
      ic: this.I.length,
    };
  }
}

// ------------------------------------------------------------ features ----
function nearAny(list, s, dist) {
  for (const f of list) if (Math.abs(f.s - s) < dist) return true;
  return false;
}
function inAnySection(s, margin = 0) {
  for (const sec of SECTIONS) if (s >= sec.s0 - margin && s <= sec.s1 + margin) return true;
  return false;
}
function nearFire(s, dist) {
  for (const fb of FIRE_BAYS) if (Math.abs(fb - s) < dist) return true;
  return false;
}

function windowEdge(s, edge) {
  if (edge !== 2 && edge !== 6) return false;
  const z = zoneAt(s);
  if (z.windows === 'none') return false;
  if (edge === 2 && z.windows !== 'both' && z.windows !== 'right') return false;
  if (edge === 6 && z.windows !== 'both' && z.windows !== 'left') return false;
  const bay = Math.floor(s / DS);
  const every = z.id === 'A' || z.id === 'E' ? 3 : z.id === 'B' ? 4 : 5;
  if (bay % every !== 0) return false;
  if (nearAny(AIRLOCKS, s, 34)) return false;
  if (nearAny(BULKHEADS, s, 18)) return false;
  if (nearAny(HATCHES, s, 15)) return false;
  if (nearAny(BREACH_POINTS, s, 15)) return false;
  if (Math.abs(s - FINISH_S) < 34 || Math.abs(s - START_S) < 44) return false;
  if (inAnySection(s, 8)) return false;
  return true;
}
function breachAt(s, side) {
  for (const b of BREACH_POINTS) if (b.side === side && Math.abs(b.s - s) < DS * 0.6) return b;
  return null;
}
function hatchAt(s, side) {
  for (const h of HATCHES) if (h.side === side && Math.abs(h.s - s) < DS * 0.6) return h;
  return null;
}

// ---------------------------------------------------------------- palette ----
const COL = {
  wall: [0.30, 0.325, 0.37],
  wallAlt: [0.345, 0.33, 0.295],
  floor: [0.155, 0.165, 0.185],
  ceil: [0.215, 0.235, 0.27],
  rib: [0.26, 0.28, 0.325],
  ribAccent: [0.55, 0.33, 0.10],
  hull: [0.225, 0.235, 0.26],
  hullRust: [0.30, 0.245, 0.20],
  frame: [0.185, 0.195, 0.22],
  scorch: [0.075, 0.065, 0.06],
  hazardY: [0.78, 0.58, 0.09],
  hazardK: [0.10, 0.10, 0.11],
  pipeCu: [0.42, 0.30, 0.21],
  pipeSt: [0.30, 0.31, 0.34],
  catwalk: [0.20, 0.21, 0.235],
  door: [0.27, 0.285, 0.32],
};

function jit(base, p, amt = 0.14) {
  const h = h3(p[0] * 1.31, p[1] * 1.77, p[2] * 1.13);
  const f = 1 - amt + amt * 2 * h;
  return [base[0] * f, base[1] * f, base[2] * f];
}

// ------------------------------------------------------------- corridor ----
// Builds corridor segments between frame indices i0..i1 (exclusive end).
function buildRange(M, glass, i0, i1, opts = {}) {
  const F = frames();
  const noWin = !!opts.noWindows;
  const isSection = !!opts.isSection;
  const R = rng(1000 + i0);

  for (let i = i0; i < i1; i++) {
    const f0 = F[i], f1 = F[Math.min(i + 1, F.length - 1)];
    const s = f0.s;
    const k = profileBlend(s);
    const hk = hullKAt(s);
    const z = zoneAt(s);

    // --- wall quads (interior layer) ---
    for (let e = 0; e < 8; e++) {
      const pa = PROFILE[e], pb = PROFILE[(e + 1) % 8];
      const A0 = fp(f0, pa[0] * k, pa[1] * k), B0 = fp(f0, pb[0] * k, pb[1] * k);
      const A1 = fp(f1, pa[0] * k, pa[1] * k), B1 = fp(f1, pb[0] * k, pb[1] * k);
      const mid = [(A0[0] + B0[0]) / 2, (A0[1] + B0[1]) / 2, (A0[2] + B0[2]) / 2];
      const inward = v3norm(v3sub(f0.p, mid));
      const side = EDGE_SIDE[e];

      let skip = false;
      if (!noWin && !isSection && side && windowEdge(s, e)) {
        skip = true;
        buildWindow(M, glass, f0, f1, A0, B0, A1, B1, inward);
      } else if (!isSection && side && breachAt(s, side)) {
        skip = true;
        buildBreachRing(M, f0, f1, A0, B0, A1, B1, inward);
      } else if (!isSection && side && hatchAt(s, side)) {
        skip = true;
        buildAlcove(M, f0, f1, A0, B0, A1, B1, inward);
      }

      if (!skip) {
        let col;
        if (e === 0) col = COL.floor;
        else if (e === 4) col = COL.ceil;
        else if (e === 2 || e === 6) col = (Math.floor(s / DS) % 5 === 0) ? COL.wallAlt : COL.wall;
        else col = COL.wall;
        // hazard stripes on floor near doors / start / finish
        if (e === 0) {
          for (const al of AIRLOCKS) {
            if (Math.abs(s - al.s) < 14 || Math.abs(s - (al.s + al.chamber)) < 14) {
              col = (Math.floor(s / 2) % 2 === 0) ? COL.hazardY : COL.hazardK;
            }
          }
          if (s > START_S - 34 && s < START_S + 34) {
            col = (Math.floor(s / 8) % 2 === 0) ? COL.hazardY : COL.hazardK;
          }
        }
        // baked AO: darker toward floor/ceiling corners
        const fy = TUNNEL.floor * k, cy = TUNNEL.ceil * k;
        const yN = clamp((mid[1] - f0.p[1] - fy) / Math.max(0.1, cy - fy), 0, 1);
        const ao = 0.68 + 0.32 * Math.sin(Math.PI * clamp(yN, 0, 1));
        col = v3scale(col, ao);
        // pre-scorched walls near fire bays (descent shaft)
        if (nearFire(s, 30) && z.kind !== 'space') {
          const sc = smoothstep(30, 6, Math.abs(s - nearestFire(s)));
          col = [lerp(col[0], 0.14, sc * 0.7), lerp(col[1], 0.09, sc * 0.7), lerp(col[2], 0.06, sc * 0.7)];
        }
        col = jit(col, mid);
        M.quad(A0, B0, B1, A1, inward, col);
      }
    }

    // --- rib at segment start ---
    const accent = (Math.floor(s / DS) % 6 === 0);
    for (let e = 0; e < 8; e++) {
      const pa = PROFILE[e], pb = PROFILE[(e + 1) % 8];
      const ma = [pa[0] * k, pa[1] * k], mb = [pb[0] * k, pb[1] * k];
      const A0 = fp(f0, ma[0], ma[1]), B0 = fp(f0, mb[0], mb[1]);
      const mid = v3scale(v3add(A0, B0), 0.5);
      const inward = v3norm(v3sub(f0.p, mid));
      const dir = v3norm(v3sub(B0, A0));
      const len = v3len(v3sub(B0, A0));
      const c = v3add(mid, v3scale(inward, 0.14));
      M.box(
        c,
        v3scale(dir, len / 2 + 0.06),
        v3scale(inward, 0.16),
        v3scale(f0.t, 0.24),
        accent ? COL.ribAccent : jit(COL.rib, mid, 0.1),
      );
    }

    // --- ceiling light strip ---
    {
      const pa = PROFILE[4], pb = PROFILE[5];
      const A0 = fp(f0, pa[0] * k, pa[1] * k), B0 = fp(f0, pb[0] * k, pb[1] * k);
      const mid = v3scale(v3add(A0, B0), 0.5);
      const inward = v3norm(v3sub(f0.p, mid));
      const dir = v3norm(v3sub(B0, A0));
      const c = v3add(mid, v3scale(inward, 0.10));
      const lc = z.lightCol;
      const seed = h3(i * 3.7, 11.1, 5.5);
      const broken = seed < 0.16;
      const em = broken ? v3scale(lc, 0.5) : v3scale(lc, 1.55);
      M.box(c, v3scale(dir, DS * 0.40), v3scale(inward, 0.05), v3scale(f0.t, 0.14),
        v3scale(lc, 0.25), broken ? 0.05 : 0.35 + seed * 0.6, em);
    }
    // --- floor guide markers (alternate sides, every 2 bays) ---
    if (Math.floor(s / DS) % 2 === 0) {
      const sideX = (Math.floor(s / DS) % 4 === 0) ? -1.55 : 1.55;
      const base = fp(f0, sideX * k, TUNNEL.floor * k + 0.05);
      const nearEnd = s > FINISH_S - 160;
      const em = nearEnd ? [0.15, 1.1, 0.45] : [0.10, 0.42, 0.85];
      M.box(base, v3scale(f0.r, 0.28), v3scale(f0.u, 0.035), v3scale(f0.t, 0.10),
        [0.05, 0.05, 0.06], 0, v3scale(em, 0.9));
    }

    // --- hull shell panels (outer layer) ---
    for (let e = 0; e < 8; e++) {
      const pa = PROFILE[e], pb = PROFILE[(e + 1) % 8];
      const side = EDGE_SIDE[e];
      let skip = false;
      if (!noWin && !isSection && side && windowEdge(s, e)) skip = true;
      if (!isSection && side) {
        for (const b of BREACH_POINTS) {
          if (b.side === side && Math.abs(b.s - s) < 12) skip = true;
        }
      }
      const bay = Math.floor(s / DS);
      if (h3(bay * 1.7 + e * 13.3, 7.7, 3.1) < 0.016) skip = true; // battle-damage gaps
      if (skip) continue;

      const A0 = fp(f0, pa[0] * k * hk, pa[1] * k * hk), B0 = fp(f0, pb[0] * k * hk, pb[1] * k * hk);
      const A1 = fp(f1, pa[0] * k * hk, pa[1] * k * hk), B1 = fp(f1, pb[0] * k * hk, pb[1] * k * hk);
      const mid = [(A0[0] + B0[0]) / 2, (A0[1] + B0[1]) / 2, (A0[2] + B0[2]) / 2];
      const outward = v3norm(v3sub(mid, f0.p));
      let col = (h3(bay * 2.1, e * 5.3, 9.1) < 0.22) ? COL.hullRust : COL.hull;
      col = jit(col, mid, 0.18);
      // forward hull glows during reentry (fx = -1 marker)
      const reentryGlow = s > 1750;
      M.quad(A0, B0, B1, A1, outward, col, reentryGlow ? -1 : 0);
    }

    // --- structural struts (top + bottom corners), every 4 segments ---
    if (i % 4 === 0) {
      for (const pi of [0, 1, 4, 5]) {
        const pa = PROFILE[pi];
        const inner = fp(f0, pa[0] * k, pa[1] * k);
        const outer = fp(f0, pa[0] * k * hk, pa[1] * k * hk);
        const mid = v3scale(v3add(inner, outer), 0.5);
        const axis = v3sub(outer, inner);
        M.box(mid, v3axisHalf(axis), v3scale(f0.t, 0.14), v3scale(f0.r, 0.14), COL.frame);
      }
    }

    // --- hull greebles (seeded) ---
    if (h3(i * 5.1, 2.2, 8.8) < 0.22) {
      const e = Math.floor(R() * 8);
      const pa = PROFILE[e], pb = PROFILE[(e + 1) % 8];
      const tt = R();
      const px = lerp(pa[0], pb[0], tt) * k * hk * 1.02;
      const py = lerp(pa[1], pb[1], tt) * k * hk * 1.02;
      const c = fp(f0, px, py);
      const outward = v3norm(v3sub(c, f0.p));
      const sx = 0.4 + R() * 1.6, sy = 0.4 + R() * 1.2, sz = 0.4 + R() * 1.4;
      M.box(c, v3scale(v3norm(v3cross(outward, f0.t)), sx / 2), v3scale(outward, sy / 2), v3scale(f0.t, sz / 2),
        jit(COL.hull, c, 0.2));
    }

    // -------------------------------------------------- zone dressing ----
    if (!isSection) buildZoneDressing(M, f0, f1, s, k, hk, z, i, R);
  }
}

function v3axisHalf(a) { return v3scale(a, 0.5); }
function nearestFire(s) {
  let best = FIRE_BAYS[0], bd = 1e9;
  for (const fb of FIRE_BAYS) { const d = Math.abs(fb - s); if (d < bd) { bd = d; best = fb; } }
  return best;
}

function buildWindow(M, glass, f0, f1, A0, B0, A1, B1, inward) {
  // frame: 4 thin boxes around the opening, protruding inward
  const mid0 = v3scale(v3add(A0, B0), 0.5);
  const mid1 = v3scale(v3add(A1, B1), 0.5);
  const dir = v3norm(v3sub(B0, A0));
  const len = v3len(v3sub(B0, A0));
  const tdir = v3norm(v3sub(mid1, mid0));
  const tlen = v3len(v3sub(mid1, mid0));
  const c0 = v3add(mid0, v3scale(inward, 0.12));
  const c1 = v3add(mid1, v3scale(inward, 0.12));
  M.box(c0, v3scale(dir, len / 2 + 0.14), v3scale(inward, 0.14), v3scale(tdir, 0.2), COL.frame);
  M.box(c1, v3scale(dir, len / 2 + 0.14), v3scale(inward, 0.14), v3scale(tdir, 0.2), COL.frame);
  const sideA = v3norm(v3sub(A1, A0)), sideB = v3norm(v3sub(B1, B0));
  const cA = v3scale(v3add(v3add(A0, A1), v3scale(inward, 0.12)), 0.5);
  const cB = v3scale(v3add(v3add(B0, B1), v3scale(inward, 0.12)), 0.5);
  M.box(cA, v3scale(inward, 0.14), v3scale(sideA, tlen / 2 + 0.14), v3scale(dir, 0.2), COL.frame);
  M.box(cB, v3scale(inward, 0.14), v3scale(sideB, tlen / 2 + 0.14), v3scale(dir, 0.2), COL.frame);
  // emissive inner rim (faint)
  const rimC = v3scale(v3add(v3scale(v3add(A0, B0), 0.5), v3scale(v3add(A1, B1), 0.5)), 0.25);
  M.box(rimC, v3scale(dir, len * 0.42), v3scale(inward, 0.02), v3scale(tdir, tlen * 0.42),
    [0.05, 0.06, 0.08], 0, [0.05, 0.16, 0.24]);

  // glass pane: recessed slightly outward
  const cen = v3scale(v3add(v3add(A0, B0), v3add(A1, B1)), 0.25);
  const outward = v3scale(inward, -1);
  const shrink = (p) => v3add(cen, v3scale(v3sub(p, cen), 0.965));
  const g0 = v3add(shrink(A0), v3scale(outward, 0.34));
  const g1 = v3add(shrink(B0), v3scale(outward, 0.34));
  const g2 = v3add(shrink(B1), v3scale(outward, 0.34));
  const g3 = v3add(shrink(A1), v3scale(outward, 0.34));
  if (glass) glass.quad(g0, g1, g2, g3, inward, [0.62, 0.78, 1.0]);
}

function buildBreachRing(M, f0, f1, A0, B0, A1, B1, inward) {
  const dir = v3norm(v3sub(B0, A0));
  const len = v3len(v3sub(B0, A0));
  const mid0 = v3scale(v3add(A0, B0), 0.5);
  const mid1 = v3scale(v3add(A1, B1), 0.5);
  const tdir = v3norm(v3sub(mid1, mid0));
  // scorched frame around the hole (bottom / top / sides)
  M.box(v3add(mid0, v3scale(inward, 0.10)), v3scale(dir, len / 2 + 0.2), v3scale(inward, 0.12), v3scale(tdir, 0.16), COL.scorch);
  M.box(v3add(mid1, v3scale(inward, 0.10)), v3scale(dir, len / 2 + 0.2), v3scale(inward, 0.12), v3scale(tdir, 0.16), COL.scorch);
  const sideA = v3norm(v3sub(A1, A0)), sideB = v3norm(v3sub(B1, B0));
  const tlen = v3len(v3sub(mid1, mid0));
  M.box(v3scale(v3add(v3add(A0, A1), v3scale(inward, 0.1)), 0.5),
    v3scale(inward, 0.12), v3scale(sideA, tlen / 2 + 0.2), v3scale(dir, 0.16), COL.scorch);
  M.box(v3scale(v3add(v3add(B0, B1), v3scale(inward, 0.1)), 0.5),
    v3scale(inward, 0.12), v3scale(sideB, tlen / 2 + 0.2), v3scale(dir, 0.16), COL.scorch);
  // torn metal tabs hanging in the opening
  const R = rng(77 + Math.floor(f0.s));
  for (let j = 0; j < 5; j++) {
    const tt = 0.15 + R() * 0.7;
    const q = v3lerpP(A0, B0, tt);
    const tab = v3add(q, v3scale(inward, 0.18));
    M.box(tab, v3scale(dir, 0.10 + R() * 0.1), v3scale(inward, 0.05), v3scale(f0.t, 0.14 + R() * 0.2),
      [0.13, 0.11, 0.10]);
  }
}

function v3lerpP(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function buildAlcove(M, f0, f1, A0, B0, A1, B1, inward) {
  // recessed service niche behind a hatch opening: back wall + 4 side strips
  const depth = 1.35;
  const d = v3scale(inward, -depth); // push outward
  const bA0 = v3add(A0, d), bB0 = v3add(B0, d), bA1 = v3add(A1, d), bB1 = v3add(B1, d);
  const cenOpen = v3scale(v3add(v3add(A0, B0), v3add(A1, B1)), 0.25);
  const cenBack = v3add(cenOpen, d);
  const nrm = (pts) => {
    let c = [0, 0, 0];
    for (const p of pts) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
    c = v3scale(c, 1 / pts.length);
    return v3norm(v3sub(cenBack, c)); // faces into the niche cavity
  };
  // back wall
  M.quad(bA0, bB0, bB1, bA1, inward, [0.135, 0.145, 0.165]);
  // side strips (opening boundary -> back boundary)
  M.quad(A0, B0, bB0, bA0, nrm([A0, B0, bB0, bA0]), [0.16, 0.17, 0.19]);
  M.quad(A1, B1, bB1, bA1, nrm([A1, B1, bB1, bA1]), [0.16, 0.17, 0.19]);
  M.quad(A0, A1, bA1, bA0, nrm([A0, A1, bA1, bA0]), [0.16, 0.17, 0.19]);
  M.quad(B0, B1, bB1, bB0, nrm([B0, B1, bB1, bB0]), [0.16, 0.17, 0.19]);
  // dim equipment light on the back wall
  M.box(v3add(cenBack, v3scale(f0.u, 0.3)), v3scale(f0.t, 0.5), v3scale(inward, 0.04), v3scale(f0.r, 0.08),
    [0.1, 0.1, 0.12], 0, [0.55, 0.38, 0.12]);
}

function buildZoneDressing(M, f0, f1, s, k, hk, z, i, R) {
  // ------------------------------------------------ A: AFT HANGAR BAY ----
  if (z.id === 'A') {
    // catwalks both sides
    for (const side of [-1, 1]) {
      const lat = side * 3.05 * k;
      const c = v3add(f0.p, v3add(v3scale(f0.r, lat), v3scale(f0.u, 0.15 * k)));
      M.box(c, v3scale(f0.r, 0.85), v3scale(f0.u, 0.09), v3scale(f0.t, DS / 2 + 0.02), COL.catwalk);
      // rail top bar
      const rc = v3add(c, v3scale(f0.u, 1.05 * k * 0.5));
      M.box(rc, v3scale(f0.r, 0.05), v3scale(f0.u, 0.05), v3scale(f0.t, DS / 2), [0.4, 0.42, 0.46]);
      if (i % 2 === 0) {
        const pc = v3add(c, v3scale(f0.u, 0.55 * k * 0.5));
        pc[0] += f0.r[0] * side * 0.7; pc[1] += f0.r[1] * side * 0.7; pc[2] += f0.r[2] * side * 0.7;
        M.box(pc, v3scale(f0.u, 0.55 * k * 0.5), v3scale(f0.r, 0.045), v3scale(f0.t, 0.045), [0.35, 0.37, 0.4]);
      }
      // emissive edge strip on catwalk inner edge
      const ec = v3add(c, v3add(v3scale(f0.r, -side * 0.8), v3scale(f0.u, 0.1)));
      M.box(ec, v3scale(f0.r, 0.03), v3scale(f0.u, 0.03), v3scale(f0.t, DS / 2),
        [0.05, 0.05, 0.06], 0.4, [0.9, 0.5, 0.12]);
    }
    // crane rails
    for (const side of [-1, 1]) {
      const c = v3add(f0.p, v3add(v3scale(f0.r, side * 1.7 * k), v3scale(f0.u, TUNNEL.ceil * k - 0.55)));
      M.box(c, v3scale(f0.r, 0.16), v3scale(f0.u, 0.16), v3scale(f0.t, DS / 2 + 0.02), [0.3, 0.31, 0.34]);
    }
    if (i % 11 === 0) { // trolley
      const c = v3add(f0.p, v3add(v3scale(f0.r, 0.4 * k), v3scale(f0.u, TUNNEL.ceil * k - 1.0)));
      M.box(c, v3scale(f0.r, 1.5), v3scale(f0.u, 0.5), v3scale(f0.t, 1.1), [0.5, 0.4, 0.15]);
      M.box(v3add(c, v3scale(f0.u, -0.7)), v3scale(f0.r, 0.08), v3scale(f0.u, 0.3), v3scale(f0.t, 0.08),
        [0.2, 0.2, 0.22], 0, [0.9, 0.6, 0.1]);
    }
    // parked cargo stacks near walls (static)
    if (h3(i * 9.1, 3.3, 1.7) < 0.10) {
      const side = h3(i, 2, 2) > 0.5 ? 1 : -1;
      const lat = side * (2.3 + R() * 0.6) * k;
      const n = 1 + Math.floor(R() * 3);
      for (let st = 0; st < n; st++) {
        const sz = 0.7 + R() * 0.8;
        const c = v3add(f0.p, v3add(v3scale(f0.r, lat), v3scale(f0.u, TUNNEL.floor * k + sz + st * sz * 2.05)));
        const cols = [[0.35, 0.36, 0.30], [0.40, 0.30, 0.20], [0.25, 0.32, 0.35], [0.33, 0.33, 0.36]];
        M.box(c, v3scale(f0.r, sz), v3scale(f0.u, sz), v3scale(f0.t, sz), cols[Math.floor(R() * cols.length)]);
      }
    }
    // aft blast door (once, near s=4)
    if (i === 1) {
      const cen = v3add(f0.p, v3scale(f0.t, -2));
      for (let e = 0; e < 8; e++) {
        const pa = PROFILE[e], pb = PROFILE[(e + 1) % 8];
        const A = v3add(fp(f0, pa[0] * k * 1.02, pa[1] * k * 1.02), v3scale(f0.t, -2));
        const B = v3add(fp(f0, pb[0] * k * 1.02, pb[1] * k * 1.02), v3scale(f0.t, -2));
        M.tri(cen, A, B, f0.t, [0.20, 0.21, 0.245]);
      }
      // chevrons
      for (let j = 0; j < 3; j++) {
        const c = v3add(cen, v3add(v3scale(f0.u, -1.2 + j * 1.2), v3scale(f0.t, 0.15)));
        M.box(c, v3scale(f0.r, 2.6 - j * 0.4), v3scale(f0.u, 0.16), v3scale(f0.t, 0.06),
          [0.1, 0.08, 0.05], 0, [1.1, 0.45, 0.08]);
      }
      // heavy frame
      for (let e = 0; e < 8; e++) {
        const pa = PROFILE[e], pb = PROFILE[(e + 1) % 8];
        const A = fp(f0, pa[0] * k * 1.06, pa[1] * k * 1.06);
        const B = fp(f0, pb[0] * k * 1.06, pb[1] * k * 1.06);
        const mid = v3scale(v3add(A, B), 0.5);
        M.box(v3add(mid, v3scale(f0.t, 0.2)), v3scale(v3norm(v3sub(B, A)), v3len(v3sub(B, A)) / 2 + 0.2),
          v3scale(f0.u, 0.3), v3scale(f0.t, 0.3), [0.16, 0.17, 0.19]);
      }
    }
  }

  // ------------------------------------------- C: TRANSIT JUNCTION ----
  if (z.id === 'C') {
    for (const e of [3, 5]) {
      const pa = PROFILE[e], pb = PROFILE[(e + 1) % 8];
      const mx = (pa[0] + pb[0]) / 2 * k * 0.9, my = (pa[1] + pb[1]) / 2 * k * 0.9;
      const c = fp(f0, mx, my);
      const inward = v3norm(v3sub(f0.p, c));
      M.box(v3add(c, v3scale(inward, 0.35)), v3scale(f0.t, DS / 2 + 0.02),
        v3scale(inward, 0.11), v3scale(f0.r, 0.11), (e === 3) ? COL.pipeCu : COL.pipeSt);
    }
    if (i % 7 === 0) {
      const c = v3add(f0.p, v3scale(f0.u, TUNNEL.ceil * k - 0.25));
      M.box(c, v3scale(f0.r, 0.3), v3scale(f0.u, 0.08), v3scale(f0.t, 0.3),
        [0.1, 0.1, 0.12], 0.1, [0.55, 0.3, 0.9]);
    }
  }

  // ------------------------------------------- E: FORE DECK ----
  if (z.id === 'E') {
    // escape pod doors on right wall
    if (i % 14 === 4) {
      const lat = -3.45 * k;
      const c = v3add(f0.p, v3add(v3scale(f0.r, lat), v3scale(f0.u, -0.2 * k)));
      M.box(c, v3scale(f0.r, 0.12), v3scale(f0.u, 1.15), v3scale(f0.t, 0.95), [0.18, 0.22, 0.20]);
      M.box(v3add(c, v3scale(f0.u, 1.2)), v3scale(f0.r, 0.1), v3scale(f0.u, 0.07), v3scale(f0.t, 0.9),
        [0.05, 0.08, 0.06], 0, [0.15, 1.0, 0.35]);
    }
    // finish gate
    if (Math.abs(s - FINISH_S) < DS / 2) {
      const hw = 3.3 * k;
      for (const side of [-1, 1]) {
        const c = v3add(f0.p, v3scale(f0.r, side * hw));
        M.box(c, v3scale(f0.r, 0.45), v3scale(f0.u, (TUNNEL.ceil - TUNNEL.floor) * k / 2), v3scale(f0.t, 0.5),
          [0.2, 0.22, 0.25]);
        M.box(v3add(c, v3scale(f0.r, -side * 0.5)), v3scale(f0.r, 0.06), v3scale(f0.u, (TUNNEL.ceil - TUNNEL.floor) * k / 2 * 0.92),
          v3scale(f0.t, 0.4), [0.05, 0.1, 0.07], 0.05, [0.2, 1.5, 0.7]);
      }
      const beam = v3add(f0.p, v3scale(f0.u, TUNNEL.ceil * k - 0.4));
      M.box(beam, v3scale(f0.r, hw + 0.4), v3scale(f0.u, 0.5), v3scale(f0.t, 0.5), [0.2, 0.22, 0.25]);
      M.box(v3add(beam, v3scale(f0.u, -0.55)), v3scale(f0.r, hw), v3scale(f0.u, 0.07), v3scale(f0.t, 0.42),
        [0.05, 0.1, 0.07], 0.03, [0.25, 1.6, 0.9]);
      // beacons
      for (const side of [-1, 1]) {
        const c = v3add(beam, v3scale(f0.r, side * (hw - 0.6)));
        M.box(v3add(c, v3scale(f0.u, 0.7)), v3scale(f0.r, 0.14), v3scale(f0.u, 0.14), v3scale(f0.t, 0.14),
          [0.2, 0.05, 0.05], 0.04, [1.6, 0.1, 0.1]);
      }
      // floor line
      M.box(v3add(f0.p, v3scale(f0.u, TUNNEL.floor * k + 0.04)), v3scale(f0.r, hw), v3scale(f0.u, 0.03),
        v3scale(f0.t, 0.25), [0.06, 0.09, 0.07], 0, [0.3, 1.5, 0.8]);
    }
  }

  // start gantry
  if (Math.abs(s - 14) < DS / 2) {
    const hw = 3.3 * k;
    const beam = v3add(f0.p, v3scale(f0.u, TUNNEL.ceil * k - 0.5));
    M.box(beam, v3scale(f0.r, hw), v3scale(f0.u, 0.35), v3scale(f0.t, 0.4), [0.18, 0.19, 0.22]);
    M.box(v3add(beam, v3scale(f0.u, -0.4)), v3scale(f0.r, hw * 0.9), v3scale(f0.u, 0.06), v3scale(f0.t, 0.34),
      [0.1, 0.05, 0.05], 0.05, [1.4, 0.15, 0.1]);
  }
}

// ------------------------------------------------------------- fixtures ----
function buildFixtures(M) {
  const fixtures = {
    doorPanels: [], hatchPanels: [], bulkheads: [], breachPatches: [],
    plates: [], cargoSpots: [], sectionSpots: [],
  };

  // airlock doors (outer + inner per lock)
  for (const al of AIRLOCKS) {
    for (const ds of [al.s, al.s + al.chamber]) {
      const f = frameAt(ds);
      const k = profileBlend(ds);
      const hw = TUNNEL.hw * k;
      const h = (TUNNEL.ceil - TUNNEL.floor) * k;
      const yC = (TUNNEL.ceil + TUNNEL.floor) / 2 * k;
      // frame pillars + beam + threshold (static geometry)
      for (const side of [-1, 1]) {
        const c = v3add(f.p, v3add(v3scale(f.r, side * (hw - 0.28)), v3scale(f.u, yC)));
        M.box(c, v3scale(f.r, 0.42), v3scale(f.u, h / 2 + 0.3), v3scale(f.t, 0.55), [0.22, 0.235, 0.26]);
        M.box(v3add(c, v3scale(f.r, -side * 0.45)), v3scale(f.r, 0.05), v3scale(f.u, h / 2 * 0.9), v3scale(f.t, 0.5),
          [0.1, 0.08, 0.03], 0, [0.9, 0.6, 0.08]);
      }
      const beam = v3add(f.p, v3scale(f.u, TUNNEL.ceil * k - 0.25));
      M.box(beam, v3scale(f.r, hw + 0.2), v3scale(f.u, 0.35), v3scale(f.t, 0.55), [0.22, 0.235, 0.26]);
      M.box(v3add(f.p, v3scale(f.u, TUNNEL.floor * k + 0.03)), v3scale(f.r, hw), v3scale(f.u, 0.03),
        v3scale(f.t, 0.3), COL.hazardY);

      // two sliding panels per door (side=-1 panel sits at -x, slides -r)
      for (const side of [-1, 1]) {
        const w = hw + 0.14; // panel width: center -> wall
        const inward = v3scale(f.r, -side); // toward corridor center
        const center = v3add(f.p, v3add(v3scale(f.r, side * (w / 2 + 0.03)), v3scale(f.u, yC)));
        fixtures.doorPanels.push({
          s: ds, lock: al.name, side,
          pos: v3add(center, v3scale(inward, 0.15)),
          slideDir: f.r, slideDist: w * 0.98,
          half: [v3scale(f.r, w / 2), v3scale(f.u, h / 2 + 0.2), v3scale(f.t, 0.11)],
          statusPos: v3add(f.p, v3add(v3scale(f.r, side * (hw - 0.28)), v3scale(f.u, yC + h / 2 - 0.35))),
        });
      }
    }
  }

  // hatches (side=1 -> left wall (x=-3.6k), side=-1 -> right wall)
  for (const h of HATCHES) {
    const f = frameAt(h.s);
    const k = profileBlend(h.s);
    const side = h.side;
    const lat = -side * TUNNEL.hw * k;
    const yC = -0.15 * k;
    const center = v3add(f.p, v3add(v3scale(f.r, lat), v3scale(f.u, yC)));
    const inward = v3scale(f.r, side);
    fixtures.hatchPanels.push({
      s: h.s, side,
      pos: v3add(center, v3scale(inward, 0.15)),
      slideDir: f.u, slideDist: 2.45,
      half: [v3scale(f.t, 2.2), v3scale(f.r, 0.09), v3scale(f.u, 1.15)],
      outDir: v3scale(inward, -1),
    });
  }

  // emergency bulkheads
  for (const b of BULKHEADS) {
    const f = frameAt(b.s);
    const k = profileBlend(b.s);
    const hw = TUNNEL.hw * k + 0.25;
    const h = (TUNNEL.ceil - TUNNEL.floor) * k + 0.5;
    const yC = (TUNNEL.ceil + TUNNEL.floor) / 2 * k;
    fixtures.bulkheads.push({
      s: b.s, name: b.name,
      pos: v3add(f.p, v3scale(f.u, yC)),
      openPos: v3add(f.p, v3scale(f.u, yC + h + 0.3)),
      half: [v3scale(f.r, hw), v3scale(f.u, h / 2), v3scale(f.t, 0.16)],
    });
  }

  // breach patches (cover pre-cut wall holes)
  for (const bp of BREACH_POINTS) {
    const f0 = frameAt(bp.s - 2), f1 = frameAt(bp.s + 2);
    const k = profileBlend(bp.s);
    const edge = bp.side === 1 ? 6 : 2;
    const pa = PROFILE[edge], pb = PROFILE[(edge + 1) % 8];
    const A0 = fp(f0, pa[0] * k, pa[1] * k), B0 = fp(f0, pb[0] * k, pb[1] * k);
    const A1 = fp(f1, pa[0] * k, pa[1] * k);
    const mid = v3scale(v3add(v3add(A0, B0), A1), 1 / 3);
    const midB = v3scale(v3add(B0, A1), 0.5);
    const inward = v3norm(v3sub(frameAt(bp.s).p, v3scale(v3add(mid, midB), 0.5)));
    const edgeDir = v3norm(v3sub(B0, A0));
    const edgeH = v3len(v3sub(B0, A0));
    const segLen = v3len(v3sub(A1, frameAt(bp.s - 2).p)) || DS;
    fixtures.breachPatches.push({
      s: bp.s, side: bp.side,
      pos: v3add(v3scale(v3add(mid, midB), 0.5), v3scale(inward, 0.10)),
      outward: v3scale(inward, -1),
      inward,
      half: [v3scale(f0.t, segLen / 2 + 0.34), v3scale(inward, 0.09), v3scale(edgeDir, edgeH / 2 + 0.34)],
    });
  }

  // exterior hull plates (detach / re-attach drama, seen through windows)
  const R = rng(4242);
  for (let j = 0; j < 26; j++) {
    const s = 120 + R() * (pathLength() - 300);
    const f = frameAt(s);
    const k = profileBlend(s);
    const hk = hullKAt(s);
    const e = Math.floor(R() * 8);
    const tt = R();
    const pa = PROFILE[e], pb = PROFILE[(e + 1) % 8];
    const px = lerp(pa[0], pb[0], tt) * k * hk * 1.03;
    const py = lerp(pa[1], pb[1], tt) * k * hk * 1.03;
    const c = fp(f, px, py);
    const outward = v3norm(v3sub(c, f.p));
    const tang = v3norm(v3cross(outward, f.t));
    const upv = v3norm(v3cross(f.t, tang));
    const sx = 1.4 + R() * 3.2, sy = 0.14 + R() * 0.2, sz = 1.2 + R() * 2.6;
    fixtures.plates.push({
      s, pos: c, outward,
      half: [v3scale(tang, sx / 2), v3scale(outward, sy / 2), v3scale(f.t, sz / 2)],
      color: R() < 0.3 ? COL.hullRust : COL.hull,
    });
  }

  // cargo spawn spots
  const RC = rng(9001);
  // hangar: floating crates + canisters
  for (let j = 0; j < 64; j++) {
    const s = 24 + RC() * 210;
    const f = frameAt(s);
    const k = profileBlend(s);
    const lat = (RC() * 2 - 1) * (TUNNEL.hw * k - 2.2);
    const up = TUNNEL.floor * k + 1.2 + RC() * ((TUNNEL.ceil - TUNNEL.floor) * k - 2.6);
    const p = v3add(f.p, v3add(v3scale(f.r, lat), v3scale(f.u, up)));
    const sz = 0.7 + RC() * 1.5;
    fixtures.cargoSpots.push({
      zone: 'A', pos: p, size: [sz, sz * (0.7 + RC() * 0.6), sz], kind: RC() < 0.25 ? 'can' : 'crate',
      float: true,
      color: [[0.42, 0.40, 0.30], [0.30, 0.38, 0.42], [0.45, 0.33, 0.22], [0.32, 0.34, 0.38], [0.5, 0.42, 0.18]][Math.floor(RC() * 5)],
    });
  }
  // spine: floor / wall crates
  for (let j = 0; j < 34; j++) {
    const s = 300 + RC() * 1550;
    if (inAnySection(s, 10)) continue;
    const f = frameAt(s);
    const k = profileBlend(s);
    const lat = (RC() * 2 - 1) * (TUNNEL.hw * k - 1.4);
    const up = TUNNEL.floor * k + 0.6 + RC() * 0.8;
    const p = v3add(f.p, v3add(v3scale(f.r, lat), v3scale(f.u, up)));
    const sz = 0.6 + RC() * 1.1;
    fixtures.cargoSpots.push({
      zone: zoneAt(s).id, pos: p, size: [sz, sz * (0.8 + RC() * 0.5), sz], kind: RC() < 0.2 ? 'can' : 'crate',
      float: RC() < 0.35,
      color: [[0.38, 0.36, 0.28], [0.30, 0.34, 0.40], [0.42, 0.30, 0.22], [0.30, 0.32, 0.34]][Math.floor(RC() * 4)],
    });
  }
  // fore deck
  for (let j = 0; j < 10; j++) {
    const s = 1980 + RC() * 360;
    const f = frameAt(s);
    const k = profileBlend(s);
    const lat = (RC() * 2 - 1) * (TUNNEL.hw * k - 2.0);
    const up = TUNNEL.floor * k + 0.7 + RC() * 1.2;
    const p = v3add(f.p, v3add(v3scale(f.r, lat), v3scale(f.u, up)));
    const sz = 0.7 + RC() * 1.3;
    fixtures.cargoSpots.push({
      zone: 'E', pos: p, size: [sz, sz, sz], kind: RC() < 0.3 ? 'can' : 'crate', float: false,
      color: [0.36, 0.34, 0.30],
    });
  }

  // section spots (pivot etc.)
  for (const sec of SECTIONS) {
    const fTop = frameAt((sec.s0 + sec.s1) / 2);
    const k = profileBlend((sec.s0 + sec.s1) / 2);
    const pivot = v3add(fTop.p, v3scale(fTop.u, TUNNEL.ceil * k - 0.3));
    fixtures.sectionSpots.push({ s0: sec.s0, s1: sec.s1, kind: sec.kind, pivot });
  }

  return fixtures;
}

// ------------------------------------------------------------- main build ----
export function buildLevel() {
  const F = frames();
  const N = F.length;

  const staticM = new MeshBuf();
  const glassM = new MeshBuf();

  // which frame indices belong to sections  [a, b)
  const secRange = [];
  for (let si = 0; si < SECTIONS.length; si++) {
    const sec = SECTIONS[si];
    secRange.push([si, Math.round(sec.s0 / DS), Math.round(sec.s1 / DS)]);
  }
  function sectionIdxAt(i) {
    for (const [si, a, b] of secRange) if (i >= a && i < b) return si;
    return -1;
  }

  // static ranges: skip section indices
  let i = 0;
  while (i < N - 1) {
    if (sectionIdxAt(i) >= 0) { i++; continue; }
    let j = i;
    while (j < N - 1 && sectionIdxAt(j) < 0) j++;
    if (j > i) buildRange(staticM, glassM, i, j, {});
    i = j;
  }

  // section meshes (built with the same routine, isolated so they can move)
  const sectionMeshes = [];
  for (const [si, a, b] of secRange) {
    const sm = new MeshBuf();
    buildRange(sm, null, a, b, { noWindows: true, isSection: true });
    sectionMeshes.push({
      mesh: sm.finish(), i0: a, i1: b,
      s0: SECTIONS[si].s0, s1: SECTIONS[si].s1, kind: SECTIONS[si].kind,
    });
  }

  const fixtures = buildFixtures(staticM);

  return {
    static: staticM.finish(),
    glass: glassM.finish(),
    sections: sectionMeshes,
    fixtures,
  };
}

// ------------------------------------------------------- unit primitives ----
export function buildUnitBox() {
  // spans ±1 so instance-matrix scale == half-extent (sim convention)
  const M = new MeshBuf();
  M.box([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 1]);
  return M.finish();
}

export function buildUnitCylinder(seg = 14) {
  // radius 1, half-height 1 — instance scale maps to half-extents
  const M = new MeshBuf();
  const r = 1, h = 1;
  for (let j = 0; j < seg; j++) {
    const a0 = (j / seg) * Math.PI * 2, a1 = ((j + 1) / seg) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const n0 = [c0, 0, s0], n1 = [c1, 0, s1];
    M.quad([c0 * r, -h, s0 * r], [c1 * r, -h, s1 * r], [c1 * r, h, s1 * r], [c0 * r, h, s0 * r],
      v3norm(v3add(n0, n1)), [1, 1, 1]);
    // caps
    M.tri([0, h, 0], [c0 * r, h, s0 * r], [c1 * r, h, s1 * r], [0, 1, 0], [1, 1, 1]);
    M.tri([0, -h, 0], [c1 * r, -h, s1 * r], [c0 * r, -h, s0 * r], [0, -1, 0], [1, 1, 1]);
  }
  return M.finish();
}

export function buildUnitSphere(latSeg = 20, lonSeg = 30) {
  const M = new MeshBuf();
  const grid = [];
  for (let la = 0; la <= latSeg; la++) {
    const theta = (la / latSeg) * Math.PI;
    const row = [];
    for (let lo = 0; lo <= lonSeg; lo++) {
      const phi = (lo / lonSeg) * Math.PI * 2;
      const p = [
        Math.sin(theta) * Math.cos(phi),
        Math.cos(theta),
        Math.sin(theta) * Math.sin(phi),
      ];
      row.push(M.vert(p, p, [1, 1, 1]));
    }
    grid.push(row);
  }
  for (let la = 0; la < latSeg; la++) {
    for (let lo = 0; lo < lonSeg; lo++) {
      const a = grid[la][lo], b = grid[la][lo + 1], c = grid[la + 1][lo + 1], d = grid[la + 1][lo];
      M.I.push(a, b, c, a, c, d);
    }
  }
  return M.finish();
}