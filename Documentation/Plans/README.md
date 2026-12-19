# 📝 `Documentation/Plans/` — Forward-Looking Specifications

> **TL;DR**: `Plans/` holds work that is **not finished** — architecture specs, remediations, and redo blueprints, each with a mandatory status header. Completed work moves to [`../Reports/`](../Reports/README.md); superseded material goes to [`../Archive/`](../Archive/README.md). Rebuild the browser view with `python3 Automation/BuildMarkdownViewer.py`.

---

## 🏷️ 1. Document Contract

Every file in this folder opens with:

```text
> **Status**: Active | Complete | Superseded · **Date**: YYYY-MM-DD · **Last audited**: YYYY-MM-DD (`<commit>`)
```

- `python3 Automation/CheckDocumentation.py` fails when a plan has no status header.
- A plan that has shipped belongs in `../Reports/`, not here.
- `SessionNotes.md` is the live notepad and is exempt from the header rule.

---

## 🚧 2. Active Plans (47)

| Document | Date | Status | Scope |
| :--- | :---: | :---: | :--- |
| [Active Plan: `.Space` Formats, Codecs, Revision & Workspace Folder Structure](DocumentSpacesRevisionPlan.md) | `undated` | Active | Every native .Space container uses the Two-Tier Hybrid Framing (UTF-8 PascalCase TOML manifest at top + 64-byte-aligned SFNT/TT… |
| [Active Plan: Vector Field Simulation, 19 Force Laws & `VectorFieldVisualizer` C++20 Architecture](VectorFieldArchitecturePlan.md) | `2026-11-20` | Active | Per Documentation/BannedWordsVocabulary.md and Documentation/AgenticInstructions/SKILL-Naming.md, several brainstorm terms requ… |
| [C++ Project Browser, Auto-Generated Project Structure & Frontier Editor Integration Plan](ProjectBrowserWorkspacePlan.md) | `undated` | Active | 💡 Decision: Option A (FrontierEngine.dll + FrontierWorkspaceUi.dll + ProjectExecutionRunner) — gives every generated user proje… |
| [ContentBrowser Architecture & Implementation Report](ContentBrowserArchitecturePlan.md) | `undated` | Active | DocumentStreamThread::DetectStorageHardwareTier(MountTargetPath) |
| [Data-Driven `*Space` Content Formatting & Default Content Generator Plan](DataDrivenSpaceContentFormattingPlan.md) | `undated` | Active | .InSpace was an invalid abbreviated contraction of .InstanceSpace and has been purged. Below is the mandatory comparison table… |
| [Deterministic Path Tracer — Round 3 Lossless WebGPU Optimization Report & C++ Vulkan Architecture Specification](DeterministicPathTracerVulkanOptimizationPlan.md) | `2026-11-14` | Active | 1. Implemented pixel-for-pixel lossless algorithmic and GPU-architecture optimizations in the HTML/WebGPU Deterministic Path Tr… |
| [Document Containers, Sub-Formats & Instance Concepts](DocumentFormatsInstancePlan.md) | `undated` | Active | Every native Frontier asset on disk uses a Two-Tier Hybrid Container under one Global Extension (following Option 1A natural do… |
| [Environment Construct & Outliner Directive Parity Plan](EnvironmentConstructDirectivePlan.md) | `undated` | Active | Branch synced to unassignedinbox/Frontier@1828eae. The pinned HTML reference (eosclient0001-rgb/Frontier@2fd4c62, Experimental/… |
| [Experimental editor UI to native Frontier: port plan](ExperimentalEditorUiPortPlan.md) | `undated` | Active | 1. Use an isolated checkout of the pinned source. Inspect Experimental/ProjectZeroEditor/Build.mjs, index.html, dependencies, a… |
| [Forensic Root-Cause Audit on `82be297` & Step-by-Step Implementation Plan](GtxShadowSwitchScalingPlan.md) | `undated` | Active | When 82be297 removed per-pixel noise ((void)PixelXY;), three multi-ray / multi-frame shadow paths kept large spatial or tempora… |
| [Fracture Workspace & Geometry/Physics Fracture C++20 Implementation Plan](FractureWorkspaceImplementationPlan.md) | `2026-11-15` | Active | 1. ExecutionModeStrip.{h,cpp} (Engine/Components/Controls/): |
| [Frontier `Engine/Serialization/` — General-Purpose Format Architecture, Embedded Multi-Pillar Containers & Persistent `DependencyOrder` Plan](SerializationArchitecturePlan.md) | `2026-11-23` | Active | Comprehensive general-purpose serialization blueprint for Frontier covering every authoring and runtime pillar — from textures,… |
| [Frontier Baking, Hardware Telemetry, Cluster LOD, Icon Capture & TextureStudio UI Plan](BakingHardwareClusterIconPlan.md) | `2026-11-14` | Active | CLAUDE.md §2.7, SKILL-Naming.md Gate ⑦, and BannedWordsVocabulary.md now strictly ban the conjunction And inside filenames, typ… |
| [Frontier C++20 + Vulkan 1.3 Vector Field & `.VectorFieldSpace` Architecture Plan](VectorFieldVulkanConversionPlan.md) | `2026-11-20` | Active | This plan defines the native ISO C++20 + Vulkan 1.3 .slang implementation of the Force Field runtime and Editor visualizer insi… |
| [Frontier ColourSpace Modular Architecture Plan](ColourSpaceArchitecturePlan.md) | `undated` | Active | Colour is a cross-cutting radiometric & artistic primitive shared by every visual workspace in Frontier. Placing colour ramp or… |
| [Frontier Component Editor Architecture Plan (Component Class Workspace, Physics Constraints, PBR Direct Rendering & `ControlVehicle`)](ComponentEditorArchitecturePlan.md) | `undated` | Active | Frontier's Component Editor is the native C++20 + Vulkan .slang workspace for authoring reusable multi-part assemblies (Compone… |
| [Frontier Deformable XPBD, 3D Volumetric FEM & Vertex Motion Atlas Architecture Plan](DeformableFemVatArchitecturePlan.md) | `—` | Active | 1. Unified Deformable Physics (Engine/SimulationSpace/Deformable/) |
| [Frontier Particle Rendering, Vehicle Derez/MoGraph, Procedural Snow/Sprite Texturing, Animated Materials & Content Browser Plan](ParticleRendererDerezMaterialTexturePlan.md) | `2026-11-20` | Active | With the Cloth & Rigging (001–005) and Silk & Curl (024–033) batches achieving validated 1:1 visual parity against Experimental… |
| [Frontier Rendering & Deterministic Raytracing Architecture Plan](RenderingRaytracingArchitecturePlan.md) | `undated` | Active | Measured across both offline C++20 reference verification (1280×720) and live hardware execution (AMD Radeon RX 9060 XT, 120 FP… |
| [Frontier World Rendering & Unified Global Distance Field Replacement Plan](UnrealGlobalDistanceFieldArchitecturePlan.md) | `undated` | Active | Every commit and shader across Phases 1–5 MUST satisfy ALL eight rules below without exception: |
| [Game Engine & Hybrid SDF + ReSTIR Vulkan 1.3 Bringup Plan](GameEngineBringupPlan.md) | `undated` | Active | +--------------------------------------------------------------------------------------------------+ |
| [Master Remediation, Input Architecture & `CameraComponent` Plan](RemediationInputCameraPlan.md) | `undated` | Active | ① UVWorkspaceRasterizer.cpp:351 builds GizmoDepthOffProgram with DepthTestAndWrite = false (depthTestEnable = |
| [Native C++20 & `.slang` UV Workspace Architecture Plan](UVWorkspaceArchitecturePlan.md) | `undated` | Active | 💡 Locked Rulings: |
| [NetworkingSpace, Multi-Transport (Sovereign UDP + EOS + Photon) & Gameplay/Network Policy Bringup Plan](NetworkingPolicyBringupPlan.md) | `undated` | Active | Because Engine/NetworkingSpace/ and the Rendering stack share zero source files, we can execute Networking BEFORE Rendering, AF… |
| [Note (1608)](Note-1608.md) | `undated` | Active | ColourSpace |
| [Parametric Sketcher Integration Plan (SolidArc → Frontier-1)](ParametricSketcherIntegrationPlan.md) | `undated` | Active | Source reference: unassignedinbox/Frontier-OLD (arena/255c3b21-frontier @ 30728d450f6a97e4d4e7b7f4a8f0016e3fa1ebc8). |
| [Parametric Sketcher Overhaul, Frontier Interchange/Exchange & Multi-Workspace Input Plan](ParametricSketcherOverhaulPlan.md) | `undated` | Active | 1. Replace ParametricPolygonBridge with Frontier Interchange / Exchange |
| [Project Zero Editor Inspector 1:1 Pixel-Parity Port Plan](ProjectZeroInspectorExactPortPlan.md) | `undated` | Active | Port the authentic HTML/CSS/JSX Editor Inspector cards from eosclient0001-rgb/Frontier@arena/d929ef36-frontier (6392b471, Exper… |
| [Project-Defined User UI Inspectors — Architecture & Authoring Foundation](ProjectUserInspectorFoundation.md) | `undated` | Active | Frontier maintains a strict architectural boundary between Engine-Owned Native Inspectors and Project-Owned User Inspectors: |
| [Session Notes](SessionNotes.md) | `2026-12-03` | Active | Write or paste notes, feedback, or snippets here while reviewing plans. |
| [SolidArc Modular Components, Procedural Prop Library & Colour Channels Plan](SolidArcModularComponentsPlan.md) | `2026-12-04` | Active | SolidArc previously stored 12 commercial production B-rep builders only inside C++ validation code (SolidArcProductionEquipment… |
| [Threading, Priority Budgets & Watchdog Architecture Plan](ThreadingArchitecturePlan.md) | `undated` | Active | 💡 Recommendation: Option A — isolates DebugThread, WorkspaceThread, GameThread, EditorThread, and AudioThread so no domain can… |
| [Unified Botanical & Foliage System Plan (Procedural Geometry + Baked 2.5D Leaf & Noisy-Capsule SDF + `WorldPartition` GPU↔CPU Authority)](UnifiedBotanicalSystemPlan.md) | `undated` | Active | Frontier assets serialize TOML internally via toml++ under a single semantic domain suffix (matching .SoftBody, .FluidGrid, .Ge… |
| [Unified Material Space, Hybrid Visibility Rasterization & Rendering Bringup Plan](MaterialVisibilityRenderingBringupPlan.md) | `2026-11-10` | Active | 1. Calibrated Deterministic Shadows & Octahedral Irradiance Lattice (:8097 & Vulkan 1.3 fixes), |
| [UV Editor HTML-to-C++ Port: Rendering Fixes and Parity Follow-up](UVWorkspaceHtmlPortProgress.md) | `undated` | Active | 1. Compile ExternalPackages/imgui/backends/imguiimplvulkan.cpp against the same pinned ImGui revision as imgui.cpp; enable IMGU… |
| [World Instance Architecture, `.Instance` Document Format & Dual Execution Loop Plan](WorldInstanceArchitecturePlan.md) | `undated` | Active | Every placed world participant — geometry surfaces, suns, moons, atmosphere media, cloud decks, luminaires, cameras, particle c… |
| [World Render Engine Unification Plan (5 Engines + Shadow Lab + BVH Reflections)](WorldRenderEngineUnificationPlan.md) | `undated` | Active | Preserve WorldRenderTier (Tier1GtxCalibrated, Tier2RtxDeterministic) as compatibility aliases/mappings while introducing the ex… |
| [World Rendering Audit & Full-Stack Remediation Plan](WorldRenderingAuditRemediationPlan.md) | `undated` | Active | 1. Workstream 1 — PROOF 11 (SdfEmissivePenumbraSequence, .slang, SdfEmissivePenumbraValidation): Match download.png (1232×648)… |
| [💡 `UnifiedLightingArchitecturePlan` — Unified Photometric, Automotive, Softbox, Self-Lit & Environment Lighting (`2026-11-25`)](UnifiedLightingArchitecturePlan.md) | `2026-11-25` | Active | Do not use view-frustum Clustered Lighting or standalone temporal reservoir sampling (ReSTIR DI) as Frontier's primary direct-l… |
| [🚩 Frontier JoltPhysics Vehicle Dynamics & ControlVehicle Validation Report](VehiclePhysicsJoltMigrationPlan.md) | `undated` | Active | 1. Vocabulary Governance & Wait-Free Publication Cleanup (2a39c26) |
| [🚩 GTX Global Distance Field & 60–120 FPS Viewport Optimization Plan](GtxGlobalDistanceFieldOptimizationPlan.md) | `undated` | Active | Exact root-cause diagnosis of the 10–12 FPS (24.88 ms GPU World even at 480x248 in image-3.png) and spatial banding / checker s… |
| [🚩 Unified ForceFields, Particle Physics, XPBD & Fluid 1:1 Native Port Plan](UnifiedFluidParticleForceFieldPortPlan.md) | `2026-11-23` | Active | Authoritative, zero-divergence 1:1 native C++20 + Vulkan 1.2 .slang porting blueprint converting the unified HTML/WebGL2/WebGPU… |
| [🚩️ Vehicle Instrumentation GPU Architecture & 0.5 FPS Forensic Plan](VehicleInstrumentationArchitecturePlan.md) | `undated` | Active | Replaces CPU pixel-loop cockpit rendering (0.5 FPS, 2.42 MB/tick upload, synchronous PCIe readback, and GI megakernel injection… |
| [🧩 Botanical Procedural Geometry & 3-Tier Forest Plan (`Engine/GeometrySpace/Procedural/`)](BotanicalForestArchitecturePlan.md) | `undated` | Active | Upgrade the existing starter ProceduralTreeGenerator ("procedural.tree") inside Engine/GeometrySpace/Procedural/ into a Weber &… |
| [🧩 Cross-Thread Reading Publication & Physics Constraints Report](CrossThreadPhysicsConstraintPlan.md) | `undated` | Active | 💡 Selected Mechanism: PublishedReadingExchange<ReadingType, BankSlotCount = 8u> packs (SlotIndex / PendingReaders / Epoch) into… |
| [🧩 EOS Identity Configuration & Photon Realtime Integration Plan (`2026-12-06`)](EosIdentityPhotonIntegrationPlan.md) | `2026-12-06` | Active | Yes (Y) — both Google Drive folders are accessible, and EOS 1.19.2.1 + Photon Realtime 6.0.0-preview-347 are wired end-to-end a… |
| [🧩 Unified 3-System Lighting C++ / Vulkan / Slang Porting Plan](UnifiedLightingCppPortPlan.md) | `—` | Active | The C++ port synthesizes the best validated components from all three interactive prototypes: |

---

## 🟢 3. Completed Specifications (7)

Specifications whose implementation shipped but whose narrative is still worth keeping for design rationale.

| Document | Date | Status | Scope |
| :--- | :---: | :---: | :--- |
| [Celestial, Atmospheric Sky & Volumetric Clouds System Plan](CelestialSkyCloudsSystemPlan.md) | `undated` | Complete | All new directories and files fit directly inside Frontier's canonical Documentation/FolderStructure.md tree: |
| [Frontier Dynamic & Procedural Material Plan (Layer-Stack First — No Node Editor Required)](DynamicMaterialSystemPlan.md) | `—` | Refined | Artists want the capabilities of Unreal Material Instances and Blender procedural shaders (live animated sliders, procedural no… |
| [Frontier ParticleSpace Modular C++20 Port Plan](ParticleSpaceModularPortPlan.md) | `2026-11-20` | Complete | Every C++20 file, namespace, type, enum, .slang shader, and .ParticleSpace format block obeys Frontier's architectural standard… |
| [Modular Generic Inspector Architecture & 1:1 Parity Plan](ModularInspectorArchitecturePlan.md) | `—` | Approved | 1. Zero Monolithic Buckets: |
| [Native VectorGraphics Workspace (Pattern & Stamp Studio) — GPU ThorVG + Vulkan `.slang` Architecture Plan](VectorGraphicsWorkspacePlan.md) | `undated` | Complete | Inside ExternalPackages/thorvg/src/renderer/: |
| [Projects Root, Reference Project `Untitled`, Tight `RuntimeLifecycle` & Unified Policy Plan](ProjectLifecyclePolicyPlan.md) | `—` | ? | With Frontier's 63-format DocumentContainerCodec (TOML Header + 64 B-aligned binary sections + MemoryMappedFileView + Execution… |
| [🧩 World Rendering Ground-Up Redo Plan (🟢 Complete — See [WorldRenderingRedoReport.md](../Reports/WorldRenderingRedoReport.md))](WorldRenderingRedoPlan.md) | `—` | ? | First, purge every remaining SDF and 3D Volume SDF-baking unit from Engine/ (archiving GpuSdfBaker and volume SDF .slang units… |

---

## 🔍 4. Audits, Notes & Tooling

| File | Purpose |
| :--- | :--- |
| [SessionNotes.md](SessionNotes.md) | Live implementation notepad (exempt from the status header rule) |
| `MarkdownStudioViewer.html` | Self-contained browser viewer built by `python3 Automation/BuildMarkdownViewer.py` |
