# Frontier — living forest test level

![A grown bough blocking the corridor](docs/hero.png)

A single procedural forest-trail level for testing vehicle physics: a car, a
winding dirt corridor, and obstacles that grow out of the ground and reach
across the trail. No HUD, no lap counter, no menus — just the drive.

## Run it

**One file, no server:** double-click `frontier-1.html` (or drag it into a
browser). Everything — engine, physics, textures, meshes — is inlined, so it
runs offline with no network access and no assets next to it.

**Modular version:** serve the repo root and open `index.html`:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000/
```

Requires WebGL2. Headless/software GL works but is slow.

## Controls

| Input | Action |
| --- | --- |
| `W` / `↑` | throttle |
| `S` / `↓` | brake / reverse |
| `A` `D` / `←` `→` | steer |
| `Space` | handbrake |
| `R` | reset the car upright on the trail |
| `C` | toggle chase camera distance |

Gamepads work too: left stick steers, triggers are throttle/brake, `A`/`cross`
is the handbrake, `Start` resets.

## URL parameters

| Param | Effect |
| --- | --- |
| `?seed=12345` | pin the world (trail, forest, obstacle order). Without it a random seed is used. |
| `?q=low` | low quality: no shadows, pixel ratio 1 |
| `?raw=1` | skip the post-processing chain |
| `?nofog=1` | disable distance fog |

## What is procedural

* **The trail** is analytic, not authored: a seeded sum of sine harmonics gives
  the centre line, a second set widens and narrows the corridor, a crown and
  twin ruts are cut into the surface, and fBm noise roughens the forest floor.
  Terrain meshes, prop placement, wheel raycasts, obstacle gaps and the camera
  all query the same `ForestPath` object, so nothing can drift out of sync.
* **The forest** streams in 44 m chunks around the car: instanced trees from a
  handful of seeded archetypes (trunk lean, buttress roots, branch layout,
  crown size), saplings, shrubs, ferns, leaf litter, rocks, fallen logs, stumps.
  Placement rejects anything that would sit on the trail.
* **The obstacles** come from a gate generator that walks down the trail with a
  weaving gap that alternates sides. Each gate spawns one or two obstacles —
  boughs that stretch from a leaning tree across the corridor, root arcs that
  erupt and arch over, root bursts that claw up at the wheels, saplings, and
  deadfall. Kinds are de-duplicated across neighbouring gates, so the same
  obstacle doesn't repeat.
* **Growth is real**: every obstacle is a tapered tube built along a random
  curve, revealed by a `discard` shader driven by a per-vertex growth
  coordinate. As the tube extends, convex-hull colliders are added along it, so
  the thing that blocks you is always exactly the thing you can see. Gates
  start growing when the car is ~74 m out, erupt with a dust burst, and are
  disposed of 130 m behind.

## Vehicle physics

Not an arcade model — a cannon-es `RaycastVehicle`:

* Four independently sprung wheels with a spring/damper (stiffness, bump and
  rebound damping, travel limits, suspension force cap) and a per-wheel
  friction slip curve.
* Rays are cast against the analytic terrain, so the surface under the tyres is
  exact at any speed, including the ruts, crown and banking.
* Engine torque curve, 6-speed gearbox with rev-matched shifts, clutch slip at
  low speed, rolling resistance, aero drag, speed-dependent downforce, off-trail
  drag and reduced grip outside the corridor.
* Weight transfer is real: the chassis pitch/roll comes from the suspension
  forces, so it squats under power, dives under braking and leans on the
  outside wheels. Braking hard from a crest will lift a rear wheel.
* A skid-plate contact solver catches the chassis when it bottoms out, so
  landing a jump is a thump rather than a teleport through the floor.
* Handbrake locks the rear axle (sliding rotational speed), the front wheels
  keep steering.

## Layout

```
index.html          modular entry point (import map)
frontier-1.html     self-contained build, open directly
src/path.js         analytic trail: centre line, width, height, normals, slope
src/terrain.js      streaming terrain chunks + surface shading
src/forest.js       instanced forest chunks and shared tree/rock/log assets
src/obstacles.js    growth shader, obstacle archetypes, gate generator
src/physics.js      RaycastVehicle setup, engine/gearbox, terrain ray injection
src/car.js          the car model (procedural geometry, no external meshes)
src/effects.js      dust, thrown dirt, skid marks, motes
src/sky.js          sun, hemisphere fill, image-based environment, fog
src/camera.js       chase camera with speed FOV and impact shake
src/post.js         bloom, tone mapping and the film grade
src/textures.js     all textures, generated on a canvas at boot
vendor/             three r169 and cannon-es 0.20 as ES modules
tools/build.mjs     bundles everything into frontier-1.html
tools/shot.mjs      headless screenshot/console-error helper
```

Rebuild the single file after changing `src/`:

```bash
node tools/build.mjs
```
