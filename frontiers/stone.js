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
export function titans(e) {
  const { center, path, box, part, pose, limb, glow, watch, nearest, hit } = e,
    terrain = (x, s) =>
      0.63 * sin(0.056 * s) + sm(abs(x - center(s)), 56, 98) * 24;
  forest(e, terrain, "jungle", 450);
  let fallen;
  const statues = [];
  for (let i = 0; i < 100; i++) {
    const s = i * 11,
      x = center(s);
    for (let d of [-1, 1]) {
      const X = x + d * 56;
      column(e, X, 0, -s, 19, 2.8);
      box(shade, X, 20, -s, 9, 2, 13);
      box(stone, X, 22, -s, 7, 2, 13);
      for (let j = 0; j < 5; j++)
        part(
          "rod",
          0x46632c,
          X + random() * 5,
          18,
          -s + j,
          0.21,
          random() * 16 + 2,
          0.27,
          0.11,
        );
    }
  }
  for (const [i, s] of e.stations.entries()) {
    const d = i % 2 ? 1 : -1,
      x = center(s);
    for (let j = -2; j <= 2; j++) arch(e, path(j, s + 14), 0, -s - 14, 15, 10);
    for (let j = 0; j < 6; j++)
      box(
        j % 2 ? stone : shade,
        x + 41 * d,
        j * 0.66,
        -s,
        36 - j * 2,
        1,
        28 - j,
      );
    for (let f of [-1, 1]) {
      for (let k = 0; k < 5; k++)
        column(e, x + d * 41 + f * 10, 4, -s + 8 - k * 4, 27, 2);
      box(shade, x + d * 41 + f * 10, 32, -s, 5, 3, 25);
    }
    box(stone, x + d * 41, 35, -s, 27, 4, 27);
    for (let n = 0; n < 6; n++)
      box(stone, x + d * 41, 37 + n, -s, 25 - n * 4, 1.1, 23);
    const p = point(x + d * 36, 4, s);
    statues.push({ p, origin: p.clone(), s, d, f: 0, age: 0 });
    watch(p.clone().add(new V(-d * 5, 12, 0)), 30);
    for (let j = 0; j < 11; j++) {
      const S = s + j * 4 - 20,
        X = path(-2 * d, S);
      box(shade, X, 9, -S, 16, 2, 4.6);
      for (let side of [-1, 1]) box(stone, X + side * 7, 4, -S, 1.6, 9, 4.6);
      glow(0xffba4c, X, 7.8, -S, 1, 0.25, 0.36);
    }
  }
  return {
    terrain,
    close: true,
    reset() {
      fallen = 0;
      for (const a of statues) {
        a.age = 0;
        a.f = 0;
        a.p.copy(a.origin);
      }
    },
    tick(t, dt) {
      for (const a of statues) {
        const { s, p, d } = a,
          first = Math.max(...e.cars.map((c) => c.s));
        if (first > s - 18) {
          if (!a.age) e.event("awaken");
          a.age += dt;
        }
        const f = (a.f = sm(a.age, 0.36, 3.46)),
          step = sm(a.age, 2, 5);
        p.x = a.origin.x - d * step * 14;
        p.y = 4 - step * 3.6 + sin(PI * step) * 0.55;
        pose(p);
        const base = 0x837965;
        for (let side of [-1, 1]) {
          const foot = new V(
              side * 3,
              side === d ? 2 * sin(step * PI) : 0,
              side * 3 * step,
            ),
            knee = new V(side * 3, 5.5, 1.6 + foot.z * 0.7);
          limb("box", shade, foot, knee, 3.75);
          limb("box", stone, knee, new V(side * 2.5, 11, 0), 4.43);
          box(shade, foot.x, foot.y, foot.z + 0.8, 4.9, 2, 6.8);
          box(gold, ...knee, 4.6, 1, 4.7);
        }
        box(base, 0, 14.5, 0, 10, 9, 6);
        for (let d of [-1, 1]) {
          box(shade, d * 2.35, 23.8, 4.06, 4.12, 0.72, 1, 0, 0, d * 0.15);
          for (let j = 0; j < 5; j++)
            box(
              gold,
              d * (2 + j * 0.68),
              16 + j * 0.48,
              3.46,
              0.56,
              1.12,
              0.29,
              0,
              0,
              d * 0.53,
            );
          box(stone, d * 3.63, 22, 0.4, 1.2, 7, 6.37);
          box(gold, d * 3.63, 20, 3.4, 1.2, 0.55, 0.61);
        }
        for (let n = -3; n <= 3; n++)
          box(stone, n * 0.87, 20, 3.8, 0.68, 3.6 - 0.48 * abs(n), 1.2);
        for (let k = 0; k < 4; k++)
          box(stone, 0, 12 + 1.8 * k, 2.4, 9 + k, 1.56, 2);
        box(shade, 0, 22, 0, 7, 7, 6);
        box(stone, 0, 22, 2.7, 5.7, 6, 2);
        box(0x6b6351, 0, 22.3, 4, 1.3, 2.7, 1);
        box(gold, 0, 25.6, 0, 9, 1, 7);
        for (let side of [-1, 1]) {
          if (f > 0.04) glow(0x86ffff, side * 1.58, 23, 3.87, 1.6, 0.48, 0.51);
          const shoulder = new V(side * 6.3, 17, 0),
            elbow = new V(side * 9, 11, 1.5),
            hand = new V(side * 10, 4, 3);
          if (side === -d) {
            elbow.set(-d * (12 + 2 * f), 6 + 11 * f, 1);
            hand.set(-d * (24 - 5 * f), -2 + 18 * f, 6 * f);
          }
          limb("box", shade, shoulder, elbow, 4.3);
          limb("box", stone, elbow, hand, 4.5, 5.6);
          box(base, ...shoulder, 5, 5, 6);
          box(gold, ...elbow, 4.85, 2, 5.7);
          box(shade, ...hand, 5, 4.3, 6);
          for (let k = -2; k <= 2; k++)
            box(stone, hand.x, hand.y - 1.76, hand.z + k, 5.3, 2.1, 0.82);
          if (side === -d) {
            const q = hand.clone().add(p);
            const c = nearest(q, 6);
            if (a.age > 0 && c && hit(c, 1.14, "arm")) fallen++;
            if (!f)
              for (let j = 0; j < 9; j++)
                box(
                  stone,
                  hand.x - d * (j + 1),
                  -3.6 + j * 0.19,
                  0,
                  1.1,
                  1,
                  6.5,
                );
          }
        }
        pose();
        const gate = path(0, s + 14),
          u = sm(sin(1.6 * t + s), -0.2, 0.6);
        box(shade, gate, 5 + 10 * u, -s - 14, 13, 10, 2);
        for (let d of [-1, 1])
          box(gold, gate + d * 4, 5 + 10 * u, -s - 12.8, 0.44, 9, 0.42);
        for (let n = 0; n < 12; n++) {
          const fall = sm(a.age, 2 + n * 0.23, 3 + n * 0.23);
          box(
            stone,
            path(-2 * d, s + n * 2),
            1 + n * 0.46 - fall * 12,
            -s - 2 * n,
            12,
            1,
            2.1,
            fall * 0.8,
          );
        }
      }
      return `${statues.filter((a) => a.f > 0.1).length} AWAKENED · ${fallen} SWEEPS`;
    },
    drive(c, t) {
      for (const a of statues) {
        let ds = c.s - a.s;
        if (ds > 1 && ds < 10 && c.lane === 0 && sin(t * 1.6 + a.s) < 0.26)
          c.drag = 0;
        if (c.lane === -2 * a.d && ds > 0 && ds < 24)
          c.rise =
            (1 + ds * 0.23) * (1 - sm(a.age, 2 + ds * 0.115, 3 + ds * 0.115));
        if (abs(ds) < 5 && abs(c.p.x - a.p.x + a.d * 24) < 6) c.rise = 6 * a.f;
      }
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
