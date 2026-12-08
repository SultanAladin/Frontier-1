import * as THREE from 'three';
import {
  floorHeight, floorNormal, floorSlope, pathDistance, colonyDensity,
  sandMask, BOUNDS, reefGarden,
} from './terrain.js';
import {
  buildBranchingCoral, buildTableCoral, buildBrainCoral, buildTubeSponge,
  buildAnemone, buildSoftCoral, buildKelp, buildSeagrass, buildRock,
  buildPlate, buildPincushion,
} from './floraGeo.js';
import { makeOrganicMaterial, makeInstanced, finalizeInstanceAttributes, organicUniforms } from '../gfx/organic.js';
import { mulberry32, clamp, smoothstep, fbm2, noise2, lerp } from '../lib/noise.js';

// ===========================================================================
// Reef population.
//
// Everything is instanced and batched by geometry family (~18 draw calls).
// Placement is driven by analytic fields from terrain.js so the gardens,
// sand flats, kelp forest and reef walls all agree with the floor shader.
// ===========================================================================

const PAL = {
  branching: [[0.86, 0.20, 0.52], [0.94, 0.42, 0.20], [0.72, 0.16, 0.72],
    [0.96, 0.62, 0.34], [0.30, 0.72, 0.68], [0.92, 0.80, 0.55],
    [0.62, 0.28, 0.80], [0.88, 0.36, 0.40]],
  table: [[0.90, 0.50, 0.24], [0.78, 0.30, 0.42], [0.55, 0.66, 0.42],
    [0.84, 0.66, 0.32], [0.48, 0.34, 0.70], [0.72, 0.24, 0.30]],
  brain: [[0.78, 0.52, 0.28], [0.62, 0.66, 0.42], [0.80, 0.40, 0.36],
    [0.72, 0.58, 0.52], [0.56, 0.44, 0.30]],
  sponge: [[0.92, 0.42, 0.24], [0.70, 0.30, 0.52], [0.94, 0.66, 0.30],
    [0.46, 0.66, 0.60], [0.86, 0.52, 0.46]],
  anemone: [[0.96, 0.32, 0.60], [0.90, 0.48, 0.26], [0.62, 0.42, 0.90],
    [0.40, 0.80, 0.74], [0.96, 0.74, 0.52]],
  soft: [[0.94, 0.36, 0.66], [0.80, 0.30, 0.60], [0.98, 0.58, 0.38],
    [0.56, 0.34, 0.82]],
  kelp: [[0.13, 0.17, 0.055], [0.17, 0.20, 0.070], [0.10, 0.14, 0.05],
    [0.20, 0.22, 0.085], [0.16, 0.16, 0.10]],
  grass: [[0.22, 0.46, 0.22], [0.30, 0.52, 0.26], [0.18, 0.40, 0.24],
    [0.36, 0.48, 0.18]],
  rock: [[0.055, 0.070, 0.092], [0.085, 0.070, 0.098], [0.062, 0.088, 0.105],
    [0.105, 0.072, 0.078], [0.048, 0.078, 0.078], [0.070, 0.060, 0.090]],
  plate: [[0.22, 0.16, 0.34], [0.14, 0.24, 0.36], [0.30, 0.15, 0.28],
    [0.18, 0.16, 0.26]],
  cushion: [[0.90, 0.30, 0.56], [0.96, 0.62, 0.28], [0.70, 0.34, 0.80],
    [0.34, 0.74, 0.66], [0.94, 0.44, 0.34]],
  coralRock: [[0.20, 0.10, 0.16], [0.26, 0.17, 0.12], [0.14, 0.15, 0.20],
    [0.24, 0.13, 0.18]],
};

const GEO_CACHE = new Map();
function geo(key, fn) {
  if (!GEO_CACHE.has(key)) GEO_CACHE.set(key, fn());
  return GEO_CACHE.get(key);
}

// Push saturated hues: reef pigments are violent, but keep them under 1.
function jitterColor(c, r, amount = 0.1) {
  const k = 1 + (r - 0.5) * amount * 2;
  const mx = Math.max(c[0], c[1], c[2]);
  const sat = 1.55;
  const out = [0, 0, 0];
  for (let i = 0; i < 3; i++) out[i] = clamp((mx - (mx - c[i]) * sat) * k, 0, 1);
  return out;
}

function pick(arr, r) {
  return arr[Math.min(arr.length - 1, Math.floor(r * arr.length))];
}

function scatterPoints(rand, { x0, x1, z0, z1, cell, accept }) {
  const pts = [];
  for (let z = z0; z < z1; z += cell) {
    for (let x = x0; x < x1; x += cell) {
      const px = x + (rand() - 0.5) * cell * 1.5;
      const pz = z + (rand() - 0.5) * cell * 1.5;
      const k = accept(px, pz, rand);
      if (k > 0) pts.push({ x: px, z: pz, k });
    }
  }
  return pts;
}

// Weighted choice from the shared point list, so each geometry family takes a
// different subset of the same candidate sites (no stacks of identical clones).
// Each geometry family takes a different subset of the shared candidate list,
// so a site never receives two identical clones stacked on each other.
function takeSome(points, rand, keepFn, familyStride = 1) {
  const out = [];
  for (let i = 0; i < points.length; i += familyStride) {
    const p = points[i];
    if (keepFn(p, rand)) out.push(p);
  }
  return out;
}

function makeLayer(material, geoFn, points, palette, opts = {}) {
  if (!points.length) return null;
  const { scale = [1, 1], flex = 0.15, emit = 0, swaySeed = 1,
    scaleFn = null, emitFn = null, tintFn = null, tilt = 0.25, yOffset = -0.04 } = opts;

  // NOTE: geometry is cached per family, but per-instance attributes live on
  // the attribute buffers — so every layer must own a clone, or two layers
  // built from the same family would overwrite each other's instance data.
  const g = geoFn().clone();
  const mesh = makeInstanced(g, material, points.length);
  const { tint, phase, param } = mesh.userData.attrs;
  const m = new THREE.Matrix4();
  const rand = mulberry32(swaySeed * 7919 + points.length);

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const r = rand();
    let s = scaleFn ? scaleFn(p, r, rand) : lerp(scale[0], scale[1], Math.pow(r, 1.7));
    const y = floorHeight(p.x, p.z) + yOffset;
    const n = floorNormal(p.x, p.z, 1.2);
    const up = new THREE.Vector3(n[0], n[1], n[2]).lerp(new THREE.Vector3(0, 1, 0), 0.6).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2));
    m.compose(
      new THREE.Vector3(p.x, y, p.z), q,
      new THREE.Vector3(s, s * (0.92 + rand() * 0.2), s)
    );
    mesh.setMatrixAt(i, m);

    const col = tintFn ? tintFn(p, r) : jitterColor(pick(palette, rand()), r, 0.13);
    tint[i * 3] = col[0]; tint[i * 3 + 1] = col[1]; tint[i * 3 + 2] = col[2];
    phase[i * 4] = rand();
    phase[i * 4 + 1] = flex * (0.7 + rand() * 0.6);
    phase[i * 4 + 2] = rand();
    phase[i * 4 + 3] = emitFn ? emitFn(p, r, rand) : emit * (0.4 + rand() * 0.8);
    param[i * 2] = rand();
    param[i * 2 + 1] = rand();
  }
  finalizeInstanceAttributes(mesh);
  mesh.frustumCulled = false;
  return mesh;
}

// ---------------------------------------------------------------------------
// Quality tiers. Stride thins the instance lists (spatially evenly, since the
// scatter is grid-ordered), which is the cheapest possible LOD and keeps the
// composition identical at every setting.
export const TIERS = [
  { name: 'Low', stride: 6, anemTentacles: 12, fog: 0.0088, bloom: false, snow: 2500 },
  { name: 'Medium', stride: 3, anemTentacles: 16, fog: 0.0076, bloom: true, snow: 5000 },
  { name: 'High', stride: 2, anemTentacles: 20, fog: 0.0068, bloom: true, snow: 9000 },
  { name: 'Ultra', stride: 1, anemTentacles: 28, fog: 0.0062, bloom: true, snow: 16000 },
];

export function buildReef(group, tierIndex = 2) {
  const tier = TIERS[clamp(tierIndex, 0, TIERS.length - 1)];
  const stride = tier.stride;
  const material = makeOrganicMaterial({ side: THREE.DoubleSide });
  const rockMat = makeOrganicMaterial({ side: THREE.FrontSide });
  rockMat.uniforms = organicUniforms;

  const rand = mulberry32(20137);
  const layers = [];
  const add = (m) => { if (m) { group.add(m); layers.push(m); } };

  // tier thinning for the raw (single-geometry) families
  const TH = (pts) => (stride === 1 ? pts : pts.filter((_, i) => i % stride === 0));
  // and for the shared candidate lists used via takeSome
  const TS = (pts, rnd, keep, fam) => takeSome(pts, rnd, keep, fam * stride);

  const X0 = -132, X1 = 132, Z0 = -98, Z1 = 100;

  // ============================ BEDROCK ==================================
  const rockPts = scatterPoints(rand, {
    x0: X0, x1: X1, z0: Z0, z1: Z1, cell: 5.5,
    accept: (x, z, r) => {
      const s = floorSlope(x, z, 2.0);
      const g = reefGarden(x, z);
      if (pathDistance(x, z) < 6) return 0;
      // rubble gathers in fields (scree at the foot of scarps, storm lag)
      const field = smoothstep(0.34, 0.72, fbm2(x * 0.06 + 9, z * 0.06 - 4, 3, 913) + s * 0.35);
      const dens = 0.04 + field * 0.55 + g * 0.25;
      return r() < dens * 0.9 ? 0.4 + r() * 0.8 : 0;
    },
  });
  add(makeLayer(rockMat, () => geo('rock0', () => buildRock(11, 2, 0.42)), TH(rockPts), PAL.rock, {
    flex: 0, swaySeed: 2, scaleFn: (p, r) => 1.6 + Math.pow(r, 2.4) * 6.5,
  }));
  add(makeLayer(rockMat, () => geo('rock1', () => buildRock(29, 2, 0.30)), TH(rockPts), PAL.rock, {
    flex: 0, swaySeed: 3, scale: [0.6, 2.4],
  }));
  add(makeLayer(rockMat, () => geo('rock2', () => buildRock(67, 1, 0.55)), TH(rockPts), PAL.rock, {
    flex: 0, swaySeed: 4, scale: [0.25, 1.0],
  }));

  // Big reef plates: the stacked silhouettes from the concept art
  const platePts = scatterPoints(rand, {
    x0: X0, x1: X1, z0: Z0, z1: Z1, cell: 26,
    accept: (x, z, r) => {
      const s = floorSlope(x, z, 3);
      const g = reefGarden(x, z);
      if (pathDistance(x, z) < 11) return 0;
      return r() < 0.10 + s * 0.55 + g * 0.30 ? 1 : 0;
    },
  });
  add(makeLayer(rockMat, () => geo('plate', () => buildPlate(3, 1.0)), TH(platePts), PAL.plate, {
    flex: 0, swaySeed: 5, scaleFn: (p, r) => 1.3 + Math.pow(r, 1.8) * 2.4,
  }));

  // ============================= CORAL ===================================
  // Candidate colony sites: dense gardens, sparse flats.
  const colonyPts = scatterPoints(rand, {
    x0: X0 + 6, x1: X1 - 6, z0: Z0 + 4, z1: Z1 - 4, cell: 3.3,
    accept: (x, z, r) => {
      const d = colonyDensity(x, z);
      if (d < 0.10) return 0;
      return r() < smoothstep(0.10, 0.8, d) * 0.92 ? 0.4 + d : 0;
    },
  });
  // A second field for the sand specialists.
  const flatPts = scatterPoints(rand, {
    x0: X0 + 10, x1: X1 - 10, z0: Z0 + 6, z1: Z1 - 6, cell: 7.0,
    accept: (x, z, r) => {
      const s = sandMask(x, z);
      const d = colonyDensity(x, z);
      if (pathDistance(x, z) < 4.0) return 0;
      return r() < 0.10 + s * 0.30 + (1 - d) * 0.12 ? 1 : 0;
    },
  });

  add(makeLayer(material, () => geo('branch0', () => buildBranchingCoral(101, { depth: 4, spread: 0.72, flat: false, height: 1.0 })), TS(colonyPts, rand, () => true, 2), PAL.branching, {
    flex: 0.10, swaySeed: 11,
    scaleFn: (p, r) => 0.9 + Math.pow(r, 1.6) * 2.6,
    emitFn: (p, r, rnd) => (rnd() > 0.96 ? 0.10 + rnd() * 0.10 : 0),
  }));
  add(makeLayer(material, () => geo('branch1', () => buildBranchingCoral(202, { depth: 5, spread: 0.58, flat: true, height: 1.2 })), TS(colonyPts, rand, () => true, 3), PAL.soft, {
    flex: 0.17, swaySeed: 12, scale: [1.0, 2.8],
  }));
  add(makeLayer(material, () => geo('branch2', () => buildBranchingCoral(303, { depth: 3, spread: 0.95, flat: false, height: 0.7 })), TS(colonyPts, rand, () => true, 1), PAL.branching, {
    flex: 0.12, swaySeed: 13, scale: [0.5, 1.6],
  }));

  add(makeLayer(material, () => geo('table0', () => buildTableCoral(41, 2)), TS(colonyPts, rand, () => true, 4), PAL.table, {
    flex: 0.04, swaySeed: 21, scaleFn: (p, r) => 1.0 + Math.pow(r, 1.8) * 2.4,
  }));
  add(makeLayer(material, () => geo('brain0', () => buildBrainCoral(13)), TS(colonyPts, rand, () => true, 9), PAL.brain, {
    flex: 0, swaySeed: 31, scaleFn: (p, r) => 0.55 + Math.pow(r, 2.1) * 1.15,
  }));
  add(makeLayer(material, () => geo('sponge0', () => buildTubeSponge(53, 6)), TS(colonyPts, rand, () => true, 6), PAL.sponge, {
    flex: 0.05, swaySeed: 41, scale: [0.7, 2.4],
  }));
  add(makeLayer(material, () => geo('anem0', () => buildAnemone(61, 24)), TS(colonyPts, rand, () => true, 1), PAL.anemone, {
    flex: 0.30, swaySeed: 51, scale: [0.7, 2.2],
    emitFn: (p, r, rnd) => (rnd() > 0.93 ? 0.14 + rnd() * 0.12 : 0.0),
  }));
  add(makeLayer(material, () => geo('cush0', () => buildPincushion(23, 18)), TS(colonyPts, rand, () => true, 2), PAL.cushion, {
    flex: 0.03, swaySeed: 71, scale: [0.5, 1.8],
  }));
  add(makeLayer(material, () => geo('soft0', () => buildSoftCoral(19, 9)), TS(flatPts, rand, () => true, 1), PAL.soft, {
    flex: 0.34, swaySeed: 61, scale: [0.7, 2.4],
  }));

  // ============================= SEAGRASS ================================
  const grassPts = scatterPoints(rand, {
    x0: X0 + 8, x1: X1 - 8, z0: Z0 + 6, z1: Z1 - 6, cell: 2.6,
    accept: (x, z, r) => {
      if (pathDistance(x, z) < 1.5) return 0;
      const p = fbm2(x * 0.055 + 20, z * 0.055, 3, 3);
      const s = sandMask(x, z);
      return p > 0.40 && r() < 0.20 + s * 0.28 ? 1 : 0;
    },
  });
  add(makeLayer(material, () => geo('grass0', () => buildSeagrass(7, 12)), TH(grassPts.filter((_, i) => i % 2 === 0)), PAL.grass, {
    flex: 0.55, swaySeed: 81, scale: [0.7, 2.0],
  }));

  // =============================== KELP ==================================
  const kelpPts = scatterPoints(rand, {
    x0: X0 + 6, x1: 55, z0: 12, z1: Z1 - 4, cell: 4.8,
    accept: (x, z, r) => {
      if (pathDistance(x, z) < 3.5) return 0;
      const zone = smoothstep(-110, -40, x) * smoothstep(100, 46, z);
      // clumped: kelp grows in stands, not evenly
      const clump = Math.pow(fbm2(x * 0.05 + 3, z * 0.05 - 8, 3, 811), 1.6);
      const dens = 0.04 + zone * 0.9 * clump * 1.8 + reefGarden(x, z) * 0.15;
      return r() < dens * 0.75 ? 1 : 0;
    },
  });
  add(makeLayer(material, () => geo('kelp0', () => buildKelp(31, 9)), TH(kelpPts.filter((_, i) => i % 2 === 0)), PAL.kelp, {
    flex: 0.40, swaySeed: 91, scaleFn: (p, r) => 1.0 + Math.pow(r, 1.2) * 1.5,
  }));
  add(makeLayer(material, () => geo('kelp1', () => buildKelp(43, 4.5)), TH(kelpPts.filter((_, i) => i % 2 === 1)), PAL.kelp, {
    flex: 0.6, swaySeed: 92, scale: [0.5, 1.1], yOffset: 0.02,
  }));

  // ========================== DEAD CORAL BANK ============================
  // Bleached rubble blocks under the plate corals — the structural skeleton.
  const bankPts = scatterPoints(rand, {
    x0: X0, x1: X1, z0: Z0, z1: Z1, cell: 12,
    accept: (x, z, r) => {
      const g = reefGarden(x, z);
      if (pathDistance(x, z) < 8) return 0;
      return r() < g * 0.35 ? 1 : 0;
    },
  });
  add(makeLayer(rockMat, () => geo('rock0b', () => buildRock(151, 2, 0.55)), TH(bankPts), PAL.coralRock, {
    flex: 0, swaySeed: 101, scaleFn: (p, r) => 1.2 + Math.pow(r, 1.8) * 3.4,
  }));

  // ======================= TRAIL DEBRIS & PEBBLES =========================
  // The walkable ribbon gets swept-sand treatment in the floor shader, but a
  // completely clean ramp reads as a game path. Scatter rubble and shell grit
  // right up to the edge, thinning on the centre line.
  const debrisPts = scatterPoints(rand, {
    x0: X0, x1: X1, z0: Z0, z1: Z1, cell: 1.45,
    accept: (x, z, r) => {
      const pd = pathDistance(x, z);
      if (pd > 22) return 0;                  // only near the route
      const edge = smoothstep(0.0, 5.5, pd);  // cleanest right on the path
      const dens = 0.10 + edge * 0.85;
      return r() < dens ? 1 : 0;
    },
  });
  add(makeLayer(rockMat, () => geo('rock2', () => buildRock(67, 1, 0.55)), debrisPts, PAL.rock, {
    flex: 0, swaySeed: 111, scaleFn: (p, r) => 0.12 + Math.pow(r, 2.2) * 0.55,
    tilt: 0.9,
  }));
  add(makeLayer(rockMat, () => geo('rock1', () => buildRock(29, 2, 0.30)), debrisPts.filter((_, i) => i % 9 === 0), PAL.coralRock, {
    flex: 0, swaySeed: 112, scaleFn: (p, r) => 0.35 + Math.pow(r, 2.0) * 1.1,
  }));

  // ======================= VERGE PLANTING ================================
  // Right at the edge of the route the art needs continuous small life:
  // fans, tufts, pincushions — the stuff you see underfoot in the reference.
  const vergePts = scatterPoints(rand, {
    x0: X0, x1: X1, z0: Z0, z1: Z1, cell: 1.9,
    accept: (x, z, r) => {
      const pd = pathDistance(x, z);
      if (pd < 1.2 || pd > 16) return 0;
      const edge = smoothstep(1.2, 4.0, pd) * (1 - smoothstep(10.0, 16.0, pd));
      return r() < edge * 0.55 ? 1 : 0;
    },
  });
  add(makeLayer(material, () => geo('cush0', () => buildPincushion(23, 18)), vergePts.filter((_, i) => i % 2 === 0), PAL.cushion, {
    flex: 0.03, swaySeed: 121, scaleFn: (p, r) => 0.22 + Math.pow(r, 1.6) * 0.85,
  }));
  add(makeLayer(material, () => geo('soft0', () => buildSoftCoral(19, 9)), vergePts.filter((_, i) => i % 3 === 1), PAL.soft, {
    flex: 0.36, swaySeed: 122, scaleFn: (p, r) => 0.25 + Math.pow(r, 1.5) * 0.9,
  }));
  add(makeLayer(material, () => geo('grass0', () => buildSeagrass(7, 12)), vergePts.filter((_, i) => i % 2 === 1), PAL.grass, {
    flex: 0.6, swaySeed: 123, scaleFn: (p, r) => 0.30 + Math.pow(r, 1.4) * 0.85,
  }));
  add(makeLayer(material, () => geo('anem1x', () => buildAnemone(89, tier.anemTentacles)), vergePts.filter((_, i) => i % 5 === 2), PAL.anemone, {
    flex: 0.30, swaySeed: 124, scaleFn: (p, r) => 0.30 + Math.pow(r, 1.4) * 1.1,
    emitFn: (p, r, rnd) => (rnd() > 0.88 ? 0.16 : 0.0),
  }));

  return { layers, material, rockMat, kelpPts, colonyPts, flatPts, grassPts, debrisPts, vergePts };
}
