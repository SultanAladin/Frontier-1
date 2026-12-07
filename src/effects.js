// Dust, thrown dirt, skid marks and drifting motes.

import * as THREE from 'three';
import { RNG, clamp, lerp } from './util.js';
import { makeSoftSprite } from './textures.js';

const PARTICLE_VERT = `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vAlpha = aAlpha;
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * (260.0 / max(1.0, -mv.z));
  gl_Position = projectionMatrix * mv;
}`;

const PARTICLE_FRAG = `
uniform sampler2D uMap;
uniform float uOpacity;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vec4 t = texture2D(uMap, gl_PointCoord);
  float a = t.a * vAlpha * uOpacity;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vColor, a);
}`;

class ParticlePool {
  constructor(scene, count, { texture, blending = THREE.NormalBlending, opacity = 1, fog = false }) {
    this.count = count;
    this.p = new Float32Array(count * 3);
    this.v = new Float32Array(count * 3);
    this.size = new Float32Array(count);
    this.alpha = new Float32Array(count);
    this.color = new Float32Array(count * 3);
    this.age = new Float32Array(count);
    this.life = new Float32Array(count);
    this.drag = new Float32Array(count);
    this.gravity = new Float32Array(count);
    this.growth = new Float32Array(count);
    this.cursor = 0;

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.color, 3).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

    const m = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: texture },
        uOpacity: { value: opacity },
      },
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending,
      fog,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    scene.add(this.points);
    this.geo = g;
    this.material = m;
  }

  spawn(x, y, z, vx, vy, vz, size, life, color, { gravity = 5, drag = 1.6, growing = 0 } = {}) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.count;
    const i3 = i * 3;
    this.p[i3] = x;
    this.p[i3 + 1] = y;
    this.p[i3 + 2] = z;
    this.v[i3] = vx;
    this.v[i3 + 1] = vy;
    this.v[i3 + 2] = vz;
    this.size[i] = size;
    this.alpha[i] = 1;
    this.color[i3] = color.r;
    this.color[i3 + 1] = color.g;
    this.color[i3 + 2] = color.b;
    this.age[i] = 0;
    this.life[i] = life;
    this.gravity[i] = gravity;
    this.drag[i] = drag;
    this.growth[i] = growing;
  }

  update(dt) {
    const p = this.p;
    const v = this.v;
    const n = this.count;
    for (let i = 0; i < n; i++) {
      if (this.alpha[i] <= 0) continue;
      this.age[i] += dt;
      const t = this.age[i] / this.life[i];
      if (t >= 1) {
        this.alpha[i] = 0;
        continue;
      }
      const i3 = i * 3;
      const d = Math.exp(-this.drag[i] * dt);
      v[i3] *= d;
      v[i3 + 1] = v[i3 + 1] * d - this.gravity[i] * dt;
      v[i3 + 2] *= d;
      p[i3] += v[i3] * dt;
      p[i3 + 1] += v[i3 + 1] * dt;
      p[i3 + 2] += v[i3 + 2] * dt;
      // fade in fast, out slowly
      this.alpha[i] = Math.min(1, t * 14) * (1 - t) * (1 - t);
      this.size[i] += this.growth[i] * dt;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
  }
}

// --- skid marks -------------------------------------------------------------

const SKID_VERT = `
attribute float aBirth;
attribute float aAlpha;
varying float vBirth;
varying float vAlpha;
varying vec2 vUv;
void main(){
  vBirth = aBirth;
  vAlpha = aAlpha;
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SKID_FRAG = `
uniform float uTime;
uniform float uLife;
uniform vec3 uColor;
varying float vBirth;
varying float vAlpha;
varying vec2 vUv;
void main(){
  float age = uTime - vBirth;
  if (age > uLife) discard;
  float fade = 1.0 - smoothstep(uLife * 0.45, uLife, age);
  float edge = smoothstep(0.0, 0.28, vUv.x) * smoothstep(1.0, 0.72, vUv.x);
  float a = vAlpha * fade * edge * 0.62;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
}`;

class SkidMarks {
  constructor(scene, maxQuads = 700) {
    this.max = maxQuads;
    this.cursor = 0;
    this.count = 0;
    const verts = maxQuads * 6;
    this.pos = new Float32Array(verts * 3);
    this.uv = new Float32Array(verts * 2);
    this.birth = new Float32Array(verts).fill(-1000);
    this.alpha = new Float32Array(verts);

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2));
    g.setAttribute('aBirth', new THREE.BufferAttribute(this.birth, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.geo = g;
    const m = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uLife: { value: 20 },
        uColor: { value: new THREE.Color(0x2a2118) },
      },
      vertexShader: SKID_VERT,
      fragmentShader: SKID_FRAG,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
    this.material = m;
    this.time = 0;
    this.last = [null, null, null, null];
  }

  addSegment(i, a, b, normal, alpha) {
    if (!a || !b) return;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.04) return;
    const nx = -dz / len;
    const nz = dx / len;
    const w = 0.115;
    const y0 = a.y + 0.02;
    const y1 = b.y + 0.02;
    const p = [
      [a.x + nx * w, y0, a.z + nz * w],
      [a.x - nx * w, y0, a.z - nz * w],
      [b.x + nx * w, y1, b.z + nz * w],
      [b.x + nx * w, y1, b.z + nz * w],
      [a.x - nx * w, y0, a.z - nz * w],
      [b.x - nx * w, y1, b.z - nz * w],
    ];
    const uvs = [
      [0, 0],
      [1, 0],
      [0, 1],
      [0, 1],
      [1, 0],
      [1, 1],
    ];
    const base = this.cursor * 6;
    for (let k = 0; k < 6; k++) {
      this.pos[(base + k) * 3] = p[k][0];
      this.pos[(base + k) * 3 + 1] = p[k][1];
      this.pos[(base + k) * 3 + 2] = p[k][2];
      this.uv[(base + k) * 2] = uvs[k][0];
      this.uv[(base + k) * 2 + 1] = uvs[k][1];
      this.birth[base + k] = this.time;
      this.alpha[base + k] = alpha;
    }
    this.cursor = (this.cursor + 1) % this.max;
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.uv.needsUpdate = true;
    this.geo.attributes.aBirth.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }

  update(dt, wheels, isSkidding) {
    this.time += dt;
    this.material.uniforms.uTime.value = this.time;
    for (let i = 0; i < wheels.length; i++) {
      const w = wheels[i];
      if (w.contact && isSkidding[i]) {
        const p = { x: w.contactPoint.x, y: w.contactPoint.y, z: w.contactPoint.z };
        const prev = this.last[i];
        const alpha = clamp(isSkidding[i], 0.15, 1);
        if (prev && Math.hypot(p.x - prev.x, p.z - prev.z) > 0.02) {
          this.addSegment(i, prev, p, w.normal, alpha);
        }
        this.last[i] = p;
      } else {
        this.last[i] = null;
      }
    }
  }
}

// --- effects hub ------------------------------------------------------------

export class Effects {
  constructor(scene, path) {
    this.scene = scene;
    this.path = path;
    this.time = 0;
    this.rng = new RNG(24680);
    const dustTex = makeSoftSprite('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
    this.dust = new ParticlePool(scene, 340, { texture: dustTex, opacity: 0.2 });
    this.dirt = new ParticlePool(scene, 420, { texture: dustTex, opacity: 0.95 });
    this.motes = new ParticlePool(scene, 160, {
      texture: dustTex,
      blending: THREE.AdditiveBlending,
      opacity: 0.5,
    });
    this.skids = new SkidMarks(scene, 900);
    this.shake = 0;
    this._moteInit = false;
  }

  emitWheelDust(p, vel, amount, offroad) {
    const r = this.rng;
    const n = 1 + Math.floor(amount * 1.7);
    for (let i = 0; i < n; i++) {
      const c = 0.4 + r.range(-0.07, 0.07);
      const col = new THREE.Color(c * 1.04, c * 0.88, c * 0.68);
      this.dust.spawn(
        p.x + r.range(-0.16, 0.16),
        p.y + r.range(0, 0.16),
        p.z + r.range(-0.16, 0.16),
        -vel.x * 0.12 + r.range(-0.7, 0.7),
        r.range(0.2, 1.5),
        -vel.z * 0.12 + r.range(-0.7, 0.7),
        r.range(0.5, 1.3) * (offroad ? 1.35 : 1),
        r.range(1.0, 2.1),
        col,
        { gravity: -0.25, drag: 1.1 },
      );
    }
  }

  emitRoost(p, vel, amount) {
    const r = this.rng;
    const n = 1 + Math.floor(amount * 3);
    for (let i = 0; i < n; i++) {
      const c = r.range(0.2, 0.34);
      const col = new THREE.Color(c, c * 0.82, c * 0.62);
      this.dirt.spawn(
        p.x + r.range(-0.2, 0.2),
        p.y + 0.05,
        p.z + r.range(-0.2, 0.2),
        -vel.x * 0.25 + r.range(-2, 2),
        r.range(1.2, 4.2),
        -vel.z * 0.25 + r.range(-2, 2),
        r.range(0.18, 0.42),
        r.range(0.6, 1.4),
        col,
        { gravity: 9, drag: 0.5 },
      );
    }
  }

  erupt(p, kind) {
    const r = this.rng;
    const big = kind === 'rootburst' || kind === 'rootfan' ? 1.5 : 1;
    for (let i = 0; i < 26 * big; i++) {
      const a = r.range(0, Math.PI * 2);
      const sp = r.range(1, 4.5);
      const c = r.range(0.16, 0.32);
      const col = new THREE.Color(c, c * 0.8, c * 0.6);
      this.dirt.spawn(
        p.x + Math.cos(a) * r.range(0, 0.5),
        p.y + r.range(0, 0.25),
        p.z + Math.sin(a) * r.range(0, 0.5),
        Math.cos(a) * sp,
        r.range(2.5, 7),
        Math.sin(a) * sp,
        r.range(0.2, 0.55),
        r.range(0.8, 2.0),
        col,
        { gravity: 9, drag: 0.7 },
      );
    }
    for (let i = 0; i < 16; i++) {
      const a = r.range(0, Math.PI * 2);
      const col = new THREE.Color(0.55, 0.5, 0.4);
      this.dust.spawn(
        p.x + Math.cos(a) * r.range(0, 0.9),
        p.y + r.range(0, 0.5),
        p.z + Math.sin(a) * r.range(0, 0.9),
        Math.cos(a) * r.range(0.5, 2.2),
        r.range(0.8, 2.6),
        Math.sin(a) * r.range(0.5, 2.2),
        r.range(1.2, 2.8) * big,
        r.range(1.6, 3.2),
        col,
        { gravity: -0.4, drag: 1.0 },
      );
    }
    this.shake = Math.min(1, this.shake + 0.22);
  }

  update(dt, carPos, wheelInfos, speed) {
    this.time += dt;
    this.dust.update(dt);
    this.dirt.update(dt);
    this.motes.update(dt);
    this.shake *= Math.exp(-dt * 4.5);

    if (!this._moteInit) {
      this._moteInit = true;
      const r = this.rng;
      for (let i = 0; i < 160; i++) {
        this.motes.spawn(
          carPos.x + r.range(-26, 26),
          carPos.y + r.range(-1, 9),
          carPos.z + r.range(-26, 26),
          0,
          0,
          0,
          r.range(0.05, 0.16),
          r.range(4, 10),
          new THREE.Color(0.85, 0.78, 0.55),
          { gravity: -0.02, drag: 0.1 },
        );
      }
    }
    // keep the ambient motes around the car
    const p = this.motes.p;
    for (let i = 0; i < this.motes.count; i++) {
      if (this.motes.alpha[i] <= 0) continue;
      const i3 = i * 3;
      if (Math.abs(p[i3] - carPos.x) > 30) p[i3] = carPos.x + this.rng.range(-30, 30);
      if (Math.abs(p[i3 + 2] - carPos.z) > 30) p[i3 + 2] = carPos.z + this.rng.range(-30, 30);
      if (p[i3 + 1] < carPos.y - 2) p[i3 + 1] = carPos.y + this.rng.range(0, 9);
    }
  }

  updateSkids(dt, wheels, skidAmounts) {
    this.skids.update(dt, wheels, skidAmounts);
  }
}
