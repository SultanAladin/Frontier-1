// FRONTIER // City Forge — entry point.
// Bootstraps rendering, atmosphere, the procedural city and the UI, then
// runs the frame loop that drives construction / fallout timelines.

import * as THREE from 'three';
import { setCanvasFactory } from './world/textures.js';
import { state, setState } from './state.js';
import { RenderSystem } from './core/renderer.js';
import { SkySystem } from './core/sky.js';
import { CameraRig } from './core/cameraRig.js';
import { City } from './world/city.js';
import { HUD } from './ui/hud.js';
import { createGUI } from './ui/gui.js';
import { getMaterials } from './world/materials.js';

const loadBar = document.getElementById('loadBar');
const loadMsg = document.getElementById('loadMsg');
const loader = document.getElementById('loader');
const raf = () => new Promise((r) => requestAnimationFrame(() => r()));

function progress(p, msg) {
  loadBar.style.width = `${Math.round(p * 100)}%`;
  if (msg) loadMsg.textContent = msg;
}

/* --------------------------------------------------------------- globals */
let render, sky, rig, city, hud, gui;
let scene, camera;
let playing = null;          // 'stage' | 'damage' | null
const tweens = [];
let xrayFaded = false;
let presetIdx = 0;

const PRESETS = ['hero', 'overview', 'street', 'lobby', 'rooftop', 'groundZero'];

/* -------------------------------------------------------------- boot */

async function boot() {
  setCanvasFactory(() => document.createElement('canvas'));

  progress(0.08, 'initializing renderer');
  await raf();

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.5, 6000);
  camera.position.set(1150, 560, 1250);

  render = new RenderSystem(document.getElementById('app'), scene, camera);
  render.setQuality(state.quality);
  render.renderer.info.autoReset = false;
  rig = new CameraRig(camera, render.renderer.domElement);

  progress(0.18, 'compiling atmosphere');
  await raf();
  sky = new SkySystem(scene, render.renderer);

  progress(0.28, 'baking pbr textures');
  await raf();
  getMaterials(); // bake all procedural textures while the loader is up

  progress(0.45, 'generating metropolis');
  await raf();
  city = new City(scene, state.seed);

  progress(0.78, 'planting streets & traffic');
  await raf();

  progress(0.9, 'lighting the scene');
  await raf();
  sky.setTime(state.time, state.damage, true);

  hud = new HUD();
  gui = createGUI(handlers);
  wireKeyboard();
  window.addEventListener('resize', () => render.resize());

  // intro fly-in
  rig.goto([430, 215, 480], [0, 55, 0], 3.8);
  setState({ intro: true });

  progress(1, 'ready');
  await raf();
  loader.classList.add('hidden');
  hud.showHint('Drag to orbit · scroll to zoom · press 1 / 2 / 3 to switch timelines', 5200);

  render.renderer.setAnimationLoop(tick);
}

/* ------------------------------------------------------------- handlers */

const handlers = {
  onStage(v) { playing = null; setState({ stage: v }); syncUI(); },
  onDamage(v) { playing = null; setState({ damage: v }); syncUI(); },
  onTime(v) { setState({ time: v }); syncUI(); },
  onSeed(seed) {
    setState({ seed });
    city.dispose();
    city = new City(scene, seed);
    sky.setTime(state.time, state.damage, true);
    hud.showHint(`new city forged — seed ${seed}`);
    syncUI();
  },
  onQuality(q) {
    setState({ quality: q });
    render.setQuality(q);
    sky.setShadowQuality(q === 'high' ? 4096 : q === 'medium' ? 2048 : 1024);
  },
  onPost(on) { setState({ post: on }); render.setPost(on); },
  onXray(on) { setState({ xray: on }); setXray(on); syncUI(); },
  onPreset(name) { applyPreset(name); },
  onPlay(which) {
    if (playing === which) { playing = null; syncUI(); return; }
    if (which === 'stage') {
      if (state.stage >= 0.999) setState({ stage: 0 });
      setState({ damage: 0 });
      playing = 'stage';
      hud.showHint('simulating construction sequence…');
    } else {
      if (state.damage >= 0.999) setState({ damage: 0 });
      playing = 'damage';
      hud.showHint('detonating…');
    }
    syncUI();
  },
};

function modeInfo() {
  if (state.damage > 0.02) {
    return { label: 'Post-Nuclear Fallout', tone: 'warn', showStage: false, showDamage: true };
  }
  if (state.stage < 0.999) {
    return {
      label: 'Construction Sequence', tone: 'build',
      showStage: true, showDamage: false,
      hint: 'P — simulate · ↑↓ — scrub the build',
    };
  }
  return { label: 'Finished City', tone: '', showStage: true, showDamage: false };
}

function syncUI() {
  const m = modeInfo();
  hud.setMode(m);
  hud.setStage(state.stage);
  hud.setDamage(state.damage);
  gui?.sync(state.stage, state.damage, state.time, state.xray);
}

/* --------------------------------------------------------- mode presets */

function tweenTo(patch, dur = 1.0) {
  for (const key in patch) {
    if (Math.abs(state[key] - patch[key]) < 1e-4) continue;
    tweens.push({ key, from: state[key], to: patch[key], t: 0, dur });
  }
}

function applyMode(n) {
  playing = null;
  if (n === 1) {
    tweenTo({ stage: 1, damage: 0, time: 0.34 });
    setXray(false);
    hud.showHint('FINISHED CITY — clean facades, lobbies, rooftops');
  } else if (n === 2) {
    tweenTo({ stage: 0.46, damage: 0, time: 0.31 });
    setXray(false);
    hud.showHint('CONSTRUCTION — excavation → rebar → slabs → envelope');
  } else {
    tweenTo({ stage: 1, damage: 0.78, time: 0.4 });
    setXray(false);
    hud.showHint('FALLOUT — exposed rebar, collapsed slabs, dust & debris');
  }
  syncUI();
}

function applyPreset(name) {
  const b = pickBuilding(name);
  const dirOf = [[0, 1], [0, -1], [1, 0], [-1, 0]];
  switch (name) {
    case 'hero':
      rig.goto([430, 215, 480], [0, 55, 0]); break;
    case 'overview':
      rig.goto([40, 820, 880], [0, 10, 0]); break;
    case 'street': {
      const [dx, dz] = dirOf[b.def.entrance];
      const off = dx !== 0 ? b.def.w / 2 + 26 : b.def.d / 2 + 26;
      rig.goto(
        [b.def.cx + dx * off + (dz !== 0 ? 14 : 0), 6.5, b.def.cz + dz * off + (dx !== 0 ? 14 : 0)],
        [b.def.cx, 7, b.def.cz]);
      break;
    }
    case 'lobby': {
      const [dx, dz] = dirOf[b.def.entrance];
      const off = (dx !== 0 ? b.def.w / 2 : b.def.d / 2) + 16;
      rig.goto(
        [b.def.cx + dx * off, 3.4, b.def.cz + dz * off],
        [b.def.cx + dx * 4, 4.2, b.def.cz + dz * 4]);
      break;
    }
    case 'rooftop': {
      const top = b.m.ceil(b.def.floors - 1);
      rig.goto([b.def.cx + 75, top + 34, b.def.cz + 75], [b.def.cx, top - 8, b.def.cz]);
      break;
    }
    case 'groundZero': {
      const gz = city.layout.groundZero;
      rig.goto([gz.x + 175, 95, gz.z + 175], [gz.x, -4, gz.z]);
      break;
    }
  }
}

function pickBuilding(name) {
  const bs = city.buildings;
  if (name === 'rooftop') {
    return bs.reduce((a, b) => (b.def.floors > a.def.floors ? b : a), bs[0]);
  }
  // mid-rise near the centre with a street-facing entrance
  const sorted = [...bs].sort((a, b) =>
    Math.hypot(a.def.cx, a.def.cz) - Math.hypot(b.def.cx, b.def.cz));
  for (const b of sorted) if (b.def.floors >= 8 && b.def.floors <= 26) return b;
  return sorted[0];
}

/* --------------------------------------------------------------- x-ray */

function setXray(on) {
  if (on === xrayFaded) return;
  xrayFaded = on;
  const M = getMaterials();
  const targets = [
    ['stone', 0.16], ['metalPanel', 0.16], ['mullion', 0.2], ['mullionBronze', 0.2],
    ['concreteFin', 0.16], ['glass', 0.1], ['glassDark', 0.1], ['partWall', 0.14],
    ['windowLit', 0.12], ['roofMembrane', 0.25], ['louver', 0.2],
  ];
  for (const [key, op] of targets) {
    const m = M[key];
    if (!m) continue;
    if (on) {
      if (m.userData._orig === undefined) {
        m.userData._orig = { transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite };
      }
      m.transparent = true;
      m.opacity = op;
      m.depthWrite = false;
      m.needsUpdate = true;
    } else if (m.userData._orig) {
      Object.assign(m, m.userData._orig);
      m.needsUpdate = true;
    }
  }
}

/* ----------------------------------------------------------- keyboard */

function wireKeyboard() {
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'GUI-INPUT') return;
    switch (e.key) {
      case '1': applyMode(1); break;
      case '2': applyMode(2); break;
      case '3': applyMode(3); break;
      case 'p': case 'P':
        handlers.onPlay(state.damage > 0.02 ? 'damage' : 'stage');
        break;
      case 'f': case 'F':
        handlers.onXray(!state.xray); break;
      case 'h': case 'H':
        hud.toggleHelp(); break;
      case 'r': case 'R':
        handlers.onSeed((Math.random() * 1e9) | 0); break;
      case 'c': case 'C':
        presetIdx = (presetIdx + 1) % PRESETS.length;
        applyPreset(PRESETS[presetIdx]);
        break;
      case 'ArrowUp':
        e.preventDefault();
        handlers.onStage(Math.min(1, state.stage + 0.03)); break;
      case 'ArrowDown':
        e.preventDefault();
        handlers.onStage(Math.max(0, state.stage - 0.03)); break;
      case 'ArrowRight':
        e.preventDefault();
        handlers.onDamage(Math.min(1, state.damage + 0.03)); break;
      case 'ArrowLeft':
        e.preventDefault();
        handlers.onDamage(Math.max(0, state.damage - 0.03)); break;
    }
  });
}

/* --------------------------------------------------------------- loop */

const clock = new THREE.Clock();
let statTimer = 0, fpsSmooth = 60, lastMode = '';

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;

  /* state tweens */
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.t += dt;
    const k = Math.min(1, tw.t / tw.dur);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const patch = {};
    patch[tw.key] = tw.from + (tw.to - tw.from) * e;
    setState(patch);
    if (k >= 1) tweens.splice(i, 1);
  }

  /* playback */
  if (playing === 'stage') {
    setState({ stage: Math.min(1, state.stage + dt / 38) });
    if (state.stage >= 1) playing = null;
  } else if (playing === 'damage') {
    setState({ damage: Math.min(1, state.damage + dt / 26) });
    if (state.damage >= 1) playing = null;
  }

  /* atmosphere */
  sky.setTime(state.time, state.damage);
  sky.followTarget(rig.controls.target, rig.distance);

  /* night lighting */
  const night = sky.night;
  const M = getMaterials();
  M.windowLit.emissiveIntensity = 0.35 + night * 3.4;
  M.lightStrip.emissiveIntensity = 1.1 + night * 2.4;
  M.signGlow.emissiveIntensity = 0.5 + night * 1.5;
  M.beacon.emissiveIntensity = 2.6 + Math.sin(time * 6.2) * 1.8;
  city.props.setNight(night);

  /* world */
  city.update(state.stage, state.damage, time, dt, camera, state.xray);

  /* camera */
  rig.update(dt);

  /* render */
  render.renderer.info.reset();
  render.render();

  /* hud */
  const m = modeInfo();
  if (m.label !== lastMode) { lastMode = m.label; syncUI(); }
  hud.setStage(state.stage);
  hud.setDamage(state.damage);

  statTimer += dt;
  fpsSmooth = fpsSmooth * 0.95 + (1 / Math.max(dt, 1e-4)) * 0.05;
  if (statTimer > 0.4) {
    statTimer = 0;
    const info = render.info.render;
    hud.setStats({
      fps: Math.round(fpsSmooth),
      calls: info.calls,
      tris: info.triangles >= 1e6
        ? `${(info.triangles / 1e6).toFixed(1)}M`
        : `${Math.round(info.triangles / 1e3)}k`,
      buildings: city.stats.buildings,
      mode: m.label,
    });
    gui.sync(state.stage, state.damage, state.time, state.xray);
  }
}

boot().catch((err) => {
  console.error(err);
  loadMsg.textContent = `error: ${err.message}`;
  loadMsg.style.color = '#ff6b57';
});
