import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
// Cross sections: noseward distance, centre height, half breadth, half depth.
function loft(rows, color) {
  const shape = new T.CatmullRomCurve3(
      rows.map(([z, y, w]) => new T.Vector3(z, y, w)),
      false,
      "catmullrom",
      0.38,
    ),
    height = new T.CatmullRomCurve3(
      rows.map(([z, y, w, h]) => new T.Vector3(z, h, 0)),
      false,
      "catmullrom",
      0.38,
    );
  rows = Array.from({ length: 65 }, (_, i) => [
    ...shape.getPoint(i / 64),
    height.getPoint(i / 64).y,
  ]);
  const g = new T.PlaneGeometry(1, 1, 32, rows.length - 1),
    p = g.attributes.position;
  rows.forEach(([z, y, w, h], i) => {
    for (let j = 0; j <= 32; j++) {
      const a = (j * Math.PI) / 16,
        round = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.76);
      p.setXYZ(
        i * 33 + j,
        w * round(Math.cos(a)),
        y + h * round(Math.sin(a)),
        z,
      );
    }
  });
  g.computeVertexNormals();
  return paint(g, color);
}
function paint(g, color) {
  const c = new T.Color(color),
    a = [];
  for (let i = 0; i < g.attributes.position.count; i++) a.push(...c);
  g.setAttribute("color", new T.Float32BufferAttribute(a, 3));
  return g;
}
export function crocodiles(scene, scales) {
  const hide = 0x49513a,
    armor = 0x303d30,
    ivory = 0xefdeb1;
  const body = [
    loft(
      [
        [-16, 0, 0.01, 0.02],
        [-14, 0, 0.19, 0.45],
        [-11, 0, 0.43, 0.8],
        [-8, 0, 0.85, 1.07],
        [-5, 0, 1.52, 1.29],
        [-3, 0, 2.1, 1.58],
        [0, 0, 2.38, 1.71],
        [2, 0, 2.12, 1.57],
        [4, 0.1, 1.58, 1.22],
        [5, 0.2, 1.55, 1],
      ],
      hide,
    ),
  ];
  const skull = [
    loft(
      [
        [-1, 0.4, 1.44, 0.86],
        [0, 0.49, 1.82, 0.87],
        [1, 0.48, 1.78, 0.77],
        [1.9, 0.33, 1.35, 0.49],
        [2.6, 0.29, 1.17, 0.4],
        [3.3, 0.28, 1.22, 0.37],
        [4.2, 0.24, 0.89, 0.31],
        [4.85, 0.29, 0.96, 0.38],
        [5.24, 0.28, 0.68, 0.31],
        [5.42, 0.26, 0.16, 0.14],
      ],
      hide,
    ),
  ];
  const chin = [
    loft(
      [
        [0, -0.31, 1.58, 0.55],
        [1, -0.38, 1.55, 0.5],
        [2.5, -0.36, 1.04, 0.32],
        [3.3, -0.34, 1.06, 0.28],
        [4.4, -0.3, 0.76, 0.25],
        [5, -0.25, 0.78, 0.21],
        [5.3, -0.23, 0.18, 0.1],
      ],
      0xaa9869,
    ),
  ];
  function bump(arr, c, x, y, z, w, h, l, rot = 0) {
    arr.push(
      paint(
        new T.SphereGeometry(1, 12, 8)
          .scale(w, h, l)
          .rotateZ(rot)
          .translate(x, y, z),
        c,
      ),
    );
  }
  bump(chin, 0x854037, 0, -0.08, 2.45, 1, 0.14, 2.39);
  for (const d of [-1, 1]) {
    bump(skull, armor, d * 1.19, 1.08, 0.91, 0.54, 0.55, 0.89);
    bump(skull, 0xd79d36, d * 1.38, 1.29, 1.43, 0.255, 0.237, 0.264);
    bump(skull, 0x100f09, d * 1.48, 1.31, 1.65, 0.049, 0.191, 0.055);
    bump(skull, hide, d * 1.27, 1.52, 1.21, 0.47, 0.16, 0.65, -d * 0.2);
    bump(skull, armor, d * 0.44, 0.62, 4.93, 0.32, 0.19, 0.31);
    bump(skull, 0x10130c, d * 0.44, 0.775, 4.99, 0.153, 0.048, 0.15);
    for (let j = 0; j < 17; j++) {
      const z = 0.73 + j * 0.264,
        w = 1.52 - 0.153 * z + 0.09 * Math.cos(z * 4);
      for (const lower of [true, false]) {
        const h = j % 5 === 2 ? 0.54 : 0.29;
        (lower ? chin : skull).push(
          paint(
            new T.ConeGeometry(0.105, h, 9)
              .rotateX(lower ? 0 : Math.PI)
              .translate(
                d * (w + (lower ? -0.065 : 0.04)),
                lower ? -0.13 + h * 0.32 : 0.005 - h * 0.32,
                z + (lower ? 0.13 : 0),
              ),
            ivory,
          ),
        );
      }
    }
    for (let i = 0; i < 33; i++) {
      const z = 3.78 - i * 0.56,
        r = Math.min(1, (16 + z) / 12),
        h = 1.68 - 0.075 * Math.abs(z) - 0.018 * Math.max(z, 0) ** 2;
      for (let j = 0; j < (z < -6 ? 1 : 3); j++)
        bump(
          body,
          j === 0 ? armor : hide,
          d * r * (0.31 + j * 0.58),
          h - 0.135 * j * j,
          z,
          0.34 * r,
          (j === 0 ? 0.32 : 0.18) * r,
          0.44,
          -d * j * 0.2,
        );
    }
    for (const f of [-1, 1]) {
      bump(body, hide, d * 2.17, -0.44, 2.74 * f, 0.99, 0.65, 1.18, -d * 0.5);
      bump(body, armor, d * 2.99, -0.96, 2.74 * f - 0.74, 0.47, 0.47, 1.32);
      for (let j = -2; j <= 2; j++)
        bump(
          body,
          hide,
          d * (3 + j * 0.17),
          -1.23,
          2.74 * f - 2,
          0.11,
          0.11,
          0.61,
        );
    }
  }
  const geometry = [body, skull, chin].map((parts) => mergeGeometries(parts));
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.57,
  });
  const clock = { value: 0 };
  mat.onBeforeCompile = (s) => {
    s.uniforms.clock = clock;
    s.uniforms.scutes = { value: scales };
    s.vertexShader =
      "uniform float clock; varying vec3 skinP;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
 skinP=position;float tail=max(0.,-position.z-2.);transformed.x+=tail*tail*.021*sin(clock*3.6+position.z*.48+modelMatrix[3].z*.025);`,
      );
    s.fragmentShader =
      "uniform sampler2D scutes;varying vec3 skinP;\n" +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
 if(diffuseColor.g>diffuseColor.r*.94&&diffuseColor.r<.17){vec3 tex=texture2D(scutes,vec2(skinP.x+skinP.y*.64,skinP.z)*.28).rgb;diffuseColor.rgb=mix(diffuseColor.rgb,tex,.74);}
 vec2 cell=vec2(skinP.z,skinP.x+skinP.y*.73)*6.;cell.y+=mod(floor(cell.x),2.)*.5;float seam=smoothstep(.34,.56,length(fract(cell)-.5));diffuseColor.rgb*=1.06-.35*seam+.14*sin(skinP.z*4.+sin(skinP.x*5.));`,
      );
  };
  return () => {
    const root = new T.Group(),
      [torso, top, bottom] = geometry.map((g) => new T.Mesh(g, mat));
    root.add(torso, top, bottom);
    top.position.set(0, 0.14, 4);
    bottom.position.copy(top.position);
    scene.add(root);
    return (b, t) => {
      clock.value = t;
      root.position.copy(b.p);
      root.rotation.y = b.yaw;
      top.rotation.x = -b.jaw * 0.42;
      bottom.rotation.x = b.jaw * 0.28;
    };
  };
}
