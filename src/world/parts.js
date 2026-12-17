// Instanced part lifecycle engine.
//
// Every building element is an "item" with visibility windows over two
// global timelines:
//   • construction progress p ∈ [0,1]
//   • apocalypse damage    d ∈ [0,1]   (per-building, blast-adjusted)
//
// Item fields:
//   m          base Matrix4 (intact / as-built)
//   stageIn    first p at which the element exists (default 0)
//   stageOut   p at which the base state is finished/covered (default +Inf)
//   killAt     damage level that destroys the base state (default +Inf)
//   alt        Matrix4 used in the damaged state (collapsed slab, tumble…)
//   altAt/altEnd  damage window in which the damaged state shows
//   color      base tint (instanceColor)
//   soot       0..1 — how strongly this element blackens with fallout
//   xrayOk     revealed by structure x-ray even when covered
//
// Items are packed tightly into the instance buffer each update, so hidden
// elements cost nothing on the GPU.

import * as THREE from 'three';

const INF = Infinity;

/* ------------------------------------------------------------- geometry kit */

export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  plane: new THREE.PlaneGeometry(1, 1),   // faces +Z
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
  cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
  sph: new THREE.SphereGeometry(1, 12, 8),
  ico: new THREE.IcosahedronGeometry(1, 1),
};

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

/** Compose a matrix: translate + euler(YXZ) + scale. */
export function mat(px, py, pz, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) {
  _e.set(rx, ry, rz, 'YXZ');
  _q.setFromEuler(_e);
  _v.set(px, py, pz);
  _s.set(sx, sy, sz);
  return new THREE.Matrix4().compose(_v, _q, _s);
}

/**
 * Matrix with rotation pivot (unit-box fractions): rotates the scaled box
 * about a point — e.g. (0, -0.5, 0) pivots around the bottom face.
 * Used for things that topple: antennas, equipment, snapped stumps.
 */
export function matP(px, py, pz, sx, sy, sz, rx = 0, ry = 0, rz = 0, pvx = 0, pvy = 0, pvz = 0) {
  const S = new THREE.Matrix4().makeScale(sx, sy, sz);
  const qx = pvx * sx, qy = pvy * sy, qz = pvz * sz;
  const T = new THREE.Matrix4().makeTranslation(px, py, pz);
  const Q = new THREE.Matrix4().makeTranslation(qx, qy, qz);
  const Qn = new THREE.Matrix4().makeTranslation(-qx, -qy, -qz);
  const R = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  return T.multiply(Q).multiply(R).multiply(Qn).multiply(S);
}

/** Box item helper: centered unit box scaled, extra fields spread in. */
export function boxItem(cx, cy, cz, sx, sy, sz, extra = {}) {
  const { ry = 0, rx = 0, rz = 0, ...rest } = extra;
  return { m: mat(cx, cy, cz, sx, sy, sz, ry, rx, rz), ...rest };
}

/* ------------------------------------------------------------------ PartSet */

export class PartSet {
  constructor(name, geometry, material, items, opts = {}) {
    this.name = name;
    this.items = items;
    this.xray = opts.xray === true;
    const cap = Math.max(1, items.length);
    this.mesh = new THREE.InstancedMesh(geometry, material, cap);
    this.mesh.name = name;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = opts.castShadow !== false;
    this.mesh.receiveShadow = opts.receiveShadow !== false;
    this.mesh.frustumCulled = opts.frustumCulled !== false;
    this.mesh.count = 0;
    if (opts.renderOrder !== undefined) this.mesh.renderOrder = opts.renderOrder;

    this.useColor = opts.color === true || items.some((it) => it.color || it.soot);
    if (this.useColor) {
      this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this.hasContent = items.length > 0;
    this.lodDist = Infinity;
    this._lastP = -1;
    this._lastD = -1;
    this._lastX = null;
    this._c = new THREE.Color();
  }

  update(p, d, opts = {}) {
    const force = opts.force === true;
    const xray = opts.xray === true && this.xray;
    if (!force && p === this._lastP && d === this._lastD && xray === this._lastX) return;
    this._lastP = p; this._lastD = d; this._lastX = xray;

    const items = this.items;
    const mesh = this.mesh;
    const arr = mesh.instanceMatrix.array;
    const col = this.useColor ? mesh.instanceColor.array : null;
    let w = 0;

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const sIn = it.stageIn ?? 0;
      const sOut = it.stageOut ?? INF;
      const inStage = p >= sIn && p < sOut;
      const baseOk = inStage && d < (it.killAt ?? INF);
      const altAt = it.altAt ?? INF;
      const altOk = it.alt && p >= sIn && d >= altAt && d < (it.altEnd ?? INF);
      let vis = baseOk || altOk;
      if (!vis && xray && it.xrayOk && p >= sIn) vis = true;
      if (!vis) continue;

      const m = altOk && !baseOk ? it.alt : it.m;
      m.toArray(arr, w * 16);

      if (col) {
        let r = 1, g = 1, b = 1;
        if (it.color) { r = it.color.r; g = it.color.g; b = it.color.b; }
        if (it.soot && d > 0.04) {
          const k = Math.min(1, d * 1.6) * it.soot;
          const f = 1 - k * 0.84;
          r *= f; g *= f * 0.965; b *= f * 0.925;
        }
        col[w * 3] = r; col[w * 3 + 1] = g; col[w * 3 + 2] = b;
      }
      w++;
    }

    mesh.count = w;
    this.hasContent = w > 0;
    mesh.visible = w > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (col) mesh.instanceColor.needsUpdate = true;
    mesh.boundingSphere = null; // recompute lazily for frustum culling
  }

  setVisible(v) { this.mesh.visible = v; }
}

/* ------------------------------------------------------- item constructors */

export { INF };
