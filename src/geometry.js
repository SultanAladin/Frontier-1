// High-Detail Architectural & Industrial Robotics Mesh Builder
// Grounded Cohesive Mega-Plant Complex (340m x 330m Multi-Wing Industrial Campus)
// Zero floating primitives, zero catwalk railing cross-grid collisions, zero column clip-throughs,
// and zero crane-wall penetrations!

import { v3Sub, v3Cross, v3Norm, v3Scale, mat4TransformPoint, mat4TransformDir } from './math.js';

export const VERTEX_FLOATS = 16;
export const VERTEX_STRIDE = 64;

// Material Type IDs (params.w):
//   0.0 = Brushed Dark Industrial Steel / Mech Armor / Gunship Hull (panel seams, rivets, micro-grime)
//   1.0 = Emissive Floodlight / Welding Arc / Molten Steel Stream / Continuous-Caster Slab / Uplight
//   2.0 = Factory Curtain-Wall Skylight Glass & Volumetric Light Beams
//   3.0 = Painted Architectural Concrete Column & Bulkhead (clean off-white / matte grey + hazard stencil)
//   4.0 = Polished Epoxy Factory Floor + Red/White "KEEP CLEAR" Bays + Hangar Landing Pad + Hazard Stripes
//   5.0 = High-Gloss Industrial Enamel (KUKA Cobalt-Blue Robots, Safety-Yellow Mech Arms, Red Coolant Pipes)

export class MeshBuilder {
  constructor() {
    this.verts = [];
    this.indices = [];
    this.vertexCount = 0;
  }

  addVertex(pos, norm, uv, color, metallic = 0.78, roughness = 0.34, emissive = 0.0, matType = 0.0) {
    this.verts.push(
      pos[0], pos[1], pos[2],
      norm[0], norm[1], norm[2],
      uv[0], uv[1],
      color[0], color[1], color[2], color[3] ?? 1.0,
      metallic, roughness, emissive, matType
    );
    return this.vertexCount++;
  }

  addQuad(p0, p1, p2, p3, color, mat, uvScale = [1, 1], customNormal = null) {
    let n = customNormal;
    if (!n) {
      const e1 = v3Sub(p1, p0);
      const e2 = v3Sub(p3, p0);
      n = v3Norm(v3Cross(e1, e2));
    }
    const { metallic = 0.78, roughness = 0.34, emissive = 0.0, matType = 0.0 } = mat || {};
    const i0 = this.addVertex(p0, n, [0, 0], color, metallic, roughness, emissive, matType);
    const i1 = this.addVertex(p1, n, [uvScale[0], 0], color, metallic, roughness, emissive, matType);
    const i2 = this.addVertex(p2, n, [uvScale[0], uvScale[1]], color, metallic, roughness, emissive, matType);
    const i3 = this.addVertex(p3, n, [0, uvScale[1]], color, metallic, roughness, emissive, matType);
    this.indices.push(i0, i1, i2, i0, i2, i3);
  }

  addQuadDoubleSided(p0, p1, p2, p3, color, mat, uvScale = [1, 1]) {
    this.addQuad(p0, p1, p2, p3, color, mat, uvScale);
    this.addQuad(p0, p3, p2, p1, color, mat, uvScale);
  }

  addOBB(center, right, up, forward, halfExtents, color, mat, uvDensity = 0.25) {
    const [hx, hy, hz] = halfExtents;
    const corner = (sx, sy, sz) => [
      center[0] + right[0] * sx * hx + up[0] * sy * hy + forward[0] * sz * hz,
      center[1] + right[1] * sx * hx + up[1] * sy * hy + forward[1] * sz * hz,
      center[2] + right[2] * sx * hx + up[2] * sy * hy + forward[2] * sz * hz
    ];

    const p000 = corner(-1, -1, -1);
    const p100 = corner( 1, -1, -1);
    const p110 = corner( 1,  1, -1);
    const p010 = corner(-1,  1, -1);
    const p001 = corner(-1, -1,  1);
    const p101 = corner( 1, -1,  1);
    const p111 = corner( 1,  1,  1);
    const p011 = corner(-1,  1,  1);

    const ux = hx * 2 * uvDensity;
    const uy = hy * 2 * uvDensity;
    const uz = hz * 2 * uvDensity;

    this.addQuad(p001, p101, p111, p011, color, mat, [ux, uy], forward);
    this.addQuad(p100, p000, p010, p110, color, mat, [ux, uy], [-forward[0], -forward[1], -forward[2]]);
    this.addQuad(p101, p100, p110, p111, color, mat, [uz, uy], right);
    this.addQuad(p000, p001, p011, p010, color, mat, [uz, uy], [-right[0], -right[1], -right[2]]);
    this.addQuad(p011, p111, p110, p010, color, mat, [ux, uz], up);
    this.addQuad(p000, p100, p101, p001, color, mat, [ux, uz], [-up[0], -up[1], -up[2]]);
  }

  addBox(cx, cy, cz, sx, sy, sz, color, mat, uvDensity = 0.25) {
    this.addOBB(
      [cx, cy, cz],
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
      [sx * 0.5, sy * 0.5, sz * 0.5],
      color,
      mat,
      uvDensity
    );
  }

  // Box defined by bottom Y to top Y so every structural column, pedestal, and wall sits 100% flush on the floor!
  addBoxYSpan(cx, yMin, yMax, cz, sx, sz, color, mat, uvDensity = 0.25) {
    const sy = yMax - yMin;
    if (sy <= 0) return;
    this.addBox(cx, yMin + sy * 0.5, cz, sx, sy, sz, color, mat, uvDensity);
  }

  // Builds a wall along X or Z with a clean rectangular portal opening (left pier, right pier, top lintel header)!
  addPortalWallX(zCenter, thicknessZ, xMin, xMax, yMin, yMax, openXMin, openXMax, openYMax, color, mat, uvDensity = 0.18) {
    if (openXMin > xMin + 0.05) {
      const wL = openXMin - xMin;
      this.addBoxYSpan(xMin + wL * 0.5, yMin, yMax, zCenter, wL, thicknessZ, color, mat, uvDensity);
    }
    if (xMax > openXMax + 0.05) {
      const wR = xMax - openXMax;
      this.addBoxYSpan(openXMax + wR * 0.5, yMin, yMax, zCenter, wR, thicknessZ, color, mat, uvDensity);
    }
    if (yMax > openYMax + 0.05) {
      const wM = openXMax - openXMin;
      this.addBoxYSpan((openXMin + openXMax) * 0.5, openYMax, yMax, zCenter, wM, thicknessZ, color, mat, uvDensity);
    }
  }

  addPortalWallZ(xCenter, thicknessX, zMin, zMax, yMin, yMax, openZMin, openZMax, openYMax, color, mat, uvDensity = 0.18) {
    if (openZMin > zMin + 0.05) {
      const wA = openZMin - zMin;
      this.addBoxYSpan(xCenter, yMin, yMax, zMin + wA * 0.5, thicknessX, wA, color, mat, uvDensity);
    }
    if (zMax > openZMax + 0.05) {
      const wB = zMax - openZMax;
      this.addBoxYSpan(xCenter, yMin, yMax, openZMax + wB * 0.5, thicknessX, wB, color, mat, uvDensity);
    }
    if (yMax > openYMax + 0.05) {
      const wM = openZMax - openZMin;
      this.addBoxYSpan(xCenter, openYMax, yMax, (openZMin + openZMax) * 0.5, thicknessX, wM, color, mat, uvDensity);
    }
  }

  addCylinderBetween(pA, pB, radiusA, radiusB, radialSegs, color, mat) {
    const axis = v3Sub(pB, pA);
    const len = Math.hypot(axis[0], axis[1], axis[2]);
    if (len < 1e-4) return;
    const fwd = v3Scale(axis, 1 / len);
    const ref = Math.abs(fwd[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const right = v3Norm(v3Cross(fwd, ref));
    const up = v3Norm(v3Cross(right, fwd));

    const { metallic = 0.82, roughness = 0.28, emissive = 0.0, matType = 0.0 } = mat || {};
    const baseIdx = this.vertexCount;

    for (let ring = 0; ring <= 1; ring++) {
      const pCenter = ring === 0 ? pA : pB;
      const r = ring === 0 ? radiusA : radiusB;
      const vCoord = ring * len * 0.35;
      for (let s = 0; s <= radialSegs; s++) {
        const theta = (s / radialSegs) * Math.PI * 2;
        const cs = Math.cos(theta), sn = Math.sin(theta);
        const nx = right[0] * cs + up[0] * sn;
        const ny = right[1] * cs + up[1] * sn;
        const nz = right[2] * cs + up[2] * sn;
        const px = pCenter[0] + nx * r;
        const py = pCenter[1] + ny * r;
        const pz = pCenter[2] + nz * r;
        this.addVertex([px, py, pz], [nx, ny, nz], [s / radialSegs, vCoord], color, metallic, roughness, emissive, matType);
      }
    }

    const stride = radialSegs + 1;
    for (let s = 0; s < radialSegs; s++) {
      const i0 = baseIdx + s;
      const i1 = baseIdx + s + 1;
      const i2 = baseIdx + stride + s + 1;
      const i3 = baseIdx + stride + s;
      this.indices.push(i0, i1, i2, i0, i2, i3);
    }

    for (const [ring, sign] of [[0, -1], [1, 1]]) {
      const pCenter = ring === 0 ? pA : pB;
      const nCap = [fwd[0] * sign, fwd[1] * sign, fwd[2] * sign];
      const cIdx = this.addVertex(pCenter, nCap, [0.5, 0.5], color, metallic, roughness, emissive, matType);
      const r = ring === 0 ? radiusA : radiusB;
      const ringStart = this.vertexCount;
      for (let s = 0; s <= radialSegs; s++) {
        const theta = (s / radialSegs) * Math.PI * 2;
        const cs = Math.cos(theta), sn = Math.sin(theta);
        const px = pCenter[0] + (right[0] * cs + up[0] * sn) * r;
        const py = pCenter[1] + (right[1] * cs + up[1] * sn) * r;
        const pz = pCenter[2] + (right[2] * cs + up[2] * sn) * r;
        this.addVertex([px, py, pz], nCap, [0.5 + cs * 0.5, 0.5 + sn * 0.5], color, metallic, roughness, emissive, matType);
      }
      for (let s = 0; s < radialSegs; s++) {
        if (sign > 0) this.indices.push(cIdx, ringStart + s, ringStart + s + 1);
        else this.indices.push(cIdx, ringStart + s + 1, ringStart + s);
      }
    }
  }

  // Structural Steel I-Beam Truss spanning from p0 to p1 with diagonal web struts!
  addTrussSpan(p0, p1, height, width, color, mat, bayLen = 4.0) {
    const diff = v3Sub(p1, p0);
    const totalLen = Math.hypot(diff[0], diff[1], diff[2]);
    if (totalLen < 0.2) return;
    const fwd = v3Scale(diff, 1 / totalLen);
    const up = [0, 1, 0];
    const right = v3Norm(v3Cross(fwd, up));
    const mid = [(p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5, (p0[2] + p1[2]) * 0.5];

    const hh = height * 0.5;
    const chordThick = Math.max(0.12, height * 0.14);
    this.addOBB([mid[0], mid[1] + hh, mid[2]], right, up, fwd, [width * 0.5, chordThick * 0.5, totalLen * 0.5], color, mat, 0.35);
    this.addOBB([mid[0], mid[1] - hh, mid[2]], right, up, fwd, [width * 0.5, chordThick * 0.5, totalLen * 0.5], color, mat, 0.35);

    const bays = Math.max(2, Math.round(totalLen / bayLen));
    for (let i = 0; i <= bays; i++) {
      const t = i / bays;
      const bx = p0[0] + diff[0] * t;
      const by = p0[1] + diff[1] * t;
      const bz = p0[2] + diff[2] * t;
      this.addBox(bx, by, bz, width * 0.65, height, chordThick * 0.9, color, mat, 0.4);

      if (i < bays) {
        const tNext = (i + 1) / bays;
        const nx = p0[0] + diff[0] * tNext;
        const ny = p0[1] + diff[1] * tNext;
        const nz = p0[2] + diff[2] * tNext;
        const yA = (i % 2 === 0) ? (by - hh) : (by + hh);
        const yB = (i % 2 === 0) ? (ny + hh) : (ny - hh);
        this.addCylinderBetween([bx, yA, bz], [nx, yB, nz], chordThick * 0.36, chordThick * 0.36, 6, color, mat);
      }
    }
  }

  // Continuous Industrial Safety Guardrail along a line from (x0, yFloor, z0) to (x1, yFloor, z1)
  addSafetyRailSpan(x0, z0, x1, z1, yFloor, railHeight = 1.15, postSpacing = 3.2, color = [0.72, 0.76, 0.80, 1.0]) {
    const mat = { metallic: 0.80, roughness: 0.32, emissive: 0.0, matType: 0.0 };
    const matKick = { metallic: 0.45, roughness: 0.45, emissive: 0.0, matType: 5.0 };
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.25) return;

    this.addCylinderBetween([x0, yFloor + railHeight, z0], [x1, yFloor + railHeight, z1], 0.04, 0.04, 6, color, mat);
    this.addCylinderBetween([x0, yFloor + railHeight * 0.55, z0], [x1, yFloor + railHeight * 0.55, z1], 0.032, 0.032, 6, color, mat);
    const fwd = [dx / len, 0, dz / len];
    const right = [fwd[2], 0, -fwd[0]];
    this.addOBB([(x0 + x1) * 0.5, yFloor + 0.09, (z0 + z1) * 0.5], right, [0, 1, 0], fwd, [0.03, 0.09, len * 0.5], [0.88, 0.68, 0.12, 1.0], matKick, 0.5);

    const posts = Math.max(1, Math.round(len / postSpacing));
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      const px = x0 + dx * t;
      const pz = z0 + dz * t;
      this.addBoxYSpan(px, yFloor, yFloor + railHeight + 0.03, pz, 0.09, 0.09, color, mat, 0.5);
      this.addBoxYSpan(px, yFloor, yFloor + 0.04, pz, 0.20, 0.20, [0.20, 0.22, 0.25, 1.0], mat, 0.5);
    }
  }

  // Segmented Safety Rail that AUTOMATICALLY splits around open walkway gaps [gapMin, gapMax]
  // Fixes Bug #2 (`image-2.png`) so intersecting walkways have open T-junctions & 4-way crossroads!
  addSegmentedRailX(yFloor, zFixed, xStart, xEnd, openGapsX = [], railHeight = 1.15, postSpacing = 3.2) {
    let segs = [[Math.min(xStart, xEnd), Math.max(xStart, xEnd)]];
    for (const [g0, g1] of openGapsX) {
      const next = [];
      for (const [a, b] of segs) {
        if (g1 <= a || g0 >= b) {
          next.push([a, b]);
        } else {
          if (g0 - a > 0.35) next.push([a, g0]);
          if (b - g1 > 0.35) next.push([g1, b]);
        }
      }
      segs = next;
    }
    for (const [a, b] of segs) {
      this.addSafetyRailSpan(a, zFixed, b, zFixed, yFloor, railHeight, postSpacing);
    }
  }

  addSegmentedRailZ(yFloor, xFixed, zStart, zEnd, openGapsZ = [], railHeight = 1.15, postSpacing = 3.2) {
    let segs = [[Math.min(zStart, zEnd), Math.max(zStart, zEnd)]];
    for (const [g0, g1] of openGapsZ) {
      const next = [];
      for (const [a, b] of segs) {
        if (g1 <= a || g0 >= b) {
          next.push([a, b]);
        } else {
          if (g0 - a > 0.35) next.push([a, g0]);
          if (b - g1 > 0.35) next.push([g1, b]);
        }
      }
      segs = next;
    }
    for (const [a, b] of segs) {
      this.addSafetyRailSpan(xFixed, a, xFixed, b, yFloor, railHeight, postSpacing);
    }
  }

  // AEGIS Retaliator-Style Sci-Fi Industrial Corridor Tunnel (`109e14aa7f3bc229bf09c19d10ded1a2.jpg`!)
  // Features octagonal dark steel rib frames every 3.5m, crimson-red wall stripes, overhead red radiator
  // coolant pipes on hangers, recessed floor deck light strips, and doorway bulkhead thresholds!
  addSciFiCorridorZ(cx, zStart, zEnd, width = 9.0, height = 5.8) {
    const zMin = Math.min(zStart, zEnd);
    const zMax = Math.max(zStart, zEnd);
    const len = zMax - zMin;
    const zMid = (zMin + zMax) * 0.5;
    const hw = width * 0.5;

    const wallLightGrey = [0.74, 0.78, 0.82, 1.0];
    const ribDark = [0.11, 0.13, 0.16, 1.0];
    const deckDark = [0.14, 0.16, 0.19, 1.0];
    const radiatorRed = [0.82, 0.12, 0.10, 1.0];
    const matWall = { metallic: 0.25, roughness: 0.45, emissive: 0.0, matType: 3.0 };
    const matSteel = { metallic: 0.84, roughness: 0.30, emissive: 0.0, matType: 0.0 };
    const matRed = { metallic: 0.48, roughness: 0.28, emissive: 0.0, matType: 5.0 };
    const matDeckLight = { metallic: 0.1, roughness: 0.15, emissive: 4.6, matType: 1.0 };

    // Raised tread-plate corridor deck + outer floor curbs + ceiling enclosure
    this.addBoxYSpan(cx, 0.0, 0.12, zMid, width + 1.2, len, deckDark, matSteel, 0.5);
    this.addBoxYSpan(cx, height, height + 0.55, zMid, width + 1.6, len, ribDark, matSteel, 0.25);

    for (const side of [-1, 1]) {
      // Left & Right corridor walls + crimson red horizontal AEGIS graphic stripe!
      this.addBoxYSpan(cx + side * (hw + 0.25), 0.0, height + 0.5, zMid, 0.5, len, wallLightGrey, matWall, 0.25);
      this.addBoxYSpan(cx + side * (hw - 0.02), 2.15, 2.75, zMid, 0.06, len - 0.4, radiatorRed, matRed, 0.4);
      // Sloped lower floor curb kickplates
      this.addBoxYSpan(cx + side * (hw - 0.35), 0.12, 0.55, zMid, 0.72, len, [0.58, 0.62, 0.67, 1.0], matSteel, 0.4);
      // Overhead Red Radiator Coolant Pipes running full length of corridor ceiling!
      this.addCylinderBetween([cx + side * (hw - 1.05), height - 0.55, zMin + 0.3], [cx + side * (hw - 1.05), height - 0.55, zMax - 0.3], 0.20, 0.20, 10, radiatorRed, matRed);
      this.addCylinderBetween([cx + side * (hw - 1.65), height - 0.48, zMin + 0.3], [cx + side * (hw - 1.65), height - 0.48, zMax - 0.3], 0.12, 0.12, 8, radiatorRed, matRed);
    }
    // Central ceiling monorail track beam
    this.addBoxYSpan(cx, height - 0.45, height, zMid, 0.32, len, [0.28, 0.34, 0.40, 1.0], matSteel, 0.5);

    // Dark Steel Ribbed Structural Bulkhead Frames every 3.6m + White Grab Handles + Recessed Floor Lights!
    const ribs = Math.max(2, Math.round(len / 3.6));
    for (let i = 0; i <= ribs; i++) {
      const rz = zMin + (i / ribs) * len;
      for (const side of [-1, 1]) {
        this.addBoxYSpan(cx + side * (hw - 0.16), 0.55, height - 0.15, rz, 0.34, 0.28, ribDark, matSteel, 0.5);
        // Vertical white grab bar on rib frame (exact detail from AEGIS corridor image!)
        this.addCylinderBetween([cx + side * (hw - 0.38), 1.45, rz], [cx + side * (hw - 0.38), 2.85, rz], 0.025, 0.025, 6, [0.92, 0.95, 0.98, 1.0], matSteel);
        // Floor curb recessed LED light
        if (i < ribs) {
          const midZ = rz + (len / ribs) * 0.5;
          this.addBoxYSpan(cx + side * (hw - 0.42), 0.53, 0.58, midZ, 0.26, 0.85, [0.86, 0.95, 1.0, 1.0], matDeckLight, 1.0);
        }
      }
      // Top cross-rib beam clamping the overhead red radiator pipes!
      this.addBoxYSpan(cx, height - 0.32, height, rz, width, 0.30, ribDark, matSteel, 0.5);
    }
  }

  addSciFiCorridorX(cz, xStart, xEnd, width = 9.0, height = 5.8) {
    const xMin = Math.min(xStart, xEnd);
    const xMax = Math.max(xStart, xEnd);
    const len = xMax - xMin;
    const xMid = (xMin + xMax) * 0.5;
    const hw = width * 0.5;

    const wallLightGrey = [0.74, 0.78, 0.82, 1.0];
    const ribDark = [0.11, 0.13, 0.16, 1.0];
    const deckDark = [0.14, 0.16, 0.19, 1.0];
    const radiatorRed = [0.82, 0.12, 0.10, 1.0];
    const matWall = { metallic: 0.25, roughness: 0.45, emissive: 0.0, matType: 3.0 };
    const matSteel = { metallic: 0.84, roughness: 0.30, emissive: 0.0, matType: 0.0 };
    const matRed = { metallic: 0.48, roughness: 0.28, emissive: 0.0, matType: 5.0 };
    const matDeckLight = { metallic: 0.1, roughness: 0.15, emissive: 4.6, matType: 1.0 };

    this.addBoxYSpan(xMid, 0.0, 0.12, cz, len, width + 1.2, deckDark, matSteel, 0.5);
    this.addBoxYSpan(xMid, height, height + 0.55, cz, len, width + 1.6, ribDark, matSteel, 0.25);

    for (const side of [-1, 1]) {
      this.addBoxYSpan(xMid, 0.0, height + 0.5, cz + side * (hw + 0.25), len, 0.5, wallLightGrey, matWall, 0.25);
      this.addBoxYSpan(xMid, 2.15, 2.75, cz + side * (hw - 0.02), len - 0.4, 0.06, radiatorRed, matRed, 0.4);
      this.addBoxYSpan(xMid, 0.12, 0.55, cz + side * (hw - 0.35), len, 0.72, [0.58, 0.62, 0.67, 1.0], matSteel, 0.4);
      this.addCylinderBetween([xMin + 0.3, height - 0.55, cz + side * (hw - 1.05)], [xMax - 0.3, height - 0.55, cz + side * (hw - 1.05)], 0.20, 0.20, 10, radiatorRed, matRed);
      this.addCylinderBetween([xMin + 0.3, height - 0.48, cz + side * (hw - 1.65)], [xMax - 0.3, height - 0.48, cz + side * (hw - 1.65)], 0.12, 0.12, 8, radiatorRed, matRed);
    }
    this.addBoxYSpan(xMid, height - 0.45, height, cz, len, 0.32, [0.28, 0.34, 0.40, 1.0], matSteel, 0.5);

    const ribs = Math.max(2, Math.round(len / 3.6));
    for (let i = 0; i <= ribs; i++) {
      const rx = xMin + (i / ribs) * len;
      for (const side of [-1, 1]) {
        this.addBoxYSpan(rx, 0.55, height - 0.15, cz + side * (hw - 0.16), 0.28, 0.34, ribDark, matSteel, 0.5);
        this.addCylinderBetween([rx, 1.45, cz + side * (hw - 0.38)], [rx, 2.85, cz + side * (hw - 0.38)], 0.025, 0.025, 6, [0.92, 0.95, 0.98, 1.0], matSteel);
        if (i < ribs) {
          const midX = rx + (len / ribs) * 0.5;
          this.addBoxYSpan(midX, 0.53, 0.58, cz + side * (hw - 0.42), 0.85, 0.26, [0.86, 0.95, 1.0, 1.0], matDeckLight, 1.0);
        }
      }
      this.addBoxYSpan(rx, height - 0.32, height, cz, 0.30, width, ribDark, matSteel, 0.5);
    }
  }

  appendTransformed(other, mat4) {
    const base = this.vertexCount;
    const v = other.verts;
    const p = new Float32Array(3);
    const n = new Float32Array(3);
    for (let i = 0; i < other.vertexCount; i++) {
      const off = i * VERTEX_FLOATS;
      mat4TransformPoint(mat4, [v[off], v[off + 1], v[off + 2]], p);
      mat4TransformDir(mat4, [v[off + 3], v[off + 4], v[off + 5]], n);
      v3Norm(n, n);
      this.verts.push(
        p[0], p[1], p[2],
        n[0], n[1], n[2],
        v[off + 6], v[off + 7],
        v[off + 8], v[off + 9], v[off + 10], v[off + 11],
        v[off + 12], v[off + 13], v[off + 14], v[off + 15]
      );
      this.vertexCount++;
    }
    for (let i = 0; i < other.indices.length; i++) {
      this.indices.push(base + other.indices[i]);
    }
  }

  buildBuffers() {
    return {
      vertexData: new Float32Array(this.verts),
      indexData: new Uint32Array(this.indices),
      indexCount: this.indices.length,
      vertexCount: this.vertexCount
    };
  }
}

// ============================================================================
// ARTICULATED INDUSTRIAL ROBOTIC ARM SEGMENT MESHES (EXACT KINEMATIC JOINTS!)
// ============================================================================

export function createRobotBaseMesh() {
  const mb = new MeshBuilder();
  const darkCast = [0.12, 0.14, 0.17, 1.0];
  const matCast = { metallic: 0.78, roughness: 0.36, emissive: 0.0, matType: 0.0 };
  const matEnamel = { metallic: 0.35, roughness: 0.22, emissive: 0.0, matType: 5.0 };

  mb.addCylinderBetween([0, 0, 0], [0, 0.16, 0], 0.92, 0.88, 16, darkCast, matCast);
  for (let b = 0; b < 8; b++) {
    const a = (b / 8) * Math.PI * 2;
    mb.addCylinderBetween([Math.cos(a) * 0.76, 0.16, Math.sin(a) * 0.76], [Math.cos(a) * 0.76, 0.24, Math.sin(a) * 0.76], 0.06, 0.06, 6, [0.55, 0.58, 0.62, 1.0], matCast);
  }
  mb.addCylinderBetween([0, 0.16, 0], [0, 0.85, 0], 0.68, 0.62, 16, [0.85, 0.88, 0.92, 1.0], matEnamel);
  return mb.buildBuffers();
}

export function createRobotTurretMesh() {
  const mb = new MeshBuilder();
  const matEnamel = { metallic: 0.35, roughness: 0.20, emissive: 0.0, matType: 5.0 };
  const matJoint = { metallic: 0.85, roughness: 0.28, emissive: 0.0, matType: 0.0 };

  mb.addCylinderBetween([0, 0, 0], [0, 0.55, 0], 0.64, 0.58, 14, [0.92, 0.94, 0.98, 1.0], matEnamel);
  mb.addBox(-0.42, 0.68, 0, 0.24, 0.68, 0.66, [0.92, 0.94, 0.98, 1.0], matEnamel, 0.6);
  mb.addBox( 0.42, 0.68, 0, 0.24, 0.68, 0.66, [0.92, 0.94, 0.98, 1.0], matEnamel, 0.6);
  mb.addBox(0, 0.62, -0.58, 0.65, 0.52, 0.68, [0.16, 0.18, 0.22, 1.0], matJoint, 0.6);
  mb.addCylinderBetween([-0.62, 0.75, 0], [0.62, 0.75, 0], 0.28, 0.28, 12, [0.18, 0.20, 0.24, 1.0], matJoint);
  return mb.buildBuffers();
}

export function createRobotUpperArmMesh(L1 = 3.2) {
  const mb = new MeshBuilder();
  const matEnamel = { metallic: 0.35, roughness: 0.20, emissive: 0.0, matType: 5.0 };
  const matDark = { metallic: 0.82, roughness: 0.30, emissive: 0.0, matType: 0.0 };
  const cableBlack = [0.08, 0.09, 0.11, 1.0];

  mb.addBox(0, L1 * 0.5, 0, 0.56, L1 * 0.92, 0.62, [0.92, 0.95, 1.0, 1.0], matEnamel, 0.5);
  mb.addCylinderBetween([-0.36, 0, 0], [0.36, 0, 0], 0.30, 0.30, 12, [0.92, 0.95, 1.0, 1.0], matEnamel);
  mb.addCylinderBetween([-0.34, L1, 0], [0.34, L1, 0], 0.26, 0.26, 12, [0.18, 0.20, 0.24, 1.0], matDark);
  mb.addCylinderBetween([0, 0.3, -0.38], [0, L1 - 0.2, -0.34], 0.09, 0.09, 8, cableBlack, matDark);
  return mb.buildBuffers();
}

export function createRobotForearmWelderMesh(L2 = 2.9) {
  const mb = new MeshBuilder();
  const matEnamel = { metallic: 0.35, roughness: 0.20, emissive: 0.0, matType: 5.0 };
  const matDark = { metallic: 0.85, roughness: 0.26, emissive: 0.0, matType: 0.0 };
  const copperCol = [0.82, 0.48, 0.22, 1.0];

  mb.addBox(0, -0.35, 0, 0.48, 0.65, 0.52, [0.16, 0.18, 0.22, 1.0], matDark, 0.6);
  mb.addCylinderBetween([0, 0, 0], [0, L2 - 0.65, 0], 0.24, 0.16, 12, [0.92, 0.95, 1.0, 1.0], matEnamel);
  mb.addCylinderBetween([0, L2 - 0.65, 0], [0, L2 - 0.28, 0], 0.17, 0.13, 10, [0.18, 0.20, 0.24, 1.0], matDark);
  mb.addCylinderBetween([0, L2 - 0.28, 0], [0, L2 - 0.04, 0], 0.08, 0.03, 8, copperCol, matDark);
  mb.addBox(0, L2 - 0.02, 0, 0.06, 0.06, 0.06, [0.75, 0.92, 1.0, 1.0], {
    metallic: 0.1, roughness: 0.1, emissive: 6.5, matType: 1.0
  });
  return mb.buildBuffers();
}

// ============================================================================
// GIANT ASSEMBLY & HANGAR WORKPIECES: AEGIS GUNSHIPS & BIPEDAL COMBAT MECHS
// ============================================================================

export function createGunshipOnCradleMesh(withPad = true) {
  const mb = new MeshBuilder();
  const hullGunmetal = [0.25, 0.28, 0.32, 1.0];
  const hullArmorLight = [0.36, 0.40, 0.45, 1.0];
  const frameDark = [0.12, 0.14, 0.17, 1.0];
  const cradleYellow = [0.85, 0.66, 0.12, 1.0];
  const matHull = { metallic: 0.82, roughness: 0.30, emissive: 0.0, matType: 0.0 };
  const matDark = { metallic: 0.86, roughness: 0.34, emissive: 0.0, matType: 0.0 };
  const matYellow = { metallic: 0.45, roughness: 0.40, emissive: 0.0, matType: 5.0 };
  const matFloorGlow = { metallic: 0.1, roughness: 0.15, emissive: 3.4, matType: 1.0 };

  if (withPad) {
    mb.addBoxYSpan(0, 0.0, 0.28, 0, 11.6, 19.4, [0.18, 0.20, 0.23, 1.0], matDark, 0.4);
    mb.addBoxYSpan(0, 0.28, 0.34, 0, 10.6, 18.2, [0.88, 0.93, 0.98, 1.0], matFloorGlow, 0.5);
  }
  const basePadY = withPad ? 0.34 : 0.0;

  for (const sx of [-2.6, 2.6]) {
    for (const sz of [-4.8, 0.0, 4.8]) {
      mb.addBoxYSpan(sx, basePadY, basePadY + 0.38, sz, 1.1, 1.1, cradleYellow, matYellow, 0.5);
      mb.addCylinderBetween([sx, basePadY + 0.30, sz], [sx * 0.82, 2.45, sz], 0.24, 0.20, 8, frameDark, matDark);
      mb.addCylinderBetween([sx * 0.72, basePadY + 0.30, sz], [sx * 0.95, 2.45, sz], 0.12, 0.12, 6, [0.68, 0.72, 0.76, 1.0], matHull);
    }
  }

  mb.addBoxYSpan(0, 2.25, 5.25, -0.4, 5.2, 14.8, hullGunmetal, matHull, 0.28);
  mb.addBoxYSpan(-1.75, 2.45, 4.65, 7.6, 1.65, 3.6, hullArmorLight, matHull, 0.35);
  mb.addBoxYSpan( 1.75, 2.45, 4.65, 7.6, 1.65, 3.6, hullArmorLight, matHull, 0.35);
  mb.addCylinderBetween([-0.9, 2.6, 8.8], [-0.9, 4.5, 6.8], 0.09, 0.09, 6, frameDark, matDark);
  mb.addCylinderBetween([ 0.9, 2.6, 8.8], [ 0.9, 4.5, 6.8], 0.09, 0.09, 6, frameDark, matDark);
  mb.addCylinderBetween([-0.9, 4.5, 6.8], [ 0.9, 4.5, 6.8], 0.09, 0.09, 6, frameDark, matDark);

  // Finished-hangar variant adds swept stub wings & nose sensor lights!
  if (!withPad) {
    for (const sx of [-1, 1]) {
      mb.addBoxYSpan(sx * 5.8, 3.55, 3.92, -0.5, 3.8, 5.6, hullGunmetal, matHull, 0.35);
      mb.addBox(sx * 7.6, 3.72, -0.5, 0.25, 0.25, 3.2, [0.15, 0.85, 1.0, 1.0], matFloorGlow);
    }
  }

  for (const sx of [-1, 1]) {
    mb.addBoxYSpan(sx * 3.45, 2.35, 4.85, 1.4, 1.85, 8.8, hullArmorLight, matHull, 0.32);
    const cRight = v3Norm([sx * 0.78, 0.62, 0]);
    const cUp = v3Norm([-sx * 0.62, 0.78, 0]);
    mb.addOBB([sx * 2.85, 5.15, 0.5], cRight, cUp, [0, 0, 1], [1.35, 0.32, 5.8], hullArmorLight, matHull, 0.35);

    mb.addBoxYSpan(sx * 3.15, 2.55, 5.05, -5.8, 2.1, 5.2, frameDark, matDark, 0.35);
    mb.addCylinderBetween([sx * 3.15, 3.8, -8.3], [sx * 3.15, 3.8, -9.1], 0.95, 1.15, 10, frameDark, matDark);
  }

  mb.addBoxYSpan(0, 5.25, 6.05, -0.8, 2.8, 10.6, hullArmorLight, matHull, 0.35);
  for (let rz = -5.0; rz <= 3.5; rz += 1.7) {
    mb.addBoxYSpan(0, 6.05, 6.32, rz, 2.2, 0.45, frameDark, matDark, 0.5);
  }

  return mb.buildBuffers();
}

export function createMechPedestalAndLegsMesh(armorColor = [0.76, 0.64, 0.34, 1.0]) {
  const mb = new MeshBuilder();
  const darkSteel = [0.13, 0.15, 0.18, 1.0];
  const gunmetal = [0.22, 0.25, 0.29, 1.0];
  const matArmor = { metallic: 0.58, roughness: 0.38, emissive: 0.0, matType: 5.0 };
  const matSteel = { metallic: 0.86, roughness: 0.28, emissive: 0.0, matType: 0.0 };
  const matUplight = { metallic: 0.1, roughness: 0.15, emissive: 4.5, matType: 1.0 };

  mb.addBoxYSpan(0, 0.0, 1.55, 0, 13.6, 12.2, darkSteel, matSteel, 0.3);
  for (const sx of [-1, 1]) {
    const rUp = v3Norm([0, 0.88, 0.47]);
    const rFwd = v3Norm([0, -0.47, 0.88]);
    mb.addOBB([sx * 4.8, 0.72, 6.6], [1, 0, 0], rUp, rFwd, [1.4, 0.2, 1.8], gunmetal, matSteel, 0.5);
  }
  mb.addCylinderBetween([0, 1.55, 0.4], [0, 1.62, 0.4], 4.6, 4.5, 16, [1.0, 0.92, 0.76, 1.0], matUplight);
  mb.addCylinderBetween([0, 1.62, 0.4], [0, 1.66, 0.4], 3.7, 3.7, 16, gunmetal, matSteel);

  for (const sx of [-1, 1]) {
    mb.addBoxYSpan(sx * 6.1, 1.55, 15.2, -1.8, 0.95, 1.15, darkSteel, matSteel, 0.3);
    mb.addBoxYSpan(sx * 6.1, 1.55, 15.2,  3.2, 0.95, 1.15, darkSteel, matSteel, 0.3);
    mb.addBoxYSpan(sx * 5.6, 7.2, 7.5, 0.7, 2.2, 6.8, gunmetal, matSteel, 0.4);
    mb.addSafetyRailSpan(sx * 4.55, -2.6, sx * 4.55, 4.0, 7.5, 1.1, 2.2);
    for (let ly = 2.0; ly <= 7.4; ly += 0.45) {
      mb.addBox(sx * 5.6, ly, 3.85, 0.55, 0.05, 0.08, [0.88, 0.68, 0.14, 1.0], matArmor);
    }
    mb.addBoxYSpan(sx * 4.4, 1.55, 2.15, 4.6, 0.75, 0.65, darkSteel, matSteel, 0.5);
    mb.addBox(sx * 4.4, 2.05, 4.35, 0.55, 0.35, 0.12, [1.0, 0.94, 0.80, 1.0], matUplight);
  }

  for (const sx of [-1, 1]) {
    const legX = sx * 2.45;
    mb.addBoxYSpan(legX, 1.66, 2.55, 0.55, 2.35, 3.65, gunmetal, matSteel, 0.4);
    mb.addBoxYSpan(legX - 0.65, 1.66, 2.25, 2.55, 0.75, 1.1, armorColor, matArmor, 0.5);
    mb.addBoxYSpan(legX + 0.65, 1.66, 2.25, 2.55, 0.75, 1.1, armorColor, matArmor, 0.5);
    mb.addBoxYSpan(legX, 1.66, 2.25, -1.45, 1.25, 0.95, gunmetal, matSteel, 0.5);

    mb.addBoxYSpan(legX, 2.55, 5.95, 0.25, 1.65, 2.05, darkSteel, matSteel, 0.4);
    mb.addBoxYSpan(legX, 2.85, 5.85, 0.95, 1.95, 1.15, armorColor, matArmor, 0.4);
    mb.addCylinderBetween([legX - 0.55, 2.5, -0.65], [legX - 0.55, 5.6, -0.45], 0.16, 0.16, 8, [0.78, 0.82, 0.86, 1.0], matSteel);
    mb.addCylinderBetween([legX + 0.55, 2.5, -0.65], [legX + 0.55, 5.6, -0.45], 0.16, 0.16, 8, [0.78, 0.82, 0.86, 1.0], matSteel);

    mb.addCylinderBetween([legX - 1.05, 6.05, 0.35], [legX + 1.05, 6.05, 0.35], 0.68, 0.68, 12, gunmetal, matSteel);
    mb.addBoxYSpan(legX, 5.65, 6.85, 1.35, 1.75, 0.65, armorColor, matArmor, 0.5);

    mb.addBoxYSpan(legX * 0.92, 6.25, 8.95, 0.15, 1.85, 2.25, armorColor, matArmor, 0.4);
    mb.addCylinderBetween([-2.6, 8.75, 0.1], [2.6, 8.75, 0.1], 0.58, 0.58, 12, darkSteel, matSteel);
  }

  mb.addBoxYSpan(0, 8.25, 9.45, 0.15, 3.6, 2.6, gunmetal, matSteel, 0.4);
  mb.addBoxYSpan(0, 7.95, 9.25, 1.35, 1.55, 0.85, armorColor, matArmor, 0.5);
  mb.addCylinderBetween([0, 9.40, 0.1], [0, 9.65, 0.1], 1.45, 1.45, 14, darkSteel, matSteel);

  return mb.buildBuffers();
}

export function createMechTorsoMesh(armorColor = [0.76, 0.64, 0.34, 1.0]) {
  const mb = new MeshBuilder();
  const darkSteel = [0.13, 0.15, 0.18, 1.0];
  const gunmetal = [0.22, 0.25, 0.29, 1.0];
  const matArmor = { metallic: 0.58, roughness: 0.36, emissive: 0.0, matType: 5.0 };
  const matSteel = { metallic: 0.86, roughness: 0.28, emissive: 0.0, matType: 0.0 };
  const matOptic = { metallic: 0.1, roughness: 0.1, emissive: 5.0, matType: 1.0 };

  mb.addBoxYSpan(0, 0.0, 4.1, 0.0, 5.2, 3.6, armorColor, matArmor, 0.35);
  mb.addBoxYSpan(0, 0.8, 3.5, 1.85, 2.8, 1.4, gunmetal, matSteel, 0.4);
  mb.addBoxYSpan(0, 1.6, 3.1, 2.45, 2.1, 0.6, armorColor, matArmor, 0.45);
  mb.addBox(-0.68, 2.75, 2.78, 0.52, 0.24, 0.10, [1.0, 0.84, 0.42, 1.0], matOptic);
  mb.addBox( 0.68, 2.75, 2.78, 0.52, 0.24, 0.10, [1.0, 0.84, 0.42, 1.0], matOptic);
  mb.addBox(0, 2.15, 2.78, 0.36, 0.36, 0.12, [0.35, 0.82, 1.0, 1.0], matOptic);

  for (const sx of [-1, 1]) {
    mb.addBoxYSpan(sx * 2.95, 2.65, 4.65, 0.0, 1.45, 3.4, armorColor, matArmor, 0.4);
    mb.addBoxYSpan(sx * 3.65, 2.85, 4.85, 0.0, 0.32, 3.6, gunmetal, matSteel, 0.4);
    mb.addCylinderBetween([sx * 2.5, 3.15, 0], [sx * 3.75, 3.15, 0], 0.68, 0.68, 12, darkSteel, matSteel);
  }

  mb.addBoxYSpan(-1.55, 4.1, 5.05, -0.4, 1.1, 2.2, gunmetal, matSteel, 0.4);
  mb.addCylinderBetween([-1.55, 4.85, -0.6], [-1.55, 5.55, 3.85], 0.34, 0.26, 10, darkSteel, matSteel);
  mb.addBoxYSpan(0, 0.6, 3.8, -2.15, 3.8, 1.2, darkSteel, matSteel, 0.4);

  return mb.buildBuffers();
}

export function createMechArmMesh(isRightArm, armorColor = [0.76, 0.64, 0.34, 1.0]) {
  const mb = new MeshBuilder();
  const sign = isRightArm ? 1 : -1;
  const darkSteel = [0.13, 0.15, 0.18, 1.0];
  const gunmetal = [0.22, 0.25, 0.29, 1.0];
  const matArmor = { metallic: 0.58, roughness: 0.36, emissive: 0.0, matType: 5.0 };
  const matSteel = { metallic: 0.86, roughness: 0.28, emissive: 0.0, matType: 0.0 };

  mb.addBox(sign * 0.45, -1.25, 0, 1.25, 2.35, 1.35, armorColor, matArmor, 0.4);
  mb.addCylinderBetween([sign * -0.25, -2.6, 0], [sign * 1.15, -2.6, 0], 0.52, 0.52, 10, darkSteel, matSteel);
  mb.addBox(sign * 0.50, -3.75, 0.85, 1.45, 2.15, 2.25, gunmetal, matSteel, 0.4);
  mb.addBox(sign * 0.55, -3.65, 1.05, 1.55, 1.65, 1.85, armorColor, matArmor, 0.4);

  if (isRightArm) {
    mb.addCylinderBetween([sign * 0.35, -3.85, 1.9], [sign * 0.35, -3.85, 4.1], 0.22, 0.20, 8, darkSteel, matSteel);
    mb.addCylinderBetween([sign * 0.85, -3.85, 1.9], [sign * 0.85, -3.85, 4.1], 0.22, 0.20, 8, darkSteel, matSteel);
  } else {
    mb.addBox(sign * 0.50, -4.45, 2.05, 1.35, 1.25, 1.35, darkSteel, matSteel, 0.5);
    for (const mx of [-0.28, 0.28]) {
      for (const my of [-4.22, -4.68]) {
        mb.addCylinderBetween([sign * 0.50 + mx, my, 2.65], [sign * 0.50 + mx, my, 2.78], 0.18, 0.18, 8, [0.88, 0.65, 0.15, 1.0], matArmor);
      }
    }
  }
  return mb.buildBuffers();
}

// ============================================================================
// OVERHEAD CRANES, ROTARY HANGAR CRANE, MOLTEN LADLES, CASTERS & STORAGE ASRS!
// ============================================================================

export function createOverheadBridgeGirderMesh(spanWidth = 34.0) {
  const mb = new MeshBuilder();
  const craneGrey = [0.78, 0.81, 0.85, 1.0];
  const hazardStripe = [0.85, 0.22, 0.16, 1.0];
  const darkSteel = [0.16, 0.18, 0.22, 1.0];
  const matCrane = { metallic: 0.62, roughness: 0.34, emissive: 0.0, matType: 0.0 };
  const matStripe = { metallic: 0.42, roughness: 0.42, emissive: 0.0, matType: 5.0 };

  const hs = spanWidth * 0.5;
  mb.addBox(0, 0.45, -0.85, spanWidth, 0.95, 0.65, craneGrey, matCrane, 0.25);
  mb.addBox(0, 0.45,  0.85, spanWidth, 0.95, 0.65, craneGrey, matCrane, 0.25);
  for (let x = -hs + 3; x <= hs - 3; x += 4.5) {
    mb.addBox(x, 0.45, 1.19, 2.1, 0.42, 0.04, hazardStripe, matStripe, 0.5);
    mb.addBox(x, 0.45, -1.19, 2.1, 0.42, 0.04, hazardStripe, matStripe, 0.5);
  }
  for (const sx of [-1, 1]) {
    mb.addBox(sx * (hs - 0.45), 0.35, 0, 1.1, 0.85, 3.4, darkSteel, matCrane, 0.4);
    for (const wz of [-1.2, 1.2]) {
      mb.addCylinderBetween([sx * (hs - 0.85), -0.05, wz], [sx * (hs - 0.05), -0.05, wz], 0.32, 0.32, 10, darkSteel, matCrane);
    }
  }
  return mb.buildBuffers();
}

export function createCraneTrolleyMesh() {
  const mb = new MeshBuilder();
  const darkSteel = [0.16, 0.18, 0.22, 1.0];
  const safetyYellow = [0.88, 0.68, 0.12, 1.0];
  const matSteel = { metallic: 0.82, roughness: 0.30, emissive: 0.0, matType: 0.0 };
  const matYellow = { metallic: 0.45, roughness: 0.38, emissive: 0.0, matType: 5.0 };

  mb.addBox(0, 0.95, 0, 2.8, 0.85, 2.5, safetyYellow, matYellow, 0.5);
  mb.addCylinderBetween([-0.9, 0.55, 0], [0.9, 0.55, 0], 0.42, 0.42, 12, darkSteel, matSteel);
  return mb.buildBuffers();
}

export function createCranePayloadMesh() {
  const mb = new MeshBuilder();
  const darkSteel = [0.15, 0.17, 0.20, 1.0];
  const safetyYellow = [0.88, 0.68, 0.12, 1.0];
  const armorPlate = [0.32, 0.36, 0.42, 1.0];
  const matSteel = { metallic: 0.84, roughness: 0.28, emissive: 0.0, matType: 0.0 };
  const matYellow = { metallic: 0.45, roughness: 0.38, emissive: 0.0, matType: 5.0 };

  mb.addBox(0, -0.35, 0, 4.4, 0.65, 2.8, safetyYellow, matYellow, 0.5);
  for (const sx of [-1.8, 1.8]) {
    for (const sz of [-1.0, 1.0]) {
      mb.addBox(sx, -1.25, sz, 0.28, 1.35, 0.28, darkSteel, matSteel, 0.5);
    }
  }
  mb.addBox(0, -2.05, 0, 3.8, 1.65, 4.8, armorPlate, matSteel, 0.35);
  mb.addCylinderBetween([0, -2.05, -2.6], [0, -2.05, 2.6], 0.72, 0.72, 12, darkSteel, matSteel);
  mb.addBox(0, -0.05, 1.42, 0.45, 0.22, 0.12, [1.0, 0.58, 0.08, 1.0], {
    metallic: 0.1, roughness: 0.2, emissive: 3.8, matType: 1.0
  });
  return mb.buildBuffers();
}

// Giant Yellow Rotating Twin-Boom Hangar Hub Crane (`63272780d5f3960887e070f776719308.jpg`!)
// Suspended from Hangar Roof Structure at (0,0,0), rotates around Y, spans 64m across the Finished Hangar!
export function createRotaryHangarCraneMesh() {
  const mb = new MeshBuilder();
  const craneYellow = [0.88, 0.66, 0.10, 1.0];
  const darkSteel = [0.13, 0.15, 0.18, 1.0];
  const matYellow = { metallic: 0.46, roughness: 0.34, emissive: 0.0, matType: 5.0 };
  const matSteel = { metallic: 0.86, roughness: 0.28, emissive: 0.0, matType: 0.0 };
  const matGlow = { metallic: 0.1, roughness: 0.15, emissive: 3.8, matType: 1.0 };

  // Central octagonal rotating core hub hanging from ceiling turntable (y = -7.5 .. 0.0)
  mb.addCylinderBetween([0, -1.2, 0], [0, 0.0, 0], 3.8, 4.2, 12, darkSteel, matSteel);
  mb.addBoxYSpan(0, -7.2, -1.2, 0, 5.2, 5.2, darkSteel, matSteel, 0.35);
  mb.addBoxYSpan(0, -5.8, -2.4, 0, 5.8, 5.8, craneYellow, matYellow, 0.4);
  //Twin heavy yellow cantilevered box-girder booms extending X = -31 .. +31m!
  mb.addBox(0, -3.8, -0.9, 62.0, 1.65, 0.85, craneYellow, matYellow, 0.25);
  mb.addBox(0, -3.8,  0.9, 62.0, 1.65, 0.85, craneYellow, matYellow, 0.25);
  // Diagonal stay-rods from top of hub down to outer boom arms
  for (const sx of [-1, 1]) {
    mb.addCylinderBetween([sx * 2.4, -1.4, 0], [sx * 24.0, -3.0, 0], 0.16, 0.16, 8, darkSteel, matSteel);
    // End hoist pods with clamped mech/gunship transport containers
    mb.addBoxYSpan(sx * 26.5, -8.5, -4.6, 0, 3.8, 3.4, darkSteel, matSteel, 0.4);
    mb.addBoxYSpan(sx * 26.5, -10.8, -8.5, 0, 4.6, 5.8, [0.30, 0.35, 0.40, 1.0], matSteel, 0.4);
    mb.addBox(sx * 26.5, -4.8, 1.8, 0.9, 0.3, 0.2, [1.0, 0.72, 0.15, 1.0], matGlow);
  }
  return mb.buildBuffers();
}

// Molten Steel Foundry Ladle Bucket suspended on Overhead Trunnion Yoke (`cad2a52cb399b57c0424876d12a989f1.jpg`!)
// Pivots around horizontal trunnion axle at (0,0,0) to tilt and pour liquid steel into tundishes!
export function createMoltenSteelLadleMesh() {
  const mb = new MeshBuilder();
  const crucibleIron = [0.24, 0.20, 0.18, 1.0];
  const darkYoke = [0.12, 0.13, 0.16, 1.0];
  const moltenGold = [1.0, 0.72, 0.16, 1.0];
  const matIron = { metallic: 0.78, roughness: 0.46, emissive: 0.0, matType: 0.0 };
  const matMolten = { metallic: 0.1, roughness: 0.1, emissive: 7.5, matType: 1.0 };

  // Tapered cylindrical refractory steel bucket (centered around trunnion pivot (0,0,0))
  mb.addCylinderBetween([0, -3.2, 0], [0, 1.6, 0], 2.05, 2.55, 18, crucibleIron, matIron);
  // Reinforcing steel belly bands + trunnion pins at (±2.65, 0, 0)
  mb.addCylinderBetween([0, -0.4, 0], [0, 0.35, 0], 2.52, 2.58, 18, darkYoke, matIron);
  mb.addCylinderBetween([-3.1, 0, 0], [3.1, 0, 0], 0.38, 0.38, 10, darkYoke, matIron);
  // Glowing white-gold molten steel pool inside top rim + pouring lip on +Z!
  mb.addCylinderBetween([0, 1.25, 0], [0, 1.56, 0], 2.35, 2.38, 18, moltenGold, matMolten);
  mb.addBox(0, 1.48, 2.35, 1.05, 0.35, 0.85, moltenGold, matMolten);
  return mb.buildBuffers();
}

// Ladle Overhead J-Hook Trunnion Hanger (connects overhead monorail at y = +5.2m down to ladle trunnions at (0,0,0))
export function createLadleYokeHangerMesh() {
  const mb = new MeshBuilder();
  const darkSteel = [0.14, 0.16, 0.19, 1.0];
  const matSteel = { metallic: 0.86, roughness: 0.32, emissive: 0.0, matType: 0.0 };

  mb.addBoxYSpan(0, 4.3, 5.2, 0, 6.6, 1.4, darkSteel, matSteel, 0.4);
  for (const sx of [-2.9, 2.9]) {
    mb.addBoxYSpan(sx, -0.45, 4.5, 0, 0.42, 0.95, darkSteel, matSteel, 0.4);
    mb.addCylinderBetween([sx - 0.3, 0, 0], [sx + 0.3, 0, 0], 0.62, 0.62, 12, darkSteel, matSteel);
  }
  return mb.buildBuffers();
}

// Glowing Molten Steel Pouring Stream Ribbon (scales dynamically during ladle tilt!)
export function createMoltenPourStreamMesh() {
  const mb = new MeshBuilder();
  const matMolten = { metallic: 0.05, roughness: 0.1, emissive: 9.2, matType: 1.0 };
  // Curved parabolic cascade from ladle lip (0, 0, 0) down to tundish vat (0, -8.2, 2.2)
  const segs = 8;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const p0 = [0, -8.2 * t0 * t0, 2.1 * t0];
    const p1 = [0, -8.2 * t1 * t1, 2.1 * t1];
    mb.addCylinderBetween(p0, p1, 0.36 + t0 * 0.14, 0.36 + t1 * 0.14, 10, [1.0, 0.78, 0.22, 1.0], matMolten);
  }
  return mb.buildBuffers();
}

// Continuous-Caster Glowing Red-Orange Steel Slab Strand (`8b074999e990414880c38781406f9a34.jpg`!)
export function createCasterHotStrandMesh() {
  const mb = new MeshBuilder();
  mb.addBox(0, 0.18, 0, 1.35, 0.36, 7.5, [1.0, 0.46, 0.08, 1.0], {
    metallic: 0.2, roughness: 0.3, emissive: 5.8, matType: 1.0
  }, 0.4);
  return mb.buildBuffers();
}

// Automated High-Bay ASRS Storage Stacker Crane (`98abe71b7139a9ab2fb449d8b745042c.jpg` Warehouse Vault!)
// Rides floor rail at y=0 up to ceiling guide rail at y=22.5m!
export function createASRSStackerMastMesh() {
  const mb = new MeshBuilder();
  const yellow = [0.88, 0.66, 0.12, 1.0];
  const darkSteel = [0.14, 0.16, 0.20, 1.0];
  const matYellow = { metallic: 0.48, roughness: 0.34, emissive: 0.0, matType: 5.0 };
  const matSteel = { metallic: 0.84, roughness: 0.30, emissive: 0.0, matType: 0.0 };

  // Bottom wheeled rail carriage (y = 0 .. 0.85m)
  mb.addBoxYSpan(0, 0.12, 0.85, 0, 2.2, 5.2, yellow, matYellow, 0.4);
  for (const sz of [-2.1, 2.1]) {
    mb.addCylinderBetween([-0.9, 0.28, sz], [0.9, 0.28, sz], 0.28, 0.28, 10, darkSteel, matSteel);
  }
  // Twin vertical mast columns rising from y = 0.85m to top guide rail at y = 22.4m!
  mb.addBoxYSpan(0, 0.85, 22.4, -1.45, 0.55, 0.55, yellow, matYellow, 0.3);
  mb.addBoxYSpan(0, 0.85, 22.4,  1.45, 0.55, 0.55, yellow, matYellow, 0.3);
  for (let y = 3.0; y <= 21.0; y += 3.0) {
    mb.addBox(0, y, 0, 0.38, 0.28, 2.8, darkSteel, matSteel, 0.5);
  }
  mb.addBoxYSpan(0, 22.1, 22.55, 0, 1.4, 3.8, darkSteel, matSteel, 0.4);
  return mb.buildBuffers();
}

export function createASRSStackerCarriageMesh() {
  const mb = new MeshBuilder();
  const darkSteel = [0.15, 0.18, 0.22, 1.0];
  const crateCol = [0.24, 0.30, 0.36, 1.0];
  const matSteel = { metallic: 0.84, roughness: 0.30, emissive: 0.0, matType: 0.0 };
  const matGlow = { metallic: 0.1, roughness: 0.15, emissive: 3.8, matType: 1.0 };

  mb.addBoxYSpan(0, 0.0, 0.55, 0, 2.8, 2.7, darkSteel, matSteel, 0.5);
  // Heavy ordnance / mech spare-part container carried on telescopic forks
  mb.addBoxYSpan(0, 0.55, 2.15, 0, 2.4, 2.3, crateCol, matSteel, 0.5);
  mb.addBox(1.22, 1.35, 0, 0.08, 0.35, 0.9, [0.22, 0.88, 1.0, 1.0], matGlow);
  return mb.buildBuffers();
}

export function createAutonomousAGVMesh() {
  const mb = new MeshBuilder();
  const agvYellow = [0.88, 0.70, 0.12, 1.0];
  const darkSteel = [0.14, 0.16, 0.19, 1.0];
  const crateGrey = [0.28, 0.32, 0.36, 1.0];
  const matYellow = { metallic: 0.42, roughness: 0.38, emissive: 0.0, matType: 5.0 };
  const matSteel = { metallic: 0.82, roughness: 0.32, emissive: 0.0, matType: 0.0 };

  for (const sx of [-0.95, 0.95]) {
    for (const sz of [-1.45, 1.45]) {
      mb.addCylinderBetween([sx - 0.16, 0.28, sz], [sx + 0.16, 0.28, sz], 0.28, 0.28, 10, darkSteel, matSteel);
    }
  }
  mb.addBoxYSpan(0, 0.22, 0.62, 0, 2.2, 3.8, agvYellow, matYellow, 0.5);
  mb.addCylinderBetween([-0.85, 0.62, -1.2], [0.85, 1.35, 1.2], 0.07, 0.07, 6, darkSteel, matSteel);
  mb.addCylinderBetween([-0.85, 1.35, -1.2], [0.85, 0.62, 1.2], 0.07, 0.07, 6, darkSteel, matSteel);
  mb.addBoxYSpan(0, 1.32, 1.50, 0, 2.25, 3.85, agvYellow, matYellow, 0.5);
  mb.addBoxYSpan(0, 1.50, 2.45, -0.3, 1.65, 2.2, crateGrey, matSteel, 0.5);
  mb.addCylinderBetween([0, 0.62, 1.92], [0, 0.85, 1.92], 0.18, 0.15, 10, [0.15, 0.78, 1.0, 1.0], {
    metallic: 0.1, roughness: 0.1, emissive: 3.6, matType: 1.0
  });
  return mb.buildBuffers();
}

export function createForgePressRamMesh() {
  const mb = new MeshBuilder();
  const darkSteel = [0.16, 0.18, 0.22, 1.0];
  const safetyOrange = [0.86, 0.42, 0.10, 1.0];
  const matSteel = { metallic: 0.88, roughness: 0.24, emissive: 0.0, matType: 0.0 };
  const matOrange = { metallic: 0.45, roughness: 0.42, emissive: 0.0, matType: 5.0 };

  mb.addCylinderBetween([0, 1.4, 0], [0, 7.5, 0], 0.68, 0.68, 14, [0.78, 0.82, 0.86, 1.0], matSteel);
  mb.addCylinderBetween([-1.8, 1.4, 0], [-1.8, 7.5, 0], 0.28, 0.28, 10, [0.72, 0.76, 0.80, 1.0], matSteel);
  mb.addCylinderBetween([ 1.8, 1.4, 0], [ 1.8, 7.5, 0], 0.28, 0.28, 10, [0.72, 0.76, 0.80, 1.0], matSteel);
  mb.addBoxYSpan(0, 0.0, 1.45, 0, 5.4, 3.8, safetyOrange, matOrange, 0.4);
  mb.addBoxYSpan(0, -0.45, 0.0, 0, 4.6, 3.2, darkSteel, matSteel, 0.5);
  return mb.buildBuffers();
}

// White Minster-Style Heavy Stamping Press Ram (`4343b2e2201ad3467a4ef44c6b23e2cd.jpg`!)
// Slides vertically in the press throat; local origin is the TOP of the ram block.
export function createMinsterRamMesh() {
  const mb = new MeshBuilder();
  const whiteEnamel = [0.86, 0.88, 0.90, 1.0];
  const darkSteel = [0.16, 0.18, 0.21, 1.0];
  const hazard = [0.88, 0.68, 0.12, 1.0];
  const matWhite = { metallic: 0.35, roughness: 0.30, emissive: 0.0, matType: 5.0 };
  const matSteel = { metallic: 0.86, roughness: 0.26, emissive: 0.0, matType: 0.0 };

  // Twin polished guide rods running up into the crown
  for (const sz of [-1.55, 1.55]) {
    mb.addCylinderBetween([0, -5.4, sz], [0, 0.0, sz], 0.26, 0.26, 10, [0.80, 0.83, 0.87, 1.0], matSteel);
  }
  // Heavy white ram slide block + tool holder + yellow hazard band
  mb.addBoxYSpan(0, -3.5, -0.35, 0, 4.3, 4.1, whiteEnamel, matWhite, 0.35);
  mb.addBoxYSpan(0, -3.62, -3.28, 0, 4.5, 4.3, hazard, matWhite, 0.6);
  mb.addBoxYSpan(0, -4.9, -3.62, 0, 3.6, 3.4, darkSteel, matSteel, 0.45);
  mb.addBox(0, -3.05, 2.16, 1.5, 0.34, 0.10, [1.0, 0.72, 0.12, 1.0], {
    metallic: 0.1, roughness: 0.2, emissive: 3.2, matType: 1.0
  });
  return mb.buildBuffers();
}

export function createHotSteelBilletMesh() {
  const mb = new MeshBuilder();
  mb.addBox(0, 0.32, 0, 2.8, 0.64, 3.8, [1.0, 0.38, 0.06, 1.0], {
    metallic: 0.35, roughness: 0.45, emissive: 3.4, matType: 1.0
  }, 0.5);
  return mb.buildBuffers();
}

export function createUnitBoxMesh() {
  const mb = new MeshBuilder();
  mb.addBox(0, 0, 0, 1, 1, 1, [1, 1, 1, 1], {
    metallic: 0.2, roughness: 0.3, emissive: 1.0, matType: 1.0
  }, 1.0);
  return mb.buildBuffers();
}

export function createCableCylinderMesh() {
  const mb = new MeshBuilder();
  mb.addCylinderBetween([0, 0, 0], [0, 1, 0], 0.06, 0.06, 6, [0.18, 0.20, 0.23, 1.0], {
    metallic: 0.88, roughness: 0.30, emissive: 0.0, matType: 0.0
  });
  return mb.buildBuffers();
}
