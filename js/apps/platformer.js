// Glimmer Run — a side-scrolling platformer for lobby waits (Game Center).
// Hero "Pip" (a pit-crew spark sprite with floating hands & feet) runs, jumps, double-jumps, glides
// and throws a boomerang fist. Collect glims (chain them for multipliers), free the 3 caged sprites per
// stage, stomp or punch critters, hit checkpoints and reach the gate. Levels are generated from seeded
// chunks (always beatable), three biomes cycle with rising difficulty.
// Game contract: create(host, api) -> { pause(), resume(), destroy(), restart() }.
import { h, fitCanvas, Loop, clamp, seeded } from '../core/util.js';
import { Sound } from '../core/sound.js';

const T = 48, ROWS = 15;                       // tile size (world px) and level height in tiles
const G = 2500, JUMP = 930, JUMP2 = 800, RUN = 400, ACC = 2600, AIR = 1700, FRIC = 2400, GLIDE = 140;
const BIOMES = [
  { name: 'Ember Grove', sky: ['#2b1240', '#ff7a45', '#ffd07a'], far: '#4a1f4f', mid: '#2e1238', near: '#1a0b22', soil: '#3b2216', soil2: '#2a170f', grass: '#7ee05a', grass2: '#4fae3a', plat: '#c98a4b', sun: '#fff1b8' },
  { name: 'Crystal Hollow', sky: ['#050b24', '#1b3a7a', '#59b4ff'], far: '#13265a', mid: '#0d1a40', near: '#070f26', soil: '#1d2b4f', soil2: '#141f3a', grass: '#7ff3ff', grass2: '#3cc7e6', plat: '#8a7dff', sun: '#d8f6ff' },
  { name: 'Sky Circuit', sky: ['#0e3c72', '#4aa3ff', '#bfe8ff'], far: '#7fb9e6', mid: '#5b97c9', near: '#3a73a6', soil: '#e9ecf2', soil2: '#c9cfda', grass: '#ffb02e', grass2: '#ff7a1a', plat: '#ff5a6e', sun: '#ffffff' },
];
const keys = new Set();
const kd = (e) => { if (e.target.matches?.('input,textarea')) return; keys.add(e.key.toLowerCase()); if ([' ', 'arrowup', 'arrowdown'].includes(e.key.toLowerCase())) e.preventDefault(); };
const ku = (e) => keys.delete(e.key.toLowerCase());

/* ----------------------------- level generator ----------------------------- */
function genLevel(n) {
  const r = seeded(n * 7919 + 17), ri = (a, b) => a + Math.floor(r() * (b - a + 1));
  const W = 170 + Math.min(n, 6) * 20, diff = Math.min(1, n / 6);
  const tiles = new Uint8Array(W * ROWS);              // 0 air, 1 solid, 2 one-way, 3 spikes
  const set = (x, y, v) => { if (x >= 0 && x < W && y >= 0 && y < ROWS) tiles[y * W + x] = v; };
  const ents = [];
  let x = 0, gy = ROWS - 4;                            // gy = row of the ground surface
  const ground = (x0, len, y) => { for (let i = x0; i < x0 + len; i++) for (let j = y; j < ROWS; j++) set(i, j, 1); };
  const arc = (x0, len, y, hgt) => { for (let i = 0; i <= len; i++) { const t = i / len; ents.push({ k: 'glim', x: (x0 + i) * T + T / 2, y: (y - 1.2 - Math.sin(t * Math.PI) * hgt) * T }); } };
  ground(0, 12, gy); for (let i = 3; i < 10; i += 2) ents.push({ k: 'glim', x: i * T + T / 2, y: (gy - 1) * T });
  x = 12;
  const pods = []; const cps = [];
  while (x < W - 16) {
    const c = r();
    if (c < 0.22) { // flat with enemy
      const len = ri(6, 11); ground(x, len, gy);
      if (r() < 0.55 + diff * 0.3) ents.push({ k: 'walker', x: (x + len / 2) * T, y: (gy - 1) * T, vx: -60 - diff * 50 });
      if (r() < 0.6) arc(x + 1, len - 2, gy, 1.2);
      x += len;
    } else if (c < 0.42) { // gap
      const gap = ri(2, 3 + Math.round(diff)); arc(x - 1, gap + 1, gy, 2.4); x += gap;
      ground(x, ri(4, 7), gy); x += 4;
    } else if (c < 0.56) { // step up / down
      const ny = clamp(gy + (r() < 0.5 ? -ri(1, 2) : ri(1, 2)), 6, ROWS - 3);
      const len = ri(5, 8); ground(x, len, ny); gy = ny;
      if (r() < 0.5) ents.push({ k: 'glim', x: (x + 2) * T + T / 2, y: (gy - 1) * T });
      x += len;
    } else if (c < 0.7) { // floating platforms over a pit (with a flyer)
      const segs = ri(2, 3); let px = x, py = gy;
      for (let s = 0; s < segs; s++) {
        px += ri(2, 3); py = clamp(py - ri(-1, 2), 5, ROWS - 4);
        const pl = ri(2, 4); for (let i = 0; i < pl; i++) set(px + i, py, 2);
        ents.push({ k: 'glim', x: (px + pl / 2) * T, y: (py - 1) * T });
        px += pl;
      }
      if (r() < 0.4 + diff * 0.4) ents.push({ k: 'flyer', x: (x + (px - x) / 2) * T, y: (py - 3) * T, by: (py - 3) * T, t: r() * 6 });
      x = px + ri(2, 3); gy = clamp(py + ri(0, 2), 6, ROWS - 3); ground(x, 5, gy); x += 5;
    } else if (c < 0.8) { // spike pit with one-way bridge
      const len = ri(4, 6); ground(x, len, gy); for (let i = 1; i < len - 1; i++) set(x + i, gy, 3);
      if (r() < 0.6) { for (let i = 0; i < len; i++) set(x + i, gy - 3, 2); arc(x, len - 1, gy - 3, 0.5); }
      x += len; ground(x, 3, gy); x += 3;
    } else if (c < 0.88 && pods.length < 3) { // caged sprite on a ledge
      const len = ri(6, 8); ground(x, len, gy); const ly = gy - 3; for (let i = 2; i < 5; i++) set(x + i, ly, 2);
      pods.push({ k: 'pod', x: (x + 3.5) * T, y: (ly - 1) * T + 4 }); ents.push(pods[pods.length - 1]);
      x += len;
    } else { // staircase of blocks
      const steps = ri(3, 4); for (let s = 0; s < steps; s++) { ground(x, 2, gy - s); x += 2; }
      gy = gy - steps + 1; ents.push({ k: 'glim', x: x * T, y: (gy - 2) * T });
    }
    if (x > (cps.length + 1) * (W / 4) && cps.length < 3) { ground(x, 3, gy); cps.push({ k: 'cp', x: (x + 1) * T, y: gy * T, on: false }); ents.push(cps[cps.length - 1]); x += 3; }
  }
  while (pods.length < 3) { const px = x; ground(px, 4, gy); const p = { k: 'pod', x: (px + 2) * T, y: (gy - 1) * T + 4 }; pods.push(p); ents.push(p); x += 4; }
  ground(x, W - x, gy);
  ents.push({ k: 'gate', x: (W - 6) * T, y: gy * T });
  return { W, tiles, ents, start: { x: 3 * T, y: (ROWS - 5) * T }, biome: BIOMES[n % 3], n };
}

/* ---------------------------------- game ---------------------------------- */
export function glimmerRun(host, api) {
  const cv = h('canvas.game-canvas'); host.append(cv);
  // touch controls
  const pad = h('div.pf-pad');
  const btn = (cls, label, k) => { const b = h('button.pf-btn.' + cls, label); const on = (e) => { e.preventDefault(); keys.add(k); }; const off = () => keys.delete(k); b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off); return b; };
  pad.append(h('div.pf-l', btn('l', '◀', 'arrowleft'), btn('r', '▶', 'arrowright')), h('div.pf-r', btn('p', 'PUNCH', 'x'), btn('j', 'JUMP', ' ')));
  host.append(pad);
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);

  let L, P, cam, parts, fist, score, lives, glims, freed, chain, chainT, levelN, paused = false, over = false, banner, t = 0, last = {};
  const startLevel = (n) => {
    levelN = n; L = genLevel(n); parts = []; fist = null; freed = 0; chain = 0; chainT = 0;
    P = { x: L.start.x, y: L.start.y, vx: 0, vy: 0, w: 30, h: 42, on: false, coyote: 0, buf: 0, jumps: 0, face: 1, inv: 0, sq: 1, run: 0, cp: { ...L.start }, glide: false };
    cam = { x: 0, y: 0 }; banner = { text: `${n + 1}-${['I', 'II', 'III'][n % 3]} · ${L.biome.name}`, t: 2.6 };
  };
  const reset = () => { score = 0; lives = 3; glims = 0; over = false; startLevel(0); api.setScore(0); };
  reset();

  const tile = (tx, ty) => (tx < 0 || tx >= L.W ? 1 : ty >= ROWS ? 0 : ty < 0 ? 0 : L.tiles[ty * L.W + tx]);
  const burst = (x, y, col, n = 12, sp = 260) => { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = sp * (0.3 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, life: 0.5 + Math.random() * 0.4, col, r: 2 + Math.random() * 3 }); } };
  const hurt = () => {
    if (P.inv > 0) return; lives--; P.inv = 1.6; P.vy = -600; P.vx = -P.face * 260; Sound.error?.(); burst(P.x, P.y - 20, '#ff4d6d', 16);
    if (lives <= 0) { over = true; api.gameOver({ score, label: 'pts' }); }
  };
  const addScore = (v) => { score += v; api.setScore(score); };

  function physics(dt) {
    const left = keys.has('arrowleft') || keys.has('a'), right = keys.has('arrowright') || keys.has('d');
    const jump = keys.has(' ') || keys.has('arrowup') || keys.has('w') || keys.has('z'), punch = keys.has('x') || keys.has('j') || keys.has('f');
    const jp = jump && !last.jump, pp = punch && !last.punch; last = { jump, punch };
    const dir = (right ? 1 : 0) - (left ? 1 : 0);
    if (dir) { P.vx += dir * (P.on ? ACC : AIR) * dt; P.face = dir; } else if (P.on) { const f = FRIC * dt; P.vx = Math.abs(P.vx) <= f ? 0 : P.vx - Math.sign(P.vx) * f; }
    P.vx = clamp(P.vx, -RUN, RUN);
    if (jp) P.buf = 0.14; P.buf -= dt; P.coyote -= dt;
    if (P.buf > 0 && (P.on || P.coyote > 0)) { P.vy = -JUMP; P.on = false; P.coyote = 0; P.buf = 0; P.jumps = 1; P.sq = 1.35; Sound.blip?.('media', 520, 0.08, 'square', 0.05, 900); }
    else if (P.buf > 0 && P.jumps === 1) { P.vy = -JUMP2; P.jumps = 2; P.buf = 0; P.sq = 1.25; burst(P.x, P.y, '#ffe07a', 8, 140); Sound.blip?.('media', 760, 0.08, 'square', 0.05, 1200); }
    if (!jump && P.vy < -300) P.vy += G * 1.4 * dt;      // variable jump height
    P.vy += G * dt;
    P.glide = !P.on && jump && P.jumps >= 2 && P.vy > GLIDE;   // helicopter glide after the double jump
    if (P.glide) P.vy = GLIDE;
    P.vy = Math.min(P.vy, 1500);
    // punch (boomerang fist)
    if (pp && !fist) { fist = { x: P.x + P.face * 20, y: P.y - 22, vx: P.face * 900, out: 0.32, back: false }; Sound.blip?.('media', 300, 0.08, 'sawtooth', 0.05, 700); }
    // move X
    P.x += P.vx * dt;
    const hw = P.w / 2;
    for (let ty = Math.floor((P.y - P.h) / T); ty <= Math.floor((P.y - 1) / T); ty++) {
      const tx = Math.floor((P.x + (P.vx > 0 ? hw : -hw)) / T);
      if (tile(tx, ty) === 1) { P.x = P.vx > 0 ? tx * T - hw - 0.01 : (tx + 1) * T + hw + 0.01; P.vx = 0; }
    }
    // move Y
    const prevBottom = P.y; P.y += P.vy * dt; const wasOn = P.on; P.on = false;
    for (let tx = Math.floor((P.x - hw + 2) / T); tx <= Math.floor((P.x + hw - 2) / T); tx++) {
      if (P.vy >= 0) {
        const ty = Math.floor(P.y / T), v = tile(tx, ty);
        if (v === 1 || (v === 2 && prevBottom <= ty * T + 2)) { P.y = ty * T; if (P.vy > 700) { P.sq = 0.7; burst(P.x, P.y, 'rgba(255,255,255,.6)', 5, 90); } P.vy = 0; P.on = true; P.jumps = 0; }
        else if (v === 3 && P.y > ty * T + T * 0.45) hurt();
      } else {
        const ty = Math.floor((P.y - P.h) / T);
        if (tile(tx, ty) === 1) { P.y = (ty + 1) * T + P.h; P.vy = 0; }
      }
    }
    if (wasOn && !P.on && P.vy >= 0) P.coyote = 0.1;
    P.sq += (1 - P.sq) * Math.min(1, dt * 12);
    P.run += Math.abs(P.vx) * dt * 0.035;
    P.inv = Math.max(0, P.inv - dt);
    if (P.y > ROWS * T + 200) { lives--; Sound.error?.(); if (lives <= 0) { over = true; api.gameOver({ score, label: 'pts' }); return; } Object.assign(P, { x: P.cp.x, y: P.cp.y, vx: 0, vy: 0, inv: 1.2 }); }
    // fist
    if (fist) {
      if (!fist.back) { fist.x += fist.vx * dt; fist.out -= dt; if (fist.out <= 0 || tile(Math.floor(fist.x / T), Math.floor(fist.y / T)) === 1) fist.back = true; }
      else { const dx = P.x - fist.x, dy = P.y - 22 - fist.y, d = Math.hypot(dx, dy); if (d < 24) fist = null; else { fist.x += dx / d * 1100 * dt; fist.y += dy / d * 1100 * dt; } }
    }
  }

  function entities(dt) {
    chainT -= dt; if (chainT <= 0) chain = 0;
    for (const e of L.ents) {
      if (e.dead) continue;
      const near = (ex, ey, rx, ry) => Math.abs(P.x - ex) < rx && Math.abs(P.y - P.h / 2 - ey) < ry;
      const fistHit = (ex, ey, r) => fist && Math.hypot(fist.x - ex, fist.y - ey) < r;
      if (e.k === 'glim') {
        e.t = (e.t || Math.random() * 6) + dt;
        if (near(e.x, e.y, 30, 40) || fistHit(e.x, e.y, 30)) { e.dead = true; glims++; chain = Math.min(chain + 1, 10); chainT = 0.7; addScore(10 * chain); burst(e.x, e.y, '#ffe36e', 6, 120); Sound.blip?.('media', 880 + chain * 60, 0.06, 'sine', 0.05, 1400); }
      } else if (e.k === 'walker' || e.k === 'flyer') {
        if (e.k === 'walker') {
          e.vy = (e.vy || 0) + G * dt; e.x += e.vx * dt; e.y += e.vy * dt;
          const ty = Math.floor(e.y / T); if (tile(Math.floor(e.x / T), ty) === 1) { e.y = ty * T; e.vy = 0; }
          const ahead = Math.floor((e.x + Math.sign(e.vx) * 20) / T);
          if (tile(ahead, Math.floor((e.y - 10) / T)) === 1 || (e.vy === 0 && tile(ahead, Math.floor(e.y / T)) === 0)) e.vx = -e.vx;
          if (e.y > ROWS * T + 100) e.dead = true;
        } else { e.t += dt; e.x += Math.sin(e.t * 0.6) * 70 * dt; e.y = e.by + Math.sin(e.t * 2.2) * 40; }
        const ey = e.y - 18;
        if (fistHit(e.x, ey, 34)) { e.dead = true; addScore(100); burst(e.x, ey, e.k === 'walker' ? '#b06cff' : '#ff5a8a', 18); Sound.blip?.('media', 200, 0.12, 'square', 0.06, 400); fist.back = true; continue; }
        if (near(e.x, ey, 34, 34)) {
          if (P.vy > 120 && P.y - 10 < ey) { e.dead = true; P.vy = -720; P.jumps = 1; addScore(150); burst(e.x, ey, '#ffffff', 14); Sound.blip?.('media', 600, 0.1, 'triangle', 0.06, 900); }
          else hurt();
        }
      } else if (e.k === 'pod') {
        if (!e.open && (near(e.x, e.y - 10, 40, 50) || fistHit(e.x, e.y - 20, 40))) {
          e.open = true; e.ot = 0; freed++; addScore(500); burst(e.x, e.y - 20, '#7ff3ff', 30, 320); Sound.success?.();
          banner = { text: `Sprite freed! ${freed}/3`, t: 1.4 };
        }
        if (e.open) e.ot += dt;
      } else if (e.k === 'cp') {
        if (!e.on && near(e.x, e.y - 30, 30, 60)) { e.on = true; P.cp = { x: e.x, y: e.y }; burst(e.x, e.y - 60, '#3dffa8', 16); Sound.tick?.(); banner = { text: 'Checkpoint', t: 1 }; }
      } else if (e.k === 'gate') {
        if (near(e.x, e.y - 60, 40, 80)) {
          e.dead = true; const bonus = freed * 300 + lives * 200; addScore(1000 + bonus);
          api.gameOver({ score, label: 'pts', soft: true }); Sound.success?.();
          banner = { text: `Stage clear! +${1000 + bonus}`, t: 2 };
          setTimeout(() => !over && startLevel(levelN + 1), 1600);
        }
      }
    }
    for (const p of parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt; }
    parts = parts.filter((p) => p.life > 0);
    if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
  }

  /* -------------------------------- render -------------------------------- */
  function render() {
    const { w: W, h: H, ratio } = fitCanvas(cv, 1.5);
    const g = cv.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0);
    const B = L.biome, s = H / ((ROWS - 1) * T);    // world → screen scale
    const vw = W / s;
    cam.x += (clamp(P.x - vw * 0.4 + P.face * 60, 0, L.W * T - vw) - cam.x) * 0.12;
    // sky
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, B.sky[0]); sky.addColorStop(0.65, B.sky[1]); sky.addColorStop(1, B.sky[2]);
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.fillStyle = B.sun; g.globalAlpha = 0.9; g.beginPath(); g.arc(W * 0.78 - cam.x * 0.02, H * 0.28, H * 0.09, 0, 7); g.fill();
    g.globalAlpha = 0.18; g.beginPath(); g.arc(W * 0.78 - cam.x * 0.02, H * 0.28, H * 0.16, 0, 7); g.fill(); g.globalAlpha = 1;
    // parallax layers
    const layer = (col, f, base, amp, freq, trees) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W + 20; x += 20) { const wx = x + cam.x * s * f; g.lineTo(x, H * base - Math.sin(wx * freq) * H * amp - Math.sin(wx * freq * 2.7 + 1) * H * amp * 0.4); }
      g.lineTo(W, H); g.fill();
      if (trees) for (let i = -1; i < W / 140 + 2; i++) { const wx = i * 140 - (cam.x * s * f) % 140, k = Math.floor((cam.x * s * f) / 140) + i, hh = H * (0.12 + ((k * 37) % 7) / 50); const by = H * base - Math.sin((wx + cam.x * s * f) * freq) * H * amp; g.fillRect(wx + 60, by - hh, 6, hh); g.beginPath(); g.ellipse(wx + 63, by - hh, 34, 40 + (k % 3) * 8, 0, 0, 7); g.fill(); }
    };
    layer(B.far, 0.15, 0.62, 0.06, 0.004, false); layer(B.mid, 0.35, 0.74, 0.04, 0.007, true); layer(B.near, 0.6, 0.86, 0.03, 0.011, false);
    g.save(); g.scale(s, s); g.translate(-Math.round(cam.x), 0);
    // tiles
    const x0 = Math.max(0, Math.floor(cam.x / T) - 1), x1 = Math.min(L.W - 1, Math.ceil((cam.x + vw) / T) + 1);
    for (let tx = x0; tx <= x1; tx++) for (let ty = 0; ty < ROWS; ty++) {
      const v = L.tiles[ty * L.W + tx]; if (!v) continue; const X = tx * T, Y = ty * T;
      if (v === 1) {
        const top = ty === 0 || L.tiles[(ty - 1) * L.W + tx] !== 1;
        g.fillStyle = (tx + ty) % 2 ? B.soil : B.soil2; g.fillRect(X, Y, T + 0.5, T + 0.5);
        g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.arc(X + 12 + ((tx * 7) % 20), Y + 16 + ((ty * 11) % 18), 4, 0, 7); g.fill();
        if (top) {
          g.fillStyle = B.grass2; g.fillRect(X, Y - 2, T + 0.5, 16);
          g.fillStyle = B.grass; g.beginPath(); g.moveTo(X, Y + 10);
          for (let i = 0; i <= 6; i++) g.lineTo(X + i * 8, Y - 4 - ((tx * 13 + i * 5) % 7) * (0.6 + 0.4 * Math.sin(t * 2 + tx + i)));
          g.lineTo(X + T, Y + 10); g.fill();
          const lE = tx === 0 || L.tiles[ty * L.W + tx - 1] !== 1, rE = tx === L.W - 1 || L.tiles[ty * L.W + tx + 1] !== 1;
          if (lE) { g.fillStyle = B.grass2; g.beginPath(); g.arc(X, Y + 6, 9, 0, 7); g.fill(); }
          if (rE) { g.fillStyle = B.grass2; g.beginPath(); g.arc(X + T, Y + 6, 9, 0, 7); g.fill(); }
        }
      } else if (v === 2) {
        g.fillStyle = B.plat; g.beginPath(); g.roundRect(X + 1, Y, T - 2, 14, 6); g.fill();
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(X + 4, Y + 10, T - 8, 4);
        g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(X + 6, Y + 2, T - 12, 3);
      } else if (v === 3) {
        g.fillStyle = B.soil2; g.fillRect(X, Y + T * 0.55, T, T * 0.45);
        g.fillStyle = '#e8ecf2'; g.beginPath(); for (let i = 0; i < 3; i++) { g.moveTo(X + i * 16, Y + T * 0.6); g.lineTo(X + i * 16 + 8, Y + 8); g.lineTo(X + i * 16 + 16, Y + T * 0.6); } g.fill();
        g.fillStyle = '#ff4d6d'; g.beginPath(); for (let i = 0; i < 3; i++) { g.moveTo(X + i * 16 + 5, Y + 18); g.lineTo(X + i * 16 + 8, Y + 8); g.lineTo(X + i * 16 + 11, Y + 18); } g.fill();
      }
    }
    // entities
    for (const e of L.ents) {
      if (e.x < cam.x - 120 || e.x > cam.x + vw + 120) continue;
      if (e.k === 'glim' && !e.dead) {
        const bob = Math.sin((e.t || 0) * 4) * 4, wf = Math.abs(Math.sin((e.t || 0) * 18));
        g.fillStyle = 'rgba(255,227,110,.25)'; g.beginPath(); g.arc(e.x, e.y + bob, 18, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(e.x - 9, e.y + bob - 3, 7, 3 + wf * 3, -0.5, 0, 7); g.ellipse(e.x + 9, e.y + bob - 3, 7, 3 + wf * 3, 0.5, 0, 7); g.fill();
        g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(e.x, e.y + bob, 8, 0, 7); g.fill(); g.fillStyle = '#fff7c2'; g.beginPath(); g.arc(e.x - 2, e.y + bob - 2, 3, 0, 7); g.fill();
      } else if (e.k === 'walker' && !e.dead) {
        const sq = 1 + Math.sin(t * 10 + e.x) * 0.06, d = Math.sign(e.vx);
        g.fillStyle = '#7b3fd6'; g.beginPath(); g.ellipse(e.x, e.y - 18 * sq, 24, 18 * sq, 0, 0, 7); g.fill();
        g.fillStyle = '#9d63ff'; g.beginPath(); g.ellipse(e.x - 6, e.y - 24 * sq, 12, 8, 0, 0, 7); g.fill();
        g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(e.x - 14, e.y - 30); g.lineTo(e.x - 20, e.y - 46); g.lineTo(e.x - 6, e.y - 34); g.moveTo(e.x + 14, e.y - 30); g.lineTo(e.x + 20, e.y - 46); g.lineTo(e.x + 6, e.y - 34); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(e.x + d * 8, e.y - 22, 6, 0, 7); g.fill(); g.fillStyle = '#1a0b22'; g.beginPath(); g.arc(e.x + d * 10, e.y - 22, 3, 0, 7); g.fill();
        g.fillStyle = '#3b1a6e'; for (const f of [-12, 10]) { g.beginPath(); g.ellipse(e.x + f + Math.sin(t * 14 + f) * 3, e.y - 2, 7, 4, 0, 0, 7); g.fill(); }
      } else if (e.k === 'flyer' && !e.dead) {
        const fl = Math.sin(t * 16 + e.x) * 0.6;
        g.fillStyle = '#d6336c'; g.save(); g.translate(e.x, e.y - 18);
        g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-30, -26 * fl - 10, -42, 4); g.quadraticCurveTo(-24, -2, 0, 6); g.moveTo(0, 0); g.quadraticCurveTo(30, -26 * fl - 10, 42, 4); g.quadraticCurveTo(24, -2, 0, 6); g.fill();
        g.fillStyle = '#ff5a8a'; g.beginPath(); g.arc(0, 2, 15, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(-5, 0, 4.5, 0, 7); g.arc(5, 0, 4.5, 0, 7); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(-5, 1, 2, 0, 7); g.arc(5, 1, 2, 0, 7); g.fill();
        g.restore();
      } else if (e.k === 'pod') {
        const ox = e.x, oy = e.y;
        if (!e.open) {
          g.fillStyle = 'rgba(127,243,255,.25)'; g.beginPath(); g.arc(ox, oy - 26, 26, 0, 7); g.fill();
          g.fillStyle = '#7ff3ff'; g.beginPath(); g.arc(ox, oy - 26 + Math.sin(t * 3) * 3, 10, 0, 7); g.fill();
          g.strokeStyle = '#c9cfda'; g.lineWidth = 4; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(ox + i * 9, oy - 54); g.lineTo(ox + i * 9, oy); g.stroke(); }
          g.fillStyle = '#5a5f6a'; g.fillRect(ox - 26, oy - 58, 52, 8); g.fillRect(ox - 26, oy - 4, 52, 8);
        } else if (e.ot < 2) { g.globalAlpha = 1 - e.ot / 2; g.fillStyle = '#7ff3ff'; g.beginPath(); g.arc(ox, oy - 26 - e.ot * 140, 10, 0, 7); g.fill(); g.globalAlpha = 1; }
      } else if (e.k === 'cp') {
        g.fillStyle = '#c9cfda'; g.fillRect(e.x - 3, e.y - 90, 6, 90);
        g.fillStyle = e.on ? '#3dffa8' : '#ff4d6d'; g.beginPath(); g.moveTo(e.x + 3, e.y - 90); g.quadraticCurveTo(e.x + 30, e.y - 84 + Math.sin(t * 6) * 4, e.x + 46, e.y - 78); g.lineTo(e.x + 3, e.y - 64); g.fill();
      } else if (e.k === 'gate') {
        g.strokeStyle = '#ffd23f'; g.lineWidth = 10; g.beginPath(); g.arc(e.x, e.y - 60, 56, Math.PI, 0); g.lineTo(e.x + 56, e.y); g.moveTo(e.x - 56, e.y); g.lineTo(e.x - 56, e.y - 60); g.stroke();
        const gg = g.createRadialGradient(e.x, e.y - 50, 4, e.x, e.y - 50, 60); gg.addColorStop(0, 'rgba(255,255,255,.9)'); gg.addColorStop(1, 'rgba(255,210,63,0)');
        g.fillStyle = gg; g.beginPath(); g.arc(e.x, e.y - 50, 50 + Math.sin(t * 4) * 4, 0, 7); g.fill();
        for (let i = 0; i < 8; i++) { const a = (i * 0.785 + t) % (Math.PI * 2); g.fillStyle = 'rgba(42,20,6,.85)'; g.fillRect(e.x - 58 + ((i % 2) * 108), e.y - 100 + i * 12, 8, 8); }
      }
    }
    // fist
    if (fist) { g.fillStyle = '#fff'; g.beginPath(); g.arc(fist.x, fist.y, 11, 0, 7); g.fill(); g.strokeStyle = '#ff8a1a'; g.lineWidth = 3; g.stroke(); g.fillStyle = 'rgba(255,138,26,.35)'; g.beginPath(); g.arc(fist.x - Math.sign(fist.vx) * 14, fist.y, 7, 0, 7); g.fill(); }
    drawPip(g);
    for (const p of parts) { g.globalAlpha = Math.max(0, p.life * 1.6); g.fillStyle = p.col; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); }
    g.globalAlpha = 1; g.restore();
    // HUD
    g.font = '700 26px Rajdhani'; g.textBaseline = 'middle';
    for (let i = 0; i < 3; i++) { g.fillStyle = i < lives ? '#ff4d6d' : 'rgba(255,255,255,.2)'; heart(g, 34 + i * 38, 36, 14); }
    g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(160, 36, 11, 0, 7); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(`× ${glims}`, 178, 37);
    for (let i = 0; i < 3; i++) { g.fillStyle = i < freed ? '#7ff3ff' : 'rgba(255,255,255,.18)'; g.beginPath(); g.arc(270 + i * 30, 36, 10, 0, 7); g.fill(); }
    if (chain > 1) { g.fillStyle = '#ffd23f'; g.fillText(`CHAIN ×${chain}`, 380, 37); }
    g.textAlign = 'right'; g.fillStyle = 'rgba(255,255,255,.8)'; g.fillText(`${L.biome.name} · ${levelN + 1}`, W - 24, 37);
    const prog = clamp(P.x / (L.W * T), 0, 1); g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(W / 2 - 160, 30, 320, 8); g.fillStyle = '#ffd23f'; g.fillRect(W / 2 - 160, 30, 320 * prog, 8);
    if (banner) { g.globalAlpha = Math.min(1, banner.t * 2); g.textAlign = 'center'; g.font = '700 54px Orbitron, Rajdhani'; g.fillStyle = 'rgba(0,0,0,.35)'; g.fillText(banner.text, W / 2 + 3, H * 0.3 + 3); g.fillStyle = '#fff'; g.fillText(banner.text, W / 2, H * 0.3); g.globalAlpha = 1; }
  }
  function heart(g, x, y, r) { g.beginPath(); g.moveTo(x, y + r * 0.9); g.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.6, y - r * 1.3, x, y - r * 0.4); g.bezierCurveTo(x + r * 0.6, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r * 0.9); g.fill(); }
  function drawPip(g) {
    if (P.inv > 0 && Math.floor(P.inv * 14) % 2) return;
    const x = P.x, y = P.y, f = P.face, sq = P.sq, run = P.run, moving = Math.abs(P.vx) > 30 && P.on;
    const bw = 17 / Math.sqrt(sq), bh = 20 * sq, cy = y - 24 * sq;
    // shadow
    g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(x, y, 16, 4, 0, 0, 7); g.fill();
    // scarf
    g.strokeStyle = '#ff2d46'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - f * 6, cy + 4);
    for (let i = 1; i <= 4; i++) g.lineTo(x - f * (6 + i * 9) - P.vx * 0.02 * i, cy + 4 + Math.sin(t * 12 + i) * 4 + (P.glide ? -i * 2 : i * 1.5)); g.stroke();
    // feet (floating, no legs)
    const fA = moving ? Math.sin(run * 2) * 10 : 0, fY = !P.on ? -6 : 0;
    g.fillStyle = '#2b2e33';
    g.beginPath(); g.ellipse(x - 8 + fA, y - 4 + fY - Math.max(0, Math.sin(run * 2)) * 5, 9, 5, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(x + 8 - fA, y - 4 + fY - Math.max(0, -Math.sin(run * 2)) * 5, 9, 5, 0, 0, 7); g.fill();
    // body
    g.fillStyle = '#ff8a1a'; g.beginPath(); g.ellipse(x, cy, bw, bh, 0, 0, 7); g.fill();
    g.fillStyle = '#ffb35c'; g.beginPath(); g.ellipse(x - 5, cy - 6, bw * 0.45, bh * 0.4, 0, 0, 7); g.fill();
    // helmet & visor
    g.fillStyle = '#f2f4f7'; g.beginPath(); g.ellipse(x, cy - bh * 0.55, bw * 1.05, bh * 0.62, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#ff2d46'; g.fillRect(x - 3, cy - bh * 1.15, 6, bh * 0.6);
    g.fillStyle = '#1a2a3a'; g.beginPath(); g.ellipse(x + f * 6, cy - bh * 0.35, 11, 7, 0, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x + f * 3, cy - bh * 0.38, 3, 4, 0, 0, 7); g.ellipse(x + f * 10, cy - bh * 0.38, 3, 4, 0, 0, 7); g.fill();
    // hands (floating) — spin like a propeller while gliding
    g.fillStyle = '#f2f4f7';
    if (P.glide) { const a = t * 30; for (const k of [0, Math.PI]) { g.beginPath(); g.ellipse(x + Math.cos(a + k) * 18, cy - bh - 8, 7, 4, 0, 0, 7); g.fill(); } g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.ellipse(x, cy - bh - 8, 22, 5, 0, 0, 7); g.fill(); }
    else {
      const hA = moving ? Math.sin(run * 2 + 1.5) * 8 : Math.sin(t * 3) * 2;
      if (!fist) { g.beginPath(); g.arc(x + f * 22 + hA, cy + 4, 6.5, 0, 7); g.fill(); }
      g.beginPath(); g.arc(x - f * 20 - hA, cy + 6, 6.5, 0, 7); g.fill();
    }
  }

  const loop = Loop.add((dt) => {
    if (paused || over) { if (over) render(); return; }
    if (!api.visible()) return;
    dt = Math.min(dt, 1 / 30); t += dt;
    physics(dt); if (!over) entities(dt); render();
  });
  return {
    pause() { paused = true; }, resume() { paused = false; },
    restart() { reset(); },
    destroy() { loop(); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); keys.clear(); },
  };
}
