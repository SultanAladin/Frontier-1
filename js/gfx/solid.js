// Solid (shaded) renderer for the Controlled Integrator: WebGPU triangle pipeline with a studio
// lighting model (hemisphere ambient, clear-coat specular, Fresnel environment band, metallic flake),
// paint colours per material slot and the Paint app's livery projected from above. Canvas2D fallback
// renders depth-sorted flat-shaded triangles with the same colours.
// C++ port: the WGSL is valid for Dawn / wgpu-native; vertex layout = pos3 nrm3 slot part (32 B).
import { GPU, M4 } from './wire.js';
import { CV, SLOT, SLOT_COLORS } from './controlvehicle.js';
import { TV, buildTopView, CW, CH, renderLivery } from './topview.js';
import { Settings } from '../core/store.js';
import { fitCanvas, Loop, onDrag, clamp, hexToRgb } from '../core/util.js';

const WGSL = /* wgsl */`
struct U { vp: mat4x4f, eye: vec4f, light: vec4f, colors: array<vec4f, 16>, params: vec4f, map: vec4f };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var tex: texture_2d<f32>;
@group(0) @binding(2) var smp: sampler;
struct VO { @builtin(position) pos: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) @interpolate(flat) slot: u32 };
@vertex fn vs(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) s: vec2f) -> VO {
  var o: VO; o.pos = u.vp * vec4f(p, 1.0); o.wp = p; o.n = n; o.slot = u32(s.x + 0.5); return o;
}
fn hash(p: vec3f) -> f32 { return fract(sin(dot(p, vec3f(127.1, 311.7, 74.7))) * 43758.5453); }
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let slot = i.slot;
  if (slot == 15u) { // ground contact shadow
    let d = length(vec2f(i.wp.x / 1.25, i.wp.z / 2.65));
    let a = (1.0 - smoothstep(0.55, 1.15, d)) * 0.78;
    let ug = u.colors[15]; // underglow (rgb, intensity)
    let g = clamp((1.0 - smoothstep(0.35, 1.45, d)) * ug.a, 0.0, 1.0);
    let al = a + g * (1.0 - a);
    return vec4f(ug.rgb * g / max(al, 0.001), al);
  }
  var n = normalize(i.n); let v = normalize(u.eye.xyz - i.wp);
  if (dot(n, v) < 0.0) { n = -n; }
  var base = u.colors[slot].rgb; let gloss = u.colors[slot].a;
  if ((slot == 0u || slot == 11u) && u.params.z > 0.5) {
    let uv = vec2f((u.map.x * 0.5 - i.wp.x * u.map.z) / u.map.x, (u.map.y * 0.5 - i.wp.z * u.map.z) / u.map.y);
    // planar projection from above: only on upward-facing panels, sides keep the zone colour (no streaking)
    base = mix(base, textureSampleLevel(tex, smp, uv, 0.0).rgb, smoothstep(0.32, 0.62, abs(i.n.y)));
  }
  base = pow(base, vec3f(2.2));
  let l = normalize(u.light.xyz); let hv = normalize(l + v); let r = reflect(-v, n);
  let ndl = max(dot(n, l), 0.0);
  let sky = mix(vec3f(0.035, 0.04, 0.05), vec3f(0.42, 0.47, 0.56), n.y * 0.5 + 0.5);
  let fres = pow(1.0 - max(dot(n, v), 0.0), 5.0);
  let band = smoothstep(-0.02, 0.18, r.y) * (1.0 - smoothstep(0.18, 0.75, r.y));
  let env = vec3f(0.015) + vec3f(0.85, 0.9, 1.0) * band * 0.9 + vec3f(1.0) * pow(max(r.y, 0.0), 10.0) * 1.6;
  let spec = pow(max(dot(n, hv), 0.0), mix(12.0, 300.0, gloss)) * gloss * 2.2;
  var col = base * (ndl * 1.25 + sky * 0.75) + vec3f(spec) + env * (0.03 + 0.97 * fres) * gloss;
  let fin = u.params.x; // 1 metallic 2 pearl 3 chrome 4 matte
  if ((slot == 0u || slot == 11u)) {
    if (fin > 0.5 && fin < 2.5) { let f = step(0.93, hash(floor(i.wp * 420.0))); col += vec3f(f) * pow(max(dot(n, hv), 0.0), 6.0) * 0.9; }
    if (fin > 1.5 && fin < 2.5) { col += vec3f(0.35, 0.1, 0.4) * fres + vec3f(0.05, 0.25, 0.3) * (1.0 - fres) * ndl * 0.3; }
    if (fin > 2.5 && fin < 3.5) { col = base * 0.15 + env * 1.6 + vec3f(spec); }
  }
  if (slot == 2u) { col = base * 0.25 + env * (0.12 + 0.88 * fres) * 1.2 + vec3f(spec) + u.colors[14].rgb * u.colors[14].a * (0.25 + 0.4 * (1.0 - fres)); }
  if (slot == 9u) { col += u.colors[12].rgb * u.colors[12].a * (0.5 + 0.5 * u.params.w); }
  if (slot == 10u) { col += u.colors[13].rgb * u.colors[13].a * (0.55 + 0.45 * u.params.w); }
  col = col / (1.0 + col * 0.85);
  return vec4f(pow(col, vec3f(1.0 / 2.2)), 1.0);
}`;

let PIPE = null;
function pipeline() {
  if (PIPE || !GPU.ok) return PIPE;
  const d = GPU.device, module = d.createShaderModule({ code: WGSL });
  PIPE = d.createRenderPipeline({
    layout: 'auto',
    vertex: { module, entryPoint: 'vs', buffers: [{ arrayStride: 32, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x2' }] }] },
    fragment: { module, entryPoint: 'fs', targets: [{ format: GPU.format, blend: { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } } }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
    multisample: { count: 4 },
  });
  return PIPE;
}

let VERTS = null;
/** Interleaved vertex array (ground quad first, then the vehicle). Body triangles on the hood get slot 11. */
function vertices() {
  if (VERTS) return VERTS;
  const { pos, nrm, slot, part, count } = CV.tris;
  buildTopView();
  const out = new Float32Array((count * 3 + 6) * 8);
  const gq = [[-3, -3.6], [3, -3.6], [3, 3.6], [-3, -3.6], [3, 3.6], [-3, 3.6]];
  gq.forEach(([x, z], k) => out.set([x, 0.002, z, 0, 1, 0, 15, 0], k * 8));
  for (let t = 0; t < count; t++) {
    let s = slot[t];
    if (s === SLOT.BODY && part[t] === 0 && nrm[t * 9 + 1] > 0.3 && (pos[t * 9 + 2] + pos[t * 9 + 5] + pos[t * 9 + 8]) / 3 > TV.hoodZ) s = 11;
    for (let k = 0; k < 3; k++) { const o = (6 + t * 3 + k) * 8; out[o] = pos[t * 9 + k * 3]; out[o + 1] = pos[t * 9 + k * 3 + 1]; out[o + 2] = pos[t * 9 + k * 3 + 2]; out[o + 3] = nrm[t * 9 + k * 3]; out[o + 4] = nrm[t * 9 + k * 3 + 1]; out[o + 5] = nrm[t * 9 + k * 3 + 2]; out[o + 6] = s; out[o + 7] = part[t]; }
  }
  VERTS = out; return out;
}

const deviceEl = () => document.getElementById('device');
const FIN = { gloss: 0, metallic: 1, pearl: 2, chrome: 3, matte: 4, satin: 0 };
const GLOSS = { gloss: 0.95, metallic: 0.85, pearl: 0.9, satin: 0.45, matte: 0.12, chrome: 1 };

export class SolidView {
  constructor(canvas, o = {}) {
    this.canvas = canvas;
    this.cam = { yaw: o.yaw ?? 0.7, pitch: o.pitch ?? 0.3, dist: o.dist ?? 8, target: o.target || [0, 0.55, 0], fov: o.fov ?? 0.55 };
    this.goal = { ...this.cam };
    this.autoRotate = o.autoRotate || 0;
    this.colors = new Float32Array(64);
    this.lights = 0;
    this.setEmissive({ head: [0.84, 0.89, 1, 1.9], tail: [1, 0.03, 0.05, 1.6], cabin: [0, 0, 0, 0], under: [0, 0, 0, 0] });
    // lamps follow the global source (Lighting service, wired in main.js) unless the view manages its own
    this.ownEmissive = !!o.ownEmissive;
    if (SolidView.emissiveSource) this.setEmissive(SolidView.emissiveSource());
    SolidView.live.add(this);
    this.livery = document.createElement('canvas'); this.livery.width = CW; this.livery.height = CH;
    this._liveryDirty = true;
    if (o.paint) this.setPaint(o.paint);
    if (o.interactive !== false) this._bindInput();
    GPU.ready.then((ok) => this._init(ok));
    this._loop = (dt) => this._frame(dt);
    Loop.add(this._loop);
  }
  get ok() { return CV.ready; }
  setPaint(p, strokesImg = null) {
    this.paint = p;
    const z = p.zones;
    const set = (s, hex, g) => { const [r, gg, b] = hexToRgb(hex); this.colors.set([r / 255, gg / 255, b / 255, g], s * 4); };
    SLOT_COLORS.forEach((c, i) => set(i, c, [0.9, 0.95, 0.9, 0.15, 0.08, 0.8, 0.85, 0.7, 0.45, 0.9, 0.9][i]));
    const gl = GLOSS[p.finish] ?? 0.9;
    set(SLOT.BODY, z.body, gl); set(11, z.hood, gl); set(SLOT.CANOPY, z.roof, 0.95); set(SLOT.GLASS, z.glass, 0.95);
    set(SLOT.RIM, z.rims, 0.8); set(SLOT.CAP, z.calipers, 0.85); set(SLOT.TRIM, z.mirrors, 0.5);
    this.finish = FIN[p.finish] || 0;
    // livery (pattern, numbers, freehand strokes) → planar texture
    const draw = (img) => { const g = this.livery.getContext('2d'); g.clearRect(0, 0, CW, CH); if (TV.ready || buildTopView()) renderLivery(g, p, img); this._liveryDirty = true; this._lpx = null; };
    if (p.strokes && !strokesImg) { const im = new Image(); im.onload = () => draw(im); im.src = p.strokes; draw(null); } else draw(strokesImg);
  }
  /** Emissive lamps: { head, tail, cabin, under } each [r,g,b,intensity] (see services/lighting.js). */
  setEmissive(e) { if (!this.colors) return; e.head && this.colors.set(e.head, 48); e.tail && this.colors.set(e.tail, 52); e.cabin && this.colors.set(e.cabin, 56); e.under && this.colors.set(e.under, 60); this.emis = e; }
  view(yaw, pitch, dist) { this.goal.yaw = yaw; this.goal.pitch = pitch; if (dist) this.goal.dist = dist; }
  destroy() { Loop.remove(this._loop); this.dead = true; SolidView.live.delete(this); }
  /** Re-apply the global emissive source to every live view (call when lighting changes). */
  static refreshEmissive() { if (!SolidView.emissiveSource) return; const e = SolidView.emissiveSource(); for (const v of SolidView.live) if (!v.ownEmissive && !v.dead) v.setEmissive(e); }
  _bindInput() {
    let y0, p0;
    onDrag(this.canvas, {
      start: () => { y0 = this.goal.yaw; p0 = this.goal.pitch; this._userRot = true; },
      move: (_, d) => { this.goal.yaw = y0 - d.dx * 0.008; this.goal.pitch = clamp(p0 + d.dy * 0.006, 0.02, 1.45); },
      end: () => { setTimeout(() => (this._userRot = false), 3000); },
    });
    this.canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.goal.dist = clamp(this.goal.dist * (1 + Math.sign(e.deltaY) * 0.08), 4, 16); }, { passive: false });
  }
  _init(ok) {
    if (this.dead || !CV.ready) return;
    if (ok && Settings.get('system.renderer') !== 'canvas' && pipeline()) {
      try {
        const d = GPU.device;
        this.ctx = this.canvas.getContext('webgpu');
        this.ctx.configure({ device: d, format: GPU.format, alphaMode: 'premultiplied' });
        const v = vertices();
        this.vbuf = d.createBuffer({ size: v.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }); d.queue.writeBuffer(this.vbuf, 0, v);
        this.count = v.length / 8;
        this.ubuf = d.createBuffer({ size: 384, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
        this.tex = d.createTexture({ size: [CW, CH], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
        this.smp = d.createSampler({ magFilter: 'linear', minFilter: 'linear' });
        this.bind = d.createBindGroup({ layout: PIPE.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: this.ubuf } }, { binding: 1, resource: this.tex.createView() }, { binding: 2, resource: this.smp }] });
        this.mode = 'webgpu';
        return;
      } catch (e) { console.warn('SolidView WebGPU failed, using Canvas2D', e); }
    }
    this.ctx = this.canvas.getContext('2d'); this.mode = '2d';
  }
  visible() {
    const c = this.canvas;
    if (!c.isConnected || c.offsetParent === null) return false;
    const dev = deviceEl();
    if (dev.dataset.saver === 'on' && !c.closest('#saver-layer')) return false;
    const win = c.closest('.app-window'); if (win && !win.classList.contains('active')) return false;
    if (c.closest('#home-layer') && dev.dataset.mode !== 'home') return false;
    return true;
  }
  _eye() { const c = this.cam; return [c.target[0] + Math.sin(c.yaw) * Math.cos(c.pitch) * c.dist, c.target[1] + Math.sin(c.pitch) * c.dist, c.target[2] + Math.cos(c.yaw) * Math.cos(c.pitch) * c.dist]; }
  _frame(dt) {
    if (!this.mode || this.dead || !this.visible()) return;
    const k = 1 - Math.pow(0.0015, dt);
    if (this.autoRotate && !this._userRot) this.goal.yaw += this.autoRotate * dt;
    for (const key of ['yaw', 'pitch', 'dist']) this.cam[key] += (this.goal[key] - this.cam[key]) * k;
    this.onFrame && this.onFrame(dt);
    if (this.mode === '2d') { this._acc = (this._acc || 0) + dt; if (this._acc < 1 / 20 && !this._force) return; this._acc = 0; this._force = false; }
    const { w, h } = fitCanvas(this.canvas, this.mode === '2d' ? 1 : undefined);
    const eye = this._eye();
    const vp = M4.mul(M4.persp(this.cam.fov, w / h, 0.1, 100), M4.look(eye, this.cam.target, [0, 1, 0]));
    this.mode === 'webgpu' ? this._gpu(vp, eye) : this._2d(vp, eye);
  }
  _gpu(vp, eye) {
    const d = GPU.device; if (!GPU.ok) return;
    if (this._liveryDirty) { d.queue.copyExternalImageToTexture({ source: this.livery }, { texture: this.tex }, [CW, CH]); this._liveryDirty = false; }
    const W = this.canvas.width, H = this.canvas.height;
    if (!this.msaa || this.msaa.width !== W || this.msaa.height !== H) {
      this.msaa?.destroy(); this.depth?.destroy();
      this.msaa = d.createTexture({ size: [W, H], sampleCount: 4, format: GPU.format, usage: GPUTextureUsage.RENDER_ATTACHMENT });
      this.depth = d.createTexture({ size: [W, H], sampleCount: 4, format: 'depth24plus', usage: GPUTextureUsage.RENDER_ATTACHMENT });
    }
    const u = new Float32Array(96);
    u.set(vp, 0); u.set([...eye, 1], 16); u.set([0.45, 0.9, 0.55, 0], 20); u.set(this.colors, 24);
    u.set([this.finish, performance.now() / 1000, 1, this.lights], 88); u.set([CW, CH, TV.k, 0], 92);
    d.queue.writeBuffer(this.ubuf, 0, u);
    const enc = d.createCommandEncoder();
    const pass = enc.beginRenderPass({
      colorAttachments: [{ view: this.msaa.createView(), resolveTarget: this.ctx.getCurrentTexture().createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'discard' }],
      depthStencilAttachment: { view: this.depth.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' },
    });
    pass.setPipeline(PIPE); pass.setBindGroup(0, this.bind); pass.setVertexBuffer(0, this.vbuf); pass.draw(this.count); pass.end();
    d.queue.submit([enc.finish()]);
  }
  _2d(m, eye) {
    const g = this.ctx, W = this.canvas.width, H = this.canvas.height, v = vertices(), n = v.length / 8;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    if (!this._lpx) this._lpx = this.livery.getContext('2d').getImageData(0, 0, CW, CH).data;
    const P = this._P || (this._P = new Float32Array(n * 3));
    for (let i = 0; i < n; i++) {
      const x = v[i * 8], y = v[i * 8 + 1], z = v[i * 8 + 2];
      const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
      P[i * 3] = (cx / cw * 0.5 + 0.5) * W; P[i * 3 + 1] = (1 - (cy / cw * 0.5 + 0.5)) * H; P[i * 3 + 2] = cw;
    }
    // ground shadow
    const [sx, sy] = [P[0] + P[6], P[1] + P[7]];
    g.save(); const gc = this._project(m, W, H, [0, 0, 0]); const gr = g.createRadialGradient(gc[0], gc[1], 0, gc[0], gc[1], W * 0.32); gr.addColorStop(0, 'rgba(0,0,0,.7)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.scale(1, 1); g.fillRect(0, 0, W, H); g.restore();
    if (this.colors[63] > 0) { // underglow: projected ellipse under the car, radial falloff
      const c = this.colors, rgb = `${c[60] * 255 | 0},${c[61] * 255 | 0},${c[62] * 255 | 0}`;
      // stacked elliptical layers (in ground space, so the falloff follows the ellipse) → soft glow
      g.save(); g.filter = `blur(${Math.round(W * 0.012)}px)`;
      for (let L = 0; L < 12; L++) {
        const k = 1.3 - L * 0.08, a = Math.min(1, c[63]) * 0.075;
        g.fillStyle = `rgba(${rgb},${a})`; g.beginPath();
        for (let i = 0; i < 32; i++) { const t = i / 32 * 6.283, p = this._project(m, W, H, [Math.cos(t) * 1.15 * k, 0.01, Math.sin(t) * 2.45 * k]); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }
        g.closePath(); g.fill();
      }
      g.restore();
    }
    const T = (n - 6) / 3, order = this._ord || (this._ord = new Uint32Array(T)), dep = this._dep || (this._dep = new Float32Array(T));
    let cnt = 0;
    for (let t = 0; t < T; t++) {
      const b = 6 + t * 3, s = v[b * 8 + 6], part = v[b * 8 + 7];
      if (part > 0) { // closed wheel meshes: back-face cull
        const ax = P[b * 3], ay = P[b * 3 + 1], bx = P[b * 3 + 3], by = P[b * 3 + 4], cx = P[b * 3 + 6], cy = P[b * 3 + 7];
        if ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax) > 0) continue;
      }
      order[cnt] = t; dep[t] = P[b * 3 + 2] + P[b * 3 + 5] + P[b * 3 + 8]; cnt++;
    }
    const idx = Array.from(order.subarray(0, cnt)).sort((a, b) => dep[b] - dep[a]);
    const L = [0.45, 0.9, 0.55], ll = Math.hypot(...L); L[0] /= ll; L[1] /= ll; L[2] /= ll;
    const col = this.colors, lp = this._lpx;
    for (const t of idx) {
      const b = 6 + t * 3, o = b * 8, s = v[o + 6] | 0;
      let nx = v[o + 3], ny = v[o + 4], nz = v[o + 5];
      const vx = eye[0] - v[o], vy = eye[1] - v[o + 1], vz = eye[2] - v[o + 2], vl = Math.hypot(vx, vy, vz);
      let ndv = (nx * vx + ny * vy + nz * vz) / vl; if (ndv < 0) { nx = -nx; ny = -ny; nz = -nz; ndv = -ndv; }
      let r = col[s * 4], gg = col[s * 4 + 1], bb = col[s * 4 + 2];
      if (s === 0 || s === 11) { const cx = (v[o] + v[o + 8] + v[o + 16]) / 3, cz = (v[o + 2] + v[o + 10] + v[o + 18]) / 3; const px = Math.max(0, Math.min(CW - 1, (CW / 2 - cx * TV.k) | 0)), py = Math.max(0, Math.min(CH - 1, (CH / 2 - cz * TV.k) | 0)); const q = (py * CW + px) * 4; const w = Math.max(0, Math.min(1, (Math.abs(ny) - 0.32) / 0.3)); r += (lp[q] / 255 - r) * w; gg += (lp[q + 1] / 255 - gg) * w; bb += (lp[q + 2] / 255 - bb) * w; }
      const lam = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
      const amb = 0.28 + 0.22 * ny, fres = Math.pow(1 - ndv, 4) * col[s * 4 + 3] * 0.5;
      let k = lam * 0.95 + amb;
      let R = r * k + fres, G = gg * k + fres, B = bb * k + fres * 1.05;
      if (s === 9) { const e = col[51] * 0.42; R += col[48] * e; G += col[49] * e; B += col[50] * e; }
      if (s === 10) { const e = col[55] * 0.4; R += col[52] * e; G += col[53] * e; B += col[54] * e; }
      if (s === 2 && col[59] > 0) { const e = col[59] * 0.3; R += col[56] * e; G += col[57] * e; B += col[58] * e; }
      g.fillStyle = `rgb(${Math.min(255, R * 255) | 0},${Math.min(255, G * 255) | 0},${Math.min(255, B * 255) | 0})`;
      g.beginPath(); g.moveTo(P[b * 3], P[b * 3 + 1]); g.lineTo(P[b * 3 + 3], P[b * 3 + 4]); g.lineTo(P[b * 3 + 6], P[b * 3 + 7]); g.closePath(); g.fill();
      g.strokeStyle = g.fillStyle; g.lineWidth = 0.6; g.stroke();
    }
  }
  _project(m, W, H, [x, y, z]) { const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(cx / cw * 0.5 + 0.5) * W, (1 - (cy / cw * 0.5 + 0.5)) * H]; }
}
SolidView.live = new Set();
SolidView.emissiveSource = null;
