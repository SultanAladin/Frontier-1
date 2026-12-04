// Geometry accumulation helpers: profile sweeps along the track, boxes, walls with holes.
import * as THREE from 'three/webgpu';
import { newFrame } from './track.js';

const _fr = newFrame();
const _v = new THREE.Vector3(), _n = new THREE.Vector3();

export class GeoBuilder {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.idx = []; this.col = null; }
  get vcount() { return this.pos.length / 3; }

  /**
   * Sweep a 2D open polyline (profile coords: x = right, y = up from floor centre)
   * along the track between s0..s1. Hard edges (flat shading per edge).
   * opts: inward (normals toward `center`), uTile, vTile (metres per texture tile),
   *       step, smooth (shared normals, radial from center), transform(x,y,s) -> [x,y]
   */
  sweep(track, s0, s1, pts, opts = {}) {
    const { inward = true, center = [0, 5], uTile = 8, vTile = 8, step = 2, smooth = false, transform = null, uOffset = 0 } = opts;
    const rings = [];
    for (let s = s0; s < s1 - 1e-3; s += step) rings.push(s);
    rings.push(s1);
    if (rings.length < 2) return;
    const P = (s, x, y, out) => {
      track.frame(s, _fr);
      if (transform) [x, y] = transform(x, y, s);
      return out.copy(_fr.P).addScaledVector(_fr.B, x).addScaledVector(_fr.N, y);
    };
    if (smooth) {
      // shared vertices, normals radial from `center` (pipes, tubes)
      const base = this.vcount;
      const m = pts.length;
      let ulen = [0];
      for (let k = 1; k < m; k++) ulen.push(ulen[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
      for (const s of rings) {
        track.frame(s, _fr);
        for (let k = 0; k < m; k++) {
          const [x, y] = pts[k];
          P(s, x, y, _v);
          let nx = x - center[0], ny = y - center[1];
          const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
          if (inward) { nx = -nx; ny = -ny; }
          _n.copy(_fr.B).multiplyScalar(nx).addScaledVector(_fr.N, ny).normalize();
          this.pos.push(_v.x, _v.y, _v.z); this.nor.push(_n.x, _n.y, _n.z);
          this.uv.push((ulen[k] + uOffset) / uTile, s / vTile);
        }
      }
      this._stitch(base, rings.length, m, inward, center, pts, track, rings);
      return;
    }
    let ucum = uOffset;
    for (let k = 0; k < pts.length - 1; k++) {
      const [x0, y0] = pts[k], [x1, y1] = pts[k + 1];
      const ex = x1 - x0, ey = y1 - y0;
      const el = Math.hypot(ex, ey);
      if (el < 1e-5) continue;
      let nx = ey / el, ny = -ex / el;
      const mx = (x0 + x1) / 2 - center[0], my = (y0 + y1) / 2 - center[1];
      const outwardDot = nx * mx + ny * my;
      if ((inward && outwardDot > 0) || (!inward && outwardDot < 0)) { nx = -nx; ny = -ny; }
      const base = this.vcount;
      for (const s of rings) {
        track.frame(s, _fr);
        _n.copy(_fr.B).multiplyScalar(nx).addScaledVector(_fr.N, ny).normalize();
        P(s, x0, y0, _v); this.pos.push(_v.x, _v.y, _v.z); this.nor.push(_n.x, _n.y, _n.z); this.uv.push(ucum / uTile, s / vTile);
        P(s, x1, y1, _v); this.pos.push(_v.x, _v.y, _v.z); this.nor.push(_n.x, _n.y, _n.z); this.uv.push((ucum + el) / uTile, s / vTile);
      }
      // winding check on first quad
      const a = base, b = base + 1, c = base + 2;
      const A = new THREE.Vector3().fromArray(this.pos, a * 3), Bv = new THREE.Vector3().fromArray(this.pos, b * 3), C = new THREE.Vector3().fromArray(this.pos, c * 3);
      const gN = new THREE.Vector3().subVectors(Bv, A).cross(new THREE.Vector3().subVectors(C, A));
      const want = new THREE.Vector3().fromArray(this.nor, a * 3);
      const flip = gN.dot(want) < 0;
      for (let r = 0; r < rings.length - 1; r++) {
        const i0 = base + r * 2, i1 = i0 + 1, j0 = i0 + 2, j1 = i0 + 3;
        if (!flip) this.idx.push(i0, i1, j0, i1, j1, j0);
        else this.idx.push(i0, j0, i1, i1, j0, j1);
      }
      ucum += el;
    }
  }

  _stitch(base, nr, m, inward, center, pts, track, rings) {
    // decide winding by comparing first triangle normal with stored normal
    const A = new THREE.Vector3().fromArray(this.pos, base * 3);
    const Bv = new THREE.Vector3().fromArray(this.pos, (base + 1) * 3);
    const C = new THREE.Vector3().fromArray(this.pos, (base + m) * 3);
    const gN = new THREE.Vector3().subVectors(Bv, A).cross(new THREE.Vector3().subVectors(C, A));
    const want = new THREE.Vector3().fromArray(this.nor, base * 3).add(new THREE.Vector3().fromArray(this.nor, (base + 1) * 3));
    const flip = gN.dot(want) < 0;
    for (let r = 0; r < nr - 1; r++) {
      for (let k = 0; k < m - 1; k++) {
        const i0 = base + r * m + k, i1 = i0 + 1, j0 = i0 + m, j1 = j0 + 1;
        if (!flip) this.idx.push(i0, i1, j0, i1, j1, j0);
        else this.idx.push(i0, j0, i1, i1, j0, j1);
      }
    }
  }

  // append an existing (indexed or not) geometry transformed by a matrix
  addGeometry(g, matrix) {
    const geo = g.index ? g : g; // works for both
    const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
    const base = this.vcount;
    const nm = new THREE.Matrix3().getNormalMatrix(matrix);
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      this.pos.push(_v.x, _v.y, _v.z);
      if (nor) { _n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); this.nor.push(_n.x, _n.y, _n.z); } else this.nor.push(0, 1, 0);
      if (uv) this.uv.push(uv.getX(i), uv.getY(i)); else this.uv.push(0, 0);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) this.idx.push(base + geo.index.getX(i));
    else for (let i = 0; i < pos.count; i++) this.idx.push(base + i);
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const big = this.vcount > 65535;
    g.setIndex(big ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

// offset a convex closed polygon (CCW or CW) by d (positive = outward)
export function offsetPoly(pts, d) {
  const n = pts.length;
  // signed area to know orientation
  let area = 0;
  for (let i = 0; i < n; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n]; area += x0 * y1 - x1 * y0; }
  const sgn = area > 0 ? 1 : -1;
  const lines = [];
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n];
    const ex = x1 - x0, ey = y1 - y0, l = Math.hypot(ex, ey);
    const nx = (ey / l) * sgn, ny = (-ex / l) * sgn; // outward normal
    lines.push({ px: x0 + nx * d, py: y0 + ny * d, dx: ex / l, dy: ey / l });
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = lines[(i - 1 + n) % n], b = lines[i];
    const den = a.dx * b.dy - a.dy * b.dx;
    if (Math.abs(den) < 1e-6) { out.push([b.px, b.py]); continue; }
    const t = ((b.px - a.px) * b.dy - (b.py - a.py) * b.dx) / den;
    out.push([a.px + a.dx * t, a.py + a.dy * t]);
  }
  return out;
}

// ring (extruded frame) geometry from outer/inner polygons in local XY, depth along Z
export function ringGeometry(outer, inner, depth) {
  const shape = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x, y)));
  shape.holes.push(new THREE.Path(inner.slice().reverse().map(([x, y]) => new THREE.Vector2(x, y))));
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/**
 * Flat wall (rectangle) with rectangular holes, in 3D.
 * origin: corner, uAxis/vAxis: unit vectors, w/h size, holes: [{u,v,w,h}] centred.
 * Returns geometry facing along `normal` (= u × v).
 */
export function wallWithHoles(origin, uAxis, vAxis, w, h, holes, tile = 12) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0); shape.lineTo(w, 0); shape.lineTo(w, h); shape.lineTo(0, h); shape.lineTo(0, 0);
  for (const ho of holes) {
    const x0 = Math.max(0.5, ho.u - ho.w / 2), x1 = Math.min(w - 0.5, ho.u + ho.w / 2);
    const y0 = Math.max(0.5, ho.v - ho.h / 2), y1 = Math.min(h - 0.5, ho.v + ho.h / 2);
    if (x1 <= x0 || y1 <= y0) continue;
    const p = new THREE.Path();
    if (ho.ragged) {
      // jagged breach outline
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2;
      const N = 22;
      for (let i = 0; i < N; i++) {
        const a = -(i / N) * Math.PI * 2;
        const k = 0.72 + 0.28 * Math.abs(Math.sin(i * 12.9898 + ho.u) * 43758.5453 % 1);
        const px = cx + Math.cos(a) * rx * k, py = cy + Math.sin(a) * ry * k;
        if (i === 0) p.moveTo(px, py); else p.lineTo(px, py);
      }
      p.closePath();
    } else {
      p.moveTo(x0, y0); p.lineTo(x0, y1); p.lineTo(x1, y1); p.lineTo(x1, y0); p.lineTo(x0, y0);
    }
    shape.holes.push(p);
  }
  const g = new THREE.ShapeGeometry(shape, 1);
  const pos = g.attributes.position, uv = g.attributes.uv;
  const n = new THREE.Vector3().crossVectors(uAxis, vAxis).normalize();
  const nor = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i), v = pos.getY(i);
    _v.copy(origin).addScaledVector(uAxis, u).addScaledVector(vAxis, v);
    pos.setXYZ(i, _v.x, _v.y, _v.z);
    uv.setXY(i, u / tile, v / tile);
    nor[i * 3] = n.x; nor[i * 3 + 1] = n.y; nor[i * 3 + 2] = n.z;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return g;
}

// track crossings of a finite wall -> hole list in wall coords
export function trackHoles(track, origin, uAxis, vAxis, w, h, holeW = 26, holeH = 15) {
  const n = new THREE.Vector3().crossVectors(uAxis, vAxis).normalize();
  const holes = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < track.n - 1; i++) {
    a.fromArray(track.P, i * 3); b.fromArray(track.P, i * 3 + 3);
    const da = a.clone().sub(origin).dot(n), db = b.clone().sub(origin).dot(n);
    if ((da > 0) === (db > 0)) continue;
    const t = da / (da - db);
    q.lerpVectors(a, b, t).sub(origin);
    const u = q.dot(uAxis), v = q.dot(vAxis);
    if (u < -5 || u > w + 5 || v < -5 || v > h + 5) continue;
    const T = new THREE.Vector3().fromArray(track.T, i * 3);
    const c = Math.max(0.45, Math.abs(T.dot(n)));
    holes.push({ u, v: v + holeH / 2 - 1.5, w: Math.min(48, holeW / c), h: holeH, s: i * track.step });
  }
  return holes;
}
