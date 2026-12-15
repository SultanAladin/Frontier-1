import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
const V = T.Vector3,
  { cos, sin, PI } = Math;
const material = new T.MeshStandardMaterial({
  vertexColors: true,
  side: T.DoubleSide,
  roughness: 0.51,
  metalness: 0.16,
});
// Mottled skin and worn shell highlights remain attached to the swimming mesh.
material.onBeforeCompile = (s) => {
  s.vertexShader =
    "varying vec3 skinP;\n" +
    s.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nskinP=position;",
    );
  s.fragmentShader =
    `varying vec3 skinP;
 float hashScale(vec3 p){ p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
 ` +
    s.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
 vec3 q=skinP*12.;float grain=hashScale(floor(q*7.));
 float scaleSpot=length(fract(q)-.5);
 float pigment=.86+.19*grain+.14*sin(skinP.z*15.+sin(skinP.y*8.));
 diffuseColor.rgb*=pigment;
 if(hashScale(floor(q))>.89)diffuseColor.rgb*=.48+.52*smoothstep(.1,.4,scaleSpot);
 `,
    );
};
function patch(nx, ny, fn) {
  const p = [],
    c = [],
    idx = [];
  for (let y = 0; y <= ny; y++)
    for (let x = 0; x <= nx; x++) {
      const [v, color, light = 1] = fn(x / nx, y / ny),
        a = p.length / 3;
      p.push(...v);
      c.push(...new T.Color(color).multiplyScalar(light).toArray());
      if (x && y) idx.push(a - nx - 2, a - nx - 1, a, a - nx - 2, a, a - 1);
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(c, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function solid(g, color) {
  const c = new T.Color(color),
    a = g.attributes.position;
  g.deleteAttribute("uv");
  g.setAttribute(
    "color",
    new T.Float32BufferAttribute(
      Array.from({ length: a.count }, () => c.toArray()).flat(),
      3,
    ),
  );
  return g;
}
const under = 0xc6a97c,
  hide = 0x694535,
  bronze = 0xb88045,
  shell = 0x389a97,
  rim = 0x87d8cb,
  ink = 0x14232a;
function radius(d) {
  return 2.52 * Math.pow(Math.max(0.001, 1 - (d / 15.8) ** 1.35), 1.6) + 0.28;
}
function section(d, a, w = 0) {
  const r = radius(d) + w;
  return [r * cos(a), r * 0.84 * sin(a), -d];
}
function bodyGeometry() {
  const bits = [
    patch(42, 122, (u, v) => {
      const d = 1.25 + 14.7 * v,
        a = u * 2 * PI;
      return [
        section(d, a),
        sin(a) < -0.45 ? under : hide,
        0.8 + 0.17 * cos(d * 8),
      ];
    }),
  ];
  // Individually lapped bony scutes, with a ridge and a shadowed trailing edge.
  for (let i = 0; i < 26; i++)
    bits.push(
      patch(32, 7, (u, v) => {
        const a = u * 2 * PI,
          d = 3.4 + i * 0.396 + v * 0.6 + 0.18 * sin(a * 3);
        const lip = v > 0.84,
          w = lip ? 0.035 : 0.085 + v * 0.08;
        return [
          section(d, a, w),
          lip ? ink : sin(a) < -0.26 ? under : 0x917a59,
          0.75 + 0.24 * sin(v * PI),
        ];
      }),
    );
  for (let i = 0; i < 4; i++)
    for (const s of [-1, 1])
      bits.push(
        patch(24, 12, (u, v) => {
          const a = PI / 2 + s * u * 2.56,
            d =
              0.42 +
              i * 0.93 +
              v * (1.23 + 0.52 * Math.pow(sin(u * PI * 3), 6)) +
              0.58 * u;
          return [
            section(d, a, 0.14 + 0.21 * v + 0.095 * cos(u * PI * 6)),
            v > 0.94 ? ink : u > 0.96 ? rim : shell,
            0.74 + 0.23 * cos(6 * PI * u) + 0.11 * v,
          ];
        }),
      );
  // A continuous sail and radiating paired pectoral fins.
  bits.push(
    patch(96, 8, (u, v) => {
      const d = 3.8 + u * 8.2,
        r = radius(d),
        h =
          (0.38 + 1.34 * sin(PI * u) ** 0.66) *
          (0.94 + 0.06 * sin(24 * PI * u));
      return [
        [0, r * 0.81 + v * h, -d - 0.76 * v],
        v > 0.88 ? rim : shell,
        0.64 + 0.28 * cos(48 * PI * u),
      ];
    }),
  );
  for (const s of [-1, 1])
    for (const d of [3.3, 10.9])
      bits.push(
        patch(36, 12, (u, v) => {
          const r = radius(d),
            span = d < 5 ? 3.56 : 1.63;
          return [
            [
              s * (r * 0.65 + span * v * (0.55 + 0.45 * sin(PI * u) ** 0.55)),
              -r * 0.39 - v * 0.77 + 0.18 * sin(PI * u),
              -d + (0.5 - u) * (1 + v * 2) - v * 1.94,
            ],
            v > 0.88 ? rim : 0x886344,
            0.86 + 0.23 * cos(PI * 22 * u),
          ];
        }),
      );
  bits.push(
    patch(66, 14, (u, v) => {
      const y = 2 * u - 1;
      return [
        [
          0.085 * sin(42 * u) * v,
          y * (0.31 + v * 2.42),
          -14.84 - v * (2.26 + 1.38 * y * y + 0.14 * sin(49 * u)),
        ],
        v > 0.89 ? 0xad664c : 0x793c36,
        0.74 + 0.23 * cos(PI * 32 * u),
      ];
    }),
  );
  const g = mergeGeometries(bits);
  const indices = [],
    weights = [];
  for (let i = 0; i < g.attributes.position.count; i++) {
    const d = T.MathUtils.clamp(-g.attributes.position.getZ(i) - 3, 0, 15.99),
      j = Math.floor(d),
      f = d - j;
    indices.push(j, j + 1, 0, 0);
    weights.push(1 - f, f, 0, 0);
  }
  g.setAttribute("skinIndex", new T.Uint16BufferAttribute(indices, 4));
  g.setAttribute("skinWeight", new T.Float32BufferAttribute(weights, 4));
  return g;
}
const sphere = new T.SphereGeometry(1, 22, 15);
function headGeometry() {
  const parts = [];
  for (const s of [-1, 1]) {
    parts.push(
      solid(
        sphere
          .clone()
          .scale(1.14, 1.53, 2.03)
          .translate(s * 1.68, 0.04, -1.04),
        hide,
      ),
    );
    for (let i = 0; i < 3; i++)
      parts.push(
        solid(
          sphere
            .clone()
            .scale(0.79, 0.39, 1.6)
            .rotateX(-0.18)
            .translate(s * (2.33 - i * 0.08), 0.78 - i * 0.5, -1.6 - i * 0.19),
          i % 2 ? shell : ink,
        ),
      );
    // Recessed lateral eyes under the supraorbital ridges.
    for (const [x, y, z, w, h, d, c] of [
      [2.26, 1.03, 0.03, 0.64, 0.26, 0.86, hide],
      [2.48, 0.77, 0.12, 0.36, 0.32, 0.42, ink],
      [2.716, 0.78, 0.35, 0.155, 0.18, 0.19, bronze],
      [2.793, 0.79, 0.445, 0.109, 0.133, 0.115, 0x090b0a],
      [2.85, 0.868, 0.52, 0.03, 0.034, 0.035, 0xfff5ce],
      [1.32, 0.96, 1.01, 0.42, 0.19, 0.48, hide],
      [1.36, 1.025, 1.38, 0.117, 0.067, 0.093, ink],
    ])
      parts.push(
        solid(
          sphere
            .clone()
            .scale(w, h, d)
            .translate(s * x, y, z),
          c,
        ),
      );
  }
  parts.push(
    solid(
      sphere.clone().scale(2.69, 1.08, 2.86).translate(0, 1.29, -1.15),
      hide,
    ),
  );
  return mergeGeometries(parts);
}
function jawGeometry(upper) {
  const s = upper ? 1 : -1,
    bits = [];
  bits.push(
    patch(40, 14, (u, v) => {
      const a = u * PI;
      return [
        [
          (2.29 + v * 0.26) * cos(a),
          s * sin(a) * (1.41 + v * 0.48),
          1.43 - 0.35 * cos(2 * a) - v * 3.5,
        ],
        v < 0.1 ? 0xb77858 : upper ? hide : under,
      ];
    }),
  );
  const path = new T.CatmullRomCurve3(
    Array.from({ length: 27 }, (_, i) => {
      const a = (i / 26) * PI;
      return new V(2.3 * cos(a), s * 1.4 * sin(a), 1.46 - 0.35 * cos(2 * a));
    }),
  );
  bits.push(solid(new T.TubeGeometry(path, 52, 0.126, 9), 0x935642));
  for (let i = 1; i < 23; i++) {
    const a = (i / 23) * PI,
      x = cos(a),
      y = s * sin(a),
      len = 0.24 + 0.18 * (i % 4 === 0 ? 1 : 0.33);
    const g = new T.ConeGeometry(0.091, len, 7).applyQuaternion(
      new T.Quaternion().setFromUnitVectors(
        new V(0, 1, 0),
        new V(-x, -y, -0.46).normalize(),
      ),
    );
    bits.push(
      solid(
        g.translate(
          (2.23 - len * 0.4) * x,
          (1.36 - len * 0.4) * y,
          1.46 - 0.35 * cos(a * 2),
        ),
        0xfce7b6,
      ),
    );
  }
  return mergeGeometries(bits);
}
const skin = bodyGeometry(),
  face = headGeometry(),
  jaws = [jawGeometry(true), jawGeometry(false)];
const throat = patch(48, 16, (u, v) => {
  const a = u * PI * 2,
    r = 1 - v * 0.96;
  return [
    [cos(a) * 2.27 * r, sin(a) * 1.39 * r, 1.38 - 0.35 * cos(2 * a) - v * 2.55],
    0x420c16,
    (1 - v) * (0.49 + 0.29 * cos(a * 12)),
  ];
});
export function gullet(scene, id) {
  const root = new T.Group();
  scene.add(root);
  const body = new T.SkinnedMesh(skin, material),
    bones = [];
  for (let j = 0; j <= 16; j++) {
    const b = new T.Bone();
    b.position.z = j ? -1 : -3;
    (j ? bones[j - 1] : body).add(b);
    bones.push(b);
  }
  body.bind(new T.Skeleton(bones));
  body.frustumCulled = false;
  root.add(body, new T.Mesh(face, material));
  const lips = jaws.map((g) => new T.Mesh(g, material)),
    inside = new T.Mesh(throat, material);
  root.add(...lips, inside);
  const feelers = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const g = patch(7, 25, (u, v) => {
        const w = (1 - v * 0.94) * 0.082;
        return [
          [
            s * (2.1 + v * (i === 0 ? 3.35 : 1.03)) + w * cos(2 * PI * u),
            0.33 - i * 0.48 - v * (1 + i * 0.6) + w * sin(u * 2 * PI),
            1.12 +
              sin(v * 2.7) * (2.6 - i * 0.39) -
              v * v * (i === 0 ? 3.6 : 0.26),
          ],
          0xb59b70,
        ];
      });
      const strand = new T.Mesh(g, material);
      root.add(strand);
      feelers.push({ g, rest: g.attributes.position.array.slice(), s, i });
    }
  }
  const light = new T.PointLight(0xff4620, 0, 7);
  light.position.set(0, 0, 2.1);
  root.add(light);
  let phase = id * 2,
    bend = 0;
  function animate(dt, open, effort, turn) {
    bend = T.MathUtils.damp(bend, turn, 3, dt);
    phase += dt * (2.1 + effort * 2.2);
    for (let j = 0; j < bones.length; j++) {
      const f = j / 16;
      bones[j].rotation.y =
        (0.032 + 0.092 * f) * sin(phase - j * 0.49) + bend * 0.063 * (1 - f);
      bones[j].rotation.x = 0.014 * sin(phase * 0.61 - j * 0.32);
    }
    lips[0].scale.y = 0.55 + 0.46 * open;
    lips[1].scale.y = 0.26 + 1.08 * open;
    inside.scale.y = 0.405 + 0.765 * open;
    inside.position.y = -open * 0.419 + 0.196;
    light.intensity = open * 15;
    for (const { g, rest, s, i } of feelers) {
      const p = g.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const f = g.attributes.uv?.getY(j) ?? Math.floor(j / 8) / 25;
        p.setY(
          j,
          rest[j * 3 + 1] +
            f * f * 0.57 * sin(phase * 0.64 - f * 3 + s + i) -
            open * 0.42 * i,
        );
        p.setX(j, rest[j * 3] + f * f * 0.33 * cos(phase - f * 3 + i));
      }
      p.needsUpdate = true;
    }
  }
  return { root, animate, bones };
}
