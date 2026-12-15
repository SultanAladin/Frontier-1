import * as T from "three";
// Keep quad connectivity in the asset; triangulate only for rasterisation.
export function study() {
  const scene = new T.Scene(),
    pivot = new T.Group();
  scene.background = new T.Color(0x17252e);
  scene.add(pivot, new T.HemisphereLight(0xe5f7ff, 0xaf9582, 1.65));
  for (const [x, y, z, color, intensity] of [
    [6, 9, 4, 0xffe4bf, 2.8],
    [-5, 3, -4, 0x8adfff, 4],
  ]) {
    const l = new T.DirectionalLight(color, intensity);
    l.position.set(x, y, z);
    scene.add(l);
  }
  const floor = new T.GridHelper(90, 45, 0x64778a, 0x2e4149);
  floor.position.y = -14.3;
  scene.add(floor);
  let mode = 0,
    view = 0,
    status = "Loading dragon…",
    wire,
    body;
  const abort = new AbortController();
  function style() {
    if (!body) return;
    wire.visible = mode !== 0;
    body.material.color.set(mode === 2 ? 0x152433 : 0xc8b6a4);
    wire.material.color.set(mode === 2 ? 0x9bf7ee : 0x16242c);
  }
  fetch("/dragon/study.bin", { signal: abort.signal })
    .then((r) => r.arrayBuffer())
    .then((buf) => {
      const [n, q] = new Uint32Array(buf, 0, 2),
        positions = new Float32Array(buf, 8, n * 3),
        faces = new Uint16Array(buf, 8 + n * 12, q * 4),
        tri = [],
        edges = [];
      for (let j = 0; j < faces.length; j += 4) {
        const [a, b, c, d] = faces.subarray(j, j + 4);
        tri.push(a, b, c, a, c, d);
        for (const [x, y] of [
          [a, b],
          [b, c],
          [c, d],
          [d, a],
        ])
          if (x < y) edges.push(x, y);
      }
      const geo = new T.BufferGeometry(),
        lines = new T.BufferGeometry(),
        attr = new T.BufferAttribute(positions, 3);
      geo.setAttribute("position", attr);
      lines.setAttribute("position", attr);
      geo.setIndex(tri);
      lines.setIndex(edges);
      geo.computeVertexNormals();
      body = new T.Mesh(
        geo,
        new T.MeshStandardMaterial({
          roughness: 0.57,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        }),
      );
      wire = new T.LineSegments(lines, new T.LineBasicMaterial());
      pivot.add(body, wire);
      pivot.scale.setScalar(20);
      style();
      status = `${n.toLocaleString()} VERTICES · ${q.toLocaleString()} QUADS`;
    })
    .catch(() => (status = "Mesh unavailable"));
  return {
    scene,
    cycle() {
      view++;
    },
    toggle() {
      mode = (mode + 1) % 3;
      style();
    },
    update() {
      return `DRAGON STUDY · ${status} · G ${["CLAY", "QUAD OVERLAY", "EDGES"][mode]}`;
    },
    view(camera) {
      camera.position.set(
        ...[
          [32, 12, 37],
          [0, 0, 46],
          [46, 0, 0],
          [0, 52, 0.1],
          [8, 8, 31],
        ][view % 5],
      );
      camera.lookAt(0, view % 5 === 4 ? 7 : 0, view % 5 === 4 ? 16 : 0);
    },
    dispose() {
      abort.abort();
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
    },
  };
}
