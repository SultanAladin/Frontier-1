// Matchmaking service — the shared lobby/queue state used by Game Center, Home widget, status bar & Feed.
// C++ port: MatchService fed by the game server's lobby replication.
import { Emitter, Store } from '../core/store.js';
import { pick, rndi, rnd } from '../core/util.js';

export const MAPS = [
  { id: 'canyon', name: 'Canyon Circuit', len: '5.8 km', hue: 24 },
  { id: 'harbor', name: 'Neon Harbor', len: '4.2 km', hue: 190 },
  { id: 'dust', name: 'Dust Basin', len: '7.1 km', hue: 40 },
  { id: 'frost', name: 'Frostline Pass', len: '6.4 km', hue: 205 },
  { id: 'apex', name: 'Apex Ring', len: '3.9 km', hue: 330 },
];
export const MODES = ['Circuit Race', 'Elimination', 'Time Attack', 'Drift Battle', 'Team Pursuit'];
export const PLAYERS = ['Vortex', 'Kaida_R', 'Nightjar', 'Torque_Twin', 'Mirage', 'Apex.Hunter', 'Rook', 'Saffron', 'Blitz', 'Echo-7', 'Halcyon', 'Drift_King', 'Juno', 'Specter', 'Nova', 'Ironclad', 'Zephyr', 'Kestrel'];
const CARS = ['GT-R Phantom', 'Vanta RS', 'Strada V12', 'Kite EV', 'Brute 4x4', 'Halo LM'];

class MatchImpl extends Emitter {
  constructor() {
    super();
    this.phase = 'idle'; // idle | searching | lobby | readycheck | launching | ingame
    this.map = MAPS[0]; this.mode = MODES[0];
    this.players = []; this.slots = 8; this.ready = false;
    this.endsAt = 0; this.searchStart = 0;
    this.profile = Store.get('match.profile', { name: 'You', level: 23, xp: 6420, xpNext: 8000, rank: 'Platinum II', wins: 41, races: 128, rating: 1874 });
    this.history = Store.get('match.history', []);
    setInterval(() => this._tick(), 1000);
  }
  get secondsLeft() { return Math.max(0, Math.round((this.endsAt - Date.now()) / 1000)); }
  get filled() { return this.players.length + 1; }

  queue(mode, mapId) {
    if (mode) this.mode = mode;
    this.map = MAPS.find((m) => m.id === mapId) || pick(MAPS);
    this.session = null; this.slots = 8; this.phase = 'searching'; this.searchStart = Date.now(); this.players = []; this.ready = false;
    this.endsAt = Date.now() + rndi(5, 9) * 1000;
    this.emit('change');
  }
  /** Join a specific hosted session (from the Lobbies browser / a chat invite). */
  joinSession(sess) {
    this.session = sess.id; this.mode = sess.mode; this.map = MAPS.find((m) => m.id === sess.map) || this.map; this.slots = sess.slots;
    this.players = sess.players.filter((p) => p.name !== this.profile.name).slice(0, sess.slots - 1).map((p) => ({ name: p.name, car: p.car || pick(CARS), rating: p.rating || rndi(1500, 2300), ready: !!p.ready, ping: p.ping || rndi(12, 80) }));
    this.phase = 'lobby'; this.ready = false; this.endsAt = Date.now() + Math.max(20, sess.startsIn || 60) * 1000;
    this.emit('found'); this.emit('change');
  }
  leave() { this.session = null; this.phase = 'idle'; this.players = []; this.ready = false; this.emit('change'); }
  setReady(v) { this.ready = v; this.emit('change'); }
  accept() { if (this.phase !== 'readycheck') return; this.phase = 'launching'; this.endsAt = Date.now() + 6000; this.emit('change'); }
  decline() { this.phase = 'idle'; this.players = []; this.emit('change'); this.emit('declined'); }

  _tick() {
    const now = Date.now();
    if (this.phase === 'searching') {
      if (now >= this.endsAt) { this.phase = 'lobby'; this.endsAt = now + 75000; this._addPlayers(rndi(2, 4)); this.emit('found'); }
    } else if (this.phase === 'lobby') {
      if (this.players.length < this.slots - 1 && Math.random() < 0.18) this._addPlayers(1);
      this.players.forEach((p) => { if (!p.ready && Math.random() < 0.08) p.ready = true; });
      if (Math.random() < 0.04 && this.players.length > 3) { this.players.splice(rndi(0, this.players.length - 1), 1); }
      if (now >= this.endsAt) {
        while (this.players.length < this.slots - 1) this._addPlayers(1);
        this.phase = 'readycheck'; this.endsAt = now + 15000; this.emit('readycheck');
      }
    } else if (this.phase === 'readycheck') {
      if (now >= this.endsAt) { if (this.ready) this.accept(); else this.decline(); }
    } else if (this.phase === 'launching') {
      if (now >= this.endsAt) { this.phase = 'ingame'; this.endsAt = now + 25000; this.emit('launched'); }
    } else if (this.phase === 'ingame') {
      if (now >= this.endsAt) this._finish();
    }
    this.emit('change');
  }
  _addPlayers(n) {
    for (let i = 0; i < n; i++) {
      const used = new Set(this.players.map((p) => p.name));
      const name = PLAYERS.find((p) => !used.has(p) && Math.random() < 0.3) || PLAYERS.find((p) => !used.has(p));
      this.players.push({ name, car: pick(CARS), rating: rndi(1500, 2300), ready: Math.random() < 0.3, ping: rndi(12, 80) });
    }
  }
  _finish() {
    const pos = rndi(1, this.slots);
    const field = [...this.players.map((p) => p.name)];
    field.splice(pos - 1, 0, this.profile.name);
    const res = { id: Date.now(), map: this.map.name, mode: this.mode, pos, of: this.slots, time: `${rndi(3, 6)}:${String(rndi(0, 59)).padStart(2, '0')}.${rndi(100, 999)}`, xp: Math.round((this.slots - pos + 1) * 110 + rnd(40)), field, at: Date.now() };
    this.history.unshift(res); this.history = this.history.slice(0, 20);
    const p = this.profile; p.races++; if (pos === 1) p.wins++; p.xp += res.xp; p.rating += Math.round((this.slots / 2 - pos) * 6);
    while (p.xp >= p.xpNext) { p.xp -= p.xpNext; p.level++; p.xpNext = Math.round(p.xpNext * 1.08); }
    Store.set('match.profile', p); Store.set('match.history', this.history);
    this.phase = 'idle'; this.players = []; this.ready = false;
    this.emit('finished', res);
  }
}
export const Match = new MatchImpl();
