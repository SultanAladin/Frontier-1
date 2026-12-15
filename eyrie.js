import * as T from "three";
import { Sky } from "three/addons/objects/Sky.js";
import { stones } from "./badlands.js";
import { vehicle, rotateFans } from "./vehicle.js";
import { eagle } from "./eagle.js";
const V = T.Vector3,
  { random, sin, cos, PI } = Math,
  { smoothstep: smooth, clamp } = T.MathUtils;
export function eyrie() {
  const scene = new T.Scene(),
    sky = new Sky();
  sky.scale.setScalar(430);
  sky.material.uniforms.sunPosition.value.set(-0.52, 0.33, -1);
  sky.material.uniforms.cloudCoverage.value = 0.43;
  scene.add(sky);
  scene.fog = new T.FogExp2(0xffcfa4, 0.0055);
  const sun = new T.DirectionalLight(0xffe3b4, 3.1);
  sun.position.set(-52, 75, 36);
  scene.add(sun, new T.HemisphereLight(0xffefd9, 0xba7252, 1.72));
  const L = 560,
    offset = random() * 5,
    center = (s) => 18 * sin(s * 0.03) + 11 * sin(s * 0.049 + offset),
    split = (s) => smooth(s, 8, 92) * (1 - smooth(s, 463, 548)),
    span = (s) => split(s) * (67 + 10 * sin(s * 0.041)),
    wall = (s, side) => center(s) + side * (span(s) + 33 + 3 * cos(s * 0.071));
  function path(s, i) {
    let side = [1, 0, -1, 1, -1][i];
    return new V(
      center(s) +
        span(s) * side +
        [-4, 0, 4, 5, -5][i] +
        5 * sin(0.048 * s + i) * split(s),
      1.28,
      -s,
    );
  }
  const mat = new T.MeshStandardMaterial({
    flatShading: true,
    roughness: 0.92,
  });
  const rock = stones.map((g) => {
      let b = new T.InstancedMesh(g, mat, 1900);
      b.count = 0;
      scene.add(b);
      return b;
    }),
    obj = new T.Object3D();
  function stone(x, y, z, w, h, d, c) {
    let b = rock[Math.floor(random() * rock.length)];
    obj.position.set(x, y, z);
    obj.scale.set(w, h, d);
    obj.rotation.set(0.09 * random(), random() * 0.42, 0.09 * random());
    obj.updateMatrix();
    b.setMatrixAt(b.count, obj.matrix);
    b.setColorAt(
      b.count++,
      new T.Color(c).multiplyScalar(0.78 + 0.32 * random()),
    );
  }
  const ground = new T.Mesh(
    new T.PlaneGeometry(980, 1160, 230, 300).rotateX(-PI / 2),
    new T.MeshStandardMaterial({ color: 0xdbad77, vertexColors: true }),
  );
  ground.position.z = -260;
  scene.add(ground);
  let a = ground.geometry.attributes.position,
    col = [];
  for (let i = 0; i < a.count; i++) {
    let x = a.getX(i),
      z = a.getZ(i);
    a.setY(i, -0.19 + random() * 0.15 + 0.095 * sin(z * 0.4 + x));
    let c = 0.79 + random() * 0.12 + 0.09 * sin(0.24 * x + 0.18 * z);
    col.push(c, c, c);
  }
  ground.geometry.setAttribute("color", new T.Float32BufferAttribute(col, 3));
  ground.geometry.computeVertexNormals();
  const colors = [
    0x90452d, 0xa45233, 0xbf7147, 0x994129, 0xcf8251, 0xac5537, 0xdf9963,
  ];
  for (let side of [-1, 1]) {
    const pos = [],
      idx = [],
      rgb = [];
    for (let s = -65; s <= 635; s += 2) {
      let x = wall(s, side),
        H = 38 + 10 * cos(0.035 * s) + 7 * sin(0.083 * s + side);
      for (let j = 0; j <= 14; j++) {
        let i = pos.length / 3;
        pos.push(x + side * (random() * 0.7 + j * 0.17), -2 + (H * j) / 14, -s);
        rgb.push(
          ...new T.Color(colors[Math.floor(j / 2) % 7]).multiplyScalar(
            0.75 + 0.25 * random(),
          ),
        );
        if (j && i >= 15) idx.push(i - 16, i - 15, i, i - 16, i, i - 1);
      }
      if (s % 6 === 1 || s % 6 === -5) {
        stone(x + side * 13, H * 0.56, -s, 13, H * 1.45, 12, 0xb66039);
        for (let j = 0; j < 5; j++)
          stone(
            x + side * 5,
            H * j * 0.21,
            -s,
            6,
            3 + random() * 3,
            9,
            colors[j],
          );
      }
      for (let j = 0; j < 7; j++) {
        let r = 0.1 + random() ** 3 * 2.1;
        stone(
          x - side * random() * 7,
          0,
          -s + random() * 2,
          r,
          r * 1.45,
          r,
          colors[j],
        );
      }
      if (s > 73 && s < 480 && Math.abs(s - 272) > 31 && s % 4 === 1) {
        let q = center(s) + side * span(s) * 0.5,
          h = (23 + random() * 27) * Math.min(1, Math.abs(s - 272) / 52);
        stone(q, h * 0.44, -s, 11, h, 9, 0x9a492f);
        for (let j = 0; j < 6; j++)
          stone(q, (h * j) / 6, -s, 14 - j, 4 + random() * 4, 9, colors[j]);
      }
    }
    let g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    scene.add(
      new T.Mesh(
        g,
        new T.MeshStandardMaterial({
          vertexColors: true,
          flatShading: true,
          side: T.DoubleSide,
        }),
      ),
    );
  }
  for (let i = 0; i < 140; i++) {
    let s = random() * 740 - 100;
    stone(
      (i % 2 ? 1 : -1) * (155 + random() * 95),
      13,
      -s,
      35,
      65 + random() * 120,
      37,
      0xa35f48,
    );
  }
  const gate = new T.Mesh(
    new T.TorusGeometry(14, 0.65, 9, 70),
    new T.MeshBasicMaterial({ color: 0xffe96d }),
  );
  gate.position.set(center(L), 3, -L);
  scene.add(gate);
  const cars = Array.from({ length: 5 }, (_, i) => {
    let mesh = vehicle();
    scene.add(mesh);
    return { i, mesh, s: -5 * i, v: 17, stun: 0, held: false };
  });
  const flock = Array.from({ length: 3 }, (_, i) => {
    const b = eagle(scene),
      load = new T.Mesh(
        stones[6],
        new T.MeshStandardMaterial({ color: 0x774130, flatShading: true }),
      );
    load.scale.set(1.61, 2.8, 1.48);
    scene.add(load);
    return { ...b, i, load, age: -i * 1.85, cycle: 0, side: i === 0 ? 1 : -1 };
  });
  const debris = new T.InstancedMesh(stones[4], mat, 650);
  debris.frustumCulled = false;
  scene.add(debris);
  let fragments = [];
  const shadows = new T.InstancedMesh(
    new T.CircleGeometry(1, 18).rotateX(-PI / 2),
    new T.MeshBasicMaterial({
      color: 0x4c2319,
      transparent: true,
      opacity: 0.39,
      depthWrite: false,
    }),
    12,
  );
  scene.add(shadows);
  shadows.frustumCulled = false;
  function shade(p, w, l) {
    obj.position.set(p.x, 0.035, p.z);
    obj.rotation.set(0, 0, 0);
    obj.scale.set(w, 1, l);
    obj.updateMatrix();
    shadows.setMatrixAt(shadows.count++, obj.matrix);
  }
  let t = 0,
    smashes = 0,
    drops = 0,
    finished = 0,
    wait = 0;
  function burst(p) {
    for (let i = 0; i < 76; i++)
      fragments.push({
        p: p.clone(),
        v: new V(random() * 16 - 8, random() * 14, random() * 16 - 8),
        size: 0.05 + random() * 0.42,
        age: 0,
      });
  }
  function reset() {
    for (let c of cars) {
      c.s = -5 * c.i;
      c.v = 17;
      c.stun = 0;
      c.held = false;
      c.mesh.position.copy(path(c.s, c.i));
      c.mesh.visible = true;
    }
    for (let b of flock) {
      b.source = b.impact = null;
      b.age = -b.i * 1.85;
      b.cycle = 0;
      b.hit = false;
      b.load.visible = false;
      b.root.position.copy(path(20 + b.i * 17, b.i)).y = 16 + b.i * 12;
      b.root.position.x += -b.i * 8;
      b.root.rotation.set(0, 0, 0);
    }
    finished = wait = smashes = drops = 0;
  }
  reset();
  function fly(b, dt) {
    let a = (b.age += dt),
      drop = b.i === 1,
      side = b.side,
      c = cars[b.i + (b.i !== 1 && b.cycle % 2 ? (b.i === 0 ? 3 : 2) : 0)],
      p = b.root.position,
      q = c.mesh.position;
    const pathTo = (v, f) => p.lerp(v, 1 - Math.exp(-dt * f));
    let fold = 0,
      hold = 0,
      effort = 0.53;
    if (a < 0) {
      p.y += dt * sin(t * 2);
      p.z -= dt * 4;
    } else if (c.s >= L - 40 && !c.held && !b.impact && !(drop && b.source)) {
      pathTo(
        path(L, b.i)
          .setY(31)
          .add(new V(19 * cos(t + b.i), 0, 14 * sin(t + b.i))),
        2,
      );
    } else if (drop) {
      if (!b.source) {
        b.source = path(c.s + 51, 1);
        b.source.x -= 13;
        b.source.y = 1.35;
        b.load.position.copy(b.source);
      }
      b.load.visible = a < 5.6;
      if (a < 2) {
        let dest = b.source.clone().add(new V(0, 2.15, 0));
        p.lerp(dest, Math.min(1, dt / (2 - a + dt)));
        fold = sin((PI * a) / 2) * 0.65;
        hold = smooth(a, 1.65, 2);
      } else if (a < 4.5) {
        let u = smooth(a, 2, 4.5);
        p.lerpVectors(
          b.source.clone().add(new V(0, 2.15, 0)),
          path(c.s + 18, 1).setY(22),
          u,
        );
        hold = 1;
        effort = 1;
        b.load.position.copy(p).y -= 2.22;
        b.release = b.load.position.clone();
      } else {
        fold = 0.82 * (1 - smooth(a, 5.65, 6.35));
        pathTo(path(c.s + 12, 1).setY(30), 1.6);
        let u = a - 4.5;
        b.load.position.copy(b.release);
        b.load.position.y -= 16 * u * u;
        if (!b.hit && b.load.position.y <= 2) {
          b.hit = true;
          drops++;
          burst(b.load.position);
          if (b.load.position.distanceTo(q) < 5) c.stun = 2.1;
        }
        if (b.hit) b.load.visible = false;
      }
    } else if (a < 3) {
      let u = smooth(a, 0.35, 3);
      let dest = path(c.s + 19 * (1 - u), c.i);
      dest.y = 3.38 + 19 * (1 - u);
      p.lerp(dest, Math.min(1, dt * (2 + 1 / Math.max(0.001, 3 - a))));
      fold = 0.82 * sin(PI * u);
      hold = smooth(a, 2.7, 3);
      effort = 0.16 + 0.65 * smooth(a, 2.35, 3);
    } else if (a < 5.65) {
      if (!c.held) {
        c.held = true;
        b.catch = q.clone();
        b.wallS = c.s + 13;
        b.wallPoint = new V(wall(b.wallS, side) - side * 2.3, 12, -b.wallS);
      }
      let u = (a - 3) / 2.65;
      let point = b.catch.clone().lerp(b.wallPoint, u * u);
      point.y = b.catch.y + 15 * sin(u * 2.38);
      p.copy(point).y += 2.1;
      // Let momentum carry the vehicle the final metres after the claws open.
      const release = smooth(u, 0.88, 1);
      p.x -= side * release * 5;
      p.y += release * 2;
      hold = 1 - release;
      effort = 1;
      fold = 0.82 * smooth(u, 0.68, 1);
      q.copy(point);
      c.mesh.rotation.set(
        0.13 * sin(u * PI),
        -side * u * 1.35,
        side * u * 0.55,
      );
    } else {
      if (c.held) {
        c.held = false;
        smashes++;
        q.copy(b.wallPoint);
        burst(q);
        b.impact = q.clone();
        c.stun = 2.35;
        c.s = b.wallS;
      }
      if (a < 6.75 && b.impact) {
        let u = (a - 5.65) / 1.1;
        q.lerpVectors(b.impact, path(c.s, c.i), u);
        q.y = T.MathUtils.lerp(b.impact.y, 1.28, u * u);
        c.mesh.rotation.z = side * (1 - u) * 0.55;
      }
      fold = 0.82 * (1 - smooth(a, 5.65, 6.35));
      pathTo(path(c.s + 12, c.i).setY(25), 1.6);
      effort = 0.88;
    }
    let yaw = drop ? 0 : a >= 3 && a < 5.65 ? -side * 1.17 : 0;
    b.root.rotation.y = T.MathUtils.damp(b.root.rotation.y, yaw, 3.6, dt);
    b.root.rotation.z = T.MathUtils.damp(
      b.root.rotation.z,
      hold ? 0 : 0.15 * sin(t + b.i) + 0.42 * (yaw - b.root.rotation.y),
      5,
      dt,
    );
    b.root.rotation.x = T.MathUtils.damp(
      b.root.rotation.x,
      drop
        ? 0
        : a < 3
          ? -0.72 * fold + 0.26 * smooth(a, 2.45, 3)
          : a < 5.65
            ? 0.28 * (1 - smooth(a, 3, 4.7))
            : 0.28 * fold,
      8,
      dt,
    );
    b.pose(t + b.i, fold, hold, effort, dt);
    if (hold === 1) {
      let anchor = b.grip.getWorldPosition(new V());
      if (c.held) q.copy(anchor);
      else if (drop) b.load.position.copy(anchor).y -= 0.12;
    }
    shade(p, 7 - fold * 4, 1.65);
    if (a > 9) {
      b.age = 0;
      b.cycle++;
      b.hit = false;
      b.source = b.impact = null;
      b.load.visible = false;
    }
  }
  function update(dt) {
    t += dt;
    shadows.count = 0;
    finished = 0;
    for (let c of cars) {
      if (c.s >= L) {
        finished++;
        c.mesh.visible = false;
        continue;
      }
      c.stun -= dt;
      if (!c.held && c.stun <= 0) {
        c.s += dt * c.v;
        let p = path(c.s, c.i),
          next = path(c.s + 2, c.i);
        c.mesh.position.copy(p);
        c.mesh.lookAt(p.clone().multiplyScalar(2).sub(next));
      }
      rotateFans(c.mesh, dt, 1500);
      shade(c.mesh.position, 1.5, 2.1);
    }
    for (let b of flock) fly(b, dt);
    shadows.instanceMatrix.needsUpdate = true;
    debris.count = 0;
    fragments = fragments.filter((f) => {
      f.age += dt;
      f.v.y -= 22 * dt;
      f.p.addScaledVector(f.v, dt);
      if (f.p.y < 0 || f.age > 2) return false;
      obj.position.copy(f.p);
      obj.scale.setScalar(f.size);
      obj.rotation.set(t * 4, f.age * 7, 0);
      obj.updateMatrix();
      debris.setMatrixAt(debris.count++, obj.matrix);
      return true;
    });
    debris.instanceMatrix.needsUpdate = true;
    if (finished === 5 && (wait += dt) > 2) reset();
    return `09  /  EAGLE PASS   ·   ${smashes} CLIFF STRIKES   ·   ${drops} DROPS   ·   ${finished}/5 HOME`;
  }
  let focus = 0;
  function view(camera, mode) {
    if (mode === "bull") {
      const p = flock[focus].root.position;
      const bird = flock[focus],
        side = bird.side;
      camera.position.copy(p).add(new V(-side * 10, 6, -15));
      camera.position.x = clamp(
        camera.position.x,
        wall(-camera.position.z, -1) + 5,
        wall(-camera.position.z, 1) - 5,
      );
      camera.lookAt(p);
    } else {
      let c = cars.find((c) => c.s < L) || cars[0];
      camera.position.copy(path(c.s - 17, c.i)).y = 8;
      camera.lookAt(path(c.s + 18, c.i).setY(7));
    }
  }
  return {
    scene,
    update,
    view,
    reset,
    cars,
    flock,
    cycle() {
      focus = (focus + 1) % 3;
    },
  };
}
