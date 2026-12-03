// Headless smoke test for level 2 sim (no DOM/GPU).
// Usage: node test/smoke.mjs
import { buildLevel, buildUnitBox, buildUnitCylinder, buildUnitSphere } from '../level2/src/builder.js';
import { Simulation } from '../level2/src/sim.js';
import { pathLength, START_S, FINISH_S } from '../level2/src/level.js';

let failures = 0;
function assert(cond, msg) {
  if (!cond) { failures++; console.error('FAIL:', msg); }
}

const t0 = Date.now();
const level = buildLevel();
console.log(`built level in ${Date.now() - t0}ms — static verts ${level.static.vc}`);

const sim = new Simulation(level.fixtures);
assert(sim.crates.length > 80, `crate count ${sim.crates.length}`);
assert(sim.locks.length === 4, `locks ${sim.locks.length}`);
assert(sim.sections.length === 6, `sections ${sim.sections.length}`);

const dt = 1 / 30;
let steps = 0;
const MAX = 30 * 60 * 5; // 5 simulated minutes at 30fps
let maxRacerProg = 0;
let finishes = 0;
const stateSeen = new Set();
const secStates = new Set();
let breachSeen = 0, detachSeen = 0;

while (steps < MAX) {
  // camera drifts down the corridor so fog/pressure/dust follow
  sim.camS = Math.min(pathLength() - 10, 40 + steps * dt * 12);
  sim.step(dt);
  steps++;

  if (steps % 60 === 0) {
    // periodic sanity
    for (const r of sim.racers) {
      assert(Number.isFinite(r.s) && Number.isFinite(r.lat) && Number.isFinite(r.v), `racer ${r.name} NaN at step ${steps}`);
      maxRacerProg = Math.max(maxRacerProg, r.s / pathLength());
      stateSeen.add(r.state);
      if (r.state === 'finished') finishes++;
    }
    for (const c of sim.crates) {
      if (!Number.isFinite(c.pos[0]) || !Number.isFinite(c.pos[1]) || !Number.isFinite(c.pos[2])) {
        assert(false, `crate NaN at step ${steps}`); break;
      }
    }
    for (const sec of sim.sections) {
      secStates.add(sec.state);
      assert(Number.isFinite(sec.angle) && Number.isFinite(sec.offset[0]), `section NaN step ${steps}`);
    }
    for (const b of sim.breaches) if (b.breached) breachSeen++;
    for (const pl of sim.plates) if (pl.state !== 'attached') detachSeen++;
    assert(sim.pIn.n <= sim.pIn.max, 'pIn over cap');
    assert(sim.pOut.n <= sim.pOut.max, 'pOut over cap');
    assert(sim.shipBoxes.count <= sim.shipBoxes.max, 'shipBoxes over cap');
    assert(sim.worldBoxes.count <= sim.worldBoxes.max, 'worldBoxes over cap');
    assert(sim.shipRoot.every(Number.isFinite), 'shipRoot NaN');
    for (const L of sim.lights) assert(Number.isFinite(L.p[0]) && Number.isFinite(L.inten), 'light NaN');
  }
}

console.log(`simulated ${steps} steps (${(steps * dt).toFixed(0)}s) in ${Date.now() - t0}ms total`);
console.log('racer states seen:', [...stateSeen].join(','));
console.log('section states seen:', [...secStates].join(','));
console.log('max racer progress:', (maxRacerProg * 100).toFixed(1) + '%', ' finish events:', finishes);
console.log('breach-frames sampled:', breachSeen, ' plate-detach samples:', detachSeen);
console.log('hull:', sim.hull.toFixed(1), ' breaches triggered:', sim.breachCount, ' explosions:', sim.explosionCount);
console.log('particles now: in', sim.pIn.n, 'out', sim.pOut.n, ' instances: ship', sim.shipBoxes.count, 'world', sim.worldBoxes.count);
console.log('feed sample:', sim.feed.slice(-6).map(f => f.msg));

assert(maxRacerProg > 0.5, 'racers should progress past 50% in 5 min');
assert(finishes >= 3, 'some racers should finish within 5 min');
assert(stateSeen.has('race'), 'racers should be racing');
assert(secStates.size >= 2, 'sections should change state');
assert(sim.breachCount > 0, 'some breach should have triggered');

// unit primitives
const box = buildUnitBox(), cyl = buildUnitCylinder(), sph = buildUnitSphere();
assert(box.vc === 24 && cyl.vc > 50 && sph.vc > 300, 'primitives built');

console.log(failures === 0 ? '\nALL SMOKE TESTS PASSED' : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);