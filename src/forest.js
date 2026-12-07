// Procedural forest: archetype trees, canopy cards, ferns, logs, boulders and
// leaf litter. Everything is instanced per streamed chunk.

import * as THREE from 'three';
import { RNG } from './util.js';
import { taperedTube, crossedCards } from './tube.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CHUNK_LENGTH } from './terrain.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();

export const windUniforms = {
  uWindTime: { value: 0 },
};

function applyWind(mat, strength = 0.07) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.uniforms.uWindStrength = { value: strength };
    shader.vertexShader = 'uniform float uWindTime;\nuniform float uWindStrength;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 iOrigin = instanceMatrix[3].xyz;
      #else
        vec3 iOrigin = vec3(0.0);
      #endif
      float ph = uWindTime * 1.15 + iOrigin.x * 0.23 + iOrigin.z * 0.17;
      float sw = (sin(ph) * 0.65 + sin(ph * 2.3 + 1.7) * 0.35) * uWindStrength;
      float lever = 0.55 + max(position.y, 0.0) * 0.5;
      transformed.x += sw * lever;
      transformed.z += sw * 0.6 * lever;
      `,
    );
  };
  mat.customProgramCacheKey = () => 'wind' + strength;
}

// --- archetypes -------------------------------------------------------------

function makeTreeArchetype(seed, detail) {
  const rng = new RNG(seed);
  const parts = [];
  const leaves = [];
  const H = rng.range(10, 16) * (detail ? 1 : 0.9);
  const r0 = rng.range(0.3, 0.52);
  const lean = rng.range(0.4, 1.7);
  const phase = rng.range(0, Math.PI * 2);

  const trunkPts = [];
  const n = 6;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    trunkPts.push(
      new THREE.Vector3(
        Math.sin(t * 2.1 + phase) * lean * t * 0.5,
        t * H,
        Math.cos(t * 1.7 + phase) * lean * t * 0.45,
      ),
    );
  }
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
  const trunkGeo = taperedTube(trunkCurve, {
    tubular: detail ? 20 : 8,
    radial: detail ? 9 : 6,
    radius: (t) => r0 * (1 - t * 0.78) + 0.05,
    wobble: 0.1,
    uvScale: H * 0.42,
    seed,
  });
  parts.push(trunkGeo);

  // buttress roots on some trees
  if (detail && rng.chance(0.45)) {
    const count = rng.int(3, 5);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rng.range(-0.3, 0.3);
      const len = rng.range(0.7, 1.6);
      const p0 = new THREE.Vector3(0, rng.range(0.1, 0.5), 0);
      const p1 = new THREE.Vector3(Math.cos(a) * len * 0.5, rng.range(0.08, 0.3), Math.sin(a) * len * 0.5);
      const p2 = new THREE.Vector3(Math.cos(a) * len, -0.02, Math.sin(a) * len);
      const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
      parts.push(
        taperedTube(curve, {
          tubular: 7,
          radial: 5,
          radius: (t) => r0 * (0.75 - t * 0.65) + 0.03,
          uvScale: 1.2,
          seed: seed + i * 13,
        }),
      );
    }
  }

  const branches = detail ? rng.int(6, 9) : 3;
  for (let i = 0; i < branches; i++) {
    const t = rng.range(detail ? 0.32 : 0.55, 0.94);
    const base = trunkCurve.getPointAt(t);
    const az = rng.range(0, Math.PI * 2);
    const len = rng.range(2.2, 4.8) * (detail ? 1 : 1.2);
    const rise = rng.range(0.35, 1.5);
    const p0 = base.clone();
    const p1 = base.clone().add(new THREE.Vector3(Math.cos(az) * len * 0.5, rise * 0.6, Math.sin(az) * len * 0.5));
    const p2 = base.clone().add(new THREE.Vector3(Math.cos(az) * len, rise, Math.sin(az) * len));
    p2.y = Math.max(p2.y, base.y + 0.2);
    const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
    parts.push(
      taperedTube(curve, {
        tubular: detail ? 10 : 5,
        radial: detail ? 6 : 4,
        radius: (tt) => (r0 * 0.5 + 0.02) * (1 - tt * 0.9),
        uvScale: 1.4,
        wobble: 0.24,
        seed: seed + i * 7.3,
      }),
    );

    for (const leafT of [rng.range(0.45, 0.75), rng.range(0.8, 1.0)]) {
      const lp = curve.getPointAt(leafT);
      leaves.push({ x: lp.x, y: lp.y, z: lp.z, scale: rng.range(1.4, 2.2) });
    }

    if (detail && rng.chance(0.7)) {
      const az2 = az + rng.range(-0.9, 0.9);
      const start = curve.getPointAt(rng.range(0.4, 0.8));
      const len2 = rng.range(0.8, 1.8);
      const q2 = start.clone().add(
        new THREE.Vector3(Math.cos(az2) * len2, rng.range(0.2, 0.9), Math.sin(az2) * len2),
      );
      const c2 = new THREE.CatmullRomCurve3([start, start.clone().lerp(q2, 0.5), q2]);
      parts.push(
        taperedTube(c2, {
          tubular: 6,
          radial: 4,
          radius: (tt) => 0.06 * (1 - tt * 0.92),
          uvScale: 0.8,
          wobble: 0.3,
          seed: seed + i * 3.7,
        }),
      );
      leaves.push({ x: q2.x, y: q2.y, z: q2.z, scale: rng.range(1.1, 1.8) });
    }
  }

  // crown clusters
  const crownCount = detail ? rng.int(14, 19) : 4;
  for (let i = 0; i < crownCount; i++) {
    const t = rng.range(0.75, 0.99);
    const p = trunkCurve.getPointAt(t);
    const az = rng.range(0, Math.PI * 2);
    const rad = rng.range(1.1, 3.4);
    leaves.push({
      x: p.x + Math.cos(az) * rad,
      y: p.y + rng.range(-0.2, 1.6),
      z: p.z + Math.sin(az) * rad,
      scale: rng.range(1.9, 3.0),
    });
  }

  const merged = mergeGeometries(parts, false);
  // vertical AO baked into vertex colours
  const p = merged.attributes.position;
  const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, p.getY(i) / H));
    const ao = 0.58 + 0.42 * Math.min(1, t * 2.2);
    const v = ao * (0.94 + ((i * 37) % 11) * 0.011);
    colors[i * 3] = v;
    colors[i * 3 + 1] = v;
    colors[i * 3 + 2] = v;
  }
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return { wood: merged, leaves, height: H, radius: r0 };
}

function addWhiteColor(geo) {
  if (!geo.getAttribute('color')) {
    const n = geo.attributes.position.count;
    const c = new Float32Array(n * 3).fill(1);
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  return geo;
}

function makeStumpArchetype(seed) {
  const rng = new RNG(seed);
  const h = rng.range(0.5, 1.1);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.1, 0),
    new THREE.Vector3(0.02, h * 0.5, 0.01),
    new THREE.Vector3(rng.range(-0.06, 0.06), h, rng.range(-0.06, 0.06)),
  ]);
  const g = taperedTube(curve, {
    tubular: 5,
    radial: 9,
    radius: () => rng.range(0.26, 0.4),
    uvScale: 1.2,
    wobble: 0.08,
    seed,
  });
  return addWhiteColor(g);
}

function makeLogArchetype(seed) {
  const rng = new RNG(seed);
  const len = rng.range(2.5, 4.6);
  const r = rng.range(0.18, 0.32);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-len / 2, r, 0),
    new THREE.Vector3(0, r * 1.05, rng.range(-0.15, 0.15)),
    new THREE.Vector3(len / 2, r, rng.range(-0.1, 0.1)),
  ]);
  return addWhiteColor(
    taperedTube(curve, {
      tubular: 8,
      radial: 8,
      radius: (t) => r * (1 - t * 0.15),
      uvScale: 2.0,
      wobble: 0.05,
      seed,
    }),
  );
}

// --- chunk ------------------------------------------------------------------

export class ForestChunk {
  constructor(path, index, seed, assets) {
    this.index = index;
    this.zNear = -index * CHUNK_LENGTH;
    this.zFar = this.zNear - CHUNK_LENGTH;
    this.group = new THREE.Group();
    this.group.name = `forest-${index}`;
    this.rng = new RNG((seed ^ Math.imul(index + 71, 2654435761)) >>> 0);
    this.assets = assets;
    this.instanced = [];
    this.treeColliders = [];
    this._build(path);
  }

  _addInstances(geo, mat, items, { shadow = true, colors = true } = {}) {
    if (!items.length) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    mesh.castShadow = shadow;
    mesh.receiveShadow = false;
    mesh.frustumCulled = true;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      _q.setFromEuler(_e.set(it.rx || 0, it.ry || 0, it.rz || 0));
      _s.set(it.sx ?? it.s ?? 1, it.sy ?? it.s ?? 1, it.sz ?? it.s ?? 1);
      _m.compose(_v.set(it.x, it.y, it.z), _q, _s);
      mesh.setMatrixAt(i, _m);
      if (colors) {
        if (it.color) mesh.setColorAt(i, it.color);
        else mesh.setColorAt(i, new THREE.Color(1, 1, 1));
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.group.add(mesh);
    this.instanced.push(mesh);
    return mesh;
  }

  _build(path) {
    const rng = this.rng;
    const A = this.assets;
    const zNear = this.zNear;
    const L = CHUNK_LENGTH;

    const treeBuckets = A.nearArchetypes.map(() => []);
    const farBuckets = A.farArchetypes.map(() => []);
    const clusterItems = [];
    const fernItems = [];
    const litterItems = [];
    const rockItems = [];
    const logItems = [];
    const stumpItems = [];

    // trees ---------------------------------------------------------------
    const nearCount = 36;
    const farCount = 32;
    const place = (bandMin, bandMax, count, buckets, isFar) => {
      for (let i = 0; i < count; i++) {
        const z = zNear - rng.range(0, L);
        const hw = path.halfWidth(z);
        const side = rng.sign();
        // bias toward the trail edge so the path feels enclosed
        const u = side * (hw + bandMin + Math.pow(rng.next(), 1.7) * (bandMax - bandMin));
        const x = path.x(z) + u;
        const y = path.groundY(x, z) - 0.06;
        const scale = (isFar ? rng.range(0.85, 1.3) : rng.range(0.78, 1.35));
        const ry = rng.range(0, Math.PI * 2);
        const tilt = rng.range(-0.035, 0.035);
        const bucket = rng.int(0, buckets.length - 1);
        const tint = new THREE.Color().setHSL(
          0.075 + rng.range(-0.015, 0.02),
          0.14 + rng.range(0, 0.16),
          0.38 + rng.range(-0.08, 0.1),
        );
        if (!isFar && Math.abs(u) < hw + 16) {
          const archR = (isFar ? A.farArchetypes : A.nearArchetypes)[bucket];
          this.treeColliders.push({
            x, y, z,
            r: Math.max(0.16, (archR.radius + 0.06) * scale),
            h: (archR.height || 10) * scale,
          });
        }
        buckets[bucket].push({
          x, y, z,
          s: scale,
          sx: scale,
          sy: scale * rng.range(0.94, 1.1),
          sz: scale,
          rx: tilt,
          rz: rng.range(-0.04, 0.04),
          ry,
          color: tint,
        });

        // foliage clusters
        const arch = (isFar ? A.farArchetypes : A.nearArchetypes)[bucket];
        if (arch) {
          for (const lp of arch.leaves) {
            _q.setFromEuler(_e.set(tilt, ry, 0));
            _v.set(lp.x, lp.y, lp.z).multiply(_s.set(scale, scale, scale)).applyQuaternion(_q);
            const wx = x + _v.x;
            const wy = y + _v.y;
            const wz = z + _v.z;
            clusterItems.push({
              x: wx,
              y: wy,
              z: wz,
              s: lp.scale * scale * rng.range(0.85, 1.15),
              ry: rng.range(0, Math.PI * 2),
              rx: rng.range(-0.12, 0.12),
              rz: rng.range(-0.12, 0.12),
              color: new THREE.Color().setHSL(
                0.22 + rng.range(-0.04, 0.025),
                rng.range(0.3, 0.52),
                rng.range(0.22, 0.38),
              ),
            });
          }
        }
      }
    };
    place(1.9, 30, nearCount, treeBuckets, false);
    place(26, 44, farCount, farBuckets, true);

    // saplings / understorey so the trail edge has layers
    for (let i = 0; i < 14; i++) {
      const z = zNear - rng.range(0, L);
      const hw = path.halfWidth(z);
      const side = rng.sign();
      const u = side * (hw + rng.range(1.1, 9));
      const x = path.x(z) + u;
      const y = path.groundY(x, z) - 0.04;
      const bucket = rng.int(0, A.nearArchetypes.length - 1);
      const scale = rng.range(0.24, 0.5);
      const ry = rng.range(0, Math.PI * 2);
      treeBuckets[bucket].push({
        x, y, z,
        s: scale, sx: scale, sy: scale * rng.range(1.0, 1.25), sz: scale,
        ry, rx: rng.range(-0.06, 0.06), rz: rng.range(-0.06, 0.06),
        color: new THREE.Color().setHSL(0.1, 0.12, 0.55),
      });
      const arch = A.nearArchetypes[bucket];
      for (const lp of arch.leaves) {
        if (rng.chance(0.55)) continue;
        _q.setFromEuler(_e.set(0, ry, 0));
        _v.set(lp.x, lp.y, lp.z).multiplyScalar(scale).applyQuaternion(_q);
        clusterItems.push({
          x: x + _v.x, y: y + _v.y, z: z + _v.z,
          s: lp.scale * scale * rng.range(1.1, 1.6),
          ry: rng.range(0, Math.PI * 2),
          color: new THREE.Color().setHSL(0.24 + rng.range(-0.04, 0.02), rng.range(0.3, 0.5), rng.range(0.2, 0.34)),
        });
      }
    }

    for (let b = 0; b < A.nearArchetypes.length; b++) {
      this._addInstances(A.nearArchetypes[b].wood, A.barkMat, treeBuckets[b], { shadow: true });
    }
    for (let b = 0; b < A.farArchetypes.length; b++) {
      this._addInstances(A.farArchetypes[b].wood, A.barkMatFar, farBuckets[b], { shadow: false });
    }
    this._addInstances(A.clusterGeo, A.leafMat, clusterItems, { shadow: true, colors: true });

    // low shrubs / understorey clumps ------------------------------------
    for (let i = 0; i < 46; i++) {
      const z = zNear - rng.range(0, L);
      const hw = path.halfWidth(z);
      const u = rng.sign() * (hw + rng.range(0.4, 11));
      const x = path.x(z) + u;
      const y = path.groundY(x, z);
      clusterItems.push({
        x, y: y + rng.range(0.25, 1.1), z,
        s: rng.range(1.1, 2.4),
        ry: rng.range(0, Math.PI * 2),
        rx: rng.range(-0.15, 0.15),
        color: new THREE.Color().setHSL(0.24 + rng.range(-0.04, 0.02), rng.range(0.32, 0.5), rng.range(0.17, 0.3)),
      });
    }

    // ferns & undergrowth -------------------------------------------------
    for (let i = 0; i < 150; i++) {
      const z = zNear - rng.range(0, L);
      const hw = path.halfWidth(z);
      const u = rng.sign() * (hw + rng.range(0.25, 9));
      const x = path.x(z) + u;
      const y = path.groundY(x, z);
      fernItems.push({
        x, y: y - 0.05, z,
        s: rng.range(0.55, 1.25),
        ry: rng.range(0, Math.PI * 2),
        rx: rng.range(-0.1, 0.1),
        color: new THREE.Color().setHSL(0.24 + rng.range(-0.05, 0.03), rng.range(0.3, 0.55), rng.range(0.22, 0.38)),
      });
    }
    this._addInstances(A.fernGeo, A.fernMat, fernItems, { shadow: false, colors: true });

    // leaf litter on and beside the trail --------------------------------
    for (let i = 0; i < 190; i++) {
      const z = zNear - rng.range(0, L);
      const hw = path.halfWidth(z);
      const u = rng.sign() * Math.pow(rng.next(), 0.65) * (hw + 1.5);
      const x = path.x(z) + u;
      const y = path.groundY(x, z) + 0.012;
      litterItems.push({
        x, y, z,
        s: rng.range(0.18, 0.55),
        rx: -Math.PI / 2 + rng.range(-0.12, 0.12),
        ry: rng.range(0, Math.PI * 2),
        rz: 0,
        color: new THREE.Color().setHSL(0.09 + rng.range(-0.03, 0.05), rng.range(0.25, 0.55), rng.range(0.2, 0.4)),
      });
    }
    this._addInstances(A.litterGeo, A.litterMat, litterItems, { shadow: false, colors: true });

    // boulders ------------------------------------------------------------
    for (let i = 0; i < 26; i++) {
      const z = zNear - rng.range(0, L);
      const hw = path.halfWidth(z);
      const u = rng.sign() * (hw + rng.range(0.7, 20));
      const x = path.x(z) + u;
      const y = path.groundY(x, z);
      const s = rng.range(0.25, 1.1);
      rockItems.push({
        x, y: y + s * 0.12, z,
        s,
        sx: s * rng.range(0.8, 1.5),
        sy: s * rng.range(0.5, 0.9),
        sz: s * rng.range(0.8, 1.5),
        rx: rng.range(0, 3),
        ry: rng.range(0, 6),
        rz: rng.range(0, 3),
        color: new THREE.Color().setHSL(0.1, rng.range(0.03, 0.12), rng.range(0.3, 0.5)),
      });
    }
    this._addInstances(A.rockGeo, A.rockMat, rockItems, { shadow: true });

    // fallen logs and stumps ---------------------------------------------
    for (let i = 0; i < 3; i++) {
      const z = zNear - rng.range(0, L);
      const hw = path.halfWidth(z);
      const u = rng.sign() * (hw + rng.range(1.2, 16));
      const x = path.x(z) + u;
      logItems.push({
        x,
        y: path.groundY(x, z),
        z,
        s: rng.range(0.8, 1.3),
        ry: rng.range(0, Math.PI * 2),
        rz: rng.range(-0.15, 0.15),
        color: new THREE.Color().setHSL(0.09, 0.12, rng.range(0.4, 0.62)),
      });
    }
    this._addInstances(A.logGeo, A.barkMat, logItems, { shadow: true });

    for (let i = 0; i < 3; i++) {
      const z = zNear - rng.range(0, L);
      const hw = path.halfWidth(z);
      const u = rng.sign() * (hw + rng.range(1.6, 22));
      const x = path.x(z) + u;
      stumpItems.push({
        x,
        y: path.groundY(x, z),
        z,
        s: rng.range(0.8, 1.4),
        ry: rng.range(0, 6.283),
        color: new THREE.Color().setHSL(0.09, 0.1, rng.range(0.45, 0.65)),
      });
    }
    this._addInstances(A.stumpGeo, A.barkMat, stumpItems, { shadow: true });
  }

  dispose() {
    for (const m of this.instanced) {
      m.dispose();
      m.removeFromParent();
    }
    this.instanced.length = 0;
    this.group.removeFromParent();
  }
}

// --- assets -----------------------------------------------------------------

export function createForestAssets(barkTex, leafTex, fernTex) {
  const barkMat = new THREE.MeshStandardMaterial({
    map: barkTex.map,
    normalMap: barkTex.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    vertexColors: true,
    roughness: 1.0,
    metalness: 0,
    envMapIntensity: 0.35,
    color: 0x9a8b75,
  });
  const barkMatFar = barkMat.clone();
  barkMatFar.vertexColors = true;

  const leafMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.82,
    metalness: 0,
    transparent: false,
  });
  leafMat.alphaToCoverage = true;
  applyWind(leafMat, 0.075);

  const fernMat = new THREE.MeshStandardMaterial({
    map: fernTex,
    alphaTest: 0.32,
    side: THREE.DoubleSide,
    roughness: 0.88,
    metalness: 0,
  });
  fernMat.alphaToCoverage = true;
  applyWind(fernMat, 0.05);

  const litterMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.95,
    metalness: 0,
  });

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x6a655a,
    roughness: 0.92,
    metalness: 0,
    flatShading: true,
  });

  const nearArchetypes = [];
  for (let i = 0; i < 5; i++) nearArchetypes.push(makeTreeArchetype(1013 + i * 977, true));
  const farArchetypes = [];
  for (let i = 0; i < 3; i++) farArchetypes.push(makeTreeArchetype(7001 + i * 449, false));

  const clusterGeo = crossedCards(1, 3);
  // a slightly cupped canopy card reads better than a flat cross
  clusterGeo.rotateX(0.12);

  return {
    barkMat,
    barkMatFar,
    leafMat,
    fernMat,
    litterMat,
    rockMat,
    nearArchetypes,
    farArchetypes,
    clusterGeo,
    fernGeo: crossedCards(1, 2),
    litterGeo: crossedCards(1, 1),
    rockGeo: new THREE.IcosahedronGeometry(0.6, 0),
    logGeo: makeLogArchetype(5150),
    stumpGeo: makeStumpArchetype(6161),
  };
}
