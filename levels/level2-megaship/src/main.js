// LEVEL 2 — LEVIATHAN COLLAPSE · WebGPU demo
import * as THREE from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Track, ZONES } from './track.js';
import { createMaterials } from './materials.js';
import { buildLevel } from './level.js';
import { Environment } from './environment.js';
import { Dynamics } from './dynamics.js';
import { Racers } from './racers.js';

const $ = (id) => document.getElementById(id);
const D2R = Math.PI / 180;
const status = (t) => { $('loadStatus').textContent = t; };
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

let renderer, scene, camera, shipRoot, track, M, sites, env, dyn, racers, pipeline;
let cam; // controller

// ===================================================================== camera controller
class FlyCam {
  constructor(camera, shipRoot, scene) {
    this.camera = camera; this.shipRoot = shipRoot; this.scene = scene;
    this.mode = 'free'; // free | follow | cine
    this.frame = 'ship'; // ship | world
    this.yaw = 0; this.pitch = 0;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.speed = 30;
    this.keys = new Set();
    this.look = false;
    this.target = 0;
    this.cine = { s: 0, until: 0 };
    this.holder = new THREE.Object3D(); // parent of the camera (ship root or scene)
    shipRoot.add(this.holder);
    this.holder.add(camera);
    const el = renderer.domElement;
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('mousedown', (e) => { if (e.button === 2 || e.button === 0) { this.look = true; this.lastX = e.clientX; this.lastY = e.clientY; } });
    window.addEventListener('mouseup', () => { this.look = false; });
    window.addEventListener('mousemove', (e) => {
      if (!this.look) return;
      const dx = e.clientX - this.lastX, dy = e.clientY - this.lastY;
      this.lastX = e.clientX; this.lastY = e.clientY;
      if (this.mode !== 'free') this.toFree();
      this.yaw -= dx * 0.0028; this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0028, -1.55, 1.55);
    });
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.speed = THREE.MathUtils.clamp(this.speed * (e.deltaY < 0 ? 1.2 : 1 / 1.2), 2, 600); }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (e.repeat) { this.keys.add(e.code); return; }
      this.keys.add(e.code);
      const k = e.code;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].includes(k) && this.mode !== 'free') this.toFree();
      if (k.startsWith('Digit')) {
        const n = +k.slice(5);
        if (n >= 1 && n <= racers.list.length) { this.mode = 'follow'; this.target = n - 1; }
        if (n === 0) this.toFree();
      }
      if (k === 'KeyF') this.toFree();
      if (k === 'KeyC') { this.mode = 'cine'; this.cine.until = 0; }
      if (k === 'KeyG') this.toggleFrame();
      if (k === 'KeyT' || k === 'BracketRight') this.teleportZone(+1);
      if (k === 'BracketLeft') this.teleportZone(-1);
      if (k === 'KeyR') racers.reset();
      if (k === 'KeyH') $('help').classList.toggle('hidden');
      if (k === 'KeyP') paused = !paused;
      if (k === 'KeyB') { bloomOn = !bloomOn; setupPipeline(); }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  setPose(pos, lookAt) {
    this.jumped = true;
    this.pos.copy(pos);
    const d = lookAt.clone().sub(pos).normalize();
    this.yaw = Math.atan2(-d.x, -d.z);
    this.pitch = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1));
  }

  toFree() {
    if (this.mode === 'free') return;
    // keep the current view
    const q = this.camera.quaternion;
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    this.pos.copy(this.camera.position);
    this.yaw = Math.atan2(-d.x, -d.z);
    this.pitch = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1));
    this.mode = 'free';
  }

  toggleFrame() {
    // swap between ship-locked and world-locked camera, preserving the current world pose
    const wp = new THREE.Vector3(), wq = new THREE.Quaternion();
    this.camera.getWorldPosition(wp); this.camera.getWorldQuaternion(wq);
    this.frame = this.frame === 'ship' ? 'world' : 'ship';
    (this.frame === 'ship' ? this.shipRoot : this.scene).add(this.holder);
    this.holder.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.holder.matrixWorld).invert();
    this.pos.copy(wp).applyMatrix4(inv);
    const pq = new THREE.Quaternion(); this.holder.getWorldQuaternion(pq);
    const lq = pq.invert().multiply(wq);
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(lq);
    this.yaw = Math.atan2(-d.x, -d.z); this.pitch = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1));
    this.toFreeKeepMode = this.mode;
    if (this.mode !== 'free') this.mode = 'free';
  }

  teleportZone(dir) {
    const zi = track.zoneIndex(this.sNow ?? 0);
    const n = (zi + dir + ZONES.length) % ZONES.length;
    const s = track.zoneStarts[n] + (n === 0 ? 40 : 10);
    if (this.frame === 'world') this.toggleFrame();
    this.mode = 'free';
    const p = track.point(s, -4, 6, new THREE.Vector3());
    const t = track.point(s + 40, 0, 3, new THREE.Vector3());
    this.setPose(p, t);
  }

  update(dt) {
    const K = this.keys;
    if (this.mode === 'free') {
      const fwd = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const up = new THREE.Vector3(0, 1, 0);
      const want = new THREE.Vector3();
      if (K.has('KeyW') || K.has('ArrowUp')) want.add(fwd);
      if (K.has('KeyS') || K.has('ArrowDown')) want.sub(fwd);
      if (K.has('KeyD')) want.add(right);
      if (K.has('KeyA')) want.sub(right);
      if (K.has('KeyE') || K.has('Space')) want.add(up);
      if (K.has('KeyQ')) want.sub(up);
      if (K.has('ArrowLeft')) this.yaw += dt * 1.6;
      if (K.has('ArrowRight')) this.yaw -= dt * 1.6;
      let sp = this.speed * (K.has('ShiftLeft') || K.has('ShiftRight') ? 3.5 : 1) * (K.has('ControlLeft') || K.has('AltLeft') ? 0.25 : 1);
      if (want.lengthSq() > 0) want.normalize().multiplyScalar(sp);
      this.vel.lerp(want, 1 - Math.exp(-dt * 10));
      this.pos.addScaledVector(this.vel, dt);
      this.camera.position.copy(this.pos);
      this.camera.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    } else if (this.mode === 'follow') {
      const r = racers.list[this.target];
      if (!r.worldPos) return;
      const p = r.worldPos.clone().addScaledVector(r.fwd, -11.5).addScaledVector(r.up, 4.2);
      const look = r.worldPos.clone().addScaledVector(r.fwd, 12).addScaledVector(r.up, 1.2);
      const k = 1 - Math.exp(-dt * 8);
      this.camera.position.lerp(p, k);
      const m = new THREE.Matrix4().lookAt(this.camera.position, look, r.up);
      const q = new THREE.Quaternion().setFromRotationMatrix(m);
      this.camera.quaternion.slerp(q, 1 - Math.exp(-dt * 10));
    } else if (this.mode === 'cine') {
      const lead = racers.leader();
      if (!lead?.worldPos) return;
      if (this.cine.until <= 0 || lead.s > this.cine.s + 25) {
        // new shot ahead of the leader
        const s = Math.min(track.length - 5, lead.s + 70 + Math.random() * 70);
        const half = track.half[track.idx(s)];
        const side = Math.random() < 0.5 ? -1 : 1;
        this.cine.s = s;
        this.cine.until = 8;
        const h = track.kind[track.idx(s)] === 'gallery' ? 3 + Math.random() * 9 : 1.5 + Math.random() * 6;
        this.cine.pos = track.point(s, side * (half - 0.8), h, new THREE.Vector3());
        this.cine.up = track.frame(s, { P: new THREE.Vector3(), T: new THREE.Vector3(), N: new THREE.Vector3(), B: new THREE.Vector3() }).N.clone();
      }
      this.cine.until -= dt;
      this.camera.position.copy(this.cine.pos);
      const m = new THREE.Matrix4().lookAt(this.camera.position, lead.worldPos, this.cine.up);
      this.camera.quaternion.setFromRotationMatrix(m);
      this.pos.copy(this.camera.position);
    }
  }

  applyShake(amount, t) {
    if (amount < 0.002) return;
    const a = Math.min(1.5, amount);
    this.camera.position.x += (Math.sin(t * 61) + Math.sin(t * 37)) * 0.15 * a;
    this.camera.position.y += (Math.sin(t * 53) + Math.sin(t * 29)) * 0.15 * a;
    this.camera.rotateZ(Math.sin(t * 43) * 0.02 * a);
    this.camera.rotateX(Math.sin(t * 31) * 0.012 * a);
  }

  // camera pose in ship-local space (for door triggers, particles, billboards)
  local(outPos, outQuat) {
    this.camera.updateMatrixWorld(true);
    const wp = new THREE.Vector3(), wq = new THREE.Quaternion();
    this.camera.getWorldPosition(wp); this.camera.getWorldQuaternion(wq);
    outPos.copy(wp); this.shipRoot.worldToLocal(outPos);
    const sq = new THREE.Quaternion(); this.shipRoot.getWorldQuaternion(sq);
    outQuat.copy(sq.invert().multiply(wq));
  }
}

// ===================================================================== interior light rig
class LightRig {
  constructor(root) {
    this.lights = [];
    for (let i = 0; i < 6; i++) {
      const L = new THREE.PointLight(0xcfe8ff, 0, 55, 1.4);
      root.add(L);
      this.lights.push(L);
    }
  }
  update(camS, t) {
    if (camS == null) { for (const L of this.lights) L.intensity = 0; return; }
    const sp = 22;
    const base = Math.floor(camS / sp) - 1;
    this.lights.forEach((L, i) => {
      const s = (base + i) * sp + 11;
      if (s < 0 || s > track.length) { L.intensity = 0; return; }
      const k = track.kind[track.idx(s)];
      const room = k === 'hangar' || k === 'hold' || k === 'bow';
      const h = room ? 16 : k === 'gallery' ? 14 : 9;
      track.point(s, 0, h, L.position);
      const col = { hangar: 0xd8ecff, tunnel: 0xbfe6ff, hold: 0xfff0d8, skeleton: 0xff4630, bridge: 0x9fd8ff, corkscrew: 0xc9a8ff, gallery: 0xffa060, bow: 0xffc890 }[k];
      L.color.setHex(col);
      const flicker = (k === 'skeleton' || k === 'gallery' || Math.sin(s * 7.1) > 0.85) ? (Math.sin(t * 23 + s) > -0.2 ? 1 : 0.15) * (0.75 + 0.25 * Math.sin(t * 61 + s)) : 1;
      L.intensity = (room ? 900 : 320) * flicker;
      L.distance = room ? 90 : 48;
    });
  }
}

// ===================================================================== HUD
const hud = {};
function initHUD() {
  hud.zone = $('zoneName'); hud.zoneSub = $('zoneSub'); hud.envBadge = $('envBadge');
  hud.standings = $('standings'); hud.clock = $('raceClock'); hud.count = $('countdown');
  hud.tel = $('telemetry'); hud.log = $('eventLog'); hud.camInfo = $('camInfo');
  hud.map = $('minimap'); hud.mctx = hud.map.getContext('2d');
  // pre-render minimap background
  const c = document.createElement('canvas');
  c.width = hud.map.width; c.height = hud.map.height;
  const ctx = c.getContext('2d');
  hud.mapBg = c;
  const zr = [-1340, 800], xr = [-130, 130];
  hud.mx = (z) => ((z - zr[0]) / (zr[1] - zr[0])) * (c.width - 16) + 8;
  hud.my = (x) => ((x - xr[0]) / (xr[1] - xr[0])) * (c.height - 16) + 8;
  ctx.fillStyle = 'rgba(4,10,16,0.75)'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = 'rgba(90,160,200,0.25)';
  const rect = (x0, x1, z0, z1) => ctx.strokeRect(hud.mx(z0), hud.my(x0), hud.mx(z1) - hud.mx(z0), hud.my(x1) - hud.my(x0));
  rect(-90, 90, -1185, -965); rect(-110, 110, -612, -258); rect(-95, 95, -15, 175); rect(-70, 70, 562, 770); rect(-105, 105, -1312, -1188);
  ctx.fillStyle = 'rgba(255,80,40,0.12)'; ctx.fillRect(hud.mx(-200), 4, hud.mx(-128) - hud.mx(-200), c.height - 8);
  const col = { hangar: '#5ff6ff', tunnel: '#3fb7ff', hold: '#ffb43a', skeleton: '#ff4a3a', bridge: '#ffffff', corkscrew: '#c58bff', gallery: '#ff8a3a', bow: '#ffd27a' };
  ctx.lineWidth = 2.2;
  for (const seg of track.segments) {
    ctx.strokeStyle = col[seg.kind];
    ctx.beginPath();
    for (let s = seg.s0; s <= seg.s1; s += 3) {
      const i = track.idx(s);
      const x = hud.mx(track.P[i * 3 + 2]), y = hud.my(track.P[i * 3]);
      if (s === seg.s0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(200,230,255,0.6)'; ctx.font = '9px monospace';
  [['STERN', -1300], ['BREAK', -200], ['BOW', 700]].forEach(([t, z]) => ctx.fillText(t, hud.mx(z), c.height - 4));
}

let hudTimer = 0;
function updateHUD(dt, camLocal, camS) {
  hudTimer -= dt;
  const ctx = hud.mctx;
  ctx.clearRect(0, 0, hud.map.width, hud.map.height);
  ctx.drawImage(hud.mapBg, 0, 0);
  for (const r of racers.list) {
    if (!r.worldPos) continue;
    ctx.fillStyle = r.color;
    ctx.beginPath(); ctx.arc(hud.mx(r.worldPos.z), hud.my(r.worldPos.x), 3.4, 0, Math.PI * 2); ctx.fill();
  }
  // camera marker
  ctx.fillStyle = '#ffffff';
  ctx.save(); ctx.translate(hud.mx(camLocal.z), hud.my(camLocal.x));
  const d = new THREE.Vector3(0, 0, -1).applyQuaternion(camQuatLocal);
  ctx.rotate(Math.atan2(d.x, d.z));
  ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(-4, -4); ctx.lineTo(4, -4); ctx.closePath(); ctx.fill(); ctx.restore();
  // bridge state on map
  const B = dyn.bridge;
  ctx.fillStyle = B.state === 'attached' ? '#3dff8a' : '#ff3d3d';
  ctx.fillRect(hud.mx(-165) - 3, hud.my(14) - 3, 6, 6);

  if (hudTimer > 0) return;
  hudTimer = 0.1;
  const zi = track.zoneIndex(camS ?? 0);
  const z = ZONES[zi];
  hud.zone.textContent = `${String(z.id).padStart(2, '0')} · ${z.name}`;
  hud.zoneSub.textContent = z.sub;
  hud.envBadge.textContent = z.env >= 1 ? 'ATMOSPHERE · RE-ENTRY' : z.env > 0 ? 'VACUUM ↔ ATMOSPHERE' : 'VACUUM · LOW ORBIT';
  hud.envBadge.className = 'badge ' + (z.env >= 1 ? 'hot' : z.env > 0 ? 'mid' : 'cold');
  // standings
  const sorted = [...racers.list].sort((a, b) => a.place - b.place);
  const lead = sorted[0];
  hud.standings.innerHTML = sorted.map((r) => {
    const gap = r === lead ? (r.finished ? fmt(r.time) : `${(r.v * 3.6) | 0} km/h`) : r.finished ? fmt(r.time) : `+${Math.max(0, lead.s - r.s).toFixed(0)} m`;
    const zone = ZONES[track.zoneIndex(r.s)].name.split(' ')[0];
    return `<div class="row"><span class="pos">${r.place}</span><span class="dot" style="background:${r.color}"></span><span class="nm">${r.name}</span><span class="zn">${zone}</span><span class="gap">${gap}</span></div>`;
  }).join('');
  hud.clock.textContent = racers.state === 'countdown' ? 'GRID' : fmt(racers.clock);
  if (racers.state === 'countdown') {
    const c = Math.ceil(racers.countdown - 1);
    hud.count.textContent = c > 0 ? c : 'GO';
    hud.count.style.opacity = 1;
  } else hud.count.style.opacity = Math.max(0, 1 - racers.clock * 1.5);
  // telemetry
  const e = new THREE.Euler().setFromQuaternion(shipRoot.quaternion, 'YXZ');
  const g = dyn.gravityAt(camS ?? 0, new THREE.Vector3()).length() / 9.8;
  const B2 = dyn.bridge.state.toUpperCase();
  hud.tel.innerHTML = `
    <div><b>ROLL</b> ${(e.z / D2R).toFixed(1)}°</div>
    <div><b>PITCH</b> ${(e.x / D2R).toFixed(1)}°</div>
    <div><b>ALT</b> ${(env.altitude * 0.0125 + 70).toFixed(1)} km</div>
    <div><b>HULL</b> <span class="${hull < 30 ? 'crit' : ''}">${hull.toFixed(0)}%</span></div>
    <div><b>LOCAL G</b> ${g.toFixed(2)} g ${dyn.gravityPlating < 0.5 ? '<span class="crit">PLATING FAIL</span>' : ''}</div>
    <div><b>BRIDGE B-4</b> <span class="${B2 === 'ATTACHED' ? 'okc' : 'crit'}">${B2}</span></div>`;
  hud.log.innerHTML = dyn.events.slice().reverse().filter((ev) => dyn.t - ev.t < 7).map((ev) => `<div class="ev ${ev.kind}">⚠ ${ev.msg}</div>`).join('');
  const modeTxt = { free: `FREE CAM · ${cam.speed.toFixed(0)} m/s`, follow: `FOLLOW · ${racers.list[cam.target].name}`, cine: 'CINEMATIC' }[cam.mode];
  hud.camInfo.textContent = `${modeTxt} · ${cam.frame === 'ship' ? 'SHIP-LOCKED' : 'WORLD-LOCKED'} · ${backendName} · ${fps.toFixed(0)} fps`;
}
const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;

// ===================================================================== main
let paused = false, bloomOn = true, backendName = '', fps = 60, hull = 100;
const camLocal = new THREE.Vector3(), camQuatLocal = new THREE.Quaternion();
let lightRig, camS = null, envF = 0, simT = 0, lastSearch = 0;

function setupPipeline() {
  pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  const col = scenePass.getTextureNode('output');
  pipeline.outputNode = bloomOn ? col.add(bloom(col, 0.55, 0.35, 0.92)) : col;
}

async function init() {
  status('Starting renderer…');
  renderer = new THREE.WebGPURenderer({ antialias: true, powerPreference: 'high-performance', forceWebGL: new URLSearchParams(location.search).has('webgl') });
  await renderer.init();
  backendName = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2 fallback';
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  $('app').appendChild(renderer.domElement);
  $('backend').textContent = backendName;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.25, 260000);
  shipRoot = new THREE.Group();
  shipRoot.name = 'shipRoot';
  scene.add(shipRoot);

  status('Generating procedural materials…'); await nextFrame();
  M = createMaterials();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;

  status('Laying the race line through the megaship…'); await nextFrame();
  track = new Track();
  status('Building tunnels, holds, reactor & hull…'); await nextFrame();
  sites = buildLevel(track, M, shipRoot);
  status('Rendering Earth…'); await nextFrame();
  env = new Environment(scene, shipRoot, M);
  status('Arming chaos systems…'); await nextFrame();
  dyn = new Dynamics(track, sites, M, shipRoot, env);
  racers = new Racers(track, shipRoot, M);
  status('Loading vehicles (Egoist · Liger · Quicksilver)…');
  await racers.load((p, n) => status(`Loading vehicles… ${n} ✓`));
  lightRig = new LightRig(shipRoot);

  cam = new FlyCam(camera, shipRoot, scene);
  // opening shot: overlooking the start grid in the hangar
  cam.setPose(new THREE.Vector3(26, 16, -1185 + 22), track.point(track.startS + 30, 0, 0, new THREE.Vector3()));
  initHUD();
  setupPipeline();
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
  status('Compiling shaders…'); await nextFrame();
  $('loading').classList.add('done');
  renderer.setAnimationLoop(frame);
  window.__level = { setSimT: (v) => { simT = v; }, getSimT: () => simT, track, dyn, racers, cam, env, shipRoot, renderer, scene, camera, sites };
}

let last = performance.now();
function frame() {
  const now = performance.now();
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  fps = fps * 0.95 + (1 / Math.max(1e-3, dt)) * 0.05;
  if (window.__fixedDt) dt = window.__fixedDt;
  const sdt = paused ? 0 : dt;
  simT += sdt;

  // ship tumble: rolls toward 90°, pitches toward 40°, with turbulence once in atmosphere
  const roll = 90 * (0.5 - 0.5 * Math.cos((simT / 80) * Math.PI * 2));
  const pitch = -40 * (0.5 - 0.5 * Math.cos((simT / 56) * Math.PI * 2 + 0.6));
  const yaw = 12 * Math.sin(simT / 47);
  const turb = envF * 0.6;
  shipRoot.quaternion.setFromEuler(new THREE.Euler(
    (pitch + Math.sin(simT * 2.3) * turb) * D2R,
    (yaw + Math.sin(simT * 1.7) * turb * 0.6) * D2R,
    (roll + Math.sin(simT * 3.1) * turb) * D2R, 'YXZ'));
  shipRoot.updateMatrixWorld(true);

  cam.update(dt);
  cam.local(camLocal, camQuatLocal);
  // where is the camera along the race line?
  lastSearch -= dt;
  if (camS == null || lastSearch <= 0 || cam.jumped || cam.mode !== 'free') { cam.jumped = false; camS = track.nearestS(camLocal); lastSearch = 0.5; }
  else camS = track.nearestS(camLocal, camS, 40);
  cam.sNow = camS;
  const near = track.point(camS, 0, 4, new THREE.Vector3()).distanceTo(camLocal) < 60;
  const zEnv = ZONES[track.zoneIndex(camS)].env;
  envF += (zEnv - envF) * (1 - Math.exp(-dt * 1.5));

  racers.update(sdt, dyn);
  dyn.update(sdt, racers.list, camLocal, camQuatLocal, near ? camS : null);
  env.update(sdt, simT, envF);
  M.plasmaIntensity.value = 0.12 + envF * 0.6 + Math.sin(simT * 9) * 0.05;
  M.hullWarm.emissive.setRGB(1.0, 0.22, 0.03);
  M.hullWarm.emissiveIntensity = 0.015 + envF * 0.11 + Math.sin(simT * 5) * 0.01 * envF;
  lightRig.update(near ? camS : null, simT);
  hull = Math.max(4, 100 - simT * 0.18);
  cam.applyShake(dyn.shake + envF * 0.06 + (dyn.bridge.state === 'drift' ? 0.03 : 0), simT);
  updateHUD(dt, camLocal, camS);
  pipeline.render();
}

init().catch((e) => {
  console.error(e);
  status('Error: ' + e.message);
  $('loadStatus').style.color = '#ff6a5a';
});
