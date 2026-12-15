import { crocodiles } from "./crocodile.js";
import { channel, grove, lilies } from "./mangrove.js";
import { constrictor } from "./python.js";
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
    surface = channel(e),
    trees = grove(scene),
    floatPads = lilies(scene, terrain);
  const spawn = crocodiles(scene),
    snakes = [],
    logs = [],
    beasts = [];
  for (let i = 0; i < 180; i++) {
    const s = i * 6 + random() * 4,
      side = i % 2 ? 1 : -1,
      x = e.center(s) + side * (i % 4 < 2 ? 30 : 54) + random() * 4;
    const snake = i % 9 === 0;
    trees.plant(x, -s, snake ? 1 : 0.76 + random() * 0.56, side, snake);
    if (snake) snakes.push(constrictor(e, point(x, 0, s), side));
    for (let d of [-1, 1])
      trees.plant(
        e.center(s) + d * (68 + random() * 40),
        -s,
        0.92 + random() * 0.79,
        d,
      );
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
      const z = s + random() * 47 - 6,
        home = point(path(j - 2, z) + random() * 11 - 5.5, 0, z);
      beasts.push({
        home,
        p: home.clone(),
        draw: spawn(),
        facing: (random() - 0.5) * 2.7,
        yaw: 0,
        cd: 0,
        active: false,
        rest: j === 2 ? -0.15 : -1.21 + random() * 0.38,
        jaw: 0,
      });
    }
  }
  watch(snakes[2].focus, 5);
  watch(beasts[2].p, 13);
  watch(beasts[12].p);
  const tide = 0.32;
  let count;
  return {
    terrain,
    height: (x, s) => Math.max(tide, terrain(x, s)),
    reset() {
      count = 0;
      for (const b of beasts) {
        b.p.copy(b.home);
        b.active = false;
        b.yaw = b.facing;
        b.lift = b.rest;
        b.cd = b.jaw = 0;
      }
      for (const a of snakes) a.reset();
      for (const l of logs) l.v = 0;
    },
    tick(t, dt) {
      surface(t, tide);
      floatPads(tide);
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
      trees.clock.value = t;
      for (const a of snakes) count += a.update(t, dt);
      for (const [i, b] of beasts.entries()) {
        const { p } = b;
        if (!b.active && nearest(b.home, 26)) {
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
        if (d > (c && b.cd <= 0 ? 7 : 2)) {
          const v = dt * (c ? 18 : 6) * Math.max(0, cos(angle - b.yaw));
          p.x += sin(b.yaw) * v;
          p.z += cos(b.yaw) * v;
        }
        b.lift = T.MathUtils.damp(
          b.lift,
          c ? 0.25 : b.rest + 0.085 * sin(t + i),
          4,
          dt,
        );
        p.y = Math.max(terrain(p.x, -p.z), tide + b.lift);
        const forward = delta.x * sin(b.yaw) + delta.z * cos(b.yaw),
          lateral = abs(delta.x * cos(b.yaw) - delta.z * sin(b.yaw));
        b.jaw = T.MathUtils.damp(
          b.jaw,
          c && d < 17 && b.cd <= 0 ? 1 : 0,
          b.cd > 0 ? 19 : 7,
          dt,
        );
        if (c && forward > 3 && forward < 10.3 && lateral < 2.35 && b.cd <= 0) {
          if (hit(c, 1.2, "snap")) count++;
          b.cd = 3.2;
        }
        b.draw(b, t);
      }
      return `FLOODED FOREST · ${count} AMBUSHES`;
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
export { kraken } from "./offshore.js";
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
