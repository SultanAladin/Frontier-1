// Lobby interior: polished stone floor, feature wall, reception desk,
// elevator doors, light coves, planters — visible through the storefront.

import * as THREE from 'three';
import { G, mat } from '../parts.js';
import { genSignage } from '../textures.js';
import { sidesOf } from './util.js';

export function buildInterior(def, B) {
  const { tl, m, th } = B;
  const { lobbyH } = def;
  const gw = m.wAt(0), gd = m.dAt(0);
  const sd = sidesOf(gw, gd)[def.entrance];

  const floorItems = [], ceilItems = [], lightItems = [], deskItems = [];
  const wallItems = [], doorItems = [], planterItems = [];

  const lobbyIn = 0.79;

  /* floor + ceiling */
  floorItems.push({
    m: mat(0, 0.05, 0, gw - 0.4, 0.1, gd - 0.4),
    stageIn: lobbyIn, killAt: th.lobby, soot: 0.4,
  });
  // walk-off mat at the entrance
  const mx = sd.px - sd.nx * 1.6, mz = sd.pz - sd.nz * 1.6;
  floorItems.push({
    m: mat(mx, 0.12, mz, sd.axis === 'x' ? 5 : 3.4, 0.03, sd.axis === 'x' ? 3.4 : 5, sd.ry),
    stageIn: lobbyIn + 0.05, killAt: th.lobby, soot: 0.6, color: { r: 0.3, g: 0.3, b: 0.32 },
  });
  ceilItems.push({
    m: mat(0, lobbyH - 0.5, 0, gw - 0.5, 0.24, gd - 0.5),
    stageIn: lobbyIn + 0.05, killAt: th.lobby + 0.05, soot: 0.5,
  });

  /* light cove strips */
  const strips = 4;
  for (let i = 0; i < strips; i++) {
    const t = (i + 0.5) / strips - 0.5;
    lightItems.push({
      m: mat(t * (gw - 3), lobbyH - 0.66, 0, 0.5, 0.1, gd - 4),
      stageIn: lobbyIn + 0.07, killAt: th.lobby, soot: 0.2,
      color: { r: 1, g: 0.94, b: 0.85 },
    });
  }

  /* reception desk — curved-ish L in front of the core */
  const deskZ = m.coreD / 2 + 1.6;
  deskItems.push({
    m: mat(-gw * 0.16, 0.58, deskZ, 5.2, 1.06, 0.9),
    stageIn: lobbyIn + 0.1, killAt: th.lobby, soot: 0.45,
  });
  deskItems.push({
    m: mat(-gw * 0.16 - 2.4, 0.58, deskZ + 1.1, 0.9, 1.06, 2.6),
    stageIn: lobbyIn + 0.1, killAt: th.lobby, soot: 0.45,
  });
  deskItems.push({
    m: mat(-gw * 0.16, 1.16, deskZ, 5.4, 0.1, 1.1),
    stageIn: lobbyIn + 0.12, killAt: th.lobby, soot: 0.4,
    color: { r: 0.85, g: 0.83, b: 0.78 },
  });

  /* feature wall behind the desk (core face) + building plaque */
  wallItems.push({
    m: mat(0, lobbyH * 0.42, m.coreD / 2 + 0.22, Math.min(gw - 4, 9), lobbyH * 0.72, 0.25),
    stageIn: lobbyIn + 0.08, killAt: th.lobby + 0.06, soot: 0.5,
    color: { r: 0.16, g: 0.17, b: 0.19 },
  });

  /* elevator doors on the core face (both shafts) */
  for (const s of [-1, 1]) {
    doorItems.push({
      m: mat(s * 1.5, 1.55, m.coreD / 2 + 0.36, 2.1, 3.0, 0.14),
      stageIn: lobbyIn + 0.09, killAt: th.lobby, soot: 0.3,
      color: { r: 0.72, g: 0.74, b: 0.77 },
    });
    doorItems.push({
      m: mat(s * 1.5, 3.15, m.coreD / 2 + 0.34, 2.3, 0.3, 0.1),
      stageIn: lobbyIn + 0.09, killAt: th.lobby, soot: 0.3,
      color: { r: 0.55, g: 0.57, b: 0.6 },
    });
  }

  /* planters */
  for (const [px, pz] of [[gw * 0.32, gd * 0.3], [-gw * 0.34, -gd * 0.28], [gw * 0.3, -gd * 0.32]]) {
    planterItems.push({
      m: mat(px, 0.45, pz, 1.5, 0.9, 1.5),
      stageIn: lobbyIn + 0.14, killAt: th.lobby, soot: 0.45,
      color: { r: 0.3, g: 0.31, b: 0.33 },
    });
    planterItems.push({
      m: mat(px, 1.35, pz, 1.9, 1.5, 1.9),
      stageIn: lobbyIn + 0.15, killAt: th.lobby + 0.04, soot: 0.5,
      color: { r: 0.35, g: 0.62, b: 0.3 },
    });
  }

  B.part('lobbyFloor', G.box, B.matM.marbleFloor, floorItems, { castShadow: false });
  B.part('lobbyCeil', G.box, B.matM.ceiling, ceilItems, { castShadow: false });
  B.part('lobbyLights', G.box, B.matM.lightStrip, lightItems, { castShadow: false });
  B.part('lobbyDesk', G.box, B.matM.deskDark, deskItems, { castShadow: false });
  B.part('lobbyWall', G.box, B.matM.partWall, wallItems, { castShadow: false });
  B.part('lobbyDoors', G.box, B.matM.steel, doorItems, { castShadow: false });
  B.part('lobbyPlanters', G.cyl, B.matM.concreteFin, planterItems, { castShadow: false });

  /* building name signage above the entrance (unique texture per building) */
  const signW = 5.2, signH = 0.8;
  const out = 4.05;
  const signX = sd.px + sd.nx * out, signZ = sd.pz + sd.nz * out;
  const signGeo = new THREE.PlaneGeometry(signW, signH);
  const signTex = genSignage(def.name);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissiveMap: signTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.75,
    roughness: 0.5, metalness: 0.2,
  });
  const signM = mat(signX, 4.18, signZ, 1, 1, 1, sd.ry);
  B.unique('signage', signGeo, signMat, [{
    m: signM, stageIn: 0.9, killAt: th.lobby + 0.15, soot: 0.35,
  }], { castShadow: false });
}
