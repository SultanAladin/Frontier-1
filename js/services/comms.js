// Team comms service ("Radio"): channels, members, push-to-talk, transcripts.
// In the browser other players are simulated; in the C++ build this wraps the game's VoIP layer.
import { Emitter, Store, Settings } from '../core/store.js';
import { pick, rnd, rndi, uid } from '../core/util.js';
import { Sound } from '../core/sound.js';

const LINES = {
  team: ['Box this lap, box this lap.', 'Copy that, holding position.', 'Watch turn 4, oil on the apex.', 'I\'ll take the inside line.', 'Gap to P2 is 1.8 seconds.', 'Tyres are going off, need to pit soon.', 'Nice save back there!', 'Pushing now, cover me.', 'Draft me on the main straight.'],
  squad: ['Squad up at grid slot 3.', 'Anyone running soft compound?', 'Ready when you are.', 'Tuning my diff, give me a sec.', 'Let\'s run the Canyon map next.'],
  lobby: ['GLHF everyone!', 'Who\'s hosting the next one?', 'Lag on my end, sorry.', 'That last race was insane.', 'First to the hairpin wins it.'],
  pit: ['Pit window open in two laps.', 'Fuel target 2.3 per lap.', 'Front left pressure is high, back off a bit.', 'Brake temps nominal.', 'Box opposite to Vortex.'],
  race: ['Yellow flag sector 2.', 'Track limits warning, car 27.', 'Green flag, green flag.', 'Safety car in this lap.', 'Session starts in 2 minutes.'],
};
export const QUICK = ['On your left', 'On your right', 'Need help', 'Box box', 'Push now', 'Hold position', 'Good race', 'Sorry!'];

const mk = (name, role) => ({ id: uid(), name, role, vol: 1, muted: false, online: Math.random() > 0.1, speaking: false });

class CommsImpl extends Emitter {
  constructor() {
    super();
    const st = Store.get('comms.state', {});
    this.channels = [
      { id: 'team', name: 'Team Alpha', freq: '121.50', desc: 'Your race team', members: [mk('Vortex', 'Lead'), mk('Kaida_R', 'Driver'), mk('Nightjar', 'Driver')], monitor: true },
      { id: 'squad', name: 'Squad 2', freq: '134.20', desc: 'Party chat', members: [mk('Mirage', 'Party'), mk('Rook', 'Party'), mk('Saffron', 'Party'), mk('Blitz', 'Party')], monitor: true },
      { id: 'pit', name: 'Pit Crew', freq: '118.75', desc: 'Engineer & strategy', members: [mk('Eng. Halcyon', 'Engineer'), mk('Strategy', 'Bot')], monitor: true },
      { id: 'lobby', name: 'Lobby', freq: '145.00', desc: 'Everyone in lobby', members: ['Apex.Hunter', 'Echo-7', 'Juno', 'Specter', 'Nova', 'Drift_King', 'Zephyr'].map((n) => mk(n, 'Racer')), monitor: false },
      { id: 'race', name: 'Race Control', freq: '100.00', desc: 'Listen only', members: [mk('Race Director', 'Official')], monitor: true, listenOnly: true },
    ];
    this.current = st.current || 'team';
    this.mode = st.mode || 'ptt';          // ptt | open | vox
    this.micMuted = !!st.micMuted;
    this.deafened = !!st.deafened;
    this.noiseSuppression = st.noiseSuppression ?? true;
    this.roger = st.roger ?? true;
    this.micGain = st.micGain ?? 0.8;
    this.transmitting = false; this.txStart = 0;
    this.log = [];
    this.unread = 0;
    this.level = 0; this._mic = null;
    setTimeout(() => this._sim(), 4000);
  }
  save() { Store.set('comms.state', { current: this.current, mode: this.mode, micMuted: this.micMuted, deafened: this.deafened, noiseSuppression: this.noiseSuppression, roger: this.roger, micGain: this.micGain }); }
  channel(id = this.current) { return this.channels.find((c) => c.id === id); }
  setChannel(id) { this.current = id; this.save(); if (!this.deafened) Sound.squelch(true); this.emit('change'); }
  set(k, v) { this[k] = v; this.save(); this.emit('change'); }

  async startTx() {
    if (this.channel().listenOnly || this.micMuted) return false;
    this.transmitting = true; this.txStart = Date.now();
    if (this.roger) Sound.squelch(true);
    this.emit('change');
    this._openMic();
    return true;
  }
  stopTx() {
    if (!this.transmitting) return;
    this.transmitting = false;
    const sec = (Date.now() - this.txStart) / 1000;
    if (this.roger) Sound.squelch(false);
    if (sec > 0.3) this._push({ ch: this.current, from: 'You', text: `Voice transmission · ${sec.toFixed(1)}s`, kind: 'voice', me: true });
    this.emit('change');
    // teammates sometimes reply
    if (Math.random() < 0.6) setTimeout(() => this._speak(this.current, true), rnd(1500, 3500));
  }
  sendText(text, kind = 'text') { this._push({ ch: this.current, from: 'You', text, kind, me: true }); if (Math.random() < 0.5) setTimeout(() => this._speak(this.current, true), rnd(1800, 4000)); }
  _push(m) { m.id = uid(); m.t = Date.now(); this.log.push(m); if (this.log.length > 200) this.log.shift(); this.emit('message', m); }

  async _openMic() {
    if (this._mic === false) return this._fakeLevel();
    try {
      if (!this._mic) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: true, echoCancellation: true } });
        const c = Sound.ctx; const src = c.createMediaStreamSource(stream); const an = c.createAnalyser(); an.fftSize = 512; src.connect(an);
        this._mic = { stream, an, buf: new Uint8Array(an.fftSize) };
      }
      const loop = () => {
        if (!this.transmitting) { this.level = 0; this.emit('level', 0); return; }
        this._mic.an.getByteTimeDomainData(this._mic.buf);
        let s = 0; for (const v of this._mic.buf) s += (v - 128) ** 2;
        this.level = Math.min(1, Math.sqrt(s / this._mic.buf.length) / 40 * this.micGain * 1.6);
        this.emit('level', this.level); requestAnimationFrame(loop);
      };
      loop();
    } catch { this._mic = false; this._fakeLevel(); }
  }
  _fakeLevel() {
    const loop = () => { if (!this.transmitting) { this.level = 0; this.emit('level', 0); return; } this.level = Math.max(0, Math.min(1, this.level * 0.7 + (Math.random() < 0.8 ? rnd(0.2, 0.9) : 0.05) * 0.3)); this.emit('level', this.level); setTimeout(loop, 50); };
    loop();
  }
  _speak(chId, reply = false) {
    const ch = this.channel(chId); if (!ch) return;
    const cand = ch.members.filter((m) => m.online && !m.speaking);
    if (!cand.length) return;
    const m = pick(cand), dur = rnd(1.4, 3.2);
    m.speaking = true; this.speaking = { ch: chId, member: m };
    const audible = !this.deafened && !m.muted && (chId === this.current || ch.monitor);
    if (audible) {
      const out = Sound.bus('comms'); const prev = out ? out.gain.value : 1;
      if (out) out.gain.value = prev * m.vol * (chId === this.current ? 1 : 0.45);
      Sound.squelch(true); Sound.chatter(dur, 0.8 + (m.name.length % 5) * 0.12);
      setTimeout(() => { if (out) out.gain.value = Settings.get('sound.comms'); }, dur * 1000 + 300);
    }
    this.emit('change');
    setTimeout(() => {
      m.speaking = false; if (this.speaking?.member === m) this.speaking = null;
      if (audible) Sound.squelch(false);
      this._push({ ch: chId, from: m.name, text: pick(LINES[chId] || LINES.lobby), kind: 'voice' });
      if (chId !== this.current) this.unread++;
      this.emit('change');
    }, dur * 1000);
  }
  _sim() {
    const mon = this.channels.filter((c) => c.id === this.current || c.monitor);
    this._speak(pick(mon).id);
    setTimeout(() => this._sim(), rnd(9000, 20000));
  }
}
export const Comms = new CommsImpl();
