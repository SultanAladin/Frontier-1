# Frontier — Level 07: The Drowned Hollow

An interactive WebGL level. A dry basin beneath the weight of the sea: the
ocean hangs overhead as a ceiling, and marine life swims through the air below
it as though nothing were strange. Not a bug — that's the premise.

Built with Three.js and Vite. No asset files: every mesh, material and
animation is generated procedurally at load.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static output in dist/
```

Click **ENTER** to drop in. Headphones help.

## Controls

| Key | Action |
| --- | --- |
| `W` `A` `S` `D` | drift |
| `Space` / `Z` | rise / sink |
| `Shift` | surge |
| mouse | look |
| `F` | toggle cinematic auto-drift |
| `H` | hide the overlay |

The camera drifts on its own until you touch a key; it returns to cinematic
mode after ~14 seconds of stillness.

## What's in the scene

**The water above.** An inverted ocean surface 800 m across, dished upward at
the rim so it wraps over the horizon like a real ceiling of sea. Custom shader
with directional swells, choppy ripples, animated caustics, Snell's-window
bright rings where light refracts through, dark total-internal-reflection
patches between them, and Fresnel rim brightening at grazing angles. It is
additive and depth-write-disabled, so it reads as luminous water rather than a
solid lid.

**Caustics below.** The seabed material is patched via `onBeforeCompile` to add
two drifting caustic layers projected from the roof, fading with height below
the surface and on steep faces — light behaves like it's coming through water.

**God rays.** Two systems: geometry shafts (camera-facing billboards with
animated grain that breathe and sway) and a post-processing radial light march
sampled from a blurred bright-pass buffer toward the brightest point in the sky.

**Sea vegetation** — 7,920 instanced plants:
- 1,400 tall kelp blades in clumped forests, tapering and cupping along their
  length, swaying on layered currents
- 5,200 short sea-grass blades covering the flats
- 420 broad fan fronds near the rim
- 900 coral spikes / tube worms

All share one GPU-sway shader; nothing moves on the CPU.

**Fauna.**
- Five boid schools (~750 fish total) at different depths and scales, each
  flocking with alignment/cohesion/separation against a capped neighbour
  sample, banking into turns, avoiding terrain, and swimming with a per-instance
  tail wave driven in the vertex shader
- Three whales, a whale shark, five sharks (three adult, two juvenile), and four
  manta rays following speed-limited wandering circuits with banking and
  look-ahead terrain avoidance
- Eleven electric eels drifting on Lissajous paths, with bioluminescent ladder
  patterns down the body and procedural lightning arcs that rebuild and crackle
  between points on the body, each with a flickering point light

**Environment.** 220×220 deformable seabed with vertex colours (sand → silt →
rock → algae by slope and noise), 46 rim boulders plus spires, a wrecked ship
with skeletal ribs, tattered shader-eaten sails, a snapped mast and scattered
debris, and ~5,600 drifting marine-snow particles.

**Post chain.** Hand-written (no `three/addons`): HDR scene target → bright pass
→ four-pass separable gaussian bloom → radial god-ray march → composite with
subtle chromatic aberration, cool-shadow colour grade, ACES tone mapping,
vignette and film grain. Adaptive resolution scales the pixel ratio down if
frames get expensive and creeps back up when there's headroom.

## Verification

Since shaders fail silently in the browser console, the repo ships validators:

```bash
node tools/shadercheck.mjs   # parses + semantically lints every authored shader
node tools/postcheck.mjs     # post-processing shaders and uniform bindings
node tools/simtest.mjs       # runs the simulation 20 s headless: NaN/escape checks
```

`shadercheck` covers the failure modes that cost the most time: undeclared
identifiers, illegal matrix swizzles (`mat3.xz`), varying type mismatches
between stages, and missing uniforms.

## Layout

```
src/
  main.js               wiring, lights, loop, adaptive quality
  style.css             overlay/HUD/gate styling
  core/
    glsl.js             shared noise, caustics, fog snippets
    noise.js            Perlin + fbm + ridged + seeded RNG
    CameraRig.js        cinematic drift + manual flight with inertia
    PostFX.js           bloom, god rays, grade, grain
  world/
    World.js            seabed heightfield, rim rocks, caustics patch
    WaterRoof.js        the inverted ocean surface
    Vegetation.js       kelp, grass, fans, spikes (all instanced)
    Corals.js           branch / brain / fan coral instances
    GodRays.js          light shafts + marine snow
    Wreck.js            shipwreck landmark
  life/
    GeometryFactory.js  procedural fish/ray/kelp meshes with bodyT tagging
    fishMaterial.js     instanced fish shader + FishSchool helper
    Boids.js            flocking simulation
    creatureMaterial.js sharks/whales/rays material with skin patterning
    Megafauna.js        large creature patrol behaviours
    Eels.js             electric eels + discharge arcs
```
