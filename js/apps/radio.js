// Radio — voice comms with other players (team / squad / pit / lobby / race control). Not broadcast radio.
// Push-to-talk, open mic or voice-activated; per-member volume & mute; transcript; quick messages.
import { OS } from '../core/os.js';
import { h, el, esc, $, $$, fitCanvas, timeAgo, Loop } from '../core/util.js';
import { icon } from '../core/icons.js';
import { Seg, Switch, SliderRow, avatar, contextMenu, sheet, toast } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Comms, QUICK } from '../services/comms.js';

OS.register({
  id: 'radio', name: 'Radio', category: 'Communication', version: '2.0.3', size: 16, rating: 4.7, dev: 'Frontier Systems',
  icon: { bg: ['#3a3f4a', '#1a1d23'] },
  desc: 'Team voice comms: push-to-talk, open mic or voice activation across team, squad, pit crew, lobby and race-control channels, with live transcripts and quick messages.',
  permissions: 'Microphone',
  create(ctx) {
    const root = ctx.root; root.classList.add('radio');
    const left = h('div.rd-left'), center = h('div.rd-center'), right = h('div.rd-right');
    root.append(left, center, right);

    /* ---------- channels ---------- */
    const chList = h('div.rd-channels.scroll');
    left.append(h('div.row', h('div.h2.grow', 'Channels'), h('span.tag', { id: 'rd-unread' })), chList);
    const renderChannels = () => {
      chList.innerHTML = '';
      for (const c of Comms.channels) {
        const on = c.id === Comms.current;
        const sp = Comms.speaking && Comms.speaking.ch === c.id;
        const b = h('button.rd-ch' + (on ? '.on' : '') + (sp ? '.rx' : ''));
        b.innerHTML = `<div class="rd-freq num">${c.freq}<small>MHz</small></div><div class="grow"><b>${esc(c.name)}</b><span>${esc(c.desc)} · ${c.members.filter((m) => m.online).length} online</span></div>${c.listenOnly ? `<span class="tag">RX only</span>` : ''}`;
        const mon = h('button.icon-btn.ghost.sm' + (c.monitor ? '.on' : ''), { html: icon(c.monitor ? 'volume' : 'mute'), title: 'Monitor in background' });
        mon.onclick = (e) => { e.stopPropagation(); c.monitor = !c.monitor; Sound.tick(); toast(`${c.name}: ${c.monitor ? 'monitoring' : 'not monitored'}`); renderChannels(); };
        if (!on) b.append(mon);
        b.onclick = () => { if (!on) { Comms.setChannel(c.id); Comms.unread = 0; } };
        chList.append(b);
      }
      const u = $(left, '#rd-unread'); u.textContent = Comms.unread ? `${Comms.unread} new` : ''; u.classList.toggle('hidden', !Comms.unread);
    };

    /* ---------- center: dial + PTT + members ---------- */
    const dial = h('canvas.rd-dial');
    const chName = h('div.h1'), chSub = h('div.dim');
    const ptt = h('button.rd-ptt', { html: `<div class="rd-ring"></div><div class="rd-ptt-in">${icon('mic')}<b>PUSH TO TALK</b><span>or hold Space</span></div>` });
    const status = h('div.rd-status');
    const modeSeg = Seg([{ id: 'ptt', label: 'Push to talk' }, { id: 'open', label: 'Open mic' }, { id: 'vox', label: 'Voice activated' }], Comms.mode, (v) => { if (Comms.transmitting) Comms.stopTx(); Comms.set('mode', v); });
    const muteBtn = h('button.icon-btn.lg'), deafBtn = h('button.icon-btn.lg'), setBtn = h('button.icon-btn.lg', { html: icon('sliders') });
    muteBtn.onclick = () => { Sound.tick(); if (Comms.transmitting) Comms.stopTx(); Comms.set('micMuted', !Comms.micMuted); };
    deafBtn.onclick = () => { Sound.tick(); Comms.set('deafened', !Comms.deafened); };
    setBtn.onclick = () => openSettings();
    const members = h('div.rd-members');
    center.append(
      h('div.rd-head', h('div.grow', chName, chSub), muteBtn, deafBtn, setBtn),
      h('div.rd-mid', h('div.rd-dialwrap.hud-frame', dial), h('div.rd-pttwrap', ptt, status, modeSeg)),
      h('div.cap', 'Members'), members,
    );

    const tx = (on) => {
      if (Comms.mode === 'ptt') { if (on) Comms.startTx().then((ok) => { if (!ok) { Sound.error(); toast(Comms.micMuted ? 'Microphone is muted' : 'This channel is listen-only'); } }); else Comms.stopTx(); }
    };
    ptt.addEventListener('pointerdown', (e) => {
      if (Comms.mode === 'ptt') { ptt.setPointerCapture(e.pointerId); tx(true); }
      else { if (Comms.transmitting) Comms.stopTx(); else Comms.startTx().then((ok) => { if (!ok) { Sound.error(); toast(Comms.micMuted ? 'Microphone is muted' : 'This channel is listen-only'); } }); }
    });
    ptt.addEventListener('pointerup', () => tx(false)); ptt.addEventListener('pointercancel', () => tx(false));
    let spaceDown = false;
    const kd = (e) => { if (e.code === 'Space' && ctx.visible && !e.target.closest('input,textarea') && !spaceDown) { spaceDown = true; e.preventDefault(); tx(true); } };
    const ku = (e) => { if (e.code === 'Space' && spaceDown) { spaceDown = false; tx(false); } };
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    ctx.own(() => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); });

    const renderCenter = () => {
      const c = Comms.channel();
      chName.textContent = c.name;
      chSub.textContent = `${c.freq} MHz · ${c.desc}${c.listenOnly ? ' · listen only' : ''}`;
      muteBtn.innerHTML = icon(Comms.micMuted ? 'micoff' : 'mic'); muteBtn.classList.toggle('on', Comms.micMuted); muteBtn.title = 'Mute microphone';
      deafBtn.innerHTML = icon(Comms.deafened ? 'mute' : 'headset'); deafBtn.classList.toggle('on', Comms.deafened); deafBtn.title = 'Deafen';
      ptt.classList.toggle('tx', Comms.transmitting);
      ptt.classList.toggle('disabled', !!(c.listenOnly || Comms.micMuted));
      $(ptt, 'b').textContent = Comms.transmitting ? 'TRANSMITTING' : Comms.mode === 'ptt' ? 'PUSH TO TALK' : Comms.mode === 'open' ? 'TAP TO OPEN MIC' : 'TAP TO ARM VOX';
      $(ptt, 'span').textContent = Comms.mode === 'ptt' ? 'or hold Space' : Comms.transmitting ? 'tap again to close' : '';
      modeSeg.set?.(Comms.mode);
      const sp = Comms.speaking && Comms.speaking.ch === c.id ? Comms.speaking.member : null;
      status.innerHTML = Comms.transmitting ? `<span class="tag live">TX</span> You are live on ${esc(c.name)}` : sp ? `<span class="tag ok">RX</span> ${esc(sp.name)} is speaking` : Comms.deafened ? `<span class="tag">DEAF</span> Incoming audio muted` : `<span class="tag">IDLE</span> Channel clear`;
      members.innerHTML = '';
      const me = h('div.rd-mem.me' + (Comms.transmitting ? '.speaking' : ''));
      me.append(avatar('You', 64), h('div.grow', h('b', 'You'), h('span', Comms.micMuted ? 'Muted' : Comms.mode.toUpperCase())));
      members.append(me);
      for (const m of c.members) {
        const d = h('div.rd-mem' + (m.speaking ? '.speaking' : '') + (m.online ? '' : '.off') + (m.muted ? '.muted' : ''));
        d.append(avatar(m.name, 64), h('div.grow', h('b.ellipsis', m.name), h('span', m.online ? (m.muted ? 'Muted by you' : m.role) : 'Offline')));
        if (m.muted) d.append(el(icon('mute', 'rd-mut')));
        d.onclick = () => memberSheet(m);
        members.append(d);
      }
    };
    const memberSheet = (m) => {
      const body = h('div.col');
      body.append(
        h('div.row', avatar(m.name, 80), h('div', h('div.h2', m.name), h('div.dim', `${m.role} · ${m.online ? 'Online' : 'Offline'}`))),
        SliderRow('Volume', { min: 0, max: 2, step: 0.05, value: m.vol, onInput: (v) => (m.vol = v) }, (v) => Math.round(v * 100) + '%'),
        h('div.card.flat.row', h('div.grow.h3', 'Mute for me'), Switch(m.muted, (v) => { m.muted = v; renderCenter(); })),
        h('div.row', h('button.btn.grow', { html: icon('comment') + 'Whisper', onclick: () => { Comms.sendText(`@${m.name} `, 'text'); toast(`Whisper sent to ${m.name}`); } }), h('button.btn.grow', { html: icon('flag') + 'Report', onclick: () => toast('Report submitted') })),
      );
      sheet(body, { title: 'Member' });
    };
    const openSettings = () => {
      const body = h('div.col');
      body.append(
        SliderRow('Mic gain', { min: 0, max: 1.5, step: 0.05, value: Comms.micGain, onInput: (v) => Comms.set('micGain', v) }, (v) => Math.round(v * 100) + '%'),
        h('div.card.flat.row', h('div.grow', h('b', 'Noise suppression'), h('div.dim', 'Filter engine & wind noise from your mic')), Switch(Comms.noiseSuppression, (v) => Comms.set('noiseSuppression', v))),
        h('div.card.flat.row', h('div.grow', h('b', 'Roger beep'), h('div.dim', 'Squelch tone when you key and release')), Switch(Comms.roger, (v) => Comms.set('roger', v))),
        h('div.card.flat.row', h('div.grow', h('b', 'Comms volume'), h('div.dim', 'System comms bus — change in Settings › Sound')), h('button.btn', { onclick: () => OS.launch('settings', { page: 'sound' }) }, 'Open')),
      );
      sheet(body, { title: 'Comms settings' });
    };

    // dial: frequency scale with needle + live level meter (styled after the radio app icon)
    let lvl = 0, dialPos = parseFloat(Comms.channel()?.freq) || 120;
    const drawDial = (dt) => {
      const { w, h: H, ratio } = fitCanvas(dial); const g = dial.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, H);
      const acc = getComputedStyle(document.getElementById('device')).getPropertyValue('--accent').trim();
      const c = Comms.channel(), f = parseFloat(c.freq);
      dialPos += (f - dialPos) * Math.min(1, dt * 6);
      const span = 60, x0 = w / 2 - (dialPos - 90) / span * w;
      g.font = '600 18px Rajdhani'; g.textAlign = 'center'; g.textBaseline = 'top';
      for (let v = 90; v <= 160; v += 0.5) {
        const x = w / 2 + (v - dialPos) / span * w; if (x < 0 || x > w) continue;
        const big = v % 5 === 0;
        g.strokeStyle = big ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.25)'; g.lineWidth = big ? 2 : 1;
        g.beginPath(); g.moveTo(x, 40); g.lineTo(x, big ? 74 : 60); g.stroke();
        if (big) { g.fillStyle = 'rgba(255,255,255,.6)'; g.fillText(v, x, 82); }
      }
      for (const ch of Comms.channels) { const x = w / 2 + (parseFloat(ch.freq) - dialPos) / span * w; g.fillStyle = ch.id === c.id ? acc : 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(x, 28, 5, 0, 7); g.fill(); }
      g.strokeStyle = '#ff3b4e'; g.lineWidth = 3; g.shadowColor = '#ff3b4e'; g.shadowBlur = 12; g.beginPath(); g.moveTo(w / 2, 14); g.lineTo(w / 2, 104); g.stroke(); g.shadowBlur = 0;
      // readout
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.fillStyle = '#fff'; g.font = '600 76px Rajdhani'; g.fillText((Math.abs(f - dialPos) < 0.05 ? f : dialPos).toFixed(2), w / 2, 200);
      g.fillStyle = acc; g.font = '700 18px Rajdhani'; g.fillText(`MHz · ${c.name.toUpperCase()}`, w / 2, 230);
      // level bars
      const sp = Comms.speaking && Comms.speaking.ch === c.id;
      const target = Comms.transmitting ? Comms.level : sp ? 0.35 + Math.random() * 0.5 : 0.02;
      lvl += (target - lvl) * Math.min(1, dt * 14);
      const n = 40, bw = (w - 40) / n;
      for (let i = 0; i < n; i++) {
        const hgt = Math.max(3, (H - 280) * lvl * (0.4 + 0.6 * Math.abs(Math.sin(i * 0.7 + performance.now() / 160))) * (1 - Math.abs(i - n / 2) / n));
        g.fillStyle = Comms.transmitting ? '#ff3b4e' : sp ? '#3dffa8' : 'rgba(255,255,255,.18)';
        g.fillRect(20 + i * bw + 2, H - 24 - hgt, bw - 4, hgt);
      }
      ptt.style.setProperty('--lvl', Comms.transmitting ? lvl : 0);
    };
    const rm = Loop.add((dt) => { if (ctx.visible) drawDial(dt); });
    ctx.own(() => Loop.remove(rm));

    /* ---------- right: transcript ---------- */
    const logEl = h('div.rd-log.scroll');
    const quick = h('div.chips.rd-quick');
    QUICK.forEach((q) => { const b = h('button.chip', q); b.onclick = () => { Sound.tick(); Comms.sendText(q, 'quick'); }; quick.append(b); });
    const input = h('input', { placeholder: 'Message channel…' });
    const send = h('button.icon-btn', { html: icon('send') });
    const doSend = () => { const t = input.value.trim(); if (!t) return; Comms.sendText(t); input.value = ''; };
    send.onclick = doSend; input.addEventListener('keydown', (e) => e.key === 'Enter' && doSend());
    let filter = 'cur';
    const filt = Seg([{ id: 'cur', label: 'This channel' }, { id: 'all', label: 'All' }], 'cur', (v) => { filter = v; renderLog(); });
    right.append(h('div.row', h('div.h2.grow', 'Transcript'), filt), logEl, quick, h('div.row', h('div.field.grow', input), send));
    const renderLog = () => {
      const msgs = Comms.log.filter((m) => filter === 'all' || m.ch === Comms.current).slice(-80);
      logEl.innerHTML = msgs.length ? '' : `<div class="rd-empty dim">${icon('wave')}<div>No transmissions yet. Key the mic or send a quick message.</div></div>`;
      for (const m of msgs) {
        const ch = Comms.channel(m.ch);
        const row = h('div.rd-msg' + (m.me ? '.me' : ''));
        row.innerHTML = `<div class="rd-mh"><b>${esc(m.from)}</b>${filter === 'all' ? `<span class="tag">${esc(ch.name)}</span>` : ''}<span class="faint">${timeAgo(m.t)}</span></div><div class="rd-mt">${m.kind === 'voice' ? icon('wave') : ''}${esc(m.text)}</div>`;
        logEl.append(row);
      }
      logEl.scrollTop = logEl.scrollHeight;
    };

    const all = () => { renderChannels(); renderCenter(); };
    ctx.own(Comms.on('change', all));
    ctx.own(Comms.on('message', renderLog));
    all(); renderLog();
    return {
      onResume() { Comms.unread = 0; all(); renderLog(); },
      onPause() { if (Comms.transmitting && Comms.mode === 'ptt') Comms.stopTx(); },
    };
  },
});
