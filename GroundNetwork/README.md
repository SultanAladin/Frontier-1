# Ground Network — roads, paving, junctions, cracks, ramps

This is the **road + paving system** you asked for, built as its own module so it
can be dropped into the editor and merged with any other geometry.

It is *not* a screenshot mock. Every number below is produced by the code in
this folder and checked by `tests/validate.js` — 18 contract checks, all passing.

---

## Answering your questions directly

### "Where's the road network?"

`src/core/network.js` — the generator. From one seed it produces:

* a **street lattice**: N–S and E–W axes, jittered per axis but exactly
  intersected, so every crossing is a real node and no road ever overshoots
* **street classes** with real dimensions
  (`arterial 16 m / 4 lane`, `collector 11 m`, `local 7.4 m`, `alley 3.6 m`)
* **runs**: the road segments between nodes, already **trimmed to their junction
  reach**, so a ribbon's end and its junction patch share the same two points
* **blocks**: the land cells between streets, inset by the actual kerb line of
  the widest road that bounds them
* **lots**: each block subdivided into building frontages (927 lots at seed 1337)
* **alleys**: mid-block cuts that *always* end on a real street axis

Current default build (seed 1337): **96 runs / 7.09 km of road / 56 junction
nodes / 42 blocks / 24 alleys / 927 lots**.

Determinism: the same seed plus the same config always produces byte-identical
geometry. `tests/stress.js` builds and validates 24 consecutive seeds and
requires **all 18 checks to pass on every one** — a generator that only works on
its demo seed is not a generator.

### "Where are the intersections?"

`src/core/junction.js`, and they are the centrepiece. Each node is classified and
gets a patch:

| node kind | how the patch is built |
|---|---|
| `cross` (4 arms) | union of the four arm mouths, emitted as a **cell lattice** |
| `tee` (3 arms) | same lattice, one arm missing — a clean L of cells |
| `bend` (2 arms at an angle) | still the mouth union → an L of cells |
| `through` (2 collinear) | two cells, one seam |
| `cul-de-sac` (1 arm) | turning head whose rim **is** the trimmed ribbon end |

**Why the junctions are clean quads, guaranteed:** the patch is a rectilinear
cell grid. `xs`/`ys` are the sorted *unique mouth-corner coordinates* — the exact
same numbers the ribbons use. Any cell of that grid is a 4-vertex quad by
construction, so:

* **100% of junction faces are 4-vertex quads** (621/621 at seed 1337) — G2
* **every ribbon end welds to a seam at 0.0000 m** offset — G3
* **no ribbon overlaps a patch** — G4
* kerb fillets are computed as true tangent arcs: corner → bisector →
  centre at `r / sin(θ/2)` → the two tangent feet on the kerb lines, so the
  radius sits in the corner instead of ballooning across the patch — G9

Every vertex is welded on a 1 mm grid in `src/core/mesh.js`, so the seams the
lattice claims to share really are shared vertices, not coincident duplicates.
That is what makes the patch *merge* with other geometry instead of just
sitting next to it.

### Roads + paving are one system, not two

`src/core/heightfield.js` is a **single analytic height function** sampled by
every surface:

```
pavement   z = +0.18 m   (kerb height)
ramp       z = smoothstep(pavement → road) inside the ramp strip
road       z = −crown·(d/halfWidth)²        (tiny parabolic crown)
ground     z = 0
```

Roads, junction patches, paving, kerbs, ramp cheeks and crack edges all read
this one function. That is why no mesh can hover or sink relative to another —
the classic "paving floats 3 cm over the road at the kerb" bug cannot happen.

### "Roads and paving need to be together"

`src/core/paving.js` lays paving *only* inside the real pavement surface. That
surface is computed in `build.js` → `pavementSurface()`:

```
inset block − alley slots − junction corner-radius zones
```

so paving stops at the alley mouth and wraps around the kerb fillet instead of
sliding under them. Coverage: **99.9% mean, 98.9% worst block** (G15), and
**0 pavers on a carriageway** (G10).

Paving is **unique per block** (G11): the network assigns styles globally with
neighbour exclusion, so two adjacent blocks never share a bond. Available
languages: running, stretcher, stack, herringbone, basketweave, slab, cobble,
setts, grid. Each block also picks its own rotation, unit size (scaled to a
triangle budget) and colour, and every unit is an individual quad with a joint.
**No textures anywhere** — G13 asserts the manifest contains no texture
reference; the read comes from geometry + per-vertex colour.

### "Fractures: not Voronoi, not cell fracture — a line crack running through in different directions"

`src/core/cracks.js`. A crack is an **oriented line** crossing a surface:

1. pick direction + offset (biased to cross the long axis, so it runs *through*),
2. split the polygon into the two half-spaces,
3. keep both halves as separate chunks that **share the crack vertices exactly**
   (watertight seam),
4. recurse at reduced depth for a branching line network,
5. give each crack width, meander, depth and termination behaviour
   (stop at a free edge / stop at another crack / run edge to edge).

With no textures, the crack is read by geometry: a lowered dark strip with real
side walls and a lip. Checks: **all cracks are open polylines** (G7 — a closed
loop would mean a cell/Voronoi ring, which is exactly what we reject), and every
crack records honest termination (G8: 115 edge-to-edge, 48 stopped).

Cracks appear on all three surfaces: road corridors, junction patches, and
paving — 163 total at seed 1337.

### "Alleys — where do they go?"

`carveAlleys()` in `network.js`. An alley spans its block from **the street on
one side to the street on the other**, so its endpoints are *exactly* the two
bounding axes. No measuring, no guessing — **24/24 alleys terminate on a road**
(G6). The alley is then also cut out of the block's pavement surface (G16), so
paving never bridges the alley mouth.

### "Paving needs ramps for vehicles and pedestrians"

`planRamps()` + `meshRamp()`. Ramps are derived, not authored:

* placed on the block's longest frontages, centred with a random offset
* run length derived from the **real drop** (kerb top → road crown), so the
  measured gradient on the mesh matches the stated one
* **vehicle crossings ≤ 1:12, pedestrian dropped kerbs ≤ 1:20** (G12)
* each ramp is a 6-strip quad mesh with per-corner heights, plus cheek walls
  down to the kerb face
* the kerb border is **split** where a ramp interrupts it, so the crossing is a
  genuine gap in the kerb, not a decal

210 ramps at seed 1337 (84 vehicle, 126 pedestrian), and every block has at
least one (G12b).

### "No road markings"

There are none, anywhere. No centre lines, no lane dashes, no crossing paint.
Only asphalt, kerb, paver and crack.

---

## The contract checks

```
npm run validate      # 18/18 pass on the default seed
npm run stress        # 18/18 on 24 different seeds
```

| id | check |
|---|---|
| G1 / G1b | network exists · fully connected |
| G2 | **junctions are clean quads** (100% 4-vertex) |
| G3 | ribbons merge with junction seams (0.0000 m) |
| G4 | no ribbon overlaps a patch |
| G5 | every corridor terminates on a junction |
| G6 | every alley lands on a road |
| G7 | cracks are open lines, not cells |
| G8 | crack termination is recorded and honest |
| G9 | junction corners are radiused (tangent arcs) |
| G10 | paving never spills onto the road |
| G11 | paving is unique per block |
| G12 / G12b | ramps traversable + every block has crossings |
| G13 | **no textures anywhere** |
| G14 | ground bundle is quad-dominant |
| G15 | paving actually covers its block |
| G16 | alleys are cut out of the paving |

---

## Run it

```bash
cd GroundNetwork
npm run build       # proofs + manifest + validation, writes out/
npm run build:json  # also dump the full renderable mesh bundle (large)
npm run serve       # interactive viewer at /viewer/
npm run validate    # contract checks only
npm run stress      # the contract across 24 seeds
```

The viewer (`viewer/index.html`) lets you scrub the seed, change the paving
budget, toggle every layer, pan/zoom, and **click any junction** to inspect its
quad lattice, seam and corner radii live.

`out/` gets PNG + SVG proof sheets:

* `proof-network` — whole city
* `proof-junction` — one junction at 1:1 with the quad lattice exposed
* `proof-paving` — one block: pavers, kerbs, ramps, cracks
* `proof-cracks` — line-crack close-ups
* `proof-corner` — axonometric, proving all-quad and real Z

## Files

```
src/core/
  rng.js           deterministic PRNG (seed -> same city)
  geometry2d.js    plan-view kernel (vectors, polygons, polylines)
  poly2d.js        splitting, clipping, offsetting, cell polygonizer, band cuts
  heightfield.js   the single analytic surface every mesh samples
  network.js       axes -> runs -> nodes -> blocks -> alleys -> lots
  junction.js      quad-lattice junction patches + tangent kerb fillets
  paving.js        per-block paving, kerbs, crossings/ramps
  cracks.js        line cracks (not Voronoi)
  mesh.js          welded indexed quad meshes
  build.js         assembly + pavement surface + carving
tests/validate.js  18 contract checks
view/proof.js      SVG + PNG proof sheets
view/raster.js     dependency-free PNG rasterizer for the proofs
viewer/index.html  interactive viewer
```

## Geometry budget

Default (seed 1337, paving budget 900 units/block):
**88,937 quads / 177,874 triangles** for the whole ground network, of which
**88% are paving units**. Tune with `paving.unitBudget`; 600 → 78k quads,
1600 → 122k quads. Junction and road meshes stay flat regardless of the budget.

## Merging with other geometry

The meshes are plain indexed quads with world-space positions, planar metric UVs
and per-vertex colours — no materials, no textures, no engine assumptions. To
merge with N other ground pieces:

1. drop every part into one `MeshBuilder` (welding is on), or
2. keep bundles separate and rely on the shared seam coordinates, which are
   exact to 1 mm by construction.

Building placement is the next stage and is *not* done here: the network exposes
`graph.blocks[].lots[]` (frontage rectangles with world coords) plus
`heightField.heightAt(p)`, which is everything a placer needs to sit a building
on its lot at the correct kerb height.
