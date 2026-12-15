import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
const V = T.Vector3,
  { sin, cos, PI, random } = Math;
export const habitats = {
  kelp: "KELP FOREST",
  grass: "SEAGRASS LAGOON",
  garden: "CORAL SHELF",
  cave: "SPONGE GROTTO",
  fern: "RED ALGAE RIDGE",
  deep: "DEEP FAN GARDENS",
};
export function habitat(x, z, caves) {
  if (caves.some((c) => (x - c.x) ** 2 + (z - c.z) ** 2 < 98)) return "cave";
  const east = x + 5 * sin(z * 0.19),
    north = z + 4 * cos(x * 0.18);
  if (north < -33) return "deep";
  if ((north > 33 && east < 18) || (east < -34 && north > 0)) return "kelp";
  if (east > 14) return "garden";
  if (east < -12) return "fern";
  return "grass";
}
export function floorHeight(x, z) {
  const u = x + 3.6 * sin(z * 0.084),
    v = z + 3.9 * cos(x * 0.116);
  const bank =
    1.37 * sin(u * 0.116 + sin(v * 0.17)) +
    0.98 * cos(v * 0.173 + u * 0.063) +
    0.39 * sin(x * 0.43 + z * 0.25) * cos(z * 0.41);
  const dune = 0.105 * sin(z * 2.3 + 1.5 * sin(u * 0.56) + cos(v * 0.39));
  return bank + dune - 0.85 + 0.96 * sin(x * 0.047 - z * 0.038);
}
// Subdivide and warp each rock in object space; use the same triangles for
// placing attached organisms rather than guessing the crown's height.
function cobble(seed) {
  const g = new T.IcosahedronGeometry(1, 4),
    v = g.attributes.position,
    c = [];
  for (let i = 0; i < v.count; i++) {
    const x = v.getX(i),
      y = v.getY(i),
      z = v.getZ(i),
      f =
        1 +
        0.14 * sin(x * 3.7 + seed) * cos(z * 4.6 + 2 * y) +
        0.06 * sin(y * 7 + z * 5.2 + seed) +
        0.032 * cos(12 * x - 8 * y);
    v.setXYZ(i, x * f + 0.1 * y, y * f, z * f);
    const moss = T.MathUtils.smoothstep(
      y + 0.26 * cos(7 * z) * sin(9 * x),
      0.08,
      0.86,
    );
    c.push(0.44 + 0.15 * moss, 0.52 + 0.45 * moss, 0.6 - 0.09 * moss);
  }
  g.setAttribute("color", new T.Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}
function urchin() {
  const parts = [new T.SphereGeometry(0.38, 9, 6)];
  for (let i = 0; i < 42; i++) {
    const a = i * 2.39996,
      h = i / 42,
      w = Math.sqrt(1 - h * h);
    const dir = new V(w * cos(a), h, w * sin(a));
    parts.push(
      new T.ConeGeometry(0.057, 0.64 + random() * 0.26, 4)
        .translate(0, 0.61, 0)
        .applyQuaternion(
          new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), dir),
        ),
    );
  }
  return mergeGeometries(parts);
}
function star() {
  const parts = [new T.SphereGeometry(0.32, 9, 6).scale(1, 0.36, 1)];
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < 6; i++) {
      const r = 0.21 - 0.029 * i;
      parts.push(
        new T.SphereGeometry(r, 7, 4)
          .scale(1, 0.62, 1.8)
          .translate(0.014 * i * i, 0, 0.24 + i * 0.146)
          .rotateY(j * PI * 0.4),
      );
    }
  return mergeGeometries(parts);
}
export function rockPools(batch, stamp, coral, kelp, meadow, caves) {
  const rocks = [1, 2, 3, 4].map((i) =>
    batch(cobble(i), 800, { vertexColors: true }),
  );
  const spines = batch(urchin(), 600),
    stars = batch(star(), 600);
  const probe = new T.Mesh(rocks[0].geometry, rocks[0].material),
    ray = new T.Raycaster(),
    down = new V(0, -1, 0);
  const obstacles = [];
  function colony(x, z, scale) {
    const biome = habitat(x, z, caves),
      p = new V(x, floorHeight(x, z) - scale * 0.12, z),
      h = scale * (0.48 + 0.57 * random()),
      angle = random() * PI;
    const b = rocks[Math.floor(random() * rocks.length)];
    stamp(
      b,
      p,
      scale,
      h,
      scale * 0.87,
      random() < 0.5 ? 0x668384 : 0x8d9485,
      angle,
    );
    obstacles.push({ x, z, top: p.y + h * 1.19, r: scale });
    b.getMatrixAt(b.count - 1, probe.matrixWorld);
    probe.geometry = b.geometry;
    function onTop(dx, dz) {
      ray.set(new V(x + dx * scale, p.y + h * 2, z + dz * scale), down);
      return ray.intersectObject(probe, false)[0]?.point;
    }
    const root = onTop(0, 0);
    if (!root) return;
    if (biome === "kelp") kelp(root, Math.min(18 - root.y, 7 + random() * 10));
    if (biome === "cave") coral(root, random() < 0.76 ? "sponge" : "anemone");
    if (biome === "garden") coral(root, random() < 0.25 ? "anemone" : "branch");
    if (biome === "deep") coral(root, "fan");
    if (biome === "fern") meadow(root, true, true);
    for (let i = 0; i < 3; i++) {
      const a = angle + i * 2.4,
        q = onTop(0.56 * cos(a), 0.56 * sin(a));
      if (!q) continue;
      if (i === 0 && biome !== "cave") {
        const w = 0.19 + random() * 0.24;
        stamp(stars, q, w, w, w, random() < 0.5 ? 0xf16c30 : 0xf1ab53, a);
      } else {
        const w = 0.15 + random() * 0.19;
        stamp(spines, q, w, w, w, 0x38204a, a);
      }
    }
    for (let j = 0; j < 7; j++) {
      const a = j * 2.4,
        r = scale * (0.88 + random() * 0.65),
        xx = x + r * cos(a),
        zz = z + r * sin(a),
        size = scale * (0.08 + 0.24 * random());
      stamp(
        rocks[j % 4],
        new V(xx, floorHeight(xx, zz), zz),
        size,
        size * 0.62,
        size * 0.8,
        0x76847b,
        a,
      );
    }
  }
  return { colony, rocks, obstacles, animals: [spines, stars] };
}
