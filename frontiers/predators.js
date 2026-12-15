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
  curve,
  hut,
} from "./nature.js";
const up = new V(0, 1, 0);
export function animal(p, type, size, yaw = 0) {
  return {
    p: p.clone(),
    origin: p.clone(),
    type,
    size,
    initial: yaw,
    yaw,
    phase: random() * 6,
    feet: {},
    speed: 0,
    cool: 0,
  };
}
export function restore(a) {
  a.p.copy(a.origin);
  a.yaw = a.initial;
  a.feet = {};
  a.cool = a.speed = a.fatigue = 0;
}
export function steer(a, dest, speed, dt, turn = 2.9) {
  const dir = dest.clone().sub(a.p);
  dir.y = 0;
  const delta = Math.atan2(dir.x, dir.z) - a.yaw,
    theta = clamp(Math.atan2(sin(delta), cos(delta)), -dt * turn, dt * turn);
  if (dir.length() > 0.1) a.yaw += theta;
  a.speed +=
    (Math.min(dir.length() * 3, speed) * clamp(cos(delta) + 0.25, 0, 1) -
      a.speed) *
    (1 - Math.exp(-dt * 5));
  const d = a.speed * dt;
  a.phase += (d / a.size + (dir.length() > 0.1 ? abs(theta) * 0.84 : 0)) * 1.6;
  a.p.x += d * sin(a.yaw);
  a.p.z += d * cos(a.yaw);
}
// Shared quadruped rig. Hind and front paws keep independent world-space contacts.
export function quadruped(e, a, terrain, t, howl = 0) {
  const { ball, pose, part, limb } = e,
    { p, size, yaw, phase, type } = a,
    wolf = type === "wolf",
    lion = type === "lion",
    bull = type === "bull",
    rhino = type === "rhino",
    fur = wolf ? 0x737875 : lion ? 0xc28c4a : bull ? 0x4b3025 : 0x716f69,
    shade = wolf ? 0x383f44 : lion ? 0x703d1e : bull ? 0x291c17 : 0x48464a,
    pale = wolf ? 0xdad6b9 : 0xd0ac7c,
    run = sm(a.speed, 4, 13),
    bob = 0.11 * sin(phase * 2) + run * 0.11 * sin(phase),
    y = 2 + bob;
  pose(p, yaw, size);
  ball(fur, 0, y, 0, wolf ? 1.32 : 2.1, wolf ? 1.56 : 2.12, 4.38);
  ball(shade, 0, y + 0.35, -0.11, wolf ? 1.23 : 2, 1.21, 4.17);
  ball(fur, 0, y + 0.22, 1.16, wolf ? 1.63 : 2.26, wolf ? 1.93 : 2.28, 2.08);
  if (wolf) {
    ball(fur, 0, y, -1.27, 1.56, 1.62, 1.84);
    ball(pale, 0, y - 0.26, 1.32, 1.23, 1.67, 1.41);
  }
  const lift = howl * 0.96 + sin(phase) * 0.09,
    head = new V(
      0.08 * sin(phase),
      y + (wolf ? 0.62 : 0.25) + lift,
      2.38 - 0.57 * howl,
    ),
    nose = head.clone().add(new V(0, -0.18 + howl * 0.89, 0.96 - 0.29 * howl));
  limb("rod", fur, new V(0, y, 1), head, 1.27);
  ball(fur, ...head, wolf ? 1.35 : 1.91, 1.57, 1.78);
  limb("rod", pale, head, nose, 0.82);
  ball(shade, ...nose, 0.59, 0.42, 0.53);
  if (wolf) {
    ball(fur, 0, head.y + 0.15, head.z + 0.47, 1.07, 0.88, 0.96);
    for (let s of [-1, 1]) {
      ball(
        shade,
        s * 0.38,
        head.y + 0.31,
        head.z + 0.56,
        0.46,
        0.17,
        0.51,
        0.1,
        0,
        s * 0.32,
      );
      part(
        "tip",
        pale,
        s * 0.51,
        head.y + 0.79,
        head.z - 0.08,
        0.29,
        0.67,
        0.21,
        0.1,
        0,
        -s * 0.2,
      );
      part(
        "tip",
        pale,
        s * 0.28,
        nose.y - 0.29,
        nose.z - 0.03,
        0.085,
        0.28,
        0.11,
        PI,
      );
    }
  }
  ball(
    pale,
    0,
    nose.y - 0.42 - 0.13 * run,
    nose.z - 0.27,
    0.71,
    0.29,
    1.05,
    -howl * 0.79,
  );
  for (let d of [-1, 1]) {
    part(
      "tip",
      shade,
      d * 0.51,
      head.y + 0.78,
      head.z - 0.26,
      0.56,
      wolf ? 1.12 : 0.55,
      0.53,
      0.08,
      0,
      -d * 0.22,
    );
    ball(
      0xffb443,
      d * (wolf ? 0.43 : 0.67),
      head.y + 0.18,
      head.z + 0.61,
      0.17,
      0.14,
      0.14,
    );
    ball(
      0x191719,
      d * (wolf ? 0.43 : 0.67),
      head.y + 0.18,
      head.z + 0.67,
      0.071,
      0.11,
      0.07,
    );
    if (wolf) {
      ball(fur, d * 0.43, y + 0.49, 1.63, 0.74, 1.63, 1.36, -0.36);
      ball(pale, d * 0.42, head.y - 0.21, head.z + 0.31, 0.43, 0.46, 0.64);
      for (let n = 0; n < 6; n++)
        part(
          "tip",
          n % 2 ? shade : fur,
          d * (0.51 + 0.035 * n),
          y + 0.77 - 0.14 * n,
          1.56 - 0.09 * n,
          0.47,
          0.93,
          0.48,
          -2.11,
          0.1,
          d * 0.41,
        );
    }
    if (bull) {
      limb("rod", 0xbca182, head, new V(d * 1.78, head.y + 0.3, head.z), 0.45);
      limb(
        "tip",
        0xeee4bb,
        new V(d * 1.78, head.y + 0.3, head.z),
        new V(d * 2.11, head.y + 1.47, head.z + 0.36),
        0.48,
      );
      e.box(0x5b6266, d * 0.94, y + 0.48, 0.35, 0.38, 1.44, 2.35, 0.12);
    }
    if (lion)
      for (let n = 0; n < 7; n++)
        part(
          "tip",
          lion ? shade : fur,
          d * (lion ? 0.91 : 0.48 + 0.06 * sin(n)),
          y + 1 - n * 0.18,
          1.57 + 0.11 * cos(n),
          0.56,
          lion ? 1.61 : 0.91,
          0.75,
          -2.73,
          0,
          d * 0.45,
        );
    for (let f of [-1, 1]) {
      const x = d * (wolf ? 0.52 : 0.77),
        z = f * 1.29,
        cycle =
          (phase / (2 * PI) +
            (d < 0 ? 0.5 - run * 0.33 : 0) +
            (f < 0 ? 0.51 : 0)) %
          1,
        foot = (a.feet[d + 3 * f] ??= { u: cycle });
      const target = new V(x, 0, z + (0.77 - cycle) * 3.92 * sm(a.speed, 0, 4))
        .applyAxisAngle(up, yaw)
        .multiplyScalar(size)
        .add(p);
      target.y = terrain(target.x, -target.z) + 0.14 * size;
      if (!foot.at) {
        foot.at = target.clone();
        foot.from = target.clone();
      }
      if (cycle < foot.u) foot.from.copy(foot.at);
      if (foot.u < 0.54 || cycle < 0.54)
        foot.at.lerpVectors(foot.from, target, sm(cycle, 0, 0.54));
      foot.u = cycle;
      const q = foot.at
        .clone()
        .sub(p)
        .applyAxisAngle(up, -yaw)
        .divideScalar(size);
      q.y +=
        sm(a.speed, 0, 3) * 0.49 * sin(PI * clamp(cycle / 0.54, 0, 1)) ** 2;
      if (q.distanceTo(new V(x, 0, z)) > 3.1) {
        foot.at.copy(target);
        foot.from.copy(target);
      }
      if (a.air) q.lerp(new V(x, 0.72, z + f * 0.99), a.air);
      const hip = new V(x, y, z),
        knee = hip.clone().lerp(q, 0.43),
        ankle = hip.clone().lerp(q, 0.76);
      knee.z -= f * 0.39;
      ankle.z -= 0.31;
      const r = wolf ? 0.51 : 0.72;
      ball(fur, ...hip, r * 1.45, 1.34, 1.17);
      limb("rod", fur, hip, knee, r);
      ball(fur, ...knee, r, r, r);
      limb("rod", shade, knee, ankle, r * 0.7);
      limb("rod", pale, ankle, q, r * 0.53);
      ball(fur, ...ankle, r * 0.74, r * 0.73, r * 0.76);
      const thigh = hip.clone().lerp(knee, 0.37);
      ball(
        fur,
        ...thigh,
        r * 1.39,
        1.14,
        r * 1.42,
        -Math.atan2(knee.z - hip.z, hip.y - knee.y),
      );
      ball(shade, q.x, q.y, q.z + 0.11, r * 0.95, 0.32, r * 1.42);
    }
  }
  if (rhino)
    part("tip", 0xe8d4a6, 0, nose.y + 0.69, nose.z, 0.55, 1.57, 0.58, 0.41);
  curve(
    e,
    "rod",
    shade,
    [
      new V(0, y, -1.35),
      new V(0.33 * sin(t * 3), y - 0.26, -2.6),
      new V(0.67 * sin(t * 3 - 0.72), y - 1.33 + run, -3.73),
    ],
    wolf ? 0.74 : 0.28,
    0.16,
    7,
  );
  pose();
}
export function hunt(e) {
  const { center, watch, rock, box, hit } = e;
  const gully = (s) =>
      Math.max(...[205, 525, 868].map((z) => 1 - sm(abs(s - z), 4, 12))),
    terrain = (x, s) =>
      4 * sin(0.025 * s) +
      2 * cos(0.074 * x + 0.017 * s) +
      sm(abs(x - center(s)), 45, 106) * (41 + 16 * cos(0.049 * s)) -
      gully(s) * 6;
  forest(e, terrain, "pine", 940);
  for (let i = 0; i < 470; i++) {
    const s = random() * 1150,
      x = center(s) + (i % 2 ? 1 : -1) * (54 + random() * 43);
    rock(
      i % 3 ? 0x646363 : 0xbac7c8,
      x,
      terrain(x, s) + 2,
      -s,
      17,
      18 + random() * 20,
      21,
      0.15,
      i,
      0.21,
    );
  }
  const packs = [];
  for (const [i, s] of e.stations.entries()) {
    if (i % 3 === 0) {
      for (let k = 0; k < 5; k++) {
        const x = center(s) + (k % 2 ? 1 : -1) * 49,
          z = s + 13 * k;
        hut(e, x, terrain(x, z), z, 0x734d33, 0x343837);
        for (let j = 0; j < 8; j++)
          e.part(
            "rod",
            0x644329,
            x + 7 + (j % 3),
            terrain(x, z) + 0.5 + Math.floor(j / 3),
            -z,
            1.08,
            9,
            1.08,
            PI / 2,
          );
      }
    }
    if (i % 3 === 1)
      for (let j = 0; j < 10; j++) {
        const x = e.path(-2, s + j * 4),
          z = s + j * 4,
          y = terrain(x, z);
        for (let side of [-1, 1])
          rock(0x515252, x + side * 8, y + 4, -z, 7, 16, 9, 0.1, j);
        rock(0x788083, x, y + 12, -z, 23, 9, 10, 0.1, j * 0.1);
      }
    if (i % 2 === 0) {
      const pack = { s, members: [], target: null };
      for (let j = 0; j < 6; j++) {
        const z = s + random() * 15 + Math.floor(j / 2) * 17,
          x = e.path(j % 2 ? 1 : -1, z) + random() * 17 - 8.5;
        pack.members.push(
          animal(
            point(x, terrain(x, z), z),
            "wolf",
            j === 0 ? 1.55 : 1.21,
            (j % 2 ? -1.52 : 1.52) + random() - 0.5,
          ),
        );
      }
      packs.push(pack);
      watch(pack.members[0].p, 12);
    }
  }
  for (let s of [205, 525, 868])
    for (let j = -20; j <= 20; j++) {
      const x = j * 4;
      box(0xa3d2dd, x, terrain(x, s) + 2, -s, 4.4, 0.57, 14, 0, 0, 0.02);
    }
  for (let i = 0; i < 1800; i++) {
    const s = random() * 1100,
      x = center(s) + random() * 134 - 67,
      y = terrain(x, s);
    if (gully(s) > 0.1) continue;
    if (i % 4 === 0) rock(0x646561, x, y, -s, 2.7, 1.33, 1.86, i, s);
    else
      for (let j = -2; j <= 2; j++)
        e.part(
          "leaf",
          j % 2 ? 0x506844 : 0x899554,
          x + j * 0.31,
          y + 0.43,
          -s,
          0.29,
          1.61,
          0.23,
          0.22,
          s,
          j * 0.38,
        );
  }
  let catches;
  return {
    terrain,
    height: (x, s) => terrain(x, s) + gully(s) * 2.38,
    reset() {
      catches = 0;
      for (let b of packs) {
        b.target = null;
        b.call = 0;
        b.members.forEach(restore);
      }
    },
    tick(t, dt) {
      let pursuing = 0;
      for (const pack of packs) {
        const scout = pack.members[0];
        pack.call = Math.max(0, pack.call - dt);
        if (!pack.target || pack.target.home || pack.target.s > pack.s + 120) {
          pack.target = e.cars
            .filter(
              (c) =>
                !c.home && c.s > pack.s - 48 && c.s < pack.s + 66 && !c.safe,
            )
            .sort(
              (a, b) => a.p.distanceTo(scout.p) - b.p.distanceTo(scout.p),
            )[0];
          if (pack.target) {
            pack.call = 1.16;
            e.event("howl");
          }
        }
        for (const [j, a] of pack.members.entries()) {
          a.cool -= dt;
          const c = pack.target,
            active = c && a.cool < 0 && pack.call <= 0;
          let dest = a.origin.clone(),
            speed = 4;
          if (active) {
            pursuing++;
            a.fatigue += dt;
            dest.copy(c.p);
            const side = j % 2 ? 1 : -1,
              dist = a.p.distanceTo(c.p);
            if (j > 1 && dist > 9) {
              dest.x += side * sm(dist, 9, 31) * 12;
              dest.z -= j > 3 ? 26 : 10;
            }
            speed = j > 3 ? 22 : 20;
            if (dist < 4.7 && hit(c, 0.93, "pounce")) {
              a.cool = 3;
              catches++;
            }
            if (a.fatigue > 10) {
              a.cool = 4;
              a.fatigue = 0;
            }
          }
          steer(a, dest, speed, dt);
          const s = -a.p.z;
          a.air = gully(s);
          a.p.y = terrain(a.p.x, s) + a.air * 8;
          quadruped(
            e,
            a,
            terrain,
            t,
            j === 0 ? sin((pack.call * PI) / 1.16) : 0,
          );
        }
      }
      return `${pursuing} IN PURSUIT · ${catches} POUNCES`;
    },
    drive(c) {
      if (gully(c.s)) c.rise = 4.8 * gully(c.s);
    },
  };
}
export function badlands(e) {
  const { path, center, watch, part, pose, ball, limb, rock, nearest, hit } = e;
  function tunnel(x, s) {
    const i = clamp(Math.round((s - 84) / 87), 0, 11),
      z = s - e.stations[i];
    return (
      6 *
      sm(z, -10, 16) *
      (1 - sm(z, 37, 61)) *
      (1 - sm(abs(x - path(i % 2 ? -1 : 1, s)), 4, 10))
    );
  }
  const terrain = (x, s) =>
    1.4 * sin(s * 0.042 + x * 0.054) -
    tunnel(x, s) +
    sm(abs(x - center(s)), 50, 94) * (23 + 17 * sin(0.058 * s));
  for (let j = 0; j < 380; j++) {
    const s = random() * 1140,
      x = center(s) + (j % 2 ? 1 : -1) * (51 + random() * 44),
      h = 8 + random() * 36,
      y = terrain(x, s);
    for (let k = 0; k < 4; k++)
      rock(
        [0x813e27, 0xb3653b, 0xc8804b, 0xe2ac74][k],
        x + k * 0.5,
        y + h * k * 0.22,
        -s,
        20 - k * 2,
        h * 0.48,
        18,
        0.1,
        j,
      );
    if (j % 2)
      for (let k = 0; k < 6; k++)
        part("tip", 0xfce5c8, x + 9 + k, y + 4, -s, 3, 11, 4, 0.3, 0, 0.11 * k);
  }
  const bugs = [];
  for (const [i, s] of e.stations.entries()) {
    const l = i % 2 ? -1 : 1;
    for (let j = 0; j < 14; j++) {
      const z = s + j * 4,
        x = path(l, z),
        y = terrain(x, z);
      for (let d of [-1, 1]) {
        rock(0x975638, x + 8 * d, y + 5, -z, 7, 18, 9, 0.1, j);
        e.box(0x4d3025, x + 5 * d, y + 4, -z, 0.64, 9, 0.71);
        e.box(
          0x362626,
          x + 1.85 * d,
          y + 0.09,
          -z,
          0.22,
          0.24,
          4.8,
          0,
          Math.atan((path(l, z - 1) - path(l, z + 1)) / 2),
        );
      }
      rock(0x7f412e, x, y + 11, -z, 25, 7, 11, 0.1, j * 0.19);
      e.box(0x65412c, x, y + 8, -z, 12, 1, 1);
      e.glow(0xffb04d, x, y + 7.42, -z, 0.8, 0.5, 0.42);
    }
    for (let j = 0; j < 5; j++) {
      const z = s + random() * 48 - 24,
        x = path(j - 2, z) + random() * 10 - 5,
        b = animal(
          point(x, terrain(x, z), z),
          "scorpion",
          j % 2 ? 0.63 : 1.74,
          random() * PI * 2,
        );
      bugs.push(b);
      if (j === 2) watch(b.p, 13);
    }
  }
  let grabs;
  return {
    terrain,
    close: true,
    risk: (l, s) => (tunnel(path(l, s), s) > 1 ? -0.42 : 0),
    drive(c) {
      if (tunnel(c.p.x, c.s) > 2) c.drag = 1.33;
    },
    reset() {
      grabs = 0;
      for (let a of bugs) {
        restore(a);
        a.wake = a.size > 1 ? 0.87 : 0;
        a.hold = null;
      }
    },
    tick(t, dt) {
      for (const [i, a] of bugs.entries()) {
        const p = a.p,
          c = nearest(p, 36);
        a.cool -= dt;
        const rival = bugs[i % 5 === 0 ? i + 2 : i - (i % 5)],
          duel = !c && rival !== a && a.size > 1 && rival.p.distanceTo(p) < 30;
        a.wake += ((c || duel ? 1 : 0) - a.wake) * (1 - Math.exp(-dt * 4));
        const dest = c?.p || (duel ? rival.p : a.origin);
        if (!a.hold) {
          steer(a, dest, c ? 13 : 3, dt);
          if (duel && p.distanceTo(rival.p) < 10) {
            const away = p.clone().sub(rival.p).setY(0).normalize();
            p.addScaledVector(away, dt * (5 + sin(t * 5) * 3));
          }
        }
        p.y = terrain(p.x, -p.z) - 2.4 * (1 - a.wake);
        if (c && a.cool <= 0 && hitClaws(a, c) && hit(c, 1.22, "grip")) {
          grabs++;
          a.cool = 4;
          a.hold = c;
        }
        if (a.hold) {
          if (!a.hold.stun) a.hold = null;
          else {
            a.hold.rise = 1.2;
            a.hold.tilt = 0.35;
          }
        }
        pose(p, a.yaw, a.size);
        const shell = 0x633125;
        for (let j = 0; j < 6; j++)
          ball(
            j % 2 ? 0x974321 : shell,
            0,
            1.14,
            1.42 - j * 0.67,
            3.12 - j * 0.19,
            1.64,
            1.38,
          );
        for (const d of [-1, 1]) {
          for (let j = 0; j < 4; j++) {
            const f = a.phase + j * PI + (d < 0 ? PI : 0),
              knee = new V(d * 2.51, 1.94, 1.56 - j * 1.08),
              toe = new V(
                d * 3.8,
                0.54 * Math.max(0, sin(f)),
                2 - j * 1.44 + 0.47 * cos(f),
              );
            limb("rod", shell, new V(d, 1, 1 - j * 0.7), knee, 0.32);
            limb("tip", shell, knee, toe, 0.43);
            ball(0x9a502d, ...knee, 0.57, 0.55, 0.55);
          }
          const grip = a.hold
            ? a.hold.p
                .clone()
                .sub(p)
                .applyAxisAngle(up, -a.yaw)
                .divideScalar(a.size)
            : null;
          const claw = grip
            ? grip.add(new V(d * 1.04, 0, -0.38))
            : new V(d * 2.23, 1.53, 3.46 + (duel ? sin(t * 5) : 0));
          limb("rod", shell, new V(d, 1, 1), claw, 0.61);
          ball(0x9e4825, ...claw, 1.53, 1.12, 2.1);
          for (let f of [-1, 1])
            limb(
              "tip",
              shell,
              claw.clone().add(new V(f * 0.42, 0, 0.39)),
              claw.clone().add(new V(f * (a.hold ? 0.06 : 0.78), 0, 2.55)),
              0.71,
            );
          ball(0xffa531, d * 0.43, 1.84, 1.64, 0.21, 0.22, 0.2);
        }
        const strike = a.hold ? sin((PI * a.hold.stun) / 1.22) : 0;
        curve(
          e,
          "rod",
          shell,
          [
            new V(0, 1, -2),
            new V(0.5, 2.5, -4),
            new V(sin(t), 6, -2),
            new V(0, 6.32 - strike, 1.3),
            new V(0, 4.86 - strike * 2.4, 2.3 + strike * 1.45),
          ],
          1.13,
          0.47,
          11,
        );
        part(
          "tip",
          0x2e1a1a,
          0,
          4.38 - strike * 2.4,
          2.3 + strike * 1.45,
          0.46,
          1.32,
          0.46,
          PI,
        );
        pose();
      }
      return `${grabs} PINCER GRABS`;
    },
  };
  function hitClaws(a, c) {
    const q = c.p
      .clone()
      .sub(a.p)
      .applyAxisAngle(up, -a.yaw)
      .divideScalar(a.size);
    return abs(q.x) < 1.95 && q.z > 1.6 && q.z < 5.44;
  }
}
