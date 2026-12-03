// ============================================================================
// level.js — LEVEL 2 "LEVIATHAN-9" layout data.
// The megaship runs along local +Z (ship-local space). Everything (corridor,
// hull, cargo, racers) lives in ship-local space; the whole ship is rotated by
// a root transform (tumble / bank) at render time. The external world
// (Earth, stars, debris) lives in world space.
//
// Pure data + math (no DOM/GPU) — unit-testable in Node.
// ============================================================================

import {
  catmullRom, v3norm, v3cross, v3sub, v3len, clamp, lerp, smoothstep,
} from './mathx.js';

// ---------------------------------------------------------------- path ----
// Control points of the ship centerline (ship-local). Gentle curves so the
// frame "up" can stay world-up projected (no roll singularities).
export const PATH_POINTS = [
  [0, 0, -60],
  [0, 0, 120],
  [0, 0, 300],
  [8, 1, 520],
  [-6, 3, 760],
  [8, -2, 980],
  [2, 2, 1170],
  [-6, -4, 1420],
  [4, -8, 1660],
  [-4, -2, 1900],
  [0, 2, 2120],
  [0, 4, 2460],
];

export const DS = 4;                 // uniform sampling step along path
const FRAMES = [];                   // cached sampled frames (s = i * DS exactly)

function frameFromTan(p, tan, s) {
  // right-handed basis: right = up x tan, up = tan x right  (det = +1)
  const right = v3norm(v3cross([0, 1, 0], tan));
  const up = v3norm(v3cross(tan, right));
  return { p, t: tan, r: right, u: up, s };
}

function buildFrames() {
  if (FRAMES.length) return FRAMES;
  const P = PATH_POINTS;
  const ext = [P[0], ...P, P[P.length - 1]];
  // dense sample of the whole spline
  const fine = [];
  for (let i = 1; i < ext.length - 2; i++) {
    const p0 = ext[i - 1], p1 = ext[i], p2 = ext[i + 1], p3 = ext[i + 2];
    const steps = 160;
    for (let k = 0; k < steps; k++) {
      fine.push(catmullRom(p0, p1, p2, p3, k / steps));
    }
  }
  fine.push(catmullRom(ext[ext.length - 3], ext[ext.length - 2], ext[ext.length - 1], ext[ext.length - 1], 1));

  // walk with exact arc-length emission every DS
  let acc = 0;
  FRAMES.push(frameFromTan(fine[0].slice(), v3norm(v3sub(fine[1], fine[0])), 0));
  for (let k = 1; k < fine.length; k++) {
    let a = fine[k - 1];
    const b = fine[k];
    let d = v3len(v3sub(b, a));
    if (d < 1e-9) continue;
    const tdir = v3norm(v3sub(b, a));
    while (acc + d >= DS) {
      const need = DS - acc;
      const tt = need / d;
      const p = [lerp(a[0], b[0], tt), lerp(a[1], b[1], tt), lerp(a[2], b[2], tt)];
      FRAMES.push(frameFromTan(p, tdir, FRAMES.length * DS));
      a = p; // continue walking from the emitted point
      d -= need;
      acc = 0;
    }
    acc += d;
  }
  return FRAMES;
}

export function frames() { return buildFrames(); }
export function pathLength() { return (buildFrames().length - 1) * DS; }

// interpolate frame at arc-length s (clamped) — O(1)
export function frameAt(s) {
  const F = buildFrames();
  const n = F.length - 1;
  s = clamp(s, 0, n * DS);
  const i = Math.min(n - 1, Math.floor(s / DS));
  const t = (s - i * DS) / DS;
  const a = F[i], b = F[i + 1];
  const lerp3 = (x, y) => [lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)];
  const p = lerp3(a.p, b.p);
  const tan = v3norm(lerp3(a.t, b.t));
  return frameFromTan(p, tan, s);
}

// position from (s, lateral, vertical) offsets in frame space
export function pathPos(s, lateral = 0, up = 0) {
  const f = frameAt(s);
  return [
    f.p[0] + f.r[0] * lateral + f.u[0] * up,
    f.p[1] + f.r[1] * lateral + f.u[1] * up,
    f.p[2] + f.r[2] * lateral + f.u[2] * up,
  ];
}

// --------------------------------------------------------------- zones ----
// profile: multiplier on the base tunnel cross-section
export const ZONES = [
  {
    id: 'A', name: 'AFT HANGAR BAY', s0: 0, s1: 260, profile: 2.7,
    kind: 'space', windows: 'both', gravity: 0.03, pressure: 0,
    lightCol: [0.55, 0.75, 1.0], desc: 'Decompressed. Cargo adrift. Debris field.',
  },
  {
    id: 'B', name: 'SPINE TUNNELS', s0: 260, s1: 1040, profile: 1.0,
    kind: 'space', windows: 'left', gravity: 0.03, pressure: 0,
    lightCol: [0.5, 0.8, 1.0], desc: 'Service corridors. Vacuum. Zero-g.',
  },
  {
    id: 'C', name: 'TRANSIT JUNCTION', s0: 1040, s1: 1300, profile: 1.55,
    kind: 'space', windows: 'none', gravity: 0.05, pressure: 6,
    lightCol: [0.7, 0.7, 0.9], desc: 'Airlock cluster. Pressure cycling.',
  },
  {
    id: 'D', name: 'DESCENT SHAFT', s0: 1300, s1: 1940, profile: 1.05,
    kind: 'mixed', windows: 'right', gravity: 0.6, pressure: 40,
    lightCol: [1.0, 0.65, 0.4], desc: 'Atmospheric entry. Fires. Structural failure.',
  },
  {
    id: 'E', name: 'FORE DECK / ESCAPE BAY', s0: 1940, s1: 2460, profile: 2.2,
    kind: 'atmo', windows: 'both', gravity: 1.0, pressure: 88,
    lightCol: [1.0, 0.55, 0.3], desc: 'Reentry burn. Earth through the glass.',
  },
];

export function zoneAt(s) {
  for (const z of ZONES) if (s >= z.s0 && s < z.s1) return z;
  return s < 0 ? ZONES[0] : ZONES[ZONES.length - 1];
}

// cross-section half width / heights (base tunnel, profile 1.0)
export const TUNNEL = { hw: 3.6, floor: -2.5, ceil: 2.9 };

// smoothly blended zone profile scale around s (used for fixture placement)
export function profileAt(s) {
  const L = pathLength();
  const a = zoneAt(clamp(s - 45, 0, L)).profile;
  const b = zoneAt(clamp(s, 0, L)).profile;
  const c = zoneAt(clamp(s + 45, 0, L)).profile;
  return (a + 2 * b + c) / 4;
}

// corridor clearance radius at s (for crate containment) — approx of profile
export function corridorRadius(s) {
  const z = zoneAt(s);
  return TUNNEL.hw * z.profile * 0.82;
}
export function corridorFloorY(s) {
  const z = zoneAt(s);
  return TUNNEL.floor * z.profile;
}
export function corridorCeilY(s) {
  const z = zoneAt(s);
  return TUNNEL.ceil * z.profile;
}

// ------------------------------------------------------- feature points ----
export const START_S = 70;
export const FINISH_S = 2360;

export const AIRLOCKS = [
  { s: 620,  name: 'LOCK A-2',  chamber: 16 },
  { s: 1112, name: 'LOCK J-1',  chamber: 18 },
  { s: 1246, name: 'LOCK J-2',  chamber: 18 },
  { s: 2010, name: 'LOCK F-1',  chamber: 16 },
];

// emergency bulkheads that slam shut across the corridor
export const BULKHEADS = [
  { s: 480,  name: 'BH-04' },
  { s: 1520, name: 'BH-11' },
  { s: 1820, name: 'BH-13' },
];

// side hatches (wall panels that slide open revealing an alcove)
export const HATCHES = [
  { s: 380,  side: 1 },   // 1 = left wall, -1 = right wall
  { s: 890,  side: -1 },
  { s: 1180, side: 1 },
  { s: 1620, side: -1 },
  { s: 2180, side: 1 },
];

// breach points: interior wall panel (dynamic patch) covering a pre-cut hole
export const BREACH_POINTS = [
  { s: 430,  side: -1 },
  { s: 700,  side: 1 },
  { s: 950,  side: -1 },
  { s: 1310, side: 1 },
  { s: 1470, side: -1 },
  { s: 1700, side: 1 },
  { s: 1870, side: -1 },
  { s: 2140, side: 1 },
];

// swaying / detachable corridor sections (built as separate meshes)
export const SECTIONS = [
  { s0: 540,  s1: 596,  kind: 'swing' },
  { s0: 810,  s1: 866,  kind: 'swing' },
  { s0: 1330, s1: 1390, kind: 'detach' },
  { s0: 1560, s1: 1612, kind: 'swing' },
  { s0: 1740, s1: 1800, kind: 'detach' },
  { s0: 2050, s1: 2106, kind: 'swing' },
];

// candidate fire bays (atmospheric zones only)
export const FIRE_BAYS = [1380, 1450, 1520, 1610, 1690, 1780, 1860, 1960, 2120, 2240];

// ---------------------------------------------------------- timeline ----
// Master reentry timeline (seconds). Loops.
export const PHASES = [
  { t: 0,   id: 0, name: 'ORBITAL STANDBY',      rollRate: 0.4,  g: 0.0,  alt: 142, vel: 7.6, reentry: 0.0,  atmoPush: 0 },
  { t: 32,  id: 1, name: 'ENTRY INTERFACE',      rollRate: 1.2,  g: 0.15, alt: 118, vel: 7.1, reentry: 0.25, atmoPush: 0 },
  { t: 58,  id: 2, name: 'ATMOSPHERIC ENTRY',    rollRate: 2.2,  g: 0.55, alt: 84,  vel: 5.8, reentry: 0.65, atmoPush: 1 },
  { t: 98,  id: 3, name: 'MAX-Q / STRUCT FAILURE', rollRate: 3.0, g: 1.0, alt: 52, vel: 3.9, reentry: 0.9,  atmoPush: 1 },
  { t: 160, id: 4, name: 'FLAT SPIN — G-FREE',   rollRate: 26.0, g: 0.35, alt: 38,  vel: 3.1, reentry: 1.0,  atmoPush: 1 },
  { t: 214, id: 5, name: 'STABILIZED DESCENT',   rollRate: 1.0,  g: 1.15, alt: 26,  vel: 2.4, reentry: 0.85, atmoPush: 1 },
  { t: 248, id: 0, name: 'ORBITAL STANDBY',      rollRate: 0.4,  g: 0.0,  alt: 142, vel: 7.6, reentry: 0.0,  atmoPush: 0 },
];
export const TIMELINE_LOOP = 248;

// atmospheric front: sweeps aft (from bow s=2460 toward s=520) during entry.
// s > front  => atmospheric (gravity/fire), s < front => still space/vacuum.
export function atmoFront(t) {
  // front position as function of timeline time (piecewise, loops)
  const T = t % TIMELINE_LOOP;
  if (T < 58) return 2461;                       // fully space
  if (T < 98) return lerp(2460, 520, smoothstep(58, 98, T));
  return 520;                                     // bow+mid atmospheric
}

// gravity factor at arc-length s for timeline t: 0 in vacuum, ramps in atmo
export function gravityAt(s, t) {
  const front = atmoFront(t);
  const atmo = smoothstep(front - 220, front + 60, s); // 1 when s > front
  const z = zoneAt(s);
  const phase = phaseAt(t);
  const base = z.kind === 'space' ? z.gravity : z.gravity * 0.4;
  return base + atmo * (phase.g * z.gravity >= 0.9 ? 1.0 : phase.g) * (z.kind === 'atmo' ? 1.1 : 1.0);
}

export function phaseAt(t) {
  const T = ((t % TIMELINE_LOOP) + TIMELINE_LOOP) % TIMELINE_LOOP;
  let ph = PHASES[0];
  for (const p of PHASES) if (T >= p.t) ph = p;
  return ph;
}
export function phaseProgress(t) {
  const T = ((t % TIMELINE_LOOP) + TIMELINE_LOOP) % TIMELINE_LOOP;
  let ph = PHASES[0], next = PHASES[1];
  for (let i = 0; i < PHASES.length - 1; i++) {
    if (T >= PHASES[i].t && T < PHASES[i + 1].t) { ph = PHASES[i]; next = PHASES[i + 1]; break; }
  }
  const span = Math.max(1e-3, next.t - ph.t);
  return { phase: ph, prog: clamp((T - ph.t) / span, 0, 1), T, next };
}

// world-space Earth placement (stylized: huge for drama)
export const EARTH_RADIUS = 7200;
export function earthCenter(t) {
  const T = ((t % TIMELINE_LOOP) + TIMELINE_LOOP) % TIMELINE_LOOP;
  const descent = smoothstep(40, 240, T);           // Earth looms as we descend
  return [
    lerp(1600, 900, descent),
    lerp(-10200, -6800, descent),
    lerp(8200, 5600, descent),
  ];
}
export const SUN_DIR = v3norm([0.55, 0.38, 0.74]);

// relative airflow speed past the hull (world units/s) — drives external
// debris/plasma streaming.
export function relativeWind(t) {
  const ph = phaseAt(t);
  return lerp(70, 420, ph.reentry);
}