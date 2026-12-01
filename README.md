# 🏎️ Frontier — High-FPS GPU Vehicle Instrumentation & Cockpit HMI

> **TL;DR**: Modular, animated, zero-GI-coupled GPU shader instrumentation for `ControlVehicle` covering **4 GPU vehicle display & overlay passes** (Panoramic Interactive AR Windshield HUD, **7-Theme Animated RPM Cluster**, 5-Page Touch-Interactive Center HMI Tablet, and **Switchable On-Screen Complication/Bento Widgets + `1–5s` Self-Destructing Popups**) in both **Vulkan Slang + ISO C++20** (`Engine/`) and a **1:1 60+ FPS WebGL2 3D Workbench** (`index.html`).

---

## ⚡ Quick Launch & Verification

```bash
# 1. Compile Vulkan Slang shaders to SPIR-V
/tmp/eos-frontier/ExternalPackages/VulkanCompute/Slang/slangtorch/bin/slangc \
  Engine/Shaders/Instrumentation/InstrumentPrimitiveRasterization.slang \
  -target spirv -profile glsl_450 -entry VertexMain -stage vertex -o /tmp/inst_vert.spv

# 2. Build & run ISO C++20 1,000-tick benchmark + deterministic PNG validation
g++ -std=c++20 -O3 -Wall -Wextra -Werror -I. \
  Engine/Components/Instrumentation/*.cpp \
  Engine/GeometricRaster/Instrumentation/*.cpp \
  Exhibits/VehicleInstrumentationValidation.cpp \
  -o /tmp/VehicleInstrumentationValidation && /tmp/VehicleInstrumentationValidation

# 3. Launch live interactive 3D WebGL2 GPU Workbench
python3 ServeWorkbench.py 8080
```

---

## 🗂️ Repository Layout

| Directory | Role |
| :--- | :--- |
| `Engine/Shaders/Instrumentation/` | Vulkan `.slang` instanced `96 B` SDF/MSDF primitive rasterizer & post-world 3D diegetic/collimated surface rasterizer |
| `Engine/Components/Instrumentation/` | Modular C++20 gauge components, second-order spring/peak solvers, procedural SDF typeface & 3 surface encoders |
| `Engine/GeometricRaster/Instrumentation/` | Post-world 3D `CockpitSurfaceRegister` & ray-quad touch intersection solver (zero `GlobalIllumination` coupling) |
| `Exhibits/` | `VehicleInstrumentationValidation.cpp` + deterministic `.png` visual renders in `Exhibits/Images/VehicleInstrumentation/` |
| `Workbench/` & `index.html` | Live interactive 60+ FPS WebGL2 3D `ControlVehicle` cockpit & tri-surface GPU workbench |
| `Documentation/Plans/` | `VehicleInstrumentationArchitecturePlan.md` + `MarkdownStudioViewer.html` |
