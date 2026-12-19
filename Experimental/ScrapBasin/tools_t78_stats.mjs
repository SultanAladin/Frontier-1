/**
 * T78 stats harness — builds every variant headless in Node and reports
 * triangle / draw-call counts. Also serves as the syntax + logic smoke
 * test for t78_builders.js (same code path as the browser, minus textures).
 *
 * Run:  node tools_t78_stats.mjs
 */

import * as THREE from './vendor/three/three.module.js';
import { VARIANTS, buildVariant, makeMatLib, SET_KEYS } from './t78_builders.js';

// Bare textures: no image data needed for geometry stats.
const tex = {};
for (const k of [...SET_KEYS, 'ground', 'timber', 'concrete']) {
  tex[k] = {
    albedo: new THREE.Texture(),
    normal: new THREE.Texture(),
    rough: new THREE.Texture(),
    ao: new THREE.Texture(),
    metal: new THREE.Texture(),
  };
}

const M = makeMatLib(tex);

const report = { generated: '2026-12-19', variants: [] };

for (const v of VARIANTS) {
  const { group } = buildVariant(v.id, M, null);
  let tris = 0, meshes = 0, verts = 0;
  const matSet = new Set();
  group.traverse((o) => {
    if (o.isMesh) {
      meshes++;
      const geo = o.geometry;
      if (geo.index) tris += geo.index.count / 3;
      else if (geo.attributes.position) tris += geo.attributes.position.count / 3;
      if (geo.attributes.position) verts += geo.attributes.position.count;
      matSet.add(o.material && o.material.name);
    }
  });
  tris = Math.round(tris);
  report.variants.push({
    id: v.id, name: v.name, meshes, triangles: tris, vertices: verts,
    materials: matSet.size,
  });
  console.log(
    `${v.name.padEnd(20)} meshes=${String(meshes).padStart(4)} `
    + `tris=${String(tris).padStart(7)} verts=${String(verts).padStart(7)} `
    + `materials=${matSet.size}`);
}

report.materials = M.cache.size;
report.glbContainerTriangles = 29151 + 38275;
const totalTris = report.variants.reduce((a, b) => a + b.triangles, 0);
const totalMeshes = report.variants.reduce((a, b) => a + b.meshes, 0);
console.log(`\nTOTAL across ${report.variants.length} variants: `
  + `meshes=${totalMeshes} tris=${totalTris} sharedMaterials=${report.materials}`);

const fs = await import('node:fs');
fs.writeFileSync(new URL('./stats_t78.json', import.meta.url),
  JSON.stringify(report, null, 2) + '\n');
console.log('wrote stats_t78.json');
