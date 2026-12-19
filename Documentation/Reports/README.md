# 🧩 `Documentation/Reports/` — Completed Work, Frozen

> **TL;DR**: `Reports/` holds finished work: completion reports, remediation write-ups, audits, and research. Files are **frozen once written** — corrections go in a new dated report or in the owning `Plans/` document, never by silently rewriting history. Newest first.

---

## 🏷️ 1. Document Contract

- Filenames describe the outcome (`*Report.md`, `*Audit.md`, `*Research.md`, `*Evaluation.md`), never a to-do.
- Every report keeps its original `> **Status**:` / `**Date**:` header; `**Last audited**` records when the documentation gate last touched it.
- Forward-looking work belongs in [`../Plans/`](../Plans/README.md).

---

## 📝 2. Reports (33, newest first)

| Document | Date | Status | Scope |
| :--- | :---: | :---: | :--- |
| [Deterministic Path Tracer — Determinism, Quality, Realtime Performance Audit](DeterministicPathTracerAuditReport.md) | `2026-11-14` | Complete | 1. Determinism: Bit-identical repeatability across batch sizes, reconfigurations, and independent browser processes. |
| [Geometry Compiler Studio — Solver, Sparse SDF & Nanite Evaluation Findings Report](GeometryCompilerFindingsReport.md) | `2026-11-14` | Complete | The 4-Way WebGPU Geometry Compiler Studio (Experimental/GeometryCompiler/) was built to empirically benchmark four mesh-reducti… |
| [Frontier Repo-Wide Audit Remediation Report](AuditRemediationReport.md) | `2026-11-15` | Complete |  |
| [Frontier World Mirror — Inspector Settings Carousel Report](WorldMirrorInspectorCarouselReport.md) | `2026-11-20` | Complete | The HTML mirror (Experimental/FrontierWorldMirror/) presented every subject's settings as one |
| [📝 UDF Clipmap AO Formatting, Magic-Number Remediation & Build Scope Report (`2026-11-22`)](UdfClipmapAoFormattingReport.md) | `2026-11-22` | Complete | Replaced 64+ inline magic numbers across ClusterCullEncoder.h, ShowcaseGalleryScene.cpp, ApocalypticCityBuilder.cpp, VulkanWorl… |
| [🔍 `ViewportTelemetrySpikeRemediationReport` — `FrontierTiming.log` Audit & Remediation (`2026-11-22`)](ViewportTelemetrySpikeRemediationReport.md) | `2026-11-22` | Complete | Audited all 1,246 telemetry lines (40,080 host ticks on NVIDIA GeForce GTX 1650 SUPER) in FrontierTiming.log. Active GTX GDF GI… |
| [SolidArc Native Blender `.blend` Import & Precision CAD Retopology Report](SolidArcBlendImportReport.md) | `2026-11-23` | Complete | SolidArc now imports native Blender .blend files directly inside FrontierEngine with zero external runtime dependencies (no Ble… |
| [🔍 `WindowsWorkflowAutoSpaceRemediationReport` — Merge Integration, Windows CI Diagnostics & Cross-Build Verification (`2026-11-25`)](WindowsWorkflowAutoSpaceRemediationReport.md) | `2026-11-25` | Complete | Integrated commit 6e27c37 from egoistinbox-hue/Frontier (arena/2809d087-frontier) onto arena/1552dd30-frontier (27e4c41), diagn… |
| [Frontier vs Unreal Engine 5: Low-End GPU Architecture Comparison, Vulkan Optimization Blueprint, Telemetry Forensics, Cyclorama Wall Remediation](UnrealComparisonVulkanOptimizationCycloramaAudit.md) | `2026-12-01` | Complete | ViewportTimingTelemetry.h:22–23 includes FrontierBuildInfo.h, stamped by CMake/StampGitRevisionHeader.cmake:22 using the local… |
| [🧩 Blue-Noise Sampling & Physical Shadow Realism Diagnostic Report (`2026-12-01`)](ShadowBlueNoiseRealismReport.md) | `2026-12-01` | Complete | CURRENT PIPELINE DEFECTS FOUND IN ENGINE/SHADERS/SURFELGI/: |
| [🧩 Physical Shadow Realism Implementation & Validation Report (`2026-12-01`)](ShadowRealismImplementationReport.md) | `2026-12-01` | Complete | While implementing the 7-part plan from ShadowBlueNoiseRealismReport.md, hardware-level code inspection and visual validation u… |
| [🧩 Simulation Stack Delivery Report (`BKL-013` detail)](SimulationStackDeliveryReport.md) | `2026-12-01` | Complete | The native C++20 + .slang simulation stack (ForceFields, Fluid, ParticleSpace, Deformable) shipped through phases D, U, G–M wit… |
| [SolidArc Parametric B-Rep Commercial Production Equipment & Studio Lobby Integration Report](SolidArcCommercialEquipmentReport.md) | `2026-12-02` | Complete | Every production equipment asset is constructed strictly through SolidArc's exact parametric B-rep modeling kernel — constraine… |
| [FERRO — Interactive Mega Plant](MegaPlantLevelReport.md) | `2026-12-03` | Complete | supplied hangar references. Four connected elevations, 16 inspectable equipment groups, original industrial geometry, |
| [SolidArc Mega-Factory Equipment — Schematic Research & Dimension Dossier](SolidArcMegaFactoryResearch.md) | `2026-12-04` | Complete | Every generator below is parameterized from published safety standards and manufacturer catalogue callouts rather than freehand… |
| [Tyre Plume Toroidal Fluid — Root-Cause Report plus Architecture Plan](TyrePlumeToroidalFluidReport.md) | `2026-12-05` | Complete | bash Experimental/TyrePlumePrototype/CompilePlumeShaders.sh /tmp/tyreplume-spv |
| [Vulkan 1.3 + `.slang` GPU Texture Paint, Stamp & Pattern Studios Report](VulkanGpuTexturePaintWorkspaceReport.md) | `2026-12-06` | Complete | All 11 Texturing SPIR-V 1.3 shader entry points plus VectorGuideOverlay.slang compile cleanly via slangc (-profile spirv13 -mat… |
| [🧩 AutoSpace Tyre-Smoke Crash Fix, Thermal Buoyancy & 3D Vortex Turbulence Report (`2026-12-06`)](AutoSpaceTyreSmokeRemediationReport.md) | `2026-12-06` | Complete | AutoSpace runs crash-free on GTX 1650 SUPER (4144 MiB, LowVRAM=YES) and simulates physically buoyant, curl-turbulent, wheel-spi… |
| [🧩 Product Naming Evaluation — `Interchange` vs. `Exchange` (`2026-12-06`)](ProductNamingEvaluation.md) | `2026-12-06` | Complete | Choose Interchange over Exchange — either as bold minimalist 1-word Interchange (if pairing with your studio tag on storefronts… |
| [Camera, SDF AO & XeGTAO Remediation Report](CameraSdfAoRemediationReport.md) | `undated` | Complete | Baseline: rebuilt from c1bbbfd (the commit named safest). Later commits 6936e8c |
| [Forensic Frame-Rate Analysis, Retained Zero-Idle Desktop Architecture, Shutdown-Only Telemetry & Apocalyptic City Racing Level](DesktopZeroIdleRetainedUiApocalypticCityReport.md) | `undated` | Complete | Three independent mechanisms in the previous desktop loop and telemetry HUD interacted to produce the exact 120 FPS and 240 FPS… |
| [Frontier Texture Studio, Brush Studio & Material Studio — Complete Panels & Tool Context Menus Engineering Report](TexturePaintWorkspaceReport.md) | `undated` | Complete | This report documents the complete C++ implementation and visual verification of all docked workspace panels (Outliners, 3D/2D… |
| [Low-End GPU Zero-Spill Shadow Acceleration Report](LowEndZeroSpillShadowAccelerationReport.md) | `undated` | Complete | Profiling on NVIDIA GeForce GTX 1650 SUPER (960x670, revision 77322151) isolated two defects: |
| [Project Browser, Live World Editor Wiring & C++20 Project Generator — Implementation & Verification Report](ProjectBrowserWorkspaceImplementationReport.md) | `undated` | Complete | All four phases of Documentation/Plans/ProjectBrowserWorkspacePlan.md have been implemented using strictly the existing Frontie… |
| [Studio Photography Lobbies, Diagnostic UI Suppression & 3D Transform Gizmo Report](PhotographyLobbiesReport.md) | `undated` | Complete |  |
| [UV Workspace 6-Pillar Completion & Desktop Executables Report](UVWorkspaceFullCompletionReport.md) | `undated` | Complete | 1. UVInteractiveAuthoringValidation (Exhibits/UVInteractiveAuthoringValidation.cpp) — End-to-end verification of .obj and .gltf… |
| [UV Workspace Sync, Single-Concept Naming & Reusable Viewport Report](UVWorkspaceSyncViewportReport.md) | `undated` | Complete | All "And" compound names and Kind / Preset duplicates have been eliminated across Engine/, Exhibits/, and CMakeLists.txt: |
| [VehicleHMI Hybrid SDF + ReSTIR Renderer Audit & GTX Reflection Report](VehicleHmiRendererReflectionReport.md) | `undated` | Complete | Measured directly from the exact shader operations in Frontier-OLD's ReflectionTrace.slang, DistanceMarch.slang (SceneClip0..3… |
| [🚧️ StudioKit CAD Prop Import · Scene Prop Replacement Report](StudioKitSceneReplacementReport.md) | `undated` | Complete | Imported the SolidArc StudioKit equipment library (Automation/StudioKit/, Tools/StudioKitViewer/, Content/Geometry/StudioKit/.g… |
| [🧩 Documentation Cleanup & Redo Baseline Alignment Report](DocumentationCleanupReport.md) | `undated` | Complete | Synchronized branch arena/60be9d3e-frontier to the post-removal working tree (SultanAladin/Frontier@arena/8391e994-frontier, 94… |
| [🧩 Three-Order World Rendering Ground-Up Redo — Completion Report](WorldRenderingRedoReport.md) | `undated` | Complete | Executed every phase of WorldRenderingRedoPlan.md on branch arena/60be9d3e-frontier with zero placeholders, strict BannedWordsV… |
| [🧩 World Rendering Audit Remediation & PROOF 11 Emissive Penumbra — Completion Report](WorldRenderingAuditRemediationReport.md) | `undated` | Complete | Executed every workstream (1–6) of WorldRenderingAuditRemediationPlan.md on branch arena/28ada475-frontier (fast-forwarded clea… |
| [🧩 3D Surfel GI, 4-Tier Direct Lighting & Joint SVGF — Completion & Diagnostic Report (`2026-12-01`)](SurfelGiCompletionReport.md) | `—` | ? | [Gizmo Drag on Dynamic Emissive Orb (fx-emissive-orb, Radius = 0.24 m)] |

---

## 🔍 3. Cross-Cutting Reports

| Report | Why it matters |
| :--- | :--- |
| [DocumentationConsolidationReport.md](DocumentationConsolidationReport.md) | What the 2026-12-19 consolidation changed, phase by phase |
| [DocumentationAuditReport.md](DocumentationAuditReport.md) | The pre-cleanup audit that scoped the work |
| [DocumentationCleanupReport.md](DocumentationCleanupReport.md) | The previous documentation pass (2026-11-20) — historical record |
| [AuditRemediationReport.md](AuditRemediationReport.md) | Historical naming and structural audit |
| [UnrealComparisonVulkanOptimizationCycloramaAudit.md](UnrealComparisonVulkanOptimizationCycloramaAudit.md) | Low-end GPU comparison and Vulkan roadmap evidence |
| [SimulationStackDeliveryReport.md](SimulationStackDeliveryReport.md) | Full delivery detail that used to live inside a single backlog table cell |
