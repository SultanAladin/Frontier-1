import { rotateFans } from "./vehicle.js";
import { route } from "./tunnel.js";
import * as T from "three";
const V = T.Vector3,
  scene = new T.Scene(),
  camera = new T.PerspectiveCamera(60, 1, 0.15, 650),
  r = new T.WebGLRenderer({ antialias: true }),
  { sin, cos, PI } = Math;
document.body.append(r.domElement);
import { Sky } from "three/addons/objects/Sky.js";
const sky = new Sky(),
  atmos = sky.material.uniforms;
sky.scale.setScalar(340);
scene.add(sky);
atmos.sunPosition.value.set(0.46, 0.23, -1);
atmos.turbidity.value = 6;
atmos.rayleigh.value = 2.4;
atmos.cloudScale.value = 0.00075;
atmos.cloudCoverage.value = 0.49;
scene.fog = new T.FogExp2(0xffbd79, 0.009);
onresize = () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  r.setSize(innerWidth, innerHeight);
  r.setPixelRatio(Math.min(devicePixelRatio, 1.5));
};
onresize();
scene.add(new T.HemisphereLight(0xffe5ce, 0xad6440, 1.65));
let sun = new T.DirectionalLight(0xffda99, 3);
sun.position.copy(atmos.sunPosition.value);
scene.add(sun);
function mesh(g, c, parent = scene, x = 0, y = 0, z = 0) {
  let m = new T.Mesh(
    g,
    c.isMaterial
      ? c
      : new T.MeshStandardMaterial({ color: c, flatShading: true }),
  );
  parent.add(m);
  m.position.set(x, y, z);
  return m;
}
const dark = 0x241f20,
  steel = 0x57473f,
  fire = new T.MeshBasicMaterial({ color: 0xff5806 }),
  gold = new T.MeshBasicMaterial({ color: 0xffed82 }),
  box = new T.BoxGeometry(),
  rock = new T.DodecahedronGeometry(1);
function part(p, c, x, y, z, w, h, d, g = box) {
  let m = mesh(g, c, p, x, y, z);
  m.scale.set(w, h, d);
  return m;
}
const height = (x, z) =>
  0.45 * sin(x * 0.14 + sin(z * 0.13) * 2) + 0.32 * sin(0.25 * z + 0.12 * x);
let sand = new T.PlaneGeometry(500, 500, 500, 500);
sand.rotateX(-PI / 2);
let pos = sand.attributes.position;
for (let i = 0; i < pos.count; i++) {
  let x = pos.getX(i),
    z = pos.getZ(i);
  pos.setY(
    i,
    height(x, z) +
      Math.max(0, Math.hypot(x, z) - 99) *
        0.08 *
        (1 + sin(x * 0.08 + z * 0.05)),
  );
}
sand.computeVertexNormals();
let mat = new T.MeshStandardMaterial({ color: 0xd68c52 });
mat.onBeforeCompile = (s) => {
  s.vertexShader =
    "varying vec3 vP;\n" +
    s.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvP=position;",
    );
  s.fragmentShader =
    "varying vec3 vP;\n" +
    s.fragmentShader.replace(
      "#include <color_fragment>",
      "#include <color_fragment>\ndiffuseColor.rgb*=.94+.045*sin(vP.z*11.+vP.x*3.+sin(vP.x*1.3+vP.z)*2.)+.1*fract(sin(dot(floor(vP.xz*35.),vec2(12.9,78.2)))*43758.);",
    );
};
mesh(sand, mat);
for (let i = 0; i < 200; i++) {
  let a = i * 2.4,
    d = 128 + Math.random() * 65;
  part(
    scene,
    0x864933,
    d * cos(a),
    0,
    d * sin(a),
    7 + Math.random() * 15,
    4 + Math.random() ** 3 * 37,
    12,
    rock,
  );
}
let rim = mesh(new T.RingGeometry(92, 92.5, 180), fire);
rim.rotation.x = -PI / 2;
rim.position.y = 0.83;
import { vehicle } from "./vehicle.js";
const ship = vehicle();
scene.add(ship);
function shadow(size) {
  let m = mesh(
    new T.CircleGeometry(size, 24),
    new T.MeshBasicMaterial({
      color: 0x381506,
      transparent: true,
      opacity: 0.42,
    }),
  );
  m.rotation.x = -PI / 2;
  return m;
}
let shade = shadow(1.8);
const pack = [],
  N = 90,
  up = new V(0, 1, 0),
  axis = new V(0, 0, 1);
const lens = new T.MeshBasicMaterial({ color: 0xfffadc }),
  glass = new T.SphereGeometry(1, 16, 10);
const halo = document.createElement("canvas");
halo.width = halo.height = 64;
const ctx = halo.getContext("2d"),
  gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
gradient.addColorStop(0, "#fff");
gradient.addColorStop(0.26, "#ffbd49aa");
gradient.addColorStop(1, "#ff710000");
ctx.fillStyle = gradient;
ctx.fillRect(0, 0, 64, 64);
const flare = new T.SpriteMaterial({
  map: new T.CanvasTexture(halo),
  blending: T.AdditiveBlending,
  depthWrite: false,
});
import { mouth } from "./mouth.js";
function hunter(id) {
  let head = new T.Group();
  scene.add(head);
  const count = [4, 3, 6, 5, 1][id];
  const lamp = Array.from({ length: count }, (_, i) => {
    const angle = (2 * PI * i) / count,
      x = sin(angle),
      y = cos(angle);
    const pod = new T.Group();
    head.add(pod);
    pod.scale.setScalar(0.62);
    if (count === 1) {
      pod.position.set(0, 0, 0.65);
      pod.scale.setScalar(0.52);
    } else {
      pod.position.set(x * 3.72, y * 3.72, 1.38);
      part(
        head,
        steel,
        x * 2.99,
        y * 2.99,
        0.48,
        1.12,
        1.12,
        1.42,
        rock,
      ).rotation.z = -angle;
    }
    part(pod, dark, 0, 0, 0, 0.94, 0.86, 1.26, rock);
    mesh(new T.TorusGeometry(0.61, 0.145, 8, 16), steel, pod, 0, 0, 0.86);
    mesh(new T.TorusGeometry(0.49, 0.062, 6, 24), fire, pod, 0, 0, 1);
    part(pod, lens, 0, 0, 1, 0.44, 0.44, 0.21, glass);
    const glow = new T.Sprite(flare);
    pod.add(glow);
    glow.position.z = 1.26;
    const beam = new T.SpotLight(0xffdf95, 0, 39, 0.31, 0.72);
    pod.add(beam, beam.target);
    beam.position.z = 1.22;
    beam.target.position.z = 12;
    return { pod, beam, glow };
  });
  part(head, dark, 0, 0, -1, 3, 3, 1.25, rock);
  const jaws = mouth(head);
  let rings = new T.InstancedMesh(
      new T.CylinderGeometry(1, 0.89, 1, 12),
      new T.MeshStandardMaterial({ color: steel, flatShading: true }),
      N,
    ),
    spikes = new T.InstancedMesh(
      new T.ConeGeometry(0.5, 2, 5),
      rings.material,
      N * 4,
    );
  scene.add(rings, spikes);
  let path = Array.from({ length: N + 1 }, (_, i) => new V());
  pack.push({
    id,
    jaws,
    lamp,
    head,
    path,
    rings,
    spikes,
    dir: new V(0, 0, 1),
    dust: shadow(4),
  });
}
for (let i = 0; i < 5; i++) hunter(i);
const dummy = new T.Object3D();
function renderBody({ id, jaws, lamp, bite, path, head, rings, spikes, dust }) {
  const visible = id < 3 || inspect;
  head.visible = rings.visible = spikes.visible = dust.visible = visible;
  if (!visible) return;

  jaws(
    clock + id,
    bite,
    1 -
      T.MathUtils.smoothstep(
        inspect ? race.distance(path[0]) : path[0].distanceTo(player),
        5,
        19,
      ),
  );
  head.position.copy(path[0]);
  head.lookAt(path[0].clone().multiplyScalar(2).sub(path[1]));
  const target = inspect ? race.nearest(path[0]) : player;
  const local = target && head.worldToLocal(target.clone());
  const lock =
    local && local.z > 2
      ? 1 - T.MathUtils.smoothstep(local.length(), 14, 37)
      : 0;
  for (const { pod, beam, glow } of lamp) {
    const scan = new V(
      8 * sin(clock * 1.3 + id) + pod.position.x * 0.5,
      -3 + 2 * sin(clock * 2 + id) + pod.position.y * 0.5,
      20,
    );
    if (lock) scan.lerp(local, lock);
    scan.sub(pod.position);
    pod.rotation.order = "YXZ";
    pod.rotation.y = T.MathUtils.clamp(Math.atan2(scan.x, scan.z), -0.55, 0.55);
    pod.rotation.x = T.MathUtils.clamp(
      -Math.atan2(scan.y, Math.hypot(scan.x, scan.z)),
      -0.4,
      0.75,
    );
    const power = 1 + lock * 0.85 + (bite > 0 ? 0.55 : 0);
    beam.intensity =
      (2900 / lamp.length) * power * T.MathUtils.smoothstep(path[0].y, -3, 0);
    glow.scale.setScalar(2.5 * power);
  }
  let side = new V(1, 0, 0),
    low = 100;
  for (let i = 0; i < N; i++) {
    let p = path[i],
      v = p.clone().sub(path[i + 1]),
      d = v.length(),
      w = 2.74 * (1 - 0.83 * (i / N) ** 3);
    v.normalize();
    side.addScaledVector(v, -side.dot(v)).normalize();
    let cross = new V().crossVectors(v, side);
    dummy.position.lerpVectors(p, path[i + 1], 0.5);
    dummy.quaternion.setFromUnitVectors(up, v);
    dummy.scale.set(w, d + 1.35, w);
    dummy.updateMatrix();
    rings.setMatrixAt(i, dummy.matrix);
    for (let j = 0; j < 4; j++) {
      let a = (j * PI) / 2 + 0.4,
        n = side.clone().multiplyScalar(cos(a)).addScaledVector(cross, sin(a));
      dummy.position.copy(p).addScaledVector(n, w);
      dummy.quaternion.setFromUnitVectors(
        up,
        n.addScaledVector(v, -1.3).normalize(),
      );
      dummy.scale.setScalar(w * 0.44);
      dummy.updateMatrix();
      spikes.setMatrixAt(i * 4 + j, dummy.matrix);
    }
    if (Math.abs(p.y) < low) {
      low = Math.abs(p.y);
      dust.position.set(p.x, height(p.x, p.z) + 0.12, p.z);
    }
  }
  if (low > 4) dust.position.y = -30;
  rings.instanceMatrix.needsUpdate = spikes.instanceMatrix.needsUpdate = true;
  rings.frustumCulled = spikes.frustumCulled = false;
}
let playing = false,
  paused = false,
  intro = true,
  t = 0,
  hp = 3,
  immune = 0,
  boost = 1,
  vel = new V(),
  keys = {},
  clock = 0;
const ui = (id) => document.getElementById(id),
  player = ship.position;
function pose() {
  for (let { path, id } of pack)
    path.forEach((p, i) => {
      let a = i * 0.048,
        b = clock * 0.4;
      if (!id)
        p.set(
          10 + 18 * sin(a) + sin(b),
          9 + 10 * sin(a * 1.72 + b * 0.15),
          -19 - i * 0.59,
        );
      else
        p.set(
          (id === 1 ? -26 : 46) + 13 * sin(a * 1.6),
          4 + 12 * sin(a * 2 + b + id),
          -48 - i * 0.62 - id * 6,
        );
    });
}
function stop(text) {
  playing = false;
  document.body.className = "";
  ui("start").innerText = paused ? "RESUME　 →" : "RETRY　 →";
  ui("desc").innerText = text;
  ui("alert").innerText = "";
}
import { convoy } from "./convoy.js";
const race = convoy(scene, ship, height, pack, rock, fire);
let inspect = false,
  frozen = false,
  speed = 20;
camera.rotation.order = "YXZ";
ui("inspect").onclick = () => {
  ui("start").click();
  inspect = true;
  frozen = false;
  race.group.visible = true;
  rim.visible = shade.visible = false;
  race.reset();
  camera.position.copy(race.at(-0.55, 29)).setY(23);
  camera.lookAt(race.at(-0.4));
  document.body.className = "play inspect";
};
import { reef, sonar } from "./reef.js";
import { stampede } from "./stampede.js";
import { extinction } from "./extinction.js";
import { siege } from "./siege.js";
import { eyrie } from "./eyrie.js";
let peaks;
ui("eagles").onclick = () => {
  peaks ??= eyrie();
  peaks.reset();
  enter(peaks);
};
import { crossing } from "./crossings.js";
const additions = [];
["steel", "storm", "sugar"].forEach(
  (id, i) =>
    (ui(id).onclick = () => {
      let level = (additions[i] ??= crossing(i));
      level.reset();
      level.audio?.(true);
      enter(level);
    }),
);
import { dday } from "./dday.js";
import { expedition } from "./expedition.js";
import { catalog, journey } from "./frontiers/journey.js";
for (const [number, [title]] of Object.entries(catalog)) {
  const button = document.createElement("button");
  button.id = "world" + number;
  button.textContent = title.toUpperCase() + " →";
  button.style.background = ["#b1dbc8", "#ffd08c", "#9ecbda"][
    Number(number) % 3
  ];
  ui("newWorlds").append(button);
  button.onclick = () => enter(journey(Number(number)));
}
const worlds = new Map();
for (const id of [14, 15, 21, 22])
  ui("world" + id).onclick = () => {
    if (!worlds.has(id)) worlds.set(id, expedition(id));
    else worlds.get(id).reset();
    enter(worlds.get(id));
  };
let landing;
ui("dday").onclick = () => {
  landing ??= dday();
  landing.reset();
  enter(landing);
};
let city;
ui("city").onclick = () => {
  city ??= siege();
  city.restart();
  enter(city);
};
let canyon,
  impact,
  pass,
  plains = false,
  tracking = "";
ui("herd").onclick = () => {
  canyon ??= stampede();
  canyon.restart();
  enter(canyon);
};
ui("fall").onclick = () => {
  impact ??= extinction();
  enter(impact);
};
function enter(level) {
  pass = level;
  plains = inspect = playing = true;
  intro = paused = frozen = false;
  keys = {};
  follow = -1;
  tracking = "";
  pass.view(camera, additions.includes(pass) ? "intro" : "car");
  document.body.className = "play inspect diving";
  ui("marine").hidden = ui("sonar").hidden = true;
  ui("threat").innerText = "";
}
let dive = null,
  underwater = false;
ui("dive").onclick = () => {
  tracking = "";
  ui("marine").hidden = ui("sonar").hidden = false;
  dive ??= reef();
  underwater = inspect = playing = true;
  intro = paused = frozen = false;
  follow = -1;
  dive.reset(camera);
  document.body.className = "play inspect diving";
  keys = {};
};
oncontextmenu = (e) => {
  if (inspect) e.preventDefault();
};
onmousemove = (e) => {
  if (!inspect || !(e.buttons & 2)) return;
  tracking = "";
  if (underwater) dive.predators.resume();
  camera.rotation.y -= e.movementX * 0.003;
  camera.rotation.x = T.MathUtils.clamp(
    camera.rotation.x - e.movementY * 0.003,
    -1.56,
    1.56,
  );
};
onwheel = (e) => {
  if (inspect)
    speed = T.MathUtils.clamp(speed * Math.exp(-e.deltaY * 0.002), 1, 150);
};
function fly(dt) {
  const axis = (a, b) => Number(!!keys["Key" + a]) - Number(!!keys["Key" + b]);
  const move = new V(axis("D", "A"), 0, axis("S", "W")).applyQuaternion(
    camera.quaternion,
  );
  move.y += axis("E", "Q");
  camera.position.addScaledVector(
    move.normalize(),
    dt * speed * (keys.ShiftLeft || keys.ShiftRight ? 4 : 1),
  );
}
ui("start").onclick = () => {
  if (!paused && remote) switchWorld(false);
  inspect = false;
  frozen = false;
  camera.rotation.y = 0;
  if (!paused) {
    t = immune = 0;
    hp = 3;
    boost = 1;
    player.set(0, 1, 0);
    vel.setScalar(0);
    pose();
    for (let h of pack)
      ((h.lock = null), h.dir.copy(h.path[0]).sub(h.path[1]).normalize());
  }
  intro = paused = false;
  playing = true;
  document.body.className = "play";
};
onkeydown = (e) => {
  if (e.repeat) return;
  keys[e.code] = true;
  if (plains || underwater) {
    if (plains && e.code === "KeyF" && tracking === "bull") pass.cycle?.();
    if (/^Key[WASDQEFBVR]$/.test(e.code)) tracking = "";
    if (e.code === "KeyV") tracking = "car";
    if (plains) {
      const settings = pass.level?.wash?.settings;
      if (settings) {
        const step = { BracketLeft: -1, BracketRight: 1, Minus: -1, Equal: 1 }[
          e.code
        ];
        if (step) {
          let key = e.code.startsWith("Bracket") ? "response" : "waves";
          settings[key] = T.MathUtils.clamp(
            settings[key] + step * 0.25,
            key === "waves" ? 0 : 0.25,
            2,
          );
        }
      }
      if (e.code === "KeyF") tracking = "bull";
      if (e.code === "Space") frozen = !frozen;
      if (e.code !== "Escape") return;
      pass.audio?.(false);
      pass.dispose?.();
      plains = false;
    }
  }
  if (underwater) {
    if (e.code === "Space") frozen = !frozen;
    if (e.code === "KeyF") {
      dive.predators.focus();
      frozen = false;
    }
    if (e.code === "KeyV") dive.predators.resume();
    if (["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE"].includes(e.code))
      dive.predators.resume();
    if (e.code === "KeyR") dive.reset(camera);
    if (e.code === "KeyB") {
      dive.garden(camera);
      frozen = false;
    }
    if (e.code === "KeyM") ui("sonar").hidden = !ui("sonar").hidden;
    if (e.code !== "Escape") return;
    underwater = false;
  }
  if (inspect && e.code === "KeyU") {
    ui("dive").click();
    return;
  }
  if (inspect && e.code === "KeyG") {
    follow = -1;
    if (!remote) switchWorld(true);
    nest.wallView(camera);
    return;
  }
  if (inspect && e.code === "KeyV") {
    follow = (follow + 1) % 3;
    return;
  }
  if (e.code !== "Space") follow = -1;
  if (inspect && /^Digit[123]$/.test(e.code)) {
    camera.position.set((Number(e.key) - 2) * 18, 5, -15);
    camera.rotation.set(0, 0, 0);
    return;
  }
  if (inspect && e.code === "KeyT") visitNest();
  if (remote && inspect && ["KeyF", "KeyM", "KeyC"].includes(e.code)) return;
  if (inspect && !e.repeat) {
    if (e.code === "KeyR") ui("inspect").click();
    if (e.code === "KeyM") {
      const h =
        pack
          .filter((h) => h.path[0].y > 0)
          .sort(
            (a, b) =>
              camera.position.distanceTo(a.path[0]) -
              camera.position.distanceTo(b.path[0]),
          )[0] || pack[0];
      frozen = true;
      camera.position.copy(h.head.localToWorld(new V(2, 1, 13)));
      camera.lookAt(h.head.localToWorld(new V(0, 0, 3)));
    }
    if (e.code === "KeyC") {
      const a = race.group.userData.caveAngle;
      const center = new V(111 * sin(a), 5, 111 * cos(a));
      camera.position.copy(center).add(new V(-29 * cos(a), 0, 29 * sin(a)));
      camera.lookAt(center);
      race.group.userData.caveAngle += PI / 2;
    }
    if (e.code === "KeyF") {
      const target = pack
        .filter((h) => h.path[0].y > -3)
        .concat(pack[0])
        .map((h) => h.path[0])
        .sort(
          (a, b) =>
            camera.position.distanceTo(a) - camera.position.distanceTo(b),
        )[0];
      camera.position.copy(target).add(new V(0, 6, 16));
      camera.lookAt(target);
    }
    if (e.code === "Space") frozen = !frozen;
    if (e.code === "Escape") {
      switchWorld(false);
      inspect = false;
      playing = false;
      race.group.visible = false;
      rim.visible = shade.visible = true;
      intro = true;
      camera.rotation.y = 0;
      player.set(0, 1, 0);
      document.body.className = "";
      ui("start").innerText = "PLAY";
      ui("desc").innerText = "Explore the arena or survive 90 seconds.";
      return;
    }
  }
  if (e.code === "Escape" && !e.repeat) {
    if (playing) {
      paused = true;
      stop("Paused");
    } else if (paused) ui("start").click();
  }
};
onkeyup = (e) => (keys[e.code] = false);
onblur = () => {
  keys = {};
  if (inspect) return;
  if (playing) {
    paused = true;
    stop("Paused");
  }
};
function tick(dt) {
  if (!remote) t += dt;
  immune -= dt;
  let fast = !inspect && (keys.ShiftLeft || keys.ShiftRight) && boost > 0;
  boost = Math.max(0, Math.min(1, boost + dt * (fast ? -0.55 : 0.18)));
  let input = new V(
    +!!keys.KeyD - !!keys.KeyA,
    0,
    +!!keys.KeyS - !!keys.KeyW,
  ).normalize();
  if (!inspect && remote) input.negate();
  if (inspect) input.setScalar(0);
  const { hit, stuck } = nest.update(dt, player, inspect || !remote, fast);
  if (remote) {
    if (inspect) return;
    if (stuck) {
      input.setScalar(0);
      vel.multiplyScalar(0.78);
    }
    if (hit && immune <= 0) {
      hp--;
      immune = 2;
    }
    ui("alert").innerText =
      immune > 1.6
        ? "FANG STRIKE"
        : stuck
          ? "WEBBED · HOLD SHIFT TO BREAK FREE"
          : "";
    ui("hud").innerText =
      `TARANTULA LAIR   ${"◆".repeat(hp)}   BOOST ${Math.round(boost * 100)}%`;
    if (hp <= 0) {
      stop("Lost in the silk.");
      return;
    }
  }
  vel.lerp(input.multiplyScalar(fast ? 29 : 15), dt * 7);
  const before = player.clone();
  player.addScaledVector(vel, dt);
  player.y = 0;
  player.clampLength(0, remote ? 130 : 92);
  player.y = (remote ? 0 : height(player.x, player.z)) + 1.2;
  if (!inspect) travel(before, player);
  if (remote) return;
  ship.rotation.z = -vel.x * 0.012;
  ship.rotation.y = -vel.x * 0.032;
  if (inspect) race.update(dt);
  let warning = "";
  for (let h of pack) {
    if (h.id === 4 || (!inspect && h.id >= 3)) continue;
    let { id, path, dir } = h,
      p = path[0],
      phase = (t + id * 5) % 15,
      angle = t * 0.52 + (id * 2 * PI) / 3,
      goal = player.clone().addScaledVector(vel, 0.78),
      speed = 14;
    if (inspect) ({ goal, speed } = race.hunt(h, t));
    else if (phase < 3) {
      goal.y = 14;
      goal.x += cos(angle) * 9;
      goal.z += sin(angle) * 9;
      if (p.distanceTo(player) < 45) warning = "▲　 BREACH";
    } else if (phase < 6) {
      if (!h.lock) h.lock = goal.clone();
      goal = h.lock;
      speed = 26;
      if (p.distanceTo(player) < 35) warning = "▲　 EVADE";
    } else {
      h.lock = null;
      let radius = phase < 9 ? 26 : Math.max(8, 24 - (phase - 9) * 3);
      goal.x += cos(angle) * radius;
      goal.z += sin(angle) * radius;
      goal.y = phase < 9 ? -10 : 2 + sin(angle * 3) * 2;
    }
    let aim = goal.clone().sub(p).normalize(),
      ahead = p.clone().addScaledVector(dir, 9);
    if (inspect) race.avoid(aim, ahead);
    if (Math.hypot(ahead.x, ahead.z) > 90)
      aim.add(new V(-ahead.x, 0, -ahead.z).normalize().multiplyScalar(3));
    for (let other of pack.slice(0, inspect ? 5 : 3))
      for (let j = other === h ? 18 : 0; j < N; j += 3) {
        let away = ahead.clone().sub(other.path[j]),
          d = away.length();
        if (d < 10) aim.addScaledVector(away.normalize(), (10 - d) * 0.15);
      }
    let q = new T.Quaternion().setFromUnitVectors(axis, dir),
      target = new T.Quaternion().setFromUnitVectors(axis, aim.normalize());
    q.rotateTowards(target, dt * 2.45);
    dir.copy(axis).applyQuaternion(q);
    let next = p.clone().addScaledVector(dir, speed * dt);
    for (let other of pack.slice(0, inspect ? 5 : 3))
      if (other !== h)
        for (let point of other.path) {
          let delta = next.clone().sub(point);
          if (delta.length() < 6.4)
            next.copy(point).addScaledVector(delta.normalize(), 6.4);
        }
    let dist = Math.hypot(next.x, next.z);
    if (dist > 100) {
      next.x *= 100 / dist;
      next.z *= 100 / dist;
    }
    p.copy(next);
    for (let i = 1; i <= N; i++) {
      let point = path[i],
        prev = path[i - 1];
      point.sub(prev).normalize().multiplyScalar(0.94).add(prev);
    }
    if (
      !inspect &&
      immune <= 0 &&
      path.some(
        (point, i) =>
          point.distanceTo(player) < (i ? 3.45 - 1.9 * (i / N) ** 3 : 4.6),
      )
    ) {
      hp--;
      immune = 2;
      vel.addScaledVector(dir, 14);
    }
  }
  if (inspect) return;
  ui("alert").innerText = immune > 1.55 ? "HULL HIT" : warning;
  ui("hud").innerHTML =
    `${Math.ceil(90 - t)}s　 <b>${"◆".repeat(hp)}</b>${"◇".repeat(3 - hp)}　 <small>BOOST ${Math.round(boost * 100)}%</small>`;
  if (!hp || t >= 90)
    stop(
      hp
        ? "Sector cleared — 90 seconds survived."
        : `Hull breached — survived ${Math.floor(t)} seconds.`,
    );
}
const particles = new T.BufferGeometry(),
  arr = new Float32Array(1800);
particles.setAttribute("position", new T.BufferAttribute(arr, 3));
let dust = new T.Points(
  particles,
  new T.PointsMaterial({
    color: 0xffc47a,
    size: 0.22,
    transparent: true,
    opacity: 0.64,
  }),
);
scene.add(dust);
dust.frustumCulled = false;
import { portals } from "./portals.js";
const gates = portals(),
  plain = new T.Scene(),
  hemi = scene.children.find((o) => o.isHemisphereLight);
scene.add(gates.group);
import { lair } from "./lair.js";
import { runners } from "./runners.js";
const traffic = runners(scene, plain, ship, gates, height);
const nest = lair(plain, traffic);
let follow = -1;
plain.fog = new T.FogExp2(0x182637, 0.039);
let spiderIndex = 0;
function visitNest() {
  if (!remote) switchWorld(true);
  const spider = nest.spiders[spiderIndex % 3].root,
    a = (spiderIndex++ * 2 * PI) / 3;
  const i = (spiderIndex - 1) % 3;
  const station = traffic.lanes[i].station;
  camera.position.copy(route(i, station - 7, 5, 3));
  camera.lookAt(route(i, station + 4, 2));
}
ui("nest").onclick = () => {
  ui("inspect").click();
  spiderIndex = 0;
  visitNest();
};
const floor = mesh(
  new T.PlaneGeometry(3000, 3000),
  new T.MeshStandardMaterial({ color: 0x161e26, roughness: 0.36 }),
  plain,
);
floor.rotation.x = -PI / 2;
const rainData = Float32Array.from(
  { length: 5400 },
  () => Math.random() * 50 - 25,
);
const rain = new T.Points(
  new T.BufferGeometry(),
  new T.PointsMaterial({
    color: 0xd2eeff,
    size: 0.065,
    transparent: true,
    opacity: 0.55,
  }),
);
rain.geometry.setAttribute("position", new T.BufferAttribute(rainData, 3));
plain.add(rain);
let remote = false,
  weatherTime = 0;
function switchWorld(next) {
  remote = next;
  const active = next ? plain : scene;
  active.add(sky, sun, hemi, gates.group, ship);
  atmos.sunPosition.value.set(
    ...(next ? [-1, 0.39 + Math.random() * 0.45, 0.23] : [0.46, 0.23, -1]),
  );
  sun.position.copy(atmos.sunPosition.value);
  sun.color.set(next ? 0xbddaff : 0xffda99);
  sun.intensity = next ? 1.1 : 3;
  hemi.color.set(next ? 0xc5dcff : 0xffe5ce);
  hemi.groundColor.set(next ? 0x445470 : 0xad6440);
  atmos.cloudCoverage.value = next ? 0.86 : 0.49;
  atmos.cloudDensity.value = next ? 0.94 : 0.4;
  atmos.turbidity.value = next ? 10 : 6;
  atmos.rayleigh.value = next ? 1.1 : 2.4;
  ui("region").textContent = next
    ? "04   /   TARANTULA LAIR"
    : "03   /   DUST SEA";
}
function travel(from, to) {
  const i = gates.crossing(from, to);
  if (i < 0) return;
  switchWorld(!remote);
  keys = {};
  vel.setScalar(0);
  to.set((i - 1) * 18, inspect ? 5 : 1.2, -17);
  if (inspect) camera.rotation.set(0, remote ? PI : 0, 0);
  ui("flash").animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 550 });
  ui("alert").innerText = "";
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  const frameDelta = dt;
  last = now;
  if (plains) {
    if (!frozen) ui("depth").textContent = pass.update(dt);
    if (tracking) pass.view(camera, tracking);
    else fly(dt);
    r.render(pass.scene, camera);
    return;
  }
  if (underwater) {
    if (!tracking) fly(dt);
    ui("depth").textContent = dive.update(camera, tracking, frozen ? 0 : dt);
    ui("threat").innerText = dive.predators.inspecting
      ? "ARMORED GULLET  ·  F NEXT  /  WASD RESUME"
      : dive.warning;
    sonar(ui("sonar"), dive.reefs, camera, dive.predators.pack);
    dive.render(r, camera);
    return;
  }
  if (intro) {
    clock += dt;
    pose();
    player.y = 1.25 + 0.08 * sin(clock * 2);
  }
  gates.group.visible = playing;
  weatherTime += dt;
  gates.animate(weatherTime);
  if (inspect && follow < 0) {
    const from = camera.position.clone();
    fly(dt);
    travel(from, camera.position);
  }
  if (remote) {
    rain.position.copy(camera.position);
    for (let i = 1; i < rainData.length; i += 3) {
      rainData[i] -= dt * 20;
      if (rainData[i] < -25) rainData[i] += 50;
    }
    rain.geometry.attributes.position.needsUpdate = true;
  }
  if (playing && !frozen) {
    clock += dt;
    while (dt > 0 && playing) {
      tick(Math.min(dt, 0.016));
      dt -= 0.016;
    }
  }
  if (!frozen)
    rotateFans(ship, Math.min(0.05, frameDelta), 98 + vel.length() * 6);
  ship.visible = !inspect && (immune <= 0 || Math.floor(clock * 12) % 2 === 0);
  shade.position.set(player.x, height(player.x, player.z) + 0.1, player.z);
  for (let h of pack) renderBody(h);
  for (let i = 0; i < 600; i++) {
    let p = pack[i % (inspect ? 5 : 3)].dust.position,
      f = (i * 0.618 + clock * 0.52) % 1;
    arr.set(
      [
        p.x + cos(i * 41) * f * 8,
        p.y + f * (1 - f) * 24 * sin(i) ** 2,
        p.z + sin(i * 41) * f * 8,
      ],
      i * 3,
    );
  }
  particles.attributes.position.needsUpdate = true;
  if (!inspect)
    camera.position.set(
      player.x,
      intro ? 5.5 : 12,
      player.z + (intro ? 10 : 17),
    );
  if (!inspect) camera.rotation.x = intro ? -0.12 : -0.46;
  if (!inspect && remote) {
    camera.position.z = player.z - 17;
    camera.rotation.y = PI;
  } else if (!inspect) camera.rotation.y = 0;
  if (inspect && follow >= 0) {
    const car = traffic.lanes[follow],
      p = car.model.position;
    const inNest = car.state !== "approach";
    if (inNest !== remote) switchWorld(inNest);
    const spider = nest.spiders[follow].root.position;
    const focus = p.clone();
    if (inNest && car.state !== "incoming") {
      focus.lerp(spider, 0.32);
      focus.y += 1.1;
      const distance = car.state === "hoist" ? car.walk : 0;
      camera.position.copy(
        route(follow, car.station - 6 + distance * 13, 5.4 + distance * 2.7, 3),
      );
    } else if (inNest && car.progress > 0.45) {
      camera.position.copy(
        car.path.getPointAt(
          Math.max(0, car.progress - 7 / car.path.getLength()),
        ),
      );
      camera.position.y = 4.4;
      const blend = T.MathUtils.smootherstep(2.5 - car.eta, 0, 1.45);
      camera.position.lerp(route(follow, car.station - 6, 5.4, 3), blend);
      focus.lerp(spider, 0.32 * blend);
      focus.y += 1.1 * blend;
    } else {
      camera.position.copy(focus).add(new V(5, 5, inNest ? -8 : 9));
      if (inNest) camera.position.z = Math.max(-32, camera.position.z);
    }
    camera.lookAt(focus);
  }
  sky.position.copy(camera.position);
  atmos.time.value = weatherTime * (remote ? 6 : 1);
  r.render(remote ? plain : scene, camera);
}
requestAnimationFrame(frame);
