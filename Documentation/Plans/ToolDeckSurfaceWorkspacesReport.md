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
   - Rebuilt `ToolDeck.html` (`920 KiB`, embedded fonts) and verified **54 / 54 automated `happy-dom` assertions with zero runtime errors**.

