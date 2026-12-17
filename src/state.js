// Global application state with change events.

const listeners = new Map();

export const state = {
  seed: 20261217,
  /** Construction sequence progress 0..1 (1 = fully built). */
  stage: 1,
  /** Post-nuclear damage severity 0..1. */
  damage: 0,
  /** Time of day 0..1 (0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset). */
  time: 0.34,
  /** Camera preset id. */
  cameraPreset: 'hero',
  /** Rebar / structure x-ray overlay (construction auto-shows it). */
  xray: false,
  quality: 'high',
  post: true,
  playing: false,
  /** Animated intro camera. */
  intro: true,
};

export function on(evt, fn) {
  if (!listeners.has(evt)) listeners.set(evt, new Set());
  listeners.get(evt).add(fn);
  return () => listeners.get(evt)?.delete(fn);
}

export function emit(evt, payload) {
  const set = listeners.get(evt);
  if (set) for (const fn of set) fn(payload);
}

export function setState(patch, evt = 'state') {
  let changed = false;
  for (const k in patch) {
    if (state[k] !== patch[k]) { state[k] = patch[k]; changed = true; }
  }
  if (changed) emit(evt, patch);
  return changed;
}
