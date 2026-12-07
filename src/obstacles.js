// Living obstacles: boughs that grow out of the forest and roots that burst
// out of the trail. Every shape is unique and grows over time along its own
// length, gaining physics colliders as it extends.

import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { RNG, clamp, smoothstep } from './util.js';
import { taperedTube, leafCards } from './tube.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TIME_UNIFORM = { value: 0 };
const KIND_WEIGHTS = [
  ['bough', 0.3],
  ['rootarc', 0.16],
  ['rootburst', 0.2],
  ['sapling', 0.11],
  ['deadfall', 0.12],
  ['rootfan', 0.11],
];

function pickKind(rng, avoid) {
  const pool = KIND_WEIGHTS.filter(([k]) => k !== avoid);
  const total = pool.reduce((s, [, w]) => s + w, 0);
  let r = rng.range(0, total);
  for (const [k, w] of pool) {
    r -= w;
    if (r <= 0) return k;
  }
  return pool[0][0];
}

// --- growth shader ----------------------------------------------------------

function injectGrowth(material, uniforms, opts = {}) {
  const sway = opts.sway ?? 0.02;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      `attribute float aGrow;\nvarying float vGrow;\nuniform float uTime;\nuniform float uSway;\n` +
      shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vGrow = aGrow;
       float lever = aGrow * aGrow * uSway;
       transformed.x += sin(uTime * 1.55 + aGrow * 8.0) * lever;
       transformed.z += cos(uTime * 1.27 + aGrow * 6.0) * lever * 0.8;
      `,
    );
    shader.fragmentShader = `varying float vGrow;\nuniform float uProgress;\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>\n if (vGrow > uProgress) discard;`,
    );
  };
  material.customProgramCacheKey = () => 'growth-' + sway;
}

// --- helpers ----------------------------------------------------------------

function addLeafSpray(leaves, rng, center, count, grow, spread = 0.5, size = [0.5, 1.0]) {
  for (let i = 0; i < count; i++) {
    leaves.push({
      x: center.x + rng.range(-spread, spread),
      y: center.y + rng.range(-spread * 0.7, spread * 0.7),
      z: center.z + rng.range(-spread, spread),
      grow,
      scale: rng.range(size[0], size[1]),
    });
  }
}

function addTwig(parts, leaves, rng, start, dir, len, growBase) {
  const mid = start.clone().addScaledVector(dir, len * 0.55);
  mid.y += rng.range(0.05, 0.35);
  const end = start.clone().addScaledVector(dir, len);
  end.y += rng.range(0.1, 0.6);
  const curve = new THREE.CatmullRomCurve3([start.clone(), mid, end]);
  parts.push(
    taperedTube(curve, {
      tubular: 7,
      radial: 4,
      radius: (t) => 0.055 * (1 - t * 0.92),
      grow: true,
      wobble: 0.3,
      uvScale: 0.7,
      seed: rng.range(1, 200),
    }),
  );
  addLeafSpray(leaves, rng, end, rng.int(2, 4), Math.min(1, growBase + 0.12), 0.3, [0.5, 0.95]);
}

// --- obstacle ---------------------------------------------------------------

class Obstacle {
  constructor(opts) {
    this.kind = opts.kind;
    this.path = opts.path;
    this.rng = opts.rng;
    this.z = opts.z;
    this.gapU = opts.gapU;
    this.gapHalf = opts.gapHalf;
    this.hw = this.path.halfWidth(this.z);
    this.dir = opts.dir;
    this.assets = opts.assets;
    this.world = opts.world;
    this.onErupt = opts.onErupt;
    this.onDust = opts.onDust;
    this.seed = opts.seed;

    this.group = new THREE.Group();
    this.group.name = `obstacle-${opts.kind}`;
    this.parts = [];
    this.leaves = [];
    this.tips = [];
    this.samples = [];
    this.bases = [];
    this.state = 'idle';
    this.progress = 0;
    this.duration = 2.4;
    this.colliderIndex = 0;
    this.body = null;
    this.dustTimer = 0;
    this.meshes = [];
    this.uniforms = {
      uProgress: { value: 0 },
      uTime: TIME_UNIFORM,
      uSway: { value: 0.018 },
    };
    this._build();
  }

  get innerU() {
    return this.gapU + this.dir * (this.gapHalf + 0.4);
  }
  get outerU() {
    return this.dir * (this.hw + this.rng.range(1.2, 3.2));
  }

  groundAt(u, z = this.z) {
    const x = this.path.x(z) + u;
    return new THREE.Vector3(x, this.path.groundY(x, z), z);
  }

  // register a tube along a curve; adds it to the merged geometry and records
  // collider samples along its length
  addTube(curve, radiusFn, opts = {}) {
    const geo = taperedTube(curve, {
      tubular: opts.tubular ?? 26,
      radial: opts.radial ?? 7,
      radius: radiusFn,
      grow: true,
      wobble: opts.wobble ?? 0.22,
      uvScale: opts.uvScale ?? 1.6,
      seed: this.rng.range(1, 900),
    });
    this.parts.push(geo);
    const samples = opts.samples ?? 9;
    for (let i = 1; i <= samples; i++) {
      const t = 0.08 + (i / samples) * 0.92;
      const p = curve.getPointAt(Math.min(1, t));
      this.samples.push({ pos: p.clone(), r: radiusFn(t) + 0.05, t });
    }
    this.tips.push({ curve, radius: radiusFn(1) });
    return geo;
  }

  leafAt(curve, t, count, spread = 0.4, size = [0.5, 0.95]) {
    const p = curve.getPointAt(Math.min(1, t));
    addLeafSpray(this.leaves, this.rng, p, count, t, spread, size);
  }

  _build() {
    const rng = this.rng;
    const z = this.z;
    const inner = this.innerU;
    const outer = this.outerU;
    const midU = (inner + outer) * 0.5;

    if (this.kind === 'bough') {
      // a leaning tree just off the trail throws a bough across it
      const base = this.groundAt(outer, z + rng.range(-0.5, 0.5));
      const top = base.clone().add(new THREE.Vector3(rng.range(-0.5, 0.5), rng.range(3.6, 6.4), rng.range(-0.6, 0.6)));
      const trunkCurve = new THREE.CatmullRomCurve3([base.clone(), base.clone().lerp(top, 0.5), top]);
      this.addTube(trunkCurve, (t) => 0.3 * (1 - t * 0.45) + 0.04, { tubular: 16, radial: 8, uvScale: 4, samples: 6 });
      // root flare
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + rng.range(-0.4, 0.4);
        const p1 = base.clone().add(new THREE.Vector3(Math.cos(a) * 0.6, 0.05, Math.sin(a) * 0.6));
        const p2 = base.clone().add(new THREE.Vector3(Math.cos(a) * 1.1, -0.05, Math.sin(a) * 1.1));
        const c = new THREE.CatmullRomCurve3([base.clone(), p1, p2]);
        this.addTube(c, (t) => 0.16 * (1 - t * 0.8), { tubular: 6, radial: 5, uvScale: 0.8, samples: 2 });
      }

      const attach = base.clone().add(new THREE.Vector3(0, rng.range(1.0, 2.2), 0));
      const tip = this.groundAt(inner, z + rng.range(-0.8, 0.8));
      tip.y += rng.range(0.55, 1.25);
      const ctrlA = attach.clone().add(new THREE.Vector3((tip.x - attach.x) * 0.32, rng.range(0.35, 0.9), 0));
      const ctrlB = attach.clone().add(new THREE.Vector3((tip.x - attach.x) * 0.72, rng.range(-0.5, 0.2), rng.range(-0.3, 0.3)));
      const bough = new THREE.CatmullRomCurve3([attach.clone(), ctrlA, ctrlB, tip]);
      const rBase = rng.range(0.2, 0.32);
      this.addTube(bough, (t) => rBase * (1 - t * 0.9) + 0.02, {
        tubular: 34,
        radial: 8,
        wobble: 0.26,
        uvScale: 2.2,
        samples: 14,
      });
      // side twigs + leaves
      const twigs = rng.int(3, 6);
      for (let i = 0; i < twigs; i++) {
        const t = rng.range(0.3, 0.9);
        const p = bough.getPointAt(t);
        const az = rng.range(0, Math.PI * 2);
        const dir = new THREE.Vector3(Math.cos(az), rng.range(0.1, 0.9), Math.sin(az)).normalize();
        addTwig(this.parts, this.leaves, rng, p, dir, rng.range(0.35, 0.95), t);
      }
      for (let i = 0; i < 3; i++) {
        this.leafAt(bough, rng.range(0.45, 0.95), rng.int(2, 4), 0.42);
      }
      this.duration = rng.range(2.0, 2.9);
      this.bases.push(base.clone(), this.groundAt(inner, z));
      this.fissureAt(base, 1.6);
    } else if (this.kind === 'rootarc') {
      const a = this.groundAt(outer, z + rng.range(-0.6, 0.6));
      const b = this.groundAt(inner + this.dir * rng.range(-0.4, 0.4), z + rng.range(-0.6, 0.6));
      const apex = Math.max(a.y, b.y) + rng.range(0.85, 1.55);
      const c1 = a.clone().lerp(b, 0.34);
      c1.y = apex;
      c1.x += rng.range(-0.3, 0.3);
      const c2 = a.clone().lerp(b, 0.68);
      c2.y = apex * 0.96;
      const curve = new THREE.CatmullRomCurve3([a.clone(), c1, c2, b.clone()]);
      const r0 = rng.range(0.24, 0.36);
      this.addTube(curve, (t) => r0 * (1 - t * 0.62) + 0.03, {
        tubular: 32,
        radial: 8,
        uvScale: 2.4,
        samples: 13,
        wobble: 0.2,
      });
      // secondary roots dropping from the arch
      for (let i = 0; i < 3; i++) {
        const t = rng.range(0.25, 0.8);
        const p = curve.getPointAt(t);
        const end = p.clone().add(new THREE.Vector3(rng.range(-0.3, 0.3), -p.y + this.path.groundY(p.x, p.z) + 0.02, rng.range(-0.3, 0.3)));
        const c = new THREE.CatmullRomCurve3([p.clone(), p.clone().lerp(end, 0.5), end]);
        this.addTube(c, (tt) => 0.09 * (1 - tt * 0.85), { tubular: 9, radial: 5, samples: 4, uvScale: 1 });
      }
      this.leafAt(curve, 0.5, 3, 0.5, [0.55, 0.9]);
      this.duration = rng.range(1.7, 2.4);
      this.bases.push(a.clone(), b.clone());
      this.fissureAt(a, 1.9);
      this.fissureAt(b, 1.5);
    } else if (this.kind === 'rootburst') {
      const centerU = inner + this.dir * rng.range(0.2, 1.1);
      const center = this.groundAt(centerU, z + rng.range(-0.5, 0.5));
      const n = rng.int(3, 5);
      for (let i = 0; i < n; i++) {
        const a = rng.range(0, Math.PI * 2);
        const off = rng.range(0.1, 0.7);
        const start = center.clone().add(new THREE.Vector3(Math.cos(a) * off, 0, Math.sin(a) * off));
        const height = rng.range(0.75, 1.9);
        const spread = rng.range(0.35, 1.2) * this.dir;
        const c1 = start.clone().add(new THREE.Vector3(rng.range(-0.25, 0.25), height * 0.55, rng.range(-0.25, 0.25)));
        const c2 = start.clone().add(new THREE.Vector3(spread * 0.5, height * 0.95, rng.range(-0.3, 0.3)));
        const tip = start.clone().add(new THREE.Vector3(spread, height, rng.range(-0.35, 0.35)));
        const curve = new THREE.CatmullRomCurve3([start, c1, c2, tip]);
        const r0 = rng.range(0.16, 0.26);
        this.addTube(curve, (t) => r0 * (1 - t * 0.92) + 0.015, {
          tubular: 20,
          radial: 6,
          samples: 8,
          wobble: 0.35,
          uvScale: 1.4,
        });
        if (rng.chance(0.6)) {
          const t = rng.range(0.3, 0.7);
          const p = curve.getPointAt(t);
          const dir = new THREE.Vector3(this.dir * rng.range(0.2, 1), rng.range(0, 0.7), rng.range(-0.6, 0.6)).normalize();
          addTwig(this.parts, this.leaves, rng, p, dir, rng.range(0.25, 0.7), t);
        }
      }
      addLeafSpray(this.leaves, rng, center.clone().add(new THREE.Vector3(0, 0.5, 0)), 3, 0.8, 0.7, [0.5, 0.9]);
      this.duration = rng.range(1.8, 2.6);
      this.bases.push(center.clone());
      this.fissureAt(center, 2.4);
    } else if (this.kind === 'sapling') {
      const centerU = inner + this.dir * rng.range(0.3, 1.4);
      const base = this.groundAt(centerU, z + rng.range(-0.6, 0.6));
      const h = rng.range(4.2, 7.4);
      const lean = rng.range(-0.7, 0.7);
      const c1 = base.clone().add(new THREE.Vector3(lean * 0.3, h * 0.4, rng.range(-0.3, 0.3)));
      const c2 = base.clone().add(new THREE.Vector3(lean * 0.7, h * 0.75, rng.range(-0.4, 0.4)));
      const tip = base.clone().add(new THREE.Vector3(lean, h, rng.range(-0.5, 0.5)));
      const curve = new THREE.CatmullRomCurve3([base.clone(), c1, c2, tip]);
      this.addTube(curve, (t) => 0.17 * (1 - t * 0.85) + 0.02, {
        tubular: 24,
        radial: 7,
        uvScale: 3.2,
        samples: 10,
      });
      for (let i = 0; i < rng.int(3, 6); i++) {
        const t = rng.range(0.25, 0.9);
        const p = curve.getPointAt(t);
        const az = rng.range(0, Math.PI * 2);
        const dir = new THREE.Vector3(Math.cos(az), rng.range(0.2, 1.0), Math.sin(az)).normalize();
        addTwig(this.parts, this.leaves, rng, p, dir, rng.range(0.5, 1.4), t);
      }
      for (let i = 0; i < 6; i++) this.leafAt(curve, rng.range(0.4, 1.0), 3, 0.55, [0.6, 1.1]);
      this.duration = rng.range(1.4, 2.0);
      this.bases.push(base.clone());
      this.fissureAt(base, 2.0);
    } else if (this.kind === 'deadfall') {
      const a = this.groundAt(outer, z + rng.range(-1.0, 1.0));
      const b = this.groundAt(inner, z + rng.range(-1.0, 1.0));
      a.y += rng.range(0.6, 1.4);
      b.y += rng.range(0.10, 0.35);
      const mid = a.clone().lerp(b, 0.55);
      mid.y += rng.range(-0.1, 0.25);
      const curve = new THREE.CatmullRomCurve3([a, mid, b]);
      const r0 = rng.range(0.2, 0.3);
      this.addTube(curve, (t) => r0 * (1 - t * 0.55) + 0.02, {
        tubular: 26,
        radial: 7,
        samples: 11,
        uvScale: 2.2,
      });
      for (let i = 0; i < rng.int(2, 5); i++) {
        const t = rng.range(0.2, 0.9);
        const p = curve.getPointAt(t);
        const dir = new THREE.Vector3(rng.range(-0.5, 0.5), rng.range(0.2, 1), rng.range(-0.9, 0.9)).normalize();
        addTwig(this.parts, this.leaves, rng, p, dir, rng.range(0.4, 1.1), t);
      }
      for (let i = 0; i < 3; i++) this.leafAt(curve, rng.range(0.3, 0.95), 2, 0.4);
      this.duration = rng.range(1.8, 2.5);
      this.bases.push(a.clone(), b.clone());
      this.fissureAt(b, 1.4);
    } else {
      // rootfan: a claw of roots spreading from the gap edge
      const centerU = inner + this.dir * rng.range(0.15, 0.7);
      const center = this.groundAt(centerU, z + rng.range(-0.7, 0.7));
      const n = rng.int(5, 7);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rng.range(-0.3, 0.3);
        const reach = rng.range(0.5, 1.5);
        const height = rng.range(0.55, 1.35);
        const p1 = center.clone().add(new THREE.Vector3(Math.cos(a) * reach * 0.5, height * 0.7, Math.sin(a) * reach * 0.5));
        const p2 = center.clone().add(new THREE.Vector3(Math.cos(a) * reach, height * rng.range(0.55, 1.0), Math.sin(a) * reach));
        const curve = new THREE.CatmullRomCurve3([center.clone(), p1, p2]);
        this.addTube(curve, (t) => rng.range(0.09, 0.15) * (1 - t * 0.85) + 0.012, {
          tubular: 14,
          radial: 5,
          samples: 6,
          wobble: 0.4,
          uvScale: 1,
        });
      }
      addLeafSpray(this.leaves, rng, center.clone().add(new THREE.Vector3(0, 0.4, 0)), 4, 0.7, 0.6, [0.45, 0.85]);
      this.duration = rng.range(1.6, 2.2);
      this.bases.push(center.clone());
      this.fissureAt(center, 2.6);
    }
  }

  fissureAt(p, size) {
    if (!this.assets.fissureTex) return;
    const g = new THREE.PlaneGeometry(size, size);
    g.rotateX(-Math.PI / 2);
    g.rotateY(this.rng.range(0, Math.PI * 2));
    const m = new THREE.MeshBasicMaterial({
      map: this.assets.fissureTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      color: 0x1a140d,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(p.x, p.y + 0.02, p.z);
    mesh.receiveShadow = false;
    this.group.add(mesh);
    this.fissures = this.fissures || [];
    this.fissures.push(mesh);
  }

  finalize() {
    const A = this.assets;
    // wood
    const woodGeo = mergeGeometries(this.parts, false);
    this.parts = [];
    const woodMat = new THREE.MeshStandardMaterial({
      map: A.bark.map,
      normalMap: A.bark.normalMap,
      normalScale: new THREE.Vector2(1.3, 1.3),
      color: new THREE.Color(this.kind === 'sapling' ? 0x8d9464 : 0x9a8a68),
      roughness: 0.9,
      metalness: 0,
    });
    injectGrowth(woodMat, this.uniforms, { sway: 0.015 });
    const wood = new THREE.Mesh(woodGeo, woodMat);
    wood.castShadow = true;
    wood.receiveShadow = true;
    const woodDepth = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
    });
    injectGrowth(woodDepth, this.uniforms, { sway: 0.015 });
    wood.customDepthMaterial = woodDepth;
    this.group.add(wood);
    this.meshes.push(wood);

    if (this.leaves.length) {
      const leafGeo = leafCards(this.leaves, { size: 0.95, rng: this.rng, planes: 2 });
      if (leafGeo) {
        const leafMat = new THREE.MeshStandardMaterial({
          map: A.leafTex,
          alphaTest: 0.4,
          side: THREE.DoubleSide,
          roughness: 0.8,
          metalness: 0,
          color: new THREE.Color(0xb7c98a),
        });
        injectGrowth(leafMat, this.uniforms, { sway: 0.03 });
        const leaves = new THREE.Mesh(leafGeo, leafMat);
        leaves.castShadow = true;
        leaves.receiveShadow = false;
        const leafDepth = new THREE.MeshDepthMaterial({
          depthPacking: THREE.RGBADepthPacking,
          map: A.leafTex,
          alphaTest: 0.4,
        });
        injectGrowth(leafDepth, this.uniforms, { sway: 0.03 });
        leaves.customDepthMaterial = leafDepth;
        this.group.add(leaves);
        this.meshes.push(leaves);
      }
    }

    // glowing growth tips
    this.tipMeshes = [];
    for (const tip of this.tips) {
      const g = new THREE.SphereGeometry(0.055, 8, 6);
      const m = new THREE.MeshBasicMaterial({ color: 0xd9ecab, toneMapped: false, transparent: true });
      const mesh = new THREE.Mesh(g, m);
      mesh.visible = false;
      this.group.add(mesh);
      this.tipMeshes.push({ mesh, curve: tip.curve, sprite: null });
      // soft halo
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: A.glowTex,
          color: 0xd8f0a8,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          transparent: true,
          opacity: 0.55,
        }),
      );
      sprite.scale.setScalar(0.55);
      sprite.visible = false;
      this.group.add(sprite);
      this.tipMeshes[this.tipMeshes.length - 1].sprite = sprite;
    }

    return this;
  }

  trigger() {
    if (this.state !== 'idle') return;
    this.state = 'growing';
    this.t = 0;
    for (const b of this.bases) this.onErupt?.(b, this.kind);
  }

  _ensureBody() {
    if (this.body) return;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (const s of this.samples) {
      cx += s.pos.x;
      cy += s.pos.y;
      cz += s.pos.z;
    }
    const n = Math.max(1, this.samples.length);
    cx /= n;
    cy /= n;
    cz /= n;
    const body = new CANNON.Body({
      mass: 0,
      material: this.assets.obstaclePhysMaterial,
      position: new CANNON.Vec3(cx, cy, cz),
    });
    body.userData = { obstacle: this };
    this.body = body;
    this.center = new THREE.Vector3(cx, cy, cz);
    this.world.addBody(body);
  }

  _growColliders() {
    while (this.colliderIndex < this.samples.length && this.samples[this.colliderIndex].t <= this.progress + 0.04) {
      this._ensureBody();
      const s = this.samples[this.colliderIndex];
      const c = this.center;
      this.body.addShape(
        new CANNON.Sphere(Math.max(0.09, s.r)),
        new CANNON.Vec3(s.pos.x - c.x, s.pos.y - c.y, s.pos.z - c.z),
      );
      this.body.updateAABB();
      this.colliderIndex++;
    }
  }

  update(dt, carPos) {
    if (this.state === 'growing') {
      this.t += dt;
      this.progress = Math.min(1, this.t / this.duration);
      this._growColliders();
      this.dustTimer -= dt;
      if (this.dustTimer <= 0) {
        this.dustTimer = 0.1;
        for (const b of this.bases) {
          if (carPos.distanceTo(b) < 70) {
            this.onDust?.(b, this.progress, this.dir);
          }
        }
      }
      if (this.progress >= 1) {
        this.state = 'grown';
        for (const tip of this.tipMeshes || []) {
          tip.mesh.visible = false;
          if (tip.sprite) tip.sprite.visible = false;
        }
      }
    }
    this.uniforms.uProgress.value = this.progress;
    this.uniforms.uSway.value = 0.005 + 0.02 * this.progress;

    if (this.state === 'growing') {
      for (const tip of this.tipMeshes || []) {
        const p = tip.curve.getPointAt(clamp(this.progress * 0.995, 0, 1));
        tip.mesh.position.copy(p);
        tip.mesh.visible = true;
        tip.mesh.scale.setScalar(0.8 + Math.sin(this.progress * 40) * 0.15);
        if (tip.sprite) {
          tip.sprite.position.copy(p);
          tip.sprite.visible = true;
          tip.sprite.material.opacity = 0.5 + Math.sin(this.progress * 30) * 0.12;
        }
      }
    }
    if (this.fissures) {
      const o = smoothstep(0, 0.22, this.progress) * 0.85;
      for (const f of this.fissures) f.material.opacity = o;
    }
  }

  dispose() {
    this.group.removeFromParent();
    for (const m of this.meshes) {
      m.geometry.dispose();
      m.material.dispose();
      if (m.customDepthMaterial) m.customDepthMaterial.dispose();
    }
    if (this.body) this.world.removeBody(this.body);
    if (this.fissures) for (const f of this.fissures) {
      f.geometry.dispose();
      f.material.dispose();
    }
    if (this.tipMeshes)
      for (const t of this.tipMeshes) {
        t.mesh.geometry.dispose();
        t.mesh.material.dispose();
        if (t.sprite) t.sprite.material.dispose();
      }
    this.group.clear();
  }
}

// --- gate system ------------------------------------------------------------

export class ObstacleSystem {
  constructor(path, seed, scene, world, assets) {
    this.path = path;
    this.seed = seed >>> 0;
    this.scene = scene;
    this.world = world;
    this.assets = assets;
    this.gates = [];
    this.index = 0;
    this.nextZ = -48;
    this.phase = new RNG(seed ^ 0x51ed270b);
    this.lastKinds = [];
    this.onErupt = assets.onErupt;
    this.onDust = assets.onDust;
  }

  _makeGate(z) {
    const rng = new RNG((this.seed ^ Math.imul(this.index + 3, 2654435761)) >>> 0);
    const hw = this.path.halfWidth(z);
    const empty = rng.chance(0.16) && this.index > 1;
    const gapHalf = clamp(rng.range(1.65, 2.15), 1.5, hw * 0.42);
    // weave: alternate sides with an organic drift
    const weave = Math.sin(this.index * 1.19 + this.phase.range(0, 0.4)) * 0.55 + rng.range(-0.25, 0.25);
    let uGap = weave * (hw - gapHalf - 1.0);
    uGap = clamp(uGap, -(hw - gapHalf - 0.4), hw - gapHalf - 0.4);

    const gate = {
      index: this.index,
      z,
      hw,
      gapU: uGap,
      gapHalf,
      obstacles: [],
    };
    if (!empty) {
      const sides = rng.chance(0.35) ? [rng.sign()] : [-1, 1];
      for (const s of sides) {
        // obstacle grows toward the gap from its side
        const kind = pickKind(rng, this.lastKinds[this.lastKinds.length - 1]);
        this.lastKinds.push(kind);
        if (this.lastKinds.length > 3) this.lastKinds.shift();
        const obs = new Obstacle({
          kind,
          path: this.path,
          z: z + rng.range(-1.2, 1.2),
          gapU: uGap,
          gapHalf,
          dir: s,
          rng,
          assets: this.assets,
          world: this.world,
          onErupt: this.onErupt,
          seed: rng.range(1, 99999),
        });
        obs.finalize();
        gate.obstacles.push(obs);
        this.scene.add(obs.group);
      }
    }
    gate.empty = empty;
    return gate;
  }

  update(dt, carPos, carZ) {
    // generate gates up to 260 m ahead
    while (this.nextZ > carZ - 260) {
      const gate = this._makeGate(this.nextZ);
      this.gates.push(gate);
      this.index++;
      const gap = 23 + (Math.sin(this.index * 2.399) * 0.5 + 0.5) * 15 + (this.phase.next() - 0.5) * 9;
      this.nextZ -= gap;
    }
    // trigger + animate + retire
    for (let i = this.gates.length - 1; i >= 0; i--) {
      const gate = this.gates[i];
      const dist = carZ - gate.z;
      if (dist < 74 && dist > 2) {
        for (const o of gate.obstacles) o.trigger();
      }
      for (const o of gate.obstacles) o.update(dt, carPos);
      if (dist > 130) {
        for (const o of gate.obstacles) o.dispose();
        this.gates.splice(i, 1);
      }
    }
  }

  dispose() {
    for (const g of this.gates) for (const o of g.obstacles) o.dispose();
    this.gates.length = 0;
  }
}
