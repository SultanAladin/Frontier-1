# Tool deck prototype (Follow-ups 89–92)

The workspace toolbar for the Project Zero editor viewport, built standalone before it joins the editor. Status: 🚧 awaiting approval.
Build by running `Build.mjs` (writes `ToolDeck.html`). Screenshots: `Exhibits/ProjectZeroEditor/FollowUp89/` (first version, coloured
workspace tabs), `FollowUp90/` (one row, monochrome with one blue accent), `FollowUp91/` (per-workspace Outliner and Inspector), and
Follow-up 92 (split-view tool context panel, Scene-assigned Workspace Layers with multi-layer Outliner filtering, Texture Studio
LayerStacks and Inspectors, Project Zero FolderInspector, plus **Pattern** and **Stamp** workspaces).

| Part | Behaviour |
| --- | --- |
| Look | Black and white with one accent, the editor's blue `#3b82f6`: active tool, lit switches, the open workspace and selection |
| One row (52 px) | Workspace button · tool groups · active tool readout · debug view. The row never wraps or grows |
| Workspace button | Names the open workspace and opens the picker; shrinks to its icon on narrow docks |
| Picker | Search field (also matches tool names), pinned workspaces on Ctrl+1…9, then every workspace by shelf (Essentials · Surface · Simulation · World · Optimise · Plugins). Arrow keys and Enter; pin or unpin from each row |
| Workspace layers | In `Scene`, pieces are placed into workspace-targeted collections (e.g. `UV · Vehicles`, `UV · Trackside Props`, `Paint · Hero Fleet`). Opening any workspace loads only the layers assigned to that workspace, with multi-layer `Filter ▾`, piece editing and `Isolate` |
| Split-view context panel | Right-clicking the viewport or any tool button opens a split-view panel (`ToolOptions.jsx`): left rail lists setting categories (`Stroke`, `Tip · falloff`, `Channel targets`, etc.), sibling tools and commands; right pane inspects the full settings for the selected category with an interactive live stroke pad and zero grids |
| Folder inspector | Selecting any Scene folder, Workspace Layer or LayerStack folder opens Project Zero's `FolderInspector.jsx`: breadcrumb trail, workspace assignment, 52 px collection total, Direct/Nested/Depth facts, clickable Visible/Hidden cards, proportional type breakdown, searchable/filterable contents browser, and accent tint |
| Surface stacks | `Texture paint`, `Pattern` and `Stamp` mount Texture Studio's `LayerStack.jsx` and `LayerInspector.jsx` (live thumbnails, inline mask selection, nested folders, Eye/Lock toggles, non-destructive session history, seamless SVG tile repeat and stacked decal previews) |

| Workspace | Outliner | Inspector |
| --- | --- | --- |
| Scene | Hierarchy folders (`Vehicles`, `World`, `Props`, `Cameras`) + `Workspace layers` | Piece settings + Workspace Layer membership pills, or `FolderInspector` |
| UV editor | Loaded `UV` workspace layers (`Filter ▾`) + dynamic UV channels and islands per piece | Channel packing, island rotation, scale and texel density |
| Material | Loaded `Material` layers + OpenPBR material slots with sphere previews | Base/specular IOR, clearcoat, sheen, emission, triplanar |
| Texture paint | Loaded `Paint` layers + Texture Studio `LayerStack` (Paint, Fill, Material, Generator, Decal, Masks) | Texture Studio `LayerInspector` (`Inspector` / `History` tabs, PBR channel targets, mask editor) |
| Pattern | Loaded `Pattern` layers + motif `LayerStack` (Motif, Weave, Stitch, Folder) | Live `1×1` / `3×3` seamless SVG preview + `Shape` / `Surface` / `Repeat` / `Presets` tabs |
| Stamp | Loaded `Stamp` layers + component `LayerStack` (Text, Vector, Radial array, Folder) | Live decal SVG preview + `Component` / `Targets` / `Place` / `Presets` tabs |
| Texture baking | Loaded `Bake` layers + high-to-low bake maps | Resolution, supersampling, dilation, cage ray distances, OpenGL/DirectX |
| Physics | Loaded `Physics` layers + bodies and constraints | Rigid body, or joint stiffness, damping and limits |
| Audio · Forces · Fluid | Scoped workspace layers + sources/zones · force fields · fluid setup | Playback and reach · field strength and turbulence · inflow and gas |
| Foliage · Hair · Landscape · Spline · LOD · Tyre | Scoped workspace layers + procedural plants · grooms · terrain · splines · LODs · tyre specs | Live procedural `PlantPreview` · strands · terrain layers · spline profile · reduction · tyre tread |

| File | Contents |
| --- | --- |
| `Decks.js` | Workspaces, shelves, tool groups and debug views (16 built-in + `Register` for plugins) |
| `TyrePlugin.js` | Example plugin workspace (`Tyre`) registered through `Register` |
| `ToolDeck.jsx` / `.css` | Workspace button and picker, deck, folding plan (`PlanFolds`), stacks, flyout, tool right-click inspect |
| `Preview.jsx` / `.css` | Editor surroundings, workspace-layer state, LayerStack persistence, viewport sheet previews |
| `Levels.js` · `WorkspaceCollections.js` | Four levels, pieces, and Scene-assigned Workspace Layer collections + multi-layer filtering |
| `WorkspaceDocks.js` | Each workspace's Outliner rows and Inspector sections |
| `Outliner.jsx` / `.css` | Per-workspace Outliner, Workspace Layer loader/filter card, and shared `Thumb` |
| `LayerStack.jsx` / `.css` | Texture Studio LayerStack for `Paint`, `Pattern` and `Stamp` |
| `LayerInspector.jsx` / `.css` · `PatternStampPreview.jsx` | Texture Studio Layer/Mask/History, Pattern and Stamp inspectors + live SVG renderers |
| `FolderInspector.jsx` / `.css` | Project Zero / Frontier Editor Folder and Collection Inspector |
| `Inspector.jsx` / `.css` | Inspector router (FolderInspector, LayerInspector, Piece/Slot Inspector) |
| `Fields.jsx` / `.css` | Slider (scrub + click-to-type), switch tile & horizontal switch row, choice, dropdown, colour + swatches, text, readout |
| `ToolOptions.jsx` / `.css` · `ToolSettings.js` | Split-view right-click tool panel (left category outliner + right inspector + live stroke pad) |
| `PlantPreview.jsx` · `Thumbs.js` · `Thumbnails/` | Procedural plant preview, thumbnails, swatches and spheres |

Workspaces: Scene, UV editor, Material, Texture paint, Pattern, Stamp, Texture baking, Physics, Audio, Forces, Fluid, Foliage, Hair,
Landscape, Spline, LOD, plus the Tyre plugin — 17 in all.
