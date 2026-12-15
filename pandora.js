import { stepLeg, valley } from "./paleo.js";
import * as T from "three";
import {
  V,
  PI,
  sin,
  cos,
  random,
  smooth,
  clamp,
  precipitation,
  ground,
} from "./expedition.js";
const species = {
  sauropod: [0x61786c, 0x334742, 0xb7b69a, 4.7, 5.1, 9.4],
  triceratops: [0x936344, 0x56372b, 0xceb380, 3.15, 3.32, 5.6],
  hadrosaur: [0x8b9756, 0x454d30, 0xe0c388, 2, 2.32, 4.55],
  rex: [0x855235, 0x422f29, 0xc6a875, 3.5, 4.36, 6.5],
  raptor: [0x38665d, 0x203337, 0xd1c398, 1.22, 1.36, 2.7],
  crocodile: [0x596142, 0x2a382d, 0xb1a777, 2.43, 1.79, 6.1],
};
// A skin section is a tapered, elliptical loft along a moving centreline.
function skin(scene, tint) {
  const rings = 48,
    sides = 20,
    g = new T.BufferGeometry(),
    verts = new T.BufferAttribute(new Float32Array(rings * sides * 3), 3),
    index = [],
    rgb = [];
  for (let j = 0; j < rings; j++)
    for (let k = 0; k < sides; k++) {
      const a = j * sides + k,
        b = j * sides + ((k + 1) % sides);
      if (j) index.push(a - sides, b - sides, b, b, a, a - sides);
      const y = sin((2 * PI * k) / sides),
        color = new T.Color(
          tint[y < -0.44 ? 2 : y > 0.85 || (j % 7 < 2 && y > 0.1) ? 1 : 0],
        );
      rgb.push(...color.multiplyScalar(0.92 + random() * 0.13).toArray());
    }
  g.setAttribute("position", verts);
  g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  g.setIndex(index);
  const mesh = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.84,
      side: T.DoubleSide,
    }),
  );
  // UVs follow the spine so the hide grain stays fixed as the neck bends.
  const uv = [];
  for (let j = 0; j < rings; j++)
    for (let k = 0; k < sides; k++) uv.push(j / (rings - 1), k / sides);
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  mesh.material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec2 hideUV;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nhideUV=uv;",
      );
    shader.fragmentShader =
      "varying vec2 hideUV;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
      vec2 scaleUV=hideUV*vec2(228.,94.);scaleUV.x+=.5*mod(floor(scaleUV.y),2.);
      float grain=fract(sin(dot(floor(scaleUV),vec2(43.2,91.7)))*7142.);
      diffuseColor.rgb*=.94+.14*grain-.15*smoothstep(.34,.63,length(fract(scaleUV)-.5));`,
      );
  };
  mesh.frustumCulled = false;
  scene.add(mesh);
  return (p, yaw, size, points) => {
    mesh.position.copy(p);
    mesh.rotation.y = yaw;
    mesh.scale.setScalar(size);
    const curve = new T.CatmullRomCurve3(
      points.map(([x, y, z]) => new V(x, y, z)),
      false,
      "catmullrom",
      0.45,
    );
    const axis = new V(),
      side = new V(),
      up = new V(),
      pos = new V();
    for (let j = 0; j < rings; j++) {
      const u = j / (rings - 1),
        v = u * (points.length - 1),
        i = Math.min(points.length - 2, Math.floor(v)),
        mix = (k) => T.MathUtils.lerp(points[i][k], points[i + 1][k], v - i);
      curve.getPoint(u, pos);
      curve.getTangent(u, axis);
      side.set(axis.z, 0, -axis.x).normalize();
      up.crossVectors(axis, side);
      for (let k = 0; k < sides; k++) {
        const a = (k * 2 * PI) / sides,
          x = mix(3) * cos(a),
          y = mix(4) * sin(a);
        verts.setXYZ(
          j * sides + k,
          pos.x + x * side.x + y * up.x,
          pos.y + y * up.y,
          pos.z + x * side.z + y * up.z,
        );
      }
    }
    verts.needsUpdate = true;
    g.computeVertexNormals();
  };
}
export function pandora({ scene, id, part, limb, pose, route, cars }) {
  const hunt = id === 22,
    river = (x) => -162 + 14 * sin(x * 0.052),
    rain = precipitation(scene, 14000, 0xb3e2dd, 0.09);
  const height = (x, z) => {
    const bank = smooth(Math.abs(z - river(x)), 8, 20);
    return (
      -1.7 +
      bank *
        (2.1 +
          1.25 * sin(x * 0.074 + z * 0.048) +
          0.61 * cos(z * 0.13) +
          0.29 * sin(0.28 * x + 0.15 * z) +
          smooth(Math.abs(x), 54, 105) * (11 + 7 * sin(0.084 * z + 0.02 * x)))
    );
  };
  const muddy = (x, z) =>
    Math.abs(z - river(x)) < 24 || sin(z * 0.083 + x * 0.12) > 0.88;
  ground(scene, height, (x, z, h) =>
    muddy(x, z)
      ? 0x725640
      : h > 6
        ? 0x506040
        : random() < 0.5
          ? 0x57713b
          : 0x66753e,
  );
  const water = new T.Mesh(
    new T.PlaneGeometry(255, 1, 130, 1),
    new T.MeshStandardMaterial({
      color: 0x326f6a,
      roughness: 0.18,
      transparent: true,
      opacity: 0.83,
      side: T.DoubleSide,
    }),
  );
  const wp = water.geometry.attributes.position;
  for (let i = 0; i < wp.count; i++) {
    let x = wp.getX(i);
    wp.setXYZ(i, x, 0, river(x) + wp.getY(i) * 35);
  }
  water.geometry.computeVertexNormals();
  scene.add(water);
  // Dense outer canopy, buttress roots, hanging vines and a lighter understorey in the migration corridor.
  for (let i = 0; i < 410; i++) {
    const z = 48 - random() * 450,
      x = (i % 2 ? 1 : -1) * (54 + random() * 61),
      y = height(x, z),
      h = 13 + random() * 26;
    part("rod", 0x51412e, x, y + h / 2, z, 2, h, 2, 0.06);
    for (let k = 0; k < 5; k++) {
      const a = k * 1.257 + i;
      limb(
        "tip",
        0x69503a,
        new V(x, y + 5, z),
        new V(x + 4 * cos(a), y, z + 4 * sin(a)),
        1.42,
      );
      part(
        "stone",
        k % 2 ? 0x235337 : 0x477138,
        x + 4 * cos(a),
        y + h + 2 * sin(a),
        z + 4 * sin(a),
        12,
        8,
        12,
        i,
        k,
      );
      part(
        "rod",
        0x38552a,
        x + 5 * cos(a),
        y + h - 5,
        z + 5 * sin(a),
        0.11,
        10,
        0.11,
        0.07,
      );
    }
  }
  for (let i = 0; i < 1750; i++) {
    const x = random() * 155 - 77,
      z = 35 - random() * 415,
      y = height(x, z),
      size = random() * 1.8 + 0.35;
    if (Math.abs(z - river(x)) < 13) continue;
    if (i % 7 === 0)
      part("stone", 0x626350, x, y, z, 2 * size, size, 2.6 * size, i, z);
    for (let k = 0; k < 6; k++) {
      const a = (k * PI) / 3 + i;
      part(
        "leaf",
        k % 2 ? 0x528831 : 0x39682f,
        x + size * 0.51 * sin(a),
        y + 0.49 * size,
        z + size * 0.51 * cos(a),
        size * 0.45,
        size * 1.68,
        size * 0.13,
        0.95,
        a,
      );
    }
    if (i % 9 === 0) part("tip", 0xfa6837, x, y + size, z, 0.53, 1.4, 0.53);
  }
  valley({ part, limb, route, height, hunt });
  const trees = Array.from({ length: 82 }, (_, i) => {
    const z = i < 6 ? -145 + random() * 5 : 15 - random() * 345,
      x = i < 6 ? (i - 3) * 14 : random() * 96 - 48;
    return {
      x,
      z: i < 6 ? river(x) + 16 : z,
      h: i < 6 ? 32 : 10 + random() * 9,
      a: 0,
      fall: false,
      bridge: i < 6,
    };
  });
  const fauna = [],
    prey = [],
    predators = [];
  function spawn(type, x, z, size, yaw, small = false) {
    const a = {
      type,
      p: new V(),
      origin: new V(x, 0, z),
      size,
      yaw,
      heading: yaw,
      age: random() * 6,
      small,
      skin: small ? null : skin(scene, species[type]),
    };
    fauna.push(a);
    (type === "rex" || type === "raptor" || type === "crocodile"
      ? predators
      : prey
    ).push(a);
    return a;
  }
  if (hunt) {
    for (let k = 0; k < 4; k++)
      spawn("rex", k % 2 ? 32 : -32, -36 - k * 85, 1.37, k % 2 ? -1.5 : 1.5);
  } else {
    for (let i = 0; i < 7; i++)
      spawn(
        "sauropod",
        -36 + (i % 3) * 32,
        -28 - 46 * i,
        1.14 + random() * 0.39,
        i % 2 ? -1.34 : 1.42,
      );
    for (let i = 0; i < 12; i++)
      spawn(
        "triceratops",
        -38 + random() * 76,
        -20 - i * 26,
        0.85 + random() * 0.39,
        i % 2 ? 1.62 : -1.62,
      );
    for (let i = 0; i < 210; i++)
      spawn(
        "hadrosaur",
        random() * 110 - 55,
        -39 - Math.floor(i / 70) * 112 - random() * 36,
        0.46 + random() * 0.38,
        i < 70 || i >= 140 ? 1.47 : -1.48,
        true,
      );
  }
  // Leave clearings around the initial herd encounters.
  for (let j = trees.length - 1; j >= 0; j--) {
    const b = trees[j];
    if (
      !b.bridge &&
      [prey[0], predators[0]].some(
        (d) =>
          d &&
          Math.abs(b.z - d.origin.z) < 18 &&
          Math.abs(b.x - d.origin.x) < 26,
      )
    )
      trees.splice(j, 1);
  }
  function draw(a, t) {
    const { type, p, yaw, size, phase } = a,
      [base, dark, pale, w, h, l] = species[type],
      sau = type === "sauropod",
      tri = type === "triceratops",
      croc = type === "crocodile",
      rex = type === "rex",
      rap = type === "raptor",
      biped = rex || rap || a.small;
    const stride = sin(phase),
      bob = -cos(phase * 2 - 0.61) * h * (biped ? 0.042 : 0.018),
      Y = (croc ? 0.46 : biped ? 1.05 : 0.88) * h + bob,
      tail =
        (sin(phase - 0.95) * 0.105 +
          sin(t * 0.76 + a.age) * 0.05 +
          a.turn * 0.21) *
        l;
    pose(p, yaw, size);
    let headY =
        Y +
        (sau ? 7.9 : tri ? -0.38 : croc ? 0 : rex ? 1.46 : 1) +
        0.25 * sin(t * 1.4 + a.age),
      headZ = l * (sau ? 1.18 : tri ? 0.72 : croc ? 0.83 : 0.8),
      headX = (sin(phase - 0.43) * 0.062 + a.turn * 0.17) * w;
    const dip = smooth(a.snap, 0, 0.42) * (1 - smooth(a.snap, 0.54, 0.94));
    if (rex && a.target) {
      const dx = a.target.p.x - p.x,
        dz = a.target.p.z - p.z;
      headX = T.MathUtils.lerp(
        headX,
        clamp((dx * cos(yaw) - dz * sin(yaw)) / size, -1.78, 1.78),
        dip,
      );
      headY = T.MathUtils.lerp(
        headY,
        Math.max(0.86, (a.target.p.y - p.y + 0.5) / size),
        dip,
      );
      headZ += dip * 0.77;
      // Only a closing jaw overlapping the moving chassis counts, never the root distance alone.
      const mouth = new V(headX, headY - 0.34, headZ + 1.04)
        .multiplyScalar(size)
        .applyAxisAngle(new V(0, 1, 0), yaw)
        .add(p);
      if (
        !a.connected &&
        a.snap <= 0.55 &&
        a.snap > 0.29 &&
        !a.target.home &&
        mouth.distanceTo(a.target.p) < 3.65
      ) {
        a.connected = true;
        a.target.stun = 1.15;
        a.target.safe = 3.5;
        hits++;
      }
    }
    const A = new V(headX, headY, headZ);
    if (a.small) {
      part("ball", base, 0, Y, 0, w, h, l);
      part("ball", pale, 0, Y - h * 0.17, 0.25, w * 0.91, h * 0.76, l * 0.88);
      limb("tip", base, new V(0, Y, -1), new V(tail, Y - 0.64, -5), 1.51);
      limb("rod", base, new V(0, Y, 1.2), A, 0.86);
      part("ball", dark, ...A, 0.91, 0.89, 1.77);
      part(
        "rod",
        0xbd7444,
        headX,
        headY + 0.45,
        headZ - 0.43,
        0.31,
        1.54,
        0.31,
        -1,
      );
      for (let side of [-1, 1]) {
        part(
          "ball",
          blackEye,
          headX + side * 0.42,
          headY + 0.08,
          headZ + 0.18,
          0.11,
          0.18,
          0.18,
        );
        limb(
          "tip",
          base,
          new V(side * 0.52, Y, l * 0.26),
          new V(side * 0.56, Y - 1.17, l * 0.44),
          0.42,
        );
      }
    } else {
      a.skin(p, yaw, size, [
        [tail, Y * 0.55, -l * (sau ? 1.72 : rex ? 1.85 : 1.43), 0.035, 0.03],
        [tail * 0.55, Y * 0.78, -l * 0.88, w * 0.14, h * 0.12],
        [0, Y, -l * 0.43, w * 0.33, h * 0.31],
        [0, Y, -l * 0.15, w * 0.5, h * 0.5],
        [0, Y, l * 0.16, w * 0.48, h * 0.47],
        [0, Y + 0.07, l * 0.39, w * 0.34, h * 0.36],
        [
          headX * 0.37,
          Y + (headY - Y) * 0.37,
          l * 0.52,
          w * (sau ? 0.16 : 0.29),
          h * 0.23,
        ],
        [
          headX * 0.8,
          headY - 0.18,
          headZ - 0.71,
          w * (sau ? 0.12 : 0.21),
          h * 0.17,
        ],
        [headX, headY, headZ, w * 0.11, h * 0.12],
      ]);
      const hw = croc ? 1.8 : tri ? 2.67 : rex ? 2.17 : sau ? 1.39 : 1.05,
        hh = hw * (croc ? 0.42 : 0.79),
        length = hw * (croc ? 2.28 : 1.51),
        bite =
          0.045 +
          0.035 * (1 + sin(t * 2.5)) +
          0.67 * smooth(a.snap, 0.35, 0.59) * (1 - smooth(a.snap, 0.76, 1));
      part("ball", base, ...A, hw, hh, length);
      part(
        "ball",
        base,
        headX,
        headY - 0.06,
        headZ + length * 0.38,
        hw * 0.76,
        hh * 0.58,
        length * 0.71,
      );
      // All mandible details rotate about the same joint behind the cheek.
      const jaw = (x, y, z) =>
        new V(
          headX + x,
          headY - 0.24 * hh + y * cos(bite) - z * sin(bite),
          headZ - length * 0.14 + y * sin(bite) + z * cos(bite),
        );
      part(
        "ball",
        pale,
        ...jaw(0, -hh * 0.14, length * 0.41),
        hw * 0.76,
        hh * 0.33,
        length * 0.96,
        bite,
      );
      if (rex) {
        part(
          "ball",
          0x672e2a,
          ...jaw(0, -0.02, length * 0.43),
          hw * 0.64,
          0.18,
          length * 0.81,
          bite,
        );
        for (const side of [-1, 1]) {
          part(
            "ball",
            dark,
            headX + side * hw * 0.38,
            headY + hh * 0.31,
            headZ + 0.38,
            0.56,
            0.38,
            1.42,
            0.17,
          );
          for (let k = 0; k < 9; k++)
            part(
              "tip",
              0xf3e6c4,
              ...jaw(
                side * hw * (0.31 - k * 0.009),
                0.06,
                length * (0.33 + k * 0.053),
              ),
              0.108,
              0.24,
              0.11,
              bite,
            );
        }
      }
      if (tri) {
        part(
          "ball",
          dark,
          headX,
          headY + 1.18,
          headZ - 0.89,
          4.23,
          3.42,
          0.71,
          -0.43,
        );
        part(
          "ball",
          base,
          headX,
          headY + 1.17,
          headZ - 0.72,
          3.92,
          3.08,
          0.81,
          -0.43,
        );
        part(
          "tip",
          0xf3deac,
          headX,
          headY + 0.61,
          headZ + 1.92,
          0.51,
          1.43,
          0.51,
          0.49,
        );
        for (let j = -5; j <= 5; j++)
          part(
            "tip",
            pale,
            headX + 2 * sin(j * 0.31),
            headY + 1.24 + 1.54 * cos(j * 0.31),
            headZ - 1,
            0.37,
            0.77,
            0.43,
            0,
            0,
            -j * 0.31,
          );
      }
      for (let s of [-1, 1]) {
        part(
          "ball",
          dark,
          headX + s * hw * 0.386,
          headY + hh * 0.16,
          headZ + length * 0.18,
          hw * 0.3,
          hh * 0.34,
          hw * 0.4,
        );
        part(
          "ball",
          0xf8bd44,
          headX + s * hw * 0.513,
          headY + hh * 0.17,
          headZ + length * 0.21,
          0.092,
          hh * 0.145,
          hh * 0.145,
        );
        part(
          "ball",
          blackEye,
          headX + s * hw * 0.537,
          headY + hh * 0.17,
          headZ + length * 0.21,
          0.062,
          hh * 0.12,
          0.048,
        );
        if (tri)
          limb(
            "tip",
            0xffe6b4,
            A.clone().add(new V(s * 0.81, 0.51, 0.37)),
            A.clone().add(new V(s * 1.18, 1.85, 2.69)),
            0.63,
          );
        if (croc || rex || rap)
          for (let k = 0; k < 10; k++)
            part(
              "tip",
              0xf1e7ba,
              headX + s * hw * (0.37 - 0.012 * k),
              headY - hh * 0.24,
              headZ + length * (0.21 + k * 0.048),
              hw * 0.061,
              hw * 0.15,
              hw * 0.059,
              PI,
            );
        part(
          "ball",
          dark,
          headX + s * hw * 0.216,
          headY + hh * 0.112,
          headZ + length * 0.625,
          0.12 * hw,
          0.068 * hh,
          0.12 * hw,
        );
        if (biped) {
          const elbow = new V(
              s * w * 0.46,
              Y - h * 0.18 + stride * s * 0.14,
              l * 0.374 + stride * s * 0.17,
            ),
            wrist = elbow.clone().add(new V(s * 0.07, h * 0.056, l * 0.139));
          limb(
            "rod",
            base,
            new V(s * w * 0.27, Y + 0.21, l * 0.27),
            elbow,
            w * 0.148,
          );
          part("ball", base, ...elbow, w * 0.16, w * 0.16, w * 0.16);
          limb("rod", base, elbow, wrist, w * 0.11);
          for (let n of [-1, 1])
            limb(
              "tip",
              dark,
              wrist.clone().add(new V(n * 0.066, 0, 0)),
              wrist.clone().add(new V(n * 0.13, -h * 0.11, 0.26)),
              w * 0.065,
            );
        }
      }
      for (let k = -6; k < 5; k++) {
        let zz = k * 0.064 * l;
        part(
          "tip",
          dark,
          0,
          Y + h * (0.52 - (zz * zz) / l / l),
          zz,
          w * 0.13,
          croc ? 0.38 : 0.31,
          w * 0.16,
          -0.35,
        );
      }
    }
    for (const s of [-1, 1])
      for (const front of biped ? [0] : [-1, 1]) {
        const {
          toe: foot,
          hip,
          knee,
          heel,
          lift,
        } = stepLeg(a, s, front, w, h, l, Y, height);
        const r = w * (biped ? 0.31 : 0.245);
        limb("rod", base, hip, knee, r);
        part("ball", base, ...knee, r, r, r);
        if (!a.small) {
          const thigh = hip.clone().lerp(knee, 0.39);
          part(
            "ball",
            base,
            ...thigh,
            r * 1.24,
            h * 0.69,
            r * 1.51,
            -Math.atan2(knee.z - hip.z, hip.y - knee.y),
          );
        }
        if (biped) {
          limb("rod", base, knee, heel, r * 0.73);
          part("ball", base, ...heel, r * 0.79, r * 0.8, r * 0.82);
          limb("rod", dark, heel, foot, r * 0.54);
        } else limb("rod", dark, knee, foot, r * 0.78);
        if (rex)
          for (let n = -1; n <= 1; n++) {
            const end = foot
              .clone()
              .add(
                new V(n * 0.42, -0.09 + lift * 0.23, 1.19 - Math.abs(n) * 0.23),
              );
            limb("rod", dark, foot, end, 0.3);
            limb(
              "tip",
              0x30261f,
              end,
              end.clone().add(new V(0.09 * n, -0.08, 0.34)),
              0.22,
            );
          }
        part(
          "ball",
          dark,
          foot.x,
          foot.y,
          foot.z + r * 0.23,
          r * 0.93,
          r * 0.67,
          r * 1.62,
        );
        if (!a.small && !rex)
          for (let k = -1; k <= 1; k++)
            part(
              "tip",
              pale,
              foot.x + k * r * 0.22,
              foot.y,
              foot.z + r * 0.85,
              r * 0.18,
              r * 0.58,
              r * 0.19,
              1.71,
            );
      }
    pose();
  }
  const blackEye = 0x131a17;
  let fallen, hits, waterline;
  function reset() {
    fallen = hits = 0;
    for (const c of cars) c.safe = 0;
    for (let b of trees) {
      b.fall = false;
      b.a = 0;
    }
    for (let a of fauna) {
      a.p.copy(a.origin);
      a.yaw = a.heading;
      a.feet = {};
      a.turn = 0;
      a.phase = a.age;
      a.cool = a.snap = a.scared = 0;
      a.target = null;
      a.watch = a.heading;
      a.velocity = 0;
      a.connected = false;
      a.flee = null;
    }
  }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  function tick(t, dt) {
    const wet = smooth(sin(t * 0.33 - 1), -0.5, 0.85);
    rain(dt, wet * 0.65, 0);
    scene.fog.density = 0.008 + 0.006 * wet;
    water.position.y = waterline = -0.91 + wet * 1.01;
    for (const c of cars) c.safe = Math.max(0, c.safe - dt);
    const claimed = new Set();
    for (const a of fauna) {
      let { p, type, origin } = a,
        rap = type === "raptor",
        rex = type === "rex",
        croc = type === "crocodile",
        speed = a.small ? 3.6 : 2.1,
        heading = a.heading;
      a.cool -= dt;
      a.snap = Math.max(0, a.snap - dt * 1.3);
      a.scared = Math.max(0, a.scared - dt);
      if (rex) {
        if (!a.snap) {
          if (
            a.target &&
            (a.target.home ||
              a.target.safe ||
              dist(origin, a.target.p) > 103 ||
              a.cool > 0)
          )
            a.target = null;
          if (!a.target && a.cool <= 0) {
            const candidates = cars.filter(
              (c) =>
                !c.home && !c.safe && !claimed.has(c) && dist(origin, c.p) < 62,
            );
            a.target =
              candidates.sort((b, c) => dist(p, b.p) - dist(p, c.p))[0] ?? null;
          }
        }
        if (a.target) {
          const c = a.target;
          claimed.add(c);
          const d = dist(p, c.p),
            lead = clamp((d - 9) / 24, 0.12, 0.85);
          heading = Math.atan2(c.p.x - p.x, c.p.z - p.z - c.speed * lead);
          const alignment = cos(heading - a.yaw);
          if (d < 13 && alignment > 0.89 && a.cool <= 0) {
            a.snap = 1;
            a.connected = false;
            a.cool = 3.45;
          }
          speed =
            clamp(c.speed + (d - 10) * 1.8, 0, 22) * clamp(alignment, 0, 1);
        } else {
          const dx = origin.x + 10 * sin(t * 0.36 + a.age) - p.x,
            dz = origin.z + 7 * cos(t * 0.36 + a.age) - p.z;
          heading = Math.atan2(dx, dz);
          speed = Math.min(6, Math.hypot(dx, dz));
        }
        a.velocity = T.MathUtils.damp(a.velocity, speed, 6, dt);
        speed = a.velocity;
        for (const tree of trees)
          if (!tree.fall && dist(p, tree) < 3.2) {
            tree.fall = true;
            fallen++;
          }
      } else {
        if (Math.abs(p.x) > 57 && Math.sign(sin(heading)) === Math.sign(p.x))
          a.heading = -a.heading;
        heading = a.heading + 0.2 * sin(t * 0.61 + a.age);
        if (a.scared > 0) {
          speed = 10;
          heading = a.flee ?? heading;
        }
        if (Math.abs(p.z - origin.z) > 19)
          heading = Math.atan2(sin(heading), Math.sign(origin.z - p.z) * 0.75);
        if (!a.small)
          for (const tree of trees)
            if (!tree.fall && dist(p, tree) < (type === "sauropod" ? 5 : 2.8)) {
              tree.fall = true;
              fallen++;
            }
      }
      if (Math.abs(p.x) > 59) heading = Math.atan2(-p.x, origin.z - p.z);
      const turn = clamp(
        Math.atan2(sin(heading - a.yaw), cos(heading - a.yaw)),
        -dt * (rex ? 2.65 : 1.72),
        dt * (rex ? 2.65 : 1.72),
      );
      a.turn = T.MathUtils.damp(a.turn, dt ? turn / dt : 0, 4, dt);
      a.yaw += turn;
      a.watch += (a.yaw - a.watch) * (1 - Math.exp(-dt * 2.1));
      const h = species[type][4];
      a.stride = h * (rex ? 1.87 : a.small ? 1.57 : 1.06);
      a.phase +=
        (2 * PI * ((speed * dt) / a.size + Math.abs(turn) * h * 0.46)) /
        a.stride;
      p.x += sin(a.yaw) * speed * dt;
      p.z += cos(a.yaw) * speed * dt;
      // Local separation keeps smaller grazers from crossing through larger animals.
      if (a.small || rap) {
        for (const other of prey) {
          if (a === other) continue;
          const dx = p.x - other.p.x,
            dz = p.z - other.p.z,
            r = other.small ? 1.6 : 4.4,
            d2 = dx * dx + dz * dz;
          if (d2 < r * r && d2 > 0.0001) {
            const factor = dt * 4 * (r / Math.sqrt(d2) - 1);
            p.x += dx * factor;
            p.z += dz * factor;
          }
        }
      }
      p.y = height(p.x, p.z);
      if (croc) p.y = Math.max(p.y, waterline - 0.75);
      part(
        "ball",
        0x283827,
        p.x,
        p.y + 0.08,
        p.z,
        a.size * species[type][3],
        0.13,
        a.size * species[type][5],
        0,
        a.yaw,
      );
      draw(a, t);
    }
    for (const b of trees) {
      if (b.fall) b.a = Math.min(PI / 2, b.a + dt * (0.57 + 1.8 * b.a));
      const a = new V(b.x, height(b.x, b.z), b.z),
        tip = a
          .clone()
          .add(
            new V(
              b.bridge ? 0 : sin(b.a) * b.h,
              cos(b.a) * b.h,
              b.bridge ? -sin(b.a) * b.h : 0,
            ),
          );

      limb("rod", 0x54412b, a, tip, b.bridge ? 2.7 : 1.18);
      for (let k = 0; k < 6; k++) {
        const angle = (k * PI) / 3;
        part(
          "leaf",
          k % 2 ? 0x428134 : 0x32602c,
          tip.x + 2.2 * sin(angle),
          tip.y + 0.5,
          tip.z + 2.2 * cos(angle),
          2,
          0.52,
          6.41,
          0.14,
          angle,
        );
      }
    }
    if (hunt)
      return `${predators.filter((a) => a.target).length} CHASING · ${hits} BITES`;
    return `${wet > 0.58 ? "MONSOON" : "LOW WATER"} · ${fallen} TREES DOWN · ${"229 MIGRATING"}`;
  }
  function deck(x, z) {
    let h = Math.max(height(x, z), waterline);
    for (const b of trees)
      if (
        b.bridge &&
        b.a > 1.52 &&
        Math.abs(x - b.x) < 1.7 &&
        z < b.z &&
        z > b.z - b.h
      )
        h = Math.max(h, 1.52);
    return h;
  }
  return {
    title: hunt ? "PANDORA / HUNTING GROUNDS" : "PANDORA / MIGRATION",
    reset,
    height: deck,
    tick,
    fauna,
    drive(c) {
      let x = route(c.lane, c.s + 8),
        speed = muddy(c.p.x, c.p.z) ? 10 : 16;
      const bridge = trees.find(
        (b) =>
          b.bridge &&
          b.a > 1.52 &&
          Math.abs(b.x - x) < 11 &&
          c.p.z < b.z + 16 &&
          c.p.z > b.z - b.h,
      );
      if (bridge) {
        x = bridge.x;
        speed = 17;
      } else if (height(c.p.x, c.p.z) < waterline) speed = 6;
      for (const b of trees)
        if (
          !b.bridge &&
          b.a > 1.32 &&
          c.p.z > b.z &&
          c.p.z < b.z + 12 &&
          x > b.x - 1 &&
          x < b.x + b.h + 1
        )
          x = b.x - 3;
      for (const a of prey)
        if (
          !a.small &&
          a.p.z < c.p.z &&
          a.p.z > c.p.z - 13 &&
          Math.abs(a.p.x - x) < 6
        ) {
          x += c.p.x > a.p.x ? 8 : -8;
          speed = 9;
        }
      // Keep each racer in the open gorge while passing the rock fins.
      for (const s of hunt ? [55, 119, 214, 284] : [74, 134, 235, 278])
        if (Math.abs(c.s - s) < 23) {
          const middle = route(0, s);
          x =
            c.lane === 0
              ? middle
              : middle + Math.sign(c.lane) * Math.max(18, Math.abs(x - middle));
        }
      return { x, speed };
    },
    focus(i) {
      const a = (hunt ? predators : prey)[i % (hunt ? predators.length : 19)],
        s = a.type === "sauropod" ? 34 : a.type === "raptor" ? 10 : 20;
      const target = a.p.clone().add(new V(0, s * 0.22, 0)),
        offset = new V(
          s * (hunt ? 0.92 : -0.92),
          s * 0.23,
          s * 0.51,
        ).applyAxisAngle(new V(0, 1, 0), a.watch);
      offset.x = clamp(target.x + offset.x, -51, 51) - target.x;
      offset.y += Math.max(0, s - offset.length()) * 0.8;
      return [target, offset];
    },
  };
}
