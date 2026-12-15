import { deckWash } from "./wash.js";
import { site } from "./highsteel.js";
import { ocean } from "./ocean.js";
import * as T from "three";
import { vehicle, rotateFans } from "./vehicle.js";
import { village } from "./sugar.js";
const V = T.Vector3,
  { sin, cos, PI, random } = Math,
  { clamp, smoothstep: smooth } = T.MathUtils;
const iron = 0x354754,
  yellow = 0xffad17,
  white = 0xf4ede1;
export function crossing(type) {
  const scene = new T.Scene(),
    deck = new T.Group(),
    L = 480;
  scene.add(deck);
  const storm = type === 1,
    candy = type === 2,
    sky = storm ? 0x475767 : candy ? 0x79dffe : 0x98c8e3;
  scene.background = new T.Color(sky);
  scene.fog = new T.FogExp2(
    storm ? 0x687989 : candy ? 0xffe4ed : 0xc9dbe4,
    storm ? 0.011 : 0.006,
  );
  const sun = new T.DirectionalLight(
    storm ? 0xb7dfff : 0xffecd9,
    storm ? 1 : 2.6,
  );
  sun.position.set(42, 68, 22);
  scene.add(
    sun,
    new T.HemisphereLight(
      0xf0f7ff,
      storm ? 0x39445b : 0xd2a791,
      storm ? 1.04 : 1.7,
    ),
  );
  const material = new T.MeshStandardMaterial({
      roughness: candy ? 0.26 : 0.58,
    }),
    cube = new T.BoxGeometry(),
    sphere = new T.SphereGeometry(1, 16, 12),
    cylinder = new T.CylinderGeometry(1, 1, 1, 20),
    cone = new T.ConeGeometry(1, 1, 20),
    obj = new T.Object3D();
  function batch(g, n) {
    let b = new T.InstancedMesh(g, material, n);
    b.count = 0;
    b.frustumCulled = false;
    deck.add(b);
    return b;
  }
  const blocks = batch(cube, 23000),
    balls = batch(candy ? new T.SphereGeometry(1, 10, 7) : sphere, 9000),
    pipes = batch(cylinder, 3500),
    tips = batch(cone, 900);
  function put(b, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    obj.position.set(x, y, z);
    obj.rotation.set(rx, ry, rz);
    obj.scale.set(w, h, d);
    obj.updateMatrix();
    b.setMatrixAt(b.count, obj.matrix);
    b.setColorAt(b.count++, new T.Color(c));
  }
  const box = (...args) => put(blocks, ...args),
    ball = (...args) => put(balls, ...args),
    pipe = (...args) => put(pipes, ...args),
    tip = (...args) => put(tips, ...args);
  function part(parent, c, x, y, z, w, h, d, g = cube) {
    let m = new T.Mesh(
      g,
      new T.MeshStandardMaterial({ color: c, roughness: 0.42 }),
    );
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    parent.add(m);
    return m;
  }
  function group(parent, x, y, z) {
    let g = new T.Group();
    parent.add(g);
    g.position.set(x, y, z);
    return g;
  }
  function beam(parent, c, a, b, r) {
    let m = part(parent, c, 0, 0, 0, r, a.distanceTo(b), r);
    m.position.lerpVectors(a, b, 0.5);
    m.quaternion.setFromUnitVectors(
      new V(0, 1, 0),
      b.clone().sub(a).normalize(),
    );
    return m;
  }
  const cars = Array.from({ length: 5 }, (_, i) => {
    let mesh = vehicle();
    deck.add(mesh);
    return { mesh, i, x: 0, s: 0 };
  });
  let t = 0,
    age = 0,
    wait = 0,
    focus = 0,
    impacts = 0;
  const env = {
    deck,
    scene,
    group,
    part,
    box,
    ball,
    pipe,
    tip,
    beam,
    sphere,
    cylinder,
    cone,
    L,
    cars,
    sun,
  };
  if (candy) return village(env);
  if (type === 0) return site(env);
  const level = freighter(env);
  const shade = new T.InstancedMesh(
    new T.CircleGeometry(1, 18).rotateX(-PI / 2),
    new T.MeshBasicMaterial({
      color: 0x1a1221,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
    5,
  );
  shade.frustumCulled = false;
  deck.add(shade);
  for (let side of [-1, 1]) box(yellow, side * 16, 5, -L, 0.6, 10, 0.6);
  box(yellow, 0, 10, -L, 32, 0.6, 0.6);
  for (let j = 0; j < 32; j++)
    for (let k = 0; k < 2; k++)
      box((j + k) % 2 ? white : iron, j - 15.5, 9 - k, -L, 1, 1, 0.4);
  function reset() {
    age = wait = impacts = focus = 0;
    for (let c of cars) {
      c.s = -c.i * 5;
      c.x =
        type === 0
          ? ((c.i % 3) - 1) * 14 + (c.i < 3 ? -2.8 : 2.8)
          : (c.i - 2) * 6;
      c.v = 17;
      c.hit = -2;
      c.mesh.visible = true;
      c.mesh.position.set(c.x, 1.3, -c.s);
    }
    level.reset?.();
    level.animate(t, 0, 0);
  }
  reset();
  function update(dt) {
    t += dt;
    age += dt;
    level.animate(t, dt, age);
    let home = 0;
    for (const c of cars) {
      if (c.s >= L) {
        shade.setMatrixAt(c.i, new T.Matrix4().makeScale(0, 0, 0));
        home++;
        c.mesh.visible = false;
        continue;
      }
      c.hit -= dt;
      let { x, y = 0, hit = false, pitch = 0 } = level.drive(c, t);
      if (hit && c.hit < -1.05) {
        c.hit = 0.62;
        impacts++;
        c.v = 3;
      }
      c.v = T.MathUtils.damp(c.v, c.hit > 0 ? 9 : 18 + c.i * 0.4, 2.5, dt);
      let dx = clamp((x - c.x) * 4, -10, 10);
      c.x += dx * dt;
      c.s += dt * c.v;
      c.mesh.position.set(c.x, y + 1.27 + 0.08 * sin(t * 5 + c.i), -c.s);
      c.mesh.rotation.set(
        pitch,
        -Math.atan2(dx, c.v),
        dx * 0.023 + Math.max(c.hit, 0) * 0.38,
      );
      rotateFans(c.mesh, dt, 1400);
      obj.position.set(c.x, y + 0.09, -c.s);
      obj.rotation.set(pitch, 0, 0);
      obj.scale.set(1.56, 1, 2.1);
      obj.updateMatrix();
      shade.setMatrixAt(c.i, obj.matrix);
    }
    shade.instanceMatrix.needsUpdate = true;
    if (home === 5 && (wait += dt) > 2) reset();
    return `${level.title}   ·   ${home}/5 HOME   ·   [ ] ROLL FLOW ${level.wash.settings.response.toFixed(2)}×   ·   − + SURGE ${level.wash.settings.waves.toFixed(2)}×`;
  }
  function view(camera, mode) {
    let c = cars.find((c) => c.s < L) || cars[0],
      p = c.mesh.position.clone(),
      from = p.clone().add(new V(2, 4.5, 13));
    if (mode === "intro") {
      p.set(0, 3, -29);
      from.set(-9, 23, 37);
    } else if (mode === "bull") {
      [p, from] = level.view(focus, c);
    } else p.z -= 12;
    camera.position.copy(deck.localToWorld(from));
    camera.lookAt(deck.localToWorld(p));
  }
  return {
    scene,
    cars,
    update,
    view,
    reset,
    cycle() {
      focus++;
    },
    audio: level.audio,
    level,
  };
}
function freighter({ scene, deck, box, group, part, pipe, L, cars, sun }) {
  const wash = deckWash(deck),
    swell = ocean(scene),
    containers = [];
  box(0x273841, 0, -10, -230, 50, 20, 586);
  box(0x9f402d, 0, -14, -230, 51, 6, 587);
  const palette = [0x9f3524, 0x316581, 0xd5a53a, 0x3d7364];
  for (let side of [-1, 1])
    for (let s = -44; s < 510; s += 12) {
      box(0xffbb36, side * 17, 0.03, -s, 0.24, 0.06, 10);
      box(white, side * 24, 1.6, -s, 0.16, 0.18, 12);
      for (let k = 0; k < 4; k++)
        pipe(white, side * 24, 0.84, -s - k * 3 + 5, 0.095, 1.72, 0.095);
      if (
        s > 0 &&
        s < 480 &&
        Math.round((s - 4) / 12) % 3 === 0 &&
        side === (Math.round((s - 4) / 36) % 2 ? 1 : -1)
      ) {
        let g = group(deck, side * 20.7, 2.15, -s);
        let color = palette[containers.length % 4];
        part(g, color, 0, 0, 0, 4.5, 4.3, 11.2);
        for (let h of [-1, 1]) {
          for (let j = -5; j <= 5; j++)
            part(g, color, h * 2.31, 0, j, 0.16, 4, 0.19);
          for (let r of [-1, 1]) {
            part(g, iron, h * 2.28, r * 2.07, 0, 0.2, 0.23, 11.6);
            part(g, 0x98a9b4, h * 1.61, 0, r * 5.66, 0.12, 4, 0.14);
          }
        }
        containers.push({ g, side, s, v: new V(), free: 0 });
      } else if (random() < 0.61)
        for (let j = 0; j < 1 + random() * 2; j++) {
          box(
            palette[Math.floor(random() * 4)],
            side * 21,
            2 + j * 4,
            -s,
            4.7,
            4,
            11.6,
          );
          for (let k = -5; k <= 5; k++)
            box(iron, side * 18.6, 2 + j * 4, -s + k, 0.14, 3.8, 0.12);
        }
    }
  for (let s of [45, 206, 388]) {
    for (let side of [-1, 1]) box(white, side * 18, 10, -s, 1, 20, 1);
    box(white, 0, 17, -s, 37, 1.8, 1);
    box(yellow, 0, 15.8, -s, 20, 0.45, 0.6);
  }
  box(white, 0, 12, -510, 41, 24, 18);
  box(iron, 0, 20, -500, 38, 4, 3);
  for (let j = -8; j <= 8; j++) box(white, j * 2.2, 20, -498, 0.21, 4.4, 0.32);
  pipe(white, 0, 31, -510, 0.38, 21, 0.38);
  const crates = Array.from({ length: 30 }, (_, i) => {
    let g = group(deck, i % 2 ? 13 : -13, 2, -16 - i * 15),
      door = group(g, -2.25, 0, 2.15);
    part(g, 0x865538, 0, 0, -0.18, 4.5, 4, 4.1);
    part(door, 0xc3925b, 2.25, 0, 0, 4.5, 4, 0.22);
    for (let x of [0.3, 2.25, 4.2]) part(door, iron, x, 0, 0.14, 0.15, 4, 0.12);
    for (let y of [-1.77, 1.77]) part(g, iron, 0, y, 0, 4.66, 0.21, 4.5);
    let contents = Array.from({ length: 5 }, (_, j) => ({
      m: part(deck, palette[j % 4], 0, 0, 0, 1.28, 1.28, 1.28),
      v: new V(),
    }));
    return { g, door, contents, i };
  });
  const flash = new T.HemisphereLight(0xc6dfff, 0x9b9eff, 0);
  scene.add(flash);
  let sound,
    next = 1;
  function thunder() {
    if (!sound || sound.state !== "running") return;
    let buffer = sound.createBuffer(1, sound.sampleRate * 3, sound.sampleRate),
      samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++)
      samples[i] = (2 * random() - 1) * Math.exp((-4 * i) / samples.length);
    let src = sound.createBufferSource(),
      filter = sound.createBiquadFilter();
    src.buffer = buffer;
    filter.frequency.value = 170;
    src.connect(filter).connect(sound.destination);
    src.start(sound.currentTime + 0.43);
  }
  const bolt = new T.Line(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color: 0xffffff, fog: false }),
  );
  scene.add(bolt);
  const drops = new Float32Array(42000),
    rain = new T.LineSegments(
      new T.BufferGeometry(),
      new T.LineBasicMaterial({
        color: 0xafdbff,
        opacity: 0.36,
        transparent: true,
      }),
    );
  rain.geometry.setAttribute("position", new T.BufferAttribute(drops, 3));
  rain.frustumCulled = false;
  scene.add(rain);
  function move(p, v, dt, r) {
    v.x += dt * (-43 * sin(deck.rotation.z));
    v.z += dt * 29 * sin(deck.rotation.x);
    v.multiplyScalar(Math.exp(-dt * 0.33));
    p.addScaledVector(v, dt);
    if (Math.abs(p.x) > 18.45 - r) {
      p.x = Math.sign(p.x) * (18.45 - r);
      v.x *= -0.68;
      return true;
    }
  }
  return {
    title: "11 / TEMPEST",
    crates,
    wash,
    containers,
    audio(on) {
      if (!globalThis.AudioContext) return;
      if (on) {
        sound ??= new AudioContext();
        sound.resume();
      } else sound?.suspend();
    },
    reset() {
      wash.reset();
      next = 1;
      for (let c of containers) {
        c.g.position.set(c.side * 20.7, 2.15, -c.s);
        c.v.setScalar(0);
        c.free = Math.max(0, c.s / 18 - 2 + random() * 3);
      }
      for (let c of crates) {
        c.g.position.set(c.i % 2 ? 13 : -13, 2, -16 - c.i * 15);
        c.v = new V();
        c.release = c.i * 0.77 + random() * 1.6;
        c.burst = false;
        c.door.rotation.y = 0;
        for (let b of c.contents) b.m.visible = false;
      }
    },
    animate(t, dt, age) {
      deck.rotation.z = 0.245 * sin(1.16 * t) + 0.056 * sin(2.13 * t);
      deck.rotation.x = -0.057 * cos(0.441 * t) + 0.016 * sin(0.91 * t);
      deck.position.y = -3.4 * sin(t * 0.441) - 240 * sin(deck.rotation.x);
      swell(t, deck);
      wash.update(t, dt);
      for (let c of containers) {
        if (age < c.free) continue;
        let p = c.g.position;
        c.v.x += dt * (-38 * sin(deck.rotation.z) - 0.23 * c.v.x);
        p.x += dt * c.v.x;
        if (Math.abs(p.x) > 15.4 && Math.sign(p.x) !== c.side) {
          p.x = -15.4 * c.side;
          c.v.x *= -0.48;
        }
        if (p.x * c.side > 20.7) {
          p.x = c.side * 20.7;
          c.v.x *= -0.4;
        }
        p.z = -c.s + clamp(3 * sin(deck.rotation.x), -0.15, 0.15);
      }
      for (let i = 0; i < drops.length; i += 6) {
        let x = sin(i * 52) * 56,
          y = ((5000 + i * 0.73 - (t % 60) * 52) % 43) - 6,
          z = sin(i * 71) * 310 - 220;
        drops.set([x, y, z, x + 0.63, y - 1.75, z], i);
      }
      rain.geometry.attributes.position.needsUpdate = true;
      if (age > next) {
        next = age + 2 + random() * 4;
        flash.intensity = 7;
        let z = -Math.max(...cars.map((c) => c.s)) - 68;
        bolt.geometry.dispose();
        bolt.geometry = new T.BufferGeometry().setFromPoints(
          Array.from(
            { length: 20 },
            (_, i) =>
              new V(-23 + random() * 7 + i * 0.9, i * 4 - 4, z + random() * 4),
          ),
        );
        thunder();
      }
      flash.intensity *= Math.exp(-dt * 9);
      bolt.visible = flash.intensity > 0.68;
      for (let c of crates) {
        if (age < c.release) continue;
        let p = c.g.position,
          impact = move(p, c.v, dt, 2.5);
        for (const container of containers) {
          const q = container.g.position;
          if (Math.abs(p.z - q.z) < 7.95 && Math.abs(p.x - q.x) < 4.65) {
            const dir = Math.sign(p.z - q.z) || 1;
            p.z = q.z + dir * 7.95;
            c.v.z = dir * 2;
            c.v.x += container.v.x * 0.12;
            impact = true;
          }
        }
        if (!c.burst && (impact || age > c.release + 2.65)) {
          c.burst = true;
          for (let b of c.contents) {
            b.m.visible = true;
            b.m.position.copy(p).z += 2.4;
            b.v.set(random() * 14 - 7, random() * 6, random() * 9 + 3);
          }
        }
        if (c.burst) {
          c.door.rotation.y = Math.max(-2.32, c.door.rotation.y - dt * 5);
          for (let b of c.contents) {
            move(b.m.position, b.v, dt, 0.7);
            b.v.y -= dt * 17;
            if (b.m.position.y < 0.74) {
              b.m.position.y = 0.74;
              b.v.y = Math.abs(b.v.y) * 0.34;
            }
            b.m.rotation.y += dt * b.v.x * 0.3;
          }
        }
      }
    },
    drive(c) {
      let x = (c.i - 2) * 5,
        hit = false;
      function avoid(p, r) {
        let d = -p.z - c.s;
        if (d > 0 && d < 18 && Math.abs(x - p.x) < r + 1)
          x = p.x + (c.x > p.x ? 1 : -1) * (r + 2);
        if (Math.abs(d) < r && Math.abs(c.x - p.x) < r) hit = true;
      }
      for (let b of containers) {
        let p = b.g.position;
        if (Math.abs(c.s + p.z) < 7.3 && Math.abs(c.x - p.x) < 3.7) hit = true;
        if (-p.z > c.s && -p.z - c.s < 25) avoid(p, 4.6);
      }
      for (let b of crates) {
        avoid(b.g.position, 3.65);
        if (b.burst) for (let q of b.contents) avoid(q.m.position, 1.9);
      }
      return { x: clamp(x, -16, 16), hit };
    },
    view(f, c) {
      if (f % 3 === 2) {
        const p = wash.focus;
        return [p.clone(), p.clone().add(new V(-Math.sign(p.x) * 10, 14, 12))];
      }
      if (f % 3 === 0) {
        let nearest = containers.reduce((a, b) =>
          Math.abs(a.s - c.s) < Math.abs(b.s - c.s) ? a : b,
        );
        return [nearest.g.position.clone(), new V(38, 19, -nearest.s + 23)];
      }
      let b = crates[(Math.floor(c.s / 15) + f + 30) % 30].g.position;
      return [b.clone(), b.clone().add(new V(-Math.sign(b.x) * 13, 8, 12))];
    },
  };
}
