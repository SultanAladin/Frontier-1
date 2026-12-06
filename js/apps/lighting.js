// Lighting — ambient interior lighting (zones, colours, brightness, effects), purchasable lighting
// sets, and exterior lamps (colour + technology: halogen, xenon, LED, matrix, laser, neon, OLED) shown
// live on the 3D Controlled Integrator.
// C++ port: LightingActivity over LightingService. The cabin plan is an SVG → vector path list; the
// exterior preview is a SolidView with emissive uniforms (head/tail/cabin/underglow).
import { OS } from '../core/os.js';
import { h, esc, $, $$, clamp } from '../core/util.js';
import { icon } from '../core/icons.js';
import { Switch, SliderRow, dialog, toast } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Loop } from '../core/util.js';
import { Vehicle } from '../core/vehicle.js';
import { Lighting, ZONES, EFFECTS, SETS, TECH, LAMPS } from '../services/lighting.js';
import { Wallet, fmtAmt } from '../services/wallet.js';
import { SolidView } from '../gfx/solid.js';
import { CV } from '../gfx/controlvehicle.js';

const SWATCHES = ['#ffffff', '#ffd9a8', '#ffb020', '#ff6a1a', '#ff1a2a', '#ff2bd6', '#8b5cf6', '#2f7bff', '#22d3ee', '#00ffa3', '#3dffa8', '#e8b04a'];

/** Top-down cabin plan. Each zone = glow copy (blurred) + core stroke; JS animates --c / opacity. */
function cabinSVG() {
  const zone = (id, d, extra = '') => `<g class="lz" data-z="${id}"><path class="lz-glow" d="${d}"/><path class="lz-core" d="${d}"/>${extra}<path class="lz-hit" d="${d}"/></g>`;
  const seat = (x, y) => `M${x} ${y + 16}q0-16 16-16h68q16 0 16 16v84q0 16-16 16h-68q-16 0-16-16z`;
  const stars = Array.from({ length: 34 }, (_, i) => { const r = Math.sin(i * 91.7) * 0.5 + 0.5, q = Math.sin(i * 37.3 + 1) * 0.5 + 0.5; return `<circle class="lz-star" style="--d:${(i % 7) * 0.4}s" cx="${190 + r * 260}" cy="${380 + q * 360}" r="${1.6 + (i % 3) * 0.8}"/>`; }).join('');
  return `<svg class="lg-cabin" viewBox="0 0 640 980" preserveAspectRatio="xMidYMid meet">
    <defs><filter id="ltBlur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
      <radialGradient id="ltFloor"><stop offset="0" stop-color="var(--avg)" stop-opacity=".38"/><stop offset="1" stop-color="var(--avg)" stop-opacity="0"/></radialGradient></defs>
    <ellipse cx="320" cy="500" rx="300" ry="470" fill="url(#ltFloor)" class="lg-floor"/>
    <g class="lg-shell">
      <path d="M200 70q120-40 240 0q70 25 85 110l20 170q12 110 4 250l-14 200q-8 90-80 105q-135 30-270 0q-72-15-80-105l-14-200q-8-140 4-250l20-170q15-85 85-110z"/>
      <path d="M178 250q142-50 284 0l-18 50q-124-36-248 0z" class="lg-glass"/>
      <path d="M190 780q130 30 260 0l12 60q-142 34-284 0z" class="lg-glass"/>
      <rect x="64" y="210" width="34" height="110" rx="14"/><rect x="542" y="210" width="34" height="110" rx="14"/>
      <rect x="64" y="680" width="34" height="110" rx="14"/><rect x="542" y="680" width="34" height="110" rx="14"/>
      <path d="${seat(176, 380)}"/><path d="${seat(364, 380)}"/><path d="${seat(176, 620)}"/><path d="${seat(364, 620)}"/>
      <circle cx="226" cy="338" r="30"/><path d="M320 120v90"/>
    </g>
    ${zone('roof', 'M196 360h248q22 0 22 22v356q0 22-22 22h-248q-22 0-22-22v-356q0-22 22-22z', `<g class="lz-stars">${stars}</g>`)}
    ${zone('dash', 'M150 318q170-50 340 0')}
    ${zone('doors', 'M122 340l-8 150M114 520l-6 150M518 340l8 150M526 520l6 150')}
    ${zone('foot', 'M186 352q40 22 80 0M374 352q40 22 80 0M196 600q30 16 60 0M384 600q30 16 60 0')}
    ${zone('console', 'M300 340h40v240q0 14-14 14h-12q-14 0-14-14z')}
    ${zone('seats', 'M186 494h88M374 494h88M186 734h88M374 734h88')}
  </svg>`;
}

/** Lamp illustration per technology (front lamp or tail lamp). */
function lampArt(lamp, st) {
  const c = st.color, on = st.on, t = st.tech;
  const tail = lamp.group === 'tail', under = lamp.group === 'under';
  const glow = on ? `filter="url(#lpG)"` : 'opacity=".25"';
  let art = '';
  if (under) art = `<rect x="40" y="96" width="320" height="10" rx="5" fill="${c}" ${glow}/><rect x="40" y="96" width="320" height="10" rx="5" fill="${c}"/><path d="M60 60h280l20 30H40z" fill="#1a1c20" stroke="#2c2f36"/>`;
  else if (t === 'halogen') art = `<circle cx="140" cy="80" r="44" fill="#16181c" stroke="#2c2f36" stroke-width="3"/><circle cx="140" cy="80" r="20" fill="${c}" ${glow}/><circle cx="140" cy="80" r="20" fill="${c}"/>`;
  else if (t === 'xenon') art = `<circle cx="140" cy="80" r="46" fill="#16181c" stroke="#2c2f36" stroke-width="3"/><circle cx="140" cy="80" r="30" fill="none" stroke="${c}" stroke-width="6" ${glow}/><circle cx="140" cy="80" r="30" fill="none" stroke="${c}" stroke-width="4"/><circle cx="140" cy="80" r="14" fill="${c}"/>`;
  else if (t === 'led') art = `<path d="M50 70q120-40 300 0" fill="none" stroke="${c}" stroke-width="12" stroke-linecap="round" ${glow}/><path d="M50 70q120-40 300 0" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round"/>${[0, 1, 2].map((i) => `<rect x="${90 + i * 70}" y="94" width="44" height="26" rx="8" fill="#16181c" stroke="${c}" stroke-opacity=".6" stroke-width="2"/>`).join('')}`;
  else if (t === 'matrix') art = Array.from({ length: 24 }, (_, i) => { const x = 60 + (i % 12) * 24, y = 62 + Math.floor(i / 12) * 30; return `<rect x="${x}" y="${y}" width="16" height="16" rx="4" fill="${c}" ${on && (i % 5 !== 3) ? '' : 'opacity=".2"'}/>`; }).join('') + `<rect x="60" y="62" width="280" height="46" fill="${c}" opacity="${on ? 0.25 : 0}" filter="url(#lpG)"/>`;
  else if (t === 'laser') art = `<circle cx="120" cy="84" r="34" fill="#0f1830" stroke="#2f7bff" stroke-width="3"/><circle cx="120" cy="84" r="12" fill="#5aa0ff"/><path d="M160 84H360" stroke="${c}" stroke-width="3" ${glow}/><path d="M160 84H360" stroke="${c}" stroke-width="1.5"/><text x="210" y="70" fill="#5aa0ff" font-family="Inter" font-size="16" font-weight="700" letter-spacing="3">LASER</text>`;
  else if (t === 'neon') art = `<path d="M50 60q40 40 80 0t80 0 80 0 80 0" fill="none" stroke="${c}" stroke-width="12" stroke-linecap="round" ${glow}/><path d="M50 60q40 40 80 0t80 0 80 0 80 0" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="4" stroke-linecap="round"/>`;
  else if (t === 'oled') art = Array.from({ length: 6 }, (_, i) => `<path d="M${60 + i * 48} 50l36 0-10 70-36 0z" fill="${c}" opacity="${on ? 0.35 + (i % 3) * 0.25 : 0.15}"/>`).join('') + `<rect x="60" y="50" width="290" height="70" fill="${c}" opacity="${on ? 0.25 : 0}" filter="url(#lpG)"/>`;
  return `<svg viewBox="0 0 400 140" class="lg-lamp${tail ? ' tail' : ''}"><defs><filter id="lpG" x="-50%" y="-80%" width="200%" height="260%"><feGaussianBlur stdDeviation="8"/></filter></defs>${art}</svg>`;
}

OS.register({
  id: 'lighting', name: 'Lighting', category: 'Vehicle', version: '1.0.0', size: 22, rating: 4.8, dev: 'Frontier Motors', preinstalled: true,
  icon: { bg: ['#2a1a4a', '#0b0614'] },
  desc: 'Ambient interior lighting with six zones, colours, brightness and effects; buy premium lighting sets; change the colour and technology of every exterior lamp — halogen, xenon, LED, matrix, laser, neon and OLED — and preview it live on your car.',
  create(ctx) {
    const root = ctx.root; root.classList.add('lg');
    const L = Lighting;
    let tab = 'interior', selZone = 'dash', selLamp = 'low', view = null, brakeTest = false, raf = null;

    const head = h('div.lg-head');
    const tabs = h('div.lg-tabs', { html: '<i class="lg-thumb"></i><button data-t="interior">Interior</button><button data-t="exterior">Exterior</button><button data-t="sets">Lighting sets</button>' });
    const bal = h('button.lg-bal');
    const updBal = () => { bal.innerHTML = `${icon('coin')}<b class="num">${fmtAmt('CR', Wallet.balance('CR'))}</b>`; };
    bal.onclick = () => OS.launch('exchange', { to: 'CR', back: 'lighting' });
    updBal(); ctx.own(Wallet.on('change', updBal));
    head.append(h('div.lg-title', { html: `<b>Lighting</b><small>${esc(Vehicle.config.name)}</small>` }), tabs, h('div.grow'), bal);
    const body = h('div.lg-body');
    root.append(head, body);
    tabs.onclick = (e) => { const b = e.target.closest('button'); if (b && b.dataset.t !== tab) { Sound.tick(); setTab(b.dataset.t); } };

    function setTab(t) {
      tab = t; $$(tabs, 'button').forEach((b, i) => { b.classList.toggle('on', b.dataset.t === t); if (b.dataset.t === t) tabs.style.setProperty('--x', i); });
      view?.destroy(); view = null; body.innerHTML = ''; body.className = 'lg-body lg-m-' + t;
      ({ interior, exterior, sets })[t]();
    }

    /* ------------------------------ interior ------------------------------ */
    let cabin = null;
    function interior() {
      const stage = h('div.lg-stage', { html: cabinSVG() });
      cabin = $(stage, 'svg');
      const cap = h('div.lg-cap', { html: `<span class="lg-dot"></span><b></b><small></small>` });
      stage.append(cap);
      const panel = h('div.lg-panel.scroll');
      body.append(stage, panel);
      $$(cabin, '.lz').forEach((g) => g.addEventListener('click', () => { selZone = g.dataset.z; Sound.tick(); renderPanel(); }));

      function renderPanel() {
        const s = L.s; panel.innerHTML = '';
        const master = h('div.lg-card.lg-master', h('div.grow', h('b', 'Ambient lighting'), h('small', s.on ? `${EFFECTS.find((e) => e.id === s.fx).name} · ${Math.round(s.brightness * 100)}%` : 'Off')), Switch(s.on, (v) => { L.set('on', v); renderPanel(); }));
        const bright = SliderRow('Brightness', { min: 0.05, max: 1, step: 0.01, value: s.brightness, onInput: (v) => { L.s.brightness = v; L.save(); } }, (v) => Math.round(v * 100) + '%');
        const fx = h('div.lg-fx', { html: EFFECTS.map((e) => `<button data-fx="${e.id}" class="${e.id === s.fx ? 'on' : ''}">${e.name}</button>`).join('') });
        fx.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; Sound.tick(); L.set('fx', b.dataset.fx); renderPanel(); };
        const speed = SliderRow('Effect speed', { min: 0, max: 1, step: 0.01, value: s.speed, onInput: (v) => { L.s.speed = v; L.save(); } }, (v) => Math.round(v * 100) + '%');
        const sync = h('div.lg-row', h('div.grow', h('b', 'Same colour everywhere'), h('small', 'Changing one zone recolours all')), Switch(s.sync, (v) => L.set('sync', v)));
        const welcome = h('div.lg-row', h('div.grow', h('b', 'Welcome sequence'), h('small', 'Light sweep when a door opens')), Switch(s.welcome, (v) => L.set('welcome', v)));
        // zones
        const zl = h('div.lg-zones');
        ZONES.forEach((z) => {
          const zs = s.zones[z.id];
          const r = h('div.lg-zone' + (z.id === selZone ? '.on' : ''), { style: { '--c': zs.color }, html: `<i class="lg-zc"></i><div class="grow"><b>${z.name}</b><small>${zs.on ? zs.color.toUpperCase() + ' · ' + Math.round(zs.level * 100) + '%' : 'Off'}</small></div>` });
          r.append(Switch(zs.on, (v) => { L.zone(z.id, { on: v }); renderPanel(); }));
          r.onclick = () => { selZone = z.id; Sound.tick(); renderPanel(); };
          zl.append(r);
        });
        // selected zone editor
        const zs = s.zones[selZone], zname = ZONES.find((z) => z.id === selZone).name;
        const sw = h('div.lg-sw');
        for (const c of SWATCHES) { const b = h('button' + (c.toLowerCase() === zs.color.toLowerCase() ? '.on' : ''), { style: { background: c }, title: c }); b.onclick = () => { Sound.tick(); L.zone(selZone, { color: c }); renderPanel(); }; sw.append(b); }
        const custom = h('input', { type: 'color', value: zs.color }); custom.oninput = () => { L.zone(selZone, { color: custom.value }); };
        custom.onchange = () => renderPanel();
        sw.append(h('label.lg-custom', { html: icon('palette') }, custom));
        const level = SliderRow('Zone level', { min: 0.1, max: 1, step: 0.01, value: zs.level, onInput: (v) => { L.s.zones[selZone].level = v; L.save(); } }, (v) => Math.round(v * 100) + '%');
        const ed = h('div.lg-card', h('div.lg-ch', { html: `<b>${zname}</b><small>Tap a zone on the cabin plan or in the list</small>` }), sw, level);
        const setBtn = h('button.lg-link', { html: `${icon('star')}Get lighting sets` }); setBtn.onclick = () => setTab('sets');
        panel.append(master, h('div.lg-card', bright, h('div.lg-lab', 'Effect'), fx, speed, sync, welcome), ed, h('div.lg-lab', 'Zones'), zl, setBtn);
      }
      renderPanel();
      cap.querySelector('b').textContent = SETS.find((x) => x.id === L.s.set)?.name || 'Custom';
      cap.querySelector('small').textContent = 'Active set';
      ctx.own(L.on('change', () => { cap.querySelector('b').textContent = SETS.find((x) => x.id === L.s.set)?.name || 'Custom'; }));
    }

    // per-frame cabin animation (cheap: 6 CSS var writes)
    const tick = Loop.add((dt, t) => {
      if (!ctx.visible || tab !== 'interior' || !cabin?.isConnected) return;
      const s = L.s, sec = t / 1000;
      ZONES.forEach((z, i) => {
        const g = cabin.querySelector(`[data-z="${z.id}"]`), zs = s.zones[z.id];
        const lv = s.on && zs.on ? s.brightness * zs.level * L.fxLevel(i, sec) : 0;
        g.style.setProperty('--c', zs.color); g.style.setProperty('--l', lv.toFixed(3));
        g.classList.toggle('sel', z.id === selZone);
      });
      const avg = L.cabinRGB().map((v) => Math.round(v * 255));
      cabin.style.setProperty('--avg', `rgb(${avg.join(',')})`);
      cabin.classList.toggle('twinkle', s.fx === 'twinkle');
      cabin.style.setProperty('--fl', s.on ? (s.brightness * 0.9).toFixed(2) : 0);
    });
    ctx.own(tick);

    /* ------------------------------ exterior ------------------------------ */
    function exterior() {
      const list = h('div.lg-lamps.scroll'), stage = h('div.lg-3d'), panel = h('div.lg-panel.scroll');
      body.append(list, stage, panel);
      const cv = h('canvas'); stage.append(h('div.lg-floor3d'), cv);
      const cams = h('div.lg-cams', { html: [['front', 'Front'], ['side', 'Side'], ['rear', 'Rear'], ['top', 'Top'], ['spin', 'Orbit']].map(([id, l]) => `<button data-c="${id}">${l}</button>`).join('') });
      stage.append(cams);
      if (CV.ready) {
        view = new SolidView(cv, { paint: Vehicle.paint, yaw: 0.45, pitch: 0.14, dist: 7, target: [0, 0.5, 0], interactive: true, ownEmissive: true, fov: 0.5 });
        view.lights = 1;
        const upd = () => view?.setEmissive(L.emissive(brakeTest));
        upd(); ctx.own(L.on('change', upd));
        ctx.own(Vehicle.on('paint', () => view?.setPaint(Vehicle.paint)));
        view.onFrame = () => { if (brakeTest) upd(); };
      } else stage.append(h('div.dim', 'Vehicle model unavailable'));
      const CAM = { front: [0.45, 0.14, 7], side: [1.57, 0.08, 7.2], rear: [3.4, 0.14, 7], top: [0.6, 1.2, 8.5] };
      cams.onclick = (e) => { const b = e.target.closest('button'); if (!b || !view) return; Sound.tick(); $$(cams, 'button').forEach((x) => x.classList.toggle('on', x === b)); if (b.dataset.c === 'spin') { view.autoRotate = 0.35; return; } view.autoRotate = 0; view.view(...CAM[b.dataset.c]); };

      function renderList() {
        list.innerHTML = '';
        list.append(h('div.lg-lab', 'Exterior lamps'));
        for (const lp of LAMPS) {
          const st = L.s.ext[lp.id];
          const r = h('div.lg-lampi' + (lp.id === selLamp ? '.on' : ''), { style: { '--c': st.color }, html: `<i class="lg-zc"></i><div class="grow"><b>${lp.name}</b><small>${TECH[st.tech].name}</small></div>` });
          r.append(Switch(st.on, (v) => { L.lamp(lp.id, { on: v }); syncVehicle(); renderList(); renderPanel(); }));
          r.onclick = () => { selLamp = lp.id; Sound.tick(); renderList(); renderPanel(); focusCam(lp); };
          list.append(r);
        }
      }
      const focusCam = (lp) => { if (!view || view.autoRotate) return; const c = lp.group === 'tail' ? CAM.rear : lp.group === 'under' ? [0.9, 0.05, 7.6] : lp.group === 'side' ? CAM.side : CAM.front; view.view(...c); };
      const syncVehicle = () => { const e = L.s.ext; Vehicle.s.lights = e.high.on ? 'high' : e.low.on ? 'low' : 'off'; Vehicle.emit('state', Vehicle.s); };
      function renderPanel() {
        const lp = LAMPS.find((x) => x.id === selLamp), st = L.s.ext[selLamp];
        panel.innerHTML = '';
        const prev = h('div.lg-card.lg-prev', { style: { '--c': st.color }, html: `<div class="lg-ch"><b>${lp.name}</b><small>${TECH[st.tech].name} · ${st.color.toUpperCase()} · ${st.on ? 'On' : 'Off'}</small></div>${lampArt(lp, st)}` });
        const tech = h('div.lg-techs');
        for (const t of lp.techs) {
          const T = TECH[t], owned = L.ownsTech(t);
          const b = h('button.lg-tech' + (st.tech === t ? '.on' : '') + (owned ? '' : '.locked'), { html: `<b>${T.name}</b><small>${T.desc}</small><span>${owned ? (st.tech === t ? 'Fitted' : 'Fit') : `${icon('lock')}${T.price} CR`}</span>` });
          b.onclick = async () => {
            Sound.tick();
            if (!owned) {
              const ok = await buy(`${T.name} lamps`, T.price, `Unlocks ${T.name} technology for every compatible lamp.`);
              if (!ok || !L.buyTech(t)) return;
              toast(`${T.name} unlocked · −${T.price} CR`); Sound.success();
            }
            L.lamp(selLamp, { tech: t, on: true }); renderList(); renderPanel();
          };
          tech.append(b);
        }
        const sw = h('div.lg-sw');
        for (const c of lp.colors) { const b = h('button' + (c === st.color ? '.on' : ''), { style: { background: c } }); b.onclick = () => { Sound.tick(); L.lamp(selLamp, { color: c }); renderList(); renderPanel(); }; sw.append(b); }
        if (lp.group === 'under' || lp.id === 'drl') { const custom = h('input', { type: 'color', value: st.color }); custom.onchange = () => { L.lamp(selLamp, { color: custom.value }); renderList(); renderPanel(); }; sw.append(h('label.lg-custom', { html: icon('palette') }, custom)); }
        const test = h('button.lg-btn', { html: `${icon('bolt')}Test ${lp.name.toLowerCase()}` });
        test.onclick = () => {
          Sound.tap();
          if (lp.id === 'brake') { brakeTest = true; setTimeout(() => { brakeTest = false; view?.setEmissive(L.emissive()); }, 1600); }
          else { const was = st.on; L.lamp(selLamp, { on: true }); setTimeout(() => { L.lamp(selLamp, { on: was }); renderList(); renderPanel(); }, 1600); }
          prev.classList.add('flash'); setTimeout(() => prev.classList.remove('flash'), 1600);
        };
        panel.append(prev, h('div.lg-lab', 'Technology'), tech, h('div.lg-lab', 'Colour'), sw, test);
      }
      renderList(); renderPanel();
    }

    /* -------------------------------- sets -------------------------------- */
    async function buy(name, price, desc) {
      const have = Wallet.balance('CR');
      const r = await dialog({ title: `Buy ${name}?`, icon: 'light', body: h('div.col', { style: { gap: '12px' } }, h('div.dim', desc), h('div.st-bill', { html: `<div><span>Price</span><b class="num">${price} CR</b></div><div><span>Your Credits</span><b class="num">${fmtAmt('CR', have)}</b></div>` })), buttons: have >= price ? [{ id: 'c', label: 'Cancel' }, { id: 'b', label: `Buy · ${price} CR`, primary: true }] : [{ id: 'c', label: 'Cancel' }, { id: 'x', label: 'Get Credits', primary: true }] });
      if (r === 'x') OS.launch('exchange', { to: 'CR', want: Math.ceil(price - have), back: 'lighting' });
      return r === 'b';
    }
    function sets() {
      const grid = h('div.lg-sets.scroll');
      body.append(h('div.lg-sethead', { html: `<div><div class="h1">Lighting sets</div><div class="dim">Curated interior palettes with their own animation. Bought once, yours forever.</div></div>` }), grid);
      const render = () => {
        grid.innerHTML = '';
        SETS.forEach((st, i) => {
          const owned = L.ownsSet(st.id), active = L.s.set === st.id;
          const card = h('div.lg-set' + (active ? '.active' : ''), { style: { '--i': i } });
          card.innerHTML = `<div class="lg-setprev fx-${st.fx}">${st.colors.map((c, k) => `<i style="--c:${c};--k:${k}"></i>`).join('')}<span class="lg-setcar"></span></div>
            <div class="lg-setinfo"><b>${esc(st.name)}</b><small>${esc(st.desc)}</small><div class="lg-setmeta"><span>${EFFECTS.find((e) => e.id === st.fx).name}</span><span class="grow"></span></div></div>`;
          const btn = h('button.lg-btn' + (active ? '.ghost' : owned ? '' : '.buy'), { html: active ? `${icon('check')}Active` : owned ? 'Apply' : `${icon('coin')}${st.price} CR` });
          btn.onclick = async () => {
            if (active) return;
            if (!owned) { if (!(await buy(st.name + ' set', st.price, st.desc)) || !L.buySet(st.id)) return; toast(`${st.name} purchased · −${st.price} CR`); Sound.success(); }
            L.applySet(st.id); Sound.tap(); toast(`${st.name} applied`); render();
          };
          $(card, '.lg-setmeta').append(btn);
          grid.append(card);
        });
      };
      render();
    }

    setTab('interior');
    ctx.own(() => view?.destroy());
    return {
      onIntent(i) { if (i?.tab) setTab(i.tab); },
      onDestroy() { view?.destroy(); },
    };
  },
});
