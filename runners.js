import { rotateFans } from "./vehicle.js";
import { payload, roofPoint, haul } from "./payload.js";
import * as T from "three";
import { route } from "./tunnel.js";
const V = T.Vector3;
// One shuttle for each rift. Reparent the actual vehicle on crossing so its
// progress is independent of which side the observer is watching.
export function runners(desert, lair, ship, gates, height) {
  const lanes = [0, -1, 1].map((side, i) => {
    const model = ship.clone();
    model.visible = true;
    const hull = payload(model);
    const x = side * 18;
    const station = [41, 70, 102][i];
    const points = [
      new V(x, 1.2, -34),
      new V(x, 1.2, -23),
      new V(side * 10, 1.2, -12),
    ];
    for (let z = 8; z < station; z += 2) points.push(route(i, z, 1.2));
    points.push(route(i, station, 1.2));
    for (let z = station + 2; z <= station + 14; z += 2)
      points.push(route(i, z, 1.2));
    const path = new T.CatmullRomCurve3(points);
    path.arcLengthDivisions = 900;
    const length = path.getLength();
    const intercept =
      path.getLengths(900)[
        Math.round((900 * (points.length - 8)) / (points.length - 1))
      ];
    // Continuous helical thread, wound up and down the chassis.
    // A ribbon of neighbouring filaments laid down in chassis coordinates.
    // Cancel the chassis roll so the live feed stays on the same side.
    const lines = [];
    function winding(f, j) {
      const a = -f * Math.PI * 6 + j * 0.075;
      const t = Math.sin(f * Math.PI * 2.6 + j * 0.091);
      const r = Math.sqrt(1 - 0.91 * t * t);
      return new V(2.01 * r * Math.cos(a), 1.49 * r * Math.sin(a), 2.38 * t);
    }
    for (let n = 0; n < 420; n++)
      for (let j = -14; j <= 14; j++)
        lines.push(winding(n / 420, j), winding((n + 1) / 420, j));
    const cocoon = new T.LineSegments(
      new T.BufferGeometry().setFromPoints(lines),
      new T.LineBasicMaterial({
        color: 0xdeefff,
        transparent: true,
        opacity: 0.83,
      }),
    );
    model.add(cocoon);
    const rope = new T.Mesh(
      new T.CylinderGeometry(0.038, 0.055, 1, 6),
      new T.MeshBasicMaterial({ color: 0xc6def3 }),
    );
    lair.add(rope);
    const feed = new T.Line(
      new T.BufferGeometry().setFromPoints(
        Array.from({ length: 25 }, () => new V()),
      ),
      new T.LineBasicMaterial({ color: 0xd7ebff }),
    );
    feed.frustumCulled = false;
    lair.add(feed);
    return {
      model,
      cocoon,
      path,
      x,
      i,
      station,
      length,
      intercept,
      rope,

      hull,
      feed,
      winding,
      trophies: [],
      serial: 0,
    };
  });
  const up = new V(0, 1, 0);
  function tie(rope, a, b) {
    const d = b.clone().sub(a);
    rope.visible = true;
    rope.position.lerpVectors(a, b, 0.5);
    rope.scale.y = d.length();
    rope.quaternion.setFromUnitVectors(up, d.normalize());
  }
  function state(c, value) {
    c.state = value;
    c.age = 0;
  }
  function prepare(i, height) {
    const c = lanes[i];
    c.ramp = height;
    c.sockets = Array.from({ length: 4 }, (_, slot) => {
      const point = route(
        i,
        c.station + (slot < 2 ? 12 : 17),
        10.35,
        slot % 2 ? 2.34 : -2.34,
      );
      const anchor = roofPoint(c.roof, point.clone().setY(2));
      const cord = c.rope.clone();
      lair.add(cord);
      tie(cord, point, anchor);
      return { point, anchor, cord };
    });
  }
  function catchCar(c, spider) {
    const { root } = spider;
    c.spider = spider;
    c.initial = c.model.quaternion.clone();
    c.aligned = root.quaternion.clone();
    state(c, "grip");
    c.start = c.model.position.clone();
    c.grip = root.localToWorld(new V(0, 2.13, 4.01));
    const slot = c.serial++ % 4;
    c.base = root.position.clone();
    c.socket = c.sockets[slot];
    c.anchor = c.socket.anchor;
    c.pull = c.socket.point.clone().sub(c.grip).setY(0);
    c.startYaw = root.rotation.y;
    c.latched = false;
    c.previousWalk = 0;
    c.release = c.climbing = c.walk = c.fasten = 0;
  }
  function reset(c) {
    desert.add(c.model);
    c.feed.visible = c.rope.visible = false;
    c.model.scale.setScalar(1);
    c.model.rotation.set(0, 0, 0);
    c.model.position.set(c.x, 1.2, -10);
    c.cocoon.visible = false;
    c.state = "approach";
    c.age = 0;
    c.progress = 0;
    c.eta = Infinity;
    c.velocity = new V();
  }
  lanes.forEach(reset);
  let time = 0;
  function advance(dt, webs) {
    time += dt;
    for (const c of lanes) {
      const { model, path, cocoon } = c,
        p = model.position;
      c.age += dt;
      rotateFans(
        model,
        dt,
        c.state === "approach" || c.state === "incoming"
          ? 220
          : c.state === "grip"
            ? 220 * (1 - T.MathUtils.smoothstep(c.age, 0, 1.15))
            : 0,
      );
      if (c.state === "approach") {
        const old = p.clone();
        p.z -= dt * (14 - c.i * 2);
        p.y = height(p.x, p.z) + 1.25;
        if (gates.crossing(old, p) === c.x / 18 + 1) {
          lair.add(model);
          c.state = "incoming";
          c.age = 0;
          p.copy(path.getPoint(0));
          model.rotation.y = Math.PI;
        }
      } else if (c.state === "incoming") {
        const remaining = c.intercept - c.progress * c.length;
        const speed = remaining < 22 ? 7 : webs[c.i](p) ? 9 : 16;
        c.progress = Math.min(1, c.progress + (dt * speed) / c.length);
        c.eta = (c.intercept - c.progress * c.length) / 7;
        const prev = p.clone();
        p.copy(path.getPointAt(c.progress));
        model.lookAt(prev);
        c.velocity.subVectors(p, prev).multiplyScalar(1 / dt);
        // A missed interception is an escape, never an automatic catch.
        if (c.progress === 1) reset(c);
      } else if (c.state === "grip") {
        const f = T.MathUtils.smootherstep(c.age, 0.15, 1.36);
        p.lerpVectors(c.start, c.grip, f);
        p.addScaledVector(c.velocity, c.age * Math.exp(-5 * c.age) * (1 - f));
        p.y += 0.32 * Math.sin(f * Math.PI);
        model.quaternion.slerpQuaternions(c.initial, c.aligned, f);
        if (c.age >= 1.36) state(c, "spin");
      } else if (c.state === "spin") {
        const f = Math.min(1, c.age / 2.025);
        model.quaternion.copy(c.aligned);
        model.rotateZ(2 * Math.PI * f * f);
        if (f >= 1) state(c, "wrap");
      } else if (c.state === "wrap") {
        const u = Math.min(1, c.age / 4.05),
          f = (4 * u - u ** 4) / 3;
        model.quaternion.copy(c.aligned);
        model.rotateZ(6 * Math.PI * f);
        cocoon.visible = true;
        cocoon.geometry.setDrawRange(0, 58 * Math.floor(420 * f));
        const tail = model.localToWorld(c.winding(f, 0));
        const { spinneret, root } = c.spider;
        const path = new T.CatmullRomCurve3([
          spinneret.getWorldPosition(new V()),
          root.localToWorld(new V(1.7, 0.72, -1.4)),
          root.localToWorld(new V(2.35, 0.91, 1.55)),
          tail,
        ]);
        const positions = c.feed.geometry.attributes.position;
        for (let j = 0; j < 25; j++) {
          const v = path.getPoint(j / 24);
          positions.setXYZ(j, v.x, v.y, v.z);
        }
        positions.needsUpdate = true;
        c.feed.visible = true;
        if (f >= 1) {
          c.feed.visible = false;
          c.orientation = model.quaternion.clone();
          state(c, "hoist");
        }
      } else if (c.state === "hoist") {
        if (haul(c, tie)) {
          const bundle = model.clone();
          const silk = bundle.children[model.children.indexOf(cocoon)];
          silk.geometry = cocoon.geometry.clone();
          lair.add(bundle);
          const cord = c.rope.clone();
          lair.add(cord);
          c.trophies.push({
            bundle,
            cord,
            silk,
            anchor: c.anchor,
            rest: model.position.clone(),
          });
          if (c.trophies.length > 4) {
            const old = c.trophies.shift();
            lair.remove(old.bundle, old.cord);
            old.silk.geometry.dispose();
          }
          reset(c);
        }
      }
      if (["grip", "spin", "wrap"].includes(c.state)) c.hull.clearFloor();
      for (const h of c.trophies) {
        h.bundle.position.x = h.rest.x + 0.19 * Math.sin(time * 1.9 + h.rest.z);
        tie(h.cord, h.bundle.localToWorld(new V(0, 0, -2.28)), h.anchor);
      }
    }
  }
  return { lanes, advance, catchCar, prepare };
}
