import * as T from "three";
import { ConvexGeometry } from "three/addons/geometries/ConvexGeometry.js";
const V = T.Vector3,
  up = new V(0, 1, 0),
  ease = T.MathUtils.smootherstep;
// A tight hull bridges gaps between engine pods so claws cannot snap into them.
// The ray and hull share the same world transform, including roll and pitch.
export function payload(model) {
  const parts = model.children.filter(
    (o) => o.isMesh && !o.material.isMeshBasicMaterial,
  );
  const vertices = [];
  for (const part of parts) {
    part.updateMatrix();
    const p = part.geometry.attributes.position;
    for (let j = 0; j < p.count; j++)
      vertices.push(
        new V().fromBufferAttribute(p, j).applyMatrix4(part.matrix),
      );
  }
  const hull = new T.Mesh(new ConvexGeometry(vertices));
  hull.matrixAutoUpdate = false;
  const ray = new T.Raycaster();
  function contact(side, row, frame) {
    model.updateWorldMatrix(true, true);
    const direction = new V(side, 0, 0).applyQuaternion(frame.quaternion);
    const center = new V(0, 0, row ? -0.68 : 0.68)
      .applyQuaternion(model.quaternion)
      .add(model.position);
    const start = center.clone().addScaledVector(direction, 4);
    ray.set(start, direction.clone().negate());
    hull.matrixWorld.copy(model.matrixWorld);
    const hit = ray.intersectObject(hull, false)[0];
    return (hit ? hit.point : center).addScaledVector(
      direction,
      hit ? 0.1 : 1.3,
    );
  }
  function clearFloor() {
    let min = Infinity;
    for (const part of parts) {
      part.updateWorldMatrix(true, false);
      const a = part.geometry.attributes.position,
        m = part.matrixWorld.elements;
      for (let i = 0; i < a.count; i++)
        min = Math.min(
          min,
          a.getX(i) * m[1] + a.getY(i) * m[5] + a.getZ(i) * m[9] + m[13],
        );
    }
    if (min < 0.08) model.position.y += 0.08 - min;
  }
  return { contact, clearFloor };
}
export function roofPoint(roof, from) {
  roof.updateWorldMatrix(true, false);
  const hit = new T.Raycaster(from, up).intersectObject(roof, false)[0];
  if (!hit) throw Error("No cave ceiling over anchor");
  return hit.point;
}
import { route, bend } from "./tunnel.js";
export function haul(c, tie) {
  const { spider, model, anchor, base, grip, socket } = c,
    root = spider.root,
    t = c.age;
  const travel = ease(t, 0, 6) * (1 - ease(t, 8.5, 13.6));
  const a = (c.i * 2 * Math.PI) / 3,
    local = base.clone().applyAxisAngle(up, -a),
    goal = socket.point.clone().applyAxisAngle(up, -a);
  const z = T.MathUtils.lerp(local.z, goal.z + 4.01, travel);
  const x =
    bend(z) +
    T.MathUtils.lerp(
      local.x - bend(local.z),
      goal.x - bend(goal.z + 4.01),
      travel,
    );
  const surface = c.ramp(z);
  root.position.set(x, surface, z).applyAxisAngle(up, a);
  c.heading =
    c.startYaw +
    Math.atan2(
      Math.sin(a + Math.PI - c.startYaw),
      Math.cos(a + Math.PI - c.startYaw),
    ) *
      travel;
  root.rotation.y = c.heading;
  c.walk = travel;
  c.climbing = surface / 6.18;
  c.release = ease(t, 7.6, 8.25);
  const axis = new V(1, 0, 0);
  if (t < 7.6) {
    // The chassis stays in the grasp frame until the silk meets a hanging line.
    model.position.copy(
      root.localToWorld(new V(0, grip.y - 0.24 * travel, 4.01)),
    );
    model.quaternion
      .copy(root.quaternion)
      .multiply(
        new T.Quaternion().setFromAxisAngle(
          axis,
          Math.PI * 0.5 * ease(travel, 0.34, 0.97),
        ),
      );
  } else {
    model.position
      .copy(socket.point)
      .addScaledVector(up, -2.28 - 0.24 * c.release);
  }
  const knot = model.localToWorld(new V(0, 0, -2.28));
  c.fasten = ease(t, 5.5, 6.75) * (1 - c.release);
  if (!c.latched && knot.distanceTo(socket.point) < 0.035 && t > 6.75) {
    c.latched = true;
    socket.cord.visible = false;
    const old = c.trophies.find((h) => h.anchor === anchor);
    if (old) {
      old.bundle.removeFromParent();
      old.cord.removeFromParent();
      old.silk.geometry.dispose();
      c.trophies.splice(c.trophies.indexOf(old), 1);
    }
  }
  if (c.latched) tie(c.rope, knot, anchor);
  return t >= 13.65;
}
