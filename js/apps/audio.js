// Audio — vehicle sound (not music): engine profiles synthesised in real time, exhaust/intake/turbo mix,
// pops & bangs, cabin perspective, active sound design, horn and pedestrian warning (AVAS).
import { OS } from '../core/os.js';
import { Store } from '../core/store.js';
import { h, el, esc, $, $$, fitCanvas, clamp, lerp, Loop, rnd } from '../core/util.js';
import { icon } from '../core/icons.js';
import { SliderRow, Seg, Switch, toast } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Vehicle } from '../core/vehicle.js';

export const PROFILES = [
  { id: 'v8', name: 'V8 Muscle', sub: 'Cross-plane burble', cyl: 8, uneven: 0.55, lump: 0.35, rasp: 0.45, cutoff: 1800, drive: 3, color: '#ff6a1a' },
  { id: 'v12', name: 'V12 Symphony', sub: 'Silky, high-revving', cyl: 12, uneven: 0.04, lump: 0.04, rasp: 0.3, cutoff: 3400, drive: 1.6, color: '#e8b04a' },
  { id: 'flat6', name: 'Flat-6 Boxer', sub: 'Metallic howl', cyl: 6, uneven: 0.18, lump: 0.12, rasp: 0.6, cutoff: 2600, drive: 2.4, color: '#22d3ee' },
  { id: 'i4t', name: 'I4 Turbo', sub: 'Spool & flutter', cyl: 4, uneven: 0.1, lump: 0.08, rasp: 0.55, cutoff: 2200, drive: 2.8, turbo: true, color: '#3dffa8' },
  { id: 'rotary', name: 'Twin Rotor', sub: 'Brap-brap buzz', cyl: 6, uneven: 0.0, lump: 0.02, rasp: 0.75, cutoff: 3000, drive: 4, square: true, color: '#ff4d8d' },
  { id: 'ev', name: 'EV Hyperdrive', sub: 'Turbine-like whine', ev: true, color: '#8b5cf6' },
];
const HORNS = [{ id: 'dual', name: 'Classic dual', f: [420, 500] }, { id: 'sport', name: 'Sport', f: [560, 700] }, { id: 'truck', name: 'Air horn', f: [220, 277, 330] }, { id: 'retro', name: 'Retro', f: [330, 392] }];

class EngineSynth {
  constructor() { this.on = false; }
  start(profile, mix) {
    const c = Sound.ctx; if (!c) return;
    this.stop();
    this.p = profile; this.mix = mix; this.on = true;
    const out = this.out = c.createGain(); out.gain.value = 0; out.connect(Sound.bus('vehicle'));
    out.gain.setTargetAtTime(1, c.currentTime, 0.2);
    this.cabin = c.createBiquadFilter(); this.cabin.type = 'lowpass'; this.cabin.frequency.value = 9000; this.cabin.connect(out);
    const n = [];
    const osc = (type, f) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.start(); n.push(o); return o; };
    const gain = (v) => { const g = c.createGain(); g.gain.value = v; n.push(g); return g; };
    if (profile.ev) {
      this.m1 = osc('sine', 200); this.m2 = osc('triangle', 400); this.m3 = osc('sine', 1300);
      this.g1 = gain(0.12); this.g2 = gain(0.05); this.g3 = gain(0.015);
      this.m1.connect(this.g1); this.m2.connect(this.g2); this.m3.connect(this.g3);
      [this.g1, this.g2, this.g3].forEach((g) => g.connect(this.cabin));
    } else {
      const shaper = c.createWaveShaper(); const k = profile.drive * 10; const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x)); } shaper.curve = curve; n.push(shaper);
      this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 1.2; n.push(this.lp);
      this.fire = osc(profile.square ? 'square' : 'sawtooth', 40);
      this.subO = osc('square', 20);
      this.intake = osc('sawtooth', 80);
      this.gFire = gain(0.22); this.gSub = gain(profile.uneven * 0.25); this.gIntake = gain(0.04);
      this.fire.connect(this.gFire); this.subO.connect(this.gSub); this.intake.connect(this.gIntake);
      // lumpy idle amplitude modulation
      this.lfo = osc('sine', 8); this.lfoG = gain(profile.lump * 0.15); this.lfo.connect(this.lfoG);
      this.amp = gain(0.8); this.lfoG.connect(this.amp.gain);
      [this.gFire, this.gSub].forEach((g) => g.connect(shaper)); shaper.connect(this.lp); this.gIntake.connect(this.lp);
      this.lp.connect(this.amp); this.exhaust = gain(1); this.amp.connect(this.exhaust); this.exhaust.connect(this.cabin);
      // exhaust rasp (noise)
      const ns = c.createBufferSource(); ns.buffer = Sound.noiseBuffer(); ns.loop = true; ns.start(); n.push(ns);
      this.bp = c.createBiquadFilter(); this.bp.type = 'bandpass'; this.bp.Q.value = 2; n.push(this.bp);
      this.gRasp = gain(0); ns.connect(this.bp); this.bp.connect(this.gRasp); this.gRasp.connect(this.cabin);
      if (profile.turbo) { this.turbo = osc('sine', 2000); this.gTurbo = gain(0); this.turbo.connect(this.gTurbo); this.gTurbo.connect(this.cabin); }
    }
    // road / wind
    const rn = c.createBufferSource(); rn.buffer = Sound.noiseBuffer(); rn.loop = true; rn.start(); n.push(rn);
    this.road = c.createBiquadFilter(); this.road.type = 'lowpass'; this.road.frequency.value = 300; n.push(this.road);
    this.gRoad = gain(0); rn.connect(this.road); this.road.connect(this.gRoad); this.gRoad.connect(out);
    this.wind = c.createBiquadFilter(); this.wind.type = 'bandpass'; this.wind.frequency.value = 900; this.wind.Q.value = 0.5; n.push(this.wind);
    this.gWind = gain(0); rn.connect(this.wind); this.wind.connect(this.gWind); this.gWind.connect(out);
    this.nodes = n; this.lastThrottle = 0;
  }
  update(rpm, throttle, speed = 0) {
    if (!this.on) return;
    const c = Sound.ctx, t = c.currentTime, p = this.p, m = this.mix;
    const tc = 0.03;
    if (p.ev) {
      const f = 120 + rpm * 0.09;
      this.m1.frequency.setTargetAtTime(f, t, tc); this.m2.frequency.setTargetAtTime(f * 2.01, t, tc); this.m3.frequency.setTargetAtTime(f * 6.3, t, tc);
      this.g1.gain.setTargetAtTime((0.05 + throttle * 0.12) * m.engine, t, tc); this.g2.gain.setTargetAtTime((0.02 + throttle * 0.06) * m.engine, t, tc); this.g3.gain.setTargetAtTime((0.005 + throttle * 0.02) * m.engine * (m.asd === 'enhanced' ? 2 : 1), t, tc);
    } else {
      const f0 = rpm / 60 * p.cyl / 2;
      this.fire.frequency.setTargetAtTime(f0, t, tc); this.subO.frequency.setTargetAtTime(f0 / 2, t, tc); this.intake.frequency.setTargetAtTime(f0 * 2, t, tc);
      this.lfo.frequency.setTargetAtTime(Math.max(2, f0 / 4), t, tc);
      const asd = m.asd === 'enhanced' ? 1.6 : m.asd === 'off' ? 0.7 : 1;
      this.gFire.gain.setTargetAtTime((0.12 + throttle * 0.16) * m.engine * asd, t, tc);
      this.gSub.gain.setTargetAtTime(p.uneven * 0.25 * m.engine * asd, t, tc);
      this.gIntake.gain.setTargetAtTime((0.01 + throttle * 0.06) * m.intake, t, tc);
      this.lp.frequency.setTargetAtTime(p.cutoff * (0.35 + throttle * 0.9) * (0.6 + m.exhaust * 0.6), t, tc);
      this.exhaust.gain.setTargetAtTime(0.5 + m.exhaust * 0.7, t, tc);
      this.bp.frequency.setTargetAtTime(Math.min(6000, f0 * 3), t, tc);
      this.gRasp.gain.setTargetAtTime(p.rasp * (0.01 + throttle * 0.08) * m.exhaust, t, tc);
      if (this.turbo) { const boost = clamp((rpm - 2200) / 4000, 0, 1) * throttle; this.turbo.frequency.setTargetAtTime(1500 + boost * 3500, t, 0.15); this.gTurbo.gain.setTargetAtTime(boost * 0.03 * m.turbo, t, 0.1); }
      // throttle lift: blow-off + pops
      if (this.lastThrottle > 0.6 && throttle < 0.2 && rpm > 4000) { if (p.turbo && m.turbo > 0) this.burst(0.25, 3500, 0.12 * m.turbo, 1); if (m.pops) this.pops(rpm); }
    }
    this.gRoad.gain.setTargetAtTime(Math.min(0.12, speed / 1500) * m.road, t, 0.2);
    this.gWind.gain.setTargetAtTime(Math.min(0.08, (speed / 300) ** 2 * 0.08) * m.wind, t, 0.2);
    this.cabin.frequency.setTargetAtTime({ exterior: 9000, interior: 1400, helmet: 2600 }[m.perspective], t, 0.1);
    this.lastThrottle = throttle;
  }
  burst(dur, freq, vol, q = 3) {
    const c = Sound.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = Sound.noiseBuffer();
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.cabin); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  pops(rpm) { const n = 2 + Math.floor(Math.random() * 5); for (let i = 0; i < n; i++) setTimeout(() => this.on && this.burst(0.06 + Math.random() * 0.05, 300 + Math.random() * 500, 0.5 * this.mix.popsLevel, 1.2), 60 + i * rnd(50, 140)); }
  stop() {
    if (!this.on) return; this.on = false;
    const c = Sound.ctx, out = this.out, nodes = this.nodes;
    out.gain.setTargetAtTime(0, c.currentTime, 0.08);
    setTimeout(() => { nodes.forEach((n) => { try { n.stop?.(); } catch {} try { n.disconnect(); } catch {} }); out.disconnect(); }, 400);
  }
}

function horn(hornId) {
  const c = Sound.ctx; if (!c) return;
  const hd = HORNS.find((x) => x.id === hornId) || HORNS[0];
  const t = c.currentTime, g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.02); g.gain.setValueAtTime(0.12, t + 0.5); g.gain.linearRampToValueAtTime(0, t + 0.6);
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400; f.connect(g); g.connect(Sound.bus('vehicle'));
  hd.f.forEach((fr) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(f); o.start(t); o.stop(t + 0.65); });
}

OS.register({
  id: 'audio', name: 'Audio', category: 'Vehicle', version: '1.2.0', size: 24, rating: 4.6, dev: 'Frontier Motorsport',
  icon: { bg: ['#ff9a4a', '#ff4d1f'] },
  desc: 'Vehicle sound studio: real-time engine synthesis with six profiles, exhaust/intake/turbo mix, pops & bangs, cabin perspective, active sound design, horn and AVAS.',
  create(ctx) {
    const root = ctx.root; root.classList.add('audio');
    const def = { profile: 'v8', engine: 0.8, exhaust: 0.7, intake: 0.5, turbo: 0.7, road: 0.5, wind: 0.5, pops: true, popsLevel: 0.6, perspective: 'exterior', asd: 'natural', idle: 900, horn: 'dual', avas: true, linked: false, background: false };
    const st = { ...def, ...Store.get('audio.state', {}) };
    const save = () => Store.set('audio.state', st);
    const synth = new EngineSynth();
    let running = false, rpm = st.idle, throttle = 0, pedal = 0, limiterCut = 0;
    const prof = () => PROFILES.find((p) => p.id === st.profile);

    const left = h('div.au-left.scroll'), center = h('div.au-center'), right = h('div.au-right.scroll');
    root.append(left, center, right);

    // ---- profiles ----
    const renderProfiles = () => {
      left.innerHTML = '';
      left.append(h('div.h2', 'Engine sound'), h('div.dim', 'Synthesised in real time from the engine model.'));
      PROFILES.forEach((p) => {
        const c = h('button.au-prof' + (st.profile === p.id ? '.on' : ''), { html: `<div class="au-wave" style="--c:${p.color}">${waveSvg(p)}</div><div class="grow"><b>${p.name}</b><span>${p.sub}</span></div>${st.profile === p.id ? icon('check') : ''}` });
        c.onclick = () => { st.profile = p.id; save(); Sound.tick(); renderProfiles(); if (running) synth.start(prof(), st); };
        left.append(c);
      });
    };

    // ---- center: tach + controls ----
    const tach = h('canvas.au-tach');
    const startBtn = h('button.au-start');
    const pedalEl = h('div.au-pedal', { html: `<div class="au-pedal-fill"></div><span>HOLD TO REV</span>` });
    const hornBtn = h('button.btn.lg', { html: icon('horn') + 'Horn' });
    hornBtn.onclick = () => horn(st.horn);
    const linkRow = h('div.au-link', h('div.grow', h('b', 'Link to vehicle'), h('div.dim', 'Follow live RPM & speed from the drive (e.g. Navigation)')), Switch(st.linked, (v) => { st.linked = v; save(); }));
    center.append(h('div.au-stage.hud-frame', tach, startBtn), h('div.row', pedalEl, hornBtn), linkRow);
    const renderStart = () => { startBtn.innerHTML = `<span>${running ? 'ENGINE' : 'ENGINE'}</span><b>${running ? 'STOP' : 'START'}</b>`; startBtn.classList.toggle('on', running); };
    startBtn.onclick = () => { running = !running; if (running) { Sound.ctx; synth.start(prof(), st); rpm = 2600; Sound.blip('vehicle', 90, 0.4, 'sawtooth', 0.15, 40); } else synth.stop(); renderStart(); };
    renderStart();
    const press = (v) => { pedal = v; pedalEl.classList.toggle('on', !!v); };
    pedalEl.addEventListener('pointerdown', (e) => { if (!running) startBtn.click(); press(1); pedalEl.setPointerCapture(e.pointerId); });
    pedalEl.addEventListener('pointerup', () => press(0)); pedalEl.addEventListener('pointercancel', () => press(0));
    const kd = (e) => { if (ctx.visible && (e.key === 'ArrowUp' || e.key === 'w')) { if (!running) startBtn.click(); press(1); } if (ctx.visible && e.key === 'h') horn(st.horn); };
    const ku = (e) => { if (e.key === 'ArrowUp' || e.key === 'w') press(0); };
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    ctx.own(() => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); });

    // ---- right: mixer ----
    const pct = (v) => Math.round(v * 100) + '%';
    const sl = (label, key) => SliderRow(label, { min: 0, max: 1, step: 0.01, value: st[key], onInput: (v) => { st[key] = v; save(); } }, pct);
    right.append(
      h('div.h2', 'Sound mix'),
      h('div.card.col', sl('Engine', 'engine'), sl('Exhaust', 'exhaust'), sl('Intake', 'intake'), sl('Turbo & blow-off', 'turbo'), sl('Road & tyres', 'road'), sl('Wind', 'wind')),
      h('div.cap', 'Perspective'), Seg([{ id: 'exterior', label: 'Exterior' }, { id: 'interior', label: 'Cabin' }, { id: 'helmet', label: 'Helmet' }], st.perspective, (v) => { st.perspective = v; save(); }, 'block'),
      h('div.cap', 'Active sound design'), Seg([{ id: 'off', label: 'Off' }, { id: 'natural', label: 'Natural' }, { id: 'enhanced', label: 'Enhanced' }], st.asd, (v) => { st.asd = v; save(); }, 'block'),
      h('div.card.col', h('div.row', h('div.grow', h('b', 'Pops & bangs'), h('div.dim', 'Overrun crackle on throttle lift')), Switch(st.pops, (v) => { st.pops = v; save(); })), SliderRow('Intensity', { min: 0.1, max: 1, step: 0.05, value: st.popsLevel, onInput: (v) => { st.popsLevel = v; save(); } }, pct)),
      h('div.card.col', SliderRow('Idle RPM', { min: 650, max: 1400, step: 10, value: st.idle, onInput: (v) => { st.idle = v; save(); } }, (v) => v + ' rpm'), h('div.dim', `Rev limiter ${Vehicle.config.engine.limiter} rpm (set in Configurator)`)),
      h('div.cap', 'Horn'), Seg(HORNS.map((x) => ({ id: x.id, label: x.name })), st.horn, (v) => { st.horn = v; save(); horn(v); }, 'block'),
      h('div.card.row', h('div.grow', h('b', 'Pedestrian warning (AVAS)'), h('div.dim', 'Low-speed exterior tone for EV profile')), Switch(st.avas, (v) => { st.avas = v; save(); })),
      h('div.card.row', h('div.grow', h('b', 'Keep running in background'), h('div.dim', 'Engine audio continues when you leave the app')), Switch(st.background, (v) => { st.background = v; save(); })),
    );

    // ---- simulation loop ----
    function drawTach() {
      const { w, h: H, ratio } = fitCanvas(tach); const g = tach.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, H);
      const cx = w / 2, cy = H / 2 + 20, R = Math.min(w, H) / 2 - 30;
      const lim = Vehicle.config.engine.limiter, max = Math.ceil(lim / 1000 + 1) * 1000;
      const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, A = (r) => a0 + (r / max) * (a1 - a0);
      const acc = getComputedStyle(document.getElementById('device')).getPropertyValue('--accent').trim();
      g.lineCap = 'round';
      g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 18; g.beginPath(); g.arc(cx, cy, R, a0, a1); g.stroke();
      g.strokeStyle = 'rgba(255,59,78,.35)'; g.beginPath(); g.arc(cx, cy, R, A(lim * 0.92), a1); g.stroke();
      const grd = g.createLinearGradient(cx - R, 0, cx + R, 0); grd.addColorStop(0, '#2ee6d6'); grd.addColorStop(0.7, acc); grd.addColorStop(1, '#ff3b4e');
      g.strokeStyle = grd; g.shadowColor = acc; g.shadowBlur = 20; g.beginPath(); g.arc(cx, cy, R, a0, A(rpm)); g.stroke(); g.shadowBlur = 0;
      g.fillStyle = 'rgba(255,255,255,.7)'; g.font = '600 20px Rajdhani'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let r = 0; r <= max; r += 500) { const a = A(r), big = r % 1000 === 0; g.strokeStyle = r >= lim * 0.92 ? '#ff3b4e' : 'rgba(255,255,255,.5)'; g.lineWidth = big ? 3 : 1.5; g.beginPath(); g.moveTo(cx + Math.cos(a) * (R - 26), cy + Math.sin(a) * (R - 26)); g.lineTo(cx + Math.cos(a) * (R - (big ? 42 : 34)), cy + Math.sin(a) * (R - (big ? 42 : 34))); g.stroke(); if (big) g.fillText(r / 1000, cx + Math.cos(a) * (R - 62), cy + Math.sin(a) * (R - 62)); }
      g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(A(rpm)) * (R - 20), cy + Math.sin(A(rpm)) * (R - 20)); g.stroke();
      g.fillStyle = '#fff'; g.font = '600 74px Rajdhani'; g.fillText(Math.round(rpm), cx, cy + R * 0.42);
      g.fillStyle = 'rgba(255,255,255,.5)'; g.font = '600 18px Rajdhani'; g.fillText('RPM', cx, cy + R * 0.42 + 46);
      g.fillStyle = prof().color; g.font = '600 22px Rajdhani'; g.fillText(prof().name.toUpperCase(), cx, cy - R * 0.32);
      if (limiterCut > 0) { g.fillStyle = '#ff3b4e'; g.font = '700 22px Rajdhani'; g.fillText('LIMITER', cx, cy - R * 0.18); }
    }
    let avasT = 0;
    const loop = (dt) => {
      const visible = ctx.visible;
      if (!visible && !(running && st.background)) { if (running && !st.background) { synth.stop(); running = false; renderStart(); } return; }
      const lim = Vehicle.config.engine.limiter;
      let speed = 0;
      if (st.linked) { rpm = lerp(rpm, Vehicle.s.rpm, 0.2); throttle = lerp(throttle, Vehicle.s.throttle, 0.2); speed = Vehicle.s.speed; }
      else if (running) {
        throttle = lerp(throttle, pedal, dt * 10);
        const resp = { soft: 0.6, linear: 1, sharp: 1.5 }[Vehicle.config.engine.response] || 1;
        if (limiterCut > 0) { limiterCut -= dt; rpm -= 4000 * dt; }
        else rpm += (throttle * 11000 * resp - (1 - throttle) * 4200) * dt;
        if (rpm >= lim) { rpm = lim; limiterCut = 0.06; if (st.pops && Math.random() < 0.3) synth.burst(0.04, 600, 0.3 * st.popsLevel, 1); }
        rpm = clamp(rpm, st.idle + Math.sin(performance.now() / 120) * 15, lim);
      } else { rpm = lerp(rpm, 0, dt * 3); throttle = 0; }
      synth.update(rpm, limiterCut > 0 ? 0 : throttle, speed);
      if (st.avas && running && prof().ev && speed < 25) { avasT -= dt; if (avasT <= 0) { avasT = 1.2; Sound.blip('vehicle', 520, 0.5, 'sine', 0.02, 60); } }
      if (visible) { drawTach(); $(pedalEl, '.au-pedal-fill').style.height = throttle * 100 + '%'; }
    };
    const rm = Loop.add(loop);
    ctx.own(() => { Loop.remove(rm); synth.stop(); });
    renderProfiles();
    return { onResume() { renderProfiles(); } };
  },
});

function waveSvg(p) {
  const pts = [];
  for (let i = 0; i <= 60; i++) { const x = i / 60 * 100; let y; if (p.ev) y = Math.sin(i / 3) * 10; else { const ph = (i * (p.cyl / 4)) % 6; y = (ph < 1 ? -18 : ph < 2 ? 12 : -4 + Math.sin(i) * 4) * (1 - p.uneven * 0.5 * (i % 2)); } pts.push(`${x},${30 + y}`); }
  return `<svg viewBox="0 0 100 60" preserveAspectRatio="none"><polyline points="${pts.join(' ')}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/></svg>`;
}
