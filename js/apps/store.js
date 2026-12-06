// Play Store — browse, install, update and uninstall apps & games.
import { OS } from '../core/os.js';
import { Store, Bus } from '../core/store.js';
import { h, el, esc, $, $$, seeded, hashStr } from '../core/util.js';
import { icon, appIcon } from '../core/icons.js';
import { Tabs, dialog, toast, avatar } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { GAMES, Games, gameCover } from '../services/games.js';
import { Wallet, fmtAmt } from '../services/wallet.js';
import { Themes, THEME_PACKS } from '../services/themes.js';
import { wallpaperCSS, gradCSS, livePreviewCSS } from '../system/wallpaper.js';

const REVIEWERS = ['Kaida_R', 'Mirage', 'Torque_Twin', 'Saffron', 'Echo-7', 'Halcyon', 'Juno'];
const REVIEW_TXT = ['Exactly what I needed between races. Smooth and fast.', 'Love the hologram style, fits the cockpit perfectly.', 'Works great with the wheel controls.', 'Solid update, the new layout is much clearer.', 'Would be 5 stars with more customisation.', 'Super responsive even mid-race.'];

OS.register({
  id: 'store', name: 'Play Store', system: true, category: 'System', version: '3.4.1', size: 26,
  icon: { bg: ['#ff5a4f', '#d81f2a'] },
  desc: 'Discover apps and games for Frontier OS.',
  create(ctx) {
    const root = ctx.root;
    root.classList.add('store');
    const jobs = new Map(); // id -> progress 0..1
    const ratingsMine = Store.get('store.myRatings', {});
    const state = { tab: 'foryou', q: '' };

    const head = h('div.st-head');
    const search = h('input', { placeholder: 'Search apps & games' });
    const field = h('div.field.grow', { html: icon('search') }); field.append(search);
    const tabs = Tabs([{ id: 'foryou', label: 'For you' }, { id: 'apps', label: 'Apps' }, { id: 'games', label: 'Games' }, { id: 'themes', label: 'Themes' }, { id: 'updates', label: 'Updates' }, { id: 'library', label: 'Library' }], state.tab, (t) => { state.tab = t; search.value = ''; state.q = ''; render(); });
    const balChip = h('button.chip.st-bal');
    const renderBal = () => { balChip.innerHTML = `${icon('coin')}<b class="num">${fmtAmt('CR', Wallet.balance('CR'))}</b>`; };
    balChip.onclick = () => OS.launch('exchange', { tab: 'convert' });
    renderBal(); ctx.own(Wallet.on('change', renderBal));
    head.append(h('div.row', h('div.st-logo', { html: appIcon(OS.app('store'), 56) }), h('div.h2', 'Play Store'), field, balChip), tabs);
    const body = h('div.st-body.scroll');
    root.append(head, body);
    search.addEventListener('input', () => { state.q = search.value.trim().toLowerCase(); render(); });

    // ---- catalogue (apps registered with the OS + games) ----
    const items = () => [
      ...OS.apps.filter((a) => !a.hidden).map((a) => ({ kind: 'app', id: a.id, name: a.name, dev: a.dev, cat: a.category, rating: a.rating, size: a.size, desc: a.desc, version: a.version, def: a, system: a.system })),
      ...GAMES.map((g) => ({ kind: 'game', id: 'game:' + g.id, gid: g.id, name: g.name, dev: g.dev, cat: g.genre, rating: g.rating, size: g.size, desc: g.desc, version: '1.0.0', g })),
    ];
    const installed = (it) => (it.kind === 'app' ? OS.isInstalled(it.id) : Games.isInstalled(it.gid));
    const needsUpdate = (it) => it.kind === 'app' && installed(it) && OS.installedVersion(it.id) !== it.version;
    const updates = () => items().filter(needsUpdate);
    const iconFor = (it, size) => (it.kind === 'app' ? appIcon(it.def, size) : `<div class="st-gicon" style="--s:${size}px;background:linear-gradient(150deg,${it.g.c1},${it.g.c2})">${icon(it.g.glyph)}</div>`);
    const stars = (r) => `<span class="stars">${'★'.repeat(Math.round(r))}<i>${'★'.repeat(5 - Math.round(r))}</i></span>`;

    // ---- pricing: system / preinstalled apps are free, others cost Credits (bought in Exchange) ----
    const priceOf = (it) => {
      if (it.system || (it.def && it.def.preinstalled !== false && it.kind === 'app')) return 0;
      const explicit = it.kind === 'app' ? it.def.price : it.g.price;
      if (explicit != null) return explicit;
      const hsh = hashStr(it.id);
      return hsh % 4 === 0 ? 0 : [149, 249, 399, 599, 199][hsh % 5];
    };
    const owned = (it) => priceOf(it) === 0 || Wallet.owns(it.id) || installed(it);
    async function buyFlow(it) {
      const price = priceOf(it), bal = Wallet.balance('CR');
      const body = h('div.col', { style: { gap: '14px' } },
        h('div.row', { style: { gap: '18px' }, html: iconFor(it, 84) + `<div class="grow"><div class="h2">${esc(it.name)}</div><div class="dim">${esc(it.dev || 'Frontier')} · ${esc(it.cat)}</div></div>` }),
        h('div.st-bill', { html: `<div><span>Price</span><b class="num">${price.toLocaleString()} CR</b></div><div><span>Your Credits</span><b class="num">${fmtAmt('CR', bal)}</b></div><div class="${bal >= price ? '' : 'short'}"><span>After purchase</span><b class="num">${bal >= price ? fmtAmt('CR', bal - price) : `short ${fmtAmt('CR', price - bal)}`}</b></div>` }),
        h('div.dim', 'Purchases are tied to your driver profile — reinstalling later is free.'));
      const buttons = bal >= price ? [{ id: 'c', label: 'Cancel' }, { id: 'b', label: `Buy · ${price} CR`, primary: true }] : [{ id: 'c', label: 'Cancel' }, { id: 'x', label: 'Get Credits in Exchange', primary: true }];
      const r = await dialog({ title: 'Confirm purchase', icon: 'download', body, buttons });
      if (r === 'x') return OS.launch('exchange', { to: 'CR', want: Math.ceil(price - bal), back: 'store' });
      if (r !== 'b') return;
      if (!Wallet.purchase(it.id, price, it.name)) { Sound.error?.(); return toast('Purchase failed'); }
      toast(`Purchased ${it.name} · −${price} CR`); renderBal(); startJob(it, false);
    }

    function actionBtn(it, big = false) {
      const b = h('button.btn' + (big ? '.lg' : '.sm') + '.st-act');
      const paint = () => {
        const p = jobs.get(it.id);
        b.classList.remove('primary');
        if (p != null) { b.innerHTML = `<span class="st-prog" style="--p:${Math.round(p * 100)}%"></span><span>${p < 0.85 ? Math.round(p * 100) + '%' : 'Installing…'}</span>`; b.disabled = true; return; }
        b.disabled = false;
        if (needsUpdate(it)) { b.textContent = 'Update'; b.classList.add('primary'); }
        else if (installed(it)) b.textContent = 'Open';
        else if (!owned(it)) { b.innerHTML = `<span class="st-price">${priceOf(it)} CR</span>`; b.classList.add('primary'); }
        else { b.textContent = 'Install'; b.classList.add('primary'); }
      };
      b.onclick = (e) => {
        e.stopPropagation();
        if (jobs.has(it.id)) return;
        if (needsUpdate(it)) return startJob(it, true);
        if (installed(it)) return it.kind === 'app' ? OS.launch(it.id) : OS.launch('gamecenter', { play: it.gid });
        if (!owned(it)) return buyFlow(it);
        startJob(it, false);
      };
      b._paint = paint; paint();
      return b;
    }
    function startJob(it, isUpdate) {
      Sound.tap();
      jobs.set(it.id, 0);
      const total = 1500 + it.size * 70;
      const t0 = Date.now();
      const iv = setInterval(() => {
        const p = Math.min(1, (Date.now() - t0) / total);
        jobs.set(it.id, p); repaint();
        if (p >= 1) {
          clearInterval(iv); jobs.delete(it.id);
          if (it.kind === 'app') { if (isUpdate) OS.setInstalledVersion(it.id, it.version); else OS.install(it.id); }
          else Games.install(it.gid);
          Sound.success();
          OS.notify({ app: 'store', title: isUpdate ? `${it.name} updated` : `${it.name} installed`, text: isUpdate ? `Now on version ${it.version}` : 'Tap to open', silent: true, onClick: () => (it.kind === 'app' ? OS.launch(it.id) : OS.launch('gamecenter', { play: it.gid })) });
          repaint(); if (state.tab === 'updates' || state.tab === 'library') render();
        }
      }, 120);
    }
    const repaint = () => $$(root.closest('.app-window') || root, '.st-act').forEach((b) => b._paint && b._paint());

    function appCard(it) {
      const c = h('div.st-card', { html: `${iconFor(it, 96)}<div class="st-card-text"><b class="ellipsis">${esc(it.name)}</b><span class="dim ellipsis">${esc(it.cat)}</span><span class="faint">${it.rating.toFixed(1)} ★ · ${it.size} MB</span></div>` });
      c.append(actionBtn(it));
      c.onclick = () => detail(it);
      return c;
    }
    function gameCard(it) {
      const c = h('div.st-gcard', { html: gameCover(it.g, 400, 230) + `<div class="row" style="margin-top:14px"><div class="grow"><b>${esc(it.name)}</b><div class="dim">${esc(it.cat)} · ${it.rating} ★</div></div></div>` });
      $(c, '.row').append(actionBtn(it));
      c.onclick = () => detail(it);
      return c;
    }
    // ---- theme packs ----
    const wallOf = (p) => { const [t, v] = p.wall; return t === 'live' ? livePreviewCSS(v, p.accent) : t === 'gradient' ? gradCSS(v) : t === 'solid' ? v : wallpaperCSS(v, p.accent); };
    const fontOf = (f) => ({ Rajdhani: 'Rajdhani', Inter: 'Inter', Orbitron: 'Orbitron', 'JetBrains Mono': '"JetBrains Mono"' }[f] || 'Inter');
    function themePreview(p, big = false) {
      const ic = (k) => `<i class="th-ic ${p.icons}" style="background:${k === 0 ? p.accent : p.pv.s};${k === 0 ? '' : `box-shadow: inset 0 0 0 1px ${p.accent}33`}"></i>`;
      return `<div class="th-prev${big ? ' big' : ''}" style="--a:${p.accent};--bg:${p.pv.bg};--s:${p.pv.s};--t:${p.pv.t};font-family:${fontOf(p.font)};background:${wallOf(p)};background-size:cover">
        <div class="th-sb"><span>14:48</span><span class="grow"></span><span>23°</span></div>
        <div class="th-time">14:48<small>Sunday, 6 December</small></div>
        <div class="th-car"><svg viewBox="0 0 200 70"><path d="M12 52l14-18q10-14 34-16l40-2q30 0 52 16l26 6q10 3 10 12v6H12z" fill="${p.pv.s}" stroke="${p.accent}" stroke-width="2"/><circle cx="52" cy="56" r="11" fill="#0a0a0a" stroke="${p.accent}" stroke-width="2"/><circle cx="150" cy="56" r="11" fill="#0a0a0a" stroke="${p.accent}" stroke-width="2"/></svg></div>
        <div class="th-wid"><i style="background:${p.accent}"></i><b></b><b></b></div>
        <div class="th-dock">${[0, 1, 2, 3, 4].map(ic).join('')}</div>
        ${p.wall[0] === 'live' ? '<span class="th-live">LIVE</span>' : ''}
      </div>`;
    }
    function themeBtn(p) {
      const b = h('button.btn.sm.st-act');
      const paint = () => {
        const owned = Themes.owns(p.id), active = Themes.active === p.id;
        b.classList.toggle('primary', !active); b.disabled = false;
        b.innerHTML = active ? `${icon('check')}Applied` : owned ? 'Apply' : `<span class="st-price">${p.price} CR</span>`;
      };
      b.onclick = async (e) => {
        e.stopPropagation();
        if (Themes.active === p.id) return;
        if (!Themes.owns(p.id)) {
          const bal = Wallet.balance('CR');
          const body = h('div.col', { style: { gap: '14px' } }, h('div', { html: themePreview(p, true) }), h('div.dim', p.desc),
            h('div.st-bill', { html: `<div><span>Price</span><b class="num">${p.price} CR</b></div><div><span>Your Credits</span><b class="num">${fmtAmt('CR', bal)}</b></div>` }));
          const r = await dialog({ title: `Buy ${p.name}?`, icon: 'palette', body, buttons: bal >= p.price ? [{ id: 'c', label: 'Cancel' }, { id: 'b', label: `Buy & apply · ${p.price} CR`, primary: true }] : [{ id: 'c', label: 'Cancel' }, { id: 'x', label: 'Get Credits in Wallet', primary: true }] });
          if (r === 'x') return OS.launch('exchange', { to: 'CR', want: Math.ceil(p.price - bal), back: 'store' });
          if (r !== 'b') return;
          if (!Themes.buy(p.id)) { Sound.error?.(); return toast('Purchase failed'); }
          Sound.success(); toast(`${p.name} purchased · −${p.price} CR`);
        }
        Themes.apply(p.id); toast(`${p.name} applied`); repaintThemes();
      };
      b._tpaint = paint; paint();
      return b;
    }
    const repaintThemes = () => $$(root.closest('.app-window') || root, '.th-card').forEach((c) => { c.classList.toggle('active', Themes.active === c.dataset.id); c._btn?._tpaint(); });
    function themeCard(p, wide = false) {
      const c = h('div.th-card' + (Themes.active === p.id ? '.active' : ''), { 'data-id': p.id, html: `${themePreview(p)}<div class="th-info"><div class="grow"><b>${esc(p.name)}</b><div class="dim">${esc(p.dev)} · ${esc(p.tag)}</div>${wide ? `<div class="faint th-desc">${esc(p.desc)}</div>` : ''}</div></div>` });
      c._btn = themeBtn(p); $(c, '.th-info').append(c._btn);
      return c;
    }
    const section = (title, content, more) => { const s = h('div.st-section', h('div.row', h('div.h2.grow', title), more || '')); s.append(content); return s; };

    function render() {
      body.innerHTML = '';
      const all = items();
      if (state.q) {
        const res = all.filter((i) => (i.name + ' ' + i.cat + ' ' + i.dev).toLowerCase().includes(state.q));
        const grid = h('div.st-grid'); res.forEach((i) => grid.append(appCard(i)));
        body.append(section(`Results for “${state.q}”`, res.length ? grid : h('div.dim', 'Nothing found.')));
        return;
      }
      if (state.tab === 'foryou') {
        const featured = [all.find((i) => i.id === 'telemetry'), all.find((i) => i.gid === 'fusion'), all.find((i) => i.id === 'laptimer')].filter(Boolean);
        const hero = h('div.st-hero');
        featured.forEach((it, k) => {
          const hue = [190, 40, 20][k];
          const card = h('div.st-hero-card', { style: { background: `radial-gradient(600px 300px at 80% 20%, hsla(${hue},90%,55%,.45), transparent), linear-gradient(135deg, hsl(${hue},40%,14%), #0b0c10)` }, html: `<div class="st-hero-txt"><span class="tag accent">${k === 0 ? 'Editor\'s choice' : k === 1 ? 'New game' : 'Trending'}</span><div class="h1">${esc(it.name)}</div><div class="dim">${esc(it.desc)}</div></div><div class="st-hero-ic">${iconFor(it, 180)}</div>` });
          $(card, '.st-hero-txt').append(actionBtn(it, true));
          card.onclick = () => detail(it);
          hero.append(card);
        });
        body.append(hero);
        const rec = h('div.st-row'); all.filter((i) => i.kind === 'app' && !i.system).slice(0, 8).forEach((i) => rec.append(appCard(i)));
        body.append(section('Recommended for your vehicle', rec));
        const gr = h('div.st-row'); all.filter((i) => i.kind === 'game').forEach((i) => gr.append(gameCard(i)));
        body.append(section('Lobby games', gr, Object.assign(h('button.btn.sm.ghost', 'See all'), { onclick: () => tabs.set('games') || (state.tab = 'games', render()) })));
        const tr = h('div.st-row'); THEME_PACKS.slice(0, 4).forEach((p) => tr.append(themeCard(p)));
        body.append(section('Themes for your cockpit', tr, Object.assign(h('button.btn.sm.ghost', 'See all'), { onclick: () => { tabs.set('themes'); state.tab = 'themes'; render(); } })));
        const top = h('div.st-top');
        [...all].sort((a, b) => b.rating - a.rating).slice(0, 6).forEach((i, k) => { const r = h('div.st-top-item', { html: `<span class="st-rank num">${k + 1}</span>${iconFor(i, 72)}<div class="grow"><b>${esc(i.name)}</b><div class="dim">${esc(i.cat)} · ${i.rating} ★</div></div>` }); r.append(actionBtn(i)); r.onclick = () => detail(i); top.append(r); });
        body.append(section('Top charts', top));
      } else if (state.tab === 'apps') {
        const cats = [...new Set(all.filter((i) => i.kind === 'app').map((i) => i.cat))];
        for (const c of cats) { const g = h('div.st-grid'); all.filter((i) => i.kind === 'app' && i.cat === c).forEach((i) => g.append(appCard(i))); body.append(section(c, g)); }
      } else if (state.tab === 'games') {
        const g = h('div.st-ggrid'); all.filter((i) => i.kind === 'game').forEach((i) => g.append(gameCard(i)));
        body.append(section('Games for Game Center', g));
      } else if (state.tab === 'themes') {
        const cur = Themes.get(Themes.active);
        const banner = h('div.th-banner', { html: `<div><div class="cap">Theme store</div><div class="h1">Make the cockpit yours</div><div class="dim">Every pack bundles colours, accent, wallpaper, typeface and icon style. Live packs animate behind your car.</div></div>` });
        const rs = h('button.btn', { html: icon('refresh') + 'Stock theme' }); rs.onclick = () => { Themes.reset(); toast('Stock Frontier theme restored'); render(); };
        banner.append(h('div.th-cur', { html: `<span class="cap">Applied</span><b>${cur ? esc(cur.name) : 'Frontier stock'}</b>` }), rs);
        const g = h('div.th-grid'); THEME_PACKS.forEach((p) => g.append(themeCard(p, true)));
        body.append(banner, section('All themes', g));
      } else if (state.tab === 'updates') {
        const ups = updates();
        const list = h('div.list');
        ups.forEach((i) => { const r = h('div.list-item', { html: `${iconFor(i, 64)}<div class="li-text"><div class="li-title">${esc(i.name)}</div><div class="li-sub">${OS.installedVersion(i.id)} → ${i.version} · ${Math.ceil(i.size / 3)} MB</div></div>` }); r.append(actionBtn(i)); r.onclick = () => detail(i); list.append(r); });
        const all2 = h('button.btn.primary', { html: icon('refresh') + 'Update all' }); all2.onclick = () => ups.forEach((i) => !jobs.has(i.id) && startJob(i, true));
        body.append(section(ups.length ? `${ups.length} updates available` : 'All apps are up to date', ups.length ? list : h('div.st-empty', { html: `${icon('check')}<div>Everything is up to date</div>` }), ups.length ? all2 : ''));
      } else if (state.tab === 'library') {
        const list = h('div.list');
        all.filter(installed).forEach((i) => {
          const r = h('div.list-item', { html: `${iconFor(i, 64)}<div class="li-text"><div class="li-title">${esc(i.name)}</div><div class="li-sub">${i.kind === 'game' ? 'Game · ' : ''}${esc(i.cat)} · ${i.size} MB</div></div>` });
          if (!i.system) { const u = h('button.btn.sm.ghost', 'Uninstall'); u.onclick = (e) => { e.stopPropagation(); uninstall(i); }; r.append(u); }
          r.append(actionBtn(i)); r.onclick = () => detail(i); list.append(r);
        });
        body.append(section('Installed', list));
      }
    }
    async function uninstall(it) {
      if (await dialog({ title: `Uninstall ${it.name}?`, buttons: [{ id: 'n', label: 'Cancel' }, { id: 'y', label: 'Uninstall', danger: true }] }) !== 'y') return;
      if (it.kind === 'app') OS.uninstall(it.id); else Games.uninstall(it.gid);
      toast(`${it.name} uninstalled`); render(); ctx.depth && ctx.pop();
    }

    function detail(it) {
      Sound.tick();
      const r = seeded(hashStr(it.id));
      const d = h('div.st-detail.scroll');
      const top = h('div.st-dtop', { html: `${iconFor(it, 168)}<div class="grow"><div class="h1">${esc(it.name)}</div><div class="accent h3">${esc(it.dev)}</div><div class="dim">${esc(it.cat)}${it.system ? ' · System app' : ''}</div></div>` });
      const acts = h('div.row'); acts.append(actionBtn(it, true));
      if (installed(it) && !it.system) { const u = h('button.btn.lg', 'Uninstall'); u.onclick = () => uninstall(it); acts.prepend(u); }
      top.append(acts);
      const reviews = Math.floor(r() * 9000 + 400);
      const stats = h('div.st-stats', { html: `<div><b>${it.rating} ★</b><span>${reviews.toLocaleString()} reviews</span></div><div><b>${it.size} MB</b><span>Size</span></div><div><b>${it.version}</b><span>Version</span></div><div><b>${priceOf(it) ? priceOf(it) + ' CR' : 'Free'}</b><span>${priceOf(it) ? (Wallet.owns(it.id) ? 'Purchased' : 'Price') : 'No purchase'}</span></div><div><b>${Math.floor(r() * 900 + 50)}K+</b><span>Downloads</span></div>` });
      const shots = h('div.st-shots');
      for (let k = 0; k < 4; k++) {
        const hue = (hashStr(it.id) % 360 + k * 40) % 360;
        const s = h('div.st-shot', { style: { background: `radial-gradient(400px 220px at ${20 + k * 20}% 30%, hsla(${hue},80%,55%,.35), transparent), linear-gradient(160deg, #15171c, #08090b)` } });
        s.innerHTML = `<div class="st-shot-ui">${Array.from({ length: 5 }, (_, j) => `<i style="width:${30 + r() * 60}%;opacity:${0.15 + r() * 0.3}"></i>`).join('')}</div><div class="st-shot-ic">${iconFor(it, 90)}</div>`;
        shots.append(s);
      }
      const about = h('div.st-section', h('div.h2', 'About this ' + (it.kind === 'game' ? 'game' : 'app')), h('div.dim', { style: { fontSize: '1.08em', lineHeight: 1.45 } }, it.desc || ''), it.g ? h('div.tag', { style: { marginTop: '12px' } }, 'Controls: ' + it.g.controls) : '');
      const news = h('div.st-section', h('div.h2', 'What\'s new'), h('div.dim', `Version ${it.version}: performance improvements, refreshed visuals for the Frontier OS theme engine and bug fixes.`));
      const my = ratingsMine[it.id] || 0;
      const rate = h('div.st-rate');
      for (let k = 1; k <= 5; k++) { const s = h('button.st-star' + (k <= my ? '.on' : ''), '★'); s.onclick = () => { ratingsMine[it.id] = k; Store.set('store.myRatings', ratingsMine); $$(rate, '.st-star').forEach((x, j) => x.classList.toggle('on', j < k)); toast('Thanks for rating!'); }; rate.append(s); }
      const revs = h('div.st-reviews');
      for (let k = 0; k < 3; k++) {
        const name = REVIEWERS[Math.floor(r() * REVIEWERS.length)], st = 3 + Math.floor(r() * 3);
        const rv = h('div.card.flat'); const hd = h('div.row'); hd.append(avatar(name, 44), h('b.grow', name), h('span', { html: stars(st) }));
        rv.append(hd, h('div.dim', { style: { marginTop: '10px' } }, REVIEW_TXT[Math.floor(r() * REVIEW_TXT.length)])); revs.append(rv);
      }
      d.append(top, stats, shots, about, news, h('div.st-section', h('div.h2', 'Rate this ' + (it.kind === 'game' ? 'game' : 'app')), rate), h('div.st-section', h('div.h2', 'Ratings & reviews'), revs));
      ctx.push(it.name, d);
    }

    render();
    const offs = [OS.on('packages', () => { repaint(); }), Games.on('change', repaint)];
    offs.forEach((o) => ctx.own(o));
    return {
      onResume() { repaint(); },
      onIntent(i) { if (i?.tab) { tabs.set(i.tab); state.tab = i.tab; render(); } if (i?.show) { const it = items().find((x) => x.id === i.show); it && detail(it); } },
    };
  },
});
