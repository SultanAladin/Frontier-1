// MEP rough-in: plumbing risers with branch lines, HVAC duct mains and
// branches, electrical conduit, fire-supply (red) sprinkler mains, roof
// air-handling feed. All exposed when the envelope is blown off or in x-ray.

import { G, mat } from '../parts.js';
import { hash2 } from '../../core/rng.js';

export function buildMEP(def, B) {
  const { tl, m, th } = B;
  const { F, yFloor, ceil, coreW, coreD, wAt, dAt } = m;

  const risers = [], branches = [], ducts = [], ductBranch = [];
  const conduit = [], sprinkler = [];

  // two plumbing stacks flanking the core, one supply + one waste
  const stackX = coreW / 2 + 0.45;
  const stacks = def.floors >= 10
    ? [[-stackX, 0.4], [stackX, -0.4], [0, coreD / 2 + 0.4]]
    : [[-stackX, 0.4], [stackX, -0.4]];

  for (let f = 0; f < F; f++) {
    const y0 = yFloor(f), y1 = ceil(f);
    const fh = y1 - y0;
    const mIn = f === 0 ? 0.7 : tl.mepIn(f);
    const w = wAt(f), d = dAt(f);
    const killFloor = th.slabBase + 0.12;

    /* vertical plumbing stacks */
    for (let s = 0; s < stacks.length; s++) {
      const [sx, sz] = stacks[s];
      risers.push({
        m: mat(sx, y0 + fh / 2, sz, s === 2 ? 0.12 : 0.15, fh, s === 2 ? 0.12 : 0.15),
        stageIn: mIn, xrayOk: true, soot: 0.5,
        killAt: killFloor, color: s === 1 ? { r: 0.85, g: 0.5, b: 0.3 } : undefined,
      });
      // branch line toward the facade (bathroom/kitchen run)
      const dirX = sx >= 0 ? 1 : -1;
      const runLen = Math.min(w * 0.3, 7);
      branches.push({
        m: mat(sx + dirX * runLen / 2, y0 + fh - 0.55, sz, 0.1, runLen, 0.1, 0, 0, Math.PI / 2),
        stageIn: mIn + 0.02, xrayOk: true, soot: 0.5, killAt: killFloor,
      });
      // drop into the floor above
      branches.push({
        m: mat(sx, y1 - 0.4, sz + (s === 1 ? 1.6 : -1.6), 0.1, 0.8, 0.1),
        stageIn: mIn + 0.03, xrayOk: true, soot: 0.5, killAt: killFloor,
      });
    }

    /* fire-supply sprinkler main along the corridor + branches */
    sprinkler.push({
      m: mat(0, y1 - 0.5, 0, 0.07, Math.min(d - 2, coreD + 6), 0.07, 0, Math.PI / 2, 0),
      stageIn: mIn + 0.04, xrayOk: true, soot: 0.4, killAt: killFloor,
    });
    for (const s of [-1, 1]) {
      sprinkler.push({
        m: mat(s * w * 0.24, y1 - 0.5, 0, 0.06, w * 0.42, 0.06, 0, 0, Math.PI / 2),
        stageIn: mIn + 0.05, xrayOk: true, soot: 0.4, killAt: killFloor,
      });
      // sprinkler drops
      for (let k = 0; k < 3; k++) {
        const px = s * (1.5 + k * (w * 0.13));
        if (Math.abs(px) > w / 2 - 1.5) continue;
        sprinkler.push({
          m: mat(px, y1 - 0.68, (hash2(def.seed + k, f) - 0.5) * d * 0.5, 0.05, 0.3, 0.05),
          stageIn: mIn + 0.05, xrayOk: true, soot: 0.4, killAt: killFloor,
        });
      }
    }

    /* HVAC duct main from core toward the facade + branches */
    const ductY = y1 - 0.95;
    ducts.push({
      m: mat(w * 0.2, ductY, 0, Math.min(w * 0.5, 9), 0.6, 0.8),
      stageIn: mIn + 0.01, xrayOk: true, soot: 0.45, killAt: killFloor,
    });
    ducts.push({
      m: mat(-w * 0.2, ductY, 0, Math.min(w * 0.5, 9), 0.6, 0.8),
      stageIn: mIn + 0.01, xrayOk: true, soot: 0.45, killAt: killFloor,
    });
    ductBranch.push({
      m: mat(0, ductY, d * 0.26, 0.7, 0.5, Math.min(d * 0.45, 7)),
      stageIn: mIn + 0.03, xrayOk: true, soot: 0.45, killAt: killFloor,
    });
    ductBranch.push({
      m: mat(0, ductY, -d * 0.26, 0.7, 0.5, Math.min(d * 0.45, 7)),
      stageIn: mIn + 0.03, xrayOk: true, soot: 0.45, killAt: killFloor,
    });

    /* electrical conduit riser + horizontal runs on the slab soffit */
    conduit.push({
      m: mat(-coreW / 2 - 0.8, y0 + fh / 2, coreD / 2 + 0.8, 0.06, fh, 0.06),
      stageIn: mIn, xrayOk: true, soot: 0.5, killAt: killFloor,
    });
    conduit.push({
      m: mat(0, y1 - 0.75, coreD / 2 + 0.8, 0.04, Math.min(w - 3, 12), 0.04, 0, 0, Math.PI / 2),
      stageIn: mIn + 0.02, xrayOk: true, soot: 0.5, killAt: killFloor,
    });
  }

  /* rooftop air-handling feed — the duct rises onto the deck */
  const yT = ceil(F - 1);
  ducts.push({
    m: mat(coreW / 2 + 1.2, (yT + yFloor(F - 1)) / 2, 0, 0.9, yT - yFloor(F - 1), 0.9),
    stageIn: tl.mepIn(F - 1) + 0.05, xrayOk: true, soot: 0.5,
    killAt: th.roofBase,
  });

  B.part('risers', G.cyl, B.matM.pipeCopper, risers, { xray: true, castShadow: false });
  B.part('branches', G.cyl, B.matM.pipePvc, branches, { xray: true, castShadow: false });
  B.part('ducts', G.box, B.matM.duct, ducts, { xray: true, castShadow: false });
  B.part('ductBranch', G.box, B.matM.duct, ductBranch, { xray: true, castShadow: false });
  B.part('conduit', G.cyl, B.matM.conduit, conduit, { xray: true, castShadow: false });
  B.part('sprinkler', G.cyl, B.matM.pipeRed, sprinkler, { xray: true, castShadow: false });
}
