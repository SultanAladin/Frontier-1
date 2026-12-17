// Street props: streetlights, traffic signals, trees (alive + dead), parked
// and driving vehicles. Lights and trees react to blast damage; traffic
// only runs while the city is intact.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, mat, matP, PartSet } from '../parts.js';
import { getMaterials } from '../materials.js';
import { LAYOUT, cellCenter } from '../layout.js';
import { Rng, clamp } from '../../core/rng.js';

const { N, ROAD, SIDEWALK, PITCH, LOT } = LAYOUT;
const HALF_ROAD = ROAD / 2;
const WEST = () => cellCenter(0) - PITCH / 2;
const EAST = () => cellCenter(N - 1) + PITCH / 2;

function blastAt(x, z, gz, extent) {
  const d = Math.hypot(x - gz.x, z - gz.z);
  return clamp(1.32 - d / (extent * 0.62), 0.16, 1.32);
}
/** Global damage value at which a point reaches local damage `th`. */
function globalTh(th, x, z, gz, extent) {
  const b = blastAt(x, z, gz, extent);
  return clamp((th - 0.03) / b, 0.05, 4);
}

/* ------------------------------------------------------------ geometries */

function streetPoleGeo() {
  const parts = [];
  parts.push(G.cyl.clone().applyMatrix4(mat(0, 3.6, 0, 0.1, 7.2, 0.1)));       // pole
  parts.push(G.box.clone().applyMatrix4(mat(0.9, 7.1, 0, 1.9, 0.13, 0.13)));   // arm
  parts.push(G.box.clone().applyMatrix4(mat(0.06, 7.35, 0, 0.3, 0.5, 0.3)));   // neck
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return g;
}
function streetHeadGeo() {
  return G.box.clone().applyMatrix4(mat(1.85, 7.0, 0, 0.95, 0.2, 0.36));
}
function signalPoleGeo() {
  const parts = [];
  parts.push(G.cyl.clone().applyMatrix4(mat(0, 2.9, 0, 0.09, 5.8, 0.09)));
  parts.push(G.box.clone().applyMatrix4(mat(0, 5.5, 0, 0.34, 1.5, 0.3)));      // head body
  parts.push(G.box.clone().applyMatrix4(mat(0, 6.35, 0, 0.12, 0.35, 0.12)));   // visor post
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return g;
}
function treeGeometries() {
  const tg = new THREE.CylinderGeometry(0.14, 0.24, 1, 7);
  tg.translate(0, 0.5, 0);
  // foliage: crossed alpha cards forming the crown, at canopy height
  const cards = [];
  for (let i = 0; i < 3; i++) {
    const q = new THREE.PlaneGeometry(1.15, 1.0);
    q.rotateY((i * Math.PI) / 3);
    q.translate(0, 0.62, 0);
    cards.push(q);
  }
  const q2 = new THREE.PlaneGeometry(0.8, 0.7);
  q2.rotateY(1.05);
  q2.translate(0.1, 0.86, 0);
  cards.push(q2);
  const foliage = mergeGeometries(cards, false);
  cards.forEach((c) => c.dispose());
  return { trunk: tg, foliage };
}
function carGeometries() {
  const paint = [];
  paint.push(G.box.clone().applyMatrix4(mat(0, 0.62, 0, 4.3, 0.6, 1.8)));       // body
  paint.push(G.box.clone().applyMatrix4(mat(-0.35, 1.16, 0, 2.2, 0.52, 1.62))); // cabin roof
  paint.push(G.box.clone().applyMatrix4(mat(1.9, 0.95, 0, 0.7, 0.3, 1.7)));     // hood step
  paint.push(G.box.clone().applyMatrix4(mat(-2.1, 0.95, 0, 0.5, 0.3, 1.7)));    // trunk step
  const paintG = mergeGeometries(paint, false); paint.forEach((p) => p.dispose());

  const glass = [];
  glass.push(G.box.clone().applyMatrix4(mat(-0.35, 1.14, 0, 2.3, 0.5, 1.7)));   // window band
  const glassG = mergeGeometries(glass, false); glass.forEach((p) => p.dispose());

  const tires = [];
  for (const [x, z] of [[1.42, 0.86], [1.42, -0.86], [-1.42, 0.86], [-1.42, -0.86]]) {
    const w = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12);
    w.rotateX(Math.PI / 2);
    w.translate(x, 0.34, z);
    tires.push(w);
  }
  const tireG = mergeGeometries(tires, false); tires.forEach((p) => p.dispose());

  const merged = mergeGeometries([paintG, glassG, tireG], true);
  paintG.dispose(); glassG.dispose(); tireG.dispose();
  return merged; // groups: 0 paint, 1 glass, 2 tire
}

/* ---------------------------------------------------------------- module */

export function buildProps(layout, scene, ctx) {
  const M = getMaterials();
  const rng = new Rng(layout.seed ^ 0x5eed);
  const group = new THREE.Group();
  group.name = 'props';
  scene.add(group);

  const west = WEST(), east = EAST();
  const gz = layout.groundZero;
  const extent = layout.extent;

  /* ----------------------------------------------------- streetlights */
  const lightPositions = [];
  const addLightRow = (axis, line) => {
    let n = 0;
    for (let t = west; t <= east; t += 34, n++) {
      let near = false;
      for (let k = 0; k <= N; k++) {
        const c = cellCenter(0) - PITCH / 2 + k * PITCH;
        if (Math.abs(t - c) < 15) near = true;
      }
      if (near) continue;
      const side = n % 2 === 0 ? 1 : -1;
      const off = (HALF_ROAD + 1.9) * side;   // sidewalk, clear of traffic
      // arm (local +X) must point from the pole toward the roadway
      if (axis === 'x') {
        lightPositions.push({ x: t, z: line + off, ry: side > 0 ? Math.PI / 2 : -Math.PI / 2 });
      } else {
        lightPositions.push({ x: line + off, z: t, ry: side > 0 ? Math.PI : 0 });
      }
    }
  };
  for (let k = 0; k <= N; k++) {
    const line = cellCenter(0) - PITCH / 2 + k * PITCH;
    addLightRow('x', line);
    addLightRow('z', line);
  }

  const poleGeo = streetPoleGeo(), headGeo = streetHeadGeo();
  const poleItems = [];
  for (const lp of lightPositions) {
    const th = 0.42 + rng.range(-0.1, 0.15);
    const fallen = rng.chance(0.7);
    poleItems.push({
      m: mat(lp.x, 0, lp.z, 1, 1, 1, lp.ry),
      stageIn: 0, killAt: globalTh(th, lp.x, lp.z, gz, extent),
      alt: fallen
        ? matP(lp.x + Math.cos(lp.ry) * 3.4, 0.3, lp.z - Math.sin(lp.ry) * 3.4, 1, 1, 1,
          lp.ry, Math.PI / 2.4, 0, 0, -0.5, 0)
        : matP(lp.x, 0, lp.z, 1, 1, 1, lp.ry, 0.35, 0, 0, -0.5, 0),
      altAt: globalTh(th, lp.x, lp.z, gz, extent), altEnd: Infinity,
      soot: 0.8,
    });
  }
  const lightPoles = new PartSet('lightPoles', poleGeo, M.steelDark, poleItems, { color: true });
  group.add(lightPoles.mesh);

  const headItems = lightPositions.map((lp, i) => ({
    m: mat(lp.x, 0, lp.z, 1, 1, 1, lp.ry),
    stageIn: 0,
    killAt: poleItems[i].killAt,
    alt: poleItems[i].alt,
    altAt: poleItems[i].altAt, altEnd: Infinity,
    soot: 0.6,
  }));
  const lightHeads = new PartSet('lightHeads', headGeo, M.lampHead, headItems, { castShadow: false });
  group.add(lightHeads.mesh);

  /* --------------------------------------------------- traffic signals */
  const sigItems = [], sigGlowItems = [];
  const sigGeo = signalPoleGeo();
  for (let k = 0; k <= N; k++) {
    for (let j = 0; j <= N; j++) {
      const ix = cellCenter(0) - PITCH / 2 + k * PITCH;
      const iz = cellCenter(0) - PITCH / 2 + j * PITCH;
      if (rng.chance(0.35)) continue;
      for (const [ox, oz, ry] of [
        [HALF_ROAD + 1.4, HALF_ROAD + 1.4, Math.PI],
        [-(HALF_ROAD + 1.4), -(HALF_ROAD + 1.4), 0],
      ]) {
        const x = ix + ox, z = iz + oz;
        const th = 0.4 + rng.range(-0.08, 0.15);
        const gTh = globalTh(th, x, z, gz, extent);
        const alt = matP(x, 0.2, z, 1, 1, 1, ry, 1.2, 0, 0, -0.5, 0);
        sigItems.push({
          m: mat(x, 0, z, 1, 1, 1, ry), stageIn: 0, killAt: gTh,
          alt, altAt: gTh, altEnd: Infinity, soot: 0.75,
        });
        sigGlowItems.push({
          m: mat(x, 0, z, 1, 1, 1, ry), stageIn: 0, killAt: gTh,
          alt, altAt: gTh, altEnd: Infinity, soot: 0.4,
          color: rng.chance(0.5) ? { r: 1, g: 0.12, b: 0.08 } : { r: 1, g: 0.75, b: 0.15 },
        });
      }
    }
  }
  const sigPoles = new PartSet('sigPoles', sigGeo, M.steelDark, sigItems, { color: true });
  group.add(sigPoles.mesh);
  const sigGlowGeo = G.box.clone().applyMatrix4(mat(0, 5.5, 0.17, 0.2, 0.9, 0.05));
  const sigGlows = new PartSet('sigGlows', sigGlowGeo, M.beacon, sigGlowItems, { castShadow: false });
  group.add(sigGlows.mesh);

  /* ------------------------------------------------------------- trees */
  const { trunk: trunkGeo, foliage: foliageGeo } = treeGeometries();
  const treePos = [];
  const addTreeRow = (axis, line) => {
    let n = 0;
    for (let t = west; t <= east; t += 21, n++) {
      let near = false;
      for (let k2 = 0; k2 <= N; k2++) {
        const c = cellCenter(0) - PITCH / 2 + k2 * PITCH;
        if (Math.abs(t - c) < 17) near = true;
      }
      if (near || n % 3 === 1) continue;
      const side = n % 2 === 0 ? 1 : -1;
      const off = (HALF_ROAD + SIDEWALK * 0.86) * side;  // inner sidewalk
      const s = rng.range(0.85, 1.5), r = rng.range(0, 6.28);
      if (axis === 'x') treePos.push({ x: t, z: line + off, s, r });
      else treePos.push({ x: line + off, z: t, s, r });
    }
  };
  for (let k = 0; k <= N; k++) {
    const line = cellCenter(0) - PITCH / 2 + k * PITCH;
    addTreeRow('x', line);
    addTreeRow('z', line);
  }
  // park trees
  for (const park of layout.parks) {
    const count = 14 + Math.floor(rng.float() * 12);
    for (let i = 0; i < count; i++) {
      treePos.push({
        x: park.cx + rng.range(-LOT / 2 + 4, LOT / 2 - 4),
        z: park.cz + rng.range(-LOT / 2 + 4, LOT / 2 - 4),
        s: rng.range(1.0, 1.9), r: rng.range(0, 6.28),
      });
    }
  }
  // a few on empty lots
  for (const e of layout.empties) {
    if (e.i === gz.i && e.j === gz.j) continue;
    for (let i = 0; i < 4; i++) {
      treePos.push({
        x: e.cx + rng.range(-LOT / 2 + 4, LOT / 2 - 4),
        z: e.cz + rng.range(-LOT / 2 + 4, LOT / 2 - 4),
        s: rng.range(0.9, 1.5), r: rng.range(0, 6.28),
      });
    }
  }

  const treeItems = [], deadItems = [];
  for (const tp of treePos) {
    const th = 0.34 + rng.range(-0.1, 0.2);
    const gTh = globalTh(th, tp.x, tp.z, gz, extent);
    const alive = mat(tp.x, 0, tp.z, tp.s, tp.s * rng.range(2.6, 3.6), tp.s, tp.r);
    const dead = mat(tp.x, 0, tp.z, tp.s * 0.9, tp.s * rng.range(2.2, 3.2), tp.s * 0.9, tp.r);
    treeItems.push({ m: alive, stageIn: 0, killAt: gTh, soot: 0.85 });
    deadItems.push({
      m: alive, stageIn: 0, stageOut: 0, alt: dead,
      altAt: gTh, altEnd: Infinity, soot: 0.6,
    });
  }
  const trunks = new PartSet('trunks', trunkGeo, M.trunk, treeItems, { color: true });
  const crowns = new PartSet('crowns', foliageGeo, M.foliage, treeItems, { castShadow: true });
  const deadCrowns = new PartSet('deadCrowns', foliageGeo, M.deadFoliage, deadItems, { castShadow: true });
  const deadTrunks = new PartSet('deadTrunks', trunkGeo, M.trunk, deadItems, { color: true });
  group.add(trunks.mesh, crowns.mesh, deadCrowns.mesh, deadTrunks.mesh);

  /* ------------------------------------------------------------ cars */
  const carGeo = carGeometries();
  const carMats = [M.carPaint, M.carGlass, M.tire];

  // parked cars — in parking lots and along some curbs
  const parkedPos = [];
  for (const lot of layout.parkings) {
    for (let r = -1; r <= 1; r += 2) {
      for (let s = -4; s <= 4; s++) {
        if (rng.chance(0.3)) continue;
        parkedPos.push({
          x: lot.cx + s * 2.8, z: lot.cz + r * 16 + (rng.float() - 0.5) * 0.4,
          ry: r > 0 ? Math.PI / 2 : -Math.PI / 2,
        });
      }
    }
  }
  // curbside cars on random block edges
  for (const cell of layout.cells) {
    if (cell.use !== 'build' && cell.use !== 'parking') continue;
    if (!rng.chance(0.5)) continue;
    const side = rng.int(0, 3);
    const t = rng.range(-LOT / 2 + 8, LOT / 2 - 8);
    const edge = LOT / 2 + SIDEWALK + 1.6;   // at the kerb, on asphalt
    const pos = [
      { x: cell.cx + t, z: cell.cz + edge, ry: 0 },
      { x: cell.cx + t, z: cell.cz - edge, ry: Math.PI },
      { x: cell.cx + edge, z: cell.cz + t, ry: -Math.PI / 2 },
      { x: cell.cx - edge, z: cell.cz + t, ry: Math.PI / 2 },
    ][side];
    parkedPos.push(pos);
  }

  const parkedItems = parkedPos.map((pp) => {
    const th = 0.4 + rng.range(-0.1, 0.25);
    const gTh = globalTh(th, pp.x, pp.z, gz, extent);
    const flip = rng.chance(0.35);
    const tint = new THREE.Color().setHSL(rng.float(), rng.range(0.1, 0.75), rng.range(0.28, 0.72));
    return {
      m: mat(pp.x, 0, pp.z, 1, 1, 1, pp.ry),
      stageIn: 0, killAt: gTh + 0.15, color: tint, soot: 0.9,
      alt: flip
        ? mat(pp.x, 1.0, pp.z, 1, 1, 1, pp.ry + rng.range(-1, 1), Math.PI * 0.92, 0.1)
        : mat(pp.x, 0.1, pp.z, 1, 0.9, 1, pp.ry + rng.range(-0.5, 0.5), 0.25, 0.15),
      altAt: gTh, altEnd: Infinity,
    };
  });
  const parked = new PartSet('parked', carGeo, carMats, parkedItems, { color: true });
  parked.mesh.material = carMats; // multi-group
  group.add(parked.mesh);

  // driving cars
  const DRIVERS = 42;
  const drivers = [];
  for (let i = 0; i < DRIVERS; i++) {
    const horizontal = rng.chance(0.5);
    const k = rng.int(0, N);
    const line = cellCenter(0) - PITCH / 2 + k * PITCH;
    const dir = rng.chance(0.5) ? 1 : -1;
    const lane = rng.chance(0.6) ? 2.1 : 6.1;
    drivers.push({
      horizontal, line, dir, lane,
      t: rng.range(west, east),
      speed: rng.range(7, 15),
      tint: new THREE.Color().setHSL(rng.float(), rng.range(0.15, 0.8), rng.range(0.3, 0.7)),
    });
  }
  const driving = new THREE.InstancedMesh(carGeo, carMats, DRIVERS);
  driving.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(DRIVERS * 3).fill(1), 3);
  driving.castShadow = true;
  driving.frustumCulled = false;
  group.add(driving);

  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _v = new THREE.Vector3();
  const _s = new THREE.Vector3(1, 1, 1);

  function updateDriving(dt) {
    const active = ctx.state.damage < 0.35;
    driving.visible = active;
    if (!active) return;
    for (let i = 0; i < DRIVERS; i++) {
      const d = drivers[i];
      d.t += d.speed * d.dir * dt;
      if (d.t > east + 60) d.t = west - 50;
      if (d.t < west - 60) d.t = east + 50;
      let x, z, ry;
      if (d.horizontal) {
        x = d.t;
        z = d.line + d.lane * d.dir;
        ry = d.dir > 0 ? 0 : Math.PI;
      } else {
        z = d.t;
        x = d.line - d.lane * d.dir;
        ry = d.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      }
      _e.set(0, ry, 0); _q.setFromEuler(_e);
      _v.set(x, 0, z);
      _m.compose(_v, _q, _s);
      driving.setMatrixAt(i, _m);
      driving.setColorAt(i, d.tint);
    }
    driving.instanceMatrix.needsUpdate = true;
    if (driving.instanceColor) driving.instanceColor.needsUpdate = true;
  }

  /* ------------------------------------------------------------- update */
  const sets = [lightPoles, lightHeads, sigPoles, sigGlows, trunks, crowns, deadCrowns, deadTrunks, parked];

  function update(stage, damage) {
    for (const s of sets) s.update(1, damage, { force: false });
    updateDriving(ctx.dt || 0.016);
    void stage;
  }

  function setNight(factor) {
    M.lampHead.emissiveIntensity = factor * 4.5;
    M.beacon.emissiveIntensity = 2.5 + Math.sin(performance.now() * 0.006) * 1.6;
  }

  return { group, update, setNight, drivers };
}
