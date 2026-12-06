// Exchange — the wallet & coin converter (replaces the old Calculator).
// Convert PixelCoin / NitroCoin / Credits between each other and into consumable materials
// (paint base coat, clear coat, effect pigment, chrome film, race fuel). Credits buy Play Store items.
// Tabs: Markets (24 h charts) · Convert (keypad converter) · Materials (inventory + refuel) · Ledger.
// C++ port: ExchangeActivity over WalletService; the chart is a polyline into the 2D canvas layer.
import { OS } from '../core/os.js';
import { Store } from '../core/store.js';
import { h, el, esc, $, $$, fitCanvas, clamp, timeAgo } from '../core/util.js';
import { icon } from '../core/icons.js';
import { Tabs, Seg, toast, dialog, SliderRow } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Vehicle } from '../core/vehicle.js';
import { Wallet, ASSETS, ASSET_IDS, FEE, fmtAmt } from '../services/wallet.js';

// one-time migration: the Calculator package became Exchange
(() => {
  const ins = Store.get('pm.installed'); if (ins && ins.includes('calculator')) Store.set('pm.installed', [...new Set(ins.map((x) => (x === 'calculator' ? 'exchange' : x)))]);
  const lay = Store.get('home.layout'); if (lay && lay.includes('calculator')) Store.set('home.layout', [...new Set(lay.map((x) => (x === 'calculator' ? 'exchange' : x)))]);
  if (ins && !ins.includes('calculator') && !ins.includes('exchange')) Store.set('pm.installed', [...ins, 'exchange']);
  if (lay && !lay.includes('exchange')) Store.set('home.layout', [...lay, 'exchange']);
})();

export const TANK_L = 62; // vehicle tank capacity for the refuel flow
const TRADEABLE = ['PXC', 'NTR', 'CR'];
const MATERIALS = ASSET_IDS.filter((id) => ASSETS[id].kind === 'material');
const coin = (id, size = 44) => `<span class="ex-coin" style="--c:${ASSETS[id].color};--s:${size}px">${ASSETS[id].kind === 'material' ? icon({ BASE: 'bucket', CLEAR: 'shield', FX: 'star', CHROME: 'layers', FUEL: 'fuel' }[id]) : id === 'CR' ? '¢' : id === 'PXC' ? 'P' : 'N'}</span>`;
const pct = (v) => `${v >= 0 ? '▲' : '▼'} ${(Math.abs(v) * 100).toFixed(2)}%`;
const crStr = (v) => `${Math.round(v).toLocaleString()} CR`;

OS.register({
  id: 'exchange', name: 'Exchange', category: 'Finance', version: '2.0.0', size: 7, rating: 4.7, dev: 'Frontier Systems', system: true, preinstalled: true,
  icon: { bg: ['#2b2350', '#120e26'] },
  desc: 'Your wallet and coin exchange. Trade PixelCoin and NitroCoin for Credits, buy paint materials and race fuel, follow live 24 h charts and claim your daily bonus.',
  create(ctx) {
    const root = ctx.root; root.classList.add('exchange');
    const side = h('div.ex-side.scroll'), main = h('div.ex-main');
    root.append(side, main);
    let tab = 'convert', market = 'PXC';
    const conv = { from: 'CR', to: 'PXC', amt: '' };

    /* ------------------------------ sidebar ------------------------------ */
    const renderSide = () => {
      side.innerHTML = '';
      const nw = Wallet.netWorth;
      side.append(h('div.ex-worth', { html: `<div class="cap">Net worth</div><div class="ex-worth-v num">${crStr(nw)}</div><div class="dim">≈ ${(nw / Wallet.rate('PXC')).toFixed(3)} PXC</div>` }));
      const daily = h('div.card.ex-daily' + (Wallet.dailyAvailable ? '.ready' : ''));
      const streak = Store.get('wallet.streak', 0);
      daily.innerHTML = `${icon('star')}<div class="grow"><b>${Wallet.dailyAvailable ? 'Daily bonus ready' : 'Bonus claimed'}</b><small>${Wallet.dailyAvailable ? `+50 CR · +${(0.25 + Math.min(streak + 1, 7) * 0.05).toFixed(2)} PXC` : `Streak ${streak} day${streak === 1 ? '' : 's'} · back tomorrow`}</small></div>`;
      if (Wallet.dailyAvailable) { const b = h('button.btn.primary.sm', 'Claim'); b.onclick = () => { const tx = Wallet.claimDaily(); if (tx) { Sound.notify(); toast(`Daily bonus · ${tx.items.map((i) => '+' + fmtAmt(i.id, i.amt)).join(' · ')}`); } }; daily.append(b); }
      side.append(daily);
      const group = (title, ids) => {
        side.append(h('div.cap.ex-gt', title));
        for (const id of ids) {
          const a = ASSETS[id], ch = Wallet.change24(id), bal = Wallet.balance(id);
          const r = h('div.ex-asset' + ((tab === 'markets' && market === id) ? '.on' : ''), { html: `${coin(id)}<div class="grow"><b>${a.name}</b><small>${a.kind === 'credits' ? 'Store currency' : `${Wallet.rate(id).toFixed(a.kind === 'crypto' ? 2 : 2)} CR / ${a.unit}`}</small></div><div class="ex-asset-r"><b class="num">${fmtAmt(id, bal, false)}</b><small class="${ch >= 0 ? 'ok' : 'danger'}">${a.vol ? pct(ch) : a.unit}</small></div>` });
          r.onclick = () => { Sound.tick(); market = id; setTab(a.kind === 'credits' ? 'convert' : 'markets'); };
          side.append(r);
        }
      };
      group('Coins', TRADEABLE); group('Materials', MATERIALS);
    };

    /* ------------------------------- tabs -------------------------------- */
    const tabs = Tabs([{ id: 'markets', label: 'Markets' }, { id: 'convert', label: 'Convert' }, { id: 'materials', label: 'Materials' }, { id: 'ledger', label: 'Ledger' }], tab, (v) => setTab(v));
    const head = h('div.ex-head', tabs);
    const pane = h('div.ex-pane');
    main.append(head, pane);
    const setTab = (v) => { tab = v; tabs.set(v); pane.innerHTML = ''; pane.className = 'ex-pane ex-' + v; R[v](); renderSide(); };

    const R = {
      /* ---------------------------- markets ---------------------------- */
      markets() {
        if (!ASSETS[market].vol) market = 'PXC';
        const chips = h('div.ex-mchips');
        for (const id of ASSET_IDS.filter((x) => ASSETS[x].vol)) { const c = h('button.chip' + (id === market ? '.on' : ''), { html: `${coin(id, 26)}${id}` }); c.onclick = () => { market = id; setTab('markets'); }; chips.append(c); }
        const hdr = h('div.ex-mhead'), cv = h('canvas.ex-chart'), stats = h('div.ex-mstats'), acts = h('div.row.ex-macts');
        const chartBox = h('div.card.ex-chartbox', cv, h('div.ex-tip.hidden'));
        pane.append(chips, hdr, chartBox, stats, acts);
        const a = ASSETS[market];
        let hover = -1;
        const draw = () => {
          const hist = Wallet.history(market).slice(-96), v = Wallet.rate(market), ch = Wallet.change24(market);
          const vals = hist.map((p) => p.v), hi = Math.max(...vals), lo = Math.min(...vals);
          hdr.innerHTML = `${coin(market, 64)}<div><div class="h1">${a.name} <span class="faint">${a.unit}</span></div><div class="dim">${a.kind === 'crypto' ? `Crypto · ${(FEE * 100).toFixed(1)}% network fee` : `Material · ${esc(a.use)}`}</div></div><div class="grow"></div><div class="ex-price"><div class="num">${v.toFixed(a.kind === 'crypto' ? 2 : 3)}<small> CR</small></div><div class="${ch >= 0 ? 'ok' : 'danger'}">${pct(ch)} · 24 h</div></div>`;
          stats.innerHTML = [['24 h high', hi.toFixed(2)], ['24 h low', lo.toFixed(2)], ['You hold', fmtAmt(market, Wallet.balance(market))], ['Value', crStr(Wallet.balance(market) * v)]].map(([k, x]) => `<div class="card"><span class="cap">${k}</span><b class="num">${x}</b></div>`).join('');
          const { w, h: H, ratio } = fitCanvas(cv); const g = cv.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, H);
          const pad = { l: 16, r: 86, t: 24, b: 40 }, cw = w - pad.l - pad.r, chh = H - pad.t - pad.b;
          const span = (hi - lo) || 1, y = (x) => pad.t + (1 - (x - lo + span * 0.08) / (span * 1.16)) * chh, x = (i) => pad.l + i / (vals.length - 1) * cw;
          const col = ch >= 0 ? '#39e08a' : '#ff3b4e';
          g.font = '500 15px Rajdhani'; g.textBaseline = 'middle';
          for (let k = 0; k <= 4; k++) { const vv = lo - span * 0.08 + span * 1.16 * k / 4, yy = y(vv); g.strokeStyle = 'rgba(255,255,255,.06)'; g.beginPath(); g.moveTo(pad.l, yy); g.lineTo(pad.l + cw, yy); g.stroke(); g.fillStyle = 'rgba(255,255,255,.45)'; g.textAlign = 'left'; g.fillText(vv.toFixed(2), pad.l + cw + 12, yy); }
          g.textAlign = 'center';
          for (let k = 0; k <= 6; k++) { const i = Math.round(k / 6 * (vals.length - 1)); const t = new Date(hist[i].t); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillText(`${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`, x(i), H - 18); }
          const lg = g.createLinearGradient(0, pad.t, 0, pad.t + chh); lg.addColorStop(0, col + '55'); lg.addColorStop(1, col + '00');
          g.beginPath(); vals.forEach((vv, i) => (i ? g.lineTo(x(i), y(vv)) : g.moveTo(x(i), y(vv)))); g.lineTo(x(vals.length - 1), pad.t + chh); g.lineTo(pad.l, pad.t + chh); g.fillStyle = lg; g.fill();
          g.beginPath(); vals.forEach((vv, i) => (i ? g.lineTo(x(i), y(vv)) : g.moveTo(x(i), y(vv)))); g.strokeStyle = col; g.lineWidth = 3; g.shadowColor = col; g.shadowBlur = 12; g.stroke(); g.shadowBlur = 0;
          // live price tag
          const ly = y(v); g.setLineDash([4, 6]); g.strokeStyle = col + 'aa'; g.lineWidth = 1; g.beginPath(); g.moveTo(pad.l, ly); g.lineTo(pad.l + cw, ly); g.stroke(); g.setLineDash([]);
          g.fillStyle = col; g.beginPath(); g.roundRect(pad.l + cw + 4, ly - 14, 78, 28, 8); g.fill(); g.fillStyle = '#071008'; g.font = '700 16px Rajdhani'; g.textAlign = 'center'; g.fillText(v.toFixed(2), pad.l + cw + 43, ly + 1);
          g.fillStyle = '#fff'; g.beginPath(); g.arc(x(vals.length - 1), ly, 5, 0, 7); g.fill();
          const tip = $(chartBox, '.ex-tip');
          if (hover >= 0 && hover < vals.length) {
            const hx = x(hover), hy = y(vals[hover]);
            g.strokeStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(hx, pad.t); g.lineTo(hx, pad.t + chh); g.stroke();
            g.fillStyle = col; g.beginPath(); g.arc(hx, hy, 7, 0, 7); g.fill();
            const t = new Date(hist[hover].t); tip.classList.remove('hidden'); tip.style.left = clamp(hx - 70, 0, w - 160) + 'px'; tip.style.top = Math.max(0, hy - 74) + 'px';
            tip.innerHTML = `<b class="num">${vals[hover].toFixed(3)} CR</b><small>${t.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</small>`;
          } else tip.classList.add('hidden');
        };
        const pick = (e) => { const r = cv.getBoundingClientRect(); const lx = (e.clientX - r.left) / r.width * cv.clientWidth; hover = clamp(Math.round((lx - 16) / (cv.clientWidth - 102) * 95), 0, 95); draw(); };
        cv.addEventListener('pointermove', pick); cv.addEventListener('pointerdown', pick); cv.addEventListener('pointerleave', () => { hover = -1; draw(); });
        requestAnimationFrame(draw);
        pane._draw = draw;
        if (a.kind === 'crypto') {
          const buy = h('button.btn.primary', { html: icon('down') + `Buy ${a.unit}` }); buy.onclick = () => { Object.assign(conv, { from: 'CR', to: market, amt: '' }); setTab('convert'); };
          const sell = h('button.btn', { html: icon('up') + `Sell ${a.unit}` }); sell.onclick = () => { Object.assign(conv, { from: market, to: 'CR', amt: '' }); setTab('convert'); };
          acts.append(buy, sell);
        } else { const buy = h('button.btn.primary', { html: icon('plus') + `Buy ${a.name}` }); buy.onclick = () => { Object.assign(conv, { from: 'CR', to: market, amt: '' }); setTab('convert'); }; acts.append(buy, h('span.dim', 'Materials are consumed by the Paint shop and refuelling and cannot be sold back.')); }
      },

      /* ---------------------------- convert ---------------------------- */
      convert() {
        const left = h('div.ex-cv'), keys = h('div.ex-keys');
        pane.append(left, keys);
        const fromBox = h('div.card.ex-box'), toBox = h('div.card.ex-box.to'), info = h('div.ex-info'), go = h('button.btn.primary.ex-go');
        const swap = h('button.icon-btn.ex-swap', { html: icon('refresh') });
        left.append(fromBox, swap, toBox, info, go);
        const pickRow = (sel, ids, cb) => { const r = h('div.ex-pick'); for (const id of ids) { const b = h('button' + (id === sel ? '.on' : ''), { html: `${coin(id, 28)}<span>${id}</span>` }); b.onclick = () => { Sound.tick(); cb(id); }; r.append(b); } return r; };
        const upd = () => {
          if (conv.from === conv.to) conv.to = conv.from === 'CR' ? 'PXC' : 'CR';
          const A = ASSETS[conv.from], B = ASSETS[conv.to], amt = parseFloat(conv.amt) || 0;
          const q = Wallet.quote(conv.from, conv.to, amt);
          fromBox.innerHTML = `<div class="row"><span class="cap grow">You pay</span><span class="dim">Balance <b class="num">${fmtAmt(conv.from, Wallet.balance(conv.from))}</b></span></div>`;
          fromBox.append(pickRow(conv.from, TRADEABLE, (id) => { conv.from = id; upd(); }));
          const amtRow = h('div.ex-amt', { html: `<span class="num ${conv.amt ? '' : 'faint'}">${conv.amt || '0'}</span><small>${A.unit}</small>` });
          const quick = h('div.ex-quick'); for (const [l, f] of [['25%', 0.25], ['50%', 0.5], ['Max', 1]]) { const b = h('button.chip', l); b.onclick = () => { const v = Wallet.balance(conv.from) * f; conv.amt = String(+v.toFixed(A.dp)); upd(); }; quick.append(b); }
          amtRow.append(quick); fromBox.append(amtRow);
          toBox.innerHTML = `<div class="row"><span class="cap grow">You receive</span><span class="dim">Balance <b class="num">${fmtAmt(conv.to, Wallet.balance(conv.to))}</b></span></div>`;
          toBox.append(pickRow(conv.to, ASSET_IDS.filter((x) => x !== conv.from), (id) => { conv.to = id; upd(); }));
          toBox.append(h('div.ex-amt', { html: `<span class="num ${q.out ? 'accent' : 'faint'}">${fmtAmt(conv.to, q.out || 0, false)}</span><small>${B.unit}</small>` }));
          const crypto = A.kind === 'crypto' || B.kind === 'crypto';
          info.innerHTML = `<div><span class="cap">Rate</span><b class="num">1 ${A.unit} = ${(Wallet.rate(conv.from) / Wallet.rate(conv.to)).toFixed(B.dp > 2 ? B.dp : 3)} ${B.unit}</b></div><div><span class="cap">Fee</span><b class="num">${crypto ? `${(FEE * 100).toFixed(1)}% · ${(q.fee || 0).toFixed(2)} CR` : 'None'}</b></div><div><span class="cap">After</span><b class="num">${fmtAmt(conv.from, Wallet.balance(conv.from) - (q.ok ? amt : 0))}</b></div>${B.kind === 'material' ? `<div class="full"><span class="cap">Use</span><b>${esc(B.use)} · non-refundable</b></div>` : ''}`;
          go.disabled = !q.ok; go.innerHTML = q.ok ? `${icon('check')} Convert ${fmtAmt(conv.from, amt)} → ${fmtAmt(conv.to, q.out)}` : esc(q.reason || 'Enter an amount');
        };
        swap.onclick = () => { Sound.tick(); if (ASSETS[conv.to].kind === 'material') return toast('Materials can\'t be sold back'); [conv.from, conv.to] = [conv.to, conv.from]; conv.amt = ''; upd(); };
        go.onclick = () => {
          const amt = parseFloat(conv.amt) || 0; const q = Wallet.quote(conv.from, conv.to, amt);
          if (!q.ok) return Sound.error?.();
          Wallet.convert(conv.from, conv.to, amt); Sound.notify();
          toast(`Converted ${fmtAmt(conv.from, amt)} → ${fmtAmt(conv.to, q.out)}`);
          conv.amt = ''; upd(); renderSide();
          if (queue.length && Wallet.balance(queue[0].id) >= queue[0].target - 1e-6) { queue.shift(); if (queue.length) prefill(); else if (backTo) { const b = backTo; backTo = null; dialog({ title: 'All set', icon: 'check', body: `Everything you needed is now in your wallet. Return to ${OS.app(b)?.name || b} to finish?`, buttons: [{ id: 'n', label: 'Stay' }, { id: 'y', label: `Back to ${OS.app(b)?.name || b}`, primary: true }] }).then((r) => r === 'y' && OS.launch(b)); } }
        };
        const press = (k) => {
          Sound.tick(); const dp = ASSETS[conv.from].dp;
          if (k === 'C') conv.amt = '';
          else if (k === '⌫') conv.amt = conv.amt.slice(0, -1);
          else if (k === '.') { if (dp && !conv.amt.includes('.')) conv.amt = (conv.amt || '0') + '.'; }
          else if (k === '00') { if (conv.amt) conv.amt += '00'; }
          else { const n = conv.amt === '0' ? k : conv.amt + k; const dec = n.split('.')[1]; if (!dec || dec.length <= dp) conv.amt = n; }
          if (conv.amt.length > 12) conv.amt = conv.amt.slice(0, 12);
          upd();
        };
        ['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', '⌫', 'C', '00'].forEach((k) => { const b = h('button.calc-k' + (/[C⌫]/.test(k) ? '.fn' : ''), k); b.onclick = () => press(k); keys.append(b); });
        pane._keys = (e) => { const m = { Backspace: '⌫', Escape: 'C', Enter: '=' }; const k = m[e.key] || e.key; if (k === '=') { go.click(); return true; } if (/^[\d.]$|^[⌫C]$/.test(k)) { press(k); return true; } return false; };
        upd();
        pane._upd = upd;
      },

      /* --------------------------- materials --------------------------- */
      materials() {
        const grid = h('div.ex-mats');
        for (const id of MATERIALS) {
          const a = ASSETS[id], bal = Wallet.balance(id), r = Wallet.rate(id);
          const c = h('div.card.ex-mat', { html: `<div class="row">${coin(id, 56)}<div class="grow"><div class="h3">${a.name}</div><div class="dim">${esc(a.use)}</div></div></div><div class="ex-mat-bal"><span class="num">${fmtAmt(id, bal, false)}</span><small>${a.unit}</small></div><div class="dim">${r.toFixed(2)} CR / ${a.unit} · <span class="${Wallet.change24(id) >= 0 ? 'ok' : 'danger'}">${pct(Wallet.change24(id))}</span></div>` });
          const steps = { BASE: [1, 5], CLEAR: [1, 5], FX: [20, 100], CHROME: [1, 5], FUEL: [10, 40] }[id];
          const row = h('div.row.ex-mat-buy');
          for (const n of steps) { const b = h('button.btn.sm', `+${n} ${a.unit} · ${Math.ceil(n * r)} CR`); b.onclick = () => buy(id, n); row.append(b); }
          const more = h('button.icon-btn.sm', { html: icon('more') }); more.onclick = () => { Object.assign(conv, { from: 'CR', to: id, amt: '' }); setTab('convert'); }; row.append(more);
          c.append(row); grid.append(c);
        }
        // refuel card
        const s = Vehicle.s, missing = (1 - s.fuel) * TANK_L, have = Wallet.balance('FUEL'), use = Math.min(missing, have);
        const ref = h('div.card.ex-refuel', { html: `<div class="row">${coin('FUEL', 56)}<div class="grow"><div class="h3">Refuel ${esc(Vehicle.config.name)}</div><div class="dim">Tank ${TANK_L} L · ${Math.round(s.fuel * 100)}% · ${Vehicle.rangeKm} km range</div></div></div><div class="ex-tank"><i style="width:${s.fuel * 100}%"></i><i class="add" style="left:${s.fuel * 100}%;width:${use / TANK_L * 100}%"></i></div><div class="dim">Needs ${missing.toFixed(1)} L · you have ${fmtAmt('FUEL', have)}</div>` });
        const rb = h('button.btn.primary', { html: icon('fuel') + (missing < 0.5 ? 'Tank is full' : use + 1e-6 >= missing ? `Fill up · ${missing.toFixed(1)} L` : use > 0 ? `Add ${use.toFixed(1)} L (partial)` : 'No fuel in inventory') });
        rb.disabled = missing < 0.5 || use <= 0;
        rb.onclick = () => { if (refuel()) setTab('materials'); };
        ref.append(rb); grid.prepend(ref);
        pane.append(grid);
      },

      /* ----------------------------- ledger ---------------------------- */
      ledger() {
        const L = Wallet.log;
        const filt = h('div.row.ex-lhead'); let f = 'all';
        const list = h('div.list.ex-ledger.scroll');
        const ICON = { convert: 'refresh', earn: 'star', spend: 'brush', purchase: 'download', send: 'send', refuel: 'fuel' };
        const render = () => {
          list.innerHTML = '';
          const rows = L.filter((t) => f === 'all' || t.type === f || (f === 'spend' && (t.type === 'refuel'))); 
          if (!rows.length) { list.append(h('div.dim.ex-empty', 'No transactions yet — convert some coins or claim your daily bonus.')); return; }
          for (const t of rows) {
            const it = h('div.list-item.ex-tx', { html: `<span class="ex-tx-ic t-${t.type}">${icon(ICON[t.type] || 'info')}</span><div class="li-text"><div class="li-title">${esc(t.memo || t.type)}</div><div class="li-sub">${timeAgo(t.t)} · ${t.type}${t.fee ? ` · fee ${t.fee.toFixed(2)} CR` : ''}</div></div><div class="ex-tx-amts">${t.items.map((i) => `<b class="num ${i.amt >= 0 ? 'ok' : ''}">${i.amt >= 0 ? '+' : '−'}${fmtAmt(i.id, Math.abs(i.amt))}</b>`).join('')}</div>` });
            list.append(it);
          }
        };
        filt.append(Seg([{ id: 'all', label: 'All' }, { id: 'convert', label: 'Trades' }, { id: 'spend', label: 'Spending' }, { id: 'purchase', label: 'Store' }, { id: 'earn', label: 'Rewards' }], f, (v) => { f = v; render(); }), h('div.grow'), h('span.dim', `${L.length} transactions`));
        pane.append(filt, list); render();
      },
    };

    const buy = (id, n) => {
      const crAmt = n * Wallet.rate(id) * 1.0001;
      if (crAmt > Wallet.balance('CR')) { Sound.error?.(); return toast(`Not enough Credits — convert some PixelCoin first`); }
      Wallet.convert('CR', id, crAmt, `Bought ${ASSETS[id].name}`); Sound.tick(); toast(`+${fmtAmt(id, n)} ${ASSETS[id].name}`);
      setTab('materials');
    };
    const refuel = () => {
      const missing = (1 - Vehicle.s.fuel) * TANK_L, use = +Math.min(missing, Wallet.balance('FUEL')).toFixed(1);
      if (use <= 0) return false;
      Wallet.spend({ FUEL: use }, `Refuelled ${Vehicle.config.name} · ${use} L`, 'refuel');
      Vehicle.s.fuel = clamp(Vehicle.s.fuel + use / TANK_L, 0, 1); Vehicle.emit('state');
      Sound.notify(); toast(`Refuelled ${use} L · ${Math.round(Vehicle.s.fuel * 100)}%`);
      return true;
    };

    // shopping list handed over by another app (e.g. Paint's bill of materials): [{ id, target balance }]
    let queue = [], backTo = null;
    function prefill() {
      const { id, target } = queue[0]; const want = Math.max(0, target - Wallet.balance(id));
      const from = ['CR', 'PXC', 'NTR'].find((x) => x !== id && Wallet.balance(x) >= Wallet.need(x, id, want)) || (id === 'CR' ? 'PXC' : 'CR');
      const amt = Wallet.need(from, id, want) * 1.0005, dp = ASSETS[from].dp;
      Object.assign(conv, { from, to: id, amt: dp ? String(+(Math.ceil(amt * 10 ** dp) / 10 ** dp).toFixed(dp)) : String(Math.ceil(amt)) });
      setTab('convert');
      toast(`Need ${fmtAmt(id, want)} ${ASSETS[id].name}${queue.length > 1 ? ` (+${queue.length - 1} more)` : ''} — pre-filled from ${ASSETS[from].name}`);
    }
    const off1 = Wallet.on('rates', () => { if (!ctx.visible) return; if (tab === 'markets') pane._draw?.(); else if (tab === 'convert') pane._upd?.(); renderSide(); });
    const off2 = Wallet.on('change', () => { if (ctx.visible) renderSide(); });
    ctx.own(off1); ctx.own(off2);
    const kd = (e) => { if (!ctx.visible || tab !== 'convert' || e.target.closest('input')) return; if (pane._keys?.(e)) e.preventDefault(); };
    window.addEventListener('keydown', kd); ctx.own(() => window.removeEventListener('keydown', kd));
    setTab(tab);
    return {
      onIntent(intent) {
        if (!intent) return;
        if (intent.tab) setTab(intent.tab);
        const needs = intent.needs || (intent.to ? { [intent.to]: +intent.want || 0 } : null);
        if (needs) {
          queue = Object.entries(needs).map(([id, want]) => ({ id, target: Wallet.balance(id) + want }));
          backTo = intent.back || null;
          if (queue.length && queue.some((q) => q.target > Wallet.balance(q.id))) prefill();
          else { Object.assign(conv, { from: 'CR', to: Object.keys(needs)[0] || 'PXC', amt: '' }); setTab('convert'); }
        }
      },
      onResume() { renderSide(); if (tab === 'materials') setTab('materials'); },
    };
  },
});
