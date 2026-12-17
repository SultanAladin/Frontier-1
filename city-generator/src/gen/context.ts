import type { Model } from '../core/model';
import type { Box2, Poly, Pt } from '../core/geom';
import type { Rng } from '../core/rng';
import type { ActivityKind, BuildingTimeline } from './timeline';
import type { DamagePlan } from './damage';

export type FacadeStyle = 'curtain' | 'ribbon' | 'punch';
export type TierKind = 'podium' | 'body' | 'crown';

export interface Tier {
  /** First storey (inclusive) and end storey (exclusive). */
  g0: number;
  g1: number;
  poly: Poly;
  kind: TierKind;
  style: FacadeStyle;
}

export interface BuildingPlan {
  id: number;
  /** Footprint polygon (CCW). */
  footprint: Poly;
  /** Unit vector (XZ) pointing from the building to the street it fronts. */
  front: Pt;
  floors: number;
  style: FacadeStyle;
  /** Number of podium storeys (0 = none). */
  podium: number;
  basement: boolean;
  startDay: number;
  seed: number;
  /** Tall buildings get a larger crown and a roof mast. */
  tower: boolean;
  /** Roof mast (communications). */
  antenna: boolean;
  roofGarden: boolean;
  solar: boolean;
  /** Stone or metal finish on the ground-floor plinth. */
  plinth: 'stone' | 'metal';
  /** Rough class label for the UI. */
  kind: 'tower' | 'midrise' | 'lowrise';
}

export type Detail = 'light' | 'standard' | 'high';

export interface BuildCtx {
  m: Model;
  rng: Rng;
  plan: BuildingPlan;
  tl: BuildingTimeline;
  detail: Detail;
  /** Rebar spacing multiplier (light = 2, standard = 1, high = 0.7). */
  spacing: number;
  /** Number of storeys actually generated (less than plan.floors when damaged). */
  G: number;
  /** True when the upper storeys are missing (post-event broken top). */
  truncated: boolean;
  tiers: Tier[];
  core: Box2;
  corePoly: Poly;
  basement: boolean;
  damage: DamagePlan | null;
  /** Finished-floor elevation of storey g (Y(-1) = basement floor, Y(G) = roof). */
  Y: (g: number) => number;
  tierOf: (g: number) => Tier;
}

export type Act = [ActivityKind, number];

/** Creates an element bound to a timeline activity and returns its id. */
export function beginEl(
  ctx: BuildCtx,
  kind: string,
  label: string,
  act: Act,
  frac: number,
  exposed = false,
): number {
  return ctx.m.begin({
    kind,
    label,
    building: ctx.plan.id,
    storey: act[1],
    activity: `B${ctx.plan.id}-${act[0]}-${act[1]}`,
    day: ctx.tl.day(act[0], act[1], frac),
    exposed,
  });
}

export const SLAB_T = 0.3;
export const BEAM_D = 0.6;
export const BEAM_W = 0.5;
export const BASEMENT_H = 4.2;
export const GROUND_H = 5.2;
export const TYPICAL_H = 3.8;
export const PODIUM_H = 4.4;
export const CROWN_H = 4.6;
export const COVER = 0.05;
export const FACADE_INSET = 0.3;
export const PILE_LEN = 14;
export const PILE_R = 0.45;

export function detailSpacing(detail: Detail): number {
  return detail === 'light' ? 2 : detail === 'high' ? 0.7 : 1;
}
