// Glimmer Legends 3D — real-time 3D renderer for the platformer (gameplay stays on one plane, like
// Rayman Legends; everything you see is a lit 3D model on a WebGL2 forward renderer, js/gfx/gl3d.js).
//   • terrain: soil blocks with strata + embedded rocks, rounded grass caps with a scalloped lip that
//     hangs over the front edge, wind-swept grass blades and flowers, plank bridges, thorn brambles, roots
//   • backdrop: rolling 3D hills at real depths with trees, giant mushrooms, ferns, ruins, crystals,
//     lanterns, floating islands and cloud banks (aerial perspective from distance fog)
//   • characters: Pip (limbless hero: hoodie, big nose, helicopter hair, floating gloves & sneakers,
//     trailing scarf), toads, buzzers, thornbacks, Lums, Teensies in cages, trophies — all with ink outlines
//   • lighting: sun + soft shadow map, sky/ground ambient, rim light; camera fly-in, look-ahead yaw and
//     a victory orbit; adaptive quality tiers (resolution / shadow map size)
// C++ port: identical scene graph — static chunk meshes, per-draw model matrices, one particle buffer.
import { GL3D, MeshBuilder, Geo, M4, rgb, mixc, mulc, css } from '../gfx/gl3d.js';
import { Display } from '../core/util.js';

const ZF = 64, ZB = -200, CAP = 16, OVER = 9, FOV = (30 * Math.PI) / 180;
const INK = rgb('#1d1233');
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => t * t * (3 - 2 * t);
const h2 = (x, y, s = 0) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
const n2 = (x, y, s = 0) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); const a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
const rng = (seed) => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
/** Local transform helper: clone m, translate, (optional) scale. */
const X = (m, x, y, z, sx = 1, sy = sx, sz = sx) => M4.S(M4.T(M4.clone(m), x, y, z), sx, sy, sz);
/** Rotate so the local +Y axis points along d. */
const orientY = (m, d) => { const l = Math.hypot(d[0], d[1], d[2]) || 1; return M4.RX(M4.RY(m, Math.atan2(d[0] / l, d[2] / l)), Math.acos(clamp(d[1] / l, -1, 1))); };
/** Grid surface from rows[a][b] = [x,y,z]; normals oriented toward ref. */
function gridGeo(rows, ref = [0, 0.4, 1]) {
  const nu = rows.length, nv = rows[0].length, p = [], n = [], idx = [];
  for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) {
    const P = rows[a][b], A0 = rows[Math.max(0, a - 1)][b], A1 = rows[Math.min(nu - 1, a + 1)][b], B0 = rows[a][Math.max(0, b - 1)], B1 = rows[a][Math.min(nv - 1, b + 1)];
    const ux = A1[0] - A0[0], uy = A1[1] - A0[1], uz = A1[2] - A0[2], vx = B1[0] - B0[0], vy = B1[1] - B0[1], vz = B1[2] - B0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (nx * ref[0] + ny * ref[1] + nz * ref[2] < 0) { nx = -nx; ny = -ny; nz = -nz; }
    p.push(P[0], P[1], P[2]); n.push(nx, ny, nz);
  }
  for (let a = 0; a < nu - 1; a++) for (let b = 0; b < nv - 1; b++) { const q = a * nv + b; idx.push(q, q + nv, q + 1, q + 1, q + nv, q + nv + 1); }
  return Geo.raw(p, n, idx);
}
const CAP_PROF = [[0, 1], [0.32, 0.96], [0.6, 0.84], [0.82, 0.62], [0.97, 0.3], [1, 0.08], [0.9, -0.04], [0.5, -0.08], [0, -0.08]];
const HEART = (() => { const pts = []; for (let k = 0; k < 44; k++) { const t = (k / 44) * Math.PI * 2; pts.push([16 * Math.sin(t) ** 3 * 1.25, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 1.25]); } return pts; })();

export function createGlimmerScene(canvas, K) {
  const { T, ROWS, VIS, BIOMES, fbm, G0, SIZES_H } = K;
  const R = new GL3D(canvas);
  if (!R.ok) return null;
  const D = (VIS * T * 0.5) / Math.tan(FOV / 2);   // camera distance that frames VIS rows on the play plane
  const S = Geo.sphere(18, 12), SL = Geo.sphere(10, 7), OCT = Geo.sphere(4, 2);
  const mk = (fn) => { const b = new MeshBuilder(); fn(b); return R.mesh(b); };
  const I = () => M4.I();

  /* ------------------------------ fixed models ------------------------------ */
  const W1 = [1, 1, 1], DARK = rgb('#22122e');
  const M = {
    torso: mk((b) => {
      const pur = rgb('#7d4be0'), pd = rgb('#5d33b8');
      b.add(S, X(I(), 0, 0, 0, 18, 20, 16), (x, y, z, nx, ny) => mixc(pd, pur, clamp(ny * 0.5 + 0.7, 0, 1)));
      b.add(Geo.torus(10, 4.2, 18, 8), X(I(), 0, 16, -1, 1, 0.8, 1), pd);                                  // hood rim
      b.add(S, X(I(), 0, -9, 12.5, 10, 5, 3.5), pd);                                                      // pocket
      b.add(S, X(I(), 0, 4, 14.6, 6.8, 6.8, 2.2), W1); b.add(S, X(I(), 0, 4, 16.4, 3.2, 3.2, 1), pur);  // emblem
    }),
    head: mk((b) => {
      const skin = rgb('#ffdcb8');
      b.add(S, X(I(), 0, 0, 0, 20, 20, 19), (x, y, z, nx, ny) => mulc(skin, 0.94 + ny * 0.06));
      b.add(S, X(I(), 0, -4, 18, 9.5, 7.8, 9.5), rgb('#ffb48a'));                                          // nose
      b.add(S, X(I(), 0, -12.5, 16, 5.5, 1.7, 1.8), rgb('#5a1630'));                                       // smile
      for (const s of [-1, 1]) b.add(SL, X(I(), s * 11.5, -6, 14, 4, 3, 2), rgb('#ffa898'));              // cheeks
    }),
    eyes: mk((b) => { for (const s of [-1, 1]) { b.add(S, X(I(), s * 6.6, 0, 15.2, 5.6, 8.2, 4.4), W1); b.add(SL, X(I(), s * 6.6 + 0.8, -0.5, 19.2, 2.8, 3.1, 1.6), DARK); b.add(SL, X(I(), s * 6.6 - 0.4, 1.8, 20.2, 1, 1, 0.6), W1, -1); } }),
    hair: mk((b) => {
      const o = rgb('#ffa62b'), od = rgb('#e8811a'), cf = (x, y, z, nx, ny) => mixc(od, o, clamp(ny * 0.5 + 0.6, 0, 1));
      b.add(Geo.tube([[0, 13, -2], [-2, 26, -6], [-9, 36, -11], [-19, 40, -15], [-27, 36, -17]], (t) => 7.5 * (1 - t) + 1.4, 8), null, cf);
      b.add(Geo.tube([[3, 14, 1], [6, 28, -1], [3, 39, -5], [-6, 45, -7]], (t) => 6 * (1 - t) + 1.2, 8), null, cf);
      b.add(Geo.tube([[-4, 15, 2], [-10, 25, 4], [-17, 28, 2]], (t) => 4.5 * (1 - t) + 1, 7), null, cf);
    }),
    heli: mk((b) => { const o = rgb('#ffa62b'); for (const s of [-1, 1]) b.add(S, X(I(), s * 15, 0, 0, 16, 2.6, 6.5), o); b.add(SL, X(I(), 0, -2, 0, 6, 6, 6), rgb('#ff8c1a')); }),
    glove: mk((b) => {
      const g = W1, gs = rgb('#e8e2f2');
      b.add(S, X(I(), 0, 0, 0, 10.5, 9.5, 9.5), (x, y, z, nx, ny) => mixc(gs, g, clamp(ny * 0.5 + 0.6, 0, 1)));
      b.add(SL, X(I(), 3, 5, 7, 4.5, 4, 4), g);
      b.add(Geo.torus(7.2, 2.7, 16, 7), M4.RZ(X(I(), -8.5, 0, 0), Math.PI / 2), rgb('#ff3b4e'));
    }),
    shoe: mk((b) => {
      b.add(S, X(I(), 3, 0, 0, 13.5, 7.8, 9.5), rgb('#ffcf33'));
      b.add(S, X(I(), 3, -5.2, 0, 14, 3, 10), rgb('#ffffff'));
      b.add(S, X(I(), 11.5, -0.5, 0, 5.2, 5.4, 7.6), rgb('#fff1b8'));
      b.add(SL, X(I(), 0, 6.5, 0, 6, 2, 5), rgb('#ff3b4e'));
    }),
    scarf: mk((b) => b.add(S, null, rgb('#ff3b4e'))),
    lum: mk((b) => {
      b.add(S, X(I(), 0, 0, 0, 10, 10, 10), rgb('#ffd23f'), -0.55);
      for (const s of [-1, 1]) b.add(SL, X(I(), s * 3.4, 0.8, 9.1, 1.7, 2.1, 1.2), DARK);
      b.add(SL, X(I(), -3.6, 4.2, 7.4, 2.6, 2.2, 1.6), W1, -1);
    }),
    lumRed: mk((b) => {
      b.add(S, X(I(), 0, 0, 0, 10, 10, 10), rgb('#ff3b5c'), -0.55);
      for (const s of [-1, 1]) b.add(SL, X(I(), s * 3.4, 0.8, 9.1, 1.7, 2.1, 1.2), DARK);
      b.add(SL, X(I(), -3.6, 4.2, 7.4, 2.6, 2.2, 1.6), W1, -1);
      for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; b.add(Geo.cyl(0, 2.6, 7, 6), X(I(), Math.cos(a) * 5, 8.5, Math.sin(a) * 5), rgb('#ffd23f'), -0.4); }
      b.add(Geo.cyl(5.8, 5.8, 3, 12, false), X(I(), 0, 8, 0), rgb('#ffd23f'), -0.4);
    }),
    lumWing: mk((b) => b.add(S, X(I(), 9, 0, 0, 9, 3.8, 1.2), W1, -0.5)),
    toad: mk((b) => {
      const red = rgb('#c0392b'), rd = rgb('#8e2318');
      b.add(S, X(I(), 0, 30, 0, 28, 25, 24), (x, y, z, nx, ny) => mixc(rd, red, clamp(ny * 0.5 + 0.65, 0, 1)));
      b.add(S, X(I(), 0, 23, 12, 18, 15, 13.5), rgb('#ff8a7a'));
      for (const [wx, wy, wz] of [[-14, 46, -8], [8, 50, -14], [16, 40, -12]]) b.add(SL, X(I(), wx, wy, wz, 4, 3, 4), rd);
      b.add(S, X(I(), 0, 31, 22.5, 11, 2.3, 2.4), DARK);
      b.add(Geo.cyl(0, 2.6, 6, 6), M4.RX(X(I(), 4.5, 30, 23.5), Math.PI), W1);
      for (const s of [-1, 1]) { b.add(S, X(I(), s * 10, 52, 8, 10, 10, 9), W1); b.add(SL, X(I(), s * 10 + s * 0.6, 51, 16.8, 4.6, 4.8, 2.4), DARK); b.add(S, X(I(), s * 10, 57, 9, 10.6, 5.5, 9.6), red); }
    }),
    toadFoot: mk((b) => b.add(S, X(I(), 0, 0, 0, 10, 6, 8.5), rgb('#3b1a6e'))),
    flyer: mk((b) => {
      const o = rgb('#ffb02e');
      b.add(S, X(I(), 0, 0, 0, 22, 18, 18), (x, y, z, nx, ny) => mixc(rgb('#e08a12'), o, clamp(ny * 0.5 + 0.6, 0, 1)));
      for (const [sx, rr] of [[-7, 16.6], [6, 17.2]]) b.add(Geo.torus(rr, 3, 24, 6), M4.RZ(X(I(), sx, 0, 0), Math.PI / 2), DARK, 0);
      for (const s of [-1, 1]) { b.add(S, X(I(), s * 8, 4, 13.5, 7, 7.5, 5), W1); b.add(SL, X(I(), s * 8 + s * 0.5, 3.5, 18.2, 3, 3.2, 1.6), DARK); }
      b.add(Geo.cyl(0, 4.5, 13, 8), M4.RZ(X(I(), -20, -2, 0), Math.PI / 2), DARK);
      for (const s of [-1, 1]) b.add(Geo.tube([[s * 4, 16, 6], [s * 8, 26, 10], [s * 13, 30, 8]], 1.1, 5), null, DARK);
      for (const s of [-1, 1]) b.add(SL, X(I(), s * 13, 30, 8, 2.6), rgb('#ff5a8a'));
    }),
    wing: mk((b) => b.add(S, X(I(), 19, 0, 0, 20, 9, 1.4), rgb('#dff3ff'))),
    spiky: mk((b) => {
      const g = rgb('#4caf50'), gd = rgb('#2e7d32');
      b.add(S, X(I(), 0, 22, 0, 32, 26, 28), (x, y, z, nx, ny) => mixc(gd, g, clamp(ny * 0.5 + 0.6, 0, 1)));
      b.add(S, X(I(), 0, 14, 10, 24, 14, 18), rgb('#a5d66b'));
      for (let k = 0; k < 13; k++) {
        const a = -Math.PI * 0.95 + (k / 12) * Math.PI * 0.9 * 2, el = 0.35 + (k % 3) * 0.32;
        const d = [Math.cos(a) * Math.cos(el), Math.sin(el) + 0.25, Math.sin(a) * Math.cos(el) - 0.35];
        if (d[2] > 0.55) continue;
        const l = Math.hypot(...d), u = d.map((c) => c / l);
        b.add(Geo.cyl(0, 6.5, 22, 8), orientY(X(I(), u[0] * 28, 22 + u[1] * 22, u[2] * 24), u), rgb('#eef2f6'));
      }
      for (const s of [-1, 1]) { b.add(S, X(I(), s * 11, 30, 23, 7.2, 7.2, 4.6), rgb('#ffeb3b'), -0.15); b.add(SL, X(I(), s * 11, 30, 27.2, 1.8, 5.2, 1.2), DARK); }
      b.add(S, X(I(), 0, 20, 26, 9, 2, 2), DARK);
    }),
    bubble: mk((b) => b.add(S, null, W1)),
    teensy: mk((b) => {
      b.add(S, X(I(), 0, 18, 0, 14, 17, 12), rgb('#4fa3ff'));
      b.add(S, X(I(), 0, 44, 0, 17, 15, 15), rgb('#7fc0ff'));
      b.add(S, X(I(), 0, 40, 14, 8.5, 7, 7.5), rgb('#ff9ec0'));
      for (const s of [-1, 1]) { b.add(SL, X(I(), s * 5.5, 49, 12.5, 4.5, 5, 3), W1); b.add(SL, X(I(), s * 5.5 + 0.5, 48.6, 15.4, 2, 2.2, 1), DARK); }
      const gold = rgb('#ffd23f'); b.add(Geo.cyl(9, 9, 4, 14, false), X(I(), 0, 56, 0), gold, -0.25);
      for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; b.add(Geo.cyl(0, 3, 9, 6), X(I(), Math.cos(a) * 8, 59, Math.sin(a) * 8), gold, -0.25); }
    }),
    hand: mk((b) => b.add(S, X(I(), 0, 0, 0, 6, 6, 6), W1)),
    cage: mk((b) => {
      const post = rgb('#8a5a2c'), slab = rgb('#c98a4b'), sd = rgb('#9a6634');
      const sl = (x, y, z, nx, ny) => mixc(sd, slab, clamp(ny * 0.5 + 0.6, 0, 1));
      b.add(Geo.rbox(96, 14, 96, 5), X(I(), 0, 7, 0), sl); b.add(Geo.rbox(100, 18, 100, 6), X(I(), 0, 103, 0), sl);
      const P = [[-40, 40], [-20, 40], [0, 40], [20, 40], [40, 40], [-40, -40], [-20, -40], [0, -40], [20, -40], [40, -40], [-40, -20], [-40, 0], [-40, 20], [40, -20], [40, 0], [40, 20]];
      for (const [px, pz] of P) b.add(Geo.cyl(4, 4.4, 88, 8, false), X(I(), px, 13, pz), post);
      for (const y of [40, 72]) for (const z of [40, -40]) b.add(Geo.cyl(2.2, 2.2, 82, 6, false), M4.RZ(X(I(), 41, y, z), Math.PI / 2), sd);
      b.add(OCT, X(I(), 0, 103, 50, 9, 13, 6), rgb('#9b5cff'), -0.45);
      b.add(Geo.torus(6, 1.6, 12, 6), M4.RX(X(I(), 0, 103, 50.5), Math.PI / 2), rgb('#ffd23f'));
    }),
    stem: mk((b) => { const c = rgb('#f4ead2'); b.add(Geo.cyl(12, 15, 42, 14), null, (x, y, z, nx) => mulc(c, 0.9 + nx * 0.1)); b.add(Geo.torus(13, 3, 16, 6), X(I(), 0, 30, 0), rgb('#e6d6b0')); }),
    rope: mk((b) => b.add(Geo.cyl(1.7, 1.7, 1, 6, false), null, rgb('#5a3d26'))),
    heart: mk((b) => b.add(Geo.extrude(HEART, 14, 'heart'), null, rgb('#ff3b5c'))),
    post: mk((b) => { b.add(Geo.cyl(5, 6.5, 108, 10), null, rgb('#5a4030')); b.add(Geo.rbox(22, 8, 22, 3), X(I(), 0, 108, 0), rgb('#3d2a1e')); }),
    lantern: mk((b) => { b.add(Geo.rbox(30, 34, 30, 6), null, W1); b.add(Geo.cyl(0, 24, 16, 4), M4.RY(X(I(), 0, 17, 0), Math.PI / 4), mulc(W1, 0.7)); }),
    flame: mk((b) => b.add(S, X(I(), 0, 0, 0, 6, 10, 6), rgb('#fff4c2'), -1)),
    pedestal: mk((b) => { b.add(Geo.rbox(112, 58, 112, 10), X(I(), 0, 29, 0), rgb('#6b4a8a')); b.add(Geo.rbox(118, 10, 118, 4), X(I(), 0, 50, 0), rgb('#8f6bb5')); }),
    trophy: mk((b) => {
      const gold = rgb('#ffcf4a');
      b.add(Geo.lathe([[0, 0], [28, 0], [28, 7], [14, 11], [9, 26], [10, 40], [24, 48], [40, 66], [47, 92], [48, 116], [44, 118], [41, 95], [32, 72], [0, 64]], 28, 'trophy'), null, gold);
      for (const s of [-1, 1]) b.add(Geo.torus(17, 4.2, 18, 7), M4.RX(X(I(), s * 44, 88, 0), Math.PI / 2), gold);
      b.add(OCT, X(I(), 0, 82, 40, 8, 11, 4), rgb('#ff3b5c'), -0.3);
    }),
    rays: mk((b) => { for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, a2 = a + 0.17; b.tri([0, 0, 0], [Math.cos(a) * 300, Math.sin(a) * 300, 0], [Math.cos(a2) * 300, Math.sin(a2) * 300, 0], [0, 0, 1], [1, 0.92, 0.55], [1, 0.85, 0.4], [1, 0.85, 0.4], -1, -1, -1); } }),
    column: mk((b) => b.add(Geo.cyl(1, 1, 1, 20, false), null, W1)),
  };

  /* ------------------------------ biome models ------------------------------ */
  let BM = null, bmFor = null;
  function biomeModels(B) {
    if (bmFor === B) return BM;
    if (BM) for (const k in BM) BM[k].dispose();
    const acc = B.accent.map(rgb), pl = B.plank.map(rgb);
    BM = {
      cap: mk((b) => {
        b.add(Geo.lathe(CAP_PROF, 24, 'cap'), M4.S(I(), 58, 32, 58), (x, y, z, nx, ny) => (ny < -0.2 ? rgb('#f4ead2') : mixc(mulc(acc[0], 0.75), acc[0], clamp(ny * 0.6 + 0.5, 0, 1))));
        for (let k = 0; k < 9; k++) { const a = k * 2.4, t = 0.25 + (k % 3) * 0.22, p = CAP_PROF[Math.round(1 + t * 4)]; const d = [Math.cos(a) * p[0], p[1] * 0.9 + 0.2, Math.sin(a) * p[0]]; b.add(SL, M4.S(orientY(X(I(), Math.cos(a) * p[0] * 57, p[1] * 31.5, Math.sin(a) * p[0] * 57), d), 7 - (k % 3), 2, 7 - (k % 3)), W1); }
      }),
      plank: mk((b) => {
        const w = T * 2.4;
        b.add(Geo.rbox(w, 22, 120, 6), X(I(), 0, -11, -10), (x, y, z, nx, ny) => mixc(pl[1], pl[0], ny > 0.5 ? 1 : 0.55 + 0.25 * Math.sin(z * 0.3)));
        for (const s of [-1, 1]) for (const z of [-50, 30]) b.add(SL, X(I(), s * (w / 2 - 14), 0.5, z, 3.4, 1.5, 3.4), DARK);
      }),
    };
    bmFor = B; return BM;
  }

  /* ------------------------------ level meshes ------------------------------ */
  let chunks = [], back = [], LV = null;
  function disposeAll(list) { for (const c of list) c.mesh?.dispose(); }
  function buildLevel(L) {
    const B = L.biome, Wd = L.W, YB = ROWS + 6;
    const soil = B.soil.map(rgb), grass = B.grass.map(rgb), pl = B.plank.map(rgb), thorn = B.thorn.map(rgb), acc = B.accent.map(rgb), trunk = B.trunk.map(rgb);
    const tl = (x, y) => (x < 0 || x >= Wd ? 0 : y >= ROWS ? (L.tiles[(ROWS - 1) * Wd + x] === 1 ? 1 : 0) : y < 0 ? 0 : L.tiles[y * Wd + x]);
    const Sd = (x, y) => tl(x, y) === 1;
    const CH = 14, nCh = Math.ceil(Wd / CH);
    const cs = Array.from({ length: nCh }, () => ({ mb: new MeshBuilder(), x0: Infinity, x1: -Infinity }));
    const put = (wx0, wx1) => { const c = cs[clamp(Math.floor((wx0 + wx1) / 2 / (CH * T)), 0, nCh - 1)]; c.x0 = Math.min(c.x0, wx0); c.x1 = Math.max(c.x1, wx1); return c.mb; };
    const runTop = new Int16Array(Wd * YB);
    for (let x = 0; x < Wd; x++) { let top = -1; for (let y = 0; y < YB; y++) { if (Sd(x, y)) { if (top < 0) top = y; runTop[y * Wd + x] = top; } else top = -1; } }
    const soilCol = (wx, wy) => {
      const tx = clamp(Math.floor(wx / T), 0, Wd - 1), ty = clamp(Math.floor(-wy / T - 1e-4), 0, YB - 1);
      const top = Sd(tx, ty) ? runTop[ty * Wd + tx] : ty, dep = -wy / T - top;
      let c = mixc(soil[0], soil[1], clamp(dep * 0.2, 0, 0.72));
      const band = Math.sin(dep * 2.7 + n2(wx * 0.004, wy * 0.004) * 5);
      if (band > 0.7) c = mixc(c, soil[2], 0.32 * (band - 0.7) / 0.3 + 0.12);
      return mulc(c, 0.88 + n2(wx * 0.025, wy * 0.025, 3) * 0.22);
    };
    const rk = rng(L.n * 977 + 13), hs = (a, b) => h2(a, b, L.n);
    // soil: front faces per horizontal run
    for (let y = 0; y < YB; y++) {
      let x = 0;
      while (x < Wd) {
        if (!Sd(x, y)) { x++; continue; }
        let x1 = x; while (x1 < Wd && Sd(x1, y)) x1++;
        const rows = [];
        for (let k = 0; k <= (x1 - x) * 2; k++) { const wx = x * T + (k * T) / 2, col = []; for (let j = 0; j <= 2; j++) { const wy = -(y * T + (j * T) / 2); col.push([wx, wy, ZF + (n2(wx * 0.05, wy * 0.05, 7) - 0.5) * 4]); } rows.push(col); }
        put(x * T, x1 * T).add(gridGeo(rows, [0, 0, 1]), null, (wx, wy) => soilCol(wx, wy));
        x = x1;
      }
    }
    // side walls (vertical runs) and ceilings
    for (let x = 0; x < Wd; x++) for (const d of [-1, 1]) {
      let y = 0;
      while (y < YB) {
        if (!(Sd(x, y) && !Sd(x + d, y))) { y++; continue; }
        let y1 = y; while (y1 < YB && Sd(x, y1) && !Sd(x + d, y1)) y1++;
        const fx = (d < 0 ? x : x + 1) * T, rows = [];
        for (let k = 0; k <= 4; k++) { const z = ZF - ((ZF - ZB) * k) / 4, col = []; for (let j = y; j <= y1; j++) col.push([fx, -j * T, z]); rows.push(col); }
        put(fx - 1, fx + 1).add(gridGeo(rows, [d, 0, 0]), null, (wx, wy, wz) => mulc(soilCol(fx - d * 2, wy), 1.12 - ((ZF - wz) / (ZF - ZB)) * 0.2));
        y = y1;
      }
    }
    for (let y = 0; y < YB - 1; y++) {
      let x = 0;
      while (x < Wd) {
        if (!(Sd(x, y) && !Sd(x, y + 1))) { x++; continue; }
        let x1 = x; while (x1 < Wd && Sd(x1, y) && !Sd(x1, y + 1)) x1++;
        const Y = -(y + 1) * T, rows = [];
        for (let k = 0; k <= x1 - x; k++) rows.push([[(x + k) * T, Y, ZF], [(x + k) * T, Y, ZB]]);
        put(x * T, x1 * T).add(gridGeo(rows, [0, -1, 0]), null, mulc(soil[1], 0.62));
        x = x1;
      }
    }
    // embedded rocks on the soil face
    for (let y = 0; y < YB; y++) for (let x = 0; x < Wd; x++) {
      if (!Sd(x, y) || !Sd(x, y - 1) || hs(x, y * 7 + 3) > 0.24) continue;
      const r = 8 + hs(x, y + 9) * 13, cx = x * T + 10 + hs(x, y + 2) * (T - 20), cy = -(y * T + 10 + hs(x + 5, y) * (T - 20));
      const g = Geo.ico(1, 0.3, (x * 7 + y) % 6, true), base = mixc(soil[2], [0.64, 0.6, 0.58], 0.5), j = 0.85 + hs(x, y + 4) * 0.25;
      put(cx - r, cx + r).add(g, M4.RZ(X(I(), cx, cy, ZF + 1, r * 1.25, r, r * 0.75), hs(x, y) * 3), (wx, wy, wz, nx, ny) => mulc(base, j * (0.82 + ny * 0.22)));
    }
    // grass caps, lips, blades, flowers, roots
    for (let y = 0; y < ROWS; y++) {
      let x = 0;
      while (x < Wd) {
        const surf = (q) => Sd(q, y) && tl(q, y - 1) !== 1 && tl(q, y - 1) !== 3;
        if (!surf(x)) { x++; continue; }
        let x1 = x; while (x1 < Wd && surf(x1)) x1++;
        const oL = Sd(x - 1, y) ? 0 : OVER, oR = Sd(x1, y) ? 0 : OVER;
        const X0 = x * T - oL, X1 = x1 * T + oR, Yt = -y * T, len = X1 - X0;
        const mb = put(X0, X1);
        const capG = Geo.rbox(len, CAP, ZF - ZB + OVER, 7, 30, false);
        mb.add(capG, X(I(), (X0 + X1) / 2, Yt + 2 - CAP / 2, (ZF + OVER + ZB) / 2), (wx, wy, wz, nx, ny) => {
          if (ny > 0.55) return mulc(mixc(grass[0], grass[2], n2(wx * 0.012, wz * 0.012, 5) * 0.55), 0.9 + n2(wx * 0.06, wz * 0.06, 2) * 0.18);
          return mixc(mulc(grass[1], 0.85), grass[0], clamp(ny + 0.35, 0, 1) * 0.6);
        });
        // scalloped lip hanging over the front edge
        const rows = []; const zf = ZF + OVER - 1;
        for (let wx = X0 + 5; wx <= X1 - 5 + 0.01; wx += 6) {
          const drop = 7 + 13 * Math.abs(Math.sin(wx * 0.15 + hs(Math.floor(wx / 23), y) * 3)) ** 0.7 + hs(Math.floor(wx / 6), y + 1) * 5;
          rows.push([[wx, Yt - CAP * 0.35, zf], [wx, Yt - CAP - drop * 0.45, zf + 3.5], [wx, Yt - CAP - drop, zf + 1.5]]);
        }
        if (rows.length > 1) mb.add(gridGeo(rows, [0, -0.25, 1]), null, (wx, wy) => mixc(mulc(grass[1], 0.72), grass[1], clamp((wy - (Yt - CAP - 20)) / 26, 0, 1)));
        // blades & flowers on top
        for (let tx = x; tx < x1; tx++) {
          for (let k = 0; k < 10; k++) {
            const bx = tx * T + hs(tx * 13 + k, y) * T, bz = ZB + 14 + hs(tx + k * 7, y + 2) * (ZF + OVER - ZB - 18), front = bz > ZF - 40 ? 1.25 : 1;
            for (let s = 0; s < 3; s++) {
              const th = hs(tx * 3 + k, s + y) * Math.PI * 2, hh = (12 + hs(tx + s, k + y) * 18) * front, lx = Math.cos(th) * 3.6, lz = Math.sin(th) * 3.6, le = (hs(k, tx + s) - 0.5) * 12;
              const a = [bx - lx, Yt + 1, bz - lz], c = [bx + lx, Yt + 1, bz + lz], tip = [bx + le, Yt + hh, bz + (hs(s, tx) - 0.5) * 8];
              mb.tri(a, c, tip, [0, 0.35, 0.94], grass[1], grass[1], mixc(grass[2], grass[0], hs(tx, k) * 0.5), 0, 0, 1);
            }
          }
          if (hs(tx, y * 3 + 1) > 0.8) {                                                                   // flower
            const fx = tx * T + T * hs(tx, 5), fz = ZB + 40 + hs(tx, 7) * (ZF - ZB - 50), ft = Yt + 24 + hs(tx, 9) * 10, col = acc[Math.floor(hs(tx, 2) * 4)];
            const sw = (lx, ly, lz, wx, wy) => clamp((wy - Yt) / 34, 0, 1);
            mb.add(Geo.tube([[fx, Yt, fz], [fx + 2, Yt + 12, fz + 1], [fx + 1, ft, fz]], 1.4, 5), null, grass[1], sw);
            for (let p = 0; p < 5; p++) { const a = (p / 5) * Math.PI * 2; mb.add(SL, X(I(), fx + 1 + Math.cos(a) * 5.5, ft + Math.sin(a) * 5.5, fz + 1, 4.4, 4.4, 2), col, sw); }
            mb.add(SL, X(I(), fx + 1, ft, fz + 3, 3.2, 3.2, 2), rgb('#ffd23f'), sw);
          } else if (hs(tx, y * 5 + 4) > 0.9) {                                                          // tiny mushroom
            const fx = tx * T + T * hs(tx, 15), fz = ZB + 40 + hs(tx, 17) * (ZF - ZB - 60);
            mb.add(Geo.cyl(2.6, 3.2, 9, 8), X(I(), fx, Yt, fz), rgb('#f4ead2'));
            mb.add(Geo.lathe(CAP_PROF, 14, 'cap14'), X(I(), fx, Yt + 9, fz, 9, 6, 9), acc[0]);
          }
        }
        // roots dangling at exposed ends
        for (const [ex, ed] of [[X0 + 4, -1], [X1 - 4, 1]]) {
          if ((ed < 0 ? oL : oR) === 0 || hs(ex, y) < 0.35) continue;
          const lenR = 30 + hs(ex, y + 1) * 60;
          mb.add(Geo.tube([[ex, Yt - CAP + 2, ZF], [ex + ed * 6, Yt - CAP - lenR * 0.5, ZF + 6], [ex + ed * 2, Yt - CAP - lenR, ZF + 3]], (t) => 3.4 - t * 2.6, 6), null, mixc(trunk[0], soil[2], 0.3));
        }
        x = x1;
      }
    }
    // planks (one-way)
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < Wd; x++) {
      if (tl(x, y) !== 2) continue;
      const cx = x * T + T / 2, Y = -y * T, mb = put(cx - T / 2, cx + T / 2), rot = (hs(x, y) - 0.5) * 0.05;
      mb.add(Geo.rbox(T - 3, 15, 112, 4, 28), M4.RZ(X(I(), cx, Y - 7.5, -24), rot), (wx, wy, wz, nx, ny) => mixc(pl[1], pl[0], ny > 0.5 ? 0.92 + 0.08 * Math.sin(wz * 0.4) : 0.45 + 0.25 * Math.sin(wz * 0.35 + x)));
      for (const s of [-1, 1]) mb.add(SL, X(I(), cx + s * 22, Y - 3, 30, 2.4, 2.4, 1.4), DARK);
    }
    // brambles
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < Wd; x++) {
      if (tl(x, y) !== 3) continue;
      const yb = -(y + 1) * T, mb = put(x * T, (x + 1) * T);
      mb.add(Geo.rbox(T + 2, T * 0.45, ZF - ZB, 3, 30), X(I(), x * T + T / 2, yb + T * 0.225, (ZF + ZB) / 2), mulc(soil[1], 0.8));
      for (let k = 0; k < 3; k++) {
        const z0 = ZB + 40 + (k * (ZF - ZB - 60)) / 2, path = [];
        for (let s = 0; s <= 8; s++) { const px = x * T - 6 + ((T + 12) * s) / 8; path.push([px, yb + T * 0.5 + Math.sin(px * 0.09 + k * 2) * 12 + 6, z0 + Math.cos(px * 0.05 + k) * 10]); }
        mb.add(Geo.tube(path, 5, 7), null, (wx, wy, wz, nx, ny) => mixc(mulc(thorn[0], 0.7), thorn[0], clamp(ny * 0.5 + 0.6, 0, 1)));
        for (let s = 1; s < 8; s++) {
          const p = path[s], a = rk() * Math.PI * 2, d = [Math.cos(a) * 0.7, 0.6 + rk() * 0.6, Math.sin(a) * 0.7];
          mb.add(Geo.cyl(0, 3.6, 13, 6), orientY(X(I(), p[0], p[1], p[2]), d), thorn[1]);
        }
      }
    }
    return cs.filter((c) => !c.mb.empty).map((c) => ({ mesh: R.mesh(c.mb), x0: c.x0, x1: c.x1, z: 0, cast: true }));
  }

  /* -------------------------------- backdrop -------------------------------- */
  const PROPS = {
    tree(b, m, P, r) {
      const tc = P.trunk[0], td = P.trunk[1], bend = (r() - 0.5) * 90, path = [];
      for (let k = 0; k <= 6; k++) { const t = k / 6; path.push([Math.sin(t * 1.6) * bend * t, t * 620, Math.cos(t * 2) * 10 * t]); }
      b.add(Geo.tube(path, (t) => 50 - t * 26, 9), m, (x, y, z, nx) => mixc(td, tc, 0.5 + 0.5 * nx));
      for (let k = 0; k < 3; k++) { const a = k * 2.1 + r(); b.add(Geo.tube([[0, 40, 0], [Math.cos(a) * 55, 10, Math.sin(a) * 45], [Math.cos(a) * 92, -8, Math.sin(a) * 76]], (t) => 22 - t * 17, 6), m, td); }
      const top = path[6], blobs = [[0, 720, 0, 250], [-160, 650, -30, 190], [170, 660, 20, 200], [-70, 850, -20, 205], [95, 840, 40, 185], [10, 580, 100, 150], [30, 930, -60, 150]];
      blobs.forEach(([bx, by, bz, rr], k) => {
        const rad = rr * (0.85 + r() * 0.3);
        b.add(Geo.ico(1, 0.16, k % 4, false), X(m, top[0] * 0.7 + bx, by, bz, rad * 1.12, rad, rad), (x, y, z, nx, ny) => { const t = clamp(ny * 0.5 + 0.5, 0, 1); return mixc(P.canopy[0], mixc(P.canopy[1], P.canopy[2], t * t), t); }, 0.15);
      });
    },
    mush(b, m, P, r) {
      const cream = [0.96, 0.92, 0.82], cap = P.accent[r() < 0.5 ? 0 : 3];
      b.add(Geo.cyl(36, 50, 250, 12), m, (x, y, z, nx) => mulc(cream, 0.85 + nx * 0.12));
      b.add(Geo.lathe(CAP_PROF, 20, 'cap20'), X(m, 0, 245, 0, 205, 150, 205), (x, y, z, nx, ny) => (ny < -0.3 ? cream : mixc(mulc(cap, 0.75), cap, clamp(ny * 0.6 + 0.5, 0, 1))));
      for (let k = 0; k < 7; k++) { const a = k * 2.3 + r(), p = CAP_PROF[1 + (k % 3)]; b.add(SL, M4.S(orientY(X(m, Math.cos(a) * p[0] * 200, 245 + p[1] * 148, Math.sin(a) * p[0] * 200), [Math.cos(a) * p[0], p[1] + 0.2, Math.sin(a) * p[0]]), 26, 8, 26), [1, 1, 1]); }
    },
    fern(b, m, P, r) {
      const n = 7 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + r() * 0.5, rows = [], ca = Math.cos(a), sa = Math.sin(a), len = 150 + r() * 50;
        for (let s = 0; s <= 6; s++) { const t = s / 6, w = 30 * (1 - t) + 4, cx = ca * len * t, cz = sa * len * t * 0.7, cy = 230 * Math.sin(t * Math.PI * 0.75) * (1 - t * 0.35); rows.push([[cx - sa * w, cy, cz + ca * w], [cx + sa * w, cy, cz - ca * w]]); }
        b.add(gridGeo(rows, [0, 1, 0.3]), m, (x, y, z, nx, ny) => mixc(P.canopy[0], P.canopy[2], clamp(ny * 0.5 + 0.3, 0, 1)), (lx, ly) => clamp(ly / 220, 0, 1) * 0.4);
      }
    },
    bush(b, m, P, r) { for (let k = 0; k < 4; k++) { const rad = 70 + r() * 45; b.add(Geo.ico(1, 0.18, k, false), X(m, (k - 1.5) * 70 + r() * 20, rad * 0.75, r() * 30, rad * 1.15, rad, rad), (x, y, z, nx, ny) => mixc(P.canopy[0], P.canopy[1], clamp(ny * 0.5 + 0.5, 0, 1)), 0.08); } },
    rock(b, m, P, r) { const c = mixc(P.soil[2], [0.62, 0.6, 0.6], 0.5); b.add(Geo.ico(1, 0.3, Math.floor(r() * 6), true), X(m, 0, 50, 0, 105, 80, 90), (x, y, z, nx, ny) => mulc(c, 0.75 + ny * 0.3)); },
    column(b, m, P, r) {
      const st = mixc(P.ridge, [0.82, 0.78, 0.88], 0.55), broken = r() < 0.45, hgt = broken ? 500 + r() * 300 : 920;
      const cf = (x, y, z, nx, ny) => mulc(st, 0.78 + ny * 0.12 + nx * 0.08);
      b.add(Geo.rbox(240, 60, 240, 10), X(m, 0, 30, 0), cf);
      b.add(Geo.cyl(80, 90, hgt, 14), X(m, 0, 60, 0), cf);
      if (!broken) b.add(Geo.rbox(250, 66, 250, 10), X(m, 0, 60 + hgt + 33, 0), cf);
      else b.add(Geo.rbox(150, 110, 150, 14), M4.RZ(X(m, 190, 55, 60), 0.5), cf);
      const path = []; for (let k = 0; k <= 24; k++) { const t = k / 24, a = t * Math.PI * 5; path.push([Math.cos(a) * 92, 60 + t * hgt * 0.8, Math.sin(a) * 92]); }
      b.add(Geo.tube(path, 9, 6), m, P.canopy[1], 0.05);
    },
    crystal(b, m, P, r) { for (let k = 0; k < 5; k++) { const c = P.accent[k % 2 ? 1 : 0]; const tilt = (r() - 0.5) * 0.9; b.add(OCT, M4.S(M4.RZ(X(m, (k - 2) * 46, 120, r() * 40), tilt), 44, 200 + r() * 140, 44), c, -0.55); } },
    lantern(b, m, P) { b.add(Geo.cyl(9, 13, 340, 8), m, [0.17, 0.13, 0.22]); b.add(Geo.rbox(60, 78, 60, 9), X(m, 0, 380, 0), [1, 0.82, 0.5], -1); b.add(Geo.cyl(0, 50, 46, 4), M4.RY(X(m, 0, 418, 0), Math.PI / 4), [0.17, 0.13, 0.22]); },
    island(b, m, P, r) {
      b.add(Geo.lathe([[0, -380], [70, -300], [150, -170], [205, -60], [225, 0], [0, 0]], 9, 'isle'), m, (x, y, z, nx, ny) => mulc(mixc(P.soil[0], P.soil[2], 0.3), 0.75 + nx * 0.15));
      b.add(Geo.cyl(228, 218, 28, 18), X(m, 0, -4, 0), (x, y, z, nx, ny) => (ny > 0.5 ? P.grass[0] : P.grass[1]));
      PROPS.tree(b, X(m, 20, 24, 0, 0.32), P, r);
    },
    cloud(b, m, P, r) { for (let k = 0; k < 6; k++) { const rad = 70 + r() * 75; b.add(S, X(m, (k - 2.5) * 70, rad * 0.4 + r() * 40, r() * 60, rad * 1.2, rad * 0.78, rad), [1, 1, 1], -0.22); } },
  };
  function buildBackdrop(L) {
    const B = L.biome, out = [];
    const pal = { canopy: B.canopy.map(rgb), trunk: B.trunk.map(rgb), accent: B.accent.map(rgb), soil: B.soil.map(rgb), grass: B.grass.map(rgb) };
    const fogTo = rgb(B.fog);
    B.ridges.forEach((Rg, li) => {
      const Z = -(Rg.z * 1.2) - 300, reach = (D + Math.abs(Z)) * 0.68 + 900, x0 = -reach, x1 = L.W * T + reach;
      const seed = li * 17 + B.name.length, top = (wx) => -(G0 + Rg.base - Rg.amp * fbm(wx * Rg.f, seed));
      const c0 = rgb(Rg.c[0]), c1 = rgb(Rg.c[1]);
      const P = { ...pal, ridge: c0 };
      const CHW = 3600, r = rng(seed * 31 + L.n);
      for (let cx = x0; cx < x1; cx += CHW) {
        const b = new MeshBuilder(), ex = Math.min(x1, cx + CHW);
        if (Rg.cloudy) {
          for (let wx = cx; wx < ex; wx += 230) { const yy = top(wx) + 40 + Math.sin(wx * 0.004) * 30; PROPS.cloud(b, X(I(), wx, yy, Z + (r() - 0.5) * 200, 1.3 + r() * 0.8), P, r); }
        } else {
          const step = Math.max(40, Math.abs(Z) / 42), rows = [];
          for (let wx = cx; wx <= ex + 0.01; wx += step) { const yT = top(wx); rows.push([[wx, yT - 2800, Z + 50], [wx, yT - 34, Z + 34], [wx, yT, Z], [wx, yT - 14, Z - 170], [wx, yT - 130, Z - 440]]); }
          const snowLine = -(G0 + Rg.base - Rg.amp * 0.55);
          b.add(gridGeo(rows, [0, 0.5, 1]), null, (x, y, z, nx, ny) => {
            const yT = top(x); let c = mixc(c0, c1, clamp((yT - y) / (Rg.amp * 0.6 + 400), 0, 1));
            if (ny > 0.55) c = mixc(c, mixc(c0, [1, 1, 1], 0.25), 0.35);
            if (Rg.snow && y > snowLine) c = mixc(c, [0.97, 0.98, 1], clamp((y - snowLine) / 160, 0, 0.85));
            return mixc(c, fogTo, Rg.fog * 0.35);
          });
          if (Rg.props) {
            for (let i = Math.floor(cx / Rg.gap); i <= Math.ceil(ex / Rg.gap); i++) {
              if (h2(i, li * 3, 1) < 0.28) continue;
              const type = Rg.props[Math.floor(h2(i, li + 9, 2) * Rg.props.length)];
              const wx = i * Rg.gap + (h2(i, li + 2, 3) - 0.5) * Rg.gap * 0.7; if (wx < cx || wx >= ex) continue;
              const k = (SIZES_H[type] * Rg.sc * (0.8 + h2(i, li + 5, 4) * 0.45)) / SIZES_H[type];
              const floatY = type === 'island' || type === 'cloud' ? 380 + h2(i, 33, 5) * 520 : 0;
              PROPS[type](b, M4.RY(X(I(), wx, top(wx) - 12 + floatY, Z - 40 - h2(i, li, 6) * 120, k), (h2(i, 7, 7) - 0.5) * 1.2), P, r);
            }
          }
        }
        if (!b.empty) out.push({ mesh: R.mesh(b), x0: cx - 600, x1: ex + 600, z: Z, cast: false, recv: false });
      }
    });
    // foreground ferns between the camera and the play plane (framing at the bottom edge)
    const fg = { ...pal, canopy: [rgb(B.fg[0]), rgb(B.fg[1]), mixc(rgb(B.fg[1]), pal.canopy[1], 0.4)] };
    const b = new MeshBuilder(), r = rng(L.n * 11 + 5);
    for (let wx = -400; wx < L.W * T + 400; wx += 1500) { if (r() < 0.5) continue; PROPS.fern(b, M4.RY(X(I(), wx + r() * 600, -(G0 + T * 3.4), 330 + r() * 60, 0.62 + r() * 0.22), r() * 3), fg, r); }
    if (!b.empty) out.push({ mesh: R.mesh(b), x0: -2000, x1: L.W * T + 2000, z: 400, cast: false, recv: false, fg: true });
    return out;
  }

  /* --------------------------------- camera -------------------------------- */
  const cam = { yaw: 0, yawV: 0, pitch: 0.17, pyaw: 0.95 };
  let tier = 0, lockTier = false, ema = 1 / 60, slow = 0, fast = 0;
  const TIERS = [{ ratio: 1.5, shadow: 2048 }, { ratio: 1.0, shadow: 1024 }, { ratio: 0.72, shadow: 0 }];
  let frameT = 0;
  const items = [], pBuf = new Float32Array(2048 * 9);

  function setLevel(L) {
    disposeAll(chunks); disposeAll(back);
    LV = L; biomeModels(L.biome);
    chunks = buildLevel(L); back = buildBackdrop(L);
    cam.yaw = -0.55; cam.pitch = 0.42;
  }

  /* --------------------------------- render -------------------------------- */
  function render(s) {
    const { P, L, t, dt, fists, parts, clear, intro, shake, kingT } = s;
    if (!LV || LV !== L) setLevel(L);
    // adaptive quality
    if (!lockTier && dt > 0) {
      ema = ema * 0.93 + Math.min(dt, 0.25) * 0.07; frameT += dt;
      if (frameT > 1.2) { if (ema > 1 / 38) { slow += dt; fast = 0; } else if (ema < 1 / 57) { fast += dt; slow = 0; } else { slow = fast = 0; } }
      if (slow > 1.2 && tier < 2) { tier++; slow = 0; frameT = 0.6; }
      if (fast > 5 && tier > 0) { tier--; fast = 0; frameT = 0.6; }
    }
    const Q = TIERS[tier];
    const w = canvas.offsetWidth || 1, hh = canvas.offsetHeight || 1, ratio = Math.min(Q.ratio, (window.devicePixelRatio || 1) * Display.scale);
    const B = L.biome;
    // camera: look-ahead yaw, fly-in at level start, orbit on stage clear
    const kIn = smooth(clamp(intro, 0, 1));
    let yawT = clamp(P.vx / 560, -1, 1) * 0.07, pitchT = 0.17, dist = D;
    yawT = yawT * kIn + (1 - kIn) * -0.6; pitchT += (1 - kIn) * 0.3; dist *= 1 - (1 - kIn) * 0.18;
    let tx = s.cam.x, ty = -s.cam.y;
    if (clear) { const k = smooth(clamp(clear.t / 2.2, 0, 1)); yawT += k * (0.6 + Math.sin(clear.t * 0.35) * 0.15); pitchT += k * 0.06; dist *= 1 - k * 0.25; tx += (P.x - tx) * k; ty += (-P.y + 70 - ty) * k; }
    const ease = Math.min(1, (dt || 0.016) * (intro < 1 ? 2.2 : 1.6));
    cam.yaw += (yawT - cam.yaw) * ease; cam.pitch += (pitchT - cam.pitch) * ease;
    const sh = shake > 0 ? shake * 16 : 0, sx = (Math.random() - 0.5) * sh, sy = (Math.random() - 0.5) * sh;
    const target = [tx + sx, ty + sy, 0];
    const eye = [target[0] + Math.sin(cam.yaw) * Math.cos(cam.pitch) * dist, target[1] + Math.sin(cam.pitch) * dist, Math.cos(cam.yaw) * Math.cos(cam.pitch) * dist];
    const tanH = Math.tan(FOV / 2) * (w / hh);
    const inView = (x0, x1, z, m = 300) => { const half = (dist + Math.max(0, -z)) * tanH * 1.12 + m + Math.abs(Math.sin(cam.yaw)) * (Math.abs(z) + dist) * 0.6; return x1 > target[0] - half && x0 < target[0] + half; };

    items.length = 0; let pn = 0, split = 0;
    const add = (mesh, m, o) => { const it = { mesh, m, cast: true }; if (o) Object.assign(it, o); items.push(it); return it; };
    const glows = [];   // [x,y,z,size,r,g,b,a,kind]
    const dot = (x, y, z, size, c, a, kind = 1) => { if (pn >= 2040) return; const o = pn * 9; pBuf[o] = x; pBuf[o + 1] = y; pBuf[o + 2] = z; pBuf[o + 3] = size; pBuf[o + 4] = c[0]; pBuf[o + 5] = c[1]; pBuf[o + 6] = c[2]; pBuf[o + 7] = a; pBuf[o + 8] = kind; pn++; };
    const glow = (x, y, z, size, c, a, kind = 0) => glows.push(x, y, z, size, c[0], c[1], c[2], a, kind);

    for (const c of chunks) if (inView(c.x0, c.x1, 0)) add(c.mesh, I(), { two: true });
    for (const c of back) if (inView(c.x0, c.x1, c.z)) add(c.mesh, I(), { cast: false, two: true, recv: c.recv });

    const OL = 1.7, vis = (x, m = 260) => Math.abs(x - target[0]) < (dist * tanH + m) * 1.15;
    const BMs = biomeModels(B);
    /* ---- entities ---- */
    for (const e of L.ents) {
      if (e.k !== 'wind' && e.k !== 'mover' && !vis(e.x)) continue;
      if (e.dead && e.k !== 'cage') continue;
      if (e.k === 'lum') {
        const y = -(e.y + Math.sin(e.t * 3) * 5), m = M4.RY(M4.at(e.x, y, 0), Math.sin(t * 2 + e.x) * 0.45);
        add(e.red ? M.lumRed : M.lum, m, { cast: false, spec: 0.6 });
        const fl = Math.sin(e.t * 18) * 0.6;
        for (const s2 of [-1, 1]) add(M.lumWing, M4.RZ(M4.RY(X(m, s2 * 7, 4, -4), s2 < 0 ? Math.PI : 0), 0.35 + fl), { cast: false, alpha: 0.88, trans: true, two: true, emit: 0.5 });
        glow(e.x, y, 2, 30, e.red ? [1, 0.35, 0.45] : [1, 0.86, 0.35], 0.5);
      } else if (e.k === 'toad' || e.k === 'flyer' || e.k === 'spiky') {
        let m;
        const bub = e.bub !== undefined;
        if (e.k === 'toad') {
          const d = Math.sign(e.vx) || 1, hop = bub ? 0 : Math.abs(Math.sin((e.t || 0) * 9)) * 6;
          m = M4.RY(M4.T(base(e, bub), 0, hop, 0), d * 0.8);
          add(M.toad, m, { ol: OL, spec: 0.35 });
          for (const s2 of [-1, 1]) add(M.toadFoot, X(m, s2 * 14 + Math.sin((e.t || 0) * 18 + s2) * 4, 4 - hop, 6), { ol: OL });
        } else if (e.k === 'flyer') {
          const fl = Math.sin(t * 24 + e.x) * 0.7;
          m = M4.RY(M4.T(base(e, bub), 0, 30, 0), Math.cos((e.t || 0) * 0.7) > 0 ? 0.55 : -0.55);
          add(M.flyer, m, { ol: OL, spec: 0.4 });
          for (const s2 of [-1, 1]) add(M.wing, M4.RZ(M4.RY(X(m, s2 * 6, 14, -4), s2 < 0 ? Math.PI : 0), 0.4 + fl), { alpha: 0.55, trans: true, two: true, spec: 1 });
        } else {
          const br = 1 + Math.sin((e.t || 0) * 3) * 0.04;
          m = M4.S(M4.RY(base(e, bub), Math.sin((e.t || 0) * 0.8) * 0.35), 1, br, 1);
          add(M.spiky, m, { ol: OL, spec: 0.3 });
        }
        if (bub) add(M.bubble, M4.S(M4.at(e.x, -e.y + 30, 10), 46 + Math.sin(e.bub * 10) * 3), { fres: 1, trans: true, cast: false, spec: 1.4 });
      } else if (e.k === 'cage') {
        const ox = e.x + (e.shake ? Math.sin(t * 60) * e.shake * 6 : 0);
        if (!e.open) {
          const m = M4.RY(M4.at(ox, -e.y, 0), 0.22);
          add(M.cage, m, { ol: OL, spec: 0.15 });
          const tm = M4.RY(X(m, 0, 14, 0), Math.sin(t * 1.3) * 0.3);
          add(M.teensy, tm, { ol: 1.3 });
          const wave = Math.sin(t * 6) * 0.2;
          for (const s2 of [-1, 1]) add(M.hand, X(tm, s2 * 21, 24 + Math.abs(wave) * 30, 6), { ol: 1.2 });
          glow(ox, -e.y + 55, -10, 150, [0.7, 0.35, 1], 0.28);
        } else if (e.ot < 2.4) {
          const fy = -e.y + 14 + Math.min(e.ot, 0.5) * 80 + Math.max(0, e.ot - 0.6) * 260, k = clamp(2.4 - e.ot, 0, 1);
          const tm = M4.S(M4.RY(M4.at(ox, fy, 0), e.ot * 6), k);
          add(M.teensy, tm, { ol: 1.3 });
          for (const s2 of [-1, 1]) add(M.hand, X(tm, s2 * 21, 44 + Math.sin(t * 14 + s2) * 10, 6), { ol: 1.2 });
          add(M.cage, M4.S(M4.RY(M4.at(ox, -e.y, 0), 0.22), 1, 0.16, 1), { ol: OL });
        } else add(M.cage, M4.S(M4.RY(M4.at(ox, -e.y, 0), 0.22), 1, 0.16, 1), { ol: OL });
      } else if (e.k === 'spring') {
        const sq = Math.sin(e.sq * Math.PI * 3) * e.sq * 0.35;
        add(M.stem, M4.at(e.x, -e.y, 0), { ol: OL });
        add(BMs.cap, M4.S(M4.at(e.x, -e.y + 44, 0), 1 + sq, 1 - sq, 1 + sq), { ol: OL, spec: 0.5 });
      } else if (e.k === 'mover') {
        if (!vis(e.x, 400)) continue;
        add(BMs.plank, M4.at(e.x, -e.y, 0), { ol: 1.4 });
        for (const s2 of [-1, 1]) for (const z of [-50, 30]) add(M.rope, X(M4.at(e.x + s2 * (e.w / 2 - 14), -e.y, z), 0, 0, 0, 1, 1000, 1), { cast: true });
      } else if (e.k === 'wind') {
        if (!vis(e.x, e.w)) continue;
        const top = -e.y0, bot = -Math.min(e.y1, s.cam.y + 1000), hgt = top - bot;
        add(M.column, M4.S(M4.at(e.x, bot, -40), e.w / 2, hgt, 70), { add: true, alpha: 0.07, two: true, cast: false, emit: 1, tint: [0.9, 1, 1] });
        for (let i = 0; i < 6; i++) { const ph = (t * 0.5 + i * 0.17) % 1, px = e.x + Math.sin(t * 2 + i * 2) * e.w * 0.35, py = bot + ph * hgt; dot(px, py, Math.cos(t + i) * 60, 6, rgb(B.canopy[1]), 0.95); }
      } else if (e.k === 'heart') {
        const sc = 1 + Math.sin(e.t * 5) * 0.08;
        add(M.heart, M4.S(M4.RY(M4.at(e.x, -(e.y + Math.sin(e.t * 3) * 5), 0), t * 2.2), sc), { ol: 1.6, spec: 0.8, emit: 0.15 });
        glow(e.x, -e.y, -6, 70, [1, 0.3, 0.4], 0.35);
      } else if (e.k === 'cp') {
        add(M.post, M4.at(e.x, -e.y, -20), { ol: 1.5 });
        add(M.lantern, M4.at(e.x, -e.y + 126, -20), { ol: 1.5, tint: e.on ? [1, 0.8, 0.32] : [0.52, 0.55, 0.62], emit: e.on ? 0.35 : 0, spec: 0.6 });
        if (e.on) { add(M.flame, M4.S(M4.at(e.x, -e.y + 126, -2), 1, 1 + Math.sin(e.t * 12) * 0.1, 1), { cast: false }); glow(e.x, -e.y + 126, 0, 120, [1, 0.78, 0.4], 0.6); }
      } else if (e.k === 'goal') {
        const bob = Math.sin(e.t * 2) * 6;
        add(M.pedestal, M4.at(e.x, -e.y, 0), { ol: 1.8 });
        add(M.trophy, M4.RY(M4.at(e.x, -e.y + 60 + bob, 0), e.t * 0.8), { ol: 1.8, spec: 1.6, emit: 0.08 });
        add(M.rays, M4.RZ(M4.at(e.x, -e.y + 130 + bob, -70), e.t * 0.4), { add: true, alpha: 0.13, two: true, cast: false });
        glow(e.x, -e.y + 120 + bob, -20, 260, [1, 0.88, 0.5], 0.4);
      }
    }
    /* ---- hero ---- */
    drawPip(P, t, dt, add, glow, s);
    for (const f of fists) {
      const d = Math.sign(f.vx) || 1, sc = f.big ? 1.45 : 1;
      add(M.glove, M4.S(M4.RY(M4.at(f.x, -f.y, 12), d > 0 ? 0 : Math.PI), sc), { ol: OL });
      for (let i = 1; i <= 3; i++) dot(f.x - d * i * 15, -f.y, 12, 11 * sc - i * 2, [1, 1, 1], 0.35);
      if (f.big) glow(f.x, -f.y, 14, 70, [1, 0.72, 0.3], 0.7);
    }
    /* ---- game particles & ambient motes ---- */
    for (const p of parts) {
      const c = css(p.col), a = clamp(p.life / p.max, 0, 1) * c[3];
      if (p.star) glow(p.x, -p.y, 16, p.r * 3.4, [1, 1, 0.9], a);
      else if (p.streak) glow(p.x, -p.y - 17, -20, 3.2, c, a * 0.6, 2);
      else dot(p.x, -p.y, 16, p.r * 1.15, c, a);
    }
    const mc = (B.mote || '255,255,255').split(',').map((v) => v / 255);
    for (let i = 0; i < 70; i++) {
      const z = -700 + h2(i, 1) * 1000, span = (dist - z) * tanH * 2.2;
      const x = target[0] - span / 2 + ((h2(i, 2) * span + Math.sin(t * 0.3 + i) * 60 + t * 8) % span + span) % span;
      const yy = target[1] - 500 + ((h2(i, 3) * 1300 + t * 14 * (0.5 + h2(i, 4))) % 1300);
      glow(x, yy, z, 5 + h2(i, 5) * 6, mc, 0.3 + Math.sin(t * 2 + i) * 0.2);
    }
    split = pn;
    for (let k = 0; k < glows.length && pn < 2040; k += 9) { for (let j = 0; j < 9; j++) pBuf[pn * 9 + j] = glows[k + j]; pn++; }

    const sunDir = (() => { const v = [0.42, 0.8, 0.42], l = Math.hypot(...v); return v.map((c) => c / l); })();
    const sky = B.sky.map(rgb), sun = rgb(B.sun), fog = mixc(rgb(B.fog), sky[2], 0.35);
    const night = B.name.includes('Twilight');
    R.render({
      w, h: hh, ratio, eye, target, fov: FOV, near: 30, far: 20000, time: t, wind: 8,
      sunDir, sunCol: mulc(night ? mixc(sun, [1, 0.62, 0.42], 0.45) : sun, night ? 0.95 : 1.05), sunGlow: sun,
      sky, sunScreen: [0.8 - cam.yaw * 0.25, 0.8 + (cam.pitch - 0.17) * 0.6], horizon: 0.42,
      hemiSky: mixc(sky[1], [1, 1, 1], night ? 0.15 : 0.35), hemiGround: mulc(mixc(rgb(B.grass[1]), rgb(B.soil[0]), 0.5), night ? 0.45 : 0.6),
      fog, fogRange: [2600, 17000], ink: INK,
      shadow: Q.shadow ? { res: Q.shadow, center: [target[0] - 60, target[1] - 40, -40], half: [1450, 1150], depth: 5200 } : null,
      items, particles: pBuf, pCount: pn, pSplit: split,
    });
    void kingT;
  }
  /** Enemy root transform; trapped enemies shrink and wobble inside their bubble (centred 30 above the feet). */
  function base(e, bub) {
    if (!bub) return M4.at(e.x, -e.y, 0);
    const wob = Math.sin(e.bub * 12) * 0.06, c = M4.at(e.x, -e.y + 30, 10);
    M4.RZ(c, Math.sin(e.bub * 3) * 0.3); M4.S(c, 0.7 + wob, 0.7 - wob, 0.7); return M4.T(c, 0, -30, 0);
  }

  /* ------------------------------- Pip (hero) ------------------------------ */
  const pip = { yaw: 0.95 };
  function drawPip(P, t, dt, add, glow, s) {
    if (P.inv > 0 && Math.floor(P.inv * 14) % 2) return;
    const OLp = 1.8, f = P.face, sq = P.sq, run = P.run, moving = Math.abs(P.vx) > 40 && P.on, air = !P.on, sprint = Math.abs(P.vx) > s.RUN + 20;
    const yawT = P.win ? Math.sin(t * 3) * 0.4 : f * 0.95;
    pip.yaw += (yawT - pip.yaw) * Math.min(1, (dt || 0.016) * 14);
    const x = P.x, y = -P.y;
    const lean = moving ? f * (sprint ? 10 : 5) : air ? f * 3 : 0;
    const bob = moving ? Math.abs(Math.sin(run * 2)) * 4 : Math.sin(t * 2.4) * 1.5;
    const bx = x + lean * 0.6, by = y + 32 * sq + bob, th = 20 * sq;
    // torso
    const tm = M4.S(M4.RY(M4.RZ(M4.at(bx, by, 0), -lean * 0.014), pip.yaw), 1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    add(M.torso, tm, { ol: OLp, spec: 0.25 });
    // scarf (trailing chain)
    for (let i = 0; i < 6; i++) {
      const k = i / 5, px = bx - f * (6 + i * 10) - P.vx * 0.02 * i, py = by + 13 - (Math.sin(t * 13 + i) * 4 * k + (P.heli ? -i * 3 : i * 2)), r = 5.6 - i * 0.45;
      add(M.scarf, M4.S(M4.at(px, py, -6 - i * 2.5), r * 1.15, r, r), { ol: i < 2 ? 0 : 1.2 });
    }
    // head
    const hx = bx + f * 4, hy = by + th + 18;
    const hm = M4.RZ(M4.RY(M4.at(hx, hy, 0), pip.yaw * 0.88), -lean * 0.01 + (air ? -f * 0.06 : 0));
    add(M.head, hm, { ol: OLp, spec: 0.3 });
    const blink = (t % 3.4) < 0.12;
    add(M.eyes, M4.S(X(hm, 0, 6, 0), 1, blink ? 0.12 : 1, 1), { spec: 1.2 });
    if (P.heli) {
      add(M.heli, M4.RY(X(hm, 0, 30, -2), t * 34), { ol: 1.4 });
      add(M.hair, M4.S(X(hm, 0, 2, 0), 0.7), { ol: 1.4 });
      glow(hx, hy + 30, 0, 60, [1, 0.7, 0.3], 0.22);
    } else {
      add(M.hair, M4.RZ(M4.clone(hm), Math.sin(t * 5) * 0.06 + clamp(P.vx * 0.00035, -0.2, 0.2) * f), { ol: 1.5 });
    }
    // feet
    const ph = run * 2, fy = (o, side) => {
      if (P.win) return [x + side * 12, y + 4 + Math.abs(Math.sin(t * 8)) * 20];
      if (air) return [x + side * 10 - f * 6, y + 8 - (P.vy < 0 ? -side * 6 : 4)];
      if (moving) return [x + Math.cos(ph + o) * (sprint ? 20 : 15) * f, y + 5 + Math.max(0, Math.sin(ph + o)) * (sprint ? 14 : 10)];
      return [x + side * 11, y + 5];
    };
    for (const [o, side] of [[Math.PI, -1], [0, 1]]) {
      const [fx, fyy] = fy(o, side);
      add(M.shoe, M4.RY(M4.at(fx, fyy, side * 9), f > 0 ? -0.25 : Math.PI + 0.25), { ol: OLp, spec: 0.4 });
    }
    // gloves
    const glove = (gx, gy, gz, big) => add(M.glove, M4.S(M4.RY(M4.at(gx, gy, gz), f > 0 ? -0.3 : Math.PI + 0.3), big ? 1.25 : 1), { ol: OLp, spec: 0.35 });
    if (P.win) { glove(bx - 22, by + 40 + Math.abs(Math.sin(t * 8)) * 16, 8); glove(bx + 22, by + 44 + Math.abs(Math.cos(t * 8)) * 16, 8); }
    else if (P.heli) { glove(bx - 20, by + 16, 10); glove(bx + 20, by + 16, 10); }
    else if (P.wall) { glove(bx + P.wall * 22, by + 18, 12); glove(bx + P.wall * 18, by - 4, -10); }
    else {
      const sw = moving ? Math.sin(ph + 1.5) * (sprint ? 16 : 10) : Math.sin(t * 3) * 2, charging = P.charge > 0.12;
      if (s.fists.length === 0) glove(bx + f * (P.punchT > 0 ? 34 : 24) + (charging ? -f * 10 : sw), by - 2 + (air ? 14 : 0), 14, charging);
      if (charging) glow(bx - f * 2, by, 16, 70, [1, 0.75, 0.3], Math.min(0.8, P.charge));
      glove(bx - f * 20 - sw, by - 6 + (air ? 16 : 0), -12, false);
    }
  }

  return {
    setLevel, render,
    project: (x, y, z = 0) => R.project(x, -y, z),
    setQuality(t2, lock = true) { tier = clamp(t2 | 0, 0, 2); lockTier = lock; },
    get tier() { return tier; },
    destroy() { disposeAll(chunks); disposeAll(back); R.destroy(); },
  };
}
