// Shared GLSL snippets used across the level's custom materials.
// Keeping them in one place keeps the look consistent (fog, caustics, noise).

export const NOISE = /* glsl */ `
float hash11(float p){ p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }

float vnoise(vec3 p){
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash12(i.xy + i.z * 37.1);
  float n100 = hash12(i.xy + vec2(1.0, 0.0) + i.z * 37.1);
  float n010 = hash12(i.xy + vec2(0.0, 1.0) + i.z * 37.1);
  float n110 = hash12(i.xy + vec2(1.0, 1.0) + i.z * 37.1);
  float n001 = hash12(i.xy + (i.z + 1.0) * 37.1);
  float n101 = hash12(i.xy + vec2(1.0, 0.0) + (i.z + 1.0) * 37.1);
  float n011 = hash12(i.xy + vec2(0.0, 1.0) + (i.z + 1.0) * 37.1);
  float n111 = hash12(i.xy + vec2(1.0, 1.0) + (i.z + 1.0) * 37.1);
  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
}

float fbm3(vec3 p){
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 4; i++){
    s += a * vnoise(p);
    p *= 2.03; a *= 0.5;
  }
  return s;
}
`;

// Classic animated water caustics (Dave Hoskins style, simplified loop count).
export const CAUSTICS = /* glsl */ `
#define CAUSTIC_TAU 6.28318530718
float causticLayer(vec2 uv, float time){
  vec2 p = mod(uv * CAUSTIC_TAU, CAUSTIC_TAU) - 250.0;
  vec2 i = p;
  float c = 1.0;
  float inten = 0.0045;
  for (int n = 0; n < 4; n++){
    float t = time * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
  }
  c /= 4.0;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 7.0);
}
// Two layers drifting apart -> organic shimmer.
float caustics(vec2 uv, float time){
  return causticLayer(uv, time) * 0.68 + causticLayer(uv * 1.37 + 11.3, time * 0.71) * 0.42;
}
`;

// Distance fog tinted by depth + a little forward scattering.
export const FOG = /* glsl */ `
uniform vec3 uFogColor;
uniform vec3 uFogColorDeep;
uniform float uFogDensity;
vec3 applyFog(vec3 col, float dist, vec3 wpos){
  float f = 1.0 - exp(-dist * uFogDensity);
  float depthT = clamp((wpos.y + 40.0) / 90.0, 0.0, 1.0);
  vec3 fc = mix(uFogColorDeep, uFogColor, depthT);
  return mix(col, fc, clamp(f, 0.0, 1.0));
}
`;

// Shared uniforms object for fog so every material agrees.
export const fogUniforms = {
  uFogColor: { value: null },
  uFogColorDeep: { value: null },
  uFogDensity: { value: 0.0075 },
  uTime: { value: 0 },
};
