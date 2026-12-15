import * as T from "three";
import { construction, shore } from "./construction.js";
import * as C from "cannon-es";
import { rotateFans } from "./vehicle.js";
const V = T.Vector3,
  { PI, sin, cos, random } = Math,
  up = new V(0, 1, 0),
  yellow = 0xffae12,
  iron = 0x344653,
  silver = 0x91a1aa,
  orange = 0xf3541e;
export function site({ scene, deck, cars, box, group, part, beam, pipe, tip }) {
  const world = new C.World({
    gravity: new C.Vec3(0, -18, 0),
    allowSleep: true,
  });
  world.broadphase = new C.SAPBroadphase(world);
  const ground = -29,
    stages = 12,
    floors = [new V(0, 42, 0)],
    routes = [[], [], [], [], []];
  for (const route of routes) route.push(0);
  for (let row = 1; row < stages; row++) {
    const first = floors.length;
    for (let lane = -1; lane <= 1; lane++)
      floors.push(
        new V(
          lane * 70 + 21 * sin(row * 0.85) + random() * 10,
          42 - 4.5 * row,
          -94 * row + random() * 8,
        ),
      );
    routes.forEach((route, i) => route.push(first + [0, 1, 2, 0, 1][i]));
  }
  const finish = new V(0, -25, -94 * stages);
  routes.forEach((r) => r.push(floors.length));
  floors.push(finish);
  function solid(p, w, h, d) {
    let b = new C.Body({
      mass: 0,
      shape: new C.Box(new C.Vec3(w / 2, h / 2, d / 2)),
      position: new C.Vec3(...p),
    });
    world.addBody(b);
  }
  box(0x626469, 0, ground - 1, -560, 1500, 2, 1600);
  solid(new V(0, ground - 1, -560), 1500, 2, 1600);
  for (let i = 0; i < 120; i++) {
    let x = (i % 2 ? 1 : -1) * (170 + random() * 190),
      z = 100 - random() * 1400,
      h = 40 + random() * 126;
    box(0x8799a2, x, ground + h / 2, z, 34, h, 36);
    for (let y = 4; y < h; y += 6)
      box(0x506776, x, ground + y, z, 34.4, 3, 36.4);
  }
  construction(deck, floors, routes, ground, edge, solid);
  for (let i = 0; i < 85; i++) {
    let s = i % 2 ? -1 : 1,
      x = s * (125 + random() * 34),
      z = 45 - random() * 1200;
    box(0x997b56, x, ground + 1, z, 5, 2, 3);
    for (let j = 0; j < 3; j++)
      box(iron, x + j - 1, ground + 1.05, z, 0.12, 2.16, 3.13);
  }
  for (let p of floors) {
    for (let s of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const x = p.x + s * (13 + i * 0.95),
          z = p.z + 14;
        box(iron, x, p.y + 0.06, z, 0.76, 0.12, 0.76);
        tip(orange, x, p.y + 0.69, z, 0.36, 1.23, 0.36);
        pipe(0xffffff, x, p.y + 0.65, z, 0.22, 0.19, 0.22);
      }
    // Site generators, ventilation grilles and work lights on the lower storeys.
    const x = p.x - 12,
      z = p.z + 11,
      y = p.y - 7;
    box(yellow, x, y + 1, z, 5, 2, 2.4);
    box(iron, x, y + 0.28, z, 5.3, 0.42, 2.62);
    for (let i = 0; i < 10; i++)
      box(iron, x - 2 + i * 0.24, y + 1.2, z + 1.22, 0.11, 1.2, 0.08);
    pipe(iron, x + 1.68, y + 2.4, z, 0.15, 1, 0.15);
    for (let s of [-1, 1]) {
      pipe(iron, x + s * 1.8, y + 0.4, z + 1.23, 0.53, 0.33, 0.53, PI / 2);
      pipe(iron, x + s * 1.8, y + 0.4, z - 1.23, 0.53, 0.33, 0.53, PI / 2);
    }
  }
  const bridges = [],
    cranes = [],
    bays = [];
  // Each span meets the open storey at its perimeter. Local -Z points toward the next roof.
  function edge(a, b) {
    let d = b.clone().sub(a).setY(0);
    return a
      .clone()
      .addScaledVector(d, 20 / Math.max(Math.abs(d.x), Math.abs(d.z)));
  }
  function section(parent, length) {
    let g = group(parent, 0, 0, 0);
    for (let j = -3; j <= 3; j++)
      part(
        g,
        j % 2 ? 0xce8a44 : 0xf0b363,
        j * 1.62,
        -0.24,
        0,
        1.59,
        0.48,
        length,
      );
    for (let s of [-1, 1]) {
      for (let y of [1.3, -0.72, -4])
        part(g, y > 0 ? yellow : iron, s * 5.68, y, 0, 0.23, 0.26, length);
      let n = Math.ceil(length / 5);
      for (let k = 0; k <= n; k++) {
        let z = length * (k / n - 0.5);
        part(g, silver, s * 5.68, -1.41, z, 0.23, 5.67, 0.23);
        if (k < n)
          beam(
            g,
            silver,
            new V(s * 5.68, k % 2 ? -4 : -0.6, z),
            new V(s * 5.68, k % 2 ? -0.6 : -4, z + length / n),
            0.21,
          );
      }
      part(g, iron, 0, -4, s * length * 0.46, 11.6, 0.32, 0.35);
      beam(
        g,
        yellow,
        new V(-5.6, -4, s * length * 0.46),
        new V(5.6, -0.46, s * length * 0.46),
        0.22,
      );
    }
    // Batch each rigid frame; the complete truss moves as one physics body.
    const components = g.children.slice(),
      batch = new T.InstancedMesh(
        components[0].geometry,
        new T.MeshStandardMaterial(),
        components.length,
      );
    components.forEach((m, i) => {
      m.updateMatrix();
      batch.setMatrixAt(i, m.matrix);
      batch.setColorAt(i, m.material.color);
      m.material.dispose();
    });
    g.clear();
    g.add(batch);
    return g;
  }
  function crane(b, side) {
    let { mid, len, yaw } = b;
    const radius = 29,
      base = group(deck, mid.x, mid.y, mid.z);
    base.rotation.y = yaw;
    const mast = group(base, side * radius, 0, 0),
      jib = group(mast, 0, 49, 0);
    for (let s of [-1, 1])
      for (let f of [-1, 1])
        part(mast, 0x194783, s * 2, -11, f * 2, 0.52, 120, 0.52);
    for (let k = -70; k < 48; k += 5)
      for (let s of [-1, 1]) {
        beam(mast, 0x225195, new V(s * 2, k, -2), new V(s * 2, k + 5, 2), 0.25);
        beam(mast, 0x225195, new V(-2, k, s * 2), new V(2, k + 5, s * 2), 0.25);
        part(mast, iron, 0, k, s * 2, 4, 0.22, 0.21);
      }
    part(mast, iron, 0, 48, 0, 6, 1.2, 6);
    part(jib, yellow, 0, 7, 0, 2, 14, 2);
    part(jib, yellow, -side * 4, 2, 2, 4, 4, 3);
    part(jib, 0x274963, -side * 4, 2.5, 2.2, 4.18, 2.1, 3.25);
    for (let s of [-1, 1]) {
      for (let y of [1, 4])
        part(jib, yellow, -side * 13, y, s * 1.7, 56, 0.33, 0.33);
      for (let k = -14; k < 41; k += 4)
        part(jib, yellow, -side * k, 2.5, s * 1.7, 0.21, 5, 0.21).rotation.z =
          k % 8 === 2 ? 0.92 : -0.92;
      for (let k of [-13, 19, 39])
        beam(jib, iron, new V(0, 14, 0), new V(-k * side, 4, s * 1.7), 0.145);
    }
    for (let j = 0; j < 5; j++)
      part(jib, 0x64747a, side * (8 + j * 1.5), -0.5, 0, 1.39, 4, 5);
    const trolley = group(jib, -side * radius, 0, 0);
    part(trolley, iron, 0, 0.35, 0, 4, 1, 4);
    const ropes = [-1, 1].map((s) =>
      part(trolley, iron, s * 0.85, 0, 0, 0.14, 1, 0.14),
    );
    const rig = group(trolley, 0, -49, 0),
      platform = section(rig, 10);
    platform.rotation.x = b.pitch;
    for (let s of [-1, 1])
      for (let f of [-1, 1])
        beam(
          rig,
          iron,
          new V(0, 11, 0),
          new V(s * 5.62, 1.35, f * 4.2).applyAxisAngle(
            new V(1, 0, 0),
            b.pitch,
          ),
          0.14,
        );
    part(rig, yellow, 0, 11, 0, 3, 2, 2);
    cranes.push(
      Object.assign(b, {
        jib,
        rig,
        ropes,
        trolley,
        side,
        radius,
        docked: false,
      }),
    );
  }
  for (const route of routes)
    for (let j = 0; j < route.length - 1; j++) {
      const id = route[j] * 100 + route[j + 1];
      if (bridges[id]) continue;
      let a = floors[route[j]],
        b = floors[route[j + 1]],
        start = edge(a, b),
        end = edge(b, a),
        mid = start.clone().lerp(end, 0.5),
        len = start.distanceTo(end),
        dir = end.clone().sub(start).normalize(),
        yaw = Math.atan2(-dir.x, -dir.z),
        pitch = Math.asin(dir.y),
        span = { start, end, mid, len, yaw, pitch, id };
      bridges[id] = span;
      if (route === routes[2] && j % 3 === 1) {
        for (const sign of [-1, 1]) {
          let lip = section(deck, 8);
          lip.position.copy(mid).addScaledVector(dir, sign * (len / 2 - 4));
          lip.rotation.set(pitch, yaw, 0, "YXZ");
        }
        crane(span, 1);
        continue;
      }
      const run = 8,
        slope = 0.24,
        distance = start.distanceTo(end.clone().setY(start.y));
      dir.setY(0).normalize();
      Object.assign(span, {
        distance,
        run,
        ramps: [],
        dir,
        final: j === stages - 1,
      });
      for (let k = 0; k < 2; k++) {
        let p = (k ? end : start)
          .clone()
          .addScaledVector(dir, k ? -run / 2 : run / 2);
        const rampAngle = k ? 0 : Math.atan(slope);
        if (!k) p.y += (run * slope) / 2;
        const g = section(deck, run / Math.cos(rampAngle));
        if ((j > 0 && !k) || (k && !span.final)) {
          const lower = section(deck, run / Math.cos(rampAngle));
          lower.position.copy(p);
          lower.position.y -= 14;
          lower.rotation.set(rampAngle, yaw, 0, "YXZ");
          if (!k) {
            part(lower, orange, 2.9, 1, 0, 5.6, 2, 0.5);
            part(lower, 0xffffff, 2.9, 1, 0, 5.6, 0.35, 0.55);
          }
        }
        for (let s of [-1, 1]) {
          let flag = part(
            g,
            orange,
            s * 4.98,
            0.58,
            -run * 0.36,
            0.38,
            1.25,
            0.38,
          );
          part(g, 0xffffff, s * 4.98, 0.71, -run * 0.36, 0.4, 0.23, 0.4);
        }
        g.position.copy(p);
        g.rotation.set(rampAngle, yaw, 0, "YXZ");
        const body = new C.Body({
          mass: 680,
          shape: new C.Box(new C.Vec3(5.76, 2.67, run * 0.49)),
        });
        let pivot = new V(0, -1.34, 0);
        const legs = [];
        for (const side of [-1, 1]) {
          const h = p.y - ground - 4;
          const center = p
            .clone()
            .add(new V(side * 5.32, 0, 0).applyAxisAngle(up, yaw));
          center.y = ground + h / 2;
          if (
            floors.some(
              (f) =>
                Math.abs(center.x - f.x) < 22 && Math.abs(center.z - f.z) < 22,
            )
          )
            continue;
          const frame = shore(deck, center, yaw, h, run, side);
          const support = new C.Body({
            mass: 210,
            shape: new C.Box(new C.Vec3(0.72, h / 2, run * 0.34)),
          });
          legs.push({ frame, center, support, yaw, side });
        }
        const bay = {
          strain: 0,
          legs,
          g,
          p,
          body,
          pivot,
          q: g.quaternion.clone(),
          id,
          u: k ? 1 - run / distance : 0,
          active: false,
        };
        bays.push(bay);
        span.ramps.push(bay);
      }
    }
  for (let s of [-1, 1]) box(yellow, s * 10, finish.y + 3, finish.z, 1, 6, 1);
  box(orange, 0, finish.y + 5.5, finish.z, 21, 1, 1);
  for (let i = 0; i < 20; i++)
    for (let j = 0; j < 2; j++)
      box(
        (i + j) % 2 ? iron : 0xffffff,
        i - 9.5,
        finish.y + 4.6 - j,
        finish.z,
        1,
        1,
        1,
      );
  let falls, cuts, t, wait, focus, collapsed;
  function reset() {
    falls = cuts = t = wait = focus = collapsed = 0;
    for (let b of bays) {
      for (const l of b.legs) {
        if (b.active) world.removeBody(l.support);
        l.frame.position.copy(l.center);
        l.frame.rotation.set(0, l.yaw, 0);
      }
      if (b.active) world.removeBody(b.body);
      b.cut = false;
      b.strain = 0;
      b.failure = 0;
      b.active = false;
      b.g.position.copy(b.p);
      b.g.quaternion.copy(b.q);
    }
    const rotation = Math.floor(random() * routes.length);
    cars.forEach((c, i) => {
      c.route = routes[(i + rotation) % routes.length];
      c.low = false;
      c.runner = routes.indexOf(c.route) >= 3;
      c.crash = c.speed = 0;
      c.retry = c.landed = false;
      c.step = 0;
      c.d = 0;
      c.board = 0;
      c.contact = null;
      c.aboard = c.unloading = false;
      c.home = false;
      c.mesh.visible = true;
      c.mesh.position.set((i - 2) * 4, 43.27, 9 + i);
      c.mesh.rotation.set(0, 0, 0);
    });
    for (let b of cranes) {
      b.travel = b.sway = b.velocity = 0;
      b.last = b.side * Math.atan2((b.len - 26) / 2, b.radius);
      b.until = 0;
      b.open = 0;
      b.docked = false;
    }
    moveCranes(0);
  }
  function assigned(c, b) {
    return c.route[c.step] * 100 + c.route[c.step + 1] === b.id;
  }
  function moveCranes(dt) {
    for (const b of cranes) {
      const car = cars.find((c) => assigned(c, b) && c.d > 0);
      if (car?.aboard) b.travel = Math.min(1, b.travel + dt / 5.4);
      else if (!car) b.travel = Math.max(0, b.travel - dt / 7);
      const u = T.MathUtils.smootherstep(b.travel, 0, 1),
        lift = sin(PI * u),
        reach = (0.5 - u) * (b.len - 26) * Math.cos(b.pitch);
      // Slew and trolley together to keep the suspended pallet centred on the gap.
      const angle = Math.atan2(reach, b.radius) * b.side;
      const accel = dt ? (angle - b.last) / dt : 0;
      b.last = angle;
      b.velocity += dt * (accel * 2.8 - b.sway * 5.5 - b.velocity * 1.45);
      b.sway += dt * b.velocity;
      b.jib.rotation.y = angle;
      b.trolley.position.x = -b.side * Math.hypot(b.radius, reach);
      b.rig.rotation.set(0, -angle, 0);
      b.rig.position.y = -49 + reach * Math.tan(-b.pitch) + 5 * lift;
      b.rig.position.z = lift * b.sway * 2.4;
      b.rig.rotation.x = lift * b.sway * 0.17;
      b.rig.rotation.z = lift * 0.041 * sin(t * 2);
      for (let r of b.ropes) {
        const bottom = new V(0, 11, 0)
          .applyQuaternion(b.rig.quaternion)
          .add(b.rig.position);
        r.position.y = bottom.y / 2;
        r.position.z = bottom.z / 2;
        r.scale.y = Math.hypot(bottom.y, bottom.z);
        r.rotation.x = Math.atan2(-bottom.z, -bottom.y);
      }
      b.docked = b.travel === 0 || b.travel === 1;
    }
  }
  function transfer(c, b, dt) {
    const p = c.mesh.position,
      dir = b.end.clone().sub(b.start).normalize();
    if (b.jib) {
      if (!c.aboard && !c.unloading) {
        c.board = Math.min(1, c.board + dt * 1.2);
        p.copy(b.start).addScaledVector(dir, 13 * c.board);
        p.y += 1.27;
        if (c.board === 1) c.aboard = true;
      } else if (c.aboard) {
        p.copy(b.rig.localToWorld(new V(0, 1.27, 0)));
        if (b.travel === 1) {
          c.aboard = false;
          c.unloading = true;
        }
      } else {
        c.board = Math.max(0, c.board - dt * 1.2);
        p.copy(b.end).addScaledVector(dir, -13 * c.board);
        p.y += 1.27;
        if (c.board === 0) return true;
      }
    } else {
      const { run, distance, ramps } = b,
        gap = distance - 2 * run;
      const y0 = b.start.y - (c.low ? 14 : 0),
        lip = y0 + run * 0.24;
      if (c.crash) {
        c.crash += dt;
        p.y -= dt * 20 * c.crash;
        c.mesh.rotateX(dt * 3);
        if (p.y < ground + 1 || c.crash > 1.45) {
          c.crash = 0;
          c.retry = true;
          c.d = 0;
          c.low = c.step > 0 && c.route !== routes[2];
          p.copy(b.start).addScaledVector(b.dir, -10);
          p.y = b.start.y + 1.27 - (c.low ? 14 : 0);
        }
        return false;
      }
      if (!c.speed) {
        // Aim just past the catch lip. A short run-up or a bad throttle call changes the actual floor reached.
        const target =
          b.end.y -
          (!b.final && (c.low || c.runner || ramps[1].active) ? 14 : 0);
        const range = gap + 2;
        c.speed =
          range *
          Math.sqrt(9 / (lip + 0.24 * range - target)) *
          (c.retry ? 1 : random() < 0.09 ? 0.77 : 0.985 + random() * 0.03);
      }
      const x = Math.min(distance, c.d * distance + dt * c.speed);
      c.d = x / distance;
      p.copy(b.start).addScaledVector(b.dir, x);
      dir.copy(b.dir);
      const flight = x - run,
        height = lip + 0.24 * flight - 9 * (flight / c.speed) ** 2;
      let y = height;
      dir.y = 0.24 - (18 * flight) / c.speed ** 2;
      function fall() {
        falls++;
        c.crash = 0.001;
        c.speed = 0;
        p.y = y + 1.27;
        return false;
      }
      if (x <= run) {
        y = y0 + x * 0.24;
        dir.y = 0.24;
        if (c.low && x >= 4 && !ramps[0].cut) {
          ramps[0].cut = true;
          ramps[0].strain = 2;
          cuts++;
        }
        if (!c.low && (ramps[0].active || ramps[0].failure > 0.14) && !c.retry)
          return fall();
        if (!c.low) ramps[0].strain += dt * 6;
      } else if (x >= distance - run) {
        if (!c.landed) {
          const delta = height - b.end.y;
          if (delta < -9 && c.route !== routes[2] && !b.final && delta >= -15.5)
            c.low = true;
          else if (delta >= -1.5 && delta < 5 && !ramps[1].active)
            c.low = false;
          else return fall();
          c.landed = true;
        }
        const floor = b.end.y - (c.low ? 14 : 0);
        y = Math.max(height, floor);
        if (y === floor) dir.y = 0;
        if (!c.low) ramps[1].strain += dt * 6;
      }
      p.y = y + 1.27;
      dir.normalize();
      if (x >= distance) {
        c.speed = 0;
        c.retry = c.landed = false;
        return true;
      }
    }
    c.mesh.quaternion.rotateTowards(
      new T.Quaternion().setFromUnitVectors(new V(0, 0, -1), dir),
      dt * 5,
    );
    return false;
  }
  function update(dt) {
    t += dt;
    moveCranes(dt);
    let home = 0;
    for (let c of cars) {
      if (c.home) {
        home++;
        continue;
      }
      if (c.step === stages) {
        let dest = finish.clone().add(new V((c.i - 2) * 3, 1.27, 0));
        const delta = dest.sub(c.mesh.position);
        if (delta.length() < 0.4) {
          c.home = true;
          c.mesh.visible = false;
        } else {
          delta.normalize();
          c.mesh.position.addScaledVector(delta, dt * 16);
          c.mesh.quaternion.rotateTowards(
            new T.Quaternion().setFromUnitVectors(new V(0, 0, -1), delta),
            dt * 5,
          );
          rotateFans(c.mesh, dt, 1400);
        }
        continue;
      }
      const id = c.route[c.step] * 100 + c.route[c.step + 1],
        b = bridges[id],
        p = c.mesh.position;
      if (c.d) {
        if (transfer(c, b, dt)) {
          c.step++;
          c.d = c.board = 0;
          c.aboard = c.unloading = false;
        }
      } else {
        const dest = b.start.clone();
        dest.y += 1.27 - (c.low ? 14 : 0);
        const heading = dest.sub(p),
          len = heading.length();
        if (len < 0.15) {
          if (!b.jib || b.travel === 0) c.d = 0.001;
        } else {
          heading.normalize();
          p.addScaledVector(
            heading,
            Math.min(
              len,
              dt *
                ((c.low ? 21 : 15) + c.i * 0.35 + Math.max(0, 18 - len) * 0.52),
            ),
          );
          c.mesh.quaternion.rotateTowards(
            new T.Quaternion().setFromUnitVectors(new V(0, 0, -1), heading),
            dt * 5,
          );
        }
      }
      rotateFans(c.mesh, dt, 1400);
    }
    for (let b of bays) {
      if (b.active) continue;
      const last = cars.filter((c) =>
        c.route.some((n, i) => n * 100 + c.route[i + 1] === b.id),
      );
      if (
        !b.cut &&
        last.some(
          (c) =>
            !c.home &&
            (c.step < c.route.indexOf(Math.floor(b.id / 100)) ||
              (assigned(c, b) && c.d < b.u + 0.22)),
        )
      )
        continue;
      // Overload is accumulated from vehicle contact. A cracked deck sags before its supports shear.
      if (b.strain < 1) continue;
      b.failure += dt;
      b.g.rotation.z = 0.1 * sin(27 * b.failure);
      b.g.position.y = b.p.y - 2 * b.failure * b.failure;
      for (const leg of b.legs) {
        leg.frame.rotateZ(-leg.side * dt * b.failure * 0.55);
        leg.frame.position.y = leg.center.y - 0.44 * b.failure;
      }
      if (b.failure < 0.48) continue;
      const { body, g, pivot } = b;
      b.active = true;
      collapsed++;
      body.position.copy(g.localToWorld(pivot.clone()));
      body.quaternion.copy(b.q);
      body.velocity.set(random() * 3 - 1.5, -1, 0);
      body.angularVelocity.set(random() - 0.5, 0, random() * 1.6 - 0.8);
      body.wakeUp();
      world.addBody(body);
      for (const l of b.legs) {
        const a = l.support;
        a.position.copy(l.frame.position);
        a.quaternion.copy(l.frame.quaternion);
        a.velocity.set(l.side * 4 * cos(l.yaw), 0, -l.side * 4 * sin(l.yaw));
        a.angularVelocity.set(
          -l.side * sin(l.yaw) * 0.6,
          0,
          -l.side * cos(l.yaw) * 0.6,
        );
        a.wakeUp();
        world.addBody(a);
      }
    }
    world.step(1 / 60, dt, 5);
    for (let b of bays)
      if (b.active) {
        for (const l of b.legs) {
          l.frame.position.copy(l.support.position);
          l.frame.quaternion.copy(l.support.quaternion);
        }
        b.g.quaternion.copy(b.body.quaternion);
        b.g.position
          .copy(b.body.position)
          .sub(b.pivot.clone().applyQuaternion(b.g.quaternion));
      }
    if (home === 5 && (wait += dt) > 3) reset();
    return `10 / HIGH STEEL   ·   ${cuts} SUPPORT CUTS · ${falls} FALLS · ${collapsed} DOWN   ·   ${home}/5 HOME`;
  }
  function view(camera, mode) {
    if (mode === "bull") {
      let b = cranes[focus % cranes.length];
      camera.position.copy(b.mid).add(new V(42, 34, 43));
      camera.lookAt(b.mid.clone().add(new V(0, 18, 0)));
    } else if (mode === "car") {
      let c = cars.find((c) => !c.home) || cars[0];
      camera.position
        .copy(c.mesh.position)
        .add(new V(0, 2.4, 8).applyQuaternion(c.mesh.quaternion));
      camera.lookAt(c.mesh.position);
    } else {
      camera.position.set(38, 40, 37);
      camera.lookAt(0, 0, -7);
    }
  }
  reset();
  return {
    scene,
    update,
    view,
    reset,
    cars,
    bays,
    cranes,
    cycle() {
      focus++;
    },
  };
}
