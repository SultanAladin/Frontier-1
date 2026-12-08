import * as THREE from "three";
import { createWorld, WORLD } from "./world/World.js";
import { createWaterRoof } from "./world/WaterRoof.js";
import { createVegetation } from "./world/Vegetation.js";
import { createCorals } from "./world/Corals.js";
import { createGodRays, createMarineSnow } from "./world/GodRays.js";
import { createWreck } from "./world/Wreck.js";
import { createFishSchool } from "./life/Boids.js";
import { createMegafauna } from "./life/Megafauna.js";
import { createEels } from "./life/Eels.js";
import { CameraRig } from "./core/CameraRig.js";
import { PostFX } from "./core/PostFX.js";

const app = document.getElementById("app");
const gate = document.getElementById("gate");
const enterBtn = document.getElementById("enter");
const loading = document.getElementById("loading");
const hud = document.getElementById("hud");
const dock = document.getElementById("dock");
const modeLabel = document.getElementById("mode-label");
const statDepth = document.getElementById("stat-depth");
const statRoof = document.getElementById("stat-roof");
const statFauna = document.getElementById("stat-fauna");
const statFps = document.getElementById("stat-fps");

// ---------------- Renderer ----------------
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: "high-performance",
  alpha: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.85));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
// Tone mapping is done in the final composite pass so bloom/rays stay linear.
renderer.toneMapping = THREE.NoToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = false;
app.appendChild(renderer.domElement);

// ---------------- Scene ----------------
const scene = new THREE.Scene();
const FOG_COLOR = WORLD.fogColor.clone();
const FOG_DEEP = WORLD.fogColorDeep.clone();
scene.fog = new THREE.FogExp2(FOG_COLOR.getHex(), WORLD.fogDensity);
scene.background = new THREE.Color(0x05171d);

const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.1, 1400);
camera.position.set(0, 8, 70);
const post = new PostFX(renderer, scene, camera);

// Light rising from the sea above — cold, bright, directional.
const sun = new THREE.DirectionalLight(0xcdf5ee, 2.4);
sun.position.set(30, 120, 45);
scene.add(sun);

const hemi = new THREE.HemisphereLight(0x9fe0dd, 0x14282c, 1.15);
scene.add(hemi);

const rim = new THREE.DirectionalLight(0x4fb3c4, 0.9);
rim.position.set(-60, 40, -70);
scene.add(rim);

const ambient = new THREE.AmbientLight(0x27555c, 0.55);
scene.add(ambient);

// A subtle glow volume under the roof to sell the water's presence.
const glowLight = new THREE.PointLight(0xa8f5ec, 3.2, 260, 1.4);
glowLight.position.set(0, WORLD.roofY - 12, 0);
scene.add(glowLight);

// ---------------- World ----------------
const rig = new CameraRig(camera, renderer.domElement);
const world = createWorld(scene);
const roof = createWaterRoof(scene, renderer);
const veg = createVegetation(scene, { color: FOG_COLOR, colorDeep: FOG_DEEP, density: WORLD.fogDensity });
const corals = createCorals(scene, { color: FOG_COLOR, colorDeep: FOG_DEEP, density: WORLD.fogDensity });
const rays = createGodRays(scene, 26);
const snow = createMarineSnow(scene, 5600);
const wreck = createWreck(scene);

// ---------------- Fauna ----------------
const boidFog = { color: FOG_COLOR, colorDeep: FOG_DEEP, density: WORLD.fogDensity };
const lightDir = new THREE.Vector3(0.28, 1.0, 0.12).normalize();

// Small silver bait balls
const schools = [];
schools.push(
  createFishSchool(scene, {
    count: 220,
    geometryOpts: { length: 0.55, height: 0.16, width: 0.1, kind: "sardine" },
    colors: { a: 0x4a8a94, b: 0xcfe9e6 },
    fog: boidFog,
    lightDir,
    scale: 1,
    boid: {
      center: new THREE.Vector3(-24, 12, -18),
      radius: 44,
      speed: 8,
      minY: -4,
      maxY: 34,
      sepDist: 1.9,
    },
  })
);
schools.push(
  createFishSchool(scene, {
    count: 180,
    geometryOpts: { length: 0.7, height: 0.22, width: 0.12, kind: "sardine" },
    colors: { a: 0x6b8f6a, b: 0xd8f0d4 },
    fog: boidFog,
    lightDir,
    scale: 1,
    boid: {
      center: new THREE.Vector3(38, 6, 26),
      radius: 40,
      speed: 7,
      minY: -8,
      maxY: 30,
      sepDist: 2.0,
    },
  })
);

// Warm reef fish, slower, tighter
schools.push(
  createFishSchool(scene, {
    count: 140,
    geometryOpts: { length: 0.9, height: 0.5, width: 0.22, kind: "generic" },
    colors: { a: 0xd8823a, b: 0xffd27a },
    emissive: 0x120a02,
    fog: boidFog,
    lightDir,
    scale: 1,
    boid: {
      center: new THREE.Vector3(10, -2, 20),
      radius: 34,
      speed: 4.2,
      minY: -14,
      maxY: 18,
      sepDist: 3.2,
      neighborDist: 10,
    },
  })
);

// Deep indigo school hugging the floor
schools.push(
  createFishSchool(scene, {
    count: 120,
    geometryOpts: { length: 0.8, height: 0.34, width: 0.18, kind: "generic" },
    colors: { a: 0x2a3c8a, b: 0x8fb6ff },
    emissive: 0x040612,
    fog: boidFog,
    lightDir,
    scale: 1,
    boid: {
      center: new THREE.Vector3(-50, -14, 30),
      radius: 30,
      speed: 3.6,
      minY: -26,
      maxY: 4,
      sepDist: 3.0,
    },
  })
);

// Bioluminescent drifters near the roof
schools.push(
  createFishSchool(scene, {
    count: 90,
    geometryOpts: { length: 0.42, height: 0.14, width: 0.09, kind: "sardine" },
    colors: { a: 0x1c4a52, b: 0x8ff0e6 },
    emissive: 0x0e3f3a,
    fog: boidFog,
    lightDir,
    scale: 1.4,
    boid: {
      center: new THREE.Vector3(0, 32, 0),
      radius: 70,
      speed: 3.0,
      minY: 22,
      maxY: 41,
      sepDist: 4.5,
    },
  })
);

const megafauna = createMegafauna(scene);
const eels = createEels(scene);

const faunaCount =
  schools.reduce((a, s) => a + s.school.count, 0) +
  megafauna.creatures.length +
  eels.eels.length;

// ---------------- HUD ----------------
statFauna.textContent = faunaCount.toLocaleString();

let overlayVisible = true;
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "h") {
    overlayVisible = !overlayVisible;
    hud.classList.toggle("hidden", !overlayVisible);
    dock.classList.toggle("hidden", !overlayVisible);
  }
});

// ---------------- Interaction / gate ----------------
let started = false;
function start() {
  if (started) return;
  started = true;
  gate.classList.add("gone");
  rig.setEnabled(true);
  rig.cinematic = true;
  // Try to capture the pointer for mouse-look; harmless if it fails.
  renderer.domElement.requestPointerLock?.();
}

enterBtn.addEventListener("click", start);
window.addEventListener("keydown", (e) => {
  if (!started && (e.key === "Enter" || e.key === " ")) start();
});

// ---------------- Resize ----------------
function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.85));
  renderer.setSize(w, h);
  post.setSize(w, h);
}
window.addEventListener("resize", onResize);

// ---------------- Loop ----------------
const clock = new THREE.Clock();
let elapsed = 0;
let fpsAcc = 0;
let fpsFrames = 0;
let fpsTimer = 0;
const depthInput = { v: 0 };

// ---------------- Adaptive quality ----------------
// If frames get expensive, step the render scale down (never below 60%);
// if we have headroom, creep back up. Keeps it smooth on modest GPUs.
const quality = {
  scale: Math.min(window.devicePixelRatio, 1.85),
  min: 0.6,
  max: Math.min(window.devicePixelRatio, 1.85),
  avgDt: 1 / 60,
  cooldown: 0,
};

function tuneQuality(dt) {
  quality.avgDt += (dt - quality.avgDt) * 0.05;
  quality.cooldown -= dt;
  if (quality.cooldown > 0) return;
  const fps = 1 / Math.max(quality.avgDt, 1e-4);
  if (fps < 42 && quality.scale > quality.min) {
    quality.scale = Math.max(quality.min, quality.scale - 0.15);
    applyQuality();
    quality.cooldown = 1.6;
  } else if (fps > 57 && quality.scale < quality.max - 0.01) {
    quality.scale = Math.min(quality.max, quality.scale + 0.1);
    applyQuality();
    quality.cooldown = 3.0;
  }
}

function applyQuality() {
  renderer.setPixelRatio(quality.scale);
  renderer.setSize(window.innerWidth, window.innerHeight);
  post.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  tuneQuality(dt);

  rig.update(dt, elapsed);
  world.update(elapsed);
  roof.update(elapsed);
  veg.update(elapsed);
  corals.update(elapsed);
  rays.update(elapsed, camera);
  snow.update(elapsed, renderer.getPixelRatio());
  wreck.update(elapsed);

  for (const s of schools) s.update(dt, elapsed);
  megafauna.update(dt, elapsed);
  eels.update(dt, elapsed);

  // HUD numbers (throttled)
  fpsTimer += dt;
  fpsAcc += dt;
  fpsFrames++;
  if (fpsTimer > 0.5) {
    const fps = Math.round(fpsFrames / fpsAcc);
    statFps.textContent = fps;
    fpsFrames = 0;
    fpsAcc = 0;
    fpsTimer = 0;

    const camY = camera.position.y;
    statDepth.textContent = `${Math.round(WORLD.roofY - camY)} m`;
    statRoof.textContent = `${Math.round(WORLD.roofY - WORLD.floorY)} m`;
    modeLabel.textContent = rig.cinematic ? "CINEMATIC DRIFT" : "FREE SWIM";
  }

  post.render(elapsed);
}

// Let the loading screen finish its animation before the first frame.
requestAnimationFrame(() => {
  post.setSize(window.innerWidth, window.innerHeight);
  renderer.compile(scene, camera);
  animate();
  setTimeout(() => loading.classList.add("done"), 450);
});

// Expose for debugging / tinkering.
window.__level = { scene, camera, renderer, rig, world, roof, post, eels, megafauna, schools, veg, corals };
