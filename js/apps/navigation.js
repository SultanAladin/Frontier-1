// Navigation — procedural city map, POI search, A* routing, turn-by-turn guidance with simulated driving.
import { OS } from '../core/os.js';
import { Settings, Store } from '../core/store.js';
import { h, el, esc, $, $$, seeded, fitCanvas, Loop, onDrag, clamp, lerp, localPoint } from '../core/util.js';
import { icon } from '../core/icons.js';
import { toast, Chips } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Vehicle } from '../core/vehicle.js';
import { speedStr } from '../system/shell.js';

/* ============================ city model ============================ */
const NX = 28, NY = 19, SP = 165;
const EW = ['Harbor St', 'Kestrel St', 'Ash Ave', 'Copper St', 'Main St', 'Lantern St', 'Ridge Blvd', 'Mill St', 'Orchid St', 'Quarry Rd', 'Beacon St', 'Union Blvd', 'Falcon St', 'Juniper St', 'Delta Rd', 'Granite St', 'Willow St', 'Summit Blvd', 'Foundry St'];
const NS = ['1st Ave', '2nd Ave', 'Pioneer Ave', '4th Ave', '5th Ave', 'Frontier Blvd', '7th Ave', '8th Ave', 'Circuit Ave', '10th Ave', 'Paddock Way', 'Turbo Ave', '13th Ave', '14th Ave', 'Apex Blvd', '16th Ave', '17th Ave', 'Garage Row', '19th Ave', 'Ignition Blvd', '21st Ave', '22nd Ave', 'Torque Ave', '24th Ave', 'Station Ave', 'Grid Blvd', '27th Ave', 'Pit Lane'];
const CATS = {
  fuel: { label: 'Fuel', icon: 'fuel', color: '#ffb020', names: ['Shell Velocity', 'Apex Fuel', 'Octane 98', 'Paddock Petrol', 'Redline Fuels'] },
  charge: { label: 'Charging', icon: 'bolt', color: '#3dffa8', names: ['Volt Hub', 'Ion Supercharge', 'GridCharge 350', 'Spark Point', 'Ampere Station'] },
  food: { label: 'Food', icon: 'food', color: '#ff6a8a', names: ['Pit Stop Diner', 'Chequered Café', 'Lap 9 Burgers', 'Torque Tacos', 'Slipstream Sushi', 'Grid Grill'] },
  parking: { label: 'Parking', icon: 'parking', color: '#2f9bff', names: ['Central Garage', 'Harbor Parking', 'Union Lot', 'Summit Car Park'] },
  arena: { label: 'Arenas', icon: 'arena', color: '#ff6a1a', names: ['Canyon Circuit Arena', 'Neon Harbor Speedway', 'Dust Basin Raceway', 'Apex Ring', 'Frostline Track'] },
  service: { label: 'Service', icon: 'settings', color: '#a78bfa', names: ['Frontier Service Centre', 'Tune Lab', 'Tyre Masters', 'Paint Shop Pro'] },
};

function buildCity() {
  const r = seeded(2026);
  const nodes = [];
  const riverY = (x) => 1550 + Math.sin(x / 700) * 260 + Math.sin(x / 260) * 60;
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) nodes.push({ id: j * NX + i, i, j, x: i * SP + (r() - 0.5) * 50, y: j * SP + (r() - 0.5) * 50, adj: [] });
  const art = (k, n) => k % 5 === 0;
  const edges = [];
  const add = (a, b, name, speed, major) => { const len = Math.hypot(a.x - b.x, a.y - b.y); const e = { a: a.id, b: b.id, name, speed, major, len, traffic: r() }; edges.push(e); a.adj.push({ to: b.id, e }); b.adj.push({ to: a.id, e }); };
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const n = nodes[j * NX + i];
    if (i < NX - 1) { const m = nodes[j * NX + i + 1]; const major = art(j); const cross = Math.sign(n.y - riverY(n.x)) !== Math.sign(m.y - riverY(m.x)); if (!cross && (major || r() > 0.1)) add(n, m, EW[j], major ? 60 : 40, major); }
    if (j < NY - 1) { const m = nodes[(j + 1) * NX + i]; const major = art(i); const cross = Math.sign(n.y - riverY(n.x)) !== Math.sign(m.y - riverY(m.x)); if ((!cross || major) && (major || r() > 0.1)) add(n, m, NS[i], major ? 70 : 40, major); }
  }
  // blocks (cells): buildings or parks
  const blocks = [];
  for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const q = [nodes[j * NX + i], nodes[j * NX + i + 1], nodes[(j + 1) * NX + i + 1], nodes[(j + 1) * NX + i]];
    const cy = (q[0].y + q[2].y) / 2, cx = (q[0].x + q[2].x) / 2;
    if (Math.abs(cy - riverY(cx)) < 120) continue;
    const park = r() < 0.07;
    const bl = { q, park, bx0: Math.min(...q.map((p) => p.x)), bx1: Math.max(...q.map((p) => p.x)), by0: Math.min(...q.map((p) => p.y)), by1: Math.max(...q.map((p) => p.y)), b: [] };
    if (!park) {
      const nx = 2 + Math.floor(r() * 2), ny = 2 + Math.floor(r() * 2);
      for (let a = 0; a < nx; a++) for (let b2 = 0; b2 < ny; b2++) {
        if (r() < 0.12) continue;
        const u0 = 0.12 + (a / nx) * 0.76 + 0.02, u1 = 0.12 + ((a + 1) / nx) * 0.76 - 0.02, v0 = 0.12 + (b2 / ny) * 0.76 + 0.02, v1 = 0.12 + ((b2 + 1) / ny) * 0.76 - 0.02;
        const P = (u, v) => [lerp(lerp(q[0].x, q[1].x, u), lerp(q[3].x, q[2].x, u), v), lerp(lerp(q[0].y, q[1].y, u), lerp(q[3].y, q[2].y, u), v)];
        bl.b.push({ pts: [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)], shade: 0.16 + r() * 0.14 });
      }
    }
    blocks.push(bl);
  }
  // POIs
  const pois = [];
  for (const [cat, c] of Object.entries(CATS)) c.names.forEach((name, k) => {
    const bl = blocks[Math.floor(r() * blocks.length)];
    const x = (bl.bx0 + bl.bx1) / 2 + (r() - 0.5) * 40, y = (bl.by0 + bl.by1) / 2 + (r() - 0.5) * 40;
    pois.push({ id: cat + k, cat, name, x, y });
  });
  pois.push({ id: 'home', cat: 'home', name: 'Home', x: nodes[3 * NX + 4].x + 60, y: nodes[3 * NX + 4].y + 70, saved: true });
  pois.push({ id: 'work', cat: 'work', name: 'Team Garage', x: nodes[15 * NX + 22].x + 70, y: nodes[15 * NX + 22].y + 60, saved: true });
  const river = []; for (let x = -400; x <= NX * SP + 400; x += 40) river.push([x, riverY(x)]);
  return { nodes, edges, blocks, pois, river, W: (NX - 1) * SP, H: (NY - 1) * SP };
}

function nearestNode(city, x, y) { let best = null, bd = Infinity; for (const n of city.nodes) { if (!n.adj.length) continue; const d = (n.x - x) ** 2 + (n.y - y) ** 2; if (d < bd) { bd = d; best = n; } } return best; }
function astar(city, s, t) {
  const N = city.nodes, g = new Map([[s.id, 0]]), prev = new Map(), open = new Set([s.id]), f = new Map([[s.id, 0]]);
  const hfn = (n) => Math.hypot(n.x - t.x, n.y - t.y) / (70 / 3.6);
  while (open.size) {
    let cur = null, bf = Infinity; for (const id of open) { const v = f.get(id); if (v < bf) { bf = v; cur = id; } }
    if (cur === t.id) break;
    open.delete(cur);
    for (const { to, e } of N[cur].adj) {
      const cost = g.get(cur) + e.len / (e.speed / 3.6) * (1 + (Settings && trafficOn ? e.traffic * 0.6 : 0)) + 4;
      if (cost < (g.get(to) ?? Infinity)) { g.set(to, cost); prev.set(to, { from: cur, e }); f.set(to, cost + hfn(N[to])); open.add(to); }
    }
  }
  if (!prev.has(t.id) && s.id !== t.id) return null;
  const path = [t.id], es = []; let c = t.id;
  while (c !== s.id) { const p = prev.get(c); es.unshift(p.e); c = p.from; path.unshift(c); }
  return { path, edges: es, time: g.get(t.id) || 0 };
}
let trafficOn = true;

function buildRoute(city, from, poi) {
  const s = nearestNode(city, from.x, from.y), t = nearestNode(city, poi.x, poi.y);
  const res = astar(city, s, t); if (!res) return null;
  const pts = [[from.x, from.y], ...res.path.map((id) => [city.nodes[id].x, city.nodes[id].y]), [poi.x, poi.y]];
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  // maneuvers at nodes
  const man = [];
  for (let k = 1; k < res.path.length - 0; k++) {
    const a = pts[k - 1], b = pts[k], c = pts[k + 1]; if (!c) break;
    const a1 = Math.atan2(b[1] - a[1], b[0] - a[0]), a2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const inName = res.edges[k - 2]?.name, outName = res.edges[k - 1]?.name || poi.name;
    if (Math.abs(d) > 0.5 || (inName && outName !== inName)) man.push({ at: cum[k], type: Math.abs(d) > 2.6 ? 'uturn' : d > 0.5 ? 'right' : d < -0.5 ? 'left' : 'straight', street: outName });
  }
  man.push({ at: cum[cum.length - 1], type: 'arrive', street: poi.name });
  const edgeAt = []; // speed per segment
  for (let i = 0; i < pts.length - 1; i++) edgeAt.push(res.edges[i - 1]?.speed || 30);
  return { poi, pts, cum, total: cum[cum.length - 1], man, speeds: edgeAt, edges: res.edges };
}

/* =============================== app =============================== */
OS.register({
  id: 'navigation', name: 'Navigation', category: 'Travel', version: '5.2.0', size: 64, rating: 4.8, dev: 'Frontier Maps',
  icon: { bg: ['#2aa3ff', '#0a55d6'] },
  desc: 'Turn-by-turn navigation with live traffic, POI search, voice guidance and arena routing.',
  permissions: 'Location, Vehicle data',
  create(ctx) {
    const root = ctx.root; root.classList.add('nav');
    const city = buildCity();
    const start = city.nodes[9 * NX + 13];
    const st = Store.get('nav.pos');
    const car = { x: st?.x ?? start.x, y: st?.y ?? start.y, heading: st?.heading ?? -Math.PI / 2 };
    const cam = { x: car.x, y: car.y, zoom: 0.55, rot: 0, follow: true, headingUp: false, tilt: false };
    let route = null, nav = null; // nav = { s, sim, lastMan, voice }
    let preview = null;
    const recents = Store.get('nav.recent', []);

    const stage = h('div.nav-stage'); const cv = h('canvas.nav-map'); stage.append(cv);
    root.append(stage);

    // ------- overlay UI -------
    const panel = h('div.nav-panel.card');
    const search = h('input', { placeholder: 'Search destination, street or category' });
    search.addEventListener('keydown', (e) => e.stopPropagation());
    const sfield = h('div.field', { html: icon('search') }); sfield.append(search);
    const clr = h('button.icon-btn.ghost.sm.hidden', { html: icon('close') }); sfield.append(clr);
    const results = h('div.nav-results.scroll');
    panel.append(sfield, results);
    const maneuver = h('div.nav-man.hidden');
    const bottom = h('div.nav-bottom.card.hidden');
    const limit = h('div.nav-limit', { html: '<div class="sl"><span>50</span></div><div class="cur num"><b>0</b><small>km/h</small></div>' });
    const ctrls = h('div.nav-ctrls');
    const mkC = (ic, title, fn) => { const b = h('button.icon-btn', { html: icon(ic), title }); b.onclick = () => { Sound.tick(); fn(b); }; ctrls.append(b); return b; };
    const bCompass = mkC('compass', 'North up / heading up', (b) => { cam.headingUp = !cam.headingUp; b.classList.toggle('on', cam.headingUp); if (!cam.headingUp) cam.rotGoal = 0; });
    const b3d = mkC('threeD', '3D view', (b) => { cam.tilt = !cam.tilt; b.classList.toggle('on', cam.tilt); stage.classList.toggle('tilt', cam.tilt); });
    const bTraffic = mkC('traffic', 'Traffic', (b) => { trafficOn = !trafficOn; b.classList.toggle('on', trafficOn); });
    bTraffic.classList.add('on');
    mkC('zoomin', 'Zoom in', () => (cam.zoomGoal = clamp((cam.zoomGoal || cam.zoom) * 1.4, 0.12, 3)));
    mkC('zoomout', 'Zoom out', () => (cam.zoomGoal = clamp((cam.zoomGoal || cam.zoom) / 1.4, 0.12, 3)));
    const bCenter = mkC('crosshair', 'Re-centre', () => { cam.follow = true; });
    const voiceBtn = h('button.icon-btn', { html: icon('volume'), title: 'Voice guidance' });
    let voiceOn = Store.get('nav.voice', true);
    voiceBtn.classList.toggle('on', voiceOn);
    voiceBtn.onclick = () => { voiceOn = !voiceOn; Store.set('nav.voice', voiceOn); voiceBtn.classList.toggle('on', voiceOn); voiceBtn.innerHTML = icon(voiceOn ? 'volume' : 'mute'); };
    ctrls.prepend(voiceBtn);
    stage.append(panel, maneuver, bottom, limit, ctrls);

    // ------- search / results -------
    const catChips = Chips(Object.entries(CATS).map(([k, c]) => ({ id: k, label: c.label, icon: c.icon })), null, (k) => { search.value = CATS[k].label; renderResults(); });
    function renderResults() {
      const q = search.value.trim().toLowerCase();
      clr.classList.toggle('hidden', !q);
      results.innerHTML = '';
      if (preview) return renderPreview();
      if (!q) {
        results.append(catChips);
        const saved = city.pois.filter((p) => p.saved);
        results.append(h('div.cap', { style: { margin: '18px 0 8px' } }, 'Saved places'));
        saved.forEach((p) => results.append(resultRow(p)));
        if (recents.length) { results.append(h('div.cap', { style: { margin: '18px 0 8px' } }, 'Recent')); recents.map((id) => city.pois.find((p) => p.id === id)).filter(Boolean).slice(0, 4).forEach((p) => results.append(resultRow(p))); }
        return;
      }
      const catHit = Object.entries(CATS).find(([k, c]) => c.label.toLowerCase().startsWith(q) || k.startsWith(q));
      let list = city.pois.filter((p) => p.name.toLowerCase().includes(q) || (catHit && p.cat === catHit[0]));
      const streets = [...new Set(city.edges.map((e) => e.name))].filter((n) => n.toLowerCase().includes(q)).slice(0, 4);
      list.sort((a, b) => dist(a) - dist(b));
      list.slice(0, 12).forEach((p) => results.append(resultRow(p)));
      streets.forEach((s) => { const e = city.edges.find((x) => x.name === s); const a = city.nodes[e.a], b = city.nodes[e.b]; results.append(resultRow({ id: 'st-' + s, cat: 'street', name: s, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })); });
      if (!list.length && !streets.length) results.append(h('div.dim', { style: { padding: '20px' } }, 'No results'));
    }
    const dist = (p) => Math.hypot(p.x - car.x, p.y - car.y);
    const fmtDist = (m) => (Settings.get('system.units') === 'imperial' ? (m > 300 ? (m / 1609).toFixed(1) + ' mi' : Math.round(m * 3.28 / 10) * 10 + ' ft') : m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m / 10) * 10 + ' m');
    function resultRow(p) {
      const c = CATS[p.cat] || { icon: p.cat === 'home' ? 'home2' : p.cat === 'work' ? 'work' : 'pin', color: '#9aa3b2', label: p.cat === 'street' ? 'Street' : 'Saved' };
      const r = h('div.nav-res', { html: `<div class="nr-ic" style="color:${c.color};background:${c.color}22">${icon(c.icon)}</div><div class="grow"><b>${esc(p.name)}</b><div class="dim">${c.label} · ${fmtDist(dist(p))}</div></div>` });
      r.onclick = () => { Sound.tick(); choose(p); };
      return r;
    }
    function choose(p) {
      preview = { poi: p, route: buildRoute(city, car, p) };
      if (!preview.route) { toast('No route found'); preview = null; return; }
      if (!p.id.startsWith('st-')) { const i = recents.indexOf(p.id); if (i >= 0) recents.splice(i, 1); recents.unshift(p.id); Store.set('nav.recent', recents.slice(0, 8)); }
      cam.follow = false;
      const xs = preview.route.pts.map((q) => q[0]), ys = preview.route.pts.map((q) => q[1]);
      cam.goalX = (Math.min(...xs) + Math.max(...xs)) / 2 + 160 / cam.zoom; cam.goalY = (Math.min(...ys) + Math.max(...ys)) / 2;
      const span = Math.max(Math.max(...xs) - Math.min(...xs), (Math.max(...ys) - Math.min(...ys)) * 1.6, 400);
      cam.zoomGoal = clamp(1000 / span, 0.12, 1.2);
      cam.rotGoal = 0;
      renderResults();
    }
    function renderPreview() {
      const { poi, route: rt } = preview;
      const c = CATS[poi.cat] || { icon: 'pin', color: '#9aa3b2', label: 'Place' };
      const etaSec = rt.total / (38 / 3.6);
      const arrive = new Date(Date.now() + etaSec * 1000);
      results.innerHTML = '';
      const back = h('button.btn.sm.ghost', { html: icon('back') + 'Back' }); back.onclick = () => { preview = null; renderResults(); };
      results.append(back,
        h('div.nav-prev', { html: `<div class="nr-ic big" style="color:${c.color};background:${c.color}22">${icon(c.icon)}</div><div class="h2">${esc(poi.name)}</div><div class="dim">${c.label}</div>` }),
        h('div.nav-prev-stats', { html: `<div><b class="num">${Math.round(etaSec / 60)}</b><span>min</span></div><div><b class="num">${fmtDist(rt.total)}</b><span>distance</span></div><div><b class="num">${arrive.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: !Settings.get('system.clock24') })}</b><span>arrival</span></div>` }));
      const via = [...new Set(rt.edges.filter((e) => e.major).map((e) => e.name))].slice(0, 3).join(', ');
      results.append(h('div.dim', { style: { margin: '10px 0' } }, `Via ${via || 'local streets'} · ${trafficOn ? 'Traffic considered' : 'Traffic off'}`));
      const go = h('button.btn.primary.lg.block', { html: icon('navarrow') + 'Start navigation' }); go.onclick = () => startNav(rt);
      results.append(go);
      if (poi.cat === 'arena') results.append(h('div.tag.accent', { style: { marginTop: '12px' } }, 'Arena · lobby check-in available on arrival'));
    }
    search.addEventListener('input', () => { preview = null; renderResults(); });
    clr.onclick = () => { search.value = ''; preview = null; renderResults(); };

    // ------- guidance -------
    function speak(text) {
      if (!voiceOn) return;
      Sound.blip('alerts', 740, 0.12, 'sine', 0.15);
      try { const u = new SpeechSynthesisUtterance(text); u.rate = 1.05; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch {}
    }
    function startNav(rt) {
      route = rt; preview = null;
      nav = { s: 0, sim: Store.get('nav.sim', 4), announced: new Set(), idx: 0 };
      panel.classList.add('hidden'); maneuver.classList.remove('hidden'); bottom.classList.remove('hidden');
      cam.follow = true; cam.headingUp = true; bCompass.classList.add('on'); cam.zoomGoal = 1.1;
      Vehicle.driving = true;
      speak(`Starting route to ${rt.poi.name}. ${fmtDistSpeech(rt.total)} total.`);
      renderBottom();
    }
    const fmtDistSpeech = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} kilometres` : `${Math.round(m / 50) * 50} metres`);
    function endNav(arrived) {
      if (arrived) { OS.notify({ app: 'navigation', title: 'You have arrived', text: route.poi.name, silent: false }); speak(`You have arrived at ${route.poi.name}`); }
      route = null; nav = null; Vehicle.driving = false; Vehicle.targetSpeed = 0;
      panel.classList.remove('hidden'); maneuver.classList.add('hidden'); bottom.classList.add('hidden');
      search.value = ''; renderResults();
      Store.set('nav.pos', car);
    }
    function renderBottom() {
      if (!route) return;
      const remain = route.total - nav.s;
      const etaSec = remain / (38 / 3.6);
      const arrive = new Date(Date.now() + etaSec * 1000 / nav.sim);
      bottom.innerHTML = '';
      const info = h('div.nb-info', { html: `<div><b class="num">${arrive.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: !Settings.get('system.clock24') })}</b><span>arrival</span></div><div><b class="num">${Math.max(1, Math.round(etaSec / 60 / nav.sim))} min</b><span>remaining</span></div><div><b class="num">${fmtDist(remain)}</b><span>${esc(route.poi.name)}</span></div>` });
      const prog = h('div.progress', h('i', { style: { width: (nav.s / route.total) * 100 + '%' } }));
      const sim = h('div.seg'); [1, 4, 10].forEach((v) => { const b = h('button' + (nav.sim === v ? '.on' : ''), `${v}×`); b.onclick = () => { nav.sim = v; Store.set('nav.sim', v); renderBottom(); }; sim.append(b); });
      const end = h('button.btn.danger', { html: icon('close') + 'End' }); end.onclick = () => { speechSynthesis?.cancel(); endNav(false); };
      bottom.append(h('div.row', info, h('div.spacer'), h('span.cap', 'Sim speed'), sim, end), prog);
    }
    let lastBottom = 0;
    function updateGuidance(dt) {
      if (!route) return;
      // target speed from current segment & upcoming maneuver
      let seg = 0; while (seg < route.cum.length - 2 && route.cum[seg + 1] < nav.s) seg++;
      const next = route.man.find((m) => m.at > nav.s + 1) || route.man[route.man.length - 1];
      const dNext = next.at - nav.s;
      let tgt = route.speeds[seg] || 40;
      if (next.type !== 'straight') tgt = Math.min(tgt, 18 + dNext * 0.35);
      Vehicle.targetSpeed = tgt;
      const v = Vehicle.s.speed / 3.6;
      nav.s = Math.min(route.total, nav.s + v * dt * nav.sim);
      // position on polyline
      while (seg < route.cum.length - 2 && route.cum[seg + 1] < nav.s) seg++;
      const a = route.pts[seg], b = route.pts[seg + 1], L = route.cum[seg + 1] - route.cum[seg] || 1, t = (nav.s - route.cum[seg]) / L;
      car.x = lerp(a[0], b[0], t); car.y = lerp(a[1], b[1], t);
      const hd = Math.atan2(b[1] - a[1], b[0] - a[0]);
      let dh = hd - car.heading; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
      car.heading += dh * Math.min(1, dt * 5);
      Vehicle.s.steer = clamp(dh * 2, -1, 1); Vehicle.s.heading = ((car.heading * 180 / Math.PI) + 90 + 360) % 360;
      // announcements
      const key = route.man.indexOf(next);
      const say = (k, txt) => { if (!nav.announced.has(k)) { nav.announced.add(k); speak(txt); } };
      const verb = { left: 'turn left', right: 'turn right', straight: 'continue straight', uturn: 'make a U-turn', arrive: 'arrive at' }[next.type];
      if (dNext < 420 && dNext > 150) say(key + 'a', `In ${fmtDistSpeech(dNext)}, ${verb} ${next.type === 'arrive' ? '' : 'onto'} ${next.street}`);
      if (dNext < 60) say(key + 'b', next.type === 'arrive' ? '' : `${verb[0].toUpperCase() + verb.slice(1)} onto ${next.street}`);
      // maneuver card
      const icn = { left: 'turnL', right: 'turnR', straight: 'straight', uturn: 'uturn', arrive: 'finish' }[next.type];
      maneuver.innerHTML = `<div class="nm-ic">${icon(icn)}</div><div><div class="nm-dist num">${fmtDist(dNext)}</div><div class="nm-street">${esc(next.street)}</div></div>`;
      const after = route.man[key + 1];
      if (after && after.at - next.at < 300) maneuver.innerHTML += `<div class="nm-then">Then ${icon({ left: 'turnL', right: 'turnR', straight: 'straight', uturn: 'uturn', arrive: 'finish' }[after.type])}</div>`;
      const sl = route.speeds[seg] || 40;
      $(limit, '.sl span').textContent = Settings.get('system.units') === 'imperial' ? Math.round(sl * 0.621 / 5) * 5 : sl;
      if (performance.now() - lastBottom > 1000) { lastBottom = performance.now(); renderBottom(); }
      if (nav.s >= route.total - 0.5) endNav(true);
    }

    // ------- interaction -------
    let p0;
    onDrag(cv, {
      start: () => { p0 = { x: cam.x, y: cam.y }; },
      move: (p, d) => { if (Math.abs(d.dx) + Math.abs(d.dy) < 6) return; cam.follow = false; const c = Math.cos(-cam.rot), s = Math.sin(-cam.rot); const dx = (d.dx * c - d.dy * s) / cam.zoom, dy = (d.dx * s + d.dy * c) / cam.zoom; cam.x = p0.x - dx; cam.y = p0.y - dy; cam.goalX = cam.goalY = undefined; },
    });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); cam.zoomGoal = clamp((cam.zoomGoal || cam.zoom) * (e.deltaY < 0 ? 1.15 : 0.87), 0.12, 3); }, { passive: false });
    cv.addEventListener('dblclick', (e) => { cam.zoomGoal = clamp((cam.zoomGoal || cam.zoom) * 1.6, 0.12, 3); });

    // ------- render -------
    const cats = Object.fromEntries(Object.entries(CATS).map(([k, v]) => [k, v]));
    function draw(dt) {
      if (!ctx.visible) return;
      updateGuidance(dt);
      Vehicle.s.speed > 0 || route ? 0 : 0;
      const { w: W, h: H, ratio } = fitCanvas(cv, 1.5);
      const g = cv.getContext('2d');
      const k = 1 - Math.pow(0.002, dt);
      if (cam.zoomGoal) cam.zoom += (cam.zoomGoal - cam.zoom) * k;
      if (cam.follow) { cam.x += (car.x - cam.x) * k * 1.4; cam.y += (car.y - cam.y) * k * 1.4; }
      else if (cam.goalX !== undefined) { cam.x += (cam.goalX - cam.x) * k; cam.y += (cam.goalY - cam.y) * k; }
      const rotGoal = cam.headingUp && cam.follow ? -Math.PI / 2 - car.heading : (cam.rotGoal ?? 0);
      let dr = rotGoal - cam.rot; while (dr > Math.PI) dr -= 2 * Math.PI; while (dr < -Math.PI) dr += 2 * Math.PI; cam.rot += dr * k;
      const light = document.getElementById('device').dataset.theme === 'light';
      const C = light ? { bg: '#e9ecf1', bld: '#cfd4dc', park: '#cde8d2', water: '#a9cdf0', road: '#ffffff', major: '#ffe6a8', edge: '#c3c8d0', label: '#3b4250' } : { bg: '#0a0b0d', bld: '#2a2d33', park: '#0f2a1d', water: '#0b2240', road: '#22252b', major: '#34383f', edge: '#000', label: '#9aa1ac' };
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
      const cx = W / 2 + (route ? 0 : 0), cy = route && cam.follow ? H * 0.66 : H / 2;
      g.save();
      g.translate(cx, cy); g.rotate(cam.rot); g.scale(cam.zoom, cam.zoom); g.translate(-cam.x, -cam.y);
      // visible bounds (world) — generous because of rotation
      const R = Math.hypot(W, H) / cam.zoom * 0.75, vx0 = cam.x - R, vx1 = cam.x + R, vy0 = cam.y - R, vy1 = cam.y + R;
      // water
      g.strokeStyle = C.water; g.lineWidth = 150; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); city.river.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
      // blocks
      for (const b of city.blocks) {
        if (b.bx1 < vx0 || b.bx0 > vx1 || b.by1 < vy0 || b.by0 > vy1) continue;
        if (b.park) { g.fillStyle = C.park; g.beginPath(); b.q.forEach((p, i) => { const ix = lerp(p.x, (b.bx0 + b.bx1) / 2, 0.14), iy = lerp(p.y, (b.by0 + b.by1) / 2, 0.14); i ? g.lineTo(ix, iy) : g.moveTo(ix, iy); }); g.fill(); continue; }
        if (cam.zoom < 0.16) { g.fillStyle = C.bld; g.beginPath(); b.q.forEach((p, i) => { const ix = lerp(p.x, (b.bx0 + b.bx1) / 2, 0.14), iy = lerp(p.y, (b.by0 + b.by1) / 2, 0.14); i ? g.lineTo(ix, iy) : g.moveTo(ix, iy); }); g.fill(); continue; }
        for (const q of b.b) { g.fillStyle = light ? `rgba(160,168,180,${0.4 + q.shade})` : `rgba(120,126,138,${q.shade})`; g.beginPath(); q.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill(); }
      }
      // roads
      const drawRoads = (major, width, color) => {
        g.strokeStyle = color; g.lineWidth = width; g.beginPath();
        for (const e of city.edges) { if (e.major !== major) continue; const a = city.nodes[e.a], b = city.nodes[e.b]; if (Math.max(a.x, b.x) < vx0 || Math.min(a.x, b.x) > vx1 || Math.max(a.y, b.y) < vy0 || Math.min(a.y, b.y) > vy1) continue; g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); }
        g.stroke();
      };
      drawRoads(false, 16, C.road); drawRoads(true, 26, C.major);
      if (trafficOn) {
        g.lineWidth = 6;
        for (const e of city.edges) { if (!e.major) continue; const a = city.nodes[e.a], b = city.nodes[e.b]; if (Math.max(a.x, b.x) < vx0 || Math.min(a.x, b.x) > vx1 || Math.max(a.y, b.y) < vy0 || Math.min(a.y, b.y) > vy1) continue; g.strokeStyle = e.traffic > 0.85 ? '#ff3b4e' : e.traffic > 0.65 ? '#ffb020' : 'rgba(57,224,138,.7)'; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
      }
      // route
      const rt = route || preview?.route;
      if (rt) {
        const acc = getComputedStyle(document.getElementById('device')).getPropertyValue('--accent').trim() || '#ff6a1a';
        g.strokeStyle = acc + '55'; g.lineWidth = 34; g.beginPath(); rt.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
        g.strokeStyle = acc; g.lineWidth = 14; g.stroke();
        if (route) { // travelled part greyed
          g.strokeStyle = 'rgba(140,140,150,.85)'; g.lineWidth = 14; g.beginPath(); let started = false;
          for (let i = 0; i < rt.pts.length; i++) { if (rt.cum[i] > nav.s) { g.lineTo(car.x, car.y); break; } started ? g.lineTo(rt.pts[i][0], rt.pts[i][1]) : g.moveTo(rt.pts[i][0], rt.pts[i][1]); started = true; }
          g.stroke();
        }
        const d = rt.poi; g.save(); g.translate(d.x, d.y); g.rotate(-cam.rot); g.scale(1 / cam.zoom, 1 / cam.zoom);
        g.fillStyle = acc; g.beginPath(); g.arc(0, -34, 18, 0, Math.PI * 2); g.fill(); g.beginPath(); g.moveTo(-12, -24); g.lineTo(0, 0); g.lineTo(12, -24); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(0, -34, 7, 0, Math.PI * 2); g.fill(); g.restore();
      }
      // POIs + labels (screen-aligned)
      for (const p of city.pois) {
        if (p.x < vx0 || p.x > vx1 || p.y < vy0 || p.y > vy1) continue;
        const c = cats[p.cat] || { color: '#fff' };
        g.save(); g.translate(p.x, p.y); g.rotate(-cam.rot); g.scale(1 / cam.zoom, 1 / cam.zoom);
        g.fillStyle = p.saved ? '#fff' : c.color; g.beginPath(); g.arc(0, 0, p.saved ? 11 : 9, 0, Math.PI * 2); g.fill();
        g.strokeStyle = C.bg; g.lineWidth = 3; g.stroke();
        if (cam.zoom > 0.42 || p.saved || p.cat === 'arena') { g.font = '600 15px Rajdhani, sans-serif'; g.fillStyle = light ? '#222' : '#e8eaee'; g.fillText(p.name, 14, 5); }
        g.restore();
      }
      if (cam.zoom > 0.6) {
        g.font = '600 13px Rajdhani, sans-serif'; g.fillStyle = C.label; g.textAlign = 'center';
        const seen = new Set();
        for (const e of city.edges) {
          if (seen.has(e.name + Math.floor(city.nodes[e.a].i / 4) + Math.floor(city.nodes[e.a].j / 4))) continue;
          const a = city.nodes[e.a], b = city.nodes[e.b], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; if (mx < vx0 || mx > vx1 || my < vy0 || my > vy1) continue;
          seen.add(e.name + Math.floor(a.i / 4) + Math.floor(a.j / 4));
          g.save(); g.translate(mx, my); let ang = Math.atan2(b.y - a.y, b.x - a.x) + cam.rot; if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI; g.rotate(ang - cam.rot); g.rotate(0); g.scale(1 / cam.zoom, 1 / cam.zoom); g.fillText(e.name, 0, 4); g.restore();
        }
        g.textAlign = 'left';
      }
      // car
      g.save(); g.translate(car.x, car.y); g.rotate(car.heading + Math.PI / 2); g.scale(1 / cam.zoom, 1 / cam.zoom);
      const acc = getComputedStyle(document.getElementById('device')).getPropertyValue('--accent').trim() || '#ff6a1a';
      g.fillStyle = acc + '33'; g.beginPath(); g.arc(0, 0, 38, 0, Math.PI * 2); g.fill();
      g.shadowColor = acc; g.shadowBlur = 20; g.fillStyle = acc; g.beginPath(); g.moveTo(0, -22); g.lineTo(16, 16); g.lineTo(0, 8); g.lineTo(-16, 16); g.closePath(); g.fill();
      g.shadowBlur = 0; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.stroke();
      g.restore();
      g.restore();
      // speed readout
      const v = Vehicle.s.speed;
      const curEl = $(limit, '.cur');
      const units = Settings.get('system.units') === 'imperial';
      curEl.innerHTML = `<b>${Math.round(units ? v * 0.621 : v)}</b><small>${units ? 'mph' : 'km/h'}</small>`;
      curEl.classList.toggle('over', route && v > (route.speeds[0] || 50) + 8);
      bCenter.classList.toggle('on', cam.follow);
    }
    const rm = Loop.add(draw);
    ctx.own(() => Loop.remove(rm));
    renderResults();
    return {
      onPause() { Store.set('nav.pos', car); },
      onIntent(i) { if (i?.search) { search.value = i.search; renderResults(); } },
      onBack() { if (preview) { preview = null; renderResults(); return true; } return false; },
      onDestroy() { if (route) { Vehicle.driving = false; } speechSynthesis?.cancel?.(); },
    };
  },
});
