// Runs the level's non-WebGL systems for a few simulated seconds and asserts
// they stay in sane ranges. Catches NaN blowups, creatures escaping the
// world, instanced attribute crashes, etc.
import * as THREE from 'three';
const scene = new THREE.Scene();
const fog = { color: new THREE.Color(0x1d6c72), colorDeep: new THREE.Color(0x03181d), density: 0.0085 };
const lightDir = new THREE.Vector3(0, 1, 0);

const { createWorld, WORLD, terrainHeight } = await import('../src/world/World.js');
const { createWaterRoof } = await import('../src/world/WaterRoof.js');
const { createVegetation } = await import('../src/world/Vegetation.js');
const { createCorals } = await import('../src/world/Corals.js');
const { createGodRays, createMarineSnow } = await import('../src/world/GodRays.js');
const { createFishSchool } = await import('../src/life/Boids.js');
const { createMegafauna } = await import('../src/life/Megafauna.js');
const { createEels } = await import('../src/life/Eels.js');
const { CameraRig } = await import('../src/core/CameraRig.js');

const t0 = Date.now();
const world = createWorld(scene);
const roof = createWaterRoof(scene, null);
const veg = createVegetation(scene, fog);
const corals = createCorals(scene, fog);
const rays = createGodRays(scene, 26);
const snow = createMarineSnow(scene, 5600);
const schools = [
  createFishSchool(scene, { count: 220, geometryOpts: { length: .55, height: .16, width: .1, kind: 'sardine' }, fog, lightDir, boid: { center: new THREE.Vector3(-24, 12, -18), radius: 44, speed: 8, minY: -4, maxY: 34, sepDist: 1.9 } }),
  createFishSchool(scene, { count: 140, geometryOpts: { length: .9, height: .5, width: .22 }, fog, lightDir, boid: { center: new THREE.Vector3(10, -2, 20), radius: 34, speed: 4.2, minY: -14, maxY: 18, sepDist: 3.2, neighborDist: 10 } }),
];
const mega = createMegafauna(scene);
const eels = createEels(scene);
console.log('build ms', Date.now() - t0);

console.log('vegetation instances:', veg.count);
console.log('total scene children:', scene.children.length);

// Fake camera + rig.
const camera = new THREE.PerspectiveCamera(58, 1.6, 0.1, 900);
camera.position.set(0, 8, 70);
globalThis.window = { addEventListener: () => {} };
const rig = new CameraRig(camera, { addEventListener: () => {}, requestPointerLock: () => {} });

let bad = 0;
const dt = 1 / 60;
let t = 0;
for (let frame = 0; frame < 60 * 20; frame++) {
  t += dt;
  rig.update(dt, t);
  world.update(t); roof.update(t); veg.update(t); corals.update(t);
  rays.update(t, camera); snow.update(t, 1.5);
  for (const s of schools) s.update(dt, t);
  mega.update(dt, t);
  eels.update(dt, t);

  const checkVec = (v, name, lim = 4000) => {
    if (!Number.isFinite(v.x + v.y + v.z) || Math.abs(v.x) > lim || Math.abs(v.y) > lim || Math.abs(v.z) > lim) {
      bad++; if (bad < 8) console.log(`BAD ${name}`, v.toArray().map(n => n.toFixed(1)).join(','));
    }
  };
  checkVec(camera.position, 'camera');
  for (const c of mega.creatures) checkVec(c.mesh.position, 'creature');
  for (const s of schools) {
    for (let i = 0; i < s.school.count; i++) {
      const o = s.school.aOffset;
      if (!Number.isFinite(o[i*3] + o[i*3+1] + o[i*3+2])) { bad++; if (bad < 8) console.log('BAD fish', i); break; }
    }
  }
}

// Report final state.
const ys = [];
for (const c of mega.creatures) ys.push(c.mesh.position.y);
console.log('creature y range', Math.min(...ys).toFixed(1), '..', Math.max(...ys).toFixed(1));
const fishY = [];
for (const s of schools) for (let i = 0; i < s.school.count; i++) fishY.push(s.school.aOffset[i*3+1]);
console.log('fish y range', Math.min(...fishY).toFixed(1), '..', Math.max(...fishY).toFixed(1));
console.log('terrain y at origin', terrainHeight(0,0).toFixed(1), 'roof', WORLD.roofY);
console.log('cam final', camera.position.toArray().map(n=>n.toFixed(1)).join(','));
console.log(bad === 0 ? 'SIM OK' : `${bad} anomalies`);
process.exit(bad ? 1 : 0);
