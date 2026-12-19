#!/usr/bin/env node
/**
 * Frontier Racing - headless verification harness.
 *
 * Extracts the <script> block from index.html, runs it in a Node VM with a
 * stubbed `window` (TEST_MODE), and exercises the same physics, AI and track
 * code the browser runs. No WebGL / DOM involved, so this proves simulation
 * behaviour only (lap times, stability, NaN-freedom), not pixels.
 *
 *   node Experimental/RacingGame/verify.cjs
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const match = html.match(/<script>\n([\s\S]*)\n<\/script>/);
if (!match) throw new Error("script block not found");
const source = match[1];

const sandbox = {
  console, Math, Date, JSON, Set, Map, isFinite, isNaN, parseFloat, parseInt,
  Float32Array, Uint32Array, performance: { now: () => Date.now() },
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.window.__RACE_TEST__ = true;
vm.createContext(sandbox);
vm.runInContext(source, sandbox, { filename: "index.html#script" });
const RACE = sandbox.RACE;
if (!RACE) throw new Error("RACE test hook missing (is TEST_MODE wired up?)");

const track = RACE.buildTrack();
const DT = 1 / 240;
let minRadius = Infinity;
for (let i = 0; i < track.count; i++) {
  const k = Math.abs(track.curvature[i]);
  if (k > 1e-7) minRadius = Math.min(minRadius, 1 / k);
}
const heights = track.pos.map((p) => p[1]);

/* an endless straight so acceleration / braking are measured without corners */
const N = 4000;
const straight = {
  count: N, halfWidth: 7.4,
  pos: Array.from({ length: N }, (_, i) => [0, 0, i * 20]),
  right: Array.from({ length: N }, () => [1, 0, 0]),
  up: Array.from({ length: N }, () => [0, 1, 0]),
  tangent: Array.from({ length: N }, () => [0, 0, 1]),
  curvature: new Array(N).fill(0),
  dist: Array.from({ length: N }, (_, i) => i * 20),
  total: N * 20, offset: new Array(N).fill(0), speed: new Array(N).fill(94),
  locate: () => ({ index: 0, lateral: 0, distance: 0, s: 0 }),
  heightAt: () => 0,
  linePoint: (i, extra = 0) => [extra, 0.06, i * 20],
  sample: () => [0, 0, 0],
};

function accelRun() {
  const car = new RACE.Car({ name: "accel", color: [1, 0, 0], skill: 1 });
  car.x = 0; car.y = 0; car.z = 0; car.yaw = 0;
  const marks = {}; let top = 0, t = 0;
  while (t < 60) {
    car.step(DT, { steer: 0, throttle: 1, brake: 0, handbrake: 0 }, straight, [car]);
    t += DT;
    const kmh = car.speed * 3.6;
    top = Math.max(top, kmh);
    for (const m of [60, 100, 200]) if (!marks[m] && kmh >= m) marks[m] = +t.toFixed(2);
  }
  return { marks, top: +top.toFixed(1), gear: car.gear };
}

function brakeRun() {
  const car = new RACE.Car({ name: "brake", color: [0, 1, 0] });
  car.x = 0; car.y = 0; car.z = 0; car.yaw = 0; car.vLong = 300 / 3.6; car.gear = 6; car.rpm = 7000;
  let t = 0, d = 0;
  while (car.speed > 0.4 && t < 30) {
    const z = car.z;
    car.step(DT, { steer: 0, throttle: 0, brake: 1, handbrake: 0 }, straight, [car]);
    d += Math.abs(car.z - z); t += DT;
  }
  return { time: +t.toFixed(2), distance: +d.toFixed(1) };
}

/* skid-pad test: 115 km/h, full lock, measure the lateral g the tyres actually deliver */
function lateralRun() {
  const car = new RACE.Car({ name: "grip", color: [0, 0, 1] });
  car.x = 0; car.y = 0; car.z = 0; car.yaw = 0; car.vLong = 32;
  let peak = 0, window = [], sustained = 0;
  for (let i = 0; i < 240 * 4; i++) {
    car.step(DT, { steer: 1, throttle: 0.45, brake: 0, handbrake: 0 }, straight, [car]);
    const g = Math.abs(car.aLat) / 9.81;
    peak = Math.max(peak, g);
    window.push(g);
    if (window.length > 120) window.shift();
    sustained = Math.max(sustained, window.reduce((a, b) => a + b, 0) / window.length);
  }
  return { peak: +peak.toFixed(2), sustained: +sustained.toFixed(2) };
}

const accel = accelRun();
const brake = brakeRun();
const grip = lateralRun();
const race = RACE.testRun(240);

const report = {
  track: {
    lengthM: +track.total.toFixed(1),
    centrelineSamples: track.count,
    roadWidthM: track.halfWidth * 2,
    minCornerRadiusM: +minRadius.toFixed(1),
    elevationM: +(Math.max(...heights) - Math.min(...heights)).toFixed(2),
    cornersModelled: track.count, sectors: 3,
  },
  car: {
    zeroTo60kmh: accel.marks[60], zeroTo100kmh: accel.marks[100], zeroTo200kmh: accel.marks[200],
    topSpeedIn60s: accel.top, gears: 6,
    brake300To0: brake,
    lateralG: grip,
  },
  race: {
    simulatedSeconds: race.seconds, laps: race.totalLapsIntended, cars: race.cars.length,
    nanDetected: race.nan, offTrackPercent: +(race.offTrackFraction * 100).toFixed(1),
    barrierContacts: race.wallHits, maxSpeedKmh: +race.maxSpeedKmh.toFixed(1),
    results: race.cars.map((c) => ({
      pos: c.position, name: c.name, bestLap: c.bestLap ? +c.bestLap.toFixed(3) : null,
      lapTimes: c.lapTimes.map((t) => +t.toFixed(2)), tyre: Math.round(c.wear * 100) + "%", fuel: Math.round(c.fuel * 100) + "%",
    })),
  },
};
console.log(JSON.stringify(report, null, 2));

const failures = [];
if (report.race.nanDetected) failures.push("NaN in simulation state");
if (report.race.results.some((r) => r.bestLap == null)) failures.push("a car never completed a timed lap");
if (report.race.offTrackPercent > 5) failures.push("cars leave the track too often");
if (!(report.car.zeroTo100kmh > 0 && report.car.zeroTo100kmh < 6)) failures.push("0-100 km/h outside a realistic window");
if (!(report.car.lateralG.sustained > 1.0)) failures.push("sustained lateral grip below 1 g");
console.log(failures.length ? "\nFAILURES: " + failures.join("; ") : "\nALL CHECKS PASSED");
process.exit(failures.length ? 1 : 0);
