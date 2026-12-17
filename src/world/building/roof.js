// Roof systems: parapet + coping, membrane deck, mechanical penthouse with
// louvers, AC units, vents, water tanks, solar arrays, antenna mast with
// aviation beacon — everything that gets torn off in a blast.

import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, mat, matP } from '../parts.js';
import { hash2 } from '../../core/rng.js';
import { sidesOf } from './util.js';

export function buildRoof(def, B) {
  const { tl, m, th } = B;
  const { F, wAt, dAt } = m;
  const yT = m.ceil(F - 1);
  const w = wAt(F - 1), d = dAt(F - 1);
  const roofIn = 0.84;
  const rndB = B.rnd;

  const deckItems = [], parapetItems = [], pentItems = [], louverItems = [];
  const acItems = [], ventItems = [], tankItems = [], antennaItems = [];
  const solarItems = [], hatchItems = [];

  /* membrane deck */
  deckItems.push({
    m: mat(0, yT + 0.05, 0, w - 0.4, 0.1, d - 0.4),
    stageIn: roofIn - 0.03, soot: 0.6,
  });

  /* parapet walls (each side can be blasted away independently) */
  for (const sd of sidesOf(w, d)) {
    const front = Math.max(0, (sd.nx * B.toGZ.x + sd.nz * B.toGZ.z)) * 0.14;
    const th2 = th.panelBase + 0.12 + rndB.range(-0.08, 0.12) - front;
    parapetItems.push({
      m: mat(sd.px, yT + 0.7, sd.pz, sd.len, 1.2, 0.3, sd.ry),
      stageIn: roofIn, killAt: th2, soot: 0.6,
    });
    parapetItems.push({
      m: mat(sd.px, yT + 1.34, sd.pz, sd.len + 0.1, 0.12, 0.42, sd.ry),
      stageIn: roofIn + 0.01, killAt: th2 + 0.04, soot: 0.5,
      color: { r: 0.55, g: 0.56, b: 0.58 },
    });
  }

  /* mechanical penthouse — offset to a corner */
  const phW = Math.min(w * 0.36, 11), phD = Math.min(d * 0.32, 9), phH = 3.4;
  const phX = (hash2(def.seed, 11) - 0.5) * (w - phW - 4);
  const phZ = (hash2(def.seed, 13) - 0.5) * (d - phD - 4);
  const phTh = th.roofBase + 0.12;
  pentItems.push({
    m: mat(phX, yT + 0.15 + phH / 2, phZ, phW, phH, phD),
    stageIn: roofIn + 0.02, killAt: phTh, soot: 0.55,
    alt: matP(phX, yT + 0.5, phZ, phW * 0.9, phH, phD * 0.9,
      (hash2(def.seed, 17) - 0.5) * 0.5, hash2(def.seed, 19) * 1.2, (hash2(def.seed, 23) - 0.5) * 0.6),
    altAt: phTh, altEnd: Infinity,
  });

  /* louvers screening the penthouse faces */
  const nL = Math.max(6, Math.round(phW / 0.55));
  for (let i = 0; i < nL; i++) {
    const t = (i + 0.5) / nL - 0.5;
    for (const s of [1, -1]) {
      louverItems.push({
        m: mat(phX + t * phW, yT + 1.9, phZ + s * (phD / 2 + 0.08), phW / nL * 0.7, 2.4, 0.1,
          0, 0, 0),
        stageIn: roofIn + 0.04, killAt: phTh, soot: 0.5,
      });
    }
  }

  /* rooftop AC units */
  const nAC = 2 + Math.floor(rndB.float() * 4);
  for (let i = 0; i < nAC; i++) {
    const ax = (hash2(def.seed + 31, i * 7) - 0.5) * (w - phW - 6) + (phX > 0 ? -phW : phW) * 0.6;
    const az = (hash2(def.seed + 37, i * 11) - 0.5) * (d - 6);
    if (Math.abs(ax - phX) < phW / 2 + 2 && Math.abs(az - phZ) < phD / 2 + 2) continue;
    const uw = 1.6 + hash2(def.seed, i) * 1.6;
    const th3 = th.roofBase + hash2(def.seed + 41, i) * 0.2;
    acItems.push({
      m: mat(ax, yT + 0.75, az, uw, 1.3, 1.4),
      stageIn: roofIn + 0.05, killAt: th3, soot: 0.55,
      alt: matP(ax + (hash2(def.seed, i + 9) - 0.5) * 3, yT + 0.35, az + (hash2(def.seed, i + 5) - 0.5) * 3,
        uw, 1.3, 1.4, Math.PI / 2 + (hash2(def.seed, i + 3) - 0.5), hash2(def.seed, i + 1) * 3, 0),
      altAt: th3, altEnd: Infinity,
    });
  }

  /* vents + tank */
  for (let i = 0; i < 3; i++) {
    const vx = (hash2(def.seed + 43, i * 13) - 0.5) * (w - 5);
    const vz = (hash2(def.seed + 47, i * 17) - 0.5) * (d - 5);
    ventItems.push({
      m: mat(vx, yT + 0.7, vz, 0.55, 1.3, 0.55),
      stageIn: roofIn + 0.05, killAt: th.roofBase + 0.2, soot: 0.5,
      alt: matP(vx, yT + 0.3, vz, 0.55, 1.3, 0.55, 1.4, 0, 0),
      altAt: th.roofBase + 0.2, altEnd: Infinity,
    });
  }
  if (rndB.chance(0.45)) {
    const tx = (hash2(def.seed, 51) - 0.5) * (w - 8);
    const tz = (hash2(def.seed, 53) - 0.5) * (d - 8);
    tankItems.push({
      m: mat(tx, yT + 2.4, tz, 3.4, 3.0, 3.4),
      stageIn: roofIn + 0.07, killAt: th.roofBase + 0.08, soot: 0.55,
      alt: matP(tx + 2.5, yT + 0.9, tz, 3.0, 3.4, 3.0, Math.PI / 2, 1, 0),
      altAt: th.roofBase + 0.08, altEnd: Infinity,
    });
    // legs
    for (const [ox, oz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) {
      tankItems.push({
        m: mat(tx + ox, yT + 0.6, tz + oz, 0.2, 1.2, 0.2),
        stageIn: roofIn + 0.07, killAt: th.roofBase + 0.08, soot: 0.5,
      });
    }
  }

  /* access hatch */
  hatchItems.push({
    m: mat(-w * 0.28, yT + 0.4, d * 0.3, 2.2, 0.7, 2.2),
    stageIn: roofIn + 0.03, killAt: th.roofBase + 0.25, soot: 0.5,
  });

  /* antenna mast + beacon (tall buildings only) */
  if (def.floors >= 12) {
    const ax = phX + phW * 0.35, az = phZ - phD * 0.3;
    const mastH = 4 + def.floors * 0.24;
    antennaItems.push({
      m: mat(ax, yT + phH + mastH / 2, az, 0.22, mastH, 0.22),
      stageIn: roofIn + 0.08, killAt: th.roofBase + 0.1, soot: 0.5,
      alt: matP(ax, yT + phH + mastH * 0.4, az, 0.22, mastH, 0.22,
        0.9 + hash2(def.seed, 61) * 0.4, hash2(def.seed, 67) * 3, 0),
      altAt: th.roofBase + 0.1, altEnd: Infinity,
    });
    // crossbars
    for (const hy of [0.3, 0.6, 0.85]) {
      antennaItems.push({
        m: mat(ax, yT + phH + mastH * hy, az, 1.6, 0.1, 0.1),
        stageIn: roofIn + 0.08, killAt: th.roofBase + 0.1, soot: 0.5,
        alt: matP(ax, yT + phH + mastH * hy * 0.8, az, 1.6, 0.1, 0.1, 0.9, 0, 0),
        altAt: th.roofBase + 0.1, altEnd: Infinity,
      });
    }
    B.part('beacon', G.sph, B.matM.beacon, [{
      m: mat(ax, yT + phH + mastH + 0.3, az, 0.34, 0.34, 0.34),
      stageIn: roofIn + 0.09, killAt: th.roofBase + 0.1, soot: 0.2,
      alt: mat(ax, yT + phH + mastH * 0.5, az + 1.5, 0.34, 0.34, 0.34),
      altAt: th.roofBase + 0.1, altEnd: Infinity,
    }], { castShadow: false });
    B.hasBeacon = true;
  }

  /* solar arrays (some buildings) */
  if (def.style === 'slab' && rndB.chance(0.5) || def.style === 'mixed' && rndB.chance(0.3)) {
    const rows = 3;
    for (let r = 0; r < rows; r++) {
      solarItems.push({
        m: mat((r - 1) * (w / 5), yT + 0.75, -d * 0.22, w * 0.16, 1.5, d * 0.3, 0, -0.5, 0),
        stageIn: roofIn + 0.06, killAt: th.roofBase + 0.15, soot: 0.4,
        color: { r: 0.24, g: 0.3, b: 0.45 },
        alt: matP((r - 1) * (w / 5), yT + 0.3, -d * 0.22 + 2, w * 0.16, 1.5, d * 0.3, 1.5, 0, 0),
        altAt: th.roofBase + 0.15, altEnd: Infinity,
      });
    }
  }

  B.part('roofDeck', G.box, B.matM.roofMembrane, deckItems, { castShadow: false });
  B.part('parapet', G.box, B.matM[Spar(def)], parapetItems);
  B.part('penthouse', G.box, B.matM.concreteFin, pentItems);
  B.part('louvers', G.box, B.matM.louver, louverItems);
  B.part('acUnits', G.box, B.matM.hvacUnit, acItems);
  B.part('vents', G.cyl, B.matM.pipeSteel, ventItems);
  B.part('tanks', G.cyl, B.matM.tank, tankItems);
  B.part('hatch', G.box, B.matM.steelDark, hatchItems);
  if (antennaItems.length) B.part('antenna', G.box, B.matM.steelDark, antennaItems);
  if (solarItems.length) B.part('solar', G.box, B.matM.carGlass, solarItems, { castShadow: false });
}

function Spar(def) {
  return def.style === 'mixed' || def.style === 'podium' ? 'stone'
    : def.style === 'slab' ? 'concreteFin' : 'metalPanel';
}
