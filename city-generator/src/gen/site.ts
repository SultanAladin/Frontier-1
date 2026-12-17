/**
 * Public realm: ground, roads with lane markings and crosswalks, paving and
 * curbs, parks, street lighting, trees and parked vehicles. Post-event props
 * (dead trees, abandoned cars, debris) are added in damage mode.
 */
import type { Model } from '../core/model';
import { Rng } from '../core/rng';
import type { Box2, Poly, Pt } from '../core/geom';
import { boxPoly } from '../core/geom';
import type { CityLayout } from './layout';
import { STREET_W } from './layout';
import { crownGeometry } from './props';

export interface SiteTiming {
  /** Roads, paving and ground are installed between these days. */
  siteStart: number;
  siteEnd: number;
  /** Street furniture, trees and vehicles are installed between these days. */
  landStart: number;
  landEnd: number;
  /** Post-event damage props appear after this day. */
  eventDay: number;
}

const GROUND_Y = -0.25;
const ROAD_Y = -0.12;
const PAVE_Y = 0.0;

function at(start: number, end: number, frac: number): number {
  return start + (end - start) * Math.min(1, Math.max(0, frac));
}

export function generateSite(m: Model, layout: CityLayout, timing: SiteTiming, damage: boolean, rng: Rng): void {
  const ext = layout.extent;
  const margin = 80;
  const footprints = layout.plans.map((pl) => pl.footprint);

  // -------------------------------------------------- ground (open pits)
  const outer: Poly = boxPoly({ x0: ext.x0 - margin, z0: ext.z0 - margin, x1: ext.x1 + margin, z1: ext.z1 + margin });
  m.begin({ kind: 'ground', label: 'Site ground (open where excavated)', building: -1, storey: -1, activity: 'SITE-ground', day: timing.siteStart });
  m.prism('ground', outer, footprints, GROUND_Y - 0.5, GROUND_Y);

  // -------------------------------------------------- roads
  layout.roads.forEach((r, i) => {
    m.begin({ kind: 'road', label: `Road surface ${i}`, building: -1, storey: -1, activity: 'SITE-roads', day: at(timing.siteStart, timing.siteEnd, i / layout.roads.length) });
    m.flat('asphalt', boxPoly(r), [], ROAD_Y, [0, 1, 0]);
  });

  // Lane markings: dashes on the centre line of each road, skipping intersections.
  let dash = 0;
  for (const r of horizontalRoads(layout)) {
    const zc = (r.z0 + r.z1) / 2;
    for (let x = r.x0 + 4; x < r.x1 - 4; x += 9) {
      if (nearVerticalRoad(layout, x, 3)) continue;
      m.begin({ kind: 'marking', label: 'Lane marking', building: -1, storey: -1, activity: 'SITE-roads', day: at(timing.siteStart, timing.siteEnd, 0.5 + (dash % 40) / 80) });
      m.instQuad('paint', [x + 1.5, ROAD_Y + 0.006, zc], [1, 0, 0], [0, 0, -1], 3, 0.15);
      dash++;
    }
  }
  for (const r of verticalRoads(layout)) {
    const xc = (r.x0 + r.x1) / 2;
    for (let z = r.z0 + 4; z < r.z1 - 4; z += 9) {
      if (nearHorizontalRoad(layout, z, 3)) continue;
      m.begin({ kind: 'marking', label: 'Lane marking', building: -1, storey: -1, activity: 'SITE-roads', day: at(timing.siteStart, timing.siteEnd, 0.5 + (dash % 40) / 80) });
      m.instQuad('paint', [xc, ROAD_Y + 0.006, z + 1.5], [0, 0, 1], [1, 0, 0], 3, 0.15);
      dash++;
    }
  }

  // Zebra crosswalks at every intersection, on the four approaches.
  for (const [ix, iz] of layout.intersections) {
    if (ix < ext.x0 + 1 || ix > ext.x1 - 1 || iz < ext.z0 + 1 || iz > ext.z1 - 1) continue;
    m.begin({ kind: 'marking', label: 'Crosswalk', building: -1, storey: -1, activity: 'SITE-roads', day: timing.siteEnd });
    for (const sgn of [-1, 1]) {
      for (let k = -3; k <= 3; k++) {
        // Crossing along X (north/south approaches).
        m.instQuad('paint', [ix + k * 1.1, ROAD_Y + 0.006, iz + sgn * (STREET_W / 2 + 2.6)], [0, 0, 1], [1, 0, 0], 0.6, 4.2);
        // Crossing along Z (east/west approaches).
        m.instQuad('paint', [ix + sgn * (STREET_W / 2 + 2.6), ROAD_Y + 0.006, iz + k * 1.1], [1, 0, 0], [0, 0, 1], 4.2, 0.6);
      }
    }
  }

  // -------------------------------------------------- paving, parks, curbs
  layout.blocks.forEach((b, i) => {
    const holes: Poly[] = [];
    for (const lot of layout.lots) {
      if (lot.block !== b) continue;
      if (lot.park) holes.push(boxPoly(lot.box));
      else if (lot.plan) holes.push(lot.plan.footprint);
    }
    m.begin({ kind: 'paving', label: `Block ${i} paving`, building: -1, storey: -1, activity: 'SITE-roads', day: at(timing.siteStart, timing.siteEnd, 0.3 + (i / layout.blocks.length) * 0.6) });
    m.flat('paving', boxPoly(b), holes, PAVE_Y, [0, 1, 0]);
    // Curb along the street-facing sides of the block.
    m.begin({ kind: 'curb', label: `Block ${i} kerb`, building: -1, storey: -1, activity: 'SITE-roads', day: timing.siteEnd });
    const k = 0.3;
    m.box('curb', [b.x0 - k / 2, ROAD_Y, b.z0 - k / 2], [b.x1 + k / 2, PAVE_Y, b.z0 + k / 2]);
    m.box('curb', [b.x0 - k / 2, ROAD_Y, b.z1 - k / 2], [b.x1 + k / 2, PAVE_Y, b.z1 + k / 2]);
    m.box('curb', [b.x0 - k / 2, ROAD_Y, b.z0], [b.x0 + k / 2, PAVE_Y, b.z1]);
    m.box('curb', [b.x1 - k / 2, ROAD_Y, b.z0], [b.x1 + k / 2, PAVE_Y, b.z1]);
  });
  for (const p of layout.parks) {
    m.begin({ kind: 'lawn', label: 'Pocket park lawn', building: -1, storey: -1, activity: 'SITE-roads', day: timing.siteEnd });
    m.flat('grass', boxPoly(p), [], PAVE_Y + 0.003, [0, 1, 0]);
  }

  // -------------------------------------------------- lamps
  const lampAt: Pt[] = [];
  for (const r of horizontalRoads(layout)) {
    for (let x = r.x0 + 15; x < r.x1 - 10; x += 30) {
      if (nearVerticalRoad(layout, x, 4)) continue;
      lampAt.push([x, (r.z0 + r.z1) / 2 + STREET_W / 2 - 1.2]);
      lampAt.push([x, (r.z0 + r.z1) / 2 - STREET_W / 2 + 1.2]);
    }
  }
  for (const r of verticalRoads(layout)) {
    for (let z = r.z0 + 15; z < r.z1 - 10; z += 30) {
      if (nearHorizontalRoad(layout, z, 4)) continue;
      lampAt.push([(r.x0 + r.x1) / 2 + STREET_W / 2 - 1.2, z]);
      lampAt.push([(r.x0 + r.x1) / 2 - STREET_W / 2 + 1.2, z]);
    }
  }
  lampAt.forEach(([x, z], i) => {
    m.begin({ kind: 'lamp', label: 'Street lamp', building: -1, storey: -1, activity: 'SITE-landscape', day: at(timing.landStart, timing.landEnd, i / Math.max(1, lampAt.length)) });
    m.tube('lamp', [x, ROAD_Y, z], [x, 7.5, z], 0.09, 8, true);
    m.instBox('light_emit', [x, 7.7, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.5, 0.12, 0.25);
  });

  // -------------------------------------------------- trees
  const trees: Array<{ x: number; z: number; r: number }> = [];
  for (const b of layout.blocks) {
    for (let x = b.x0 + 2; x <= b.x1 - 2; x += 8) {
      trees.push({ x, z: b.z0 + 1.6, r: rng.range(2.2, 2.9) });
      trees.push({ x, z: b.z1 - 1.6, r: rng.range(2.2, 2.9) });
    }
    for (let z = b.z0 + 10; z <= b.z1 - 10; z += 8) {
      trees.push({ x: b.x0 + 1.6, z, r: rng.range(2.2, 2.9) });
      trees.push({ x: b.x1 - 1.6, z, r: rng.range(2.2, 2.9) });
    }
  }
  for (const p of layout.parks) {
    for (let k = 0; k < 9; k++) {
      trees.push({ x: rng.range(p.x0 + 3, p.x1 - 3), z: rng.range(p.z0 + 3, p.z1 - 3), r: rng.range(2.4, 3.2) });
    }
  }
  trees.forEach((t, i) => {
    const day = at(timing.landStart, timing.landEnd, i / Math.max(1, trees.length));
    if (damage) {
      if (rng.chance(0.7)) {
        deadTree(m, t.x, t.z, rng, day, timing.eventDay);
      } else {
        treeLiving(m, t.x, t.z, t.r, rng, day);
      }
    } else {
      treeLiving(m, t.x, t.z, t.r, rng, day);
    }
  });

  // -------------------------------------------------- vehicles
  const cars: Array<{ x: number; z: number; yaw: number; color: [number, number, number] }> = [];
  const palette: Array<[number, number, number]> = [
    [0.1, 0.12, 0.15],
    [0.75, 0.76, 0.78],
    [0.6, 0.08, 0.08],
    [0.1, 0.25, 0.5],
    [0.85, 0.85, 0.8],
    [0.35, 0.36, 0.38],
  ];
  for (const r of horizontalRoads(layout)) {
    for (let x = r.x0 + 6; x < r.x1 - 6; x += 11) {
      if (nearVerticalRoad(layout, x, 6)) continue;
      if (!rng.chance(0.35)) continue;
      const side = rng.chance(0.5) ? 1 : -1;
      cars.push({ x, z: (r.z0 + r.z1) / 2 + side * (STREET_W / 2 - 2.6), yaw: 0, color: rng.pick(palette) });
    }
  }
  for (const r of verticalRoads(layout)) {
    for (let z = r.z0 + 6; z < r.z1 - 6; z += 11) {
      if (nearHorizontalRoad(layout, z, 6)) continue;
      if (!rng.chance(0.35)) continue;
      const side = rng.chance(0.5) ? 1 : -1;
      cars.push({ x: (r.x0 + r.x1) / 2 + side * (STREET_W / 2 - 2.6), z, yaw: Math.PI / 2, color: rng.pick(palette) });
    }
  }
  cars.forEach((c, i) => {
    const day = at(timing.landStart, timing.landEnd, 0.5 + (i / Math.max(1, cars.length)) * 0.5);
    if (damage) {
      abandonedCar(m, c.x, c.z, c.yaw + rng.range(-0.6, 0.6), rng, timing.eventDay);
    } else {
      parkedCar(m, c.x, c.z, c.yaw, c.color, day);
    }
  });

  // -------------------------------------------------- post-event debris on the streets
  if (damage) {
    const n = Math.round(10 + rng.next() * 20);
    m.begin({ kind: 'debris', label: 'Street debris', building: -1, storey: -1, activity: 'EVENT', day: timing.eventDay });
    for (let i = 0; i < n; i++) {
      const r = layout.roads[Math.floor(rng.next() * layout.roads.length)];
      const x = rng.range(r.x0, r.x1);
      const z = rng.range(r.z0, r.z1);
      m.box('rubble', [x - 0.8, ROAD_Y, z - 0.6], [x + rng.range(0.4, 1.6), ROAD_Y + rng.range(0.2, 0.8), z + rng.range(0.4, 1.2)]);
    }
  }
}

function horizontalRoads(layout: CityLayout): Box2[] {
  return layout.roads.filter((r) => r.x1 - r.x0 > r.z1 - r.z0);
}
function verticalRoads(layout: CityLayout): Box2[] {
  return layout.roads.filter((r) => r.x1 - r.x0 <= r.z1 - r.z0);
}
function nearVerticalRoad(layout: CityLayout, x: number, pad: number): boolean {
  return verticalRoads(layout).some((r) => x > r.x0 - pad && x < r.x1 + pad);
}
function nearHorizontalRoad(layout: CityLayout, z: number, pad: number): boolean {
  return horizontalRoads(layout).some((r) => z > r.z0 - pad && z < r.z1 + pad);
}

function treeLiving(m: Model, x: number, z: number, r: number, rng: Rng, day: number): void {
  m.begin({ kind: 'tree', label: 'Street tree', building: -1, storey: -1, activity: 'SITE-landscape', day });
  m.tube('bark', [x, PAVE_Y, z], [x, PAVE_Y + 3.4, z], 0.22, 8, true);
  const crown = crownGeometry(rng, r);
  m.mesh('tree_leaf', crown.pos, crown.idx, {
    x: [1, 0, 0],
    y: [0, 1, 0],
    z: [0, 0, 1],
    t: [x, PAVE_Y + 3.4 + r * 0.6, z],
  });
}

function deadTree(m: Model, x: number, z: number, rng: Rng, day: number, eventDay: number): void {
  m.begin({ kind: 'tree', label: 'Dead tree', building: -1, storey: -1, activity: 'EVENT', day: Math.max(day, eventDay) });
  const H = rng.range(4, 7);
  m.tube('bark', [x, PAVE_Y, z], [x, PAVE_Y + H, z], 0.25, 8, true);
  for (let k = 0; k < 5; k++) {
    const a = rng.range(0, Math.PI * 2);
    const y = PAVE_Y + H * rng.range(0.55, 0.95);
    const L = rng.range(1.5, 3.2);
    m.tube('bark', [x, y, z], [x + Math.cos(a) * L, y + rng.range(0.6, 1.8), z + Math.sin(a) * L], 0.07, 6, true);
  }
}

function parkedCar(m: Model, x: number, z: number, yaw: number, color: [number, number, number], day: number): void {
  m.begin({ kind: 'vehicle', label: 'Parked car', building: -1, storey: -1, activity: 'SITE-landscape', day });
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const ax: [number, number, number] = [c, 0, s];
  const az: [number, number, number] = [-s, 0, c];
  const up: [number, number, number] = [0, 1, 0];
  const at = (u: number, v: number, w: number): [number, number, number] => [
    x + ax[0] * u + az[0] * v + up[0] * w,
    ROAD_Y + w,
    z + ax[2] * u + az[2] * v + up[2] * w,
  ];
  m.instBox('car_body', at(0, 0, 0.62), ax, up, az, 2.2, 0.42, 0.9, color);
  m.instBox('car_body', at(-0.2, 0, 1.2), ax, up, az, 1.1, 0.34, 0.85, color);
  m.instBox('car_glass', at(-0.2, 0, 1.2), ax, up, az, 1.12, 0.3, 0.87, [1, 1, 1]);
  for (const [u, v] of [
    [1.35, 0.95],
    [1.35, -0.95],
    [-1.35, 0.95],
    [-1.35, -0.95],
  ]) {
    const p0 = at(u, v - 0.12, 0.33);
    const p1 = at(u, v + 0.12, 0.33);
    m.bar('tire', p0, p1, 0.66);
  }
}

function abandonedCar(m: Model, x: number, z: number, yaw: number, rng: Rng, eventDay: number): void {
  m.begin({ kind: 'vehicle', label: 'Abandoned car', building: -1, storey: -1, activity: 'EVENT', day: eventDay });
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const ax: [number, number, number] = [c, 0, s];
  const az: [number, number, number] = [-s, 0, c];
  const up: [number, number, number] = [0, 1, 0];
  // Rusted hulk: body and cabin, no glass, no wheels. Sits a little lower where it has settled.
  const settle = rng.range(0, 0.25);
  m.obox('hulk', [x, ROAD_Y + 0.6 - settle, z], ax, up, az, 2.2, 0.42, 0.9);
  m.obox('hulk', [x - c * 0.2, ROAD_Y + 1.18 - settle, z - s * 0.2], ax, up, az, 1.1, 0.34, 0.85);
}
