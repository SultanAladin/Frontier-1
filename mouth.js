import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
const { PI, sin, cos } = Math;
const armor = new T.MeshStandardMaterial({
  vertexColors: true,
  flatShading: true,
  roughness: 0.48,
  metalness: 0.24,
  side: T.DoubleSide,
});
const ember = new T.MeshBasicMaterial({ color: 0xff5c12 });
// Bake rigid pieces together; only the knuckles and the crusher rings articulate.
function assembly(build) {
  const pieces = [];
  function add(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute("uv");
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const c = new T.Color(color),
      rgb = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i);
    g.setAttribute("color", new T.BufferAttribute(rgb, 3));
    pieces.push(g);
  }
  build(add);
  return mergeGeometries(pieces);
}
// Cross sections run from the heavy root to the hooked cutting edge.
function blade(rows) {
  const vertices = [],
    indices = [];
  rows.forEach(([z, y, w, h], i) => {
    for (const [x, d] of [
      [-1, 0],
      [-0.55, 1],
      [0.55, 1],
      [1, 0],
      [0, -1],
    ])
      vertices.push(x * w, y + d * h, z);
    if (i)
      for (let j = 0; j < 5; j++) {
        const a = (i - 1) * 5 + j,
          b = (i - 1) * 5 + ((j + 1) % 5);
        indices.push(a, b, a + 5, b, b + 5, a + 5);
      }
  });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
const iron = 0x393234,
  bronze = 0x986746,
  bone = 0xffd393;
const arm = assembly((add) => {
  add(
    blade([
      [-0.55, 0, 0.62, 0.32],
      [0.32, 0.1, 1.03, 0.57],
      [1.45, 0.04, 0.74, 0.42],
      [1.93, 0, 0.42, 0.24],
    ]),
    iron,
  );
  add(
    blade([
      [0, 0.38, 0.77, 0.12],
      [0.5, 0.62, 0.73, 0.18],
      [1.65, 0.35, 0.38, 0.09],
    ]),
    bronze,
  );
  for (const s of [-1, 1]) {
    add(
      new T.CylinderGeometry(0.13, 0.13, 1.52, 8),
      0xb8a088,
      s * 0.57,
      0.36,
      0.81,
      PI / 2,
    );
    add(
      new T.CylinderGeometry(0.28, 0.28, 0.18, 10),
      bronze,
      s * 0.53,
      0,
      1.78,
      0,
      0,
      PI / 2,
    );
  }
  for (let j = 0; j < 4; j++)
    add(
      new T.BoxGeometry(0.85 - j * 0.09, 0.1, 0.095),
      0x201718,
      0,
      0.8 - j * 0.055,
      0.51 + j * 0.22,
    );
});
const claw = assembly((add) => {
  add(
    new T.CylinderGeometry(0.38, 0.38, 1.05, 12),
    iron,
    0,
    0,
    0,
    0,
    0,
    PI / 2,
  );
  add(
    blade([
      [-0.18, 0, 0.55, 0.28],
      [0.56, 0, 0.58, 0.42],
      [1.28, -0.3, 0.38, 0.25],
      [1.72, -0.7, 0.18, 0.11],
    ]),
    bronze,
  );
  add(
    blade([
      [0.46, -0.22, 0.41, 0.26],
      [1.18, -0.42, 0.36, 0.29],
      [1.69, -0.79, 0.22, 0.18],
      [2, -1.26, 0.11, 0.11],
      [2.1, -1.78, 0.002, 0.002],
    ]),
    bone,
  );
  for (let i = 0; i < 3; i++)
    for (const s of [-1, 1])
      add(
        new T.ConeGeometry(0.14, 0.59, 6),
        bone,
        s * 0.33,
        -0.45 - i * 0.13,
        0.24 + i * 0.34,
        2.83,
      );
});
const rotor = assembly((add) => {
  add(new T.TorusGeometry(1.86, 0.17, 6, 32), iron);
  for (let i = 0; i < 20; i++) {
    const a = (i * PI) / 10;
    add(
      new T.ConeGeometry(0.23, 0.85, 5),
      i % 2 ? bronze : bone,
      -sin(a) * 1.58,
      cos(a) * 1.58,
      0,
      2.84,
      0,
      a + 0.13,
    );
  }
});
const liner = new T.CylinderGeometry(2.23, 1.05, 2.55, 32, 1, true).rotateX(
    PI / 2,
  ),
  black = new T.MeshBasicMaterial({ color: 0x090407, side: T.DoubleSide });
export function mouth(head) {
  const socket = new T.Mesh(liner, black);
  socket.position.z = 1.55;
  head.add(socket);
  const throat = new T.Mesh(new T.CircleGeometry(1.1, 32), black);
  throat.position.z = 0.32;
  head.add(throat);
  const teeth = [1, 0.77, 0.55].map((scale, i) => {
    const ring = new T.Mesh(rotor, armor);
    ring.scale.setScalar(scale);
    ring.position.z = 2.77 - i * 0.79;
    head.add(ring);
    const glow = new T.Mesh(new T.TorusGeometry(1.96, 0.062, 6, 32), ember);
    ring.add(glow);
    return ring;
  });
  const jaws = Array.from({ length: 6 }, (_, i) => {
    const base = new T.Group(),
      joint = new T.Mesh(arm, armor),
      tip = new T.Mesh(claw, armor);
    base.rotation.z = ((i + 0.5) * PI) / 3;
    head.add(base);
    base.add(joint);
    joint.position.set(0, 2.38, 1.6);
    joint.add(tip);
    tip.position.z = 1.78;
    const pin = new T.Mesh(new T.CylinderGeometry(0.14, 0.14, 1.36, 10), ember);
    pin.rotation.z = PI / 2;
    tip.add(pin);
    return { joint, tip };
  });
  return (time, bite, proximity) => {
    const smooth = T.MathUtils.smoothstep;
    const clamp =
      bite > 0 ? (1 - smooth(0.19, 0.32, bite)) * smooth(0, 0.11, bite) : 0;
    const gape = Math.max(proximity, bite > 0 ? 1 : 0);
    jaws.forEach(({ joint, tip }, i) => {
      const wave = sin(time * 2.7 + (i * PI) / 3);
      joint.rotation.x = 0.01 + 0.095 * wave - 0.34 * gape + clamp * 0.76;
      tip.rotation.x =
        0.1 +
        0.16 * sin(time * 2.7 + (i * PI) / 3 - 0.85) -
        0.43 * gape +
        0.62 * clamp;
      tip.scale.z = i % 2 ? 0.87 : 1.08;
    });
    teeth.forEach((ring, i) => {
      ring.rotation.z = time * (i % 2 ? -1 : 1) * (1 + i * 0.4) + clamp * 0.6;
      ring.position.z = 2.77 - i * 0.79 - 0.3 * clamp;
    });
  };
}
