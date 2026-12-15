import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { Vector3 } from "three";
const file = readFileSync(
  new URL("./public/dragon/study.bin", import.meta.url),
);
const n = file.readUInt32LE(),
  q = file.readUInt32LE(4);
assert.equal(file.length, 8 + n * 12 + q * 8);
const vertices = Array.from(
  { length: n },
  (_, i) =>
    new Vector3(...[0, 1, 2].map((k) => file.readFloatLE(8 + 12 * i + 4 * k))),
);
const edges = new Set(),
  adj = vertices.map(() => []);
for (let i = 0; i < q; i++) {
  const ids = Array.from({ length: 4 }, (_, k) =>
    file.readUInt16LE(8 + 12 * n + i * 8 + k * 2),
  );
  assert.equal(new Set(ids).size, 4);
  const sides = ids.map((a, k) => {
    const b = ids[(k + 1) % 4];
    assert(a < n && !edges.has(a * n + b));
    edges.add(a * n + b);
    adj[a].push(b);
    return vertices[b].clone().sub(vertices[a]);
  });
  const corners = sides.map((v, k) => v.clone().cross(sides[(k + 1) % 4]));
  const normal = corners.reduce((s, v) => s.add(v), new Vector3());
  assert(corners.every((v) => v.dot(normal) > 0));
}
for (const a of edges) assert(edges.has((a % n) * n + Math.floor(a / n)));
const seen = new Set([0]);
for (const i of seen) for (const j of adj[i]) seen.add(j);
assert.equal(seen.size, n);
assert.equal(n - edges.size / 2 + q, 2);
console.log(`${n} vertices, ${q} quads, one closed component`);
