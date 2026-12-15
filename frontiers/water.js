import * as T from "three";
import {
  V,
  point,
  cos,
  sin,
  PI,
  abs,
  random,
  clamp,
  sm,
  forest,
  hut,
  water,
  curve,
  dust,
} from "./nature.js";
const dark = 0x17292e,
  steel = 0x657881,
  gold = 0xe39b34,
  cyan = 0x71faff;
export function blackwater(e) {
  const {
    scene,
    stations,
    path,
    watch,
    ball,
    part,
    box,
    pose,
    limb,
    nearest,
    hit,
    event,
  } = e;
  const terrain = (x, s) =>
      -1.55 +
      0.97 * sin(0.13 * x + 0.053 * s) +
      0.86 * cos(0.18 * x - 0.097 * s) +
      0.5 * sin(0.31 * x + 0.19 * s),
    surface = water(scene, 0x25483a, 0.78, 0);
  forest(e, terrain, "mangrove", 520);
  const snakes = [],
    logs = [],
    beasts = [];
  for (let i = 0; i < 180; i++) {
    const s = i * 6,
      x = e.center(s) + (i % 2 ? 1 : -1) * (i % 4 < 2 ? 30 : 53) + random() * 5,
      y = terrain(x, s),
      h = 10 + random() * 13;
    part("rod", 0x493126, x, y + h / 2, -s, 2.6, h, 2.6);
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9 + i,
        r = 4 + random() * 4;
      const b = point(x + sin(a) * r, y - 1, s + cos(a) * r);
      const q = point(x + sin(a) * r * 0.64, y + 4, s + cos(a) * r * 0.64);
      limb("rod", 0x5c412c, point(x, y + 6, s), q, 0.85);
      limb("rod", 0x533525, q, b, 0.65);
      e.rock(
        0x395729,
        x + 4 * sin(a),
        h + y,
        -s + 4 * cos(a),
        10,
        5,
        9,
        0.2,
        a,
      );
      part(
        "rod",
        0x43502c,
        x + 5 * sin(a),
        y + h - 4,
        -s + 5 * cos(a),
        0.12,
        9,
        0.13,
        0.08,
      );
    }
    if (i % 9 === 0) snakes.push({ p: point(x, 0, s), reach: 0 });
  }
  for (let i = 0; i < 1250; i++) {
    const x = random() * 145 - 72,
      s = random() * 1090;
    for (let k = 0; k < 4; k++)
      part(
        "leaf",
        k % 2 ? 0x637932 : 0x3a632e,
        x + sin(k) * 0.6,
        terrain(x, s) + 1,
        -s + 0.56 * cos(k),
        0.45,
        2.9,
        0.19,
        0.52,
        k,
      );
  }
  for (const [i, s] of stations.entries()) {
    const side = i % 2 ? 1 : -1;
    for (let j = 0; j < 4; j++) {
      const x = e.center(s) + side * 58,
        z = s + j * 14;
      hut(e, x, 2, z, 0x826548, 0x49352c);
      box(0x66402a, x, 1.8, -z, 15, 0.36, 14);
      for (let d of [-1, 1])
        for (let f of [-1, 1])
          part("rod", 0x493022, x + d * 6, -0.7, -z + f * 5, 0.54, 6, 0.54);
    }
    for (let j = 0; j < 6; j++)
      logs.push({
        p: point(path((j % 5) - 2, s), 0, s + j * 2),
        spin: random(),
        v: 0,
      });
    for (let j = 0; j < 5; j++) {
      const hippo = i % 3 === 2,
        home = point(path(j - 2, s + 17), 0, s + 17);
      beasts.push({
        home,
        p: home.clone(),
        hippo,
        yaw: 0,
        cd: 0,
        active: false,
        jaw: 0,
      });
    }
  }
  watch(beasts[2].p);
  watch(snakes[2].p);
  watch(beasts[12].p);
  let tide = 0,
    count;
  return {
    terrain,
    height: (x, s) => Math.max(tide, terrain(x, s)),
    reset() {
      count = 0;
      for (const b of beasts) {
        b.p.copy(b.home);
        b.active = false;
        b.cd = b.jaw = 0;
      }
      for (const a of snakes) a.reach = 0;
      for (const l of logs) l.v = 0;
    },
    tick(t, dt) {
      tide = 0.86 * sin(t * 0.37);
      surface(t, tide);
      for (const log of logs) {
        const p = log.p;
        p.y = tide + 0.23;
        const c = nearest(p, 3.5);
        if (c) {
          log.v = 3;
          c.rise = 0.7;
          c.tilt = 0.22 * sin(log.spin);
        }
        log.spin += dt * log.v;
        log.v *= Math.exp(-1.7 * dt);
        pose(p, 0.52 * sin(p.x), 1, 0, log.spin);
        part("rod", 0x57412c, 0, 0, 0, 1.13, 7, 1.13, PI / 2);
        part("rod", 0xbe9964, 0, 0, 3.54, 0.88, 0.12, 0.88, PI / 2);
        box(0x382b21, 0.45, 0.25, 0, 0.22, 0.21, 6);
        pose();
      }
      for (const a of snakes) {
        const p = a.p,
          c = nearest(p, 15);
        a.reach = T.MathUtils.damp(a.reach, c ? 1 : 0, 3.7, dt);
        if (!a.head) a.head = p.clone().add(new V(1, 7, 0));
        const dest = c ? c.p : p.clone().add(new V(2, 7, 1));
        a.head.lerp(dest, 1 - Math.exp(-dt * 5));
        const points = [];
        for (let j = 0; j <= 28; j++) {
          const u = j / 28,
            ang = u * 13 + t * 0.32;
          points.push(
            new V(p.x + 1.59 * cos(ang), 13 - 6 * u, p.z + 1.59 * sin(ang)),
          );
        }
        points.push(
          a.head
            .clone()
            .lerp(points.at(-1), 0.52)
            .add(new V(0, 1.44, 1.22)),
          a.head,
        );
        curve(e, "rod", 0x77733d, points, 0.87, 0.49, 46, (q, f, d, j) => {
          if (j % 3 === 0) ball(0x352d1b, ...q, d * 1.06, d * 1.06, d * 1.06);
        });
        ball(0x576229, ...a.head, 1.27, 0.8, 1.68);
        for (let d of [-1, 1])
          ball(
            0xffbb27,
            a.head.x + 0.46 * d,
            a.head.y + 0.2,
            a.head.z + 0.38,
            0.22,
            0.2,
            0.2,
          );
        if (c && c.p.distanceTo(a.head) < 2 && hit(c, 1.27, "coil")) count++;
      }
      for (const [i, b] of beasts.entries()) {
        const { p, hippo } = b;
        if (!b.active && nearest(b.home, hippo ? 24 : 17)) {
          for (let j = i - (i % 5); j < i - (i % 5) + 5; j++)
            beasts[j].active = true;
          event("rush");
        }
        const c = b.active ? nearest(p, 45) : null;
        b.cd -= dt;
        const dest = c && b.cd <= 0 ? c.p : b.home,
          delta = dest.clone().sub(p);
        delta.y = 0;
        const d = delta.length(),
          angle = Math.atan2(delta.x, delta.z);
        if (d > 0.4)
          b.yaw += clamp(
            Math.atan2(sin(angle - b.yaw), cos(angle - b.yaw)),
            -dt * 2.7,
            dt * 2.7,
          );
        if (d > 2) {
          const v =
            dt * (c ? (hippo ? 19 : 16) : 6) * Math.max(0, cos(angle - b.yaw));
          p.x += sin(b.yaw) * v;
          p.z += cos(b.yaw) * v;
        }
        p.y = Math.max(
          terrain(p.x, -p.z),
          tide - (hippo ? 0.45 : c ? 0.21 : 0.95),
        );
        b.jaw = T.MathUtils.damp(b.jaw, c && d < 10 && b.cd < 0 ? 1 : 0, 7, dt);
        if (c && d < 5 && b.cd <= 0) {
          if (hit(c, 1.2, hippo ? "charge" : "snap")) count++;
          b.cd = 3.2;
        }
        if (hippo && c)
          for (const l of logs) if (l.p.distanceTo(p) < 5) l.v = 7;
        pose(p, b.yaw);
        const hide = hippo ? 0x665459 : 0x465037;
        if (hippo) {
          ball(hide, 0, 2.3, 0, 5, 4.8, 7.7);
          for (let f of [-1, 1])
            for (let s of [-1, 1]) {
              part(
                "rod",
                hide,
                s * 1.43,
                1,
                f * 1.94,
                1.34,
                2,
                1.34,
                c ? 0.32 * sin(t * 10 + f * s * 1.57) : 0,
              );
              ball(hide, s * 1.28, 4, 3.3, 0.67, 0.74, 0.7);
            }
        } else {
          ball(hide, 0, 0.23, 0, 3, 1.8, 8.3);
          curve(
            e,
            "rod",
            hide,
            [
              new V(0, 0.22, -2),
              new V(sin(t * 4 + i), 0, -5),
              new V(2 * sin(t * 4 + i - 2), 0, -9),
            ],
            1.97,
            0.11,
            9,
          );
          for (let j = -5; j <= 4; j++)
            for (let s of [-1, 1])
              part(
                "tip",
                0x293628,
                s * 0.51,
                1.03 - 0.02 * j * j,
                j * 0.65,
                0.56,
                0.46,
                0.72,
                -0.4,
              );
        }
        const y = hippo ? 2.97 : 0.52,
          w = hippo ? 3.82 : 2.36;
        ball(hide, 0, y, 3.62, w, w * 0.62, 3.2);
        ball(hide, 0, y, 5, w * 0.86, w * 0.43, 3.4);
        ball(
          0x937663,
          0,
          y - 0.64 - b.jaw * 0.84,
          5,
          w * 0.82,
          0.67,
          3.44,
          b.jaw * 0.57,
        );
        for (let side of [-1, 1]) {
          ball(0x121511, side * w * 0.36, y + w * 0.21, 3.92, 0.39, 0.37, 0.48);
          for (let j = 0; j < 6; j++)
            part(
              "tip",
              0xf3e4bf,
              side * w * 0.33,
              y - 0.35,
              4 + j * 0.37,
              0.19,
              0.46,
              0.18,
              PI,
            );
        }
        pose();
      }
      return `${tide > 0 ? "HIGH" : "LOW"} WATER · ${count} AMBUSHES`;
    },
    risk: (l, s) => (terrain(path(l, s), s) > tide ? 0.7 : 0),
    drive(c) {
      const dry = terrain(c.p.x, c.s) > tide - 0.17;
      if (dry) c.drag = 0.61;
      else if (abs(c.p.x - centerAt(c.s)) > 44) c.drag = 0.8;
    },
  };
  function centerAt(s) {
    return e.center(s);
  }
}
export function kraken(e) {
  const {
      scene,
      path,
      stations,
      box,
      part,
      ball,
      glow,
      watch,
      pose,
      hit,
      nearest,
      limb,
    } = e,
    waves = water(scene, 0x184963, 0.65, 0);
  const rigs = stations.map((s, i) => ({ s, x: path(0, s), angle: 0, i }));
  for (const { x, s, i } of rigs) {
    for (let d of [-1, 1]) {
      const X = x + 31 * d;
      box(steel, X, 6, -s, 26, 1.7, 46);
      for (const side of [-1, 1]) {
        for (let n = -5; n <= 5; n++)
          box(gold, X + side * 12.7, 8.1, -s + n * 4, 0.16, 2.2, 0.16);
        box(gold, X + side * 12.7, 9.2, -s, 0.17, 0.16, 44);
        for (let k = 0; k < 5; k++) {
          const y = -27 + k * 6;
          limb(
            "rod",
            steel,
            point(X - 9, y, s + 16 * side),
            point(X + 9, y + 6, s + 16 * side),
            0.57,
          );
          limb(
            "rod",
            steel,
            point(X + 9, y, s + 16 * side),
            point(X - 9, y + 6, s + 16 * side),
            0.57,
          );
        }
        for (let q of [-1, 1]) {
          part("rod", gold, X + q * 9, -16, -s + side * 16, 2.37, 46, 2.37);
          glow(cyan, X + q * 9, -5, -s + side * 16, 2.5, 0.36, 2.5);
        }
        for (let k = 0; k < 4; k++)
          part(
            "rod",
            k % 2 ? gold : steel,
            X + side * 11,
            8 + k * 0.91,
            -s,
            0.76,
            41,
            0.76,
            PI / 2,
          );
      }
      box(gold, X, 7, -s, 26, 0.32, 46);
      for (let f of [-1, 1]) {
        part("rod", dark, X + 9 * f, 2, -s + 16 * f, 2.7, 2, 2.7);
        limb(
          "box",
          steel,
          point(X - 9, -13, s + 16 * f),
          point(X + 9, 6, s + 16 * f),
          0.76,
        );
      }
      box(i % 2 ? 0xd56d30 : 0xe6ddd1, X, 11, -s + 10, 15, 8, 14);
      for (let k = -3; k <= 3; k++)
        box(dark, X + k * 1.97, 12, -s + 17.1, 1.65, 2, 0.22);
      for (let j = 0; j < 4; j++) {
        const u = j % 2 ? 1 : -1,
          v = j < 2 ? -1 : 1;
        limb(
          "box",
          gold,
          point(X + u * 5, 7, s + 9 + v * 5),
          point(X + u, 41, s + 9 + v),
          0.69,
        );
      }
      for (let j = 0; j < 9; j++) {
        const a = 10 - j;
        box(j % 2 ? gold : steel, X, 8 + j * 4, -s - 9, a, 0.45, a);
      }
      glow(0xff4635, X, 42, -s - 9, 1, 1, 1);
      for (let k = 0; k < 7; k++) {
        box(steel, X + d * 22, 0.42, -s + 29 + k * 3, 11, 0.8, 2.87);
        part("rod", dark, X + d * 27, 0.28, -s + 29 + k * 3, 1.3, 1.5, 1.3);
      }
    }
  }
  const p = point(0, -13, 58),
    tips = Array.from({ length: 8 }, () => p.clone()),
    cargo = tips.map((q) => q.clone());
  watch(p, 33);
  watch(tips[0]);
  watch(tips[3]);
  let active, grabs;
  const ramp = (s) => {
    const b = rigs[clamp(Math.round((s - 58) / 87), 0, 11)];
    return 1 - sm(abs(s - b.s), 15, 43);
  };
  e.ribbon(0, -18, 1080, (s) => ramp(s) * 7, 11, steel, true);
  return {
    terrain: () => -39,
    height: (x, s, l) => (l === 0 ? 7 * ramp(s) : l < 0 ? -8 * ramp(s) : 0.35),
    reset() {
      active = -1;
      grabs = 0;
      for (const b of rigs) b.angle = 0;
      p.set(0, -14, -58);
      tips.forEach((q, i) =>
        q.set(p.x + (i % 2 ? 1 : -1) * (11 + i), -7, p.z + 26 * sin(i)),
      );
    },
    tick(t, dt) {
      waves(t);
      const leader = Math.max(...e.cars.map((c) => c.s), 0),
        idx = clamp(Math.floor((leader + 19) / 87), 0, 11),
        b = rigs[idx],
        dist = leader - b.s;
      if (active !== idx) {
        active = idx;
        e.event("surface");
      }
      const raise = sm(dist, -34, -4) * (1 - sm(dist, 8, 22));
      p.lerp(point(b.x, -17 + raise * 20, b.s + 14), 1 - Math.exp(-dt * 2.45));
      for (const r of rigs) {
        if (leader >= r.s - 12) {
          if (!r.angle && dt) e.event("capsize");
          r.angle = Math.min(2.73, r.angle + dt * 0.67);
        }
        pose(point(r.x, 6, r.s), 0, 1, 0, r.angle);
        for (let side of [-1, 1]) {
          box(steel, side * 12, 0, 0, 12, 1.25, 30);
          for (let j = -4; j <= 4; j++)
            box(gold, side * 12, 0.72, j * 3, 11, 0.22, 2.83);
          box(blackMetal, side * 17, -2.5, 0, 1, 5, 28);
        }
        pose();
      }
      for (let i = 0; i < 14; i++) {
        const a = (2 * PI * i) / 14;
        ball(
          0x66263f,
          p.x + 6.67 * cos(a),
          p.y + 2,
          p.z + 6.6 * sin(a),
          3.8,
          18 + sin(t + i),
          3.8,
        );
      }
      ball(0x782f48, p.x, p.y + 1, p.z, 18, 23, 17);
      ball(0x9d4057, p.x, p.y - 4, p.z + 3, 22, 13, 15);
      for (let d of [-1, 1]) {
        ball(
          0x59273d,
          p.x + d * 6,
          p.y + 0.85,
          p.z + 8.44,
          5.81,
          2.35,
          3.55,
          0,
          0,
          d * 0.36,
        );
        ball(0xffb138, p.x + d * 6, p.y - 1, p.z + 8, 4, 3.5, 4);
        ball(0x19122c, p.x + d * 6, p.y - 1, p.z + 9.76, 0.77, 2.67, 1.1);
      }
      tips.forEach((tip, i) => {
        const side = i % 2 ? 1 : -1,
          base = p.clone().add(new V(side * 6, -6, 6 - i * 1.64)),
          cycle = (t * 0.22 + i * 0.31) % 1,
          c = nearest(base, 48),
          grab = i < 4 && c && cycle < 0.76,
          wrap = i >= 4;
        const target = grab
          ? c.p
          : point(
              b.x + side * (wrap ? (i < 6 ? 22 : 40) : 14 + 8 * cos(t + i)),
              wrap ? 4 : 7 + 9 * sin(t + i),
              b.s + (wrap ? (i < 6 ? -16 : 16) : 23 * sin(t * 0.8 + i)),
            );
        tip.lerp(target, 1 - Math.exp(-dt * (grab ? 8 : 3)));
        const nodes = [
          base,
          base
            .clone()
            .lerp(tip, 0.36)
            .add(new V(side * 6, -6, 7)),
          base
            .clone()
            .lerp(tip, 0.73)
            .add(new V(side * 3, 8, 0)),
        ];
        if (wrap)
          for (let k = 0; k < 10; k++)
            nodes.push(
              tip
                .clone()
                .add(
                  new V(2.6 * cos(k * 0.8), k * 0.55 - 5, 2.6 * sin(k * 0.8)),
                ),
            );
        else nodes.push(tip);
        curve(
          e,
          "rod",
          i % 2 ? 0x944359 : 0x77324e,
          nodes,
          4.4,
          0.57,
          32,
          (q, f, d) =>
            ball(
              0xe4977a,
              q.x,
              q.y - d * 0.41,
              q.z + d * 0.21,
              d * 0.45,
              d * 0.28,
              d * 0.41,
            ),
        );
        if (grab && tip.distanceTo(c.p) < 3 && hit(c, 1.32, "snatch")) grabs++;
        if (i === 3) {
          const u = sm(cycle, 0.76, 1);
          cargo[i]
            .copy(tip)
            .add(new V(14 * u, 36 * u * (1 - u) - 19 * u * u, 10 * u));
          box(gold, ...cargo[i], 4, 3, 6, t, 0, t);
        }
      });
      return `RIG ${idx + 1} / 12 · ${grabs} GRABS`;
    },
    drive(c) {
      if (c.stun) {
        c.rise = 6 * sin((c.stun / 1.32) * PI);
        c.tilt = 0.8;
      }
      if (c.lane === 0) c.drag = 1.15;
      for (const r of rigs)
        if (abs(c.s - r.s) < 15 && r.angle < 1.6 && c.lane === 1) {
          c.tilt = r.angle;
          c.rise = 6 + sin(r.angle) * 10;
          c.push = -8 - 5 * r.angle;
        }
    },
  };
}
const blackMetal = 0x17292e;
export function abyss(e) {
  const {
      scene,
      stations,
      path,
      watch,
      part,
      box,
      ball,
      glow,
      nearest,
      hit,
      pose,
    } = e,
    drift = dust(scene, 11000, cyan, 0.087);
  const terrain = (x, s) =>
    -24 + sm(abs(x - e.center(s)), 44, 98) * 47 + 6 * sin(s * 0.04 + x * 0.07);
  for (let i = 0; i < 640; i++) {
    const s = random() * 1110,
      x = e.center(s) + (i % 2 ? 1 : -1) * (51 + random() * 56),
      y = terrain(x, s);
    e.rock(0x142e41, x, y, -s, 21, random() * 59 + 15, 22, i, s);
    for (let j = 0; j < 4; j++)
      glow(
        i % 2 ? 0x2ef6d7 : 0xa581ff,
        x - 4 + j,
        y + 12 + j,
        -s + 7,
        0.32,
        0.43,
        0.32,
      );
  }
  const fish = stations.map((s, i) => ({
    p: point(path((i % 5) - 2, s), 0, s),
    s,
    cd: 0,
  }));
  for (const [i, s] of stations.entries()) {
    const x = e.center(s) + (i % 2 ? 31 : -31);
    part("rod", steel, x, -13, -s, 17, 10, 17);
    for (let j = 0; j < 20; j++) {
      const a = (j * PI) / 10;
      glow(
        cyan,
        x + 8.62 * cos(a),
        -11,
        -s + 8.62 * sin(a),
        1.55,
        0.82,
        0.68,
        0,
        -a,
      );
    }
    ball(0x345974, x, -8, -s, 15, 10, 15);
    for (let j = 0; j < 5; j++)
      part("tip", 0x292836, -x + j * 2, -16, -s, 4, 16 + j, 4);
  }
  const giant = point(0, -12, 280),
    whale = point(0, 15, 60);
  watch(giant, 34);
  watch(fish[1].p);
  watch(whale, 25);
  const lamps = e.cars.map(() => {
    const m = new T.PointLight(0x8aeaff, 185, 24);
    scene.add(m);
    return m;
  });
  let bites;
  return {
    terrain,
    height: (x, s, l) => l * 3.6 + 5 * sin(s * 0.029),
    reset() {
      bites = 0;
      for (const [i, f] of fish.entries()) {
        f.cd = 0;
        f.p.copy(point(path((i % 5) - 2, f.s), 0, f.s));
      }
    },
    tick(t, dt) {
      drift((p, i) =>
        p.setXYZ(
          i,
          69 * sin(i * 43.32 + t * 0.012),
          22 * cos(i * 31.32 + t * 0.031),
          -i * 0.102,
        ),
      );
      lamps.forEach((m, i) => {
        m.position.copy(e.cars[i].p);
        m.intensity = e.cars[i].home ? 0 : 75 + 7 * e.cars[i].v;
      });
      for (const [i, f] of fish.entries()) {
        const { p, s } = f,
          c = e.cars
            .filter((c) => !c.home && p.distanceTo(c.p) < 46)
            .sort(
              (a, b) =>
                p.distanceTo(a.p) / (1 + a.v / 12) -
                p.distanceTo(b.p) / (1 + b.v / 12),
            )[0];
        f.cd -= dt;
        const chase = c && f.cd <= 0;
        if (chase) {
          const d = c.p.clone().sub(p);
          p.addScaledVector(
            d.normalize(),
            Math.min(17 * dt, c.p.distanceTo(p)),
          );
          if (p.distanceTo(c.p) < 4 && hit(c, 1.4, "lure")) {
            bites++;
            f.cd = 7;
          }
        } else
          p.lerp(
            point(path((i % 5) - 2, s), 3 * sin(t + i), s),
            1 - Math.exp(-dt),
          );
        pose(p, chase ? Math.atan2(c.p.x - p.x, c.p.z - p.z) : 0);
        ball(0x15233c, 0, 0, 0, 7, 8, 10);
        for (let side of [-1, 1]) {
          ball(0x72ffdc, side * 2.25, 1.83, 3.12, 0.66, 0.67, 0.7);
          part(
            "leaf",
            0x42668b,
            side * 4,
            -0.54,
            0,
            5,
            0.48,
            4,
            0,
            0.36 * side,
            side * sin(t * 3) * 0.38,
          );
        }
        part(
          "leaf",
          0x244860,
          1.2 * sin(t * 3),
          0,
          -5,
          0.7,
          6,
          6,
          0,
          sin(t * 3) * 0.46,
        );
        for (let j = 0; j < 7; j++)
          part("tip", 0x427288, 0, 4, -3 + j * 0.89, 0.35, 1.72, 0.46, -0.66);
        ball(0x130b1d, 0, -0.35, 4, 5.99, chase ? 5 : 2, 3);
        for (let j = -6; j <= 6; j++)
          for (let d of [-1, 1])
            part(
              "tip",
              0x99bfbe,
              j * 0.4,
              d * (chase ? 1.72 : 0.69),
              5.24,
              0.18,
              1.42,
              0.23,
              d > 0 ? PI : 0,
            );
        curve(
          e,
          "rod",
          steel,
          [new V(0, 3, 1), new V(0, 7, 2), new V(sin(t), 5, 6)],
          0.17,
          0.13,
          9,
        );
        glow(cyan, sin(t), 5, 6, 1, 1, 1);
        pose();
        for (let j = 0; j < 38; j++) {
          const z = -s + 3 * sin(j * 0.2 + t);
          ball(
            0x284e70,
            22 * cos(i * 7) + sin(t + j * 0.3) * 3,
            19 - j * 0.67,
            z,
            1.86,
            0.9,
            1.3,
          );
          glow(
            0xee7dfe,
            22 * cos(i * 7) + sin(t + j * 0.3) * 3,
            19 - j * 0.67,
            z + 0.7,
            0.44,
            0.23,
            0.47,
          );
          const v = (j * 0.13 + t * 0.27) % 1;
          ball(
            0x566371,
            -(e.center(s) + (i % 2 ? 31 : -31)) + 3 * sin(j + t),
            -12 + v * 21,
            -s + sin(j) * 2,
            1 + v,
            2,
            1 + v,
          );
        }
      }
      whale.set(22 * sin(0.26 * t), 16 - (28 * (t % 16)) / 16, -20 - t * 14);
      pose(whale, PI, 1, 0.29);
      ball(0x395473, 0, 0, 0, 9, 8, 32);
      ball(0x678192, 0, -1.6, 3, 8, 6, 24);
      for (let side of [-1, 1]) {
        ball(0x273f63, side * 6, -2, 2, 10, 1.3, 5, 0, side * 0.65);
        ball(
          0x354768,
          side * 3,
          2 * sin(t * 2),
          -15,
          9,
          0.9,
          4,
          0,
          side * 0.45,
        );
      }
      pose();
      const lead = Math.max(...e.cars.map((c) => c.s));
      giant.set(23 * cos(t * 0.23), -7 + 5 * sin(t * 0.27), -lead - 38);
      const pts = [];
      for (let j = 0; j < 12; j++)
        pts.push(
          giant
            .clone()
            .add(
              new V(11 * sin(t * 0.5 + j * 0.65), 3 * sin(t + j), j * 10 - 10),
            ),
        );
      curve(e, "rod", 0x121831, pts, 16, 0.38, 90, (q, f, d, j) => {
        for (let side of [-1, 1]) {
          const a = t * 2 + j * 0.24;
          glow(
            0x45fcef,
            q.x + side * d * 0.43,
            q.y + d * 0.31,
            q.z,
            0.48,
            0.32,
            0.72,
          );
          glow(
            0x7f76ff,
            q.x + side * d * 0.21,
            q.y + d * 0.5,
            q.z,
            0.32,
            0.35,
            0.52 + 0.24 * sin(a),
          );
        }
      });
      return `LURE CONTACTS ${bites} · MIDNIGHT ZONE`;
    },
  };
}
