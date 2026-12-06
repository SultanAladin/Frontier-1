// Screen saver ("Daydream") service + the built-in savers. Starts after the configured idle timeout,
// or on demand (quick settings tile, home header, Settings › Display › Screen saver › Start now).
// A tap dismisses it; tapping a live card dismisses and opens the related app.
// C++ port: ScreenSaverService (idle timer + inhibitors) hosting ScreenSaver views on the top layer.
import { OS } from '../core/os.js';
import { Settings, Store } from '../core/store.js';
import { h, el, esc, $, Loop, fitCanvas, clamp, timeAgo } from '../core/util.js';
import { icon } from '../core/icons.js';
import { avatar } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Vehicle } from '../core/vehicle.js';
import { Match } from '../services/match.js';
import { Comms } from '../services/comms.js';
import { Feed } from '../services/feed.js';
import { Wallet, ASSETS, fmtAmt } from '../services/wallet.js';
import { WireView } from '../gfx/wire.js';
import { SolidView } from '../gfx/solid.js';
import { CV } from '../gfx/controlvehicle.js';
import { buildCarMesh, G } from '../gfx/carmesh.js';
import { clockStr, tempStr, speedStr } from './shell.js';

const dev = () => document.getElementById('device');
const greet = () => { const hr = new Date().getHours(); return hr < 5 ? 'Late night' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'; };
const dateStr = (d = new Date()) => d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

/** Helper owning subscriptions/timers for one saver instance. */
function scope() {
  const offs = [];
  return {
    on(em, ev, fn) { offs.push(em.on(ev, fn)); },
    every(ms, fn) { fn(); const t = setInterval(fn, ms); offs.push(() => clearInterval(t)); },
    loop(fn) { offs.push(Loop.add(fn)); },
    own(fn) { offs.push(fn); },
    destroy() { offs.forEach((f) => { try { f(); } catch {} }); },
  };
}
const xrayColors = (view) => {
  const p = Vehicle.paint.zones.body;
  view.setColors({ [G.BODY]: ['#2ee6d6', 0.55], [G.GLASS]: ['#2ee6d6', 0.25], [G.FRAME]: ['#2e7bff', 0.18], [G.ENGINE]: ['#3dffa8', 0.75], [G.GEARBOX]: ['#3dffa8', 0.6], [G.DRIVE_F]: ['#3dffa8', Vehicle.config.drivetrain.layout === 'RWD' ? 0.08 : 0.6], [G.DRIVE_R]: ['#3dffa8', Vehicle.config.drivetrain.layout === 'FWD' ? 0.08 : 0.6], [G.SUSP]: ['#3dffa8', 0.45], [G.BRAKES]: [Vehicle.paint.zones.calipers, 0.5], [G.FL]: ['#ff8a1a', 0.9], [G.FR]: ['#ff8a1a', 0.9], [G.RL]: ['#ff8a1a', 0.9], [G.RR]: ['#ff8a1a', 0.9], [G.AERO]: [p, 0.8], [G.INTERIOR]: ['#2ee6d6', 0.15], [G.GROUND]: ['#2ee6d6', 0.2] });
};
const fmt2 = (n) => String(n).padStart(2, '0');

/* ================================ savers ================================ */
export const SAVERS = [
  {
    id: 'dashboard', name: 'Dashboard', desc: 'Clock, x-ray vehicle with tyre pressures, match, comms and wallet',
    mount(root, S, open) {
      root.classList.add('ss-dash');
      const clock = h('div.ssd-clock'), veh = h('div.card.ssd-vehicle.hud-frame'), side = h('div.ssd-side');
      root.append(clock, veh, side);
      S.every(1000, () => {
        const t = clockStr().split(' ');
        clock.innerHTML = `<div><div class="t">${t[0]}${t[1] ? `<small>${t[1]}</small>` : ''}</div><div class="d">${dateStr()}</div></div><div class="g"><div class="big">${tempStr(Vehicle.s.outside)}</div><div class="dim">${greet()}, ${esc(Settings.get('system.driverName'))}</div></div>`;
      });
      // vehicle x-ray (top view) + TPMS
      const cv = h('canvas'); veh.append(cv);
      const head = h('div.wv-head'); veh.append(head);
      const tires = [0, 1, 2, 3].map((i) => { const t = h('div.wv-tire'); Object.assign(t.style, [{ left: '17%', top: '28%' }, { right: '17%', top: '28%' }, { left: '17%', bottom: '30%' }, { right: '17%', bottom: '30%' }][i]); veh.append(t); return t; });
      const foot = h('div.wv-foot'); veh.append(foot);
      const view = new WireView(cv, { mesh: buildCarMesh(Vehicle.config, { detail: 0.8 }), yaw: 0, pitch: 1.5, dist: 9.6, target: [0, 0.3, 0], interactive: false, fov: 0.55 });
      xrayColors(view); S.own(() => view.destroy());
      let tt = 0; view.onFrame = (dt) => { tt += dt; view.goal.yaw = Math.sin(tt * 0.22) * 0.3; view.goal.pitch = 1.3 + Math.sin(tt * 0.17) * 0.14; };
      const upd = () => {
        head.innerHTML = `<div><div class="cap">Vehicle</div><div class="h2">${esc(Vehicle.config.name)}</div></div><div style="text-align:right"><div class="cap">Drive mode</div><div class="h3 accent">${Vehicle.s.driveMode.toUpperCase()}</div></div>`;
        Vehicle.s.tires.forEach((t, i) => (tires[i].innerHTML = `<b>${Math.round(t.p * 100)}</b><small> kPa</small><span>${Math.round(t.t)}°C</span>`));
        foot.innerHTML = `<div><span class="cap">Range</span><b>${Vehicle.rangeKm} km</b></div><div><span class="cap">Odometer</span><b>${Math.round(Vehicle.s.odo).toLocaleString()} km</b></div><div><span class="cap">Setup</span><b>${Vehicle.config.drivetrain.layout} · ${Vehicle.config.gearbox.mode === 'auto' ? 'Auto' : 'Manual'}</b></div><div><span class="cap">Fuel</span><b>${Math.round(Vehicle.s.fuel * 100)}%</b></div>`;
      };
      upd(); S.on(Vehicle, 'state', upd);
      veh.onclick = () => open('vehicle');
      // side: match, comms, PixelCoin, feed
      const match = h('div.card.w-match'), comms = h('div.card.w-comms'), coin = h('div.card.ssd-coin'), feed = h('div.card.ssd-feed');
      side.append(h('div.w-row', match, comms), coin, feed);
      const updMatch = () => {
        const ph = Match.phase;
        const slots = Array.from({ length: Match.slots }, (_, i) => `<i class="${i < Match.filled && ph !== 'idle' && ph !== 'searching' ? 'on' : ''}"></i>`).join('');
        let main, sub;
        if (ph === 'idle') { main = '<span class="h2">Ready to race?</span>'; sub = 'Tap to find a match'; }
        else if (ph === 'searching') { main = '<span class="h2">Searching<span class="dim">…</span></span>'; sub = Match.mode; }
        else if (ph === 'lobby') { main = `<span class="count">${fmt2(Math.floor(Match.secondsLeft / 60))}:${fmt2(Match.secondsLeft % 60)}</span>`; sub = `${Match.map.name} · ${Match.mode}`; }
        else if (ph === 'readycheck') { main = '<span class="h2 accent">Match ready!</span>'; sub = 'Tap to accept'; }
        else { main = `<span class="h2">${ph === 'launching' ? 'Launching…' : 'In match'}</span>`; sub = Match.map.name; }
        match.innerHTML = `<div class="row"><span class="cap grow">Game Center</span>${ph !== 'idle' ? '<span class="tag accent">LIVE</span>' : ''}</div><div style="margin-top:10px">${main}</div><div class="dim ellipsis" style="margin-top:6px">${esc(sub)}</div><div class="w-slots">${slots}</div>`;
      };
      updMatch(); S.on(Match, 'change', updMatch);
      match.onclick = () => { if (Match.phase === 'idle') Match.queue(); open('gamecenter'); };
      const updComms = () => {
        const ch = Comms.channel(); const sp = Comms.speaking && Comms.speaking.ch === ch.id ? Comms.speaking.member : null;
        comms.innerHTML = `<div class="row"><span class="cap grow">Comms · ${ch.freq}</span>${sp ? '<span class="tag ok">RX</span>' : ''}</div><div class="h2" style="margin-top:10px">${esc(ch.name)}</div><div class="dim ellipsis" style="margin-top:6px">${sp ? `${esc(sp.name)} is speaking…` : `${ch.members.filter((m) => m.online).length} online`}</div><div class="talkers"></div>`;
        const tk = $(comms, '.talkers'); ch.members.slice(0, 5).forEach((m) => { const a = avatar(m.name, 44); if (m.speaking) a.classList.add('speaking'); if (!m.online) a.style.opacity = 0.35; tk.append(a); });
      };
      updComms(); S.on(Comms, 'change', updComms);
      comms.onclick = () => open('radio');
      const spark = h('canvas.ssd-spark');
      const updCoin = () => {
        const ch = Wallet.change24('PXC');
        coin.innerHTML = `<div class="row"><span class="cap grow">PixelCoin · 24 h</span><span class="tag ${ch >= 0 ? 'ok' : 'live'}">${ch >= 0 ? '▲' : '▼'} ${(Math.abs(ch) * 100).toFixed(2)}%</span></div><div class="row" style="margin-top:8px;align-items:baseline"><span class="ssd-big num">${Wallet.rate('PXC').toFixed(2)}</span><span class="dim">CR / PXC</span><span class="grow"></span><span class="dim">Wallet <b class="num" style="color:var(--text)">${fmtAmt('PXC', Wallet.balance('PXC'))}</b></span></div>`;
        coin.append(spark); drawSpark(spark, Wallet.history('PXC').slice(-96).map((p) => p.v), ch >= 0 ? '#3dffa8' : '#ff4d6d');
      };
      updCoin(); S.on(Wallet, 'rates', updCoin);
      coin.onclick = () => open('exchange');
      const updFeed = () => { const p = Feed.latest; if (!p) return; feed.innerHTML = ''; feed.append(avatar(p.author, 56), h('div.grow', { html: `<div class="row"><b>${esc(p.author)}</b><span class="faint">· ${timeAgo(p.t)}</span></div><div class="txt dim">${esc(p.text)}</div>` })); };
      updFeed(); S.on(Feed, 'change', updFeed);
      feed.onclick = () => open('feed');
    },
  },
  {
    id: 'showroom', name: 'Showroom', desc: 'Your Controlled Integrator — solid, painted, on a turntable',
    mount(root, S) {
      root.classList.add('ss-show');
      const cv = h('canvas'); root.append(h('div.sss-floor'), cv);
      const info = h('div.sss-info'), clock = h('div.sss-clock'), specs = h('div.sss-specs');
      root.append(info, clock, specs);
      if (!CV.ready) { info.innerHTML = '<div class="h1">Vehicle model unavailable</div>'; return; }
      const view = new SolidView(cv, { paint: Vehicle.paint, yaw: 0.9, pitch: 0.2, dist: 7.6, target: [0, 0.5, 0], autoRotate: 0.18, interactive: false, fov: 0.5 });
      view.lights = 1; S.own(() => view.destroy());
      S.on(Vehicle, 'paint', () => view.setPaint(Vehicle.paint));
      const perf = Vehicle.performance();
      info.innerHTML = `<div class="cap">Frontier reference vehicle</div><div class="sss-name">${esc(Vehicle.config.name)}</div><div class="dim">${Vehicle.config.drivetrain.layout} · ${Vehicle.config.gearbox.mode === 'auto' ? 'Automatic' : 'Manual'} ${Vehicle.config.gearbox.gears}-speed · ${Vehicle.paint.finish} ${esc(Vehicle.paint.zones.body.toUpperCase())}</div>`;
      specs.innerHTML = [['Power', `${perf.power ?? '—'} kW`], ['0–100', `${perf.accel ?? '—'} s`], ['Top speed', `${perf.top ?? '—'} km/h`], ['Mesh', `${CV.stats.triangles.toLocaleString()} tris`]].map(([k, v]) => `<div><span class="cap">${k}</span><b class="num">${v}</b></div>`).join('');
      S.every(1000, () => { clock.innerHTML = `<div class="t num">${clockStr()}</div><div class="dim">${dateStr()}</div>`; });
    },
  },
  {
    id: 'hologram', name: 'X-ray hologram', desc: 'Rotating wireframe with live subsystem read-outs',
    mount(root, S) {
      root.classList.add('ss-holo');
      const cv = h('canvas'); root.append(cv);
      const view = new WireView(cv, { mesh: buildCarMesh(Vehicle.config), yaw: -2.2, pitch: 0.32, dist: 7.2, target: [0, 0.45, 0], interactive: false, autoRotate: 0.22, fov: 0.55 });
      xrayColors(view); view.setColors({ [G.GROUND]: ['#2ee6d6', 0.35], [G.ENGINE]: ['#3dffa8', 0.9] }); S.own(() => view.destroy());
      const L = h('div.ssh-col.left'), R = h('div.ssh-col.right'), top = h('div.ssh-top');
      root.append(top, L, R);
      const item = (k, v, c = '') => `<div class="ssh-item ${c}"><span class="cap">${k}</span><b class="num">${v}</b></div>`;
      S.every(500, () => {
        const s = Vehicle.s, c = Vehicle.config;
        top.innerHTML = `<div class="ssh-time num">${clockStr()}</div><div class="cap">${esc(c.name)} · systems nominal</div>`;
        L.innerHTML = item('Engine', `${Math.round(s.rpm)} rpm`) + item('Gear', s.gear) + item('Speed', speedStr(s.speed)) + item('Fuel', `${Math.round(s.fuel * 100)}%`);
        R.innerHTML = s.tires.map((t, i) => item(['FL', 'FR', 'RL', 'RR'][i] + ' tyre', `${Math.round(t.p * 100)} kPa · ${Math.round(t.t)}°`, t.p < 2.1 ? 'warn' : '')).join('');
      });
    },
  },
  {
    id: 'cluster', name: 'Sport cluster', desc: 'Red & white digital instrument cluster',
    mount(root, S) {
      root.classList.add('ss-cluster');
      const cv = h('canvas'); root.append(cv);
      let sweep = 0; const t0 = performance.now();
      S.loop(() => {
        const { w, h: H, ratio } = fitCanvas(cv); const g = cv.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, H);
        const s = Vehicle.s, el = (performance.now() - t0) / 1000;
        sweep = el < 1.2 ? Math.sin(el / 1.2 * Math.PI) : 0; // start-up needle sweep
        const sp = Math.max(s.speed / 320, sweep), rp = Math.max(s.rpm / 9000, sweep);
        const R = Math.min(H * 0.37, w * 0.17);
        gauge(g, w * 0.25, H * 0.52, R, sp, 320, 40, 'km/h', Math.round(s.speed));
        gauge(g, w * 0.75, H * 0.52, R, rp, 9, 1, '×1000 rpm', (s.rpm / 1000).toFixed(1), 0.78);
        g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `600 ${R * 0.62}px Rajdhani`; g.fillText(s.gear, w / 2, H * 0.5);
        g.fillStyle = 'rgba(255,255,255,.55)'; g.font = `500 ${R * 0.12}px Rajdhani`; g.fillText(s.driveMode.toUpperCase(), w / 2, H * 0.5 + R * 0.22);
        g.fillStyle = '#fff'; g.font = `500 ${R * 0.2}px Rajdhani`; g.fillText(clockStr(), w / 2, H * 0.12);
        g.fillStyle = 'rgba(255,255,255,.55)'; g.font = `500 ${R * 0.1}px Rajdhani`;
        g.fillText(`ODO ${Math.round(s.odo).toLocaleString()} km   ·   RANGE ${Vehicle.rangeKm} km   ·   ${tempStr(s.outside)}`, w / 2, H * 0.93);
      });
    },
  },
  {
    id: 'clock', name: 'Night clock', desc: 'Minimal drifting clock — OLED friendly',
    mount(root, S) {
      root.classList.add('ss-clock');
      const c = h('div.ssc'); root.append(c);
      let n = 0;
      S.every(1000, () => {
        c.innerHTML = `<div class="t num">${clockStr()}</div><div class="d">${dateStr()}</div><div class="n">${Match.phase !== 'idle' ? `${icon('flag')} ${esc(Match.map?.name || 'Match')} · ${Match.phase}` : OS.notifications.length ? `${icon('bell')} ${OS.notifications.length} notification${OS.notifications.length === 1 ? "" : "s"}` : ''}</div>`;
        if (n++ % 30 === 0) { c.style.left = 18 + Math.random() * 44 + '%'; c.style.top = 22 + Math.random() * 46 + '%'; }
      });
    },
  },
];

function drawSpark(c, vals, color) {
  requestAnimationFrame(() => {
    const { w, h: H, ratio } = fitCanvas(c); const g = c.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, H);
    const mn = Math.min(...vals), mx = Math.max(...vals), sx = w / (vals.length - 1), sy = (v) => H - 4 - (v - mn) / (mx - mn || 1) * (H - 8);
    const lg = g.createLinearGradient(0, 0, 0, H); lg.addColorStop(0, color + '55'); lg.addColorStop(1, color + '00');
    g.beginPath(); vals.forEach((v, i) => (i ? g.lineTo(i * sx, sy(v)) : g.moveTo(0, sy(v)))); g.lineTo(w, H); g.lineTo(0, H); g.fillStyle = lg; g.fill();
    g.beginPath(); vals.forEach((v, i) => (i ? g.lineTo(i * sx, sy(v)) : g.moveTo(0, sy(v)))); g.strokeStyle = color; g.lineWidth = 2; g.stroke();
  });
}
export { drawSpark };

function gauge(g, cx, cy, R, frac, max, step, unit, value, red = 2) {
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, ang = (f) => a0 + (a1 - a0) * f;
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = R * 0.07; g.beginPath(); g.arc(cx, cy, R, a0, a1); g.stroke();
  if (red < 1) { g.strokeStyle = 'rgba(255,40,60,.5)'; g.beginPath(); g.arc(cx, cy, R, ang(red), a1); g.stroke(); }
  const lg = g.createLinearGradient(cx - R, cy, cx + R, cy); lg.addColorStop(0, '#ff2d46'); lg.addColorStop(1, '#ff6a6a');
  g.strokeStyle = lg; g.shadowColor = '#ff2d46'; g.shadowBlur = 24; g.beginPath(); g.arc(cx, cy, R, a0, ang(clamp(frac, 0, 1))); g.stroke(); g.shadowBlur = 0;
  const n = max / step;
  for (let i = 0; i <= n * 2; i++) {
    const f = i / (n * 2), a = ang(f), major = i % 2 === 0, r0 = R * (major ? 0.8 : 0.85), r1 = R * 0.9;
    g.strokeStyle = f > red ? '#ff2d46' : major ? '#fff' : 'rgba(255,255,255,.4)'; g.lineWidth = major ? 3 : 1.5;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
    if (major) { g.fillStyle = f > red ? '#ff2d46' : 'rgba(255,255,255,.8)'; g.font = `500 ${R * 0.1}px Rajdhani`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(Math.round(f * max), cx + Math.cos(a) * R * 0.68, cy + Math.sin(a) * R * 0.68); }
  }
  // needle
  const a = ang(clamp(frac, 0, 1));
  g.strokeStyle = '#fff'; g.lineWidth = 4; g.shadowColor = '#fff'; g.shadowBlur = 12;
  g.beginPath(); g.moveTo(cx + Math.cos(a) * R * 0.3, cy + Math.sin(a) * R * 0.3); g.lineTo(cx + Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 0.95); g.stroke(); g.shadowBlur = 0;
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `600 ${R * 0.34}px Rajdhani`; g.fillText(value, cx, cy + R * 0.12);
  g.fillStyle = 'rgba(255,255,255,.5)'; g.font = `500 ${R * 0.09}px Rajdhani`; g.fillText(unit.toUpperCase(), cx, cy + R * 0.3);
  g.restore();
}

/* ================================ service ================================ */
export const Screensaver = {
  active: null,
  inhibitors: new Set(),
  get current() { return SAVERS.find((s) => s.id === Settings.get('display.saver')) || SAVERS[0]; },
  init() {
    const L = document.getElementById('saver-layer');
    this.layer = L;
    let last = Date.now();
    const poke = () => { last = Date.now(); };
    for (const ev of ['pointerdown', 'pointermove', 'keydown', 'wheel']) window.addEventListener(ev, poke, { capture: true, passive: true });
    setInterval(() => {
      const t = Settings.get('display.saverTimeout');
      if (!t || this.active || this.inhibitors.size || Comms.transmitting || document.querySelector('#overlay-layer .scrim') || document.querySelector('#boot-layer > *')) return;
      if (Date.now() - last > t * 1000) this.start();
    }, 1000);
    Match.on('readycheck', () => this.stop());
  },
  inhibit(k) { this.inhibitors.add(k); }, release(k) { this.inhibitors.delete(k); },
  start(id) {
    if (this.active) this.stop(true);
    const def = SAVERS.find((s) => s.id === id) || this.current;
    OS.emit('closepanels');
    const root = h('div.saver'), S = scope();
    const open = (app) => { this.stop(); OS.launch(app); };
    try { def.mount(root, S, open); } catch (e) { console.error(e); }
    const hint = h('div.saver-hint', { html: `${icon('lock')} Tap anywhere to return` });
    root.append(hint);
    root.addEventListener('pointerdown', (e) => { if (!e.target.closest('.card')) { e.preventDefault(); e.stopPropagation(); this.stop(); } });
    const kd = (e) => { e.preventDefault(); this.stop(); }; window.addEventListener('keydown', kd, { capture: true, once: true }); S.own(() => window.removeEventListener('keydown', kd, { capture: true }));
    this.layer.append(root);
    dev().dataset.saver = 'on';
    requestAnimationFrame(() => root.classList.add('in'));
    this.active = { def, root, S };
    OS.emit('saver', true);
  },
  stop(instant = false) {
    const a = this.active; if (!a) return;
    this.active = null; dev().dataset.saver = '';
    a.root.classList.remove('in');
    setTimeout(() => { a.S.destroy(); a.root.remove(); }, instant ? 0 : 420);
    Sound.tick(); OS.emit('saver', false);
  },
};
