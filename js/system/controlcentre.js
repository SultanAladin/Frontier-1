// Control Centre — Android-style pull-down panel (replaces the classic notification shade).
// Left: grouped smart tiles (tabs with counts, icon circle, ↗ deep-link, title, status, mint toggle pill,
// thermostat −/+), brightness & volume pills. Right: an Activity timeline — unread Messaging+
// conversations (inline reply) and system notifications, newest first, grouped runs collapse.
// C++ port: ControlCentre widget; tiles are data-driven (TILES table) so the native build can mirror them.
import { OS } from '../core/os.js';
import { Settings, Store } from '../core/store.js';
import { h, esc, $, $$, clamp, onDrag } from '../core/util.js';
import { icon } from '../core/icons.js';
import { Sound } from '../core/sound.js';
import { toast } from '../core/ui.js';
import { Vehicle } from '../core/vehicle.js';
import { Comms } from '../services/comms.js';
import { Contacts } from '../services/contacts.js';
import { powerMenu, screenClean, clockStr } from './shell.js';

const S = Settings;
const CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const TL_COLORS = { messaging: '#4a9ff0', store: '#6fd352', settings: '#6fd352', gamecenter: '#ef4a3c', lobbies: '#ef4a3c', radio: '#ef4a3c', navigation: '#4a9ff0', vehicle: '#ef4a3c', exchange: '#f2c434', missions: '#f2c434', pitcrew: '#f2c434', paint: '#b77cf5', lighting: '#b77cf5', magazines: '#f2c434', feed: '#4a9ff0', _: '#8e8e93' };
const clip = (t, n) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
/** NOW / 11 M / 2 H / 3 D — timeline style relative time. */
const tlAgo = (t) => { const s = (Date.now() - t) / 1000; return s < 60 ? 'NOW' : s < 3600 ? `${Math.floor(s / 60)} M` : s < 86400 ? `${Math.floor(s / 3600)} H` : `${Math.floor(s / 86400)} D`; };
/** Emphasise the subject of a notification title: an existing “quoted” part, else the app name. */
function quoteTitle(title, appName) {
  const t = esc(title || '');
  const q = t.replace(/[“"]([^”"]+)[”"]/, '“<b><i>$1</i></b>”');
  if (q !== t) return q;
  const m = t.match(/^(.*?)( installed| updated| is ready| ready| unlocked| complete| completed| claimed| received)(.*)$/i);
  if (m && m[1]) return `“<b><i>${m[1]}</i></b>”${m[2]}${m[3]}`;
  return `${t} <span class="tl-from">in “<b><i>${esc(appName)}</i></b>”</span>`;
}
const st = (k, d) => Store.get('cc.' + k, d), sst = (k, v) => Store.set('cc.' + k, v);
const tempTxt = (c) => (S.get('system.tempUnit') === 'F' ? `${Math.round(c * 9 / 5 + 32)}°F` : `${c.toFixed(1)}°`);

/** Tile table. kind: 'toggle' | 'stepper' | 'link'. `go` = deep-link for the ↗ button. */
const TILES = {
  wifi: { ic: 'wifi', t: 'Wi-Fi', kind: 'toggle', on: () => S.get('system.wifi'), set: (v) => S.set('system.wifi', v), sub: (on) => (on ? 'On · Frontier-Paddock' : 'Off'), go: ['settings', { page: 'network' }] },
  bt: { ic: 'bluetooth', t: 'Bluetooth', kind: 'toggle', on: () => S.get('system.bluetooth'), set: (v) => S.set('system.bluetooth', v), sub: (on) => (on ? 'On · 2 devices' : 'Off'), go: ['settings', { page: 'network' }] },
  hotspot: { ic: 'signal', t: 'Hotspot', kind: 'toggle', on: () => st('hotspot', false), set: (v) => sst('hotspot', v), sub: (on) => (on ? 'On · FRONTIER-27' : 'Off') },
  data: { ic: 'globe', t: 'Mobile data', kind: 'toggle', on: () => st('data', true), set: (v) => sst('data', v), sub: (on) => (on ? 'On · 5G · 82%' : 'Off') },
  thermo: { ic: 'thermo', t: 'Thermostat', kind: 'stepper', val: () => tempTxt(Vehicle.s.cabinL), step: (d) => { Vehicle.s.cabinL = clamp(Vehicle.s.cabinL + d * 0.5, 16, 30); if (Vehicle.s.sync) Vehicle.s.cabinR = Vehicle.s.cabinL; Vehicle.emit('climate'); } },
  ac: { ic: 'fan', t: 'Climate', kind: 'toggle', on: () => !!Vehicle.s.ac, set: (v) => { Vehicle.s.ac = v; Vehicle.emit('climate'); }, sub: (on) => (on ? `On · fan ${Vehicle.s.fan}` : 'Off') },
  seat: { ic: 'seat', t: 'Seat heating', kind: 'toggle', on: () => Vehicle.s.seatHeatL > 0, set: (v) => { Vehicle.s.seatHeatL = v ? Math.max(1, Vehicle.s.seatHeatL) : 0; Vehicle.emit('climate'); }, sub: (on) => (on ? `On · level ${Vehicle.s.seatHeatL}` : 'Off'), tap: () => { Vehicle.s.seatHeatL = (Vehicle.s.seatHeatL + 1) % 4; Vehicle.emit('climate'); } },
  ambient: { ic: 'light', t: 'Ambient light', kind: 'toggle', on: () => st('ambient', true), set: (v) => sst('ambient', v), sub: (on) => (on ? 'On · Accent' : 'Off') },
  mic: { ic: 'micoff', t: 'Mute mic', kind: 'toggle', on: () => Comms.micMuted, set: (v) => Comms.set('micMuted', v), sub: (on) => (on ? 'Muted' : 'Live'), go: ['radio'] },
  deafen: { ic: 'headset', t: 'Deafen comms', kind: 'toggle', on: () => Comms.deafened, set: (v) => Comms.set('deafened', v), sub: (on) => (on ? 'Deafened' : 'Listening'), go: ['radio'] },
  dnd: { ic: 'belloff', t: 'Do not disturb', kind: 'toggle', on: () => S.get('system.dnd'), set: (v) => S.set('system.dnd', v), sub: (on) => (on ? 'On · until off' : 'Off'), go: ['settings', { page: 'notifications' }] },
  team: { ic: 'wave', t: 'Team channel', kind: 'link', sub: () => { const c = Comms.channel(); return `${c.name} · ${c.freq}`; }, go: ['radio'] },
  light: { ic: 'sun', t: 'Light mode', kind: 'toggle', on: () => S.get('display.theme') === 'light', set: (v) => S.set('display.theme', v ? 'light' : 'carbon'), sub: (on) => (on ? 'On' : 'Off'), go: ['settings', { page: 'display' }] },
  saver: { ic: 'moon', t: 'Screen saver', kind: 'link', sub: () => 'Start now', go: () => { window.FrontierSaver?.start(); } },
  clean: { ic: 'eye', t: 'Screen clean', kind: 'link', sub: () => 'Lock touch 10 s', go: () => screenClean() },
  doors: { ic: 'lock', t: 'Doors', kind: 'toggle', on: () => Vehicle.s.locked, set: (v) => { Vehicle.set('locked', v); toast(v ? 'Doors locked' : 'Doors unlocked'); }, sub: (on) => (on ? 'Locked' : 'Unlocked'), go: ['vehicle'] },
  cam: { ic: 'eye', t: 'Dashcam', kind: 'link', sub: () => (st('dashcam', true) ? 'Recording' : 'Paused'), go: () => { sst('dashcam', !st('dashcam', true)); toast(st('dashcam', true) ? 'Dashcam recording' : 'Dashcam paused'); }, icon2: 'cam' },
  lights: { ic: 'light', t: 'Headlights', kind: 'toggle', on: () => Vehicle.s.lights !== 'off', set: (v) => Vehicle.set('lights', v ? 'auto' : 'off'), sub: (on) => (on ? `On · ${Vehicle.s.lights}` : 'Off'), go: ['vehicle'] },
  sentry: { ic: 'shield', t: 'Sentry mode', kind: 'toggle', on: () => st('sentry', false), set: (v) => sst('sentry', v), sub: (on) => (on ? 'Armed' : 'Off') },
};
const GROUPS = [
  { id: 'quick', name: 'Quick', tiles: ['wifi', 'thermo', 'bt', 'cam', 'dnd', 'doors', 'mic', 'light'] },
  { id: 'conn', name: 'Connectivity', tiles: ['wifi', 'bt', 'hotspot', 'data'] },
  { id: 'cabin', name: 'Cabin', tiles: ['thermo', 'ac', 'seat', 'ambient'] },
  { id: 'comms', name: 'Comms', tiles: ['mic', 'deafen', 'dnd', 'team'] },
  { id: 'vehicle', name: 'Vehicle', tiles: ['doors', 'cam', 'lights', 'sentry'] },
  { id: 'display', name: 'Display', tiles: ['light', 'saver', 'clean'] },
];
const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M9 7h8v8"/></svg>';
const CAM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/></svg>';

export const Shade = {
  el: null, scrim: null, isOpen: false, group: Store.get('cc.group', 'quick'), replyOpen: null,
  build() {
    const L = document.getElementById('shade-layer');
    this.scrim = h('div.shade-scrim'); this.el = h('div.shade.cc');
    L.append(this.scrim, this.el);
    this.scrim.onclick = () => this.close();
    this.render();
    const relist = () => this.isOpen && this.renderFeed();
    OS.on('notifications', relist);
    Contacts.on('change', relist);
    OS.on('closepanels', () => this.close());
    S.on('change', () => this.isOpen && this.renderTiles());
    Comms.on('change', () => this.isOpen && this.renderTiles());
    Vehicle.on('climate', () => this.isOpen && this.renderTiles());
    onDrag(this.el, { start: (p, e) => !e.target.closest('.slider,.notif,.tl-item,.tl-group,button,input,.cc-pill'), end: (p, d) => { if (d.dy < -60) this.close(); } });
  },
  render() {
    const e = this.el; e.innerHTML = '';
    const left = h('div.cc-left'), right = h('div.cc-right');
    const head = h('div.cc-head', { html: `<div><div class="cc-time num" id="sh-time"></div><div class="cc-date" id="sh-date"></div></div>` });
    const btn = (ic, fn, t) => { const b = h('button.cc-hbtn', { html: icon(ic), title: t }); b.onclick = () => { Sound.tick(); fn(); }; return b; };
    head.append(h('div.spacer'), btn('power', () => { this.close(); powerMenu(); }, 'Power'), btn('settings', () => { this.close(); OS.launch('settings'); }, 'Settings'));
    this.tabs = h('div.cc-tabs'); this.tiles = h('div.cc-grid');
    this.pills = h('div.cc-pills');
    left.append(head, this.tabs, this.tiles, this.pills);
    this.feedHead = h('div.cc-fhead'); this.feed = h('div.cc-feed');
    right.append(this.feedHead, this.feed);
    e.append(left, right, h('div.shade-handle', { onclick: () => this.close() }));
    this.renderPills(); this.renderTiles(); this.renderFeed();
  },
  renderPills() {
    const pill = (ic, key, min, max, fmt) => {
      const p = h('div.cc-pill'); const fill = h('i'); const lab = h('span'); p.append(fill, h('b', { html: icon(ic) }), lab);
      const upd = () => { const v = (S.get(key) - min) / (max - min); fill.style.width = `${clamp(v, 0, 1) * 100}%`; lab.textContent = fmt(S.get(key)); };
      const setX = (x) => { const r = p.getBoundingClientRect(), sc = r.width / p.offsetWidth; S.set(key, +(min + clamp((x - r.left) / sc / p.offsetWidth, 0, 1) * (max - min)).toFixed(3)); upd(); };
      p.addEventListener('pointerdown', (ev) => { p.setPointerCapture(ev.pointerId); setX(ev.clientX); const mv = (e2) => setX(e2.clientX); const up = () => { p.removeEventListener('pointermove', mv); p.removeEventListener('pointerup', up); }; p.addEventListener('pointermove', mv); p.addEventListener('pointerup', up); });
      upd(); S.on('change:' + key, upd);
      return p;
    };
    this.pills.append(pill('sun', 'display.brightness', 0.2, 1, (v) => `${Math.round(v * 100)}%`), pill('volume', 'sound.master', 0, 1, (v) => `${Math.round(v * 30)}`));
  },
  renderTiles() {
    const g = GROUPS.find((x) => x.id === this.group) || GROUPS[0];
    this.tabs.innerHTML = '';
    for (const gr of GROUPS) {
      const active = gr.tiles.filter((id) => TILES[id].kind === 'toggle' ? TILES[id].on() : true).length;
      const b = h('button.cc-tab' + (gr.id === g.id ? '.on' : ''), { html: `${gr.name}<sup>${active}</sup>` });
      b.onclick = () => { this.group = gr.id; Store.set('cc.group', gr.id); Sound.tick(); this.renderTiles(); };
      this.tabs.append(b);
    }
    this.tiles.innerHTML = '';
    for (const id of g.tiles) this.tiles.append(this.tile(id, TILES[id]));
  },
  tile(id, T) {
    const on = T.kind === 'toggle' ? !!T.on() : false;
    const c = h('div.cc-tile' + (on ? '.on' : '') + '.' + T.kind);
    const top = h('div.cc-ttop', h('span.cc-ic', { html: T.icon2 === 'cam' ? CAM : icon(T.ic) }));
    const goFn = () => { Sound.tap(); if (typeof T.go === 'function') { T.go(); this.renderTiles(); } else if (T.go) { this.close(); OS.launch(T.go[0], T.go[1]); } };
    if (T.go && T.kind !== 'link') { const a = h('button.cc-go', { html: ARROW }); a.onclick = (e) => { e.stopPropagation(); goFn(); }; top.append(a); }
    c.append(top, h('div.cc-tt', T.t), h('div.cc-ts', T.kind === 'stepper' ? T.val() : T.sub(on)));
    if (T.kind === 'toggle') {
      const sw = h('button.cc-sw' + (on ? '.on' : ''), h('i'));
      sw.onclick = (e) => { e.stopPropagation(); Sound.tick(); T.set(!T.on()); this.renderTiles(); };
      c.append(h('div.cc-tb', sw));
      c.onclick = () => { Sound.tick(); if (T.tap && T.on()) T.tap(); else T.set(!T.on()); this.renderTiles(); };
    } else if (T.kind === 'stepper') {
      const m = h('button.cc-step', { html: icon('minus') }), p = h('button.cc-step', { html: icon('plus') });
      m.onclick = (e) => { e.stopPropagation(); Sound.tick(); T.step(-1); this.renderTiles(); };
      p.onclick = (e) => { e.stopPropagation(); Sound.tick(); T.step(1); this.renderTiles(); };
      c.append(h('div.cc-tb', m, p));
    } else {
      const a = h('button.cc-go', { html: ARROW }); a.onclick = (e) => { e.stopPropagation(); goFn(); };
      c.append(h('div.cc-tb', a)); c.onclick = goFn;
    }
    return c;
  },
  // Activity timeline (styled after the reference "timeline" feed): one thin vertical rail, a coloured
  // bar per event (blue = messages, green = installs/updates, red = race & alerts, yellow = wallet & rewards;
  // the newest one glows), sentence titles with bold-italic quoted subjects, an uppercase caption and a
  // clock + relative time on the right. Runs of 3+ notifications from one app collapse into
  // "○ N NOTIFICATIONS [Expand]".
  renderFeed() {
    if (!this.feed) return;
    const convs = Contacts.inbox.filter((c) => Contacts.unread(c) > 0 && !c.muted);
    const notifs = OS.notifications.filter((n) => n.app !== 'messaging');
    const count = convs.reduce((n, c) => n + Contacts.unread(c), 0) + notifs.length;
    this.feedHead.innerHTML = `<b>Activity</b><sup>${count}</sup><span class="spacer"></span>`;
    const clr = h('button.cc-clear', 'Clear all'); clr.onclick = () => { convs.forEach((c) => Contacts.markRead(c.id)); OS.clearNotifications(); };
    const open = h('button.cc-clear', { html: icon('right') }); open.title = 'Open Messaging+'; open.onclick = () => { this.close(); OS.launch('messaging'); };
    this.feedHead.append(clr, open);
    this.feed.innerHTML = '';
    if (!convs.length && !notifs.length) { this.feed.append(h('div.cc-empty', { html: `${icon('check')}<b>You're all caught up</b><small>New messages from contacts and system notifications show up here.</small>` })); return; }
    // unified, newest first
    const events = [
      ...convs.map((c) => { const last = c.msgs.filter((m) => m.from !== 'me' && m.kind !== 'system').slice(-1)[0] || Contacts.last(c); return { kind: 'conv', t: last.time, c, last }; }),
      ...notifs.map((n) => ({ kind: 'notif', t: n.time, n, app: n.app })),
    ].sort((x, y) => y.t - x.t);
    // collapse runs (≥3) of same-app notifications, keeping the first one visible
    this.expanded ||= new Set();
    const rows = [];
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      if (e.kind === 'notif') {
        let j = i + 1; while (j < events.length && events[j].kind === 'notif' && events[j].app === e.app) j++;
        const run = events.slice(i, j);
        if (run.length >= 3 && !this.expanded.has(e.app)) { rows.push(e, { kind: 'group', app: e.app, items: run.slice(1) }); i = j - 1; continue; }
      }
      rows.push(e);
    }
    const tl = h('div.tl');
    rows.forEach((r, k) => tl.append(r.kind === 'group' ? this.tlGroup(r) : r.kind === 'conv' ? this.msgCard(r.c, r.last, k === 0) : this.tlNotif(r.n, k === 0)));
    this.feed.append(tl);
  },
  /** Generic timeline row. `title` is HTML (already escaped), `caps` = [[label, fn?], …]. */
  tlRow({ color, title, caps, t, glow, onOpen, onDismiss, extra }) {
    const row = h('div.tl-item' + (glow ? '.glow' : ''), { style: { '--c': color } });
    row.innerHTML = `<i class="tl-bar"></i><div class="tl-body"><div class="tl-title">${title}</div><div class="tl-caps"></div></div><div class="tl-time">${CLOCK}<span>${tlAgo(t)}</span></div>`;
    const cp = $(row, '.tl-caps');
    caps.forEach(([label, fn], i) => {
      const b = h(fn ? 'button.tl-cap.link' : 'span.tl-cap', label);
      if (fn) b.onclick = (e) => { e.stopPropagation(); Sound.tick(); fn(); };
      cp.append(b);
    });
    if (onDismiss) { const x = h('button.tl-x', { html: icon('close'), title: 'Dismiss' }); x.onclick = (e) => { e.stopPropagation(); row.classList.add('out'); setTimeout(onDismiss, 220); }; row.append(x); }
    if (extra) $(row, '.tl-body').append(extra);
    row.onclick = () => { Sound.tap(); onOpen?.(); };
    return row;
  },
  tlNotif(n, glow) {
    const def = OS.app(n.app), name = def?.name || 'System';
    const title = quoteTitle(n.title, name);
    const caps = [[(n.text ? n.text : `From ${name}`).toUpperCase()]];
    for (const a of n.actions || []) caps.push([a.label.toUpperCase(), () => { OS.dismiss(n.id); this.close(); a.action(); }]);
    return this.tlRow({ color: TL_COLORS[n.app] || TL_COLORS._, title, caps, t: n.time, glow, onOpen: () => { this.close(); OS.openNotification(n); }, onDismiss: () => OS.dismiss(n.id) });
  },
  tlGroup(g) {
    const r = h('div.tl-group', { html: `<i class="tl-ring"></i><b>${g.items.length}</b><span>NOTIFICATIONS · ${esc((OS.app(g.app)?.name || 'System').toUpperCase())}</span>` });
    const b = h('button.tl-expand', 'Expand'); b.onclick = (e) => { e.stopPropagation(); Sound.tick(); this.expanded.add(g.app); this.renderFeed(); };
    r.append(b); r.onclick = () => b.click();
    return r;
  },
  msgCard(c, last, glow) {
    const unread = Contacts.unread(c), who = Contacts.person(last.from);
    const snippet = last.kind === 'text' ? last.text : last.kind === 'photo' ? 'a photo' : last.kind === 'like' ? last.text : 'an attachment';
    const first = who.name.split(' ')[0];
    const title = c.type === 'group'
      ? `${esc(first)} wrote in “<b><i>${esc(Contacts.title(c))}</i></b>”: ${esc(clip(snippet, 46))}`
      : `${esc(who.name)} sent “<b><i>${esc(clip(snippet, 54))}</i></b>”`;
    let extra = null;
    if (this.replyOpen === c.id) {
      extra = h('div.cc-reply'); const inp = h('input', { placeholder: `Reply to ${Contacts.title(c).split(',')[0]}…` }); const send = h('button.cc-send', { html: icon('send') });
      const go = () => { const v = inp.value.trim(); if (!v) return; Contacts.send(c.id, v); this.replyOpen = null; toast('Sent'); };
      inp.onclick = (e) => e.stopPropagation();
      inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); if (e.key === 'Escape') { this.replyOpen = null; this.renderFeed(); } };
      send.onclick = (e) => { e.stopPropagation(); go(); }; extra.append(inp, send);
      setTimeout(() => inp.focus(), 30);
    }
    const caps = [
      [`${unread > 1 ? unread + ' NEW · ' : ''}${c.type === 'group' ? 'GROUP' : 'MESSAGE'}`],
      ['REPLY', () => { this.replyOpen = this.replyOpen === c.id ? null : c.id; this.renderFeed(); }],
      ['MARK READ', () => Contacts.markRead(c.id)],
    ];
    return this.tlRow({ color: TL_COLORS.messaging, title, caps, t: last.time, glow, extra, onOpen: () => { this.close(); OS.launch('messaging', { conv: c.id }); } });
  },
  open() {
    if (this.isOpen) return; this.isOpen = true;
    const d = new Date(); $(this.el, '#sh-time').textContent = clockStr(d); $(this.el, '#sh-date').textContent = d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    this.renderTiles(); this.renderFeed();
    this.el.classList.add('open'); this.scrim.classList.add('open'); Sound.open();
  },
  close() { if (!this.isOpen) return; this.isOpen = false; this.replyOpen = null; this.el.classList.remove('open'); this.scrim.classList.remove('open'); },
  toggle() { this.isOpen ? this.close() : this.open(); },
  // legacy names used by older callers
  renderList() { this.renderFeed(); },
};
