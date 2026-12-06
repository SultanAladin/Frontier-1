// Missions — daily & weekly objectives with PixelCoin / Credits / material rewards (see services/missions.js).
import { OS } from '../core/os.js';
import { h, esc } from '../core/util.js';
import { icon } from '../core/icons.js';
import { toast } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Missions, rewardStr } from '../services/missions.js';
import { Match } from '../services/match.js';
import { Wallet, ASSETS } from '../services/wallet.js';

const GO = { race: 'gamecenter', podium: 'gamecenter', win: 'gamecenter', trade: 'exchange', paint: 'paint', comms: 'radio', like: 'feed', tune: 'configurator', refuel: 'exchange', km: 'vehicle' };

OS.register({
  id: 'missions', name: 'Missions', category: 'Racing', version: '1.0.0', size: 5, rating: 4.8, dev: 'Frontier Systems', system: true,
  icon: { bg: ['#ffcf4a', '#f08c00'] },
  desc: 'Daily and weekly objectives across Frontier OS. Race, trade, paint and talk to your team to earn PixelCoin, Credits and materials.',
  create(ctx) {
    const root = ctx.root; root.classList.add('missions');
    const head = h('div.ms-head'), body = h('div.ms-body.scroll');
    root.append(head, body);
    const fmtT = (s) => `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`;
    const card = (m) => {
      const done = m.p >= m.n, pct = Math.min(1, m.p / m.n);
      const c = h('div.card.ms-card' + (m.claimed ? '.claimed' : done ? '.done' : ''));
      c.innerHTML = `<div class="ms-ic">${icon(m.icon)}</div><div class="grow"><div class="row"><b>${esc(m.title)}</b><span class="grow"></span><span class="ms-rw">${Object.keys(m.rw).map((id) => `<i style="background:${ASSETS[id].color}"></i>`).join('')}${rewardStr(m.rw)}</span></div><div class="dim">${esc(m.desc)}</div><div class="row ms-prog"><div class="progress grow"><i style="width:${pct * 100}%"></i></div><span class="num">${m.ev === 'km' ? m.p.toFixed(1) : m.p} / ${m.n}</span></div></div>`;
      const b = h('button.btn' + (done && !m.claimed ? '.primary' : ''));
      if (m.claimed) { b.innerHTML = icon('check') + 'Claimed'; b.disabled = true; }
      else if (done) { b.innerHTML = icon('star') + 'Claim'; b.onclick = () => { const r = Missions.claim(m.id); if (r) { Sound.success?.(); toast(`${r.title} · ${rewardStr(r.rw)}`); } }; }
      else { b.innerHTML = 'Go ' + icon('right'); b.onclick = () => { if (m.ev === 'race' || m.ev === 'podium' || m.ev === 'win') { if (Match.phase === 'idle') Match.queue(); } OS.launch(GO[m.ev]); }; }
      c.append(b);
      return c;
    };
    const render = () => {
      const daily = Missions.daily, weekly = Missions.weekly, doneD = daily.filter((m) => m.claimed).length;
      head.innerHTML = `<div><div class="h1">Missions</div><div class="dim">New daily missions in ${fmtT(Missions.resetsIn)} · completion streak ${Missions.s.streak || 0}</div></div><div class="grow"></div>
        <div class="ms-ring" style="--p:${doneD / daily.length}"><b class="num">${doneD}/${daily.length}</b><small>today</small></div>
        <div class="ms-bal"><span class="cap">Wallet</span><b class="num">${Math.round(Wallet.balance('CR')).toLocaleString()} CR</b><small class="num">${Wallet.balance('PXC').toFixed(3)} PXC</small></div>`;
      body.innerHTML = '';
      body.append(h('div.cap.ms-gt', 'Daily'), h('div.ms-grid', ...daily.map(card)), h('div.cap.ms-gt', 'Weekly'), h('div.ms-grid', ...weekly.map(card)),
        h('div.card.ms-tip', { html: `${icon('info')}<div><b>Race prize money</b><div class="dim">Every finished match pays Credits by position — P1 260 CR, P2 180 CR, P3 130 CR … Spend them in the Play Store or convert to paint materials in Exchange.</div></div>` }));
    };
    render();
    ctx.own(Missions.on('change', () => ctx.visible && render()));
    ctx.own(Wallet.on('change', () => ctx.visible && render()));
    const t = setInterval(() => ctx.visible && render(), 30000); ctx.own(() => clearInterval(t));
    return { onResume: render };
  },
});
