// Launcher: home screen (cinematic 3D car stage + user-picked widgets, then paged app grid with
// drag-to-reorder), app drawer, recents (task switcher).
import { OS } from '../core/os.js';
import { Settings, Store } from '../core/store.js';
import { h, el, esc, $, $$, onDrag, localPoint, clamp, timeAgo } from '../core/util.js';
import { icon, appIcon } from '../core/icons.js';
import { Sound } from '../core/sound.js';
import { contextMenu, dialog, toast, avatar } from '../core/ui.js';
import { Vehicle } from '../core/vehicle.js';
import { Screensaver } from './screensaver.js';
import { clockStr, tempStr, dockApps, setDock } from './shell.js';
import { HomeStage } from './homestage.js';
import { sheet } from '../core/ui.js';
import { WIDGETS, DEFAULT_WIDGETS, SUGGESTED, CAMERA } from './widgets.js';

const dev = () => document.getElementById('device');
const toDevice = (r) => { const D = dev().getBoundingClientRect(), s = D.width / 1920; return { x: (r.left - D.left) / s, y: (r.top - D.top) / s, w: r.width / s, h: r.height / s }; };

export const Launcher = {
  drawerOpen: false,
  page: 0,

  build() {
    const L = document.getElementById('home-layer');
    // Page 0 = cinematic stage: the car in 3D (HomeStage, behind everything) + big time/date + the
    // widgets the user picked. Pages 1… = the app grid. Apps also live in the drawer and the dock.
    const home = h('div.home');
    this.right = h('div.home-main');
    home.append(this.right);
    L.append(home);
    this.stage = new HomeStage(L);
    this.gridWrap = h('div.home-grid-wrap');
    this.pages = h('div.home-pages');
    this.gridWrap.append(this.pages);
    this.dots = h('div.home-dots');
    this.right.append(this.gridWrap, this.dots);
    this.buildStagePage();
    this.renderGrid();
    OS.on('packages', () => this.renderGrid());
    OS.on('layout', () => this.renderGrid());
    OS.on('notifications', () => this.renderGrid());
    Settings.on('change', (k) => { if (k === 'display.gridCols' || k === 'display.homeStage' || k === '*') this.renderGrid(); });
    this.bindPaging();
    this.buildDrawer();
    this.buildRecents();
    OS.on('closepanels', () => this.toggleDrawer(false));
    // safety net: whenever anything brings an app (or recents) to the front, the drawer goes away
    OS.on('change', () => { if (OS.mode !== 'home' && this.drawerOpen) this.toggleDrawer(false); });
    OS.on('back-home', () => this.goPage(0));
  },

  /* --------------------------- cinematic stage page --------------------------- */
  get hasStage() { return Settings.get('display.homeStage'); },
  buildStagePage() {
    const pg = this.stagePage = h('div.home-page.hs-page');
    const clock = h('div.hs-clock2');
    const updClock = () => {
      const d = new Date(), parts = clockStr(d).split(' ');
      const s = Vehicle.s;
      clock.innerHTML = `<div class="hs-t num">${parts[0]}${parts[1] ? `<small>${parts[1]}</small>` : ''}</div><div class="hs-d">${d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        <div class="hs-meta"><span>${esc(Vehicle.config.name)}</span><i></i><span>${tempStr(s.outside)}</span><i></i><span>${Vehicle.rangeKm ?? '—'} km range</span><i></i><span>${s.gear === 'P' ? 'Parked' : 'Gear ' + s.gear}</span></div>`;
    };
    updClock(); setInterval(updClock, 5000); Settings.on('change', updClock);
    this.wcol = h('div.hs-widgets');
    const tools = h('div.hs-tools');
    const wBtn = h('button.hs-pill', { html: `${icon('grid')}<span>Widgets</span>` }); wBtn.onclick = (e) => { e.stopPropagation(); this.openWidgetPicker(); };
    const cBtn = h('button.hs-pill', { title: 'Director camera' });
    const paintC = () => { const on = Settings.get('display.homeCinematic'); cBtn.classList.toggle('on', on); cBtn.innerHTML = `${CAMERA}<span>${on ? 'Cinematic' : 'Turntable'}</span>`; };
    cBtn.onclick = (e) => { e.stopPropagation(); Sound.tick(); Settings.set('display.homeCinematic', !Settings.get('display.homeCinematic')); paintC(); };
    paintC();
    const shot = h('div.hs-shot');
    this.stage.onShot = (label) => { shot.textContent = label; shot.classList.remove('in'); void shot.offsetWidth; shot.classList.add('in'); };
    if (this.stage.view) this.stage.onShot(this.stage.label);
    tools.append(wBtn, cBtn, shot);
    pg.append(clock, this.wcol, tools);
    // tap on the empty stage = next camera shot; long-press = widget picker
    let lp;
    pg.addEventListener('pointerdown', (e) => { if (e.target !== pg) return; lp = setTimeout(() => { lp = null; this._suppressClick = Date.now(); this.openWidgetPicker(); }, 650); });
    const cancel = () => clearTimeout(lp); pg.addEventListener('pointerup', cancel); pg.addEventListener('pointermove', (e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 4) cancel(); });
    pg.addEventListener('click', (e) => { if (e.target !== pg || (this._suppressClick && Date.now() - this._suppressClick < 300)) return; this.stage.next(); });
    this.renderWidgets();
  },

  /* ------------------------------ widgets ------------------------------ */
  get widgetIds() { return (Store.get('home.widgets', DEFAULT_WIDGETS) || []).filter((id) => WIDGETS[id]); },
  setWidgets(ids) { Store.set('home.widgets', ids); this.renderWidgets(); },
  renderWidgets() {
    (this._wOffs || []).forEach((f) => f()); this._wOffs = [];
    this.wcol.innerHTML = '';
    for (const id of this.widgetIds) {
      const W = WIDGETS[id], card = h('div.card.hs-card.hs-w', { 'data-w': id });
      W.mount(card, (fn) => this._wOffs.push(fn));
      this.wcol.append(card);
    }
    this.wcol.classList.toggle('empty', !this.widgetIds.length);
  },
  openWidgetPicker() {
    Sound.open();
    let ids = [...this.widgetIds];
    const box = h('div.wp');
    const render = () => {
      box.innerHTML = '';
      const onList = h('div.wp-on');
      onList.append(h('div.cap', `On home · ${ids.length}`));
      if (!ids.length) onList.append(h('div.wp-empty', { html: `${icon('car')}<b>Just the car</b><small>No widgets — home shows only your vehicle, the time and the date.</small>` }));
      ids.forEach((id, i) => {
        const W = WIDGETS[id];
        const r = h('div.wp-row', { html: `<span class="hs-ic" style="--c:${W.color}">${icon(W.icon)}</span><div class="grow"><b>${W.name}</b><small>${W.desc}</small></div>` });
        const up = h('button.icon-btn.ghost', { html: icon('up'), title: 'Move up' }); up.disabled = i === 0; up.onclick = () => { [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]]; Sound.tick(); commit(); };
        const dn = h('button.icon-btn.ghost', { html: icon('down'), title: 'Move down' }); dn.disabled = i === ids.length - 1; dn.onclick = () => { [ids[i + 1], ids[i]] = [ids[i], ids[i + 1]]; Sound.tick(); commit(); };
        const rm = h('button.icon-btn.ghost.wp-rm', { html: icon('minus'), title: 'Remove' }); rm.onclick = () => { ids.splice(i, 1); Sound.tick(); commit(); };
        r.append(up, dn, rm); onList.append(r);
      });
      const avail = h('div.wp-avail');
      avail.append(h('div.cap', 'Available widgets'));
      const grid = h('div.wp-grid');
      for (const [id, W] of Object.entries(WIDGETS)) {
        const on = ids.includes(id);
        const c = h('div.wp-card' + (on ? '.on' : ''), { html: `<span class="hs-ic" style="--c:${W.color}">${icon(W.icon)}</span><b>${W.name}</b><small>${W.desc}</small><span class="wp-add">${on ? icon('check') + 'Added' : icon('plus') + 'Add'}</span>` });
        c.onclick = () => { if (on) ids = ids.filter((x) => x !== id); else { if (ids.length >= 5) { toast('Up to 5 widgets fit next to the car'); return; } ids.push(id); } Sound.tap(); commit(); };
        grid.append(c);
      }
      avail.append(grid);
      const foot = h('div.wp-foot');
      const clear = h('button.btn', { html: icon('car') + 'Car only' }); clear.onclick = () => { ids = []; commit(); };
      const def = h('button.btn', { html: icon('refresh') + 'Default set' }); def.onclick = () => { ids = [...SUGGESTED]; commit(); };
      foot.append(clear, def);
      box.append(h('div.wp-cols', onList, avail), foot);
    };
    const commit = () => { this.setWidgets(ids); render(); };
    render();
    this.goPage(0);
    sheet(box, { title: 'Home widgets' });
  },

  /* ------------------------------ grid ------------------------------- */
  renderGrid() {
    const cols = Settings.get('display.gridCols');
    const rows = 3, per = cols * rows;
    const ids = OS.homeLayout();
    const notifApps = new Set(OS.notifications.map((n) => n.app));
    this.pages.innerHTML = '';
    if (this.hasStage) this.pages.append(this.stagePage);
    const off = this.hasStage ? 1 : 0;
    const nGrid = Math.max(1, Math.ceil(ids.length / per));
    for (let p = 0; p < nGrid; p++) {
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
    const nPages = nGrid + off;
    this.nPages = nPages;
    this.dots.innerHTML = '';
    for (let i = 0; i < nPages; i++) { const d = h('i' + (i === 0 && off ? '.car' : '')); d.onclick = () => this.goPage(i); this.dots.append(d); }
    this.stage.el.classList.toggle('off', !this.hasStage);
    this.goPage(Math.min(this.page, nPages - 1), false);
  },
  goPage(i, anim = true) {
    this.page = clamp(i, 0, (this.nPages || 1) - 1);
    this.pages.style.transition = anim ? '' : 'none';
    this.pages.style.transform = `translateX(${-this.page * 100}%)`;
    $$(this.dots, 'i').forEach((d, k) => d.classList.toggle('on', k === this.page));
    const onStage = this.hasStage && this.page === 0;
    this.stage.setDim(!onStage);
    document.getElementById('home-layer').classList.toggle('on-stage', onStage);
  },
  bindPaging() {
    // Page swipe. Listeners go on window instead of using pointer capture: capturing on the grid
    // would retarget pointerup/click away from the icons, so taps would not launch apps.
    let w = 0, sw = false;
    this.gridWrap.addEventListener('pointerdown', (e) => {
      if (e.button || this._dragging) return;
      const k = dev().getBoundingClientRect().width / 1920 || 1, x0 = e.clientX, y0 = e.clientY;
      w = this.gridWrap.offsetWidth; sw = false; this.pages.style.transition = 'none';
      const d = (ev) => ({ dx: (ev.clientX - x0) / k, dy: (ev.clientY - y0) / k });
      const mv = (ev) => {
        if (this._dragging) return;
        const { dx, dy } = d(ev);
        if (Math.abs(dx) > 12) sw = true;
        if (sw) this.pages.style.transform = `translateX(${-this.page * w + dx}px)`;
        if (dy < -120 && !sw) { sw = true; this.toggleDrawer(true); }
      };
      const up = (ev) => {
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
        if (this._dragging) return;
        const { dx } = d(ev);
        this.pages.style.transition = '';
        if (sw && Math.abs(dx) > 140) this.goPage(this.page - Math.sign(dx)); else this.goPage(this.page);
        if (sw) this._suppressClick = Date.now();
      };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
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
        // tap = launch (drawer closes first so the app is never left underneath it); long-press = menu
        let t = null, held = false, p0 = null;
        const cancel = () => { clearTimeout(t); t = null; };
        a.addEventListener('pointerdown', (e) => {
          if (e.button) return;
          held = false; p0 = [e.clientX, e.clientY];
          t = setTimeout(() => { t = null; held = true; Sound.tap(); a.oncontextmenu(new Event('contextmenu')); }, 550);
        });
        a.addEventListener('pointermove', (e) => { if (p0 && Math.hypot(e.clientX - p0[0], e.clientY - p0[1]) > 10) cancel(); });
        a.addEventListener('pointerup', cancel); a.addEventListener('pointercancel', cancel); a.addEventListener('pointerleave', cancel);
        a.onclick = () => { cancel(); if (held || this._drawerSwiped) return; this.toggleDrawer(false); OS.launch(d.id, null, a); };
        a.oncontextmenu = (e) => { e.preventDefault(); cancel(); const r = toDevice(a.getBoundingClientRect()); contextMenu(r.x, r.y + r.h - 10, iconMenu(d.id, true)); };
        this.dgrid.append(a);
      }
      if (!apps.length) this.dgrid.append(h('div.dim', { style: { gridColumn: '1/-1', textAlign: 'center', padding: '40px' } }, `No apps match “${search.value}”. Try the Play Store.`));
    };
    search.addEventListener('input', render);
    this._renderDrawer = () => { search.value = ''; render(); };
    OS.on('packages', render);
    // swipe down to close. No pointer capture here: capturing would steal pointerup/click from the
    // icons (taps would never launch and the long-press menu would fire instead).
    this.drawer.addEventListener('pointerdown', (e) => {
      if (e.button || e.target.closest('input,button')) return;
      const y0 = e.clientY, x0 = e.clientX, top = this.dgrid.scrollTop <= 0; this._drawerSwiped = false;
      const mv = (ev) => { if (Math.abs(ev.clientY - y0) > 14 || Math.abs(ev.clientX - x0) > 14) this._drawerSwiped = true; };
      const up = (ev) => {
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
        const k = dev().getBoundingClientRect().width / 1920 || 1;
        if (top && (ev.clientY - y0) / k > 180) this.toggleDrawer(false);
        setTimeout(() => (this._drawerSwiped = false), 0);
      };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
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
  const items = [{ label: 'Open', icon: 'right', action: () => { Launcher.toggleDrawer(false); OS.launch(id); } }];
  if (inDrawer && !OS.homeLayout().includes(id)) items.push({ label: 'Add to home', icon: 'plus', action: () => { OS.setHomeLayout([...OS.homeLayout(), id]); toast(`${def.name} added to home`); } });
  if (!inDrawer) items.push({ label: 'Remove from home', icon: 'minus', action: () => OS.setHomeLayout(OS.homeLayout().filter((x) => x !== id)) });
  const docked = dockApps().includes(id);
  items.push({ label: docked ? 'Unpin from dock' : 'Pin to dock', icon: 'bookmark', action: () => setDock(docked ? dockApps().filter((x) => x !== id) : [...dockApps(), id]) });
  items.push({ label: 'App info', icon: 'info', action: () => OS.launch('settings', { page: 'app', id }) });
  if (!def.system) items.push('-', { label: 'Uninstall', icon: 'trash', danger: true, action: async () => { if (await dialog({ title: `Uninstall ${def.name}?`, body: 'The app and its data will be removed. You can reinstall it from the Play Store.', buttons: [{ id: 'c', label: 'Cancel' }, { id: 'u', label: 'Uninstall', danger: true }] }) === 'u') { OS.uninstall(id); toast(`${def.name} uninstalled`); } } });
  return items;
}
