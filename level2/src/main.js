// ============================================================================
// main.js — Level 2 bootstrap: level build, simulation, renderer, input and
// HUD wiring. The user does not drive the race: six ghost pilots race while
// the camera spectates by default; WASD + mouse (pointer lock) gives an
// Unreal-style fly camera to explore the collapsing ship at any time.
// ============================================================================

import { buildLevel } from './builder.js';
import { Simulation } from './sim.js';
import { Renderer } from './gpucore.js';
import { FlyCamera } from './renderer.js';
import { START_S, FINISH_S, phaseAt, TIMELINE_LOOP } from './level.js';
import { clamp } from './mathx.js';

const $ = (id) => document.getElementById(id);

const input = { fwd: false, back: false, left: false, right: false, up: false, down: false, boost: false };
const KEYMAP = {
  KeyW: 'fwd', KeyS: 'back', KeyA: 'left', KeyD: 'right',
  Space: 'up', KeyC: 'down', ShiftLeft: 'boost', ShiftRight: 'boost',
};

let level = null, sim = null, renderer = null, cam = null;
let locked = false, started = false;
let fpsEMA = 60, hudLast = 0;
const canvas = $('view');

// ------------------------------------------------------------------ input ----
function bindInput() {
  document.addEventListener('keydown', (e) => {
    if (e.code in KEYMAP) { input[KEYMAP[e.code]] = true; e.preventDefault(); }
    if (e.code === 'KeyF' && cam) cam.follow = !cam.follow;
    if (e.code === 'KeyR' && cam) cam.reset();
  });
  document.addEventListener('keyup', (e) => {
    if (e.code in KEYMAP) input[KEYMAP[e.code]] = false;
  });
  document.addEventListener('mousemove', (e) => {
    if (locked && cam) cam.lookDelta(e.movementX || 0, e.movementY || 0);
  });
  document.addEventListener('wheel', (e) => {
    if (locked && cam) cam.wheelDelta(e.deltaY);
  }, { passive: true });
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    if (locked) {
      started = true;
      $('overlay').classList.add('hidden');
      $('paused').classList.add('hidden');
    } else if (started) {
      $('paused').classList.remove('hidden');
      for (const k in input) input[k] = false;
    }
  });
  const lock = () => { if (canvas.requestPointerLock) canvas.requestPointerLock(); };
  $('overlay').addEventListener('click', lock);
  $('paused').addEventListener('click', lock);
}

function onResize() {
  if (!renderer) return;
  renderer.resize();
  const w = canvas.clientWidth || 960, h = canvas.clientHeight || 540;
  if (cam) cam.aspect = w / h;
}

// -------------------------------------------------------------------- HUD ----
function setText(id, txt) {
  const el = $(id);
  if (el && el.textContent !== txt) el.textContent = txt;
}

function hudTick(now) {
  if (now - hudLast < 0.1) return;
  hudLast = now;
  const u = sim.uni;
  const ph = phaseAt(sim.t);

  setText('t-speed', cam.vel.toFixed(1) + ' m/s');
  setText('t-pos', Math.round(cam.s) + ' m');
  setText('t-zone', u.zoneName || '—');
  setText('t-phase', ph.name);
  setText('t-clock', 'T+' + Math.round(sim.t % TIMELINE_LOOP) + 's');
  setText('t-alt', u.alt.toFixed(0) + ' km');
  setText('t-vel', u.vel.toFixed(2) + ' km/s');
  setText('t-hull', Math.round(u.hull) + '%');
  setText('t-press', u.pressure > 0.5 ? u.pressure.toFixed(0) + ' kPa' : 'VACUUM');
  setText('t-grav', u.gravityMag.toFixed(2) + ' g');
  setText('t-roll', Math.round(u.rollDeg) + '°');
  setText('t-mode', cam.follow ? 'SPECTATE — AI RACE' : 'FREE FLY');
  setText('t-fps', Math.round(fpsEMA) + ' fps');

  const hullEl = $('t-hull');
  if (hullEl) hullEl.className = u.hull < 40 ? 'bad' : u.hull < 70 ? 'warn' : '';

  // progress along the course
  const pct = clamp((cam.s - START_S) / (FINISH_S - START_S), 0, 1);
  const fill = $('prog-fill');
  if (fill) fill.style.width = (pct * 100).toFixed(1) + '%';
  setText('prog-label', 'AFT HANGAR  ▸  ' + Math.round(pct * 100) + '%  ▸  FORE DECK');

  // standings
  const rs = sim.racers.slice().sort((a, b) => {
    const af = a.state === 'finished', bf = b.state === 'finished';
    if (af && bf) return a.finishedTime - b.finishedTime;
    if (af) return -1;
    if (bf) return 1;
    return b.s - a.s;
  });
  const list = $('stand-list');
  if (list) {
    let html = '';
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i];
      const c = 'rgb(' + Math.round(r.color[0] * 255) + ',' + Math.round(r.color[1] * 255) + ',' + Math.round(r.color[2] * 255) + ')';
      let st;
      if (r.state === 'finished') st = 'FIN ' + r.finishedTime.toFixed(1) + 's';
      else if (r.state === 'knocked') st = 'KNOCKED';
      else if (r.state === 'wait') st = 'HOLD';
      else st = Math.max(0, Math.round(r.s - START_S)) + ' m';
      html += '<div class="stand-row"><span class="rank">' + (i + 1) + '</span>' +
        '<span class="dot" style="background:' + c + '"></span>' +
        '<span class="rname">' + r.name + '</span>' +
        '<span class="rstat">' + st + '</span></div>';
    }
    if (list.innerHTML !== html) list.innerHTML = html;
  }

  // event feed (last 7)
  const feed = $('feed-list');
  if (feed && sim.feedDirty) {
    sim.feedDirty = false;
    let html = '';
    const start = Math.max(0, sim.feed.length - 7);
    for (let i = start; i < sim.feed.length; i++) {
      const f = sim.feed[i];
      html += '<div class="feed-line ' + f.kind + '">' + f.msg + '</div>';
    }
    feed.innerHTML = html;
  }
}

// ------------------------------------------------------------------- loop ----
let last = 0, acc = 0;
const H = 1 / 60;

function frame(nowMs) {
  requestAnimationFrame(frame);
  const now = nowMs / 1000;
  if (!last) last = now;
  let dt = now - last;
  last = now;
  if (dt > 0.25) dt = 0.25;
  if (dt > 0) fpsEMA += (1 / dt - fpsEMA) * 0.05;

  // camera first (uses last frame's ship attitude — imperceptible lag)
  cam.update(dt, input);
  sim.camS = cam.s;
  sim.camWorld = cam.out.pos;

  // fixed-step simulation
  acc += dt;
  let steps = 0;
  while (acc >= H && steps < 6) { sim.step(H); acc -= H; steps++; }
  if (steps >= 6) acc = 0;

  renderer.render(sim, cam.out, sim.t);
  hudTick(now);
}

// ------------------------------------------------------------------- boot ----
async function boot() {
  try {
    setText('boot-msg', 'BUILDING LEVEL GEOMETRY…');
    await new Promise((r) => setTimeout(r, 30));
    level = buildLevel();
    setText('boot-msg', 'STARTING SIMULATION…');
    sim = new Simulation(level.fixtures);
    setText('boot-msg', 'INITIALIZING WEBGPU…');
    renderer = new Renderer(canvas);
    await renderer.init();
    renderer.buildScene(level, sim);
    cam = new FlyCamera(sim);

    bindInput();
    onResize();
    window.addEventListener('resize', onResize);

    // pre-warm so the first visible frame already has traffic
    for (let i = 0; i < 45; i++) sim.step(H);

    $('boot').classList.add('hidden');
    $('overlay').classList.remove('hidden');
    requestAnimationFrame(frame);
  } catch (err) {
    console.error(err);
    $('boot').classList.add('hidden');
    const f = $('fatal');
    if (f) {
      f.style.display = 'flex';
      const m = f.querySelector('.fatal-msg');
      if (m) m.textContent = String((err && err.message) || err);
    }
  }
}

boot();