// ---------------------------------------------------------------------------
// Shared GLSL chunks. NOTE: every chunk is written against GLSL ES 3.0
// (three.js WebGL2 renderer). They are concatenated before three prepends its
// own prelude, so they must not contain #version.
// ---------------------------------------------------------------------------

export const NOISE = /* glsl */ `
float hash11(float p){ p = fract(p*0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y)*p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz)*p3.zy); }
float hash31(vec3 p3){ p3 = fract(p3*0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y)*p3.z); }

// value noise, quintic fade
float vnoise(vec2 x){
  vec2 i = floor(x), f = fract(x);
  vec2 u = f*f*f*(f*(f*6.0-15.0)+10.0);
  float a = hash21(i), b = hash21(i+vec2(1.,0.));
  float c = hash21(i+vec2(0.,1.)), d = hash21(i+vec2(1.,1.));
  return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
}
float vnoise3(vec3 x){
  vec3 i = floor(x), f = fract(x);
  vec3 u = f*f*f*(f*(f*6.0-15.0)+10.0);
  float n000 = hash31(i), n100 = hash31(i+vec3(1,0,0));
  float n010 = hash31(i+vec3(0,1,0)), n110 = hash31(i+vec3(1,1,0));
  float n001 = hash31(i+vec3(0,0,1)), n101 = hash31(i+vec3(1,0,1));
  float n011 = hash31(i+vec3(0,1,1)), n111 = hash31(i+vec3(1,1,1));
  return mix(mix(mix(n000,n100,u.x), mix(n010,n110,u.x), u.y),
             mix(mix(n001,n101,u.x), mix(n011,n111,u.x), u.y), u.z);
}

float fbm2(vec2 p, int oct){
  float s = 0.0, a = 0.5, n = 0.0;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for(int i=0;i<8;i++){
    if(i>=oct) break;
    s += a*vnoise(p); n += a;
    p = rot*p*2.03 + 17.0;
    a *= 0.5;
  }
  return s/max(n, 1e-4);
}
float fbm3(vec3 p, int oct){
  float s = 0.0, a = 0.5, n = 0.0;
  for(int i=0;i<8;i++){
    if(i>=oct) break;
    s += a*vnoise3(p); n += a;
    p = p*2.02 + 11.7;
    a *= 0.5;
  }
  return s/max(n, 1e-4);
}
// ridged multifractal for flowstone / reef spines
float ridge(vec2 p, int oct){
  float s = 0.0, a = 0.55, n = 0.0;
  for(int i=0;i<8;i++){
    if(i>=oct) break;
    float v = 1.0 - abs(vnoise(p)*2.0 - 1.0);
    s += v*v*a; n += a;
    p = p*2.07 + 5.3; a *= 0.5;
  }
  return s/max(n,1e-4);
}
// cellular: x = F1, y = F2, z = cell id
vec3 worley(vec2 p){
  vec2 ip = floor(p), fp = fract(p);
  float f1 = 8.0, f2 = 8.0, id = 0.0;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 g = vec2(float(i), float(j));
    vec2 o = hash22(ip+g);
    vec2 r = g + o - fp;
    float d = dot(r,r);
    if(d < f1){ f2 = f1; f1 = d; id = hash21(ip+g+3.7); }
    else if(d < f2){ f2 = d; }
  }
  return vec3(sqrt(f1), sqrt(f2), id);
}
`;

export const COLOR = /* glsl */ `
vec3 srgb2lin(vec3 c){ return pow(c, vec3(2.2)); }

// R6 + G6 + B6 packed into 18 bits of a float/int — portable in GLSL3.
float packRGB(vec3 c){
  ivec3 q = ivec3(clamp(c, 0.0, 1.0)*63.0 + 0.5);
  return float(q.r*4096 + q.g*64 + q.b);
}
vec3 unpackRGB(float v){
  int i = int(v + 0.5);
  return vec3(float(i/4096), float((i/64) % 64), float(i % 64))/63.0;
}
`;

// Analytic Henyey-Greenstein-ish fog for a submerged medium.
export const ATMOS = /* glsl */ `
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
float phaseHG(float cosT, float g){
  float g2 = g*g;
  return (1.0 - g2) / (12.566371 * pow(1.0 + g2 - 2.0*g*cosT, 1.5));
}
vec3 applyFog(vec3 col, float dist, vec3 viewDir){
  float f = 1.0 - exp(-dist*uFogDensity - dist*dist*0.000018);
  float phase = phaseHG(dot(viewDir, uSunDir), 0.62);
  vec3 fc = uFogColor + uSunColor*phase*0.10;
  return mix(col, fc, clamp(f, 0.0, 1.0));
}
`;
