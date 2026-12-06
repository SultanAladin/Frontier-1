// Nexus — "the web" of Frontier. A tabbed browser whose pages are lobbies and game sessions.
// URL scheme: frontier://home · frontier://search?q=&mode=&region=&open=1 · frontier://lobby/<slug>
//             frontier://host · frontier://bookmarks · frontier://history · frontier://servers
import { OS } from '../core/os.js';
import { h, esc, $, $$ } from '../core/util.js';
import { icon } from '../core/icons.js';
import { toast, dialog, sheet, Switch } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { personaURL } from '../core/persona.js';
import { Sessions, REGIONS } from '../services/sessions.js';
import { Match, MAPS, MODES } from '../services/match.js';
import { Contacts } from '../services/contacts.js';

const mapOf = (id) => MAPS.find((m) => m.id === id) || MAPS[0];
const regOf = (id) => REGIONS.find((r) => r.id === id) || REGIONS[0];
const fmtS = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const pingCls = (p) => (p < 40 ? 'good' : p < 110 ? 'ok' : 'bad');
const face = (name, s = 36) => `<img class="nx-face" style="width:${s}px;height:${s}px" src="${personaURL(Contacts.people.has(name) ? Contacts.person(name).name : name)}" alt="">`;
function parse(url) {
  const m = /^frontier:\/\/([a-z]+)(?:\/([^?]*))?(?:\?(.*))?$/i.exec(url.trim());
  if (!m) return { route: 'search', q: url.trim(), params: new URLSearchParams() };
  return { route: m[1].toLowerCase(), path: decodeURIComponent(m[2] || ''), params: new URLSearchParams(m[3] || '') };
}

OS.register({
  id: 'lobbies', name: 'Nexus', category: 'Racing', version: '1.0.0', size: 30, rating: 4.7, dev: 'Frontier Systems', system: true,
  icon: { bg: ['#2bd4a4', '#0b6e8f'], art: 'lobbies' },
  desc: 'The web of Frontier. Browse, search and bookmark hosted lobbies and game sessions like web pages, read their walls, check the roster and connect with one tap — or host your own.',
  create(ctx) {
    const root = ctx.root; root.classList.add('nx');
    let tabs = ctx.store.get('tabs', null) || [{ id: 1, hist: ['frontier://home'], idx: 0 }];
    let active = ctx.store.get('active', tabs[0].id);
    if (!tabs.find((t) => t.id === active)) active = tabs[0].id;
    const strip = h('div.nx-tabs'), bar = h('div.nx-bar'), view = h('div.nx-view'), prog = h('div.nx-prog');
    root.append(strip, bar, prog, view);
    const tab = () => tabs.find((t) => t.id === active);
    const url = () => tab().hist[tab().idx];
    const save = () => { ctx.store.set('tabs', tabs); ctx.store.set('active', active); };

    /* ---------------- chrome ---------------- */
    const back = h('button.icon-btn.ghost', { html: icon('back') }), fwd = h('button.icon-btn.ghost', { html: icon('right') }), rel = h('button.icon-btn.ghost', { html: icon('refresh') }), homeB = h('button.icon-btn.ghost', { html: icon('home2') });
    const addr = h('input.nx-addr', { spellcheck: 'false' }), lock = h('span.nx-lock', { html: icon('shield') });
    const star = h('button.icon-btn.ghost', { html: icon('star') }), menuB = h('button.icon-btn.ghost', { html: icon('more') });
    const conn = h('div.nx-conn');
    bar.append(back, fwd, rel, homeB, h('label.nx-omni', lock, addr), star, conn, menuB);
    back.onclick = () => { if (tab().idx > 0) { tab().idx--; load(false); } };
    fwd.onclick = () => { if (tab().idx < tab().hist.length - 1) { tab().idx++; load(false); } };
    rel.onclick = () => load(false, true);
    homeB.onclick = () => go('frontier://home');
    addr.onfocus = () => addr.select();
    addr.onkeydown = (e) => { if (e.key === 'Enter') { const v = addr.value.trim(); go(/^frontier:\/\//i.test(v) ? v : `frontier://search?q=${encodeURIComponent(v)}`); addr.blur(); } if (e.key === 'Escape') { addr.value = url(); addr.blur(); } };
    star.onclick = () => { const p = parse(url()); if (p.route !== 'lobby') return toast('Only session pages can be bookmarked'); Sessions.toggleBookmark(p.path); toast(Sessions.isBookmarked(p.path) ? 'Bookmarked' : 'Bookmark removed'); chrome(); };
    menuB.onclick = () => {
      const body = h('div.nx-menu'); const s = sheet(body, { title: 'Nexus' });
      const item = (ic, l, fn) => { const b = h('button', { html: icon(ic) + `<span>${l}</span>` }); b.onclick = () => { s.close(); fn(); }; body.append(b); };
      item('plus', 'New tab', () => newTab());
      item('flag', 'Host a session', () => go('frontier://host'));
      item('bookmark', 'Bookmarks', () => go('frontier://bookmarks'));
      item('clock', 'History', () => go('frontier://history'));
      item('globe', 'Server status', () => go('frontier://servers'));
      item('share', 'Share page to Messaging+', () => share());
    };
    function chrome() {
      const t = tab(), p = parse(url());
      back.disabled = t.idx === 0; fwd.disabled = t.idx >= t.hist.length - 1;
      if (document.activeElement !== addr) addr.value = url();
      star.classList.toggle('on', p.route === 'lobby' && Sessions.isBookmarked(p.path));
      star.innerHTML = icon('star');
      const ph = Match.phase, s = Match.session && Sessions.get(Match.session);
      conn.innerHTML = s && ph !== 'idle' ? `<i class="dot"></i>${esc(s.title.slice(0, 22))}${s.title.length > 22 ? '…' : ''}` : ph !== 'idle' ? '<i class="dot"></i>Matchmaking' : '';
      conn.onclick = () => s && go(Sessions.url(s));
      strip.innerHTML = '';
      for (const tb of tabs) {
        const u = tb.hist[tb.idx], el = h('div.nx-tab' + (tb.id === active ? '.on' : ''), { html: `<span class="nx-fav">${favicon(u)}</span><span class="nx-tt">${esc(titleFor(u))}</span>` });
        const x = h('button.nx-tx', { html: icon('close') }); x.onclick = (e) => { e.stopPropagation(); closeTab(tb.id); };
        el.append(x); el.onclick = () => { active = tb.id; save(); load(false); };
        strip.append(el);
      }
      const nt = h('button.nx-newtab', { html: icon('plus') }); nt.onclick = () => newTab(); strip.append(nt);
    }
    function titleFor(u) {
      const p = parse(u);
      if (p.route === 'lobby') return Sessions.get(p.path)?.title || 'Session not found';
      return { home: 'Nexus', search: `${p.params.get('q') || 'All sessions'} – Search`, host: 'Host a session', bookmarks: 'Bookmarks', history: 'History', servers: 'Server status' }[p.route] || 'Not found';
    }
    function favicon(u) { const p = parse(u); if (p.route === 'lobby') { const s = Sessions.get(p.path); return `<i style="background:hsl(${s?.hue ?? 0} 70% 50%)"></i>`; } return icon({ home: 'globe', search: 'search', host: 'flag', bookmarks: 'bookmark', history: 'clock', servers: 'signal' }[p.route] || 'info'); }
    function newTab(u = 'frontier://home') { const id = Math.max(...tabs.map((t) => t.id)) + 1; tabs.push({ id, hist: [u], idx: 0 }); active = id; save(); load(false); }
    function closeTab(id) { if (tabs.length === 1) { tabs[0] = { id: tabs[0].id, hist: ['frontier://home'], idx: 0 }; } else { const i = tabs.findIndex((t) => t.id === id); tabs.splice(i, 1); if (active === id) active = tabs[Math.max(0, i - 1)].id; } save(); load(false); }
    function go(u) { const t = tab(); t.hist = t.hist.slice(0, t.idx + 1); if (t.hist[t.idx] !== u) { t.hist.push(u); t.idx++; } save(); load(true); }
    function share() {
      const p = parse(url()); const s = p.route === 'lobby' && Sessions.get(p.path);
      const body = h('div.nx-menu'); const sh = sheet(body, { title: 'Send to…' });
      for (const c of Contacts.inbox.slice(0, 8)) { const b = h('button', { html: `<img class="nx-face" src="${personaURL(Contacts.person(c.members[0]).name)}" style="width:40px;height:40px"><span>${esc(Contacts.title(c))}</span>` }); b.onclick = () => { sh.close(); if (s) Contacts.send(c.id, s.title, 'invite', { session: s.slug }); else Contacts.send(c.id, url()); toast('Sent via Messaging+'); }; body.append(b); }
    }

    /* ---------------- page loading ---------------- */
    let loadT;
    function load(record, hard) {
      chrome();
      prog.classList.remove('run'); void prog.offsetWidth; prog.classList.add('run');
      clearTimeout(loadT);
      const u = url();
      view.classList.add('loading');
      loadT = setTimeout(() => { view.classList.remove('loading'); render(); if (record) Sessions.visit(u, titleFor(u)); }, hard ? 380 : 160);
    }
    function render() {
      const p = parse(url());
      view.innerHTML = ''; view.scrollTop = 0;
      const page = { home: pHome, search: pSearch, lobby: pLobby, host: pHost, bookmarks: pBookmarks, history: pHistory, servers: pServers }[p.route] || p404;
      view.append(page(p));
      chrome();
    }
    const link = (u, html, cls = '') => { const a = h('a.nx-link' + (cls ? '.' + cls : ''), { html }); a.onclick = (e) => { e.preventDefault(); go(u); }; a.oncontextmenu = (e) => { e.preventDefault(); newTab(u); toast('Opened in new tab'); }; return a; };

    /* ---- frontier://home ---- */
    function pHome() {
      const pg = h('div.nx-page.nx-home');
      const live = Sessions.list.filter((s) => s.status === 'open');
      pg.append(h('div.nx-brand', { html: `<span>N</span><span>e</span><span>x</span><span>u</span><span>s</span>` }), h('div.nx-tag', `${Sessions.list.length} sessions online · ${Sessions.list.reduce((n, s) => n + s.players.length, 0)} players connected`));
      const sb = h('label.nx-bigsearch', { html: icon('search') }); const q = h('input', { placeholder: 'Search sessions, hosts, tracks or tags…' });
      q.onkeydown = (e) => e.key === 'Enter' && go(`frontier://search?q=${encodeURIComponent(q.value.trim())}`);
      sb.append(q); pg.append(sb);
      const chips = h('div.nx-chips');
      for (const [l, u] of [['Open now', 'frontier://search?open=1'], ['Ranked', 'frontier://search?ranked=1'], ['Drift', 'frontier://search?q=drift'], ['Endurance', 'frontier://search?q=endurance'], ['Near me', 'frontier://search?region=af-s'], ['Casual', 'frontier://search?q=casual']]) chips.append(link(u, l, 'chip'));
      pg.append(chips);
      // speed dial
      const dial = h('div.nx-dial');
      for (const slug of Sessions.bookmarks) { const s = Sessions.get(slug); if (!s) continue; dial.append(link(Sessions.url(s), `<i style="--hue:${s.hue}">${esc(s.title[0])}</i><span>${esc(s.title)}</span>`, 'dial')); }
      dial.append(link('frontier://host', `<i class="plus">${icon('plus')}</i><span>Host a session</span>`, 'dial'));
      pg.append(dial);
      // friends playing
      const fr = Contacts.contactList.filter((p) => p.online).map((p) => ({ p, s: Sessions.list.find((s) => s.players.some((x) => x.name === p.handle)) })).filter((x) => x.s).slice(0, 4);
      if (fr.length) {
        const box = h('div.nx-section', h('div.nx-h', 'Friends in sessions'));
        const row = h('div.nx-friends');
        for (const { p, s } of fr) row.append(link(Sessions.url(s), `${face(p.handle, 48)}<div><b>${esc(p.name)}</b><small>in ${esc(s.title)}</small></div>`, 'friend'));
        box.append(row); pg.append(box);
      }
      const box = h('div.nx-section', h('div.nx-h', { html: `Live now <span>${live.length} open lobbies</span>` }));
      const grid = h('div.nx-grid'); live.slice(0, 8).forEach((s) => grid.append(card(s)));
      box.append(grid); pg.append(box);
      return pg;
    }
    function card(s) {
      const map = mapOf(s.map);
      const a = link(Sessions.url(s), `<div class="nx-card-hero" style="--hue:${s.hue}"><span class="nx-badge ${s.status}">${s.status === 'open' ? `Starts in ${fmtS(s.startsIn)}` : 'Racing'}</span>${s.locked ? `<span class="nx-lockb">${icon('lock')}</span>` : ''}<b>${esc(map.name)}</b></div>
        <div class="nx-card-b"><b>${esc(s.title)}</b><small>${esc(s.mode)} · ${esc(regOf(s.region).name)}</small><div class="nx-card-m"><span>${icon('users')}${s.players.length}/${s.slots}</span><span class="ping ${pingCls(s.ping)}">${s.ping} ms</span>${s.ranked ? '<span class="rk">Ranked</span>' : ''}</div></div>`, 'card');
      return a;
    }

    /* ---- frontier://search ---- */
    function pSearch(p) {
      const q = p.params.get('q') || '', f = { mode: p.params.get('mode') || '', region: p.params.get('region') || '', open: p.params.get('open') === '1', ranked: p.params.get('ranked') === '1', unlocked: p.params.get('unlocked') === '1' };
      const pg = h('div.nx-page.nx-search');
      const res = Sessions.search(q, f);
      const top = h('div.nx-stop');
      const sb = h('label.nx-bigsearch.sm', { html: icon('search') }); const qi = h('input', { value: q, placeholder: 'Search sessions' });
      const mk = (patch) => { const P = new URLSearchParams(p.params); for (const k in patch) patch[k] ? P.set(k, patch[k]) : P.delete(k); return `frontier://search?${P.toString()}`; };
      qi.onkeydown = (e) => e.key === 'Enter' && go(mk({ q: qi.value.trim() }));
      sb.append(qi); top.append(sb);
      const filt = h('div.nx-chips.left');
      filt.append(link(mk({ open: f.open ? '' : '1' }), 'Open slots', 'chip' + (f.open ? '.on' : '')), link(mk({ ranked: f.ranked ? '' : '1' }), 'Ranked', 'chip' + (f.ranked ? '.on' : '')), link(mk({ unlocked: f.unlocked ? '' : '1' }), 'No password', 'chip' + (f.unlocked ? '.on' : '')));
      const modeSel = h('select.nx-sel', h('option', { value: '' }, 'Any mode'), ...MODES.map((m) => h('option', { value: m, selected: m === f.mode }, m)));
      const regSel = h('select.nx-sel', h('option', { value: '' }, 'Any region'), ...REGIONS.map((r) => h('option', { value: r.id, selected: r.id === f.region }, r.name)));
      modeSel.onchange = () => go(mk({ mode: modeSel.value })); regSel.onchange = () => go(mk({ region: regSel.value }));
      filt.append(modeSel, regSel); top.append(filt);
      pg.append(top, h('div.nx-count', `About ${res.length} result${res.length === 1 ? '' : 's'}${q ? ` for “${q}”` : ''}`));
      const list = h('div.nx-results');
      if (!res.length) list.append(h('div.nx-none', { html: `<b>No sessions match.</b><div class="dim">Try fewer filters, or host your own — it'll show up here for everyone.</div>` }), link('frontier://host', 'Host a session →', 'btnlink'));
      for (const s of res) {
        const r = h('div.nx-res');
        r.append(h('div.nx-res-url', { html: `<i style="background:hsl(${s.hue} 70% 50%)"></i>frontier://lobby/<b>${esc(s.slug)}</b>` }), link(Sessions.url(s), esc(s.title), 'title'),
          h('div.nx-res-snip', { html: `${esc(s.desc)}` }),
          h('div.nx-card-m', { html: `<span class="${s.status}">${s.status === 'open' ? `● Open · starts ${fmtS(s.startsIn)}` : '● Racing'}</span><span>${esc(s.mode)}</span><span>${esc(mapOf(s.map).name)}</span><span>${icon('users')}${s.players.length}/${s.slots}</span><span class="ping ${pingCls(s.ping)}">${s.ping} ms</span><span>host ${esc(s.host)}</span>${s.tags.map((t) => `<span class="tag">#${esc(t)}</span>`).join('')}` }));
        list.append(r);
      }
      pg.append(list);
      return pg;
    }

    /* ---- frontier://lobby/<slug> ---- */
    function pLobby(p) {
      const s = Sessions.get(p.path);
      if (!s) return p404(p);
      const map = mapOf(s.map), here = Match.session === s.slug && Match.phase !== 'idle';
      const pg = h('div.nx-page.nx-lobby');
      const hero = h('div.nx-hero', { style: { '--hue': s.hue }, html: `<div class="nx-hero-track">${trackSVG(s)}</div><div class="nx-hero-in"><div class="nx-crumbs">frontier://lobby/${esc(s.slug)}</div><h1>${esc(s.title)}</h1><div class="nx-hero-m"><span>${esc(s.mode)}</span><span>${esc(map.name)} · ${map.len}</span><span>${esc(regOf(s.region).name)}</span><span class="ping ${pingCls(s.ping)}">${s.ping} ms</span>${s.ranked ? '<span class="rk">Ranked</span>' : ''}${s.locked ? `<span>${icon('lock')} Password</span>` : ''}</div></div>` });
      const cta = h('div.nx-cta');
      const status = h('div.nx-status', { html: here ? `<b class="accent">Connected</b><small>${Match.phase === 'lobby' ? `Race starts in ${fmtS(Match.secondsLeft)}` : Match.phase}</small>` : `<b>${s.status === 'open' ? 'Lobby open' : 'Race in progress'}</b><small>${s.status === 'open' ? `Starts in ${fmtS(s.startsIn)}` : `Next lobby in ${fmtS(s.startsIn)}`} · ${s.players.length}/${s.slots} players</small>` });
      const join = h('button.btn.primary.lg');
      if (here) { join.innerHTML = icon('gamepad') + 'Open lobby'; join.onclick = () => OS.launch('gamecenter', { tab: 'lobby' }); }
      else { join.innerHTML = icon('bolt') + (s.status === 'open' ? 'Connect' : 'Queue for next'); join.disabled = s.players.length >= s.slots; join.onclick = () => connect(s); }
      const leave = h('button.btn.lg', { html: icon('close') + 'Disconnect' }); leave.onclick = () => { Match.leave(); toast('Disconnected'); render(); };
      const sh = h('button.btn.lg', { html: icon('share') + 'Invite' }); sh.onclick = share;
      const bm = h('button.btn.lg' + (Sessions.isBookmarked(s.slug) ? '.on' : ''), { html: icon('star') + (Sessions.isBookmarked(s.slug) ? 'Saved' : 'Save') }); bm.onclick = () => { Sessions.toggleBookmark(s.slug); render(); };
      cta.append(status, h('div.spacer'), here ? leave : sh, bm, join);
      if (s.mine) { const cl = h('button.btn.lg', { html: icon('trash') + 'Close session' }); cl.onclick = async () => { if (await dialog({ title: 'Close this session?', body: 'Everyone connected will be returned to their launcher.', buttons: [{ id: 'c', label: 'Cancel' }, { id: 'x', label: 'Close', primary: true }] }) === 'x') { Sessions.close(s.slug); if (Match.session === s.slug) Match.leave(); go('frontier://home'); } }; cta.insertBefore(cl, cta.children[2]); }
      pg.append(hero, cta);
      const cols = h('div.nx-cols');
      const left = h('div.nx-col'), right = h('div.nx-col.side');
      left.append(h('div.nx-card-sec', h('div.nx-h', 'About this session'), h('p.nx-desc', s.desc), h('div.nx-tags', { html: s.tags.map((t) => `<span class="tag">#${esc(t)}</span>`).join('') })));
      // roster
      const ros = h('div.nx-card-sec', h('div.nx-h', { html: `Roster <span>${s.players.length + (here ? 1 : 0)}/${s.slots}</span>` }));
      const tbl = h('div.nx-roster');
      const rows = [...(here ? [{ name: 'You', rating: Match.profile.rating, ping: s.ping, ready: Match.ready, car: 'ControlVehicle', me: true }] : []), ...s.players];
      for (const pl of rows) {
        const isHost = pl.name === s.host, friend = Contacts.isContact(pl.name);
        const r = h('div.nx-pl' + (pl.me ? '.me' : ''), { html: `${face(pl.me ? 'You' : pl.name, 40)}<b>${esc(pl.me ? 'You' : Contacts.people.has(pl.name) ? Contacts.person(pl.name).handle : pl.name)}${isHost ? ' <em>HOST</em>' : ''}${friend ? ' <em class="fr">FRIEND</em>' : ''}</b><span>${esc(pl.car || '')}</span><span class="num">${pl.rating}</span><span class="ping ${pingCls(pl.ping)}">${pl.ping} ms</span><span class="rd ${pl.ready ? 'y' : ''}">${pl.ready ? 'Ready' : 'Not ready'}</span>` });
        if (!pl.me) r.onclick = () => { if (Contacts.people.has(pl.name)) OS.launch('messaging', { person: pl.name }); else toast(`${pl.name} · ${pl.rating} SR`); };
        tbl.append(r);
      }
      for (let i = rows.length; i < s.slots; i++) tbl.append(h('div.nx-pl.empty', { html: `<i class="nx-face"></i><b>Open slot</b>` }));
      ros.append(tbl); left.append(ros);
      // wall
      const wall = h('div.nx-card-sec', h('div.nx-h', { html: `Wall <span>${s.wall.length} posts</span>` }));
      const post = h('div.nx-post'); const pi = h('input', { placeholder: 'Write on the wall…' }); const pb = h('button.btn.primary', 'Post');
      const doPost = () => { const v = pi.value.trim(); if (!v) return; Sessions.post(s.slug, v); render(); };
      pi.onkeydown = (e) => e.key === 'Enter' && doPost(); pb.onclick = doPost;
      post.append(face('You', 40), pi, pb); wall.append(post);
      for (const w of s.wall.slice(0, 12)) wall.append(h('div.nx-wpost', { html: `${face(w.from, 40)}<div><b>${esc(w.from)}</b><small>${ago(w.time)}</small><p>${esc(w.text)}</p></div>` }));
      left.append(wall);
      // side
      right.append(h('div.nx-card-sec', h('div.nx-h', 'Host'), h('div.nx-host', { html: `${face(s.host, 56)}<div><b>${esc(s.host)}</b><small>${s.mine ? 'This is you' : `${Contacts.isContact(s.host) ? 'In your contacts' : 'Session host'}`}</small></div>` })));
      right.append(h('div.nx-card-sec', h('div.nx-h', 'Rules'), h('div.nx-rules', { html: s.rules.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('') + `<div><span>Slots</span><b>${s.slots}</b></div><div><span>Region</span><b>${esc(regOf(s.region).name)}</b></div>` })));
      right.append(h('div.nx-card-sec', h('div.nx-h', 'Stats'), h('div.nx-rules', { html: `<div><span>Rating</span><b>★ ${s.rating}</b></div><div><span>Visits</span><b>${s.visits.toLocaleString()}</b></div><div><span>Created</span><b>${new Date(s.created).toLocaleDateString()}</b></div>` })));
      cols.append(left, right); pg.append(cols);
      return pg;
    }
    async function connect(s) {
      if (s.locked && !s.mine) {
        const inp = h('input', { type: 'password', placeholder: 'Session password' });
        const r = await dialog({ title: 'Password required', body: h('div.field', inp), icon: 'lock', buttons: [{ id: 'c', label: 'Cancel' }, { id: 'ok', label: 'Connect', primary: true }] });
        if (r !== 'ok') return; if (!inp.value) return toast('Wrong password');
      }
      if (Match.phase !== 'idle' && Match.session !== s.slug) { const r = await dialog({ title: 'Leave current lobby?', body: 'You are already in a lobby or matchmaking queue.', buttons: [{ id: 'c', label: 'Stay' }, { id: 'l', label: 'Switch', primary: true }] }); if (r !== 'l') return; Match.leave(); }
      const ov = h('div.nx-connecting', { html: `<div class="nx-spin"></div><b>Connecting to ${esc(s.title)}</b><small>${esc(regOf(s.region).name)} · ${s.ping} ms · handshake…</small>` });
      root.append(ov); Sound.open();
      setTimeout(() => { $(ov, 'small').textContent = 'Syncing vehicle & livery…'; }, 700);
      setTimeout(() => { ov.remove(); Match.joinSession(s); Sound.success(); toast(`Connected to ${s.title}`); render(); }, 1500);
    }
    function trackSVG(s) {
      const r = (i) => Math.sin(i * 12.9898 + s.hue) * 43758.5453 % 1;
      const pts = [...Array(14)].map((_, i) => { const a = (i / 14) * Math.PI * 2, rr = 0.7 + Math.abs(r(i)) * 0.3; return [300 + Math.cos(a) * 240 * rr, 110 + Math.sin(a) * 80 * rr]; });
      const d = pts.map((p, i) => { const n = pts[(i + 1) % pts.length]; const m = [(p[0] + n[0]) / 2, (p[1] + n[1]) / 2]; return (i ? '' : `M${(pts[13][0] + p[0]) / 2},${(pts[13][1] + p[1]) / 2}`) + `Q${p[0]},${p[1]} ${m[0]},${m[1]}`; }).join(' ');
      return `<svg viewBox="0 0 600 220"><path d="${d}" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="22" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="10 10" stroke-linejoin="round"/></svg>`;
    }
    const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`; };

    /* ---- frontier://host ---- */
    function pHost() {
      const pg = h('div.nx-page.nx-hostp');
      pg.append(h('h1', 'Host a session'), h('div.dim', 'Your session gets its own frontier:// page that anyone can find, bookmark and connect to.'));
      const st = { title: '', desc: '', mode: MODES[0], map: MAPS[0].id, region: 'af-s', slots: 12, ranked: false, locked: false, tags: '' };
      const form = h('div.nx-form');
      const row = (label, el) => form.append(h('div.nx-frow', h('label', label), el));
      const ti = h('input', { placeholder: 'e.g. Friday Night Drift Club', maxlength: 48 }); ti.oninput = () => (st.title = ti.value);
      const de = h('textarea', { placeholder: 'What is this session about? Rules, vibe, prizes…', rows: 3 }); de.oninput = () => (st.desc = de.value);
      const sel = (opts, k) => { const s = h('select.nx-sel', ...opts.map(([v, l]) => h('option', { value: v, selected: v === st[k] }, l))); s.onchange = () => (st[k] = isNaN(+s.value) ? s.value : +s.value); return s; };
      const tg = h('input', { placeholder: 'tags, comma separated' }); tg.oninput = () => (st.tags = tg.value);
      row('Title', ti); row('Description', de);
      row('Mode', sel(MODES.map((m) => [m, m]), 'mode')); row('Track', sel(MAPS.map((m) => [m.id, `${m.name} · ${m.len}`]), 'map'));
      row('Region', sel(REGIONS.map((r) => [r.id, `${r.name} (~${r.base} ms)`]), 'region')); row('Slots', sel([[8, '8 players'], [12, '12 players'], [16, '16 players']], 'slots'));
      row('Tags', tg);
      row('Ranked', Switch(false, (v) => (st.ranked = v))); row('Password', Switch(false, (v) => (st.locked = v)));
      const pub = h('button.btn.primary.lg', { html: icon('globe') + 'Publish session' });
      pub.onclick = () => {
        if (!st.title.trim()) return toast('Give your session a title');
        const s = Sessions.host({ ...st, title: st.title.trim(), desc: st.desc.trim() || 'Hosted from Nexus.', tags: st.tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean) });
        Sound.success(); toast('Session published'); go(Sessions.url(s));
        Match.joinSession(s);
      };
      form.append(h('div.nx-frow', h('label'), pub));
      pg.append(form);
      return pg;
    }
    function pBookmarks() {
      const pg = h('div.nx-page.nx-listp', h('h1', 'Bookmarks'));
      if (!Sessions.bookmarks.length) pg.append(h('div.dim', 'Tap the star on any session page to save it here.'));
      for (const slug of Sessions.bookmarks) { const s = Sessions.get(slug); const r = h('div.nx-lrow'); r.append(s ? link(Sessions.url(s), `<b>${esc(s.title)}</b><small>frontier://lobby/${esc(slug)} · ${s.players.length}/${s.slots} · ${s.status}</small>`, 'lrow') : h('div', { html: `<b>${esc(slug)}</b><small>Session offline</small>` })); const x = h('button.icon-btn.ghost', { html: icon('trash') }); x.onclick = () => { Sessions.toggleBookmark(slug); render(); }; r.append(x); pg.append(r); }
      return pg;
    }
    function pHistory() {
      const pg = h('div.nx-page.nx-listp', h('div.row', h('h1.grow', 'History')));
      const clr = h('button.btn', 'Clear history'); clr.onclick = () => { Sessions.clearHistory(); render(); }; $(pg, '.row').append(clr);
      if (!Sessions.history.length) pg.append(h('div.dim', 'Nothing here yet.'));
      for (const it of Sessions.history) pg.append(h('div.nx-lrow', link(it.url, `<b>${esc(it.title)}</b><small>${esc(it.url)} · ${ago(it.at)}</small>`, 'lrow')));
      return pg;
    }
    function pServers() {
      const pg = h('div.nx-page.nx-listp', h('h1', 'Server status'), h('div.dim', 'Frontier master servers and relay regions.'));
      const g = h('div.nx-servers');
      for (const r of REGIONS) { const n = Sessions.list.filter((s) => s.region === r.id); const pl = n.reduce((a, s) => a + s.players.length, 0); g.append(h('div.nx-srv', { html: `<div class="row"><b class="grow">${r.name}</b><span class="ping ${pingCls(r.base)}">${r.base} ms</span></div><div class="nx-bars">${[...Array(24)].map(() => `<i style="height:${20 + Math.random() * 80}%"></i>`).join('')}</div><small>${n.length} sessions · ${pl} players · Operational</small>` })); }
      pg.append(g);
      return pg;
    }
    function p404(p) {
      const pg = h('div.nx-page.nx-404', { html: `<div class="nx-404n">404</div><h1>This session doesn't exist</h1><div class="dim">The host may have closed it, or the address <code>${esc(url())}</code> is mistyped.</div>` });
      const b = link(`frontier://search?q=${encodeURIComponent(p.path || p.route)}`, 'Search for similar sessions →', 'btnlink'); pg.append(b);
      return pg;
    }

    load(false);
    let live = 0;
    ctx.own(Sessions.on('tick', () => { if (!ctx.visible) return; chrome(); if (++live % 2) return; const p = parse(url()); if ((p.route === 'lobby' || p.route === 'home') && !root.contains(document.activeElement)) { const y = view.scrollTop; render(); view.scrollTop = y; } }));
    ctx.own(Match.on('change', () => ctx.visible && chrome()));
    return {
      onIntent(i) { if (i?.url) { if (url() === 'frontier://home' && tab().hist.length === 1) { tab().hist = [i.url]; tab().idx = 0; save(); load(true); } else go(i.url); } },
      onBack() { if (tab().idx > 0) { tab().idx--; load(false); return true; } return false; },
      onResume() { chrome(); },
    };
  },
});
