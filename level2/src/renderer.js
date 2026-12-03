// ============================================================================
// renderer.js — camera rig for the Level 2 demo.
//
// FlyCamera: Unreal-style WASD fly camera that lives in the ship's local
// path frame (s = distance along the corridor spine, lat/up = offsets),
// with free mouse-look (yaw/pitch). The ship's tumble/roll is applied on
// top, so the whole view rolls with the collapsing hull. A spectate-follow
// mode trails the leading ghost pilot; any movement input disengages it.
//
// Produces the `cam` object consumed by gpucore.Renderer.render():
//   { view, proj, viewProj, pos, right, up, fwd, aspect, tanHalfFov }
// ============================================================================

import {
  clamp, damp,
  v3add, v3scale, v3cross, v3norm,
  m4perspective, m4lookAt, m4mul, m4xformPoint, m4xformDir,
} from './mathx.js';
import { frameAt, pathLength, TUNNEL, START_S } from './level.js';

const PITCH_LIM = 1.45;          // ~83°, keeps lookAt well-conditioned
const FOV_Y = 74 * Math.PI / 180;

export class FlyCamera {
  constructor(sim) {
    this.sim = sim;
    this.s = START_S - 30;
    this.lat = 0;
    this.up = 0.1;
    this.yaw = 0;
    this.pitch = 0;
    this.follow = true;          // spectate the AI race by default
    this.speedBase = 15;
    this.speedBoost = 42;
    this.vel = 0;                // smoothed speed for the HUD
    this.aspect = 16 / 9;
    this.near = 0.1;
    this.far = 30000;            // Earth is ~7200 units across the sky
    this._f = frameAt(this.s);
    this.out = {
      view: new Float32Array(16),
      proj: new Float32Array(16),
      viewProj: new Float32Array(16),
      pos: [0, 0, 0],
      right: [1, 0, 0],
      up: [0, 1, 0],
      fwd: [0, 0, 1],
      aspect: this.aspect,
      tanHalfFov: Math.tan(FOV_Y / 2),
    };
  }

  lookDelta(dx, dy) {
    this.yaw -= dx * 0.0021;
    this.pitch = clamp(this.pitch - dy * 0.0021, -PITCH_LIM, PITCH_LIM);
    if (this.yaw > Math.PI) this.yaw -= Math.PI * 2;
    if (this.yaw < -Math.PI) this.yaw += Math.PI * 2;
  }

  wheelDelta(d) {
    this.speedBase = clamp(this.speedBase * (d > 0 ? 0.85 : 1.18), 5, 60);
  }

  reset() {
    this.s = START_S - 30; this.lat = 0; this.up = 0.1;
    this.yaw = 0; this.pitch = 0; this.follow = true;
  }

  leaderRacer() {
    const racers = this.sim.racers;
    let best = null;
    for (const r of racers) {
      if (r.state === 'finished') continue;
      if (!best || r.s > best.s) best = r;
    }
    if (!best) {
      for (const r of racers) {
        if (!best || r.finishedTime < best.finishedTime) best = r;
      }
    }
    return best;
  }

  // input: { fwd, back, left, right, up, down, boost } (bools)
  update(dt, input) {
    const sim = this.sim;
    const L = pathLength();
    const moving = !!(input.fwd || input.back || input.left || input.right || input.up || input.down);
    if (moving && this.follow) this.follow = false;

    if (this.follow) {
      const best = this.leaderRacer();
      if (best) {
        const ts = best.s - 11;
        const tlat = best.lat * 0.75;
        const tup = 0.85;
        this.s = damp(this.s, ts, 2.4, dt);
        this.lat = damp(this.lat, tlat, 2.4, dt);
        this.up = damp(this.up, tup, 2.4, dt);
        // ease the look back toward the corridor axis while spectating
        this.yaw = damp(this.yaw, 0, 0.9, dt);
        this.pitch = damp(this.pitch, 0, 0.9, dt);
      }
    }

    if (moving) {
      const f = frameAt(this.s);
      const spd = input.boost ? this.speedBoost : this.speedBase;
      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
      // ship-local look direction from yaw/pitch in the path frame
      const dirT = cp * cy, dirR = sy * cp, dirU = sp;
      this.s = clamp(this.s + dirT * spd * dt, 6, L - 6);
      this.lat = clamp(this.lat + dirR * spd * dt, -(TUNNEL.hw - 0.6), TUNNEL.hw - 0.6);
      this.up = clamp(
        this.up + dirU * spd * dt + ((input.up ? 1 : 0) - (input.down ? 1 : 0)) * spd * 0.75 * dt,
        TUNNEL.floor + 0.55, TUNNEL.ceil - 0.5,
      );
      this.vel = damp(this.vel, spd, 7, dt);
    } else {
      this.vel = damp(this.vel, 0, 7, dt);
    }

    // ---- world-space camera ----
    const f = this._f = frameAt(this.s);
    const posLocal = v3add(f.p, v3add(v3scale(f.r, this.lat), v3scale(f.u, this.up)));
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const dirLocal = v3add(
      v3add(v3scale(f.t, cp * cy), v3scale(f.r, sy * cp)),
      v3scale(f.u, sp),
    );

    let posW = m4xformPoint(sim.shipRoot, posLocal);
    let dirW = v3norm(m4xformDir(sim.shipRoot, dirLocal));
    const upW = v3norm(m4xformDir(sim.shipRoot, f.u));

    // impact shake (deterministic sine noise, no allocation)
    const a = sim.shakeAmp;
    if (a > 0.004) {
      const t = sim.t;
      const nx = Math.sin(t * 37.3) + 0.5 * Math.sin(t * 91.7 + 1.3);
      const ny = Math.sin(t * 43.9 + 2.1) + 0.5 * Math.sin(t * 83.1 + 0.7);
      const nz = Math.sin(t * 31.7 + 4.2) + 0.5 * Math.sin(t * 97.3 + 2.9);
      posW = v3add(posW, v3scale([nx, ny, nz], a * 0.05));
      dirW = v3norm(v3add(dirW, v3scale([ny * 0.4, nz * 0.4, nx * 0.4], a * 0.02)));
    }

    const out = this.out;
    out.proj = m4perspective(FOV_Y, this.aspect, this.near, this.far);
    out.view = m4lookAt(posW, v3add(posW, dirW), upW);
    out.viewProj = m4mul(out.proj, out.view);
    // camera axes live in the view matrix rows (column-major storage)
    const V = out.view;
    out.right = [V[0], V[4], V[8]];
    out.up = [V[1], V[5], V[9]];
    out.fwd = [-V[2], -V[6], -V[10]];
    out.pos = posW;
    out.aspect = this.aspect;
    out.tanHalfFov = Math.tan(FOV_Y / 2);
    return out;
  }
}