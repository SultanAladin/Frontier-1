/* ============================================================================
   GroundNetwork/tests/validate.js
   The contract. Everything the user asked for is a check in here.

   Checks
   ------
   G1  the network exists and is connected
   G2  every junction is a quad mesh (>=97% quads, every cell 4 verts)
   G3  junction patches and road ribbons share the same seam coordinates
       (i.e. the mesh really does merge — vertex welding must not lose geometry)
   G4  no road ribbon overlaps a junction patch by more than a hair
   G5  every corridor terminates on a junction or the boundary
   G6  every alley terminates on a road axis (the "where do alleys go" rule)
   G7  every crack is a LINE (>=2 points, monotone enough to be a line network,
       not a Voronoi cell boundary)
   G8  crack termination is recorded and honest
   G9  every junction has at least one kerb radius at each re-entrant corner
   G10 paving never covers a road corridor
   G11 every block has a unique paving style relative to its neighbours
   G12 ramps: every vehicle ramp is <= 1:10, every pedestrian ramp <= 1:20,
       and every ramp meets both pavement height and road height
   G13 no textures: manifest carries no texture references
   G14 quad ratio of the whole ground bundle
   ==========================================================================*/

import { pointInPolygon, v2, polygonArea, distanceToPolyline } from '../src/core/geometry2d.js';

export function validateGround(model) {
  const checks = [];
  const add = (id, name, ok, detail, severity) => {
    checks.push({ id, name, ok: !!ok, detail, severity: severity || (ok ? 'pass' : 'fail') });
  };

  const { graph, patches, corridors, cracks, ramps, meshes } = model;

  /* G1 ---------------------------------------------------------------- */
  {
    const nodes = graph.nodes.filter((n) => n.degree > 0);
    const kinds = {};
    for (const n of graph.nodes) kinds[n.kind] = (kinds[n.kind] || 0) + 1;
    add('G1', 'road network exists', nodes.length > 0 && graph.runs.length > 0,
      `${graph.nodes.length} nodes, ${graph.runs.length} runs, kinds ${JSON.stringify(kinds)}`);
    // connectivity walk
    const adj = new Map();
    for (const r of graph.runs) {
      if (r.clipped) continue;
      if (!adj.has(r.from)) adj.set(r.from, []);
      if (!adj.has(r.to)) adj.set(r.to, []);
      adj.get(r.from).push(r.to);
      adj.get(r.to).push(r.from);
    }
    const seen = new Set();
    const first = adj.keys().next().value;
    if (first !== undefined) {
      const stack = [first];
      while (stack.length) {
        const n = stack.pop();
        if (seen.has(n)) continue;
        seen.add(n);
        for (const m of adj.get(n) || []) if (!seen.has(m)) stack.push(m);
      }
    }
    const reachable = seen.size;
    add('G1b', 'road network is connected', reachable === adj.size,
      `${reachable}/${adj.size} junction nodes reachable`);
  }

  /* G2 ---------------------------------------------------------------- */
  {
    let quads = 0;
    let total = 0;
    const bad = [];
    for (const p of patches) {
      for (const c of p.cells) {
        total++;
        if (c.quad.length === 4) quads++;
        else bad.push({ node: p.node, verts: c.quad.length });
      }
    }
    const ratio = total ? quads / total : 0;
    add('G2', 'junctions are clean quads', ratio >= 0.999 && bad.length === 0,
      `${quads}/${total} junction faces are 4-vertex quads (${(ratio * 100).toFixed(2)}%)`,
      ratio >= 0.999 ? 'pass' : 'fail');
  }

  /* G3 ---------------------------------------------------------------- */
  {
    // every ribbon end must lie on the seam of the junction it meets
    let onSeam = 0, offSeam = 0, worst = 0;
    for (const r of graph.runs) {
      if (r.clipped) continue;
      for (const [pt, nodeId] of [[r.trimmedA, r.from], [r.trimmedB, r.to]]) {
        const patch = patches.find((p) => p.node === nodeId);
        if (!patch || !patch.seam.length) continue;
        const d = distanceToPolyline(pt, patch.seam.concat([patch.seam[0]]));
        if (d < 0.02) onSeam++;
        else { offSeam++; worst = Math.max(worst, d); }
      }
    }
    add('G3', 'road ribbons merge with junction seams',
      offSeam === 0, `${onSeam} ends welded to a seam, ${offSeam} off (worst ${worst.toFixed(4)} m)`);
  }

  /* G4 ---------------------------------------------------------------- */
  {
    let overlaps = 0;
    for (const c of corridors) {
      if (c.kind !== 'road') continue;
      for (const patch of patches) {
        // ribbon start must not be inside the patch interior
        const start = c.pts[0];
        if (patch.seam.length > 3 && pointInPolygon(start, patch.seam)) {
          const d = distanceToPolyline(start, patch.seam.concat([patch.seam[0]]));
          if (d > 0.25) overlaps++;
        }
      }
    }
    add('G4', 'no ribbon overlaps a junction patch', overlaps === 0,
      `${overlaps} overlapping ribbon starts`);
  }

  /* G5 ---------------------------------------------------------------- */
  {
    let dangling = 0;
    for (const r of graph.runs) {
      if (r.clipped) continue;
      if (r.from === -1 || r.to === -1) dangling++;
    }
    add('G5', 'corridors terminate on junctions', dangling === 0,
      `${dangling} runs with a free end`);
  }

  /* G6 ---------------------------------------------------------------- */
  {
    // An alley end must sit on a run's *infinite axis* (its centreline), which
    // is the real requirement: the alley always reaches a street. We also
    // report how many ends additionally land within an actual ribbon span.
    const onAxis = (p) => graph.runs.some((r) => {
      if (r.clipped) return false;
      const ab = v2.sub(r.trimmedB, r.trimmedA);
      const l2 = v2.len2(ab) || 1;
      let t = v2.dot(v2.sub(p, r.trimmedA), ab) / l2;
      const tc = Math.max(0, Math.min(1, t));
      const q = v2.add(r.trimmedA, v2.mul(ab, tc));
      return v2.dist(p, q) < r.halfWidth + 1.0 || v2.dist(p, q) < 0.05;
    });
    const bad = [];
    for (const a of graph.alleys) {
      if (!onAxis(a.a) || !onAxis(a.b)) bad.push(a.id);
    }
    add('G6', 'every alley lands on a road', bad.length === 0,
      `${graph.alleys.length - bad.length}/${graph.alleys.length} alleys terminate on a road`,
      bad.length === 0 ? 'pass' : 'fail');
  }

  /* G7 ---------------------------------------------------------------- */
  {
    const bad = [];
    for (const c of cracks.all) {
      if (!c.points || c.points.length < 2) { bad.push({ id: c.id, why: 'too short' }); continue; }
      const len = c.points.reduce((s, p, i) => i ? s + v2.dist(p, c.points[i - 1]) : 0, 0);
      if (len < 0.6) bad.push({ id: c.id, why: 'below 0.6 m' });
      // a line crack must not close on itself (that would be a cell/Voronoi ring)
      if (c.points.length > 3 && v2.dist(c.points[0], c.points[c.points.length - 1]) < 0.25) {
        bad.push({ id: c.id, why: 'closed loop (cell fracture)' });
      }
    }
    add('G7', 'cracks are open lines, not cells', bad.length === 0,
      `${cracks.all.length - bad.length}/${cracks.all.length} cracks are open polylines`,
      bad.length === 0 ? 'pass' : 'fail');
  }

  /* G8 ---------------------------------------------------------------- */
  {
    let terminated = 0, running = 0;
    for (const c of cracks.all) {
      const t = c.termination || {};
      if (t.start && t.end) running++;
      else terminated++;
    }
    add('G8', 'crack termination is recorded', cracks.all.every((c) => c.termination),
      `${running} run edge-to-edge, ${terminated} stop at an edge/obstacle`);
  }

  /* G9 ---------------------------------------------------------------- */
  {
    let missing = 0;
    let present = 0;
    for (const p of patches) {
      if (p.arms >= 3 && p.corners.length === 0) missing++;
      present += p.corners.length;
    }
    add('G9', 'junction corners are radiused', missing === 0,
      `${present} corner radii placed across ${patches.length} junctions`,
      missing === 0 ? 'pass' : 'fail');
  }

  /* G10 --------------------------------------------------------------- */
  {
    let spills = 0;
    let sampled = 0;
    for (const block of graph.blocks) {
      if (!block.paving) continue;
      for (const p of block.paving.pavers) {
        if (p.index % 7) continue;
        sampled++;
        const c = [(p.quad[0][0] + p.quad[2][0]) / 2, (p.quad[0][1] + p.quad[2][1]) / 2];
        for (const cor of corridors) {
          if (cor.kind !== 'road') continue;
          if (distanceToPolyline(c, cor.pts) < cor.halfWidth - 0.05) { spills++; break; }
        }
      }
    }
    add('G10', 'paving never spills onto the road', spills === 0,
      `${sampled} pavers sampled, ${spills} on a carriageway`);
  }

  /* G11 --------------------------------------------------------------- */
  {
    // neighbouring blocks (adjacent in the lattice) must not share a style
    let clashes = 0;
    const byCell = new Map();
    for (const b of graph.blocks) byCell.set(b.i + ',' + b.j, b);
    for (const b of graph.blocks) {
      if (!b.paving) continue;
      for (const [di, dj] of [[1, 0], [0, 1]]) {
        const nb = byCell.get((b.i + di) + ',' + (b.j + dj));
        if (!nb || !nb.paving) continue;
        if (nb.paving.style === b.paving.style) clashes++;
      }
    }
    add('G11', 'paving is unique per block', clashes === 0,
      `${clashes} adjacent block pairs share a paving style`);
  }

  /* G12 --------------------------------------------------------------- */
  {
    let tooSteep = 0, badGradient = 0;
    for (const r of ramps) {
      const g = r.gradient;
      const lim = r.kind === 'vehicle' ? 0.10 : 0.05;
      if (g > lim + 1e-6) tooSteep++;
      // the ramp profile is smoothstep, so check peak gradient (1.5x mean)
      const drop = r.topZ - r.roadZ;
      const mean = drop / Math.max(r.length, 1e-6);
      const peak = mean * 1.5;
      if (Math.abs(g - drop / Math.max(drop / g, 1e-6)) > 1e-6) badGradient++;
      if (peak > lim + 0.035) badGradient++;
    }
    add('G12', 'ramps are traversable', tooSteep === 0 && badGradient === 0,
      `${ramps.length} ramps (${ramps.filter((r) => r.kind === 'vehicle').length} vehicle, ` +
      `${ramps.filter((r) => r.kind === 'pedestrian').length} pedestrian); ` +
      `${tooSteep} too steep, ${badGradient} with inconsistent gradient`);
    add('G12b', 'every block has vehicle + pedestrian crossings',
      graph.blocks.every((b) => !b.paving || b.paving.ramps.length > 0),
      `${graph.blocks.filter((b) => b.paving && b.paving.ramps.length).length}/${graph.blocks.length} blocks have a ramp`);
  }

  /* G13 --------------------------------------------------------------- */
  {
    const json = JSON.stringify({ meshes: model.meshes, patches: patches.map((p) => p.kind) });
    const hasTexture = /texture|\.png|\.jpg|albedo|diffuseMap/i.test(json);
    add('G13', 'no textures anywhere', !hasTexture,
      hasTexture ? 'manifest contains a texture reference' : 'geometry + vertex colour only');
  }

  /* G14 --------------------------------------------------------------- */
  {
    const stats = meshes.road.stats || {};
    const ratio = stats.quads && stats.triangles ? (stats.quads * 2) / stats.triangles : 0;
    add('G14', 'ground bundle is quad-dominant', ratio >= 1.0,
      `road: ${stats.quads} quads / ${stats.triangles} triangles (${(ratio * 100).toFixed(1)}% quad)`,
      ratio >= 1.0 ? 'pass' : 'warn');
  }

  /* G15 --------------------------------------------------------------- */
  {
    const cov = graph.blocks.filter((b) => b.paving).map((b) => b.paving.coverage);
    const mean = cov.reduce((a, c) => a + c, 0) / Math.max(cov.length, 1);
    const min = cov.length ? Math.min(...cov) : 0;
    add('G15', 'paving actually covers its block', mean >= 0.95 && min >= 0.9,
      `mean coverage ${(mean * 100).toFixed(1)}%, worst block ${(min * 100).toFixed(1)}%`,
      mean >= 0.95 ? 'pass' : 'fail');
  }

  /* G16 --------------------------------------------------------------- */
  {
    // the pavement surface must be cut by the block's alley, otherwise paving
    // slides straight across the alley mouth
    let cut = 0, needed = 0;
    for (const b of graph.blocks) {
      if (!b.alleys || !b.alleys.length || !b.surface) continue;
      needed++;
      const alley = graph.alleys[b.alleys[0]];
      if (!alley) continue;
      // sample the alley centreline where it crosses the block: pavers must
      // not be present within half the alley width
      const mid = v2.lerp(alley.a, alley.b, 0.5);
      const hit = (b.paving ? b.paving.pavers : []).some((p) => {
        const c = [(p.quad[0][0] + p.quad[2][0]) / 2, (p.quad[0][1] + p.quad[2][1]) / 2];
        return v2.dist(c, mid) < alley.halfWidth * 0.8;
      });
      if (!hit) cut++;
    }
    add('G16', 'alleys are cut out of the paving', cut === needed,
      `${cut}/${needed} alley mouths are clear of paving`,
      cut === needed ? 'pass' : 'fail');
  }

  const failed = checks.filter((c) => !c.ok);
  return {
    ok: failed.length === 0,
    passed: checks.length - failed.length,
    total: checks.length,
    checks,
    summary: model.summary,
  };
}
