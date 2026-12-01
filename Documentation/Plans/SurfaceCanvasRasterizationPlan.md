# 🧩 Domain-Neutral GPU SurfaceCanvas & Signed-Distance Typography Architecture

## 🔍 Architectural Overview

`Frontier::GeometricRaster::SurfaceCanvas` provides a domain-neutral, instanced Vulkan + Slang (`.slang`) 3D planar & 2D viewport vector user-interface and signed-distance typography library (`Engine/GeometricRaster/SurfaceCanvas/`). Any application, simulation console, spatial workstation, or cockpit project can anchor up to `8` arbitrary 3D world-space rectangular planes or 2D normalized viewport overlays per rasterization invocation with zero Global Illumination coupling.

| Layer | Path | Responsibility |
| :--- | :--- | :--- |
| Planar Types & Ray Picking | `Engine/GeometricRaster/SurfaceCanvas/SurfaceCanvasTypes.h` | `PlanarSurfacePlane`, `GpuSurfaceQuad64` (`64 B`), `ScalarSpringDamper`, `EvaluatePlanarSurfaceRayIntersection`, `EvaluateViewportCursorRayIntersection` |
| Signed-Distance Typefaces | `Engine/GeometricRaster/SurfaceCanvas/TypefaceDistanceSheet.{h,cpp}` | `1024 x 1024` `R8_UNORM` 3-slot TrueType SDF sheet (`Inter-Bold`, `Inter-SemiBold`, `JetBrainsMono-SemiBold`) + analytical fallback |
| Modular Vector Components | `Engine/GeometricRaster/SurfaceCanvas/SurfaceCanvasComponents.{h,cpp}` | `PlanarSurfaceBuilder` (`mm` authoring): rounded panels, radial arcs, tick rings, circular dials, tapered needles, segmented ribbons, progress bars, vector symbols, text runs, interactive control tiles, status signs, attitude ladders, polar vector scopes |
| Instanced Vulkan Rasterizer | `Engine/GeometricRaster/SurfaceCanvas/SurfaceCanvasRasterization.{h,cpp}` | 3-slot async Vulkan 1.2/1.3 instanced quad emitter, `PooledMemoryPool` color target, Reversed-Z scene depth occlusion |
| GPU SDF + Text Slang Shader | `Engine/Shaders/GeometricRaster/SurfaceCanvasRasterization.slang` | `BlitVertexEntry`, `BlitFragmentEntry`, `SurfaceQuadVertexEntry`, `SurfaceQuadFragmentEntry` (`fwidth` screen-space AA) |
| `AutoSpace` Cockpit Consumer | `Projects/AutoSpace/Source/Cockpit/CockpitDisplayLayout.{h,cpp}` | Collimated optical HUD, 3-theme dashboard cluster, 4-page interactive HMI tablet, and exterior 2D telemetry overlay |
| End-to-End Validation | `Exhibits/SurfaceCanvasRasterizationValidation.cpp` | Domain-neutral 3-surface workstation showcase + throughput benchmark + 3D ray hit-testing + 3D `AutoSpace` cockpit renders |

---

## 🏁 Performance & Decoupling Summary

- **Eliminates Legacy ~0.5 FPS Bottleneck**: Replaces per-frame CPU pixel rasterization, texture re-uploads, and dynamic luminaire BVH rebuilds with a single instanced GPU draw of `64 B` `GpuSurfaceQuad64` records (~`200–395` quads across all active surfaces).
- **Strict Global Illumination Isolation**: Zero files in `Engine/GeometricRaster/SurfelGi/` or GI `.slang` shaders are modified. `VulkanWorldRenderSequence.h` exposes read-only `QueryPrimaryDepth*` inline accessors so 3D interior geometry (steering wheel rim, dashboard cowl, center console bezel) cleanly occludes 3D planar UI quads via hardware Reversed-Z depth testing.
- **Upstream Synchronization**: Synchronized cleanly with `eosclient0004/Frontier` branch `arena/21615d5b-frontier` (`c2d8721`).

---

## ✔️ Validation Results

| CTest Target | Outcome | Key Telemetry |
| :--- | :--- | :--- |
| `SurfaceCanvasRasterizationValidation` | 🟢 Passed | TrueType SDF sheet verified; `84` 3D ray-plane interactive region hits; `DomainNeutral_MultiSurface_Showcase.png` + `3` 3D cockpit Reversed-Z renders verified |
| `PortalVehicleVerification` | 🟢 Passed | `5/5` portal shapes, live driving, and split-wheel multi-world transit verified (`0.57 s`) |
| `AutoSpaceGameModeSmoke` | 🟢 Passed | Headless Vulkan `AutoSpace` Game Mode frame verified (`320x180`) |
| `FrontierExecutableSmoke` | 🟢 Passed | Full `Frontier` Editor 3-frame Vulkan boot & thought-log flush verified |
