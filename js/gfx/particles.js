// GPU particle SIMULATION — "X-Particles"-style live wallpapers and screen savers.
//
// Every particle owns real state that persists between frames: position, velocity, age and lifespan
// (two vec4s, 32 bytes). Each frame a WebGL2 transform-feedback pass integrates the whole system on the
// GPU (semi-implicit Euler, fixed 1/30 s steps):
//
//     dead (age ≥ life)  → emit():   the preset's emitter spawns it again (position, velocity, lifespan)
//     alive              → force():  springs / follow-surface, curl-noise turbulence, gravity, drag, vortices…
//                          v += F·dt; p += v·dt; age += dt;  collide(): boundaries, ground, rims
//
// The result is ping-ponged between two buffers. Rendering draws one velocity-stretched streak sprite per
// particle (instanced quads: head = p, tail = p − v·STREAK — motion blur), additively into a half-float
// target; a composite pass draws the backdrop and tone-maps the accumulated light (1 − e^−x). Particles
// away from the focal plane grow into soft bokeh discs (depth of field) with their energy conserved.
//
// C++ port: ParticleSim { 2 state VBOs (ping-pong), update program with transform feedback (or a compute
// shader: same maths), instanced streak program, RGBA16F target, composite }. GLSL is ES 3.00 → 330/450.

const LIB = `
const float PI = 3.14159265, TAU = 6.2831853;
uint hu(uint x) { x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; x ^= x >> 16u; return x; }
float rnd(float i, float k) { return float(hu(uint(i) * 0x9E3779B1u ^ hu(uint(k) + 0x51ED27u))) / 4294967295.0; }
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
vec3 tilt(vec3 l, float a) { return vec3(l.x, l.y * cos(a) - l.z * sin(a), l.y * sin(a) + l.z * cos(a)); }
// divergence-free turbulence: curl of a slowly evolving vector potential
vec3 pot(vec3 p) {
  return vec3(sin(p.y * 1.3 + uT * 0.21) + 0.5 * sin(p.z * 2.1 - p.x * 0.7 + uT * 0.17),
              sin(p.z * 1.1 - uT * 0.19) + 0.5 * sin(p.x * 1.9 + p.y * 0.8 - uT * 0.13),
              sin(p.x * 1.5 + uT * 0.23) + 0.5 * sin(p.y * 2.3 - p.z * 0.9 + uT * 0.11));
}
vec3 curl(vec3 p) {
  const float e = 0.06; vec3 dx = vec3(e, 0, 0), dy = vec3(0, e, 0), dz = vec3(0, 0, e);
  vec3 x0 = pot(p - dx), x1 = pot(p + dx), y0 = pot(p - dy), y1 = pot(p + dy), z0 = pot(p - dz), z1 = pot(p + dz);
  return vec3((y1.z - y0.z) - (z1.y - z0.y), (z1.x - z0.x) - (x1.z - x0.z), (x1.y - x0.y) - (y1.x - y0.x)) / (2.0 * e);
}
`;

const UPD_HEAD = `#version 300 es
precision highp float; precision highp int;
layout(location = 0) in vec4 aP; layout(location = 1) in vec4 aV;
out vec4 oP; out vec4 oV;
uniform float uT, uDt, uG; uniform int uInit; uniform vec3 uAcc;
#define RG(k) rnd(i, (k) + g * 32.0)
`;
const UPD_MAIN = `
void main() {
  float i = float(gl_VertexID);
  vec3 p = aP.xyz, v = aV.xyz; float age = aP.w, life = aV.w;
  if (uInit == 1 || age >= life) {
    emit(i, uG, p, v, life);
    age = uInit == 1 ? rnd(i, 77.0) * life : 0.0;      // first fill: stagger ages → steady emission
  } else {
    v += force(i, p, v, age, life) * uDt;
    p += v * uDt; age += uDt;
    collide(i, p, v);
  }
  oP = vec4(p, age); oV = vec4(v, life);
}`;
const UPD_FRAG = `#version 300 es
precision mediump float; out vec4 o; void main() { o = vec4(0.0); }`;

const RND_HEAD = `#version 300 es
precision highp float; precision highp int;
layout(location = 0) in vec4 aP; layout(location = 1) in vec4 aV;
uniform float uT, uAsp, uPx, uGain; uniform vec2 uRes; uniform vec3 uAcc;
out vec3 vCol; out float vA; out float vSoft; out vec2 vQ; out float vL; out float vR;
`;
const RND_MAIN = `
const float D = 3.2;
vec3 proj(vec3 p) { float w = D / max(D - p.z, 0.06); return vec3(p.x * w / uAsp, p.y * w, w); }
void main() {
  float i = float(gl_InstanceID);
  vec3 p = aP.xyz, v = aV.xyz; float age = aP.w, life = aV.w;
  vec3 c = vec3(1.0); float s = 1.2, a = 1.0;
  look(i, p, v, age, life, c, s, a);
  a *= smoothstep(0.0, min(0.4, life * 0.1), age) * smoothstep(life, life * 0.85, age) * step(0.001, life);
  vec3 W = X(p), Wt = X(p - v * STREAK);
  vec3 H = proj(W), T = proj(Wt);
  float coc = abs(W.z - FOCUS) * DOF;                 // circle of confusion
  float sz = s * H.z + coc * 26.0;
  float e = (s * H.z) / sz;
  a *= uGain * mix(e * e, e, 0.55) * step(0.1, D - W.z) * step(0.1, D - Wt.z);
  vec2 hp = (H.xy * 0.5 + 0.5) * uRes, tp = (T.xy * 0.5 + 0.5) * uRes;
  vec2 d = hp - tp; float L = min(length(d), 220.0);
  vec2 dir = L > 1e-3 ? d / length(d) : vec2(1.0, 0.0), nr = vec2(-dir.y, dir.x);
  float r = sz * uPx * 0.5;
  if (r < 0.6) { a *= (r / 0.6) * (r / 0.6); r = 0.6; }
  a *= r / (r + L * 0.5);                             // a streak spreads its light along its length
  vec2 cr = vec2(float(gl_VertexID & 1) * 2.0 - 1.0, float(gl_VertexID >> 1) * 2.0 - 1.0);
  float hl = L * 0.5;
  vec2 px = hp - dir * hl + dir * cr.x * (hl + r) + nr * cr.y * r;
  gl_Position = a > 0.0005 ? vec4(px / uRes * 2.0 - 1.0, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  vQ = vec2(cr.x * (hl + r), cr.y * r); vL = hl; vR = r;
  vCol = c; vA = a; vSoft = clamp(coc * 0.9, 0.0, 1.0);
}`;
const RND_FRAG = `#version 300 es
precision highp float;
in vec3 vCol; in float vA; in float vSoft; in vec2 vQ; in float vL; in float vR; out vec4 o;
void main() {
  float dx = max(abs(vQ.x) - vL, 0.0), d = (dx * dx + vQ.y * vQ.y) / (vR * vR);
  if (d > 1.0) discard;
  float f = mix(exp(-d * 3.5), smoothstep(1.0, 0.72, d) * (0.7 + 0.3 * d), vSoft);
  o = vec4(vCol * vA * f, 1.0);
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
  col += (h3(vec3(gl_FragCoord.xy, uT * 60.0)) - 0.5) / 255.0;
  o = vec4(col, 1.0);
}`;

/* ============================== simulations ============================== */
// Each preset:  common (shared helpers) · emit(i, g, p, v, life) · force(i, p, v, age, life) → F ·
// collide(i, p, v) · look(i, p, v, age, life, c, s, a) · X(p) view transform · BG(q) backdrop.
// Space: y ∈ [−1, 1], x ∈ [−aspect, aspect], +z toward the camera.
const NOCOLLIDE = 'void collide(float i, inout vec3 p, inout vec3 v) {}';
const IDENT = 'vec3 X(vec3 p) { return p; }';

export const PARTICLE_PRESETS = {
  /* Koi — particles chase a swimming ribbon "fish" (follow-surface springs + turbulence); fin particles
     have weak springs, so they peel away and drift off the tail as glitter (ref. 2fce…). */
  koi: {
    name: 'Koi Ribbon', count: 130000, focus: 0.0, dof: 0.28, streak: 0.05, warm: 3,
    common: `
vec3 koiC(float u, float t) { float amp = 0.08 + 0.24 * smoothstep(0.95, 0.05, u); return vec3(mix(-2.15, 2.05, u), amp * sin(u * 7.0 - t * 1.5) + 0.12 * sin(u * 2.3 + t * 0.37) + 0.06, 0.35 * sin(u * 4.2 - t * 1.05 + 1.3)); }
float koiW(float u) { return 0.05 + 0.66 * smoothstep(0.26, 0.0, u) + 0.5 * smoothstep(0.2, 0.5, u) * smoothstep(1.0, 0.62, u); }
float koiTh(float u, float v, float t) { return 2.4 * u + 1.1 * sin(u * 3.1 - t * 0.9) + 0.3 * v * sin(t * 0.7 + u * 6.0); }
vec3 koiS(float u, float v, float t) {
  float th = koiTh(u, v, t), e = abs(v), w = koiW(u) * (1.0 + 0.12 * sin(u * 13.0 - t * 2.0 + v * 3.0));
  return koiC(u, t) + vec3(0.0, cos(th), sin(th)) * v * w + vec3(0.0, -sin(th), cos(th)) * (e * e * 0.2 * w * sin(u * 9.0 - t * 2.3 + v));
}
float koiV(float i) { float r = rnd(i, 2.0); return mix(r * 2.0 - 1.0, floor(r * 72.0) / 71.0 * 2.0 - 1.0, 0.86); }
float koiU(float i, float age) { return rnd(i, 1.0) * 1.1 - age * 0.05 * (0.6 + 0.8 * rnd(i, 3.0)); }
float koiShed(float i) { return step(0.9, rnd(i, 4.0)); }`,
    sim: `
void emit(float i, float g, out vec3 p, out vec3 v, out float life) {
  float u = clamp(koiU(i, 0.0), 0.0, 1.0), w = koiV(i);
  p = koiS(u, w, uT) + (vec3(RG(11.0), RG(12.0), RG(13.0)) - 0.5) * 0.04;
  v = (koiS(u, w, uT) - koiS(u, w, uT - 0.05)) / 0.05;
  life = 3.0 + 4.0 * RG(14.0);
}
vec3 force(float i, vec3 p, vec3 v, float age, float life) {
  float u = koiU(i, age), shed = koiShed(i);
  float k = mix(30.0, 1.5, shed) * smoothstep(-0.15, 0.03, u);
  vec3 tg = koiS(clamp(u, 0.0, 1.0), koiV(i), uT);
  return (tg - p) * k - v * mix(7.0, 0.9, shed) + curl(p * 1.4) * mix(0.35, 1.1, shed) + vec3(-0.25, 0.04, 0.0) * shed;
}
${NOCOLLIDE}`,
    look: `
vec3 X(vec3 p) { p.xz = rot(0.22 * sin(uT * 0.09)) * p.xz; return p; }
void look(float i, vec3 p, vec3 v, float age, float life, inout vec3 c, inout float s, inout float a) {
  float t = uT, w = koiV(i), e = abs(w), uu = koiU(i, age), u = clamp(uu, 0.0, 1.0), shed = koiShed(i);
  float face = abs(cos(koiTh(u, w, t)));
  float marble = smoothstep(0.25, 0.8, vnoise(vec3(u * 9.0 - t * 0.3, w * 3.0, t * 0.1)) * 0.65 + vnoise(vec3(u * 23.0, w * 7.0, t * 0.2)) * 0.45);
  vec3 warm = mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.78, 0.34), marble);
  vec3 cool = mix(vec3(0.28, 0.38, 1.0), vec3(0.74, 0.4, 1.0), rnd(i, 3.0));
  c = mix(cool, warm, smoothstep(0.15, 0.6, face * (0.35 + marble)));
  c = mix(c, vec3(0.45, 0.85, 1.0), smoothstep(0.82, 1.0, e) * 0.7);
  a = (0.3 + 0.9 * pow(face, 1.5) * (0.5 + marble) + smoothstep(0.85, 1.0, e) * 0.7) * 0.5 * mix(1.0, 0.6, shed);
  a *= smoothstep(1.06, 0.98, uu);
  s = 0.9 + rnd(i, 6.0) * 0.9 + shed * 0.5;
}`,
    bg: `vec3 BG(vec2 q) { vec2 k = q * vec2(0.5, 1.0); return vec3(0.010, 0.011, 0.02) + vec3(0.02, 0.025, 0.06) * exp(-dot(k, k) * 1.6); }`,
    thumb: 'radial-gradient(60% 50% at 40% 45%, rgba(255,150,60,.55), transparent 70%), radial-gradient(50% 40% at 75% 50%, rgba(120,110,255,.5), transparent 70%), #04040a',
  },

  /* Silk — particles advected along a fanning laminar flow (streamlines of a stream function) trace
     fibres; a vortex top-left spins contour rings; a few lens orbs drift (ref. f99a…). */
  silk: {
    name: 'Silk Strands', count: 120000, focus: 0.12, dof: 0.6, streak: 0.3, warm: 2,
    common: `
float sF(float x, float t) { return 0.55 * tanh(1.5 * (x + 0.5)) - 0.1 + 0.2 * sin(1.6 * x + t * 0.22); }
float sFd(float x, float t) { float h = tanh(1.5 * (x + 0.5)); return 0.825 * (1.0 - h * h) + 0.32 * cos(1.6 * x + t * 0.22); }
float sG(float x, float t) { return 1.0 + 0.55 * cos(x * 1.1 - 1.2 + t * 0.1); }
float sGd(float x, float t) { return -0.605 * sin(x * 1.1 - 1.2 + t * 0.1); }
float sLane(float i) { float o = floor(rnd(i, 2.0) * 96.0) / 95.0; return o * (0.45 + o); }
float sRing(float i) { return 0.25 + floor(rnd(i, 2.0) * 9.0) / 9.0 * 0.85; }
const vec2 sCen = vec2(-1.55, 0.95);`,
    sim: `
void emit(float i, float g, out vec3 p, out vec3 v, out float life) {
  float k = rnd(i, 9.0);
  if (k < 0.0025) { p = vec3((RG(1.0) * 2.0 - 1.0) * 2.0, (RG(2.0) * 2.0 - 1.0) * 1.1, 0.9 + RG(3.0) * 1.2); v = vec3(0.0); life = 25.0; return; }
  if (k > 0.8) {
    float R = sRing(i), an = RG(4.0) * TAU;
    p = vec3(sCen + vec2(cos(an), sin(an) * 0.8) * R, -0.35 - rnd(i, 5.0) * 0.2);
    v = vec3(-sin(an), cos(an) * 0.8, 0.0) * 0.22 * R; life = 14.0; return;
  }
  float C = sLane(i) + (RG(5.0) - 0.5) * 0.006;
  float x = uInit == 1 ? mix(-2.75, 2.75, RG(6.0)) : -2.75 - RG(6.0) * 0.1;
  p = vec3(x, sF(x, uT) - C * sG(x, uT), 0.1 + 0.5 * pow(rnd(i, 2.0), 3.0) + 0.05 * sin(x * 2.0 + rnd(i, 2.0) * 9.0));
  v = vec3(0.3, 0.0, 0.0); life = 18.0 + 4.0 * RG(7.0);
}
vec3 force(float i, vec3 p, vec3 v, float age, float life) {
  float k = rnd(i, 9.0);
  if (k < 0.0025) return curl(p * 0.5) * 0.01 - v * 3.0;
  if (k > 0.8) {                                     // vortex: centripetal spring + tangential drive
    float R = sRing(i);
    vec2 d = (p.xy - sCen) * vec2(1.0, 1.25); float r = max(length(d), 1e-4); vec2 n = d / r, tg = vec2(-n.y, n.x);
    return vec3(-n * (r - R) * 6.0 + (tg * 0.22 * R - v.xy) * 1.5, -v.z * 2.0) + curl(p * 1.2) * 0.03;
  }
  float C = sLane(i), U = 0.32 + 0.06 * rnd(i, 8.0);
  vec2 dir = normalize(vec2(1.0, sFd(p.x, uT) - C * sGd(p.x, uT)));
  float yt = sF(p.x, uT) - C * sG(p.x, uT);          // stay on its streamline
  return vec3((dir * U - v.xy) * 3.0 + vec2(0.0, (yt - p.y) * 4.0), -v.z * 2.0) + curl(p * 2.0) * 0.02;
}
${NOCOLLIDE}`,
    look: `
${IDENT}
void look(float i, vec3 p, vec3 v, float age, float life, inout vec3 c, inout float s, inout float a) {
  float k = rnd(i, 9.0), t = uT;
  if (k < 0.0025) { c = vec3(0.62, 0.88, 0.9); s = 1.6; a = 1.6 * (0.6 + 0.4 * sin(t * 0.8 + rnd(i, 4.0) * 20.0)); return; }
  if (k > 0.8) { c = vec3(0.5, 0.72, 0.75); s = 1.0; a = 0.09; return; }
  float lineB = 0.55 + 0.45 * rnd(floor(rnd(i, 2.0) * 96.0), 7.0);
  c = mix(vec3(0.5, 0.72, 0.74), vec3(0.8, 0.97, 0.97), lineB - 0.4);
  s = 0.75; a = 0.8 * lineB;
  if (rnd(i, 4.0) > 0.988) { float tw = 0.5 + 0.5 * sin(t * 2.5 + rnd(i, 3.0) * 40.0); s = 1.9; a = 0.5 + tw * 0.5; c = vec3(0.85, 1.0, 1.0); }
  a *= smoothstep(-2.75, -2.3, p.x) * smoothstep(2.75, 2.3, p.x);
}`,
    bg: `vec3 BG(vec2 q) { float v = smoothstep(2.4, 0.2, length(q * vec2(0.7, 1.0) - vec2(0.5, -0.2))); return mix(vec3(0.045, 0.055, 0.058), vec3(0.15, 0.175, 0.178), v); }`,
    thumb: 'linear-gradient(160deg, transparent 40%, rgba(160,220,225,.35) 48%, transparent 56%, rgba(160,220,225,.2) 64%, transparent 70%), #1b2122',
  },

  /* Abyss — a radial burst: particles fired from the core decelerate under drag + turbulence and collide
     with a wobbling rim, piling up into a glittering edge (ref. 7d01…). */
  abyss: {
    name: 'Abyss Burst', count: 120000, focus: 0.0, dof: 0.4, streak: 0.12, warm: 3,
    common: `
const vec2 aC = vec2(-2.05, 0.02);
float aR(float th, float t) { return 2.25 + 0.05 * sin(th * 9.0 + t * 0.6) + 0.12 * (vnoise(vec3(th * 4.0, t * 0.15, 0.0)) - 0.5) + 0.04 * sin(t * 0.4); }
float aBand(float i) { float k = rnd(i, 9.0); return k < 0.7 ? 0.0 : k < 0.82 ? 0.015 + rnd(i, 3.0) * rnd(i, 3.0) * 0.1 : k < 0.94 ? 0.0 : 0.28 + floor(rnd(i, 3.0) * 4.0) * 0.24; }`,
    sim: `
void emit(float i, float g, out vec3 p, out vec3 v, out float life) {
  float k = rnd(i, 9.0), th = (RG(2.0) * 2.0 - 1.0) * 0.72;
  if (k < 0.6) th = mix(th, (floor(rnd(i, 2.0) * 180.0) / 179.0 * 2.0 - 1.0) * 0.72, 0.97);
  vec2 dir = vec2(cos(th), sin(th)), tg = vec2(-dir.y, dir.x);
  float R = aR(th, uT);
  if (k < 0.6) {                                     // filaments fired from the core
    float r0 = uInit == 1 ? R * pow(RG(5.0), 0.6) : 0.05;
    p = vec3(aC + dir * r0, (RG(3.0) - 0.5) * 0.3);
    v = vec3(dir * (0.9 + 1.4 * RG(4.0)) * (1.0 - 0.7 * r0 / R), 0.0); life = 4.0 + 3.0 * RG(6.0);
  } else if (k < 0.82) {                             // rim line + glitter band, sliding along the edge
    p = vec3(aC + dir * (R + aBand(i)), (RG(3.0) - 0.5) * 0.15);
    v = vec3(tg * (RG(4.0) - 0.5) * 0.1, 0.0); life = 6.0 + 4.0 * RG(6.0);
  } else if (k < 0.94) {                             // glitter dust inside
    p = vec3(aC + dir * R * (0.6 + 0.38 * sqrt(RG(5.0))), 0.0);
    v = vec3(0.0); life = 5.0 + 4.0 * RG(6.0);
  } else {                                           // outer ripples
    p = vec3(aC + dir * (R + aBand(i)), -0.3);
    v = vec3(tg * 0.03, 0.0); life = 8.0 + 4.0 * RG(6.0);
  }
}
vec3 force(float i, vec3 p, vec3 v, float age, float life) {
  float k = rnd(i, 9.0);
  vec2 d = p.xy - aC; float r = max(length(d), 1e-4); vec2 n = d / r;
  float R = aR(atan(d.y, d.x), uT) + aBand(i);
  if (k < 0.6) return -v * 0.35 + curl(vec3(p.xy * 1.6, p.z + uT * 0.1)) * 0.15 * smoothstep(0.0, 1.0, r / R);
  if (k < 0.82 || k >= 0.94) return vec3(-n * (r - R) * 10.0, -p.z * 2.0) - v * 1.5 + curl(p * 3.0) * 0.03;
  return curl(p * 2.5) * 0.06 - v * 1.0;
}
void collide(float i, inout vec3 p, inout vec3 v) {
  float k = rnd(i, 9.0); if (k >= 0.6 && k < 0.82) return; if (k >= 0.94) return;
  vec2 d = p.xy - aC; float r = length(d), R = aR(atan(d.y, d.x), uT);
  if (r > R) { vec2 n = d / r; p.xy = aC + n * R; float vr = dot(v.xy, n); if (vr > 0.0) v.xy -= n * vr * 1.2; v *= 0.85; }
}`,
    look: `
${IDENT}
void look(float i, vec3 p, vec3 v, float age, float life, inout vec3 c, inout float s, inout float a) {
  float k = rnd(i, 9.0), t = uT;
  vec2 d = p.xy - aC; float r = length(d), R = aR(atan(d.y, d.x), t);
  if (k < 0.6) {
    float core = clamp(1.0 - r / R, 0.0, 1.0), rim = smoothstep(0.05, 0.0, R - r);
    c = mix(vec3(0.04, 0.22, 0.95), vec3(0.78, 0.92, 1.0), pow(core, 1.6) * 0.9 + 0.1 * rnd(i, 3.0));
    c = mix(c, vec3(0.85, 0.95, 1.0), rim);
    a = (0.12 + 0.5 * core * core) * (0.5 + rnd(floor(rnd(i, 2.0) * 180.0), 3.0)) + rim * 0.25;
    s = 1.0 + core * 1.4;
  } else if (k < 0.7) { c = vec3(0.85, 0.94, 1.0); a = 0.4; s = 1.1; }
  else if (k < 0.82) { float b = aBand(i); c = mix(vec3(0.15, 0.55, 1.0), vec3(0.4, 0.9, 1.0), rnd(i, 4.0)); a = 0.22 * (1.0 - b * 8.0); s = 1.2; }
  else if (k < 0.94) { float tw = pow(0.5 + 0.5 * sin(t * 3.0 + rnd(i, 1.0) * 60.0), 6.0); c = mix(vec3(1.0, 0.88, 0.72), vec3(0.7, 0.85, 1.0), rnd(i, 4.0)); a = 0.1 + 0.8 * tw; s = 0.9 + tw * 1.6; }
  else { c = vec3(0.1, 0.25, 0.85); a = 0.07; s = 1.3; }
}`,
    bg: `vec3 BG(vec2 q) { float d = length(q - vec2(-2.05, 0.02)); return vec3(0.0, 0.012, 0.06) + vec3(0.01, 0.07, 0.28) * smoothstep(2.4, 0.6, d) + vec3(0.0, 0.01, 0.05) * smoothstep(3.6, 2.4, d); }`,
    thumb: 'radial-gradient(circle at -10% 50%, #cfe6ff 0, #2d6bff 30%, #0a2a9a 62%, #e8f3ff 63.5%, #0b3cc4 65%, #020a2a 70%), #020a2a',
  },

  /* Neon Bloom — a particle flower: seeds held on a phyllotaxis dome, an orbiting dotted halo, energy
     particles streaming out along the petals, buoyant motes and a pulse filament (ref. ade5…). */
  bloom: {
    name: 'Neon Bloom', count: 130000, focus: 0.3, dof: 0.22, streak: 0.06, warm: 3,
    common: `
vec3 bPetal(float pi, float w, float sp, float t) {
  float R = 0.6 + 1.45 * sp, W = 0.68 * sin(PI * pow(clamp(sp, 0.0, 1.0), 0.55)) + 0.03;
  float ang = pi / 6.0 * TAU + 0.05 * sin(t * 0.3 + pi) + w * W / R;
  float lift = 0.1 * sp + 0.6 * sp * sp + 0.07 * sin(t * 0.6 + pi * 1.7) * sp + 0.16 * w * w * sp;
  return vec3(cos(ang) * R, lift, sin(ang) * R);
}
float bW(float i) { float r = rnd(i, 3.0); return mix(r * 2.0 - 1.0, floor(r * 44.0) / 43.0 * 2.0 - 1.0, 0.6); }
vec3 bDome(float i) { float k = floor(rnd(i, 1.0) * 5000.0), rr = 0.5 * sqrt(k / 5000.0), ph = k * 2.39996; return vec3(cos(ph) * rr, 0.17 * (1.0 - rr * rr / 0.25) + 0.02, sin(ph) * rr); }
vec3 bFil(float f) { vec3 A = vec3(0.6, 0.05, 0.1), B = vec3(1.7, 0.75, -0.6), E = vec3(3.1, 1.7, -1.5); return mix(mix(A, B, f), mix(B, E, f), f); }
float bRingR(float i) { return 0.56 + step(0.5, rnd(i, 2.0)) * 0.05; }
float bRingDir(float i) { return step(0.5, rnd(i, 2.0)) > 0.5 ? -1.0 : 1.0; }`,
    sim: `
void emit(float i, float g, out vec3 p, out vec3 v, out float life) {
  float k = rnd(i, 9.0);
  if (k < 0.11) { p = bDome(i); v = vec3(0.0); life = 6.0 + 4.0 * RG(1.0); }
  else if (k < 0.17) { float R = bRingR(i), an = RG(4.0) * TAU; p = vec3(cos(an) * R, 0.035 + (R - 0.56) * 0.3, sin(an) * R); v = vec3(-sin(an), 0.0, cos(an)) * 0.07 * bRingDir(i); life = 8.0; }
  else if (k < 0.88) { float pi = floor(rnd(i, 2.0) * 6.0); p = bPetal(pi, bW(i), 0.0, uT); v = normalize(vec3(p.x, 0.0, p.z)) * 0.3; life = 4.0 * (0.85 + 0.3 * RG(5.0)); }
  else if (k < 0.97) { p = vec3((RG(1.0) * 2.0 - 1.0) * 3.2, RG(2.0) * 2.4 - 0.4, (RG(3.0) * 2.0 - 1.0) * 2.6); v = vec3(0.0); life = 10.0 + 4.0 * RG(6.0); }
  else { p = bFil(0.0); v = vec3(0.0); life = 4.0 + RG(6.0); }
}
vec3 force(float i, vec3 p, vec3 v, float age, float life) {
  float k = rnd(i, 9.0);
  if (k < 0.11) { vec3 d = bDome(i); return (d * (1.0 + 0.02 * sin(uT * 1.8 - length(d.xz) * 28.0)) - p) * 20.0 - v * 6.0; }
  if (k < 0.17) {
    float R = bRingR(i); vec2 q = p.xz; float r = max(length(q), 1e-4); vec2 n = q / r, tg = vec2(-n.y, n.x) * bRingDir(i);
    vec2 f = -n * (r - R) * 12.0 + (tg * 0.07 * 1.0 - v.xz) * 2.0;
    return vec3(f.x, (0.035 + (R - 0.56) * 0.3 - p.y) * 12.0 - v.y * 4.0, f.y);
  }
  if (k < 0.88) { float pi = floor(rnd(i, 2.0) * 6.0); vec3 tg = bPetal(pi, bW(i), age / life, uT); return (tg - p) * 12.0 - v * 4.0 + curl(p * 1.5) * 0.25; }
  if (k < 0.97) return vec3(0.0, 0.06, 0.0) + curl(p * 0.7) * 0.12 - v * 0.6;
  return (bFil(age / life) - p) * 20.0 - v * 6.0;
}
${NOCOLLIDE}`,
    look: `
vec3 X(vec3 l) { l.xz = rot(uT * 0.035) * l.xz; return tilt(l, 0.9) * 0.85 + vec3(0.0, -0.22, -0.2); }
void look(float i, vec3 p, vec3 v, float age, float life, inout vec3 c, inout float s, inout float a) {
  float k = rnd(i, 9.0), t = uT, r3 = rnd(i, 4.0);
  if (k < 0.11) { float rr = length(bDome(i).xz), pulse = 0.5 + 0.5 * sin(rr * 28.0 - t * 1.8); c = mix(vec3(0.05, 0.42, 0.55), vec3(0.45, 1.0, 0.85), pulse * 0.6); a = 0.32; s = 1.5; }
  else if (k < 0.17) { if (rnd(i, 3.0) > 0.86) { c = vec3(0.85, 1.0, 0.95); a = 0.65; s = 2.4; } else { c = vec3(0.55, 1.0, 0.88); a = 0.16; s = 1.0; } }
  else if (k < 0.88) {
    float sp = age / life, edge = abs(bW(i));
    c = mix(vec3(0.15, 1.0, 0.45), vec3(0.12, 0.55, 1.0), clamp(smoothstep(0.2, 1.0, sp) * 0.8 + edge * 0.3, 0.0, 1.0));
    c = mix(c, vec3(0.5, 0.4, 1.0), smoothstep(0.85, 1.0, sp) * 0.5);
    a = (0.16 + 0.3 * smoothstep(0.85, 1.0, edge)) * (1.0 + 1.6 * exp(-sp * 6.0));
    s = 1.0 + r3 * 0.8;
    if (r3 > 0.988) { s = 2.4; a = 0.6; c = vec3(0.4, 1.0, 0.6); }
  }
  else if (k < 0.97) { c = vec3(0.25, 1.0, 0.5); a = 0.5 * (0.5 + 0.5 * sin(t + r3 * 30.0)); s = 1.6 + r3 * 1.4; }
  else { float pulse = exp(-pow((fract(t * 0.15) - age / life) * 12.0, 2.0)); c = vec3(0.6, 1.0, 0.95); a = 0.08 + 0.5 * pulse; s = 0.9 + pulse * 1.5; }
}`,
    bg: `vec3 BG(vec2 q) { vec2 k = q - vec2(0.0, -0.22); return vec3(0.004, 0.02, 0.03) + vec3(0.0, 0.09, 0.08) * exp(-dot(k, k) * 0.9) + vec3(0.0, 0.03, 0.08) * smoothstep(-1.0, 1.0, q.y); }`,
    thumb: 'radial-gradient(18% 14% at 50% 62%, #1d6f78 0 60%, #c9fff0 64%, transparent 70%), radial-gradient(60% 55% at 50% 60%, rgba(60,255,140,.55), rgba(40,140,255,.3) 60%, transparent 75%), #03141a',
  },

  /* Nebula — dust advected through curl-noise turbulence, loosely bound to the cloud centre. */
  nebula: {
    name: 'Nebula Drift', count: 110000, focus: 0.0, dof: 0.12, streak: 0.18, warm: 4,
    common: `float nStar(float i) { return step(0.993, rnd(i, 7.0)); }`,
    sim: `
void emit(float i, float g, out vec3 p, out vec3 v, out float life) {
  if (nStar(i) > 0.5) { p = vec3((RG(1.0) * 2.0 - 1.0) * 2.0, (RG(2.0) * 2.0 - 1.0) * 1.1, (RG(3.0) - 0.5)); v = vec3(0.0); life = 30.0; return; }
  vec3 b = normalize(vec3(RG(1.0), RG(2.0), RG(3.0)) * 2.0 - 1.0 + 1e-4) * pow(RG(4.0), 0.7) * 1.15;
  p = b * vec3(1.6, 1.0, 0.45); v = curl(p * 0.9) * 0.2; life = 8.0 + 6.0 * RG(5.0);
}
vec3 force(float i, vec3 p, vec3 v, float age, float life) {
  if (nStar(i) > 0.5) return -v;
  return curl(p * 0.9) * 0.5 - v * 1.2 - p * vec3(0.05, 0.08, 0.2);
}
${NOCOLLIDE}`,
    look: `
vec3 X(vec3 p) { p.xy = rot(uT * 0.02) * p.xy; p.z = clamp(p.z, -1.5, 1.2); return p; }
void look(float i, vec3 p, vec3 v, float age, float life, inout vec3 c, inout float s, inout float a) {
  if (nStar(i) > 0.5) { c = vec3(1.0); a = 0.9 * (0.5 + 0.5 * sin(uT * 2.0 + rnd(i, 1.0) * 50.0)); s = 1.8; return; }
  float d = vnoise(p * 1.3);
  c = mix(mix(vec3(0.35, 0.2, 1.0), vec3(1.0, 0.25, 0.6), d), uAcc, 0.15);
  c = mix(c, vec3(0.3, 0.9, 1.0), smoothstep(0.6, 0.9, vnoise(p * 2.1 + 3.0)));
  a = (0.5 + 1.6 * d * d) * smoothstep(1.9, 0.5, length(p * vec3(0.6, 1.0, 1.0))) * (0.8 + 0.6 * min(length(v), 1.0));
  s = 1.5;
}`,
    bg: `vec3 BG(vec2 q) { return vec3(0.012, 0.008, 0.03) + vec3(0.03, 0.0, 0.05) * exp(-dot(q, q) * 0.5); }`,
    thumb: 'radial-gradient(45% 50% at 40% 50%, rgba(110,70,255,.55), transparent 70%), radial-gradient(40% 40% at 65% 45%, rgba(255,70,160,.45), transparent 70%), #05030c',
  },

  /* Spiral galaxy — stars on real orbits in a softened central potential. New stars are born along a
     rigidly rotating spiral density wave (blue, bright), then shear away and age to gold. */
  galaxy: {
    name: 'Spiral Galaxy', count: 110000, focus: 0.0, dof: 0.3, streak: 0.035, warm: 4,
    common: `
const float GM = 0.28, SOFT = 0.12, OMP = 0.12;
vec3 gGrav(vec3 p) { float r2 = dot(p, p) + SOFT; return -GM * p / (r2 * sqrt(r2)); }`,
    sim: `
void emit(float i, float g, out vec3 p, out vec3 v, out float life) {
  float k = rnd(i, 9.0);
  if (k > 0.9) {                                     // bulge: random orbits
    vec3 d = normalize(vec3(RG(1.0), RG(2.0), RG(3.0)) * 2.0 - 1.0 + 1e-4);
    p = d * RG(4.0) * RG(4.0) * 0.4 * vec3(1.0, 0.6, 1.0);
    float r = length(p) + 0.02, vc = sqrt(GM * r * r / pow(r * r + SOFT, 1.5));
    v = normalize(cross(p + 1e-3, vec3(RG(5.0) - 0.5, 1.0, RG(6.0) - 0.5))) * vc; life = 20.0 + 8.0 * RG(7.0); return;
  }
  float R = pow(RG(1.0), 0.6) * 1.55 + 0.05;
  float an = k < 0.25 ? RG(2.0) * TAU : floor(rnd(i, 2.0) * 2.0) * PI + log(R + 0.08) * 1.7 + (RG(3.0) + RG(4.0) - 1.0) * 0.6 / (0.6 + R) - OMP * uT;
  p = vec3(cos(an) * R, (RG(5.0) - 0.5) * 0.04, sin(an) * R);
  float vc = sqrt(GM * R * R / pow(R * R + SOFT, 1.5));
  v = vec3(sin(an), 0.0, -cos(an)) * vc;             // circular orbit (rotation sense = pattern sense)
  life = 9.0 + 6.0 * RG(6.0);
}
vec3 force(float i, vec3 p, vec3 v, float age, float life) { return gGrav(p) - vec3(0.0, p.y * 2.0, 0.0); }
${NOCOLLIDE}`,
    look: `
vec3 X(vec3 p) { p = tilt(p, 0.55); p.xy = rot(0.3) * p.xy; p.y += 0.05; return p; }
void look(float i, vec3 p, vec3 v, float age, float life, inout vec3 c, inout float s, inout float a) {
  float k = rnd(i, 9.0), young = exp(-age / 6.0);
  c = mix(vec3(1.0, 0.8, 0.55), vec3(0.55, 0.72, 1.0), young * smoothstep(0.1, 0.6, length(p)));
  a = 0.18 + 0.3 * young; s = 1.1;
  if (k > 0.9) { c = vec3(1.0, 0.82, 0.6); a = 0.3; }
  if (k > 0.6 && k < 0.61) { c = vec3(1.0, 0.35, 0.6); a = 0.7 * young; s = 2.2; }
  if (k < 0.25) a *= 0.4;
}`,
    bg: `vec3 BG(vec2 q) { return vec3(0.006, 0.008, 0.02) + vec3(0.04, 0.03, 0.02) * exp(-dot(q, q) * 2.0); }`,
    thumb: 'radial-gradient(10% 8% at 50% 50%, #fff2d8, transparent), conic-gradient(from 20deg at 50% 50%, rgba(110,150,255,.35), transparent 25%, rgba(110,150,255,.35) 50%, transparent 75%), #03040a',
  },

  /* Vortex — a tornado: Rankine vortex swirl, ground inflow, core updraft, spill-over and gravity at the
     top, ground collision. */
  vortex: {
    name: 'Vortex', count: 110000, focus: 0.0, dof: 0.3, streak: 0.07, warm: 5,
    common: ``,
    sim: `
void emit(float i, float g, out vec3 p, out vec3 v, out float life) {
  float r = 0.5 + RG(1.0) * 1.3, an = RG(2.0) * TAU;
  p = vec3(cos(an) * r, -0.95 + RG(3.0) * 0.05, sin(an) * r);
  v = vec3(-sin(an), 0.0, cos(an)) * 0.3; life = 5.0 + 4.0 * RG(4.0);
}
vec3 force(float i, vec3 p, vec3 v, float age, float life) {
  vec2 q = p.xz; float r = max(length(q), 0.03); vec2 n = q / r, tg = vec2(-n.y, n.x);
  float h = p.y, top = smoothstep(0.85, 1.35, h);
  float core = 0.16 + 0.24 * smoothstep(-1.0, 1.2, h);
  float swirl = 2.0 * r / (r * r + core * core);                 // Rankine-like profile
  float inflow = 0.9 * exp(-(h + 0.95) * 2.0) + 0.12;
  float up = 1.9 * exp(-pow(r / (core * 1.6), 2.0)) + 0.02;
  vec2 vh = tg * swirl * 0.38 - n * inflow * 1.4 * (1.0 - top) + n * 0.4 * top;
  float vy = mix(up, 0.05, top);
  return (vec3(vh.x, vy, vh.y) - v) * 6.0 + curl(p * 1.5) * (0.25 + 0.9 * top);
}
void collide(float i, inout vec3 p, inout vec3 v) { if (p.y < -0.97) { p.y = -0.97; v.y = abs(v.y) * 0.3; } }`,
    look: `
vec3 X(vec3 p) { return tilt(p, 0.22) * vec3(0.6, 0.66, 0.6) + vec3(0.0, -0.16, 0.0); }
void look(float i, vec3 p, vec3 v, float age, float life, inout vec3 c, inout float s, inout float a) {
  float h = clamp((p.y + 1.0) / 2.2, 0.0, 1.0), sp = length(v);
  c = mix(vec3(0.95, 0.6, 0.32), mix(vec3(0.55, 0.85, 1.0), uAcc, 0.25), smoothstep(0.05, 0.6, h));
  a = (0.12 + 0.08 * min(sp, 3.0)) * (0.6 + 0.4 * rnd(i, 3.0)); s = 1.0 + rnd(i, 4.0) * 0.6;
}`,
    bg: `vec3 BG(vec2 q) { float hz = exp(-pow((q.y + 0.85) * 3.0, 2.0)); return mix(vec3(0.01, 0.012, 0.025), vec3(0.02, 0.035, 0.06), smoothstep(-1.0, 1.0, q.y)) + vec3(0.08, 0.05, 0.03) * hz; }`,
    thumb: 'radial-gradient(14% 50% at 50% 50%, rgba(170,220,255,.45), transparent 70%), radial-gradient(40% 12% at 50% 92%, rgba(255,160,90,.4), transparent 70%), #04060c',
  },

  /* Shoal — a school of fish: each particle chases its own milling slot behind a wandering leader
     (spring chase + turbulence); motion streaks read as darting fish. */
  shoal: {
    name: 'Shoal', count: 80000, focus: 0.0, dof: 0.16, streak: 0.09, warm: 3,
    common: `
vec3 shHead(float tt) { return vec3(1.45 * sin(tt * 0.7), 0.55 * sin(tt * 1.3 + 0.5), 0.9 * sin(tt * 0.5)); }
vec3 shTarget(float i) {
  float lag = rnd(i, 1.0), tt = uT * 0.5 - lag * 3.2;
  vec3 off = normalize(vec3(rnd(i, 2.0), rnd(i, 3.0), rnd(i, 4.0)) * 2.0 - 1.0 + 1e-4) * pow(rnd(i, 6.0), 0.4);
  off *= (0.07 + 0.2 * (0.5 + 0.5 * sin(tt * 0.9 + lag * 9.0))) * (1.0 - 0.6 * lag);
  off.xz = rot(uT * 0.6 * (0.5 + rnd(i, 5.0))) * off.xz;        // milling
  return shHead(tt) + off * vec3(1.0, 0.5, 1.0);
}`,
    sim: `
void emit(float i, float g, out vec3 p, out vec3 v, out float life) {
  p = shTarget(i) + (vec3(RG(1.0), RG(2.0), RG(3.0)) - 0.5) * 0.1;
  float tt = uT * 0.5 - rnd(i, 1.0) * 3.2; v = (shHead(tt) - shHead(tt - 0.05)) / 0.1;
  life = 8.0 + 6.0 * RG(4.0);
}
vec3 force(float i, vec3 p, vec3 v, float age, float life) { return (shTarget(i) - p) * 5.0 - v * 2.2 + curl(p * 2.5) * 0.25; }
${NOCOLLIDE}`,
    look: `
${IDENT}
void look(float i, vec3 p, vec3 v, float age, float life, inout vec3 c, inout float s, inout float a) {
  c = mix(mix(vec3(0.55, 0.85, 1.0), vec3(0.85, 0.95, 1.0), rnd(i, 3.0)), uAcc, 0.2);
  a = 0.45 * (0.35 + 0.65 * (1.0 - rnd(i, 1.0))); s = 1.0 + step(0.995, rnd(i, 4.0)) * 1.5;
}`,
    bg: `vec3 BG(vec2 q) { return mix(vec3(0.0, 0.03, 0.06), vec3(0.0, 0.09, 0.14), smoothstep(-1.0, 1.0, q.y)); }`,
    thumb: 'radial-gradient(30% 12% at 40% 45%, rgba(170,225,255,.6), transparent 70%), radial-gradient(18% 8% at 62% 55%, rgba(170,225,255,.4), transparent 70%), linear-gradient(0deg, #00080f, #00161f)',
  },
};
export const PARTICLE_IDS = Object.keys(PARTICLE_PRESETS);

/* ============================== engine ============================== */
function compile(gl, type, src) {
  const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(sh); gl.deleteShader(sh); throw new Error('particle shader: ' + log); }
  return sh;
}
function program(gl, vs, fs, varyings) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  if (varyings) gl.transformFeedbackVaryings(p, varyings, gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('particle link: ' + gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
  return { p, u };
}
const hex3 = (hex) => { const m = /^#?([\da-f]{6})$/i.exec(hex || '') || [0, 'ffffff']; const v = parseInt(m[1], 16); return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; };
const STEP = 1 / 30;

export class ParticleField {
  /** @param canvas render target (width/height = resolution) @param opts {preset, accent, density, preserve} */
  constructor(canvas, opts = {}) {
    this.cv = canvas; this.density = opts.density ?? 1; this.acc = hex3(opts.accent);
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: !!opts.preserve, powerPreference: 'high-performance' });
    this.gl = gl; this.ok = !!gl;
    if (!gl) return;
    this.hdr = !!gl.getExtension('EXT_color_buffer_float');
    this.tf = gl.createTransformFeedback();
    this.setPreset(opts.preset || 'koi');
  }
  setAccent(hex) { this.acc = hex3(hex); }
  /** Compile the preset's programs, (re)allocate state and pre-roll the simulation so frame 1 is full. */
  setPreset(id, warm) {
    const gl = this.gl; if (!gl) return;
    const P = PARTICLE_PRESETS[id] || PARTICLE_PRESETS.koi;
    this.id = PARTICLE_PRESETS[id] ? id : 'koi'; this.P = P;
    try {
      for (const pr of [this.upd, this.rnd, this.comp]) pr?.p && gl.deleteProgram(pr.p);
      const defs = `const float FOCUS = ${P.focus.toFixed(3)}; const float DOF = ${P.dof.toFixed(3)}; const float STREAK = ${P.streak.toFixed(3)};\n`;
      this.upd = program(gl, UPD_HEAD + LIB + P.common + P.sim + UPD_MAIN, UPD_FRAG, ['oP', 'oV']);
      this.rnd = program(gl, RND_HEAD + LIB + defs + P.common + P.look + RND_MAIN, RND_FRAG);
      this.comp = program(gl, VERT_FS, fragComp(P.bg, this.hdr));
      this.ok = true;
    } catch (e) { console.warn(e); this.ok = false; return; }
    this._alloc(Math.max(1000, Math.round(P.count * this.density)));
    this.simT = 10; this.gen = 0; this.lastT = null;
    this._step(0, true);
    const w = warm ?? P.warm ?? 3, h = 1 / 15;
    for (let t = 0; t < w; t += h) this._step(h);
  }
  _alloc(n) {
    const gl = this.gl;
    this._free();
    this.n = n; this.cur = 0; this.buf = []; this.vUpd = []; this.vRnd = [];
    for (let k = 0; k < 2; k++) {
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, n * 32, gl.DYNAMIC_COPY);
      this.buf.push(b);
      for (const inst of [0, 1]) {
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
        if (inst) { gl.vertexAttribDivisor(0, 1); gl.vertexAttribDivisor(1, 1); this.vRnd.push(vao); } else this.vUpd.push(vao);
      }
    }
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
    this.vEmpty ||= gl.createVertexArray();
  }
  _free() {
    const gl = this.gl; if (!gl || !this.buf) return;
    this.buf.forEach((b) => gl.deleteBuffer(b)); [...this.vUpd, ...this.vRnd].forEach((v) => gl.deleteVertexArray(v));
    this.buf = null;
  }
  /** One integration step of the whole system (transform feedback, ping-pong). */
  _step(dt, init = false) {
    const gl = this.gl, { p, u } = this.upd;
    gl.useProgram(p);
    gl.uniform1f(u.uT, this.simT); gl.uniform1f(u.uDt, dt); gl.uniform1f(u.uG, this.gen); gl.uniform1i(u.uInit, init ? 1 : 0); gl.uniform3fv(u.uAcc, this.acc);
    gl.bindVertexArray(this.vUpd[this.cur]);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.tf);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, this.buf[1 - this.cur]);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, this.n); gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    gl.bindVertexArray(null);
    this.cur = 1 - this.cur; this.simT += dt; this.gen = (this.gen + 1) % 4096;
  }
  _target(w, h) {
    const gl = this.gl;
    if (this.fb && this.fbW === w && this.fbH === h) return true;
    this.fb && gl.deleteFramebuffer(this.fb); this.tex && gl.deleteTexture(this.tex);
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) { this.hdr = false; try { gl.deleteProgram(this.comp.p); this.comp = program(gl, VERT_FS, fragComp(this.P.bg, false)); } catch (e) { console.warn(e); } }
    this.fbW = w; this.fbH = h;
    return ok;
  }
  /** Advance the simulation to wall-clock time t (fixed 1/30 s steps, max 3 per call) and draw. */
  render(t) {
    const gl = this.gl; if (!gl || !this.ok) return;
    if (this.lastT == null) this.lastT = t;
    this.acc_t = Math.min((this.acc_t || 0) + Math.max(0, t - this.lastT), STEP * 3); this.lastT = t;
    while (this.acc_t >= STEP * 0.999) { this._step(STEP); this.acc_t -= STEP; }
    this.draw();
  }
  draw() {
    const gl = this.gl; if (!gl || !this.ok) return;
    const w = this.cv.width, h = this.cv.height, asp = w / h;
    const pts = () => {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      const { p, u } = this.rnd; gl.useProgram(p);
      gl.uniform1f(u.uT, this.simT); gl.uniform1f(u.uAsp, asp); gl.uniform1f(u.uPx, h / 540); gl.uniform1f(u.uGain, 1 / this.density);
      gl.uniform2f(u.uRes, w, h); gl.uniform3fv(u.uAcc, this.acc);
      gl.bindVertexArray(this.vRnd[this.cur]);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n);
      gl.disable(gl.BLEND);
    };
    const comp = () => {
      const { p, u } = this.comp; gl.useProgram(p);
      gl.uniform1f(u.uT, this.simT); gl.uniform1f(u.uAsp, asp); gl.uniform3fv(u.uAcc, this.acc);
      if (this.hdr) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(u.uAccum, 0); }
      gl.bindVertexArray(this.vEmpty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    if (this.hdr && this._target(w, h)) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      pts();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
      comp();
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
      comp(); pts();
    }
    gl.bindVertexArray(null);
  }
  destroy() {
    const gl = this.gl; if (!gl) return;
    for (const pr of [this.upd, this.rnd, this.comp]) pr?.p && gl.deleteProgram(pr.p);
    this._free(); this.fb && gl.deleteFramebuffer(this.fb); this.tex && gl.deleteTexture(this.tex);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    this.gl = null; this.ok = false;
  }
}

/* Thumbnails: one shared small context runs each simulation briefly and caches a real frame. */
const thumbs = {};
let thumbField = null;
export function particleThumb(id, accent = '#ffffff') {
  const key = id + accent;
  if (thumbs[key]) return thumbs[key];
  const P = PARTICLE_PRESETS[id]; if (!P) return '';
  try {
    if (!thumbField) { const c = document.createElement('canvas'); c.width = 384; c.height = 216; thumbField = new ParticleField(c, { preset: id, accent, density: 0.4, preserve: true }); }
    if (!thumbField.gl) return (thumbs[key] = P.thumb);
    thumbField.setAccent(accent); if (thumbField.id !== id) thumbField.setPreset(id);
    if (!thumbField.ok) return (thumbs[key] = P.thumb);
    thumbField.draw();
    return (thumbs[key] = `url(${thumbField.cv.toDataURL('image/jpeg', 0.85)})`);
  } catch (e) { console.warn(e); return (thumbs[key] = P.thumb); }
}
