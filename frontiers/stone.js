import { grove } from "./mangrove.js";
import {
  V,
  point,
  cos,
  sin,
  PI,
  random,
  abs,
  sm,
  clamp,
  forest,
} from "./nature.js";
import { quadruped, animal, restore, steer } from "./predators.js";
const stone = 0xb3a083,
  shade = 0x625549,
  gold = 0xdb9e43,
  iron = 0x382f30;
function column(e, x, y, z, h, r) {
  e.part("rod", stone, x, y + h / 2, z, r, h, r);
  for (let d of [0, h]) {
    e.box(shade, x, y + d, z, r * 1.58, 0.72, r * 1.58);
    e.part(
      "rod",
      gold,
      x,
      y + (d ? h - 0.94 : 0.94),
      z,
      r * 1.21,
      0.34,
      r * 1.21,
    );
  }
  for (let k = 0; k < 8; k++)
    e.part(
      "rod",
      0x958365,
      x + r * 0.49 * sin((k * PI) / 4),
      y + h / 2,
      z + r * 0.49 * cos((k * PI) / 4),
      r * 0.16,
      h - 1,
      r * 0.16,
    );
}
function arch(e, x, y, z, w, h) {
  for (let d of [-1, 1]) column(e, x + (d * w) / 2, y, z, h, w * 0.16);
  for (let j = 0; j < 13; j++) {
    let a = (j * PI) / 12;
    e.box(
      j === 6 ? gold : stone,
      x + w * 0.5 * cos(a),
      y + h + w * 0.5 * sin(a),
      z,
      w * 0.26,
      w * 0.137,
      3.55,
      0,
      0,
      a,
    );
  }
}
export function ruins(e) {
  const { center, path, box, part, watch, scene, rock, limb } = e,
    trees = grove(scene);
  const terrain = (x, s) =>
    2.3 * sin(s * 0.031) +
    1.3 * cos(x * 0.089 + s * 0.038) +
    0.32 * sin(x * 0.26 - s * 0.12) +
    sm(abs(x - center(s)), 54, 105) * 27;
  const moss = 0x526432;
  function vines(x, y, z, n) {
    for (let j = 0; j < n; j++) {
      let a = new V(x + random() * 5 - 2.5, y, z),
        len = 3 + random() * 9;
      for (let k = 1; k <= len; k++) {
        const b = a
          .clone()
          .add(new V(0.21 * sin(j + k), -0.76, 0.13 * cos(j - k)));
        limb("rod", 0x354422, a, b, 0.11);
        part(
          "leaf",
          k % 2 ? 0x698935 : 0x365724,
          b.x + 0.24 * cos(k * PI),
          b.y,
          b.z,
          0.39,
          0.86,
          0.17,
          0.23,
          j,
          0.91 * cos(k * PI),
        );
        a = b;
      }
    }
  }
  for (let i = 0; i < 420; i++) {
    const s = random() * 1160 - 35,
      d = random() < 0.5 ? -1 : 1,
      x = center(s) + d * (53 + random() * 50);
    trees.plant(x, -s, 0.65 + random() * 0.94, d, false, terrain(x, s));
  }
  // Successive courts are separated by stretches of open forest.
  for (const [i, s] of [43, 156, 294, 427, 613, 728, 898, 1010].entries()) {
    const x = center(s),
      y = terrain(x, s),
      d = i % 2 ? 1 : -1;
    watch(point(x, y + 5, s), 26);
    if (i % 3 === 0) {
      for (let j = -2; j <= 2; j++) {
        const X = path(j, s);
        arch(e, X, terrain(X, s) - 2, -s, 15, 13 + 3 * cos(j));
        vines(X, terrain(X, s) + 16 + 3 * cos(j), -s + 2, 5);
      }
    } else if (i % 3 === 1) {
      for (let j = -4; j <= 4; j++) {
        const z = s + j * 7;
        for (const side of [-1, 1]) {
          const X = center(z) + side * 8,
            h = random() < 0.29 ? 3 + random() * 5 : 15;
          column(e, X, terrain(X, z) - 1, -z, h, 2.2);
          if (h === 15) {
            box(stone, X, terrain(X, z) + 14, -z, 4, 2, 7);
            vines(X, terrain(X, z) + 15, -z, 3);
          }
        }
      }
    } else {
      for (let j = -4; j <= 4; j++) {
        const X = x + j * 14;
        arch(e, X, y - 3, -s, 14, 20);
        box(moss, X, y + 24, -s, 14, 1.5, 5);
        vines(X, y + 24, -s + 2.5, 6);
      }
    }
    const X = x + d * 70;
    watch(point(X, y + 10, s), 44);
    for (let k = 0; k < 10; k++) {
      const w = 49 - k * 3.6;
      box(k % 3 ? 0x88795b : shade, X, y + 2.8 * k, -s, w, 3, w);
      box(moss, X, y + 2.8 * k + 1.5, -s, w + 0.3, 0.38, w + 0.3);
      for (let j = -2; j <= 2; j++)
        box(
          stone,
          X - d * (w / 2 + 0.5),
          y + k * 2.8,
          -s + (j * w) / 5,
          1.3,
          2.35,
          w / 5 - 0.15,
        );
    }
    arch(e, X, y + 27, -s + 6, 10, 8);
    vines(X, y + 40, -s + 8, 6);
    for (let j = 0; j < 34; j++) {
      const z = s + random() * 80 - 40,
        u = center(z) - d * (49 + random() * 14);
      rock(
        0x736d51,
        u,
        terrain(u, z),
        -z,
        4 + random() * 5,
        2 + random() * 6,
        6,
        0.22,
        j,
      );
    }
  }
  return {
    terrain,
    tick(t) {
      trees.clock.value = t;
      return "JUNGLE RUINS";
    },
  };
}
export function colosseum(e) {
  const { box, pose, stations, part, glow, watch, hit, nearest, path } = e;
  const pits = Array.from({ length: 6 }, (_, i) => i * 180 + 85),
    depth = (s) => 1 - sm(abs(((s + 5) % 180) - 90), 26, 68),
    terrain = (x, s) => -10 * depth(s);
  const beasts = [];
  for (const [i, s] of pits.entries()) {
    for (let j = 0; j < 44; j++) {
      const a = (j * PI) / 22;
      if (abs(sin(a)) < 0.36) continue;
      pose(point(75 * sin(a), 0, s - 87 * cos(a)), a);
      for (let k = 0; k < 9; k++) {
        box(k % 2 ? stone : 0xb88762, 0, 3 + k * 1.45, k * 2.11, 15, 2.4, 3.6);
        if (k % 3 === 1)
          for (let n = -3; n <= 3; n++)
            part(
              "rod",
              shade,
              n * 1.8,
              5 + k * 1.45,
              k * 2.11,
              0.61,
              1.74,
              0.61,
            );
      }
      box(stone, 0, 22, 18, 16, 15, 3);
      box(shade, 0, 22, 16, 7, 10, 1.2);
      box(gold, 0, 30, 18, 17, 1.61, 6);
      box(i % 2 ? 0x9a2435 : 0x2a546e, 0, 16, 10, 5, 11, 0.31);
      pose();
    }
    for (let j = -2; j <= 2; j++) {
      arch(e, j * 16, 0, -s + 64, 14, 10);
      arch(e, j * 16, 0, -s - 64, 14, 10);
      for (let k = -2; k <= 2; k++) {
        const z = -s + 12 * k;
        box(shade, j * 16 + 8, -5, z, 1, 10, 1);
        glow(0xffb95b, j * 16 + 8, -2, z, 1.6, 0.6, 1.6);
      }
    }
    for (let d of [-1, 1]) {
      box(stone, d * 52, 0, -s, 39, 1, 86);
      box(shade, d * 56, 6, -s, 13, 12, 21);
      box(iron, d * 49, 4, -s, 1, 9, 12);
      for (let n = -2; n <= 2; n++) {
        const x = d * (n + 18);
        part("rod", gold, x, -6, -s, 1, 10, 1);
      }
      const a = animal(
        point(d * 39, 0.6, s),
        ["bull", "lion", "rhino"][(i + (d > 0 ? 1 : 0)) % 3],
        2.03,
        (-d * PI) / 2,
      );
      beasts.push(a);
      watch(a.p, 18);
    }
  }
  const floor = (x, s) => terrain(x, s) * (1 - sm(abs(x), 14, 28));
  let count;
  return {
    terrain,
    height: floor,
    close: true,
    reset() {
      beasts.forEach((a) => {
        restore(a);
        a.gate = 0;
      });
      count = 0;
    },
    tick(t, dt) {
      for (const [i, b] of beasts.entries()) {
        const s = -b.origin.z,
          c = nearest(b.origin, 82),
          side = Math.sign(b.origin.x);
        b.cool -= dt;
        const release = c && abs(c.s - s) < 57;
        b.gate = clamp((b.gate || 0) + (release ? dt : -dt), 0, 1);
        for (let j = -4; j <= 4; j++)
          box(
            iron,
            side * 33,
            4.5 + 10 * sm(b.gate, 0, 1),
            -s + j * 1.24,
            0.44,
            10,
            0.36,
          );
        const dest = release && b.gate > 0.6 && b.cool <= 0 ? c.p : b.origin;
        steer(b, dest, b.type === "lion" ? 21 : 16, dt);
        b.p.y = floor(b.p.x, -b.p.z);
        if (release && b.p.distanceTo(c.p) < 6 && hit(c, 1.2, b.type)) {
          b.cool = 4;
          count++;
        }
        quadruped(e, b, floor, t);
        if (i % 2 === 0) {
          for (let j = -3; j <= 3; j++) {
            const z = s + j * 13;
            for (let d of [-1, 1]) {
              const h = floor(16 * d, z);
              box(stone, d * 20, h - 0.6, -z, 24, 1.2, 13.2);
              box(iron, d * 14, -0.18, -z, 8, 0.53, 13.3);
              if (abs(j) < 3) {
                box(shade, d * 4, -0.3, -z, 8, 0.56, 13.1);
                for (let n = -3; n <= 3; n++)
                  box(gold, d * 6.7, -1, -z + 1.8 * n, 0.36, 0.43, 1.36);
              }
              const lift = sm(sin(t + j), -0.65, 0.55);
              box(gold, d * 29, 6 * lift, -z, 6, 0.8, 10);
              part(
                "rod",
                shade,
                d * 29,
                3 * lift - 4,
                -z,
                2.73,
                8 + 6 * lift,
                2.73,
              );
            }
          }
        }
      }
      return `${count} BEAST CONTACTS · SIX COURTS`;
    },
    drive(c, t) {
      const j = Math.round((((c.s + 5) % 180) - 90) / 13);
      if (abs(c.lane) === 2 && abs(j) <= 3)
        c.rise = sm(sin(t + j), -0.65, 0.55) * 5.8;
    },
  };
}
