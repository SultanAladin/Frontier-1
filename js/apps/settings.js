// Settings — system & personalisation (Android "Settings" equivalent, two-pane HMI layout).
import { OS } from '../core/os.js';
import { Settings, Store } from '../core/store.js';
import { h, el, esc, $, $$ } from '../core/util.js';
import { icon, appIcon } from '../core/icons.js';
import { Switch, SliderRow, Seg, ListItem, dialog, toast, prompt, avatar } from '../core/ui.js';
import { GPU } from '../gfx/wire.js';
import { WALLPAPERS, wallpaperCSS, WALL_TYPES, LIVE_WALLPAPERS, GRADIENTS, gradCSS, parseGrad, livePreviewCSS } from '../system/wallpaper.js';
import { Themes, THEME_PACKS } from '../services/themes.js';
import { Sound } from '../core/sound.js';
import { Screensaver, SAVERS, SAVER_IMAGES } from '../system/screensaver.js';

const ACCENTS = [['Neutral', '#e8eaed'], ['Silver', '#a3a9b2'], ['Signal Red', '#ff2d46'], ['Gold', '#e8b04a'], ['Lime', '#3dffa8'], ['Cyan', '#22d3ee'], ['Azure', '#2f7bff'], ['Violet', '#8b5cf6'], ['Rose', '#ff4d8d']];
const THEMES = [['carbon', 'Carbon', '#121418'], ['oled', 'OLED Black', '#000'], ['midnight', 'Midnight', '#0c1426'], ['light', 'Light', '#eef1f5']];
const fmtT = (s) => (s < 60 ? `${s} s` : `${s / 60} min`);
const SAVER_TIMES = [0, 15, 30, 60, 120, 300, 600];
const FONTS = [['Rajdhani', 'Rajdhani', 'Technical HUD'], ['Inter', 'Inter', 'Clean neo-grotesk'], ['Orbitron', 'Orbitron', 'Wide futuristic'], ['JetBrains Mono', 'JetBrains Mono', 'Monospace'], ['System', 'System UI', 'Platform default']];

/** Static (CSS-only) miniature of each saver for the picker. */
function saverThumb(id) {
  if (id === 'showroom') return '<i class="floor"></i><i class="car solid"></i><i class="name">CONTROLLED INTEGRATOR</i>';
  if (id === 'cluster') return '<i class="g1"></i><i class="g2"></i><i class="gear">D</i>';
  if (id === 'gallery' || id === 'particles') return `<i class="ssg-t num">12:48</i>`;
  return '<i class="big">12:48</i>';
}

OS.register({
  id: 'settings', name: 'Settings', system: true, category: 'System', version: '1.0.0', size: 12,
  icon: { bg: ['#f1f3f6', '#c9ced6'] },
  desc: 'Personalise Frontier OS — themes, fonts, icons, sound, connectivity, apps and system options.',
  create(ctx) {
    const root = ctx.root;
    root.classList.add('settings');
    const nav = h('div.set-nav.scroll');
    const pane = h('div.set-pane.scroll');
    root.append(nav, pane);
    const S = Settings;
    const set = (k) => (v) => S.set(k, v);
    const group = (title, ...kids) => h('div.set-group', title ? h('div.cap.set-gtitle', title) : null, ...kids);
    const sw = (k) => Switch(S.get(k), set(k));

    const sections = [
      { id: 'profile', icon: 'user', label: 'Driver profile', sub: () => S.get('system.driverName') },
      { id: 'display', icon: 'sun', label: 'Display & theme', sub: () => THEMES.find((t) => t[0] === S.get('display.theme'))?.[1] },
      { id: 'saver', icon: 'moon', label: 'Screen saver', sub: () => `${SAVERS.find((x) => x.id === S.get('display.saver'))?.name || '—'} · ${S.get('display.saverTimeout') ? fmtT(S.get('display.saverTimeout')) : 'Never'}` },
      { id: 'fonts', icon: 'text', label: 'Fonts & text', sub: () => S.get('display.font') },
      { id: 'home', icon: 'grid', label: 'Home & icons', sub: () => `${S.get('display.iconShape')} · ${S.get('display.iconStyle')}` },
      { id: 'sound', icon: 'volume', label: 'Sound', sub: () => `Master ${Math.round(S.get('sound.master') * 100)}%` },
      { id: 'notifications', icon: 'bell', label: 'Notifications', sub: () => (S.get('system.dnd') ? 'Do not disturb' : 'On') },
      { id: 'network', icon: 'wifi', label: 'Connectivity', sub: () => (S.get('system.wifi') ? 'Wi-Fi on' : 'Wi-Fi off') },
      { id: 'apps', icon: 'apps', label: 'Apps', sub: () => `${OS.installed().length} installed` },
      { id: 'units', icon: 'globe', label: 'Units & time', sub: () => `${S.get('system.units')} · ${S.get('system.clock24') ? '24h' : '12h'}` },
      { id: 'system', icon: 'chip', label: 'System', sub: () => 'Renderer, developer, reset' },
      { id: 'about', icon: 'info', label: 'About', sub: () => `Frontier OS ${OS.version}` },
    ];
    let cur = 'display';
    const renderNav = () => {
      nav.innerHTML = '';
      nav.append(h('div.h1.set-title', 'Settings'));
      for (const s of sections) {
        const b = h('div.set-nav-item' + (s.id === cur ? '.on' : ''), { html: `${icon(s.icon)}<div><b>${s.label}</b><small>${esc(s.sub() || '')}</small></div>` });
        b.onclick = () => { Sound.tick(); show(s.id); };
        nav.append(b);
      }
    };
    const show = (id) => { cur = id; renderNav(); pane.innerHTML = ''; pane.scrollTop = 0; const content = R[id](); pane.append(h('div.h1', sections.find((s) => s.id === id).label), content); };

    const R = {
      profile() {
        const name = S.get('system.driverName');
        const card = h('div.card.row', { style: { gap: '26px' } }, avatar(name, 110), h('div.grow', h('div.h1', name), h('div.dim', 'Primary driver · Synced to vehicle')));
        const edit = h('button.btn', { html: icon('edit') + 'Rename' });
        edit.onclick = async () => { const v = await prompt({ title: 'Driver name', value: name }); if (v) { S.set('system.driverName', v.slice(0, 24)); show('profile'); } };
        card.append(edit);
        return h('div.col', card, group('Preferences',
          h('div.list', ListItem({ icon: 'seat', title: 'Seat & mirror memory', sub: 'Position 2 saved', right: Switch(true, () => {}) }), ListItem({ icon: 'car', title: 'Default drive mode', sub: 'Applied on start-up', right: Seg([{ id: 'comfort', label: 'Comfort' }, { id: 'sport', label: 'Sport' }, { id: 'track', label: 'Track' }], Store.get('defaultMode', 'sport'), (v) => Store.set('defaultMode', v)) }))));
      },
      display() {
        const themes = h('div.set-cards');
        for (const [id, label, col] of THEMES) {
          const c = h('div.theme-card' + (S.get('display.theme') === id && !S.get('display.themePack') ? '.on' : ''), { html: `<div class="tc-prev" style="background:${col}"><i style="background:${id === 'light' ? '#fff' : 'rgba(255,255,255,.08)'}"></i><i style="background:var(--accent)"></i></div><b>${label}</b>` });
          c.onclick = () => { S.set('display.theme', id); S.set('display.themePack', ''); show('display'); };
          themes.append(c);
        }
        const accents = h('div.row', { style: { flexWrap: 'wrap', gap: '18px' } });
        for (const [n, c] of ACCENTS) { const s = h('div.swatch' + (S.get('display.accent') === c ? '.on' : ''), { title: n, style: { background: c, width: '64px', height: '64px' } }); s.onclick = () => { S.set('display.accent', c); show('display'); }; accents.append(s); }
        const custom = h('input.wc-col.acc-custom', { type: 'color', value: S.get('display.accent'), title: 'Custom accent' });
        custom.oninput = () => S.set('display.accent', custom.value);
        accents.append(custom);
        // owned Play Store theme packs + shortcut to the Themes tab
        for (const p of THEME_PACKS.filter((x) => Themes.owns(x.id))) {
          const c = h('div.theme-card' + (S.get('display.themePack') === p.id ? '.on' : ''), { html: `<div class="tc-prev" style="background:${p.pv.bg}"><i style="background:${p.pv.s}"></i><i style="background:${p.accent}"></i></div><b>${esc(p.name)}</b>` });
          c.onclick = () => { Themes.apply(p.id); show('display'); };
          themes.append(c);
        }
        const more = h('div.theme-card.more', { html: `<div class="tc-prev">${icon('download')}</div><b>Get themes</b>` });
        more.onclick = () => OS.launch('store', { tab: 'themes' });
        themes.append(more);
        // wallpaper: type first, then the options of that type
        const type = S.get('display.wallType');
        const typeSeg = Seg(WALL_TYPES.map((t) => ({ id: t.id, label: t.name })), type, (v) => { S.set('display.wallType', v); show('display'); });
        const walls = h('div.set-cards');
        const card = (name, bg, on, fn, badge = '') => { const c = h('div.wall-card' + (on ? '.on' : ''), { html: `<div class="wc-prev">${badge ? `<span class="wc-badge${badge === 'PARTICLES' ? ' px' : ''}">${badge}</span>` : ''}</div><b>${esc(name)}</b>` }); $(c, '.wc-prev').style.background = bg; $(c, '.wc-prev').style.backgroundSize = 'cover'; c.onclick = fn; return c; };
        const acc = S.get('display.accent');
        let extra = null;
        if (type === 'static') for (const w of WALLPAPERS) walls.append(card(w.name, wallpaperCSS(w.id, acc), S.get('display.wallpaper') === w.id, () => { S.set('display.wallpaper', w.id); show('display'); }));
        else if (type === 'live') for (const w of LIVE_WALLPAPERS) walls.append(card(w.name, livePreviewCSS(w.id, acc), S.get('display.liveWall') === w.id, () => { S.set('display.liveWall', w.id); show('display'); }, w.particles ? 'PARTICLES' : 'LIVE'));
        else if (type === 'gradient') {
          const cur = S.get('display.wallGrad');
          for (const g of GRADIENTS) { const v = g.join(','); walls.append(card(`${g[0]} → ${g[1]}`, gradCSS(v), cur === v, () => { S.set('display.wallGrad', v); show('display'); })); }
          const [c1, c2, ang] = parseGrad(cur);
          const i1 = h('input.wc-col', { type: 'color', value: c1 }), i2 = h('input.wc-col', { type: 'color', value: c2 });
          const upd = (a = parseGrad(S.get('display.wallGrad'))[2]) => S.set('display.wallGrad', `${i1.value},${i2.value},${Math.round(a)}`);
          i1.oninput = () => upd(); i2.oninput = () => upd();
          extra = h('div.card.col', h('div.row', { style: { gap: '18px' } }, h('div.h3.grow', 'Custom gradient'), h('span.dim', 'From'), i1, h('span.dim', 'to'), i2),
            SliderRow('Angle', { min: 0, max: 360, step: 1, value: ang, onInput: (v) => upd(v) }, (v) => Math.round(v) + '°'));
        } else {
          const cur = S.get('display.wallColor');
          const row = h('div.row', { style: { flexWrap: 'wrap', gap: '18px' } });
          for (const c of ['#000000', '#0b0c10', '#101828', '#1a0b2e', '#0b1d0f', '#2b0a0a', '#1e130c', '#2c2f36', '#dfe3ea']) { const sw = h('div.swatch' + (cur === c ? '.on' : ''), { style: { background: c, width: '64px', height: '64px', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.15)' } }); sw.onclick = () => { S.set('display.wallColor', c); show('display'); }; row.append(sw); }
          const cc = h('input.wc-col', { type: 'color', value: cur }); cc.oninput = () => S.set('display.wallColor', cc.value); row.append(cc);
          walls.append(row);
        }
        const editW = h('button.btn', { html: icon('grid') + 'Choose home widgets' });
        editW.onclick = () => import('../system/launcher.js').then(({ Launcher }) => { OS.home(); setTimeout(() => Launcher.openWidgetPicker(), 350); });
        const homeGroup = group('Home screen', h('div.card.col',
          h('div.row', h('div.grow', h('div.h3', 'Cinematic car home'), h('div.dim', 'First home page shows only your car in 3D with the time and date')), sw('display.homeStage')),
          h('div.row', h('div.grow', h('div.h3', 'Director camera'), h('div.dim', 'Cinematic shots that look around the vehicle (off = slow turntable)')), sw('display.homeCinematic')),
          h('div.row', h('div.grow', h('div.h3', 'Home widgets'), h('div.dim', `${(Store.get('home.widgets', []) || []).length} on home — add, remove and reorder`)), editW)));
        return h('div.col',
          group('Theme', themes),
          group('Accent colour', accents),
          group('Wallpaper type', typeSeg),
          group(WALL_TYPES.find((t) => t.id === type).name + ' wallpapers', walls, extra),
          homeGroup,
          group('Screen', h('div.card.col', SliderRow('Brightness', { min: 0.2, max: 1, step: 0.01, value: S.get('display.brightness'), onInput: set('display.brightness') }, (v) => Math.round(v * 100) + '%'),
            h('div.row', h('div.grow', h('div.h3', 'Animations'), h('div.dim', 'Window, launch and transition motion')), sw('display.animations')))));
      },
      fonts() {
        const list = h('div.list');
        for (const [id, label, sub] of FONTS) {
          const stack = id === 'System' ? 'system-ui' : `"${id}"`;
          const li = ListItem({ title: h('span', { style: { fontFamily: stack, fontSize: '1.2em' } }, label), sub, right: S.get('display.font') === id ? el(icon('check', 'accent')) : null, onClick: () => { S.set('display.font', id); show('fonts'); }, chevron: false });
          li.querySelector('.li-sub').style.fontFamily = stack;
          list.append(li);
        }
        const preview = h('div.card', h('div.cap', 'Preview'), h('div.h1', { style: { margin: '10px 0' } }, '0–100 km/h in 2.9 s'), h('div.dim', 'The quick brown fox jumps over the lazy dog. 1234567890'));
        return h('div.col', group('Typeface', list), group('Size', h('div.card', SliderRow('Font scale', { min: 0.8, max: 1.3, step: 0.05, value: S.get('display.fontScale'), onChange: set('display.fontScale') }, (v) => Math.round(v * 100) + '%'))), preview);
      },
      saver() {
        const cards = h('div.saver-cards');
        for (const sv of SAVERS) {
          const c = h('div.saver-card' + (S.get('display.saver') === sv.id ? '.on' : ''), { html: `<div class="sv-prev" data-saver="${sv.id}">${saverThumb(sv.id)}</div><div class="sv-meta"><b>${sv.name}</b><small>${sv.desc}</small></div>` });
          c.onclick = () => { Sound.tick(); S.set('display.saver', sv.id); show('saver'); };
          const pv = h('button.btn.sm', { html: icon('play') + 'Preview' }); pv.onclick = (e) => { e.stopPropagation(); Screensaver.start(sv.id); };
          $(c, '.sv-meta').append(pv);
          // the image / particle savers preview a real frame of their artwork
          if (sv.id === 'gallery') $(c, '.sv-prev').style.backgroundImage = `url(${SAVER_IMAGES[0].src})`;
          if (sv.id === 'particles') $(c, '.sv-prev').style.background = livePreviewCSS('bloom', S.get('display.accent'));
          cards.append(c);
        }
        // gallery: slideshow of all artworks, or pin one
        const imgs = h('div.saver-imgs');
        const curImg = S.get('display.saverImage');
        const imgCard = (id, name, bg) => {
          const c = h('div.saver-img' + (curImg === id ? '.on' : ''), { html: `<div class="si-prev">${id === 'all' ? icon('play') : ''}</div><b>${esc(name)}</b>` });
          $(c, '.si-prev').style.background = bg;
          c.onclick = () => { Sound.tick(); S.set('display.saverImage', id); S.set('display.saver', 'gallery'); show('saver'); };
          c.ondblclick = () => Screensaver.start('gallery', { image: id });
          return c;
        };
        imgs.append(imgCard('all', 'Slideshow', `linear-gradient(90deg, rgba(0,0,0,.35), rgba(0,0,0,.35)), url(${SAVER_IMAGES[2].src}) center/cover`));
        for (const m of SAVER_IMAGES) imgs.append(imgCard(m.id, m.name, `url(${m.src}) center/cover`));
        const pvImg = h('button.btn.sm', { html: icon('play') + 'Preview gallery' }); pvImg.onclick = () => Screensaver.start('gallery');
        const start = h('button.btn.primary', { html: icon('moon') + 'Start now' }); start.onclick = () => Screensaver.start();
        return h('div.col',
          h('div.card.row', el(icon('moon')), h('div.grow', h('div.h3', 'Idle screen'), h('div.dim', 'When the HMI sits idle, the selected saver takes over: the particle artwork gallery, a live particle field, your car in the showroom, the sport cluster or a minimal night clock. Tap anywhere to return.')), start),
          group('Choose a saver', cards),
          group('Particle gallery artwork', h('div.card.col', h('div.row', h('div.grow.dim', 'Play every artwork as a slow Ken Burns slideshow, or pin a single image. Double-tap to preview one.'), pvImg), imgs)),
          group('Start after', h('div.card', Seg(SAVER_TIMES.map((t) => ({ id: t, label: t ? fmtT(t) : 'Never' })), S.get('display.saverTimeout'), (v) => { S.set('display.saverTimeout', +v); renderNav(); }, 'block'))),
          group('Home screen', h('div.list', ListItem({ icon: 'grid', title: 'Widget strip', sub: 'Compact clock, match, comms and wallet cards above the app grid', right: sw('display.homeWidgets') }))));
      },
      home() {
        const shapes = h('div.set-cards');
        for (const [id, label] of [['squircle', 'Squircle'], ['circle', 'Circle'], ['rounded', 'Rounded'], ['teardrop', 'Teardrop']]) {
          const c = h('div.shape-card' + (S.get('display.iconShape') === id ? '.on' : ''), { html: `<div class="sc-prev" data-shape="${id}">${appIcon(OS.app('gamecenter'), 84)}</div><b>${label}</b>` });
          c.onclick = () => { S.set('display.iconShape', id); show('home'); };
          shapes.append(c);
        }
        return h('div.col',
          group('Icon shape', shapes),
          group('Icon style', h('div.card', Seg([{ id: 'gloss', label: 'Gloss' }, { id: 'flat', label: 'Flat' }, { id: 'mono', label: 'Monochrome' }], S.get('display.iconStyle'), set('display.iconStyle'), 'block'))),
          group('Layout', h('div.list',
            ListItem({ icon: 'grid', title: 'Grid columns', right: Seg([{ id: 6, label: '6' }, { id: 7, label: '7' }, { id: 8, label: '8' }, { id: 9, label: '9' }], S.get('display.gridCols'), (v) => S.set('display.gridCols', +v)) }),
            ListItem({ icon: 'text', title: 'Show app labels', right: sw('display.showLabels') }),
            ListItem({ icon: 'back', title: 'Edge swipe back gesture', sub: 'Swipe from the left edge to go back', right: sw('system.gestures') }),
            ListItem({ icon: 'refresh', title: 'Reset home layout', onClick: () => { Store.del('home.layout'); Store.del('dock'); OS.emit('layout'); OS.emit('dock'); toast('Home layout reset'); } }))));
      },
      sound() {
        const pct = (v) => Math.round(v * 100) + '%';
        return h('div.col',
          group('Volume', h('div.card.col',
            SliderRow('Master', { min: 0, max: 1, step: 0.01, value: S.get('sound.master'), onInput: set('sound.master') }, pct),
            SliderRow('Media & games', { min: 0, max: 1, step: 0.01, value: S.get('sound.media'), onInput: set('sound.media') }, pct),
            SliderRow('Team comms', { min: 0, max: 1, step: 0.01, value: S.get('sound.comms'), onInput: set('sound.comms') }, pct),
            SliderRow('Alerts & notifications', { min: 0, max: 1, step: 0.01, value: S.get('sound.alerts'), onInput: set('sound.alerts'), onChange: () => Sound.notify() }, pct))),
          group('Interface', h('div.list', ListItem({ icon: 'volume', title: 'Touch sounds', right: sw('sound.ui') })), h('div.card', SliderRow('Touch sound volume', { min: 0, max: 1, step: 0.01, value: S.get('sound.uiVolume'), onInput: set('sound.uiVolume'), onChange: () => Sound.tap() }, pct))));
      },
      notifications() {
        const blocked = new Set(Store.get('notif.blocked', []));
        const apps = h('div.list');
        for (const id of OS.installed()) {
          const d = OS.app(id);
          apps.append(ListItem({ icon: appIcon(d, 48), title: d.name, right: Switch(!blocked.has(id), (v) => { v ? blocked.delete(id) : blocked.add(id); Store.set('notif.blocked', [...blocked]); }) }));
        }
        return h('div.col', group('General', h('div.list',
          ListItem({ icon: 'belloff', title: 'Do not disturb', sub: 'Silence all notifications and heads-up banners', right: sw('system.dnd') }),
          ListItem({ icon: 'bell', title: 'Heads-up banners', sub: 'Show notifications on top of apps', right: sw('notif.headsUp') }))), group('Per app', apps));
      },
      network() {
        const nets = [['Frontier-Paddock', 4, true], ['Pit-Lane-5G', 3, false], ['Team_Alpha_Hotspot', 2, false], ['Guest-Track', 1, false]];
        const wl = h('div.list');
        if (S.get('system.wifi')) nets.forEach(([n, s, c]) => wl.append(ListItem({ icon: 'wifi', title: n, sub: c ? 'Connected' : 'Saved', right: c ? h('span.tag.ok', 'Connected') : null, onClick: () => toast(c ? 'Already connected' : `Connecting to ${n}…`) })));
        const bl = h('div.list');
        if (S.get('system.bluetooth')) [['Pilot Headset X2', 'Connected · comms'], ['Phone', 'Connected · notifications'], ['Racing Wheel BT', 'Paired']].forEach(([n, s]) => bl.append(ListItem({ icon: 'bluetooth', title: n, sub: s, onClick: () => toast(n) })));
        return h('div.col',
          group('Wi-Fi', h('div.list', ListItem({ icon: 'wifi', title: 'Wi-Fi', right: Switch(S.get('system.wifi'), (v) => { S.set('system.wifi', v); show('network'); }) })), wl),
          group('Bluetooth', h('div.list', ListItem({ icon: 'bluetooth', title: 'Bluetooth', right: Switch(S.get('system.bluetooth'), (v) => { S.set('system.bluetooth', v); show('network'); }) })), bl),
          group('Mobile', h('div.list', ListItem({ icon: 'signal', title: 'Telematics modem', sub: 'LTE · Strong signal', right: h('span.tag.ok', 'Online') }))));
      },
      apps() {
        const list = h('div.list');
        for (const id of OS.installed()) {
          const d = OS.app(id);
          list.append(ListItem({ icon: appIcon(d, 48), title: d.name, sub: `${OS.installedVersion(id)} · ${(d.size + Store.usage('app.' + id) / 1e6).toFixed(1)} MB${OS.running.some((t) => t.def.id === id) ? ' · Running' : ''}`, onClick: () => appInfo(id) }));
        }
        const store = h('button.btn', { html: icon('download') + 'Get more apps' }); store.onclick = () => OS.launch('store');
        return h('div.col', group(`${OS.installed().length} apps installed`, list), store);
      },
      units() {
        return h('div.col', group('Units', h('div.list',
          ListItem({ icon: 'gauge', title: 'Distance & speed', right: Seg([{ id: 'metric', label: 'km/h' }, { id: 'imperial', label: 'mph' }], S.get('system.units'), set('system.units')) }),
          ListItem({ icon: 'thermo', title: 'Temperature', right: Seg([{ id: 'C', label: '°C' }, { id: 'F', label: '°F' }], S.get('system.tempUnit'), set('system.tempUnit')) }))),
          group('Time', h('div.list', ListItem({ icon: 'clock', title: '24-hour clock', right: sw('system.clock24') }), ListItem({ icon: 'globe', title: 'Time zone', sub: Intl.DateTimeFormat().resolvedOptions().timeZone, right: h('span.dim', 'Automatic') }))));
      },
      system() {
        return h('div.col',
          group('Graphics', h('div.list',
            ListItem({ icon: 'threeD', title: 'Renderer', sub: `Active: ${GPU.info}. Changes apply after restart.`, right: Seg([{ id: 'auto', label: 'Auto' }, { id: 'canvas', label: 'Canvas 2D' }], S.get('system.renderer'), (v) => { S.set('system.renderer', v); dialog({ title: 'Restart required', body: 'Restart Frontier OS now to switch renderer?', buttons: [{ id: 'n', label: 'Later' }, { id: 'y', label: 'Restart', primary: true }] }).then((r) => r === 'y' && location.reload()); }) }),
            ListItem({ icon: 'gauge', title: 'Show FPS overlay', right: sw('system.devFps') }))),
          group('Tasks', h('div.list', ListItem({ icon: 'close', title: 'Stop all running apps', sub: `${OS.running.length} running`, onClick: () => { OS.killAll(); OS.launch('settings'); toast('All apps stopped'); show('system'); } }))),
          group('Reset', h('div.list',
            ListItem({ icon: 'refresh', title: 'Reset settings', sub: 'Theme, fonts, sound and preferences', onClick: async () => { if (await dialog({ title: 'Reset all settings?', buttons: [{ id: 'n', label: 'Cancel' }, { id: 'y', label: 'Reset', danger: true }] }) === 'y') { S.reset(); show('system'); toast('Settings reset'); } } }),
            ListItem({ icon: 'trash', title: 'Factory reset', sub: 'Erase all apps data, setups, liveries and restart', iconColor: 'var(--danger)', onClick: async () => { if (await dialog({ title: 'Factory reset?', body: 'This erases everything stored on this HMI.', buttons: [{ id: 'n', label: 'Cancel' }, { id: 'y', label: 'Erase everything', danger: true }] }) === 'y') { Store.clearAll(); location.reload(); } } }))));
      },
      about() {
        const rows = [['OS', `Frontier OS ${OS.version}`], ['Build', OS.build], ['Renderer', GPU.info], ['Display', '1920 × 1080 · scaled ' + (document.getElementById('device').getBoundingClientRect().width / 1920).toFixed(2) + '×'], ['Runtime', 'HTML5 + WebGPU (portable to C++ / Dawn)'], ['Fonts', 'Rajdhani, Inter, Orbitron, JetBrains Mono (SIL OFL)'], ['Uptime', Math.round(performance.now() / 60000) + ' min']];
        const card = h('div.card.row', { style: { gap: '30px' } }, h('div.about-logo', 'F'), h('div', h('div.h1', 'Frontier OS'), h('div.dim', 'Vehicle HMI operating system')));
        const list = h('div.list'); rows.forEach(([a, b]) => list.append(ListItem({ title: a, right: h('span.dim', b) })));
        let taps = 0; card.onclick = () => { if (++taps === 5) { S.set('system.devFps', true); toast('Developer overlay enabled'); } };
        return h('div.col', card, list);
      },
    };

    function appInfo(id) {
      const d = OS.app(id);
      const body = h('div.app-info.scroll');
      const render = () => {
        body.innerHTML = '';
        const running = OS.running.some((t) => t.def.id === id);
        const head = h('div.card.row', { style: { gap: '26px' } }, el(appIcon(d, 120)), h('div.grow', h('div.h1', d.name), h('div.dim', `${d.dev} · v${OS.installedVersion(id)}`), h('div.dim', d.category)));
        const open = h('button.btn.primary', 'Open'); open.onclick = () => OS.launch(id);
        const stop = h('button.btn', { disabled: !running }, 'Force stop'); stop.onclick = () => { OS.kill(id); toast(`${d.name} stopped`); render(); };
        const un = h('button.btn.danger', { disabled: d.system }, 'Uninstall');
        un.onclick = async () => { if (await dialog({ title: `Uninstall ${d.name}?`, buttons: [{ id: 'n', label: 'Cancel' }, { id: 'y', label: 'Uninstall', danger: true }] }) === 'y') { OS.uninstall(id); ctx.pop(); show('apps'); toast(`${d.name} uninstalled`); } };
        head.append(h('div.row', open, stop, un));
        const blocked = new Set(Store.get('notif.blocked', []));
        const list = h('div.list',
          ListItem({ icon: 'storage', title: 'Storage', sub: `App ${d.size} MB · Data ${(Store.usage('app.' + id) / 1024).toFixed(1)} KB`, right: Object.assign(h('button.btn.sm', 'Clear data'), { onclick: (e) => { e.stopPropagation(); Object.keys(localStorage).filter((k) => k.startsWith('frontier.app.' + id + '.')).forEach((k) => localStorage.removeItem(k)); OS.kill(id); toast('Data cleared'); render(); } }) }),
          ListItem({ icon: 'bell', title: 'Notifications', right: Switch(!blocked.has(id), (v) => { v ? blocked.delete(id) : blocked.add(id); Store.set('notif.blocked', [...blocked]); }) }),
          ListItem({ icon: 'info', title: 'Status', sub: running ? 'Running in background' : 'Stopped' }),
          ListItem({ icon: 'shield', title: 'Permissions', sub: d.permissions || 'No special permissions' }));
        body.append(head, list, h('div.card.dim', d.desc || ''));
      };
      render();
      ctx.push('App info', body);
    }

    renderNav(); show(cur);
    return {
      onIntent(intent) {
        if (!intent) return;
        ctx.popAll();
        if (intent.page === 'app') { show('apps'); appInfo(intent.id); }
        else if (R[intent.page]) show(intent.page);
      },
      onResume() { renderNav(); if (cur === 'apps' || cur === 'system') show(cur); },
    };
  },
});
