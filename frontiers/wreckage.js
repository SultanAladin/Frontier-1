import * as T from "three";
import {
  V,
  point,
  cos,
  sin,
  PI,
  random,
  abs,
  sm,
  dust,
  hut,
} from "./nature.js";
const iron = 0x343e43,
  steel = 0x859098,
  rust = 0x91462b,
  amber = 0xffb429;
function truck({ box, part }, paint) {
  box(paint, 0, 1.2, 0, 3.3, 1.3, 7);
  box(paint, 0, 2.27, -0.7, 3, 1.54, 3.3);
  box(iron, 0, 2.4, -0.69, 3.1, 1, 3.43);
  for (let s of [-1, 1])
    for (let f of [-1, 1])
      part(
        "rod",
        0x202528,
        1.53 * s,
        0.74,
        f * 2.25,
        1.47,
        0.54,
        1.47,
        0,
        0,
        PI / 2,
      );
}
export function alley(e) {
  const {
      scene,
      pose,
      box,
      ball,
      part,
      glow,
      limb,
      watch,
      stations,
      nearest,
      hit,
      center,
    } = e,
    terrain = (x, s) =>
      0.6 * sin(0.044 * center(s) + 0.012 * s) +
      0.9 * sin(0.036 * s) +
      sm(abs(x), 62, 117) * 7;
  const twisters = stations
      .filter((_, i) => i % 2 === 0)
      .map((s, i) => ({ s, i, p: point(0, 0, s), r: 1 })),
    buildings = [],
    loose = [];
  for (const b of twisters) watch(b.p, 37);
  for (let i = 0; i < 216; i++) {
    const s = i * 5,
      x = center(s);
    box(
      0x41474b,
      x,
      terrain(x, s) - 0.31,
      -s,
      14,
      0.9,
      8.6,
      Math.atan((center(s - 1) - center(s + 1)) / 2),
    );
    box(0xf4cc73, x, terrain(x, s) + 0.21, -s, 0.21, 0.04, 2.84);
    if (i % 4 === 0) continue;
    for (let j = 0; j < 10; j++) {
      const X = (i % 2 ? 1 : -1) * (38 + j * 3.66);
      for (let k = 0; k < 4; k++)
        part(
          "tip",
          i % 3 ? 0x8b8a31 : 0xd8b039,
          X,
          terrain(X, s) + 1.24,
          -s - k,
          1.4,
          2.56,
          0.93,
          0.13,
        );
    }
  }
  for (let j = 0; j < 33; j++) {
    const s = 24 + 32 * j,
      x = center(s) + (j % 2 ? 1 : -1) * 31,
      y = terrain(x, s);
    buildings.push({ p: point(x, y, s), damage: 0, j });
    if (j % 3 === 0) {
      part("rod", steel, x + 16, y + 10, -s, 9, 21, 9);
      part("tip", iron, x + 16, y + 22, -s, 10, 5, 10);
      for (let n = 0; n < 13; n++)
        part("rod", iron, x + 16, y + n * 1.6, -s, 9.14, 0.13, 9.14);
    }
    for (let k = 0; k < 3; k++) {
      const X = x + 14 * k;
      loose.push({ p: point(X, terrain(X, s + 10), s + 10), type: k });
    }
  }
  const hail = dust(scene, 18000, 0xe2eef3, 0.15),
    clouds = dust(scene, 42000, 0x5a5650, 1.56);
  for (let j = 0; j < 140; j++)
    e.rock(
      0x313946,
      100 * sin(j * 45),
      81 + 7 * cos(j),
      -8 * j,
      128,
      36,
      105,
      0.1,
      j,
    );
  const previous = [];
  for (let j = 0; j < 50; j++) {
    const s = j * 22,
      x = center(s) + 13,
      y = terrain(x, s);
    previous.push(point(x, y, s));
  }
  function nearestStorm(p) {
    let d = Infinity,
      b;
    for (const v of twisters) {
      const r = p.distanceTo(v.p);
      if (r < d) {
        d = r;
        b = v;
      }
    }
    return [d, b];
  }
  let losses;
  return {
    terrain,
    reset() {
      losses = 0;
      e.merged = false;
      for (const b of buildings) {
        b.whole = false;
        b.age = 0;
      }
      for (const q of loose) q.age = 0;
      previous.forEach((p) => (p.fall = 0));
    },
    tick(t, dt) {
      const merge = sm(t, 13, 22);
      if (merge === 1 && !e.merged) {
        e.merged = true;
        e.event("merge");
      }
      for (const b of twisters) {
        b.p.set(
          center(b.s) + 39 * sin(t * 0.31 + b.i * 2),
          0,
          -b.s + 22 * cos(t * 0.54 + b.i),
        );
        b.r = 1;
        if (b.i === 2) b.p.lerp(twisters[1].p, merge);
        if (b.i === 1) b.r = 1 + merge * 0.64;
        for (let n = 0; n < 30; n++) {
          const h = n * 2.7,
            r = (4 + 0.16 * h + 0.004 * h * h) * b.r;
          ball(
            n < 5 ? 0x706051 : 0x454951,
            b.p.x + 0.21 * h * sin(t + 0.03 * h),
            h,
            b.p.z + 0.14 * h * cos(t + 0.05 * h),
            r,
            6,
            r,
          );
        }
      }
      clouds((p, j) => {
        const b = twisters[j % 6],
          u = (j * 0.61803 + t * 0.118) % 1,
          h = u * 78,
          a = 34 * j + t * (4 - 2 * u),
          r = (3 + 7 * u + 12 * u * u + 3 * sin(13 * j)) * b.r;
        p.setXYZ(
          j,
          b.p.x + 0.21 * h * sin(t + 0.03 * h) + r * cos(a),
          h,
          b.p.z + 0.14 * h * cos(t + 0.05 * h) + r * sin(a),
        );
      });
      hail((p, i) =>
        p.setXYZ(
          i,
          78 * sin(i * 33 + t * 0.37),
          55 * ((i * 0.317 + t * 0.7) % 1),
          -i * 0.062,
        ),
      );
      for (const b of buildings) {
        const [d, v] = nearestStorm(b.p);
        if (t > 1.5 && d < 31 && !b.age) {
          b.age = 0.001;
          b.v = v;
          b.whole = b.j % 3 === 1 || !losses;
          losses++;
          if (b.whole) e.event("farmhouse");
          e.event("damage");
        }
        if (b.age) b.age += dt;
        const a = b.age,
          base = b.p.clone();
        if (b.whole) {
          const u = sm(a, 0, 3);
          base.lerp(b.v.p, u);
          base.y += u * 36;
          pose(base, a, 0.99, a * 0.6, a * 0.3);
        } else pose(base);
        const paint = b.j % 2 ? 0xb24431 : 0xd5c7a5;
        for (let side of [-1, 1]) {
          if (a < 2 || b.whole) {
            box(paint, side * 6, 4, 0, 0.34, 8, 11);
            box(paint, 0, 4, side * 5.5, 12, 8, 0.35);
            for (let j = -2; j <= 2; j++)
              box(
                a > 0.95 ? iron : 0x9cbecc,
                j * 2.13,
                4,
                side * 5.72,
                1.5,
                2.53,
                0.12,
              );
          }
          if (a < 0.44 || b.whole)
            box(0x4a4845, side * 3, 9.6, 0, 7.5, 0.55, 12, 0, 0, -side * 0.5);
        }
        pose();
        if (a && !b.whole)
          for (let j = 0; j < 18; j++) {
            const u = Math.max(0, a - (j < 5 ? 0.44 : j < 10 ? 0.95 : 2));
            if (u > 0 && u < 6)
              box(
                j < 5 ? steel : paint,
                v.p.x + (13 + u) * sin(u * 3 + j),
                u * 9,
                v.p.z + 17 * cos(u * 3 + j),
                3,
                0.4,
                6,
                u * 3,
                j,
                u,
              );
          }
      }
      for (const q of loose) {
        const [d, v] = nearestStorm(q.p);
        if (!q.age && d < 25) {
          q.age = 0.01;
          q.v = v;
        }
        if (q.age) q.age += dt;
        const a = q.age,
          p = q.p.clone();
        if (a) {
          p.lerp(q.v.p, sm(a, 0, 1));
          p.x += sm(a, 0, 1) * 16 * sin(a * 3);
          p.y += Math.max(0, a * (10 - a) * 1.7);
          p.z += 16 * sm(a, 0, 1) * cos(a * 3);
        }
        pose(p, a, 0.95, a * 0.8, a * 1.33);
        if (q.type === 0) truck(e, rust);
        else if (q.type === 1) {
          part("rod", 0x483724, 0, 5, 0, 1, 10, 1);
          e.rock(0x344b2d, 0, 9, 0, 7, 7, 7);
        } else {
          box(steel, 0, 2, 0, 4, 4, 6);
          part("rod", amber, 0, 4, 1, 3, 5, 3, PI / 2);
        }
        pose();
      }
      for (const [j, p] of previous.entries()) {
        if (nearestStorm(p)[0] < 26 || p.fall)
          p.fall = Math.min(1.44, p.fall + dt * 1.54);
        pose(p, 0, 1, 0, p.fall);
        box(0x583d2a, 0, 6, 0, 0.51, 12, 0.51);
        box(iron, 0, 11, 0, 6, 0.36, 0.36);
        pose();
        if (j && p.fall < 0.35 && previous[j - 1].fall < 0.35)
          for (let s of [-1, 1])
            limb(
              "rod",
              iron,
              p.clone().add(new V(2 * s, 11, 0)),
              previous[j - 1].clone().add(new V(2 * s, 11, 0)),
              0.071,
            );
      }
      return `${merge === 1 ? 5 : 6} FUNNELS · ${losses} HOMES LOST`;
    },
    drive(c) {
      const [d, b] = nearestStorm(c.p),
        force = 1 - sm(d, 4, 43);
      c.push = (b.p.x - c.p.x) * force * 0.73;
      c.tilt = force * 0.7;
      c.drag = 1 - 0.55 * force;
      if (d < 11) hit(c, 0.7, "wind");
      c.rise = force ** 3 * 5;
    },
    risk: (l, s) => 1 - sm(nearestStorm(point(e.path(l, s), 0, s))[0], 10, 40),
  };
}
export function landfill(e) {
  const { box, part, glow, rock, ball, pose, limb, watch, nearest, hit } = e;
  const terrain = (x, s) =>
      sin(s * 0.046) * 1.3 + 0.64 * cos(x * 0.14) + sm(abs(x), 58, 110) * 16,
    colors = [rust, iron, steel, 0x736b4d, 0x4a707e];
  for (let i = 0; i < 3700; i++) {
    const s = random() * 1140,
      x = e.center(s) + (i % 2 ? 1 : -1) * (48 + random() * 55),
      y = terrain(x, s) + random() * 14;
    box(colors[i % 5], x, y, -s, 6, 4, 5.7, random() * 0.53, i * 0.01, 0.32);
    box(iron, x, y + 0.64, -s + 2.95, 5.6, 0.22, 0.23);
  }
  const bots = [],
    heaps = [];
  for (const [i, s] of e.stations.entries()) {
    const x = e.center(s) + (i % 2 ? 1 : -1) * 49,
      y = terrain(x, s);
    pose(point(x, y, s), 0.24, 1, 0, 0.28);
    if (i % 3 === 0) {
      ball(steel, 0, 3, 0, 9, 8, 43);
      box(rust, 0, 3, 0, 41, 0.67, 8);
      for (let j = -6; j <= 6; j++) box(iron, 4, 4, j * 2, 0.5, 0.84, 1.34);
      box(iron, 0, 9, 16, 1, 11, 6, 0.33);
    } else if (i % 3 === 1) {
      box(iron, 0, 5, 0, 17, 11, 48);
      box(rust, 0, 9, 0, 18, 2, 48);
      box(steel, 0, 14, -8, 13, 8, 12);
      for (let j = -3; j <= 3; j++)
        box(iron, j * 1.69, 16, -1.95, 1.25, 1.17, 0.1);
    } else
      for (let k = 0; k < 4; k++) {
        pose(point(x, y + 3 * k, s), random(), 1, 0, 0.2);
        truck(e, colors[k]);
      }
    pose();
    const X = e.center(s) - (i % 2 ? 1 : -1) * 37;
    part("rod", amber, X, 15, -s, 2, 33, 2);
    for (let n = 0; n < 12; n++) box(iron, X, 2 * n, -s, 3, 0.34, 3);
    heaps.push({ p: point(X, 1, s), f: 0 });
    for (let j = 0; j < 4; j++) {
      const home = point(e.path(j - 1, s + 12), 1, s + 12);
      bots.push({ home, p: home.clone(), large: j === 2, phase: i + j, cd: 0 });
    }
  }
  watch(bots[2].p, 24);
  watch(heaps[2].p, 25);
  let catches;
  return {
    terrain,
    reset() {
      catches = 0;
      for (const b of bots) {
        b.p.copy(b.home);
        b.cd = b.build = 0;
      }
      for (const h of heaps) h.f = 0;
    },
    tick(t, dt) {
      for (const [i, h] of heaps.entries()) {
        const { x, z } = h.p,
          a = t * 0.57 + i,
          tip = new V(x + 19 * cos(a), 13 + 7 * sin(a * 2), z + 19 * sin(a));
        limb("box", amber, new V(x, 30, z), new V(tip.x, 30, tip.z), 1.6);
        limb("rod", iron, tip, new V(tip.x, 30, tip.z), 0.25);
        part("rod", iron, ...tip, 5, 2, 5);
        if (nearest(h.p, 22) || h.f) h.f = Math.min(1, h.f + dt * 0.7);
        for (let j = 0; j < 23; j++) {
          const pos = new V(
            x + 7 * sin(j) - Math.sign(x) * h.f * 16,
            terrain(x, -z) + 1 + (1 - h.f) * j * 0.56,
            z + 6 * cos(j),
          );
          if (j % 4 === 0) pos.lerp(tip, sm(sin(a * 2), -0.95, 0.12));
          box(colors[j % 5], ...pos, 4, 2, 5, h.f * j, j * 0.23, 0.4);
        }
      }
      for (const [index, b] of bots.entries()) {
        const team = bots[Math.floor(index / 4) * 4 + 2],
          c = nearest(team.p, 45);
        b.cd -= dt;
        if (c || b.build) {
          const old = b.build;
          b.build = Math.min(1, b.build + dt * 0.36);
          if (b.large && old < 1 && b.build === 1) e.event("assemble");
        }
        const dest = c && b.cd <= 0 ? c.p : b.home,
          v = dest.clone().sub(b.p);
        v.y = 0;
        if (c && b.cd <= 0) v.x += b.large ? 0 : 4 * sin(b.phase);
        const d = v.length();
        b.p.addScaledVector(
          v.normalize(),
          Math.min(d, dt * (b.large ? 12 : 15)),
        );
        b.p.y = terrain(b.p.x, -b.p.z);
        if (c && !b.large && d < 5) c.drag *= 0.83;
        if (
          c &&
          b.large &&
          b.build > 0.75 &&
          b.p.distanceTo(c.p) < 9 &&
          b.cd <= 0 &&
          hit(c, 1.6, "capture")
        ) {
          catches++;
          b.cd = 4;
        }
        const f = b.large ? b.build : 1;
        pose(b.p, Math.atan2(v.x, v.z), b.large ? 2.6 : 0.8);
        const a = 1 - f;
        for (let k = 0; k < 8; k++) {
          const s = k % 2 ? 1 : -1;
          box(
            k % 2 ? steel : iron,
            s * (1.3 + a * 4),
            0.65 + f * 2.78,
            -1.8 + k * 0.47,
            0.94,
            0.6,
            0.37,
            a * k,
            0,
            a,
          );
        }
        box(iron, 0, 1.1 + 2 * f, 0, 3, 1.42, 4);
        box(rust, a * 4, 1 + 3 * f, 0, 2.8, 0.89, 3.6);
        glow(amber, 0, 1 + 2 * f, 2.1, 2, 0.24, 0.2);
        for (const side of [-1, 1]) {
          for (let n = -1; n <= 1; n++) {
            const step = t * 7 + n * PI + side * 1.57,
              knee = new V(side * (2.37 + 3 * a), 0.5 + f * 2.4, n * 2);
            limb("box", colors[n + 2], new V(side, 1 + 2 * f, n), knee, 0.66);
            limb(
              "rod",
              steel,
              knee,
              new V(side * 3, 0.63 * Math.max(0, sin(step)), n * 2 + cos(step)),
              0.48,
            );
          }
          const claw = new V(side * (0.54 + sm(d, 2, 9)), 1, 4);
          limb("box", amber, new V(side, 3, 1.64), claw, 0.61);
          if (!b.large) box(rust, 0, 1, 4, 1.16, 1.16, 1.45);
        }
        pose();
      }
      return `${catches} SALVAGED · ${heaps.filter((h) => h.f).length} SLIDES`;
    },
    drive(c) {
      if (c.stun) c.rise = 3 * sin((PI * c.stun) / 1.6);
      if (heaps.some((h) => h.f && h.p.distanceTo(c.p) < 22)) c.drag = 0.52;
    },
  };
}
