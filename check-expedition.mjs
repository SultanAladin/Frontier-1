import { expedition } from "./expedition.js";
import assert from "node:assert/strict";
for (const i of [14, 15, 16, 21, 22]) {
  const w = expedition(i);
  let done = false;
  for (let j = 0; j < 2200; j++) {
    const hud = w.update(0.05);
    for (const c of w.cars) assert(Number.isFinite(c.p.length()));
    if (hud.includes("5/5")) {
      console.log(hud, j / 20);
      done = true;
      break;
    }
  }
  assert(done);
  w.reset();
  assert(w.update(0.05).includes("0/5"));
}
