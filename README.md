> ⚠️ **Branch scope — documentation tree, not a full source checkout.**
> This branch carries the **complete documentation closure** of
> `egoistinbox-hue/Frontier@arena/88696ba4-frontier` @ `2d34c6d` (351 Markdown documents plus every file
> those documents link to, 408 files / 19 MB). Non-documentation source that no document references is **not**
> mirrored here, because the upstream tree is 772 MB of tracked content. `Documentation/RepositoryFacts.md`
> records `"source_tree_complete": false` for exactly this reason, and the documentation gate stays green in
> both this mirror and the full tree.
> The cleaned state is also reproducible as `docs-cleanup/Frontier-Documentation-Cleanup.patch`.

# Frontier

**Frontier** is a cross-platform ISO C++20 engine and multi-document authoring platform targeting **Windows, Linux (X11 & Wayland), and Android**, uniting geometric modeling, surface parameterization, tristimulus colour science, **Slang (`.slang`)** GPU rasterization and compute, rigid-body and fracture mechanics, spatial acoustics, distributed replication, and interactive workspace tooling.

---

## Web Viewer, Procedural Assets & Terrain Studio v2

This unified branch also contains the interactive browser tooling and pure-PBR `.glb` asset pipeline (see **[README_WEB_VIEWER.md](README_WEB_VIEWER.md)** for full documentation):

- **Main 3D Viewer (`src/`, `index.html`, `vite.config.ts`)**: `npm install && npm run dev` (`http://0.0.0.0:5173`) — Shipwrecks, SolidArc CAD Aircraft (`cad/`, `public/cad/`), Comms (`public/exhibits/`), Buildings & Shacks (`public/buildings/`), and exported `.glb` packs (`exports/`).
- **Standalone C++20 Asset Generators (`tools/exhibits/`)**: `make -C tools/exhibits all` / `buildings` / `shacks` / `run-all` (moved from `exhibits/` to avoid Windows/macOS case collision with `Exhibits/`).
- **Terrain Studio v2 (`tools/terrain-studio-v2/`)**: Pure-GPU 5079e133 solver, RockFormation 2.0, and Project Zero Editor UI (served at `/tools/terrain-studio-v2/` or directly via static HTTP server; original `5079e133` reference at `tools/terrain-studio-original/`, audit at `tools/TERRAIN_STUDIO_PORT_AUDIT.md`).

---

## Key Documentation

| Document | Description |
| :--- | :--- |
| **[CLAUDE.md](CLAUDE.md)** · **[AGENTS.md](AGENTS.md)** | Session entry point, automatic HTML-to-C++ screenshot & zero-simplification gates, and startup sequence. |
| **[Documentation/README.md](Documentation/README.md)** · **[Plans/](Documentation/Plans/README.md)** · **[Reports/](Documentation/Reports/README.md)** | Single documentation index, active specifications, frozen reports, and the [archive](Documentation/Archive/README.md). |
| **[Documentation/RepositoryFacts.md](Documentation/RepositoryFacts.md)** | Generated inventory (directories, exhibits, launchers, workspaces, document counts) — verified by `python3 Automation/CheckDocumentation.py`. |
| **[Documentation/FolderStructure.md](Documentation/FolderStructure.md)** | Canonical repository directory tree, file-level module layout, and structural boundaries. |
| **[Documentation/BannedWordsVocabulary.md](Documentation/BannedWordsVocabulary.md)** | Enforced vocabulary blacklist, restricted terms, approved replacements, and chronological rulings. |
| **[Documentation/CodingStandards.md](Documentation/CodingStandards.md)** | ISO C++20 baseline, explicit function prototyping, `concept`-constrained templates, and build profiles. |
| **[Documentation/ImportantNotes.md](Documentation/ImportantNotes.md)** | Hard architectural invariants (automatic HTML parity gate, GPU-only overlays, ImGui 8-patch stack). |
| **[Documentation/Tracker.md](Documentation/Tracker.md)** · **[Backlog.md](Documentation/Backlog.md)** | Active milestone roadmap across 9 registered workspaces, deferred items, and ground-up redo queue. |
| `Documentation/AgenticInstructions/` | Mandatory skill protocols (`SKILL-CompactOutputProtocol`, `SKILL-Emoji`, `SKILL-Naming`, `SKILL-Formatting`). |
| **[Engine/Workspaces/README.md](Engine/Workspaces/README.md)** | Master index of all 9 registered host workspaces (`WorkspaceCapabilityRegister`), UI controls, hotkeys & C++ naming audit. |
| **[Engine/Lifecycle/README.md](Engine/Lifecycle/README.md)** · **[Engine/Editor/README.md](Engine/Editor/README.md)** | Application lifecycles, 5 registered desktop executables (`Frontier`, `FrontierSketcher`, `FrontierTexturePaint`, `FrontierStamp`, `FrontierPattern`), World Editor & `Explorer/`. |
| **[Experimental/README.md](Experimental/README.md)** | Staged HTML/JS reference prototypes. The SDF / GI / Emissive-GI / Shadow baseline they cite is **not present in this checkout**; see [`BKL-012`](Documentation/Backlog.md). |

---

## Repository Map — Where Each Surface Is Documented

| Surface | Code | Documentation |
| :--- | :--- | :--- |
| **C++20 engine (27 modules)** | `Engine/` | [Engine/README.md](Engine/README.md) → per-module READMEs |
| **Authoring workspaces & launchers** | `Engine/Workspaces/`, `Engine/Lifecycle/` | [Workspaces index](Engine/Workspaces/README.md) · [Lifecycle index](Engine/Lifecycle/README.md) |
| **World editor & explorer** | `Engine/Editor/` | [Engine/Editor/README.md](Engine/Editor/README.md) |
| **Validation exhibits (81 CTests)** | `Exhibits/` | [Exhibits/README.md](Exhibits/README.md) |
| **HTML/WebGPU reference prototypes** | `Experimental/` | [Experimental/README.md](Experimental/README.md) |
| **Web viewer (Three.js/React/Vite)** | `src/`, `index.html`, `vite.config.ts` | [README_WEB_VIEWER.md](README_WEB_VIEWER.md) · `npm run dev` |
| **Asset exporters & `.glb` guide** | `exports/`, `scripts/` | [exports/ASSET_GUIDE.md](exports/ASSET_GUIDE.md) |
| **SolidArc CAD generators** | `cad/`, `Automation/StudioKit/` | [cad/README.md](cad/README.md) · [StudioKit README](Automation/StudioKit/README.md) |
| **Terrain workspace** | `tools/terrain-studio-v2/` | [import notes](tools/terrain-studio-v2/README_IMPORT.md) · [port audit](tools/TERRAIN_WORKSPACE_PORT_AUDIT.md) |
| **Exhibit asset generators** | `tools/exhibits/` | [tools/exhibits/README.md](tools/exhibits/README.md) |
| **Sample projects** | `Frontier/Projects/`, `Projects/` | [Project-Zero](Frontier/Projects/Project-Zero/README.md) · [ProvingGrounds](Frontier/Projects/Project-ProvingGrounds/README.md) · [VehicleHmiDemo](Frontier/Projects/Project-VehicleHmiDemo/Contract/README.md) |
| **Governance, plans, reports** | `Documentation/` | [Documentation/README.md](Documentation/README.md) |

---

## Dependency & Toolchain Setup

All third-party libraries are pinned by SHA-256 in `Automation/` and extracted into git-ignored `ExternalPackages/` (including automatic application of the mandatory 8-patch ImGui stack `PatchA`–`PatchH`):

```bash
python3 Automation/PrepareDependencies.py
python3 Automation/PrepareShaderToolchain.py
python3 Automation/PrepareFonts.py
```

Configure and run verification across any of the three build profiles (`Editor`, `Development`, `Shipping`):

```bash
cmake -S . -B Build/Editor -G Ninja -DFRONTIER_PROFILE=Editor
cmake --build Build/Editor
ctest --test-dir Build/Editor --output-on-failure
```

---

## Build Profiles (`Editor` · `Development` · `Shipping`)

| Profile | CMake Flag | `Engine/Editor/` | Diagnostics & Assertions | Binary Packaging / CI |
| :--- | :--- | :--- | :--- | :--- |
| **Editor** | `-DFRONTIER_PROFILE=Editor` | Compiled & linked | Enabled | No packaging (runs in-place) |
| **Development** | `-DFRONTIER_PROFILE=Development` | Excluded | Enabled | No packaging (fast local flags) |
| **Shipping** | `-DFRONTIER_PROFILE=Shipping` | Excluded | Stripped | Packaged standalone binary + release CI gate |

---

## Engine Architecture (`Engine/`)

| Domain | Responsibilities |
| :--- | :--- |
| **`AudioSpace/`** | Audio lifecycle (`AudioExtension`), native OS hardware output (`AudioHardwareOutput`), RIFF WAV/PCM decoding (`WaveformDecoder`), zero-alloc DSP mixing (`AudioBusAccumulator`), and 3D VBAP/HRTF/Doppler acoustics (`SpatialAcoustics`). |
| **`Codecs/`** | Native Two-Tier Hybrid `.Space` container encoders & decoders (`SpaceContainerCodec`, `ProjectCodec`, `RevisionCodec`, `GeometryCodec`, `UVCodec`, `MaterialCodec`, `TextureCodec`, `ImageCodec`, `VectorCodec`, `ColourCodec`, `FontCodec`, `AcousticCodec`, `ComponentSpaceCodec`, `SketcherSpaceCodec`). |
| **`ColourSpace/`** | Tristimulus spaces (`CIE XYZ`, `Linear sRGB`, `ACEScg`, `Rec.2020`, `Display P3`, `Oklab`), transfer curves (`sRGB`, `PQ`, `HLG`), colour ramps, procedural swatches, and `ColourAliasRepository`. |
| **`ComponentClass/`** | Modular component class descriptors, constraints, light/camera properties, response curves, and instance storage. |
| **`Components/`** | Reusable C++20 UI library (`PixelSpace`, `WorkspaceDockContainer`, `ControlCentrePanel`, `ContentBrowserPanel`, `OutlinerPanel`, `ViewportPanel`, `InspectorPanel`, `CapsuleButton`, `ScalarSlider`, `ExclusiveSelector`, `DropdownSelector`, `TextInputField`, `ConfirmationDialogue`, vector icons) and modular [`Instrumentation/`](Engine/Components/Instrumentation/README.md) (`InstrumentClusterEncoder`, `CenterConsoleHmiEncoder`, `WindshieldOpticalHudEncoder`). |
| **`Configuration/`** | Compile-time profile policy (`BuildConfiguration`), `InputSettings`, `ProjectSpaceRepository`, `EngineConfiguration`, and `WorkspaceConfiguration`. |
| **`Constants/`** | Shared compile-time mathematical (`MathConstants`), physical (`PhysicsConstants`), acoustic (`AcousticConstants`), time (`TimeConstants`), and engine limits (`EngineConstants`). |
| **`Editor/`** | **Excluded from `Development` and `Shipping` builds.** [`Explorer/`](Engine/Editor/README.md) (`ProjectBrowser`, `ContentBrowser`). |
| **`GeometricRaster/`** | Vulkan 1.3 timeline-semaphore interchange (`VulkanInterchange`), 64-bit visibility rasterization, `SolarShadowSequence`, `SpecularReflectionSequence`, `MatCap` & `OpenPbrDirect` world renderers (`TieredWorldRenderSequence`, `VulkanWorldRenderSequence`), unified [`Atmosphere/`](Engine/GeometricRaster/Atmosphere/README.md) (`PlanetaryClouds`, 3-LUT Sky, Sun/Moons/Stars, Fog, LensFlare), post-world 3D [`Instrumentation/`](Engine/GeometricRaster/Instrumentation/README.md) (`CockpitSurfaceRegister`), GPU baking, vector/UV rasterizers, and `TransformGizmo`. |
| **`GeometrySpace/`** | Half-edge `PolygonNetwork` (`FacePartitionRegister`), analytic/sweep solids, curvature & stretch analysis, topological selection, 6-solver Voronoi/convex fracture (`Fracture/`), and exact B-rep/NURBS CAD (`Parametric/`, see [Engine/GeometrySpace/Parametric/README.md](Engine/GeometrySpace/Parametric/README.md)). |
| **`Input/`** | Input lifecycle (`InputExtension`), bi-directional OS↔Engine signal/cursor/haptic exchange (`InputExchange`), and one-way ImGui signal forwarding. |
| **`Interchange/`** | External format translation: Wavefront OBJ, glTF 2.0, STEP, binary `FCT1` vehicle streams (`IndexedTriangleStreamInterchange`), and CSS/SVG/Adobe/GIMP colour ramps (`ColourInterchange`). |
| **`Lifecycle/`** | Profile-gated loops (`RuntimeLifecycle`, `WorkspaceLifecycle`, `EditorLifecycle` World Editor), `DesktopWorkspaceLaunch`, and 9 standalone desktop executables (`Frontier`, `FrontierEditor`, `FrontierUV`, `FrontierBaking`, `FrontierPattern`, `FrontierStamp`, `FrontierMaterial`, `FrontierFracture`, `FrontierSketcher`) — see [Engine/Lifecycle/README.md](Engine/Lifecycle/README.md). |
| **`MaterialSpace/`** | Universal 10-lobe OpenPBR 1.1 + Glinty `SurfaceMaterial`, 128 B `CompactMaterialRegister`, `BounceLayerSummary`, and time-varying `DynamicMaterialCompiler`. |
| **`Mathematics/`** | Right-handed `Axis3D`/`Axis2D` coordinates, `SpatialTransform`, and `16 B`-aligned C++20 ↔ `.slang` layouts. |
| **`NetworkingSpace/`** | Distributed simulation (`NetworkingExtension`), non-blocking UDP/STUN/ChaCha20-Poly1305 transport, `'FP1'` CRC32C framing, sector-relative delta encoding, and replication policies. |
| **`Shaders/`** | Unified **Slang (`.slang`)** library across `Atmosphere/` (single-source `PlanetaryClouds`), `Baking/`, `Colour/`, `ComponentEditor/`, `DirectLighting/`, `GeometricRaster/`, `GlobalIllumination/` (`SpecularGlassRaytrace`), `Instrumentation/`, `MaterialSpace/`, `Sketcher/`, `SurfelGi/`, `Vector/`, and `Visibility/`. |
| **`SimulationSpace/`** | JoltPhysics v5.6.0 rigid-body dynamics (`PhysicsSpace`: `PhysicsExtension`, breakable constraints, `BroadphaseSolver`, `VehicleDynamicsSolver`, `FractureSimulationRunner`). |
| **`SpatialAcceleration/`** | 128-triangle hierarchical `ClusterPyramid` LODs and compressed `128 B` 4-Wide SAH `WideBoundingNetwork` (`BVH4`). |
| **`Threading/`** | Lock-free synchronization (`SpinLock`, `AtomicQueue`, `CompletionCounter`, `ThreadProgressionTracker`), 4-tier `TaskScheduler` / `ExecutionChannels`, and dedicated `WorkspaceThread` & `AudioThread`. |
| **`Windowing/`** | Cross-platform window & surface abstractions across desktop (`Win32`, `X11`, `Wayland`) and headless validation (`PlatformWindowStub`). |
| **`Workspaces/`** | Multi-document infrastructure (`WorkspaceExtension`, `WorkspaceCapabilityRegister`), branching DAG history ([`Revision/`](Engine/Workspaces/Revision/README.md)), and 7 native studio directories: [`UV/`](Engine/Workspaces/UV/README.md), [`Texturing/`](Engine/Workspaces/Texturing/README.md) (`Pattern` · `Stamp` · `Baking`), [`Fracture/`](Engine/Workspaces/Fracture/README.md), [`ParametricSketcher/`](Engine/Workspaces/ParametricSketcher/README.md), [`Material/`](Engine/Workspaces/Material/README.md), and [`ComponentEditor/`](Engine/Workspaces/ComponentEditor/README.md). |
