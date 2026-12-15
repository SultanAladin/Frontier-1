import * as T from "three";
import { wyrm } from "./wyrm.js";
import { rotateFans } from "./vehicle.js";
const V = T.Vector3,
  { sin, cos, PI, random } = Math,
  cream = 0xfff0db,
  rose = 0xee335e,
  choc = 0x442334,
  toast = 0xbe6336,
  gold = 0xffc441,
  green = 0x487456;
const palette = [0x923149, 0x27635d, 0x603450, 0xab5435, 0x334565],
  pick = () => palette[Math.floor(random() * 5)];
export function village({
  scene,
  deck,
  cars,
  box,
  ball,
  pipe,
  tip,
  group,
  part,
  sphere,
}) {
  scene.fog = new T.FogExp2(0xc28b8c, 0.0063);
  // Softbox reflections on the sugar glaze, without a second scene render.
  let pixels = new Uint8Array(256 * 128 * 4);
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 256; x++) {
      const f = y / 128,
        k =
          (y > 74 && y < 85 && x % 93 < 52) ||
          (y > 45 && y < 112 && x % 117 < 7)
            ? 240
            : 0;
      pixels.set(
        [
          Math.min(255, 62 + f * 94 + k),
          Math.min(255, 31 + f * 148 + k),
          Math.min(255, 64 + f * 165 + k),
          255,
        ],
        4 * (256 * y + x),
      );
    }
  let env = new T.DataTexture(pixels, 256, 128);
  env.mapping = T.EquirectangularReflectionMapping;
  env.needsUpdate = true;
  scene.environment = env;
  scene.environmentIntensity = 0.32;
  scene.children.filter((b) => b.isLight).forEach((b) => (b.intensity *= 0.74));
  // A praline merchant district: hand-lettered fascias, patinated metal and amber lanterns.
  scene.background = new T.Color(0x846485);
  const dome = new T.Mesh(
    new T.SphereGeometry(490, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 ray;void main(){vec3 p=normalize(ray);float h=max(p.y,0.);float sun=length(p-normalize(vec3(-.43,.19,-1.)));vec3 c=mix(vec3(.96,.42,.23),vec3(.092,.065,.19),smoothstep(0.,.54,h));c+=vec3(1.,.57,.28)*exp(-sun*5.)+vec3(2.)*(1.-smoothstep(.054,.059,sun));gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  scene.add(dome);
  const bulbs = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 6),
    new T.MeshBasicMaterial({ color: 0xffdc89 }),
    1800,
  );
  bulbs.count = 0;
  scene.add(bulbs);
  function bulb(x, y, z, r) {
    bulbs.setMatrixAt(
      bulbs.count++,
      new T.Matrix4().makeScale(r, r * 1.4, r).setPosition(x, y, z),
    );
  }
  function lamp(x, z) {
    pipe(choc, x, 2.65, z, 0.11, 5.3, 0.11);
    pipe(gold, x, 0.4, z, 0.36, 0.8, 0.36);
    pipe(choc, x, 5.18, z, 0.42, 0.14, 0.42);
    bulb(x, 5.74, z, 0.45);
    tip(choc, x, 6.56, z, 0.68, 0.77, 0.68);
    ball(gold, x, 7, z, 0.13, 0.19, 0.13);
  }
  const signs = [
    "Maison Cacao",
    "Praliné",
    "Nougat & Co.",
    "La Confiserie",
    "Bonbon",
    "Caramel",
    "Le Macaron",
    "Chocolaterie",
  ];
  const labels = [];
  function shop(x, z, yaw, id) {
    if (typeof document === "undefined") return;
    let index = id % signs.length;
    if (!labels[index]) {
      let c = document.createElement("canvas");
      c.width = 768;
      c.height = 144;
      let ctx = c.getContext("2d");
      ctx.fillStyle = "#301b2a";
      ctx.fillRect(0, 0, 768, 144);
      ctx.strokeStyle = "#efb970";
      ctx.lineWidth = 4;
      ctx.strokeRect(8, 8, 752, 128);
      ctx.fillStyle = "#ffde9e";
      ctx.font = "italic bold 77px Georgia";
      ctx.textAlign = "center";
      ctx.fillText(signs[index], 384, 96);
      let map = new T.CanvasTexture(c);
      map.colorSpace = T.SRGBColorSpace;
      labels[index] = new T.MeshBasicMaterial({ map });
    }
    let m = new T.Mesh(new T.PlaneGeometry(9, 1.68), labels[index]);
    m.position.set(x + sin(yaw) * 7.38, 7.32, z + cos(yaw) * 7.38);
    m.rotation.y = yaw;
    scene.add(m);
  }
  function belfry(x, z) {
    for (let k = 0; k < 3; k++) {
      let w = 10 - k * 1.12;
      box(k === 1 ? 0xc6875b : 0x8d4b38, x, 5 + k * 10, z, w, 10, w);
      box(choc, x, 10 + k * 10, z, w + 1, 0.88, w + 1);
      box(gold, x, 10.51 + k * 10, z, w + 1, 0.18, w + 1);
      for (let s of [-1, 1])
        for (let f of [-1, 1])
          pipe(
            cream,
            x + s * w * 0.49,
            5 + k * 10,
            z + f * w * 0.49,
            0.36,
            10,
            0.36,
          );
    }
    for (let i = 0; i < 4; i++) {
      let yaw = (i * PI) / 2;
      function face(a, y, d, w, h, l, c, r = 0) {
        box(
          c,
          x + cos(yaw) * a + sin(yaw) * d,
          y,
          z + cos(yaw) * d - sin(yaw) * a,
          w,
          h,
          l,
          0,
          yaw,
          r,
        );
      }
      for (let n = -1; n <= 1; n++) {
        face(n * 2.25, 15, 4.53, 1.57, 5, 0.3, choc);
        face(n * 2.25, 15, 4.7, 1.16, 4.51, 0.14, 0xffc374);
      }
      for (let j = 0; j < 2; j++)
        pipe(
          j ? cream : gold,
          x + sin(yaw) * (4 + j * 0.21),
          25,
          z + cos(yaw) * (4 + j * 0.21),
          3 - j * 0.23,
          0.3,
          3 - j * 0.23,
          i % 2 ? 0 : PI / 2,
          0,
          i % 2 ? PI / 2 : 0,
        );
      for (let j = 0; j < 12; j++)
        face(
          2.31 * sin((j * PI) / 6),
          25 + 2.31 * cos((j * PI) / 6),
          4.42,
          0.13,
          0.39,
          0.09,
          choc,
          (-j * PI) / 6,
        );
      face(0.46, 25.7, 4.55, 0.18, 1.88, 0.13, choc, -0.58);
      face(-0.92, 25.45, 4.58, 0.14, 2.3, 0.14, choc, 1.12);
    }
    tip(0x285044, x, 36, z, 6.9, 12, 6.9);
    pipe(gold, x, 42, z, 0.13, 6, 0.13);
    ball(gold, x, 45, z, 0.63, 0.75, 0.63);
    shade(x, z, 9, 10);
  }
  box(0x806455, 0, -1, 0, 800, 2, 800);
  const nodes = [],
    links = [],
    edges = [];
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < 5; i++) {
      let id = j * 5 + i;
      nodes.push(
        new V(
          (i - 2) * 45 + random() * 14 - 7,
          0,
          (2 - j) * 45 + random() * 14 - 7,
        ),
      );
      links.push([]);
      for (let n of [i ? id - 1 : -1, j ? id - 5 : -1])
        if (n >= 0) {
          edges.push([n, id]);
          links[id].push(n);
          links[n].push(id);
        }
    }
  const shadow = new T.InstancedMesh(
    new T.CircleGeometry(1, 20).rotateX(-PI / 2),
    new T.MeshBasicMaterial({
      color: 0x802346,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    }),
    300,
  );
  shadow.count = 0;
  shadow.frustumCulled = false;
  scene.add(shadow);
  function shade(x, z, w, d) {
    shadow.setMatrixAt(
      shadow.count++,
      new T.Matrix4().makeScale(w, 1, d).setPosition(x, 0.15, z),
    );
  }
  const bends = new Map();
  for (let [i, j] of edges) {
    const a = nodes[i],
      b = nodes[j],
      d = b.clone().sub(a),
      p = a.clone().lerp(b, 0.5),
      yaw = Math.atan2(d.x, d.z);
    const side = new V(d.z, 0, -d.x).normalize();
    p.addScaledVector(side, random() * 6 - 3);
    bends.set(i * 25 + j, p);
    bends.set(j * 25 + i, p);
    const lane = new T.CatmullRomCurve3([a, p, b]);
    for (let sign of [-1, 1]) {
      let v = p.clone().addScaledVector(side, sign * 7.4);
      lamp(v.x, v.z);
    }
    for (let k = 0; k < 11; k++) {
      let v = lane.getPoint(k / 11),
        w = lane.getPoint((k + 1) / 11),
        q = v.clone().lerp(w, 0.5);
      box(
        0xa0806f,
        q.x,
        0.035,
        q.z,
        13,
        0.07,
        v.distanceTo(w) + 1.2,
        0,
        Math.atan2(w.x - v.x, w.z - v.z),
      );
    }
    for (let k = 0; k < 38; k++) {
      let q = lane.getPoint(random()).addScaledVector(side, random() * 12 - 6);
      ball(
        k % 2 ? 0xb09881 : 0x977764,
        q.x,
        0.07,
        q.z,
        0.42 + random(),
        0.026,
        0.33 + random() * 0.49,
      );
    }
  }
  for (let p of nodes) pipe(0xb49279, p.x, 0.045, p.z, 10, 0.1, 10);
  function tree(x, z) {
    let h = 4 + random() * 4;
    pipe(cream, x, h / 2, z, 0.33, h, 0.33);
    let c = pick();
    for (let j = 0; j < 5; j++)
      ball(
        j % 2 ? c : 0xb45a69,
        x + sin(j * 5) * 1.43,
        h + j * 0.59,
        z + cos(j * 5) * 1.36,
        2.43,
        2.39,
        2.37,
      );
    shade(x, z, 3.8, 3);
  }
  function pop(x, z) {
    let c = pick();
    pipe(cream, x, 3, z, 0.2, 6, 0.2);
    ball(c, x, 6, z, 1.76, 1.76, 0.46);
    for (let j = 0; j < 26; j++) {
      let a = j * 0.48;
      ball(
        cream,
        x + cos(a) * j * 0.06,
        6 + sin(a) * j * 0.06,
        z + 0.43,
        0.16,
        0.16,
        0.16,
      );
    }
  }
  function cottage(x, z, yaw, id) {
    let h = 9.6 + (id % 3) * 2.4,
      roof = palette[id % 5],
      wall = id % 3 === 0 ? 0xdeaa79 : 0xac6444,
      C = cos(yaw),
      S = sin(yaw);
    const rect = (c, a, b, d, w, l, r, tilt = 0) =>
      box(c, x + C * a + S * d, b, z + C * d - S * a, w, l, r, tilt, yaw);
    const dot = (c, a, b, d, w, l = w, r = w) =>
      ball(c, x + C * a + S * d, b, z + C * d - S * a, w, l, r, 0, yaw);
    shade(x + 1, z - 1, 12, 11);
    shop(x, z, yaw, id);
    for (let j = 0; j < 3; j++)
      rect(j === 1 ? gold : choc, 0, 6.03 + j * 0.18, 0, 14.48, 0.17, 13.6);
    if (h > 10)
      for (let side of [-1, 1])
        for (let n = -1; n <= 1; n++) {
          rect(choc, n * 4.4, 9.7, 6.62 * side, 2.53, 3.18, 0.33);
          rect(0xffc676, n * 4.4, 9.7, 6.84 * side, 2.1, 2.8, 0.18);
          rect(choc, n * 4.4, 9.7, 7 * side, 0.16, 2.81, 0.12);
          rect(choc, n * 4.4, 10, 7 * side, 2.14, 0.17, 0.12);
          rect(choc, n * 4.4, 8.23, 7.45 * side, 3.43, 0.22, 1.92);
          rect(gold, n * 4.4, 9.21, 8.33 * side, 3.4, 0.12, 0.13);
          for (let k = -3; k <= 3; k++)
            rect(choc, n * 4.4 + k * 0.51, 8.72, 8.33 * side, 0.08, 1, 0.08);
        }
    rect(wall, 0, h / 2, 0, 14, h, 13);
    rect(choc, 0, 0.53, 0, 14.5, 0.91, 13.5);
    rect(cream, 0, 1, 0, 14.6, 0.24, 13.6);
    for (let s of [-1, 1]) {
      for (let f of [-1, 1]) {
        for (let k = 0; k < 9; k++)
          dot(
            k % 2 ? roof : cream,
            6.92 * s,
            1 + (k * (h - 1)) / 9,
            6.4 * f,
            0.61,
            0.72,
            0.61,
          );
        rect(choc, 4.33 * s, 3.98, 6.59 * f, 3.29, 3.7, 0.27);
        rect(0xffdd70, 4.33 * s, 3.98, 6.83 * f, 2.7, 3.07, 0.21);
        rect(cream, 4.33 * s, 3.98, 7 * f, 3.3, 0.24, 0.2);
        rect(cream, 4.33 * s, 3.98, 7 * f, 0.25, 3.58, 0.22);
        rect(choc, 4.33 * s, 2, 7 * f, 3.8, 0.72, 0.93);
        for (let k = -2; k <= 2; k++)
          dot(k % 2 ? green : roof, 4.33 * s + k * 0.64, 2.57, 7.35 * f, 0.38);
        rect(cream, 4.33 * s, 5.99, 6.9 * f, 3.83, 0.31, 0.89);
      }
      for (let k = -1; k <= 1; k++) {
        rect(choc, 7 * s, 4.3, k * 3.87, 0.25, 3.26, 2.58);
        rect(0xffdc78, 7.2 * s, 4.3, k * 3.87, 0.21, 2.81, 2.12);
        rect(cream, 7.33 * s, 4.3, k * 3.87, 0.2, 0.21, 2.7);
        rect(cream, 7.33 * s, 4.3, k * 3.87, 0.2, 3, 0.18);
      }
    }
    rect(choc, 0, 2, 6.75, 3.82, 4, 0.53);
    dot(choc, 0, 4, 6.78, 1.91, 1.91, 0.31);
    rect(roof, 0, 2, 7.07, 3.14, 4, 0.2);
    dot(roof, 0, 4, 7.08, 1.57, 1.54, 0.14);
    dot(gold, 1, 2.2, 7.26, 0.22);
    dot(cream, 0, 4.2, 7.22, 0.76, 0.76, 0.09);
    dot(0x6eddec, 0, 4.2, 7.32, 0.54, 0.54, 0.08);
    for (let j = 0; j < 3; j++)
      rect(
        j % 2 ? cream : toast,
        0,
        0.22 + j * 0.28,
        8.7 - j * 0.58,
        5.54 - j * 0.4,
        0.4,
        1.6,
      );
    for (let j = -4; j <= 4; j++)
      rect(j % 2 ? cream : roof, j * 0.58, 5.76, 7.57, 0.58, 0.32, 2.61, 0.27);
    if (id % 3 === 0) {
      tip(roof, x, h + 5, z, 11.65, 11, 11.65);
      for (let j = 0; j < 4; j++)
        pipe(cream, x, h + 1 + j * 2, z, 10 - j * 2, 0.47, 10 - j * 2);
      ball(rose, x, h + 10.73, z, 1.53, 1.55, 1.53);
    } else {
      for (let s of [-1, 1]) {
        rect(choc, 0, h + 2.83, s * 4.16, 16.8, 0.85, 10.69, s * 0.68);
        for (let k = 0; k < 6; k++) {
          let d = s * (8 - k * 1.41),
            y = h + 0.16 + k * 1.14;
          for (let j = -5; j <= 5; j++) {
            rect(
              k % 2 ? roof : choc,
              j * 1.49,
              y,
              d,
              1.46,
              0.53,
              2.44,
              s * 0.68,
            );
            if (k === 0 || k === 5)
              dot(
                cream,
                j * 1.49,
                y + 0.21,
                d,
                0.99,
                0.64 + random() * 0.89,
                1.02,
              );
          }
          rect(wall, 0, y - 0.21, 0, 13.87, 1.19, Math.abs(d) * 1.78);
        }
      }
      rect(choc, 4, h + 5, -2, 2, 5, 2);
      rect(cream, 4, h + 7.53, -2, 2.73, 0.62, 2.73);
    }
    for (let k = 0; k < 28; k++) {
      let a = (k * PI) / 14;
      dot(
        cream,
        7 * Math.sign(cos(a)) * Math.abs(cos(a)) ** 0.43,
        h,
        6.6 * Math.sign(sin(a)) * Math.abs(sin(a)) ** 0.43,
        1,
        0.7 + random() * 1.28,
        1,
      );
    }
    for (let side of [-1, 1]) {
      for (let k = 0; k < 6; k++)
        rect(
          k % 2 ? cream : roof,
          side * (4 + k * 1.12),
          1.13,
          11,
          0.61,
          2.26,
          0.45,
        );
      rect(choc, side * 6.8, 1, 11, 6.35, 0.27, 0.3);
    }
  }
  let id = 0;
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      let n = j * 5 + i,
        p = new V();
      for (let k of [n, n + 1, n + 5, n + 6]) p.addScaledVector(nodes[k], 0.25);
      let x = p.x,
        z = p.z;
      if (id === 6) belfry(x, z);
      else if (id === 5 || id === 10) {
        pipe(cream, x, 0.6, z, 8, 1.2, 8);
        pipe(0x4accdc, x, 1.25, z, 7, 0.25, 7);
        for (let k = 0; k < 5; k++)
          ball(
            k % 2 ? cream : rose,
            x,
            2 + k * 1.61,
            z,
            4 - k * 0.64,
            1.81,
            4 - k * 0.64,
          );
      } else cottage(x, z, ((id % 4) * PI) / 2, id);
      // Marzipan gardens, fruit stalls and strings of pennants around the squares.
      pipe(id % 2 ? 0x96d996 : 0x95deb4, x, 0.03, z, 14, 0.15, 14);
      if (id === 6) belfry(x, z);
      else if (id === 5 || id === 10) {
        for (let s of [-1, 1]) {
          let a = x + s * 10;
          box(choc, a, 1, z, 3.2, 2, 8);
          for (let f of [-1, 1]) pipe(gold, a, 3, z + 3 * f, 0.15, 6, 0.15);
          for (let k = -4; k <= 4; k++) {
            box(k % 2 ? rose : cream, a, 5.4, z + k, 5, 0.5, 1.01);
            ball(pick(), a, 2.34, z + k * 0.82, 0.52, 0.49, 0.48);
          }
        }
      }
      for (let k = 0; k < 20; k++) {
        let a = k * 0.314;
        ball(
          k % 4 ? green : pick(),
          x + 12 * sin(a),
          0.45,
          z + 12 * cos(a),
          1.2,
          0.7 + random(),
          1.1,
        );
      }
      if (id % 2 === 0) {
        let a = nodes[n + 1].clone(),
          b = nodes[n + 6].clone();
        a.x -= 8;
        b.x -= 8;
        for (const p of [a, b]) pipe(choc, p.x, 6.5, p.z, 0.14, 13, 0.14);
        let previous;
        for (let k = 0; k <= 16; k++) {
          const q = a.clone().lerp(b, k / 16);
          q.y = 9.8 + 3 * (k / 8 - 1) ** 2;
          if (previous) {
            let d = q.clone().sub(previous),
              mid = q.clone().lerp(previous, 0.5);
            box(
              choc,
              mid.x,
              mid.y,
              mid.z,
              0.095,
              0.095,
              d.length(),
              -Math.asin(d.y / d.length()),
              Math.atan2(d.x, d.z),
            );
          }
          bulb(q.x, q.y - 0.39, q.z, 0.24);
          pipe(choc, q.x, q.y - 0.13, q.z, 0.045, 0.38, 0.045);
          previous = q;
        }
      }
      tree(x + 11, z - 10);
      if (id % 4 === 0) pop(x - 11, z + 9);
      else lamp(x - 11, z + 9);
      id++;
    }
  for (let i = 0; i < 32; i++) {
    let a = (i * PI) / 16,
      x = (138 + random() * 12) * sin(a),
      z = 144 * cos(a);
    cottage(x, z, a + PI, i);
    tree(x + 11, z);
    for (let j = 0; j < 6; j++)
      ball(
        j % 2 ? 0xe9a6ad : 0xffc79e,
        195 * sin(a) + random() * 21,
        12 + random() * 40,
        195 * cos(a),
        24,
        21,
        26,
      );
  }
  const end = nodes[22];
  for (let s of [-1, 1])
    for (let k = 0; k < 12; k++)
      pipe(
        k % 2 ? cream : rose,
        end.x + 8 * s,
        1 + k * 1.5,
        end.z,
        1.27,
        1.6,
        1.27,
      );
  for (let k = 0; k <= 26; k++) {
    let a = (k * PI) / 26;
    ball(
      k % 2 ? gold : cream,
      end.x + 8 * cos(a),
      17.5 + 8 * sin(a),
      end.z,
      1.45,
      1.45,
      1.45,
    );
  }
  const beacon = new T.Mesh(
    new T.CylinderGeometry(0.51, 1.15, 102),
    new T.MeshBasicMaterial({
      color: 0xffed73,
      transparent: true,
      opacity: 0.75,
    }),
  );
  beacon.position.copy(end).y = 51;
  scene.add(beacon);
  const dragon = wyrm(scene);
  let t = 0,
    wait = 0,
    hits = 0,
    focus = 0;
  // Re-plan at each plaza: prefer unvisited streets and move away from the dragon.
  function choose(c) {
    let best = Infinity,
      next;
    for (let j of links[c.node]) {
      let d = nodes[j].distanceTo(end),
        threat = nodes[j].distanceTo(dragon.root.position);
      let score =
        d + random() * 66 + 90 * c.visits[j] + Math.max(0, 56 - threat) * 1.6;
      if (c.steps > 10) score = d;
      if (j === 22) score = -1;
      if (score < best) {
        best = score;
        next = j;
      }
    }
    c.visits[c.node]++;
    c.steps++;
    let start = c.mesh.position.clone(),
      stop = nodes[next].clone().setY(1.3);
    if (next !== 22) {
      stop.x += random() * 6 - 3;
      stop.z += random() * 6 - 3;
    }
    let mid = bends
      .get(c.node * 25 + next)
      .clone()
      .setY(1.3);
    mid.x += random() * 3 - 1.5;
    mid.z += random() * 3 - 1.5;
    c.curve = new T.CatmullRomCurve3([start, mid, stop]);
    c.length = c.curve.getLength();
    c.next = next;
    c.u = 0;
  }
  function reset() {
    t = wait = hits = focus = 0;
    for (let c of cars) {
      c.node = [2, 1, 3, 0, 4][c.i];
      c.mesh.position.copy(nodes[c.node]).y = 1.3;
      c.visits = Array(25).fill(0);
      c.steps = c.hit = 0;
      c.singed = c.home = false;
      c.mesh.visible = true;
      choose(c);
    }
    dragon.animate(0, 0, cars);
  }
  reset();
  const base = shadow.count;
  function update(dt) {
    t += dt;
    shadow.count = base;
    dragon.animate(t, dt, cars);
    let home = 0;
    for (let c of cars) {
      if (c.home) {
        home++;
        continue;
      }
      c.hit -= dt;
      if (c.singed && c.hit <= 0) {
        hits++;
        c.hit = 1.5;
      }
      c.singed = false;
      c.u = Math.min(1, c.u + (dt * (c.hit > 0 ? 5 : 13)) / c.length);
      let p = c.curve.getPointAt(c.u);
      c.mesh.position.copy(p);
      let q = new T.Quaternion().setFromUnitVectors(
        new V(0, 0, -1),
        c.curve.getTangentAt(c.u),
      );
      c.mesh.quaternion.rotateTowards(q, dt * 5);
      rotateFans(c.mesh, dt, 1340);
      shade(p.x, p.z, 1.65, 2);
      if (c.u >= 1) {
        c.node = c.next;
        if (c.node === 22) {
          c.home = true;
          c.mesh.visible = false;
        } else choose(c);
      }
    }
    shadow.instanceMatrix.needsUpdate = true;
    if (home === 5 && (wait += dt) > 3) reset();
    return `12 / SUGARFALL   ·   ${hits} SCORCHED   ·   ${home}/5 AT THE GOLDEN ARCH`;
  }
  function view(camera, mode) {
    if (mode === "bull") {
      const [p, from] = dragon.view(focus);
      camera.position.copy(from);
      camera.lookAt(p);
    } else if (mode === "car") {
      let c = cars.find((c) => !c.home) || cars[0];
      camera.position
        .copy(c.mesh.position)
        .add(new V(0, 6, 11).applyQuaternion(c.mesh.quaternion));
      camera.lookAt(c.mesh.position);
    } else {
      camera.position.set(-19, 39, 63);
      camera.lookAt(0, 19, 0);
    }
  }
  return {
    scene,
    update,
    reset,
    view,
    cycle() {
      focus++;
    },
    cars,
    dragon,
    nodes,
  };
}
