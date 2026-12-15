import * as T from "three";
const V = T.Vector3,
  { sin, cos, PI } = Math,
  tau = PI * 2,
  up = new V(0, 1, 0),
  front = new V(0, 0, -1);
// Candy shell: a clear specular layer over a backlit fruit-coloured core.
function jelly(color) {
  let mat = new T.MeshPhysicalMaterial({
    color,
    roughness: 0.17,
    clearcoat: 1,
    clearcoatRoughness: 0.115,
    ior: 1.46,
    sheen: 0.21,
    sheenColor: new T.Color(0xffd69d),
  });
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      "#include <opaque_fragment>",
      `float rim=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),2.5);
 outgoingLight+=diffuseColor.rgb*(.11+rim*.78)+vec3(1.,.33,.19)*rim*.16;
 #include <opaque_fragment>`,
    );
  };
  return mat;
}
const ruby = jelly(0xc91244),
  cherry = jelly(0xf32952),
  honey = jelly(0xffad0b),
  apple = jelly(0x11aa67),
  dark = jelly(0x4a082a),
  ivory = jelly(0xffec99),
  black = jelly(0x110921);
const orb = new T.SphereGeometry(1, 28, 18);
function group(parent, x = 0, y = 0, z = 0) {
  let g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function mesh(parent, geo, mat) {
  let m = new T.Mesh(geo, mat);
  parent.add(m);
  return m;
}
function oval(parent, mat, x, y, z, w, h, l, tilt = 0) {
  let m = mesh(parent, orb, mat);
  m.scale.set(w, h, l);
  m.position.set(x, y, z);
  m.rotation.x = tilt;
  return m;
}
function surface(n, m) {
  let g = new T.BufferGeometry(),
    idx = [];
  g.setAttribute(
    "position",
    new T.BufferAttribute(new Float32Array((n + 1) * (m + 1) * 3), 3),
  );
  for (let j = 1; j <= m; j++)
    for (let i = 1; i <= n; i++) {
      let a = j * (n + 1) + i;
      idx.push(a - n - 2, a - n - 1, a, a - n - 2, a, a - 1);
    }
  g.setIndex(idx);
  return g;
}
function update(g) {
  g.attributes.position.needsUpdate = true;
  g.computeVertexNormals();
}
function thorn(parent, mat, pts, r) {
  let c = new T.CatmullRomCurve3(pts.map((p) => new V(...p))),
    g = new T.TubeGeometry(c, 18, r, 10),
    a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    let u = Math.floor(i / 11) / 18;
    a.setXYZ(
      i,
      ...new V().fromBufferAttribute(a, i).lerp(c.getPointAt(u), u ** 1.25),
    );
  }
  update(g);
  return mesh(parent, g, mat);
}
// Sculpt transverse sections from the nose back towards the neck. The lip
// follows its own contour instead of mirroring the top of the cranium.
function sculpt(parent, mat, sections, detail = () => 0) {
  const splines = [0, 1].map(
    (i) =>
      new T.CatmullRomCurve3(
        sections.map((row) => new V(...row.slice(i * 3, i * 3 + 3))),
        false,
        "catmullrom",
        0.4,
      ),
  );
  const g = surface(80, 72),
    pos = g.attributes.position;
  for (let j = 0; j <= 72; j++) {
    const { x: z, y: w, z: floor } = splines[0].getPoint(j / 72),
      { x: roof, y: rim, z: power } = splines[1].getPoint(j / 72);
    for (let i = 0; i <= 80; i++) {
      const a = (tau * i) / 80,
        u = sin(a),
        v = cos(a),
        x = w * Math.sign(v) * Math.abs(v) ** power;
      const y =
        rim +
        (u > 0 ? roof - rim : rim - floor) *
          Math.sign(u) *
          Math.abs(u) ** power;
      pos.setXYZ(j * 81 + i, x, y + detail(x, y, z, u), z);
    }
  }
  update(g);
  return mesh(parent, g, mat);
}
function patch(parent, mat, fn, n = 32, m = 16) {
  const g = surface(n, m);
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++)
      g.attributes.position.setXYZ(j * (n + 1) + i, ...fn(i / n, j / m));
  update(g);
  return mesh(parent, g, mat);
}
function crown(head) {
  const glaze = ruby.clone();
  glaze.side = T.DoubleSide;
  const shadow = dark.clone();
  shadow.side = T.DoubleSide;
  const amber = honey.clone();
  amber.side = T.DoubleSide;
  const ink = black.clone();
  ink.side = T.DoubleSide;
  const eyes = [];
  sculpt(
    head,
    ruby,
    [
      [-4.54, 0, -0.31, -0.28, -0.29, 0.8],
      [-4.42, 0.63, -0.34, 0.24, -0.09, 0.78],
      [-4.12, 1.03, -0.29, 0.61, 0.06, 0.72],
      [-3.67, 1.22, -0.26, 0.81, 0.14, 0.69],
      [-3.12, 1.09, -0.34, 0.76, 0.12, 0.72],
      [-2.46, 1.02, -0.27, 0.89, 0.16, 0.76],
      [-1.95, 1.17, -0.22, 1.14, 0.25, 0.81],
      [-1.34, 1.49, -0.31, 1.55, 0.38, 0.88],
      [-0.58, 1.83, -0.68, 1.71, 0.34, 0.85],
      [0.21, 1.93, -1.04, 1.65, 0.16, 0.87],
      [1.14, 1.54, -1.22, 1.27, 0.15, 0.93],
      [1.97, 0.85, -0.69, 0.81, 0.1, 0.94],
      [2.34, 0.02, 0.02, 0.06, 0.04, 1],
    ],
    (x, y, z, u) =>
      u > 0
        ? (0.14 * Math.exp(-x * x * 5) -
            0.19 *
              Math.exp(-((Math.abs(x) - 1.15) ** 2 + (z + 1.32) ** 2) * 4)) *
          u
        : 0,
  );
  const jaw = group(head, 0, -0.46, -0.55);
  sculpt(jaw, cherry, [
    [-3.84, 0, -0.18, -0.13, -0.15, 0.8],
    [-3.65, 0.72, -0.45, 0.13, -0.05, 0.78],
    [-3.21, 1.11, -0.61, 0.18, -0.07, 0.68],
    [-2.44, 1, -0.51, 0.12, -0.1, 0.75],
    [-1.61, 0.97, -0.55, 0.16, -0.11, 0.69],
    [-0.75, 1.18, -0.66, 0.2, -0.13, 0.74],
    [0.12, 1.41, -0.58, 0.39, -0.09, 0.85],
    [0.89, 0.18, -0.23, 0.12, 0, 0.9],
  ]);
  patch(jaw, shadow, (u, v) => [
    (u - 0.5) * 2.05 * sin(PI * v) ** 0.34,
    0.22 - 0.04 * sin(PI * v),
    -3.72 + v * 4,
  ]);
  patch(jaw, glaze, (u, v) => [
    (u - 0.5) * 1.26 * sin(PI * v) ** 0.47,
    0.23 +
      0.19 * sin(PI * u) * sin(PI * v) -
      0.06 * Math.exp(-120 * (u - 0.5) ** 2),
    -3.36 + v * 3.42,
  ]);
  for (const s of [-1, 1]) {
    // Almond-shaped cornea with upswept outer canthus and an inset slit pupil.
    const eye = group(head, s * 1.35, 0.65, -1.44);
    eyes.push(eye);
    const lens = (x, y, depth) => [
      s * (0.48 * x + 0.78 * depth),
      y + 0.19 * x,
      0.52 * x - 0.63 * depth,
    ];
    const lid = (u, v) => {
      const x = 2 * u - 1;
      return lens(
        x,
        0.41 * sin(PI * u) ** 0.76 * (2 * v - 1),
        0.15 + 0.23 * sin(PI * u) * sin(PI * v),
      );
    };
    patch(eye, shadow, (u, v) =>
      lens((2 * u - 1) * 1.14, 0.51 * sin(PI * u) ** 0.72 * (2 * v - 1), 0.13),
    );
    patch(eye, amber, lid);
    patch(eye, ink, (u, v) => {
      const x = 0.095 * sin(v * PI) * (2 * u - 1);
      const q = lid(0.46 + x, 0.07 + 0.86 * v);
      q[2] -= 0.025;
      return q;
    });
    patch(eye, ivory.clone(), (u, v) => {
      const q = lid(0.34 + 0.11 * u, 0.69 + 0.13 * sin(u * PI) * (2 * v - 1));
      q[2] -= 0.042;
      return q;
    }).material.side = T.DoubleSide;
    for (const d of [-1, 1])
      patch(eye, glaze, (u, v) =>
        lens(
          (2 * u - 1) * (1 + 0.19 * v),
          d * (0.4 + 0.29 * v) * sin(PI * u) ** 0.7,
          0.16 + sin(PI * u) * (0.14 * sin(PI * v) - 0.31 * v * v),
        ),
      );
    thorn(
      head,
      cherry,
      [
        [s * 0.54, 0.89, -2.16],
        [s * 1.23, 1.21, -1.53],
        [s * 1.87, 1.36, -0.64],
        [s * 2.16, 1.41, 0.48],
      ],
      0.26,
    );
    // Raised curling nares and a recessed dark opening.
    const naris = (a, r, h) => [
      s * (0.64 + 0.23 * cos(a) * r),
      0.78 + 0.115 * sin(a) * r + 0.09 * h,
      0.29 * sin(a) * r - 3.85 - 0.1 * h,
    ];
    patch(head, ink, (u, v) => naris(tau * u, v, 0.79));
    patch(head, glaze, (u, v) =>
      naris(tau * u, 0.83 + 0.78 * v, 0.72 + sin(v * PI) - 5.6 * v * v),
    );
    for (let j = 0; j < 4; j++) {
      const z = -0.98 + 0.46 * j;
      patch(
        head,
        j % 2 ? glaze : amber,
        (u, v) => [
          s *
            (1.43 +
              0.22 * j -
              0.063 * j * j +
              0.41 * sin(PI * u) * sin(PI * v) +
              0.27 * v),
          0.19 - 0.76 * u + 0.48 * v + 0.25 * j,
          z + v * (0.99 + 0.35 * sin(PI * u)) + 0.35 * u,
        ],
        18,
        10,
      );
    }
    thorn(
      head,
      honey,
      [
        [s * 0.95, 1, 0.19],
        [s * 1.57, 1.65, 1.13],
        [s * 2.01, 1.9, 2.89],
        [s * 2.24, 2.61, 4.36],
      ],
      0.56,
    );
    for (let j = 0; j < 3; j++)
      thorn(
        head,
        j === 0 ? honey : apple,
        [
          [s * 1.14, 0.32 - j * 0.51, 0.05],
          [s * 1.98, 0.42 - j * 0.64, 0.69],
          [s * (2.81 - j * 0.24), 0.91 - j * 0.93, 2.22],
        ],
        0.43,
      );
    for (let j = 0; j < 9; j++) {
      let x = s * (0.84 - 0.047 * Math.max(0, j - 6) ** 2),
        z = -1.05 - j * 0.374,
        len = j === 6 ? 1.07 : 0.5 + 0.17 * (j % 2);
      thorn(
        head,
        ivory,
        [
          [x, 0.12, z],
          [x, -0.42, z],
          [x * 0.93, -len, z + 0.11],
        ],
        0.142,
      );
      thorn(
        jaw,
        honey,
        [
          [x, -0.19, z + 0.65],
          [x, 0.23, z + 0.68],
          [x * 0.95, 0.53, z + 0.8],
        ],
        0.13,
      );
    }
  }
  thorn(
    head,
    honey,
    [
      [0, 1.13, -0.37],
      [0, 1.94, 0.45],
      [0, 2.1, 1.92],
    ],
    0.4,
  );
  jaw.userData.eyes = eyes;
  return jaw;
}
function wing(root, s) {
  const shoulder = group(root, s * 1.66, 1, 0),
    elbow = group(shoulder, s * 5.6, 1.5, 1.82),
    wrist = group(elbow, s * 5.2, 2.5, -5.2);
  thorn(
    shoulder,
    ruby,
    [
      [0, 0, 0],
      [s * 3, 1.2, 1.13],
      [s * 6.1, 1.6, 1.87],
    ],
    0.95,
  );
  thorn(
    elbow,
    honey,
    [
      [0, 0, 0],
      [s * 2.51, 1.38, -2.4],
      [s * 5.73, 2.64, -5.66],
    ],
    0.55,
  );
  oval(wrist, honey, 0, 0, 0, 0.64, 0.67, 0.65);
  thorn(
    wrist,
    honey,
    [
      [0, 0, 0],
      [s * 0.16, 0.68, -1.16],
      [s * 0.7, 0.63, -2.53],
    ],
    0.34,
  );
  const ends = [
    [15, 1, -2],
    [14, -1, 4.8],
    [11, -2, 11.6],
    [6, -3, 16],
    [0.8, -4.7, 18],
  ].map(([x, y, z]) => new V(s * x, y, z));
  const membranes = [jelly(0x10ba79), jelly(0xd41142)];
  for (const m of membranes) m.side = T.DoubleSide;
  const panels = ends.map((_, i) => {
    let m = mesh(root, surface(16, 14), membranes[i === 0 ? 0 : 1]);
    m.frustumCulled = false;
    return m.geometry;
  });
  const ribs = ends.map(() => {
    let m = mesh(root, surface(8, 20), honey);
    m.frustumCulled = false;
    return m.geometry;
  });
  const web = mesh(root, surface(14, 14), membranes[1]);
  web.frustumCulled = false;
  return function flap(phase, power, bank) {
    let lift = sin(phase),
      recover = Math.max(0, cos(phase));
    shoulder.rotation.z =
      s * (0.16 + 0.61 * power * lift * (1 - 0.23 * s * bank)) - bank * 0.19;
    elbow.rotation.z = s * (0.21 * power * sin(phase - 0.78) - 0.11);
    elbow.rotation.y =
      -s * (0.36 * recover * power + 0.29 * Math.max(0, s * bank));
    wrist.rotation.z = s * (0.42 * power * sin(phase - 1.15) - 0.11);
    wrist.rotation.x = 0.2 * power * cos(phase - 1.18) - s * bank * 0.19;
    wrist.rotation.y = -s * (0.29 * power * recover);
    wrist.updateWorldMatrix(true, false);
    const transform = root.matrixWorld
        .clone()
        .invert()
        .multiply(wrist.matrixWorld),
      p = new V().applyMatrix4(transform),
      tips = ends.map((v) => v.clone().applyMatrix4(transform));
    tips.push(new V(s * 0.57, 0.13, 9.8));
    function ray(i, u) {
      let q = p.clone().lerp(tips[i], u);
      q.y += sin(PI * u) * (i === 0 ? 2 : 1.2);
      q.z -= sin(PI * u) * 1.65;
      return q;
    }
    // Span the wing root between the moving humerus, elbow, wrist and flank.
    const joint = new V()
      .setFromMatrixPosition(elbow.matrixWorld)
      .applyMatrix4(root.matrixWorld.clone().invert());
    for (let j = 0; j <= 14; j++) {
      let u = j / 14,
        outer = ray(5, u),
        inner =
          u < 0.5
            ? p.clone().lerp(joint, u * 2)
            : joint.clone().lerp(shoulder.position, u * 2 - 1);
      for (let k = 0; k <= 14; k++) {
        let q = inner.clone().lerp(outer, k / 14);
        q.y += sin((k * PI) / 14) * u * 0.62;
        web.geometry.attributes.position.setXYZ(j * 15 + k, ...q);
      }
    }
    update(web.geometry);
    panels.forEach((g, i) => {
      for (let j = 0; j <= 14; j++) {
        let u = j / 14,
          a = ray(i, u),
          b = ray(i + 1, u);
        for (let k = 0; k <= 16; k++) {
          let v = k / 16,
            q = a.clone().lerp(b, v),
            scallop = sin(PI * v);
          q.lerp(p, scallop * 0.205 * u ** 3);
          q.y += scallop * u * (0.66 + power * sin(phase - 1.6));
          g.attributes.position.setXYZ(j * 17 + k, ...q);
        }
      }
      update(g);
      const r = ribs[i];
      for (let j = 0; j <= 20; j++) {
        let u = j / 20,
          a = ray(i, u),
          radius = (0.34 - 0.16 * u) * (1 - u ** 6);
        for (let k = 0; k <= 8; k++) {
          let angle = (k * PI) / 4;
          r.attributes.position.setXYZ(
            j * 9 + k,
            a.x + radius * cos(angle) * sin(i * 0.36),
            a.y + radius * sin(angle),
            a.z + radius * cos(angle) * cos(i * 0.36) * -s,
          );
        }
      }
      update(r);
    });
  };
}
// Sweep asymmetric sections along a curved bone chain. Carry the transverse
// axis forward so the skin doesn't roll over at the elbow or hock.
function contour(parent, material, segments, sides = 24) {
  const g = surface(sides, segments),
    attr = g.attributes.position;
  const m = mesh(parent, g, material);
  m.frustumCulled = false;
  return (rows) => {
    const path = new T.CatmullRomCurve3(
      rows.map((r) => r[0]),
      false,
      "catmullrom",
      0.36,
    );
    const widths = new T.CatmullRomCurve3(
      rows.map((r) => new V(r[1], r[2], r[3] || 0)),
      false,
      "catmullrom",
      0.36,
    );
    const across = new V(1, 0, 0),
      depth = new V(),
      q = new V();
    for (let i = 0; i <= segments; i++) {
      const u = i / segments,
        p = path.getPoint(u),
        t = path.getTangent(u),
        r = widths.getPoint(u);
      depth.crossVectors(t, across).normalize();
      across.crossVectors(depth, t).normalize();
      for (let j = 0; j <= sides; j++) {
        const a = (tau * j) / sides,
          h = sin(a),
          w = cos(a);
        q.copy(p)
          .addScaledVector(across, w * r.x * (1 + r.z * h))
          .addScaledVector(depth, h * r.y * (1 + 0.052 * cos(4 * a)));
        attr.setXYZ(i * (sides + 1) + j, ...q);
      }
    }
    update(g);
    // Weld the shading across the longitudinal seam.
    const normals = g.attributes.normal;
    for (let i = 0; i <= segments; i++) {
      const j = i * (sides + 1);
      q.fromBufferAttribute(normals, j)
        .add(new V().fromBufferAttribute(normals, j + sides))
        .normalize();
      normals.setXYZ(j, ...q);
      normals.setXYZ(j + sides, ...q);
    }
    return g;
  };
}
function sculptLeg(thigh, shin, paw, s, rear) {
  const shell = ruby.clone();
  shell.color.set(0xffffff);
  shell.vertexColors = true;
  const sweep = contour(thigh, shell, 52),
    digits = [];
  const muscle = rear ? 1.18 : 1;
  const paint = [];
  for (let i = 0; i <= 52; i++) {
    const mix = T.MathUtils.smoothstep(i, 19, 29),
      c = ruby.color.clone().lerp(apple.color, mix);
    for (let j = 0; j <= 24; j++) {
      const a = (tau * j) / 24;
      paint.push(
        ...c
          .clone()
          .multiplyScalar(
            0.91 + 0.12 * cos(3 * a + i * 0.14) + 0.07 * cos(6 * a),
          ),
      );
    }
  }
  // Knuckles narrow into recurved, laterally flattened blades. The inner
  // digit opposes the front three instead of pointing straight ahead.
  for (const k of [-1, 0, 1, 2]) {
    const back = k === 2,
      side = back ? -s : k,
      length = back ? 0.73 : k === 0 ? 1.12 : 0.94;
    const toe = group(
      paw,
      side * (back ? 0.47 : 0.52),
      -0.07,
      back ? 0.16 : -0.44,
    );
    toe.scale.setScalar(length);
    digits.push({ toe, side, back });
    contour(
      toe,
      apple,
      22,
      16,
    )([
      [new V(0, 0.05, 0.36), 0.16, 0.2],
      [new V(0, 0, 0.02), 0.39, 0.39],
      [new V(0, 0.015, -0.38), 0.37, 0.37],
      [new V(0, -0.12, -0.75), 0.294, 0.31],
      [new V(0, -0.19, -1.01), 0.32, 0.32],
      [new V(0, -0.26, -1.24), 0.215, 0.24],
      [new V(0, -0.27, -1.32), 0.01, 0.01],
    ]);
    contour(
      toe,
      honey,
      26,
      16,
    )([
      [new V(0, -0.26, -1.03), 0.18, 0.16],
      [new V(0, -0.22, -1.22), 0.241, 0.27, 0.23],
      [new V(-side * 0.025, -0.27, -1.49), 0.19, 0.22, 0.21],
      [new V(-side * 0.06, -0.48, -1.75), 0.126, 0.17, 0.19],
      [new V(-side * 0.09, -0.77, -1.87), 0.068, 0.087],
      [new V(-side * 0.13, -1.06, -1.82), 0, 0],
    ]);
    // Raised dorsal keel catches the light along the cutting edge.
    thorn(
      toe,
      ivory,
      [
        [0, -0.02, -1.21],
        [-side * 0.025, -0.09, -1.56],
        [-side * 0.06, -0.38, -1.87],
        [-side * 0.1, -0.82, -1.91],
      ],
      0.042,
    );
  }
  // Lay swept scales directly over the outer muscle. Re-sample the skin
  // after flexion so their roots stay embedded as the knee folds.
  const plates = surface(8, 6);
  const plateMaterial = cherry.clone();
  plateMaterial.side = T.DoubleSide;
  const armor = [];
  for (let row = 0; row < 4; row++)
    for (let col = -1; col <= 1; col++) {
      const geo = plates.clone();
      mesh(thigh, geo, plateMaterial).frustumCulled = false;
      armor.push({
        geo,
        start: 5 + row * 3 + Math.abs(col),
        angle: (s === 1 ? 24 : 12) + col * 2.5,
      });
    }
  function drape(g) {
    const p = g.attributes.position,
      q = new V(),
      a = new V(),
      b = new V();
    for (const { geo, start, angle } of armor) {
      for (let j = 0; j <= 6; j++)
        for (let i = 0; i <= 8; i++) {
          const u = i / 4 - 1,
            v = j / 6,
            h = start + v * 5,
            theta = angle + u * (1.46 - 0.99 * v * v) + 0.72 * v;
          const index = 25 * Math.floor(h) + ((Math.floor(theta) + 24) % 24);
          const sample = (off) =>
            a
              .fromBufferAttribute(p, index + off)
              .lerp(
                b.fromBufferAttribute(p, index + off + 1),
                theta - Math.floor(theta),
              );
          q.copy(sample(0)).lerp(sample(25), h - Math.floor(h));
          q.x += s * (0.18 * sin(PI * v) * (1 - u * u) + 0.1 * v - 0.04);
          geo.attributes.position.setXYZ(j * 9 + i, ...q);
        }
      update(geo);
    }
  }
  let colored = false;
  return (phase, power, dive, bank) => {
    const local = (x, y, z) =>
      new V(x, y, z).applyQuaternion(shin.quaternion).add(shin.position);
    const foot = (x, y, z) => {
      const p = new V(x, y, z)
        .applyQuaternion(paw.quaternion)
        .add(paw.position);
      return local(...p);
    };
    const z = rear ? 2.45 : -1.61;
    const g = sweep([
      [new V(-s * 0.59, 0.61, 0), 0.1, 0.12],
      [new V(0, 0.09, 0), 1.01 * muscle, 1.12 * muscle],
      [
        new V(s * 0.54, -0.88, rear ? -0.44 : 0.48),
        1.13 * muscle,
        1.32 * muscle,
        0.13,
      ],
      [
        new V(s * 0.97, -1.78, rear ? -0.85 : 1.06),
        0.87 * muscle,
        1.01 * muscle,
      ],
      [shin.position, 0.81, 0.86],
      [local(s * 0.12, -0.44, z * 0.24), 0.74, 0.79, 0.12],
      [local(s * 0.16, -0.98, z * 0.52), 0.64, 0.68],
      [local(s * 0.05, -1.61, z * 0.84), 0.46, 0.52],
      [foot(0, 0, 0.035), 0.59, 0.56],
      [foot(0, -0.025, -0.31), 0.85, 0.56, 0.13],
      [foot(0, -0.085, -0.65), 0.87, 0.42],
      [foot(0, -0.15, -0.98), 0.42, 0.24],
      [foot(0, -0.17, -1.06), 0.02, 0.02],
    ]);
    drape(g);
    if (!colored) {
      g.setAttribute("color", new T.Float32BufferAttribute(paint, 3));
      colored = true;
    }
    for (const { toe, side, back } of digits) {
      const curl =
        0.24 + 0.095 * power * sin(phase - 2.6 + side * 0.32) + 0.05 * s * bank;
      toe.rotation.set(
        -curl * (back ? 1.65 : 1) * (1 - 0.85 * dive),
        back ? s * 2.16 : -side * (0.23 + 0.21 * dive),
        0,
        "YXZ",
      );
    }
  };
}
export function wyrm(scene) {
  let root = group(scene),
    head = group(root),
    jaw = crown(head),
    wings = [wing(root, -1), wing(root, 1)],
    legs = [];
  for (let rear of [false, true])
    for (let s of [-1, 1]) {
      let thigh = group(root, s * 1.53, -0.64, rear ? 6.2 : -1.23),
        shin = group(thigh, s * 1.21, -2.25, rear ? -1.1 : 1.28),
        paw = group(shin, 0, -1.95, rear ? 2.45 : -1.61);
      legs.push({
        rear,
        s,
        thigh,
        shin,
        paw,
        flex: sculptLeg(thigh, shin, paw, s, rear),
      });
    }
  // A single continuously bent skin from throat to tail, with overlapping teardrop scales.
  const rings = 100,
    sides = 36,
    skin = mesh(root, surface(sides, rings), ruby);
  skin.frustumCulled = false;
  skin.material.side = T.DoubleSide;
  let scaleGeo = new T.SphereGeometry(1, 10, 8),
    attr = scaleGeo.attributes.position;
  for (let i = 0; i < attr.count; i++) {
    let z = attr.getZ(i);
    attr.setX(i, attr.getX(i) * (1 - 0.56 * z));
    attr.setZ(i, z + 0.35 * z * z);
  }
  scaleGeo.computeVertexNormals();
  const scales = new T.InstancedMesh(scaleGeo, cherry, 580),
    belly = new T.InstancedMesh(orb, honey, 44),
    spines = new T.InstancedMesh(new T.ConeGeometry(1, 1, 12), apple, 28);
  root.add(scales, belly, spines);
  for (let m of [scales, belly, spines]) m.frustumCulled = false;
  const matrix = new T.Matrix4();
  function stamp(m, p, x, y, z, w, h, l) {
    matrix
      .makeBasis(x, y, z)
      .scale(new V(w, h, l))
      .setPosition(p);
    m.setMatrixAt(m.count++, matrix);
  }
  const sparks = new T.BufferGeometry(),
    data = new Float32Array(330 * 3),
    color = new Float32Array(330 * 3);
  sparks.setAttribute("position", new T.BufferAttribute(data, 3));
  sparks.setAttribute("color", new T.BufferAttribute(color, 3));
  let flame = new T.Points(
    sparks,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexColors: true,
      vertexShader: `varying vec3 c;void main(){c=color;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(1750./-v.z,1.,155.);}`,
      fragmentShader: `varying vec3 c;void main(){float a=1.-smoothstep(.0,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(c,a*.48);}`,
    }),
  );
  flame.frustumCulled = false;
  scene.add(flame);
  const light = new T.PointLight(0xff5608, 0, 25);
  scene.add(light);
  let phase = 0;
  // Roll controls turn rate. A selected racer stays locked until the end of a pass.
  let heading,
    bank,
    pitch,
    speed,
    target,
    lock,
    breath,
    gaze,
    nod,
    escape,
    steer;
  const trail = [],
    filteredGoal = new V(),
    cameraRotation = new T.Quaternion();
  let dive = 0,
    power = 0.4,
    lookYaw = 0,
    lookPitch = 0;
  function animate(t, dt, cars) {
    const { damp, clamp } = T.MathUtils;
    if (!t) {
      root.position.set(-16, 34, -24);
      heading = 2.92;
      phase = bank = pitch = lock = breath = gaze = escape = steer = 0;
      nod = -0.18;
      speed = 21;
      target = null;
      trail.length = 0;
      dive = 0;
      power = 0.4;
      lookYaw = lookPitch = 0;
    }
    const p = root.position,
      dir = new V(sin(heading), 0, -cos(heading)),
      right = dir.clone().cross(up);
    lock -= dt;
    escape -= dt;
    if (lock <= 0 || target?.home) {
      let best = Infinity,
        old = target;
      target = null;
      for (const car of cars) {
        if (car.home) continue;
        let d = car.mesh.position.clone().sub(p);
        d.y = 0;
        let cost =
          Math.abs(d.length() - 70) +
          42 * (1 - d.normalize().dot(dir)) +
          (car === old ? 95 : 0);
        if (cost < best) {
          target = car;
          best = cost;
        }
      }
      lock = 8;
    }
    const goal = target ? target.mesh.position.clone() : new V();
    if (target)
      goal.lerp(
        target.curve.getPointAt(Math.min(1, target.u + 12 / target.length)),
        0.72,
      );
    filteredGoal.lerp(goal, t === 0 ? 1 : 1 - Math.exp(-dt * 3.2));
    const delta = filteredGoal.clone().sub(p);
    delta.y = 0;
    const dist = delta.length(),
      ahead = delta.dot(dir);
    if (target && dist < 21 && escape < 0) {
      escape = 1.45;
      lock = Math.min(lock, 1.45);
    }
    let error = Math.atan2(delta.dot(right), ahead);
    if (Math.abs(error) > 2.5 && Math.abs(bank) > 0.18)
      error = Math.sign(bank) * Math.abs(error);
    steer = damp(steer, escape > 0 ? 0 : clamp(error * 1.25, -1, 1), 4, dt);
    bank = damp(bank, steer * 0.94, 3.1, dt);
    heading += (dt * Math.tan(bank) * 18) / speed;
    const requestedDive =
      escape > 0
        ? 0
        : clamp(1 - Math.abs(error), 0, 1) * clamp((110 - dist) / 60, 0, 1);
    dive = damp(dive, requestedDive, 3, dt);
    speed = damp(speed, 23 - 6 * Math.abs(bank) + 3 * dive, 1.6, dt);
    pitch = damp(
      pitch,
      clamp((36 - 11 * dive - p.y) * 0.052, -0.31, 0.34),
      2,
      dt,
    );
    const forward = new V(
      sin(heading) * cos(pitch),
      sin(pitch),
      -cos(heading) * cos(pitch),
    );
    p.addScaledVector(forward, dt * speed);
    const cross = forward.clone().cross(up).normalize();
    root.quaternion.setFromRotationMatrix(
      matrix.makeBasis(
        cross,
        cross.clone().cross(forward),
        forward.clone().negate(),
      ),
    );
    root.rotateZ(-bank);
    cameraRotation.slerp(
      root.quaternion,
      t === 0 ? 1 : 1 - Math.exp(-dt * 3.4),
    );
    root.updateMatrixWorld(true);
    if (!trail.length)
      for (let j = 0; j < 86; j++)
        trail.push(p.clone().addScaledVector(forward, -j * 0.45));
    while (trail[0].distanceTo(p) >= 0.45) {
      trail.unshift(
        trail[0]
          .clone()
          .addScaledVector(p.clone().sub(trail[0]).normalize(), 0.45),
      );
      trail.pop();
    }
    let requestedPower = clamp(
      0.36 + 0.28 * cos(t * 1.21) + pitch * 1.7 + 0.47 * Math.abs(bank),
      0.1,
      1,
    );
    power = damp(power, requestedPower, 3, dt);
    phase += dt * (2.04 + power * 1.27);
    for (const f of wings) f(phase, power, steer);
    for (let { s, rear, thigh, shin, paw, flex } of legs) {
      let swing = power * 0.16 * sin(phase - (rear ? 1.7 : 1.1));
      thigh.rotation.x =
        (rear ? -0.94 : -0.87) + swing + 0.32 * dive + 0.19 * s * bank;
      thigh.rotation.z = s * (0.12 + 0.18 * dive) - bank * 0.23;
      shin.rotation.x = (rear ? 0.3 : -0.71) - swing * 0.83 + 0.23 * pitch;
      paw.rotation.x =
        (rear ? -0.65 : -0.43) + power * 0.16 * sin(phase - 2.2) + 0.41 * dive;
      paw.rotation.z = -bank * 0.43;
      flex(phase, power, dive, bank);
    }
    const inverse = root.matrixWorld.clone().invert();
    let centers = [],
      radius = [];
    for (let j = 0; j <= rings; j++) {
      let z = -12 + j * 0.43,
        k = Math.max(0, z - 5),
        n = Math.max(0, -z - 2);
      const u = Math.max(0, (z - trail[0].distanceTo(p)) / 0.45),
        index = Math.floor(u);
      const spine = trail[index].clone().lerp(trail[index + 1], u - index);
      spine.applyMatrix4(inverse);
      let v = new V(
        -0.044 * n * n * gaze,
        0.23 * n + 0.65 * sin(0.34 * n) + 0.036 * n * n * (nod + 0.18),
        z,
      );
      v.lerp(spine, T.MathUtils.smoothstep(z, 5, 19));
      v.x += 0.046 * k * sin(t * 2 - z * 0.33);
      v.y += 0.06 * k * sin(phase - 0.26 * z);
      if (j && z > 6) {
        let prev = centers[j - 1];
        v.sub(prev).setLength(0.43).add(prev);
      }
      centers.push(v);
      radius.push(
        z < 0
          ? 1.03 + 1.88 * Math.exp((-z * z) / 19)
          : 2.91 * Math.max(0.004, 1 - (z / 31) ** 1.34) ** 1.78,
      );
    }
    for (let m of [scales, belly, spines]) m.count = 0;
    for (let j = 0; j <= rings; j++) {
      let center = centers[j],
        r = radius[j],
        tangent = centers[Math.min(rings, j + 1)]
          .clone()
          .sub(centers[Math.max(0, j - 1)])
          .normalize(),
        right = up.clone().cross(tangent).normalize(),
        normal = tangent.clone().cross(right);
      function radial(a) {
        return normal
          .clone()
          .multiplyScalar(cos(a))
          .addScaledVector(right, sin(a));
      }
      for (let i = 0; i <= sides; i++) {
        let v = radial((i * tau) / sides)
          .multiplyScalar(r)
          .add(center);
        skin.geometry.attributes.position.setXYZ(j * (sides + 1) + i, ...v);
      }
      if (j % 2 === 0 && j < 88) {
        stamp(
          belly,
          center.clone().addScaledVector(normal, -r * 0.66),
          right,
          normal,
          tangent,
          r * 0.78,
          r * 0.46,
          0.78,
        );
        for (let k = -5; k <= 5; k++) {
          let a = (k + 0.22 * ((j % 4) - 1)) * 0.404,
            v = radial(a);
          stamp(
            scales,
            center.clone().addScaledVector(v, r * 0.96),
            v.clone().cross(tangent),
            v,
            tangent,
            r * 0.225,
            r * 0.119,
            0.78,
          );
        }
      }
      if (j % 4 === 0 && j < 95)
        stamp(
          spines,
          center.clone().addScaledVector(normal, r * 1.15),
          right,
          normal,
          tangent,
          r * 0.18,
          r * 0.82,
          r * 0.31,
        );
    }
    update(skin.geometry);
    for (let m of [scales, belly, spines]) m.instanceMatrix.needsUpdate = true;
    head.position.copy(centers[0]);
    const local = root
      .worldToLocal(target ? target.mesh.position.clone() : new V())
      .sub(head.position);
    const yaw = Math.atan2(-local.x, -local.z),
      down = Math.atan2(local.y, Math.hypot(local.x, local.z));
    // Release the gaze behind the shoulder instead of flipping across the +/-PI seam.
    const forwardWeight = 1 - T.MathUtils.smoothstep(Math.abs(yaw), 1.1, 2.25);
    lookYaw = damp(lookYaw, clamp(yaw, -0.92, 0.92) * forwardWeight, 5, dt);
    lookPitch = damp(lookPitch, clamp(down + 0.19, -1.04, 0.14), 5, dt);
    gaze = damp(gaze, lookYaw, 6, dt);
    nod = damp(nod, lookPitch, 6, dt);
    breath = damp(
      breath,
      target && Math.abs(yaw) < 0.83 && local.length() < 57 && local.z < -3
        ? 1
        : 0,
      7,
      dt,
    );
    head.rotation.order = "YXZ";
    head.rotation.set(nod, gaze, bank * 0.45);
    const blink = Math.max(0, 1 - Math.abs((t % 4.83) - 4.51) / 0.13);
    for (const eye of jaw.userData.eyes) eye.scale.y = 1 - 0.93 * blink;
    jaw.rotation.x = -0.08 - 0.84 * breath;
    let mouth = head.localToWorld(new V(0, -0.77, -3.7)),
      aim = head
        .localToWorld(new V(0, -2.07, -10))
        .sub(mouth)
        .normalize();
    if (target && breath > 0.15)
      aim
        .lerp(
          target.mesh.position.clone().sub(mouth).normalize(),
          breath * 0.86,
        )
        .normalize();
    let length =
      Math.min(54, Math.max(1, -mouth.y / Math.min(-0.1, aim.y))) * breath;
    flame.visible = breath > 0.14;
    light.position.copy(mouth).addScaledVector(aim, length * 0.78);
    light.intensity = breath * 1150;
    if (flame.visible) {
      for (let i = 0; i < 330; i++) {
        let f = (i * 0.618 + t * 1.55) % 1,
          a = i * 4 + t * 6,
          r = (0.28 + f * 4.3) * sin(i * 34.56);
        let q = mouth.clone().addScaledVector(aim, f * length);
        q.x += cos(a) * r;
        q.z += sin(a) * r;
        q.y += sin(a * 2) * r * 0.58;
        q.toArray(data, i * 3);
        color.set([1, 0.65 * (1 - f) ** 3, 0.054 * (1 - f)], i * 3);
      }
      sparks.attributes.position.needsUpdate =
        sparks.attributes.color.needsUpdate = true;
      for (let c of cars) {
        let d = c.mesh.position.clone().sub(mouth),
          f = T.MathUtils.clamp(d.dot(aim), 0, length);
        if (d.addScaledVector(aim, -f).length() < 5) c.singed = true;
      }
    }
  }
  return {
    root,
    get target() {
      return target;
    },
    animate,
    view(i) {
      let q = [new V(26, 6, -34), new V(43, 9, 12), new V(9, 4, -25)][i % 3];
      return [
        root.localToWorld(new V(0, 0, i % 3 === 2 ? -11 : 0)),
        q.applyQuaternion(cameraRotation).add(root.position),
      ];
    },
  };
}
