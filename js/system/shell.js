// System shell: theme application, status bar, navigation bar (with climate + dock), notification shade,
// heads-up notifications, edge-swipe back gesture and FPS overlay.
import { OS } from '../core/os.js';
import { Settings, Store } from '../core/store.js';
import { h, el, esc, $, $$, timeAgo, hexToRgb, Loop, onDrag, clamp } from '../core/util.js';
import { icon, appIcon } from '../core/icons.js';
import { Sound } from '../core/sound.js';
import { Slider, Switch, sheet, toast, contextMenu, SliderRow } from '../core/ui.js';
import { Vehicle } from '../core/vehicle.js';
import { Match } from '../services/match.js';
import { Comms } from '../services/comms.js';
import { wallpaperCSS } from './wallpaper.js';

const dev = () => document.getElementById('device');

/* ============================== theme ============================== */
export function applyTheme() {
  const d = dev(), s = Settings;
  const theme = s.get('display.theme');
  d.dataset.theme = theme === 'carbon' ? '' : theme;
  const acc = s.get('display.accent');
  d.style.setProperty('--accent', acc);
  d.style.setProperty('--accent-rgb', hexToRgb(acc).join(','));
  const font = s.get('display.font');
  const stacks = { Rajdhani: '"Rajdhani", "Inter", system-ui, sans-serif', Inter: '"Inter", system-ui, sans-serif', Orbitron: '"Orbitron", "Rajdhani", sans-serif', 'JetBrains Mono': '"JetBrains Mono", ui-monospace, monospace', System: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' };
  d.style.setProperty('--font', stacks[font] || stacks.Rajdhani);
  d.style.setProperty('--font-num', font === 'Inter' || font === 'System' ? stacks[font] : stacks.Rajdhani);
  const fsBase = font === 'Orbitron' ? 0.82 : font === 'Inter' || font === 'System' ? 0.9 : font === 'JetBrains Mono' ? 0.84 : 1;
  d.style.setProperty('--fs', (s.get('display.fontScale') * fsBase).toFixed(3));
  d.dataset.iconShape = s.get('display.iconShape');
  d.dataset.iconStyle = s.get('display.iconStyle');
  d.dataset.labels = s.get('display.showLabels') ? 'on' : 'off';
  d.style.setProperty('--dim', ((1 - s.get('display.brightness')) * 0.75).toFixed(3));
  const anim = s.get('display.animations');
  d.classList.toggle('no-anim', !anim);
  d.style.setProperty('--dur', anim ? 1 : 0.001);
  document.getElementById('wallpaper').style.background = wallpaperCSS(s.get('display.wallpaper'), acc);
  document.getElementById('wallpaper').style.backgroundSize = 'cover';
}

/* ============================ status bar =========================== */
function clockStr(d = new Date()) {
  const h24 = Settings.get('system.clock24');
  let hh = d.getHours(); const mm = String(d.getMinutes()).padStart(2, '0');
  if (h24) return `${String(hh).padStart(2, '0')}:${mm}`;
  const ap = hh >= 12 ? 'PM' : 'AM'; hh = hh % 12 || 12; return `${hh}:${mm} ${ap}`;
}
export { clockStr };
export function tempStr(c) { return Settings.get('system.tempUnit') === 'F' ? `${Math.round(c * 9 / 5 + 32)}°F` : `${Math.round(c)}°C`; }
export function speedStr(kmh) { return Settings.get('system.units') === 'imperial' ? `${Math.round(kmh * 0.621)} mph` : `${Math.round(kmh)} km/h`; }

function buildStatusBar() {
  const root = document.getElementById('statusbar');
  root.innerHTML = '';
  const sb = h('div.sb');
  const time = h('span.sb-time'), date = h('span.sb-date'), notifs = h('div.sb-notifs');
  const center = h('div.sb-center');
  const right = h('div.sb-right');
  sb.append(time, date, notifs, center, right);
  root.append(sb);
  const render = () => {
    const d = new Date();
    time.textContent = clockStr(d);
    date.textContent = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    const apps = [...new Set(OS.notifications.map((n) => n.app))].slice(0, 4);
    notifs.innerHTML = apps.map((a) => OS.appIcon(a, 26)).join('') + (OS.notifications.length > 4 ? `<span class="dim">+${OS.notifications.length - 4}</span>` : '');
    // center pills
    let pills = '';
    const ph = Match.phase;
    if (ph !== 'idle') {
      const txt = ph === 'searching' ? 'Searching for match…' : ph === 'lobby' ? `Lobby · ${Match.map.name} · <b class="num">${fmt(Match.secondsLeft)}</b> · ${Match.filled}/${Match.slots}` : ph === 'readycheck' ? '<b class="accent">MATCH READY — ACCEPT</b>' : ph === 'launching' ? 'Launching match…' : `In match · ${Match.map.name}`;
      pills += `<div class="sb-pill" data-go="gamecenter"><i class="dot"></i>${txt}</div>`;
    }
    if (Comms.transmitting) pills += `<div class="sb-pill comms" data-go="radio">${icon('mic')}<b>TX</b> · ${esc(Comms.channel().name)}</div>`;
    else if (Comms.speaking) pills += `<div class="sb-pill comms" data-go="radio"><i class="dot"></i>${esc(Comms.speaking.member.name)} · ${esc(Comms.channel(Comms.speaking.ch).name)}</div>`;
    center.innerHTML = pills;
    $$(center, '[data-go]').forEach((p) => (p.onclick = (e) => { e.stopPropagation(); OS.launch(p.dataset.go); }));
    const v = Vehicle.s;
    right.innerHTML = `
      ${v.speed > 1 ? `<span class="sb-gear">${v.gear === 'D' ? 'D' + v.gearIdx : v.gear}</span><span class="num">${speedStr(v.speed)}</span>` : `<span class="sb-gear">${v.gear}</span>`}
      <span class="num">${icon('thermo')}</span><span class="num" style="margin-left:-14px">${tempStr(v.outside)}</span>
      ${Settings.get('system.dnd') ? icon('belloff') : ''}
      ${Comms.micMuted ? icon('micoff') : ''}
      <span>${icon('signal')}</span>
      <span class="${Settings.get('system.wifi') ? '' : 'off'}">${icon('wifi')}</span>
      <span class="${Settings.get('system.bluetooth') ? '' : 'off'}">${icon('bluetooth')}</span>
      <span class="row" style="gap:6px">${icon('fuel')}<span class="num">${Math.round(v.fuel * 100)}%</span></span>`;
  };
  const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  render();
  setInterval(render, 1000);
  OS.on('notifications', render); Comms.on('change', render); Match.on('change', render); Settings.on('change', render);
  // tap or pull down opens shade
  let pulled = false;
  onDrag(sb, { start: () => { pulled = false; }, move: (p, d) => { if (d.dy > 40 && !pulled) { pulled = true; Shade.open(); } }, end: (p, d) => { if (!pulled && Math.abs(d.dy) < 10) Shade.toggle(); } });
}

/* ========================= navigation bar ========================== */
function buildNavBar() {
  const root = document.getElementById('navbar');
  root.innerHTML = '';
  const nb = h('div.nb');
  const climate = (side) => {
    const key = side === 'L' ? 'cabinL' : 'cabinR', seatKey = side === 'L' ? 'seatHeatL' : 'seatHeatR';
    const wrap = h('div.nb-climate' + (side === 'R' ? '.right' : ''));
    const t = h('div.nb-temp.num');
    const minus = h('button.icon-btn', { html: icon('down') }), plus = h('button.icon-btn', { html: icon('up') });
    const seat = h('button.icon-btn.seatheat', { html: icon('seat') + '<i><b></b><b></b><b></b></i>' });
    const fan = h('button.icon-btn', { html: icon('fan') });
    const upd = () => {
      const v = Vehicle.s[key];
      t.innerHTML = Settings.get('system.tempUnit') === 'F' ? `${Math.round(v * 9 / 5 + 32)}<sup>°F</sup>` : `${v.toFixed(1)}<sup>°</sup>`;
      $$(seat, 'b').forEach((b, i) => b.classList.toggle('on', i < Vehicle.s[seatKey]));
    };
    minus.onclick = () => { Sound.tick(); Vehicle.s[key] = clamp(Vehicle.s[key] - 0.5, 16, 30); upd(); };
    plus.onclick = () => { Sound.tick(); Vehicle.s[key] = clamp(Vehicle.s[key] + 0.5, 16, 30); upd(); };
    seat.onclick = () => { Sound.tick(); Vehicle.s[seatKey] = (Vehicle.s[seatKey] + 1) % 4; upd(); };
    fan.onclick = () => { Sound.tick(); climateSheet(); };
    t.onclick = () => climateSheet();
    if (side === 'L') wrap.append(fan, seat, minus, t, plus); else wrap.append(minus, t, plus, seat);
    upd(); Settings.on('change:system.tempUnit', upd); Vehicle.on('climate', upd);
    return wrap;
  };
  const center = h('div.nb-center');
  const mk = (ic, fn, cls = '') => { const b = h('button.nb-btn' + cls, { html: icon(ic) }); b.onclick = () => { Sound.tap(); fn(); }; return b; };
  const appsBtn = mk('apps', () => Launcher.toggleDrawer());
  center.append(appsBtn, mk('back', () => OS.back()), mk('home', () => OS.home(), '.nb-home'), mk('recents', () => OS.recents()), h('div.nb-sep'));
  const dock = h('div.nb-dock');
  center.append(dock);
  const vol = h('div.nb-vol');
  const volIc = h('button.icon-btn.ghost'), volVal = h('span.vol-val');
  const vm = h('button.icon-btn.ghost.sm', { html: icon('minus') }), vp = h('button.icon-btn.ghost.sm', { html: icon('plus') });
  const updVol = () => { const v = Settings.get('sound.master'); volVal.textContent = Math.round(v * 30); volIc.innerHTML = icon(v === 0 ? 'mute' : 'volume'); };
  vm.onclick = () => { Settings.set('sound.master', Math.max(0, +(Settings.get('sound.master') - 1 / 30).toFixed(3))); Sound.tick(); };
  vp.onclick = () => { Settings.set('sound.master', Math.min(1, +(Settings.get('sound.master') + 1 / 30).toFixed(3))); Sound.tick(); };
  volIc.onclick = () => { const v = Settings.get('sound.master'); if (v > 0) { Store.set('vol.prev', v); Settings.set('sound.master', 0); } else Settings.set('sound.master', Store.get('vol.prev', 0.6)); };
  vol.append(volIc, vm, volVal, vp);
  updVol(); Settings.on('change:sound.master', updVol);
  center.append(h('div.nb-sep'), vol);
  nb.append(climate('L'), center, climate('R'));
  root.append(nb);

  const renderDock = () => {
    dock.innerHTML = '';
    const ids = dockApps();
    for (const id of ids) {
      const def = OS.app(id); if (!def) continue;
      const d = h('div.dock-app', { html: appIcon(def, 64), title: def.name });
      d.classList.toggle('running', OS.running.some((t) => t.def.id === id));
      d.onclick = () => OS.launch(id, null, d);
      d.oncontextmenu = (e) => { e.preventDefault(); const r = d.getBoundingClientRect(), D = dev().getBoundingClientRect(), s = D.width / 1920; contextMenu((r.left - D.left) / s, (r.top - D.top) / s - 200, [{ label: 'Unpin from dock', icon: 'close', action: () => setDock(dockApps().filter((x) => x !== id)) }, { label: 'App info', icon: 'info', action: () => OS.launch('settings', { page: 'app', id }) }]); };
      let t; d.addEventListener('pointerdown', () => { t = setTimeout(() => d.oncontextmenu(new Event('contextmenu')), 600); });
      d.addEventListener('pointerup', () => clearTimeout(t)); d.addEventListener('pointerleave', () => clearTimeout(t));
      dock.append(d);
    }
  };
  renderDock();
  OS.on('change', renderDock); OS.on('packages', renderDock); OS.on('dock', renderDock);
}
export function dockApps() { return Store.get('dock', ['navigation', 'radio', 'gamecenter', 'feed', 'configurator']).filter((id) => OS.isInstalled(id)); }
export function setDock(ids) { Store.set('dock', ids.slice(0, 6)); OS.emit('dock'); }

function climateSheet() {
  const s = Vehicle.s;
  const body = h('div.col');
  body.append(
    SliderRow('Fan speed', { min: 0, max: 7, step: 1, value: s.fan, onInput: (v) => (s.fan = v) }, (v) => (v ? v : 'Off')),
    h('div.row', { style: { gap: '20px', flexWrap: 'wrap' } },
      ...[['A/C', 'ac'], ['Auto', 'auto'], ['Recirculate', 'recirc'], ['Front defrost', 'defrost'], ['Sync zones', 'sync']].map(([l, k]) => {
        const sw = Switch(!!s[k], (v) => { s[k] = v; if (k === 'sync' && v) { s.cabinR = s.cabinL; Vehicle.emit('climate'); } });
        return h('div.card.flat.row', { style: { flex: '1 1 30%', padding: '18px 22px' } }, h('div.grow.h3', l), sw);
      })),
  );
  sheet(body, { title: 'Climate' });
}

/* ================================ shade ============================ */
export const Shade = {
  el: null, scrim: null, isOpen: false,
  build() {
    const L = document.getElementById('shade-layer');
    this.scrim = h('div.shade-scrim'); this.el = h('div.shade');
    L.append(this.scrim, this.el);
    this.scrim.onclick = () => this.close();
    this.render();
    OS.on('notifications', () => this.isOpen && this.renderList());
    OS.on('closepanels', () => this.close());
    Settings.on('change', () => this.isOpen && this.renderTiles());
    Comms.on('change', () => this.isOpen && this.renderTiles());
    // swipe up on the shade closes it
    onDrag(this.el, { start: (p, e) => !e.target.closest('.slider,.notif,.qs,button'), end: (p, d) => { if (d.dy < -60) this.close(); } });
  },
  render() {
    const e = this.el; e.innerHTML = '';
    const head = h('div.row', h('div.h1.num', { id: 'sh-time' }), h('div.dim', { id: 'sh-date' }), h('div.spacer'));
    const gear = h('button.icon-btn', { html: icon('settings') }); gear.onclick = () => { this.close(); OS.launch('settings'); };
    const pw = h('button.icon-btn', { html: icon('power') }); pw.onclick = () => { this.close(); powerMenu(); };
    head.append(pw, gear);
    this.tiles = h('div.qs-grid');
    const bright = h('div.shade-bright', el(icon('sun')), Slider({ min: 0.2, max: 1, step: 0.01, value: Settings.get('display.brightness'), onInput: (v) => Settings.set('display.brightness', v) }));
    const nhead = h('div.row', h('div.cap.grow', 'Notifications'));
    const clr = h('button.btn.sm.ghost', 'Clear all'); clr.onclick = () => OS.clearNotifications();
    nhead.append(clr);
    this.list = h('div.notif-list.scroll');
    const handle = h('div.shade-handle'); handle.onclick = () => this.close();
    e.append(head, this.tiles, bright, nhead, this.list, handle);
    this.renderTiles(); this.renderList();
  },
  renderTiles() {
    const S = Settings;
    const tiles = [
      { ic: 'wifi', l: 'Wi-Fi', sub: () => (S.get('system.wifi') ? 'Frontier-Paddock' : 'Off'), on: () => S.get('system.wifi'), t: () => S.set('system.wifi', !S.get('system.wifi')) },
      { ic: 'bluetooth', l: 'Bluetooth', sub: () => (S.get('system.bluetooth') ? '2 devices' : 'Off'), on: () => S.get('system.bluetooth'), t: () => S.set('system.bluetooth', !S.get('system.bluetooth')) },
      { ic: 'belloff', l: 'Do not disturb', sub: () => (S.get('system.dnd') ? 'On' : 'Off'), on: () => S.get('system.dnd'), t: () => S.set('system.dnd', !S.get('system.dnd')) },
      { ic: 'micoff', l: 'Mute mic', sub: () => (Comms.micMuted ? 'Muted' : 'Live'), on: () => Comms.micMuted, t: () => Comms.set('micMuted', !Comms.micMuted) },
      { ic: 'headset', l: 'Deafen comms', sub: () => (Comms.deafened ? 'Deafened' : 'Listening'), on: () => Comms.deafened, t: () => Comms.set('deafened', !Comms.deafened) },
      { ic: 'sun', l: 'Light mode', sub: () => (S.get('display.theme') === 'light' ? 'On' : 'Off'), on: () => S.get('display.theme') === 'light', t: () => S.set('display.theme', S.get('display.theme') === 'light' ? 'carbon' : 'light') },
      { ic: 'lock', l: 'Doors', sub: () => (Vehicle.s.locked ? 'Locked' : 'Unlocked'), on: () => Vehicle.s.locked, t: () => { Vehicle.set('locked', !Vehicle.s.locked); toast(Vehicle.s.locked ? 'Doors locked' : 'Doors unlocked'); } },
      { ic: 'eye', l: 'Screen clean', sub: () => 'Lock touch 10s', on: () => false, t: () => screenClean() },
    ];
    this.tiles.innerHTML = '';
    for (const t of tiles) {
      const b = h('button.qs' + (t.on() ? '.on' : ''), { html: `<div class="qs-ic">${icon(t.ic)}</div><div><b>${t.l}</b><small>${t.sub()}</small></div>` });
      b.onclick = () => { Sound.tick(); t.t(); this.renderTiles(); };
      this.tiles.append(b);
    }
  },
  renderList() {
    const L = this.list; L.innerHTML = '';
    if (!OS.notifications.length) { L.append(h('div.shade-empty', 'No notifications')); return; }
    for (const n of OS.notifications) L.append(notifCard(n));
  },
  open() {
    if (this.isOpen) return; this.isOpen = true;
    const d = new Date(); $(this.el, '#sh-time').textContent = clockStr(d); $(this.el, '#sh-date').textContent = d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    this.renderTiles(); this.renderList();
    this.el.classList.add('open'); this.scrim.classList.add('open'); Sound.open();
  },
  close() { if (!this.isOpen) return; this.isOpen = false; this.el.classList.remove('open'); this.scrim.classList.remove('open'); },
  toggle() { this.isOpen ? this.close() : this.open(); },
};

export function notifCard(n, { headsUp = false } = {}) {
  const def = OS.app(n.app);
  const c = h('div.notif' + (headsUp ? '.headsup' : ''), { html: `${def ? appIcon(def, 56) : ''}<div class="n-body"><div class="n-meta"><span>${esc(def?.name || 'System')}</span><span>· ${timeAgo(n.time)}</span></div><div class="n-title">${esc(n.title)}</div>${n.text ? `<div class="n-text">${esc(n.text)}</div>` : ''}</div>` });
  if (n.actions?.length) {
    const row = h('div.n-actions');
    for (const a of n.actions) { const b = h('button.btn.sm' + (a.primary ? '.primary' : ''), a.label); b.onclick = (e) => { e.stopPropagation(); OS.dismiss(n.id); Shade.close(); c.closest('.headsup')?.classList.remove('in'); a.action(); }; row.append(b); }
    $(c, '.n-body').append(row);
  }
  // swipe to dismiss
  let moved = false;
  onDrag(c, {
    start: (p, e) => { if (e.target.closest('button')) return false; moved = false; c.style.transition = 'none'; },
    move: (p, d) => { if (Math.abs(d.dx) > 8) moved = true; c.style.transform = `translateX(${d.dx}px)`; c.style.opacity = 1 - Math.min(1, Math.abs(d.dx) / 500); },
    end: (p, d) => {
      c.style.transition = '';
      if (Math.abs(d.dx) > 220) { c.style.transform = `translateX(${Math.sign(d.dx) * 1200}px)`; setTimeout(() => OS.dismiss(n.id), 200); c.closest('.headsup')?.classList.remove('in'); }
      else { c.style.transform = ''; c.style.opacity = ''; if (!moved) { c.closest('.headsup')?.classList.remove('in'); OS.openNotification(n); } }
    },
  });
  return c;
}

/* ============================== heads-up =========================== */
function buildHeadsUp() {
  const L = document.getElementById('headsup-layer');
  let timer;
  OS.on('notify', (n, { headsUp }) => {
    if (!headsUp || Shade.isOpen) return;
    L.innerHTML = '';
    const card = notifCard(n, { headsUp: true });
    L.append(card);
    requestAnimationFrame(() => requestAnimationFrame(() => card.classList.add('in')));
    clearTimeout(timer);
    timer = setTimeout(() => { card.classList.remove('in'); setTimeout(() => card.remove(), 500); }, n.actions?.length ? 9000 : 5000);
  });
}

/* =========================== power / misc ========================== */
function powerMenu() {
  const body = h('div.col');
  const mk = (ic, l, sub, fn) => { const b = h('button.qs', { html: `<div class="qs-ic">${icon(ic)}</div><div><b>${l}</b><small>${sub}</small></div>`, style: { width: '100%' } }); b.onclick = () => { s.close(); fn(); }; return b; };
  const s = sheet(body, { title: 'Power' });
  body.append(
    mk('refresh', 'Restart system', 'Reboot Frontier OS', () => location.reload()),
    mk('moon', 'Screen off', 'Tap anywhere to wake', () => { const o = h('div', { style: { position: 'absolute', inset: 0, background: '#000', zIndex: 10000 } }); o.onclick = () => o.remove(); dev().append(o); }),
    mk('user', 'Switch driver', Settings.get('system.driverName'), () => OS.launch('settings', { page: 'profile' })),
  );
}
function screenClean() {
  Shade.close();
  const o = h('div', { style: { position: 'absolute', inset: 0, background: 'rgba(0,0,0,.92)', zIndex: 10000, display: 'grid', placeItems: 'center', fontSize: '1.6em' } });
  dev().append(o);
  let n = 10; const tick = () => { o.innerHTML = `<div style="text-align:center">${icon('eye')}<div style="margin-top:16px">Screen cleaning mode</div><div class="dim num" style="font-size:2em">${n}</div></div>`; $(o, 'svg').style.cssText = 'width:80px;height:80px;margin:auto'; if (n-- <= 0) o.remove(); else setTimeout(tick, 1000); };
  tick();
}

function buildEdgeBack() {
  const strip = h('div', { style: { position: 'absolute', left: 0, top: 'var(--sb)', bottom: 'var(--nb)', width: '22px', zIndex: 15 } });
  const arrow = h('div', { html: icon('back'), style: { position: 'absolute', left: 0, width: '64px', height: '64px', borderRadius: '50%', background: 'var(--text)', color: 'var(--bg)', display: 'grid', placeItems: 'center', transform: 'translateX(-80px)', zIndex: 16, pointerEvents: 'none', transition: 'opacity .2s' } });
  dev().append(strip, arrow);
  const sync = () => (strip.style.display = OS.mode === 'app' && Settings.get('system.gestures') ? '' : 'none');
  OS.on('change', sync); Settings.on('change:system.gestures', sync); sync();
  onDrag(strip, {
    start: (p) => { arrow.style.top = p.y + 60 - 32 + 'px'; arrow.style.opacity = 1; },
    move: (p, d) => { arrow.style.transform = `translateX(${Math.min(40, d.dx * 0.4 - 64)}px) scale(${d.dx > 140 ? 1.1 : 0.9})`; },
    end: (p, d) => { arrow.style.transform = 'translateX(-80px)'; if (d.dx > 140) { Sound.tap(); OS.back(); } },
  });
}

function buildFps() {
  const f = h('div.fps.hidden');
  dev().append(f);
  const sync = () => f.classList.toggle('hidden', !Settings.get('system.devFps'));
  sync(); Settings.on('change:system.devFps', sync);
  setInterval(() => { if (!f.classList.contains('hidden')) f.textContent = `${Math.round(Loop.fps)} FPS · ${OS.running.length} tasks`; }, 500);
}

export let Launcher = null;
export function buildShell(launcher) {
  Launcher = launcher;
  applyTheme();
  Settings.on('change', (k) => { if (k === '*' || k.startsWith('display.')) applyTheme(); });
  buildStatusBar(); buildNavBar(); Shade.build(); buildHeadsUp(); buildEdgeBack(); buildFps();
  OS._panelBack = () => { if (Shade.isOpen) { Shade.close(); return true; } if (Launcher.drawerOpen) { Launcher.toggleDrawer(false); return true; } return false; };
  window.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea')) { if (e.key === 'Escape') e.target.blur(); return; }
    if (e.key === 'Escape') { e.preventDefault(); OS.back(); }
    else if (e.key === 'Home') { e.preventDefault(); OS.home(); }
  });
}
