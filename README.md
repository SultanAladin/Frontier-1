# FRONTIER // City Forge

**A AAA-quality procedural city generator with a full construction-sequence
simulator and a post-nuclear fallout state.**

Every building is generated floor-by-floor with its real structural anatomy —
piles, pile caps, rebar cages, starter bars, beams, slabs, shear cores, MEP
rough-in — then wrapped in a modern curtain-wall envelope with double-height
lobbies, and finally topped with parapets, mechanical penthouses and antenna
masts. Two independent timelines let you scrub the city back to an excavation
pit or forward into a blasted ruin where the rebar is exposed to the sky.

![status](https://img.shields.io/badge/build-passing-brightgreen)

---

## Quick start

```bash
npm install
npm run dev        # → http://localhost:5173
```

Other scripts:

```bash
npm run build      # production bundle → dist/
npm run smoke      # headless generation test (no GPU needed)
```

---

## ① Construction sequence

Scrub `progress` from 0 → 1 (or press **P** to play the whole sequence):

| Stage | What appears |
|---|---|
| 0.03–0.18 | excavation pit, driven piles, pile caps, rebar mats, grade beams |
| 0.18–0.58 | floor-by-floor rise: rebar cages wait for their pour → formwork pops → columns & slabs land, starter bars stand proud, the shear core climbs, safety netting and a working tower crane ride the top |
| 0.50–0.82 | MEP rough-in (risers, ducts, sprinkler mains, conduit) precedes the curtain wall as it installs bottom-up |
| 0.78–0.94 | lobby fit-out (stone floor, reception, elevators, signage), roof plant, parapets, crane demobilises |
| 1.00 | finished city |

Buildings are staggered with per-lot offsets, so at any frozen stage the
skyline shows different lots at different phases — a real construction city.

## ② Post-nuclear fallout

Scrub `severity` 0 → 1 (or **P** to simulate the blast). Damage radiates from
ground zero with a blast falloff, so the epicentre is skeletal while the
outskirts are merely scorched:

- curtain-wall panes shatter individually (jagged shard texture), spandrel
  panels blow off and expose the structure behind them
- upper slabs collapse — some dropped and tilted, some gone — with bent
  rebar clusters sprouting from every torn edge
- columns snap above the collapse line, leaving rebar stumps
- soot progressively blackens everything; rubble mounds, chunks and flipped,
  burnt cars accumulate at the base of every damaged block
- a crater + radial scorch decal replace the ground-zero lot
- ash falls, smoke plumes drift, the air turns to dust (fog, sky turbidity
  and sun all respond), streetlights topple, trees die, traffic stops

## The city itself

- **Layout** — 6×6 block grid with roads, lane markings, crosswalks, raised
  sidewalks, parks, surface parking and cleared lots; a seeded RNG means the
  same seed always forges the same city (`R` or the panel rolls a new one).
- **Four facade systems** — full glass curtain wall, stone-banded mixed-use,
  precast ribbon with balconies, and podium+tower with vertical fins — with
  setbacks, terraces and glass balustrades on the tall stock.
- **Ground floors** — double-height lobbies visible through the storefront:
  polished stone, reception desk, elevator doors, light coves, planters,
  entrance canopy and an illuminated building-name sign.
- **Roofs** — membrane deck, coping, mechanical penthouse with louvers, AC
  units, vents, water tank, solar arrays, hatch, antenna mast with a blinking
  aviation beacon.
- **Street life** — streetlights, traffic signals, street trees, parked and
  moving traffic (traffic halts once the fallout starts).
- **Night** — per-window emissive lighting with random units on/off, lamp
  heads, lobby coves and signage all come up as the sun sets.

## Rendering

- physically-based materials with fully **procedural textures** (no external
  assets): concrete, stone, metal, asphalt, marble, rubble, earth, glass
  roughness, shattered-pane alpha, foliage, smoke…
- image-based lighting from a live **Sky** (Preetham) via PMREM, driven by a
  time-of-day sun/moon rig
- **ACES tone mapping**, GTAO ambient occlusion, bloom, SMAA, soft shadows
  with a camera-following 4 K cascade proxy, exponential distance fog that
  turns to dust under fallout
- everything is instanced per element with per-item lifecycle windows, so
  hidden elements cost nothing; interior detail has distance LOD and empty
  sets skip draws entirely

## Controls

| Input | Action |
|---|---|
| drag / scroll | orbit · zoom |
| `1` `2` `3` | finished · construction · fallout presets |
| `P` | play / pause the active timeline |
| `↑ ↓` | scrub construction stage |
| `← →` | scrub fallout severity |
| `F` | rebar x-ray (fades the envelope, reveals structure near the camera) |
| `C` | cycle camera presets (hero, overview, street, lobby, rooftop, ground zero) |
| `R` | forge a new city |
| `H` | toggle HUD |

The lil-gui panel (top-right, press the title) exposes every parameter
including seeds, quality tiers and post-processing.

## Architecture

```
src/
  main.js              boot, frame loop, input, modes, x-ray
  state.js             app state + events
  core/                renderer + post stack, sky/sun/IBL, camera rig
  ui/                  HUD + lil-gui panel
  world/
    rng.js             seeded PRNG & helpers
    textures.js        procedural canvas texture library
    materials.js       shared PBR material set
    layout.js          blocks, lots, districts, ground zero
    parts.js           ★ instanced lifecycle engine (stage / damage windows)
    city/              ground & roads, street props, debris & atmosphere
    building/
      rebar.js         cages, starter bars, mats, bent clusters
      structure.js     foundations → cores, sequenced
      facade.js        curtain walls, storefronts, canopies, terraces
      interior.js      lobby fit-out + signage
      roof.js          parapets, plant, antennas
      mep.js           pipes, ducts, conduit, sprinklers
      index.js         assembly, timelines, crane & hoist
```

The core idea is `parts.js`: every element is an instance with a
**construction window** (`stageIn/stageOut`) and a **damage window**
(`killAt`, `altAt/altEnd` + optional alternate transform). Two scalars —
global progress and global fallout — drive the entire city, per building
offsets included.

## Verification

`npm run smoke` builds three complete cities headlessly (Node + napi canvas),
sweeps both timelines, checks cage/crane/shattered-pane counts and scans every
matrix and vertex for NaN — no GPU required.
