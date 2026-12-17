// Reinforcing-steel geometry: column cages (verticals + stirrups), slab mats,
// foundation mats, wall reinforcement and bent/exposed bars for ruins.
// Geometries are cached — thousands of instances share a handful of meshes.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Rng } from '../../core/rng.js';

const cache = new Map();
const BAR_R = 0.021;          // 21 mm — slightly exaggerated for readability
const STIRRUP = 0.026;

function cyl(r, h, seg = 6) {
  // open-ended: caps are invisible inside concrete and cost 30% of the tris
  const g = new THREE.CylinderGeometry(r, r, h, seg, 1, true);
  return g;
}
function box(w, h, d) { return new THREE.BoxGeometry(w, h, d); }

function cached(key, fn) {
  let g = cache.get(key);
  if (!g) { g = fn(); g.computeVertexNormals?.(); cache.set(key, g); }
  return g;
}

/**
 * Column rebar cage sitting on the floor, bars rising to `colH` plus
 * `starter` metres of starter bars protruding above (waiting for the next pour).
 * cover inset from the column face.
 */
export function columnCageGeo(section, colH, starter = 1.05) {
  const key = `cage|${section.toFixed(3)}|${colH.toFixed(3)}|${starter}`;
  return cached(key, () => {
    const parts = [];
    const inset = section / 2 - 0.055;
    const total = colH + starter;

    // vertical bars: corners + mid-sides on larger sections
    const pos = [
      [-inset, -inset], [inset, -inset], [inset, inset], [-inset, inset],
    ];
    if (section >= 0.52) {
      pos.push([0, -inset], [inset, 0], [0, inset], [-inset, 0]);
    }
    for (const [x, z] of pos) {
      const b = cyl(BAR_R, total, 6);
      b.translate(x, total / 2, z);
      parts.push(b);
    }

    // stirrup rings (tighter near plastic hinges at both ends)
    const top = colH - 0.05;
    let y = 0.13;
    while (y < top) {
      const nearEnd = y < 0.4 || y > top - 0.4;
      const e = inset + 0.012;
      const ring = [
        box(2 * e + STIRRUP, STIRRUP, STIRRUP).translate(0, y, -e),
        box(2 * e + STIRRUP, STIRRUP, STIRRUP).translate(0, y, e),
        box(STIRRUP, STIRRUP, 2 * e + STIRRUP).translate(-e, y, 0),
        box(STIRRUP, STIRRUP, 2 * e + STIRRUP).translate(e, y, 0),
      ];
      parts.push(...ring);
      y += nearEnd ? 0.16 : 0.42;
    }
    const g = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return g;
  });
}

/** Starter bars: short rebar cluster standing proud of a freshly poured column. */
export function columnStarterGeo(section, h = 1.15) {
  const key = `starter|${section}|${h}`;
  return cached(key, () => {
    const parts = [];
    const inset = section / 2 - 0.055;
    const pos = [
      [-inset, -inset], [inset, -inset], [inset, inset], [-inset, inset],
    ];
    if (section >= 0.52) pos.push([0, -inset], [inset, 0], [0, inset], [-inset, 0]);
    for (const [x, z] of pos) {
      const b = cyl(BAR_R, h, 6);
      b.translate(x, h / 2, z);
      parts.push(b);
    }
    // two tying rings so the cluster reads as reinforcement
    for (const y of [0.1, h * 0.62]) {
      const e = inset + 0.012;
      parts.push(
        box(2 * e + STIRRUP, STIRRUP, STIRRUP).translate(0, y, -e),
        box(2 * e + STIRRUP, STIRRUP, STIRRUP).translate(0, y, e),
        box(STIRRUP, STIRRUP, 2 * e + STIRRUP).translate(-e, y, 0),
        box(STIRRUP, STIRRUP, 2 * e + STIRRUP).translate(e, y, 0)
      );
    }
    const g = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return g;
  });
}

/** Beam reinforcement: a few straight bars along the span (pour window only). */
export function beamBarsGeo(len) {
  const key = `bbar|${len.toFixed(2)}`;
  return cached(key, () => {
    const parts = [];
    for (const [y, z] of [[-0.12, -0.1], [-0.12, 0.1], [0.1, 0]]) {
      const b = cyl(BAR_R, len, 6);
      b.rotateZ(Math.PI / 2);
      b.translate(0, y, z);
      parts.push(b);
    }
    const g = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return g;
  });
}

/** Welded mat of bars for slabs / pile caps (both directions). */
export function rebarMatGeo(w, d, spacing = 0.6) {
  const key = `mat|${w.toFixed(1)}|${d.toFixed(1)}|${spacing}`;
  return cached(key, () => {
    const parts = [];
    const nx = Math.max(2, Math.round(w / spacing));
    const nz = Math.max(2, Math.round(d / spacing));
    const stepX = w / nx, stepZ = d / nz;
    for (let i = 0; i <= nx; i++) {
      const x = -w / 2 + i * stepX;
      const b = cyl(BAR_R * 0.9, d, 5);
      b.rotateX(Math.PI / 2);
      b.translate(x, 0, 0);
      parts.push(b);
    }
    for (let j = 0; j <= nz; j++) {
      const z = -d / 2 + j * stepZ;
      const b = cyl(BAR_R * 0.9, w, 5);
      b.rotateZ(Math.PI / 2);
      b.translate(0, 0.045, z);
      parts.push(b);
    }
    const g = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return g;
  });
}

/** Vertical bar mat along a shear-wall perimeter (core walls, during pour). */
export function wallRebarGeo(w, d, h) {
  const key = `wall|${w.toFixed(1)}|${d.toFixed(1)}|${h.toFixed(1)}`;
  return cached(key, () => {
    const parts = [];
    const step = 0.34;
    const hx = w / 2 - 0.06, hz = d / 2 - 0.06;
    const along = (len, mk) => {
      const n = Math.max(2, Math.round(len / step));
      for (let i = 0; i <= n; i++) parts.push(mk(-len / 2 + (i * len) / n));
    };
    // bars on all four faces
    along(w, (t) => { const b = cyl(BAR_R, h, 5); b.translate(t, h / 2, -hz); return b; });
    along(w, (t) => { const b = cyl(BAR_R, h, 5); b.translate(t, h / 2, hz); return b; });
    along(d, (t) => { const b = cyl(BAR_R, h, 5); b.translate(-hx, h / 2, t); return b; });
    along(d, (t) => { const b = cyl(BAR_R, h, 5); b.translate(hx, h / 2, t); return b; });
    // two horizontal ladder runs
    for (const y of [h * 0.3, h * 0.7]) {
      const ring = [
        box(w, BAR_R, BAR_R).translate(0, y, -hz),
        box(w, BAR_R, BAR_R).translate(0, y, hz),
        box(BAR_R, BAR_R, d).translate(-hx, y, 0),
        box(BAR_R, BAR_R, d).translate(hx, y, 0),
      ];
      parts.push(...ring);
    }
    const g = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return g;
  });
}

/** One bent bar leaning out of a stump / slab edge. */
export function bentBarGeo(seed = 1) {
  const key = `bent|${seed}`;
  return cached(key, () => {
    const rng = new Rng(seed * 7919 + 13);
    const parts = [];
    let x = 0, y = 0, z = 0;
    let ang = rng.range(-0.12, 0.12);
    let lean = rng.range(-0.12, 0.12);
    const segLen = rng.range(0.34, 0.5);
    const segs = 3;
    for (let i = 0; i < segs; i++) {
      const g = cyl(BAR_R * 1.1, segLen, 6);
      const rot = new THREE.Matrix4();
      const e = new THREE.Euler(lean + rng.range(-0.1, 0.1) * i, 0, ang + rng.range(-0.14, 0.14) * i, 'YXZ');
      rot.makeRotationFromEuler(e);
      g.applyMatrix4(rot);
      // advance along the (now rotated) +Y axis
      const dir = new THREE.Vector3(0, segLen, 0).applyMatrix4(rot);
      g.translate(x, y + segLen / 2, z);
      x += dir.x; y += dir.y; z += dir.z;
      parts.push(g);
    }
    const m = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return m;
  });
}

/** Cluster of bent bars — sprouting from collapsed slabs and snapped columns. */
export function bentClusterGeo(seed = 1, n = 6, spread = 0.5) {
  const key = `bcluster|${seed}|${n}|${spread}`;
  return cached(key, () => {
    const rng = new Rng(seed * 104729 + 7);
    const parts = [];
    for (let i = 0; i < n; i++) {
      const b = bentBarGeo(1 + ((seed + i * 31) % 97));
      const g = b.clone();
      const s = rng.range(0.7, 1.25);
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(rng.range(-spread, spread), 0, rng.range(-spread, spread)),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rng.range(0, Math.PI * 2), 0)),
        new THREE.Vector3(s, s, s)
      );
      g.applyMatrix4(m);
      parts.push(g);
    }
    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return merged;
  });
}

export function clearRebarCache() {
  cache.forEach((g) => g.dispose());
  cache.clear();
}
