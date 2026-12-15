import * as T from "three";
import {
  V,
  point,
  cos,
  sin,
  PI,
  random,
  abs,
  sm,
  forest,
  curve,
  dust,
} from "./nature.js";
import { steer, restore, animal } from "./predators.js";
const lime = 0xbbf875,
  violet = 0x722f75,
  green = 0x295c43;
export function nursery(e) {
  const { path, part, ball, glow, pose, limb, nearest, hit, watch } = e;
  const terrain = (x, s) =>
    2.1 * sin(s * 0.061 + x * 0.051) +
    1.36 * cos(0.093 * x - 0.043 * s) +
    sm(abs(x - e.center(s)), 48, 100) * 14;
  forest(e, terrain, "alien", 460);
  const pollen = dust(e.scene, 12500, 0xffb7e3, 0.14),
    plants = [],
    seeds = [];
  for (let i = 0; i < 1800; i++) {
    const s = random() * 1120,
      x = e.center(s) + random() * 131 - 65,
      y = terrain(x, s);
    for (let k = 0; k < 5; k++) {
      const a = k * 1.256 + i;
      part(
        "leaf",
        i % 2 ? 0x469586 : 0xa44280,
        x + 0.87 * sin(a),
        y + 1,
        -s + 0.87 * cos(a),
        1.26,
        3.9,
        0.29,
        0.77,
        a,
      );
    }
    glow(i % 2 ? 0xffcb72 : lime, x, y + 2, -s, 0.23, 0.24, 0.28);
  }
  for (const [i, s] of e.stations.entries())
    for (let j = -2; j <= 2; j++) {
      const S = s + 12 * sin(i + j),
        x = path(j, S),
        p = point(x, terrain(x, S), S),
        type = (i + j + 2) % 6;
      const b = { p, type, i, j };
      plants.push(b);
      if (j === 0) watch(p, 14);
      for (let n = 0; n < 6; n++) {
        const a = n * 1.047;
        part(
          "leaf",
          green,
          x + 3 * sin(a),
          p.y + 0.31,
          -S + 3 * cos(a),
          3,
          1,
          9,
          0,
          a,
        );
      }
      if (type === 1) {
        for (let k = 0; k < 16; k++) {
          const a = (k * PI) / 8;
          part(
            "ball",
            k % 2 ? 0xa64465 : violet,
            x + 3.32 * sin(a),
            p.y + 1.3,
            -S + 3.32 * cos(a),
            1.44,
            5.6,
            1.36,
            0.29,
            a,
          );
          ball(
            0xf07968,
            x + 4 * sin(a),
            p.y + 3.77,
            -S + 4 * cos(a),
            1.93,
            1,
            1.93,
          );
        }
      }
    }
  let catches;
  return {
    terrain,
    reset() {
      catches = 0;
      seeds.length = 0;
      for (const b of plants) b.age = b.fold = b.cool = 0;
    },
    tick(t, dt) {
      pollen((p, i) =>
        p.setXYZ(
          i,
          65 * sin(i * 2.8 + t * 0.021),
          9 + 8 * sin(t * 0.41 + i),
          -i * 0.091,
        ),
      );
      for (const b of plants) {
        const { p, type } = b,
          c = nearest(p, type === 2 ? 14 : 8);
        b.cool -= dt;
        b.age = Math.max(0, b.age - dt);
        if (c && b.cool <= 0) {
          b.cool = 5;
          if (type === 4) e.event("seed burst");
          b.age = 2.7;
          e.event("signal");
          for (const q of plants)
            if (q.i === b.i) q.age = Math.max(1.65, q.age);
          if (type === 4)
            for (let k = 0; k < 108; k++) {
              seeds.push({
                p: p.clone().add(new V(0, 5, 0)),
                v: new V(14 * sin(k), 7 + random() * 13, 15 * cos(k)),
                age: 0,
              });
            }
        }
        b.fold += ((b.age > 0 ? 1 : 0) - b.fold) * (1 - Math.exp(-dt * 5));
        const f = b.fold;
        pose(p);
        if (type === 0 || type === 5) {
          for (let s of [-1, 1]) {
            const a = 1.49 * f;
            ball(
              type === 0 ? 0x69a142 : 0xffb6ae,
              s * 3 * cos(a),
              0.52 + 3 * sin(a),
              0,
              6.39,
              0.84,
              9,
              0,
              0,
              s * a,
            );
            ball(
              0xdf4964,
              s * 3 * cos(a),
              0.95 + 3 * sin(a),
              0,
              5.81,
              0.41,
              8.24,
              0,
              0,
              s * a,
            );
            for (let k = -6; k <= 6; k++) {
              const r = 3 + 3 * cos(k * 0.22);
              part(
                "tip",
                0xfde398,
                s * r * cos(a),
                1.37 + r * sin(a),
                4 * sin(k * 0.22),
                0.31,
                2.22,
                0.32,
                0,
                0,
                s * a,
              );
            }
            if (type === 5)
              for (let j = -3; j <= 3; j++)
                part(
                  "leaf",
                  0xedaade,
                  s * 5 * cos(a),
                  0.75 + 4 * sin(a),
                  j * 1.29,
                  6,
                  0.78,
                  2.43,
                  0,
                  j * 0.31,
                  s * a,
                );
          }
        }
        if (type === 2 || type === 3)
          for (let k = 0; k < 7; k++) {
            const a = (k * PI) / 3.5,
              tip =
                type === 2 && c
                  ? c.p.clone().sub(p)
                  : new V(
                      6 * sin(a) * (1 - f),
                      7 * f + 3 + sin(t + k),
                      6 * cos(a) * (1 - f),
                    );
            const root = new V(0, 0, 0);
            curve(
              e,
              "rod",
              green,
              [root, new V(sin(a) * 4, 5 + 2 * f, cos(a) * 4), tip],
              0.38,
              0.14,
              6,
              (q, u) => {
                if (type === 3)
                  part(
                    "leaf",
                    0x4ac391,
                    ...q,
                    3 * (1 - f) + 0.3,
                    0.22,
                    1.6,
                    0.1,
                    a,
                  );
              },
            );
            ball(0xff7162, ...tip, 0.75, 0.75, 0.75);
          }
        if (type === 4) {
          part("rod", green, 0, 2, 0, 0.74, 5, 0.74);
          for (let k = 0; k < 6; k++)
            ball(
              0xff8f35,
              sin(k * 1.047) * (1 + 2 * f),
              5 - f,
              cos(k * 1.047) * (1 + 2 * f),
              1.84,
              4,
              2,
              1.4 * f,
              k * 1.047,
            );
        }
        pose();
        if (
          c &&
          f > 0.52 &&
          type !== 3 &&
          type !== 4 &&
          c.p.distanceTo(p) < (type === 2 ? 10 : 4.55)
        ) {
          if (hit(c, type === 1 ? 2 : 1.1, "trap")) catches++;
          if (type === 1) c.rise = -0.8;
          if (type === 2) c.drag = 0.32;
        }
      }
      for (let j = seeds.length - 1; j >= 0; j--) {
        const a = seeds[j];
        a.age += dt;
        a.v.y -= 24 * dt;
        a.p.addScaledVector(a.v, dt);
        const h = terrain(a.p.x, -a.p.z);
        if (a.p.y < h) {
          a.p.y = h;
          a.v.y = abs(a.v.y) * 0.68;
        }
        ball(0xffb329, ...a.p, 0.63, 0.63, 0.63);
        const c = nearest(a.p, 2);
        if (c) c.drag = 0.41;
        if (a.age > 4) seeds.splice(j, 1);
      }
      return `${catches} CAPTURES · ${seeds.length} SEEDS`;
    },
    risk(l, s) {
      return plants.some((b) => b.j === l && abs(-b.p.z - s) < 28 && b.age)
        ? 0.9
        : 0;
    },
  };
}
// A curved, cupped blade shared by the petals and the foliage.
function conservatory(e, terrain) {
  const g = new T.PlaneGeometry(1, 1, 10, 16),
    p = g.attributes.position,
    colors = [];
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2,
      v = p.getY(i) + 0.5;
    p.setXYZ(
      i,
      u * (0.05 + 0.31 * sin(PI * v ** 1.45) ** 0.61),
      0.22 * u * u * sin(PI * v) + 0.38 * v * v + 0.04 * sin(u * 6) * v,
      v,
    );
    colors.push(0.52 + 0.48 * v, 0.32 + 0.68 * v, 0.28 + 0.72 * v);
  }
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  const blades = new T.InstancedMesh(
      g,
      new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }),
      9000,
    ),
    obj = new T.Object3D();
  blades.count = 0;
  function blade(q, a, h, r, c) {
    obj.position.copy(q);
    obj.rotation.set(h, a, 0, "YXZ");
    obj.scale.setScalar(r);
    obj.updateMatrix();
    blades.setMatrixAt(blades.count, obj.matrix);
    blades.setColorAt(blades.count++, new T.Color(c));
  }
  const flowers = [];
  for (let i = 0; i < 330; i++) {
    const s = random() * 1100,
      side = random() < 0.5 ? 1 : -1,
      x = e.center(s) + side * (i % 3 ? 49 + random() * 29 : 9 + random() * 23),
      y = terrain(x, s),
      r = 4 + random() * 6,
      h = i % 3 ? 6 + r * 1.5 + random() * 10 : 4 + r * 0.56 + random() * 4;
    const base = point(x, y - 0.6, s),
      mid = point(x + 3 * side, y + h * 0.56, s + 2),
      top = point(x - side * 3, y + h, s);
    curve(e, "rod", 0x468535, [base, mid, top], 0.97, 0.51, 8);
    flowers.push(top);
    const palette = [
      [0xff5783, 0xffbba3],
      [0x9858ee, 0xf1adff],
      [0xff9221, 0xffea67],
      [0xe8edff, 0xffb8ca],
    ][i % 4];
    for (let k = 0; k < 5; k++)
      blade(
        mid.clone().lerp(base, k * 0.18),
        k * 2.4 + i,
        0.33 * sin(k + i),
        r * 0.94,
        0x56ab41,
      );
    for (let k = 0; k < 16; k++)
      blade(
        top,
        i + (k * PI) / 4 + (k > 7 ? 0.38 : 0),
        k > 7 ? -0.46 : 0.16 + 0.13 * cos(k),
        r * (k > 7 ? 0.73 : 1),
        palette[+(k > 7)],
      );
    e.ball(0xffad1e, ...top, r * 0.61, r * 0.41, r * 0.61);
    for (let k = 0; k < 13; k++)
      e.ball(
        0xffdb51,
        top.x + r * 0.23 * sin(k * 2.4),
        top.y + r * 0.17,
        top.z + r * 0.23 * cos(k * 2.4),
        0.54,
        0.65,
        0.54,
      );
  }
  e.scene.add(blades);
  return flowers;
}
export function aviary(e) {
  const {
      scene,
      box,
      part,
      pose,
      limb,
      ball,
      glow,
      path,
      watch,
      hit,
      nearest,
    } = e,
    terrain = (x, s) => 0.74 * sin(0.12 * x + 0.05 * s);
  const flowers = conservatory(e, terrain);
  watch(flowers.find((q) => q.y > 19) || flowers[0], 17);
  const glass = new T.MeshPhysicalMaterial({
      color: 0x87cece,
      transparent: true,
      opacity: 0.15,
      roughness: 0.12,
      side: T.DoubleSide,
      depthWrite: false,
    }),
    panes = [],
    bugs = [],
    lights = [],
    falls = dust(scene, 10800, 0xcdfbff, 0.23);
  for (let i = 0; i < 6; i++) {
    const s = 85 + 180 * i,
      x = e.center(s),
      dome = new T.Mesh(
        new T.SphereGeometry(94, 32, 14, 0, 2 * PI, 0, PI / 2),
        glass,
      );
    dome.scale.y = 0.68;
    dome.position.set(x, 0, -s);
    scene.add(dome);
    for (let n = 0; n < 24; n++) {
      const a = (n * PI) / 12;
      let prev = point(x, 64, s);
      for (let k = 1; k <= 12; k++) {
        const theta = (k * PI) / 24,
          q = new V(
            x + 94 * sin(a) * sin(theta),
            64 * cos(theta),
            -s + 94 * cos(a) * sin(theta),
          );
        limb("rod", 0x354e4c, prev, q, 0.44);
        prev = q;
      }
    }
    for (let side of [-1, 1]) {
      const X = x + side * 57;
      for (let k = 0; k < 10; k++)
        e.rock(0x4e6156, X + side * k, 10, -s + 7 * sin(k), 12, 33, 15, k, i);
      const lamp = point(X - side * 14, 13, s + 32);
      lights.push(lamp);
      part("rod", green, lamp.x, 6, lamp.z, 0.55, 14, 0.55);
      glow(0xffeb89, ...lamp, 2.75, 2.75, 2.75);
    }
    for (let j = -2; j <= 2; j++) {
      const X = path(j, s - 5),
        mesh = new T.Mesh(new T.BoxGeometry(11, 14, 0.14), glass);
      mesh.position.set(X, 7, -s + 5);
      scene.add(mesh);
      panes.push(mesh);
      for (let side of [-1, 1])
        box(green, X + side * 5.64, 7, -s + 5, 0.22, 14, 0.35);
      const b = animal(
        point(X + random() * 8 - 4, 3, s + random() * 35 - 5),
        ["dragonfly", "mantis", "butterfly", "beetle", "moth"][(i + j + 2) % 5],
        1.24,
      );
      if (b.type === "butterfly")
        b.blooms = flowers
          .slice()
          .sort((a, c) => a.distanceTo(b.origin) - c.distanceTo(b.origin))
          .slice(0, 4);
      bugs.push(b);
      if (!i) watch(b.p, 11);
    }
  }
  for (let j = 0; j < 1820; j++) {
    const x = 128 * random() - 64,
      s = random() * 1090,
      y = terrain(x, s);
    for (let k = 0; k < 5; k++) {
      const a = k * 1.256 + j;
      part(
        "leaf",
        k % 2 ? 0x2a6840 : 0x638a37,
        x + 0.73 * sin(a),
        y + 0.82,
        -s + 0.73 * cos(a),
        0.93,
        2.74,
        0.23,
        0.77,
        a,
      );
    }
    if (j % 4 === 0)
      ball(j % 8 ? 0xffb625 : 0xcf3766, x, y + 1.65, -s, 0.93, 1, 0.93);
  }
  const deck = (s) => 12 * sm(s % 180, 8, 60) * (1 - sm(s % 180, 121, 174));
  for (let l of [-1, 1]) e.ribbon(l, 10, 1067, deck, 11, 0x856b50, true);
  let shatters;
  return {
    terrain,
    height: (x, s, l) =>
      abs(l) === 1 ? Math.max(deck(s), terrain(x, s)) : terrain(x, s),
    reset() {
      shatters = 0;
      for (let p of panes) {
        p.visible = true;
        p.age = 0;
      }
      for (let a of bugs) restore(a);
    },
    tick(t, dt) {
      falls((p, j) => {
        let i = j % 6,
          s = 85 + 180 * i;
        p.setXYZ(
          j,
          e.center(s) + (j % 12 < 6 ? 1 : -1) * (39 + sin(j * 77) * 3),
          26 - 26 * ((t * 0.44 + j * 0.618) % 1),
          -s + 7 * sin(j),
        );
      });
      for (const [i, b] of bugs.entries()) {
        const { type, p, origin } = b,
          c = nearest(p, 43),
          swift = type === "dragonfly",
          mantis = type === "mantis",
          beetle = type === "beetle",
          moth = type === "moth";
        b.cool -= dt;
        let dest = origin.clone();
        if (b.blooms) {
          const q = t / 7 + b.phase,
            n = Math.floor(q);
          dest
            .copy(b.blooms[n % 4])
            .lerp(b.blooms[(n + 1) % 4], sm(q - n, 0.2, 0.9));
          dest.y += 3 + 2 * sin(t * 2 + i);
        } else if (moth)
          dest
            .copy(lights[Math.floor(i / 5) * 2])
            .add(new V(6 * sin(t), cos(t * 3), 6 * cos(t)));
        else if (c && (swift || mantis)) dest.copy(c.p);
        else dest.add(new V(9 * sin(t + i), 4 + sin(3 * t), 9 * cos(t + i)));
        if (!mantis) steer(b, dest, swift ? 22 : 7, dt);
        else b.yaw = Math.atan2(dest.x - p.x, dest.z - p.z);
        p.y = beetle
          ? terrain(p.x, -p.z) + 1.6
          : mantis
            ? 3
            : p.y + (dest.y + 1.3 - p.y) * (1 - Math.exp(-dt * 4));
        pose(p, b.yaw, b.size, 0, swift ? sin(t * 4) * 0.27 : 0);
        ball(
          mantis ? 0x42823d : beetle ? 0x422346 : 0x284450,
          0,
          0,
          0,
          beetle ? 4 : 1.22,
          beetle ? 2.44 : 1.23,
          4,
        );
        for (let k = 0; k < 8; k++)
          ball(
            swift ? 0x24817d : green,
            0,
            0,
            -1 - k * 0.59,
            1 - 0.062 * k,
            1 - 0.062 * k,
            0.74,
          );
        for (let side of [-1, 1]) {
          ball(
            swift ? 0x38dadb : 0xf7c049,
            side * 0.51,
            0.26,
            1.87,
            0.77,
            0.84,
            0.85,
          );
          limb(
            "rod",
            0x1e2621,
            new V(0.28 * side, 0.34, 1.92),
            new V(side * 0.86, 1.35, 3),
            0.066,
          );
          if (!beetle && !mantis)
            for (let n = -1; n <= 1; n++)
              limb(
                "rod",
                0x26382e,
                new V(0.32 * side, 0, n * 0.47),
                new V(side * 0.88, -1.05, n * 0.88 + 0.12 * sin(t * 8)),
                0.087,
              );
          if (mantis || beetle) {
            for (let k = -1; k <= 1; k++) {
              const q = new V(side * 2, 1, k * 1.53);
              limb("rod", green, new V(0, 0, k), q, 0.29);
              limb(
                "tip",
                green,
                q,
                new V(side * 3, -p.y / b.size, k * 2 + 0.61 * sin(t * 8 + k)),
                0.32,
              );
            }
            if (mantis) {
              let a = sm(b.cool, 2, 3);
              const elbow = new V(side * 1.9, 3 - 2 * a, 3 + 2 * a);
              limb("rod", green, new V(0, 0, 1), elbow, 0.62);
              limb("tip", lime, elbow, new V(side * 0.92, -1, 2 + 5 * a), 0.64);
            } else e.rock(0x695d4a, 0, 2, 0, 3, 3, 3);
          } else
            for (let j of [-1, 1]) {
              const angle =
                  (swift ? 0.46 : 1.15) *
                  sin(t * (swift ? 42 : moth ? 19 : 7) + i + 0.28 * j),
                r = swift ? 3.4 : 5;
              ball(
                swift
                  ? 0x9cddd5
                  : moth
                    ? 0xdac3a4
                    : j > 0
                      ? 0xff7931
                      : 0x3068a2,
                side * r * cos(angle),
                r * sin(angle),
                j * 1.1,
                r * 2,
                0.17,
                swift ? 1.43 : 4.53,
                0,
                side * j * 0.23,
                side * angle,
              );
              // Move the leading edge, branching veins and spots in the same wing frame.
              const wingPoint = (u, v) =>
                new V(
                  side * r * u * cos(angle),
                  r * u * sin(angle) + 0.1,
                  j * (1.1 - 0.23 * r * (u - 1)) + v,
                );
              for (let k = -2; k <= 2; k++)
                limb(
                  "rod",
                  swift ? 0x498687 : 0x442d45,
                  wingPoint(0.13, 0),
                  wingPoint(1.74, k * (swift ? 0.19 : 0.63)),
                  0.055,
                );
              if (!swift)
                for (let n = 0; n < 5; n++)
                  ball(
                    0xffedb5,
                    ...wingPoint(1.73 - 0.055 * (n - 2) ** 2, (n - 2) * 0.75),
                    0.45,
                    0.31,
                    0.43,
                  );
              if (!swift)
                ball(
                  0x253753,
                  side * r * 1.35 * cos(angle),
                  r * 1.35 * sin(angle) + 0.1,
                  j * 1.53,
                  1.62,
                  0.21,
                  1.62,
                  0,
                  0,
                  side * angle,
                );
            }
        }
        pose();
        if (
          type !== "butterfly" &&
          c &&
          c.p.distanceTo(p) < (mantis ? 8 : 4) &&
          b.cool <= 0
        ) {
          b.cool = 3;
          hit(c, 0.82, "intercept");
        }
        const pane = panes[i];
        if (
          pane.visible &&
          ((c && p.distanceTo(pane.position) < 7) ||
            nearest(pane.position, 6.7))
        ) {
          pane.visible = false;
          shatters++;
          e.event("shatter");
        }
        if (!pane.visible && (pane.age += dt) < 1.44)
          for (let k = 0; k < 28; k++)
            part(
              "leaf",
              0x9ef5ff,
              pane.position.x + sin(k) * 7,
              9 + 3 * cos(k) - 9 * pane.age ** 2,
              pane.position.z + pane.age * 5 * sin(k),
              0.83,
              1.63,
              0.11,
              t,
              k,
              k,
            );
      }
      return `${shatters} PANES SHATTERED · 6 DOMES`;
    },
  };
}
