#!/usr/bin/env node
/* ============================================================================
   GroundNetwork/tests/stress.js
   Run the contract over a range of seeds. A generator that only works on its
   demo seed is not a generator, so this is the real gate.
   ==========================================================================*/
import { buildGroundNetwork } from '../src/core/build.js';
import { validateGround } from './validate.js';

const from = Number(process.argv[2] || 1);
const count = Number(process.argv[3] || 40);
const verbose = process.argv.includes('--verbose');

let failures = 0;
const t0 = Date.now();
let worstMs = 0;
let maxQuads = 0;
let totalSeeds = 0;

for (let seed = from; seed < from + count; seed++) {
  const t = Date.now();
  const model = buildGroundNetwork({ network: { seed } });
  const report = validateGround(model);
  const ms = Date.now() - t;
  worstMs = Math.max(worstMs, ms);
  maxQuads = Math.max(maxQuads, model.summary.quads);
  totalSeeds++;
  if (!report.ok) {
    failures++;
    const bad = report.checks.filter((c) => !c.ok);
    console.log(`seed ${seed}  FAIL  ${bad.map((c) => c.id + ' ' + c.detail).join(' | ')}`);
  } else if (verbose) {
    console.log(`seed ${seed}  ok  ${report.passed}/${report.total}  ` +
      `${model.summary.quads.toLocaleString()} quads  ${ms} ms`);
  }
}

const dt = ((Date.now() - t0) / 1000).toFixed(1);
console.log(`\n${totalSeeds - failures}/${totalSeeds} seeds pass all checks ` +
  `· worst build ${worstMs} ms · peak ${maxQuads.toLocaleString()} quads · ${dt}s total`);
process.exitCode = failures ? 1 : 0;
