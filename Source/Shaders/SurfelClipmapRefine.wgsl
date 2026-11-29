/*====================================================================================================================================
                                                      SURFELCLIPMAPREFINE.WGSL
====================================================================================================================================*/
// Adaptive Refinement Surfel Final Gather (@workgroup_size(64)).
// Expects CommonMathBvh4.wgsl + CommonSurfelCloud.wgsl prepended (@binding(0..6)).
//
// Every resident clipmap refinement surfel (pool slot) shoots cosine-weighted BVH4 rays and reads the converged multi-bounce
// outgoing radiosity of the world-complete base lattice at each hit — i.e. refinement surfels resolve high-frequency indirect
// detail (contact occlusion, near-field colour bleeding, small-scale variation) at camera-adaptive resolution, while the base
// lattice keeps carrying the multi-bounce transport.
//
//   Fresh slot (row0.w == 0): inherits the base-lattice irradiance at its position as a 3-sample prior (no popping on stream-in).
//   Young slots (< 12 samples) update every frame with >= 4 rays; mature slots use the 1/4 staggered schedule like the base pass.
//   Dynamic scene changes cap the *effective* history (alpha) at 8 without resetting the maturity counter used for gather fade-in.

@group(0) @binding(7) var<storage, read_write> sSurfelIrradianceWrite : array<vec4f>;

@compute @workgroup_size(64, 1, 1)
fn csMain(@builtin(global_invocation_id) gid: vec3u) {
  let slot = gid.x;
  if (slot >= uFrame.ClipMeta.w || uFrame.ClipMeta.x == 0u) {
    return;
  }
  let sIdx = uFrame.ClipMeta.z + slot;
  let gBase = sIdx * 3u;
  let g0 = sSurfelGeometry[gBase + 0u];
  if (g0.w <= 0.0) {
    return; // free pool slot
  }
  let g1 = sSurfelGeometry[gBase + 1u];
  let g2 = sSurfelGeometry[gBase + 2u];
  let iBase = sIdx * 4u;

  let prev0 = sSurfelIrradianceRead[iBase + 0u];
  let prev1 = sSurfelIrradianceRead[iBase + 1u];
  let prev2 = sSurfelIrradianceRead[iBase + 2u];
  let prev3 = sSurfelIrradianceRead[iBase + 3u];

  let frameIdx = uFrame.ViewportAndFrame.z;
  let isDynamicChange = uFrame.Cascade1InvCell.w < -0.5;
  let fresh  = prev0.w > -0.5 && prev0.w < 0.5;
  let mature = prev0.w >= 12.0;
  let buried = prev0.w < -0.5;

  // Buried surfels (generated on geometry hidden under a coplanar covering surface, e.g. a floor slab under the cyclorama floor)
  // are detected once on their first solve and stay dormant (excluded from the gather via maturity = 0).
  if (buried || (mature && ((slot & 3u) != (frameIdx & 3u)))) {
    sSurfelIrradianceWrite[iBase + 0u] = prev0;
    sSurfelIrradianceWrite[iBase + 1u] = prev1;
    sSurfelIrradianceWrite[iBase + 2u] = prev2;
    sSurfelIrradianceWrite[iBase + 3u] = prev3;
    return;
  }

  let sPos  = g0.xyz;
  let sRad  = g0.w;
  let sNorm = normalize(g1.xyz);

  var hL0 = prev0.xyz;
  var hL1x = prev1.xyz;
  var hL1y = prev2.xyz;
  var hL1z = prev3.xyz;
  var samples = prev0.w;
  if (fresh) {
    // Inherit the parent's raw SH1 coefficients (L0 + L1) from the base lattice as a 3-sample prior, so the reconstructed
    // irradiance of a freshly streamed surfel matches its parent exactly -> zero pop on refinement.
    let parent = GatherWorldSurfelRawSh(sPos, sNorm);
    if (parent.w > 1e-4) {
      hL0 = parent.l0;
      hL1x = parent.l1x;
      hL1y = parent.l1y;
      hL1z = parent.l1z;
    } else {
      let sky = EvaluateSkyEnvironment(sNorm) * PI;
      hL0 = sky;
      hL1x = vec3f(0.0);
      hL1y = vec3f(0.0);
      hL1z = vec3f(0.0);
    }
    samples = 3.0;
  }

  let cfgRays  = clamp((uFrame.ClipMeta2.w >> 8u) & 0xffu, 1u, 16u);
  let rayCount = select(select(cfgRays, max(4u, cfgRays), !mature), max(8u, cfgRays), fresh);
  let maxGiDist = clamp(uFrame.GiTraceKnobs.y, 4.0, 120.0);
  let invRayWeight = PI / f32(rayCount);
  let bounceBoost = clamp(uFrame.QualityKnobs.x, 0.0, 2.5);

  let seedBase = PcgHash(sIdx * 7919u + 17u);
  let jitter2D = vec2f(HashToUnitFloat(seedBase), HashToUnitFloat(seedBase ^ 0x85ebca6bu));
  let seqBase = (u32(samples) & 255u) * rayCount;
  let rayOrigin = sPos + sNorm * max(0.004, sRad * 0.025);

  var indL0  = vec3f(0.0);
  var indL1x = vec3f(0.0);
  var indL1y = vec3f(0.0);
  var indL1z = vec3f(0.0);
  var coverHits = 0u;
  let coverDist = min(0.08, 0.5 * sRad);
  for (var r = 0u; r < rayCount; r += 1u) {
    let u = SampleR2Sequence(seqBase + r, jitter2D);
    let rayDir = SampleCosineHemisphere(u, sNorm);
    let hit = TraceClosestHit(rayOrigin, rayDir, 0.004, maxGiDist, true);
    var incomingLi = vec3f(0.0);
    if (hit.hit && hit.instanceIdx == 0u && hit.distance < coverDist && abs(dot(hit.geomNormal, sNorm)) > 0.9) {
      coverHits += 1u;
    }
    if (hit.hit) {
      let hitMat = LoadMaterial(hit.matSlot);
      if ((hitMat.flags & MAT_FLAG_SKYDOME) != 0u) {
        incomingLi = EvaluateSkyEnvironment(rayDir);
      } else {
        let hitRad = EvaluateWorldSurfelGi(hit.worldPos, hit.worldNormal, hit.geomNormal, hit.instanceIdx, vec2f(0.0), false);
        incomingLi = hitRad.totalRadiosity * min(1.30, bounceBoost);
      }
    } else {
      incomingLi = EvaluateSkyEnvironment(rayDir);
    }
    incomingLi = min(incomingLi, vec3f(16.0));
    let wIrr = incomingLi * invRayWeight;
    indL0  += wIrr;
    indL1x += wIrr * rayDir.x;
    indL1y += wIrr * rayDir.y;
    indL1z += wIrr * rayDir.z;
  }

  if (fresh && coverHits * 10u >= rayCount * 6u) {
    sSurfelIrradianceWrite[iBase + 0u] = vec4f(0.0, 0.0, 0.0, -1.0);
    sSurfelIrradianceWrite[iBase + 1u] = vec4f(0.0);
    sSurfelIrradianceWrite[iBase + 2u] = vec4f(0.0);
    sSurfelIrradianceWrite[iBase + 3u] = vec4f(0.0);
    return;
  }

  // Parent-coupled diffusion: blend L0 toward the base lattice exactly like the base solver's coplanar diffusion does with its
  // neighbours (same "3D Coplanar Surfel Diffusion" knob). Keeps both levels on an identical energy convention (no brightness
  // step across LOD bands) and damps per-surfel noise, while ray visibility still carries the fine detail.
  let diffKnob = clamp(uFrame.GiTraceKnobs.z, 0.0, 0.75);
  if (diffKnob > 0.005) {
    let parentIrr = EvaluateWorldSurfelGi(sPos, sNorm, sNorm, 0u, vec2f(0.0), false);
    if (parentIrr.activeCount >= 2u && parentIrr.coverage > 0.35) {
      indL0 = mix(indL0, parentIrr.irradiance, diffKnob * 0.75);
    }
  }

  var effHistory = samples;
  if (isDynamicChange) {
    effHistory = min(effHistory, 8.0);
  }
  let alpha = 1.0 / min(192.0, effHistory + 1.0);
  let nextSamples = min(255.0, samples + 1.0);

  let next0 = mix(hL0,  indL0,  alpha);
  let nextX = mix(hL1x, indL1x, alpha);
  let nextY = mix(hL1y, indL1y, alpha);
  let nextZ = mix(hL1z, indL1z, alpha);
  // .w of rows 1..3 = diffuse outgoing radiosity estimate (indirect only) for the disc visualiser
  let outRad = g2.xyz * INV_PI * next0;

  sSurfelIrradianceWrite[iBase + 0u] = vec4f(next0, nextSamples);
  sSurfelIrradianceWrite[iBase + 1u] = vec4f(nextX, outRad.x);
  sSurfelIrradianceWrite[iBase + 2u] = vec4f(nextY, outRad.y);
  sSurfelIrradianceWrite[iBase + 3u] = vec4f(nextZ, outRad.z);
}
