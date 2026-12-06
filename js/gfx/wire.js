// Hologram wireframe renderer. WebGPU first (line-list + MSAA + additive blending),
// Canvas2D fallback with the exact same projection so visuals match on any browser.
// C++ port: the WGSL below is valid for Dawn / wgpu-native unchanged; WireView becomes a widget
// owning a swapchain view, uniform buffer and vertex buffer.
import { Settings } from '../core/store.js';
import { fitCanvas, Loop, onDrag, clamp, hexToRgb } from '../core/util.js';

/* ------------------------------ mat4 ------------------------------ */
export const M4 = {
  persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, f / (n - f), -1, 0, 0, (n * f) / (n - f), 0]); },
  ortho(w, h, n, f) { return new Float32Array([2 / w, 0, 0, 0, 0, 2 / h, 0, 0, 0, 0, 1 / (n - f), 0, 0, 0, n / (n - f), 1]); },
  look(e, c, up) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2]; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx; l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  },
  mul(a, b) { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; },
};

/* ---------------------------- GPU device -------------------------- */
const WGSL = /* wgsl */`
struct U { mvp: mat4x4f, colors: array<vec4f, 16>, params: vec4f };
@group(0) @binding(0) var<uniform> u: U;
struct VO { @builtin(position) pos: vec4f, @location(0) col: vec4f };
@vertex fn vs(@location(0) p: vec4f) -> VO {
  var o: VO;
  o.pos = u.mvp * vec4f(p.xyz, 1.0);
  let c = u.colors[u32(p.w + 0.5)];
  let fade = clamp(1.55 - o.pos.w / u.params.x, 0.22, 1.0);
  o.col = vec4f(c.rgb, c.a * fade * u.params.y);
  return o;
}
@fragment fn fs(i: VO) -> @location(0) vec4f { return vec4f(i.col.rgb * i.col.a, i.col.a); }`;

export const GPU = { ok: false, device: null, format: null, pipeline: null, info: 'Canvas 2D (fallback)', ready: null };
GPU.ready = (async () => {
  try {
    if (Settings.get('system.renderer') === 'canvas' || !navigator.gpu) return false;
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) return false;
    const device = await adapter.requestDevice();
    const format = navigator.gpu.getPreferredCanvasFormat();
    const module = device.createShaderModule({ code: WGSL });
    const blend = { color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'add' } };
    GPU.pipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module, entryPoint: 'vs', buffers: [{ arrayStride: 16, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }] },
      fragment: { module, entryPoint: 'fs', targets: [{ format, blend }] },
      primitive: { topology: 'line-list' },
      multisample: { count: 4 },
    });
    let info = adapter.info || (adapter.requestAdapterInfo ? await adapter.requestAdapterInfo().catch(() => null) : null);
    GPU.info = 'WebGPU · ' + ((info && (info.description || [info.vendor, info.architecture].filter(Boolean).join(' '))) || 'adapter');
    device.lost.then(() => { GPU.ok = false; });
    Object.assign(GPU, { ok: true, device, format });
    return true;
  } catch (e) { console.warn('WebGPU unavailable, using Canvas2D', e); return false; }
})();

/* ----------------------------- WireView --------------------------- */
const deviceEl = () => document.getElementById('device');
function rgba(c, a = 1) { if (Array.isArray(c)) return c; const [r, g, b] = hexToRgb(c); return [r / 255, g / 255, b / 255, a]; }

export class WireView {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{mesh:Float32Array, yaw?:number, pitch?:number, dist?:number, target?:number[], interactive?:boolean, autoRotate?:number, fov?:number, ortho?:boolean}} o
   */
  constructor(canvas, o = {}) {
    this.canvas = canvas;
    this.cam = { yaw: o.yaw ?? 0.7, pitch: o.pitch ?? 0.45, dist: o.dist ?? 8, target: o.target || [0, 0.45, 0], fov: o.fov ?? 0.6 };
    this.goal = { ...this.cam };
    this.autoRotate = o.autoRotate || 0;
    this.intensity = 1;
    this.colors = new Float32Array(64).fill(1);
    this.setMesh(o.mesh || new Float32Array(0));
    this.dirty = true;
    this.mode = null;
    this.onFrame = null;
    if (o.interactive !== false) this._bindInput();
    GPU.ready.then((ok) => this._init(ok));
    this._loop = (dt) => this._frame(dt);
    Loop.add(this._loop);
  }
  setMesh(m) { this.mesh = m; this.count = m.length / 4; this._gpuMeshDirty = true; this._groups = null; }
  setGroupColor(g, color, alpha = 1) { const c = rgba(color, alpha); this.colors.set([c[0], c[1], c[2], color.length === 4 && Array.isArray(color) ? c[3] : alpha], g * 4); }
  setColors(map) { for (const g in map) { const v = map[g]; Array.isArray(v) && typeof v[0] === 'string' ? this.setGroupColor(+g, v[0], v[1]) : this.setGroupColor(+g, v, 1); } }
  view(yaw, pitch, dist) { this.goal.yaw = yaw; this.goal.pitch = pitch; if (dist) this.goal.dist = dist; }
  destroy() { Loop.remove(this._loop); this.dead = true; }

  _bindInput() {
    let y0, p0;
    onDrag(this.canvas, {
      start: () => { y0 = this.goal.yaw; p0 = this.goal.pitch; this._userRot = true; },
      move: (_, d) => { this.goal.yaw = y0 - d.dx * 0.008; this.goal.pitch = clamp(p0 + d.dy * 0.006, -0.1, 1.52); },
      end: () => { setTimeout(() => (this._userRot = false), 3000); },
    });
    this.canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.goal.dist = clamp(this.goal.dist * (1 + Math.sign(e.deltaY) * 0.08), 3.5, 16); }, { passive: false });
  }
  _init(ok) {
    if (this.dead) return;
    if (ok && Settings.get('system.renderer') !== 'canvas') {
      try {
        this.ctx = this.canvas.getContext('webgpu');
        this.ctx.configure({ device: GPU.device, format: GPU.format, alphaMode: 'premultiplied' });
        this.ubuf = GPU.device.createBuffer({ size: 64 + 256 + 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
        this.bind = GPU.device.createBindGroup({ layout: GPU.pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: this.ubuf } }] });
        this.mode = 'webgpu';
        return;
      } catch (e) { console.warn('WebGPU canvas failed', e); }
    }
    this.ctx = this.canvas.getContext('2d');
    this.mode = '2d';
  }
  visible() {
    const c = this.canvas;
    if (!c.isConnected || c.offsetParent === null) return false;
    if (deviceEl().dataset.saver === 'on' && !c.closest('#saver-layer')) return false;
    const win = c.closest('.app-window');
    if (win && !win.classList.contains('active')) return false;
    if (c.closest('#home-layer') && deviceEl().dataset.mode !== 'home') return false;
    return true;
  }
  _matrix(w, h) {
    const c = this.cam;
    const e = [c.target[0] + Math.sin(c.yaw) * Math.cos(c.pitch) * c.dist, c.target[1] + Math.sin(c.pitch) * c.dist, c.target[2] + Math.cos(c.yaw) * Math.cos(c.pitch) * c.dist];
    const up = c.pitch > 1.5 ? [-Math.sin(c.yaw), 0, -Math.cos(c.yaw)] : [0, 1, 0];
    return M4.mul(M4.persp(c.fov, w / h, 0.1, 100), M4.look(e, c.target, up));
  }
  _frame(dt) {
    if (!this.mode || this.dead || !this.visible()) return;
    const k = 1 - Math.pow(0.0015, dt);
    if (this.autoRotate && !this._userRot) this.goal.yaw += this.autoRotate * dt;
    for (const key of ['yaw', 'pitch', 'dist']) this.cam[key] += (this.goal[key] - this.cam[key]) * k;
    this.onFrame && this.onFrame(dt);
    const { w, h, ratio } = fitCanvas(this.canvas);
    const mvp = this._matrix(w, h);
    if (this.mode === 'webgpu') this._drawGPU(mvp); else this._draw2D(mvp, ratio);
  }
  _drawGPU(mvp) {
    const d = GPU.device; if (!GPU.ok) return;
    if (this._gpuMeshDirty) {
      this.vbuf?.destroy();
      this.vbuf = d.createBuffer({ size: Math.max(16, this.mesh.byteLength), usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
      if (this.mesh.byteLength) d.queue.writeBuffer(this.vbuf, 0, this.mesh);
      this._gpuMeshDirty = false;
    }
    const W = this.canvas.width, H = this.canvas.height;
    if (!this.msaa || this.msaa.width !== W || this.msaa.height !== H) {
      this.msaa?.destroy();
      this.msaa = d.createTexture({ size: [W, H], sampleCount: 4, format: GPU.format, usage: GPUTextureUsage.RENDER_ATTACHMENT });
    }
    const u = new Float32Array(84);
    u.set(mvp, 0); u.set(this.colors, 16); u.set([this.cam.dist, this.intensity, 0, 0], 80);
    d.queue.writeBuffer(this.ubuf, 0, u);
    const enc = d.createCommandEncoder();
    const pass = enc.beginRenderPass({ colorAttachments: [{ view: this.msaa.createView(), resolveTarget: this.ctx.getCurrentTexture().createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'discard' }] });
    pass.setPipeline(GPU.pipeline); pass.setBindGroup(0, this.bind); pass.setVertexBuffer(0, this.vbuf);
    if (this.count) pass.draw(this.count);
    pass.end();
    d.queue.submit([enc.finish()]);
  }
  _draw2D(m, ratio) {
    const ctx = this.ctx, W = this.canvas.width, H = this.canvas.height, v = this.mesh;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
    if (!this._groups) { this._groups = Array.from({ length: 16 }, () => []); for (let i = 0; i < this.count; i += 2) this._groups[v[i * 4 + 3] | 0].push(i); }
    const n = this.count, P = this._proj && this._proj.length === n * 3 ? this._proj : (this._proj = new Float32Array(n * 3));
    for (let i = 0; i < n; i++) {
      const x = v[i * 4], y = v[i * 4 + 1], z = v[i * 4 + 2];
      const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
      P[i * 3] = (cx / cw * 0.5 + 0.5) * W; P[i * 3 + 1] = (1 - (cy / cw * 0.5 + 0.5)) * H; P[i * 3 + 2] = cw;
    }
    ctx.globalCompositeOperation = 'lighter'; ctx.lineWidth = Math.max(1, ratio * 0.75);
    const c = this.colors;
    for (let g = 0; g < 16; g++) {
      const a = c[g * 4 + 3] * this.intensity; if (a <= 0.01 || !this._groups[g].length) continue;
      ctx.strokeStyle = `rgba(${c[g * 4] * 255 | 0},${c[g * 4 + 1] * 255 | 0},${c[g * 4 + 2] * 255 | 0},${Math.min(1, a * 0.85)})`;
      ctx.beginPath();
      for (const i of this._groups[g]) { if (P[i * 3 + 2] <= 0.1 || P[i * 3 + 5] <= 0.1) continue; ctx.moveTo(P[i * 3], P[i * 3 + 1]); ctx.lineTo(P[i * 3 + 3], P[i * 3 + 4]); }
      ctx.stroke();
    }
  }
}
