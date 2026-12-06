// System shell: theme application, status bar, Android-style navigation bar, notification shade,
// heads-up notifications, edge-swipe back gesture and FPS overlay.
import { OS } from '../core/os.js';
import { Settings } from '../core/store.js';
import { h, el, esc, $, $$, timeAgo, hexToRgb, Loop, onDrag } from '../core/util.js';
import { icon, appIcon } from '../core/icons.js';
import { Sound } from '../core/sound.js';
import { sheet, toast } from '../core/ui.js';
import { Vehicle } from '../core/vehicle.js';
import { Match } from '../services/match.js';
import { Comms } from '../services/comms.js';
import { wallpaperCSS, gradCSS, LiveWallpaper } from './wallpaper.js';
import { Shade } from './controlcentre.js';

const dev = () => document.getElementById('device');

/* ============================== theme ============================== */
export function applyTheme() {
  const d = dev(), s = Settings;
  const theme = s.get('display.theme');
  d.dataset.theme = theme === 'carbon' ? '' : theme;
  const acc = s.get('display.accent');
  d.style.setProperty('--accent', acc);
  d.style.setProperty('--accent-rgb', hexToRgb(acc).join(','));
  { const [r, g, b] = hexToRgb(acc); d.style.setProperty('--on-accent', (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.62 ? '#0b0c0f' : '#ffffff'); }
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
  const wp = document.getElementById('wallpaper'), type = s.get('display.wallType');
  wp.dataset.type = type;
  if (type === 'live') { wp.style.background = '#000'; LiveWallpaper.start(s.get('display.liveWall'), acc); }
  else {
    LiveWallpaper.stop();
    wp.style.background = type === 'gradient' ? gradCSS(s.get('display.wallGrad')) : type === 'solid' ? s.get('display.wallColor') : wallpaperCSS(s.get('display.wallpaper'), acc);
  }
  wp.style.backgroundSize = 'cover';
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
// Android-style navigation: App grid ⋮⋮⋮ · Back ◁ · Home ○ · Recents □, centred on a slim bar.
// Climate and volume live in the Control Centre; the app grid also opens with a swipe up on Home.
// C++ port: NavBar with four NavButtons (same glyphs, 72 px bar).
const NAV_GLYPH = {
  apps: `<svg viewBox="0 0 24 24" fill="currentColor">${[6, 12, 18].map((y) => [6, 12, 18].map((x) => `<circle cx="${x}" cy="${y}" r="1.75"/>`).join('')).join('')}</svg>`,
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M16.5 4.8v14.4L5.8 12z"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="7.6"/></svg>',
  recents: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="5.4" y="5.4" width="13.2" height="13.2" rx="2.2"/></svg>',
};
function buildNavBar() {
  const root = document.getElementById('navbar');
  root.innerHTML = '';
  const mk = (id, label, fn) => { const b = h('button.nb-btn', { html: NAV_GLYPH[id], 'aria-label': label, dataset: { nav: id } }); b.onclick = () => { Sound.tap(); fn(); }; return b; };
  root.append(h('div.nb', mk('apps', 'Apps', () => Launcher.toggleDrawer()), mk('back', 'Back', () => OS.back()), mk('home', 'Home', () => OS.home()), mk('recents', 'Recents', () => OS.recents())));
}

/* ====================== control centre (shade) ===================== */
// Implemented in controlcentre.js (tiles + messages feed); re-exported here for existing callers.
export { Shade };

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
export function powerMenu() {
  const body = h('div.col');
  const mk = (ic, l, sub, fn) => { const b = h('button.qs', { html: `<div class="qs-ic">${icon(ic)}</div><div><b>${l}</b><small>${sub}</small></div>`, style: { width: '100%' } }); b.onclick = () => { s.close(); fn(); }; return b; };
  const s = sheet(body, { title: 'Power' });
  body.append(
    mk('refresh', 'Restart system', 'Reboot Frontier OS', () => location.reload()),
    mk('moon', 'Screen off', 'Tap anywhere to wake', () => { const o = h('div', { style: { position: 'absolute', inset: 0, background: '#000', zIndex: 10000 } }); o.onclick = () => o.remove(); dev().append(o); }),
    mk('user', 'Switch driver', Settings.get('system.driverName'), () => OS.launch('settings', { page: 'profile' })),
  );
}
export function screenClean() {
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
    if (e.target.matches?.('input, textarea')) { if (e.key === 'Escape') e.target.blur(); return; }
    if (e.key === 'Escape') { e.preventDefault(); OS.back(); }
    else if (e.key === 'Home') { e.preventDefault(); OS.home(); }
  });
}
