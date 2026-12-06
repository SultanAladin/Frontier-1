// Wallet service — the in-game economy.
//   • Crypto (PixelCoin, NitroCoin): volatile, traded against Credits with a small network fee.
//   • Credits (CR): the stable store currency — buys apps & games in the Play Store.
//   • Materials (base coat, clear coat, effect pigment, chrome film, race fuel): bought with Credits or
//     crypto, consumed by the Paint shop and the Vehicle (refuelling). Materials are non-refundable.
// Every asset is priced in Credits; conversions go asset → CR → asset.
// C++ port: WalletService with the same API, ledger persisted alongside the profile, rates from the
// game backend instead of the local random walk.
import { Store, Emitter } from '../core/store.js';
import { seeded, uid, clamp } from '../core/util.js';

export const ASSETS = {
  PXC: { id: 'PXC', name: 'PixelCoin', kind: 'crypto', unit: 'PXC', dp: 4, color: '#a78bfa', base: 128, vol: 0.012 },
  NTR: { id: 'NTR', name: 'NitroCoin', kind: 'crypto', unit: 'NTR', dp: 3, color: '#22d3ee', base: 17.5, vol: 0.018 },
  CR: { id: 'CR', name: 'Credits', kind: 'credits', unit: 'CR', dp: 0, color: '#ffb020', base: 1, vol: 0 },
  BASE: { id: 'BASE', name: 'Base coat', kind: 'material', unit: 'L', dp: 1, color: '#ff5a36', base: 38, vol: 0.002, use: 'Paint · colour layers' },
  CLEAR: { id: 'CLEAR', name: 'Clear coat', kind: 'material', unit: 'L', dp: 1, color: '#9fd8ff', base: 26, vol: 0.002, use: 'Paint · protective top coat' },
  FX: { id: 'FX', name: 'Effect pigment', kind: 'material', unit: 'g', dp: 0, color: '#ff4d8d', base: 2.2, vol: 0.003, use: 'Paint · metallic & pearl finishes' },
  CHROME: { id: 'CHROME', name: 'Chrome film', kind: 'material', unit: 'm²', dp: 1, color: '#d6dbe5', base: 95, vol: 0.002, use: 'Paint · chrome wrap' },
  FUEL: { id: 'FUEL', name: 'Race fuel', kind: 'material', unit: 'L', dp: 1, color: '#3dffa8', base: 2.4, vol: 0.004, use: 'Vehicle · refuelling' },
};
export const ASSET_IDS = Object.keys(ASSETS);
export const FEE = 0.008; // crypto network fee
const START = { PXC: 12.5, NTR: 40, CR: 1200, BASE: 6, CLEAR: 3, FX: 80, CHROME: 0, FUEL: 20 };
const HIST = 96, STEP = 15 * 60 * 1000; // 24 h of 15-minute candles

export function fmtAmt(id, v, withUnit = true) {
  const a = ASSETS[id]; const dp = a.kind === 'crypto' && Math.abs(v) >= 100 ? 2 : a.dp;
  const s = (+v).toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp });
  return withUnit ? `${s} ${a.unit}` : s;
}

class WalletImpl extends Emitter {
  constructor() {
    super();
    this.bal = { ...START, ...Store.get('wallet.balances', {}) };
    this.log = Store.get('wallet.log', []);
    this.owned = new Set(Store.get('wallet.owned', []));
    // price history: deterministic 24 h back-fill per day, then a live random walk
    this.hist = {};
    const day = Math.floor(Date.now() / 864e5);
    for (const id of ASSET_IDS) {
      const a = ASSETS[id], r = seeded(day * 31 + id.charCodeAt(0) * 7 + id.length);
      let v = a.base * (0.94 + r() * 0.12); const arr = [];
      for (let i = HIST - 1; i >= 0; i--) { v = this._walk(v, a, r); arr.push({ t: Date.now() - i * STEP, v }); }
      this.hist[id] = arr;
    }
    this._r = Math.random;
    setInterval(() => this.tick(), 4000);
  }
  _walk(v, a, r = Math.random) { if (!a.vol) return a.base; const shock = (r() - 0.5) * 2 * a.vol * a.base; const pull = (a.base - v) * 0.04; return clamp(v + shock + pull, a.base * 0.55, a.base * 1.6); }
  tick() {
    for (const id of ASSET_IDS) { const a = ASSETS[id]; if (!a.vol) continue; const h = this.hist[id]; const last = h[h.length - 1]; const v = this._walk(last.v, a); h.push({ t: Date.now(), v }); if (h.length > HIST + 60) h.shift(); }
    this.emit('rates');
  }
  /** Value of one unit in Credits. */
  rate(id) { const h = this.hist[id]; return h[h.length - 1].v; }
  history(id) { return this.hist[id]; }
  change24(id) { const h = this.hist[id]; const a = h[Math.max(0, h.length - HIST)].v, b = h[h.length - 1].v; return (b - a) / a; }
  balance(id) { return this.bal[id] || 0; }
  get netWorth() { return ASSET_IDS.reduce((s, id) => s + this.balance(id) * this.rate(id), 0); }

  /** How much `to` you receive for `amount` of `from`. */
  quote(from, to, amount) {
    amount = +amount || 0;
    const A = ASSETS[from], B = ASSETS[to];
    if (!A || !B || from === to) return { ok: false, out: 0, fee: 0, reason: 'Pick two different assets' };
    if (A.kind === 'material') return { ok: false, out: 0, fee: 0, reason: `${A.name} can't be sold — materials are non-refundable` };
    const crypto = A.kind === 'crypto' || B.kind === 'crypto';
    const gross = amount * this.rate(from);
    const fee = crypto ? gross * FEE : 0;
    const out = (gross - fee) / this.rate(to);
    const ok = amount > 0 && amount <= this.balance(from) + 1e-9;
    return { ok, out, fee, rate: this.rate(from) / this.rate(to), reason: amount <= 0 ? 'Enter an amount' : ok ? '' : `Not enough ${A.name}` };
  }
  /** Inverse quote: how much `from` is needed to end up with `want` of `to`. */
  need(from, to, want) {
    const A = ASSETS[from], B = ASSETS[to];
    const crypto = A.kind === 'crypto' || B.kind === 'crypto';
    return (want * this.rate(to)) / (this.rate(from) * (crypto ? 1 - FEE : 1));
  }
  convert(from, to, amount, memo) {
    const q = this.quote(from, to, amount); if (!q.ok) return null;
    this.bal[from] = this.balance(from) - amount;
    this.bal[to] = this.balance(to) + q.out;
    return this._tx('convert', [{ id: from, amt: -amount }, { id: to, amt: q.out }], memo || `${ASSETS[from].name} → ${ASSETS[to].name}`, { fee: q.fee });
  }
  credit(id, amt, memo, type = 'earn') { this.bal[id] = this.balance(id) + amt; return this._tx(type, [{ id, amt }], memo); }
  canAfford(costs) { return Object.entries(costs).every(([id, v]) => this.balance(id) + 1e-9 >= v); }
  shortfall(costs) { const o = {}; for (const [id, v] of Object.entries(costs)) { const d = v - this.balance(id); if (d > 1e-9) o[id] = d; } return o; }
  /** Credits needed to buy every missing material in `costs`. */
  shortfallCredits(costs) { return Object.entries(this.shortfall(costs)).reduce((s, [id, v]) => s + (id === 'CR' ? v : v * this.rate(id)), 0); }
  spend(costs, memo, type = 'spend') {
    if (!this.canAfford(costs)) return null;
    for (const [id, v] of Object.entries(costs)) this.bal[id] = this.balance(id) - v;
    return this._tx(type, Object.entries(costs).filter(([, v]) => v > 0).map(([id, v]) => ({ id, amt: -v })), memo);
  }
  /** Buys the missing materials with Credits (one transaction per material). */
  buyShortfall(costs) {
    const miss = this.shortfall(costs); delete miss.CR;
    const cr = Object.entries(miss).reduce((s, [id, v]) => s + v * this.rate(id), 0);
    if (cr > this.balance('CR') + 1e-9) return false;
    for (const [id, v] of Object.entries(miss)) { const crAmt = v * this.rate(id) * 1.0001; this.convert('CR', id, Math.min(crAmt, this.balance('CR')), `Bought ${ASSETS[id].name}`); }
    return true;
  }
  /** Send `amt` of `id` to a player; `fee` (same asset) is the network fee chosen by speed. */
  send(to, id, amt, fee = 0) {
    if (amt <= 0 || amt + fee > this.balance(id) + 1e-9) return null;
    this.bal[id] = Math.max(0, this.balance(id) - amt - fee);
    return this._tx('send', [{ id, amt: -(amt + fee) }], `Sent to ${to}`, fee ? { fee: fee * this.rate(id) } : {});
  }
  // ---- store purchases ----
  owns(itemId) { return this.owned.has(itemId); }
  grant(itemId) { this.owned.add(itemId); Store.set('wallet.owned', [...this.owned]); this.emit('change'); }
  purchase(itemId, price, name) {
    if (this.owns(itemId)) return true;
    if (!this.spend({ CR: price }, `Play Store · ${name}`, 'purchase')) return false;
    this.grant(itemId); return true;
  }
  // ---- daily reward ----
  get dailyAvailable() { return Store.get('wallet.daily') !== new Date().toDateString(); }
  claimDaily() {
    if (!this.dailyAvailable) return null;
    Store.set('wallet.daily', new Date().toDateString());
    const streak = Store.get('wallet.streak', 0) + 1; Store.set('wallet.streak', streak);
    const pxc = +(0.25 + Math.min(streak, 7) * 0.05).toFixed(2);
    this.bal.PXC = this.balance('PXC') + pxc; this.bal.CR = this.balance('CR') + 50;
    return this._tx('earn', [{ id: 'PXC', amt: pxc }, { id: 'CR', amt: 50 }], `Daily bonus · day ${streak}`);
  }
  _tx(type, items, memo, extra = {}) {
    const tx = { id: uid(), t: Date.now(), type, items, memo, ...extra };
    this.log.unshift(tx); this.log = this.log.slice(0, 120);
    Store.set('wallet.balances', this.bal); Store.set('wallet.log', this.log);
    this.emit('change', tx); this.emit('tx', tx);
    return tx;
  }
  reset() { this.bal = { ...START }; this.log = []; this.owned.clear(); Store.del('wallet.balances'); Store.del('wallet.log'); Store.del('wallet.owned'); this.emit('change'); }
}

export const Wallet = new WalletImpl();

/** Paint materials needed to go from paint `a` to paint `b` (Paint shop bill of materials). */
export function paintBill(a, b, strokesChanged) {
  const c = { BASE: 0, CLEAR: 0, FX: 0, CHROME: 0 };
  const z0 = a.zones, z1 = b.zones;
  const area = { body: 4.2, hood: 0.9, roof: 0.8, mirrors: 0.3, rims: 0.8, calipers: 0.15 };
  const items = [];
  let painted = 0;
  for (const [k, l] of Object.entries(area)) if (z0[k] !== z1[k]) { c.BASE += l; painted += l; items.push(k); }
  if (JSON.stringify(a.livery) !== JSON.stringify(b.livery)) { const l = b.livery.pattern === 'none' ? 0.3 : 1.4; c.BASE += l; painted += l; items.push('livery'); }
  if (strokesChanged) { c.BASE += 0.5; painted += 0.5; items.push('artwork'); }
  const finishChanged = a.finish !== b.finish;
  const body = painted > 0 || finishChanged;
  if (body) {
    const cover = finishChanged ? 6.4 : painted;
    if (b.finish === 'chrome') c.CHROME += finishChanged ? 9.5 : painted * 1.6;
    else {
      if (b.finish === 'metallic') c.FX += Math.round(cover * 9);
      if (b.finish === 'pearl') c.FX += Math.round(cover * 14);
      c.CLEAR += +(cover * (b.finish === 'matte' ? 0.25 : b.finish === 'satin' ? 0.35 : 0.45)).toFixed(1);
    }
    if (finishChanged) items.push('finish');
  }
  if (z0.glass !== z1.glass) items.push('tint');
  for (const k in c) { c[k] = +c[k].toFixed(k === 'FX' ? 0 : 1); if (!c[k]) delete c[k]; }
  return { costs: c, items };
}
