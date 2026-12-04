// Simulated racers using the VehicleArchives cars (Liger, Quicksilver, Egoist).
// AI: curvature-aware speed planning + lateral lane search around live obstacles
// (doors, shutters, swinging containers, sliding crates, fallen beams, other racers).
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { newFrame } from './track.js';
import { rng } from './textures.js';

const R = rng(99);
const CAR_LEN = 4.8;

const ROSTER = [
  { model: 'Egoist', name: 'EGOIST', color: '#3d7bff', hue: 0, skill: 1.0 },
  { model: 'Liger', name: 'LIGER', color: '#ff3b2f', hue: 0, skill: 0.98 },
  { model: 'Quicksilver', name: 'QUICKSILVER', color: '#ffd21a', hue: 0, skill: 0.99 },
  { model: 'Egoist', name: 'EGOIST // NOX', color: '#b44dff', hue: 0.22, skill: 0.965 },
  { model: 'Liger', name: 'LIGER // VOLT', color: '#2fffa8', hue: 0.42, skill: 0.975 },
  { model: 'Quicksilver', name: 'QUICKSILVER // RAZOR', color: '#ff7a1a', hue: -0.1, skill: 0.955 },
];

async function loadModel(loader, name) {
  const gltf = await loader.loadAsync(`./assets/vehicles/${name}.glb`);
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);
  // bake & merge static body by material; split tyres into spinnable wheel groups
  const byMat = new Map();
  const wheels = [];
  scene.traverse((o) => {
    if (!o.isMesh) return;
    let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (g.index) g = g.toNonIndexed();
    if (/tyre|tire|wheel/i.test(o.name) || /tyre|tire|wheel/i.test(o.parent?.name || '')) {
      wheels.push({ g, mat: o.material });
      return;
    }
    const key = o.material.uuid;
    if (!byMat.has(key)) byMat.set(key, { mat: o.material, list: [] });
    byMat.get(key).list.push(g);
  });
  const parts = [];
  for (const { mat, list } of byMat.values()) parts.push({ geo: mergeGeometries(list, false), mat });
  // wheels: split long tyre meshes (front+rear in one object) by centroid along X (glTF forward)
  const wheelParts = [];
  for (const { g, mat } of wheels) {
    g.computeBoundingBox();
    const bb = g.boundingBox, size = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
    const pos = g.attributes.position, nor = g.attributes.normal;
    const groups = size.x > size.y * 1.6 ? [[], []] : [[]];
    for (let t = 0; t < pos.count; t += 3) {
      const cx = (pos.getX(t) + pos.getX(t + 1) + pos.getX(t + 2)) / 3;
      const gi = groups.length === 2 ? (cx > c.x ? 1 : 0) : 0;
      for (let k = 0; k < 3; k++) groups[gi].push(pos.getX(t + k), pos.getY(t + k), pos.getZ(t + k), nor.getX(t + k), nor.getY(t + k), nor.getZ(t + k));
    }
    for (const arr of groups) {
      if (!arr.length) continue;
      const n = arr.length / 6;
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { P.set(arr.slice(i * 6, i * 6 + 3), i * 3); N.set(arr.slice(i * 6 + 3, i * 6 + 6), i * 3); }
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.BufferAttribute(P, 3));
      wg.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      wg.computeBoundingBox();
      const wc = wg.boundingBox.getCenter(new THREE.Vector3());
      const r = wg.boundingBox.getSize(new THREE.Vector3()).y / 2;
      wg.translate(-wc.x, -wc.y, -wc.z);
      wheelParts.push({ geo: wg, mat, center: wc, radius: r });
    }
  }
  // overall bounds (glTF space: +X forward, +Y up)
  const box = new THREE.Box3();
  for (const p of parts) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); }
  for (const w of wheelParts) { const b = w.geo.boundingBox.clone().translate(w.center); box.union(b); }
  return { parts, wheelParts, box };
}

function tintMaterial(mat, hueShift, cache) {
  if (!hueShift) return mat;
  if (cache.has(mat)) return cache.get(mat);
  const m = mat.clone();
  if (m.color) {
    const hsl = {}; m.color.getHSL(hsl);
    if (hsl.s > 0.35 && hsl.l > 0.08) m.color.setHSL((hsl.h + hueShift + 1) % 1, hsl.s, hsl.l);
  }
  if (m.emissive) {
    const hsl = {}; m.emissive.getHSL(hsl);
    if (hsl.s > 0.35) m.emissive.setHSL((hsl.h + hueShift + 1) % 1, hsl.s, hsl.l);
  }
  cache.set(mat, m);
  return m;
}

function buildCar(model, entry, M) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const size = model.box.getSize(new THREE.Vector3());
  const center = model.box.getCenter(new THREE.Vector3());
  const k = CAR_LEN / size.x;
  // model space: +X forward -> car space +Z forward
  body.rotation.y = -Math.PI / 2;
  body.scale.setScalar(k);
  body.position.set(0, -model.box.min.y * k, 0);
  const off = new THREE.Group();
  off.position.set(-center.x, 0, -center.z);
  body.add(off);
  const cache = new Map();
  for (const p of model.parts) {
    const mesh = new THREE.Mesh(p.geo, tintMaterial(p.mat, entry.hue, cache));
    off.add(mesh);
  }
  const wheels = [];
  for (const w of model.wheelParts) {
    const mesh = new THREE.Mesh(w.geo, w.mat);
    mesh.position.copy(w.center);
    off.add(mesh);
    wheels.push({ mesh, radius: w.radius * k });
  }
  root.add(body);
  // under-glow (team colour) for readability in dark sections
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 6.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: M.tex.soft, color: new THREE.Color(entry.color).multiplyScalar(2.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.position.y = 0.06;
  root.add(glow);
  // tail light bar
  const tail = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.18), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.3, 0.2) }));
  tail.position.set(0, 0.85, -CAR_LEN / 2 - 0.02); tail.rotation.y = Math.PI;
  root.add(tail);
  root.matrixAutoUpdate = false;
  return { root, wheels, tail };
}

export class Racers {
  constructor(track, shipRoot, M) {
    this.track = track; this.root = shipRoot; this.M = M;
    this.list = [];
    this.state = 'loading';
    this.clock = 0;
    this.countdown = 0;
    this.results = [];
    this.fr = newFrame();
  }

  async load(onProgress) {
    const loader = new GLTFLoader();
    const models = {};
    const names = [...new Set(ROSTER.map((r) => r.model))];
    let done = 0;
    await Promise.all(names.map(async (n) => { models[n] = await loadModel(loader, n); onProgress?.(++done / names.length, n); }));
    ROSTER.forEach((entry, i) => {
      const car = buildCar(models[entry.model], entry, this.M);
      this.root.add(car.root);
      this.list.push({
        ...entry, idx: i, car, s: 0, d: 0, v: 0, vd: 0, targetD: 0, pref: 0, wheelA: 0,
        vTop: 84 * entry.skill + R() * 4, accel: 22 + R() * 5, brake: 46, grip: 0.97 * entry.skill + 0.03,
        finished: false, time: 0, hit: 0, bob: R() * 10, place: i + 1, lastSeg: '',
      });
    });
    this.reset();
  }

  reset() {
    const tr = this.track;
    this.list.forEach((r, i) => {
      const row = Math.floor(i / 2), col = i % 2;
      r.s = tr.startS - row * 10 - col * 3; r.d = col ? 3.2 : -3.2; r.v = 0; r.vd = 0; r.targetD = r.d;
      r.pref = (R() - 0.5) * 6; r.finished = false; r.time = 0; r.hit = 0;
      this._pose(r, 0);
    });
    this.state = 'countdown';
    this.countdown = 4.0;
    this.clock = 0;
    this.results = [];
    this.finishedAt = null;
  }

  update(dt, dyn) {
    if (!this.list.length) return;
    const tr = this.track;
    if (this.state === 'countdown') {
      this.countdown -= dt;
      if (this.countdown <= 0) { this.state = 'racing'; }
      for (const r of this.list) this._pose(r, dt);
      return;
    }
    this.clock += dt;
    for (const r of this.list) this._drive(r, dt, dyn);
    // standings
    const sorted = [...this.list].sort((a, b) => (b.finished - a.finished) || (a.finished ? a.time - b.time : b.s - a.s));
    sorted.forEach((r, i) => { r.place = i + 1; });
    if (this.results.length === this.list.length || (this.finishedAt != null && this.clock - this.finishedAt > 12)) {
      this.restartIn = (this.restartIn ?? 6) - dt;
      if (this.restartIn <= 0) { this.restartIn = null; this.reset(); }
    }
  }

  _drive(r, dt, dyn) {
    const tr = this.track;
    const half = tr.half[tr.idx(r.s)];
    if (r.finished) {
      r.v = Math.max(0, r.v - 30 * dt);
      r.s = Math.min(tr.length - 6, r.s + r.v * dt);
      this._pose(r, dt);
      return;
    }
    const look = THREE.MathUtils.clamp(r.v * 1.7, 35, 150);
    let vt = r.vTop;
    // corner speed planning
    for (let s2 = r.s + 4; s2 < r.s + look; s2 += 4) {
      const vm = tr.vmax[tr.idx(s2)] * r.grip;
      vt = Math.min(vt, Math.sqrt(vm * vm + 2 * r.brake * 0.8 * (s2 - r.s)));
    }
    // gates (doors / bridge)
    const gatesAhead = [];
    for (const g of dyn.gates) {
      const ds = g.s - r.s;
      if (ds < -1.5 || ds > look + 50) continue;
      gatesAhead.push({ g, ds });
      if (!g.pass) vt = Math.min(vt, Math.sqrt(Math.max(0, 2 * r.brake * (ds - 7))));
      else if (g.vmax < 999) vt = Math.min(vt, Math.sqrt(g.vmax * g.vmax + 2 * r.brake * Math.max(0, ds - 3)));
    }
    // lateral lane search
    const lim = half - 1.6;
    let best = r.d, bestCost = Infinity, nearestBlock = Infinity;
    for (let d = -lim; d <= lim + 1e-3; d += 0.7) {
      let cost = 0.12 * Math.abs(d - r.pref) + 0.3 * Math.abs(d - r.d);
      for (const b of dyn.blocks) {
        if (b.s1 < r.s - 2 || b.s0 > r.s + look) continue;
        if (d + 1.3 > b.d0 && d - 1.3 < b.d1) {
          const near = 1 - Math.max(0, b.s0 - r.s) / look * 0.6;
          cost += (b.soft ? 22 : 140) * near;
        }
      }
      for (const { g, ds } of gatesAhead) {
        if (!g.pass || ds > 70) continue;
        if (d - 1.3 < g.gap0 || d + 1.3 > g.gap1) cost += 160;
      }
      for (const o of this.list) {
        if (o === r) continue;
        const ds = o.s - r.s;
        if (ds > -3 && ds < 28 && Math.abs(o.d - d) < 2.9) cost += 16 * (1 - Math.max(0, ds) / 28);
      }
      if (cost < bestCost) { bestCost = cost; best = d; }
    }
    // hard blocked everywhere ahead -> brake
    if (bestCost > 120) {
      for (const b of dyn.blocks) if (!b.soft && b.s0 > r.s && b.s0 - r.s < nearestBlock) nearestBlock = b.s0 - r.s;
      if (nearestBlock < Infinity) vt = Math.min(vt, Math.sqrt(Math.max(0, 2 * r.brake * (nearestBlock - 6))));
    }
    r.targetD = best;
    const latV = 5 + r.v * 0.09;
    const dd = THREE.MathUtils.clamp(r.targetD - r.d, -latV * dt, latV * dt);
    r.vd = dd / Math.max(dt, 1e-4);
    r.d = THREE.MathUtils.clamp(r.d + dd, -half + 1.2, half - 1.2);
    // drafting / no ghosting through cars
    for (const o of this.list) {
      if (o === r) continue;
      const ds = o.s - r.s;
      if (ds > 0 && ds < 7.5 && Math.abs(o.d - r.d) < 2.2) {
        vt = Math.min(vt, o.v - 0.5);
        if (ds < 5) { r.v = Math.min(r.v, o.v); r.s = Math.min(r.s, o.s - 5); }
      }
    }
    // collision with a hard obstacle we failed to avoid
    for (const b of dyn.blocks) {
      if (b.soft) continue;
      if (r.s + 2.4 > b.s0 && r.s - 2.4 < b.s1 && r.d + 1.2 > b.d0 && r.d - 1.2 < b.d1) {
        r.v *= 0.35; r.hit = 0.8;
        r.d = (r.d - b.d0 < b.d1 - r.d) ? b.d0 - 1.4 : b.d1 + 1.4;
        r.d = THREE.MathUtils.clamp(r.d, -half + 1.2, half - 1.2);
        dyn.sparkBurst(tr.point(r.s, r.d, 1, new THREE.Vector3()), 30, 25);
        dyn.shake += 0.15;
      }
    }
    for (const { g, ds } of gatesAhead) {
      if (!g.pass && ds < 2.6 && ds > -1) { r.s = g.s - 2.6; r.v = Math.min(r.v, 3); }
    }
    if (r.hit > 0) { r.hit -= dt; vt = Math.min(vt, 30); }
    const a = vt > r.v ? r.accel * (1 - 0.6 * (r.v / (r.vTop * 1.08))) : -r.brake;
    r.v = THREE.MathUtils.clamp(r.v + THREE.MathUtils.clamp(vt - r.v, -r.brake * dt, Math.max(0, a) * dt), 0, r.vTop * 1.05);
    r.accelNow = a;
    r.s += r.v * dt;
    r.time = this.clock;
    if (Math.random() < dt * 0.25) r.pref = THREE.MathUtils.clamp(r.pref + (Math.random() - 0.5) * 5, -lim, lim);
    if (r.s >= tr.finishS && !r.finished) {
      r.finished = true; r.time = this.clock;
      this.results.push({ name: r.name, time: r.time, color: r.color });
      if (this.finishedAt == null) this.finishedAt = this.clock;
    }
    this._pose(r, dt);
  }

  _pose(r, dt) {
    const tr = this.track, fr = this.fr;
    tr.frame(r.s, fr);
    r.bob += dt * (6 + r.v * 0.1);
    const hover = 0.02 + Math.sin(r.bob) * 0.03 * Math.min(1, r.v / 30);
    const yaw = Math.atan2(r.vd || 0, Math.max(8, r.v)) * 0.9 + (r.hit > 0 ? Math.sin(r.hit * 20) * r.hit * 0.6 : 0);
    const F = fr.T.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(fr.B, Math.sin(yaw));
    const up = fr.N.clone();
    // slight body roll into lateral motion, pitch under accel
    const roll = THREE.MathUtils.clamp(-(r.vd || 0) * 0.012, -0.08, 0.08);
    up.addScaledVector(fr.B, roll).normalize();
    const pitch = THREE.MathUtils.clamp(-(r.accelNow || 0) * 0.0012, -0.04, 0.04);
    F.addScaledVector(up, pitch).normalize();
    const L = new THREE.Vector3().crossVectors(up, F).normalize();
    const U = new THREE.Vector3().crossVectors(F, L).normalize();
    const P = fr.P.clone().addScaledVector(fr.B, r.d).addScaledVector(fr.N, hover);
    const m = r.car.root.matrix;
    m.makeBasis(L, U, F).setPosition(P);
    r.car.root.matrixWorldNeedsUpdate = true;
    r.wheelA += (r.v * dt) / 0.42;
    for (const w of r.car.wheels) w.mesh.rotation.z = -r.wheelA;
    r.car.tail.material.color.setRGB(r.accelNow < 0 ? 8 : 3, 0.25, 0.15);
    r.worldPos = P; r.fwd = F; r.up = U;
  }

  leader() { return this.list.reduce((a, b) => (b.place < a.place ? b : a), this.list[0]); }
}
