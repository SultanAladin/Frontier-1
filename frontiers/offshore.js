import * as T from "three";
import { V, sin, cos, PI, sm, water } from "./nature.js";
const steel = 0x475963,
  orange = 0xcf501c,
  gold = 0xffb629,
  white = 0xdcd7c4,
  black = 0x1a2930;
const at = (x, y, z) => new V(x, y, z - 540);
function platform({ box, part, glow, limb, ribbon }) {
  const beam = (a, b, r = 1, c = gold) => limb("rod", c, a, b, r);
  // One jacket, with a continuous production deck and an open central moon pool.
  for (const d of [-1, 1]) {
    for (const x of [30, 77])
      for (let j = -3; j <= 3; j++) {
        const z = j * 48;
        part("rod", gold, x * d, -8, z - 540, 8, 66, 8);
        for (const h of [-16, 1, 18])
          part("rod", black, x * d, h, z - 540, 8.6, 2, 8.6);
        if (j < 3)
          for (const sign of [-1, 1])
            beam(
              at(d * x, -22, z + 24 + sign * 24),
              at(d * x, 21, z + 24 - sign * 24),
              1.65,
            );
        beam(at(d * 30, -22, z), at(d * 77, 21, z), 2);
        beam(at(d * 77, -22, z), at(d * 30, 21, z), 2);
      }
    box(steel, 53 * d, 22, -540, 64, 4, 316);
    box(orange, 53 * d, 24, -540, 64, 0.42, 316);
    for (let j = -19; j <= 19; j++) {
      const z = j * 8;
      box(black, 53 * d, 19, z - 540, 65, 2, 1.2);
      for (const x of [22, 84]) {
        box(gold, x * d, 25.6, z - 540, 0.26, 3, 0.26);
        box(gold, x * d, 27, z - 540, 0.28, 0.28, 8.2);
      }
      if (j % 3 === 0) glow(0xffd682, 83 * d, 20, z - 540, 3, 1.2, 1.2);
    }
    for (let k = 0; k < 5; k++)
      part(
        "rod",
        k % 2 ? white : orange,
        d * (25 + k * 2),
        26,
        -540,
        1.6,
        309,
        1.6,
        PI / 2,
      );
    for (const z of [-121, 120]) {
      box(white, 58 * d, 35, z - 540, 43, 22, 46);
      box(orange, 58 * d, 45, z - 540, 45, 3, 48);
      for (let h = 0; h < 3; h++)
        for (let n = -4; n <= 4; n++)
          for (const f of [-1, 1])
            box(
              h === 2 ? 0x234050 : black,
              d * 58 + n * 4.4,
              29 + h * 6,
              z - 540 + f * 23.1,
              3.8,
              2.6,
              0.38,
            );
      for (let j = 0; j < 4; j++)
        box(steel, 58 * d + 9 * j - 14, 49, z - 540, 7, 5, 17);
    }
  }
  for (const z of [-142, -84, 84, 142]) box(steel, 0, 22, -540 + z, 44, 4, 14);
  for (let j = -2; j <= 2; j++) {
    part("rod", white, 65, 37, -540 + j * 32, 22, 26, 22);
    for (const h of [29, 43, 50])
      part("rod", orange, 65, h, -540 + j * 32, 22.5, 1, 22.5);
  }
  // Tapered derrick, crossed lattice faces, crown and travelling block.
  for (let j = 0; j < 12; j++) {
    const r = 19 - j * 1.16,
      h = 24 + j * 9;
    for (let k = 0; k < 4; k++) {
      const corner = (i, y, w) =>
        at(
          5 + Math.sign(cos((i * PI) / 2 + 0.7)) * w,
          y,
          -24 + Math.sign(sin((i * PI) / 2 + 0.7)) * w,
        );
      const a = corner(k, h, r),
        b = corner(k + 1, h, r),
        c = corner(k, h + 9, r - 1.16),
        d = corner(k + 1, h + 9, r - 1.16);
      beam(a, c, 1.8, orange);
      beam(a, b, 0.89, white);
      beam(a, d, 0.68, steel);
      beam(b, c, 0.68, steel);
      if (!j) beam(a, corner(k, 19, r), 2, steel);
    }
  }
  box(orange, 5, 133, -564, 16, 4, 16);
  glow(0xff3921, 5, 136, -564, 2, 2, 2);
  for (const x of [3, 7]) part("rod", black, x, 87, -564, 0.58, 89, 0.58);
  box(gold, 5, 42, -564, 9, 13, 7);
  for (const d of [-1, 1]) {
    const base = at(71 * d, 53, 139 * d);
    part("rod", gold, base.x, 50, base.z, 9, 12, 9);
    const end = base.clone().add(new V(51 * d, 31, 13));
    for (const h of [0, 5])
      beam(
        base.clone().add(new V(0, h, 0)),
        end.clone().add(new V(0, h, 0)),
        1.5,
      );
    for (let j = 0; j < 14; j++)
      beam(
        base
          .clone()
          .lerp(end, j / 14)
          .add(new V(0, (j % 2) * 5, 0)),
        base
          .clone()
          .lerp(end, (j + 1) / 14)
          .add(new V(0, ((j + 1) % 2) * 5, 0)),
        0.8,
      );
    beam(end, end.clone().add(new V(0, -45, 0)), 0.29, black);
    box(orange, end.x, end.y - 46, end.z, 4, 4, 4);
  }
  ribbon(0, 210, 870, deck, 12, steel, true);
}
const deck = (s) => 0.45 + 12 * (1 - sm(Math.abs(s - 540), 165, 330));
function animal(scene) {
  const skin = new T.MeshStandardMaterial({
    color: 0xa74435,
    roughness: 0.39,
    side: T.DoubleSide,
  });
  skin.onBeforeCompile = (s) => {
    s.vertexShader =
      "varying vec3 hideP;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
 hideP=position;`,
      );
    s.fragmentShader =
      "varying vec3 hideP;\n" +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
 vec3 q=hideP+1.1*sin(hideP.yzx*.46+sin(hideP.zxy*.7));float m=sin(q.y*1.3+sin(q.z*1.1)+cos(q.x*1.6))+sin(q.z*.63+q.x*.8);diffuseColor.rgb*=.86+.18*m+.11*sin(q.x*14.+sin(q.y*12.)+q.z*11.);diffuseColor.rgb+=vec3(.21,.088,.032)*smoothstep(1.42,1.9,m);`,
      );
  };
  const head = new T.Group();
  scene.add(head);
  // Continuous mantle, neck and flared arm crown, leaning back away from the jacket.
  const profile = [
    [-13, 1, 0],
    [-10, 19, 0],
    [-5, 25, 0],
    [2, 24, 0],
    [10, 21, 1],
    [16, 22, 0],
    [22, 20, -2],
    [26, 17, -5],
    [33, 19, -9],
    [44, 21, -14],
    [55, 17, -18],
    [62, 10, -20],
    [65, 0.1, -21],
  ];
  const line = new T.CatmullRomCurve3(profile.map((a) => new V(...a))),
    g = new T.PlaneGeometry(1, 1, 64, 72),
    p = g.attributes.position;
  for (let i = 0; i <= 72; i++) {
    const { x: h, y: r, z } = line.getPoint(i / 72);
    for (let j = 0; j <= 64; j++) {
      const a = (j * PI) / 32,
        w = r * (1 + 0.017 * sin(9 * a + h * 0.27));
      p.setXYZ(i * 65 + j, w * cos(a), h, z + w * sin(a) * 0.93);
    }
  }
  g.computeVertexNormals();
  head.add(new T.Mesh(g, skin));
  function bulb(mat, x, y, z, w, h, l) {
    const o = new T.Mesh(
      new T.SphereGeometry(1, 36, 22),
      typeof mat === "number"
        ? new T.MeshStandardMaterial({ color: mat })
        : mat,
    );
    o.position.set(x, y, z);
    o.scale.set(w, h, l);
    head.add(o);
    return o;
  }
  for (const d of [-1, 1]) {
    bulb(skin, d * 15, 16, 12, 9, 8, 8);
    bulb(0x351719, d * 16, 16, 16, 6.9, 5.7, 5.8);
    bulb(0xd29b49, d * 16.6, 16, 17, 6.3, 5, 5.4);
    bulb(0x160d12, d * 17.1, 16, 21.6, 5.1, 1.15, 1.1).rotation.y = d * 0.18;
    bulb(skin, d * 16, 20.2, 16, 8.2, 3, 6).rotation.z = d * 0.23;
    bulb(skin, d * 16, 11.7, 16, 7.3, 2.2, 5.5);
  }
  head.rotation.y = -0.78;
  const cups = new T.InstancedMesh(
    new T.TorusGeometry(1, 0.27, 7, 14),
    new T.MeshStandardMaterial({ color: 0xf1af82 }),
    8 * 2 * 32,
  );
  scene.add(cups);
  cups.frustumCulled = false;
  const obj = new T.Object3D(),
    axis = new V(0, 0, 1);
  const arms = Array.from({ length: 8 }, () => {
    const mesh = new T.Mesh(new T.PlaneGeometry(1, 1, 18, 72), skin);
    scene.add(mesh);
    return mesh.geometry;
  });
  function arm(i, nodes) {
    const geo = arms[i],
      pos = geo.attributes.position,
      curve = new T.CatmullRomCurve3(nodes),
      points = curve.getSpacedPoints(72),
      normal = new V(0, -1, 0.35),
      side = new V(),
      dir = new V(),
      radial = new V();
    for (let j = 0; j <= 72; j++) {
      const v = points[j],
        u = j / 72,
        r = 0.32 + 8.6 * (1 - u) ** 1.13;
      dir
        .subVectors(points[Math.min(72, j + 1)], points[Math.max(j - 1, 0)])
        .normalize();
      side.crossVectors(dir, normal).normalize();
      normal.crossVectors(side, dir).normalize();
      for (let k = 0; k <= 18; k++) {
        const a = (k * PI) / 9;
        radial
          .copy(normal)
          .multiplyScalar(cos(a))
          .addScaledVector(side, sin(a));
        pos.setXYZ(
          j * 19 + k,
          v.x + r * radial.x,
          v.y + r * radial.y,
          v.z + r * radial.z,
        );
      }
      if (j >= 6 && j <= 68 && j % 2 === 0)
        for (const d of [-1, 1]) {
          radial
            .copy(normal)
            .multiplyScalar(0.91)
            .addScaledVector(side, d * 0.414);
          obj.position.copy(v).addScaledVector(radial, r);
          obj.quaternion.setFromUnitVectors(axis, radial);
          obj.scale.setScalar(r * 0.238);
          obj.updateMatrix();
          cups.setMatrixAt(i * 64 + j - 6 + (d + 1) / 2, obj.matrix);
        }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }
  return { head, arm, cups };
}
export function kraken(e) {
  const { scene, watch, box, pose, nearest, hit } = e,
    waves = water(scene, 0x104455, 0.97, 0, 3000);
  platform(e);
  const { head, arm, cups } = animal(scene),
    p = head.position,
    tips = Array.from({ length: 8 }, () => at(-85, 0, 0)),
    damage = [0, 0],
    holds = new Map();
  let grabs = 0;
  watch(p);
  watch(tips[4]);
  watch(tips[6]);
  watch(tips[7]);
  return {
    terrain: () => -40,
    height: (x, s, l) =>
      l === 0
        ? deck(s)
        : l < 0
          ? -7 * (1 - sm(Math.abs(s - 540), 155, 307))
          : 0.32,
    focus(camera, index) {
      const n = index % 4;
      if (n === 0) {
        camera.position.copy(at(-299, 110, 174));
        camera.lookAt(at(-50, 44, 0));
      } else if (n === 1) {
        camera.position.copy(p).add(new V(-87, 33, 64));
        camera.lookAt(p.x, p.y + 20, p.z);
      } else if (n === 2) {
        camera.position.copy(at(-194, 79, 116));
        camera.lookAt(at(-80, 17, 55));
      } else return false;
      return true;
    },
    reset() {
      grabs = 0;
      damage.fill(0);
      holds.clear();
      tips.forEach((v, i) => v.copy(at(-38, 5, (i % 2 ? 1 : -1) * 58)));
    },
    tick(t, dt) {
      waves(t);
      p.copy(
        at(-115 + 3 * sin(0.47 * t), 4 + 4 * sin(t * 0.64), 5 * sin(0.37 * t)),
      );
      head.rotation.z = 0.074 * sin(t * 0.71);
      head.rotation.x = 0.095 * sin(t * 0.57);
      for (let i = 0; i < 8; i++) {
        const d = i % 2 ? 1 : -1,
          k = i >> 1,
          a = (i * PI) / 4,
          base = p.clone().add(new V(14 * cos(a), -3, 14 * sin(a))),
          tip = tips[i],
          phase = t * 0.81 + i;
        const nodes = [
          base,
          at(-112 + 19 * cos(a), -5 + 5 * sin(phase), d * (18 + k * 6)),
        ];
        if (k === 0) {
          nodes.push(at(-98, 8, d * 65), at(-87, 2, d * 95));
          for (let j = 0; j < 19; j++) {
            const angle = PI + j * 0.51;
            nodes.push(
              at(
                -77 + (10 - j * 0.24) * cos(angle),
                -3 + j * 1.29,
                d * (96 + sin(angle) * (10 - j * 0.24)),
              ),
            );
          }
          tip.copy(nodes.at(-1));
        } else if (k === 1) {
          const h = damage[i % 2],
            pull = sm(t, d > 0 ? 23 : 34, d > 0 ? 29 : 40);
          if (!h && pull) e.event("capsize");
          damage[i % 2] = pull;
          const hinge = at(-85, 23, d * 52);
          pose(hinge, 0, 1, 0, pull * 1.38);
          box(steel, -14, 0, 0, 28, 2, 24);
          box(gold, -14, 1.2, 0, 28, 0.5, 24);
          for (let j = -2; j <= 2; j++) box(orange, -17, 4, j * 4, 15, 5, 3.8);
          pose();
          const edge = hinge
            .clone()
            .add(new V(-27 * cos(pull * 1.38), -27 * sin(pull * 1.38), 0));
          nodes.push(
            at(-143, 8 + 5 * sin(phase), d * 44),
            edge.clone().add(new V(-11, 5, 0)),
          );
          for (let j = 0; j <= 12; j++) {
            const b = PI - j * 0.39;
            nodes.push(
              edge.clone().add(new V(7 * cos(b), 8 * sin(b), j * 0.7)),
            );
          }
          tip.copy(nodes.at(-1));
        } else {
          const z = d * (k === 2 ? 33 : 110),
            goal = at(-12, 5, z),
            c = nearest(goal, 42),
            held = holds.get(i);
          if (held && !held.stun) holds.delete(i);
          const target = holds.get(i) || c;
          const dest = target
            ? target.p
            : at(
                -9 + 18 * cos(phase),
                15 + 12 * sin(phase),
                z + 16 * sin(phase * 0.72),
              );
          tip.lerp(dest, 1 - Math.exp(-dt * (target ? 10 : 2)));
          nodes.push(
            at(-97, 36 + 7 * sin(phase), z * 0.67 + 9 * cos(phase)),
            at(-61, 56 + 6 * cos(phase), z + 13 * sin(phase - 0.7)),
            at(-23, 39 + 7 * sin(phase), z + 9 * sin(phase - 1.4)),
            tip.clone().add(new V(5 * cos(phase), 9, 5 * sin(phase))),
            tip,
          );
          if (c && tip.distanceTo(c.p) < 3 && hit(c, 1.55, "snatch")) {
            holds.set(i, c);
            grabs++;
          }
        }
        arm(i, nodes);
      }
      cups.instanceMatrix.needsUpdate = true;
      return `NORTHSTAR · ${damage.filter((x) => x === 1).length}/2 LOADING BAYS DOWN · ${grabs} GRABS`;
    },
    drive(c) {
      if (c.stun) {
        c.rise = 11 * sin((PI * c.stun) / 1.55);
        c.tilt = 0.7 * sin((PI * c.stun) / 1.55);
      }
    },
  };
}
