// Streamed terrain chunks: a lateral-relative grid around the trail, with
// vertex-colour blending between packed dirt and forest floor.

import * as THREE from 'three';
import { fbm2, valueNoise2, clamp, smoothstep } from './util.js';

const HALF_WIDTH = 48;
const COLS = 97; // lateral samples
const ROW_STEP = 2.0;
export const CHUNK_LENGTH = 44;

let sharedMaterial = null;

export function getTerrainMaterial() {
  if (sharedMaterial) return sharedMaterial;
  sharedMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.97,
    metalness: 0,
  });
  return sharedMaterial;
}

export function setTerrainTextures(t) {
  const m = getTerrainMaterial();
  m.map = t.map;
  m.normalMap = t.normalMap;
  m.roughnessMap = t.roughnessMap;
  m.normalScale.set(1.15, 1.15);
  m.needsUpdate = true;
}

const DIRT_A = new THREE.Color(0x6f5940);
const DIRT_B = new THREE.Color(0x604c36);
const DIRT_C = new THREE.Color(0x866d4e);
const RUT = new THREE.Color(0x5e4c39);
const FOREST_A = new THREE.Color(0x232a1a);
const FOREST_B = new THREE.Color(0x2f3620);
const MOSS = new THREE.Color(0x3b4726);
const LITTER = new THREE.Color(0x4e3f2b);

export class TerrainChunk {
  constructor(path, index) {
    this.index = index;
    this.length = CHUNK_LENGTH;
    this.zNear = -index * CHUNK_LENGTH;
    this.zFar = this.zNear - CHUNK_LENGTH;
    this.group = new THREE.Group();
    this._build(path);
  }

  _build(path) {
    const rows = Math.round(this.length / ROW_STEP);
    const rowCount = rows + 1;
    const colCount = COLS;
    const vertCount = rowCount * colCount;
    const pos = new Float32Array(vertCount * 3);
    const col = new Float32Array(vertCount * 3);
    const uv = new Float32Array(vertCount * 2);
    const idx = new Uint32Array(rows * (colCount - 1) * 6);

    const dirt = new THREE.Color();
    const forest = new THREE.Color();
    const out = new THREE.Color();

    for (let r = 0; r < rowCount; r++) {
      const z = this.zNear - (r / rows) * this.length;
      const cx = path.x(z);
      const hw = path.halfWidth(z);
      for (let i = 0; i < colCount; i++) {
        const u = -HALF_WIDTH + (i / (colCount - 1)) * HALF_WIDTH * 2;
        const x = cx + u;
        const y = path.groundY(x, z);
        const vi = r * colCount + i;
        pos[vi * 3] = x;
        pos[vi * 3 + 1] = y;
        pos[vi * 3 + 2] = z;
        uv[vi * 2] = x * 0.38;
        uv[vi * 2 + 1] = z * 0.38;

        const au = Math.abs(u);
        const onTrail = 1 - smoothstep(hw - 0.4, hw + 1.5, au);
        const n = fbm2(x * 0.09 + 31.7, z * 0.09 + 11.3, 3, 2.1, 0.55, 7);
        const fine = valueNoise2(x * 0.7, z * 0.7, 21);
        const patch = fbm2(x * 0.035 + 5.1, z * 0.035 + 8.8, 3, 2.0, 0.5, 33);

        dirt
          .copy(DIRT_A)
          .lerp(DIRT_B, n)
          .lerp(DIRT_C, smoothstep(0.55, 0.85, patch) * 0.65);
        const rutAmt =
          Math.exp(-((au - 1.28) ** 2) / 0.14) * 0.55 + Math.exp(-((au - 1.28) ** 2) / 0.7) * 0.22;
        dirt.lerp(RUT, clamp(rutAmt, 0, 0.85) * (0.75 + fine * 0.4));
        dirt.lerp(DIRT_C, Math.exp((-au * au) / 0.5) * 0.22);
        dirt.multiplyScalar(0.86 + fine * 0.1 + n * 0.12);

        forest
          .copy(FOREST_A)
          .lerp(FOREST_B, patch)
          .lerp(MOSS, smoothstep(0.45, 0.8, n) * 0.7)
          .lerp(LITTER, smoothstep(0.6, 0.9, 1 - patch) * 0.5)
          .multiplyScalar(0.8 + fine * 0.3);

        // grassy centre strip common on forest trails
        const strip = Math.exp(-(au * au) / 0.12) * 0.45;
        dirt.lerp(FOREST_B, strip);
        out.copy(dirt).lerp(forest, 1 - onTrail);
        col[vi * 3] = out.r;
        col[vi * 3 + 1] = out.g;
        col[vi * 3 + 2] = out.b;
      }
    }

    let o = 0;
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < colCount - 1; i++) {
        const a = r * colCount + i;
        const b = a + 1;
        const cc = a + colCount;
        const dd = cc + 1;
        idx[o++] = a;
        idx[o++] = b;
        idx[o++] = cc;
        idx[o++] = b;
        idx[o++] = dd;
        idx[o++] = cc;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();

    this.mesh = new THREE.Mesh(geo, window.__basicTerrain || getTerrainMaterial());
    this.mesh.receiveShadow = true;
    this.group.add(this.mesh);
    this.geometry = geo;
  }

  dispose() {
    this.group.removeFromParent();
    this.geometry.dispose();
  }
}
