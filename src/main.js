import * as THREE from 'three';
import { createSky, skyUniforms } from './gfx/sky.js';
import { createFloor, floorUniforms } from './world/floor.js';
import { buildHeightTexture } from './gfx/heightTex.js';
import { floorHeight, WATERLINE } from './world/terrain.js';
import { Post } from './gfx/post.js';
import { organicUniforms } from './gfx/organic.js';
import { buildReef, TIERS } from './world/reef.js';
import { createGodRays, createMarineSnow, shaftUniforms, snowUniforms } from './gfx/godrays.js';
import { createMarineLife, marineUniforms } from './gfx/creatures.js';
import { buildLandmarks } from './world/landmarks.js';
import { Player, Intro, createOrbit } from './player/controller.js';
import { Hud } from './ui/hud.js';

// ---------------------------------------------------------------------------
// FRONTIER — LEVEL 04 · THE DRAINING
//
// The sea was lifted. For three hundred metres its underside hangs eighteen
// metres over an exposed reef floor, and everything that lived there carries
// on regardless: coral still breathing, kelp still reaching for a surface that
// moved up out of sight, sharks still circling water that is no longer there.
// ---------------------------------------------------------------------------

const canvas = document.getElementById('scene');

function fail(msg) {
  document.getElementById('fatal').hidden = false;
  if (msg) document.getElementById('fatal-msg').textContent = msg;
  document.getElementById('loader').classList.add('done');
}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, powerPreference: 'high-performance', stencil: false,
  });
} catch (e) {
  fail('WebGL could not start: ' + e.message);
  throw e;
}
if (!renderer.capabilities.isWebGL2) { fail(); throw new Error('WebGL2 required'); }

renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // HDR: the grade converts
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.08, 5200);
camera.position.set(-2, floorHeight(-2, -88) + 1.72, -88);

const post = new Post(renderer, scene, camera);
post.setSize(innerWidth, innerHeight);

// ------------------------------------------------------------------ world
const loaderFill = document.getElementById('loader-fill');
const loaderStatus = document.getElementById('loader-status');
const steps = [
  ['lowering the sea…', () => {
    const sky = createSky();
    scene.add(sky);
    return { sky };
  }],
  ['drying the reef floor…', () => {
    const ht = buildHeightTexture();
    floorUniforms.uHeightTex.value = ht;
    const floor = createFloor();
    scene.add(floor);
    return { floor };
  }],
  ['growing coral…', () => {
    const reefGroup = new THREE.Group();
    reefGroup.name = 'reef';
    scene.add(reefGroup);
    return { reefGroup, reef: buildReef(reefGroup, 2) };
  }],
  ['waking the leviathans…', () => {
    const life = createMarineLife(scene, 2);
    return life;
  }],
  ['setting the bones…', () => buildLandmarks(scene)],
  ['letting the light in…', () => {
    const godrays = createGodRays(44);
    scene.add(godrays);
    const snow = createMarineSnow(9000);
    scene.add(snow);
    return { godrays, snow };
  }],
];

const world = {};

async function boot() {
  for (let i = 0; i < steps.length; i++) {
    const [label, run] = steps[i];
    loaderStatus.textContent = label;
    loaderFill.style.width = `${Math.round(((i + 0.35) / steps.length) * 100)}%`;
    // yield to the browser so the loading text actually paints
    await new Promise((r) => setTimeout(r, 24));
    Object.assign(world, normalize(run()));
    loaderFill.style.width = `${Math.round(((i + 1) / steps.length) * 100)}%`;
  }
  loaderStatus.textContent = 'entering the level';
  start();
}

function normalize(v) {
  if (!v) return {};
  const out = {};
  if (v.reef) out.reef = v.reef;
  if (v.reefGroup) out.reefGroup = v.reefGroup;
  if (v.life) out.life = v.life;
  if (v.godrays) out.godrays = v.godrays;
  if (v.snow) out.snow = v.snow;
  if (v.group && v.whale) out.landmarks = v;
  if (v.layers) out.reef = v;
  if (v.flocks) out.life = v;
  if (v.isScene) out.sky = v;
  if (v.isMesh) out.floor = v;
  return out;
}

// ------------------------------------------------------------------- play
let mode = 'walk';
let orbit = null;
let quality = 2;
const player = new Player(camera, canvas, {
  obstacles: [
    // kelp cathedral pillars
    ...Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2;
      return { x: -58 + Math.cos(a) * 14, z: 62 + Math.sin(a) * 14, r: 2.4, y: 0, h: 8 };
    }),
    // eel hollow boulders (a ring you can walk between, not through)
    ...Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2;
      return { x: 44 + Math.cos(a) * 11, z: -18 + Math.sin(a) * 11, r: 2.0, y: 0, h: 3 };
    }),
    // the whale's skull
    { x: 6 + 12, z: 90, r: 3.6, y: 0, h: 4.0 },
  ],
});

const intro = new Intro(camera);
const hud = new Hud({
  get life() { return world.life; },
  get mode() { return mode; },
  toggleCamera: () => setMode(mode === 'walk' ? 'orbit' : 'walk'),
  cycleQuality,
});

function start() {
  document.getElementById('loader').classList.add('done');
  document.getElementById('hud').classList.add('ready');
  createOrbit(camera, canvas).then((c) => {
    orbit = c;
    orbit.target.set(6, 5, 14);
  });
}

function setMode(next) {
  mode = next;
  player.enabled = next === 'walk';
  if (orbit) {
    orbit.enabled = next === 'orbit';
    if (next === 'orbit') {
      // frame the level from where the player stands, pulled back a little
      orbit.target.set(player.pos.x, player.pos.y + 1.4, player.pos.z);
      camera.position.set(player.pos.x - 22, player.pos.y + 14, player.pos.z - 24);
      orbit.update();
    } else {
      intro.active = false;
    }
  }
  hud.setCameraMode(next);
}

function cycleQuality() {
  quality = (quality + 1) % TIERS.length;
  applyQuality(quality);
  hud.setQuality(TIERS[quality].name);
}

function applyQuality(q) {
  const tier = TIERS[q];
  renderer.setPixelRatio(Math.min(devicePixelRatio, q >= 2 ? 1.5 : q >= 1 ? 1.0 : 0.75));
  post.setQuality(q);
  organicUniforms.uFogDensity.value = tier.fog;
  floorUniforms.uFogDensity.value = tier.fog;

  // rebuild the reef at the new density
  if (world.reefGroup) {
    for (const m of [...world.reefGroup.children]) {
      m.geometry?.dispose?.();
      m.parent.remove(m);
    }
    world.reef = buildReef(world.reefGroup, q);
  }
  post.setSize(innerWidth, innerHeight);

  // marine snow density tracks the tier (it is the cheapest thing to cut)
  if (world.snow && tier.snow) {
    world.snow.geometry.setDrawRange(0, Math.min(tier.snow, world.snow.geometry.attributes.position.count));
  }
}

addEventListener('keydown', (e) => {
  if (e.code === 'KeyC') setMode(mode === 'walk' ? 'orbit' : 'walk');
  if (e.code === 'KeyQ') cycleQuality();
  if (e.code === 'KeyV') {
    // survey: crane up and look down the level
    intro.active = false;
    setMode('orbit');
    camera.position.set(player.pos.x + 40, WATERLINE + 12, player.pos.z - 50);
    orbit?.target.set(player.pos.x, 4, player.pos.z + 30);
  }
});

// any click skips the intro
canvas.addEventListener('mousedown', () => intro.skip());

// ------------------------------------------------------------------- loop
const clock = new THREE.Clock();
let hudAcc = 0;

function animate() {
  const dt = Math.min(clock.getDelta(), 0.08);
  const t = clock.elapsedTime;

  skyUniforms.uTime.value = t;
  floorUniforms.uTime.value = t;
  organicUniforms.uTime.value = t;
  marineUniforms.uTime.value = t;

  const introActive = intro.update(dt);
  if (!introActive) {
    if (mode === 'walk') player.update(dt);
    else if (orbit) { orbit.update(); }
  }

  world.life?.update(t);
  world.godrays?.userData.update(t, camera);
  world.snow?.userData.update(t, camera);

  hudAcc += dt;
  if (hudAcc > 0.12) { hud.tick(hudAcc, player); hudAcc = 0; }

  post.render(dt);
  requestAnimationFrame(animate);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false);
  post.setSize(innerWidth, innerHeight);
});

hud.setQuality(TIERS[quality].name);
applyQuality(quality);
boot();
animate();

window.__level = {
  scene, camera, renderer, post, THREE, floorUniforms, skyUniforms, organicUniforms,
  shaftUniforms, snowUniforms, world, player, hud, intro,
  setMode: (m) => setMode(m),
  setQuality: (q) => { quality = q; applyQuality(q); hud.setQuality(TIERS[q].name); },
  skipIntro: () => intro.skip(),
};
