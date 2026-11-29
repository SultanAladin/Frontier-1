/*====================================================================================================================================
                                                      ADAPTIVESURFELCLIPMAP.JS
====================================================================================================================================*/
// Camera-Adaptive Surfel LOD ("Nanite-style" Surfel Refinement) streamed through a Toroidal Surfel Clipmap.
//
// Concept
//   The existing World Surfel Lattice (WorldSurfelCompiler.js) is the always-resident, world-complete BASE level that carries all
//   multi-bounce transport. On top of it, a stack of camera-centred REFINEMENT levels l = 0 .. L-1 subdivides surfels near the
//   camera:
//
//        spacing(l) = finestSpacing * 2^l            (L0 finest, every coarser level doubles spacing — like a Nanite LOD cut)
//        brick(l)   = 8 x 8 x 8 lattice voxels        (8 * spacing(l) metres per edge)
//        window(l)  = N x N x N bricks around the camera, addressed TOROIDALLY: brick (bx,by,bz) lives in table slot
//                     (bx mod N, by mod N, bz mod N). When the camera crosses a brick boundary only the one slab of slots whose
//                     congruent brick changed is evicted & regenerated — every other brick (and its converged irradiance) stays
//                     resident in place, exactly like a texture clipmap.
//
//   Because window extent and surfel spacing both scale by 2^l, each level holds roughly the same number of surfels and the
//   projected surfel size on screen stays ~constant (constant screen-space error) — near surfaces get small surfels, far
//   surfaces get large ones, and everything beyond the coarsest window falls back to the base lattice.
//
// Streaming & memory
//   Bricks are generated on the CPU on demand (clip each triangle to the brick box, lattice-sample, bucket by voxel + normal) under a
//   per-frame millisecond budget, nearest-first and finest-level-first. Surfels are stored in a fixed pool of 32-surfel pages that is
//   appended to the base surfel buffers on the GPU, so memory is bounded regardless of world size.
//
// GPU side (see SurfelClipmapGrid.wgsl / SurfelClipmapRefine.wgsl / CommonSurfelCloud.wgsl)
//   - A per-level toroidal CSR cell grid (cell = 2 * spacing) is rebuilt with GPU atomics + prefix sum whenever bricks stream.
//   - Refinement surfels act as a high-resolution final gather: they trace BVH4 rays and read multi-bounce radiance from the base
//     lattice at hit points. New surfels inherit irradiance from the base lattice and fade in by maturity (no popping).
//   - Primary pixels gather fine -> coarse with smooth box-fade bands and coverage-confidence fall-through to the base lattice.

import { MaterialFlag } from "../Levels/StudioMaterialPalette.js";

export const ClipmapMaxLevels   = 4;
export const ClipmapPageSize    = 32;
export const ClipmapBrickVoxels = 8;    // brick edge = 8 lattice voxels
export const ClipmapCellsPerBrick = 4;  // grid cell edge = 2 lattice voxels
export const ClipmapRadiusToSpacing = 2.3;
export const ClipmapGridScratchWords = 1040; // [0..16) misc counters, [16..1040) prefix-sum block totals
export const ClipmapEntriesPerSlot = 24;
export const ClipmapFloatsPerSurfel = 12;

const MaxPerVoxel = 4;
const TriBinSize = 2.0;
const HysteresisBricks = 0.25;

const _u32Scratch = new Uint32Array(1);
const _f32Scratch = new Float32Array(_u32Scratch.buffer);
function packMetaF32(matSlot, instanceIdx) {
  _u32Scratch[0] = ((matSlot & 0xffff) | ((instanceIdx & 0xffff) << 16)) >>> 0;
  return _f32Scratch[0];
}

function normalBucket6(nx, ny, nz) {
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
  if (ax >= ay && ax >= az) return nx >= 0.0 ? 0 : 1;
  if (ay >= ax && ay >= az) return ny >= 0.0 ? 2 : 3;
  return nz >= 0.0 ? 4 : 5;
}

function binKey(ix, iy, iz) {
  return ((ix + 4096) * 8192 + (iy + 4096)) * 8192 + (iz + 4096);
}

const posMod = (a, n) => ((a % n) + n) % n;

/** Conservative triangle-plane vs AABB separating-axis test along the triangle normal. */
function planeOverlapsBox(nx, ny, nz, d, cx, cy, cz, hx, hy, hz) {
  const r = hx * Math.abs(nx) + hy * Math.abs(ny) + hz * Math.abs(nz);
  const s = nx * cx + ny * cy + nz * cz - d;
  return Math.abs(s) <= r;
}

export class AdaptiveSurfelClipmap {
  constructor({ poolPages = 3072, levels = 3, finestSpacing = 0.12, windowBricks = 10 } = {}) {
    this.poolPages = poolPages;
    this.poolCapacity = poolPages * ClipmapPageSize;
    this.poolGeometryF32 = new Float32Array(this.poolCapacity * ClipmapFloatsPerSurfel);
    this.levelCount = 0;
    this.finestSpacing = 0.12;
    this.windowBricks = 10;
    this.lobby = null;
    this.bins = null;
    this.triSkip = null;
    this._stamp = null;
    this._stampId = 1;
    this.configure({ levels, finestSpacing, windowBricks });
  }

  /** Returns true when the GPU grid layout (levels x window) changed and the grid buffer must be re-allocated. */
  configure({ levels = this.levelCount, finestSpacing = this.finestSpacing, windowBricks = this.windowBricks } = {}) {
    const L = Math.max(0, Math.min(ClipmapMaxLevels, Math.round(levels)));
    const s0 = Math.max(0.04, Math.min(0.40, Number(finestSpacing) || 0.12));
    let nb = Math.max(8, Math.min(16, Math.round(windowBricks)));
    if (nb & 1) nb += 1;
    const layoutChanged = L !== this.levelCount || nb !== this.windowBricks || !this.levels;
    const spacingChanged = Math.abs(s0 - this.finestSpacing) > 1e-6;
    this.levelCount = L;
    this.finestSpacing = s0;
    this.windowBricks = nb;
    this.gridDim = nb * ClipmapCellsPerBrick;
    this.cellsPerLevel = this.gridDim * this.gridDim * this.gridDim;
    if (layoutChanged || spacingChanged) {
      this._rebuildLevelTables();
    }
    return layoutChanged;
  }

  /** Total u32 words for the pool region of the shared surfel grid buffer (scratch + per-level CSR headers + entries). */
  get gridWordCount() {
    const cells = Math.max(1, this.levelCount) * this.cellsPerLevel;
    return ClipmapGridScratchWords + cells * 2 + this.poolCapacity * ClipmapEntriesPerSlot;
  }

  get gridHeaderWords() {
    return Math.max(1, this.levelCount) * this.cellsPerLevel * 2;
  }

  get gridEntryCapWords() {
    return this.gridWordCount - ClipmapGridScratchWords - this.gridHeaderWords;
  }

  get totalCells() {
    return Math.max(1, this.levelCount) * this.cellsPerLevel;
  }

  _rebuildLevelTables() {
    // Free everything that was resident
    if (this.levels) {
      for (const lv of this.levels) {
        for (const e of lv.table) this._freeEntryPages(e);
      }
    }
    this.freePages = [];
    for (let p = this.poolPages - 1; p >= 0; p--) this.freePages.push(p);
    this.poolGeometryF32.fill(0);
    this.dirtyPages = new Set();
    this.freshPages = new Set();
    for (let p = 0; p < this.poolPages; p++) this.dirtyPages.add(p);
    this.queue = [];
    this.queueNeedsSort = false;
    this.gridDirty = true;
    this.poolFull = false;

    const nb = this.windowBricks;
    this.levels = [];
    for (let l = 0; l < this.levelCount; l++) {
      const spacing = this.finestSpacing * Math.pow(2, l);
      const table = new Array(nb * nb * nb);
      for (let i = 0; i < table.length; i++) {
        table[i] = { level: l, bx: 0, by: 0, bz: 0, pages: [], count: 0, state: 0 };
      }
      this.levels.push({
        index: l,
        spacing,
        brickSize: spacing * ClipmapBrickVoxels,
        cellSize: spacing * (ClipmapBrickVoxels / ClipmapCellsPerBrick),
        radius: spacing * ClipmapRadiusToSpacing,
        center: null,
        windowMin: [0, 0, 0],
        table,
        residentSurfels: 0,
        residentBricks: 0,
      });
    }
    this.cameraPos = [0, 0, 0];
  }

  /** Binds a lobby: builds a static triangle bin hash for brick generation and resets all streamed levels. */
  attachLobby(lobby) {
    this.lobby = lobby;
    const mesh = lobby.staticMesh;
    const mats = lobby.materials.materials;
    const triCount = mesh.triangleCount;
    const pos = mesh.positions;
    this.triSkip = new Uint8Array(triCount);
    this._stamp = new Uint32Array(triCount);
    this._stampId = 1;
    const bins = new Map();
    const inv = 1.0 / TriBinSize;
    const hb = TriBinSize * 0.5;

    for (let t = 0; t < triCount; t++) {
      const slot = mesh.materialSlots[t];
      const mat = slot < mats.length ? mats[slot] : null;
      if (mat && (mat.flags & (MaterialFlag.SkyDome | MaterialFlag.ThinDielectric))) {
        this.triSkip[t] = 1;
        continue;
      }
      const p = t * 9;
      const ax = pos[p], ay = pos[p + 1], az = pos[p + 2];
      const bx = pos[p + 3], by = pos[p + 4], bz = pos[p + 5];
      const cx = pos[p + 6], cy = pos[p + 7], cz = pos[p + 8];
      const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
      const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
      let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      const nl = Math.hypot(nx, ny, nz);
      if (nl < 1e-12) { this.triSkip[t] = 1; continue; }
      nx /= nl; ny /= nl; nz /= nl;
      const d = nx * ax + ny * ay + nz * az;

      const x0 = Math.floor(Math.min(ax, bx, cx) * inv), x1 = Math.floor(Math.max(ax, bx, cx) * inv);
      const y0 = Math.floor(Math.min(ay, by, cy) * inv), y1 = Math.floor(Math.max(ay, by, cy) * inv);
      const z0 = Math.floor(Math.min(az, bz, cz) * inv), z1 = Math.floor(Math.max(az, bz, cz) * inv);
      const single = x0 === x1 && y0 === y1 && z0 === z1;
      for (let z = z0; z <= z1; z++) {
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            if (!single && !planeOverlapsBox(nx, ny, nz, d, (x + 0.5) * TriBinSize, (y + 0.5) * TriBinSize, (z + 0.5) * TriBinSize, hb, hb, hb)) {
              continue;
            }
            const k = binKey(x, y, z);
            let list = bins.get(k);
            if (!list) { list = []; bins.set(k, list); }
            list.push(t);
          }
        }
      }
    }
    this.bins = bins;
    this._rebuildLevelTables();
  }

  /** Releases every resident brick so the clipmap refills from scratch (e.g. after a camera cut or lobby edit). */
  resetResidency() {
    this._rebuildLevelTables();
  }

  _freeEntryPages(e) {
    if (!e.pages.length) { e.count = 0; return; }
    for (const pg of e.pages) {
      this.poolGeometryF32.fill(0, pg * ClipmapPageSize * ClipmapFloatsPerSurfel, (pg + 1) * ClipmapPageSize * ClipmapFloatsPerSurfel);
      this.dirtyPages.add(pg);
      this.freshPages.delete(pg);
      this.freePages.push(pg);
    }
    if (this.levels && this.levels[e.level]) {
      this.levels[e.level].residentSurfels -= e.count;
      this.levels[e.level].residentBricks -= 1;
    }
    e.pages = [];
    e.count = 0;
    this.poolFull = false;
  }

  /**
   * Toroidal scroll + budgeted streaming. Returns true if GPU pool/grid data changed this frame.
   */
  update(cameraPos, budgetMs = 4.0) {
    if (!this.lobby || this.levelCount === 0) return false;
    this.cameraPos = [cameraPos[0], cameraPos[1], cameraPos[2]];
    const nb = this.windowBricks;
    const half = nb / 2;

    for (const lv of this.levels) {
      const b = lv.brickSize;
      let moved = false;
      if (!lv.center) {
        lv.center = [Math.floor(cameraPos[0] / b), Math.floor(cameraPos[1] / b), Math.floor(cameraPos[2] / b)];
        moved = true;
      } else {
        for (let a = 0; a < 3; a++) {
          const lo = (lv.center[a] - HysteresisBricks) * b;
          const hi = (lv.center[a] + 1 + HysteresisBricks) * b;
          if (cameraPos[a] < lo || cameraPos[a] >= hi) {
            lv.center[a] = Math.floor(cameraPos[a] / b);
            moved = true;
          }
        }
      }
      if (!moved) continue;

      // Toroidal window scroll: only slots whose congruent brick changed get evicted + re-queued
      lv.windowMin = [lv.center[0] - half, lv.center[1] - half, lv.center[2] - half];
      const [wx0, wy0, wz0] = lv.windowMin;
      for (let iz = 0; iz < nb; iz++) {
        const wz = wz0 + posMod(iz - wz0, nb);
        for (let iy = 0; iy < nb; iy++) {
          const wy = wy0 + posMod(iy - wy0, nb);
          for (let ix = 0; ix < nb; ix++) {
            const wx = wx0 + posMod(ix - wx0, nb);
            const e = lv.table[(iz * nb + iy) * nb + ix];
            if (e.state !== 0 && e.bx === wx && e.by === wy && e.bz === wz) continue;
            if (e.state === 2) this._freeEntryPages(e);
            if (e.state !== 1) this.queue.push(e);
            e.bx = wx; e.by = wy; e.bz = wz;
            e.state = 1;
          }
        }
      }
      this.gridDirty = true;
      this.queueNeedsSort = true;
    }

    // Budgeted nearest-first, finest-first brick generation
    if (this.queue.length) {
      if (this.queueNeedsSort) {
        const [cx, cy, cz] = cameraPos;
        for (const e of this.queue) {
          const bs = this.levels[e.level].brickSize;
          const dx = (e.bx + 0.5) * bs - cx, dy = (e.by + 0.5) * bs - cy, dz = (e.bz + 0.5) * bs - cz;
          e._prio = e.level * 1e6 + Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / bs;
        }
        this.queue.sort((a, b) => b._prio - a._prio); // pop() from the end = highest priority
        this.queueNeedsSort = false;
      }
      const t0 = performance.now();
      while (this.queue.length) {
        const e = this.queue[this.queue.length - 1];
        if (e.state !== 1) { this.queue.pop(); continue; }
        const lv = this.levels[e.level];
        const surfels = this._generateBrick(lv, e.bx, e.by, e.bz);
        const needPages = Math.ceil(surfels.count / ClipmapPageSize);
        if (needPages > this.freePages.length) {
          this.poolFull = true;
          break; // graceful: region falls back to coarser levels via coverage confidence
        }
        this.queue.pop();
        this._commitBrick(e, lv, surfels, needPages);
        if (performance.now() - t0 > budgetMs) break;
      }
    }

    const changed = this.gridDirty || this.dirtyPages.size > 0;
    return changed;
  }

  _commitBrick(e, lv, surfels, needPages) {
    const mats = this.lobby.materials.materials;
    const g = this.poolGeometryF32;
    e.pages = [];
    for (let i = 0; i < needPages; i++) {
      const pg = this.freePages.pop();
      e.pages.push(pg);
      this.dirtyPages.add(pg);
      this.freshPages.add(pg);
    }
    const d = surfels.data;
    for (let i = 0; i < surfels.count; i++) {
      const pg = e.pages[(i / ClipmapPageSize) | 0];
      const slot = pg * ClipmapPageSize + (i % ClipmapPageSize);
      const o = slot * ClipmapFloatsPerSurfel;
      const s = i * 7;
      const matSlot = surfels.slots[i];
      const mat = mats[matSlot] || mats[0];
      const diffScale = 1.0 - (mat.metalness || 0.0) * 0.92;
      g[o + 0] = d[s + 0];
      g[o + 1] = d[s + 1];
      g[o + 2] = d[s + 2];
      g[o + 3] = lv.radius;
      g[o + 4] = d[s + 3];
      g[o + 5] = d[s + 4];
      g[o + 6] = d[s + 5];
      g[o + 7] = lv.index;          // refinement level (base lattice stores roughness here)
      g[o + 8] = mat.albedo[0] * diffScale;
      g[o + 9] = mat.albedo[1] * diffScale;
      g[o + 10] = mat.albedo[2] * diffScale;
      g[o + 11] = packMetaF32(matSlot, 0);
    }
    e.count = surfels.count;
    e.state = 2;
    lv.residentSurfels += surfels.count;
    lv.residentBricks += 1;
    this.gridDirty = true;
  }

  /**
   * Generates the refinement surfels owned by one brick: every static triangle overlapping the brick is clipped to the brick box
   * (barycentric Sutherland–Hodgman), lattice-sampled finer than the level spacing, and bucketed into (voxel, signed-axis normal)
   * cells with area-weighted centroid/normal — the same zero-gap rules as the base lattice compiler.
   */
  _generateBrick(lv, bx, by, bz) {
    const s = lv.spacing;
    const bsz = lv.brickSize;
    const minX = bx * bsz, minY = by * bsz, minZ = bz * bsz;
    const maxX = minX + bsz, maxY = minY + bsz, maxZ = minZ + bsz;
    const hx = bsz * 0.5;
    const ccx = minX + hx, ccy = minY + hx, ccz = minZ + hx;
    const vx0 = bx * ClipmapBrickVoxels, vy0 = by * ClipmapBrickVoxels, vz0 = bz * ClipmapBrickVoxels;
    const invS = 1.0 / s;

    const mesh = this.lobby.staticMesh;
    const pos = mesh.positions;
    const nrm = mesh.normals;

    // Gather candidate triangles from bins
    const stampId = ++this._stampId;
    if (stampId >= 0xfffffff0) { this._stamp.fill(0); this._stampId = 1; }
    const cand = [];
    const inv = 1.0 / TriBinSize;
    const bx0 = Math.floor(minX * inv), bx1 = Math.floor((maxX - 1e-6) * inv);
    const by0 = Math.floor(minY * inv), by1 = Math.floor((maxY - 1e-6) * inv);
    const bz0 = Math.floor(minZ * inv), bz1 = Math.floor((maxZ - 1e-6) * inv);
    for (let z = bz0; z <= bz1; z++) {
      for (let y = by0; y <= by1; y++) {
        for (let x = bx0; x <= bx1; x++) {
          const list = this.bins.get(binKey(x, y, z));
          if (!list) continue;
          for (let i = 0; i < list.length; i++) {
            const t = list[i];
            if (this._stamp[t] === this._stampId) continue;
            this._stamp[t] = this._stampId;
            cand.push(t);
          }
        }
      }
    }

    const voxelMap = new Map();
    const subStep = s * 0.68;
    // polygon buffers in barycentric (u, v) of the source triangle
    let pu = new Float64Array(12), pv = new Float64Array(12);
    let qu = new Float64Array(12), qv = new Float64Array(12);
    const bounds = [minX, maxX, minY, maxY, minZ, maxZ];

    for (let ci = 0; ci < cand.length; ci++) {
      const t = cand[ci];
      const p = t * 9;
      const ax = pos[p], ay = pos[p + 1], az = pos[p + 2];
      const e1x = pos[p + 3] - ax, e1y = pos[p + 4] - ay, e1z = pos[p + 5] - az;
      const e2x = pos[p + 6] - ax, e2y = pos[p + 7] - ay, e2z = pos[p + 8] - az;

      // AABB reject
      if (Math.max(ax, ax + e1x, ax + e2x) < minX || Math.min(ax, ax + e1x, ax + e2x) > maxX) continue;
      if (Math.max(ay, ay + e1y, ay + e2y) < minY || Math.min(ay, ay + e1y, ay + e2y) > maxY) continue;
      if (Math.max(az, az + e1z, az + e2z) < minZ || Math.min(az, az + e1z, az + e2z) > maxZ) continue;

      let fnx = e1y * e2z - e1z * e2y, fny = e1z * e2x - e1x * e2z, fnz = e1x * e2y - e1y * e2x;
      const fl = Math.hypot(fnx, fny, fnz);
      if (fl < 1e-12) continue;
      fnx /= fl; fny /= fl; fnz /= fl;
      if (!planeOverlapsBox(fnx, fny, fnz, fnx * ax + fny * ay + fnz * az, ccx, ccy, ccz, hx, hx, hx)) continue;

      // Clip triangle (bary polygon) against the 6 brick planes
      let n = 3;
      pu[0] = 0; pv[0] = 0;
      pu[1] = 1; pv[1] = 0;
      pu[2] = 0; pv[2] = 1;
      const A = [ax, ay, az], E1 = [e1x, e1y, e1z], E2 = [e2x, e2y, e2z];
      for (let plane = 0; plane < 6 && n >= 3; plane++) {
        const axis = plane >> 1;
        const isMax = (plane & 1) === 1;
        const bound = bounds[plane];
        const a0 = A[axis], a1 = E1[axis], a2 = E2[axis];
        let m = 0;
        for (let k = 0; k < n; k++) {
          const k2 = (k + 1) % n;
          const valA = a0 + pu[k] * a1 + pv[k] * a2;
          const valB = a0 + pu[k2] * a1 + pv[k2] * a2;
          const dA = isMax ? bound - valA : valA - bound;
          const dB = isMax ? bound - valB : valB - bound;
          if (dA >= 0) { qu[m] = pu[k]; qv[m] = pv[k]; m++; }
          if ((dA >= 0) !== (dB >= 0)) {
            const tt = dA / (dA - dB);
            qu[m] = pu[k] + (pu[k2] - pu[k]) * tt;
            qv[m] = pv[k] + (pv[k2] - pv[k]) * tt;
            m++;
          }
        }
        const tu = pu; pu = qu; qu = tu;
        const tv = pv; pv = qv; qv = tv;
        n = m;
      }
      if (n < 3) continue;

      const slot = mesh.materialSlots[t];
      const an0 = nrm[p], an1 = nrm[p + 1], an2 = nrm[p + 2];
      const bn0 = nrm[p + 3], bn1 = nrm[p + 4], bn2 = nrm[p + 5];
      const cn0 = nrm[p + 6], cn1 = nrm[p + 7], cn2 = nrm[p + 8];

      // Fan-triangulate the clipped polygon and lattice-sample every sub-triangle
      for (let k = 1; k < n - 1; k++) {
        const u0 = pu[0], v0 = pv[0];
        const u1 = pu[k], v1 = pv[k];
        const u2 = pu[k + 1], v2 = pv[k + 1];
        const s1u = u1 - u0, s1v = v1 - v0;
        const s2u = u2 - u0, s2v = v2 - v0;
        // world-space sub-edges
        const w1x = s1u * e1x + s1v * e2x, w1y = s1u * e1y + s1v * e2y, w1z = s1u * e1z + s1v * e2z;
        const w2x = s2u * e1x + s2v * e2x, w2y = s2u * e1y + s2v * e2y, w2z = s2u * e1z + s2v * e2z;
        const cxp = w1y * w2z - w1z * w2y, cyp = w1z * w2x - w1x * w2z, czp = w1x * w2y - w1y * w2x;
        const subArea = 0.5 * Math.hypot(cxp, cyp, czp);
        if (subArea <= 1e-10) continue;
        const maxEdge = Math.max(
          Math.hypot(w1x, w1y, w1z),
          Math.hypot(w2x, w2y, w2z),
          Math.hypot(w2x - w1x, w2y - w1y, w2z - w1z)
        );
        const nSub = Math.min(48, Math.max(1, Math.ceil(maxEdge / subStep)));
        const sampleWeight = subArea / (nSub * nSub);

        for (let i = 0; i < nSub; i++) {
          for (let j = 0; j < nSub - i; j++) {
            const passes = (i + j < nSub - 1) ? 2 : 1;
            for (let pass = 0; pass < passes; pass++) {
              const off = pass === 0 ? 1.0 / 3.0 : 2.0 / 3.0;
              const a = (i + off) / nSub;
              const bb = (j + off) / nSub;
              const uu = u0 + a * s1u + bb * s2u;
              const vv = v0 + a * s1v + bb * s2v;
              const ww = 1.0 - uu - vv;
              const sx = ax + uu * e1x + vv * e2x;
              const sy = ay + uu * e1y + vv * e2y;
              const sz = az + uu * e1z + vv * e2z;
              const lvx = Math.floor(sx * invS) - vx0;
              const lvy = Math.floor(sy * invS) - vy0;
              const lvz = Math.floor(sz * invS) - vz0;
              if (lvx < 0 || lvy < 0 || lvz < 0 || lvx >= 8 || lvy >= 8 || lvz >= 8) continue;

              let snx = ww * an0 + uu * bn0 + vv * cn0;
              let sny = ww * an1 + uu * bn1 + vv * cn1;
              let snz = ww * an2 + uu * bn2 + vv * cn2;
              const snl = Math.hypot(snx, sny, snz);
              if (snl > 1e-5) { snx /= snl; sny /= snl; snz /= snl; } else { snx = fnx; sny = fny; snz = fnz; }

              const key = (lvz * 8 + lvy) * 8 + lvx;
              const nb = normalBucket6(snx, sny, snz);
              let list = voxelMap.get(key);
              let match = null;
              if (!list) {
                list = [];
                voxelMap.set(key, list);
              } else {
                for (let q = 0; q < list.length; q++) {
                  if (list[q].nb === nb) { match = list[q]; break; }
                }
              }
              if (!match) {
                if (list.length < MaxPerVoxel) {
                  match = { nb, w: 0, px: 0, py: 0, pz: 0, nx: 0, ny: 0, nz: 0, bestW: -1, slot, outer: -Infinity };
                  list.push(match);
                } else {
                  let bestDot = -2.0;
                  match = list[0];
                  for (let q = 0; q < list.length; q++) {
                    const c = list[q];
                    const dd = c.nx * snx + c.ny * sny + c.nz * snz;
                    if (dd > bestDot) { bestDot = dd; match = c; }
                  }
                }
              }
              // Track the outermost layer along the bucket's signed axis (stacked coplanar slabs -> keep the exposed one)
              const along = (match.nb & 1 ? -1 : 1) * (match.nb < 2 ? sx : (match.nb < 4 ? sy : sz));
              if (along > match.outer) match.outer = along;
              match.w += sampleWeight;
              match.px += sx * sampleWeight;
              match.py += sy * sampleWeight;
              match.pz += sz * sampleWeight;
              match.nx += snx * sampleWeight;
              match.ny += sny * sampleWeight;
              match.nz += snz * sampleWeight;
              if (sampleWeight > match.bestW) { match.bestW = sampleWeight; match.slot = slot; }
            }
          }
        }
      }
    }

    // Flatten (drop vanishing slivers that would only add noise)
    let count = 0;
    for (const list of voxelMap.values()) count += list.length;
    const data = new Float32Array(count * 7);
    const slots = new Uint16Array(count);
    const minW = s * s * 0.02;
    let o = 0;
    for (const list of voxelMap.values()) {
      for (const b of list) {
        if (b.w < minW) continue;
        const iw = 1.0 / b.w;
        const nl = Math.hypot(b.nx, b.ny, b.nz) || 1.0;
        const c = [b.px * iw, b.py * iw, b.pz * iw];
        // Snap the centroid onto the outermost sampled layer along the bucket axis. When a hidden slab sits a few cm under a
        // visible one (e.g. studio floor under the cyclorama floor) both fall in the same voxel; area-averaging would bury the
        // surfel *between* them and its rays would start underneath the visible surface.
        const axis = b.nb >> 1;
        const sign = (b.nb & 1) ? -1 : 1;
        const lift = b.outer - sign * c[axis];
        if (lift > 0 && lift < s) c[axis] += sign * lift;
        data[o * 7 + 0] = c[0];
        data[o * 7 + 1] = c[1];
        data[o * 7 + 2] = c[2];
        data[o * 7 + 3] = b.nx / nl;
        data[o * 7 + 4] = b.ny / nl;
        data[o * 7 + 5] = b.nz / nl;
        slots[o] = b.slot;
        o++;
      }
    }
    return { count: o, data, slots };
  }

  /** Returns sorted runs [{first, count, fresh}] of pages that must be uploaded, and clears the dirty sets. */
  consumeDirtyPageRuns() {
    if (!this.dirtyPages.size) return [];
    const pages = Array.from(this.dirtyPages).sort((a, b) => a - b);
    const runs = [];
    let cur = null;
    for (const pg of pages) {
      const fresh = this.freshPages.has(pg);
      if (cur && pg === cur.first + cur.count && fresh === cur.fresh) {
        cur.count++;
      } else {
        cur = { first: pg, count: 1, fresh };
        runs.push(cur);
      }
    }
    this.dirtyPages.clear();
    this.freshPages.clear();
    return runs;
  }

  markAllPagesDirty() {
    for (let p = 0; p < this.poolPages; p++) this.dirtyPages.add(p);
    this.gridDirty = true;
  }

  /**
   * Writes ClipMeta / ClipMeta2 / ClipLevels uniforms.
   *   ClipLevels[3l+0] = (cellMin.xyz, cellSize)
   *   ClipLevels[3l+1] = (camera.xyz, spacing)
   *   ClipLevels[3l+2] = (fadeStart, fadeEnd, levelCellBase, radius)
   */
  writeUniforms(f32, u32, vec4Base, { enabled, poolGridWordOffset, poolBaseIndex, raysPerSurfel = 2 }) {
    const active = enabled && this.lobby && this.levelCount > 0;
    const o = vec4Base * 4;
    u32[o + 0] = active ? this.levelCount : 0;
    u32[o + 1] = poolGridWordOffset >>> 0;
    u32[o + 2] = poolBaseIndex >>> 0;
    u32[o + 3] = this.poolCapacity >>> 0;
    u32[o + 4] = this.gridDim >>> 0;
    u32[o + 5] = this.cellsPerLevel >>> 0;
    u32[o + 6] = this.gridEntryCapWords >>> 0;
    // Flags: bit0 = enabled, bits 8..15 = steady-state refinement rays per surfel update
    u32[o + 7] = (active ? 1 : 0) | ((Math.max(1, Math.min(16, Math.round(raysPerSurfel))) & 0xff) << 8);
    const nb = this.windowBricks;
    for (let l = 0; l < ClipmapMaxLevels; l++) {
      const b = o + 8 + l * 12;
      const lv = this.levels && this.levels[l];
      if (!active || !lv || !lv.center) {
        for (let k = 0; k < 12; k++) f32[b + k] = 0;
        continue;
      }
      f32[b + 0] = lv.windowMin[0] * ClipmapCellsPerBrick;
      f32[b + 1] = lv.windowMin[1] * ClipmapCellsPerBrick;
      f32[b + 2] = lv.windowMin[2] * ClipmapCellsPerBrick;
      f32[b + 3] = lv.cellSize;
      f32[b + 4] = this.cameraPos[0];
      f32[b + 5] = this.cameraPos[1];
      f32[b + 6] = this.cameraPos[2];
      f32[b + 7] = lv.spacing;
      // Full weight up to fadeStart, smooth fade to 0 at fadeEnd (always inside resident window given hysteresis)
      const fadeEnd = (nb / 2 - 1 - HysteresisBricks - 0.05) * lv.brickSize;
      f32[b + 8] = fadeEnd - lv.brickSize;
      f32[b + 9] = fadeEnd;
      f32[b + 10] = l * this.cellsPerLevel;
      f32[b + 11] = lv.radius;
    }
  }

  getStats() {
    const perLevel = (this.levels || []).map((lv) => ({
      level: lv.index,
      spacing: lv.spacing,
      surfels: lv.residentSurfels,
      bricks: lv.residentBricks,
      fadeEnd: (this.windowBricks / 2 - 1 - HysteresisBricks - 0.05) * lv.brickSize,
    }));
    const usedPages = this.poolPages - (this.freePages ? this.freePages.length : this.poolPages);
    return {
      levels: this.levelCount,
      perLevel,
      residentSurfels: perLevel.reduce((a, b) => a + b.surfels, 0),
      usedPages,
      poolPages: this.poolPages,
      queued: this.queue ? this.queue.filter((e) => e.state === 1).length : 0,
      poolFull: !!this.poolFull,
    };
  }
}
