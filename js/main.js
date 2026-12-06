// Frontier OS entry point: display scaling, boot sequence, system services wiring, app registration.
import { OS } from './core/os.js';
import { Settings, Store } from './core/store.js';
import { h, Display, Loop } from './core/util.js';
import { ICON_DEFS, icon } from './core/icons.js';
import { dialog, toast } from './core/ui.js';
import { Sound } from './core/sound.js';
import { buildShell, Shade } from './system/shell.js';
import { Launcher } from './system/launcher.js';
import { Screensaver } from './system/screensaver.js';
import { WireView, GPU } from './gfx/wire.js';
import { buildCarMesh, G, adoptControlVehicle } from './gfx/carmesh.js';
import { CV } from './gfx/controlvehicle.js';
import { Match } from './services/match.js';
import { Comms } from './services/comms.js';
import { Feed } from './services/feed.js';
import { Contacts } from './services/contacts.js';
import { Vehicle } from './core/vehicle.js';
import { Games } from './services/games.js';
import { Wallet } from './services/wallet.js';
import { Lighting } from './services/lighting.js';
import { SolidView } from './gfx/solid.js';
import { Themes } from './services/themes.js';
import { Sensors } from './services/sensors.js';
import { Clusters } from './services/clusters.js';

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
import './apps/messaging.js';
import './apps/lobbies.js';
import './apps/lighting.js';
import './apps/magazines.js';
import './apps/clusters.js';
import './apps/sensors.js';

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
// exterior lamps / cabin glow on every 3D car follow the Lighting app
SolidView.emissiveSource = () => Lighting.emissive();
Lighting.on('change', () => SolidView.refreshEmissive());
await CV.load();
adoptControlVehicle();

/* ---------------- shell ---------------- */
buildShell(Launcher);
Launcher.build();
OS.home();
Screensaver.init();
OS.debug = { Shade, Launcher, Screensaver, Games, Wallet, Lighting, Themes, Settings, Sensors, Clusters }; // console / test hooks
window.FrontierSaver = Screensaver; // debug handle
window.FrontierShade = Shade; // debug handle

/* ---------------- boot sequence ---------------- */
const EMBLEM = `<svg class="bt-mark" viewBox="0 0 200 200" fill="none">
  <defs>
    <linearGradient id="btg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2ee6d6"/><stop offset=".55" stop-color="#3d8bff"/><stop offset="1" stop-color="#ff6a1a"/></linearGradient>
    <linearGradient id="btf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2ee6d6" stop-opacity=".28"/><stop offset="1" stop-color="#ff6a1a" stop-opacity=".1"/></linearGradient>
  </defs>
  <path class="bt-hex" d="M100 10 178 55v90l-78 45-78-45V55z" stroke="url(#btg)" stroke-width="4" fill="url(#btf)"/>
  <path class="bt-f" d="M72 150V52h66M72 98h48" stroke="#fff" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>
  <path class="bt-chev" d="M118 128l20 22 20-22" stroke="#ff6a1a" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

/* Brand boot animation (Samsung/Android-style): emblem draws itself, light sweep and letter reveal,
   then the wireframe car powers up while system services start. Tap to skip.
   C++ port: BootAnimation scene with the same timeline (0–2.6 s brand, 2.6 s+ services). */
function boot() {
  const L = document.getElementById('boot-layer');
  const b = h('div.boot.bt');
  const brand = h('div.bt-brand', { html: EMBLEM });
  const word = h('div.bt-word', { html: [...'FRONTIER'].map((c, i) => `<span style="--i:${i}">${c}</span>`).join('') });
  brand.append(word, h('div.bt-tag', 'Drive · Play · Connect'));
  const rings = h('div.bt-rings', h('i'), h('i'), h('i'));
  const stage2 = h('div.bt-s2');
  const cv = h('canvas');
  const bar = h('div.boot-bar', h('i'));
  const log = h('div.boot-log');
  stage2.append(cv, bar, log);
  b.append(rings, brand, stage2, h('div.bt-foot', { html: `Powered by <b>Frontier OS</b> ${OS.version} · build ${OS.build}` }));
  L.append(b);
  requestAnimationFrame(() => b.classList.add('go'));
  setTimeout(() => Sound.success?.(), 900);
  let view = null, rm = null;
  const steps = ['Mounting system partitions', 'Starting vehicle bus bridge', () => `Initialising renderer — ${GPU.info}`, 'Loading package manager', 'Connecting team comms', 'Syncing contacts & feed', 'Starting launcher'];
  let i = 0, done = false;
  const step = () => {
    if (done) return;
    const s = steps[i]; log.textContent = typeof s === 'function' ? s() : s + '…';
    bar.firstChild.style.width = ((i + 1) / steps.length) * 100 + '%';
    if (++i < steps.length) setTimeout(step, 360); else setTimeout(finish, 650);
  };
  const stage = () => {
    if (done) return;
    b.classList.add('s2');
    view = new WireView(cv, { mesh: buildCarMesh(Vehicle.config), yaw: -2.4, pitch: 0.28, dist: 7.6, interactive: false, target: [0, 0.5, 0], fov: 0.55 });
    view.setColors({ [G.BODY]: ['#2ee6d6', 0.7], [G.GLASS]: ['#2ee6d6', 0.35], [G.FRAME]: ['#2e7bff', 0.3], [G.ENGINE]: ['#3dffa8', 0.8], [G.GEARBOX]: ['#3dffa8', 0.7], [G.DRIVE_F]: ['#3dffa8', 0.6], [G.DRIVE_R]: ['#3dffa8', 0.6], [G.SUSP]: ['#3dffa8', 0.5], [G.BRAKES]: ['#ff8a1a', 0.6], [G.FL]: ['#ff8a1a', 0.9], [G.FR]: ['#2ee6d6', 0.9], [G.RL]: ['#ff8a1a', 0.9], [G.RR]: ['#2ee6d6', 0.9], [G.AERO]: ['#2ee6d6', 0.7], [G.INTERIOR]: ['#2ee6d6', 0.2], [G.GROUND]: ['#2ee6d6', 0.25] });
    view.intensity = 0; view.goal.yaw = -0.7;
    const t0 = performance.now();
    rm = Loop.add(() => { if (view) view.intensity = Math.min(1, (performance.now() - t0) / 1400); });
    if (!window.FrontierBoot) step();
  };
  const finish = () => {
    if (done) return; done = true; rm?.();
    b.classList.add('out');
    setTimeout(() => { view?.destroy(); L.innerHTML = ''; welcome(); }, 800);
  };
  // `?holdboot` freezes the animation for screenshots/QA; window.FrontierBoot.stage()/finish() drive it manually.
  if (new URLSearchParams(location.search).has('holdboot')) { window.FrontierBoot = { stage, finish, step }; return; }
  Promise.all([GPU.ready, new Promise((r) => setTimeout(r, 2600))]).then(stage);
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

// Messaging+ → system notifications (heads-up + control-centre feed).
Contacts.on('message', (c, m) => {
  if (!m || m.from === 'me' || m.kind === 'system' || c.muted || c.request || OS.isForeground('messaging')) return;
  const who = Contacts.person(m.from).name;
  const text = m.kind === 'text' ? m.text : m.kind === 'photo' ? 'Sent a photo' : m.kind === 'like' ? m.text : m.kind === 'invite' ? 'Sent a lobby invite' : 'Sent an attachment';
  OS.notify({ app: 'messaging', title: c.type === 'group' ? `${who} · ${Contacts.title(c)}` : who, text, tag: 'conv-' + c.id, onClick: () => OS.launch('messaging', { conv: c.id }),
    actions: [{ label: 'Mark read', action: () => Contacts.markRead(c.id) }, { label: 'Open', primary: true, action: () => OS.launch('messaging', { conv: c.id }) }] });
});
