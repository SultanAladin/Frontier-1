import * as T from "three";
import {
  V,
  PI,
  sin,
  cos,
  random,
  clamp,
  smooth,
  precipitation,
} from "./expedition.js";
export function whiteout({ scene, cars, part, pose, limb, route }) {
  const snow = precipitation(scene, 21500, 0xffffff, 0.17),
    blue = 0x82bed7,
    white = 0xf0faff;
  const sea = new T.Mesh(
    new T.PlaneGeometry(480, 650).rotateX(-PI / 2),
    new T.MeshStandardMaterial({ color: 0x104c68, roughness: 0.35 }),
  );
  sea.position.set(0, -9, -165);
  scene.add(sea);
  const cells = [];
  // Clip jittered sites against their neighbours to create matching fracture faces.
  for (let j = 0; j < 27; j++)
    for (let i = -5; i <= 5; i++)
      cells.push({
        x: i * 16 + random() * 8 - 4,
        z: 28 - j * 16 + random() * 8 - 4,
      });
  const ice = new T.MeshPhysicalMaterial({
    color: 0x94d6f0,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    roughness: 0.25,
  });
  for (const a of cells) {
    let poly = [
      [-22, -22],
      [22, -22],
      [22, 22],
      [-22, 22],
    ];
    a.near = [];
    for (const b of cells) {
      const dx = b.x - a.x,
        dz = b.z - a.z,
        d = dx * dx + dz * dz;
      if (!d || d > 1400) continue;
      if (d < 495) a.near.push(b);
      const cut = ([x, z]) => dx * x + dz * z - d / 2,
        points = [];
      poly.forEach((p, i) => {
        const q = poly[(i + 1) % poly.length],
          u = cut(p),
          v = cut(q);
        if (u <= 0) points.push(p);
        if (u * v < 0)
          points.push([
            p[0] + ((q[0] - p[0]) * u) / (u - v),
            p[1] + ((q[1] - p[1]) * u) / (u - v),
          ]);
      });
      poly = points;
    }
    const outline = new T.Shape(
        poly.map(([x, z]) => new T.Vector2(x * 0.995, -z * 0.995)),
      ),
      g = new T.ExtrudeGeometry(outline, { depth: 0.85, bevelEnabled: false })
        .rotateX(-PI / 2)
        .translate(0, -0.85, 0);
    a.mesh = new T.Mesh(g, ice);
    scene.add(a.mesh);
    a.poly = poly;
  }
  const nearest = (x, z) => {
    let best = Infinity,
      w;
    for (const a of cells) {
      const d = (a.x - x) ** 2 + (a.z - z) ** 2;
      if (d < best) {
        best = d;
        w = a;
      }
    }
    return w;
  };
  for (let s of [-1, 1])
    for (let j = 0; j < 108; j++) {
      const z = 40 - j * 4,
        h = 15 + random() * 42;
      part(
        "stone",
        j % 3 ? blue : white,
        s * (74 + random() * 15),
        h * 0.21,
        z,
        30,
        h,
        31,
        random(),
        random(),
      );
      part("stone", white, s * 78, h * 0.49, z, 26, h * 0.5, 26);
    }
  for (const lane of [-2, 2])
    for (let j = 0; j < 32; j++) {
      const s = 88 + 3 * j,
        x = route(lane, s);
      for (let side of [-1, 1])
        part(
          "stone",
          blue,
          x + side * 9,
          4,
          -s,
          6,
          17,
          7,
          0.1,
          random(),
          side * 0.23,
        );
      part("stone", white, x, 12, -s, 24, 7, 9, 0, random() * 0.14);
      part("tip", white, x + sin(j) * 6, 8, -s, 1.4, 5, 1.4, PI);
    }
  for (let k = 0; k < 6; k++) {
    const x = (k % 2 ? 1 : -1) * (14 + 10 * (k % 3)),
      z = k < 2 ? -350 : -290;
    part("box", 0xcb542d, x, 4, z, 13, 6, 10);
    part("box", white, x, 7.2, z, 14, 0.7, 11);
    for (let j = -2; j <= 2; j++) {
      part("box", 0x223641, x + j * 2.4, 4, z + 5.1, 2, 2, 0.2);
      part("glow", 0xffd788, x + j * 2.4, 4, z + 5.22, 1.67, 1.57, 0.1);
    }
    part("rod", 0x36485b, x, 11, z, 0.26, 9, 0.26);
    part("glow", 0xff4822, x, 15.5, z, 0.48, 0.5, 0.48);
  }
  const whales = [0, 1, 2].map((i) => ({ p: new V(), i })),
    slides = [
      { s: 115, side: 1 },
      { s: 212, side: -1 },
    ],
    dark = 0x081a2a;
  function orca(w, t, angle, pitch) {
    pose(w.p, angle, 1, pitch);
    part("ball", dark, 0, 0, 0, 5.5, 5.7, 15);
    part("ball", white, 0, -1.38, 0.55, 4.7, 3.24, 12.4);
    part("ball", dark, 0, 0.05, 4.8, 5, 4.35, 6.8);
    part("ball", white, 0, -1.38, 5.87, 4, 1.39, 4.2);
    part("tip", dark, 0, 4, -0.9, 0.69, 5.9, 3.8, -0.31);
    const tail = 1.4 * sin(t * 3 + w.i);
    limb("tip", dark, new V(0, 0, -3), new V(0, tail, -12), 4.32);
    for (let s of [-1, 1]) {
      part("ball", white, s * 2.21, 0.71, 5, 0.54, 1.27, 2.42, -0.23, s * 0.21);
      part(
        "ball",
        dark,
        s * 3,
        -1.45,
        1.7,
        5,
        0.69,
        2.46,
        0,
        s * 0.54,
        -s * 0.36,
      );
      part("ball", dark, s * 1.7, tail, -10.94, 5, 0.54, 2, 0, s * 0.43);
    }
    pose();
  }
  let broken, breaches;
  function reset() {
    broken = breaches = 0;
    for (const a of cells) {
      a.damage = 0;
      a.age = -1;
      a.sink = false;
      a.mesh.position.set(a.x, 0, a.z);
      a.mesh.rotation.set(0, 0, 0);
    }
    for (const w of whales) {
      w.p.set((w.i - 1) * 32, -5, -9);
      w.hit = false;
      w.lock = null;
    }
  }
  function split(a) {
    if (a.age >= 0) return;
    a.age = 0;
    broken++;
    for (const n of a.near) n.damage += 0.33;
  }
  function tick(t, dt) {
    const storm = smooth(sin(t * 0.55 - 2), -0.45, 0.92);
    scene.fog.density = 0.007 + 0.026 * storm;
    snow(dt, 0.28 + 0.72 * storm, 7 + storm * 32);
    for (const w of whales) {
      const u = (t + w.i * 1.95) % 12,
        target =
          cars
            .filter((c) => !c.home)
            .sort(
              (a, b) => a.p.distanceToSquared(w.p) - b.p.distanceToSquared(w.p),
            )[0] || cars[2];
      if (u < 5 || u >= 8) {
        w.lock = null;
        w.hit = false;
        w.p.x = T.MathUtils.damp(w.p.x, target.p.x + 6 * sin(t + w.i), 1.9, dt);
        w.p.z = T.MathUtils.damp(w.p.z, target.p.z - 10, 3, dt);
        w.p.y = -5.3 + 0.45 * sin(t * 2);
      } else {
        if (!w.lock) {
          const group = cars.filter(
            (c) =>
              !c.home &&
              Math.abs(c.p.x - target.p.x) < 24 &&
              Math.abs(c.p.z - target.p.z) < 15,
          );
          w.lock = new V(
            group.reduce((sum, c) => sum + c.p.x, 0) / (group.length || 1),
            -5,
            target.p.z - 8,
          );
        }
        const v = (u - 5) / 3;
        w.p.lerp(w.lock, 1 - Math.exp(-dt * 5));
        w.p.y = -5 + 14 * sin(PI * clamp(v, 0, 1));
        if (v > 0.11 && !w.hit) {
          w.hit = true;
          breaches++;
          const a = nearest(w.p.x, w.p.z);
          split(a);
          a.sink = true;
          a.near.forEach(split);
          for (const c of cars) if (c.p.distanceTo(w.p) < 15) c.stun = 0.62;
        }
      }
      if (u > 5 && u < 8) {
        const age = u - 5;
        for (let k = 0; k < 58; k++) {
          const f = (age + k * 0.039) % 1,
            rad = 3 + f * 6;
          part(
            "ball",
            white,
            w.p.x + rad * sin(k),
            f * (1 - f) * (8 + (k % 21)),
            w.p.z + rad * cos(k),
            0.44,
            0.7,
            0.44,
          );
        }
      }
      orca(
        w,
        t,
        PI + 0.21 * sin(t),
        u > 5 && u < 8 ? -1.12 * cos(((u - 5) * PI) / 3) : 0,
      );
    }
    for (const a of cells) {
      if (a.damage >= 1) split(a);
      if (a.age >= 0) {
        a.age += dt;
        const f = smooth(a.age, 0, 2);
        a.mesh.position.set(
          a.x + f * (3 * sin(a.z) + sin(t)),
          f * (0.62 * sin(t + a.x) - (a.sink ? 5.4 : 0.58)),
          a.z + f * 2 * cos(a.x),
        );
        a.mesh.rotation.set(
          f * 0.11 * sin(a.z + t),
          f * 0.15 * sin(a.x),
          f * 0.12 * cos(t + a.z),
        );
      }
      if (a.damage > 0.16 || a.age >= 0) {
        const p = a.mesh.position;
        for (const [x, z] of a.poly.slice(0, a.age >= 0 ? 5 : 3)) {
          let prev = p.clone();
          prev.y += 0.08;
          for (let j = 1; j <= 3; j++) {
            const q = new V(
              p.x + (x * j) / 3 + 0.45 * sin(j + x),
              p.y + 0.08,
              p.z + (z * j) / 3,
            );
            limb("box", white, prev, q, 0.084);
            prev = q;
          }
        }
      }
    }
    for (const b of slides) {
      b.f = smooth(t, b.s / 15 - 2.9, b.s / 15 - 0.25);
      for (let j = 0; j < 52; j++)
        part(
          "stone",
          white,
          b.side * (78 - b.f * (51 + (j % 13))),
          (1 - b.f) * 31 + b.f * 2 * sin(j) ** 2,
          -b.s + 9 * sin(j * 3),
          10,
          8,
          7,
          t * (1 - b.f) + j,
          j,
        );
    }
    return `${broken} FLOES · ${breaches} BREACHES · ${storm > 0.7 ? "WHITEOUT" : "FLURRIES"}`;
  }
  return {
    title: "WHITEOUT",
    reset,
    tick,
    height: (x, z) => {
      const a = nearest(x, z);
      return Math.max(
        -1.25,
        a.mesh.position.y +
          (x - a.x) * a.mesh.rotation.z -
          (z - a.z) * a.mesh.rotation.x,
      );
    },
    drive(c, t, dt) {
      const a = nearest(c.p.x, c.p.z);
      a.damage += dt * 1.12;

      let x = route(c.lane, c.s + 6);
      for (const b of slides)
        if (b.f > 0.04 && c.s > b.s - 38 && c.s < b.s + 13 && x * b.side > 3)
          x = -b.side * (6 + c.i * 2);
      return {
        x,
        speed: a.age >= 0 ? 10 : 15,
        lift: a.age >= 0 ? 1.8 * sin(PI * Math.min(1, a.age)) : 0,
      };
    },
    focus(i) {
      return [whales[i % 3].p, new V(13, 9, 13)];
    },
  };
}
