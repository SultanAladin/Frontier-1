import * as THREE from 'three';
import { NOISE } from '../gfx/glsl.js';
import { CAUSTIC_GLSL } from '../gfx/caustics.js';
import { HEIGHT_GLSL } from '../gfx/heightTex.js';
import { floorHeight, BOUNDS, pathDistance } from '../world/terrain.js';

export const floorUniforms = {
  uTime: { value: 0 },
  uHeightTex: { value: null },
  uHeightRect: { value: new THREE.Vector4(-160, -120, 1 / 320, 1 / 235) },
  uSunDir: { value: new THREE.Vector3(-0.52, 0.66, 0.55).normalize() },
  uSunColor: { value: new THREE.Color(0xd8f4ff) },
  uSkyColor: { value: new THREE.Color(0x3d86a4) },
  uFogColor: { value: new THREE.Color(0x0a3949) },
  uFogDensity: { value: 0.0062 },
  uWaterline: { value: 18.6 },
  uCausticStrength: { value: 0.34 },
  uDetail: { value: 1.0 },
  uTrailSoft: { value: 0.9 },
};

const vert = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormal;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const frag = /* glsl */ `
precision highp float;
${NOISE}
${CAUSTIC_GLSL}
${HEIGHT_GLSL}

uniform float uTime;
uniform vec3 uSunDir, uSunColor, uSkyColor, uFogColor;
uniform float uFogDensity, uWaterline, uCausticStrength, uDetail, uTrailSoft;

varying vec3 vWorld;
varying vec3 vNormal;

// ---------------------------------------------------------------- helpers
float hAt(vec2 p){ return floorY(p); }

// cheap curvature → cavity darkening (AO from the height field)
float cavity(vec2 p){
  float e = 0.55;
  float c = hAt(p);
  float s = (hAt(p+vec2(e,0.)) + hAt(p-vec2(e,0.)) + hAt(p+vec2(0.,e)) + hAt(p-vec2(0.,e)))*0.25;
  return clamp((c - s) * 0.55, -0.6, 0.9);
}

// wet sand: dark where water still beads in the low spots
float wetness(vec2 p){
  float w = fbm2(p*0.09, 3);
  return smoothstep(0.35, 0.72, w) * smoothstep(0.4, 0.0, cavity(p));
}

// sand ripple normal (wind/water-formed wavelets), warped to look organic
vec2 rippleGrad(vec2 p){
  // two interfering ripple trains, like real wave-formed sand
  vec2 d1 = normalize(vec2(0.82, 0.57));
  vec2 d2 = normalize(vec2(-0.42, 0.91));
  float warp = fbm2(p*0.30, 3) * 7.0;
  float ph1 = dot(p, d1) * 5.4 + warp;
  float ph2 = dot(p, d2) * 9.1 - warp * 0.7;
  float amp = 0.26 * smoothstep(0.62, 0.18, fbm2(p*0.06+11.0, 2));
  float amp2 = 0.075 * smoothstep(0.55, 0.2, fbm2(p*0.11+31.0, 2));
  return d1 * cos(ph1) * amp + d2 * cos(ph2) * amp2;
}

// gravel / crushed-coral micro relief
vec2 gravelGrad(vec2 p){
  vec3 w = worley(p*0.9);
  float e = 0.03;
  vec3 w2 = worley((p+vec2(e,0.))*0.9);
  vec3 w3 = worley((p+vec2(0.,e))*0.9);
  return vec2((w2.x-w.x), (w3.x-w.x)) / e * 0.030;
}

void main(){
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorld);
  vec2 P = vWorld.xz;

  float dist = length(cameraPosition - vWorld);
  float near = 1.0 - smoothstep(2.0, 26.0, dist);        // detail fade
  float slope = 1.0 - clamp(N.y, 0.0, 1.0);   // (dist also used far below)

  // ============================ MACRO ZONES ============================
  float sandN = fbm2(P*0.028, 4);
  float sandM = smoothstep(0.38, 0.66, sandN);           // 0 = reef rock, 1 = sand

  // slope is bedrock — no sand sticks to steep faces
  float sand = sandM * smoothstep(0.42, 0.10, slope);

  // Coral rubble: *speckle*, not a net. Cells of 1–3 cm stones, gathered into
  // patches by a bigger noise field. (Building this from Worley cell borders
  // produces a honeycomb that reads as a texture, so we threshold instead.)
  vec3 cw = worley(P * 7.5 + fbm2(P * 0.5, 2) * 1.6);
  float stone = smoothstep(0.48, 0.30, cw.x);
  float rubblePatch = smoothstep(0.42, 0.78, fbm2(P*0.16 + 7.0, 3));
  float rubble = stone * rubblePatch;
  rubble *= smoothstep(0.40, 0.08, slope);

  // algae / cyanobacteria mats — the green-teal stains
  float algae = smoothstep(0.52, 0.78, fbm2(P*0.045 - 3.0, 4)) * smoothstep(0.6, 0.1, slope);
  algae *= 0.75;

  // ============================ PALETTES ============================
  // pale swept sand with shell grit
  vec3 sandCol = mix(vec3(0.290,0.235,0.160), vec3(0.455,0.375,0.265), fbm2(P*0.6, 3));
  sandCol = mix(sandCol, vec3(0.560,0.455,0.320), smoothstep(0.55,0.9, vnoise(P*3.1))*0.55);
  // damp sand is darker and cooler than the dry swept crests (and it is
  // broken into tongues by the last current that ran over it)
  float dampN = fbm2(P * 0.19 + 41.0, 4) + 0.22 * fbm2(P * 0.9 - 3.0, 2);
  float damp = smoothstep(0.44, 0.66, dampN);
  sandCol = mix(sandCol, sandCol * vec3(0.52, 0.62, 0.74), damp * 0.85);
  // dry crests bleach out and pick up a little shell pink
  float dry = smoothstep(0.55, 0.85, fbm2(P*0.21 - 13.0, 3));
  sandCol = mix(sandCol, vec3(0.60, 0.50, 0.42), dry * 0.28);
  // broad tonal drift: silt fans are greyer, shell beds paler
  sandCol *= 0.74 + 0.52 * fbm2(P*0.09 + 7.0, 3);
  // pinkish coral grit
  sandCol = mix(sandCol, vec3(0.34,0.19,0.22), rubble*0.45);

  // reef rock: blue-violet basalt with sediment streaks
  // reef rock: dark basalt with a fine crust of coralline algae. Keep the
  // variation at a small wavelength — large blobs on a steep face read as a
  // game texture, not stone.
  vec3 rockCol = mix(vec3(0.030,0.040,0.052), vec3(0.072,0.088,0.108), fbm2(P*1.15, 3));
  rockCol = mix(rockCol, vec3(0.105,0.055,0.095), smoothstep(0.45,0.85,fbm2(P*0.55+5.0,3))*0.45);
  rockCol = mix(rockCol, vec3(0.055,0.075,0.055), smoothstep(0.5,0.85,fbm2(P*2.1+21.0,3))*0.40);
  // strata: thin, irregular bedding planes (not shelf-wide bands)
  float strata = sin(vWorld.y*6.4 + fbm2(P*0.5,2)*11.0)*0.5+0.5;
  rockCol *= 0.93 + 0.14*strata;

  // coral rubble colouring
  float rubHue = fbm2(P*0.9 + 15.0, 2);
  vec3 rubCol = mix(vec3(0.30,0.13,0.17), vec3(0.44,0.30,0.16), rubHue);
  rubCol = mix(rubCol, vec3(0.18,0.10,0.19), smoothstep(0.45,0.85,cw.z)*0.45);
  // every stone is a different age: break the regularity of the cell field
  rubCol *= 0.55 + 0.95 * cw.z;

  // living mats
  vec3 algCol = mix(vec3(0.10,0.30,0.24), vec3(0.16,0.42,0.30), fbm2(P*0.9,3));

  vec3 base = mix(rockCol, sandCol, sand);
  base = mix(base, rubCol, rubble*(1.0-sand*0.85)*0.16);
  base = mix(base, algCol, algae*(1.0-sand*0.7));

  // shell hash: coarse pale flecks of crushed shell in the sand
  float hashN = worley(P * 15.0).x;
  float fleckPatch = smoothstep(0.55, 0.80, fbm2(P * 0.09 + 5.0, 3));
  float flecks = smoothstep(0.24, 0.10, hashN) * sand * fleckPatch
               * smoothstep(0.45, 0.12, slope)
               * (1.0 - smoothstep(6.0, 26.0, dist));
  base = mix(base, vec3(0.58, 0.54, 0.46), flecks * 0.22);

  // --- mineral/biological mosaic: shell beds, silt fans, coralline crust ---
  float shellBed = smoothstep(0.62, 0.86, fbm2(P*0.13 - 9.0, 3));
  base = mix(base, vec3(0.62, 0.58, 0.50), shellBed * 0.55 * sand);
  float siltFan = smoothstep(0.58, 0.84, fbm2(P*0.075 + 31.0, 3));
  base = mix(base, vec3(0.12, 0.13, 0.11), siltFan * 0.35);
  float coralline = smoothstep(0.64, 0.9, fbm2(P*0.19 + 61.0, 3)) * (1.0 - sand);
  base = mix(base, vec3(0.38, 0.13, 0.24), coralline * 0.55);

  // broad tonal banding across the flats (damp/dry, fine/coarse)
  base *= 0.86 + 0.28 * fbm2(P*0.026 + 17.0, 3);

  // sediment in crevices (where cavity is negative => depressed)
  float cav = cavity(P);
  base *= 1.0 + cav*0.42;
  base = mix(base, sandCol*0.78, smoothstep(0.05, 0.42, cav)*0.75*step(0.0, cav));

  // ============================ MICRO RELIEF ============================
  // build a tangent frame from the world normal (floor is mostly horizontal)
  vec3 T = normalize(cross(vec3(0.0,1.0,0.0), N) + vec3(1e-4,0.0,0.0));
  vec3 B = cross(N, T);

  vec2 g = vec2(0.0);
  g += rippleGrad(P) * sand * 3.0;
  // gravel only exists where sediment can settle — never on steep faces
  float settle = smoothstep(0.45, 0.10, slope);
  g += gravelGrad(P) * (rubble * 0.40 + sand * 0.14) * settle * (0.25 + 0.75 * near);
  // rock detail: fine crags
  // rock: two octaves of directional crag, no cellular pattern (cells read as
  // a man-made honeycomb on vertical faces)
  float e = 0.08;
  float cr = fbm2(P*1.6 + 3.0, 4);
  float crx = fbm2((P+vec2(e,0.))*1.6 + 3.0, 4);
  float crz = fbm2((P+vec2(0.,e))*1.6 + 3.0, 4);
  g += vec2(crx-cr, crz-cr)/e * 0.030 * (1.0-sand);
  g += rippleGrad(P*2.7) * (1.0-sand) * 0.25;

  // ripples also change the *colour* (troughs hold silt and shadow)
  float ripPhase = dot(P, normalize(vec2(0.82, 0.57))) * 5.4 + fbm2(P*0.30, 3) * 7.0;
  float ripTone = cos(ripPhase) * 0.5 + 0.5;
  base *= mix(0.84, 1.13, ripTone * sand);

  g *= near * uDetail;
  // clamp so grazing views don't sparkle
  g = clamp(g, vec2(-2.2), vec2(2.2));
  vec3 nW = normalize(N + (T*g.x + B*g.y));
  nW = normalize(mix(N, nW, 0.92));

  // ============================ LIGHTING ============================
  vec3 L = normalize(uSunDir);

  // The sun's disc is filtered through ~40 m of ocean; what arrives is bright
  // enough to read as sunlight but strongly forward-scattered — so the ground
  // is lit like a bright overcast day, with the caustic web doing the drama.
  float ndl = max(dot(nW, L), 0.0);
  float wrap = clamp((dot(nW, L) + 0.42) / 1.42, 0.0, 1.0);
  vec3 sun = uSunColor * (ndl * 1.35 + wrap * 0.30);

  // Ambient: a vertical gradient (bright overhead, ink at the horizon) plus
  // colour bleeding from the living reef (warm magenta bounce, teal fill).
  float ao = clamp(1.0 + cav * 0.8, 0.18, 1.25);
  float upness = clamp(nW.y, 0.0, 1.0);
  vec3 ambUp = uSkyColor * (0.10 + 0.26 * upness);
  // light bouncing off the reef itself (warm, low, from the sides)
  float lateral = 1.0 - abs(nW.y);
  vec3 ambBounce = vec3(0.075, 0.055, 0.065) * lateral;
  // the ceiling is not neutral: magenta-violet algae bloom overhead throws
  // a lavender veil over every upward-facing surface
  vec3 ambVeil = vec3(0.130, 0.058, 0.115) * (0.25 + 0.75 * upness);
  vec3 ambDown = vec3(0.055, 0.028, 0.055) * clamp(-nW.y, 0.0, 1.0);
  vec3 amb = (ambUp + ambDown + ambVeil + ambBounce) * ao;

  vec3 col = base * (sun + amb);

  // --- wet sheen: a thin film of residual water on the ripple crests -----
  float wet = wetness(P) * sand;
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(nW, H), 0.0), 46.0) * (0.15 + wet * 1.2);
  col += uSunColor * spec * 0.5;
  // broad damp sheen on the open sand so it never goes chalky
  col += uSunColor * pow(max(dot(nW, H), 0.0), 6.0) * 0.04 * (0.3 + sand);

  // --- caustics: projected *down* through the air gap --------------------
  float caustic = causticAt(vWorld, L, uTime, 1.55);
  float cMix = caustic;
  // Real caustics arrive in pools, not as a carpet: the ceiling's cloud cover
  // and the reef's own geometry break them into patches.
  float lightPool = smoothstep(0.30, 0.72, fbm2(P * 0.055 + 13.0, 3) + 0.18 * fbm2(P * 0.24, 2));
  cMix *= mix(0.25, 1.0, lightPool);
  // caustics are occluded in crevices and vanish on steep faces
  cMix *= smoothstep(-0.25, 0.45, cav) * (0.22 + 0.78 * upness * upness);
  // and they lose focus with distance (the water above smears them)
  cMix *= 1.0 - smoothstep(16.0, 95.0, dist);
  cMix *= 0.45 + 0.55 * near;
  // Caustics ADD light. Bright lines on shadowed sand, soft on rubble.
  col += uSunColor * min(cMix, 1.25) * uCausticStrength * (0.05 + base * 0.60);

  // --- broad god-ray bands striping the reef -----------------------------
  float shaft = 0.0;
  {
    vec2 q = P * 0.048 + vec2(uTime * 0.010, 0.0);
    shaft += smoothstep(0.52, 1.0, vnoise(vec2(q.x * 1.7 + q.y * 0.4, q.y * 0.23)));
    shaft += smoothstep(0.58, 1.0, vnoise(vec2(q.x * 0.7 - 3.0, q.y * 0.15))) * 0.7;
    shaft *= 0.55 + 0.45 * sin(uTime * 0.21 + q.y * 2.6);
  }
  col += uSunColor * pow(shaft, 2.4) * 0.05 * (0.35 + base * 1.6);

  // --- distance haze -----------------------------------------------------
  float fog = 1.0 - exp(-dist * uFogDensity - dist * dist * 0.000010);
  float heightFog = smoothstep(uWaterline, 1.0, vWorld.y);
  vec3 fogCol = mix(uFogColor, uFogColor * 1.35 + vec3(0.015, 0.075, 0.09), heightFog * 0.55);
  col = mix(col, fogCol, clamp(fog, 0.0, 1.0));

  // --- final grade: cool shadows, warm-lit sand --------------------------
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(col, col * vec3(0.88, 0.98, 1.14), (1.0 - smoothstep(0.0, 0.35, lum)) * 0.55);
  col = mix(col, col * vec3(1.07, 1.01, 0.96), smoothstep(0.25, 0.9, lum) * 0.35);

  col = col / (1.0 + col * 0.30);
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createFloor(segX = 640, segZ = 480) {
  const w = BOUNDS.maxX - BOUNDS.minX;
  const d = BOUNDS.maxZ - BOUNDS.minZ;
  const geo = new THREE.PlaneGeometry(w, d, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const cx = (BOUNDS.maxX + BOUNDS.minX) / 2;
  const cz = (BOUNDS.maxZ + BOUNDS.minZ) / 2;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + cx;
    const z = pos.getZ(i) + cz;
    pos.setX(i, x);
    pos.setZ(i, z);
    pos.setY(i, floorHeight(x, z));
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const mat = new THREE.ShaderMaterial({
    uniforms: floorUniforms,
    vertexShader: vert,
    fragmentShader: frag,
    side: THREE.FrontSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.name = 'floor';
  mesh.receiveShadow = false;
  return mesh;
}
