import { assembly, signage } from "./forge.js";
import * as T from "three";
import { V, PI, sin, cos, smooth, random } from "./expedition.js";
const metal = 0x394453,
  black = 0x151e29,
  orange = 0xe57b23,
  light = 0xffb83e,
  steel = 0x8799a8;
export function industry({ scene, part, pose, limb, cars }) {
  scene.fog.density = 0.009;
  const walker = assembly(scene),
    label = signage(scene);
  scene.fog.color.set(0x344a59);
  scene.children
    .filter((a) => a.isLight)
    .forEach((l) => {
      l.intensity *= 0.66;
      l.color.set(0xd8ecff);
    });
  const key = new T.DirectionalLight(0xdaf1ff, 1.8);
  key.position.set(35, 62, 55);
  scene.add(key);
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
      for (let n = 0; n < 5; n++) {
        box(black, d * 90.6, 9 * n - 5, z, 0.8, 8.82, 15.88);
        box(steel, d * 90, 9 * n - 5, z, 0.52, 7.55, 13.8);
        box(metal, d * 89.6, 9 * n - 5, z, 0.37, 7.27, 13.5);
        if (n % 2 === 0) lit(0xaddef6, d * 89.3, 9 * n - 3, z, 0.22, 0.37, 10);
      }
      limb("box", metal, new V(d * 79, 32, z), new V(d * 61, 51, z), 3.7);
      for (let n = -2; n <= 2; n++) {
        box(black, d * 43, 51, z + n * 3, 37, 1, 2.73);
        lit(0xbedbf2, d * 43, 50.2, z + n * 3, 32, 0.35, 1.8);
      }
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
      box(black, x, -10.8, -s, 20, 22, 43);
      box(metal, x, 0.46, -s, 20, 1, 43);
      part("rod", black, x, 1.16, -s, 19.6, 0.48, 19.6);
      part("rod", steel, x, 1.48, -s, 18.48, 0.36, 18.48);
      for (let i = 0; i < 48; i++) {
        const a = (2 * PI * i) / 48;
        lit(
          i % 12 ? 0xffe4a2 : 0x78eaff,
          x + 9.45 * sin(a),
          1.45,
          -s + 9.45 * cos(a),
          1.18,
          0.12,
          0.33,
          0,
          a,
        );
      }
      label("KEEP CLEAR", x, 1, -s + 16, 12, 4, true);
      for (const f of [-1, 1]) {
        const X = x + f * 10;
        box(black, X, 11, -s - 8, 1.92, 66, 3);
        box(steel, X, 24, -s - 6.4, 1.34, 39, 0.23);
        box(orange, X, 7, -s - 6.1, 2, 14, 0.5);
        lit(0xcaf4ff, X, 32, -s - 6.23, 0.34, 13, 0.14);
        box(steel, X, 42, -s, 1.72, 3, 43);
        box(black, X, 44, -s, 2.53, 1, 43);
        for (let k = 0; k < 10; k++)
          box(metal, X, 3 + k * 3.8, -s - 6, 2.3, 0.6, 0.58);
        for (let k = 0; k < 4; k++)
          lit(0xd3edff, X - f * 3.6, 46, -s + 10 * k - 15, 4.2, 0.35, 8.85);
      }
      box(orange, x, 42, -s + 3.27, 18, 3.8, 0.46);
      label("BAY 0" + (2 * j + (d > 0 ? 2 : 1)), x, 42, -s + 3.53, 10.88, 3.42);
      box(black, x, 21, -s - 15, 19, 42, 2);
      for (let k = 0; k < 8; k++) {
        box(metal, x, 3 + k * 5, -s - 13.9, 18, 4.73, 0.5);
        lit(0x89d6ff, x, 5 + k * 5, -s - 13.59, 13, 0.11, 0.17);
      }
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
      const glow = new T.PointLight(0xffdfb0, 430, 36, 1.75);
      glow.position.set(x, 4, -s + 7);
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
  let jams, phase;
  function tick(t) {
    for (const [j, s] of stations.entries())
      for (const d of [-1, 1]) {
        const x = bend(s) + d * 19.5;
        const id = 2 * j + (d > 0 ? 1 : 0),
          u = (t * 0.074 + 0.657 + id * 0.183) % 1,
          drop = 8.5 * (1 - smooth(u, 0.06, 0.34) + smooth(u, 0.84, 0.99)),
          z = -s;
        const top = walker(id, x, z, drop, t);
        const release = smooth(u, 0.36, 0.45) * (1 - smooth(u, 0.73, 0.82));
        const hook = top + 0.32 + release * 9;
        // Telescopic lifting carriage: the spreader unlocks only after touchdown.
        box(black, x, 42, z, 16, 2.7, 6);
        box(orange, x, 40.35, z, 13, 1.1, 5);
        box(orange, x, hook, z, 13, 1.1, 4);
        for (const f of [-1, 1]) {
          const X = x + f * (5.6 + release * 2.2);
          box(black, x + f * 2.8, (40 + hook) / 2, z, 1.34, 40 - hook, 1.45);
          box(steel, x + f * 2.8, 38.45, z, 1.94, 3, 2.12);
          box(metal, X, hook - 1, z, 1.22, 3.11, 4.61);
          box(orange, X - f * 0.48, hook - 2.57, z, 2.2, 0.72, 4.3);
          for (const side of [-1, 1]) {
            limb(
              "rod",
              black,
              new V(x + f * 6.9, 41, z + side * 2),
              new V(X, hook, z + side * 2),
              0.17,
            );
            part(
              "rod",
              steel,
              X,
              hook,
              z + side * 2.28,
              1.22,
              0.42,
              1.22,
              PI / 2,
            );
            lit(0xffdd88, x + f * 4.6, hook, z + side * 2.1, 1.14, 0.24, 0.2);
          }
          // Opposed servo arms on the assembly plinth. Solve the elbow from
          // two fixed-length links for a welding pass along the chest seam.
          const q = t * 1.55 + id + f,
            base = new V(x + f * 7.4, 5, z + 10.35),
            tip = new V(
              f * (1.77 + 0.53 * sin(q)),
              2.53 + 0.62 * cos(q),
              5.34 - 0.16 * cos(q),
            )
              .applyAxisAngle(new V(0, 1, 0), 0.16 * sin(t * 0.93 + id))
              .add(new V(x, 18.18, z));
          tip.lerp(new V(x + 8.6 * f, 16, z + 10), 1 - release);
          const wrist = tip.clone().add(new V(0.55 * f, 0.45, 2.24)),
            axis = wrist.clone().sub(base),
            len = axis.length();
          axis.normalize();
          const normal = new V(f * 0.86, 0, 0.5);
          normal.addScaledVector(axis, -axis.dot(normal)).normalize();
          const joint = base
            .clone()
            .lerp(wrist, 0.5)
            .addScaledVector(
              normal,
              Math.sqrt(Math.max(0, 100 - len * len * 0.25)),
            );
          const enamel = j % 2 ? 0xb53520 : 0x285898;
          part("rod", black, base.x, 3, z + 10.35, 4.65, 4.45, 4.65);
          part("rod", enamel, base.x, 4.2, z + 10.35, 4.3, 1.72, 4.3);
          for (const [a, b] of [
            [base, joint],
            [joint, wrist],
          ]) {
            limb("box", enamel, a, b, 1.85, 2.21);
            const v = new V(f * 1.16, 0, 0),
              A = a.clone().add(v),
              B = b.clone().add(v);
            limb("rod", steel, A, B, 0.42);
            limb("rod", black, A, A.clone().lerp(B, 0.57), 0.74);
          }
          for (const a of [base, joint, wrist]) {
            part("rod", black, ...a, 3.18, 2.9, 3.18, 0, 0, PI / 2);
            part("rod", enamel, ...a, 2.62, 3.21, 2.62, 0, 0, PI / 2);
            part("rod", steel, ...a, 1.41, 3.42, 1.41, 0, 0, PI / 2);
          }
          limb("rod", steel, wrist, tip, 0.56);
          limb("rod", black, wrist, wrist.clone().lerp(tip, 0.69), 1.24);
          const hose = joint.clone().add(new V(f * 1.5, 2, 1));
          for (const v of [base, wrist]) {
            const elbow = hose
              .clone()
              .lerp(v, 0.48)
              .add(new V(f * 0.65, -1.3, 0));
            limb("rod", black, hose, elbow, 0.28);
            limb("rod", black, elbow, v, 0.28);
          }
          if (release > 0.96 && sin(11 * q) > -0.64) {
            lit(0xb9faff, ...tip, 0.71, 0.68, 0.72);
            for (let n = 0; n < 38; n++) {
              const age = (n / 38 + t * 1.81) % 1;
              lit(
                n % 3 ? light : 0xd4faff,
                tip.x + age * 3.4 * sin(n * 7),
                tip.y + age * 2 * cos(n) - age * age * 8,
                tip.z + age * 4.3 * Math.abs(cos(n * 5)),
                0.063,
                0.39,
                0.07,
                0,
                n,
                n,
              );
            }
          }
        }
      }
    // A slewing stores crane beside each transfer floor, with nested jib,
    // moving counterweight, two reeved lines and a suspended lifting beam.
    for (let n = 1; n <= 3; n++) {
      const f = n % 2 ? 1 : -1,
        x = 56 * f,
        z = -130 * n,
        a = t * 0.37 + n,
        theta = (f > 0 ? -0.5 : 0.5) * PI + 0.43 * sin(a),
        y = 25 + 4 * cos(a * 0.86),
        len = 21 + 6 * sin(a * 0.73),
        height = 10 + 3 * sin(a * 1.3);
      pose(new V(x, -22, z), 0);
      part("rod", black, 0, 10, 0, 9, 20, 9);
      part("rod", orange, 0, 21, 0, 8, 3, 8);
      part("rod", metal, 0, 23, 0, 7, 1, 7);
      pose();
      pose(new V(x, 1, z), theta);
      box(orange, 0, 16, 0, 5, 32, 4);
      box(black, 0, 16, 2.1, 3, 31, 0.5);
      for (const d of [-1, 1]) {
        box(steel, 1.52 * d, 16, 2.4, 0.35, 32, 0.42);
        limb("rod", black, new V(d, 31, 0), new V(d, y + 1, len - 1), 0.12);
        box(black, d * 1.34, y, -8, 2.46, 5, 4);
        box(steel, d * 1.34, y, -8, 2.53, 0.5, 4.2);
        box(steel, d * 1.22, y, len * 0.5, 0.57, 1.44, len);
        box(black, d * 1.22, y, len * 0.5, 0.63, 0.48, len);
        box(orange, d * 1.25, y, len, 2.22, 2.75, 3.66);
        part("rod", black, d * 1.25, y - height * 0.5, len, 0.14, height, 0.14);
        box(orange, d * 3.81, y - height - 0.66, len, 0.67, 2, 0.9);
        lit(light, d * 1.39, y + 0.93, len + 1.92, 0.48, 0.53, 0.2);
      }
      box(orange, 0, y, 1, 5.67, 3.2, 16);
      box(metal, 0, y - height, len, 8, 0.8, 1.36);
      for (let j = 0; j < 7; j++) box(black, 0, y + 1.63, j, 5.68, 0.08, 0.35);
      pose();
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
      const x = bend(s) + (i % 8 < 4 ? 19.5 : -19.5);
      return [
        new V(x, 17, -s),
        i % 8 < 4 ? new V(-6, -7, 45) : new V(8, 14, 46),
      ];
    },
  };
}
