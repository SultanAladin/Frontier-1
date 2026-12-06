// Play Store — browse, install, update and uninstall apps & games.
import { OS } from '../core/os.js';
import { Store, Bus } from '../core/store.js';
import { h, el, esc, $, $$, seeded, hashStr } from '../core/util.js';
import { icon, appIcon } from '../core/icons.js';
import { Chips, dialog, toast, avatar } from '../core/ui.js';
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
    const state = { tab: 'foryou', q: '', cat: null };

    // ---- shell: navigation rail · top bar · scrolling body ----
    const NAV = [
      { id: 'foryou', label: 'For you', ic: 'star' },
      { id: 'apps', label: 'Apps', ic: 'grid' },
      { id: 'games', label: 'Games', ic: 'gamepad' },
      { id: 'themes', label: 'Themes', ic: 'palette' },
      { id: 'updates', label: 'Updates', ic: 'refresh' },
      { id: 'library', label: 'Library', ic: 'folder' },
    ];
    const rail = h('nav.ps-rail');
    rail.append(h('div.ps-brand', { html: `${appIcon(OS.app('store'), 54)}<div><b>Play Store</b><span>Frontier OS</span></div>` }));
    const navBtns = NAV.map((n) => {
      const b = h('button.ps-nav', { html: `<i class="ps-nav-ic">${icon(n.ic)}</i><span>${n.label}</span><em class="ps-badge num"></em>` });
      b.dataset.id = n.id; b.onclick = () => { Sound.tick(); go(n.id); };
      rail.append(b); return b;
    });
    const tabs = { set: (v) => navBtns.forEach((b) => b.classList.toggle('on', b.dataset.id === v)) };
    const wallet = h('div.ps-wallet');
    const renderBal = () => {
      wallet.innerHTML = `<div class="ps-wallet-glow"></div><span class="cap">Your Credits</span><b class="num">${icon('coin')}${fmtAmt('CR', Wallet.balance('CR'))}</b>`;
      const b = h('button.btn.sm', { html: icon('plus') + 'Top up' }); b.onclick = () => OS.launch('exchange', { tab: 'convert' }); wallet.append(b);
    };
    renderBal(); ctx.own(Wallet.on('change', renderBal));
    rail.append(h('div.grow'), wallet);

    const main = h('div.ps-main');
    const search = h('input', { placeholder: 'Search apps, games & themes' });
    const field = h('div.ps-search', { html: icon('search') }); field.append(search);
    const greet = h('div.ps-greet');
    const top = h('div.ps-top', greet, field);
    const body = h('div.st-body.ps-body.scroll');
    main.append(top, body);
    root.append(rail, main);
    search.addEventListener('input', () => { state.q = search.value.trim().toLowerCase(); render(); });
    const go = (t, cat = null) => { state.tab = t; state.cat = cat; search.value = ''; state.q = ''; tabs.set(t); render(); body.scrollTop = 0; };
    tabs.set(state.tab);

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

    // colours of an item's icon drive the glow / tint of its cards and detail page
    const tint = (it) => {
      if (it.kind === 'game') return [it.g.c1, it.g.c2];
      const bg = it.def.icon?.bg;
      return Array.isArray(bg) ? [bg[0], bg[1] || bg[0]] : [bg || '#3a3f48', bg || '#3a3f48'];
    };
    const tintStyle = (it) => { const [c1, c2] = tint(it); return { '--c1': c1, '--c2': c2 }; };
    const priceLabel = (it) => (priceOf(it) ? `${priceOf(it)} CR` : 'Free');

    function appCard(it) {
      const c = h('div.ps-card', { style: tintStyle(it), html: `<div class="ps-card-glow"></div><div class="ps-card-ic">${iconFor(it, 104)}</div><b class="ellipsis">${esc(it.name)}</b><span class="dim ellipsis">${esc(it.dev || 'Frontier')}</span><div class="ps-card-meta"><span>${it.rating.toFixed(1)} ★</span><i></i><span>${it.size} MB</span><i></i><span>${esc(it.cat)}</span></div>` });
      c.append(actionBtn(it));
      c.onclick = () => detail(it);
      return c;
    }
    function gameCard(it) {
      const c = h('div.ps-gcard', { style: tintStyle(it), html: `<div class="ps-gcover">${gameCover(it.g, 400, 240)}<span class="ps-gtag">${esc(it.cat)}</span></div><div class="ps-ginfo"><div class="grow"><b class="ellipsis">${esc(it.name)}</b><div class="dim">${it.rating} ★ · ${it.size} MB · ${priceLabel(it)}</div></div></div>` });
      $(c, '.ps-ginfo').append(actionBtn(it));
      c.onclick = () => detail(it);
      return c;
    }
    function listRow(it, sub) {
      const r = h('div.ps-lrow', { style: tintStyle(it), html: `${iconFor(it, 72)}<div class="grow"><b class="ellipsis">${esc(it.name)}</b><div class="dim ellipsis">${sub}</div></div>` });
      r.onclick = () => detail(it);
      return r;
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
    const section = (title, content, more, sub) => { const s = h('div.st-section', h('div.ps-sec-head', h('div.grow', h('div.h2', title), sub ? h('div.faint', sub) : ''), more || '')); s.append(content); return s; };
    const seeAll = (t) => Object.assign(h('button.btn.sm.ps-ghost', { html: 'See all' + icon('right') }), { onclick: () => go(t) });

    // ---- hero carousel (auto-advancing, swipeable) ----
    let heroTimer = null, resumeHero = null;
    const stopHero = () => { clearInterval(heroTimer); heroTimer = null; };
    const HERO_MS = 7000;
    function heroCarousel(list) {
      const TAGS = [['star', 'Editor\'s choice'], ['gamepad', 'New in Game Center'], ['bolt', 'Trending now'], ['trophy', 'Staff pick']];
      const wrap = h('div.ps-hero');
      const slides = list.map((it, k) => {
        const [ic, tag] = TAGS[k % TAGS.length];
        const s = h('div.ps-slide', { style: tintStyle(it), html: `<div class="ps-aura"></div><div class="ps-floor"></div>
          <div class="ps-hero-txt"><span class="ps-kicker">${icon(ic)}${tag}</span><div class="ps-hero-title">${esc(it.name)}</div><div class="ps-hero-desc">${esc(it.desc)}</div>
          <div class="ps-hero-meta"><span><b class="num">${it.rating}</b> ★</span><span>${esc(it.cat)}</span><span class="num">${it.size} MB</span><span>${priceLabel(it)}</span></div><div class="ps-hero-acts"></div></div>
          <div class="ps-hero-art"><div class="ps-ring"></div><div class="ps-ring r2"></div><div class="ps-ring r3"></div><div class="ps-hero-ic">${iconFor(it, 230)}</div><div class="ps-hero-shadow"></div></div>` });
        const acts = $(s, '.ps-hero-acts');
        const more = h('button.btn.lg.ps-ghost', 'Details'); more.onclick = (e) => { e.stopPropagation(); detail(it); };
        acts.append(actionBtn(it, true), more);
        s.onclick = () => { if (!swiped) detail(it); };
        wrap.append(s); return s;
      });
      const dots = h('div.ps-dots');
      const dotEls = list.map((it, k) => {
        const d = h('button.ps-dot', { html: `${iconFor(it, 48)}<span><b class="ellipsis">${esc(it.name)}</b><small class="ellipsis">${esc(it.cat)}</small></span><i class="ps-dot-bar"><em></em></i>` });
        d.onclick = (e) => { e.stopPropagation(); Sound.tick(); show(k); restart(); };
        dots.append(d); return d;
      });
      wrap.append(dots);
      let cur = -1, swiped = false;
      const show = (k) => {
        const n = (k + list.length) % list.length; if (n === cur) return;
        cur = n;
        slides.forEach((s, j) => s.classList.toggle('on', j === cur));
        dotEls.forEach((d, j) => { d.classList.remove('on'); if (j === cur) { void d.offsetWidth; d.classList.add('on'); } });
      };
      const restart = () => { stopHero(); heroTimer = setInterval(() => { if (!wrap.isConnected) return stopHero(); show(cur + 1); }, HERO_MS); };
      wrap.addEventListener('pointerdown', (e) => {
        const x0 = e.clientX; swiped = false;
        const up = (ev) => { window.removeEventListener('pointerup', up); const dx = ev.clientX - x0; if (Math.abs(dx) > 70) { swiped = true; show(cur - Math.sign(dx)); restart(); setTimeout(() => (swiped = false), 0); } };
        window.addEventListener('pointerup', up);
      });
      wrap.style.setProperty('--hero-ms', HERO_MS + 'ms');
      show(0); restart(); resumeHero = () => wrap.isConnected && restart();
      return wrap;
    }

    const CATS = [
      { id: 'Vehicle', ic: 'car', c: ['#ff7a1a', '#5a1800'] },
      { id: 'Racing', ic: 'flag', c: ['#ff2d55', '#45061c'] },
      { id: 'Games', ic: 'gamepad', c: ['#8b5cf6', '#1c0d47'], tab: 'games' },
      { id: 'Social', ic: 'users', c: ['#22d3ee', '#05323f'] },
      { id: 'Productivity', ic: 'edit', c: ['#34d399', '#06342a'] },
      { id: 'Themes', ic: 'palette', c: ['#f472b6', '#470a31'], tab: 'themes' },
    ];
    function categoryTiles(all) {
      const row = h('div.ps-cats');
      CATS.forEach((c) => {
        const n = c.tab === 'games' ? GAMES.length : c.tab === 'themes' ? THEME_PACKS.length : all.filter((i) => i.kind === 'app' && i.cat === c.id).length;
        const t = h('button.ps-cat', { style: { '--c1': c.c[0], '--c2': c.c[1] }, html: `<i class="ps-cat-glyph">${icon(c.ic)}</i><i class="ps-cat-ic">${icon(c.ic)}</i><b>${c.id}</b><span class="num">${n} ${c.tab === 'themes' ? 'packs' : c.tab === 'games' ? 'games' : n === 1 ? 'app' : 'apps'}</span>` });
        t.onclick = () => { Sound.tick(); go(c.tab || 'apps', c.tab ? null : c.id); };
        row.append(t);
      });
      return row;
    }
    function gameOfWeek(it) {
      const r = seeded(hashStr(it.id + 'gotw'));
      const bn = h('div.ps-gotw', { style: tintStyle(it), html: `<div class="ps-aura"></div><div class="ps-gotw-cover">${gameCover(it.g, 600, 320)}</div>
        <div class="ps-gotw-txt"><span class="ps-kicker">${icon('trophy')}Game of the week</span><div class="ps-hero-title">${esc(it.name)}</div><div class="ps-hero-desc">${esc(it.desc)}</div>
        <div class="ps-live"><i></i><b class="num">${Math.floor(r() * 3000 + 400).toLocaleString()}</b> drivers playing now</div><div class="ps-hero-acts"></div></div>` });
      $(bn, '.ps-hero-acts').append(actionBtn(it, true));
      bn.onclick = () => detail(it);
      return bn;
    }
    function topCharts(all) {
      const grid = h('div.ps-chart-grid');
      const fill = (mode) => {
        grid.innerHTML = '';
        let l = all.slice();
        if (mode === 'free') l = l.filter((i) => !priceOf(i));
        if (mode === 'paid') l = l.filter((i) => priceOf(i) > 0);
        l.sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name));
        l.slice(0, 9).forEach((i, k) => {
          const r = h('div.ps-chart-item', { style: tintStyle(i), html: `<span class="ps-rank num">${k + 1}</span>${iconFor(i, 68)}<div class="grow"><b class="ellipsis">${esc(i.name)}</b><div class="dim ellipsis">${esc(i.cat)} · ${i.rating} ★</div></div>` });
          r.append(actionBtn(i)); r.onclick = () => detail(i); grid.append(r);
        });
        repaint();
      };
      const seg = Chips([{ id: 'rated', label: 'Top rated', icon: 'star' }, { id: 'free', label: 'Top free', icon: 'download' }, { id: 'paid', label: 'Top paid', icon: 'coin' }], 'rated', fill);
      fill('rated');
      return section('Top charts', grid, seg);
    }
    function creditsPromo() {
      const p = h('div.ps-promo', { html: `<div class="ps-coins"><i></i><i></i><i></i></div><div class="grow"><b>Running low on Credits?</b><div class="dim">Convert PixelCoin or Nitro in Wallet — fixed rates, 1 NTR = 17.50 CR. Credits buy apps, games, themes and paint.</div></div>` });
      const b = h('button.btn.primary', { html: icon('coin') + 'Open Wallet' }); b.onclick = () => OS.launch('exchange', { tab: 'convert' });
      p.append(b); return p;
    }

    function render() {
      stopHero();
      body.innerHTML = '';
      const nU = updates().length;
      navBtns.find((b) => b.dataset.id === 'updates').querySelector('.ps-badge').textContent = nU || '';
      const hr = new Date().getHours();
      const nav = NAV.find((n) => n.id === state.tab);
      greet.innerHTML = `<span class="cap">${hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'}, driver</span><b>${state.q ? 'Search' : state.cat ? esc(state.cat) : nav.label}</b>`;
      const all = items();
      body.classList.remove('ps-enter'); void body.offsetWidth; body.classList.add('ps-enter');
      if (state.q) {
        const res = all.filter((i) => (i.name + ' ' + i.cat + ' ' + i.dev).toLowerCase().includes(state.q));
        const th = THEME_PACKS.filter((p) => (p.name + ' ' + p.tag + ' ' + p.dev).toLowerCase().includes(state.q));
        const grid = h('div.ps-grid'); res.forEach((i) => grid.append(appCard(i)));
        body.append(section(`Results for “${state.q}”`, res.length ? grid : h('div.st-empty', { html: `${icon('search')}<div>No apps or games match</div>` }), '', `${res.length} apps & games · ${th.length} themes`));
        if (th.length) { const tg = h('div.th-grid'); th.forEach((p) => tg.append(themeCard(p, true))); body.append(section('Themes', tg)); }
        return;
      }
      if (state.tab === 'foryou') {
        const featured = [all.find((i) => i.id === 'telemetry'), all.find((i) => i.gid === 'glimmer'), all.find((i) => i.id === 'laptimer'), all.find((i) => i.gid === 'solitaire') || all.find((i) => i.id === 'lighting')].filter(Boolean);
        body.append(heroCarousel(featured));
        body.append(section('Browse categories', categoryTiles(all)));
        const rec = h('div.ps-row'); all.filter((i) => i.kind === 'app' && !i.system).slice(0, 10).forEach((i) => rec.append(appCard(i)));
        body.append(section('Recommended for your vehicle', rec, seeAll('apps'), 'Picked for your drivetrain, cockpit and driving style'));
        const games = all.filter((i) => i.kind === 'game');
        const gotw = games.find((i) => i.gid === 'glimmer') || games[0];
        if (gotw) body.append(gameOfWeek(gotw));
        const gr = h('div.ps-row'); games.filter((i) => i !== gotw).forEach((i) => gr.append(gameCard(i)));
        body.append(section('Lobby games', gr, seeAll('games'), 'Play with drivers in the Game Center lobby'));
        body.append(topCharts(all));
        const tr = h('div.ps-row'); THEME_PACKS.slice(0, 5).forEach((p) => tr.append(themeCard(p)));
        body.append(section('Themes for your cockpit', tr, seeAll('themes')));
        body.append(creditsPromo());
      } else if (state.tab === 'apps') {
        const apps = all.filter((i) => i.kind === 'app');
        const cats = [...new Set(apps.map((i) => i.cat))].sort();
        const chips = Chips([{ id: '*', label: 'All' }, ...cats.map((c) => ({ id: c, label: c }))], state.cat || '*', (c) => { state.cat = c === '*' ? null : c; render(); });
        chips.classList.add('ps-chips');
        body.append(chips);
        const show = state.cat ? [state.cat] : cats;
        for (const c of show) { const g = h('div.ps-grid'); apps.filter((i) => i.cat === c).forEach((i) => g.append(appCard(i))); if (g.children.length) body.append(section(c, g, '', `${g.children.length} ${g.children.length === 1 ? 'app' : 'apps'}`)); }
      } else if (state.tab === 'games') {
        const games = all.filter((i) => i.kind === 'game');
        const gotw = games.find((i) => i.gid === 'glimmer') || games[0];
        if (gotw) body.append(gameOfWeek(gotw));
        const g = h('div.ps-ggrid'); games.forEach((i) => g.append(gameCard(i)));
        body.append(section('Games for Game Center', g, '', `${games.length} games · all playable in the lobby`));
      } else if (state.tab === 'themes') {
        const cur = Themes.get(Themes.active);
        const banner = h('div.th-banner', { html: `<div><div class="cap">Theme store</div><div class="h1">Make the cockpit yours</div><div class="dim">Every pack bundles colours, accent, wallpaper, typeface and icon style. Live packs animate behind your car.</div></div>` });
        const rs = h('button.btn', { html: icon('refresh') + 'Stock theme' }); rs.onclick = () => { Themes.reset(); toast('Stock Frontier theme restored'); render(); };
        banner.append(h('div.th-cur', { html: `<span class="cap">Applied</span><b>${cur ? esc(cur.name) : 'Frontier stock'}</b>` }), rs);
        const g = h('div.th-grid'); THEME_PACKS.forEach((p) => g.append(themeCard(p, true)));
        body.append(banner, section('All themes', g));
      } else if (state.tab === 'updates') {
        const ups = updates();
        const list = h('div.ps-list');
        ups.forEach((i) => { const r = listRow(i, `${OS.installedVersion(i.id)} → ${i.version} · ${Math.ceil(i.size / 3)} MB`); r.append(actionBtn(i)); list.append(r); });
        const all2 = h('button.btn.primary', { html: icon('refresh') + 'Update all' }); all2.onclick = () => ups.forEach((i) => !jobs.has(i.id) && startJob(i, true));
        body.append(section(ups.length ? `${ups.length} updates available` : 'All apps are up to date', ups.length ? list : h('div.st-empty', { html: `${icon('check')}<div>Everything is up to date</div>` }), ups.length ? all2 : ''));
      } else if (state.tab === 'library') {
        const inst = all.filter(installed);
        const mb = inst.reduce((a, i) => a + i.size, 0);
        const stor = h('div.ps-storage', { html: `<div class="grow"><span class="cap">Storage used by apps</span><b class="num">${(mb / 1024).toFixed(2)} GB</b><div class="ps-stor-bar"><i style="width:${Math.min(100, mb / 81.92).toFixed(1)}%"></i></div><span class="faint">${inst.length} installed · 8 GB app partition</span></div>` });
        const list = h('div.ps-list');
        inst.forEach((i) => {
          const r = listRow(i, `${i.kind === 'game' ? 'Game · ' : ''}${esc(i.cat)} · ${i.size} MB`);
          if (!i.system) { const u = h('button.btn.sm.ps-ghost', 'Uninstall'); u.onclick = (e) => { e.stopPropagation(); uninstall(i); }; r.append(u); }
          r.append(actionBtn(i)); list.append(r);
        });
        body.append(stor, section('Installed', list));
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
      const d = h('div.st-detail.ps-detail.scroll', { style: tintStyle(it) });
      const reviews = Math.floor(r() * 9000 + 400), dls = Math.floor(r() * 900 + 50);
      const hero = h('div.ps-dhero', { html: `<div class="ps-aura"></div><div class="ps-floor"></div><div class="ps-dhero-ic">${iconFor(it, 184)}</div>
        <div class="grow ps-dhero-txt"><span class="ps-kicker">${icon(it.kind === 'game' ? 'gamepad' : 'grid')}${it.kind === 'game' ? 'Game' : 'App'} · ${esc(it.cat)}${it.system ? ' · System' : ''}</span><div class="ps-hero-title">${esc(it.name)}</div><div class="ps-dev">${esc(it.dev || 'Frontier')}</div>
        <div class="ps-pills"><span><b class="num">${it.rating} ★</b><small>${reviews.toLocaleString()} reviews</small></span><span><b class="num">${dls}K+</b><small>Downloads</small></span><span><b class="num">${it.size} MB</b><small>Size</small></span><span><b class="num">${it.version}</b><small>Version</small></span><span><b>${priceLabel(it)}</b><small>${priceOf(it) ? (Wallet.owns(it.id) ? 'Purchased' : 'One-time') : 'No purchase'}</small></span></div></div>` });
      const acts = h('div.ps-dacts'); acts.append(actionBtn(it, true));
      if (installed(it) && !it.system) { const u = h('button.btn.lg.ps-ghost', 'Uninstall'); u.onclick = () => uninstall(it); acts.append(u); }
      hero.append(acts);

      const shots = h('div.ps-shots');
      const [c1] = tint(it);
      for (let k = 0; k < 5; k++) {
        const s = h('div.ps-shot', { style: { background: `radial-gradient(420px 240px at ${15 + k * 18}% 20%, color-mix(in srgb, ${c1} 45%, transparent), transparent), linear-gradient(160deg, #15171c, #07080a)` } });
        s.innerHTML = it.kind === 'game' && k === 0 ? gameCover(it.g, 520, 300)
          : `<div class="st-shot-ui">${Array.from({ length: 5 }, () => `<i style="width:${30 + r() * 60}%;opacity:${0.12 + r() * 0.28}"></i>`).join('')}</div><div class="st-shot-ic">${iconFor(it, 80)}</div><div class="ps-shot-cards">${Array.from({ length: 3 }, () => `<i style="height:${40 + r() * 50}%"></i>`).join('')}</div>`;
        shots.append(s);
      }
      const about = h('div.ps-about', h('div.h2', 'About this ' + (it.kind === 'game' ? 'game' : 'app')), h('div.dim', { style: { fontSize: '1.08em', lineHeight: 1.5 } }, it.desc || ''),
        h('div.ps-tags', { html: [it.cat, it.kind === 'game' ? 'Lobby multiplayer' : 'Vehicle-ready', 'Wheel controls', it.size < 40 ? 'Lightweight' : 'HD assets'].map((t) => `<span>${esc(t)}</span>`).join('') }),
        it.g ? h('div.tag', { style: { marginTop: '6px', alignSelf: 'flex-start' } }, 'Controls: ' + it.g.controls) : '',
        h('div.h2', { style: { marginTop: '18px' } }, 'What\'s new'), h('div.dim', `Version ${it.version}: performance improvements, refreshed visuals for the Frontier OS theme engine and bug fixes.`));

      // ratings: histogram + your rating + reviews
      const dist = [0, 0, 0, 0, 0].map((_, k) => (k === 0 ? 0.55 + r() * 0.25 : r() * (0.5 / (k + 1))));
      const sum = dist.reduce((a, b) => a + b, 0);
      const hist = h('div.ps-hist', { html: `<div class="ps-avg"><b class="num">${it.rating}</b><span class="stars">${'★'.repeat(Math.round(it.rating))}<i>${'★'.repeat(5 - Math.round(it.rating))}</i></span><small>${reviews.toLocaleString()} reviews</small></div><div class="ps-bars">${dist.map((v, k) => `<div><span>${5 - k}</span><i><em style="width:${(v / sum * 100).toFixed(1)}%"></em></i></div>`).join('')}</div>` });
      const my = ratingsMine[it.id] || 0;
      const rate = h('div.st-rate');
      for (let k = 1; k <= 5; k++) { const s = h('button.st-star' + (k <= my ? '.on' : ''), '★'); s.onclick = () => { ratingsMine[it.id] = k; Store.set('store.myRatings', ratingsMine); $$(rate, '.st-star').forEach((x, j) => x.classList.toggle('on', j < k)); Sound.tick(); toast('Thanks for rating!'); }; rate.append(s); }
      const side = h('div.ps-rside', hist, h('div.h3', { style: { marginTop: '8px' } }, 'Rate this ' + (it.kind === 'game' ? 'game' : 'app')), rate);
      const revs = h('div.ps-reviews');
      for (let k = 0; k < 3; k++) {
        const name = REVIEWERS[Math.floor(r() * REVIEWERS.length)], st = 3 + Math.floor(r() * 3);
        const rv = h('div.ps-review'); const hd = h('div.row'); hd.append(avatar(name, 44), h('div.grow', h('b', name), h('div.faint', `${1 + Math.floor(r() * 28)} days ago`)), h('span', { html: stars(st) }));
        rv.append(hd, h('div.dim', { style: { marginTop: '10px', lineHeight: 1.45 } }, REVIEW_TXT[Math.floor(r() * REVIEW_TXT.length)])); revs.append(rv);
      }
      const cols = h('div.ps-dcols', about, side);
      const like = items().filter((x) => x.id !== it.id && x.kind === it.kind && (x.cat === it.cat || r() < 0.3)).slice(0, 8);
      const likeRow = h('div.ps-row'); like.forEach((x) => likeRow.append(it.kind === 'game' ? gameCard(x) : appCard(x)));
      d.append(hero, shots, cols, section('Ratings & reviews', revs));
      if (like.length) d.append(section('You might also like', likeRow));
      ctx.push(it.name, d);
      repaint();
    }

    render();
    const offs = [OS.on('packages', () => { repaint(); }), Games.on('change', repaint)];
    offs.forEach((o) => ctx.own(o));
    return {
      onResume() { repaint(); if (!heroTimer) resumeHero?.(); },
      onPause() { stopHero(); },
      onDestroy() { stopHero(); },
      onIntent(i) { if (i?.tab) go(i.tab, i.cat || null); if (i?.show) { const it = items().find((x) => x.id === i.show); it && detail(it); } },
    };
  },
});
