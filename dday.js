import { coast } from "./coast.js";
import * as T from "three";
import { vehicle, rotateFans } from "./vehicle.js";
import { plane } from "./airpatrol.js";
const V = T.Vector3,
  { sin, cos, PI, random } = Math,
  iron = 0x343b39,
  stone = 0x87847b,
  olive = 0x61644a,
  sand = 0xb9a17a;
export function dday() {
  const scene = new T.Scene();
  scene.background = new T.Color(0xd3d6ce);
  scene.fog = new T.FogExp2(0xd8d4c6, 0.007);
  const sun = new T.DirectionalLight(0xffe1b2, 2.45);
  sun.position.set(-44, 55, 24);
  scene.add(sun, new T.HemisphereLight(0xdbeeff, 0xa89178, 1.7));
  const cube = new T.BoxGeometry(),
    round = new T.CylinderGeometry(0.5, 0.5, 1, 16),
    rock = new T.DodecahedronGeometry(0.5),
    mat = new T.MeshStandardMaterial({ roughness: 0.88 }),
    dummy = new T.Object3D();
  function batch(g, n) {
    const m = new T.InstancedMesh(g, mat, n);
    m.count = 0;
    m.frustumCulled = false;
    scene.add(m);
    return m;
  }
  const blocks = batch(cube, 30000),
    rocks = batch(rock, 6000),
    rollers = batch(round, 1400),
    tracks = batch(cube, 600),
    sparks = batch(rock, 1800);
  function put(c, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0, b = blocks) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz, "YXZ");
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    b.setMatrixAt(b.count, dummy.matrix);
    b.setColorAt(b.count++, new T.Color(c));
  }
  function group(x, y, z) {
    const m = new T.Group();
    scene.add(m);
    m.position.set(x, y, z);
    return m;
  }
  function part(g, c, x, y, z, w, h, d, geo = cube) {
    const m = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({ color: c, roughness: 0.73 }),
    );
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  }
  const beach = coast(scene);
  for (let i = 0; i < 4700; i++) {
    const x = random() * 380 - 190,
      z = 32 - random() * 380,
      r = 0.07 + random() ** 4 * (Math.abs(x) > 68 ? 9 : 0.73);
    put(
      i % 2 ? sand : 0x8d826a,
      x,
      beach.height(x, z),
      z,
      r,
      r * 0.55,
      r * 1.3,
      i,
      0,
      0,
      rocks,
    );
  }
  const lines = [-57, -140, -223],
    lanes = [-39, 0, 39],
    gates = [];
  // Each trench is assembled in local coordinates along an angular polyline.
  function trench(x, z, X, Z, tier = 0) {
    const length = Math.hypot(X - x, Z - z),
      n = Math.ceil(length / 4),
      w = length / n,
      a = Math.atan2(z - Z, X - x);
    for (let j = 0; j < n; j++) {
      const at = (c, u, y, v, W, H, D, r = 0) => {
        const l = (j + 0.5) * w + u;
        put(
          c,
          x + l * cos(a) + v * sin(a),
          y * (1 + tier * 0.72),
          z - l * sin(a) + v * cos(a),
          W,
          H * (1 + tier * 0.72),
          D,
          a,
          r,
        );
      };
      at(iron, 0, 0.1, 0, w, 0.2, 6);
      at(0x696b62, 0, 0.25, 0, w - 0.12, 0.17, 4.4);
      for (let k = -3; k <= 3; k++)
        at(0x494943, (k * w) / 8, 0.35, 0, 0.044, 0.04, 4);
      for (let s of [-1, 1]) {
        at(stone, 0, 2, s * 3.25, w + 0.08, 4.5, 1.84, s * 0.32);
        at(0x505453, 0, 2, s * 2.19, w, 4, 0.26);
        at(0xa9a495, 0, 4.14, s * 2.72, w, 0.36, 1.67);
        at(iron, -w * 0.45, 2, s * 2, 0.22, 4, 0.31);
        at(0x6c6c62, 0, 2.1, s * 2, w * 0.79, 3, 0.17);
        at(0x787971, -w * 0.42, 2, s * 4.25, 0.28, 4.87, 0.45, s * 0.34);
        for (let h of [1, 3.3]) at(iron, 0, h, s * 1.9, w, 0.12, 0.14);
      }
      if (j % 4 === 1) at(iron, 0, 4, 0, 0.32, 0.31, 5.4);
    }
  }
  // The junctions are empty squares. Side panels stop at each junction so
  // both the cross gallery and its branches remain physically traversable.
  function gallery(x, z, length, lateral, tier) {
    const n = Math.ceil(length / 4),
      w = length / n;
    for (let j = 0; j < n; j++) {
      const u = (j + 0.5) * w - length / 2;
      const section = (c, v, y, width, h, depth, angle = 0) =>
        put(
          c,
          x + (lateral ? u : v),
          y,
          z + (lateral ? -v : u),
          width,
          h,
          depth,
          lateral ? PI / 2 : 0,
          0,
          angle,
        );
      section(0x43494a, 0, 0.02, 10, 0.13, w - 0.07);
      section(stone, 0, 7.5, 13, 1.1 + tier * 0.43, w + 0.02);
      section(iron, 0, 6.27, 10, 0.32, 0.33);
      for (const side of [-1, 1]) {
        section(0x656761, side * 5.54, 3.35, 1.24, 7, w + 0.01);
        section(0x41494b, side * 4.88, 3.4, 0.25, 6.8, 0.39);
        section(0x87867b, side * 6.86, 3.35, 1.5, 7.8, w - 0.06, side * 0.32);
        section(0x52585a, side * 4.32, 5.83, 0.37, 2.25, 0.44, side * 0.74);
        section(0xdda249, side * 4.77, 1.5, 0.12, 0.23, w);
        section(0xaaa392, side * 5.97, 8.4 + tier * 0.2, 1, 0.8, w - 0.18);
        section(0xffdfa0, side * 3.5, 6, 0.45, 0.17, 1.78);
      }
    }
  }
  for (const [r, z] of lines.entries()) {
    const extra = r * 3.4;
    for (let j = 0; j <= 3; j++) {
      const x = -58.5 + j * 39;
      trench(x - 13.5, z, x - 6, z - 6, r);
      trench(x + 6, z - 6, x + 13.5, z, r);
      // Hollow bunker with an open back, battered front and split roof cap.
      put(stone, x, 3.5 + extra / 2, z - 2, 13, 7 + extra, 2.2, 0.0, -0.19);
      put(iron, x, 5.4 + extra, z - 0.23, 10, 0.92, 0.4);
      put(0xa5a093, x, 7.13 + extra, z - 6, 14, 0.95, 11);
      for (let side of [-1, 1]) {
        put(stone, x + side * 5.84, 3.5 + extra / 2, z - 6, 1.48, 7 + extra, 9);
        put(
          0x666761,
          x + side * 5.65,
          3.35 + extra / 2,
          z - 0.55,
          1.25,
          7.6 + extra,
          2,
          0,
          -0.21,
        );
        for (let h = 0; h <= r; h++)
          put(iron, x, 2 + h * 3, z - 0.38, 12, 0.26, 0.42);
        for (let k = 0; k < 6; k++)
          put(
            sand,
            x + side * 5,
            7.86 + extra,
            z - 8 + k,
            1.13,
            0.72,
            1.38,
            0.1,
            0,
            0,
            rocks,
          );
      }
      put(iron, x, 7.75 + extra, z - 6, 3, 0.45, 3, 0, 0, 0, rollers);
      if (r) {
        const nodes = [-58.5, -39, -19.5, 0, 19.5, 39, 58.5];
        gallery(x, z - 20, 17, false, r);
        if (r === 2) gallery(x, z - 46, 15, false, r);
        if (!j)
          for (const [k, X] of nodes.entries()) {
            put(stone, X, 7.5, z - 33.5, 10, 1.1 + r * 0.43, 10);
            if (k) gallery(X - 9.75, z - 33.5, 9.5, true, r);
            if (k % 2) {
              gallery(X, z - 23, 11, false, r);
              gallery(X, z - 44, 11, false, r);
            }
          }
      }
    }
    for (const [i, x] of lanes.entries()) {
      const wall = group(x, 0, z),
        tower = group(x + 9, 0, z - 13);
      for (let j = -2; j <= 2; j++) {
        part(wall, stone, j * 2.4, 2.37, 0, 2.38, 4.74, 3.8);
        part(wall, 0x65685e, j * 2.4, 2.17, 2.17, 2.26, 4.97, 0.53).rotation.x =
          -0.33;
        part(wall, 0xb5ae9b, j * 2.4, 4.82, 0, 2.39, 0.33, 4);
      }
      wall.scale.y = 1 + r * 0.69;
      for (let k = -2; k <= 2; k++)
        part(wall, iron, k * 2.4, 2.35, 2.42, 0.19, 5, 0.28).rotation.x = -0.33;
      put(0x646861, x + 9, 1.3, z - 13, 7, 2.6, 7, 0, 0, 0, rollers);
      part(tower, iron, 0, 3.42, 0, 4, 1.74, 4, round);
      part(tower, olive, 0, 4.65, 0, 3.6, 1.48, 3);
      for (let s of [-1, 1])
        part(tower, iron, s * 0.72, 4.5, 2.6, 0.39, 0.38, 3.4);
      const light = part(tower, 0xff4422, 0, 5.6, 0, 1.1, 0.43, 1.1, round);
      light.material.emissive.set(0xff3010);
      const ring = new T.Mesh(
        new T.TorusGeometry(2.5, 0.13, 8, 36),
        new T.MeshBasicMaterial({ color: 0xffbb37 }),
      );
      ring.rotation.x = PI / 2;
      ring.position.set(
        r ? x - 19.5 : x + 5,
        0.32,
        z - (r === 2 ? 51 : r ? 33.5 : 16),
      );
      scene.add(ring);
      const doors = [];
      for (let k = 0; k < r; k++) {
        const door = group(k ? x - 19.5 : x - 9.75, 0, z - (k ? 44 : 33.5));
        door.rotation.y = k ? 0 : PI / 2;
        for (let n = 0; n < 7; n++)
          part(door, n % 2 ? 0x525a57 : iron, 0, n + 0.5, 0, 9.55, 0.98, 0.4);
        for (let n = -4; n <= 4; n++)
          part(door, 0xff981c, n, 0.5, 0.24, 0.4, 0.88, 0.09).rotation.z = -0.4;
        doors.push(door);
      }
      gates.push({ doors, wall, tower, light, ring, x, z, i, r });
    }
  }
  for (let j = 0; j < 80; j++) {
    const x =
        (j % 2 ? 1 : -1) * (13 + 39 * (j % 3 === 0 ? 1 : 0) + random() * 9),
      z = 20 - random() * 260;
    if (z < -42) continue;
    for (let a of [-0.8, 0.8]) put(iron, x, 1, z, 0.34, 3.48, 0.37, j, a);
    put(iron, x, 1, z, 3.5, 0.32, 0.32, j);
  }
  const exit = new T.Mesh(
    new T.TorusGeometry(10, 0.39, 8, 64),
    new T.MeshBasicMaterial({ color: 0xffcb40 }),
  );
  exit.position.set(0, 4, -290);
  scene.add(exit);
  function tank(x, i) {
    const root = group(x, 0, 0),
      wheels = [];
    part(root, olive, 0, 2, 0, 5.8, 2, 8.3);
    part(root, 0x828168, 0, 2.62, -3.8, 5.5, 0.84, 2).rotation.x = -0.34;
    part(root, iron, 0, 3.13, 0, 4, 0.51, 4, round);
    part(
      root,
      olive,
      0,
      3.94,
      0,
      4.57,
      1.54,
      4.42,
      new T.CylinderGeometry(0.41, 0.5, 1, 8),
    );
    part(root, iron, 0, 4.8, 0.31, 1.84, 0.24, 1.84, round);
    part(root, iron, 0, 4, -4, 0.47, 0.47, 6);
    part(root, olive, 0, 4, -2, 1.34, 1.15, 1.5);
    for (let j = -5; j <= 5; j++)
      part(root, iron, j * 0.27, 2.15, 4.18, 0.16, 0.87, 0.12);
    for (let side of [-1, 1]) {
      part(root, 0x882a1e, side * 2.33, 2.45, 4.21, 0.52, 0.25, 0.14);
      part(root, 0x989077, side * 1.97, 3.23, 2.8, 1.49, 0.73, 1.42);
      for (let j of [-1, 1])
        part(root, iron, side * 1.97 + j * 0.42, 3.23, 2.8, 0.12, 0.77, 1.5);
      part(root, iron, side * 1.51, 5.25, 1.13, 0.066, 3.2, 0.066).rotation.z =
        -side * 0.09;
      for (let j = -3; j <= 3; j++) {
        part(root, 0x767658, side * 3.53, 2.34, j * 1.22, 0.18, 0.63, 1.16);
        part(root, iron, side * 3.64, 2.35, j * 1.22, 0.12, 0.15, 0.16);
      }
    }
    for (let s of [-1, 1]) {
      part(root, olive, s * 2.96, 2.48, 0, 1.48, 0.24, 9.12);
      part(root, 0xffe8a9, s * 2.36, 2.32, -4.64, 0.4, 0.32, 0.17);
      for (let k = -2; k <= 2; k++) {
        const wheel = new T.Group();
        wheel.position.set(s * 2.98, 1.14, k * 1.76);
        root.add(wheel);
        wheels.push(wheel);
        for (let [r, c, d] of [
          [1.81, iron, 1],
          [1.5, olive, 1.09],
          [0.67, iron, 1.18],
        ])
          part(wheel, c, 0, 0, 0, r, d, r, round).rotation.z = PI / 2;
        for (let n = 0; n < 6; n++)
          part(
            wheel,
            0xaca58c,
            s * 0.56,
            0.53 * cos((n * PI) / 3),
            0.53 * sin((n * PI) / 3),
            0.11,
            0.13,
            0.13,
          );
      }
    }
    return { root, wheels, x, i };
  }
  const tanks = lanes.map(tank),
    cars = lanes.map((x, i) => {
      const mesh = vehicle();
      scene.add(mesh);
      return { mesh, i, x };
    }),
    planes = lanes.map(() => plane(scene)),
    particles = [];
  function burst(p, n) {
    for (let k = 0; k < n; k++)
      particles.push({
        p: p.clone(),
        v: new V(random() * 20 - 10, random() * 16, random() * 18 - 9),
        life: 1 + random(),
        size: 0.22 + random() * 1.23,
      });
  }
  // Closed belt: lower straight, front arc, upper return and rear arc. Bottom links cancel chassis translation.
  function belt(tank) {
    const L = 14.08 + 2 * PI,
      step = L / 48;
    for (let j = 0; j < 48; j++) {
      let u = (j * step + tank.travel) % L,
        y = 0.14,
        z = -3.52 + u,
        a = 0;
      if (u > 14.08 + PI) {
        a = u - 14.08 - PI + PI;
        z = -3.52 + sin(a);
        y = 1.14 - cos(a);
      } else if (u > 7.04 + PI) {
        a = PI;
        y = 2.14;
        z = 3.52 - (u - 7.04 - PI);
      } else if (u > 7.04) {
        a = u - 7.04;
        z = 3.52 + sin(a);
        y = 1.14 - cos(a);
      }
      for (let s of [-1, 1]) {
        const X = tank.x + s * 2.98,
          Z = tank.root.position.z + z;
        put(iron, X, y, Z, 1.32, 0.17, step * 0.95, 0, -a, 0, tracks);
        put(
          0x777467,
          X,
          y - 0.1 * cos(a),
          Z + 0.1 * sin(a),
          1.38,
          0.075,
          0.12,
          0,
          -a,
          0,
          tracks,
        );
      }
    }
  }
  const rays = tanks.map(() => {
    const m = new T.Mesh(cube, new T.MeshBasicMaterial({ color: 0xffad38 }));
    scene.add(m);
    return m;
  });
  let t, focus, impacts, finished;
  function reset() {
    finished = t = focus = impacts = 0;
    particles.length = 0;
    for (const g of gates) {
      g.wall.visible = true;
      g.open = g.off = false;
      g.hold = 0;
      g.ring.material.color.set(0xffbb37);
      g.wall.position.x = g.x;
      g.wall.scale.x = 1;
      g.light.material.color.set(0xff4422);
      g.ring.visible = true;
      g.light.material.emissive.set(0xff3010);
      g.tower.rotation.set(0, 0, 0);
    }
    tanks.forEach((b, i) => {
      b.root.position.z = 13;
      b.travel = b.stage = 0;
      b.wait = 0;
      const c = cars[i];
      c.mesh.position.set(c.x, 1.24, 24);
      c.route = [];
      c.stun = 0;
      c.home = false;
      c.mode = "COVER";
      planes[i].root.visible = false;
      planes[i].spent = false;
    });
    update(0);
  }
  function update(dt) {
    t += dt;
    beach.time.value = t;
    tracks.count = sparks.count = 0;
    for (const g of gates)
      g.doors.forEach((door, k) => {
        const p = cars[g.i].mesh.position,
          near = Math.hypot(p.x - door.position.x, p.z - door.position.z) < 3.2;
        door.position.y =
          g.off || near
            ? 6.1
            : 6.1 *
              T.MathUtils.smoothstep(sin(t * 1.42 + g.i + k * 2), 0.06, 0.78);
      });
    for (const g of gates)
      if (!g.off) g.tower.rotation.y = sin(t * 1.6 + g.i) * 0.84;
    for (const b of tanks) {
      const { i, x, root } = b,
        c = cars[i],
        p = c.mesh.position,
        g = gates[b.stage * 3 + i],
        jet = planes[i];
      const stop = g ? g.z + 18 : -261,
        move = Math.min(
          Math.max(0, root.position.z - stop),
          dt * (8 + i * 0.54),
        );
      root.position.z -= move;
      b.travel += move;
      for (const wheel of b.wheels) wheel.rotation.x = -b.travel / 0.91;
      belt(b);
      if (g && !g.open && root.position.z <= stop + 0.01) {
        b.wait += dt;
        g.wall.position.x = x + 0.1 * sin(56 * t) * Math.min(b.wait, 1);
        if (b.wait > 1.15 + g.r * 1.6) {
          g.open = true;
          g.wall.visible = false;
          burst(new V(x, 2, g.z), 95);
          b.wait = 0;
          c.mode = "RUSH";
          c.route = [
            [x - 6.5, g.z + 25],
            [x - 6.5, g.z + 11],
            [x, g.z + 5],
            [x, g.z - 5],
          ];
          if (g.r) c.route.push([x, g.z - 33.5], [x - 19.5, g.z - 33.5]);
        }
      }
      let goal = new V(x, 1.24, root.position.z + 10),
        speed = 11;
      const ray = rays[i];
      ray.visible = false;
      if (g) {
        const breach = b.wait % 1.6 > 0.84;
        if (breach || (t * 3 + i) % 1 < 0.22) {
          const start = breach
            ? new V(x, 4, g.z + 11)
            : g.tower.position.clone().add(new V(0, 5, 0));
          const end = breach
            ? new V(x, 2, g.z)
            : g.open
              ? p
              : root.position.clone().add(new V(0, 3, 0));
          ray.visible = true;
          ray.position.lerpVectors(start, end, 0.5);
          ray.lookAt(end);
          ray.scale.set(
            breach ? 0.34 : 0.06,
            breach ? 0.34 : 0.06,
            start.distanceTo(end),
          );
        }
        if (!g.open && b.stage && p.z < root.position.z + 7) {
          goal.set(x + 6.3, 1.24, p.z - 1);
          if (p.x >= x + 6) goal.copy(p);
        }
      }
      if (g?.open) {
        speed = 21;
        goal.copy(g.ring.position).setY(1.24);
        if (c.route.length) {
          const [X, Z] = c.route[0];
          goal.set(X, 1.24, Z);
          if (goal.distanceTo(p) < 0.85) c.route.shift();
        }
        if (g.r && p.z < g.z - 16) {
          speed = 12;
          for (const door of g.doors) {
            const d = Math.hypot(p.x - door.position.x, p.z - door.position.z);
            if (d < 4.5 && door.position.y < 3.5) speed = 0;
          }
          ray.visible = false;
        }
        if (!c.route.length && p.distanceTo(g.ring.position) < 2.3 && !c.stun) {
          g.hold += dt;
          g.ring.material.color.setHSL(0.1 + g.hold * 0.12, 1, 0.55);
        }
        if (g.hold > 0.32 + g.r * 0.68) {
          g.off = true;
          g.ring.visible = false;
          g.light.material.emissive.set(0x003322);
          g.light.material.color.set(0x252825);
          g.tower.rotation.x = 0.28;
          burst(g.light.getWorldPosition(new V()), 16);
          b.stage++;
          if (g.r === 1)
            c.route = [
              [x, g.z - 33.5],
              [x, g.z - 52],
            ];
          if (g.r === 2)
            c.route = [
              [x - 19.5, g.z - 56],
              [x, g.z - 56],
            ];
          c.mode = "COVER";
        }
      }
      if (!g) {
        goal.set(0, 1.24, -290);
        speed = 18;
        if (p.z > -265) goal.set(x + 3, 1.24, -270);
        if (p.z <= -289) c.home = true;
      }
      if (c.route.length && !g?.open) {
        const [X, Z] = c.route[0];
        goal.set(X, 1.24, Z);
        if (goal.distanceTo(p) < 0.85) c.route.shift();
      }
      const age = t - (4 + i * 9);
      if (age >= 0 && !jet.spent) {
        const u = Math.min(1, age / 4);
        jet.root.visible = true;
        jet.prop.rotation.z = t * 41;
        jet.root.position
          .copy(p)
          .add(
            new V(
              (i === 1 ? -1 : 1) * 48 * (1 - u),
              47 * (1 - u * u),
              78 * (1 - u),
            ),
          );
        jet.root.lookAt(jet.root.position.clone().multiplyScalar(2).sub(p));
        jet.root.rotateZ(0.6 * sin(u * PI));
        if (u === 1) {
          jet.spent = true;
          jet.root.visible = false;
          burst(p, 85);
          c.stun = 1.25;
          impacts++;
        }
      }
      c.stun = Math.max(0, c.stun - dt);
      const delta = goal.sub(p),
        len = delta.length();
      if (len > 0.01 && !c.stun && !c.home) {
        p.addScaledVector(delta, Math.min(1, (dt * speed) / len));
        c.mesh.quaternion.rotateTowards(
          new T.Quaternion().setFromAxisAngle(
            new V(0, 1, 0),
            Math.atan2(-delta.x, -delta.z),
          ),
          dt * 6,
        );
      }
      rotateFans(c.mesh, dt, 1400);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const q = particles[i];
      q.life -= dt;
      q.v.y -= 18 * dt;
      q.p.addScaledVector(q.v, dt);
      if (q.life < 0 || q.p.y < 0) {
        particles.splice(i, 1);
        continue;
      }
      const s = q.size * Math.min(1, q.life * 3);
      put(
        q.life > 1.53 ? 0xff8c23 : 0x746c5e,
        ...q.p,
        s,
        s,
        s,
        t,
        t,
        0,
        sparks,
      );
    }
    for (const b of [tracks, sparks]) {
      b.instanceMatrix.needsUpdate = true;
      if (b.instanceColor) b.instanceColor.needsUpdate = true;
    }
    const done = cars.filter((c) => c.home).length;
    if (done === 3 && (finished += dt) > 4) reset();
    return `13 / D-DAY · ${gates.filter((g) => g.open).length} BREACHES · ${gates.filter((g) => g.off).length}/9 OFFLINE · ${impacts} IMPACTS · ${done}/3 HOME`;
  }
  function view(camera, mode) {
    const b = tanks[focus],
      c = cars[focus],
      p = mode === "bull" ? b.root.position : c.mesh.position;
    if (
      mode !== "bull" &&
      lines.slice(1).some((z) => p.z < z - 12 && p.z > z - 56)
    ) {
      const dir = new V(0, 0, -1).applyQuaternion(c.mesh.quaternion);
      camera.position.copy(p).addScaledVector(dir, -3.4);
      camera.position.y = 3.8;
      camera.lookAt(p.clone().addScaledVector(dir, 5));
      return;
    }
    camera.position
      .copy(p)
      .add(mode === "bull" ? new V(14, 9, 12) : new V(6, 7, 12));
    camera.lookAt(p.x, 2, p.z - 10);
  }
  reset();
  return {
    scene,
    tanks,
    cars,
    gates,
    update,
    reset,
    view,
    cycle() {
      focus = (focus + 1) % 3;
    },
  };
}
