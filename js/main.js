// Frontier OS entry point: display scaling, boot sequence, system services wiring, app registration.
import { OS } from './core/os.js';
import { Settings, Store } from './core/store.js';
import { h, Display, Loop } from './core/util.js';
import { ICON_DEFS, icon } from './core/icons.js';
import { dialog, toast } from './core/ui.js';
import { Sound } from './core/sound.js';
import { buildShell } from './system/shell.js';
import { Launcher } from './system/launcher.js';
import { Screensaver } from './system/screensaver.js';
import { WireView, GPU } from './gfx/wire.js';
import { buildCarMesh, G, adoptControlVehicle } from './gfx/carmesh.js';
import { CV } from './gfx/controlvehicle.js';
import { Match } from './services/match.js';
import { Comms } from './services/comms.js';
import { Feed } from './services/feed.js';
import { Vehicle } from './core/vehicle.js';

// ---- apps (each module registers itself with the package manager) ----
import './apps/settings.js';
import './apps/store.js';
import './apps/feed.js';
import './apps/navigation.js';
import './apps/gamecenter.js';
import './apps/configurator.js';
import './apps/paint.js';
import './apps/audio.js';
import './apps/radio.js';
import './apps/vehicle.js';
import './apps/extras.js';
import './apps/exchange.js';
import './apps/missions.js';
import './apps/pitcrew.js';

/* ---------------- display scaling (fixed 1920x1080 HMI panel) ---------------- */
const device = document.getElementById('device');
function fit() {
  const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  Display.scale = s;
  device.style.transform = `scale(${s})`;
  device.style.position = 'absolute';
  device.style.left = (window.innerWidth - 1920 * s) / 2 + 'px';
  device.style.top = (window.innerHeight - 1080 * s) / 2 + 'px';
}
window.addEventListener('resize', fit); fit();
document.body.insertAdjacentHTML('afterbegin', ICON_DEFS);
document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input,textarea')) e.preventDefault(); });

/* ---------------- vehicle model (engine FCT1 binaries) ---------------- */
await CV.load();
adoptControlVehicle();

/* ---------------- shell ---------------- */
buildShell(Launcher);
Launcher.build();
OS.home();
Screensaver.init();
window.FrontierSaver = Screensaver; // debug handle

/* ---------------- boot sequence ---------------- */
function boot() {
  const L = document.getElementById('boot-layer');
  const b = h('div.boot');
  const cv = h('canvas');
  const bar = h('div.boot-bar', h('i'));
  const log = h('div.boot-log');
  b.append(cv, h('div.boot-logo', 'FRONTIER'), h('div.boot-sub', 'Vehicle Operating System'), bar, log);
  L.append(b);
  const view = new WireView(cv, { mesh: buildCarMesh(Vehicle.config), yaw: -2.4, pitch: 0.28, dist: 7.6, interactive: false, target: [0, 0.5, 0], fov: 0.55 });
  view.setColors({ [G.BODY]: ['#2ee6d6', 0.7], [G.GLASS]: ['#2ee6d6', 0.35], [G.FRAME]: ['#2e7bff', 0.3], [G.ENGINE]: ['#3dffa8', 0.8], [G.GEARBOX]: ['#3dffa8', 0.7], [G.DRIVE_F]: ['#3dffa8', 0.6], [G.DRIVE_R]: ['#3dffa8', 0.6], [G.SUSP]: ['#3dffa8', 0.5], [G.BRAKES]: ['#ff8a1a', 0.6], [G.FL]: ['#ff8a1a', 0.9], [G.FR]: ['#2ee6d6', 0.9], [G.RL]: ['#ff8a1a', 0.9], [G.RR]: ['#2ee6d6', 0.9], [G.AERO]: ['#2ee6d6', 0.7], [G.INTERIOR]: ['#2ee6d6', 0.2], [G.GROUND]: ['#2ee6d6', 0.25] });
  view.intensity = 0;
  view.goal.yaw = -0.7;
  const steps = ['Mounting system partitions', 'Starting vehicle bus bridge', () => `Initialising renderer — ${GPU.info}`, 'Loading package manager', 'Connecting team comms', 'Syncing feed', 'Starting launcher'];
  let i = 0, done = false;
  const t0 = performance.now();
  const rm = Loop.add(() => { view.intensity = Math.min(1, (performance.now() - t0) / 1400); });
  const step = () => {
    if (done) return;
    const s = steps[i]; log.textContent = typeof s === 'function' ? s() : s + '…';
    bar.firstChild.style.width = ((i + 1) / steps.length) * 100 + '%';
    if (++i < steps.length) setTimeout(step, 420); else setTimeout(finish, 600);
  };
  const finish = () => {
    if (done) return; done = true; rm();
    b.style.opacity = 0;
    setTimeout(() => { view.destroy(); L.innerHTML = ''; welcome(); }, 800);
  };
  GPU.ready.then(() => setTimeout(step, 300));
  b.addEventListener('click', finish);
}
function welcome() {
  if (Store.get('welcomed')) return;
  Store.set('welcomed', true);
  setTimeout(() => OS.notify({ app: 'settings', title: `Welcome to Frontier OS ${OS.version}`, text: `Renderer: ${GPU.info}. Long-press icons to rearrange, swipe up for all apps, pull down the status bar for quick settings.`, silent: true }), 1200);
}
boot();

/* ---------------- system-level event wiring ---------------- */
Match.on('found', () => OS.notify({ app: 'gamecenter', title: 'Match found', text: `${Match.mode} on ${Match.map.name}. Lobby is filling.`, tag: 'match', actions: [{ label: 'Open lobby', primary: true, action: () => OS.launch('gamecenter') }] }));
Match.on('readycheck', async () => {
  const body = h('div.col', { style: { alignItems: 'center', textAlign: 'center' } });
  const cnt = h('div.num', { style: { fontSize: '4em', fontWeight: 600, color: 'var(--accent)' } }, '15');
  body.append(h('div.dim', `${Match.mode} · ${Match.map.name} · ${Match.slots} players`), cnt);
  const iv = setInterval(() => (cnt.textContent = Match.secondsLeft), 250);
  Sound.notify();
  const r = await dialog({ title: 'Your match is ready', icon: 'flag', body, dismissable: false, buttons: [{ id: 'd', label: 'Decline' }, { id: 'a', label: 'Accept', primary: true }] });
  clearInterval(iv);
  if (r === 'a') { Match.setReady(true); Match.accept(); toast('Accepted — launching match'); } else if (r === 'd') Match.decline();
});
Match.on('change', () => { if (Match.phase !== 'readycheck') { const sc = document.querySelector('#overlay-layer .scrim'); if (sc && sc.querySelector('.dialog-icon') && sc._close && /match is ready/.test(sc.textContent)) sc._close(null); } });
Match.on('launched', () => OS.notify({ app: 'gamecenter', title: 'Match in progress', text: `Racing on ${Match.map.name}. Good luck!`, tag: 'match', silent: true }));
Match.on('finished', (res) => {
  Feed.postResult(res);
  OS.notify({ app: 'gamecenter', title: `Race finished — P${res.pos} of ${res.of}`, text: `${res.map} · ${res.time} · +${res.xp} XP`, tag: 'match', actions: [{ label: 'Share to Feed', action: () => OS.launch('feed') }, { label: 'Results', primary: true, action: () => OS.launch('gamecenter', { tab: 'history' }) }] });
});
Comms.on('message', (m) => {
  if (m.me || OS.isForeground('radio')) return;
  const ch = Comms.channel(m.ch);
  if (m.ch === Comms.current && (m.kind === 'text' || Math.random() < 0.25)) OS.notify({ app: 'radio', title: `${m.from} · ${ch.name}`, text: m.text, tag: 'comms', silent: m.kind === 'voice' });
});
