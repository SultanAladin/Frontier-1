# Exhibits

Retain validation code, actual captures, and reproducible results here.

```text
<ValidationName>/
├── README.md   # Claim, reproduction steps, environment, revision, limitations
├── Code/       # Code producing retained results
├── Images/     # Actual captures when applicable
└── Results/    # Tables, reports, and measurements
```

Use technical names conforming to the naming skill. Do not create empty evidence placeholders.
`EditorMirror/` is reserved for the C++ editor UI comparison mirror; ordinary prototypes are Experimental.
Reuse production engine code rather than copy it. Do not claim a mirror proves native rendering parity.
See `Documentation/Rules/Evidence.md` at repository root.

## Current validation

- `ControlCentre/`: typography/theme interactions, downloaded font inventory, Windows package inspection.
- `UIFoundation/`: historical first-batch foundation, lifecycle, glyph, and CPU raster evidence.

---

## 🧩 Child Documents

| Document | Scope |
| :--- | :--- |
| [Shared Panel Docking Exhibit](Docking/README.md) | Shared panel hosting and personal workspace layout persistence; not a completed editor workspace. |
| [Complete CPU reference frame](CompleteRenderer/README.md) | This exhibit answers “get something rendering” at the portable/core level, while preserving the later SDK p… |
| [Content Browser](ContentBrowser/README.md) | Native, read-only file browsing in the Windows UI host. Actual production draw-command captures are in Imag… |
| [Control Centre, Typography, and Themes](ControlCentre/README.md) | corner radius, ten accents, and semantic colours. |
| [Project-Zero Telemetry Probe](Diagnostics/ProjectZero_TelemetryProbe.md) | Development/debug-only probe (compiled out of ship builds). All records were held in RAM and written once,… |
| [ProjectZero_TelemetryReport — Telemetry Log](Diagnostics/ProjectZero_TelemetryReport.md) | — |
| [Environment pipeline validation](EnvironmentPipeline/README.md) | Headless proof for the Phase 6 portable cores (plan §8.1 atmosphere/celestial/clouds/ |
| [Geometry pipeline validation](GeometryPipeline/README.md) | Headless proof for the Phase 4 portable geometry core (Frontier/Engine/Rendering/ClusterNesting. |
| [Illumination chain validation](IlluminationChain/README.md) | Headless statistical proof for the Phase 5 portable core (plan §8.2, §13 Phase 5): |
| [Indirect illumination validation](IndirectIllumination/README.md) | Headless proof for the Phase 5 indirect half (plan §8.1/§8.2, port order 2): |
| [Log Stream validation](LogStream/README.md) | Headless proof for the first C++ port: the portable diagnostics engine, the |
| [Native Notification Cards, Notification Stream and Confirmations](Notifications/README.md) | Saved/applied preference feedback now appears in a dismissible top-right card, not at the left or inside |
| [Native Project Browser conversion](ProjectBrowser/README.md) | Code/ProjectBrowserValidation.cpp is registered as the ProjectBrowserValidation CMake/CTest target. |
| [Projectspace Preference Persistence](ProjectSpace/README.md) | Implemented editor project configuration as one editable .projectspace container. No project preference sid… |
| [Render infrastructure validation](RenderInfrastructure/README.md) | Headless proof for the scheduling/threading core the renderer will stand on |
| [Vulkan surface and authored-material evidence](Renderer/README.md) | Actual native C++/Vulkan CAD, MatCap, preview-PBR and authored-material rendering using the production Engi… |
| [Record registration + Scene Directory validation](SceneDirectory/README.md) | Headless proof for plan §5/§6 and roadmap Phase 2: the constructor |
| [Space Formats Review](SpaceFormats/README.md) | Open index.html through the live preview for the original brief, refined plan, classified source findings, |
| [Texture Studio implementation evidence](TextureStudio/README.md) | Pattern now has per-motif Colour, Height, Normal, Roughness, Metalness and Opacity contributions, plus + Ch… |
| [UI Foundation Exhibit](UIFoundation/README.md) | This records the first UI foundation batch. For the current Windows executable, Control Centre, font setup, |
