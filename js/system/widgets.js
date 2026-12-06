// Home widgets — the catalogue the user picks from (Home › Widgets, or Settings › Display › Home).
// Each widget: { name, desc, icon, color, mount(card, own) } — mount fills `card` and registers
// cleanups through own(fn) (subscriptions, timers), so widgets can be added/removed at runtime.
// Persisted order: frontier.home.widgets (array of ids). Default = none: home shows only the car.
// C++ port: HomeWidget interface + registry; same ids.
import { OS } from '../core/os.js';
import { h, esc, $, timeAgo, clamp } from '../core/util.js';
import { icon, appIcon } from '../core/icons.js';
import { avatar } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Vehicle } from '../core/vehicle.js';
import { Match } from '../services/match.js';
import { Comms } from '../services/comms.js';
import { Feed } from '../services/feed.js';
import { Wallet, fmtAmt } from '../services/wallet.js';
import { Lighting, SETS } from '../services/lighting.js';
import { Screensaver } from './screensaver.js';
import { tempStr } from './shell.js';

export const DEFAULT_WIDGETS = [];
export const SUGGESTED = ['vehicle', 'match', 'wallet'];
export const CAMERA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="14" height="12" rx="3"/><path d="M16 10l6-3v10l-6-3z"/></svg>';

const every = (own, ms, fn) => { fn(); const t = setInterval(fn, ms); own(() => clearInterval(t)); };

export const WIDGETS = {
  vehicle: {
    name: 'Vehicle status', desc: 'Fuel, range and tyre pressures', icon: 'car', color: '#2ee6d6',
    mount(c, own) {
      const upd = () => {
        const s = Vehicle.s, low = s.tires.some((t) => t.p < 2.1);
        c.innerHTML = `<div class="hs-ic" style="--c:#2ee6d6">${icon('car')}</div><div class="grow"><div class="row"><b>${Vehicle.rangeKm ?? '—'} km</b>${low ? '<span class="tag live">TYRE</span>' : '<span class="tag ok">OK</span>'}</div><small>Fuel ${Math.round(s.fuel * 100)}% · ${s.tires.map((t) => t.p.toFixed(1)).join(' · ')} bar</small><div class="hs-bar"><i style="width:${s.fuel * 100}%"></i></div></div>`;
      };
      every(own, 3000, upd); c.onclick = () => OS.launch('vehicle', null, c);
    },
  },
  match: {
    name: 'Matchmaking', desc: 'Find a match, lobby countdown', icon: 'flag', color: '#ff6a1a',
    mount(c, own) {
      const upd = () => {
        const ph = Match.phase;
        const slots = Array.from({ length: Match.slots }, (_, i) => `<i class="${i < Match.filled && ph !== 'idle' && ph !== 'searching' ? 'on' : ''}"></i>`).join('');
        let main, sub;
        if (ph === 'idle') { main = 'Find a match'; sub = 'Game Center'; }
        else if (ph === 'searching') { main = 'Searching…'; sub = Match.mode; }
        else if (ph === 'lobby') { main = `${String(Math.floor(Match.secondsLeft / 60)).padStart(2, '0')}:${String(Match.secondsLeft % 60).padStart(2, '0')}`; sub = `${Match.map.name} · lobby`; }
        else if (ph === 'readycheck') { main = 'Match ready!'; sub = 'Tap to accept'; }
        else if (ph === 'launching') { main = 'Launching…'; sub = Match.map.name; }
        else { main = 'In match'; sub = Match.map.name; }
        c.innerHTML = `<div class="hs-ic" style="--c:#ff6a1a">${icon('flag')}</div><div class="grow"><div class="row"><b class="ellipsis">${main}</b>${ph !== 'idle' ? '<span class="tag accent">LIVE</span>' : ''}</div><small class="ellipsis">${esc(sub)}</small><div class="w-slots">${slots}</div></div>`;
      };
      upd(); own(Match.on('change', upd));
      c.onclick = () => { if (Match.phase === 'idle') Match.queue(); OS.launch('gamecenter', null, c); };
    },
  },
  comms: {
    name: 'Team comms', desc: 'Channel, who is talking', icon: 'headset', color: '#22d3ee',
    mount(c, own) {
      const upd = () => {
        const ch = Comms.channel(), sp = Comms.speaking && Comms.speaking.ch === ch.id ? Comms.speaking.member : null;
        c.innerHTML = `<div class="hs-ic" style="--c:#22d3ee">${icon('headset')}</div><div class="grow"><div class="row"><b class="ellipsis">${esc(ch.name)}</b>${Comms.transmitting ? '<span class="tag live">TX</span>' : sp ? '<span class="tag ok">RX</span>' : ''}</div><small class="ellipsis">${sp ? `${esc(sp.name)} speaking…` : `${ch.freq} · ${ch.members.filter((m) => m.online).length} online`}</small><div class="talkers"></div></div>`;
        const tk = $(c, '.talkers'); ch.members.slice(0, 5).forEach((m) => { const a = avatar(m.name, 30); if (m.speaking) a.classList.add('speaking'); if (!m.online) a.style.opacity = 0.35; tk.append(a); });
      };
      upd(); own(Comms.on('change', upd)); c.classList.add('hs-comms');
      c.onclick = () => OS.launch('radio', null, c);
    },
  },
  wallet: {
    name: 'Wallet', desc: 'Credits balance, daily bonus', icon: 'coin', color: '#e8b04a',
    mount(c, own) {
      const upd = () => {
        c.innerHTML = `<div class="hs-ic" style="--c:#e8b04a">${icon('coin')}</div><div class="grow"><div class="row"><b class="num">${fmtAmt('CR', Wallet.balance('CR'))}</b>${Wallet.dailyAvailable ? '<span class="tag accent">BONUS</span>' : ''}</div><small class="ellipsis">${fmtAmt('PXC', Wallet.balance('PXC'))} · ${fmtAmt('NTR', Wallet.balance('NTR'))} · fixed rates</small></div>`;
      };
      upd(); own(Wallet.on('change', upd));
      c.onclick = () => OS.launch('exchange', null, c);
    },
  },
  feed: {
    name: 'Feed', desc: 'Latest post from your crew', icon: 'comment', color: '#8b5cf6',
    mount(c, own) {
      const upd = () => {
        const p = Feed.latest; if (!p) return;
        c.innerHTML = ''; c.append(avatar(p.author, 48));
        c.append(h('div.grow', { html: `<div class="row"><b>${esc(p.author)}</b><span class="faint">· ${timeAgo(p.t)}</span>${Feed.pending.length ? `<span class="tag accent">${Feed.pending.length} new</span>` : ''}</div><small class="hs-txt">${esc(p.text)}</small>` }));
      };
      upd(); own(Feed.on('change', upd)); own(Feed.on('pending', upd)); every(own, 30000, upd);
      c.onclick = () => OS.launch('feed', null, c);
    },
  },
  climate: {
    name: 'Climate', desc: 'Cabin temperature −/+', icon: 'thermo', color: '#ff4d6d',
    mount(c, own) {
      const upd = () => {
        const s = Vehicle.s;
        c.innerHTML = `<div class="hs-ic" style="--c:#ff4d6d">${icon('thermo')}</div><div class="grow"><b class="num">${tempStr(s.cabinL).replace('C', '')} · ${tempStr(s.cabinR).replace('C', '')}</b><small>Outside ${tempStr(s.outside)}${s.sync ? ' · sync' : ''}</small></div>`;
        const m = h('button.icon-btn.ghost', { html: icon('minus') }), p = h('button.icon-btn.ghost', { html: icon('plus') });
        const step = (d) => (e) => { e.stopPropagation(); Sound.tick(); s.cabinL = clamp(s.cabinL + d, 16, 30); if (s.sync) s.cabinR = s.cabinL; Vehicle.emit('climate'); };
        m.onclick = step(-0.5); p.onclick = step(0.5); c.append(m, p);
      };
      upd(); own(Vehicle.on('climate', upd));
      c.onclick = () => OS.launch('vehicle', null, c);
    },
  },
  lighting: {
    name: 'Ambient light', desc: 'Interior lighting on/off & set', icon: 'light', color: '#ff2bd6',
    mount(c, own) {
      const upd = () => {
        const s = Lighting.s, set = SETS.find((x) => x.id === s.set);
        const grad = Object.values(s.zones).map((z) => z.color).join(',');
        c.innerHTML = `<div class="hs-ic" style="--c:#ff2bd6">${icon('light')}</div><div class="grow"><div class="row"><b class="ellipsis">${set ? esc(set.name) : 'Custom'}</b></div><small>${s.on ? `${Math.round(s.brightness * 100)}% · ${s.fx}` : 'Off'}</small><div class="hs-lbar" style="background:linear-gradient(90deg,${grad});opacity:${s.on ? 1 : 0.25}"></div></div>`;
        const t = h('button.icon-btn.ghost' + (s.on ? '.on' : ''), { html: icon('power') });
        t.onclick = (e) => { e.stopPropagation(); Sound.tick(); Lighting.set('on', !s.on); };
        c.append(t);
      };
      upd(); own(Lighting.on('change', upd));
      c.onclick = () => OS.launch('lighting', null, c);
    },
  },
  apps: {
    name: 'Quick apps', desc: 'Four favourite shortcuts', icon: 'apps', color: '#9aa3b2',
    mount(c) {
      c.classList.add('hs-apps');
      for (const id of ['navigation', 'messaging', 'paint', 'gamecenter']) {
        const def = OS.app(id); if (!def) continue;
        const b = h('button.hs-app', { html: `${appIcon(def, 64)}<span>${esc(def.name)}</span>` });
        b.onclick = (e) => { e.stopPropagation(); OS.launch(id, null, b); };
        c.append(b);
      }
    },
  },
  saver: {
    name: 'Screen saver', desc: 'Start the dashboard saver', icon: 'moon', color: '#6d7cff',
    mount(c) {
      c.innerHTML = `<div class="hs-ic" style="--c:#6d7cff">${icon('moon')}</div><div class="grow"><b>Screen saver</b><small>Dashboard, showroom, hologram…</small></div>`;
      c.onclick = () => Screensaver.start();
    },
  },
};
