import * as T from "three";
const V = T.Vector3,
  up = new V(0, 1, 0),
  { sin, cos, PI } = Math;
// Foot targets live in world space. Only the swing leg may change its contact point.
export function stepLeg(a, side, front, w, h, l, Y, height) {
  const { p, size, yaw } = a,
    biped = !front,
    key = side + 4 * front;
  const cycle =
    (a.phase / (2 * PI) + (side < 0 ? 0.5 : 0) + (front > 0 ? 0.76 : 0)) % 1;
  const swing = biped ? 0.46 : 0.34,
    u = Math.min(1, cycle / swing),
    ease = T.MathUtils.smootherstep(u, 0, 1);
  const x = side * w * (biped ? 0.27 : 0.32),
    z = l * (front ? front * 0.245 : -0.13);
  const foot = (a.feet[key] ??= { last: cycle });
  const predict = () => {
    const ahead = z + a.stride * (0.5 + 0.5 * swing - cycle),
      turn = yaw + a.turn * 0.18;
    const q = new V(x, 0, ahead)
      .applyAxisAngle(up, turn)
      .multiplyScalar(size)
      .add(p);
    q.y = height(q.x, q.z) + size * w * 0.067;
    return q;
  };
  if (!foot.world) {
    foot.world = predict();
    foot.start = foot.world.clone();
  }
  if (cycle < foot.last) foot.start.copy(foot.world);
  if (cycle < swing || foot.last < swing) {
    const goal = predict();
    foot.world.lerpVectors(foot.start, goal, ease);
    foot.world.y += h * size * (biped ? 0.235 : 0.145) * sin(PI * u) ** 2;
  }
  foot.last = cycle;
  foot.planted = u === 1;
  const toe = foot.world
    .clone()
    .sub(p)
    .applyAxisAngle(up, -yaw)
    .divideScalar(size);
  const hip = new V(x, Y, z),
    heel = toe.clone();
  if (biped) {
    heel.y += h * 0.24;
    heel.z -= h * (0.14 + 0.12 * sin(PI * u) ** 2);
  }
  const axis = heel.clone().sub(hip),
    distance = axis.length();
  axis.normalize();
  const bend = new V(0, 0, front > 0 ? -1 : 1);
  bend.addScaledVector(axis, -bend.dot(axis)).normalize();
  const half = h * (biped ? 0.49 : 0.48),
    offset = Math.sqrt(
      Math.max(h * h * 0.008, half * half - distance * distance * 0.25),
    );
  const knee = hip
    .clone()
    .lerp(heel, 0.5)
    .addScaledVector(bend, offset * (biped ? 1 : 0.57));
  return { toe, hip, knee, heel, lift: sin(PI * u) ** 2 };
}
export function valley({ part, limb, route, height, hunt }) {
  const rand = Math.random;
  // Weathered limestone fins between the forks, with a natural arch over the middle path.
  for (const s of hunt ? [55, 119, 214, 284] : [74, 134, 235, 278]) {
    const cx = route(0, s),
      cz = -s;
    for (const side of [-1, 1]) {
      const x = cx + side * 10;
      for (let j = 0; j < 5; j++) {
        const z = cz + 4 * j - 8,
          h = 9 + 7 * Math.cos(j * 0.72 - 1.4) + rand() * 3;
        for (let k = 0; k < 4; k++)
          part(
            "stone",
            k === 3 ? 0x4b652e : k % 2 ? 0x686351 : 0x585747,
            x + (rand() - 0.5) * 2,
            height(x, z) + h * (k * 0.226),
            z,
            8 - k * 0.55,
            h * 0.68,
            9,
            0.1,
            j,
            0.12 * side,
          );
        for (let n = 0; n < 9; n++)
          part(
            "rod",
            0x365024,
            x + side * (rand() * 5 - 2.5),
            h - 2,
            z + 3,
            0.085,
            2 + rand() * 7,
            0.085,
            0,
            0,
            0.06 * sin(n),
          );
      }
    }
    if (s < 100 || s > 260) {
      for (let j = -4; j <= 4; j++) {
        const x = cx + j * 2.45,
          y = 18 - 0.064 * (x - cx) ** 2;
        part("stone", 0x666556, x, y, cz, 7, 6, 9, 0.2, j * 0.3, -j * 0.14);
        part("stone", 0x486432, x, y + 2.4, cz, 7, 2.8, 8, 0, j);
        for (let n = 0; n < 5; n++)
          part(
            "rod",
            0x41502b,
            x + rand() * 2,
            y - 3,
            cz + 4,
            0.08,
            rand() * 6 + 1,
            0.09,
          );
      }
    }
  }
  for (let i = 0; i < 180; i++) {
    const x = rand() * 128 - 64,
      z = 22 - rand() * 389,
      y = height(x, z);
    if (y < -0.8) continue;
    for (let j = 0; j < 6; j++) {
      const a = (j * PI) / 3 + i,
        r = 1 + rand() * 2.2;
      const base = new V(x, y, z),
        tip = new V(x + r * sin(a), y + r * 0.62, z + r * cos(a));
      limb("rod", 0x49642f, base, tip, 0.057);
      for (let k = 1; k <= 5; k++) {
        const f = k / 6,
          p = base.clone().lerp(tip, f);
        part(
          "leaf",
          j % 2 ? 0x78983d : 0x366435,
          p.x,
          p.y + 0.16 * sin(PI * f),
          p.z,
          r * 0.42 * sin(PI * f),
          0.09,
          r * 0.32,
          -0.39,
          a,
        );
      }
    }
  }
}
