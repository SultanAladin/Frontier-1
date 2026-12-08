import { fbm2, ridge2, noise2, smoothstep, clamp, lerp, worley2 } from '../lib/noise.js';

// ---------------------------------------------------------------------------
// THE DRAINING — a 300m stretch of reef floor left open to the air when the
// sea was lifted. Layout (plan view, +Z points "up-lagoon", camera starts at
// the south end looking north):
//
//            WATERLINE  y = 18   (the sea hangs overhead, upside-down)
//   ▲  y
//   │        ┌────────────────────────────────────────────┐  z = +95
//   │        │   kelp cathedral        ·  the eel stack   │
//   │        │        ╭──────────╮ the breathing coral    │
//   │        │  the shelf ╲      ╱  terrace               │
//   │        │            ╲    ╱                        │
//   │        │  trench     ╲  ╱   the bone walkway        │
//   │        │  (west)      ╳                             │
//   │        │           ╱   ╲   spawn terrace           │
//   │        └────────────────────────────────────────────┘  z = -100
// ---------------------------------------------------------------------------

export const WATERLINE = 18.6;          // y of the underside of the sea
export const BOUNDS = { minX: -150, maxX: 150, minZ: -108, maxZ: 105 };

// Walkable route, gently S-curved, from the spawn terrace to the far terrace.
export const PATH = [
  { x: -2, z: -92, r: 15 },
  { x: 4, z: -70, r: 12 },
  { x: 12, z: -48, r: 11 },
  { x: 9, z: -26, r: 10 },
  { x: -4, z: -6, r: 10 },
  { x: -12, z: 16, r: 10 },
  { x: -7, z: 38, r: 11 },
  { x: 6, z: 58, r: 12 },
  { x: 14, z: 78, r: 16 },
];

// Flat pads: spawn terrace, the crossroads, the far terrace, the pits.
export const PADS = [
  { x: -2, z: -92, r: 20, y: -0.8, blend: 16 },
  { x: -3, z: -6, r: 13, y: 0.4, blend: 14 },
  { x: 14, z: 78, r: 22, y: 2.2, blend: 18 },
  { x: -46, z: 26, r: 11, y: -5.0, blend: 12 },   // cold-seep sink
  { x: 44, z: -18, r: 13, y: -4.2, blend: 12 },   // eel hollow
  { x: 62, z: 52, r: 12, y: 3.6, blend: 14 },     // marrow pool
];

function distToSegment2D(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az;
  const wx = px - ax, wz = pz - az;
  const t = clamp((wx * vx + wz * vz) / (vx * vx + vz * vz + 1e-6), 0, 1);
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

// Signed distance-ish to the walkable trail (0 on the trail, grows outward).
export function pathDistance(x, z) {
  let best = 1e9;
  for (let i = 0; i < PATH.length - 1; i++) {
    const a = PATH[i], b = PATH[i + 1];
    const mid = (a.r + b.r) * 0.5;
    const d = distToSegment2D(x, z, a.x, a.z, b.x, b.z) - mid;
    if (d < best) best = d;
  }
  return best;
}

// Terrace a height function into reef ledges. The reference art is built from
// stacked plateaus with hard lips and rubble slopes between them — that reads
// far more like living reef than smooth noise.
function terrace(h, step, sharp) {
  const k = h / step;
  const fl = Math.floor(k);
  const fr = k - fl;
  // smooth but biased blend: flat shelves, quick risers
  const s = Math.pow(fr, sharp);
  return (fl + s) * step;
}

// Broad landform: reef shoulders left and right, a trench to the west, gentle
// ridges. Returns the *natural* height before the trail and pads are carved.
function landform(x, z) {
  // Shelf shouldering: high reef banks at the map edges (like the images where
  // reef walls climb out of frame), sinking toward the trail.
  const bankW = smoothstep(30, 118, Math.abs(x)) * 15.5;
  // The western trench
  const trenchAxis = -1 * (x + 66) - (x + 66) * (x + 66) * 0.004;
  const trench = smoothstep(18, 2, Math.abs(x + 66)) * smoothstep(105, 55, Math.abs(z - 4)) * -11.0;
  // Reef mounds
  const mounds = (ridge2(x * 0.011, z * 0.011, 4, 11) - 0.42) * 11.0;
  // Big reef buttresses: broad, blocky masses. Gives silhouettes to the level.
  const buttress = (ridge2(x * 0.0045 + 13.0, z * 0.0045 - 7.0, 3, 211) - 0.5) * 26.0;
  const detail = (fbm2(x * 0.042, z * 0.042, 4, 23) - 0.5) * 3.1;
  // Mid-scale crags: 2-8 m lumps that catch caustics and break the horizon.
  const crag = (fbm2(x * 0.155 + 7.0, z * 0.155 - 3.0, 3, 313) - 0.5) * 2.4;
  const cragFine = (fbm2(x * 0.42 - 11.0, z * 0.42 + 5.0, 3, 317) - 0.5) * 0.75;
  // The sand between colonies is never smooth — it is rubble mounds, ripple
  // fields and silt fans. This is what makes it read as a natural seabed.
  const rubbleMound = (fbm2(x * 0.55 + 5.0, z * 0.55 - 8.0, 4, 511) - 0.5) * 0.95;
  // Gully network: spur-and-groove channels run across a reef flat, and they
  // are the single most recognisable seabed structure from the air.
  const gul = worley2(x * 0.055 + 2.0, z * 0.055 - 6.0, 733);
  const gully = smoothstep(0.30, 0.02, gul.f2 - gul.f1) * -1.55 *
    smoothstep(0.35, 0.75, noise2(x * 0.018, z * 0.018, 29));
  const pebble = (fbm2(x * 1.9, z * 1.9, 3, 401) - 0.5) * 0.13;
  const micro = (fbm2(x * 0.24, z * 0.24, 3, 71) - 0.5) * 0.45;
  // Sand ripples (2cm-scale wavelets) — only meaningful up close.
  const ripple = Math.sin(x * 1.7 + fbm2(x * 0.1, z * 0.1, 2, 5) * 9.0) * 0.045;
  // The lagoon floor falls gently toward the water's "up" direction.
  const tilt = z * 0.028 + x * 0.006;
  let h = bankW + trench + buttress + mounds + detail + crag + cragFine + rubbleMound + gully + pebble + micro + ripple + tilt - 6.6 + trenchAxis * 0.0;

  // Where the reef is steep (shoulders + buttresses) it steps into ledges.
  const terraceMask = smoothstep(0.35, 0.72, fbm2(x * 0.017 + 3.0, z * 0.017 - 9.0, 3, 307));
  const step = 1.55 + noise2(x * 0.02, z * 0.02, 17) * 1.1;
  const terraced = terrace(h, step, 2.6);
  h = lerp(h, terraced, terraceMask * 0.85);

  return h;
}

export function floorHeight(x, z) {
  let h = landform(x, z);

  // Carve the trail into a believable walkable ribbon (not a flat road).
  const pd = pathDistance(x, z);
  const carve = smoothstep(2.2, -9.0, pd);
  const pathBase = 0.15 + Math.sin(z * 0.055) * 1.15 + noise2(x * 0.09, z * 0.09, 3) * 1.25;
  h = lerp(h, pathBase, carve * 0.78);

  // Pads (terraces + the pits) punch through the trail.
  for (const p of PADS) {
    const d = Math.hypot(x - p.x, z - p.z);
    const k = smoothstep(p.r + p.blend, p.r * 0.62, d);
    const padH = p.y + (fbm2(x * 0.16, z * 0.16, 2, 41) - 0.5) * 0.5;
    h = lerp(h, padH, k * 0.94);
  }

  // The outer rim climbs — a reef wall that keeps the eye inside the level.
  const rx = smoothstep(126, 168, Math.abs(x));
  const rz = smoothstep(96, 128, Math.abs(z));
  h += (rx + rz) * 20.0;

  return h;
}

// Slope (0 flat .. 1 verticalish) via finite differences.
export function floorSlope(x, z, e = 1.2) {
  const hx = floorHeight(x + e, z) - floorHeight(x - e, z);
  const hz = floorHeight(x, z + e) - floorHeight(x, z - e);
  return Math.hypot(hx, hz) / (2 * e);
}

export function floorNormal(x, z, e = 1.0) {
  const hx = floorHeight(x + e, z) - floorHeight(x - e, z);
  const hz = floorHeight(x, z + e) - floorHeight(x, z - e);
  const n = [(-hx) / (2 * e), 1, (-hz) / (2 * e)];
  const l = Math.hypot(n[0], n[1], n[2]);
  return [n[0] / l, n[1] / l, n[2] / l];
}

// --- Material classification (shared with the shader's macro variation) -----
export const MAT = { SAND: 0, REEF: 1, GRAVEL: 2, MUD: 3 };

// Returns 0..1 sand-ness; the shader does its own per-pixel breakup on top.
export function sandMask(x, z) {
  const slope = floorSlope(x, z, 1.6);
  const patch = fbm2(x * 0.035, z * 0.035, 3, 97);
  const pd = pathDistance(x, z);
  let s = smoothstep(0.55, 0.2, slope);
  s = lerp(s, 1.0, smoothstep(0.45, 0.72, patch) * 0.6);
  s = lerp(s, 1.0, smoothstep(-2.0, -10.0, pd) * 0.55); // trail is swept sand
  return clamp(s, 0, 1);
}

// Where the coral colony density is high (used to scatter colonies).
export function colonyDensity(x, z) {
  const slope = floorSlope(x, z, 2.0);
  const g = reefGarden(x, z);
  const n = fbm2(x * 0.026 + 40, z * 0.026 - 12, 4, 131);
  let d = g * (0.55 + n * 0.85);
  d *= smoothstep(1.05, 0.30, slope);
  return clamp(d, 0, 1);
}

// Broad "reef garden" field: where colonies clump. Big, slow patches with
// hard edges so the level alternates between coral gardens and open sand.
export function reefGarden(x, z) {
  const big = fbm2(x * 0.0135 + 8.0, z * 0.0135 - 4.0, 3, 601);
  const med = fbm2(x * 0.045 - 21.0, z * 0.045 + 13.0, 3, 613);
  let g = smoothstep(0.36, 0.68, big * 0.72 + med * 0.42);
  // edges of the map are reef wall, not sand
  g = Math.max(g, smoothstep(58, 108, Math.abs(x)) * 0.85);
  g = Math.max(g, smoothstep(0.45, 0.9, floorSlope(x, z, 2.5)) * 0.75);
  // keep the trail clear
  const pd = pathDistance(x, z);
  g *= smoothstep(1.0, 7.5, pd);
  return clamp(g, 0, 1);
}

// Is this spot free enough of the trail to place a big landmark?
export function offPath(x, z, margin = 6) {
  return pathDistance(x, z) > margin;
}

export const POIS = [
  {
    id: 'spawn',
    x: -2, z: -92,
    eyebrow: 'Terrace 01 · arrival',
    title: 'The Dry Landing',
    body: 'The tide went out and never came back. You stand on a terrace of swept sand, shell grit and bleached sponge, where ten thousand years of sediment have dried into pale sheets. Ahead, the reef opens up.',
    meta: 'sea ceiling 19 m overhead · air pressure 2.1 atm',
  },
  {
    id: 'crossroads',
    x: -3, z: -6,
    eyebrow: 'Junction · the marrow walk',
    title: 'The Crossroads',
    body: 'Three routes braid together here: west into the cold-seep sink, north toward the kelp cathedral, east onto the eel hollow. The floor is packed with crushed coral — a deep-time beach, now air.',
    meta: 'three routes · the current still runs in the rocks',
  },
  {
    id: 'coral',
    x: 14, z: 58,
    eyebrow: 'Colony · breathing',
    title: 'The Breathing Coral',
    body: 'A cathedral of table coral and staghorn, grown to the size of houses. The water above pulses light through it, so the whole colony seems to inhale and exhale on a nine-second cycle.',
    meta: 'nine-second pulse · bioluminescent fringe',
  },
  {
    id: 'kelp',
    x: -58, z: 62,
    eyebrow: 'Forest · the cathedral',
    title: 'The Kelp Cathedral',
    body: 'Giant kelp, forty metres tall, rooted to bedrock and still reaching for a surface that has moved up out of sight. Their fronds stream in an air current that remembers being a current.',
    meta: 'macrocystis · 38–44 m · canopy in the sea',
  },
  {
    id: 'eels',
    x: 44, z: -18,
    eyebrow: 'Hollow · electric',
    title: 'The Eel Hollow',
    body: 'A pit lined with basalt boulders. Something down there is charged: sparks crawl across the stones on a slow rhythm, and the air tastes of metal and salt.',
    meta: 'electrophorus colony · 600 V discharge',
  },
  {
    id: 'whale',
    x: 6, z: 90,
    eyebrow: 'Skeleton · leviathan',
    title: 'The Leviathan Fall',
    body: 'A whale died above this place and fell through twenty metres of sea. Its ribs still stand in the sand like the nave of a nave-shaped church, colonised by anemones that have never known open water.',
    meta: 'balaenoptera · 22 m · fall age 140 yr',
  },
  {
    id: 'shelf',
    x: -104, z: -34,
    eyebrow: 'Edge · the wall',
    title: 'The Western Shelf',
    body: 'Reef wall, forty metres of it, terraced like a staircase. Every ledge tells a different sea level; every one is now a garden of dried coralline algae and glass sponges.',
    meta: 'terraces 6 · fossil shoreline',
  },
  {
    id: 'sharks',
    x: 96, z: 4,
    eyebrow: 'Passage · apex',
    title: 'The Grey Passage',
    body: 'Sharks drift the corridor between the eastern wall and the open floor. They do not need the sea to circle — only the shape of it, remembered.',
    meta: 'carcharhinus · 4.2 m · circling',
  },
];

export function nearestPoi(x, z, radius = 8) {
  let best = null, bd = radius;
  for (const p of POIS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
