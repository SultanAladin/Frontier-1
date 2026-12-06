// Game Center — matchmaking lobby, games to play while waiting, leaderboards, match history, achievements.
import { OS } from '../core/os.js';
import { Store } from '../core/store.js';
import { h, el, esc, $, $$, timeAgo, seeded, hashStr } from '../core/util.js';
import { icon } from '../core/icons.js';
import { Tabs, Chips, avatar, toast, dialog } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Match, MAPS, MODES, PLAYERS } from '../services/match.js';
import { GAMES, Games, gameCover } from '../services/games.js';
import { GAME_IMPL } from './games.js';
import { Comms } from '../services/comms.js';
import { Vehicle } from '../core/vehicle.js';

const ACH = [
  { id: 'first', name: 'First Blood', desc: 'Finish your first ranked race', test: (p) => p.races >= 1 },
  { id: 'win10', name: 'Podium Regular', desc: 'Win 10 races', test: (p) => p.wins >= 10 },
  { id: 'win50', name: 'Champion', desc: 'Win 50 races', test: (p) => p.wins >= 50 },
  { id: 'lvl25', name: 'Veteran', desc: 'Reach level 25', test: (p) => p.level >= 25 },
  { id: 'rush', name: 'Rush Hour', desc: 'Score 20,000 in Lane Rush', test: () => Games.best('lanerush') >= 20000 },
  { id: 'react', name: 'Lightning Reflexes', desc: 'React under 200 ms in Lights Out', test: () => { const b = Games.best('lightsout'); return b > 0 && b < 200; } },
  { id: 'fusion', name: 'Reactor Core', desc: 'Score 10,000 in Fusion 2048', test: () => Games.best('fusion') >= 10000 },
  { id: 'breaker', name: 'Wrecking Ball', desc: 'Score 5,000 in Barrier Break', test: () => Games.best('breaker') >= 5000 },
];

OS.register({
  id: 'gamecenter', name: 'Game Center', category: 'Games', version: '2.3.0', size: 48, rating: 4.8, dev: 'Frontier Games',
  icon: { bg: ['#ffffff', '#dfe3ea'] },
  desc: 'Your racing hub: matchmaking lobbies, ready checks, leaderboards and quick games to play while you wait for the next match.',
  create(ctx) {
    const root = ctx.root; root.classList.add('gc');
    let tab = 'lobby';
    const head = h('div.gc-head');
    const body = h('div.gc-body');
    root.append(head, body);
    const tabs = Tabs([{ id: 'lobby', label: 'Lobby' }, { id: 'library', label: 'Games' }, { id: 'leaders', label: 'Leaderboards' }, { id: 'history', label: 'History' }, { id: 'ach', label: 'Achievements' }], tab, (t) => { tab = t; render(); });

    const renderHead = () => {
      const p = Match.profile;
      head.innerHTML = '';
      const prof = h('div.gc-prof');
      const ring = h('div.gc-ring', { style: { '--p': (p.xp / p.xpNext) * 100 + '%' } }); ring.append(avatar('You', 84), h('span.gc-lvl.num', p.level));
      prof.append(ring, h('div', { html: `<div class="h2">Level ${p.level} · <span class="accent">${p.rank}</span></div><div class="dim num">${p.xp.toLocaleString()} / ${p.xpNext.toLocaleString()} XP · Rating ${p.rating}</div>` }));
      const stats = h('div.gc-stats', { html: `<div><b class="num">${p.races}</b><span>Races</span></div><div><b class="num">${p.wins}</b><span>Wins</span></div><div><b class="num">${p.races ? Math.round((p.wins / p.races) * 100) : 0}%</b><span>Win rate</span></div>` });
      head.append(h('div.row', prof, h('div.spacer'), stats), tabs);
    };

    /* ---------------- lobby ---------------- */
    let selMode = Store.get('gc.mode', MODES[0]), selMap = Store.get('gc.map', 'canyon');
    function lobby() {
      const wrap = h('div.gc-lobby');
      const main = h('div.gc-lmain'), side = h('div.gc-lside');
      wrap.append(main, side);
      const ph = Match.phase;
      if (ph === 'idle') {
        main.append(h('div.h1', 'Find a match'), h('div.dim', 'Pick a mode and a circuit — or let matchmaking choose. Play a quick game while the lobby fills.'));
        main.append(h('div.cap', { style: { marginTop: '24px' } }, 'Mode'), Chips(MODES.map((m) => ({ id: m, label: m })), selMode, (m) => { selMode = m; Store.set('gc.mode', m); }));
        const maps = h('div.gc-maps');
        [...MAPS, { id: 'any', name: 'Any circuit', len: 'Fastest queue', hue: 0 }].forEach((m) => {
          const c = h('div.gc-map' + (selMap === m.id ? '.on' : ''), { style: { background: m.id === 'any' ? 'linear-gradient(135deg,#1c1f26,#0d0e12)' : `radial-gradient(260px 140px at 80% 0%, hsla(${m.hue},90%,55%,.5), transparent), linear-gradient(135deg, hsl(${m.hue},35%,14%), #0a0b0e)` }, html: `${trackSvg(m.id)}<b>${m.name}</b><span>${m.len}</span>` });
          c.onclick = () => { selMap = m.id; Store.set('gc.map', m.id); $$(maps, '.gc-map').forEach((x) => x.classList.remove('on')); c.classList.add('on'); Sound.tick(); };
          maps.append(c);
        });
        main.append(h('div.cap', { style: { marginTop: '24px' } }, 'Circuit'), maps);
        const go = h('button.btn.primary.lg', { html: icon('flag') + 'Find match' }); go.onclick = () => { Match.queue(selMode, selMap === 'any' ? null : selMap); Sound.success(); };
        main.append(h('div.row', { style: { marginTop: '26px' } }, go, h('span.dim', `Est. wait 0:${String(20 + (hashStr(selMode) % 30)).padStart(2, '0')}`)));
      } else if (ph === 'searching') {
        main.append(h('div.gc-search', { html: `<div class="gc-radar"><i></i><i></i><i></i></div><div class="h1">Searching for players…</div><div class="dim">${esc(Match.mode)} · ${Math.round((Date.now() - Match.searchStart) / 1000)}s elapsed</div>` }));
        const cancel = h('button.btn.lg', 'Cancel search'); cancel.onclick = () => Match.leave();
        main.append(h('div.center', cancel));
      } else {
        const m = Match.map;
        const banner = h('div.gc-banner', { style: { background: `radial-gradient(500px 220px at 85% 0%, hsla(${m.hue},90%,55%,.55), transparent), linear-gradient(120deg, hsl(${m.hue},35%,13%), #0a0b0e)` } });
        const label = { lobby: 'Match starts in', readycheck: 'Ready check', launching: 'Launching', ingame: 'Race in progress' }[ph];
        banner.innerHTML = `${trackSvg(m.id, true)}<div><span class="tag live">LOBBY</span><div class="h1" style="margin-top:10px">${esc(m.name)}</div><div class="dim">${esc(Match.mode)} · ${m.len} · ${Match.filled}/${Match.slots} players</div></div><div class="gc-count"><span class="cap">${label}</span><b class="num">${ph === 'ingame' ? '🏁' : String(Math.floor(Match.secondsLeft / 60)).padStart(2, '0') + ':' + String(Match.secondsLeft % 60).padStart(2, '0')}</b></div>`;
        main.append(banner);
        const grid = h('div.gc-slots');
        const me = { name: 'You', car: Vehicle.config.name, rating: Match.profile.rating, ready: Match.ready, ping: 18, me: true };
        [me, ...Match.players].forEach((p) => grid.append(h('div.gc-slot' + (p.me ? '.me' : '') + (p.ready ? '.ready' : ''), avatar(p.name, 52), h('div.grow', { html: `<b>${esc(p.name)}</b><div class="dim">${esc(p.car)} · ${p.rating}</div>` }), h('div', { html: `<span class="tag ${p.ready ? 'ok' : ''}">${p.ready ? 'READY' : 'NOT READY'}</span><div class="faint num" style="text-align:right;margin-top:4px">${p.ping} ms</div>` }))));
        for (let i = Match.filled; i < Match.slots; i++) grid.append(h('div.gc-slot.empty', { html: `<div class="spinner"></div><span class="dim">Waiting for player…</span>` }));
        main.append(grid);
        const ready = h('button.btn.lg' + (Match.ready ? '' : '.primary'), { html: icon(Match.ready ? 'close' : 'check') + (Match.ready ? 'Not ready' : 'Ready up') });
        ready.onclick = () => { Match.setReady(!Match.ready); Sound.tick(); };
        const leave = h('button.btn.lg.danger', 'Leave lobby'); leave.onclick = async () => { if (await dialog({ title: 'Leave lobby?', body: 'You will lose your slot in this match.', buttons: [{ id: 'n', label: 'Stay' }, { id: 'y', label: 'Leave', danger: true }] }) === 'y') Match.leave(); };
        const setup = h('button.btn.lg', { html: icon('sliders') + 'Tune setup' }); setup.onclick = () => OS.launch('configurator');
        const paint = h('button.btn.lg', { html: icon('palette') + 'Paint' }); paint.onclick = () => OS.launch('paint');
        if (ph === 'lobby') main.append(h('div.row', { style: { marginTop: '18px' } }, ready, setup, paint, h('div.spacer'), leave));
      }
      // side: play while you wait + lobby chat
      side.append(h('div.row', h('div.h2.grow', 'Play while you wait'), Object.assign(h('button.btn.sm.ghost', 'All games'), { onclick: () => { tabs.set('library'); tab = 'library'; render(); } })));
      const gl = h('div.gc-mini');
      GAMES.filter((g) => Games.isInstalled(g.id)).forEach((g) => { const c = h('div.gc-mini-item', { html: `${gameCover(g, 150, 96)}<div><b>${g.name}</b><div class="dim">Best: ${fmtBest(g.id)}</div></div>` }); const p = h('button.btn.sm.primary', { html: icon('play') + 'Play' }); p.onclick = (e) => { e.stopPropagation(); play(g.id); }; c.append(p); c.onclick = () => play(g.id); gl.append(c); });
      side.append(gl);
      side.append(h('div.h2', { style: { marginTop: '10px' } }, 'Lobby chat'));
      const chat = h('div.gc-chat.scroll');
      const lobbyMsgs = Comms.log.filter((m) => m.ch === 'lobby').slice(-12);
      if (!lobbyMsgs.length) chat.append(h('div.faint', 'No messages yet — say hi!'));
      lobbyMsgs.forEach((m) => chat.append(h('div.gc-msg', { html: `<b class="${m.me ? 'accent' : ''}">${esc(m.from)}</b> ${esc(m.text)}` })));
      const qrow = h('div.chips');
      ['GLHF!', 'Ready?', 'One more min', 'GG'].forEach((q) => { const b = h('button.chip', q); b.onclick = () => { const prev = Comms.current; Comms.current = 'lobby'; Comms.sendText(q, 'quick'); Comms.current = prev; render(); }; qrow.append(b); });
      side.append(chat, qrow);
      setTimeout(() => (chat.scrollTop = chat.scrollHeight));
      return wrap;
    }
    const fmtBest = (id) => { const b = Games.best(id); return b ? (id === 'lightsout' ? b + ' ms' : b.toLocaleString()) : '—'; };

    /* ---------------- library ---------------- */
    function library() {
      const w = h('div.gc-lib');
      GAMES.forEach((g) => {
        const inst = Games.isInstalled(g.id);
        const c = h('div.gc-game', { html: `${gameCover(g, 400, 240)}<div class="row" style="margin-top:14px"><div class="grow"><div class="h3">${g.name}</div><div class="dim">${g.genre} · Best ${fmtBest(g.id)}</div></div></div>` });
        const b = h('button.btn' + (inst ? '.primary' : ''), { html: inst ? icon('play') + 'Play' : icon('download') + 'Get' });
        b.onclick = () => (inst ? play(g.id) : OS.launch('store', { show: 'game:' + g.id }));
        $(c, '.row').append(b);
        if (!inst) c.classList.add('locked');
        w.append(c);
      });
      return w;
    }
    /* ---------------- leaderboards ---------------- */
    function leaders() {
      const w = h('div.gc-leaders');
      const boards = [{ id: 'ranked', name: 'Ranked rating' }, ...GAMES.map((g) => ({ id: g.id, name: g.name }))];
      boards.forEach((b) => {
        const r = seeded(hashStr(b.id));
        const lower = b.id === 'lightsout';
        let rows = PLAYERS.slice(0, 9).map((n) => ({ n, v: b.id === 'ranked' ? Math.round(1700 + r() * 700) : lower ? Math.round(150 + r() * 160) : Math.round((b.id === 'lanerush' ? 8000 : b.id === 'fusion' ? 3000 : 1500) * (0.5 + r() * 2.5)) }));
        const mine = b.id === 'ranked' ? Match.profile.rating : Games.best(b.id);
        if (mine) rows.push({ n: 'You', v: mine, me: true });
        rows.sort((a, c) => (lower ? a.v - c.v : c.v - a.v));
        const card = h('div.card.gc-board', h('div.h3', b.name));
        rows.slice(0, 8).forEach((row, i) => card.append(h('div.gc-brow' + (row.me ? '.me' : ''), { html: `<span class="num pos">${i + 1}</span><span class="grow">${esc(row.n)}</span><b class="num">${lower ? row.v + ' ms' : row.v.toLocaleString()}</b>` })));
        if (mine && !rows.slice(0, 8).some((x) => x.me)) card.append(h('div.gc-brow.me', { html: `<span class="num pos">${rows.findIndex((x) => x.me) + 1}</span><span class="grow">You</span><b class="num">${mine.toLocaleString()}</b>` }));
        w.append(card);
      });
      return w;
    }
    function history() {
      const w = h('div.col');
      if (!Match.history.length) w.append(h('div.gc-empty', { html: `${icon('flag')}<div class="h2">No races yet</div><div class="dim">Finish a ranked match to see results here.</div>` }));
      Match.history.forEach((r) => {
        const c = h('div.card.gc-hist', { html: `<div class="gc-pos num ${r.pos <= 3 ? 'pod' : ''}">P${r.pos}</div><div class="grow"><div class="h3">${esc(r.map)} · ${esc(r.mode)}</div><div class="dim">${r.of} players · ${timeAgo(r.at)} ago</div></div><div style="text-align:right"><b class="num">${r.time}</b><div class="accent">+${r.xp} XP</div></div>` });
        w.append(c);
      });
      return w;
    }
    function achievements() {
      const w = h('div.gc-ach');
      const p = Match.profile;
      ACH.forEach((a) => { const ok = a.test(p); w.append(h('div.card.gc-ach-item' + (ok ? '.ok' : ''), { html: `<div class="gc-ach-ic">${icon(ok ? 'trophy' : 'lock')}</div><div><div class="h3">${a.name}</div><div class="dim">${a.desc}</div></div>` })); });
      return w;
    }

    function render() {
      renderHead();
      body.innerHTML = '';
      body.append(({ lobby, library, leaders, history, ach: achievements })[tab]());
    }

    /* ---------------- playing a game ---------------- */
    let game = null;
    function play(id) {
      const g = GAMES.find((x) => x.id === id);
      if (!Games.isInstalled(id)) return OS.launch('store', { show: 'game:' + id });
      Sound.open();
      const page = h('div.gc-play');
      const hud = h('div.gc-hud');
      const score = h('b.num', '0'), info = h('span.dim'), lob = h('span.gc-hud-lobby');
      const pause = h('button.icon-btn', { html: icon('pause') });
      const restart = h('button.icon-btn', { html: icon('refresh') });
      hud.append(h('div', h('div.cap', 'Score'), score), h('div', h('div.cap', 'Best'), h('b.num', fmtBest(id))), info, h('div.spacer'), lob, restart, pause);
      const host = h('div.gc-host');
      page.append(hud, host);
      let over = null;
      const api = {
        setScore: (v) => (score.textContent = typeof v === 'number' ? v.toLocaleString() : v),
        setInfo: (s) => (info.textContent = s),
        visible: () => ctx.visible && !paused && !over,
        gameOver: ({ score: s, label, lowerIsBetter, soft }) => {
          const rec = Games.setBest(id, s, lowerIsBetter);
          if (soft) { if (rec) { toast('New personal best!'); } return; }
          over = h('div.gc-over', { html: `<div class="h1">${rec ? 'New best!' : 'Game over'}</div><div class="gc-over-score num">${s.toLocaleString()} <small>${label}</small></div><div class="dim">Best ${fmtBest(id)}</div>` });
          const again = h('button.btn.primary.lg', { html: icon('refresh') + 'Play again' }); again.onclick = () => { over.remove(); over = null; inst.restart(); };
          const share = h('button.btn.lg', { html: icon('share') + 'Share to Feed' }); share.onclick = () => { import('../services/feed.js').then(({ Feed }) => Feed.post(`Just scored ${s.toLocaleString()} ${label} in ${g.name}! #gamecenter`)); toast('Shared to Feed'); };
          const exit = h('button.btn.lg', 'Exit'); exit.onclick = () => ctx.pop();
          over.append(h('div.row', again, share, exit));
          page.append(over);
          if (rec) Sound.success();
        },
      };
      let paused = false;
      ctx.push(g.name, page, { onPop: () => { inst.destroy(); game = null; if (Games.active === inst) Games.active = null; Sound.close(); } });
      const inst = GAME_IMPL[id](host, api);
      game = inst; Games.active = inst; // debug / QA handle (FrontierOS.debug.Games.active)
      pause.onclick = () => { paused = !paused; pause.innerHTML = icon(paused ? 'play' : 'pause'); paused ? inst.pause() : inst.resume(); page.classList.toggle('paused', paused); };
      restart.onclick = () => { over?.remove(); over = null; inst.restart(); };
      const updLobby = () => { lob.innerHTML = Match.phase === 'lobby' ? `${icon('flag')} Match in <b class="num">${String(Math.floor(Match.secondsLeft / 60)).padStart(2, '0')}:${String(Match.secondsLeft % 60).padStart(2, '0')}</b>` : Match.phase === 'searching' ? `${icon('search')} Searching…` : ''; };
      updLobby(); const off = Match.on('change', updLobby);
      page._cleanup = off;
      ctx.own(off);
    }

    render();
    ctx.own(Match.on('change', () => { if (tab === 'lobby' && !ctx.depth) render(); else renderHead(); }));
    ctx.own(Games.on('change', () => !ctx.depth && render()));
    return {
      onIntent(i) { if (!i) return; if (i.play) { ctx.popAll(); setTimeout(() => play(i.play), 50); } if (i.tab) { ctx.popAll(); tab = i.tab; tabs.set(tab); render(); } },
      onPause() { game?.pause(); },
      onResume() { game?.resume(); if (!ctx.depth) render(); },
    };
  },
});

function trackSvg(id, big = false) {
  const paths = { canyon: 'M10 60 C10 20, 40 10, 60 30 S 90 70, 110 40 S 130 10, 120 60 S 60 90, 10 60Z', harbor: 'M15 20 H115 V45 H70 V75 H15Z', dust: 'M20 50 C20 15, 110 15, 110 50 C110 85, 20 85, 20 50Z M60 30 L80 70', frost: 'M10 70 L40 15 L60 50 L80 20 L120 70 Z', apex: 'M65 10 A40 32 0 1 1 64.9 10Z', any: 'M30 45 a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0 M70 45 a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0' };
  return `<svg class="gc-track${big ? ' big' : ''}" viewBox="0 0 130 90" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[id] || paths.any}"/></svg>`;
}
