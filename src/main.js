import * as THREE from 'three';
import * as CANNON from 'cannon-es';

import { ForestPath } from './path.js';
import { RNG, clamp, smoothstep } from './util.js';
import { TerrainChunk, CHUNK_LENGTH, setTerrainTextures } from './terrain.js';
import { ForestChunk, createForestAssets, windUniforms } from './forest.js';
import { ObstacleSystem } from './obstacles.js';
import { CarPhysics } from './physics.js';
import { createCar } from './car.js';
import { Effects } from './effects.js';
import { createSky } from './sky.js';
import { ChaseCamera } from './camera.js';
import { createPost } from './post.js';
import {
  makeGroundTextures,
  makeBarkTextures,
  makeLeafAtlas,
  makeFernTexture,
  makeTyreTextures,
  makeFissureTexture,
  makeSoftSprite,
} from './textures.js';

const params = new URLSearchParams(location.search);
const seed = params.has('seed') ? parseInt(params.get('seed'), 10) || 1 : (Math.floor(Math.random() * 1e9) | 0);
const LOW = params.get('q') === 'low';
const RAW = params.get('raw') === '1';
const NOFOG = params.get('nofog') === '1';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  powerPreference: 'high-performance',
  stencil: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LOW ? 1 : 1.7));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = !LOW;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.16, 520);

const path = new ForestPath(seed);
const sky = createSky(scene, renderer);
if (NOFOG) scene.fog = null;

// --- textures ---------------------------------------------------------------
const groundTex = makeGroundTextures();
const barkTex = makeBarkTextures();
const leafTex = makeLeafAtlas();
const fernTex = makeFernTexture();
const tyreTex = makeTyreTextures();
const fissureTex = makeFissureTexture();
const glowTex = makeSoftSprite('rgba(220,245,170,1)', 'rgba(160,200,90,0)');
const aniso = renderer.capabilities.getMaxAnisotropy();
for (const t of [groundTex.map, groundTex.normalMap, groundTex.roughnessMap, barkTex.map, barkTex.normalMap, leafTex, fernTex, tyreTex.map, tyreTex.normalMap]) {
  if (t) t.anisotropy = Math.min(8, aniso);
}
setTerrainTextures(groundTex);
if (params.has('mat')) {
  const kind = params.get('mat');
  if (kind === 'normal') window.__basicTerrain = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
  if (kind === 'white') window.__basicTerrain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
}
if (params.get('basic') === '1') {
  const tm = (await import('./terrain.js')).getTerrainMaterial();
  tm.map = null; tm.normalMap = null; tm.roughnessMap = null;
  const solid = params.get('solid') === '1';
  const basicMat = new THREE.MeshBasicMaterial({ vertexColors: !solid, color: solid ? 0xff0000 : params.get('tint') === '1' ? 0xff0000 : 0xffffff });
  const origMeshAdd = null;
  window.__basicTerrain = basicMat;
}
const forestAssets = createForestAssets(barkTex, leafTex, fernTex);

// --- physics ----------------------------------------------------------------
const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0) });
world.broadphase = new CANNON.SAPBroadphase(world);
world.solver.iterations = 14;
world.solver.tolerance = 0.002;
world.defaultContactMaterial.friction = 0.5;
world.defaultContactMaterial.restitution = 0;
world.allowSleep = false;

const treePhysMat = new CANNON.Material('tree');
const obstaclePhysMat = new CANNON.Material('obstacle');
const vehiclePhysMat = new CANNON.Material('vehicle');
world.addContactMaterial(
  new CANNON.ContactMaterial(treePhysMat, vehiclePhysMat, { friction: 0.35, restitution: 0.05 }),
);
world.addContactMaterial(
  new CANNON.ContactMaterial(obstaclePhysMat, vehiclePhysMat, { friction: 0.4, restitution: 0.12 }),
);

const carPhysics = new CarPhysics(path, world);
const car = createCar(tyreTex);
scene.add(car.root);
for (const wheel of car.wheels) scene.add(wheel);
car.shadow.removeFromParent();
scene.add(car.shadow);
car.setLights(false);

const effects = new Effects(scene, path);

const obstacleAssets = {
  bark: barkTex,
  leafTex,
  fissureTex,
  glowTex,
  obstaclePhysMaterial: obstaclePhysMat,
  onErupt: (p, kind) => effects.erupt(p, kind),
  onDust: (p, progress) => {
    if (p && Math.random() < 0.55) effects.emitRoost(p, { x: 0, y: 0, z: 0 }, 0.35);
  },
};
const obstacles = new ObstacleSystem(path, seed ^ 0x2545f491, scene, world, obstacleAssets);

// --- streaming scenery ------------------------------------------------------
class StreamingWorld {
  constructor(path, seed, scene, world, assets, treeMat) {
    this.path = path;
    this.seed = seed;
    this.scene = scene;
    this.world = world;
    this.assets = assets;
    this.treeMat = treeMat;
    this.chunks = new Map();
  }

  ensure(carZ) {
    const base = Math.floor(-carZ / CHUNK_LENGTH);
    for (let k = base - 1; k <= base + 5; k++) {
      if (this.chunks.has(k)) continue;
      const terrain = new TerrainChunk(this.path, k);
      const forest = new ForestChunk(this.path, k, this.seed, this.assets);
      const bodies = [];
      for (const c of forest.treeColliders) {
        const body = new CANNON.Body({
          mass: 0,
          material: this.treeMat,
          position: new CANNON.Vec3(c.x, c.y + c.h * 0.5, c.z),
        });
        body.addShape(new CANNON.Cylinder(c.r * 1.05, c.r * 1.35, c.h, 6));
        this.world.addBody(body);
        bodies.push(body);
      }
      this.scene.add(terrain.group);
      this.scene.add(forest.group);
      this.chunks.set(k, { terrain, forest, bodies });
    }
    for (const [k, chunk] of this.chunks) {
      if (k < base - 2 || k > base + 7) {
        for (const b of chunk.bodies) this.world.removeBody(b);
        chunk.terrain.dispose();
        chunk.forest.dispose();
        this.chunks.delete(k);
      }
    }
  }
}

const streaming = new StreamingWorld(path, seed, scene, world, forestAssets, treePhysMat);
streaming.ensure(carPhysics.chassisBody.position.z);

// --- camera & post ----------------------------------------------------------
const chase = new ChaseCamera(camera, path);
const cp0 = carPhysics.chassisBody;
chase.snap(new THREE.Vector3(cp0.position.x, cp0.position.y, cp0.position.z), new THREE.Quaternion(cp0.quaternion.x, cp0.quaternion.y, cp0.quaternion.z, cp0.quaternion.w));
chase.update(0.016, new THREE.Vector3(cp0.position.x, cp0.position.y, cp0.position.z), new THREE.Quaternion(cp0.quaternion.x, cp0.quaternion.y, cp0.quaternion.z, cp0.quaternion.w), 0, 0, 0, 0);

const post = createPost(renderer, scene, camera);
if (LOW) post.bloom.enabled = false;

sky.follow(new THREE.Vector3(cp0.position.x, cp0.position.y, cp0.position.z));

// --- input ------------------------------------------------------------------
const keys = new Set();
const input = carPhysics.keys;
const onKey = (e, down) => {
  const code = e.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) e.preventDefault();
  if (down) keys.add(code);
  else keys.delete(code);
  if (down && code === 'KeyR') {
    carPhysics.reset(carPhysics.chassisBody.position.z);
  }
  if (down && code === 'KeyC') chase.mode = (chase.mode + 1) % 2;
};
window.addEventListener('keydown', (e) => onKey(e, true));
window.addEventListener('keyup', (e) => onKey(e, false));
window.addEventListener('blur', () => keys.clear());

let padPrev = {};
function readInput() {
  let throttle = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0;
  let brake = keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0;
  let steer = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
  let handbrake = keys.has('Space') ? 1 : 0;

  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const pad of pads) {
    if (!pad) continue;
    const ax = pad.axes[0] || 0;
    if (Math.abs(ax) > 0.12) steer = -ax;
    const rt = pad.buttons[7] ? pad.buttons[7].value : 0;
    const lt = pad.buttons[6] ? pad.buttons[6].value : 0;
    if (rt > 0.02) throttle = rt;
    if (lt > 0.02) brake = lt;
    if (pad.buttons[0] && pad.buttons[0].pressed) handbrake = 1;
    if (pad.buttons[9] && pad.buttons[9].pressed && !padPrev[9]) carPhysics.reset(carPhysics.chassisBody.position.z);
    padPrev = { 9: pad.buttons[9] ? pad.buttons[9].pressed : false };
  }
  input.throttle = throttle;
  input.brake = brake;
  input.steer = steer;
  input.handbrake = handbrake;
}

// --- loop -------------------------------------------------------------------
const clock = new THREE.Clock();
const carPos = new THREE.Vector3();
const carQuat = new THREE.Quaternion();
const fwd = new THREE.Vector3();
const dustTimer = [0, 0, 0, 0];
const skidAmounts = [0, 0, 0, 0];
let frames = 0;
let elapsed = 0;
let fadeDone = false;

function syncCar(dt) {
  const b = carPhysics.chassisBody;
  carPos.set(b.position.x, b.position.y, b.position.z);
  carQuat.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
  car.root.position.copy(carPos);
  car.root.quaternion.copy(carQuat);

  for (let i = 0; i < 4; i++) {
    const w = carPhysics.vehicle.wheelInfos[i].worldTransform;
    car.wheels[i].position.set(w.position.x, w.position.y, w.position.z);
    car.wheels[i].quaternion.set(w.quaternion.x, w.quaternion.y, w.quaternion.z, w.quaternion.w);
  }

  // contact shadow on the ground
  const gy = path.groundY(carPos.x, carPos.z);
  car.shadow.position.set(carPos.x, gy + 0.035, carPos.z);
  fwd.set(1, 0, 0).applyQuaternion(carQuat);
  const yaw = Math.atan2(-fwd.z, fwd.x);
  const qFlat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  car.shadow.quaternion.copy(qYaw).multiply(qFlat);

  // wheels, dust and skid
  const vel = b.velocity;
  const speed = Math.hypot(vel.x, vel.z);
  const hy = path.halfWidth(carPos.z);
  const lateral = Math.abs(carPos.x - path.x(carPos.z));
  const offroad = clamp((lateral - hy) / 4, 0, 1);
  const wheels = [];
  for (let i = 0; i < 4; i++) {
    const w = carPhysics.vehicle.wheelInfos[i];
    const snap = carPhysics.contactSnapshot ? carPhysics.contactSnapshot[i] : null;
    const contact = snap ? snap.contact : w.isInContact;
    const cp = snap ? snap.contactPoint : w.raycastResult.hitPointWorld;
    const normal = snap ? snap.normal : w.raycastResult.hitNormalWorld;
    const skidInfo = snap ? snap.skidInfo : w.skidInfo;
    const slip = clamp(1 - skidInfo, 0, 1);
    const spin = Math.abs(w.deltaRotation) * 42;
    const skidAmt = contact ? clamp(slip * 1.7 + spin * 0.25 + (offroad > 0.4 ? 0.3 : 0), 0, 1) : 0;
    skidAmounts[i] = skidAmt > 0.3 ? skidAmt : 0;
    wheels.push({ contact, contactPoint: cp, normal, sliding: skidAmt > 0.3 });
    dustTimer[i] -= dt;
    if (contact && dustTimer[i] <= 0 && speed > 2.5 && (skidAmt > 0.22 || offroad > 0.15)) {
      dustTimer[i] = 0.055;
      effects.emitWheelDust(cp, vel, clamp(skidAmt * 1.3 + offroad * 0.7, 0, 1), offroad > 0.2);
    }
    if (contact && i >= 2 && carPhysics.smoothed.throttle > 0.35 && (skidAmt > 0.5 || speed < 5) && dustTimer[(i + 2) % 4] <= 0) {
      effects.emitRoost(cp, vel, clamp(0.4 + skidAmt, 0, 1));
    }
  }
  effects.updateSkids(dt, wheels, skidAmounts);
  return speed;
}

function simulate(dt) {
  elapsed += dt;
  carPhysics.step(dt);
  const speed = syncCar(dt);

  const b = carPhysics.chassisBody;
  carPos.set(b.position.x, b.position.y, b.position.z);
  carQuat.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);

  effects.update(dt, carPos, null, speed);
  effects.shake = Math.min(1, effects.shake + carPhysics.impact * 0.6);

  obstacles.update(dt, carPos, b.position.z);
  streaming.ensure(b.position.z);
  sky.follow(carPos);

  windUniforms.uWindTime.value += dt * 0.9;

  if (!window.__freezeCam) {
    chase.update(
      dt,
      carPos,
      carQuat,
      speed,
      effects.shake,
      b.angularVelocity.y,
      Math.hypot(b.velocity.x, b.velocity.z),
    );
  }
}

function renderFrame() {
  if (RAW) renderer.render(scene, camera);
  else {
    post.setTime(elapsed);
    post.composer.render();
  }
  frames++;
  window.__frameCount = frames;
  if (!fadeDone && frames > 1) {
    fadeDone = true;
    document.getElementById('fade')?.classList.add('hidden');
    window.__ready = true;
  }
}

function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, clock.getDelta());
  readInput();
  simulate(dt);
  renderFrame();
}

const AUTO = new URLSearchParams(location.search).has('auto');
const _q = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const _desired = new THREE.Vector3();
const _right = new THREE.Vector3();

function autoSteer() {
  const b = carPhysics.chassisBody;
  const slope = path.slope(b.position.z);
  _desired.set(-slope, 0, -1).normalize();
  _q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
  _right.set(1, 0, 0).applyQuaternion(_q).setY(0).normalize();
  const targetYaw = Math.atan2(-_desired.z, _desired.x);
  const yaw = Math.atan2(-_right.z, _right.x);
  let err = targetYaw - yaw;
  while (err > Math.PI) err -= Math.PI * 2;
  while (err < -Math.PI) err += Math.PI * 2;
  return THREE.MathUtils.clamp(err * 1.8 - b.angularVelocity.y * 0.12, -1, 1);
}

window.__advance = (seconds, throttle = 0, steer = 0) => {
  input.throttle = throttle;
  input.brake = 0;
  input.steer = steer;
  const n = Math.max(1, Math.round(seconds * 60));
  for (let i = 0; i < n; i++) {
    if (AUTO && throttle > 0) input.steer = autoSteer();
    simulate(1 / 60);
  }
  input.throttle = 0;
  input.steer = 0;
  renderFrame();
  return { pos: { ...carPhysics.chassisBody.position }, speed: carPhysics.speed };
};
window.__render = renderFrame;

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LOW ? 1 : 1.7));
  renderer.setSize(w, h);
  post.setSize(w, h);
});

window.__frontier = { seed, path, carPhysics, world, obstacles, scene, camera, streaming, effects, renderer, post, sky };
requestAnimationFrame(tick);
