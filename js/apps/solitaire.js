// Solitaire Royale — Klondike (draw 1) in the "poker table" style: pure black table, crisp white
// rounded cards (big rank + suit, red #e74c3c / black), striped backs, a row of player seats with
// a dealer badge and yellow chips, dark pill buttons and a combo panel.
// Rivals are simulated players racing the same deal (cosmetic, live scores).
// Contract (Game Center): solitaire(host, api) → { pause, resume, destroy, restart }.
// C++ port: pure rule core (piles, canFound/canTab, move, snapshot/undo) + a sprite renderer;
// everything DOM-specific lives in layout()/render helpers below.
import { h, clamp, rnd } from '../core/util.js';
import { Sound } from '../core/sound.js';
import { personaURL } from '../core/persona.js';

const SUIT_PATH = [
  '<path d="M12 2C9.2 5.9 4 8.8 4 13.2a4 4 0 007 2.7L10 21h4l-1-5.1a4 4 0 007-2.7C20 8.8 14.8 5.9 12 2z"/>',
  '<path d="M12 21s-8.5-5.4-8.5-11.3A4.6 4.6 0 0112 7a4.6 4.6 0 018.5 2.7C20.5 15.6 12 21 12 21z"/>',
  '<path d="M12 2l7.2 10L12 22 4.8 12z"/>',
  '<circle cx="12" cy="7" r="4.2"/><circle cx="6.8" cy="13.6" r="4.2"/><circle cx="17.2" cy="13.6" r="4.2"/><path d="M10.8 12h2.4l1.3 9h-5z"/>',
];
const suitSVG = (s, cls) => `<svg class="${cls}" viewBox="0 0 24 24">${SUIT_PATH[s]}</svg>`;
const RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const isRed = (c) => c.s === 1 || c.s === 2;
const RIVALS = ['Morgan S.', 'Kai R.', 'Rhea', 'Theo V.'];
const fmtT = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export function solitaire(host, api) {
  const root = h('div.sol');
  const seats = h('div.sol-seats');
  const table = h('div.sol-table');
  const bar = h('div.sol-bar');
  root.append(h('div.sol-main', seats, table), bar);
  host.append(root);

  /* ------------------------------ cards & slots ------------------------------ */
  const cards = [];
  for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) {
    const c = { s, r, up: false, id: cards.length };
    c.el = h('div.sol-card' + (isRed(c) ? '.red' : ''), { html: `<div class="sc-face"><b class="sc-r">${RANK[r]}</b>${suitSVG(s, 'sc-s')}${suitSVG(s, 'sc-big')}</div>` });
    c.el._card = c;
    cards.push(c);
  }
  const slot = (cls, html = '') => { const e = h('div.sol-slot' + cls, { html }); table.append(e); return e; };
  const S = {
    stock: slot('.stock', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20 12a8 8 0 11-2.3-5.7M20 4v5h-5"/></svg>'),
    waste: slot('.waste'),
    found: [0, 1, 2, 3].map((i) => slot('.found', suitSVG(i, 'sl-s'))),
    tab: [0, 1, 2, 3, 4, 5, 6].map(() => slot('.tab')),
  };
  cards.forEach((c) => table.append(c.el));

  /* ---------------------------------- state ---------------------------------- */
  let P, score, moves, t, streak, hist, paused = false, won = false, autoT = null, rivals = [], dealer = 0, lastLabel = 'Deal', drag = null;
  const G = {};

  function deal() {
    clearInterval(autoT); autoT = null; won = false; root.classList.remove('won');
    const deck = [...cards];
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    P = { stock: [], waste: [], found: [[], [], [], []], tab: [[], [], [], [], [], [], []] };
    let k = 0;
    for (let i = 0; i < 7; i++) for (let j = 0; j <= i; j++) { const c = deck[k++]; c.up = j === i; P.tab[i].push(c); }
    while (k < 52) { const c = deck[k++]; c.up = false; P.stock.push(c); }
    score = 0; moves = 0; t = 0; streak = 0; hist = []; lastLabel = 'Deal';
    rivals = RIVALS.map((name) => ({ name, score: 0, home: 0, pace: rnd(0.55, 1.25) }));
    dealer = (dealer + 1) % 5;
    cards.forEach((c) => { c.el.classList.remove('flip', 'hint', 'drag'); c.el.style.removeProperty('--d'); });
    // deal animation: everything starts on the stock, then flies out staggered
    layout(); const sx = G.x(0), sy = G.topY;
    cards.forEach((c) => { c.el.style.transition = 'none'; c.el.style.transform = `translate(${sx}px,${sy}px)`; });
    void table.offsetWidth;
    let n = 0;
    P.tab.forEach((col) => col.forEach((c) => { c.el.style.transition = ''; c.el.style.transitionDelay = `${n++ * 22}ms`; }));
    P.stock.forEach((c) => { c.el.style.transition = ''; });
    render();
    setTimeout(() => cards.forEach((c) => (c.el.style.transitionDelay = '')), 900);
    Sound.open();
    hud(); renderSeats(); renderBar();
  }

  /* --------------------------------- geometry -------------------------------- */
  function layout() {
    const W = table.clientWidth || 1600, H = table.clientHeight || 600;
    const cw = Math.max(54, Math.min(((W - 60) / 7) * 0.84, (H - 30) / 2.85 / 1.4, 160));
    const ch = cw * 1.4, step = cw / 0.84, boardW = step * 6 + cw;
    Object.assign(G, { W, H, cw, ch, step, left: (W - boardW) / 2, topY: 6, tabY: 6 + ch + 24, bottom: H - 8 });
    G.x = (i) => G.left + i * step;
    table.style.setProperty('--cw', cw + 'px');
    table.style.setProperty('--ch', ch + 'px');
    const place = (e, x, y) => (e.style.transform = `translate(${x}px,${y}px)`);
    place(S.stock, G.x(0), G.topY); place(S.waste, G.x(1), G.topY);
    S.found.forEach((e, i) => place(e, G.x(3 + i), G.topY));
    S.tab.forEach((e, i) => place(e, G.x(i), G.tabY));
  }
  /** Card positions for the current state. */
  function positions() {
    const pos = new Map();
    P.stock.forEach((c, i) => pos.set(c, [G.x(0), G.topY - Math.floor(i / 8) * 1.5, 10 + i]));
    const wn = P.waste.length;
    P.waste.forEach((c, i) => { const k = Math.max(0, i - (wn - 3)); pos.set(c, [G.x(1) + k * G.cw * 0.3, G.topY, 100 + i]); });
    P.found.forEach((f, fi) => f.forEach((c, i) => pos.set(c, [G.x(3 + fi), G.topY, 200 + i])));
    P.tab.forEach((col, ti) => {
      const dOff = G.ch * 0.1, uOff = G.ch * 0.26;
      let need = 0; col.forEach((c, i) => { if (i < col.length - 1) need += c.up ? uOff : dOff; });
      const avail = G.bottom - G.tabY - G.ch, f = need > avail ? avail / need : 1;
      let y = G.tabY;
      col.forEach((c, i) => { pos.set(c, [G.x(ti), y, 300 + i]); y += (c.up ? uOff : dOff) * f; });
    });
    return pos;
  }
  function render() {
    const pos = positions();
    for (const c of cards) {
      const p = pos.get(c); if (!p) continue;
      if (drag && drag.stack.includes(c)) continue;
      c.el.style.transform = `translate(${p[0]}px,${p[1]}px)`;
      c.el.style.zIndex = p[2];
      const wasUp = !c.el.classList.contains('down');
      c.el.classList.toggle('down', !c.up);
      if (c.up && !wasUp && !c.el.style.transitionDelay) { c.el.classList.remove('flip'); void c.el.offsetWidth; c.el.classList.add('flip'); }
    }
    S.stock.classList.toggle('empty', !P.stock.length);
    renderBar();
  }

  /* ----------------------------------- rules ---------------------------------- */
  const top = (a) => a[a.length - 1];
  const canFound = (c, fi) => { const f = P.found[fi], tp = top(f); return tp ? tp.s === c.s && c.r === tp.r + 1 : c.r === 1; };
  const canTab = (c, ti) => { const tp = top(P.tab[ti]); return tp ? tp.up && isRed(tp) !== isRed(c) && tp.r === c.r + 1 : c.r === 13; };
  function where(c) {
    if (P.stock.includes(c)) return { kind: 'stock', arr: P.stock };
    if (P.waste.includes(c)) return { kind: 'waste', arr: P.waste };
    for (let i = 0; i < 4; i++) if (P.found[i].includes(c)) return { kind: 'found', arr: P.found[i], i };
    for (let i = 0; i < 7; i++) if (P.tab[i].includes(c)) return { kind: 'tab', arr: P.tab[i], i };
  }
  const snap = () => ({ st: P.stock.map((c) => c.id), wa: P.waste.map((c) => c.id), fo: P.found.map((f) => f.map((c) => c.id)), ta: P.tab.map((col) => col.map((c) => [c.id, c.up])), score, moves, streak, lastLabel });
  function undo() {
    if (!hist.length || won) return Sound.error();
    const s = hist.pop(), C = (id) => cards[id];
    P.stock = s.st.map((id) => { const c = C(id); c.up = false; return c; });
    P.waste = s.wa.map((id) => { const c = C(id); c.up = true; return c; });
    P.found = s.fo.map((f) => f.map((id) => { const c = C(id); c.up = true; return c; }));
    P.tab = s.ta.map((col) => col.map(([id, up]) => { const c = C(id); c.up = up; return c; }));
    ({ score, moves, streak } = s); lastLabel = 'Undo';
    Sound.tick(); render(); hud();
  }
  function flash(label, pts) { lastLabel = label; renderCombo(pts); }

  /** Move `stack` (cards) to a pile. dest = {kind:'found'|'tab', i}. */
  function doMove(stack, dest) {
    const from = where(stack[0]);
    hist.push(snap()); if (hist.length > 200) hist.shift();
    from.arr.splice(from.arr.indexOf(stack[0]), stack.length);
    const to = dest.kind === 'found' ? P.found[dest.i] : P.tab[dest.i];
    to.push(...stack);
    moves++;
    let pts = 0, label;
    if (dest.kind === 'found') { streak++; pts = 10 + (streak - 1) * 5; label = streak > 1 ? `Streak ×${streak}` : stack[0].r === 1 ? 'Ace up' : 'Home'; Sound.success(); }
    else {
      streak = 0;
      if (from.kind === 'waste') { pts = 5; label = 'Play'; }
      else if (from.kind === 'found') { pts = -15; label = 'Take back'; }
      else label = stack.length >= 3 ? `Run ×${stack.length}` : 'Move';
      if (stack[0].r === 13 && to.length === stack.length) label = 'King\u2019s row';
      Sound.tap();
    }
    if (from.kind === 'tab') { const tp = top(from.arr); if (tp && !tp.up) { tp.up = true; pts += 5; if (dest.kind !== 'found') label = 'Reveal'; } }
    score = Math.max(0, score + pts);
    flash(label, pts);
    render(); hud();
    if (P.found.every((f) => f.length === 13)) win();
  }
  function draw() {
    if (won) return;
    hist.push(snap());
    if (P.stock.length) { const c = P.stock.pop(); c.up = true; P.waste.push(c); Sound.tick(); flash('Draw', 0); }
    else if (P.waste.length) { P.stock = P.waste.reverse().map((c) => ((c.up = false), c)); P.waste = []; score = Math.max(0, score - 20); Sound.tap(); flash('Recycle', -20); }
    else { hist.pop(); return Sound.error(); }
    streak = 0; moves++; render(); hud();
  }
  /** Best automatic destination for a card (tap to move). */
  function autoDest(c) {
    const w = where(c); if (!w || !c.up || w.kind === 'stock') return null;
    const isTop = top(w.arr) === c;
    if (isTop && w.kind !== 'found') for (let i = 0; i < 4; i++) if (canFound(c, i)) return { kind: 'found', i };
    const idx = w.arr.indexOf(c);
    if (w.kind !== 'tab' && !isTop) return null;
    const order = [0, 1, 2, 3, 4, 5, 6].filter((i) => !(w.kind === 'tab' && w.i === i)).sort((a, b) => (P.tab[b].length ? 1 : 0) - (P.tab[a].length ? 1 : 0));
    for (const i of order) {
      if (!canTab(c, i)) continue;
      if (!P.tab[i].length && w.kind === 'tab' && idx === 0) continue; // king already at the bottom
      return { kind: 'tab', i };
    }
    return null;
  }
  function tapCard(c) {
    const d = autoDest(c);
    if (!d) { c.el.classList.remove('shake'); void c.el.offsetWidth; c.el.classList.add('shake'); Sound.error(); return; }
    const w = where(c);
    doMove(w.kind === 'tab' ? w.arr.slice(w.arr.indexOf(c)) : [c], d);
  }
  function findHint() {
    // 1) anything to a foundation, 2) tableau runs that reveal a card / waste plays, 3) draw
    for (const col of P.tab) { const c = top(col); if (c && autoDest(c)?.kind === 'found') return c; }
    const wc = top(P.waste); if (wc && autoDest(wc)) return wc;
    for (const col of P.tab) {
      const i = col.findIndex((c) => c.up); if (i < 0) continue;
      const c = col[i], d = autoDest(c);
      if (d && d.kind === 'tab' && (i > 0 || P.tab[d.i].length)) return c;
    }
    return null;
  }
  function hint() {
    const c = findHint();
    if (!c) { S.stock.classList.add('hint'); setTimeout(() => S.stock.classList.remove('hint'), 1100); flash(P.stock.length || P.waste.length ? 'Try drawing' : 'No moves', 0); return; }
    const w = where(c), stack = w.kind === 'tab' ? w.arr.slice(w.arr.indexOf(c)) : [c];
    stack.forEach((x) => x.el.classList.add('hint')); setTimeout(() => stack.forEach((x) => x.el.classList.remove('hint')), 2200);
    Sound.tick();
  }
  const canAuto = () => !won && !P.stock.length && !P.waste.length && P.tab.every((col) => col.every((c) => c.up));
  function autoFinish() {
    if (!canAuto() || autoT) return;
    autoT = setInterval(() => {
      if (paused) return;
      let best = null;
      P.tab.forEach((col) => { const c = top(col); if (c && (!best || c.r < best.r) && [0, 1, 2, 3].some((i) => canFound(c, i))) best = c; });
      if (!best) { clearInterval(autoT); autoT = null; return; }
      doMove([best], { kind: 'found', i: [0, 1, 2, 3].find((i) => canFound(best, i)) });
    }, 120);
  }
  function win() {
    won = true; clearInterval(autoT); autoT = null;
    const bonus = Math.max(0, Math.round((900 - t) * 2));
    score += bonus; flash(bonus ? `Time +${bonus}` : 'Cleared', bonus); hud();
    setTimeout(() => {
      cards.forEach((c, i) => { c.el.style.setProperty('--d', `${(51 - i) * 28}ms`); c.el.style.setProperty('--fx', `${rnd(-900, 900)}px`); c.el.style.setProperty('--fy', `${rnd(400, 900)}px`); c.el.style.setProperty('--fr', `${rnd(-200, 200)}deg`); });
      root.classList.add('won');
    }, 500);
    setTimeout(() => api.gameOver({ score, label: 'pts' }), 2400);
  }

  /* --------------------------------- pointer --------------------------------- */
  const pt = (e) => { const r = table.getBoundingClientRect(), k = r.width / (table.clientWidth || r.width); return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; };
  table.addEventListener('pointerdown', (e) => {
    if (won || paused || autoT) return;
    const ce = e.target.closest('.sol-card'), c = ce?._card;
    if ((!c && e.target.closest('.sol-slot.stock')) || (c && where(c).kind === 'stock')) { draw(); return; }
    if (!c || !c.up) return;
    const w = where(c);
    if (w.kind !== 'tab' && top(w.arr) !== c) return;
    const stack = w.kind === 'tab' ? w.arr.slice(w.arr.indexOf(c)) : [c];
    const pos = positions(), p0 = pt(e);
    drag = { stack, p0, moved: false, base: stack.map((x) => pos.get(x)) };
    try { table.setPointerCapture(e.pointerId); } catch {}
  });
  table.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const p = pt(e), dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
    if (!drag.moved && Math.hypot(dx, dy) < 7) return;
    if (!drag.moved) { drag.moved = true; drag.stack.forEach((x) => x.el.classList.add('drag')); }
    drag.stack.forEach((x, i) => { const b = drag.base[i]; x.el.style.transform = `translate(${b[0] + dx}px,${b[1] + dy}px)`; x.el.style.zIndex = 1000 + i; });
    drag.dx = dx; drag.dy = dy;
  });
  const endDrag = (e) => {
    if (!drag) return;
    const d = drag; drag = null;
    d.stack.forEach((x) => x.el.classList.remove('drag'));
    if (!d.moved) { tapCard(d.stack[0]); return; }
    const cx = d.base[0][0] + d.dx + G.cw / 2, cy = d.base[0][1] + d.dy + G.ch / 2, c = d.stack[0];
    let dest = null;
    if (d.stack.length === 1 && cy < G.tabY - 8) {
      let bd = 1e9; for (let i = 0; i < 4; i++) { const dist = Math.abs(cx - (G.x(3 + i) + G.cw / 2)); if (dist < G.step * 0.75 && dist < bd && canFound(c, i)) { bd = dist; dest = { kind: 'found', i }; } }
    }
    if (!dest) {
      let bd = 1e9; const w = where(c);
      for (let i = 0; i < 7; i++) { if (w.kind === 'tab' && w.i === i) continue; const dist = Math.abs(cx - (G.x(i) + G.cw / 2)); if (dist < G.step * 0.8 && dist < bd && canTab(c, i)) { bd = dist; dest = { kind: 'tab', i }; } }
    }
    if (dest) doMove(d.stack, dest); else { render(); if (Math.hypot(d.dx, d.dy) > 30) Sound.error(); }
  };
  table.addEventListener('pointerup', endDrag);
  table.addEventListener('pointercancel', endDrag);

  /* ------------------------------- seats / bar ------------------------------- */
  function renderSeats() {
    const you = { name: 'You', score, home: P.found.reduce((a, f) => a + f.length, 0), you: true };
    const list = [rivals[0], rivals[1], you, rivals[2], rivals[3]];
    const lead = Math.max(...list.map((p) => p.score));
    seats.innerHTML = '';
    list.forEach((p, i) => {
      const s = h('div.sol-seat' + (p.you ? '.you' : '') + (p.score === lead && lead > 0 ? '.lead' : ''));
      s.innerHTML = `<div class="sol-av"><img src="${personaURL(p.you ? 'Pilot' : p.name)}" alt="">${i === dealer ? '<i class="sol-d">D</i>' : ''}</div><small>${p.name}</small><b class="num">${p.score.toLocaleString()}</b><span class="sol-chip num">${p.home}</span>`;
      seats.append(s);
    });
  }
  const btn = (label, fn, cls = '') => { const b = h('button.sol-btn' + cls, { html: label }); b.onclick = (e) => { e.stopPropagation(); fn(); }; return b; };
  const bDraw = btn('', draw), bUndo = btn('Undo', undo), bHint = btn('Hint', hint), bAuto = btn('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>', autoFinish, '.round');
  bAuto.title = 'Auto-finish';
  const combo = h('div.sol-combo');
  const clock = h('div.sol-clock num');
  bar.append(bDraw, bUndo, bHint, bAuto, clock, combo);
  function renderBar() {
    if (!P) return;
    bDraw.innerHTML = P.stock.length ? `Draw <span>${P.stock.length}</span>` : P.waste.length ? 'Recycle <span>−20</span>' : 'Draw';
    bDraw.disabled = !P.stock.length && !P.waste.length;
    bUndo.disabled = !hist.length || won;
    const a = canAuto(); bAuto.disabled = !a; bAuto.classList.toggle('hot', a);
  }
  function renderCombo(pts = 0) {
    combo.innerHTML = `<b class="sol-cl">${lastLabel}</b><img src="${personaURL('Pilot')}" alt=""><span class="num">${score.toLocaleString()}</span>${pts ? `<em class="${pts > 0 ? 'up' : 'dn'}">${pts > 0 ? '+' : ''}${pts}</em>` : ''}`;
    combo.classList.remove('pop'); void combo.offsetWidth; combo.classList.add('pop');
  }
  function hud() {
    api.setScore(score);
    api.setInfo(`Moves ${moves} · ${fmtT(t)}`);
    clock.textContent = fmtT(t);
    renderSeats(); renderBar();
  }

  /* ------------------------------ timers & keys ------------------------------ */
  let acc = 0;
  const tick = setInterval(() => {
    if (paused || won || !api.visible()) return;
    t += 0.5; acc++;
    if (acc % 2 === 0) {
      rivals.forEach((r) => { if (r.home < 52 && Math.random() < 0.32 * r.pace) { const home = Math.random() < 0.45; r.score += home ? 10 : 5; if (home) r.home++; } });
      hud();
    } else clock.textContent = fmtT(t);
  }, 500);
  const onKey = (e) => {
    if (!api.visible()) return;
    const k = e.key?.toLowerCase();
    if (k === 'z' && (e.ctrlKey || e.metaKey)) { undo(); e.preventDefault(); }
    else if (k === 'd' || k === ' ') draw(); else if (k === 'u') undo(); else if (k === 'h') hint(); else if (k === 'a') autoFinish();
  };
  window.addEventListener('keydown', onKey);
  const ro = new ResizeObserver(() => { layout(); if (P) render(); });
  ro.observe(table);

  layout(); deal(); renderCombo();
  return {
    pause() { paused = true; },
    resume() { paused = false; },
    restart() { deal(); renderCombo(); },
    destroy() { clearInterval(tick); clearInterval(autoT); window.removeEventListener('keydown', onKey); ro.disconnect(); root.remove(); },
    // exposed for tests / C++ parity checks
    _state: () => ({ P, score, moves, canAuto: canAuto() }),
  };
}
