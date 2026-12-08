import * as THREE from "three";
import { terrainHeight, WORLD } from "../world/World.js";
import { makeRng } from "../core/noise.js";
import { makeFishGeometry, makeRayGeometry } from "./GeometryFactory.js";
import { makeCreatureMaterial } from "./creatureMaterial.js";

const FOG = {
  color: new THREE.Color(0x1d6c72),
  colorDeep: new THREE.Color(0x03181d),
  density: 0.0085,
};
const LIGHT = new THREE.Vector3(0.28, 1.0, 0.12).normalize();

const _target = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3();

// A creature that follows a wandering closed-ish circuit, always facing its
// velocity, with banking and terrain avoidance.
class Swimmer {
  constructor(mesh, opts = {}) {
    this.mesh = mesh;
    this.pos = opts.pos?.clone() ?? new THREE.Vector3();
    this.heading = opts.heading ?? new THREE.Vector3(1, 0, 0);
    this.speed = opts.speed ?? 4;
    this.turnRate = opts.turnRate ?? 0.7;
    this.center = opts.center?.clone() ?? new THREE.Vector3();
    this.orbitR = opts.orbitR ?? 60;
    this.yMin = opts.yMin ?? -14;
    this.yMax = opts.yMax ?? 34;
    this.bobAmp = opts.bobAmp ?? 2.5;
    this.bobFreq = opts.bobFreq ?? 0.18;
    this.phase = Math.random() * 100;
    this.prevHeading = this.heading.clone();
    this.bank = 0;
    this.vel = this.heading.clone().multiplyScalar(this.speed);
    this.avoid = 0;
    this.terrainClear = opts.terrainClear ?? 6;
  }

  update(dt, t) {
    const p = this.pos;
    const c = this.center;

    // Steering field: orbit the center, plus noise for organic wandering.
    _target.set(
      c.x + Math.cos(t * 0.05 + this.phase) * this.orbitR,
      c.y + Math.sin(t * this.bobFreq + this.phase) * this.bobAmp * 6,
      c.z + Math.sin(t * 0.05 + this.phase) * this.orbitR
    );
    // Add slow secondary drift so paths never look circular.
    _target.x += Math.sin(t * 0.11 + this.phase * 0.7) * this.orbitR * 0.35;
    _target.z += Math.cos(t * 0.13 + this.phase * 1.3) * this.orbitR * 0.35;

    _dir.copy(_target).sub(p).normalize();

    // Terrain avoidance: look ahead, push up over ridges.
    const aheadX = p.x + this.heading.x * 14;
    const aheadZ = p.z + this.heading.z * 14;
    const ground = terrainHeight(aheadX, aheadZ);
    const clearance = p.y - ground;
    let lift = 0;
    if (clearance < this.terrainClear + 6) {
      lift = (this.terrainClear + 6 - clearance) * 0.09;
    }
    _dir.y += lift;
    // Roam envelope
    if (p.y < this.yMin) _dir.y += (this.yMin - p.y) * 0.04;
    if (p.y > this.yMax) _dir.y -= (p.y - this.yMax) * 0.04;
    _dir.normalize();

    // Limit the turn rate for weight.
    const turn = _dir.dot(this.heading);
    const angle = Math.acos(THREE.MathUtils.clamp(turn, -1, 1));
    const maxTurn = this.turnRate * dt;
    if (angle > maxTurn) {
      // Slerp toward target by maxTurn.
      const axis = new THREE.Vector3().crossVectors(this.heading, _dir).normalize();
      if (axis.lengthSq() > 0.0001) {
        this.heading.applyAxisAngle(axis, maxTurn).normalize();
      }
    } else {
      this.heading.lerp(_dir, 0.4).normalize();
    }

    // Bank: compare heading change across frames.
    const cross = new THREE.Vector3().crossVectors(this.prevHeading, this.heading);
    const bankTarget = THREE.MathUtils.clamp(-cross.y * 14, -0.7, 0.7);
    this.bank += (bankTarget - this.bank) * Math.min(dt * 2.2, 1);
    this.prevHeading.copy(this.heading);

    this.vel.copy(this.heading).multiplyScalar(this.speed);
    p.addScaledVector(this.vel, dt);

    // Keep inside the basin.
    const r = Math.hypot(p.x, p.z);
    if (r > WORLD.radius * 0.95) {
      const k = (WORLD.radius * 0.95) / r;
      p.x *= k;
      p.z *= k;
    }
    // Hard floor
    const gy = terrainHeight(p.x, p.z) + this.terrainClear * 0.5;
    if (p.y < gy) p.y += (gy - p.y) * 0.2;

    // Orient mesh: -Z? Geometry is built with nose at +Z, so forward = +Z.
    this.mesh.position.copy(p);
    const look = new THREE.Vector3().copy(p).add(this.heading);
    this.mesh.up.set(0, 1, 0);
    this.mesh.lookAt(look);
    // Bank around local Z (roll).
    this.mesh.rotateZ(this.bank);
    // Slight pitch already comes from lookAt.
  }
}

export function createMegafauna(scene) {
  const rand = makeRng(777);
  const creatures = [];
  const materials = [];
  const group = new THREE.Group();
  group.name = "megafauna";
  scene.add(group);

  // ---------------- WHALES ----------------
  const whaleGeo = makeFishGeometry({
    length: 26,
    height: 3.4,
    width: 2.4,
    kind: "shark",
  });
  const whaleMat = makeCreatureMaterial({
    fog: FOG,
    lightDir: LIGHT,
    dorsal: 0x33474f,
    ventral: 0xbcc9c4,
    pattern: "spots",
    patternColor: 0x9fb6b0,
    waveAmp: 0.55,
    waveFreq: 4.2,
    rough: 0.75,
  });
  materials.push(whaleMat);
  const whales = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(whaleGeo, whaleMat);
    m.castShadow = true;
    // Whales should be big but readable; vary sizes.
    const s = 1.0 + i * 0.22;
    m.scale.setScalar(s);
    group.add(m);
    const swimmer = new Swimmer(m, {
      pos: new THREE.Vector3(
        (rand() - 0.5) * 120,
        8 + rand() * 18,
        (rand() - 0.5) * 120
      ),
      speed: 3.0 + rand() * 0.9,
      turnRate: 0.35,
      center: new THREE.Vector3(0, 16 + rand() * 8, 0),
      orbitR: 55 + rand() * 40,
      yMin: 0,
      yMax: 34,
      bobAmp: 2.2,
      bobFreq: 0.11 + rand() * 0.06,
      terrainClear: 9,
    });
    whales.push(swimmer);
    creatures.push(swimmer);
  }

  // ---------------- SHARKS ----------------
  const sharkGeo = makeFishGeometry({
    length: 8.5,
    height: 1.15,
    width: 0.85,
    kind: "shark",
  });
  const sharkMat = makeCreatureMaterial({
    fog: FOG,
    lightDir: LIGHT,
    dorsal: 0x384b52,
    ventral: 0xd3ded9,
    pattern: "none",
    waveAmp: 0.32,
    waveFreq: 6.0,
    rough: 0.4,
  });
  materials.push(sharkMat);

  const babySharkGeo = makeFishGeometry({ length: 4.2, height: 0.6, width: 0.42, kind: "shark" });
  const sharks = [];
  for (let i = 0; i < 5; i++) {
    const adult = i < 3;
    const m = new THREE.Mesh(adult ? sharkGeo : babySharkGeo, sharkMat);
    m.castShadow = true;
    group.add(m);
    const swimmer = new Swimmer(m, {
      pos: new THREE.Vector3((rand() - 0.5) * 150, -4 + rand() * 26, (rand() - 0.5) * 150),
      speed: (adult ? 5.5 : 4.5) + rand() * 1.6,
      turnRate: 0.85,
      center: new THREE.Vector3((rand() - 0.5) * 40, 6, (rand() - 0.5) * 40),
      orbitR: 35 + rand() * 55,
      yMin: -18,
      yMax: 26,
      bobAmp: 1.4,
      bobFreq: 0.16 + rand() * 0.1,
      terrainClear: 4.5,
    });
    sharks.push(swimmer);
    creatures.push(swimmer);
  }

  // ---------------- MANTA RAYS ----------------
  const rayGeo = makeRayGeometry();
  rayGeo.scale(6.5, 1.2, 5.4);
  const rayMat = makeCreatureMaterial({
    fog: FOG,
    lightDir: LIGHT,
    dorsal: 0x2c3f46,
    ventral: 0xc9d6d1,
    pattern: "none",
    waveAmp: 0.0,
    waveFreq: 3.0,
    rough: 0.5,
    doubleSide: true,
  });
  materials.push(rayMat);
  const rays = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(rayGeo, rayMat);
    // Ray wings are in the XZ plane already; the mesh forward is +Z.
    m.rotateX(0);
    group.add(m);
    const swimmer = new Swimmer(m, {
      pos: new THREE.Vector3((rand() - 0.5) * 140, 4 + rand() * 22, (rand() - 0.5) * 140),
      speed: 3.4 + rand() * 0.9,
      turnRate: 0.55,
      center: new THREE.Vector3((rand() - 0.5) * 50, 10, (rand() - 0.5) * 50),
      orbitR: 40 + rand() * 45,
      yMin: -10,
      yMax: 30,
      bobAmp: 2.6,
      bobFreq: 0.2 + rand() * 0.1,
      terrainClear: 6,
    });
    // Rays glide with a gentle roll; store it for animation.
    swimmer.flap = Math.random() * Math.PI * 2;
    rays.push(swimmer);
    creatures.push(swimmer);
  }

  // ---------------- WHALE SHARK (one, huge, slow) ----------------
  const leviathanGeo = makeFishGeometry({ length: 34, height: 4.2, width: 3.2, kind: "shark" });
  const leviathanMat = makeCreatureMaterial({
    fog: FOG,
    lightDir: LIGHT,
    dorsal: 0x27414a,
    ventral: 0xb7c8c2,
    pattern: "stripes",
    patternColor: 0x9fd8d2,
    waveAmp: 0.6,
    waveFreq: 4.0,
    rough: 0.7,
  });
  materials.push(leviathanMat);
  const leviathan = new THREE.Mesh(leviathanGeo, leviathanMat);
  group.add(leviathan);
  const leviathanSwimmer = new Swimmer(leviathan, {
    pos: new THREE.Vector3(40, 18, -30),
    speed: 2.1,
    turnRate: 0.22,
    center: new THREE.Vector3(0, 18, 0),
    orbitR: 85,
    yMin: 4,
    yMax: 30,
    bobAmp: 2.0,
    bobFreq: 0.07,
    terrainClear: 12,
  });
  creatures.push(leviathanSwimmer);

  return {
    group,
    creatures,
    whales,
    sharks,
    rays,
    leviathan: leviathanSwimmer,
    materials,
    update(dt, t) {
      for (const c of creatures) c.update(dt, t);
      for (const m of materials) m.uniforms.uTime.value = t;
    },
  };
}
