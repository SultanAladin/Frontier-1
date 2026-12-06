// Magazines — a newsstand of car magazines bought for a few Credits each, and a page-turning reader
// (two-page spreads with a 3D page flip, swipe / tap / arrow keys, reading progress, free preview).
// Covers and spreads are generated SVG/HTML from js/services/magazines.js — no image assets.
// C++ port: MagazinesActivity; covers = vector draw lists; reader = PageCurl over two textures.
import { OS } from '../core/os.js';
import { h, esc, $, $$, clamp, seeded, hashStr } from '../core/util.js';
import { icon } from '../core/icons.js';
import { dialog, toast } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Wallet, fmtAmt } from '../services/wallet.js';
import { Magazines, TITLES, ISSUES, PASS } from '../services/magazines.js';

/* ------------------------------- artwork ------------------------------- */
const CARS = {
  coupe: { body: 'M10 112 L26 90 Q58 80 112 75 L162 50 Q204 38 252 42 L304 62 Q352 68 382 82 L394 102 L392 114 Z', glass: 'M150 74 L176 54 Q206 46 246 48 L286 66 Z', w: [96, 316] },
  hyper: { body: 'M6 114 L18 98 Q92 82 152 72 Q204 46 248 48 Q302 54 344 74 L390 88 L396 108 L394 116 Z', glass: 'M168 70 Q206 52 244 54 Q276 58 300 72 Z', w: [92, 320] },
  classic: { body: 'M12 112 L16 92 Q30 84 72 82 L122 80 Q142 56 172 52 L240 52 Q262 56 282 78 L352 82 Q386 86 390 100 L390 112 Z', glass: 'M132 80 Q148 60 172 58 L236 58 Q252 60 268 80 Z', w: [92, 318] },
  wagon: { body: 'M10 112 L18 90 Q50 80 104 76 L146 50 Q160 42 190 42 L330 44 Q360 46 372 64 L388 84 L392 112 Z', glass: 'M140 74 L162 52 Q172 48 192 48 L326 50 Q346 52 354 74 Z', w: [96, 318] },
};
/** Side-view car as SVG <g>. `scale`, `x`, `y` position it; `id` keeps gradient ids unique. */
function carSVG(car, paint, id, { x = 0, y = 0, s = 1, glow = '#fff', line = false } = {}) {
  const C = CARS[car] || CARS.coupe;
  if (line) {
    return `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${paint}" stroke-width="${1.4 / s * 1.6}" stroke-linejoin="round">
      <path d="${C.body}"/><path d="${C.glass}" opacity=".7"/>${C.w.map((wx) => `<circle cx="${wx}" cy="112" r="24"/><circle cx="${wx}" cy="112" r="12" opacity=".6"/>`).join('')}
      <path d="M0 140 H400" stroke-dasharray="4 6" opacity=".5"/></g>`;
  }
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <defs><linearGradient id="pb${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".18" stop-color="${paint}"/><stop offset=".7" stop-color="${paint}"/><stop offset="1" stop-color="#000" stop-opacity=".9"/></linearGradient></defs>
    <ellipse cx="205" cy="134" rx="205" ry="12" fill="#000" opacity=".55"/>
    <path d="${C.body}" fill="url(#pb${id})"/>
    <path d="${C.body}" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="1.2"/>
    <path d="${C.glass}" fill="#0b0d12" opacity=".92"/><path d="${C.glass}" fill="none" stroke="#fff" stroke-opacity=".3"/>
    <path d="M30 98 Q200 88 380 96" stroke="#fff" stroke-opacity=".35" stroke-width="1.4" fill="none"/>
    <rect x="376" y="86" width="16" height="5" rx="2.5" fill="${glow}"/><rect x="12" y="96" width="12" height="5" rx="2.5" fill="#ff2a2a"/>
    ${C.w.map((wx) => `<circle cx="${wx}" cy="112" r="24" fill="#0a0a0a"/><circle cx="${wx}" cy="112" r="15" fill="#2b2f36"/><circle cx="${wx}" cy="112" r="15" fill="none" stroke="#9aa3b2" stroke-width="2" stroke-dasharray="3 4.2"/><circle cx="${wx}" cy="112" r="4" fill="#9aa3b2"/>`).join('')}
  </g>`;
}
const wrap = (t, n) => { const out = []; let line = ''; for (const w of t.split(' ')) { if ((line + ' ' + w).trim().length > n && line) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); } if (line) out.push(line); return out; };
const MH = { 'mh-wide': `font-family:Orbitron,var(--font);font-weight:700`, 'mh-serif': `font-family:Georgia,'Times New Roman',serif;font-weight:700;font-style:italic`, 'mh-mono': `font-family:'JetBrains Mono',monospace;font-weight:600`, 'mh-thin': `font-family:Inter,var(--font);font-weight:300` };

export function coverSVG(is) {
  const T = Magazines.title(is.mag), id = is.id.replace(/\W/g, ''), r = seeded(hashStr(is.id));
  const light = T.ink !== '#111111';
  const streaks = Array.from({ length: 9 }, (_, i) => `<path d="M${-50 + r() * 300} ${380 + r() * 260} L${650} ${300 + r() * 200}" stroke="${T.accent}" stroke-opacity="${0.08 + r() * 0.25}" stroke-width="${1 + r() * 3}"/>`).join('');
  const head = wrap(is.headline, 13);
  const mhSize = T.name.length > 10 ? 74 : 132;
  return `<svg class="mz-cover-svg" viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="cg${id}" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="${is.bg[0]}"/><stop offset="1" stop-color="${is.bg[1]}"/></linearGradient>
      <radialGradient id="cr${id}" cx=".55" cy=".6" r=".55"><stop offset="0" stop-color="${is.paint}" stop-opacity=".45"/><stop offset="1" stop-color="${is.paint}" stop-opacity="0"/></radialGradient></defs>
    <rect width="600" height="800" fill="url(#cg${id})"/><rect width="600" height="800" fill="url(#cr${id})"/>
    ${streaks}
    <path d="M0 640 L600 580 L600 800 L0 800 Z" fill="#000" opacity="${light ? 0.35 : 0.08}"/>
    ${carSVG(is.car, is.paint, id, { x: 40, y: head.length > 1 ? 372 : 430, s: 1.3, glow: T.accent === '#ff2bd6' ? '#ff2bd6' : '#fff' })}
    <text x="300" y="${mhSize > 100 ? 140 : 118}" text-anchor="middle" fill="${T.ink}" style="${MH[T.font]};font-size:${mhSize}px;letter-spacing:${T.font === 'mh-wide' ? 6 : 0}px" ${T.name.length > 4 ? 'textLength="540" lengthAdjust="spacingAndGlyphs"' : ''}>${esc(T.name)}</text>
    <text x="32" y="${mhSize > 100 ? 178 : 160}" fill="${T.ink}" opacity=".7" style="font:600 15px var(--font);letter-spacing:3px">${esc(T.tag.toUpperCase())}</text>
    <text x="568" y="${mhSize > 100 ? 178 : 160}" text-anchor="end" fill="${T.ink}" opacity=".7" style="font:600 15px var(--font);letter-spacing:2px">NO. ${is.no} · ${esc(is.month.toUpperCase())}</text>
    ${is.lines.map((l, i) => `<rect x="32" y="${222 + i * 54}" width="5" height="34" fill="${T.accent}"/><text x="48" y="${236 + i * 54}" fill="${T.ink}" style="font:700 19px var(--font)">${esc(wrap(l, 30)[0])}</text>${wrap(l, 30)[1] ? `<text x="48" y="${256 + i * 54}" fill="${T.ink}" opacity=".75" style="font:500 17px var(--font)">${esc(wrap(l, 30).slice(1).join(' '))}</text>` : ''}`).join('')}
    ${head.map((l, i) => `<text x="32" y="${670 + i * 66 - (head.length - 1) * 66}" fill="${light ? '#fff' : '#111'}" style="font:700 68px var(--font);letter-spacing:-1px">${esc(l.toUpperCase())}</text>`).join('')}
    <rect x="32" y="700" width="90" height="6" fill="${T.accent}"/>
    <g transform="translate(470 712)"><rect width="100" height="62" fill="#fff"/>${Array.from({ length: 30 }, (_, i) => `<rect x="${6 + i * 3}" y="6" width="${r() < 0.5 ? 1 : 2}" height="40" fill="#000"/>`).join('')}<text x="50" y="57" text-anchor="middle" style="font:600 9px var(--font-mono)" fill="#000">${is.price} CR</text></g>
  </svg>`;
}
function sceneSVG(is, id) {
  const T = Magazines.title(is.mag), r = seeded(hashStr(is.id + 'scene'));
  return `<svg viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="sk${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${is.bg[0]}"/><stop offset=".62" stop-color="${is.bg[1]}"/><stop offset="1" stop-color="#000"/></linearGradient></defs>
    <rect width="600" height="800" fill="url(#sk${id})"/>
    ${Array.from({ length: 40 }, () => `<circle cx="${r() * 600}" cy="${r() * 360}" r="${r() * 1.6}" fill="#fff" opacity="${r() * 0.6}"/>`).join('')}
    <path d="M0 520 Q150 470 300 500 T600 470 V560 H0Z" fill="#000" opacity=".5"/>
    <path d="M-100 800 L270 540 L330 540 L700 800Z" fill="#111"/><path d="M300 548 L300 800" stroke="${T.accent}" stroke-width="5" stroke-dasharray="26 22" opacity=".7"/>
    ${Array.from({ length: 6 }, (_, i) => `<path d="M${-40 + i * 20} ${700 - i * 18} L640 ${600 - i * 14}" stroke="${T.accent}" stroke-opacity="${0.12 + i * 0.05}" stroke-width="2"/>`).join('')}
    ${carSVG(is.car, is.paint, id + 's', { x: 60, y: 560, s: 1.2 })}
  </svg>`;
}

/* -------------------------------- pages -------------------------------- */
function pages(is) {
  const T = Magazines.title(is.mag), F = is.feature, id = is.id.replace(/\W/g, '');
  const folio = (n, side) => `<div class="mz-folio ${side}"><span>${esc(T.name)}</span><span>${is.month}</span><b>${n}</b></div>`;
  const ADS = [
    { app: 'lighting', intent: { tab: 'sets' }, title: 'Light it your way.', sub: 'Neo Tokyo, Aurora, Starlight and more interior lighting sets — now in the Lighting app.', c: ['#2a1a4a', '#ff2bd6'], cta: 'Open Lighting' },
    { app: 'store', intent: { tab: 'themes' }, title: 'A new cockpit, every day.', sub: 'Theme packs with live wallpapers, fonts and icon styles. Only in the Play Store.', c: ['#0f2027', '#2ee6d6'], cta: 'Browse themes' },
    { app: 'store', intent: { show: 'game:solitaire' }, title: 'Deal yourself in.', sub: 'Solitaire Royale — classic Klondike on a pure black table, with live rivals.', c: ['#000000', '#f1c40f'], cta: 'Get the game' },
    { app: 'paint', intent: null, title: 'Wear your colours.', sub: 'Liveries, metallic flakes and chrome wraps in the Paint shop.', c: ['#3a0b0b', '#ff6a1a'], cta: 'Open Paint' },
  ];
  const ad = ADS[hashStr(is.id) % ADS.length];
  return [
    { cls: 'cover', html: coverSVG(is) },
    { cls: 'contents', html: `<div class="mz-mh" style="${MH[T.font]};color:${T.accent}">${esc(T.name)}</div><div class="mz-k">In this issue · No. ${is.no}</div>
      <ol class="mz-toc"><li><b>04</b><div><span>${esc(F.kicker)}</span>${esc(F.title)}</div></li><li><b>06</b><div><span>Data</span>${esc(is.specs.title)}</div></li><li><b>07</b><div><span>${esc(is.short.kicker)}</span>${esc(is.short.title)}</div></li></ol>
      <div class="mz-ed"><div class="mz-k">From the editor</div><p>${esc(F.dek)} Inside you will also find ${esc(is.lines[1].toLowerCase())} and ${esc(is.lines[2].toLowerCase())}.</p><svg viewBox="0 0 410 150">${carSVG(is.car, T.accent, id + 'toc', { line: true })}</svg></div>${folio(2, 'l')}` },
    { cls: 'opener', html: `${sceneSVG(is, id)}<div class="mz-open"><div class="mz-k" style="color:${T.accent}">${esc(F.kicker)}</div><h2>${esc(F.title)}</h2><p>${esc(F.dek)}</p></div>${folio(3, 'r')}` },
    { cls: 'text', html: `<div class="mz-k" style="color:${T.accent}">${esc(F.kicker)}</div><h3>${esc(F.title)}</h3><div class="mz-cols"><p class="dc">${esc(F.body[0])}</p><blockquote style="border-color:${T.accent}">${esc(F.quote)}</blockquote>${F.body.slice(1).map((p) => `<p>${esc(p)}</p>`).join('')}</div>${folio(4, 'l')}` },
    { cls: 'specs', html: `<div class="mz-k" style="color:${T.accent}">By the numbers</div><h3>${esc(is.specs.title)}</h3><svg class="mz-blue" viewBox="-10 20 420 140">${carSVG(is.car, T.accent, id + 'bp', { line: true })}</svg>
      <div class="mz-big" style="color:${T.accent}">${esc(is.specs.rows[0][1])}<small>${esc(is.specs.rows[0][0])}</small></div>
      <table class="mz-spec">${is.specs.rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>${folio(5, 'r')}` },
    { cls: 'short', html: `<div class="mz-k" style="color:${T.accent}">${esc(is.short.kicker)}</div><h3>${esc(is.short.title)}</h3><p class="dc">${esc(is.short.body)}</p>
      <div class="mz-strip"><svg viewBox="0 0 600 260" preserveAspectRatio="xMidYMid slice"><rect width="600" height="260" fill="${is.bg[1]}"/>${carSVG(is.car, is.paint, id + 'sh', { x: 80, y: 60, s: 1.1 })}</svg></div>
      <div class="mz-k">Reader poll · ${esc(is.short.title)}</div><div class="mz-poll">${poll(is).map(([q, v]) => `<div><span>${esc(q)}</span><i><b style="width:${v}%;background:${T.accent}"></b></i><em>${v}%</em></div>`).join('')}</div>
      <div class="mz-k">Next issue</div><p class="mz-next">On sale soon: more stories from ${esc(T.tag.toLowerCase())}.</p>${folio(6, 'l')}` },
    { cls: 'ad', style: `--a1:${ad.c[0]};--a2:${ad.c[1]}`, html: `<div class="mz-adtag">Advertisement</div><div class="mz-adart">${icon(ad.app === 'store' ? 'download' : ad.app === 'lighting' ? 'light' : 'brush')}</div><h2>${esc(ad.title)}</h2><p>${esc(ad.sub)}</p><button class="mz-adbtn" data-app="${ad.app}" data-intent='${ad.intent ? JSON.stringify(ad.intent) : ''}'>${esc(ad.cta)} ${icon('right')}</button>${folio(7, 'r')}` },
    { cls: 'back', html: `<div class="mz-mh" style="${MH[T.font]};color:${T.accent}">${esc(T.name)}</div><p>${esc(T.tag)}</p><div class="mz-k">Thanks for reading No. ${is.no}</div><svg viewBox="0 0 410 150">${carSVG(is.car, '#555', id + 'bk', { line: true })}</svg>` },
  ];
}
/** Seeded reader-poll results for the short article page. */
function poll(is) {
  const r = seeded(hashStr(is.id + 'poll')), a = 30 + Math.round(r() * 30), b = Math.round((100 - a) * (0.4 + r() * 0.3));
  return [['Love it', a], ['Not sure yet', b], ['Not for me', 100 - a - b]];
}
const PREVIEW = 3; // pages readable without buying (cover, contents, opener)

/* --------------------------------- app --------------------------------- */
OS.register({
  id: 'magazines', name: 'Magazines', category: 'Lifestyle', version: '1.0.0', size: 26, rating: 4.7, dev: 'Frontier Media', preinstalled: true,
  icon: { bg: ['#ff6a1a', '#8a1c00'] },
  desc: 'A newsstand of car magazines — motorsport, classics, EVs, tuning culture and design. Issues cost a few Credits; read them with real page turns, or get the Pit Pass for everything.',
  create(ctx) {
    const root = ctx.root; root.classList.add('mz');
    let tab = 'stand';
    const head = h('div.mz-head');
    const tabs = h('div.mz-tabs', { html: '<button data-t="stand">Newsstand</button><button data-t="lib">My library</button>' });
    const bal = h('button.mz-bal'); const updBal = () => (bal.innerHTML = `${icon('coin')}<b class="num">${fmtAmt('CR', Wallet.balance('CR'))}</b>`);
    bal.onclick = () => OS.launch('exchange', { to: 'CR', back: 'magazines' });
    head.append(h('div.mz-title', { html: `<b>Magazines</b><small>${ISSUES.length} issues · ${TITLES.length} titles</small>` }), tabs, h('div.grow'), bal);
    const body = h('div.mz-body.scroll');
    root.append(head, body);
    tabs.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; tab = b.dataset.t; Sound.tick(); render(); };
    updBal(); ctx.own(Wallet.on('change', () => { updBal(); }));
    ctx.own(Magazines.on('change', () => !ctx.depth && render()));

    const coverEl = (is, big) => {
      const owned = Magazines.owns(is.id), p = Magazines.progress(is.id);
      const c = h('div.mz-cov' + (big ? '.big' : ''), { html: `<div class="mz-covart">${coverSVG(is)}</div>${is.hot && !owned ? '<span class="mz-new">NEW</span>' : ''}` });
      if (!big) c.append(h('div.mz-covmeta', { html: `<b>${esc(Magazines.title(is.mag).name)} <span>#${is.no}</span></b><small>${esc(is.headline)}</small><div class="row">${owned ? `<span class="mz-own">${icon('check')}Owned</span>${p ? `<i class="mz-prog"><i style="width:${(p / 4) * 100}%"></i></i>` : ''}` : `<span class="mz-price">${icon('coin')}${is.price} CR</span>`}</div>` }));
      c.onclick = () => { Sound.tap(); detail(is); };
      return c;
    };

    async function buy(is) {
      const have = Wallet.balance('CR');
      const T = Magazines.title(is.mag);
      const r = await dialog({ title: `Buy ${T.name} #${is.no}?`, icon: 'bookmark', body: h('div.col', { style: { gap: '12px' } }, h('div.dim', `${is.headline} — ${is.month}. Yours to keep and re-read.`), h('div.st-bill', { html: `<div><span>Price</span><b class="num">${is.price} CR</b></div><div><span>Your Credits</span><b class="num">${fmtAmt('CR', have)}</b></div>` })), buttons: have >= is.price ? [{ id: 'c', label: 'Cancel' }, { id: 'b', label: `Buy · ${is.price} CR`, primary: true }] : [{ id: 'c', label: 'Cancel' }, { id: 'x', label: 'Get Credits', primary: true }] });
      if (r === 'x') OS.launch('exchange', { to: 'CR', want: Math.ceil(is.price - have), back: 'magazines' });
      if (r !== 'b') return false;
      if (!Magazines.buy(is.id)) { toast('Not enough Credits'); return false; }
      Sound.success(); toast(`${T.name} #${is.no} added to your library`);
      return true;
    }
    async function buyPass() {
      const have = Wallet.balance('CR');
      const r = await dialog({ title: 'Get the Pit Pass?', icon: 'star', body: h('div.col', { style: { gap: '12px' } }, h('div.dim', `Every issue of every title — ${ISSUES.length} issues today, plus all future ones.`), h('div.st-bill', { html: `<div><span>One-time price</span><b class="num">${PASS.price} CR</b></div><div><span>Single issues would cost</span><b class="num">${ISSUES.reduce((a, i) => a + i.price, 0)} CR</b></div><div><span>Your Credits</span><b class="num">${fmtAmt('CR', have)}</b></div>` })), buttons: have >= PASS.price ? [{ id: 'c', label: 'Cancel' }, { id: 'b', label: `Buy · ${PASS.price} CR`, primary: true }] : [{ id: 'c', label: 'Cancel' }, { id: 'x', label: 'Get Credits', primary: true }] });
      if (r === 'x') OS.launch('exchange', { to: 'CR', want: Math.ceil(PASS.price - have), back: 'magazines' });
      if (r === 'b' && Magazines.buyPass()) { Sound.success(); toast('Pit Pass active — enjoy every issue'); }
    }

    function stand() {
      const feat = ISSUES.filter((i) => i.hot);
      let fi = 0;
      const hero = h('div.mz-hero');
      const paintHero = () => {
        const is = feat[fi], T = Magazines.title(is.mag), owned = Magazines.owns(is.id);
        hero.style.setProperty('--hc', is.paint);
        hero.innerHTML = `<div class="mz-herobg"></div><div class="mz-herocov">${coverSVG(is)}</div><div class="mz-heroinfo"><div class="mz-k" style="color:${T.accent}">Featured · ${esc(T.tag)}</div><h1>${esc(is.feature.title)}</h1><p>${esc(is.feature.dek)}</p>
          <ul>${is.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul><div class="row mz-heroact"></div></div><div class="mz-dots">${feat.map((_, k) => `<i class="${k === fi ? 'on' : ''}" data-k="${k}"></i>`).join('')}</div>`;
        const act = $(hero, '.mz-heroact');
        const read = h('button.btn.primary.lg', { html: `${icon('play')}${owned ? (Magazines.progress(is.id) ? 'Continue reading' : 'Read now') : 'Free preview'}` }); read.onclick = () => reader(is);
        act.append(read);
        if (!owned) { const b = h('button.btn.lg', { html: `${icon('coin')}Buy · ${is.price} CR` }); b.onclick = async () => { if (await buy(is)) paintHero(); }; act.append(b); }
        $$(hero, '.mz-dots i').forEach((d) => (d.onclick = (e) => { e.stopPropagation(); fi = +d.dataset.k; paintHero(); }));
        $(hero, '.mz-herocov').onclick = () => detail(is);
      };
      paintHero();
      const rot = setInterval(() => { if (!hero.isConnected) return clearInterval(rot); if (ctx.depth) return; fi = (fi + 1) % feat.length; hero.classList.add('swap'); setTimeout(() => { paintHero(); hero.classList.remove('swap'); }, 250); }, 9000);
      ctx.own(() => clearInterval(rot));
      const pass = h('div.mz-pass', { html: Magazines.hasPass ? `<div class="mz-passic">${icon('star')}</div><div class="grow"><b>Pit Pass active</b><small>Every issue is unlocked. New issues appear here first.</small></div>` : `<div class="mz-passic">${icon('star')}</div><div class="grow"><b>Pit Pass — every issue, ${PASS.price} CR once</b><small>${ISSUES.length} issues worth ${ISSUES.reduce((a, i) => a + i.price, 0)} CR · all future issues included</small></div>` });
      if (!Magazines.hasPass) { const b = h('button.btn.primary', { html: 'Get Pit Pass' }); b.onclick = buyPass; pass.append(b); }
      const wrapEl = h('div.mz-stand');
      wrapEl.append(hero, pass);
      wrapEl.append(h('div.mz-sec', { html: '<b>Latest issues</b><small>From 6 CR — read the first pages free</small>' }));
      const grid = h('div.mz-grid'); ISSUES.forEach((is) => grid.append(coverEl(is))); wrapEl.append(grid);
      wrapEl.append(h('div.mz-sec', { html: '<b>Titles</b>' }));
      const tg = h('div.mz-titles');
      TITLES.forEach((T) => { const n = ISSUES.filter((i) => i.mag === T.id).length; tg.append(h('div.mz-tcard', { style: { '--a': T.accent }, html: `<b style="${MH[T.font]}">${esc(T.name)}</b><small>${esc(T.tag)}</small><span>${n} issue${n > 1 ? 's' : ''}</span>` })); });
      wrapEl.append(tg);
      return wrapEl;
    }
    function library() {
      const lib = Magazines.library;
      const w = h('div.mz-stand');
      if (!lib.length) {
        w.append(h('div.mz-empty', { html: `${icon('bookmark')}<b>Your library is empty</b><small>Buy an issue for a few Credits — or read free previews on the Newsstand.</small>` }));
        const b = h('button.btn.primary.lg', { html: 'Browse the Newsstand' }); b.onclick = () => { tab = 'stand'; render(); };
        w.lastChild.append(b);
        return w;
      }
      w.append(h('div.mz-sec', { html: `<b>My library</b><small>${lib.length} issue${lib.length > 1 ? 's' : ''}</small>` }));
      const grid = h('div.mz-grid'); lib.forEach((is) => grid.append(coverEl(is))); w.append(grid);
      return w;
    }
    function render() {
      $$(tabs, 'button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
      body.innerHTML = ''; body.append(tab === 'stand' ? stand() : library());
    }

    /* ----------------------------- detail ----------------------------- */
    function detail(is) {
      const T = Magazines.title(is.mag);
      const page = h('div.mz-detail', { style: { '--hc': is.paint } });
      const draw = () => {
        const owned = Magazines.owns(is.id);
        page.innerHTML = `<div class="mz-herobg"></div><div class="mz-dcov">${coverSVG(is)}</div><div class="mz-dinfo"><div class="mz-k" style="color:${T.accent}">${esc(T.name)} · No. ${is.no} · ${esc(is.month)}</div><h1>${esc(is.headline)}</h1><p class="dim">${esc(is.feature.dek)}</p>
          <div class="mz-k">Inside</div><ol class="mz-toc"><li><b>04</b><div><span>${esc(is.feature.kicker)}</span>${esc(is.feature.title)}</div></li><li><b>06</b><div><span>Data</span>${esc(is.specs.title)}</div></li><li><b>07</b><div><span>${esc(is.short.kicker)}</span>${esc(is.short.title)}</div></li></ol>
          <div class="row mz-dact"></div><div class="mz-dmeta"><span>${icon('bookmark')}8 pages</span><span>${icon('user')}${esc(T.tag)}</span><span>${icon('coin')}${owned ? 'Owned' : is.price + ' CR'}</span></div></div>`;
        const act = $(page, '.mz-dact');
        const read = h('button.btn.primary.lg', { html: `${icon('play')}${owned ? (Magazines.progress(is.id) ? 'Continue reading' : 'Read') : 'Read free preview'}` }); read.onclick = () => reader(is);
        act.append(read);
        if (!owned) { const b = h('button.btn.lg', { html: `${icon('coin')}Buy · ${is.price} CR` }); b.onclick = async () => { if (await buy(is)) draw(); }; act.append(b); }
      };
      draw();
      ctx.push(`${T.name} #${is.no}`, page, { cls: 'mz-sub' });
    }

    /* ----------------------------- reader ----------------------------- */
    function reader(is) {
      const T = Magazines.title(is.mag);
      const P = pages(is);
      const owned = () => Magazines.owns(is.id);
      const pageHTML = (i) => {
        if (i < 0 || i >= P.length) return null;
        if (!owned() && i >= PREVIEW) return i === PREVIEW ? { cls: 'pay', html: `<div class="mz-paycov">${coverSVG(is)}</div><div class="mz-k" style="color:${T.accent}">End of preview</div><h3>Keep reading for ${is.price} CR</h3><p>The full feature, the data pages and everything else in No. ${is.no}. Yours to keep.</p><button class="mz-paybtn">${icon('coin')}Buy · ${is.price} CR</button><button class="mz-passbtn">or get the Pit Pass — every issue</button>` } : { cls: 'locked', html: `<div class="mz-lock">${icon('lock')}</div>` };
        return P[i];
      };
      // spreads: [-, 0] [1, 2] [3, 4] [5, 6] [7, -]
      const nSpreads = Math.ceil((P.length + 1) / 2);
      const L = (k) => (k === 0 ? -1 : 2 * k - 1), R = (k) => 2 * k;
      let k = clamp(Magazines.progress(is.id), 0, nSpreads - 1);
      if (!owned() && k > 2) k = 0;
      let busy = false;
      const page = h('div.mz-reader');
      const book = h('div.mz-book');
      const prevB = h('button.mz-nav.l', { html: icon('left') }), nextB = h('button.mz-nav.r', { html: icon('right') });
      const info = h('div.mz-rinfo');
      const thumbs = h('div.mz-thumbs');
      page.append(book, prevB, nextB, info, thumbs);
      const mk = (i, side) => {
        const p = pageHTML(i);
        const e = h('div.mz-page.' + side + (p ? '.' + p.cls : '.blank'), { html: p ? p.html : '' });
        if (p?.style) e.style.cssText = p.style;
        return e;
      };
      const size = () => {
        const W = page.clientWidth - 220, H = page.clientHeight - 150;
        const ph = Math.max(200, Math.min(H, (W / 2) / 0.75)), pw = ph * 0.75;
        book.style.setProperty('--pw', pw + 'px'); book.style.setProperty('--ph', ph + 'px'); book.style.fontSize = (ph / 44) + 'px';
      };
      const draw = () => {
        book.innerHTML = '';
        const l = h('div.mz-half.l'), r = h('div.mz-half.r');
        l.append(mk(L(k), 'l')); r.append(mk(R(k), 'r'));
        book.append(l, r, h('div.mz-spine'));
        book.classList.toggle('closed', k === 0); book.classList.toggle('end', k === nSpreads - 1);
        prevB.disabled = k === 0; nextB.disabled = k === nSpreads - 1 || (!owned() && R(k) >= PREVIEW);
        const shown = [L(k), R(k)].filter((i) => i >= 0 && i < P.length).map((i) => i + 1);
        info.innerHTML = `<b>${esc(T.name)} <span>#${is.no}</span></b><small>${shown.length > 1 ? `Pages ${shown[0]}–${shown[1]}` : `Page ${shown[0]}`} of ${P.length}${owned() ? '' : ' · preview'}</small>`;
        thumbs.innerHTML = Array.from({ length: nSpreads }, (_, s) => `<i class="${s === k ? 'on' : ''}${!owned() && R(s - 1) >= PREVIEW ? ' lock' : ''}" data-s="${s}"></i>`).join('');
        if (owned()) Magazines.setProgress(is.id, k);
        bindPage();
      };
      function bindPage() {
        $$(book, '.mz-adbtn').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); const it = b.dataset.intent ? JSON.parse(b.dataset.intent) : null; OS.launch(b.dataset.app, it); }));
        $$(book, '.mz-paybtn').forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); if (await buy(is)) draw(); }));
        $$(book, '.mz-passbtn').forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); await buyPass(); draw(); }));
      }
      /** Turn one leaf (dir +1 forward, −1 back) with a 3D flip. */
      function turn(dir) {
        if (busy) return;
        const nk = k + dir;
        if (nk < 0 || nk >= nSpreads) return;
        if (dir > 0 && !owned() && R(k) >= PREVIEW) { Sound.error(); return; }
        busy = true; Sound.tick();
        const leaf = h('div.mz-leaf.' + (dir > 0 ? 'fwd' : 'back'));
        const front = h('div.mz-face.front'), back = h('div.mz-face.back');
        if (dir > 0) {
          front.append(mk(R(k), 'r')); back.append(mk(L(nk), 'l'));
          $(book, '.mz-half.r').replaceChildren(mk(R(nk), 'r'));
        } else {
          front.append(mk(L(k), 'l')); back.append(mk(R(nk), 'r'));
          $(book, '.mz-half.l').replaceChildren(mk(L(nk), 'l'));
        }
        leaf.append(front, back, h('div.mz-shade'));
        book.append(leaf);
        void leaf.offsetWidth; leaf.classList.add('go'); // reflow → transition starts from 0°
        setTimeout(() => { k = nk; busy = false; draw(); }, 720);
      }
      prevB.onclick = () => turn(-1); nextB.onclick = () => turn(1);
      thumbs.onclick = (e) => { const t = e.target.closest('i'); if (!t || busy) return; const s = +t.dataset.s; if (!owned() && R(s - 1) >= PREVIEW) return Sound.error(); k = s; Sound.tick(); draw(); };
      // tap left/right half or swipe
      let sx = null;
      book.addEventListener('pointerdown', (e) => { sx = e.clientX; });
      book.addEventListener('pointerup', (e) => {
        if (sx == null || e.target.closest('button')) return;
        const dx = e.clientX - sx; sx = null;
        if (Math.abs(dx) > 50) turn(dx < 0 ? 1 : -1);
        else { const r = book.getBoundingClientRect(); turn(e.clientX > r.left + r.width / 2 ? 1 : -1); }
      });
      const onKey = (e) => { if (!page.isConnected) return; if (e.key === 'ArrowRight' || e.key === 'PageDown') turn(1); if (e.key === 'ArrowLeft' || e.key === 'PageUp') turn(-1); };
      window.addEventListener('keydown', onKey);
      const ro = new ResizeObserver(size); ro.observe(page);
      const off = Magazines.on('change', draw);
      ctx.push(`${T.name} #${is.no} · ${is.headline}`, page, { cls: 'mz-sub', onPop: () => { window.removeEventListener('keydown', onKey); ro.disconnect(); off(); } });
      size(); draw();
    }

    render();
    return {
      onIntent(i) { if (i?.issue) { const is = Magazines.issue(i.issue); if (is) (i.read ? reader : detail)(is); } if (i?.tab) { tab = i.tab; render(); } },
      onResume() { if (!ctx.depth) render(); },
    };
  },
});
