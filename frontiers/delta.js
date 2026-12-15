import * as T from "three";
import { V, random, cos, sin, sm, PI } from "./nature.js";
// An irregular series of basins. Between them channels separate around
// islands, then approach one another to allow a change of tributary.
export function delta(L) {
  const seed = random() * PI * 2,
    knots = [0];
  while (L - knots.at(-1) > 340)
    knots.push(knots.at(-1) + 155 + random() * 109);
  knots.push(L);
  const reaches = knots.slice(1).map((end, i) => ({
    start: knots[i],
    end,
    width: Array.from({ length: 4 }, () => 15 + random() * 16),
    bias: random() * 36 - 18,
    phase: random() * PI * 2,
  }));
  const center = (s) =>
    32 * sin(s * 0.009 + seed) +
    18 * sin(s * 0.021 + seed * 2) +
    8 * sin(s * 0.038 - seed);
  function path(l, s) {
    const r = reaches.find((a) => a.end >= s) || reaches.at(-1),
      u = (s - r.start) / (r.end - r.start),
      split =
        sm(s, r.start + 17, r.start + 69) * (1 - sm(s, r.end - 69, r.end - 17));
    let w = 0;
    for (let i = Math.min(0, l); i < Math.max(0, l); i++) w += r.width[i + 2];
    return (
      center(s) +
      l * 7 * (1 - sm(s, L - 68, L)) +
      split *
        (Math.sign(l) * (w - 7 * Math.abs(l)) +
          r.bias * sin(PI * u) +
          5 * sin(PI * 3 * u + r.phase + l))
    );
  }
  const stations = reaches.flatMap(({ start, end }) => {
    const len = end - start;
    return len > 210
      ? [start + len * 0.32, start + len * 0.69]
      : [start + len * (0.37 + random() * 0.27)];
  });
  return {
    path,
    center,
    stations,
    junctions: knots.slice(1, -1).map((s) => s - 24),
  };
}
export function textures(scene, L) {
  const cache = new Map(),
    owner = new T.Group();
  scene.add(owner);
  owner.dispose = () => cache.forEach((m) => m.dispose());
  function load(name, x = 1, y = 1) {
    if (typeof document === "undefined") return null;
    const key = name + x + "," + y;
    if (cache.has(key)) return cache.get(key);
    const tex = new T.TextureLoader().load("/swamp/" + name);
    tex.wrapS = tex.wrapT = T.MirroredRepeatWrapping;
    tex.repeat.set(x, y);
    tex.anisotropy = 4;
    tex.colorSpace = T.SRGBColorSpace;
    cache.set(key, tex);
    return tex;
  }
  return {
    bark: load("bark.jpg"),
    leaves: load("sprig.png"),
    scales: load("scutes.jpg"),
    soil: load("loam.jpg", 65, (L + 180) / 6),
    timber: load("wood.jpg", 2, 1),
  };
}
export function banks(e, terrain, maps, villages) {
  const { scene, L, center, path } = e;
  const wood = new T.MeshStandardMaterial({
      map: maps.timber,
      roughness: 0.84,
      color: 0x998e78,
    }),
    bark = new T.MeshStandardMaterial({
      map: maps.bark,
      bumpMap: maps.bark,
      bumpScale: 0.21,
    });
  const reed = new T.PlaneGeometry(1, 1, 2, 9),
    p = reed.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const f = p.getY(i) + 0.5;
    p.setXYZ(
      i,
      p.getX(i) * 0.17 * (1 - f ** 2),
      f,
      0.52 * f * f + 0.044 * Math.abs(p.getX(i)),
    );
  }
  reed.computeVertexNormals();
  const grass = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    roughness: 0.84,
  });
  grass.onBeforeCompile = (s) => {
    s.uniforms.breeze = time;
    s.vertexShader =
      "uniform float breeze;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
 transformed.x+=uv.y*uv.y*.075*sin(breeze*1.6+instanceMatrix[3].z*.38+instanceMatrix[3].x*.56);`,
      );
  };
  const time = { value: 0 },
    obj = new T.Object3D(),
    plank = new T.BoxGeometry(),
    piles = new T.CylinderGeometry(0.17, 0.24, 1, 24);
  function batch(geo, mat, n) {
    const m = new T.InstancedMesh(geo, mat, n);
    m.count = 0;
    scene.add(m);
    return (x, y, z, w, h, l, a = 0, b = 0, c = 0, color = 0xffffff) => {
      obj.position.set(x, y, z);
      obj.scale.set(w, h, l);
      obj.rotation.set(a, b, c, "YXZ");
      obj.updateMatrix();
      m.setMatrixAt(m.count, obj.matrix);
      m.setColorAt(m.count++, new T.Color(color));
    };
  }
  const frond = new T.PlaneGeometry(1, 1, 4, 9).translate(0, 0.5, 0),
    v = frond.attributes.position;
  for (let i = 0; i < v.count; i++)
    v.setZ(i, 0.61 * v.getY(i) ** 2 + 0.13 * Math.abs(v.getX(i)));
  frond.computeVertexNormals();
  const shrub = new T.MeshLambertMaterial({
    map: maps.leaves,
    side: T.DoubleSide,
    alphaTest: 0.46,
  });
  for (let row = 0; row < L; row += 100) {
    const blade = batch(reed, grass, 4500),
      fern = batch(frond, shrub, 1600);
    for (let i = 0; i < 175; i++) {
      const s = row + random() * 100,
        x = center(s) + random() * 170 - 85,
        y = terrain(x, s);
      if (y < 0.14) continue;
      const h = 0.8 + random() * 2.65;
      for (let k = 0; k < 9; k++)
        fern(
          x,
          y - 0.22,
          -s,
          h * 0.72,
          h * (1 + random() * 0.49),
          h,
          random() * 0.95,
          k * 2.4 + i,
          0.17 * sin(i),
          k % 2 ? 0xd0d395 : 0x91b27b,
        );
    }
    for (let i = 0; i < 240; i++) {
      const s = row + random() * 100,
        x = center(s) + (random() - 0.5) * 165,
        y = terrain(x, s);
      if (y < -0.54 || y > 4.8) continue;
      const h = 0.64 + random() * 1.9;
      for (let k = 0; k < 17; k++) {
        const a = k * 2.4;
        blade(
          x + 0.48 * sin(a),
          y - 0.24,
          -s + 0.46 * cos(a),
          0.8 + random() * 0.6,
          h * (0.4 + random() * 0.7),
          h,
          0.39 * random(),
          a,
          0,
          [0x607238, 0x879345, 0x394e22, 0x887b3a][k % 4],
        );
      }
    }
    if (row % 400 !== 100) continue;
    // Partly inundated fishing hamlets: slatted walls with open doorways,
    // missing shingles, crooked piles and separate boardwalk planks.
    const { side, s, x } = villages[(row - 100) / 400];
    const board = batch(plank, wood, 1600),
      post = batch(piles, bark, 100);
    for (let j = 0; j < 3; j++) {
      const z = -s + j * 17,
        Y = 1.05 + random() * 1.45;
      for (let n = -11; n <= 11; n++)
        board(x, Y, z + n * 0.61, 13, 0.22, 0.58, 0, 0, 0.012 * sin(n));
      for (const f of [-1, 1])
        for (const d of [-1, 1])
          post(x + f * 4.86, Y, z + d * 4.4, 1.4, 12, 1.4, 0, 0, 0.029 * d);
      if (j === 2 && row % 800 === 100) {
        // Collapsed end of the wharf, just joists, piles and hanging lines.
        for (const f of [-1, 1]) {
          board(x + f * 4.9, Y + 5.55, z, 0.42, 0.46, 9.9, 0.053);
          board(x, Y + 5.55, z + f * 4.42, 10.4, 0.42, 0.44, 0, 0, 0.02 * f);
        }
        for (let k = 0; k < 9; k++)
          board(x, Y + 5.85, z - 4 + k * 0.51, 11, 0.21, 0.49, 0, 0, 0.023 * k);
        for (let n = -3; n <= 3; n++) {
          const line = new T.CatmullRomCurve3([
            new V(x - 4.8, Y + 5.57, z + n),
            new V(x, Y + 2.7 + sin(n), z + n + 0.3),
            new V(x + 4.8, Y + 5.57, z + n),
          ]);
          scene.add(new T.Mesh(new T.TubeGeometry(line, 24, 0.052, 8), bark));
        }
        continue;
      }
      board(x, Y + 7.2, z, 0.32, 0.28, 11.94);
      for (const d of [-1, 1]) {
        for (let k = -9; k <= 9; k++) {
          if (random() > 0.09 && !(d > 0 && Math.abs(k) < 3))
            board(
              x + k * 0.52,
              Y + 2.23,
              z + d * 4.43,
              0.49,
              4.3,
              0.19,
              0,
              0,
              0.012 * cos(k),
              [0xb8ad94, 0x758378, 0x927364][j],
            );
          if (!(d === -side && Math.abs(k) < 4))
            board(x + 4.87 * d, Y + 2.2, z + k * 0.48, 0.19, 4.26, 0.45);
        }
        for (let k = -11; k <= 11; k++)
          if (random() > 0.09)
            board(
              x + d * 2.77,
              Y + 5.73,
              z + k * 0.5,
              6.31,
              0.19,
              0.52,
              0,
              0,
              -d * 0.47,
            );
        // Rafters and ridge cap sit below the uneven roof boards.
        for (const f of [-1, 1]) {
          board(
            x + d * 2.73,
            Y + 5.49,
            z + f * 5.14,
            6.24,
            0.32,
            0.31,
            0,
            0,
            -d * 0.47,
            0xa69e8c,
          );
          board(x + f * 1.57, Y + 2.25, z + d * 4.6, 0.24, 4.41, 0.26);
        }
        for (let n = 0; n < 6; n++)
          board(
            x,
            Y + 4.76 + n * 0.36,
            z + d * 4.45,
            9.36 - n * 1.43,
            0.342,
            0.21,
            0,
            0,
            0,
            0xbab4a7,
          );
        // Weathered shutters and sills opening onto the inlet.
        for (const y of [1.42, 3.38])
          board(x + 4.95 * d, Y + y, z, 0.46, 0.22, 4.21);
        if (d === -side) {
          for (let k = -3; k <= 3; k++)
            for (const y of [0.74, 3.94])
              board(
                x + d * 4.87,
                Y + y,
                z + 0.48 * k,
                0.21,
                y < 1 ? 1.29 : 0.94,
                0.46,
              );
          for (const f of [-1, 1]) {
            for (let n = 0; n < 7; n++)
              board(
                x + d * 5.11,
                Y + 1.69 + n * 0.23,
                z + f * 2.61,
                0.16,
                0.21,
                1.44,
                0.025,
                0.06,
                0,
                0x71897b,
              );
            board(
              x + d * 5.23,
              Y + 2.39,
              z + f * 2.61,
              0.19,
              0.19,
              2.03,
              0.76 * f,
            );
          }
          for (let k = -2; k <= 2; k++)
            board(x + 5.01 * d, Y + 2.41, z + 0.57 * k, 0.1, 1.87, 0.087);
        }
        board(x, Y + 4.43, z + d * 4.45, 10.42, 0.3, 0.27);
        board(x + d * 4.8, Y + 4.4, z, 0.34, 0.34, 9.6);
      }
      e.glow(0xffb253, x - side * 4.98, Y + 2.7, z + 2, 0.19, 0.42, 0.21);
    }
    for (let k = -14; k <= 80; k++) {
      const z = -s + k * 0.51;
      if (random() > 0.07)
        board(
          x - side * 8,
          0.86,
          z,
          3.6,
          0.23,
          0.49,
          0,
          0.04 * sin(k),
          0.048 * cos(k),
        );
      if (k % 8 === 0)
        for (const f of [-1, 1])
          post(x - side * 8 + f * 1.51, -1, z, 1, 6, 1, 0, 0, 0.06 * sin(k));
    }
  }
  // Deadfall built from tapered, irregular spline trunks and snapped branches.
  const models = Array.from({ length: 5 }, () => {
    const root = new T.Group();
    for (let i = 0; i < 4; i++) {
      const z = random() * 5 - 2.5,
        a = i * 2.4,
        line = new T.CatmullRomCurve3(
          i
            ? [
                new V(0, 0, z),
                new V(0.63 * cos(a), 0.63 * sin(a), z + 0.31),
                new V(1.31 * cos(a), 1.31 * sin(a), z + random()),
              ]
            : [
                new V(0, 0, -4),
                new V(0.22, 0.12, -2),
                new V(0, 0, 0),
                new V(-0.13, 0.12, 3.8),
              ],
        );
      const g = new T.TubeGeometry(line, 24, 1, 24),
        p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const f = Math.floor(k / 25) / 24,
          v = line.getPointAt(f),
          q = new V()
            .fromBufferAttribute(p, k)
            .sub(v)
            .multiplyScalar(
              (i ? 0.21 : 0.65) *
                (1 - f * (i ? 0.73 : 0.35)) *
                (1 + 0.08 * sin(((k % 25) * PI) / 3)),
            );
        p.setXYZ(k, ...q.add(v));
      }
      g.computeVertexNormals();
      for (const end of [0, 1]) {
        const cap = new T.Mesh(
          new T.CircleGeometry(
            (i ? 0.21 : 0.65) * (1 - end * (i ? 0.73 : 0.35)),
            24,
          ),
          wood,
        );
        cap.position.copy(line.getPoint(end));
        cap.quaternion.setFromUnitVectors(
          new V(0, 0, 1),
          line.getTangent(end).multiplyScalar(end ? 1 : -1),
        );
        root.add(cap);
      }
      root.add(new T.Mesh(g, bark));
    }
    return root;
  });
  return {
    time,

    log() {
      const o = models[Math.floor(random() * 5)].clone();
      scene.add(o);
      return o;
    },
  };
}
