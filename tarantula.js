import * as T from "three";
const V = T.Vector3,
  up = new V(0, 1, 0),
  { sin, cos, PI } = Math;
const sphere = new T.SphereGeometry(1, 20, 14),
  taper = new T.CylinderGeometry(0.69, 1, 1, 10),
  fang = curvedFang();
function curvedFang() {
  const spine = new T.CatmullRomCurve3([
    new V(0, -0.32, 0.42),
    new V(0, -0.78, 1.28),
    new V(0, -1.66, 1.59),
    new V(0, -2.09, 0.87),
  ]);
  const g = new T.TubeGeometry(spine, 18, 0.5, 10, false),
    p = g.attributes.position;
  for (let j = 0; j < p.count; j++) {
    const t = Math.floor(j / 11) / 18;
    const q = new V()
      .fromBufferAttribute(p, j)
      .lerp(spine.getPointAt(t), t ** 1.4);
    p.setXYZ(j, q.x, q.y, q.z);
  }
  g.computeVertexNormals();
  return g;
}
const skin = (color) => new T.MeshStandardMaterial({ color, roughness: 0.85 });
const brown = skin(0x412518),
  black = skin(0x1c1310),
  rust = skin(0xb45a24),
  eye = new T.MeshStandardMaterial({
    color: 0x080408,
    roughness: 0.14,
    emissive: 0x411503,
  });
function shape(parent, g, m, x = 0, y = 0, z = 0, a = 1, b = 1, c = 1) {
  const o = new T.Mesh(g, m);
  parent.add(o);
  o.position.set(x, y, z);
  o.scale.set(a, b, c);
  return o;
}
// Tangential guard hairs, batched in each moving part's local space.
function fuzz(o, n, length) {
  const pts = [],
    rgb = [];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * PI * 2,
      y = Math.random() * 2 - 1,
      w = o.geometry === sphere ? Math.sqrt(1 - y * y) : 0.84 - y * 0.08;
    const x = w * cos(a),
      z = w * sin(a),
      l = length * (0.5 + Math.random());
    const startY = o.geometry === sphere ? y : y * 0.5;
    pts.push(
      x,
      startY,
      z,
      x * (1 + l),
      startY + l * 0.42,
      z * (1 + l) - l * 0.42,
    );
    const c = Math.random() * 0.36;
    rgb.push(0.035, 0.014, 0.009, c, c * 0.59, c * 0.32);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  o.add(
    new T.LineSegments(
      g,
      new T.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.58,
      }),
    ),
  );
}
function link(o, a, b, r) {
  const d = b.clone().sub(a);
  o.position.lerpVectors(a, b, 0.5);
  o.scale.set(r, d.length() + 0.12, r);
  o.quaternion.setFromUnitVectors(up, d.normalize());
}
export function tarantula(scene, home, id) {
  const root = new T.Group(),
    body = new T.Group();
  scene.add(root);
  root.add(body);
  root.position.copy(home);
  const rump = shape(body, sphere, brown, 0, 0.24, -1.64, 1.48, 1.28, 1.89);
  fuzz(rump, 7400, 0.104);
  const thorax = shape(body, sphere, black, 0, 0, 0.71, 1.37, 0.88, 1.46);
  fuzz(thorax, 3200, 0.085);
  for (let j = 0; j < 10; j++) {
    const a = (j * PI) / 5;
    shape(
      body,
      sphere,
      brown,
      0.64 * sin(a),
      0.76,
      0.71 + 0.65 * cos(a),
      0.105,
      0.09,
      0.58,
    ).rotation.y = a;
  }
  const jaws = [],
    palps = [],
    legs = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++)
      shape(
        body,
        sphere,
        eye,
        s * (0.14 + i * 0.19),
        0.58 - i * 0.047,
        1.84 - i * 0.035,
        i === 0 ? 0.15 : 0.1,
        0.13,
        0.14,
      );
    const jaw = shape(
      body,
      sphere,
      brown,
      s * 0.38,
      -0.22,
      1.98,
      0.41,
      0.58,
      0.5,
    );
    jaws.push(jaw);
    shape(jaw, fang, skin(0x311813)).rotation.z = s * 0.14;
    const palp = shape(
      body,
      sphere,
      black,
      s * 1.04,
      -0.36,
      1.95,
      0.24,
      0.29,
      1,
    );
    palps.push(palp);
    palp.rotation.x = 0.46;
    palp.rotation.y = s * 0.33;
    fuzz(palp, 500, 0.24);
    for (let i = 0; i < 4; i++) {
      const segments = [brown, black, black, black].map((m) =>
        shape(root, taper, m),
      );
      fuzz(segments[0], 460, 0.23);
      fuzz(segments[1], 370, 0.18);
      legs.push({
        s,
        i,
        segments,
        knee: shape(root, sphere, rust),
        ankle: shape(root, sphere, brown),
        foot: null,
        phase: ((i + (s > 0 ? 1 : 0)) % 2) * 0.5,
      });
    }
  }
  const shade = shape(
    scene,
    new T.CircleGeometry(1, 32),
    new T.MeshBasicMaterial({
      color: 0x050408,
      transparent: true,
      opacity: 0.55,
    }),
    0,
    0,
    0,
    2.7,
    3.6,
    1,
  );
  shade.rotation.x = -PI / 2;
  const spinneret = shape(
    body,
    sphere,
    black,
    0.33,
    -0.17,
    -3.37,
    0.16,
    0.16,
    0.34,
  );
  shape(body, sphere, black, -0.33, -0.17, -3.37, 0.16, 0.16, 0.34);
  let grip = 0,
    groomTime = -1,
    wasHolding = false;
  const grasp = new V(),
    release = new V();
  let yaw = PI + (id * PI * 2) / 3,
    cycle = 0,
    speed = 0,
    attack = -1,
    cooldown = 1.8 + id,
    time = 0;
  const contacts = legs.map(() => new V());
  const forward = new V(),
    smooth = T.MathUtils.smoothstep;
  function update(
    dt,
    target,
    inspect,
    canStrike = true,
    holding = false,
    runner = null,
    cargo = null,
  ) {
    time += dt;
    if (wasHolding && !holding) {
      groomTime = 0;
      release.copy(grasp);
    }
    wasHolding = holding;
    if (groomTime >= 0) groomTime += dt;
    const grooming = groomTime >= 0 && groomTime < 4.4 && !canStrike;
    const groom = grooming
      ? smooth(groomTime, 0.75, 1.45) * (1 - smooth(groomTime, 3.6, 4.4))
      : 0;
    grip = T.MathUtils.damp(grip, holding ? 1 : 0, holding ? 11 : 6, dt);
    cooldown -= dt;
    const pos = root.position;
    const haul = cargo?.state === "hoist",
      climb = haul ? cargo.climbing : 0;
    const walking = haul
      ? (Math.abs(cargo.walk - (cargo.previousWalk || 0)) *
          cargo.pull.length()) /
        dt
      : 0;
    if (haul) {
      cargo.previousWalk = cargo.walk;
      yaw = cargo.heading ?? yaw;
    }
    shade.visible = climb < 0.1;
    // Read the bend ahead, rather than aiming at the car's current position.
    const aim = runner
      ? runner.path.getPointAt(runner.intercept / runner.length)
      : target;
    const delta = aim.clone().setY(0).sub(pos),
      distance = delta.length();
    const diff = Math.atan2(delta.x, delta.z) - yaw;
    const turn =
      attack < 0 && !holding && !grooming && !haul
        ? T.MathUtils.clamp(
            Math.atan2(sin(diff), cos(diff)),
            -1.45 * dt,
            1.45 * dt,
          )
        : 0;
    yaw += turn;
    if (
      canStrike &&
      attack < 0 &&
      (!runner || (runner.eta <= 1.0 && runner.eta > 0.89)) &&
      distance < 7.9 &&
      cooldown <= 0 &&
      cos(diff) > 0.96
    )
      attack = 0;
    forward.set(sin(yaw), 0, cos(yaw));
    root.rotation.y = yaw;
    const envelope = (a, b, c, d) =>
      smooth(attack, a, b) * (1 - smooth(attack, c, d));
    const brace = envelope(0, 0.23, 0.28, 0.61),
      rear = envelope(0.18, 0.58, 0.62, 0.96),
      snap = envelope(0.58, 0.98, 1.13, 2.14);
    const desiredSpeed =
      attack >= 0 || holding || grooming || haul
        ? 0
        : Math.max(0, cos(diff)) *
          T.MathUtils.clamp((distance - (runner ? 5.6 : 6.6)) * 2, -2.7, 5.7);
    speed = T.MathUtils.damp(speed, desiredSpeed, attack >= 0 ? 16 : 6, dt);
    pos.addScaledVector(forward, speed * dt);
    const pace = walking + Math.abs(speed) + (Math.abs(turn) * 4) / dt;
    cycle += Math.min(2.15, pace * 0.32) * dt;
    const load = Math.min(1, pace * 0.36) * (attack < 0 ? 1 : 0);
    body.position.set(
      0.12 * load * sin(cycle * 2 * PI),
      1.6 +
        0.04 * sin(time * 3) +
        0.12 * load * sin(cycle * 4 * PI) -
        brace * 0.36 +
        rear * 0.46 -
        snap * 0.36,
      2.18 * snap - 0.46 * rear + 0.24 * grip,
    );
    body.rotation.x =
      -rear * 0.31 + snap * 0.17 + 0.035 * load * sin(cycle * 4 * PI);
    body.rotation.z = 0.08 * load * sin(cycle * 2 * PI);
    rump.rotation.x = 0.28 * rear - 0.09 * snap + 0.045 * sin(time * 2);
    jaws.forEach((j, k) => {
      j.rotation.z = (k ? 1 : -1) * (0.14 + rear * 0.56 - snap * 0.22);
      j.rotation.x = -rear * 0.45 - snap * 0.61 - grip * 0.87;
    });
    palps.forEach(
      (p, k) =>
        (p.rotation.x =
          0.45 +
          0.09 * sin(time * 3 + k * PI) -
          rear * 0.95 +
          snap * 0.24 -
          grip * 0.42 +
          groom * (0.4 + 0.36 * sin(groomTime * 9 + k * PI))),
    );
    shade.position
      .copy(pos)
      .addScaledVector(forward, 2.4 * snap)
      .setY(0.08);
    const prey = target.clone().sub(pos).applyAxisAngle(up, -yaw);
    const intercept = aim.clone().sub(pos).applyAxisAngle(up, -yaw);
    if (holding) grasp.copy(prey);
    else if (grip > 0) grasp.copy(release);
    for (const leg of legs) {
      const { s, i, knee, ankle, segments } = leg;
      const rest = new V(
        s * [3.6, 5.35, 5.6, 4.4][i],
        0.09,
        [5.2, 2.12, -1.6, -4.4][i],
      );
      const desired = rest.clone().applyAxisAngle(up, yaw).add(pos);
      if (haul) desired.y = rest.y;
      if (!leg.foot) leg.foot = desired.clone();
      // A step has a fixed liftoff and landing, independent of body movement.
      // During stance the foot isn't integrated or dragged along with its hip.
      const phase = (cycle + leg.phase + i * 0.032) % 1;
      if (
        !leg.stride &&
        attack < 0 &&
        leg.foot.distanceTo(desired) > 0.55 &&
        phase < 0.41
      ) {
        const duration = T.MathUtils.clamp(
          0.97 / Math.max(1, pace),
          0.15,
          0.32,
        );
        const lead = rest
          .clone()
          .applyAxisAngle(up, yaw + (turn / dt) * duration * 1.25)
          .add(pos)
          .addScaledVector(forward, speed * duration * 1.3);
        leg.stride = { from: leg.foot.clone(), to: lead, duration, t: 0 };
      }
      if (leg.stride) {
        const st = leg.stride;
        st.t = Math.min(1, st.t + dt / st.duration);
        leg.foot.lerpVectors(st.from, st.to, smooth(st.t, 0, 1));
        leg.foot.y +=
          sin(st.t * PI) * (0.44 + 0.12 * st.from.distanceTo(st.to));
        if (st.t >= 1) leg.stride = null;
      }
      const tip = leg.foot.clone().sub(pos).applyAxisAngle(up, -yaw);
      if (haul) {
        const stationZ = leg.foot
          .clone()
          .applyAxisAngle(up, (-cargo.i * PI * 2) / 3).z;
        tip.y += cargo.ramp(stationZ);
      }
      if (i < 2) {
        const lift = envelope(
          0.18 + i * 0.075,
          0.61 + i * 0.045,
          0.63 + i * 0.04,
          0.99 + i * 0.04,
        );
        tip.lerp(
          new V(s * (i ? 4.15 : 3.38), i ? 2.33 : 3.64, i ? 3.8 : 5.35),
          lift,
        );
        const close = smooth(attack, 0.77, 1.01);
        const reach = intercept
          .clone()
          .add(
            new V(
              s * (2.46 - close * 1.04),
              0.52 - close * 0.6,
              i ? -0.96 : 0.72,
            ),
          );
        tip.lerp(reach.clampLength(0, 8.2), snap);
        if (holding && cargo) {
          const point = cargo.hull.contact(s, i, root);
          leg.pad = root.worldToLocal(point);
          if (haul && s === 1 && !i) {
            const anchor = root.worldToLocal(cargo.socket.point.clone());
            leg.pad.lerp(anchor, cargo.fasten);
          }
        }
        if (leg.pad) tip.lerp(leg.pad, grip);
        const stroke =
          groom *
          (0.5 +
            0.5 *
              (s === 1 ? 1 : -1) *
              Math.tanh(3 * sin((groomTime - 1) * 2.35)));
        if (i === 0)
          tip.lerp(
            new V(
              s * (0.73 + 0.22 * cos(time * 7)),
              1.15 + 0.34 * sin(time * 7),
              2.63 + 0.27 * cos(time * 7),
            ),
            stroke,
          );
      }
      if (!leg.filtered) leg.filtered = tip.clone();
      const shift = tip
        .clone()
        .sub(leg.filtered)
        .clampLength(0, dt * 14);
      leg.filtered.add(shift);
      tip.copy(leg.filtered);
      const hip = new V(s * 0.95, 0, 1.48 - i * 0.68)
        .applyQuaternion(body.quaternion)
        .add(body.position);
      // Keep the distal joints on their own side. A fixed outward bias avoids
      // a direction reversal when the foot crosses the hip during a grab.
      const out = new V(
        s * [0.65, 1, 1, 0.7][i],
        0,
        [0.78, 0.26, -0.28, -0.75][i],
      ).normalize();
      const heel = tip.clone().addScaledVector(out, -0.48);
      heel.y += 0.29;
      const low = heel.clone().addScaledVector(out, 0.24);
      if (i < 2 && grip > 0.01) low.x += s * grip * 1.46;
      low.y += 1.21;
      const femur = [3.46, 3.16, 3.18, 3.66][i],
        tibia = femur + 0.24;
      const axis = low.clone().sub(hip);
      axis.x = s * Math.max(0.84, s * axis.x);
      const dist = Math.min(axis.length(), femur + tibia - 0.14);
      axis.normalize();
      const correction = hip.clone().addScaledVector(axis, dist).sub(low);
      low.add(correction);
      heel.add(correction);
      tip.addScaledVector(correction, i < 2 ? 1 - grip : 1);
      contacts[i + (s > 0 ? 4 : 0)].copy(tip).applyAxisAngle(up, yaw).add(pos);
      // Project the previous bend onto the new joint plane. Limit the rate
      // of pole rotation and never choose the mirrored knee solution.
      const pole = new V(0, 1.25, [0.12, -0.22, -0.16, -0.22][i]);
      pole.addScaledVector(axis, -pole.dot(axis));
      if (!leg.bend) leg.bend = pole.clone().normalize();
      const prior = leg.bend;
      prior.addScaledVector(axis, -prior.dot(axis)).normalize();
      if (pole.lengthSq() > 0.08) {
        pole.normalize();
        if (prior.y < 0) prior.lerp(pole, 0.16);
        prior.lerp(pole, 1 - Math.exp(-dt * 10)).normalize();
      }
      pole.copy(prior);
      const along = (femur * femur - tibia * tibia + dist * dist) / (2 * dist);
      const high = hip
        .clone()
        .addScaledVector(axis, along)
        .addScaledVector(
          pole,
          Math.sqrt(Math.max(0.03, femur * femur - along * along)),
        );
      link(segments[0], hip, high, 0.43);
      link(segments[1], high, low, 0.35);
      link(segments[2], low, heel, 0.234);
      link(segments[3], heel, tip, 0.17);
      knee.position.copy(high);
      knee.scale.setScalar(0.39);
      ankle.position.copy(low);
      ankle.scale.setScalar(0.25);
    }
    const center = contacts[0]
      .clone()
      .add(contacts[4])
      .add(contacts[1])
      .add(contacts[5])
      .multiplyScalar(0.25);
    const hit =
      !inspect &&
      !holding &&
      attack >= 0.99 &&
      attack < 1.12 &&
      center.distanceTo(target) < 1.05;
    if (attack >= 0) {
      attack += dt;
      if (attack > 2.24) {
        attack = -1;
        cooldown = 1.6 + id * 0.46;
      }
    }
    return hit;
  }
  return { root, update, contacts, spinneret };
}
