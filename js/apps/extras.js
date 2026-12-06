// Extra apps distributed through the Play Store: Telemetry, Lap Timer, Calculator (with fuel strategy), Notes.
import { OS } from '../core/os.js';
import { Store } from '../core/store.js';
import { h, el, esc, $, $$, fitCanvas, clamp, Loop, fmtMs, timeAgo, uid } from '../core/util.js';
import { icon } from '../core/icons.js';
import { Seg, Switch, SliderRow, toast, dialog, prompt, contextMenu } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Vehicle } from '../core/vehicle.js';
import { Feed } from '../services/feed.js';

const accent = () => getComputedStyle(document.getElementById('device')).getPropertyValue('--accent').trim();

/* =============================== Telemetry =============================== */
OS.register({
  id: 'telemetry', name: 'Telemetry', category: 'Vehicle', version: '2.1.0', size: 14, rating: 4.8, dev: 'Apex Data Labs', preinstalled: false,
  icon: { bg: ['#1c2b26', '#0b1210'] },
  desc: 'Live data logging: speed, RPM, throttle, G-forces and tyre temperatures as scrolling traces. Record sessions and compare them later.',
  create(ctx) {
    const root = ctx.root; root.classList.add('tel');
    const CH = [
      { id: 'speed', label: 'Speed', unit: 'km/h', max: 300, color: '#22d3ee', get: () => Vehicle.s.speed },
      { id: 'rpm', label: 'RPM', unit: 'rpm', max: 9000, color: '#ff6a1a', get: () => Vehicle.s.rpm },
      { id: 'throttle', label: 'Throttle', unit: '%', max: 100, color: '#3dffa8', get: () => Vehicle.s.throttle * 100 },
      { id: 'glong', label: 'G long.', unit: 'g', max: 1.5, min: -1.5, color: '#e8b04a', get: () => Vehicle.s.gLong },
      { id: 'glat', label: 'G lat.', unit: 'g', max: 1.5, min: -1.5, color: '#ff4d8d', get: () => Vehicle.s.gLat },
      { id: 'tyre', label: 'Tyre temp', unit: '°C', max: 120, color: '#8b5cf6', get: () => Vehicle.s.tires.reduce((a, t) => a + t.t, 0) / 4 },
    ];
    const N = 600; // samples (20 s @ 30 Hz)
    const buf = Object.fromEntries(CH.map((c) => [c.id, new Float32Array(N)]));
    let head = 0, acc = 0, rec = null, paused = false;
    const sessions = Store.get('tel.sessions', []);
    const side = h('div.tel-side.scroll'), main = h('div.tel-main');
    root.append(main, side);
    const top = h('div.row.tel-top');
    const recBtn = h('button.btn'), pauseBtn = h('button.btn'), driveBtn = h('button.btn');
    top.append(h('div.h1.grow', 'Telemetry'), driveBtn, pauseBtn, recBtn);
    const charts = h('div.tel-charts');
    main.append(top, charts);
    const rows = CH.map((c) => { const cv = h('canvas'); const val = h('b.num'); const r = h('div.tel-row', h('div.tel-lab', h('span.cap', c.label), val, h('small.faint', c.unit)), cv); r.style.setProperty('--c', c.color); charts.append(r); return { c, cv, val }; });
    const renderBtns = () => {
      recBtn.innerHTML = rec ? icon('stop') + 'Stop ' + fmtMs(Date.now() - rec.t0).slice(0, 5) : icon('crosshair') + 'Record';
      recBtn.className = 'btn' + (rec ? ' danger' : ' primary');
      pauseBtn.innerHTML = icon(paused ? 'play' : 'pause') + (paused ? 'Resume' : 'Freeze');
      driveBtn.innerHTML = icon('car') + (Vehicle.driving ? 'Vehicle moving' : 'Vehicle parked');
      driveBtn.classList.toggle('ghost', !Vehicle.driving);
    };
    recBtn.onclick = () => {
      if (!rec) { rec = { t0: Date.now(), max: 0, sum: 0, n: 0, maxG: 0 }; Sound.success(); }
      else { const s = { id: uid(), at: Date.now(), dur: Date.now() - rec.t0, max: Math.round(rec.max), avg: Math.round(rec.sum / Math.max(1, rec.n)), maxG: +rec.maxG.toFixed(2) }; sessions.unshift(s); Store.set('tel.sessions', sessions.slice(0, 20)); rec = null; toast('Session saved'); renderSide(); }
      renderBtns();
    };
    pauseBtn.onclick = () => { paused = !paused; renderBtns(); };
    driveBtn.onclick = () => OS.launch('vehicle');
    const renderSide = () => {
      side.innerHTML = '';
      side.append(h('div.h2', 'Sessions'));
      if (!sessions.length) side.append(h('div.dim', 'No recorded sessions. Start a test drive in Vehicle or a route in Navigation, then press Record.'));
      sessions.forEach((s) => {
        const c = h('div.card.tel-sess', { html: `<div class="row"><b class="grow">${new Date(s.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</b><span class="faint">${timeAgo(s.at)}</span></div><div class="tel-sstats"><div><span class="cap">Duration</span><b>${fmtMs(s.dur).slice(0, 5)}</b></div><div><span class="cap">Top</span><b>${s.max}</b></div><div><span class="cap">Avg</span><b>${s.avg}</b></div><div><span class="cap">Peak G</span><b>${s.maxG}</b></div></div>` });
        c.oncontextmenu = (e) => { e.preventDefault(); sessions.splice(sessions.indexOf(s), 1); Store.set('tel.sessions', sessions); renderSide(); toast('Session deleted'); };
        c.append(h('button.btn.sm.ghost', { html: icon('share') + 'Share', onclick: () => { Feed.post?.(`Telemetry session: top speed ${s.max} km/h, peak ${s.maxG} g over ${fmtMs(s.dur).slice(0, 5)} 📈 #telemetry`); toast('Shared to Feed'); } }));
        side.append(c);
      });
    };
    const rm = Loop.add((dt) => {
      acc += dt;
      while (acc > 1 / 30) {
        acc -= 1 / 30;
        if (!paused) { for (const c of CH) buf[c.id][head] = c.get(); head = (head + 1) % N; }
        if (rec) { const v = Vehicle.s.speed; rec.max = Math.max(rec.max, v); rec.sum += v; rec.n++; rec.maxG = Math.max(rec.maxG, Math.hypot(Vehicle.s.gLat, Vehicle.s.gLong)); }
      }
      if (!ctx.visible) return;
      for (const { c, cv, val } of rows) {
        const { w, h: H, ratio } = fitCanvas(cv); const g = cv.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, H);
        const mn = c.min ?? 0, mx = c.max, Y = (v) => H - 6 - ((v - mn) / (mx - mn)) * (H - 12);
        g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1; for (let i = 0; i <= 4; i++) { const y = 6 + i * (H - 12) / 4; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
        if (mn < 0) { g.strokeStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(w, Y(0)); g.stroke(); }
        const b = buf[c.id];
        g.beginPath();
        for (let i = 0; i < N; i++) { const v = b[(head + i) % N]; const x = (i / (N - 1)) * w; i ? g.lineTo(x, Y(clamp(v, mn, mx))) : g.moveTo(x, Y(clamp(v, mn, mx))); }
        g.strokeStyle = c.color; g.lineWidth = 2.5; g.shadowColor = c.color; g.shadowBlur = 8; g.stroke(); g.shadowBlur = 0;
        g.lineTo(w, H); g.lineTo(0, H); g.closePath(); g.fillStyle = c.color + '1a'; g.fill();
        const cur = b[(head - 1 + N) % N];
        val.textContent = c.unit === 'g' ? cur.toFixed(2) : Math.round(cur);
      }
      if (rec) renderBtns();
    });
    ctx.own(() => Loop.remove(rm));
    renderBtns(); renderSide();
    return { onResume: renderBtns };
  },
});

/* =============================== Lap Timer =============================== */
OS.register({
  id: 'laptimer', name: 'Lap Timer', category: 'Racing', version: '1.6.2', size: 6, rating: 4.7, dev: 'Apex Data Labs', preinstalled: false,
  icon: { bg: ['#ffffff', '#d5d9e0'] },
  desc: 'Precision lap & sector timing with live delta to your best lap, theoretical best, and per-track history.',
  create(ctx) {
    const root = ctx.root; root.classList.add('lt');
    const TRACKS = ['Neon Harbour', 'Canyon Run', 'Frost Ring', 'Desert Mile', 'Practice'];
    const st = Store.get('lt.state', { track: 'Practice', history: {} });
    let running = false, t0 = 0, lapStart = 0, secStart = 0, sector = 0, laps = [], curSecs = [];
    const save = () => Store.set('lt.state', st);
    const hist = () => (st.history[st.track] ||= { best: null, bestSecs: null, sessions: [] });
    const now = () => performance.now();

    const left = h('div.lt-left'), right = h('div.lt-right.scroll');
    root.append(left, right);
    const big = h('div.lt-big.num'), delta = h('div.lt-delta.num'), secs = h('div.lt-secs');
    const startBtn = h('button.lt-btn.go'), lapBtn = h('button.lt-btn'), secBtn = h('button.lt-btn');
    const trackSel = Seg(TRACKS.map((t) => ({ id: t, label: t })), st.track, (v) => { if (running) stop(); st.track = v; save(); laps = []; render(); });
    left.append(trackSel, h('div.lt-stage.hud-frame', h('div.cap', 'Current lap'), big, delta, secs), h('div.row.lt-ctrls', startBtn, secBtn, lapBtn), h('div.dim.center', 'Keyboard: S start/stop · L lap · K sector'));

    const start = () => { running = true; t0 = lapStart = secStart = now(); sector = 0; curSecs = []; laps = []; Sound.success(); render(); };
    const stop = () => {
      running = false;
      if (laps.length) { hist().sessions.unshift({ at: Date.now(), laps: laps.map((l) => l.t), best: Math.min(...laps.map((l) => l.t)) }); hist().sessions = hist().sessions.slice(0, 10); save(); }
      Sound.tick(); render();
    };
    const split = () => { if (!running || sector >= 2) return; const t = now(); curSecs.push(t - secStart); secStart = t; sector++; Sound.blip('ui', 1400, 0.05, 'sine', 0.15); render(); };
    const lap = () => {
      if (!running) return;
      const t = now(), lt = t - lapStart; curSecs.push(t - secStart);
      while (curSecs.length < 3) curSecs.push(0);
      const H = hist(); const pb = H.best == null || lt < H.best;
      laps.push({ t: lt, secs: curSecs.slice(), pb });
      if (pb) { H.best = lt; H.bestSecs = curSecs.slice(); save(); Sound.success(); toast(`New best lap — ${fmtMs(lt)}`); } else Sound.blip('ui', 1000, 0.08, 'sine', 0.15);
      lapStart = secStart = t; sector = 0; curSecs = []; render();
    };
    startBtn.onclick = () => (running ? stop() : start());
    lapBtn.onclick = lap; secBtn.onclick = split;
    const kd = (e) => { if (!ctx.visible || e.target.closest('input,textarea')) return; const k = e.key.toLowerCase(); if (k === 's') startBtn.click(); if (k === 'l') lap(); if (k === 'k') split(); };
    window.addEventListener('keydown', kd); ctx.own(() => window.removeEventListener('keydown', kd));

    const render = () => {
      startBtn.innerHTML = running ? icon('stop') + 'Stop' : icon('play') + 'Start';
      startBtn.classList.toggle('stop', running);
      lapBtn.innerHTML = icon('flag') + 'Lap'; secBtn.innerHTML = icon('timer') + 'Sector';
      lapBtn.disabled = secBtn.disabled = !running;
      const H = hist();
      const theo = H.bestSecs ? null : null;
      right.innerHTML = '';
      const bestSecs = [0, 1, 2].map((i) => Math.min(...[...laps.map((l) => l.secs[i]), ...(H.bestSecs ? [H.bestSecs[i]] : [])].filter((x) => x > 0)));
      const theoretical = bestSecs.every(isFinite) ? bestSecs.reduce((a, b) => a + b, 0) : null;
      right.append(h('div.row.lt-sum',
        h('div.card', h('span.cap', 'Best lap'), h('b.num', H.best ? fmtMs(H.best) : '—')),
        h('div.card', h('span.cap', 'Theoretical'), h('b.num', theoretical ? fmtMs(theoretical) : '—')),
        h('div.card', h('span.cap', 'Laps'), h('b.num', laps.length))));
      right.append(h('div.h2', 'Laps'));
      if (!laps.length) right.append(h('div.dim', running ? 'Press Lap as you cross the line.' : 'Start the timer to begin a session.'));
      [...laps].reverse().forEach((l, ri) => {
        const i = laps.length - ri;
        right.append(h('div.lt-lap' + (l.pb ? '.pb' : ''), { html: `<span class="lt-n">L${i}</span><b class="num grow">${fmtMs(l.t)}</b>${l.secs.map((s, j) => `<span class="lt-s ${s && s <= bestSecs[j] ? 'pur' : ''}">${s ? (s / 1000).toFixed(2) : '—'}</span>`).join('')}${l.pb ? '<span class="tag ok">PB</span>' : ''}` }));
      });
      if (H.sessions.length) {
        right.append(h('div.h2', 'History · ' + st.track));
        H.sessions.forEach((s) => right.append(h('div.lt-lap', { html: `<span class="lt-n">${icon('calendar')}</span><span class="grow">${new Date(s.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span><span class="dim">${s.laps.length} laps</span><b class="num">${fmtMs(s.best)}</b>` })));
        const clr = h('button.btn.ghost.sm', { html: icon('trash') + 'Clear history' });
        clr.onclick = async () => { if (await dialog({ title: `Clear ${st.track} history?`, buttons: [{ id: 'n', label: 'Cancel' }, { id: 'y', label: 'Clear', danger: true }] }) === 'y') { delete st.history[st.track]; save(); render(); } };
        right.append(clr);
      }
    };
    const rm = Loop.add(() => {
      if (!ctx.visible) return;
      const t = running ? now() - lapStart : 0;
      big.textContent = fmtMs(t);
      const H = hist();
      if (running && H.bestSecs) {
        // delta vs best at the same sector progress
        const ref = H.bestSecs.slice(0, sector).reduce((a, b) => a + b, 0), mine = curSecs.reduce((a, b) => a + b, 0);
        const d = sector ? (mine - ref) / 1000 : (t - H.best * Math.min(1, t / H.best)) / 1000;
        delta.textContent = (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(2); delta.className = 'lt-delta num ' + (d > 0 ? 'bad' : 'good');
      } else { delta.textContent = H.best ? 'Best ' + fmtMs(H.best) : 'No reference lap'; delta.className = 'lt-delta num'; }
      secs.innerHTML = [0, 1, 2].map((i) => `<div class="${i === sector && running ? 'on' : i < sector ? 'done' : ''}"><span class="cap">S${i + 1}</span><b>${curSecs[i] ? (curSecs[i] / 1000).toFixed(2) : i === sector && running ? ((now() - secStart) / 1000).toFixed(1) : '—'}</b></div>`).join('');
    });
    ctx.own(() => Loop.remove(rm));
    render();
  },
});

/* =============================== Calculator =============================== */
OS.register({
  id: 'calculator', name: 'Calculator', category: 'Utilities', version: '1.2.0', size: 3, rating: 4.4, dev: 'Frontier Systems',
  icon: { bg: ['#ff9f2e', '#ff6a1a'] },
  desc: 'Calculator with a race fuel-strategy mode.',
  create(ctx) {
    const root = ctx.root; root.classList.add('calc');
    let expr = '', last = '0', mode = 'std';
    const disp = h('div.calc-disp', h('div.calc-expr'), h('div.calc-val.num'));
    const keys = h('div.calc-keys');
    const fuel = h('div.calc-fuel');
    const ev = (s) => { if (!/^[\d+\-*/().%\s]+$/.test(s)) throw new Error('bad'); const v = Function('"use strict";return (' + s.replace(/%/g, '/100') + ')')(); if (!isFinite(v)) throw new Error('nan'); return +v.toFixed(10); };
    const upd = () => { $(disp, '.calc-expr').textContent = expr.replace(/\*/g, '×').replace(/\//g, '÷') || ' '; let v = last; try { if (expr) v = String(ev(expr)); } catch {} $(disp, '.calc-val').textContent = v; };
    const press = (k) => {
      Sound.tick();
      if (k === 'C') { expr = ''; last = '0'; }
      else if (k === '⌫') expr = expr.slice(0, -1);
      else if (k === '=') { try { last = String(ev(expr)); expr = last; } catch { last = 'Error'; expr = ''; Sound.error(); } }
      else if (k === '±') expr = expr.startsWith('-') ? expr.slice(1) : '-' + expr;
      else expr += { '×': '*', '÷': '/' }[k] || k;
      upd();
    };
    ['C', '±', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '-', '1', '2', '3', '+', '0', '.', '⌫', '='].forEach((k) => { const b = h('button.calc-k' + (/[÷×\-+=]/.test(k) ? '.op' : /[C±%⌫]/.test(k) ? '.fn' : ''), k); b.onclick = () => press(k); keys.append(b); });
    const kd = (e) => { if (!ctx.visible || mode !== 'std' || e.target.closest('input')) return; const m = { Enter: '=', Backspace: '⌫', Escape: 'C', '*': '×', '/': '÷' }; const k = m[e.key] || e.key; if (/^[\d.+\-%=]$|^[×÷⌫C]$/.test(k)) { e.preventDefault(); press(k); } };
    window.addEventListener('keydown', kd); ctx.own(() => window.removeEventListener('keydown', kd));
    // fuel strategy
    const fs = Store.get('calc.fuel', { laps: 20, perLap: 2.3, tank: 60, margin: 1 });
    const out = h('div.calc-out');
    const recalc = () => { Store.set('calc.fuel', fs); const need = fs.laps * fs.perLap + fs.margin * fs.perLap; const stops = Math.max(0, Math.ceil(need / fs.tank) - 1); out.innerHTML = `<div><span class="cap">Fuel needed</span><b class="num">${need.toFixed(1)} L</b></div><div><span class="cap">Pit stops</span><b class="num">${stops}</b></div><div><span class="cap">Start fuel</span><b class="num">${Math.min(fs.tank, need / (stops + 1)).toFixed(1)} L</b></div><div><span class="cap">Laps per tank</span><b class="num">${Math.floor(fs.tank / fs.perLap)}</b></div>`; };
    fuel.append(
      SliderRow('Race laps', { min: 1, max: 80, step: 1, value: fs.laps, onInput: (v) => { fs.laps = v; recalc(); } }),
      SliderRow('Consumption / lap', { min: 0.5, max: 6, step: 0.05, value: fs.perLap, onInput: (v) => { fs.perLap = v; recalc(); } }, (v) => v.toFixed(2) + ' L'),
      SliderRow('Tank capacity', { min: 20, max: 120, step: 1, value: fs.tank, onInput: (v) => { fs.tank = v; recalc(); } }, (v) => v + ' L'),
      SliderRow('Safety margin', { min: 0, max: 3, step: 0.5, value: fs.margin, onInput: (v) => { fs.margin = v; recalc(); } }, (v) => v + ' laps'),
      out,
    );
    const seg = Seg([{ id: 'std', label: 'Standard', icon: 'grid' }, { id: 'fuel', label: 'Fuel strategy', icon: 'fuel' }], mode, (v) => { mode = v; keys.classList.toggle('hidden', v !== 'std'); disp.classList.toggle('hidden', v !== 'std'); fuel.classList.toggle('hidden', v !== 'fuel'); }, 'block');
    fuel.classList.add('hidden');
    root.append(h('div.calc-wrap', seg, disp, keys, fuel));
    upd(); recalc();
  },
});

/* ================================= Notes ================================= */
OS.register({
  id: 'notes', name: 'Notes', category: 'Productivity', version: '1.1.0', baseVersion: '1.0.4', size: 4, rating: 4.5, dev: 'Frontier Systems',
  icon: { bg: ['#ffd84a', '#f5b400'] },
  desc: 'Quick notes for setups, track tips and strategy. Pin, colour and search your notes.',
  create(ctx) {
    const root = ctx.root; root.classList.add('notes');
    const COLORS = ['#2a2e36', '#5a3a12', '#123a2c', '#122d4a', '#3e1a3e', '#4a1420'];
    let notes = Store.get('notes.list', null);
    if (!notes) notes = [
      { id: uid(), title: 'Canyon Run setup', text: 'Soften rear ARB by 2 clicks.\nBrake bias 56%.\nAero 4 / 7 — the long straight wants less wing.', color: COLORS[2], pinned: true, t: Date.now() - 864e5 },
      { id: uid(), title: 'Frost Ring', text: 'Wet tyres until lap 3, track dries fast after.\nT7 apex is later than it looks.', color: COLORS[3], pinned: false, t: Date.now() - 3 * 864e5 },
    ];
    let q = '', sel = notes[0]?.id || null;
    const save = () => Store.set('notes.list', notes);
    const list = h('div.nt-list.scroll'), edit = h('div.nt-edit');
    const search = h('input', { placeholder: 'Search notes' });
    const add = h('button.btn.primary', { html: icon('plus') + 'New' });
    root.append(h('div.nt-side', h('div.row', h('div.h1.grow', 'Notes'), add), h('div.field', { html: icon('search') }, search), list), edit);
    search.oninput = () => { q = search.value.toLowerCase(); renderList(); };
    add.onclick = () => { const n = { id: uid(), title: '', text: '', color: COLORS[0], pinned: false, t: Date.now() }; notes.unshift(n); sel = n.id; save(); renderList(); renderEdit(); $(edit, 'input')?.focus(); };
    const renderList = () => {
      list.innerHTML = '';
      const vis = notes.filter((n) => !q || (n.title + n.text).toLowerCase().includes(q)).sort((a, b) => (b.pinned - a.pinned) || b.t - a.t);
      if (!vis.length) list.append(h('div.dim', q ? 'No matches.' : 'No notes yet.'));
      vis.forEach((n) => {
        const c = h('div.nt-item' + (n.id === sel ? '.on' : ''), { style: { '--c': n.color }, html: `<div class="row"><b class="grow ellipsis">${esc(n.title || 'Untitled')}</b>${n.pinned ? icon('pin') : ''}</div><div class="dim nt-prev">${esc(n.text.slice(0, 120) || 'Empty note')}</div><div class="faint">${timeAgo(n.t)}</div>` });
        c.onclick = () => { sel = n.id; renderList(); renderEdit(); };
        list.append(c);
      });
    };
    const renderEdit = () => {
      edit.innerHTML = '';
      const n = notes.find((x) => x.id === sel);
      if (!n) { edit.append(h('div.nt-empty.dim', { html: icon('edit') + '<div>Select or create a note</div>' })); return; }
      edit.style.setProperty('--c', n.color);
      const title = h('input.nt-title', { placeholder: 'Title', value: n.title });
      const text = h('textarea.nt-text', { placeholder: 'Write something…' }); text.value = n.text;
      const touch = () => { n.t = Date.now(); save(); renderList(); };
      title.oninput = () => { n.title = title.value; touch(); };
      text.oninput = () => { n.text = text.value; touch(); };
      const colors = h('div.row.nt-colors');
      COLORS.forEach((c) => { const b = h('button.swatch' + (c === n.color ? '.on' : ''), { style: { background: c } }); b.onclick = () => { n.color = c; save(); renderList(); renderEdit(); }; colors.append(b); });
      const pin = h('button.icon-btn' + (n.pinned ? '.on' : ''), { html: icon('pin'), title: 'Pin' }); pin.onclick = () => { n.pinned = !n.pinned; save(); renderList(); renderEdit(); };
      const share = h('button.icon-btn', { html: icon('share'), title: 'Share to Feed' }); share.onclick = () => { Feed.post?.(`${n.title ? n.title + ' — ' : ''}${n.text.slice(0, 200)}`); toast('Shared to Feed'); };
      const del = h('button.icon-btn', { html: icon('trash'), title: 'Delete' });
      del.onclick = async () => { if (await dialog({ title: 'Delete note?', buttons: [{ id: 'n', label: 'Cancel' }, { id: 'y', label: 'Delete', danger: true }] }) === 'y') { notes = notes.filter((x) => x !== n); sel = notes[0]?.id || null; save(); renderList(); renderEdit(); } };
      edit.append(h('div.row.nt-bar', colors, h('div.spacer'), pin, share, del), title, text);
    };
    save(); renderList(); renderEdit();
  },
});
