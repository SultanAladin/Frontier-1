import { catalog, journey } from "./frontiers/journey.js";
import assert from "node:assert/strict";
import { PerspectiveCamera } from "three";
for (const id of process.argv.length > 2
  ? process.argv.slice(2)
  : Object.keys(catalog)) {
  const w = journey(+id),
    cam = new PerspectiveCamera(),
    routes = new Set();
  let done = false;
  for (let i = 0; i < (+id === 16 ? 8200 : 4200); i++) {
    const m = w.update(0.05);
    if (i % 42 === 0) {
      w.cycle();
      w.view(cam, "bull");
      assert(Number.isFinite(cam.position.length()));
    }
    for (const c of w.cars) {
      assert(Number.isFinite(c.p.length()));
      if (+id === 18) assert(c.p.y > 10, "Racer fell off Northstar");
      if (c.old !== c.lane) routes.add(c.i);
    }
    if (m.includes("5/5")) {
      console.log(m, i / 20, w.events);
      done = true;
      break;
    }
  }
  assert(done && routes.size > 0);
  const expected = {
    16: ["rush"],
    17: ["farmhouse", "merge"],
    18: ["capsize", "snatch"],
    19: ["lure"],
    23: ["assemble"],
    24: ["signal"],
    26: ["howl"],
    27: ["grip"],
    28: ["shatter"],
  };
  for (const key of expected[id] || [])
    assert(w.events[key] > 0, `${id} missing ${key}`);
  if (+id === 25) assert(w.events.bull || w.events.rhino || w.events.lion);
  for (const c of w.cars)
    assert(Math.abs(c.p.x - w.cars[0].p.x) < 0.01 && c.s === w.length);

  w.reset();
  assert(w.update(0.05).includes("0/5"));
  w.dispose();
}
