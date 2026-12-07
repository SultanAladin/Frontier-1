// Helpers that build organic tapered tubes (trunks, branches, roots, vines) and
// foliage cards entirely procedurally.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _b = new THREE.Vector3();
const _v = new THREE.Vector3();

/**
 * Sweep a tube along a curve with a per-t radius and an optional irregular
 * silhouette. Returns BufferGeometry with a `aGrow` attribute in [0,1] where 0
 * is the base and 1 the tip (used by the growth shader).
 */
export function taperedTube(curve, opts = {}) {
  const tubular = opts.tubular ?? 26;
  const radial = opts.radial ?? 7;
  const radius = opts.radius ?? (() => 0.12);
  const grow = opts.grow ?? false;
  const uvScale = opts.uvScale ?? 1.6;
  const radialScaleV = opts.radialScaleV ?? 1.2;
  const wobble = opts.wobble ?? 0.16;
  const wobbleFreq = opts.wobbleFreq ?? 5.3;
  const seed = opts.seed ?? 1;
  const taperTip = opts.taperTip ?? true;

  const frames = curve.computeFrenetFrames(tubular, false);
  const pos = [];
  const nor = [];
  const uvsg = [];
  const grows = [];
  const idx = [];

  const rand = (t) => {
    const s = Math.sin((t * wobbleFreq + seed * 1.37) * Math.PI * 2);
    const s2 = Math.sin((t * wobbleFreq * 2.7 + seed * 0.73) * Math.PI * 2);
    return 1 + (s * 0.6 + s2 * 0.4) * wobble;
  };

  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    curve.getPointAt(t, _p);
    _n.copy(frames.normals[i]);
    _b.copy(frames.binormals[i]);
    const r = radius(t) * rand(t);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      _v.copy(_p).addScaledVector(_n, cos * r).addScaledVector(_b, sin * r);
      pos.push(_v.x, _v.y, _v.z);
      _v.set(0, 0, 0).addScaledVector(_n, cos).addScaledVector(_b, sin).normalize();
      nor.push(_v.x, _v.y, _v.z);
      uvsg.push(t * uvScale, (j / radial) * radialScaleV);
      grows.push(grow ? t : 0);
    }
  }
  for (let i = 0; i < tubular; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvsg, 2));
  if (grow) geo.setAttribute('aGrow', new THREE.Float32BufferAttribute(grows, 1));
  geo.setIndex(idx);
  if (taperTip) geo.computeBoundingSphere();
  return geo;
}

/** Simple crossed cards, used for leaf clusters / ferns / grass. */
export function crossedCards(size = 1, planes = 3, tilt = 0) {
  const geos = [];
  for (let i = 0; i < planes; i++) {
    const g = new THREE.PlaneGeometry(size, size, 1, 1);
    g.rotateY((i / planes) * Math.PI);
    if (tilt) g.rotateZ(tilt);
    geos.push(g);
  }
  return mergeGeometries(geos, false);
}

/**
 * Build loose leaf cards along a set of points. Each card gets a `aGrow` value
 * so it is revealed with the branch it belongs to.
 */
export function leafCards(points, opts = {}) {
  const size = opts.size ?? 0.75;
  const rng = opts.rng;
  const planes = opts.planes ?? 2;
  const geos = [];
  for (const p of points) {
    for (let i = 0; i < planes; i++) {
      const g = new THREE.PlaneGeometry(size * (p.scale ?? 1), size * (p.scale ?? 1));
      g.rotateY(rng.range(0, Math.PI));
      g.rotateX(rng.range(-0.5, 0.5));
      g.rotateZ(rng.range(-0.4, 0.4));
      g.translate(p.x, p.y, p.z);
      const n = g.attributes.position.count;
      const grow = new Float32Array(n).fill(p.grow ?? 1);
      g.setAttribute('aGrow', new THREE.BufferAttribute(grow, 1));
      geos.push(g);
    }
  }
  if (!geos.length) return null;
  return mergeGeometries(geos, false);
}
