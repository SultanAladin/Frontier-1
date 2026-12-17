/**
 * Construction timeline. Each building has a sequence of activities with
 * start/finish days. Every element is assigned an install day inside the
 * activity window that builds it, so the construction-sequence view and the
 * exported schedule always agree.
 *
 * Sequence per building: excavation -> piling -> basement -> then, per storey,
 * rebar (cage placed) -> pour (concrete) -> MEP rough-in -> facade -> interior,
 * overlapping storeys on a fixed cycle -> roof -> lobby finishes.
 */

export type ActivityKind =
  | 'excavation'
  | 'piling'
  | 'basement'
  | 'rebar'
  | 'pour'
  | 'mep'
  | 'facade'
  | 'interior'
  | 'roof'
  | 'finishes'
  | 'site'
  | 'landscape';

export interface Activity {
  id: string;
  building: number;
  kind: ActivityKind;
  label: string;
  storey: number;
  start: number;
  finish: number;
}

export interface BuildingTimeline {
  activities: Activity[];
  /** Install day for an element belonging to (kind, storey) at fraction frac of the window. */
  day(kind: ActivityKind, storey: number, frac?: number): number;
  start: number;
  end: number;
}

/** Days per storey on the typical cycle. Storeys overlap, which is how real towers are built. */
export const STOREY_CYCLE_DAYS = 6;

export function buildBuildingTimeline(building: number, t0: number, storeys: number, hasBasement: boolean): BuildingTimeline {
  const acts: Activity[] = [];
  const byKey = new Map<string, Activity>();
  const add = (kind: ActivityKind, storey: number, start: number, finish: number, label: string): void => {
    const a: Activity = { id: `B${building}-${kind}-${storey}`, building, kind, label, storey, start, finish };
    acts.push(a);
    byKey.set(`${kind}:${storey}`, a);
  };

  let cursor = t0;
  if (hasBasement) {
    add('excavation', -1, t0, t0 + 6, 'Excavation & shoring');
    add('piling', -1, t0 + 6, t0 + 14, 'Bored piles & rebar cages');
    add('basement', -1, t0 + 14, t0 + 24, 'Basement walls, slab & columns');
    cursor = t0 + 24;
  } else {
    add('excavation', -1, t0, t0 + 2, 'Site preparation');
    cursor = t0 + 2;
  }

  const K = STOREY_CYCLE_DAYS;
  for (let g = 0; g < storeys; g++) {
    const b = cursor + g * K;
    const label = g === 0 ? 'Ground floor & lobby' : `Storey ${g}`;
    add('rebar', g, b, b + 2, `${label}: rebar placement`);
    add('pour', g, b + 2, b + 3.2, `${label}: concrete pour`);
    add('mep', g, b + 3, b + 4.6, `${label}: MEP rough-in`);
    add('facade', g, b + 3.4, b + 5.6, `${label}: facade install`);
    add('interior', g, b + 5, b + 6.6, `${label}: interior fit-out`);
  }
  const lastB = cursor + (storeys - 1) * K;
  add('roof', storeys - 1, lastB + 3.2, lastB + 6, 'Roof, plant & parapets');
  add('finishes', 0, lastB + 6, lastB + 14, 'Lobby finishes, canopy & signage');

  const end = Math.max(...acts.map((a) => a.finish));
  return {
    activities: acts,
    start: t0,
    end,
    day(kind, storey, frac = 0) {
      const a = byKey.get(`${kind}:${storey}`) ?? byKey.get(`${kind}:${storey === -1 ? -1 : storey}`);
      if (!a) return end;
      return a.start + Math.min(1, Math.max(0, frac)) * (a.finish - a.start);
    },
  };
}
