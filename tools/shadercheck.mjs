// Extracts every GLSL shader source we author and (a) confirms it parses,
// (b) runs a lightweight type-consistency lint (assignments vs declarations)
// to catch the kind of silent GLSL link errors a headless browser would show.
import { parser } from '@shaderfrog/glsl-parser';
import { lintProgram } from './glsllint.mjs';
import * as THREE from 'three';
import { NOISE, CAUSTICS } from '../src/core/glsl.js';

// Importing modules that build materials requires a scene; stub the bits.
const noop = () => {};
globalThis.performance = globalThis.performance || { now: () => Date.now() };

const sources = [];

import { createWaterRoof } from '../src/world/WaterRoof.js';
import { createFishSchool } from '../src/life/Boids.js';
import { createVegetation } from '../src/world/Vegetation.js';
import { createCorals } from '../src/world/Corals.js';
import { createGodRays } from '../src/world/GodRays.js';
import { createWorld } from '../src/world/World.js';
import { createMegafauna } from '../src/life/Megafauna.js';
import { createEels } from '../src/life/Eels.js';
import { createWreck } from '../src/world/Wreck.js';

const seen = new Set();
function harvest(obj) {
  if (!obj) return;
  const stack = [obj];
  while (stack.length) {
    const o = stack.pop();
    if (!o || typeof o !== 'object') continue;
    if (ArrayBuffer.isView(o) || o.isBufferGeometry) continue;
    if (o.isShaderMaterial || (o.uniforms && typeof o.vertexShader === 'string')) {
      const key = (o.vertexShader || '') + '||' + (o.fragmentShader || '');
      if (!seen.has(key)) {
        seen.add(key);
        sources.push({ vs: o.vertexShader, fs: o.fragmentShader, name: o.name || '' });
      }
    }
    if (o.onBeforeCompile && o.isMaterial) {
      // compile with a fake shader object shaped like three's ShaderLib
      const shader = {
        uniforms: {},
        vertexShader: THREE.ShaderLib.standard.vertexShader,
        fragmentShader: THREE.ShaderLib.standard.fragmentShader,
      };
      o.onBeforeCompile(shader);
      const key = shader.vertexShader + '||' + shader.fragmentShader;
      if (!seen.has(key)) {
        seen.add(key);
        sources.push({ vs: shader.vertexShader, fs: shader.fragmentShader, name: 'onBeforeCompile', skipLint: true });
      }
    }
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (v && typeof v === 'object' && k !== 'uniforms' && k !== 'geometry' && k !== 'parent' && !ArrayBuffer.isView(v)) stack.push(v);
    }
  }
}

const scene = new THREE.Scene();
const world = createWorld(scene);
const roof = createWaterRoof(scene, null);
createVegetation(scene, { color: new THREE.Color(), colorDeep: new THREE.Color(), density: 0.008 });
createCorals(scene, { color: new THREE.Color(), colorDeep: new THREE.Color(), density: 0.008 });
createGodRays(scene, 4);
createFishSchool(scene, { count: 4, fog: { color: new THREE.Color(), colorDeep: new THREE.Color(), density: 0.008 }, lightDir: new THREE.Vector3(0,1,0) });
createMegafauna(scene);
createEels(scene);
createWreck(scene);

scene.traverse((o) => {
  if (o.material) harvest(o.material);
});
harvest(world);
harvest(roof);

console.log(`collected ${sources.length} shader programs`);

let errors = 0;
const JS_BUILTINS = new Set(['void','main']);
const seenProblems = new Map();
for (const [i, s] of sources.entries()) {
  for (const [kind, src] of [['vertex', s.vs], ['fragment', s.fs]]) {
    if (!src) { console.log(`  #${i} ${kind}: MISSING`); errors++; continue; }
    try {
      parser.parse(src);
    } catch (e) {
      errors++;
      console.log(`\n  PARSE FAIL #${i} ${kind} ${s.name}: ${e.message}`);
    }
  }
  let probs = s.skipLint ? [] : lintProgram(s.vs || '', s.fs || '', `prog#${i}`);
  // Drop noise from three.js' own chunks and our false positives.
  probs = probs.filter((p) => {
    if (/undeclared identifier "(world|view|projection|modelView|camera|isOrtho|logDepth|vView|vNormal|mvPosition|transformed|objectNormal|beginnormal|begin_vertex|defaultnormal|project_vertex|worldpos|fog)"?/.test(p)) return false;
    return true;
  });
  for (const p of probs) {
    const key = p.replace(/prog#\d+/,'');
    if (!seenProblems.has(key)) {
      seenProblems.set(key, true);
      console.log(`  ${s.name || ''} ${p}`);
      errors++;
    }
  }
}
console.log(errors === 0 ? 'ALL SHADERS CLEAN' : `\n${errors} problems`);
process.exit(errors ? 1 : 0);
