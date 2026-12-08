import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { mulberry32, fbm2 } from '../lib/noise.js';
import { floorHeight, BOUNDS } from '../world/terrain.js';

// ---------------------------------------------------------------------------
// GOD RAYS
//
// Light entering through the Snell window is refracted into near-vertical
// shafts. In the 18 m air gap they are almost invisible (air scatters almost
// nothing) — but they light every floating particle, so what you actually see
// is a soft, dusty cone. That is what these billboards are: additive, noisy,
// very low alpha, huge, and always turned toward the camera.
//
// They converge toward the sun's azimuth, so the whole level has a consistent
// light direction, and they brighten when the camera looks sunward.
// ---------------------------------------------------------------------------

export const shaftUniforms = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(-0.55, 0.6, 0.58).normalize() },
  uColor: { value: new THREE.Color(0x9fe8ff) },
  uIntensity: { value: 0.62 },
  uWaterline: { value: 18.6 },
};

const vert = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vWorld;
varying float vFade;
void main(){
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vec3 toCam = cameraPosition - wp.xyz;
  float d = length(toCam);
  // far fade for depth, plus a hard near fade so the player can never walk
  // into a billboard (which would read as a blown-out white wall)
  vFade = smoothstep(6.0, 26.0, d) * clamp(1.0 - d / 260.0, 0.0, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const frag = /* glsl */ `
precision highp float;
${NOISE}
uniform float uTime, uIntensity, uWaterline;
uniform vec3 uColor, uSunDir;
varying vec2 vUv;
varying vec3 vWorld;
varying float vFade;

void main(){
  // vUv.x across the shaft, vUv.y up it
  float x = vUv.x * 2.0 - 1.0;

  // soft edges, slightly waisted (a light cone, not a rectangle)
  float waist = 1.0 - 0.25 * (vUv.y - 0.4);
  float edge = smoothstep(1.0, 0.0, abs(x) / max(waist, 0.2));
  edge *= edge;

  // vertical falloff: brightest just under the surface, fading in the depths
  float vgrad = smoothstep(0.0, 0.55, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));

  // broad internal density variation — a beam, not a dotted column
  float s1 = vnoise(vec2(x * 1.6 + vUv.y * 0.9, vUv.y * 1.3 - uTime * 0.05));
  float s2 = vnoise(vec2(x * 3.4 - vUv.y * 1.2 + 17.0, vUv.y * 2.6 - uTime * 0.09));
  float streak = 0.55 + 0.45 * s1 + 0.22 * s2;
  // a faint ridged core makes the shaft feel directional
  streak += pow(max(0.0, 1.0 - abs(x) * 1.6), 2.0) * 0.35;

  // direction-dependent: shafts blaze when you look toward the light
  vec3 view = normalize(vWorld - cameraPosition);
  float sunAlign = pow(clamp(dot(view, normalize(uSunDir)), 0.0, 1.0), 2.2);

  float a = edge * vgrad * streak * vFade;
  a *= uIntensity * (0.35 + 1.0 * sunAlign);

  // fade out completely at the very bottom so shafts don't touch the floor
  a *= smoothstep(0.01, 0.10, vUv.y);

  vec3 col = uColor * (0.55 + 0.9 * streak);
  gl_FragColor = vec4(col * a, a * 0.55);
}
`;

export function createGodRays(count = 44) {
  const rand = mulberry32(77021);
  const group = new THREE.Group();
  group.name = 'godrays';

  const mat = new THREE.ShaderMaterial({
    uniforms: shaftUniforms,
    vertexShader: vert,
    fragmentShader: frag,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const sun = shaftUniforms.uSunDir.value;
  const sunAz = Math.atan2(sun.x, sun.z);
  const planes = [];

  for (let i = 0; i < count; i++) {
    // shafts lean in from the sun's side: their ground footprint is offset
    // along -sunAz, so they read as coming through the window above.
    const a = sunAz + Math.PI + (rand() - 0.5) * 2.6;
    const r = 12 + Math.pow(rand(), 0.7) * 105;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const w = 6 + rand() * 22;
    const h = 24 + rand() * 18;

    const geo = new THREE.PlaneGeometry(w, h, 1, 1);
    geo.translate(0, h * 0.5, 0);
    const m = new THREE.Mesh(geo, mat);
    const groundY = floorHeight(x, z);
    m.position.set(x, groundY - 1.2, z);
    m.rotation.z = (rand() - 0.5) * 0.22;    // slight lean
    m.renderOrder = 10;
    m.frustumCulled = true;
    m.userData.phase = rand() * 6.28;
    group.add(m);
    planes.push(m);
  }

  group.userData.update = (t, camera) => {
    shaftUniforms.uTime.value = t;
    for (const m of planes) {
      // billboard around Y, with a per-shaft lazy drift
      const dx = camera.position.x - m.position.x;
      const dz = camera.position.z - m.position.z;
      m.rotation.y = Math.atan2(dx, dz);
      m.position.x += Math.sin(t * 0.12 + m.userData.phase) * 0.004;
      m.position.z += Math.cos(t * 0.10 + m.userData.phase) * 0.004;
    }
  };

  return group;
}

// ---------------------------------------------------------------------------
// Marine snow: the drifting particulate that makes the air gap feel like a
// medium. Two nested point clouds so there is parallax up close.
// ---------------------------------------------------------------------------
export const snowUniforms = {
  uTime: { value: 0 },
  uColor: { value: new THREE.Color(0xd6f6ff) },
  uScale: { value: 9.0 },
};

const snowVert = /* glsl */ `
precision highp float;
attribute float aSize;
attribute float aPhase;
varying float vAlpha;
uniform float uTime, uScale;
void main(){
  vec3 p = position;
  // slow convective drift + swirl
  p.x += sin(uTime * 0.11 + aPhase * 6.28) * 1.6;
  p.z += cos(uTime * 0.09 + aPhase * 5.11) * 1.6;
  p.y += sin(uTime * 0.07 + aPhase * 3.7) * 1.1 - mod(uTime * 0.10, 14.0);
  // wrap the column so motes recycle
  p.y = mod(p.y + 14.0, 28.0) - 2.0;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = -mv.z;
  gl_PointSize = clamp(uScale * aSize / max(d, 1.2), 1.0, 5.0);
  // only the motes near the camera are legible — the rest are haze
  vAlpha = smoothstep(90.0, 6.0, d) * smoothstep(0.6, 2.6, d) * (0.12 + 0.55 * aPhase * aPhase);
}
`;

const snowFrag = /* glsl */ `
precision highp float;
uniform vec3 uColor;
varying float vAlpha;
void main(){
  vec2 q = gl_PointCoord - 0.5;
  float d = length(q);
  float a = smoothstep(0.5, 0.05, d) * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor * a * 1.1, a);
}
`;

export function createMarineSnow(count = 9000) {
  const rand = mulberry32(4242);
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const phase = new Float32Array(count);
  const R = 230;
  for (let i = 0; i < count; i++) {
    // clustered near the play area rather than uniform in a huge box
    const a = rand() * Math.PI * 2;
    const r = Math.pow(rand(), 0.55) * R;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = rand() * 26 - 4;
    pos[i * 3 + 2] = Math.sin(a) * r * 0.8 + 0;
    size[i] = 0.10 + Math.pow(rand(), 4.0) * 0.75;
    phase[i] = rand();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 10, 0), R * 1.4);

  const mat = new THREE.ShaderMaterial({
    uniforms: snowUniforms,
    vertexShader: snowVert,
    fragmentShader: snowFrag,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.name = 'marine-snow';
  pts.userData.update = (t, camera) => {
    snowUniforms.uTime.value = t;
    // follow the camera in blocks so the cloud is always around the player
    pts.position.x = Math.round(camera.position.x / 40) * 40;
    pts.position.z = Math.round(camera.position.z / 40) * 40;
  };
  return pts;
}
