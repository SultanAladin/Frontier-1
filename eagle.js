import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
const V = T.Vector3,
  { sin, cos, PI } = Math;
const plumage = new T.MeshStandardMaterial({
  vertexColors: true,
  side: T.DoubleSide,
  roughness: 0.76,
});
// Each armature segment gets a single draw, including the shafts and asymmetric vanes.
function sculpt(parent, build) {
  const pieces = [];
  function add(g, color) {
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute("uv");
    if (color) {
      let c = new T.Color(color),
        v = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < v.length; i += 3) c.toArray(v, i);
      g.setAttribute("color", new T.BufferAttribute(v, 3));
    }
    pieces.push(g);
  }
  function oval(c, x, y, z, w, h, l, r = 0) {
    add(
      new T.SphereGeometry(1, 24, 16)
        .scale(w, h, l)
        .rotateX(r)
        .translate(x, y, z),
      c,
    );
  }
  function hook(c, points, r) {
    let curve = new T.CatmullRomCurve3(points.map((p) => new V(...p))),
      g = new T.TubeGeometry(curve, 18, r, 10),
      a = g.attributes.position;
    for (let i = 0; i < a.count; i++) {
      let u = Math.floor(i / 11) / 18;
      a.setXYZ(
        i,
        ...new V().fromBufferAttribute(a, i).lerp(curve.getPointAt(u), u ** 2),
      );
    }
    g.computeVertexNormals();
    add(g, c);
  }
  function feather(start, end, width, color, bow = 0.12) {
    let o = new V(...start),
      d = new V(...end).sub(o),
      across = new V(d.z, 0, -d.x).normalize(),
      pos = [],
      colors = [],
      idx = [];
    for (let j = 0; j <= 24; j++)
      for (let k = 0; k <= 8; k++) {
        let u = j / 24,
          v = (k - 4) / 4,
          w =
            width *
            Math.pow(Math.max(0, sin(PI * u ** 1.43)), 0.48) *
            (1 + 0.12 * v) *
            (k === 0 && j % 7 === 3 ? 0.82 : 1);
        let p = o
          .clone()
          .addScaledVector(d, u)
          .addScaledVector(across, v * w + 0.12 * width * sin(u * PI));
        p.y += bow * sin(u * PI) - w * 0.22 * v * v;
        let f =
          (0.68 + 0.32 * u) *
          (0.88 + 0.1 * cos(j * 2.8 - 3 * Math.abs(v))) *
          (k === 4 ? 1.52 : Math.abs(v) === 1 ? 1.24 : 1);
        pos.push(...p);
        colors.push(...new T.Color(color).multiplyScalar(f).toArray());
        let i = j * 9 + k;
        if (k && j) idx.push(i - 10, i - 9, i, i - 10, i, i - 1);
      }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    add(g);
  }
  build(oval, hook, feather);
  const mesh = new T.Mesh(mergeGeometries(pieces), plumage);
  parent.add(mesh);
  return mesh;
}
const brown = 0x50372c,
  white = 0xfff1ce,
  gold = 0xf4a425,
  ink = 0x191622;
export function eagle(scene) {
  let root = new T.Group(),
    arms = [],
    toes = [];
  scene.add(root);
  const group = (parent, x, y, z) => {
    let g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const head = group(root, 0, 0.25, -2.23),
    tail = group(root, 0, 0, 1.56),
    grip = group(root, 0, -2.1, 0);
  sculpt(root, (oval, hook, feather) => {
    oval(brown, 0, 0, 0, 1.27, 1.21, 2.93, 0.08);
    oval(0x36241e, 0, -0.15, -0.88, 1.24, 1.11, 1.72);
    for (let i = 0; i < 23; i++) {
      let a = (i * 2 * PI) / 23;
      for (let j = 0; j < 4; j++) {
        let z = -1.98 + j * 0.79,
          r = 1.23 - 0.12 * (j - 2) ** 2;
        feather(
          [r * cos(a), r * sin(a), z],
          [1.24 * cos(a), 1.23 * sin(a) - 0.1, z + 1.48],
          0.31,
          i % 2 ? 0x694731 : 0x573928,
          0.04,
        );
      }
    }
    for (let s of [-1, 1]) {
      oval(brown, s * 0.74, -0.7, 0.39, 0.53, 0.64, 1.08);
      hook(
        gold,
        [
          [s * 0.76, -0.87, 0.42],
          [s * 0.85, -1.31, 0.25],
          [s * 0.88, -1.6, -0.42],
        ],
        0.21,
      );
    }
  });
  sculpt(head, (oval, hook, feather) => {
    oval(white, 0, 0.06, -0.12, 1.01, 1, 1.47, 0.14);
    oval(0xe8d8b8, 0, -0.16, -0.84, 0.81, 0.73, 0.86);
    for (let i = 0; i < 24; i++) {
      let a = (i * PI) / 12;
      feather(
        [0.88 * cos(a), 0.88 * sin(a), -0.45],
        [1.22 * cos(a), 1.15 * sin(a) - 0.17, 1.26 + 0.22 * cos(7 * a)],
        0.26,
        white,
        0.02,
      );
    }
    oval(gold, 0, -0.17, -1.53, 0.51, 0.39, 0.71);
    hook(
      gold,
      [
        [0, -0.04, -1.56],
        [0, -0.12, -2.05],
        [0, -0.33, -2.27],
        [0, -0.72, -2.23],
      ],
      0.34,
    );
    oval(0x633c18, 0, -0.42, -1.73, 0.43, 0.06, 0.5);
    oval(0xc77c1e, 0, -0.51, -1.65, 0.4, 0.13, 0.51);
    for (let s of [-1, 1]) {
      oval(ink, s * 0.706, 0.16, -1.04, 0.193, 0.193, 0.25);
      oval(0xf0b74c, s * 0.789, 0.17, -1.124, 0.14, 0.15, 0.164);
      oval(ink, s * 0.84, 0.18, -1.195, 0.099, 0.1, 0.108);
      oval(0xffffff, s * 0.892, 0.218, -1.259, 0.03, 0.03, 0.03);
      oval(white, s * 0.71, 0.36, -1.06, 0.26, 0.135, 0.52, -0.27);
      oval(0x684422, s * 0.395, -0.09, -1.85, 0.045, 0.05, 0.118);
    }
  });
  sculpt(tail, (o, h, f) => {
    for (let i = -7; i <= 7; i++)
      f(
        [i * 0.06, 0, 0],
        [i * 0.28, -0.36, 3.54 - 0.014 * i * i],
        0.35,
        white,
        0.23,
      );
  });
  for (let s of [-1, 1]) {
    let arm = group(root, s * 0.83, 0.36, -1),
      wrist = group(arm, s * 4.6, 0, 0.1);
    arms.push({ s, arm, wrist });
    sculpt(arm, (oval, h, f) => {
      oval(brown, s * 2.24, 0, 0.69, 2.79, 0.45, 1.34);
      for (let row = 0; row < 4; row++)
        for (let i = 0; i < 16; i++) {
          let u = i / 15,
            x = 4.55 * u,
            y = row * 0.115 - 0.085;
          f(
            [s * x, y, -0.51],
            [s * (x + 0.67 + 0.21 * u), y - 0.25, 3.8 - 0.92 * u - row * 0.79],
            0.42 - row * 0.024,
            [0x332a29, 0x49342b, 0x65462f, 0x825939][row],
            0.21,
          );
        }
    });
    sculpt(wrist, (oval, h, f) => {
      for (let i = 0; i < 12; i++) {
        let u = i / 11;
        f(
          [s * u * 0.99, 0.04 * u, 0.63 - u],
          [
            s * (1.1 + u * 4.95),
            -0.27 + 0.38 * u,
            3.12 - u * 3.84 + 0.42 * sin(u * PI),
          ],
          0.47 - 0.17 * u,
          i % 2 ? 0x30272a : 0x3d302b,
          0.19,
        );
      }
      for (let i = 0; i < 16; i++) {
        let u = i / 15;
        f(
          [0, 0.16, 0.73 - u],
          [s * (1.28 + 2.12 * u), 0.02, 2.03 - u * 2.77],
          0.41,
          i % 2 ? brown : 0x694c37,
          0.23,
        );
      }
    });
    for (let j = 0; j < 4; j++) {
      let rear = j === 3,
        claw = group(
          grip,
          s * 0.86 + (rear ? 0 : (j - 1) * 0.23),
          0.56,
          rear ? 0.47 : -0.43,
        );
      toes.push({ claw, rear });
      sculpt(claw, (oval, h) => {
        let a = rear ? 1 : -1;
        h(
          gold,
          [
            [0, 0, 0],
            [0, -0.055, a * 0.46],
            [0, -0.22, a * 0.81],
          ],
          0.15,
        );
        h(
          ink,
          [
            [0, -0.12, a * 0.63],
            [0, -0.37, a * 0.85],
            [0, -0.81, a * 0.79],
            [0, -1, a * 0.54],
          ],
          0.102,
        );
      });
    }
  }
  let stroke = 0,
    drive = 0;
  return {
    root,
    grip,
    pose(t, fold, hold, effort, dt) {
      drive = T.MathUtils.damp(drive, effort, 7, dt);
      effort = drive;
      stroke += dt * (2.3 + drive * 2.55);
      const phase = stroke,
        wave = phase - 0.24 * cos(phase),
        recovery = Math.max(0, cos(wave)),
        tuck = fold + 0.26 * effort * recovery;
      for (let { arm, wrist, s } of arms) {
        arm.rotation.z = s * (0.07 + effort * 0.57 * sin(wave) + fold * 0.56);
        arm.rotation.y = -s * tuck * 0.99;
        wrist.rotation.z =
          s * (0.1 + effort * 0.41 * sin(wave - 1.14) - fold * 0.34);
        wrist.rotation.y = -s * (0.15 + tuck * 0.86);
        wrist.rotation.x = 0.36 * effort * cos(wave - 0.76);
      }
      tail.scale.x = 1 - 0.47 * fold + 0.32 * hold;
      tail.rotation.x = 0.16 + 0.13 * sin(wave - 0.56);
      head.rotation.x = -root.rotation.x * 0.72 - 0.19 + 0.055 * sin(t * 3);
      for (let { claw, rear } of toes)
        claw.rotation.x = (rear ? 1 : -1) * (0.47 - hold * 0.94);
    },
  };
}
