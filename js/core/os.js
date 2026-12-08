// Frontier OS kernel: package manager, activity manager (window/task lifecycle), notification manager.
// C++ port: PackageManager / ActivityManager / NotificationManager singletons with identical method names.
import { Bus, Store, Settings, Emitter } from './store.js';
import { h, el, esc, uid } from './util.js';
import { icon, appIcon } from './icons.js';
import { Sound } from './sound.js';
import { closeTopOverlay, toast } from './ui.js';

const registry = new Map();       // id -> app definition
const running = new Map();        // id -> task { def, win, act, ctx, lastUsed }
let foreground = null;            // id of foreground task
let mode = 'home';                // home | app | recents
const notifications = [];

class OSImpl extends Emitter {
  constructor() {
    super();
    this.version = '1.13.0';
    // Build id injected by tools/serve.py (<meta name="frontier-build">); static hosting falls back to the release tag.
    this.build = document.querySelector('meta[name="frontier-build"]')?.content || 'FRT1.261206.003';
  }

  /* ------------------------- Package manager ------------------------- */
  register(def) {
    def = { version: '1.0.0', size: 18, rating: 4.5, dev: 'Frontier Systems', category: 'Utilities', system: false, preinstalled: true, ...def };
    registry.set(def.id, def);
    return def;
  }
  get apps() { return [...registry.values()]; }
  app(id) { return registry.get(id); }
  installed() {
    let ids = Store.get('pm.installed');
    if (!ids) { ids = this.apps.filter((a) => a.preinstalled).map((a) => a.id); Store.set('pm.installed', ids); Store.set('pm.seenPre', ids); }
    // OTA migration: apps that became preinstalled in a system update are installed once on existing profiles
    const seen = Store.get('pm.seenPre', null);
    const fresh = this.apps.filter((a) => a.preinstalled && !(seen || ids).includes(a.id));
    if (!seen || fresh.length) {
      for (const a of fresh) if (!ids.includes(a.id)) { ids.push(a.id); const l = Store.get('home.layout'); if (l && !l.includes(a.id) && !a.hidden) { l.push(a.id); Store.set('home.layout', l); } }
      Store.set('pm.installed', ids); Store.set('pm.seenPre', this.apps.filter((a) => a.preinstalled).map((a) => a.id));
    }
    return ids.filter((id) => registry.has(id));
  }
  isInstalled(id) { return this.installed().includes(id); }
  install(id) {
    const ids = this.installed();
    if (!ids.includes(id)) { ids.push(id); Store.set('pm.installed', ids); }
    const layout = this.homeLayout(); if (!layout.includes(id)) { layout.push(id); this.setHomeLayout(layout); }
    this.emit('packages'); Bus.emit('pm:installed', id);
  }
  uninstall(id) {
    const def = registry.get(id); if (!def || def.system) return false;
    this.kill(id);
    Store.set('pm.installed', this.installed().filter((x) => x !== id));
    this.setHomeLayout(this.homeLayout().filter((x) => x !== id));
    Store.set('pm.versions', { ...Store.get('pm.versions', {}), [id]: undefined });
    this.emit('packages'); Bus.emit('pm:removed', id);
    return true;
  }
  installedVersion(id) { return Store.get('pm.versions', {})[id] || (registry.get(id)?.baseVersion || registry.get(id)?.version); }
  setInstalledVersion(id, v) { Store.set('pm.versions', { ...Store.get('pm.versions', {}), [id]: v }); this.emit('packages'); }
  homeLayout() {
    let l = Store.get('home.layout');
    if (!l) { l = this.installed().filter((id) => !registry.get(id).hidden); Store.set('home.layout', l); }
    return l.filter((id) => this.isInstalled(id));
  }
  setHomeLayout(l) { Store.set('home.layout', l); this.emit('layout'); }

  /* ------------------------- Activity manager ------------------------ */
  get running() { return [...running.values()].sort((a, b) => b.lastUsed - a.lastUsed); }
  get foreground() { return foreground; }
  get mode() { return mode; }
  isForeground(id) { return mode === 'app' && foreground === id; }

  launch(id, intent = null, originEl = null) {
    const def = registry.get(id);
    if (!def) return toast('App not found');
    if (!this.isInstalled(id)) return toast(`${def.name} is not installed`);
    this.emit('beforelaunch', id);
    this.emit('closepanels'); // app drawer / Control Centre must never stay on top of a launching app
    let task = running.get(id);
    const prev = foreground && running.get(foreground);
    if (prev && prev !== task && mode === 'app') this._pause(prev, true);
    if (!task) task = this._create(def);
    task.lastUsed = Date.now();
    foreground = id;
    const fromMode = mode;
    mode = 'app';
    this._layout();
    // launch animation (zoom from the tapped icon, Android style)
    const win = task.win;
    win.classList.remove('closing', 'to-home', 'card');
    win.style.transform = '';
    if (originEl && fromMode !== 'recents') {
      const r = originEl.getBoundingClientRect(), d = document.getElementById('device').getBoundingClientRect();
      const sc = d.width / 1920;
      const ox = (r.left + r.width / 2 - d.left) / sc, oy = (r.top + r.height / 2 - d.top) / sc - 60;
      win.style.transformOrigin = `${ox}px ${oy}px`;
      Sound.open();
    } else win.style.transformOrigin = '50% 50%';
    win.classList.remove('opening'); void win.offsetWidth; win.classList.add('opening');
    win.classList.add('active');
    for (const t of running.values()) if (t !== task) t.win.classList.remove('active');
    if (intent) task.act.onIntent?.(intent);
    this._resume(task);
    this.emit('change');
  }

  _create(def) {
    const win = h('section.app-window', { 'data-app': def.id });
    const body = h('div.app-body');
    win.append(body);
    document.getElementById('app-layer').append(win);
    const store = Store.ns('app.' + def.id);
    const stack = [];
    const ctx = {
      id: def.id, def, root: body, win, store,
      get visible() { return OS.isForeground(def.id); },
      toast, notify: (n) => OS.notify({ app: def.id, ...n }),
      launch: (id, intent) => OS.launch(id, intent),
      finish: () => OS.kill(def.id),
      /** Push a sub-page with a standard app bar (Android "Up" navigation). */
      push(title, content, { actions = [], onPop, cls = '' } = {}) {
        const page = h('div.app-page' + (cls ? '.' + cls : ''));
        const bar = h('div.appbar');
        const back = h('button.icon-btn.ghost', { html: icon('back') });
        back.onclick = () => { Sound.tick(); ctx.pop(); };
        bar.append(back, h('div.h2.appbar-title.grow.ellipsis', title));
        for (const a of actions) { const b = h('button.icon-btn.ghost', { html: icon(a.icon), title: a.label || '' }); b.onclick = () => { Sound.tick(); a.action(b); }; bar.append(b); }
        const pbody = h('div.app-page-body');
        pbody.append(content);
        page.append(bar, pbody);
        page._onPop = onPop;
        win.append(page);
        stack.push(page);
        requestAnimationFrame(() => page.classList.add('in'));
        return page;
      },
      pop() {
        const page = stack.pop(); if (!page) return false;
        page.classList.remove('in'); page._onPop && page._onPop();
        setTimeout(() => page.remove(), 320);
        return true;
      },
      popAll() { while (stack.length) ctx.pop(); },
      get depth() { return stack.length; },
      cleanups: [],
      /** Register an unsubscribe/cleanup function to run when the task is destroyed. */
      own(fn) { ctx.cleanups.push(fn); return fn; },
    };
    const act = def.create(ctx) || {};
    const task = { def, win, act, ctx, lastUsed: Date.now(), created: Date.now() };
    running.set(def.id, task);
    act.onCreate?.();
    return task;
  }
  _resume(task) { task.win.classList.remove('paused'); task.act.onResume?.(); task.resumed = true; }
  _pause(task, keepVisible) { if (!task || !task.resumed) return; task.resumed = false; task.act.onPause?.(); task.win.classList.remove('active'); task.win.classList.add('paused'); }

  home() {
    if (closeTopOverlay()) return;
    this.emit('closepanels');
    const task = foreground && running.get(foreground);
    if (mode === 'app' && task) {
      this._pause(task);
      task.win.classList.add('to-home');
      Sound.close();
    }
    if (mode === 'recents') this.emit('recents', false);
    mode = 'home';
    this._layout();
    this.emit('change');
    this.emit('home');
  }

  back() {
    if (closeTopOverlay()) return;
    if (this._panelBack && this._panelBack()) return;
    if (mode === 'recents') return this.home();
    if (mode === 'app') {
      const task = running.get(foreground);
      if (!task) return this.home();
      if (task.act.onBack?.()) return;
      if (task.ctx.pop()) { Sound.close(); return; }
      // leaving an app with Back returns to the app drawer (Back again → home), like a launcher task root
      this.home();
      this.emit('back-apps');
      return;
    }
    this.emit('back-home');
  }

  recents() {
    if (closeTopOverlay()) return;
    this.emit('closepanels');
    if (mode === 'recents') { const t = this.running[0]; return t ? this.launch(t.def.id) : this.home(); }
    const task = foreground && running.get(foreground);
    if (mode === 'app' && task) this._pause(task);
    mode = 'recents';
    this._layout();
    this.emit('recents', true);
    this.emit('change');
  }

  kill(id) {
    const task = running.get(id); if (!task) return;
    try { task.act.onPause?.(); task.act.onDestroy?.(); } catch (e) { console.error(e); }
    task.ctx.cleanups.forEach((f) => { try { f(); } catch {} });
    task.win.remove();
    running.delete(id);
    if (foreground === id) { foreground = null; if (mode === 'app') { mode = 'home'; this.emit('home'); } }
    this._layout();
    this.emit('change');
  }
  killAll() { for (const id of [...running.keys()]) this.kill(id); }

  _layout() {
    const dev = document.getElementById('device');
    dev.dataset.mode = mode;
  }

  /* ----------------------- Notification manager ---------------------- */
  get notifications() { return notifications; }
  notify({ app, title, text, icon: ic, actions = [], silent = false, onClick, tag }) {
    if (Store.get('notif.blocked', []).includes(app)) return null;
    if (tag) { const i = notifications.findIndex((n) => n.tag === tag); if (i >= 0) notifications.splice(i, 1); }
    const n = { id: uid(), app, title, text, icon: ic, actions, onClick, tag, time: Date.now() };
    notifications.unshift(n);
    if (notifications.length > 40) notifications.pop();
    const dnd = Settings.get('system.dnd');
    if (!silent && !dnd) Sound.notify();
    this.emit('notify', n, { headsUp: !silent && !dnd && Settings.get('notif.headsUp') && !(this.isForeground(app)) });
    this.emit('notifications');
    return n;
  }
  dismiss(id) { const i = notifications.findIndex((n) => n.id === id); if (i >= 0) notifications.splice(i, 1); this.emit('notifications'); }
  clearNotifications() { notifications.length = 0; this.emit('notifications'); }
  openNotification(n) {
    this.dismiss(n.id);
    this.emit('closepanels');
    if (n.onClick) n.onClick(); else if (n.app) this.launch(n.app);
  }

  appIcon(id, size) { const d = registry.get(id); return d ? appIcon(d, size) : ''; }
}

export const OS = new OSImpl();
window.FrontierOS = OS; // handy for debugging in the console
