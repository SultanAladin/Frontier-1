# FRONTIER · LEVEL 02 — "LEVIATHAN COLLAPSE"

> A 2.4 km race from the stern to the bow of the dying megaship *Leviathan*.
> The ship has snapped in half and is tumbling into Earth's atmosphere.
> The stern is still in orbit, in vacuum, and the bow is already burning through re-entry.

Playable demo: `levels/level2-megaship/index.html` (WebGPU, three.js r187, no build step).
In the demo, six AI racers drive the level on their own while you fly an Unreal-style camera.

---

## 1. Fantasy & pillars

| Pillar | How the level delivers it |
|---|---|
| **The ground is never still** | The whole ship rolls up to ~90° and pitches up to ~40°. Gravity follows the ship's deck, so racers stay planted while Earth, the stars and the sun swing around outside. |
| **Space ↔ atmosphere in one lap** | The stern runs through black vacuum with stars and asteroids. The bow runs through orange re-entry plasma, heat glow and turbulence. The windows show whichever one you are in. |
| **Living machinery** | Corridors open and close, airlocks cycle, the bridge detaches and re-docks, containers swing on chains, cargo slides, and cargo racks get knocked off and pulled back by tractor beams. |
| **Readable chaos** | Every hazard has a tell (amber lights, klaxon text, sparks or a warning strip) and every hazard leaves a lane. The AI shows that there is always a path. |
| **No straight tunnels** | Every tube on the race line is a spline with S-bends, banking, and a helix around the reactor. The minimap shows the race line as one continuous curve. |

## 2. Ship layout (ship-local: +Z bow, +Y deck-up, +X starboard)

```
 STERN (vacuum)                         THE BREAK                         BOW (re-entry)
 z -1185 ──────────────────────────────── z -200 ─────────────────────────────── z +770
 [Hangar 07]─S-tunnel─[Cargo Hold C]─skeleton─[Bridge B-4]─skeleton─[Reactor helix]─[Gallery]─[Bow bay ▶ FINISH]
     01          02          03              04 (detaching)                05          06           07
```

| # | Zone | Env | Track | Signature hazards |
|---|---|---|---|---|
| 01 | **Hangar Bay 07** | vacuum | Wide 18 m start grid, gentle S onto an elevated causeway | Start-grid countdown, hangar blast door that cycles open, docked shuttles, flickering lights |
| 02 | **Engine Spine** | vacuum | Octagonal 14 m tube, sinuous S-curves with banking | Airlocks that open only as racers approach and close behind them (one is faulty and jams half-open), sliding crates, gravity-plating flicker. Glass panels look out at space and the engines. |
| 03 | **Cargo Hold C** | vacuum, breached | Elevated serpentine road over a container yard, 40 m ceiling | **3 hull breaches**: air streams toward them and crates get pulled across the road and blown out into space. Containers swing on chains across the lane, and shutters open and close. |
| 04 | **The Break** | vacuum → air | Open-frame skeleton tube across the gap where the ship snapped | **Bridge section B-4 detaches** on clamps, drifts out of line and re-docks. The docking airlocks seal while it is away, so racers must wait or arrive on time. There is a zero-g debris field, and asteroid strikes knock cargo racks loose, which are then recovered by tractor beam. |
| 05 | **Reactor Corkscrew** | atmosphere | Full helix (R 60 m) climbing around an unstable reactor core | Arc lightning jumps from the core to the walls. Gravity plating fails in patches, and the core flickers in sync with the ship's power. |
| 06 | **Re-entry Gallery** | atmosphere | 20 m wide glazed gallery with S-curves | Panoramic windows on burning Earth. Ribs collapse with a warning strip first, beams drop into lanes and fires burn on the hull. The plasma sheath streaks past the windows. |
| 07 | **Bow Escape Bay** | atmosphere | Final sweep to the finish arch | Bay doors (96 × 38 m) open onto the sky. Finish gantry, explosions behind the pack. |

## 3. Systems (what the demo simulates)

All chaos runs in **ship-local space** (`src/dynamics.js`). The ship can tumble freely in world space without breaking any gameplay.

* **Ship tumble**: roll 0→90° over an 80 s cycle and pitch 0→-40° over a 56 s cycle, plus slow yaw and extra turbulence in the atmosphere. Gravity is the ship's deck gravity, except where plating fails. Then `gravityAt(s)` drops and loose crates and debris float.
* **Airlocks**: these are proximity triggers. A door opens when a racer is 85 m out and closes once the last racer is 14 m past. It also opens for the free camera within 40 m. Lights go red (closed), amber (cycling) or green (open). Styles are sliding horizontal, sliding vertical and four-leaf iris. A faulty door can jam part-way, and the AI has to thread the gap.
* **Decompression**: breaches pull air (particle streams), crates and debris toward the hole, and the pull fades with distance. Crates that get sucked out respawn later.
* **Detach / reattach**: bridge B-4 unclamps, vents, drifts with rotation and re-latches. Cargo racks on the spine are knocked off by asteroids, tumble, then get winched back by a beam.
* **Swinging cargo**: these are pendulum-simulated containers that cross the lane. Racers see them as moving obstacles.
* **Collapsing structure**: gallery ribs and beams fall when the leader is near and leave soft or hard blocks in lanes. There are also scheduled explosions with lights and shake, fires, spark showers and debris chunks.
* **Asteroids**: 46 rocks aim at cargo racks, the hull, or near misses past the windows.
* **AI racers** (`src/racers.js`):
  * Each racer plans its speed from the curvature of the track ahead and brakes for closed gates.
  * Each frame it searches lateral lanes, weighing blocks, gates, other cars and a preferred line, then steers through the cheapest lane.
  * Racers bump-stop on hard obstacles with sparks, draft behind other cars, and the race restarts automatically after the finish.

## 4. Racers

These are the cars from the Drive `VehicleArchives` folder. They were exported from `.blend` to decimated GLB and scaled to 4.8 m:

| Car | Livery |
|---|---|
| EGOIST | blue / pink |
| LIGER | yellow / red |
| QUICKSILVER | citrus clearcoat |
| + 3 hue-shifted variants (NOX, VOLT, RAZOR) | |

## 5. Camera controls (demo)

| Input | Action |
|---|---|
| `W A S D` | fly |
| `Q / E` | down / up |
| Hold **RMB or LMB** + drag | look |
| `Shift` / `Ctrl` | fast / slow |
| Mouse wheel | base speed |
| `1`–`6` | follow a racer |
| `F` / `0` | free cam |
| `C` | cinematic trackside cam |
| `T`, `[`, `]` | jump between zones |
| `G` | toggle **ship-locked / world-locked** camera (world-locked shows the tumble) |
| `R` | restart race |
| `P` | pause |
| `B` | bloom |
| `H` | help |

Append `?webgl` to the URL to force the WebGL2 backend.

## 6. Tech notes

* three.js r187 `WebGPURenderer`, TSL node materials for plasma, force fields, the reactor core and chevrons. Bloom runs through `RenderPipeline`.
* Everything is procedural (canvas textures, swept spline geometry). The only external assets are the three vehicle GLBs (~5.4 MB).
* Static level geometry is merged per material, which keeps draw calls at about 500.
* Files:
  * `track.js`: race spline and zones.
  * `level.js`: static build.
  * `dynamics.js`: chaos systems.
  * `environment.js`: Earth, stars, sun and plasma.
  * `racers.js`: AI.
  * `main.js`: renderer, camera and HUD.

## 7. Next steps for the real game

* Replace procedural shells with authored kits, keeping the spline, zone table and dynamic-site markers as the layout contract.
* Run gameplay-side gravity and decompression forces on the same `gravityAt` / breach data.
* Add audio cues: klaxons per hazard tell, muffled vacuum vs roaring atmosphere.
