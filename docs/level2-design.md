# LEVEL 2 — "LEVIATHAN-9 DESCENT" · Design & Build Document

Frontier / Level 2 — a racing & navigation course through a collapsing megaship,
delivered as a self-contained **HTML/WebGPU** demo.

Status: **implemented & validated headlessly** (sim smoke test, bundle check,
naga WGSL validation — see §9). Rendering itself has not been verified on a GPU
in this environment (no browser binary in the sandbox); the page shows a clear
fatal-error overlay if anything fails at runtime.

---

## 1. Concept

The player races/navigates **from one side of the ship to the other** — aft
hangar (s ≈ 70 m) to fore deck (s ≈ 2360 m) — while the Megaship **Leviathan-9**
falls through Earth's atmosphere on a 248-second looping timeline. The course is
not a diorama: six AI "ghost pilots" race it continuously, and the human is a
camera (Unreal-style WASD fly cam) that can spectate the race or fly the wreck
freely.

Requirement traceability (user-stated → implementation):

| Requirement | Implementation |
|---|---|
| Ship collapsing, explosions, debris | `sim.js` breach/decompression events, fires, hull-plate release, explosion flashes + shockwave rings + smoke (`ParticlePool`), exterior debris field (130 bodies) |
| Falling through atmosphere **and** segments in space | `level.js` `PHASES` timeline: ORBITAL STANDBY → ENTRY INTERFACE → ATMOSPHERIC ENTRY → MAX-Q/STRUCT FAILURE → FLAT SPIN (G-free) → STABILIZED DESCENT, looping every 248 s; atmospheric front sweeps aft through the hull (`atmoFront`) so segments decompress progressively |
| Air pressure & gravity simulated in space | per-zone `pressure`/`gravity` in `ZONES`; `sim.pressureAt(s)`, `gravityAtPos(pos)`; gravity vector blends keel-down with world-down as the ship tumbles (`gDirRaw`); particle gravity per-pool |
| Ship turning/rolling 90°, ~40° tilt | `stepAttitude`: roll ramps 5°→15°→40° by phase, full flat-spin (13.5°/s) in phase 4, structural wobble (`yawW/pitchW`), all folded into `shipRoot` |
| Some parts still functional | power/emergency uniform drives emissive flicker in `meshFS`; lights, airlocks, bulkheads keep cycling through failures |
| Corridors opening/closing | `AIRLOCKS` (proximity state machine), `BULKHEADS` (scheduled emergency closes), `HATCHES` |
| Parts detach & reattach; sections swing | `SECTIONS` (6): pendulum swing → detach → free-flop (tumble + drift) → reattach, states `attached/swinging/detached/reattaching`, per-section model matrices |
| Cargo moves around | zero-g crates adrift in decompressed zones (99 cargo spots), pushed by decompression flow & impacts |
| Race one side → other | `START_S=70` → `FINISH_S=2360`, 6 AI racers with skill/speed profiles, knock-backs, hold-at-closed-door waits, finishes; standings HUD |
| Airlocks open near player, close when left | `stepLocks`: chamber occupancy + nearest-obstruction blocking (doors strictly ahead never trap racers inside a chamber) |
| Glass windows: Earth or space by phase | dedicated glass mesh + `glassFS` (fresnel tint, reentry glow, emergency red); `SKY_FS` starfield fades out inside atmosphere, `EARTH_FS` procedural Earth (ocean/land/clouds/night lights/day terminator) placed by world-space `earthCenter(t)` |
| Space debris/asteroids strike ship & cargo | exterior debris + `strikes` (plasma streak projectiles) aimed at hull/cargo, impact explosions + shake |
| Sci-fi space-tunnel aesthetic | octagonal corridor profiles per zone, emissive strip lighting, fog per zone, bloom + ACES-ish tonemap composite |
| HTML/WebGPU demo | `level2/index.html` — single self-contained file, no network |
| User does not drive; AI drives | follow-cam spectates the leader by default (`F` toggles, any WASD input disengages) |
| Unreal-like WASD fly camera | `renderer.js` `FlyCamera`: pointer-lock mouse look, WASD relative to look, Space/C vertical, Shift boost, wheel speed, R reset, impact shake |

---

## 2. Repository layout

```
level2/
  index.html            ← GENERATED, self-contained demo (serve this)
  src/
    mathx.js            pure math: vec3/mat4 (column-major, WGSL-compatible)/quat/rng
    level.js            level data: path frames, zones, timeline, airlocks, sections, Earth
    builder.js          procedural geometry (static hull, glass, sections, fixtures, primitives)
    sim.js              deterministic simulation (attitude, locks, breaches, racers, particles…)
    shaders.js          WGSL sources (14 modules, naga-validated)
    gpucore.js          WebGPU renderer (pipelines, bind groups, MSAA, bloom chain)
    renderer.js         FlyCamera (WASD + pointer lock + spectate-follow)
    main.js             boot, input, fixed-step loop, HUD
  tools/
    bundle.mjs          src/*.js → index.html (single inline classic script)
    bundle-check.mjs    runs the bundle in Node with stubbed DOM (error-path check)
    wgsl-check.mjs      validates every shader module with naga (WASI)
test/
  smoke.mjs             headless regression: builds level, simulates 5 minutes
docs/
  level2-design.md      this document
```

Build/verify pipeline (no dependencies beyond Node ≥ 20):

```
node test/smoke.mjs                      # sim regression gate
node level2/tools/bundle.mjs             # regenerate index.html
node level2/tools/bundle-check.mjs       # bundle evaluates, boot error path works
node level2/tools/wgsl-check.mjs <naga-wasi-cli bin>   # WGSL validation (optional tool)
```

Serve: `python3 -m http.server 8000 --bind 0.0.0.0 -d level2` → open
`http://localhost:8000/`. The page is fully inline (no CDN/module fetches) so it
works inside sandboxed, opaque-origin iframes.

---

## 3. Level geometry

- **Path**: 12 Catmull-Rom control points along ship-local +Z, ≈2460 m total;
  arc-length resampled every DS = 4 m into frames `{p, t, r, u, s}` with
  `r × u = t` (right-handed, ship-local).
- **Corridor**: octagonal profile per zone blended by `profileAt(s)`
  (3-tap smooth), base tunnel `hw 3.6, floor −2.5, ceil +2.9`.
- **Zones**:
  | id | name | s-range | character |
  |---|---|---|---|
  | A | AFT HANGAR BAY | 0–260 | decompressed, cargo adrift, wide profile 2.7× |
  | B | SPINE TUNNELS | 260–1040 | standard corridor, windows left |
  | C | JUNCTION RING | 1040–1300 | crossings, bulkhead maze |
  | D | DESCENT SHAFT | 1300–1940 | vertical-ish drop, fire bays |
  | E | FORE DECK | 1940–2460 | cockpit approach, finish |
- **Fixtures** (baked into static mesh or dynamic instances): door frames +
  sliding panels for airlocks, hatches, bulkheads, breach patches (inner/outer),
  26 free hull plates, 99 cargo spots, 6 section spots.
- **Sections**: 6 hull segments excluded from the static mesh, built as their
  own meshes and transformed by per-section matrices (swing pendulum → detach →
  tumble/drift → reattach).

## 4. Timeline & environment (248 s loop)

Phases: `ORBITAL STANDBY (0–32) → ENTRY INTERFACE (32–58) → ATMOSPHERIC ENTRY
(58–98) → MAX-Q / STRUCT FAILURE (98–160) → FLAT SPIN, G-FREE (160–214) →
STABILIZED DESCENT (214–248)`. Each phase drives roll rate, gravity, altitude,
velocity readout and reentry glow. `atmoFront(t)` sweeps the atmosphere aft
through the ship (s 2460 → 520 during entry): zones behind the front get
gravity, fire, plasma; zones ahead stay vacuum/zero-g — so the *same* corridor
is decompressed space a moment and a burning atmosphere the next.

World space: procedural Earth (radius 7200) whose center streams past with
`earthCenter(t)`; star field + nebula + sun in `SKY_FS`; exterior debris,
plasma streaks and asteroid strikes live in world space; interior particles
live in ship space (rendered under `shipRoot`).

## 5. Simulation systems (`sim.js`, deterministic, seeded `mulberry32`)

- **Attitude**: roll/bank targets per phase, flat-spin in phase 4, wobble,
  `shipRoot = Rz(roll)·Ry(yawW)·Rx(pitchW)`; gravity direction blends keel-down
  and world-down by phase ("tilt" 0.22 → 1.0 in spin).
- **Airlocks**: 3-door sequence (outer/chamber/inner); open when a racer or the
  camera is near, occupancy confined to the chamber, closed doors strictly ahead
  block approach (no deadlock — verified by smoke test).
- **Hatches/bulkheads**: scheduled opens/closes, emergency bulkhead events.
- **Breaches**: scheduled hull breaches → decompression vent (particles pushed
  along outward normal), autoseal after a while, hull integrity drops, shake.
- **Sections**: pendulum swing → detach (tumble + drift) → reattach; all six
  states exercised in the smoke test.
- **Cargo**: crates in zero-g drift, knocked by vent flow and debris impacts.
- **Exterior**: debris field, asteroid strikes with plasma streaks, hull plates
  tearing free, fires in fire bays, explosion flashes.
- **Racers**: 6 ghost pilots (VYPER, NULL-9, GHOSTLINE, ASHFALL, KOBOLD,
  MERCY-7) with base speed/skill; states `grid/race/wait/knocked/finished`;
  they hold at closed doors, get knocked by debris/breaches, reset heat and
  re-launch; finishes recorded with times.
- **Pools**: `InstPool` (24 floats/instance: mat4 + albedo + emissive/blink)
  and `ParticlePool` (16 floats/instance: posSize/col/vel/par; modes
  glow/smoke/ring/streak; additive & alpha splits) with hard caps.
- **Lights**: candidate list scored by intensity/distance, capped at 24 per
  frame in the renderer.

## 6. Rendering (`gpucore.js`, `shaders.js`)

- **Pipelines**: sky (fullscreen triangle, procedural stars/nebula/sun/
  reentry glow), Earth (unit sphere × radius), opaque instanced mesh, glass
  (fresnel blend), particles (additive + alpha), bloom (bright → half-res
  blur H/V → quarter-res blur H/V), composite (ACES-ish tonemap, bloom,
  vignette, grain, gamma).
- **Vertex model**: pipelines declare `vertex.buffers[]` explicitly (mesh:
  pos/nrm/alb/emis at locations 0–3; instance: mat4+alb+emis at 4–9), bound
  per draw with `setVertexBuffer`/`setIndexBuffer` — the shipped WebGPU model
  (no `vertex`-type bind group entries, which are not supported).
- **Bind groups**: group 0 = `Global` uniform (1200 B: cameras, time/power,
  fog, sun, Earth, gravity, ambient, roll, screen, 24 lights); group 1 =
  per-draw `DrawUB`/`PartUB` (model + tint/params, 80 B); post passes use
  `FxUB` (48 B) + texture bindings.
- **MSAA**: 4× when supported; resolved via render-pass `resolveTarget` into
  the single-sample scene target (never `copyTextureToTexture` from a
  multisampled texture).
- **Draw order**: sky → Earth → static hull → sections → ship-space dynamics →
  world-space dynamics (plates/debris) → glass → smoke (alpha) → glow
  (additive) → bloom → composite.
- **Dynamic content**: ship-space boxes/cylinders under `shipRoot`, world-space
  boxes/cylinders under identity; unit primitives span ±1 so instance scale =
  half-extent.

## 7. Camera & HUD (`renderer.js`, `main.js`, inline CSS)

- **FlyCamera**: lives in the path frame (s, lat, up) with free yaw/pitch;
  WASD moves relative to look direction projected on the frame; clamped to
  corridor bounds; ship attitude applied on top (the view rolls with the hull);
  deterministic impact shake from `sim.shakeAmp`.
- **Spectate-follow (default)**: trails the leading ghost pilot 11 m back; any
  movement key disengages; `F` re-engages; `R` resets.
- **HUD**: telemetry (mode/speed/pos/zone/phase/clock/alt/vel/hull/pressure/
  gravity/roll/fps), live ghost-pilot standings, ship event feed, course
  progress bar, control hints; start overlay + pause-on-unlock + fatal overlay.
- **Loop**: rAF, fixed 1/60 sim steps (max 6/frame), camera updated per frame,
  `sim.camS`/`sim.camWorld` fed from the camera for zone/pressure/particle-gravity
  queries; 45 pre-warm steps so the first visible frame already has traffic.

## 8. Performance notes

- Static level ≈ 210 k vertices in one indexed draw; sections ≈ 6 draws;
  dynamics are 4 instanced draws; particles 4 draws; post ≈ 7 fullscreen draws.
- Instance/particle buffers are dynamic (`COPY_DST`) and rewritten per frame;
  uniform packs are pre-allocated scratch `Float32Array`s (no per-frame GC
  pressure in the hot path).
- DPR capped at 1.75; bloom at half/quarter res.

## 9. Validation status

| Check | Result |
|---|---|
| `node test/smoke.mjs` — build + 5 min sim @ dt 1/30 (9000 steps) | **PASS** — all racer/section states exercised, 316 finishes, 16 breaches, 38 explosions, pools within caps, everything finite |
| `node level2/tools/bundle-check.mjs` — bundle evaluates in Node with stubbed DOM | **PASS** — level builds, sim constructs, boot reaches the friendly "WebGPU unavailable" fatal path |
| `node level2/tools/wgsl-check.mjs` (naga WASI) — all 14 shader modules | **PASS** (after fixing missing `FxUB` declarations in post shaders and a `clamp(vec3, scalar, scalar)` type error) |
| GPU render verification | **not possible in sandbox** (no browser binary). Mitigations: `getCompilationInfo()` diagnostics on pipeline failure, per-frame `pushErrorScope`/`popErrorScope` surfacing validation errors into the fatal overlay |

## 10. Known limitations / next steps

- No audio (out of scope for this pass).
- WGSL validated by naga, but binding-layout match between JS packing and WGSL
  structs is by construction/manual audit — a first real-GPU run should be
  watched via the overlay/console for validation errors.
- The 248 s timeline loops; racer heat resets on loop, so the race is endless.
- Potential future work: LOD/occlusion for the static mesh, real physics for
  detached sections vs. corridor debris, gamepad support, mobile touch controls.