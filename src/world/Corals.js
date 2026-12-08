import * as THREE from "three";
import { terrainHeight, terrainSlope, WORLD } from "./World.js";
import { makeRng, fbm, ridged } from "../core/noise.js";
import { NOISE } from "../core/glsl.js";

// Coral-building: branch clusters, fans, brains, and tube sponges.
// Geometry is merged per type and then instanced-of-merged for performance.

function makeBranchCoral(rand) {
  // A recursive branching tube built from tapered cylinders.
  const parts = [];
  function branch(from, dir, len, rad, depth) {
    const to = from.clone().addScaledVector(dir, len);
    const g = new THREE.CylinderGeometry(rad * 0.62, rad, len, 6, 1, true);
    g.translate(0, len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    g.applyQuaternion(q);
    g.translate(from.x, from.y, from.z);
    parts.push(g);
    if (depth > 0) {
      const n = 2 + Math.floor(rand() * 2);
      for (let i = 0; i < n; i++) {
        const nd = dir
          .clone()
          .add(new THREE.Vector3(rand() - 0.5, rand() * 0.35, rand() - 0.5).multiplyScalar(1.5))
          .normalize();
        branch(to, nd, len * (0.62 + rand() * 0.22), rad * 0.66, depth - 1);
      }
    }
  }
  branch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), 0.9, 0.14, 3);
  return mergeGeometries(parts);
}

function makeBrainCoral(rand) {
  const g = new THREE.IcosahedronGeometry(1, 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = fbm(x * 2.2, y * 2.2, z * 2.2, 3) * 0.22;
    p.setXYZ(i, x * (1 + n), y * (0.55 + n * 0.5), z * (1 + n));
  }
  g.computeVertexNormals();
  g.translate(0, 0.35, 0);
  return g.toNonIndexed();
}

function makeFanCoral() {
  // A stiff lattice fan: a scaled plane with jagged top, doubled.
  const g = new THREE.PlaneGeometry(1.8, 2.4, 14, 14);
  g.translate(0, 1.2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const t = y / 2.4;
    p.setX(i, x * (0.3 + t * 0.9));
    p.setZ(i, Math.sin(x * 6.0 + y * 3.0) * 0.07);
  }
  g.computeVertexNormals();
  return g.toNonIndexed();
}

// Minimal merge (position/normal/uv) — avoids importing addons.
function mergeGeometries(geos) {
  geos = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let vCount = 0;
  for (const g of geos) vCount += g.attributes.position.count;
  const pos = new Float32Array(vCount * 3);
  const nor = new Float32Array(vCount * 3);
  const uv = new Float32Array(vCount * 2);
  let o = 0, ou = 0;
  for (const g of geos) {
    const P = g.attributes.position.array;
    const N = g.attributes.normal.array;
    const U = g.attributes.uv ? g.attributes.uv.array : null;
    pos.set(P, o);
    nor.set(N, o);
    if (U) uv.set(U, ou);
    o += P.length;
    ou += (U ? U.length : (P.length / 3) * 2);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return out;
}

function coralMaterial(color, color2, fog) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uColor2: { value: new THREE.Color(color2) },
      uLightDir: { value: new THREE.Vector3(0.3, 1, 0.2) },
      uFogColor: { value: fog.color },
      uFogColorDeep: { value: fog.colorDeep },
      uFogDensity: { value: fog.density },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos; varying vec3 vNormalW;
      void main(){
        // InstancedMesh: apply the per-instance transform by hand because
        // this is a raw ShaderMaterial (three doesn't inject the transform).
        mat4 im = mat4(1.0);
        mat3 im3 = mat3(1.0);
        #ifdef USE_INSTANCING
          im = instanceMatrix;
          im3 = mat3(instanceMatrix);
        #endif
        vec4 wp = modelMatrix * im * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * im3 * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uColor; uniform vec3 uColor2; uniform vec3 uLightDir;
      uniform vec3 uFogColor; uniform vec3 uFogColorDeep; uniform float uFogDensity;
      varying vec3 vWorldPos; varying vec3 vNormalW;
      ${NOISE}
      void main(){
        vec3 N = normalize(vNormalW);
        vec3 L = normalize(uLightDir);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float diff = clamp(dot(N, L) * 0.7 + 0.42, 0.0, 1.0);
        // Polyps: cellular noise on the surface.
        float polyps = vnoise(vWorldPos * 14.0);
        float cell = smoothstep(0.55, 0.85, polyps);
        vec3 base = mix(uColor, uColor2, clamp(vWorldPos.y * 0.12, 0.0, 1.0) * 0.8);
        base = mix(base, base * 1.55, cell * 0.7);
        // Slight emissive glow in the polyp mouths (biofluorescence).
        base += uColor2 * cell * 0.35;
        vec3 col = base * diff;
        float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
        col += uColor2 * fres * 0.35;
        float dist = length(cameraPosition - vWorldPos);
        float f = 1.0 - exp(-dist * uFogDensity);
        float depthT = clamp((vWorldPos.y + 40.0) / 90.0, 0.0, 1.0);
        vec3 fc = mix(uFogColorDeep, uFogColor, depthT);
        col = mix(col, fc, clamp(f, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

export function createCorals(scene, fog) {
  const rand = makeRng(55521);
  const group = new THREE.Group();
  group.name = "corals";
  scene.add(group);

  const types = [
    { geo: makeBranchCoral(rand), mat: coralMaterial(0xb8543f, 0xffb08a, fog), count: 220, scale: [0.8, 2.6] },
    { geo: makeBrainCoral(rand), mat: coralMaterial(0xc98a4b, 0xffd79b, fog), count: 180, scale: [1.0, 3.2] },
    { geo: makeFanCoral(), mat: coralMaterial(0x8a3f77, 0xe9a8d6, fog), count: 150, scale: [0.9, 2.4], double: true },
  ];

  const meshes = [];
  for (const t of types) {
    const geo = t.geo.index ? t.geo.toNonIndexed() : t.geo;
    geo.computeVertexNormals();
    const inst = new THREE.InstancedMesh(geo, t.mat, t.count);
    if (t.double) t.mat.side = THREE.DoubleSide;
    let placed = 0;
    let guard = 0;
    const mat4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    while (placed < t.count && guard < t.count * 80) {
      guard++;
      const a = rand() * Math.PI * 2;
      const r = (0.1 + Math.pow(rand(), 0.8) * 0.85) * WORLD.radius;
      const x = Math.cos(a) * r + (rand() - 0.5) * 12;
      const z = Math.sin(a) * r + (rand() - 0.5) * 12;
      if (terrainSlope(x, z) > 0.6) continue;
      const y = terrainHeight(x, z) - 0.15;
      // Corals grow on reef ridges, not open sand.
      const reef = ridged(x * 0.032, 2.2, z * 0.032, 3);
      const mask = Math.abs(fbm(x * 0.02 + 5.1, 0.2, z * 0.02 - 3.3, 3)) * 2;
      if (rand() > 0.25 + mask * 0.6) continue;

      p.set(x, y, z);
      q.setFromEuler(new THREE.Euler((rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.3));
      const sc = t.scale[0] + rand() * (t.scale[1] - t.scale[0]);
      s.set(sc * (0.85 + rand() * 0.35), sc, sc * (0.85 + rand() * 0.35));
      mat4.compose(p, q, s);
      inst.setMatrixAt(placed, mat4);
      placed++;
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = false;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    group.add(inst);
    meshes.push(inst);
  }

  const mats = types.map((t) => t.mat);
  return {
    group,
    update(t) {
      for (const m of mats) m.uniforms.uTime.value = t;
    },
  };
}
