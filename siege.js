import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { vehicle, rotateFans } from "./vehicle.js";
const V = T.Vector3,
  { sin, cos, PI, random } = Math,
  clamp = T.MathUtils.clamp,
  up = new V(0, 1, 0);
const steel = 0x263641,
  black = 0x111b24,
  armor = 0x627682,
  trim = 0xc49646;
export function siege() {
  const scene = new T.Scene();
  scene.background = new T.Color(0xb9caca);
  scene.fog = new T.FogExp2(0x91a6ab, 0.015);
  const sun = new T.DirectionalLight(0xffeacc, 2.6);
  sun.position.set(18, 55, -40);
  scene.add(sun, new T.HemisphereLight(0xdcefff, 0x65717c, 1.65));
  const obj = new T.Object3D(),
    mat = new T.MeshStandardMaterial({ roughness: 0.69, flatShading: true }),
    lit = new T.MeshBasicMaterial();
  function batch(g, n, m = mat) {
    const b = new T.InstancedMesh(g, m, n);
    b.count = 0;
    b.frustumCulled = false;
    scene.add(b);
    return b;
  }
  const blocks = batch(new T.BoxGeometry(), 48000),
    debris = batch(new T.IcosahedronGeometry(1, 0), 4800),
    lights = batch(new T.BoxGeometry(), 2800, lit),
    cables = batch(new T.CylinderGeometry(1, 1, 1, 7), 3800);
  function stamp(b, p, x, y, z, c, rx = 0, ry = 0, rz = 0) {
    obj.position.copy(p);
    obj.scale.set(x, y, z);
    obj.rotation.set(rx, ry, rz);
    obj.updateMatrix();
    b.setMatrixAt(b.count, obj.matrix);
    b.setColorAt(b.count++, new T.Color(c));
  }
  const box = (x, y, z, w, h, d, c, b = blocks, rx = 0, ry = 0, rz = 0) =>
    stamp(b, new V(x, y, z), w, h, d, c, rx, ry, rz);
  function bar(b, a, end, w, d, c) {
    obj.position.lerpVectors(a, end, 0.5);
    obj.scale.set(w, a.distanceTo(end), d);
    obj.quaternion.setFromUnitVectors(up, end.clone().sub(a).normalize());
    obj.updateMatrix();
    b.setMatrixAt(b.count, obj.matrix);
    b.setColorAt(b.count++, new T.Color(c));
  }
  // Wet aggregate and broken seams across the carriageway.
  const road = new T.Mesh(
    new T.PlaneGeometry(260, 650).rotateX(-PI / 2),
    new T.MeshStandardMaterial({ color: 0x414c52, roughness: 0.32 }),
  );
  road.position.z = -180;
  scene.add(road);
  road.material.onBeforeCompile = (s) => {
    s.vertexShader =
      "varying vec2 asphalt;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nasphalt=position.xz;",
      );
    s.fragmentShader =
      `varying vec2 asphalt;
 float grit(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.54);}
 float noiseRoad(vec2 p){vec2 f=fract(p);p=floor(p);f=f*f*(3.-2.*f);return mix(mix(grit(p),grit(p+vec2(1,0)),f.x),mix(grit(p+vec2(0,1)),grit(p+1.),f.x),f.y);}
 ` +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
 float wet=noiseRoad(asphalt*.36)+.25*noiseRoad(asphalt*2.);float chips=grit(floor(asphalt*32.));vec2 joint=abs(fract(asphalt*.2+.02*wet)-.5);diffuseColor.rgb*=(.48+.42*chips+.49*wet)*(.5+.5*step(max(joint.x,joint.y),.493));if(wet>.88)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.27,.31),.52);`,
      );
  };
  const glass = [],
    districts = [-42, -128, -214, -300],
    end = -360;
  function sign(text, x, y, z, color, w) {
    if (typeof document === "undefined") return;
    let a = document.createElement("canvas");
    a.width = 512;
    a.height = 96;
    let ctx = a.getContext("2d");
    ctx.fillStyle = "#172931";
    ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = color;
    ctx.font = "bold 58px monospace";
    ctx.textAlign = "center";
    ctx.fillText(text, 256, 68);
    let tex = new T.CanvasTexture(a);
    tex.colorSpace = T.SRGBColorSpace;
    const m = new T.Mesh(
      new T.PlaneGeometry(w, (w * 96) / 512),
      new T.MeshBasicMaterial({ map: tex }),
    );
    m.position.set(x, y, z);
    scene.add(m);
  }
  for (let side of [-1, 1])
    for (let i = 0; i < 22; i++) {
      let z = 44 - i * 21,
        x = side * (35 + random() * 4),
        h = 26 + random() * 68,
        c = [0x5a6467, 0x798182, 0x53606a, 0x73716b][i % 4];
      const ruined = i % 3 === 0 || i % 5 === 2;
      box(x + side * (ruined ? 4 : 0), h / 2, z, ruined ? 11 : 19, h, 20, c);
      box(side * 55, h * 0.74, z, 18, h * 1.48, 18, 0x465760);
      const face = x - side * 9.65;
      for (let j = 0; j < 6; j++)
        box(face, h / 2, z - 9 + j * 3.55, 0.72, h + 0.6, 0.33, 0x8b9390);
      for (let y = 3; y < h - 1; y += 3.7) {
        if (ruined) {
          const fall = sin(y * 0.31 + i) * 0.21;
          box(
            face + side * 3.8,
            y - 1.43,
            z,
            10 + random() * 4,
            0.45,
            20,
            0x5d6669,
            blocks,
            0,
            0,
            fall,
          );
          box(face + side * 5, y, z + 6, 1, 4, 1, steel);
          for (let k = 0; k < 5; k++)
            box(
              face + side * random() * 3,
              y - 1,
              z + random() * 18 - 9,
              0.15,
              random() * 3,
              0.13,
              black,
              blocks,
              random(),
              0,
              random(),
            );
          if (y < 19 || random() < 0.62) continue;
        }
        box(face, y - 1.43, z, 0.55, 0.4, 20, 0x39454d);
        for (let j = 0; j < 5; j++) {
          let a = z - 7.2 + 3.55 * j,
            destroyed = random() < 0.32;
          box(
            face,
            y,
            a,
            0.21,
            2.25,
            2.94,
            destroyed ? 0x151e24 : random() < 0.65 ? 0x354652 : 0x536570,
          );
          if (!destroyed) box(face - side * 0.13, y, a, 0.1, 2.3, 0.1, steel);
          else if (random() < 0.22)
            box(
              face - side * 0.38,
              y - 0.96,
              a,
              0.9,
              0.17,
              3,
              black,
              blocks,
              random() - 0.5,
            );
        }
      }
      for (let j = 0; j < 6; j++) {
        let a = z - 8 + j * 3.1,
          r = random() * 6;
        box(x, h + r * 0.5, a, 18, r, 3, c);
        box(face, h + r, a, 0.12, 3, 0.1, black, blocks, random() - 0.5);
      }
      if (ruined) {
        for (let k = 0; k < 18; k++) {
          let r = random() * 2 + 0.8;
          box(
            side * (23 + random() * 3),
            random() * 2,
            z + random() * 14 - 7,
            r * 1.6,
            r * 0.54,
            r,
            0x596268,
            debris,
            random(),
            random(),
            random(),
          );
        }
        box(
          side * 23,
          4,
          z - 5,
          9,
          0.8,
          7,
          0x676e70,
          blocks,
          0.15,
          0.12,
          side * 0.97,
        );
        // Abandoned transit shells, tipped off the sidewalk.
        const px = side * 20.6;
        box(
          px,
          1.05,
          z + 5,
          2.85,
          1.6,
          6.6,
          0x483934,
          blocks,
          0.13,
          0,
          side * 0.24,
        );
        box(px, 2.2, z + 5, 2.6, 1.2, 4.7, black, blocks, 0.13, 0, side * 0.24);
        box(
          px,
          2.85,
          z + 5,
          2.82,
          0.2,
          5,
          0x6e7370,
          blocks,
          0.13,
          0,
          side * 0.24,
        );
        for (let f of [-1, 1]) {
          box(px - f * 0.94, 1.35, z + 8.26, 0.69, 0.33, 0.12, 0xb78158);
          for (let a of [-1, 1])
            box(
              px + f * 1.4,
              0.65,
              z + 5 + a * 2,
              0.65,
              1.4,
              1.4,
              black,
              debris,
            );
        }
      }
      box(side * 24, 0.22, z, 4, 0.44, 21, 0x747676);
      for (let j = 0; j < 48; j++) {
        let r = random() ** 3 * 1.5 + 0.09;
        box(
          side * (21 + random() * 4),
          0.36,
          z + random() * 21 - 10,
          r,
          r * 0.67,
          r * 1.3,
          j % 2 ? steel : 0x656667,
          debris,
          random(),
          random() * 4,
        );
      }
      if (i % 3 === 0) {
        box(side * 21, 4, z, 0.19, 8, 0.19, black);
        box(side * 19, 8, z, 4, 0.15, 0.18, steel);
        box(side * 17.5, 7.87, z, 1.2, 0.1, 0.45, 0xb3efff, lights);
      }
      if (i % 4 === 1) {
        for (let k = 0; k < 4; k++) {
          let a = new V(-26, 17 + k, z);
          for (let j = 1; j <= 20; j++) {
            let b = new V(
              -26 + (52 * j) / 20,
              17 + k - (4 + k) * sin((PI * j) / 20),
              z + sin(j * 0.24) * k,
            );
            bar(cables, a, b, 0.055, 0.055, black);
            a = b;
          }
        }
      }
    }
  for (let z = 55; z > end - 30; z -= 6) {
    for (let x of [-19, -11, 11, 19])
      box(x, 0.016, z, 0.15, 0.025, 3, 0xa69c78);
    for (let j = 0; j < 10; j++)
      box(
        random() * 40 - 20,
        0.04,
        z + random() * 6,
        0.16,
        0.13,
        0.3,
        steel,
        debris,
        random(),
        random() * 6,
      );
  }
  for (let side of [-1, 1]) {
    const x = side * 17;
    box(x, 18, -10, 20, 1.3, 5, 0x556269, blocks, 0, 0, side * 0.19);
    for (let k = 0; k < 7; k++)
      box(
        x,
        17.18,
        -12 + k * 0.66,
        20,
        0.38,
        0.28,
        steel,
        blocks,
        0,
        0,
        side * 0.19,
      );
    for (let k = 0; k < 12; k++)
      box(
        side * 7,
        15.5,
        -12 + random() * 4,
        random() * 4,
        0.12,
        0.14,
        black,
        blocks,
        0,
        random(),
        random() - 0.5,
      );
    for (let k = 0; k < 4; k++) {
      let a = new V(side * 24, 20, -8 + k);
      for (let j = 1; j <= 18; j++) {
        let b = new V(
          side * (24 - j * 0.86),
          20 - (4 * j) / 18 - (3 + k * 0.6) * sin((PI * j) / 18),
          -8 + k,
        );
        bar(cables, a, b, 0.065, 0.065, black);
        a = b;
      }
    }
  }
  const paneMat = new T.MeshPhysicalMaterial({
    color: 0x84dfea,
    transparent: true,
    opacity: 0.45,
    roughness: 0.16,
    side: T.DoubleSide,
    depthWrite: false,
  });
  districts.forEach((z, i) => {
    // Bombed-out towers with exposed slabs, unroofed corners and a lobby open at both ends.
    const levels = 6 + (i % 3);
    for (let j = 0; j < levels; j++) {
      let y = 6 + j * 4;
      box(0, y, z, 20, 0.62, 24, 0x707a7b);
      box(0, y - 0.38, z + 11.94, 20, 0.34, 0.22, steel);
      for (let x of [-9, -4.5, 0, 4.5, 9]) {
        if (j > 2 && random() < 0.27) continue;
        box(x, y + 2, z + 11.5, 0.53, 4, 0.65, 0x677277);
        if (x < 9 && random() < 0.57)
          box(x + 2.2, y + 2, z + 11.45, 4.1, 3.5, 0.22, 0x33434c);
      }
      for (let x of [-9.5, 9.5])
        for (let k = -10; k <= 10; k += 5) {
          box(x, y + 2, z + k, 0.6, 4, 0.6, 0x818987);
          if (random() < 0.6) box(x, y + 2, z + k, 0.22, 3.4, 4, 0x334856);
        }
      for (let k = 0; k < 6; k++)
        box(
          random() * 18 - 9,
          y + 0.35,
          z + random() * 20 - 10,
          1.8,
          0.9,
          2,
          0x495052,
          debris,
          random(),
          random(),
        );
    }
    for (let side of [-1, 1])
      for (let k = -10; k <= 10; k += 5) {
        box(side * 9, 3, z + k, 1, 6, 1, 0x7f8281);
        box(side * 9, 1, z + k, 1.3, 1.8, 1.3, steel);
        box(side * 7, 5.55, z + k, 0.27, 0.16, 3, 0xbefaff, lights);
      }
    for (let k = 0; k < 30; k++)
      box(
        random() * 20 - 10,
        levels * 4 + 4,
        z + random() * 22 - 11,
        0.1,
        random() * 6,
        0.12,
        steel,
        blocks,
        random() - 0.5,
        0,
        random() - 0.5,
      );
    sign(
      ["METRO  /  01", "ARCADIA", "TRANSIT  03", "SECTOR  04"][i],
      0,
      7.42,
      z + 12.2,
      "#acfaff",
      14,
    );
    for (let f of [-1, 1]) {
      for (let x of [-6, -2, 2, 6]) {
        let mesh = new T.Mesh(new T.BoxGeometry(3.95, 5.4, 0.08), paneMat);
        mesh.position.set(x, 2.71, z + f * 11);
        scene.add(mesh);
        glass.push({ mesh, broken: false });
        const strip = new T.Mesh(
          new T.BoxGeometry(3.9, 0.08, 0.12),
          new T.MeshBasicMaterial({ color: 0xb4e7e8 }),
        );
        strip.position.y = -0.46;
        mesh.add(strip);
      }
      box(0, 5.55, z + f * 11, 17, 0.25, 0.35, steel);
    }
    let bridge = z - 37;
    for (let x of [-17, 17]) {
      box(
        x,
        12,
        bridge,
        19,
        1.9,
        6,
        0x58636a,
        blocks,
        0,
        0,
        -Math.sign(x) * 0.07,
      );
      box(x, 13.55, bridge, 19, 0.18, 0.2, steel);
      for (let j = -8; j <= 8; j += 2)
        box(x + j, 13, bridge, 0.14, 1.2, 0.14, steel);
      for (let k = 0; k < 10; k++)
        box(
          Math.sign(x) * 7,
          11.5,
          bridge + random() * 5 - 2.5,
          3,
          0.1,
          0.11,
          black,
          blocks,
          0,
          random() - 0.5,
          random() - 0.5,
        );
    }
  });
  for (let s of [-1, 1]) box(12 * s, 5, end, 0.45, 10, 0.45, 0xffd66c, lights);
  box(0, 10, end, 24, 0.35, 0.45, 0xffd66c, lights);
  sign("EVAC  //  EXIT", 0, 11.6, end, "#ffd270", 17);
  // Offset the street between intact blocks, leaving each glass lobby on a level landing.
  function bend(z) {
    let u = clamp((-z + 44) / 86, 0, 4),
      i = Math.floor(u),
      v = T.MathUtils.smoothstep(u - i, 0.17, 0.83),
      centers = [-30, 0, 52, -4, 45];
    return T.MathUtils.lerp(centers[i], centers[Math.min(i + 1, 4)], v);
  }
  const barricades = [
    [-6, -1],
    [-84, 1],
    [-171, -1],
    [-257, 1],
    [-337, -1],
  ];
  for (const [z, s] of barricades) {
    for (let j = 0; j < 5; j++) {
      let x = s * (3 + j * 3.9);
      box(x, 0.81, z, 3.85, 1.62, 1.45, 0x646663);
      box(x, 0.31, z, 4, 0.62, 2.1, steel);
      box(x, 1.17, z + 0.76, 3.75, 0.66, 0.09, black);
      for (let k = 0; k < 5; k++)
        box(
          x - 1.52 + k * 0.75,
          1.17,
          z + 0.84,
          0.33,
          0.68,
          0.07,
          0xffaf24,
          lights,
          0,
          0,
          -0.45,
        );
      box(x, 1.79, z, 0.4, 0.32, 0.45, 0xff4420, lights);
    }
    sign(
      s > 0 ? "<<<  DIVERT" : "DIVERT  >>>",
      s * 9,
      2.84,
      z + 1,
      "#ffb33a",
      10,
    );
  }
  // Apply the street displacement once to static architecture, including individual facade sections.
  const matrix = new T.Matrix4();
  for (const b of [blocks, debris, lights, cables])
    for (let j = 0; j < b.count; j++) {
      b.getMatrixAt(j, matrix);
      let e = matrix.elements,
        z = e[14],
        depth = Math.abs(e[10]) * 0.5;
      const slope =
        depth > 0.01 ? (bend(z + depth) - bend(z - depth)) / (2 * depth) : 0;
      e[12] += (bend(z + depth) + bend(z - depth)) * 0.5;
      e[8] += slope * e[10];
      b.setMatrixAt(j, matrix);
    }
  for (const o of scene.children)
    if (o.isMesh && !o.isInstancedMesh && o !== road)
      o.position.x += bend(o.position.z);
  const cars = Array.from({ length: 5 }, (_, i) => {
    let mesh = vehicle();
    scene.add(mesh);
    return {
      mesh,
      i,
      z: 10 + i * 5,
      x: (i - 2) * 3,
      v: 17,
      hit: 0,
      choices: [],
    };
  });
  const shell = new RoundedBoxGeometry(1, 1, 1, 2, 0.13),
    joint = new T.CylinderGeometry(0.5, 0.5, 1, 16),
    metal = new T.MeshStandardMaterial({ metalness: 0.38, roughness: 0.41 }),
    plates = batch(shell, 650, metal),
    hubs = batch(joint, 450, metal),
    eyes = batch(shell, 200, lit),
    traces = batch(new T.BoxGeometry(), 450, lit),
    chips = batch(new T.TetrahedronGeometry(), 1800, lit),
    shadow = batch(
      new T.CircleGeometry(1, 16).rotateX(-PI / 2),
      36,
      new T.MeshBasicMaterial({
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      }),
    );
  const glowData = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 4096; i++)
    glowData.set(
      [
        87,
        220,
        255,
        Math.round(
          195 *
            Math.max(
              0,
              1 - Math.hypot((i % 64) - 32, Math.floor(i / 64) - 32) / 32,
            ) **
              2,
        ),
      ],
      4 * i,
    );
  const halo = new T.DataTexture(glowData, 64, 64);
  halo.needsUpdate = true;
  const flares = Array.from({ length: 12 }, () => {
    let m = new T.Sprite(
      new T.SpriteMaterial({
        map: halo,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
    scene.add(m);
    return m;
  });
  const walkers = districts.map((z, i) => ({
    p: new V(0, 5, z + 24),
    z: z + 23,
    angle: 0,
    phase: i,
    cool: i * 0.3,
    feet: [],
    i,
  }));
  let t = 0,
    broken = 0,
    hits = 0,
    round = 0,
    delay = 0;
  const shards = [],
    shots = [];
  function restart() {
    round++;
    delay = broken = hits = 0;
    shots.length = shards.length = 0;
    for (let g of glass) {
      g.mesh.visible = true;
      g.broken = false;
    }
    for (let c of cars) {
      c.z = 10 + c.i * 5;
      c.x = (c.i - 2) * 3;
      c.v = 17;
      c.hit = 0;
      c.choices = districts.map(
        (_, i) => [-16, -4, 0, 4, 16][(i + c.i + round) % 5],
      );
    }
  }
  restart();
  function shower(p, n, ice) {
    for (let j = 0; j < n; j++)
      shards.push({
        p: p.clone(),
        v: new V(
          random() * 14 - 7,
          random() * 11,
          ice ? -random() * 15 : random() * 14 - 7,
        ),
        life: 1.2,
        ice,
      });
  }
  function patrol(m, dt) {
    let { p, i } = m;
    const x = 11 * sin(t * 0.48 + i * 2) + bend(m.z),
      z = m.z + 3 * cos(t * 0.8 + i);
    p.set(x, 7.86 + 0.13 * cos(t * 10.43 + i * PI), z);
    const target = cars
      .filter((c) => c.z > end && Math.abs(c.z - z) < 36 && c.z > m.z - 10)
      .sort((a, b) => Math.abs(a.z - z) - Math.abs(b.z - z))[0];
    const theta = target
      ? Math.atan2(target.mesh.position.x - x, target.z - z)
      : 0.58 * sin(t + i);
    m.angle += clamp(
      Math.atan2(sin(theta - m.angle), cos(theta - m.angle)),
      -dt * 2,
      dt * 2,
    );
    const at = (a, b, c) => new V(a, b, c).applyAxisAngle(up, m.angle).add(p);
    // The hip carriage follows the stride; the upper deck turns independently.
    const blue = 0x486887,
      edge = 0x7998af,
      gunmetal = 0x192634,
      lamp = 0x99faff;
    const yaw = m.angle,
      hipYaw = 1.03 * Math.tanh(3 * cos(t * 0.48 + i * 2));
    function panel(
      a,
      b,
      c,
      w,
      h,
      l,
      color,
      batch = plates,
      pitch = 0,
      roll = 0,
    ) {
      obj.position.copy(at(a, b, c));
      obj.rotation.set(pitch, yaw, roll, "YXZ");
      obj.scale.set(w, h, l);
      obj.updateMatrix();
      batch.setMatrixAt(batch.count, obj.matrix);
      batch.setColorAt(batch.count++, new T.Color(color));
    }
    // Undercut sensor nose, overlapping sloped hood, heat exchanger and dorsal mast.
    panel(0, 0, 0, 3.35, 1.75, 3.35, gunmetal);
    panel(0, 0.48, -0.4, 3.72, 1.54, 2.78, blue);
    panel(0, 1.28, -0.55, 2.72, 0.32, 2.18, edge);
    panel(0, 0.15, 1.85, 2.38, 1.28, 2.14, black, plates, 0.23);
    panel(0, 0.79, 1.73, 2.78, 0.55, 2.83, blue, plates, 0.32);
    panel(0, 1.06, 1.46, 1.57, 0.22, 2.15, edge, plates, 0.32);
    panel(0, -0.16, 2.96, 0.93, 1.05, 0.38, steel, plates, 0.16);
    panel(0, 1.47, 0.24, 1.16, 0.46, 0.77, black);
    panel(0, 1.49, 0.65, 0.83, 0.14, 0.085, lamp, eyes);
    bar(hubs, at(-1, 1, -1), at(-1.38, 3.34, -1.74), 0.045, 0.045, steel);
    for (let s of [-1, 1]) {
      panel(s * 0.87, 0.26, 2.98, 0.56, 0.18, 0.13, lamp, eyes);
      panel(s * 1.46, 0.25, 1.54, 0.34, 1.03, 2.05, blue, plates, 0.29);
      panel(s * 2.19, 0.34, -0.2, 1.7, 1.24, 1.84, black);
      panel(
        s * 3.07,
        0.77,
        -0.43,
        2.02,
        1.79,
        3.1,
        blue,
        plates,
        0,
        -s * 0.065,
      );
      panel(s * 3.1, 0.84, 1.07, 1.75, 1.43, 0.41, steel);
      panel(s * 3.12, 0.84, 1.32, 1.54, 1.24, 0.19, blue);
      panel(s * 3.12, 1.69, -0.47, 1.45, 0.18, 2.54, edge);
      panel(s * 3.79, -0.36, -0.48, 0.75, 1.52, 2.12, gunmetal);
      panel(s * 3.87, -0.41, -0.42, 0.71, 1.09, 1.88, blue);
      for (let j = 0; j < 3; j++)
        panel(s * 2.13, 0.58 + j * 0.29, 1.21, 0.18, 0.18, 0.18, lamp, eyes);
      for (let j = 0; j < 5; j++)
        panel(s * 1.8, 0.04 + j * 0.16, 0.49, 0.14, 0.07, 0.93, black);
      for (let j = 0; j < 4; j++)
        panel(
          s * (2.65 + j * 0.26),
          0.43,
          1.44,
          0.14,
          0.18,
          0.035,
          j === 0 ? trim : steel,
          plates,
          0,
          -0.28,
        );
      panel(s * 2.33, -0.6, 0.42, 1, 0.82, 1.74, steel);
      bar(
        hubs,
        at(s * 2.33, -0.59, 1),
        at(s * 2.33, -0.59, 2.56),
        0.63,
        0.63,
        black,
      );
      for (let k = 0; k < 6; k++) {
        let a = (k * PI) / 3;
        panel(
          s * 2.33 + 0.19 * cos(a),
          -0.59 + 0.19 * sin(a),
          2.56,
          0.12,
          0.12,
          0.12,
          0x476073,
        );
      }
    }
    for (let s of [-1, 0, 1]) {
      const glow = flares[i * 3 + s + 1];
      glow.position.copy(at(s * 2.13, s ? 0.86 : 1.49, s ? 1.42 : 0.76));
      glow.scale.setScalar(s ? 2.1 : 1.2);
    }
    for (let k = 0; k < 4; k++)
      stamp(
        hubs,
        at(0, -0.95 - k * 0.23, 0),
        2.26 - k * 0.12,
        0.28,
        2.26 - k * 0.12,
        k % 2 ? black : steel,
      );
    const pelvis = at(0, -1.96, 0),
      across = new V(cos(hipYaw), 0, -sin(hipYaw)),
      forward = new V(sin(hipYaw), 0, cos(hipYaw));
    stamp(plates, pelvis, 3.18, 1.15, 1.82, blue, 0, hipYaw);
    stamp(shadow, new V(x, 0.06, z), 2.8, 1, 2.1, 0x0a1015);
    for (let j = 0; j < 2; j++) {
      const s = j ? 1 : -1,
        u = (t * 0.83 + j * 0.5 + i * 0.25) % 1,
        hip = pelvis.clone().addScaledVector(across, s * 1.16);
      const goal = new V(
        bend(m.z) + 11 * sin((t + 0.51) * 0.48 + i * 2),
        0.29,
        m.z + 3 * cos((t + 0.51) * 0.8 + i),
      ).addScaledVector(across, s * 1.64);
      const foot = (m.feet[j] ??= { p: goal.clone(), u: 1 });
      if (u < foot.u) {
        foot.from = foot.p.clone();
        foot.to = goal;
      }
      foot.u = u;
      const a = clamp(u / 0.46, 0, 1);
      foot.p.lerpVectors(foot.from, foot.to, a * a * (3 - 2 * a));
      foot.p.y = 0.29 + 1.02 * sin(a * PI) ** 2;
      const ankle = foot.p.clone().addScaledVector(up, 0.42),
        d = ankle.clone().sub(hip),
        axis = d.clone().normalize(),
        pole = forward.clone().addScaledVector(across, s * 0.27);
      pole.addScaledVector(axis, -axis.dot(pole)).normalize();
      const knee = hip
        .clone()
        .lerp(ankle, 0.5)
        .addScaledVector(
          pole,
          Math.sqrt(Math.max(0.12, 3.45 ** 2 - d.lengthSq() / 4)),
        );
      const out = across.clone().multiplyScalar(s);
      function segment(A, B, start, end, width, depth, color, offset = 0) {
        bar(
          plates,
          A.clone().lerp(B, start).addScaledVector(out, offset),
          A.clone().lerp(B, end).addScaledVector(out, offset),
          width,
          depth,
          color,
        );
      }
      segment(hip, knee, 0, 1, 1.28, 1.33, gunmetal);
      segment(hip, knee, 0.06, 0.82, 1.61, 1.53, blue);
      segment(hip, knee, 0.16, 0.7, 0.3, 1.09, edge, 0.79);
      segment(knee, ankle, 0, 1, 0.81, 0.84, steel);
      segment(knee, ankle, 0.11, 0.72, 1.16, 1.25, blue);
      segment(knee, ankle, 0.23, 0.58, 0.28, 0.87, edge, 0.56);
      segment(knee, ankle, 0.72, 0.91, 0.86, 0.91, black);
      const pistonA = knee.clone().addScaledVector(forward, -0.94),
        pistonB = ankle.clone().addScaledVector(forward, -0.36);
      bar(hubs, pistonA, pistonB, 0.28, 0.28, edge);
      bar(
        hubs,
        pistonA,
        pistonA.clone().lerp(pistonB, 0.55),
        0.51,
        0.51,
        black,
      );
      for (let q of [hip, knee, ankle]) {
        let r = q === ankle ? 0.84 : 1.52;
        for (let [size, w, color] of [
          [1, 0.87, black],
          [0.79, 0.94, steel],
          [0.51, 0.99, edge],
          [0.31, 1.03, gunmetal],
        ])
          bar(
            hubs,
            q.clone().addScaledVector(out, -w * 0.7),
            q.clone().addScaledVector(out, w),
            size * r,
            size * r,
            color,
          );
      }
      stamp(plates, foot.p, 1.58, 0.47, 2.47, black, 0, hipYaw);
      stamp(
        plates,
        foot.p.clone().addScaledVector(forward, 0.4).addScaledVector(up, 0.29),
        1.48,
        0.43,
        1.52,
        blue,
        0,
        hipYaw,
      );
      stamp(
        shadow,
        new V(foot.p.x, 0.05, foot.p.z),
        1,
        1,
        1.43,
        0x111922,
        0,
        hipYaw,
      );
    }
    m.cool -= dt;
    if (target && m.cool <= 0) {
      m.cool = 1.65;
      for (let k = 0; k < 9; k++) {
        let kind = k < 7 ? 0 : k - 6;
        shots.push({
          start: at(k % 2 ? 2.1 : -2.1, kind ? 0.7 : -0.55, kind ? 2 : 3.4),
          end: new V(
            target.mesh.position.x + random() * 4 - 2,
            1,
            target.z - target.v * (0.2 + k * 0.065),
          ),
          age: -k * 0.075,
          kind,
          time: [0.19, 0.56, 0.94][kind],
          target,
        });
      }
    }
  }
  const rainData = new Float32Array(4500 * 6),
    rainG = new T.BufferGeometry();
  rainG.setAttribute("position", new T.BufferAttribute(rainData, 3));
  const rain = new T.LineSegments(
    rainG,
    new T.LineBasicMaterial({
      color: 0xc0e5ee,
      transparent: true,
      opacity: 0.21,
    }),
  );
  rain.frustumCulled = false;
  scene.add(rain);
  function update(dt) {
    t += dt;
    for (let b of [plates, hubs, eyes, traces, chips, shadow]) b.count = 0;
    for (let c of cars) {
      if (c.z <= end) {
        c.mesh.visible = false;
        continue;
      }
      c.mesh.visible = true;
      let goal = (c.i - 2) * 3;
      for (let [j, z] of districts.entries()) {
        if (Math.abs(c.z - z) < 43) {
          goal = c.choices[j];
          break;
        }
      }
      let dodge =
        shots.some((s) => s.target === c && s.age > 0) &&
        districts.every((z) => Math.abs(c.z - z) > 17);
      if (dodge) goal += c.x > 0 ? -4 : 4;
      for (const m of walkers)
        if (c.z > m.z && c.z < m.z + 12) {
          for (const foot of m.feet) {
            const gap = c.x + bend(c.z) - foot.p.x;
            if (Math.abs(gap) < 3 && foot.p.z < c.z)
              goal += Math.sign(gap) * 3.8;
          }
        }
      for (const [z, s] of barricades)
        if (c.z - z < 24 && c.z - z > -4 && goal * s > -3)
          goal = -s * (4 + c.i * 2.75);
      goal = clamp(goal, -17, 17);
      c.hit -= dt;
      c.v = T.MathUtils.damp(c.v, c.hit > 0 ? 6 : 19 + c.i * 0.39, 4, dt);
      let dx = clamp((goal - c.x) * 4, -16, 16);
      c.x += dt * dx;
      const slope = (bend(c.z - 1) - bend(c.z + 1)) * 0.5;
      let vz =
        Math.sqrt(Math.max(20, c.v * c.v - dx * dx)) / Math.hypot(1, slope);
      for (const z of districts)
        if (c.z - z > 14 && c.z - z < 19 && Math.abs(goal - c.x) > 2)
          vz = Math.min(vz, 1.5);
      c.z -= dt * vz;
      let p = c.mesh.position;
      p.set(c.x + bend(c.z), 1.15 + 0.07 * sin(7 * t + c.i), c.z);
      c.mesh.rotation.set(
        0,
        -Math.atan2(dx + slope * vz, vz),
        dx * 0.018 + Math.max(0, c.hit),
      );
      rotateFans(c.mesh, dt, 1700);
      stamp(shadow, new V(p.x, 0.04, c.z), 1.65, 1, 2.1, 0x050910);
      for (let g of glass)
        if (
          !g.broken &&
          Math.abs(c.z - g.mesh.position.z) < 2 &&
          Math.abs(p.x - g.mesh.position.x) < 3.4
        ) {
          g.broken = true;
          g.mesh.visible = false;
          broken++;
          shower(g.mesh.position, 65, true);
          c.v *= 0.84;
        }
    }
    walkers.forEach((m) => patrol(m, dt));
    for (let j = shots.length - 1; j >= 0; j--) {
      let s = shots[j];
      s.age += dt;
      if (s.age < 0) continue;
      let u = Math.min(1, s.age / s.time);
      function point(v) {
        let p = s.start.clone().lerp(s.end, v);
        if (s.kind === 2) p.y += 6 * sin(PI * v);
        return p;
      }
      let p = point(u);
      bar(
        traces,
        p,
        point(Math.max(0, u - 0.2)),
        s.kind ? 0.18 : 0.052,
        s.kind ? 0.18 : 0.052,
        s.kind ? 0xff6922 : 0xffdd83,
      );
      if (s.kind) {
        stamp(traces, p, 0.4, 0.4, 0.4, 0xfffbcc);
        for (let k = 0; k < 12; k++)
          stamp(
            chips,
            point(Math.max(0, u - k * 0.04)),
            0.34,
            0.34,
            0.34,
            0x788282,
          );
      }
      if (u >= 1) {
        shots.splice(j, 1);
        if (s.kind) shower(p, 38, false);
        let c = s.target;
        if (c.hit <= 0 && c.mesh.position.distanceTo(p) < (s.kind ? 4 : 2)) {
          c.hit = s.kind ? 0.74 : 0.32;
          hits++;
        }
      }
    }
    for (let i = shards.length - 1; i >= 0; i--) {
      let b = shards[i];
      b.life -= dt;
      b.v.y -= 24 * dt;
      b.p.addScaledVector(b.v, dt);
      if (b.p.y < 0 || b.life < 0) {
        shards.splice(i, 1);
        continue;
      }
      if (chips.count < 1700)
        stamp(
          chips,
          b.p,
          0.1,
          b.ice ? 0.36 : 0.15,
          0.07,
          b.ice ? 0xa8e1ed : 0xff9a40,
          b.life * 6,
          i,
        );
    }
    for (let b of [plates, hubs, eyes, traces, chips, shadow]) {
      b.instanceMatrix.needsUpdate = true;
      if (b.instanceColor) b.instanceColor.needsUpdate = true;
    }
    for (let i = 0; i < rainData.length; i += 6) {
      let x = sin(i * 24) * 30,
        y = (3000 + i * 1.77 - (t % 100) * 24) % 27,
        z = sin(i * 871) * 230 - 165;
      x += bend(z);
      rainData.set([x, y, z, x + 0.12, y - 0.86, z], i);
    }
    rainG.attributes.position.needsUpdate = true;
    let finished = cars.filter((c) => c.z <= end).length;
    if (finished === 5 && (delay += dt) > 2) restart();
    return `08  /  SIEGE   ·   ${broken} PANES BROKEN   ·   ${hits} HITS   ·   ${finished}/5 EVACUATED`;
  }
  function view(camera, mode) {
    let c = cars.find((c) => c.z > end) || cars[0];
    if (mode === "bull") {
      let m = walkers.reduce((a, b) =>
        Math.abs(a.z - c.z) < Math.abs(b.z - c.z) ? a : b,
      );
      camera.position
        .copy(m.p)
        .add(new V(8, -2, 13).applyAxisAngle(up, m.angle));
      camera.lookAt(m.p.clone().add(new V(0, -2, 0)));
    } else {
      camera.position.set(bend(c.z + 13) + c.x + 1, 4.1, c.z + 13);
      camera.lookAt(bend(c.z - 6) + c.x, 4, c.z - 6);
    }
  }
  return {
    scene,
    update,
    view,
    restart,
    cars,
    walkers,
    glass,
    barricades,
    bend,
  };
}
