import * as T from "three";
const { sin, cos, PI } = Math,
  up = new T.Vector3(0, 1, 0);
export function bend(z) {
  const t = Math.max(0, z - 20);
  return (
    8 * sin(t * 0.112) * Math.min(1, t / 12) +
    3 * sin(t * 0.19) * Math.min(1, t / 20)
  );
}
export function route(i, z, y = 0, x = 0) {
  return new T.Vector3(bend(z) + x, y, z).applyAxisAngle(up, (i * PI * 2) / 3);
}
export function excavate(group) {
  const v = [],
    idx = [],
    colors = [];
  for (let j = 0; j <= 72; j++) {
    const z = 23 + j * 1.55;
    for (let k = 0; k < 22; k++) {
      const a = (k * 2 * PI) / 22,
        r = 9.8 + Math.random() * 1.4 + 0.6 * sin(z * 0.33 + a * 3);
      v.push(bend(z) + r * cos(a), 5.3 + r * 0.83 * sin(a), z);
      const c = 0.05 + Math.random() * 0.035;
      colors.push(c * 0.71, c * 0.93, c * 1.23);
      if (j) {
        const n = j * 22 + k,
          m = j * 22 + ((k + 1) % 22);
        idx.push(n, m, n - 22, m, m - 22, n - 22);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const roof = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      side: T.DoubleSide,
      flatShading: true,
      vertexColors: true,
      emissive: 0x111c26,
    }),
  );
  group.add(roof);
  const wall = new T.Mesh(
    new T.CircleGeometry(13, 24),
    new T.MeshBasicMaterial({ color: 0x030509, side: T.DoubleSide }),
  );
  wall.position.set(bend(133), 5, 133);
  group.add(wall);
  return roof;
}
// Raised bands of old silk lead up to the nursery. The middle stays open
// so a carried bundle can pass between the two load-bearing edges.
export function nursery(group, station) {
  const verts = [];
  const height = (z) => 6.18 * T.MathUtils.smoothstep(z - station, 6, 16);
  for (const side of [-1, 1]) {
    const runs = [];
    for (let i = 0; i < 52; i++) {
      const line = [];
      for (let j = 0; j <= 62; j++) {
        const z = station + 4 + j * 0.36,
          x = side * (1.9 + (4.9 * i) / 51 + 0.07 * sin(i + j));
        const p = new T.Vector3(
          bend(z) + x,
          height(z) + 0.08 + 0.14 * Math.random(),
          z,
        );
        line.push(p);
        if (j) verts.push(line[j - 1], p);
        if (i > 3 && Math.random() < 0.54)
          verts.push(p, runs[i - 4][Math.max(0, j - 2)]);
        if (i === 51 && j % 4 === 0)
          verts.push(p, new T.Vector3(bend(z) + side * 10, 9.8, z));
      }
      runs.push(line);
      if (i % 10 === 0)
        group.add(
          new T.Mesh(
            new T.TubeGeometry(
              new T.CatmullRomCurve3(line),
              64,
              0.037,
              5,
              false,
            ),
            new T.MeshBasicMaterial({ color: 0xa5b8c9 }),
          ),
        );
    }
  }
  group.add(
    new T.LineSegments(
      new T.BufferGeometry().setFromPoints(verts),
      new T.LineBasicMaterial({
        color: 0xd4ebff,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    ),
  );
  return height;
}
