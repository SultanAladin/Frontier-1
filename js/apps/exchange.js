// Wallet — the coin wallet, exchange and converter in ONE app (the old Calculator + Exchange merged).
// Left: wallet home (available balance, actions, every currency & material with live sparklines).
// Right: a stage that hosts Markets / Materials / Activity, plus the crypto-style flows:
//   Send   → amount keypad → "Confirm transaction to X" (fee speed, face-ID confirm) → success
//   Swap   → asset/amount cards + keypad → white "Review transaction" sheet → success
//   Buy    → Swap pre-set to a material (paint, fuel); Paint/Store/Pit Crew hand over shopping lists.
// Micro-interactions: rolling digits, animated balance counters, keypad ripples, shake on invalid
// input, flip on unit/asset swap, sheet slide-up, face-ID scan, drawn success check, coin bursts.
// C++ port: WalletActivity over WalletService; the stage is a view stack (push/pop with slide
// transitions); Roller = per-digit vertical strip; the chart is a polyline into the 2D canvas layer.
import { OS } from '../core/os.js';
import { Store } from '../core/store.js';
import { h, esc, $, $$, fitCanvas, clamp, timeAgo, localPoint } from '../core/util.js';
import { icon } from '../core/icons.js';
import { toast, avatar } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Vehicle } from '../core/vehicle.js';
import { Contacts } from '../services/contacts.js';
import { Wallet, ASSETS, ASSET_IDS, FEE, fmtAmt } from '../services/wallet.js';

// one-time migration: the Calculator package became the Wallet (id stays 'exchange')
(() => {
  const ins = Store.get('pm.installed'); if (ins && ins.includes('calculator')) Store.set('pm.installed', [...new Set(ins.map((x) => (x === 'calculator' ? 'exchange' : x)))]);
  const lay = Store.get('home.layout'); if (lay && lay.includes('calculator')) Store.set('home.layout', [...new Set(lay.map((x) => (x === 'calculator' ? 'exchange' : x)))]);
  if (ins && !ins.includes('calculator') && !ins.includes('exchange')) Store.set('pm.installed', [...ins, 'exchange']);
  if (lay && !lay.includes('exchange')) Store.set('home.layout', [...lay, 'exchange']);
})();

export const TANK_L = 62; // vehicle tank capacity for the refuel flow
const COINS = ['PXC', 'NTR', 'CR'];
const MATERIALS = ASSET_IDS.filter((id) => ASSETS[id].kind === 'material');
const SPEEDS = {
  slow: { label: 'Slow', eta: '~ 3 mins', fee: FEE / 2, n: 1 },
  normal: { label: 'Normal', eta: '~ 45 secs', fee: FEE, n: 2 },
  fast: { label: 'Fast', eta: '~ 10 secs', fee: FEE * 2, n: 3 },
};
const MAT_ICON = { BASE: 'bucket', CLEAR: 'shield', FX: 'star', CHROME: 'layers', FUEL: 'fuel' };
const coin = (id, s = 44) => `<span class="wl-coin" style="--c:${ASSETS[id].color};--s:${s}px">${ASSETS[id].kind === 'material' ? icon(MAT_ICON[id]) : id === 'CR' ? '¢' : id === 'PXC' ? 'P' : 'N'}</span>`;
const cr = (v, dp = 0) => '¢' + (+v).toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp });
const pct = (v) => `${v >= 0 ? '▲' : '▼'} ${(Math.abs(v) * 100).toFixed(2)}%`;
const SVG = {
  send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M9 7h8v8"/></svg>',
  swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/></svg>',
  buy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
  gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v8h14v-8M12 8v13M12 8S10.5 3 8 3.5 7 8 12 8zM12 8s1.5-5 4-4.5S17 8 12 8z"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
  del: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>',
  updown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4v16M4 8l4-4 4 4M16 20V4M12 16l4 4 4-4"/></svg>',
  lr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h16M16 5l4 4M20 15H4M8 19l-4-4"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="5"/><path d="M10.5 8.5L14 12l-3.5 3.5"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="5"/><path d="M8.5 10.5L12 14l3.5-3.5"/></svg>',
  face: '<svg class="wl-face" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path class="fc" d="M4 8V6a2 2 0 012-2h2M16 4h2a2 2 0 012 2v2M20 16v2a2 2 0 01-2 2h-2M8 20H6a2 2 0 01-2-2v-2"/><path class="ff" d="M9 9v1M15 9v1M12 9v4h-1M9.5 16a4 4 0 005 0"/><path class="fs" d="M5 12h14"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18M16 15h2M7 6V5a2 2 0 012-2h8"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeoff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18M10.6 5.1A10 10 0 0112 5c6.5 0 10 7 10 7a17 17 0 01-3.2 4.1M6.6 6.6A17 17 0 002 12s3.5 7 10 7a10 10 0 005.4-1.6M9.9 9.9a3 3 0 004.2 4.2"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9" fill="currentColor" stroke="none" opacity=".35"/><path d="M12 11v5M12 8h.01" stroke="#000"/></svg>',
};

/* ------------------------------ micro-widgets ------------------------------ */
/** Rolling-digit text: every digit is a vertical 0–9 strip that slides to its value; new glyphs pop in. */
function Roller(cls = '') {
  const el = h('span.wl-roll' + cls); let prev = null;
  const mk = (c, dig) => {
    const s = h('span.' + (dig ? 'wl-d' : 'wl-c') + '.enter'); s._dig = dig; s._c = c;
    if (dig) { const st = h('span.wl-strip', { html: '0123456789'.split('').map((d) => `<i>${d}</i>`).join('') }); st.style.transition = 'none'; st.style.transform = `translateY(${-c * 10}%)`; s.append(st); s._st = st; requestAnimationFrame(() => requestAnimationFrame(() => (st.style.transition = ''))); }
    else s.textContent = c;
    s.addEventListener('animationend', () => s.classList.remove('enter'), { once: true });
    return s;
  };
  return {
    el,
    set(str) {
      str = String(str); if (str === prev) return; prev = str;
      const chars = [...str];
      chars.forEach((c, i) => {
        const dig = c >= '0' && c <= '9'; let k = el.children[i];
        if (!k) { k = mk(c, dig); el.append(k); }
        else if (k._dig !== dig || (!dig && k._c !== c)) { const n = mk(c, dig); el.replaceChild(n, k); k = n; }
        if (dig) { k._n = +c; k._st.style.transform = `translateY(${-c * 10}%)`; }
      });
      while (el.children.length > chars.length) el.lastChild.remove();
      const fit = () => { const w = digitW(el); if (!w) return false; for (const k of el.children) if (k._dig) k.style.width = w[k._n] + 'em'; return true; };
      if (!fit()) requestAnimationFrame(() => requestAnimationFrame(fit));
    },
  };
}
// proportional digit widths (em) for the roller's font, so a rolling "1" doesn't leave a gap
const _dw = new Map();
function digitW(el) {
  const cs = getComputedStyle(el), key = cs.fontWeight + ' ' + cs.fontFamily;
  if (!el.isConnected || !cs.fontFamily) return null;
  if (_dw.has(key)) return _dw.get(key);
  const g = document.createElement('canvas').getContext('2d'), f = `${cs.fontWeight} 100px ${cs.fontFamily}`; g.font = f;
  const w = '0123456789'.split('').map((d) => g.measureText(d).width / 100);
  let ok = true; try { ok = !document.fonts || document.fonts.check(f); } catch { ok = false; }
  if (ok) _dw.set(key, w); // don't cache fallback-font metrics
  return w;
}
/** Count-up/down text tween with a green/red flash. */
function tween(el, to, fmt, ms = 700, flash = true) {
  const from = el._v ?? to; el._v = to; cancelAnimationFrame(el._raf);
  if (Math.abs(from - to) < 1e-9) { el.textContent = fmt(to); return; }
  if (flash) { el.classList.remove('wl-up', 'wl-down'); void el.offsetWidth; el.classList.add(to > from ? 'wl-up' : 'wl-down'); }
  const t0 = performance.now();
  const step = (now) => { const p = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - p, 3); el.textContent = fmt(from + (to - from) * e); if (p < 1) el._raf = requestAnimationFrame(step); };
  el._raf = requestAnimationFrame(step);
}
const shake = (el) => { if (!el) return; el.classList.remove('wl-shake'); void el.offsetWidth; el.classList.add('wl-shake'); Sound.error(); };
const ripple = (btn) => { const s = h('span.wl-rip'); btn.append(s); s.addEventListener('animationend', () => s.remove()); };
function burst(host, x, y, colors = ['#ffb020', '#a78bfa', '#22d3ee', '#fff']) {
  for (let i = 0; i < 18; i++) {
    const p = h('i.wl-confetti'); const a = (i / 18) * Math.PI * 2 + Math.random() * 0.4, d = 70 + Math.random() * 90;
    p.style.left = x + 'px'; p.style.top = y + 'px'; p.style.background = colors[i % colors.length];
    p.style.setProperty('--dx', Math.cos(a) * d + 'px'); p.style.setProperty('--dy', Math.sin(a) * d - 30 + 'px'); p.style.setProperty('--r', Math.random() * 720 - 360 + 'deg');
    host.append(p); p.addEventListener('animationend', () => p.remove());
  }
}
function spark(id, w = 120, hh = 40) {
  const a = ASSETS[id];
  if (!a.vol) return `<svg class="wl-spark" viewBox="0 0 ${w} ${hh}" preserveAspectRatio="none"><path d="M0 ${hh / 2}H${w}" stroke="rgba(255,255,255,.25)" stroke-width="2" stroke-dasharray="3 5" fill="none"/></svg>`;
  const v = Wallet.history(id).slice(-48).map((p) => p.v), lo = Math.min(...v), hi = Math.max(...v), sp = hi - lo || 1;
  const pts = v.map((x, i) => [(i / (v.length - 1)) * w, hh - 3 - ((x - lo) / sp) * (hh - 6)]);
  const up = v[v.length - 1] >= v[0], col = up ? '#3ddc84' : '#ff4d5e', line = pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L');
  return `<svg class="wl-spark" viewBox="0 0 ${w} ${hh}" preserveAspectRatio="none"><defs><linearGradient id="wsg${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".35"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs><path d="M${line} L${w} ${hh} L0 ${hh}Z" fill="url(#wsg${id})"/><path d="M${line}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round"/></svg>`;
}

OS.register({
  id: 'exchange', name: 'Wallet', category: 'Finance', version: '3.0.0', size: 9, rating: 4.8, dev: 'Frontier Systems', system: true, preinstalled: true,
  icon: { bg: ['#1b1b1f', '#000000'] },
  desc: 'Your wallet, exchange and coin calculator in one. See every currency and your available balance, send coins to friends, swap PixelCoin, NitroCoin and Credits, buy paint materials and race fuel, follow live charts and claim your daily bonus.',
  create(ctx) {
    const root = ctx.root; root.classList.add('wallet');
    let hide = Store.get('wallet.hide', false), group = 'coins', sel = 'PXC', view = 'markets', range = 96;
    const left = h('div.wl-left'), stage = h('div.wl-stage');
    root.append(left, stage);

    /* =============================== wallet home =============================== */
    const avail = () => COINS.reduce((s, id) => s + Wallet.balance(id) * Wallet.rate(id), 0);
    const day = () => { const now = avail(); const then = COINS.reduce((s, id) => s + Wallet.balance(id) * Wallet.history(id)[Math.max(0, Wallet.history(id).length - 96)].v, 0); return then ? (now - then) / then : 0; };
    const balV = h('span.wl-bal-n'), balSub = h('div.wl-bal-sub');
    const eye = h('button.wl-eye', { html: hide ? SVG.eyeoff : SVG.eye, title: 'Hide balances' });
    const acts = h('div.wl-acts');
    const seg = h('div.wl-seg', { html: '<i class="wl-seg-thumb"></i><button data-g="coins">Currencies</button><button data-g="materials">Materials</button>' });
    const list = h('div.wl-list.scroll');
    left.append(
      h('div.wl-top', h('div.wl-brand', { html: `<span class="wl-brand-ic">${SVG.wallet}</span><b>Wallet</b>` }), eye),
      h('div.wl-bal', h('div.wl-cap', 'Available balance'), h('div.wl-bal-v', h('sup', '¢'), balV), balSub),
      acts, seg, list,
    );
    const ACTS = [['send', 'Send', SVG.send], ['swap', 'Swap', SVG.swap], ['buy', 'Buy', SVG.buy], ['bonus', 'Bonus', SVG.gift]];
    for (const [id, label, svg] of ACTS) {
      const b = h('button.wl-act', { 'data-a': id, html: `<span class="wl-act-ic">${svg}<i class="wl-dot"></i></span><small>${label}</small>` });
      b.onclick = (e) => {
        Sound.tap(); ripple($(b, '.wl-act-ic'));
        if (id === 'send') openSend(ASSETS[sel].kind === 'material' ? 'PXC' : sel);
        if (id === 'swap') openSwap({ from: ASSETS[sel].kind === 'material' || sel === 'CR' ? 'PXC' : sel, to: 'CR' });
        if (id === 'buy') openSwap({ from: 'CR', to: ASSETS[sel].kind === 'material' ? sel : 'BASE' });
        if (id === 'bonus') claim(b);
      };
      acts.append(b);
    }
    eye.onclick = () => { hide = !hide; Store.set('wallet.hide', hide); eye.innerHTML = hide ? SVG.eyeoff : SVG.eye; root.classList.toggle('wl-hidden', hide); Sound.tick(); };
    root.classList.toggle('wl-hidden', hide);
    seg.onclick = (e) => { const b = e.target.closest('button'); if (!b || b.dataset.g === group) return; group = b.dataset.g; Sound.tick(); renderList(); if (group === 'materials' && view === 'markets') setView('materials'); if (group === 'coins' && view === 'materials') setView('markets'); };

    const rows = new Map();
    function renderList() {
      seg.dataset.g = group; $$(seg, 'button').forEach((b) => b.classList.toggle('on', b.dataset.g === group));
      list.innerHTML = ''; rows.clear();
      const ids = group === 'coins' ? COINS : MATERIALS;
      ids.forEach((id, i) => {
        const a = ASSETS[id];
        const r = h('div.wl-row' + (id === sel ? '.on' : ''), { style: { '--i': i }, html: `${coin(id, 52)}<div class="wl-row-n"><b>${a.name}</b><small>${a.kind === 'credits' ? 'Store currency · stable' : `${cr(Wallet.rate(id), 2)} / ${a.unit}`}</small></div><div class="wl-row-sp">${spark(id)}</div><div class="wl-row-r"><b class="wl-num wl-row-bal"></b><small class="wl-row-val"></small></div>` });
        r.onclick = () => { Sound.tick(); sel = id; $$(list, '.wl-row').forEach((x) => x.classList.toggle('on', x === r)); if (a.kind === 'material') setView('materials', id); else setView('markets'); };
        rows.set(id, r); list.append(r);
      });
      updList(true);
    }
    function updList(first) {
      for (const [id, r] of rows) {
        const a = ASSETS[id], bal = Wallet.balance(id), ch = Wallet.change24(id);
        const bEl = $(r, '.wl-row-bal'); first ? (bEl._v = bal, bEl.textContent = fmtAmt(id, bal, false)) : tween(bEl, bal, (v) => fmtAmt(id, v, false));
        $(r, '.wl-row-val').innerHTML = `${a.kind === 'credits' ? 'CR' : cr(bal * Wallet.rate(id))}${a.vol ? ` <span class="${ch >= 0 ? 'ok' : 'bad'}">${pct(ch)}</span>` : ''}`;
        if (!first && a.vol) { $(r, '.wl-row-sp').innerHTML = spark(id); $(r, '.wl-row-n small').textContent = `${cr(Wallet.rate(id), 2)} / ${a.unit}`; }
      }
    }
    function updBalance(flash) {
      tween(balV, avail(), (v) => Math.round(v).toLocaleString(), 900, !!flash);
      const d = day();
      balSub.innerHTML = `<span class="wl-pill ${d >= 0 ? 'ok' : 'bad'}">${pct(d)} today</span><span>Net worth <b class="wl-num">${cr(Wallet.netWorth)}</b> incl. materials</span>`;
      $(acts, '[data-a=bonus]').classList.toggle('ready', Wallet.dailyAvailable);
    }
    function claim(btn) {
      if (!Wallet.dailyAvailable) { const s = Store.get('wallet.streak', 0); toast(`Bonus claimed · ${s}-day streak · back tomorrow`); shake(btn); return; }
      const tx = Wallet.claimDaily(); if (!tx) return;
      const r = localPoint({ clientX: btn.getBoundingClientRect().left + btn.getBoundingClientRect().width / 2, clientY: btn.getBoundingClientRect().top + 30 }, root);
      burst(root, r.x, r.y); Sound.success();
      toast(`Daily bonus · ${tx.items.map((i) => '+' + fmtAmt(i.id, i.amt)).join(' · ')}`);
    }

    /* ================================ the stage ================================ */
    // A view stack: [base view] + pushed flow screens. Each screen = { el, keys?(k), onBack?() }.
    const stack = [];
    const topbar = h('div.wl-stbar');
    const tabs = h('div.wl-tabs', { html: '<i class="wl-tab-thumb"></i><button data-v="markets">Markets</button><button data-v="materials">Materials</button><button data-v="activity">Activity</button>' });
    topbar.append(tabs);
    tabs.onclick = (e) => { const b = e.target.closest('button'); if (b && b.dataset.v !== view) { Sound.tick(); setView(b.dataset.v); } };
    const base = h('div.wl-scr.wl-base');
    stage.append(base);
    function setView(v, focus) {
      const order = ['markets', 'materials', 'activity'], dir = order.indexOf(v) >= order.indexOf(view) ? 1 : -1;
      view = v; while (stack.length) closeTop(true);
      $$(tabs, 'button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
      const i = order.indexOf(v); tabs.style.setProperty('--x', i);
      const body = h('div.wl-view.wl-in-' + (dir > 0 ? 'r' : 'l'));
      base.innerHTML = ''; base.append(topbar, body);
      VIEWS[v](body, focus);
    }
    function push(scr) {
      const prev = stack.length ? stack[stack.length - 1].el : base;
      prev.classList.add('wl-out'); scr.el.classList.add('wl-scr', 'wl-flow', 'wl-in-r');
      stage.append(scr.el); stack.push(scr); Sound.open();
    }
    function closeTop(instant) {
      const s = stack.pop(); if (!s) return false;
      s.onClose?.();
      const prev = stack.length ? stack[stack.length - 1].el : base;
      prev.classList.remove('wl-out'); prev.classList.add('wl-back'); setTimeout(() => prev.classList.remove('wl-back'), 400);
      if (instant) s.el.remove(); else { s.el.classList.add('wl-leave'); setTimeout(() => s.el.remove(), 320); Sound.close(); }
      return true;
    }
    const closeAll = () => { while (stack.length) closeTop(true); base.classList.remove('wl-out'); };
    const topScr = () => stack[stack.length - 1];

    /* -------------------------------- views -------------------------------- */
    let chartDraw = null;
    const VIEWS = {
      markets(body) {
        if (ASSETS[sel].kind !== 'crypto') sel = sel === 'CR' ? 'CR' : 'PXC';
        const id = sel === 'CR' ? 'PXC' : sel, a = ASSETS[id];
        const price = Roller('.wl-price-n');
        const ranges = h('div.wl-ranges', { html: [[24, '6H'], [48, '12H'], [96, '24H']].map(([n, l]) => `<button data-n="${n}" class="${n === range ? 'on' : ''}">${l}</button>`).join('') });
        const pick = h('div.wl-mpick', { html: ['PXC', 'NTR'].map((x) => `<button data-id="${x}" class="${x === id ? 'on' : ''}">${coin(x, 30)}${x}</button>`).join('') });
        const head = h('div.wl-mhead', { html: `${coin(id, 72)}<div><div class="wl-h1">${a.name} <span class="wl-faint">${a.unit}</span></div><div class="wl-dim">Crypto · ${(FEE * 100).toFixed(1)}% network fee · priced in Credits</div></div><div class="grow"></div>` });
        head.append(pick);
        const pr = h('div.wl-price', h('sup', '¢'), price.el, h('span.wl-pill.wl-ch'));
        const cv = h('canvas.wl-chart'), tip = h('div.wl-tip.hidden'), box = h('div.wl-chartbox', cv, tip);
        const stats = h('div.wl-stats');
        const actRow = h('div.wl-mact', { html: `<button class="wl-btn white" data-a="buy">${SVG.buy}Buy ${a.unit}</button><button class="wl-btn" data-a="swap">${SVG.swap}Swap</button><button class="wl-btn" data-a="send">${SVG.send}Send</button>` });
        body.append(head, h('div.wl-prow', pr, ranges), box, h('div.wl-mfoot', stats, actRow));
        pick.onclick = (e) => { const b = e.target.closest('button'); if (b) { sel = b.dataset.id; Sound.tick(); $$(list, '.wl-row').forEach((x) => x.classList.toggle('on', rows.get(sel) === x)); setView('markets'); } };
        ranges.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; range = +b.dataset.n; $$(ranges, 'button').forEach((x) => x.classList.toggle('on', x === b)); Sound.tick(); box.classList.remove('wl-redraw'); void box.offsetWidth; box.classList.add('wl-redraw'); draw(); };
        actRow.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; Sound.tap(); ({ buy: () => openSwap({ from: 'CR', to: id }), swap: () => openSwap({ from: id, to: 'CR' }), send: () => openSend(id) })[b.dataset.a](); };
        let hover = -1;
        const draw = () => {
          if (!cv.isConnected) return;
          const hist = Wallet.history(id).slice(-range), v = Wallet.rate(id), ch = (v - hist[0].v) / hist[0].v;
          price.set(v.toFixed(2)); const chp = $(pr, '.wl-ch'); chp.className = 'wl-pill wl-ch ' + (ch >= 0 ? 'ok' : 'bad'); chp.textContent = pct(ch);
          const vals = hist.map((p) => p.v), hi = Math.max(...vals), lo = Math.min(...vals);
          stats.innerHTML = [['You hold', fmtAmt(id, Wallet.balance(id))], ['Value', cr(Wallet.balance(id) * v)], ['High', cr(hi, 2)], ['Low', cr(lo, 2)]].map(([k, x]) => `<div><span class="wl-cap">${k}</span><b class="wl-num">${x}</b></div>`).join('');
          const { w, h: H, ratio } = fitCanvas(cv); const g = cv.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, H);
          const pad = { l: 8, r: 84, t: 20, b: 34 }, cw = w - pad.l - pad.r, chh = H - pad.t - pad.b;
          const span = hi - lo || 1, y = (x) => pad.t + (1 - (x - lo + span * 0.1) / (span * 1.2)) * chh, x = (i) => pad.l + (i / (vals.length - 1)) * cw;
          const col = ch >= 0 ? '#3ddc84' : '#ff4d5e';
          g.font = '500 14px Inter'; g.textBaseline = 'middle';
          for (let k = 0; k <= 3; k++) { const vv = lo - span * 0.1 + (span * 1.2 * k) / 3, yy = y(vv); g.strokeStyle = 'rgba(255,255,255,.06)'; g.beginPath(); g.moveTo(pad.l, yy); g.lineTo(pad.l + cw, yy); g.stroke(); g.fillStyle = 'rgba(255,255,255,.4)'; g.textAlign = 'left'; g.fillText(vv.toFixed(2), pad.l + cw + 12, yy); }
          g.textAlign = 'center';
          for (let k = 0; k <= 4; k++) { const i = Math.round((k / 4) * (vals.length - 1)); const t = new Date(hist[i].t); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillText(`${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`, x(i), H - 14); }
          const lg = g.createLinearGradient(0, pad.t, 0, pad.t + chh); lg.addColorStop(0, col + '44'); lg.addColorStop(1, col + '00');
          const path = () => { g.beginPath(); vals.forEach((vv, i) => { const px = x(i), py = y(vv); if (!i) g.moveTo(px, py); else { const qx = x(i - 1), qy = y(vals[i - 1]); g.quadraticCurveTo(qx, qy, (qx + px) / 2, (qy + py) / 2); } }); g.lineTo(x(vals.length - 1), y(vals[vals.length - 1])); };
          path(); g.lineTo(x(vals.length - 1), pad.t + chh); g.lineTo(pad.l, pad.t + chh); g.fillStyle = lg; g.fill();
          path(); g.strokeStyle = col; g.lineWidth = 2.5; g.stroke();
          const ly = y(v); g.setLineDash([3, 6]); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(pad.l, ly); g.lineTo(pad.l + cw, ly); g.stroke(); g.setLineDash([]);
          g.fillStyle = '#fff'; g.beginPath(); g.roundRect(pad.l + cw + 4, ly - 14, 76, 28, 14); g.fill(); g.fillStyle = '#000'; g.font = '600 14px Inter'; g.textAlign = 'center'; g.fillText(v.toFixed(2), pad.l + cw + 42, ly + 1);
          g.fillStyle = col; g.beginPath(); g.arc(x(vals.length - 1), ly, 5, 0, 7); g.fill(); g.strokeStyle = col + '55'; g.lineWidth = 6; g.beginPath(); g.arc(x(vals.length - 1), ly, 9 + (Date.now() / 300) % 6, 0, 7); g.stroke();
          if (hover >= 0 && hover < vals.length) {
            const hx = x(hover), hy = y(vals[hover]);
            g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(hx, pad.t); g.lineTo(hx, pad.t + chh); g.stroke();
            g.fillStyle = '#fff'; g.beginPath(); g.arc(hx, hy, 6, 0, 7); g.fill();
            const t = new Date(hist[hover].t); tip.classList.remove('hidden'); tip.style.left = clamp(hx - 70, 0, w - 150) + 'px'; tip.style.top = Math.max(0, hy - 70) + 'px';
            tip.innerHTML = `<b class="wl-num">${cr(vals[hover], 3)}</b><small>${t.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</small>`;
          } else tip.classList.add('hidden');
        };
        cv.addEventListener('pointermove', (e) => { const p = localPoint(e, cv); const n = Math.min(range, Wallet.history(id).length); hover = Math.round(clamp((p.x - 8) / (cv.offsetWidth - 92), 0, 1) * (n - 1)); draw(); });
        cv.addEventListener('pointerleave', () => { hover = -1; draw(); });
        chartDraw = draw; requestAnimationFrame(draw);
      },

      materials(body, focus) {
        const grid = h('div.wl-mats');
        const s = Vehicle.s, missing = (1 - s.fuel) * TANK_L, have = Wallet.balance('FUEL'), use = Math.min(missing, have);
        const ref = h('div.wl-card.wl-refuel', { html: `<div class="wl-refuel-l">${coin('FUEL', 60)}<div><div class="wl-h3">Refuel ${esc(Vehicle.config.name)}</div><div class="wl-dim">Tank ${TANK_L} L · ${Vehicle.rangeKm} km range · you have ${fmtAmt('FUEL', have)}</div></div></div><div class="wl-tank"><i style="width:${s.fuel * 100}%"></i><i class="add" style="left:${s.fuel * 100}%;width:${(use / TANK_L) * 100}%"></i><b>${Math.round(s.fuel * 100)}%</b></div>` });
        const rb = h('button.wl-btn.white', { html: icon('fuel') + (missing < 0.5 ? 'Tank is full' : use + 1e-6 >= missing ? `Fill up · ${missing.toFixed(1)} L` : use > 0 ? `Add ${use.toFixed(1)} L` : 'Buy race fuel') });
        rb.disabled = missing < 0.5;
        rb.onclick = () => { if (use <= 0) return openSwap({ from: 'CR', to: 'FUEL', want: Math.ceil(missing) }); if (refuel()) { const t = $(ref, '.wl-tank i'); t.style.width = Vehicle.s.fuel * 100 + '%'; $(ref, '.wl-tank .add').style.width = '0%'; setTimeout(() => setView('materials'), 900); } };
        ref.append(rb); grid.append(ref);
        MATERIALS.forEach((id, i) => {
          const a = ASSETS[id], bal = Wallet.balance(id), r = Wallet.rate(id);
          const c = h('div.wl-card.wl-mat' + (focus === id ? '.focus' : ''), { 'data-id': id, style: { '--i': i }, html: `<div class="wl-mat-h">${coin(id, 52)}<div class="grow"><div class="wl-h3">${a.name}</div><div class="wl-dim">${esc(a.use)}</div></div>${spark(id, 90, 34)}</div><div class="wl-mat-bal"><span class="wl-num">${fmtAmt(id, bal, false)}</span><small>${a.unit}</small></div><div class="wl-dim">${cr(r, 2)} / ${a.unit} · <span class="${Wallet.change24(id) >= 0 ? 'ok' : 'bad'}">${pct(Wallet.change24(id))}</span></div>` });
          const steps = { BASE: [1, 5], CLEAR: [1, 5], FX: [20, 100], CHROME: [1, 5], FUEL: [10, 40] }[id];
          const row = h('div.wl-mat-buy');
          for (const n of steps) { const b = h('button.wl-chip', `+${n} ${a.unit} · ${cr(Math.ceil(n * r))}`); b.onclick = () => buy(id, n, b, c); row.append(b); }
          const more = h('button.wl-chip.icon', { html: SVG.buy, title: 'Custom amount' }); more.onclick = () => openSwap({ from: 'CR', to: id }); row.append(more);
          c.append(row); grid.append(c);
        });
        body.append(grid);
        if (focus) requestAnimationFrame(() => $(grid, `[data-id="${focus}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
      },

      activity(body) {
        const L = Wallet.log; let f = 'all';
        const ICON = { convert: SVG.swap, earn: SVG.gift, spend: icon('brush'), purchase: icon('download'), send: SVG.send, refuel: icon('fuel') };
        const filt = h('div.wl-filt', { html: [['all', 'All'], ['convert', 'Swaps'], ['send', 'Sent'], ['spend', 'Spending'], ['purchase', 'Store'], ['earn', 'Rewards']].map(([k, l]) => `<button data-f="${k}" class="${k === f ? 'on' : ''}">${l}</button>`).join('') + `<span class="grow"></span><span class="wl-dim">${L.length} transactions</span>` });
        const lst = h('div.wl-ledger.scroll');
        const render = () => {
          lst.innerHTML = '';
          const rs = L.filter((t) => f === 'all' || t.type === f || (f === 'spend' && t.type === 'refuel'));
          if (!rs.length) { lst.append(h('div.wl-empty', { html: `${SVG.wallet}<div>No transactions yet</div><small>Swap some coins or claim your daily bonus.</small>` })); return; }
          rs.forEach((t, i) => lst.append(h('div.wl-tx', { style: { '--i': Math.min(i, 12) }, html: `<span class="wl-tx-ic t-${t.type}">${ICON[t.type] || icon('info')}</span><div class="wl-tx-t"><b>${esc(t.memo || t.type)}</b><small>${timeAgo(t.t)} · ${t.type}${t.fee ? ` · fee ${cr(t.fee, 2)}` : ''}</small></div><div class="wl-tx-a">${t.items.map((it) => `<b class="wl-num ${it.amt >= 0 ? 'ok' : ''}">${it.amt >= 0 ? '+' : '−'}${fmtAmt(it.id, Math.abs(it.amt))}</b>`).join('')}</div>` })));
        };
        filt.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; f = b.dataset.f; $$(filt, 'button').forEach((x) => x.classList.toggle('on', x === b)); Sound.tick(); render(); };
        body.append(filt, lst); render();
      },
    };

    /* ------------------------------ shared parts ------------------------------ */
    function keypad(onKey, extraKey) {
      const kp = h('div.wl-keys');
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', extraKey || '⌫'].forEach((k) => {
        const b = h('button.wl-k', { 'data-k': k, html: k === '⌫' ? SVG.del : k === '⇄' ? SVG.lr : k });
        b.addEventListener('pointerdown', () => { ripple(b); });
        b.onclick = () => onKey(k);
        kp.append(b);
      });
      return kp;
    }
    const flashKey = (scr, k) => { const b = $(scr.el, `.wl-k[data-k="${k === 'Backspace' ? '⌫' : k}"]`); if (b) { ripple(b); b.classList.add('press'); setTimeout(() => b.classList.remove('press'), 120); } };
    /** Append a key to an amount string with a decimals limit. Returns null when rejected. */
    const typeAmt = (s, k, dp) => {
      if (k === '⌫') return s.slice(0, -1);
      if (k === '.') return dp && !s.includes('.') ? (s || '0') + '.' : null;
      const n = s === '0' ? k : s + k, dec = n.split('.')[1];
      if (dec && dec.length > dp) return null;
      if (n.replace('.', '').length > 10) return null;
      return n;
    };
    // pretty-print a typed string with grouping, keeping a trailing '.' / zeros
    const pretty = (s) => { if (!s) return '0'; const [i, d] = s.split('.'); return (+i || 0).toLocaleString() + (d !== undefined ? '.' + d : ''); };
    function assetMenu(anchor, ids, cur, onPick) {
      $(stage, '.wl-pop')?.remove();
      const pop = h('div.wl-pop');
      ids.forEach((id, i) => { const a = ASSETS[id]; const b = h('button' + (id === cur ? '.on' : ''), { style: { '--i': i }, html: `${coin(id, 36)}<span><b>${a.name}</b><small>${fmtAmt(id, Wallet.balance(id))}</small></span>${id === cur ? icon('check') : ''}` }); b.onclick = (e) => { e.stopPropagation(); Sound.tick(); pop.classList.add('out'); setTimeout(() => pop.remove(), 160); onPick(id); }; pop.append(b); });
      const ar = localPoint({ clientX: anchor.getBoundingClientRect().left, clientY: anchor.getBoundingClientRect().bottom }, stage);
      pop.style.left = ar.x + 'px'; pop.style.top = ar.y + 8 + 'px';
      stage.append(pop); Sound.tick();
      const off = (e) => { if (!pop.contains(e.target)) { pop.classList.add('out'); setTimeout(() => pop.remove(), 160); document.removeEventListener('pointerdown', off, true); } };
      setTimeout(() => document.addEventListener('pointerdown', off, true), 0);
    }
    const header = (title, extra) => { const b = h('button.wl-back', { html: SVG.back }); b.onclick = () => closeTop(); return h('div.wl-fhead', b, h('div.wl-ftitle', title), h('div.grow'), extra || ''); };

    /* ================================== SEND ================================== */
    function openSend(asset = 'PXC', person) {
      const contacts = Contacts.contacts.map((id) => Contacts.person(id)).filter((p) => p && !Contacts.blocked.includes(p.id));
      const F = { asset, unit: asset === 'CR' ? 'coin' : 'cr', amt: '', to: person ? Contacts.person(person) : contacts.find((p) => p.online) || contacts[0], speed: 'normal' };
      const big = Roller('.wl-big-n'), conv = h('span.wl-conv-v');
      const unitPill = h('button.wl-unit', { html: `<span></span>${SVG.chev}` });
      const toChip = h('button.wl-to-chip');
      const amtBox = h('div.wl-big', h('sup.wl-big-u'), big.el);
      const convRow = h('button.wl-conv', h('span.wl-conv-dot'), conv, h('span.wl-conv-sw', { html: SVG.updown }));
      const maxChip = h('button.wl-chip', 'MAX'), unitChip = h('button.wl-chip', { html: `<span></span>${SVG.lr}` });
      const card = h('button.wl-acard');
      const cont = h('button.wl-cta', 'Continue');
      const L = h('div.wl-amt-l', header('Send', unitPill), h('div.wl-to', h('span.wl-dim', 'To'), toChip), h('div.wl-amt-c', amtBox, convRow, h('div.wl-chips', maxChip, unitChip)), card);
      const R = h('div.wl-amt-r', keypad((k) => key(k)), cont);
      const el = h('div.wl-amt', L, R);
      const coinAmt = () => { const v = parseFloat(F.amt) || 0; return F.unit === 'cr' ? v / Wallet.rate(F.asset) : v; };
      const feeRate = () => (ASSETS[F.asset].kind === 'crypto' ? SPEEDS[F.speed].fee : 0);
      const maxCoin = () => Wallet.balance(F.asset) / (1 + feeRate());
      const upd = () => {
        const a = ASSETS[F.asset], c = coinAmt(), crv = c * Wallet.rate(F.asset), isCR = F.asset === 'CR';
        $(amtBox, '.wl-big-u').textContent = F.unit === 'cr' || isCR ? '¢' : '';
        big.set(pretty(F.amt) + (F.unit === 'coin' && !isCR ? ' ' + a.unit : ''));
        amtBox.classList.toggle('long', (F.amt || '').length > 7);
        conv.textContent = isCR ? `${Math.round(c).toLocaleString()} Credits · free & instant` : F.unit === 'cr' ? `${c.toFixed(a.dp + 2)} ${a.unit}` : cr(crv, 2);
        $(convRow, '.wl-conv-dot').innerHTML = coin(F.asset, 22);
        convRow.classList.toggle('static', isCR); unitChip.hidden = isCR;
        $(unitPill, 'span').textContent = isCR ? 'CR' : F.unit === 'cr' ? 'CR' : a.unit; unitPill.disabled = isCR;
        $(unitChip, 'span').textContent = F.unit === 'cr' ? 'CR' : a.unit;
        card.innerHTML = `${coin(F.asset, 52)}<span class="wl-acard-n"><b>${a.name}</b><small>${fmtAmt(F.asset, Wallet.balance(F.asset))}</small></span><span class="wl-acard-r"><b class="wl-num">${cr(Wallet.balance(F.asset) * Wallet.rate(F.asset), 2)}</b><span class="wl-chip sm">Use Max</span></span>${SVG.chev}`;
        toChip.innerHTML = ''; toChip.append(avatar(F.to?.name || '?', 34), h('span', F.to?.name || 'Pick a contact'), h('span.wl-chev', { html: SVG.chev }));
        cont.classList.toggle('dim', !(c > 0));
        amtBox.classList.toggle('over', c > maxCoin() + 1e-9);
      };
      const key = (k) => {
        const isCR = F.asset === 'CR', dp = F.unit === 'cr' || isCR ? (isCR ? 0 : 2) : ASSETS[F.asset].dp;
        const n = typeAmt(F.amt, k, dp); if (n === null) return shake(amtBox);
        const prev = F.amt; F.amt = n;
        if (k !== '⌫' && coinAmt() > maxCoin() + 1e-9) { F.amt = prev; shake(amtBox); toast(`Not enough ${ASSETS[F.asset].name}`); return; }
        Sound.tick(); upd();
      };
      const setMax = () => { const m = maxCoin(); const isCR = F.asset === 'CR'; F.amt = F.unit === 'cr' && !isCR ? String(Math.floor(m * Wallet.rate(F.asset) * 100) / 100) : String(+(Math.floor(m * 10 ** ASSETS[F.asset].dp) / 10 ** ASSETS[F.asset].dp).toFixed(ASSETS[F.asset].dp)); Sound.tap(); amtBox.classList.remove('wl-pop-in'); void amtBox.offsetWidth; amtBox.classList.add('wl-pop-in'); upd(); };
      const flipUnit = () => { if (F.asset === 'CR') return; const c = coinAmt(); F.unit = F.unit === 'cr' ? 'coin' : 'cr'; F.amt = c ? (F.unit === 'cr' ? String(Math.round(c * Wallet.rate(F.asset) * 100) / 100) : String(+c.toFixed(ASSETS[F.asset].dp))) : ''; Sound.tap(); el.classList.remove('wl-flip'); void el.offsetWidth; el.classList.add('wl-flip'); upd(); };
      maxChip.onclick = setMax; unitChip.onclick = flipUnit; convRow.onclick = flipUnit; unitPill.onclick = flipUnit;
      card.onclick = (e) => { if (e.target.closest('.wl-chip')) return setMax(); assetMenu(card, COINS, F.asset, (id) => { F.asset = id; F.unit = id === 'CR' ? 'coin' : 'cr'; F.amt = ''; upd(); }); };
      toChip.onclick = () => pickPerson(contacts, (p) => { F.to = p; upd(); });
      cont.onclick = () => { const c = coinAmt(); if (!(c > 0)) return shake(amtBox); if (!F.to) return shake(toChip); if (c > maxCoin() + 1e-9) return shake(amtBox); push(confirmSend(F, c)); };
      upd();
      push({ el, keys: (k) => (k === 'Enter' ? cont.click() : key(k)) });
    }
    function pickPerson(people, onPick) {
      const scr = h('div.wl-people');
      const q = h('input.wl-search', { placeholder: 'Search contacts', type: 'text' });
      const lst = h('div.wl-plist.scroll');
      const render = () => { lst.innerHTML = ''; const s = q.value.trim().toLowerCase(); people.filter((p) => !s || p.name.toLowerCase().includes(s) || (p.handle || '').toLowerCase().includes(s)).forEach((p, i) => { const b = h('button.wl-person', { style: { '--i': i } }); b.append(avatar(p.name, 52), h('span', h('b', p.name), h('small', `@${p.handle || p.id} · ${p.online ? 'online' : 'offline'}`)), h('i.wl-online' + (p.online ? '.on' : ''))); b.onclick = () => { Sound.tick(); closeTop(); onPick(p); }; lst.append(b); }); };
      q.oninput = render;
      scr.append(header('Send to'), q, lst); render();
      push({ el: scr });
      setTimeout(() => q.focus(), 300);
    }
    function confirmSend(F, amt) {
      const a = ASSETS[F.asset];
      const el = h('div.wl-confirm');
      const fee = h('div.wl-fee'), speed = h('button.wl-speed');
      const btn = h('button.wl-cta.face', { html: `${SVG.face}<span>Confirm</span>` });
      const upd = () => {
        const S = SPEEDS[F.speed], f = a.kind === 'crypto' ? amt * S.fee : 0;
        fee.innerHTML = `<b class="wl-num">${a.kind === 'crypto' ? cr(f * Wallet.rate(F.asset), 2) : 'Free'}</b><small>Fee estimate ${SVG.info}</small>`;
        speed.innerHTML = `<span><b>${a.kind === 'crypto' ? S.label : 'Instant'}</b><small>${a.kind === 'crypto' ? S.eta : '~ 1 sec'}</small></span><span class="wl-dots" data-n="${a.kind === 'crypto' ? S.n : 3}"><i></i><i></i><i></i>${icon('clock')}</span>`;
        $(el, '.wl-tv').textContent = cr(amt * Wallet.rate(F.asset), 2);
      };
      el.append(
        header(''),
        h('div.wl-cbody',
          h('div.wl-cic', { html: SVG.wallet }),
          h('div.wl-ctitle', { html: `Confirm transaction to<br>${esc(F.to.name)}` }),
          h('div.wl-crows', { html: `<div><span>Total Value</span><b class="wl-num wl-tv"></b></div><div><span>Send ${a.unit}</span><b class="wl-num">${coin(F.asset, 24)} ${fmtAmt(F.asset, amt, false)}</b></div><div><span>From</span><b><span class="wl-from-ic">${SVG.wallet}</span>Main wallet</b></div>` }),
          h('div.wl-cfee', fee, speed),
        ),
        h('div.wl-cfoot', h('div.wl-note', { html: 'Review the above before confirming.<br>Once made, your transaction is irreversible.' }), btn),
      );
      speed.onclick = () => { if (a.kind !== 'crypto') return; const k = Object.keys(SPEEDS); F.speed = k[(k.indexOf(F.speed) + 1) % k.length]; if (amt * (1 + SPEEDS[F.speed].fee) > Wallet.balance(F.asset) + 1e-9) { F.speed = 'slow'; shake(speed); } Sound.tick(); speed.classList.remove('wl-pop-in'); void speed.offsetWidth; speed.classList.add('wl-pop-in'); upd(); };
      let busy = false;
      btn.onclick = () => {
        if (busy) return; busy = true; btn.classList.add('scan'); $(btn, 'span').textContent = 'Verifying…'; Sound.tap();
        setTimeout(() => {
          const f = a.kind === 'crypto' ? amt * SPEEDS[F.speed].fee : 0;
          const tx = Wallet.send(F.to.name, F.asset, amt, f);
          if (!tx) { busy = false; btn.classList.remove('scan'); $(btn, 'span').textContent = 'Confirm'; shake(btn); toast('Balance changed — not enough funds'); return; }
          btn.classList.replace('scan', 'ok'); $(btn, 'span').textContent = 'Confirmed';
          try { const c = Contacts.dmWith(F.to.id); if (c) Contacts.send(c.id, `💸 Sent you ${fmtAmt(F.asset, amt)} from my Wallet`); } catch { /* social backend optional */ }
          setTimeout(() => success({ title: 'Sent!', big: fmtAmt(F.asset, amt), sub: `to ${F.to.name} · ${cr(amt * Wallet.rate(F.asset), 2)}${f ? ` · fee ${cr(f * Wallet.rate(F.asset), 2)}` : ''}` }), 450);
        }, 1100);
      };
      upd();
      return { el, keys: (k) => k === 'Enter' && btn.click() };
    }

    /* ================================== SWAP ================================== */
    let queue = [], backTo = null;
    function openSwap({ from = 'PXC', to = 'CR', amt = '', want = 0, banner = '' } = {}) {
      if (from === to) to = from === 'CR' ? 'PXC' : 'CR';
      if (ASSETS[from].kind === 'material') from = 'CR';
      const F = { from, to, amt };
      if (want && !amt) { const n = Wallet.need(from, to, want) * 1.0005, dp = ASSETS[from].dp; F.amt = dp ? String(+(Math.ceil(n * 10 ** dp) / 10 ** dp).toFixed(dp)) : String(Math.ceil(n)); }
      const el = h('div.wl-swap');
      const pA = h('button.wl-apill'), pB = h('button.wl-apill'), amtA = h('div.wl-samt.active'), est = Roller('.wl-est');
      const sw = h('button.wl-swapbtn', { html: SVG.down });
      const info = h('div.wl-sinfo');
      const chips = h('div.wl-chips', { html: '<button class="wl-chip" data-p=".25">25%</button><button class="wl-chip" data-p=".5">50%</button><button class="wl-chip" data-p="1">MAX</button>' });
      const cA = h('div.wl-scard', h('div.wl-slab', h('span', 'Asset'), h('span', 'Amount')), h('div.wl-sline', pA, amtA));
      const cB = h('div.wl-scard.b', h('div.wl-slab', h('span', 'Asset'), h('span', 'Est. Receive')), h('div.wl-sline', pB, h('div.wl-samt.est', est.el)));
      const review = h('button.wl-cta', 'Review transaction');
      const L = h('div.wl-swap-l', header(''), h('div.wl-stitle', ASSETS[to].kind === 'material' ? 'Buy' : 'Swap'), banner ? h('div.wl-banner', { html: banner }) : '', h('div.wl-scards', cA, sw, cB), chips, info);
      const R = h('div.wl-amt-r', keypad((k) => key(k)), review);
      el.append(L, R);
      const q = () => Wallet.quote(F.from, F.to, parseFloat(F.amt) || 0);
      const upd = () => {
        const A = ASSETS[F.from], B = ASSETS[F.to], Q = q();
        $(L, '.wl-stitle').textContent = B.kind === 'material' ? `Buy ${B.name.toLowerCase()}` : 'Swap';
        const lab = (X) => (X.kind === 'material' ? X.name : X.unit);
        pA.innerHTML = `${coin(F.from, 30)}<b>${lab(A)}</b>${SVG.chev}`; pB.innerHTML = `${coin(F.to, 30)}<b>${lab(B)}</b>${SVG.chev}`;
        amtA.innerHTML = `<span class="wl-num">${pretty(F.amt)}</span><i class="wl-caret"></i><small>Balance ${fmtAmt(F.from, Wallet.balance(F.from))}</small>`;
        amtA.classList.toggle('empty', !F.amt); amtA.classList.toggle('over', (parseFloat(F.amt) || 0) > Wallet.balance(F.from) + 1e-9);
        est.set(fmtAmt(F.to, Q.out || 0, false));
        const crypto = A.kind === 'crypto' || B.kind === 'crypto';
        info.innerHTML = `<div><span>Rate</span><b class="wl-num">1 ${A.unit} = ${((r) => r.toFixed(r < 1 ? 4 : B.dp > 2 ? B.dp : 2))(Wallet.rate(F.from) / Wallet.rate(F.to))} ${B.unit}</b></div><div><span>Spread</span><b class="wl-num">${crypto ? `${(FEE * 100).toFixed(1)}% · ${cr(Q.fee || 0, 2)}` : 'None'}</b></div><div><span>${B.kind === 'material' ? 'Use' : 'You\'ll have'}</span><b class="wl-num">${B.kind === 'material' ? esc(B.use) + ' · non-refundable' : fmtAmt(F.to, Wallet.balance(F.to) + (Q.ok ? Q.out : 0))}</b></div>`;
        review.classList.toggle('dim', !Q.ok);
        sw.disabled = B.kind === 'material';
      };
      const key = (k) => { const n = typeAmt(F.amt, k, ASSETS[F.from].dp); if (n === null) return shake(amtA); const prev = F.amt; F.amt = n; if (k !== '⌫' && (parseFloat(n) || 0) > Wallet.balance(F.from) + 1e-9) { F.amt = prev; shake(amtA); toast(`Not enough ${ASSETS[F.from].name}`); return; } Sound.tick(); upd(); };
      chips.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const dp = ASSETS[F.from].dp, v = Wallet.balance(F.from) * +b.dataset.p; F.amt = v > 0 ? String(+(Math.floor(v * 10 ** dp) / 10 ** dp).toFixed(dp)) : ''; Sound.tap(); amtA.classList.remove('wl-pop-in'); void amtA.offsetWidth; amtA.classList.add('wl-pop-in'); upd(); };
      sw.onclick = () => { if (ASSETS[F.to].kind === 'material') return shake(sw); const Q = q(); [F.from, F.to] = [F.to, F.from]; F.amt = Q.ok ? String(+Q.out.toFixed(ASSETS[F.from].dp)) : ''; if ((parseFloat(F.amt) || 0) > Wallet.balance(F.from)) F.amt = ''; sw.classList.remove('spin'); void sw.offsetWidth; sw.classList.add('spin'); el.classList.remove('wl-flipcards'); void el.offsetWidth; el.classList.add('wl-flipcards'); Sound.tap(); upd(); };
      pA.onclick = () => assetMenu(pA, COINS.filter((x) => x !== F.to), F.from, (id) => { F.from = id; F.amt = ''; upd(); });
      pB.onclick = () => assetMenu(pB, ASSET_IDS.filter((x) => x !== F.from), F.to, (id) => { F.to = id; upd(); });
      review.onclick = () => { const Q = q(); if (!Q.ok) { shake(amtA); if (Q.reason) toast(Q.reason); return; } reviewSheet(F, Q, el); };
      upd();
      const scr = { el, keys: (k) => { if ($(el, '.wl-sheet-wrap')) return k === 'Enter' && $(el, '.wl-sheet .wl-cta')?.click(); k === 'Enter' ? review.click() : key(k); }, onBack: () => { const s = $(el, '.wl-sheet-wrap'); if (s) { s._close(); return true; } return false; }, upd };
      push(scr);
    }
    function reviewSheet(F, Q, host) {
      const A = ASSETS[F.from], B = ASSETS[F.to];
      const wrap = h('div.wl-sheet-wrap'), sh = h('div.wl-sheet');
      const back = h('button.wl-sh-back', { html: SVG.del }), cancel = h('button.wl-sh-cancel', 'Cancel');
      const big = Roller('.wl-sh-big');
      const go = h('button.wl-cta.black', h('span.wl-fill'), h('span.wl-cta-t', B.kind === 'material' ? 'Buy' : 'Swap'));
      sh.append(
        h('div.wl-sh-head', back, h('b', 'Review transaction'), cancel),
        h('div.wl-sh-cap', 'Estimated amount to receive'),
        h('div.wl-sh-amt', big.el, h('span', ' ' + B.unit)),
        h('div.wl-sh-row', { html: `<span>Spread</span><b class="wl-num">${Q.fee ? cr(Q.fee, 2) : '0'}</b>` }),
        h('div.wl-sh-row', { html: `<span>You pay</span><b class="wl-num">${fmtAmt(F.from, parseFloat(F.amt))}</b>` }),
        h('div.wl-sh-pair', { html: `<div><b>${A.name}</b><small>${A.unit}</small></div><span class="wl-sh-arrow">${SVG.right}</span><div class="r"><b>${B.name}</b><small>${B.unit}</small></div>` }),
        go,
      );
      wrap.append(sh); host.append(wrap);
      requestAnimationFrame(() => { wrap.classList.add('in'); setTimeout(() => big.set(fmtAmt(F.to, Q.out, false)), 160); });
      Sound.open();
      const close = () => { wrap.classList.remove('in'); setTimeout(() => wrap.remove(), 320); Sound.close(); };
      wrap._close = close;
      back.onclick = close; cancel.onclick = close;
      wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) close(); });
      let busy = false;
      go.onclick = () => {
        if (busy) return; busy = true; go.classList.add('busy'); $(go, '.wl-cta-t').textContent = B.kind === 'material' ? 'Buying…' : 'Swapping…'; Sound.tap();
        setTimeout(() => {
          const amt = parseFloat(F.amt) || 0, q2 = Wallet.quote(F.from, F.to, amt);
          const tx = q2.ok && Wallet.convert(F.from, F.to, amt, B.kind === 'material' ? `Bought ${B.name}` : undefined);
          if (!tx) { busy = false; go.classList.remove('busy'); $(go, '.wl-cta-t').textContent = 'Swap'; shake(go); toast(q2.reason || 'Rate changed — try again'); return; }
          // shopping list progress
          let next = null;
          if (queue.length && Wallet.balance(queue[0].id) >= queue[0].target - 1e-6) { queue.shift(); if (queue.length) next = 'queue'; }
          const sub = `${fmtAmt(F.from, amt)} → ${fmtAmt(F.to, q2.out)}`;
          success({ title: B.kind === 'material' ? 'Purchase complete' : 'Swap complete', big: '+' + fmtAmt(F.to, q2.out), sub, next });
        }, 850);
      };
    }

    /* ================================ SUCCESS ================================ */
    function success({ title, big, sub, next }) {
      closeAll();
      const el = h('div.wl-done');
      const chk = h('div.wl-check', { html: '<svg viewBox="0 0 120 120"><circle class="c" cx="60" cy="60" r="52"/><path class="k" d="M38 62l15 15 30-32"/></svg>' });
      const btns = h('div.wl-done-b');
      const done = h('button.wl-cta', next ? `Next: ${ASSETS[queue[0].id].name}` : backTo && !queue.length ? `Back to ${OS.app(backTo)?.name || backTo}` : 'Done');
      const act = h('button.wl-btn', 'View activity');
      btns.append(done, act);
      el.append(chk, h('div.wl-done-t', title), h('div.wl-done-big.wl-num', big), h('div.wl-dim', sub), btns);
      done.onclick = () => {
        closeAll();
        if (next) return prefill();
        if (backTo && !queue.length) { const b = backTo; backTo = null; return OS.launch(b); }
      };
      act.onclick = () => { closeAll(); setView('activity'); };
      push({ el, keys: (k) => k === 'Enter' && done.click() });
      Sound.success();
      setTimeout(() => { const r = localPoint({ clientX: chk.getBoundingClientRect().left + chk.getBoundingClientRect().width / 2, clientY: chk.getBoundingClientRect().top + chk.getBoundingClientRect().height / 2 }, el); burst(el, r.x, r.y, ['#3ddc84', '#fff', '#a78bfa', '#ffb020']); }, 420);
    }

    /* =============================== helpers =============================== */
    const buy = (id, n, btn, card) => {
      const crAmt = n * Wallet.rate(id) * 1.0001;
      if (crAmt > Wallet.balance('CR')) { shake(btn); return toast('Not enough Credits — swap some PixelCoin first'); }
      Wallet.convert('CR', id, crAmt, `Bought ${ASSETS[id].name}`); Sound.success();
      const bal = $(card, '.wl-mat-bal .wl-num'); bal._v = Wallet.balance(id) - n; tween(bal, Wallet.balance(id), (v) => fmtAmt(id, v, false));
      const f = h('span.wl-float', `+${n} ${ASSETS[id].unit}`); btn.append(f); f.addEventListener('animationend', () => f.remove());
    };
    const refuel = () => {
      const missing = (1 - Vehicle.s.fuel) * TANK_L, use = +Math.min(missing, Wallet.balance('FUEL')).toFixed(1);
      if (use <= 0) return false;
      Wallet.spend({ FUEL: use }, `Refuelled ${Vehicle.config.name} · ${use} L`, 'refuel');
      Vehicle.s.fuel = clamp(Vehicle.s.fuel + use / TANK_L, 0, 1); Vehicle.emit('state');
      Sound.success(); toast(`Refuelled ${use} L · ${Math.round(Vehicle.s.fuel * 100)}%`);
      return true;
    };
    // shopping list handed over by another app (e.g. Paint's bill of materials): [{ id, target balance }]
    function prefill() {
      const { id, target } = queue[0]; const want = Math.max(0, target - Wallet.balance(id));
      const from = ['CR', 'PXC', 'NTR'].find((x) => x !== id && Wallet.balance(x) >= Wallet.need(x, id, want)) || (id === 'CR' ? 'PXC' : 'CR');
      const who = backTo ? OS.app(backTo)?.name || backTo : 'You';
      openSwap({ from, to: id, want, banner: `<b>${esc(who)}</b> needs <b>${fmtAmt(id, want)}</b> ${esc(ASSETS[id].name)}${queue.length > 1 ? ` · ${queue.length - 1} more after this` : ''} — pre-filled from ${esc(ASSETS[from].name)}` });
    }

    /* ============================ live updates ============================ */
    const off1 = Wallet.on('rates', () => { if (!ctx.visible) return; updList(false); updBalance(false); if (!stack.length && view === 'markets') chartDraw?.(); topScr()?.upd?.(); });
    const off2 = Wallet.on('change', () => { if (!ctx.visible) return; updList(false); updBalance(true); });
    ctx.own(off1); ctx.own(off2);
    const kd = (e) => {
      if (!ctx.visible || e.target.closest?.('input,textarea')) return;
      const s = topScr(); if (!s?.keys) return;
      const k = e.key === 'Backspace' ? '⌫' : e.key === ',' ? '.' : e.key;
      if (/^[\d.]$/.test(k) || k === '⌫' || k === 'Enter') { e.preventDefault(); flashKey(s, k); s.keys(k); }
    };
    window.addEventListener('keydown', kd); ctx.own(() => window.removeEventListener('keydown', kd));

    renderList(); updBalance(); setView('markets');
    return {
      onIntent(intent) {
        if (!intent) return;
        if (intent.tab === 'convert') { closeAll(); openSwap({ from: 'PXC', to: 'CR' }); }
        else if (intent.tab === 'materials') { group = 'materials'; renderList(); setView('materials'); }
        else if (intent.tab === 'ledger' || intent.tab === 'activity') setView('activity');
        else if (intent.tab === 'markets') setView('markets');
        if (intent.send) { closeAll(); openSend(intent.asset || 'PXC', intent.send); }
        const needs = intent.needs || (intent.to ? { [intent.to]: +intent.want || 0 } : null);
        if (needs) {
          closeAll();
          queue = Object.entries(needs).map(([id, want]) => ({ id, target: Wallet.balance(id) + want }));
          backTo = intent.back || null;
          if (queue.some((q) => q.target > Wallet.balance(q.id) && q.target - Wallet.balance(q.id) > 1e-9)) prefill();
          else openSwap({ from: 'CR', to: Object.keys(needs)[0] || 'PXC' });
        }
      },
      onResume() { updList(false); updBalance(); if (!stack.length) setView(view); },
      onBack() { if ($(stage, '.wl-pop')) { $(stage, '.wl-pop').remove(); return true; } const s = topScr(); if (s) { if (s.onBack?.()) return true; closeTop(); return true; } return false; },
    };
  },
});
