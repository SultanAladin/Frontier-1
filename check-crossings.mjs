import assert from "node:assert/strict";
import { crossing } from "./crossings.js";
for (let id = 0; id < 3; id++) {
  const w = crossing(id),
    dt = 1 / 30,
    targets = new Set(),
    crossed = new Set();
  let wet = false;
  let angle = 0,
    previous,
    travel = 0,
    done = false;
  for (let frame = 0; frame < (id === 0 ? 5400 : 1800); frame++) {
    const hud = w.update(dt);
    for (const c of w.cars) assert(Number.isFinite(c.mesh.position.length()));
    if (id === 0) {
      for (const c of w.cars) {
        const crane = w.cranes.find(
          (b) => b.id === 100 * c.route[c.step] + c.route[c.step + 1],
        );
        if (crane && c.d > 0) {
          if (!crane.docked) {
            assert(c.aboard);
            assert(
              c.mesh.position.distanceTo(
                crane.rig.localToWorld(new crane.mid.constructor(0, 1.27, 0)),
              ) < 0.1,
            );
          }
          crossed.add(crane);
        }
      }
    }
    if (id === 1) {
      if (frame % 30 === 0)
        wet ||= w.level.wash.depth.some((h, i) => i % 41 === 20 && h > 0.03);
      for (const b of w.level.containers)
        travel = Math.max(travel, Math.abs(b.g.position.x - b.side * 20.7));
    }
    if (id === 2) {
      const q = w.dragon.root.quaternion;
      if (previous) angle = Math.max(angle, previous.angleTo(q));
      previous = q.clone();
      if (w.dragon.target) targets.add(w.dragon.target);
    }
    if (hud.includes("5/5")) {
      console.log(hud);
      done = true;
      break;
    }
  }
  assert(done);
  if (id === 0) {
    assert.equal(crossed.size, 4);
    assert(w.bays.some((b) => b.active && b.cut));
    assert(w.bays.some((b) => b.g.position.y < b.p.y - 20));
  }
  if (id === 1) {
    assert(travel > 5);
    assert(w.level.wash.discharged > 0);
    assert(wet, "wave reaches deck centre");
  }
  if (id === 2) {
    assert(targets.size >= 2);
    assert(angle < 0.09);
    console.log("targets", targets.size, "peak rotation per frame", angle);
  }
  w.reset();
  assert(w.update(dt).includes("0/5"));
}
