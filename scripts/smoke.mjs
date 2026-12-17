// Headless smoke test: builds the full city without a GPU, sweeps both
// timelines, animates props, and reports scene statistics.
// Run: npm run smoke

import { createCanvas } from '@napi-rs/canvas';
import * as THREE from 'three';

// texture factory before any world module loads
const { setCanvasFactory } = await import('../src/world/textures.js');
setCanvasFactory((w, h) => createCanvas(w, h));

const { City } = await import('../src/world/city.js');
const { state, setState } = await import('../src/state.js');
const { getMaterials } = await import('../src/world/materials.js');

let failures = 0;
const ok = (cond, msg) => {
  if (cond) console.log(`  ✓ ${msg}`);
  else { failures++; console.error(`  ✗ ${msg}`); }
};

function sceneStats(root) {
  let meshes = 0, instanced = 0, tris = 0, items = 0;
  root.traverse((o) => {
    if (o.isInstancedMesh) {
      instanced++;
      items += o.count;
      const g = o.geometry;
      g.computeBoundingBox?.();
      const pos = g.attributes.position;
      const idx = g.index;
      const per = idx ? idx.count / 3 : pos.count / 3;
      tris += per * o.count;
      meshes++;
    } else if (o.isMesh || o.isPoints) {
      meshes++;
      const g = o.geometry;
      if (o.isMesh) {
        const pos = g.attributes.position;
        const idx = g.index;
        tris += idx ? idx.count / 3 : pos.count / 3;
      }
    }
  });
  return { meshes, instanced, tris, items };
}

for (const seed of [12345, 987654, 42]) {
  console.log(`\n=== seed ${seed} ===`);
  const scene = new THREE.Scene();
  const city = new City(scene, seed);
  const M = getMaterials();

  ok(city.buildings.length >= 12, `buildings generated: ${city.buildings.length}`);
  ok(city.layout.parks.length >= 1, `parks: ${city.layout.parks.length}`);
  ok(city.buildings.every((b) => b.sets.length > 10), 'every building has part sets');
  ok(city.buildings.every((b) => b.def.entrance >= 0 && b.def.entrance <= 3), 'entrance sides valid');

  // finished state
  city.update(1, 0, 0, 0.016, null, false);
  let s = sceneStats(city.root);
  console.log(`  finished: ${s.meshes} meshes, ${s.instanced} instanced, ~${(s.tris / 1e6).toFixed(2)}M tris, ${s.items} live instances`);
  ok(s.tris > 100000, 'geometry present');
  ok(s.items > 5000, 'instances populated');

  // construction sweep — every step must run clean and produce geometry
  let minTris = Infinity, maxTris = 0;
  for (let p = 0; p <= 1.0001; p += 0.05) {
    city.update(p, 0, 0, 0.016, null, false);
    s = sceneStats(city.root);
    minTris = Math.min(minTris, s.tris);
    maxTris = Math.max(maxTris, s.tris);
  }
  ok(minTris > 20000, `construction sweep min tris ${Math.round(minTris)}`);
  ok(maxTris > 100000, `construction sweep max tris ${Math.round(maxTris)}`);

  // mid-construction: cranes + cages should be live
  city.update(0.45, 0, 0, 0.016, null, false);
  const cranes = city.buildings.filter((b) => b.crane?.group.visible).length;
  ok(cranes > 3, `cranes active at 45%: ${cranes}`);
  let cageCount = 0;
  city.root.traverse((o) => {
    if (o.isInstancedMesh && o.name.startsWith('cages:')) cageCount += o.count;
  });
  ok(cageCount > 100, `rebar cages visible mid-build: ${cageCount}`);

  // x-ray
  city.update(1, 0, 0, 0.016, null, true);
  let xrayCages = 0;
  city.root.traverse((o) => {
    if (o.isInstancedMesh && o.name.startsWith('cages:')) xrayCages += o.count;
  });
  ok(xrayCages > 1000, `x-ray reveals cages: ${xrayCages}`);

  // fallout sweep
  let broke = false;
  try {
    for (let d = 0; d <= 1.0001; d += 0.05) city.update(1, d, 1, 0.016, null, false);
  } catch (e) { broke = true; console.error(e); }
  ok(!broke, 'fallout sweep runs clean');

  city.update(1, 0.85, 5, 0.016, null, false);
  s = sceneStats(city.root);
  console.log(`  fallout 85%: ${s.meshes} meshes, ~${(s.tris / 1e6).toFixed(2)}M tris, ${s.items} live instances`);
  let broken = 0, mounds = 0;
  city.root.traverse((o) => {
    if (o.isInstancedMesh && o.name === 'brokenGlass') broken += o.count;
    if (o.isInstancedMesh && o.name === 'mounds') mounds += o.count;
  });
  ok(broken > 200, `shattered panes: ${broken}`);
  ok(mounds > 20, `rubble mounds: ${mounds}`);

  // animation (crane slew, hoist, ash)
  for (let t = 0; t < 3; t += 0.1) {
    city.update(0.5, 0, t, 0.1, null, false);
    for (const b of city.buildings) b.animate(t);
  }
  ok(true, 'animation ticks');

  // NaN scan: a single bad matrix or vertex would wreck the render
  {
    let bad = 0, scanned = 0;
    city.root.traverse((o) => {
      if (o.isInstancedMesh) {
        const a = o.instanceMatrix.array;
        for (let i = 0; i < a.length; i++) {
          if (!Number.isFinite(a[i])) { bad++; break; }
        }
        scanned += a.length;
        if (o.instanceColor) {
          const c = o.instanceColor.array;
          for (let i = 0; i < c.length; i++) {
            if (!Number.isFinite(c[i])) { bad++; break; }
          }
        }
      }
      const g = o.geometry;
      if (g?.attributes?.position) {
        const a = g.attributes.position.array;
        for (let i = 0; i < a.length; i++) {
          if (!Number.isFinite(a[i])) { bad++; break; }
        }
        scanned += a.length;
      }
    });
    ok(bad === 0, `no NaN/Inf in ${scanned} scanned values (bad: ${bad})`);
  }

  // shared material sanity
  ok(M.glass.opacity > 0.3, 'glass material intact');
  ok(M.windowLit.onBeforeCompile !== undefined, 'window emissive patch present');

  city.dispose();
  ok(true, 'dispose clean');
}

// regeneration after dispose (shared caches must survive)
{
  const scene = new THREE.Scene();
  const c1 = new City(scene, 111);
  c1.dispose();
  const c2 = new City(scene, 222);
  ok(c2.buildings.length >= 12, `regenerate after dispose: ${c2.buildings.length} buildings`);
  c2.update(1, 0, 0, 0.016, null, false);
  const s = sceneStats(c2.root);
  ok(s.items > 5000, 'regenerated instances populated');
  c2.dispose();
}

console.log(failures === 0 ? '\nALL SMOKE CHECKS PASSED' : `\n${failures} CHECKS FAILED`);
process.exit(failures === 0 ? 0 : 1);
