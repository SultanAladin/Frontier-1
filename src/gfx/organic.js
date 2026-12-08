import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { CAUSTIC_GLSL } from './caustics.js';
import { HEIGHT_GLSL } from './heightTex.js';

// ---------------------------------------------------------------------------
// One material for everything alive. It carries:
//   · wrap (translucent) lighting  — coral and kelp glow through at the edges
//   · per-instance sway driven by an aPhase/aFlex attribute (root stays put)
//   · world-space caustics projected from the ceiling
//   · subsurface tint that brightens thin geometry
//   · an optional emission channel for bioluminescence
// ---------------------------------------------------------------------------

export const organicUniforms = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(-0.52, 0.66, 0.55).normalize() },
  uSunColor: { value: new THREE.Color(0xcdeeff) },
  uSkyColor: { value: new THREE.Color(0x2e7c9c) },
  uFogColor: { value: new THREE.Color(0x0a3c4d) },
  uFogDensity: { value: 0.0072 },
  uCaustic: { value: 1.0 },
  uSway: { value: 1.0 },
  uWaterline: { value: 18.6 },
};

const vert = /* glsl */ `
precision highp float;
attribute vec3 aTint;      // per-instance base colour
attribute vec4 aPhase;     // x: phase, y: flex(0..1), z: hue shift, w: emission
attribute vec2 aParam;     // x: age/scale mix, y: extra noise seed

varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vObjPos;
varying vec3 vTint;
varying vec4 vPhase;
varying vec3 vViewDir;

uniform float uTime;
uniform float uSway;

float swayFalloff(vec3 p){
  // only geometry above the instance's root moves; roots stay anchored
  return smoothstep(0.0, 1.15, p.y);
}

void main(){
#ifdef USE_INSTANCING
  mat4 iMat = instanceMatrix;
#else
  mat4 iMat = mat4(1.0);
#endif
  vec3 p = position;

  // ---- sway: bend proportional to height above root, per-instance phase -
  float flex = aPhase.y * uSway;
  float heightK = swayFalloff(p) * (0.35 + length(p.xz) * 1.4);
  float ph = aPhase.x * 6.2831;
  // two axes of slow current + a faster flutter
  vec2 cur = vec2(
    sin(uTime * 0.55 + ph + p.y * 0.35),
    cos(uTime * 0.42 + ph * 1.31 + p.y * 0.28)
  );
  vec2 flutter = vec2(
    sin(uTime * 2.1 + ph * 3.0 + p.y * 1.9),
    cos(uTime * 1.7 + ph * 2.3 + p.y * 1.5)
  ) * 0.22;
  p.xz += (cur + flutter) * flex * heightK * 1.15;

  vec4 instPos = iMat * vec4(p, 1.0);
  vec4 wp = modelMatrix * instPos;

  // normals: instance-space transform (non-uniform scale aware)
  mat3 im = mat3(iMat);
  vec3 nrm = normalize(transpose(inverse(im)) * normal);
  // bend the normal with the sway so highlights slide along the frond
  vec3 bendDir = vec3((cur + flutter) * flex * 0.35, 0.0).xzy;
  nrm = normalize(nrm + bendDir * 0.35);
  vNormal = normalize(mat3(modelMatrix) * nrm);

  vWorld = wp.xyz;
  vObjPos = p;
  vTint = aTint;
  vPhase = aPhase;
  vViewDir = normalize(cameraPosition - wp.xyz);

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const frag = /* glsl */ `
precision highp float;
${NOISE}
${CAUSTIC_GLSL}
${HEIGHT_GLSL}

uniform float uTime, uCaustic, uWaterline;
uniform vec3 uSunDir, uSunColor, uSkyColor, uFogColor;
uniform float uFogDensity;

varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vObjPos;
varying vec3 vTint;
varying vec4 vPhase;
varying vec3 vViewDir;

void main(){
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewDir);
  if(!gl_FrontFacing) N = -N;

  vec3 base = vTint;

  // Contact shadow: how far this fragment sits above the floor. Anything
  // tucked against the ground gets darker, which plants the reef instead of
  // letting 12,000 instanced meshes float on top of it.
  float above = vWorld.y - floorY(vWorld.xz);
  float contact = smoothstep(0.0, 1.1, above);
  float groundAO = mix(0.58, 1.0, contact);

  // subtle procedural breakup so instanced copies don't read as clones
  float n1 = fbm3(vObjPos * 2.6 + vPhase.y * 17.0, 3);
  float n2 = vnoise3(vObjPos * 9.0 + vPhase.x * 11.0);
  base *= 0.80 + 0.34 * n1;
  base *= 0.92 + 0.16 * n2;

  // deeper/older tissue darkens toward the root, tips are pale
  float tipT = clamp(vObjPos.y * 0.9, 0.0, 1.0);
  base = mix(base * 0.55, base * 1.22, tipT);

  vec3 L = normalize(uSunDir);
  float ndl = dot(N, L);

  // ---- translucency: thin tissue glows when backlit --------------------
  float back = pow(clamp(-ndl, 0.0, 1.0), 1.4);
  float thickness = clamp(length(vObjPos.xz) * 0.8 + 0.15, 0.15, 1.0);
  vec3 sss = base * uSunColor * back * (1.3 - thickness) * 0.85;

  // wrap diffuse
  float wrap = clamp((ndl + 0.5) / 1.5, 0.0, 1.0);
  vec3 lit = base * (uSunColor * (max(ndl,0.0) * 1.45 + wrap * 0.55) + uSkyColor * (0.20 + 0.42 * clamp(N.y, 0.0, 1.0)));

  vec3 col = (lit + sss) * groundAO;

  // rim: the medium scattering around every silhouette
  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.6);
  col += uSkyColor * fres * 0.20;
  col += base * fres * 0.14;

  // ---- caustics on living surfaces -------------------------------------
  float caustic = causticAt(vWorld, L, uTime, 0.34);
  col += uSunColor * pow(caustic, 1.5) * uCaustic * 0.42 * (0.35 + base);

  // ---- bioluminescence --------------------------------------------------
  float em = vPhase.w;
  if (em > 0.001) {
    float pulse = 0.55 + 0.45 * sin(uTime * 1.6 + vPhase.x * 12.0 + vObjPos.y * 5.0);
    vec3 emCol = mix(vec3(0.25, 1.0, 0.95), vec3(1.0, 0.35, 0.85), vPhase.z);
    col += emCol * em * pulse * (0.35 + 0.65 * tipT) * 2.1;
  }

  // ---- fog --------------------------------------------------------------
  float dist = length(cameraPosition - vWorld);
  float fog = 1.0 - exp(-dist * uFogDensity - dist * dist * 0.000010);
  float hf = smoothstep(uWaterline, 1.0, vWorld.y);
  vec3 fogCol = mix(uFogColor, uFogColor * 1.35 + vec3(0.015, 0.075, 0.09), hf * 0.55);
  col = mix(col, fogCol, clamp(fog, 0.0, 1.0));

  // soft highlight shoulder: real radiance never has a hard ceiling, but a
  // single grazing fragment must not be allowed to blow out the frame.
  col = col / (1.0 + col * 0.35);
  gl_FragColor = vec4(col, 1.0);
}
`;

export function makeOrganicMaterial(opts = {}) {
  return new THREE.ShaderMaterial({
    uniforms: organicUniforms,
    vertexShader: vert,
    fragmentShader: frag,
    side: opts.side ?? THREE.DoubleSide,
    transparent: false,
    depthWrite: true,
  });
}

// Build an InstancedMesh that uses the organic material with per-instance tint
// and animation attributes.
export function makeInstanced(geometry, material, count) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const tint = new Float32Array(count * 3).fill(1);
  const phase = new Float32Array(count * 4);
  const param = new Float32Array(count * 2);
  geometry.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
  geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 4));
  geometry.setAttribute('aParam', new THREE.InstancedBufferAttribute(param, 2));
  mesh.userData.attrs = { tint, phase, param };
  return mesh;
}

export function finalizeInstanceAttributes(mesh) {
  const g = mesh.geometry;
  g.attributes.aTint.needsUpdate = true;
  g.attributes.aPhase.needsUpdate = true;
  g.attributes.aParam.needsUpdate = true;
  mesh.instanceMatrix.needsUpdate = true;
}
