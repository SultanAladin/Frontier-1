// Paint — vehicle paint shop: zone colours, finishes, livery patterns, freehand livery brush, garage.
import { OS } from '../core/os.js';
import { Store } from '../core/store.js';
import { h, el, esc, $, $$, fitCanvas, clamp, hexToRgb, rgbToHex, hsvToRgb, rgbToHsv, shade, onDrag, localPoint, seeded, uid } from '../core/util.js';
import { icon } from '../core/icons.js';
import { Seg, Switch, SliderRow, toast, dialog, prompt, Tabs } from '../core/ui.js';
import { Sound } from '../core/sound.js';
import { Vehicle, DEFAULT_PAINT } from '../core/vehicle.js';
import { SolidView } from '../gfx/solid.js';
import { CV } from '../gfx/controlvehicle.js';
import { TV, buildTopView, renderTop, catAt, clipToPaintable, outlineCat } from '../gfx/topview.js';
import { Wallet, paintBill, ASSETS, fmtAmt } from '../services/wallet.js';
import { Skins, SKINS, PAINTS, RARITY, skinPaint, drawSkin, priceStr } from '../services/skins.js';

const CW = 400, CH = 880; // car artwork space (front = top)
const P = {
  body: 'M200,18 C270,18 330,40 350,90 C368,130 375,170 372,230 C368,300 352,340 350,420 C350,500 372,560 380,640 C386,720 372,800 340,840 C300,862 250,864 200,864 C150,864 100,862 60,840 C28,800 14,720 20,640 C28,560 50,500 50,420 C48,340 32,300 28,230 C25,170 32,130 50,90 C70,40 130,18 200,18 Z',
  hood: 'M96,250 C124,238 162,232 200,232 C238,232 276,238 304,250 L298,112 C270,72 240,58 200,58 C160,58 130,72 102,112 Z',
  windshield: 'M200,272 C262,272 300,286 312,300 L298,385 C270,378 235,375 200,375 C165,375 130,378 102,385 L88,300 C100,286 138,272 200,272 Z',
  roof: 'M102,385 C130,378 165,375 200,375 C235,375 270,378 298,385 L292,520 C265,526 235,528 200,528 C165,528 135,526 108,520 Z',
  rearglass: 'M108,520 C135,526 165,528 200,528 C235,528 265,526 292,520 L286,575 C270,600 240,608 200,608 C160,608 130,600 114,575 Z',
  mirrorR: 'M330,316 C362,308 386,318 388,332 C386,344 362,348 334,344 Z',
  mirrorL: 'M70,316 C38,308 14,318 12,332 C14,344 38,348 66,344 Z',
  headR: 'M262,46 C300,52 330,70 344,96 L332,112 C312,90 288,74 258,66 Z',
  headL: 'M138,46 C100,52 70,70 56,96 L68,112 C88,90 112,74 142,66 Z',
  tail: 'M70,826 C120,846 280,846 330,826 L326,838 C280,856 120,856 74,838 Z',
};
const PALETTE = ['#d01a2a', '#ff6a1a', '#ffb020', '#f4d03f', '#3dbb5c', '#0f6b4f', '#22d3ee', '#1f5fd6', '#14213d', '#6b3fa0', '#ff4d8d', '#f4f4f4', '#b8bcc4', '#6b7078', '#2a2d33', '#111317', '#8a6d3b', '#c0a062'];
const ZONES = [['body', 'Body'], ['hood', 'Hood'], ['roof', 'Roof'], ['mirrors', 'Mirrors & trim'], ['rims', 'Rims'], ['calipers', 'Brake calipers'], ['glass', 'Window tint']];
const FINISHES = [['gloss', 'Gloss'], ['metallic', 'Metallic'], ['pearl', 'Pearl'], ['satin', 'Satin'], ['matte', 'Matte'], ['chrome', 'Chrome']];
const PATTERNS = [['none', 'None'], ['stripes', 'Racing stripes'], ['side', 'Side stripes'], ['chevron', 'Chevrons'], ['split', 'Split tone'], ['fade', 'Gradient fade'], ['hex', 'Hex camo'], ['flames', 'Flames'], ['checker', 'Checkered']];

const paths = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, new Path2D(v)]));
let flakes = null;
function flakePattern(g) {
  if (!flakes) { flakes = document.createElement('canvas'); flakes.width = flakes.height = 128; const x = flakes.getContext('2d'); const r = seeded(9); for (let i = 0; i < 1400; i++) { x.fillStyle = `rgba(255,255,255,${r() * 0.35})`; x.fillRect(r() * 128, r() * 128, 1.2, 1.2); } for (let i = 0; i < 600; i++) { x.fillStyle = `rgba(0,0,0,${r() * 0.3})`; x.fillRect(r() * 128, r() * 128, 1.2, 1.2); } }
  return g.createPattern(flakes, 'repeat');
}

/** Draw the full car (top-down) into g, in CW×CH space. */
export function renderCar(g, paint, strokes) {
  if (buildTopView()) return renderTop(g, paint, strokes); // the engine's Controlled Integrator
  const z = paint.zones, L = paint.livery;
  g.save();
  // shadow
  g.save(); g.filter = 'blur(18px)'; g.fillStyle = 'rgba(0,0,0,.7)'; g.translate(0, 10); g.fill(paths.body); g.restore();
  // tyres poking out
  g.fillStyle = '#0b0b0c';
  for (const [x, y, w, hh] of [[10, 150, 40, 112], [350, 150, 40, 112], [6, 590, 44, 124], [350, 590, 44, 124]]) { g.beginPath(); g.roundRect(x, y, w, hh, 12); g.fill(); }
  // base
  g.fillStyle = z.body; g.fill(paths.body);
  g.save(); g.clip(paths.body);
  g.fillStyle = z.hood; g.fill(paths.hood);
  g.fillStyle = z.roof; g.fill(paths.roof);
  // livery pattern
  g.save();
  const c1 = L.color, c2 = L.color2;
  switch (L.pattern) {
    case 'stripes': g.fillStyle = c1; g.fillRect(162, 0, 30, CH); g.fillRect(208, 0, 30, CH); g.fillStyle = c2; g.fillRect(158, 0, 4, CH); g.fillRect(192, 0, 4, CH); g.fillRect(204, 0, 4, CH); g.fillRect(238, 0, 4, CH); break;
    case 'side': g.fillStyle = c1; for (const x of [34, 346]) { g.beginPath(); g.moveTo(x - 10, 140); g.bezierCurveTo(x + (x < 200 ? 30 : -30), 400, x + (x < 200 ? 30 : -30), 500, x - (x < 200 ? -4 : 4), 780); g.lineTo(x + (x < 200 ? 22 : -22), 780); g.bezierCurveTo(x + (x < 200 ? 52 : -52), 500, x + (x < 200 ? 52 : -52), 400, x + (x < 200 ? 16 : -16), 140); g.fill(); } break;
    case 'chevron': g.strokeStyle = c1; g.lineWidth = 26; for (let y = 120; y < 860; y += 110) { g.beginPath(); g.moveTo(20, y + 70); g.lineTo(200, y); g.lineTo(380, y + 70); g.stroke(); } break;
    case 'split': g.fillStyle = c1; g.beginPath(); g.moveTo(200, 0); g.lineTo(400, 0); g.lineTo(400, CH); g.lineTo(200, CH); g.fill(); g.strokeStyle = c2; g.lineWidth = 6; g.beginPath(); g.moveTo(200, 0); g.lineTo(200, CH); g.stroke(); break;
    case 'fade': { const lg = g.createLinearGradient(0, CH, 0, 260); lg.addColorStop(0, c1); lg.addColorStop(1, c1 + '00'); g.fillStyle = lg; g.fillRect(0, 0, CW, CH); break; }
    case 'hex': { const r = seeded(5); const s = 34; for (let y = 0; y < CH + s; y += s * 0.86) for (let x = 0; x < CW + s; x += s) { if (r() < 0.45) continue; const ox = (Math.round(y / (s * 0.86)) % 2) * s / 2; g.fillStyle = r() < 0.5 ? c1 : c2; g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k + Math.PI / 6; g.lineTo(x + ox + Math.cos(a) * s * 0.52, y + Math.sin(a) * s * 0.52); } g.fill(); } break; }
    case 'flames': g.fillStyle = c1; for (const s of [1, -1]) { g.save(); if (s < 0) { g.translate(CW, 0); g.scale(-1, 1); } g.beginPath(); g.moveTo(120, 20); for (let k = 0; k < 5; k++) { const y = 140 + k * 70; g.bezierCurveTo(130 + k * 6, y - 40, 180 - k * 4, y - 20, 150 + k * 20, y + 40 + k * 12); g.bezierCurveTo(140 + k * 10, y + 10, 110, y, 100 - k * 4, y + 20); } g.lineTo(40, 120); g.closePath(); g.fill(); g.restore(); } g.fillStyle = c2; g.globalAlpha = 0.6; g.beginPath(); g.ellipse(200, 120, 60, 40, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; break;
    case 'checker': { const s = 28; for (let y = 640; y < CH; y += s) for (let x = 0; x < CW; x += s) { g.fillStyle = (x / s + y / s) % 2 ? c1 : c2; g.fillRect(x, y, s, s); } break; }
    default: if (L.pattern && L.pattern.startsWith('skin:')) drawSkin(g, L);
  }
  g.restore();
  if (L.numberOn && L.number) {
    for (const [y, r] of [[150, 52], [452, 46]]) { g.fillStyle = L.color2 === z.body ? '#fff' : '#f4f4f4'; g.beginPath(); g.arc(200, y, r, 0, Math.PI * 2); g.fill(); g.fillStyle = '#111'; g.font = `700 ${r * 1.15}px Orbitron, Rajdhani, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(L.number, 200, y + 2); }
  }
  if (strokes) g.drawImage(strokes, 0, 0, CW, CH);
  // engine cover louvres
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 3; for (let y = 660; y < 790; y += 16) { g.beginPath(); g.moveTo(140, y); g.lineTo(260, y); g.stroke(); }
  // finish / lighting
  const f = paint.finish;
  const lg = g.createLinearGradient(0, 0, CW, 0);
  const edge = f === 'matte' ? 0.35 : 0.55;
  lg.addColorStop(0, `rgba(0,0,0,${edge})`); lg.addColorStop(0.18, 'rgba(0,0,0,.08)'); lg.addColorStop(0.5, 'rgba(0,0,0,0)'); lg.addColorStop(0.82, 'rgba(0,0,0,.08)'); lg.addColorStop(1, `rgba(0,0,0,${edge})`);
  g.fillStyle = lg; g.fillRect(0, 0, CW, CH);
  if (f === 'metallic' || f === 'pearl') { g.globalCompositeOperation = 'overlay'; g.fillStyle = flakePattern(g); g.fillRect(0, 0, CW, CH); g.globalCompositeOperation = 'source-over'; }
  if (f === 'pearl') { const pg = g.createLinearGradient(0, 0, CW, CH); pg.addColorStop(0, 'rgba(255,80,200,.18)'); pg.addColorStop(0.5, 'rgba(80,220,255,.16)'); pg.addColorStop(1, 'rgba(255,240,120,.16)'); g.globalCompositeOperation = 'screen'; g.fillStyle = pg; g.fillRect(0, 0, CW, CH); g.globalCompositeOperation = 'source-over'; }
  if (f === 'chrome') { const cg = g.createLinearGradient(0, 0, CW, 0); [0, 0.12, 0.25, 0.38, 0.5, 0.62, 0.75, 0.88, 1].forEach((s, i) => cg.addColorStop(s, i % 2 ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.45)')); g.globalCompositeOperation = 'overlay'; g.fillStyle = cg; g.fillRect(0, 0, CW, CH); g.globalCompositeOperation = 'source-over'; }
  if (f !== 'matte') {
    const spec = { gloss: 0.38, metallic: 0.3, pearl: 0.32, satin: 0.16, chrome: 0.5 }[f] || 0.3;
    const sg = g.createLinearGradient(110, 0, 290, 0); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.42, `rgba(255,255,255,${spec * (f === 'satin' ? 0.8 : 0.5)})`); sg.addColorStop(0.5, `rgba(255,255,255,${spec})`); sg.addColorStop(0.58, `rgba(255,255,255,${spec * 0.5})`); sg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sg; g.globalAlpha = f === 'satin' ? 0.7 : 1; g.fillRect(110, 0, 180, CH); g.globalAlpha = 1;
  }
  g.restore(); // unclip
  // glass
  for (const k of ['windshield', 'rearglass']) {
    g.fillStyle = z.glass; g.fill(paths[k]);
    const gg = g.createLinearGradient(80, 270, 320, 600); gg.addColorStop(0, 'rgba(255,255,255,.22)'); gg.addColorStop(0.4, 'rgba(255,255,255,0)'); gg.addColorStop(0.7, 'rgba(255,255,255,.08)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gg; g.fill(paths[k]);
  }
  // mirrors, lights
  g.fillStyle = z.mirrors; g.fill(paths.mirrorR); g.fill(paths.mirrorL);
  g.fillStyle = '#e8f4ff'; g.shadowColor = '#bfe3ff'; g.shadowBlur = 16; g.fill(paths.headR); g.fill(paths.headL);
  g.fillStyle = '#ff2338'; g.shadowColor = '#ff2338'; g.fill(paths.tail); g.shadowBlur = 0;
  // panel lines
  g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 2; g.stroke(paths.hood); g.stroke(paths.windshield); g.stroke(paths.roof); g.stroke(paths.rearglass);
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1.5; g.stroke(paths.body);
  g.restore();
}

export function renderWheel(g, size, rim, caliper, finish) {
  const c = size / 2, R = size / 2 - 4;
  g.clearRect(0, 0, size, size);
  g.fillStyle = '#0c0c0d'; g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#1d1e20'; g.lineWidth = 3; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; g.beginPath(); g.moveTo(c + Math.cos(a) * R * 0.86, c + Math.sin(a) * R * 0.86); g.lineTo(c + Math.cos(a) * R, c + Math.sin(a) * R); g.stroke(); }
  g.fillStyle = '#3a3c40'; g.beginPath(); g.arc(c, c, R * 0.6, 0, Math.PI * 2); g.fill();
  g.fillStyle = caliper; g.beginPath(); g.arc(c, c, R * 0.6, -0.9, 0.2); g.arc(c, c, R * 0.42, 0.2, -0.9, true); g.fill();
  g.fillStyle = rim;
  for (let i = 0; i < 5; i++) { g.save(); g.translate(c, c); g.rotate(i / 5 * Math.PI * 2); g.beginPath(); g.moveTo(-R * 0.08, -R * 0.12); g.lineTo(-R * 0.16, -R * 0.78); g.lineTo(R * 0.16, -R * 0.78); g.lineTo(R * 0.08, -R * 0.12); g.fill(); g.restore(); }
  g.strokeStyle = rim; g.lineWidth = R * 0.08; g.beginPath(); g.arc(c, c, R * 0.8, 0, Math.PI * 2); g.stroke();
  g.fillStyle = shade(rim, -0.3); g.beginPath(); g.arc(c, c, R * 0.16, 0, Math.PI * 2); g.fill();
  const sg = g.createLinearGradient(0, 0, size, size); sg.addColorStop(0, 'rgba(255,255,255,.25)'); sg.addColorStop(0.5, 'rgba(255,255,255,0)'); g.fillStyle = sg; g.beginPath(); g.arc(c, c, R * 0.84, 0, Math.PI * 2); g.fill();
}

OS.register({
  id: 'paint', name: 'Paint', category: 'Vehicle', version: '1.3.0', baseVersion: '1.2.2', size: 30, rating: 4.7, dev: 'Frontier Motorsport',
  icon: { bg: ['#ffffff', '#e4e7ec'] },
  desc: 'Vehicle paint shop. Colour every zone, pick gloss, metallic, pearl, satin, matte or chrome finishes, layer livery patterns and paint freehand with a mirrored brush.',
  create(ctx) {
    const root = ctx.root; root.classList.add('paint');
    const clone = (o) => JSON.parse(JSON.stringify(o));
    let paint = clone(Vehicle.paint);
    let mode = 'zones', zone = 'body', livTarget = 'color';
    const brush = { color: '#ffffff', size: 18, opacity: 1, eraser: false, mirror: true };
    const strokes = document.createElement('canvas'); strokes.width = CW; strokes.height = CH;
    const sctx = strokes.getContext('2d');
    const undo = [], redo = [];
    const loadStrokes = (url) => { sctx.clearRect(0, 0, CW, CH); if (!url) return draw(); const im = new Image(); im.onload = () => { sctx.drawImage(im, 0, 0); draw(); }; im.src = url; };

    const left = h('div.pt-left'), center = h('div.pt-center'), right = h('div.pt-right');
    root.append(left, center, right);
    const cv = h('canvas.pt-canvas'); const stageEl = h('div.pt-stage', cv);
    const tools = h('div.pt-tools');
    const wheelCv = h('canvas.pt-wheel');
    center.append(tools, stageEl, h('div.pt-wheelbox', wheelCv, h('div.cap', 'Wheel')));
    const dirty = h('span.tag.accent.hidden', 'Unsaved');
    // 2D top view (editable) ⇄ 3D shaded preview of the real ControlVehicle mesh (SolidView, orbit by dragging)
    let view3d = false, solid = null; const cv3 = h('canvas.pt-canvas3d.hidden');
    stageEl.append(cv3);
    const viewSeg = Seg([{ id: '2d', label: 'Top view' }, { id: '3d', label: '3D preview' }], '2d', (v) => {
      view3d = v === '3d'; cv3.classList.toggle('hidden', !view3d); cv.classList.toggle('hidden', view3d);
      if (view3d && !solid && CV.ready) { solid = new SolidView(cv3, { paint, yaw: 0.85, pitch: 0.3, dist: 7.2, target: [0, 0.5, 0], autoRotate: 0.12, interactive: true, fov: 0.5 }); ctx.own(() => solid.destroy()); }
      draw();
    }, 'pt-viewseg');
    if (CV.ready) stageEl.append(viewSeg);

    // ---------- rendering ----------
    let layout = { s: 1, ox: 0, oy: 0 };
    function draw() {
      const { w, h: H, ratio } = fitCanvas(cv);
      const g = cv.getContext('2d');
      g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, H);
      // turntable rings
      g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1; for (const r of [0.48, 0.42]) { g.beginPath(); g.ellipse(w / 2, H / 2, Math.min(w, H) * r * 1.1, Math.min(w, H) * r, 0, 0, Math.PI * 2); g.stroke(); }
      const s = Math.min((H - 40) / CH, (w - 40) / CW) ;
      layout = { s, ox: (w - CW * s) / 2, oy: (H - CH * s) / 2 };
      g.translate(layout.ox, layout.oy); g.scale(s, s);
      renderCar(g, paint, strokes);
      if (mode === 'zones' && TV.ready) outlineCat(g, { body: ['body'], hood: ['hood'], roof: ['canopy'], mirrors: ['trim'], glass: ['glass'], rims: ['rim'] }[zone] || []);
      else if (mode === 'zones') { const zp = { body: paths.body, hood: paths.hood, roof: paths.roof, mirrors: null, glass: paths.windshield }[zone]; if (zp) { g.setLineDash([10, 8]); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2.5 / s; g.stroke(zp); g.setLineDash([]); } if (zone === 'mirrors') { g.setLineDash([8, 6]); g.strokeStyle = '#fff'; g.lineWidth = 2.5 / s; g.stroke(paths.mirrorR); g.stroke(paths.mirrorL); g.setLineDash([]); } }
      if (mode === 'brush' && brush.mirror) { g.setLineDash([6, 10]); g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1.5 / s; g.beginPath(); g.moveTo(200, 0); g.lineTo(200, CH); g.stroke(); g.setLineDash([]); }
      const wf = fitCanvas(wheelCv); const wg = wheelCv.getContext('2d'); wg.setTransform(wf.ratio, 0, 0, wf.ratio, 0, 0); renderWheel(wg, wf.w, paint.zones.rims, paint.zones.calipers, paint.finish);
      if (view3d && solid) solid.setPaint(paint, isBlank() ? null : strokes);
      dirty.classList.toggle('hidden', JSON.stringify({ ...paint, strokes: null }) === JSON.stringify({ ...Vehicle.paint, strokes: null }) && !strokesDirty);
    }
    let strokesDirty = false;
    new ResizeObserver(() => draw()).observe(stageEl);

    // ---------- brush painting ----------
    const toCar = (p) => ({ x: (p.x - layout.ox) / layout.s, y: (p.y - layout.oy) / layout.s });
    let lastP = null;
    const dab = (a, b) => {
      sctx.save(); if (!TV.ready) sctx.clip(paths.body);
      sctx.globalCompositeOperation = brush.eraser ? 'destination-out' : 'source-over';
      sctx.strokeStyle = brush.color; sctx.globalAlpha = brush.opacity; sctx.lineWidth = brush.size; sctx.lineCap = 'round'; sctx.lineJoin = 'round';
      const line = (p, q) => { sctx.beginPath(); sctx.moveTo(p.x, p.y); sctx.lineTo(q.x, q.y); sctx.stroke(); };
      line(a, b); if (brush.mirror) line({ x: CW - a.x, y: a.y }, { x: CW - b.x, y: b.y });
      sctx.restore();
      if (TV.ready) clipToPaintable(sctx);
    };
    onDrag(cv, {
      start: (p) => {
        const q = toCar(p);
        if (mode === 'zones') { // pick zone by hit-testing
          const g = cv.getContext('2d');
          if (TV.ready) { const c = catAt(q.x, q.y); const zz = { body: 'body', hood: 'hood', canopy: 'roof', trim: 'mirrors', glass: 'glass', rim: 'rims', tyre: 'rims', plastic: 'body' }[c]; if (zz) { zone = zz; Sound.tick(); renderLeft(); syncPicker(); draw(); } return false; }
          const hit = ['mirrorR', 'mirrorL', 'windshield', 'rearglass', 'roof', 'hood', 'body'].find((k) => g.isPointInPath(paths[k], q.x, q.y));
          if (hit) { zone = { mirrorR: 'mirrors', mirrorL: 'mirrors', windshield: 'glass', rearglass: 'glass' }[hit] || hit; Sound.tick(); renderLeft(); syncPicker(); draw(); }
          return false;
        }
        if (mode !== 'brush') return false;
        undo.push(sctx.getImageData(0, 0, CW, CH)); if (undo.length > 25) undo.shift(); redo.length = 0;
        lastP = q; dab(q, { x: q.x + 0.01, y: q.y }); strokesDirty = true; draw();
      },
      move: (p) => { if (mode !== 'brush' || !lastP) return; const q = toCar(p); dab(lastP, q); lastP = q; draw(); },
      end: () => { lastP = null; },
    });

    // ---------- toolbar ----------
    const renderTools = () => {
      tools.innerHTML = '';
      const tb = (ic, title, fn, on) => { const b = h('button.icon-btn' + (on ? '.on' : ''), { html: icon(ic), title }); b.onclick = () => { Sound.tick(); fn(); }; tools.append(b); return b; };
      tb('undo', 'Undo', () => { if (!undo.length) return; redo.push(sctx.getImageData(0, 0, CW, CH)); sctx.putImageData(undo.pop(), 0, 0); strokesDirty = true; draw(); });
      tb('redo', 'Redo', () => { if (!redo.length) return; undo.push(sctx.getImageData(0, 0, CW, CH)); sctx.putImageData(redo.pop(), 0, 0); strokesDirty = true; draw(); });
      tools.append(h('div.spacer'), dirty, h('div.spacer'));
      const rnd = tb('refresh', 'Randomise', () => { const pick = () => PALETTE[Math.floor(Math.random() * PALETTE.length)]; paint.zones.body = paint.zones.hood = pick(); paint.zones.roof = Math.random() < 0.5 ? '#111317' : paint.zones.body; paint.livery.pattern = PATTERNS[Math.floor(Math.random() * PATTERNS.length)][0]; paint.livery.color = pick(); paint.livery.color2 = pick(); paint.finish = FINISHES[Math.floor(Math.random() * FINISHES.length)][0]; syncPicker(); renderRight(); renderLeft(); draw(); });
      const reset = h('button.btn.sm', 'Revert'); reset.onclick = () => { paint = clone(Vehicle.paint); loadStrokes(paint.strokes); strokesDirty = false; renderLeft(); renderRight(); draw(); };
      const apply = h('button.btn.sm.primary', { html: icon('check') + 'Apply paint' }); apply.onclick = () => applyPaint();
      tools.append(reset, apply);
    };
    // Applying a paint job consumes materials from the Wallet (bought in Exchange with credits / PixelCoin).
    async function applyPaint() {
      const strokesUrl = isBlank() ? null : strokes.toDataURL();
      const bill = paintBill(Vehicle.paint, paint, strokesDirty);
      const costs = bill.costs, ids = Object.keys(costs);
      if (ids.length) {
        const short = Wallet.shortfall(costs), missing = Object.keys(short).length;
        const crNeed = Math.ceil(Wallet.shortfallCredits(costs));
        const body = h('div.pt-bill', { html: ids.map((id) => `<div class="pt-bill-row${short[id] ? ' short' : ''}"><i style="background:${ASSETS[id].color}"></i><span class="grow">${ASSETS[id].name}</span><b class="num">${fmtAmt(id, costs[id])}</b><small>in wallet ${fmtAmt(id, Wallet.balance(id))}</small></div>`).join('') + `<div class="dim" style="margin-top:12px">${missing ? `Missing materials cost <b>${crNeed.toLocaleString()} CR</b> · you have ${fmtAmt('CR', Wallet.balance('CR'))}.` : `Covers: ${bill.items.join(', ')}. Materials are taken from your wallet.`}</div>` });
        const buttons = [{ id: 'c', label: 'Cancel' }];
        if (missing) { buttons.push({ id: 'x', label: 'Open Exchange' }); if (crNeed <= Wallet.balance('CR')) buttons.push({ id: 'b', label: `Buy & apply · ${crNeed.toLocaleString()} CR`, primary: true }); }
        else buttons.push({ id: 'a', label: 'Apply paint', primary: true });
        const r = await dialog({ title: 'Paint job — bill of materials', icon: 'brush', body, buttons });
        if (r === 'x') { OS.launch('exchange', { needs: Object.fromEntries(Object.entries(short).map(([id, v]) => [id, Math.ceil(v * 10) / 10])), back: 'paint' }); return; }
        if (r === 'b') { if (!Wallet.buyShortfall(costs)) { Sound.error(); return toast('Not enough credits'); } }
        else if (r !== 'a') return;
        if (!Wallet.spend(costs, 'Paint job · ' + bill.items.join(', '))) { Sound.error(); return toast('Not enough materials'); }
      }
      paint.strokes = strokesUrl; Vehicle.paint = clone(paint); Vehicle.savePaint(); strokesDirty = false; draw(); Sound.success(); toast('Paint applied to vehicle');
    }
    const isBlank = () => { const d = sctx.getImageData(0, 0, CW, CH).data; for (let i = 3; i < d.length; i += 64) if (d[i]) return false; return true; };

    // ---------- left: modes ----------
    const modeTabs = Seg([{ id: 'zones', label: 'Zones', icon: 'car' }, { id: 'livery', label: 'Livery', icon: 'layers' }, { id: 'brush', label: 'Brush', icon: 'brush' }, { id: 'garage', label: 'Garage', icon: 'folder' }, { id: 'skins', label: 'Skins', icon: 'star' }], mode, (m) => { mode = m; renderLeft(); syncPicker(); draw(); }, 'block');
    const leftBody = h('div.pt-lbody.scroll');
    left.append(h('div.h2', 'Paint shop'), modeTabs, leftBody);
    function renderLeft() {
      leftBody.innerHTML = '';
      if (mode === 'zones') {
        leftBody.append(h('div.dim', 'Tap a zone on the car or pick one below.'));
        ZONES.forEach(([id, l]) => { const r = h('button.pt-zone' + (zone === id ? '.on' : ''), { html: `<i style="background:${paint.zones[id]}"></i><span>${l}</span><code>${paint.zones[id].toUpperCase()}</code>` }); r.onclick = () => { zone = id; Sound.tick(); renderLeft(); syncPicker(); draw(); }; leftBody.append(r); });
        const sync = h('button.btn.sm.block', { html: icon('copy') + 'Match hood & roof to body' }); sync.onclick = () => { paint.zones.hood = paint.zones.roof = paint.zones.body; renderLeft(); draw(); };
        leftBody.append(sync);
      } else if (mode === 'livery') {
        const grid = h('div.pt-patterns');
        PATTERNS.forEach(([id, l]) => { const b = h('button.pt-pat' + (paint.livery.pattern === id ? '.on' : '')); const c = h('canvas'); c.width = 80; c.height = 176; const g = c.getContext('2d'); g.scale(0.2, 0.2); renderCar(g, { ...paint, livery: { ...paint.livery, pattern: id, numberOn: false } }, null); b.append(c, h('span', l)); b.onclick = () => { paint.livery.pattern = id; Sound.tick(); renderLeft(); draw(); }; grid.append(b); });
        const tgt = Seg([{ id: 'color', label: 'Primary' }, { id: 'color2', label: 'Secondary' }], livTarget, (v) => { livTarget = v; syncPicker(); }, 'block');
        const num = h('input', { value: paint.livery.number, maxlength: 3, style: { width: '120px' } }); num.addEventListener('keydown', (e) => e.stopPropagation()); num.oninput = () => { paint.livery.number = num.value; draw(); };
        const nf = h('div.field'); nf.append(num);
        leftBody.append(h('div.cap', 'Pattern'), grid, h('div.cap', 'Pattern colour'), tgt, h('div.cap', 'Race number'), h('div.row', nf, Switch(paint.livery.numberOn, (v) => { paint.livery.numberOn = v; draw(); })));
      } else if (mode === 'brush') {
        leftBody.append(h('div.dim', 'Paint freehand on the body. Mirror paints both sides symmetrically.'),
          SliderRow('Size', { min: 2, max: 80, step: 1, value: brush.size, onInput: (v) => (brush.size = v) }, (v) => v + ' px'),
          SliderRow('Opacity', { min: 0.05, max: 1, step: 0.05, value: brush.opacity, onInput: (v) => (brush.opacity = v) }, (v) => Math.round(v * 100) + '%'),
          Seg([{ id: 'brush', label: 'Brush', icon: 'brush' }, { id: 'eraser', label: 'Eraser', icon: 'eraser' }], brush.eraser ? 'eraser' : 'brush', (v) => (brush.eraser = v === 'eraser'), 'block'),
          h('div.list-item', h('div.li-text', h('div.li-title', 'Mirror symmetry')), Switch(brush.mirror, (v) => { brush.mirror = v; draw(); })));
        const clr = h('button.btn.danger.block', { html: icon('trash') + 'Clear brush layer' }); clr.onclick = () => { undo.push(sctx.getImageData(0, 0, CW, CH)); sctx.clearRect(0, 0, CW, CH); strokesDirty = true; draw(); };
        leftBody.append(clr);
      } else if (mode === 'skins') {
        const shopB = h('button.pt-shopbtn', { html: `<div><b>Skin Shop</b><small>New skins every day · ${fmtReset()}</small></div>${icon('right')}` });
        shopB.onclick = () => openShop();
        leftBody.append(shopB);
        const owned = SKINS.filter((sk) => Skins.owns(sk.id));
        leftBody.append(h('div.cap', `Your locker · ${owned.length}/${SKINS.length}`));
        const grid = h('div.pt-locker');
        if (!owned.length) grid.append(h('div.faint', 'No skins yet. Buy one in the Skin Shop with PixelCoin or NitroCoin.'));
        for (const sk of owned) {
          const on = Vehicle.paint.skin === sk.id;
          const c = h('div.pt-lk' + (on ? '.on' : ''), { style: { '--c1': RARITY[sk.rarity].c1, '--c2': RARITY[sk.rarity].c2 } });
          c.append(skinThumb(sk, 120, 200), h('b', sk.name), h('small', on ? 'Equipped' : RARITY[sk.rarity].name));
          c.onclick = () => equipSkin(sk);
          grid.append(c);
        }
        leftBody.append(grid);
        if (Vehicle.paint.skin) { const rm = h('button.btn.block', { html: icon('close') + 'Remove skin (back to custom paint)' }); rm.onclick = () => { paint.livery.pattern = 'none'; delete paint.skin; delete paint.skinName; renderLeft(); draw(); toast('Skin removed — apply paint to save'); }; leftBody.append(rm); }
      } else if (mode === 'garage') {
        const list = Store.get('paint.garage', []);
        const save = h('button.btn.primary.block', { html: icon('save') + 'Save current livery' });
        save.onclick = async () => {
          const n = await prompt({ title: 'Livery name', value: `Livery ${list.length + 1}` }); if (!n) return;
          const t = document.createElement('canvas'); t.width = 100; t.height = 220; const g = t.getContext('2d'); g.scale(0.25, 0.25); renderCar(g, paint, strokes);
          list.unshift({ id: uid(), name: n, paint: { ...clone(paint), strokes: isBlank() ? null : strokes.toDataURL() }, thumb: t.toDataURL('image/png') });
          Store.set('paint.garage', list.slice(0, 12)); renderLeft(); toast('Livery saved to garage');
        };
        leftBody.append(save);
        const grid = h('div.pt-garage');
        if (!list.length) grid.append(h('div.faint', 'No saved liveries yet.'));
        list.forEach((it) => {
          const c = h('div.pt-gitem', { html: `<img src="${it.thumb}"><b>${esc(it.name)}</b>` });
          c.onclick = () => { paint = clone(it.paint); loadStrokes(paint.strokes); strokesDirty = true; renderLeft(); renderRight(); toast(`Loaded “${it.name}”`); };
          const del = h('button.icon-btn.ghost.sm', { html: icon('trash') }); del.onclick = (e) => { e.stopPropagation(); Store.set('paint.garage', list.filter((x) => x.id !== it.id)); renderLeft(); };
          c.append(del); grid.append(c);
        });
        leftBody.append(grid);
      }
    }

    // ---------- right: colour picker + finish ----------
    const sv = h('canvas.pt-sv'), hue = h('canvas.pt-hue');
    const hex = h('input', { maxlength: 7 }); hex.addEventListener('keydown', (e) => e.stopPropagation());
    const hexF = h('div.field', h('span.pt-cur'), hex);
    const swatches = h('div.pt-swatches');
    const recentRow = h('div.pt-swatches');
    let hsv = [0, 1, 1];
    const targetColor = () => (mode === 'brush' ? brush.color : mode === 'livery' ? paint.livery[livTarget] : mode === 'garage' ? paint.zones.body : paint.zones[zone]);
    const setTarget = (c, commit) => {
      if (mode === 'brush') brush.color = c;
      else if (mode === 'livery') paint.livery[livTarget] = c;
      else { const zz = mode === 'garage' ? 'body' : zone; paint.zones[zz] = c; if (zz === 'body' && paint.zones.hood === paint.zones.roof && false) paint.zones.hood = c; }
      $(hexF, '.pt-cur').style.background = c; hex.value = c.toUpperCase();
      if (commit) { const rec = Store.get('paint.recent', []); Store.set('paint.recent', [c, ...rec.filter((x) => x !== c)].slice(0, 9)); renderRecent(); }
      draw(); if (mode === 'zones') { const z = $(leftBody, '.pt-zone.on'); if (z) { z.querySelector('i').style.background = c; z.querySelector('code').textContent = c.toUpperCase(); } }
    };
    function drawPicker() {
      let f = fitCanvas(sv), g = sv.getContext('2d'); g.setTransform(f.ratio, 0, 0, f.ratio, 0, 0);
      const [r, gg, b] = hsvToRgb(hsv[0], 1, 1); g.fillStyle = `rgb(${r},${gg},${b})`; g.fillRect(0, 0, f.w, f.h);
      let lg = g.createLinearGradient(0, 0, f.w, 0); lg.addColorStop(0, '#fff'); lg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = lg; g.fillRect(0, 0, f.w, f.h);
      lg = g.createLinearGradient(0, 0, 0, f.h); lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(1, '#000'); g.fillStyle = lg; g.fillRect(0, 0, f.w, f.h);
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(hsv[1] * f.w, (1 - hsv[2]) * f.h, 11, 0, Math.PI * 2); g.stroke(); g.strokeStyle = '#000'; g.lineWidth = 1; g.stroke();
      f = fitCanvas(hue); g = hue.getContext('2d'); g.setTransform(f.ratio, 0, 0, f.ratio, 0, 0);
      lg = g.createLinearGradient(0, 0, f.w, 0); for (let i = 0; i <= 6; i++) lg.addColorStop(i / 6, `hsl(${i * 60},100%,50%)`); g.fillStyle = lg; g.beginPath(); g.roundRect(0, 6, f.w, f.h - 12, 10); g.fill();
      const x = hsv[0] / 360 * f.w; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x - 6, 0, 12, f.h, 6); g.fill(); g.strokeStyle = 'rgba(0,0,0,.4)'; g.stroke();
    }
    const fromHsv = (commit) => { const [r, g, b] = hsvToRgb(...hsv); setTarget(rgbToHex(r, g, b), commit); drawPicker(); };
    onDrag(sv, { start: (p) => { hsv[1] = clamp(p.x / sv.offsetWidth, 0, 1); hsv[2] = clamp(1 - p.y / sv.offsetHeight, 0, 1); fromHsv(); }, move: (p) => { hsv[1] = clamp(p.x / sv.offsetWidth, 0, 1); hsv[2] = clamp(1 - p.y / sv.offsetHeight, 0, 1); fromHsv(); }, end: () => fromHsv(true) });
    onDrag(hue, { start: (p) => { hsv[0] = clamp(p.x / hue.offsetWidth, 0, 0.999) * 360; fromHsv(); }, move: (p) => { hsv[0] = clamp(p.x / hue.offsetWidth, 0, 0.999) * 360; fromHsv(); }, end: () => fromHsv(true) });
    hex.addEventListener('change', () => { if (/^#?[0-9a-f]{6}$/i.test(hex.value)) { const c = '#' + hex.value.replace('#', '').toLowerCase(); hsv = rgbToHsv(...hexToRgb(c)); setTarget(c, true); drawPicker(); } });
    function syncPicker() { const c = targetColor(); hsv = rgbToHsv(...hexToRgb(c)); $(hexF, '.pt-cur').style.background = c; hex.value = c.toUpperCase(); drawPicker(); }
    PALETTE.forEach((c) => { const s = h('div.swatch', { style: { background: c } }); s.onclick = () => { hsv = rgbToHsv(...hexToRgb(c)); setTarget(c, true); drawPicker(); Sound.tick(); }; swatches.append(s); });
    function renderRecent() { recentRow.innerHTML = ''; Store.get('paint.recent', []).forEach((c) => { const s = h('div.swatch', { style: { background: c } }); s.onclick = () => { hsv = rgbToHsv(...hexToRgb(c)); setTarget(c); drawPicker(); }; recentRow.append(s); }); }
    const finishBox = h('div.pt-finishes');
    function renderRight() {
      finishBox.innerHTML = '';
      FINISHES.forEach(([id, l]) => { const b = h('button.pt-finish' + (paint.finish === id ? '.on' : ''), { html: `<i class="fin-${id}" style="--c:${paint.zones.body}"></i><span>${l}</span>` }); b.onclick = () => { paint.finish = id; Sound.tick(); renderRight(); draw(); }; finishBox.append(b); });
    }
    right.append(h('div.cap', 'Colour'), sv, hue, hexF, h('div.cap', 'Paint library'), swatches, h('div.cap', 'Recent'), recentRow, h('div.cap', 'Finish'), finishBox);

    /* ---------- skins & premium paints (item shop, paid in crypto) ---------- */
    function fmtReset() { const ms = Skins.resetsIn; return `resets in ${Math.floor(ms / 3600000)}h ${String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0')}m`; }
    function skinThumb(sk, w, hh, horizontal = false) {
      const c = h('canvas.pt-skthumb'); const R = 2; c.width = w * R; c.height = hh * R; c.style.width = w + 'px'; c.style.height = hh + 'px';
      const g = c.getContext('2d'); g.scale(R, R);
      const sp = skinPaint(sk);
      if (horizontal) { const sc = Math.min(w / CH, hh / CW) * 0.94; g.translate(w / 2, hh / 2); g.rotate(Math.PI / 2); g.scale(sc, sc); g.translate(-CW / 2, -CH / 2); }
      else { const sc = Math.min(w / CW, hh / CH) * 0.94; g.translate((w - CW * sc) / 2, (hh - CH * sc) / 2); g.scale(sc, sc); }
      renderCar(g, sp, null);
      return c;
    }
    function equipSkin(sk) {
      paint = { ...skinPaint(sk, paint.livery.number), zones: { ...sk.zones } }; loadStrokes(null); strokesDirty = false;
      Vehicle.paint = clone(paint); Vehicle.savePaint(); Sound.success(); toast(`${sk.name} equipped`);
      renderLeft(); renderRight(); syncPicker(); draw();
    }
    const priceHTML = (p) => Object.entries(p).map(([id, v]) => `<span class="pt-price"><i style="background:${ASSETS[id].color}"></i>${fmtAmt(id, v)}</span>`).join('');
    async function buyItem(kind, item) {
      const short = Wallet.shortfall(item.price), missing = Object.keys(short).length;
      const preview = h('div.pt-buyprev');
      let sv = null;
      if (kind === 'skin') {
        preview.style.setProperty('--c1', RARITY[item.rarity].c1); preview.style.setProperty('--c2', RARITY[item.rarity].c2);
        if (CV.ready) { const c3 = h('canvas.pt-buy3d'); preview.append(c3); setTimeout(() => { sv = new SolidView(c3, { paint: skinPaint(item), yaw: 0.9, pitch: 0.32, dist: 6.6, target: [0, 0.5, 0], autoRotate: 0.35, interactive: true, fov: 0.5 }); }, 60); }
        else preview.append(skinThumb(item, 520, 300, true));
      } else preview.append(h('div.pt-paintchip', { style: { '--c': item.hex }, html: `<i class="fin-${item.finish}" style="--c:${item.hex}"></i>` }));
      const body = h('div.col', { style: { gap: '14px' } }, preview,
        h('div', { html: `<div class="h2">${esc(item.name)}</div><div class="dim">${kind === 'skin' ? `${RARITY[item.rarity].name} · ${esc(item.series)}` : `Premium paint · ${item.finish}`}</div>` }),
        kind === 'skin' ? h('div.dim', item.desc) : h('div.dim', 'Unlocks this colour permanently in your paint library. Applying it still uses base coat from your materials.'),
        h('div.st-bill', { html: Object.entries(item.price).map(([id, v]) => `<div class="${short[id] ? 'short' : ''}"><span>Price</span><b class="num">${fmtAmt(id, v)}</b></div><div><span>Your ${ASSETS[id].name}</span><b class="num">${fmtAmt(id, Wallet.balance(id))}</b></div>`).join('') }));
      const buttons = [{ id: 'c', label: 'Cancel' }];
      if (missing) buttons.push({ id: 'x', label: 'Get coins in Exchange', primary: true });
      else buttons.push({ id: 'b', label: `Buy · ${priceStr(item.price)}`, primary: true });
      const r = await dialog({ title: kind === 'skin' ? 'Item shop' : 'Premium paint', icon: 'star', body, buttons, wide: kind === 'skin' });
      sv?.destroy();
      if (r === 'x') { const [id, v] = Object.entries(short)[0]; OS.launch('exchange', { to: id, want: +(v * 1.02).toFixed(3), back: 'paint' }); return false; }
      if (r !== 'b') return false;
      if (!Skins.buy(kind, item)) { Sound.error(); toast('Not enough coins'); return false; }
      Sound.success(); toast(`Purchased ${item.name}`);
      return true;
    }
    function openShop() {
      const page = h('div.pt-shop.scroll');
      const draw_ = () => {
        page.innerHTML = '';
        const rot = Skins.rotation();
        const head = h('div.pt-shop-head', { html: `<div><div class="pt-shop-title">ITEM SHOP</div><div class="dim">${fmtReset()} · skins are bought with crypto and kept forever</div></div><div class="spacer"></div>${['PXC', 'NTR'].map((id) => `<div class="pt-bal"><i style="background:${ASSETS[id].color}"></i><b class="num">${fmtAmt(id, Wallet.balance(id))}</b></div>`).join('')}` });
        const ex = h('button.btn', { html: icon('coin') + 'Get coins' }); ex.onclick = () => OS.launch('exchange', { tab: 'convert' }); head.append(ex);
        page.append(head);
        const card = (sk, big) => {
          const own = Skins.owns(sk.id), eq = Vehicle.paint.skin === sk.id, R = RARITY[sk.rarity];
          const c = h('div.pt-card' + (big ? '.big' : '') + (own ? '.owned' : ''), { style: { '--c1': R.c1, '--c2': R.c2 } });
          c.append(h('div.pt-card-rays'), skinThumb(sk, big ? 600 : 300, big ? 300 : 170, true));
          c.append(h('div.pt-card-info', { html: `<small>${R.name.toUpperCase()} · ${esc(sk.series)}</small><b>${esc(sk.name)}</b><div class="pt-card-p">${own ? `<span class="pt-owned">${eq ? 'EQUIPPED' : 'OWNED'}</span>` : priceHTML(sk.price)}</div>` }));
          c.onclick = async () => { if (own) { equipSkin(sk); ctx.pop(); return; } if (await buyItem('skin', sk)) { draw_(); if (await dialog({ title: `${sk.name} unlocked`, body: 'Equip it now?', icon: 'star', buttons: [{ id: 'l', label: 'Later' }, { id: 'e', label: 'Equip', primary: true }] }) === 'e') { equipSkin(sk); ctx.pop(); } } };
          return c;
        };
        page.append(h('div.pt-shop-sec', 'Featured'), h('div.pt-shop-feat', ...rot.featured.map((sk) => card(sk, true))));
        page.append(h('div.pt-shop-sec', 'Daily'), h('div.pt-shop-grid', ...rot.daily.map((sk) => card(sk))));
        page.append(h('div.pt-shop-sec', 'Premium paints'));
        const pg = h('div.pt-shop-paints');
        for (const pp of PAINTS) {
          const own = Skins.ownsPaint(pp.id);
          const c = h('div.pt-pp' + (own ? '.owned' : ''), { html: `<i class="fin-${pp.finish}" style="--c:${pp.hex}"></i><b>${esc(pp.name)}</b><small>${pp.finish}</small><div>${own ? '<span class="pt-owned">OWNED</span>' : priceHTML(pp.price)}</div>` });
          c.onclick = async () => { if (own) return toast('Find it in Paint library → Premium'); if (await buyItem('paint', pp)) { draw_(); renderPremium(); } };
          pg.append(c);
        }
        page.append(pg);
        page.append(h('div.pt-shop-sec', 'All skins'), h('div.pt-shop-grid', ...SKINS.map((sk) => card(sk))));
      };
      draw_();
      const off = Wallet.on('change', () => page.isConnected && draw_());
      ctx.push('Skin Shop', page, { onPop: () => { off(); renderLeft(); } });
    }
    const premiumRow = h('div.pt-swatches.pt-premium');
    function renderPremium() {
      premiumRow.innerHTML = '';
      for (const pp of PAINTS) {
        const own = Skins.ownsPaint(pp.id);
        const sw = h('div.swatch' + (own ? '' : '.locked'), { style: { background: pp.hex }, title: pp.name, html: own ? '' : icon('lock') });
        sw.onclick = async () => {
          if (!own) { if (await buyItem('paint', pp)) renderPremium(); return; }
          hsv = rgbToHsv(...hexToRgb(pp.hex)); setTarget(pp.hex, true); if (mode !== 'brush') { paint.finish = pp.finish; renderRight(); } drawPicker(); Sound.tick(); toast(pp.name);
        };
        premiumRow.append(sw);
      }
    }
    right.insertBefore(premiumRow, right.children[6]);
    right.insertBefore(h('div.cap', 'Premium paints'), premiumRow);
    renderPremium();
    ctx.own(Wallet.on('change', () => renderPremium()));

    renderTools(); renderLeft(); renderRight(); renderRecent();
    loadStrokes(paint.strokes);
    setTimeout(() => { syncPicker(); draw(); }, 30);
    return {
      onResume() { setTimeout(() => { drawPicker(); draw(); }, 30); },
      onIntent(i) { if (i?.shop) setTimeout(() => openShop(), 60); if (i?.skins) { mode = 'skins'; modeTabs.set('skins'); renderLeft(); } },
      onBack() { if (mode !== 'zones') { mode = 'zones'; modeTabs.set('zones'); renderLeft(); syncPicker(); draw(); return true; } return false; },
    };
  },
});
