import { hunters } from "./hunters.js";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { stones } from "./badlands.js";
const V = T.Vector3,
  { sin, cos, PI, random } = Math,
  up = new V(0, 1, 0);
import { flora } from "./flora.js";
// Smooth channels share lagoons, but diverge around isolated patch reefs.
function channels() {
  const nodes = [],
    links = [],
    routes = [];
  function node(p) {
    const found = nodes.findIndex((q) => q.distanceTo(p) < 2.8);
    if (found >= 0) return found;
    links.push(new Set());
    nodes.push(p);
    return nodes.length - 1;
  }
  function run(points) {
    const curve = new T.CatmullRomCurve3(
      points.map(([x, z]) => new V(x * 1.3, 0, z * 1.3)),
    );
    let last;
    const route = [];
    for (const p of curve.getSpacedPoints(Math.ceil(curve.getLength() / 5))) {
      const i = node(p);
      route.push(i);
      if (last != null && last !== i) {
        links[last].add(i);
        links[i].add(last);
      }
      last = i;
    }
    routes.push(route);
  }
  const mid = [
    [-1, 60],
    [0, 45],
    [9, 29],
    [4, 16],
    [-13, 2],
    [-14, -18],
    [2, -33],
    [7, -47],
    [0, -60],
  ];
  run(mid);
  run([
    [0, 45],
    [-23, 34],
    [-42, 14],
    [-32, -4],
    [-14, -18],
  ]);
  run([
    [9, 29],
    [34, 39],
    [50, 23],
    [41, 5],
    [24, -13],
    [2, -33],
  ]);
  run([
    [4, 16],
    [25, 10],
    [35, -9],
    [48, -31],
    [32, -49],
    [7, -47],
  ]);
  run([
    [-42, 14],
    [-57, -7],
    [-44, -28],
    [-26, -44],
    [0, -60],
  ]);
  run([
    [-13, 2],
    [-27, 13],
    [-23, 34],
  ]);
  run([
    [-14, -18],
    [-34, -23],
    [-47, -15],
  ]);
  return { nodes, links, routes };
}
import {
  habitat,
  habitats,
  rockPools,
  floorHeight as bottom,
} from "./habitats.js";
import { waterLight } from "./waterLight.js";
function shoals(scene, links, nodes, homes) {
  const point = (i) => nodes[i].clone();
  const body = new T.SphereGeometry(1, 9, 6).scale(0.19, 0.31, 0.78);
  const tail = new T.ConeGeometry(0.39, 0.56, 4)
    .scale(0.24, 1, 1)
    .rotateX(PI / 2)
    .translate(0, 0, -0.83);
  const dorsal = new T.ConeGeometry(0.18, 0.36, 4)
    .scale(0.3, 1, 1.8)
    .translate(0, 0.31, -0.13);
  const mat = new T.MeshStandardMaterial({
    roughness: 0.46,
    metalness: 0.15,
    vertexColors: true,
  });
  const parts = [
    body,
    tail,
    dorsal,
    ...[-1, 1].map((side) =>
      new T.SphereGeometry(0.049, 7, 5).translate(side * 0.135, 0.061, 0.478),
    ),
  ];
  for (const [i, g] of parts.entries()) {
    const p = g.attributes.position,
      colors = [];
    for (let j = 0; j < p.count; j++) {
      const z = p.getZ(j),
        y = p.getY(j);
      const c =
        i > 2
          ? 0.009
          : i === 0
            ? (0.82 - y) *
              (0.98 -
                0.74 * Math.exp(-((Math.sin(10 * z + 0.96 * y) * 5) ** 2)))
            : 0.51;
      colors.push(c, c, c);
    }
    g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  }
  mat.onBeforeCompile = (s) => {
    s.uniforms.flow = flow;
    s.vertexShader =
      "uniform float flow;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n transformed.x+=sin(position.z*4.+flow*10.+instanceMatrix[3].x)*.26*pow(max(-position.z,0.),1.6);",
      );
  };
  const flow = { value: 0 },
    fish = new T.InstancedMesh(
      mergeGeometries(parts),
      mat,
      320 + homes.length * 2,
    );
  scene.add(fish);
  fish.frustumCulled = false;
  const schools = [0, 3, 5, 11, 18, 25, 31, 45, 51, 62].map((cell, k) => ({
    cell,
    prev: -1,
    members: Array.from({ length: 32 }, (_, i) => {
      const p = point(cell).add(
        new V(
          random() * 9 - 4,
          2 + random() * 6,
          random() * 8 - (k === 0 ? 9 : 4),
        ),
      );
      fish.setColorAt(
        k * 32 + i,
        new T.Color(
          [0xffc049, 0x92fff9, 0x518afb, 0xff7956][k % 4],
        ).multiplyScalar(0.72 + random() * 0.6),
      );
      return {
        p,
        v: new V(random(), 0, random() - 0.5),
        size: 0.36 + random() * 0.47,
      };
    }),
  }));
  const obj = new T.Object3D(),
    offset = new V();
  return (dt, t, eye, collide) => {
    flow.value = t;
    schools.forEach((school, k) => {
      const { members } = school,
        center = new V(),
        avg = new V();
      for (const f of members) {
        center.add(f.p);
        avg.add(f.v);
      }
      center.divideScalar(32);
      avg.divideScalar(32);
      if (center.distanceTo(point(school.cell).setY(center.y)) < 4) {
        const choices = [...links[school.cell]].filter(
          (j) => j !== school.prev,
        );
        let next =
          choices[Math.floor(random() * choices.length)] ?? school.prev;
        school.prev = school.cell;
        school.cell = next;
      }
      const goal = point(school.cell).setY(4.7 + 2 * sin(t * 0.47 + k));
      members.forEach(({ p, v, size }, j) => {
        const steer = goal
          .clone()
          .sub(p)
          .normalize()
          .multiplyScalar(3.4)
          .addScaledVector(avg, 1.2)
          .addScaledVector(v, -1.2)
          .addScaledVector(offset.subVectors(center, p), 0.54);
        for (const other of members) {
          if (other.p === p) continue;
          offset.subVectors(p, other.p);
          const d = offset.lengthSq();
          if (d < 4) steer.addScaledVector(offset, 2.8 / (d + 0.02));
        }
        offset.subVectors(p, eye);
        if (offset.lengthSq() < 26) steer.addScaledVector(offset, 3);
        steer.y += sin(j + t * 1.5) + 0.7 * (goal.y - p.y);
        v.addScaledVector(steer, dt).clampLength(0.7, 4.8);
        p.addScaledVector(v, dt);
        collide(p, v, 0.45);
        obj.position.copy(p);
        obj.lookAt(offset.copy(p).add(v));
        obj.scale.setScalar(size);
        obj.updateMatrix();
        fish.setMatrixAt(k * 32 + j, obj.matrix);
      });
    });
    // Small resident fish stay close to their shelter rather than following a school.
    let count = 320;
    for (const home of homes) {
      if ((eye.x - home.x) ** 2 + (eye.z - home.z) ** 2 > 32 ** 2) continue;
      for (let j = 0; j < 2; j++) {
        const a = t * (0.53 + 0.24 * j) + home.z + j * 2.6,
          rad = home.r + 0.68 + 0.35 * sin(a * 3);
        const p = new V(
          home.x + cos(a) * rad,
          home.top + 0.29 + 0.48 * sin(2 * a),
          home.z + sin(a) * rad,
        );
        const flee = offset.subVectors(p, eye),
          d = flee.length();
        if (d < 3) p.addScaledVector(flee.normalize(), (3 - d) * 0.72);
        obj.position.copy(p);
        obj.lookAt(offset.set(-sin(a), 0.19 * cos(a * 2), cos(a)).add(p));
        obj.scale.setScalar(0.26 + j * 0.09);
        obj.updateMatrix();
        fish.setMatrixAt(count, obj.matrix);
        fish.setColorAt(count++, new T.Color(j ? 0xff8036 : 0x63cfff));
      }
    }
    fish.count = count;
    fish.instanceColor.needsUpdate = true;
    fish.instanceMatrix.needsUpdate = true;
  };
}
export function reef() {
  const scene = new T.Scene(),
    { links, nodes, routes } = channels(),
    time = { value: 0 },
    caves = [],
    obj = new T.Object3D();
  scene.background = new T.Color(0x087a95);
  scene.fog = new T.FogExp2(0x06617a, 0.039);
  scene.add(new T.HemisphereLight(0xb5ffff, 0x0c2645, 2.15));
  const sun = new T.DirectionalLight(0xbafff4, 3.1);
  sun.position.set(-5, 17, -3);
  scene.add(sun);
  const lamp = new T.PointLight(0x9cfeff, 52, 14);
  scene.add(lamp);
  function batch(g, n, options = {}) {
    const m = new T.InstancedMesh(
      g,
      new T.MeshStandardMaterial({ flatShading: true, ...options }),
      n,
    );
    m.count = 0;
    scene.add(m);
    return m;
  }
  function stamp(m, p, x, y, z, c, angle = 0, tilt = 0) {
    obj.position.copy(p);
    obj.rotation.set(0, angle, tilt, "YXZ");
    obj.scale.set(x, y, z);
    obj.updateMatrix();
    m.setMatrixAt(m.count, obj.matrix);
    m.setColorAt(m.count++, new T.Color(c));
  }
  const rock = batch(stones[5], 2800),
    plates = batch(new T.DodecahedronGeometry(1), 4500);
  const { kelp, coral, meadow, batches } = flora(batch, stamp, time, bottom);
  const reefs = [];
  const ledges = [];
  function pinnacle(x, z, r, h) {
    const p = new V(x, 0, z);
    reefs.push({ p, r, h });
    const layers = 4 + Math.floor(h / 4),
      phase = random() * 6;
    for (let j = 0; j < layers; j++) {
      const u = j / layers,
        rad = r * (1.13 - 0.26 * u + 0.13 * sin(j * 3.5));
      const q = new V(
        x + 0.12 * r * sin(j + phase),
        h * u,
        z + 0.12 * r * cos(j + phase),
      );
      stamp(
        rock,
        q,
        rad,
        (h / layers) * 2.3,
        rad,
        [0x274851, 0x27495b, 0x32585e, 0x345653][j % 4],
        phase + 0.17 * j,
      );
      for (let k = 0; k < 2; k++) {
        const a = random() * PI * 2,
          s = rad * (0.22 + 0.25 * random());
        const ledge = q
          .clone()
          .add(new V(cos(a) * rad * 0.84, 0.25, sin(a) * rad * 0.84));
        stamp(
          plates,
          ledge,
          s,
          0.26 + s * 0.17,
          s * 0.79,
          random() < 0.5 ? 0x407965 : 0x567074,
          a,
        );
        if (j > 0 && q.y < 12 && random() < 0.105)
          ledges.push(ledge.add(new V(0, 0.2 + s * 0.1, 0)));
      }
    }
  }
  // Keep swim corridors clear, not rectangular cells. Low heads can be crossed above.
  const clearance = (x, z) =>
    Math.sqrt(Math.min(...nodes.map((p) => (p.x - x) ** 2 + (p.z - z) ** 2)));
  for (let i = 0; i < 1600 && reefs.length < 125; i++) {
    const x = random() * 170 - 85,
      z = random() * 176 - 88,
      r = 3.4 + random() * 7;
    if (
      clearance(x, z) < r * 1.19 + 6.4 ||
      reefs.some((q) => Math.hypot(q.p.x - x, q.p.z - z) < (q.r + r) * 0.89)
    )
      continue;
    pinnacle(x, z, r, 5 + random() * 19);
  }
  for (let i = 0; i < 50; i++) {
    const a = (i * PI) / 25,
      r = 104 + 4 * sin(a * 9);
    pinnacle(r * sin(a), r * cos(a), 9 + random() * 4, 18 + random() * 8);
  }
  // Eroded rock bridges grow from paired buttresses on either bank.
  const stalactites = batch(new T.ConeGeometry(1, 1, 7), 560),
    pearls = batch(new T.IcosahedronGeometry(1), 560, { emissive: 0x00a2ad });
  for (const [branch, f] of [
    [0, 0.24],
    [0, 0.3],
    [0, 0.56],
    [0, 0.84],
    [1, 0.46],
    [2, 0.35],
    [3, 0.67],
    [4, 0.44],
    [4, 0.51],
    [5, 0.48],
  ]) {
    const lane = routes[branch],
      index = Math.floor(lane.length * f),
      p = nodes[lane[index]],
      dir = nodes[lane[index + 1]].clone().sub(p).normalize(),
      across = new V(dir.z, 0, -dir.x);
    caves.push(p);
    for (const sign of [-1, 1]) {
      const q = p.clone().addScaledVector(across, sign * 12);
      if (clearance(q.x, q.z) > 10) pinnacle(q.x, q.z, 5.1, 17);
    }
    for (let j = -3; j <= 3; j++) {
      const q = p
        .clone()
        .addScaledVector(across, j * 3.6)
        .addScaledVector(dir, random() * 2 - 1)
        .setY(14.9 - 0.18 * j * j);
      stamp(rock, q, 6.2, 9, 7.1, 0x213a50, random());
      for (let k = 0; k < 4; k++) {
        const v = q
            .clone()
            .addScaledVector(dir, random() * 8 - 4)
            .setY(q.y - 3.6),
          h = 2 + random() * 3;
        stamp(stalactites, v, 0.56, h, 0.67, 0x204050, 0, PI);
        if (k === 0)
          stamp(pearls, v.setY(v.y - h * 0.48), 0.1, 0.21, 0.1, 0x4cffff);
      }
    }
  }
  const open = (x, z) =>
    !reefs.some((q) => Math.hypot(q.p.x - x, q.p.z - z) < q.r * 0.99);
  const bed = (x, z) => new V(x, bottom(x, z) - 0.09, z);
  function grove(x, z) {
    const shade = caves.some((c) => Math.hypot(c.x - x, c.z - z) < 10);
    const height = shade ? 4 + random() * 2 : 8 + random() * 9;
    for (let j = 0; j < 4; j++) {
      const q = bed(x + random() * 3 - 1.5, z + random() * 3 - 1.5);
      kelp(q, height * (0.54 + random() * 0.53));
    }
  }
  for (const q of ledges) {
    const biome = habitat(q.x, q.z, caves);
    if (biome === "deep" || biome === "garden" || biome === "cave")
      coral(
        q,
        biome === "cave" ? "sponge" : biome === "deep" ? "fan" : "branch",
      );
  }
  const pools = rockPools(batch, stamp, coral, kelp, meadow, caves);
  const viewpoints = [];
  let view = 0;
  const placed = [];
  function pool(x, z, r) {
    if (
      !open(x, z) ||
      clearance(x, z) < r + 1.8 ||
      placed.some((q) => Math.hypot(q.x - x, q.z - z) < (r + q.r) * 0.92)
    )
      return;
    placed.push({ x, z, r });
    pools.colony(x, z, r);
    const biome = habitat(x, z, caves);
    if (biome === "kelp" && random() < 0.63) grove(x, z);
    if (biome === "grass" || biome === "fern")
      for (let i = 0; i < 4; i++)
        meadow(
          bed(x + cos(i * 2.4) * r * 1.4, z + sin(i * 2.4) * r * 1.4),
          biome === "fern",
        );
  }
  for (const [x, z] of [
    [-5, 56],
    [5, 51],
    [-6, 45],
    [6, 58],
  ])
    pool(x, z, 1.9);
  for (let i = 0; i < 740; i++) {
    const p = nodes[Math.floor(random() * nodes.length)],
      a = random() * PI * 2,
      d = 3 + random() * 11;
    pool(p.x + d * cos(a), p.z + d * sin(a), 0.72 + random() ** 1.3 * 2.12);
  }
  // Place the inspection stops in their actual habitats, not a mixed display bed.
  for (const biome of Object.keys(habitats)) {
    const q = placed
      .filter((p) => habitat(p.x, p.z, caves) === biome)
      .sort((a, b) => b.r - a.r)[0];
    if (!q) continue;
    const target = new V(
      q.x,
      bottom(q.x, q.z) + q.r * 0.75 + (biome === "kelp" ? 3.6 : 0.35),
      q.z,
    );
    const eye = nodes
      .reduce((a, b) => (a.distanceTo(target) < b.distanceTo(target) ? a : b))
      .clone()
      .lerp(target, 0.21);
    eye.y = Math.max(target.y + 1.7, bottom(eye.x, eye.z) + 2.4);
    viewpoints.push({ eye, target, biome });
  }
  // Moving caustic highlights projected in world space.
  const sand = new T.Mesh(
    new T.PlaneGeometry(230, 230, 350, 350),
    new T.MeshStandardMaterial({ color: 0x63968d }),
  );
  sand.rotation.x = -PI / 2;
  const ground = sand.geometry.attributes.position;
  for (let i = 0; i < ground.count; i++)
    ground.setZ(i, bottom(ground.getX(i), -ground.getY(i)));
  sand.geometry.computeVertexNormals();
  scene.add(sand);
  const lighting = waterLight(sun, time);
  for (const b of [rock, plates, sand, ...pools.rocks]) lighting.receive(b);
  const surface = new T.Mesh(
    new T.PlaneGeometry(230, 230),
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { flow: time },
      vertexShader: `varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;uniform float flow;void main(){
 vec2 q=p*.63;
 q+=sin(q.yx*1.42+flow*.45)*.44+cos(q*2.17-flow*.33)*.21;
 float n=sin(q.x+.37*flow)+cos(q.y-flow*.33)+.51*sin(q.x*3.7+q.y*2.38+flow)+.22*cos(q.y*9.+flow);
 float glint=pow(max(0.,1.-abs(n*.64)),12.);
 gl_FragColor=vec4(mix(vec3(.014,.16,.24),vec3(.12,.72,.78),.46+.16*n)+vec3(.68,.88,.93)*glint,1.);}`,
    }),
  );
  surface.rotation.x = PI / 2;
  surface.position.y = 20;
  scene.add(surface);
  const clusters = [];
  for (const src of [
    rock,
    plates,
    stalactites,
    pearls,
    ...batches,
    ...pools.rocks,
    ...pools.animals,
  ]) {
    const span = src.lod ? 11 : 30;
    const bins = new Map(),
      m = new T.Matrix4(),
      color = new T.Color();
    for (let j = 0; j < src.count; j++) {
      src.getMatrixAt(j, m);
      const id =
        Math.round(m.elements[12] / span) +
        40 * Math.round(m.elements[14] / span);
      if (!bins.has(id)) bins.set(id, []);
      bins.get(id).push(j);
    }
    scene.remove(src);
    for (const indices of bins.values()) {
      const dst = new T.InstancedMesh(
        src.geometry,
        src.material,
        indices.length,
      );
      indices.forEach((i, j) => {
        src.getMatrixAt(i, m);
        src.getColorAt(i, color);
        dst.setMatrixAt(j, m);
        dst.setColorAt(j, color);
      });
      if (src === rock || src === plates || pools.rocks.includes(src))
        dst.layers.enable(2);
      dst.lod = src.lod;
      dst.computeBoundingSphere();
      if (src.lod) dst.boundingSphere.radius += 2;
      scene.add(dst);
      clusters.push(dst);
    }
  }
  const motes = new T.BufferGeometry();
  motes.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      Float32Array.from({ length: 15000 }, () => random() * 100 - 50),
      3,
    ),
  );
  const dust = new T.Points(
    motes,
    new T.PointsMaterial({
      color: 0xc4ffff,
      size: 0.059,
      transparent: true,
      opacity: 0.62,
    }),
  );
  scene.add(dust);
  const swim = shoals(scene, links, nodes, pools.obstacles),
    end = new V(0, 5, -78);
  const beacon = new T.Mesh(
    new T.TorusGeometry(3, 0.14, 10, 48),
    new T.MeshBasicMaterial({ color: 0xffde66 }),
  );
  scene.add(beacon);
  beacon.position.copy(end);
  const glow = new T.PointLight(0xffc639, 260, 18);
  scene.add(glow);
  glow.position.copy(end);
  function collide(p, v, r) {
    for (const { p: q, r: radius, h } of reefs) {
      const dx = p.x - q.x,
        dz = p.z - q.z,
        range = radius * (1.14 - (0.23 * p.y) / h) + r;
      if (p.y > h + 1 || dx * dx + dz * dz >= range * range) continue;
      const d = Math.hypot(dx, dz) || 0.001,
        nx = dx / d,
        nz = dz / d;
      p.x += nx * (range - d);
      p.z += nz * (range - d);
      const inward = Math.min(0, v.x * nx + v.z * nz);
      v.x -= nx * inward;
      v.z -= nz * inward;
    }
    const limit = Math.hypot(p.x, p.z);
    if (limit > 96) {
      p.x *= 96 / limit;
      p.z *= 96 / limit;
    }
    let cap = 18;
    for (const q of caves) {
      const d = Math.hypot(p.x - q.x, p.z - q.z);
      cap = Math.min(cap, 7.45 + 10.55 * T.MathUtils.smoothstep(d, 13, 19));
    }
    let low = bottom(p.x, p.z) + r + 0.2;
    for (const b of pools.obstacles) {
      const dx = p.x - b.x,
        dz = p.z - b.z,
        d2 = dx * dx + dz * dz;
      if (d2 < (b.r + r) ** 2)
        low = Math.max(low, b.top + r * 0.72 - (d2 / (b.r + r)) * 0.61);
    }
    if (p.y < low || p.y > cap) {
      v.y *= -0.7;
      p.y = T.MathUtils.clamp(p.y, low, cap);
    }
  }
  const predators = hunters(scene, nodes, links, reefs, collide);
  const speed = new V();
  let warning = "";
  let preview = null;
  let t = 0,
    done = false;
  const pilot = new T.PerspectiveCamera();
  let waypoint = 1,
    elapsed = 0;
  function update(camera, tracking, dt) {
    t += dt;
    time.value = t;
    const p = pilot.position,
      lane = routes[0];
    if (preview && preview.eye.distanceTo(camera.position) > 1) preview = null;
    if (done && (elapsed += dt) > 3) {
      p.copy(nodes[0]).setY(5);
      speed.setScalar(0);
      predators.reset();
      done = false;
      elapsed = 0;
      waypoint = 1;
    }
    if (!predators.eaten && !done) {
      if (p.z > nodes[lane[waypoint]].z + 12)
        waypoint = lane.reduce(
          (j, k, i) =>
            nodes[k].distanceTo(p) < nodes[lane[j]].distanceTo(p) ? i : j,
          0,
        );
      const goal = nodes[lane[waypoint]].clone().setY(5);
      if (goal.distanceTo(p) < 2.4 && waypoint < lane.length - 1) waypoint++;
      speed.lerp(
        goal.sub(p).normalize().multiplyScalar(8),
        1 - Math.exp(-dt * 5),
      );
      p.addScaledVector(speed, dt);
      collide(p, speed, 1.5);
      if (speed.length() > 1) pilot.lookAt(p.clone().add(speed));
    }
    warning = predators.update(dt, pilot, speed, {}, false, done);
    if (tracking) {
      camera.position.copy(p).add(new V(0, 3, 8));
      camera.lookAt(p);
    }
    const eye = predators.renderView(camera, true).position;
    for (const b of clusters) {
      const distance = b.boundingSphere.distanceToPoint(eye);
      b.visible = distance < 41;
      if (b.lod) {
        const d = b.boundingSphere.center.distanceTo(eye);
        b.geometry = b.lod[d < 12 ? 2 : d < 23 ? 1 : 0];
      }
    }
    swim(dt, t, p, collide);
    dust.position.copy(eye);
    dust.rotation.y = t * 0.012;
    lamp.position.copy(eye);
    if (!predators.eaten && p.distanceTo(end) < 3) done = true;
    return done
      ? "BEACON REACHED  ·  ESC MENU"
      : `05  /  ${habitats[preview?.biome ?? habitat(camera.position.x, camera.position.z, caves)]}　 ·　 ${Math.ceil(p.distanceTo(end))} m TO BEACON`;
  }
  return {
    scene,
    predators,
    get warning() {
      return warning;
    },
    render(renderer, camera) {
      lighting.render(
        renderer,
        scene,
        predators.renderView(camera, true),
        clusters,
      );
    },
    update,
    reefs,
    nodes,
    routes,
    garden(camera) {
      predators.resume();

      preview = viewpoints[view++ % viewpoints.length];
      const { eye, target } = preview;
      camera.position.copy(eye);
      camera.lookAt(target);
    },
    reset(camera) {
      predators.reset();
      warning = "";
      preview = null;
      view = 0;
      speed.setScalar(0);
      done = false;
      camera.position
        .copy(nodes[0])
        .setY(5)
        .add(new V(0, 0, 3));
      pilot.position.copy(camera.position);
      waypoint = 1;
      elapsed = 0;
      camera.position.add(new V(3, 3, 7));
      camera.lookAt(pilot.position);
    },
  };
}
export function sonar(canvas, reefs, camera, pack) {
  const c = canvas.getContext("2d");
  c.clearRect(0, 0, 168, 168);
  c.strokeStyle = "#87e1eaab";
  c.lineWidth = 1.7;
  c.fillStyle = "#487a86";
  for (const { p, r, h } of reefs) {
    c.beginPath();
    c.arc(84 + p.x * 0.8, 84 + p.z * 0.8, r * 0.8, 0, 2 * PI);
    c.globalAlpha = h > camera.position.y ? 0.95 : 0.33;
    c.fill();
  }
  c.globalAlpha = 1;
  c.fillStyle = "#ff694a";
  for (const h of pack) {
    const p = h.root.position;
    c.beginPath();
    c.arc(84 + p.x * 0.8, 84 + p.z * 0.8, 3, 0, 2 * PI);
    c.fill();
  }
  c.fillStyle = "#ffcd59";
  c.beginPath();
  c.arc(84, 22, 4, 0, PI * 2);
  c.fill();
  c.save();
  c.translate(84 + camera.position.x * 0.8, 84 + camera.position.z * 0.8);
  c.rotate(-camera.rotation.y);
  c.fillStyle = "white";
  c.beginPath();
  c.moveTo(0, -7);
  c.lineTo(-5, 5);
  c.lineTo(0, 3);
  c.lineTo(5, 5);
  c.fill();
  c.restore();
}
