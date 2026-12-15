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
  const floors = [
    [0, 0, 0],
    [-76, 8, -64],
    [12, 12, -94],
    [94, 4, -43],
    [-95, 14, -164],
    [-9, 19, -194],
    [88, 10, -142],
    [-61, 9, -254],
    [58, 17, -248],
    [3, 13, -336],
  ].map((p) => new V(...p));
  const routes = [
    [0, 1, 4, 7, 9],
    [0, 2, 5, 8, 9],
    [0, 3, 6, 8, 9],
    [0, 1, 5, 7, 9],
    [0, 2, 6, 8, 9],
  ];
  const ground = -29;
  function solid(p, w, h, d) {
    let b = new C.Body({
      mass: 0,
      shape: new C.Box(new C.Vec3(w / 2, h / 2, d / 2)),
      position: new C.Vec3(...p),
    });
    world.addBody(b);
  }
  box(0x626469, 0, ground - 1, -160, 1300, 2, 1300);
  solid(new V(0, ground - 1, -160), 1300, 2, 1300);
  for (let i = 0; i < 120; i++) {
    let a = i * 2.4,
      r = 250 + random() * 180,
      x = sin(a) * r,
      z = cos(a) * r - 160,
      h = 40 + random() * 126;
    box(0x8799a2, x, ground + h / 2, z, 34, h, 36);
    for (let y = 4; y < h; y += 6)
      box(0x506776, x, ground + y, z, 34.4, 3, 36.4);
  }
  construction(deck, floors, routes, ground, edge, solid);
  for (let i = 0; i < 85; i++) {
    let s = i % 2 ? -1 : 1,
      x = s * (125 + random() * 34),
      z = 45 - random() * 435;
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
      const id = route[j] * 10 + route[j + 1];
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
      if ([14, 36, 79].includes(id)) {
        for (const sign of [-1, 1]) {
          let lip = section(deck, 8);
          lip.position.copy(mid).addScaledVector(dir, sign * (len / 2 - 4));
          lip.rotation.set(pitch, yaw, 0, "YXZ");
        }
        crane(span, id === 36 ? 1 : -1);
        continue;
      }
      const count = Math.max(2, Math.round(len / 21)),
        spacing = len / count,
        run = Math.min(9, spacing * 0.48),
        slope = 0.195,
        arc = (slope * spacing) / 4;
      Object.assign(span, { count, spacing, run, slope, arc, ramps: [] });
      for (let k = 0; k < count; k++) {
        let p = start.clone().addScaledVector(dir, k * spacing + run / 2);
        p.y += (slope * run) / 2;
        const rampAngle = Math.atan2(dir.y + slope, Math.cos(pitch)),
          g = section(deck, run * Math.hypot(Math.cos(pitch), dir.y + slope));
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
          u: k / count,
          active: false,
        };
        bays.push(bay);
        span.ramps.push(bay);
      }
    }
  for (let s of [-1, 1]) box(yellow, 3 + s * 10, 16, -336, 1, 6, 1);
  box(orange, 3, 18.5, -336, 21, 1, 1);
  for (let i = 0; i < 20; i++)
    for (let j = 0; j < 2; j++)
      box((i + j) % 2 ? iron : 0xffffff, i - 6.5, 17.6 - j, -336, 1, 1, 1);
  let t, wait, focus, collapsed;
  function reset() {
    t = wait = focus = collapsed = 0;
    for (let b of bays) {
      for (const l of b.legs) {
        if (b.active) world.removeBody(l.support);
        l.frame.position.copy(l.center);
        l.frame.rotation.set(0, l.yaw, 0);
      }
      if (b.active) world.removeBody(b.body);
      b.strain = 0;
      b.failure = 0;
      b.active = false;
      b.g.position.copy(b.p);
      b.g.quaternion.copy(b.q);
    }
    const rotation = Math.floor(random() * routes.length);
    cars.forEach((c, i) => {
      c.route = routes[(i + rotation) % routes.length];
      c.step = 0;
      c.d = 0;
      c.board = 0;
      c.contact = null;
      c.aboard = c.unloading = false;
      c.home = false;
      c.mesh.visible = true;
      c.mesh.position.set((i - 2) * 4, 1.3, 9 + i);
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
    return c.route[c.step] * 10 + c.route[c.step + 1] === b.id;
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
      const distance = Math.min(b.len, c.d * b.len + dt * (18 + c.i * 0.55));
      c.d = distance / b.len;
      const section = Math.min(b.count - 1, Math.floor(distance / b.spacing)),
        local = distance - section * b.spacing;
      p.copy(b.start).addScaledVector(dir, distance);
      const ramp = b.ramps[section],
        flight = Math.max(0, (local - b.run) / (b.spacing - b.run));
      if (local <= b.run) {
        ramp.strain += dt * 2.9;
        c.contact = ramp;
      } else if (c.contact === ramp) {
        ramp.strain += 0.65;
        c.contact = null;
      }
      const lift =
        local < b.run
          ? local * b.slope
          : b.run * b.slope * (1 - flight) + 4 * flight * (1 - flight) * b.arc;
      p.y += 1.27 + lift;
      dir.y +=
        local < b.run
          ? b.slope
          : (4 * b.arc * (1 - 2 * flight) - b.run * b.slope) /
            (b.spacing - b.run);
      dir.normalize();
      if (distance >= b.len) return true;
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
      if (c.step === 4) {
        let dest = floors[9].clone().add(new V((c.i - 2) * 3, 1.27, 0));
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
      const id = c.route[c.step] * 10 + c.route[c.step + 1],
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
        dest.y += 1.27;
        const heading = dest.sub(p),
          len = heading.length();
        if (len < 0.15) {
          if (!b.jib || b.travel === 0) c.d = 0.001;
        } else {
          heading.normalize();
          p.addScaledVector(heading, Math.min(len, dt * (15 + c.i * 0.6)));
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
        c.route.some((n, i) => n * 10 + c.route[i + 1] === b.id),
      );
      if (
        last.some(
          (c) =>
            !c.home &&
            (c.step < c.route.indexOf(Math.floor(b.id / 10)) ||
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
    return `10 / HIGH STEEL   ·   ${collapsed} FALLEN BAYS   ·   ${home}/5 HOME`;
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
      camera.position.set(38, -4, 37);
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
