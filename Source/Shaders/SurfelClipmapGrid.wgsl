/*====================================================================================================================================
                                                       SURFELCLIPMAPGRID.WGSL
====================================================================================================================================*/
// GPU Toroidal Clipmap CSR Grid Builder for Adaptive (Refinement) Surfels.
// Expects CommonMathBvh4.wgsl prepended (FrameUniforms @binding(0)).
//
// Pool region layout inside the shared sSurfelGrid buffer (all offsets relative to uFrame.ClipMeta.y):
//   [0 .. 16)                      misc counters ([0] = total registered entries)
//   [16 .. 1040)                   per-1024-cell block totals for the two-level exclusive prefix sum
//   [1040 .. 1040 + 2*Cells)       per-cell header (start, count)  — toroidally addressed: slot = worldCell mod GridDim
//   [1040 + 2*Cells .. )           entries (global surfel indices into sSurfelGeometry)
//
// Passes (dispatched only when bricks stream in/out or the clip window scrolls):
//   csClear -> csCount -> csScanLocal -> csScanTop -> csScanApply -> csFill

@group(0) @binding(4) var<storage, read> sSurfelGeometry : array<vec4f>;
@group(0) @binding(8) var<storage, read_write> sClipGrid : array<atomic<u32>>;

var<workgroup> wgScan : array<u32, 256>;

fn ClipTotalCells() -> u32 {
  return max(1u, uFrame.ClipMeta.x) * uFrame.ClipMeta2.y;
}

fn ClipHeaderBase() -> u32 {
  return uFrame.ClipMeta.y + CLIP_GRID_SCRATCH_WORDS;
}

fn ClipEntriesBase() -> u32 {
  return ClipHeaderBase() + ClipTotalCells() * 2u;
}

@compute @workgroup_size(256, 1, 1)
fn csClear(@builtin(global_invocation_id) gid: vec3u) {
  let words = CLIP_GRID_SCRATCH_WORDS + ClipTotalCells() * 2u;
  if (gid.x < words) {
    atomicStore(&sClipGrid[uFrame.ClipMeta.y + gid.x], 0u);
  }
}

fn SplatPoolSurfel(slot: u32, doFill: bool) {
  if (slot >= uFrame.ClipMeta.w) {
    return;
  }
  let gIdx = uFrame.ClipMeta.z + slot;
  let g0 = sSurfelGeometry[gIdx * 3u + 0u];
  let g1 = sSurfelGeometry[gIdx * 3u + 1u];
  if (g0.w <= 0.0) {
    return;
  }
  let level = u32(g1.w + 0.5);
  if (level >= uFrame.ClipMeta.x) {
    return;
  }
  let lv0 = uFrame.ClipLevels[level * 3u + 0u];
  let lv2 = uFrame.ClipLevels[level * 3u + 2u];
  let cellSize = lv0.w;
  if (cellSize <= 0.0) {
    return;
  }
  let dim = i32(uFrame.ClipMeta2.x);
  let cellMin = vec3i(round(lv0.xyz));
  let cellMax = cellMin + vec3i(dim - 1);
  let levelBase = u32(lv2.z + 0.5);

  let p = g0.xyz;
  let n = g1.xyz;
  let r = g0.w * 1.08;
  let lo = max(vec3i(floor((p - vec3f(r)) / cellSize)), cellMin);
  let hi = min(vec3i(floor((p + vec3f(r)) / cellSize)), cellMax);
  let halfDiag = 0.8660254 * cellSize;
  let rrSq = (r + halfDiag) * (r + halfDiag);
  let maxPlane = halfDiag + 0.36 * r;

  let hdrBase = ClipHeaderBase();
  let entBase = ClipEntriesBase();
  let entEnd  = entBase + uFrame.ClipMeta2.z;

  for (var z = lo.z; z <= hi.z; z += 1) {
    for (var y = lo.y; y <= hi.y; y += 1) {
      for (var x = lo.x; x <= hi.x; x += 1) {
        let c = vec3i(x, y, z);
        let d = (vec3f(c) + vec3f(0.5)) * cellSize - p;
        if (dot(d, d) > rrSq || abs(dot(d, n)) > maxPlane) {
          continue;
        }
        let tor = ((c % vec3i(dim)) + vec3i(dim)) % vec3i(dim);
        let cellIdx = levelBase + u32((tor.z * dim + tor.y) * dim + tor.x);
        let hdr = hdrBase + cellIdx * 2u;
        if (!doFill) {
          atomicAdd(&sClipGrid[hdr + 1u], 1u);
        } else {
          let k = atomicAdd(&sClipGrid[hdr + 1u], 1u);
          let start = atomicLoad(&sClipGrid[hdr]);
          let dst = entBase + start + k;
          if (dst < entEnd) {
            atomicStore(&sClipGrid[dst], gIdx);
          }
        }
      }
    }
  }
}

@compute @workgroup_size(64, 1, 1)
fn csCount(@builtin(global_invocation_id) gid: vec3u) {
  SplatPoolSurfel(gid.x, false);
}

@compute @workgroup_size(64, 1, 1)
fn csFill(@builtin(global_invocation_id) gid: vec3u) {
  SplatPoolSurfel(gid.x, true);
}

// Workgroup-wide inclusive Hillis–Steele scan over wgScan[0..256)
fn WorkgroupInclusiveScan(lid: u32) {
  for (var off = 1u; off < 256u; off = off << 1u) {
    workgroupBarrier();
    var v = 0u;
    if (lid >= off) {
      v = wgScan[lid - off];
    }
    workgroupBarrier();
    wgScan[lid] += v;
  }
  workgroupBarrier();
}

// Each workgroup scans 1024 cell counts (4 per thread) into block-local exclusive offsets.
@compute @workgroup_size(256, 1, 1)
fn csScanLocal(@builtin(workgroup_id) wid: vec3u, @builtin(local_invocation_index) lid: u32) {
  let cells = ClipTotalCells();
  let hdrBase = ClipHeaderBase();
  let first = wid.x * 1024u + lid * 4u;
  var c = vec4u(0u);
  for (var k = 0u; k < 4u; k += 1u) {
    let cell = first + k;
    if (cell < cells) {
      c[k] = atomicLoad(&sClipGrid[hdrBase + cell * 2u + 1u]);
    }
  }
  let threadSum = c.x + c.y + c.z + c.w;
  wgScan[lid] = threadSum;
  WorkgroupInclusiveScan(lid);
  var running = wgScan[lid] - threadSum;
  for (var k = 0u; k < 4u; k += 1u) {
    let cell = first + k;
    if (cell < cells) {
      atomicStore(&sClipGrid[hdrBase + cell * 2u], running);
    }
    running += c[k];
  }
  if (lid == 255u) {
    atomicStore(&sClipGrid[uFrame.ClipMeta.y + 16u + wid.x], wgScan[255]);
  }
}

// Single workgroup: exclusive scan of up to 1024 block totals in place.
@compute @workgroup_size(256, 1, 1)
fn csScanTop(@builtin(local_invocation_index) lid: u32) {
  let blocks = (ClipTotalCells() + 1023u) / 1024u;
  let base = uFrame.ClipMeta.y + 16u;
  var c = vec4u(0u);
  for (var k = 0u; k < 4u; k += 1u) {
    let b = lid * 4u + k;
    if (b < blocks && b < 1024u) {
      c[k] = atomicLoad(&sClipGrid[base + b]);
    }
  }
  let threadSum = c.x + c.y + c.z + c.w;
  wgScan[lid] = threadSum;
  WorkgroupInclusiveScan(lid);
  var running = wgScan[lid] - threadSum;
  for (var k = 0u; k < 4u; k += 1u) {
    let b = lid * 4u + k;
    if (b < blocks && b < 1024u) {
      atomicStore(&sClipGrid[base + b], running);
    }
    running += c[k];
  }
  if (lid == 255u) {
    atomicStore(&sClipGrid[uFrame.ClipMeta.y + 0u], wgScan[255]);
  }
}

// Adds block offsets and resets the count word so csFill can reuse it as the per-cell write cursor.
@compute @workgroup_size(256, 1, 1)
fn csScanApply(@builtin(global_invocation_id) gid: vec3u) {
  let cell = gid.x;
  if (cell >= ClipTotalCells()) {
    return;
  }
  let hdr = ClipHeaderBase() + cell * 2u;
  let blockOff = atomicLoad(&sClipGrid[uFrame.ClipMeta.y + 16u + cell / 1024u]);
  let local = atomicLoad(&sClipGrid[hdr]);
  atomicStore(&sClipGrid[hdr], local + blockOff);
  atomicStore(&sClipGrid[hdr + 1u], 0u);
}
