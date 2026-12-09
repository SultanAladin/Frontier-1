/* ============================================================================
   GroundNetwork/src/core/mesh.js
   Surface -> welded indexed mesh.

   Everything the ground network makes arrives here as quad strips or ribbon
   rails and leaves as:

     positions  Float32Array (x, y, z)
     normals    Float32Array
     uvs        Float32Array (planar metric UVs, metres, so shaders can do
                              world-scale detail with no textures baked)
     colours    Float32Array (per-vertex tint: asphalt / kerb / paver / crack)
     indices    Uint32Array  (two triangles per quad, consistent winding)

   Welding is on a 1 mm grid so every seam the junction lattice and the ribbon
   builder claim to share really is shared: one vertex, no gap, no z-fight.
   ==========================================================================*/

export class MeshBuilder {
  constructor({ weldTol = 0.001 } = {}) {
    this.weldTol = weldTol;
    this.positions = [];
    this.normals = [];
    this.uvs = [];
    this.colours = [];
    this.indices = [];
    this.map = new Map();
    this.stats = { vertices: 0, quads: 0, triangles: 0, welded: 0 };
  }

  _key(x, y, z) {
    const t = this.weldTol;
    return `${Math.round(x / t)},${Math.round(y / t)},${Math.round(z / t)}`;
  }

  vertex(p, normal = [0, 0, 1], colour = [1, 1, 1], uv = null) {
    const k = this._key(p[0], p[1], p[2]);
    const hit = this.map.get(k);
    if (hit !== undefined) {
      // keep the first colour; average would drift between runs
      return hit;
    }
    const i = this.positions.length / 3;
    this.positions.push(p[0], p[1], p[2]);
    this.normals.push(normal[0], normal[1], normal[2]);
    this.uvs.push(uv ? uv[0] : p[0], uv ? uv[1] : p[1]);
    this.colours.push(colour[0], colour[1], colour[2]);
    this.map.set(k, i);
    this.stats.vertices++;
    return i;
  }

  /** Add a quad from four 3D points (CCW seen from above). */
  quad(a, b, c, d, colourTop, colourEdge) {
    const n = normalOfQuad(a, b, c, d);
    const col = colourTop || [1, 1, 1];
    const i0 = this.vertex(a, n, col);
    const i1 = this.vertex(b, n, col);
    const i2 = this.vertex(c, n, col);
    const i3 = this.vertex(d, n, col);
    if (i0 === i1 || i1 === i2 || i2 === i3) {
      // degenerate in plan: emit as a triangle pair only if there is area
      const area = quadArea(a, b, c, d);
      if (area < 1e-9) return false;
    }
    this.indices.push(i0, i1, i2, i0, i2, i3);
    this.stats.quads++;
    this.stats.triangles += 2;
    void colourEdge;
    return true;
  }

  /** Add a vertical face (a kerb cheek, a crack wall). */
  wall(a, b, c, d, colour) {
    const n = normalOfQuad(a, b, c, d);
    const col = colour || [0.7, 0.7, 0.7];
    const i0 = this.vertex(a, n, col);
    const i1 = this.vertex(b, n, col);
    const i2 = this.vertex(c, n, col);
    const i3 = this.vertex(d, n, col);
    this.indices.push(i0, i1, i2, i0, i2, i3);
    this.stats.quads++;
    this.stats.triangles += 2;
  }

  /**
   * Triangulate an arbitrary planar loop as a fan about its centroid.
   * Only used for the few shapes that cannot be expressed as quads (the
   * cul-de-sac cap and the bend elbow); everything else stays quads.
   */
  fan(loop3d, colour) {
    if (loop3d.length < 3) return;
    const c = [0, 0, 0];
    for (const p of loop3d) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
    c[0] /= loop3d.length; c[1] /= loop3d.length; c[2] /= loop3d.length;
    const col = colour || [1, 1, 1];
    const ci = this.vertex(c, [0, 0, 1], col);
    const ring = loop3d.map((p) => this.vertex(p, [0, 0, 1], col));
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      this.indices.push(ci, ring[i], ring[j]);
      this.stats.triangles++;
    }
    this.stats.quads += ring.length; // approximate
  }

  toJSON() {
    return {
      positions: Array.from(this.positions),
      normals: Array.from(this.normals),
      uvs: Array.from(this.uvs),
      colours: Array.from(this.colours),
      indices: Array.from(this.indices),
      stats: { ...this.stats },
    };
  }

  toArrays() {
    return {
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      uvs: new Float32Array(this.uvs),
      colours: new Float32Array(this.colours),
      indices: new Uint32Array(this.indices),
      stats: { ...this.stats },
    };
  }
}

/* -------------------------------------------------------------------------- */

export function normalOfQuad(a, b, c, d) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
  const w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
  const n = [
    u[1] * v[2] - u[2] * v[1] + u[1] * w[2] - u[2] * w[1],
    u[2] * v[0] - u[0] * v[2] + u[2] * w[0] - u[0] * w[2],
    u[0] * v[1] - u[1] * v[0] + u[0] * w[1] - u[1] * w[0],
  ];
  const l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
}

export function quadArea(a, b, c, d) {
  // Newell
  let ax = 0, ay = 0, az = 0;
  const pts = [a, b, c, d];
  for (let i = 0; i < 4; i++) {
    const p = pts[i], q = pts[(i + 1) % 4];
    ax += (p[1] - q[1]) * (p[2] + q[2]);
    ay += (p[2] - q[2]) * (p[0] + q[0]);
    az += (p[0] - q[0]) * (p[1] + q[1]);
  }
  return 0.5 * Math.hypot(ax, ay, az);
}

/* -------------------------------------------------------------------------- */
/*                          higher level mesh builders                        */
/* -------------------------------------------------------------------------- */

/**
 * Ribbon a corridor: for each segment between centreline samples, emit a quad
 * from its trimmed start to its trimmed end, plus the kerb walls when the
 * corridor has a footway. Heights come from the height field so the road
 * crown matches the junction patch exactly at the seam.
 */
export function ribbonCorridor(mesh, corridor, heightField, colour) {
  const pts = corridor.ribbon || corridor.pts;
  if (!pts || pts.length < 2) return;
  const hw = corridor.halfWidth;
  const zAt = (p, w) => heightField.roadZ ? heightField.roadZ(w, hw, corridor.cls) : heightField.groundZ;
  void zAt;
  const hwFn = typeof hw === 'function' ? hw : () => hw;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dir = v2norm([b[0] - a[0], b[1] - a[1]]);
    const side = [-dir[1], dir[0]];
    const ha = hwFn(0), hb = hwFn(1);
    const aL = [a[0] + side[0] * ha, a[1] + side[1] * ha];
    const aR = [a[0] - side[0] * ha, a[1] - side[1] * ha];
    const bL = [b[0] + side[0] * hb, b[1] + side[1] * hb];
    const bR = [b[0] - side[0] * hb, b[1] - side[1] * hb];
    const zA = heightField.roadZ(0, ha, corridor.cls);
    const zB = heightField.roadZ(0, hb, corridor.cls);
    // crown: centre is highest, edges slightly lower — emit as 2 quads so the
    // crown survives (left half + right half, crown ridge on the centreline)
    const midA = [a[0], a[1]], midB = [b[0], b[1]];
    const zMidA = heightField.groundZ, zMidB = heightField.groundZ;
    mesh.quad(
      [aL[0], aL[1], zA], [midA[0], midA[1], zMidA], [midB[0], midB[1], zMidB], [bL[0], bL[1], zB],
      colour
    );
    mesh.quad(
      [midA[0], midA[1], zMidA], [aR[0], aR[1], zA], [bR[0], bR[1], zB], [midB[0], midB[1], zMidB],
      colour
    );
  }
}

function v2norm(v) {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
}

/** Emit an axis patch's cells as quads at a constant height. */
export function junctionToMesh(mesh, patch, heightField, colour) {
  for (const cell of patch.cells) {
    const q = cell.quad;
    if (q.length !== 4) continue;
    const z = heightField.groundZ;
    mesh.quad(
      [q[0][0], q[0][1], z],
      [q[1][0], q[1][1], z],
      [q[2][0], q[2][1], z],
      [q[3][0], q[3][1], z],
      colour
    );
  }
}
