import * as T from "three";
import { V, PI, sin, cos, smooth, random } from "./expedition.js";
const metal = 0x394453,
  black = 0x151e29,
  orange = 0xe57b23,
  light = 0xffb83e,
  steel = 0x8799a8;
export function industry({ scene, part, pose, limb, cars }) {
  scene.fog.density = 0.012;
  const box = (...args) => part("box", ...args),
    lit = (...args) => part("glow", ...args);
  const stations = [65, 195, 325, 455];
  const bend = (s) => 13 * sin((s * PI) / 85),
    spread = (s) =>
      smooth(Math.abs(s - 130 * Math.round(s / 130)), 6, 46) *
      (1 - smooth(s, 465, 510));
  const road = (lane, s) => bend(s) + lane * 39 * spread(s);
  function deck(lane, s) {
    return lane * 12 * sin((s * PI) / 130) * spread(s);
  }
  function laneOf(x, s) {
    return (
      Math.sign(x - bend(s)) *
      (Math.abs(x - bend(s)) > 19.5 * spread(s) ? 1 : 0)
    );
  }
  // Swept steel decks: three levels trade places at the transfer halls.
  box(black, 0, -23, -235, 205, 2, 640);
  for (let s = -24; s <= 530; s += 3) {
    for (let lane = -1; lane <= 1; lane++) {
      const a = new V(road(lane, s), deck(lane, s) - 0.64, -s),
        b = new V(road(lane, s + 3), deck(lane, s + 3) - 0.64, -s - 3);
      const yaw = Math.atan2(a.x - b.x, 3),
        pitch = Math.atan2(b.y - a.y, Math.hypot(a.x - b.x, 3)),
        length = a.distanceTo(b);
      pose(a.clone().lerp(b, 0.5), yaw, 1, pitch);
      box(s % 6 ? 0x455161 : 0x4b5864, 0, 0, 0, 18, 1.28, length + 1);
      for (const d of [-1, 1]) {
        box(black, d * 7, 0.65, 0, 1, 0.05, length);
        box(orange, d * 7, 0.69, 0, 0.25, 0.04, length);
        if (spread(s) > 0.96 && Math.abs((s % 130) - 65) < 46) {
          box(steel, d * 8.7, 1.4, 0, 0.14, 1.6, 0.15);
          box(orange, d * 8.7, 2.2, 0, 0.17, 0.14, length + 0.2);
          lit(0x8defff, d * 8.5, 0.8, 0, 0.21, 0.14, 1.7);
        }
      }
      for (let k = -2; k <= 2; k++)
        box(black, k * 2.4, 0.645, 0, 2.28, 0.018, 0.053);
      if (s % 12 === 0) {
        box(black, 0, -1, 0, 19, 1.4, 1);
        for (let d of [-1, 1]) box(metal, d * 7, -13, 0, 1.3, 25, 1.3);
      }
      pose();
    }
    if (Math.min(Math.abs(s - 130), Math.abs(s - 260), Math.abs(s - 390)) < 21)
      box(metal, bend(s), -2.2, -s, 112, 1, 3.1);
  }
  for (let j = 0; j < 37; j++) {
    const z = 28 - j * 16;
    box(black, 0, 56, z, 200, 2, 16);
    box(metal, 0, 50, z, 190, 3, 1.6);
    for (const d of [-1, 1]) {
      box(metal, d * 92, 17, z, 2, 80, 16);
      box(steel, d * 80, 16, z, 2, 78, 2);
      box(black, d * 77, 16, z, 14, 1, 16);
      lit(0xffa532, d * 70, 16, z, 0.42, 0.5, 15);
      for (let k = 0; k < 5; k++) {
        part(
          "rod",
          k % 2 ? orange : steel,
          d * (71 + k * 3),
          37,
          z,
          2.3,
          16,
          2.3,
          PI / 2,
        );
        lit(0xa3d8ed, d * (8 + k * 12), 48, z, 6, 0.35, 0.7);
      }
      for (let k = -3; k <= 3; k++)
        limb(
          "box",
          steel,
          new V(k * 11, 50, z),
          new V((k + 0.5) * 11, 45, z),
          0.38,
        );
      for (let k = -4; k <= 4; k++)
        box(orange, d * 70, 17, z + k * 1.8, 0.14, 2, 0.14);
      box(orange, d * 70, 18, z, 0.15, 0.15, 16);
    }
  }
  const machines = [];
  for (const [j, s] of stations.entries()) {
    for (let d of [-1, 1]) {
      const x = bend(s) + d * 19.5;
      box(black, x, -6, -s, 16, 12, 39);
      box(steel, x, 0, -s, 15, 0.5, 38);
      for (let n = -8; n <= 8; n++)
        part("rod", metal, x, 0.45, -s + n * 2, 1.2, 14, 1.2, 0, 0, PI / 2);
      box(orange, x, 41, -s, 23, 2, 5);
      for (let k of [-1, 1]) box(black, x + k * 8, 19, -s, 1.25, 42, 2);
      const furnace = d * 67;
      part("rod", metal, furnace, -5, -s, 18, 26, 18);
      for (let k = 0; k < 6; k++)
        part(
          "rod",
          k === 5 ? orange : black,
          furnace,
          -16 + k * 4.8,
          -s,
          19,
          1.6,
          19,
        );
      lit(0xff5210, furnace, 9, -s, 13, 0.6, 13);
      lit(0xff6215, d * 56, -18, -s, 36, 1, 85);
      const glow = new T.PointLight(0xff520d, 1700, 58, 1.6);
      glow.position.set(furnace, 12, -s);
      scene.add(glow);
    }
    for (let lane = -1; lane <= 1; lane++) {
      const x = road(lane, s),
        y = deck(lane, s);
      machines.push({ x, y, s, lane, j });
      for (let d of [-1, 1]) {
        box(metal, x + 9 * d, y + 11, -s, 2, 22, 3);
        for (let k = 0; k < 9; k++)
          box(
            orange,
            x + 9 * d,
            y + k * 2,
            -s + 1.6,
            1.8,
            0.52,
            0.16,
            0,
            0,
            0.42,
          );
      }
      box(black, x, y + 22, -s, 20, 2, 4);
      lit(light, x, y + 20, -s + 2.1, 14, 0.16, 0.14);
    }
  }
  function walker(x, z, stage, drop) {
    pose(new V(x, 1.65, z), 0, 1.72);
    for (const s of [-1, 1]) {
      const hip = new V(s * 1.4, 6, 0),
        knee = new V(s * 1.4, 4, 1.9),
        hock = new V(s * 1.4, 1.6, -1);
      part("box", black, s * 1.4, 0.38, 0, 1.55, 0.75, 3);
      limb("box", metal, new V(s * 1.4, 0.4, 0), hock, 0.93);
      limb("box", steel, hock, knee, 1.21);
      limb("box", 0x4f7087, knee, hip, 1.67);
      for (const q of [knee, hip, hock])
        part("rod", black, ...q, 1.43, 1.92, 1.43, 0, 0, PI / 2);
      for (let k = 0; k < 4; k++)
        part("box", black, s * 2, 5.6 - k * 0.24, 0.58, 0.21, 0.09, 0.72, 0.6);
      if (stage >= 2) {
        const y = 8.8 + drop;
        for (let k = 0; k < 6; k++)
          part("box", steel, s * 4.22, y, 0.18 * k, 0.12, 0.81, 0.06);

        part("box", 0x486782, s * 3.2, y, 0, 2.12, 1.7, 3.4);
        part("box", black, s * 3.2, y, 1.72, 1.75, 1.3, 0.2);
        for (let k = 0; k < 3; k++)
          part(
            "glow",
            0xacffff,
            s * 2.17,
            y - 0.38 + 0.33 * k,
            1.55,
            0.22,
            0.19,
            0.19,
          );
      }
    }
    part("box", metal, 0, 6, 0, 4, 1.18, 2.27);
    if (stage >= 0) {
      part("rod", black, 0, 7, 0, 2, 2, 2);
      part(
        "box",
        metal,
        0,
        8.24 + (stage === 0 ? drop : 0),
        0,
        3.72,
        1.87,
        3.52,
      );
    }
    if (stage >= 1) {
      part(
        "box",
        0x567891,
        0,
        8.5 + (stage === 1 ? drop : 0),
        1.81,
        3.15,
        1.22,
        3.27,
        0.34,
      );
      part(
        "glow",
        0xc1ffff,
        0,
        8.11 + (stage === 1 ? drop : 0),
        3.42,
        1.63,
        0.16,
        0.19,
      );
    }
    pose();
  }
  let jams, phase;
  function tick(t) {
    for (const [j, s] of stations.entries())
      for (const d of [-1, 1]) {
        const x = bend(s) + d * 19.5,
          u = (t * 0.115 + j * 0.2 + (d > 0 ? 0.5 : 0)) % 1,
          drop = 9 * (1 - smooth(u, 0.08, 0.42)),
          z = -s + 13 * smooth(u, 0.71, 1) - 13 * (1 - smooth(u, 0, 0.08));
        box(black, x, 1.4, z, 14, 0.55, 11);
        walker(x, z, j, drop);
        const hook = 19 + 1.72 * drop + 12 * smooth(u, 0.49, 0.71);
        for (let k of [-1, 1]) {
          box(black, x + k * 3, (hook + 40) / 2, -s, 0.22, 40 - hook, 0.22);
          box(orange, x + k * 4, hook - 1, -s, 0.7, 3, 0.7);
        }
        box(steel, x, hook, -s, 10, 0.7, 1);
        const base = new V(x, 4, -s + 14),
          joint = new V(x + 3 * d, 17, -s + 11),
          tip = new V(
            x + 4 * sin(u * PI * 2),
            15 + cos(u * PI * 2) * 2,
            -s + 4,
          );
        limb("box", orange, base, joint, 2);
        limb("box", orange, joint, tip, 1.4);
        for (const q of [base, joint, tip])
          part("rod", black, ...q, 2.8, 3, 2.8, 0, 0, PI / 2);
        if (u > 0.4 && u < 0.7)
          for (let n = 0; n < 46; n++) {
            let f = (n / 46 + t * 1.6) % 1;
            lit(
              n % 3 ? light : 0xffffff,
              tip.x + f * 4 * sin(n),
              tip.y - 8 * f * f,
              tip.z + 4 * f * cos(n),
              0.09,
              0.45,
              0.1,
              0,
              n,
              n,
            );
          }
      }
    for (const m of machines) {
      const { x, y, s, j, lane } = m,
        a = t * 1.55 + lane * 1.7 + j + phase;
      m.open = 1 - smooth(sin(a), -0.1, 0.64);
      const lift = m.open * 11;
      if (j % 2 === 0) {
        box(orange, x, y + lift + 2, -s, 15, 3.5, 5);
        for (let d of [-1, 1])
          part(
            "rod",
            steel,
            x + d * 4,
            y + 12 + lift / 2,
            -s,
            2.5,
            18 - lift,
            2.5,
          );
        for (let k = -5; k <= 5; k++)
          box(
            black,
            x + k * 1.3,
            y + lift + 2,
            -s + 2.54,
            0.59,
            2,
            0.12,
            0,
            0,
            0.43,
          );
      } else {
        for (let d of [-1, 1]) {
          const X = x + d * (4.4 + 8 * m.open);
          box(steel, X, y + 6, -s, 8.6, 12, 1.5);
          for (let k = 0; k < 6; k++)
            box(black, X, y + 1 + k * 2, -s + 1, 8.4, 0.22, 0.36);
        }
      }
      lit(m.open > 0.5 ? 0x70ffba : 0xff3722, x, y + 15, -s + 2, 12, 0.4, 0.25);
    }
    return `MECHA WORKS · ${jams} DELAYS`;
  }
  return {
    title: "THE FOUNDRY",
    reset() {
      phase = random() * 6;
      jams = 0;
      for (const c of cars) {
        c.branch = Math.sign(c.i - 2);
        c.hall = 0;
        c.last = -1;
      }
    },
    start: (lane) => lane * 2.6,
    height: (x, z) => deck(laneOf(x, -z), -z),
    path: (c, s) =>
      road(c.branch, s) + (c.i - 2) * 2 * (1 - smooth(s, 470, 505)),
    tick,
    drive(c) {
      const s = c.s;
      if (c.hall < 3 && s > stations[c.hall] + 65) {
        c.hall++;
        c.branch = ((c.i + c.hall) % 3) - 1;
      }
      const m = machines[c.hall * 3 + c.branch + 1],
        gap = m.s - s;
      let speed = 19;
      if (gap > 6 && gap < 18 && m.open < 0.64) {
        speed = 0;
        if (c.last !== m.j) {
          jams++;
          c.last = m.j;
        }
      }
      if (Math.abs(gap) < 5 && m.open < 0.24 && c.last !== m.j) {
        c.stun = 0.8;
        c.last = m.j;
        jams++;
      }
      return {
        x: road(c.branch, s + 5) + (c.i - 2) * 2 * (1 - smooth(s, 470, 505)),
        speed,
      };
    },
    focus(i) {
      const s = stations[i % 4];
      return [new V(bend(s) + 19.5, 13, -s), new V(-13, 7, 22)];
    },
  };
}
