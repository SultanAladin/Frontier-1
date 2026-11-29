# AutoSpace · World-Complete 3D Surfel Global Illumination & Emissive Shadows (WebGPU)

Real-time **World-Complete 3D Surfel Global Illumination** and **BVH4 Area/Emissive Shadow** rendering engine built from scratch in vanilla ES Modules and WebGPU WGSL 1.0, running across all three 1:1 AutoSpace studio and racing environments.

> **Pure 3D Surfel GI Architecture** — All multi-bounce global illumination is solved directly in 3D world space using an R2-stratified 3D Surfel manifold (`SH1` directional irradiance + pre-integrated outgoing radiosity) indexed by a two-cascade collision-free Compressed Sparse Row (`CSR`) spatial grid and a 64-byte quantized 4-wide two-level bounding volume hierarchy (`TLAS4 + BLAS4`). Zero Radiance Cascades, zero SDFGI, and zero screen-space-only GI fallbacks.

---

## 6-Pass Real-Time WebGPU Pipeline

1. **Pass 1 — Hardware Raster Visibility G-Buffer (`VisibilityGBuffer.wgsl`)**
   - Exact `32 B/pixel` MRT budget (`PosAndMat: rgba32float` + `NormAndDepth: rgba16float` + `GeomNormRough: rgba16float` + `depth32float`) compatible with baseline WebGPU limits.
2. **Pass 2 — 3D World Surfel Multi-Bounce Radiosity (`SurfelRadiosityIntegrate.wgsl`)**
   - `@workgroup_size(64)` world-space persistent `SH1` solver over up to `49,152` 3D surfels (`1/4` staggered steady-state `1/N` progressive convergence + multi-bounce warmup/HQ baking + optional **`0.0 ms` Freeze Baked Surfels** static GI lock).
   - Cleanly separates **Multi-Bounce Hemisphere Indirect `SH1`** (`row0..3.xyz`) from **Pre-Integrated Outgoing Total Radiosity** (`row1..3.w`) so primary pixels never double-count direct light while secondary bounce and glossy reflection rays evaluate lit multi-bounce radiance in `O(1)`.
   - **Pass 2b — Toroidal Clipmap CSR Builder (`SurfelClipmapGrid.wgsl`)**: rebuilds the per-level `N³`-brick toroidal CSR of the adaptive surfel pool only when the CPU streamer dirtied pages (wrap-around addressing — scrolling the window never moves resident bricks).
   - **Pass 2c — Adaptive Surfel Refinement (`SurfelClipmapRefine.wgsl`)**: final-gathers the converged base-lattice radiance at `BVH4` ray hits for every resident refined surfel (`1–8` rays/surfel, `≥8` on spawn / `≥4` while young, `1/4` stagger once mature). Fresh surfels inherit their parent's raw `SH1`; parent-coupled diffusion keeps the levels energy-consistent; surfels found buried under a coplanar covering surface go dormant.
3. **Pass 3 — Emissive & Photometric Area Shadow Raytracer (`EmissiveDirectShadow.wgsl`)**
   - Per-pixel importance selection across `AreaQuad`, `LinearTube`, and LM-63 Type-C `PhotometricIes` emitters (including studio softboxes, octabanks, Fresnel barn-door spots, green forest LED stages, linear pit-garage LEDs, ECE low-beam headlamps, DRLs, and ruby taillight bars).
   - Traces deterministic key-emitter + control-variate ratio-estimated secondary `BVH4` shadow rays across physical emitter apertures with Karis representative-point area GGX normalization and PCSS world-space penumbra estimation.
4. **Pass 4 — Coplanar Blocker-Aware Penumbra Filter (`BlockerPenumbraFilter.wgsl`)**
   - Rigid-body 3D motion-reprojected temporal accumulation + world-space tangent-plane bilateral filter that preserves razor-sharp contact shadows (`0.000` minimum visibility at tyre/tripod contact) while widening smoothly into physical area penumbrae.
5. **Pass 5 — 3D Surfel GI, Sub-Surfel Crevice Contact & BVH4 Glossy/Glass Resolve (`SurfelGiSpecularResolve.wgsl`)**
   - Evaluates continuous `C2` Wendland + normal/coplanarity-weighted Geomerics non-linear `SH1` irradiance across the two-cascade CSR surfel grid, blended with `< 0.62 m` sub-surfel `BVH4` contact rays, `BVH4` 3D clearcoat/metallic/wet-epoxy reflections, and see-through thin automotive glass transmission.
6. **Pass 6 — Studio AgX Tonemapper & Volumetric Stage Overlay (`DisplayPresentOverlay.wgsl`)**
   - AgX neutral studio tonemapping, depth-occluded 3D stage dust motes, and interactive Mode 8 split-screen A/B wipe.

---

## Three 1:1 Demonstration Lobbies

| Lobby | Static / Total Tris | Active Luminaires | 3D Surfels | Opaque 3D Surfel Coverage | Multi-Bounce GI Gain | NaN / Inf Pixels |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **1 · Cyclorama Studio** | `14,574` / `89,778` | `26` | `18,539` | `100.00%` (`0` missed px) | `+102.1%` | `0` |
| **2 · Forest Soundstage** | `9,354` / `109,626` | `32` | `20,464` | `100.00%` (`0` missed px) | `+14.8%` (`G > R > B` LED bounce) | `0` |
| **3 · Racing Pit Garage & Circuit** | `16,288` / `116,560` | `39` | `26,855` | `100.00%` (`0` missed px) | `+48.5%` | `0` |

---

## Running & Controls

```bash
python3 Serve.py --host 0.0.0.0 --port 8080
```

- **Orbit / Pan / Zoom**: Left-drag orbit · Right-drag or `Shift + Drag` pan · Scroll wheel zoom
- **Drive Hero Vehicle (Real-Time Dynamic `TLAS4` + Dynamic Vehicle Surfels + Headlamps/Taillights)**: `W / A / S / D`
- **Diagnostic & Comparison Modes (`Keys 1–9`)**:
  - `1` Full 3D Surfel GI + Emissive Shadows + BVH4 Reflections
  - `2` Pure 3D Surfel Multi-Bounce GI (Neutral Clay)
  - `3` Emissive & Area Shadows Only (Clay)
  - `4` Direct + Emissive Only (3D Surfel GI Off — A/B Baseline)
  - `5` 3D Oriented Surfel Cloud Discs & Live Radiosity
  - `6` Hybrid BVH4 3D Glossy & Clearcoat Reflections
  - `7` Zero-Miss 3D Surfel Coverage Audit Heatmap
  - `8` Interactive Split-Screen Wipe (`3D Surfel GI` vs `GI Off`)
  - `9` Adaptive LOD Clipmap tint (cyan `L0` · green `L1` · yellow `L2` · orange `L3` · violet base lattice)
- **Adaptive Surfel LOD (Toroidal Clipmap, "Nanite-style" surfels)** — `Source/SurfelGI/AdaptiveSurfelClipmap.js`:
  - The world-complete base lattice stays the multi-bounce solver; on top of it, `1–4` camera-centred clipmap levels (spacing `s0·2^l`, default `s0 = 0.12 m`, `10³` bricks of `8³` voxels per level) subdivide surfels near the camera and fall back to coarser levels / the base lattice with distance.
  - Each level is a **toroidal window**: as the camera moves, only the brick slabs that scroll in are regenerated (CPU, time-sliced under a `0.5–12 ms` budget) and written into a `3072 × 32`-surfel page pool appended after the base surfels, so base irradiance history indices never move.
  - Resolve gathers fine→coarse with a box fade between levels and falls back to the base lattice outside the outermost window. Sliders: levels, finest spacing, window bricks, refine rays/surfel, streaming budget; toggle to A/B against the base lattice.
- **3D Surfel Density, Per-Object Density & Multi-Bounce Baking**:
  - **Global Surfel Density (`0.40x – 2.20x`)** + **Per-Object Surfel Density Outliner (`0.25x – 2.50x`)**: independently boost surfel resolution on hero vehicles, studio cameras, Fresnel fixtures, or pit props while scaling lattice spacing and disc radius together by `1 / sqrt(D)` to preserve the exact `~2.55x` overlap invariant (`100.00%` zero-miss coverage across densities).
  - **Bake HQ Surfels (`16` hemisphere rays/surfel × `2–24` bounces)** + **Freeze Baked Surfels (`0.0 ms` Static GI)**: bake ultra-smooth multi-bounce SH1 irradiance into both ping-pong buffers and optionally lock Pass 2 for zero runtime GI compute overhead.
- **GI Ray Trace & Solver Settings**:
  - Live hemisphere rays/surfel (`1–16`), GI bounce max trace distance (`4–120 m`), sub-surfel contact ray range (`0.00–2.00 m`), 3D coplanar surfel diffusion (`0.00–0.85`), and `BVH4` glossy reflection trace distance (`5–150 m`).

