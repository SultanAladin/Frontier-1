import * as THREE from "three";
import { terrainHeight, terrainNormal, terrainSlope, WORLD } from "./World.js";
import { makeRng, smoothstep } from "../core/noise.js";
import { NOISE } from "../core/glsl.js";
import { makeKelpBlade } from "../life/GeometryFactory.js";

function kelpMaterial(fog, opts = {}) {
  const { baseColor = 0x2c5a3a, tipColor = 0x9fd06a, swayAmp = 1, height = 8 } = opts;
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBase: { value: new THREE.Color(baseColor) },
      uTip: { value: new THREE.Color(tipColor) },
      uSwayAmp: { value: swayAmp },
      uHeight: { value: height },
      uFogColor: { value: fog.color },
      uFogColorDeep: { value: fog.colorDeep },
      uFogDensity: { value: fog.density },
      uLightDir: { value: new THREE.Vector3(0.3, 1, 0.2) },
    },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSwayAmp;
      uniform float uHeight;
      attribute vec3 aRoot;
      attribute vec2 aRand;  // phase, heightScale
      varying float vH;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vRand;

      mat3 rotAxis(vec3 axis, float a){
        float s = sin(a);
        float c = cos(a);
        float oc = 1.0 - c;
        return mat3(
          oc*axis.x*axis.x+c,        oc*axis.x*axis.y-axis.z*s, oc*axis.z*axis.x+axis.y*s,
          oc*axis.x*axis.y+axis.z*s, oc*axis.y*axis.y+c,        oc*axis.y*axis.z-axis.x*s,
          oc*axis.z*axis.x-axis.y*s, oc*axis.y*axis.z+axis.x*s, oc*axis.z*axis.z+c
        );
      }

      void main(){
        float h = clamp(position.y / uHeight, 0.0, 1.0);
        vH = h;
        vRand = aRand.x;

        // Currents: slow surge + faster flutter, stronger toward the tip.
        float t = uTime;
        float bend = pow(h, 1.6);
        float sway = sin(t * 0.55 + aRand.x * 6.28 + aRoot.x * 0.09) * 0.55
                   + sin(t * 1.21 + aRand.x * 3.1 + aRoot.z * 0.13) * 0.22;
        float twist = cos(t * 0.42 + aRand.x * 4.4) * 0.3;

        vec3 p = position;
        // Lean the blade, keeping root anchored.
        p.x += sway * bend * uSwayAmp;
        p.z += sway * bend * uSwayAmp * 0.45;
        // Rotate around the blade's own axis for the twist.
        vec3 twisted = rotAxis(vec3(0.0, 1.0, 0.0), twist * bend) * p;
        p.x = twisted.x;
        p.z = twisted.z;

        // Per-instance yaw + height jitter.
        float yaw = aRand.x * 6.2831;
        mat3 yawM = rotAxis(vec3(0.0, 1.0, 0.0), yaw);
        p = yawM * p;
        p.y *= aRand.y;

        vec3 wpos = p + aRoot;
        vWorldPos = wpos;
        vNormalW = normalize(yawM * normal);
        gl_Position = projectionMatrix * viewMatrix * vec4(wpos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uBase;
      uniform vec3 uTip;
      uniform float uTime;
      uniform vec3 uLightDir;
      uniform vec3 uFogColor;
      uniform vec3 uFogColorDeep;
      uniform float uFogDensity;
      varying float vH;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vRand;
      ${NOISE}

      void main(){
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uLightDir);
        // Blades are thin: fake normals pointing away from the viewer slightly.
        float facing = abs(dot(N, V));
        float diffuse = 0.35 + abs(dot(N, L)) * 0.7;
        float trans = pow(max(dot(-N, L), 0.0), 1.5) * 0.55;

        vec3 col = mix(uBase, uTip, smoothstep(0.05, 0.95, vH));
        // Veins along the blade.
        float vein = vnoise(vec3(vWorldPos.x * 3.2, vWorldPos.y * 0.6, vWorldPos.z * 3.2));
        col *= 0.8 + vein * 0.5;
        // Mottled algae + age spots.
        float mottle = vnoise(vWorldPos * 1.4 + vRand * 20.0);
        col *= 0.85 + mottle * 0.3;

        col *= diffuse;
        col += uTip * trans * 0.7;

        // Backlit rim when looking toward the surface.
        float rim = pow(1.0 - facing, 2.0);
        col += vec3(0.35, 0.8, 0.6) * rim * 0.35;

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

export function createVegetation(scene, fog) {
  const group = new THREE.Group();
  group.name = "vegetation";
  const rand = makeRng(4242);

  // ---- Kelp forests: tall blades in clusters around the bowl ----
  const kelpH = 13;
  const blade = makeKelpBlade({ height: kelpH, width: 0.9, segsY: 16, segsX: 3 });
  const KELP_COUNT = 1400;

  // Instanced kelp via merged blade geometry with per-instance root/rand.
  const kGeo = blade.clone();
  // Build a single geometry containing KELP_COUNT blades? Too heavy; use InstancedBufferGeometry.
  const inst = new THREE.InstancedBufferGeometry();
  inst.index = kGeo.index;
  inst.attributes.position = kGeo.attributes.position;
  inst.attributes.normal = kGeo.attributes.normal;
  inst.attributes.uv = kGeo.attributes.uv;

  const roots = new Float32Array(KELP_COUNT * 3);
  const rands = new Float32Array(KELP_COUNT * 2);

  let placed = 0;
  let guard = 0;
  while (placed < KELP_COUNT && guard < KELP_COUNT * 60) {
    guard++;
    const a = rand() * Math.PI * 2;
    // Two bands: inner scatter and rim fringe.
    const band = rand() < 0.62 ? 0.15 + rand() * 0.5 : 0.55 + rand() * 0.4;
    const r = band * WORLD.radius;
    const x = Math.cos(a) * r + (rand() - 0.5) * 8;
    const z = Math.sin(a) * r + (rand() - 0.5) * 8;

    const slope = terrainSlope(x, z);
    if (slope > 0.55) continue;
    const y = terrainHeight(x, z) - 0.15;

    // Clumping: only grow where the forest mask says so.
    const clump = Math.sin(a * 5.0) * 0.5 + Math.sin(a * 11.3 + 1.7) * 0.3;
    if (rand() > 0.35 + clump * 0.5) continue;

    roots[placed * 3] = x;
    roots[placed * 3 + 1] = y;
    roots[placed * 3 + 2] = z;
    rands[placed * 2] = rand();
    rands[placed * 2 + 1] = 0.55 + rand() * 0.85;
    placed++;
  }
  const usedKelp = placed;

  inst.setAttribute("aRoot", new THREE.InstancedBufferAttribute(roots.slice(0, usedKelp * 3), 3));
  inst.setAttribute("aRand", new THREE.InstancedBufferAttribute(rands.slice(0, usedKelp * 2), 2));
  inst.instanceCount = usedKelp;

  const kelpMat = kelpMaterial(fog, {
    baseColor: 0x22452f,
    tipColor: 0xb8d96a,
    swayAmp: 2.6,
    height: kelpH,
  });
  const kelpMesh = new THREE.Mesh(inst, kelpMat);
  kelpMesh.frustumCulled = false;
  group.add(kelpMesh);

  // ---- Low sea grass: dense, short, a different green ----
  const grassH = 2.4;
  const grassBlade = makeKelpBlade({ height: grassH, width: 0.26, segsY: 5, segsX: 1 });
  const GRASS_N = 5200;
  const gInst = new THREE.InstancedBufferGeometry();
  gInst.index = grassBlade.index;
  gInst.attributes.position = grassBlade.attributes.position;
  gInst.attributes.normal = grassBlade.attributes.normal;
  gInst.attributes.uv = grassBlade.attributes.uv;
  const gRoots = new Float32Array(GRASS_N * 3);
  const gRands = new Float32Array(GRASS_N * 2);
  let gp = 0;
  guard = 0;
  while (gp < GRASS_N && guard < GRASS_N * 40) {
    guard++;
    const a = rand() * Math.PI * 2;
    const r = Math.pow(rand(), 0.7) * WORLD.radius * 0.92;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (terrainSlope(x, z) > 0.7) continue;
    const y = terrainHeight(x, z) - 0.05;
    gRoots[gp * 3] = x;
    gRoots[gp * 3 + 1] = y;
    gRoots[gp * 3 + 2] = z;
    gRands[gp * 2] = rand();
    gRands[gp * 2 + 1] = 0.4 + rand() * 1.1;
    gp++;
  }
  gInst.setAttribute("aRoot", new THREE.InstancedBufferAttribute(gRoots.slice(0, gp * 3), 3));
  gInst.setAttribute("aRand", new THREE.InstancedBufferAttribute(gRands.slice(0, gp * 2), 2));
  gInst.instanceCount = gp;

  const grassMat = kelpMaterial(fog, {
    baseColor: 0x2f5b3d,
    tipColor: 0x8fc46a,
    swayAmp: 0.7,
    height: grassH,
  });
  const grassMesh = new THREE.Mesh(gInst, grassMat);
  grassMesh.frustumCulled = false;
  group.add(grassMesh);

  // ---- Broad seagrass fans / palm-like fronds near the rim ----
  const fanGeo = makeKelpBlade({ height: 6, width: 3.2, segsY: 10, segsX: 6 });
  // Widen into a fan by scaling x with height.
  {
    const p = fanGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const t = y / 6;
      p.setX(i, p.getX(i) * (0.25 + t * 1.15));
    }
    fanGeo.computeVertexNormals();
  }
  const FAN_N = 420;
  const fInst = new THREE.InstancedBufferGeometry();
  fInst.index = fanGeo.index;
  fInst.attributes.position = fanGeo.attributes.position;
  fInst.attributes.normal = fanGeo.attributes.normal;
  fInst.attributes.uv = fanGeo.attributes.uv;
  const fRoots = new Float32Array(FAN_N * 3);
  const fRands = new Float32Array(FAN_N * 2);
  let fp = 0;
  guard = 0;
  while (fp < FAN_N && guard < FAN_N * 50) {
    guard++;
    const a = rand() * Math.PI * 2;
    const r = (0.6 + rand() * 0.36) * WORLD.radius;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (terrainSlope(x, z) > 0.65) continue;
    const y = terrainHeight(x, z) - 0.1;
    fRoots[fp * 3] = x;
    fRoots[fp * 3 + 1] = y;
    fRoots[fp * 3 + 2] = z;
    fRands[fp * 2] = rand();
    fRands[fp * 2 + 1] = 0.6 + rand() * 1.0;
    fp++;
  }
  fInst.setAttribute("aRoot", new THREE.InstancedBufferAttribute(fRoots.slice(0, fp * 3), 3));
  fInst.setAttribute("aRand", new THREE.InstancedBufferAttribute(fRands.slice(0, fp * 2), 2));
  fInst.instanceCount = fp;
  const fanMat = kelpMaterial(fog, {
    baseColor: 0x3a4a2c,
    tipColor: 0xb7c96b,
    swayAmp: 1.1,
    height: 6,
  });
  const fanMesh = new THREE.Mesh(fInst, fanMat);
  fanMesh.frustumCulled = false;
  group.add(fanMesh);

  // ---- Giant tube worms / coral bushes made of tapered spikes ----
  const spikeGeo = new THREE.ConeGeometry(0.11, 3.4, 5, 3, true);
  spikeGeo.translate(0, 1.7, 0);
  const SPIKE_N = 900;
  const sInst = new THREE.InstancedBufferGeometry();
  sInst.index = spikeGeo.index;
  sInst.attributes.position = spikeGeo.attributes.position;
  sInst.attributes.normal = spikeGeo.attributes.normal;
  sInst.attributes.uv = spikeGeo.attributes.uv;
  const sRoots = new Float32Array(SPIKE_N * 3);
  const sRands = new Float32Array(SPIKE_N * 2);
  let sp = 0;
  guard = 0;
  while (sp < SPIKE_N && guard < SPIKE_N * 40) {
    guard++;
    const a = rand() * Math.PI * 2;
    const r = (0.25 + rand() * 0.68) * WORLD.radius;
    const x = Math.cos(a) * r + (rand() - 0.5) * 10;
    const z = Math.sin(a) * r + (rand() - 0.5) * 10;
    if (terrainSlope(x, z) > 0.8) continue;
    const y = terrainHeight(x, z) - 0.2;
    sRoots[sp * 3] = x;
    sRoots[sp * 3 + 1] = y;
    sRoots[sp * 3 + 2] = z;
    sRands[sp * 2] = rand();
    sRands[sp * 2 + 1] = 0.35 + rand() * 1.0;
    sp++;
  }
  sInst.setAttribute("aRoot", new THREE.InstancedBufferAttribute(sRoots.slice(0, sp * 3), 3));
  sInst.setAttribute("aRand", new THREE.InstancedBufferAttribute(sRands.slice(0, sp * 2), 2));
  sInst.instanceCount = sp;
  const spikeMat = kelpMaterial(fog, {
    baseColor: 0x6a2f3a,
    tipColor: 0xff7a5a,
    swayAmp: 0.35,
    height: 3.4,
  });
  const spikeMesh = new THREE.Mesh(sInst, spikeMat);
  spikeMesh.frustumCulled = false;
  group.add(spikeMesh);

  scene.add(group);

  const mats = [kelpMat, grassMat, fanMat, spikeMat];

  return {
    group,
    update(t) {
      for (const m of mats) m.uniforms.uTime.value = t;
    },
    count: usedKelp + gp + fp + sp,
  };
}
