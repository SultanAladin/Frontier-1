/*====================================================================================================================================
                                                     SURFELRADIOSITYINTEGRATE.WGSL
====================================================================================================================================*/
// Adaptive-LOD 3D World Surfel Multi-Bounce Radiosity + Coplanar Diffusion + Variance-Contracting Accumulation (@workgroup_size(64)).
// Expects CommonMathBvh4.wgsl + CommonSurfelCloud.wgsl prepended (@binding(0..6)).
//
// Dispatched over the CPU-built ACTIVE SURFEL LIST only (surfels whose LOD window currently contains them + the coarsest
// level), so cost scales with what the camera can see at the right detail, not with the full multi-level pool.
//
// sSurfelLodState (one buffer to stay within the baseline 8 storage buffers / stage):
//   [0 .. SurfelCount)                  : touch stamp = GlobalTick of last integration (0 = never integrated)
//   [SurfelCount .. SurfelCount + N)    : active surfel index list (N = LodMetaU.x)
//
// Activation lifecycle:
//   never touched  -> seeded from the nearest integrated ancestor in the LOD chain (child inherits parent SH1 + radiosity
//                     as a 6-sample prior), then integrated immediately regardless of the 1/4 stagger -> no pop-in.
//   stale (> 90 ticks since last update, e.g. re-entered the window) -> history clamped to 6 samples so it re-converges fast.
//
// uFrame.Cascade1InvCell.w encoding:
//   >  0.5 : Warmup bounce burst (all active surfels, 8 stratified R2 rays/bounce + coplanar spatial diffusion)
//   < -0.5 : Dynamic scene change (WASD car drive / live luminaire edit — caps sampleCount at 8 for responsive GI!)
//   == 0.0 : Static steady-state (1/4 staggered update, progressive 1/N convergence up to 240 samples)

@group(0) @binding(7) var<storage, read_write> sSurfelIrradianceWrite : array<vec4f>;
@group(0) @binding(8) var<storage, read_write> sSurfelLodState : array<u32>;

const NO_PARENT : u32 = 0xffffffffu;

fn ObjectPointToWorld(pl: vec3f, inst: InstanceData) -> vec3f {
  let s = pl * inst.scale;
  return inst.translation + vec3f(s.x * inst.cosYaw + s.z * inst.sinYaw, s.y, -s.x * inst.sinYaw + s.z * inst.cosYaw);
}

fn CopySurfelThrough(iBase: u32) {
  sSurfelIrradianceWrite[iBase + 0u] = sSurfelIrradianceRead[iBase + 0u];
  sSurfelIrradianceWrite[iBase + 1u] = sSurfelIrradianceRead[iBase + 1u];
  sSurfelIrradianceWrite[iBase + 2u] = sSurfelIrradianceRead[iBase + 2u];
  sSurfelIrradianceWrite[iBase + 3u] = sSurfelIrradianceRead[iBase + 3u];
}

@compute @workgroup_size(64, 1, 1)
fn csMain(@builtin(global_invocation_id) gid: vec3u) {
  let activeIdx = gid.x;
  if (activeIdx >= uFrame.LodMetaU.x) {
    return;
  }
  let surfelIdx = sSurfelLodState[uFrame.TreeAndIesMeta.w + activeIdx];

  let frameIdx = uFrame.ViewportAndFrame.z;
  let modeFlag = uFrame.Cascade1InvCell.w;
  let isWarmup = modeFlag > 0.5;
  let isDynamicChange = modeFlag < -0.5;
  let resetSurfelCloud = isWarmup && (frameIdx == 0u);
  let frozen = (uFrame.LodParams.z > 0.5) && !isWarmup;
  let tick = max(1u, uFrame.LodMetaU.y);
  let iBase = surfelIdx * 4u;

  let lastTouch = sSurfelLodState[surfelIdx];
  let neverTouched = lastTouch == 0u;
  let stale = !neverTouched && (tick - lastTouch) > 90u;

  // Steady-state 1/4th staggered update / frozen bake lock — but freshly activated surfels are always integrated now
  let notMyTurn = !isWarmup && ((surfelIdx & 3u) != (frameIdx & 3u));
  if (!neverTouched && (frozen || (notMyTurn && !stale))) {
    CopySurfelThrough(iBase);
    if (frozen) {
      sSurfelLodState[surfelIdx] = tick;
    }
    return;
  }

  let gBase = surfelIdx * SURFEL_GEOM_VEC4;
  let g0 = sSurfelGeometry[gBase + 0u];
  let g1 = sSurfelGeometry[gBase + 1u];
  let g2 = sSurfelGeometry[gBase + 2u];
  let g3 = sSurfelGeometry[gBase + 3u];

  let diffReflectance = g2.xyz;
  let metaWord = bitcast<u32>(g2.w);
  let matSlot  = metaWord & 0xffffu;
  let sInst    = metaWord >> 16u;
  let lodWord  = bitcast<u32>(g3.y);
  let isVehicle = (lodWord & 0x200u) != 0u;
  let sMat     = LoadMaterial(matSlot);

  // Vehicle surfels are stored once in template-local space: transform on the fly (driving costs zero CPU re-splats)
  var sPos  = g0.xyz;
  var sRad  = g0.w;
  var sNorm = normalize(g1.xyz);
  var inst : InstanceData;
  if (isVehicle) {
    inst  = LoadInstanceRecord(sInst);
    sPos  = ObjectPointToWorld(g0.xyz, inst);
    sNorm = ObjectNormalToWorld(normalize(g1.xyz), inst);
    sRad  = g0.w * inst.scale;
  }

  let stepCounter = select(frameIdx >> 2u, frameIdx, isWarmup);
  let seedBase = PcgHash(surfelIdx * 9781u + 31u);
  let jitter2D = vec2f(HashToUnitFloat(seedBase), HashToUnitFloat(seedBase ^ 0x9e3779b9u));

  let rayOrigin = sPos + sNorm * max(0.008, sRad * 0.030);

  // 1. Direct & Emissive Next-Event Estimation (NEE) over Unified Luminaires + Emissive Surfaces!
  let lumCount = uFrame.BvhAndLightMeta.z;
  var topIdx  = vec3u(0xffffffffu);
  var topImp  = vec3f(0.0);
  var topDiff = array<vec3f, 3>(vec3f(0.0), vec3f(0.0), vec3f(0.0));
  var residualUnshadowed = vec3f(0.0);

  var dummyMat : GpuMaterial;
  dummyMat.albedo = vec3f(1.0);
  dummyMat.roughness = 1.0;
  dummyMat.metalness = 0.0;
  dummyMat.coatWeight = 0.0;
  dummyMat.coatRoughness = 1.0;
  dummyMat.specWeight = 0.0;
  dummyMat.ior = 1.5;

  for (var li = 0u; li < lumCount; li += 1u) {
    let lum = LoadLuminaire(li);
    let eval = EvaluateLuminaireUnoccluded(lum, sPos, sNorm, sNorm, dummyMat, false);
    if (eval.importance <= 1e-4) {
      continue;
    }
    if (eval.importance > topImp.x) {
      if (topIdx.z != 0xffffffffu) { residualUnshadowed += topDiff[2] * 0.45; }
      topIdx.z = topIdx.y; topImp.z = topImp.y; topDiff[2] = topDiff[1];
      topIdx.y = topIdx.x; topImp.y = topImp.x; topDiff[1] = topDiff[0];
      topIdx.x = li;       topImp.x = eval.importance; topDiff[0] = eval.diffuseIrradiance;
    } else if (eval.importance > topImp.y) {
      if (topIdx.z != 0xffffffffu) { residualUnshadowed += topDiff[2] * 0.45; }
      topIdx.z = topIdx.y; topImp.z = topImp.y; topDiff[2] = topDiff[1];
      topIdx.y = li;       topImp.y = eval.importance; topDiff[1] = eval.diffuseIrradiance;
    } else if (eval.importance > topImp.z) {
      if (topIdx.z != 0xffffffffu) { residualUnshadowed += topDiff[2] * 0.45; }
      topIdx.z = li;       topImp.z = eval.importance; topDiff[2] = eval.diffuseIrradiance;
    } else {
      residualUnshadowed += eval.diffuseIrradiance * 0.45;
    }
  }

  var directNeeIrradiance = residualUnshadowed;
  for (var k = 0u; k < 3u; k += 1u) {
    let li = topIdx[k];
    if (li == 0xffffffffu) {
      continue;
    }
    let lum = LoadLuminaire(li);
    // Bounded 32-point low-discrepancy R2 cycle so stationary emitters converge smoothly without random jumps
    let xi = SampleR2Sequence((stepCounter & 31u) * 3u + k, jitter2D);
    let sp = SampleLuminairePhysicalPoint(lum, xi, uFrame.QualityKnobs.y);
    let toL = sp.worldPos - rayOrigin;
    let dist = length(toL);
    if (dist > 1e-3) {
      let lDir = toL / dist;
      if (dot(lDir, sNorm) > -0.05) {
        let sh = TraceShadowTransmittance(rayOrigin, lDir, 0.006, max(0.02, dist - 0.035));
        directNeeIrradiance += topDiff[k] * sh.transmittance;
      }
    }
  }

  // 2. Cosine-Weighted Hemisphere BVH4 Multi-Bounce Indirect Rays -> Pure Indirect SH1!
  var indL0  = vec3f(0.0);
  var indL1x = vec3f(0.0);
  var indL1y = vec3f(0.0);
  var indL1z = vec3f(0.0);

  // Configurable Hemisphere GI Rays/Surfel + Max BVH4 Bounce Trace Distance + 3D Coplanar Diffusion
  let cfgRays   = clamp(u32(uFrame.GiTraceKnobs.x + 0.5), 1u, 24u);
  let rayCount  = select(cfgRays, max(8u, cfgRays), isWarmup);
  let maxGiDist = clamp(uFrame.GiTraceKnobs.y, 4.0, 120.0);
  let diffKnob  = clamp(uFrame.GiTraceKnobs.z, 0.0, 0.75);
  let invRayWeight = PI / f32(rayCount);
  let bounceBoost = clamp(uFrame.QualityKnobs.x, 0.0, 2.5);

  if (!resetSurfelCloud) {
    for (var r = 0u; r < rayCount; r += 1u) {
      let u = SampleR2Sequence((stepCounter & 63u) * rayCount + r, jitter2D);
      let rayDir = SampleCosineHemisphere(u, sNorm);
      let hit = TraceClosestHit(rayOrigin, rayDir, 0.012, maxGiDist, true);

      var incomingLi = vec3f(0.0);
      if (hit.hit) {
        let hitMat = LoadMaterial(hit.matSlot);
        if ((hitMat.flags & MAT_FLAG_SKYDOME) != 0u) {
          incomingLi = EvaluateSkyEnvironment(rayDir);
        } else {
          let prevBounce = EvaluateWorldSurfelGi(hit.worldPos, hit.worldNormal, hit.geomNormal, hit.instanceIdx, vec2f(0.0), false);
          incomingLi = prevBounce.totalRadiosity * min(1.30, bounceBoost);
        }
      } else {
        incomingLi = EvaluateSkyEnvironment(rayDir);
      }

      incomingLi = min(incomingLi, vec3f(16.0));
      let weightedIrr = incomingLi * invRayWeight;
      // Vehicle SH1 lobes are stored in object space so they stay valid while the car yaws
      var shDir = rayDir;
      if (isVehicle) {
        shDir = normalize(WorldDirToObjectUnnorm(rayDir, inst));
      }
      indL0  += weightedIrr;
      indL1x += weightedIrr * shDir.x;
      indL1y += weightedIrr * shDir.y;
      indL1z += weightedIrr * shDir.z;
    }

    // 3. 3D Coplanar Neighbor Surfel Diffusion (user-controllable via uFrame.GiTraceKnobs.z!)
    if (diffKnob > 0.005 && (!isWarmup || (frameIdx >= 3u && (frameIdx & 1u) == 0u))) {
      let neigh = EvaluateWorldSurfelGi(sPos, sNorm, sNorm, sInst, vec2f(0.0), false);
      if (neigh.activeCount >= 2u && neigh.coverage > 0.35) {
        let diffBlend = select(diffKnob * 0.75, min(0.55, diffKnob * 1.25), isWarmup);
        indL0 = mix(indL0, neigh.irradiance, diffBlend);
      }
    }
  }

  // Compute this surfel's Outgoing Total Diffuse Radiosity = SelfEmission + (DiffuseReflectance / PI) * (DirectNEE + Indirect_L0)
  let clampedEmit = min(sMat.emission * 0.35, vec3f(3.2));
  let sampleTotalRadiosity = min(vec3f(22.0), clampedEmit + (diffReflectance * INV_PI) * (directNeeIrradiance + indL0));

  // 4. Variance-Contracting Progressive Accumulation (0.00% Steady-State Flicker!)
  if (resetSurfelCloud) {
    sSurfelIrradianceWrite[iBase + 0u] = vec4f(vec3f(0.0), 1.0);
    sSurfelIrradianceWrite[iBase + 1u] = vec4f(vec3f(0.0), sampleTotalRadiosity.x);
    sSurfelIrradianceWrite[iBase + 2u] = vec4f(vec3f(0.0), sampleTotalRadiosity.y);
    sSurfelIrradianceWrite[iBase + 3u] = vec4f(vec3f(0.0), sampleTotalRadiosity.z);
  } else {
    var prev0 = sSurfelIrradianceRead[iBase + 0u];
    var prev1 = sSurfelIrradianceRead[iBase + 1u];
    var prev2 = sSurfelIrradianceRead[iBase + 2u];
    var prev3 = sSurfelIrradianceRead[iBase + 3u];
    var prevSamples = prev0.w;

    if (neverTouched) {
      // LOD subdivision seeding: inherit SH1 + radiosity from the closest already-integrated ancestor (parent, grandparent…)
      prevSamples = 0.0;
      var anc = bitcast<u32>(g3.x);
      for (var hop = 0u; hop < CLIP_LEVELS; hop += 1u) {
        if (anc == NO_PARENT) {
          break;
        }
        let aBase = anc * 4u;
        let a0 = sSurfelIrradianceRead[aBase + 0u];
        if (sSurfelLodState[anc] != 0u && a0.w >= 0.5) {
          prev0 = a0;
          prev1 = sSurfelIrradianceRead[aBase + 1u];
          prev2 = sSurfelIrradianceRead[aBase + 2u];
          prev3 = sSurfelIrradianceRead[aBase + 3u];
          prevSamples = min(a0.w, 6.0);
          break;
        }
        anc = bitcast<u32>(sSurfelGeometry[anc * SURFEL_GEOM_VEC4 + 3u].x);
      }
    } else if (stale) {
      // Re-entered its LOD window after a long absence: keep the estimate but let it re-converge quickly
      prevSamples = min(prevSamples, 6.0);
    }
    let prevTot = vec3f(prev1.w, prev2.w, prev3.w);

    if (isDynamicChange) {
      // When hero car drives (WASD) or lights change, lower sample history cap so GI responds smoothly in real time!
      prevSamples = min(prevSamples, 8.0);
    }
    let nextSamples = min(240.0, prevSamples + 1.0);

    var alphaInd : f32 = 1.0 / nextSamples;
    var alphaTot : f32 = 1.0 / nextSamples;
    if (isWarmup) {
      alphaInd = select(1.0 / f32(frameIdx), 1.0, frameIdx <= 1u);
      alphaTot = select(1.0 / f32(frameIdx), 0.78, frameIdx <= 1u);
    }

    let next0   = mix(prev0.xyz, indL0,  alphaInd);
    let nextX   = mix(prev1.xyz, indL1x, alphaInd);
    let nextY   = mix(prev2.xyz, indL1y, alphaInd);
    let nextZ   = mix(prev3.xyz, indL1z, alphaInd);
    let nextTot = mix(prevTot, sampleTotalRadiosity, alphaTot);

    sSurfelIrradianceWrite[iBase + 0u] = vec4f(next0, nextSamples);
    sSurfelIrradianceWrite[iBase + 1u] = vec4f(nextX, nextTot.x);
    sSurfelIrradianceWrite[iBase + 2u] = vec4f(nextY, nextTot.y);
    sSurfelIrradianceWrite[iBase + 3u] = vec4f(nextZ, nextTot.z);
  }
  sSurfelLodState[surfelIdx] = tick;
}
