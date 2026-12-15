import * as T from "three";
import * as C from "cannon-es";
import { rotateFans } from "./vehicle.js";
const V = T.Vector3,
  { PI, sin, cos, random } = Math,
  up = new V(0, 1, 0),
  yellow = 0xffae12,
  iron = 0x344653,
  silver = 0x91a1aa,
  orange = 0xf3541e;
export function site({ scene, deck, cars, box, group, part, beam, pipe }) {
  const world = new C.World({
    gravity: new C.Vec3(0, -18, 0),
    allowSleep: true,
  });
  world.broadphase = new C.SAPBroadphase(world);
  const roofs = [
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
  const ground = -61;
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
  for (const p of roofs) {
    let { x, y, z } = p,
      h = y - ground;
    solid(new V(x, y - h / 2, z), 40, h, 40);
    box(iron, x, y - h / 2, z, 39, h, 39);
    for (let k = 0; k < h; k += 5) {
      box(0xa7abb0, x, y - k - 0.46, z, 40, 0.9, 40);
      for (let s of [-1, 1]) {
        box(0x546d7a, x + 19.57 * s, y - k - 2.8, z, 0.14, 3.4, 38);
        box(0x607888, x, y - k - 2.8, z + 19.57 * s, 38, 3.4, 0.14);
      }
    }
    for (let s of [-1, 1])
      for (let n = -18; n <= 18; n += 6) {
        box(silver, x + n, y - h / 2, z + s * 19.7, 0.51, h, 0.42);
        box(silver, x + s * 19.7, y - h / 2, z + n, 0.42, h, 0.51);
      }
    for (let j = -2; j <= 2; j++)
      box(yellow, x + j * 2, y + 0.035, z, 1, 0.07, 6);
  }
  const bridges = [],
    cranes = [],
    bays = [];
  // Each span meets the square roof at its perimeter. Local -Z points toward the next roof.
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
    const radius = 31,
      base = group(deck, mid.x, mid.y, mid.z);
    base.rotation.y = yaw;
    const mast = group(base, side * radius, 0, 0),
      jib = group(mast, 0, 49, 0);
    for (let s of [-1, 1])
      for (let f of [-1, 1])
        part(mast, yellow, s * 2, -11, f * 2, 0.52, 120, 0.52);
    for (let k = -70; k < 48; k += 5)
      for (let s of [-1, 1]) {
        beam(mast, yellow, new V(s * 2, k, -2), new V(s * 2, k + 5, 2), 0.25);
        beam(mast, yellow, new V(-2, k, s * 2), new V(2, k + 5, s * 2), 0.25);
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
      platform = section(rig, len);
    platform.rotation.x = b.pitch;
    for (let s of [-1, 1])
      for (let f of [-1, 1])
        beam(
          rig,
          iron,
          new V(0, 11, 0),
          new V(s * 5.62, 1.35, f * len * 0.42).applyAxisAngle(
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
      let a = roofs[route[j]],
        b = roofs[route[j + 1]],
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
        crane(span, id === 36 ? 1 : -1);
        continue;
      }
      let count = Math.ceil(len / 10);
      for (let k = 0; k < count; k++) {
        let p = start.clone().lerp(end, (k + 0.5) / count),
          g = section(deck, len / count);
        g.position.copy(p);
        g.rotation.set(pitch, yaw, 0, "YXZ");
        const body = new C.Body({
          mass: 680,
          shape: new C.Box(new C.Vec3(5.76, 2.67, (len / count) * 0.494)),
        });
        let pivot = new V(0, -1.34, 0);
        bays.push({
          g,
          p,
          body,
          pivot,
          q: g.quaternion.clone(),
          id,
          u: k / count,
          active: false,
        });
      }
    }
  for (let s of [-1, 1]) box(yellow, 3 + s * 10, 19, -336, 1, 12, 1);
  box(orange, 3, 25, -336, 21, 1, 1);
  for (let i = 0; i < 20; i++)
    for (let j = 0; j < 2; j++)
      box((i + j) % 2 ? iron : 0xffffff, i - 6.5, 24 - j, -336, 1, 1, 1);
  let t, wait, focus, collapsed;
  function reset() {
    t = wait = focus = collapsed = 0;
    for (let b of bays) {
      if (b.active) world.removeBody(b.body);
      b.active = false;
      b.g.position.copy(b.p);
      b.g.quaternion.copy(b.q);
    }
    const rotation = Math.floor(random() * routes.length);
    cars.forEach((c, i) => {
      c.route = routes[(i + rotation) % routes.length];
      c.step = 0;
      c.d = 0;
      c.home = false;
      c.mesh.visible = true;
      c.mesh.position.set((i - 2) * 4, 1.3, 9 + i);
      c.mesh.rotation.set(0, 0, 0);
    });
    for (let b of cranes) {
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
    for (let b of cranes) {
      let needed = cars.some((c) => !c.home && assigned(c, b));
      if (needed) b.until = t + 1.5;
      b.open = T.MathUtils.clamp(
        b.open + dt * (t <= b.until ? 0.44 : -0.28),
        0,
        1,
      );
      let lift = T.MathUtils.smoothstep(b.open, 0.33, 1),
        swing = 1 - T.MathUtils.smoothstep(b.open, 0, 0.33);
      b.jib.rotation.y = b.side * 0.71 * swing;
      b.trolley.position.x = -b.side * (b.radius - 5 * swing);
      b.rig.position.y = -49 + 24 * (1 - lift);
      b.rig.rotation.y = -b.jib.rotation.y * 0.43;
      for (let r of b.ropes) {
        r.scale.y = -b.rig.position.y - 11;
        r.position.y = -r.scale.y / 2;
      }
      b.docked = b.open === 1;
    }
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
        let dest = roofs[9].clone().add(new V((c.i - 2) * 3, 1.27, 0));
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
      const dest = (c.d === 0 ? b.start : b.end).clone();
      dest.y += 1.27;
      const heading = dest.sub(p),
        len = heading.length();
      if (len < 0.15) {
        if (!c.d) {
          if (!b.jib || b.docked) c.d = 0.001;
        } else {
          c.step++;
          c.d = 0;
        }
      } else {
        heading.normalize();
        p.addScaledVector(heading, Math.min(len, dt * (15 + c.i * 0.6)));
        c.mesh.quaternion.rotateTowards(
          new T.Quaternion().setFromUnitVectors(new V(0, 0, -1), heading),
          dt * 5,
        );
        if (c.d) c.d = Math.max(0.001, 1 - len / b.len);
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
      const { body, g, pivot } = b;
      b.active = true;
      collapsed++;
      body.position.copy(g.localToWorld(pivot.clone()));
      body.quaternion.copy(b.q);
      body.velocity.set(random() * 3 - 1.5, -1, 0);
      body.angularVelocity.set(random() - 0.5, 0, random() * 1.6 - 0.8);
      body.wakeUp();
      world.addBody(body);
    }
    world.step(1 / 60, dt, 5);
    for (let b of bays)
      if (b.active) {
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
        .add(new V(0, 6, 13).applyQuaternion(c.mesh.quaternion));
      camera.lookAt(c.mesh.position);
    } else {
      camera.position.set(24, 34, 40);
      camera.lookAt(0, 3, -60);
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
