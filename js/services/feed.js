// Social feed service: posts, likes, comments, polls, live events. Persists the user's own activity.
import { Emitter, Store } from '../core/store.js';
import { pick, rndi, uid, seeded } from '../core/util.js';
import { PLAYERS, MAPS, MODES } from './match.js';

const TEXTS = [
  'Finally cracked a sub-1:40 on Apex Ring. The trick is staying flat through the kink at T7. #timeattack',
  'New livery drop for the season. Satin black with ember stripes — thoughts? #paintshop',
  'Running AWD with 30/70 split feels so much more planted on Frostline. Stiffen that rear ARB. #setup',
  'Anyone else think the new Neon Harbor layout is the best map in rotation?',
  'Looking for two more for a team pursuit squad tonight, PM me. #lfg',
  'Pro tip: drop tyre pressure 0.1 bar on the rears for Dust Basin. Thank me later. #setup',
  'That last-lap overtake in the finals... still shaking. GG everyone.',
  'Manual gearbox gang where you at? Shifting at 7.2k is the sweet spot. #gearbox',
  'Lane Rush high score: 48,200. Come at me. #gamecenter',
  'Patch notes are out: new drift scoring, comms noise suppression and a fresh paint finish. #news',
];
const COMMENTS = ['Clean!', 'What diff settings?', 'Insane run 🔥', 'GG!', 'Teach me your ways', 'Gonna try this tonight', 'Saved this setup', 'That livery is fire', 'Not bad for a Tuesday', 'See you on track'];

function seedPosts() {
  const r = seeded(42); const now = Date.now(); const posts = [];
  posts.push({ id: 'p-news', type: 'news', author: 'Frontier Official', verified: true, text: 'Season 4 "Ignition" is live — 2 new circuits, ranked team pursuit and the Chrome paint finish. Season pass rewards unlock as you race.', tags: ['news', 'season4'], t: now - 1000 * 60 * 18, likes: 4210, comments: [], art: 'season' });
  posts.push({ id: 'p-event', type: 'event', author: 'Race Control', verified: true, text: 'Ranked Circuit Race on Canyon Circuit — lobbies are filling now.', map: 'canyon', mode: 'Circuit Race', t: now - 1000 * 60 * 6, likes: 312, comments: [] });
  for (let i = 0; i < 12; i++) {
    const kind = r();
    const author = PLAYERS[Math.floor(r() * PLAYERS.length)];
    const t = now - Math.floor(r() * 1000 * 60 * 60 * 30) - 1000 * 60 * 30;
    if (kind < 0.25) {
      const map = MAPS[Math.floor(r() * MAPS.length)];
      const field = [...PLAYERS].sort(() => r() - 0.5).slice(0, 6);
      posts.push({ id: 'p' + i, type: 'result', author, text: `Podium finish on ${map.name}!`, map: map.name, mode: MODES[Math.floor(r() * MODES.length)], field, t, likes: Math.floor(r() * 400), comments: [] });
    } else if (kind < 0.4) {
      posts.push({ id: 'p' + i, type: 'poll', author, text: 'Best drivetrain for Frostline Pass?', options: [{ l: 'AWD', v: 120 + Math.floor(r() * 80) }, { l: 'RWD', v: 60 + Math.floor(r() * 80) }, { l: 'FWD', v: 10 + Math.floor(r() * 30) }], t, likes: Math.floor(r() * 200), comments: [] });
    } else if (kind < 0.62) {
      posts.push({ id: 'p' + i, type: 'clip', author, text: pick(['Watch this send through the esses', 'Photo finish. 0.004s.', 'Drift chain x14 on Dust Basin', 'Overtake of the week?']), art: 'clip', hue: Math.floor(r() * 360), dur: `0:${String(10 + Math.floor(r() * 40))}`, t, likes: Math.floor(r() * 2000), comments: [] });
    } else {
      posts.push({ id: 'p' + i, type: 'text', author, text: TEXTS[Math.floor(r() * TEXTS.length)], t, likes: Math.floor(r() * 300), comments: [] });
    }
  }
  posts.forEach((p) => { const n = Math.floor(r() * 4); for (let k = 0; k < n; k++) p.comments.push({ id: uid(), author: PLAYERS[Math.floor(r() * PLAYERS.length)], text: COMMENTS[Math.floor(r() * COMMENTS.length)], t: p.t + 60000 * (k + 1) }); });
  return posts.sort((a, b) => b.t - a.t);
}

class FeedImpl extends Emitter {
  constructor() {
    super();
    this.mine = Store.get('feed.mine', []);
    this.liked = new Set(Store.get('feed.liked', []));
    this.saved = new Set(Store.get('feed.saved', []));
    this.votes = Store.get('feed.votes', {});
    this.myComments = Store.get('feed.comments', {});
    this.posts = [...this.mine, ...seedPosts()];
    for (const p of this.posts) for (const c of this.myComments[p.id] || []) p.comments.push(c);
    this.pending = [];
    setInterval(() => this._generate(), 28000);
  }
  _persist() { Store.set('feed.liked', [...this.liked]); Store.set('feed.saved', [...this.saved]); Store.set('feed.votes', this.votes); Store.set('feed.mine', this.mine); Store.set('feed.comments', this.myComments); }
  get latest() { return this.posts[0]; }
  like(p) { if (this.liked.has(p.id)) { this.liked.delete(p.id); p.likes--; } else { this.liked.add(p.id); p.likes++; } this._persist(); this.emit('update', p); }
  save(p) { this.saved.has(p.id) ? this.saved.delete(p.id) : this.saved.add(p.id); this._persist(); this.emit('update', p); }
  vote(p, i) { if (this.votes[p.id] != null) return; this.votes[p.id] = i; p.options[i].v++; this._persist(); this.emit('update', p); }
  comment(p, text) { const c = { id: uid(), author: 'You', text, t: Date.now() }; p.comments.push(c); (this.myComments[p.id] ||= []).push(c); this._persist(); this.emit('update', p); }
  post(text, extra = {}) {
    const p = { id: 'm' + uid(), type: extra.type || 'text', author: 'You', text, t: Date.now(), likes: 0, comments: [], tags: (text.match(/#\w+/g) || []).map((s) => s.slice(1)), ...extra };
    this.mine.unshift(p); this.posts.unshift(p); this._persist(); this.emit('posted', p); this.emit('change');
    return p;
  }
  remove(p) { this.mine = this.mine.filter((x) => x.id !== p.id); this.posts = this.posts.filter((x) => x.id !== p.id); this._persist(); this.emit('change'); }
  flushPending() { this.posts = [...this.pending, ...this.posts]; this.pending = []; this.emit('change'); }
  _generate() {
    const p = { id: 'g' + uid(), type: 'text', author: pick(PLAYERS), text: pick(TEXTS), t: Date.now(), likes: rndi(0, 30), comments: [] };
    this.pending.unshift(p); this.emit('pending', this.pending.length);
  }
  postResult(res) {
    const p = { id: 'r' + uid(), type: 'result', author: 'You', text: res.pos <= 3 ? `P${res.pos} on ${res.map}! 🏆` : `Finished P${res.pos} on ${res.map}.`, map: res.map, mode: res.mode, field: res.field, time: res.time, t: Date.now(), likes: 0, comments: [] };
    this.mine.unshift(p); this.posts.unshift(p); this._persist(); this.emit('change');
  }
}
export const Feed = new FeedImpl();
