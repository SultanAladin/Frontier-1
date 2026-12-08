import * as THREE from "three";

// All fauna meshes are built pointing down +Z (nose at +Z), with the body
// lying along the Z axis, and tagged with a "bodyT" attribute (0 at tail,
// 1 at nose) so vertex shaders can bend them for swimming motion.

// The lathe profile is authored around a nominal body radius of R.
const R = 0.18;

function bodyProfile(kind, half) {
  switch (kind) {
    case "eelLike":
      return [
        [0.004, -1.0], [0.1, -0.78], [0.16, -0.5], [R, -0.1],
        [0.17, 0.28], [0.15, 0.62], [0.09, 0.86], [0.0, 1.0],
      ];
    case "sardine":
      return [
        [0.004, -1.0], [0.06, -0.86], [0.14, -0.58], [R, -0.18],
        [0.17, 0.2], [0.13, 0.55], [0.07, 0.82], [0.012, 0.96], [0.0, 1.0],
      ];
    case "shark":
      return [
        [0.01, -1.0], [0.09, -0.88], [0.15, -0.6], [R, -0.22],
        [0.18, 0.12], [0.15, 0.45], [0.1, 0.72], [0.05, 0.9], [0.0, 1.0],
      ];
    case "whale":
      return [
        [0.01, -1.0], [0.12, -0.9], [0.19, -0.66], [R, -0.3],
        [0.185, 0.05], [0.17, 0.35], [0.135, 0.62], [0.08, 0.86], [0.0, 1.0],
      ];
    default: // generic reef fish: deep-bodied, blunt head
      return [
        [0.01, -1.0], [0.07, -0.84], [0.15, -0.55], [R, -0.12],
        [0.175, 0.24], [0.15, 0.56], [0.1, 0.8], [0.04, 0.94], [0.0, 1.0],
      ];
  }
}

// Thin flat fins, merged into the body. Coordinates are in body-radius units
// (R == 1 after normalization) so proportions survive any body scale.
function buildFins(kind, half) {
  const v = [];
  const tri = (a, b, c) => v.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  const u = R; // one body-radius unit

  // --- caudal fin ---
  const forkOut = kind === "shark" || kind === "whale" ? 0.3 : 0.2;
  const tailZ = -half;
  const forkZ = -half - half * forkOut * 2;
  const notchZ = -half - half * forkOut * 0.7;
  const lobe = u * (kind === "shark" ? 2.5 : kind === "whale" ? 3.0 : 1.6);
  // upper lobe
  tri([0, u * 0.25, tailZ], [0, lobe, forkZ], [0, u * 0.15, notchZ]);
  // lower lobe
  tri([0, -u * 0.15, tailZ], [0, -u * 0.15, notchZ], [0, -lobe * 0.8, forkZ]);

  // --- dorsal fin ---
  if (kind === "shark") {
    // Tall triangular dorsal set well forward.
    tri([0, u * 0.9, half * 0.22], [0, u * 3.0, -half * 0.05], [0, u * 0.85, -half * 0.3]);
    // second, smaller dorsal near the tail
    tri([0, u * 0.7, -half * 0.55], [0, u * 1.25, -half * 0.68], [0, u * 0.65, -half * 0.78]);
  } else if (kind === "whale") {
    tri([0, u * 0.85, -half * 0.42], [0, u * 1.15, -half * 0.7], [0, u * 0.8, -half * 0.86]);
  } else if (kind === "generic") {
    // Sail-like dorsal.
    tri([0, u * 0.9, half * 0.1], [0, u * 2.2, -half * 0.18], [0, u * 0.9, -half * 0.42]);
  } else if (kind === "sardine") {
    tri([0, u * 0.85, -half * 0.06], [0, u * 1.35, -half * 0.3], [0, u * 0.8, -half * 0.44]);
  }

  // --- pectoral fins (the "wings") ---
  const pecSpan = u * (kind === "shark" ? 3.4 : kind === "whale" ? 3.0 : 1.9);
  const pecFront = half * 0.3;
  const pecBack = -half * 0.3;
  for (const s of [1, -1]) {
    tri(
      [s * u * 0.8, -u * 0.2, pecFront],
      [s * pecSpan, -u * 1.1, -half * 0.12],
      [s * u * 0.7, -u * 0.35, pecBack]
    );
  }

  // --- pelvic / anal fin ---
  tri([0, -u * 0.85, half * 0.02], [0, -u * 1.4, -half * 0.24], [0, -u * 0.8, -half * 0.42]);

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

function mergeInto(body, fins) {
  const b = body.index ? body.toNonIndexed() : body;
  const f = fins.index ? fins.toNonIndexed() : fins;
  b.computeBoundingBox();
  const bb = b.boundingBox;
  const span = Math.max(bb.max.z - bb.min.z, 1e-5);

  const bPos = b.attributes.position.array;
  const fPos = f.attributes.position.array;
  const merged = new Float32Array(bPos.length + fPos.length);
  merged.set(bPos, 0);
  merged.set(fPos, bPos.length);
  const bodyT = new Float32Array(merged.length / 3);
  for (let i = 0; i < bPos.length / 3; i++) {
    bodyT[i] = (bPos[i * 3 + 2] - bb.min.z) / span;
  }
  // Fins follow the tail's wave weight (they're thin and flap most).
  for (let i = 0; i < fPos.length / 3; i++) bodyT[bPos.length / 3 + i] = 0.02;

  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(merged, 3));
  out.setAttribute("bodyT", new THREE.BufferAttribute(bodyT, 1));
  out.computeVertexNormals();
  return out;
}

export function makeFishGeometry({
  length = 1,
  height = 0.34,
  width = 0.16,
  kind = "generic",
  radial = 12,
} = {}) {
  const half = length / 2;
  const profile = bodyProfile(kind, half).map(([r, t]) => ({
    r: r,
    z: t * half,
  }));

  const lathe = new THREE.LatheGeometry(
    profile.map((p) => new THREE.Vector2(Math.max(p.r, 0.0001), p.z)),
    radial
  );
  lathe.rotateX(Math.PI / 2);

  const fins = buildFins(kind, half);
  const geo = mergeInto(lathe, fins);

  // Scale the cross-section to the requested height/width.
  geo.scale(width / R, height / R, 1);
  geo.computeVertexNormals();
  return geo;
}

// ---------- Ray / manta ----------
export function makeRayGeometry() {
  const seg = 24;
  const geo = new THREE.PlaneGeometry(2, 2, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const ax = Math.abs(x);
    // Wings sweep back and thin toward the tips; center body bulges.
    const taper = 1 - Math.pow(ax, 1.7) * 0.3;
    const y =
      Math.cos(x * Math.PI * 0.5) * 0.09 +
      Math.pow(ax, 2.5) * 0.1 -
      Math.pow(Math.max(z, 0), 2) * 0.16;
    pos.setY(i, y * 0.5);
    pos.setZ(i, z * taper * 0.92);
  }
  geo.computeVertexNormals();
  const merged = geo.toNonIndexed();
  const t = new Float32Array(merged.attributes.position.count);
  for (let i = 0; i < t.length; i++) t[i] = 0.5;
  merged.setAttribute("bodyT", new THREE.BufferAttribute(t, 1));
  return merged;
}

// ---------- Kelp blade ----------
export function makeKelpBlade({ height = 8, width = 0.5, segsY = 14, segsX = 3 } = {}) {
  const geo = new THREE.PlaneGeometry(width, height, segsX, segsY);
  geo.translate(0, height / 2, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const x = pos.getX(i);
    const t = y / height;
    const taper = 1 - Math.pow(t, 1.7) * 0.55;
    pos.setX(i, x * taper);
    // Cup the blade so it catches light along its length.
    pos.setZ(i, Math.pow(x / (width * 0.5), 2) * width * 0.22);
  }
  geo.computeVertexNormals();
  return geo;
}

export { tagBodyAxis };
function tagBodyAxis(geo) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const span = Math.max(bb.max.z - bb.min.z, 1e-5);
  const pos = geo.attributes.position;
  const arr = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) arr[i] = (pos.getZ(i) - bb.min.z) / span;
  geo.setAttribute("bodyT", new THREE.BufferAttribute(arr, 1));
  return geo;
}
