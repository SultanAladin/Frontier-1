import * as THREE from "three";
import { terrainHeight, WORLD } from "../world/World.js";
import { FishSchool, makeFishMaterial } from "./fishMaterial.js";
import { makeFishGeometry } from "./GeometryFactory.js";

const _v = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _up = new THREE.Vector3();

class BoidFlock {
  constructor(opts) {
    Object.assign(this, {
      count: 200,
      radius: 70,
      center: new THREE.Vector3(),
      speed: 6,
      speedVar: 0.4,
      neighborDist: 9,
      sepDist: 2.6,
      sepWeight: 1.5,
      alignWeight: 1.0,
      cohWeight: 0.9,
      wanderWeight: 0.6,
      minY: -20,
      maxY: 38,
      verticalBias: 0,
      ...opts,
    });

    const n = this.count;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.phase = new Float32Array(n);
    this.spd = new Float32Array(n);
    this.up = new Float32Array(n * 3);

    for (let i = 0; i < n; i++) {
      const p = this.spawn();
      this.pos.set([p.x, p.y, p.z], i * 3);
      _v.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.25, Math.random() - 0.5).normalize();
      this.vel.set([_v.x * this.speed, _v.y * this.speed, _v.z * this.speed], i * 3);
      this.phase[i] = Math.random() * Math.PI * 2;
      this.spd[i] = Math.random();
      this.up.set([0, 1, 0], i * 3);
    }
  }

  spawn() {
    const a = Math.random() * Math.PI * 2;
    const r = Math.pow(Math.random(), 0.55) * this.radius;
    const x = this.center.x + Math.cos(a) * r;
    const z = this.center.z + Math.sin(a) * r;
    const y = THREE.MathUtils.lerp(this.minY, this.maxY, Math.random());
    return new THREE.Vector3(x, y, z);
  }

  step(dt, t) {
    const n = this.count;
    const P = this.pos;
    const V = this.vel;
    const nd2 = this.neighborDist * this.neighborDist;
    const sd2 = this.sepDist * this.sepDist;

    // Accel buffers
    const ax = new Float32Array(n);
    const ay = new Float32Array(n);
    const az = new Float32Array(n);

    for (let i = 0; i < n; i++) {
      const ix = i * 3;
      const px = P[ix], py = P[ix + 1], pz = P[ix + 2];
      const vx = V[ix], vy = V[ix + 1], vz = V[ix + 2];

      let alx = 0, aly = 0, alz = 0, cnt = 0;
      let chx = 0, chy = 0, chz = 0;
      let sx = 0, sy = 0, sz = 0, scnt = 0;

      // Sample a capped number of neighbours for speed.
      const samples = Math.min(n, 26);
      for (let k = 0; k < samples; k++) {
        const j = (i + 1 + ((k * 7919) % (n - 1))) % n;
        if (j === i) continue;
        const jx = j * 3;
        const dx = P[jx] - px;
        const dy = P[jx + 1] - py;
        const dz = P[jx + 2] - pz;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > nd2 || d2 < 1e-6) continue;

        // Alignment
        alx += V[jx]; aly += V[jx + 1]; alz += V[jx + 2];
        // Cohesion
        chx += dx; chy += dy; chz += dz;
        cnt++;

        if (d2 < sd2) {
          const inv = 1 / Math.sqrt(d2);
          sx -= dx * inv; sy -= dy * inv; sz -= dz * inv;
          scnt++;
        }
      }

      if (cnt > 0) {
        alx /= cnt; aly /= cnt; alz /= cnt;
        chx /= cnt; chy /= cnt; chz /= cnt;
        const alLen = Math.hypot(alx, aly, alz) || 1;
        ax[i] += (alx / alLen - vx / this.speed) * this.alignWeight;
        ay[i] += (aly / alLen - vy / this.speed) * this.alignWeight;
        az[i] += (alz / alLen - vz / this.speed) * this.alignWeight;

        const chLen = Math.hypot(chx, chy, chz) || 1;
        ax[i] += (chx / chLen) * this.cohWeight;
        ay[i] += (chy / chLen) * this.cohWeight;
        az[i] += (chz / chLen) * this.cohWeight;
      }
      if (scnt > 0) {
        ax[i] += sx * this.sepWeight;
        ay[i] += sy * this.sepWeight;
        az[i] += sz * this.sepWeight;
      }

      // Wander: slow curl-ish drift per boid.
      const w = t * 0.35 + this.phase[i] * 3.1;
      ax[i] += Math.sin(w * 1.3 + i) * this.wanderWeight + Math.cos(w * 0.7 + i * 0.37) * this.wanderWeight * 0.6;
      ay[i] += Math.sin(w * 0.9 + i * 1.7) * this.wanderWeight * 0.5;
      az[i] += Math.cos(w * 1.1 + i * 2.3) * this.wanderWeight;

      // Soft arena: pull back toward center when far out.
      const cx = px - this.center.x;
      const cz = pz - this.center.z;
      const r = Math.hypot(cx, cz);
      if (r > this.radius * 0.8) {
        const k = (r - this.radius * 0.8) * 0.06;
        ax[i] -= (cx / r) * k * 6;
        az[i] -= (cz / r) * k * 6;
      }

      // Vertical bounds.
      if (py < this.minY) { ay[i] += (this.minY - py) * 0.9; }
      if (py > this.maxY) { ay[i] -= (py - this.maxY) * 0.9; }

      // Terrain avoidance.
      const th = terrainHeight(px, pz);
      if (py < th + 2.5) {
        ay[i] += (th + 2.5 - py) * 2.2;
      }
      ay[i] += this.verticalBias;
    }

    // Integrate with speed limits and banking.
    for (let i = 0; i < n; i++) {
      const ix = i * 3;
      let vx = V[ix] + ax[i] * dt;
      let vy = V[ix + 1] + ay[i] * dt;
      let vz = V[ix + 2] + az[i] * dt;

      let sp = Math.hypot(vx, vy, vz) || 1;
      const target = this.speed * (0.78 + this.spd[i] * 0.5);
      // Ease toward target speed.
      const k = 1 + (target / sp - 1) * Math.min(dt * 3.2, 1);
      vx *= k; vy *= k; vz *= k;
      // Clamp
      sp = Math.hypot(vx, vy, vz) || 1;
      const maxSp = this.speed * 1.7;
      if (sp > maxSp) { vx = (vx / sp) * maxSp; vy = (vy / sp) * maxSp; vz = (vz / sp) * maxSp; }

      V[ix] = vx; V[ix + 1] = vy; V[ix + 2] = vz;
      P[ix] += vx * dt;
      P[ix + 1] += vy * dt;
      P[ix + 2] += vz * dt;
    }
  }

  writeInstances(school) {
    for (let i = 0; i < this.count; i++) {
      const ix = i * 3;
      const vx = this.vel[ix], vy = this.vel[ix + 1], vz = this.vel[ix + 2];
      const vl = Math.hypot(vx, vy, vz) || 1;
      _fwd.set(vx / vl, vy / vl, vz / vl);

      // Bank into turns: up vector tilts based on lateral accel (approx by cross).
      const turn = Math.sin(this.phase[i] + performance.now() * 0.001 * 0.5) * 0.25;
      _up.set(0, 1, 0).addScaledVector(_fwd, -_fwd.y).normalize();
      if (_up.lengthSq() < 0.01) _up.set(1, 0, 0);
      _up.applyAxisAngle(_fwd, turn);

      school.setInstance(
        i,
        { x: this.pos[ix], y: this.pos[ix + 1], z: this.pos[ix + 2] },
        _fwd,
        _up,
        this.phase[i],
        this.spd[i]
      );
    }
    school.commit();
  }
}

export function createFishSchool(scene, opts = {}) {
  const {
    count = 220,
    geometryOpts = {},
    colors = { a: 0x2f6f78, b: 0x7fd6cf },
    emissive = 0x000000,
    fog = { color: new THREE.Color(0x1d6c72), colorDeep: new THREE.Color(0x03181d), density: 0.0085 },
    lightDir = new THREE.Vector3(0.25, 1, 0.15),
    scale = 1,
    boid = {},
  } = opts;

  const geo = makeFishGeometry(geometryOpts);
  geo.scale(scale, scale, scale);

  const mat = makeFishMaterial({
    fog,
    lightDir,
    colorA: colors.a,
    colorB: colors.b,
    emissive,
    scale,
  });

  const school = new FishSchool(geo, mat, count, scene);
  const flock = new BoidFlock({ count, ...boid });

  return {
    school,
    flock,
    material: mat,
    update(dt, t) {
      flock.step(dt, t);
      flock.writeInstances(school);
      mat.uniforms.uTime.value = t;
    },
  };
}

export { BoidFlock };
