# Bounded Volumetric Smoke — Retirement, Reuse and Depth

**2026-12-05.** Continue the supplied `arena/65bd1caf-frontier` baseline (`0bdc943`) on the current session branch. The smoke path reuses the existing C++ `FluidVulkanGpuExecutor` and Slang fluid equations, not an expanding collection of particle-owned grids.

## Mechanism

| Concern | Implementation |
| :--- | :--- |
| Unlimited travel, bounded memory | One fixed-size rolling 3D volume. Whole-cell translation preserves overlapping gas in world coordinates; newly exposed cells are zero, and travel beyond the window clears its contents. Smoke outside this local volume is discarded, not preserved forever. |
| Explicit allocation ceiling | Validate dimensions, cell size, coordinates and total image payload before any volume allocation. Reject requests above **128 MiB image payload**. Default tyre volume stays `80 × 24 × 80`; ten RGBA16F solve images, half-resolution sunlight and two dummy images total **12,441,624 bytes / 11.87 MiB payload**. Driver alignment, descriptors, buffers and screen targets are additional fixed costs. |
| No silent expensive fallback | When an attached, ready Vulkan device cannot initialize the required fluid programs/images/buffers, initialization fails. It does not silently allocate a CPU simulation instead. Headless operation without an attached ready device remains supported. |
| Source expiry while driving | Refresh source pins on every callback, including cooldown. Optional source-coordinate expiry uses the most recent pin tick; abandoned coordinates are recycled even without sparse occupancy readings. These 64 coordinates are metadata, not 64 additional GPU fluid volumes. |
| Stop and sleep | After the existing configurable cooldown, retire once: clear all eight CPU fields, remove source-coordinate residency, reset the rate accumulator and stop solving. Retain bounded allocations for reuse. |
| Restart | GPU contents become invisible during retirement. The next permitted solve clears expired density, velocity and pressure with the existing shift program before injecting fresh smoke. A render callback between fixed-rate solves cannot expose the previous contents. |
| Residual gas | Matching CPU/Slang thermodynamics round density/fuel below `1e-4` and excess temperature below `1e-3` to zero. This removes persistent half-float tails without introducing another simulation texture. This is an extinction threshold, not a per-parcel age field. |
| Correct source selection | Lifecycle checks use the same first-six-enabled-source packing as injection. Disabled entries cannot block later smoke; an excluded seventh source cannot keep a dead volume awake. |
| Particle coupling | Stop borrowing expired GPU gas velocity when the fluid feed is inactive. Solid particles and their separate simulation algorithms are not replaced by smoke. |
| Opaque depth | Preserve the existing conservative 2×2 depth-clipped march. The full-resolution reconstruction rejects neighboring half-resolution samples whose opaque limit lies behind the current foreground surface, rather than bilinearly leaking smoke across silhouettes. Sky retains a cheaper interpolation path. |

```text
emit → inject + solve → cooldown → retire once → sleep
          ↑                                      │
          └──── clear expired contents ← wake ───┘

world movement → shift the same volume; never append another volume
```

## Reference and scope

The imported checkout contains the native `VehicleTyreFluidCoupling`, the existing VehicleHMI-derived optical code, prior AutoSpace evidence, and `Experimental/FluidEditor/` including tyre-drift and infinite-drift references. It does **not** contain a separate directory named `VehicleHMI` or `VehicleHmiPrototype`; no claim is made that a missing original demo was run. The available FluidEditor tyre-drift UI was opened in Chromium/SwiftShader and inspected before these edits; the initial paused reference capture is local scratch, not smoke-render fidelity evidence.

This change hardens the existing volumetric smoke implementation. It is **not** a completed redesign of every ParticleSpace preset, a new particle editor, an unbounded sparse world simulation, or proof of hardware-GPU performance. The active volume still solves fluid over its fixed resolution while smoke is present; extinction does not mean individual empty Eulerian cells have a separately compacted dispatch list.

## Verification

| Check | Result |
| :--- | :--- |
| Focused CPU retirement/reuse checks | **15 passed**, including 24 moving emission/cooldown cycles, exact fresh-solve equivalence, bounded capacities, source expiry and six-source selection |
| Changed Vulkan solver syntax | C++20, `-Wall -Wextra -Wpedantic`: passed |
| Changed reconstruction shader | Slang SPIR-V compilation: passed |
| Development build | `FluidSolverValidation`, `VehicleTyreSmokeValidation`, `SimulationGpuRenderFeedValidation` and `AutoSpace` built successfully |
| Focused CTest run | **3/3 passed**: fluid regression, CPU tyre suite, and the newly registered SwiftShader Vulkan tyre suite. Fluid/tyre tests now run from the repository root so preset reads and proof-image paths resolve correctly. |
| Full fluid regression | **32/32 passed**, all **54/54** presets evaluated and stepped |
| Full CPU tyre suite | **109 passed, 0 failed** |
| Native Vulkan tyre suite, SwiftShader | **148 passed, 0 failed**, including the CPU assertions, texture/buffer depth equivalence, 12 moving retirement/restart cycles, constant payload/tracked-buffer allocation and bit-exact reused/fresh scalar contents |
| Extinction safety | Focused 15-check CPU run also passed AddressSanitizer and UndefinedBehaviorSanitizer with leak detection enabled |
| Depth regression control | Recompile only the original reconstruction shader against the new test: **147 passed, 1 expected edge-depth failure**. Original shader alters **172** foreground pixels; new shader alters **0**. The images differ at 2,220 pixels overall. |
| Actual AutoSpace screenshot | New `480 × 270` C++ Vulkan capture succeeded: **73 solves, 6 sources, 4 smoking wheels, 1 burning wheel, DepthSource=2** (existing world-position/normal buffers). No physical-GPU performance claim. Both deterministic controls also completed successfully; depth-enabled versus depth-disabled images differ at **33,167 pixels**. |
| Additional render-feed suite | **15 passed, 1 pre-existing failure**: its textual “zero stalls” assertion rejects every `AwaitTimelineTick(` occurrence, including teardown and bounded ring-reuse waits already present in both fluid and particle executors in `0bdc943`. No new timeline waits were added here. |

Reproduction after configuring the repository's normal Development build:

```bash
cmake --build Build/Development --target FluidSolverValidation VehicleTyreSmokeValidation AutoSpace -j 2
Build/Development/FluidSolverValidation
Build/Development/VehicleTyreSmokeValidation
VK_ICD_FILENAMES="$PWD/ExternalPackages/VulkanCompute/SwiftShader/vk_swiftshader_icd.json" \
  Build/Development/VehicleTyreSmokeValidation --gpu Build/Development/CompiledShaders
ctest --test-dir Build/Development --output-on-failure \
  -R '^(FluidSolverValidation|VehicleTyreSmokeValidation|VehicleTyreSmokeVulkanValidation)$'
```

The native test includes an odd `321 × 181` viewport, one-pixel foreground edges, texture/buffer depth equivalence, 12 moving stop/restart cycles, constant image-payload/tracked-buffer allocation, invisible pending clears, and bit-exact reused-versus-fresh GPU scalar contents. Physical-GPU timing and Vulkan validation-layer verification remain separate checks.

## New visual evidence

| Capture | Meaning |
| :--- | :--- |
| [Native original reconstruction](../../Exhibits/Images/VehicleTyreFluid/NativeFluidDepthBefore.png) | Deliberate regression control; 172 foreground pixels are incorrectly modified. |
| [Native depth-correct reconstruction](../../Exhibits/Images/VehicleTyreFluid/NativeFluidDepthOcclusion.png) | Same scene with the new shader; every foreground pixel, including thin edges, stays unchanged. This is a synthetic occlusion diagnostic, not a car. |
| [AutoSpace depth enabled](../../Exhibits/Images/VehicleTyreFluid/AutoSpaceDepthOcclusion.png) | Actual new car/tyre-smoke viewport capture, not a generated illustration. |
| [AutoSpace depth disabled](../../Exhibits/Images/VehicleTyreFluid/AutoSpaceUnoccluded.png) | Same deterministic burnout with the opaque-depth input disabled. |
| [AutoSpace world only](../../Exhibits/Images/VehicleTyreFluid/AutoSpaceWorld.png) | Same deterministic burnout without the volumetric overlay. |

AutoSpace reproduction:

```bash
VK_ICD_FILENAMES="$PWD/ExternalPackages/VulkanCompute/SwiftShader/vk_swiftshader_icd.json" \
  Build/Development/Projects/AutoSpace/AutoSpace --headless --verify --frames=4 \
  --width=480 --height=270 --lobby=4 --camera-preset=4 --drive-test=burnout \
  --capture-png=Exhibits/Images/VehicleTyreFluid/AutoSpaceDepthOcclusion.png
# Add --fluid-depth=off or --fluid=off for the two controls.
```

SwiftShader logs unsupported-capability warnings (`55` / `4427`) in inherited graphics programs. Successful captures and compute checks do not establish validation-layer cleanliness or real-device frame times.
