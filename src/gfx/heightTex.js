import * as THREE from 'three';
import { floorHeight } from '../world/terrain.js';

// A 1024×1024 (r32f) snapshot of the floor height used for GPU-side collision,
// caustic projection and god-ray march termination. Covers the playable box.
export const HEIGHT_TEX = { res: 1024, minX: -160, maxX: 160, minZ: -120, maxZ: 115 };

export function buildHeightTexture() {
  const { res, minX, maxX, minZ, maxZ } = HEIGHT_TEX;
  const data = new Float32Array(res * res);
  for (let j = 0; j < res; j++) {
    const z = minZ + ((j + 0.5) / res) * (maxZ - minZ);
    for (let i = 0; i < res; i++) {
      const x = minX + ((i + 0.5) / res) * (maxX - minX);
      data[j * res + i] = floorHeight(x, z);
    }
  }
  const tex = new THREE.DataTexture(data, res, res, THREE.RedFormat, THREE.FloatType);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export const HEIGHT_GLSL = /* glsl */ `
uniform sampler2D uHeightTex;
uniform vec4 uHeightRect; // minX, minZ, 1/w, 1/h
float floorY(vec2 xz){
  vec2 uv = (xz - uHeightRect.xy) * uHeightRect.zw;
  return texture(uHeightTex, clamp(uv, vec2(0.001), vec2(0.999))).r;
}
`;
