# Frontier Racing — Apex Circuit

A single-file, self-contained WebGL2 racing game. Open `index.html` in any modern browser
(Chrome, Edge, Firefox, Safari 15+). No build step, no network access, no external assets —
every mesh, shader and sound is generated in the file at load time.

## Controls

| Input | Action |
| --- | --- |
| `W` / `↑` | Throttle |
| `S` / `↓` | Brake |
| `A` `D` / `←` `→` | Steer |
| `Space` | Handbrake |
| `C` | Cycle camera (chase / cockpit / TV) |
| `R` | Recover onto the track |
| `Esc` | Pause |
| `M` | Mute |

The race is 3 laps against 5 AI rivals with per-driver skill, a precomputed corner-speed
profile, braking-window planning, lane-choice overtaking and rubber-banding.

## What is in the file

* **Track** — 1,946 m closed Catmull-Rom circuit, arc-length resampled to 1,621 samples at
  1.2 m spacing, 14.8 m wide, 36.2 m minimum corner radius, 10.1 m of elevation change,
  curvature-driven banking, kerbs, run-off aprons, 720 instanced armco segments, ~520 trees,
  grandstand, start gantry with a working start-light sequence and a checkered line.
* **Car** — superellipse-lofted body with a separate greenhouse, splitter, diffuser, mirrors,
  floor, carbon rear wing, emissive lamps and four independent wheels (tyre, rim with spokes,
  brake disc that glows under braking, caliper).
* **Physics** — 1,215 kg, 505 Nm torque curve, 6-speed gearbox with clutch-slip launch and
  automatic shifting, Pacejka-style slip angles with load transfer, downforce, a friction
  ellipse for combined lateral/longitudinal demand, tyre wear and fuel, fixed 1/180 s sub-steps.
* **Rendering** — WebGL2, custom GLSL ES 3.00: procedural asphalt/kerb/grass shading, GGX
  specular, hemispherical ambient, 2048² sun shadow map, sky with sun disc and animated FBM
  clouds, height fog, filmic tone mapping, double-sided normals.
* **HUD** — position, lap, current/last/best lap, live minimap with sector markers, speed,
  gear, 10-segment shift lights, tyre and fuel bars, three sector chips that colour against
  your best sectors, centre messages, results table, synthesised engine/tyre/wind audio.

## Verification

`verify.cjs` extracts the game script, runs it in a Node VM (no DOM, no GL) and exercises the
real physics/AI/track code:

```
node Experimental/RacingGame/verify.cjs
```

Latest run:

| Measurement | Result |
| --- | --- |
| Track length / samples | 1,946.1 m / 1,621 |
| Minimum corner radius | 36.2 m |
| 0-60 / 0-100 / 0-200 km/h | 2.18 s / 3.74 s / 11.10 s |
| Top speed in 60 s | 261.5 km/h (6th gear) |
| 300-0 km/h braking | 180.9 m / 4.49 s |
| Lateral grip | 1.48 g peak, 1.46 g sustained |
| 240 s race, 6 cars | 0 NaN, 0 % off-track, 0 barrier contacts |
| Best laps | 58.54 s — 61.44 s across the six cars |

The harness also boots the full game object against a stubbed WebGL context and renders
frames through every camera mode, the countdown, results and pause paths to catch runtime
errors in the render/HUD code.

**Not verified automatically:** pixels. The sandbox used to build this had no browser binary,
so shaders were reviewed by hand and the GLSL interface (declared vs. set uniforms, vertex
outputs vs. fragment inputs, brace balance, no legacy GLSL1 keywords) is checked statically.
