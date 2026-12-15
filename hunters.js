import * as T from "three";
import { gullet } from "./gullet.js";
import { vehicle, rotateFans } from "./vehicle.js";
const V = T.Vector3,
  Z = new V(0, 0, 1),
  up = new V(0, 1, 0),
  { sin, cos } = Math;
const smooth = T.MathUtils.smoothstep;
export function hunters(scene, nodes, links, reefs, collide) {
  const sub = vehicle();
  sub.scale.setScalar(0.53);
  scene.add(sub);
  const pack = [0, 1, 2].map((id) => ({
    ...gullet(scene, id),
    id,
    velocity: new V(),
    facing: new V(),
    jaw: 0,
    focus: new V(),
  }));
  // Isolate the selected animal from foreground kelp in the observation camera.
  scene.children.filter((o) => o.isLight).forEach((o) => o.layers.enable(3));
  for (const h of pack) h.root.traverse((o) => o.layers.enable(3));
  const particles = new T.BufferGeometry(),
    cloud = new Float32Array(540);
  particles.setAttribute("position", new T.BufferAttribute(cloud, 3));
  const vortex = new T.Points(
    particles,
    new T.PointsMaterial({
      color: 0xb2fbff,
      size: 0.084,
      opacity: 0.8,
      transparent: true,
      depthWrite: false,
    }),
  );
  vortex.frustumCulled = false;
  scene.add(vortex);
  let t = 0,
    turn = 0,
    clock = 0,
    meal = null,
    grace = 4,
    watch = -1,
    checkpoint = nodes[0].clone().setY(5),
    best = 55,
    third = true;
  function reset() {
    t = clock = turn = 0;
    meal = null;
    grace = 4;
    watch = -1;
    best = 55;
    checkpoint.copy(nodes[0]).setY(5);
    pack.forEach((h, i) => {
      h.root.scale.setScalar(0.68);
      h.cruise = 0;
      h.root.position.copy(nodes[[4, 8, 35][i]]).setY([6, 5, 6][i]);
      h.root.lookAt(nodes[0].clone().setY(5));
      h.velocity.setScalar(0);
      h.jaw = 0;
      h.facing.copy(Z).applyQuaternion(h.root.quaternion);
    });
  }
  reset();
  function clear(p, q, radius) {
    const dx = q.x - p.x,
      dz = q.z - p.z;
    for (const b of reefs) {
      const f = T.MathUtils.clamp(
        ((b.p.x - p.x) * dx + (b.p.z - p.z) * dz) / (dx * dx + dz * dz + 0.001),
        0,
        1,
      );
      if (p.y + (q.y - p.y) * f > b.h + 1) continue;
      if (
        (p.x + dx * f - b.p.x) ** 2 + (p.z + dz * f - b.p.z) ** 2 <
        (b.r + radius) ** 2
      )
        return false;
    }
    return true;
  }
  function nearest(p) {
    let j = 0,
      d = Infinity;
    nodes.forEach((q, i) => {
      const dist = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
      if (dist < d) {
        d = dist;
        j = i;
      }
    });
    return j;
  }
  // Route around rock spurs by following the same connected channels as the fish schools.
  function waypoint(p, goal) {
    if (clear(p, goal, 1.45)) return goal;
    const start = nearest(p),
      end = nearest(goal),
      queue = [end],
      next = new Map([[end, end]]);
    for (const i of queue) {
      if (i === start) break;
      for (const j of links[i])
        if (!next.has(j)) {
          next.set(j, i);
          queue.push(j);
        }
    }
    const j = next.get(start) ?? start;
    return nodes[j].clone().setY(goal.y);
  }
  const temp = new T.Object3D();
  function update(dt, camera, speed, keys, peaceful, done) {
    t += dt;
    grace -= dt;
    const p = camera.position,
      protectedMode = peaceful || watch >= 0 || done;
    const dash = keys.ShiftLeft || keys.ShiftRight;
    const heading =
      speed.length() > 1
        ? speed.clone().normalize()
        : camera.getWorldDirection(new V());
    heading.y = 0;
    heading.normalize();
    const right = new V().crossVectors(heading, up);
    if (!meal && !protectedMode && grace <= 0) {
      clock += dt;
      if (clock > 7.6) {
        clock = 0;
        turn = (turn + 1) % 3;
      }
    }
    const leader = pack[turn];
    let message = "",
      danger = false;
    vortex.visible = false;
    for (const h of pack) {
      const { id, root, velocity, facing } = h,
        pos = root.position;
      const role = (id - turn + 3) % 3,
        dist = p.distanceTo(pos),
        wind = clock > 2.1 && clock < 3.25,
        rush = clock >= 3.25 && clock < 5.8;
      const live = !protectedMode && grace <= 0 && !meal;
      const active = live && role === 0 && (wind || rush);
      const goal = p.clone();
      let rate = 6.3;
      if (protectedMode || meal) {
        goal.copy(h.focus);
        if (h.id !== watch)
          goal.copy(nodes[(id * 23 + 6) % nodes.length]).setY(5);
        rate = 2.4;
      } else if (role === 0) {
        goal.addScaledVector(speed, wind ? 0.42 : 0.16);
        rate = rush ? 15 : wind ? 3.4 : 8.5;
        if (!active && dist < 11) {
          goal.addScaledVector(right, 11);
          goal.addScaledVector(heading, 6);
        }
      } else {
        goal
          .addScaledVector(heading, role === 1 ? 12 : 5)
          .addScaledVector(
            right,
            (role === 1 ? 1 : -1) * (5 + 2 * sin(t * 0.78)),
          );
        goal.y += role === 1 ? 1.5 : -1.2;
        rate = 8.8;
      }
      if (!(meal?.fish === h)) {
        const seek = waypoint(pos, goal).sub(pos);
        const desired = seek
          .clone()
          .normalize()
          .multiplyScalar(Math.min(rate, seek.length() * 1.3));
        for (const other of pack)
          if (other !== h) {
            const away = pos.clone().sub(other.root.position),
              d = away.length();
            if (d < 9) desired.addScaledVector(away.normalize(), (9 - d) * 2.3);
          }
        if (watch === id) desired.setScalar(0);
        // Turn the spine before accelerating; never translate broadside into a new heading.
        const look = active ? p.clone().sub(pos) : desired.clone();
        look.y = T.MathUtils.clamp(
          look.y,
          -0.7 * Math.hypot(look.x, look.z),
          0.7 * Math.hypot(look.x, look.z),
        );
        if (look.length() > 0.15 && watch !== id) {
          temp.position.copy(pos);
          temp.lookAt(pos.clone().add(look));
          const angle = root.quaternion.angleTo(temp.quaternion);
          root.quaternion.rotateTowards(
            temp.quaternion,
            Math.min(
              dt * (active ? 2.1 : 1.45),
              angle * (1 - Math.exp(-dt * 4)),
            ),
          );
        }
        const forward = Z.clone().applyQuaternion(root.quaternion);
        h.cruise = T.MathUtils.damp(
          h.cruise,
          Math.max(0, desired.dot(forward)),
          4,
          dt,
        );
        velocity.copy(forward).multiplyScalar(h.cruise);
        pos.addScaledVector(velocity, dt);
        collide(pos, velocity, 1.65);
      }
      const prev = facing.clone();
      facing.copy(Z).applyQuaternion(root.quaternion);
      const local = root.worldToLocal(p.clone());
      const axial = local.z,
        lateral = Math.hypot(local.x, local.y * 1.25);
      const cone = axial > -0.15 && axial < 14 && lateral < 1.75 + axial * 0.39;
      const gulp = active && cone && clear(pos, p, 0.45);
      if (active && dist < 22) {
        danger = true;
        message = wind ? "GULLET OPENING" : "STRIKER CHARGING";
      }
      if (gulp && rush) {
        message = "SUCTION  ·  VEHICLE CAUGHT IN CURRENT";
        const strength = (1 - smooth(dist, 3, 15)) * (dash ? 6 : 19);
        speed.addScaledVector(
          pos.clone().sub(p).normalize(),
          strength * (1 - Math.exp(-dt * 5)),
        );
        vortex.visible = true;
        vortex.scale.copy(root.scale);
        vortex.position.copy(pos);
        vortex.quaternion.copy(root.quaternion);
        for (let j = 0; j < 180; j++) {
          const f = (j * 0.618 + 100 - t * 0.82) % 1,
            a = j * 2.41 + f * 7,
            r = (0.42 + (j % 13) / 20) * (1.2 + 4 * f);
          cloud.set([r * cos(a), r * sin(a), 1.6 + f * 11], j * 3);
        }
        particles.attributes.position.needsUpdate = true;
        if (axial < 2.75 && lateral < 1.44) {
          meal = { fish: h, start: local, age: 0 };
          velocity.setScalar(0);
          speed.setScalar(0);
        }
      }
      if (
        live &&
        !meal &&
        !gulp &&
        local.z < 0.9 &&
        local.z > -11 &&
        lateral < 2.9 + 0.18 * local.z
      ) {
        speed.multiplyScalar(Math.exp(-dt * 4));
        p.addScaledVector(
          new V(Math.sign(local.x) || 1, 0, 0).applyQuaternion(root.quaternion),
          dt * 3,
        );
        if (!danger) message = "VEHICLE BLOCKED";
      }
      const opening =
        meal?.fish === h
          ? 1 - smooth(meal.age, 0.41, 0.8)
          : active
            ? wind
              ? smooth(clock, 2.1, 3.18)
              : 1
            : watch === id
              ? 0.5 + 0.49 * sin(t * 1.35)
              : 0.1 + 0.055 * sin(t * 1.8 + id);
      h.jaw = T.MathUtils.damp(h.jaw, opening, 10, dt);
      h.animate(
        dt,
        h.jaw,
        velocity.length() / 14,
        T.MathUtils.clamp(prev.cross(facing).y / Math.max(dt, 0.001), -1, 1),
      );
    }
    sub.visible = third && !peaceful && watch < 0;
    sub.position.copy(p);
    sub.quaternion.copy(camera.quaternion);
    sub.scale.setScalar(0.53);
    rotateFans(sub, dt, 130 + speed.length() * 7);
    if (meal) {
      const { fish, start } = meal;
      meal.age += dt;
      const f = smooth(meal.age, 0, 0.72);
      speed.setScalar(0);
      p.copy(fish.root.localToWorld(start.clone().lerp(new V(0, 0, -2.6), f)));
      sub.position.copy(p);
      sub.visible = f < 1;
      message = "SWALLOWED  ·  RETURNING TO CHECKPOINT";
      if (meal.age > 1.88) {
        p.copy(checkpoint);
        meal = null;
        grace = 5;
        clock = 0;
        turn = (turn + 1) % 3;
        message = "";
      }
    } else if (
      !protectedMode &&
      p.z < best - 22 &&
      p.distanceTo(leader.root.position) > 9
    ) {
      best = p.z;
      checkpoint.copy(p);
    }
    return message;
  }
  const view = new T.PerspectiveCamera();
  function renderView(camera, peaceful) {
    view.copy(camera);
    for (const h of pack) h.root.visible = true;
    const p = camera.position;
    if (watch >= 0) {
      for (const h of pack) h.root.visible = h.id === watch;
      const m = pack[watch].root;
      view.layers.set(3);
      const orbit = 1.09 + 0.66 * sin(t * 0.45);
      view.position.copy(
        m.localToWorld(new V(15 * sin(orbit), 4.2, 15 * cos(orbit) - 3)),
      );
      view.lookAt(m.localToWorld(new V(0, 0, -4.8)));
    } else if (meal && !peaceful) {
      const m = meal.fish.root;
      view.position.copy(m.localToWorld(new V(5, 2.2, 8)));
      view.lookAt(m.position);
    } else if (third && !peaceful) {
      const offset = new V(0, 1.55, 4.85).applyQuaternion(camera.quaternion);
      view.position.add(offset);
      for (let i = 0; i < 6 && !clear(p, view.position, 0.9); i++)
        view.position.lerp(p, 0.24);
      view.lookAt(
        p.clone().add(camera.getWorldDirection(new V()).multiplyScalar(6)),
      );
    }
    return view;
  }
  return {
    pack,
    reset,
    update,
    renderView,
    get inspecting() {
      return watch >= 0;
    },
    get eaten() {
      return !!meal;
    },
    focus() {
      if (meal) return;
      watch = (watch + 1) % 3;
      for (const h of pack) h.focus.copy(h.root.position);
    },
    resume() {
      if (watch >= 0) {
        grace = 3;
        clock = 0;
      }
      watch = -1;
    },
    toggle() {
      third = !third;
      this.resume();
    },
  };
}
