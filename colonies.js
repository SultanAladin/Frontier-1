import {
  V,
  PI,
  sin,
  cos,
  random,
  clamp,
  smooth,
  ground,
} from "./expedition.js";
const metal = 0x394453,
  black = 0x151e29,
  orange = 0xe57b23,
  light = 0xffb83e,
  steel = 0x8799a8;
export function industry({ part, pose, limb, cars }) {
  const stages = [48, 112, 176, 240, 304],
    presses = [],
    arms = [];
  part("box", black, 0, -2, -170, 160, 3, 500);
  for (let j = 0; j < 26; j++) {
    let z = 28 - j * 16;
    part("box", metal, 0, 47, z, 143, 1, 16);
    part("box", black, 0, 42, z, 140, 2, 1.5);
    for (let side of [-1, 1]) {
      part("box", metal, side * 63, 21, z, 2, 46, 16);
      part("box", steel, side * 56, 21, z, 2, 44, 2);
      part("box", metal, side * 56, 12, z, 12, 1, 16);
      part("glow", light, side * 52, 12, z, 1, 1.2, 15);
      part("glow", 0xc4f6ff, side * 21, 41, z, 26, 0.31, 0.5);
      for (let k = 0; k < 4; k++) {
        part(
          "rod",
          k % 2 ? orange : steel,
          side * (49 + k * 2.5),
          31,
          z,
          1.55,
          16,
          1.55,
          PI / 2,
        );
        limb("box", metal, new V(side * 56, 26, z), new V(side * 37, 42, z), 1);
      }
      for (let k = -5; k <= 5; k++)
        part("box", orange, side * 53, 13.2, z + k * 1.4, 0.16, 2, 0.18);
    }
    for (let x = -36; x <= 36; x += 18) {
      part("box", metal, x, -0.3, z, 15, 0.6, 16);
      for (const s of [-1, 1]) {
        part("box", black, x + s * 7.3, 0.05, z, 0.48, 0.3, 16);
        for (let k = 0; k < 12; k++)
          part(
            "box",
            orange,
            x + s * 6.8,
            0.06,
            z - 7 + k * 1.3,
            0.64,
            0.08,
            0.52,
            0,
            0.45,
          );
      }
      for (let k = 0; k < 9; k++)
        part("box", black, x, 0.01, z - 7 + 1.8 * k, 13, 0.06, 0.08);
    }
  }
  for (let j = 0; j < stages.length; j++) {
    const s = stages[j];
    part("box", steel, 0, 22, -s, 109, 2, 5);
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 18;
      if (i % 2) continue;
      presses.push({ x, s, j, i });
      for (let d of [-1, 1]) {
        part("box", metal, x + d * 8, 11, -s, 1.7, 22, 4);
        for (let k = 0; k < 8; k++)
          part(
            "box",
            orange,
            x + d * 8,
            2 + k * 2,
            -s + 2.08,
            1.5,
            0.5,
            0.2,
            0,
            0,
            0.32,
          );
      }
    }
    for (let d of [-1, 1]) arms.push({ x: 52 * d, z: -s + 15, d, j });
  }
  function walker(x, z, stage) {
    pose(new V(x, 1.93, z), PI, 1.3);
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
      if (stage > 2) {
        part("box", 0x486782, s * 3.2, 8.8, 0, 2.12, 1.7, 3.4);
        part("box", black, s * 3.2, 8.8, 1.72, 1.75, 1.3, 0.2);
        for (let k = 0; k < 3; k++)
          part(
            "glow",
            0xacffff,
            s * 2.17,
            8.42 + 0.33 * k,
            1.55,
            0.22,
            0.19,
            0.19,
          );
      }
    }
    part("box", metal, 0, 6, 0, 4, 1.18, 2.27);
    if (stage > 0) {
      part("rod", black, 0, 7, 0, 2, 2, 2);
      part("box", metal, 0, 8.24, 0, 3.72, 1.87, 3.52);
    }
    if (stage > 1) {
      part("box", 0x567891, 0, 8.5, 1.81, 3.15, 1.22, 3.27, 0.34);
      part("glow", 0xc1ffff, 0, 8.11, 3.42, 1.63, 0.16, 0.19);
    }
    pose();
  }
  let hits, focus;
  function tick(t) {
    for (const b of presses) {
      b.open = 1 - smooth(sin(t * 1.99 + b.i * 1.5 + b.j), 0.05, 0.77);
      const y = 0.12 + b.open * 11;
      part("box", black, b.x, y + 1, -b.s, 14, 2, 9);
      part("box", orange, b.x, y + 2.57, -b.s, 14, 1.5, 8);
      for (const side of [-1, 1])
        part(
          "rod",
          steel,
          b.x + side * 4,
          12.5 + y / 2,
          -b.s,
          2.8,
          19 - y,
          2.8,
        );
      for (let k = -4; k <= 4; k++)
        part(
          "box",
          black,
          b.x + k * 1.49,
          y + 2.57,
          -b.s + 4.1,
          0.67,
          1.49,
          0.24,
          0,
          0,
          0.41,
        );
      part(
        "glow",
        b.open > 0.4 ? 0x63ffb2 : 0xff3514,
        b.x,
        y + 0.94,
        -b.s + 4.56,
        12,
        0.2,
        0.1,
      );
    }
    for (let lane = -2; lane <= 2; lane++) {
      for (let k = 0; k < 84; k++)
        part(
          "box",
          steel,
          lane * 18,
          0.08,
          30 - k * 5 - ((t * (lane % 2 ? 6 : 10)) % 5),
          12.7,
          0.07,
          0.13,
        );
      for (let j = 0; j < 8; j++) {
        const s = ((t * 5 + j * 52) % 416) - 40;
        if (Math.abs(lane) !== 1) continue;
        const x = lane * 18;
        if (s > 305) continue;
        part("box", metal, x, 1, -s, 11, 1.87, 10);
        walker(x + 0, -s, Math.floor((s + 40) / 93));
        if (lane === 1 && s >= 247 && s < 299) focus = new V(x, 6, -s);
      }
    }
    for (const a of arms) {
      const phase = t * 1.3 + a.j,
        base = new V(a.x, 16, a.z),
        elbow = new V(a.x - a.d * 9, 24 + 4 * sin(phase), a.z + 4 * cos(phase)),
        hand = new V(a.d * 22, 11 + 4 * cos(phase), a.z + 7 * sin(phase));
      limb("box", orange, base, elbow, 3);
      limb("box", orange, elbow, hand, 2.4);
      for (const q of [base, elbow, hand])
        part("rod", black, ...q, 4, 4, 4, PI / 2);
      for (let s of [-1, 1])
        part(
          "box",
          steel,
          hand.x + s * 1.46,
          hand.y - 2.5,
          hand.z,
          0.5,
          4,
          1,
          0,
          0,
          s * sin(phase) * 0.24,
        );
      if (cos(phase) < -0.5)
        for (let k = 0; k < 32; k++) {
          const u = (t * 1.4 + k / 32) % 1;
          part(
            "glow",
            light,
            hand.x + u * 4 * sin(k),
            hand.y - 4 - 6 * u * u,
            hand.z + u * 3 * cos(k),
            0.11,
            0.43,
            0.13,
            0,
            k,
            k,
          );
        }
    }
    return `5 PRESS HALLS · ${hits} INTERRUPTIONS`;
  }
  return {
    title: "THE FOUNDRY",
    start: (lane) => Math.sign(lane) * [0, 32, 36][Math.abs(lane)],
    height: () => 0.12,
    reset() {
      hits = 0;
      cars.forEach((c) => (c.last = -1));
    },
    tick,
    drive(c, t) {
      const lane = c.lane === 1 ? 2 : c.lane === -1 ? -2 : c.lane,
        x = lane * 18 + (lane !== c.lane ? -Math.sign(lane) * 4 : 0);
      let speed = 17;
      for (const b of presses)
        if (b.i === lane + 2) {
          const d = b.s - c.s;
          if (d > 5 && d < 19 && b.open < 0.65) speed = 0;
          if (Math.abs(d) < 5 && b.open < 0.26 && c.last !== b.j) {
            c.stun = 1.2;
            c.last = b.j;
            hits++;
          }
        }
      return { x: x * (1 - smooth(c.s, 313, 347)), speed };
    },
    focus(i) {
      return i % 2
        ? [new V(22, 14, -97), new V(-13, 5, 20)]
        : [focus, new V(13, 6, 17)];
    },
  };
}
export function swarm({ scene, cars, part, pose, limb, route }) {
  const gaps = [80, 171, 265],
    soil = 0x82472c,
    amber = 0xf39635;
  const height = (x, z) =>
    -12 * Math.max(...gaps.map((s) => 1 - smooth(Math.abs(z + s), 7, 10))) +
    0.31 * sin(0.13 * x) * cos(0.22 * z);
  ground(scene, height, () => (random() < 0.5 ? soil : 0x713d2a));
  for (let j = 0; j < 100; j++) {
    const z = 38 - j * 4;
    for (let s of [-1, 1]) {
      const x = s * (61 + 7 * cos(0.082 * z));
      part("stone", soil, x, 7, z, 24, 39, 22, random(), j);
      for (let k = 0; k < 6; k++) {
        part(
          "ball",
          0xf2c691,
          x - s * (10 + random() * 7),
          1 + random() * 4,
          z + random() * 6,
          2,
          4.7,
          2,
          0.44,
          0,
          random(),
        );
        part("glow", amber, x - s * 11, 7 + k, z, 0.36, 0.5, 0.39);
      }
    }
    part("stone", 0x562f22, 0, 33, z, 173, 25, 34, 0, 0, 0.12 * sin(j));
    for (let k = 0; k < 6; k++)
      part(
        "tip",
        0x593421,
        random() * 100 - 50,
        19,
        z,
        0.74,
        random() * 10,
        1,
        PI,
      );
  }
  function ant(x, y, z, yaw, size, phase, carrying = false) {
    pose(new V(x, y, z), yaw, size);
    const shell = 0x381817;
    part("ball", shell, 0, 0.52, -0.95, 1.09, 1.01, 1.77);
    part("ball", 0x8c3317, 0, 0.61, 0.18, 0.86, 0.93, 1.33);
    part("ball", 0x51201a, 0, 0.68, 1.16, 1.21, 1.08, 1.15);
    for (let d of [-1, 1]) {
      part("ball", black, d * 0.44, 0.87, 1.48, 0.33, 0.3, 0.34);
      part(
        "tip",
        0xe09046,
        d * 0.32,
        0.54,
        1.93,
        0.26,
        0.98,
        0.27,
        1.62,
        -d * 0.48,
      );
      part(
        "rod",
        black,
        d * 0.52,
        1.13,
        1.98,
        0.06,
        1.38,
        0.06,
        0.92,
        0,
        -d * 0.43,
      );
      for (let j = -1; j <= 1; j++) {
        const f = phase + j * PI + (d > 0 ? PI : 0),
          a = new V(d * 0.23, 0.5, j * 0.37),
          b = new V(d * 0.91, 0.82, j * 0.89 + 0.18 * cos(f)),
          c = new V(
            d * 1.35,
            0.27 * Math.max(0, sin(f)),
            j * 1.26 + 0.4 * cos(f),
          );
        limb("rod", shell, a, b, 0.12);
        limb("rod", shell, b, c, 0.087);
      }
    }
    if (carrying) part("ball", 0xffebb4, 0, 1.39, 2, 1.24, 1.32, 2.45, 0.53);
    pose();
  }
  // Worker columns unlace a crossing after the last racer clears it.

  const guards = Array.from({ length: 18 }, (_, i) => ({ p: new V(), i }));
  let grabs;
  return {
    title: "THE SWARM",
    height: (x, z) => Math.max(height(x, z), 0),
    reset() {
      grabs = 0;

      for (let g of guards) {
        g.p.set((g.i % 2 ? 1 : -1) * 35, 0, -35 - g.i * 16);
        g.cool = 0;
      }
    },
    tick(t, dt) {
      for (let i = 0; i < 124; i++) {
        const z = 30 - ((i * 3.1 + t * 6) % 398),
          x = (i % 2 ? 1 : -1) * (32 + 9 * sin(z * 0.08));
        ant(x, height(x, z), z, PI, 0.84, t * 11 + i, i % 3 === 0);
      }
      for (const s of gaps) {
        const leader = Math.max(...cars.map((c) => c.s)),
          rear = Math.min(...cars.map((c) => c.s));
        const tensionNow =
          smooth(leader, s - 60, s - 17) * (1 - smooth(rear, s + 13, s + 49));

        for (let l = -2; l <= 2; l++) {
          const x = route(l, s);
          for (let j = -4; j <= 4; j++)
            for (const d of [-1, 1]) {
              const f = tensionNow;
              let z =
                -s +
                j * 2.22 +
                (1 - f) * (j > 0 ? 1 : -1) * (11 - Math.abs(j) * 1.65);
              ant(
                x + d * (1.1 + (1 - f) * Math.abs(j) * 0.9),
                -0.54 + 0.09 * sin(t * 3 + j),
                z,
                PI,
                1.1,
                t * 4 + j,
              );
            }
        }
      }
      for (const g of guards) {
        g.cool -= dt;
        const c =
            cars
              .filter((c) => !c.home)
              .sort(
                (a, b) =>
                  a.p.distanceToSquared(g.p) - b.p.distanceToSquared(g.p),
              )[0] || cars[0],
          delta = c.p.clone().sub(g.p);
        delta.y = 0;
        const dist = delta.length();
        if (dist < 45 && g.cool <= 0)
          g.p.addScaledVector(delta.normalize(), dt * 13);
        if (dist < 2.8 && g.cool <= 0) {
          g.cool = 6;
          g.held = c;
          c.stun = 0.82;
          grabs++;
        }
        if (g.cool > 5.18 && g.held) {
          g.p.copy(g.held.p);
          g.p.x += 1.27;
          g.p.y = 0;
        }
        ant(
          g.p.x,
          height(g.p.x, g.p.z),
          g.p.z,
          Math.atan2(delta.x, delta.z),
          1.63,
          t * 10,
        );
      }
      ant(-20, 0, -325, 0.37, 6, t * 0.6);
      return `ARMY ANTS · ${grabs} GRABS`;
    },
    drive(c, t) {
      let x = route(c.lane, c.s + 5);
      for (const s of gaps) if (Math.abs(c.s - s) < 23) x = route(c.lane, s);
      return { x, speed: 14 };
    },
    focus(i) {
      return i % 2
        ? [new V(-20, 4, -325), new V(17, 7, 19)]
        : [guards[2].p, new V(8, 6, 7)];
    },
  };
}
