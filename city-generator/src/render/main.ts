/**
 * Viewer: generates the city, renders it with three.js, and drives the construction-sequence scrubber.
 * All generation logic lives in src/gen; this file only wires UI, rendering and export.
 */
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PCFShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Raycaster,
  Scene,
  SphereGeometry,
  Vector2,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { generateCity, type CityResult, type GenerateOptions } from '../gen/city';
import { dayToDate, scheduleCSV, scheduleJSON } from '../gen/export';
import { buildScene, LAYERS, type Layer, type SceneBundle } from './build';
import { clipUniforms } from './materials';

// ----------------------------------------------------------------- DOM helpers
const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as T;
};

const ui = {
  canvas: $<HTMLCanvasElement>('view'),
  seed: $<HTMLInputElement>('seed'),
  regen: $<HTMLButtonElement>('regen'),
  random: $<HTMLButtonElement>('random'),
  size: $<HTMLSelectElement>('size'),
  floors: $<HTMLInputElement>('floors'),
  floorsVal: $('floorsVal'),
  damage: $<HTMLInputElement>('damage'),
  damageVal: $('damageVal'),
  damageRow: $('damageRow'),
  glow: $<HTMLInputElement>('glow'),
  stats: $('stats'),
  info: $('info'),
  exportJson: $<HTMLButtonElement>('exportJson'),
  exportCsv: $<HTMLButtonElement>('exportCsv'),
  play: $<HTMLButtonElement>('play'),
  speed: $<HTMLSelectElement>('speed'),
  scrub: $<HTMLInputElement>('scrub'),
  endLabel: $('endLabel'),
  day: $('day'),
  date: $('date'),
  active: $('active'),
  loading: $('loading'),
};

type Mode = 'modern' | 'apoc';
const state: {
  mode: Mode;
  result: CityResult | null;
  bundle: SceneBundle | null;
  day: number;
  playing: boolean;
} = { mode: 'modern', result: null, bundle: null, day: 0, playing: false };

// ----------------------------------------------------------------- three.js setup
/** ?still freezes ambient animation (ash drift, marker pulse) so captures are deterministic. */
const STILL = new URLSearchParams(window.location.search).has('still');

/** Rendering is on demand: a frame is drawn only when something changed or an animation runs. */
let dirty = true;
const invalidate = (): void => {
  dirty = true;
};

const renderer = new WebGLRenderer({ canvas: ui.canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new Scene();
const camera = new PerspectiveCamera(42, 1, 0.5, 5000);
const controls = new OrbitControls(camera, ui.canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.485;
controls.minDistance = 8;
controls.addEventListener('change', invalidate);

const pmrem = new PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const hemi = new HemisphereLight(0xcfe3ff, 0x4a4a40, 0.9);
scene.add(hemi);
const sun = new DirectionalLight(0xfff1dc, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.6;
scene.add(sun);
scene.add(sun.target);

const raycaster = new Raycaster();
const pointer = new Vector2();
const marker = new Mesh(new SphereGeometry(0.35, 14, 10), new MeshBasicMaterial({ color: 0xf0a04b, depthTest: false, transparent: true, opacity: 0.9 }));
marker.renderOrder = 999;
marker.visible = false;
scene.add(marker);

let ash: Points | null = null;

// ----------------------------------------------------------------- scenario
function applyScenario(mode: Mode): void {
  invalidate();
  state.mode = mode;
  document.body.classList.toggle('apoc', mode === 'apoc');
  document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => {
    const on = b.dataset.mode === mode;
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', String(on));
  });
  ui.damageRow.hidden = mode !== 'apoc';
  if (mode === 'apoc') {
    scene.background = new Color(0x4a443e);
    scene.fog = new Fog(0x4f4740, 260, 1100);
    hemi.color.set(0xd9c4a8);
    hemi.groundColor.set(0x3a332c);
    hemi.intensity = 0.7;
    sun.color.set(0xffb07a);
    sun.intensity = 2.0;
    renderer.toneMappingExposure = 0.92;
    ensureAsh(true);
  } else {
    scene.background = new Color(0xaecbe0);
    scene.fog = new Fog(0xc7d9e8, 420, 1600);
    hemi.color.set(0xcfe3ff);
    hemi.groundColor.set(0x4a4a40);
    hemi.intensity = 0.9;
    sun.color.set(0xfff1dc);
    sun.intensity = 2.6;
    renderer.toneMappingExposure = 1.0;
    ensureAsh(false);
  }
}

function ensureAsh(on: boolean): void {
  invalidate();
  if (!on) {
    if (ash) ash.visible = false;
    return;
  }
  if (!state.result) return;
  const ext = state.result.layout.extent;
  if (!ash) {
    const n = 2600;
    const pos = new Float32Array(n * 3);
    const geom = new BufferGeometry();
    geom.setAttribute('position', new BufferAttribute(pos, 3));
    ash = new Points(
      geom,
      new PointsMaterial({ size: 0.55, color: 0xbfb6aa, transparent: true, opacity: 0.55, depthWrite: false, blending: AdditiveBlending, sizeAttenuation: true }),
    );
    ash.frustumCulled = false;
    scene.add(ash);
  }
  const pos = (ash.geometry.getAttribute('position') as BufferAttribute).array as Float32Array;
  let seed = 9173;
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < pos.length; i += 3) {
    pos[i] = ext.x0 + rnd() * (ext.x1 - ext.x0);
    pos[i + 1] = 2 + rnd() * 90;
    pos[i + 2] = ext.z0 + rnd() * (ext.z1 - ext.z0);
  }
  (ash.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
  ash.visible = true;
}

// ----------------------------------------------------------------- generation
function currentOptions(): GenerateOptions {
  const [bx, bz] = ui.size.value.split('x').map(Number);
  return {
    seed: Math.max(1, Math.floor(Number(ui.seed.value) || 1)),
    blocksX: bx,
    blocksZ: bz,
    maxFloors: Number(ui.floors.value),
    density: 0.7,
    damage: state.mode === 'apoc' ? Number(ui.damage.value) : 0,
    detail: 'standard',
  };
}

function regenerate(): void {
  ui.loading.hidden = false;
  // Yield one frame so the overlay paints before the synchronous generation.
  requestAnimationFrame(() =>
    setTimeout(() => {
      try {
        const result = generateCity(currentOptions());
        replaceScene(result);
      } finally {
        ui.loading.hidden = true;
      }
    }, 20),
  );
}

function disposeBundle(b: SceneBundle): void {
  scene.remove(b.group);
  b.group.traverse((o) => {
    const mesh = o as Mesh;
    mesh.geometry?.dispose();
    const mat = mesh.material as unknown;
    if (Array.isArray(mat)) mat.forEach((m) => (m as { dispose: () => void }).dispose());
    else (mat as { dispose?: () => void } | undefined)?.dispose?.();
  });
}

function replaceScene(result: CityResult): void {
  if (state.bundle) disposeBundle(state.bundle);
  state.result = result;
  state.bundle = buildScene(result.output);
  scene.add(state.bundle.group);
  applyLayers();
  applyScenario(result.options.damage > 0 ? 'apoc' : 'modern');
  ensureAsh(state.mode === 'apoc');

  const ext = result.layout.extent;
  const cx = (ext.x0 + ext.x1) / 2;
  const cz = (ext.z0 + ext.z1) / 2;
  const span = Math.max(ext.x1 - ext.x0, ext.z1 - ext.z0);
  // Shadow frustum covers the whole layout, not just the visible frame.
  const half = span * 0.62;
  const sc = sun.shadow.camera;
  sc.left = -half;
  sc.right = half;
  sc.top = half;
  sc.bottom = -half;
  sc.near = 1;
  sc.far = span * 3;
  sc.updateProjectionMatrix();
  sun.position.set(cx + span * 0.5, span * 0.9, cz + span * 0.35);
  sun.target.position.set(cx, 0, cz);
  sun.target.updateMatrixWorld();

  controls.target.set(cx, 18, cz);
  camera.position.set(cx + span * 0.55, span * 0.42, cz + span * 0.62);
  camera.far = Math.max(5000, span * 6);
  camera.updateProjectionMatrix();
  controls.update();

  state.day = result.output.totalDays;
  ui.scrub.value = '1000';
  ui.endLabel.textContent = `Day ${Math.ceil(result.output.totalDays)}`;
  renderStats(result);
  renderSeedLabel(result);
  setDay(state.day);
  ui.info.innerHTML = 'Click any member to inspect it.';
}

function renderSeedLabel(r: CityResult): void {
  document.title = `Frontier · City ${r.options.seed} · ${r.options.damage > 0 ? 'post-nuclear' : 'modern'}`;
}

function renderStats(r: CityResult): void {
  const s = r.stats;
  const fmt = (n: number): string => n.toLocaleString('en-US');
  const rows: [string, string][] = [
    ['Buildings', fmt(s.buildings)],
    ['Towers', fmt(s.towers)],
    ['Storeys', fmt(s.storeys)],
    ['Members', fmt(s.elements)],
    ['Rebar bars', fmt(r.output.families.filter((f) => f.channel.startsWith('rebar')).reduce((a, f) => a + f.count, 0))],
    ['Triangles', `${(s.totalTriangles / 1e6).toFixed(2)} M`],
    ['Schedule', `${Math.ceil(r.output.totalDays)} days`],
    ['Finish date', dayToDate(r.output.totalDays)],
    ['Generated in', `${s.genMs.toFixed(0)} ms`],
    ['Geometry', `${s.memoryMB.toFixed(1)} MB`],
  ];
  ui.stats.innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
}

// ----------------------------------------------------------------- layers
function applyLayers(): void {
  invalidate();
  const b = state.bundle;
  if (!b) return;
  const on = new Map<Layer, boolean>();
  document.querySelectorAll<HTMLInputElement>('[data-layer]').forEach((c) => on.set(c.dataset.layer as Layer, c.checked));
  for (const l of LAYERS) {
    for (const o of b.layers[l]) o.visible = on.get(l) ?? true;
  }
}

// ----------------------------------------------------------------- scrubber
function setDay(day: number): void {
  invalidate();
  const total = state.result?.output.totalDays ?? 1;
  state.day = Math.min(Math.max(day, 0), total);
  const t = state.day / total;
  clipUniforms.uScrub.value = t;
  clipUniforms.uFresh.value = 2.5 / total;
  clipUniforms.uGlow.value = ui.glow.checked ? 1 : 0;
  ui.scrub.value = String(Math.round(t * 1000));
  ui.day.textContent = `Day ${Math.floor(state.day)}`;
  ui.date.textContent = dayToDate(state.day);
  renderActive();
}

function renderActive(): void {
  const r = state.result;
  if (!r) return;
  const d = state.day;
  if (d >= r.output.totalDays - 1e-6) {
    ui.active.innerHTML = '<span class="chip">Complete</span> Full construction sequence and post-event state shown.';
    return;
  }
  const act = r.activities.filter((a) => a.start <= d && d <= a.finish);
  if (act.length === 0) {
    const done = r.activities.filter((a) => a.finish < d).length;
    ui.active.textContent = `Between activities. ${done} of ${r.activities.length} complete.`;
    return;
  }
  const shown = act.slice(0, 8);
  const more = act.length - shown.length;
  ui.active.innerHTML =
    `<b>${act.length} in progress:</b> ` +
    shown.map((a) => `<span class="chip">${a.building >= 0 ? `B${a.building} · ` : ''}${escapeHtml(a.label)}</span>`).join('') +
    (more > 0 ? ` +${more} more` : '');
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

// ----------------------------------------------------------------- picking
let downAt: { x: number; y: number } | null = null;
ui.canvas.addEventListener('pointerdown', (e) => {
  downAt = { x: e.clientX, y: e.clientY };
});
ui.canvas.addEventListener('pointerup', (e) => {
  if (!downAt || !state.bundle || !state.result) return;
  const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
  downAt = null;
  if (moved > 4) return;
  const rect = ui.canvas.getBoundingClientRect();
  pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(state.bundle.pickables, false);
  const total = state.result.output.totalDays;
  for (const h of hits) {
    const id = state.bundle.resolve(h.object, h.faceIndex ?? undefined, h.instanceId ?? undefined);
    if (id === undefined) continue;
    const el = state.result.output.elements[id];
    if (!el || el.day / total > state.day / total + 1e-9) continue; // not built yet at this day
    showElement(id);
    marker.position.copy(h.point);
    marker.visible = true;
    invalidate();
    return;
  }
  ui.info.innerHTML = 'Nothing built under the cursor at this day.';
  marker.visible = false;
  invalidate();
});

function showElement(id: number): void {
  const r = state.result;
  if (!r) return;
  const el = r.output.elements[id];
  const b = r.reports.find((x) => x.id === el.building);
  const built = el.day <= state.day ? 'built' : 'not yet built';
  const storey = el.storey < 0 ? 'below grade' : el.storey === 0 ? 'ground' : `level ${el.storey}`;
  const where = el.building >= 0 ? `Building ${el.building}${b ? ` · ${b.kind} · ${b.storeys} storeys` : ''}` : 'Site';
  ui.info.innerHTML =
    `<div><span class="tag">${escapeHtml(el.kind)}</span><span class="tag">${escapeHtml(built)}</span></div>` +
    `<p><b>${escapeHtml(el.label)}</b></p>` +
    `<div>${escapeHtml(where)}</div>` +
    `<div>Storey: ${storey}</div>` +
    `<div>Activity: ${escapeHtml(el.activity)}</div>` +
    `<div>Install: Day ${el.day.toFixed(1)} · ${dayToDate(el.day)}</div>` +
    `<div>Member id: ${el.id}${el.exposed ? ' · exposed' : ''}</div>`;
}

// ----------------------------------------------------------------- export
function download(name: string, text: string, type: string): void {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function baseName(): string {
  const r = state.result;
  if (!r) return 'city';
  return `city-${r.options.seed}-${r.options.damage > 0 ? 'postnuclear' : 'modern'}`;
}

// ----------------------------------------------------------------- UI wiring
ui.regen.addEventListener('click', regenerate);
ui.random.addEventListener('click', () => {
  ui.seed.value = String(1 + Math.floor(Math.random() * 999999));
  regenerate();
});
ui.size.addEventListener('change', regenerate);
ui.floors.addEventListener('input', () => (ui.floorsVal.textContent = ui.floors.value));
ui.floors.addEventListener('change', regenerate);
ui.damage.addEventListener('input', () => (ui.damageVal.textContent = Number(ui.damage.value).toFixed(2)));
ui.damage.addEventListener('change', regenerate);
ui.glow.addEventListener('change', () => setDay(state.day));
document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) =>
  b.addEventListener('click', () => {
    const mode = b.dataset.mode as Mode;
    if (mode === state.mode) return;
    applyScenario(mode);
    regenerate();
  }),
);
document.querySelectorAll<HTMLInputElement>('[data-layer]').forEach((c) => c.addEventListener('change', applyLayers));

ui.play.addEventListener('click', togglePlay);
function togglePlay(): void {
  state.playing = !state.playing;
  ui.play.textContent = state.playing ? '❚❚' : '▶';
  ui.play.setAttribute('aria-label', state.playing ? 'Pause' : 'Play');
  // Restart from the beginning when play is pressed at the end.
  if (state.playing && state.result && state.day >= state.result.output.totalDays - 1e-6) setDay(0);
}
ui.scrub.addEventListener('input', () => {
  if (!state.result) return;
  setDay((Number(ui.scrub.value) / 1000) * state.result.output.totalDays);
});
ui.exportJson.addEventListener('click', () => {
  if (state.result) download(`${baseName()}-schedule.json`, scheduleJSON(state.result), 'application/json');
});
ui.exportCsv.addEventListener('click', () => {
  if (state.result) download(`${baseName()}-elements.csv`, scheduleCSV(state.result), 'text/csv');
});

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return;
  if (e.code === 'Space') {
    e.preventDefault();
    togglePlay();
  } else if (e.code === 'ArrowRight' && state.result) {
    setDay(state.day + 1);
  } else if (e.code === 'ArrowLeft' && state.result) {
    setDay(state.day - 1);
  }
});

function resize(): void {
  invalidate();
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ----------------------------------------------------------------- loop
let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (state.playing && state.result) {
    // A full schedule plays in about 40 seconds at 1x.
    const total = state.result.output.totalDays;
    const speed = Number(ui.speed.value);
    const next = state.day + (dt * speed * total) / 40;
    if (next >= total) {
      setDay(total);
      togglePlay();
    } else {
      setDay(next);
    }
  }
  const drift = !STILL && !!ash && ash.visible;
  if (drift && ash) {
    const p = (ash.geometry.getAttribute('position') as BufferAttribute).array as Float32Array;
    for (let i = 0; i < p.length; i += 3) {
      p[i] += Math.sin(now * 0.0004 + i) * 0.02;
      p[i + 1] -= 0.8 * dt;
      if (p[i + 1] < 1) p[i + 1] = 90;
    }
    (ash.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
  }
  if (marker.visible && !STILL) {
    marker.scale.setScalar(1 + 0.35 * Math.sin(now * 0.008));
    dirty = true;
  }
  controls.update();
  // Continuous redraw only while playing or while ambient effects animate.
  if (dirty || state.playing || drift) {
    renderer.render(scene, camera);
    dirty = false;
  }
  requestAnimationFrame(frame);
}

// Used by tests and by the screenshot harness to address the app deterministically.
(window as unknown as { __city: unknown }).__city = {
  get state() {
    return { mode: state.mode, day: state.day, total: state.result?.output.totalDays, stats: state.result?.stats };
  },
  setDay,
  regenerate,
  setMode: (m: Mode) => {
    applyScenario(m);
    regenerate();
  },
  togglePlay,
  /** Moves the camera to a close view of the city centre (used for verification captures). */
  closeUp: (dist = 34) => {
    const ext = state.result?.layout.extent;
    if (!ext) return;
    const cx = (ext.x0 + ext.x1) / 2;
    const cz = (ext.z0 + ext.z1) / 2;
    controls.target.set(cx, 12, cz);
    camera.position.set(cx + dist, 14, cz + dist);
    controls.update();
    invalidate();
  },
};

applyScenario('modern');
regenerate();
requestAnimationFrame(frame);
