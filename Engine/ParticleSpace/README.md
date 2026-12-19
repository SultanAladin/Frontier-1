# 🧩 `Engine/ParticleSpace/`

> **TL;DR**: Deterministic CPU/GPU particle unit — 102 preset-driven `ParticleUnifiedSimulator` states, XPBD strand/network builder, spatial-hash self-collision, 18 cutout sprite/streak rendering, 18 carrier solids, and a 10-pattern pyrotechnic sampler (19 files under `Engine/ParticleSpace/`).

---

## Files

| File | Purpose |
| :--- | :--- |
| `ParticleCloudTypes.h` | Shared POD layouts, generational tokens, and per-tick particle buffers |
| `ParticleUnifiedParameters.{h,cpp}` | Preset parameter block for every simulation state, effector pair, and force field |
| `ParticleUnifiedSimulator.{h,cpp}` | Deterministic CPU integrator covering all 102 presets, interactive ball, and effectors |
| `ParticleGpuSimulation.{h,cpp}` | Vulkan compute dispatch path and readback parity against the CPU simulator |
| `ParticleGpuRenderer.{h,cpp}` | Sprite/streak uniform builder, draw-batch planner, and CPU mirror of the shading cutouts |
| `ParticleSpatialHash.{h,cpp}` | Grid self-collision broadphase over per-tick particle positions |
| `ParticleXpbdNetworkBuilder.{h,cpp}` | XPBD strand/ribbon network construction for hair, smoke, and debris chains |
| `CarrierSolidRegistry.{h,cpp}` | 18 procedural carrier solids plus OBJ/STL/FCT1 intake with texel packing and anchor sampling |
| `FireworkPatternSampler.{h,cpp}` | Ten pyrotechnic shell patterns and the 5x7 bitmap glyph atlas for sky text |
| `ParticleTemplateRegistry.{h,cpp}` | Named template lookup backing the preset catalogue |

## Namespaces & Primary Types

- **Namespace**: `Frontier::ParticleSpace`
- **Primary Types**: `ParticleUnifiedSimulator`, `ParticleGpuSimulation`, `ParticleGpuRenderer`, `ParticleSpatialHash`, `ParticleXpbdNetworkBuilder`, `CarrierSolidRegistry`, `FireworkPatternSampler`, `ParticleTemplateRegistry`

## Status

- The `Particle` **workspace UI** is still queued (`BKL-013`); this module is the solver/renderer half that exists in the tree today.
- `Experimental/FluidEditor/` is the HTML reference the headers cite; that prototype tree is **not present in this checkout**, so the `Reference:` banners cannot be opened locally.

## Build & Verification

- Built as part of `FrontierEngine` in root `CMakeLists.txt` (ISO C++20).
- Exercised through the simulation exhibits (`ParticleGpuPhysicsValidation`, `ParticleUnifiedParityValidation`, `SimulationPhase*Validation`).
