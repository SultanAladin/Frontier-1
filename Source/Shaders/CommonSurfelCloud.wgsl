/*====================================================================================================================================
                                                        COMMONSURFELCLOUD.WGSL
====================================================================================================================================*/
// Adaptive-LOD 3D Surfel SH1 Cloud Evaluator over a Camera-Centred Toroidal Clipmap + Oriented Surfel Disc Visualizer.
// Pure 3D Surfel GI — zero Radiance Cascades, zero SDFGI.
//
// LOD selection ("Nanite for surfels"): level L is used where the Chebyshev distance to the LOD centre lies inside
// level L's window radius R_L = (D/2 - 1) * c_L * LodScale, with a smooth cross-fade into level L+1 over the outer
// `LodParams.x` fraction of the window. Surfel spacing therefore tracks distance (≈ d / 30): closer = subdivided.
//
// sSurfelGrid layout (u32 words):
//   [0 .. CLIP_LEVELS * CLIP_CELLS * 2)  : toroidal clipmap headers (absolute pool offset, count), slot = world cell mod D
//   [VehGridDims[k].w ..)                : vehicle local-space grid headers for vehicle LOD k
//   [pools ..]                           : immutable per-level surfel index pools (static + vehicle template)
//
// sSurfelGeometry layout (4 x vec4f = 64 bytes per surfel):
//   [0] : (Position.xyz, SupportRadius)          — vehicles: template local space
//   [1] : (Normal.xyz, Roughness)
//   [2] : (DiffuseReflectance.rgb, Meta = MatSlot | Instance << 16)
//   [3] : (ParentIndex bits, Level | Finest << 8 | Vehicle << 9 bits, NominalSpacing, 0)
//
// sSurfelIrradianceRead layout (4 x vec4f = 64 bytes per surfel):
//   [0] : (Indirect_L0.rgb,  AccumulatedSampleCount)   — 0 samples = never integrated (skipped by the gather)
//   [1] : (Indirect_L1x.rgb, OutgoingTotalRadiosity_R)
//   [2] : (Indirect_L1y.rgb, OutgoingTotalRadiosity_G)
//   [3] : (Indirect_L1z.rgb, OutgoingTotalRadiosity_B)  — vehicle SH1 directions live in vehicle object space

@group(0) @binding(4) var<storage, read> sSurfelGeometry : array<vec4f>;
@group(0) @binding(5) var<storage, read> sSurfelGrid : array<u32>;
@group(0) @binding(6) var<storage, read> sSurfelIrradianceRead : array<vec4f>;

const SURFEL_MAX_CELL_ENTRIES : u32 = 1024u;
const SURFEL_GATHER_INFLATE   : f32 = 1.10;
const SURFEL_FALLBACK_COVERAGE: f32 = 0.65;

struct SurfelGatherResult {
  irradiance     : vec3f,   // Pure Multi-Bounce Indirect Directional Irradiance (Bounce >= 1)
  totalRadiosity : vec3f,   // Pre-integrated Shadowed Direct + Multi-Bounce Outgoing Radiance (for secondary rays!)
  coverage       : f32,
  activeCount    : u32,
  discVisColor   : vec3f,
  lodLevel       : f32,     // Continuous LOD level actually used (level + cross-fade)
  discRing       : f32,     // Outline factor of the closest surfel disc (LOD visualizer)
};

struct SurfelAccum {
  irr         : vec3f,
  tot         : vec3f,
  w           : f32,
  hits        : u32,
  bestDiscD   : f32,
  bestDiscCol : vec3f,
  bestRing    : f32,
};

fn ReconstructGeomericsSh1Channel(l0: f32, l1: vec3f, n: vec3f) -> f32 {
  if (l0 <= 1e-6) {
    return 0.0;
  }
  let r1Len = length(l1);
  if (r1Len <= 1e-6) {
    return l0;
  }
  let r1Dir = l1 / r1Len;
  let q = 0.5 * (1.0 + dot(r1Dir, n));
  let ratio = clamp(r1Len / l0, 0.0, 0.985);
  let p = 1.0 + 2.0 * ratio;
  let a = (1.0 - ratio) / (1.0 + ratio);
  return l0 * (a + (1.0 - a) * (p + 1.0) * pow(clamp(q, 0.0, 1.0), p));
}

fn ReconstructSurfelDirectionalIrradiance(l0: vec3f, l1x: vec3f, l1y: vec3f, l1z: vec3f, n: vec3f) -> vec3f {
  let rx = vec3f(l1x.x, l1y.x, l1z.x);
  let rg = vec3f(l1x.y, l1y.y, l1z.y);
  let rb = vec3f(l1x.z, l1y.z, l1z.z);
  return vec3f(
    ReconstructGeomericsSh1Channel(l0.x, rx, n),
    ReconstructGeomericsSh1Channel(l0.y, rg, n),
    ReconstructGeomericsSh1Channel(l0.z, rb, n)
  );
}

fn SurfelPaletteColor(id: u32) -> vec3f {
  let h = fract(f32(PcgHash(id)) * (1.0 / 4294967296.0));
  let r = abs(h * 6.0 - 3.0) - 1.0;
  let g = 2.0 - abs(h * 6.0 - 2.0);
  let b = 2.0 - abs(h * 6.0 - 4.0);
  return clamp(vec3f(r, g, b), vec3f(0.18), vec3f(1.0));
}

fn SurfelLodPalette(levelF: f32) -> vec3f {
  let pal = array<vec3f, 6>(
    vec3f(1.00, 0.28, 0.22),   // L0 — red    (0.25 m, subdivided near field)
    vec3f(1.00, 0.70, 0.18),   // L1 — amber  (0.50 m)
    vec3f(0.42, 0.92, 0.30),   // L2 — green  (1 m)
    vec3f(0.20, 0.78, 0.95),   // L3 — cyan   (2 m)
    vec3f(0.36, 0.42, 1.00),   // L4 — blue   (4 m)
    vec3f(0.80, 0.40, 1.00)    // L5 — violet (8 m)
  );
  let l0 = u32(clamp(floor(levelF), 0.0, 5.0));
  let l1 = min(l0 + 1u, 5u);
  return mix(pal[l0], pal[l1], fract(levelF));
}

/*------------------------------------------------------------------------------------------------------------------------------------
  LOD SELECTION & TOROIDAL CLIPMAP ADDRESSING
------------------------------------------------------------------------------------------------------------------------------------*/
fn SurfelLodLevelRadius(level: u32) -> vec3f {
  let c = uFrame.ClipLevel[level].w;
  return (vec3f(f32(CLIP_NX), f32(CLIP_NY), f32(CLIP_NZ)) * 0.5 - vec3f(1.0)) * c * max(0.05, uFrame.LodCenter.w);
}

// Returns (level, crossFadeToNextLevel)
fn SelectSurfelLod(q: vec3f) -> vec2f {
  let d = abs(q - uFrame.LodCenter.xyz);
  let band = clamp(uFrame.LodParams.x, 0.02, 0.60);
  for (var L = 0u; L < CLIP_LEVELS; L += 1u) {
    let R = SurfelLodLevelRadius(L);
    let u = max(d.x / R.x, max(d.y / R.y, d.z / R.z));
    if (u < 1.0) {
      var t : f32 = 0.0;
      if (L + 1u < CLIP_LEVELS) {
        t = smoothstep(1.0 - band, 1.0, u);
      }
      return vec2f(f32(L), t);
    }
  }
  return vec2f(f32(CLIP_LEVELS - 1u), 0.0);
}

// (absolute pool word offset, count) of the toroidal clipmap cell containing q at `level`, or (0, 0) outside the window
fn ClipmapCellRange(level: u32, q: vec3f) -> vec2u {
  let lv = uFrame.ClipLevel[level];
  let wc = vec3i(floor(q / lv.w));
  let rel = wc - vec3i(round(lv.xyz));
  let dims = vec3i(CLIP_NX, CLIP_NY, CLIP_NZ);
  if (any(rel < vec3i(0)) || any(rel >= dims)) {
    return vec2u(0u, 0u);
  }
  let m = ((wc % dims) + dims) % dims;
  let slot = level * CLIP_CELLS + u32((m.z * CLIP_NY + m.y) * CLIP_NX + m.x);
  return vec2u(sSurfelGrid[slot * 2u], sSurfelGrid[slot * 2u + 1u]);
}

fn VehicleCellRange(level: u32, pl: vec3f) -> vec2u {
  let mn = uFrame.VehGridMin[level];
  let dm = uFrame.VehGridDims[level];
  let dims = vec3i(round(dm.xyz));
  let rel = vec3i(floor((pl - mn.xyz) / mn.w));
  if (any(rel < vec3i(0)) || any(rel >= dims)) {
    return vec2u(0u, 0u);
  }
  let idx = u32((rel.z * dims.y + rel.y) * dims.x + rel.x);
  let base = u32(dm.w + 0.5);
  return vec2u(sSurfelGrid[base + idx * 2u], sSurfelGrid[base + idx * 2u + 1u]);
}

/*------------------------------------------------------------------------------------------------------------------------------------
  KERNEL ACCUMULATION
------------------------------------------------------------------------------------------------------------------------------------*/
fn AccumulateSurfelRange(
  range          : vec2u,
  indexBase      : u32,
  p              : vec3f,
  shadingN       : vec3f,
  geomN          : vec3f,
  levelScale     : f32,
  computeDiscVis : bool,
  acc            : ptr<function, SurfelAccum>
) {
  let start = range.x;
  let count = min(range.y, SURFEL_MAX_CELL_ENTRIES);
  if (count == 0u || levelScale <= 1e-4) {
    return;
  }

  for (var i = 0u; i < count; i += 1u) {
    let sIdx = indexBase + sSurfelGrid[start + i];
    let gBase = sIdx * SURFEL_GEOM_VEC4;
    let g0 = sSurfelGeometry[gBase + 0u];
    let g1 = sSurfelGeometry[gBase + 1u];

    let sPos = g0.xyz;
    let rawRad = g0.w;
    let sRad = rawRad * SURFEL_GATHER_INFLATE;
    let sNorm = g1.xyz;

    let delta = p - sPos;
    let distSq = dot(delta, delta);
    if (distSq >= sRad * sRad) {
      continue;
    }

    // Smooth backface rejection without hard seams across 45-degree car bevels or curved coves
    let nAlign = dot(geomN, sNorm);
    if (nAlign <= -0.32) {
      continue;
    }

    let dNormalReceiver = dot(delta, geomN);
    let dNormalSurfel   = dot(delta, sNorm);
    if (dNormalSurfel < -0.36 * sRad || dNormalReceiver > 0.38 * sRad) {
      continue;
    }

    let normalDist = max(abs(dNormalReceiver), abs(dNormalSurfel));
    let tangentDistSq = max(0.0, distSq - dNormalSurfel * dNormalSurfel);

    // C2-smooth compactly-supported anisotropic Wendland ellipsoid kernel (exact 0.0 at uEllip == 1.0)
    let normScaled = normalDist * 2.55;
    let uEllipSq = (tangentDistSq + normScaled * normScaled) / max(1e-5, sRad * sRad);
    if (uEllipSq >= 1.0) {
      continue;
    }
    let uEllip = sqrt(uEllipSq);
    let oneMinusU = 1.0 - uEllip;
    let wEllip = (oneMinusU * oneMinusU) * (1.0 + 2.0 * uEllip);
    let wNormal = smoothstep(-0.32, 0.42, nAlign);

    let w = wEllip * wNormal * levelScale;
    if (w <= 1e-5) {
      continue;
    }

    let iBase = sIdx * 4u;
    let row0 = sSurfelIrradianceRead[iBase + 0u];
    // Never-integrated surfels (outside every window since load) carry no radiance yet — skip instead of darkening
    if (row0.w < 0.5) {
      continue;
    }
    let row1 = sSurfelIrradianceRead[iBase + 1u];
    let row2 = sSurfelIrradianceRead[iBase + 2u];
    let row3 = sSurfelIrradianceRead[iBase + 3u];

    let dirIrr = ReconstructSurfelDirectionalIrradiance(row0.xyz, row1.xyz, row2.xyz, row3.xyz, shadingN);
    let totRad = vec3f(row1.w, row2.w, row3.w);

    (*acc).irr  += dirIrr * w;
    (*acc).tot  += totRad * w;
    (*acc).w    += w;
    (*acc).hits += 1u;

    if (computeDiscVis) {
      let tangentDist = sqrt(tangentDistSq);
      let discR = rawRad * 0.52;
      let normMetric = tangentDist / max(0.03, discR) + normalDist * 5.0;
      if (normMetric < (*acc).bestDiscD) {
        (*acc).bestDiscD = normMetric;
        let ring = smoothstep(0.80, 0.94, tangentDist / max(0.03, discR)) * (1.0 - smoothstep(0.95, 1.06, tangentDist / max(0.03, discR)));
        let tint = SurfelPaletteColor(sIdx);
        let radLevel = max(vec3f(0.14), totRad * 1.15 + row0.xyz * 0.38);
        let litDisc = radLevel * mix(vec3f(1.0), tint, 0.48);
        (*acc).bestDiscCol = mix(litDisc, tint * 1.55, ring * 0.88);
        (*acc).bestRing = ring;
      }
    }
  }
}

/*------------------------------------------------------------------------------------------------------------------------------------
  ADAPTIVE-LOD WORLD SURFEL GATHER
------------------------------------------------------------------------------------------------------------------------------------*/
fn EvaluateWorldSurfelGi(
  p              : vec3f,
  shadingN       : vec3f,
  geomN          : vec3f,
  receiverInst   : u32,
  tangentJitter  : vec2f,
  computeDiscVis : bool
) -> SurfelGatherResult {
  // Deterministic query point (zero temporal cell-boundary jumping)
  let _unusedJitter = tangentJitter;
  let queryP = p + geomN * 0.010;
  let sel = SelectSurfelLod(queryP);
  let vehCount = u32(uFrame.LodParams.y + 0.5);

  var acc : SurfelAccum;
  acc.irr = vec3f(0.0);
  acc.tot = vec3f(0.0);
  acc.w = 0.0;
  acc.hits = 0u;
  acc.bestDiscD = 1e9;
  acc.bestDiscCol = vec3f(0.0);
  acc.bestRing = 0.0;
  var lodOut = sel.x + sel.y;

  if (receiverInst >= 1u && receiverInst <= vehCount) {
    // Vehicle receiver: gather this instance's own template chain in object space (zero per-frame re-splatting)
    let inst = LoadInstanceRecord(receiverInst);
    let pl = WorldPointToObject(p, inst);
    let ql = WorldPointToObject(queryP, inst);
    let nl = normalize(WorldDirToObjectUnnorm(shadingN, inst));
    let gl = normalize(WorldDirToObjectUnnorm(geomN, inst));
    let base = uFrame.LodMetaU.z + (receiverInst - 1u) * uFrame.LodMetaU.w;

    let la = min(u32(sel.x), VEH_LOD_LEVELS - 1u);
    let lb = min(la + 1u, VEH_LOD_LEVELS - 1u);
    let t = select(0.0, sel.y, lb != la);
    lodOut = f32(la) + t;

    AccumulateSurfelRange(VehicleCellRange(la, ql), base, pl, nl, gl, 1.0 - t, computeDiscVis, &acc);
    var nextL = la + 1u;
    if (t > 1e-3) {
      AccumulateSurfelRange(VehicleCellRange(lb, ql), base, pl, nl, gl, t, computeDiscVis, &acc);
      nextL = lb + 1u;
    }
    while (nextL < VEH_LOD_LEVELS && acc.w < SURFEL_FALLBACK_COVERAGE) {
      let s = clamp(1.0 - acc.w / SURFEL_FALLBACK_COVERAGE, 0.0, 1.0);
      AccumulateSurfelRange(VehicleCellRange(nextL, ql), base, pl, nl, gl, s, computeDiscVis, &acc);
      nextL += 1u;
    }
  } else {
    // Static receiver: toroidal clipmap level(s) chosen by distance + smooth cross-fade + coarse coverage fallback
    let la = u32(sel.x);
    let t = sel.y;
    AccumulateSurfelRange(ClipmapCellRange(la, queryP), 0u, p, shadingN, geomN, 1.0 - t, computeDiscVis, &acc);
    var nextL = la + 1u;
    if (t > 1e-3 && nextL < CLIP_LEVELS) {
      AccumulateSurfelRange(ClipmapCellRange(nextL, queryP), 0u, p, shadingN, geomN, t, computeDiscVis, &acc);
      nextL += 1u;
    }
    // Objects whose finest LOD is coarser than the selected level (e.g. the 2 m race-circuit lattice) fall through here
    var guard = 0u;
    while (nextL < CLIP_LEVELS && acc.w < SURFEL_FALLBACK_COVERAGE && guard < 3u) {
      let s = clamp(1.0 - acc.w / SURFEL_FALLBACK_COVERAGE, 0.0, 1.0);
      AccumulateSurfelRange(ClipmapCellRange(nextL, queryP), 0u, p, shadingN, geomN, s, computeDiscVis, &acc);
      nextL += 1u;
      guard += 1u;
    }
  }

  var res : SurfelGatherResult;
  let skyRad = EvaluateSkyEnvironment(shadingN);
  let skyFallback = skyRad * PI;
  if (acc.w > 1e-4) {
    let surfIrr = acc.irr / acc.w;
    let surfTot = acc.tot / acc.w;
    let conf = clamp(acc.w / 0.03, 0.0, 1.0);
    res.irradiance     = mix(skyFallback, surfIrr, conf);
    res.totalRadiosity = mix(skyRad, surfTot, conf);
  } else {
    res.irradiance     = skyFallback;
    res.totalRadiosity = skyRad;
  }
  res.coverage     = acc.w;
  res.activeCount  = acc.hits;
  res.discVisColor = select(res.totalRadiosity * 0.45, acc.bestDiscCol, acc.bestDiscD < 1.15);
  res.lodLevel     = lodOut;
  res.discRing     = select(0.0, acc.bestRing, acc.bestDiscD < 1.15);
  return res;
}
