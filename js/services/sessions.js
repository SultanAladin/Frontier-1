// Sessions service — the "web" of Frontier: every hosted lobby / game session is a page addressable by a
// frontier:// URL. Hosts publish sessions with a title, banner, rules and a guestbook-style wall; players
// browse, search, bookmark and connect. In the C++ build this maps to the master-server session directory.
import { Emitter, Store } from '../core/store.js';
import { uid, pick, rnd, rndi, seeded } from '../core/util.js';
import { MAPS, MODES, PLAYERS } from './match.js';

export const REGIONS = [
  { id: 'eu-w', name: 'EU West', base: 18 }, { id: 'eu-c', name: 'EU Central', base: 26 }, { id: 'af-s', name: 'Africa South', base: 9 },
  { id: 'us-e', name: 'US East', base: 96 }, { id: 'us-w', name: 'US West', base: 160 }, { id: 'ap-se', name: 'Asia SE', base: 190 }, { id: 'sa-e', name: 'South America', base: 140 },
];
const HOSTS = ['Vortex', 'Kaida_R', 'Nightjar', 'Apex.Hunter', 'Drift_King', 'Saffron', 'Juno', 'Halcyon', 'Specter', 'Nova', 'Echo-7', 'Torque_Twin', 'pnair', 'gwhit', 'Kestrel', 'Zephyr'];
const TITLES = [
  ['Sunday Night Endurance', 'Long-form racing with mandatory pit stops. Clean racing only — dive-bombs get you kicked.', ['endurance', 'clean', 'pit-stops']],
  ['Drift Kings Arena', 'Tandem drift battles judged on line, angle and style. Bring your best tune.', ['drift', 'tandem', 'judged']],
  ['Rookie Friendly Lobby', 'New to Frontier? Learn the tracks with friendly racers, no ranked pressure.', ['casual', 'beginners', 'chill']],
  ['Ranked Qualifiers — Platinum+', 'Rating-gated qualifying sessions. Top 3 advance to the weekly final.', ['ranked', 'competitive', 'qualifier']],
  ['Neon Harbor Night Cruise', 'Cruise, chat and show off liveries at the harbor. Races start every 10 minutes.', ['cruise', 'liveries', 'social']],
  ['Elimination Mayhem', 'Last car each lap is out. 16 enter, one leaves.', ['elimination', 'chaos']],
  ['Time Attack Tuesday', 'Hot-lap leaderboard on Apex Ring. Best time wins 2 PXC.', ['time-attack', 'prize']],
  ['Team Pursuit League · Week 6', 'Official league night. Teams of four, relay format.', ['league', 'teams', 'official']],
  ['Gundam Skins Only 🤖', 'Mecha liveries only, everyone else spectates. Screenshots go to the Feed.', ['skins', 'themed', 'fun']],
  ['Dust Basin Rally Stages', 'Point-to-point rally with co-driver pace notes over Radio.', ['rally', 'comms', 'offroad']],
  ['Frostline Pass Hillclimb', 'Single-run hillclimb on ice. Studded tyres recommended.', ['hillclimb', 'ice']],
  ['Livery Contest + Race', 'Show your design, community vote, then race. Winner gets a featured shop slot.', ['contest', 'paint', 'vote']],
  ['Pro Practice — No Ghosting', 'Serious practice for league drivers. Full damage, real fuel.', ['practice', 'sim']],
  ['Midnight Lane Rush Party', 'Between races we play Glimmer Legends, Solitaire Royale and Lane Rush in the Game Center.', ['party', 'minigames']],
];
const RULES = [['Damage', ['Off', 'Visual', 'Full']], ['Assists', ['Any', 'ABS only', 'None']], ['Fuel', ['Off', '1×', '2×']], ['Tyre wear', ['Off', '1×', '3×']], ['Collisions', ['Ghost first lap', 'On', 'Off']], ['Weather', ['Clear', 'Dynamic', 'Rain']]];
const WALL = ['GG everyone!', 'Is there room for one more?', 'Host please restart, I lagged out', 'Best lobby on the server 🔥', 'What tune are people running?', 'First time here, hello!', 'Clean racing tonight, thanks all', 'Can we do one more round?', 'Who has the Apex Predator skin? Looks sick'];

function mkPlayers(r, n) {
  const pool = [...PLAYERS, 'madjones', 'lea.nor', 'jsmith', 'Kestrel', 'Ironclad', 'chlo', 'leom'];
  const out = [], used = new Set();
  while (out.length < n) { const name = pool[Math.floor(r() * pool.length)]; if (used.has(name)) { if (used.size >= pool.length) break; continue; } used.add(name); out.push({ name, rating: 1400 + Math.floor(r() * 900), ready: r() < 0.5, ping: 10 + Math.floor(r() * 90), car: pick(['GT-R Phantom', 'Vanta RS', 'Strada V12', 'Kite EV', 'Brute 4x4', 'Halo LM']) }); }
  return out;
}

class SessionsImpl extends Emitter {
  constructor() {
    super();
    this.bookmarks = Store.get('sessions.bookmarks', ['sunday-night-endurance', 'rookie-friendly-lobby']);
    this.history = Store.get('sessions.history', []);
    this.mine = Store.get('sessions.mine', []);           // sessions you host
    this.list = [];
    const r = seeded(Math.floor(Date.now() / 3600000));    // directory reshuffles hourly
    TITLES.forEach(([title, desc, tags], i) => this.list.push(this._make(r, title, desc, tags, HOSTS[i % HOSTS.length])));
    for (const s of this.mine) this.list.unshift({ ...s, players: s.players || [], mine: true });
    setInterval(() => this._tick(), 3000);
  }
  _make(r, title, desc, tags, host) {
    const slots = [8, 12, 16][Math.floor(r() * 3)], n = 1 + Math.floor(r() * (slots - 1)), reg = REGIONS[Math.floor(r() * REGIONS.length)];
    const mode = tags.includes('drift') ? 'Drift Battle' : tags.includes('elimination') ? 'Elimination' : tags.includes('time-attack') ? 'Time Attack' : tags.includes('teams') ? 'Team Pursuit' : 'Circuit Race';
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return {
      id: slug, slug, title, desc, tags, host, mode, map: MAPS[Math.floor(r() * MAPS.length)].id, region: reg.id, ping: reg.base + Math.floor(r() * 20),
      slots, players: mkPlayers(r, n), ranked: tags.includes('ranked') || tags.includes('league'), locked: r() < 0.15, status: r() < 0.3 ? 'racing' : 'open',
      startsIn: 30 + Math.floor(r() * 240), hue: Math.floor(r() * 360), rules: RULES.map(([k, v]) => [k, v[Math.floor(r() * v.length)]]),
      rating: (3.6 + r() * 1.4).toFixed(1), visits: 200 + Math.floor(r() * 20000), created: Date.now() - Math.floor(r() * 30) * 86400000,
      wall: [...Array(3 + Math.floor(r() * 4))].map((_, i) => ({ from: PLAYERS[Math.floor(r() * PLAYERS.length)], text: WALL[Math.floor(r() * WALL.length)], time: Date.now() - (i + 1) * Math.floor(r() * 40 + 5) * 60000 })),
    };
  }
  get(slug) { return this.list.find((s) => s.slug === slug); }
  url(s) { return `frontier://lobby/${s.slug}`; }
  search(q, f = {}) {
    q = (q || '').trim().toLowerCase();
    return this.list.filter((s) => (!q || s.title.toLowerCase().includes(q) || s.host.toLowerCase().includes(q) || s.tags.some((t) => t.includes(q)) || s.mode.toLowerCase().includes(q) || MAPS.find((m) => m.id === s.map).name.toLowerCase().includes(q))
      && (!f.mode || s.mode === f.mode) && (!f.region || s.region === f.region) && (!f.open || (s.status === 'open' && s.players.length < s.slots)) && (!f.ranked || s.ranked) && (!f.unlocked || !s.locked));
  }
  isBookmarked(slug) { return this.bookmarks.includes(slug); }
  toggleBookmark(slug) { this.bookmarks = this.isBookmarked(slug) ? this.bookmarks.filter((x) => x !== slug) : [...this.bookmarks, slug]; Store.set('sessions.bookmarks', this.bookmarks); this.emit('change'); }
  visit(url, title) { this.history = [{ url, title, at: Date.now() }, ...this.history.filter((x) => x.url !== url)].slice(0, 40); Store.set('sessions.history', this.history); }
  clearHistory() { this.history = []; Store.set('sessions.history', []); this.emit('change'); }
  host({ title, desc, mode, map, region, slots, ranked, locked, tags, rules }) {
    const slug = (title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'session') + '-' + uid().slice(0, 4);
    const s = { id: slug, slug, title, desc, tags: tags || [], host: 'You', mode, map, region, ping: REGIONS.find((r) => r.id === region).base, slots, players: [], ranked, locked, status: 'open', startsIn: 90, hue: rndi(0, 359), rules: rules || RULES.map(([k, v]) => [k, v[1]]), rating: '—', visits: 0, created: Date.now(), wall: [], mine: true };
    this.list.unshift(s); this.mine.unshift(s); this._saveMine(); this.emit('change'); return s;
  }
  close(slug) { this.list = this.list.filter((s) => s.slug !== slug); this.mine = this.mine.filter((s) => s.slug !== slug); this._saveMine(); this.emit('change'); }
  post(slug, text) { const s = this.get(slug); s.wall.unshift({ from: 'You', text, time: Date.now() }); if (s.mine) this._saveMine(); this.emit('change'); }
  _saveMine() { Store.set('sessions.mine', this.mine.map(({ players, wall, ...rest }) => ({ ...rest, wall: (wall || []).slice(0, 20) }))); }
  _tick() {
    for (const s of this.list) {
      s.startsIn = Math.max(0, s.startsIn - 3);
      if (s.startsIn === 0) { s.status = s.status === 'open' ? 'racing' : 'open'; s.startsIn = s.status === 'racing' ? rndi(120, 300) : rndi(60, 240); }
      if (Math.random() < 0.15 && s.players.length < s.slots) s.players.push(mkPlayers(Math.random, 1)[0]);
      else if (Math.random() < 0.08 && s.players.length > 1 && !s.mine) s.players.splice(rndi(0, s.players.length - 1), 1);
      s.players = s.players.filter((p, i, a) => a.findIndex((q) => q.name === p.name) === i);
      if (Math.random() < 0.02 && !s.mine) s.wall.unshift({ from: pick(PLAYERS), text: pick(WALL), time: Date.now() });
    }
    this.emit('tick');
  }
}
export const Sessions = new SessionsImpl();
