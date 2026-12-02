# ToolDeck Follow-Up 92 — Surface Workspaces, Split-View Tool Options, Workspace Layers, Folder Inspector

## 📌 Summary

Expanded `Experimental/ProjectZeroEditor/Prototypes/ToolDeck` on top of the Follow-up 91 baseline (`eosclient0001-rgb/Frontier`, branch `arena/d929ef36-frontier`), incorporating UI designs from `eosclient0005-crypto/Frontier-` (`arena/290d54fd-frontier`):

1. **✅ Split-View Non-Grid Tool Context Panel (`ToolOptions.jsx`, `ToolOptions.css`, `ToolSettings.js`)** — Replaced the flat single-column / switch-grid popup with an Outliner + Inspector split view (`590 px`). The left rail renders a searchable vertical list of setting categories (`Stroke`, `Tip · falloff`, `Taper · grain`, `Stroke dynamics`, `Colour dynamics`, `Pressure · symmetry`, `Channel targets`), sibling tools in the active group, and repeatable commands. The right pane renders the full Inspector for the selected category (for example, `Stroke` exposes `Stroke thickness`, `Stroke radius`, `Stroke colour`, `Stroke angle`, `Stroke opacity`, `Stroke flow`, `Stroke spacing`, `Stabilization`, plus an interactive live stroke preview canvas) using horizontal switch rows (`RowSwitches`) with zero grids. Opens on viewport right-click (`< 5 px` travel guard), right-click on unfolded ToolDeck buttons or flyout rows, or clicking the active-tool readout.
2. **✅ Scene-Assigned Workspace Layers + Multi-Layer Outliner Filtering (`WorkspaceCollections.js`, `Outliner.jsx`, `Inspector.jsx`)** — Scene pieces are organized into workspace-targeted collections in `Scene` (for example, `UV · Vehicles`, `UV · Trackside Props`, `UV · Terrain Tiles`, `Paint · Hero Fleet`, `Pattern · Cabin Textiles`, `Stamp · Race Liveries`). Switching to any non-Scene workspace loads **only** the layers assigned to that workspace, exposes a primary layer selector, a `Filter ▾` multi-layer checklist (when multiple layers exist for that workspace), inline `Edit pieces` membership toggles, `Isolate`, target-piece chips that dynamically scope workspace rows (such as vehicle vs gantry UV islands), and a `Scene Outliner →` footer shortcut.
3. **✅ Texture Studio LayerStacks + Inspectors (`LayerStack.jsx`, `LayerInspector.jsx`, `PatternStampPreview.jsx`)** — Integrated Texture Studio's layer stack (`Layers N / 64`, `New folder`, `+ Add layer` menu, clickable `Visible` / `Hidden` / `Locked` filter cards, search, `TOP → BOTTOM` bar, nested draggable folders, `34×34` live SVG/procedural thumbnails, inline mask selection chips, double-click rename, Eye/Lock toggles, bottom action toolbar, `Layer 0` support-map bar) alongside `LayerInspector` (`Inspector` / `History` tabs, PBR channel target pills, generator/material/decal parameters, and dedicated Mask Inspector). Enriched `Material` (OpenPBR IOR, anisotropy, coat roughness, sheen, triplanar) and `Texture baking` (supersampling, dilation, frontal/rear ray envelope, OpenGL/DirectX green channel).
4. **✅ `Pattern` + `Stamp` Workspaces (`Decks.js`, `WorkspaceDocks.js`, `LayerInspector.jsx`, `Preview.jsx`)** — Added both `Pattern` and `Stamp` to the `Surface` shelf (bringing the deck to **17 workspaces**), each with dedicated tool groups, debug modes, workspace-layer loading, live viewport SVG sheets, layer stacks, curated starter libraries, and multi-tab inspectors (`Shape` / `Surface` / `Repeat` / `Presets` with `1×1` vs `3×3` seamless tile toggle for `Pattern`; `Component` / `Targets` / `Place` / `Presets` with `Full stack` vs `Selected` decal preview for `Stamp`).
5. **✅ Project Zero / Frontier Editor Folder Inspector (`FolderInspector.jsx`, `FolderInspector.css`)** — Inspecting any Scene folder, Workspace Layer, or LayerStack folder renders the Project Zero Collection Inventory design: eyebrow, editable notes, breadcrumb trail, workspace-layer assignment and piece membership editor, `Collection contents` hero count with `Direct children` / `Nested folders` / `Levels below`, clickable `Visible` / `Hidden` status cards, proportional type breakdown bar, `Browse contents` (`Scope`, `Type`, `Visibility`, `Sort`, search, eye toggles, pagination), and collection accent tint.

---

## 📁 Modified & Added Files

| Path | Role |
| --- | --- |
| `Experimental/ProjectZeroEditor/Prototypes/ToolDeck/Decks.js` | Added `Pattern` (7 tool groups) and `Stamp` (6 tool groups) under `Surface` |
| `Experimental/ProjectZeroEditor/Prototypes/ToolDeck/Fields.jsx` · `Fields.css` | Added `RowSwitches` horizontal switch rows, `Drop` select, `Entry` text field, colour `Swatches`, click-to-type slider input |
| `Experimental/ProjectZeroEditor/Prototypes/ToolDeck/ToolSettings.js` | Multi-category tool schemas (`CategoriesOf`) across all 17 workspaces (`Stroke`, `Tip · falloff`, `Dynamics`, `Channel targets`, etc.) |
| `Experimental/ProjectZeroEditor/Prototypes/ToolDeck/ToolOptions.jsx` · `ToolOptions.css` | Split-view Outliner + Inspector context panel with interactive `StrokePad` canvas and zero grids |
| `Experimental/ProjectZeroEditor/Prototypes/ToolDeck/WorkspaceCollections.js` | Seeded multi-layer Workspace Collections per level, workspace scoping, and multi-layer filter resolution |
| `Experimental/ProjectZeroEditor/Prototypes/ToolDeck/LayerStack.jsx` · `LayerStack.css` | Texture Studio layer stack (`Paint`, `Pattern`, `Stamp`) with filter cards, nested folders, masks, drag reorder, Eye/Lock |
| `Experimental/ProjectZeroEditor/Prototypes/ToolDeck/PatternStampPreview.jsx` | Live SVG seamless tile renderer (`Pattern`), stacked decal renderer (`Stamp`), Paint thumbnails, default stacks, templates |
| `Experimental/ProjectZeroEditor/Prototypes/ToolDeck/LayerInspector.jsx` · `LayerInspector.css` | Texture Studio Layer/Mask/History inspector (`Paint`) plus multi-tab `Pattern` and `Stamp` inspectors |
| `Experimental/ProjectZeroEditor/Prototypes/ToolDeck/FolderInspector.jsx` · `FolderInspector.css` | Project Zero / Frontier Editor Collection Inventory inspector for Scene folders, Workspace Layers, and LayerStack folders |
| `Experimental/ProjectZeroEditor/Prototypes/ToolDeck/Outliner.jsx` · `Outliner.css` | Scene `+` layer creator + filter menu; non-Scene Workspace Layer loader, multi-layer `Filter ▾`, `Edit pieces`, `Isolate`, `Scene Outliner →` |
| `Experimental/ProjectZeroEditor/Prototypes/ToolDeck/Inspector.jsx` · `Inspector.css` | Routes folders/collections to `FolderInspector`, stacks to `LayerInspector`, and adds Workspace Layer badges on Scene pieces |
| `Experimental/ProjectZeroEditor/Prototypes/ToolDeck/WorkspaceDocks.js` | Added `Pattern` and `Stamp` docks, dynamic per-piece `UV` islands, OpenPBR `Material` sections, enriched `Bake`, Scene `Workspace layers` |
| `Experimental/ProjectZeroEditor/Prototypes/ToolDeck/ToolDeck.jsx` · `ToolDeck.css` | Tool-button right-click inspect, flyout right-click inspect, clickable active-tool readout, imperative `OpenWorkspace` |
| `Experimental/ProjectZeroEditor/Prototypes/ToolDeck/Preview.jsx` · `Preview.css` | Unified state for Workspace Layers, per-piece LayerStacks, history, viewport Pattern/Stamp sheets, and isolation readout |
| `Experimental/ProjectZeroEditor/Prototypes/ToolDeck/ToolDeck.html` | Standalone bundled prototype (`828 KiB`, `DM Sans` fonts embedded) |

---

## 🧩 Verification

- **Standalone Bundle Build**: `node Experimental/ProjectZeroEditor/Prototypes/ToolDeck/Build.mjs` → `Built ToolDeck.html (828 KiB, fonts embedded)` with zero errors or warnings.
- **End-to-End Automated DOM & Interaction Suite (`29 / 29 PASS`)**: Executed against the compiled `ToolDeck.html` bundle via `happy-dom`, verifying:
  - Scene startup, Scene piece Workspace Layer membership pills, `Vehicles` folder `FolderInspector` (`3` entries, status cards, browser), and `UV · Vehicles` Workspace Layer inspection + `Open in UV` jump.
  - UV Outliner scoping exclusively to `UV` layers (`UV · Vehicles`, `UV · Trackside Props`, `UV · Terrain Tiles`), dynamic island switching (`Body panels` → `Primary truss` when switching to `Start gantry`), and multi-layer `Filter ▾` (`All` → `5` loaded pieces).
  - Workspace picker listing all `17` workspaces including `Pattern` and `Stamp`.
  - `Texture paint` mounting `LayerStack` + `LayerInspector`, mask-chip click switching to `MASK SETTINGS`, LayerStack folder click opening `FolderInspector`, and Brush / Viewport right-click opening the `.to.to-split` Split-View Context Panel with `0` switch grids and full `Stroke` controls (`Stroke thickness`, `Stroke radius`, `Stroke colour`, `Stroke angle`).
  - `Pattern` (`PATTERN LAYER`, 4 inspector tabs, live seamless SVG viewport sheet) and `Stamp` (`STAMP LAYER`, `Component` / `Targets` / `Place` / `Presets` tabs, live decal SVG viewport sheet).

---

## 🎨 Texture Studio Inspector & Control Geometry Port (Monochrome + `#3b82f6` Blue Theme)

Ported the full Texture Studio / Texture Studio Remastered inspector layout, controls, tabs, and procedural editors into ToolDeck while re-theming all `#eff4cf` cream-lime and `#e8c27a` warm-gold highlights to ToolDeck's monochrome dark surfaces (`#08080a` / `#141518` / `#202124 -> #17181b`), `#efefef` white thumbs, and `#3b82f6` (`#6aa3ff`) blue accent:

1. **✅ Texture Studio Control Geometry (`Fields.jsx`, `Fields.css`, `ColourWheel.jsx`, `ColourWheel.css`)**:
   - **Scrubbable Value-Capsule Sliders**: `86×28 px` dark capsule (`#08080a`, editable number + `28 px` unit divider + horizontal drag scrubbing + double-click reset) paired with a `26 px` rounded range track (`#09090b`) and `22 px` `#efefef` circular thumb.
   - **Inline Expandable sRGB / HSV Colour Picker (`<ColourWheel />`)**: `34 px` rounded colour capsule (`20 px` circular swatch + `#HEX` input + native colour trigger + inline picker toggle) expanding a 2D Saturation × Brightness canvas, `0°–360°` Hue rainbow track + degree capsule, Swatch Collections, filterable Named Colour Registry, and 5-mode Harmony Generator.
   - **Rounded Selects, Segmented Tracks & `#3b82f6` Toggle Switches**: `32 px` rounded select capsules with right caret divider, `15 px` segmented tracks, `32 px` rounded text inputs, and `42×24 px` horizontal switches enabled by default (`RowSwitches = true`).
2. **✅ Shared Texture Studio Inspector Primitives (`InspectorControls.jsx`, `InspectorControls.css`)**:
   - Collapsible `20 px`-radius `<PropertyGroup />`, 3-column `<MetricTrio />`, full-bleed `<SectionTabs />`, searchable `<FilterSelect />`, removable OpenPBR `<ChannelSelector />` chips + searchable `+ Channel` popover, `<MultiStopStrip />` gradient ramp editor backed by `<ColourWheel />`, interactive cubic Hermite SVG `<FalloffCurve />` spline editor, and `<OperationRow />`.
3. **✅ Full 4-Tab Material Inspector (`MaterialInspector.jsx`, `MaterialInspector.css`)**:
   - `Properties` (12 OpenPBR presets, shading models, base microfacet, clearcoat, metallic flake dispersion ramp, cloth weave/sheen, glass/SSS transmission, micro-scratches, thin-film iridescence, exposed designer variables, turntable lighting, `.material` TOML / JSON export, `Send Material to Texture Paint`), `Layer Stack` (outside-to-inside physical layers, 28 OpenPBR channels, procedural field generators & multi-stop ramps, `◇ Expose channel to Properties`), `Pattern` (tileable motifs, UV/Triplanar/Cylinder projection, `Open Pattern Workspace`), and `Patch Bake` (8 procedural surface outputs).
4. **✅ Full 5-Tab Paint Layer Inspector + 4-Tab Pattern & Stamp Inspectors (`LayerInspector.jsx`, `LayerInspector.css`)**:
   - `Layer` (all 6 layer kinds: `Paint`, `Fill`, `Material`, `Generator`, `Decal`, `Text`, plus `Folder`), `Channels` (19 OpenPBR targets + scalar overrides), `Brush` (live SVG dab & stroke preview, brush tip presets, stabilizer, symmetry, interactive `<FalloffCurve />` synced to `ReadTool`/`WriteTool`), `Mask` (5 modes: `Coverage`, `Generator`, `Procedural`, `ColorRange`, `MaterialID`), and `History` (live checkpoint revert).
5. **✅ Full 4-Tab Mesh & Volume Baking Inspector (`BakingInspector.jsx`, `BakingInspector.css`, `WorkspaceDocks.js`)**:
   - `Settings` (per-output ray/kernel/bevel/wireframe/dust/wear parameters + global resolution/AA/dilation), `Outputs` (all 18 procedural visual swatches synced bi-directionally with the `Bake` Outliner), `Projection` (high-to-low cage extrusion & frontal/rear ray distances), and `Volume SDF` (live interactive `X / Y / Z` 2D signed-distance iso-contour SVG slice viewer + `.fvol` baker).
6. **✅ Unified Across All 17 Workspaces (`Inspector.jsx`)**:
   - Standard piece and domain inspectors across `Scene`, `UV`, `Physics`, `Audio`, `Forces`, `Fluid`, `Foliage`, `Hair`, `Landscape`, `Spline`, `LOD`, and `Tyre` now render inside collapsible `<PropertyGroup />` containers with `<MetricTrio />` KPI strips.

---

## 🧩 Deep Modular Preset-Free Surface Authoring Upgrade (`Material`, `Pattern`, `Stamp`, `Bake`)

Upgraded all four surface authoring workspaces from template/preset browsers into clean, modular, layer-composed authoring pipelines with synchronized Left Outliner / Stack docks and Right Inspector docks:

1. **✅ Deterministic Procedural Surface Evaluation Engine (`ProceduralSurfaceEngine.js`)**:
   - Evaluates **14 deterministic 2D procedural field generators** (`fBM Perlin`, `Ridged multifractal`, `Billow cloud`, `Cellular Voronoi`, `Cell edge cracks`, `Domain warp`, `Directional scratches`, `Brushed anisotropic`, `Woven interlacing`, `Brick / tile bond`, `Hexagonal lattice`, `Concentric ripples`, `Radial gradient`, `Splatter droplets`) with multi-stop colour ramps, contrast/invert remapping, live raster/SVG previews, OpenPBR stack evaluation across **28 OpenPBR channels**, and live procedural UV/SDF bake preview synthesis.
2. **✅ Modular Outside → Inside OpenPBR Material Workbench (`LayerStack.jsx`, `MaterialInspector.jsx`)**:
   - **Left Dock**: Material Slot switcher (`+ New slot` starts with 1 clean modular `Surface` layer and zero presets), Outside → Inside physical/procedural layer stack (`Surface`, `Coat`, `Flakes`, `Detail`, `Sheen`, `ThinFilm`, `Volume`, `PatternOverlay`, `Folder`), `New blank stack` reset, inline clickable OpenPBR channel tags, procedural layer masks, and clickable bottom `Shared variables & fields` bar.
   - **Right Dock**: Live optical preview (`Sphere` / `Cloth` / `Box` / `Patch`, 4 lighting rigs, 8 channel isolations) + 4 modular tabs: `Channels` (per-layer 28-channel OpenPBR `ChannelSelector`, per-channel `Direct` / `Shared Field` / `Linear` / `Radial` / `Ramp` / `Pattern` / `Texture` source + `◇` shared variable promotion), `Fields` (reusable procedural generator bank), `Variables` (clamped Designer Properties view + scalar/colour variable registry), and `Export` (live `.material` TOML & JSON v2 specification + `Send to Texture Paint`).
3. **✅ Modular Multi-Layer Vector, Spline, Loom & Modifier `Pattern` Workbench (`PatternStampPreview.jsx`, `LayerInspector.jsx`)**:
   - **7 Composable Layer Categories** (`Motif`, `Path`, `Weave`, `Field`, `Text`, `Svg`, `Folder`) + `New blank stack` + clickable `Layer 0 · Ground & seamless tile` with global document swatch remapping.
   - **Full Shape & Fill Authoring**: All **18 parametric vector primitives**, one-click `Convert primitive to editable spline path` with interactive `P1..Pn` Bézier/corner vertex coordinate inputs + raw `SVG path d` editor, **interactive clickable `N×N` Loom Interlace Matrix** (`2×2` to `8×8` warp/weft intersections + Plain/Twill/Satin/Basket/Herringbone/Houndstooth seeds), multi-point / linear / radial fill & stroke colour sources, running stitch overlay, **8 stackable non-destructive modifiers** (`Grid / Hex / Brick`, `Radial / Mandala Rings`, `Symmetry Mirror`, `Seeded Scale`, `Concentric Inset Echo`, `Organic Scatter`, `Spatial Wave`, `Edge Distress`) with `Expand array copies into individual editable layers`, **19 OpenPBR surface channels**, and `Lit / Colour / Rough / Metal / Height / Normal / AO` live channel inspection.
4. **✅ Modular Multi-Component Vector, Multi-Run Rich Text & SVG `Stamp` Workbench (`PatternStampPreview.jsx`, `LayerInspector.jsx`)**:
   - **6 Composable Component Categories** (`Vector`, `Path`, `Text`, `Svg`, `Stencil`, `Folder`), 6-way canvas alignment tools, **Multi-Run Rich Text** (`+ Add styled text run` with per-run font, size, weight, and colour + curved baseline arc), custom `<svg>` source editor, bitmap alpha threshold/edge-wear stencil controls, non-destructive radial/grid/mirror/echo modifiers, 19-channel OpenPBR emboss/metallic-foil/clearcoat targets, and 3D decal projection.
5. **✅ Synchronized Left + Right Surface & Volume `Bake` Workbench (`LayerStack.jsx`, `BakingInspector.jsx`)**:
   - **Left Dock (`BakeProjectStack`)**: 3 workflow modes (`Surface maps`, `Material patch`, `Volume SDF`), `Low UV targets` sub-piece checklist + `High detail source`, quick output sets (`PBR set`, `Wear masks`, `Normals`, `All 18`, `None`), and a 2-column **18-Output Live Visual Swatch Grid** with corner `[✓]` batch toggles.
   - **Right Dock (`BakingInspector`)**: Synchronized 1:1 with the Left Dock, live procedural UV/SDF preview reacting immediately to contrast, inversion, `+Y/-Y` normal orientation, and slice depth, ray hit/miss/chart telemetry, per-output resolution overrides, non-destructive post-bake filter (`Contrast`, `Blur`, `Invert`), BVH cage projection, and `.fvol` 3D SDF iso-contour slice viewer.

---

## 🌐 Shared 3D PBR + MatCap Viewport, Selected-Channel Inspector Box, Paint `+ Add` Menu & Visual Mask Inspector

1. **✅ Outliner De-Clutter + Focused Selected-Channel Box (`LayerStack.jsx`, `MaterialInspector.jsx`)**:
   - Removed the inline abbreviated channel strip (`Col`, `Rgh`, `Met`, `Spc`, `◇ IOR`, etc.) from Material Outliner rows so every Outliner row stays compact and uncluttered.
   - Moved the clickable OpenPBR channel selector strip into `MaterialInspector` inside a single focused **`Selected channel · ...`** box, displaying only the active channel's input source, `◇` variable binding, generator/ramp sheet, and remap controls at a time.
2. **✅ Unified Visual Mask Inspector (`MaskInspectorPanel.jsx`, `MaskInspectorPanel.css`, `ProceduralSurfaceEngine.js`)**:
   - Shared across `Material`, `Texture paint`, `Pattern`, and `Stamp` (both when clicking a layer's Outliner mask thumbnail and in the `Mask` tab):
     - **Live Procedural Mask Preview Hero** (`Alpha` | `Overlay` rubylith | `Result` masked preview) with live active-coverage % telemetry, quick `Invert`, `Seed`, and `Reset` actions, and 6 one-click starter masks (`White Mask`, `Black Mask`, `Smart Edge Wear`, `AO Crevice Dirt`, `Procedural Field`, `Top-Down Gradient`).
     - **7 Primary Mask Evaluation Modes** (`Smart Curvature & AO`, `14-Algorithm Procedural 2D Field`, `3D Position Gradient`, `Brush & Stencil Paint`, `Radial Vignette`, `Repeating Stripe Stencil`, `Colour / Surface ID`), **stackable non-destructive Mask Sub-Modifiers** (`Grunge Breakup`, `Levels Clamp`, `Gaussian Feather`, `Edge Rim Boost`), and an interactive cubic Hermite **`<FalloffCurve />`** transfer curve + `Density`, `Expand / Choke`, `Feather`, and `Invert`.
3. **✅ Expanded `Texture paint` `+ Add` Menu (`LayerStack.jsx`, `LayerInspector.jsx`, `PatternStampPreview.jsx`)**:
   - `+ Add` in `Texture paint` now creates `Paint layer`, `Fill layer`, `Generator layer`, `Decal layer`, `Material layer`, **`Adjustment filter`** (`Levels & contrast`, `HSL & colour tint`, `Surface blur`, `Sharpen crisp`, `Height → normal boost`), `Text stencil`, `Layer group`, plus direct **`Layer mask (paintable)`**, **`Smart mask (edge / AO)`**, and **`Procedural noise mask`** attachments onto the selected layer.
4. **✅ Shared Interactive 3D PBR + MatCap Viewport (`Viewport3D.jsx`, `Viewport3D.css`, `Preview.jsx`)**:
   - Hardware WebGL 3D scene renderer (with GLSL OpenPBR GGX + Clearcoat shading, **6 spherical MatCap rigs** [`Neutral Slate`, `Sculpt Red Wax`, `Gloss Ceramic`, `Automotive Chrome`, `Warm Alabaster`, `Normal Diagnostic`], `Clay`, `UV Checker`, `Wireframe`, `Grid`, `Turntable`, orbit/pan/zoom, camera presets, 3D click-to-select, and automatic SVG 3D projection fallback).
   - **Shared Persistent Viewport + Layer-Driven Object Visibility**: All **17 workspaces** share the exact same persistent 3D viewport and camera state, dynamically enabling/disabling 3D scene objects according to which Workspace Layer(s), `Isolate` toggle, or Scene Outliner visibility flags are active (for example, switching between `UV · Vehicles`, `UV · Trackside Props`, and `UV · Terrain Tiles` immediately enables only those respective 3D objects in the viewport).
   - Rebuilt `ToolDeck.html` (`1061 KiB`, embedded fonts) and verified **288 / 288 automated `happy-dom` assertions across all 17 workspaces with zero runtime errors**.

---

## 🎨 Texture Paint Resolution Settings, Individual Channel Boxes + Custom Channels & Multi-Source Decal Manipulation

1. **✅ Texture Paint Resolution & Precision Settings (`PaintChannelDecalSettings.jsx`, `LayerInspector.jsx`, `LayerStack.jsx`, `MaskInspectorPanel.jsx`)**:
   - Added a dedicated **`Settings`** tab in `Texture paint` (`Layer` | `Channels` | `Brush` | `Mask` | `Settings` | `History`) AND wired the clickable bottom Outliner bar (`Texture set & resolution settings · 2048² · AO`) to open `PaintSettingsPanel`.
   - Configures global **Texture Set resolution** (`256²`–`8192²`), aspect ratio (`1:1`, `2:1`, `1:2`), bit depth (`RGBA8`, `RGBA16F`, `RGBA32F`), UV/UDIM target, working colour space (`ACEScg Linear`, `Linear sRGB`, `Display sRGB`), **per-layer resolution override** (`Inherit` or `256`–`8192`), **per-mask resolution override** (`Inherit` or `256`–`4096`, editable both in `Settings` and inline inside `MaskInspectorPanel`), **decal/stencil buffer resolution**, **brush stroke tile size**, UV seam padding, `+Y/-Y` normal green orientation, mip filtering, and a live **VRAM footprint estimator**.
2. **✅ Individual Channel Boxes + Custom User Channels (`PaintChannelDecalSettings.jsx`, `PaintChannelDecalSettings.css`)**:
   - In `Texture paint` -> `Channels`, every enabled channel (`Surface Colour`, `Roughness`, `Metallic`, `Height / Relief`, `Tangent Normal`, `Ambient Occlusion`, `Clearcoat`, etc.) renders inside its **own collapsible `PropertyGroup` box** with per-channel input source (`Direct / Brush Value`, `Procedural 2D Field` with live raster preview, `Multi-Stop Gradient Ramp`, or `Projected UV / Triplanar`), per-channel blend mode, and weight.
   - Includes a **Custom Shader / Mask Channel Creator** with quick-add starters (`+ Wetness`, `+ Wear Mask`, `+ Team Tint`, `+ Damage Relief`) and a custom name + type (`Scalar`, `Colour`, `Signed`) form so any custom channel immediately receives its own `PropertyGroup` box and persists across workspace switches.
3. **✅ Multi-Source Decal Authoring & Image Manipulation (`PaintDecalLayerPanel`, `LayerStack.jsx`)**:
   - Upgraded `Texture paint` Decal layers (`Decal · Stamp / pattern` and `Decal · Image / graphic` in `+ Add`) into a 3-source inspector:
     - **`Stamp Decal`**: Live `<StampGraphicSvg />` preview, `Link live Stamp workspace stack` toggle, `Edit in Stamp` jump, or embedded Stamp vector/curved-text + array/radial/mirror modifiers.
     - **`Pattern Patch`**: Live `<PatternMotifSvg />` preview, `Link live Pattern workspace stack` toggle, `Edit in Pattern` jump, or embedded Pattern motif/loom weave + surface tile repeat + finish profile.
     - **`Image / Graphic`**: Local image upload (`PNG` / `JPG` / `SVG`) + built-in decal graphics + non-destructive **basic image manipulation**: `Crop` (`Left` / `Right` / `Top` / `Bottom` with live clip preview), `Flip H` / `Flip V`, `-90°` / `+90°` / free rotation, `Mono` grayscale, `Exposure` / `Brightness` / `Contrast` / `Gamma` / `Saturation` / `Hue Shift` / `Tint` / `Invert`, transparency keying (`Image Alpha`, `Luminance → Alpha`, `Chroma Colour Key` with key colour & tolerance), `Blur` / `Sharpen` / `Luminance → Height Emboss`, one-click `Reset`, and 3D surface projection (`Tangent planar`, `Camera view`, `Cylindrical`, `Triplanar`, `UV0`).
   - Rebuilt `ToolDeck.html` (`1100 KiB`, embedded fonts) and verified **365 / 365 automated `happy-dom` assertions across all 17 workspaces with zero runtime errors**.




