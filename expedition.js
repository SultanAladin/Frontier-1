import * as T from "three";
import { vehicle, rotateFans } from "./vehicle.js";
import { whiteout } from "./whiteout.js";
import { industry } from "./foundry.js";
import { pandora } from "./pandora.js";
export const V = T.Vector3,
  { sin, cos, PI, random } = Math,
  clamp = T.MathUtils.clamp;
export const smooth = (x, a, b) => T.MathUtils.smoothstep(x, a, b);
const up = new V(0, 1, 0);
// Batched scenery and articulated parts, with a local frame for each animal.
export function kit(scene) {
  const geo = {
    box: new T.BoxGeometry(),
    ball: new T.SphereGeometry(0.5, 10, 7),
    stone: new T.DodecahedronGeometry(0.5),
    rod: new T.CylinderGeometry(0.5, 0.5, 1, 9),
    tip: new T.CylinderGeometry(0.015, 0.5, 1, 8),
    glow: new T.BoxGeometry(),
    leaf: new T.OctahedronGeometry(0.5),
  };
  const mat = new T.MeshStandardMaterial({ roughness: 0.78 }),
    obj = new T.Object3D(),
    frame = new T.Matrix4(),
    color = new T.Color(),
    batches = new Map();
  let dynamic = false,
    local = false;
  function pose(p, yaw = 0, size = 1, pitch = 0, roll = 0) {
    local = !!p;
    if (p) {
      obj.position.copy(p);
      obj.scale.setScalar(size);
      obj.rotation.set(pitch, yaw, roll, "YXZ");
      obj.updateMatrix();
      frame.copy(obj.matrix);
    }
  }
  function stamp(type, c, w, h, d) {
    const key = type + dynamic;
    let b = batches.get(key);
    if (!b) {
      b = new T.InstancedMesh(
        geo[type],
        type === "glow" ? new T.MeshBasicMaterial() : mat,
        dynamic ? 6500 : 18000,
      );
      b.count = 0;
      b.frustumCulled = false;
      b.userData.dynamic = dynamic;
      batches.set(key, b);
      scene.add(b);
    }
    obj.scale.set(w, h, d);
    obj.updateMatrix();
    if (local) obj.matrix.premultiply(frame);
    if (b.count >= b.instanceMatrix.count) throw Error("Batch capacity " + key);
    b.setMatrixAt(b.count, obj.matrix);
    b.setColorAt(b.count++, color.set(c));
  }
  function part(type, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    obj.position.set(x, y, z);
    obj.rotation.set(rx, ry, rz, "YXZ");
    stamp(type, c, w, h, d);
  }
  function limb(type, c, a, b, w, d = w) {
    obj.position.lerpVectors(a, b, 0.5);
    obj.quaternion.setFromUnitVectors(up, new V().subVectors(b, a).normalize());
    stamp(type, c, w, a.distanceTo(b), d);
  }
  function begin() {
    dynamic = true;
    pose();
    for (const b of batches.values()) if (b.userData.dynamic) b.count = 0;
  }
  function end() {
    pose();
    for (const b of batches.values())
      if (b.userData.dynamic) {
        b.instanceMatrix.needsUpdate = true;
        if (b.instanceColor) b.instanceColor.needsUpdate = true;
      }
  }
  return { part, limb, pose, begin, end };
}
export function ground(scene, height, tint, width = 280) {
  const g = new T.PlaneGeometry(width, 520, 180, 320)
      .rotateX(-PI / 2)
      .translate(0, 0, -180),
    p = g.attributes.position,
    colors = [];
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      z = p.getZ(i),
      h = height(x, z);
    p.setY(i, h);
    colors.push(
      ...new T.Color(tint(x, z, h))
        .multiplyScalar(0.88 + random() * 0.18)
        .toArray(),
    );
  }
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  scene.add(
    new T.Mesh(
      g,
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
    ),
  );
}
export function precipitation(scene, n, color, size) {
  const g = new T.BufferGeometry(),
    p = new T.BufferAttribute(new Float32Array(n * 3), 3);
  g.setAttribute("position", p);
  for (let i = 0; i < n; i++)
    p.setXYZ(i, random() * 170 - 85, random() * 55, random() * 430 - 390);
  const m = new T.Points(
    g,
    new T.PointsMaterial({ color, size, transparent: true, depthWrite: false }),
  );
  m.frustumCulled = false;
  scene.add(m);
  return (dt, strength, wind) => {
    m.material.opacity = strength;
    for (let i = 0; i < n; i++)
      p.setXYZ(
        i,
        ((p.getX(i) + 85 + dt * wind) % 170) - 85,
        (p.getY(i) + 55 - dt * (wind ? 6 : 38)) % 55,
        p.getZ(i),
      );
    p.needsUpdate = true;
  };
}
export function expedition(id) {
  const scene = new T.Scene(),
    jungle = id >= 21,
    sky =
      id === 14
        ? 0xbcdae9
        : jungle
          ? 0xc6dccc
          : id === 15
            ? 0x343b4b
            : 0x422821;
  scene.background = new T.Color(sky);
  scene.fog = new T.FogExp2(sky, 0.009);
  const sun = new T.DirectionalLight(id === 14 ? 0xe7f6ff : 0xffdfa4, 2.35);
  sun.position.set(-60, 85, -25);
  scene.add(
    sun,
    new T.HemisphereLight(0xe4f5ff, jungle ? 0x74724f : 0x888896, 1.62),
  );
  const kit3 = kit(scene),
    cars = Array.from({ length: 5 }, (_, i) => {
      const mesh = vehicle();
      scene.add(mesh);
      return { mesh, p: mesh.position, i };
    });
  const L = id === 15 ? 510 : 350,
    seed = random() * 6,
    route = (lane, s) =>
      lane *
        (1 - smooth(s, 292, L)) *
        (id === 15 ? 18 : 19 + 4 * sin(s * 0.043 + seed)) +
      (id === 15 ? 0 : sin(s * 0.034 + seed) * 11 * (1 - smooth(s, 300, L)));
  const level = (id === 14 ? whiteout : id === 15 ? industry : pandora)({
    scene,
    cars,
    route,
    L,
    id,
    ...kit3,
  });
  const exit = new T.Mesh(
    new T.TorusGeometry(9, 0.32, 8, 52),
    new T.MeshBasicMaterial({ color: 0xffcc54 }),
  );
  exit.position.set(0, 4, -L);
  scene.add(exit);
  let t, wait, focus;
  function reset() {
    t = wait = focus = 0;
    level.reset();
    for (const c of cars) {
      Object.assign(c, {
        s: -c.i * 2,
        lane: c.i - 2,
        speed: 0,
        stun: 0,
        home: false,
      });
      c.p.set(level.start?.(c.lane) ?? route(c.lane, c.s), 1.25, -c.s);
      c.mesh.visible = true;
      c.mesh.rotation.set(0, 0, 0);
    }
    update(0);
  }
  function update(dt) {
    t += dt;
    kit3.begin();
    const info = level.tick(t, dt);
    kit3.pose();
    let home = 0;
    for (const c of cars) {
      if (c.home) {
        home++;
        continue;
      }
      const { p, s } = c;
      c.stun = Math.max(0, c.stun - dt);
      const {
        x = route(c.lane, s + 5),
        speed = 15,
        boost = 0,
        lift = 0,
      } = level.drive(c, t, dt) || {};
      const dx = clamp((x - p.x) * 2.8, -13, 13);
      c.speed = T.MathUtils.damp(
        c.speed,
        c.stun || !speed ? 0 : speed + c.i * 0.23 + boost,
        6,
        dt,
      );
      const slope = level.path
        ? level.path(c, s + 0.5) - level.path(c, s - 0.5)
        : dx / 16;
      const dz = c.speed / Math.hypot(1, slope);
      if (!c.stun) p.x += dx * dt;
      c.s = Math.min(L, c.s + dz * dt);
      if (level.path) p.x = level.path(c, c.s);
      p.z = -c.s;
      const y = level.height(p.x, p.z);
      p.y = 1.23 + y + lift + 0.065 * sin(t * 6 + c.i);
      c.mesh.rotation.set(
        clamp(Math.atan2(level.height(p.x, p.z - 1) - y, 1), -0.36, 0.36),
        level.path ? -Math.atan(slope) : -Math.atan2(dx, Math.max(8, dz)),
        dx * 0.014,
        "YXZ",
      );
      rotateFans(c.mesh, dt, 1350);
      kit3.part("ball", 0x283038, p.x, y + 0.08, p.z, 3.1, 0.055, 3.85);
      if (c.s >= L) {
        c.home = true;
        c.mesh.visible = false;
      }
    }
    kit3.end();
    if (home === 5 && (wait += dt) > 4) reset();
    return `${id} / ${level.title} · ${info} · ${home}/5 HOME`;
  }
  function view(camera, mode) {
    const c = cars.find((a) => !a.home) || cars[0];
    if (mode === "bull") {
      const [at, offset] = level.focus(focus, t);
      camera.position.copy(at).add(offset);
      camera.lookAt(at);
      return;
    }
    camera.position
      .copy(c.p)
      .add(level.path ? new V(5, 9, 17) : new V(1, 3.5, 9));
    camera.lookAt(c.p.clone().add(new V(0, 0.7, -7)));
  }
  reset();
  return {
    scene,
    cars,
    level,
    view,
    update,
    reset,
    cycle() {
      focus++;
    },
  };
}
