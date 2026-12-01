# 🧩 Scene Workspace & Editor Interface 1:1 HTML-to-C++ Parity Plan

> **TL;DR**: Synced `arena/4cfd63f6-frontier-1` to upstream `eosclient0004/Frontier` `arena/f4720d88-frontier` (`7634ed0`) and mapped every invented or divergent C++ UI surface in `Engine/Components/`, `Engine/Editor/`, and `Engine/Workspaces/` against `Experimental/ProjectZeroEditor/` (`4` Studio Lobbies + floating `.vp-tools-bar` dock across `Object`, `Mesh`, `UV`, `Paint`, `Terrain`). Execution is strictly gated in **7 reviewable batches**: render live HTML `.png` first → port 1:1 to C++ (`ThemeRepository` palette, **Render Settings untouched**) → verify deterministic C++ `.png` matches HTML `.png` before advancing.

---

## 🔍 1. Core Architectural Decisions & Guardrails

*Legend — Maintenance / Divergent Code Risk: `✔️` = lowest/best · Visual & Functional Parity: `🔴` = highest/best.*

| Decision Area | Option A | Option B | Rank & Choice |
| :--- | :--- | :--- | :--- |
| **Viewport Toolbar Architecture** | **🥇 Data-driven single floating dock (`ViewportWorkspaceSpecification[5]`)** (`✔️` risk · `🔴` parity) | Per-mode conditional `if/else` toolbar drawers (`🔴` risk · `✔️` parity) | **🥇 Option A** — Zero per-mode layout branching; one `ConstructFloatingToolsCapsule` renders `Object`, `Mesh`, `UV`, `Paint`, `Terrain` (`Alt+1..5`) in either `Top` or `Bottom` dock slot. |
| **Colour & Theme Binding** | **🥇 1:1 HTML geometry/tokens + dynamic `ThemeRepository` surfaces & accent** (`✔️` risk · `🔴` parity) | Hardcoded HTML `#2f3525 / #c4d498` sage hex literals (`🚩` risk · `🚩` parity) | **🥇 Option A** — Matches every pixel radius, spacing, font weight, micro-divider, and accent rule 1:1 while honoring all `8` `ThemePreset`s and `10` `AccentPreset`s. |
| **Batch Quality-Control Gate** | **🥇 Headless Chromium HTML `.png` → C++ port → C++ offscreen `.png` match per batch** (`✔️` risk · `🔴` parity) | Bulk multi-panel port verified at the end (`🔴` risk · `✔️` parity) | **🥇 Option A** — Eliminates invented UI; no batch closes until HTML `.png` and C++ `.png` match side-by-side. |

### 🔴 Non-Negotiable Scope Boundaries
- **Do NOT Touch Render Settings**: `ViewportDisplaySettings`, `ViewportPanel::RenderSettingsSheet` (`Engine/Components/Panes/ViewportPanel.{h,cpp}`), and `CameraSettingsInspector` render-engine settings pages remain **100% untouched** (reserved for a dedicated separate design). The right-tail `Settings` ghost button inside `.vp-utility-well` simply toggles the existing sheet without altering its contents.
- **Purge All Invented C++ Chrome**: Remove the earlier C++ agent's non-HTML inventions — the static `"Scene / 0 constructed"` + gold `"PREVIEW"` tag, the red `"Stop"` and blue `"Step"` header buttons, the left-anchored cream `"Construct Ctrl+A"` full-bleed secondary bar, and any fabricated inspector controls or unstyled layouts.
- **1:1 Except Theme Colour**: Exact dimensions, border radii, padding, `BreakBefore` sub-group dividers, typography weights, SVG/ThorVG icons, popover anchor flipping, and strict accent scoping (active tool circle, non-`Object` workspace pill, active utility toggles, and non-default `Debug` pill only; `Done` stays quiet neutral).

---

## 🏷️ 2. Two-Band Viewport Header + Floating Dock Specification

```text
+----------------------------------------------------------------------------------------------------------+
| BAND 1 (Document Header — #151619 / ThemeRepository::PanelBackground)                                    |
|  STUDIO LOBBY · 5 OBJECTS                                                        60 FPS · 42k tris       |
|  [ Lobby 1 · Cyclorama v ]  (4 Lobbies + Custom + Project Browser ↗)             [ Edit | Sim | Play ]   |
|                                                                                                          |
| BAND 2 (Single Floating Dock Capsule — Top Dock: margin 0 16px 10px, radius 16px, min-height 48px)       |
|  (Sel)(Mov)(Rot)(Scl) | (Snp)(Piv)(Aln) | (Dup)(Iso)(Pan) || [Space v] [Debug v]  [Done] [Mesh v] [Persp v] [(Dock + Focus Split Diag Gear)] |
+----------------------------------------------------------------------------------------------------------+
|                                                                                                          |
|                                    3D Vulkan World / Analytical Viewport                                 |
|                                                                                                          |
|  (When WorkspaceDock == Bottom: Band 2 renders here as translucent dark glass above .viewport-footer,    |
|   margin 10px 16px 0, and Workspace / Option / Debug / Projection popovers flip to open upward.)         |
+----------------------------------------------------------------------------------------------------------+
| .viewport-footer (46px height, 16px horizontal padding aligned with floating dock edges)                 |
+----------------------------------------------------------------------------------------------------------+
```

### 2.1 Data-Driven 5-Workspace Schema (`Alt+1..5`)

| Workspace (`Hotkey`) | Tool Sub-Clusters (`34×34px` circles · `1×15px` `BreakBefore` dividers) | Single Option Pill (`32px`) | Consolidated Debug Pill (`32px`, accented only when `!= Default`) | Extra Control |
| :--- | :--- | :--- | :--- | :--- |
| **`Object` (`Alt+1`)** | `[Select, Move, Rotate, Scale]` · `[Snap, Pivot, Align]` · `[Duplicate, Isolate, Pan]` | **Space**: `World`, `Local`, `Screen`, `Cursor` | **Object Debug**: `Lit PBR` *(default)*, `Grid Overlay`, `Wireframe`, `Normals`, `Bounds`, `Mip Density` *(+ active engine channels)* | — |
| **`Mesh` (`Alt+2`)** | `[Select, Vertex, Edge, Face]` · `[Extrude, Inset, Bevel, Loop Cut, Knife]` · `[Bridge, Merge, Smooth]` | **Pivot**: `Median`, `Active`, `Individual`, `Mirror X/Y` | **Mesh Debug**: `Shaded` *(default)*, `Wireframe`, `X-Ray`, `Orientation`, `Normals`, `Non-Manifold`, `N-Gons`, `Creases` | — |
| **`UV` (`Alt+3`)** | `[Select, UV Vtx, UV Edge, UV Face, Island]` · `[Seam, Unwrap, Pack, Stitch]` · `[Relax, Pin, Cut]` | **Projection**: `Smart`, `Box`, `Planar`, `Cylindrical`, `Spherical` | **UV Debug**: `Lit` *(default)*, `Checker`, `Color Grid`, `Area/Angle Stretch`, `Texel Density`, `Overlap`, `UV Split` | — |
| **`Paint` (`Alt+4`)** | `[Brush, Stamp, Airbrush, Fill, Gradient]` · `[Smudge, Clone, Text, Eraser]` · `[Eyedropper, Mask]` | **Channel**: `Base Colour`, `Roughness`, `Metallic`, `Normal`, `Height`, `Opacity`, `Mask` | **Paint Debug**: `Composite` *(default)*, `Albedo`, `Roughness`, `Metallic`, `Mask`, `Mirror X`, `Seams`, `Overdraw` | `32×32px` circular colour swatch (`2px` ring) |
| **`Terrain` (`Alt+5`)** | `[Raise, Lower, Smooth, Flatten]` · `[Ramp, Terrace, Noise, Erode, Pinch]` · `[Splat, Foliage, Water]` | **Falloff**: `Smooth`, `Gaussian`, `Linear`, `Plateau`, `Sharp` | **Terrain Debug**: `Lit` *(default)*, `Contours`, `LOD Grid`, `Elevation`, `Slope`, `Flow`, `Erosion`, `Splat`, `Foliage` | — |

### 2.2 Exact Logical-Pixel Tokens (`1×` Scale · Scaled by `InterfaceScaleFactor`)

| Token / Control | Exact Geometry | Theme & Accent Discipline |
| :--- | :--- | :--- |
| **Floating Dock Capsule (`.vp-tools-bar`)** | `width: Bounds.Width - 32px`, `min-height: 48px`, `radius: 16px`, `padding: 6px 8px`, `margin: 0 16px 10px` (`Top`) / `10px 16px 0` (`Bottom`) | Subtle vertical gradient from `ThemeRepository` raised/panel tokens + `8%` white border (`11%` + `90%` translucent dark glass at `Bottom`) |
| **Primary Tool Circles (`.vp-tool-circle`)** | `34 × 34px` (`32px` at `<= 1180px`), `radius: 17px`, `gap: 4px`, `16px` stroke icon (`1.5px` stroke) | Inactive border `8.5%` white; **only** active tool circle receives `ThemeRepository` active accent fill + `54%` accent border |
| **Dividers** | Sub-group `.vp-tool-group-sep`: `1 × 15px` (`margin: 0 3px`, `7.5%` white) · Main divider: `1 × 20px` (`11%` white) | Separates 3 functional tool clusters, then separates tools from Option/Debug pills |
| **Option, Debug, `Done`, Workspace & Projection Pills** | `height: 32px` (`30px` at `<= 1180px`), `radius: 16px` (`999px` capsule), `padding: 0 12px`, `11px` Medium UI font + `12px` chevron | `Done` (`rgba(255,255,255,0.045)`) & resting pills stay neutral; accent applies **only** to non-`Object` workspace pill & non-default `Debug` pill |
| **Right Utility Well (`.vp-utility-well`)** | Recessed `999px` capsule (`padding: 2px`, `26%` black inset fill, `7.5%` white border) housing `6` borderless `28 × 28px` ghost circles (`15px` icon): `Dock`, `Construct`, `Frame`, `Split`, `Diagnostics`, `Settings` | Borderless at rest; hover shows subtle fill; toggled-on (`Split`, `Diagnostics`, `Settings`) receives active theme accent |
| **Popovers (`LevelSwitcher`, `WorkspacePicker`, Dropdowns)** | `radius: 16px`, `width: 304–390px`, `8px` anchor gap, full-viewport transparent scrim + `Escape` dismissal | Auto-flips upward (`opens-up`) whenever `EffectiveDock == Bottom` |

---

## 🏁 3. Mandatory Per-Batch Quality-Control Protocol

Every batch **must** execute all four steps in order before moving to the next batch:

```text
[Step A: Render Live HTML]  -->  [Step B: Port 1:1 to C++]  -->  [Step C: Render C++ .png]  -->  [Step D: Visual Gate + Push]
 Headless Chromium +              Engine/Components/,             Deterministic offscreen         Inspect HTML .png vs C++ .png
 ProjectZeroEditor ->             Engine/Editor/, or              SwiftShader Vulkan .png         via read_file; fix any layout,
 capture exact reference          Engine/Workspaces/              at matching resolution          spacing, icon, or text delta;
 .png & inspect via read_file     (ThemeRepository colours;       & DPI; zero invented UI         run CTest + git commit & push
                                  Render Settings untouched)
```

---

## 📝 4. Ordered 7-Batch Execution Plan

| Batch | Target Scope | HTML Reference Source (`ProjectZeroEditor`) | Native C++ Files to Update | Invented / Broken C++ UI Replaced | Side-by-Side Proof Gate | Status |
| :---: | :--- | :--- | :--- | :--- | :--- | :---: |
| **0** | **Upstream Sync & Capture Harness** | `eosclient0005-crypto/Frontier-` (`ProjectZeroEditor`) + toolbar spec | Synced `eosclient0004/Frontier` `arena/f4720d88-frontier` (`7634ed0`) | — | Headless Chromium (`ungoogled-chromium` + `playwright-core`) + C++ `Exhibits/*Validation` `.png` emitter | 🟢 Synced |
| **1** | **Viewport Band 1 Header & 4-Lobby `LevelSwitcher`** | `Editor.jsx` (`.viewport-heading-row`), `LevelSwitcher.jsx`, `LevelSwitcher.css`, `LobbyData.js` | `Engine/Components/Panes/ViewportPanel.{h,cpp}`, `Engine/Components/Controls/ExecutionModeStrip.{h,cpp}`, `Engine/Lifecycle/EditorLifecycle.{h,cpp}` | Removes static `"Scene / 0 constructed"` + fake gold `"PREVIEW"` pill + invented red `"Stop"` & blue `"Step"` pills; adds interactive 4-Lobby `LevelSwitcher` (`Lobby 1..3` + `Lobby 4 Vector Yard` + custom create/rename/delete/restore + `Project Browser ↗`), eyebrow count, right `FPS · tris` readout, and `[ Edit \| Sim \| Play ]` inset mode well (`Play`/`Pause` shared slot) | HTML vs. C++ `.png`: Band 1 idle, `LevelSwitcher` open across 4 lobbies, `Edit` / `Sim` / `Play` / `Pause` states | 🚩 Queued |
| **2** | **Single Floating Dock Capsule (`.vp-tools-bar`) & 5 Data-Driven Workspaces** | Toolbar blueprint (`.vp-tools-bar`, `.vp-tool-group-sep`, `.vp-utility-well`, `is-bottom`, `is-overlay`) + `ActionIcon.jsx` | `Engine/Components/Panes/ViewportPanel.{h,cpp}`, `Engine/Components/VectorIcons/EditorIconAtlas.{h,cpp}`, `Engine/Lifecycle/EditorLifecycle.{h,cpp}` | Replaces full-bleed cream `"Construct Ctrl+A"` secondary row with inset floating `.vp-tools-bar` (`Top` & `Bottom` glass dock), `Object`/`Mesh`/`UV`/`Paint`/`Terrain` (`Alt+1..5`) circular tool sub-groups, persistent per-workspace tool/option/debug/paint memory, `Done` + `WorkspacePicker` (`Top \| Bottom` switch) + `Projection` pills, and `.vp-utility-well` (`Dock`, `Construct`, `Frame`, `Split`, `Diagnostics`, `Settings` — **Render Settings sheet untouched**) | HTML vs. C++ `.png`: all `5` workspaces (`Object`, `Mesh`, `UV`, `Paint`, `Terrain`), `Top` dock, `Bottom` glass dock + upward popover, `<= 1180px` compact fit | 🚩 Queued |
| **3** | **Scene Outliner, Workspace Layer Bar & 5-Slot Footer** | `Editor.jsx` (`.outliner-heading`, `.outliner-search`, `.outliner-rows`, `.outliner-footer`), `EditWorkspaces.jsx` (`WorkspaceLayerBar`, `UvLayerBar`), `OutlinerStatus.js` | `Engine/Components/Panes/OutlinerPanel.{h,cpp}` | Aligns `Outliner` heading, `+` & settings menus, search + filter capsules, `WorkspaceLayerBar` / `UvLayerBar` + layer membership modal, row disclosure/visibility/badge layout, right-click directive sheet, and 5-slot `REALTIME / QUALITY / SUN / MOONS / CAM` footer 1:1 | HTML vs. C++ `.png`: `Outliner` default folded (`World` expanded), filter pills active, `WorkspaceLayerBar` + modal open, context menu, footer | 🚩 Queued |
| **4** | **Construct Modal (`Ctrl+A`), Diagnostics Overlay, Notch & Content Browser Shelf** | `ConstructPanel.jsx`, `DiagnosticsCard.jsx`, `Notch.jsx`, `AssetPanel.jsx`, `AssetPanel.css` | `Engine/Components/Panes/ViewportPanel.cpp` (`RenderConstructDialog`, `RenderDiagnosticsPanel`), `Engine/Components/Notch/PanelExpansionTab.{h,cpp}`, `Engine/Components/ContentBrowser/ContentBrowserPanel.{h,cpp}` | Aligns 2-step `Construct` modal (category rail + entity grid + Step 02 properties), `Diagnostics` card tabs/sparkline, bottom `Notch` trigger, and `ContentBrowser` (`SplitHalf` / `FullHeight`, colour codex, filter rails, specimen tiles) 1:1 | HTML vs. C++ `.png`: `Construct` Step 01 & Step 02, `Diagnostics` tabs, `Notch` + `ContentBrowser` (`SplitHalf` & `FullHeight`) | 🚩 Queued |
| **5** | **Folder, Lobby Surface, Primitive, Material & Camera Inspectors** *(excluding Render Settings)* | `FolderInspector.jsx`, `LobbyAssetInspector.jsx`, `PrimitiveInspector.jsx`, `TransformPanel.jsx`, `ObjectComponents.jsx`, `WorkspacePreviews.jsx`, `MaterialPanel.jsx`, `CameraInspector` (`OpticalGraphic.jsx`, `CameraMount.jsx`, `PostEffects.jsx`) | `Engine/Components/Panes/InspectorPanel.{h,cpp}`, `Engine/Components/Controls/InspectorSectionPrimitives.{h,cpp}`, `Engine/Editor/Inspectors/{Folder,AnalyticPrimitive,NativeGeometry,ImportedGeometry,Camera,LensFlare,PostProcess,Exposure,MotionBlur}Inspector.{h,cpp}`, `Engine/Workspaces/Material/MaterialInspectorPane.{h,cpp}` | Purges invented geometry/camera/material card layouts; restores 1:1 `InspectorTabs` / `PageCarousel`, `+ Add notes` dashed pill, 3-column XYZ `Transform` grid with `↺` resets, workspace launch preview cards, `OpticalGraphic` / `CameraMount` vector schematics, and `MaterialPanel` channel rows (**`CameraSettingsInspector` / Render Settings skipped per constraint**) | HTML vs. C++ `.png` per inspector card via `StandaloneInspectorsValidation` & `MaterialWorkspaceUIValidation` | 🚩 Queued |
| **6** | **Celestial, Atmosphere, Weather & 7 Photometric Light Inspectors** | `Inspectors.jsx`, `SunReferenceCards.jsx`, `CelestialReferenceCards.jsx`, `AtmosphereLab.jsx`, `MoonGlobe.jsx`, `WindPanel.jsx`, `CloudDeckPanel.jsx`, `FogPanel.jsx`, `FogShapePanel.jsx`, `LightPanel.js` | `Engine/Editor/Inspectors/{Solar,Atmosphere,Lunar,Starfield,Wind,Cloud,LocalCloud,HeightFog,AtmosphericFog,LocalFog,GodRays,Precipitation,Rainbow,PointLight,SpotLight,AreaLight,TubeLight,IesLight,LedLight,LedStrip,EnvironmentLight}Inspector.{h,cpp}` | Eliminates any residual invented cards or per-frame CPU LUT stalls; enforces exact 1:1 HTML card order, `SunGizmo` polar plot, 3-face `BakedMap` (default Unbaked), atmospheric/fog/wind vector graphs, and pure-vector photometric light blueprints | HTML vs. C++ `.png` per environment & light inspector card via `StandaloneInspectorsValidation` | 🚩 Queued |
| **7** | **Authoring Workspaces (`UV`, `Texturing`, `Baking`, `Fracture`, `Material`, `ComponentEditor`)** | `Workspaces.jsx`, `SurfaceDocks.jsx`, `BakeWorkspace.jsx`, `PaintWorkspace.jsx`, `ClusterWorkspace.jsx`, `CollisionWorkspace.jsx`, `FracturePanel.jsx`, `ComponentViewerPanel.jsx` | `Engine/Workspaces/{UV,Texturing,Fracture,Material,ComponentEditor}/*`, `Engine/Components/Docking/{WorkspaceDockContainer,WorkspaceTabStrip}.{h,cpp}` | Unifies split-viewport headers, layer/channel carousels, tool strips, and right-hand workspace inspector cards with the 1:1 `ProjectZeroEditor` card & toolbar grammar across both in-scene editing and host workspaces | HTML vs. C++ `.png` across `UVWorkspaceUIValidation`, `TexturePaintWorkspaceUIValidation`, `PatternStampWorkspaceUIValidation`, `BakingWorkspaceUIValidation`, `FractureWorkspaceUIValidation`, `ComponentEditorUIValidation`, & `FrontierExecutableSmoke` | 🚩 Queued |
