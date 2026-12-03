// ============================================================================
// sim.js — LEVEL 2 simulation: the collapsing megaship.
// Pure JS (no DOM/GPU). Owns: ship attitude (tumble/bank), gravity & pressure
// model, cargo physics, airlocks/hatches/bulkheads, hull breaches with
// decompression, swaying + detaching/re-attaching sections, exterior debris
// & asteroid strikes, fires, explosions, particle pools, light candidates and
// the six AI "ghost pilot" racers.
//
// Spaces:
//   ship-local  — everything fixed to the ship (corridor, crates, racers,
//                 interior particles). Rendered under the shipRoot matrix.
//   world       — Earth, stars, streaming debris, detached plates, external
//                 explosions. Rendered with identity model.
// ============================================================================

import {
  clamp, lerp, smoothstep, damp, rng, rr, pick, DEG,
  v3, v3add, v3sub, v3scale, v3dot, v3cross, v3len, v3norm, v3lerp, v3rotAxis,
  m4ident, m4mul, m4translation, m4rotZ, m4rotX, m4rotY, m4fromFrame, m4invert,
  m4xformPoint, m4xformDir,
  quatIdent, quatFromAxisAngle, quatMul, quatNormalize, quatIntegrate, quatToMat4,
} from './mathx.js';
import {
  frames, frameAt, pathLength, DS, zoneAt, corridorRadius, TUNNEL,
  START_S, FINISH_S, AIRLOCKS, HATCHES, BREACH_POINTS, SECTIONS,
  PHASES, TIMELINE_LOOP, phaseAt, phaseProgress, atmoFront, gravityAt,
  earthCenter, EARTH_RADIUS, SUN_DIR, relativeWind, profileAt,
} from './level.js';

export const MODE_GLOW = 0, MODE_SMOKE = 1, MODE_RING = 2, MODE_STREAK = 3;
const G0 = 9.8;

export const RACER_DEFS = [
  { name: 'VYPER',     color: [1.00, 0.22, 0.34], base: 30.5, skill: 1.00 },
  { name: 'NULL-9',    color: [0.20, 1.00, 0.80], base: 29.2, skill: 0.94 },
  { name: 'GHOSTLINE', color: [0.66, 0.52, 1.00], base: 31.4, skill: 1.04 },
  { name: 'ASHFALL',   color: [1.00, 0.66, 0.20], base: 28.6, skill: 0.90 },
  { name: 'KOBOLD',    color: [0.42, 0.66, 1.00], base: 30.0, skill: 0.97 },
  { name: 'MERCY-7',   color: [1.00, 0.42, 0.78], base: 29.6, skill: 0.99 },
];

// ------------------------------------------------------------- instance pool ----
export class InstPool {
  constructor(max) {
    this.max = max;
    this.data = new Float32Array(max * 24);
    this.count = 0;
  }
  reset() { this.count = 0; }
  // m: Float32Array(16) column-major; alb: [r,g,b]; em: [r,g,b] * intensity; blink Hz (0 = steady)
  push(m, alb, em, blink = 0) {
    if (this.count >= this.max) return;
    const d = this.data, o = this.count * 24;
    d[o] = m[0]; d[o + 1] = m[1]; d[o + 2] = m[2]; d[o + 3] = m[3];
    d[o + 4] = m[4]; d[o + 5] = m[5]; d[o + 6] = m[6]; d[o + 7] = m[7];
    d[o + 8] = m[8]; d[o + 9] = m[9]; d[o + 10] = m[10]; d[o + 11] = m[11];
    d[o + 12] = m[12]; d[o + 13] = m[13]; d[o + 14] = m[14]; d[o + 15] = m[15];
    d[o + 16] = alb[0]; d[o + 17] = alb[1]; d[o + 18] = alb[2]; d[o + 19] = 0;
    d[o + 20] = em[0]; d[o + 21] = em[1]; d[o + 22] = em[2]; d[o + 23] = blink;
    this.count++;
  }
}

export function matFromAxes(pos, a0, a1, a2) {
  const m = new Float32Array(16);
  m[0] = a0[0]; m[1] = a0[1]; m[2] = a0[2];
  m[4] = a1[0]; m[5] = a1[1]; m[6] = a1[2];
  m[8] = a2[0]; m[9] = a2[1]; m[10] = a2[2];
  m[12] = pos[0]; m[13] = pos[1]; m[14] = pos[2]; m[15] = 1;
  return m;
}
// box from center + 3 half-axis vectors
export function pushBoxAxes(pool, pos, h0, h1, h2, col, em = [0, 0, 0], blink = 0) {
  pool.push(matFromAxes(pos, h0, h1, h2), col, em, blink);
}
// box from quat + half extents
export function pushBoxQ(pool, pos, q, hx, hy, hz, col, em = [0, 0, 0], blink = 0) {
  pool.push(quatToMat4(q, [hx, hy, hz], pos), col, em, blink);
}
// thin box between two points (cables, struts)
export function pushBoxBetween(pool, p0, p1, thick, col, em = [0, 0, 0]) {
  const d = v3sub(p1, p0);
  const len = v3len(d);
  if (len < 1e-5) return;
  const c = v3scale(v3add(p0, p1), 0.5);
  const ax = v3scale(v3norm(d), len / 2);
  let ref = Math.abs(v3dot(v3norm(d), [0, 1, 0])) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const ay = v3scale(v3norm(v3cross(v3norm(d), ref)), thick / 2);
  const az = v3scale(v3norm(v3cross(v3norm(d), ay)), thick / 2);
  pool.push(matFromAxes(c, ax, ay, az), col, em);
}

// ------------------------------------------------------------- particles ----
class ParticlePool {
  constructor(max) {
    this.max = max; this.n = 0;
    const F = () => new Float32Array(max);
    this.px = F(); this.py = F(); this.pz = F();
    this.vx = F(); this.vy = F(); this.vz = F();
    this.s0 = F(); this.s1 = F();
    this.c0r = F(); this.c0g = F(); this.c0b = F(); this.c0a = F();
    this.c1r = F(); this.c1g = F(); this.c1b = F(); this.c1a = F();
    this.life = F(); this.age = F();
    this.drag = F(); this.grav = F();
    this.mode = new Uint8Array(max);
    this.stretch = F();
    this.addBuf = new Float32Array(max * 16); this.addN = 0;
    this.alphaBuf = new Float32Array(max * 16); this.alphaN = 0;
  }
  spawn(o) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.px[i] = o.p[0]; this.py[i] = o.p[1]; this.pz[i] = o.p[2];
    this.vx[i] = o.v[0]; this.vy[i] = o.v[1]; this.vz[i] = o.v[2];
    this.s0[i] = o.size0; this.s1[i] = o.size1 !== undefined ? o.size1 : o.size0;
    this.c0r[i] = o.c0[0]; this.c0g[i] = o.c0[1]; this.c0b[i] = o.c0[2]; this.c0a[i] = o.c0[3] !== undefined ? o.c0[3] : 1;
    const c1 = o.c1 || o.c0;
    this.c1r[i] = c1[0]; this.c1g[i] = c1[1]; this.c1b[i] = c1[2]; this.c1a[i] = c1[3] !== undefined ? c1[3] : this.c0a[i];
    this.life[i] = o.life; this.age[i] = 0;
    this.drag[i] = o.drag || 0; this.grav[i] = o.grav !== undefined ? o.grav : 1;
    this.mode[i] = o.mode || 0;
    this.stretch[i] = o.stretch || 0;
  }
  step(dt, gvec) {
    let i = 0;
    while (i < this.n) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) {
        const j = --this.n;
        if (j !== i) {
          this.px[i] = this.px[j]; this.py[i] = this.py[j]; this.pz[i] = this.pz[j];
          this.vx[i] = this.vx[j]; this.vy[i] = this.vy[j]; this.vz[i] = this.vz[j];
          this.s0[i] = this.s0[j]; this.s1[i] = this.s1[j];
          this.c0r[i] = this.c0r[j]; this.c0g[i] = this.c0g[j]; this.c0b[i] = this.c0b[j]; this.c0a[i] = this.c0a[j];
          this.c1r[i] = this.c1r[j]; this.c1g[i] = this.c1g[j]; this.c1b[i] = this.c1b[j]; this.c1a[i] = this.c1a[j];
          this.life[i] = this.life[j]; this.age[i] = this.age[j];
          this.drag[i] = this.drag[j]; this.grav[i] = this.grav[j];
          this.mode[i] = this.mode[j]; this.stretch[i] = this.stretch[j];
        }
        continue;
      }
      const dk = Math.exp(-this.drag[i] * dt);
      this.vx[i] = (this.vx[i] + gvec[0] * this.grav[i] * dt) * dk;
      this.vy[i] = (this.vy[i] + gvec[1] * this.grav[i] * dt) * dk;
      this.vz[i] = (this.vz[i] + gvec[2] * this.grav[i] * dt) * dk;
      this.px[i] += this.vx[i] * dt; this.py[i] += this.vy[i] * dt; this.pz[i] += this.vz[i] * dt;
      i++;
    }
  }
  fill() {
    this.addN = 0; this.alphaN = 0;
    for (let i = 0; i < this.n; i++) {
      const t = this.age[i] / this.life[i];
      const mode = this.mode[i];
      let a;
      if (mode === MODE_SMOKE) a = Math.min(1, t * 7) * Math.pow(1 - t, 1.2);
      else if (mode === MODE_RING) a = Math.pow(1 - t, 2.2);
      else if (mode === MODE_STREAK) a = Math.pow(1 - t, 1.6);
      else a = Math.pow(1 - t, 1.35);
      a *= this.c0a[i];
      if (a <= 0.003) continue;
      const size = lerp(this.s0[i], this.s1[i], t);
      const r = lerp(this.c0r[i], this.c1r[i], t);
      const g = lerp(this.c0g[i], this.c1g[i], t);
      const b = lerp(this.c0b[i], this.c1b[i], t);
      const buf = mode === MODE_SMOKE ? 'alpha' : 'add';
      const out = buf === 'add' ? this.addBuf : this.alphaBuf;
      let n = buf === 'add' ? this.addN : this.alphaN;
      if (n >= this.max) continue;
      const o = n * 16;
      out[o] = this.px[i]; out[o + 1] = this.py[i]; out[o + 2] = this.pz[i]; out[o + 3] = size;
      out[o + 4] = r; out[o + 5] = g; out[o + 6] = b; out[o + 7] = a;
      out[o + 8] = this.vx[i]; out[o + 9] = this.vy[i]; out[o + 10] = this.vz[i];
      out[o + 11] = mode; out[o + 12] = this.stretch[i]; out[o + 13] = 0; out[o + 14] = 0; out[o + 15] = 0;
      if (buf === 'add') this.addN++; else this.alphaN++;
    }
  }
}

// ------------------------------------------------------------- simulation ----
export class Simulation {
  constructor(fixtures) {
    this.R = rng(20261203);
    this.fixtures = fixtures;
    this.t = 0;
    this.L = pathLength();

    // ship attitude
    this.roll = 8 * DEG;
    this.rollRate = 0.4 * DEG;
    this.yawW = 0; this.pitchW = 0;
    this.shipRoot = m4ident();
    this.shipInv = m4ident();

    // camera hook (set by main)
    this.camWorld = [0, 2, -30];
    this.camS = 30;

    // state scalars
    this.shakeAmp = 0;
    this.hull = 84;
    this.explosionCount = 0;
    this.breachCount = 0;
    this.feed = [];
    this.lights = [];          // rebuilt each step: {p(world), c, rad, inten, pri}
    this.emerg = 0;            // emergency lighting 0..1
    this.power = 1;            // power flicker 0..1
    this.spinFactor = 0;

    // world pools
    this.pIn = new ParticlePool(4200);
    this.pOut = new ParticlePool(3600);

    // instance pools
    this.shipBoxes = new InstPool(1500);
    this.shipCyls = new InstPool(96);
    this.worldBoxes = new InstPool(1100);
    this.worldCyls = new InstPool(160);

    // ---- cargo ----
    this.crates = [];
    for (const spot of fixtures.cargoSpots) {
      this.crates.push({
        pos: spot.pos.slice(),
        vel: spot.float ? v3scale([this.R() * 2 - 1, this.R() * 2 - 1, this.R() * 2 - 1], rr(this.R, 0.1, 0.7)) : [0, 0, 0],
        q: quatFromAxisAngle(v3norm([this.R() * 2 - 1, this.R() * 2 - 1, this.R() * 2 - 1]), this.R() * 6.28),
        w: spot.float ? v3scale([this.R() * 2 - 1, this.R() * 2 - 1, this.R() * 2 - 1], rr(this.R, 0.05, 0.5)) : [0, 0, 0],
        hx: spot.size[0] / 2, hy: spot.size[1] / 2, hz: spot.size[2] / 2,
        kind: spot.kind, color: spot.color, float: spot.float, s: 0,
      });
    }
    // interior shards (breach/explosion debris) — ship-local, uncontained
    this.shards = [];

    // ---- doors ----
    this.locks = [];
    for (const al of AIRLOCKS) {
      const outer = { s: al.s, panels: [], openT: 0, target: 0 };
      const inner = { s: al.s + al.chamber, panels: [], openT: 0, target: 0 };
      for (const dp of fixtures.doorPanels) {
        if (Math.abs(dp.s - al.s) < 1) outer.panels.push({ spec: dp, openT: 0 });
        else if (Math.abs(dp.s - (al.s + al.chamber)) < 1) inner.panels.push({ spec: dp, openT: 0 });
      }
      this.locks.push({ name: al.name, s: al.s, chamber: al.chamber, outer, inner, state: 'idle', timer: 0, mal: 0 });
    }

    // ---- hatches / bulkheads / breaches ----
    this.hatches = fixtures.hatchPanels.map((spec) => ({ spec, openT: 0, target: 0, timer: rr(this.R, 4, 16), state: 'closed' }));
    this.bulkheads = fixtures.bulkheads.map((spec) => ({ spec, closedT: 0, state: 'open', timer: rr(this.R, 25, 60) }));
    this.breaches = fixtures.breachPatches.map((spec) => ({ spec, breached: false, sealT: 0, emitT: 0 }));

    // ---- sections ----
    this.sections = fixtures.sectionSpots.map((spot, i) => ({
      spot, meshIdx: i,
      state: 'attached',
      angle: 0, angVel: 0,
      angle2: 0, angVel2: 0,
      offset: [0, 0, 0], offVel: [0, 0, 0],
      timer: 0,
      axis: (() => {
        const f = frameAt((spot.s0 + spot.s1) / 2);
        return v3norm(v3cross(f.u, f.t));
      })(),
      attachLocal: (() => {
        const f = frameAt(spot.s0);
        const k = 1.0;
        return v3add(f.p, v3scale(f.u, TUNNEL.ceil * k - 0.3));
      })(),
      matrix: m4ident(),
    }));

    // ---- exterior debris ----
    this.debris = [];
    for (let i = 0; i < 130; i++) this.debris.push(this.newDebris(false, null));
    this.strikes = [];   // active strike projectiles

    // ---- exterior plates ----
    this.plates = fixtures.plates.map((spec) => ({
      spec,
      matLocal: matFromAxes(spec.pos, spec.half[0], spec.half[1], spec.half[2]),
      state: 'attached',
      pos: spec.pos.slice(),
      q: quatIdent(),
      w: [0, 0, 0],
      vel: [0, 0, 0],
      timer: 0,
    }));

    // ---- fires ----
    this.fires = [];
    this.fireTimer = 10;

    // ---- explosions / light flashes ----
    this.flashes = [];   // transient lights
    this.explosionTimer = 6;
    this.distantTimer = 4;
    this.strikeTimer = 7;
    this.sectionTimer = 12;
    this.bulkTimer = 30;
    this.hatchTimer = 8;
    this.loopFlag = false;

    // ---- racers ----
    this.heatT = 0;
    this.heatStart = 2.0;
    this.heatStartTime = 2.0;
    this.racers = RACER_DEFS.map((d, i) => this.newRacer(d, i));

    // ---- derived uniform-ish values ----
    this.uni = {
      time: 0, power: 1, emergency: 0,
      atmoAmount: 0, reentry: 0,
      fogColor: [0.05, 0.07, 0.10], fogDensity: 0.014,
      ambientSky: [0.16, 0.19, 0.26], ambientGround: [0.05, 0.05, 0.07], ambientInt: 1.0,
      gravityMag: 0, gravityDir: [0, -1, 0],
      pressure: 0, alt: 142, vel: 7.6, hull: 84,
      rollDeg: 0, tumbleRate: 0,
      phaseId: 0, phaseProg: 0,
      atmoFrontS: 2461,
      zoneName: '', zoneKind: 'space',
      earthCenter: earthCenter(0), earthRadius: EARTH_RADIUS,
      sunDir: SUN_DIR,
    };

    this.pushFeed('LEVEL 2 — LEVIATHAN-9 :: DESCENT SIMULATION ONLINE', 'info');
    this.pushFeed('6 GHOST PILOTS INBOUND — SPECTATE OR FLY (WASD)', 'info');
  }

  newRacer(def, i) {
    return {
      def, i,
      name: def.name, color: def.color,
      s: START_S - 14 - (i % 3) * 7 + Math.floor(i / 3) * 3.2,
      lat: ((i % 3) - 1) * 1.9 + rr(this.R, -0.4, 0.4),
      v: 0,
      state: 'grid',       // grid | race | wait | knocked | finished
      timer: 0,
      bank: 0, spin: 0, spinV: 0,
      seed: this.R() * 100,
      finishedTime: 0,
      pos: [0, 0, 0], mat: m4ident(),
      prevLat: 0,
    };
  }

  newDebris(far, strike) {
    const f = frameAt(rr(this.R, 100, this.L - 100));
    const perp = v3norm(v3cross(f.t, [0, 1, 0]));
    const perp2 = v3norm(v3cross(f.t, perp));
    const ang = this.R() * Math.PI * 2;
    const rad = far ? rr(this.R, 40, 380) : rr(this.R, 25, 300);
    const pos = v3add(f.p, v3add(v3scale(perp, Math.cos(ang) * rad), v3scale(perp2, Math.sin(ang) * rad)));
    const sz = strike ? rr(this.R, 1.2, 2.6) : rr(this.R, 0.4, 2.4);
    return {
      pos, vel: [0, 0, 0],
      q: quatFromAxisAngle(v3norm([this.R() * 2 - 1, this.R() * 2 - 1, this.R() * 2 - 1]), this.R() * 6.28),
      w: v3scale([this.R() * 2 - 1, this.R() * 2 - 1, this.R() * 2 - 1], rr(this.R, 0.2, 1.6)),
      hx: sz * rr(this.R, 0.5, 1), hy: sz * rr(this.R, 0.4, 0.9), hz: sz * rr(this.R, 0.5, 1.2),
      kind: this.R() < 0.6 ? 'rock' : 'chunk',
    };
  }

  pushFeed(msg, kind = 'info') {
    this.feed.push({ t: this.t, msg, kind });
    if (this.feed.length > 40) this.feed.shift();
    this.feedDirty = true;
  }

  // ------------------------------------------------------------ helpers ----
  nearestS(pos) {
    // path is z-monotonic; binary search frames by z
    const F = frames();
    let lo = 0, hi = F.length - 1;
    const z = pos[2];
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (F[mid].p[2] <= z) lo = mid; else hi = mid;
    }
    return F[lo].s;
  }

  // gravity vector (ship-local m/s^2) at ship-local position
  gravityAtPos(pos) {
    const s = this.nearestS(pos);
    const mag = G0 * gravityAt(s, this.t) * this.zoneGScale(s);
    if (mag < 0.02) return v3scale(this.gDirRaw, 0.02);
    return v3scale(this.gDirRaw, mag);
  }
  zoneGScale(s) {
    // extra pseudo-gravity during flat spin (centrifugal flavour)
    return 1 + this.spinFactor * 0.8;
  }

  breachNear(s, dist = 55) {
    for (const b of this.breaches) {
      if (b.breached && Math.abs(b.spec.s - s) < dist) return b;
    }
    return null;
  }

  openBreaches() { return this.breaches.filter((b) => b.breached).length; }

  addLight(pLocal, c, rad, inten, pri, isWorld = false) {
    const p = isWorld ? pLocal : m4xformPoint(this.shipRoot, pLocal);
    this.lights.push({ p, c, rad, inten, pri });
  }

  addShake(amount) {
    this.shakeAmp = Math.min(1.6, this.shakeAmp + amount);
  }
  shakeOffset() {
    const a = this.shakeAmp;
    if (a < 0.002) return v3(0, 0, 0);
    const t = this.t;
    return [
      Math.sin(t * 61.3) * Math.sin(t * 23.7) * a * 0.22,
      Math.sin(t * 53.1 + 2) * Math.sin(t * 31.3) * a * 0.22,
      Math.sin(t * 47.9 + 4) * Math.sin(t * 19.1) * a * 0.12,
    ];
  }

  // ------------------------------------------------------------ events ----
  triggerBreach(patch, silent = false) {
    const b = this.breaches.find((x) => x.spec === patch);
    if (!b || b.breached) return;
    b.breached = true;
    b.sealT = rr(this.R, 16, 34);
    this.breachCount++;
    this.hull = Math.max(21, this.hull - rr(this.R, 2.5, 5));
    const sp = patch;
    // blow the patch off (becomes shards)
    for (let i = 0; i < 10; i++) {
      this.shards.push({
        pos: v3add(sp.pos, v3scale(v3norm([this.R() * 2 - 1, this.R() * 2 - 1, this.R() * 2 - 1]), rr(this.R, 0, 0.8))),
        vel: v3add(v3scale(sp.outward, rr(this.R, 4, 14)), v3scale([this.R() * 2 - 1, this.R() * 2 - 1, this.R() * 2 - 1], 3)),
        q: quatIdent(), w: v3scale([this.R() * 2 - 1, this.R() * 2 - 1, this.R() * 2 - 1], rr(this.R, 2, 9)),
        hx: rr(this.R, 0.15, 0.6), hy: rr(this.R, 0.1, 0.4), hz: rr(this.R, 0.15, 0.5),
        life: rr(this.R, 4, 9), age: 0,
      });
    }
    // implosion flash + dust
    for (let i = 0; i < 26; i++) {
      this.pIn.spawn({
        p: v3add(sp.pos, v3scale([this.R() * 2 - 1, this.R() * 2 - 1, this.R() * 2 - 1], 0.6)),
        v: v3add(v3scale(sp.outward, rr(this.R, 6, 22)), v3scale([this.R() * 2 - 1, this.R() * 2 - 1, this.R() * 2 - 1], 4)),
        size0: rr(this.R, 0.2, 0.7), size1: rr(this.R, 0.5, 1.4),
        c0: [0.9, 0.95, 1.0, 0.9], c1: [0.4, 0.55, 0.8, 0],
        life: rr(this.R, 0.4, 1.1), drag: 1.2, grav: 0.2, mode: MODE_GLOW,
      });
    }
    if (!silent) {
      this.pushFeed(`⚠ HULL BREACH — SEC ${Math.round(sp.s / 10)} :: DECOMPRESSMENT`, 'crit');
    }
    this.addShake(clamp(1.2 - Math.abs(this.nearestS(sp.pos) - this.camS) / 220, 0.15, 1.2) * 0.7);
  }

  sealBreach(b) {
    b.breached = false;
    const sp = b.spec;
    for (let i = 0; i < 16; i++) {
      this.pIn.spawn({
        p: v3add(sp.pos, v3scale([this.R() * 2 - 1, this.R() * 2 - 1, this.R() * 2 - 1], 1.2)),
        v: v3scale([this.R() * 2 - 1, this.R() * 2 - 1, this.R() * 2 - 1], 2.5),
        size0: rr(this.R, 0.08, 0.2), size1: 0.02,
        c0: [1.0, 0.85, 0.4, 1], c1: [1.0, 0.4, 0.1, 0],
        life: rr(this.R, 0.25, 0.7), drag: 0.8, grav: 0.6, mode: MODE_GLOW,
      });
    }
    this.pushFeed(`AUTOSEAL ENGAGED — SEC ${Math.round(sp.s / 10)} RE-PATCHED`, 'info');
  }

  explode(posLocal, power = 1, opts = {}) {
    this.explosionCount++;
    this.hull = Math.max(21, this.hull - power * rr(this.R, 0.3, 0.9));
    const R = this.R;
    // flash light
    this.flashes.push({
      p: posLocal.slice(), c: [1.0, 0.75, 0.4], rad: 30 + power * 45,
      life: 0.32, age: 0, inten: 2.2 + power,
    });
    // fireball
    const nf = Math.floor(26 + power * 34);
    for (let i = 0; i < nf; i++) {
      const dir = v3norm([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1]);
      const sp = rr(R, 3, 16) * power;
      this.pIn.spawn({
        p: v3add(posLocal, v3scale(dir, rr(R, 0, 0.7))),
        v: v3scale(dir, sp),
        size0: rr(R, 0.7, 1.8) * (0.7 + power * 0.5), size1: rr(R, 2.2, 5.2) * (0.7 + power * 0.5),
        c0: [1.0, 0.92, 0.55, 1], c1: [0.9, 0.18, 0.03, 0],
        life: rr(R, 0.35, 0.95), drag: 2.2, grav: -0.12, mode: MODE_GLOW,
      });
    }
    // core flash
    this.pIn.spawn({
      p: posLocal.slice(), v: [0, 0, 0],
      size0: 3 + power * 5, size1: 9 + power * 12,
      c0: [1, 0.98, 0.9, 1], c1: [1, 0.6, 0.2, 0],
      life: 0.13, mode: MODE_GLOW,
    });
    // shockwave ring
    this.pIn.spawn({
      p: posLocal.slice(), v: [0, 0, 0],
      size0: 1.5, size1: 12 + power * 16,
      c0: [1, 0.8, 0.5, 0.85], c1: [1, 0.4, 0.15, 0],
      life: 0.5, mode: MODE_RING,
    });
    // sparks
    const ns = Math.floor(14 + power * 18);
    for (let i = 0; i < ns; i++) {
      const dir = v3norm([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1]);
      this.pIn.spawn({
        p: posLocal.slice(), v: v3scale(dir, rr(R, 6, 26) * power),
        size0: rr(R, 0.06, 0.16), size1: 0.03,
        c0: [1, 0.85, 0.4, 1], c1: [1, 0.3, 0.05, 0],
        life: rr(R, 0.5, 1.4), drag: 0.35, grav: 1, mode: MODE_GLOW,
      });
    }
    // smoke
    const nsm = Math.floor(6 + power * 8);
    for (let i = 0; i < nsm; i++) {
      const dir = v3norm([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1]);
      this.pIn.spawn({
        p: v3add(posLocal, v3scale(dir, rr(R, 0.4, 1.6))),
        v: v3add(v3scale(dir, rr(R, 1, 4)), [0, 1.2, 0]),
        size0: rr(R, 1.2, 2.4), size1: rr(R, 3.5, 7),
        c0: [0.16, 0.15, 0.15, 0.5], c1: [0.1, 0.1, 0.11, 0],
        life: rr(R, 2.5, 5.5), drag: 0.5, grav: -0.05, mode: MODE_SMOKE,
      });
    }
    // shards
    for (let i = 0; i < Math.floor(4 + power * 6); i++) {
      const dir = v3norm([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1]);
      this.shards.push({
        pos: posLocal.slice(), vel: v3scale(dir, rr(R, 5, 18)),
        q: quatIdent(), w: v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], rr(R, 3, 12)),
        hx: rr(R, 0.1, 0.45), hy: rr(R, 0.08, 0.3), hz: rr(R, 0.1, 0.4),
        life: rr(R, 3, 8), age: 0,
      });
    }
    // impulse on crates
    for (const c of this.crates) {
      const d = v3sub(c.pos, posLocal);
      const dist = v3len(d);
      const rad = 16 + power * 8;
      if (dist < rad && dist > 0.01) {
        const f = (1 - dist / rad) * (6 + power * 10);
        c.vel = v3add(c.vel, v3scale(v3norm(d), f));
        c.w = v3add(c.w, v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], f * 0.4));
      }
    }
    // impulse on racers
    for (const r of this.racers) {
      const rp = this.racerPos(r);
      const d = v3sub(rp, posLocal);
      const dist = v3len(d);
      if (dist < 13 + power * 5 && dist > 0.01 && r.state !== 'finished') {
        this.knockRacer(r, v3scale(v3norm(d), 9 + power * 7));
      }
    }
    // kick nearest section
    const sec = this.nearestSection(posLocal);
    if (sec && power > 0.7) {
      sec.angVel += rr(R, -1, 1) * 0.9 * power;
      sec.angVel2 += rr(R, -1, 1) * 0.5 * power;
      if (sec.state === 'attached') sec.state = 'swinging';
    }
    // chance to breach nearby hull
    if (!opts.noBreach && R() < 0.3 + power * 0.15) {
      const s = this.nearestS(posLocal);
      let best = null, bd = 70;
      for (const b of this.breaches) {
        if (b.breached) continue;
        const d = Math.abs(b.spec.s - s);
        if (d < bd) { bd = d; best = b.spec; }
      }
      if (best) this.triggerBreach(best);
    }
    // shake by distance to camera
    const camDist = v3len(v3sub(m4xformPoint(this.shipRoot, posLocal), this.camWorld));
    this.addShake(clamp(power * 1.4 - camDist / 130, 0, 1.3));
  }

  explodeWorld(posWorld, power = 1) {
    this.flashes.push({ p: posWorld.slice(), c: [1.0, 0.8, 0.5], rad: 40 + power * 60, life: 0.3, age: 0, inten: 2.4, world: true });
    const R = this.R;
    for (let i = 0; i < Math.floor(20 + power * 26); i++) {
      const dir = v3norm([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1]);
      this.pOut.spawn({
        p: v3add(posWorld, v3scale(dir, rr(R, 0, 1.5))),
        v: v3scale(dir, rr(R, 4, 26) * power),
        size0: rr(R, 0.8, 2.4), size1: rr(R, 3, 8) * power,
        c0: [1, 0.9, 0.55, 1], c1: [0.95, 0.25, 0.05, 0],
        life: rr(R, 0.4, 1.2), drag: 0.6, grav: 0, mode: MODE_GLOW,
      });
    }
    this.pOut.spawn({
      p: posWorld.slice(), v: [0, 0, 0], size0: 4 + power * 6, size1: 14 + power * 22,
      c0: [1, 0.95, 0.85, 1], c1: [1, 0.55, 0.2, 0], life: 0.16, mode: MODE_GLOW,
    });
    // detach nearby plates
    for (const pl of this.plates) {
      if (pl.state !== 'attached') continue;
      const wp = m4xformPoint(this.shipRoot, pl.spec.pos);
      if (v3len(v3sub(wp, posWorld)) < 30 + power * 20 && R() < 0.5) this.detachPlate(pl);
    }
    const camDist = v3len(v3sub(posWorld, this.camWorld));
    this.addShake(clamp(power * 1.2 - camDist / 220, 0, 1));
  }

  detachPlate(pl) {
    pl.state = 'free';
    pl.timer = rr(this.R, 9, 22);
    const R = this.R;
    const wp = m4xformPoint(this.shipRoot, pl.spec.pos);
    const wo = m4xformDir(this.shipRoot, pl.spec.outward);
    const wd = m4xformDir(this.shipRoot, frameAt(pl.spec.s).t);
    pl.pos = wp;
    pl.vel = v3add(v3scale(wo, rr(R, 2.5, 8)), v3add(v3scale(wd, rr(R, -2, 6)), v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], 2)));
    pl.w = v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], rr(R, 0.3, 1.4));
    pl.q = quatIdent();
    this.pushFeed(`HULL PLATE RELEASED — SEC ${Math.round(pl.spec.s / 10)}`, 'warn');
  }

  knockRacer(r, impulse) {
    if (r.state === 'finished') return;
    r.state = 'knocked';
    r.timer = rr(this.R, 1.2, 2.2);
    r.v = -rr(this.R, 4, 9);
    r.latImp = impulse;
    r.spinV = rr(this.R, -7, 7);
    // sparks at racer
    const p = this.racerPos(r);
    for (let i = 0; i < 18; i++) {
      const dir = v3norm([this.R() * 2 - 1, this.R() * 2 - 1, this.R() * 2 - 1]);
      this.pIn.spawn({
        p: p.slice(), v: v3scale(dir, rr(this.R, 4, 16)),
        size0: rr(this.R, 0.07, 0.18), size1: 0.03,
        c0: [1, 0.9, 0.5, 1], c1: [1, 0.4, 0.1, 0],
        life: rr(this.R, 0.4, 1.1), drag: 0.5, grav: 1, mode: MODE_GLOW,
      });
    }
    const camDist = v3len(v3sub(m4xformPoint(this.shipRoot, p), this.camWorld));
    this.addShake(clamp(0.5 - camDist / 90, 0, 0.5));
  }

  racerPos(r) {
    const f = frameAt(r.s);
    const up = f.u;
    const hover = r.state === 'knocked' ? 0.8 : 1.15;
    return v3add(f.p, v3add(v3scale(f.r, r.lat), v3scale(up, hover + Math.sin(this.t * 2.1 + r.seed) * 0.12)));
  }

  nearestSection(posLocal) {
    const s = this.nearestS(posLocal);
    let best = null, bd = 1e9;
    for (const sec of this.sections) {
      const d = Math.abs((sec.spot.s0 + sec.spot.s1) / 2 - s);
      if (d < bd) { bd = d; best = sec; }
    }
    return bd < 90 ? best : null;
  }

  // ------------------------------------------------------------ step ----
  step(dt) {
    dt = Math.min(dt, 0.05);
    this.t += dt;
    this.lights.length = 0;
    this.feedDirty = false;

    this.stepAttitude(dt);
    this.stepZones(dt);
    this.stepSchedule(dt);
    this.stepLocks(dt);
    this.stepHatchesBulkheads(dt);
    this.stepBreaches(dt);
    this.stepSections(dt);
    this.stepCrates(dt);
    this.stepShards(dt);
    this.stepDebris(dt);
    this.stepPlates(dt);
    this.stepFires(dt);
    this.stepFlashes(dt);
    this.stepRacers(dt);
    this.stepAmbientDust(dt);

    // particles
    const gPart = this.gravityAtPos(frameAt(this.camS).p);
    this.pIn.step(dt, gPart);
    this.pOut.step(dt, [0, 0, 0]);
    this.cullParticles();
    this.pIn.fill();
    this.pOut.fill();

    this.shakeAmp *= Math.exp(-3.2 * dt);
    this.writeInstances();
    this.updateUniforms();
  }

  // ------------------------------------------------------- attitude ----
  stepAttitude(dt) {
    const pp = phaseProgress(this.t);
    const ph = pp.phase;
    const R = this.R;
    const spinPhase = ph.id === 4;
    const targetRate = (spinPhase ? 13.5 : ph.rollRate) * DEG;
    this.rollRate = damp(this.rollRate, targetRate, spinPhase ? 0.8 : 0.25, dt);
    // gentle bank targeting outside of spin
    if (!spinPhase) {
      const bankTarget = ph.id >= 3 ? 40 * DEG : ph.id === 2 ? 15 * DEG : ph.id === 1 ? 5 * DEG : 0;
      let diff = ((bankTarget - this.roll + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      this.roll += diff * 0.08 * dt + this.rollRate * dt; // slow bank pull + drift
    } else {
      this.roll += this.rollRate * dt;
    }
    this.roll = ((this.roll % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    this.spinFactor = damp(this.spinFactor, spinPhase ? 1 : 0, 0.7, dt);

    // wobble (structural stress vibration)
    const amp = 0.4 + ph.reentry * 1.6 + this.spinFactor * 1.2;
    this.yawW = Math.sin(this.t * 0.21) * 1.6 * DEG * amp + Math.sin(this.t * 3.7) * 0.25 * DEG * this.shakeAmp;
    this.pitchW = Math.sin(this.t * 0.17 + 2.1) * 1.2 * DEG * amp + Math.sin(this.t * 4.3 + 1) * 0.25 * DEG * this.shakeAmp;

    // gravity direction in ship space: mostly keel-down, rotates with world
    // down as the ship tumbles (dramatic during flat spin)
    const rot = m4mul(m4rotZ(this.roll), m4mul(m4rotY(this.yawW), m4rotX(this.pitchW)));
    this.shipRoot = rot;
    this.shipInv = m4invert(rot) || m4ident();
    const worldDownLocal = m4xformDir(this.shipInv, [0, -1, 0]);
    const tilt = 0.22 + this.spinFactor * 0.78;
    this.gDirRaw = v3norm(v3lerp([0, -1, 0], worldDownLocal, tilt));
    this.gDirLocalNorm = this.gDirRaw;

    this.uni.rollDeg = this.roll / DEG;
    this.uni.tumbleRate = this.rollRate / DEG;
  }

  // ----------------------------------------------------------- zones ----
  stepZones(dt) {
    const ph = phaseAt(this.t);
    const pp = phaseProgress(this.t);
    const front = atmoFront(this.t);
    const camS = this.camS;
    const atmo = smoothstep(front - 240, front + 80, camS);
    this.uni.atmoAmount = atmo;
    this.uni.reentry = ph.reentry;
    this.uni.atmoFrontS = front;

    // fog + ambient by zone / phase
    const zone = zoneAt(camS);
    const emerg = clamp(ph.reentry * 0.7 + this.openBreaches() * 0.12 + (ph.id === 4 ? 0.3 : 0), 0, 1);
    this.emerg = damp(this.emerg, emerg, 1.2, dt);
    // power flicker
    const fl = Math.sin(this.t * 37) * Math.sin(this.t * 11.3) * Math.sin(this.t * 3.1);
    this.power = 1 - this.emerg * 0.25 * clamp(fl, 0, 1) - (this.spinFactor > 0.5 ? 0.12 : 0);

    if (zone.kind === 'space') {
      this.uni.fogColor = [0.035 + this.emerg * 0.05, 0.05 + this.emerg * 0.02, 0.08];
      this.uni.fogDensity = 0.011;
    } else {
      this.uni.fogColor = [0.10 + this.emerg * 0.10, 0.06, 0.05];
      this.uni.fogDensity = 0.020;
    }
    const skyMix = this.emerg;
    this.uni.ambientSky = [lerp(0.15, 0.30, skyMix), lerp(0.18, 0.14, skyMix), lerp(0.26, 0.10, skyMix)];
    this.uni.ambientGround = [0.045, 0.045, 0.055];
    this.uni.ambientInt = lerp(1.0, 0.72, skyMix) * this.power;

    // HUD scalars
    const T = ((this.t % TIMELINE_LOOP) + TIMELINE_LOOP) % TIMELINE_LOOP;
    this.uni.alt = ph.alt;
    this.uni.vel = ph.vel;
    this.uni.hull = this.hull;
    this.uni.pressure = this.pressureAt(camS);
    const gAtCam = G0 * gravityAt(camS, this.t) * this.zoneGScale(camS);
    this.uni.gravityMag = gAtCam / G0; // in g
    this.uni.gravityDir = this.gDirRaw;
    this.uni.zoneName = zone.name;
    this.uni.zoneKind = zone.kind;
    this.uni.phaseId = ph.id;
    this.uni.phaseProg = pp.prog;
    this.uni.time = this.t;
    this.uni.power = this.power;
    this.uni.emergency = this.emerg;
    this.uni.earthCenter = earthCenter(this.t);
    this.uni.exposure = 1.0;

    // timeline loop bookkeeping
    const wasLoop = this.loopFlag;
    this.loopFlag = T < (this.prevT || 0);
    this.prevT = T;
    if (this.loopFlag && !wasLoop) {
      this.pushFeed('SIM LOOP — DESCENT PROFILE RE-INITIALIZED', 'info');
      this.hull = 84;
      for (const b of this.breaches) if (b.breached) this.sealBreach(b);
      this.fires.length = 0;
      for (const sec of this.sections) { sec.state = 'attached'; sec.offset = [0, 0, 0]; sec.angle = 0; sec.angVel = 0; }
    }
  }

  pressureAt(s) {
    const zone = zoneAt(s);
    const front = atmoFront(this.t);
    const atmo = smoothstep(front - 240, front + 80, s);
    let p = zone.pressure * (0.35 + 0.65 * atmo);
    const b = this.breachNear(s, 70);
    if (b) p = lerp(p, 3.5, clamp(1 - Math.abs(b.spec.s - s) / 70, 0, 1) * 0.95);
    return Math.max(0, p);
  }

  // -------------------------------------------------------- schedule ----
  stepSchedule(dt) {
    const ph = phaseAt(this.t);
    const R = this.R;
    const T = this.t;

    // distant hull impacts (space phase flavor)
    this.distantTimer -= dt;
    if (this.distantTimer <= 0) {
      this.distantTimer = rr(R, 6, 14) * (ph.id === 0 ? 1.4 : 1);
      const s = rr(R, 200, this.L - 200);
      const f = frameAt(s);
      const p = v3add(f.p, v3scale(f.u, rr(R, -2, 2)));
      // world-space flash on the hull
      const wp = m4xformPoint(this.shipRoot, p);
      this.explodeWorld(wp, rr(R, 0.25, 0.6));
      if (R() < 0.3) this.pushFeed('IMPACT DETECTED ON HULL SHELL', 'warn');
    }

    // interior explosions
    this.explosionTimer -= dt;
    if (this.explosionTimer <= 0) {
      const rates = [16, 13, 9, 5.5, 3.6, 8];
      this.explosionTimer = rr(R, 0.7, 1.3) * rates[ph.id];
      if (ph.id >= 1) {
        const s = rr(R, 400, this.L - 150);
        const f = frameAt(s);
        const k = 1;
        const p = v3add(f.p, v3add(v3scale(f.r, rr(R, -2.4, 2.4) * k), v3scale(f.u, rr(R, -1.6, 1.4))));
        this.explode(p, rr(R, 0.6, 1.5), {});
        if (R() < 0.5) this.pushFeed(`FUEL LINE DETONATION — SEC ${Math.round(s / 10)}`, 'warn');
      }
    }

    // debris strikes (aimed at cargo / hull)
    this.strikeTimer -= dt;
    if (this.strikeTimer <= 0) {
      this.strikeTimer = rr(R, 5, 11) * (ph.id === 0 ? 1.5 : 1);
      this.launchStrike();
    }

    // section failures
    this.sectionTimer -= dt;
    if (this.sectionTimer <= 0) {
      this.sectionTimer = rr(R, 8, 16) * (ph.id >= 3 ? 0.6 : 1.4);
      const candidates = this.sections.filter((s) => s.state === 'attached' || s.state === 'swinging');
      if (candidates.length) {
        const sec = pick(R, candidates);
        sec.angVel += rr(R, -1.4, 1.4);
        sec.angVel2 += rr(R, -0.8, 0.8);
        if (sec.state === 'attached') sec.state = 'swinging';
        if (sec.spot.kind === 'detach' && R() < 0.55 && sec.state !== 'detached') {
          sec.state = 'detached';
          sec.timer = rr(R, 6, 14);
          sec.offVel = v3add(v3scale(this.gDirRaw, rr(R, -1.5, 0.5)), v3scale(frameAt(sec.spot.s0).r, rr(R, -1, 1)));
          this.pushFeed(`⚠ SECTION ${Math.round(sec.spot.s0 / 10)} DETACHED — TETHERED`, 'crit');
          this.addShake(0.5);
        }
      }
    }

    // bulkhead slams
    this.bulkTimer -= dt;
    if (this.bulkTimer <= 0) {
      this.bulkTimer = rr(R, 26, 55) * (ph.id >= 3 ? 0.55 : 1);
      const open = this.bulkheads.filter((b) => b.state === 'open');
      if (open.length) {
        const b = pick(R, open);
        b.state = 'slamming';
        b.timer = rr(R, 4, 9);
        this.pushFeed(`⚠ EMERGENCY BULKHEAD ${b.spec.name || ''} — SLAMMING SHUT`, 'crit');
      }
    }

    // hatch cycling
    this.hatchTimer -= dt;
    if (this.hatchTimer <= 0) {
      this.hatchTimer = rr(R, 5, 12) * (ph.id >= 2 ? 0.7 : 1.3);
      const h = pick(R, this.hatches);
      h.target = h.target > 0.5 ? 0 : 1;
      h.state = h.target > 0.5 ? 'opening' : 'closing';
      h.timer = rr(R, 4, 10);
      if (ph.id >= 3 && R() < 0.4) this.pushFeed(`PRESSURE VENT — HATCH SEC ${Math.round(h.spec.s / 10)} CYCLING`, 'info');
    }

    // fire ignition in atmospheric regions
    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
      this.fireTimer = rr(R, 9, 20);
      const front = atmoFront(this.t);
      if (ph.reentry > 0.25 && this.fires.length < 5) {
        const cands = [1380, 1450, 1520, 1610, 1690, 1780, 1860, 1960, 2120, 2240].filter((s) => s > front - 100);
        if (cands.length) {
          const s = pick(R, cands);
          const f = frameAt(s);
          const side = R() < 0.5 ? 1 : -1;
          const p = v3add(f.p, v3add(v3scale(f.r, side * rr(R, 1.8, 3.0)), v3scale(f.u, rr(R, -2.0, -0.6))));
          this.fires.push({ s, pos: p, life: rr(R, 14, 30), age: 0, intensity: rr(R, 0.7, 1.3), seed: R() * 100, emitT: 0 });
          this.pushFeed(`FIRE — DECK ${zoneAt(s).id}-${Math.round(s / 10)}`, 'warn');
        }
      }
    }
  }

  launchStrike() {
    const R = this.R;
    const ph = phaseAt(this.t);
    // target: hangar cargo (space side) or a hull point
    const targetHangar = R() < (ph.id <= 1 ? 0.65 : 0.3);
    let targetLocal, targetS;
    if (targetHangar) {
      targetS = rr(R, 50, 220);
      const f = frameAt(targetS);
      targetLocal = v3add(f.p, v3add(v3scale(f.r, rr(R, -5, 5)), v3scale(f.u, rr(R, -3, 3))));
    } else {
      targetS = rr(R, 350, this.L - 200);
      const f = frameAt(targetS);
      const side = R() < 0.5 ? 1 : -1;
      targetLocal = v3add(f.p, v3add(v3scale(f.r, side * 3.6 * profileAt(targetS)), v3scale(f.u, rr(R, -1, 1))));
    }
    const targetWorld = m4xformPoint(this.shipRoot, targetLocal);
    const f = frameAt(targetS);
    const aimWorld = m4xformDir(this.shipRoot, f.t);
    const spawnPos = v3add(targetWorld, v3add(v3scale(aimWorld, rr(R, 420, 650)), v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], 60)));
    this.strikes.push({
      pos: spawnPos,
      vel: v3scale(v3norm(v3sub(targetWorld, spawnPos)), rr(R, 240, 380)),
      targetWorld, targetLocal, targetS, targetHangar,
      hx: rr(R, 0.8, 1.8), hy: rr(R, 0.6, 1.4), hz: rr(R, 0.8, 2.0),
      q: quatIdent(), w: v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], 2),
      life: 6, age: 0,
    });
    this.pushFeed(targetHangar ? '⚠ DEBRIS TRACKING — CARGO BAY IMPACT INBOUND' : '⚠ DEBRIS TRACKING — HULL IMPACT INBOUND', 'warn');
  }

  // ------------------------------------------------------------ locks ----
  stepLocks(dt) {
    const R = this.R;
    const ph = phaseAt(this.t);
    // malfunction events
    for (const lock of this.locks) {
      if (lock.mal > 0) lock.mal -= dt;
      if (ph.id >= 3 && R() < dt * 0.02 && lock.state === 'idle' && lock.mal <= 0) {
        lock.mal = 4;
        lock.state = 'cycling';
        lock.timer = rr(R, 2.8, 4.2);
        this.pushFeed(`${lock.name} — PRESSURE CYCLE MALFUNCTION`, 'warn');
      }
    }

    for (const lock of this.locks) {
      const { outer, inner } = lock;
      // proximity: racers + camera
      let proxOut = false, proxIn = false, occupied = false;
      const consider = (ds) => {
        if (Math.abs(ds - outer.s) < 26) proxOut = true;
        if (Math.abs(ds - inner.s) < 26) proxIn = true;
        if (ds > outer.s + 1.5 && ds < inner.s - 1.5) occupied = true;
      };
      for (const r of this.racers) consider(r.s);
      consider(this.camS);

      switch (lock.state) {
        case 'idle':
          outer.target = 0; inner.target = 0;
          if (proxOut && lock.mal <= 0) { lock.state = 'outerOpen'; lock.timer = 0; }
          break;
        case 'outerOpen':
          inner.target = 0;
          lock.timer += dt;
          if (occupied) {
            outer.target = lock.timer > 1.0 ? 0 : 1;
            if (outer.openT < 0.05) { lock.state = 'cycling'; lock.timer = 0; }
          } else {
            outer.target = 1;
            if (!proxOut) { lock.state = 'cycling'; lock.timer = 0; }
          }
          break;
        case 'cycling':
          outer.target = 0; inner.target = 0;
          lock.timer += dt;
          // hiss during cycle when pressure differential
          const front = atmoFront(this.t);
          const differential = (outer.s < front) !== (inner.s < front) || this.breachNear(outer.s, 90);
          if (differential && R() < dt * 20) this.hissAt(outer.s);
          if (lock.timer > 1.6) { lock.state = 'innerOpen'; lock.timer = 0; }
          break;
        case 'innerOpen':
          inner.target = proxIn ? 1 : 0;
          if (proxOut && outer.openT < 0.1) { lock.state = 'outerOpen'; lock.timer = 0; }
          if (!proxIn) { lock.state = 'idle'; }
          break;
      }
      // panel animation
      for (const d of [outer, inner]) {
        d.openT = damp(d.openT, d.target, 2.2, dt);
        for (const p of d.panels) p.openT = d.openT;
      }
    }
  }

  hissAt(s) {
    const f = frameAt(s);
    for (let i = 0; i < 3; i++) {
      this.pIn.spawn({
        p: v3add(f.p, v3scale(f.r, rr(this.R, -3, 3))),
        v: v3scale([this.R() * 2 - 1, this.R() * 2 - 1, this.R() * 2 - 1], 3),
        size0: 0.3, size1: 1.2,
        c0: [0.7, 0.8, 0.95, 0.35], c1: [0.5, 0.6, 0.8, 0],
        life: rr(this.R, 0.4, 0.9), drag: 2, grav: 0, mode: MODE_GLOW,
      });
    }
  }

  // ------------------------------------------------- hatches & bulkheads ----
  stepHatchesBulkheads(dt) {
    for (const h of this.hatches) {
      h.timer -= dt;
      if (h.timer <= 0) {
        if (h.state === 'opening' || h.state === 'closing') {
          h.target = h.target > 0.5 ? 0 : 1;
          h.state = h.target > 0.5 ? 'opening' : 'closing';
          h.timer = rr(this.R, 5, 12);
        } else {
          h.target = h.target > 0.5 ? 0 : 1;
          h.state = h.target > 0.5 ? 'opening' : 'closing';
          h.timer = rr(this.R, 6, 16);
        }
      }
      h.openT = damp(h.openT, h.target, 1.4, dt);
    }
    for (const b of this.bulkheads) {
      switch (b.state) {
        case 'open':
          b.timer -= dt;
          b.closedT = damp(b.closedT, 0, 1.2, dt);
          if (b.timer <= 0) { b.state = 'slamming'; b.timer = rr(this.R, 4, 9); this.pushFeed(`⚠ BULKHEAD ${b.spec.name} — EMERGENCY CLOSE`, 'crit'); }
          break;
        case 'slamming':
          b.closedT = damp(b.closedT, 1, 7, dt);
          if (b.closedT > 0.95) {
            this.addShake(0.35);
            b.state = 'closed';
          }
          break;
        case 'closed':
          b.timer -= dt;
          b.closedT = 1;
          if (b.timer <= 0) b.state = 'opening';
          break;
        case 'opening':
          b.closedT = damp(b.closedT, 0, 0.8, dt);
          if (b.closedT < 0.03) { b.state = 'open'; b.timer = rr(this.R, 25, 60); }
          break;
      }
    }
  }

  // ------------------------------------------------------------ breaches ----
  stepBreaches(dt) {
    const R = this.R;
    for (const b of this.breaches) {
      if (!b.breached) continue;
      b.sealT -= dt;
      const sp = b.spec;
      // decompression stream
      b.emitT -= dt;
      if (b.emitT <= 0) {
        b.emitT = 0.012;
        for (let i = 0; i < 2; i++) {
          const jit = v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], 2.2);
          this.pIn.spawn({
            p: v3add(sp.pos, jit),
            v: v3add(v3scale(sp.outward, rr(R, 26, 48)), jit),
            size0: rr(R, 0.10, 0.3), size1: rr(R, 0.05, 0.12),
            c0: [0.75, 0.85, 1.0, 0.8], c1: [0.4, 0.55, 0.9, 0],
            life: rr(R, 0.3, 0.8), drag: 0.4, grav: 0, mode: MODE_STREAK, stretch: 2.2,
          });
        }
        // dust being pulled out
        if (R() < 0.5) {
          const f = frameAt(sp.s);
          const inwardP = v3add(sp.pos, v3add(v3scale(f.t, rr(R, -2, 2)), v3scale(f.u, rr(R, -1.5, 1.5))));
          this.pIn.spawn({
            p: inwardP,
            v: v3scale(sp.outward, rr(R, 8, 18)),
            size0: rr(R, 0.04, 0.1), size1: 0.03,
            c0: [0.6, 0.65, 0.75, 0.5], c1: [0.5, 0.55, 0.7, 0],
            life: rr(R, 0.5, 1.2), drag: 0.6, grav: 0.2, mode: MODE_GLOW,
          });
        }
      }
      // cold starlight shaft light
      this.addLight(sp.pos, [0.45, 0.6, 1.0], 20, 0.9, 1);
      if (b.sealT <= 0) this.sealBreach(b);
    }
  }

  // ---------------------------------------------------------- sections ----
  stepSections(dt) {
    const R = this.R;
    for (const sec of this.sections) {
      const k = 2.4, c = 0.28;
      // pendulum
      const acc = -k * Math.sin(sec.angle) - c * sec.angVel;
      sec.angVel += acc * dt;
      sec.angle += sec.angVel * dt;
      const acc2 = -k * 0.8 * Math.sin(sec.angle2) - c * sec.angVel2;
      sec.angVel2 += acc2 * dt;
      sec.angle2 += sec.angVel2 * dt;

      switch (sec.state) {
        case 'swinging':
          if (Math.abs(sec.angle) < 0.01 && Math.abs(sec.angVel) < 0.02 &&
              Math.abs(sec.angle2) < 0.01 && Math.abs(sec.angVel2) < 0.02) {
            sec.state = 'attached';
          }
          break;
        case 'detached':
          sec.timer -= dt;
          // drift on tether
          sec.offVel = v3add(sec.offVel, v3scale(this.gDirRaw, 0.35 * dt));
          sec.offset = v3add(sec.offset, v3scale(sec.offVel, dt));
          const offLen = v3len(sec.offset);
          if (offLen > 3.2) { sec.offset = v3scale(sec.offset, 3.2 / offLen); sec.offVel = v3scale(sec.offVel, 0.2); }
          sec.angVel += Math.sin(this.t * 0.7) * 0.05 * dt;
          if (sec.timer <= 0) {
            sec.state = 'reattaching';
            this.pushFeed(`SECTION ${Math.round(sec.spot.s0 / 10)} RE-ALIGNING FOR RE-SECURE`, 'info');
          }
          break;
        case 'reattaching':
          sec.offset = v3scale(sec.offset, Math.exp(-2.2 * dt));
          sec.offVel = v3scale(sec.offVel, Math.exp(-2.2 * dt));
          sec.angVel = damp(sec.angVel, 0, 1.6, dt);
          sec.angle = damp(sec.angle, 0, 1.2, dt);
          sec.angle2 = damp(sec.angle2, 0, 1.2, dt);
          sec.angVel2 = damp(sec.angVel2, 0, 1.6, dt);
          if (v3len(sec.offset) < 0.06 && Math.abs(sec.angle) < 0.03) {
            sec.state = 'attached';
            sec.offset = [0, 0, 0]; sec.offVel = [0, 0, 0];
            // clang: sparks at joints + shake
            const f = frameAt(sec.spot.s0);
            for (let i = 0; i < 14; i++) {
              this.pIn.spawn({
                p: v3add(f.p, v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], 2)),
                v: v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], 5),
                size0: rr(R, 0.06, 0.14), size1: 0.02,
                c0: [1, 0.9, 0.5, 1], c1: [1, 0.4, 0.1, 0],
                life: rr(R, 0.3, 0.8), drag: 0.6, grav: 1, mode: MODE_GLOW,
              });
            }
            this.addShake(0.3);
          }
          break;
      }

      // build section-local matrix: T(pivot) R(axis,angle) R(axis2,angle2) T(-pivot) T(offset)
      const piv = sec.spot.pivot;
      const axis2 = v3norm(v3cross(sec.axis, frameAt((sec.spot.s0 + sec.spot.s1) / 2).t));
      let m = m4translation(piv[0], piv[1], piv[2]);
      m = m4mul(m, quatToMat4(quatFromAxisAngle(sec.axis, sec.angle)));
      m = m4mul(m, quatToMat4(quatFromAxisAngle(axis2, sec.angle2)));
      m = m4mul(m, m4translation(-piv[0], -piv[1], -piv[2]));
      m = m4mul(m, m4translation(sec.offset[0], sec.offset[1], sec.offset[2]));
      sec.matrix = m;

      // tether cables when detached/swinging hard
      if (sec.state === 'detached' || (sec.state === 'swinging' && Math.abs(sec.angle) > 0.25)) {
        sec.cableEnd = m4xformPoint(m, sec.attachLocal);
        sec.cablePivot = piv;
      } else {
        sec.cableEnd = null;
      }
    }
  }

  // ------------------------------------------------------------ crates ----
  stepCrates(dt) {
    const R = this.R;
    for (const c of this.crates) {
      const g = this.gravityAtPos(c.pos);
      const s = this.nearestS(c.pos);
      c.s = s;
      const zone = zoneAt(s);
      const atmo = smoothstep(atmoFront(this.t) - 240, atmoFront(this.t) + 80, s);
      const drag = 0.02 + atmo * 0.10 + (c.float ? 0 : 0.05);
      c.vel = v3add(c.vel, v3scale(g, dt));
      const dk = Math.exp(-drag * dt);
      c.vel = v3scale(c.vel, dk);
      // gentle wander for floaters in vacuum
      if (atmo < 0.3 && c.float) {
        c.vel = v3add(c.vel, v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], 0.12 * dt));
      }
      c.pos = v3add(c.pos, v3scale(c.vel, dt));
      c.w = v3scale(c.w, Math.exp(-0.25 * dt));
      c.q = quatIntegrate(c.q, c.w, dt);

      // containment within corridor cross-section
      const f = frameAt(s);
      const d = v3sub(c.pos, f.p);
      let lat = v3dot(d, f.r), up = v3dot(d, f.u), fwd = v3dot(d, f.t);
      const rad = Math.max(c.hx, c.hy, c.hz) * 0.8;
      const Rmax = corridorRadius(s) - rad;
      const rr2 = lat * lat + up * up;
      if (rr2 > Rmax * Rmax) {
        const dist = Math.sqrt(rr2) || 1;
        const nx = lat / dist, ny = up / dist;
        lat = nx * Rmax; up = ny * Rmax;
        const vn = c.vel ? (v3dot(c.vel, f.r) * nx + v3dot(c.vel, f.u) * ny) : 0;
        if (vn > 0) {
          c.vel = v3sub(c.vel, v3add(v3scale(f.r, vn * nx * 1.45), v3scale(f.u, vn * ny * 1.45)));
          c.w = v3add(c.w, v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], vn * 0.4));
          if (vn > 4.5) {
            const p = v3add(f.p, v3add(v3scale(f.r, lat), v3scale(f.u, up)));
            for (let i = 0; i < 5; i++) {
              this.pIn.spawn({
                p, v: v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], 4),
                size0: rr(R, 0.05, 0.12), size1: 0.02,
                c0: [1, 0.85, 0.5, 1], c1: [1, 0.4, 0.1, 0],
                life: rr(R, 0.2, 0.6), drag: 1, grav: 1, mode: MODE_GLOW,
              });
            }
            if (Math.abs(s - this.camS) < 60) this.addShake(0.08);
          }
        }
        c.pos = v3add(f.p, v3add(v3scale(f.r, lat), v3add(v3scale(f.u, up), v3scale(f.t, fwd))));
      }
      // floor rest
      const floorY = TUNNEL.floor * (zone.profile) + rad;
      const upLocal = v3dot(v3sub(c.pos, f.p), f.u);
      const gDown = v3dot(g, f.u) < -1;
      if (gDown && upLocal < floorY + 0.06) {
        const pos2 = v3add(f.p, v3add(v3scale(f.r, v3dot(v3sub(c.pos, f.p), f.r)), v3add(v3scale(f.u, floorY), v3scale(f.t, v3dot(v3sub(c.pos, f.p), f.t)))));
        c.pos = pos2;
        const vl = v3dot(c.vel, f.u);
        if (vl < 0) c.vel = v3sub(c.vel, v3scale(f.u, vl * 1.2));
        // friction
        c.vel = v3add(c.vel, v3scale(v3sub(c.vel, v3add(v3scale(f.r, v3dot(c.vel, f.r)), v3scale(f.t, v3dot(c.vel, f.t)))), -2.2 * dt));
        c.w = v3scale(c.w, Math.exp(-1.5 * dt));
      }
    }
  }

  stepShards(dt) {
    const keep = [];
    for (const sh of this.shards) {
      sh.age += dt;
      if (sh.age > sh.life) continue;
      const g = this.gravityAtPos(sh.pos);
      sh.vel = v3add(sh.vel, v3scale(g, dt));
      sh.pos = v3add(sh.pos, v3scale(sh.vel, dt));
      sh.w = v3scale(sh.w, Math.exp(-0.2 * dt));
      sh.q = quatIntegrate(sh.q, sh.w, dt);
      keep.push(sh);
    }
    this.shards = keep.slice(-70);
  }

  // ------------------------------------------------------------ debris ----
  stepDebris(dt) {
    const R = this.R;
    const ph = phaseAt(this.t);
    const wind = relativeWind(this.t);
    const headF = frameAt(this.L * 0.5);
    const windDir = v3scale(headF.t, -1); // world streams past the ship

    // ambient debris
    for (const d of this.debris) {
      const target = v3add(v3scale(windDir, wind), v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], 4));
      d.vel = v3lerp(d.vel, target, 1 - Math.exp(-0.8 * dt));
      d.pos = v3add(d.pos, v3scale(d.vel, dt));
      d.q = quatIntegrate(d.q, d.w, dt);
      // recycle when behind or far
      const rel = v3sub(d.pos, headF.p);
      const along = v3dot(rel, headF.t);
      const radial = v3len(v3sub(rel, v3scale(headF.t, along)));
      if (along < -500 || radial > 700) {
        // respawn ahead of the ship
        const ahead = frameAt(rr(R, this.L * 0.3, this.L));
        const perp = v3norm(v3cross(ahead.t, [0, 1, 0]));
        const perp2 = v3norm(v3cross(ahead.t, perp));
        const ang = R() * Math.PI * 2;
        const rad2 = rr(R, 30, 340);
        d.pos = v3add(ahead.p, v3add(v3scale(perp, Math.cos(ang) * rad2), v3scale(perp2, Math.sin(ang) * rad2)));
        d.pos = v3add(d.pos, v3scale(ahead.t, rr(R, 500, 900)));
        d.vel = v3scale(windDir, wind);
        d.hx = rr(R, 0.4, 2.4); d.hy = rr(R, 0.3, 1.6); d.hz = rr(R, 0.4, 2.6);
      }
      // trail streaks during reentry
      if (ph.reentry > 0.4 && R() < dt * 6) {
        this.pOut.spawn({
          p: d.pos.slice(), v: v3scale(d.vel, 0.9),
          size0: rr(R, 0.15, 0.5), size1: 0.05,
          c0: [1, 0.7, 0.35, 0.8], c1: [1, 0.3, 0.1, 0],
          life: rr(R, 0.3, 0.8), mode: MODE_GLOW,
        });
      }
    }

    // plasma streaks (reentry)
    if (ph.reentry > 0.15) {
      const rate = ph.reentry * 90;
      if (R() < dt * rate) {
        const s = rr(R, 200, this.L);
        const f = frameAt(s);
        const perp = v3norm(v3cross(f.t, [0, 1, 0]));
        const perp2 = v3norm(v3cross(f.t, perp));
        const ang = R() * Math.PI * 2;
        const rad = rr(R, 8, 55);
        const start = v3add(f.p, v3add(v3scale(perp, Math.cos(ang) * rad), v3scale(perp2, Math.sin(ang) * rad)));
        start[0] += f.t[0] * rr(R, 150, 400); start[1] += f.t[1] * rr(R, 150, 400); start[2] += f.t[2] * rr(R, 150, 400);
        const vdir = v3scale(m4xformDir(this.shipRoot, v3scale(f.t, -1)), rr(R, 380, 720) * (0.5 + ph.reentry));
        this.pOut.spawn({
          p: start, v: vdir,
          size0: rr(R, 0.25, 0.9), size1: rr(R, 0.1, 0.3),
          c0: [1, 0.95, 0.8, 0.9], c1: [1, 0.45, 0.12, 0],
          life: rr(R, 0.5, 1.3), mode: MODE_STREAK, stretch: 3.2,
        });
      }
    }

    // strikes
    const keep = [];
    for (const st of this.strikes) {
      st.age += dt;
      st.pos = v3add(st.pos, v3scale(st.vel, dt));
      st.q = quatIntegrate(st.q, st.w, dt);
      // trail
      if (R() < dt * 50) {
        this.pOut.spawn({
          p: st.pos.slice(), v: v3scale(st.vel, 0.25),
          size0: rr(R, 0.4, 1.0), size1: 0.1,
          c0: [1, 0.85, 0.5, 0.9], c1: [1, 0.4, 0.15, 0],
          life: rr(R, 0.3, 0.7), mode: MODE_GLOW,
        });
      }
      const distT = v3len(v3sub(st.pos, st.targetWorld));
      if (distT < 10 || st.age > st.life) {
        this.impactStrike(st);
        continue;
      }
      keep.push(st);
    }
    this.strikes = keep;
  }

  impactStrike(st) {
    const R = this.R;
    this.explodeWorld(st.targetWorld, rr(R, 0.8, 1.4));
    if (st.targetHangar) {
      // scatter cargo inside
      const local = st.targetLocal;
      for (const c of this.crates) {
        const d = v3sub(c.pos, local);
        const dist = v3len(d);
        if (dist < 26 && dist > 0.01) {
          const f = (1 - dist / 26) * rr(R, 8, 18);
          c.vel = v3add(c.vel, v3scale(v3norm(d), f));
          c.w = v3add(c.w, v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], f * 0.6));
        }
      }
      this.pushFeed('⚠ ASTEROID STRIKE — CARGO SCATTERED', 'crit');
      // internal shockwave particles
      for (let i = 0; i < 30; i++) {
        const dir = v3norm([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1]);
        this.pIn.spawn({
          p: local.slice(), v: v3scale(dir, rr(R, 4, 16)),
          size0: rr(R, 0.1, 0.4), size1: rr(R, 0.3, 0.9),
          c0: [1, 0.8, 0.5, 0.9], c1: [1, 0.35, 0.1, 0],
          life: rr(R, 0.4, 1.0), drag: 1.4, grav: 0.1, mode: MODE_GLOW,
        });
      }
    } else {
      // hull strike: breach nearby patch if any
      let best = null, bd = 60;
      for (const b of this.breaches) {
        if (b.breached) continue;
        const d = Math.abs(b.spec.s - st.targetS);
        if (d < bd) { bd = d; best = b.spec; }
      }
      if (best && R() < 0.75) this.triggerBreach(best);
      else this.pushFeed('DEBRIS IMPACT — HULL SHELL', 'warn');
    }
  }

  // ------------------------------------------------------------ plates ----
  stepPlates(dt) {
    const R = this.R;
    for (const pl of this.plates) {
      if (pl.state === 'attached') continue;
      if (pl.state === 'free') {
        pl.timer -= dt;
        pl.pos = v3add(pl.pos, v3scale(pl.vel, dt));
        pl.q = quatIntegrate(pl.q, pl.w, dt);
        // gentle drag so they don't fly off forever
        pl.vel = v3scale(pl.vel, Math.exp(-0.05 * dt));
        if (pl.timer <= 0) { pl.state = 'returning'; pl.timer = 2.6; }
      } else if (pl.state === 'returning') {
        pl.timer -= dt;
        const target = m4xformPoint(this.shipRoot, pl.spec.pos);
        const k = 1 - Math.exp(-1.8 * dt);
        pl.pos = v3lerp(pl.pos, target, k);
        pl.q = quatNormalize(quatMul(pl.q, quatFromAxisAngle(v3norm([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1]), 0.4 * dt)));
        // thruster puffs
        if (R() < dt * 20) {
          this.pOut.spawn({
            p: v3add(pl.pos, v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], 1.5)),
            v: v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], 3),
            size0: 0.3, size1: 0.8,
            c0: [0.6, 0.8, 1, 0.6], c1: [0.4, 0.6, 1, 0],
            life: 0.4, mode: MODE_GLOW,
          });
        }
        if (pl.timer <= 0 || v3len(v3sub(pl.pos, target)) < 0.4) {
          pl.state = 'attached';
          pl.pos = pl.spec.pos.slice();
          pl.q = quatIdent();
        }
      }
    }
  }

  // -------------------------------------------------------------- fires ----
  stepFires(dt) {
    const R = this.R;
    const keep = [];
    for (const fire of this.fires) {
      fire.age += dt;
      if (fire.age > fire.life) {
        this.pushFeed(`FIRE OUT — DECK ${zoneAt(fire.s).id}-${Math.round(fire.s / 10)}`, 'info');
        continue;
      }
      const fadeIn = smoothstep(0, 3, fire.age);
      const fadeOut = smoothstep(fire.life, fire.life - 4, fire.age);
      const inten = fire.intensity * fadeIn * fadeOut;
      fire.emitT -= dt;
      if (fire.emitT <= 0) {
        fire.emitT = 0.03;
        const g = this.gravityAtPos(fire.pos);
        // flames rise against gravity
        const up = v3scale(v3norm(g), -1);
        const n = Math.ceil(2 + inten * 3);
        for (let i = 0; i < n; i++) {
          this.pIn.spawn({
            p: v3add(fire.pos, v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], 0.35)),
            v: v3add(v3scale(up, rr(R, 1.5, 4.5) * inten), v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], 0.8)),
            size0: rr(R, 0.4, 0.9) * inten, size1: rr(R, 0.1, 0.3),
            c0: [1, 0.75, 0.25, 0.95], c1: [0.9, 0.2, 0.02, 0],
            life: rr(R, 0.35, 0.8), drag: 1.2, grav: -0.25, mode: MODE_GLOW,
          });
        }
        if (R() < 0.5) {
          this.pIn.spawn({
            p: v3add(fire.pos, v3scale(up, rr(R, 1, 2))),
            v: v3add(v3scale(up, rr(R, 0.8, 2)), v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], 0.5)),
            size0: rr(R, 0.8, 1.6), size1: rr(R, 2.5, 4.5),
            c0: [0.14, 0.13, 0.13, 0.4], c1: [0.09, 0.09, 0.1, 0],
            life: rr(R, 2, 4.5), drag: 0.4, grav: -0.06, mode: MODE_SMOKE,
          });
        }
        if (R() < 0.3) {
          this.pIn.spawn({
            p: fire.pos.slice(),
            v: v3add(v3scale(up, rr(R, 3, 7)), v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], 2)),
            size0: rr(R, 0.05, 0.12), size1: 0.02,
            c0: [1, 0.8, 0.4, 1], c1: [1, 0.3, 0.05, 0],
            life: rr(R, 0.8, 1.8), drag: 0.3, grav: 0.9, mode: MODE_GLOW,
          });
        }
      }
      this.addLight(fire.pos, [1.0, 0.45, 0.12], 24 + inten * 10, 1.4 * inten * (0.75 + 0.25 * Math.sin(this.t * 13 + fire.seed)), 2);
      keep.push(fire);
    }
    this.fires = keep;
  }

  // ------------------------------------------------------------ flashes ----
  stepFlashes(dt) {
    const keep = [];
    for (const fl of this.flashes) {
      fl.age += dt;
      if (fl.age >= fl.life) continue;
      const k = 1 - fl.age / fl.life;
      this.lights.push({
        p: fl.world ? fl.p : m4xformPoint(this.shipRoot, fl.p),
        c: fl.c, rad: fl.rad * (0.6 + k * 0.4), inten: fl.inten * k * k, pri: 3,
      });
      keep.push(fl);
    }
    this.flashes = keep;
  }

  // ------------------------------------------------------------- dust ----
  stepAmbientDust(dt) {
    const R = this.R;
    if (R() < dt * 26) {
      const s = this.camS + rr(R, -90, 90);
      if (s > 0 && s < this.L) {
        const f = frameAt(s);
        const rad = corridorRadius(s) * 0.9;
        const ang = R() * Math.PI * 2;
        const p = v3add(f.p, v3add(v3scale(f.r, Math.cos(ang) * rad * R()), v3scale(f.u, Math.sin(ang) * rad * R() * 0.8)));
        const atmo = smoothstep(atmoFront(this.t) - 240, atmoFront(this.t) + 80, s);
        this.pIn.spawn({
          p,
          v: v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], atmo < 0.3 ? 0.25 : 0.6),
          size0: rr(R, 0.02, 0.055), size1: rr(R, 0.02, 0.05),
          c0: [0.75, 0.78, 0.85, atmo < 0.3 ? 0.30 : 0.42], c1: [0.7, 0.72, 0.8, 0],
          life: rr(R, 5, 11), drag: 0.02, grav: 1, mode: MODE_GLOW,
        });
      }
    }
  }

  // ------------------------------------------------------------ racers ----
  stepRacers(dt) {
    const R = this.R;
    this.heatT += dt;
    const ph = phaseAt(this.t);
    const front = atmoFront(this.t);

    for (const r of this.racers) {
      if (r.state === 'grid') {
        if (this.t >= this.heatStart) { r.state = 'race'; }
        else {
          r.pos = this.racerPos(r);
          r.mat = this.racerMatrix(r);
          continue;
        }
      }

      if (r.state === 'finished') {
        r.v = damp(r.v, 46, 0.8, dt);
        r.s += r.v * dt;
        if (r.s > this.L + 60) { r.s = this.L + 60; }
        r.pos = this.racerPos(r);
        r.mat = this.racerMatrix(r);
        this.racerEngineFX(r, dt);
        continue;
      }

      // curvature-based speed limit
      const f0 = frameAt(r.s);
      const f1 = frameAt(Math.min(this.L, r.s + 55));
      const bend = 1 - clamp(v3dot(f0.t, f1.t), -1, 1);
      let vTarget = r.def.base * (0.62 + 0.38 * (1 - smoothstep(0, 0.16, bend)));
      const z = zoneAt(r.s);
      if (z.profile > 1.8) vTarget *= 1.12;   // wide bays
      if (ph.id === 4) vTarget *= 0.82;        // spin chaos
      vTarget *= r.def.skill;

      // door / bulkhead blocking: only the NEAREST obstruction ahead counts
      let nearDs = 1e9, nearOpen = false;
      for (const lock of this.locks) {
        for (const d of [lock.outer, lock.inner]) {
          const ds = d.s - r.s;
          if (ds > 0.5 && ds < 34 && ds < nearDs) { nearDs = ds; nearOpen = d.openT >= 0.55; }
        }
      }
      for (const b of this.bulkheads) {
        const bs = b.spec.s - r.s;
        if (bs > 0.5 && bs < 26 && bs < nearDs) { nearDs = bs; nearOpen = b.closedT < 0.6; }
      }
      const blocked = nearDs < 1e9 && !nearOpen;
      if (blocked) {
        vTarget = 0;
        if (r.state === 'race') r.state = 'wait';
      } else if (r.state === 'wait') r.state = 'race';

      if (r.state === 'knocked') {
        r.timer -= dt;
        r.v = damp(r.v, 0, 1.4, dt);
        if (r.latImp) {
          const sideSign = Math.sign(v3dot(r.latImp, f0.r)) || 1;
          r.lat += sideSign * Math.min(3, v3len(r.latImp) * 0.12) * dt * 3;
        }
        r.spin += r.spinV * dt;
        r.spinV = damp(r.spinV, 0, 1.2, dt);
        if (r.timer <= 0) { r.state = 'race'; r.spin = 0; }
      } else {
        r.v = damp(r.v, vTarget, 1.15, dt);
        r.spin = damp(r.spin, 0, 2, dt);
      }

      r.s += r.v * dt;

      // lateral avoidance: crates
      let latTarget = 0;
      const f = frameAt(r.s);
      for (const c of this.crates) {
        const ds = c.s || this.nearestS(c.pos);
        const dS = ds - r.s;
        if (dS > -2 && dS < 24) {
          const d = v3sub(c.pos, f.p);
          const cl = v3dot(d, f.r), cu = v3dot(d, f.u);
          if (Math.abs(cl - r.lat) < 2.4 && Math.abs(cu - 1.1) < 2.4) {
            const push = (cl > r.lat ? -1 : 1) * (1 - dS / 24) * 2.2;
            latTarget += push;
            if (Math.abs(cl - r.lat) < 1.1 && r.state !== 'knocked') {
              // clip the crate
              const dirv = v3add(v3scale(f.t, Math.max(2, r.v * 0.6)), v3scale(f.r, push * 2));
              c.vel = v3add(c.vel, dirv);
              c.w = v3add(c.w, v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], 4));
              r.v *= 0.9;
              const p = v3add(f.p, v3add(v3scale(f.r, cl), v3scale(f.u, cu)));
              for (let i = 0; i < 6; i++) {
                this.pIn.spawn({
                  p: p.slice(), v: v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], 6),
                  size0: rr(R, 0.05, 0.12), size1: 0.02,
                  c0: [1, 0.85, 0.5, 1], c1: [1, 0.4, 0.1, 0],
                  life: rr(R, 0.2, 0.6), drag: 1, grav: 1, mode: MODE_GLOW,
                });
              }
            }
          }
        }
      }
      // racer separation
      for (const o of this.racers) {
        if (o === r) continue;
        const dS = o.s - r.s;
        if (Math.abs(dS) < 9 && Math.abs(o.lat - r.lat) < 2.2) {
          latTarget += (o.lat > r.lat ? -1 : 1) * 1.4 * (1 - Math.abs(dS) / 9);
          if (dS > 0 && dS < 5 && r.v > o.v) r.v = o.v * 0.96;
        }
      }
      // wobble (pilot noise, worse in chaos)
      const chaos = 0.35 + ph.reentry * 0.5 + this.spinFactor * 0.8;
      latTarget += Math.sin(this.t * 1.7 + r.seed * 3.1) * 0.5 * chaos;
      const Rmax = corridorRadius(r.s) - 1.0;
      latTarget = clamp(latTarget, -Rmax, Rmax);
      // hmm: latTarget is a delta; convert to absolute
      let latAbs = clamp(r.lat + latTarget, -Rmax, Rmax);
      const latVel = (latAbs - r.prevLat) / Math.max(dt, 1e-4);
      r.prevLat = r.lat;
      r.lat = damp(r.lat, latAbs, 2.6, dt);
      r.bank = damp(r.bank, clamp(-latVel * 0.055, -0.7, 0.7), 5, dt);

      r.pos = this.racerPos(r);
      r.mat = this.racerMatrix(r);

      // finish
      if (r.s >= FINISH_S && r.state !== 'finished') {
        r.state = 'finished';
        r.finishedTime = this.t;
        this.pushFeed(`★ ${r.name} CLEARS THE FORE DECK — RACE T+${this.fmtTime(Math.max(0, this.t - this.heatStartTime))}`, 'info');
        // finish burst
        const gf = frameAt(FINISH_S);
        for (let i = 0; i < 40; i++) {
          const dir = v3norm([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1]);
          this.pIn.spawn({
            p: v3add(gf.p, v3scale(dir, 1)),
            v: v3scale(dir, rr(R, 4, 14)),
            size0: rr(R, 0.15, 0.5), size1: rr(R, 0.4, 1),
            c0: [0.4, 1, 0.6, 0.9], c1: [0.2, 0.8, 1, 0],
            life: rr(R, 0.5, 1.2), drag: 1, grav: 0.2, mode: MODE_GLOW,
          });
        }
      }

      this.racerEngineFX(r, dt);
    }

    // heat reset
    const allFinished = this.racers.every((r) => r.state === 'finished' && r.s > this.L + 40);
    if (allFinished || this.heatT > 300) {
      this.resetHeat();
    }
  }

  resetHeat() {
    this.heatT = 0;
    this.heatStart = this.t + 3.0;
    this.heatStartTime = this.t;
    this.racers.forEach((r, i) => {
      r.s = START_S - 14 - (i % 3) * 7 + Math.floor(i / 3) * 3.2;
      r.lat = ((i % 3) - 1) * 1.9 + rr(this.R, -0.4, 0.4);
      r.v = 0; r.state = 'grid'; r.timer = 0; r.spin = 0; r.spinV = 0; r.finishedTime = 0;
      r.prevLat = r.lat;
    });
    this.pushFeed('NEW HEAT — GHOST PILOTS ON THE GRID', 'info');
  }

  fmtTime(t) {
    const m = Math.floor(t / 60), s = Math.floor(t % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  racerMatrix(r) {
    const f = frameAt(r.s);
    const bank = r.bank + r.spin;
    const right = v3rotAxis(f.r, f.t, bank);
    const up = v3rotAxis(f.u, f.t, bank);
    const pitchAxis = right;
    const fwd = v3rotAxis(f.t, pitchAxis, clamp(r.v * 0.0016, -0.05, 0.12) * (r.state === 'knocked' ? 3 : 1));
    return m4fromFrame(right, up, fwd, r.pos);
  }

  racerEngineFX(r, dt) {
    if (r.v < 2) return;
    const R = this.R;
    const f = frameAt(r.s);
    const back = v3scale(f.t, -1);
    const n = r.v > 20 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      if (R() < dt * (18 + r.v)) {
        const side = i === 0 ? -0.55 : 0.55;
        const p = v3add(r.pos, v3add(v3scale(f.t, -1.5), v3scale(f.r, side)));
        this.pIn.spawn({
          p, v: v3add(v3scale(back, rr(R, 8, 16) + r.v * 0.3), v3scale([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], 1)),
          size0: rr(R, 0.22, 0.4), size1: 0.05,
          c0: [0.55, 0.8, 1.0, 0.85], c1: [0.3, 0.5, 1.0, 0],
          life: rr(R, 0.18, 0.4), mode: MODE_GLOW,
        });
      }
    }
    // engine light
    this.addLight(r.pos, v3scale(r.def.color, 0.9), 11, 0.5 + r.v * 0.012, 1.5);
  }

  // -------------------------------------------------------- instances ----
  writeInstances() {
    const R = this.R;
    this.shipBoxes.reset();
    this.shipCyls.reset();
    this.worldBoxes.reset();
    this.worldCyls.reset();

    // --- crates & canisters (ship) ---
    for (const c of this.crates) {
      const m = quatToMat4(c.q, [c.hx, c.hy, c.hz], c.pos);
      if (c.kind === 'can') this.shipCyls.push(m, c.color, [0, 0, 0]);
      else this.shipBoxes.push(m, c.color, [0, 0, 0]);
    }
    // --- shards ---
    for (const sh of this.shards) {
      const m = quatToMat4(sh.q, [sh.hx, sh.hy, sh.hz], sh.pos);
      this.shipBoxes.push(m, [0.35, 0.33, 0.32], [0, 0, 0]);
    }
    // --- door panels + status lights ---
    for (const lock of this.locks) {
      for (const d of [lock.outer, lock.inner]) {
        for (const p of d.panels) {
          const spec = p.spec;
          const off = v3scale(spec.slideDir, spec.side * spec.slideDist * p.openT);
          const pos = v3add(spec.pos, off);
          pushBoxAxes(this.shipBoxes, pos, spec.half[0], spec.half[1], spec.half[2], [0.30, 0.32, 0.36]);
          // hazard stripe on panel edge (emissive, dim)
          // status light
          const open = d.openT;
          const cycling = lock.state === 'cycling';
          const col = open > 0.75 ? [0.15, 1.0, 0.35] : cycling ? [1.0, 0.55, 0.1] : [1.0, 0.12, 0.1];
          const blink = cycling ? 2.5 : 0;
          const em = v3scale(col, open > 0.75 ? 1.1 : 0.9);
          pushBoxAxes(this.shipBoxes, spec.statusPos,
            v3scale(spec.half[2], 0.16), v3scale(spec.half[2], 0.16), v3scale(spec.half[2], 0.16),
            [0.05, 0.05, 0.05], em, blink);
        }
      }
    }
    // --- hatch panels ---
    for (const h of this.hatches) {
      const spec = h.spec;
      const pos = v3add(spec.pos, v3scale(spec.slideDir, spec.slideDist * h.openT));
      pushBoxAxes(this.shipBoxes, pos, spec.half[0], spec.half[1], spec.half[2], [0.28, 0.30, 0.34]);
    }
    // --- bulkheads ---
    for (const b of this.bulkheads) {
      const spec = b.spec;
      const pos = v3lerp(spec.pos, spec.openPos, 1 - b.closedT);
      pushBoxAxes(this.shipBoxes, pos, spec.half[0], spec.half[1], spec.half[2], [0.32, 0.30, 0.28]);
      // warning stripe emissive when moving
      if (b.closedT > 0.02 && b.closedT < 0.98) {
        pushBoxAxes(this.shipBoxes, v3add(pos, v3scale(spec.half[2], 1.05)),
          v3scale(spec.half[0], 0.96), v3scale(spec.half[1], 0.06), v3scale(spec.half[2], 0.05),
          [0.1, 0.05, 0.02], [1.4, 0.5, 0.05], 3);
      }
    }
    // --- breach patches (hidden when blown) ---
    for (const b of this.breaches) {
      if (b.breached) continue;
      const sp = b.spec;
      pushBoxAxes(this.shipBoxes, sp.pos, sp.half[0], sp.half[1], sp.half[2], [0.27, 0.285, 0.32]);
    }
    // --- attached hull plates ---
    for (const pl of this.plates) {
      if (pl.state === 'attached') {
        const m = m4mul(this.shipRoot, pl.matLocal);
        this.worldBoxes.push(m, pl.spec.color, [0, 0, 0]);
      } else {
        // rotate the spec half-axes by the plate's current orientation
        const a0 = m4xformDir(qMat(pl.q), pl.spec.half[0]);
        const a1 = m4xformDir(qMat(pl.q), pl.spec.half[1]);
        const a2 = m4xformDir(qMat(pl.q), pl.spec.half[2]);
        const mat = matFromAxes(pl.pos, a0, a1, a2);
        this.worldBoxes.push(mat, pl.spec.color, [0, 0, 0]);
      }
    }
    // --- free debris + strikes (world) ---
    for (const d of this.debris) {
      const m = quatToMat4(d.q, [d.hx, d.hy, d.hz], d.pos);
      const col = d.kind === 'rock' ? [0.24, 0.22, 0.21] : [0.30, 0.29, 0.28];
      this.worldBoxes.push(m, col, [0, 0, 0]);
    }
    for (const st of this.strikes) {
      const m = quatToMat4(st.q, [st.hx, st.hy, st.hz], st.pos);
      this.worldBoxes.push(m, [0.35, 0.28, 0.22], [0.5, 0.25, 0.08]);
    }
    // --- racers (ship) ---
    for (const r of this.racers) {
      this.pushRacer(r);
    }
    // --- section tethers ---
    for (const sec of this.sections) {
      if (sec.cableEnd) {
        pushBoxBetween(this.shipBoxes, sec.cablePivot, sec.cableEnd, 0.09, [0.4, 0.42, 0.45], [0.05, 0.08, 0.1]);
        pushBoxBetween(this.shipBoxes, v3add(sec.cablePivot, [0.4, 0, 0]), v3add(sec.cableEnd, [0.4, 0, 0]), 0.07, [0.35, 0.37, 0.4], [0, 0, 0]);
      }
    }
  }

  pushRacer(r) {
    const m = r.mat;
    const col = r.def.color;
    // extract axes from matrix (columns)
    const rx = [m[0], m[1], m[2]], ux = [m[4], m[5], m[6]], fx = [m[8], m[9], m[10]];
    const pos = [m[12], m[13], m[14]];
    const P = (a, b, c) => v3add(pos, v3add(v3scale(rx, a), v3add(v3scale(ux, b), v3scale(fx, c))));
    const dim = r.state === 'finished' ? 1 : 1;
    // hull
    pushBoxAxes(this.shipBoxes, P(0, 0, 0), v3scale(rx, 0.42), v3scale(ux, 0.16), v3scale(fx, 1.5), [0.16, 0.17, 0.2]);
    // nose
    pushBoxAxes(this.shipBoxes, P(0, 0.02, 1.45), v3scale(rx, 0.3), v3scale(ux, 0.12), v3scale(fx, 0.55), v3scale(col, 0.55));
    // canopy
    pushBoxAxes(this.shipBoxes, P(0, 0.2, 0.45), v3scale(rx, 0.22), v3scale(ux, 0.14), v3scale(fx, 0.5), [0.1, 0.14, 0.2], [0.05, 0.12, 0.2]);
    // side pods
    for (const side of [-1, 1]) {
      pushBoxAxes(this.shipBoxes, P(side * 0.55, -0.02, -0.5), v3scale(rx, 0.16), v3scale(ux, 0.14), v3scale(fx, 0.85), [0.2, 0.21, 0.24]);
      // engine glow block
      pushBoxAxes(this.shipBoxes, P(side * 0.55, -0.02, -1.32), v3scale(rx, 0.12), v3scale(ux, 0.1), v3scale(fx, 0.06),
        [0.1, 0.1, 0.12], v3scale([0.4, 0.7, 1.2], 0.8 + Math.min(1.4, r.v * 0.045)), r.v > 3 ? 0 : 0);
    }
    // fin
    pushBoxAxes(this.shipBoxes, P(0, 0.28, -1.0), v3scale(rx, 0.05), v3scale(ux, 0.26), v3scale(fx, 0.4), v3scale(col, 0.7));
  }

  // ---------------------------------------------------------- uniforms ----
  updateUniforms() {
    // racer lights are added in racerEngineFX; sort & cap in renderer main.
  }

  cullParticles() {
    // interior particles: kill far strays
    const L = this.L;
    let i = 0;
    const pool = this.pIn;
    while (i < pool.n) {
      const z = pool.pz[i];
      const x = pool.px[i], y = pool.py[i];
      const far = z < -150 || z > L + 150 || (x * x + y * y) > 3600;
      if (far) {
        const j = --pool.n;
        if (j !== i) {
          pool.px[i] = pool.px[j]; pool.py[i] = pool.py[j]; pool.pz[i] = pool.pz[j];
          pool.vx[i] = pool.vx[j]; pool.vy[i] = pool.vy[j]; pool.vz[i] = pool.vz[j];
          pool.s0[i] = pool.s0[j]; pool.s1[i] = pool.s1[j];
          pool.c0r[i] = pool.c0r[j]; pool.c0g[i] = pool.c0g[j]; pool.c0b[i] = pool.c0b[j]; pool.c0a[i] = pool.c0a[j];
          pool.c1r[i] = pool.c1r[j]; pool.c1g[i] = pool.c1g[j]; pool.c1b[i] = pool.c1b[j]; pool.c1a[i] = pool.c1a[j];
          pool.life[i] = pool.life[j]; pool.age[i] = pool.age[j];
          pool.drag[i] = pool.drag[j]; pool.grav[i] = pool.grav[j];
          pool.mode[i] = pool.mode[j]; pool.stretch[i] = pool.stretch[j];
        }
        continue;
      }
      i++;
    }
    // exterior particles: kill far from ship center
    const q = this.pOut;
    i = 0;
    const c = [0, 0, this.L / 2];
    while (i < q.n) {
      const dx = q.px[i] - c[0], dy = q.py[i] - c[1], dz = q.pz[i] - c[2];
      if (dx * dx + dy * dy + dz * dz > 2200 * 2200) {
        const j = --q.n;
        if (j !== i) {
          q.px[i] = q.px[j]; q.py[i] = q.py[j]; q.pz[i] = q.pz[j];
          q.vx[i] = q.vx[j]; q.vy[i] = q.vy[j]; q.vz[i] = q.vz[j];
          q.s0[i] = q.s0[j]; q.s1[i] = q.s1[j];
          q.c0r[i] = q.c0r[j]; q.c0g[i] = q.c0g[j]; q.c0b[i] = q.c0b[j]; q.c0a[i] = q.c0a[j];
          q.c1r[i] = q.c1r[j]; q.c1g[i] = q.c1g[j]; q.c1b[i] = q.c1b[j]; q.c1a[i] = q.c1a[j];
          q.life[i] = q.life[j]; q.age[i] = q.age[j];
          q.drag[i] = q.drag[j]; q.grav[i] = q.grav[j];
          q.mode[i] = q.mode[j]; q.stretch[i] = q.stretch[j];
        }
        continue;
      }
      i++;
    }
  }
}

// small helper: mat3-ish rotation matrix from quat (for axis rotation)
function qMat(q) {
  const [x, y, z, w] = q;
  const m = new Float32Array(16);
  m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y + z * w); m[2] = 2 * (x * z - y * w);
  m[4] = 2 * (x * y - z * w); m[5] = 1 - 2 * (x * x + z * z); m[6] = 2 * (y * z + x * w);
  m[8] = 2 * (x * z + y * w); m[9] = 2 * (y * z - x * w); m[10] = 1 - 2 * (x * x + y * y);
  m[15] = 1;
  return m;
}