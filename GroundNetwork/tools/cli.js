#!/usr/bin/env node
/* GroundNetwork/tools/cli.js — build + validate the ground network headlessly. */
import { buildGroundNetwork } from '../src/core/build.js';
import { validateGround } from '../tests/validate.js';
import { writeProofs } from '../view/proof.js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) out[k] = true;
      else { out[k] = isNaN(Number(next)) ? next : Number(next); i++; }
    } else out._.push(a);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const cmd = args._[0] || 'build';

const network = {
  seed: args.seed ?? 1337,
  sizeX: args.sizeX ?? 620,
  sizeY: args.sizeY ?? 520,
  arterialCount: args.arterialCount ?? 3,
  alleyDensity: args.alleyDensity ?? 0.55,
};
const paving = { coarse: !args.fine, rampsPerBlock: args.ramps ?? 2, pedRampsPerBlock: args.pedRamps ?? 3 };
const cracks = { enabled: args.noCracks ? false : true, junctionDensity: args.crackDensity ?? 0.5 };

const t0 = Date.now();
const model = buildGroundNetwork({ network, paving, cracks });
const t1 = Date.now();

const report = validateGround(model);
const outDir = resolve(root, 'out');
mkdirSync(outDir, { recursive: true });

if (cmd === 'build' || cmd === 'all') {
  // ground.json is the full renderable bundle (meshes included) and is large.
  // Only write it when asked for explicitly, so a normal build stays light.
  if (args.json) {
    writeFileSync(resolve(outDir, 'ground.json'), JSON.stringify(serialize(model), null, 0));
  }
  writeFileSync(resolve(outDir, 'manifest.json'), JSON.stringify(manifest(model), null, 2));
  const proofs = writeProofs(model, outDir);
  console.log(`built in ${t1 - t0} ms`);
  console.log(JSON.stringify(model.summary, null, 2));
  console.log('proofs:', proofs.join(', '));
}

console.log(JSON.stringify(report, null, 2));
if (cmd === 'validate') {
  writeFileSync(resolve(outDir, 'validation.json'), JSON.stringify(report, null, 2));
}
if (!report.ok && (cmd === 'validate' || cmd === 'all')) process.exitCode = 1;

/** Light, human-readable summary of everything the level needs to consume. */
function manifest(m) {
  return {
    version: m.version,
    seed: m.seed,
    config: m.config,
    summary: m.summary,
    bounds: m.graph.bounds,
    meshes: Object.fromEntries(Object.entries(m.meshes).map(([k, v]) => [k, v.stats])),
    blocks: m.graph.blocks.map((b) => ({
      id: b.id, i: b.i, j: b.j,
      style: b.style || null,
      paving: b.paving ? {
        style: b.paving.style, units: b.paving.pavers.length,
        unitSize: b.paving.unitSize, rotationDeg: +(b.paving.rotation * 180 / Math.PI).toFixed(2),
        coverage: +b.paving.coverage.toFixed(4),
        ramps: b.paving.ramps.map((r) => ({
          kind: r.kind, gradient: +r.gradient.toFixed(4),
          length: +r.length.toFixed(2), width: +(r.halfSpan * 2).toFixed(2),
          centre: r.center.map((v) => +v.toFixed(2)), slopeDir: r.dir.map((v) => +v.toFixed(3)),
        })),
      } : null,
      area: +b.area.toFixed(1),
      lots: b.lots.length,
    })),
    cracks: {
      total: m.cracks.all.length,
      bySurface: {
        road: m.cracks.road.length,
        junction: m.cracks.junction.length,
        paving: m.cracks.paving.length,
      },
    },
  };
}

function serialize(m) {
  // strip the height field's function-free state and the circular node links
  return {
    version: m.version,
    seed: m.seed,
    config: m.config,
    summary: m.summary,
    graph: {
      bounds: m.graph.bounds,
      stats: m.graph.stats,
      nodes: m.graph.nodes.map((n) => ({
        id: n.id, p: n.p, kind: n.kind, degree: n.degree,
        arms: n.arms.map((a) => ({ runId: a.runId, dir: a.dir, end: a.end, width: a.run.width })),
        patch: n.patch ? { kind: n.patch.kind, quadCount: n.patch.quadCount, seam: n.patch.seam } : null,
      })),
      runs: m.graph.runs.map((r) => ({
        id: r.id, orient: r.orient, cls: r.cls, width: r.width,
        a: r.a, b: r.b, trimmedA: r.trimmedA, trimmedB: r.trimmedB, length: r.length,
        from: r.from, to: r.to,
      })),
      blocks: m.graph.blocks.map((b) => ({
        id: b.id, i: b.i, j: b.j, poly: b.poly, area: b.area,
        style: b.paving ? b.paving.style : null,
        pavingUnits: b.paving ? b.paving.pavers.length : 0,
        ramps: b.paving ? b.paving.ramps.length : 0,
        lots: b.lots.length,
      })),
      alleys: m.graph.alleys.map((a) => ({ id: a.id, a: a.a, b: a.b, width: a.width, blockId: a.blockId })),
    },
    patches: m.patches.map((p) => ({
      node: p.node, kind: p.kind, quadCount: p.quadCount, seam: p.seam, extents: p.extents,
      cells: p.cells.map((c) => ({ quad: c.quad, u: c.u, v: c.v })),
      corners: p.corners.map((c) => ({ p: c.p, radius: c.radius })),
    })),
    cracks: m.cracks.all.map((c) => ({
      id: c.id, surface: c.surface, points: c.points, width: c.width, depth: c.depth,
      through: c.through, termination: c.termination,
    })),
    ramps: m.ramps.map((r) => ({
      kind: r.kind, blockId: r.blockId, center: r.center, dir: r.dir, along: r.along,
      length: r.length, halfSpan: r.halfSpan, gradient: r.gradient, quad: r.quad,
    })),
    meshes: m.meshes,
  };
}
