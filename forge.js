import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
const V = T.Vector3,
  pi = Math.PI,
  iron = 0x202931,
  edge = 0x697680,
  voids = 0x0c141c,
  chrome = 0xb9c2bd,
  brass = 0xe3a039,
  blue = 0x255caf;
// A pressed armour panel: independently clipped corners, recessed back and
// a narrow bevel catching the overhead light around the front face.
function shell(w, h, l, taper, cut) {
  const a = w / 2,
    b = h / 2,
    c = Math.min(a, b) * cut,
    r = Math.min(0.12, l * 0.2, c * 0.6);
  const pts = [];
  const ring = (z, inset) =>
    [
      [-a + c, -b],
      [a - c, -b],
      [a, -b + c],
      [a, b - c],
      [a - c, b],
      [-a + c, b],
      [-a, b - c],
      [-a, -b + c],
    ].map(([x, y]) => [
      x * (1 - inset / a) * (1 + (taper * y) / b),
      y * (1 - inset / b),
      z,
    ]);
  const rows = [
    ring(-l / 2, r),
    ring(-l / 2 + r, 0),
    ring(l / 2 - r, 0),
    ring(l / 2, r),
  ];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    for (let k = 0; k < 3; k++) {
      const A = rows[k],
        B = rows[k + 1];
      pts.push(...A[i], ...A[j], ...B[j], ...B[j], ...B[i], ...A[i]);
    }
    pts.push(
      0,
      0,
      l / 2,
      ...rows[3][i],
      ...rows[3][j],
      0,
      0,
      -l / 2,
      ...rows[0][j],
      ...rows[0][i],
    );
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
  g.computeVertexNormals();
  return g;
}
const metal = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.43,
  metalness: 0.46,
});
metal.onBeforeCompile = (s) => {
  s.vertexShader =
    "varying vec3 steelP;\n" +
    s.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
 steelP=position;`,
    );
  s.fragmentShader =
    "varying vec3 steelP;\n" +
    s.fragmentShader
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
 float grit=fract(sin(dot(floor(steelP*58.),vec3(21.3,76.1,17.5)))*1287.);diffuseColor.rgb*=.89+.2*grit;`,
      )
      .replace(
        "#include <opaque_fragment>",
        `vec3 refl=reflect(-normalize(vViewPosition),normal);outgoingLight+=vec3(.65,.8,1.)*(.11*pow(abs(refl.y),8.)+.19*pow(abs(refl.x),35.));
 #include <opaque_fragment>`,
      );
};
const lamps = new T.MeshBasicMaterial({ vertexColors: true });
function cast(build) {
  const parts = [],
    lights = [];
  function add(g, c, x, y, z, rx, ry, rz, lit = false) {
    g.deleteAttribute("uv");
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const col = new T.Color(c),
      data = new Float32Array(g.attributes.position.count * 3);
    for (let j = 0; j < data.length; j += 3) col.toArray(data, j);
    g.setAttribute("color", new T.BufferAttribute(data, 3));
    (lit ? lights : parts).push(g);
  }
  const plate = (
    c,
    x,
    y,
    z,
    w,
    h,
    l,
    t = 0,
    cut = 0.36,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => add(shell(w, h, l, t, cut), c, x, y, z, rx, ry, rz);
  const hub = (c, x, y, z, r, len, axis = "x") =>
    add(
      new T.CylinderGeometry(r, r, len, 16).toNonIndexed(),
      c,
      x,
      y,
      z,
      axis === "z" ? pi / 2 : 0,
      0,
      axis === "x" ? pi / 2 : 0,
    );
  const lamp = (c, x, y, z, w, h, l) =>
    add(shell(w, h, l, 0, 0.25), c, x, y, z, 0, 0, 0, true);
  build(plate, hub, lamp);
  const group = new T.Group();
  for (const [gs, m] of [
    [parts, metal],
    [lights, lamps],
  ])
    if (gs.length) group.add(new T.Mesh(mergeGeometries(gs), m));
  return group;
}
function chassis(heavy) {
  const paint = heavy ? 0x29343b : 0x9d926d,
    trim = heavy ? 0x9da099 : 0x574f37;
  const lower = cast((P, H, L) => {
    H(voids, 0, 15.2, 0, 2.63, 2.8, "y");
    for (let j = 0; j < 5; j++) H(edge, 0, 14 + j * 0.55, 0, 2.81, 0.14, "y");
    P(iron, 0, 13, 0, 9.2, 3.4, 5, 0.12);
    P(paint, 0, 12.45, 2.7, 3.8, 4, 1.7, 0.18, 0.29, -0.14);
    P(trim, 0, 12.43, 3.6, 2.79, 2.87, 0.34, 0.16, 0.24, -0.14);
    for (let j = 0; j < 5; j++)
      P(iron, 0, 11.7 + j * 0.33, 3.95, 1.9, 0.16, 0.12);
    for (const d of [-1, 1]) {
      const x = d * (heavy ? 3.8 : 4.55),
        w = heavy ? 5.7 : 4.1;
      P(voids, x, 0.44, 1, w + 0.54, 0.88, 8);
      P(iron, x, 1.26, 0.43, w, 1.24, 6.44, -0.09);
      for (let n = -1; n <= 1; n++) {
        P(
          trim,
          x + n * w * 0.32,
          1.22,
          3.4,
          w * 0.304,
          1.62,
          3.52,
          -0.09,
          0.27,
          0.21,
        );
        P(iron, x + n * w * 0.32, 1.1, 5.1, w * 0.28, 0.21, 0.33);
      }
      H(voids, x, 2.37, 0, 1.38, w * 0.9);
      P(iron, x, 4.96, -0.35, w * 0.73, 5.41, 3.89, 0.13, 0.42, 0.23);
      for (const s of [-1, 1]) {
        H(chrome, x + s * w * 0.32, 4.36, -1.08, 0.36, 5, "y");
        H(voids, x + s * w * 0.32, 3.51, -1.08, 0.56, 2.8, "y");
        P(edge, x + s * w * 0.31, 3.74, 1.4, 0.52, 3.1, 0.81, 0, 0.18, 0.21);
      }
      P(trim, x, 6.49, 1.33, w, 4.67, 3.57, 0.04, 0.46, 0.25);
      P(paint, x, 6.42, 3.07, w * 0.67, 4.05, 0.71, 0.12, 0.35, 0.25);
      for (const s of [-1, 1]) {
        P(
          trim,
          x + s * w * 0.21,
          6.32,
          3.49,
          w * 0.36,
          3.2,
          0.48,
          0.08,
          0.23,
          0.25,
        );
      }
      H(iron, x, 7.96, 0.12, 1.55, w + 0.45);
      H(edge, x, 7.96, 0.12, 1.13, w + 0.68);
      P(
        voids,
        x * 0.91,
        10.05,
        0.36,
        w * 0.74,
        4.76,
        4.13,
        0,
        0.3,
        -0.21,
        0,
        -d * 0.21,
      );
      P(
        paint,
        x * 0.92,
        10.11,
        2.29,
        w * 0.73,
        3.12,
        0.96,
        0.13,
        0.19,
        -0.21,
        0,
        -d * 0.21,
      );
      P(
        paint,
        d * 4.36,
        12.92,
        1.45,
        4.44,
        3.58,
        5.18,
        -0.08,
        0.32,
        -0.26,
        0,
        d * 0.14,
      );
      for (let k = 0; k < 3; k++)
        P(iron, d * 4.38, 12.05 + 0.38 * k, 4.16, 3.19, 0.2, 0.44);
      if (!heavy) L(0xffd464, x, 7.16, 3.93, 0.28, 1.3, 0.16);
    }
  });
  const chest = cast((P, H, L) => {
    P(voids, 0, 4.15, 0, 13.3, 7.97, 7.4, 0.23, 0.54);
    P(edge, 0, 1.75, 3.1, 8.3, 3.3, 3.6, 0.26, 0.46, -0.32);
    P(paint, 0, 4.88, 3.89, 5.22, 6.12, 3.28, 0.14, 0.42, -0.11);
    P(voids, 0, 6.21, 5.56, 3.33, 1.93, 0.49, 0, 0.29, -0.12);
    L(0xa0dfff, 0, 6.41, 5.84, 2.21, 0.18, 0.16);
    P(iron, 0, 3.46, 5.59, 3.08, 2.72, 0.71, -0.14);
    for (let i = 0; i < 5; i++)
      P(edge, 0, 2.72 + i * 0.37, 6, 2.33, 0.12, 0.23);
    for (const d of [-1, 1]) {
      P(
        paint,
        d * 4.57,
        5.28,
        1,
        5.65,
        6.92,
        7.81,
        0.11,
        0.32,
        -0.19,
        d * 0.25,
        d * 0.07,
      );
      P(
        iron,
        d * 4.25,
        4.07,
        4.89,
        3.93,
        3.36,
        1.68,
        0.09,
        0.24,
        -0.18,
        d * 0.25,
      );
      P(trim, d * 4.83, 7.77, 3.14, 4.6, 1.28, 4.42, 0, 0.22, -0.31, d * 0.23);
      for (let j = 0; j < 6; j++)
        P(
          voids,
          d * 4.36,
          6.05 + j * 0.24,
          4.92 - j * 0.06,
          3.76,
          0.14,
          0.51,
          0,
          0.18,
          0,
          d * 0.25,
        );
      H(voids, d * 3.8, 4.25, 5.95, 0.92, 0.76, "z");
      H(edge, d * 3.8, 4.25, 6.36, 0.61, 0.14, "z");
      L(0xb2dcff, d * 3.8, 4.25, 6.45, 0.43, 0.43, 0.1);
      for (let k = 0; k < 3; k++)
        L(
          0xffda82,
          d * (5.16 + 0.35 * k),
          7.37,
          5.23 - k * 0.09,
          0.16,
          0.68,
          0.27,
        );
      H(iron, d * 8.18, 5.71, 0, 2.45, 4.76);
      H(edge, d * 8.18, 5.71, 0, 1.73, 5.05);
      P(
        paint,
        d * 9.01,
        6.3,
        0,
        heavy ? 3.3 : 2.13,
        heavy ? 8.61 : 5.23,
        6.9,
        0.02,
        0.34,
        -0.2,
        0,
        d * 0.21,
      );
      P(
        voids,
        d * 10.2,
        6.77,
        0,
        0.56,
        heavy ? 8.52 : 5.11,
        5.99,
        0,
        0.34,
        -0.2,
        0,
        d * 0.21,
      );
      for (let j = 0; j < 5; j++)
        H(chrome, d * 9.1, 4.22 + j * 0.69, 3.59, 0.136, 0.33, "z");
      P(iron, d * 4, 5, -4.62, 4.35, 7.55, 3.28);
      for (let k = 0; k < 5; k++) P(edge, d * 4, 3 + k, -6.36, 3.6, 0.42, 0.55);
    }
  });
  for (const d of [-1, 1]) {
    const arm = cast((P, H) => {
      P(voids, d * 0.41, -2.56, 0, 2.76, 5.84, 3.14, 0, 0.36, 0, 0, d * 0.23);
      P(
        paint,
        d * 0.75,
        -2.62,
        1.1,
        3.19,
        3.47,
        2.54,
        0.06,
        0.35,
        0,
        0,
        d * 0.23,
      );
      H(iron, d * 1.1, -5, 0, 1.46, 3.77);
      H(trim, d * 1.1, -5, 0, 1.02, 3.93);
      P(
        iron,
        d * 0.51,
        -7.26,
        1.77,
        3.43,
        5.46,
        3.85,
        0.09,
        0.43,
        -0.6,
        0,
        -d * 0.23,
      );
      P(
        paint,
        d * 0.55,
        -7.04,
        3.01,
        3.68,
        4.41,
        2.38,
        0.14,
        0.26,
        -0.6,
        0,
        -d * 0.23,
      );
      for (let j = 0; j < 3; j++)
        P(
          voids,
          0,
          -8.6 - j * 0.46,
          3.11 + j * 0.32,
          3.52,
          0.44,
          3.39,
          0,
          0.33,
          -0.54,
        );
      for (let j = -1; j <= 1; j++) {
        P(trim, j * 1.1, -10.32, 4.75, 1.02, 2.32, 1.83, 0, 0.25, -0.59);
        P(iron, j * 1.1, -10.97, 4.12, 0.99, 1.35, 1.45, 0, 0.31, 0.18);
      }
      P(
        iron,
        -d * 1.59,
        -10.1,
        5.05,
        1.25,
        1.97,
        1.39,
        0,
        0.23,
        -0.5,
        0,
        -d * 0.46,
      );
    });
    arm.position.set(d * 8.21, 4.94, 0);
    chest.add(arm);
  }
  if (!heavy) {
    lower.scale.set(0.86, 1.15, 0.89);
    chest.scale.set(0.84, 0.94, 0.94);
  }
  return { lower, chest };
}
export function assembly(scene) {
  const models = [chassis(true), chassis(false)],
    cells = [];
  return (id, x, z, drop, t) => {
    const light = id === 4 || id === 5;
    if (!cells[id]) {
      const m = models[+light],
        base = m.lower.clone(),
        top = m.chest.clone();
      scene.add(base, top);
      cells[id] = { base, top };
    }
    const { base, top } = cells[id],
      yaw = id >= 6 ? 0.58 * Math.sin(t * 0.44 + id) : 0;
    base.position.set(x, 1.68, z);
    base.rotation.y = yaw;
    top.position.set(x, (light ? 20.63 : 18.18) + drop, z);
    top.rotation.y = yaw + (light ? 0 : 0.12 * Math.sin(t * 0.72 + id));
    top.children
      .slice(-2)
      .forEach(
        (a, i) =>
          (a.rotation.x =
            0.09 * Math.sin(t * 1.5 + id + i) +
            (id >= 6 ? 0.32 * (1 + Math.sin(t * 0.86 + i)) : 0)),
      );
    return top.position.y + 10.3;
  };
}
// Painted masks for the crane exclusion zones and numbered gantries.
export function signage(scene) {
  const cache = new Map();
  return (label, x, y, z, w, h, floor = false) => {
    if (typeof document === "undefined") return;
    if (!cache.has(label)) {
      const canvas = document.createElement("canvas");
      canvas.width = 768;
      canvas.height = 256;
      const c = canvas.getContext("2d");
      c.fillStyle = floor ? "#973924" : "#c98421";
      c.fillRect(0, 0, 768, 256);
      c.fillStyle = floor ? "#ffefde" : "#192330";
      for (let i = -80; i < 850; i += 76)
        for (const v of [0, 210]) {
          c.beginPath();
          c.moveTo(i, v);
          c.lineTo(i + 40, v);
          c.lineTo(i + 6, v + 46);
          c.lineTo(i - 34, v + 46);
          c.fill();
        }
      c.font = "900 99px Arial";
      c.textAlign = "center";
      c.fillText(label, 384, 165);
      const tex = new T.CanvasTexture(canvas);
      tex.colorSpace = T.SRGBColorSpace;
      cache.set(
        label,
        new T.MeshStandardMaterial({ map: tex, roughness: 0.43 }),
      );
    }
    const m = new T.Mesh(new T.PlaneGeometry(w, h), cache.get(label));
    m.position.set(x, y, z);
    if (floor) m.rotation.x = -pi / 2;
    scene.add(m);
  };
}
