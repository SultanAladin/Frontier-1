// System audio service: one AudioContext, routed through category buses (ui, media, comms, alerts, vehicle).
// C++ port: maps to an AudioService with mixer buses (e.g. miniaudio / platform audio HAL).
import { Settings } from './store.js';

let ctx = null;
const buses = {};

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  const master = ctx.createGain();
  master.connect(ctx.destination);
  buses.master = master;
  for (const b of ['ui', 'media', 'comms', 'alerts', 'vehicle']) { const g = ctx.createGain(); g.connect(master); buses[b] = g; }
  applyVolumes();
  return ctx;
}
function applyVolumes() {
  if (!ctx) return;
  buses.master.gain.value = Settings.get('sound.master');
  buses.ui.gain.value = Settings.get('sound.ui') ? Settings.get('sound.uiVolume') : 0;
  buses.media.gain.value = Settings.get('sound.media');
  buses.comms.gain.value = Settings.get('sound.comms');
  buses.alerts.gain.value = Settings.get('sound.alerts');
  buses.vehicle.gain.value = 1;
}
Settings.on('change', (k) => { if (k === '*' || k.startsWith('sound.')) applyVolumes(); });
// Unlock audio on first interaction (browser autoplay policy)
window.addEventListener('pointerdown', () => ensure(), { once: true, capture: true });

function blip(bus, freq, dur = 0.06, type = 'sine', vol = 0.25, slide = 0) {
  const c = ensure(); if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(buses[bus]); o.start(t); o.stop(t + dur + 0.02);
}
let noiseBuf = null;
function noise(c) {
  if (noiseBuf) return noiseBuf;
  noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

export const Sound = {
  get ctx() { return ensure(); },
  bus(name) { ensure(); return buses[name]; },
  noiseBuffer() { const c = ensure(); return c ? noise(c) : null; },
  tick() { blip('ui', 1800, 0.035, 'sine', 0.12); },
  /** Park-distance-control chime (alerts bus) — repeated faster as obstacles get closer. */
  park(cont = false) { blip('alerts', 1480, cont ? 0.22 : 0.07, 'sine', 0.16); },
  tap() { blip('ui', 900, 0.05, 'triangle', 0.18, -200); },
  open() { blip('ui', 520, 0.09, 'sine', 0.16, 380); },
  close() { blip('ui', 760, 0.09, 'sine', 0.14, -380); },
  notify() { blip('alerts', 880, 0.12, 'sine', 0.22); setTimeout(() => blip('alerts', 1320, 0.18, 'sine', 0.2), 110); },
  error() { blip('alerts', 220, 0.18, 'square', 0.12); },
  success() { blip('ui', 660, 0.08, 'sine', 0.18); setTimeout(() => blip('ui', 990, 0.12, 'sine', 0.18), 80); },
  /** Radio squelch: short noise burst + roger beep */
  squelch(open = true) {
    const c = ensure(); if (!c) return;
    const t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = noise(c);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 0.8;
    const g = c.createGain(); g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(bp); bp.connect(g); g.connect(buses.comms); src.start(t, Math.random()); src.stop(t + 0.14);
    blip('comms', open ? 1200 : 900, 0.07, 'square', 0.06);
    if (!open) setTimeout(() => blip('comms', 1400, 0.06, 'square', 0.05), 80);
  },
  /** Simulated voice chatter through a radio filter (no real speech, just a band-limited formant burble). */
  chatter(seconds = 1.5, pitch = 1) {
    const c = ensure(); if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sawtooth';
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 2.2;
    const g = c.createGain(); g.gain.value = 0;
    const n = c.createBufferSource(); n.buffer = noise(c); const ng = c.createGain(); ng.gain.value = 0.02;
    for (let i = 0; i < seconds * 9; i++) {
      const tt = t + i / 9;
      o.frequency.setValueAtTime((110 + Math.random() * 70) * pitch, tt);
      f.frequency.setValueAtTime(700 + Math.random() * 1400, tt);
      g.gain.setValueAtTime(Math.random() < 0.18 ? 0.005 : 0.05 + Math.random() * 0.05, tt);
    }
    g.gain.setValueAtTime(0, t + seconds);
    o.connect(f); f.connect(g); g.connect(buses.comms); n.connect(ng); ng.connect(buses.comms);
    o.start(t); o.stop(t + seconds + 0.05); n.start(t, Math.random()); n.stop(t + seconds);
  },
  blip,
};
