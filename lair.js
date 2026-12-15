import * as T from "three";
import { stones } from "./badlands.js";
import { tarantula } from "./tarantula.js";
import { route, excavate, nursery } from "./tunnel.js";
const V = T.Vector3,
  { sin, cos, PI, random } = Math;
import { spinWeb } from "./silk.js";
export function lair(scene, traffic) {
  const rockMat = new T.MeshStandardMaterial({
    color: 0x28313d,
    flatShading: true,
  });
  function stone(parent, x, y, z, w, h, d) {
    const m = new T.Mesh(stones[Math.floor(random() * 7)], rockMat);
    parent.add(m);
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    m.rotation.y = random() * PI;
    return m;
  }
  const webs = [],
    spiders = [];
  for (let i = 0; i < 54; i++) {
    const a = i * 2.4,
      r = 148 + random() * 9;
    stone(
      scene,
      r * sin(a),
      4,
      r * cos(a),
      9 + random() * 9,
      32 + random() * 34,
      13,
    );
  }
  for (let i = 0; i < 3; i++) {
    const a = (i * PI * 2) / 3,
      group = new T.Group();
    group.rotation.y = a;
    scene.add(group);
    const light = new T.PointLight(0xa2dfff, 420, 39);
    group.add(light);
    light.position.set(-7, 11, 13);
    for (let j = -1; j <= 1; j += 2) {
      for (let k = 0; k < 6; k++)
        stone(
          group,
          j * (12 + random() * 6),
          3,
          20 + k * 3,
          5 + random() * 4,
          14 + random() * 17,
          7,
        );
      stone(group, j * 7, 14, 30, 13, 9, 10);
    }
    const anchors = [];
    for (const side of [-1, 1])
      for (let k = 0; k < 5; k++) {
        const x = side * (10 + random() * 2),
          z = 7 + k * 3.6,
          y = 3 + random() * 6;
        stone(group, x, y * 0.38, z, 2 + random(), y * 1.45, 2.7);
        anchors.push(new V(x, y * 0.88, z));
      }

    traffic.lanes[i].roof = excavate(group);
    traffic.prepare(i, nursery(group, traffic.lanes[i].station));
    const home = route(i, traffic.lanes[i].station + 7);
    const lamp = new T.PointLight(0xffcb93, 380, 25);
    lamp.position.copy(home).add(new V(0, 8, 0));
    scene.add(lamp);
    spiders.push(tarantula(scene, home, i));
    webs.push(
      spinWeb(group, anchors, spiders[i].contacts, traffic.lanes[i].station),
    );
  }
  // Use a surface-local walking frame: local up is the rock normal, so
  // stance feet stay planted in the vertical plane while the body turns.
  const cliff = new T.Group();
  scene.add(cliff);
  cliff.position.set(-5.25, 6.2, 24);
  cliff.quaternion.setFromRotationMatrix(
    new T.Matrix4().makeBasis(new V(0, 0, -1), new V(1, 0, 0), new V(0, -1, 0)),
  );
  const face = new T.Mesh(new T.PlaneGeometry(15, 14, 16, 15), rockMat);
  face.rotation.x = -PI / 2;
  cliff.add(face);
  const verts = face.geometry.attributes.position;
  for (let j = 0; j < verts.count; j++) {
    const x = verts.getX(j),
      y = verts.getY(j);
    verts.setZ(
      j,
      0.22 * sin(0.9 * x) * cos(y * 0.74) - Math.max(0, Math.abs(x) - 5) * 1.15,
    );
  }
  face.geometry.computeVertexNormals();
  const mount = new T.Group();
  mount.scale.setScalar(0.57);
  cliff.add(mount);
  const guard = tarantula(mount, new V(0, 0, 4), 0);
  const rimLight = new T.PointLight(0xe0b788, 88, 16);
  rimLight.position.set(1, 8, 22);
  scene.add(rimLight);
  function wallView(camera) {
    camera.position.set(6, 6, 21);
    camera.lookAt(cliff.position);
  }
  let time = 0,
    stuck = 0,
    cool = 0;
  function update(dt, player, inspect, fast) {
    traffic.advance(dt, webs);
    time += dt;
    const angle = time * 0.49;
    guard.update(dt, new V(2.2 * sin(angle), 0, -12 * cos(angle)), true, false);
    cool -= dt;
    stuck -= dt;
    if (!inspect && cool <= 0 && webs.some((contact) => contact(player))) {
      stuck = 1.65;
      cool = 4;
    }
    if (fast) stuck -= dt * 4;
    let hit = false;
    spiders.forEach(({ root, update }, i) => {
      const car = traffic.lanes[i];
      const hunting =
        car.state === "incoming" && car.eta < 2.9 && car.eta > -0.32;
      const holding = ["grip", "spin", "wrap", "hoist"].includes(car.state);
      const playerNear = !inspect && root.position.distanceTo(player) < 13;
      const patrol = route(i, car.station + 1.5 * sin(time * 0.68 + i));
      const target =
        hunting || holding ? car.model.position : playerNear ? player : patrol;
      const struck = update(
        dt,
        target,
        !hunting && !playerNear,
        hunting || playerNear,
        holding && !(car.release > 0),
        hunting ? car : null,
        holding ? car : null,
      );
      if (struck && hunting) traffic.catchCar(car, spiders[i]);
      else if (struck && playerNear) hit = true;
    });
    return { hit, stuck: stuck > 0 };
  }
  return { update, spiders, wallView };
}
