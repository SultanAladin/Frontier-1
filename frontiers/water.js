import { textures, banks } from "./delta.js";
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
  water,
  curve,
  dust,
} from "./nature.js";
const dark = 0x17292e,
  steel = 0x657881,
  gold = 0xe39b34,
  cyan = 0x71faff;
export function blackwater(e) {
  const { scene, stations, path, watch, nearest, hit, event, L, lanes } = e;
  const tide = 0.32,
    maps = textures(scene, L),
    seed = random() * 60;
  // Carve the same branch network used by the pilots into the river bed.
  const distance = (x, s) => {
    let d = Infinity;
    for (const l of lanes) d = Math.min(d, abs(path(l, s) - x));
    return d;
  };
  // Choose a clear shore outside every pilot line, then excavate the dock
  // and its inlet before sampling vegetation or the ground mesh.
  const villages = [];
  for (let row = 100; row < L; row += 400) {
    const side = random() < 0.5 ? -1 : 1,
      s = row + 41;
    let edge = -Infinity;
    for (let z = s - 48; z < s + 20; z++)
      edge = Math.max(edge, side * path(side * 2, z));
    villages.push({ x: side * (edge + 17), side, s });
  }
  const nearPier = (x, s) =>
    villages.some((h) => abs(h.x - x) < 18 && abs(h.s - 16 - s) < 36);
  const terrain = (x, s) => {
    const d = distance(x, s),
      noise =
        0.54 * sin(x * 0.36 + s * 0.22) +
        0.38 * cos(x * 0.19 - s * 0.37) +
        0.19 * sin(x * 0.88 + s * 0.44);
    let level =
      -2.65 +
      sm(d, 3, 12 + 2 * sin(s * 0.18 + seed)) * 4.15 +
      noise +
      sm(d, 16, 44) * (1.65 + 1.2 * sin(x * 0.2 + s * 0.073));
    for (const h of villages) {
      const dz = abs(h.s - 16 - s);
      if (dz > 48) continue;
      const dx = (x - h.x) * h.side;
      const shore = Math.max(dz - 27, dx - 11, -dx - 64);
      level = T.MathUtils.lerp(-1.4 + 0.31 * noise, level, sm(shore, 0, 15));
    }
    return level;
  };
  const surface = channel(e),
    trees = grove(scene, maps),
    land = banks(e, terrain, maps, villages),
    floatPads = lilies(scene, terrain, L);
  const spawn = crocodiles(scene, maps.scales),
    snakes = [],
    logs = [],
    beasts = [];
  for (let i = 0; i < L / 5; i++) {
    const s = i * 5 + random() * 5,
      side = random() < 0.5 ? -1 : 1;
    for (const d of [-1, 1]) {
      const x = path(2 * d, s) + d * (11 + random() * 55);
      if (!nearPier(x, s))
        trees.plant(
          x,
          -s,
          0.73 + random() * 0.88,
          d,
          false,
          terrain(x, s) - 0.75,
        );
    }
    const x = e.center(s) + (random() - 0.5) * 104,
      clear = distance(x, s);
    if (
      !nearPier(x, s) &&
      clear > 8.9 &&
      distance(x, s - 4) > 7 &&
      distance(x, s + 4) > 7
    ) {
      const snake = clear < 15 && random() < 0.25;
      trees.plant(
        x,
        -s,
        snake ? 1 : 0.62 + random() * 0.47,
        side,
        snake,
        snake ? 0 : terrain(x, s) - 0.6,
      );
      if (snake) snakes.push(constrictor(e, point(x, 0, s), side));
    }
  }
  for (const [i, s] of stations.entries()) {
    const side = random() < 0.5 ? -1 : 1,
      x = path(2 * side, s) + side * 11;
    if (i % 2 === 0 && !nearPier(x, s)) {
      trees.plant(x, -s, 1, side, true);
      snakes.push(constrictor(e, point(x, 0, s), side));
    }
    for (let k = 0; k < 1 + random() * 4; k++) {
      const z = s + random() * 54 - 27,
        home = point(path(Math.floor(random() * 5) - 2, z), tide + 0.13, z);
      logs.push({
        home,
        p: home.clone(),
        model: land.log(),
        angle: random() * PI,
        spin: random(),
        v: 0,
      });
    }
    const pack = [];
    for (let j = 0, n = 2 + Math.floor(random() * 3); j < n; j++) {
      const z = s + random() * 57 - 22,
        lane = Math.floor(random() * 5) - 2,
        home = point(path(lane, z) + (random() - 0.5) * 8, 0, z);
      const b = {
        home,
        p: home.clone(),
        pack,
        draw: spawn(),
        facing: (random() - 0.5) * 2.7,
        rest: j === 0 ? -0.22 : -1.32 + random() * 0.43,
      };
      beasts.push(b);
      pack.push(b);
    }
  }
  if (snakes.length) watch(snakes[0].focus, 6);
  watch(beasts[0].p, 14);
  for (const h of villages) watch(point(h.x, 3, h.s), 20);
  let count, current;
  return {
    terrain,
    ground: maps.soil,
    height: (x, s) => Math.max(tide, terrain(x, s)),
    reset() {
      count = 0;
      current = random() * 12;
      for (const b of beasts) {
        b.p.copy(b.home);
        b.active = false;
        b.yaw = b.facing;
        b.lift = b.rest;
        b.cd = b.jaw = 0;
        b.reaction = 0.16 + random() * 0.94;
        b.speed = 14 + random() * 8;
        b.range = 17 + random() * 12;
        b.lead = random() * 0.9;
        b.wait = 0;
        b.fatigue = 5 + random() * 6;
      }
      for (const a of snakes) a.reset();
      for (const l of logs) {
        l.v = 0;
        l.p.copy(l.home);
        l.phase = random() * 6;
      }
    },
    tick(t, dt) {
      surface(t, tide);
      floatPads(tide);
      land.time.value = trees.clock.value = t;
      for (const log of logs) {
        const { p, home, model } = log,
          a = log.phase + t * 0.37;
        p.x = home.x + 2.35 * sin(a);
        p.z = home.z + 1.7 * cos(0.67 * a);
        p.y = tide + 0.11 + 0.062 * sin(3 * a);
        const yaw = log.angle + 0.42 * sin(a * 0.8),
          c = nearest(p, 6);
        if (c) {
          const v = c.p.clone().sub(p),
            along = clamp(v.x * sin(yaw) + v.z * cos(yaw), -4, 4);
          if (
            Math.hypot(v.x - along * sin(yaw), v.z - along * cos(yaw)) < 1.74
          ) {
            if (log.v < 1) event("log");
            log.v = 3;
            c.rise = 0.41;
            c.tilt = 0.21 * sin(log.spin);
            c.drag = 0.72;
          }
        }
        log.spin += dt * log.v;
        log.v *= Math.exp(-1.7 * dt);
        model.position.copy(p);
        model.rotation.set(0.06 * sin(a), yaw, log.spin, "YXZ");
      }
      for (const a of snakes) count += a.update(t, dt);
      for (const [i, b] of beasts.entries()) {
        const { p } = b;
        b.cd -= dt;
        b.wait -= dt;
        if (!b.active && b.cd <= 0 && nearest(b.home, b.range)) {
          for (const mate of b.pack)
            if (!mate.active && mate.cd <= 0) {
              mate.active = true;
              mate.wait = mate === b ? 0 : mate.reaction;
              mate.until = t + mate.fatigue;
            }
          event("rush");
        }
        if (t > b.until && b.active) {
          b.active = false;
          b.cd = 3 + random() * 4;
        }
        const c = b.active && b.wait <= 0 && b.cd <= 0 ? nearest(p, 52) : null;
        const actual = (c ? c.p : b.home).clone().sub(p);
        actual.y = 0;
        const delta = actual.clone();
        if (c) {
          const lead = b.lead * sm(actual.length(), 11, 32);
          delta.z -= lead * c.v;
          delta.x += lead * (path(c.lane, c.s + c.v) - c.p.x);
          for (const mate of b.pack)
            if (mate !== b && mate.p.distanceTo(p) < 6)
              delta.addScaledVector(p.clone().sub(mate.p), 0.85);
        }
        const d = delta.length(),
          angle = Math.atan2(delta.x, delta.z);
        if (d > 0.4)
          b.yaw += clamp(
            Math.atan2(sin(angle - b.yaw), cos(angle - b.yaw)),
            -dt * 2.45,
            dt * 2.45,
          );
        if (d > (c ? 7 : 2)) {
          const v = dt * (c ? b.speed : 6) * Math.max(0, cos(angle - b.yaw));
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
        const forward = actual.x * sin(b.yaw) + actual.z * cos(b.yaw),
          lateral = abs(actual.x * cos(b.yaw) - actual.z * sin(b.yaw));
        b.jaw = T.MathUtils.damp(
          b.jaw,
          c && d < 17 ? 1 : 0,
          b.cd > 0 ? 19 : 7,
          dt,
        );
        if (
          c &&
          forward > 3 &&
          forward < 10.3 &&
          lateral < 2.35 &&
          b.jaw > 0.28
        ) {
          if (hit(c, 1.2, "snap")) count++;
          b.cd = 2.3 + random() * 2.7;
        }
        b.draw(b, t);
      }
      return `DELTA · ${Math.floor(Math.max(0, ...e.cars.map((c) => c.s)))} / ${L} m · ${count} AMBUSHES`;
    },
    risk(l, s, t) {
      const x = path(l, s);
      return (
        0.29 * sin(t * 0.24 + current + l * 2 + s * 0.026) +
        0.67 *
          Number(beasts.some((b) => abs(b.p.z + s) < 49 && abs(b.p.x - x) < 12))
      );
    },
    drive(c, t) {
      const flow = sin(c.s * 0.039 + c.lane * 1.8 + t * 0.33 + current);
      c.drag *= 0.97 + 0.18 * flow;
      c.push = 1.3 * cos(t * 0.47 + current + c.s * 0.045);
      if (terrain(c.p.x, c.s) > tide - 0.28) c.drag *= 0.64;
    },
  };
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
