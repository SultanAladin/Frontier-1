import * as T from "three";
import { bend } from "./tunnel.js";
const V = T.Vector3,
  { sin, cos, PI, random } = Math;
// Each rail is a chain of physical junctions. We stitch neighbouring rails
// together at shared nodes, leaving air (not transparent polygons) between them.
export function spinWeb(group, anchors, contacts, station) {
  const nodes = [],
    edges = [],
    cables = [],
    floor = [];
  function node(p) {
    p.index = nodes.length;
    nodes.push(p);
    return p;
  }
  function connect(a, b, strong = false) {
    edges.push(a.index, b.index);
    if (strong) cables.push([a, b]);
  }
  function rail(start, end, sag, n, strong) {
    const line = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        p = i === 0 ? start : i === n ? end : node(start.clone().lerp(end, t));
      if (i && i < n) p.y = Math.max(0.055, p.y - sag * 4 * t * (1 - t));
      if (i) connect(line[i - 1], p, strong);
      line.push(p);
    }
    return line;
  }
  function lace(a, b, density) {
    const last = a.length - 1;
    for (let i = 0; i < density; i++) {
      const j = Math.floor(random() * last),
        k = T.MathUtils.clamp(
          j + Math.round((random() - 0.5) * Math.min(16, last * 0.58)),
          0,
          last,
        );
      if (a[j] === b[k]) continue;
      const strand = rail(a[j], b[k], 0.015 + random() * 0.095, 3, false);
      if (random() < 0.34) connect(strand[1], b[Math.min(last, k + 1)]);
    }
  }
  // Irregular radial support runs disappear into the tunnel, tied by short
  // overlapping circumferential fibres rather than a regular orb web.
  const ribs = [];
  for (let i = 0; i < 106; i++) {
    const angle = (2 * PI * (i + random() * 0.7)) / 106,
      run = [];
    for (let j = 0; j <= 96; j++) {
      const u = j / 96,
        z = 19 + 113 * u,
        a = angle + 0.17 * sin(u * 6 + angle * 4) + 0.016 * random(),
        r =
          8.35 +
          3.1 * (1 - u) ** 24 +
          0.45 * sin(7 * a + u * 6) +
          random() * 0.18;
      const p = node(
        new V(
          cos(a) * r + bend(z),
          Math.max(0.1, 5.3 + sin(a) * r * 0.82),
          z + 1.7 * sin(angle * 5) * (1 - u) ** 3,
        ),
      );
      if (j) connect(run[j - 1], p, i % 7 === 0);
      run.push(p);
    }
    ribs.push(run);
  }
  ribs.forEach((r, i) => {
    lace(r, ribs[(i + 1) % 106], 152);
    lace(r, ribs[(i + 3) % 106], 25);
  });
  // A rumpled mat of crossing trip lines. Keep actual strand segments for contact.
  const mat = [];
  for (let i = 0; i < 95; i++) {
    const z = 2 + i * 0.174,
      span = 4.6 + sin(z * 1.15) + random() * 1.8;
    const strand = rail(
      node(new V(-span, 0.18 + random(), z)),
      node(new V(span, 0.14 + random(), z + random() * 2)),
      0.25 + random() * 0.34,
      22,
      i % 9 === 0,
    );
    for (let j = 1; j < strand.length; j++)
      floor.push([strand[j - 1], strand[j]]);
    if (i) lace(mat[i - 1], strand, 31);
    if (i > 6) lace(mat[i - 7], strand, 12);
    mat.push(strand);
  }
  // Bundles converge on real stone anchor points. Adjacent fans share the
  // same draglines and a few long, tensioned bridge cables span the gaps.
  for (const side of [-1, 1]) {
    const supports = anchors
      .filter((p) => Math.sign(p.x) === side)
      .map((p) => node(p));
    let prev;
    for (let i = 0; i < 84; i++) {
      const start = mat[i + 9][side < 0 ? 0 : 22],
        end = supports[Math.min(supports.length - 1, Math.floor(i / 17))];
      const strand = rail(
        start,
        end,
        end.y * (0.13 + 0.14 * random()),
        18,
        i % 7 === 0,
      );
      if (prev) lace(prev, strand, 28);
      prev = strand;
    }
    for (let i = 0; i < supports.length; i++) {
      const pin = supports[i];
      if (i) rail(supports[i - 1], pin, 0.8, 10, true);
      let previous;
      for (let j = 0; j < 14; j++) {
        const r = ribs[side > 0 ? j : 53 - j][i * 3];
        const strand = rail(pin, r, 0.7 + random(), 14, j === 0);
        if (previous) lace(previous, strand, 18);
        previous = strand;
      }
    }
  }
  // Cross-tunnel trip lines tied into the walls at the ambush bend.
  let lastLine;
  for (let j = 0; j < 26; j++) {
    const z = station + random() * 1.4;
    const line = rail(
      node(new V(bend(z) - 8.4, 0.6 + random() * 2, z)),
      node(new V(bend(z) + 8.4, 0.6 + random() * 2, z)),
      0.35 + random() * 0.48,
      22,
      j % 6 === 0,
    );
    if (lastLine) lace(line, lastLine, 12);
    for (let k = 1; k < line.length; k++) floor.push([line[k - 1], line[k]]);
    lastLine = line;
  }
  const g = new T.BufferGeometry();
  g.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      nodes.flatMap((p) => [p.x, p.y, p.z]),
      3,
    ),
  );
  g.setIndex(edges);
  const fibers = new T.LineSegments(
    g,
    new T.LineBasicMaterial({
      color: 0xd1e7fa,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  );
  group.add(fibers);
  const thick = new T.InstancedMesh(
    new T.CylinderGeometry(1, 1, 1, 5),
    new T.MeshStandardMaterial({
      color: 0xdceaff,
      roughness: 0.44,
      emissive: 0x243040,
    }),
    cables.length,
  );
  const obj = new T.Object3D(),
    up = new V(0, 1, 0);
  cables.forEach(([a, b], i) => {
    const d = b.clone().sub(a),
      w = 0.013 + random() * 0.012;
    obj.position.lerpVectors(a, b, 0.5);
    obj.scale.set(w, d.length() + 0.022, w);
    obj.quaternion.setFromUnitVectors(up, d.normalize());
    obj.updateMatrix();
    thick.setMatrixAt(i, obj.matrix);
  });
  group.add(thick);
  // Apply the same displacement after instancing to keep heavy and fine
  // strands connected while a planted foot presses down through the mat.
  const project = T.ShaderChunk.project_vertex.replace(
    "mvPosition = modelViewMatrix",
    `
    vec3 worldNode = (modelMatrix * mvPosition).xyz;
    if(worldNode.y<2.0){
      float weight=0.;
      for(int i=0;i<8;i++){
        vec3 offset=worldNode-silkFeet[i];
        weight=max(weight,(1.-smoothstep(.18,1.5,silkFeet[i].y))*(1.-smoothstep(.04,2.25,dot(offset.xz,offset.xz))));
      }
      mvPosition.y-=max(0.,worldNode.y-.055)*weight*(1.-smoothstep(1.,2.,worldNode.y));
    }
    mvPosition = modelViewMatrix`,
  );
  for (const batch of [thick, fibers])
    batch.material.onBeforeCompile = (shader) => {
      shader.uniforms.silkFeet = { value: contacts };
      shader.vertexShader =
        "uniform vec3 silkFeet[8];\n" +
        shader.vertexShader.replace("#include <project_vertex>", project);
    };
  const local = new V();
  return (player) => {
    local.copy(player).applyAxisAngle(up, -group.rotation.y);
    if (local.z < 1 || (local.z > 23 && Math.abs(local.z - station) > 3))
      return false;
    for (const [a, b] of floor) {
      if (Math.abs(local.z - a.z) > 1.5) continue;
      const t = T.MathUtils.clamp((local.x - a.x) / (b.x - a.x), 0, 1);
      if (
        (local.x - a.x - (b.x - a.x) * t) ** 2 +
          (local.z - a.z - (b.z - a.z) * t) ** 2 +
          (local.y - a.y - (b.y - a.y) * t) ** 2 <
        2.2
      )
        return true;
    }
    return false;
  };
}
