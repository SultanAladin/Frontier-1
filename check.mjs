import { vehicle } from "./vehicle.js";
import * as T from "three";
import { runners } from "./runners.js";
import { lair } from "./lair.js";
import assert from "node:assert/strict";
let catches = 0;
let s = new T.Scene(),
  r = runners(
    new T.Scene(),
    s,
    vehicle(),
    { crossing: (a, b) => (b.z <= -34 ? 1 + a.x / 18 : -1) },
    () => 0,
  ),
  l = lair(s, r);
let error = 0;
const prev = new Map(),
  max = {};
for (let i = 0; i < 7800; i++) {
  l.update(1 / 60, new T.Vector3(), true, false);
  for (const c of r.lanes) {
    let root = l.spiders[c.i].root;
    if (c.state === "grip" && !c.age) {
      assert(c.velocity.length() > 5);
      catches++;
    }
    if (["wrap", "spin"].includes(c.state))
      for (let k of [0, 1, 4, 5]) {
        const contact = c.hull.contact(k < 4 ? -1 : 1, k % 4, root);
        error = Math.max(error, contact.distanceTo(c.spider.contacts[k]));
      }
    if (c.state === "hoist" && c.age < 6.7)
      assert(!c.rope.visible, "No unsupported line before contact");
    if (c.state === "hoist" && c.age > 7.2) {
      assert(c.latched && c.rope.visible && !c.socket.cord.visible);
      const top = new T.Vector3(0, 0.5, 0).applyMatrix4(
        (c.rope.updateMatrix(), c.rope.matrix),
      );
      assert(top.distanceTo(c.anchor) < 0.001);
    }
    for (let o of root.children.slice(1)) {
      let p = o.position.clone();
      let d = prev.has(o) ? p.distanceTo(prev.get(o)) : 0;
      if (!Number.isFinite(d)) throw Error();
      if (d > (max[c.state]?.d || 0)) max[c.state] = { d, i, k: c.i };
      prev.set(o, p);
    }
  }
}
assert(catches >= 3);
assert(r.lanes.every((c) => c.trophies.length > 0));
assert(error < 0.05, "Grip departed from rotating hull");
console.log({ error });
assert(max.wrap.d < 0.25 && max.grip.d < 0.45 && max.incoming.d < 0.5);
console.log(
  catches,
  "moving catches; maximum joint displacement per frame:",
  max,
);
