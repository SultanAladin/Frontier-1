import { assembly, signage } from "./forge.js";
import * as T from "three";
import { V, PI, sin, cos, smooth } from "./expedition.js";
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
  const stations = [65, 195, 325, 455],
    centers = [-6, 12, -11, 4],
    junction = [0, -25, 24, -23, 0];
  const halls = ["HANGAR", "CASTING", "FRAME FIT", "TEST CELL"];
  const bay = (j, d) => [
    centers[j] + d * 21,
    stations[j] + d * [6, -7, 7, -6][j],
  ];
  // Routes diverge around fixed work islands. All traffic shares a slab,
  // with alternating cross-aisles instead of elevated belt-like ribbons.
  function road(lane, s) {
    const j = Math.max(0, Math.min(3, Math.floor(s / 130))),
      u = s - 130 * j;
    const x = centers[j] + lane * 42;
    return (
      x +
      (junction[j] - x) * (1 - smooth(u, 0, 32)) +
      (junction[j + 1] - x) *
        smooth(u, j === 3 ? 102 : 105, j === 3 ? 120 : 128)
    );
  }
  box(black, 0, -1, -260, 184, 1.8, 600);
  for (let row = -3; row < 47; row++)
    for (let col = -7; col <= 7; col++) {
      const x = col * 12,
        z = -row * 12;
      box(
        (row + col) % 2 ? 0x45505a : 0x414d57,
        x,
        -0.35,
        z,
        11.95,
        0.7,
        11.95,
      );
      for (const f of [-1, 1])
        box(black, x + f * 5.35, 0.005, z + 5.36, 0.51, 0.018, 0.19);
    }
  for (let j = 0; j < 4; j++) {
    const z = -stations[j],
      X = centers[j];
    for (const d of [-1, 1]) {
      const [x, s] = bay(j, d);
      for (const f of [-1, 1]) {
        box(light, x + 11 * f, 0.02, -s, 0.18, 0.04, 46);
        box(light, x, 0.02, -s + 23 * f, 22, 0.04, 0.18);
      }
      for (let n = -4; n <= 4; n++) {
        box(black, x + 12 * d, 0.018, -s + 5 * n, 1.37, 0.036, 4.85);
        lit(0x9fdcff, x + 12 * d, 0.05, -s + 5 * n, 0.23, 0.04, 3.5);
      }
      // Inspection offices and spare actuator cradles on the outer wall.
      const wall = d * 77;
      box(black, wall, 8, z + 36, 26, 16, 19);
      box(steel, wall, 14, z + 36, 26.5, 1, 20);
      for (let n = -3; n <= 3; n++) {
        box(0x234756, wall + n * 3.35, 10, z + 45.6, 3, 5, 0.3);
        lit(0x9cefff, wall + n * 3.35, 12.33, z + 45.8, 2.8, 0.18, 0.1);
      }
      for (let n = 0; n < 5; n++) {
        const q = z - 24 - n * 5;
        box(orange, wall, 1, q, 21, 2, 3.8);
        part("rod", steel, wall, 3.6, q, 3.7, 18, 3.7, 0, 0, PI / 2);
        for (const f of [-1, 1])
          part("rod", black, wall + f * 6, 3.6, q, 4.2, 1.5, 4.2, 0, 0, PI / 2);
      }
    }
    label(halls[j], X, 0.048, z + 26, 15, 5, true);
    if (!j) continue;
    // Full-height fire partitions with one offset opening into the next shop.
    const opening = junction[j],
      wallZ = -j * 130;
    for (const d of [-1, 1]) {
      const end = opening + d * 17,
        w = 92 - d * end,
        mid = end + (d * w) / 2;
      box(black, mid, 27, wallZ, w, 55, 4);
      for (let n = 0; n < 6; n++) {
        box(metal, mid, 4.5 + 9 * n, wallZ, w - 0.6, 8.7, 4.5);
        box(steel, mid, 8 + 9 * n, wallZ, w - 0.6, 0.26, 4.9);
      }
      for (let n = 0; n < w - 3; n += 11) {
        const x = end + d * (n + 1.5);
        box(steel, x, 27, wallZ, 2.7, 54, 6.5);
        box(orange, x, 6, wallZ, 3, 12, 7);
        lit(0xbdeaff, x, 18, wallZ + 3.36, 0.42, 9, 0.22);
      }
    }
    box(metal, opening, 37, wallZ, 35, 36, 5);
    label(halls[j], opening, 24, wallZ + 2.55, 22, 7);
    lit(0xfbdd98, opening, 18.8, wallZ, 31, 0.34, 2);
  }
  // Stepped barrel vault: the service gallery, gutters, knee braces and
  // glazed ridge share the same cross-section, including at the end walls.
  const roof = [
    [91, 35],
    [77, 49],
    [59, 58],
    [21, 65],
    [13, 69],
    [0, 69],
  ];
  for (let j = 0; j < 19; j++)
    for (const d of [-1, 1]) {
      const z = 28 - j * 32;
      for (let k = 0; k < 5; k++) {
        const [x, y] = roof[k],
          [X, Y] = roof[k + 1],
          a = new V(d * x, y, z),
          b = new V(d * X, Y, z);
        const span = (v, w, depth, thick, color) => {
          const delta = w.clone().sub(v);
          box(
            color,
            ...v.clone().lerp(w, 0.5),
            delta.length() + 0.3,
            thick,
            depth,
            0,
            0,
            Math.atan2(delta.y, delta.x),
          );
        };
        span(a, b, 32.1, 0.92, black);
        for (let n = 0; n < 4; n++) {
          const A = a.clone().lerp(b, n * 0.25),
            B = a.clone().lerp(b, (n + 1) * 0.25);
          A.y -= 0.65;
          B.y -= 0.65;
          if (k === 4 && j % 4 !== 0) {
            for (let l = -2; l <= 2; l++)
              lit(0xb6d9ee, (A.x + B.x) / 2, A.y, z + 5.6 * l, 2.91, 0.3, 5.18);
          } else span(A, B, 31.5, 0.36, n % 2 ? 0x24333e : 0x1b2834);
          A.z = B.z = z + 15;
          A.y -= 1;
          B.y -= 3.3;
          span(A, B, 0.68, 0.59, metal);
          A.y -= 2.3;
          B.y += 2.3;
          span(A, B, 0.67, 0.56, metal);
        }
        a.z = b.z = z + 15;
        for (const dy of [1.3, 3.62])
          span(
            a.clone().add(new V(0, -dy, 0)),
            b.clone().add(new V(0, -dy, 0)),
            1.54,
            0.79,
            steel,
          );
        if (k < 4) {
          box(metal, d * X, Y - 3, z, 2.62, 3.7, 32);
          box(black, d * X, Y - 5, z, 3.34, 0.7, 32);
          if (k === 2) lit(0xe4f6ff, d * X, Y - 5.4, z, 1.29, 0.23, 19);
        }
      }
      for (const x of [31, 35, 39]) {
        part(
          "rod",
          x === 35 ? 0x986340 : metal,
          d * x,
          55,
          z,
          1.84,
          32,
          1.84,
          PI / 2,
        );
        for (const n of [-12, 0, 12])
          part("rod", steel, d * x, 55, z + n, 2.16, 0.55, 2.16, PI / 2);
      }
      for (const n of [-10, 10])
        limb(
          "box",
          black,
          new V(d * 35, 54, z + n),
          new V(d * 35, 62, z + n),
          0.48,
        );
      box(metal, d * 80, 21, z + 15, 5, 46, 5);
      box(black, d * 80, 39, z + 15, 6.8, 4.45, 7.1);
    }
  for (const z of [44, -559]) {
    box(metal, 0, 32, z, 185, 72, 2);
    box(black, 0, 18, z + Math.sign(-z) * 1.2, 49, 36, 1);
    for (let j = 0; j < 15; j++)
      box(steel, 0, 1 + j * 2.3, z + Math.sign(-z) * 2, 47, 2.11, 0.56);
  }
  for (let j = 0; j < 37; j++) {
    const z = 28 - j * 16;
    for (const d of [-1, 1]) {
      box(metal, d * 92, 17, z, 2, 80, 16);
      for (let n = 0; n < 5; n++) {
        box(black, d * 90.6, 9 * n - 5, z, 0.8, 8.82, 15.88);
        box(steel, d * 90, 9 * n - 5, z, 0.52, 7.55, 13.8);
        box(metal, d * 89.6, 9 * n - 5, z, 0.37, 7.27, 13.5);
        if (n % 2 === 0) lit(0xaddef6, d * 89.3, 9 * n - 3, z, 0.22, 0.37, 10);
      }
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
      }
      for (let k = -4; k <= 4; k++)
        box(orange, d * 70, 17, z + k * 1.8, 0.14, 2, 0.14);
      box(orange, d * 70, 18, z, 0.15, 0.15, 16);
    }
  }

  for (const j of stations.keys()) {
    for (let d of [-1, 1]) {
      const [x, s] = bay(j, d);
      if (j === 1) {
        // Casting pit and extraction hood; no duplicate walker in the hot shop.
        for (const f of [-1, 1]) {
          box(black, x + f * 8, 16, -s, 2, 32, 24);
          box(orange, x + f * 8, 7, -s + 12, 2, 14, 1);
          for (let n = 0; n < 8; n++)
            part("rod", steel, x + f * 7, 34, -s - 10 + 3 * n, 1.35, 27, 1.35);
        }
        box(black, x, 31, -s, 20, 7, 28);
        box(metal, x, 2, -s, 15, 4, 19);
        lit(0xff8425, x, 4.1, -s, 13, 0.45, 17);
        for (let k = 0; k < 7; k++)
          box(black, x, 5, -s - 8 + k * 2.66, 15, 0.64, 0.46);
        const heat = new T.PointLight(0xff6821, 1800, 48, 1.68);
        heat.position.set(x, 9, -s);
        scene.add(heat);
        continue;
      }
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
      const glow = new T.PointLight(0xffedc2, 260, 36, 1.78);
      glow.position.set(x, 4, -s + 7);
      scene.add(glow);
      if (j === 3) {
        for (const d of [-1, 1]) {
          box(black, x + d * 11, 16, -s - 6, 2, 32, 3);
          lit(0x71cfff, x + d * 11, 16, -s - 4.4, 0.43, 30, 0.2);
        }
        continue;
      }
      for (const f of [-1, 1]) {
        const X = x + f * 10;
        box(black, X, 11, -s - 8, 1.92, 66, 3);
        box(steel, X, 24, -s - 6.4, 1.34, 39, 0.23);
        box(orange, X, 7, -s - 6.1, 2, 14, 0.5);
        lit(0xcaf4ff, X, 32, -s - 6.23, 0.34, 13, 0.14);
        for (const offset of [-14, 14]) {
          box(black, X, 50, -s + offset, 1.3, 11, 1.3);
          box(steel, X, 55, -s + offset, 23, 1.6, 2);
        }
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
    }
  }
  function tick(t) {
    for (const j of stations.keys())
      for (const d of [-1, 1]) {
        const [x, s] = bay(j, d);
        const id = 2 * j + (d > 0 ? 1 : 0),
          u = (t * 0.074 + 0.657 + id * 0.183) % 1,
          drop = 8.5 * (1 - smooth(u, 0.06, 0.34) + smooth(u, 0.84, 0.99)),
          z = -s;
        if (j === 1) {
          const y = 17 + 7 * sin(t * 0.79 + d);
          part("rod", steel, x, (y + 29) / 2, z, 3, 29 - y, 3);
          part("rod", metal, x, y, z, 10, 5, 10);
          part("rod", orange, x, y - 2, z, 10.3, 0.72, 10.3);
          continue;
        }
        const top = walker(id, x, z, j === 2 ? drop : 0, t);
        if (j === 3) {
          const y = 17 + 15 * sin(t * 1.15 + d);
          lit(0x64cffa, x, y, z - 5, 22, 0.23, 0.25);
          for (const f of [-1, 1]) box(steel, x + f * 11, y, z - 4, 2, 2, 2);
          continue;
        }
        if (j === 0) continue;
        const release = smooth(u, 0.36, 0.45) * (1 - smooth(u, 0.73, 0.82));
        const hook = top + 0.32 + release * 6;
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
              f * (1.49 + 0.29 * sin(q)),
              2.53 + 0.62 * cos(q),
              5.16 - 0.07 * cos(q),
            ).add(new V(x, 20.63, z));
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
        x = 71 * f,
        z = -130 * n + 10,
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
    // Paired forming presses, with moving platens constrained to the
    // four polished guide rods. The die closes on a stationary blank.
    for (const j of [1])
      for (const d of [-1, 1]) {
        const [X, S] = bay(j, d),
          x = X,
          z = -S - 27;
        const lift = 8 * smooth(cos(t * 1.38 + j * 1.74 + d), -0.7, 0.74);
        pose(new V(x, 0, z));
        box(black, 0, 1, 0, 16, 2, 9);
        box(steel, 0, 2.33, 0, 11, 0.66, 6);
        for (const f of [-1, 1])
          for (const r of [-1, 1]) {
            const u = 6.37 * f,
              v = 3.2 * r;
            part("rod", steel, u, 9, v, 0.88, 16, 0.88);
            part("rod", orange, u, 4.12 + lift, v, 1.62, 2.62, 1.62);
            part("rod", black, u, 2, v, 1.84, 1.33, 1.84);
          }
        box(metal, 0, 17, 0, 16, 3.1, 9);
        box(orange, 0, 4.26 + lift, 0, 14.6, 2.14, 7.86);
        box(black, 0, 2.99 + lift, 0, 11, 0.41, 6.5);
        box(j === 0 ? 0xff6836 : steel, 0, 2.72, 0, 9, 0.15, 5);
        for (const f of [-1, 1]) {
          part(
            "rod",
            steel,
            3 * f,
            10.5 + lift * 0.5,
            0,
            2.4,
            10.6 - lift,
            2.4,
          );
          part("rod", black, 3 * f, 16, 0, 3.54, 5, 3.54);
          for (let n = 0; n < 6; n++)
            box(
              black,
              f * (n + 1),
              4.28 + lift,
              3.96,
              0.44,
              1.84,
              0.1,
              0,
              0,
              0.45,
            );
        }
        lit(lift < 1 ? 0xff4123 : 0x69edd2, 0, 17, 4.58, 9, 0.23, 0.23);
        pose();
      }
    return `ASSEMBLY FLOOR · ${halls[Math.min(3, Math.floor(Math.max(...cars.map((c) => c.s)) / 130))]}`;
  }
  return {
    title: "THE FOUNDRY",
    reset() {
      for (const c of cars) {
        c.branch = Math.sign(c.i - 2);
        c.hall = 0;
        c.last = -1;
      }
    },
    start: (lane) => lane * 2.6,
    height: () => 0,
    path: (c, s) =>
      road(c.branch, s) + (c.i - 2) * 2 * (1 - smooth(s, 470, 505)),
    tick,
    drive(c) {
      const s = c.s;
      if (c.hall < 3 && s > stations[c.hall] + 65) {
        c.hall++;
        c.branch = ((c.i + c.hall) % 3) - 1;
      }
      const speed = 16;
      return {
        x: road(c.branch, s + 5) + (c.i - 2) * 2 * (1 - smooth(s, 470, 505)),
        speed,
      };
    },
    focus(i) {
      if (i % 9 === 8) return [new V(0, 52, -295), new V(-31, -34, 56)];
      const [x, s] = bay(i % 4, i % 8 < 4 ? 1 : -1);
      return [
        new V(x, 17, -s),
        i % 8 < 4 ? new V(-10, -10, 41) : new V(8, 14, 40),
      ];
    },
  };
}
