import { describe, expect, it } from 'vitest';
import { area, ccw, offsetPoly, rectPoly, scanIntervals, signedArea, insideRegion, interiorPole } from '../src/core/geom';
import { subtractBox, type Box3 } from '../src/gen/damage';
import { Rng, fbm2 } from '../src/core/rng';

describe('geometry', () => {
  it('orients rectangles counter-clockwise and insets them', () => {
    const r = rectPoly(0, 0, 10, 6);
    expect(signedArea(r)).toBeGreaterThan(0);
    expect(area(r)).toBeCloseTo(60);
    const inset = offsetPoly(r, 1);
    expect(area(inset)).toBeCloseTo(8 * 4, 6);
  });

  it('insets an L-shape exactly (rectilinear miter)', () => {
    const L = [
      [0, 0],
      [10, 0],
      [10, 4],
      [4, 4],
      [4, 10],
      [0, 10],
    ] as [number, number][];
    const a = area(L);
    const inner = offsetPoly(L, 1);
    // Inner outline: (1,1),(9,1),(9,3),(3,3),(3,9),(1,9) -> 8*2 + 2*6 = 28.
    expect(area(inner)).toBeLessThan(a);
    expect(area(inner)).toBeCloseTo(28, 6);
    expect(insideRegion(5, 5, [inner])).toBe(false); // the notch stays outside
    expect(insideRegion(1, 1, [inner])).toBe(true);
  });

  it('scanline returns interval pairs with even-odd holes', () => {
    const outer = rectPoly(0, 0, 10, 10);
    const hole = rectPoly(4, 4, 6, 6);
    const iv = scanIntervals([outer, hole], 'z', 5);
    expect(iv).toEqual([
      [0, 4],
      [6, 10],
    ]);
    expect(scanIntervals([outer], 'x', 5)).toEqual([[0, 10]]);
  });

  it('ccw() keeps a positive area for clockwise input', () => {
    const cw = [
      [0, 0],
      [0, 5],
      [5, 5],
      [5, 0],
    ] as [number, number][];
    expect(signedArea(ccw(cw))).toBeGreaterThan(0);
  });

  it('finds an interior pole for a U shape that is not the centroid', () => {
    const U = [
      [0, 0],
      [20, 0],
      [20, 20],
      [13, 20],
      [13, 8],
      [7, 8],
      [7, 20],
      [0, 20],
    ] as [number, number][];
    const p = interiorPole(U, 1);
    expect(insideRegion(p[0], p[1], [U])).toBe(true);
  });
});

describe('box subtraction (spalls)', () => {
  const outer: Box3 = { min: [0, 0, 0], max: [1, 2, 1] };
  it('leaves the outer box when the notch misses it', () => {
    const out = subtractBox(outer, { min: [5, 5, 5], max: [6, 6, 6] });
    expect(out).toEqual([outer]);
  });

  it('conserves volume and produces disjoint pieces', () => {
    const notch: Box3 = { min: [0.6, 0.5, 0.6], max: [2, 1.2, 2] };
    const parts = subtractBox(outer, notch);
    const vol = (b: Box3): number => (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2]);
    const remaining = parts.reduce((s, b) => s + vol(b), 0);
    const notchVol = (0.4 * 0.7 * 0.4); // overlap of notch with outer
    expect(remaining).toBeCloseTo(vol(outer) - notchVol, 9);
    // No piece may overlap the notch interior.
    for (const b of parts) {
      const overlapX = Math.min(b.max[0], 1) - Math.max(b.min[0], 0.6);
      const overlapY = Math.min(b.max[1], 1.2) - Math.max(b.min[1], 0.5);
      const overlapZ = Math.min(b.max[2], 1) - Math.max(b.min[2], 0.6);
      const overlaps = overlapX > 1e-9 && overlapY > 1e-9 && overlapZ > 1e-9;
      expect(overlaps).toBe(false);
    }
  });
});

describe('random numbers', () => {
  it('is deterministic for a seed', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 20; i++) expect(a.next()).toBe(b.next());
  });

  it('keeps fractal noise in [0, 1]', () => {
    for (let i = 0; i < 200; i++) {
      const v = fbm2(i * 0.37, i * 0.11, 7);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});
