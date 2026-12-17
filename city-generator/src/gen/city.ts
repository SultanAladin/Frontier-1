/**
 * City orchestrator: layout -> buildings -> site -> finalised model, plus the
 * construction schedule and summary statistics.
 */
import { Model, type ModelOutput } from '../core/model';
import { Rng } from '../core/rng';
import { sootFactor } from './damage';
import type { Activity } from './timeline';
import type { Detail } from './context';
import { generateBuilding, type BuildingReport } from './building';
import { generateSite } from './site';
import { planLayout, type CityLayout, type CityParams } from './layout';

export interface GenerateOptions extends CityParams {
  /** 0 = modern city, 1 = heavily damaged post-nuclear city. */
  damage: number;
  detail: Detail;
}

export interface CityStats {
  buildings: number;
  towers: number;
  storeys: number;
  elements: number;
  channelTriangles: number;
  instances: number;
  instanceTriangles: number;
  totalTriangles: number;
  totalDays: number;
  genMs: number;
  memoryMB: number;
}

export interface CityResult {
  options: GenerateOptions;
  layout: CityLayout;
  output: ModelOutput;
  reports: BuildingReport[];
  activities: Activity[];
  stats: CityStats;
}

const INSTANCE_TRIS: Record<string, number> = { bar: 10, box: 12, quad: 2 };

export function generateCity(opts: GenerateOptions): CityResult {
  const t0 = performance.now();
  const layout = planLayout(opts);
  const m = new Model(opts.seed);
  const damage = opts.damage > 0;
  if (damage) {
    const soot = new Rng(opts.seed ^ 0x5eed).int(1, 1e6);
    m.soot = (x, y, z) => sootFactor(soot, 0.25 + 0.6 * opts.damage, x, y, z);
  }

  const reports: BuildingReport[] = [];
  for (const plan of layout.plans) {
    reports.push(generateBuilding(m, plan, { damage: opts.damage, detail: opts.detail }));
  }
  const maxEnd = Math.max(0, ...reports.map((r) => r.timeline.end));
  const timing = {
    siteStart: 0,
    siteEnd: 28,
    landStart: maxEnd + 1,
    landEnd: maxEnd + 24,
    eventDay: maxEnd + 2,
  };
  generateSite(m, layout, timing, damage, new Rng(opts.seed ^ 0xc17d));

  const elemDays = m.elements.map((e) => e.day);
  const totalDays = Math.ceil(Math.max(...elemDays, timing.landEnd)) + 1;
  const output = m.finalize(totalDays);

  const activities: Activity[] = [];
  for (const r of reports) activities.push(...r.timeline.activities);
  activities.push(
    { id: 'SITE-roads', building: -1, kind: 'site', label: 'Roads, paving, kerbs & lane markings', storey: -1, start: timing.siteStart, finish: timing.siteEnd },
    { id: 'SITE-landscape', building: -1, kind: 'landscape', label: 'Street lighting, trees & vehicles', storey: -1, start: timing.landStart, finish: timing.landEnd },
  );
  if (damage) {
    activities.push({ id: 'EVENT', building: -1, kind: 'site', label: 'Post-event damage (rubble, debris, dead trees, wrecks)', storey: -1, start: timing.eventDay, finish: timing.eventDay });
  }

  let channelTriangles = 0;
  for (const c of output.channels) channelTriangles += c.triangles;
  let instances = 0;
  let instanceTriangles = 0;
  let bytes = 0;
  for (const c of output.channels) {
    bytes += c.position.byteLength + c.normal.byteLength + c.uv.byteLength + c.color.byteLength + c.time.byteLength + c.index.byteLength;
  }
  for (const f of output.families) {
    instances += f.count;
    instanceTriangles += f.count * (INSTANCE_TRIS[f.type] ?? 0);
    bytes += f.matrix.byteLength + f.time.byteLength + f.color.byteLength + f.elem.byteLength;
  }
  const storeys = reports.reduce((s, r) => s + r.generatedStoreys, 0);

  const stats: CityStats = {
    buildings: reports.length,
    towers: layout.plans.filter((p) => p.kind === 'tower').length,
    storeys,
    elements: output.elements.length,
    channelTriangles,
    instances,
    instanceTriangles,
    totalTriangles: channelTriangles + instanceTriangles,
    totalDays,
    genMs: performance.now() - t0,
    memoryMB: bytes / (1024 * 1024),
  };

  return { options: opts, layout, output, reports, activities, stats };
}
