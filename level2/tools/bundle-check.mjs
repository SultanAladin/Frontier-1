// ============================================================================
// bundle-check.mjs — runs the generated index.html bundle in Node with stubbed
// browser globals. There is no WebGPU here, so boot() must fail cleanly at
// renderer init and populate #fatal — that proves the whole bundle evaluates
// (all module top-level code, level build, simulation construction) and the
// error path works. Exits nonzero on failure.
//
//   node level2/tools/bundle-check.mjs
// ============================================================================

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const m = html.match(/<script>([\s\S]*)<\/script>/);
if (!m) { console.error('FAIL: no <script> block found in index.html'); process.exit(1); }
const code = m[1];

// ---- stub DOM ----
const registry = new Map();
function fakeEl(id) {
  if (registry.has(id)) return registry.get(id);
  const el = {
    id,
    style: {},
    textContent: '',
    innerHTML: '',
    className: '',
    clientWidth: 1280,
    clientHeight: 720,
    width: 0,
    height: 0,
    classList: {
      _s: new Set(id === 'boot' ? [] : ['hidden']),
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      contains(c) { return this._s.has(c); },
    },
    addEventListener() {},
    removeEventListener() {},
    querySelector(sel) { return fakeEl(id + sel); },
    getContext() { return { configure() {} }; },
    requestPointerLock() {},
  };
  registry.set(id, el);
  return el;
}

const errors = [];
const sandbox = {
  console: {
    log: (...a) => console.log('[page]', ...a),
    warn: (...a) => { errors.push(a.join(' ')); console.warn('[page warn]', ...a); },
    error: (...a) => { errors.push(a.join(' ')); },
  },
  document: {
    getElementById: (id) => fakeEl(id),
    addEventListener() {},
    pointerLockElement: null,
  },
  window: { devicePixelRatio: 1, addEventListener() {} },
  navigator: {}, // no gpu — init must fail with the friendly message
  performance: { now: () => Date.now() },
  requestAnimationFrame: () => 0,
  setTimeout, clearTimeout, setInterval, clearInterval,
  Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array,
  Math, Date, JSON, Promise, Error, String, Number, Array, Object, Set, Map,
};
sandbox.globalThis = sandbox;
sandbox.window.document = sandbox.document;

vm.createContext(sandbox);
try {
  vm.runInContext(code, sandbox, { filename: 'bundle.js' });
} catch (err) {
  console.error('FAIL: bundle threw at top level:', err);
  process.exit(1);
}

// wait for boot() to run (level build ~0.2s + async init failure)
const t0 = Date.now();
while (Date.now() - t0 < 15000) {
  const fatal = registry.get('fatal');
  if (fatal && fatal.style.display === 'flex') break;
  await new Promise((r) => setTimeout(r, 100));
}

const fatal = registry.get('fatal');
const msg = fatal && fatal.querySelector('.fatal-msg').textContent || '';
if (!fatal || fatal.style.display !== 'flex') {
  console.error('FAIL: boot did not reach the #fatal path (unexpected success or hang)');
  process.exit(1);
}
if (!/WebGPU/i.test(msg)) {
  console.error('FAIL: fatal message is not the expected WebGPU-unavailable error:\n' + msg);
  process.exit(1);
}

// sanity: level built + sim constructed means these stub elements got written
const boot = registry.get('boot');
if (!boot || !boot.classList.contains('hidden')) {
  console.error('FAIL: #boot overlay was not hidden after boot sequence');
  process.exit(1);
}

console.log('BUNDLE CHECK PASSED');
console.log('  fatal path reached, message:', msg.split('\n')[0]);