import * as T from "three";
const V = T.Vector3,
  up = new V(0, 1, 0),
  { random, PI } = Math;
const red = 0xb73b25,
  metal = 0xb7c1c3,
  grey = 0x63717a,
  dark = 0x34454b,
  concrete = 0xb5aea1,
  wood = 0xb4824d;
// Batch by building so distant blocks can be culled independently.
export function construction(deck, floors, routes, ground, edge, solid) {
  const frame = new T.BoxGeometry(),
    tube = new T.CylinderGeometry(1, 1, 1, 7),
    material = new T.MeshStandardMaterial({ roughness: 0.72 }),
    obj = new T.Object3D();
  const lights = new T.MeshBasicMaterial();
  for (const [id, origin] of floors.entries()) {
    const kit = new T.Group();
    kit.position.copy(origin);
    deck.add(kit);
    const boxes = [],
      pipes = [],
      lit = [];
    function save(list, c) {
      obj.updateMatrix();
      list.push([obj.matrix.clone(), new T.Color(c)]);
    }
    function box(c, x, y, z, w, h, d, light = false) {
      obj.position.set(x, y, z);
      obj.scale.set(w, h, d);
      obj.rotation.set(0, 0, 0);
      save(light ? lit : boxes, c);
    }
    function pipe(c, a, b, r = 0.074) {
      obj.position.lerpVectors(a, b, 0.5);
      obj.scale.set(r, a.distanceTo(b), r);
      obj.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
      save(pipes, c);
    }
    function build(g, list, m = material) {
      let batch = new T.InstancedMesh(g, m, list.length);
      list.forEach(([matrix, color], i) => {
        batch.setMatrixAt(i, matrix);
        batch.setColorAt(i, color);
      });
      kit.add(batch);
    }
    const base = ground - origin.y,
      top = 7 * (2 + (id % 3)),
      walks = [];
    for (const route of routes) {
      let k = route.indexOf(id);
      if (k < 0) continue;
      const mouth = (j) => edge(origin, floors[j]).sub(origin),
        start = k ? mouth(route[k - 1]) : new V(0, 0, 9),
        end = k < route.length - 1 ? mouth(route[k + 1]) : new V();
      walks.push(new T.Line3(start, end));
      for (const p of k ? [start, end] : [end])
        walks.push(new T.Line3(p, p.clone().multiplyScalar(1.4)));
    }
    function near(x, z, r) {
      if (!id && z > 2 && z < 16 && Math.abs(x) < 14) return true;
      const p = new V(x, 0, z);
      return walks.some(
        (l) => l.closestPointToPoint(p, true, new V()).distanceTo(p) < r,
      );
    }
    // Exposed concrete floor plates and half-built cores. The driving floor has
    // a full storey of headroom; columns are omitted only in vehicle corridors.
    for (let y = 0; y > base; y -= 7)
      box(concrete, 0, y - 0.32, 0, 40, 0.64, 40);
    for (let y = 7; y <= top; y += 7) {
      let last = y === top;
      box(concrete, last ? -5 : 0, y - 0.32, 0, last ? 30 : 40, 0.64, 40);
      for (let x = -18; x <= (last ? 9 : 18); x += 9)
        box(0x968f85, x, y - 0.8, 0, 0.75, 0.45, 40);
    }
    for (let x = -18; x <= 18; x += 9)
      for (let z = -18; z <= 18; z += 9) {
        if (!near(x, z, 3.8)) box(0xa79e92, x, base / 2, z, 1.17, -base, 1.17);
        let bottom = near(x, z, 3.8) ? 7 : 0,
          end = top + (random() > 0.5 ? 2.5 : 0);
        box(0xaba499, x, (bottom + end) / 2, z, 1.12, end - bottom, 1.12);
        for (let s of [-1, 1])
          for (let f of [-1, 1])
            pipe(
              0x673f2e,
              new V(x + s * 0.37, end, z + f * 0.37),
              new V(x + s * 0.37, end + 1.8 + random(), z + f * 0.37),
              0.052,
            );
        if (!bottom) {
          box(0xe6a624, x, 1.24, z, 1.18, 1.3, 1.18);
          box(dark, x, 1.27, z, 1.2, 0.33, 1.2);
        }
      }
    for (let y = -21; y < top; y += 7) {
      if (y < base) continue;
      for (let s of [-1, 1]) {
        if (y !== 0 && y !== -14) {
          box(concrete, s * 5, y + 3.2, 1, 1, 6.4, 11);
          box(0x96705b, s * 12, y + 1.5, -17, 6, 3, 0.65);
        }
        if (y === 0) {
          box(dark, s * 8, 5.92, 0, 1, 0.14, 8);
          box(0xffe6ae, s * 8, 5.8, 0, 0.55, 0.12, 7, true);
        }
        for (let j = 0; j < 3; j++) {
          let x = s * (9 + random() * 7),
            z = random() * 30 - 15;
          if ((y === 0 || y === -14) && near(x, z, 5)) continue;
          for (let h = 0; h < 5; h++)
            box(
              h % 2 ? wood : 0xd2a670,
              x,
              y + 0.17 + h * 0.32,
              z,
              3.65,
              0.27,
              2.25,
            );
          for (let f of [-1, 1]) box(dark, x + f, y + 0.82, z, 0.14, 1.65, 2.3);
        }
      }
    }
    // Four scaffold elevations, with front/back ledgers, screw feet, guardrails,
    // red kickboards, crossed braces and ladder bays, down to the actual grade.
    for (let face = 0; face < 4; face++) {
      const swap = face % 2,
        sign = face < 2 ? 1 : -1;
      const pt = (u, h, d) =>
        swap ? new V(sign * d, h, u) : new V(u, h, sign * d);
      function board(c, u, h, d, w, l, r) {
        const p = pt(u, h, d);
        box(c, ...p, swap ? r : w, l, swap ? w : r);
      }
      const obstruct = (u, r) => {
        let p = pt(u, 0, 21);
        return near(p.x, p.z, r);
      };
      const floorTop = top - (face === id % 4 ? 7 : 0);
      for (let u = -20; u <= 20; u += 5) {
        for (let d of [20.34, 22.63]) {
          board(dark, u, base + 0.12, d, 0.65, 0.24, 0.68);
          pipe(grey, pt(u, base, d), pt(u, base + 1, d), 0.125);
          if (obstruct(u, 4.4)) {
            if (base < -15) pipe(metal, pt(u, base + 0.5, d), pt(u, -14.5, d));
            pipe(metal, pt(u, 6.8, d), pt(u, floorTop + 2, d));
          } else pipe(metal, pt(u, base + 0.5, d), pt(u, floorTop + 2, d));
        }
        for (
          let h = -Math.floor((-base - 0.4) / 3.5) * 3.5;
          h <= floorTop;
          h += 3.5
        ) {
          if (h >= -14 && h <= 3.5 && obstruct(u, 4.4)) continue;
          pipe(grey, pt(u, h - 0.16, 20.1), pt(u, h - 0.16, 22.89), 0.106);
          board(red, u, h + 0.12, 22.63, 0.24, 0.42, 0.24);
          if (u === 20 || (h >= -14 && h <= 3.5 && obstruct(u + 2.5, 6.5)))
            continue;
          board(grey, u + 2.5, h - 0.12, 21.48, 5, 0.21, 2.35);
          board(red, u + 2.5, h + 0.14, 22.65, 4.94, 0.31, 0.1);
          for (let y of [0.68, 1.32])
            pipe(metal, pt(u, h + y, 22.64), pt(u + 5, h + y, 22.64), 0.054);
          if (h < floorTop && u % 10 === 0)
            pipe(metal, pt(u, h + 0.14, 22.76), pt(u + 5, h + 3.34, 22.76));
          if (u === -15 && h < floorTop) {
            for (let a of [0.32, 1.28])
              pipe(metal, pt(u + a, h, 22.86), pt(u + a, h + 3.5, 22.86));
            for (let j = 0; j < 7; j++)
              pipe(
                metal,
                pt(u + 0.32, h + j * 0.5, 22.86),
                pt(u + 1.28, h + j * 0.5, 22.86),
                0.045,
              );
          }
        }
      }
    }
    build(frame, boxes);
    build(tube, pipes);
    build(frame, lit, lights);
    solid(new V(origin.x, origin.y + base / 2, origin.z), 39, -base, 39);
  }
}
// Shoring below a temporary crossing. Each side frame is one detachable assembly.
export function shore(deck, position, yaw, height, length, side) {
  const members = [],
    obj = new T.Object3D();
  function strut(a, b, width, color) {
    obj.position.lerpVectors(a, b, 0.5);
    obj.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
    obj.scale.set(width, a.distanceTo(b), width);
    obj.updateMatrix();
    members.push([obj.matrix.clone(), color]);
  }
  const half = height / 2,
    d = length * 0.34,
    n = Math.ceil(height / 3.5);
  for (let x of [-0.66, 0.66]) {
    for (let z of [-d, d]) {
      strut(new V(x, -half, z), new V(x, half, z), 0.17, metal);
      strut(new V(x, -half, z), new V(x, -half + 0.23, z), 0.57, dark);
    }
    for (let j = 0; j < n; j++) {
      let h = height / n,
        y = -half + j * h;
      strut(new V(x, y, -d), new V(x, y, d), 0.18, j % 3 === 0 ? red : grey);
      strut(
        new V(x, y, j % 2 ? d : -d),
        new V(x, y + h, j % 2 ? -d : d),
        0.125,
        metal,
      );
      if (x > 0)
        for (let z of [d, -d])
          strut(new V(-x, y, z), new V(x, y, z), 0.15, grey);
    }
  }
  const g = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial(),
    members.length,
  );
  members.forEach(([matrix, c], i) => {
    g.setMatrixAt(i, matrix);
    g.setColorAt(i, new T.Color(c));
  });
  deck.add(g);
  g.position.copy(position);
  g.rotation.y = yaw;
  return g;
}
