import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Caustics.
//
// Physically, caustics on this floor are formed by the water *above* the air
// gap — every ray must leave the sea, cross the air, and land on the reef. So
// the pattern is:
//   1. projected from a high point (the sea), i.e. focused by refraction
//   2. *inverted*: the bright lines are the gaps between lens elements
//   3. gently distorted by the air column's density ripple (a slow shimmer
//      that shifts as you move, like heat haze over tarmac)
//
// A cyclic, tileable FBM drives it so it can be sampled in world space at any
// scale without visible repetition.
// ---------------------------------------------------------------------------

export const CAUSTIC_GLSL = /* glsl */ `
float causticField(vec2 uv, float t){
  // domain warp: real caustic webs are never axis-aligned or regular
  vec2 warp = vec2(
    vnoise(uv * 0.7 + t * 0.05),
    vnoise(uv * 0.7 + 31.7 - t * 0.04)
  ) - 0.5;
  uv += warp * 1.15;
  // two counter-drifting layers of animated worley-like ridges
  vec2 p = uv;
  vec2 q = uv * 1.37 + vec2(t*0.031, -t*0.027);
  vec2 r = uv * 0.71 - vec2(t*0.019, t*0.023);

  vec3 w1 = worley(p*0.9 + 3.1);
  vec3 w2 = worley(q*1.1 - 7.3);
  vec3 w3 = worley(r*0.65 + 11.0);

  float a = 1.0 - smoothstep(0.0, 0.30, w1.y - w1.x);
  float b = 1.0 - smoothstep(0.0, 0.34, w2.y - w2.x);
  float c = 1.0 - smoothstep(0.0, 0.40, w3.y - w3.x);

  // Thin bright filaments where the cell walls are, plus a soft glow between.
  float thin = pow(a * 0.6 + b * 0.36 + c * 0.2, 4.2);
  float glow = pow(a * 0.5 + b * 0.4 + c * 0.3, 1.7) * 0.42;
  return thin + glow;   // ~0 .. 1.25
}

// Caustic intensity at a world point, using the light direction to slide the
// pattern along the floor (so the ripples are coherent from every camera).
float causticAt(vec3 wp, vec3 lightDir, float t, float scale){
  // parallax by height: the projection slides with surface height
  vec2 uv = wp.xz * scale + lightDir.xz * wp.y * 0.55;
  float c = causticField(uv, t);
  // second octave at 2.4x for the fine filaments real caustics have
  c = c * 0.74 + causticField(uv * 2.37 + 13.0, t * 1.31) * 0.34;
  // slow breathing density (the sea above is not still)
  return c * (0.78 + 0.22*sin(t*0.42 + uv.x*0.6 + uv.y*0.4));
}
`;
