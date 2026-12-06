// Cockpit — browse the five instrument-cluster designs from the Frontier engine, preview them
// live (driven by the vehicle, a showroom sweep or idle), buy them with the Wallet and choose the
// one the car's cluster uses. Layout: design rail (left) · showroom stage with the cluster set in a
// dash cowl (centre) · one detail/action bar under the stage. Switching designs plays the engine's SurfaceMaterialTransition seam
// (brushed titanium → liquid obsidian across an ionised hex front); "Use" plays the design's own
// start-up screen and needle calibration sweep.
// C++ port: ClusterStoreActivity — gallery of ClusterCatalogue entries, ClusterRenderer slots.
import { OS } from '../core/os.js';
import { h, esc, Loop } from '../core/util.js';
import { icon } from '../core/icons.js';
import { Seg, toast, dialog } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Vehicle } from '../core/vehicle.js';
import { Wallet, fmtAmt } from '../services/wallet.js';
import { Clusters, CLUSTERS } from '../services/clusters.js';
import { ClusterGL, clusterReading } from '../gfx/clustergl.js';

const TRANSITION_S = 1.15;
const priceLabel = (c) => (c.price ? `${c.asset === 'CR' ? c.price.toLocaleString() : +c.price.toFixed(2)} ${c.asset}` : 'Included');

OS.register({
  id: 'clusters', name: 'Cockpit', category: 'Vehicle', version: '1.0.0', size: 31, rating: 4.9, dev: 'Frontier Motorsport', preinstalled: true,
  icon: { bg: ['#3a1410', '#0e0605'] },
  desc: 'Preview, buy and choose the instrument cluster your car uses — five GPU-rendered designs from the Frontier engine with live telemetry, start-up animations and the titanium-to-obsidian transition material.',
  create(ctx) {
    const root = ctx.root; root.classList.add('cl');
    let view = Clusters.theme;       // design being previewed
    let mode = 'sweep';              // live | sweep | idle
    let elapsed = 0, trans = null, rm = null, thumbI = 0, ready = false;

    /* ---------------- header ---------------- */
    const bal = h('button.cl-bal');
    const updBal = () => { const c = CLUSTERS[view]; const a = c.price ? c.asset : 'CR'; bal.innerHTML = `${icon('coin')}<b class="num">${fmtAmt(a, Wallet.balance(a))}</b>`; };
    bal.onclick = () => OS.launch('exchange', { tab: 'coin' });
    const modeSeg = Seg([{ id: 'live', label: 'Live', icon: 'car' }, { id: 'sweep', label: 'Sweep', icon: 'gauge' }, { id: 'idle', label: 'Idle', icon: 'pause' }], mode, (v) => { mode = v; Sound.tick(); }, 'cl-mode');
    const head = h('div.cl-head',
      h('div.cl-title', { html: `<b>Cockpit</b><small>Instrument cluster · ${esc(Vehicle.config.name)}</small>` }),
      h('div.grow'), bal);

    /* ---------------- hero binnacle ---------------- */
    const hero = h('canvas.cl-canvas', { width: 1280, height: 480 });
    const badge = h('div.cl-badge');
    const replay = h('button.cl-replay', { html: `${icon('refresh')}<span>Start-up</span>` });
    replay.onclick = () => { if (!slots) return; Sound.tick(); slots.a.boot(); };
    const loading = h('div.cl-loading', { html: '<i></i><span>Compiling cluster shaders…</span>' });
    const binnacle = h('div.cl-binnacle', hero, h('div.cl-glass'), loading);

    /* ---------------- stage furniture + detail bar ---------------- */
    const kicker = h('div.cl-kicker');
    const info = h('div.cl-info');

    /* ---------------- gallery ---------------- */
    const cards = CLUSTERS.map((c, i) => {
      const cv = h('canvas', { width: 384, height: 144 });
      const card = h('button.cl-card', { dataset: { t: i }, style: { '--ca': c.accent } }, h('div.cl-thumb', cv), h('div.cl-cmeta', h('div.cl-crow', h('span.cl-code', c.code), h('span.cl-cstate')), h('b', c.shortName), h('small', c.vibe)));
      card.onclick = () => show(i);
      card._cv = cv;
      return card;
    });
    const ownedEl = h('div.cl-owned');
    const rail = h('div.cl-rail', h('div.cl-rail-h', h('span.cap', 'Designs'), h('span.cap.cl-count', `0${CLUSTERS.length}`)), h('div.cl-gallery', ...cards), ownedEl);
    const stage = h('div.cl-stage',
      h('div.cl-stagebar', kicker, h('div.grow'), h('span.cap.cl-modecap', 'Preview'), modeSeg),
      h('div.cl-show', h('div.cl-cowl'), binnacle, h('div.cl-floor')),
      h('div.cl-hud', badge, h('div.grow'), replay));

    root.append(head, h('div.cl-body', rail, h('div.cl-right', stage, info)));

    /* ---------------- rendering ---------------- */
    let slots = null;
    const boot = () => {
      if (!ClusterGL.init()) { loading.innerHTML = `<span>Cluster renderer unavailable — ${esc(ClusterGL.failed || 'WebGL2 required')}</span>`; return; }
      slots = { a: ClusterGL.slot(view), b: ClusterGL.slot(view), thumbs: CLUSTERS.map((c, i) => ClusterGL.slot(i)) };
      ready = true; loading.remove();
      // let springs settle on the thumbnails so the first frame isn't empty
      slots.thumbs.forEach((s, i) => { for (let k = 0; k < 4; k++) s.draw(clusterReading('sweep', 2.4 + k / 30, 1 / 30, Vehicle, i)); });
      start();
    };
    ctx.own(() => { if (slots) { ClusterGL.release(slots.a); ClusterGL.release(slots.b); slots.thumbs.forEach((s) => ClusterGL.release(s)); } });

    const frame = (dt) => {
      if (!ready) return;
      elapsed += dt;
      const t = elapsed;
      // hero (plus the incoming design while a transition is running)
      slots.a.draw(clusterReading(mode, t, dt, Vehicle, slots.a.theme));
      if (trans) {
        trans.p += dt / TRANSITION_S;
        slots.b.draw(clusterReading(mode, t, dt, Vehicle, slots.b.theme));
        if (trans.p >= 1) { const x = slots.a; slots.a = slots.b; slots.b = x; trans = null; }
      }
      // one thumbnail per frame, round-robin (all share the one GL canvas)
      const ti = thumbI++ % CLUSTERS.length, ts = slots.thumbs[ti];
      ts.draw(clusterReading(mode === 'idle' ? 'idle' : 'sweep', t + ti * 0.7, dt * CLUSTERS.length, Vehicle, ti));
      ClusterGL.present(ts); ClusterGL.blit(cards[ti]._cv, true);
      // hero last
      if (trans) ClusterGL.present(slots.a, slots.b, Math.min(1, trans.p), CLUSTERS[slots.b.theme].seam);
      else ClusterGL.present(slots.a);
      ClusterGL.blit(hero);
    };
    const start = () => { if (!rm && ready) rm = Loop.add(frame); };
    const stop = () => { Loop.remove(rm); rm = null; };

    /** Preview design i, sweeping the transition material across from the current one. */
    function show(i, opts = {}) {
      if (i === view && !opts.force) return;
      Sound.tick();
      view = i; render();
      if (!ready) return;
      if (trans) { const x = slots.a; slots.a = slots.b; slots.b = x; trans = null; }
      slots.b.setTheme(i, !!opts.boot);
      if (!opts.boot) for (let k = 0; k < 3; k++) slots.b.draw(clusterReading(mode, elapsed, 1 / 30, Vehicle, i)); // settle springs
      trans = { p: 0 };
    }

    /* ---------------- UI state ---------------- */
    function render() {
      const c = CLUSTERS[view], owned = Clusters.owns(view), inUse = Clusters.theme === view;
      root.style.setProperty('--ca', c.accent);
      badge.className = 'cl-badge' + (inUse ? ' use' : '');
      badge.innerHTML = inUse ? `${icon('check')}<span>In use</span>` : `${icon('eye')}<span>Preview</span>`;
      const cta = inUse
        ? h('button.btn.cl-cta.done', { html: `${icon('check')}<span>Your cluster</span>`, disabled: true })
        : owned ? h('button.btn.primary.cl-cta', { html: `${icon('gauge')}<span>Use this cluster</span>` })
          : h('button.btn.primary.cl-cta', { html: `${icon('coin')}<span>Buy · ${esc(priceLabel(c))}</span>` });
      cta.onclick = () => (owned ? use(view) : buy(view));
      const afford = c.price === 0 || Wallet.balance(c.asset) >= c.price;
      kicker.innerHTML = `<span class="cl-num">${esc(c.code)}</span><span class="cl-of">/ 0${CLUSTERS.length}</span><span class="cl-vibe">${esc(c.vibe)}</span>`;
      info.innerHTML = '';
      info.append(
        h('div.cl-about',
          h('div.cl-name', c.title),
          h('div.cl-sub', c.subtitle),
          h('p.cl-desc', c.description),
          h('div.cl-tags', ...c.tags.map((t) => h('span', t)))),
        h('div.cl-specs',
          spec('Tach', c.rpm), spec('Start-up', 'Bespoke'),
          spec('Price', owned ? (c.price ? 'Owned' : 'Included') : priceLabel(c), owned ? 'ok' : '')),
        h('div.cl-actions', cta,
          ...(!owned && !afford ? [h('div.cl-warn', { html: `${icon('info')}<span>Not enough ${esc(c.asset)} — top up in Wallet</span>` })] : []),
          h('button.btn.cl-try', { html: `${icon('clock')}<span>Use as screensaver</span>`, onclick: () => trySaver(view) })),
      );
      cards.forEach((card, i) => {
        card.classList.toggle('on', i === view);
        const st = card.querySelector('.cl-cstate');
        st.className = 'cl-cstate' + (Clusters.theme === i ? ' use' : Clusters.owns(i) ? ' own' : '');
        st.innerHTML = Clusters.theme === i ? `${icon('check')}In use` : Clusters.owns(i) ? 'Owned' : esc(priceLabel(CLUSTERS[i]));
      });
      const n = CLUSTERS.filter((_, i) => Clusters.owns(i)).length;
      ownedEl.innerHTML = `<div class="cl-own-t"><span>Collection</span><b class="num">${n}<small>/${CLUSTERS.length} owned</small></b></div><div class="cl-own-bar"><i style="width:${(n / CLUSTERS.length) * 100}%"></i></div>`;
      updBal();
    }
    const spec = (k, v, cls = '') => h('div', h('span.cap', k), h('b' + (cls ? '.' + cls : ''), v));

    async function buy(i) {
      const c = CLUSTERS[i];
      const r = await dialog({ title: `Buy ${c.title}?`, icon: 'gauge', body: h('div.col', h('div.dim', c.subtitle), h('div', { html: `Price <b class="num">${esc(priceLabel(c))}</b> · balance <span class="num">${esc(fmtAmt(c.asset, Wallet.balance(c.asset)))}</span>` })), buttons: [{ id: 'no', label: 'Cancel' }, { id: 'buy', label: 'Buy', primary: true }] });
      if (r !== 'buy') return;
      if (!Clusters.buy(i)) { Sound.error(); toast(`Not enough ${c.asset} — open Wallet to top up`); return; }
      Sound.success(); toast(`${c.shortName} unlocked`);
      const u = await dialog({ title: 'Use it now?', icon: 'check', body: h('div.dim', `Switch your instrument cluster to ${c.title}.`), buttons: [{ id: 'later', label: 'Later' }, { id: 'use', label: 'Use now', primary: true }] });
      if (u === 'use') use(i); else render();
    }
    function use(i) {
      if (!Clusters.select(i)) return;
      Sound.success(); toast(`Cluster set to ${CLUSTERS[i].shortName}`);
      show(i, { force: true, boot: true });
    }
    function trySaver(i) {
      Sound.tick();
      OS.debug?.Screensaver?.start?.('cluster', { theme: i });
    }

    ctx.own(Clusters.on('change', render));
    ctx.own(Clusters.on('owned', render));
    ctx.own(Wallet.on('change', updBal));
    render();
    // defer the (heavy) typeface bake/shader compile until the window has animated in
    setTimeout(boot, 60);

    return { onResume: start, onPause: stop, onDestroy: stop, onIntent: (it) => { if (it && Number.isInteger(it.theme)) show(it.theme); } };
  },
});
