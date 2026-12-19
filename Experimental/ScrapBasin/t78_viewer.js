/**
 * T78 — realtime AAA viewer for the Scrap Basin shanty/shack variations.
 *
 * Loads the seven re-encoded Drive Quixel scan sets, the two repacked
 * container GLBs, then renders five new architectural studies with:
 *   - ACES filmic tone mapping + sRGB output
 *   - image-based lighting from a generated equirect sky (PMREM)
 *   - warm/noon/overcast sun presets with 2048px PCF-soft shadows
 *   - PBR MeshStandardMaterials (albedo / normal / rough / ao / metal)
 *
 * Runs entirely from relative paths — no network, no CDN.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VARIANTS, buildVariant, makeMatLib, SET_KEYS } from './t78_builders.js';

const DEG = Math.PI / 180;
const SET_MAPS = ['albedo', 'normal', 'rough', 'ao', 'metal'];
const PROC_SETS = ['ground', 'timber', 'concrete'];

/* ------------------------------------------------------------ lighting */

const PRESETS = {
  golden: {
    label: 'Golden hour',
    sunColor: 0xffd2a1, sunIntensity: 3.3, azimuth: 38, elevation: 15,
    hemiSky: 0x8fb2d8, hemiGround: 0x8a7a62, hemiIntensity: 0.55,
    skyTop: 0x39618f, skyMid: 0x8fa8c4, skyHorizon: 0xe8b47a,
    skyGround: 0x5c4c3c, sunTint: 0xffe8c8,
    fogColor: 0xcfa57c, fogDensity: 0.0105, exposure: 1.12, envInt: 0.85,
  },
  noon: {
    label: 'High noon',
    sunColor: 0xfff4e2, sunIntensity: 3.6, azimuth: 118, elevation: 58,
    hemiSky: 0x9cc3ea, hemiGround: 0x93876f, hemiIntensity: 0.7,
    skyTop: 0x3f7fc4, skyMid: 0x9dc0e2, skyHorizon: 0xd9e6f0,
    skyGround: 0x6b6250, sunTint: 0xffffff,
    fogColor: 0xd2dee8, fogDensity: 0.008, exposure: 1.0, envInt: 0.95,
  },
  overcast: {
    label: 'Overcast',
    sunColor: 0xdde4ec, sunIntensity: 1.15, azimuth: -60, elevation: 48,
    hemiSky: 0xc3c9d0, hemiGround: 0x8d8878, hemiIntensity: 0.95,
    skyTop: 0x99a3ad, skyMid: 0xb4bbc2, skyHorizon: 0xc9cdd2,
    skyGround: 0x7d7a70, sunTint: 0xffffff,
    fogColor: 0xb9bec4, fogDensity: 0.016, exposure: 1.06, envInt: 0.7,
  },
};

/* ------------------------------------------------------------- helpers */

function sunDir(preset) {
  const az = preset.azimuth * DEG, el = preset.elevation * DEG;
  return new THREE.Vector3(
    Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
}

/** Draw an equirectangular sky (gradient + sun disc) onto a canvas. */
function makeSkyCanvas(preset, sunAz, sunEl) {
  const W = 1024, H = 512;
  const hx = (n) => `#${n.toString(16).padStart(6, '0')}`;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, hx(preset.skyTop));
  grad.addColorStop(0.42, hx(preset.skyMid));
  grad.addColorStop(0.5, hx(preset.skyHorizon));
  grad.addColorStop(0.56, hx(preset.skyHorizon));
  grad.addColorStop(1.0, hx(preset.skyGround));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // horizon haze band
  const haze = ctx.createLinearGradient(0, H * 0.44, 0, H * 0.56);
  haze.addColorStop(0, 'rgba(255,255,255,0)');
  haze.addColorStop(0.5, 'rgba(255,244,228,0.35)');
  haze.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, H * 0.44, W, H * 0.12);

  // sun disc — three.js equirectUv: u = atan2(z,x)/2PI + .5, v = asin(y)/PI + .5
  const az = sunAz * DEG, el = sunEl * DEG;
  const d = new THREE.Vector3(
    Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
  const u = Math.atan2(d.z, d.x) / (Math.PI * 2) + 0.5;
  const v = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)) / Math.PI + 0.5;
  const sx = u * W, sy = (1 - v) * H;
  const tint = hx(preset.sunTint);

  const halo = ctx.createRadialGradient(sx, sy, 2, sx, sy, 120);
  halo.addColorStop(0, tint);
  halo.addColorStop(0.12, `${tint}cc`);
  halo.addColorStop(0.4, `${tint}33`);
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sx, sy, 120, 0, Math.PI * 2);
  ctx.fill();

  const disc = ctx.createRadialGradient(sx, sy, 0, sx, sy, 26);
  disc.addColorStop(0, '#ffffff');
  disc.addColorStop(0.55, '#ffffff');
  disc.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(sx, sy, 26, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ---------------------------------------------------------------- main */

async function main() {
  const stage = document.getElementById('t78-stage');
  const canvas = document.getElementById('t78-canvas');
  const loadEl = document.getElementById('t78-load');
  const barEl = document.getElementById('t78-bar');
  const loadText = document.getElementById('t78-loadtext');
  const hudStats = document.getElementById('t78-stats');
  const hudName = document.getElementById('t78-name');
  const hudBlurb = document.getElementById('t78-blurb');

  if (!stage || !canvas) return;

  /* ---- loading ---- */
  const manager = new THREE.LoadingManager();
  manager.onProgress = (url, loaded, total) => {
    if (barEl) barEl.style.width = `${Math.round((loaded / total) * 100)}%`;
    if (loadText) loadText.textContent = `loading ${loaded}/${total} — ${url.split('/').slice(-2).join('/')}`;
  };
  const texLoader = new THREE.TextureLoader(manager);
  const gltfLoader = new GLTFLoader(manager);

  const loadTex = (path, srgb) => new Promise((resolve, reject) => {
    texLoader.load(path, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      resolve(t);
    }, undefined, reject);
  });

  const tex = {};
  const jobs = [];
  for (const key of SET_KEYS) {
    tex[key] = {};
    for (const map of SET_MAPS) {
      jobs.push(loadTex(`textures_web/${key}/${map}.jpg`, map === 'albedo')
        .then((t) => { tex[key][map] = t; })
        .catch(() => { /* optional map (e.g. ao) may be absent */ }));
    }
  }
  for (const key of PROC_SETS) {
    tex[key] = {};
    for (const map of ['albedo', 'normal', 'rough']) {
      jobs.push(loadTex(`textures_web/${key}/${map}.jpg`, map === 'albedo')
        .then((t) => { tex[key][map] = t; }));
    }
  }
  const glbPromise = Promise.all([
    gltfLoader.loadAsync('models/container_red.glb'),
    gltfLoader.loadAsync('models/container_blue.glb'),
  ]).then(([red, blue]) => ({ red, blue })).catch((e) => {
    console.warn('container GLBs failed, using proxy boxes', e);
    return null;
  });

  await Promise.all(jobs);
  const glbs = await glbPromise;

  // ground tiles at 24 repeats over the 90 m plane (3.75 m per tile)
  for (const m of ['albedo', 'normal', 'rough']) {
    if (tex.ground[m]) tex.ground[m].repeat.set(24, 24);
  }

  // normalise GLB containers: longest horizontal axis -> 6.06 m, base at y=0
  function normalise(gltfScene) {
    const wrap = new THREE.Group();
    const inner = gltfScene;
    const bb = new THREE.Box3().setFromObject(inner);
    const size = bb.getSize(new THREE.Vector3());
    const long = Math.max(size.x, size.z);
    const s = 6.06 / long;
    inner.scale.setScalar(s);
    const bb2 = new THREE.Box3().setFromObject(inner);
    const c = bb2.getCenter(new THREE.Vector3());
    inner.position.x -= c.x;
    inner.position.z -= c.z;
    inner.position.y -= bb2.min.y;
    wrap.add(inner);
    return wrap;
  }
  const assets = glbs
    ? { containerRed: normalise(glbs.red.scene), containerBlue: normalise(glbs.blue.scene) }
    : null;

  const M = makeMatLib(tex);

  /* ---- renderer / scene ---- */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = PRESETS.golden.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(PRESETS.golden.fogColor, PRESETS.golden.fogDensity);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
  camera.position.set(10, 6, 12);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 5;
  controls.maxDistance = 60;
  controls.maxPolarAngle = 88 * DEG;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.45;
  controls.target.set(0, 2.5, 0);

  /* ---- lights ---- */
  const sun = new THREE.DirectionalLight(0xffd2a1, 3.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -17;
  sun.shadow.camera.right = 17;
  sun.shadow.camera.top = 17;
  sun.shadow.camera.bottom = -17;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 90;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  scene.add(sun.target);

  const hemi = new THREE.HemisphereLight(0x8fb2d8, 0x8a7a62, 0.55);
  scene.add(hemi);

  /* ---- sky + environment ---- */
  let pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;
  let skyTex = null;

  function applyPreset(name) {
    const p = PRESETS[name];
    sun.color.setHex(p.sunColor);
    sun.intensity = p.sunIntensity;
    const d = sunDir(p);
    sun.position.copy(d).multiplyScalar(38).add(new THREE.Vector3(0, 2, 0));
    sun.target.position.set(0, 1.5, 0);
    hemi.color.setHex(p.hemiSky);
    hemi.groundColor.setHex(p.hemiGround);
    hemi.intensity = p.hemiIntensity;
    scene.fog.color.setHex(p.fogColor);
    scene.fog.density = p.fogDensity;
    renderer.toneMappingExposure = p.exposure;

    if (skyTex) skyTex.dispose();
    skyTex = makeSkyCanvas(p, p.azimuth, p.elevation);
    scene.background = skyTex;
    if (envRT) envRT.dispose();
    envRT = pmrem.fromEquirectangular(skyTex);
    scene.environment = envRT.texture;
    scene.environmentIntensity = p.envInt;
  }
  applyPreset('golden');

  /* ---- ground, rocks, berms ---- */
  {
    const gg = new THREE.PlaneGeometry(90, 90, 72, 72);
    const pos = gg.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const r = Math.hypot(x, y);
      const t = THREE.MathUtils.smoothstep(r, 13, 40);
      const n = Math.sin(x * 0.34) * Math.cos(y * 0.31)
        + 0.55 * Math.sin(x * 0.13 + 2.1) * Math.sin(y * 0.17 + 1.3)
        + 0.3 * Math.sin(x * 0.71 + 0.5) * Math.cos(y * 0.63);
      pos.setZ(i, n * 0.34 * t);
    }
    gg.computeVertexNormals();
    const ground = new THREE.Mesh(gg, M.ground);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // scattered stones
    const rockGeo = new THREE.IcosahedronGeometry(1, 1);
    const rpos = rockGeo.attributes.position;
    const rr = mulberry(97);
    for (let i = 0; i < rpos.count; i++) {
      const s = 0.82 + rr() * 0.36;
      rpos.setXYZ(i, rpos.getX(i) * s, rpos.getY(i) * s * 0.7, rpos.getZ(i) * s);
    }
    rockGeo.computeVertexNormals();
    const rocks = new THREE.InstancedMesh(rockGeo, M.concrete, 30);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 30; i++) {
      const a = rr() * Math.PI * 2;
      const rad = 15 + rr() * 28;
      const sc = 0.16 + rr() * 0.55;
      dummy.position.set(Math.cos(a) * rad, -sc * 0.35, Math.sin(a) * rad);
      dummy.rotation.set(rr() * 3, rr() * 3, rr() * 3);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    scene.add(rocks);

    // distant basin berms
    const bm = mulberry(41);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + bm() * 0.6;
      const rad = 58 + bm() * 22;
      const mound = new THREE.Mesh(
        new THREE.SphereGeometry(1, 20, 12), M.ground);
      mound.position.set(Math.cos(a) * rad, -2.5 - bm() * 2, Math.sin(a) * rad);
      mound.scale.set(26 + bm() * 22, 6 + bm() * 7, 18 + bm() * 14);
      mound.receiveShadow = true;
      scene.add(mound);
    }
  }

  function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---- variant switching ---- */
  let current = null;
  let currentId = null;
  let tween = null;

  function disposeGroup(g) {
    g.traverse((o) => {
      if (o.isMesh && o.geometry) o.geometry.dispose();
      // materials are shared — left alive for the next variant
    });
    scene.remove(g);
  }

  function frameCamera(cam, instant = false) {
    const c = cam;
    const target = new THREE.Vector3(...c.target);
    const az = c.azimuth * DEG, el = c.elevation * DEG;
    const pos = new THREE.Vector3(
      target.x + c.dist * Math.cos(el) * Math.sin(az),
      target.y + c.dist * Math.sin(el),
      target.z + c.dist * Math.cos(el) * Math.cos(az));
    if (instant) {
      camera.position.copy(pos);
      controls.target.copy(target);
      controls.update();
    } else {
      tween = {
        t: 0, dur: 0.9,
        fromPos: camera.position.clone(), toPos: pos,
        fromTgt: controls.target.clone(), toTgt: target,
      };
    }
  }

  function selectVariant(id, instant = false) {
    const meta = VARIANTS.find((v) => v.id === id);
    if (!meta || id === currentId) return;
    currentId = id;
    if (current) disposeGroup(current);
    const built = buildVariant(id, M, id === 'gantry' ? assets : null);
    current = built.group;
    scene.add(current);
    frameCamera(meta.camera, instant);
    if (hudName) hudName.textContent = `${meta.chip} — ${meta.name}`;
    if (hudBlurb) hudBlurb.textContent = meta.blurb;
    document.querySelectorAll('.t78-chip').forEach((b) => {
      b.classList.toggle('active', b.dataset.variant === id);
    });
  }

  /* ---- UI wiring ---- */
  document.querySelectorAll('.t78-chip').forEach((b) => {
    b.addEventListener('click', () => selectVariant(b.dataset.variant));
  });
  document.querySelectorAll('.t78-preset').forEach((b) => {
    b.addEventListener('click', () => {
      applyPreset(b.dataset.preset);
      document.querySelectorAll('.t78-preset').forEach((x) => {
        x.classList.toggle('active', x === b);
      });
    });
  });
  const rotBtn = document.getElementById('t78-rotate');
  if (rotBtn) {
    rotBtn.addEventListener('click', () => {
      controls.autoRotate = !controls.autoRotate;
      rotBtn.classList.toggle('active', controls.autoRotate);
      rotBtn.textContent = controls.autoRotate ? 'Auto-orbit: on' : 'Auto-orbit: off';
    });
  }
  const resetBtn = document.getElementById('t78-reset');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      const meta = VARIANTS.find((v) => v.id === currentId);
      if (meta) frameCamera(meta.camera);
    });
  }

  selectVariant(VARIANTS[0].id, true);

  /* ---- resize ---- */
  function resize() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  /* ---- loop ---- */
  const clock = new THREE.Clock();
  let frames = 0, acc = 0;
  function tick() {
    requestAnimationFrame(tick);
    const dt = clock.getDelta();
    if (tween) {
      tween.t += dt;
      const k = Math.min(1, tween.t / tween.dur);
      const e = 1 - Math.pow(1 - k, 3);      // ease-out cubic
      camera.position.lerpVectors(tween.fromPos, tween.toPos, e);
      controls.target.lerpVectors(tween.fromTgt, tween.toTgt, e);
      if (k >= 1) tween = null;
    }
    controls.update();
    renderer.render(scene, camera);

    frames++; acc += dt;
    if (acc >= 0.5 && hudStats) {
      const info = renderer.info.render;
      hudStats.textContent =
        `${Math.round(frames / acc)} fps · ${info.triangles.toLocaleString()} tris · `
        + `${info.calls} calls`;
      frames = 0; acc = 0;
    }
  }
  tick();

  if (loadEl) loadEl.classList.add('done');
  document.getElementById('t78-root')?.classList.add('ready');
}

main().catch((err) => {
  console.error(err);
  const loadText = document.getElementById('t78-loadtext');
  if (loadText) {
    loadText.textContent = `failed to start viewer: ${err && err.message}`;
    loadText.style.color = '#e07a5f';
  }
});
