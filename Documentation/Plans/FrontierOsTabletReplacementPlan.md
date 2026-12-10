# FrontierOS tablet replacement plan

**Goal:** replace the current C++ center-console tablet HMI with the HTML/CSS/ES-module **FrontierOS 3.7.2 “Graphite”** from `arena/5d73d190-frontier`, while keeping the existing native Vulkan/`.slang` cockpit pipeline and the browser/HTML workbench demos working.

**Current workspace state:** the `arena/e55bb220-frontier` engine baseline is now the branch baseline, and the FrontierOS source is vendored read-only under `FrontierOS/`. This document is about the replacement, not the import.

---

## 1. What exists today (the thing being replaced)

| Layer | Current implementation | Replacement boundary |
| :--- | :--- | :--- |
| Native C++ HMI content | `Engine/Components/Instrumentation/CenterConsoleHmiEncoder.{h,cpp}` emits 96-byte SDF primitives into `InstrumentPrimitiveBuffer` for **slot 0, 1280×720** | Replace the *content producer*, not the slot |
| Native GPU raster | `Engine/GeometricRaster/Instrumentation/VulkanInstrumentSurfaceRasterizer.cpp` renders slots 0/1 through `InstrumentPrimitiveRasterization.slang` into `CockpitDisplayAtlasBuffer` | Keep for slot 1 (cluster); add an external-frame upload path for slot 0 |
| Native software fallback | `RasterizePrimitiveStreamToPackedAtlas(...)` in `Projects/AutoSpace/Source/Cockpit/VehicleCockpitInstrumentation.cpp` | Keep for slots 1–3; slot 0 becomes an RGBA8 copy |
| Native `.slang` consumers | `WorldViewportRadiometricCompute.slang` reads `StructuredBuffer<uint> CockpitDisplayAtlasRgba8` (binding 28); `CockpitSurfaceRasterization.slang` samples `CenterConsoleHmiTarget` | **No shader rewrite.** Both keep sampling the same atlas/slot-0 texture |
| Cockpit owner | `VehicleCockpitInstrumentation` owns `HmiEncoder_`, `HmiConfig_`, `HmiPrimitives_`, `HmiTypeface_`, `HmiOffset_`, `TotalTexels_`, `CockpitDisplayAtlasGeneration`, `CockpitDisplayGpuOwnedSlotsMask` | Swap slot-0 members for a `FrontierOsSurface`; keep cluster/HUD/overlay members |
| 3D touch picking | `EvaluateHmiRayHit()` → `(U,V)` → `HmiEncoder_.ResolveTouchCommand(U,V)` → `HmiTouchCommand` → `ApplyTouchCommandAt()` | Keep the ray-quad `(U,V)`; forward a normalized pointer event to FrontierOS instead of resolving an old command |
| Vehicle sync | `HmiInteractiveConfiguration` / `HmiVehicleSyncDelta` drive ESC, TCS, drive profile, windshield HUD, camera feed | Keep as the authoritative vehicle-control state; bridge FrontierOS events into it |
| HTML/JS mirror | `Workbench/Units/CenterConsoleHmiEncoder.js`, `Workbench/Runtime/CockpitGpuWorkbenchApp.js`, `Workbench/Runtime/TabletHmiStandaloneApp.js`, `TabletHmi.html`, `ClusterEditor.html`, root `index.html` | Replace the slot-0 source with FrontierOS; keep cluster/HUD/widget mirrors |
| New OS | `FrontierOS/index.html` → `FrontierOS/src/main.js` → `OS` singleton, services, window manager, launcher, apps, gfx; fixed **1920×1080** stage scaled by `fitStage()`; ES modules, `localStorage`, `fetch`, `requestAnimationFrame`, WebGPU with Canvas2D fallback (`?gpu=0`), WebGL2 in Cockpit/Paint apps | Becomes the single source of truth for slot-0 UI |

**Important:** the old tablet is not “just a web page”. It is a 1280×720 RGBA8 region inside a shared cockpit display atlas that is read by both the ray/path-traced world shader and the post-world quad shader. The replacement must write into that same region, otherwise the tablet disappears from one of the two render paths.

---

## 2. Replacement principle

Introduce one abstraction with a small contract, then give it two backends:

```text
FrontierOsSurface
  Initialize(repoRoot, width=1280, height=720, flags)
  Tick(deltaSeconds, VehicleInstrumentReading, in/out HmiVehicleSyncDelta)
  TryAcquireFrameRgba8() -> span<const uint8_t> or GPU image
  InjectPointer({ U, V, type, button, scrollDelta })
  SetRendererPreference(canvas | auto)
  Shutdown()
```

- **Native backend:** an offscreen browser rendering `FrontierOS/index.html` and producing RGBA8 frames.
- **HTML workbench backend:** the same FrontierOS DOM running in an iframe/overlay aligned to the HMI quad (2D and 3D demo modes), with pointer events forwarded from the existing `(U,V)` hit test.

Everything downstream — `CockpitSurfaceRasterization.slang`, `WorldViewportRadiometricCompute.slang`, `CockpitSurfaceRegister`, ray-quad picking, cluster/HUD/overlay encoders — stays intact.

---

## 3. Phased plan

### Phase 0 — Baseline and audit ✅
- Engine baseline imported from `arena/e55bb220-frontier`.
- FrontierOS imported under `FrontierOS/`.
- Integration points, atlas layout, input path, telemetry structs and JS mirror identified.

### Phase 1 — Define the bridge contract (no visual change yet)
1. Add `Engine/Components/Instrumentation/FrontierOsSurfaceContract.h`:
   - `FrontierOsFrame` (RGBA8, width, height, sequence, dirty flag).
   - `FrontierOsPointerEvent` (U, V, down/move/up/wheel, button, scroll delta).
   - `FrontierOsTelemetryFrame` (mapped from `VehicleInstrumentReading`).
   - `FrontierOsVehicleCommand` (drive profile, ESC/TCS, windshield HUD, camera source, lighting, suspension, seat, media, cluster theme).
2. Add `FrontierOS/src/native/bridge.js`, loaded before `src/main.js` when `?native=1`:
   - `window.FrontierNative.pushTelemetry(frame)` → updates `OS.services.vehicle.telemetry` and emits `vehicle:telemetry`.
   - `window.FrontierNative.onVehicleCommand(cb)` → OS controls call this instead of mutating only JS state.
   - `window.FrontierNative.setAvailable(true)`.
3. Modify `FrontierOS/src/services/vehicle.js`:
   - When `window.FrontierNative` is present, **do not start** the `setInterval(_tick)` simulation; accept pushed telemetry instead.
   - Keep the simulation for the standalone HTML demo.
4. Add `?native=1` handling in `FrontierOS/src/main.js`:
   - Force `?gpu=0` (Canvas2D) unless the embedded runtime reliably exposes WebGPU.
   - Skip lock screen / screensaver / online auth callbacks / Xsolla / Epic callback pages in-car.
   - Keep `?reset`, `?gpu=0`, `?nolock` for the standalone demo.
5. Add a `FRONTIER_LEGACY_HMI` compile/runtime toggle so the old encoder can be A/B-compared during migration.

**Exit criteria:** FrontierOS still boots standalone with zero native bridge; with `?native=1&nolock&gpu=0` it boots with no internal vehicle simulation and accepts a pushed telemetry frame.

### Phase 2 — Replace the HTML demos first (lowest risk)
1. `TabletHmi.html`:
   - Point it at `FrontierOS/index.html?nolock` (or embed it in a 1920×1080 iframe).
   - Keep `Workbench/Runtime/TabletHmiStandaloneApp.js` behind `?legacy=1` for pixel comparison.
2. Root `index.html` and `ClusterEditor.html`:
   - Update the “Tablet HMI” links/titles from “Android Automotive Tablet HMI” to “FrontierOS”.
3. `Workbench/Runtime/CockpitGpuWorkbenchApp.js`:
   - Add `Workbench/Runtime/FrontierOsOverlay.js`.
   - In `render3DCockpitDisplays()`, instead of binding `this.hmiFbo.tex` for `centerConsoleHmi`, place the FrontierOS iframe as a CSS-3D-transformed overlay using the same `viewProj` and `worldSurfaces[2]` quad basis. The iframe is 1920×1080 logical, scaled to the projected quad.
   - In `renderTriSurfaceStudioGrid()` and `renderFullscreenTablet2D()`, place the same iframe over `studioHmiRect` / `tablet2DRect`.
   - Forward `surfHit.u/v` from `pickSurface()` to the iframe as pointer events, using the **existing V-flip convention** already used by `hmiFbo`. Do not invent a new coordinate system.
   - Keep `this.hmiFbo` as a legacy/static fallback texture when the overlay is disabled.
4. Retire `Workbench/Units/CenterConsoleHmiEncoder.js` from the default path; keep it behind `?legacy=1`.

**Exit criteria:** all three HTML demo modes (3D cockpit, 2D studio grid, fullscreen tablet) show FrontierOS; back/home/recents/app-grid/control-centre gestures work through the forwarded pointer events; cluster, HUD and dashboard-widget FBOs are unchanged.

### Phase 3 — Native C++ surface provider
**Decision required before this phase:** choose the embedded browser runtime. Recommendation: **CEF / Chromium Embedded Framework in OSR (off-screen rendering) mode**, because FrontierOS uses ES modules, `fetch`, `localStorage`, IndexedDB, WebGL2 and optional WebGPU. Alternatives: Ultralight (lighter, weaker WebGL/WebGPU support), WebKitGTK / platform webview (harder cross-platform OSR), or a full C++/SDF reimplementation (no browser, but 16k+ lines of UI to port and a separate JS mirror to maintain).

1. Add the chosen runtime to `Automation/Dependencies.json` and `CMakeLists.txt` behind `FRONTIER_WITH_FRONTIER_OS_WEBVIEW`.
   - Note: prebuilt CEF binaries are not currently in this sandbox’s allowlist; implementation will need either an approved artifact host, a vendored runtime, or a source build. This is the main external dependency risk.
2. Add a tiny loopback static server for `FrontierOS/` (C++ in-process or dev sidecar):
   - ES modules and `fetch` do not work reliably from `file://`.
   - Serve with `Cache-Control: no-store`, correct `.js/.mjs/.css/.woff2/.webp` MIME types.
   - Load `http://127.0.0.1:<ephemeral>/index.html?native=1&nolock&gpu=0`.
3. Implement `FrontierOsWebviewSurface`:
   - OSR viewport 1280×720 initially; optional later upgrade to 1920×1080 with downscale.
   - Convert BGRA→RGBA, apply the same vertical orientation as the old software rasterizer, and write into `Scene.CockpitDisplayAtlasRgba8` at `HmiOffset_`.
   - Bump `Scene.CockpitDisplayAtlasGeneration` on every changed frame.
   - Set/clear `CockpitDisplayGpuOwnedSlotsMask` bit 0 correctly: clear it for the CPU-copy path; set it only if adding a GPU-copy path.
   - Add `VulkanInstrumentSurfaceRasterizer::UploadExternalSlotToAtlas(...)` for the GPU path so `WorldViewportRadiometricCompute.slang` still reads the atlas buffer. Keep slot 1 (cluster) on the existing primitive/`.slang` path.
   - Dirty-gate uploads: 1280×720×4 = 3.7 MB/frame; do not copy at 60 Hz when the UI is idle.
4. Refactor `VehicleCockpitInstrumentation`:
   - Replace `HmiEncoder_`, `HmiPrimitives_`, `HmiTypeface_`, old HMI typeface loading and slot-0 encode calls with `FrontierOsSurface_`.
   - Keep `ClusterEncoder_`, `ClusterPrimitives_`, `ClusterTypeface_`, windshield HUD and overlay slots exactly as-is.
   - `EvaluateHmiRayHit()` still returns `U,V`; replace `HmiEncoder_.ResolveTouchCommand(U,V)` with `FrontierOsSurface_.InjectPointer(...)`.
   - `ApplyHmiTouchCommand()`, `ApplyHmiScroll()`, `ApplyHmiStudioDrag()` become bridge sinks or are removed; `HmiVehicleSyncDelta` remains the vehicle-facing output.
   - Remove `CenterConsoleHmiEncoder::AdvanceApplicationTimeline`, `AdvanceWaveformSamples`, `InspectWaveformTexelsRgba8`, `EncodeSurface` and the old `AuxCameraRgba8` studio/camera-feed plumbing from the slot-0 update path.
5. Configure a persistent webview profile under `Saved/FrontierOS/` (already covered by `.gitignore`) for `localStorage` keys `frontier.os.*`.

**Exit criteria:** native Editor/Development/Shipping builds show FrontierOS on the 3D tablet in both the ray/path-traced world path and the post-world quad path; slots 1–3 are pixel-identical to before; software fallback still renders a clear “FrontierOS runtime unavailable” card when the webview feature is off.

### Phase 4 — Telemetry and vehicle-control parity
1. Map `VehicleInstrumentReading` → FrontierOS `OS.services.vehicle.telemetry`:
   - `SpeedKph`, `EngineRpm`, `ActiveGear`, `Throttle01`, `Brake01`, `LongitudinalG`/`LateralG`, `ChassisPitchDegrees`/`ChassisRollDegrees`, `HeadingDegrees`, `CoolantTempCelsius`, `OdometerKm`.
   - `FuelFraction01` / `EstimatedRangeKm` → `charge` / `range`.
   - `Corners[4]` → tire `temp` / `pressure`.
2. Map FrontierOS control events → `HmiInteractiveConfiguration` / `HmiVehicleSyncDelta`:
   - Drive mode / ESC / TCS / ABS → `DriveProfile`, `StabilityEscEnabled`, `TractionTcsEnabled`.
   - Windshield HUD toggle / brightness → `WindshieldHudEnabled`, `HudBrightness01`.
   - Camera source → `CameraSource` / `HmiCameraFeedMode`.
   - Cluster selection → `ClusterTheme`.
   - Lighting / suspension / seating / paint / media → existing config fields where an equivalent exists.
3. Explicitly retire the old `HmiTouchCommand` enum and old page categories; document which FrontierOS apps are **OS-local only** (theme, wallpaper, marketplace, wallet, magazines, games, messaging, online/account) and have no vehicle effect.
4. Keep `HmiInteractiveConfiguration` only as the bridge/vehicle state, not as UI page state.

**Exit criteria:** live speed/RPM/gear/temps appear in FrontierOS Telemetry/Cockpit/Energy apps; changing drive mode, HUD and camera in FrontierOS changes the same vehicle systems the old HMI changed; no JS simulation fights the engine.

### Phase 5 — Verification
- CMake profiles: `Editor`, `Development`, `Shipping`, with `FRONTIER_WITH_FRONTIER_OS_WEBVIEW=ON/OFF`.
- `ctest --test-dir Build/Editor --output-on-failure`.
- Update `Exhibits/VehicleInstrumentationValidation.cpp` to assert slot 0 receives a known FrontierOS frame while slots 1–3 remain unchanged.
- HTML demos: `python3 ServeWorkbench.py 8080` and `python3 FrontierOS/tools/serve.py 8081`.
- Parity checklist: boot, home/launcher, app grid, status/nav bars, control centre, notifications, settings, telemetry, paint/configurator, cockpit clusters, marketplace/games, messaging, lighting, wallpapers, screensaver.
- Input checks: tap, drag, scroll, back/home/recents, 3D ray-quad hit at oblique camera angles, V-orientation not flipped.
- Performance: idle frame copy ≈ 0; active UI capped at 30–60 Hz; no full atlas re-upload when only slot 0 changed.

### Phase 6 — Cleanup
- Remove `CenterConsoleHmiEncoder.{h,cpp}` from `CMakeLists.txt` and delete the files once parity is signed off.
- Delete `Workbench/Units/CenterConsoleHmiEncoder.js` and `Workbench/Runtime/TabletHmiStandaloneApp.js` (or keep under `Workbench/Legacy/`).
- Remove old `TabletHmi.html` WebGL app shell or make it a redirect to `FrontierOS/index.html`.
- Update `Engine/Components/Instrumentation/README.md`, `Workbench/README.md`, `Documentation/Plans/VehicleInstrumentationArchitecturePlan.md`, root `README.md`, and `Documentation/Tracker.md`.
- Remove obsolete `HmiTouchCommand`, `HmiPageCategory` and arcade/market/feed config fields if nothing references them.

---

## 4. What I will **not** change

- `Engine/Shaders/Instrumentation/CockpitSurfaceRasterization.slang` and `InstrumentPrimitiveRasterization.slang`.
- `Engine/Shaders/GeometricRaster/WorldViewportRadiometricCompute.slang` atlas sampling.
- `CockpitSurfaceRegister`, 3D quad geometry, ray-quad picking, luminance gain, Fresnel/bezel/vignette.
- Instrument cluster, windshield HUD, dashboard widget overlay encoders (slots 1–3), their C++ and JS mirrors, `ClusterEditor.html`.
- Physics, camera feeds, world rendering, GI, networking, build profiles.
- FrontierOS’s own source layout under `FrontierOS/`; bridge code is additive and gated by `?native=1`.

---

## 5. Decisions needed before implementation

1. **Native runtime:** CEF OSR (recommended) / Ultralight / WebKitGTK-platform webview / full C++-SDF port with a JS mirror.
2. **Slot-0 resolution:** keep 1280×720 (lowest risk) or upgrade the atlas slot to 1920×1080 for native-resolution FrontierOS text.
3. **Legacy HMI:** keep behind a toggle during migration (recommended) or delete immediately.
4. **In-car app scope:** which FrontierOS apps must be fully live in the vehicle (e.g. Telemetry, Cockpit, Paint, Lighting, Energy) versus demo-only (Marketplace, Xsolla, Epic auth, online, live scene wallpapers, screensavers).

---

## 6. Main risks and mitigations

| Risk | Mitigation |
| :--- | :--- |
| Embedded browser dependency size/licensing/allowlist | Gate behind `FRONTIER_WITH_FRONTIER_OS_WEBVIEW`; keep software fallback; decide runtime before Phase 3 |
| WebGPU/WebGL2 unavailable in OSR | Boot with `?gpu=0`; verify Canvas2D and WebGL2 fallbacks app-by-app |
| ES modules / `fetch` blocked from `file://` | Serve `FrontierOS/` over loopback HTTP with `no-store` |
| Atlas written in only one of the two `.slang` paths | Write into the shared `CockpitDisplayAtlasRgba8` / `CockpitDisplayAtlasBuffer`; bump generation and GPU-owned mask correctly |
| Upside-down or mirrored UI | Reuse the existing `(U,V)` → texture V-flip from `RasterizePrimitiveStreamToPackedAtlas` / `hmiFbo` |
| 1920×1080 → 1280×720 scaling blur | Start at 1280×720; optionally resize slot later; use linear sampling already present |
| 3.7 MB/frame CPU copy cost | Dirty gating, frame cap, GPU upload path in `VulkanInstrumentSurfaceRasterizer` |
| FrontierOS’s internal vehicle simulation fights live telemetry | Disable `_tick()` under `?native=1`; push `VehicleInstrumentReading` through the bridge |
| `localStorage` / IndexedDB persistence | Dedicated webview profile under `Saved/FrontierOS/` |
| Old `HmiTouchCommand` assumptions in AutoSpace | Keep `HmiVehicleSyncDelta` as the stable vehicle-facing contract; retire commands only after bridge parity |
