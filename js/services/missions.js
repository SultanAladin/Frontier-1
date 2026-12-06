// Missions service — daily & weekly objectives that pay out PixelCoin, Credits and materials.
// Progress is tracked system-wide from service events (works while the Missions app is closed).
// Also pays race prize money into the Wallet after each match. Store keys: missions.state.
// C++ port: MissionService subscribing to the same service signals; mission tables come from the backend.
import { Store, Emitter, Bus } from '../core/store.js';
import { seeded } from '../core/util.js';
import { OS } from '../core/os.js';
import { Vehicle } from '../core/vehicle.js';
import { Match } from './match.js';
import { Comms } from './comms.js';
import { Feed } from './feed.js';
import { Wallet, fmtAmt } from './wallet.js';

/** Mission templates. `ev` = tracked event, `n` = target count, `rw` = reward. */
const POOL = [
  { id: 'race2', ev: 'race', n: 2, title: 'Paddock regular', desc: 'Finish 2 matches', icon: 'flag', rw: { CR: 120 } },
  { id: 'podium', ev: 'podium', n: 1, title: 'Podium finish', desc: 'Finish a match in the top 3', icon: 'trophy', rw: { PXC: 0.35 } },
  { id: 'trade', ev: 'trade', n: 2, title: 'Market maker', desc: 'Make 2 trades in Exchange', icon: 'refresh', rw: { NTR: 3 } },
  { id: 'paint', ev: 'paint', n: 1, title: 'Fresh coat', desc: 'Apply a paint job in the Paint shop', icon: 'brush', rw: { CR: 40, FX: 20 } },
  { id: 'comms3', ev: 'comms', n: 3, title: 'Team player', desc: 'Send 3 messages or transmissions on Radio', icon: 'headset', rw: { CR: 60 } },
  { id: 'like3', ev: 'like', n: 3, title: 'Social driver', desc: 'Like 3 posts in Feed', icon: 'heart', rw: { CR: 30 } },
  { id: 'tune', ev: 'tune', n: 1, title: 'Setup sheet', desc: 'Change your setup in Configurator', icon: 'sliders', rw: { CLEAR: 1 } },
  { id: 'refuel', ev: 'refuel', n: 1, title: 'Box, box', desc: 'Refuel your vehicle', icon: 'fuel', rw: { FUEL: 10 } },
  { id: 'drive5', ev: 'km', n: 5, title: 'Shakedown', desc: 'Drive 5 km', icon: 'car', rw: { CR: 80 } },
];
const WEEKLY = [
  { id: 'w-race', ev: 'race', n: 10, title: 'Season grind', desc: 'Finish 10 matches this week', icon: 'flag', rw: { PXC: 1.5 } },
  { id: 'w-win', ev: 'win', n: 2, title: 'Top step', desc: 'Win 2 matches this week', icon: 'trophy', rw: { CR: 600, CHROME: 2 } },
  { id: 'w-trade', ev: 'trade', n: 8, title: 'Whale watching', desc: 'Make 8 trades this week', icon: 'refresh', rw: { PXC: 0.6 } },
];
const PRIZE = [0, 260, 180, 130, 90, 70, 55, 45, 40]; // race prize money (CR) by finishing position

const dayKey = () => Math.floor(Date.now() / 864e5);
const weekKey = () => Math.floor((Date.now() / 864e5 + 3) / 7);
export const rewardStr = (rw) => Object.entries(rw).map(([id, v]) => '+' + fmtAmt(id, v)).join(' · ');

class MissionsImpl extends Emitter {
  constructor() {
    super();
    this.s = Store.get('missions.state', null);
    this._roll();
    // ---- event wiring ----
    Match.on('finished', (r) => {
      this.track('race'); if (r.pos <= 3) this.track('podium'); if (r.pos === 1) this.track('win');
      const prize = PRIZE[r.pos] ?? 30;
      Wallet.credit('CR', prize, `Race prize · P${r.pos} at ${r.map}`, 'earn');
    });
    Wallet.on('tx', (tx) => { if (tx.type === 'convert') this.track('trade'); if (tx.type === 'refuel') this.track('refuel'); });
    Vehicle.on('paint', () => this.track('paint'));
    Vehicle.on('config', () => this.track('tune'));
    Comms.on('message', (m) => { if (m.me) this.track('comms'); });
    Feed.on('update', (p) => { if (Feed.liked.has(p.id) && !this.s.liked.includes(p.id)) { this.s.liked.push(p.id); this.track('like'); } });
    let odo = Vehicle.s.odo;
    Vehicle.on('state', (s) => { const d = s.odo - odo; if (d >= 0.1) { odo = s.odo; this.track('km', d); } else if (d < 0) odo = s.odo; });
  }
  _roll() {
    const d = dayKey(), w = weekKey();
    if (this.s && this.s.day === d && this.s.week === w) return; // nothing to roll (no save → no change event)
    if (!this.s) this.s = { day: -1, week: -1, daily: [], weekly: [], liked: [], streak: 0 };
    if (this.s.day !== d) {
      const r = seeded(d * 13 + 7), pool = [...POOL];
      const pick = []; while (pick.length < 4) pick.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
      this.s.daily = pick.map((m) => ({ id: m.id, p: 0, claimed: false }));
      this.s.day = d; this.s.liked = [];
    }
    if (this.s.week !== w) { this.s.weekly = WEEKLY.map((m) => ({ id: m.id, p: 0, claimed: false })); this.s.week = w; }
    this._save();
  }
  _save() { Store.set('missions.state', this.s); this.emit('change'); }
  def(id) { return POOL.find((m) => m.id === id) || WEEKLY.find((m) => m.id === id); }
  get daily() { this._roll(); return this.s.daily.map((x) => ({ ...this.def(x.id), ...x })); }
  get weekly() { this._roll(); return this.s.weekly.map((x) => ({ ...this.def(x.id), ...x })); }
  get claimable() { return [...this.daily, ...this.weekly].filter((m) => m.p >= m.n && !m.claimed).length; }
  track(ev, amt = 1) {
    this._roll();
    let changed = false;
    for (const x of [...this.s.daily, ...this.s.weekly]) {
      const m = this.def(x.id); if (m.ev !== ev || x.p >= m.n) continue;
      x.p = Math.min(m.n, x.p + amt); changed = true;
      if (x.p >= m.n) OS.notify({ app: 'missions', title: `Mission complete · ${m.title}`, text: `Claim ${rewardStr(m.rw)}`, silent: false });
    }
    if (changed) this._save();
  }
  claim(id) {
    const x = [...this.s.daily, ...this.s.weekly].find((y) => y.id === id); const m = x && this.def(id);
    if (!m || x.claimed || x.p < m.n) return null;
    x.claimed = true;
    for (const [aid, v] of Object.entries(m.rw)) Wallet.credit(aid, v, `Mission · ${m.title}`, 'earn');
    if (this.s.daily.every((y) => y.claimed)) this.s.streak = (this.s.streak || 0) + 1;
    this._save(); Bus.emit('missions:claimed', id);
    return m;
  }
  /** Seconds until the daily missions roll over. */
  get resetsIn() { return Math.round(((dayKey() + 1) * 864e5 - Date.now()) / 1000); }
}

export const Missions = new MissionsImpl();
