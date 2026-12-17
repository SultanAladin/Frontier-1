import { describe, expect, it } from 'vitest';
import { generateCity, type GenerateOptions } from '../src/gen/city';
import { planLayout } from '../src/gen/layout';

const small: GenerateOptions = { seed: 7, blocksX: 2, blocksZ: 1, maxFloors: 14, density: 0.8, damage: 0, detail: 'light' };

describe('city generation', () => {
  // Generation is CPU heavy; allow a generous budget per test.
  const T = 60000;
  it('is deterministic for the same seed', { timeout: T }, () => {
    const a = generateCity(small);
    const b = generateCity(small);
    expect(a.stats.elements).toBe(b.stats.elements);
    expect(a.stats.channelTriangles).toBe(b.stats.channelTriangles);
    expect(a.stats.instances).toBe(b.stats.instances);
  });

  it('produces finite geometry and valid install days', { timeout: T }, () => {
    const r = generateCity(small);
    // Count violations rather than asserting per element (faster and clearer on failure).
    const count = (arr: ArrayLike<number>, bad: (v: number) => boolean): number => {
      let n = 0;
      for (let i = 0; i < arr.length; i++) if (bad(arr[i])) n++;
      return n;
    };
    for (const c of r.output.channels) {
      expect(count(c.position, (v) => !Number.isFinite(v))).toBe(0);
      expect(count(c.time, (t) => t < 0 || t > 1 + 1e-6)).toBe(0);
      const verts = c.position.length / 3;
      expect(count(c.index, (i) => i >= verts)).toBe(0);
      expect(c.triElement.length).toBe(c.triangles);
    }
    for (const f of r.output.families) {
      expect(count(f.matrix, (v) => !Number.isFinite(v))).toBe(0);
      expect(f.matrix.length).toBe(f.count * 16);
    }
    expect(r.stats.totalDays).toBeGreaterThan(100);
  });

  it('builds every concrete member after its rebar cage (construction order)', { timeout: T }, () => {
    const r = generateCity(small);
    // Within a building and storey, the pour must follow the rebar.
    const byKey = new Map<string, { rebar?: number; pour?: number }>();
    for (const e of r.output.elements) {
      if (e.building < 0) continue;
      if (e.kind === 'column_rebar' || e.kind === 'slab_rebar' || e.kind === 'beam_rebar') {
        const k = `${e.building}:${e.storey}`;
        const v = byKey.get(k) ?? {};
        v.rebar = Math.min(v.rebar ?? Infinity, e.day);
        byKey.set(k, v);
      }
      if (e.kind === 'column' || e.kind === 'slab') {
        const k = `${e.building}:${e.storey}`;
        const v = byKey.get(k) ?? {};
        v.pour = Math.max(v.pour ?? -Infinity, e.day);
        byKey.set(k, v);
      }
    }
    let checked = 0;
    for (const [, v] of byKey) {
      if (v.rebar !== undefined && v.pour !== undefined) {
        expect(v.pour).toBeGreaterThanOrEqual(v.rebar);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('places storeys bottom-up: each storey finishes after the one below starts', { timeout: T }, () => {
    const r = generateCity({ ...small, blocksX: 1, blocksZ: 1, maxFloors: 10 });
    for (const rep of r.reports) {
      const acts = rep.timeline.activities.filter((a) => a.kind === 'pour');
      acts.sort((a, b) => a.storey - b.storey);
      for (let i = 1; i < acts.length; i++) expect(acts[i].start).toBeGreaterThanOrEqual(acts[i - 1].start);
    }
  });

  it('damage mode truncates, collapses or spalls something, and keeps counts sane', { timeout: T }, () => {
    const damaged = generateCity({ ...small, damage: 1, seed: 11 });
    const kinds = new Set(damaged.output.elements.map((e) => e.kind));
    expect(kinds.has('debris') || kinds.has('rubble') || kinds.has('damage_stub')).toBe(true);
    expect(damaged.reports.some((r) => r.damage !== 'undamaged')).toBe(true);
    expect(damaged.stats.elements).toBeGreaterThan(0);
  });

  it('keeps every footprint inside the layout extent and parks out of the building set', () => {
    const layout = planLayout({ seed: 3, blocksX: 3, blocksZ: 2, maxFloors: 20, density: 0.7 });
    for (const p of layout.plans) {
      for (const [x, z] of p.footprint) {
        expect(x).toBeGreaterThan(layout.extent.x0);
        expect(x).toBeLessThan(layout.extent.x1);
        expect(z).toBeGreaterThan(layout.extent.z0);
        expect(z).toBeLessThan(layout.extent.z1);
      }
      expect(p.front[0] * p.front[0] + p.front[1] * p.front[1]).toBeCloseTo(1, 6);
    }
    expect(layout.plans.length + layout.parks.length).toBe(layout.lots.length);
  });
});
