import { parser } from '@shaderfrog/glsl-parser';
import * as THREE from 'three';
// Instantiate PostFX with a fake renderer to extract + lint its shaders.
globalThis.window = { innerWidth: 1600, innerHeight: 900 };
const fakeRenderer = {
  getPixelRatio: () => 1.5,
  setRenderTarget: () => {},
  clear: () => {},
  render: () => {},
};
const { PostFX } = await import('../src/core/PostFX.js');
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(60, 1.7, 0.1, 1000);
const fx = new PostFX(fakeRenderer, scene, cam);
const mats = [fx.brightMat, fx.blurMat, fx.raysMat, fx.compMat];
let bad = 0;
for (const m of mats) {
  for (const [stage, src] of [['vs', m.vertexShader], ['fs', m.fragmentShader]]) {
    try { parser.parse(src); } catch (e) { bad++; console.log('PARSE FAIL', stage, e.message); }
  }
}
// Manual sanity: every uniform Name used in source should exist in uniforms.
for (const m of mats) {
  for (const [stage, src] of [['vs', m.vertexShader], ['fs', m.fragmentShader]]) {
    for (const u of src.matchAll(/\buniform\s+\w+\s+(\w+)/g)) {
      if (!(u[1] in m.uniforms)) { bad++; console.log('MISSING UNIFORM', u[1], stage); }
    }
  }
}
console.log(bad ? `${bad} post problems` : 'POST SHADERS OK');
process.exit(bad ? 1 : 0);
