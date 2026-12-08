// XrayView — the "X-RAY SENSOR VIEW" perception shell of the engine workbench
// (Frontier- · Workbench/Runtime/ControlVehicleWebGLRenderer.js · XrayVertexShader / XrayFragmentShader),
// ported 1:1 to raw WebGL2 and applied to OUR vehicle (CV.tris, the Controlled Integrator mesh):
//   smoky translucent shell = view fresnel + a 3D local-space grid + a scan band sweeping up the body,
//   bright emissive sensor bands on the front / rear / wheel zones (each 0..1), pulsing along the car.
// The shader works in the engine's authored vehicle frame (X forward, Y left, Z up, metres; car length
// 6.22 m) exactly like the original, so its zone thresholds (1.9–2.95 m front, wheels at |y| 0.75–1.15 …)
// are unchanged; HMI positions are converted back in the vertex shader.
// Blending matches three.js NormalBlending on a premultiplied canvas, double-sided, no depth writes.
// Uniform colours are converted sRGB → linear like THREE.Color does (the ShaderMaterial writes them raw).
// Extras for HMI use: perspective orbit camera or an orthographic top view (2D sensor layouts), an
// `intensity` fade, and optional additive glow particles (airflow, heat) drawn over the shell.
// C++ port: same GLSL → SPIR-V (Slang) with identical uniforms; XrayView becomes a viewport widget.
import { CV, S } from './controlvehicle.js';
import { M4 } from './gl3d.js';
import { Loop, Display } from '../core/util.js';

const GROUND_Z = 0.0914 - 0.50857;          // authored Z of the tyre contact patch (controlvehicle.js)

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
uniform mat4 uVP;
uniform float uS; uniform float uGZ;
out vec3 vNormalW; out vec3 vWorldPos; out vec3 vLocalPos;
void main() {
  // HMI (x left, y up, z fwd, display metres) → authored engine frame (x fwd, y left, z up, metres)
  vLocalPos = vec3(aPos.z, aPos.x, aPos.y) / uS + vec3(0.0, 0.0, uGZ);
  vWorldPos = aPos;
  vNormalW = normalize(aNor);
  gl_Position = uVP * vec4(aPos, 1.0);
}`;

// ---- XrayFragmentShader (verbatim maths; gl_FragColor → o, cameraPosition → uCam, + uIntensity) ----
const FS = `#version 300 es
precision highp float;
uniform vec3 uColor;
uniform vec3 uHotColor;
uniform float uTime;
uniform float uFrontZone;
uniform float uRearZone;
uniform float uWheelZone;
uniform vec3 uCam;
uniform float uIntensity;
in vec3 vNormalW; in vec3 vWorldPos; in vec3 vLocalPos;
out vec4 o;
void main() {
  vec3 V = normalize(uCam - vWorldPos);
  float fres = pow(1.0 - abs(dot(normalize(vNormalW), V)), 2.1);
  float scan = smoothstep(0.055, 0.0, abs(fract(vLocalPos.z * 0.42 - uTime * 0.22) - 0.5) - 0.44);
  float gx = smoothstep(0.96, 1.0, abs(sin(vLocalPos.x * 14.0)));
  float gy = smoothstep(0.96, 1.0, abs(sin(vLocalPos.y * 14.0)));
  float gz = smoothstep(0.96, 1.0, abs(sin(vLocalPos.z * 14.0)));
  float grid = max(gx * gy, max(gy * gz, gx * gz)) * 0.32;

  float frontMask = smoothstep(1.9, 2.95, vLocalPos.x) * uFrontZone;
  float rearMask  = (1.0 - smoothstep(-2.95, -1.9, vLocalPos.x)) * uRearZone;
  float wheelMask = smoothstep(0.75, 1.15, abs(vLocalPos.y)) * (1.0 - smoothstep(0.65, 1.05, vLocalPos.z)) * uWheelZone;
  float hot = clamp(frontMask + rearMask + wheelMask, 0.0, 1.0);
  float bandPulse = 0.65 + 0.35 * sin(uTime * 4.0 - vLocalPos.x * 3.0);

  // Smoky translucent perception shell with bright emissive sensor bands (front / rear / wheels)
  vec3 shellCol = uColor * (0.16 + fres * 0.85 + grid * 0.55 + scan * 0.35);
  vec3 hotCol   = uHotColor * (1.15 + bandPulse * 0.65);
  vec3 col      = mix(shellCol, hotCol, clamp(hot * (0.55 + grid * 0.9 + fres * 0.4), 0.0, 1.0));
  float alpha   = clamp(0.045 + fres * 0.28 + grid * 0.15 + scan * 0.08 + hot * (0.58 + grid * 0.25), 0.0, 0.92);
  o = vec4(col, alpha * uIntensity);
}`;

// soft additive glow billboards (x, y, z, size, r, g, b, a)
const PVS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aP;
layout(location=2) in vec4 aC;
uniform mat4 uVP; uniform vec3 uR; uniform vec3 uU;
out vec2 vUv; out vec4 vC;
void main() { vUv = aQ; vC = aC; gl_Position = uVP * vec4(aP.xyz + (uR * aQ.x + uU * aQ.y) * aP.w, 1.0); }`;
const PFS = `#version 300 es
precision highp float;
in vec2 vUv; in vec4 vC; out vec4 o;
void main() { float r = dot(vUv, vUv); float a = exp(-r * 4.2); if (a < 0.004) discard; o = vec4(vC.rgb * vC.a * a, 0.0); }`;

/** '#rrggbb' → linear-light rgb (what THREE.Color stores with colour management on). */
export function linearHex(hex) {
  const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
}
export const ZONES = { all: [1, 1, 1], front: [1, 0, 0], rear: [0, 1, 0], wheels: [0, 0, 1], none: [0, 0, 0], default: [1, 1, 0.6] };

function prog(gl, vs, fs) {
  const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}

export class XrayView {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{yaw?, pitch?, dist?, target?, fov?, ortho?:{hw:number, hh:number}, interactive?:boolean, autoRotate?:number,
   *          color?:string, hot?:string, zone?:string, maxParticles?:number, manual?:boolean, shiftY?:number}} o
   *   shiftY: off-centre lens (moves the car up the frame, e.g. above a control strip).
   *   manual: no own render loop — call render(t) yourself (layers that track a DOM rect).
   */
  constructor(canvas, o = {}) {
    this.canvas = canvas;
    this.cam = { yaw: o.yaw ?? 0.8, pitch: o.pitch ?? 0.45, dist: o.dist ?? 8, target: o.target ? [...o.target] : [0, 0.45, 0], fov: o.fov ?? 0.6 };
    this.goal = { yaw: this.cam.yaw, pitch: this.cam.pitch, dist: this.cam.dist };
    this.ortho = o.ortho || null; this.shiftY = o.shiftY || 0; this.autoRotate = o.autoRotate || 0; this.intensity = 1;
    this.color = linearHex(o.color || '#22d3ee'); this.hot = linearHex(o.hot || '#a5f3fc');
    this.zones = [...(ZONES[o.zone || 'default'] || ZONES.default)]; this.zGoal = [...this.zones];
    this.pMax = o.maxParticles || 0; this.particles = this.pMax ? new Float32Array(this.pMax * 8) : null; this.pCount = 0;
    this.onFrame = null; this.t0 = performance.now();
    const gl = this.gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: !!o.manual });
    this.ok = !!gl && CV.ready && !!CV.tris;
    if (!this.ok) return;
    try { this._init(); } catch (e) { console.warn('[XrayView]', e); this.ok = false; return; }
    if (o.interactive) this._input();
    if (!o.manual) { this._loop = (dt, t) => this._tick(dt, t); Loop.add(this._loop); }
  }
  setZone(z) { this.zGoal = [...(typeof z === 'string' ? (ZONES[z] || ZONES.all) : z)]; }
  setColors(color, hot) { if (color) this.color = linearHex(color); if (hot) this.hot = linearHex(hot); }
  view(yaw, pitch, dist) { this.goal.yaw = yaw; this.goal.pitch = pitch; if (dist) this.goal.dist = dist; }
  destroy() { Loop.remove(this._loop); this.dead = true; try { this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* ignore */ } }

  _init() {
    const gl = this.gl, T = CV.tris, n = T.count;
    this.sh = prog(gl, VS, FS);
    const v = new Float32Array(n * 18);
    for (let i = 0; i < n * 3; i++) { v.set(T.pos.subarray(i * 3, i * 3 + 3), i * 6); v.set(T.nrm.subarray(i * 3, i * 3 + 3), i * 6 + 3); }
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    this.nVert = n * 3;
    if (this.pMax) {
      this.ph = prog(gl, PVS, PFS);
      this.pVao = gl.createVertexArray(); gl.bindVertexArray(this.pVao);
      const q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.pBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.pBuf); gl.bufferData(gl.ARRAY_BUFFER, this.particles.byteLength, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(1, 1);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(2, 1);
    }
    gl.bindVertexArray(null);
  }
  _input() {
    let d = null; const c = this.canvas;
    c.addEventListener('pointerdown', (e) => { d = { x: e.clientX, y: e.clientY, yaw: this.goal.yaw, pitch: this.goal.pitch }; this.userT = performance.now(); try { c.setPointerCapture(e.pointerId); } catch { /* synthetic */ } });
    c.addEventListener('pointermove', (e) => { if (!d) return; const s = Display.scale || 1; this.goal.yaw = d.yaw - (e.clientX - d.x) / s * 0.006; this.goal.pitch = Math.max(-0.05, Math.min(1.45, d.pitch + (e.clientY - d.y) / s * 0.004)); this.userT = performance.now(); });
    const up = () => { d = null; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { this.goal.dist = Math.max(4, Math.min(14, this.goal.dist * (1 + Math.sign(e.deltaY) * 0.08))); e.preventDefault(); }, { passive: false });
  }
  visible() {
    const c = this.canvas; if (!c.isConnected || c.offsetParent === null) return false;
    if (document.getElementById('device')?.dataset.saver === 'on') return false;
    const win = c.closest('.app-window'); if (win && !win.classList.contains('active')) return false;
    return true;
  }
  _tick(dt, t) {
    if (this.dead || !this.visible()) return;
    const c = this.cam, g = this.goal, k = 1 - Math.exp(-dt * 5);
    if (this.autoRotate && !(performance.now() - (this.userT || 0) < 4000)) g.yaw += this.autoRotate * dt;
    c.yaw += (g.yaw - c.yaw) * k; c.pitch += (g.pitch - c.pitch) * k; c.dist += (g.dist - c.dist) * k;
    this.onFrame?.(dt, (t - this.t0) / 1000);
    this.render();
  }
  /** Draw one frame at the canvas' CSS size (w, h optional overrides). */
  render(w = this.canvas.offsetWidth, h = this.canvas.offsetHeight) {
    if (!this.ok || this.dead || !w || !h) return;
    const gl = this.gl, ratio = Math.min(2, (window.devicePixelRatio || 1) * (Display.scale || 1));
    const W = Math.max(1, Math.round(w * ratio)), H = Math.max(1, Math.round(h * ratio));
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    const time = (performance.now() - this.t0) / 1000, c = this.cam;
    for (let i = 0; i < 3; i++) this.zones[i] += (this.zGoal[i] - this.zones[i]) * 0.12;
    let eye, VP, V;
    if (this.ortho) {        // top view, nose up, car's left on screen-left (matches the 2D top-view bakes)
      const { hw, hh } = this.ortho; eye = [0, 12, 0];
      V = M4.lookAt(eye, [0, 0, 0], [0, 0, 1]); VP = M4.mul(M4.ortho(-hw, hw, -hh, hh, 0.1, 40), V);
    } else {
      const tg = c.target; eye = [tg[0] + Math.sin(c.yaw) * Math.cos(c.pitch) * c.dist, tg[1] + Math.sin(c.pitch) * c.dist, tg[2] + Math.cos(c.yaw) * Math.cos(c.pitch) * c.dist];
      V = M4.lookAt(eye, tg, [0, 1, 0]); const Pm = M4.persp(c.fov, w / h, 0.1, 100); if (this.shiftY) Pm[9] = -this.shiftY; VP = M4.mul(Pm, V);
    }
    this.eye = eye; this.VP = VP;
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.depthMask(false);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const { p, u } = this.sh; gl.useProgram(p);
    gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform1f(u.uS, S); gl.uniform1f(u.uGZ, GROUND_Z);
    gl.uniform3fv(u.uColor, this.color); gl.uniform3fv(u.uHotColor, this.hot); gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uFrontZone, this.zones[0]); gl.uniform1f(u.uRearZone, this.zones[1]); gl.uniform1f(u.uWheelZone, this.zones[2]);
    gl.uniform3fv(u.uCam, eye); gl.uniform1f(u.uIntensity, this.intensity);
    gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, this.nVert);
    const n = Math.min(this.pMax, this.pCount);
    if (n) {
      gl.blendFunc(gl.ONE, gl.ONE);
      const q = this.ph; gl.useProgram(q.p);
      gl.uniformMatrix4fv(q.u.uVP, false, VP); gl.uniform3f(q.u.uR, V[0], V[4], V[8]); gl.uniform3f(q.u.uU, V[1], V[5], V[9]);
      gl.bindVertexArray(this.pVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.pBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.particles, 0, n * 8);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
    }
    gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.depthMask(true);
  }
}

/**
 * Live x-ray layer for 2D (SVG) sensor views: follows a placeholder element (the `.xr-img` image that
 * carTop({xray}) emits, in the 200×440 top-view car box), hides it and draws the shader-rendered car in
 * an orthographic top view exactly over it, behind the SVG overlays. The canvas is a sibling placed just
 * before the host, so innerHTML re-renders of the host don't remove it.
 */
export class XrayLayer {
  constructor(host, { zone = 'all', color, hot, hw, hh } = {}) {
    this.host = host;
    this.canvas = document.createElement('canvas'); this.canvas.className = 'xr-layer';
    this.view = new XrayView(this.canvas, { ortho: { hw, hh }, zone, color, hot, manual: true });
    if (!this.view.ok) return;
    host.classList.add('xr-host', 'xr-live');
    this._loop = () => this.frame(); Loop.add(this._loop);
  }
  setZone(z) { if (this.view.ok) this.view.setZone(z); }
  frame() {
    const host = this.host, cv = this.canvas;
    if (!host.isConnected) return;
    // the canvas lives next to the host (the host's innerHTML is re-rendered every update)
    if (cv.nextElementSibling !== host) host.before(cv);
    const par = cv.offsetParent, img = host.querySelector('.xr-img'), v = this.view;
    if (!img || !par || !v.visible()) return;
    const pr = par.getBoundingClientRect(), r = img.getBoundingClientRect(), k = pr.width / (par.offsetWidth || 1) || 1;
    const x = (r.left - pr.left) / k + par.scrollLeft, y = (r.top - pr.top) / k + par.scrollTop, w = r.width / k, h = r.height / k;
    if (w < 2 || h < 2) return;
    const st = cv.style, key = `${x.toFixed(1)},${y.toFixed(1)},${w.toFixed(1)},${h.toFixed(1)}`;
    if (this._key !== key) { this._key = key; st.left = x + 'px'; st.top = y + 'px'; st.width = w + 'px'; st.height = h + 'px'; }
    v.render(w, h);
  }
  destroy() { Loop.remove(this._loop); this.view?.destroy(); this.canvas.remove(); this.host.classList.remove('xr-host', 'xr-live'); }
}
