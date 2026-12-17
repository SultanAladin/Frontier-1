/**
 * Schedule export: the construction sequence as JSON (full) or CSV (one row per element).
 * Pure functions, so they run in Node and in the browser.
 */
import type { CityResult } from './city';

/** Project day 0 maps to this calendar date (UTC). */
export const PROJECT_START = Date.UTC(2026, 11, 17);

export function dayToDate(day: number): string {
  const d = new Date(PROJECT_START + Math.round(day) * 86400000);
  return d.toISOString().slice(0, 10);
}

export interface ScheduleRow {
  element_id: number;
  kind: string;
  label: string;
  building: number;
  storey: number;
  activity: string;
  install_day: number;
  install_date: string;
  exposed: boolean;
}

export function scheduleRows(r: CityResult): ScheduleRow[] {
  return r.output.elements.map((e) => ({
    element_id: e.id,
    kind: e.kind,
    label: e.label,
    building: e.building,
    storey: e.storey,
    activity: e.activity,
    install_day: round2(e.day),
    install_date: dayToDate(e.day),
    exposed: !!e.exposed,
  }));
}

const CSV_HEADER: (keyof ScheduleRow)[] = [
  'element_id',
  'kind',
  'label',
  'building',
  'storey',
  'activity',
  'install_day',
  'install_date',
  'exposed',
];

export function scheduleCSV(r: CityResult): string {
  const lines = [CSV_HEADER.join(',')];
  for (const row of scheduleRows(r)) {
    lines.push(CSV_HEADER.map((k) => csvField(row[k])).join(','));
  }
  return lines.join('\n') + '\n';
}

export function scheduleJSON(r: CityResult): string {
  const o = r.options;
  const doc = {
    format: 'frontier-city-schedule',
    version: 1,
    project_start: dayToDate(0),
    total_days: Math.ceil(r.output.totalDays),
    options: { seed: o.seed, blocksX: o.blocksX, blocksZ: o.blocksZ, maxFloors: o.maxFloors, density: o.density, damage: o.damage, detail: o.detail },
    stats: {
      buildings: r.stats.buildings,
      towers: r.stats.towers,
      storeys: r.stats.storeys,
      elements: r.stats.elements,
      rebar_instances: r.output.families.filter((f) => f.channel === 'rebar' || f.channel === 'rebar_exposed').reduce((s, f) => s + f.count, 0),
    },
    buildings: r.reports.map((b) => ({
      id: b.id,
      kind: b.kind,
      storeys: b.storeys,
      generated_storeys: b.generatedStoreys,
      damage: b.damage,
      footprint_area_m2: round2(b.footprintArea),
      start_day: round2(b.timeline.start),
      end_day: round2(b.timeline.end),
      end_date: dayToDate(b.timeline.end),
    })),
    activities: r.activities.map((a) => ({
      id: a.id,
      building: a.building,
      kind: a.kind,
      label: a.label,
      storey: a.storey,
      start_day: round2(a.start),
      finish_day: round2(a.finish),
      start_date: dayToDate(a.start),
      finish_date: dayToDate(a.finish),
    })),
    elements: scheduleRows(r),
  };
  return JSON.stringify(doc, null, 2) + '\n';
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/** RFC 4180 quoting. */
export function csvField(v: string | number | boolean): string {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
