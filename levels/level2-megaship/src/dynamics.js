// Dynamic chaos systems for Level 2 (all simulated in SHIP-LOCAL space).
import * as THREE from 'three/webgpu';
import { offsetPoly, ringGeometry } from './builder.js';
import { TUNNEL, GALLERY } from './level.js';
import { newFrame } from './track.js';
import { rng } from './textures.js';

const R = rng(777);
const rand = (a, b) => a + (b - a) * R();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const smooth = (t) => t * t * (3 - 2 * t);

// ============================================================ sprite particles
class SpritePool {
  constructor(parent, max, mat) {
    this.max = max;
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    const c = new Float32Array(max * 3);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(c, 3);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    parent.add(this.mesh);
    this.p = [];
    for (let i = 0; i < max; i++) this.p.push({ alive: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), col: new THREE.Color() });
    this.cursor = 0;
    this.mesh.count = 0;
  }
  emit(o) {
    let p = null;
    for (let k = 0; k < this.max; k++) {
      const c = (this.cursor + k) % this.max;
      if (!this.p[c].alive) { p = this.p[c]; this.cursor = (c + 1) % this.max; break; }
    }
    if (!p) { p = this.p[this.cursor]; this.cursor = (this.cursor + 1) % this.max; }
    p.alive = true;
    p.pos.copy(o.pos); p.vel.copy(o.vel || _v.set(0, 0, 0));
    p.life = 0; p.maxLife = o.life || 1;
    p.s0 = o.size0 ?? 1; p.s1 = o.size1 ?? p.s0;
    p.col.copy(o.color || new THREE.Color(1, 1, 1));
    p.rot = o.rot ?? R() * Math.PI * 2; p.rotV = o.rotV ?? 0;
    p.drag = o.drag ?? 0; p.grav = o.grav || null;
    p.stretch = o.stretch || 0; p.width = o.width || 0.15;
    p.fadeIn = o.fadeIn ?? 0.05;
    return p;
  }
  update(dt, camPos, camQuat) {
    let n = 0;
    const view = _v2, axis = _v3;
    for (const p of this.p) {
      if (!p.alive) continue;
      p.life += dt;
      if (p.life >= p.maxLife) { p.alive = false; continue; }
      if (p.grav) p.vel.addScaledVector(p.grav, dt);
      if (p.drag) p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.pos.addScaledVector(p.vel, dt);
      p.rot += p.rotV * dt;
      const t = p.life / p.maxLife;
      const size = p.s0 + (p.s1 - p.s0) * t;
      const a = Math.min(1, t / p.fadeIn) * (1 - t) * (1 - t);
      if (p.stretch) {
        const sp = p.vel.length();
        axis.copy(p.vel).multiplyScalar(1 / Math.max(1e-4, sp));
        view.copy(camPos).sub(p.pos).normalize();
        const right = _v.crossVectors(axis, view).normalize();
        const len = Math.max(size, sp * p.stretch);
        const nrm = new THREE.Vector3().crossVectors(right, axis);
        _m.makeBasis(right.multiplyScalar(p.width * size), axis.multiplyScalar(len), nrm);
        _m.setPosition(p.pos.x - p.vel.x * p.stretch * 0.5, p.pos.y - p.vel.y * p.stretch * 0.5, p.pos.z - p.vel.z * p.stretch * 0.5);
      } else {
        _q.setFromAxisAngle(_v.set(0, 0, 1), p.rot).premultiply(camQuat);
        _m.compose(p.pos, _q, _s.set(size, size, size));
      }
      this.mesh.setMatrixAt(n, _m);
      this.mesh.instanceColor.setXYZ(n, p.col.r * a, p.col.g * a, p.col.b * a);
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}

// ============================================================ Dynamics
export class Dynamics {
  constructor(track, sites, M, shipRoot, env) {
    this.track = track; this.sites = sites; this.M = M; this.root = shipRoot; this.env = env;
    this.t = 0;
    this.shake = 0;
    this.blocks = [];   // [{s0,s1,d0,d1}]
    this.gates = [];    // [{s, pass, gap0, gap1, vmax}]
    this.fr = newFrame();
    this.events = [];   // HUD log
    this.gravityPlating = 1; this._gravTimer = 6;
    this.explosionTimer = 1.5;

    const add = (b) => b;
    const spriteMat = (map, blending = THREE.AdditiveBlending) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending, side: THREE.DoubleSide });
    this.fire = new SpritePool(shipRoot, 900, spriteMat(M.tex.fire));
    this.smoke = new SpritePool(shipRoot, 500, new THREE.MeshBasicMaterial({ map: M.tex.smoke, transparent: true, depthWrite: false, color: 0x222222, side: THREE.DoubleSide }));
    this.smoke.mesh.renderOrder = 4;
    this.sparks = new SpritePool(shipRoot, 1600, spriteMat(M.tex.soft));
    this.streaks = new SpritePool(shipRoot, 900, spriteMat(M.tex.soft));
    this.air = new SpritePool(shipRoot, 700, spriteMat(M.tex.soft));

    this.lights = [];
    for (let i = 0; i < 4; i++) {
      const L = new THREE.PointLight(0xff8a3a, 0, 120, 1.6);
      shipRoot.add(L);
      this.lights.push({ L, t: 0, dur: 1, peak: 0 });
    }

    this._buildAirlocks();
    this._buildBridge();
    this._buildSwings();
    this._buildCrates();
    this._buildShutters();
    this._buildBeams();
    this._buildDebris();
    this._buildAsteroids();
    this._buildRacks();
    this._buildArcs();
    this._buildBayDoors();
  }

  log(msg, kind = 'warn') { const l = this.events[this.events.length - 1]; if (l && l.msg === msg && this.t - l.t < 4) { l.t = this.t; return; } this.events.push({ msg, kind, t: this.t }); if (this.events.length > 6) this.events.shift(); }

  // ------------------------------------------------------------ gravity field (ship local)
  gravityAt(s, out = new THREE.Vector3()) {
    const k = this.track.kind[this.track.idx(s)];
    if (k === 'hangar' || k === 'tunnel') return out.set(0, -9.8 * this.gravityPlating, 0);
    if (k === 'hold') return out.set(0, -3.0 * this.gravityPlating, 0);
    if (k === 'skeleton' || k === 'bridge') return out.set(0, -0.4, 0);
    // atmosphere: real gravity, ship is tumbling -> rotate world-down into ship frame
    out.set(0, -9.8, 0).applyQuaternion(_q.copy(this.root.quaternion).invert());
    out.x += Math.sin(this.t * 3.1) * 1.5; out.z += Math.sin(this.t * 2.3) * 1.0;
    return out;
  }

  // ------------------------------------------------------------ airlocks
  _buildAirlocks() {
    const M = this.M;
    this.airlocks = [];
    for (const site of this.sites.airlocks) this.airlocks.push(this._makeAirlock(site));
  }

  _makeAirlock(site) {
    const M = this.M, tr = this.track;
    const g = site.profile === 'gallery';
    const prof = g ? GALLERY : TUNNEL;
    const W = g ? 22 : 16, H = g ? 15 : 10;
    const depth = site.wall ? 4.2 : 1.8;
    const outer = offsetPoly(prof, site.wall ? 3.6 : 1.9);
    const inner = [[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]];
    const group = new THREE.Group();
    const frame = new THREE.Mesh(ringGeometry(outer, inner, depth), M.rib);
    group.add(frame);
    // hazard trim inside the opening
    const trim = new THREE.Mesh(ringGeometry([[-W / 2 - 0.01, -0.01], [W / 2 + 0.01, -0.01], [W / 2 + 0.01, H + 0.01], [-W / 2 - 0.01, H + 0.01]], [[-W / 2 + 0.6, 0.0], [W / 2 - 0.6, 0.0], [W / 2 - 0.6, H - 0.6], [-W / 2 + 0.6, H - 0.6]], depth + 0.2), M.hazard);
    group.add(trim);
    // doors
    const doors = [];
    const dMat = M.wallDark;
    const th = 0.9;
    const mk = (w, h, x, y, ox, oy) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, th), dMat);
      m.position.set(x, y, 0);
      group.add(m);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.35, th + 0.06), M.hazard);
      stripe.position.set(0, h * 0.18, 0); m.add(stripe);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, th + 0.1), M.red);
      lamp.position.set(0, h * 0.35, 0); m.add(lamp);
      doors.push({ m, x, y, ox, oy, lamp });
    };
    if (site.type === 'slideH') {
      mk(W / 2 + 0.2, H, -W / 4, H / 2, -W / 2, 0);
      mk(W / 2 + 0.2, H, W / 4, H / 2, W / 2, 0);
    } else if (site.type === 'slideV') {
      mk(W, H / 2 + 0.2, 0, H / 4, 0, -H / 2);
      mk(W, H / 2 + 0.2, 0, H * 0.75, 0, H / 2);
    } else {
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) mk(W / 2 + 0.2, H / 2 + 0.2, sx * W / 4, H / 2 + sy * H / 4, sx * W / 2, sy * H / 2);
    }
    // status lights on frame
    const lights = [];
    for (const sx of [-1, 1]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.4, 0.3), M.red);
      l.position.set(sx * (W / 2 + 1.0), H - 1.5, -depth / 2 - 0.2);
      group.add(l); lights.push(l);
    }
    tr.matrix(site.s, _m);
    group.applyMatrix4(_m);
    this.root.add(group);
    return { ...site, group, doors, lights, W, H, open: 0, target: 0, faultT: rand(0, 10), mat: 'red' };
  }

  _updateAirlocks(dt, racers, camS) {
    for (const a of this.airlocks) {
      let want = false;
      for (const r of racers) { const ds = a.s - r.s; if (ds > -14 && ds < 85) { want = true; break; } }
      if (camS != null && Math.abs(camS - a.s) < 40) want = true;
      if (a.bridgeDoor) want = want && this.bridge.state === 'attached';
      let target = want ? 1 : 0;
      if (a.faulty && want) {
        // stutters: jams half-way, then slams open
        a.faultT += dt;
        const ph = a.faultT % 6;
        if (ph < 1.6) target = 0.45 + Math.sin(this.t * 37) * 0.08;
      }
      const speed = want ? 1.8 : 1.2;
      a.open += THREE.MathUtils.clamp(target - a.open, -speed * dt, speed * dt);
      const o = smooth(THREE.MathUtils.clamp(a.open, 0, 1));
      for (const d of a.doors) d.m.position.set(d.x + d.ox * o, d.y + d.oy * o, 0);
      const state = o > 0.92 ? 'green' : (o > 0.05 ? 'amber' : 'red');
      if (state !== a.mat) { a.mat = state; for (const l of a.lights) l.material = this.M[state]; for (const d of a.doors) d.lamp.material = this.M[state]; }
      // AI gate
      let gap0 = -a.W / 2, gap1 = a.W / 2, pass = true;
      if (a.type === 'slideH') { gap0 = -a.W / 2 * o; gap1 = a.W / 2 * o; pass = o > 0.32; }
      else if (a.type === 'slideV') { pass = o * a.H > 2.6; }
      else { gap0 = -a.W / 2 * o; gap1 = a.W / 2 * o; pass = o > 0.42; }
      this.gates.push({ s: a.s, pass, gap0, gap1, vmax: o > 0.9 ? 999 : 32 });
    }
  }

  // ------------------------------------------------------------ detachable bridge
  _buildBridge() {
    const b = this.sites.bridge;
    this.bridge = { ...b, state: 'attached', timer: 8, off: new THREE.Vector3(), rot: new THREE.Euler(), restPos: b.group.position.clone(), clampsOpen: 0 };
    // docking doors on the stubs (close while the bridge is away)
    for (const s of [b.s0 - 4.5, b.s1 + 4.5]) {
      const a = this._makeAirlock({ s, profile: 'tunnel', type: 'slideH', wall: false });
      a.bridgeDoor = true;
      this.airlocks.push(a);
    }
    // clamps: 6 claws on each collar (visual)
    this.clamps = [];
    const clampGeo = new THREE.BoxGeometry(1.2, 3.2, 4);
    for (const s of [b.s0 + 1.5, b.s1 - 1.5]) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const m = new THREE.Mesh(clampGeo, this.M.hazard);
        const holder = new THREE.Group();
        this.track.matrix(s, _m);
        holder.applyMatrix4(_m);
        const arm = new THREE.Group();
        arm.position.set(Math.cos(a) * 12.4, 4.5 + Math.sin(a) * 12.4, 0);
        arm.rotation.z = a - Math.PI / 2;
        arm.add(m);
        holder.add(arm);
        this.root.add(holder);
        this.clamps.push(arm);
      }
    }
  }

  _updateBridge(dt, racers) {
    const B = this.bridge;
    B.timer -= dt;
    const busy = racers.some((r) => r.s > B.s0 - 50 && r.s < B.s1 + 5);
    if (B.state === 'attached' && B.timer <= 0 && !busy) { B.state = 'unlatch'; B.timer = 1.2; this.log('BRIDGE SECTION B-4 CLAMPS RELEASED', 'alert'); }
    else if (B.state === 'unlatch' && B.timer <= 0) { B.state = 'drift'; B.timer = 7.5; B.dir = R() < 0.5 ? -1 : 1; this._ventAt(B.s0); this._ventAt(B.s1); }
    else if (B.state === 'drift' && B.timer <= 0) { B.state = 'relatch'; B.timer = 1.0; this.log('BRIDGE SECTION RE-DOCKED', 'ok'); this.shake += 0.5; }
    else if (B.state === 'relatch' && B.timer <= 0) { B.state = 'attached'; B.timer = rand(9, 14); }
    let k = 0;
    if (B.state === 'drift') { const u = 1 - B.timer / 7.5; k = Math.sin(Math.PI * u); k = smooth(Math.min(1, k * 1.25)); }
    B.off.set(B.dir * 14 * k, 6 * k + Math.sin(this.t * 1.7) * 0.6 * k, 0);
    B.group.position.copy(B.restPos).add(B.off);
    B.group.rotation.set(0.08 * k * Math.sin(this.t * 0.9), 0.22 * k * B.dir, 0.3 * k * B.dir);
    const clampT = B.state === 'attached' ? 0 : 1;
    B.clampsOpen += THREE.MathUtils.clamp(clampT - B.clampsOpen, -dt * 2, dt * 2);
    for (const c of this.clamps) c.children[0].rotation.x = -B.clampsOpen * 1.1;
    if (B.state !== 'attached') this.gates.push({ s: B.s0 - 4.5, pass: false, gap0: 0, gap1: 0, vmax: 0 });
  }

  _ventAt(s) {
    const fr = this.track.frame(s, this.fr);
    for (let i = 0; i < 40; i++) {
      const p = fr.P.clone().addScaledVector(fr.N, rand(1, 9)).addScaledVector(fr.B, rand(-7, 7));
      const v = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(18);
      this.air.emit({ pos: p, vel: v, life: rand(0.6, 1.4), size0: 1.2, size1: 3, color: new THREE.Color(0.5, 0.6, 0.7), stretch: 0.08, width: 0.3, drag: 1 });
    }
  }

  // ------------------------------------------------------------ swinging containers
  _buildSwings() {
    this.swings = [];
    const box = new THREE.BoxGeometry(4.2, 4.2, 14);
    const cable = new THREE.CylinderGeometry(0.12, 0.12, 1, 6); cable.translate(0, -0.5, 0);
    for (const site of this.sites.swings) {
      const L = site.pivot.y - site.deckY - 3.2;
      const fr = this.track.frame(site.s, newFrame());
      const B = new THREE.Vector3(fr.B.x, 0, fr.B.z).normalize();
      const T = new THREE.Vector3(fr.T.x, 0, fr.T.z).normalize();
      const mesh = new THREE.Mesh(box, this.M.containers[(R() * 6) | 0]);
      const c1 = new THREE.Mesh(cable, this.M.darkMetal), c2 = new THREE.Mesh(cable, this.M.darkMetal);
      const hook = new THREE.Mesh(new THREE.BoxGeometry(5, 2, 8), this.M.rib);
      hook.position.copy(site.pivot);
      this.root.add(mesh, c1, c2, hook);
      this.swings.push({ ...site, L, B, T, theta: rand(-0.8, 0.8), omega: 0, mesh, c1, c2, phase: R() * 6, drive: rand(0.5, 0.9) });
    }
  }

  _updateSwings(dt) {
    const g = 3.0 * this.gravityPlating + 0.8;
    for (const w of this.swings) {
      // pendulum in the plane (B, up). Driven by the tumbling ship + decompression gusts
      const drive = Math.sin(this.t * Math.sqrt(g / w.L) + w.phase) * w.drive * 0.35;
      const acc = -(g / w.L) * Math.sin(w.theta) - 0.05 * w.omega + drive;
      w.omega += acc * dt; w.theta += w.omega * dt;
      const d = Math.sin(w.theta) * w.L, h = Math.cos(w.theta) * w.L;
      const pos = _v.copy(w.pivot).addScaledVector(w.B, d); pos.y -= h;
      w.mesh.position.copy(pos);
      _m.makeBasis(_v2.copy(w.B).negate(), _v3.set(0, 1, 0), w.T);
      w.mesh.quaternion.setFromRotationMatrix(_m);
      w.mesh.rotateZ(-w.theta);
      // cables from pivot to container top ends
      for (const [c, off] of [[w.c1, 5.5], [w.c2, -5.5]]) {
        const top = _v2.set(0, 2.1, off).applyQuaternion(w.mesh.quaternion).add(pos);
        const piv = _v3.copy(w.pivot).addScaledVector(w.T, off * 0.6);
        c.position.copy(piv);
        const dir = top.clone().sub(piv); const len = dir.length();
        c.scale.set(1, len, 1);
        c.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
      }
      // obstacle when low over the deck
      const bottom = pos.y - 2.4 - w.deckY;
      if (bottom < 2.2) this.blocks.push({ s0: w.s - 7.5, s1: w.s + 7.5, d0: d - 2.8, d1: d + 2.8 });
    }
  }

  // ------------------------------------------------------------ physics crates (track-space)
  _buildCrates() {
    this.crates = [];
    const geo = new THREE.BoxGeometry(2.4, 2.4, 2.4);
    let total = 0;
    for (const z of this.sites.crateZones) total += z.count;
    this.crateMesh = new THREE.InstancedMesh(geo, this.M.crate, total);
    this.crateMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.crateMesh.frustumCulled = false;
    this.root.add(this.crateMesh);
    for (const z of this.sites.crateZones) {
      for (let i = 0; i < z.count; i++) {
        this.crates.push({ zone: z, s: rand(z.s0, z.s1), d: rand(-z.half + 1.5, z.half - 1.5), h: 0, vs: 0, vd: 0, vh: 0, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 6, 0)), w: new THREE.Vector3(), free: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), timer: 0 });
      }
    }
  }

  _updateCrates(dt, racers) {
    const tr = this.track, fr = this.fr;
    const g = new THREE.Vector3();
    let i = 0;
    for (const c of this.crates) {
      const z = c.zone;
      if (c.free) {
        // blown out through a breach / off the deck
        c.vel.addScaledVector(this._breachPull(c.pos, g.set(0, 0, 0)), dt);
        c.pos.addScaledVector(c.vel, dt);
        c.timer -= dt;
        _q.setFromEuler(new THREE.Euler(c.w.x * dt, c.w.y * dt, c.w.z * dt)); c.q.multiply(_q);
        if (c.timer <= 0) { // respawn: dropped from a cargo chute
          c.free = false; c.s = rand(z.s0, z.s1); c.d = rand(-z.half + 2, z.half - 2); c.h = z.top - 1; c.vs = c.vd = c.vh = 0;
        }
        _m.compose(c.pos, c.q, _s.set(1, 1, 1));
        this.crateMesh.setMatrixAt(i++, _m);
        continue;
      }
      tr.frame(c.s, fr);
      this.gravityAt(c.s, g);
      // decompression (hold)
      if (z.kind === 'hold') {
        _v.copy(fr.P).addScaledVector(fr.B, c.d).addScaledVector(fr.N, c.h);
        this._breachPull(_v, g);
      }
      const gs = g.dot(fr.T), gd = g.dot(fr.B), gn = g.dot(fr.N);
      const onFloor = c.h <= 0.001 && gn <= 0;
      if (onFloor) {
        const sp = Math.hypot(c.vs, c.vd);
        const fr0 = 0.45 * -gn * dt;
        const k = sp > 1e-4 ? Math.max(0, sp - fr0) / sp : 0;
        c.vs = (c.vs + gs * dt) * k; c.vd = (c.vd + gd * dt) * k; c.vh = 0;
        c.w.multiplyScalar(0.9); c.w.y += c.vd * 0.02;
      } else {
        c.vs += gs * dt; c.vd += gd * dt; c.vh += gn * dt;
      }
      c.vs *= 0.999; c.vd *= 0.999;
      c.s += c.vs * dt; c.d += c.vd * dt; c.h += c.vh * dt;
      const lim = z.half + 0.6;
      if (c.d > lim) { if (z.kind === 'hold' && (c.h > 2 || Math.abs(c.vd) > 9)) this._freeCrate(c, fr); else { c.d = lim; c.vd *= -0.3; } }
      if (c.d < -lim) { if (z.kind === 'hold' && (c.h > 2 || Math.abs(c.vd) > 9)) this._freeCrate(c, fr); else { c.d = -lim; c.vd *= -0.3; } }
      if (c.h < 0) { if (c.vh < -3) c.w.set(rand(-2, 2), rand(-2, 2), rand(-2, 2)); c.h = 0; c.vh *= -0.3; }
      if (c.h > z.top) { if (z.kind === 'hold') this._freeCrate(c, fr); else { c.h = z.top; c.vh *= -0.3; } }
      if (c.s < z.s0) { c.s = z.s0; c.vs *= -0.3; }
      if (c.s > z.s1) { c.s = z.s1; c.vs *= -0.3; }
      // racer impacts
      for (const r of racers) {
        if (Math.abs(r.s - c.s) < 3.6 && Math.abs(r.d - c.d) < 2.6 && c.h < 2.2) {
          c.vs = r.v * 0.9 + rand(2, 6); c.vd = (c.d - r.d) * 6 + rand(-4, 4); c.vh = rand(4, 9);
          c.w.set(rand(-6, 6), rand(-6, 6), rand(-6, 6));
          c.s = r.s + 3.7;
          r.v *= 0.82; r.hit = 0.4;
          this.sparkBurst(_v.copy(fr.P).addScaledVector(fr.B, c.d).addScaledVector(fr.N, 1), 18, 22);
          this.shake += 0.08;
        }
      }
      if (!c.free) {
        if (Math.abs(c.w.x) + Math.abs(c.w.y) + Math.abs(c.w.z) > 0.01) { _q.setFromEuler(new THREE.Euler(c.w.x * dt, c.w.y * dt, c.w.z * dt)); c.q.multiply(_q); }
        if (onFloor) c.q.slerp(_q.setFromEuler(new THREE.Euler(0, new THREE.Euler().setFromQuaternion(c.q).y, 0)), Math.min(1, dt * 3));
        tr.matrix(c.s, _m, c.d, c.h + 1.2);
        _m.multiply(new THREE.Matrix4().makeRotationFromQuaternion(c.q));
        this.crateMesh.setMatrixAt(i++, _m);
        if (c.h < 2.2) this.blocks.push({ s0: c.s - 1.8, s1: c.s + 1.8, d0: c.d - 1.5, d1: c.d + 1.5, soft: true });
      }
    }
    this.crateMesh.instanceMatrix.needsUpdate = true;
  }

  _freeCrate(c, fr) {
    c.free = true; c.timer = rand(6, 10);
    c.pos.copy(fr.P).addScaledVector(fr.B, c.d).addScaledVector(fr.N, c.h + 1.2);
    c.vel.copy(fr.T).multiplyScalar(c.vs).addScaledVector(fr.B, c.vd).addScaledVector(fr.N, c.vh);
    c.w.set(rand(-2, 2), rand(-2, 2), rand(-2, 2));
  }

  _breachPull(p, out) {
    for (const b of this.sites.breaches) {
      _v2.copy(b.pos).sub(p);
      const d = _v2.length();
      if (d > 160) continue;
      const k = 1400 / Math.max(25, d * d) * b.size * 0.4;
      out.addScaledVector(_v2.normalize(), Math.min(14, k));
      if (d < 12) out.addScaledVector(b.normal, 25);
    }
    return out;
  }

  // ------------------------------------------------------------ shutters
  _buildShutters() {
    this.shutters = [];
    for (const site of this.sites.shutters) {
      const kind = this.track.kind[this.track.idx(site.s)];
      const g = kind === 'gallery';
      const half = g ? 11 : 8, H = g ? 15.5 : 10.2;
      const w = half * 1.15;
      const grp = new THREE.Group();
      const slab = new THREE.Mesh(new THREE.BoxGeometry(w, H, 1.6), this.M.rib);
      grp.add(slab);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.4, H, 1.7), this.M.amber);
      edge.position.x = -site.side * w / 2; grp.add(edge);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w * 2.2, 0.8, 2.2), this.M.darkMetal);
      this.track.matrix(site.s, _m, 0, H + 0.3); rail.applyMatrix4(_m);
      this.root.add(grp, rail);
      this.shutters.push({ ...site, grp, half, H, w, c: 0 });
    }
  }

  _updateShutters(dt) {
    for (const sh of this.shutters) {
      const raw = Math.sin((this.t + sh.phase) * Math.PI * 2 / sh.period);
      const target = THREE.MathUtils.clamp(raw * 1.8, 0, 1);
      sh.c += THREE.MathUtils.clamp(target - sh.c, -dt * 1.6, dt * 1.6);
      const open = smooth(sh.c);
      // closed -> panel covers [side*(half - w) .. side*half]; open -> hidden in wall
      const centerD = sh.side * (sh.half + sh.w / 2 - open * sh.w);
      this.track.matrix(sh.s, _m, centerD, sh.H / 2);
      sh.grp.matrix.copy(_m); sh.grp.matrixAutoUpdate = false; sh.grp.matrixWorldNeedsUpdate = true;
      if (open > 0.05) {
        const inner = centerD - sh.side * sh.w / 2;
        this.blocks.push({ s0: sh.s - 1.2, s1: sh.s + 1.2, d0: sh.side > 0 ? inner : -99, d1: sh.side > 0 ? 99 : inner });
      }
    }
  }

  // ------------------------------------------------------------ collapsing beams
  _buildBeams() {
    this.beams = [];
    for (const site of this.sites.beams) {
      const len = rand(10, 14);
      const grp = new THREE.Group();
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 1.5, 1.5), this.M.burnt);
      const glow = new THREE.Mesh(new THREE.BoxGeometry(len * 0.98, 0.25, 1.55), this.M.glowEdge);
      glow.position.y = -0.7;
      grp.add(m, glow);
      this.root.add(grp);
      this.beams.push({ ...site, len, grp, state: 'idle', timer: rand(2, 8), h: 15, dc: rand(-5, 5), tilt: 0, vh: 0 });
    }
  }

  _updateBeams(dt, racers) {
    for (const b of this.beams) {
      b.timer -= dt;
      const leaderNear = racers.some((r) => b.s - r.s > 60 && b.s - r.s < 180);
      if (b.state === 'idle' && b.timer <= 0 && leaderNear) { b.state = 'warn'; b.timer = 1.2; this.log('STRUCTURAL FAILURE · GALLERY RIB ' + ((b.s | 0) % 97), 'alert'); }
      else if (b.state === 'warn') {
        if (R() < 0.6) this.sparkBurst(this.track.point(b.s, b.dc + rand(-4, 4), 15, new THREE.Vector3()), 6, 10);
        if (b.timer <= 0) { b.state = 'fall'; b.vh = 0; }
      } else if (b.state === 'fall') {
        b.vh -= 16 * dt; b.h += b.vh * dt; b.tilt += dt * 0.6;
        if (b.h <= 0.75) {
          b.h = 0.75; b.state = 'down'; b.timer = 5.5; this.shake += 0.6;
          const p = this.track.point(b.s, b.dc, 1, new THREE.Vector3());
          this.explode(p, 0.8, { noDebris: false });
        }
      } else if (b.state === 'down') {
        this.blocks.push({ s0: b.s - 1.6, s1: b.s + 1.6, d0: b.dc - b.len / 2, d1: b.dc + b.len / 2 });
        if (R() < 0.15) this.fire.emit({ pos: this.track.point(b.s, b.dc + rand(-b.len / 2, b.len / 2), 1, new THREE.Vector3()), vel: _v.set(0, 2, 0), life: 0.9, size0: 1.5, size1: 3, color: new THREE.Color(1, 0.8, 0.6) });
        if (b.timer <= 0) { b.state = 'gone'; b.timer = 3; this.explode(this.track.point(b.s, b.dc, 1, new THREE.Vector3()), 1.0); }
      } else if (b.state === 'gone') {
        if (b.timer <= 0) { b.state = 'idle'; b.h = 15; b.tilt = 0; b.timer = rand(3, 7); b.dc = rand(-5, 5); }
      }
      if (b.state === 'fall' && b.h < 4) this.blocks.push({ s0: b.s - 1.6, s1: b.s + 1.6, d0: b.dc - b.len / 2, d1: b.dc + b.len / 2 });
      b.grp.visible = b.state !== 'gone';
      this.track.matrix(b.s, _m, b.dc, b.h);
      b.grp.matrix.copy(_m).multiply(new THREE.Matrix4().makeRotationZ(b.state === 'idle' || b.state === 'warn' ? 0 : Math.min(0.25, b.tilt) * (b.dc > 0 ? 1 : -1)));
      b.grp.matrixAutoUpdate = false; b.grp.matrixWorldNeedsUpdate = true;
    }
  }

  // ------------------------------------------------------------ debris chunks (explosions + break zone field)
  _buildDebris() {
    const geo = new THREE.IcosahedronGeometry(1, 0);
    this.chunkMax = 260;
    this.chunks = new THREE.InstancedMesh(geo, this.M.debris, this.chunkMax);
    this.chunks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.chunks.frustumCulled = false;
    this.root.add(this.chunks);
    this.chunkData = [];
    for (let i = 0; i < this.chunkMax; i++) this.chunkData.push({ alive: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), size: 1, life: 0 });
    // permanent floating debris field in the break gap
    const field = 380;
    const fgeo = new THREE.BoxGeometry(1, 1, 1);
    this.field = new THREE.InstancedMesh(fgeo, this.M.debris, field);
    this.field.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.field.frustumCulled = false;
    this.root.add(this.field);
    this.fieldData = [];
    for (let i = 0; i < field; i++) {
      const p = new THREE.Vector3(rand(-160, 160), rand(-70, 70), rand(-260, -40));
      // keep clear of the race line
      const s = this.track.nearestS(p);
      const tp = this.track.point(s, 0, 4, new THREE.Vector3());
      if (tp.distanceTo(p) < 16) p.add(p.clone().sub(tp).setLength(20));
      this.fieldData.push({ pos: p, base: p.clone(), q: new THREE.Quaternion().random(), w: new THREE.Vector3(rand(-0.6, 0.6), rand(-0.6, 0.6), rand(-0.6, 0.6)), sc: new THREE.Vector3(rand(0.3, 4), rand(0.2, 1.2), rand(0.4, 5)), ph: R() * 6 });
    }
  }

  spawnChunk(pos, vel, size, life = 4) {
    const c = this.chunkData.find((x) => !x.alive) || this.chunkData[(R() * this.chunkMax) | 0];
    c.alive = true; c.pos.copy(pos); c.vel.copy(vel); c.size = size; c.life = life;
    c.q.random(); c.w.set(rand(-8, 8), rand(-8, 8), rand(-8, 8));
  }

  _updateDebris(dt, camS) {
    const g = new THREE.Vector3();
    let n = 0;
    for (const c of this.chunkData) {
      if (!c.alive) continue;
      c.life -= dt;
      if (c.life <= 0) { c.alive = false; continue; }
      const s = camS ?? 0;
      this.gravityAt(this.track.nearestS(c.pos, s, 400), g);
      c.vel.addScaledVector(g, dt).multiplyScalar(1 - 0.2 * dt);
      c.pos.addScaledVector(c.vel, dt);
      _q.setFromEuler(new THREE.Euler(c.w.x * dt, c.w.y * dt, c.w.z * dt)); c.q.multiply(_q);
      const sc = c.size * Math.min(1, c.life * 2);
      _m.compose(c.pos, c.q, _s.set(sc, sc * 0.6, sc * 1.3));
      this.chunks.setMatrixAt(n++, _m);
    }
    this.chunks.count = n;
    this.chunks.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.fieldData.length; i++) {
      const f = this.fieldData[i];
      f.pos.copy(f.base); f.pos.x += Math.sin(this.t * 0.11 + f.ph) * 6; f.pos.y += Math.cos(this.t * 0.07 + f.ph) * 5;
      _q.setFromEuler(new THREE.Euler(f.w.x * dt, f.w.y * dt, f.w.z * dt)); f.q.multiply(_q);
      _m.compose(f.pos, f.q, f.sc);
      this.field.setMatrixAt(i, _m);
    }
    this.field.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------ asteroids & exterior cargo racks
  _buildRacks() {
    const box = new THREE.BoxGeometry(4.2, 4.2, 14);
    this.racks = this.sites.racks.map((r, i) => ({ ...r, state: 'clamped', pos: r.pos.clone(), vel: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), timer: 0, mat: i % 6 }));
    this.rackMeshes = this.M.containers.map((mat) => {
      const im = new THREE.InstancedMesh(box, mat, this.racks.length);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false; im.count = 0;
      this.root.add(im);
      return im;
    });
    const beamGeo = new THREE.CylinderGeometry(0.25, 0.25, 1, 6); beamGeo.translate(0, 0.5, 0);
    this.tractor = [];
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(beamGeo, this.M.cyan); m.visible = false; this.root.add(m); this.tractor.push(m);
    }
    // rack clamp frames (static)
    const fgeo = new THREE.BoxGeometry(1, 6, 16);
    const fm = new THREE.InstancedMesh(fgeo, this.M.rib, this.racks.length);
    this.racks.forEach((r, i) => { _m.makeTranslation(r.pos.x - r.side * 2.8, r.pos.y, r.pos.z); fm.setMatrixAt(i, _m); });
    fm.computeBoundingSphere();
    this.root.add(fm);
  }

  _updateRacks(dt) {
    const counts = this.rackMeshes.map(() => 0);
    let beam = 0;
    for (const r of this.racks) {
      if (r.state === 'loose') {
        r.pos.addScaledVector(r.vel, dt);
        _q.setFromEuler(new THREE.Euler(r.w.x * dt, r.w.y * dt, r.w.z * dt)); r.q.multiply(_q);
        r.timer -= dt;
        if (r.timer <= 0) { r.state = 'return'; r.timer = 0; r.from = r.pos.clone(); r.fromQ = r.q.clone(); this.log('MAG-CLAMP RECOVERING CARGO', 'ok'); }
      } else if (r.state === 'return') {
        r.timer += dt / 5;
        const k = smooth(Math.min(1, r.timer));
        r.pos.lerpVectors(r.from, r.home || this._rackHome(r), k);
        r.q.slerpQuaternions(r.fromQ, _q.identity(), k);
        if (beam < this.tractor.length) {
          const m = this.tractor[beam++]; m.visible = true;
          const h = this._rackHome(r); m.position.copy(h);
          const dir = r.pos.clone().sub(h); const len = dir.length();
          m.scale.set(1, Math.max(0.1, len), 1);
          if (len > 0.01) m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        }
        if (r.timer >= 1) { r.state = 'clamped'; r.pos.copy(this._rackHome(r)); r.q.identity(); }
      }
      _m.compose(r.pos, r.q, _s.set(1, 1, 1));
      this.rackMeshes[r.mat].setMatrixAt(counts[r.mat]++, _m);
    }
    for (let i = beam; i < this.tractor.length; i++) this.tractor[i].visible = false;
    this.rackMeshes.forEach((m, i) => { m.count = counts[i]; m.instanceMatrix.needsUpdate = true; });
  }
  _rackHome(r) { return r.home || (r.home = r.pos.clone()); }

  _buildAsteroids() {
    const N = 46;
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i);
      const k = 0.75 + 0.35 * Math.abs(Math.sin(_v.x * 3.1) * Math.cos(_v.y * 2.7 + _v.z * 1.9));
      p.setXYZ(i, _v.x * k, _v.y * k * 0.85, _v.z * k);
    }
    geo.computeVertexNormals();
    this.rocks = new THREE.InstancedMesh(geo, this.M.rock, N);
    this.rocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.rocks.frustumCulled = false;
    this.root.add(this.rocks);
    this.rockData = [];
    for (let i = 0; i < N; i++) { const r = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), q: new THREE.Quaternion().random(), w: new THREE.Vector3(), size: 1, target: null }; this._spawnRock(r, true); this.rockData.push(r); }
  }

  _spawnRock(r, initial = false) {
    r.size = Math.pow(R(), 2) * 7 + 1.2;
    // aim at a rack container (cargo gets hit!), a hull point, or a near miss
    const pick = R();
    let target;
    if (pick < 0.45 && this.racks?.length) {
      const rk = this.racks[(R() * this.racks.length) | 0];
      target = { pos: rk.state === 'clamped' ? rk.pos.clone() : rk.pos.clone().add(new THREE.Vector3(0, 30, 0)), rack: rk.state === 'clamped' ? rk : null };
    } else if (pick < 0.7) {
      target = { pos: new THREE.Vector3(rand(-100, 100), rand(-40, 60), rand(-1150, -270)), hull: true };
      // project to outside of a module/spine roughly
      if (Math.abs(target.pos.x) < 80) target.pos.x = Math.sign(target.pos.x || 1) * rand(80, 112);
    } else {
      target = { pos: new THREE.Vector3(rand(-260, 260), rand(-140, 200), rand(-1200, -150)), miss: true };
    }
    const from = new THREE.Vector3(rand(-1, 1), rand(-0.3, 1), rand(-0.4, 0.4)).normalize();
    if (Math.abs(from.x) < 0.3) from.x = Math.sign(from.x || 1) * 0.6;
    from.normalize();
    const dist = initial ? rand(120, 800) : rand(700, 950);
    r.pos.copy(target.pos).addScaledVector(from, dist);
    r.vel.copy(from).multiplyScalar(-rand(55, 130));
    r.w.set(rand(-1, 1), rand(-1, 1), rand(-1, 1));
    r.target = target;
  }

  _updateAsteroids(dt) {
    for (let i = 0; i < this.rockData.length; i++) {
      const r = this.rockData[i];
      r.pos.addScaledVector(r.vel, dt);
      _q.setFromEuler(new THREE.Euler(r.w.x * dt, r.w.y * dt, r.w.z * dt)); r.q.multiply(_q);
      const tg = r.target;
      const d = r.pos.distanceTo(tg.pos);
      if (!tg.miss && d < r.size + 3) {
        // impact!
        const scale = Math.min(2.5, 0.6 + r.size * 0.25);
        this.explode(r.pos.clone(), scale, { space: true });
        if (tg.rack && tg.rack.state === 'clamped') {
          const rk = tg.rack;
          rk.state = 'loose'; rk.timer = rand(9, 15);
          rk.vel.copy(r.vel).multiplyScalar(0.25).add(new THREE.Vector3(rk.side * rand(4, 10), rand(-3, 6), rand(-4, 4)));
          rk.w.set(rand(-0.8, 0.8), rand(-0.8, 0.8), rand(-0.8, 0.8));
          this.log('ASTEROID IMPACT · CARGO RACK ' + (Math.abs(rk.pos.z | 0) % 100) + ' DETACHED', 'alert');
        } else if (this.t - (this._lastMicro ?? -99) > 9) { this._lastMicro = this.t; this.log('MICRO-METEOROID STRIKE · HULL', 'warn'); }
        for (let k = 0; k < 4; k++) this.spawnChunk(r.pos, new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(20).addScaledVector(r.vel, -0.2), r.size * 0.3, 6);
        this._spawnRock(r);
      } else if (r.pos.length() > 2600 || (tg.miss && d > 1100 && r.vel.dot(_v.copy(r.pos).sub(tg.pos)) > 0)) {
        this._spawnRock(r);
      }
      _m.compose(r.pos, r.q, _s.set(r.size, r.size, r.size));
      this.rocks.setMatrixAt(i, _m);
    }
    this.rocks.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------ reactor arcs
  _buildArcs() {
    this.arcs = [];
    const geo = new THREE.BoxGeometry(0.35, 0.35, 1); geo.translate(0, 0, 0.5);
    for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(geo, this.M.cyan); m.visible = false; this.root.add(m); this.arcs.push(m); }
    this.arcTimer = 0;
  }
  _updateArcs(dt) {
    const core = this.sites.core;
    if (!core) return;
    this.arcTimer -= dt;
    const flick = 0.75 + 0.25 * Math.sin(this.t * 13) * Math.sin(this.t * 3.7) + (R() < 0.03 ? -0.5 : 0);
    this.M.coreFlicker.value = Math.max(0.2, flick);
    if (this.arcTimer <= 0) {
      this.arcTimer = rand(0.08, 0.5);
      // build one jagged bolt from the core outwards
      const a = R() * Math.PI * 2, y = rand(core.y0 + 5, core.y1 - 5);
      let p = new THREE.Vector3(core.center.x + Math.cos(a) * core.r, y, core.center.z + Math.sin(a) * core.r);
      const len = rand(20, 40);
      const steps = 6;
      const dir = new THREE.Vector3(Math.cos(a), rand(-0.4, 0.4), Math.sin(a)).normalize();
      for (let i = 0; i < this.arcs.length; i++) this.arcs[i].visible = false;
      for (let i = 0; i < steps; i++) {
        const q = p.clone().addScaledVector(dir, len / steps).add(new THREE.Vector3(rand(-2, 2), rand(-2, 2), rand(-2, 2)));
        const m = this.arcs[i];
        m.visible = true; m.position.copy(p); m.lookAt(_v.copy(q).applyMatrix4(this.root.matrixWorld));
        m.scale.set(1, 1, p.distanceTo(q));
        p = q;
      }
      this.sparkBurst(p, 8, 14, new THREE.Color(0.6, 1.4, 3));
    }
  }

  // ------------------------------------------------------------ bay doors (bow) & hangar
  _buildBayDoors() {
    const bd = this.sites.bayDoors;
    if (!bd) return;
    this.bay = { open: 0, doors: [] };
    for (const sx of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bd.w / 2 + 2, bd.h + 2, 2.4), this.M.hullWarm);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(bd.w / 2, 1.2, 2.5), this.M.hazard); stripe.position.y = -bd.h / 2 + 2; m.add(stripe);
      m.position.set(bd.center.x + sx * bd.w / 4, bd.center.y, bd.center.z + 1.5);
      this.root.add(m);
      this.bay.doors.push({ m, sx, x0: m.position.x });
    }
  }
  _updateBay(dt, racers) {
    if (!this.bay) return;
    const want = racers.some((r) => r.s > this.track.finishS - 160) || (this.t % 30) > 20;
    this.bay.open += THREE.MathUtils.clamp((want ? 1 : 0) - this.bay.open, -dt * 0.4, dt * 0.4);
    const o = smooth(this.bay.open);
    for (const d of this.bay.doors) d.m.position.x = d.x0 + d.sx * o * (this.sites.bayDoors.w / 2 + 1);
  }

  // ------------------------------------------------------------ effects API
  sparkBurst(pos, n = 20, speed = 20, color = new THREE.Color(3, 1.8, 0.8)) {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(speed * rand(0.4, 1.2));
      this.sparks.emit({ pos, vel: v, life: rand(0.3, 1.0), size0: 0.5, size1: 0.2, color, stretch: 0.045, width: 0.12, grav: this._sparkG || (this._sparkG = new THREE.Vector3(0, -9.8, 0)), drag: 0.6 });
    }
  }

  explode(pos, scale = 1, opts = {}) {
    for (let i = 0; i < 10 * scale + 4; i++) {
      const v = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(9 * scale);
      this.fire.emit({ pos: pos.clone().addScaledVector(v, 0.12), vel: v, life: rand(0.5, 1.2), size0: 3 * scale, size1: 9 * scale, color: new THREE.Color(2.2, 1.4, 1.0), rotV: rand(-2, 2), drag: 2.5 });
    }
    for (let i = 0; i < 6 * scale; i++) {
      const v = new THREE.Vector3(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).multiplyScalar(5 * scale);
      this.smoke.emit({ pos, vel: v, life: rand(1.5, 3.5), size0: 4 * scale, size1: 14 * scale, rotV: rand(-0.5, 0.5), drag: 0.8, fadeIn: 0.15 });
    }
    this.sparkBurst(pos, (30 * scale) | 0, 30 * scale);
    if (!opts.noDebris) for (let i = 0; i < 5 * scale; i++) this.spawnChunk(pos, new THREE.Vector3(rand(-1, 1), rand(-0.5, 1), rand(-1, 1)).multiplyScalar(22 * scale), rand(0.25, 0.9) * scale, rand(2, 5));
    const L = this.lights.reduce((a, b) => (a.t / a.dur > b.t / b.dur ? a : b));
    L.L.position.copy(pos); L.t = 0; L.dur = 0.9; L.peak = 900 * scale * scale; L.L.distance = 90 * scale;
    this.lastExplosion = pos.clone();
    this.shakeSource = { pos: pos.clone(), mag: scale };
  }

  _scheduleExplosions(dt, camLocal, camS, racers) {
    this.explosionTimer -= dt;
    if (this.explosionTimer > 0) return;
    const zoneK = this.track.kind[this.track.idx(camS ?? 0)];
    const atmo = ['corkscrew', 'gallery', 'bow', 'skeleton', 'bridge'].includes(zoneK);
    this.explosionTimer = atmo ? rand(0.7, 2.0) : rand(1.4, 3.6);
    // somewhere on the structure near the camera (walls, ceiling, or outside through windows)
    const sBase = camS ?? racers[0]?.s ?? 0;
    const s = THREE.MathUtils.clamp(sBase + rand(-40, 160), 0, this.track.length - 1);
    const k = this.track.kind[this.track.idx(s)];
    const half = this.track.half[this.track.idx(s)];
    let p;
    const roll = R();
    if (roll < 0.45) p = this.track.point(s, (R() < 0.5 ? -1 : 1) * (half + rand(2, 4)), rand(2, 9), new THREE.Vector3());
    else if (roll < 0.65) p = this.track.point(s, rand(-5, 5), k === 'gallery' ? 15 : 10, new THREE.Vector3());
    else {
      // exterior blast (visible through windows)
      p = this.track.point(s, (R() < 0.5 ? -1 : 1) * rand(40, 110), rand(-30, 40), new THREE.Vector3());
    }
    const big = roll >= 0.65 ? rand(1.5, 3.2) : rand(0.5, 1.2);
    this.explode(p, big);
    if (camLocal) {
      const dist = camLocal.distanceTo(p);
      this.shake += Math.min(1.2, (big * 60) / Math.max(20, dist));
    }
  }

  _emitAmbient(dt, camLocal, camS) {
    const tr = this.track;
    // fires
    for (const f of this.sites.fires) {
      if (camS != null && Math.abs(f.s - camS) > 260) continue;
      if (R() < dt * 14) {
        const p = tr.point(f.s, f.d + rand(-1, 1), f.h, new THREE.Vector3());
        const up = tr.frame(f.s, this.fr).N.clone().multiplyScalar(rand(3, 6));
        this.fire.emit({ pos: p, vel: up, life: rand(0.5, 1.0), size0: f.scale * 0.8, size1: f.scale * 1.8, color: new THREE.Color(1.6, 1.0, 0.7), rotV: rand(-1, 1) });
        if (R() < 0.3) this.smoke.emit({ pos: p.clone().addScaledVector(up, 0.3), vel: up.clone().multiplyScalar(1.2), life: 2.5, size0: f.scale, size1: f.scale * 5, fadeIn: 0.2 });
      }
    }
    // sparking cables
    for (const sp of this.sites.sparks) {
      if (R() > dt * 1.6) continue;
      let p;
      if (sp.world) { if (camLocal && camLocal.distanceTo(sp.world) > 450) continue; p = sp.world; }
      else { if (camS != null && Math.abs(sp.s - camS) > 220) continue; p = tr.point(sp.s, sp.d, sp.h, new THREE.Vector3()); }
      this.sparkBurst(p, 14, 12);
    }
    // decompression streams into the hold breaches
    if (camLocal && camLocal.z > -700 && camLocal.z < -180) {
      for (const b of this.sites.breaches) {
        for (let i = 0; i < 6; i++) {
          const inward = b.normal.clone().negate();
          const p = b.pos.clone().addScaledVector(inward, rand(10, 60)).add(new THREE.Vector3(rand(-20, 20), rand(-15, 15), rand(-20, 20)));
          const v = b.pos.clone().sub(p).normalize().multiplyScalar(rand(26, 42));
          this.air.emit({ pos: p, vel: v, life: rand(0.8, 1.6), size0: 1.2, size1: 0.6, color: new THREE.Color(0.35, 0.45, 0.55), stretch: 0.12, width: 0.18 });
        }
      }
    }
    // re-entry plasma streaks around the front half (fly along the relative wind)
    if (camLocal && camLocal.z > -150) {
      const wind = this.env.windLocal;
      for (let i = 0; i < 14; i++) {
        const p = new THREE.Vector3(rand(-170, 220), rand(-130, 60), rand(-20, 760));
        // spawn on the windward side and push through
        p.addScaledVector(wind, -rand(60, 160));
        const inside = (p.x > -40 && p.x < 75 && p.y > -60 && p.y < 15 && p.z > 170 && p.z < 565);
        if (inside) continue;
        const v = wind.clone().multiplyScalar(rand(180, 300));
        this.streaks.emit({ pos: p, vel: v, life: rand(0.5, 1.1), size0: rand(1.2, 3), size1: 1, color: new THREE.Color(2.4, 0.9, 0.3), stretch: 0.06, width: 0.35 });
      }
    }
  }

  // ------------------------------------------------------------ master update
  update(dt, racers, camLocal, camQuatLocal, camS) {
    this.t += dt;
    this.blocks.length = 0;
    this.gates.length = 0;
    // gravity plating failures (stern half)
    this._gravTimer -= dt;
    if (this._gravTimer <= 0) {
      if (this.gravityPlating > 0.5) { this.gravityPlating = 0.08; this._gravTimer = rand(2, 3.5); this.log('GRAVITY PLATING FAILURE · DECKS 9-14', 'alert'); }
      else { this.gravityPlating = 1; this._gravTimer = rand(7, 12); }
    }
    this._updateAirlocks(dt, racers, camS);
    this._updateBridge(dt, racers);
    this._updateSwings(dt);
    this._updateCrates(dt, racers);
    this._updateShutters(dt);
    this._updateBeams(dt, racers);
    this._updateDebris(dt, camS);
    this._updateRacks(dt);
    this._updateAsteroids(dt);
    this._updateArcs(dt);
    this._updateBay(dt, racers);
    this._scheduleExplosions(dt, camLocal, camS, racers);
    this._emitAmbient(dt, camLocal, camS);
    for (const L of this.lights) {
      L.t += dt;
      const k = Math.max(0, 1 - L.t / L.dur);
      L.L.intensity = L.peak * k * k;
    }
    for (const n of this.sites.nozzles || []) n.material.color.setRGB(0.6, 1.4, 3.0).multiplyScalar(0.5 + 0.5 * Math.abs(Math.sin(this.t * 7 + n.position.x)));
    const cp = camLocal || _v.set(0, 0, 0);
    const cq = camQuatLocal || _q.identity();
    this.fire.update(dt, cp, cq);
    this.smoke.update(dt, cp, cq);
    this.sparks.update(dt, cp, cq);
    this.streaks.update(dt, cp, cq);
    this.air.update(dt, cp, cq);
    this.shake *= Math.exp(-dt * 3.2);
  }
}
