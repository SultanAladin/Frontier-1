# SolidArc Modular Parametric Components & Procedural Prop Suite

**Date:** 2026-12-04  
**Branch:** `arena/1405c957-frontier-1` (rebased/merged atop `eosclient0003-ctrl/Frontier@b7bd15e`)  
**Scope:** Modular Parametric Component architecture (typed controls, conditional boolean visibility gating, live Colour Channels, unified `.solidarc` persistence), SolidArc Inspector authoring UI, 14 procedural B-rep props authored in SolidArc (`Content/SolidArc/Props/*.solidarc`), and live `AutoSpace` integration.

---

## 1. Architecture Summary

### 1.1 Modular Parametric Component Specification (`SolidArcModularComponent.{h,cpp}`)
Every SolidArc `SketcherDocument` now carries a first-class `ModularComponentSpecification` stored inside the deterministic `[ModularComponent]` TOML section of `.solidarc` containers and preserved through `SketcherHistoryEntry` snapshots, `CloneSketcherDocument`, `SketcherDocumentCodec`, and `SolidArcContainerCodec`:

- **Typed Parametric Controls (`ModularControlCategory`)**: `Scalar` (units, min/max/step), `Integer` (min/max), `Toggle` (boolean), and `Choice` (named option list).
- **Dynamic Conditional Visibility Gating**: Any control or colour channel may declare `VisibilityControl` + `VisibilityRequiredToggle` (evaluated via `QueryControlVisibleCondition` / `QueryColourChannelVisibleCondition`). For example, on `ModularStaircase.solidarc`, toggling `RailingEnabled` (`Include Railing`) dynamically shows/hides 6 dependent railing controls (`RailingHeight`, `HandrailRadius`, `PostRadius`, `MidRailEnabled`, `RailingSide`, `PostSpacingSteps`) and the `RailingFinish` colour channel, while regenerating the manifold B-rep live.
- **Custom User-Authored Modular Components**: Any CAD document can be promoted via `EnableModularComponentOnDocument`, extended with custom controls (`AddModularControlToDocument`, binding either to `FeatureParameter` variables or body visibility via `ControlledBodyKeys`) and custom Colour Channels (`AddModularColourChannelToDocument`, `AssignModularChannelToSelection`), and persisted losslessly to `.solidarc`.
- **Live Colour Channels (`ModularColourChannel`)**: Named material channels carrying `DefaultSrgb`, `CurrentSrgb`, `Metallic`, `Roughness`, `EmissiveStrength`, and fallback `MatcapName`. Inside SolidArc, `ComposeModularColourChannelMatcap` synthesizes 256×256 lit-sphere MatCap texture layers (`"Channel:<Name>"`) in `AssembleSketcherMatcaps` and resolves per-face/body assignments in `ComposeSketcherMatcapLayers` with zero shader ABI breakage. Inside `AutoSpace`, `ConstructSolidArcPropSurface` maps each decoded `.solidarc` Colour Channel directly onto PBR studio materials.

### 1.2 SolidArc Inspector UI (`SketcherInterface.{h,cpp}` & `SketcherWorkspaceHost.cpp`)
Added the **Modular Component** Inspector card in the Geometry tab:
- **Modular Prop Library Loader**: Dropdown + `Load` button to open any of the 14 parametric B-rep props directly into the viewport.
- **Live Grouped Controls**: Sliders, steppers, checkboxes, and combos dynamically filtered by active boolean visibility gates.
- **Live Colour Channels**: Inline `ImGui::ColorEdit3` swatches + `Apply` to selected bodies/faces with instant GPU MatCap refresh.
- **Authoring Drawer**: `+ Convert Current Document to Modular Component`, `+ Add Control` (with `Show When` conditional Toggle gate selector), `+ Add Channel`, `Reset Defaults`, and `Save .solidarc`.

---

## 2. 14 Modular SolidArc Props (`Content/SolidArc/Props/*.solidarc`)

Combined with the 12 existing production equipment assets in `Content/SolidArc/ProductionEquipment/`, Frontier now ships **26 parametric B-rep `.solidarc` props**.

| # | Prop Identifier | File (`Content/SolidArc/Props/`) | Controls | Colour Channels | Bodies | B-Rep Faces | Triangles | Container Size | Extents (X × Y × Z m) |
|---:|---|---|---:|---:|---:|---:|---:|---:|---|
| 01 | `ModularStaircase` | `ModularStaircase.solidarc` | 17 | 4 | 50 | 388 | 4,900 | 1,090.7 KB | 1.52 × 4.12 × 4.51 |
| 02 | `TetherWorkstation` | `TetherWorkstation.solidarc` | 7 | 6 | 23 | 151 | 3,148 | 705.2 KB | 3.19 × 1.22 × 1.07 |
| 03 | `FlightCaseStack` | `FlightCaseStack.solidarc` | 7 | 4 | 11 | 80 | 1,776 | 476.4 KB | 1.36 × 0.93 × 0.77 |
| 04 | `StudioWindFan` | `StudioWindFan.solidarc` | 8 | 5 | 39 | 194 | 5,804 | 1,002.1 KB | 1.32 × 0.76 × 1.81 |
| 05 | `StudioFlagStand` | `StudioFlagStand.solidarc` | 5 | 3 | 9 | 48 | 3,646 | 629.0 KB | 0.91 × 3.14 × 5.02 |
| 06 | `FourPostCarLift` | `FourPostCarLift.solidarc` | 6 | 5 | 34 | 297 | 10,892 | 1,733.4 KB | 5.74 × 3.37 × 3.87 |
| 07 | `RollingToolChest` | `RollingToolChest.solidarc` | 8 | 5 | 37 | 272 | 5,676 | 1,057.5 KB | 1.93 × 0.71 × 1.71 |
| 08 | `PitToolCart` | `PitToolCart.solidarc` | 6 | 5 | 24 | 151 | 4,250 | 804.7 KB | 2.00 × 0.74 × 1.47 |
| 09 | `PitWorkbench` | `PitWorkbench.solidarc` | 7 | 6 | 36 | 292 | 16,536 | 2,328.6 KB | 2.98 × 0.82 × 2.04 |
| 10 | `AirCompressorCart` | `AirCompressorCart.solidarc` | 4 | 6 | 22 | 78 | 4,554 | 811.8 KB | 1.53 × 0.68 × 2.10 |
| 11 | `MotorsportTireRack` | `MotorsportTireRack.solidarc` | 5 | 5 | 34 | 159 | 4,984 | 922.9 KB | 2.59 × 1.63 × 2.27 |
| 12 | `TelemetryDiagCabinet` | `TelemetryDiagCabinet.solidarc` | 5 | 4 | 10 | 72 | 2,188 | 475.0 KB | 1.16 × 0.87 × 1.73 |
| 13 | `CableProtectorRamp` | `CableProtectorRamp.solidarc` | 5 | 2 | 7 | 70 | 444 | 363.2 KB | 1.90 × 0.54 × 0.11 |
| 14 | `ModularCeilingTruss` | `ModularCeilingTruss.solidarc` | 6 | 2 | 52 | 156 | 6,000 | 981.6 KB | 4.08 × 0.44 × 0.39 |

Total disk footprint across all 14 unified `.solidarc` containers (each embedding TOML FeatureTree, `[ModularComponent]`, watertight GeometrySpace, ParametricCurves, and 480×320 PNG preview thumbnail): **14 MB**.

---

## 3. Visual Proofs (SwiftShader Vulkan GPU Renders)

### 3.1 Full 14-Prop Modular SolidArc Contact Sheet
![All 14 Modular SolidArc Props](../../Exhibits/Images/SolidArcModularProps/ModularPropsSuiteSheet.png)

### 3.2 `ModularStaircase.solidarc` Live Variants (Default w/ Railing · Compact `RailingEnabled=false` · Wide Custom Colour Channels)
![ModularStaircase Live Variants](../../Exhibits/Images/SolidArcModularProps/ModularStairVariantsProof.png)

### 3.3 Hero Close-Ups (`RollingToolChest`, `FourPostCarLift`, `StudioWindFan`)
![RollingToolChest Hero](../../Exhibits/Images/SolidArcModularProps/RollingToolChest_Hero.png)
![FourPostCarLift Hero](../../Exhibits/Images/SolidArcModularProps/FourPostCarLift_Hero.png)
![StudioWindFan Hero](../../Exhibits/Images/SolidArcModularProps/StudioWindFan_Hero.png)

### 3.4 Live `AutoSpace` Vulkan GI Integration (Lobbies 1, 2, 3)
Replaced procedural prop geometry in `StudioProceduralSurface.cpp` and `Lobby3RacingGarageLevel.cpp` (`TetherWorkstation`, `FlightCaseStack`, `StudioWindFan`, `FourPostCarLift`, `RollingToolChest`, `PitToolCart`, `PitWorkbench`, `AirCompressorCart`, `MotorsportTireRack`, `TelemetryDiagCabinet`, `CableProtectorRamp`, and left/right mezzanine `ModularStaircase`) with real decoded `.solidarc` containers:

![AutoSpace Lobby 3 Motorsport Garage](../../Exhibits/Images/AutoSpace/studio-lobby-3-Hero34-VulkanGi.png)
![AutoSpace Lobbies Proof Sheet](../../Exhibits/Images/AutoSpace/AutoSpaceStudioLobbiesProofSheet.png)

---

## 4. Verification Summary

| Validation Exhibit / Target | Result | Key Assertions |
|---|---|---|
| `SolidArcModularPropsValidation` | **PASS (14/14)** | All 14 props manifold (`SoundCondition == true`), deterministic TOML + binary `.solidarc` roundtrip, `ModularStaircase` 3-variant live parameterization + `RailingEnabled` visibility gating (`50` vs `20` vs `42` bodies), custom user modular `.solidarc` roundtrip |
| `AutoSpaceStudioValidation` | **PASS (36/36)** | Lobby 1, Lobby 2, Lobby 3 Vulkan GI renders + Outliner contract (`rows=46`) with SolidArc modular props active |
| `SketcherDocumentValidation` | **PASS (10/10)** | Existing SolidArc document history, undo/redo, and codec invariants intact |
| `SolidArcUnifiedContainerValidation` | **PASS (7/7)** | Unified `.solidarc` container binary/BSDF/STEP roundtrip intact |
| `FrontierSketcher` | **BUILT (0 warnings)** | Standalone SolidArc application links cleanly with Modular Component UI |
