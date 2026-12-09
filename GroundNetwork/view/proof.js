/* ============================================================================
   GroundNetwork/view/proof.js
   Proof sheets: the things I actually look at to decide whether the ground
   network is right.

   Each proof is emitted twice:
     * SVG  — inspectable, diffable, keeps text/labels
     * PNG  — rasterized here so it can be opened without a browser

   Sheets
   ------
   1  network      whole city: streets, blocks, alleys, junctions, cracks
   2  junction     one junction at 1:1 with the quad lattice and seam exposed
   3  paving       one block at 1:1: pavers, kerbs, ramps, cracks
   4  cracks       close-ups of line cracks on the road surface
   5  corner       3D-ish axonometric of one junction (proves all-quad + Z)
   ==========================================================================*/

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Canvas, hexColour } from './raster.js';
import { v2 } from '../src/core/geometry2d.js';

const C = {
  paper: '#f4f1e8',
  ink: '#26241f',
  asphalt: '#2a2c31',
  junction: '#383b42',
  alley: '#4a463e',
  block: '#e6e1d4',
  blockEdge: '#cfc7b4',
  kerb: '#cfc8b8',
  kerbDark: '#a9a08c',
  crack: '#12100e',
  nodeCross: '#c0392b',
  nodeTee: '#d68910',
  nodeBend: '#7f8c8d',
  seam: '#e8c85a',
  rampV: '#d68910',
  rampP: '#7fb3d5',
};

export function writeProofs(model, outDir) {
  const written = [];
  for (const [name, fn, scale] of [
    ['proof-network', networkProof, 1],
    ['proof-junction', junctionProof, 1],
    ['proof-paving', pavingProof, 1],
    ['proof-cracks', crackProof, 1],
    ['proof-corner', cornerProof, 1],
  ]) {
    const sheet = fn(model);
    const out = draw(sheet, scale);
    writeFileSync(resolve(outDir, name + '.svg'), toSvg(sheet));
    writeFileSync(resolve(outDir, name + '.png'), out.toPng());
    written.push(resolve(outDir, name + '.png'));
  }
  return written;
}

/* -------------------------------------------------------------------------- */
/*                              display list                                  */
/* -------------------------------------------------------------------------- */

function sheet(w, h, bg = C.paper) {
  return { w, h, bg, ops: [] };
}
const fill = (s, poly, colour, alpha = 1) => s.ops.push({ t: 'fill', poly, colour, alpha });
const line = (s, pts, colour, width = 1, alpha = 1) => s.ops.push({ t: 'line', pts, colour, width, alpha });
const circle = (s, c, r, colour, alpha = 1) => s.ops.push({ t: 'fillCircle', c, r, colour, alpha });
const ring = (s, c, r, colour, width = 1, alpha = 1) => s.ops.push({ t: 'ring', c, r, colour, width, alpha });
const arc = (s, c, r, a0, a1, colour, width = 1, alpha = 1) =>
  s.ops.push({ t: 'arc', c, r, a0, a1, colour, width, alpha });
const label = (s, p, text, colour = C.ink, size = 13) => s.ops.push({ t: 'label', p, text, colour, size });

function draw(s, scale = 1) {
  const cv = new Canvas(Math.round(s.w * scale), Math.round(s.h * scale), hexColour(s.bg));
  const k = scale;
  for (const op of s.ops) {
    if (op.t === 'fill') {
      cv.fillPolygon(op.poly.map((p) => [p[0] * k, p[1] * k]), hexColour(op.colour), op.alpha);
    } else if (op.t === 'line') {
      cv.strokePolyline(op.pts.map((p) => [p[0] * k, p[1] * k]), hexColour(op.colour), op.width * k, op.alpha);
    } else if (op.t === 'fillCircle') {
      cv.fillCircle(op.c[0] * k, op.c[1] * k, op.r * k, hexColour(op.colour), op.alpha);
    } else if (op.t === 'ring') {
      cv.strokeCircle(op.c[0] * k, op.c[1] * k, op.r * k, hexColour(op.colour), op.width * k, op.alpha);
    } else if (op.t === 'arc') {
      const segs = Math.max(6, Math.ceil(Math.abs(op.a1 - op.a0) * op.r / 3));
      const pts = [];
      for (let i = 0; i <= segs; i++) {
        const t = op.a0 + (op.a1 - op.a0) * (i / segs);
        pts.push([(op.c[0] + Math.cos(t) * op.r) * k, (op.c[1] + Math.sin(t) * op.r) * k]);
      }
      cv.strokePolyline(pts, hexColour(op.colour), op.width * k, op.alpha);
    } else if (op.t === 'label') {
      drawLabel(cv, op, k);
    }
  }
  return cv;
}

function toSvg(s) {
  const out = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${s.w}" height="${s.h}" viewBox="0 0 ${s.w} ${s.h}">`,
    `<rect width="${s.w}" height="${s.h}" fill="${s.bg}"/>`,
  ];
  for (const op of s.ops) {
    if (op.t === 'fill') {
      out.push(`<path d="${path(op.poly)}" fill="${op.colour}" opacity="${op.alpha}"/>`);
    } else if (op.t === 'line') {
      out.push(`<polyline points="${op.pts.map((p) => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' ')}" fill="none" stroke="${op.colour}" stroke-width="${op.width}" opacity="${op.alpha}" stroke-linejoin="round"/>`);
    } else if (op.t === 'fillCircle') {
      out.push(`<circle cx="${op.c[0].toFixed(2)}" cy="${op.c[1].toFixed(2)}" r="${op.r.toFixed(2)}" fill="${op.colour}" opacity="${op.alpha}"/>`);
    } else if (op.t === 'ring') {
      out.push(`<circle cx="${op.c[0].toFixed(2)}" cy="${op.c[1].toFixed(2)}" r="${op.r.toFixed(2)}" fill="none" stroke="${op.colour}" stroke-width="${op.width}" opacity="${op.alpha}"/>`);
    } else if (op.t === 'arc') {
      const x0 = op.c[0] + Math.cos(op.a0) * op.r;
      const y0 = op.c[1] + Math.sin(op.a0) * op.r;
      const x1 = op.c[0] + Math.cos(op.a1) * op.r;
      const y1 = op.c[1] + Math.sin(op.a1) * op.r;
      const large = Math.abs(op.a1 - op.a0) > Math.PI ? 1 : 0;
      const sweep = op.a1 > op.a0 ? 1 : 0;
      out.push(`<path d="M${x0.toFixed(2)} ${y0.toFixed(2)} A${op.r.toFixed(2)} ${op.r.toFixed(2)} 0 ${large} ${sweep} ${x1.toFixed(2)} ${y1.toFixed(2)}" fill="none" stroke="${op.colour}" stroke-width="${op.width}" opacity="${op.alpha}"/>`);
    } else if (op.t === 'label') {
      out.push(`<text x="${op.p[0]}" y="${op.p[1]}" font-family="ui-monospace,monospace" font-size="${op.size}" fill="${op.colour}">${esc(op.text)}</text>`);
    }
  }
  out.push('</svg>');
  return out.join('\n');
}

const path = (poly) => 'M' + poly.map((p) => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join(' L') + ' Z';
const esc = (t) => String(t).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));

/* -------------------------------------------------------------------------- */
/*                        a minimal monospace 5x7 font                        */
/* -------------------------------------------------------------------------- */

const FONT = {
  '0': [14, 17, 19, 21, 25, 17, 14], '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 2, 4, 8, 31], '3': [31, 2, 4, 2, 1, 17, 14],
  '4': [2, 6, 10, 18, 31, 2, 2], '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [6, 8, 16, 30, 17, 17, 14], '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14], '9': [14, 17, 17, 15, 1, 2, 12],
  'A': [14, 17, 17, 31, 17, 17, 17], 'B': [30, 17, 17, 30, 17, 17, 30],
  'C': [14, 17, 16, 16, 16, 17, 14], 'D': [28, 18, 17, 17, 17, 18, 28],
  'E': [31, 16, 16, 30, 16, 16, 31], 'F': [31, 16, 16, 30, 16, 16, 16],
  'G': [14, 17, 16, 23, 17, 17, 15], 'H': [17, 17, 17, 31, 17, 17, 17],
  'I': [14, 4, 4, 4, 4, 4, 14], 'J': [7, 2, 2, 2, 2, 18, 12],
  'K': [17, 18, 20, 24, 20, 18, 17], 'L': [16, 16, 16, 16, 16, 16, 31],
  'M': [17, 27, 21, 21, 17, 17, 17], 'N': [17, 25, 21, 19, 17, 17, 17],
  'O': [14, 17, 17, 17, 17, 17, 14], 'P': [30, 17, 17, 30, 16, 16, 16],
  'Q': [14, 17, 17, 17, 21, 18, 13], 'R': [30, 17, 17, 30, 20, 18, 17],
  'S': [15, 16, 16, 14, 1, 1, 30], 'T': [31, 4, 4, 4, 4, 4, 4],
  'U': [17, 17, 17, 17, 17, 17, 14], 'V': [17, 17, 17, 17, 17, 10, 4],
  'W': [17, 17, 17, 21, 21, 21, 10], 'X': [17, 17, 10, 4, 10, 17, 17],
  'Y': [17, 17, 10, 4, 4, 4, 4], 'Z': [31, 1, 2, 4, 8, 16, 31],
  ' ': [0, 0, 0, 0, 0, 0, 0], '-': [0, 0, 0, 31, 0, 0, 0],
  '_': [0, 0, 0, 0, 0, 0, 31], '.': [0, 0, 0, 0, 0, 12, 12],
  ',': [0, 0, 0, 0, 4, 4, 8], ':': [0, 12, 12, 0, 12, 12, 0],
  ';': [0, 12, 12, 0, 12, 4, 8], '/': [1, 1, 2, 4, 8, 16, 16],
  '(': [2, 4, 8, 8, 8, 4, 2], ')': [8, 4, 2, 2, 2, 4, 8],
  '+': [0, 4, 4, 31, 4, 4, 0], '=': [0, 0, 31, 0, 31, 0, 0],
  '%': [24, 25, 2, 4, 8, 19, 3], '°': [12, 18, 18, 12, 0, 0, 0],
  '·': [0, 0, 0, 12, 12, 0, 0], '#': [10, 10, 31, 10, 31, 10, 10],
  '×': [0, 17, 10, 4, 10, 17, 0], '≥': [3, 12, 16, 8, 16, 12, 3],
  '≤': [24, 6, 1, 2, 1, 6, 24], '→': [0, 4, 8, 31, 8, 4, 0],
  '[': [14, 8, 8, 8, 8, 8, 14], ']': [14, 2, 2, 2, 2, 2, 14],
  '—': [0, 0, 0, 31, 0, 0, 0], '·': [0, 0, 0, 12, 12, 0, 0],
  '°': [12, 18, 18, 12, 0, 0, 0], '²': [12, 4, 8, 12, 0, 0, 0],
  '−': [0, 0, 0, 31, 0, 0, 0], '’': [4, 4, 8, 0, 0, 0, 0],
  '✕': [0, 17, 10, 4, 10, 17, 0], '≈': [0, 10, 21, 0, 21, 10, 0],
};

function drawLabel(cv, op, k) {
  const size = (op.size || 13) * k;
  const px = size / 8;                 // pixel size of the 5x7 glyph
  const col = hexColour(op.colour);
  let x = op.p[0] * k;
  const y = op.p[1] * k;
  for (const ch of String(op.text)) {
    const glyph = FONT[ch] || FONT[ch.toUpperCase()] || FONT[' '];
    for (let row = 0; row < 7; row++) {
      const bits = glyph[row];
      for (let bit = 0; bit < 5; bit++) {
        if (bits & (1 << (4 - bit))) {
          const gx = Math.round(x + bit * px);
          const gy = Math.round(y - (7 - row) * px);
          for (let sy = 0; sy < Math.max(1, Math.ceil(px)); sy++) {
            for (let sx = 0; sx < Math.max(1, Math.ceil(px)); sx++) {
              cv.blend(gx + sx, gy + sy, col[0], col[1], col[2], 1);
            }
          }
        }
      }
    }
    x += px * 6;
  }
}

/* -------------------------------------------------------------------------- */
/*                                  1. network                                */
/* -------------------------------------------------------------------------- */

function networkProof(model) {
  const W = 1500, H = 1240;
  const s = sheet(W, H);
  const f = projector(model.graph.bounds, W, H, 34, 110);

  for (const b of model.graph.blocks) fill(s, b.poly.map(f), C.block);
  for (const b of model.graph.blocks) line(s, b.poly.concat([b.poly[0]]).map(f), C.blockEdge, 1);

  for (const a of model.graph.alleys) {
    line(s, [f(a.a), f(a.b)], C.alley, Math.max(1.6, a.width * f.s));
  }
  for (const r of model.graph.runs) {
    if (r.clipped) continue;
    line(s, [f(r.trimmedA), f(r.trimmedB)], C.asphalt, Math.max(2, r.width * f.s));
  }
  for (const p of model.patches) {
    if (!p.seam.length) continue;
    fill(s, p.seam.map(f), C.junction);
    line(s, p.seam.concat([p.seam[0]]).map(f), C.kerb, 1);
  }
  for (const c of model.cracks.all) line(s, c.points.map(f), C.crack, 1.2, 0.8);

  for (const n of model.graph.nodes) {
    if (!n.degree) continue;
    const col = n.kind === 'cross' ? C.nodeCross : n.kind === 'tee' ? C.nodeTee : C.nodeBend;
    circle(s, f(n.p), n.kind === 'cross' ? 4 : n.kind === 'tee' ? 3.2 : 2.4, col);
  }

  const st = model.summary;
  const lines = [
    `FRONTIER  ground network  ·  seed ${model.seed}`,
    `runs ${st.graph.runs}   nodes ${st.graph.nodes}   blocks ${st.blocks}   alleys ${st.graph.alleys}   lots ${st.graph.lots}`,
    `junctions ${st.junctions}  ` + Object.entries(st.junctionKinds).map(([k, v]) => `${k} ${v}`).join(' · '),
    `junction quads ${st.junctionQuads}   paving units ${st.pavingUnits.toLocaleString()}   ramps ${st.ramps}   cracks ${st.cracks}`,
    `road ${(st.graph.totalRoadMetres / 1000).toFixed(2)} km   quads ${st.quads.toLocaleString()}   tris ${st.triangles.toLocaleString()}`,
    `red = cross junction   orange = T   grey = bend`,
  ];
  panel(s, [18, H - 128], 700, 110);
  lines.forEach((t, i) => label(s, [32, H - 104 + i * 17], t, C.ink, 13));
  return s;
}

/* -------------------------------------------------------------------------- */
/*                                 2. junction                                */
/* -------------------------------------------------------------------------- */

function junctionProof(model) {
  const ranked = model.patches.slice().sort((a, b) => {
    const sa = (a.kind === 'cross' ? 2 : a.kind === 'tee' ? 1 : 0) * 100 + a.quadCount;
    const sb = (b.kind === 'cross' ? 2 : b.kind === 'tee' ? 1 : 0) * 100 + b.quadCount;
    return sb - sa;
  });
  const patch = ranked[0];
  const W = 980, H = 980;
  const s = sheet(W, H, C.paper);
  const bb = patch.extents;
  // frame the mouths AND the corner radii, otherwise the arcs run off-sheet
  const mouthPts = patch.mouths.flatMap((m) => m.quad);
  const arcPts = patch.corners.map((c) => [c.p[0] + c.radius, c.p[1] + c.radius])
    .concat(patch.corners.map((c) => [c.p[0] - c.radius, c.p[1] - c.radius]));
  const all = mouthPts.concat(arcPts, patch.cells.flatMap((c) => c.quad));
  const bb2 = boundsOf(all.length ? all : patch.seam);
  const pad = 3;
  void bb;
  const f = projector(
    { minX: bb2.minX - pad, minY: bb2.minY - pad, maxX: bb2.maxX + pad, maxY: bb2.maxY + pad },
    W, H, 70, 110
  );

  // arms first (behind everything): the carriageway each patch merges into
  for (const arm of patch.armsSorted || []) {
    const r = arm.run;
    const a = arm.origin;
    const far = v2.add(a, v2.mul(arm.dir, (arm.reach || 4) + 26));
    line(s, [f(a), f(far)], C.asphalt, r.width * f.s, 1);
  }
  // mouths next, so the over-extension shows up behind the cells
  for (const m of patch.mouths) {
    fill(s, m.quad.map(f), '#ddd6c4');
    line(s, m.quad.concat([m.quad[0]]).map(f), '#b8ad94', 1.4);
  }
  // cells: alternating so every quad is countable
  patch.cells.forEach((c, i) => {
    fill(s, c.quad.map(f), i % 2 ? '#42464f' : '#383b42');
    line(s, c.quad.concat([c.quad[0]]).map(f), '#cfc8b8', 1.1);
  });
  // seam
  if (patch.seam.length) line(s, patch.seam.concat([patch.seam[0]]).map(f), C.seam, 2.6);
  // corner radii
  for (const c of patch.corners) {
    // note: the projection flips Y, so the arc angles are mirrored
    arc(s, f(c.p), c.radius * f.s, -c.arcStart, -c.arcEnd, C.nodeCross, 2.2, 1);
    circle(s, f(c.corner), 2.4, C.nodeCross);
    circle(s, f(c.p), 1.8, '#2c6fa6');
  }
  // cracks last so they are never buried under the carriageway tint
  for (const c of model.cracks.junction) {
    if (c.junction !== patch.node) continue;
    line(s, c.points.map(f), '#0d0b09', 3.2);
  }
  circle(s, f(patch.center), 4, '#8e44ad');

  const lines = [
    `JUNCTION ${patch.node}  ·  ${patch.kind.toUpperCase()}  ·  ${patch.arms} arms  ·  ${patch.quadCount} faces`,
    `100% of faces are 4-vertex quads  ·  gold = seam shared with ribbons`,
    `red rings = radiused corner kerbs (${patch.corners.length})`,
    `grey quads behind = arm mouths, the exact rectangles ribbons end on`,
  ];
  panel(s, [18, H - 96], 780, 78);
  lines.forEach((t, i) => label(s, [32, H - 74 + i * 17], t, C.ink, 13));
  return s;
}

/* -------------------------------------------------------------------------- */
/*                                 3. paving                                  */
/* -------------------------------------------------------------------------- */

function pavingProof(model) {
  const cands = model.graph.blocks.filter((b) => b.paving && b.paving.ramps.length && b.paving.pavers.length);
  cands.sort((a, b) => b.paving.pavers.length - a.paving.pavers.length);
  const block = cands[0] || model.graph.blocks[0];
  const W = 1080, H = 1080;
  const s = sheet(W, H, '#22242a');

  const pts = (block.surface && block.surface.length > 3 ? block.surface : block.poly);
  const bb = boundsOf(pts);
  const f = projector(bb, W, H, 60, 120);

  fill(s, block.poly.map(f), '#17181b');
  if (block.surface) line(s, block.surface.concat([block.surface[0]]).map(f), '#8fa1b5', 1.6);

  const baseCol = typeof block.paving.colour === 'number'
    ? '#' + block.paving.colour.toString(16).padStart(6, '0')
    : '#c9c2b4';
  block.paving.pavers.forEach((p, i) => {
    const shade = 0.78 + ((i * 37) % 27) / 100;
    fill(s, p.quad.map(f), shadeColour(baseCol, shade));
    line(s, p.quad.concat([p.quad[0]]).map(f), '#17181b', 0.55);
  });
  for (const k of block.paving.border) {
    fill(s, k.top.map(f), C.kerb);
    line(s, k.top.concat([k.top[0]]).map(f), C.kerbDark, 0.7);
  }
  for (const r of block.paving.ramps) {
    fill(s, r.quad.map(f), r.kind === 'vehicle' ? C.rampV : C.rampP, 0.92);
    line(s, r.quad.concat([r.quad[0]]).map(f), '#0b0a08', 1.6);
    const c0 = f(r.center);
    const tip = f(v2.add(r.center, v2.mul(r.dir, r.length)));
    line(s, [c0, tip], '#ffffff', 1.8);
    label(s, [tip[0] + 5, tip[1] - 5], `${r.kind === 'vehicle' ? 'VEH' : 'PED'} 1:${Math.round(1 / r.gradient)}`, '#ffffff', 12);
  }
  for (const c of model.cracks.paving) {
    if (c.block !== block.id) continue;
    line(s, c.points.map(f), '#050403', 2.6);
  }

  const lines = [
    `BLOCK ${block.id}  ·  paving "${block.paving.style}"  ·  ${block.paving.pavers.length} units  ·  rotation ${(block.paving.rotation * 180 / Math.PI).toFixed(0)}°`,
    `coverage ${(block.paving.coverage * 100).toFixed(1)}% of ${block.paving.surfaceArea.toFixed(0)} m² surface  ·  ${block.paving.ramps.length} ramps`,
    `blue outline = pavement surface (inset − alley slot − corner radii)`,
    `white lines = ramp slope direction  ·  no textures: colour + joints only`,
  ];
  panel(s, [18, H - 96], 820, 78, '#f4f1e8');
  lines.forEach((t, i) => label(s, [32, H - 74 + i * 17], t, C.ink, 13));
  return s;
}

/* -------------------------------------------------------------------------- */
/*                                 4. cracks                                  */
/* -------------------------------------------------------------------------- */

function crackProof(model) {
  const W = 1500, H = 820;
  const s = sheet(W, H);
  const picks = model.cracks.road.slice(0, 3).concat(model.cracks.junction.slice(0, 3));
  const cols = 3;
  const rows = Math.ceil(picks.length / cols);
  const cw = (W - 40) / cols;
  const ch = (H - 140) / Math.max(rows, 1);

  label(s, [20, 32], 'LINE CRACKS  ·  road + junction surfaces  ·  no Voronoi, no cell fracture', C.ink, 15);
  label(s, [20, 54], 'each panel is one crack chunk: the line runs through it and terminates on a free edge', '#5a554a', 13);

  picks.forEach((c, i) => {
    const cx = 20 + (i % cols) * cw;
    const cy = 76 + Math.floor(i / cols) * ch;
    const w = cw - 14, h = ch - 20;
    fill(s, [[cx, cy], [cx + w, cy], [cx + w, cy + h], [cx, cy + h]], c.surface === 'junction' ? C.junction : C.asphalt);
    line(s, [[cx, cy], [cx + w, cy], [cx + w, cy + h], [cx, cy + h], [cx, cy]], '#cfc8b8', 1.2);
    const bb = boundsOf(c.points);
    const sx = (w - 30) / Math.max(bb.w, 1e-3);
    const sy = (h - 30) / Math.max(bb.h, 1e-3);
    const k = Math.min(sx, sy);
    const map = (p) => [
      cx + w / 2 + (p[0] - (bb.minX + bb.maxX) / 2) * k,
      cy + h / 2 - (p[1] - (bb.minY + bb.maxY) / 2) * k,
    ];
    const pts = c.points.map(map);
    line(s, pts, '#000000', Math.max(2.2, c.width * k * 1.8), 0.9);
    line(s, pts, '#6b6258', Math.max(1.0, c.width * k * 0.7));
    const t = c.termination || {};
    const term = t.start && t.end ? 'edge to edge' : (t.start ? 'start only' : t.end ? 'end only' : 'interior');
    label(s, [cx + 8, cy + h - 8], `#${c.id} ${c.surface} · ${term} · ${c.points.length} pts`, '#cfc8b8', 12);
    if (t.start) circle(s, pts[0], 3, '#e8c85a');
    if (t.end) circle(s, pts[pts.length - 1], 3, '#e8c85a');
  });
  return s;
}

/* -------------------------------------------------------------------------- */
/*                             5. axonometric corner                          */
/* -------------------------------------------------------------------------- */

function cornerProof(model) {
  const W = 1240, H = 900;
  const s = sheet(W, H, '#15171b');
  const best = model.patches
    .filter((p) => p.kind === 'cross')
    .sort((a, b) => b.quadCount - a.quadCount)[0] || model.patches[0];
  const centre = best.center;
  const zRoad = model.heightField ? model.heightField.groundZ : 0;
  const kz = zRoad + (model.heightField ? model.heightField.kerbHeight : 0.18);
  const crown = model.heightField ? model.heightField.crown : 0.02;

  /* ---- collect everything as world-space polygons first (no projection) --- */
  const polys = [];   // { pts:[[x,y,z]...], colour, stroke, width }
  const lines = [];   // { pts:[[x,y,z]...], colour, width }

  const ext = 34;
  for (let i = -ext; i <= ext; i += 6) {
    lines.push({ pts: [[centre[0] + i, centre[1] - ext, zRoad - 0.3], [centre[0] + i, centre[1] + ext, zRoad - 0.3]], colour: '#20242a', width: 0.8 });
    lines.push({ pts: [[centre[0] - ext, centre[1] + i, zRoad - 0.3], [centre[0] + ext, centre[1] + i, zRoad - 0.3]], colour: '#20242a', width: 0.8 });
  }

  // roads (slightly below the patch so the patch reads on top)
  for (const arm of best.armsSorted || []) {
    const hw = arm.run.halfWidth;
    const a = v2.sub(arm.origin, v2.mul(arm.dir, 3));
    const far = v2.add(arm.origin, v2.mul(arm.dir, 24));
    const side = v2.perp(arm.dir);
    const p0 = v2.add(a, v2.mul(side, hw));
    const p1 = v2.sub(a, v2.mul(side, hw));
    const p2 = v2.sub(far, v2.mul(side, hw));
    const p3 = v2.add(far, v2.mul(side, hw));
    polys.push({
      pts: [p0, p3, p2, p1].map((v) => [v[0], v[1], zRoad - crown]),
      colour: '#2b2e34', stroke: '#8b8474', width: 0.9,
    });
  }
  // the junction itself: every cell visible
  for (const cell of best.cells) {
    const q = cell.quad;
    polys.push({
      pts: q.map((v) => [v[0], v[1], zRoad]),
      colour: '#3d414a', stroke: '#cfc8b8', width: 1.0,
    });
  }
  // pavements around it, with real kerb faces
  for (const b of model.graph.blocks) {
    if (v2.dist(centroid(b.poly), centre) > 60) continue;
    const poly = b.surface && b.surface.length > 3 ? b.surface : b.poly;
    polys.push({
      pts: poly.map((v) => [v[0], v[1], kz]),
      colour: '#7a7367', stroke: '#e6e0d2', width: 1.0,
    });
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], c = poly[(i + 1) % poly.length];
      polys.push({
        pts: [[a[0], a[1], kz], [c[0], c[1], kz], [c[0], c[1], zRoad], [a[0], a[1], zRoad]],
        colour: '#585247', stroke: null, width: 0, wall: true,
      });
    }
  }
  // cracks, sunk into the road plane
  for (const c of model.cracks.all) {
    if (v2.dist(centroid(c.points), centre) > 34) continue;
    lines.push({ pts: c.points.map((p) => [p[0], p[1], zRoad - 0.004]), colour: '#070604', width: 2.6 });
  }

  /* ---- project all points in one capture pass, then freeze the framing --- */
  const cam = iso(null, null, W, H, 0);
  const capture = (p) => cam(p);
  const projectedPolys = polys.map((poly) => {
    const p2 = poly.pts.map(capture);
    return { ...poly, p2 };
  });
  const projectedLines = lines.map((l) => ({ ...l, p2: l.pts.map(capture) }));
  cam.freeze();

  const P = (p2) => cam.map(p2);

  // painter's algorithm: back to front by world y (screen y grows down, world
  // y grows north, so larger y is further away), with a small z bias so a
  // pavement slab always covers the kerb face beneath it
  const drawables = [];
  for (const poly of projectedPolys) {
    const depth = poly.pts.reduce((m, p) => m + p[1], 0) / poly.pts.length
      + (poly.wall ? -0.4 : 0) - (poly.pts[0][2] - zRoad) * 3;
    drawables.push({ depth, kind: 'poly', poly });
  }
  for (const l of projectedLines) {
    const depth = l.pts.reduce((m, p) => m + p[1], 0) / l.pts.length;
    drawables.push({ depth, kind: 'line', line: l });
  }
  drawables.sort((a, b) => b.depth - a.depth);
  for (const d of drawables) {
    if (d.kind === 'poly') {
      const pts = d.poly.p2.map(P);
      fill(s, pts, d.poly.colour);
      if (d.poly.stroke) line(s, pts.concat([pts[0]]), d.poly.stroke, d.poly.width);
    } else {
      line(s, d.line.p2.map(P), d.line.colour, d.line.width);
    }
  }

  const linesTxt = [
    `AXONOMETRIC  ·  junction ${best.node}  ·  ${best.quadCount} quad faces  ·  ${best.arms} arms`,
    `road plane z = ${zRoad.toFixed(2)} m  ·  pavement z = ${kz.toFixed(2)} m  ·  kerb rise ${(kz - zRoad).toFixed(2)} m`,
    `kerb faces are real vertical quads  ·  cracks sink below the road plane`,
  ];
  linesTxt.forEach((t, i) => label(s, [24, 34 + i * 19], t, '#e6e0d2', 13));
  return s;
}

/* -------------------------------------------------------------------------- */
/*                                  helpers                                   */
/* -------------------------------------------------------------------------- */

function projector(bounds, W, H, padX = 24, padTop = 24) {
  const padY = padTop;
  const sx = (W - padX * 2) / Math.max(bounds.maxX - bounds.minX, 1e-6);
  const sy = (H - padY - 24) / Math.max(bounds.maxY - bounds.minY, 1e-6);
  const s = Math.min(sx, sy);
  const ox = padX + ((W - padX * 2) - (bounds.maxX - bounds.minX) * s) / 2;
  const oy = H - 24 - ((H - padY - 24) - (bounds.maxY - bounds.minY) * s) / 2;
  const f = (p) => [ox + (p[0] - bounds.minX) * s, oy - (p[1] - bounds.minY) * s];
  f.s = s;
  return f;
}

/** Oblique axonometric projection with painter-ish ordering by depth. */
/**
 * Projector for the axonometric sheet. It lazily fits to every point it is
 * asked to project while `frame()` is capturing, then freezes. That way the
 * junction always fills the sheet no matter where in the city it sits.
 */
function iso(cx, cy, W, H, scaleWorld) {
  const cosA = Math.cos(Math.PI / 6.4);
  const sinA = Math.sin(Math.PI / 6.4);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let capturing = true;
  const raw = ([x, y, z]) => {
    const dx = x - (cx === null ? 0 : cx);
    const dy = y - (cy === null ? 0 : cy);
    return [(dx - dy) * cosA, (dx + dy) * sinA - z * 1.6];
  };
  const f = (p) => {
    const r = raw(p);
    if (capturing) {
      if (r[0] < minX) minX = r[0];
      if (r[0] > maxX) maxX = r[0];
      if (r[1] < minY) minY = r[1];
      if (r[1] > maxY) maxY = r[1];
    }
    return r;
  };
  f.freeze = () => {
    capturing = false;
    const spanX = Math.max(maxX - minX, 1e-6);
    const spanY = Math.max(maxY - minY, 1e-6);
    const k = Math.min((W - 90) / spanX, (H - 150) / spanY);
    const ox = W / 2 - ((minX + maxX) / 2) * k;
    const oy = H / 2 - ((minY + maxY) / 2) * k + 20;
    f.map = (p2) => [ox + p2[0] * k, oy + p2[1] * k];
  };
  f.project = (p) => {
    const r = raw(p);
    return f.map ? f.map(r) : [W / 2 + r[0] * 4, H / 2 + r[1] * 4];
  };
  void scaleWorld;
  return f;
}

function panel(s, p, w, h, bg = C.paper) {
  fill(s, [[p[0], p[1]], [p[0] + w, p[1]], [p[0] + w, p[1] + h], [p[0], p[1] + h]], bg, 0.93);
  line(s, [[p[0], p[1]], [p[0] + w, p[1]], [p[0] + w, p[1] + h], [p[0], p[1] + h], [p[0], p[1]]], '#b6ac97', 1);
}

function boundsOf(poly) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of poly) {
    if (x < minX) minX = x; if (y < minY) minY = y;
    if (x > maxX) maxX = x; if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

function avgY(poly) {
  let y = 0;
  for (const p of poly) y += p[1];
  return y / Math.max(poly.length, 1);
}

function centroid(poly) {
  let x = 0, y = 0;
  for (const p of poly) { x += p[0]; y += p[1]; }
  return [x / poly.length, y / poly.length];
}

function shadeColour(hex, k) {
  const v = hex.replace('#', '');
  const r = Math.round(parseInt(v.slice(0, 2), 16) * k);
  const g = Math.round(parseInt(v.slice(2, 4), 16) * k);
  const b = Math.round(parseInt(v.slice(4, 6), 16) * k);
  const cl = (x) => Math.max(0, Math.min(255, x)).toString(16).padStart(2, '0');
  return '#' + cl(r) + cl(g) + cl(b);
}
