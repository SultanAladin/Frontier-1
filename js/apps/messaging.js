// Messaging+ — contacts & chat. Three-column desktop messenger layout:
//   left   : conversations (+ New Message Requests, online dots, unread), Contacts tab, search results, FAB
//   middle : chat header with participants, bubbles (grey in / accent out), receipts, typing, composer
//   right  : conversation info — avatars, presence, Call Group / Video Chat, search, colour, emoji, shared photos
import { OS } from '../core/os.js';
import { Store } from '../core/store.js';
import { h, esc, $, $$ } from '../core/util.js';
import { toast, dialog, sheet } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { personaURL, photoURL } from '../core/persona.js';
import { Contacts, ago, clock } from '../services/contacts.js';
import { Sessions } from '../services/sessions.js';
import { Match, MAPS } from '../services/match.js';
import { Wallet } from '../services/wallet.js';
import { Vehicle } from '../core/vehicle.js';

/* ---- messenger-specific glyphs (stroke icons, 24 grid) ---- */
const P = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>', plus: '<path d="M12 5v14M5 12h14"/>', phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>', image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  plusc: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>', clip: '<path d="m20 11-8.5 8.5a5 5 0 0 1-7-7L13 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L14 7"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="2.4"/>', like: '<path d="M7 11v9H4v-9zM7 11l4-8a2.5 2.5 0 0 1 2.5 3L13 10h6a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 17.8 20H7"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>', send: '<path d="m4 12 16-8-6 16-2.5-6.5z"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>', back: '<path d="m15 5-7 7 7 7"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.8"/><path d="M16 14.2a5 5 0 0 1 6 4.8"/>', chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', micoff: '<path d="M3 3l18 18M9 9v2a3 3 0 0 0 5 2.2M15 9.5V6a3 3 0 0 0-6-.5M5 11a7 7 0 0 0 11.5 5.4M19 11a7 7 0 0 1-.6 2.8M12 18v3"/>',
  end: '<path d="M3 15c5-5 13-5 18 0l-2.5 3-3.5-1.5V14a10 10 0 0 0-6 0v2.5L5.5 18z"/>', star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>', pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>', brush: '<path d="M14 4l6 6-8 8H6v-6z"/><path d="M4 20l2-2"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.5 9.3c-.5-.9-1.4-1.3-2.5-1.3-1.5 0-2.6.8-2.6 2s1.1 1.7 2.6 2 2.6.8 2.6 2-1.1 2-2.6 2c-1.1 0-2-.4-2.5-1.3M12 6.5v11"/>', file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>', bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>', block: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  userplus: '<circle cx="10" cy="8" r="4"/><path d="M3 21a7 7 0 0 1 14 0M19 8v6M16 11h6"/>', check: '<path d="m5 12 5 5L20 7"/>', up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
};
const I = (k, cls = '') => `<svg class="mx-i ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${P[k]}</svg>`;
const COLORS = ['#0a84ff', '#30d158', '#ff375f', '#ff9f0a', '#bf5af2', '#64d2ff', '#ffd60a', '#ff6a1a'];
const EMOJIS = ['👍', '❤️', '😂', '🔥', '🏁', '🚀', '😎', '🥞', '🏆', '⚡', '🤖', '👏'];
const PICKER = ['😀', '😂', '😅', '😍', '😎', '🤔', '😮', '😢', '😡', '👍', '👎', '👏', '🙌', '🔥', '💯', '🏁', '🏆', '🚗', '🏎️', '⚡', '🛞', '🔧', '🎮', '🤖', '❤️', '💙', '💚', '⭐', '🎉', '👀', '🙏', '💪'];

const ava = (pid, size = 48, online) => { const p = Contacts.person(pid); return `<span class="mx-ava" style="--s:${size}px"><img src="${personaURL(p.name)}" alt="">${online ?? (pid !== 'me' && p.online) ? '<i class="mx-dot"></i>' : ''}</span>`; };
const convAva = (c, size = 48) => {
  if (c.type === 'dm') return ava(c.members[0], size);
  const [a, b] = c.members;
  return `<span class="mx-ava duo" style="--s:${size}px"><img src="${personaURL(Contacts.person(a).name)}" alt=""><img src="${personaURL(Contacts.person(b || a).name)}" alt="">${Contacts.online(c) ? '<i class="mx-dot"></i>' : ''}</span>`;
};
const preview = (c) => {
  const m = Contacts.last(c); if (!m) return 'No messages yet';
  const who = m.from === 'me' ? 'You: ' : c.type === 'group' && m.from !== 'system' ? Contacts.person(m.from).name.split(' ')[0] + ': ' : '';
  const body = m.kind === 'photo' ? (m.from === 'me' ? 'sent a photo' : 'sent a photo') : m.kind === 'like' ? m.text : m.kind === 'invite' ? 'sent a lobby invite' : m.kind === 'location' ? 'shared a location' : m.kind === 'livery' ? 'shared a livery' : m.kind === 'coins' ? 'sent coins' : m.kind === 'file' ? 'sent a file' : m.text;
  return who + body;
};
const hl = (text, q) => { const s = esc(text); if (!q) return s; const i = text.toLowerCase().indexOf(q.toLowerCase()); if (i < 0) return s; return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length)); };

OS.register({
  id: 'messaging', name: 'Messaging+', category: 'Social', version: '1.0.0', size: 24, rating: 4.8, dev: 'Frontier Social', system: true,
  icon: { bg: ['#4facfe', '#0062ff'], art: 'messaging' },
  desc: 'Your contacts and conversations. Direct messages and groups with players, read receipts, photos, lobby invites, coin transfers and group voice/video calls.',
  create(ctx) {
    const root = ctx.root; root.classList.add('mx');
    if (Store.get('mx.light', false)) root.classList.add('light');
    let cur = null, leftTab = 'chats', query = '', inQuery = '', inOpen = false, inIdx = 0, rightOpen = true;

    /* ---------------- skeleton ---------------- */
    root.innerHTML = `
      <header class="mx-top"><div class="mx-logo"><svg viewBox="0 0 40 40"><defs><linearGradient id="mxg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#0a7cff"/><stop offset=".6" stop-color="#5b5cff"/><stop offset="1" stop-color="#b44cff"/></linearGradient></defs><circle cx="20" cy="20" r="18" fill="url(#mxg)"/><path d="m10 24 6.5-7 3.5 3.5 6.5-3.5L20 24l-3.5-3.5z" fill="#fff"/></svg><b>Messaging<span>+</span></b></div>
        <label class="mx-search">${I('search')}<input placeholder="Search contacts, groups and messages…" spellcheck="false"><button class="mx-x" hidden>${I('close')}</button></label>
        <div class="mx-topr"><button class="mx-circ mx-theme" title="Theme">${I('sun')}</button><span class="mx-me">${ava('me', 44, false)}</span></div></header>
      <div class="mx-cols">
        <aside class="mx-left"><div class="mx-tabs"><button data-t="chats" class="on">${I('chat')}Chats<i class="mx-badge" hidden></i></button><button data-t="contacts">${I('users')}Contacts</button></div>
          <div class="mx-list"></div>
          <button class="mx-fab" title="New message">${I('plus')}</button>
          <button class="mx-lightbtn"><span class="mx-tip">Light Mode</span>${I('moon')}</button></aside>
        <main class="mx-mid"></main>
        <aside class="mx-right"></aside>
      </div>`;
    const list = $(root, '.mx-list'), mid = $(root, '.mx-mid'), right = $(root, '.mx-right'), search = $(root, '.mx-search input'), sx = $(root, '.mx-x');

    const setLight = (v) => { root.classList.toggle('light', v); Store.set('mx.light', v); $(root, '.mx-tip').textContent = v ? 'Dark Mode' : 'Light Mode'; $(root, '.mx-lightbtn').innerHTML = `<span class="mx-tip">${v ? 'Dark Mode' : 'Light Mode'}</span>` + I(v ? 'sun' : 'moon'); $(root, '.mx-theme').innerHTML = I(v ? 'moon' : 'sun'); };
    setLight(root.classList.contains('light'));
    $(root, '.mx-lightbtn').onclick = () => { Sound.tick(); setLight(!root.classList.contains('light')); };
    $(root, '.mx-theme').onclick = () => { Sound.tick(); setLight(!root.classList.contains('light')); };
    $(root, '.mx-me').onclick = () => OS.launch('settings', { page: 'profile' });
    $$(root, '.mx-tabs button').forEach((b) => (b.onclick = () => { leftTab = b.dataset.t; $$(root, '.mx-tabs button').forEach((x) => x.classList.toggle('on', x === b)); renderLeft(); }));
    search.oninput = () => { query = search.value; sx.hidden = !query; renderLeft(); };
    search.onkeydown = (e) => { if (e.key === 'Escape') { search.value = ''; query = ''; sx.hidden = true; renderLeft(); search.blur(); } if (e.key === 'Enter') { const f = $(list, '.mx-row'); f?.click(); } };
    sx.onclick = (e) => { e.preventDefault(); search.value = ''; query = ''; sx.hidden = true; renderLeft(); };
    $(root, '.mx-fab').onclick = () => newMessage();

    /* ---------------- left column ---------------- */
    function renderLeft() {
      const unread = Contacts.totalUnread, badge = $(root, '.mx-badge'); badge.hidden = !unread; badge.textContent = unread;
      list.innerHTML = '';
      if (query.trim()) return renderSearch();
      if (leftTab === 'contacts') return renderContacts();
      const reqs = Contacts.requests;
      if (reqs.length) {
        const names = reqs.map((c) => Contacts.person(c.members[0]).name.split(' ')[0]);
        const r = h('div.mx-row.req', { html: `<span class="mx-ava duo req" style="--s:52px"><img src="${personaURL(Contacts.person(reqs[0].members[0]).name)}"><b>${reqs.length}</b></span><div class="mx-rt"><b>New Message Requests</b><small>From ${esc(names.join(' and '))}</small></div>` });
        r.onclick = () => openRequests(); list.append(r);
      }
      for (const c of Contacts.inbox) list.append(convRow(c));
    }
    function convRow(c, q) {
      const m = Contacts.last(c), un = Contacts.unread(c), typing = Contacts.typing[c.id];
      const r = h('div.mx-row' + (cur === c.id ? '.on' : '') + (un ? '.unread' : ''), { html: `${convAva(c, 52)}<div class="mx-rt"><b>${hl(Contacts.title(c), q)}</b><small>${typing ? '<em>typing…</em>' : `<span class="ell">${esc(preview(c))}</span>`}${m ? ` · ${ago(m.time)}` : ''}</small></div>${un ? `<i class="mx-un">${un}</i>` : c.muted ? I('bell', 'muted') : ''}` });
      r.onclick = () => open(c.id);
      r.oncontextmenu = (e) => { e.preventDefault(); convMenu(c); };
      return r;
    }
    function renderContacts() {
      const favs = Contacts.favorites.filter((id) => Contacts.isContact(id));
      const top = h('div.mx-chead', { html: `<b>${Contacts.contacts.length} contacts</b><span class="mx-on">${Contacts.contactList.filter((p) => p.online).length} online</span>` });
      const add = h('button.mx-pill', { html: I('userplus') + 'Find players' }); add.onclick = findPlayers; top.append(add);
      list.append(top);
      if (favs.length) {
        const fr = h('div.mx-favs');
        for (const id of favs) { const p = Contacts.person(id); const f = h('div.mx-fav', { html: `${ava(id, 64)}<small>${esc(p.name.split(' ')[0])}</small>` }); f.onclick = () => open(Contacts.dmWith(id).id); fr.append(f); }
        list.append(h('div.mx-sec', 'Favourites'), fr);
      }
      let letter = '';
      for (const p of Contacts.contactList) {
        const L = p.name[0].toUpperCase(); if (L !== letter) { letter = L; list.append(h('div.mx-sec', L)); }
        list.append(contactRow(p));
      }
    }
    function contactRow(p, q, isContact = true) {
      const r = h('div.mx-row', { html: `${ava(p.id, 48)}<div class="mx-rt"><b>${hl(p.name, q)}</b><small>@${hl(p.handle, q)} · ${esc(p.bio || '')}</small></div>` });
      if (isContact) { r.onclick = () => open(Contacts.dmWith(p.id).id); r.oncontextmenu = (e) => { e.preventDefault(); contactMenu(p); }; }
      else { const b = h('button.mx-pill.sm', { html: I('userplus') + 'Add' }); b.onclick = (e) => { e.stopPropagation(); Contacts.addContact(p.id); toast(`${p.name} added to contacts`); renderLeft(); }; r.append(b); r.onclick = () => open(Contacts.dmWith(p.id).id); }
      return r;
    }
    function renderSearch() {
      const q = query.trim(), R = Contacts.search(q);
      const sec = (t, n) => list.append(h('div.mx-sec', { html: `${t} <span>${n}</span>` }));
      if (!R.contacts.length && !R.people.length && !R.convs.length && !R.messages.length) { list.append(h('div.mx-empty', { html: `${I('search')}<b>No results for “${esc(q)}”</b><small>Try a name, @handle, car or a word from a message.</small>` })); return; }
      if (R.contacts.length) { sec('Contacts', R.contacts.length); R.contacts.forEach((p) => list.append(contactRow(p, q))); }
      if (R.convs.length) { sec('Groups', R.convs.length); R.convs.forEach((c) => list.append(convRow(c, q))); }
      if (R.messages.length) {
        sec('Messages', R.messages.length);
        for (const { c, m } of R.messages) {
          const r = h('div.mx-row.msg', { html: `${m.from === 'me' ? convAva(c, 44) : ava(m.from, 44)}<div class="mx-rt"><b>${esc(Contacts.title(c))}</b><small class="ell">${m.from === 'me' ? 'You: ' : ''}${hl(m.text, q)}</small></div><small class="mx-when">${ago(m.time)}</small>` });
          r.onclick = () => { open(c.id); requestAnimationFrame(() => flash(m.id)); };
          list.append(r);
        }
      }
      if (R.people.length) { sec('More players', R.people.length); R.people.forEach((p) => list.append(contactRow(p, q, false))); }
    }

    /* ---------------- middle: chat ---------------- */
    let msgs, typingEl;
    function open(id) {
      cur = id; Contacts.markRead(id); inQuery = ''; inOpen = false;
      renderLeft(); renderChat(); renderRight();
    }
    function renderChat() {
      const c = Contacts.conv(cur);
      mid.innerHTML = '';
      if (!c) { mid.innerHTML = `<div class="mx-blank">${I('chat')}<b>Select a conversation</b><small>Or start a new one with the + button. Contacts are searchable from the bar above.</small></div>`; return; }
      root.style.setProperty('--mx-acc', c.color);
      const head = h('div.mx-chathead');
      const title = h('div.mx-ct', { html: `<b>${esc(Contacts.title(c))}</b><small>${c.type === 'dm' ? Contacts.presence(c.members[0]) : `${c.members.length + 1} members${Contacts.online(c) ? ' · active now' : ''}`}</small>` });
      const people = h('div.mx-people', { html: c.members.slice(0, 3).map((id) => ava(id, 40, false)).join('') });
      const addp = h('button.mx-circ.sm', { html: I('plus'), title: 'Add people' }); addp.onclick = () => addPeople(c);
      const info = h('button.mx-circ.sm' + (rightOpen ? '.on' : ''), { html: I('info'), title: 'Conversation info' }); info.onclick = () => { rightOpen = !rightOpen; root.classList.toggle('noinfo', !rightOpen); info.classList.toggle('on', rightOpen); };
      head.append(title, h('div.spacer'), people, addp, info);
      mid.append(head);
      if (inOpen) mid.append(inSearchBar(c));
      if (c.request) {
        const p = Contacts.person(c.members[0]);
        const bar = h('div.mx-reqbar', { html: `<div><b>${esc(p.name)} wants to message you</b><small>They won’t know you’ve seen it until you accept.</small></div>` });
        const acc = h('button.mx-pill.pri', 'Accept'), del = h('button.mx-pill', 'Delete'), blk = h('button.mx-pill', 'Block');
        acc.onclick = () => { Contacts.acceptRequest(c.id); toast(`${p.name} added to contacts`); open(c.id); };
        del.onclick = () => { Contacts.remove(c.id); cur = null; renderAll(); };
        blk.onclick = () => { Contacts.block(p.id); Contacts.remove(c.id); cur = null; renderAll(); toast(`${p.name} blocked`); };
        bar.append(h('div.row', acc, del, blk)); mid.append(bar);
      }
      msgs = h('div.mx-msgs');
      mid.append(msgs, composer(c));
      renderMsgs(true);
    }
    function renderMsgs(stick) {
      const c = Contacts.conv(cur); if (!c || !msgs) return;
      const atBottom = stick || msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 80;
      msgs.innerHTML = '';
      const all = c.msgs, lastMine = [...all].reverse().find((m) => m.from === 'me');
      let prevT = 0;
      for (let i = 0; i < all.length; i++) {
        const m = all[i], next = all[i + 1], prev = all[i - 1];
        if (m.time - prevT > 3600000) msgs.append(h('div.mx-day', dayLabel(m.time)));
        prevT = m.time;
        if (m.kind === 'system') { msgs.append(h('div.mx-sys', m.text)); continue; }
        const mine = m.from === 'me', first = !prev || prev.from !== m.from || m.time - prev.time > 300000 || prev.kind === 'system';
        const last = !next || next.from !== m.from || next.time - m.time > 300000 || next.kind === 'system';
        const row = h('div.mx-m' + (mine ? '.out' : '.in') + (first ? '.first' : '') + (last ? '.last' : ''), { 'data-id': m.id });
        if (!mine && c.type === 'group' && first) row.append(h('div.mx-name', Contacts.person(m.from).name.split(' ')[0]));
        const line = h('div.mx-line');
        const avs = h('div.mx-mava', { html: last ? ava(m.from, 40, false) : '' });
        const b = bubble(m, c);
        if (inQuery && m.kind === 'text' && m.text.toLowerCase().includes(inQuery.toLowerCase())) b.classList.add('hit');
        if (mine) line.append(b, avs); else line.append(avs, b);
        row.append(line);
        if (m.react) row.append(h('div.mx-react', m.react));
        if (last) {
          const lbl = mine ? (m === lastMine ? (c.seenBy >= m.time ? `Message seen ${clock(c.seenBy)}` : `Message sent ${clock(m.time)}`) : clock(m.time)) : `Message seen ${clock(Math.max(m.time, Math.min(Date.now(), c.readAt)))}`;
          row.append(h('div.mx-meta', lbl));
        }
        // reactions / options on long-press / right-click
        b.oncontextmenu = (e) => { e.preventDefault(); msgMenu(c, m, b); };
        let lp; b.addEventListener('pointerdown', () => { lp = setTimeout(() => msgMenu(c, m, b), 550); }); b.addEventListener('pointerup', () => clearTimeout(lp)); b.addEventListener('pointerleave', () => clearTimeout(lp));
        b.ondblclick = () => { Contacts.react(c.id, m.id, '❤️'); };
        msgs.append(row);
      }
      const tp = Contacts.typing[cur];
      if (tp) msgs.append(h('div.mx-m.in.first.last', h('div.mx-line', h('div.mx-mava', { html: ava(tp, 40, false) }), h('div.mx-b.typing', { html: '<i></i><i></i><i></i>' }))));
      if (atBottom) requestAnimationFrame(() => (msgs.scrollTop = msgs.scrollHeight));
    }
    function bubble(m, c) {
      const mine = m.from === 'me';
      switch (m.kind) {
        case 'photo': { const b = h('div.mx-b.photo', { html: `<img src="${photoURL(m.seed)}" alt="">` }); b.onclick = () => viewPhoto(m); return b; }
        case 'like': return h('div.mx-b.like', m.text);
        case 'invite': {
          const s = Sessions.get(m.session), map = s && MAPS.find((x) => x.id === s.map);
          const b = h('div.mx-b.card', { html: `<div class="mx-card-banner" style="--hue:${s?.hue ?? 200}">${I('flag')}<span>LOBBY INVITE</span></div><div class="mx-card-body"><b>${esc(s?.title || m.text)}</b><small>${s ? `${esc(s.mode)} · ${esc(map.name)} · ${s.players.length}/${s.slots}` : 'Session ended'}</small><small class="mono">${s ? esc(Sessions.url(s)) : ''}</small></div>` });
          if (s) { const j = h('button.mx-pill.pri', 'Open lobby'); j.onclick = () => OS.launch('lobbies', { url: Sessions.url(s) }); b.append(j); }
          return b;
        }
        case 'location': { const b = h('div.mx-b.card', { html: `<div class="mx-card-map"><i></i>${I('pin')}</div><div class="mx-card-body"><b>${esc(m.text)}</b><small>Shared location · tap to navigate</small></div>` }); b.onclick = () => OS.launch('navigation'); return b; }
        case 'livery': { const b = h('div.mx-b.card', { html: `<div class="mx-card-livery" style="--a:${m.colors?.[0] || '#ff6a1a'};--b:${m.colors?.[1] || '#111'}">${I('brush')}</div><div class="mx-card-body"><b>${esc(m.text)}</b><small>Livery · tap to open in Paint</small></div>` }); b.onclick = () => OS.launch('paint'); return b; }
        case 'coins': return h('div.mx-b.card.coins', { html: `<div class="mx-card-coin">${I('coin')}</div><div class="mx-card-body"><b>${esc(m.text)}</b><small>${mine ? 'Sent from your wallet' : 'Added to your wallet'}</small></div>` });
        case 'file': return h('div.mx-b.card.file', { html: `<div class="mx-card-coin">${I('file')}</div><div class="mx-card-body"><b>${esc(m.text)}</b><small>${esc(m.sub || 'Setup file')}</small></div>` });
        default: return h('div.mx-b', { html: linkify(esc(m.text)) });
      }
    }
    const linkify = (s) => s.replace(/frontier:\/\/lobby\/([a-z0-9-]+)/g, '<a data-url="frontier://lobby/$1">frontier://lobby/$1</a>');
    mid.addEventListener('click', (e) => { const a = e.target.closest('a[data-url]'); if (a) OS.launch('lobbies', { url: a.dataset.url }); });
    const dayLabel = (t) => { const d = new Date(t), n = new Date(); const same = d.toDateString() === n.toDateString(); return same ? `Today ${clock(t)}` : d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) + ' ' + clock(t); };
    function composer(c) {
      const bar = h('div.mx-compose');
      const tools = [['cam', 'Camera', () => sendPhoto(c, Math.floor(Math.random() * 999))], ['image', 'Gallery', () => gallery(c)], ['plusc', 'More', (b) => moreMenu(c, b)], ['clip', 'Attach', () => attach(c)]];
      for (const [k, t, fn] of tools) { const b = h('button.mx-tool', { html: I(k), title: t }); b.onclick = () => { Sound.tick(); fn(b); }; bar.append(b); }
      const inp = h('input.mx-input', { placeholder: c.request ? 'Accept the request to reply' : 'Type something here…', disabled: !!c.request });
      const emo = h('button.mx-tool', { html: I('smile'), title: 'Emoji' });
      const like = h('button.mx-tool.like', { html: c.emoji === '👍' ? I('like') : `<span class="mx-emo">${c.emoji}</span>`, title: 'Send ' + c.emoji });
      const send = () => { const v = inp.value.trim(); if (!v) return; Contacts.send(c.id, v); inp.value = ''; upd(); Sound.blip?.('ui', 1200, 0.05, 'sine', 0.1, 400); };
      const upd = () => { like.innerHTML = inp.value.trim() ? I('send') : c.emoji === '👍' ? I('like') : `<span class="mx-emo">${c.emoji}</span>`; };
      inp.oninput = upd; inp.onkeydown = (e) => { if (e.key === 'Enter') send(); };
      like.onclick = () => { if (inp.value.trim()) return send(); Contacts.send(c.id, c.emoji, 'like'); Sound.tap(); };
      emo.onclick = () => { const pop = h('div.mx-pop.emoji'); for (const e of PICKER) { const b = h('button', e); b.onclick = () => { inp.value += e; upd(); inp.focus(); }; pop.append(b); } popover(pop, emo, 'up'); };
      bar.append(h('div.mx-field', inp, emo), like);
      setTimeout(() => !c.request && inp.focus({ preventScroll: true }), 50);
      return bar;
    }
    function inSearchBar(c) {
      const bar = h('div.mx-insearch');
      const inp = h('input', { placeholder: 'Search in conversation', value: inQuery }); const cnt = h('small');
      const hits = () => $$(msgs, '.mx-b.hit');
      const go = (d) => { const H = hits(); cnt.textContent = H.length ? `${((inIdx % H.length) + H.length) % H.length + 1} of ${H.length}` : inQuery ? 'No results' : ''; if (!H.length) return; inIdx += d; const el = H[((inIdx % H.length) + H.length) % H.length]; H.forEach((x) => x.classList.remove('cur')); el.classList.add('cur'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); cnt.textContent = `${((inIdx % H.length) + H.length) % H.length + 1} of ${H.length}`; };
      inp.oninput = () => { inQuery = inp.value; inIdx = 0; renderMsgs(); go(0); };
      inp.onkeydown = (e) => { if (e.key === 'Enter') go(e.shiftKey ? 1 : -1); if (e.key === 'Escape') close(); };
      const up = h('button.mx-circ.sm', { html: I('up') }), dn = h('button.mx-circ.sm', { html: I('down') }), x = h('button.mx-circ.sm', { html: I('close') });
      up.onclick = () => go(-1); dn.onclick = () => go(1);
      const close = () => { inQuery = ''; inOpen = false; bar.remove(); renderMsgs(); };
      x.onclick = close;
      bar.append(I('search'), inp, cnt, up, dn, x);
      setTimeout(() => { inp.focus(); if (inQuery) go(0); }, 30);
      return bar;
    }
    function flash(mid_) { const el = $(msgs, `[data-id="${mid_}"] .mx-b`); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1600); } }

    /* ---------------- right: info ---------------- */
    function renderRight() {
      const c = Contacts.conv(cur);
      right.innerHTML = '';
      if (!c) return;
      const isDm = c.type === 'dm', p = isDm && Contacts.person(c.members[0]);
      const top = h('div.mx-info-top', { html: `${isDm ? `<span class="mx-big">${ava(p.id, 108)}</span>` : `<span class="mx-big duo"><img src="${personaURL(Contacts.person(c.members[0]).name)}"><img src="${personaURL(Contacts.person(c.members[1] || c.members[0]).name)}">${Contacts.online(c) ? '<i class="mx-dot"></i>' : ''}</span>`}
        <b>${esc(Contacts.title(c))}</b><small>${isDm ? `${Contacts.presence(p.id)}` : Contacts.online(c) ? 'active now' : `${c.members.length + 1} members`}</small>${isDm ? `<small class="dim">@${esc(p.handle)} · ${esc(p.bio || '')}${p.car ? ' · ' + esc(p.car) : ''}</small>` : ''}` });
      const call = h('button.mx-btn', { html: I('phone') + (isDm ? 'Call' : 'Call Group') }), vid = h('button.mx-btn', { html: I('video') + 'Video Chat' });
      call.onclick = () => startCall(c, false); vid.onclick = () => startCall(c, true);
      right.append(top, h('div.mx-btns', call, vid));
      const opts = h('div.mx-opts');
      const opt = (label, ic, fn, extraHTML = '') => { const o = h('button.mx-opt', { html: `<span>${label}</span>${extraHTML || I(ic)}` }); o.onclick = (e) => fn(o, e); opts.append(o); return o; };
      opt('Search in Conversation', 'search', () => { if (inOpen) { $(mid, '.mx-insearch input')?.focus(); return; } inOpen = true; inQuery = ''; renderChat(); });
      opt('Change Color', '', (o) => { const pop = h('div.mx-pop.colors'); for (const col of COLORS) { const b = h('button', { style: { background: col } }); if (col === c.color) b.classList.add('on'); b.onclick = () => { Contacts.update(c.id, { color: col }); closePop(); renderChat(); renderRight(); }; pop.append(b); } popover(pop, o, 'left'); }, `<i class="mx-swatch" style="background:${c.color}"></i>`);
      opt('Change Emoji', '', (o) => { const pop = h('div.mx-pop.emoji.small'); for (const e of EMOJIS) { const b = h('button', e); b.onclick = () => { Contacts.update(c.id, { emoji: e }); closePop(); renderChat(); renderRight(); }; pop.append(b); } popover(pop, o, 'left'); }, c.emoji === '👍' ? I('like') : `<span class="mx-emo">${c.emoji}</span>`);
      opt('Invite to Lobby', 'flag', () => inviteFlow(c));
      opt(c.muted ? 'Unmute Notifications' : 'Mute Notifications', 'bell', () => { Contacts.update(c.id, { muted: !c.muted }); renderRight(); toast(c.muted ? 'Muted' : 'Unmuted'); });
      if (isDm) {
        opt(Contacts.isContact(p.id) ? (Contacts.favorites.includes(p.id) ? 'Remove from Favourites' : 'Add to Favourites') : 'Add to Contacts', Contacts.isContact(p.id) ? 'star' : 'userplus', () => { Contacts.isContact(p.id) ? Contacts.toggleFavorite(p.id) : Contacts.addContact(p.id); renderRight(); renderLeft(); });
      } else {
        const mem = h('div.mx-members');
        for (const id of c.members) { const q = Contacts.person(id); const r = h('div.mx-mem', { html: `${ava(id, 36)}<span>${esc(q.name)}</span><small>${q.online ? 'Active' : ago(q.lastSeen)}</small>` }); r.onclick = () => open(Contacts.dmWith(id).id); mem.append(r); }
        const r = h('div.mx-mem', { html: `${ava('me', 36, false)}<span>You</span><small>Admin</small>` }); mem.append(r);
        right.append(opts); var memBlock = [h('div.mx-sh', { html: `${I('users')} Members · ${c.members.length + 1}` }), mem];
      }
      if (isDm) right.append(opts);
      const photos = c.msgs.filter((m) => m.kind === 'photo');
      const sh = h('div.mx-sh', { html: `${I('image')} Shared photos` });
      const grid = h('div.mx-photos');
      let showAll = false;
      const drawPhotos = () => { grid.innerHTML = ''; (showAll ? photos : photos.slice(-12)).slice().reverse().forEach((m) => { const t = h('div.mx-ph', { html: `<img src="${photoURL(m.seed)}" alt="">` }); t.onclick = () => viewPhoto(m); grid.append(t); }); if (!photos.length) grid.append(h('small.dim', 'No photos yet — share one with the camera or gallery buttons.')); };
      drawPhotos();
      right.append(sh, grid);
      if (photos.length > 12) { const more = h('button.mx-more', 'View More'); more.onclick = () => { showAll = !showAll; more.textContent = showAll ? 'View Less' : 'View More'; drawPhotos(); }; right.append(more); }
      if (memBlock) right.append(...memBlock);
      const priv = h('button.mx-priv', { html: `${I('info')} Privacy & Support` }); priv.onclick = () => privacy(c);
      right.append(h('div.spacer'), priv);
    }

    /* ---------------- popovers & menus ---------------- */
    let popEl = null;
    function closePop() { popEl?.remove(); popEl = null; }
    function popover(pop, anchor, dir = 'up') {
      closePop();
      const scrim = h('div.mx-popscrim'); scrim.onclick = closePop;
      const wrap = h('div.mx-popwrap', scrim, pop); popEl = wrap; root.append(wrap);
      const r = anchor.getBoundingClientRect(), R = root.getBoundingClientRect(), s = R.width / root.offsetWidth;
      const x = (r.left - R.left) / s, y = (r.top - R.top) / s, w = r.width / s, hh = r.height / s;
      requestAnimationFrame(() => {
        const pw = pop.offsetWidth, ph = pop.offsetHeight;
        if (dir === 'up') { pop.style.left = Math.min(root.offsetWidth - pw - 16, Math.max(16, x + w - pw)) + 'px'; pop.style.top = y - ph - 10 + 'px'; }
        else { pop.style.left = x - pw - 12 + 'px'; pop.style.top = Math.max(16, y + hh / 2 - ph / 2) + 'px'; }
        pop.classList.add('in');
      });
    }
    function menu(anchor, items, dir = 'up') {
      const pop = h('div.mx-pop.menu');
      for (const it of items) { const b = h('button' + (it.danger ? '.danger' : ''), { html: I(it.icon) + `<span>${esc(it.label)}</span>` }); b.onclick = () => { closePop(); it.action(); }; pop.append(b); }
      popover(pop, anchor, dir);
    }
    function msgMenu(c, m, b) {
      const pop = h('div.mx-pop.react');
      for (const e of ['❤️', '😂', '😮', '😢', '😡', '👍']) { const x = h('button', e); x.onclick = () => { Contacts.react(c.id, m.id, e); closePop(); }; pop.append(x); }
      if (m.kind === 'text') { const cp = h('button.txt', 'Copy'); cp.onclick = () => { navigator.clipboard?.writeText(m.text).catch(() => {}); toast('Copied'); closePop(); }; pop.append(cp); }
      if (m.from === 'me') { const del = h('button.txt.danger', 'Unsend'); del.onclick = () => { c.msgs.splice(c.msgs.indexOf(m), 1); Contacts.update(c.id, {}); closePop(); }; pop.append(del); }
      popover(pop, b, 'up');
    }
    function convMenu(c) {
      const anchor = $(list, '.mx-row.on') || list;
      menu(anchor, [
        { icon: 'bell', label: c.muted ? 'Unmute' : 'Mute', action: () => Contacts.update(c.id, { muted: !c.muted }) },
        { icon: 'check', label: 'Mark as read', action: () => Contacts.markRead(c.id) },
        { icon: 'trash', label: 'Delete conversation', danger: true, action: async () => { if (await dialog({ title: 'Delete conversation?', body: 'This removes the chat history from this device.', buttons: [{ id: 'c', label: 'Cancel' }, { id: 'd', label: 'Delete', primary: true }] }) === 'd') { Contacts.remove(c.id); if (cur === c.id) cur = null; renderAll(); } } },
      ], 'up');
    }
    function contactMenu(p) {
      sheetList(p.name, [
        { icon: 'chat', label: 'Message', action: () => open(Contacts.dmWith(p.id).id) },
        { icon: 'phone', label: 'Call', action: () => startCall(Contacts.dmWith(p.id), false) },
        { icon: 'star', label: Contacts.favorites.includes(p.id) ? 'Remove from favourites' : 'Add to favourites', action: () => { Contacts.toggleFavorite(p.id); renderLeft(); } },
        { icon: 'trash', label: 'Remove contact', action: () => { Contacts.removeContact(p.id); renderLeft(); toast(`${p.name} removed`); } },
        { icon: 'block', label: 'Block', action: () => { Contacts.block(p.id); renderAll(); toast(`${p.name} blocked`); } },
      ]);
    }
    function sheetList(title, items) {
      const body = h('div.mx-sheetlist');
      const s = sheet(body, { title });
      for (const it of items) { const b = h('button', { html: I(it.icon) + `<span>${esc(it.label)}</span>` }); b.onclick = () => { s.close?.(); it.action(); }; body.append(b); }
    }
    function moreMenu(c, anchor) {
      menu(anchor, [
        { icon: 'flag', label: 'Lobby invite', action: () => inviteFlow(c) },
        { icon: 'pin', label: 'Share location', action: () => Contacts.send(c.id, 'Paddock · Gate 3, Canyon Circuit', 'location') },
        { icon: 'brush', label: 'Share my livery', action: () => { const pt = Vehicle.paint || {}; Contacts.send(c.id, pt.skin ? `Skin: ${pt.skinName || pt.skin}` : `My livery · ${pt.livery?.pattern || 'solid'} #${pt.livery?.number || ''}`, 'livery', { colors: [pt.zones?.body || '#ff6a1a', pt.livery?.color || '#111'] }); } },
        { icon: 'coin', label: 'Send Credits', action: () => sendCoins(c) },
      ], 'up');
    }
    function attach(c) {
      const files = [['Canyon_quali_setup.fset', 'Suspension & gearbox setup · 4 KB'], ['Apex_Ring_hotlap.ghost', 'Ghost lap 1:28.442 · 220 KB'], ['Telemetry_lap12.csv', 'Telemetry export · 1.2 MB']];
      sheetList('Attach a file', files.map(([n, sub]) => ({ icon: 'file', label: `${n} — ${sub}`, action: () => Contacts.send(c.id, n, 'file', { sub }) })));
    }
    function gallery(c) {
      const body = h('div.mx-gallery'); const s = sheet(body, { title: 'Choose a photo' });
      for (let i = 0; i < 18; i++) { const seed = 100 + i * 7; const t = h('div.mx-ph', { html: `<img src="${photoURL(seed)}">` }); t.onclick = () => { s.close?.(); sendPhoto(c, seed); }; body.append(t); }
    }
    function sendPhoto(c, seed) { Contacts.send(c.id, 'Photo', 'photo', { seed }); }
    function viewPhoto(m) {
      const o = h('div.mx-viewer', { html: `<img src="${photoURL(m.seed)}"><div class="mx-vmeta">${ava(m.from, 40, false)}<b>${esc(Contacts.person(m.from).name)}</b><small>${clock(m.time)}</small></div>` });
      const x = h('button.mx-circ', { html: I('close') }); x.onclick = () => o.remove(); o.append(x); o.onclick = (e) => e.target === o && o.remove();
      root.append(o);
    }
    async function sendCoins(c) {
      const body = h('div.col');
      const amt = h('input', { type: 'number', value: 100, min: 1 }); body.append(h('div.dim', `Balance: ${Math.round(Wallet.balance('CR')).toLocaleString()} CR`), h('div.field', amt));
      const r = await dialog({ title: `Send Credits to ${Contacts.title(c)}`, body, icon: 'coin', buttons: [{ id: 'c', label: 'Cancel' }, { id: 's', label: 'Send', primary: true }] });
      if (r !== 's') return; const v = Math.max(1, Math.round(+amt.value || 0));
      if (Wallet.balance('CR') < v) return toast('Not enough Credits — top up in Exchange');
      Wallet.spend({ CR: v }, `Sent to ${Contacts.title(c)}`, 'send'); Contacts.send(c.id, `${v.toLocaleString()} CR`, 'coins'); Sound.success?.();
    }
    function inviteFlow(c) {
      const open_ = Sessions.search('', { open: true }).slice(0, 6);
      const items = [];
      if (Match.session && Sessions.get(Match.session)) items.push(Sessions.get(Match.session));
      for (const s of Sessions.mine) if (!items.includes(Sessions.get(s.slug)) && Sessions.get(s.slug)) items.push(Sessions.get(s.slug));
      for (const s of open_) if (!items.includes(s)) items.push(s);
      sheetList('Invite to a lobby', items.slice(0, 7).map((s) => ({ icon: 'flag', label: `${s.title} — ${s.mode} · ${s.players.length}/${s.slots}${s.mine ? ' · hosted by you' : ''}`, action: () => { Contacts.send(c.id, s.title, 'invite', { session: s.slug }); toast('Invite sent'); } })));
    }
    function newMessage() {
      const sel = new Set();
      const body = h('div.mx-new');
      const name = h('input', { placeholder: 'Group name (optional)' });
      const q = h('input', { placeholder: 'Search contacts…' });
      const chips = h('div.mx-chips'), res = h('div.mx-newlist');
      const draw = () => {
        chips.innerHTML = ''; for (const id of sel) { const ch = h('button.mx-chip', { html: `${ava(id, 26, false)}${esc(Contacts.person(id).name)} ${I('close')}` }); ch.onclick = () => { sel.delete(id); draw(); }; chips.append(ch); }
        res.innerHTML = '';
        const s = q.value.trim().toLowerCase();
        for (const p of Contacts.contactList.filter((p) => !s || p.name.toLowerCase().includes(s) || p.handle.toLowerCase().includes(s))) {
          const r = h('div.mx-row' + (sel.has(p.id) ? '.on' : ''), { html: `${ava(p.id, 44)}<div class="mx-rt"><b>${esc(p.name)}</b><small>@${esc(p.handle)}</small></div><i class="mx-check">${sel.has(p.id) ? I('check') : ''}</i>` });
          r.onclick = () => { sel.has(p.id) ? sel.delete(p.id) : sel.add(p.id); draw(); }; res.append(r);
        }
        name.parentElement && (name.parentElement.style.display = sel.size > 1 ? '' : 'none');
        go.disabled = !sel.size; go.textContent = sel.size > 1 ? `Create group (${sel.size + 1})` : 'Start chat';
      };
      const go = h('button.btn.primary.lg', 'Start chat');
      body.append(h('div.field', q), chips, h('div.field', name), res, go);
      const s = sheet(body, { title: 'New message' });
      q.oninput = draw;
      go.onclick = () => { if (!sel.size) return; const c = Contacts.createGroup([...sel], name.value.trim()); s.close?.(); leftTab = 'chats'; $$(root, '.mx-tabs button').forEach((x) => x.classList.toggle('on', x.dataset.t === 'chats')); open(c.id); };
      draw(); setTimeout(() => q.focus(), 60);
    }
    function addPeople(c) {
      const body = h('div.mx-new'); const res = h('div.mx-newlist'); body.append(res);
      const s = sheet(body, { title: 'Add people' });
      for (const p of Contacts.contactList.filter((p) => !c.members.includes(p.id))) {
        const r = h('div.mx-row', { html: `${ava(p.id, 44)}<div class="mx-rt"><b>${esc(p.name)}</b><small>@${esc(p.handle)}</small></div>` });
        r.onclick = () => {
          s.close?.();
          if (c.type === 'dm') { const g = Contacts.createGroup([...c.members, p.id], ''); open(g.id); }
          else { c.members.push(p.id); c.msgs.push({ id: Math.random().toString(36).slice(2), from: 'system', kind: 'system', text: `You added ${p.name}`, time: Date.now() }); Contacts.update(c.id, {}); open(c.id); }
        };
        res.append(r);
      }
    }
    function findPlayers() {
      const body = h('div.mx-new'); const q = h('input', { placeholder: 'Search all players by name or @handle' }); const res = h('div.mx-newlist');
      body.append(h('div.field', q), res); sheet(body, { title: 'Find players' });
      const draw = () => { res.innerHTML = ''; const s = q.value.trim().toLowerCase(); for (const p of Contacts.directory.filter((p) => !s || p.name.toLowerCase().includes(s) || p.handle.toLowerCase().includes(s))) { const r = contactRow(p, s, false); if (Contacts.isContact(p.id)) { $(r, 'button')?.remove(); r.append(h('small.dim', 'In contacts')); } res.append(r); } };
      q.oninput = draw; draw(); setTimeout(() => q.focus(), 60);
    }
    function openRequests() {
      const reqs = Contacts.requests; if (!reqs.length) return;
      open(reqs[0].id);
    }
    function privacy(c) {
      const p = c.type === 'dm' ? Contacts.person(c.members[0]) : null;
      sheetList('Privacy & Support', [
        ...(p ? [{ icon: 'block', label: Contacts.blocked.includes(p.id) ? `Unblock ${p.name}` : `Block ${p.name}`, action: () => { Contacts.block(p.id, !Contacts.blocked.includes(p.id)); renderAll(); } }] : [{ icon: 'trash', label: 'Leave group', action: () => { Contacts.remove(c.id); cur = null; renderAll(); toast('You left the group'); } }]),
        { icon: 'shield', label: 'Report conversation', action: () => toast('Report sent to Frontier Safety') },
        { icon: 'trash', label: 'Delete chat history', action: () => { c.msgs = []; Contacts.update(c.id, {}); renderAll(); } },
        { icon: 'info', label: 'End-to-end encrypted via Frontier Comms', action: () => {} },
      ]);
    }

    /* ---------------- calls ---------------- */
    function startCall(c, video) {
      Sound.open();
      const o = h('div.mx-call' + (video ? '.video' : ''));
      const ppl = c.members.slice(0, 6);
      let muted = false, cam = video, t0 = Date.now(), connected = false;
      const status = h('small', 'Calling…');
      const stage = h('div.mx-call-stage');
      const draw = () => {
        stage.innerHTML = '';
        if (cam || video) {
          for (const id of ppl) stage.append(h('div.mx-tile', { html: `<img src="${personaURL(Contacts.person(id).name)}"><span>${esc(Contacts.person(id).name)}</span>${connected ? '' : '<i class="ring"></i>'}` }));
          stage.append(h('div.mx-tile.self', { html: cam ? `<div class="mx-selfcam"></div><span>You</span>` : `<img src="${personaURL('You')}"><span>You · camera off</span>` }));
        } else {
          stage.append(h('div.mx-call-ring', { html: ppl.map((id) => `<img src="${personaURL(Contacts.person(id).name)}">`).join('') }));
        }
      };
      draw();
      const ctl = h('div.mx-call-ctl');
      const bm = h('button.mx-circ.lg', { html: I('mic') }); bm.onclick = () => { muted = !muted; bm.innerHTML = I(muted ? 'micoff' : 'mic'); bm.classList.toggle('on', muted); };
      const bv = h('button.mx-circ.lg' + (cam ? '' : '.on'), { html: I('video') }); bv.onclick = () => { cam = !cam; bv.classList.toggle('on', !cam); video = true; o.classList.add('video'); draw(); };
      const be = h('button.mx-circ.lg.end', { html: I('end') });
      const end = () => { clearInterval(iv); o.classList.add('out'); setTimeout(() => o.remove(), 250); Sound.close(); if (connected) { const s = Math.round((Date.now() - t0) / 1000); c.msgs.push({ id: Math.random().toString(36).slice(2), from: 'system', kind: 'system', text: `${video ? 'Video chat' : 'Call'} ended · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, time: Date.now() }); Contacts.update(c.id, {}); } };
      be.onclick = end;
      ctl.append(bm, bv, be);
      o.append(h('div.mx-call-head', h('b', Contacts.title(c)), status), stage, ctl);
      root.append(o);
      const iv = setInterval(() => {
        if (!connected && Date.now() - t0 > 2600) { connected = true; t0 = Date.now(); draw(); Sound.success?.(); }
        if (connected) { const s = Math.round((Date.now() - t0) / 1000); status.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} · ${ppl.length + 1} in call`; $$(stage, '.mx-tile:not(.self)').forEach((t, i) => t.classList.toggle('talk', Math.sin(Date.now() / 700 + i * 2) > 0.6)); }
      }, 250);
    }

    /* ---------------- wiring ---------------- */
    const renderAll = () => { renderLeft(); renderChat(); renderRight(); };
    const first = Contacts.inbox.find((c) => c.name === 'Alamos Apartment') || Contacts.inbox[0];
    cur = first?.id || null;
    if (cur) Contacts.markRead(cur);
    renderAll();
    ctx.own(Contacts.on('message', (c) => { if (c.id === cur && ctx.visible) { Contacts.markRead(cur); renderMsgs(); } }));
    ctx.own(Contacts.on('change', () => { if (!ctx.visible) return; renderLeft(); renderMsgs(); }));
    ctx.own(Contacts.on('typing', (id) => { if (!ctx.visible) return; if (id === cur) renderMsgs(); renderLeft(); }));
    ctx.own(Contacts.on('presence', () => ctx.visible && renderLeft()));
    return {
      onResume() { if (cur) Contacts.markRead(cur); renderAll(); },
      onIntent(i) { if (!i) return; if (i.conv && Contacts.conv(i.conv)) open(i.conv); else if (i.person) open(Contacts.dmWith(i.person).id); if (i.search) { search.value = i.search; query = i.search; sx.hidden = false; renderLeft(); } },
      onBack() { if (popEl) { closePop(); return true; } const o = $(root, '.mx-viewer,.mx-call'); if (o) { o.remove(); return true; } if (query) { search.value = ''; query = ''; sx.hidden = true; renderLeft(); return true; } return false; },
    };
  },
});
