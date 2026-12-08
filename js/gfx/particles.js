// GPU particle field — "X-Particles"-style live wallpapers and savers.
//
// Every particle is a pure function of (index, time): the vertex shader hashes gl_VertexID into a few
// random seeds and evaluates the preset's emitter / flow maths, so there is no simulation state, no
// buffers and no CPU work per frame — 60–150k particles cost one draw call. Points are accumulated
// additively into a half-float target (when available), then a composite pass draws the preset's
// background and tone-maps the accumulated light (1 − e^−x) so dense regions glow instead of clipping.
//
// Depth of field: each preset declares a focal depth + aperture; out-of-focus particles grow into soft
// bokeh discs with their energy spread over the larger area — the look of the reference renders.
//
// C++ port: ParticleField { program per preset (header + preset GLSL), empty VAO, RGBA16F target,
// composite pass }. The GLSL below is portable as-is (GLSL ES 3.00 → GLSL 330/450).

const HEAD = `#version 300 es
precision highp float; precision highp int;
uniform float uT, uAsp, uPx, uGain; uniform vec3 uAcc;
out vec3 vCol; out float vA; out float vSoft;
const float PI = 3.14159265, TAU = 6.2831853;
uint hu(uint x) { x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; x ^= x >> 16u; return x; }
float rnd(float i, float k) { return float(hu(uint(i) * 0x9E3779B1u ^ hu(uint(k) + 0x51ED27u))) / 4294967295.0; }
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
vec3 vnoise3(vec3 p) { return vec3(vnoise(p), vnoise(p + vec3(31.4, 7.1, 2.9)), vnoise(p + vec3(-5.3, 19.7, 11.1))) * 2.0 - 1.0; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
vec3 tilt(vec3 l, float a) { return vec3(l.x, l.y * cos(a) - l.z * sin(a), l.y * sin(a) + l.z * cos(a)); }
`;

const MAIN = `
void main() {
  float i = float(gl_VertexID);
  vec3 p = vec3(0.0), c = vec3(1.0); float s = 1.4, a = 1.0;
  P(i, p, c, s, a);
  const float D = 3.2;                       // camera distance (camera at z = +D looking at −z)
  float w = D / max(D - p.z, 0.06);
  gl_Position = vec4(p.x * w / uAsp, p.y * w, 0.0, 1.0);
  float coc = abs(p.z - FOCUS) * DOF;        // circle of confusion
  float sz = s * w + coc * 26.0;
  float e = (s * w) / sz;                    // spread energy over the bokeh disc
  vA = a * uGain * mix(e * e, e, 0.55) * step(0.1, D - p.z);
  vSoft = clamp(coc * 0.9, 0.0, 1.0);
  vCol = c;
  float px = sz * uPx;
  if (px < 1.0) { vA *= px * px; px = 1.0; }
  gl_PointSize = px;
}`;

const FRAG_PTS = `#version 300 es
precision highp float;
in vec3 vCol; in float vA; in float vSoft; out vec4 o;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard;
  float sharp = exp(-d * 3.5);
  float disc = smoothstep(1.0, 0.72, d) * (0.7 + 0.3 * d);   // bokeh: flat disc, slightly brighter rim
  o = vec4(vCol * vA * mix(sharp, disc, vSoft), 1.0);
}`;

const VERT_FS = `#version 300 es
out vec2 vUv; void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const fragComp = (bg, hdr) => `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o; uniform float uT, uAsp; uniform vec3 uAcc; uniform sampler2D uAccum;
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
${bg}
void main() {
  vec2 q = vec2((vUv.x * 2.0 - 1.0) * uAsp, vUv.y * 2.0 - 1.0);
  vec3 col = BG(q);
  ${hdr ? 'vec3 L = texture(uAccum, vUv).rgb; col += 1.0 - exp(-L * 1.15);' : ''}
  col += (h3(vec3(gl_FragCoord.xy, uT * 60.0)) - 0.5) / 255.0;   // dither the dark gradients
  o = vec4(col, 1.0);
}`;

/* ============================== presets ============================== */
// Each preset: P(i, p, c, s, a) → position (view units: y ∈ [−1, 1], x ∈ [−aspect, aspect], z toward
// camera), colour, size (px @540p), alpha; and BG(q) for the backdrop.
export const PARTICLE_PRESETS = {
  /* Koi — a twisting ribbon "fish" of flowing particles: warm gold faces, violet/blue rims (ref. 2fce…). */
  koi: {
    name: 'Koi Ribbon', count: 130000, focus: 0.0, dof: 0.28,
    glsl: `
vec3 koiC(float u, float t) {
  float amp = 0.08 + 0.24 * smoothstep(0.95, 0.05, u);
  return vec3(mix(-2.15, 2.05, u), amp * sin(u * 7.0 - t * 1.5) + 0.12 * sin(u * 2.3 + t * 0.37) + 0.06, 0.35 * sin(u * 4.2 - t * 1.05 + 1.3));
}
float koiW(float u) { return 0.05 + 0.66 * smoothstep(0.26, 0.0, u) + 0.5 * smoothstep(0.2, 0.5, u) * smoothstep(1.0, 0.62, u); }
void P(float i, inout vec3 p, inout vec3 c, inout float s, inout float a) {
  float t = uT, r0 = rnd(i, 1.0), r1 = rnd(i, 2.0), r2 = rnd(i, 3.0), r3 = rnd(i, 4.0);
  float lane = floor(r1 * 72.0) / 71.0;
  float v = mix(r1 * 2.0 - 1.0, lane * 2.0 - 1.0, 0.86);           // flow strands across the body
  float u = fract(r0 + t * 0.03 * (0.6 + 0.8 * r2));                // particles stream head → tail
  vec3 C = koiC(u, t);
  float w = koiW(u) * (1.0 + 0.12 * sin(u * 13.0 - t * 2.0 + v * 3.0));
  float th = 2.4 * u + 1.1 * sin(u * 3.1 - t * 0.9) + 0.3 * v * sin(t * 0.7 + u * 6.0);
  vec3 side = vec3(0.0, cos(th), sin(th)), nrm = vec3(0.0, -sin(th), cos(th));
  float e = abs(v);
  p = C + side * v * w + nrm * (e * e * 0.2 * w * sin(u * 9.0 - t * 2.3 + v) + (r3 - 0.5) * 0.03);
  float shed = step(0.91, r3), age = fract(r2 * 7.3 + t * 0.12);   // sparkles shed from fins
  p += shed * (vnoise3(p * 1.7 + t * 0.2) * 0.35 + vec3(-0.3, 0.05, 0.0)) * age;
  p.xz = rot(0.22 * sin(t * 0.09)) * p.xz;
  float face = abs(nrm.z);
  float marble = smoothstep(0.25, 0.8, vnoise(vec3(u * 9.0 - t * 0.3, v * 3.0, t * 0.1)) * 0.65 + vnoise(vec3(u * 23.0, v * 7.0, t * 0.2)) * 0.45);
  vec3 warm = mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.78, 0.34), marble);
  vec3 cool = mix(vec3(0.28, 0.38, 1.0), vec3(0.74, 0.4, 1.0), r2);
  c = mix(cool, warm, smoothstep(0.15, 0.6, face * (0.35 + marble)));
  c = mix(c, vec3(0.45, 0.85, 1.0), smoothstep(0.82, 1.0, e) * 0.7);
  a = (0.3 + 0.9 * pow(face, 1.5) * (0.5 + marble) + smoothstep(0.85, 1.0, e) * 0.7) * 0.5 * (1.0 - shed * age);
  a *= smoothstep(0.0, 0.03, u) * smoothstep(1.0, 0.97, u);
  s = 0.9 + r3 * 0.9 + shed * 1.2;
}`,
    bg: `vec3 BG(vec2 q) { vec2 k = q * vec2(0.5, 1.0); return vec3(0.010, 0.011, 0.02) + vec3(0.02, 0.025, 0.06) * exp(-dot(k, k) * 1.6); }`,
    thumb: 'radial-gradient(60% 50% at 40% 45%, rgba(255,150,60,.55), transparent 70%), radial-gradient(50% 40% at 75% 50%, rgba(120,110,255,.5), transparent 70%), #04040a',
  },

  /* Silk — bundles of teal strands that fan open, with glitter and lens bokeh (ref. f99a…). */
  silk: {
    name: 'Silk Strands', count: 120000, focus: 0.12, dof: 0.6,
    glsl: `
void P(float i, inout vec3 p, inout vec3 c, inout float s, inout float a) {
  float t = uT, r0 = rnd(i, 1.0), r1 = rnd(i, 2.0), r2 = rnd(i, 3.0), r3 = rnd(i, 4.0), kind = rnd(i, 9.0);
  if (kind < 0.0025) {                                                  // bokeh orbs near the lens
    p = vec3((r0 * 2.0 - 1.0) * 2.0, (r1 * 2.0 - 1.0) * 1.1, 0.9 + r2 * 1.2);
    p.xy += vnoise3(vec3(r0 * 9.0, r1 * 9.0, t * 0.05)).xy * 0.3 + vec2(sin(t * 0.05 + r2 * 6.0) * 0.2, 0.0);
    c = vec3(0.62, 0.88, 0.9); s = 1.6; a = 1.6 * (0.6 + 0.4 * sin(t * 0.8 + r3 * 20.0)); return;
  }
  float k = floor(r1 * 96.0), o = k / 95.0;
  float f = fract(r0 + t * (0.010 + 0.016 * rnd(k, 5.0)));
  if (kind > 0.8) {                                                   // soft contour loops, far behind
    float ang = f * TAU, R = 0.25 + floor(o * 9.0) / 9.0 * 0.85;
    float wob = 0.12 * sin(ang * 2.0 + t * 0.2 + o * 3.0) + 0.08 * sin(ang * 3.0 - t * 0.15);
    p = vec3(vec2(-1.55, 0.95) + vec2(cos(ang), sin(ang) * 0.8) * (R + wob), -0.35 - o * 0.2);
    c = vec3(0.5, 0.72, 0.75); s = 1.0; a = 0.09; return;
  }
  float x = mix(-2.7, 2.7, f);
  float y = 0.55 * tanh(1.5 * (x + 0.5)) - 0.1 + 0.2 * sin(1.6 * x + t * 0.22 + o * 1.3)
          - o * (0.45 + 1.0 * o) * (1.0 + 0.55 * cos(x * 1.1 - 1.2 + t * 0.1));
  p = vec3(x, y, 0.1 + 0.5 * o * o * o + 0.05 * sin(x * 2.0 + o * 9.0));
  p += vnoise3(vec3(x * 0.8, o * 6.0, t * 0.1)) * 0.012;
  float lineB = 0.55 + 0.45 * rnd(k, 7.0);
  c = mix(vec3(0.5, 0.72, 0.74), vec3(0.8, 0.97, 0.97), lineB - 0.4);
  s = 0.75; a = 0.8 * lineB;
  if (r3 > 0.988) { float tw = 0.5 + 0.5 * sin(t * 2.5 + r2 * 40.0); s = 1.9; a = 0.5 + tw * 0.5; c = vec3(0.85, 1.0, 1.0); }
  a *= smoothstep(-2.7, -2.2, x) * smoothstep(2.7, 2.2, x);
}`,
    bg: `vec3 BG(vec2 q) { float v = smoothstep(2.4, 0.2, length(q * vec2(0.7, 1.0) - vec2(0.5, -0.2))); return mix(vec3(0.045, 0.055, 0.058), vec3(0.15, 0.175, 0.178), v); }`,
    thumb: 'linear-gradient(160deg, transparent 40%, rgba(160,220,225,.35) 48%, transparent 56%, rgba(160,220,225,.2) 64%, transparent 70%), #1b2122',
  },

  /* Abyss — a deep-blue fluid burst streaming out to a glittering rim (ref. 7d01…). */
  abyss: {
    name: 'Abyss Burst', count: 120000, focus: 0.0, dof: 0.4,
    glsl: `
void P(float i, inout vec3 p, inout vec3 c, inout float s, inout float a) {
  float t = uT, r0 = rnd(i, 1.0), r1 = rnd(i, 2.0), r2 = rnd(i, 3.0), r3 = rnd(i, 4.0), kind = rnd(i, 9.0);
  vec2 C = vec2(-2.05, 0.02);
  float th = (r1 * 2.0 - 1.0) * 0.72;
  if (kind < 0.6) th = mix(th, (floor(r1 * 180.0) / 179.0 * 2.0 - 1.0) * 0.72, 0.97);
  float R = 2.25 + 0.05 * sin(th * 9.0 + t * 0.6) + 0.12 * (vnoise(vec3(th * 4.0, t * 0.15, 0.0)) - 0.5) + 0.04 * sin(t * 0.4);
  vec2 dir = vec2(cos(th), sin(th));
  if (kind < 0.6) {                                                   // streaming filaments
    float f = fract(r0 + t * 0.045 * (0.6 + r2));
    vec2 q = C + dir * R * pow(f, 0.6);
    q += vec2(0.0, 1.0) * (vnoise(vec3(th * 30.0, f * 3.0 - t * 0.2, 0.0)) - 0.5) * 0.12 * f + vnoise3(vec3(q * 1.4, t * 0.1)).xy * 0.05 * f;
    p = vec3(q, (r3 - 0.5) * 0.3);
    float core = 1.0 - f;
    c = mix(vec3(0.04, 0.22, 0.95), vec3(0.78, 0.92, 1.0), pow(core, 1.6) * 0.9 + 0.1 * r2);
    a = (0.12 + 0.5 * core * core) * (0.5 + rnd(floor(r1 * 180.0), 3.0)) * smoothstep(0.0, 0.05, f) * smoothstep(1.0, 0.92, f);
    s = 1.0 + core * 1.4;
  } else if (kind < 0.7) {                                            // the bright rim line
    p = vec3(C + dir * (R + (r2 - 0.5) * 0.007), 0.0); c = vec3(0.85, 0.94, 1.0); a = 0.4; s = 1.1;
  } else if (kind < 0.82) {                                           // cyan glitter band outside the rim
    float d = 0.015 + r2 * r2 * 0.1;
    p = vec3(C + dir * (R + d), (r3 - 0.5) * 0.2); c = mix(vec3(0.15, 0.55, 1.0), vec3(0.4, 0.9, 1.0), r3);
    a = 0.22 * (1.0 - d * 8.0); s = 1.2;
  } else if (kind < 0.94) {                                           // glitter dust just inside
    float rr = R * (0.6 + 0.38 * sqrt(r2));
    p = vec3(C + dir * rr + vnoise3(vec3(r0 * 40.0, t * 0.1, r2)).xy * 0.04, 0.0);
    float tw = pow(0.5 + 0.5 * sin(t * 3.0 + r0 * 60.0), 6.0);
    c = mix(vec3(1.0, 0.88, 0.72), vec3(0.7, 0.85, 1.0), r3); a = 0.1 + 0.8 * tw; s = 0.9 + tw * 1.6;
  } else {                                                            // dim outer ripples
    float band = floor(r2 * 4.0);
    p = vec3(C + dir * (R + 0.28 + band * 0.24 + 0.02 * sin(th * 5.0 + t * 0.3 + band)), -0.3);
    c = vec3(0.1, 0.25, 0.85); a = 0.07; s = 1.3;
  }
}`,
    bg: `vec3 BG(vec2 q) { float d = length(q - vec2(-2.05, 0.02)); return vec3(0.0, 0.012, 0.06) + vec3(0.01, 0.07, 0.28) * smoothstep(2.4, 0.6, d) + vec3(0.0, 0.01, 0.05) * smoothstep(3.6, 2.4, d); }`,
    thumb: 'radial-gradient(circle at -10% 50%, #cfe6ff 0, #2d6bff 30%, #0a2a9a 62%, #e8f3ff 63.5%, #0b3cc4 65%, #020a2a 70%), #020a2a',
  },

  /* Neon Bloom — a particle flower: phyllotaxis seed dome, dotted halo, streaming petals (ref. ade5…). */
  bloom: {
    name: 'Neon Bloom', count: 130000, focus: 0.3, dof: 0.22,
    glsl: `
void P(float i, inout vec3 p, inout vec3 c, inout float s, inout float a) {
  float t = uT, r0 = rnd(i, 1.0), r1 = rnd(i, 2.0), r2 = rnd(i, 3.0), r3 = rnd(i, 4.0), kind = rnd(i, 9.0);
  vec3 l;
  if (kind < 0.11) {                                                  // seed dome (golden-angle spiral)
    float k = floor(r0 * 5000.0), rr = 0.5 * sqrt(k / 5000.0), ph = k * 2.39996;
    l = vec3(cos(ph) * rr, 0.17 * (1.0 - rr * rr / 0.25) + 0.02, sin(ph) * rr);
    float pulse = 0.5 + 0.5 * sin(rr * 28.0 - t * 1.8);
    c = mix(vec3(0.05, 0.42, 0.55), vec3(0.45, 1.0, 0.85), pulse * 0.6); a = 0.32; s = 1.5;
  } else if (kind < 0.17) {                                           // dotted double halo
    float ring = step(0.5, r1), dirn = ring > 0.5 ? -1.0 : 1.0, R = 0.56 + ring * 0.05;
    float ang = r0 * TAU + t * 0.12 * dirn;
    if (r2 > 0.86) { ang = floor(r0 * 40.0) / 40.0 * TAU + t * 0.12 * dirn; c = vec3(0.85, 1.0, 0.95); a = 0.65; s = 2.4; }
    else { c = vec3(0.55, 1.0, 0.88); a = 0.16; s = 1.0; }
    l = vec3(cos(ang) * R, 0.035 + ring * 0.015, sin(ang) * R);
  } else if (kind < 0.88) {                                           // six petals, energy streaming outward
    float pi = floor(r1 * 6.0), lane = floor(r2 * 44.0) / 43.0 * 2.0 - 1.0;
    float w = mix(r2 * 2.0 - 1.0, lane, 0.6);
    float sp = fract(r0 + t * 0.04);
    float R = 0.6 + 1.45 * sp, W = 0.68 * sin(PI * pow(sp, 0.55)) + 0.03;
    float ang = pi / 6.0 * TAU + 0.05 * sin(t * 0.3 + pi) + w * W / R;
    float lift = 0.1 * sp + 0.6 * sp * sp + 0.07 * sin(t * 0.6 + pi * 1.7) * sp + 0.16 * w * w * sp;
    l = vec3(cos(ang) * R, lift, sin(ang) * R);
    float edge = abs(w);
    c = mix(vec3(0.15, 1.0, 0.45), vec3(0.12, 0.55, 1.0), clamp(smoothstep(0.2, 1.0, sp) * 0.8 + edge * 0.3, 0.0, 1.0));
    c = mix(c, vec3(0.5, 0.4, 1.0), smoothstep(0.85, 1.0, sp) * 0.5);
    a = (0.16 + 0.3 * smoothstep(0.85, 1.0, edge)) * smoothstep(0.0, 0.04, sp) * smoothstep(1.0, 0.88, sp) * (1.0 + 1.6 * exp(-sp * 6.0));
    s = 1.0 + r3 * 0.8;
    if (r3 > 0.988) { s = 2.4; a = 0.6; c = vec3(0.4, 1.0, 0.6); }
  } else if (kind < 0.97) {                                           // floating motes
    l = vec3((r0 * 2.0 - 1.0) * 3.2, fract(r1 + t * 0.02 * (0.5 + r2)) * 2.6 - 0.3, (r2 * 2.0 - 1.0) * 2.6);
    l += vnoise3(vec3(r0 * 7.0, r1 * 7.0, t * 0.08)) * 0.15;
    c = vec3(0.25, 1.0, 0.5); a = 0.5 * (0.5 + 0.5 * sin(t + r3 * 30.0)); s = 1.6 + r3 * 1.4;
  } else {                                                            // light filament arcing away
    float f = r0;
    vec3 A = vec3(0.6, 0.05, 0.1), B = vec3(1.7, 0.75, -0.6), E = vec3(3.1, 1.7, -1.5);
    l = mix(mix(A, B, f), mix(B, E, f), f);
    float pulse = exp(-pow((fract(t * 0.15) - f) * 12.0, 2.0));
    c = vec3(0.6, 1.0, 0.95); a = 0.3 + 1.0 * pulse; s = 1.0 + pulse * 2.0;
  }
  l.xz = rot(t * 0.035) * l.xz;
  p = tilt(l, 0.9) * 0.85 + vec3(0.0, -0.22, -0.2);
}`,
    bg: `vec3 BG(vec2 q) { vec2 k = q - vec2(0.0, -0.22); return vec3(0.004, 0.02, 0.03) + vec3(0.0, 0.09, 0.08) * exp(-dot(k, k) * 0.9) + vec3(0.0, 0.03, 0.08) * smoothstep(-1.0, 1.0, q.y); }`,
    thumb: 'radial-gradient(18% 14% at 50% 62%, #1d6f78 0 60%, #c9fff0 64%, transparent 70%), radial-gradient(60% 55% at 50% 60%, rgba(60,255,140,.55), rgba(40,140,255,.3) 60%, transparent 75%), #03141a',
  },

  /* Nebula — domain-warped dust cloud drifting in a slow current. */
  nebula: {
    name: 'Nebula Drift', count: 110000, focus: 0.0, dof: 0.12,
    glsl: `
void P(float i, inout vec3 p, inout vec3 c, inout float s, inout float a) {
  float t = uT * 0.6, r0 = rnd(i, 1.0), r1 = rnd(i, 2.0), r2 = rnd(i, 3.0), r3 = rnd(i, 4.0);
  vec3 b = normalize(vec3(r0, r1, r2) * 2.0 - 1.0 + 1e-4) * pow(r3, 0.7) * 1.15; b.x *= 1.6; b.z *= 0.45;
  vec3 q = b;
  for (int k = 0; k < 3; k++) q += 0.26 * sin(q.yzx * 1.7 + vec3(t * 0.21, t * 0.17, t * 0.13) + float(k) * 1.3);
  p = q; p.xy = rot(t * 0.03) * p.xy; p.z = clamp(p.z, -1.5, 1.2);
  float d = vnoise(q * 1.3);
  c = mix(mix(vec3(0.35, 0.2, 1.0), vec3(1.0, 0.25, 0.6), d), uAcc, 0.15);
  c = mix(c, vec3(0.3, 0.9, 1.0), smoothstep(0.6, 0.9, vnoise(q * 2.1 + 3.0)));
  a = (0.5 + 1.6 * d * d) * smoothstep(1.9, 0.5, length(b * vec3(0.6, 1.0, 1.0))); s = 1.5;
  if (rnd(i, 7.0) > 0.993) { c = vec3(1.0); a = 0.9 * (0.5 + 0.5 * sin(uT * 2.0 + r0 * 50.0)); s = 1.8; }
}`,
    bg: `vec3 BG(vec2 q) { return vec3(0.012, 0.008, 0.03) + vec3(0.03, 0.0, 0.05) * exp(-dot(q, q) * 0.5); }`,
    thumb: 'radial-gradient(45% 50% at 40% 50%, rgba(110,70,255,.55), transparent 70%), radial-gradient(40% 40% at 65% 45%, rgba(255,70,160,.45), transparent 70%), #05030c',
  },

  /* Spiral galaxy — two log-spiral arms with differential rotation, warm core, pink nebulae. */
  galaxy: {
    name: 'Spiral Galaxy', count: 110000, focus: 0.0, dof: 0.3,
    glsl: `
void P(float i, inout vec3 p, inout vec3 c, inout float s, inout float a) {
  float t = uT, r0 = rnd(i, 1.0), r1 = rnd(i, 2.0), r2 = rnd(i, 3.0), r3 = rnd(i, 4.0), kind = rnd(i, 9.0);
  float R = pow(r0, 0.6) * 1.55;
  float spin = -t * 0.05 - 0.04 * sin(t * 0.1) / (0.4 + R);
  float ang = floor(r1 * 2.0) * PI + log(R + 0.08) * 2.7 + (r2 + r3 - 1.0) * 0.85 / (0.6 + R) + spin;
  if (kind < 0.25) ang = r1 * TAU + spin;
  vec3 l = vec3(cos(ang) * R, (rnd(i, 5.0) - 0.5) * 0.06 * (1.0 + 3.0 * exp(-R * 3.0)), sin(ang) * R);
  if (kind > 0.9) l = normalize(vec3(r1, r2, r3) * 2.0 - 1.0 + 1e-4) * r0 * r0 * 0.4 * vec3(1.0, 0.6, 1.0);
  p = tilt(l, 1.05); p.xy = rot(0.35) * p.xy; p.y += 0.05;
  c = mix(vec3(1.0, 0.82, 0.58), vec3(0.42, 0.6, 1.0), smoothstep(0.1, 1.3, length(l)));
  a = 0.32; s = 1.15;
  if (kind > 0.6 && kind < 0.61) { c = vec3(1.0, 0.35, 0.6); a = 0.5; s = 2.2; }
  if (kind < 0.25) a = 0.07;
}`,
    bg: `vec3 BG(vec2 q) { return vec3(0.006, 0.008, 0.02) + vec3(0.04, 0.03, 0.02) * exp(-dot(q, q) * 2.0); }`,
    thumb: 'radial-gradient(10% 8% at 50% 50%, #fff2d8, transparent), conic-gradient(from 20deg at 50% 50%, rgba(110,150,255,.35), transparent 25%, rgba(110,150,255,.35) 50%, transparent 75%), #03040a',
  },

  /* Particle sea — a dot-matrix ocean rolling towards the camera. */
  sea: {
    name: 'Particle Sea', count: 90000, focus: -0.6, dof: 0.18,
    glsl: `
void P(float i, inout vec3 p, inout vec3 c, inout float s, inout float a) {
  float t = uT, gx = mod(i, 400.0), gz = floor(i / 400.0);
  float x = (gx / 399.0 * 2.0 - 1.0) * 4.6, zz = gz / 224.0, z = mix(-7.0, 1.7, zz);
  float hgt = 0.17 * sin(x * 1.1 + t * 0.8) + 0.12 * sin(z * 1.7 - t * 1.1 + x * 0.4) + 0.32 * (vnoise(vec3(x * 0.45, z * 0.45 - t * 0.18, t * 0.05)) - 0.5);
  p = vec3(x, -0.72 + hgt, z);
  float k = clamp(hgt * 2.2 + 0.5, 0.0, 1.0);
  c = mix(vec3(0.05, 0.2, 0.75), mix(vec3(0.2, 0.85, 1.0), uAcc, 0.3), k);
  c = mix(c, vec3(1.0), smoothstep(0.8, 1.0, k));
  a = (0.25 + 0.6 * k) * smoothstep(-7.0, -4.0, z) * smoothstep(1.7, 1.1, z);
  s = 1.1;
}`,
    bg: `vec3 BG(vec2 q) { float hz = exp(-pow((q.y + 0.25) * 4.0, 2.0)); return mix(vec3(0.004, 0.01, 0.03), vec3(0.01, 0.03, 0.08), smoothstep(-1.0, 0.5, q.y)) + vec3(0.03, 0.08, 0.18) * hz; }`,
    thumb: 'linear-gradient(180deg, #020611 0 45%, rgba(40,160,255,.35) 52%, transparent 60%), radial-gradient(circle, rgba(80,200,255,.5) 1px, transparent 1.5px) 0 0/8px 8px, #020611',
  },

  /* Shoal — a murmuration / school of fish ribboning through space. */
  shoal: {
    name: 'Shoal', count: 80000, focus: 0.0, dof: 0.16,
    glsl: `
void P(float i, inout vec3 p, inout vec3 c, inout float s, inout float a) {
  float t = uT * 0.5, r0 = rnd(i, 1.0), r1 = rnd(i, 2.0), r2 = rnd(i, 3.0), r3 = rnd(i, 4.0);
  float tt = t - r0 * 3.2;                                             // followers lag the leader
  vec3 head = vec3(1.45 * sin(tt * 0.7), 0.55 * sin(tt * 1.3 + 0.5), 0.9 * sin(tt * 0.5));
  vec3 off = normalize(vec3(r1, r2, r3) * 2.0 - 1.0 + 1e-4) * pow(rnd(i, 6.0), 0.4);
  off *= (0.07 + 0.2 * (0.5 + 0.5 * sin(tt * 0.9 + r0 * 9.0))) * (1.0 - 0.6 * r0);
  off += vnoise3(off * 6.0 + vec3(0.0, 0.0, t * 0.4)) * 0.04;
  p = head + off * vec3(1.0, 0.5, 1.0);
  c = mix(vec3(0.55, 0.85, 1.0), vec3(0.85, 0.95, 1.0), r2);
  c = mix(c, uAcc, 0.2);
  a = 0.45 * (0.35 + 0.65 * (1.0 - r0)); s = 1.0 + step(0.995, r3) * 1.5;
}`,
    bg: `vec3 BG(vec2 q) { return mix(vec3(0.0, 0.03, 0.06), vec3(0.0, 0.09, 0.14), smoothstep(-1.0, 1.0, q.y)); }`,
    thumb: 'radial-gradient(30% 12% at 40% 45%, rgba(170,225,255,.6), transparent 70%), radial-gradient(18% 8% at 62% 55%, rgba(170,225,255,.4), transparent 70%), linear-gradient(0deg, #00080f, #00161f)',
  },
};
export const PARTICLE_IDS = Object.keys(PARTICLE_PRESETS);

/* ============================== engine ============================== */
function compile(gl, type, src) {
  const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(sh); gl.deleteShader(sh); throw new Error('particles shader: ' + log); }
  return sh;
}
function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('particles link: ' + gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
  return { p, u };
}
const hex3 = (hex) => { const m = /^#?([\da-f]{6})$/i.exec(hex || '') || [0, 'ffffff']; const v = parseInt(m[1], 16); return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; };

export class ParticleField {
  /** @param canvas target canvas (its width/height = render resolution) @param opts {preset, accent, density} */
  constructor(canvas, opts = {}) {
    this.cv = canvas; this.density = opts.density ?? 1; this.acc = hex3(opts.accent);
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: !!opts.preserve, powerPreference: 'high-performance' });
    this.gl = gl; this.ok = !!gl;
    if (!gl) return;
    this.vao = gl.createVertexArray();
    this.hdr = !!gl.getExtension('EXT_color_buffer_float');
    this.setPreset(opts.preset || 'koi');
  }
  setAccent(hex) { this.acc = hex3(hex); }
  setPreset(id) {
    const gl = this.gl; if (!gl) return;
    const P = PARTICLE_PRESETS[id] || PARTICLE_PRESETS.koi;
    this.id = id; this.P = P;
    try {
      this.pts?.p && gl.deleteProgram(this.pts.p); this.comp?.p && gl.deleteProgram(this.comp.p);
      const defs = `const float FOCUS = ${P.focus.toFixed(3)}; const float DOF = ${P.dof.toFixed(3)};\n`;
      this.pts = program(gl, HEAD + defs + P.glsl + MAIN, FRAG_PTS);
      this.comp = program(gl, VERT_FS, fragComp(P.bg, this.hdr));
      this.ok = true;
    } catch (e) { console.warn(e); this.ok = false; }
  }
  _target(w, h) {
    const gl = this.gl;
    if (this.fb && this.fbW === w && this.fbH === h) return;
    this.fb && gl.deleteFramebuffer(this.fb); this.tex && gl.deleteTexture(this.tex);
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { this.hdr = false; this.setPreset(this.id); }
    this.fbW = w; this.fbH = h;
  }
  render(t) {
    const gl = this.gl; if (!gl || !this.ok) return;
    const w = this.cv.width, h = this.cv.height, asp = w / h;
    const n = Math.round(this.P.count * this.density);
    gl.bindVertexArray(this.vao);
    const drawPts = () => {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      const { p, u } = this.pts; gl.useProgram(p);
      gl.uniform1f(u.uT, t); gl.uniform1f(u.uAsp, asp); gl.uniform1f(u.uPx, h / 540); gl.uniform1f(u.uGain, 1 / this.density); gl.uniform3fv(u.uAcc, this.acc);
      gl.drawArrays(gl.POINTS, 0, n);
      gl.disable(gl.BLEND);
    };
    const drawComp = () => {
      const { p, u } = this.comp; gl.useProgram(p);
      gl.uniform1f(u.uT, t); gl.uniform1f(u.uAsp, asp); gl.uniform3fv(u.uAcc, this.acc);
      if (this.hdr) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(u.uAccum, 0); }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    if (this.hdr) {
      this._target(w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      drawPts();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
      drawComp();
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
      drawComp(); drawPts();
    }
  }
  destroy() {
    const gl = this.gl; if (!gl) return;
    this.pts?.p && gl.deleteProgram(this.pts.p); this.comp?.p && gl.deleteProgram(this.comp.p);
    this.fb && gl.deleteFramebuffer(this.fb); this.tex && gl.deleteTexture(this.tex);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    this.gl = null; this.ok = false;
  }
}

/* Thumbnails: one shared small context renders a real frame of each preset, cached as a data URL. */
const thumbs = {};
let thumbField = null;
export function particleThumb(id, accent = '#ffffff') {
  const key = id + accent;
  if (thumbs[key]) return thumbs[key];
  const P = PARTICLE_PRESETS[id]; if (!P) return '';
  try {
    if (!thumbField) { const c = document.createElement('canvas'); c.width = 384; c.height = 216; thumbField = new ParticleField(c, { preset: id, accent, density: 0.5, preserve: true }); }
    if (!thumbField.gl) return (thumbs[key] = P.thumb);
    thumbField.setAccent(accent); if (thumbField.id !== id) thumbField.setPreset(id);
    if (!thumbField.ok) return (thumbs[key] = P.thumb);
    thumbField.render(14.0);
    return (thumbs[key] = `url(${thumbField.cv.toDataURL('image/jpeg', 0.85)})`);
  } catch (e) { console.warn(e); return (thumbs[key] = P.thumb); }
}
