// City layout: street grid, blocks, lot assignment, district character,
// ground-zero placement. Pure data — no three.js objects here.

import { Rng, clamp, lerp } from '../core/rng.js';

export const LAYOUT = {
  N: 6,              // blocks per side
  LOT: 104,          // buildable block size (m)
  ROAD: 16,          // asphalt width
  SIDEWALK: 5,       // sidewalk width each side
  get ROW() { return this.ROAD + this.SIDEWALK * 2; },  // 26
  get PITCH() { return this.LOT + this.ROW; },          // 130
};

export const STYLES = ['glass', 'mixed', 'slab', 'podium'];

export function cellCenter(i, N = LAYOUT.N, pitch = LAYOUT.PITCH) {
  return (i - (N - 1) / 2) * pitch;
}

/** Distance-based height falloff factor from city centre (0..1). */
function heightFactor(cx, cz, extent) {
  const d = Math.sqrt(cx * cx + cz * cz) / extent;
  return clamp(1.15 - d * 1.05, 0.12, 1);
}

export function generateLayout(seed) {
  const rng = new Rng(seed);
  const { N, LOT, PITCH } = LAYOUT;
  const extent = (N * PITCH) / 2;

  const cells = [];
  const buildings = [];
  const parks = [];
  const parkings = [];
  const empties = [];
  const constructionSites = [];

  // pick ground zero off-centre so damage reads as a blast sweeping the city
  const gzI = 2 + rng.int(0, 1), gzJ = 2 + rng.int(0, 1);
  const groundZero = { x: cellCenter(gzI), z: cellCenter(gzJ), i: gzI, j: gzJ };

  const styleWeights = [
    { w: 0.34, s: 'glass' },
    { w: 0.3, s: 'mixed' },
    { w: 0.2, s: 'slab' },
    { w: 0.16, s: 'podium' },
  ];

  let id = 0;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const cx = cellCenter(i), cz = cellCenter(j);
      const cell = { i, j, cx, cz, id: `cell-${i}-${j}` };

      const isGZ = i === groundZero.i && j === groundZero.j;
      const hf = heightFactor(cx, cz, extent * 0.86);

      // land use
      let use = 'build';
      const roll = rng.float();
      if (isGZ) use = 'empty'; // ground zero block is vaporised — becomes rubble field
      else if (roll < 0.14) use = 'park';
      else if (roll < 0.21) use = 'parking';
      else if (roll < 0.25) use = 'empty';
      cell.use = use;

      if (use === 'park') { parks.push(cell); cells.push(cell); continue; }
      if (use === 'parking') { parkings.push(cell); cells.push(cell); continue; }
      if (use === 'empty') { empties.push(cell); cells.push(cell); continue; }

      // ---- building parameters ----
      const split = rng.chance(0.24) && LOT > 70;
      const lots = [];
      if (split) {
        const vertical = rng.chance(0.5);
        const gap = rng.range(7, 11);
        const half = (LOT - 14 - gap) / 2;
        if (vertical) {
          lots.push({ w: LOT - 14, d: half, ox: 0, oz: -(half + gap) / 2 });
          lots.push({ w: LOT - 14, d: half, ox: 0, oz: (half + gap) / 2 });
        } else {
          lots.push({ w: half, d: LOT - 14, ox: -(half + gap) / 2, oz: 0 });
          lots.push({ w: half, d: LOT - 14, ox: (half + gap) / 2, oz: 0 });
        }
      } else {
        const inset = rng.range(5, 9);
        lots.push({ w: LOT - inset * 2, d: LOT - inset * 2, ox: 0, oz: 0 });
      }

      for (const lot of lots) {
        // style
        let style = 'glass';
        {
          const boost = hf > 0.6 ? 0.34 : hf > 0.35 ? 0.1 : -0.1;
          const ws = styleWeights.map((sw) =>
            Math.max(0.03, sw.w + (sw.s === 'glass' ? boost : sw.s === 'slab' ? -boost * 0.7 : 0)));
          const total = ws.reduce((a, b) => a + b, 0);
          let r = rng.float() * total;
          style = styleWeights[styleWeights.length - 1].s;
          for (let k = 0; k < ws.length; k++) {
            r -= ws[k];
            if (r <= 0) { style = styleWeights[k].s; break; }
          }
        }

        // floors from district falloff + style
        let target;
        if (style === 'glass') target = lerp(6, 34, hf * hf) * rng.range(0.75, 1.25);
        else if (style === 'mixed') target = lerp(5, 26, hf * hf) * rng.range(0.8, 1.2);
        else if (style === 'podium') target = lerp(4, 18, hf) * rng.range(0.8, 1.2);
        else target = lerp(4, 15, hf) * rng.range(0.8, 1.25);
        const floors = clamp(Math.round(target), 3, 36);

        const floorH = style === 'slab' ? rng.range(3.0, 3.3) : rng.range(3.45, 3.9);
        const lobbyH = style === 'slab' ? rng.range(4.2, 5.0) : rng.range(5.8, 7.4);
        const bay = style === 'slab' ? rng.range(6.0, 7.6) : rng.range(7.0, 9.2);

        // setbacks for towers
        let setbacks = null;
        if (floors >= 14 && rng.chance(0.55)) {
          const steps = rng.chance(0.35) ? 2 : 1;
          setbacks = [];
          for (let s = 0; s < steps; s++) {
            setbacks.push({
              floor: Math.floor(floors * rng.range(0.55, 0.8)) + s * Math.floor(floors * 0.1),
              shrink: rng.range(2.5, 4.5),
            });
          }
          setbacks.sort((a, b) => a.floor - b.floor);
        }

        const b = {
          id: id++,
          cell,
          cx: cx + lot.ox,
          cz: cz + lot.oz,
          w: lot.w,
          d: lot.d,
          style,
          floors,
          floorH,
          lobbyH,
          bay,
          setbacks,
          // construction sequencing: staggered progress offsets
          offset: rng.range(0, 0.13),
          // blast damage modifiers
          gzDist: Math.hypot(cx + lot.ox - groundZero.x, cz + lot.oz - groundZero.z),
          dmgNoise: rng.range(-0.1, 0.1),
          rot: 0, // aligned to grid
          seed: rng.int(1, 1e9),
          name: pickName(rng),
        };
        buildings.push(b);
      }

      cells.push(cell);
    }
  }

  // construction sites: a handful of lots frozen mid-build in "finished" default
  // (they animate via the stage slider instead — offset handles the stagger)

  return {
    seed, N, LOT, PITCH,
    cells, buildings, parks, parkings, empties,
    groundZero,
    extent: (N * PITCH) / 2 + 40,
  };
}

const NAME_A = ['ATLAS', 'MERIDIAN', 'VANTAGE', 'HALCYON', 'NORTHGATE', 'AXIOM', 'CRESTLINE',
  'ORION', 'SUMMIT', 'KESTREL', 'PARAGON', 'VECTOR', 'LUMEN', 'ZENITH', 'HAVEN', 'STRATA'];
const NAME_B = ['TOWER', 'CENTER', 'PLAZA', 'HOUSE', 'PLACE', 'WORKS', 'LOFTS', 'SPIRE', 'COMMONS', 'EXCHANGE'];

function pickName(rng) {
  return `${rng.pick(NAME_A)} ${rng.pick(NAME_B)}`;
}
