// Structural essentials: excavation/foundations, piles, pile caps, grade
// beams, rebar mats, columns with rebar cages + starter bars, beams, slabs,
// shear core with wall reinforcement, formwork — sequenced for construction
// simulation and exposed by fallout damage.

import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, mat, matP } from '../parts.js';
import {
  columnCageGeo, columnStarterGeo, beamBarsGeo, rebarMatGeo, wallRebarGeo,
  bentClusterGeo,
} from './rebar.js';
import { hash2 } from '../../core/rng.js';

/** Construction timeline (building-local progress p). */
export function timeline(def) {
  const F = def.floors;
  return {
    piles: [0.06, 0.165],
    caps: [0.10, 0.175],
    gradeBeams: [0.13, 0.18],
    raft: 0.155,
    colIn: (f) => 0.18 + 0.40 * (f / F),
    slabIn: (f) => 0.18 + 0.40 * ((f + 0.78) / F),
    cageIn: (f) => (f === 0 ? 0.165 : 0.18 + 0.40 * ((f - 1 + 0.78) / F) + 0.012),
    cageOut: (f) => 0.18 + 0.40 * (f / F) + 0.032,
    coreIn: (f) => 0.18 + 0.40 * (f / F) + 0.016,
    facadeIn: (f) => 0.60 + 0.22 * (f / F),
    mepIn: (f) => 0.50 + 0.24 * (f / F),
    partIn: (f) => 0.74 + 0.10 * (f / F),
  };
}

/** Grid + floor elevations shared by all generators. */
export function metrics(def) {
  const F = def.floors;
  const nx = Math.max(2, Math.round(def.w / def.bay));
  const nz = Math.max(2, Math.round(def.d / def.bay));
  const bx = def.w / nx, bz = def.d / nz;
  const coreW = Math.min(def.w * 0.4, Math.max(6, bx * 2));
  const coreD = Math.min(def.d * 0.4, Math.max(6, bz * 2));

  const yFloor = (f) => (f === 0 ? 0 : def.lobbyH + (f - 1) * def.floorH);
  const ceil = (f) => yFloor(f) + (f === 0 ? def.lobbyH : def.floorH);
  const h = (f) => (f === 0 ? def.lobbyH : def.floorH);

  const steps = def.setbacks || [];
  const wAt = (f) => {
    let w = def.w;
    for (const s of steps) if (f >= s.floor) w -= s.shrink * 2;
    return Math.max(6, w);
  };
  const dAt = (f) => {
    let d = def.d;
    for (const s of steps) if (f >= s.floor) d -= s.shrink * 2;
    return Math.max(6, d);
  };

  const colsAt = (f) => {
    const w = wAt(f), d = dAt(f);
    const cxs = [], czs = [];
    for (let i = 0; i <= nx; i++) cxs.push(-w / 2 + (i * w) / nx);
    for (let j = 0; j <= nz; j++) czs.push(-d / 2 + (j * d) / nz);
    const pts = [];
    for (const x of cxs) for (const z of czs) {
      const inCore = Math.abs(x) < coreW / 2 + 0.2 && Math.abs(z) < coreD / 2 + 0.2;
      if (!inCore) pts.push([x, z]);
    }
    return { xs: cxs, zs: czs, pts, w, d };
  };

  return { F, nx, nz, bx, bz, coreW, coreD, yFloor, ceil, h, wAt, dAt, colsAt };
}

/** Per-building damage thresholds (building-damage space). */
export function damageThresholds(rnd) {
  return {
    glassBase: 0.26 + rnd.range(0, 0.2),
    panelBase: 0.46 + rnd.range(0, 0.22),
    slabBase: 0.55 + rnd.range(0, 0.2),
    colBase: 0.66 + rnd.range(0, 0.2),
    core: 0.95 + rnd.range(0, 0.1),
    roofBase: 0.42 + rnd.range(0, 0.22),
    lobby: 0.5 + rnd.range(0, 0.2),
    soot: 0.1 + rnd.range(0, 0.1),
    mep: 0.5 + rnd.range(0, 0.2),
  };
}

/**
 * @param {object} def building definition
 * @param {object} B  collector { part(), tl, m, th, rnd, toGZ, matM }
 */
export function buildStructure(def, B) {
  const { tl, m, th } = B;
  const { F, nx, nz, bx, bz, coreW, coreD, yFloor, ceil, h, colsAt } = m;

  const frontBias = (x, z) => {
    const len = Math.hypot(x, z) || 1;
    return ((x * B.toGZ.x + z * B.toGZ.z) / len) * 0.11;
  };

  /* ---------------------------------------------------------- foundations */

  const pileItems = [], capItems = [], capRebarItems = [], gradeBeamItems = [];
  const baseGrid = colsAt(0);

  for (let i = 0; i < baseGrid.pts.length; i += 2) {
    const [x, z] = baseGrid.pts[i];
    const depth = 7 + hash2(def.seed, i) * 5;
    pileItems.push({
      m: mat(x, -depth / 2 + 0.3, z, 0.7, depth, 0.7),
      stageIn: tl.piles[0], stageOut: tl.piles[1], soot: 0.4,
    });
    capItems.push({
      m: mat(x, -0.45, z, 2.5, 0.75, 2.5),
      stageIn: tl.caps[0], stageOut: tl.caps[1],
    });
    capRebarItems.push({
      m: mat(x, -0.16, z, 1, 1, 1),
      stageIn: tl.caps[0] + 0.01, stageOut: tl.caps[1] - 0.005, soot: 0.5,
    });
  }
  for (let i = 0; i < nx; i++) {
    gradeBeamItems.push({
      m: mat(-def.w / 2 + (i + 0.5) * bx, -0.4, 0, bx, 0.6, 0.5),
      stageIn: tl.gradeBeams[0], stageOut: tl.gradeBeams[1],
    });
  }
  for (let j = 0; j < nz; j++) {
    gradeBeamItems.push({
      m: mat(0, -0.4, -def.d / 2 + (j + 0.5) * bz, 0.5, 0.6, bz),
      stageIn: tl.gradeBeams[0], stageOut: tl.gradeBeams[1],
    });
  }

  B.part('piles', G.cyl, B.matM.concrete, pileItems, { castShadow: false });
  B.part('pileCaps', G.box, B.matM.concrete, capItems);
  B.part('capRebar', rebarMatGeo(2.4, 2.4, 0.3), B.matM.rebar, capRebarItems, { castShadow: false });
  B.part('gradeBeams', G.box, B.matM.concrete, gradeBeamItems);
  B.part('raft', G.box, B.matM.concrete, [{
    m: mat(0, -0.17, 0, def.w + 1.4, 0.34, def.d + 1.4),
    stageIn: tl.raft, xrayOk: true, soot: 0.35,
  }]);

  /* ------------------------------------------------ superstructure per floor */

  const colSection = (f) => (f === 0 ? 0.66 : f < 4 ? 0.58 : 0.5);
  const colItems = [], cageItems = [], starterItems = [], stumpItems = [], formItems = [];
  const beamItems = [], beamBarXItems = [], beamBarZItems = [];
  const slabItems = [], slabRebarBuckets = new Map(), soffitItems = [];
  const coreBuckets = new Map(), coreRebarBuckets = new Map();

  const cageGeoCache = {};
  const getCage = (f) => {
    const sec = colSection(f), key = `${sec}|${h(f)}`;
    if (!cageGeoCache[key]) cageGeoCache[key] = columnCageGeo(sec, h(f) - 0.05, 1.05);
    return cageGeoCache[key];
  };
  const starterCache = {};
  const getStarter = (f) => {
    const sec = colSection(f), key = `${sec}`;
    if (!starterCache[key]) starterCache[key] = columnStarterGeo(sec, 1.15);
    return starterCache[key];
  };

  for (let f = 0; f < F; f++) {
    const y0 = yFloor(f), y1 = ceil(f);
    const g = colsAt(f);
    const sec = colSection(f);
    const colH = y1 - y0 - 0.1;
    const cIn = tl.colIn(f), sIn = tl.slabIn(f);
    const cageIn = tl.cageIn(f), cageOut = tl.cageOut(f), coreIn = tl.coreIn(f);

    /* --- columns, cages waiting for pour, starter bars, formwork --- */
    for (let ci = 0; ci < g.pts.length; ci++) {
      const [x, z] = g.pts[ci];
      const front = frontBias(x, z);
      const jitter = (hash2(def.seed + 91, f * 97 + ci) - 0.5) * 0.24;
      const colTh = th.colBase + jitter - front - 0.16 * (f / F);

      colItems.push({
        m: mat(x, y0 + colH / 2, z, sec, colH, sec),
        stageIn: cIn, killAt: colTh, xrayOk: true, soot: 0.45,
      });
      cageItems.push({
        m: mat(x, y0 + 0.02, z, 1, 1, 1),
        stageIn: cageIn, stageOut: cageOut, killAt: colTh + 0.2,
        xrayOk: true, soot: 0.7, _f: f,
      });
      // starter bars: stand proud after the pour until the next cage arrives
      starterItems.push({
        m: mat(x, y0 + colH + 0.57, z, 1, 1, 1),
        stageIn: cIn + 0.005,
        stageOut: f < F - 1 ? tl.cageIn(f + 1) + 0.012 : Infinity,
        killAt: colTh, xrayOk: true, soot: 0.75, _f: f,
      });
      // snapped column → bent rebar cluster sprouting from the stump
      stumpItems.push({
        m: mat(x, y0 + colH, z, 1, 1, 1),
        stageIn: cIn, stageOut: 0,
        alt: mat(x, y0 + colH - 0.15, z, 1.5 + hash2(def.seed + 5, ci) * 0.8, 1.6, 1.5),
        altAt: colTh + 0.01, altEnd: Infinity, soot: 0.85, _f: f,
      });
      formItems.push({
        m: mat(x, y0 + colH / 2, z, sec + 0.1, colH, sec + 0.1),
        stageIn: cIn - 0.024, stageOut: cIn + 0.014,
      });
    }

    /* --- beams + rebar during pour --- */
    const beamY = y1 - 0.42;
    const spanX = g.w / nx - 0.05, spanZ = g.d / nz - 0.05;
    for (let j = 0; j <= nz; j++) {
      const z = -g.d / 2 + (j * g.d) / nz;
      const perimeter = j === 0 || j === nz;
      for (let i = 0; i < nx; i++) {
        const x = -g.w / 2 + (i + 0.5) * (g.w / nx);
        beamItems.push({
          m: mat(x, beamY, z, spanX, perimeter ? 0.55 : 0.48, perimeter ? 0.42 : 0.3),
          stageIn: sIn - 0.01, xrayOk: true, soot: 0.4,
        });
        beamBarXItems.push({
          m: mat(x, beamY, z, 1, 1, 1),
          stageIn: sIn - 0.05, stageOut: sIn + 0.004, soot: 0.6,
        });
      }
    }
    for (let i = 0; i <= nx; i++) {
      const x = -g.w / 2 + (i * g.w) / nx;
      const perimeter = i === 0 || i === nx;
      for (let j = 0; j < nz; j++) {
        const z = -g.d / 2 + (j + 0.5) * (g.d / nz);
        beamItems.push({
          m: mat(x, beamY, z, perimeter ? 0.42 : 0.3, perimeter ? 0.55 : 0.48, spanZ),
          stageIn: sIn - 0.01, xrayOk: true, soot: 0.4,
        });
        beamBarZItems.push({
          m: mat(x, beamY, z, 1, 1, 1, Math.PI / 2),
          stageIn: sIn - 0.05, stageOut: sIn + 0.004, soot: 0.6,
        });
      }
    }

    /* --- floor slab, its rebar mat, plywood soffit --- */
    const slabTh = th.slabBase + (hash2(def.seed + 7, f * 131) - 0.5) * 0.26 - 0.2 * (f / F);
    const collapsed = hash2(def.seed + 31, f * 57) < 0.55;
    const slabItem = {
      m: mat(0, y1 - 0.15, 0, g.w, 0.3, g.d),
      stageIn: sIn, xrayOk: true, soot: 0.5, killAt: slabTh,
    };
    if (collapsed) {
      const tilt = 0.16 + hash2(def.seed + 41, f * 17) * 0.3;
      const dir = hash2(def.seed + 43, f * 19) < 0.5 ? -1 : 1;
      slabItem.alt = matP(
        (hash2(def.seed + 47, f * 23) - 0.5) * g.w * 0.35,
        y1 - 0.6 - hash2(def.seed + 53, f * 29) * 1.4,
        (hash2(def.seed + 59, f * 37) - 0.5) * g.d * 0.35,
        g.w * 0.97, 0.3, g.d * 0.95,
        hash2(def.seed + 67, f) * 0.6, dir * tilt, (hash2(def.seed + 71, f) - 0.5) * tilt
      );
      slabItem.altAt = slabTh;

      // exposed rebar sprouting along the torn slab edge
      for (let e = 0; e < 4; e++) {
        const ex = e === 0 ? -g.w / 2 + 0.6 : e === 1 ? g.w / 2 - 0.6 : (hash2(def.seed + e * 13, f) - 0.5) * g.w * 0.7;
        const ez = e === 2 ? -g.d / 2 + 0.6 : e === 3 ? g.d / 2 - 0.6 : (hash2(def.seed + e * 17, f) - 0.5) * g.d * 0.7;
        stumpItems.push({
          m: mat(ex, y1, ez, 1, 1, 1),
          stageIn: sIn, stageOut: 0,
          alt: mat(ex, y1 - 0.35, ez, 1.1, 1.5, 1.1),
          altAt: slabTh, altEnd: Infinity, soot: 0.85,
        });
      }
    }
    slabItems.push(slabItem);

    const rk = `${g.w.toFixed(1)}|${g.d.toFixed(1)}`;
    if (!slabRebarBuckets.has(rk)) {
      slabRebarBuckets.set(rk, {
        geo: rebarMatGeo(g.w * 0.97, g.d * 0.97, Math.max(0.55, g.w / 55)),
        items: [],
      });
    }
    slabRebarBuckets.get(rk).items.push({
      m: mat(0, y1 - 0.13, 0, 1, 1, 1),
      stageIn: sIn - 0.04, stageOut: sIn + 0.006, soot: 0.6,
    });
    soffitItems.push({
      m: mat(0, y1 - 0.37, 0, g.w, 0.07, g.d),
      stageIn: sIn - 0.05, stageOut: sIn + 0.01,
    });

    /* --- shear core + its wall rebar --- */
    const ch = y1 - y0 - 0.06;
    const ck = `${coreW.toFixed(1)}|${coreD.toFixed(1)}|${ch.toFixed(2)}`;
    if (!coreBuckets.has(ck)) {
      const t = 0.35, hw = coreW / 2, hd = coreD / 2;
      const walls = [
        mat(0, 0, -hd + t / 2, coreW, ch, t),
        mat(0, 0, hd - t / 2, coreW, ch, t),
        mat(-hw + t / 2, 0, 0, t, ch, coreD - 2 * t),
        mat(hw - t / 2, 0, 0, t, ch, coreD - 2 * t),
      ];
      const geos = walls.map((mm) => G.box.clone().applyMatrix4(mm));
      const merged = mergeGeometries(geos, false);
      geos.forEach((x) => x.dispose());
      coreBuckets.set(ck, { geo: merged, items: [] });
      coreRebarBuckets.set(ck, { geo: wallRebarGeo(coreW, coreD, ch), items: [] });
    }
    coreBuckets.get(ck).items.push({
      m: mat(0, y0 + ch / 2 + 0.03, 0, 1, 1, 1),
      stageIn: coreIn, xrayOk: true, soot: 0.35, killAt: th.core,
    });
    coreRebarBuckets.get(ck).items.push({
      m: mat(0, y0 + 0.03, 0, 1, 1, 1),
      stageIn: coreIn - 0.012, stageOut: cIn + 0.03, soot: 0.65,
    });
  }

  /* ------------------------------------------------------------- register */

  B.part('columns', G.box, B.matM.concrete, colItems, { xray: true });
  B.part('beams', G.box, B.matM.concrete, beamItems, { xray: true });
  B.part('slabs', G.box, B.matM.concrete, slabItems, { xray: true });
  B.part('forms', G.box, B.matM.formwork, formItems, { castShadow: false });
  B.part('beamBarsX', beamBarsGeo(bx - 0.4), B.matM.rebar, beamBarXItems, { castShadow: false, xray: true });
  B.part('beamBarsZ', beamBarsGeo(bz - 0.4), B.matM.rebar, beamBarZItems, { castShadow: false, xray: true });
  B.part('soffits', G.box, B.matM.formwork, soffitItems, { castShadow: false });

  // rebar cages bucketed by (section, floor-height) geometry
  const cageBuckets = new Map();
  for (const it of cageItems) {
    const f = it._f; delete it._f;
    const key = `${colSection(f)}|${h(f)}`;
    if (!cageBuckets.has(key)) cageBuckets.set(key, { geo: getCage(f), items: [] });
    cageBuckets.get(key).items.push(it);
  }
  for (const [key, b] of cageBuckets) {
    B.part(`cages:${key}`, b.geo, B.matM.rebar, b.items, { xray: true, castShadow: false });
  }

  const starterBuckets = new Map();
  for (const it of starterItems) {
    const f = it._f; delete it._f;
    const key = `${colSection(f)}`;
    if (!starterBuckets.has(key)) starterBuckets.set(key, { geo: getStarter(f), items: [] });
    starterBuckets.get(key).items.push(it);
  }
  for (const [key, b] of starterBuckets) {
    B.part(`starters:${key}`, b.geo, B.matM.rebar, b.items, { xray: true, castShadow: false });
  }

  B.part('stumps', bentClusterGeo(def.seed % 9973, 5, 0.4),
    B.matM.rebar, stumpItems, { castShadow: false });

  for (const [key, b] of slabRebarBuckets) {
    B.part(`slabRebar:${key}`, b.geo, B.matM.rebar, b.items, { castShadow: false });
  }
  for (const [key, b] of coreBuckets) {
    B.part(`core:${key}`, b.geo, B.matM.concrete, b.items, { xray: true });
  }
  for (const [key, b] of coreRebarBuckets) {
    B.part(`coreRebar:${key}`, b.geo, B.matM.rebar, b.items, { castShadow: false });
  }

  return { coreW, coreD, nx, nz, bx, bz };
}
