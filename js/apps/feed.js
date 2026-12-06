// Feed — the social/match feed players browse while waiting in lobbies.
import { OS } from '../core/os.js';
import { Settings } from '../core/store.js';
import { h, el, esc, $, $$, timeAgo, fitCanvas, Loop } from '../core/util.js';
import { icon } from '../core/icons.js';
import { avatar, toast, dialog, contextMenu } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Feed } from '../services/feed.js';
import { Match, MAPS, PLAYERS } from '../services/match.js';
import { Vehicle } from '../core/vehicle.js';

const fmtN = (n) => (n >= 1000 ? (n / 1000).toFixed(1) + 'K' : n);
const rich = (t) => esc(t).replace(/#(\w+)/g, '<span class="hashtag" data-tag="$1">#$1</span>').replace(/@(\w+)/g, '<b>@$1</b>');

OS.register({
  id: 'feed', name: 'Feed', category: 'Social', version: '2.1.0', baseVersion: '2.0.4', size: 22, rating: 4.6, dev: 'Frontier Social',
  icon: { bg: ['#8b7bff', '#4b38e8'] },
  desc: 'Match results, clips, setups and news from your racing community. See what friends are up to and jump straight into lobbies.',
  create(ctx) {
    const root = ctx.root; root.classList.add('feed');
    const state = { filter: 'all', tag: null, open: new Set() };
    const left = h('div.fd-left.scroll'), center = h('div.fd-center.scroll'), right = h('div.fd-right.scroll');
    root.append(left, center, right);

    /* ---------- left: profile + filters ---------- */
    const renderLeft = () => {
      const p = Match.profile;
      left.innerHTML = '';
      const prof = h('div.card.fd-prof');
      prof.append(avatar('You', 88), h('div.h2', Settings.get('system.driverName')), h('div.dim', `Level ${p.level} · ${p.rank}`),
        h('div.fd-pstats', { html: `<div><b>${p.races}</b><span>Races</span></div><div><b>${p.wins}</b><span>Wins</span></div><div><b>${Feed.mine.length}</b><span>Posts</span></div>` }));
      left.append(prof);
      const filters = [['all', 'home2', 'Home'], ['result', 'trophy', 'Match results'], ['clip', 'play', 'Clips'], ['poll', 'sliders', 'Polls'], ['saved', 'bookmark', 'Saved'], ['mine', 'user', 'My posts']];
      const nav = h('div.fd-nav');
      for (const [id, ic, l] of filters) { const b = h('button.fd-nav-item' + (state.filter === id && !state.tag ? '.on' : ''), { html: icon(ic) + `<span>${l}</span>` }); b.onclick = () => { Sound.tick(); state.filter = id; state.tag = null; renderLeft(); renderFeed(); }; nav.append(b); }
      left.append(nav);
    };

    /* ---------- center: compose + posts ---------- */
    const compose = () => {
      const c = h('div.card.fd-compose');
      const ta = h('textarea.area', { placeholder: 'Share a setup, a result or a hot take… use #tags', maxlength: 280 });
      ta.style.minHeight = '96px';
      ta.addEventListener('keydown', (e) => e.stopPropagation());
      let attach = null;
      const chip = h('div.fd-attach-chip.hidden');
      const setAttach = (a) => { attach = a; chip.classList.toggle('hidden', !a); chip.innerHTML = a ? `${icon(a.type === 'setup' ? 'sliders' : 'palette')}<span>${esc(a.label)}</span>` : ''; if (a) { const x = h('button.icon-btn.ghost.sm', { html: icon('close') }); x.onclick = () => setAttach(null); chip.append(x); } };
      const bSetup = h('button.chip', { html: icon('sliders') + 'Attach setup' }); bSetup.onclick = () => { const c2 = Vehicle.config; setAttach({ type: 'setup', label: `${c2.name} · ${c2.drivetrain.layout} · ${c2.gearbox.mode}`, setup: { layout: c2.drivetrain.layout, split: c2.drivetrain.split, gearbox: c2.gearbox.mode, gears: c2.gearbox.gears, tires: c2.tires.compound, aero: `${c2.aero.front}/${c2.aero.rear}`, ride: `${c2.suspension.rideF}/${c2.suspension.rideR} mm` } }); };
      const bLivery = h('button.chip', { html: icon('palette') + 'Attach livery' }); bLivery.onclick = () => setAttach({ type: 'livery', label: `Livery · ${Vehicle.paint.finish}`, livery: { ...Vehicle.paint.zones, finish: Vehicle.paint.finish } });
      const count = h('span.faint.num', '0/280');
      ta.oninput = () => (count.textContent = `${ta.value.length}/280`);
      const post = h('button.btn.primary', { html: icon('send') + 'Post' });
      post.onclick = () => {
        const t = ta.value.trim(); if (!t && !attach) return toast('Write something first');
        Feed.post(t || (attach.type === 'setup' ? 'My current setup 🔧' : 'Fresh paint 🎨'), attach ? { attach } : {});
        ta.value = ''; setAttach(null); count.textContent = '0/280'; Sound.success(); toast('Posted');
      };
      c.append(h('div.row', { style: { alignItems: 'flex-start' } }, avatar('You', 56), ta), chip, h('div.row', bSetup, bLivery, h('div.spacer'), count, post));
      return c;
    };
    const composeEl = compose();
    const pending = h('button.fd-pending.hidden');
    pending.onclick = () => { Feed.flushPending(); center.scrollTop = 0; };
    const list = h('div.fd-list');
    center.append(composeEl, pending, list);

    const filtered = () => Feed.posts.filter((p) => {
      if (state.tag) return (p.text || '').toLowerCase().includes('#' + state.tag.toLowerCase()) || (p.tags || []).includes(state.tag);
      if (state.filter === 'all') return true;
      if (state.filter === 'saved') return Feed.saved.has(p.id);
      if (state.filter === 'mine') return p.author === 'You';
      return p.type === state.filter;
    });
    function renderFeed() {
      list.innerHTML = '';
      if (state.tag) { const t = h('div.card.row', h('div.h2.grow', '#' + state.tag), Object.assign(h('button.btn.sm', 'Clear'), { onclick: () => { state.tag = null; renderLeft(); renderFeed(); } })); list.append(t); }
      const ps = filtered();
      if (!ps.length) list.append(h('div.fd-empty', { html: `${icon('comment')}<div>Nothing here yet</div>` }));
      ps.forEach((p) => list.append(postCard(p)));
      composeEl.classList.toggle('hidden', state.filter !== 'all' && state.filter !== 'mine');
    }
    function postCard(p) {
      const c = h('article.card.fd-post');
      c.dataset.id = p.id;
      const hd = h('div.fd-phead');
      hd.append(avatar(p.author, 60), h('div.grow', { html: `<div class="row" style="gap:8px"><b>${esc(p.author)}</b>${p.verified ? `<span class="fd-verified">${icon('check')}</span>` : ''}<span class="faint">· ${timeAgo(p.t)}</span></div><div class="dim">${{ result: 'Match result', clip: 'Clip', poll: 'Poll', event: 'Live event', news: 'Announcement', text: 'Post' }[p.type] || 'Post'}</div>` }));
      const more = h('button.icon-btn.ghost.sm', { html: icon('more') });
      more.onclick = (e) => {
        const r = more.getBoundingClientRect(), D = document.getElementById('device').getBoundingClientRect(), s = D.width / 1920;
        const items = [{ label: Feed.saved.has(p.id) ? 'Unsave' : 'Save post', icon: 'bookmark', action: () => { Feed.save(p); } }, { label: 'Copy text', icon: 'copy', action: () => { navigator.clipboard?.writeText(p.text); toast('Copied'); } }];
        if (p.author === 'You') items.push('-', { label: 'Delete post', icon: 'trash', danger: true, action: () => Feed.remove(p) });
        else items.push({ label: `Mute ${p.author}`, icon: 'mute', action: () => toast(`You won't see posts from ${p.author}`) });
        contextMenu((r.left - D.left) / s - 300, (r.top - D.top) / s + 50, items);
      };
      hd.append(more);
      c.append(hd);
      if (p.text) c.append(h('div.fd-text', { html: rich(p.text) }));
      // type-specific content
      if (p.type === 'result' && p.field) {
        const sb = h('div.fd-result', { html: `<div class="row"><span class="tag accent">${esc(p.mode || 'Race')}</span><b class="grow">${esc(p.map)}</b>${p.time ? `<span class="num dim">${p.time}</span>` : ''}</div>` });
        p.field.slice(0, 5).forEach((n, i) => sb.append(h('div.fd-res-row' + (n === 'You' || n === p.author ? '.me' : ''), { html: `<span class="pos num">P${i + 1}</span><span class="grow">${esc(n)}</span><span class="num dim">${i === 0 ? 'Winner' : '+' + (i * 1.37 + 0.2).toFixed(3) + 's'}</span>` })));
        c.append(sb);
      } else if (p.type === 'clip') c.append(clipPlayer(p));
      else if (p.type === 'poll') c.append(poll(p));
      else if (p.type === 'event') {
        const map = MAPS.find((m) => m.id === p.map) || MAPS[0];
        const ev = h('div.fd-event', { style: { background: `radial-gradient(500px 200px at 80% 0%, hsla(${map.hue},90%,55%,.5), transparent), linear-gradient(135deg, hsl(${map.hue},40%,12%), #08090b)` }, html: `<div><span class="tag live">LIVE</span><div class="h1" style="margin-top:12px">${esc(map.name)}</div><div class="dim">${esc(p.mode)} · ${map.len} · Ranked</div></div>` });
        const join = h('button.btn.primary.lg', { html: icon('flag') + (Match.phase === 'idle' ? 'Join lobby' : 'Open lobby') });
        join.onclick = () => { if (Match.phase === 'idle') Match.queue(p.mode, p.map); OS.launch('gamecenter'); };
        ev.append(join); c.append(ev);
      } else if (p.type === 'news') c.append(h('div.fd-news', { html: `<div class="fd-news-art"><span>SEASON 4</span><b>IGNITION</b></div>` }));
      if (p.attach?.type === 'setup') { const s = h('div.fd-setup'); Object.entries(p.attach.setup).forEach(([k, v]) => s.append(h('div', { html: `<span class="cap">${k}</span><b>${esc(String(v))}</b>` }))); const ap = h('button.btn.sm', { html: icon('download') + 'Open Configurator' }); ap.onclick = () => OS.launch('configurator'); s.append(ap); c.append(s); }
      if (p.attach?.type === 'livery') { const s = h('div.fd-livery'); ['body', 'roof', 'mirrors', 'rims', 'calipers'].forEach((k) => s.append(h('div', { html: `<i style="background:${p.attach.livery[k]}"></i><span class="cap">${k}</span>` }))); s.append(h('span.tag', p.attach.livery.finish)); c.append(s); }
      // actions
      const act = h('div.fd-actions');
      const like = h('button.fd-act' + (Feed.liked.has(p.id) ? '.on' : ''), { html: icon('heart') + `<span>${fmtN(p.likes)}</span>` });
      like.onclick = () => { Sound.tick(); Feed.like(p); };
      const com = h('button.fd-act', { html: icon('comment') + `<span>${p.comments.length}</span>` });
      com.onclick = () => { state.open.has(p.id) ? state.open.delete(p.id) : state.open.add(p.id); replace(p); };
      const share = h('button.fd-act', { html: icon('share') + '<span>Share</span>' });
      share.onclick = () => { contextMenu(900, 500, [{ label: 'Send to Team Alpha (comms)', icon: 'headset', action: () => { import('../services/comms.js').then(({ Comms }) => Comms.sendText(`[Shared post] ${p.author}: ${p.text.slice(0, 60)}`)); toast('Shared to team channel'); } }, { label: 'Copy link', icon: 'copy', action: () => toast('Link copied') }]); };
      const save = h('button.fd-act' + (Feed.saved.has(p.id) ? '.on' : ''), { html: icon('bookmark') });
      save.onclick = () => { Sound.tick(); Feed.save(p); toast(Feed.saved.has(p.id) ? 'Saved' : 'Removed from saved'); };
      act.append(like, com, share, h('div.spacer'), save);
      c.append(act);
      if (state.open.has(p.id)) c.append(comments(p));
      c.addEventListener('click', (e) => { const t = e.target.closest('.hashtag'); if (t) { state.tag = t.dataset.tag; renderLeft(); renderFeed(); center.scrollTop = 0; } });
      return c;
    }
    function comments(p) {
      const w = h('div.fd-comments');
      p.comments.forEach((c) => w.append(h('div.fd-comment', avatar(c.author, 40), h('div', { html: `<b>${esc(c.author)}</b> <span class="faint">${timeAgo(c.t)}</span><div>${rich(c.text)}</div>` }))));
      const inp = h('input', { placeholder: 'Add a comment…' });
      inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') send(); });
      const send = () => { const v = inp.value.trim(); if (!v) return; Feed.comment(p, v); state.open.add(p.id); };
      const b = h('button.icon-btn.sm', { html: icon('send') }); b.onclick = send;
      const f = h('div.field'); f.append(inp, b);
      w.append(f);
      return w;
    }
    function poll(p) {
      const w = h('div.fd-poll');
      const voted = Feed.votes[p.id];
      const total = p.options.reduce((s, o) => s + o.v, 0);
      p.options.forEach((o, i) => {
        const pct = Math.round((o.v / total) * 100);
        const b = h('button.fd-opt' + (voted === i ? '.mine' : ''), { html: `<i style="width:${voted != null ? pct : 0}%"></i><span>${esc(o.l)}</span>${voted != null ? `<b class="num">${pct}%</b>` : ''}` });
        b.onclick = () => { if (voted == null) { Sound.tick(); Feed.vote(p, i); } };
        w.append(b);
      });
      w.append(h('div.faint', `${total} votes${voted != null ? ' · You voted' : ' · Tap to vote'}`));
      return w;
    }
    function clipPlayer(p) {
      const w = h('div.fd-clip');
      const cv = h('canvas'); w.append(cv);
      const ov = h('div.fd-clip-ov', { html: `<button class="fd-play">${icon('play')}</button><span class="tag">${p.dur || '0:15'}</span>` });
      const bar = h('div.fd-clip-bar', h('i'));
      w.append(ov, bar);
      let playing = false, t = 0, rm = null;
      const hue = p.hue ?? 200;
      const draw = () => {
        const { w: W, h: H, ratio } = fitCanvas(cv); const g = cv.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0);
        g.fillStyle = `hsl(${hue},35%,8%)`; g.fillRect(0, 0, W, H);
        // perspective road
        const hy = H * 0.38, cx = W / 2 + Math.sin(t * 0.7) * W * 0.12;
        g.fillStyle = '#111'; g.beginPath(); g.moveTo(cx - 20, hy); g.lineTo(cx + 20, hy); g.lineTo(W * 0.95, H); g.lineTo(W * 0.05, H); g.fill();
        g.strokeStyle = `hsla(${hue},90%,60%,.8)`; g.lineWidth = 3; g.beginPath(); g.moveTo(cx - 20, hy); g.lineTo(W * 0.05, H); g.moveTo(cx + 20, hy); g.lineTo(W * 0.95, H); g.stroke();
        for (let k = 0; k < 10; k++) { const z = ((k / 10 + t * 1.6) % 1); const y = hy + (H - hy) * z * z; g.fillStyle = `rgba(255,255,255,${z})`; g.fillRect(cx + (W / 2 - cx) * z * z - 2 - 1, y, 4 * (0.3 + z), 18 * z * z + 2); }
        // skyline
        g.fillStyle = `hsla(${hue},60%,30%,.6)`; for (let k = 0; k < 24; k++) { const bw = W / 24, bh = 20 + ((k * 37) % 60); g.fillRect(k * bw, hy - bh, bw - 3, bh); }
        // cars
        const car = (x, y, s, col) => { g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 20; g.fillRect(x - 30 * s, y - 14 * s, 60 * s, 28 * s); g.shadowBlur = 0; g.fillStyle = '#000'; g.fillRect(x - 22 * s, y - 10 * s, 44 * s, 8 * s); };
        car(W / 2 + Math.sin(t * 2.1) * 80, H * 0.78, 1.6, '#ff3b4e');
        car(W / 2 + Math.cos(t * 1.4) * 140, H * 0.6 - Math.sin(t) * 10, 0.9, '#2ee6d6');
        g.fillStyle = 'rgba(255,255,255,.9)'; g.font = '600 16px Rajdhani'; g.fillText(`${Math.round(240 + Math.sin(t) * 20)} km/h`, 16, H - 16);
      };
      requestAnimationFrame(draw);
      const toggle = () => {
        playing = !playing; ov.classList.toggle('playing', playing); $(ov, '.fd-play').innerHTML = icon(playing ? 'pause' : 'play');
        if (playing) rm = Loop.add((dt) => { if (!cv.isConnected) return false; if (!ctx.visible) return; t += dt; bar.firstChild.style.width = Math.min(100, (t % 12) / 12 * 100) + '%'; draw(); if (!playing) return false; });
      };
      w.onclick = toggle;
      return w;
    }
    const replace = (p) => { const old = list.querySelector(`[data-id="${p.id}"]`); if (old) old.replaceWith(postCard(p)); };

    /* ---------- right: trending, friends, events ---------- */
    const renderRight = () => {
      right.innerHTML = '';
      const tr = h('div.card'); tr.append(h('div.cap', 'Trending'));
      [['setup', '1.2K'], ['season4', '980'], ['timeattack', '640'], ['paintshop', '512'], ['lfg', '300'], ['gearbox', '210']].forEach(([t, n]) => { const r = h('div.fd-trend', { html: `<b>#${t}</b><span class="faint">${n} posts</span>` }); r.onclick = () => { state.tag = t; renderLeft(); renderFeed(); }; tr.append(r); });
      const fr = h('div.card'); fr.append(h('div.cap', 'Friends online'));
      PLAYERS.slice(0, 7).forEach((n, i) => { const st = ['In lobby', 'Racing · Canyon', 'In garage', 'Online', 'Racing · Harbor', 'Painting', 'Online'][i]; const r = h('div.fd-friend'); const a = avatar(n, 48); a.append(h('i.fd-online' + (i % 3 === 2 ? '.away' : ''))); r.append(a, h('div.grow', { html: `<b>${esc(n)}</b><div class="dim">${st}</div>` })); const inv = h('button.icon-btn.sm', { html: icon('plus'), title: 'Invite' }); inv.onclick = () => { toast(`Invite sent to ${n}`); }; r.append(inv); fr.append(r); });
      right.append(tr, fr);
    };

    renderLeft(); renderFeed(); renderRight();
    ctx.own(Feed.on('update', (p) => replace(p)));
    ctx.own(Feed.on('change', () => { renderFeed(); renderLeft(); }));
    ctx.own(Feed.on('posted', () => { if (state.filter !== 'all' && state.filter !== 'mine') { state.filter = 'all'; renderLeft(); } }));
    ctx.own(Feed.on('pending', (n) => { pending.classList.toggle('hidden', !n); pending.innerHTML = `${icon('up')}${n} new post${n > 1 ? 's' : ''}`; }));
    return { onResume() { if (Feed.pending.length) { pending.classList.remove('hidden'); pending.innerHTML = `${icon('up')}${Feed.pending.length} new posts`; } } };
  },
});
