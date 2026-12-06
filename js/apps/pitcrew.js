// Pit Crew — vehicle service bay. Tyre wear & pressures (TPMS), tyre-set changes, brake pads and engine oil.
// Services are paid in Credits from the Wallet (Exchange converts PixelCoin → Credits).
// C++ port: ServiceActivity; wear model would come from the physics/tyre model instead of odometer distance.
import { OS } from '../core/os.js';
import { Store } from '../core/store.js';
import { h, esc, clamp } from '../core/util.js';
import { icon } from '../core/icons.js';
import { dialog, toast, Seg } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Vehicle } from '../core/vehicle.js';
import { Wallet, fmtAmt } from '../services/wallet.js';

const LIFE = { soft: 420, medium: 720, hard: 1100, wet: 520 };          // km
const SET_PRICE = { soft: 340, medium: 270, hard: 220, wet: 290 };     // CR per set of 4
const ITEMS = {
  pads: { name: 'Brake pads', icon: 'shield', life: 2400, price: 180, desc: 'Front & rear pad set, bedded in' },
  oil: { name: 'Engine oil', icon: 'engine', life: 3000, price: 95, desc: 'Fully synthetic 5W-40 + filter' },
  coolant: { name: 'Coolant flush', icon: 'thermo', life: 6000, price: 60, desc: 'Race coolant, bled & pressure tested' },
};
const POS = ['Front left', 'Front right', 'Rear left', 'Rear right'];

function state() {
  const odo = Vehicle.s.odo;
  return Store.get('service.state', { tyres: [odo - 140, odo - 140, odo - 190, odo - 190], pads: odo - 900, oil: odo - 2100, coolant: odo - 1500 });
}
const save = (s) => Store.set('service.state', s);

OS.register({
  id: 'pitcrew', name: 'Pit Crew', category: 'Vehicle', version: '1.2.0', size: 9, rating: 4.6, dev: 'Frontier Systems', preinstalled: false, price: 0,
  icon: { bg: ['#ff5f6d', '#b3122e'] },
  desc: 'Your service bay: tyre wear and pressures, tyre-set changes, brake pads, oil and coolant — paid in Credits.',
  create(ctx) {
    const root = ctx.root; root.classList.add('pitcrew');
    const left = h('div.pc-left'), right = h('div.pc-right.scroll');
    root.append(left, right);
    let compound = Vehicle.config.tires.compound;

    const pay = async (title, price, body, fn) => {
      const bal = Wallet.balance('CR');
      const ok = bal >= price;
      const r = await dialog({ title, icon: 'tire', body: `${body}<div class="st-bill" style="margin-top:14px"><div><span>Cost</span><b class="num">${price} CR</b></div><div class="${ok ? '' : 'short'}"><span>${ok ? 'After service' : 'Short'}</span><b class="num">${ok ? fmtAmt('CR', bal - price) : fmtAmt('CR', price - bal)}</b></div></div>`, buttons: ok ? [{ id: 'c', label: 'Cancel' }, { id: 'y', label: `Pay ${price} CR`, primary: true }] : [{ id: 'c', label: 'Cancel' }, { id: 'x', label: 'Get Credits', primary: true }] });
      if (r === 'x') return OS.launch('exchange', { to: 'CR', want: Math.ceil(price - bal), back: 'pitcrew' });
      if (r !== 'y') return;
      if (!Wallet.spend({ CR: price }, `Pit Crew · ${title}`)) { Sound.error?.(); return toast('Payment failed'); }
      fn(); Sound.success?.(); render();
    };

    const render = () => {
      const s = state(), odo = Vehicle.s.odo, cfg = Vehicle.config.tires;
      const wear = s.tyres.map((at) => clamp((odo - at) / LIFE[cfg.compound], 0, 1));
      // ---------- left: tyre bay ----------
      left.innerHTML = '';
      left.append(h('div.pc-title', { html: `<div class="h1">Pit Crew</div><div class="dim">${esc(Vehicle.config.name)} · ${cfg.compound} compound · ${cfg.widthF}/${cfg.widthR} mm</div>` }));
      const bay = h('div.pc-bay');
      const car = h('div.pc-car', { html: `<svg viewBox="0 0 200 400"><rect x="52" y="20" width="96" height="360" rx="46" fill="none" stroke="#2ee6d6" stroke-width="2.5" opacity=".7"/><path d="M64 120h72l-8 50H72z M70 280h60l6-36H64z" fill="rgba(46,230,214,.12)" stroke="#2ee6d6" stroke-width="1.5"/><path d="M100 26v348" stroke="#2ee6d6" stroke-opacity=".3" stroke-dasharray="6 6"/></svg>` });
      bay.append(car);
      wear.forEach((w, i) => {
        const t = Vehicle.s.tires[i], low = t.p < cfg.pressure[i] - 0.1;
        const col = w > 0.8 ? 'var(--danger)' : w > 0.55 ? 'var(--warn)' : 'var(--ok)';
        const el = h(`div.pc-tyre.p${i}`, { html: `<div class="pc-tread" style="--w:${(1 - w) * 100}%;--c:${col}"><i></i></div><div class="pc-tinfo"><span class="cap">${POS[i]}</span><b class="num">${Math.round((1 - w) * 100)}%</b><small class="num ${low ? 'warn' : ''}">${Math.round(t.p * 100)} kPa · ${Math.round(t.t)}°C</small></div>` });
        bay.append(el);
      });
      left.append(bay);
      const worst = Math.max(...wear);
      left.append(h('div.card.pc-advice', { html: `${icon(worst > 0.8 ? 'info' : 'check')}<div><b>${worst > 0.8 ? 'Tyres are past the cliff' : worst > 0.55 ? 'Plan a tyre change soon' : 'Tyres in the window'}</b><div class="dim">Estimated ${Math.max(0, Math.round((1 - worst) * LIFE[cfg.compound]))} km of grip left on ${cfg.compound}s.</div></div>` }));

      // ---------- right: services ----------
      right.innerHTML = '';
      const tyreCard = h('div.card.pc-card');
      tyreCard.append(h('div.row', h('div.h2.grow', 'Change tyre set'), h('span.dim', 'Fitted & balanced, 4 tyres')));
      const seg = Seg(Object.keys(LIFE).map((c) => ({ id: c, label: c[0].toUpperCase() + c.slice(1) })), compound, (v) => { compound = v; render(); }, 'block');
      tyreCard.append(seg, h('div.pc-specs', { html: `<div><span class="cap">Grip</span><b>${{ soft: '★★★★★', medium: '★★★★☆', hard: '★★★☆☆', wet: '★★★☆☆ (wet ★★★★★)' }[compound]}</b></div><div><span class="cap">Life</span><b class="num">${LIFE[compound]} km</b></div><div><span class="cap">Price</span><b class="num">${SET_PRICE[compound]} CR</b></div>` }));
      const fit = h('button.btn.primary', { html: icon('tire') + `Fit new ${compound} set · ${SET_PRICE[compound]} CR` });
      fit.onclick = () => pay(`New ${compound} tyre set`, SET_PRICE[compound], `<div class="dim">Replaces all four tyres. Current wear: ${wear.map((w) => Math.round(w * 100) + '%').join(' / ')}.</div>`, () => {
        const st = state(); st.tyres = [odo, odo, odo, odo]; save(st);
        Vehicle.config.tires.compound = compound; Vehicle.saveConfig(); toast(`Fresh ${compound}s fitted`);
      });
      tyreCard.append(fit);
      right.append(tyreCard);

      const pres = h('div.card.pc-card');
      pres.append(h('div.row', h('div.h2.grow', 'Pressures'), h('span.dim', 'Cold set-point · free')));
      const pg = h('div.pc-press');
      cfg.pressure.forEach((p, i) => {
        const r = h('div.pc-prow', { html: `<span class="dim">${POS[i]}</span><b class="num">${Math.round(p * 100)} kPa</b>` });
        const mk = (d, ic) => { const b = h('button.icon-btn.sm', { html: icon(ic) }); b.onclick = () => { Vehicle.config.tires.pressure[i] = clamp(+(p + d).toFixed(2), 1.6, 2.8); Vehicle.saveConfig(); Sound.tick(); render(); }; return b; };
        r.append(mk(-0.05, 'minus'), mk(0.05, 'plus')); pg.append(r);
      });
      pres.append(pg);
      right.append(pres);

      const svc = h('div.card.pc-card');
      svc.append(h('div.h2', 'Maintenance'));
      for (const [k, it] of Object.entries(ITEMS)) {
        const used = clamp((odo - s[k]) / it.life, 0, 1);
        const row = h('div.pc-svc', { html: `<span class="pc-sic">${icon(it.icon)}</span><div class="grow"><div class="row"><b>${it.name}</b><span class="grow"></span><span class="num ${used > 0.8 ? 'danger' : used > 0.6 ? 'warn' : 'dim'}">${Math.round((1 - used) * 100)}% life</span></div><div class="progress"><i style="width:${(1 - used) * 100}%"></i></div><small class="dim">${it.desc} · every ${it.life.toLocaleString()} km</small></div>` });
        const b = h('button.btn.sm', `${it.price} CR`);
        b.onclick = () => pay(it.name, it.price, `<div class="dim">${it.desc}.</div>`, () => { const st = state(); st[k] = odo; save(st); toast(`${it.name} done`); });
        row.append(b); svc.append(row);
      }
      right.append(svc);
    };
    render();
    const t = setInterval(() => ctx.visible && render(), 5000); ctx.own(() => clearInterval(t));
    return { onResume: render };
  },
});
