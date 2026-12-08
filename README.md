# Frontier — Level 04 · *The Draining*

![The Dry Landing](docs/level-hero.jpg)

A playable frontier level built with three.js, rendered entirely procedurally
(no external assets, no textures, no models).

> The sea was lifted. For three hundred metres its underside hangs eighteen
> metres over an exposed reef floor, and everything that lived there carries on
> regardless: coral still breathing, kelp still reaching for a surface that
> moved up out of sight, sharks still circling water that is no longer there.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
```

## The idea

Water is normally *below* air. In this level it is **above**: the ocean has been
peeled up and holds its shape as a mirror-flat ceiling, while the reef floor
below is dry air. The inhabitants have not noticed. The visual problem is
therefore "how does light get in, and what does the boundary look like from
underneath" — which drives almost every shader in the project.

Everything is chosen to answer that:

| Cue | Where it lives |
| --- | --- |
| Snell's window (bright refracted disc under the sun) | `src/gfx/sky.js` |
| Total internal reflection (dark mirror outside the window) | `src/gfx/sky.js` |
| Wave-lens caustic web, distance-faded so it never aliases | `src/gfx/caustics.js` |
| Caustics **projected down** onto reef and creatures | `caustics.js` reused by `floor.js`, `organic.js`, `creatures.js` |
| God rays / light shafts with dust and motes | `src/gfx/godrays.js` |
| Marine snow (particulate in the air gap) | `src/gfx/godrays.js` |
| HDR → bloom → ACES → grade → FXAA | `src/gfx/post.js` |

## Layout

```
┌──────────────────────────────────────────────┐  ceiling y = +18.6
│  kelp cathedral          eel hollow          │
│      ╭────────╮  breathing coral / whale     │
│  shelf ╲    ╱ ╲      bone walkway            │
│         ╲  ╱   ╲                             │
│  trench  ╳      grey passage                 │
│        ╱  ╲   spawn terrace                  │
└──────────────────────────────────────────────┘
```

Eight points of interest, each with its own set piece and authored text:
the Dry Landing, the Crossroads, the Breathing Coral, the Kelp Cathedral,
the Eel Hollow, the Leviathan Fall (a 22 m whale skeleton), the Western Shelf
and the Grey Passage.

## Marine life

* **Fish boids** — six schools, ~1 300 instanced fish across four species.
  Each school has a drifting anchor and per-fish orbits; the bodies are
  animated with a travelling wave in the vertex shader, so a whole school is
  one draw call and no CPU skinning.
* **Sharks** — five, on wide banked patrol ellipses with body undulation.
* **Whales** — three, two in the sea above the waterline and one ghosting
  through the air gap beneath it.
* **Manta rays**, **electric eels** (with procedural arc discharge),
  **jellyfish**, **giant kelp**, **seagrass**, **anemones**, **tube sponges**,
  **table / brain / staghorn coral**, **rubble and boulders**.

## Controls

`WASD` walk · `Shift` run · `Space` leap · drag to look ·
`E` examine the nearest landmark · `C` walk ⇄ orbit · `V` survey ·
`Q` quality (Low / Medium / High / Ultra, rebuilds the reef) ·
`H` controls.

## Notes on the implementation

* No textures. Every surface is procedural: height field, strata, ripple,
  gravel, shell hash and coral pigment are all generated in GLSL or baked from
  noise at load time.
* The floor's height is sampled on the CPU for a 1024² height texture, which
  the GPU then uses for collision-consistent caustics, contact shadows and
  god-ray termination.
* Custom `ShaderMaterial`s write **linear HDR**; the post chain does bloom,
  tone-mapping, colour grading, chromatic aberration, vignette, grain and FXAA
  in one pass.
* Quality tiers thin the instance lists spatially (stratified stride), so the
  composition is identical at every setting — only density changes.
