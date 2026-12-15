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
function chassis(paint) {
  const lower = cast((P, H, L) => {
    P(iron, 0, 13, 0, 8.7, 3.6, 5.7, -0.17);
    P(paint, 0, 12.8, 2.92, 3.6, 3.5, 1.1, -0.2);
    P(voids, 0, 13, 3.53, 1.96, 2.2, 0.22);
    L(0xffdd83, 0, 13, 3.68, 0.36, 1.3, 0.1);
    for (let j = 0; j < 5; j++)
      H(j % 2 ? edge : voids, 0, 14.8 + j * 0.42, 0, 3.2 - j * 0.13, 0.4, "y");
    for (const s of [-1, 1]) {
      const x = s * 3.45;
      P(voids, x, 0.69, 0.94, 5.85, 1.34, 8.9);
      P(iron, x, 1.52, 0.52, 5.4, 1.22, 7.5, -0.07);
      for (let j = -1; j <= 1; j++) {
        P(paint, x + j * 1.72, 1.56, 3.62, 1.63, 1.85, 3.3, -0.12, 0.22, 0.23);
        P(edge, x + j * 1.72, 1.42, 5.26, 1.36, 0.75, 0.19);
      }
      H(voids, x, 2.8, 0, 1.39, 5);
      H(edge, x, 2.8, 0, 1.04, 5.24);
      P(iron, x, 5.15, -0.35, 4.6, 5.54, 4.68, 0.13, 0.48, 0.12);
      P(paint, x, 5.38, 1.79, 3.98, 5.67, 2.03, 0.13, 0.28, 0.14);
      P(edge, x, 5.4, 2.86, 0.47, 4.4, 0.21, 0, 0.3, 0.14);
      for (const f of [-1, 1]) {
        H(chrome, x + f * 1.83, 4.81, -2.19, 0.32, 5, "y");
        H(voids, x + f * 1.83, 4.01, -2.19, 0.51, 3.3, "y");
        P(iron, x + f * 1.79, 5.83, 2.41, 0.38, 3.7, 0.52, 0, 0.28, 0.14);
      }
      H(voids, x, 8.12, 0.67, 1.62, 5.8);
      H(edge, x, 8.12, 0.67, 1.18, 6);
      H(iron, x, 8.12, 0.67, 0.77, 6.2);
      P(paint, x, 8.09, 2.57, 4.85, 2.82, 2.14, -0.09, 0.45, -0.18);
      P(iron, x, 8.21, 3.67, 3.3, 0.43, 0.16);
      P(edge, x, 10.65, 0.29, 3.67, 4.36, 4.07, -0.08, 0.3, -0.15);
      P(iron, x, 10.84, 2.41, 2.61, 3.24, 0.65, 0, 0.28, -0.15);
      for (let j = 0; j < 6; j++)
        P(voids, x, 10 + j * 0.32, 2.87 - j * 0.045, 2.1, 0.15, 0.17);
      P(
        paint,
        x + s * 0.79,
        13.16,
        0.27,
        2.7,
        3.76,
        5.3,
        0.13,
        0.34,
        0,
        0,
        s * 0.14,
      );
    }
  });
  const chest = cast((P, H, L) => {
    P(iron, 0, 4, 0, 12, 7.7, 7.3, 0.17, 0.46);
    P(voids, 0, 2, 2.75, 8.3, 4.1, 3.71, 0.19);
    P(paint, 0, 2.8, 4.19, 6.3, 3.9, 2.2, 0.29, 0.4, -0.26);
    P(iron, 0, 5.84, 4.15, 4.06, 3.99, 2.5, -0.1, 0.41);
    P(voids, 0, 6.07, 5.45, 3.19, 1.27, 0.44);
    L(0x8adeff, 0, 6.1, 5.72, 2.59, 0.27, 0.15);
    for (let j = 0; j < 6; j++)
      P(voids, 0, 1.87 + j * 0.36, 5.65 - j * 0.095, 2.45, 0.16, 0.22);
    for (const d of [-1, 1]) {
      P(
        paint,
        d * 4.14,
        5.42,
        2.03,
        4.37,
        5.89,
        6.44,
        0.11,
        0.39,
        -0.17,
        d * 0.105,
      );
      P(edge, d * 4.05, 7.95, 1.68, 3.78, 0.85, 5.71, 0, 0.21, -0.12);
      P(iron, d * 4.3, 5.15, 5.03, 2.89, 3.36, 1.06, 0.04);
      P(voids, d * 4.31, 5.33, 5.62, 2.28, 2.28, 0.2);
      for (let k = 0; k < 5; k++)
        P(
          edge,
          d * 4.31,
          4.51 + k * 0.39,
          5.81,
          1.98,
          0.12,
          0.26,
          0,
          0.22,
          0.3,
        );
      L(0xffda85, d * 4.31, 3.34, 5.39, 1.66, 0.23, 0.26);
      P(iron, d * 4, 4.86, -3.87, 4.61, 7.8, 3.76);
      H(edge, d * 4, 8.76, -3.76, 1.2, 1.8, "y");
      H(voids, d * 4, 9.69, -3.76, 0.89, 0.14, "y");
      H(voids, d * 7.29, 5, 0, 2.7, 4.4);
      H(edge, d * 7.6, 5, 0, 2.31, 4.6);
      P(
        paint,
        d * 8.62,
        5.98,
        0,
        3.78,
        6.34,
        6.36,
        -0.12,
        0.37,
        0,
        0,
        d * 0.19,
      );
      P(iron, d * 10.27, 6.17, 0, 0.76, 6.49, 5.47, 0, 0.26, 0, 0, d * 0.19);
      for (const f of [-1, 1])
        for (let k = 0; k < 3; k++)
          H(chrome, d * 8.36 + f, 4.26 + k * 1.36, 3.22, 0.135, 0.19, "z");
    }
  });
  const arms = [-1, 1].map((d) =>
    cast((P, H, L) => {
      P(iron, 0, -2.3, 0, 3.28, 5, 3.71);
      P(edge, d * 0.23, -2.13, 1.61, 2.64, 3.76, 1.05);
      H(voids, 0, -4.51, 0.02, 1.73, 4.17);
      H(edge, 0, -4.51, 0, 1.16, 4.5);
      P(iron, d * 0.28, -6.85, 1.6, 4.01, 5.32, 4.32, 0.03, 0.47, -0.49);
      P(paint, d * 0.18, -6.6, 3.11, 3.78, 4.43, 2.5, 0.14, 0.34, -0.49);
      for (let j = -1; j <= 1; j++) {
        P(
          voids,
          d * 0.23 + j * 1.11,
          -9,
          3.98,
          1.05,
          2.42,
          2.11,
          0,
          0.29,
          -0.49,
        );
        P(
          edge,
          d * 0.23 + j * 1.11,
          -9.36,
          4.84,
          0.9,
          1.72,
          0.77,
          0,
          0.25,
          -0.36,
        );
      }
      P(
        iron,
        -d * 1.58,
        -8.87,
        4.14,
        1.13,
        2.14,
        1.22,
        0,
        0.29,
        -0.49,
        0,
        -d * 0.38,
      );
    }),
  );
  arms.forEach((a, i) => {
    a.position.set((i ? 1 : -1) * 8.12, 4.65, 0);
    chest.add(a);
  });
  return { lower, chest };
}
export function assembly(scene) {
  const models = [0x535e68, 0xa79468, 0x818f96].map(chassis),
    cells = [];
  return (id, x, z, drop, t) => {
    if (!cells[id]) {
      const m = models[id % 3],
        base = m.lower.clone(),
        top = m.chest.clone();
      scene.add(base, top);
      cells[id] = { base, top };
    }
    const { base, top } = cells[id];
    base.position.set(x, 1.68, z);
    top.position.set(x, 18.18 + drop, z);
    top.rotation.y = 0.16 * Math.sin(t * 0.93 + id) * (1 - drop / 10);
    top.children
      .slice(-2)
      .forEach(
        (a, k) =>
          (a.rotation.x =
            0.1 * Math.sin(t * 1.46 + id + k) + (0.19 * drop) / 9),
      );
    return top.position.y + 9.9;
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
