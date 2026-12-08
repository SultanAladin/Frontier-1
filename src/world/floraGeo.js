import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, noise2, fbm2, worley2, noise3 } from '../lib/noise.js';

// ===========================================================================
// Procedural marine flora geometry.
// Every builder returns a BufferGeometry rooted at the origin, growing +Y,
// roughly 1 unit tall (instancing scales it). Deterministic per `seed`.
// ===========================================================================

// Builders below mix indexed primitives (Plane/Cylinder/Sphere) with
// non-indexed ones (Icosahedron), so everything is normalised to non-indexed
// before merging.
function toNonIndexed(g) {
  if (g.index) {
    const n = g.toNonIndexed();
    g.dispose?.();
    return n;
  }
  // strip attributes that only some primitives carry
  for (const k of Object.keys(g.attributes)) {
    if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  }
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  }
  return g;
}
function mergeAll(parts) {
  const clean = parts.map(toNonIndexed);
  const g = mergeGeometries(clean, false);
  if (!g) throw new Error('merge failed');
  g.computeVertexNormals();
  return g;
}

const cyl = (r0, r1, h, seg = 6) => {
  const g = new THREE.CylinderGeometry(r1, r0, h, Math.max(4, seg - 1), 1, false);
  g.translate(0, h / 2, 0);
  return g;
};

// Recursive branching coral / sea-fan skeleton.
export function buildBranchingCoral(seed, opts = {}) {
  const {
    depth = 4,
    spread = 0.62,
    twist = 0.9,
    taper = 0.72,
    flat = false,      // planar (sea fan) vs volumetric
    seg = 5,
    height = 1,
  } = opts;
  const rand = mulberry32(seed);
  const parts = [];
  const up = new THREE.Vector3(0, 1, 0);

  function branch(origin, dir, len, rad, d) {
    const end = origin.clone().addScaledVector(dir, len);
    const g = cyl(rad, rad * taper, len, d > depth - 1 ? seg + 1 : seg);
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());
    const m = new THREE.Matrix4().compose(origin, q, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m);
    parts.push(g);

    if (d <= 0) {
      // terminal polyp nub — a tiny sphere reads as a growing tip
      const t = new THREE.IcosahedronGeometry(rad * 1.5, 0);
      t.translate(end.x, end.y, end.z);
      parts.push(t);
      return;
    }
    const n = d > 1 ? (2 + (rand() > 0.62 ? 1 : 0)) : 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand() * twist;
      const tiltAmt = spread * (0.28 + rand() * 0.55);
      const axis = flat
        ? new THREE.Vector3(0, 0, 1)
        : new THREE.Vector3(Math.cos(a) * (1 - 0), 0, Math.sin(a)).normalize();
      if (flat) {
        // planar fan: children stay in the XY plane, splaying left/right
        const sgn = i % 2 === 0 ? 1 : -1;
        const nd = new THREE.Vector3(
          dir.x * (1 - tiltAmt) + sgn * tiltAmt * 0.9,
          dir.y * (1 - tiltAmt * 0.5),
          dir.z * 0.92
        ).normalize();
        branch(end, nd, len * 0.76 * (0.9 + rand() * 0.2), rad * taper, d - 1);
      } else {
        const nd = dir.clone()
          .addScaledVector(axis, tiltAmt * (0.6 + rand() * 0.7))
          .addScaledVector(new THREE.Vector3(rand() - 0.5, rand() * 0.3, rand() - 0.5), 0.22)
          .normalize();
        branch(end, nd, len * 0.74 * (0.85 + rand() * 0.3), rad * taper, d - 1);
      }
    }
  }

  const trunkLen = height * (0.32 + rand() * 0.08);
  const base = new THREE.Vector3(0, 0, 0);
  branch(base, new THREE.Vector3(rand() * 0.12 - 0.06, 1, rand() * 0.12 - 0.06).normalize(), trunkLen, 0.052, depth);

  return mergeAll(parts);
}

// Table coral: a stem carrying two or three warped plates with a ragged rim.
export function buildTableCoral(seed, plates = 2) {
  const rand = mulberry32(seed);
  const parts = [];
  const stemH = 0.22 + rand() * 0.12;
  parts.push(cyl(0.09, 0.05, stemH, 7));

  for (let p = 0; p < plates; p++) {
    const r = (0.62 - p * 0.2) * (0.8 + rand() * 0.35);
    const y = stemH + p * 0.10 + rand() * 0.03;
    const wob = rand() * 6.28;
    const g = new THREE.CylinderGeometry(r, r * 0.97, 0.035 + rand() * 0.02, 20, 2, false);
    g.translate(0, y, 0);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), yy = pos.getY(i), z = pos.getZ(i);
      const ang = Math.atan2(z, x);
      const rad = Math.hypot(x, z);
      // wavy rim + gentle undulation across the plate
      const wobble = 1 + 0.16 * Math.sin(ang * 5 + wob) + 0.07 * Math.sin(ang * 11 - wob * 2);
      const ny = yy + (yy > y ? 0.05 : 0) * Math.sin(ang * 3 + wob);
      pos.setX(i, Math.cos(ang) * rad * wobble);
      pos.setZ(i, Math.sin(ang) * rad * wobble);
      pos.setY(i, ny + 0.035 * rad * Math.sin(ang * 2 + wob * 3));
    }
    g.rotateX((rand() - 0.5) * 0.10);
    g.rotateZ((rand() - 0.5) * 0.10);
    g.translate((rand() - 0.5) * 0.16, 0, (rand() - 0.5) * 0.16);
    parts.push(g);
  }
  return mergeAll(parts);
}

// Brain coral: a hemisphere grooved by a meandering tube maze.
export function buildBrainCoral(seed) {
  const rand = mulberry32(seed);
  const g = new THREE.IcosahedronGeometry(0.5, 3);
  const pos = g.attributes.position;
  const sx = 0.9 + rand() * 0.3, sy = 0.55 + rand() * 0.25;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // flatten to a dome
    y = Math.max(y, -0.12);
    const n = new THREE.Vector3(x, y, z).normalize();
    // meandering grooves (the signature brain-coral maze)
    const w = worley2(x * 3.4 + rand() * 3, z * 3.4 + y * 2.2, 7);
    const groove = Math.pow(1 - Math.min(1, (w.f2 - w.f1) * 2.4), 1.6);
    const bump = noise3(x * 6, y * 6, z * 6) * 0.03;
    const amp = 0.5 + 0.055 * (1 - groove) + bump + 0.02 * noise3(x * 14, y * 14, z * 14);
    pos.setXYZ(i, n.x * amp * sx, n.y * amp * sy * 1.35, n.z * amp * sx);
  }
  g.computeVertexNormals();
  g.translate(0, 0.16, 0);
  return g;
}

// Tube / chimney sponges: a cluster of open-ended tapered tubes.
export function buildTubeSponge(seed, count = 6) {
  const rand = mulberry32(seed);
  const parts = [];
  for (let i = 0; i < count; i++) {
    const r = 0.055 + rand() * 0.05;
    const h = 0.35 + rand() * 0.65;
    const seg = 9;
    const g = new THREE.CylinderGeometry(r * (1.05 + rand() * 0.5), r * 0.62, h, seg, 4, true);
    g.translate(0, h / 2, 0);
    // flare the rim
    const pos = g.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const yy = pos.getY(k);
      const t = yy / h;
      const flare = 1 + Math.pow(t, 6) * 0.45;
      pos.setX(k, pos.getX(k) * flare + Math.sin(yy * 9.0) * 0.006);
      pos.setZ(k, pos.getZ(k) * flare + Math.cos(yy * 8.0) * 0.006);
      if (Math.abs(yy) < 1e-4) pos.setY(k, -0.02);
    }
    const ang = (i / count) * Math.PI * 2 + rand();
    const rad = i === 0 ? 0 : 0.08 + rand() * 0.2;
    g.rotateX((rand() - 0.5) * 0.3);
    g.rotateZ((rand() - 0.5) * 0.3);
    g.translate(Math.cos(ang) * rad, 0, Math.sin(ang) * rad);
    parts.push(g);
    // a couple of inner walls so the opening doesn't look hollow-thin
    if (i < 3) {
      const inner = new THREE.CylinderGeometry(r * 0.82, r * 0.55, h * 0.9, seg, 1, true);
      inner.translate(0, h * 0.45, 0);
      inner.rotateX((rand() - 0.5) * 0.3);
      inner.rotateZ((rand() - 0.5) * 0.3);
      inner.translate(Math.cos(ang) * rad, 0, Math.sin(ang) * rad);
      inner.scale(1, 1, 1);
      parts.push(inner);
    }
  }
  return mergeAll(parts);
}

// Anemone: a fleshy column crowned with curled tentacles.
export function buildAnemone(seed, tentacles = 22) {
  const rand = mulberry32(seed);
  const parts = [];
  const colH = 0.10 + rand() * 0.07;
  const col = cyl(0.10, 0.13, colH, 10);
  parts.push(col);
  // oral disc
  const disc = new THREE.CylinderGeometry(0.14, 0.12, 0.03, 14);
  disc.translate(0, colH, 0);
  parts.push(disc);

  for (let i = 0; i < tentacles; i++) {
    const ring = i / tentacles;
    const ang = ring * Math.PI * 2 * 3.1;
    const rad = 0.035 + (i % 3) * 0.038;
    const len = 0.16 + rand() * 0.14;
    const r = 0.012 + rand() * 0.006;
    // a tentacle as 4 tapering segments that curl outward then up
    let ox = Math.cos(ang) * rad, oz = Math.sin(ang) * rad, oy = colH + 0.02;
    let dir = new THREE.Vector3(Math.cos(ang) * 0.55, 1, Math.sin(ang) * 0.55).normalize();
    let segs = 3;
    for (let s = 0; s < segs; s++) {
      const l = len / segs;
      const g = cyl(r * (1 - s * 0.22), r * (1 - (s + 1) * 0.22), l, 3);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(ox, oy, oz), q, new THREE.Vector3(1, 1, 1)));
      parts.push(g);
      ox += dir.x * l; oy += dir.y * l; oz += dir.z * l;
      // curl: tilt further outward then back toward vertical
      const t = s / segs;
      dir = new THREE.Vector3(
        Math.cos(ang) * (0.6 - t * 0.45),
        1,
        Math.sin(ang) * (0.6 - t * 0.45)
      ).normalize();
    }
    // tip bulb
    const tip = new THREE.IcosahedronGeometry(r * 0.75, 0);
    tip.translate(ox, oy, oz);
    parts.push(tip);
  }
  return mergeAll(parts);
}

// Soft coral / sea pen: a plume of feathery fronds.
export function buildSoftCoral(seed, fronds = 9) {
  const rand = mulberry32(seed);
  const parts = [];
  const stalkH = 0.25 + rand() * 0.2;
  parts.push(cyl(0.022, 0.012, stalkH, 5));
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + rand() * 0.6;
    const tilt = 0.5 + rand() * 0.9;
    const len = 0.32 + rand() * 0.4;
    const segs = 3;
    let p = new THREE.Vector3(0, stalkH * (0.55 + rand() * 0.45), 0);
    let d = new THREE.Vector3(Math.cos(a) * tilt * 0.45, 1, Math.sin(a) * tilt * 0.45).normalize();
    for (let s = 0; s < segs; s++) {
      const l = len / segs;
      const r = 0.011 * (1 - s / (segs + 1));
      const g = cyl(r, r * 0.82, l, 4);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      g.applyMatrix4(new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)));
      parts.push(g);
      // little side pinnules
      const pp = p.clone().addScaledVector(d, l * 0.6);
      for (let k = 0; k < 1; k++) {
        const sa = a + (k ? 1 : -1) * 1.35;
        const sd = new THREE.Vector3(Math.cos(sa) * 0.9, 0.35, Math.sin(sa) * 0.9).normalize();
        const sg = cyl(0.006, 0.003, l * 0.7, 3);
        const sq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), sd);
        sg.applyMatrix4(new THREE.Matrix4().compose(pp, sq, new THREE.Vector3(1, 1, 1)));
        parts.push(sg);
      }
      p = pp.clone().addScaledVector(d, l * 0.4);
      d = d.clone().add(new THREE.Vector3(Math.cos(a) * 0.10, 0.02, Math.sin(a) * 0.10)).normalize();
    }
  }
  return mergeAll(parts);
}

// Kelp blade: a long twisting ribbon. Two quads are crossed through the same
// axis so the frond has width from every viewing angle (a single plane
// disappears edge-on — that is what makes cheap kelp look like wires).
export function buildKelp(seed, height = 8) {
  const rand = mulberry32(seed);
  const parts = [];
  const twist = 0.9 + rand() * 1.7;
  const curveA = rand() * 6.28;
  const rows = 24, cols = 2;

  const bladeShape = (plane, phase, flip) => {
    const pos = plane.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const t = y / height;
      const w = (0.21 + 0.36 * Math.sin(Math.PI * Math.min(1, t * 1.02 + 0.05))) * (1 - t * 0.26);
      const ang = twist * t + curveA + phase;
      const lean = Math.sin(t * 1.9 + curveA) * 0.30 * t * height * 0.10;
      const cr = Math.sin(t * 30 + x * 7 + phase) * 0.02;
      const nx = Math.cos(ang) * x * w * (flip ? 0.85 : 1.0);
      const nz = Math.sin(ang) * x * w * (flip ? 0.85 : 1.0) + lean + (flip ? 0.02 : 0);
      pos.setXYZ(i, nx + Math.sign(x) * cr, y, nz + cr);
    }
    plane.computeVertexNormals();
  };

  for (const [phase, flip] of [[0, false], [Math.PI * 0.5, true]]) {
    const g = new THREE.PlaneGeometry(1, height, cols, rows);
    g.translate(0, height / 2, 0);
    bladeShape(g, phase, flip);
    parts.push(g);
  }

  // floats (pneumatocysts) along the edge, one per blade node
  const nBlad = Math.floor(height / 1.5);
  for (let i = 1; i < nBlad; i++) {
    const t = i / nBlad;
    const y = t * height;
    const ang = twist * t + curveA;
    const lean = Math.sin(t * 1.9 + curveA) * 0.30 * t * height * 0.10;
    const w = (0.21 + 0.36 * Math.sin(Math.PI * Math.min(1, t * 1.02 + 0.05))) * (1 - t * 0.26);
    for (const s of [-1, 1]) {
      const b = new THREE.SphereGeometry(0.055 + rand() * 0.02, 5, 4);
      b.scale(1, 0.75, 1);
      b.translate(Math.cos(ang) * w * 0.9 * s, y, Math.sin(ang) * w * 0.9 * s + lean);
      parts.push(b);
    }
  }
  return mergeAll(parts);
}

// Seagrass / eel-grass tuft: several thin arcing blades in a clump. Each blade
// is a crossed pair so the tuft has volume.
export function buildSeagrass(seed, blades = 9) {
  const rand = mulberry32(seed);
  const parts = [];
  for (let i = 0; i < blades; i++) {
    const a = rand() * 6.28;
    const r = rand() * 0.16;
    const h = 0.5 + rand() * 0.7;
    const w0 = 0.030 + rand() * 0.022;
    const bend = (rand() - 0.5) * 0.7;
    for (let k = 0; k < 2; k++) {
      const geo = new THREE.PlaneGeometry(w0, h, 1, 5);
      geo.translate(0, h / 2, 0);
      const pos = geo.attributes.position;
      for (let j = 0; j < pos.count; j++) {
        const y = pos.getY(j);
        const t = y / h;
        const x = pos.getX(j);
        pos.setXYZ(j, x * (1 - t * 0.5), y, bend * t * t * 0.8 + t * t * 0.10);
      }
      geo.rotateY(a + k * Math.PI * 0.5);
      geo.translate(Math.cos(a) * r, 0, Math.sin(a) * r);
      geo.computeVertexNormals();
      parts.push(geo);
    }
  }
  return mergeAll(parts);
}

// Reef rock / boulder: noisy icosahedron with layered strata.
export function buildRock(seed, detail = 2, jag = 0.35) {
  const rand = mulberry32(seed);
  const g = new THREE.IcosahedronGeometry(0.5, Math.max(1, detail - 1));
  const pos = g.attributes.position;
  const sx = 0.8 + rand() * 0.7, sy = 0.5 + rand() * 0.5, sz = 0.8 + rand() * 0.7;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = new THREE.Vector3(x, y, z).normalize();
    let d = 0.5;
    d += (fbm2(x * 2.2 + seed, z * 2.2, 4, seed) - 0.5) * jag * 1.4;
    d += (noise2(x * 7.5, z * 7.5 + y * 4, seed + 3) - 0.5) * jag * 0.35;
    // strata banding
    d += Math.sin(y * 9.0 + fbm2(x * 3, z * 3, 2, seed) * 6.0) * 0.012;
    pos.setXYZ(i, n.x * d * sx, Math.max(n.y, -0.55) * d * sy, n.z * d * sz);
  }
  g.computeVertexNormals();
  g.translate(0, 0.30, 0);
  return g;
}

// A long reef ridge: extruded spine of rock, used for walls and shelves.
export function buildRidge(seed, len = 12, seg = 24) {
  const rand = mulberry32(seed);
  const parts = [];
  const rows = seg;
  const geo = new THREE.PlaneGeometry(len, 1, rows, 6);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const t = (x / len) + 0.5;
    const prof = Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
    const h = prof * (1.2 + rand() * 0.06);
    const wob = fbm2(x * 0.35, z * 2.2, 4, seed) - 0.5;
    pos.setY(i, h * (0.7 + wob * 1.2) - 0.2);
    pos.setZ(i, z * (0.55 + prof * 0.9) + wob * 0.5);
    pos.setX(i, x + wob * 0.4);
  }
  geo.computeVertexNormals();
  parts.push(geo);
  return mergeAll(parts);
}

// Big flat reef plate (the dominant silhouette in the reference art).
export function buildPlate(seed, radius = 1.0) {
  const rand = mulberry32(seed);
  const g = new THREE.CylinderGeometry(radius, radius * 0.72, 0.16, 40, 4, false);
  const pos = g.attributes.position;
  const wob = rand() * 6.28;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const rad = Math.hypot(x, z);
    const w = 1 + 0.19 * Math.sin(ang * 4 + wob) + 0.09 * Math.sin(ang * 9 - wob * 2);
    const droop = -0.16 * Math.pow(rad / radius, 2.2) + 0.10 * Math.pow(1 - rad / radius, 2.0);
    pos.setXYZ(i, Math.cos(ang) * rad * w, y + droop + 0.05 * Math.sin(ang * 3 + wob), Math.sin(ang) * rad * w);
  }
  g.computeVertexNormals();
  return g;
}

// Coral "pincushion" cluster: many stubby fingers on a base.
export function buildPincushion(seed, n = 16) {
  const rand = mulberry32(seed);
  const parts = [];
  for (let i = 0; i < n; i++) {
    const a = rand() * 6.28;
    const r = Math.sqrt(rand()) * 0.32;
    const h = 0.12 + rand() * 0.28;
    const w = 0.03 + rand() * 0.03;
    const g = cyl(w, w * 0.7, h, 4);
    g.rotateX((rand() - 0.5) * 0.5);
    g.rotateZ((rand() - 0.5) * 0.5);
    g.translate(Math.cos(a) * r, 0, Math.sin(a) * r);
    parts.push(g);
    const t = new THREE.SphereGeometry(w * 1.05, 4, 3);
    t.translate(Math.cos(a) * r, h, Math.sin(a) * r);
    parts.push(t);
  }
  return mergeAll(parts);
}
