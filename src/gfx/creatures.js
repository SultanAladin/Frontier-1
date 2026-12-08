import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { CAUSTIC_GLSL } from './caustics.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, noise2, fbm2, clamp, smoothstep, lerp } from '../lib/noise.js';
import { floorHeight, WATERLINE } from '../world/terrain.js';

// ===========================================================================
// MARINE LIFE
//
//  · fish boids   — 4 species, 5 flocks, ~1400 instances, tail-wag in the
//                   vertex shader, CPU-driven flock anchors with per-fish
//                   orbits (reads as flocking, costs almost nothing)
//  · sharks       — 5, wide patrolling rings, body undulation, dorsal fins
//  · whales       — 2 huge silhouettes up in the sea + 1 gliding in the air gap
//  · manta rays   — 3, wing flap, drifting in the light shafts
//  · electric eels— 9 at the Eel Hollow, with procedural arc discharge
//  · jellyfish    — 60, translucent, pulsing, bioluminescent
// ===========================================================================

// ---------------------------------------------------------------- geometry
function nonIndexed(g) { return g.index ? g.toNonIndexed() : g; }
function merge(parts) { const g = mergeGeometries(parts.map(nonIndexed), false); g.computeVertexNormals(); return g; }

// Fusiform fish body with tail, dorsal and pectoral fins. Nose at +Z.
function buildFish(seed, opts = {}) {
  const { len = 1, girth = 0.30, flat = 1, tail = 1, dorsal = 0.16 } = opts;
  const rand = mulberry32(seed);
  const parts = [];

  // body: a sphere stretched along Z with a tapered tail
  const body = new THREE.SphereGeometry(0.5, 12, 8);
  const bp = body.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    let x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
    const t = (z + 0.5);                 // 0 = tail, 1 = nose
    const narrow = Math.pow(t, 0.55);    // thin at the tail
    const taper = 0.30 + 0.70 * narrow;
    const nose = 1 - Math.pow(Math.max(0, t - 0.72) / 0.28, 2.0) * 0.55;
    x *= taper * girth * flat * len;
    y *= taper * girth * nose * len;
    z *= 0.5 * len;
    // hump behind the head
    y += Math.sin(t * Math.PI) * girth * 0.10 * len;
    bp.setXYZ(i, x, y, z);
  }
  body.computeVertexNormals();
  parts.push(body);

  // caudal fin (vertical fork)
  const caudal = new THREE.PlaneGeometry(0.02, 0.5 * tail, 1, 4);
  const cp = caudal.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i), y = cp.getY(i);
    const t = (y + 0.25 * tail) / (0.5 * tail);
    const fork = 0.28 * Math.pow(Math.abs(t - 0.5) * 2, 1.3);
    cp.setXYZ(i, x + fork * 0.30 * len, y * girth * 2.4, -0.5 * len * (1 - t * 0.35) - 0.02);
  }
  caudal.computeVertexNormals();
  parts.push(caudal);

  // dorsal fin
  const dgeo = new THREE.PlaneGeometry(0.30 * len, dorsal * 2.2, 3, 2);
  const dp = dgeo.attributes.position;
  for (let i = 0; i < dp.count; i++) {
    const x = dp.getX(i), y = dp.getY(i);
    dp.setXYZ(i, 0, y * 0.5 + girth * 0.35 * len, x * 1.0 + 0.02);
  }
  dgeo.computeVertexNormals();
  parts.push(dgeo);

  // pectoral fins (angled)
  for (const s of [-1, 1]) {
    const p = new THREE.PlaneGeometry(0.16 * len, 0.22 * len, 2, 2);
    const pp = p.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const x = pp.getX(i), y = pp.getY(i);
      pp.setXYZ(i, s * (0.06 * len + Math.abs(y) * 0.9), -girth * 0.18 * len + y * 0.25, x * 0.6 + 0.16 * len);
    }
    p.computeVertexNormals();
    parts.push(p);
  }
  return merge(parts);
}

// Shark: long body, big dorsal, crescent tail, gill slits implied by shading.
function buildShark(seed) {
  const parts = [];
  const body = new THREE.SphereGeometry(0.5, 16, 11);
  const bp = body.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
    const t = z + 0.5;                     // 0 tail, 1 nose
    const taper = 0.22 + 0.78 * Math.pow(Math.sin(Math.PI * clamp(t * 0.92 + 0.06, 0, 1)), 0.42);
    // flattened, torpedo cross-section
    const sq = 0.72;
    bp.setX(i, x * taper * 0.30);
    bp.setY(i, y * taper * 0.26 * (t > 0.55 ? 1 : 0.85) * sq + (1 - t) * 0.03);
    bp.setZ(i, z * 2.0);
  }
  body.computeVertexNormals();
  parts.push(body);

  // dorsal fin
  const dorsal = new THREE.PlaneGeometry(0.55, 0.42, 4, 3);
  const dp = dorsal.attributes.position;
  for (let i = 0; i < dp.count; i++) {
    const x = dp.getX(i), y = dp.getY(i);
    const sweep = (x + 0.275) / 0.55;
    dp.setXYZ(i, 0, Math.abs(y) * 0.9 + 0.10, x - sweep * 0.22 - 0.05);
  }
  dorsal.computeVertexNormals();
  parts.push(dorsal);

  // pectoral fins (broad, swept back)
  for (const s of [-1, 1]) {
    const p = new THREE.PlaneGeometry(0.62, 0.56, 3, 3);
    const pp = p.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const x = pp.getX(i), y = pp.getY(i);
      const sweep = (y + 0.28) / 0.56;
      pp.setXYZ(i, s * (0.06 + Math.abs(x) * 1.05), -0.10 - sweep * 0.03,
        0.18 + y * 0.5 - sweep * 0.30);
    }
    p.computeVertexNormals();
    parts.push(p);
  }

  // crescent caudal fin
  const caud = new THREE.PlaneGeometry(0.9, 0.75, 6, 5);
  const cp = caud.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i), y = cp.getY(i);
    const t = (y + 0.375) / 0.75;
    // crescent: carve the middle
    const notch = Math.abs(x) < 0.16 ? 0.30 : 0;
    const yy = y < 0 ? -(Math.abs(y) * (0.55 + 0.9 * Math.abs(x)) * 1.5) : y;
    cp.setXYZ(i, x * 0.55, yy - notch, -0.98 - Math.abs(y) * 0.22);
  }
  caud.computeVertexNormals();
  parts.push(caud);

  // anal + second dorsal (small)
  for (const [zz, yy, w, h] of [[-0.55, -0.12, 0.18, 0.12], [-0.62, 0.06, 0.14, 0.10]]) {
    const f = new THREE.PlaneGeometry(w, h, 2, 2);
    f.translate(0, yy, zz);
    parts.push(f);
  }
  return merge(parts);
}

// Whale: the big one. Low-poly but the silhouette does the work.
function buildWhale(seed) {
  const parts = [];
  const body = new THREE.SphereGeometry(0.5, 20, 13);
  const bp = body.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
    const t = z + 0.5;
    // fat front third, long taper, slightly flattened
    const taper = 0.10 + 0.90 * Math.pow(Math.sin(Math.PI * clamp(t * 0.88 + 0.10, 0, 1)), 0.35);
    const belly = y < 0 ? 0.92 : 1.0;
    bp.setX(i, x * taper * 0.30);
    bp.setY(i, y * taper * 0.28 * belly);
    bp.setZ(i, z * 3.2);
  }
  body.computeVertexNormals();
  parts.push(body);

  // flukes (horizontal)
  const fluke = new THREE.PlaneGeometry(1.9, 0.55, 8, 3);
  const fp = fluke.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i), y = fp.getY(i);
    const t = Math.abs(x) / 0.95;
    const notch = 1 - 0.65 * Math.exp(-Math.pow(x / 0.22, 2));
    fp.setXYZ(i, x, 0.0, -1.62 - Math.abs(y) * 0.9 * notch);
  }
  fluke.computeVertexNormals();
  parts.push(fluke);

  // pectoral flippers (long, white underside in some species)
  for (const s of [-1, 1]) {
    const p = new THREE.PlaneGeometry(1.1, 0.42, 4, 2);
    const pp = p.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const x = pp.getX(i), y = pp.getY(i);
      const sweep = (x + 0.55) / 1.1;
      pp.setXYZ(i, s * (0.05 + sweep * 1.05), -0.16 - sweep * 0.05, 0.62 - sweep * 0.30 + y * 0.12);
    }
    p.computeVertexNormals();
    parts.push(p);
  }
  // small dorsal
  const dor = new THREE.PlaneGeometry(0.42, 0.16, 3, 2);
  dor.translate(0, 0.145, -0.42);
  parts.push(dor);
  return merge(parts);
}

// Manta: two wings and a flat head.
function buildManta(seed) {
  const parts = [];
  const wing = new THREE.PlaneGeometry(3.2, 1.2, 14, 8);
  const wp = wing.attributes.position;
  for (let i = 0; i < wp.count; i++) {
    const x = wp.getX(i), y = wp.getY(i);
    const t = clamp(Math.abs(x) / 1.6, 0, 1);
    const chord = Math.pow(Math.max(0, 1 - t), 0.62) * 0.85 + 0.05;
    const z = y * chord * 3.2 - t * 0.32;
    const thick = Math.cos(t * Math.PI * 0.5) * 0.055;
    const droop = -t * t * 0.22;
    wp.setXYZ(i, x, thick * (1 - Math.abs(y) * 0.6) + droop, z);
  }
  wing.computeVertexNormals();
  parts.push(wing);
  // cephalic fins
  for (const s of [-1, 1]) {
    const f = new THREE.PlaneGeometry(0.16, 0.42, 2, 3);
    const fp = f.attributes.position;
    for (let i = 0; i < fp.count; i++) fp.setXYZ(i, s * (0.1 + Math.abs(fp.getX(i)) * 0.6), 0.01, fp.getY(i) + 0.85);
    f.computeVertexNormals();
    parts.push(f);
  }
  // tail
  const tail = new THREE.CylinderGeometry(0.012, 0.004, 1.2, 4);
  tail.rotateX(Math.PI / 2);
  tail.translate(0, 0.02, -1.3);
  parts.push(tail);
  return merge(parts);
}

// Electric eel: a long tapering ribbon with a caudal fin.
function buildEel(seed) {
  const parts = [];
  const segs = 26, len = 2.6;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const r = (0.055 * (1 - t * 0.85) + 0.004) * (1 + 0.5 * Math.sin(t * Math.PI * 0.8));
    const h = len / segs;
    const g = new THREE.CylinderGeometry(r * 0.94, r, h, 5, 1, false);
    g.rotateX(Math.PI / 2);
    g.translate(0, 0, -t * len);
    parts.push(g);
  }
  // caudal fin
  const fin = new THREE.PlaneGeometry(0.02, 0.12, 1, 4);
  const fp = fin.attributes.position;
  for (let i = 0; i < fp.count; i++) fp.setXYZ(i, 0, fp.getY(i), fp.getZ(i) * 1.6 - len * 0.75);
  fin.computeVertexNormals();
  parts.push(fin);
  return merge(parts);
}

// Jellyfish bell + tentacles.
function buildJelly(seed) {
  const parts = [];
  const bell = new THREE.SphereGeometry(0.5, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const bp = bell.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
    const r = Math.hypot(x, z);
    // flare the margin
    bp.setXYZ(i, x * (1 + r * 0.35), y * 0.85, z * (1 + r * 0.35));
  }
  bell.computeVertexNormals();
  parts.push(bell);
  // oral arms
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const g = new THREE.CylinderGeometry(0.012, 0.002, 0.85, 4, 3, true);
    g.translate(0, -0.42, 0);
    g.rotateZ(Math.cos(a) * 0.22);
    g.rotateX(Math.sin(a) * 0.22);
    g.translate(Math.cos(a) * 0.06, 0, Math.sin(a) * 0.06);
    parts.push(g);
  }
  return merge(parts);
}

// ---------------------------------------------------------------- material
export const marineUniforms = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(-0.52, 0.66, 0.55).normalize() },
  uSunColor: { value: new THREE.Color(0xcdeeff) },
  uSkyColor: { value: new THREE.Color(0x2e7c9c) },
  uFogColor: { value: new THREE.Color(0x0a3c4d) },
  uFogDensity: { value: 0.0068 },
  uBiolum: { value: 1.0 },
  uAlpha: { value: 1.0 },
  uTranslucent: { value: 0.0 },
};

const creatureVert = /* glsl */ `
precision highp float;
attribute vec4 aAnim;    // x: phase, y: wag amplitude, z: speed, w: hue shift
attribute vec3 aTint;
varying vec3 vTint;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vObj;
varying vec4 vAnim;
uniform float uTime;

void main(){
#ifdef USE_INSTANCING
  mat4 iMat = instanceMatrix;
#else
  mat4 iMat = mat4(1.0);
#endif
  vec3 p = position;

  // --- body wave: travels head->tail, amplitude grows toward the tail ----
  float tailT = clamp(-p.z * 1.2 + 0.3, 0.0, 1.6);
  float wave = sin(uTime * (2.2 + aAnim.z * 3.0) + aAnim.x * 6.2831 + p.z * 3.1);
  p.x += wave * aAnim.y * tailT * tailT * 0.55;

  vec4 wp = modelMatrix * iMat * vec4(p, 1.0);
  mat3 im = mat3(iMat);
  vec3 nrm = normalize(transpose(inverse(im)) * normal);

  vWorld = wp.xyz;
  vNormal = normalize(mat3(modelMatrix) * nrm);
  vTint = aTint;
  vObj = position;
  vAnim = aAnim;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const creatureFrag = /* glsl */ `
precision highp float;
${NOISE}
${CAUSTIC_GLSL}
uniform float uTime, uFogDensity, uBiolum, uAlpha, uTranslucent;
uniform vec3 uSunDir, uSunColor, uSkyColor, uFogColor;
varying vec3 vTint;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vObj;
varying vec4 vAnim;

void main(){
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorld);
  if(!gl_FrontFacing) N = -N;
  vec3 L = normalize(uSunDir);

  // countershading: pale belly, saturated back (nearly every fish does this)
  float belly = smoothstep(0.1, -0.6, dot(N, vec3(0.0, 1.0, 0.0)));
  vec3 base = mix(vTint, mix(vTint, vec3(0.92, 0.95, 0.94), 0.80), belly);

  // scale shimmer: thin-film-ish bands along the flank
  float scaleN = vnoise(vec2(vObj.z * 42.0, vObj.y * 46.0));
  base *= 0.90 + 0.20 * scaleN;
  float irid = pow(clamp(dot(N, normalize(L + V)), 0.0, 1.0), 22.0);
  base += mix(vec3(0.25, 0.6, 0.8), vec3(0.8, 0.4, 0.75), vAnim.w) * irid * 0.55;

  float ndl = dot(N, L);
  float wrap = clamp((ndl + 0.45) / 1.45, 0.0, 1.0);
  vec3 col = base * (uSunColor * (max(ndl, 0.0) * 0.85 + wrap * 0.45)
                   + uSkyColor * (0.16 + 0.30 * clamp(N.y, 0.0, 1.0)));

  // light through thin fins
  float back = pow(clamp(-ndl, 0.0, 1.0), 1.5);
  col += base * uSunColor * back * 0.55;

  // rim (the water wrapping each silhouette)
  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
  col += uSkyColor * fres * 0.45;

  // caustics on anything near the floor
  float caus = causticAt(vWorld, L, uTime, 0.42);
  col += uSunColor * pow(caus, 1.6) * 0.35;

  // bioluminescent lateral line
  float line = smoothstep(0.035, 0.0, abs(vObj.y - vTint.y * 0.0 - 0.02));
  float pulse = 0.5 + 0.5 * sin(uTime * 2.0 + vAnim.x * 20.0);
  if (vAnim.w > 0.85) col += vec3(0.3, 1.0, 0.95) * line * pulse * 0.9 * uBiolum;

  // fog
  float dist = length(cameraPosition - vWorld);
  float fog = 1.0 - exp(-dist * uFogDensity - dist * dist * 0.000010);
  col = mix(col, uFogColor * (1.0 + 0.9 * smoothstep(0.0, 20.0, vWorld.y)), clamp(fog, 0.0, 1.0));

  // ---- translucency (jellyfish, larvae, thin fins) ---------------------
  float a = 1.0;
  if (uTranslucent > 0.001) {
    float rim = pow(1.0 - abs(dot(N, V)), 2.2);
    float veil = 0.30 + 0.85 * rim;
    // internal organs / gonads read as a brighter core
    float core = smoothstep(0.55, 0.0, length(vObj.xy * vec2(1.6, 1.2)));
    col += base * core * 1.4;
    a = uAlpha * veil * (0.45 + 0.55 * uTranslucent);
    col *= 1.0 + rim * 1.2;
  }
  col = col / (1.0 + col * 0.35);
  gl_FragColor = vec4(col, a);
}
`;

// Every creature shares ONE uniform block, so a single write to
// marineUniforms.uTime animates the entire ocean. Variants that need their own
// constants (translucency, tint) get a material with extra uniforms merged in.
function makeCreatureMaterial(opts = {}) {
  const uniforms = opts.uniforms ? { ...marineUniforms, ...opts.uniforms } : marineUniforms;
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: creatureVert,
    fragmentShader: creatureFrag,
    side: opts.side ?? THREE.DoubleSide,
    transparent: opts.transparent ?? false,
    depthWrite: opts.depthWrite ?? true,
    blending: opts.blending ?? THREE.NormalBlending,
  });
}

function instancedCreature(geo, mat, count) {
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const n = count;
  geo.setAttribute('aAnim', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
  geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3));
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

// ---------------------------------------------------------------- species
export const SPECIES = {
  sardine: { geo: () => buildFish(11, { len: 0.42, girth: 0.30, tail: 1.0 }), tint: [0.62, 0.80, 0.86], wag: 0.55, speed: 1.0 },
  tang: { geo: () => buildFish(23, { len: 0.40, girth: 0.34, flat: 0.55, dorsal: 0.26 }), tint: [0.95, 0.82, 0.16], wag: 0.42, speed: 0.8 },
  anthias: { geo: () => buildFish(37, { len: 0.30, girth: 0.28, tail: 0.9 }), tint: [0.92, 0.24, 0.52], wag: 0.62, speed: 1.2 },
  wrasse: { geo: () => buildFish(53, { len: 0.55, girth: 0.26, tail: 1.1, dorsal: 0.20 }), tint: [0.30, 0.72, 0.66], wag: 0.48, speed: 0.7 },
};

// A flock: an anchor that drifts through the level plus per-fish orbits.
class Flock {
  constructor(rand, species, count, anchor, radius) {
    this.species = species;
    this.count = count;
    this.anchor = anchor;
    this.radius = radius;
    this.fish = [];
    for (let i = 0; i < count; i++) {
      const r = Math.pow(rand(), 0.6) * radius;
      const a = rand() * Math.PI * 2;
      this.fish.push({
        // local offset inside the school volume
        ox: Math.cos(a) * r,
        oy: (rand() - 0.5) * radius * 0.45,
        oz: Math.sin(a) * r * 1.2,
        // per-fish orbit
        amp: 0.6 + rand() * 2.2,
        freq: 0.25 + rand() * 0.55,
        phase: rand() * Math.PI * 2,
        scale: 0.72 + rand() * 0.6,
        wag: 0.7 + rand() * 0.6,
        hue: rand(),
      });
    }
  }
}

// ---------------------------------------------------------------- assembly
export function createMarineLife(scene, quality = 2) {
  const group = new THREE.Group();
  group.name = 'marine-life';
  scene.add(group);

  const rand = mulberry32(9091);
  const updaters = [];
  const mat = makeCreatureMaterial();

  // ---------------- FISH FLOCKS ----------------
  const flockDefs = [
    // one small school lives right over the spawn terrace, at eye height, so
    // the first thing the player sees moving is fish at arm's length.
    { species: 'sardine', count: 70, anchor: { x: 5, z: -58, y: 4.4, rx: 8, rz: 10, ry: 1.3, p: 1.1 }, radius: 3.0 },
    { species: 'sardine', count: 340, anchor: { x: 4, z: -46, y: 5.5, rx: 34, rz: 30, ry: 3.4, p: 0.4 }, radius: 6.5 },
    { species: 'sardine', count: 260, anchor: { x: -30, z: 22, y: 8.0, rx: 26, rz: 34, ry: 4.0, p: 2.1 }, radius: 5.2 },
    { species: 'tang', count: 180, anchor: { x: 26, z: 34, y: 3.4, rx: 20, rz: 24, ry: 2.2, p: 3.7 }, radius: 4.4 },
    { species: 'anthias', count: 240, anchor: { x: -18, z: -8, y: 4.2, rx: 22, rz: 26, ry: 2.6, p: 5.2 }, radius: 3.6 },
    { species: 'wrasse', count: 120, anchor: { x: 44, z: 4, y: 2.8, rx: 24, rz: 28, ry: 1.8, p: 1.3 }, radius: 3.0 },
    { species: 'sardine', count: 220, anchor: { x: 62, z: 62, y: 6.6, rx: 22, rz: 20, ry: 3.0, p: 4.4 }, radius: 5.8 },
  ];

  const flocks = [];
  for (const def of flockDefs) {
    const sp = SPECIES[def.species];
    const n = Math.max(24, Math.round(def.count * (quality >= 1 ? 1 : 0.5)));
    const mesh = instancedCreature(sp.geo(), mat, n);
    const anim = mesh.geometry.attributes.aAnim;
    const tint = mesh.geometry.attributes.aTint;
    const flock = new Flock(rand, sp, n, def.anchor, def.radius);

    // seed the static per-instance attributes
    for (let i = 0; i < n; i++) {
      const f = flock.fish[i];
      anim.setXYZW(i, f.phase, sp.wag * f.wag, sp.speed, f.hue);
      const j = 0.85 + rand() * 0.3;
      tint.setXYZ(i, clamp(sp.tint[0] * j, 0, 1), clamp(sp.tint[1] * j, 0, 1), clamp(sp.tint[2] * j, 0, 1));
    }
    anim.needsUpdate = true;
    tint.needsUpdate = true;
    group.add(mesh);
    flocks.push({ flock, mesh, n });
  }

  // per-frame fish integration (manual matrix writes: fast and allocation-free)
  const m4 = new Float32Array(16);
  const dummy = new THREE.Matrix4();
  updaters.push((t) => {
    for (const { flock, mesh, n } of flocks) {
      const arr = mesh.instanceMatrix.array;
      let idx = 0;
      const { anchor, fish } = flock;
      const cx = anchor.x + Math.sin(t * 0.055 + anchor.p) * anchor.rx;
      const cz = anchor.z + Math.cos(t * 0.043 + anchor.p * 1.7) * anchor.rz;
      const cy = anchor.y + Math.sin(t * 0.07 + anchor.p * 0.6) * anchor.ry;

      for (let i = 0; i < n; i++) {
        const f = fish[i];
        const tt = t * f.freq + f.phase;
        const x = cx + f.ox + Math.sin(tt) * f.amp;
        const y = cy + f.oy + Math.sin(tt * 1.7 + 1.1) * f.amp * 0.45;
        const z = cz + f.oz + Math.cos(tt * 1.3) * f.amp;
        const dx = Math.cos(tt);
        const dz = -Math.sin(tt * 1.3) * 1.3;
        const yaw = Math.atan2(dx, dz);
        const pitch = Math.sin(tt * 1.7 + 1.1) * 0.18;
        const cY = Math.cos(yaw), sY = Math.sin(yaw);
        const cP = Math.cos(pitch), sP = Math.sin(pitch);
        const s = f.scale;
        const o = i * 16;
        arr[o] = cY * s; arr[o + 1] = 0; arr[o + 2] = -sY * s; arr[o + 3] = 0;
        arr[o + 4] = sY * sP * s; arr[o + 5] = cP * s; arr[o + 6] = cY * sP * s; arr[o + 7] = 0;
        arr[o + 8] = sY * cP * s; arr[o + 9] = -sP * s; arr[o + 10] = cY * cP * s; arr[o + 11] = 0;
        arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1;
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  // ---------------- SHARKS ----------------
  const sharkGeo = buildShark(1);
  const sharkMat = makeCreatureMaterial({ side: THREE.DoubleSide });
  const SHARKS = 5;
  const sharkMesh = instancedCreature(sharkGeo, sharkMat, SHARKS);
  const sharks = [];
  for (let i = 0; i < SHARKS; i++) {
    const a = (i / SHARKS) * Math.PI * 2;
    sharks.push({
      cx: Math.cos(a) * 46, cz: Math.sin(a) * 34 + 6,
      rx: 34 + rand() * 26, rz: 26 + rand() * 22,
      y: 3.2 + rand() * 7.5,
      speed: 0.045 + rand() * 0.035,
      phase: rand() * 6.28,
      scale: 2.4 + rand() * 1.5,
      dir: rand() > 0.5 ? 1 : -1,
      wag: 0.10 + rand() * 0.06,
    });
  }
  {
    const anim = sharkMesh.geometry.attributes.aAnim;
    const tint = sharkMesh.geometry.attributes.aTint;
    for (let i = 0; i < SHARKS; i++) {
      const s = sharks[i];
      anim.setXYZW(i, s.phase, s.wag, 0.35, 0.2);
      tint.setXYZ(i, 0.30, 0.36, 0.42);
    }
    anim.needsUpdate = true;
    tint.needsUpdate = true;
  }
  group.add(sharkMesh);
  updaters.push((t) => {
    const arr = sharkMesh.instanceMatrix.array;
    for (let i = 0; i < SHARKS; i++) {
      const s = sharks[i];
      const a = t * s.speed * s.dir + s.phase;
      const x = s.cx + Math.cos(a) * s.rx;
      const z = s.cz + Math.sin(a) * s.rz;
      const y = s.y + Math.sin(t * 0.11 + s.phase) * 2.2;
      // tangent of the ellipse
      const dx = -Math.sin(a) * s.rx * s.dir;
      const dz = Math.cos(a) * s.rz * s.dir;
      const yaw = Math.atan2(dx, dz);
      const bank = Math.sin(a * 2.0) * 0.20;
      const pitch = Math.cos(t * 0.11 + s.phase) * 0.10;
      const cY = Math.cos(yaw), sY = Math.sin(yaw);
      const cB = Math.cos(bank), sB = Math.sin(bank);
      const cP = Math.cos(pitch), sP = Math.sin(pitch);
      const k = s.scale;
      // R = Ry * Rz(bank) * Rx(-pitch)
      const r00 = cY * cB, r01 = -cY * sB * cP - sY * sP, r02 = cY * sB * sP - sY * cP;
      const r10 = sB, r11 = cB * cP, r12 = -cB * sP;
      const r20 = -sY * cB, r21 = sY * sB * cP - cY * sP, r22 = -sY * sB * sP - cY * cP;
      const o = i * 16;
      arr[o] = r00 * k; arr[o + 1] = r10 * k; arr[o + 2] = r20 * k; arr[o + 3] = 0;
      arr[o + 4] = r01 * k; arr[o + 5] = r11 * k; arr[o + 6] = r21 * k; arr[o + 7] = 0;
      arr[o + 8] = r02 * k; arr[o + 9] = r12 * k; arr[o + 10] = r22 * k; arr[o + 11] = 0;
      arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1;
    }
    sharkMesh.instanceMatrix.needsUpdate = true;
  });

  // ---------------- WHALES ----------------
  const whaleGeo = buildWhale(2);
  const whaleMat = makeCreatureMaterial({ side: THREE.DoubleSide });
  const whales = [];
  const whaleMesh = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const mesh = new THREE.Mesh(whaleGeo, whaleMat);
    mesh.frustumCulled = false;
    mesh.scale.setScalar(i === 0 ? 3.4 : 2.4);
    whaleMesh.add(mesh);
    whales.push({
      mesh,
      // two in the sea (above the waterline), one ghosting through the air gap
      y: i === 0 ? WATERLINE + 16 : i === 1 ? WATERLINE + 26 : 26.0,
      rx: i === 0 ? 70 : 110, rz: i === 0 ? 55 : 85,
      cy: i * 30 - 20, speed: 0.012 + i * 0.004, phase: i * 2.4,
      scale: i === 0 ? 3.4 : i === 1 ? 2.6 : 1.5,
      inAir: i === 2,
    });
  }
  group.add(whaleMesh);
  updaters.push((t) => {
    for (const w of whales) {
      const a = t * w.speed + w.phase;
      const x = Math.cos(a) * w.rx + w.cy;
      const z = Math.sin(a) * w.rz + 10;
      const y = w.y + Math.sin(t * 0.05 + w.phase) * 2.5;
      w.mesh.position.set(x, y, z);
      const dx = -Math.sin(a) * w.rx;
      const dz = Math.cos(a) * w.rz;
      w.mesh.rotation.y = Math.atan2(dx, dz);
      w.mesh.rotation.z = Math.sin(a * 1.3) * 0.06;
    }
  });

  // ---------------- MANTA RAYS ----------------
  const mantaGeo = buildManta(3);
  const mantaMesh = instancedCreature(mantaGeo, mat, 2);
  {
    const anim = mantaMesh.geometry.attributes.aAnim;
    const tint = mantaMesh.geometry.attributes.aTint;
    for (let i = 0; i < 2; i++) {
      anim.setXYZW(i, rand(), 0.30, 0.5, rand());
      tint.setXYZ(i, 0.055, 0.075, 0.105);
    }
    anim.needsUpdate = true; tint.needsUpdate = true;
  }
  group.add(mantaMesh);
  updaters.push((t) => {
    const arr = mantaMesh.instanceMatrix.array;
    for (let i = 0; i < 2; i++) {
      const a = t * (0.022 + i * 0.008) + i * 2.1;
      const x = Math.cos(a) * (38 + i * 22) + 6;
      const z = Math.sin(a * 0.8) * (30 + i * 16);
      const y = 11 + i * 4.0 + Math.sin(t * 0.09 + i) * 1.4;
      const yaw = Math.atan2(-Math.sin(a), Math.cos(a * 0.8) * 0.8);
      const cY = Math.cos(yaw), sY = Math.sin(yaw);
      const roll = Math.sin(t * 0.13 + i) * 0.14;
      const cR = Math.cos(roll), sR = Math.sin(roll);
      const k = 0.42 + i * 0.10;
      const o = i * 16;
      arr[o] = cY * cR; arr[o + 1] = sR; arr[o + 2] = -sY * cR; arr[o + 3] = 0;
      arr[o + 4] = 0; arr[o + 5] = cR; arr[o + 6] = 0; arr[o + 7] = 0;
      arr[o + 8] = cY * sR; arr[o + 9] = -sR; arr[o + 10] = -sY * sR; arr[o + 11] = 0;
      arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1;
      // scale on the diagonal
      arr[o] *= k; arr[o + 5] *= k; arr[o + 10] *= k;
    }
    mantaMesh.instanceMatrix.needsUpdate = true;
  });

  // ---------------- ELECTRIC EELS ----------------
  const eelGeo = buildEel(4);
  const eelMat = makeCreatureMaterial({ side: THREE.FrontSide });
  const EELS = 9;
  const eelMesh = instancedCreature(eelGeo, eelMat, EELS);
  {
    const anim = eelMesh.geometry.attributes.aAnim;
    const tint = eelMesh.geometry.attributes.aTint;
    for (let i = 0; i < EELS; i++) {
      anim.setXYZW(i, rand(), 0.34 + rand() * 0.2, 1.0, 1.0); // w=1 → bioluminescent line
      tint.setXYZ(i, 0.13, 0.17, 0.13);
    }
    anim.needsUpdate = true; tint.needsUpdate = true;
  }
  group.add(eelMesh);
  const eelHollow = { x: 44, z: -18 };
  updaters.push((t) => {
    const arr = eelMesh.instanceMatrix.array;
    for (let i = 0; i < EELS; i++) {
      const a = t * (0.10 + i * 0.012) + i * 2.4;
      const r = 6.5 + (i % 3) * 2.2;
      const x = eelHollow.x + Math.cos(a) * r;
      const z = eelHollow.z + Math.sin(a * 1.13) * r;
      const groundY = floorHeight(x, z);
      const y = groundY + 0.35 + ((Math.sin(t * 0.6 + i) + 1) * 0.5) * 1.9;
      const yaw = Math.atan2(-Math.sin(a), Math.cos(a * 1.13) * 1.13);
      const cY = Math.cos(yaw), sY = Math.sin(yaw);
      const pitch = Math.sin(t * 0.5 + i) * 0.12;
      const cP = Math.cos(pitch), sP = Math.sin(pitch);
      const k = 0.75 + (i % 4) * 0.14;
      const o = i * 16;
      arr[o] = cY * k; arr[o + 1] = 0; arr[o + 2] = -sY * k; arr[o + 3] = 0;
      arr[o + 4] = sY * sP * k; arr[o + 5] = cP * k; arr[o + 6] = cY * sP * k; arr[o + 7] = 0;
      arr[o + 8] = sY * cP * k; arr[o + 9] = -sP * k; arr[o + 10] = cY * cP * k; arr[o + 11] = 0;
      arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1;
    }
    eelMesh.instanceMatrix.needsUpdate = true;
  });

  // electric arcs: additive line segments that crackle between the eels
  const arcGeo = new THREE.BufferGeometry();
  const ARC_SEGS = 220;
  const arcPos = new Float32Array(ARC_SEGS * 6);
  arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPos, 3));
  const arcMat = new THREE.LineBasicMaterial({
    color: new THREE.Color(0.55, 0.95, 1.0),
    transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const arcs = new THREE.LineSegments(arcGeo, arcMat);
  arcs.frustumCulled = false;
  group.add(arcs);
  updaters.push((t) => {
    const arr = arcGeo.attributes.position.array;
    const burst = Math.pow(Math.max(0, Math.sin(t * 1.6)), 12);   // periodic discharge
    for (let i = 0; i < ARC_SEGS; i++) {
      const seed = i * 13.37;
      const on = noise2(seed, Math.floor(t * 8) * 0.7) > 0.55 ? burst : 0;
      const a = noise2(seed * 1.7, Math.floor(t * 6)) * 6.28;
      const r = 2 + noise2(seed * 2.3, Math.floor(t * 5)) * 7;
      const x0 = eelHollow.x + Math.cos(a) * r;
      const z0 = eelHollow.z + Math.sin(a) * r;
      const y0 = floorHeight(x0, z0) + 0.2 + noise2(seed, 3) * 2.6;
      // idle segments collapse to zero length so they rasterise nothing
      const amp = on * 3.4;
      const x1 = x0 + (noise2(seed + 1, Math.floor(t * 9)) - 0.5) * amp;
      const y1 = y0 + (noise2(seed + 2, Math.floor(t * 9)) - 0.5) * amp * 0.8;
      const z1 = z0 + (noise2(seed + 3, Math.floor(t * 9)) - 0.5) * amp;
      arr[i * 6] = x0; arr[i * 6 + 1] = y0; arr[i * 6 + 2] = z0;
      arr[i * 6 + 3] = x1; arr[i * 6 + 4] = y1; arr[i * 6 + 5] = z1;
    }
    arcGeo.attributes.position.needsUpdate = true;
    arcMat.opacity = burst * burst * 0.95;
  });

  // ---------------- JELLYFISH ----------------
  const jellyGeo = buildJelly(5);
  const jellyMat = makeCreatureMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uAlpha: { value: 0.26 }, uTranslucent: { value: 1.0 } },
    blending: THREE.AdditiveBlending,
  });
  const JELLIES = quality >= 2 ? 60 : 26;
  const jellyMesh = instancedCreature(jellyGeo, jellyMat, JELLIES);
  const jellies = [];
  for (let i = 0; i < JELLIES; i++) {
    jellies.push({
      x: (rand() - 0.5) * 210, z: (rand() - 0.5) * 180 + 6,
      y: 8 + rand() * 9, phase: rand() * 6.28,
      speed: 0.05 + rand() * 0.09, scale: 0.13 + rand() * 0.30, drift: rand() * 0.4,
    });
  }
  {
    const anim = jellyMesh.geometry.attributes.aAnim;
    const tint = jellyMesh.geometry.attributes.aTint;
    for (let i = 0; i < JELLIES; i++) {
      anim.setXYZW(i, rand(), 0.0, 0.2, 0.4);      // w<0.85 → no biolum line
      const h = rand();
      tint.setXYZ(i, lerp(0.92, 0.62, h), lerp(0.60, 0.88, h), 0.98);
    }
    anim.needsUpdate = true; tint.needsUpdate = true;
  }
  group.add(jellyMesh);
  updaters.push((t) => {
    const arr = jellyMesh.instanceMatrix.array;
    for (let i = 0; i < JELLIES; i++) {
      const j = jellies[i];
      const x = j.x + Math.sin(t * j.speed + j.phase) * (2 + j.drift * 6);
      const z = j.z + Math.cos(t * j.speed * 0.8 + j.phase) * (2 + j.drift * 6);
      const bob = Math.sin(t * (0.35 + j.speed) + j.phase);
      const y = j.y + bob * 1.4;
      const s = j.scale * (1 + bob * 0.12);          // pulse
      const o = i * 16;
      arr[o] = s; arr[o + 1] = 0; arr[o + 2] = 0; arr[o + 3] = 0;
      arr[o + 4] = 0; arr[o + 5] = s; arr[o + 6] = 0; arr[o + 7] = 0;
      arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = s; arr[o + 11] = 0;
      arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1;
    }
    jellyMesh.instanceMatrix.needsUpdate = true;
  });

  function update(t) {
    for (const u of updaters) u(t);
  }

  return { group, update, flocks, sharks: sharks.length, eelHollow };
}
