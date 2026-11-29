# AutoSpace · World-Complete 3D Surfel Global Illumination & Emissive Shadows (WebGPU)

Real-time **World-Complete 3D Surfel Global Illumination** and **BVH4 Area/Emissive Shadow** rendering engine built from scratch in vanilla ES Modules and WebGPU WGSL 1.0, running across all three 1:1 AutoSpace studio and racing environments.

> **Pure 3D Surfel GI Architecture** — All multi-bounce global illumination is solved directly in 3D world space using an R2-stratified 3D Surfel manifold (`SH1` directional irradiance + pre-integrated outgoing radiosity) organised as a **6-level adaptive surfel hierarchy streamed through a toroidal clipmap** (camera-distance LOD, Nanite-style: surfels subdivide as you approach and merge as you leave) and a 64-byte quantized 4-wide two-level bounding volume hierarchy (`TLAS4 + BLAS4`). Zero Radiance Cascades, zero SDFGI, and zero screen-space-only GI fallbacks.

---

## 6-Pass Real-Time WebGPU Pipeline

1. **Pass 1 — Hardware Raster Visibility G-Buffer (`VisibilityGBuffer.wgsl`)**
   - Exact `32 B/pixel` MRT budget (`PosAndMat: rgba32float` + `NormAndDepth: rgba16float` + `GeomNormRough: rgba16float` + `depth32float`) compatible with baseline WebGPU limits.
2. **Pass 2 — 3D World Surfel Multi-Bounce Radiosity (`SurfelRadiosityIntegrate.wgsl`)**
   - `@workgroup_size(64)` world-space persistent `SH1` solver over the **clipmap-selected active surfel list** (`~50k–82k` active of a `114k–141k` multi-level pool; `1/4` staggered steady-state `1/N` progressive convergence + multi-bounce warmup/HQ baking + optional **`0.0 ms` Freeze Baked Surfels** static GI lock).
   - Cleanly separates **Multi-Bounce Hemisphere Indirect `SH1`** (`row0..3.xyz`) from **Pre-Integrated Outgoing Total Radiosity** (`row1..3.w`) so primary pixels never double-count direct light while secondary bounce and glossy reflection rays evaluate lit multi-bounce radiance in `O(1)`.
3. **Pass 3 — Emissive & Photometric Area Shadow Raytracer (`EmissiveDirectShadow.wgsl`)**
   - Per-pixel importance selection across `AreaQuad`, `LinearTube`, and LM-63 Type-C `PhotometricIes` emitters (including studio softboxes, octabanks, Fresnel barn-door spots, green forest LED stages, linear pit-garage LEDs, ECE low-beam headlamps, DRLs, and ruby taillight bars).
   - Traces deterministic key-emitter + control-variate ratio-estimated secondary `BVH4` shadow rays across physical emitter apertures with Karis representative-point area GGX normalization and PCSS world-space penumbra estimation.
4. **Pass 4 — Coplanar Blocker-Aware Penumbra Filter (`BlockerPenumbraFilter.wgsl`)**
   - Rigid-body 3D motion-reprojected temporal accumulation + world-space tangent-plane bilateral filter that preserves razor-sharp contact shadows (`0.000` minimum visibility at tyre/tripod contact) while widening smoothly into physical area penumbrae.
5. **Pass 5 — 3D Surfel GI, Sub-Surfel Crevice Contact & BVH4 Glossy/Glass Resolve (`SurfelGiSpecularResolve.wgsl`)**
   - Evaluates continuous `C2` Wendland + normal/coplanarity-weighted Geomerics non-linear `SH1` irradiance across the active LOD level of the toroidal surfel clipmap (with a cross-fade band between neighbouring levels), blended with `< 0.62 m` sub-surfel `BVH4` contact rays, `BVH4` 3D clearcoat/metallic/wet-epoxy reflections, and see-through thin automotive glass transmission.
6. **Pass 6 — Studio AgX Tonemapper & Volumetric Stage Overlay (`DisplayPresentOverlay.wgsl`)**
   - AgX neutral studio tonemapping, depth-occluded 3D stage dust motes, and interactive split-screen A/B wipe (key `8`).

---

## Adaptive Surfel LOD · Toroidal Clipmap

Surfels are compiled once into a **6-level nested hierarchy** and streamed by camera distance — close surfaces get dense, small surfels; distant surfaces collapse into sparse, large parents (`Source/SurfelGI/WorldSurfelCompiler.js`, `Source/SurfelGI/ToroidalSurfelClipmap.js`).

| Level | Nominal spacing `s_L` | Clipmap cell `c_L = 2·s_L` | Window radius (lodScale 1) |
| :--- | :---: | :---: | :---: |
| `L0` | `0.25 m` | `0.5 m` | `±7.5 m` |
| `L1` | `0.5 m` | `1 m` | `±15 m` |
| `L2` | `1 m` | `2 m` | `±30 m` |
| `L3` | `2 m` | `4 m` | `±60 m` |
| `L4` | `4 m` | `8 m` | `±120 m` |
| `L5` | `8 m` | `16 m` | `±240 m` |

- **Hierarchy (subdivision)**: every object is tiled once per level with the same hole-free sub-triangle lattice, at `s_L · objectDensity^-½` (props and vehicles stay finer than walls; the far circuit starts at a coarser level instead of exploding into tiny surfels). Lattice voxels nest exactly (`floor(p/2h) == floor(floor(p/h)/2)`), so every surfel stores its **parent index**. A freshly activated fine surfel is seeded from its parent's converged `SH1` instead of popping in black.
- **Toroidal clipmap**: every level owns a `32×16×32` window of header cells centred on the camera, addressed `slot = worldCell mod dims`. When the camera crosses a cell boundary only the **newly exposed slab** is rewritten and uploaded (`~1.5–2k` cells / `~250–520 KB` per scroll vs `98,304` cells on a full fill); the per-level surfel pools are immutable, so nothing is re-splatted.
- **Active list**: each frame (on scroll / drive / setting change) the CPU builds the list of surfels whose level is the right one for their distance (`radius_L = 7.5 m · 2^L · lodScale`), plus a blend band so receivers cross-fade between levels instead of popping. Pass 2 is dispatched only over this list; untouched or stale surfels are re-converged on (re)activation.
- **Vehicles**: cars carry a local-space `V0–V2` template chain with their own local grids; driving only rewrites instance transforms (no world re-splatting), and vehicle `SH1` lives in object space.
- **Controls** (panel *Adaptive Surfel LOD · Toroidal Clipmap*): `LOD Detail Distance` (lodScale), `Level Blend Band`, `Freeze LOD Clipmap` (lock the rings and fly out to inspect them), live per-level active/pool table and scroll statistics. Key **`9`** shows the **Surfel LOD Levels** visualiser (L0 red → L5 violet, disc outlines).

| Lobby | Pool surfels | Active (default hero cam) | Active per level `L0…L5` | Vehicle surfels |
| :--- | :---: | :---: | :---: | :---: |
| 1 · Cyclorama | `114,173` | `50,216` | `11.8k / 12.8k / 4.6k / 1.4k / 479 / 213` | `18,919` |
| 3 · Racing Garage | `141,433` | `81,973` | `13.7k / 18.8k / 5.5k / 7.6k / 2.2k / 719` | — |

![LOD levels](Exhibits/Proofs/Lobby1_AdaptiveSurfelLOD_Levels.png)
![Frozen clipmap rings](Exhibits/Proofs/Lobby1_AdaptiveSurfelLOD_FrozenClipmapRings.png)
![Close-up L0 vehicle discs](Exhibits/Proofs/Lobby1_AdaptiveSurfelLOD_CloseUpV0Discs.png)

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
  - `9` Adaptive Surfel LOD Levels (toroidal clipmap level visualiser)
- **3D Surfel Density, Per-Object Density & Multi-Bounce Baking**:
  - **Global Surfel Density (`0.40x – 2.20x`)** + **Per-Object Surfel Density Outliner (`0.25x – 2.50x`)**: independently boost surfel resolution on hero vehicles, studio cameras, Fresnel fixtures, or pit props while scaling lattice spacing and disc radius together by `1 / sqrt(D)` to preserve the exact `~2.55x` overlap invariant (`100.00%` zero-miss coverage across densities).
  - **Bake HQ Surfels (`16` hemisphere rays/surfel × `2–24` bounces)** + **Freeze Baked Surfels (`0.0 ms` Static GI)**: bake ultra-smooth multi-bounce SH1 irradiance into both ping-pong buffers and optionally lock Pass 2 for zero runtime GI compute overhead.
- **GI Ray Trace & Solver Settings**:
  - Live hemisphere rays/surfel (`1–16`), GI bounce max trace distance (`4–120 m`), sub-surfel contact ray range (`0.00–2.00 m`), 3D coplanar surfel diffusion (`0.00–0.85`), and `BVH4` glossy reflection trace distance (`5–150 m`).

