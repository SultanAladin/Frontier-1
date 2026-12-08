import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { floorHeight } from './terrain.js';
import { makeOrganicMaterial, organicUniforms } from '../gfx/organic.js';
import { mulberry32, clamp, lerp } from '../lib/noise.js';
import { buildRock } from './floraGeo.js';

// ---------------------------------------------------------------------------
// Hand-placed landmark set pieces. These are what the player walks between:
//  · the Leviathan Fall  — a whale skeleton, ribs standing like a nave
//  · the Kelp Cathedral  — a ring of stone pillars with kelp growing over them
//  · the Eel Hollow      — a basalt pit with a wrecked mooring
//  · the Western Shelf   — a stack of fossil shorelines
//  · the Bone Walkway    — vertebrae strung along the trail
// ---------------------------------------------------------------------------

// Bone material: a small lit shader that matches the reef's light model, so
// skeletons sit in the scene instead of floating on top of it.
const boneUniforms = {
  uSunDir: { value: new THREE.Vector3(-0.52, 0.66, 0.55).normalize() },
  uSunColor: { value: new THREE.Color(0xcdeeff) },
  uSkyColor: { value: new THREE.Color(0x2e7c9c) },
  uFogColor: { value: new THREE.Color(0x0a3c4d) },
  uFogDensity: { value: 0.0068 },
  uTime: { value: 0 },
};

function boneMat() {
  return new THREE.ShaderMaterial({
    uniforms: boneUniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vW; varying vec3 vN;
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uSunDir, uSunColor, uSkyColor, uFogColor;
      uniform float uFogDensity, uTime;
      varying vec3 vW; varying vec3 vN;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5); }
      void main(){
        vec3 N = normalize(vN);
        if(!gl_FrontFacing) N = -N;
        vec3 L = normalize(uSunDir);
        float ndl = max(dot(N, L), 0.0);
        // bone is porous: warm, slightly translucent, never pure white
        vec3 base = vec3(0.70, 0.645, 0.52);
        // staining from algae and iron — the skeletons are 140 years old
        float stain = h21(floor(vW.xz * 2.3 + vW.y * 1.7));
        base = mix(base, base * vec3(0.62, 0.70, 0.60), smoothstep(0.55, 1.0, stain) * 0.7);
        base = mix(base, vec3(0.42, 0.30, 0.26), smoothstep(0.9, 1.0, stain) * 0.5);
        float ao = 0.55 + 0.45 * clamp(N.y, 0.0, 1.0);
        vec3 col = base * (uSunColor * (ndl * 1.25 + 0.30) + uSkyColor * (0.16 + 0.30 * clamp(N.y, 0.0, 1.0))) * ao;
        float rim = pow(1.0 - abs(dot(N, normalize(cameraPosition - vW))), 2.6);
        col += uSkyColor * rim * 0.5;
        float d = length(cameraPosition - vW);
        col = mix(col, uFogColor, clamp(1.0 - exp(-d*uFogDensity - d*d*0.000010), 0.0, 1.0));
        col = col / (1.0 + col * 0.30);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

// A tapered bone: cylinder with rounded ends, bent along its length.
function buildBone(length, radius, bend = 0.25, seed = 1) {
  const parts = [];
  const segs = 8;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const r0 = radius * (1 - Math.pow(t0 - 0.5, 2) * 1.2);
    const r1 = radius * (1 - Math.pow(t1 - 0.5, 2) * 1.2);
    const g = new THREE.CylinderGeometry(r1, r0, length / segs, 7, 1);
    g.rotateZ(Math.PI / 2);
    g.translate(0, 0, length * t0);
    // curl
    g.translate(0, Math.sin(t0 * Math.PI) * bend * length * 0.06, 0);
    parts.push(g);
  }
  for (const s of [0, 1]) {
    const cap = new THREE.SphereGeometry(radius * 1.15, 8, 6);
    cap.translate(0, 0, s ? length : 0);
    parts.push(cap);
  }
  const geo = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)), false);
  geo.computeVertexNormals();
  return geo;
}

// ------------------------------------------------------------- WHALE FALL
// A 22 m baleen whale that fell through the sea. Built as a real skeleton:
// curved spine, nineteen rib pairs arching out of the sediment, skull with
// baleen jaws, and flippers thrown clear of the body.
function tubeAlong(points, radius, radial = 7, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'catmullrom', 0.4);
  const segs = Math.max(12, points.length * 8);
  const geo = new THREE.TubeGeometry(curve, segs, radius, radial, closed);
  return geo;
}

export function buildWhaleSkeleton(x, z, rotation = 0.3) {
  const g = new THREE.Group();
  const mat = boneMat();
  const gy = floorHeight(x, z);

  const L = 21;                 // nose-to-fluke
  const spineY = gy + 1.45;
  const N = 15;

  // ---- spine: one continuous tube, sagging into the sand ----------------
  const spinePts = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const px = (t - 0.5) * L * 0.92;
    const sag = Math.sin(t * Math.PI * 1.02) * 0.9;
    spinePts.push(new THREE.Vector3(px, spineY - sag * 0.55 + Math.sin(t * 9) * 0.02, Math.sin(t * 3) * 0.25));
  }
  const spine = new THREE.Mesh(tubeAlong(spinePts, 0.17, 8), mat);
  g.add(spine);

  // ---- vertebrae: individual bone knobs along the spine -----------------
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const px = (t - 0.5) * L * 0.92;
    const sag = Math.sin(t * Math.PI * 1.02) * 0.9;
    const py = spineY - sag * 0.55;
    const centrum = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.26, 10), mat);
    centrum.rotation.z = Math.PI / 2;
    centrum.position.set(px, py, Math.sin(t * 3) * 0.25);
    g.add(centrum);

    // neural spine — the blade that stands up
    const h = 0.55 + Math.sin(t * Math.PI) * 0.55;
    const blade = new THREE.Mesh(tubeAlong([
      new THREE.Vector3(px, py + 0.15, 0),
      new THREE.Vector3(px - 0.10, py + h * 0.6, 0),
      new THREE.Vector3(px - 0.22, py + h, 0),
    ], 0.085, 5), mat);
    g.add(blade);

    // ---- ribs: arches sweeping out and down into the sediment -----------
    if (i > 1 && i < N - 2) {
      const ribScale = Math.sin(((i - 1) / (N - 3)) * Math.PI * 0.95) * 0.85 + 0.35;
      for (const s of [-1, 1]) {
        const spread = 2.6 * ribScale + 1.1;
        const drop = 2.0 + ribScale * 1.1;
        const pts = [
          new THREE.Vector3(px, py - 0.1, 0),
          new THREE.Vector3(px + 0.25, py - 0.35, s * spread * 0.45),
          new THREE.Vector3(px + 0.3, py - drop * 0.55, s * spread * 0.88),
          new THREE.Vector3(px + 0.1, gy + 0.10, s * spread * 1.0),
        ];
        const rib = new THREE.Mesh(tubeAlong(pts, 0.055 * (0.8 + ribScale), 5), mat);
        g.add(rib);
        // a second, shorter spur reads as the split rib head
        if (i % 2 === 0) {
          const spur = new THREE.Mesh(tubeAlong([
            new THREE.Vector3(px, py - 0.1, 0),
            new THREE.Vector3(px - 0.3, py - 0.25, s * spread * 0.35),
            new THREE.Vector3(px - 0.5, gy + 0.08, s * spread * 0.62),
          ], 0.045, 4), mat);
          g.add(spur);
        }
      }
    }
  }

  // ---- skull ------------------------------------------------------------
  const skull = new THREE.Group();
  const ramus = new THREE.Mesh(tubeAlong([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(1.1, -0.12, 0),
    new THREE.Vector3(2.4, -0.55, 0),
  ], 0.34, 9), mat);
  ramus.rotateZ(0);
  skull.add(ramus);
  // cranium
  const cran = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 10), mat);
  cran.scale.set(1.25, 0.80, 0.95);
  cran.position.set(-0.3, 0.10, 0);
  skull.add(cran);
  // lower jaws — long, slightly open, resting in the sand
  for (const s of [-1, 1]) {
    const jaw = new THREE.Mesh(tubeAlong([
      new THREE.Vector3(0.2, -0.28, s * 0.55),
      new THREE.Vector3(2.0, -0.55, s * 0.85),
      new THREE.Vector3(3.6, -0.95, s * 0.92),
      new THREE.Vector3(4.6, -1.25, s * 0.80),
    ], 0.16, 7), mat);
    skull.add(jaw);
    // baleen plates: thin ribs hanging from the upper jaw
    for (let b = 0; b < 7; b++) {
      const bt = b / 6;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.55 - bt * 0.2, 0.16), mat);
      plate.position.set(0.6 + bt * 3.4, -0.55 - bt * 0.55, s * (0.55 + bt * 0.28));
      plate.rotation.z = 0.2;
      skull.add(plate);
    }
  }
  skull.position.set(L * 0.40, spineY + 0.15, 0);
  skull.rotation.y = -0.06;
  g.add(skull);

  // ---- flippers ---------------------------------------------------------
  for (const s of [-1, 1]) {
    const flip = new THREE.Mesh(tubeAlong([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.6, -0.1, s * 0.9),
      new THREE.Vector3(1.1, -0.45, s * 1.9),
      new THREE.Vector3(1.35, -0.9, s * 2.8),
    ], 0.12, 6), mat);
    flip.position.set(-2.6, gy + 1.1, 0);
    // finger bones splaying from the flipper root
    g.add(flip);
    for (let f = 0; f < 4; f++) {
      const a = (f / 3 - 0.5) * 0.7;
      const digit = new THREE.Mesh(tubeAlong([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.9 + a, -0.25, s * 2.0),
        new THREE.Vector3(1.5 + a * 1.4, -0.62, s * 3.1),
      ], 0.035, 4), mat);
      digit.position.set(-2.6, gy + 1.15, 0);
      g.add(digit);
    }
  }

  // ---- flukes, splayed on the sand at the tail --------------------------
  for (const s of [-1, 1]) {
    const fluke = new THREE.Mesh(tubeAlong([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-0.8, -0.2, s * 0.9),
      new THREE.Vector3(-1.7, -0.55, s * 1.9),
      new THREE.Vector3(-2.1, -0.95, s * 2.6),
    ], 0.07, 5), mat);
    fluke.position.set(-L * 0.46, spineY - 0.4, 0);
    g.add(fluke);
  }

  g.position.set(x, 0, z);
  g.rotation.y = rotation;
  g.scale.setScalar(1.4);   // ribs at ~4.5 m: it should dwarf the walker
  g.name = 'whale-fall';
  return g;
}

// --------------------------------------------------------- KELP CATHEDRAL
export function buildKelpCathedral(x, z) {
  const g = new THREE.Group();
  const rand = mulberry32(515);
  const mat = makeOrganicMaterial({ side: THREE.FrontSide });
  const rockMat = makeOrganicMaterial({ side: THREE.FrontSide });
  rockMat.uniforms = organicUniforms;

  // a ring of broken pillars
  const N = 9;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const r = 13 + rand() * 4;
    const px = Math.cos(a) * r;
    const pz = Math.sin(a) * r;
    const h = 6 + rand() * 9;
    const geo = new THREE.CylinderGeometry(1.1 + rand() * 0.8, 1.9 + rand() * 1.0, h, 9, 5);
    geo.translate(0, h / 2, 0);
    // craggy surface
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const vx = pos.getX(k), vy = pos.getY(k), vz = pos.getZ(k);
      const n = 1 + (Math.sin(vy * 1.7 + i) * 0.06 + Math.sin(vx * 3.1 + vz * 2.7) * 0.04);
      pos.setXYZ(k, vx * n, vy, vz * n);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, rockMat);
    m.position.set(px, floorHeight(x + px, z + pz) - 0.6, pz);
    m.rotation.z = (rand() - 0.5) * 0.09;
    m.rotation.y = rand() * 3;
    g.add(m);
  }
  g.position.set(x, 0, z);
  g.name = 'kelp-cathedral';
  return g;
}

// ------------------------------------------------------------- EEL HOLLOW
export function buildEelHollow(x, z) {
  const g = new THREE.Group();
  const rand = mulberry32(881);
  const rockMat = makeOrganicMaterial({ side: THREE.FrontSide });
  rockMat.uniforms = organicUniforms;

  // basalt boulders lining the pit
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + rand() * 0.3;
    const r = 9 + rand() * 6;
    const px = Math.cos(a) * r, pz = Math.sin(a) * r;
    const geo = buildRock(300 + i, 2, 0.55);
    const m = new THREE.Mesh(geo, rockMat);
    const s = 1.2 + rand() * 2.6;
    m.scale.setScalar(s);
    m.position.set(px, floorHeight(x + px, z + pz) - 0.3, pz);
    m.rotation.set(rand(), rand() * 6, rand() * 0.4);
    g.add(m);
  }

  // a wrecked mooring post with a chain — human presence in a non-human place
  const postGeo = new THREE.CylinderGeometry(0.22, 0.30, 6.2, 8);
  postGeo.translate(0, 3.1, 0);
  const postMat = new THREE.MeshBasicMaterial({ color: 0x1c2226 });
  const post = new THREE.Mesh(postGeo, postMat);
  post.position.set(0, floorHeight(x, z), 0);
  post.rotation.z = 0.07;
  g.add(post);

  const ring = new THREE.TorusGeometry(0.34, 0.075, 6, 14);
  const ringMesh = new THREE.Mesh(ring, postMat);
  ringMesh.position.set(0.1, 5.1, 0);
  ringMesh.rotation.y = 0.4;
  g.add(ringMesh);

  // chain links: draped from the post, falling to the sand and coiling
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    // catenary: drops fast, then lies flat
    const drop = 4.6 * (1 - Math.exp(-t * 3.4));
    const spread = t * 2.6;
    const coil = t > 0.55 ? Math.sin((t - 0.55) * 22) * 0.55 : 0;
    const link = new THREE.TorusGeometry(0.15, 0.042, 5, 10);
    const m = new THREE.Mesh(link, postMat);
    m.position.set(
      0.05 + spread * 0.55 + coil * 0.5,
      4.95 - drop,
      0.05 + spread * 0.75 + coil
    );
    // alternate the links 90° so it reads as a chain, not a tube
    m.rotation.set(Math.PI / 2, i % 2 ? Math.PI / 2 : 0, drop > 4.1 ? 0.4 : 0);
    g.add(m);
  }

  g.position.set(x, 0, z);
  g.name = 'eel-hollow';
  return g;
}

// ----------------------------------------------------------- WESTERN SHELF
export function buildShelf(x, z) {
  const g = new THREE.Group();
  const rand = mulberry32(313);
  const rockMat = makeOrganicMaterial({ side: THREE.FrontSide });
  rockMat.uniforms = organicUniforms;
  // six terraces, each a broad slab stepping up the slope
  for (let i = 0; i < 7; i++) {
    const geo = new THREE.CylinderGeometry(16 - i * 1.7, 16.4 - i * 1.7, 1.5 + rand() * 0.8, 22, 3, false);
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const vx = pos.getX(k), vy = pos.getY(k), vz = pos.getZ(k);
      const a = Math.atan2(vz, vx);
      const w = 1 + 0.13 * Math.sin(a * 3 + i) + 0.07 * Math.sin(a * 8 - i * 2);
      pos.setXYZ(k, vx * w, vy + Math.sin(a * 4 + i) * 0.25, vz * w);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, rockMat);
    m.position.set((rand() - 0.5) * 3, i * 2.1 - 2, (rand() - 0.5) * 3);
    m.rotation.y = rand() * 0.4;
    g.add(m);
  }
  g.position.set(x, floorHeight(x, z), z);
  g.name = 'western-shelf';
  return g;
}

// ------------------------------------------------------------ BONE WALKWAY
export function buildBoneWalkway(points) {
  const g = new THREE.Group();
  const mat = boneMat();
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const y = floorHeight(p.x, p.z);
    // centrum: a flattened disc with a hollow centre look
    const centrum = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.26, 0.34, 12), mat);
    centrum.position.set(p.x, y + 0.15, p.z);
    centrum.rotation.set(Math.PI / 2, 0, p.r);
    g.add(centrum);
    // transverse processes: short, thick, angled out and down
    for (const sgn of [-1, 1]) {
      const proc = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.045, 0.75, 5), mat);
      proc.position.set(
        p.x + Math.cos(p.r) * sgn * 0.42,
        y + 0.16,
        p.z - Math.sin(p.r) * sgn * 0.42
      );
      proc.rotation.set(0.0, -p.r, sgn * 1.15);
      g.add(proc);
    }
    // a low dorsal blade, mostly buried
    const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.42, 5), mat);
    blade.position.set(p.x, y + 0.34, p.z);
    blade.rotation.z = 0.32;
    g.add(blade);
  }
  g.name = 'bone-walkway';
  return g;
}

// --------------------------------------------------------------- WANDERER
// A single figure sitting on a coral outcrop with a staff. Small, distant,
// and it never moves — the level is quiet, not empty.
export function buildWanderer(x, z, yaw = 0) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x181d24 });
  const y = floorHeight(x, z);

  // cloak: a lathe profile, so it reads as cloth rather than a box
  const profile = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const r = 0.34 * (1 - Math.pow(t, 2.2)) + 0.05;
    profile.push(new THREE.Vector2(Math.max(r, 0.02), t * 1.32));
  }
  const cloak = new THREE.Mesh(new THREE.LatheGeometry(profile, 14), mat);
  cloak.position.set(0, 0.05, 0);
  g.add(cloak);

  // shoulders + hood
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), mat);
  hood.scale.set(1, 1.15, 1.1);
  hood.position.set(0, 1.40, 0.01);
  g.add(hood);

  // staff, planted in the sand
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 1.95, 5), mat);
  staff.position.set(-0.26, 0.95, 0.12);
  staff.rotation.z = 0.13;
  g.add(staff);
  // a single lantern of light on the staff — the only warm thing in the level
  const lantern = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.075, 0),
    new THREE.MeshBasicMaterial({ color: 0xffd9a0 })
  );
  lantern.position.set(-0.20, 1.86, 0.14);
  g.add(lantern);

  g.position.set(x, y, z);
  g.rotation.y = yaw;
  g.name = 'wanderer';
  return g;
}

// -------------------------------------------------------------- COLLECT
export function buildLandmarks(scene) {
  const group = new THREE.Group();
  group.name = 'landmarks';
  scene.add(group);

  const whale = buildWhaleSkeleton(6, 90, 0.22);
  group.add(whale);

  const cathedral = buildKelpCathedral(-58, 62);
  group.add(cathedral);

  const hollow = buildEelHollow(44, -18);
  group.add(hollow);

  const shelf = buildShelf(-104, -34);
  group.add(shelf);

  const walk = buildBoneWalkway([
    { x: 0, z: -58, r: 0.3 }, { x: 3, z: -50, r: 0.5 }, { x: 6.5, z: -42, r: 0.7 },
    { x: 9, z: -34, r: 0.9 }, { x: 10, z: -26, r: 1.1 },
  ]);
  group.add(walk);

  // the wanderer, sat on the outcrop where the routes cross
  const wanderer = buildWanderer(-8, 2, 2.5);
  group.add(wanderer);

  // a second, far off on the shelf, barely visible through the haze
  const wanderer2 = buildWanderer(-96, -28, -0.7);
  group.add(wanderer2);

  return { group, whale, cathedral, hollow, shelf, walk, wanderer };
}
