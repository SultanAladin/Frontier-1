# Frontier Editor: Embedded Workspace Architecture (Plan Only)

Status: **plan for review. No code changed in this step.**
Target code: `eosclient0004/Frontier`, branch `arena/21615d5b-frontier` (the engine repo).
This repo (`Frontier-1`) holds the design artifacts only.

Sources read for this plan:
- `eosclient0005-crypto/Frontier-` branch `arena/290d54fd-frontier`: the Project Zero Editor browser study (`Experimental/ProjectZeroEditor`), with the workspace rail, Paint/Pattern/Stamp/Bake/UV/Fracture/SDF/LOD workspaces, and the inspector cards.
- `eosclient0004/Frontier` branch `arena/21615d5b-frontier`: `Engine/Lifecycle` (9 standalone launchers), `Engine/Workspaces` (`WorkspaceRegistry`, `WorkspaceCapabilityRegister`, UV / Texturing / Fracture modules), `Engine/Components/Docking` (dock + tab strip), `Engine/Components/Panes` (Outliner / Inspector / Viewport), `Engine/Components/Motion` (`SpringIntegrator`), and `AGENTS.md` / `CLAUDE.md` / `BannedWordsVocabulary.md`.

---

## 1. Problem

| Today | Wanted |
| :--- | :--- |
| Each workspace (UV, Texture, Fracture, LOD...) is a separate executable (`FrontierUV`, `FrontierFracture`, `FrontierPattern`...) or a docked tab. | Workspaces are **modes inside one editor window**, switched by a tab strip in the main editor. |
| Outliner / Inspector / Toolbar describe the scene only. | Outliner / Inspector / Toolbar **change to the active workspace**. |
| Adding 20+ objects means 20+ workspaces. | One workspace (e.g. Texture Paint) works on a **layer** of objects. The user adds `vehicle + curve + floor` to the layer. |
| UI is inconsistent across workspaces. | One shell, one set of section primitives, one animation language. |

Principle: **the viewport always shows the scene.** A workspace only filters which objects are active and which tools are enabled. The camera, sky and sun are shared. If the scene has no sky or sun, the default ones are used.

---

## 2. Vocabulary (locked for this plan)

Names pass the banned-word list (`Documentation/BannedWordsVocabulary.md`). Banned in identifiers: `card`, `carousel`, `context`, `bridge`, `shell`, `stage`, `tween`, `glide`, `binding`, `common`, `role`, `kind`, `and`.

| Term | Meaning |
| :--- | :--- |
| **Frontier Editor** | Product name. Replaces "Project Zero Editor" in UI text. Folder and target rename is a later, separate step. |
| **Workspace** | A mode with its own outliner view, inspector sections, tool groups, viewport pipeline and undo scope. Examples: Scene, Texture Paint, UV, Fracture, LOD. |
| **Scene workspace** | Default workspace. Object-level editing. Always present, always first. |
| **Workspace tab** | One tab in the top strip that activates a workspace. |
| **Layer stack** | An ordered list of object references owned by one workspace. The same object can sit in several stacks. |
| **Layer entry** | One object inside a layer stack, with visible, locked and solo flags. |
| **Channel** | A per-layer editable property group (paint: Base Colour, Roughness, Normal...; UV: UDIM sets; Fracture: pieces and material). Shown in the inspector as the **Layer Inspector**. |
| **Viewport pipeline** | The render sequence a workspace selects: `SceneRender`, `PaintOnMesh`, `UvDualView`, `FractureSimulation`, `LodClusterView`. |

---

## 3. Target Architecture

```
Frontier Editor (one window, one executable: Frontier)
 ├─ Workspace tab strip              (top, replaces docked workspace tabs)
 ├─ Left:  Outliner pane             ← WorkspaceModule.BuildOutliner()
 │         Tool rail                 ← WorkspaceModule.BuildToolGroups()
 ├─ Centre: Viewport pane            ← WorkspaceModule.ViewportPolicy()  (shared camera, sky, sun)
 ├─ Right: Inspector pane            ← WorkspaceModule.BuildInspector()
 └─ Footer: status, revision, undo, workspace hint

 Shared document layer
   SceneDocument           objects, environment (sky, sun; defaults if empty)
   LayerStacks             map: WorkspaceId → LayerStack   (stored in document, not in the workspace)
   RevisionTracker         one undo history per document, scoped per workspace
```

### 3.1 Layers and folders (Engine/ Mechanism-first names)

| Layer | Location (proposed) | Responsibility | Status |
| :--- | :--- | :--- | :--- |
| Workspace contract | `Engine/Workspaces/WorkspaceModule.h` (new) | Interface every workspace implements: id, label, icon, order, outliner, inspector, tool groups, viewport policy, enter/leave, selection changes. | New |
| Registry | `Engine/Workspaces/WorkspaceRegistry.{h,cpp}` (exists) | Registers modules. Replaces the 9 hard-wired launchers as the source of truth. | Extend |
| Capability list | `Engine/Workspaces/WorkspaceCapabilityRegister.*` (exists) | Launch verbs and capabilities. Becomes a flag per module. | Extend |
| Tab strip | `Engine/Components/Docking/WorkspaceTabStrip.*` (exists) | Keeps the trapezoid look. Becomes the **top-level workspace switcher** (not a dock tab). | Rework |
| Layer model | `Engine/Workspaces/Layer/LayerStack.{h,cpp}`, `LayerEntry.h` (new) | Ordered entries, flags, add / remove / reorder / solo. Pure data, no ImGui. | New |
| Layer inspector | `Engine/Editor/Inspectors/LayerInspector.*` (new) | Channel list for the active layer entry. Uses existing section primitives. | New |
| Outliner | `Engine/Components/Panes/OutlinerPanel.*` (exists) | Renders an `OutlinerModel` (tree or flat layer list). No scene knowledge. | Rework |
| Inspector | `Engine/Components/Panes/InspectorPanel.*` (exists) | Renders an `InspectorSectionList`. | Rework |
| Viewport | `Engine/Components/Panes/ViewportPanel.*` (exists) | Hosts one `ViewportPipeline` at a time. Owns the shared camera. | Rework |
| Environment | `Engine/Editor/WorldEnvironmentRegistry.*` (exists) | Sky, sun, default fallback when the scene has none. | Reuse |
| Motion | `Engine/Components/Motion/SpringIntegrator.*` (exists) | Drives the micro animations (section: spring, rows: ease). | Reuse |
| Workspace logic (algorithms) | `Engine/Workspaces/UV/`, `Texturing/`, `Fracture/`, `GeometricRaster/` | **Untouched.** Headless models and `.slang` shaders stay as they are. | Keep |
| Standalone launchers | `Engine/Lifecycle/Frontier{UV,Fracture,Pattern,...}Launch.cpp` | Thin shims: `Frontier --workspace=uv` opens the editor on that tab. Kept until Phase 5, then removed. | Shrink |

### 3.2 The workspace contract (C++ sketch)

```cpp
// Names follow SKILL-Naming. Signatures are a sketch, not final.
class WorkspaceModule
{
public:
    virtual WorkspaceId Identity() const = 0;                       // "Scene", "TexturePaint", "UV", ...
    virtual WorkspaceDescriptor Descriptor() const = 0;             // label, icon, order, required capabilities
    virtual OutlinerModel BuildOutliner(const EditorSession& Session) = 0;
    virtual InspectorSectionList BuildInspector(const EditorSession& Session) = 0;
    virtual ToolGroupList BuildToolGroups(const EditorSession& Session) = 0;
    virtual ViewportPolicy DescribeViewport(const EditorSession& Session) = 0;
    virtual void OnEnter(EditorSession& Session) = 0;               // loads layer stack, sets camera preset
    virtual void OnLeave(EditorSession& Session) = 0;               // saves camera, flushes pending strokes
    virtual void OnSelectionChanged(EditorSession& Session) = 0;
    virtual ~WorkspaceModule() = default;
};
```

Rules:
- Modules return **data** (rows, sections, tools). The panes draw it. Modules never call ImGui directly.
- Every mutation goes through the command exchange and `RevisionTracker`, so undo works per document.
- A workspace can only see objects in its own layer stack. The Scene workspace sees everything.

### 3.3 Viewport rule

- `SceneRender` (default): all visible objects, shared camera, sky, sun.
- In a workspace, objects **not** in its layer stack are shown dimmed or hidden (setting per workspace). Sky and sun are always shown.
- Each workspace may save its own camera preset, but the **default editor camera** is the starting point.
- `UvDualView` (UV): 2D UDIM plus 3D, both fed by the same layer entry.
- `PaintOnMesh` (Texture Paint): 3D view of the active layer entry with a paint overlay.

### 3.4 Texture workspaces (decided: separate tabs)

Paint, Pattern, Stamp and Bake are **four separate workspace tabs**, each with its own layer stack, outliner view, inspector sections and tools. They sit next to UV, Fracture, SDF and LOD in the same tab strip. Each tab uses the same layer model, so the shared layer code is written once.

### 3.5 Edit mode lives in the viewport header

Project Zero already has a run-mode group in the viewport header: **EDIT / SIM / PLAY**. The plan keeps that control where it is. EDIT means the active workspace is editable. SIM and PLAY stay as separate run modes and do not open workspaces. The workspace tab strip only chooses which workspace is active.

---

## 4. Workspace Map (first set)

| Workspace | Outliner shows | Inspector shows | Tool groups | Viewport pipeline |
| :--- | :--- | :--- | :--- | :--- |
| **Scene** | Object tree, folders, lights, sky, sun | Object, transform, environment, components | Select, Move, Rotate, Scale, Frame | `SceneRender` |
| **Paint** | Layer stack (Vehicle, Curve, Floor...) | Layer Inspector: channels, brush | Brush, Erase, Fill, Pick, Smear | `PaintOnMesh` |
| **Pattern** | Layer stack | Pattern sources, modifiers | Pattern tools | `PaintOnMesh` |
| **Stamp** | Layer stack | Stamp contours, masks | Stamp tools | `PaintOnMesh` |
| **Bake** | Layer stack | Bake resolution, targets, status | Bake tools | `PaintOnMesh` |
| **UV** | Layer stack (UV sets, islands) | UV sets, packing, budget | Select, Unwrap, Relax, Pack | `UvDualView` |
| **Fracture** | Layer stack (pieces, sets) | Fracture settings, material, energy | Cut plane, Voronoi, Piece select | `FractureSimulation` |
| **LOD** | Layer stack (clusters) | Cluster levels, errors | Cluster select, Error view | `LodClusterView` |

New workspaces (later) are added by writing one `WorkspaceModule` and registering it. No shell changes.

---

## 5. Micro-Animation Spec

Shared timing tokens live in one place (`Engine/Components/Motion/`). Values are starting points to tune on the HTML mockup first.

| Event | Motion | Duration / curve |
| :--- | :--- | :--- |
| Workspace tab switch | Active indicator slides to the new tab | 220 ms, `cubic-bezier(.2,.8,.2,1)` |
| Workspace switch content | Outgoing outliner, inspector, tools fade and move up 8 px; incoming enter with 30 ms stagger per group | Out 120 ms, in 200 ms |
| Inspector section change | Crossfade plus 8 px slide | 160 ms |
| Inspector section expand / collapse | Height spring (no fixed duration) | Spring, stiffness ~300, damping ~30 |
| Layer entry add | New row fades in, then a brief highlight | 180 ms in, 600 ms highlight |
| Layer entry remove | Row collapses height and fades | 140 ms |
| Layer reorder | Rows slide to new positions | 150 ms |
| Viewport object visibility (layer filter) | Object opacity fades | 180 ms |
| Camera framing | Eased move to target | 350 ms |
| Tool rail hover / active | Pill background and icon colour | 120 ms |

Rules:
- Honour the OS reduced-motion setting: durations to 0, keep only crossfades.
- Animation runs only while a value is moving. When settled, the editor returns to idle, matching the existing zero-idle retained-UI work. No continuous redraw.
- Animations never block input. A new switch cancels the one in progress and starts from the current pose.

---

## 6. Porting Plan (C++ workspaces)

For each of UV, Texturing (Pattern / Stamp / Baking) and Fracture:

1. **Split** each workspace into `Model` (headless, unchanged), `Module` (`WorkspaceModule` implementation: outliner, inspector, tools, viewport policy) and `Presentation` (the existing ImGui drawing, rebuilt on the shared panes).
2. **Keep** the algorithms, `.slang` shaders, and GPU readback. Only the UI layer changes.
3. **Map** existing UI onto the new panes:
   - UV's 5-tab inspector becomes inspector sections.
   - UV's dual viewport becomes the `UvDualView` pipeline.
   - Fracture's piece and energy views become channels in the Layer Inspector.
4. **Shrink** the standalone launchers to `--workspace=<id>` shims.

The HTML mockup (this folder) is the visual reference. Per the repo's gate, the C++ build is compared against it by screenshot before a phase is marked done.

---

## 7. Phases

| Phase | Scope | Exit check |
| :--- | :--- | :--- |
| **0. This step** | Architecture plan and HTML mockup. | User approves the plan and the mockup. |
| **1. Shell** | Workspace tab strip in the main editor. `WorkspaceModule` contract and registry. Rename UI text to Frontier Editor. | Tabs switch; Scene workspace unchanged; no workspace opens as a dock tab. |
| **2. Layer model** | `LayerStack`, Layer Inspector, outliner modes, viewport filtering, undo scope. | Adding Vehicle + Curve + Floor to a layer shows them only in that workspace. |
| **3. Port workspaces** | UV, Texture Paint (Pattern / Stamp / Bake), Fracture: `Module` + `Presentation`. | Each workspace opens in the main editor; screenshot parity with the HTML mockup. |
| **4. Motion** | Tokens, animations from §5, reduced-motion, idle check. | Animation timings measured; no redraw when idle. |
| **5. Retire launchers** | Remove standalone executables and dock-tab code paths. | Build and CTest pass; launchers gone or shims only. |

Each phase is a separate branch and PR. Nothing ships without the verification gates in `CLAUDE.md`.

---

## 8. Risks

- **Viewport cost:** rendering the whole scene while a layer is filtered. Mitigation: visibility is a per-workspace draw mask, not a scene reload.
- **Undo across workspaces:** one revision history per document, with workspace-scoped labels. Mitigation: cover it in Phase 2 tests.
- **Native UI rework:** the C++ UI for UV / Fracture / Texture was built for separate windows. Mitigation: port one workspace first (Texture Paint), then reuse the pattern.
- **Naming:** the banned-word list is strict. Every new identifier needs a `SKILL-Naming` check.

---

## 9. Open Questions

Resolved:
- **Texture grouping:** separate tabs (Paint, Pattern, Stamp, Bake). See §3.4.
- **Edit mode:** in the viewport header (EDIT / SIM / PLAY). See §3.5.

Still open:
1. **Transition period:** keep the standalone launchers as `--workspace` shims until Phase 5, or remove them as soon as Phase 1 works?
2. **Layer scope:** can one object be in several workspace layers at once (e.g. Vehicle in Paint and in UV)? The plan assumes yes.
3. **Workspace opening today:** Project Zero opens a workspace only on a selected primitive, and isolates it. Should the new layer model keep isolation as the default, or show the whole scene with the layer dimmed?

## 10. What Project Zero Editor Does Today (rendered and read)

Rendered with Chromium (SwiftShader) from `Experimental/ProjectZeroEditor` (built with `npm run build`, served on port 8092). Default screen:

- **Left:** Outliner with the scene tree (Showcase, Cameras, World, Lighting, Vehicles), visibility checks and a Filter.
- **Centre:** Viewport header with Scene name and a **Construct** button, then projection, split and debug buttons. The **Edit / Sim / Play** group sits at the top right of the header. Below it is the 3D preview.
- **Right:** Inspector with breadcrumbs, a page strip (Overview, Temperature...), and cards (Sun now, Quick controls, Sun direction).
- **Top and bottom:** Docked tabs (Viewport, Project-Zero notch, Outliner, Inspector, ContentBrowser footer).

Selecting a folder shows a Collection inspector (21 entries, visible/hidden counts, composition).

Workspace code (read, not yet rendered):
- `Workspaces.jsx` defines six `WorkspaceTools`: UV, Fracture, SDF Bake, LOD Clusters, Collision Fit, Icon Capture.
- `WorkspaceRail` is a vertical rail on the viewport's left edge. It only appears for a selected primitive.
- `OpenWorkspace(Tool)` (Editor.jsx ~1270) sets the workspace to the selected object and clears the selection list. The viewport then shows only that object (`WorkspaceView`, "isolated"), with a banner and Leave / Esc.
- Inspector switches with `WorkspacePanel` and a "Done" button.

Implications for the plan:
- The rail should become the workspace tab strip, and the Edit / Sim / Play group should stay in the viewport header, as you described.
- Isolation is per object today. Layer stacks replace it: a workspace shows its layer entries, not one object.
- The viewport header already has projection, split and debug controls. These carry over unchanged.
- Opening a workspace on a folder or light currently does nothing. The new model avoids this because a layer can hold any object.

Not yet rendered: the UV workspace itself. My scripted click hit a folder selection, not a primitive, so the rail never appeared. A selected-primitive run is the next capture.
