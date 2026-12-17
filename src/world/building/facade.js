// Modern facade systems: curtain wall, stone bands, precast ribbon, podium
// fins — plus the double-height lobby storefront, entrance canopy and
// signage. Every pane gets a linked "shattered" twin for fallout damage.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, mat, matP } from '../parts.js';
import { hash2 } from '../../core/rng.js';

const STYLE = {
  glass: {
    panelW: 1.55, spandrelMat: 'metalPanel', glassMat: 'glass', mullionMat: 'mullion',
    bandBottom: -0.36, bandTop: 0.92, glassBottom: 0.97, glassInset: 0.05,
    depth: 0.16, fins: 0, balcony: false,
  },
  mixed: {
    panelW: 1.6, spandrelMat: 'stone', glassMat: 'glass', mullionMat: 'mullionBronze',
    bandBottom: -0.36, bandTop: 0.88, glassBottom: 0.93, glassInset: 0.04,
    depth: 0.15, fins: 0, balcony: false,
  },
  slab: {
    panelW: 2.3, spandrelMat: 'concreteFin', glassMat: 'glassDark', mullionMat: 'mullion',
    bandBottom: -0.36, bandTop: 1.14, glassBottom: 1.19, glassInset: 0.1,
    depth: 0.12, fins: 0, balcony: true,
  },
  podium: {
    panelW: 1.7, spandrelMat: 'metalPanel', glassMat: 'glass', mullionMat: 'mullion',
    bandBottom: -0.36, bandTop: 0.85, glassBottom: 0.9, glassInset: 0.05,
    depth: 0.17, fins: 1, balcony: false,
  },
};

/** Side descriptors for a rectangle w×d at floor f. Returns outward normals. */
function sides(w, d) {
  return [
    { axis: 'x', len: w, px: 0, pz: d / 2, ry: 0, nx: 0, nz: 1 },        // +Z
    { axis: 'x', len: w, px: 0, pz: -d / 2, ry: Math.PI, nx: 0, nz: -1 }, // −Z
    { axis: 'z', len: d, px: w / 2, pz: 0, ry: Math.PI / 2, nx: 1, nz: 0 },  // +X
    { axis: 'z', len: d, px: -w / 2, pz: 0, ry: -Math.PI / 2, nx: -1, nz: 0 }, // −X
  ];
}

/**
 * Metalwork geometry for one facade side: mullions + head/sill rails +
 * optional vertical fins. Built facing +Z, origin at sill height, length along X.
 */
function metalworkGeo(len, glassH, S, hasDoor = false) {
  const parts = [];
  const n = Math.max(2, Math.round(len / S.panelW));
  const pw = len / n;
  const dep = S.depth;

  // vertical mullions at every panel joint (skip door zone on entrance side)
  for (let i = 0; i <= n; i++) {
    const x = -len / 2 + i * pw;
    if (hasDoor && Math.abs(x) < 2.1) continue;
    const m = G.box.clone().applyMatrix4(mat(x, glassH / 2, 0, 0.08, glassH, dep));
    parts.push(m);
    if (S.fins) {
      const f = G.box.clone().applyMatrix4(mat(x, glassH / 2, dep * 0.5 + 0.14, 0.06, glassH + 0.4, 0.3));
      parts.push(f);
    }
  }
  // head + sill rails
  parts.push(G.box.clone().applyMatrix4(mat(0, glassH - 0.06, 0, len, 0.13, dep + 0.04)));
  parts.push(G.box.clone().applyMatrix4(mat(0, 0.06, 0, len, 0.13, dep + 0.04)));
  // intermediate transom
  if (glassH > 3.2) {
    parts.push(G.box.clone().applyMatrix4(mat(0, glassH * 0.62, 0, len, 0.09, dep + 0.02)));
  }
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return g;
}

export function buildFacade(def, B) {
  const { tl, m, th, rnd } = B;
  const { F, yFloor, ceil, wAt, dAt, colsAt } = m;
  const S = { ...STYLE[def.style] };
  const glassMat = B.matM[S.glassMat];
  const spandrelMat = B.matM[S.spandrelMat];
  const mullionMat = B.matM[S.mullionMat];

  const glassItems = [], brokenItems = [], spandrelItems = [], backingItems = [];
  const balconyItems = [], railItems = [];
  const mwCache = new Map();
  const mwItems = new Map(); // key → items

  const getMw = (len, glassH, door, style = S) => {
    const key = `${len.toFixed(2)}|${glassH.toFixed(2)}|${door ? 1 : 0}|${style.panelW}`;
    if (!mwCache.has(key)) mwCache.set(key, metalworkGeo(len, glassH, style, door));
    return key;
  };
  const pushMw = (key, item) => {
    if (!mwItems.has(key)) mwItems.set(key, []);
    mwItems.get(key).push(item);
  };

  /** Link a healthy pane with its shattered twin. */
  const addPane = (matrix, installP, thBase, front, opts = {}) => {
    const th = Math.max(0.07,
      thBase + (hash2(def.seed + 3, glassItems.length * 131) - 0.5) * 0.24 - front);
    glassItems.push({
      m: matrix, stageIn: installP, killAt: th, soot: 0.55,
      color: opts.color, ...opts.item,
    });
    brokenItems.push({
      m: matrix, stageIn: installP, stageOut: 0,
      alt: matrix, altAt: th, altEnd: Infinity, soot: 0.7,
      color: opts.brokenColor, ...opts.brokenItem,
    });
  };

  /* ---------------------------------------------------- typical floors */
  for (let f = 1; f < F; f++) {
    const y0 = yFloor(f), y1 = ceil(f);
    const w = wAt(f), d = dAt(f);
    const facIn = tl.facadeIn(f);
    const podiumZone = def.style === 'podium' && f <= 2;
    const SS = podiumZone
      ? { ...S, panelW: 2.1, fins: 0, spandrelMat: 'stone', bandTop: 0.68, glassBottom: 0.74 }
      : S;

    for (const sd of sides(w, d)) {
      const front = Math.max(0, (sd.nx * B.toGZ.x + sd.nz * B.toGZ.z)) * 0.12;
      const L = sd.len;
      const n = Math.max(2, Math.round(L / SS.panelW));
      const pw = L / n;
      const bandH = SS.bandTop - SS.bandBottom;
      const bandY = y0 + (SS.bandTop + SS.bandBottom) / 2;
      const glassH = y1 - 0.22 - (y0 + SS.glassBottom);
      const glassYC = y0 + SS.glassBottom + glassH / 2;
      // spandrel band (opaque — stone / metal / precast)
      const panelTh = th.panelBase + (hash2(def.seed + 11, f * 71 + sd.nx * 7 + sd.nz * 3) - 0.5) * 0.26 - front;
      spandrelItems.push({
        m: mat(sd.px, bandY, sd.pz, L, bandH, 0.26, sd.ry),
        stageIn: facIn, killAt: panelTh, soot: 0.62,
      });

      // glazing
      const inward = -SS.glassInset;
      for (let i = 0; i < n; i++) {
        const t = -L / 2 + (i + 0.5) * pw;
        // local (x, z) before side rotation
        const lx = t, lz = inward;
        const c = Math.cos(sd.ry), s = Math.sin(sd.ry);
        const wx = sd.px + lx * c + lz * s;
        const wz = sd.pz - lx * s + lz * c;
        const pane = mat(wx, glassYC, wz, pw - 0.05, glassH, 0.05, sd.ry);
        addPane(pane, facIn, th.glassBase, front, {
          color: new THREE.Color().setHSL(0.52, 0.06, 0.92 + hash2(def.seed, i + f * 7) * 0.08),
        });
      }

      // interior backing — one dark/lit panel per pane so nights read as
      // a real window grid (some units off, some warm, some bright)
      const backLz = inward - 1.35;
      for (let i = 0; i < n; i++) {
        const t = -L / 2 + (i + 0.5) * pw;
        const c = Math.cos(sd.ry), s = Math.sin(sd.ry);
        const lx = t, lz = backLz;
        const wx = sd.px + lx * c + lz * s;
        const wz = sd.pz - lx * s + lz * c;
        const h2 = hash2(def.seed + 21, f * 131 + i * 17 + sd.nx * 7 + sd.nz * 13);
        const lit = h2 > 0.32;                       // ~1/3 of units dark
        const warmth = 0.55 + hash2(def.seed + 23, f * 37 + i * 11) * 0.75;
        backingItems.push({
          m: mat(wx, glassYC, wz, pw - 0.12, glassH - 0.3, 0.08, sd.ry),
          stageIn: facIn, killAt: th.slabBase + 0.05, soot: 0.5,
          color: new THREE.Color().setScalar(lit ? warmth : 0.06),
        });
      }

      // metalwork (mullions / rails / fins) — same panel rhythm as the glass
      const mwKey = getMw(L, glassH, false, SS);
      pushMw(mwKey, {
        m: mat(sd.px, y0 + SS.glassBottom, sd.pz, 1, 1, 1, sd.ry),
        stageIn: facIn, killAt: panelTh + 0.16, soot: 0.5,
      });

      // balconies (residential slab style)
      if (SS.balcony && f % 2 === 0 && (sd.nz !== 0 || hash2(def.seed + 5, f) > 0.4)) {
        const bOut = 0.75;
        const c = Math.cos(sd.ry), s = Math.sin(sd.ry);
        const ox = sd.px + (sd.nx * 0), oz = sd.pz;
        void c; void s; void ox; void oz;
        balconyItems.push({
          m: mat(sd.px + sd.nx * bOut, y0 + 0.02, sd.pz + sd.nz * bOut, L - 0.5, 0.2, 1.6, sd.ry),
          stageIn: facIn, killAt: panelTh + 0.05, soot: 0.55,
        });
        railItems.push({
          m: mat(sd.px + sd.nx * (bOut + 0.78), y0 + 0.62, sd.pz + sd.nz * (bOut + 0.78), L - 0.5, 1.05, 0.05, sd.ry),
          stageIn: facIn, killAt: panelTh + 0.02, soot: 0.4,
        });
      }
    }
  }

  /* ---------------------------------------------------- lobby storefront */
  const canopyItems = [];
  const lobbyH = def.lobbyH;
  const gw = wAt(0), gd = dAt(0);
  const doorSide = def.entrance; // 0:+Z 1:−Z 2:+X 3:−X
  const doorSD = sides(gw, gd)[doorSide];
  const lobbyGlassH = lobbyH - 0.95;
  const lobbyGlassYC = 0.2 + lobbyGlassH / 2;
  const lobbyIn = 0.78;

  for (let si = 0; si < 4; si++) {
    const sd = sides(gw, gd)[si];
    const isDoor = si === doorSide;
    const front = Math.max(0, (sd.nx * B.toGZ.x + sd.nz * B.toGZ.z)) * 0.14;
    const L = sd.len;
    const n = Math.max(2, Math.round(L / 2.7));
    const pw = L / n;

    for (let i = 0; i < n; i++) {
      const t = -L / 2 + (i + 0.5) * pw;
      if (isDoor && Math.abs(t) < 2.0) continue; // door opening
      const lz = -0.04;
      const c = Math.cos(sd.ry), s = Math.sin(sd.ry);
      const wx = sd.px + t * c + lz * s;
      const wz = sd.pz - t * s + lz * c;
      addPane(mat(wx, lobbyGlassYC, wz, pw - 0.08, lobbyGlassH, 0.06, sd.ry),
        lobbyIn, th.glassBase - 0.06, front, {});
    }
    // storefront head + sill rails — wide lobby bays
    const mwKey = getMw(L, lobbyGlassH, isDoor, { ...S, panelW: 2.7, fins: 0 });
    pushMw(mwKey, {
      m: mat(sd.px, 0.2, sd.pz, 1, 1, 1, sd.ry),
      stageIn: lobbyIn, killAt: th.panelBase + 0.1, soot: 0.5,
    });
  }

  // double glass doors + steel frames on the entrance side
  {
    const sd = doorSD;
    const c = Math.cos(sd.ry), s = Math.sin(sd.ry);
    const at = (t, y, lz) => [sd.px + t * c + lz * s, sd.pz - t * s + lz * c];
    for (const side of [-1, 1]) {
      const [dx, dz] = at(side * 0.92, 0, -0.03);
      addPane(mat(dx, 1.45, dz, 1.72, 2.7, 0.07, sd.ry), lobbyIn + 0.02,
        th.glassBase - 0.04, 0.1, {});
      const [fx, fz] = at(side * 1.8, 0, -0.02);
      // door stile
      canopyItems.push({
        m: mat(fx, 1.45, fz, 0.1, 2.8, 0.12, sd.ry),
        stageIn: lobbyIn + 0.02, killAt: th.panelBase, soot: 0.4,
      });
    }
    const [hx, hz] = at(0, 0, -0.02);
    canopyItems.push({
      m: mat(hx, 2.9, hz, 3.9, 0.3, 0.16, sd.ry),
      stageIn: lobbyIn + 0.02, killAt: th.panelBase, soot: 0.4,
    });
    const [kx, kz] = at(0, 0, -0.04);
    // kick plates / threshold
    canopyItems.push({
      m: mat(kx, 0.08, kz, 3.9, 0.16, 0.2, sd.ry),
      stageIn: lobbyIn + 0.02, killAt: th.lobby, soot: 0.3,
    });
  }

  /* ---------------------------------------------------- entrance canopy */
  {
    const sd = doorSD;
    const out = 2.0;
    const cx = sd.px + sd.nx * out, cz = sd.pz + sd.nz * out;
    const cw = (sd.axis === 'x' ? 5.6 : 4.2), cd = (sd.axis === 'x' ? 4.2 : 5.6);
    canopyItems.push({
      m: mat(cx, 3.6, cz, cw, 0.34, cd, sd.ry),
      stageIn: 0.8, killAt: th.lobby, soot: 0.45,
      alt: matP(cx + sd.nx * 0.8, 0.35, cz + sd.nz * 0.8, cw, 0.34, cd, sd.ry,
        0.5, 0, (hash2(def.seed, 3) - 0.5) * 1.2),
      altAt: th.lobby, altEnd: Infinity,
    });
    // fascia band (signage carrier)
    canopyItems.push({
      m: mat(sd.px + sd.nx * (out * 2 - 0.2), 4.15, sd.pz + sd.nz * (out * 2 - 0.2),
        sd.axis === 'x' ? cw : 0.5, 0.9, sd.axis === 'x' ? 0.5 : cd, sd.ry),
      stageIn: 0.86, killAt: th.lobby + 0.1, soot: 0.55,
    });
    // tie rods leaning from the fascia out over the canopy
    for (const t of [-1, 1]) {
      const along = t * (sd.axis === 'x' ? 2.3 : 1.7);
      const px2 = sd.px + (sd.axis === 'x' ? along : sd.nx * (out * 1.4));
      const pz2 = sd.pz + (sd.axis === 'x' ? sd.nz * (out * 1.4) : along);
      canopyItems.push({
        m: mat(px2, 4.35, pz2, 0.07, 2.4, 0.07,
          0, -sd.nz * 0.62, sd.nx * 0.62),
        stageIn: 0.82, killAt: th.lobby, soot: 0.4,
      });
    }
  }

  /* ---------------------------------------------------- setback terraces */
  const terraceItems = [];
  if (def.setbacks) {
    for (const st of def.setbacks) {
      if (st.floor <= 0 || st.floor >= F) continue;
      const f = st.floor;
      const wLo = wAt(f - 1), dLo = dAt(f - 1);
      const wHi = wAt(f), dHi = dAt(f);
      const yT = yFloor(f);
      terraceItems.push({
        m: mat(0, yT + 0.03, 0, wLo, 0.06, dLo),
        stageIn: tl.facadeIn(f) - 0.02, killAt: th.slabBase, soot: 0.5,
      });
      // glass balustrade around the exposed ring
      for (const sd of sides(wLo, dLo)) {
        const front = Math.max(0, (sd.nx * B.toGZ.x + sd.nz * B.toGZ.z)) * 0.12;
        railItems.push({
          m: mat(sd.px + sd.nx * 0.1, yT + 0.65, sd.pz + sd.nz * 0.1, sd.len - 0.3, 1.1, 0.05, sd.ry),
          stageIn: tl.facadeIn(f), killAt: th.panelBase - 0.05 + front, soot: 0.5,
        });
      }
      void wHi; void dHi;
    }
  }

  /* ---------------------------------------------------- register parts */
  B.part('glass', G.box, glassMat, glassItems, { castShadow: false });
  B.part('brokenGlass', G.box, B.matM.brokenGlass, brokenItems,
    { castShadow: false, renderOrder: 3 });
  B.part('spandrels', G.box, spandrelMat, spandrelItems);
  B.part('backings', G.box, B.matM.windowLit, backingItems, { castShadow: false });
  if (balconyItems.length) B.part('balconies', G.box, spandrelMat, balconyItems);
  if (railItems.length) B.part('rails', G.box, glassMat, railItems, { castShadow: false });
  if (terraceItems.length) {
    B.part('terraces', G.box, B.matM.roofMembrane, terraceItems);
  }
  B.part('canopy', G.box, B.matM.metalPanel, canopyItems);

  for (const [key, items] of mwItems) {
    const [len, gh, door] = key.split('|');
    B.part(`mw:${key}`, mwCache.get(key), mullionMat, items);
    void len; void gh; void door;
  }

  // interior partitions per floor (visible through glazing)
  const partItems = [];
  for (let f = 1; f < F; f++) {
    const y0 = yFloor(f), y1 = ceil(f);
    const w = wAt(f), d = dAt(f);
    const nP = 2 + Math.floor(hash2(def.seed + 17, f) * 3);
    for (let k = 0; k < nP; k++) {
      const hx = hash2(def.seed + 19 + k, f * 37);
      const hz = hash2(def.seed + 23 + k, f * 41);
      const horiz = hash2(def.seed + 29 + k, f * 43) > 0.5;
      const len = (horiz ? w : d) * (0.3 + hx * 0.4);
      const x = (hx - 0.5) * w * 0.7;
      const z = (hz - 0.5) * d * 0.7;
      partItems.push({
        m: mat(x, y0 + (y1 - y0) * 0.45, z,
          horiz ? len : 0.12, (y1 - y0) * 0.88, horiz ? 0.12 : len),
        stageIn: tl.partIn(f),
        killAt: th.slabBase + 0.08, soot: 0.5,
      });
    }
  }
  B.part('partitions', G.box, B.matM.partWall, partItems, { castShadow: false });
}
