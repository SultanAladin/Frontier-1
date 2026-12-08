import * as THREE from 'three';
import { NOISE } from './glsl.js';

// ---------------------------------------------------------------------------
// THE CEILING
//
// We are under the sea, but there is no water here: only air. Overhead, the
// ocean has been *peeled up* and hangs above an 18-metre air gap. So this
// shader is not a sky — it is the underside of a body of water, seen through
// the layer of air beneath it.
//
// Physical cues that sell it:
//   · Snell's window — a bright lens of refracted sky directly beneath the sun,
//     ringed by total internal reflection that throws the reef's colour back.
//   · The lens pattern of light focused by surface waves (the "wet net").
//   · Distance-dependent detail: near the zenith you can resolve chop; toward
//     the horizon 400 m of water compresses into a smooth glowing band.
//   · Colour stratification with depth: cyan overhead, ink-blue at the rim,
//     magenta-violet where the reef's bounce light lives.
// ---------------------------------------------------------------------------

export const skyUniforms = {
  uTime: { value: 0 },
  uWaterline: { value: 18.6 },
  uSunDir: { value: new THREE.Vector3(-0.52, 0.66, 0.55).normalize() },
  uDeep: { value: new THREE.Color().setRGB(0.008, 0.042, 0.080) },
  uMid: { value: new THREE.Color().setRGB(0.020, 0.135, 0.215) },
  uShallow: { value: new THREE.Color().setRGB(0.09, 0.50, 0.62) },
  uWindow: { value: new THREE.Color().setRGB(0.72, 0.93, 1.0) },
  uSunColor: { value: new THREE.Color().setRGB(0.95, 0.99, 1.0) },
  uRim: { value: new THREE.Color().setRGB(0.46, 0.13, 0.42) },
  uGleam: { value: new THREE.Color().setRGB(0.32, 0.92, 0.95) },
  uGain: { value: 1.0 },
};

const vert = /* glsl */ `
varying vec3 vDir;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
  gl_Position.z = gl_Position.w * 0.999999;
}
`;

const frag = /* glsl */ `
precision highp float;
${NOISE}
uniform float uTime, uWaterline, uGain;
uniform vec3 uSunDir, uDeep, uMid, uShallow, uWindow, uSunColor, uRim, uGleam;
varying vec3 vDir;

void main(){
  vec3 d = normalize(vDir);
  float t = uTime;
  float yDir = d.y;

  // ============================ WATER COLUMN ============================
  // grad from the horizon (lots of water between eye and surface) up to the
  // zenith (almost no water, direct view of the ceiling).
  float el = clamp(yDir, -0.25, 1.0);
  vec3 col = mix(uMid * 0.9, uShallow, smoothstep(-0.03, 0.62, el));
  col = mix(uDeep, col, smoothstep(-0.22, 0.20, el));
  // light welling up from the reef, warming the lowest band
  col += vec3(0.05, 0.02, 0.045) * smoothstep(0.10, -0.15, el);

  // ====================== THE WATER SURFACE PLANE ======================
  // Map the view ray onto the ceiling plane. Because the plane is 18 m up and
  // the player is on the floor, |p| explodes near the horizon: we fade the
  // frequencies accordingly (analytic LOD) so nothing aliases.
  float ty = max(yDir, 0.014);
  float reach = (uWaterline - cameraPosition.y) / ty;     // metres to ceiling
  vec2 p = d.xz / ty;                                     // "slope space"
  float lod = 1.0 / (1.0 + reach * 0.020);                // 1 near, 0 far
  float lod2 = 1.0 / (1.0 + reach * 0.075);

  // ---- swell: long, slow, and only resolvable within ~100 m ------------
  vec2 wob = vec2(t * 0.021, -t * 0.014);
  float swell = 0.0;
  swell += vnoise(p * 0.34 + wob) * 0.55;
  swell += vnoise(p * 0.82 - wob * 1.7) * 0.30 * lod2;
  swell += vnoise(p * 2.10 + wob * 3.1) * 0.14 * lod2;
  float chop = vnoise(p * 7.0 + wob * 9.0) * 0.05 * lod2;
  float h = swell + chop;

  // ---- the lens pattern: light focused by the wave surface -------------
  // this is what actually gets projected onto the reef below and what the
  // ceiling shows in reverse. Two counter-drifting cells.
  float lensA = 0.0, lensB = 0.0;
  {
    vec3 w1 = worley(p * 6.2 + vec2(t * 0.05, -t * 0.035));
    vec3 w2 = worley(p * 9.4 - vec2(t * 0.041, t * 0.047) + 9.0);
    lensA = 1.0 - smoothstep(0.0, 0.26, w1.y - w1.x);
    lensB = 1.0 - smoothstep(0.0, 0.22, w2.y - w2.x);
  }
  float net = pow(lensA * 0.60 + lensB * 0.42, 2.1);

  // Broad veining: the reference ceiling is marbled — teal plaques, lavender
  // shadow, magenta bloom. Two low frequencies at different drift rates.
  float veinA = fbm2(p * 0.34 + vec2(t * 0.006, -t * 0.004), 3);
  float veinB = fbm2(p * 0.115 - vec2(t * 0.003, t * 0.005) + 12.0, 3);
  float veinC = fbm2(p * 0.05 + vec2(t * 0.002, t * 0.003) + 41.0, 2);
  float vein = smoothstep(0.26, 0.72, veinA * 0.42 + veinB * 0.40 + veinC * 0.34);

  // ---- Snell's window ---------------------------------------------------
  // The bright circle of refracted sky sits directly beneath the sun. Outside
  // it the surface behaves as a mirror (total internal reflection) and shows
  // almost no structure at all — that contrast is what sells "seen from below".
  vec3 toSun = normalize(uSunDir);
  float cosA = clamp(dot(d, toSun), 0.0, 1.0);
  float winEdge = smoothstep(0.965, 0.998, cosA);     // hard lens edge
  float winSoft = smoothstep(0.895, 0.998, cosA);
  float winCore = pow(cosA, 150.0);

  // ============================== COMPOSITE =============================
  // --- outside the window: the mirror. Not black — a luminous ceiling of
  //     suspended sediment and algae bloom, marbled teal and violet. --------
  vec3 mirror = mix(uMid * 1.25, uShallow * 1.05, 0.35 + 0.55 * swell);
  // marble veins: violet bloom and coral-pink patches
  mirror = mix(mirror, uRim * 1.45, vein * 0.44);
  mirror = mix(mirror, vec3(0.10, 0.36, 0.42), (1.0 - vein) * 0.40);
  // the wave lens: patchy filaments, only where the surface is focusing
  mirror += uGleam * net * (0.05 + 0.20 * vein) * (0.30 + 0.70 * lod);
  // bright crests where the swell piles up
  mirror += uGleam * pow(max(swell - 0.62, 0.0), 2.0) * 0.5 * lod2;
  // the mirror also catches the reef below: warm bounce in the troughs
  mirror += vec3(0.10, 0.035, 0.07) * (1.0 - swell);

  // --- inside the window: brilliant, veiled by the wave lens -----------
  vec3 window = mix(vec3(0.14, 0.50, 0.58), vec3(0.46, 0.88, 0.95), swell * 1.1);
  window += uGleam * net * (0.30 + 0.45 * lod) * 0.55;
  window += uWindow * (0.22 + 0.42 * lod2);
  window += uSunColor * winCore * 11.0;
  float ring = sin((1.0 - cosA) * 120.0 - t * 1.1) * 0.5 + 0.5;
  window *= 0.90 + 0.22 * ring * (1.0 - winEdge);

  vec3 ceiling = mix(mirror, window, winSoft);

  // a soft halo bleeding out of the window into the mirror
  ceiling += uWindow * pow(cosA, 4.5) * 0.20 * (0.6 + 0.4 * swell);

  // where the ceiling is far away (near the horizon) it melts into the water
  // column: no detail, pure glow.
  float ceilingMix = smoothstep(0.015, 0.13, yDir) * smoothstep(0.0, 0.5, lod + 0.35);
  col = mix(col, ceiling, clamp(ceilingMix, 0.0, 1.0) * 0.99);

  // ====================== LIGHT SHAFTS (in-medium) ======================
  // Broad volumetric pillars. These are painted here AND re-rendered as real
  // billboards near the player; the sky version gives the far field depth.
  // They radiate from the Snell window, which is where the light enters.
  float ang = atan(d.z, d.x);
  float shafts = 0.0;
  shafts += pow(max(sin(ang * 4.0 + 0.7), 0.0), 5.0);
  shafts += pow(max(sin(ang * 2.0 - 1.9), 0.0), 8.0) * 0.9;
  shafts += pow(max(sin(ang * 7.0 + 2.6), 0.0), 11.0) * 0.5;
  shafts += pow(max(sin(ang * 11.0 - 0.4), 0.0), 17.0) * 0.3;
  float shaftBand = smoothstep(0.0, 0.26, yDir) * (1.0 - smoothstep(0.45, 0.92, yDir));
  float shaftFlick = 0.62 + 0.38 * sin(t * 0.17 + ang * 2.4);
  col += uWindow * shafts * shaftBand * 0.16 * shaftFlick;

  // ====================== DISTANT MARINE SILHOUETTES ====================
  // Things still swimming up in the water. Cheap, but they read instantly.
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float sp = 0.018 + fi * 0.006;
    vec2 c = vec2(sin(t * sp + fi * 1.9) * (30.0 + fi * 26.0),
                  cos(t * sp * 0.8 + fi * 0.7) * (16.0 + fi * 12.0));
    vec2 q = (p - c);
    float scale = (5.0 + fi * 3.0);
    vec2 bq = q / vec2(scale * 2.4, scale * 0.62);
    float body = smoothstep(1.0, 0.35, length(bq));
    float ta = sin(t * (1.2 + fi * 0.4)) * 0.35;
    vec2 tq = (q - vec2(-scale * 2.2, 0.0)) / vec2(scale * 0.9, scale * 0.3);
    tq = mat2(cos(ta), -sin(ta), sin(ta), cos(ta)) * tq;
    body = max(body, smoothstep(1.0, 0.2, length(tq)) * 0.55);
    vec2 fq = (q - vec2(scale * 0.5, scale * 0.45)) / vec2(scale * 0.8, scale * 0.22);
    body = max(body, smoothstep(1.0, 0.2, length(fq)) * 0.5);
    body *= smoothstep(0.10, 0.34, yDir) * (1.0 - winSoft * 0.8);
    body *= 0.55 - fi * 0.09;
    col = mix(col, uDeep * 0.45, clamp(body, 0.0, 1.0));
  }

  // ======================== GRADE + DITHER ==============================
  // horizon compression: the water stacks up into a luminous band
  float band = exp(-pow(abs(yDir) * 7.0, 1.6));
  col += uShallow * band * 0.075;
  // and a very soft waterline shroud right where the ceiling meets the haze
  col = mix(col, uMid * 1.35, exp(-pow(abs(yDir - 0.06) * 26.0, 2.0)) * 0.30);
  // lift the deepest blues slightly so the frame never reads as "night"
  col += vec3(0.010, 0.030, 0.040);
  col *= uGain;

  float dth = (hash21(gl_FragCoord.xy) - 0.5) / 240.0;
  gl_FragColor = vec4(col + dth, 1.0);
}
`;

export function createSky() {
  const geo = new THREE.SphereGeometry(1, 96, 64);
  const mat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: vert,
    fragmentShader: frag,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.setScalar(4200);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  mesh.name = 'ceiling';
  return mesh;
}
