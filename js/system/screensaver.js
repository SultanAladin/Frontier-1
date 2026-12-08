// Screen saver ("Daydream") service + the built-in savers. Starts after the configured idle timeout,
// or on demand (quick settings tile, home header, Settings › Display › Screen saver › Start now).
// A tap dismisses it; tapping a live card dismisses and opens the related app.
// C++ port: ScreenSaverService (idle timer + inhibitors) hosting ScreenSaver views on the top layer.
import { OS } from '../core/os.js';
import { Settings } from '../core/store.js';
import { h, el, esc, Loop, fitCanvas, clamp } from '../core/util.js';
import { icon } from '../core/icons.js';
import { Sound } from '../core/sound.js';
import { Vehicle } from '../core/vehicle.js';
import { Match } from '../services/match.js';
import { Comms } from '../services/comms.js';
import { SolidView } from '../gfx/solid.js';
import { CV } from '../gfx/controlvehicle.js';
import { clockStr, tempStr } from './shell.js';
import { Clusters, CLUSTERS } from '../services/clusters.js';
import { ClusterGL, clusterReading } from '../gfx/clustergl.js';
import { ParticleField, PARTICLE_PRESETS, PARTICLE_IDS } from '../gfx/particles.js';

const dev = () => document.getElementById('device');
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

/* Image screen savers — the particle artworks shipped in assets/savers/. */
export const SAVER_IMAGES = [
  { id: 'koi', name: 'Koi', src: 'assets/savers/koi.jpg', tint: '#ff9a4a' },
  { id: 'silk', name: 'Silk', src: 'assets/savers/silk.jpg', tint: '#9fd8da' },
  { id: 'abyss', name: 'Abyss', src: 'assets/savers/abyss.jpg', tint: '#4a8bff' },
  { id: 'bloom', name: 'Bloom', src: 'assets/savers/bloom.jpg', tint: '#3dffa8' },
];
// Ken Burns moves: [scale from, scale to, x from, x to, y from, y to] (% translate)
const KB = [[1.04, 1.16, -1.5, 1.5, 0.5, -1], [1.16, 1.05, 1.5, -1, -1, 1], [1.06, 1.18, 0, -2, 1, -0.5], [1.15, 1.04, -1, 1, -1.2, 0.8]];

/* ================================ savers ================================ */
export const SAVERS = [
  {
    id: 'gallery', name: 'Particle gallery', desc: 'Slow cinematic slideshow of the particle artworks',
    mount(root, S, open, opts = {}) {
      root.classList.add('ss-gallery');
      const pick = opts.image ?? Settings.get('display.saverImage');
      const list = SAVER_IMAGES.filter((m) => pick === 'all' || !pick || m.id === pick);
      const imgs = list.length ? list : SAVER_IMAGES;
      const layers = [h('div.ssg-img'), h('div.ssg-img')];
      const shade = h('div.ssg-shade'), info = h('div.ssg-info'), dots = h('div.ssg-dots');
      root.append(...layers, shade, info, ...(imgs.length > 1 ? [dots] : []));
      dots.innerHTML = imgs.map(() => '<i></i>').join('');
      const HOLD = opts.hold ?? 14000;
      let k = Math.floor(Math.random() * imgs.length), front = 0, n = 0;
      const show = () => {
        const m = imgs[k % imgs.length], L = layers[front], mv = KB[n++ % KB.length];
        L.style.backgroundImage = `url(${m.src})`;
        L.style.setProperty('--s0', mv[0]); L.style.setProperty('--s1', mv[1]);
        L.style.setProperty('--x0', mv[2] + '%'); L.style.setProperty('--x1', mv[3] + '%');
        L.style.setProperty('--y0', mv[4] + '%'); L.style.setProperty('--y1', mv[5] + '%');
        L.style.setProperty('--hold', (HOLD + 2600) + 'ms');
        L.classList.remove('kb'); void L.offsetWidth; L.classList.add('kb', 'on');
        layers[1 - front].classList.remove('on');
        root.style.setProperty('--ssg-tint', m.tint);
        info.querySelector('.n') && (info.querySelector('.n').textContent = m.name);
        [...dots.children].forEach((d, i) => d.classList.toggle('on', i === k % imgs.length));
        front = 1 - front; k++;
      };
      const tick = () => { info.innerHTML = `<div class="t num">${clockStr()}</div><div class="d">${dateStr()}</div><div class="n">${esc(imgs[(k - 1 + imgs.length) % imgs.length].name)}</div>`; };
      show(); S.every(1000, tick);
      if (imgs.length > 1) { const iv = setInterval(show, HOLD); S.own(() => clearInterval(iv)); }
    },
  },
  {
    id: 'particles', name: 'Particle field', desc: 'Live GPU particle flows — koi, silk, abyss, bloom and more',
    mount(root, S, open, opts = {}) {
      root.classList.add('ss-particles');
      const cv = h('canvas'); cv.width = 1600; cv.height = 900;
      const name = h('div.ssp-name'), clock = h('div.ssg-info');
      root.append(cv, clock, name);
      const order = opts.preset ? [opts.preset] : PARTICLE_IDS.slice().sort(() => Math.random() - 0.5);
      const pf = new ParticleField(cv, { preset: order[0], accent: Settings.get('display.accent') });
      if (!pf.ok) { clock.innerHTML = '<div class="d">GPU particles unavailable</div>'; return; }
      S.own(() => pf.destroy());
      let t = 10 + Math.random() * 30, idx = 0, since = 0, fade = 1;
      const label = () => { name.textContent = PARTICLE_PRESETS[order[idx]].name; name.classList.remove('in'); void name.offsetWidth; name.classList.add('in'); };
      label();
      S.loop((dt) => {
        t += Math.min(dt, 0.1); since += dt;
        // every 40 s: fade out → switch preset → fade in
        if (order.length > 1 && since > 40) { fade = Math.max(0, fade - dt / 1.2); if (fade === 0) { idx = (idx + 1) % order.length; pf.setPreset(order[idx]); since = 0; label(); } }
        else fade = Math.min(1, fade + dt / 1.2);
        cv.style.opacity = fade;
        pf.render(t);
      });
      S.every(1000, () => { clock.innerHTML = `<div class="t num">${clockStr()}</div><div class="d">${dateStr()}</div>`; });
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
      specs.innerHTML = [['Power', `${perf.power ?? '—'} kW`], ['0–100', `${perf.accel ?? '—'} s`], ['Top speed', `${perf.top ?? '—'} km/h`], ['Drivetrain', Vehicle.config.drivetrain?.layout ?? 'AWD']].map(([k, v]) => `<div><span class="cap">${k}</span><b class="num">${v}</b></div>`).join('');
      S.every(1000, () => { clock.innerHTML = `<div class="t num">${clockStr()}</div><div class="dim">${dateStr()}</div>`; });
    },
  },
  {
    id: 'cluster', name: 'Instrument cluster', desc: 'Your cluster design (Cockpit app), live',
    mount(root, S, open, opts = {}) {
      root.classList.add('ss-cluster');
      const cv = h('canvas'); root.append(cv);
      // GPU path: the design chosen in Cockpit, with its bespoke start-up + calibration sweep.
      const theme = Number.isInteger(opts.theme) ? opts.theme : Clusters.theme;
      const slot = ClusterGL.slot(theme);
      if (slot) {
        root.classList.add('gpu');
        cv.width = 1280; cv.height = 480; slot.boot();
        const c = CLUSTERS[theme];
        const foot = h('div.ss-cl-foot'); root.append(foot);
        S.own(() => ClusterGL.release(slot));
        let t = 0;
        S.loop((dt) => { t += dt; slot.draw(clusterReading('live', t, dt, Vehicle, theme)); ClusterGL.present(slot); ClusterGL.blit(cv); });
        S.every(1000, () => { foot.innerHTML = `<span class="num">${clockStr()}</span><i></i><span>${esc(c.title)}</span><i></i><span class="num">ODO ${Math.round(Vehicle.s.odo).toLocaleString()} km · ${tempStr(Vehicle.s.outside)}</span>`; });
        return;
      }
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
  start(id, opts = {}) {
    if (this.active) this.stop(true);
    const def = SAVERS.find((s) => s.id === id) || this.current;
    OS.emit('closepanels');
    const root = h('div.saver'), S = scope();
    const open = (app) => { this.stop(); OS.launch(app); };
    try { def.mount(root, S, open, opts); } catch (e) { console.error(e); }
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
