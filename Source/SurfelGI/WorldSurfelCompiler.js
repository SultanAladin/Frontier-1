/*====================================================================================================================================
                                                        WORLDSURFELCOMPILER.JS
====================================================================================================================================*/
// Adaptive Hierarchical 3D Surfel Compiler ("Nanite-style" surfel LOD chain) + Static Per-Level Sparse Cell Pools.
//
//   1. Sub-Triangle Surface Rasterization into (Voxel, Signed-Axis Normal) Buckets (unchanged lattice core):
//      Every non-glass, non-sky triangle is subdivided finer than the target spacing `h` and coalesced into at most
//      `maxPerVoxel` directional buckets per voxel, giving a crystal-regular, hole-free surfel lattice.
//
//   2. Surfel LOD Hierarchy (replaces the old static "stage-foveated" tiers):
//      Every object is tiled once per LOD level. Level L has nominal spacing  s_L = SurfelLodBaseSpacing * 2^L
//      (0.25 m, 0.50 m, 1.0 m, ... 8.0 m). Each object keeps its *relative* density (props/vehicles finer than walls,
//      exterior circuit much coarser) and starts at the finest level its native spacing supports, so a 4.2 m race
//      circuit never explodes into 0.25 m surfels while the hero stage subdivides 2x finer than before.
//      Lattice voxels nest exactly (floor(p / 2h) == floor(floor(p / h) / 2)), so each level-L surfel gets a parent
//      in level L+1 of the same object (used to seed freshly-activated fine surfels from their coarse parent).
//
//   3. Static Sparse Cell Pools (the "page table" backing store of the toroidal clipmap):
//      Every surfel of level L is conservatively registered (sphere ∩ planar slab) into a sparse world-space grid with
//      cell size c_L = 2 * s_L. The clipmap (ToroidalSurfelClipmap.js) never copies surfel lists: each toroidal cell
//      header simply points (offset, count) into these immutable pools, so scrolling only rewrites headers.
//
//   4. Vehicles: one local-space template chain (3 LOD levels) + static local-space cell grids. The shader transforms
//      the query point into the instance frame, so driving the car costs zero CPU re-splatting.

import { MaterialFlag } from "../Levels/StudioMaterialPalette.js";
import { VehicleBodyPaintSentinel, VehicleBrakeCaliperSentinel } from "../Geometry/VehicleFacetDecoder.js";

/*------------------------------------------------------------------------------------------------------------------------------------
  SHARED CPU / WGSL LOD CONSTANTS (must match CommonSurfelCloud.wgsl)
------------------------------------------------------------------------------------------------------------------------------------*/
export const SurfelLodLevels       = 6;                       // Clipmap levels L0..L5
export const SurfelLodBaseSpacing  = 0.25;                    // Nominal L0 spacing (m)
export const ClipmapDims           = Object.freeze([32, 16, 32]);
export const ClipmapCellsPerLevel  = ClipmapDims[0] * ClipmapDims[1] * ClipmapDims[2]; // 16,384
export const ClipmapHeaderWords    = SurfelLodLevels * ClipmapCellsPerLevel * 2;       // (offset, count) per cell
export const VehicleLodLevels      = 3;                       // Vehicle template chain V0..V2
export const SurfelRecordFloats    = 16;                      // 4 x vec4f = 64 B geometry record
export const SurfelSplatInflate    = 1.14;                    // CPU registration radius inflation (shader uses 1.10)
export const MaxCellEntriesShader  = 768;

const ArchitectureNativeSpacing = 0.54;
const NoParent = 0xffffffff;

export function lodNominalSpacing(level) {
  return SurfelLodBaseSpacing * Math.pow(2, level);
}

export function lodCellSize(level) {
  return 2.0 * lodNominalSpacing(level);
}

const _u32Scratch = new Uint32Array(1);
const _f32Scratch = new Float32Array(_u32Scratch.buffer);
function u32AsF32(u) {
  _u32Scratch[0] = u >>> 0;
  return _f32Scratch[0];
}
function packMetaF32(matSlot, instanceIdx) {
  return u32AsF32(((matSlot & 0xffff) | ((instanceIdx & 0xffff) << 16)) >>> 0);
}

/** Exact (< 2^48) integer key for a signed 16-bit cell coordinate triple. */
export function packWorldCellKey(ix, iy, iz) {
  return ((ix + 32768) * 65536 + (iy + 32768)) * 65536 + (iz + 32768);
}

function normalBucket6(nx, ny, nz) {
  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  const az = Math.abs(nz);
  if (ax >= ay && ax >= az) return nx >= 0.0 ? 0 : 1;
  if (ay >= ax && ay >= az) return ny >= 0.0 ? 2 : 3;
  return nz >= 0.0 ? 4 : 5;
}

/**
 * Deterministically tiles a triangle range [startTri .. startTri + triCount) onto a 3D surface-centroid lattice
 * with uniform spacing `spacing` and support radius `radius`.
 */
export function generateLatticeSurfelsForRange({
  mesh,
  startTri,
  triCount,
  materialsList,
  spacing,
  radius,
  maxPerVoxel = 6,
}) {
  const pos = mesh.positions;
  const nrm = mesh.normals;
  const voxelMap = new Map();
  const invH = 1.0 / spacing;
  const subStep = spacing * 0.68;

  for (let t = startTri; t < startTri + triCount; t++) {
    const slot = mesh.materialSlots[t];
    const mat = slot < materialsList.length ? materialsList[slot] : null;
    if (mat && (mat.flags & (MaterialFlag.SkyDome | MaterialFlag.ThinDielectric))) {
      continue;
    }

    const p = t * 9;
    const ax = pos[p],     ay = pos[p + 1], az = pos[p + 2];
    const bx = pos[p + 3], by = pos[p + 4], bz = pos[p + 5];
    const cx = pos[p + 6], cy = pos[p + 7], cz = pos[p + 8];

    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    const e3x = cx - bx, e3y = cy - by, e3z = cz - bz;

    const gx = e1y * e2z - e1z * e2y;
    const gy = e1z * e2x - e1x * e2z;
    const gz = e1x * e2y - e1y * e2x;
    const triArea = 0.5 * Math.hypot(gx, gy, gz);
    if (triArea <= 1e-7) continue;

    const invG = 1.0 / Math.max(1e-9, 2.0 * triArea);
    const fnx = gx * invG, fny = gy * invG, fnz = gz * invG;

    const maxEdge = Math.max(
      Math.hypot(e1x, e1y, e1z),
      Math.hypot(e2x, e2y, e2z),
      Math.hypot(e3x, e3y, e3z)
    );

    // Subdivide finer than the lattice spacing (cap raised from 64 -> 768 so 30 m floor triangles stay gap-free at L0)
    const nSub = Math.min(768, Math.max(1, Math.ceil(maxEdge / subStep)));
    const subCount = nSub * nSub;
    const sampleWeight = triArea / subCount;

    const an0 = nrm[p],     an1 = nrm[p + 1], an2 = nrm[p + 2];
    const bn0 = nrm[p + 3], bn1 = nrm[p + 4], bn2 = nrm[p + 5];
    const cn0 = nrm[p + 6], cn1 = nrm[p + 7], cn2 = nrm[p + 8];

    for (let i = 0; i < nSub; i++) {
      for (let j = 0; j < nSub - i; j++) {
        const passes = (i + j < nSub - 1) ? 2 : 1;
        for (let pass = 0; pass < passes; pass++) {
          const u = (i + (pass === 0 ? 1.0 / 3.0 : 2.0 / 3.0)) / nSub;
          const v = (j + (pass === 0 ? 1.0 / 3.0 : 2.0 / 3.0)) / nSub;
          const w = 1.0 - u - v;

          const sx = w * ax + u * bx + v * cx;
          const sy = w * ay + u * by + v * cy;
          const sz = w * az + u * bz + v * cz;

          let snx = w * an0 + u * bn0 + v * cn0;
          let sny = w * an1 + u * bn1 + v * cn1;
          let snz = w * an2 + u * bn2 + v * cn2;
          const snLen = Math.hypot(snx, sny, snz);
          if (snLen > 1e-5) {
            snx /= snLen; sny /= snLen; snz /= snLen;
          } else {
            snx = fnx; sny = fny; snz = fnz;
          }

          const voxelKey = packWorldCellKey(Math.floor(sx * invH), Math.floor(sy * invH), Math.floor(sz * invH));
          const nb = normalBucket6(snx, sny, snz);

          let list = voxelMap.get(voxelKey);
          let match = null;
          if (!list) {
            list = [];
            voxelMap.set(voxelKey, list);
          } else {
            for (let k = 0; k < list.length; k++) {
              if (list[k].nb === nb) { match = list[k]; break; }
            }
          }
          if (!match && list.length < maxPerVoxel) {
            match = { nb, wSum: 0, px: 0, py: 0, pz: 0, nx: 0, ny: 0, nz: 0, bestW: -1, slot };
            list.push(match);
          } else if (!match) {
            // Merge into best-aligned existing directional bucket (prevents 6x pileup on 1 cm thin tubes)
            let bestDot = -2.0;
            match = list[0];
            for (let k = 0; k < list.length; k++) {
              const cand = list[k];
              const d = cand.nx * snx + cand.ny * sny + cand.nz * snz;
              if (d > bestDot) { bestDot = d; match = cand; }
            }
          }
          match.wSum += sampleWeight;
          match.px += sx * sampleWeight;
          match.py += sy * sampleWeight;
          match.pz += sz * sampleWeight;
          match.nx += snx * sampleWeight;
          match.ny += sny * sampleWeight;
          match.nz += snz * sampleWeight;
          if (sampleWeight > match.bestW) {
            match.bestW = sampleWeight;
            match.slot = slot;
          }
        }
      }
    }
  }

  const surfels = [];
  for (const list of voxelMap.values()) {
    for (let k = 0; k < list.length; k++) {
      const b = list[k];
      const invW = 1.0 / Math.max(1e-12, b.wSum);
      const nl = Math.hypot(b.nx, b.ny, b.nz) || 1.0;
      surfels.push({
        lx: b.px * invW,
        ly: b.py * invW,
        lz: b.pz * invW,
        lnx: b.nx / nl,
        lny: b.ny / nl,
        lnz: b.nz / nl,
        localRadius: radius,
        rawSlot: b.slot,
      });
    }
  }
  return surfels;
}

/**
 * Native (L1-equivalent) lattice spacing / support radius per semantic object category.
 * radius / spacing ≈ 2.26 preserves the ~2.55x kernel overlap invariant at every LOD level.
 */
export function selectLatticeParamsForObject(category) {
  switch (category) {
    case "thin_prop":
      return { baseSpacing: 0.30, baseRadius: 0.74, maxPerVoxel: 3 };
    case "prop":
    case "luminaire_shell":
      return { baseSpacing: 0.32, baseRadius: 0.80, maxPerVoxel: 6 };
    case "rigging":
      return { baseSpacing: 0.65, baseRadius: 1.55, maxPerVoxel: 2 };
    case "emissive_architecture":
      return { baseSpacing: 0.48, baseRadius: 1.24, maxPerVoxel: 4 };
    case "exterior":
      return { baseSpacing: 4.20, baseRadius: 9.80, maxPerVoxel: 2 };
    case "vehicle":
      return { baseSpacing: 0.25, baseRadius: 0.48, maxPerVoxel: 4 };
    case "architecture":
    default:
      return { baseSpacing: 0.54, baseRadius: 1.22, maxPerVoxel: 3 };
  }
}

/**
 * Per-object LOD chain: native spacing B is subdivided once (B / 2 = finest "Nanite" level), snapped to the closest
 * clipmap level, then doubled every level up to the coarsest clipmap level.
 */
export function computeObjectLodChain(nativeSpacing, nativeRadius, maxLevels = SurfelLodLevels) {
  const finest = nativeSpacing * 0.5;
  const jMin = Math.max(0, Math.min(maxLevels - 1, Math.round(Math.log2(finest / SurfelLodBaseSpacing))));
  const ratio = nativeRadius / nativeSpacing;
  const chain = [];
  for (let level = jMin; level < maxLevels; level++) {
    const spacing = finest * Math.pow(2, level - jMin);
    chain.push({ level, spacing, radius: spacing * ratio });
  }
  return chain;
}

/**
 * Links every surfel in `children` to the best-matching surfel in `parents` (same object, next LOD level) using a
 * voxel hash at the parent spacing. Score favors normal agreement first, then proximity.
 */
function linkParents(children, parents, parentSpacing, parentIndexBase) {
  const inv = 1.0 / parentSpacing;
  const hash = new Map();
  for (let i = 0; i < parents.length; i++) {
    const p = parents[i];
    const key = packWorldCellKey(Math.floor(p.lx * inv), Math.floor(p.ly * inv), Math.floor(p.lz * inv));
    let arr = hash.get(key);
    if (!arr) { arr = []; hash.set(key, arr); }
    arr.push(i);
  }
  const out = new Uint32Array(children.length).fill(NoParent);
  for (let c = 0; c < children.length; c++) {
    const ch = children[c];
    const vx = Math.floor(ch.lx * inv), vy = Math.floor(ch.ly * inv), vz = Math.floor(ch.lz * inv);
    let best = -1;
    let bestScore = -1e9;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const key = packWorldCellKey(vx + dx, vy + dy, vz + dz);
          const arr = hash.get(key);
          if (!arr) continue;
          for (let k = 0; k < arr.length; k++) {
            const p = parents[arr[k]];
            const ddx = p.lx - ch.lx, ddy = p.ly - ch.ly, ddz = p.lz - ch.lz;
            const dist = Math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz);
            const nd = p.lnx * ch.lnx + p.lny * ch.lny + p.lnz * ch.lnz;
            const score = (nd > 0.25 ? 4.0 : 0.0) + nd - dist / Math.max(1e-4, p.localRadius);
            if (score > bestScore) { bestScore = score; best = arr[k]; }
          }
        }
      }
    }
    if (best >= 0) out[c] = parentIndexBase + best;
  }
  return out;
}

/**
 * Conservative sphere ∩ planar-slab registration of one surfel into a uniform grid. Calls `emit(ix, iy, iz)`.
 */
function forEachOverlappedCell(px, py, pz, radius, nx, ny, nz, cellSize, minCell, maxCell, emit) {
  const r = radius * SurfelSplatInflate;
  const halfDiag = 0.8660254 * cellSize;
  const maxPlaneDist = halfDiag + 0.40 * r;
  const rSq = (r + halfDiag) * (r + halfDiag);
  const inv = 1.0 / cellSize;
  let x0 = Math.floor((px - r) * inv), x1 = Math.floor((px + r) * inv);
  let y0 = Math.floor((py - r) * inv), y1 = Math.floor((py + r) * inv);
  let z0 = Math.floor((pz - r) * inv), z1 = Math.floor((pz + r) * inv);
  if (minCell) {
    x0 = Math.max(x0, minCell[0]); y0 = Math.max(y0, minCell[1]); z0 = Math.max(z0, minCell[2]);
    x1 = Math.min(x1, maxCell[0]); y1 = Math.min(y1, maxCell[1]); z1 = Math.min(z1, maxCell[2]);
  }
  for (let z = z0; z <= z1; z++) {
    const czw = (z + 0.5) * cellSize - pz;
    for (let y = y0; y <= y1; y++) {
      const cyw = (y + 0.5) * cellSize - py;
      const yzSq = cyw * cyw + czw * czw;
      if (yzSq > rSq) continue;
      for (let x = x0; x <= x1; x++) {
        const cxw = (x + 0.5) * cellSize - px;
        if (cxw * cxw + yzSq > rSq) continue;
        if (Math.abs(cxw * nx + cyw * ny + czw * nz) > maxPlaneDist) continue;
        emit(x, y, z);
      }
    }
  }
}


/**
 * Builds the 3-level local-space vehicle surfel template chain (V0 = 0.125 m "subdivided", V1 = 0.25 m, V2 = 0.5 m).
 */
export function buildVehicleLocalSurfelTemplate(vehicleMesh, defaultMaterialList, densityScale = 1.0) {
  const d = Math.max(0.25, Math.min(3.50, Number(densityScale) || 1.0));
  const invSqrtD = 1.0 / Math.sqrt(d);
  const base = selectLatticeParamsForObject("vehicle");
  const surfels = [];
  const levelRanges = [];
  const levelSpacing = [];
  const perLevel = [];
  for (let k = 0; k < VehicleLodLevels; k++) {
    const spacing = base.baseSpacing * 0.5 * Math.pow(2, k) * invSqrtD;
    const radius = spacing * (base.baseRadius / base.baseSpacing);
    const chunk = generateLatticeSurfelsForRange({
      mesh: vehicleMesh,
      startTri: 0,
      triCount: vehicleMesh.triangleCount,
      materialsList: defaultMaterialList,
      spacing,
      radius,
      maxPerVoxel: base.maxPerVoxel,
    });
    perLevel.push(chunk);
    levelSpacing.push(spacing);
  }
  // Concatenate V0, V1, V2 and link V(k) -> V(k+1) parents
  let cursor = 0;
  for (let k = 0; k < VehicleLodLevels; k++) {
    levelRanges.push([cursor, cursor + perLevel[k].length]);
    cursor += perLevel[k].length;
  }
  for (let k = 0; k < VehicleLodLevels; k++) {
    const chunk = perLevel[k];
    const parents = k + 1 < VehicleLodLevels
      ? linkParents(chunk, perLevel[k + 1], levelSpacing[k + 1], levelRanges[k + 1][0])
      : new Uint32Array(chunk.length).fill(NoParent);
    for (let i = 0; i < chunk.length; i++) {
      const s = chunk[i];
      s.level = k;
      s.parentLocal = parents[i];
      s.spacing = levelSpacing[k];
      s.finest = k === 0;
      surfels.push(s);
    }
  }
  return { surfels, levelRanges, levelSpacing, count: surfels.length };
}

/**
 * Builds static local-space CSR grids for each vehicle LOD level (template indices only, instance-agnostic).
 */
function buildVehicleLocalGrids(template) {
  const grids = [];
  for (let k = 0; k < VehicleLodLevels; k++) {
    const [s0, s1] = template.levelRanges[k];
    const cellSize = 2.0 * template.levelSpacing[k];
    let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = s0; i < s1; i++) {
      const s = template.surfels[i];
      const r = s.localRadius * SurfelSplatInflate;
      mn = [Math.min(mn[0], s.lx - r), Math.min(mn[1], s.ly - r), Math.min(mn[2], s.lz - r)];
      mx = [Math.max(mx[0], s.lx + r), Math.max(mx[1], s.ly + r), Math.max(mx[2], s.lz + r)];
    }
    const minCell = [Math.floor(mn[0] / cellSize), Math.floor(mn[1] / cellSize), Math.floor(mn[2] / cellSize)];
    const maxCell = [Math.floor(mx[0] / cellSize), Math.floor(mx[1] / cellSize), Math.floor(mx[2] / cellSize)];
    const dims = [maxCell[0] - minCell[0] + 1, maxCell[1] - minCell[1] + 1, maxCell[2] - minCell[2] + 1];
    const cellCount = dims[0] * dims[1] * dims[2];
    const lists = new Array(cellCount);
    for (let i = s0; i < s1; i++) {
      const s = template.surfels[i];
      forEachOverlappedCell(s.lx, s.ly, s.lz, s.localRadius, s.lnx, s.lny, s.lnz, cellSize, minCell, maxCell, (x, y, z) => {
        const idx = ((z - minCell[2]) * dims[1] + (y - minCell[1])) * dims[0] + (x - minCell[0]);
        (lists[idx] || (lists[idx] = [])).push(i);
      });
    }
    grids.push({
      level: k,
      cellSize,
      originWorld: [minCell[0] * cellSize, minCell[1] * cellSize, minCell[2] * cellSize],
      dims,
      cellCount,
      lists,
    });
  }
  return grids;
}

/**
 * Compiles the complete adaptive surfel hierarchy for a lobby:
 *   - static LOD chain for every object range (levels L_min(object) .. L5)
 *   - per-instance vehicle records (template chain, local space, instance-resolved paint)
 *   - static sparse per-level cell pools + vehicle local grids, packed into one GPU grid buffer image
 */
export function compileAdaptiveSurfelHierarchy(lobby, vehicleTemplate, densityOptions = {}) {
  const globalDensity = Math.max(0.30, Math.min(2.50, Number(densityOptions.globalDensity) || 1.0));
  const objectDensityMap = densityOptions.objectDensityMap || {};
  const materialsList = lobby.materials.materials;

  /*--------------------------------------------------------------------------------------------------------------------------------
    1. Static object LOD chains
  --------------------------------------------------------------------------------------------------------------------------------*/
  const staticChunks = []; // { level, surfels[], parents Uint32Array (global), finest }
  const levelCounts = new Array(SurfelLodLevels).fill(0);
  const objectBreakdown = [];
  let staticCursor = 0;

  for (const range of lobby.objectRanges) {
    const params = selectLatticeParamsForObject(range.category);
    const objMult = Math.max(0.20, Math.min(3.00, Number(objectDensityMap[range.name] ?? 1.0)));
    const effDensity = Math.max(0.20, Math.min(4.00, globalDensity * objMult));
    const invSqrtEff = 1.0 / Math.sqrt(effDensity);
    const chain = computeObjectLodChain(params.baseSpacing * invSqrtEff, params.baseRadius * invSqrtEff);

    const objLevels = [];
    for (const link of chain) {
      const surfels = generateLatticeSurfelsForRange({
        mesh: lobby.staticMesh,
        startTri: range.startTri,
        triCount: range.triCount,
        materialsList,
        spacing: link.spacing,
        radius: link.radius,
        maxPerVoxel: params.maxPerVoxel,
      });
      objLevels.push({ level: link.level, spacing: link.spacing, surfels, base: 0 });
    }
    for (const ol of objLevels) {
      ol.base = staticCursor;
      staticCursor += ol.surfels.length;
    }
    const perLevel = new Array(SurfelLodLevels).fill(0);
    for (let k = 0; k < objLevels.length; k++) {
      const ol = objLevels[k];
      const parents = k + 1 < objLevels.length
        ? linkParents(ol.surfels, objLevels[k + 1].surfels, objLevels[k + 1].spacing, objLevels[k + 1].base)
        : new Uint32Array(ol.surfels.length).fill(NoParent);
      staticChunks.push({ level: ol.level, spacing: ol.spacing, surfels: ol.surfels, parents, finest: k === 0, base: ol.base });
      levelCounts[ol.level] += ol.surfels.length;
      perLevel[ol.level] = ol.surfels.length;
    }
    objectBreakdown.push({
      key: range.name,
      name: range.name,
      category: range.category,
      multiplier: objMult,
      surfelCount: objLevels.reduce((a, ol) => a + ol.surfels.length, 0),
      finestLevel: chain.length ? chain[0].level : SurfelLodLevels - 1,
      finestSpacing: chain.length ? chain[0].spacing : 0,
      perLevel,
    });
  }

  const staticCount = staticCursor;
  const vehicleCount = lobby.vehicles.length;
  const templateCount = vehicleTemplate.count;
  const totalSurfels = staticCount + vehicleCount * templateCount;

  objectBreakdown.unshift({
    key: "__vehicles__",
    name: `ControlVehicles (${vehicleCount}× Cars)`,
    category: "vehicle",
    multiplier: Number(objectDensityMap["__vehicles__"] ?? 1.0),
    surfelCount: vehicleCount * templateCount,
    finestLevel: 0,
    finestSpacing: vehicleTemplate.levelSpacing[0],
    perLevel: vehicleTemplate.levelRanges.map(([a, b]) => (b - a) * vehicleCount),
  });

  /*--------------------------------------------------------------------------------------------------------------------------------
    2. Geometry records (64 B): [pos, radius] [normal, roughness] [albedo, meta] [parent, level|flags, spacing, 0]
  --------------------------------------------------------------------------------------------------------------------------------*/
  const geometryF32 = new Float32Array(Math.max(1, totalSurfels) * SurfelRecordFloats);
  const geometryU32 = new Uint32Array(geometryF32.buffer);
  const staticPos = new Float32Array(staticCount * 3);
  const staticRadius = new Float32Array(staticCount);
  const staticLevel = new Uint8Array(staticCount);

  const writeRecord = (outIdx, px, py, pz, radius, nx, ny, nz, slot, instanceIdx, parentIdx, level, finest, isVehicle, spacing) => {
    const mat = materialsList[slot] || materialsList[0];
    const diffScale = 1.0 - (mat.metalness || 0.0) * 0.92;
    const b = outIdx * SurfelRecordFloats;
    geometryF32[b + 0]  = px;
    geometryF32[b + 1]  = py;
    geometryF32[b + 2]  = pz;
    geometryF32[b + 3]  = radius;
    geometryF32[b + 4]  = nx;
    geometryF32[b + 5]  = ny;
    geometryF32[b + 6]  = nz;
    geometryF32[b + 7]  = mat.roughness;
    geometryF32[b + 8]  = mat.albedo[0] * diffScale;
    geometryF32[b + 9]  = mat.albedo[1] * diffScale;
    geometryF32[b + 10] = mat.albedo[2] * diffScale;
    geometryF32[b + 11] = packMetaF32(slot, instanceIdx);
    geometryU32[b + 12] = parentIdx >>> 0;
    geometryU32[b + 13] = ((level & 0xff) | (finest ? 0x100 : 0) | (isVehicle ? 0x200 : 0)) >>> 0;
    geometryF32[b + 14] = spacing;
    geometryF32[b + 15] = 0.0;
  };

  for (const chunk of staticChunks) {
    for (let i = 0; i < chunk.surfels.length; i++) {
      const s = chunk.surfels[i];
      const idx = chunk.base + i;
      writeRecord(idx, s.lx, s.ly, s.lz, s.localRadius, s.lnx, s.lny, s.lnz, s.rawSlot, 0, chunk.parents[i], chunk.level, chunk.finest, false, chunk.spacing);
      staticPos[idx * 3] = s.lx;
      staticPos[idx * 3 + 1] = s.ly;
      staticPos[idx * 3 + 2] = s.lz;
      staticRadius[idx] = s.localRadius;
      staticLevel[idx] = chunk.level;
    }
  }

  function writeVehicleInstanceRecords(vIdx, vehicle) {
    const base = staticCount + vIdx * templateCount;
    for (let k = 0; k < templateCount; k++) {
      const t = vehicleTemplate.surfels[k];
      let slot = t.rawSlot;
      if (slot === VehicleBodyPaintSentinel) slot = vehicle.bodyPaintSlot;
      else if (slot === VehicleBrakeCaliperSentinel) slot = vehicle.caliperSlot;
      const parent = t.parentLocal === NoParent ? NoParent : base + t.parentLocal;
      writeRecord(base + k, t.lx, t.ly, t.lz, t.localRadius, t.lnx, t.lny, t.lnz, slot, 1 + vIdx, parent, t.level, t.finest, true, t.spacing);
    }
    return { floatOffset: base * SurfelRecordFloats, floatCount: templateCount * SurfelRecordFloats };
  }
  for (let v = 0; v < vehicleCount; v++) {
    writeVehicleInstanceRecords(v, lobby.vehicles[v]);
  }

  /*--------------------------------------------------------------------------------------------------------------------------------
    3. Static sparse per-level cell pools
  --------------------------------------------------------------------------------------------------------------------------------*/
  const levelCellMaps = [];
  let poolEntries = 0;
  let maxCellOccupancy = 0;
  const levelLists = [];
  for (let L = 0; L < SurfelLodLevels; L++) {
    levelLists.push(new Map());
  }
  for (const chunk of staticChunks) {
    const map = levelLists[chunk.level];
    const cellSize = lodCellSize(chunk.level);
    for (let i = 0; i < chunk.surfels.length; i++) {
      const s = chunk.surfels[i];
      const idx = chunk.base + i;
      forEachOverlappedCell(s.lx, s.ly, s.lz, s.localRadius, s.lnx, s.lny, s.lnz, cellSize, null, null, (x, y, z) => {
        const key = packWorldCellKey(x, y, z);
        let arr = map.get(key);
        if (!arr) { arr = []; map.set(key, arr); }
        arr.push(idx);
      });
    }
  }
  for (let L = 0; L < SurfelLodLevels; L++) {
    for (const arr of levelLists[L].values()) {
      poolEntries += arr.length;
    }
  }

  // Vehicle local grids
  const vehicleGrids = buildVehicleLocalGrids(vehicleTemplate);
  let vehicleHeaderWords = 0;
  let vehicleEntries = 0;
  for (const g of vehicleGrids) {
    vehicleHeaderWords += g.cellCount * 2;
    for (const l of g.lists) if (l) vehicleEntries += l.length;
  }

  // Layout: [clip headers][vehicle grid headers][static pools][vehicle pools]
  const vehicleHeaderBase = ClipmapHeaderWords;
  const staticPoolBase = vehicleHeaderBase + vehicleHeaderWords;
  const vehiclePoolBase = staticPoolBase + poolEntries;
  const totalGridWords = vehiclePoolBase + vehicleEntries;
  const gridWords = new Uint32Array(totalGridWords);

  let cursor = staticPoolBase;
  for (let L = 0; L < SurfelLodLevels; L++) {
    const cellMap = new Map();
    for (const [key, arr] of levelLists[L]) {
      cellMap.set(key, [cursor, arr.length]);
      for (let k = 0; k < arr.length; k++) gridWords[cursor + k] = arr[k];
      cursor += arr.length;
      if (arr.length > maxCellOccupancy) maxCellOccupancy = arr.length;
    }
    levelCellMaps.push(cellMap);
  }

  let vhCursor = vehicleHeaderBase;
  let vpCursor = vehiclePoolBase;
  const vehicleGridMeta = [];
  for (const g of vehicleGrids) {
    vehicleGridMeta.push({
      originWorld: g.originWorld,
      cellSize: g.cellSize,
      dims: g.dims,
      headerWordOffset: vhCursor,
    });
    for (let c = 0; c < g.cellCount; c++) {
      const l = g.lists[c];
      const cnt = l ? l.length : 0;
      gridWords[vhCursor + c * 2] = vpCursor;
      gridWords[vhCursor + c * 2 + 1] = cnt;
      if (cnt) {
        for (let k = 0; k < cnt; k++) gridWords[vpCursor + k] = l[k];
        vpCursor += cnt;
        if (cnt > maxCellOccupancy) maxCellOccupancy = cnt;
      }
    }
    vhCursor += g.cellCount * 2;
  }

  // Vehicle LOD bounds (local, unscaled) for per-instance activation
  let vmn = [1e9, 1e9, 1e9], vmx = [-1e9, -1e9, -1e9];
  for (const s of vehicleTemplate.surfels) {
    vmn = [Math.min(vmn[0], s.lx), Math.min(vmn[1], s.ly), Math.min(vmn[2], s.lz)];
    vmx = [Math.max(vmx[0], s.lx), Math.max(vmx[1], s.ly), Math.max(vmx[2], s.lz)];
  }

  return {
    totalSurfels,
    staticCount,
    vehicleCount,
    templateCount,
    levelCounts,
    vehicleLevelRanges: vehicleTemplate.levelRanges,
    vehicleLocalBounds: { min: vmn, max: vmx },
    geometryF32,
    staticPos,
    staticRadius,
    staticLevel,
    levelCellMaps,
    gridWords,
    vehicleGridMeta,
    poolEntries: poolEntries + vehicleEntries,
    maxCellOccupancy,
    objectBreakdown,
    writeVehicleInstanceRecords,
  };
}
