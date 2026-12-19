# 🧩 `Engine/World/`

> **TL;DR**: World instance layer — contiguous SoA `WorldInstanceRegister` with O(1) slot recycling, category instance grouping, planer portal projection across worlds, and the scene-sync adapter that publishes instance state to the editor and renderer (9 files).

---

## Files

| File | Purpose |
| :--- | :--- |
| `InstanceToken.h` | Generation-checked handle identifying a live world instance slot |
| `WorldInstanceRegister.{h,cpp}` | SoA instance storage, O(1) free-slot recycling, rebuild tracking, and editor hooks |
| `CategoryInstances.{h,cpp}` | Per-category instance views (lights, geometry, cameras, environment) over the register |
| `PortalProjection.{h,cpp}` | Multi-world planar portal projection for rectangle, disc, and polygonal apertures |
| `WorldSceneSyncAdapter.{h,cpp}` | Publishes register changes into the world scene and editor selection state |

## Namespaces & Primary Types

- **Namespace**: `Frontier::World`
- **Primary Types**: `WorldInstanceRegister`, `InstanceToken`, `CategoryInstances`, `PortalProjection`, `WorldSceneSyncAdapter`

## Related Documentation

- [Documentation/Plans/WorldInstanceArchitecturePlan.md](../../Documentation/Plans/WorldInstanceArchitecturePlan.md) — instance register design and slot strategy.
- [Documentation/Plans/WorldMirrorInspectorCarouselReport.md](../../Documentation/Reports/WorldMirrorInspectorCarouselReport.md) — inspector behaviour over the same register.

## Build & Verification

- Built as part of `FrontierEngine` in root `CMakeLists.txt` (ISO C++20).
- Exercised by `WorldInstanceValidation` and `WorldInstanceEditorAdapterValidation` under `Exhibits/`.
