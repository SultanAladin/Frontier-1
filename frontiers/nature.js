import * as T from "three";
export const V = T.Vector3,
  { sin, cos, PI, random, abs } = Math,
  sm = T.MathUtils.smoothstep,
  clamp = T.MathUtils.clamp;
export const point = (x, y, s) => new V(x, y, -s);
export function water(scene, color, opacity, y, width = 440) {
  const mat = new T.MeshStandardMaterial({
    color,
    roughness: 0.21,
    transparent: true,
    opacity,
    side: T.DoubleSide,
    depthWrite: false,
  });
  const clock = { value: 0 };
  mat.onBeforeCompile = (s) => {
    s.uniforms.time = clock;
    s.vertexShader =
      "uniform float time;varying vec2 q;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
q=position.xz;transformed.y+=.12*sin(.52*q.x+time)+.08*sin(.77*q.y-time);`,
      );
    s.fragmentShader =
      "uniform float time;varying vec2 q;\n" +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
float w=sin(q.y*2.+time+sin(q.x*.8+time))+sin(q.x*.7+q.y*1.4-time);diffuseColor.rgb+=.11*smoothstep(1.63,2.,w);`,
      );
  };
  const mesh = new T.Mesh(
    new T.PlaneGeometry(width, Math.max(width, 1280), 130, 440).rotateX(
      -PI / 2,
    ),
    mat,
  );
  mesh.position.set(0, y, -540);
  scene.add(mesh);
  return (t, h = y) => {
    mesh.position.y = h;
    clock.value = t;
  };
}
export function curve(e, type, color, points, r, tip = 0.08, n = 16, detail) {
  const line = new T.CatmullRomCurve3(points, false, "catmullrom", 0.39);
  let prev = points[0];
  for (let j = 1; j <= n; j++) {
    const f = j / n,
      q = line.getPoint(f),
      d = r + (tip - r) * f;
    e.limb(type, color, prev, q, d);
    e.ball(color, ...q, d, d, d);
    detail?.(q, f, d, j);
    prev = q;
  }
}
export function hut(e, x, y, s, c, roof, size = 1) {
  const { pose, box, glow } = e;
  pose(point(x, y, s), 0, size);
  box(c, 0, 3, 0, 11, 6, 9);
  for (const d of [-1, 1]) {
    box(roof, d * 3, 7.33, 0, 7, 0.44, 11, 0, 0, -d * 0.46);
    for (let j = -1; j <= 1; j++) {
      box(0x253239, d * 3.36, 3.23, 4.56, 2.25, 2.44, 0.18);
      box(0xb19972, d * 3.36 + j, 3.23, 4.69, 0.11, 2.5, 0.12);
    }
    box(0xdfc795, d * 3.36, 3.23, 4.7, 2.25, 0.12, 0.13);
    box(0x524337, d * 5.45, 3, 4.57, 0.24, 6, 0.2);
  }
  box(0x302b25, 0, 2, 4.57, 2.23, 4, 0.16);
  glow(0xffbc67, 0, 4.46, 4.7, 1, 0.18, 0.12);
  pose();
}
export function forest(e, h, kind, count) {
  const { part, limb, rock } = e;
  for (let i = 0; i < count; i++) {
    const s = random() * 1170 - 40,
      x = e.center(s) + (i % 2 ? 1 : -1) * (54 + random() * 67),
      y = h(x, s),
      H = 11 + random() * 24;
    part("rod", 0x4b372a, x, y + H * 0.5, -s, 1.4, H, 1.4);
    for (let j = 0; j < 5; j++) {
      const a = j * 1.257 + i;
      if (kind === "pine") {
        part(
          "tip",
          j % 2 ? 0x1e433b : 0x325346,
          x,
          y + H * (0.35 + 0.15 * j),
          -s,
          10 - j,
          11,
          10 - j,
        );
        continue;
      }
      limb(
        "rod",
        0x52412f,
        point(x, y + H * 0.53, s),
        point(x + 5 * sin(a), y + H, s + 5 * cos(a)),
        0.54,
      );
      rock(
        kind === "alien"
          ? j % 2
            ? 0x592e68
            : 0x33435a
          : j % 2
            ? 0x325631
            : 0x526f38,
        x + 5 * sin(a),
        y + H,
        -s + 5 * cos(a),
        12,
        8,
        12,
        0,
        i,
      );
      part(
        "rod",
        0x394d2a,
        x + 6 * sin(a),
        y + H - 6,
        -s + 6 * cos(a),
        0.12,
        12,
        0.12,
        0.06,
      );
    }
  }
}
export function dust(scene, n, color, size) {
  const g = new T.BufferGeometry(),
    p = new T.BufferAttribute(new Float32Array(n * 3), 3);
  g.setAttribute("position", p);
  const m = new T.Points(
    g,
    new T.PointsMaterial({
      color,
      size,
      opacity: 0.66,
      transparent: true,
      depthWrite: false,
    }),
  );
  m.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
  diffuseColor.a*=1.-smoothstep(.12,.5,length(gl_PointCoord-.5));`,
    );
  };
  m.frustumCulled = false;
  scene.add(m);
  return (f) => {
    for (let i = 0; i < n; i++) f(p, i);
    p.needsUpdate = true;
  };
}
