// Fallout layer: rubble fields on damaged blocks, wrecked vehicles,
// falling ash and drifting smoke plumes over ground zero.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, mat, matP, PartSet } from '../parts.js';
import { getMaterials } from '../materials.js';
import { buildTextureSet } from '../textures.js';
import { LAYOUT, cellCenter } from '../layout.js';
import { Rng, clamp } from '../../core/rng.js';

const { N, PITCH, LOT } = LAYOUT;

function globalTh(th, x, z, gz, extent) {
  const d = Math.hypot(x - gz.x, z - gz.z);
  const b = clamp(1.32 - d / (extent * 0.62), 0.16, 1.32);
  return clamp(th / b, 0.05, 4);
}

function rubbleChunkGeo() {
  // irregular concrete chunk: displaced icosahedron
  const g = new THREE.IcosahedronGeometry(1, 0);
  const pos = g.attributes.position;
  const rng = new Rng(4242);
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i,
      pos.getX(i) * rng.range(0.6, 1.4),
      pos.getY(i) * rng.range(0.4, 1.0),
      pos.getZ(i) * rng.range(0.6, 1.4));
  }
  g.computeVertexNormals();
  return g;
}
function rubbleMoundGeo() {
  const g = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = g.attributes.position;
  const rng = new Rng(777);
  for (let i = 0; i < pos.count; i++) {
    const f = rng.range(0.75, 1.3);
    pos.setXYZ(i, pos.getX(i) * f, pos.getY(i) * rng.range(0.5, 1.1), pos.getZ(i) * f);
  }
  g.computeVertexNormals();
  return g;
}

export function buildDebris(layout, scene, ctx) {
  const M = getMaterials();
  const T = buildTextureSet();
  const rng = new Rng((layout.seed ^ 0xdead) >>> 0);
  const gz = layout.groundZero;
  const extent = layout.extent;
  const group = new THREE.Group();
  group.name = 'debris';
  scene.add(group);

  /* ------------------------------------------- rubble mounds + chunks */
  const moundItems = [], chunkItems = [];
  const spots = [];
  for (const cell of layout.cells) {
    if (cell.use === 'build') {
      const b = layout.buildings.find((bb) => bb.cell === cell);
      const n = 3 + Math.floor(rng.float() * 4);
      for (let i = 0; i < n; i++) {
        const a = rng.range(0, Math.PI * 2);
        const r = Math.max(b.w, b.d) * 0.5 + rng.range(0.5, 7);
        spots.push({ x: b.cx + Math.cos(a) * r, z: b.cz + Math.sin(a) * r, s: rng.range(1.5, 4.5), b });
      }
    } else if (cell.use === 'empty' || cell.use === 'parking') {
      const n = cell.use === 'empty' ? 8 : 2;
      for (let i = 0; i < n; i++) {
        spots.push({
          x: cell.cx + rng.range(-LOT / 2 + 3, LOT / 2 - 3),
          z: cell.cz + rng.range(-LOT / 2 + 3, LOT / 2 - 3),
          s: rng.range(1.2, 5), b: null,
        });
      }
    }
  }
  for (const sp of spots) {
    const th = 0.42 + rng.range(-0.1, 0.18);
    const gTh = sp.b
      ? clamp((th - sp.b.dmgNoise) / Math.max(0.12, sp.b.blast), 0.05, 4)
      : globalTh(th, sp.x, sp.z, gz, extent);
    const sxz = sp.s, sy = sp.s * rng.range(0.35, 0.6);
    const base = mat(sp.x, sy * 0.35, sp.z, sxz, sy, sxz * rng.range(0.7, 1.3), rng.range(0, 6.28));
    moundItems.push({
      m: mat(sp.x, -10, sp.z, 0.01, 0.01, 0.01), // hidden base
      stageIn: 0, stageOut: 0,
      alt: base, altAt: gTh, altEnd: Infinity, soot: 0.7,
      color: { r: 0.95, g: 0.93, b: 0.9 },
    });
    // chunks orbiting the mound
    const chunks = 3 + Math.floor(rng.float() * 5);
    for (let c = 0; c < chunks; c++) {
      const a = rng.range(0, Math.PI * 2);
      const rr = sxz * rng.range(0.5, 1.4);
      const cs = rng.range(0.25, 1.1);
      chunkItems.push({
        m: mat(sp.x, -10, sp.z, 0.01, 0.01, 0.01),
        stageIn: 0, stageOut: 0,
        alt: mat(sp.x + Math.cos(a) * rr, cs * 0.4, sp.z + Math.sin(a) * rr,
          cs, cs * rng.range(0.5, 1), cs, rng.range(0, 6.28), rng.range(-0.5, 0.5), rng.range(-0.5, 0.5)),
        altAt: gTh + rng.range(0, 0.1), altEnd: Infinity, soot: 0.75,
        color: { r: rng.range(0.7, 1.05), g: rng.range(0.68, 1), b: rng.range(0.64, 0.96) },
      });
    }
  }

  const mounds = new PartSet('mounds', rubbleMoundGeo(), M.rubble, moundItems, { color: true });
  const chunks = new PartSet('chunks', rubbleChunkGeo(), M.rubble, chunkItems, { color: true });
  group.add(mounds.mesh, chunks.mesh);

  /* -------------------------------------------------- wrecked vehicles */
  // reuse the car geometry from props via a light rebuild
  const wreckItems = [];
  for (let i = 0; i < 60; i++) {
    const kx = rng.int(0, N - 1), kz = rng.int(0, N - 1);
    const onRoad = rng.chance(0.55);
    const lineX = cellCenter(0) - PITCH / 2 + rng.int(0, N) * PITCH;
    const lineZ = cellCenter(0) - PITCH / 2 + rng.int(0, N) * PITCH;
    const x = onRoad ? lineX + rng.range(-6, 6) : cellCenter(kx) + rng.range(-LOT / 2, LOT / 2);
    const z = onRoad ? lineZ + rng.range(-30, 30) : cellCenter(kz) + rng.range(-LOT / 2, LOT / 2);
    const th = 0.36 + rng.range(-0.08, 0.2);
    const gTh = globalTh(th, x, z, gz, extent);
    const flip = rng.chance(0.4);
    wreckItems.push({
      m: mat(x, -10, z, 0.01, 0.01, 0.01),
      stageIn: 0, stageOut: 0,
      alt: flip
        ? mat(x, 1.0, z, 1, 1, 1, rng.range(0, 6.28), Math.PI * 0.95, rng.range(-0.2, 0.2))
        : mat(x, 0.05, z, 1, 1, 1, rng.range(0, 6.28), rng.range(-0.15, 0.15), rng.range(-0.12, 0.12)),
      altAt: gTh, altEnd: Infinity, soot: 1,
    });
  }

  /* --------------------------------------------------------- ash fall */
  const ASH = 2600;
  const ashGeo = new THREE.BufferGeometry();
  const ashPos = new Float32Array(ASH * 3);
  const ashSeed = new Float32Array(ASH);
  const span = N * PITCH;
  for (let i = 0; i < ASH; i++) {
    ashPos[i * 3] = rng.range(-span / 2, span / 2);
    ashPos[i * 3 + 1] = rng.range(0, 90);
    ashPos[i * 3 + 2] = rng.range(-span / 2, span / 2);
    ashSeed[i] = rng.float();
  }
  ashGeo.setAttribute('position', new THREE.BufferAttribute(ashPos, 3));
  const ashMat = M.ash.clone();
  ashMat.map = T.particle.map;
  const ash = new THREE.Points(ashGeo, ashMat);
  ash.frustumCulled = false;
  ash.visible = false;
  group.add(ash);

  /* ------------------------------------------------------ smoke plumes */
  const plumes = [];
  const plumeDefs = [
    { x: gz.x, z: gz.z, s: 60, h: 130 },
    { x: gz.x + 70, z: gz.z - 55, s: 38, h: 95 },
    { x: gz.x - 80, z: gz.z + 60, s: 30, h: 80 },
  ];
  for (const pd of plumeDefs) {
    const puffs = [];
    const n = 7;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), M.smoke.clone());
      m.material.opacity = 0;
      m.renderOrder = 4;
      m.position.set(pd.x, 6 + (i / n) * pd.h, pd.z);
      m.userData = { i, n, base: pd, seed: rng.float() * 10 };
      group.add(m);
      puffs.push(m);
    }
    plumes.push(puffs);
  }

  /* --------------------------------------------------------- lifecycle */
  const wreckGeo = buildWreckGeo();
  const wrecks = new PartSet('wrecks', wreckGeo,
    [M.burntCar, M.carGlass, M.tire], wreckItems, { color: true });
  group.add(wrecks.mesh);

  const sets = [mounds, chunks, wrecks];

  function update(stage, damage, time) {
    for (const s of sets) s.update(1, damage);

    const ashOn = damage > 0.18;
    ash.visible = ashOn;
    if (ashOn) {
      ashMat.opacity = clamp((damage - 0.18) * 1.4, 0, 0.85);
      const pos = ashGeo.attributes.position.array;
      for (let i = 0; i < ASH; i++) {
        let y = pos[i * 3 + 1] - (1.4 + ashSeed[i] * 2.2) * (ctx.dt || 0.016);
        if (y < 0) y += 90;
        pos[i * 3 + 1] = y;
        pos[i * 3] += Math.sin(time * 0.6 + ashSeed[i] * 20) * 0.01;
      }
      ashGeo.attributes.position.needsUpdate = true;
    }

    const smokeOn = damage > 0.3;
    for (const puffs of plumes) {
      for (const m of puffs) {
        const { i, n, base, seed } = m.userData;
        m.visible = smokeOn;
        if (!smokeOn) continue;
        const rise = ((time * 0.045 + i / n + seed * 0.1) % 1);
        const y = 4 + rise * base.h;
        const sc = base.s * (0.35 + rise * 1.5);
        m.position.set(
          base.x + Math.sin(time * 0.2 + seed + i) * (3 + rise * 14),
          y,
          base.z + Math.cos(time * 0.17 + seed + i * 1.7) * (3 + rise * 10));
        m.scale.set(sc, sc, 1);
        const fade = Math.sin(Math.min(1, rise * 1.25) * Math.PI);
        m.material.opacity = clamp((damage - 0.3) * 1.6, 0, 1) * fade * 0.55;
        // billboard toward camera
        if (ctx.camera) m.quaternion.copy(ctx.camera.quaternion);
      }
    }
    void stage;
  }

  return { group, update };
}

/** Burnt car silhouette (paint/glass/tire groups) for wrecks. */
function buildWreckGeo() {
  const paint = [
    G.box.clone().applyMatrix4(mat(0, 0.62, 0, 4.3, 0.6, 1.8)),
    G.box.clone().applyMatrix4(mat(-0.35, 1.16, 0, 2.2, 0.52, 1.62)),
  ];
  const paintG = mergeGeometries(paint, false); paint.forEach((p) => p.dispose());
  const glass = [G.box.clone().applyMatrix4(mat(-0.35, 1.14, 0, 2.3, 0.5, 1.7))];
  const glassG = mergeGeometries(glass, false); glass.forEach((p) => p.dispose());
  const tires = [];
  for (const [x, z] of [[1.42, 0.86], [1.42, -0.86], [-1.42, 0.86], [-1.42, -0.86]]) {
    const w = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10);
    w.rotateX(Math.PI / 2);
    w.translate(x, 0.34, z);
    tires.push(w);
  }
  const tireG = mergeGeometries(tires, false); tires.forEach((p) => p.dispose());
  const merged = mergeGeometries([paintG, glassG, tireG], true);
  paintG.dispose(); glassG.dispose(); tireG.dispose();
  return merged;
}
