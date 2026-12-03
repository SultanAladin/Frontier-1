// ============================================================================
// gpucore.js — WebGPU renderer core for the Level 2 demo.
//
// Uses the SHIPPED WebGPU vertex model: pipelines declare explicit
// vertex.buffers[] layouts (arrayStride / stepMode / shaderLocation) and
// buffers are bound per-draw with setVertexBuffer(slot) / setIndexBuffer().
// Bind groups carry only uniform buffers (global camera/light data + per-draw
// model matrices).
//
// Pipelines: sky, earth, opaque mesh (instanced), glass, particles (additive
// + alpha), bloom chain (bright -> half-res blur -> quarter-res blur),
// composite (ACES-ish tonemap + vignette + grain).
// ============================================================================

import {
  MESH_VS, MESH_FS, GLASS_FS, SKY_VS, SKY_FS, EARTH_VS, EARTH_FS,
  PART_VS, PART_FS_ADD, PART_FS_ALPHA, FS_VS, BRIGHT_FS, BLUR_FS, COMPOSITE_FS,
} from './shaders.js';
import { buildUnitBox, buildUnitCylinder, buildUnitSphere } from './builder.js';

const MESH_STRIDE = 56;   // pos3 nrm3 alb4 emi4  (14 floats)
const INST_STRIDE = 96;   // mat4(4x4) + alb4 + emi4 (24 floats)
const PART_STRIDE = 64;   // posSize4 col4 vel4 par4 (16 floats)

// per-vertex attribute layout shared by all ship/mesh geometry
const MESH_ATTRS = [
  { format: 'float32x3', offset: 0, shaderLocation: 0 },   // pos
  { format: 'float32x3', offset: 12, shaderLocation: 1 },  // nrm
  { format: 'float32x4', offset: 24, shaderLocation: 2 },  // alb (rgb + fx seed)
  { format: 'float32x4', offset: 40, shaderLocation: 3 },  // emis (rgb)
];
// per-instance attribute layout (mat4 columns + albedo + emissive/blink)
const INST_ATTRS = [
  { format: 'float32x4', offset: 0, shaderLocation: 4 },
  { format: 'float32x4', offset: 16, shaderLocation: 5 },
  { format: 'float32x4', offset: 32, shaderLocation: 6 },
  { format: 'float32x4', offset: 48, shaderLocation: 7 },
  { format: 'float32x4', offset: 64, shaderLocation: 8 },
  { format: 'float32x4', offset: 80, shaderLocation: 9 },
];

function interleaveMesh(m) {
  const n = m.vc;
  const out = new Float32Array(n * 14);
  for (let i = 0; i < n; i++) {
    const o = i * 14;
    out[o] = m.pos[i * 3]; out[o + 1] = m.pos[i * 3 + 1]; out[o + 2] = m.pos[i * 3 + 2];
    out[o + 3] = m.nrm[i * 3]; out[o + 4] = m.nrm[i * 3 + 1]; out[o + 5] = m.nrm[i * 3 + 2];
    out[o + 6] = m.col[i * 4]; out[o + 7] = m.col[i * 4 + 1];
    out[o + 8] = m.col[i * 4 + 2]; out[o + 9] = m.col[i * 4 + 3];
    out[o + 10] = m.emis[i * 4]; out[o + 11] = m.emis[i * 4 + 1];
    out[o + 12] = m.emis[i * 4 + 2]; out[o + 13] = m.emis[i * 4 + 3];
  }
  return out;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ok = false;
  }

  async init() {
    if (!navigator.gpu) {
      throw new Error('WebGPU is not available in this browser. Try Chrome/Edge 113+, Firefox 141+, or Safari 26+.');
    }
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) throw new Error('No WebGPU adapter found (GPU blocked?).');
    this.adapter = adapter;
    const device = await adapter.requestDevice();
    device.addEventListener?.('uncapturederror', (e) => {
      console.error('[WebGPU uncaptured error]', e.error?.message || e);
    });
    this.device = device;

    this.ctx = this.canvas.getContext('webgpu');
    this.swapFormat = navigator.gpu.getPreferredCanvasFormat();
    this.colorFormat = 'rgba16float';
    this.depthFormat = 'depth24plus';
    this.msaa = device.limits.maxSampleCount >= 4 ? 4 : 1;
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.75);

    this._makeLayouts();
    this._makeSampler();
    try {
      this._makePipelines();
    } catch (err) {
      const detail = await this._dumpShaderErrors();
      throw new Error('Pipeline creation failed.\n' + detail + '\n' + (err?.message || err));
    }
    this.resize();
    this.ok = true;
  }

  _makeLayouts() {
    const d = this.device;
    // group 0 everywhere: Global (camera + lights + phase uniforms)
    this.L_global = d.createBindGroupLayout({
      entries: [{
        binding: 0,
        visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
        buffer: { type: 'uniform' },
      }],
    });
    // group 1 for meshes/particles: per-draw uniform (model matrix)
    this.L_draw = d.createBindGroupLayout({
      entries: [{
        binding: 0,
        visibility: GPUShaderStage.VERTEX,
        buffer: { type: 'uniform' },
      }],
    });
    this.L_fx = d.createBindGroupLayout({
      entries: [{
        binding: 0,
        visibility: GPUShaderStage.FRAGMENT,
        buffer: { type: 'uniform' },
      }],
    });
    this.L_tex = d.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      ],
    });
    this.L_comp = d.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
      ],
    });
  }

  _makeSampler() {
    this.sampler = this.device.createSampler({
      magFilter: 'linear', minFilter: 'linear',
      addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge',
    });
  }

  async _dumpShaderErrors(failedMod) {
    const mods = [
      ['meshVS', this.modMeshVS], ['meshFS', this.modMeshFS], ['glassFS', this.modGlassFS],
      ['skyVS', this.modSkyVS], ['skyFS', this.modSkyFS],
      ['earthVS', this.modEarthVS], ['earthFS', this.modEarthFS],
      ['partVS', this.modPartVS], ['partAddFS', this.modPartAddFS], ['partAlphaFS', this.modPartAlphaFS],
      ['fsVS', this.modFSVS], ['brightFS', this.modBrightFS], ['blurFS', this.modBlurFS], ['compFS', this.modCompFS],
    ];
    const out = [];
    for (const [name, mod] of mods) {
      try {
        const info = await mod.getCompilationInfo();
        for (const m of info.messages) {
          if (m.type === 'error') {
            out.push(`${name}:${m.lineNum}:${m.linePos} ${m.message}`);
          }
        }
      } catch { /* module already consumed */ }
    }
    return out.join('\n') || 'shader compilation failed (no details)';
  }

  _makePipelines() {
    const d = this.device;
    const mk = (src) => d.createShaderModule({ code: src });
    const sceneTargets = [{ format: this.colorFormat }];
    const meshVB = { arrayStride: MESH_STRIDE, stepMode: 'vertex', attributes: MESH_ATTRS };
    const instVB = { arrayStride: INST_STRIDE, stepMode: 'instance', attributes: INST_ATTRS };
    const depthOn = { format: this.depthFormat, depthWriteEnabled: true, depthCompare: 'less' };
    const depthTest = { format: this.depthFormat, depthWriteEnabled: false, depthCompare: 'less' };

    this.modMeshVS = mk(MESH_VS);
    this.modMeshFS = mk(MESH_FS);
    this.modGlassFS = mk(GLASS_FS);
    this.modSkyVS = mk(SKY_VS);
    this.modSkyFS = mk(SKY_FS);
    this.modEarthVS = mk(EARTH_VS);
    this.modEarthFS = mk(EARTH_FS);
    this.modPartVS = mk(PART_VS);
    this.modPartAddFS = mk(PART_FS_ADD);
    this.modPartAlphaFS = mk(PART_FS_ALPHA);
    this.modFSVS = mk(FS_VS);
    this.modBrightFS = mk(BRIGHT_FS);
    this.modBlurFS = mk(BLUR_FS);
    this.modCompFS = mk(COMPOSITE_FS);

    const L2 = [this.L_global, this.L_draw];

    this.pipeOpaque = d.createRenderPipeline({
      layout: d.createPipelineLayout({ bindGroupLayouts: L2 }),
      vertex: { module: this.modMeshVS, entryPoint: 'meshVS', buffers: [meshVB, instVB] },
      fragment: { module: this.modMeshFS, entryPoint: 'meshFS', targets: sceneTargets },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: depthOn,
      multisample: { count: this.msaa },
    });
    this.pipeGlass = d.createRenderPipeline({
      layout: d.createPipelineLayout({ bindGroupLayouts: L2 }),
      vertex: { module: this.modMeshVS, entryPoint: 'meshVS', buffers: [meshVB, instVB] },
      fragment: {
        module: this.modGlassFS, entryPoint: 'glassFS',
        targets: [{
          format: this.colorFormat,
          blend: {
            color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
            alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
          },
        }],
      },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: depthTest,
      multisample: { count: this.msaa },
    });
    this.pipeSky = d.createRenderPipeline({
      layout: d.createPipelineLayout({ bindGroupLayouts: [this.L_global] }),
      vertex: { module: this.modSkyVS, entryPoint: 'skyVS' },
      fragment: { module: this.modSkyFS, entryPoint: 'skyFS', targets: sceneTargets },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: { format: this.depthFormat, depthWriteEnabled: false, depthCompare: 'always' },
      multisample: { count: this.msaa },
    });
    this.pipeEarth = d.createRenderPipeline({
      layout: d.createPipelineLayout({ bindGroupLayouts: [this.L_global] }),
      vertex: {
        module: this.modEarthVS, entryPoint: 'earthVS',
        buffers: [{ arrayStride: MESH_STRIDE, stepMode: 'vertex', attributes: [MESH_ATTRS[0]] }],
      },
      fragment: { module: this.modEarthFS, entryPoint: 'earthFS', targets: sceneTargets },
      primitive: { topology: 'triangle-list', cullMode: 'back' },
      depthStencil: depthOn,
      multisample: { count: this.msaa },
    });
    const partVB = { arrayStride: 8, stepMode: 'vertex', attributes: [{ format: 'float32x2', offset: 0, shaderLocation: 0 }] };
    const partInst = {
      arrayStride: PART_STRIDE, stepMode: 'instance',
      attributes: [
        { format: 'float32x4', offset: 0, shaderLocation: 1 },
        { format: 'float32x4', offset: 16, shaderLocation: 2 },
        { format: 'float32x4', offset: 32, shaderLocation: 3 },
        { format: 'float32x4', offset: 48, shaderLocation: 4 },
      ],
    };
    const partBlendAdd = {
      color: { srcFactor: 'one', dstFactor: 'one' },
      alpha: { srcFactor: 'one', dstFactor: 'one' },
    };
    const partBlendAlpha = {
      color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
      alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
    };
    this.pipePartAdd = d.createRenderPipeline({
      layout: d.createPipelineLayout({ bindGroupLayouts: L2 }),
      vertex: { module: this.modPartVS, entryPoint: 'partVS', buffers: [partVB, partInst] },
      fragment: { module: this.modPartAddFS, entryPoint: 'partAddFS', targets: [{ format: this.colorFormat, blend: partBlendAdd }] },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: depthTest,
      multisample: { count: this.msaa },
    });
    this.pipePartAlpha = d.createRenderPipeline({
      layout: d.createPipelineLayout({ bindGroupLayouts: L2 }),
      vertex: { module: this.modPartVS, entryPoint: 'partVS', buffers: [partVB, partInst] },
      fragment: { module: this.modPartAlphaFS, entryPoint: 'partAlphaFS', targets: [{ format: this.colorFormat, blend: partBlendAlpha }] },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: depthTest,
      multisample: { count: this.msaa },
    });

    // ---- post pipelines (no depth, no vertex buffers) ----
    this.pipeBright = d.createRenderPipeline({
      layout: d.createPipelineLayout({ bindGroupLayouts: [this.L_fx, this.L_tex] }),
      vertex: { module: this.modFSVS, entryPoint: 'fsVS' },
      fragment: { module: this.modBrightFS, entryPoint: 'brightFS', targets: [{ format: this.colorFormat }] },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
    });
    this.pipeBlur = d.createRenderPipeline({
      layout: d.createPipelineLayout({ bindGroupLayouts: [this.L_fx, this.L_tex] }),
      vertex: { module: this.modFSVS, entryPoint: 'fsVS' },
      fragment: { module: this.modBlurFS, entryPoint: 'blurFS', targets: [{ format: this.colorFormat }] },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
    });
    this.pipeComp = d.createRenderPipeline({
      layout: d.createPipelineLayout({ bindGroupLayouts: [this.L_fx, this.L_comp] }),
      vertex: { module: this.modFSVS, entryPoint: 'fsVS' },
      fragment: { module: this.modCompFS, entryPoint: 'compFS', targets: [{ format: this.swapFormat }] },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
    });
  }

  // ------------------------------------------------------------ scene ----
  buildScene(level, sim) {
    const d = this.device;
    this.level = level;
    this.sim = sim;

    const makeMesh = (m) => {
      const data = interleaveMesh(m);
      const vb = d.createBuffer({ size: Math.max(4, data.byteLength), usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
      d.queue.writeBuffer(vb, 0, data);
      const ib = d.createBuffer({ size: Math.max(4, m.idx.byteLength), usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
      d.queue.writeBuffer(ib, 0, m.idx);
      return { vb, ib, vc: m.vc, ic: m.ic };
    };

    this.meshStatic = makeMesh(level.static);
    this.meshGlass = makeMesh(level.glass);
    this.meshBox = makeMesh(buildUnitBox());
    this.meshCyl = makeMesh(buildUnitCylinder(14));
    this.meshSphere = makeMesh(buildUnitSphere(24, 36));
    this.meshSections = level.sections.map((s) => makeMesh(s.mesh));

    // corner quad for particles (non-indexed, 6 verts)
    const corners = new Float32Array([
      -0.5, -0.5, 0.5, -0.5, 0.5, 0.5,
      -0.5, -0.5, 0.5, 0.5, -0.5, 0.5,
    ]);
    this.quadVB = d.createBuffer({ size: corners.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    d.queue.writeBuffer(this.quadVB, 0, corners);

    // dummy instance: identity matrix + white albedo/emissive
    const dummy = new Float32Array(24);
    dummy[0] = dummy[5] = dummy[10] = dummy[15] = 1;
    dummy[16] = dummy[17] = dummy[18] = 1;
    dummy[20] = dummy[21] = dummy[22] = 1;
    this.dummyInst = d.createBuffer({ size: dummy.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    d.queue.writeBuffer(this.dummyInst, 0, dummy);

    const mkInst = (max) => d.createBuffer({
      size: Math.max(4, max * INST_STRIDE), usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    this.instShipBoxes = mkInst(sim.shipBoxes.max);
    this.instShipCyls = mkInst(sim.shipCyls.max);
    this.instWorldBoxes = mkInst(sim.worldBoxes.max);
    this.instWorldCyls = mkInst(sim.worldCyls.max);

    const mkPart = (max) => d.createBuffer({
      size: Math.max(4, max * PART_STRIDE), usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    this.pInAdd = mkPart(sim.pIn.max);
    this.pInAlpha = mkPart(sim.pIn.max);
    this.pOutAdd = mkPart(sim.pOut.max);
    this.pOutAlpha = mkPart(sim.pOut.max);

    // uniform buffers
    this.globalUB = d.createBuffer({ size: 1200, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.rootUB = d.createBuffer({ size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.worldUB = d.createBuffer({ size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    {
      const ident = new Float32Array(20);
      ident[0] = ident[5] = ident[10] = ident[15] = 1;
      ident[16] = ident[17] = ident[18] = ident[19] = 1;
      d.queue.writeBuffer(this.worldUB, 0, ident);
    }
    this.sectionUBs = level.sections.map(() =>
      d.createBuffer({ size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }));
    this.partUBIn = d.createBuffer({ size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.partUBOut = d.createBuffer({ size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.fxUB = d.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });

    this.bgGlobal = d.createBindGroup({
      layout: this.L_global,
      entries: [{ binding: 0, resource: { buffer: this.globalUB } }],
    });
    this.bgFx = d.createBindGroup({
      layout: this.L_fx,
      entries: [{ binding: 0, resource: { buffer: this.fxUB } }],
    });
    const drawBG = (ub) => d.createBindGroup({
      layout: this.L_draw,
      entries: [{ binding: 0, resource: { buffer: ub } }],
    });
    this.bgRoot = drawBG(this.rootUB);
    this.bgWorld = drawBG(this.worldUB);
    this.bgSections = this.sectionUBs.map(drawBG);
    this.bgPartIn = drawBG(this.partUBIn);
    this.bgPartOut = drawBG(this.partUBOut);

    // scratch
    this._global = new Float32Array(300);
    this._fx = new Float32Array(12);
    this._rootMat = new Float32Array(20);
    this._secMat = new Float32Array(20);
    this._partMatIn = new Float32Array(20);
    this._partMatOut = new Float32Array(20);
    this._partMatOut[0] = this._partMatOut[5] = this._partMatOut[10] = this._partMatOut[15] = 1;
    this._partMatOut[16] = this._partMatOut[17] = this._partMatOut[18] = this._partMatOut[19] = 1;
  }

  // ----------------------------------------------------------- resize ----
  resize() {
    const d = this.device;
    const cw = this.canvas.clientWidth || 960;
    const ch = this.canvas.clientHeight || 540;
    const w = Math.max(2, Math.floor(cw * this.dpr));
    const h = Math.max(2, Math.floor(ch * this.dpr));
    if (w === this._w && h === this._h && this.sceneTex) return;
    this._w = w; this._h = h;
    this.canvas.width = w; this.canvas.height = h;
    this.ctx.configure({ device: d, format: this.swapFormat, alphaMode: 'opaque' });

    const mkTex = (cw2, ch2, sampleCount = 1, depth = false) => d.createTexture({
      size: { width: cw2, height: ch2 },
      sampleCount,
      format: depth ? this.depthFormat : this.colorFormat,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | (depth ? 0 : GPUTextureUsage.TEXTURE_BINDING),
    });

    if (this.sceneTex) {
      this.sceneTex.destroy(); this.msaaColor.destroy(); this.depthTex.destroy();
      this.bloomA.destroy(); this.bloomB.destroy(); this.bloomQA.destroy(); this.bloomQB.destroy();
    }
    this.sceneTex = mkTex(w, h);
    if (this.msaa > 1) {
      this.msaaColor = mkTex(w, h, this.msaa);
      this.depthTex = mkTex(w, h, this.msaa, true);
    } else {
      this.msaaColor = this.sceneTex;
      this.depthTex = mkTex(w, h, 1, true);
    }
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
    const qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2);
    this.bloomA = mkTex(hw, hh);
    this.bloomB = mkTex(hw, hh);
    this.bloomQA = mkTex(qw, qh);
    this.bloomQB = mkTex(qw, qh);
    this._half = { w: hw, h: hh };
    this._quarter = { w: qw, h: qh };
    this._colorView = this.msaaColor.createView();
    this._sceneView = this.sceneTex.createView();
    this._depthView = this.depthTex.createView();

    this._makePassBindGroups();
  }

  _makePassBindGroups() {
    const d = this.device;
    const texBG = (tex) => d.createBindGroup({
      layout: this.L_tex,
      entries: [
        { binding: 0, resource: tex.createView() },
        { binding: 1, resource: this.sampler },
      ],
    });
    this.bgBright = texBG(this.sceneTex);
    this.bgBlurA = texBG(this.bloomA);
    this.bgBlurB = texBG(this.bloomB);
    this.bgBlurQA = texBG(this.bloomQA);
    this.bgBlurQB = texBG(this.bloomQB);
    this.bgComp = d.createBindGroup({
      layout: this.L_comp,
      entries: [
        { binding: 0, resource: this.sceneTex.createView() },
        { binding: 1, resource: this.sampler },
        { binding: 2, resource: this.bloomA.createView() },
        { binding: 3, resource: this.bloomQA.createView() },
      ],
    });
  }

  // ----------------------------------------------------------- render ----
  render(sim, cam, time) {
    const d = this.device;
    if (!this.ok) return;
    const q = d.queue;

    // ---- pack global uniforms ----
    const g = this._global;
    g.fill(0);
    g.set(cam.viewProj, 0);
    g.set(cam.view, 16);
    g.set(cam.proj, 32);
    g[48] = cam.pos[0]; g[49] = cam.pos[1]; g[50] = cam.pos[2]; g[51] = 1;
    g[52] = cam.right[0]; g[53] = cam.right[1]; g[54] = cam.right[2]; g[55] = cam.aspect;
    g[56] = cam.up[0]; g[57] = cam.up[1]; g[58] = cam.up[2]; g[59] = 0;
    g[60] = cam.fwd[0]; g[61] = cam.fwd[1]; g[62] = cam.fwd[2]; g[63] = cam.tanHalfFov;
    const u = sim.uni;
    g[64] = time; g[65] = u.power; g[66] = u.emergency; g[67] = 1.06;
    g[68] = u.fogColor[0]; g[69] = u.fogColor[1]; g[70] = u.fogColor[2]; g[71] = u.fogDensity;
    g[72] = u.atmoAmount; g[73] = 0; g[74] = u.reentry; g[75] = sim.spinFactor;
    g[76] = u.sunDir[0]; g[77] = u.sunDir[1]; g[78] = u.sunDir[2]; g[79] = 0;
    g[80] = u.earthCenter[0]; g[81] = u.earthCenter[1]; g[82] = u.earthCenter[2]; g[83] = u.earthRadius;
    g[84] = u.gravityDir[0]; g[85] = u.gravityDir[1]; g[86] = u.gravityDir[2]; g[87] = u.gravityMag;
    g[88] = u.ambientSky[0]; g[89] = u.ambientSky[1]; g[90] = u.ambientSky[2]; g[91] = u.ambientInt;
    g[92] = u.ambientGround[0]; g[93] = u.ambientGround[1]; g[94] = u.ambientGround[2]; g[95] = u.ambientInt * 0.8;
    g[96] = u.rollDeg; g[97] = u.tumbleRate; g[98] = u.phaseId; g[99] = u.phaseProg;
    g[100] = this._w; g[101] = this._h; g[102] = this.dpr; g[103] = 0;
    g[104] = 0; // light count, set below

    // ---- lights: score, sort, cap at 24 ----
    const lights = [];
    for (const L of sim.lights) {
      const dx = L.p[0] - cam.pos[0], dy = L.p[1] - cam.pos[1], dz = L.p[2] - cam.pos[2];
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const score = (L.inten * L.pri) / (1 + dist / 45);
      if (score < 0.004 || dist > L.rad * 4 + 120) continue;
      lights.push({ L, score });
    }
    lights.sort((a, b) => b.score - a.score);
    const nl = Math.min(24, lights.length);
    for (let i = 0; i < nl; i++) {
      const L = lights[i].L;
      g[108 + i * 4] = L.p[0]; g[109 + i * 4] = L.p[1]; g[110 + i * 4] = L.p[2]; g[111 + i * 4] = 0;
      g[204 + i * 4] = L.c[0] * L.inten; g[205 + i * 4] = L.c[1] * L.inten;
      g[206 + i * 4] = L.c[2] * L.inten; g[207 + i * 4] = L.rad;
    }
    g[104] = nl;
    q.writeBuffer(this.globalUB, 0, g);

    // ---- per-frame model matrices ----
    this._packMat(sim.shipRoot, this._rootMat);
    q.writeBuffer(this.rootUB, 0, this._rootMat);
    this._packMat(sim.shipRoot, this._partMatIn);
    q.writeBuffer(this.partUBIn, 0, this._partMatIn);
    q.writeBuffer(this.partUBOut, 0, this._partMatOut);
    for (let i = 0; i < sim.sections.length; i++) {
      const m = mulM4(sim.shipRoot, sim.sections[i].matrix);
      this._packMat(m, this._secMat);
      q.writeBuffer(this.sectionUBs[i], 0, this._secMat);
    }

    // ---- dynamic instance uploads ----
    if (sim.shipBoxes.count > 0) q.writeBuffer(this.instShipBoxes, 0, sim.shipBoxes.data, 0, sim.shipBoxes.count * 24);
    if (sim.shipCyls.count > 0) q.writeBuffer(this.instShipCyls, 0, sim.shipCyls.data, 0, sim.shipCyls.count * 24);
    if (sim.worldBoxes.count > 0) q.writeBuffer(this.instWorldBoxes, 0, sim.worldBoxes.data, 0, sim.worldBoxes.count * 24);
    if (sim.worldCyls.count > 0) q.writeBuffer(this.instWorldCyls, 0, sim.worldCyls.data, 0, sim.worldCyls.count * 24);
    if (sim.pIn.addN > 0) q.writeBuffer(this.pInAdd, 0, sim.pIn.addBuf, 0, sim.pIn.addN * 16);
    if (sim.pIn.alphaN > 0) q.writeBuffer(this.pInAlpha, 0, sim.pIn.alphaBuf, 0, sim.pIn.alphaN * 16);
    if (sim.pOut.addN > 0) q.writeBuffer(this.pOutAdd, 0, sim.pOut.addBuf, 0, sim.pOut.addN * 16);
    if (sim.pOut.alphaN > 0) q.writeBuffer(this.pOutAlpha, 0, sim.pOut.alphaBuf, 0, sim.pOut.alphaN * 16);

    // ---- command encoding ----
    const hasErrScope = typeof d.pushErrorScope === 'function' && typeof d.popErrorScope === 'function';
    if (hasErrScope) d.pushErrorScope('validation');
    const enc = d.createCommandEncoder();
    const colorAttach = {
      view: this._colorView,
      clearValue: { r: 0, g: 0, b: 0, a: 1 },
      loadOp: 'clear',
      storeOp: 'store',
    };
    // MSAA resolves automatically at store time into the single-sample target
    if (this.msaa > 1) colorAttach.resolveTarget = this._sceneView;
    const rp = enc.beginRenderPass({
      colorAttachments: [colorAttach],
      depthStencilAttachment: {
        view: this._depthView,
        depthClearValue: 1.0,
        depthLoadOp: 'clear',
        depthStoreOp: 'store',
      },
    });

    let curVB = [null, null];
    let curIB = null;
    const setVB = (slot, buf) => {
      if (curVB[slot] !== buf) { rp.setVertexBuffer(slot, buf); curVB[slot] = buf; }
    };
    const setIB = (buf) => {
      if (curIB !== buf) { rp.setIndexBuffer(buf, 'uint32'); curIB = buf; }
    };

    // sky
    rp.setPipeline(this.pipeSky);
    rp.setBindGroup(0, this.bgGlobal);
    rp.draw(3);

    // earth
    if (this.meshSphere.ic > 0) {
      rp.setPipeline(this.pipeEarth);
      rp.setBindGroup(0, this.bgGlobal);
      setVB(0, this.meshSphere.vb);
      setIB(this.meshSphere.ib);
      rp.drawIndexed(this.meshSphere.ic, 1);
    }

    // static ship
    rp.setPipeline(this.pipeOpaque);
    rp.setBindGroup(0, this.bgGlobal);
    rp.setBindGroup(1, this.bgRoot);
    setVB(0, this.meshStatic.vb);
    setVB(1, this.dummyInst);
    setIB(this.meshStatic.ib);
    rp.drawIndexed(this.meshStatic.ic, 1);

    // swaying / detachable sections
    for (let i = 0; i < this.bgSections.length; i++) {
      rp.setBindGroup(1, this.bgSections[i]);
      setVB(0, this.meshSections[i].vb);
      setVB(1, this.dummyInst);
      setIB(this.meshSections[i].ib);
      rp.drawIndexed(this.meshSections[i].ic, 1);
    }

    // dynamic ship instances (ship-local space — root bind group)
    rp.setBindGroup(1, this.bgRoot);
    if (sim.shipBoxes.count > 0) {
      setVB(0, this.meshBox.vb);
      setVB(1, this.instShipBoxes);
      setIB(this.meshBox.ib);
      rp.drawIndexed(this.meshBox.ic, sim.shipBoxes.count);
    }
    if (sim.shipCyls.count > 0) {
      setVB(0, this.meshCyl.vb);
      setVB(1, this.instShipCyls);
      setIB(this.meshCyl.ib);
      rp.drawIndexed(this.meshCyl.ic, sim.shipCyls.count);
    }
    // world-space dynamics (plates, debris) — identity model
    if (sim.worldBoxes.count > 0) {
      rp.setBindGroup(1, this.bgWorld);
      setVB(0, this.meshBox.vb);
      setVB(1, this.instWorldBoxes);
      setIB(this.meshBox.ib);
      rp.drawIndexed(this.meshBox.ic, sim.worldBoxes.count);
    }
    if (sim.worldCyls.count > 0) {
      rp.setBindGroup(1, this.bgWorld);
      setVB(0, this.meshCyl.vb);
      setVB(1, this.instWorldCyls);
      setIB(this.meshCyl.ib);
      rp.drawIndexed(this.meshCyl.ic, sim.worldCyls.count);
    }

    // glass windows (transparent, after opaque, before particles)
    rp.setPipeline(this.pipeGlass);
    rp.setBindGroup(0, this.bgGlobal);
    rp.setBindGroup(1, this.bgRoot);
    setVB(0, this.meshGlass.vb);
    setVB(1, this.dummyInst);
    setIB(this.meshGlass.ib);
    rp.drawIndexed(this.meshGlass.ic, 1);

    // particles: alpha smoke first, then additive glow
    if (sim.pIn.alphaN > 0 || sim.pOut.alphaN > 0) {
      rp.setPipeline(this.pipePartAlpha);
      rp.setBindGroup(0, this.bgGlobal);
      setVB(0, this.quadVB);
      if (sim.pIn.alphaN > 0) {
        rp.setBindGroup(1, this.bgPartIn);
        setVB(1, this.pInAlpha);
        rp.draw(6, sim.pIn.alphaN);
      }
      if (sim.pOut.alphaN > 0) {
        rp.setBindGroup(1, this.bgPartOut);
        setVB(1, this.pOutAlpha);
        rp.draw(6, sim.pOut.alphaN);
      }
    }
    if (sim.pIn.addN > 0 || sim.pOut.addN > 0) {
      rp.setPipeline(this.pipePartAdd);
      rp.setBindGroup(0, this.bgGlobal);
      setVB(0, this.quadVB);
      if (sim.pIn.addN > 0) {
        rp.setBindGroup(1, this.bgPartIn);
        setVB(1, this.pInAdd);
        rp.draw(6, sim.pIn.addN);
      }
      if (sim.pOut.addN > 0) {
        rp.setBindGroup(1, this.bgPartOut);
        setVB(1, this.pOutAdd);
        rp.draw(6, sim.pOut.addN);
      }
    }

    rp.end();

    // ---- bloom chain ----
    const fx = this._fx;
    const H = this._half, Q = this._quarter;
    const postPass = (pipeline, bg, target, params, dir, resW, resH) => {
      fx[0] = params[0]; fx[1] = params[1]; fx[2] = params[2]; fx[3] = params[3];
      fx[4] = dir[0]; fx[5] = dir[1]; fx[6] = dir[2]; fx[7] = dir[3];
      fx[8] = resW; fx[9] = resH; fx[10] = 0; fx[11] = 0;
      q.writeBuffer(this.fxUB, 0, fx);
      const p = enc.beginRenderPass({
        colorAttachments: [{ view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }],
      });
      p.setPipeline(pipeline);
      p.setBindGroup(0, this.bgFx);
      p.setBindGroup(1, bg);
      p.draw(3);
      p.end();
    };
    postPass(this.pipeBright, this.bgBright, this.bloomA, [1.0, 0.7, 0, 0], [0, 0, 0, 0], H.w, H.h);
    postPass(this.pipeBlur, this.bgBlurA, this.bloomB, [0, 0, 0, 0], [1.2 / H.w, 0, 0, 0], H.w, H.h);
    postPass(this.pipeBlur, this.bgBlurB, this.bloomA, [0, 0, 0, 0], [0, 1.2 / H.h, 0, 0], H.w, H.h);
    postPass(this.pipeBlur, this.bgBlurA, this.bloomQA, [0, 0, 0, 0], [1.0 / H.w, 0, 0, 0], Q.w, Q.h);
    postPass(this.pipeBlur, this.bgBlurQA, this.bloomQB, [0, 0, 0, 0], [1.2 / Q.w, 0, 0, 0], Q.w, Q.h);
    postPass(this.pipeBlur, this.bgBlurQB, this.bloomQA, [0, 0, 0, 0], [0, 1.2 / Q.h, 0, 0], Q.w, Q.h);

    // ---- composite to swapchain ----
    {
      fx[0] = 0; fx[1] = 0; fx[2] = 0.9; fx[3] = 1.0;   // bloomStrength, exposure
      fx[4] = time; fx[5] = 0; fx[6] = 0; fx[7] = 0;     // grain time in dir.x
      fx[8] = this._w; fx[9] = this._h; fx[10] = 0; fx[11] = 0;
      q.writeBuffer(this.fxUB, 0, fx);
      const p = enc.beginRenderPass({
        colorAttachments: [{
          view: this.ctx.getCurrentTexture().createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store',
        }],
      });
      p.setPipeline(this.pipeComp);
      p.setBindGroup(0, this.bgFx);
      p.setBindGroup(1, this.bgComp);
      p.draw(3);
      p.end();
    }

    d.queue.submit([enc.finish()]);
    if (hasErrScope) {
      d.popErrorScope().then((err) => {
        if (err) {
          console.error('[WebGPU validation]', err.message);
          this._showFatal('GPU validation error: ' + err.message);
        }
      });
    }

    this.stats = {
      lights: nl,
      instances: sim.shipBoxes.count + sim.worldBoxes.count,
      particles: sim.pIn.n + sim.pOut.n,
    };
  }

  _showFatal(msg) {
    if (this._fatalShown) return;
    this._fatalShown = true;
    const el = document.getElementById('fatal');
    if (el) {
      el.style.display = 'flex';
      const m = el.querySelector('.fatal-msg');
      if (m) m.textContent = msg;
    }
  }

  _packMat(m, out) {
    out[0] = m[0]; out[1] = m[1]; out[2] = m[2]; out[3] = m[3];
    out[4] = m[4]; out[5] = m[5]; out[6] = m[6]; out[7] = m[7];
    out[8] = m[8]; out[9] = m[9]; out[10] = m[10]; out[11] = m[11];
    out[12] = m[12]; out[13] = m[13]; out[14] = m[14]; out[15] = m[15];
    out[16] = 1; out[17] = 1; out[18] = 1; out[19] = 1;
  }
}

function mulM4(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    o[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return o;
}