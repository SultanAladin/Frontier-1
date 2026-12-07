// Vehicle physics: cannon-es RaycastVehicle with an analytic terrain contact
// model, a geared engine, load-sensitive tyres, aero and a chassis skid-plate
// contact solver so the car never sinks through the ground.

import * as CANNON from 'cannon-es';

const FIXED_STEP = 1 / 120;
const WHEEL_RADIUS = 0.36;
const WHEELBASE = 2.62;
const TRACK = 1.74;
const MASS = 1180;

const GEARS = [3.6, 2.72, 2.14, 1.74, 1.45, 1.24];
const FINAL_DRIVE = 4.1;
const DRIVE_EFF = 0.9;
const IDLE_RPM = 950;
const REDLINE = 7000;

function torqueAt(rpm) {
  // Nm, broad rally-style curve
  const r = Math.max(0, Math.min(1, (rpm - 800) / (REDLINE - 800)));
  const peak = Math.exp(-((r - 0.52) ** 2) / 0.1);
  const low = 0.55 + 0.45 * Math.min(1, (rpm - 800) / 1300);
  const high = 1 - 0.45 * Math.max(0, (r - 0.75) / 0.25);
  return 345 * low * (0.62 + 0.55 * peak) * high;
}

const tmpV = new CANNON.Vec3();
const tmpV2 = new CANNON.Vec3();
const tmpN = new CANNON.Vec3();

export class CarPhysics {
  constructor(path, world) {
    this.path = path;
    this.world = world;
    this.keys = {
      throttle: 0,
      brake: 0,
      steer: 0,
      handbrake: 0,
    };
    this.smoothed = { throttle: 0, brake: 0, steer: 0 };
    this.gear = 1;
    this.shiftTimer = 0;
    this.rpm = IDLE_RPM;
    this.wheelSpin = [0, 0, 0, 0];
    this.surface = ['trail', 'trail', 'trail', 'trail'];
    this.time = 0;
    this.airTime = 0;
    this.impact = 0;
    this.wheelGroups = [];
    this.contactDebug = [];

    const vehicleMat = new CANNON.Material('vehicle');
    const groundMat = new CANNON.Material('ground');
    this.vehicleMat = vehicleMat;

    // The ground proxy lets the raycast vehicle compute contact response against
    // a (virtually) infinite-mass surface at the sampled hit point.
    this.groundBody = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.STATIC,
      material: groundMat,
      position: new CANNON.Vec3(0, 0, 0),
    });
    this.groundBody.invInertia.setZero();
    this.groundBody.updateMassProperties();

    const contact = new CANNON.ContactMaterial(vehicleMat, groundMat, {
      friction: 0.9,
      restitution: 0,
      contactEquationStiffness: 1e8,
      contactEquationRelaxation: 3,
    });
    world.addContactMaterial(contact);
    this.groundMat = groundMat;

    const chassisShape = new CANNON.Box(new CANNON.Vec3(0.91, 0.34, 2.02));
    const chassisBody = new CANNON.Body({
      mass: MASS,
      material: vehicleMat,
      position: new CANNON.Vec3(0, 2, 0),
      linearDamping: 0.02,
      angularDamping: 0.24,
      allowSleep: false,
    });
    chassisBody.addShape(chassisShape, new CANNON.Vec3(0, 0.12, 0));
    this.chassisBody = chassisBody;
    this.chassisShape = chassisShape;

    const vehicle = new CANNON.RaycastVehicle({
      chassisBody,
      indexRightAxis: 2,
      indexForwardAxis: 0,
      indexUpAxis: 1,
    });
    this.vehicle = vehicle;

    const wheelOptions = {
      radius: WHEEL_RADIUS,
      directionLocal: new CANNON.Vec3(0, -1, 0),
      axleLocal: new CANNON.Vec3(0, 0, 1),
      suspensionStiffness: 30,
      suspensionRestLength: 0.29,
      maxSuspensionTravel: 0.26,
      maxSuspensionForce: 42000,
      dampingRelaxation: 2.1,
      dampingCompression: 3.6,
      frictionSlip: 1.85,
      rollInfluence: 0.02,
      customSlidingRotationalSpeed: -24,
      useCustomSlidingRotationalSpeed: true,
      chassisConnectionPointLocal: new CANNON.Vec3(),
    };

    const x = TRACK / 2;
    const z = WHEELBASE / 2;
    // local car frame: +X forward, +Z right, +Y up
    const pts = [
      [z, -x], // front left
      [z, x], // front right
      [-z, -x], // rear left
      [-z, x], // rear right
    ];
    for (let i = 0; i < 4; i++) {
      const [cx, cz] = pts[i];
      wheelOptions.chassisConnectionPointLocal.set(cx, 0.03, cz);
      wheelOptions.frictionSlip = i < 2 ? 1.9 : 1.78;
      vehicle.addWheel({ ...wheelOptions });
      this.wheelGroups.push(i < 2 ? 'front' : 'rear');
    }
    this.vehicle.addToWorld(world);

    // analytic terrain injection into the wheel ray queries
    this._installRayTest();

    // chassis skid-plate contact points (local space, around the box)
    this.contactPoints = [];
    const px = 0.9;
    const pz = 2.0;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        this.contactPoints.push(new CANNON.Vec3(sx * px, -0.3, sz * pz));
        this.contactPoints.push(new CANNON.Vec3(sx * px, 0.34, sz * pz));
      }
      this.contactPoints.push(new CANNON.Vec3(sx * px, -0.3, 0));
      this.contactPoints.push(new CANNON.Vec3(sx * px, 0.34, 0));
    }
    this.contactPoints.push(new CANNON.Vec3(0, -0.34, -pz));
    this.contactPoints.push(new CANNON.Vec3(0, -0.34, pz));

    this.contactImpulseMax = 0;
    world.addEventListener('preStep', () => this._chassisContacts());

    // impact detection
    chassisBody.addEventListener('collide', (e) => {
      const rel = e.contact.getImpactVelocityAlongNormal?.() ?? 0;
      const speed = Math.abs(rel);
      if (speed > 3) this.impact = Math.max(this.impact, Math.min(1, speed / 18));
    });

    this.spawnZ = -6;
    this.reset();
  }

  _installRayTest() {
    const world = this.world;
    const path = this.path;
    const proxy = this.groundBody;
    const origRayTest = world.rayTest.bind(world);
    const tmpResult = new CANNON.RaycastResult();

    const terrainHit = (from, to) => {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dz = to.z - from.z;
      const len = Math.hypot(dx, dy, dz);
      if (len < 1e-5) return null;
      const f = (s) => {
        const y = from.y + dy * s;
        const gy = path.groundY(from.x + dx * s, from.z + dz * s);
        return y - gy;
      };
      let prevS = 0;
      let prevF = f(0);
      if (prevF <= 0) {
        // already under the surface: immediate contact, push straight out
        const n = path.normal(from.x, from.z);
        return { s: 0, dist: 0, point: from, normal: n };
      }
      const steps = 6;
      for (let i = 1; i <= steps; i++) {
        const s = i / steps;
        const fs = f(s);
        if (fs <= 0) {
          let a = prevS;
          let b = s;
          for (let k = 0; k < 9; k++) {
            const m = (a + b) * 0.5;
            if (f(m) > 0) a = m;
            else b = m;
          }
          const sm = (a + b) * 0.5;
          const px = from.x + dx * sm;
          const py = from.y + dy * sm;
          const pz = from.z + dz * sm;
          return {
            s: sm,
            dist: sm * len,
            point: new CANNON.Vec3(px, py, pz),
            normal: path.normal(px, pz),
          };
        }
        prevS = s;
        prevF = fs;
      }
      return null;
    };

    world.rayTest = (from, to, result) => {
      origRayTest(from, to, tmpResult);
      const th = terrainHit(from, to);
      const propHit = tmpResult.hasHit;
      if (th && (!propHit || th.dist < tmpResult.distance)) {
        proxy.position.set(th.point.x, th.point.y, th.point.z);
        result.reset();
        result.hasHit = true;
        result.body = proxy;
        result.shape = null;
        result.hitFaceIndex = -1;
        result.distance = th.dist;
        result.hitPointWorld.set(th.point.x, th.point.y, th.point.z);
        result.hitNormalWorld.set(th.normal.x, th.normal.y, th.normal.z);
        result.ray = null;
      } else {
        result.reset();
        if (propHit) {
          result.hasHit = true;
          result.body = tmpResult.body;
          result.shape = tmpResult.shape;
          result.hitFaceIndex = tmpResult.hitFaceIndex;
          result.distance = tmpResult.distance;
          result.hitPointWorld.copy(tmpResult.hitPointWorld);
          result.hitNormalWorld.copy(tmpResult.hitNormalWorld);
          result.ray = tmpResult.ray;
        }
      }
    };
  }

  reset(z) {
    const body = this.chassisBody;
    if (z === undefined) {
      z = body.position.z;
      if (!Number.isFinite(z)) z = -6;
    }
    // snap to the trail centre at this station
    const x = this.path.x(z);
    const y = this.path.groundY(x, z) + 0.56;
    body.position.set(x, y, z);
    const slope = this.path.slope(z);
    const yaw = Math.atan2(1, -slope);
    body.quaternion.setFromEuler(0, yaw, 0);
    body.velocity.setZero();
    body.angularVelocity.setZero();
    body.force.setZero();
    body.torque.setZero();
    body.wakeUp();
    this.vehicle.wheelInfos.forEach((w) => {
      w.suspensionLength = w.suspensionRestLength;
      w.suspensionForce = 0;
      w.isInContact = false;
      w.rotation = 0;
      w.deltaRotation = 0;
    });
    this.gear = 1;
    this.shiftTimer = 0;
    this.rpm = IDLE_RPM;
    this.airTime = 0;
    this.reverse = false;
  }

  get speed() {
    return this.chassisBody.velocity.length();
  }
  get forwardSpeed() {
    const q = this.chassisBody.quaternion;
    tmpV.set(1, 0, 0);
    const f = q.vmult(tmpV, new CANNON.Vec3());
    return this.chassisBody.velocity.dot(f);
  }
  get lateralOffset() {
    const p = this.chassisBody.position;
    return p.x - this.path.x(p.z);
  }

  updateInputs(dt) {
    const k = this.keys;
    const s = this.smoothed;
    s.throttle += (k.throttle - s.throttle) * Math.min(1, dt * 9);
    s.brake += (k.brake - s.brake) * Math.min(1, dt * 12);
    // speed-sensitive steering with a rate limiter
    const spd = Math.abs(this.forwardSpeed);
    const maxSteer = 0.52 - 0.38 * Math.min(1, spd / 38);
    const target = k.steer * maxSteer;
    const rate = 5.2 * dt;
    s.steer += Math.max(-rate, Math.min(rate, target - s.steer));
    this.steerAngle = s.steer;
  }

  applyControls(dt) {
    this.updateInputs(dt);
    const v = this.vehicle;
    const fs = this.forwardSpeed;
    const absSpeed = Math.abs(fs);
    const s = this.smoothed;

    // gearbox
    this.rpm = this._engineRpm(absSpeed);
    this.shiftTimer = Math.max(0, this.shiftTimer - dt);
    if (this.shiftTimer === 0) {
      if (this.rpm > 6650 && this.gear < GEARS.length) {
        this.gear++;
        this.shiftTimer = 0.16;
        this.impact = Math.max(this.impact, 0.06);
      } else if (this.rpm < 2500 && this.gear > 1) {
        this.gear--;
        this.shiftTimer = 0.12;
      }
    }
    const shiftCut = this.shiftTimer > 0 ? 0.15 : 1;
    const g = GEARS[this.gear - 1] * FINAL_DRIVE;

    let engineForce = 0;
    if (s.throttle > 0.01 && absSpeed < 52) {
      const torque = torqueAt(this.rpm) * s.throttle * shiftCut;
      engineForce = (torque * g * DRIVE_EFF) / WHEEL_RADIUS;
    }
    // reverse
    if (this.keys.brake > 0.1 && fs < 1.0 && s.throttle < 0.1) {
      this.reverse = true;
    }
    if (this.reverse && this.keys.brake > 0.1) {
      engineForce = -4200 * this.keys.brake;
      this.gear = 1;
    }
    if (this.keys.throttle > 0.1 && fs > -0.5) this.reverse = false;

    // drive split: rear biased AWD
    const wheels = v.wheelInfos;
    for (let i = 0; i < 4; i++) {
      const front = i < 2;
      const share = front ? 0.2 : 0.3;
      v.applyEngineForce(engineForce * share, i);
    }

    // brakes
    const brakeF = this.smoothed.brake * 4200;
    const hand = this.keys.handbrake;
    for (let i = 0; i < 4; i++) {
      const rear = i >= 2;
      v.setBrake(brakeF * (rear ? 0.7 : 1.0) + (rear ? hand * 5200 : 0), i);
    }
    // handbrake rear grip loss
    for (let i = 0; i < 4; i++) {
      const front = i < 2;
      const w = wheels[i];
      w.frictionSlip = front ? 1.9 : hand > 0.4 ? 0.95 : 1.78;
      if (front) {
        v.setSteeringValue(s.steer, i);
      } else {
        v.setSteeringValue(s.steer * 0.03, i);
      }
    }

    // off-trail drag & grip
    const u = Math.abs(this.lateralOffset);
    const hw = this.path.halfWidth(this.chassisBody.position.z);
    const off = Math.max(0, u - hw);
    const offFactor = Math.min(1, off / 3);
    this.offTrail = offFactor;
    if (offFactor > 0) {
      const vv = this.chassisBody.velocity;
      const dragF = 2600 * offFactor + 160 * offFactor * absSpeed;
      if (absSpeed > 0.1) {
        this.chassisBody.applyForce(
          new CANNON.Vec3((-vv.x / absSpeed) * dragF, 0, (-vv.z / absSpeed) * dragF),
        );
      }
    }

    // aero drag + downforce
    const vel = this.chassisBody.velocity;
    const sp = vel.length();
    if (sp > 0.1) {
      const drag = 0.72 * sp * sp;
      this.chassisBody.applyForce(
        new CANNON.Vec3((-vel.x / sp) * drag, 0, (-vel.z / sp) * drag),
      );
    }
    tmpV.set(0, 1, 0);
    this.chassisBody.vectorToWorldFrame(tmpV, tmpN);
    const down = -0.62 * sp * sp * (this.vehicle.numWheelsOnGround > 2 ? 1 : 0.15);
    this.chassisBody.applyForce(tmpN.scale(down, new CANNON.Vec3()));
  }

  _engineRpm(absSpeed) {
    const wheelRpm = (absSpeed / (2 * Math.PI * WHEEL_RADIUS)) * 60;
    let rpm = wheelRpm * GEARS[this.gear - 1] * FINAL_DRIVE;
    if (this.smoothed.throttle > 0.1 && absSpeed < 1.2) rpm = Math.max(rpm, 1500);
    return Math.max(IDLE_RPM, Math.min(REDLINE, rpm));
  }

  _chassisContacts() {
    const body = this.chassisBody;
    const dt = this.world.dt || FIXED_STEP;
    const path = this.path;
    let maxImp = 0;
    for (const local of this.contactPoints) {
      body.pointToWorldFrame(local, tmpV);
      const gy = path.groundY(tmpV.x, tmpV.z);
      const pen = gy - tmpV.y;
      if (pen <= 0) continue;
      const n = path.normal(tmpV.x, tmpV.z);
      tmpN.set(n.x, n.y, n.z);
      body.getVelocityAtWorldPoint(tmpV, tmpV2);
      const vn = tmpV2.dot(tmpN);
      let fn = 90000 * pen - 3500 * vn;
      if (fn < 0) fn = 0;
      if (fn > 45000) fn = 45000;
      const jn = fn * dt;
      const rel = tmpV.vsub(body.position);
      const imp = tmpN.scale(jn, new CANNON.Vec3());
      body.applyImpulse(imp, rel);
      maxImp = Math.max(maxImp, jn);
      // tangent friction
      const vtan = tmpV2.vsub(tmpN.scale(tmpV2.dot(tmpN), new CANNON.Vec3()));
      const vtLen = vtan.length();
      if (vtLen > 0.01) {
        const maxF = 0.85 * jn;
        const jt = Math.min(maxF, vtLen * 18 * dt * MASS * 0.06);
        vtan.scale(-jt / vtLen, vtan);
        body.applyImpulse(vtan, rel);
      }
    }
    this.contactImpulseMax = maxImp;
  }

  step(dt) {
    this.time += dt;
    this.applyControls(dt);
    this.world.step(FIXED_STEP, dt, 6);
    this.contactSnapshot = this.vehicle.wheelInfos.map((w) => ({
      contact: w.isInContact,
      suspensionLength: w.suspensionLength,
      skidInfo: w.skidInfo,
      contactPoint: { x: w.raycastResult.hitPointWorld.x, y: w.raycastResult.hitPointWorld.y, z: w.raycastResult.hitPointWorld.z },
      normal: { x: w.raycastResult.hitNormalWorld.x, y: w.raycastResult.hitNormalWorld.y, z: w.raycastResult.hitNormalWorld.z },
      frictionSlip: w.frictionSlip,
    }));
    for (let i = 0; i < 4; i++) this.vehicle.updateWheelTransform(i);
    this.impact *= Math.exp(-dt * 4);
    const wheelsOnGround = this.vehicle.numWheelsOnGround;
    if (wheelsOnGround === 0) this.airTime += dt;
    else this.airTime = 0;
    // fell off the world
    const p = this.chassisBody.position;
    if (p.y < this.path.groundY(p.x, p.z) - 6 || !Number.isFinite(p.y)) {
      this.reset(p.z);
    }
  }

  wheelInfo(i) {
    const w = this.vehicle.wheelInfos[i];
    const t = w.worldTransform;
    return {
      position: t.position,
      quaternion: t.quaternion,
      radius: w.radius,
      steering: w.steering,
      rotation: w.rotation,
      contact: w.isInContact,
      suspensionLength: w.suspensionLength,
      sliding: w.sliding || w.skidInfo < 0.85,
      contactPoint: w.raycastResult.hitPointWorld,
      normal: w.raycastResult.hitNormalWorld,
      friction: w.frictionSlip,
    };
  }
}
