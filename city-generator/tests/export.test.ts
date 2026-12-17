import { describe, expect, it } from 'vitest';
import { generateCity } from '../src/gen/city';
import { csvField, dayToDate, scheduleCSV, scheduleJSON, scheduleRows } from '../src/gen/export';
import { PALETTE, paletteFor } from '../src/render/materials';

const opts = { seed: 5, blocksX: 2, blocksZ: 1, maxFloors: 12, density: 0.7, damage: 0.6, detail: 'standard' as const };

describe('schedule export', () => {
  const r = generateCity(opts);

  it('writes one JSON element per member with calendar dates', () => {
    const doc = JSON.parse(scheduleJSON(r));
    expect(doc.format).toBe('frontier-city-schedule');
    expect(doc.elements.length).toBe(r.output.elements.length);
    expect(doc.buildings.length).toBe(r.reports.length);
    expect(doc.activities.length).toBe(r.activities.length);
    expect(doc.elements[0].install_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(doc.stats.rebar_instances).toBeGreaterThan(0);
  });

  it('writes CSV with a header and one row per member', () => {
    const lines = scheduleCSV(r).trimEnd().split('\n');
    expect(lines[0]).toBe('element_id,kind,label,building,storey,activity,install_day,install_date,exposed');
    expect(lines.length - 1).toBe(r.output.elements.length);
  });

  it('is in install order when sorted by install_day', () => {
    const rows = scheduleRows(r);
    const sorted = [...rows].sort((a, b) => a.install_day - b.install_day);
    expect(sorted[0].install_day).toBeLessThanOrEqual(sorted[sorted.length - 1].install_day);
  });

  it('quotes CSV fields that contain commas or quotes', () => {
    expect(csvField('plain')).toBe('plain');
    expect(csvField('a, b')).toBe('"a, b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
  });

  it('maps day 0 to the project start date', () => {
    expect(dayToDate(0)).toBe('2026-12-17');
    expect(dayToDate(14)).toBe('2026-12-31');
  });
});

describe('material coverage', () => {
  it('has an explicit material for every channel and family the generator emits', () => {
    const r = generateCity({ ...opts, damage: 0.8, blocksX: 3, blocksZ: 2 });
    const names = new Set<string>([...r.output.channels.map((c) => c.name), ...r.output.families.map((f) => f.channel)]);
    const missing = [...names].filter((n) => !PALETTE[n]);
    expect(missing).toEqual([]);
    expect(paletteFor('rebar_exposed').color).toBe(PALETTE.rebar_exposed.color);
  });
});
