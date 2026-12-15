import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Sky } from "three/addons/objects/Sky.js";
import { vehicle, rotateFans } from "./vehicle.js";
const { sin, cos, PI, random } = Math,
  V = T.Vector3,
  up = new V(0, 1, 0),
  tau = 2 * PI;
// Build one shared sculpt per moving part. Forward is local -Z.
function buffalo() {
  let parts = [];
  function add(g, color) {
    g = g.index ? g.toNonIndexed() : g;
    g.deleteAttribute("uv");
    let a = new Float32Array(g.attributes.position.count * 3),
      c = new T.Color(color);
    for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
    g.setAttribute("color", new T.BufferAttribute(a, 3));
    parts.push(g);
  }
  function oval(c, x, y, z, w, h, l, r = 0) {
    add(
      new T.IcosahedronGeometry(1, w < 0.14 ? 0 : 1)
        .scale(w, h, l)
        .rotateX(r)
        .translate(x, y, z),
      c,
    );
  }
  function finish() {
    let g = mergeGeometries(parts);
    parts = [];
    return g;
  }
  const mane = 0x482619,
    black = 0x211617;
  oval(0x84482a, 0, 1.32, 0.4, 0.61, 0.67, 1.14, 0.1);
  oval(0x61311c, 0, 1.59, -0.39, 0.77, 0.97, 0.94, -0.22);
  oval(mane, 0, 1.42, -0.85, 0.76, 0.87, 0.65);
  for (let i = 0; i < 75; i++) {
    let a = i * 2.4,
      z = random() * 0.97;
    oval(
      i % 3 ? 0x522a19 : 0x713d23,
      0.69 * cos(a),
      1.59 + 0.85 * sin(a),
      -1.08 + z,
      0.115,
      0.22,
      0.26,
      -0.52,
    );
  }
  oval(mane, 0, 1.25, 1.43, 0.058, 0.53, 0.06, -0.34);
  oval(black, 0, 0.76, 1.62, 0.11, 0.19, 0.1);
  let body = finish();
  oval(0x38201a, 0, 0, -0.33, 0.61, 0.65, 0.61);
  oval(mane, 0, -0.26, -0.77, 0.42, 0.43, 0.49, -0.46);
  oval(black, 0, -0.41, -1.08, 0.39, 0.23, 0.24);
  for (let i = 0; i < 24; i++)
    oval(
      i % 2 ? mane : 0x301c18,
      (random() - 0.5) * 0.72,
      -0.58 - random() * 0.21,
      -0.49 + random() * 0.21,
      0.07,
      0.28,
      0.09,
      0.25,
    );
  for (let s of [-1, 1]) {
    oval(black, s * 0.16, -0.36, -1.29, 0.065, 0.05, 0.03);
    oval(0xe7a253, s * 0.43, -0.04, -0.74, 0.055, 0.054, 0.06);
    oval(mane, s * 0.57, 0.02, -0.24, 0.24, 0.115, 0.12);
    let path = new T.CatmullRomCurve3(
      [
        [0.42, 0.13, -0.5],
        [0.72, 0.2, -0.54],
        [0.88, 0.41, -0.63],
        [0.85, 0.68, -0.81],
      ].map(([x, y, z]) => new V(s * x, y, z)),
    );
    let g = new T.TubeGeometry(path, 12, 0.15, 8),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let u = Math.floor(i / 9) / 12,
        v = new V()
          .fromBufferAttribute(p, i)
          .lerp(path.getPointAt(u), u ** 1.6);
      p.setXYZ(i, ...v);
    }
    add(g, 0xefd9aa);
  }
  let head = finish();
  oval(0x563022, 0, -0.22, 0, 0.214, 0.39, 0.25);
  oval(black, 0, -0.74, 0, 0.107, 0.36, 0.12);
  oval(black, 0, -1.05, -0.04, 0.14, 0.11, 0.19);
  return [body, head, finish()];
}
export function stampede() {
  const scene = new T.Scene(),
    sky = new Sky();
  sky.scale.setScalar(340);
  sky.material.uniforms.sunPosition.value.set(-0.55, 0.32, -1);
  scene.add(sky);
  scene.fog = new T.FogExp2(0xffd8ac, 0.008);
  const sun = new T.DirectionalLight(0xffdeb2, 3);
  sun.position.set(-6, 7, -4);
  scene.add(sun, new T.HemisphereLight(0xfff2dc, 0xcd885d, 1.65));
  const curve = new T.CatmullRomCurve3(
    [
      [0, 0, 0],
      [0, 6, -85],
      [59, 18, -145],
      [140, 27, -145],
      [191, 38, -87],
      [142, 30, -15],
      [154, 15, 52],
      [207, 5, 120],
      [135, -5, 181],
      [29, -9, 153],
      [-48, -4, 88],
    ].map(([x, y, z]) => new V(x + random() * 9, y, z)),
    true,
  );
  curve.arcLengthDivisions = 2200;
  const L = curve.getLength(),
    wrap = (s) => ((s % L) + L) % L,
    delta = (a, b) => wrap(a - b + L / 2) - L / 2;
  function frame(s) {
    let u = wrap(s) / L,
      p = curve.getPointAt(u),
      d = curve.getTangentAt(u),
      side = d.clone().cross(up).normalize();
    return {
      p,
      d,
      side,
      at: (x, y = 0) =>
        p.clone().addScaledVector(side, x).addScaledVector(up, y),
    };
  }
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    side: T.DoubleSide,
  });
  function batch(g, n, m = mat) {
    let b = new T.InstancedMesh(g, m, n);
    b.frustumCulled = false;
    scene.add(b);
    return b;
  }
  const rocks = batch(
      new T.DodecahedronGeometry(1, 0),
      11000,
      new T.MeshStandardMaterial({ flatShading: true }),
    ),
    obj = new T.Object3D();
  let count = 0;
  function rock(p, w, h, l, c) {
    obj.position.copy(p);
    obj.rotation.set(random() * 0.35, random() * 6, random() * 0.3);
    obj.scale.set(w, h, l);
    obj.updateMatrix();
    rocks.setMatrixAt(count, obj.matrix);
    rocks.setColorAt(count++, new T.Color(c));
  }
  let pos = [],
    colors = [],
    idx = [];
  for (let i = 0; i <= 480; i++) {
    let s = (L * i) / 480,
      f = frame(s),
      high = sin((tau * i) / 120) > -0.24;
    for (let j = -8; j <= 8; j++) {
      let edge = Math.abs(j) > 6,
        x = edge ? Math.sign(j) * (Math.abs(j) == 7 ? 15 : 23) : j * 2.16,
        y = edge
          ? j < 0 || high
            ? Math.abs(j) == 7
              ? 2
              : 28 + 9 * sin(s * 0.07)
            : -12 * (Math.abs(j) - 6)
          : random() * 0.07;
      let k = pos.length / 3;
      pos.push(...f.at(x, y));
      colors.push(
        ...new T.Color(
          edge ? 0x995434 : Math.abs(j) > 4 ? 0xb67543 : 0xd79f63,
        ).multiplyScalar(0.84 + random() * 0.21),
      );
      if (i && j > -8) idx.push(k - 18, k - 17, k, k - 18, k, k - 1);
    }
    for (let k = 0; k < 12; k++) {
      const x = (random() - 0.5) * 25,
        r = 0.035 + random() ** 4 * (Math.abs(x) > 9 ? 0.41 : 0.11);
      rock(
        f.at(x, 0.04).addScaledVector(f.d, random() * 2),
        r,
        r * 0.56,
        r * 1.3,
        k % 2 ? 0x955d39 : 0xc48a58,
      );
    }
    for (let sign of [-1, 1]) {
      if (sign < 0 || high) {
        for (let tier = 0; tier < 3; tier++) {
          const y = 3 + tier * 6 + 1.7 * sin(s * 0.054 + tier);
          rock(
            f.at(sign * (19 + random() * 3), y),
            6 + random() * 2,
            1.3 + random(),
            7,
            tier % 2 ? 0x90442b : 0xbd6c3c,
          );
        }
        let h = 14 + 7 * sin(s * 0.07) + random() * 6;
        rock(
          f.at(sign * (22 + random() * 4), h * 0.64),
          8,
          h,
          8,
          i % 3 ? 0xa65632 : 0xc27644,
        );
      }
      let r = 0.2 + random() ** 3 * 2.2;
      rock(f.at(sign * (11.9 + r), r * 0.31), r, r * 0.84, r * 1.26, 0x915535);
    }
  }
  for (let i = 0; i < 170; i++)
    rock(
      new V(85 + 310 * cos(i), -38, 300 * sin(i)),
      58,
      40 + random() * 85,
      66,
      0x8d5950,
    );
  rocks.count = count;
  let road = new T.BufferGeometry();
  road.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  road.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  road.setIndex(idx);
  road.computeVertexNormals();
  scene.add(new T.Mesh(road, mat));
  const floor = new T.Mesh(
    new T.PlaneGeometry(1300, 1300),
    new T.MeshStandardMaterial({ color: 0xab7348 }),
  );
  floor.rotation.x = -PI / 2;
  floor.position.y = -43;
  scene.add(floor);
  const n = 192,
    [body, head, legs] = buffalo().map((g, i) => batch(g, i === 2 ? n * 4 : n)),
    shadows = batch(
      new T.CircleGeometry(1, 16).rotateX(-PI / 2),
      n + 5,
      new T.MeshBasicMaterial({
        color: 0x361b12,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
      }),
    );
  const herd = Array.from({ length: n }, (_, i) => ({
    s: i === 8 ? 68 : (Math.floor(i / 6) * L) / 32 + 7 + random() * 19,
    x: ((i % 6) - 2.5) * 3.55 + random() - 0.5,
    phase: random() * 6,
    scale: 0.83 + random() * 0.26,
    bull: i % 15 === 8,
    state: "run",
    age: 4,
    yaw: 0,
    v: 10,
  }));
  for (const h of herd) h.lane = h.x;
  let direction = 1;
  const cars = Array.from({ length: 5 }, (_, i) => {
    let mesh = vehicle();
    scene.add(mesh);
    return { mesh, s: 4 - i * 5, x: i * 3.5 - 7, v: 19, hit: 0 };
  });
  const dust = new Float32Array(n * 9),
    geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(dust, 3));
  let plume = new T.Points(
    geo,
    new T.PointsMaterial({
      color: 0xffdfaa,
      size: 2.6,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
  );
  plume.material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      "#include <opaque_fragment>",
      "diffuseColor.a*=1.-smoothstep(.0,.5,length(gl_PointCoord-.5));\n#include <opaque_fragment>",
    );
  };
  plume.frustumCulled = false;
  scene.add(plume);
  let time = 0,
    hits = 0;
  const local = new T.Object3D();
  function pose(b, i, x, y, z, angle = 0) {
    local.position.set(x, y, z);
    local.rotation.set(angle, 0, 0);
    local.updateMatrix();
    b.setMatrixAt(i, local.matrix.premultiply(obj.matrix));
  }
  function place(f, x, y, yaw, size) {
    obj.position.copy(f.at(x, y));
    obj.quaternion.setFromRotationMatrix(
      new T.Matrix4().makeBasis(
        f.side,
        f.side.clone().cross(f.d),
        f.d.clone().negate(),
      ),
    );
    obj.rotateY(yaw);
    obj.scale.setScalar(size);
    obj.updateMatrix();
  }
  function shadow(i) {
    local.position.set(0, 0.1, 0);
    local.scale.set(0.93, 1, 2);
    local.rotation.set(0, 0, 0);
    local.updateMatrix();
    shadows.setMatrixAt(i, local.matrix.premultiply(obj.matrix));
    local.scale.setScalar(1);
  }
  function update(dt) {
    time += dt;
    cars.forEach((c, i) => {
      c.hit -= dt;
      let avoid = 0;
      for (let h of herd) {
        let d = direction * delta(h.s, c.s);
        if (d > 0 && d < 12 && Math.abs(h.x - c.x) < 2.65)
          avoid += (c.x > h.x ? 1 : -1) * (12 - d);
      }
      for (const other of cars)
        if (
          other !== c &&
          Math.abs(delta(other.s, c.s)) < 5 &&
          Math.abs(c.x - other.x) < 3.6
        ) {
          avoid += Math.sign(c.x - other.x) * 7;
          if (direction * delta(other.s, c.s) > 0)
            c.v = Math.min(c.v, other.v - 0.15);
        }
      c.x = T.MathUtils.clamp(
        c.x + dt * T.MathUtils.clamp(avoid + sin(time + i) * 1.6, -6, 6),
        -9.7,
        9.7,
      );
      c.v = T.MathUtils.damp(c.v, 20 + i * 0.45, 1, dt);
      c.s += direction * dt * c.v;
      place(frame(c.s), c.x, 0, direction < 0 ? PI : 0, 0.86);
      shadow(n + i);
      c.mesh.position.copy(obj.position).y += 1.1 + 0.08 * sin(time * 5 + i);
      c.mesh.quaternion.copy(obj.quaternion);
      c.mesh.rotateZ(Math.max(c.hit, 0) * 0.48);
      rotateFans(c.mesh, dt, 1800);
    });
    herd.forEach((h, i) => {
      h.age += dt;
      let yaw = 0,
        v = 10,
        dx =
          h.state === "run"
            ? (h.lane + 0.69 * sin(time * 0.8 + i) - h.x) * 1.6
            : 0;
      if (h.bull && h.state === "run" && h.age > 3) {
        let target = cars.find((c) => {
          let d = direction * delta(h.s, c.s);
          return d > 39 && d < 46;
        });
        if (target) {
          h.target = target;
          h.state = "brace";
          h.age = 0;
        }
      }
      if (h.state === "brace") {
        v = 0;
        yaw = direction > 0 ? PI : 0;
        if (h.age > 1.1) {
          h.state = "charge";
          h.age = 0;
          h.aim = h.target.x;
        }
      } else if (h.state === "charge") {
        v = -direction * 15;
        dx = T.MathUtils.clamp((h.aim - h.x) * 4, -11, 11);
        yaw = (direction > 0 ? PI : 0) + direction * Math.atan2(dx, 15);
        if (h.age > 1.45 || direction * delta(h.s, h.target.s) < -4) {
          h.state = "recover";
          h.age = 0;
        }
      } else if (h.state === "recover") {
        v = 0;
        if (h.age > 1.2) {
          h.state = "run";
          h.age = 0;
        }
      }
      if (h.state === "run") yaw = -Math.atan2(dx, 10);
      h.yaw = T.MathUtils.damp(h.yaw, yaw, 4, dt);
      h.v = T.MathUtils.damp(h.v, v, 5, dt);
      h.s += dt * h.v;
      h.x += dt * dx;
      h.phase += dt * Math.abs(h.v) * 1.27;
      for (let c of cars)
        if (
          c.hit <= 0 &&
          Math.abs(delta(h.s, c.s)) < 2.85 &&
          Math.abs(h.x - c.x) < 1.68
        ) {
          c.hit = 1;
          c.v = h.state === "charge" ? 1 : 9;
          c.x += Math.sign(c.x - h.x) * 1.1;
          hits++;
        }
      const f = frame(h.s),
        stride = Math.min(1, Math.abs(h.v) / 8),
        bounce = 0.085 * sin(h.phase * 2) * stride;
      place(f, h.x, 0, h.yaw, h.scale * (h.bull ? 1.18 : 1));
      shadow(i);
      pose(body, i, 0, bounce, 0);
      pose(
        head,
        i,
        0,
        1.45 + bounce,
        -1.04,
        0.1 * sin(h.phase) * stride - (h.state === "run" ? 0 : 0.42),
      );
      for (let j = 0; j < 4; j++) {
        let a = h.phase + [0, 0.93, 3.1, 4.1][j];
        pose(
          legs,
          4 * i + j,
          j % 2 ? 0.36 : -0.36,
          1.15 + bounce + 0.17 * Math.max(0, sin(a)) * stride,
          j < 2 ? -0.69 : 0.79,
          0.62 * cos(a) * stride,
        );
      }
      for (let j = 0; j < 3; j++) {
        let u = (time * 1.8 + i * 0.37 + j / 3) % 1;
        f.at(h.x + sin(i + j) * u, 0.3 + u)
          .addScaledVector(f.d, -1 - u * 4)
          .toArray(dust, i * 9 + j * 3);
      }
    });
    for (let b of [body, head, legs, shadows])
      b.instanceMatrix.needsUpdate = true;
    geo.attributes.position.needsUpdate = true;
    return `06  /  BISON PASS   ·   ${direction > 0 ? "WITH HERD" : "ONCOMING"}   ·   ${herd.filter((h) => h.state === "charge").length} CHARGING   ·   ${hits} IMPACTS`;
  }
  function view(camera, mode) {
    let h =
        mode === "bull"
          ? herd.find((h) => h.state === "charge" || h.state === "brace") ||
            herd[8]
          : cars[0],
      f = frame(h.s);
    camera.position
      .copy(
        f.at(
          mode === "bull" ? h.x + (h.x > 0 ? -6 : 6) : 5,
          mode === "bull" ? 3 : 7,
        ),
      )
      .addScaledVector(f.d, mode === "bull" ? 7 * cos(h.yaw) : -21 * direction);
    camera.lookAt(
      mode === "bull" ? f.at(h.x, 1.4) : frame(h.s + 6 * direction).at(0, 1),
    );
  }
  function restart(sign = random() < 0.5 ? -1 : 1) {
    direction = sign;
    hits = 0;
    cars.forEach((c, i) =>
      Object.assign(c, {
        s: direction * (4 - i * 5),
        v: 19,
        hit: 0,
        x: i * 3.5 - 7,
      }),
    );
    herd.forEach((h, i) =>
      Object.assign(h, {
        s:
          i === 8
            ? direction * 68
            : (Math.floor(i / 6) * L) / 32 + 7 + random() * 19,
        state: "run",
        age: 4,
        v: 10,
        yaw: 0,
        x: h.lane,
      }),
    );
  }
  return { scene, update, view, herd, cars, restart };
}
