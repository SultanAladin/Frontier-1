// Event bus + persistent storage + system settings.
// C++ port: Bus -> signal/slot hub, Store -> key/value persisted to flash (JSON), Settings -> SettingsProvider.

export class Emitter {
  constructor() { this._h = new Map(); }
  on(ev, fn) { if (!this._h.has(ev)) this._h.set(ev, new Set()); this._h.get(ev).add(fn); return () => this.off(ev, fn); }
  once(ev, fn) { const off = this.on(ev, (...a) => { off(); fn(...a); }); return off; }
  off(ev, fn) { this._h.get(ev)?.delete(fn); }
  emit(ev, ...args) { for (const fn of [...(this._h.get(ev) || [])]) { try { fn(...args); } catch (e) { console.error(e); } } }
}

/** System-wide event bus (intents, broadcasts). */
export const Bus = new Emitter();

const PREFIX = 'frontier.';
/** Namespaced persistent JSON storage — every app gets its own namespace via Store.ns(appId). */
export const Store = {
  get(key, def) {
    try { const v = localStorage.getItem(PREFIX + key); return v == null ? def : JSON.parse(v); } catch { return def; }
  },
  set(key, val) { try { localStorage.setItem(PREFIX + key, JSON.stringify(val)); } catch {} },
  del(key) { localStorage.removeItem(PREFIX + key); },
  ns(ns) {
    return {
      get: (k, d) => Store.get(`${ns}.${k}`, d),
      set: (k, v) => Store.set(`${ns}.${k}`, v),
      del: (k) => Store.del(`${ns}.${k}`),
    };
  },
  clearAll() { Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k)); },
  usage(ns) { let n = 0; for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX + ns)) n += (localStorage.getItem(k) || '').length + k.length; return n * 2; },
};

export const SETTING_DEFAULTS = {
  'display.theme': 'carbon',        // carbon | oled | midnight | light
  'display.accent': '#e8eaed',
  'display.font': 'Rajdhani',
  'display.fontScale': 1,
  'display.iconShape': 'squircle',  // squircle | circle | rounded | teardrop
  'display.iconStyle': 'gloss',     // gloss | flat | mono
  'display.wallpaper': 'aurora',    // static: aurora | topo | wire | rain | carbon | black
  'display.wallType': 'static',     // static | live | gradient | solid
  'display.liveWall': 'aurora',     // particle fields: koi | silk | abyss | bloom | nebula | galaxy | vortex | shoal (GPU simulations); canvas: aurora | warp | rain | horizon | embers | plexus
  'display.saverSim': 'all',        // Particle simulation saver: all (cycle) | koi | silk | abyss | bloom | nebula | galaxy | vortex | shoal
  'display.wallGrad': '#0f2027,#2c5364,160',
  'display.wallColor': '#0b0c10',
  'display.themePack': '',          // id of the applied Play Store theme pack ('' = none)
  'display.homeStage': true,        // cinematic 3D car as the first home page
  'display.homeCinematic': true,    // director camera (false = slow turntable)
  'display.brightness': 0.9,
  'display.animations': true,
  'display.gridCols': 8,
  'display.showLabels': true,
  'display.saver': 'showroom',      // particles | showroom | cluster | clock
  'display.saverTimeout': 60,       // seconds idle before the screen saver starts (0 = never)
  'display.homeWidgets': true,      // compact widget strip above the app grid
  'system.clock24': true,
  'system.units': 'metric',         // metric | imperial
  'system.tempUnit': 'C',
  'system.dnd': false,
  'system.wifi': true,
  'system.bluetooth': true,
  'system.devFps': false,
  'system.renderer': 'auto',        // auto | webgpu | canvas
  'system.driverName': 'Driver',
  'system.gestures': true,
  'sound.ui': true,
  'sound.uiVolume': 0.5,
  'sound.master': 0.8,
  'sound.media': 0.7,
  'sound.comms': 0.8,
  'sound.alerts': 0.8,
  'notif.headsUp': true,
};

class SettingsImpl extends Emitter {
  constructor() { super(); this._v = { ...SETTING_DEFAULTS, ...Store.get('settings', {}) }; }
  get(k) { return this._v[k]; }
  set(k, v) { if (this._v[k] === v) return; this._v[k] = v; Store.set('settings', this._v); this.emit('change', k, v); this.emit('change:' + k, v); }
  all() { return { ...this._v }; }
  reset() { this._v = { ...SETTING_DEFAULTS }; Store.set('settings', this._v); for (const k in this._v) this.emit('change:' + k, this._v[k]); this.emit('change', '*'); }
}
export const Settings = new SettingsImpl();
