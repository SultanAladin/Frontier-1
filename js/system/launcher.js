// Launcher: home screen (widgets + paged app grid with drag-to-reorder), app drawer, recents (task switcher).
import { OS } from '../core/os.js';
import { Settings, Store } from '../core/store.js';
import { h, el, esc, $, $$, onDrag, localPoint, clamp, timeAgo } from '../core/util.js';
import { icon, appIcon } from '../core/icons.js';
import { Sound } from '../core/sound.js';
import { contextMenu, dialog, toast, avatar } from '../core/ui.js';
import { Vehicle } from '../core/vehicle.js';
import { Match } from '../services/match.js';
import { Comms } from '../services/comms.js';
import { Feed } from '../services/feed.js';
import { Wallet, fmtAmt } from '../services/wallet.js';
import { Screensaver } from './screensaver.js';
import { clockStr, tempStr, dockApps, setDock } from './shell.js';

const dev = () => document.getElementById('device');
const toDevice = (r) => { const D = dev().getBoundingClientRect(), s = D.width / 1920; return { x: (r.left - D.left) / s, y: (r.top - D.top) / s, w: r.width / s, h: r.height / s }; };

export const Launcher = {
  drawerOpen: false,
  page: 0,

  build() {
    const L = document.getElementById('home-layer');
    // The dashboard (big clock, x-ray vehicle, TPMS) now lives in the screen saver (system/screensaver.js);
    // home is dedicated to apps with a compact, optional widget strip on top.
    const home = h('div.home');
    this.strip = h('div.home-strip');
    this.right = h('div.home-main');
    home.append(this.strip, this.right);
    L.append(home);
    this.buildWidgets();
    const applyStrip = () => home.classList.toggle('no-strip', !Settings.get('display.homeWidgets'));
    applyStrip(); Settings.on('change', (k) => { if (k === 'display.homeWidgets' || k === '*') applyStrip(); });
    this.gridWrap = h('div.home-grid-wrap');
    this.pages = h('div.home-pages');
    this.gridWrap.append(this.pages);
    this.dots = h('div.home-dots');
    this.right.append(this.gridWrap, this.dots);
    this.renderGrid();
    OS.on('packages', () => this.renderGrid());
    OS.on('layout', () => this.renderGrid());
    OS.on('notifications', () => this.renderGrid());
    Settings.on('change', (k) => { if (k === 'display.gridCols' || k === '*') this.renderGrid(); });
    this.bindPaging();
    this.buildDrawer();
    this.buildRecents();
    OS.on('closepanels', () => this.toggleDrawer(false));
    OS.on('back-home', () => this.goPage(0));
  },

  /* ----------------------------- widgets ----------------------------- */
  buildWidgets() {
    const S = this.strip;
    // clock / weather
    const clock = h('div.hs-clock');
    const updClock = () => {
      const d = new Date(), parts = clockStr(d).split(' ');
      clock.innerHTML = `<div class="t">${parts[0]}${parts[1] ? `<small>${parts[1]}</small>` : ''}</div><div class="m"><b>${tempStr(Vehicle.s.outside)}</b><span>${d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</span></div>`;
    };
    updClock(); setInterval(updClock, 5000); Settings.on('change', updClock);
    clock.onclick = () => Screensaver.start();
    clock.title = 'Start screen saver';

    // match
    const match = h('div.card.hs-card.hs-match');
    const updMatch = () => {
      const ph = Match.phase;
      const slots = Array.from({ length: Match.slots }, (_, i) => `<i class="${i < Match.filled && ph !== 'idle' && ph !== 'searching' ? 'on' : ''}"></i>`).join('');
      let main, sub;
      if (ph === 'idle') { main = 'Find a match'; sub = 'Game Center'; }
      else if (ph === 'searching') { main = 'Searching…'; sub = Match.mode; }
      else if (ph === 'lobby') { main = `${String(Math.floor(Match.secondsLeft / 60)).padStart(2, '0')}:${String(Match.secondsLeft % 60).padStart(2, '0')}`; sub = `${Match.map.name} · lobby`; }
      else if (ph === 'readycheck') { main = 'Match ready!'; sub = 'Tap to accept'; }
      else if (ph === 'launching') { main = 'Launching…'; sub = Match.map.name; }
      else { main = 'In match'; sub = Match.map.name; }
      match.innerHTML = `<div class="hs-ic" style="--c:#ff6a1a">${icon('flag')}</div><div class="grow"><div class="row"><b class="ellipsis">${main}</b>${ph !== 'idle' ? '<span class="tag accent">LIVE</span>' : ''}</div><small class="ellipsis">${esc(sub)}</small><div class="w-slots">${slots}</div></div>`;
    };
    updMatch(); Match.on('change', updMatch);
    match.onclick = () => { if (Match.phase === 'idle') Match.queue(); OS.launch('gamecenter', null, match); };

    // comms
    const comms = h('div.card.hs-card.hs-comms');
    const updComms = () => {
      const ch = Comms.channel();
      const sp = Comms.speaking && Comms.speaking.ch === ch.id ? Comms.speaking.member : null;
      comms.innerHTML = `<div class="hs-ic" style="--c:#22d3ee">${icon('headset')}</div><div class="grow"><div class="row"><b class="ellipsis">${esc(ch.name)}</b>${Comms.transmitting ? '<span class="tag live">TX</span>' : sp ? '<span class="tag ok">RX</span>' : ''}</div><small class="ellipsis">${sp ? `${esc(sp.name)} speaking…` : `${ch.freq} · ${ch.members.filter((m) => m.online).length} online`}</small><div class="talkers"></div></div>`;
      const tk = $(comms, '.talkers');
      ch.members.slice(0, 5).forEach((m) => { const a = avatar(m.name, 30); if (m.speaking) a.classList.add('speaking'); if (!m.online) a.style.opacity = 0.35; tk.append(a); });
    };
    updComms(); Comms.on('change', updComms);
    comms.onclick = () => OS.launch('radio', null, comms);

    // wallet
    const wallet = h('div.card.hs-card.hs-wallet');
    const updWallet = () => {
      const ch = Wallet.change24('PXC');
      wallet.innerHTML = `<div class="hs-ic" style="--c:#e8b04a">${icon('coin')}</div><div class="grow"><div class="row"><b class="num">${fmtAmt('CR', Wallet.balance('CR'))}</b></div><small class="ellipsis">PXC ${Wallet.rate('PXC').toFixed(2)} <span style="color:${ch >= 0 ? 'var(--ok)' : 'var(--danger)'}">${ch >= 0 ? '▲' : '▼'}${(Math.abs(ch) * 100).toFixed(1)}%</span>${Wallet.dailyAvailable ? ' · <span class="accent">bonus ready</span>' : ''}</small></div>`;
    };
    updWallet(); Wallet.on('change', updWallet); Wallet.on('rates', updWallet);
    wallet.onclick = () => OS.launch('exchange', null, wallet);

    // feed
    const feed = h('div.card.hs-card.w-feed');
    const updFeed = () => {
      const p = Feed.latest; if (!p) return;
      feed.innerHTML = '';
      feed.append(avatar(p.author, 48));
      feed.append(h('div.grow', { html: `<div class="row"><b>${esc(p.author)}</b><span class="faint">· ${timeAgo(p.t)}</span>${Feed.pending.length ? `<span class="tag accent">${Feed.pending.length} new</span>` : ''}</div><div class="txt dim">${esc(p.text)}</div>` }));
    };
    updFeed(); Feed.on('change', updFeed); Feed.on('pending', updFeed); setInterval(updFeed, 30000);
    feed.onclick = () => OS.launch('feed', null, feed);

    const saver = h('button.icon-btn.hs-saver', { html: icon('moon'), title: 'Screen saver' });
    saver.onclick = () => Screensaver.start();
    S.append(clock, match, comms, wallet, feed, saver);
  },

  /* ------------------------------ grid ------------------------------- */
  renderGrid() {
    const cols = Settings.get('display.gridCols');
    const rows = 3, per = cols * rows;
    const ids = OS.homeLayout();
    const notifApps = new Set(OS.notifications.map((n) => n.app));
    this.pages.innerHTML = '';
    const nPages = Math.max(1, Math.ceil(ids.length / per));
    for (let p = 0; p < nPages; p++) {
      const page = h('div.home-page', { style: { gridTemplateColumns: `repeat(${cols}, 1fr)` } });
      ids.slice(p * per, (p + 1) * per).forEach((id) => {
        const def = OS.app(id);
        const a = h('div.home-app', { html: appIcon(def, cols > 8 ? 112 : 128) + `<div class="lbl ellipsis">${esc(def.name)}</div>` });
        a.dataset.id = id;
        if (notifApps.has(id)) a.append(h('i.notif-dot'));
        this.bindIcon(a, id);
        page.append(a);
      });
      this.pages.append(page);
    }
    this.nPages = nPages;
    this.dots.innerHTML = '';
    for (let i = 0; i < nPages; i++) { const d = h('i'); d.onclick = () => this.goPage(i); this.dots.append(d); }
    this.goPage(Math.min(this.page, nPages - 1), false);
  },
  goPage(i, anim = true) {
    this.page = clamp(i, 0, (this.nPages || 1) - 1);
    this.pages.style.transition = anim ? '' : 'none';
    this.pages.style.transform = `translateX(${-this.page * 100}%)`;
    $$(this.dots, 'i').forEach((d, k) => d.classList.toggle('on', k === this.page));
  },
  bindPaging() {
    let w = 0, sw = false;
    onDrag(this.gridWrap, {
      start: (p, e) => { if (this._dragging) return false; w = this.gridWrap.offsetWidth; sw = false; this.pages.style.transition = 'none'; },
      move: (p, d) => { if (this._dragging) return; if (Math.abs(d.dx) > 12) sw = true; if (sw) this.pages.style.transform = `translateX(${-this.page * w + d.dx}px)`; if (d.dy < -120 && !sw) { sw = true; this.toggleDrawer(true); } },
      end: (p, d) => { if (this._dragging) return; this.pages.style.transition = ''; if (sw && Math.abs(d.dx) > 140) this.goPage(this.page - Math.sign(d.dx)); else this.goPage(this.page); if (sw) this._suppressClick = Date.now(); },
    });
  },
  bindIcon(a, id) {
    let timer, held = false, menu = null, dragging = false, start, rect;
    const def = OS.app(id);
    a.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      held = false; dragging = false; start = localPoint(e, dev());
      timer = setTimeout(() => {
        held = true; Sound.tap(); navigator.vibrate?.(20);
        const r = toDevice(a.getBoundingClientRect());
        menu = contextMenu(r.x + r.w / 2 - 40, r.y + r.h - 20, iconMenu(id));
        a.setPointerCapture(e.pointerId);
      }, 520);
    });
    a.addEventListener('pointermove', (e) => {
      const p = localPoint(e, dev());
      const dist = Math.hypot(p.x - start?.x, p.y - start?.y);
      if (!held) { if (dist > 12) clearTimeout(timer); return; }
      if (!dragging && dist > 14) {
        dragging = true; this._dragging = true; menu?.remove();
        rect = a.getBoundingClientRect(); a.classList.add('dragging');
      }
      if (dragging) {
        a.style.transform = `translate(${p.x - start.x}px, ${p.y - start.y}px) scale(1.08)`;
        const under = document.elementsFromPoint(e.clientX, e.clientY).find((n) => n.classList?.contains('home-app') && n !== a);
        $$(this.pages, '.drop-target').forEach((n) => n.classList.remove('drop-target'));
        if (under) under.classList.add('drop-target');
        a._target = under?.dataset.id || null;
        // edge paging while dragging
        const wr = toDevice(this.gridWrap.getBoundingClientRect());
        if (p.x > wr.x + wr.w - 30 && this.page < this.nPages - 1 && !this._edge) { this._edge = setTimeout(() => { this._edge = null; this.goPage(this.page + 1); }, 600); }
      }
    });
    const up = () => {
      clearTimeout(timer);
      if (dragging) {
        a.classList.remove('dragging'); a.style.transform = '';
        const t = a._target;
        if (t) { const l = OS.homeLayout(); const i = l.indexOf(id), j = l.indexOf(t); l.splice(i, 1); l.splice(j, 0, id); OS.setHomeLayout(l); Sound.tick(); }
        setTimeout(() => (this._dragging = false), 50);
        $$(this.pages, '.drop-target').forEach((n) => n.classList.remove('drop-target'));
      }
      dragging = false;
    };
    a.addEventListener('pointerup', up); a.addEventListener('pointercancel', up);
    a.addEventListener('click', () => { if (held || (this._suppressClick && Date.now() - this._suppressClick < 300)) return; OS.launch(id, null, a); });
    a.addEventListener('contextmenu', (e) => e.preventDefault());
  },

  /* ----------------------------- drawer ------------------------------ */
  buildDrawer() {
    const L = document.getElementById('drawer-layer');
    this.drawer = h('div.drawer');
    const search = h('input', { placeholder: 'Search apps' });
    const field = h('div.field', { html: icon('search') }); field.append(search);
    const store = h('button.btn', { html: icon('download') + 'Play Store' }); store.onclick = () => { this.toggleDrawer(false); OS.launch('store'); };
    const close = h('button.icon-btn', { html: icon('down') }); close.onclick = () => this.toggleDrawer(false);
    const head = h('div.drawer-head', field, h('div.spacer'), store, close);
    this.dgrid = h('div.drawer-grid.scroll');
    this.drawer.append(head, this.dgrid);
    L.append(this.drawer);
    const render = () => {
      const q = search.value.trim().toLowerCase();
      const apps = OS.installed().map((id) => OS.app(id)).filter((d) => !d.hidden && d.name.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));
      this.dgrid.innerHTML = '';
      for (const d of apps) {
        const a = h('div.home-app', { html: appIcon(d, 104) + `<div class="lbl ellipsis">${esc(d.name)}</div>` });
        a.onclick = () => { OS.launch(d.id, null, a); this.toggleDrawer(false); };
        a.oncontextmenu = (e) => { e.preventDefault(); const r = toDevice(a.getBoundingClientRect()); contextMenu(r.x, r.y + r.h - 10, iconMenu(d.id, true)); };
        let t; a.addEventListener('pointerdown', () => (t = setTimeout(() => a.oncontextmenu(new Event('contextmenu')), 550)));
        a.addEventListener('pointerup', () => clearTimeout(t)); a.addEventListener('pointermove', () => clearTimeout(t));
        this.dgrid.append(a);
      }
      if (!apps.length) this.dgrid.append(h('div.dim', { style: { gridColumn: '1/-1', textAlign: 'center', padding: '40px' } }, `No apps match “${search.value}”. Try the Play Store.`));
    };
    search.addEventListener('input', render);
    this._renderDrawer = () => { search.value = ''; render(); };
    OS.on('packages', render);
    onDrag(this.drawer, { start: (p, e) => !e.target.closest('input,button,.home-app') || true, end: (p, d) => { if (d.dy > 180 && this.dgrid.scrollTop <= 0) this.toggleDrawer(false); } });
  },
  toggleDrawer(v = !this.drawerOpen) {
    if (v === this.drawerOpen) return;
    if (v && OS.mode !== 'home') OS.home();
    this.drawerOpen = v;
    if (v) this._renderDrawer();
    this.drawer.classList.toggle('open', v);
    v ? Sound.open() : Sound.close();
  },

  /* ----------------------------- recents ----------------------------- */
  buildRecents() {
    const L = document.getElementById('recents-layer');
    let offset = 0;
    const S = 0.5, CW = 1920 * S, CH = 910 * S, GAP = 70;
    const layout = (anim = true) => {
      const tasks = OS.running;
      L.innerHTML = '';
      if (!tasks.length) { L.append(h('div.rc-empty', 'No recent apps')); return; }
      const cx = (1920 - CW) / 2, cy = 190;
      tasks.forEach((t, i) => {
        const x = cx - i * (CW + GAP) + offset;
        t.win.style.transformOrigin = '0 0';
        t.win.style.transition = anim ? '' : 'none';
        t.win.style.transform = `translate(${x}px, ${cy}px) scale(${S})`;
        t.win.style.opacity = '';
        const card = h('div.rc-card', { style: { left: x + 'px', top: cy + 'px', width: CW + 'px', height: CH + 'px' } });
        const head = h('div.rc-head', { html: appIcon(t.def, 60) + `<span>${esc(t.def.name)}</span>` });
        const info = h('button.icon-btn.sm', { html: icon('info') }); info.onclick = (e) => { e.stopPropagation(); OS.launch('settings', { page: 'app', id: t.def.id }); };
        const x2 = h('button.icon-btn.sm', { html: icon('close') }); x2.onclick = (e) => { e.stopPropagation(); dismiss(t, card); };
        head.append(info, x2); head.querySelector('.icon-btn').style.marginLeft = 'auto';
        card.append(head);
        let moved = false;
        onDrag(card, {
          start: (p, e) => { if (e.target.closest('button')) return false; moved = false; },
          move: (p, d) => {
            if (Math.abs(d.dy) > Math.abs(d.dx) && d.dy < -10) { moved = true; card.style.transform = t.win.style.transform = ''; card.style.transform = `translateY(${d.dy}px)`; t.win.style.transition = 'none'; t.win.style.transform = `translate(${x}px, ${cy + d.dy}px) scale(${S})`; t.win.style.opacity = 1 + d.dy / 600; }
            else if (Math.abs(d.dx) > 10) { moved = true; this._rcDrag = d.dx; shift(d.dx); }
          },
          end: (p, d) => {
            if (d.dy < -220 && Math.abs(d.dy) > Math.abs(d.dx)) return dismiss(t, card);
            if (Math.abs(d.dx) > 10 && Math.abs(d.dx) >= Math.abs(d.dy)) { offset = clamp(offset + d.dx, 0, (tasks.length - 1) * (CW + GAP)); offset = Math.round(offset / (CW + GAP)) * (CW + GAP); layout(); return; }
            if (!moved) { Sound.tap(); OS.launch(t.def.id); } else layout();
          },
        });
        L.append(card);
      });
      const clr = h('button.btn.rc-clear', { html: icon('close') + 'Clear all' }); clr.onclick = () => { OS.killAll(); OS.home(); };
      L.append(clr);
    };
    const shift = (dx) => {
      const tasks = OS.running; const cx = (1920 - CW) / 2, cy = 190;
      tasks.forEach((t, i) => { const x = cx - i * (CW + GAP) + offset + dx; t.win.style.transition = 'none'; t.win.style.transform = `translate(${x}px, ${cy}px) scale(${S})`; });
      $$(L, '.rc-card').forEach((c, i) => (c.style.left = cx - i * (CW + GAP) + offset + dx + 'px'));
    };
    const dismiss = (t, card) => {
      card.style.transform = 'translateY(-900px)'; t.win.style.transition = ''; t.win.style.opacity = 0;
      Sound.close();
      setTimeout(() => { OS.kill(t.def.id); if (OS.mode === 'recents') { offset = 0; layout(); } }, 260);
    };
    OS.on('recents', (on) => {
      if (on) { offset = 0; OS.running.forEach((t) => { t.win.classList.remove('opening', 'to-home'); t.win.classList.add('active'); }); layout(); }
      else { L.innerHTML = ''; OS.running.forEach((t) => { t.win.style.transform = ''; t.win.style.transformOrigin = ''; t.win.style.opacity = ''; if (t.def.id !== OS.foreground || OS.mode !== 'app') t.win.classList.remove('active'); }); }
    });
    OS.on('beforelaunch', () => { if (OS.mode === 'recents') { L.innerHTML = ''; OS.running.forEach((t) => { t.win.style.transform = ''; t.win.style.transformOrigin = ''; t.win.style.opacity = ''; }); } });
    OS.on('home', () => { L.innerHTML = ''; OS.running.forEach((t) => { t.win.style.transform = ''; t.win.style.opacity = ''; }); });
  },
};

function iconMenu(id, inDrawer = false) {
  const def = OS.app(id);
  const items = [{ label: 'Open', icon: 'right', action: () => OS.launch(id) }];
  if (inDrawer && !OS.homeLayout().includes(id)) items.push({ label: 'Add to home', icon: 'plus', action: () => { OS.setHomeLayout([...OS.homeLayout(), id]); toast(`${def.name} added to home`); } });
  if (!inDrawer) items.push({ label: 'Remove from home', icon: 'minus', action: () => OS.setHomeLayout(OS.homeLayout().filter((x) => x !== id)) });
  const docked = dockApps().includes(id);
  items.push({ label: docked ? 'Unpin from dock' : 'Pin to dock', icon: 'bookmark', action: () => setDock(docked ? dockApps().filter((x) => x !== id) : [...dockApps(), id]) });
  items.push({ label: 'App info', icon: 'info', action: () => OS.launch('settings', { page: 'app', id }) });
  if (!def.system) items.push('-', { label: 'Uninstall', icon: 'trash', danger: true, action: async () => { if (await dialog({ title: `Uninstall ${def.name}?`, body: 'The app and its data will be removed. You can reinstall it from the Play Store.', buttons: [{ id: 'c', label: 'Cancel' }, { id: 'u', label: 'Uninstall', danger: true }] }) === 'u') { OS.uninstall(id); toast(`${def.name} uninstalled`); } } });
  return items;
}
