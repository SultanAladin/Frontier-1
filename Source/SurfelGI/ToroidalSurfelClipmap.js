/*====================================================================================================================================
                                                       TOROIDALSURFELCLIPMAP.JS
====================================================================================================================================*/
// Camera-Centred Toroidal Surfel Clipmap (6 levels x 32 x 16 x 32 cells) + Distance-Adaptive Active Surfel Set.
//
// Level L covers a window of ClipmapDims cells of size c_L = 0.5 m * 2^L around the LOD centre (normally the camera),
// i.e. ±7.5 m (L0) … ±240 m (L5) horizontally. Each level only ever references surfels of LOD level L, so the ring
// structure *is* the screen-space-error LOD metric: surfel spacing ≈ distance / 30 everywhere in view.
//
// Toroidal addressing: world cell (x, y, z) lives in slot (x mod Dx, y mod Dy, z mod Dz). When the camera crosses a
// cell boundary only the slab(s) of newly-entered cells are rewritten — every other slot keeps its header. Headers are
// (offset, count) pointers into the immutable per-level sparse pools built by WorldSurfelCompiler, so a scroll is pure
// page-table work: no surfel lists are copied, sorted or re-splatted, and the GPU sees only a few KB of header writes.
//
// Active set: every frame the GPU radiosity pass only integrates surfels whose level window currently contains them
// (+ the always-on coarsest level, which acts as the warm fallback / parent prior for freshly activated fine surfels).

import {
  SurfelLodLevels,
  ClipmapDims,
  ClipmapCellsPerLevel,
  ClipmapHeaderWords,
  VehicleLodLevels,
  lodCellSize,
  packWorldCellKey,
} from "./WorldSurfelCompiler.js";

const UnsetOrigin = -0x7fffffff;

export class ToroidalSurfelClipmap {
  constructor(hierarchy) {
    this.h = hierarchy;
    this.headerWords = new Uint32Array(ClipmapHeaderWords);
    this.origins = new Int32Array(SurfelLodLevels * 3).fill(UnsetOrigin);
    this.levelUniforms = new Float32Array(SurfelLodLevels * 4); // (originCell.xyz, cellSize) per level
    this.activeList = new Uint32Array(Math.max(1, hierarchy.totalSurfels));
    this.activeCount = 0;
    this.activePerLevel = new Array(SurfelLodLevels).fill(0);
    this.activeVehicle = 0;
    this.stats = {
      scrollEvents: 0,
      lastSlabCells: 0,
      totalSlabCells: 0,
      fullRebuilds: 0,
      lastDirtyBytes: 0,
    };
    for (let L = 0; L < SurfelLodLevels; L++) {
      this.levelUniforms[L * 4 + 3] = lodCellSize(L);
    }
  }

  /** Usable LOD radius per axis (m) of level L — one cell of guard band so u < 1 always lies inside the window. */
  static levelRadius(L, lodScale = 1.0) {
    const c = lodCellSize(L);
    return [
      (ClipmapDims[0] * 0.5 - 1.0) * c * lodScale,
      (ClipmapDims[1] * 0.5 - 1.0) * c * lodScale,
      (ClipmapDims[2] * 0.5 - 1.0) * c * lodScale,
    ];
  }

  _writeCell(L, x, y, z, dirty) {
    const Dx = ClipmapDims[0], Dy = ClipmapDims[1], Dz = ClipmapDims[2];
    const mx = ((x % Dx) + Dx) % Dx;
    const my = ((y % Dy) + Dy) % Dy;
    const mz = ((z % Dz) + Dz) % Dz;
    const slot = L * ClipmapCellsPerLevel + (mz * Dy + my) * Dx + mx;
    const entry = this.h.levelCellMaps[L].get(packWorldCellKey(x, y, z));
    const w = slot * 2;
    if (entry) {
      this.headerWords[w] = entry[0];
      this.headerWords[w + 1] = entry[1];
    } else {
      this.headerWords[w] = 0;
      this.headerWords[w + 1] = 0;
    }
    if (w < dirty.min) dirty.min = w;
    if (w + 2 > dirty.max) dirty.max = w + 2;
  }

  _fillBox(L, x0, x1, y0, y1, z0, z1, dirty) {
    let n = 0;
    for (let z = z0; z < z1; z++) {
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          this._writeCell(L, x, y, z, dirty);
          n++;
        }
      }
    }
    return n;
  }

  /**
   * Scrolls every level so its window is centred on `center`. Returns the dirty header word ranges to upload.
   */
  update(center, force = false) {
    const dirtyRanges = [];
    let slabCells = 0;
    let changed = false;
    for (let L = 0; L < SurfelLodLevels; L++) {
      const c = lodCellSize(L);
      const n = [
        Math.floor(center[0] / c) - ClipmapDims[0] / 2,
        Math.floor(center[1] / c) - ClipmapDims[1] / 2,
        Math.floor(center[2] / c) - ClipmapDims[2] / 2,
      ];
      const o = [this.origins[L * 3], this.origins[L * 3 + 1], this.origins[L * 3 + 2]];
      if (!force && n[0] === o[0] && n[1] === o[1] && n[2] === o[2]) {
        continue;
      }
      changed = true;
      const dirty = { min: Infinity, max: -Infinity };
      const full = force || o[0] === UnsetOrigin ||
        Math.abs(n[0] - o[0]) >= ClipmapDims[0] ||
        Math.abs(n[1] - o[1]) >= ClipmapDims[1] ||
        Math.abs(n[2] - o[2]) >= ClipmapDims[2];

      const nx1 = n[0] + ClipmapDims[0], ny1 = n[1] + ClipmapDims[1], nz1 = n[2] + ClipmapDims[2];
      if (full) {
        slabCells += this._fillBox(L, n[0], nx1, n[1], ny1, n[2], nz1, dirty);
        this.stats.fullRebuilds++;
      } else {
        // Toroidal slab update: only cells that entered the window along each axis are rewritten
        if (n[0] !== o[0]) {
          const [a, b] = n[0] > o[0] ? [o[0] + ClipmapDims[0], nx1] : [n[0], o[0]];
          slabCells += this._fillBox(L, a, b, n[1], ny1, n[2], nz1, dirty);
        }
        if (n[1] !== o[1]) {
          const [a, b] = n[1] > o[1] ? [o[1] + ClipmapDims[1], ny1] : [n[1], o[1]];
          slabCells += this._fillBox(L, n[0], nx1, a, b, n[2], nz1, dirty);
        }
        if (n[2] !== o[2]) {
          const [a, b] = n[2] > o[2] ? [o[2] + ClipmapDims[2], nz1] : [n[2], o[2]];
          slabCells += this._fillBox(L, n[0], nx1, n[1], ny1, a, b, dirty);
        }
      }
      this.origins[L * 3] = n[0];
      this.origins[L * 3 + 1] = n[1];
      this.origins[L * 3 + 2] = n[2];
      this.levelUniforms[L * 4 + 0] = n[0];
      this.levelUniforms[L * 4 + 1] = n[1];
      this.levelUniforms[L * 4 + 2] = n[2];
      if (dirty.max > dirty.min) {
        dirtyRanges.push({ level: L, wordStart: dirty.min, wordCount: dirty.max - dirty.min });
      }
    }
    if (changed) {
      this.stats.scrollEvents++;
      this.stats.lastSlabCells = slabCells;
      this.stats.totalSlabCells += slabCells;
      this.stats.lastDirtyBytes = dirtyRanges.reduce((a, r) => a + r.wordCount * 4, 0);
    }
    return { changed, dirtyRanges, slabCells };
  }

  /**
   * Rebuilds the GPU active-surfel list for the current LOD centre / detail scale / vehicle transforms.
   */
  buildActiveList(center, lodScale, vehicles) {
    const h = this.h;
    const list = this.activeList;
    let n = 0;
    const drift = lodCellSize(0); // camera may drift < 1 L0 cell before the next scroll-triggered rebuild
    const radii = [];
    for (let L = 0; L < SurfelLodLevels; L++) {
      radii.push(ToroidalSurfelClipmap.levelRadius(L, lodScale));
    }
    this.activePerLevel.fill(0);
    const cx = center[0], cy = center[1], cz = center[2];
    const pos = h.staticPos, rad = h.staticRadius, lvl = h.staticLevel;
    const coarsest = SurfelLodLevels - 1;

    for (let i = 0; i < h.staticCount; i++) {
      const L = lvl[i];
      let keep = L === coarsest;
      if (!keep) {
        const R = radii[L];
        const m = rad[i] * 1.15 + drift;
        keep =
          Math.abs(pos[i * 3] - cx) < R[0] + m &&
          Math.abs(pos[i * 3 + 1] - cy) < R[1] + m &&
          Math.abs(pos[i * 3 + 2] - cz) < R[2] + m;
      }
      if (keep) {
        list[n++] = i;
        this.activePerLevel[L]++;
      }
    }

    // Vehicles: activate whole template LOD levels whose window touches the instance bounds
    const vb = h.vehicleLocalBounds;
    const lcx = 0.5 * (vb.min[0] + vb.max[0]), lcy = 0.5 * (vb.min[1] + vb.max[1]), lcz = 0.5 * (vb.min[2] + vb.max[2]);
    const halfDiag = 0.5 * Math.hypot(vb.max[0] - vb.min[0], vb.max[1] - vb.min[1], vb.max[2] - vb.min[2]);
    let vehActive = 0;
    for (let v = 0; v < h.vehicleCount; v++) {
      const veh = vehicles[v];
      const s = veh.scale ?? 1.0;
      const cosY = Math.cos(veh.yawRad), sinY = Math.sin(veh.yawRad);
      const wx = veh.translation[0] + (lcx * cosY + lcz * sinY) * s;
      const wy = veh.translation[1] + lcy * s;
      const wz = veh.translation[2] + (-lcx * sinY + lcz * cosY) * s;
      const ext = halfDiag * s + drift;
      const base = h.staticCount + v * h.templateCount;
      for (let k = 0; k < VehicleLodLevels; k++) {
        const R = radii[k];
        const use = k === VehicleLodLevels - 1 || (
          Math.abs(wx - cx) - ext < R[0] &&
          Math.abs(wy - cy) - ext < R[1] &&
          Math.abs(wz - cz) - ext < R[2]
        );
        if (!use) continue;
        const [a, b] = h.vehicleLevelRanges[k];
        for (let t = a; t < b; t++) list[n++] = base + t;
        vehActive += b - a;
      }
    }
    this.activeVehicle = vehActive;
    this.activeCount = n;
    return n;
  }
}
