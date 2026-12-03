// ============================================================================
// shaders.js — WGSL sources for the Level 2 WebGPU renderer.
// All shaders share a COMMON chunk (hashes/noise + uniform structs) so the
// JS-side packing and the WGSL layouts match exactly.
//
// Global uniform buffer layout (bytes):
//   0   viewProj mat4x4f
//   64  view     mat4x4f
//   128 proj     mat4x4f
//   192 camPos   vec4f  (xyz, w=1)
//   208 camRight vec4f  (xyz, w=aspect)
//   224 camUp    vec4f
//   240 camFwd   vec4f  (xyz, w=tanHalfFov)
//   256 timeP    vec4f  (time, power, emergency, exposure)
//   272 fog      vec4f  (rgb, density)
//   288 fog2     vec4f  (atmoAmount, reentry, spinFactor, 0)
//   304 sunDir   vec4f
//   320 earth    vec4f  (center.xyz, radius)
//   336 grav     vec4f  (shipLocal dir.xyz, magG)
//   352 ambSky   vec4f  (rgb, intensity)
//   368 ambGnd   vec4f  (rgb, 0)
//   384 rollInfo vec4f  (rollDeg, tumbleRateDeg, phaseId, phaseProg)
//   400 screen   vec4f  (width, height, dpr, 0)
//   416 lightCnt vec4f  (count, 0,0,0)
//   432 lightPos array<vec4f,24>   (xyz, 0)
//   816 lightCol array<vec4f,24>   (rgb, radius)
//   => 1200 bytes total
// ============================================================================

export const COMMON = /* wgsl */ `
struct Global {
  viewProj : mat4x4f,
  view : mat4x4f,
  proj : mat4x4f,
  camPos : vec4f,
  camRight : vec4f,
  camUp : vec4f,
  camFwd : vec4f,
  timeP : vec4f,
  fog : vec4f,
  fog2 : vec4f,
  sunDir : vec4f,
  earth : vec4f,
  grav : vec4f,
  ambSky : vec4f,
  ambGnd : vec4f,
  rollInfo : vec4f,
  screen : vec4f,
  lightCnt : vec4f,
  lightPos : array<vec4f, 24>,
  lightCol : array<vec4f, 24>,
};
struct DrawUB { model : mat4x4f, tint : vec4f };
struct PartUB { model : mat4x4f, params : vec4f };
struct FxUB { params : vec4f, dir : vec4f, res : vec4f };

@group(0) @binding(0) var<uniform> G : Global;

fn hash12(p : vec2f) -> f32 {
  return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453123);
}
fn hash13(p : vec3f) -> f32 {
  return fract(sin(dot(p, vec3f(127.1, 311.7, 74.7))) * 43758.5453123);
}
fn vnoise3(p : vec3f) -> f32 {
  let i = floor(p);
  let f = p - i;
  let u = f * f * (3.0 - 2.0 * f);
  let n000 = hash13(i + vec3f(0.0, 0.0, 0.0));
  let n100 = hash13(i + vec3f(1.0, 0.0, 0.0));
  let n010 = hash13(i + vec3f(0.0, 1.0, 0.0));
  let n110 = hash13(i + vec3f(1.0, 1.0, 0.0));
  let n001 = hash13(i + vec3f(0.0, 0.0, 1.0));
  let n101 = hash13(i + vec3f(1.0, 0.0, 1.0));
  let n011 = hash13(i + vec3f(0.0, 1.0, 1.0));
  let n111 = hash13(i + vec3f(1.0, 1.0, 1.0));
  let x00 = mix(n000, n100, u.x);
  let x10 = mix(n010, n110, u.x);
  let x01 = mix(n001, n101, u.x);
  let x11 = mix(n011, n111, u.x);
  let y0 = mix(x00, x10, u.y);
  let y1 = mix(x01, x11, u.y);
  return mix(y0, y1, u.z);
}
fn fbm3(p : vec3f) -> f32 {
  var a = 0.5;
  var s = 0.0;
  var q = p;
  for (var i = 0; i < 4; i = i + 1) {
    s = s + a * vnoise3(q);
    q = q * 2.03 + vec3f(11.3, 7.1, 3.7);
    a = a * 0.5;
  }
  return s;
}
fn vnoise2(p : vec2f) -> f32 {
  let i = floor(p);
  let f = p - i;
  let u = f * f * (3.0 - 2.0 * f);
  let a = hash12(i);
  let b = hash12(i + vec2f(1.0, 0.0));
  let c = hash12(i + vec2f(0.0, 1.0));
  let d = hash12(i + vec2f(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`;

// ---------------------------------------------------------------- mesh ----
// Minimal uniform chunk for post-processing shaders (no camera data needed).
export const FX_COMMON = /* wgsl */ `
struct FxUB { params : vec4f, dir : vec4f, res : vec4f };
`;

export const MESH_VS = /* wgsl */ `
${COMMON}
struct VIn {
  @location(0) pos : vec3f,
  @location(1) nrm : vec3f,
  @location(2) alb : vec4f,
  @location(3) emi : vec4f,
  @location(4) i_m0 : vec4f,
  @location(5) i_m1 : vec4f,
  @location(6) i_m2 : vec4f,
  @location(7) i_m3 : vec4f,
  @location(8) i_alb : vec4f,
  @location(9) i_emis : vec4f,
};
struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) wpos : vec3f,
  @location(1) nrm : vec3f,
  @location(2) alb : vec3f,
  @location(3) emi : vec3f,
  @location(4) fx : f32,
  @location(5) blink : f32,
};
@group(1) @binding(0) var<uniform> D : DrawUB;

@vertex
fn meshVS(v : VIn) -> VOut {
  let im = mat4x4f(v.i_m0, v.i_m1, v.i_m2, v.i_m3);
  let wm = D.model * im;
  var o : VOut;
  let wp = wm * vec4f(v.pos, 1.0);
  o.pos = G.viewProj * wp;
  o.wpos = wp.xyz;
  o.nrm = normalize((wm * vec4f(v.nrm, 0.0)).xyz + vec3f(0.0, 0.0, 0.0));
  o.alb = v.alb.rgb * v.i_alb.rgb;
  o.emi = v.emi.rgb * v.i_emis.rgb;
  o.fx = v.alb.a;
  o.blink = v.i_emis.a;
  return o;
}
`;

export const MESH_FS = /* wgsl */ `
${COMMON}
struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) wpos : vec3f,
  @location(1) nrm : vec3f,
  @location(2) alb : vec3f,
  @location(3) emi : vec3f,
  @location(4) fx : f32,
  @location(5) blink : f32,
};
@fragment
fn meshFS(i : VOut) -> @location(0) vec4f {
  var alb = i.alb;
  let grime = hash13(floor(i.wpos * 1.7));
  alb = alb * (0.90 + 0.20 * grime);

  var emi = i.emi;
  let power = G.timeP.y;
  if (i.fx < -0.5) {
    // reentry-glow hull panel
    let rg = G.fog2.z;
    let fl = 0.55 + 0.45 * sin(G.timeP.x * 11.0 + hash12(i.wpos.xz) * 30.0);
    emi = emi + vec3f(1.35, 0.38, 0.07) * rg * fl * 1.5;
  } else if (i.fx > 0.001) {
    let s = i.fx;
    if (s < 0.18) {
      let f = step(0.35, fract(G.timeP.x * (2.0 + s * 9.0) + s * 17.0));
      emi = emi * f * (0.25 + 0.75 * power);
    } else {
      emi = emi * (0.90 + 0.10 * sin(G.timeP.x * (1.5 + s * 5.0) + s * 40.0)) * (0.30 + 0.70 * power);
    }
  }
  if (i.blink > 0.0) {
    emi = emi * (0.35 + 0.65 * (0.5 + 0.5 * sin(G.timeP.x * i.blink * 6.2831 + hash12(i.wpos.xz) * 6.2831)));
  }

  let N = normalize(i.nrm);
  let V = normalize(G.camPos.xyz - i.wpos);
  var lit = G.ambSky.rgb * G.ambSky.w * (0.5 + 0.5 * N.y)
          + G.ambGnd.rgb * G.ambGnd.w * (0.5 - 0.5 * N.y);
  let nl = u32(G.lightCnt.x);
  for (var li = 0u; li < nl; li = li + 1) {
    let lp = G.lightPos[li].xyz;
    let lc = G.lightCol[li];
    let d = lp - i.wpos;
    let dist2 = dot(d, d);
    let dist = sqrt(dist2) + 1e-4;
    let att = clamp(1.0 - dist / lc.w, 0.0, 1.0);
    let ndl = max(dot(N, d / dist), 0.0);
    lit = lit + lc.rgb * (att * att) * (0.22 + 0.78 * ndl);
  }

  var col = alb * lit + emi;

  let dist = length(G.camPos.xyz - i.wpos);
  let fogF = clamp(1.0 - exp(-G.fog.w * dist), 0.0, 1.0);
  col = mix(col, G.fog.rgb, fogF);

  return vec4f(col, 1.0);
}
`;

export const GLASS_FS = /* wgsl */ `
${COMMON}
struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) wpos : vec3f,
  @location(1) nrm : vec3f,
  @location(2) alb : vec3f,
  @location(3) emi : vec3f,
  @location(4) fx : f32,
  @location(5) blink : f32,
};
@fragment
fn glassFS(i : VOut) -> @location(0) vec4f {
  let N = normalize(i.nrm);
  let V = normalize(G.camPos.xyz - i.wpos);
  let ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  let fres = pow(1.0 - ndv, 3.0);
  let scratch = hash13(floor(i.wpos * 5.0)) * 0.05;
  let emg = G.timeP.z;
  var tint = vec3f(0.50, 0.68, 0.92) * (0.30 + 0.85 * fres) + vec3f(scratch);
  tint = mix(tint, vec3f(1.0, 0.30, 0.18) * (0.35 + fres), emg * 0.55);
  // faint exterior glow through the pane during reentry
  tint += vec3f(1.0, 0.45, 0.15) * G.fog2.z * 0.10 * (0.4 + fres);
  let a = clamp(0.06 + fres * 0.5 + emg * 0.04, 0.0, 0.85);
  return vec4f(tint, a);
}
`;

// ---------------------------------------------------------------- sky ----
export const SKY_VS = /* wgsl */ `
@vertex
fn skyVS(@builtin(vertex_index) vi : u32) -> @builtin(position) vec4f {
  var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  return vec4f(p[vi], 1.0, 1.0);
}
`;

export const SKY_FS = /* wgsl */ `
${COMMON}
fn starLayer(ray : vec3f, scale : f32, thresh : f32, bright : f32) -> vec3f {
  let p = ray * scale;
  let id = floor(p);
  let f = p - id - 0.5;
  let h = hash13(id + vec3f(scale));
  if (h < thresh) { return vec3f(0.0); }
  let tw = 0.65 + 0.35 * sin(G.timeP.x * (2.0 + h * 5.0) + h * 90.0);
  let pt = smoothstep(0.22, 0.0, length(f)) * bright * tw;
  let tint = mix(vec3f(0.75, 0.82, 1.0), vec3f(1.0, 0.85, 0.7), hash13(id * 1.7));
  return tint * pt;
}
@fragment
fn skyFS(@builtin(position) pc : vec4f) -> @location(0) vec4f {
  let ndc = (pc.xy / G.screen.xy) * 2.0 - 1.0;
  let ray = normalize(
    G.camFwd.xyz
    + G.camRight.xyz * ndc.x * G.camRight.w * G.camFwd.w
    + G.camUp.xyz * ndc.y * G.camFwd.w
  );
  var col = vec3f(0.004, 0.006, 0.013);

  // starfield (fades out inside the atmosphere)
  let atmo = G.fog2.x;
  let starFade = 1.0 - atmo * 0.85;
  col = col + starLayer(ray, 26.0, 0.9940, 1.15) * starFade;
  col = col + starLayer(ray, 64.0, 0.9965, 0.75) * starFade;
  col = col + starLayer(ray, 140.0, 0.9980, 0.5) * starFade;

  // nebula
  let neb = fbm3(ray * 2.4 + 11.0);
  col = col + mix(vec3f(0.10, 0.045, 0.16), vec3f(0.02, 0.09, 0.13), neb)
        * smoothstep(0.48, 0.88, neb) * 0.42 * starFade;

  // sun
  let sdot = max(dot(ray, G.sunDir.xyz), 0.0);
  col = col + vec3f(1.0, 0.96, 0.88) * pow(sdot, 1200.0) * 10.0;
  col = col + vec3f(1.0, 0.90, 0.72) * pow(sdot, 48.0) * 0.16;

  // reentry / atmosphere glow toward Earth
  let ed = normalize(G.earth.xyz - G.camPos.xyz);
  let d = dot(ray, ed);
  let re = G.fog2.z;
  let glow = pow(max(d, 0.0), 5.0);
  col = col + mix(vec3f(0.75, 0.28, 0.06), vec3f(1.0, 0.55, 0.18), re) * glow * (0.05 + re * 0.9);
  // plasma streaks
  if (re > 0.04) {
    let ang = atan2(ray.y, ray.x);
    let st = vnoise2(vec2(ang * 26.0, ray.z * 6.0 - G.timeP.x * 22.0));
    col = col + vec3f(1.0, 0.55, 0.2) * smoothstep(0.68, 1.0, st) * re * (0.25 + glow) * 1.4;
  }
  // warm under-haze when the atmosphere is close
  col = col + vec3f(0.5, 0.16, 0.05) * re * 0.10 * clamp(-ray.y * 0.5 + 0.5, 0.0, 1.0);
  return vec4f(col, 1.0);
}
`;

// --------------------------------------------------------------- earth ----
export const EARTH_VS = /* wgsl */ `
${COMMON}
struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) wpos : vec3f,
  @location(1) n : vec3f,
};
@vertex
fn earthVS(@location(0) p : vec3f) -> VOut {
  var o : VOut;
  let w = G.earth.xyz + p * G.earth.w;
  o.pos = G.viewProj * vec4f(w, 1.0);
  o.wpos = w;
  o.n = p;
  return o;
}
`;

export const EARTH_FS = /* wgsl */ `
${COMMON}
struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) wpos : vec3f,
  @location(1) n : vec3f,
};
@fragment
fn earthFS(i : VOut) -> @location(0) vec4f {
  let N = normalize(i.n);
  let V = normalize(G.camPos.xyz - i.wpos);
  let sd = G.sunDir.xyz;
  let sun = dot(N, sd);
  let day = smoothstep(-0.15, 0.30, sun);

  let h = fbm3(N * 2.2 + 3.7);
  let land = smoothstep(0.50, 0.545, h);
  let ocean = vec3f(0.015, 0.075, 0.21);
  let landC = mix(vec3f(0.11, 0.22, 0.09), vec3f(0.34, 0.29, 0.17), smoothstep(0.55, 0.78, h));
  let ice = smoothstep(0.74, 0.88, abs(N.y));
  var base = mix(ocean, landC, land);
  base = mix(base, vec3f(0.82, 0.88, 0.94), ice);

  let cl = fbm3(N * 3.4 + vec3f(G.timeP.x * 0.004, 0.0, G.timeP.x * 0.002) + 17.0);
  let cmask = smoothstep(0.52, 0.74, cl);
  base = mix(base, vec3f(0.92, 0.94, 0.97), cmask * 0.85);

  var col = base * (0.05 + day * 1.3);

  let Hv = normalize(sd + V);
  let spec = pow(max(dot(N, Hv), 0.0), 90.0) * (1.0 - land) * (1.0 - cmask) * day;
  col = col + vec3f(1.0, 0.95, 0.8) * spec * 0.7;

  let night = 1.0 - day;
  let cityGrid = hash13(floor(N * 110.0));
  let city = land * night * smoothstep(0.88, 0.995, cityGrid) * (1.0 - cmask * 0.8);
  col = col + vec3f(1.0, 0.72, 0.32) * city * 0.55;

  let fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  col = col + vec3f(0.22, 0.46, 1.0) * fres * (0.20 + day * 0.95);
  let term = smoothstep(0.28, 0.0, abs(sun));
  col = col + vec3f(1.0, 0.42, 0.12) * fres * term * 0.85;
  return vec4f(col, 1.0);
}
`;

// ----------------------------------------------------------- particles ----
export const PART_VS = /* wgsl */ `
${COMMON}
struct PIn {
  @location(0) corner : vec2f,
  @location(1) p_posSize : vec4f,
  @location(2) p_col : vec4f,
  @location(3) p_vel : vec4f,
  @location(4) p_par : vec4f,
};
struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) uv : vec2f,
  @location(1) col : vec4f,
  @location(2) mode : f32,
};
@group(1) @binding(0) var<uniform> P : PartUB;

@vertex
fn partVS(v : PIn) -> VOut {
  let wp = P.model * vec4f(v.p_posSize.xyz, 1.0);
  let vp = G.view * wp;
  let mode = v.p_par.x;
  let stretch = max(v.p_par.y, 1.0);
  var right = vec2f(1.0, 0.0);
  var up = vec2f(0.0, 1.0);
  if (stretch > 1.02) {
    let vd = (G.view * P.model * vec4f(normalize(v.p_vel.xyz + vec3f(1e-6)), 0.0)).xyz;
    let l = length(vd.xy);
    if (l > 0.0005) {
      let d2 = vd.xy / l;
      up = d2;
      right = vec2f(-d2.y, d2.x);
    }
  }
  let size = v.p_posSize.w;
  let off = right * v.corner.x * size + up * v.corner.y * size * stretch;
  var o : VOut;
  o.pos = G.proj * vec4f(vp.xy + off, vp.z, 1.0);
  o.uv = v.corner * 2.0;
  o.col = v.p_col;
  o.mode = mode;
  return o;
}
`;

const PART_FS_BODY = /* wgsl */ `
  let d = length(i.uv);
  var a = i.col.a;
  var shape : f32;
  if (i.mode > 0.5 && i.mode < 1.5) {
    // smoke puff
    let ang = atan2(i.uv.y, i.uv.x);
    let wob = 0.86 + 0.14 * sin(ang * 5.0 + i.col.r * 60.0);
    shape = smoothstep(1.0, 0.1, d * wob);
    a = a * 0.85;
  } else if (i.mode > 1.5 && i.mode < 2.5) {
    // shockwave ring
    shape = smoothstep(0.20, 0.0, abs(d - 0.76));
  } else {
    // glow / streak
    shape = pow(smoothstep(1.0, 0.0, d), 1.7);
  }
  a = a * shape;
`;

export const PART_FS_ADD = /* wgsl */ `
${COMMON}
struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) uv : vec2f,
  @location(1) col : vec4f,
  @location(2) mode : f32,
};
@fragment
fn partAddFS(i : VOut) -> @location(0) vec4f {
  ${PART_FS_BODY}
  if (a < 0.004) { discard; }
  return vec4f(i.col.rgb * a, a);
}
`;

export const PART_FS_ALPHA = /* wgsl */ `
${COMMON}
struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) uv : vec2f,
  @location(1) col : vec4f,
  @location(2) mode : f32,
};
@fragment
fn partAlphaFS(i : VOut) -> @location(0) vec4f {
  ${PART_FS_BODY}
  if (a < 0.004) { discard; }
  return vec4f(i.col.rgb, a);
}
`;

// --------------------------------------------------------------- bloom ----
export const FS_VS = /* wgsl */ `
@vertex
fn fsVS(@builtin(vertex_index) vi : u32) -> @builtin(position) vec4f {
  var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  return vec4f(p[vi], 0.0, 1.0);
}
`;

export const BRIGHT_FS = /* wgsl */ `
${FX_COMMON}
@group(1) @binding(0) var tScene : texture_2d<f32>;
@group(1) @binding(1) var smp : sampler;
@group(0) @binding(0) var<uniform> F : FxUB;
@fragment
fn brightFS(@builtin(position) pc : vec4f) -> @location(0) vec4f {
  let uv = pc.xy / F.res.xy;
  let c = textureSample(tScene, smp, uv).rgb;
  let l = max(max(c.r, c.g), c.b);
  let b = clamp((l - F.params.x) / max(F.params.y, 1e-4), 0.0, 1.0);
  return vec4f(c * b * b, 1.0);
}
`;

export const BLUR_FS = /* wgsl */ `
${FX_COMMON}
@group(1) @binding(0) var tIn : texture_2d<f32>;
@group(1) @binding(1) var smp : sampler;
@group(0) @binding(0) var<uniform> F : FxUB;
@fragment
fn blurFS(@builtin(position) pc : vec4f) -> @location(0) vec4f {
  let uv = pc.xy / F.res.xy;
  let w0 = 0.227027;
  let w1 = 0.1945946;
  let w2 = 0.1216216;
  let w3 = 0.054054;
  let w4 = 0.016216;
  var sum = textureSample(tIn, smp, uv).rgb * w0;
  let o1 = F.dir.xy;
  let o2 = F.dir.xy * 2.0;
  let o3 = F.dir.xy * 3.0;
  let o4 = F.dir.xy * 4.0;
  sum = sum + (textureSample(tIn, smp, uv + o1).rgb + textureSample(tIn, smp, uv - o1).rgb) * w1;
  sum = sum + (textureSample(tIn, smp, uv + o2).rgb + textureSample(tIn, smp, uv - o2).rgb) * w2;
  sum = sum + (textureSample(tIn, smp, uv + o3).rgb + textureSample(tIn, smp, uv - o3).rgb) * w3;
  sum = sum + (textureSample(tIn, smp, uv + o4).rgb + textureSample(tIn, smp, uv - o4).rgb) * w4;
  return vec4f(sum, 1.0);
}
`;

export const COMPOSITE_FS = /* wgsl */ `
${FX_COMMON}
fn c_hash12(p : vec2f) -> f32 {
  return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453123);
}
@group(1) @binding(0) var tScene : texture_2d<f32>;
@group(1) @binding(1) var smp : sampler;
@group(1) @binding(2) var tBloomA : texture_2d<f32>;
@group(1) @binding(3) var tBloomB : texture_2d<f32>;
@group(0) @binding(0) var<uniform> F : FxUB;
@fragment
fn compFS(@builtin(position) pc : vec4f) -> @location(0) vec4f {
  let uv = pc.xy / F.res.xy;
  var scene = textureSample(tScene, smp, uv).rgb;
  let bA = textureSample(tBloomA, smp, uv).rgb;
  let bB = textureSample(tBloomB, smp, uv).rgb;
  var col = scene + (bA * 0.85 + bB * 0.65) * F.params.z;
  col = col * F.params.w; // exposure
  // ACES-ish filmic tonemap
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  // vignette
  let q = uv - 0.5;
  col = col * (1.0 - dot(q, q) * 0.62);
  // grain
  let g = c_hash12(pc.xy + vec2f(F.res.x * 0.37, F.res.y * 0.71) + vec2f(F.dir.x * 60.0));
  col = col + (g - 0.5) * 0.014;
  col = clamp(col, vec3f(0.0), vec3f(1.0));
  return vec4f(pow(col, vec3f(1.0 / 2.2)), 1.0);
}
`;