# SolidArc Modular Components, Procedural Prop Library & Colour Channels Plan

**Date**: 2026-12-04  
**Branch**: `arena/65bd1caf-frontier` (imported from `eosclient0003-ctrl/Frontier` @ `arena/29fff9cb-frontier` `f7473fd`)  
**Workspace**: `FrontierSketcher` (`Engine/Workspaces/ParametricSketcher/`) — SolidArc

---

## 🧩 TL;DR

SolidArc previously stored 12 commercial production B-rep builders only inside C++ validation code (`SolidArcProductionEquipment.cpp`), unreachable from the workspace UI and fixed to hardcoded constants, while the remaining studio, garage, and architectural props lived outside SolidArc as raw triangle concatenations (`Projects/AutoSpace/Source/Geometry/StudioProceduralSurface.cpp`). This plan brings every prop into SolidArc as an **exact parametric B-rep modular component**, adds **schema-driven controls with conditional boolean/choice visibility**, adds **per-part RGB + metallic/roughness/emissive colour channels** rendered on GPU in `.slang`, and persists everything natively inside **`.solidarc`** (both reusable component presets and live-editable documents).

---

## 🔍 1. Current-State Audit

| Prop Group | Previous Location | Previous Representation | Reachable in SolidArc UI? |
| :--- | :--- | :--- | :---: |
| 12 Commercial Production Equipment | `Document/SolidArcProductionEquipment.cpp` | Exact B-rep `FeatureTree`, hardcoded constants | 🔴 No (validation binary only) |
| Garage & Workshop Props (`tool-chest`, `tool-cart`, `workbench`, `air-compressor`, `tire-rack`, `diag-cabinet`, `CarLift`, `StudioFan`, `Workstation`, `FlightCases`, `CeilingTruss`) | `Projects/AutoSpace/.../StudioProceduralSurface.cpp` | CPU triangle soup (`AddBox` / `AddTube`) | 🔴 No |
| Architectural Props (`Stair` inside `GarageShell`, `WorldBSunsetDeck` pillars/arch/deck, `TrafficCone`, barriers) | `StudioProceduralSurface.cpp`, `Lobby4TrainingGroundLevel.cpp`, `Content/Geometry/Primitives/` | Triangle soup / static `.GeometrySpace` | 🔴 No |
| Colour Channels | `SketcherMatcap.h` / `SketcherSurface.slang` | Matcap name string only; no RGB / metallic / roughness channel | 🔴 No |
| Modular Component Save | `SolidArcContainerCodec.cpp` | `FeatureTree` + compiled pillars; no component schema or control readings | 🔴 Partial (static tree only) |

---

## 💡 2. Architecture Decisions

**Legend**: Fidelity / Reusability: 🔴 = highest/best, 🚩 = medium, ✔️ = low; Implementation Risk: ✔️ = lowest/best.

| # | Option | Exact B-Rep Fidelity | Live Conditional Controls | Reusable `.solidarc` Presets | Implementation Risk | Verdict |
| :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| 🥇 | **A — Native `[ModularComponent]` schema inside `.solidarc` + deterministic B-rep re-authoring via shared `SolidArcCadRecorder`** | 🔴 | 🔴 | 🔴 | ✔️ | **Selected** |
| 🥈 | B — Embed `ProceduralGeometryRegistry` triangle meshes as reference surfaces | ✔️ (polygon soup) | 🚩 | 🚩 | 🚩 | Rejected: violates SolidArc B-rep mandate |
| 🥉 | C — Static `.blend` / `.GeometrySpace` imports per prop variant | ✔️ | ✔️ (none) | ✔️ | ✔️ | Rejected: not procedural, combinatorial explosion |

### Why Option A Wins
1. Every control edit re-authors a genuine constrained `FeatureTree` (sketches, extrusions, revolutions, lofts, G1 pipe sweeps, General Fuse Booleans, rolling-ball fillets), so the result stays editable face-by-face in SolidArc and exports cleanly to STEP / STL / `.solidarc`.
2. Reusing the proven `EquipmentBuildRecorder` (extracted to `SolidArcCadRecorder.h`) preserves all B-rep kernel mitigations from `SolidArcCommercialEquipmentReport.md` (G1 elbow rounding, analytical carrier intersections, non-coplanar cut margins).
3. `.solidarc` stays one unified container: Tier 1 TOML gains `[ModularComponent]` + `[Appearance.ColourChannels]`, while Tier 2 keeps `EmbeddedGeometrySpace`, `EmbeddedParametricCurves`, and optional `BSDF`/`VSDF`.

---

## 🧩 3. Schema: Conditional Controls & Colour Channels

### 3.1 Control Categories & Conditional Visibility

| Category | UI Control | Example (`Architectural.Stair`) |
| :--- | :--- | :--- |
| `Scalar` | Unit-tagged drag slider (`m`, `mm`, `deg`) | `StepGoing` (`0.28 m`), `StairWidth` (`1.20 m`), `TreadThickness` (`0.045 m`) |
| `Count` | Integer slider | `StepCount` (`1 … 40`), `PostSpacingSteps` (`1 … 6`) |
| `Toggle` | SolidArc switch | `RailingEnabled`, `RisersClosed`, `MidRailEnabled`, `BalustersEnabled` |
| `Choice` | Segmented selector / dropdown | `HeightMode` (`Riser Height` / `Total Rise`), `StringerStyle` (`Sawtooth` / `Closed Channel` / `Mono Spine` / `Floating`), `RailingSides` (`Left` / `Right` / `Both`) |

**Chained visibility rule**: each `ModularControlDescriptor` declares `VisibleWhenKey` + `VisibleWhenReading`. Visibility is evaluated recursively against current readings:
- `RailingEnabled = off` hides the entire Railing group (`RailingSides`, `RailingHeight`, `PostSpacingSteps`, `PostThickness`, `HandrailRadius`, `MidRailEnabled`, `BalustersEnabled`).
- `MidRailEnabled = on` (inside Railing) reveals `MidRailHeight` + `MidRailRadius`.
- `HeightMode = Total Rise` swaps `RiserHeight` → `TotalRise` (`Riser = TotalRise / StepCount`).
- `StringerStyle = Floating` hides `StringerThickness` / `StringerDepth`; `Mono Spine` centres one spine beam.

### 3.2 Colour Channels (`[Appearance.ColourChannels]`)

| Field | Meaning | GPU Transport |
| :--- | :--- | :--- |
| `Name` / `Caption` | Stable channel key (`Treads`, `Stringers`, `Railing`, `Hardware`, `Diffuser`) | Index `1 … 255` in face word bits `17 … 24` (`0` = neutral) |
| `LinearRgb` | Linear-sRGB albedo / MatCap tint | `StructuredBuffer<float4>` slot 3 (`RgbMetallic`) |
| `Metallic` · `Roughness` | Studio dielectric ↔ conductor response | `RoughnessEmissive` `.x` / `.y` |
| `Emissive` | Self-lit diffuser / tally multiplier | `RoughnessEmissive` `.y` |

Body assignments persist in `Appearance.BodyColourChannels` (with optional per-face `FaceColourChannels`) and survive regeneration because body keys (`Extrude#N`) and persistent face names are re-resolved by channel name.

### 3.3 `.solidarc` Persistence Modes

| Mode | Action in SolidArc | Result |
| :--- | :--- | :--- |
| **Component Preset** | `Modular` tab → **Save Preset (.solidarc)** | Writes `Content/SolidArc/ModularComponents/<Name>.solidarc` with `[ModularComponent]`, colour channels, embedded `PreviewPng`, `FeatureTree`, `GeometrySpace`, `Curves`; immediately listed in the Modular Library for reuse |
| **Live Document** | `Ctrl+S` / `Ctrl+Shift+S` | Any document with an active modular binding keeps `[ModularComponent]`; reopening restores sliders, toggles, and colour channels |
| **Capture Custom Component** | `Modular` tab → **Save Current as Component** | Exposes user `FeatureTree` variables + document colour channels as a reusable `.solidarc` component |

---

## 🏷️ 4. Prop Library Coverage (27 Built-In Parametric B-Rep Templates)

| Category | Templates | Key Procedural Controls |
| :--- | :--- | :--- |
| **Architecture** (7) | `Stair`, `Guardrail`, `Pillar`, `ArchPortal`, `RaisedDeck`, `TrafficBarrier`, `TrafficCone` | Step count/going/width/thickness/riser, railing sub-controls, flutes, arch span/rise, deck height/skirt, barrier variant, cone reflective bands |
| **Workshop & Garage** (8) | `ToolChest`, `Workbench`, `TireRack`, `FlightCase`, `StudioFan`, `CeilingTruss`, `AirCompressor`, `CarLift` | Drawer rows/banks/casters, pegboard/vise/shelf, tiers & tyres per tier, latches/wheels, blades/cage/tilt, truss bays/diagonals, tank/motor, post spacing/arms |
| **Production Equipment** (12) | `CinemaCamera`, `FluidHeadTripod`, `StraightDollyTrack`, `CurvedDollyTrack`, `TrackDollyCarriage`, `AssembledTrackCameraRig`, `BarnDoorFresnel`, `WheeledLightStand`, `OverheadSoftboxBank`, `OctabankStrobe`, `LedRimPanel`, `ParabolicUmbrella` | Lens/matte box/handle/monitor, spread/extension/spreader/pan bar, track length/gauge/tie count/feet, curve radius/arc angle, deck/push bar, barn door flare/yoke, stand height/casters/ballast, softbox width/depth/bays, panel size/louver cells, canopy diameter/facets |

---

## 🚧 5. Execution Sequence & Verification Gates

| Step | Files | Verification |
| :---: | :--- | :--- |
| 1 | `SolidArcCadRecorder.h`, `SketcherMatcap.{h,cpp}`, `SketcherScene.{h,cpp}`, `SketcherRasterization.{h,cpp}`, `SketcherSurface.slang`, `SketcherProjection.slang` | SPIR-V compiles; existing `SolidArcProductionEquipmentValidation` stays 12/12 |
| 2 | `SolidArcModularComponent.{h,cpp}`, `SolidArcArchitecturalProps.{h,cpp}`, `SolidArcWorkshopProps.{h,cpp}`, parameterized `SolidArcProductionEquipment.cpp` | Default + boundary parameter sweeps produce `SoundCondition == true` |
| 3 | `SketcherDocument.{h,cpp}`, `SketcherDocumentCodec.{h,cpp}`, `SolidArcContainerCodec.cpp` | Byte-exact TOML roundtrip; `.solidarc` preset save/load/rebuild parity |
| 4 | `SketcherInterface.{h,cpp}` (`Modular` Inspector tab + Construct drawer section + preset library) | `SketcherWorkspaceValidation` + live offscreen UI capture |
| 5 | `Exhibits/ParametricSketcher/SolidArcModularComponentValidation.cpp` | Emits `Content/SolidArc/ModularComponents/*.solidarc` + GPU colour-channel `.png` capture sheet under `Exhibits/Images/SolidArcModularComponents/` |
