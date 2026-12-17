// Ground plane, road network, markings, sidewalks, block interiors
// (paved lots / cleared sites / excavation pits / parks / parking / crater).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, mat, PartSet } from '../parts.js';
import { getMaterials } from '../materials.js';
import { LAYOUT, cellCenter } from '../layout.js';
import { hash2 } from '../../core/rng.js';

const { N, LOT, ROAD, SIDEWALK, PITCH } = LAYOUT;
const HALF_ROAD = ROAD / 2;
const MARK_Y = 0.035;
const ROAD_Y = 0.02;
const LOT_Y = 0.008;

/** World-UV box (top faces tiled by world coords) for sidewalks/roads. */
function worldBox(w, h, d, x, y, z, tile = 2.4) {
  const g = new THREE.BoxGeometry(w, h, d);
  const pos = g.attributes.position, uv = g.attributes.uv;
  // faces: +X −X +Y −Y +Z −Z (4 verts each)
  for (let f = 0; f < 6; f++) {
    const top = f === 2;
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      const px = pos.getX(i) + x, py = pos.getY(i) + y, pz = pos.getZ(i) + z;
      if (top) uv.setXY(i, px / tile, pz / tile);
      else if (f === 3) uv.setXY(i, px / tile, pz / tile);
      else if (f === 0 || f === 1) uv.setXY(i, pz / tile, py / tile);
      else uv.setXY(i, px / tile, py / tile);
    }
  }
  g.translate(x, y, z);
  return g;
}

function worldQuad(w, d, x, y, z, tile = 5) {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + x) / tile, (pos.getZ(i) + z) / tile);
  }
  g.translate(x, y, z);
  return g;
}

export function buildGround(layout, scene) {
  const M = getMaterials();
  const { buildings, cells, parks, parkings, empties, groundZero } = layout;
  const span = N * PITCH;
  const halfSpan = span / 2;
  const margin = 900;

  const group = new THREE.Group();
  group.name = 'ground';
  scene.add(group);

  /* ---------------------------------------------------- outer terrain ring */
  {
    const far = halfSpan + margin;
    const quads = [
      worldQuad(far * 2, margin, 0, 0, -(halfSpan + margin / 2), 60),   // north
      worldQuad(far * 2, margin, 0, 0, halfSpan + margin / 2, 60),      // south
      worldQuad(margin, span, -(halfSpan + margin / 2), 0, 0, 60),      // west
      worldQuad(margin, span, halfSpan + margin / 2, 0, 0, 60),         // east
    ];
    const g = mergeGeometries(quads, false);
    quads.forEach((q) => q.dispose());
    const mesh = new THREE.Mesh(g, M.earth);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    group.add(mesh);
  }

  /* ------------------------------------------------------------- roads */
  {
    const roadGeos = [];
    const lineZof = (k) => cellCenter(0) - PITCH / 2 + k * PITCH; // road centerlines
    const west = lineZof(0), east = lineZof(N);
    const fullW = (east - west) + ROAD + 40; // bleed past the ring
    const cx0 = (west + east) / 2;

    // east–west roads: full-width strips at every z-line
    for (let k = 0; k <= N; k++) {
      roadGeos.push(worldQuad(fullW, ROAD, cx0, ROAD_Y, lineZof(k), 6));
    }
    // north–south roads: segments between the E–W strips (no overlap)
    for (let k = 0; k <= N; k++) {
      const x = lineZof(k);
      for (let j = 0; j < N; j++) {
        const z0 = lineZof(j) + HALF_ROAD, z1 = lineZof(j + 1) - HALF_ROAD;
        roadGeos.push(worldQuad(ROAD, z1 - z0, x, ROAD_Y, (z0 + z1) / 2, 6));
      }
      // stubs beyond the outer ring
      roadGeos.push(worldQuad(ROAD, 40, x, ROAD_Y, west - 20 - HALF_ROAD - 20 + 20, 6));
      roadGeos.push(worldQuad(ROAD, 40, x, ROAD_Y, east + 20 + HALF_ROAD, 6));
    }
    const g = mergeGeometries(roadGeos, false);
    roadGeos.forEach((q) => q.dispose());
    const roads = new THREE.Mesh(g, M.asphalt);
    roads.receiveShadow = true;
    roads.name = 'roads';
    group.add(roads);

    /* ------------------------------------------------------- markings */
    const white = [], yellow = [];
    const dash = (arr, x, z, w, d, ry = 0) => {
      const q = new THREE.PlaneGeometry(w, d);
      q.rotateX(-Math.PI / 2);
      if (ry) q.rotateY(ry);
      q.translate(x, MARK_Y, z);
      arr.push(q);
    };
    const DASH = 3.2, GAP = 5.6, PERIOD = DASH + GAP;

    for (let k = 0; k <= N; k++) {
      const line = lineZof(k);
      // E–W road: double yellow centre + white lane dividers + edge lines
      for (let x = west - 30; x < east + 30; x += PERIOD) {
        dash(yellow, x + DASH / 2, line - 0.35, DASH, 0.16);
        dash(yellow, x + DASH / 2, line + 0.35, DASH, 0.16);
        dash(white, x + DASH / 2, line - 4.1, DASH, 0.14);
        dash(white, x + DASH / 2, line + 4.1, DASH, 0.14);
      }
      dash(white, 0, line - HALF_ROAD + 0.5, (east - west) + 60, 0.14);
      dash(white, 0, line + HALF_ROAD - 0.5, (east - west) + 60, 0.14);

      // N–S road
      for (let z = west - 30; z < east + 30; z += PERIOD) {
        dash(yellow, line - 0.35, z + DASH / 2, 0.16, DASH);
        dash(yellow, line + 0.35, z + DASH / 2, 0.16, DASH);
        dash(white, line - 4.1, z + DASH / 2, 0.14, DASH);
        dash(white, line + 4.1, z + DASH / 2, 0.14, DASH);
      }
      dash(white, line - HALF_ROAD + 0.5, 0, 0.14, (east - west) + 60);
      dash(white, line + HALF_ROAD - 0.5, 0, 0.14, (east - west) + 60);

      /* crosswalks at intersections — zebra bars transverse to traffic */
      for (let k2 = 0; k2 <= N; k2++) {
        const ix = lineZof(k2);
        const bars = 7, bw = 0.5, gap = 0.55, zone = bars * (bw + gap);
        // north & south arms (traffic runs N–S → bars run E–W)
        for (let s = 0; s < bars; s++) {
          const off = 0.8 + s * (bw + gap);
          dash(white, ix, line + HALF_ROAD + off + bw / 2, ROAD - 1.4, bw);
          dash(white, ix, line - HALF_ROAD - off - bw / 2, ROAD - 1.4, bw);
          dash(white, ix + HALF_ROAD + off + bw / 2, line, bw, ROAD - 1.4);
          dash(white, ix - HALF_ROAD - off - bw / 2, line, bw, ROAD - 1.4);
        }
        void zone;
        // stop bars on the right-hand side of each approach
        dash(white, ix - 4.3, line + HALF_ROAD + 1.4 + bars * (bw + gap) + 1.6, 6.6, 0.55);
        dash(white, ix + 4.3, line - HALF_ROAD - 1.4 - bars * (bw + gap) - 1.6, 6.6, 0.55);
        dash(white, ix + HALF_ROAD + 1.4 + bars * (bw + gap) + 1.6, line + 4.3, 0.55, 6.6);
        dash(white, ix - HALF_ROAD - 1.4 - bars * (bw + gap) - 1.6, line - 4.3, 0.55, 6.6);
      }
    }

    const gw = mergeGeometries(white, false);
    white.forEach((q) => q.dispose());
    const mw = new THREE.Mesh(gw, M.paintWhite);
    mw.receiveShadow = false;
    group.add(mw);

    const gy = mergeGeometries(yellow, false);
    yellow.forEach((q) => q.dispose());
    const my = new THREE.Mesh(gy, M.paintYellow);
    group.add(my);
  }

  /* ---------------------------------------------------------- sidewalks */
  {
    const rings = [];
    const swW = LOT + SIDEWALK * 2;
    const strip = LOT / 2 + SIDEWALK / 2;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const cx = cellCenter(i), cz = cellCenter(j);
        // four strips of width SIDEWALK around the block, height 0.16
        rings.push(worldBox(swW, 0.16, SIDEWALK, cx, 0.08, cz + strip, 2.4));
        rings.push(worldBox(swW, 0.16, SIDEWALK, cx, 0.08, cz - strip, 2.4));
        rings.push(worldBox(SIDEWALK, 0.16, LOT, cx + strip, 0.08, cz, 2.4));
        rings.push(worldBox(SIDEWALK, 0.16, LOT, cx - strip, 0.08, cz, 2.4));
      }
    }
    const g = mergeGeometries(rings, false);
    rings.forEach((r) => r.dispose());
    const sw = new THREE.Mesh(g, M.sidewalk);
    sw.receiveShadow = true;
    sw.name = 'sidewalks';
    group.add(sw);
  }

  /* ------------------------------------------------------ block interiors */
  const interiors = new Map(); // cellId → { dirt, pit, paved, extra }
  for (const cell of cells) {
    const { cx, cz, use, id } = cell;
    const inner = LOT;

    if (use === 'build') {
      // paved apron
      const paved = new THREE.Mesh(worldQuad(inner, inner, cx, LOT_Y, cz, 4), M.sidewalk);
      paved.receiveShadow = true;
      paved.name = `paved-${id}`;
      group.add(paved);

      // cleared dirt site (pre-construction)
      const dirt = new THREE.Mesh(worldQuad(inner, inner, cx, LOT_Y + 0.004, cz, 48), M.earth);
      dirt.receiveShadow = true;
      dirt.visible = false;
      group.add(dirt);

      // excavation pit (open-top box with soil walls)
      const pit = new THREE.Group();
      const pw = inner - 1, pd = inner - 1, depth = 3.4;
      const wallGeos = [
        worldBox(pw, depth, 0.4, 0, -depth / 2, pd / 2, 3),
        worldBox(pw, depth, 0.4, 0, -depth / 2, -pd / 2, 3),
        worldBox(0.4, depth, pd, pw / 2, -depth / 2, 0, 3),
        worldBox(0.4, depth, pd, -pw / 2, -depth / 2, 0, 3),
      ];
      const wg = mergeGeometries(wallGeos, false);
      wallGeos.forEach((x) => x.dispose());
      const walls = new THREE.Mesh(wg, M.pitWall);
      walls.receiveShadow = true;
      pit.add(walls);
      const floor = new THREE.Mesh(worldQuad(pw, pd, 0, -depth + 0.05, 0, 48), M.earth);
      pit.add(floor);
      // spoil heap at one corner
      const heap = new THREE.Mesh(G.ico.clone().applyMatrix4(
        mat(pw * 0.3, -depth + 1.1, pd * 0.3, 5, 2.4, 5)), M.earth);
      heap.castShadow = true; heap.receiveShadow = true;
      pit.add(heap);
      pit.position.set(cx, 0, cz);
      pit.visible = false;
      group.add(pit);

      interiors.set(id, { cell, paved, dirt, pit, building: null });
    } else if (use === 'park') {
      const grass = new THREE.Mesh(worldQuad(inner, inner, cx, LOT_Y, cz, 8), M.grass);
      grass.receiveShadow = true;
      group.add(grass);
      // crossing paths
      const pathGeos = [
        worldQuad(inner, 4.5, cx, LOT_Y + 0.01, cz, 3),
        worldQuad(4.5, inner, cx, LOT_Y + 0.01, cz, 3),
      ];
      const pg = mergeGeometries(pathGeos, false);
      pathGeos.forEach((x) => x.dispose());
      const paths = new THREE.Mesh(pg, M.sidewalk);
      paths.receiveShadow = true;
      group.add(paths);
      interiors.set(id, { cell, grass, paths, building: null });
    } else if (use === 'parking') {
      const lot = new THREE.Mesh(worldQuad(inner, inner, cx, LOT_Y, cz, 6), M.asphalt);
      lot.receiveShadow = true;
      group.add(lot);
      // stall lines
      const stalls = [];
      for (let r = -1; r <= 1; r += 2) {
        for (let s = -4; s <= 4; s++) {
          const q = new THREE.PlaneGeometry(0.14, 5.2);
          q.rotateX(-Math.PI / 2);
          q.translate(cx + s * 2.8, MARK_Y, cz + r * 16);
          stalls.push(q);
        }
        const aisle = new THREE.PlaneGeometry(inner - 6, 0.14);
        aisle.rotateX(-Math.PI / 2);
        aisle.translate(cx, MARK_Y, cz + r * 27);
        stalls.push(aisle);
      }
      const sg = mergeGeometries(stalls, false);
      stalls.forEach((x) => x.dispose());
      group.add(new THREE.Mesh(sg, M.paintWhite));
      interiors.set(id, { cell, building: null, lot });
    } else if (use === 'empty') {
      const isGZ = cell.i === groundZero.i && cell.j === groundZero.j;
      const base = new THREE.Mesh(worldQuad(inner, inner, cx, LOT_Y, cz, isGZ ? 36 : 48),
        isGZ ? M.scorchedEarth : M.earth);
      base.receiveShadow = true;
      group.add(base);
      let crater = null;
      if (isGZ) crater = buildCrater(M);
      const rec = { cell, base, building: null };
      if (crater) {
        crater.position.set(cx, 0, cz);
        crater.visible = false;
        group.add(crater);
        rec.crater = crater;
        rec.baseGZ = true;
      }
      interiors.set(id, rec);
    }
  }

  /* ------------------------------------------------------- blast scorch */
  const scorch = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    M.scorchDecal);
  scorch.material = M.scorchDecal.clone();
  scorch.material.map = M.scorchDecal.map;
  const gzSpan = PITCH * 4.6;
  scorch.scale.set(gzSpan, 1, gzSpan);
  scorch.position.set(groundZero.x, 0.06, groundZero.z);
  scorch.renderOrder = 2;
  scorch.visible = false;
  group.add(scorch);

  /* --------------------------------------------------- update contract */
  function update(stage, damage) {
    for (const rec of interiors.values()) {
      if (!rec.building) continue;
      const p = rec.building._bp;
      const showDirt = p < 0.03;
      const showPit = p >= 0.03 && p < 0.185;
      if (rec.dirt) rec.dirt.visible = showDirt;
      if (rec.pit) rec.pit.visible = showPit;
      if (rec.paved) rec.paved.visible = !showDirt && !showPit;
    }
    const dz = damage > 0.02;
    scorch.visible = dz;
    if (dz) {
      scorch.material.opacity = Math.min(0.92, damage * 1.15);
      scorch.material.needsUpdate = false;
    }
    for (const rec of interiors.values()) {
      if (rec.crater) {
        const on = damage > 0.3;
        rec.crater.visible = on;
        rec.base.visible = !on;   // crater replaces the flat lot
      }
    }
    void stage;
  }

  return { group, interiors, update, groundZero };
}

/** Deformed blast crater — replaces the GZ block's ground when damaged. */
function buildCrater(M) {
  const size = LOT - 4;
  const segs = 48;
  const g = new THREE.PlaneGeometry(size, size, segs, segs);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  const cx = size / 2;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const r = Math.hypot(x, z) / (size / 2);
    const rim = Math.exp(-Math.pow((r - 0.62) * 4.2, 2)) * 1.6;      // raised rim
    const bowl = Math.max(0, 1 - r * 1.35);
    const y = -Math.pow(bowl, 1.6) * 9 + rim * Math.min(1, r * 2.4)
      + (Math.sin(x * 0.7) * Math.cos(z * 0.63)) * 0.35 * Math.min(1, r * 2);
    pos.setY(i, y - 0.05);
    void cx;
  }
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + size / 2) / 36, (pos.getZ(i) + size / 2) / 36);
  }
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, M.scorchedEarth);
  mesh.material = M.scorchedEarth.clone();
  mesh.material.side = THREE.DoubleSide;
  mesh.receiveShadow = true;
  return mesh;
}
