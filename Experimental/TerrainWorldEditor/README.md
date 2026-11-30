# SDF Terrain Studio (`Experimental/TerrainWorldEditor`)

A browser-based open-world terrain studio. You paint infinite sparse 2D land masks, turn them into thin-slab SDF terrain regions, and compose each region from a layer stack.

The same app also hosts Pure-SDF Rock Formation 1.0 and 2.0.

## Run

```bash
cd Experimental && python3 -m http.server 8080 --bind 0.0.0.0
# open /TerrainWorldEditor/?ws=split  (or ?ws=3d, ?ws=rock2, ?mode=fracture)
```

Everything is plain ES modules with no build step. Fonts and icons are served locally, with no CDNs. If you change an engine file, bump the `?v=` cache key in `index.html`: it appears on the CSS, the import map and the script tag.

## Layout

| File | Role |
| --- | --- |
| `TerrainWorldEditor.js` | App shell, outliner, inspector tabs and 2D/3D wiring |
| `LandformInspector.js` | Landform Library card and the per-layer landform inspector (Phase L1) |
| `StudioControls.js` | Charcoal pill slider, select and property-group controls |
| `Engine/TerrainLayerStack.js` | Layer model, `EvaluateTerrainRegion`, sculpting, 3D bricks, meshing and export |
| `Engine/TerrainLandforms.js` | Parametric SDF macro-landform engine (dependency-free) |
| `Engine/TerrainOceanViewport.js` | WebGL2 viewport, ocean, spline and landform gizmos |
| `Engine/WorldMask2D.js`, `WorldMap2DCanvas.js` | Infinite sparse 2D masks and the map canvas |
| `Engine/ErosionPhysicsEngine.js`, `ErosionPresets.js`, `GaeaTexturingAndStamps.js` | Erosion, climate, data maps and texturing |
| `Engine/RockCliff/` | Pure-SDF fracture (Rock 1.0) and the RockFormation 2.0 stack |
| `TerrainWorldValidation.mjs` | Headless validation suites (`node TerrainWorldValidation.mjs`) |

## SDF Landforms (Phase L1)

### Adding landforms

You can add a landform layer from any of these:
- **Add Layer & Splines** cards: Mountain/Volcano, Mesa/Butte, Valley/Canyon path, Mountain Range A→B, Dune/Karst field.
- The **SDF Landform Library** in the *Layers & Falloff* tab, which lists all 31 archetypes grouped by family.
- A **Starter Landscape Recipe**, which adds several landform layers sized to the active terrain.

### Inspector controls

- **Archetype**: swapping it resets the shape schema.
- **Placement**: `single`, `chain`, `range` or `scatter`.
- **CSG combine and anchor**: how the landform merges with the layers below it.
- **Footprint & Transform**: centre, yaw, radius, height, aspect, length, end taper, host plateau lift, edge warp and fBm detail.
- **Shape**: the archetype's own parameters.
- **Placement sub-group**: chain knots, range endpoints and jitter, or scatter field.
- **Elevation & Slope Mask**.

Controls only appear when they affect the result. Validation suite 37 checks that every shown control changes the output.

### 3D gizmo

Select a landform layer to show its handles in the 3D viewport:
- **Handles:** a centre handle (C/S), numbered chain knots, or range endpoints A/B.
- **XZ drag** moves the selected handle.
- **Green Y ↕** sets the peak height. On chain knots it sets that knot's depth scale instead.

### Volumetric archetypes

`slot_canyon`, `cenote` and `sea_cliff_headland` can enable a **true-3D volumetric carve**, which produces undercuts and overhangs. It is built from pure SDF bricks, with no mesh conversion.

## Validation

```bash
node Experimental/TerrainWorldEditor/TerrainWorldValidation.mjs   # 37/37 (~75 s)
```
