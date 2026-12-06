// Configurator — vehicle setup: suspension, drivetrain, gearbox (auto/manual), engine, tyres, brakes, aero.
// Live WebGPU hologram highlights the subsystem being tuned.
import { OS } from '../core/os.js';
import { Store } from '../core/store.js';
import { h, el, esc, $, $$, fitCanvas, clamp } from '../core/util.js';
import { icon } from '../core/icons.js';
import { SliderRow, Seg, Switch, toast, dialog, prompt, contextMenu } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Vehicle, DEFAULT_CONFIG } from '../core/vehicle.js';
import { WireView } from '../gfx/wire.js';
import { buildCarMesh, G } from '../gfx/carmesh.js';

const clone = (o) => JSON.parse(JSON.stringify(o));
const CATS = [
  { id: 'overview', label: 'Overview', icon: 'car' },
  { id: 'suspension', label: 'Suspension', icon: 'spring' },
  { id: 'drivetrain', label: 'Drivetrain', icon: 'route' },
  { id: 'gearbox', label: 'Gearbox', icon: 'gear' },
  { id: 'engine', label: 'Engine', icon: 'engine' },
  { id: 'tires', label: 'Tyres', icon: 'tire' },
  { id: 'brakes', label: 'Brakes', icon: 'shield' },
  { id: 'aero', label: 'Aero', icon: 'wind' },
];
const VIEWS = { overview: [0.75, 0.42, 8.4], suspension: [0.9, 0.18, 6.6], drivetrain: [0, 1.5, 8.2], gearbox: [2.6, 0.7, 6.4], engine: [3.14, 1.0, 6.8], tires: [0.6, 0.25, 7], brakes: [1.57, 0.12, 6.4], aero: [2.3, 0.3, 8] };
const PRESETS = {
  Street: { suspension: { rideF: 125, rideR: 130, springF: 55, springR: 60, bumpF: 4, reboundF: 5, bumpR: 4, reboundR: 5, arbF: 4, arbR: 3, camberF: -1.2, camberR: -0.8, travel: 'comfort' }, engine: { map: 'comfort' }, gearbox: { mode: 'auto', style: 'normal' }, tires: { compound: 'medium' }, aero: { front: 2, rear: 2 } },
  Track: { suspension: { rideF: 95, rideR: 102, springF: 110, springR: 120, bumpF: 8, reboundF: 9, bumpR: 8, reboundR: 9, arbF: 8, arbR: 6, camberF: -3.2, camberR: -2.2, travel: 'track' }, engine: { map: 'track' }, gearbox: { style: 'track' }, tires: { compound: 'soft' }, aero: { front: 7, rear: 9 }, drivetrain: { tc: 2 } },
  Drift: { suspension: { rideF: 105, rideR: 110, springF: 95, springR: 80, arbF: 8, arbR: 3, camberF: -4.5, camberR: -1.0 }, drivetrain: { layout: 'RWD', diffRear: 'locked', tc: 0, esc: 'off' }, gearbox: { mode: 'manual' }, tires: { compound: 'hard', pressure: [2.1, 2.1, 2.6, 2.6] }, aero: { front: 2, rear: 3 } },
  Rally: { suspension: { rideF: 160, rideR: 165, springF: 50, springR: 55, bumpF: 5, reboundF: 6, bumpR: 5, reboundR: 6, travel: 'offroad' }, drivetrain: { layout: 'AWD', split: 45, diffCenter: 'lsd' }, tires: { compound: 'wet' }, aero: { front: 1, rear: 2 } },
};
function deepMerge(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) a[k] = deepMerge(a[k] || {}, b[k]); else a[k] = b[k]; } return a; }

OS.register({
  id: 'configurator', name: 'Configurator', category: 'Vehicle', version: '1.4.0', size: 38, rating: 4.9, dev: 'Frontier Motorsport',
  icon: { bg: ['#3a404d', '#15181e'] },
  desc: 'Set up your vehicle before the match: suspension geometry, drivetrain layout & differentials, automatic or manual gearbox with custom ratios, engine maps, tyres, brakes and aero.',
  permissions: 'Vehicle configuration',
  create(ctx) {
    const root = ctx.root; root.classList.add('cfg');
    let draft = clone(Vehicle.config);
    let cat = 'overview';
    const nav = h('div.cfg-nav');
    const stage = h('div.cfg-stage.hud-frame');
    const panel = h('div.cfg-panel');
    root.append(nav, stage, panel);

    // ---- 3D stage ----
    const cv = h('canvas.cfg-canvas'); stage.append(cv);
    const view = new WireView(cv, { mesh: buildCarMesh(draft), yaw: 0.75, pitch: 0.42, dist: 8.4, target: [0, 0.42, 0] });
    const stageHead = h('div.cfg-stage-head');
    const name = h('div.h1'); const sub = h('div.dim');
    stageHead.append(h('div', name, sub));
    const viewBtns = h('div.seg');
    [['3D', null], ['Top', [0, 1.5, 8.6]], ['Side', [1.57, 0.06, 7.2]], ['Front', [0, 0.1, 7.2]], ['Rear', [3.14, 0.2, 7.2]]].forEach(([l, v]) => { const b = h('button', l); b.onclick = () => { Sound.tick(); const p = v || VIEWS[cat]; view.view(p[0], p[1], p[2]); $$(viewBtns, 'button').forEach((x) => x.classList.toggle('on', x === b)); }; viewBtns.append(b); });
    stageHead.append(h('div.spacer'), viewBtns);
    const legend = h('div.cfg-legend');
    const statsBox = h('div.cfg-stats');
    const radar = h('canvas.cfg-radar');
    statsBox.append(radar, h('div.cfg-figs'));
    stage.append(stageHead, legend, statsBox);
    const dirtyTag = h('span.tag.accent.hidden', 'Unsaved changes');

    const colorize = () => {
      const dim = ['#2e7bff', 0.16], hi = (a = 0.95) => ['#3dffa8', a];
      const driven = { FWD: [1, 1, 0, 0], RWD: [0, 0, 1, 1], AWD: [1, 1, 1, 1] }[draft.drivetrain.layout];
      const wheel = (i) => (driven[i] ? ['#ff8a1a', 0.95] : ['#2ee6d6', 0.85]);
      const tireCol = (i) => { const p = draft.tires.pressure[i]; return p < 1.9 ? ['#2f7bff', 0.95] : p > 2.6 ? ['#ff3b4e', 0.95] : ['#3dffa8', 0.95]; };
      const base = { [G.BODY]: ['#2ee6d6', 0.32], [G.GLASS]: ['#2ee6d6', 0.16], [G.FRAME]: dim, [G.ENGINE]: dim, [G.GEARBOX]: dim, [G.DRIVE_F]: dim, [G.DRIVE_R]: dim, [G.SUSP]: dim, [G.BRAKES]: dim, [G.FL]: wheel(0), [G.FR]: wheel(1), [G.RL]: wheel(2), [G.RR]: wheel(3), [G.AERO]: ['#2ee6d6', 0.3], [G.INTERIOR]: ['#2ee6d6', 0.1], [G.GROUND]: ['#2ee6d6', 0.18] };
      const on = {
        overview: { [G.ENGINE]: hi(0.7), [G.GEARBOX]: hi(0.6), [G.DRIVE_F]: hi(draft.drivetrain.layout === 'RWD' ? 0.05 : 0.6), [G.DRIVE_R]: hi(draft.drivetrain.layout === 'FWD' ? 0.05 : 0.6), [G.SUSP]: hi(0.45), [G.BODY]: ['#2ee6d6', 0.5] },
        suspension: { [G.SUSP]: hi(), [G.FRAME]: ['#2e7bff', 0.35], [G.BODY]: ['#2ee6d6', 0.12] },
        drivetrain: { [G.ENGINE]: hi(0.8), [G.GEARBOX]: hi(), [G.DRIVE_F]: hi(draft.drivetrain.layout === 'RWD' ? 0.04 : 1), [G.DRIVE_R]: hi(draft.drivetrain.layout === 'FWD' ? 0.04 : 1), [G.BODY]: ['#2ee6d6', 0.12] },
        gearbox: { [G.GEARBOX]: hi(), [G.ENGINE]: ['#3dffa8', 0.3], [G.BODY]: ['#2ee6d6', 0.12] },
        engine: { [G.ENGINE]: hi(), [G.GEARBOX]: ['#3dffa8', 0.3], [G.BODY]: ['#2ee6d6', 0.12] },
        tires: { [G.FL]: tireCol(0), [G.FR]: tireCol(1), [G.RL]: tireCol(2), [G.RR]: tireCol(3), [G.BODY]: ['#2ee6d6', 0.12] },
        brakes: { [G.BRAKES]: ['#ff6a1a', 1], [G.BODY]: ['#2ee6d6', 0.12] },
        aero: { [G.AERO]: hi(), [G.BODY]: ['#2ee6d6', 0.6] },
      }[cat];
      view.setColors({ ...base, ...on });
      legend.innerHTML = cat === 'tires' ? '<span><i style="background:#2f7bff"></i>Under-inflated</span><span><i style="background:#3dffa8"></i>Optimal</span><span><i style="background:#ff3b4e"></i>Over-inflated</span>' : '<span><i style="background:#ff8a1a"></i>Driven wheels</span><span><i style="background:#2ee6d6"></i>Free wheels</span><span><i style="background:#3dffa8"></i>Selected system</span>';
    };
    let rebuildPending = false;
    const rebuild = () => { if (rebuildPending) return; rebuildPending = true; requestAnimationFrame(() => { rebuildPending = false; view.setMesh(buildCarMesh(draft)); }); };
    const changed = (geom) => { if (geom) rebuild(); colorize(); renderStats(); dirtyTag.classList.toggle('hidden', JSON.stringify(draft) === JSON.stringify(Vehicle.config)); };

    function renderStats() {
      const p = Vehicle.performance(draft);
      name.textContent = draft.name;
      sub.textContent = `${draft.drivetrain.layout} · ${draft.gearbox.gears}-speed ${draft.gearbox.mode} · ${p.power} hp · ${draft.weight} kg`;
      $(statsBox, '.cfg-figs').innerHTML = `<div><b class="num">${p.power}</b><span>hp</span></div><div><b class="num">${p.top}</b><span>km/h top</span></div><div><b class="num">${p.accel}</b><span>s 0–100</span></div>`;
      const { w, h: H, ratio } = fitCanvas(radar); const g = radar.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, H);
      const axes = [['SPEED', p.speedScore], ['ACCEL', p.accelScore], ['HANDLING', p.handling], ['BRAKING', p.braking], ['STABILITY', p.stability], ['COMFORT', p.comfort]];
      const cx = w / 2, cy = H / 2 + 4, R = Math.min(w, H) / 2 - 34;
      g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 1;
      for (let k = 1; k <= 4; k++) { g.beginPath(); axes.forEach((_, i) => { const a = -Math.PI / 2 + i * Math.PI * 2 / axes.length; const x = cx + Math.cos(a) * R * k / 4, y = cy + Math.sin(a) * R * k / 4; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.stroke(); }
      const acc = getComputedStyle(document.getElementById('device')).getPropertyValue('--accent').trim();
      g.beginPath(); axes.forEach(([, v], i) => { const a = -Math.PI / 2 + i * Math.PI * 2 / axes.length; const x = cx + Math.cos(a) * R * v / 100, y = cy + Math.sin(a) * R * v / 100; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
      g.fillStyle = acc + '44'; g.fill(); g.strokeStyle = acc; g.lineWidth = 2.5; g.stroke();
      g.fillStyle = 'rgba(255,255,255,.65)'; g.font = '600 12px Rajdhani'; g.textAlign = 'center';
      axes.forEach(([l, v], i) => { const a = -Math.PI / 2 + i * Math.PI * 2 / axes.length; g.fillText(`${l} ${v}`, cx + Math.cos(a) * (R + 20), cy + Math.sin(a) * (R + 16) + 4); });
    }

    // ---- nav ----
    const renderNav = () => {
      nav.innerHTML = '';
      nav.append(h('div.h2.cfg-title', 'Configurator'));
      CATS.forEach((c) => { const b = h('button.cfg-nav-item' + (c.id === cat ? '.on' : ''), { html: icon(c.icon) + `<span>${c.label}</span>` }); b.onclick = () => { Sound.tick(); select(c.id); }; nav.append(b); });
    };
    function select(id) { cat = id; renderNav(); const v = VIEWS[id]; view.view(v[0], v[1], v[2]); $$(viewBtns, 'button').forEach((x, i) => x.classList.toggle('on', i === 0)); colorize(); renderPanel(); }

    // ---- panel ----
    const sec = (title, ...kids) => h('div.cfg-sec', h('div.cap', title), ...kids);
    const sl = (label, obj, key, min, max, step, fmt, geom = false, after) => SliderRow(label, { min, max, step, value: obj[key], onInput: (v) => { obj[key] = v; changed(geom); after && after(v); } }, fmt);
    const seg = (items, obj, key, after) => Seg(items.map((i) => (typeof i === 'string' ? { id: i, label: i[0].toUpperCase() + i.slice(1) } : i)), obj[key], (v) => { obj[key] = v; changed(true); after && after(v); }, 'block');
    const pair = (a, b) => h('div.cfg-pair', a, b);
    const mm = (v) => v + ' mm', pct = (v) => v + '%';

    function renderPanel() {
      panel.innerHTML = '';
      const body = h('div.cfg-pbody.scroll');
      const c = draft;
      const P = {
        overview() {
          const nm = h('div.field', { html: icon('edit') }); const inp = h('input', { value: c.name, maxlength: 24 }); inp.addEventListener('keydown', (e) => e.stopPropagation()); inp.oninput = () => { c.name = inp.value; changed(); }; nm.append(inp);
          const pres = h('div.cfg-presets');
          Object.keys(PRESETS).forEach((n) => { const b = h('button.cfg-preset', { html: `<b>${n}</b><span>${{ Street: 'Comfort & compliance', Track: 'Max grip & downforce', Drift: 'RWD, locked diff', Rally: 'Tall ride, AWD' }[n]}</span>` }); b.onclick = () => { draft = deepMerge(clone(DEFAULT_CONFIG), PRESETS[n]); draft.name = c.name; changed(true); renderPanel(); toast(`${n} preset loaded — apply to save`); }; pres.append(b); });
          const saved = Store.get('cfg.presets', {});
          const savedList = h('div.list');
          Object.keys(saved).forEach((n) => { const r = h('div.list-item', { html: `<div class="li-icon">${icon('save')}</div><div class="li-text"><div class="li-title">${esc(n)}</div><div class="li-sub">${saved[n].drivetrain.layout} · ${saved[n].gearbox.mode} · ${saved[n].tires.compound}</div></div>` }); const del = h('button.icon-btn.ghost.sm', { html: icon('trash') }); del.onclick = (e) => { e.stopPropagation(); delete saved[n]; Store.set('cfg.presets', saved); renderPanel(); }; r.append(del); r.onclick = () => { draft = clone(saved[n]); changed(true); renderPanel(); toast(`Loaded “${n}”`); }; savedList.append(r); });
          const saveBtn = h('button.btn.block', { html: icon('save') + 'Save current as preset' });
          saveBtn.onclick = async () => { const n = await prompt({ title: 'Preset name', value: c.name + ' setup' }); if (n) { saved[n] = clone(draft); Store.set('cfg.presets', saved); renderPanel(); toast('Preset saved'); } };
          const sum = h('div.cfg-summary', { html: [['Drivetrain', `${c.drivetrain.layout}${c.drivetrain.layout === 'AWD' ? ` ${c.drivetrain.split}/${100 - c.drivetrain.split}` : ''}`], ['Gearbox', `${c.gearbox.gears}-spd ${c.gearbox.mode}`], ['Ride height', `${c.suspension.rideF}/${c.suspension.rideR} mm`], ['Springs', `${c.suspension.springF}/${c.suspension.springR} N/mm`], ['Tyres', c.tires.compound], ['Brake bias', c.brakes.bias + '% F'], ['Aero', `${c.aero.front}/${c.aero.rear}`], ['Engine map', c.engine.map]].map(([a, b]) => `<div><span class="cap">${a}</span><b>${esc(String(b))}</b></div>`).join('') });
          return [sec('Vehicle name', nm), sec('Setup summary', sum), sec('Quick presets', pres), sec('My presets', Object.keys(saved).length ? savedList : h('div.faint', 'No saved presets yet'), saveBtn)];
        },
        suspension() {
          const s = c.suspension;
          const travel = seg([{ id: 'comfort', label: 'Comfort' }, { id: 'sport', label: 'Sport' }, { id: 'track', label: 'Track' }, { id: 'offroad', label: 'Off-road' }], s, 'travel', (v) => { Object.assign(s, { comfort: { rideF: 125, rideR: 130, springF: 55, springR: 60, bumpF: 4, bumpR: 4, reboundF: 5, reboundR: 5 }, sport: { rideF: 105, rideR: 112, springF: 85, springR: 95, bumpF: 6, bumpR: 6, reboundF: 7, reboundR: 8 }, track: { rideF: 92, rideR: 100, springF: 115, springR: 125, bumpF: 8, bumpR: 8, reboundF: 9, reboundR: 9 }, offroad: { rideF: 165, rideR: 170, springF: 45, springR: 50, bumpF: 4, bumpR: 4, reboundF: 6, reboundR: 6 } }[v]); changed(true); renderPanel(); });
          return [sec('Character', travel),
            sec('Ride height', pair(sl('Front', s, 'rideF', 80, 180, 1, mm, true), sl('Rear', s, 'rideR', 80, 180, 1, mm, true))),
            sec('Spring rate', pair(sl('Front', s, 'springF', 30, 160, 1, (v) => v + ' N/mm', true), sl('Rear', s, 'springR', 30, 160, 1, (v) => v + ' N/mm', true))),
            sec('Damper — bump', pair(sl('Front', s, 'bumpF', 1, 12, 1), sl('Rear', s, 'bumpR', 1, 12, 1))),
            sec('Damper — rebound', pair(sl('Front', s, 'reboundF', 1, 12, 1), sl('Rear', s, 'reboundR', 1, 12, 1))),
            sec('Anti-roll bars', pair(sl('Front', s, 'arbF', 1, 10, 1), sl('Rear', s, 'arbR', 1, 10, 1))),
            sec('Camber', pair(sl('Front', s, 'camberF', -5, 0, 0.1, (v) => v.toFixed(1) + '°'), sl('Rear', s, 'camberR', -5, 0, 0.1, (v) => v.toFixed(1) + '°'))),
            sec('Toe', pair(sl('Front', s, 'toeF', -0.5, 0.5, 0.05, (v) => v.toFixed(2) + '°'), sl('Rear', s, 'toeR', -0.5, 0.5, 0.05, (v) => v.toFixed(2) + '°')))];
        },
        drivetrain() {
          const d = c.drivetrain;
          const diffs = [{ id: 'open', label: 'Open' }, { id: 'lsd', label: 'LSD' }, { id: 'viscous', label: 'Viscous' }, { id: 'locked', label: 'Locked' }];
          const out = [sec('Layout', seg([{ id: 'FWD', label: 'FWD' }, { id: 'RWD', label: 'RWD' }, { id: 'AWD', label: 'AWD' }], d, 'layout', () => renderPanel()))];
          if (d.layout === 'AWD') out.push(sec('Torque split', sl('Front / rear', d, 'split', 10, 70, 1, (v) => `${v} / ${100 - v}`), h('div.cfg-split', h('i', { style: { width: d.split + '%' } }))));
          if (d.layout !== 'RWD') out.push(sec('Front differential', seg(diffs, d, 'diffFront')));
          if (d.layout === 'AWD') out.push(sec('Centre differential', seg(diffs, d, 'diffCenter')));
          if (d.layout !== 'FWD') out.push(sec('Rear differential', seg(diffs, d, 'diffRear')));
          out.push(sec('LSD tuning', sl('Preload', d, 'preload', 0, 200, 5, (v) => v + ' Nm'), pair(sl('Accel lock', d, 'lockAccel', 0, 100, 5, pct), sl('Decel lock', d, 'lockDecel', 0, 100, 5, pct))));
          out.push(sec('Electronics', sl('Traction control', d, 'tc', 0, 10, 1, (v) => (v ? v : 'Off')), seg([{ id: 'on', label: 'ESC On' }, { id: 'sport', label: 'ESC Sport' }, { id: 'off', label: 'ESC Off' }], d, 'esc')));
          return out;
        },
        gearbox() {
          const g = c.gearbox;
          const chart = h('canvas.cfg-gchart');
          const drawChart = () => {
            const { w, h: H, ratio } = fitCanvas(chart); const x = chart.getContext('2d'); x.setTransform(ratio, 0, 0, ratio, 0, 0); x.clearRect(0, 0, w, H);
            const maxV = 360, lim = c.engine.limiter, circ = 2 * Math.PI * 0.345;
            x.strokeStyle = 'rgba(255,255,255,.08)'; x.fillStyle = 'rgba(255,255,255,.4)'; x.font = '600 11px Rajdhani';
            for (let v = 0; v <= maxV; v += 60) { const px = 30 + (v / maxV) * (w - 40); x.beginPath(); x.moveTo(px, 10); x.lineTo(px, H - 20); x.stroke(); x.fillText(v, px - 8, H - 6); }
            for (let r = 0; r <= 9000; r += 3000) { const py = H - 20 - (r / 9000) * (H - 30); x.fillText(r / 1000 + 'k', 2, py + 4); }
            const acc = getComputedStyle(document.getElementById('device')).getPropertyValue('--accent').trim();
            g.ratios.slice(0, g.gears).forEach((rt, i) => {
              const vmax = (lim / (rt * g.final)) / 60 * circ * 3.6;
              x.strokeStyle = i % 2 ? acc : '#2ee6d6'; x.lineWidth = 2; x.beginPath(); x.moveTo(30, H - 20); x.lineTo(30 + Math.min(1, vmax / maxV) * (w - 40), H - 20 - (lim / 9000) * (H - 30)); x.stroke();
              x.fillStyle = '#fff'; x.fillText(i + 1, 30 + Math.min(1, vmax / maxV) * (w - 40) - 4, H - 26 - (lim / 9000) * (H - 30));
            });
            const sy = H - 20 - (g.shiftRpm / 9000) * (H - 30); x.setLineDash([6, 6]); x.strokeStyle = 'rgba(255,59,78,.7)'; x.beginPath(); x.moveTo(30, sy); x.lineTo(w - 10, sy); x.stroke(); x.setLineDash([]);
          };
          setTimeout(drawChart);
          const ratios = h('div.cfg-ratios');
          const renderRatios = () => {
            ratios.innerHTML = '';
            while (g.ratios.length < g.gears) g.ratios.push(+(g.ratios[g.ratios.length - 1] * 0.84).toFixed(2));
            g.ratios.slice(0, g.gears).forEach((r, i) => ratios.append(SliderRow(`Gear ${i + 1}`, { min: 0.5, max: 4.5, step: 0.01, value: r, onInput: (v) => { g.ratios[i] = v; changed(); drawChart(); } }, (v) => v.toFixed(2))));
          };
          renderRatios();
          const out = [
            sec('Transmission', seg([{ id: 'auto', label: 'Automatic' }, { id: 'manual', label: 'Manual' }, { id: 'sequential', label: 'Sequential' }], g, 'mode', () => renderPanel())),
            sec('Clutch', seg([{ id: 'dct', label: 'Dual-clutch' }, { id: 'tc', label: 'Torque conv.' }, { id: 'single', label: 'Single plate' }], g, 'clutch')),
            sec('Number of gears', Seg([5, 6, 7, 8].map((n) => ({ id: n, label: String(n) })), g.gears, (v) => { g.gears = +v; changed(); renderRatios(); drawChart(); }, 'block')),
            sec('Speed per gear', chart),
            sec('Final drive', sl('Ratio', g, 'final', 2.5, 5.0, 0.01, (v) => v.toFixed(2), false, drawChart)),
          ];
          if (g.mode === 'auto') out.push(sec('Automatic shifting', seg([{ id: 'eco', label: 'Eco' }, { id: 'normal', label: 'Normal' }, { id: 'sport', label: 'Sport' }, { id: 'track', label: 'Track' }], g, 'style', (v) => { g.shiftRpm = { eco: 3800, normal: 5600, sport: 7300, track: 7800 }[v]; changed(); renderPanel(); }), sl('Upshift RPM', g, 'shiftRpm', 3000, c.engine.limiter, 100, (v) => v + ' rpm', false, drawChart)));
          else out.push(sec('Manual shifting', h('div.list', h('div.list-item', h('div.li-text', h('div.li-title', 'Paddle shifters'), h('div.li-sub', 'Steering-wheel mounted')), Switch(g.paddles, (v) => { g.paddles = v; changed(); })), h('div.list-item', h('div.li-text', h('div.li-title', 'Auto-blip downshifts'), h('div.li-sub', 'Rev-match on downshift')), Switch(g.blip ?? true, (v) => { g.blip = v; changed(); }))), sl('Shift light RPM', g, 'shiftRpm', 3000, c.engine.limiter, 100, (v) => v + ' rpm', false, drawChart)));
          out.push(sec('Launch', h('div.list', h('div.list-item', h('div.li-text', h('div.li-title', 'Launch control'), h('div.li-sub', 'Hold brake + throttle, release to launch')), Switch(g.launch, (v) => { g.launch = v; changed(); })))));
          out.push(sec('Gear ratios', ratios));
          return out;
        },
        engine() {
          const e = c.engine;
          const curve = h('canvas.cfg-gchart');
          const drawCurve = () => {
            const { w, h: H, ratio } = fitCanvas(curve); const x = curve.getContext('2d'); x.setTransform(ratio, 0, 0, ratio, 0, 0); x.clearRect(0, 0, w, H);
            const p = Vehicle.performance(draft).power;
            const tq = (r) => Math.sin(Math.min(1, r / (e.limiter * 0.55)) * Math.PI / 2) * (1 - Math.max(0, (r - e.limiter * 0.7) / e.limiter) * 0.9) * (0.8 + e.boost * 0.2);
            const acc = getComputedStyle(document.getElementById('device')).getPropertyValue('--accent').trim();
            x.lineWidth = 2.5;
            [['torque', '#2ee6d6', (r) => tq(r)], ['power', acc, (r) => tq(r) * r / e.limiter * 1.6]].forEach(([n, col, f]) => { x.strokeStyle = col; x.beginPath(); for (let i = 0; i <= 100; i++) { const r = 1000 + i / 100 * (e.limiter - 1000); const px = 10 + i / 100 * (w - 20), py = H - 14 - f(r) * (H - 30) * 0.9; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); });
            x.fillStyle = 'rgba(255,255,255,.55)'; x.font = '600 12px Rajdhani'; x.fillText(`${p} hp peak · limiter ${e.limiter} rpm`, 12, 16);
          };
          setTimeout(drawCurve);
          return [sec('Engine map', seg([{ id: 'eco', label: 'Eco' }, { id: 'comfort', label: 'Comfort' }, { id: 'sport', label: 'Sport' }, { id: 'track', label: 'Track' }], e, 'map', drawCurve)),
            sec('Power & torque', curve),
            sec('Turbo', sl('Boost pressure', e, 'boost', 0.5, 2.2, 0.05, (v) => v.toFixed(2) + ' bar', false, drawCurve)),
            sec('Rev limiter', sl('Limiter', e, 'limiter', 6000, 9200, 100, (v) => v + ' rpm', false, drawCurve)),
            sec('Throttle response', seg([{ id: 'soft', label: 'Soft' }, { id: 'linear', label: 'Linear' }, { id: 'sharp', label: 'Sharp' }], e, 'response')),
            h('div.card.flat.row', el(icon('volume')), h('div.grow.dim', 'Engine & exhaust sound is configured in the Audio app.'), Object.assign(h('button.btn.sm', 'Audio'), { onclick: () => OS.launch('audio') }))];
        },
        tires() {
          const t = c.tires;
          const diag = h('div.cfg-tires');
          ['FL', 'FR', 'RL', 'RR'].forEach((n, i) => diag.append(SliderRow(n, { min: 1.5, max: 3.0, step: 0.05, value: t.pressure[i], onInput: (v) => { t.pressure[i] = v; changed(); } }, (v) => `${v.toFixed(2)} bar · ${Math.round(v * 100)} kPa`)));
          const link = h('button.btn.sm', 'Match left/right'); link.onclick = () => { t.pressure[1] = t.pressure[0]; t.pressure[3] = t.pressure[2]; changed(); renderPanel(); };
          return [sec('Compound', seg([{ id: 'soft', label: 'Soft' }, { id: 'medium', label: 'Medium' }, { id: 'hard', label: 'Hard' }, { id: 'wet', label: 'Wet' }], t, 'compound')),
            sec('Pressures (cold)', diag, link),
            sec('Width', pair(sl('Front', t, 'widthF', 225, 305, 10, mm), sl('Rear', t, 'widthR', 265, 355, 10, mm)))];
        },
        brakes() {
          const b = c.brakes;
          return [sec('Brake bias', sl('Front bias', b, 'bias', 45, 70, 0.5, (v) => `${v}% F`), h('div.cfg-split', h('i', { style: { width: b.bias + '%' } }))),
            sec('Pressure', sl('Max pressure', b, 'pressure', 60, 110, 1, pct)),
            sec('ABS', sl('ABS level', b, 'abs', 0, 10, 1, (v) => (v ? v : 'Off'))),
            sec('Discs', seg([{ id: 'steel', label: 'Steel' }, { id: 'carbon', label: 'Carbon-ceramic' }], b, 'discs'))];
        },
        aero() {
          const a = c.aero;
          const p = Vehicle.performance(draft);
          return [sec('Front splitter', sl('Downforce level', a, 'front', 0, 10, 1, (v) => v, true)),
            sec('Rear wing', sl('Wing angle', a, 'rear', 0, 12, 1, (v) => v * 2 + '°', true)),
            h('div.cfg-summary', { html: `<div><span class="cap">Downforce @200</span><b>${Math.round((a.front + a.rear) * 38 + 120)} kg</b></div><div><span class="cap">Aero balance</span><b>${Math.round(a.front / (a.front + a.rear || 1) * 100)}% F</b></div><div><span class="cap">Top speed</span><b>${p.top} km/h</b></div>` })];
        },
      };
      body.append(...P[cat]());
      const foot = h('div.cfg-foot');
      const reset = h('button.btn', { html: icon('refresh') + 'Revert' }); reset.onclick = () => { draft = clone(Vehicle.config); changed(true); renderPanel(); };
      const apply = h('button.btn.primary.grow', { html: icon('check') + 'Apply setup' }); apply.onclick = () => { Vehicle.config = clone(draft); Vehicle.saveConfig(); changed(); Sound.success(); toast('Setup applied to vehicle'); OS.notify({ app: 'configurator', title: 'Setup applied', text: `${draft.name}: ${draft.drivetrain.layout}, ${draft.gearbox.gears}-speed ${draft.gearbox.mode}`, silent: true }); };
      foot.append(dirtyTag, h('div.row', reset, apply));
      panel.append(h('div.cfg-phead', { html: `${icon(CATS.find((x) => x.id === cat).icon)}<span class="h2">${CATS.find((x) => x.id === cat).label}</span>` }), body, foot);
    }

    renderNav(); select('overview'); renderStats(); colorize();
    return {
      onDestroy() { view.destroy(); },
      onBack() { if (cat !== 'overview') { select('overview'); return true; } return false; },
    };
  },
});
