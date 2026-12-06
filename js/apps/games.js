// Game Center titles. Each game: create(host, api) -> { pause(), resume(), destroy(), restart() }.
// api: { setScore(n), setInfo(html), gameOver({score, label, lowerIsBetter}), visible() }
import { h, fitCanvas, Loop, clamp, rnd, rndi, onDrag, localPoint, $ } from '../core/util.js';
import { Sound } from '../core/sound.js';

const keys = new Set();
window.addEventListener('keydown', (e) => { if (!e.target.matches?.('input,textarea')) keys.add(e.key.toLowerCase()); });
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

/* ================================ LANE RUSH ================================ */
export function laneRush(host, api) {
  const cv = h('canvas.game-canvas'); host.append(cv);
  const LANES = 4;
  let S, paused = false, dead = false;
  const reset = () => { S = { t: 0, speed: 420, dist: 0, score: 0, lane: 1.5, x: 1.5, cars: [], cells: [], spawn: 0, boost: 0.4, boosting: 0, combo: 1, near: [], parts: [], shake: 0 }; dead = false; api.setScore(0); };
  reset();
  const input = { left: false, right: false };
  const tryBoost = () => { if (S.boost >= 0.33 && !S.boosting) { S.boosting = 2.2; S.boost -= 0.33; Sound.blip('media', 300, 0.4, 'sawtooth', 0.12, 900); } };
  cv.addEventListener('pointerdown', (e) => { if (dead) return; const p = localPoint(e, cv); if (p.y < cv.offsetHeight * 0.25) return tryBoost(); if (p.x < cv.offsetWidth / 2) S.lane = Math.max(0, Math.round(S.lane) - 1); else S.lane = Math.min(LANES - 1, Math.round(S.lane) + 1); Sound.tick(); });
  let lastKey = {};
  const step = (dt) => {
    if (paused || !api.visible()) return;
    const { w: W, h: H, ratio } = fitCanvas(cv, 1.5);
    const g = cv.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0);
    const roadW = Math.min(W * 0.62, 760), x0 = (W - roadW) / 2, lw = roadW / LANES;
    if (!dead) {
      // input (edge-triggered)
      const L = keys.has('arrowleft') || keys.has('a'), R = keys.has('arrowright') || keys.has('d'), B = keys.has(' ');
      if (L && !lastKey.L) { S.lane = Math.max(0, Math.round(S.lane) - 1); Sound.tick(); }
      if (R && !lastKey.R) { S.lane = Math.min(LANES - 1, Math.round(S.lane) + 1); Sound.tick(); }
      if (B && !lastKey.B) tryBoost();
      lastKey = { L, R, B };
      S.t += dt; S.speed = Math.min(1400, 420 + S.t * 14) * (S.boosting ? 1.6 : 1);
      S.boosting = Math.max(0, S.boosting - dt);
      S.x += (S.lane - S.x) * Math.min(1, dt * 14);
      S.dist += S.speed * dt; S.score += S.speed * dt * 0.05 * S.combo; api.setScore(Math.floor(S.score));
      S.spawn -= dt;
      if (S.spawn <= 0) {
        S.spawn = Math.max(0.28, 1.1 - S.t * 0.012) * rnd(0.7, 1.2);
        const lane = rndi(0, LANES - 1);
        if (Math.random() < 0.16) S.cells.push({ lane, y: -60 });
        else S.cars.push({ lane, y: -120, v: rnd(0.25, 0.55), hue: [0, 200, 45, 280, 140][rndi(0, 4)], passed: false, wob: rnd(0, 6) });
      }
      const py = H - 150;
      for (const c of S.cars) {
        c.y += (S.speed * (1 - c.v)) * dt;
        const dx = Math.abs(c.lane - S.x);
        if (Math.abs(c.y - py) < 92 && dx < 0.62) {
          if (S.boosting) { c.dead = true; S.score += 250; burst(x0 + (c.lane + 0.5) * lw, c.y, `hsl(${c.hue},90%,60%)`); Sound.blip('media', 180, 0.2, 'square', 0.12, -100); S.shake = 0.3; }
          else { crash(x0 + (S.x + 0.5) * lw, py); break; }
        }
        if (!c.passed && c.y > py + 60) { c.passed = true; if (dx < 1.15) { S.combo = Math.min(8, S.combo + 1); S.score += 100 * S.combo; S.near.push({ x: x0 + (S.x + 0.5) * lw, y: py - 60, t: 1, txt: `NEAR MISS x${S.combo}` }); Sound.blip('media', 1200, 0.08, 'sine', 0.1); } }
      }
      for (const c of S.cells) { c.y += S.speed * dt; if (Math.abs(c.y - py) < 60 && Math.abs(c.lane - S.x) < 0.6) { c.dead = true; S.boost = Math.min(1, S.boost + 0.2); S.score += 150; Sound.blip('media', 880, 0.12, 'sine', 0.15, 600); } }
      S.cars = S.cars.filter((c) => c.y < H + 140 && !c.dead); S.cells = S.cells.filter((c) => c.y < H + 80 && !c.dead);
      S.combo = Math.max(1, S.combo - dt * 0.15);
    }
    // ---- draw ----
    const sh = S.shake > 0 ? (S.shake -= dt, rnd(-6, 6) * S.shake * 3) : 0;
    g.fillStyle = '#05060a'; g.fillRect(0, 0, W, H);
    g.save(); g.translate(sh, 0);
    // side grid
    g.strokeStyle = 'rgba(46,230,214,.12)'; g.lineWidth = 1;
    const off = (S.dist * 0.5) % 60;
    for (let y = -60 + off; y < H; y += 60) { g.beginPath(); g.moveTo(0, y); g.lineTo(x0 - 20, y); g.moveTo(x0 + roadW + 20, y); g.lineTo(W, y); g.stroke(); }
    // road
    g.fillStyle = '#0c0d12'; g.fillRect(x0, 0, roadW, H);
    const edge = S.boosting ? '#2ee6d6' : '#ff6a1a';
    g.shadowColor = edge; g.shadowBlur = 18; g.fillStyle = edge; g.fillRect(x0 - 6, 0, 6, H); g.fillRect(x0 + roadW, 0, 6, H); g.shadowBlur = 0;
    g.fillStyle = 'rgba(255,255,255,.35)';
    const doff = S.dist % 90;
    for (let l = 1; l < LANES; l++) for (let y = -90 + doff; y < H; y += 90) g.fillRect(x0 + l * lw - 2, y, 4, 44);
    // speed lines when boosting
    if (S.boosting) { g.strokeStyle = 'rgba(46,230,214,.35)'; for (let i = 0; i < 20; i++) { const x = x0 + Math.random() * roadW, y = Math.random() * H; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 80); g.stroke(); } }
    // cells
    for (const c of S.cells) { const cx = x0 + (c.lane + 0.5) * lw; g.save(); g.translate(cx, c.y); g.rotate(S.t * 3); g.shadowColor = '#2ee6d6'; g.shadowBlur = 20; g.strokeStyle = '#2ee6d6'; g.lineWidth = 4; g.strokeRect(-16, -16, 32, 32); g.fillStyle = '#2ee6d6'; g.fillRect(-6, -6, 12, 12); g.restore(); }
    // traffic
    const carShape = (cx, cy, col, glow, player) => {
      g.save(); g.translate(cx, cy);
      g.shadowColor = col; g.shadowBlur = glow;
      g.fillStyle = '#0b0c10'; g.strokeStyle = col; g.lineWidth = 3;
      g.beginPath(); g.roundRect(-34, -64, 68, 128, 22); g.fill(); g.stroke();
      g.shadowBlur = 0;
      g.fillStyle = col; g.globalAlpha = 0.25; g.beginPath(); g.roundRect(-26, -30, 52, 44, 10); g.fill(); g.globalAlpha = 1;
      g.fillStyle = player ? '#fff' : col; g.fillRect(-28, player ? -62 : 56, 14, 5); g.fillRect(14, player ? -62 : 56, 14, 5);
      if (player) { g.fillStyle = '#ff2d46'; g.fillRect(-28, 58, 14, 4); g.fillRect(14, 58, 14, 4); }
      g.restore();
    };
    for (const c of S.cars) carShape(x0 + (c.lane + 0.5) * lw + Math.sin(S.t * 2 + c.wob) * 3, c.y, `hsl(${c.hue},90%,60%)`, 14);
    if (!dead || Math.floor(S.t * 8) % 2) carShape(x0 + (S.x + 0.5) * lw, H - 150, S.boosting ? '#2ee6d6' : '#ff6a1a', 30, true);
    // particles & texts
    for (const p of S.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.t -= dt; g.fillStyle = p.c; g.globalAlpha = Math.max(0, p.t); g.fillRect(p.x, p.y, 5, 5); } g.globalAlpha = 1;
    S.parts = S.parts.filter((p) => p.t > 0);
    g.font = '700 26px Rajdhani'; g.textAlign = 'center';
    for (const n of S.near) { n.t -= dt; n.y -= 60 * dt; g.fillStyle = `rgba(46,230,214,${n.t})`; g.fillText(n.txt, n.x, n.y); } S.near = S.near.filter((n) => n.t > 0);
    g.restore();
    // HUD: boost meter + speed
    g.textAlign = 'left'; g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '600 18px Rajdhani'; g.fillText('BOOST', 40, H - 120);
    for (let i = 0; i < 3; i++) { const f = clamp(S.boost * 3 - i, 0, 1); g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(40 + i * 64, H - 108, 58, 14); g.fillStyle = '#2ee6d6'; g.fillRect(40 + i * 64, H - 108, 58 * f, 14); }
    g.fillStyle = '#fff'; g.font = '600 64px Rajdhani'; g.fillText(Math.round(S.speed * 0.36), 40, H - 30); g.font = '600 20px Rajdhani'; g.fillStyle = 'rgba(255,255,255,.5)'; g.fillText('KM/H', 40 + g.measureText(String(Math.round(S.speed * 0.36))).width * 3.3, H - 34);
    g.textAlign = 'right'; g.fillStyle = '#2ee6d6'; g.font = '700 30px Rajdhani'; g.fillText(`x${S.combo.toFixed(1)}`, W - 40, H - 40);
  };
  function burst(x, y, c) { for (let i = 0; i < 26; i++) S.parts.push({ x, y, vx: rnd(-300, 300), vy: rnd(-300, 300), t: rnd(0.4, 1), c }); }
  function crash(x, y) { dead = true; burst(x, y, '#ff6a1a'); burst(x, y, '#fff'); S.shake = 0.6; Sound.blip('media', 120, 0.5, 'sawtooth', 0.2, -80); setTimeout(() => api.gameOver({ score: Math.floor(S.score), label: 'points' }), 900); }
  const rm = Loop.add(step);
  return { pause: () => (paused = true), resume: () => (paused = false), destroy: () => Loop.remove(rm), restart: () => { reset(); paused = false; } };
}

/* ================================ LIGHTS OUT =============================== */
export function lightsOut(host, api) {
  const wrap = h('div.lo-wrap');
  const gantry = h('div.lo-gantry');
  const pods = Array.from({ length: 5 }, () => { const p = h('div.lo-pod', h('i'), h('i')); gantry.append(p); return p; });
  const big = h('div.lo-big', 'Tap to start');
  const sub = h('div.lo-sub.dim', 'Wait for the lights to go out, then tap / press Space as fast as you can.');
  const hist = h('div.lo-hist');
  wrap.append(gantry, big, sub, hist);
  host.append(wrap);
  let phase = 'idle', timers = [], outAt = 0, tries = [];
  const clear = () => { timers.forEach(clearTimeout); timers = []; };
  const setLights = (n) => pods.forEach((p, i) => p.classList.toggle('on', i < n));
  const renderHist = () => { hist.innerHTML = tries.slice(-6).map((t) => `<span class="${t < 0 ? 'bad' : ''}">${t < 0 ? 'JUMP' : t + ' ms'}</span>`).join(''); const ok = tries.filter((t) => t > 0); if (ok.length) hist.innerHTML += `<b>avg ${Math.round(ok.reduce((a, b) => a + b, 0) / ok.length)} ms</b>`; };
  const start = () => {
    clear(); phase = 'lights'; setLights(0); big.textContent = 'Get ready…'; big.className = 'lo-big';
    for (let i = 1; i <= 5; i++) timers.push(setTimeout(() => { setLights(i); Sound.blip('media', 440, 0.12, 'square', 0.08); }, i * 900));
    timers.push(setTimeout(() => { setLights(0); outAt = performance.now(); phase = 'go'; big.textContent = 'GO!'; }, 5 * 900 + rnd(400, 2800)));
  };
  const press = () => {
    if (phase === 'idle' || phase === 'result') return start();
    if (phase === 'lights') { clear(); phase = 'result'; setLights(0); big.textContent = 'JUMP START'; big.className = 'lo-big bad'; Sound.error(); tries.push(-1); renderHist(); api.setInfo('Penalty: +5s'); return; }
    if (phase === 'go') {
      const ms = Math.round(performance.now() - outAt); phase = 'result'; tries.push(ms);
      big.innerHTML = `${ms}<small> ms</small>`; big.className = 'lo-big ' + (ms < 220 ? 'great' : ms < 320 ? 'good' : '');
      sub.textContent = ms < 180 ? 'Superhuman! ' : ms < 220 ? 'Pro reflexes.' : ms < 300 ? 'Solid launch.' : 'Bit sleepy… try again.';
      Sound.success(); renderHist(); api.setScore(ms + ' ms');
      api.gameOver({ score: ms, label: 'ms', lowerIsBetter: true, soft: true });
    }
  };
  wrap.addEventListener('pointerdown', press);
  const kd = (e) => { if (e.key === ' ' && api.visible()) { e.preventDefault(); press(); } };
  window.addEventListener('keydown', kd);
  return { pause: clear, resume: () => {}, destroy: () => { clear(); window.removeEventListener('keydown', kd); }, restart: () => { clear(); phase = 'idle'; setLights(0); big.textContent = 'Tap to start'; big.className = 'lo-big'; } };
}

/* ================================ FUSION 2048 ============================== */
export function fusion(host, api) {
  const wrap = h('div.fu-wrap');
  const board = h('div.fu-board');
  for (let i = 0; i < 16; i++) board.append(h('div.fu-cell'));
  wrap.append(board);
  host.append(wrap);
  let tiles, score, id = 0, over = false;
  const CELL = 150, GAP = 16;
  const pos = (r, c) => `translate(${GAP + c * (CELL + GAP)}px, ${GAP + r * (CELL + GAP)}px)`;
  const reset = () => { $$all('.fu-tile').forEach((t) => t.remove()); tiles = []; score = 0; over = false; add(); add(); api.setScore(0); render(); };
  function $$all(s) { return [...board.querySelectorAll(s)]; }
  function add() { const free = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (!tiles.find((t) => t.r === r && t.c === c)) free.push([r, c]); if (!free.length) return; const [r, c] = free[rndi(0, free.length - 1)]; tiles.push({ id: ++id, r, c, v: Math.random() < 0.9 ? 2 : 4, isNew: true }); }
  function render() {
    for (const t of tiles) {
      let e = board.querySelector(`[data-id="${t.id}"]`);
      if (!e) { e = h('div.fu-tile' + (t.isNew ? '.new' : '')); e.dataset.id = t.id; board.append(e); }
      e.style.transform = pos(t.r, t.c); e.textContent = t.v; e.dataset.v = Math.min(t.v, 4096);
      if (t.merged) { e.classList.remove('merged'); void e.offsetWidth; e.classList.add('merged'); }
      t.isNew = t.merged = false;
    }
    for (const e of $$all('.fu-tile')) if (!tiles.find((t) => String(t.id) === e.dataset.id)) { if (e._gone) continue; e._gone = true; e.style.zIndex = 0; setTimeout(() => e.remove(), 140); }
  }
  function move(dir) {
    if (over) return;
    const vec = { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] }[dir];
    const order = [0, 1, 2, 3]; const rows = vec[0] === 1 ? [...order].reverse() : order, cols = vec[1] === 1 ? [...order].reverse() : order;
    let moved = false; const mergedInto = new Set();
    for (const r of rows) for (const c of cols) {
      const t = tiles.find((x) => x.r === r && x.c === c && !x.dying); if (!t) continue;
      let nr = r, nc = c;
      while (true) {
        const rr = nr + vec[0], cc = nc + vec[1]; if (rr < 0 || rr > 3 || cc < 0 || cc > 3) break;
        const o = tiles.find((x) => x.r === rr && x.c === cc && !x.dying);
        if (!o) { nr = rr; nc = cc; continue; }
        if (o.v === t.v && !mergedInto.has(o.id)) { nr = rr; nc = cc; t.dying = o; }
        break;
      }
      if (nr !== r || nc !== c) { moved = true; t.r = nr; t.c = nc; }
      if (t.dying) { const o = t.dying; o.v *= 2; o.merged = true; mergedInto.add(o.id); score += o.v; const e = board.querySelector(`[data-id="${t.id}"]`); if (e) e.style.transform = pos(nr, nc); tiles = tiles.filter((x) => x !== t); }
    }
    if (!moved) return;
    Sound.blip('media', 520 + Math.random() * 80, 0.05, 'sine', 0.08);
    api.setScore(score);
    setTimeout(() => { add(); render(); if (!canMove()) { over = true; api.gameOver({ score, label: 'points' }); } if (tiles.some((t) => t.v === 2048) && !wrap._won) { wrap._won = true; api.setInfo('Reactor core reached! Keep going.'); Sound.success(); } }, 110);
    render();
  }
  function canMove() { if (tiles.length < 16) return true; for (const t of tiles) for (const [dr, dc] of [[0, 1], [1, 0]]) { const o = tiles.find((x) => x.r === t.r + dr && x.c === t.c + dc); if (o && o.v === t.v) return true; } return false; }
  const kd = (e) => { if (!api.visible()) return; const m = { arrowleft: 'left', arrowright: 'right', arrowup: 'up', arrowdown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' }[e.key.toLowerCase()]; if (m) { e.preventDefault(); move(m); } };
  window.addEventListener('keydown', kd);
  onDrag(wrap, { end: (p, d) => { if (Math.max(Math.abs(d.dx), Math.abs(d.dy)) < 40) return; move(Math.abs(d.dx) > Math.abs(d.dy) ? (d.dx > 0 ? 'right' : 'left') : d.dy > 0 ? 'down' : 'up'); } });
  reset();
  return { pause() {}, resume() {}, destroy: () => window.removeEventListener('keydown', kd), restart: reset };
}

/* =============================== BARRIER BREAK ============================= */
export function breaker(host, api) {
  const cv = h('canvas.game-canvas'); host.append(cv);
  const W = 1200, H = 760; // logical playfield
  let S, paused = false;
  const COLORS = ['#ff3b4e', '#ff6a1a', '#ffb020', '#3dffa8', '#22d3ee', '#8b5cf6'];
  const level = (n) => { const bricks = []; const rows = Math.min(8, 4 + n); for (let r = 0; r < rows; r++) for (let c = 0; c < 12; c++) { if ((n % 3 === 1 && (r + c) % 2 === 0) || (n % 3 === 2 && Math.abs(c - 5.5) < r * 0.5 - 1)) continue; bricks.push({ x: 60 + c * 90, y: 80 + r * 38, w: 84, h: 30, hp: r < n - 1 ? 2 : 1, c: COLORS[r % COLORS.length] }); } return bricks; };
  const reset = (keepScore) => { const lv = keepScore ? S.lv + 1 : 1; S = { lv, score: keepScore ? S.score : 0, lives: keepScore ? S.lives : 3, px: W / 2, pw: 160, balls: [{ x: W / 2, y: H - 70, vx: 0, vy: 0, stuck: true }], bricks: level(lv), pups: [], wide: 0, parts: [] }; api.setScore(S.score); api.setInfo(`Stage ${lv} · ${'♥'.repeat(S.lives)}`); };
  reset();
  const launch = () => S.balls.forEach((b) => { if (b.stuck) { b.stuck = false; b.vx = rnd(-200, 200); b.vy = -520 - S.lv * 20; } });
  const toField = (p) => { const sc = Math.min(cv.offsetWidth / W, cv.offsetHeight / H); return { x: (p.x - (cv.offsetWidth - W * sc) / 2) / sc, y: (p.y - (cv.offsetHeight - H * sc) / 2) / sc }; };
  cv.addEventListener('pointermove', (e) => { S.px = clamp(toField(localPoint(e, cv)).x, S.pw / 2, W - S.pw / 2); });
  cv.addEventListener('pointerdown', (e) => { S.px = clamp(toField(localPoint(e, cv)).x, S.pw / 2, W - S.pw / 2); launch(); });
  const step = (dt) => {
    if (paused || !api.visible()) return;
    const { w: CW, h: CH, ratio } = fitCanvas(cv, 1.5);
    const g = cv.getContext('2d');
    const sc = Math.min(CW / W, CH / H);
    if (keys.has('arrowleft') || keys.has('a')) S.px -= 900 * dt;
    if (keys.has('arrowright') || keys.has('d')) S.px += 900 * dt;
    if (keys.has(' ')) launch();
    S.pw = S.wide > 0 ? 260 : 160; S.wide -= dt;
    S.px = clamp(S.px, S.pw / 2, W - S.pw / 2);
    for (const b of S.balls) {
      if (b.stuck) { b.x = S.px; b.y = H - 62; continue; }
      const steps = 3;
      for (let k = 0; k < steps; k++) {
        b.x += b.vx * dt / steps; b.y += b.vy * dt / steps;
        if (b.x < 10) { b.x = 10; b.vx *= -1; } if (b.x > W - 10) { b.x = W - 10; b.vx *= -1; } if (b.y < 10) { b.y = 10; b.vy *= -1; }
        if (b.vy > 0 && b.y > H - 58 && b.y < H - 36 && Math.abs(b.x - S.px) < S.pw / 2 + 10) { const o = (b.x - S.px) / (S.pw / 2); const sp = Math.hypot(b.vx, b.vy) * 1.01; b.vx = o * sp * 0.75; b.vy = -Math.sqrt(Math.max(1, sp * sp - b.vx * b.vx)); Sound.blip('media', 330, 0.05, 'square', 0.06); }
        for (const br of S.bricks) {
          if (br.dead || b.x < br.x - 10 || b.x > br.x + br.w + 10 || b.y < br.y - 10 || b.y > br.y + br.h + 10) continue;
          const ox = Math.min(b.x - br.x + 10, br.x + br.w + 10 - b.x), oy = Math.min(b.y - br.y + 10, br.y + br.h + 10 - b.y);
          if (ox < oy) b.vx *= -1; else b.vy *= -1;
          if (--br.hp <= 0) { br.dead = true; S.score += 50 * S.lv; for (let i = 0; i < 10; i++) S.parts.push({ x: br.x + br.w / 2, y: br.y + br.h / 2, vx: rnd(-200, 200), vy: rnd(-200, 200), t: 0.7, c: br.c }); if (Math.random() < 0.12) S.pups.push({ x: br.x + br.w / 2, y: br.y, k: Math.random() < 0.5 ? 'W' : 'M' }); }
          Sound.blip('media', 600 + Math.random() * 300, 0.04, 'triangle', 0.08); api.setScore(S.score);
          break;
        }
      }
    }
    S.balls = S.balls.filter((b) => b.y < H + 20);
    if (!S.balls.length) {
      S.lives--; Sound.error();
      if (S.lives <= 0) { paused = true; api.gameOver({ score: S.score, label: 'points' }); }
      else { S.balls = [{ x: S.px, y: H - 62, stuck: true, vx: 0, vy: 0 }]; api.setInfo(`Stage ${S.lv} · ${'♥'.repeat(S.lives)}`); }
    }
    for (const p of S.pups) { p.y += 220 * dt; if (p.y > H - 58 && Math.abs(p.x - S.px) < S.pw / 2) { p.got = true; Sound.success(); if (p.k === 'W') S.wide = 12; else { const b0 = S.balls[0]; if (b0) for (let i = 0; i < 2; i++) S.balls.push({ x: b0.x, y: b0.y, vx: rnd(-300, 300), vy: -480, stuck: false }); } } }
    S.pups = S.pups.filter((p) => !p.got && p.y < H);
    if (S.bricks.every((b) => b.dead)) { Sound.success(); reset(true); }
    // draw
    g.setTransform(ratio, 0, 0, ratio, 0, 0); g.fillStyle = '#05060a'; g.fillRect(0, 0, CW, CH);
    g.translate((CW - W * sc) / 2, (CH - H * sc) / 2); g.scale(sc, sc);
    g.strokeStyle = 'rgba(34,211,238,.25)'; g.lineWidth = 2; g.strokeRect(2, 2, W - 4, H - 4);
    for (const br of S.bricks) { if (br.dead) continue; g.shadowColor = br.c; g.shadowBlur = 12; g.fillStyle = br.hp > 1 ? '#fff' : br.c; g.globalAlpha = br.hp > 1 ? 0.9 : 0.85; g.beginPath(); g.roundRect(br.x, br.y, br.w, br.h, 6); g.fill(); } g.globalAlpha = 1;
    g.shadowColor = '#22d3ee'; g.shadowBlur = 20; g.fillStyle = '#22d3ee'; g.beginPath(); g.roundRect(S.px - S.pw / 2, H - 52, S.pw, 14, 7); g.fill();
    g.shadowColor = '#fff'; g.fillStyle = '#fff'; for (const b of S.balls) { g.beginPath(); g.arc(b.x, b.y, 10, 0, Math.PI * 2); g.fill(); }
    g.shadowBlur = 0;
    for (const p of S.pups) { g.fillStyle = p.k === 'W' ? '#3dffa8' : '#ffb020'; g.beginPath(); g.roundRect(p.x - 22, p.y - 12, 44, 24, 12); g.fill(); g.fillStyle = '#000'; g.font = '700 18px Rajdhani'; g.textAlign = 'center'; g.fillText(p.k === 'W' ? 'WIDE' : 'x3', p.x, p.y + 6); }
    for (const p of S.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.t -= dt; g.globalAlpha = Math.max(0, p.t); g.fillStyle = p.c; g.fillRect(p.x, p.y, 6, 6); } g.globalAlpha = 1; S.parts = S.parts.filter((p) => p.t > 0);
    if (S.balls.some((b) => b.stuck)) { g.fillStyle = 'rgba(255,255,255,.7)'; g.font = '600 26px Rajdhani'; g.textAlign = 'center'; g.fillText('Tap / Space to launch', W / 2, H - 110); }
  };
  const rm = Loop.add(step);
  return { pause: () => (paused = true), resume: () => (paused = false), destroy: () => Loop.remove(rm), restart: () => { reset(); paused = false; } };
}

import { glimmerRun } from './platformer.js';
import { solitaire } from './solitaire.js';
export const GAME_IMPL = { glimmer: glimmerRun, solitaire, lanerush: laneRush, lightsout: lightsOut, fusion, breaker };
