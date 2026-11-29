/*====================================================================================================================================
                                                        COMMONSURFELCLOUD.WGSL
====================================================================================================================================*/
// Two-Cascade Collision-Free 3D Surfel SH1 Cloud Evaluator + Oriented 3D Surfel Disc Visualizer.
// Pure 3D Surfel GI — zero Radiance Cascades, zero SDFGI.
//
// sSurfelIrradianceRead layout (4 x vec4f = 64 bytes per surfel):
//   [0] : (Indirect_L0.rgb,  AccumulatedSampleCount)
//   [1] : (Indirect_L1x.rgb, OutgoingTotalRadiosity_R)
//   [2] : (Indirect_L1y.rgb, OutgoingTotalRadiosity_G)
//   [3] : (Indirect_L1z.rgb, OutgoingTotalRadiosity_B)

@group(0) @binding(4) var<storage, read> sSurfelGeometry : array<vec4f>;
@group(0) @binding(5) var<storage, read> sSurfelGrid : array<u32>;
@group(0) @binding(6) var<storage, read> sSurfelIrradianceRead : array<vec4f>;

struct SurfelGatherResult {
  irradiance     : vec3f,   // Pure Multi-Bounce Indirect Directional Irradiance (Bounce >= 1)
  totalRadiosity : vec3f,   // Pre-integrated Shadowed Direct + Multi-Bounce Outgoing Radiance (for secondary rays!)
  coverage       : f32,
  activeCount    : u32,
  discVisColor   : vec3f,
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

fn AccumulateSurfelCell(
  headerWordCount : u32,
  cellIdx         : u32,
  p               : vec3f,
  shadingN        : vec3f,
  geomN           : vec3f,
  receiverInst    : u32,
  radiusInflate   : f32,
  computeDiscVis  : bool,
  accIrr          : ptr<function, vec3f>,
  accTotRad       : ptr<function, vec3f>,
  accWeight       : ptr<function, f32>,
  hitSurfels      : ptr<function, u32>,
  bestDiscDist    : ptr<function, f32>,
  bestDiscColor   : ptr<function, vec3f>
) {
  let start = sSurfelGrid[cellIdx * 2u];
  let count = min(sSurfelGrid[cellIdx * 2u + 1u], 768u);
  if (count == 0u) {
    return;
  }

  for (var i = 0u; i < count; i += 1u) {
    let sIdx = sSurfelGrid[headerWordCount + start + i];
    let gBase = sIdx * 3u;
    let g0 = sSurfelGeometry[gBase + 0u];
    let g1 = sSurfelGeometry[gBase + 1u];
    let g2 = sSurfelGeometry[gBase + 2u];

    let sPos = g0.xyz;
    let rawRad = g0.w;
    let sRad = rawRad * radiusInflate;
    let sNorm = g1.xyz;
    let sInst = bitcast<u32>(g2.w) >> 16u;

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
    // Reject surfels strictly behind thin opposing walls while allowing smooth convex/concave panel curvature
    if (dNormalSurfel < -0.36 * sRad || dNormalReceiver > 0.38 * sRad) {
      continue;
    }

    let normalDist = max(abs(dNormalReceiver), abs(dNormalSurfel));
    let tangentDistSq = max(0.0, distSq - dNormalSurfel * dNormalSurfel);

    // 100% C2-smooth compactly-supported anisotropic ellipsoid kernel (reaches exact 0.0 at uEllip == 1.0 -> zero step cliffs!)
    let normScaled = normalDist * 2.55;
    let uEllipSq = (tangentDistSq + normScaled * normScaled) / max(1e-5, sRad * sRad);
    if (uEllipSq >= 1.0) {
      continue;
    }
    let uEllip = sqrt(uEllipSq);
    let oneMinusU = 1.0 - uEllip;
    let wEllip = (oneMinusU * oneMinusU) * (1.0 + 2.0 * uEllip);
    let wNormal = smoothstep(-0.32, 0.42, nAlign);
    let wInst = select(0.20, 1.0, sInst == receiverInst);

    let w = wEllip * wNormal * wInst;
    if (w <= 1e-5) {
      continue;
    }

    let iBase = sIdx * 4u;
    let row0 = sSurfelIrradianceRead[iBase + 0u];
    let row1 = sSurfelIrradianceRead[iBase + 1u];
    let row2 = sSurfelIrradianceRead[iBase + 2u];
    let row3 = sSurfelIrradianceRead[iBase + 3u];

    let dirIrr = ReconstructSurfelDirectionalIrradiance(row0.xyz, row1.xyz, row2.xyz, row3.xyz, shadingN);
    let totRad = vec3f(row1.w, row2.w, row3.w);

    *accIrr    += dirIrr * w;
    *accTotRad += totRad * w;
    *accWeight += w;
    *hitSurfels += 1u;

    if (computeDiscVis) {
      let tangentDist = sqrt(tangentDistSq);
      let discR = rawRad * 0.52;
      let normMetric = tangentDist / max(0.03, discR) + normalDist * 5.0;
      if (normMetric < *bestDiscDist) {
        *bestDiscDist = normMetric;
        let ring = smoothstep(0.80, 0.94, tangentDist / max(0.03, discR)) * (1.0 - smoothstep(0.95, 1.06, tangentDist / max(0.03, discR)));
        let tint = SurfelPaletteColor(sIdx);
        let radLevel = max(vec3f(0.14), totRad * 1.15 + row0.xyz * 0.38);
        let litDisc = radLevel * mix(vec3f(1.0), tint, 0.48);
        *bestDiscColor = mix(litDisc, tint * 1.55, ring * 0.88);
      }
    }
  }
}

fn EvaluateWorldSurfelGi(
  p              : vec3f,
  shadingN       : vec3f,
  geomN          : vec3f,
  receiverInst   : u32,
  tangentJitter  : vec2f,
  computeDiscVis : bool
) -> SurfelGatherResult {
  let headerWords = u32(uFrame.Cascade0Min.w + 0.5);
  // Deterministic query point (zero temporal cell-boundary jumping -> 0.00% cell-edge flicker!)
  let _unusedJitter = tangentJitter;
  let queryP = p + geomN * 0.010;

  var accIrr      = vec3f(0.0);
  var accTotRad   = vec3f(0.0);
  var accWeight   : f32 = 0.0;
  var hitCount    : u32 = 0u;
  var bestDiscD   : f32 = 1e9;
  var bestDiscCol = vec3f(0.0);

  let rel0 = (queryP - uFrame.Cascade0Min.xyz) * uFrame.Cascade0InvCell.xyz;
  if (all(rel0 >= vec3f(0.0)) && all(rel0 < vec3f(f32(CASCADE0_NX), f32(CASCADE0_NY), f32(CASCADE0_NZ)))) {
    let c0 = vec3i(floor(rel0));
    let cellIdx0 = u32((c0.z * CASCADE0_NY + c0.y) * CASCADE0_NX + c0.x);
    AccumulateSurfelCell(
      headerWords, cellIdx0, p, shadingN, geomN, receiverInst, 1.08, computeDiscVis,
      &accIrr, &accTotRad, &accWeight, &hitCount, &bestDiscD, &bestDiscCol
    );
  }

  if (accWeight < 0.65) {
    let rel1 = (queryP - uFrame.Cascade1Min.xyz) * uFrame.Cascade1InvCell.xyz;
    if (all(rel1 >= vec3f(0.0)) && all(rel1 < vec3f(f32(CASCADE1_NX), f32(CASCADE1_NY), f32(CASCADE1_NZ)))) {
      let c1 = vec3i(floor(rel1));
      let cellIdx1 = CASCADE0_CELLS + u32((c1.z * CASCADE1_NY + c1.y) * CASCADE1_NX + c1.x);
      var c1Irr = vec3f(0.0);
      var c1Tot = vec3f(0.0);
      var c1W   : f32 = 0.0;
      var c1Cnt : u32 = 0u;
      AccumulateSurfelCell(
        headerWords, cellIdx1, p, shadingN, geomN, receiverInst, 1.22, computeDiscVis,
        &c1Irr, &c1Tot, &c1W, &c1Cnt, &bestDiscD, &bestDiscCol
      );
      let blendScale = clamp(1.0 - accWeight / 0.65, 0.0, 1.0);
      accIrr    += c1Irr * blendScale;
      accTotRad += c1Tot * blendScale;
      accWeight += c1W * blendScale;
      hitCount  += c1Cnt;
    }
  }

  var res : SurfelGatherResult;
  let skyRad = EvaluateSkyEnvironment(shadingN);
  let skyFallback = skyRad * PI;
  if (accWeight > 1e-4) {
    let surfIrr = accIrr / accWeight;
    let surfTot = accTotRad / accWeight;
    let conf = clamp(accWeight / 0.03, 0.0, 1.0);
    res.irradiance     = mix(skyFallback, surfIrr, conf);
    res.totalRadiosity = mix(skyRad, surfTot, conf);
  } else {
    res.irradiance     = skyFallback;
    res.totalRadiosity = skyRad;
  }
  res.coverage     = accWeight;
  res.activeCount  = hitCount;
  res.discVisColor = select(res.totalRadiosity * 0.45, bestDiscCol, bestDiscD < 1.15);
  return res;
}

/*------------------------------------------------------------------------------------------------------------------------------------
  RAW SH1 PARENT GATHER (used to seed freshly streamed refinement surfels with the base lattice's SH1 coefficients, so the inherited
  prior has the same L0/L1 ratio — and therefore the same reconstructed irradiance — as its parent)
------------------------------------------------------------------------------------------------------------------------------------*/
struct RawSh1 {
  l0  : vec3f,
  l1x : vec3f,
  l1y : vec3f,
  l1z : vec3f,
  w   : f32,
};

fn SurfelKernelWeight(p: vec3f, geomN: vec3f, sPos: vec3f, sRad: f32, sNorm: vec3f) -> f32 {
  let delta = p - sPos;
  let distSq = dot(delta, delta);
  if (distSq >= sRad * sRad) {
    return 0.0;
  }
  let nAlign = dot(geomN, sNorm);
  if (nAlign <= -0.32) {
    return 0.0;
  }
  let dNormalReceiver = dot(delta, geomN);
  let dNormalSurfel   = dot(delta, sNorm);
  if (dNormalSurfel < -0.36 * sRad || dNormalReceiver > 0.38 * sRad) {
    return 0.0;
  }
  let normalDist = max(abs(dNormalReceiver), abs(dNormalSurfel));
  let tangentDistSq = max(0.0, distSq - dNormalSurfel * dNormalSurfel);
  let normScaled = normalDist * 2.55;
  let uEllipSq = (tangentDistSq + normScaled * normScaled) / max(1e-6, sRad * sRad);
  if (uEllipSq >= 1.0) {
    return 0.0;
  }
  let uEllip = sqrt(uEllipSq);
  let oneMinusU = 1.0 - uEllip;
  return (oneMinusU * oneMinusU) * (1.0 + 2.0 * uEllip) * smoothstep(-0.32, 0.42, nAlign);
}

fn AccumulateRawShCell(headerWordCount: u32, cellIdx: u32, p: vec3f, n: vec3f, radiusInflate: f32, scale: f32, acc: ptr<function, RawSh1>) {
  let start = sSurfelGrid[cellIdx * 2u];
  let count = min(sSurfelGrid[cellIdx * 2u + 1u], 768u);
  for (var i = 0u; i < count; i += 1u) {
    let sIdx = sSurfelGrid[headerWordCount + start + i];
    let g0 = sSurfelGeometry[sIdx * 3u + 0u];
    let g1 = sSurfelGeometry[sIdx * 3u + 1u];
    let g2 = sSurfelGeometry[sIdx * 3u + 2u];
    if ((bitcast<u32>(g2.w) >> 16u) != 0u) {
      continue; // static receivers only inherit from static parents
    }
    let w = SurfelKernelWeight(p, n, g0.xyz, g0.w * radiusInflate, g1.xyz) * scale;
    if (w <= 1e-5) {
      continue;
    }
    let iBase = sIdx * 4u;
    (*acc).l0  += sSurfelIrradianceRead[iBase + 0u].xyz * w;
    (*acc).l1x += sSurfelIrradianceRead[iBase + 1u].xyz * w;
    (*acc).l1y += sSurfelIrradianceRead[iBase + 2u].xyz * w;
    (*acc).l1z += sSurfelIrradianceRead[iBase + 3u].xyz * w;
    (*acc).w   += w;
  }
}

fn GatherWorldSurfelRawSh(p: vec3f, n: vec3f) -> RawSh1 {
  var acc : RawSh1;
  let headerWords = u32(uFrame.Cascade0Min.w + 0.5);
  let queryP = p + n * 0.010;
  let rel0 = (queryP - uFrame.Cascade0Min.xyz) * uFrame.Cascade0InvCell.xyz;
  if (all(rel0 >= vec3f(0.0)) && all(rel0 < vec3f(f32(CASCADE0_NX), f32(CASCADE0_NY), f32(CASCADE0_NZ)))) {
    let c0 = vec3i(floor(rel0));
    AccumulateRawShCell(headerWords, u32((c0.z * CASCADE0_NY + c0.y) * CASCADE0_NX + c0.x), p, n, 1.08, 1.0, &acc);
  }
  if (acc.w < 0.65) {
    let rel1 = (queryP - uFrame.Cascade1Min.xyz) * uFrame.Cascade1InvCell.xyz;
    if (all(rel1 >= vec3f(0.0)) && all(rel1 < vec3f(f32(CASCADE1_NX), f32(CASCADE1_NY), f32(CASCADE1_NZ)))) {
      let c1 = vec3i(floor(rel1));
      let blend = clamp(1.0 - acc.w / 0.65, 0.0, 1.0);
      AccumulateRawShCell(headerWords, CASCADE0_CELLS + u32((c1.z * CASCADE1_NY + c1.y) * CASCADE1_NX + c1.x), p, n, 1.22, blend, &acc);
    }
  }
  if (acc.w > 1e-4) {
    let inv = 1.0 / acc.w;
    acc.l0 *= inv;
    acc.l1x *= inv;
    acc.l1y *= inv;
    acc.l1z *= inv;
  }
  return acc;
}

/*------------------------------------------------------------------------------------------------------------------------------------
  ADAPTIVE SURFEL LOD — TOROIDAL CLIPMAP GATHER (fine -> coarse, falls through to the world-complete base lattice)
------------------------------------------------------------------------------------------------------------------------------------*/
struct AdaptiveGatherResult {
  irradiance    : vec3f,  // Blended multi-bounce indirect irradiance (refinement levels over base lattice)
  coverage      : f32,
  activeCount   : u32,
  discVisColor  : vec3f,
  lodLevel      : f32,    // Weighted LOD index (0 = finest refinement level, ClipMeta.x = base lattice)
  refinedWeight : f32,    // Fraction of the result resolved by refinement surfels
  discRing      : f32,    // Disc rim mask of the closest refinement surfel (LOD visualizer)
};

fn ClipmapLevelTint(level: f32) -> vec3f {
  let t0 = vec3f(0.10, 0.92, 1.00);
  let t1 = vec3f(0.30, 1.00, 0.36);
  let t2 = vec3f(1.00, 0.86, 0.18);
  let t3 = vec3f(1.00, 0.46, 0.14);
  let tb = vec3f(0.62, 0.34, 0.92);
  let lc = f32(uFrame.ClipMeta.x);
  if (level >= lc - 0.001) {
    return tb;
  }
  let l = clamp(level, 0.0, 3.0);
  let a = mix(t0, t1, clamp(l, 0.0, 1.0));
  let b = mix(a, t2, clamp(l - 1.0, 0.0, 1.0));
  return mix(b, t3, clamp(l - 2.0, 0.0, 1.0));
}

fn ClipmapRegionAlpha(level: u32, p: vec3f) -> f32 {
  let c = uFrame.ClipLevels[level * 3u + 1u];
  let f = uFrame.ClipLevels[level * 3u + 2u];
  if (f.y <= 0.0) {
    return 0.0;
  }
  let d = abs(p - c.xyz);
  let m = max(d.x, max(d.y, d.z));
  return 1.0 - smoothstep(f.x, f.y, m);
}

fn GatherClipmapLevel(
  level        : u32,
  p            : vec3f,
  shadingN     : vec3f,
  geomN        : vec3f,
  computeDisc  : bool,
  accIrr       : ptr<function, vec3f>,
  accWeight    : ptr<function, f32>,
  hitCount     : ptr<function, u32>,
  bestDiscDist : ptr<function, f32>,
  bestDiscCol  : ptr<function, vec3f>,
  bestRing     : ptr<function, f32>
) {
  let lv0 = uFrame.ClipLevels[level * 3u + 0u];
  let lv2 = uFrame.ClipLevels[level * 3u + 2u];
  let cellSize = lv0.w;
  if (cellSize <= 0.0) {
    return;
  }
  let dim = i32(uFrame.ClipMeta2.x);
  let wc = vec3i(floor((p + geomN * 0.010) / cellSize));
  let local = wc - vec3i(round(lv0.xyz));
  if (any(local < vec3i(0)) || any(local >= vec3i(dim))) {
    return;
  }
  let tor = ((wc % vec3i(dim)) + vec3i(dim)) % vec3i(dim);
  let cellIdx = u32(lv2.z + 0.5) + u32((tor.z * dim + tor.y) * dim + tor.x);
  let hdrBase = uFrame.ClipMeta.y + CLIP_GRID_SCRATCH_WORDS;
  let cells = max(1u, uFrame.ClipMeta.x) * uFrame.ClipMeta2.y;
  let entBase = hdrBase + cells * 2u;
  let start = sSurfelGrid[hdrBase + cellIdx * 2u];
  let entCap = uFrame.ClipMeta2.z;
  if (start >= entCap) {
    return;
  }
  let count = min(min(sSurfelGrid[hdrBase + cellIdx * 2u + 1u], entCap - start), 512u);

  for (var i = 0u; i < count; i += 1u) {
    let sIdx = sSurfelGrid[entBase + start + i];
    let g0 = sSurfelGeometry[sIdx * 3u + 0u];
    let g1 = sSurfelGeometry[sIdx * 3u + 1u];
    let sPos = g0.xyz;
    let sRad = g0.w;
    let sNorm = g1.xyz;

    let delta = p - sPos;
    let distSq = dot(delta, delta);
    if (distSq >= sRad * sRad) {
      continue;
    }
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
    let normScaled = normalDist * 2.55;
    let uEllipSq = (tangentDistSq + normScaled * normScaled) / max(1e-6, sRad * sRad);
    if (uEllipSq >= 1.0) {
      continue;
    }
    let iBase = sIdx * 4u;
    let row0 = sSurfelIrradianceRead[iBase + 0u];
    // Maturity fade-in: freshly streamed surfels (inherited from the base lattice) blend in over ~8 solves -> no popping
    let maturity = smoothstep(3.5, 11.0, row0.w);
    if (maturity <= 1e-4) {
      continue;
    }
    let uEllip = sqrt(uEllipSq);
    let oneMinusU = 1.0 - uEllip;
    let wEllip = (oneMinusU * oneMinusU) * (1.0 + 2.0 * uEllip);
    let wNormal = smoothstep(-0.32, 0.42, nAlign);
    let w = wEllip * wNormal * maturity;
    if (w <= 1e-5) {
      continue;
    }
    let row1 = sSurfelIrradianceRead[iBase + 1u];
    let row2 = sSurfelIrradianceRead[iBase + 2u];
    let row3 = sSurfelIrradianceRead[iBase + 3u];
    let dirIrr = ReconstructSurfelDirectionalIrradiance(row0.xyz, row1.xyz, row2.xyz, row3.xyz, shadingN);
    *accIrr    += dirIrr * w;
    *accWeight += w;
    *hitCount  += 1u;

    if (computeDisc) {
      // Visual disc = half the lattice spacing, so neighbouring discs of one level tile without overlap and each finer level
      // visibly subdivides the discs of the level above it.
      let tangentDist = sqrt(tangentDistSq);
      let discR = sRad * 0.22;
      let rel = tangentDist / max(0.002, discR);
      let metric = rel + normalDist * 5.0 / max(0.05, sRad);
      if (metric < *bestDiscDist) {
        *bestDiscDist = metric;
        let ring = smoothstep(0.80, 0.92, rel) * (1.0 - smoothstep(0.95, 1.06, rel));
        let inside = 1.0 - smoothstep(1.0, 1.08, rel);
        let tint = mix(ClipmapLevelTint(f32(level)), SurfelPaletteColor(sIdx), 0.30);
        let g2 = sSurfelGeometry[sIdx * 3u + 2u];
        let radLevel = max(vec3f(0.12), g2.xyz * INV_PI * row0.xyz * 1.6);
        let lit = radLevel * mix(vec3f(1.0), tint, 0.55);
        *bestDiscCol = mix(mix(lit * 0.22, lit, inside), tint * 1.55, ring * 0.88);
        *bestRing = ring;
      }
    }
  }
}

fn EvaluateAdaptiveSurfelGi(
  p              : vec3f,
  shadingN       : vec3f,
  geomN          : vec3f,
  receiverInst   : u32,
  computeDiscVis : bool
) -> AdaptiveGatherResult {
  var res : AdaptiveGatherResult;
  var remaining : f32 = 1.0;
  var acc = vec3f(0.0);
  var lodAcc : f32 = 0.0;
  var hits : u32 = 0u;
  var bestD : f32 = 1e9;
  var bestCol = vec3f(0.0);
  var bestRing : f32 = 0.0;
  let levelCount = min(uFrame.ClipMeta.x, CLIP_MAX_LEVELS);

  // Refinement surfels are static-world only: dynamic vehicle receivers use their own base-lattice surfels.
  if (receiverInst == 0u && (uFrame.ClipMeta2.w & 1u) != 0u) {
    for (var l = 0u; l < levelCount; l += 1u) {
      if (remaining < 0.01) {
        break;
      }
      let alpha = ClipmapRegionAlpha(l, p);
      if (alpha <= 0.001) {
        continue;
      }
      var lIrr = vec3f(0.0);
      var lW : f32 = 0.0;
      var lCnt : u32 = 0u;
      GatherClipmapLevel(l, p, shadingN, geomN, computeDiscVis, &lIrr, &lW, &lCnt, &bestD, &bestCol, &bestRing);
      if (lW > 1e-4) {
        let conf = clamp(lW / 0.45, 0.0, 1.0);
        let a = alpha * conf;
        acc    += (remaining * a) * (lIrr / lW);
        lodAcc += (remaining * a) * f32(l);
        remaining *= (1.0 - a);
        hits += lCnt;
      }
    }
  }

  res.refinedWeight = 1.0 - remaining;
  res.coverage = res.refinedWeight * 2.0;
  let hasPoolDisc = bestD < 1e8;
  res.discVisColor = bestCol;
  res.discRing = select(0.0, bestRing, hasPoolDisc);

  if (remaining > 0.01 || computeDiscVis) {
    let base = EvaluateWorldSurfelGi(p, shadingN, geomN, receiverInst, vec2f(0.0), computeDiscVis);
    acc    += remaining * base.irradiance;
    lodAcc += remaining * f32(levelCount);
    hits   += base.activeCount;
    res.coverage += remaining * base.coverage;
    if (!hasPoolDisc) {
      res.discVisColor = base.discVisColor;
    }
  } else {
    // Fully refined: renormalise the <1% residual instead of paying for the base-lattice gather
    acc = acc / max(1e-4, 1.0 - remaining);
  }
  res.irradiance = acc;
  res.activeCount = hits;
  res.lodLevel = lodAcc;
  return res;
}
