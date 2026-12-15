import { delta } from "./delta.js";
import { finishGround, scatter, chunks } from "./detail.js";
import * as T from "three";
import { kit } from "../expedition.js";
import { vehicle, rotateFans } from "../vehicle.js";
import { blackwater, abyss, kraken } from "./water.js";
import { alley, landfill } from "./wreckage.js";
import { ruins, colosseum } from "./stone.js";
import { nursery, aviary } from "./botanic.js";
import { hunt, badlands } from "./predators.js";
const V = T.Vector3,
  { sin, cos, PI, random } = Math,
  sm = T.MathUtils.smoothstep;
export const catalog = {
  16: ["Blackwater", blackwater, 0x90a99c, 0x423f23, 0x77844c],
  17: ["Tornado Alley", alley, 0x78848a, 0x554d33, 0x98914d],
  18: ["The Kraken", kraken, 0x9bbac7, 0x153f51, 0x1d5060],
  19: ["The Abyss", abyss, 0x021020, 0x142539, 0x213346],
  20: ["Ruins", ruins, 0xa9bea0, 0x384428, 0x928355],
  23: ["The Landfill", landfill, 0xb09b83, 0x514a40, 0x876345],
  24: ["The Nursery", nursery, 0x786388, 0x391f4c, 0x39434a],
  25: ["The Colosseum", colosseum, 0xf8d5a2, 0xb0794b, 0xe4b477],
  26: ["The Hunt", hunt, 0xb1c1cc, 0x404636, 0x627054],
  27: ["The Badlands", badlands, 0xe9c9b1, 0xa56b4d, 0xe1bd91],
  28: ["The Aviary", aviary, 0xb4d9ce, 0x274733, 0x68883f],
};
export function journey(id) {
  const [title, build, sky, lo, hi] = catalog[id],
    scene = new T.Scene(),
    k = kit(scene),
    { pose, limb, part } = k;
  const deep = id === 19,
    night = deep || id === 24;
  scene.background = new T.Color(sky);
  scene.fog = new T.FogExp2(
    sky,
    id === 18
      ? 0.0032
      : id === 16
        ? 0.0114
        : deep
          ? 0.019
          : night
            ? 0.012
            : 0.0083,
  );
  const sun = new T.DirectionalLight(
    night ? 0x8efaff : 0xffe4bc,
    deep ? 0.32 : night ? 1.25 : 2.16,
  );
  sun.position.set(-42, 69, 28);
  scene.add(sun, new T.HemisphereLight(0xdceeff, lo, deep ? 0.42 : 1.52));
  const L = id === 16 ? 2200 : 1080,
    river = id === 16 ? delta(L) : null,
    lanes = [-2, -1, 0, 1, 2],
    seed = random() * PI * 2;
  const center =
      river?.center ??
      ((s) =>
        id === 18
          ? 2.7 * sin(s * 0.025) * sm(s, 0, 100) * (1 - sm(s, 970, 1080))
          : id === 25
            ? 0
            : (id === 27 ? 31 : 17) * sin(s * 0.018 + seed) +
              8 * sin(s * 0.036)),
    spread = (s) => (id === 18 ? 1 : sm(s, -36, 62)) * (1 - sm(s, L - 85, L)),
    path =
      river?.path ??
      ((lane, s) =>
        center(s) +
        lane *
          spread(s) *
          (id === 18
            ? 7.65
            : id === 25
              ? 16
              : 20 +
                3 * sin(0.028 * s + seed) +
                3 * cos(0.012 * s + lane * 0.4)));
  const stations =
    river?.stations ?? Array.from({ length: 12 }, (_, i) => 58 + i * 87);
  const cars = lanes.map((lane, i) => {
    const mesh = vehicle();
    scene.add(mesh);
    return { mesh, p: mesh.position, i, lane };
  });
  const box = (...a) => part("box", ...a),
    ball = (...a) => part("ball", ...a),
    glow = (...a) => part("glow", ...a),
    rock = (...a) => part("stone", ...a);
  let t = 0,
    index = 0,
    wait = 0;
  const events = {},
    subjects = [];
  function event(name) {
    events[name] = (events[name] || 0) + 1;
  }
  function nearest(p, r = Infinity) {
    let winner;
    for (const c of cars)
      if (!c.home) {
        const d = p.distanceTo(c.p);
        if (d < r) {
          r = d;
          winner = c;
        }
      }
    return winner;
  }
  function hit(c, duration, label) {
    if (!c || c.safe > 0 || c.home) return false;
    c.safe = duration + 2.2;
    c.stun = duration;
    event(label);
    return true;
  }
  const watch = (p, d = 16) =>
    subjects.push({ p, d, inward: p.x > center(-p.z) ? -1 : 1 });
  function ribbon(lane, from, to, elevation, width, color, rails = false) {
    for (let s = from; s < to; s += 4) {
      const end = Math.min(s + 4, to),
        a = new V(path(lane, s), elevation(s), -s),
        b = new V(path(lane, end), elevation(end), -end),
        len = a.distanceTo(b);
      pose(
        a.clone().lerp(b, 0.5),
        Math.atan2(a.x - b.x, end - s),
        1,
        Math.asin((b.y - a.y) / len),
      );
      box(color, 0, -0.39, 0, width, 0.78, len + 0.42);
      if (rails)
        for (let d of [-1, 1]) {
          box(lo, d * (width / 2 - 0.15), 0.57, 0, 0.18, 1.55, 0.19);
          box(hi, d * (width / 2 - 0.15), 1.2, 0, 0.21, 0.19, len + 0.32);
        }
      pose();
    }
  }
  const env = {
    id,
    scene,
    L,
    lanes,
    path,
    center,
    stations,
    cars,
    box,
    ball,
    glow,
    rock,
    pose,
    part,
    limb,
    hit,
    event,
    nearest,
    watch,
    ribbon,
  };
  const world = build(env);
  const terrain = world.terrain || (() => 0),
    height = world.height || ((x, s) => terrain(x, s));
  // Terrain and water use positive distance inland, negative world Z.
  const geo = new T.PlaneGeometry(
      390,
      L + 180,
      river ? 300 : 158,
      river ? 1800 : 540,
    )
      .rotateX(-PI / 2)
      .translate(0, 0, -L / 2),
    p = geo.attributes.position,
    colors = [];
  const dark = new T.Color(lo),
    bright = new T.Color(hi);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      s = -p.getZ(i),
      y = terrain(x, s);
    p.setY(i, y);
    const a =
      0.47 +
      0.29 * sin(0.073 * x + 0.021 * s) +
      0.17 * cos(0.18 * x - 0.09 * s);
    colors.push(
      ...dark
        .clone()
        .lerp(bright, a)
        .multiplyScalar(0.89 + random() * 0.22)
        .toArray(),
    );
  }
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const groundMaterial = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.87,
  });
  if (world.ground) {
    groundMaterial.vertexColors = false;
    groundMaterial.map = groundMaterial.bumpMap = world.ground;
    groundMaterial.bumpScale = 0.29;
  }
  finishGround(groundMaterial, id);
  scene.add(new T.Mesh(geo, groundMaterial));
  scatter(env, terrain);
  if (id !== 18) chunks(scene);
  const exit = new T.Mesh(
    new T.TorusGeometry(10, 0.32, 8, 64),
    new T.MeshBasicMaterial({ color: 0xffd76b }),
  );
  exit.position.set(center(L), height(center(L), L, 0) + 4, -L);
  scene.add(exit);
  function reset() {
    index = wait = t = 0;
    for (const key in events) delete events[key];
    world.reset?.();
    for (const c of cars) {
      Object.assign(c, {
        home: false,
        s: -c.i * 4,
        lane: c.i - 2,
        old: c.i - 2,
        turn: -100,
        fork: 0,
        next: river
          ? river.junctions[0]
          : id === 28
            ? 163
            : id === 25
              ? 152
              : 105,
        v: 0,
        safe: 0,
        stun: 0,
        shift: 0,
        lift: 0,
        bank: 0,
      });
      c.mesh.visible = true;
      c.p.set(
        path(c.lane, c.s),
        height(path(c.lane, c.s), c.s, c.lane) + 1.25,
        -c.s,
      );
      c.mesh.rotation.set(0, 0, 0);
    }
    update(0);
  }
  function update(dt) {
    t += dt;
    k.begin();
    for (const c of cars) {
      c.stun = Math.max(0, c.stun - dt);
      c.safe = Math.max(0, c.safe - dt);
      c.drag = 1;
      c.push = c.rise = c.tilt = 0;
    }
    const state = world.tick(t, dt);
    world.placeExit?.(exit);
    pose();
    let home = 0;
    for (const c of cars) {
      if (c.home) {
        if (world.placeExit) c.p.copy(exit.position);
        home++;
        continue;
      }
      if (c.s >= c.next && c.next < L - 100) {
        c.old = c.lane;
        c.turn = c.next;
        if (river) c.next = river.junctions[++c.fork] ?? Infinity;
        else c.next += id === 28 || id === 25 ? 180 : 174;
        let best = Infinity;
        for (const l of lanes) {
          if (Math.abs(l - c.old) > 1) continue;
          const cost =
            (world.risk?.(l, c.s + 40, t) || 0) +
            random() +
            0.32 *
              cars.filter(
                (b) => b !== c && b.lane === l && Math.abs(c.s - b.s) < 34,
              ).length;
          if (cost < best) {
            best = cost;
            c.lane = l;
          }
        }
      }
      world.drive?.(c, t, dt);
      const transition = id === 28 ? 32 : 48;
      const line = (s) =>
        T.MathUtils.lerp(
          path(c.old, s),
          path(c.lane, s),
          sm(s, c.turn, c.turn + transition),
        );
      const slope = line(c.s + 1) - line(c.s);
      c.v = T.MathUtils.damp(
        c.v,
        c.stun ? 0 : (16 + c.i * 0.61) * c.drag,
        c.stun ? 16 : 4,
        dt,
      );
      c.s = Math.min(L, c.s + (dt * c.v) / Math.hypot(1, slope));
      c.shift = T.MathUtils.damp(c.shift, c.push, 4, dt);
      c.lift = T.MathUtils.damp(c.lift, c.rise, 9, dt);
      c.bank = T.MathUtils.damp(c.bank, c.tilt, 7, dt);
      const surface = (x, s) =>
        T.MathUtils.lerp(
          height(x, s, c.old),
          height(x, s, c.lane),
          sm(s, c.turn, c.turn + transition),
        );
      const x = line(c.s) + c.shift * (1 - sm(c.s, L - 40, L)),
        h = surface(x, c.s);
      c.p.set(x, h + 1.25 + c.lift + 0.06 * sin(t * 6 + c.i), -c.s);
      c.mesh.rotation.set(
        T.MathUtils.clamp(
          Math.atan(surface(x + slope, c.s + 1) - h),
          -0.42,
          0.42,
        ),
        -Math.atan(slope),
        c.bank,
        "YXZ",
      );
      rotateFans(c.mesh, dt, 1400);
      if (world.onDeck) world.onDeck(c, slope);
      else ball(0x21292b, x, h + 0.09, -c.s, 3.1, 0.08, 4);
      if (c.s === L) {
        c.home = true;
        c.mesh.visible = false;
      }
    }
    k.end();
    if (home === 5 && (wait += dt) > 4) reset();
    return `${id} / ${title.toUpperCase()} · ${state} · ${home}/5 HOME`;
  }
  function view(camera, mode) {
    const c = cars.find((c) => !c.home) || cars[0];
    if (mode === "bull" && subjects.length) {
      const { p, d, inward } = subjects[index % subjects.length];
      if (id === 18 && world.focus(camera, index)) return;
      camera.position
        .copy(p)
        .add(
          new V(
            d * 0.79 * inward,
            d * (id === 17 ? 0.88 : 0.48),
            d * (id === 20 ? 0.62 : 1),
          ),
        );
      camera.lookAt(
        p.x,
        p.y + (id === 17 ? 19 : id === 20 ? 4 : id === 26 ? 2 : 0),
        p.z,
      );
      return;
    }
    const dir = new V(0, 0, 1).applyAxisAngle(
      new V(0, 1, 0),
      c.mesh.rotation.y,
    );
    camera.position.copy(c.p).addScaledVector(dir, world.close ? 6 : 10);
    camera.position.y += world.close ? 2.7 : 4.4;
    camera.lookAt(c.p.clone().addScaledVector(dir, -6));
  }
  reset();
  return {
    scene,
    cars,
    events,
    length: L,
    reset,
    update,
    view,
    cycle() {
      index++;
    },
    dispose() {
      scene.traverse((o) => {
        o.dispose?.();
        o.geometry?.dispose();
        o.material?.dispose();
      });
    },
  };
}
