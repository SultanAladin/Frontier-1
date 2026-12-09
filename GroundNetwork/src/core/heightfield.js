/* ============================================================================
   GroundNetwork/src/core/heightfield.js

   One analytic height function for the whole ground network.

   Roads, junction patches, pavement, kerbs, ramps, alleys and crack edges all
   sample *this* function, so no two meshes can ever disagree about where the
   ground is. That is what stops the classic "paving hovers 3 cm above the
   road at the kerb" bug.

   Layers, lowest priority first:
     1. natural ground        z = 0            (flat datum, no noise)
     2. road corridor         z = -crown(d)    (tiny parabolic crown)
     3. ramp regions          z = blend(pavement -> road) across the ramp
     4. pavement blocks       z = +kerbHeight  (raised footway)
   ==========================================================================*/

import { v2, clamp, smoothstep, distanceToPolyline, pointInPolygon, closestPointOnSegment } from './geometry2d.js';

export const SURFACE = {
  GROUND: 'ground',
  ROAD: 'road',
  PAVEMENT: 'pavement',
  RAMP: 'ramp',
  ALLEY: 'alley',
};

export class HeightField {
  /**
   * @param {object} o
   * @param {number} o.kerbHeight   pavement top above road datum, metres
   * @param {number} o.crown        road crown at the kerb, metres
   * @param {number} o.groundZ      natural ground datum
   */
  constructor({ kerbHeight = 0.18, crown = 0.02, groundZ = 0 } = {}) {
    this.kerbHeight = kerbHeight;
    this.crown = crown;
    this.groundZ = groundZ;
    /** @type {Array<{pts:number[][], halfWidth:number, kind:string}>} */
    this.corridors = [];
    /** @type {Array<{poly:number[][], z:number, blockId:number}>} */
    this.pavements = [];
    /** @type {Array<Ramp>} */
    this.ramps = [];
    this._grid = null;
  }

  addCorridor(pts, halfWidth, kind = SURFACE.ROAD) {
    this.corridors.push({ pts, halfWidth, kind });
    this._grid = null;
  }

  addPavement(poly, blockId) {
    this.pavements.push({ poly, z: this.groundZ + this.kerbHeight, blockId });
    this._grid = null;
  }

  /**
   * A ramp is a quad strip that walks from the kerb line (high) down to the
   * road edge (low). Defined by an axis so its height is analytic.
   *   origin  : where the ramp meets the pavement edge
   *   dir     : unit vector pointing down-slope (towards the road)
   *   along   : unit vector along the kerb
   *   length  : ramp run in metres
   *   halfSpan: half width measured along the kerb
   */
  addRamp(ramp) {
    this.ramps.push(ramp);
    this._grid = null;
  }

  /** Signed distance to the nearest corridor edge (negative inside road). */
  roadDistance(p) {
    let best = Infinity;
    let bestCorridor = null;
    for (const c of this.corridors) {
      const d = distanceToPolyline(p, c.pts) - c.halfWidth;
      if (d < best) { best = d; bestCorridor = c; }
    }
    return { d: best, corridor: bestCorridor };
  }

  /** Height of the road surface at distance d from the centreline. */
  roadZ(d, halfWidth, kind) {
    const t = clamp(Math.abs(d) / Math.max(halfWidth, 1e-6), 0, 1);
    const crown = kind === SURFACE.ALLEY ? this.crown * 0.35 : this.crown;
    return this.groundZ - crown * t * t;
  }

  /** Height contribution of any ramp containing p, or null. */
  rampAt(p) {
    for (const r of this.ramps) {
      const rel = v2.sub(p, r.origin);
      const u = v2.dot(rel, r.dir);
      const w = v2.dot(rel, r.along);
      if (u < -1e-6 || u > r.length) continue;
      if (Math.abs(w) > r.halfSpan) continue;
      const t = clamp(u / r.length, 0, 1);
      // pavement height at the top edge, road height at the bottom edge
      const zTop = this.groundZ + this.kerbHeight;
      const zBottom = r.roadZ !== undefined ? r.roadZ : this.groundZ - this.crown;
      const s = smoothstep(0, 1, t);
      // lateral fall-off at the ramp cheeks keeps the cheeks from stepping
      const cheek = smoothstep(0, 1, clamp((r.halfSpan - Math.abs(w)) / Math.max(r.cheek, 1e-3), 0, 1));
      const z = zTop + (zBottom - zTop) * s;
      const zEdge = zTop;
      return { z: zEdge + (z - zEdge) * cheek, u, w, t, ramp: r };
    }
    return null;
  }

  /**
   * Full surface query. Returns { z, kind, blockId }.
   */
  surfaceAt(p) {
    // 1. pavement first (it sits on top and owns its area)
    let pavement = null;
    for (const pv of this.pavements) {
      if (pointInPolygon(p, pv.poly)) { pavement = pv; break; }
    }

    // 2. ramp overrides both road and pavement inside its strip
    const ramp = this.rampAt(p);
    if (ramp) {
      return { z: ramp.z, kind: SURFACE.RAMP, blockId: pavement ? pavement.blockId : -1, ramp };
    }

    if (pavement) {
      return { z: pavement.z, kind: SURFACE.PAVEMENT, blockId: pavement.blockId };
    }

    const { d, corridor } = this.roadDistance(p);
    if (corridor && d < 0) {
      const along = distanceToPolyline(p, corridor.pts);
      return {
        z: this.roadZ(along, corridor.halfWidth, corridor.kind),
        kind: corridor.kind === SURFACE.ALLEY ? SURFACE.ALLEY : SURFACE.ROAD,
        d: along,
        blockId: -1,
      };
    }
    return { z: this.groundZ, kind: SURFACE.GROUND, blockId: -1 };
  }

  heightAt(p) {
    return this.surfaceAt(p).z;
  }

  /** True when p is inside a road corridor and not on pavement. */
  isRoad(p) {
    const s = this.surfaceAt(p);
    return s.kind === SURFACE.ROAD || s.kind === SURFACE.ALLEY;
  }
}
