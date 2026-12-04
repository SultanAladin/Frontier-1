// Native WebGPU + WebGL2 Physically-Based Industrial Mega-Factory Renderer
// Features:
//   - Cook-Torrance GGX Microfacet Specular + Smith Geometry + Schlick Fresnel
//   - Procedural Factory Epoxy Floor Shader with exact Red/White Diagonal "KEEP CLEAR" Safety Bays
//     (matching Reference Image 1!), Expansion Seams, Yellow Logistics Lane Lines, and Glossy Floor Reflections
//   - Multi-Source Architectural Lighting: Bright Overcast Clerestory Daylight + Ceiling LED Grid +
//     Warm Mech-Bay Octagonal Pedestal Uplight Bounce (matching Reference Image 3!) + Dynamic Welding Arc Point Lights
//   - Subtle Volumetric Interior Factory Mist & ACES Filmic Tone Mapping

import { VERTEX_STRIDE } from './geometry.js';
import { mat4PerspectiveZO, mat4PerspectiveNO, mat4Mul, mat4Invert } from './math.js';

const WGSL_SHADER = /* wgsl */`
struct SceneUniforms {
  viewProj : mat4x4<f32>,
  invViewProj : mat4x4<f32>,
  camPos : vec4<f32>,       // xyz = camera world pos, w = time
  envParams : vec4<f32>,    // x = lightingBlend (0=Daylight, 1=NightShift), y = prodSpeed, z = unused, w = aspect
  sunDir : vec4<f32>,
  pointLightsPos : array<vec4<f32>, 6>,
  pointLightsCol : array<vec4<f32>, 6>,
};

struct InstanceData {
  model : mat4x4<f32>,
  tint : vec4<f32>,
  extra : vec4<f32>,
};

@group(0) @binding(0) var<uniform> scene : SceneUniforms;
@group(0) @binding(1) var<storage, read> instances : array<InstanceData>;

struct SkyOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) ndc : vec2<f32>,
};

@vertex
fn vs_sky(@builtin(vertex_index) vid : u32) -> SkyOut {
  var positions = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 3.0, -1.0),
    vec2<f32>(-1.0,  3.0)
  );
  var out : SkyOut;
  let p = positions[vid];
  out.pos = vec4<f32>(p, 0.99999, 1.0);
  out.ndc = p;
  return out;
}

fn hash31(p : vec3<f32>) -> f32 {
  var p3 = fract(p * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

fn fbm3(p_in : vec3<f32>) -> f32 {
  var p = p_in;
  var v = 0.0;
  var a = 0.5;
  for (var i = 0; i < 4; i++) {
    let i0 = floor(p);
    let f = fract(p);
    let u = f * f * (3.0 - 2.0 * f);
    let n = mix(
      mix(mix(hash31(i0 + vec3(0,0,0)), hash31(i0 + vec3(1,0,0)), u.x),
          mix(hash31(i0 + vec3(0,1,0)), hash31(i0 + vec3(1,1,0)), u.x), u.y),
      mix(mix(hash31(i0 + vec3(0,0,1)), hash31(i0 + vec3(1,0,1)), u.x),
          mix(hash31(i0 + vec3(0,1,1)), hash31(i0 + vec3(1,1,1)), u.x), u.y), u.z
    );
    v += a * n;
    p = p * 2.07 + vec3<f32>(11.3, 7.1, 5.7);
    a *= 0.5;
  }
  return v;
}

// Industrial Exterior Daylight / Night-Shift Sky visible through Clerestory Windows & Skylights
fn evalSky(rayDir : vec3<f32>) -> vec3<f32> {
  let night = scene.envParams.x;
  let sunDir = normalize(scene.sunDir.xyz);
  let y = clamp(rayDir.y * 0.5 + 0.5, 0.0, 1.0);

  // Bright diffused architectural overcast sky (Reference Image 1!) vs Deep Blue Industrial Night
  let dayZenith = vec3<f32>(0.72, 0.82, 0.94);
  let dayHorizon = vec3<f32>(0.92, 0.95, 0.98);
  let daySky = mix(dayHorizon, dayZenith, pow(y, 0.65)) * 1.45;

  let nightZenith = vec3<f32>(0.02, 0.04, 0.09);
  let nightHorizon = vec3<f32>(0.08, 0.14, 0.24);
  let nightSky = mix(nightHorizon, nightZenith, pow(y, 0.7));

  var sky = mix(daySky, nightSky, night);
  let sunCos = max(0.0, dot(rayDir, sunDir));
  sky += vec3<f32>(1.0, 0.96, 0.90) * pow(sunCos, 64.0) * 0.8 * (1.0 - night * 0.85);
  return sky;
}

@fragment
fn fs_sky(in : SkyOut) -> @location(0) vec4<f32> {
  let farWorld = scene.invViewProj * vec4<f32>(in.ndc, 1.0, 1.0);
  let rayDir = normalize(farWorld.xyz / farWorld.w - scene.camPos.xyz);
  var c = evalSky(rayDir);
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  return vec4<f32>(pow(max(c, vec3(0.0)), vec3(1.0 / 2.2)), 1.0);
}

struct VSIn {
  @location(0) pos : vec3<f32>,
  @location(1) norm : vec3<f32>,
  @location(2) uv : vec2<f32>,
  @location(3) color : vec4<f32>,
  @location(4) params : vec4<f32>,
};

struct VSOut {
  @builtin(position) clipPos : vec4<f32>,
  @location(0) worldPos : vec3<f32>,
  @location(1) worldNorm : vec3<f32>,
  @location(2) uv : vec2<f32>,
  @location(3) color : vec4<f32>,
  @location(4) params : vec4<f32>,
};

@vertex
fn vs_main(in : VSIn, @builtin(instance_index) instIdx : u32) -> VSOut {
  let inst = instances[instIdx];
  let wp = inst.model * vec4<f32>(in.pos, 1.0);
  let wn = normalize((inst.model * vec4<f32>(in.norm, 0.0)).xyz);

  var out : VSOut;
  out.clipPos = scene.viewProj * wp;
  out.worldPos = wp.xyz;
  out.worldNorm = wn;
  out.uv = in.uv;
  out.color = in.color * inst.tint;
  out.params = vec4<f32>(in.params.x, in.params.y, in.params.z + inst.extra.x, in.params.w);
  return out;
}

fn D_GGX(ndoth : f32, rough : f32) -> f32 {
  let a = rough * rough;
  let a2 = a * a;
  let d = (ndoth * ndoth) * (a2 - 1.0) + 1.0;
  return a2 / max(3.14159265 * d * d, 0.0001);
}

fn G_Smith(ndotv : f32, ndotl : f32, rough : f32) -> f32 {
  let r = rough + 1.0;
  let k = (r * r) / 8.0;
  return (ndotv / (ndotv * (1.0 - k) + k)) * (ndotl / (ndotl * (1.0 - k) + k));
}

@fragment
fn fs_main(in : VSOut) -> @location(0) vec4<f32> {
  let night = scene.envParams.x;
  let toCam = scene.camPos.xyz - in.worldPos;
  let viewDist = length(toCam);
  let V = toCam / max(viewDist, 0.0001);
  var N = normalize(in.worldNorm);
  if (dot(N, V) < 0.0) {
    N = -N;
  }

  var albedo = in.color.rgb;
  var alpha = in.color.a;
  var metallic = in.params.x;
  var roughness = clamp(in.params.y, 0.05, 0.96);
  var emissive = in.params.z;
  let matType = in.params.w;

  let grime = fbm3(in.worldPos * 0.35);
  let micro = fbm3(in.worldPos * 2.4);

  // -------------------- PROCEDURAL INDUSTRIAL MATERIAL CLASSES --------------------
  if (matType < 0.5) {
    // 0.0 = Brushed Industrial Steel / Gunship & Mech Hull Armor
    let pUV = fract(in.uv * 1.4);
    let seam = smoothstep(0.018, 0.038, pUV.x) * smoothstep(0.018, 0.038, 1.0 - pUV.x)
             * smoothstep(0.018, 0.038, pUV.y) * smoothstep(0.018, 0.038, 1.0 - pUV.y);
    albedo *= (0.64 + 0.36 * seam) * (0.85 + 0.26 * grime);
    roughness = clamp(roughness + (1.0 - seam) * 0.20 + (grime - 0.5) * 0.14, 0.12, 0.88);
  } else if (matType > 2.5 && matType < 3.5) {
    // 3.0 = Painted Architectural Concrete Columns & Factory Walls
    let formJoint = smoothstep(0.012, 0.028, fract(in.worldPos.y * 0.25));
    albedo *= (0.92 + 0.08 * formJoint) * (0.90 + 0.16 * grime);
    roughness = clamp(0.55 + grime * 0.22, 0.42, 0.88);
  } else if (matType > 3.5 && matType < 4.5 && N.y > 0.8) {
    // 4.0 = Polished Factory Epoxy Floor + EXACT Red/White Diagonal "KEEP CLEAR" Bays (Reference Image 1!)
    let wx = in.worldPos.x;
    let wz = in.worldPos.z;

    // Concrete slab expansion joints every 5.5m
    let gx = fract(wx / 5.5);
    let gz = fract(wz / 5.5);
    let joint = smoothstep(0.008, 0.020, gx) * smoothstep(0.008, 0.020, 1.0 - gx)
              * smoothstep(0.008, 0.020, gz) * smoothstep(0.008, 0.020, 1.0 - gz);
    albedo = vec3<f32>(0.21, 0.23, 0.26) * (0.65 + 0.35 * joint) * (0.86 + 0.24 * grime);
    roughness = clamp(0.16 + grime * 0.20, 0.11, 0.48); // Glossy epoxy floor reflections!
    metallic = 0.25;

    // Red/White Diagonal Striped "KEEP CLEAR" Safety Zones in Hall A right beside the 4 Gunship Bays!
    // Gunship bays at Z = 30, 8, -14, -36; Safety Clear Zones sit at X in [-26.2 .. -14.5]
    if (wx > -26.2 && wx < -14.5 && wz > -45.0 && wz < 39.0) {
      let localBayZ = fract((wz + 47.0) / 22.0) * 22.0; // 22m pitch per Gunship Bay
      if (localBayZ > 2.2 && localBayZ < 19.8) {
        // Rich Oxide-Red Floor Paint Border + Crisp White Diagonal Hazard Stripes inside!
        let inInnerBox = (wx > -24.6 && wx < -16.1 && localBayZ > 4.0 && localBayZ < 18.0);
        let redPaint = vec3<f32>(0.54, 0.14, 0.11);
        let whitePaint = vec3<f32>(0.88, 0.90, 0.92);
        if (inInnerBox) {
          let diag = fract((wx + wz) * 0.55);
          let stripe = smoothstep(0.46, 0.52, diag);
          albedo = mix(redPaint, whitePaint, stripe) * (0.85 + 0.22 * grime);
        } else {
          albedo = redPaint * (0.85 + 0.22 * grime);
        }
        // Thin crisp white perimeter outline around the red safety box
        let borderDist = min(min(wx - (-26.2), (-14.5) - wx), min(localBayZ - 2.2, 19.8 - localBayZ));
        if (borderDist < 0.18) {
          albedo = whitePaint;
        }
        roughness = 0.22;
      }
    }

    // Yellow Painted Safety Corridor Lines flanking Central AGV Logistics Spine (X = ±14.0, ±1.8)
    let aisleLine = min(
      min(abs(abs(wx) - 14.0), abs(abs(wx) - 1.8)),
      abs(wz - (-48.5))
    );
    if (aisleLine < 0.14 && wx > -52.0 && wx < 54.0) {
      albedo = vec3<f32>(0.88, 0.68, 0.12);
      roughness = 0.28;
    }

    // Mech Hall Floor Panel Grid & Glowing Recessed Floor Light Strips (Reference Image 2 foreground!)
    if (wx > 11.0 && wx < 58.0) {
      let mGridZ = abs(fract(wz / 8.0) - 0.5);
      if (mGridZ < 0.018 && abs(fract(wx / 10.0) - 0.5) < 0.28) {
        albedo = vec3<f32>(0.86, 0.94, 1.0);
        emissive += 2.6;
      }
    }
  } else if (matType > 4.5) {
    // 5.0 = High-Gloss Industrial Enamel (KUKA Cobalt-Blue Robots, Tan/Black Mech Armor, Yellow Cranes)
    let wear = smoothstep(0.66, 0.86, micro * 0.65 + grime * 0.45);
    albedo = mix(albedo * (0.90 + 0.18 * grime), vec3<f32>(0.36, 0.39, 0.43), wear * 0.38);
    roughness = clamp(roughness + wear * 0.15, 0.12, 0.72);
  } else if (matType > 1.5 && matType < 2.5) {
    // 2.0 = Frosted Clerestory Daylight Factory Glass & Skylights
    let fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.2);
    let skyCol = evalSky(reflect(-V, N));
    let glassGlow = mix(vec3<f32>(0.88, 0.94, 1.0) * 1.25, vec3<f32>(0.10, 0.16, 0.26), night);
    var gCol = mix(glassGlow, skyCol, 0.45 + 0.45 * fresnel);
    gCol = (gCol * (2.51 * gCol + 0.03)) / (gCol * (2.43 * gCol + 0.59) + 0.14);
    return vec4<f32>(pow(max(gCol, vec3(0.0)), vec3(1.0 / 2.2)), clamp(alpha + fresnel * 0.35, 0.38, 0.92));
  }

  // -------------------- COOK-TORRANCE GGX MULTI-LIGHT ILLUMINATION --------------------
  let ndotv = max(0.001, dot(N, V));
  let f0 = mix(vec3<f32>(0.04), albedo, metallic);

  // Key Light 1: Angled Clerestory Daylight streaming from West/Top Skylights (Reference Image 1!)
  let L1 = normalize(scene.sunDir.xyz);
  let H1 = normalize(V + L1);
  let ndotl1 = max(0.0, dot(N, L1));
  let F1 = f0 + (vec3<f32>(1.0) - f0) * pow(1.0 - max(0.0, dot(H1, V)), 5.0);
  let spec1 = (D_GGX(max(0.0, dot(N, H1)), roughness) * G_Smith(ndotv, ndotl1, roughness) * F1)
            / max(4.0 * ndotv * ndotl1, 0.001);
  let kd = (vec3<f32>(1.0) - F1) * (1.0 - metallic);
  let dayRadiance = mix(vec3<f32>(1.65, 1.72, 1.82), vec3<f32>(0.28, 0.38, 0.56), night);
  var lo = (kd * albedo * 0.3183 + spec1) * dayRadiance * ndotl1;

  // Key Light 2: Overhead Factory LED Ceiling Grid Illumination
  let L2 = normalize(vec3<f32>(0.05, 0.98, 0.15));
  let H2 = normalize(V + L2);
  let ndotl2 = max(0.0, dot(N, L2));
  let spec2 = (D_GGX(max(0.0, dot(N, H2)), roughness) * G_Smith(ndotv, ndotl2, roughness) * f0)
            / max(4.0 * ndotv * ndotl2, 0.002);
  let ceilRad = mix(vec3<f32>(1.25, 1.32, 1.40), vec3<f32>(0.62, 0.72, 0.88), night);
  lo += (kd * albedo * 0.3183 + spec2) * ceilRad * ndotl2;

  // Key Light 3: Warm Octagonal Floor Uplight Bounce in Mech Hall B (Reference Image 3 dramatic under-lighting!)
  if (in.worldPos.x > 12.0 && in.worldPos.y < 16.5) {
    let upFactor = max(0.0, -N.y * 0.55 + 0.45) * exp(-max(0.0, in.worldPos.y - 1.6) * 0.16);
    let warmUplight = vec3<f32>(1.0, 0.82, 0.52) * mix(0.65, 1.45, night);
    lo += (albedo * 0.55 + f0 * 0.45) * warmUplight * upFactor;
  }

  // Architectural Global Bounce + Glossy Ceiling Fixture Specular Reflections on Floor & Hulls!
  let hemi = N.y * 0.5 + 0.5;
  let skyAmb = mix(vec3<f32>(0.34, 0.39, 0.46), vec3<f32>(0.07, 0.10, 0.15), night);
  let flrAmb = mix(vec3<f32>(0.18, 0.20, 0.23), vec3<f32>(0.05, 0.06, 0.08), night);
  var ambient = mix(flrAmb, skyAmb, hemi) * albedo;

  let R = reflect(-V, N);
  // Crisp reflections of overhead rectangular LED ceiling light banks on glossy floors & robot enamel!
  let ceilGridX = smoothstep(0.65, 0.92, cos(in.worldPos.x * 0.55 + R.x * 4.0));
  let ceilGridZ = smoothstep(0.65, 0.92, cos(in.worldPos.z * 0.56 + R.z * 4.0));
  let fixtureSpec = max(0.0, R.y) * (0.35 + 0.85 * ceilGridX * ceilGridZ) * mix(1.1, 0.65, night);
  ambient += vec3<f32>(0.85, 0.92, 1.0) * fixtureSpec * f0 * (1.0 - roughness * 0.82);

  // Real-Time Dynamic Welding Arc & Forge Stamping Point Lights!
  for (var i = 0; i < 6; i++) {
    let lp = scene.pointLightsPos[i];
    if (lp.w > 0.1) {
      let toL = lp.xyz - in.worldPos;
      let dist = length(toL);
      if (dist < lp.w) {
        let lDir = toL / max(dist, 0.001);
        let atten = pow(1.0 - dist / lp.w, 2.0);
        let pNdotL = max(0.0, dot(N, lDir));
        lo += (kd * albedo * 0.45 + f0 * 0.75) * scene.pointLightsCol[i].rgb * pNdotL * atten;
      }
    }
  }

  var color = ambient + lo + albedo * emissive;

  // Subtle Atmospheric Factory Depth Mist (matches airy industrial scale of Image 1 & 2!)
  let fogDensity = 0.00095;
  let fogFactor = 1.0 - exp(-viewDist * fogDensity);
  let fogCol = mix(vec3<f32>(0.58, 0.65, 0.74), vec3<f32>(0.05, 0.08, 0.13), night);
  color = mix(color, fogCol, clamp(fogFactor, 0.0, 0.42));

  // ACES Filmic Tone Mapping + Gamma
  color = (color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14);
  color = pow(max(color, vec3(0.0)), vec3(1.0 / 2.2));
  return vec4<f32>(color, alpha);
}
`;

export class LevelRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.backend = 'initializing';
    this.device = null;
    this.context = null;
    this.gl = null;
    this.gpuMeshes = new Map();
    this.maxInstances = 6144;
    this.width = 1;
    this.height = 1;
  }

  async init(meshesDict) {
    if (navigator.gpu) {
      try {
        const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
        if (adapter) {
          this.device = await adapter.requestDevice();
          this.context = this.canvas.getContext('webgpu');
          if (this.context) {
            this.format = navigator.gpu.getPreferredCanvasFormat();
            this.context.configure({
              device: this.device,
              format: this.format,
              alphaMode: 'opaque'
            });
            this._initWebGPUPipelines();
            for (const [key, data] of Object.entries(meshesDict)) {
              this._uploadWebGPUMesh(key, data);
            }
            this.backend = 'WebGPU';
            this.resize();
            return this.backend;
          }
        }
      } catch (err) {
        console.warn('WebGPU initialization fell back to WebGL2:', err);
      }
    }

    const gl = this.canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true });
    if (!gl) {
      throw new Error('Neither WebGPU nor WebGL2 is supported in this browser.');
    }
    this.gl = gl;
    this._initWebGL2Pipelines();
    for (const [key, data] of Object.entries(meshesDict)) {
      this._uploadWebGL2Mesh(key, data);
    }
    this.backend = 'WebGL2 (WebGPU Fallback)';
    this.resize();
    return this.backend;
  }

  _initWebGPUPipelines() {
    const device = this.device;
    const shaderModule = device.createShaderModule({ code: WGSL_SHADER });

    this.sceneBufferData = new Float32Array(96);
    this.sceneUniformBuffer = device.createBuffer({
      size: 384,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    });

    this.instanceFloats = 24;
    this.instanceBufferData = new Float32Array(this.maxInstances * this.instanceFloats);
    this.instanceStorageBuffer = device.createBuffer({
      size: this.instanceBufferData.byteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
    });

    const bindGroupLayout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage' } }
      ]
    });

    this.bindGroup = device.createBindGroup({
      layout: bindGroupLayout,
      entries: [
        { binding: 0, resource: { buffer: this.sceneUniformBuffer } },
        { binding: 1, resource: { buffer: this.instanceStorageBuffer } }
      ]
    });

    const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] });

    this.skyPipeline = device.createRenderPipeline({
      layout: pipelineLayout,
      vertex: { module: shaderModule, entryPoint: 'vs_sky' },
      fragment: {
        module: shaderModule,
        entryPoint: 'fs_sky',
        targets: [{ format: this.format }]
      },
      primitive: { topology: 'triangle-list' },
      depthStencil: {
        format: 'depth24plus',
        depthWriteEnabled: false,
        depthCompare: 'less-equal'
      }
    });

    const vertexBufferLayout = {
      arrayStride: VERTEX_STRIDE,
      attributes: [
        { shaderLocation: 0, offset: 0, format: 'float32x3' },
        { shaderLocation: 1, offset: 12, format: 'float32x3' },
        { shaderLocation: 2, offset: 24, format: 'float32x2' },
        { shaderLocation: 3, offset: 32, format: 'float32x4' },
        { shaderLocation: 4, offset: 48, format: 'float32x4' }
      ]
    };

    this.opaquePipeline = device.createRenderPipeline({
      layout: pipelineLayout,
      vertex: {
        module: shaderModule,
        entryPoint: 'vs_main',
        buffers: [vertexBufferLayout]
      },
      fragment: {
        module: shaderModule,
        entryPoint: 'fs_main',
        targets: [{ format: this.format }]
      },
      primitive: {
        topology: 'triangle-list',
        cullMode: 'none'
      },
      depthStencil: {
        format: 'depth24plus',
        depthWriteEnabled: true,
        depthCompare: 'less'
      }
    });

    this.transparentPipeline = device.createRenderPipeline({
      layout: pipelineLayout,
      vertex: {
        module: shaderModule,
        entryPoint: 'vs_main',
        buffers: [vertexBufferLayout]
      },
      fragment: {
        module: shaderModule,
        entryPoint: 'fs_main',
        targets: [{
          format: this.format,
          blend: {
            color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add' },
            alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }
          }
        }]
      },
      primitive: {
        topology: 'triangle-list',
        cullMode: 'none'
      },
      depthStencil: {
        format: 'depth24plus',
        depthWriteEnabled: false,
        depthCompare: 'less'
      }
    });
  }

  _uploadWebGPUMesh(key, data) {
    const device = this.device;
    const vbo = device.createBuffer({
      size: Math.max(64, data.vertexData.byteLength),
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST
    });
    device.queue.writeBuffer(vbo, 0, data.vertexData);

    const ibo = device.createBuffer({
      size: Math.max(16, (data.indexData.byteLength + 3) & ~3),
      usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST
    });
    device.queue.writeBuffer(ibo, 0, data.indexData);

    this.gpuMeshes.set(key, { vbo, ibo, indexCount: data.indexCount });
  }

  _initWebGL2Pipelines() {
    const gl = this.gl;

    const commonGLSL = `
      float hash31(vec3 p) {
        vec3 p3 = fract(p * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      float fbm3(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          vec3 i0 = floor(p);
          vec3 f = fract(p);
          vec3 u = f * f * (3.0 - 2.0 * f);
          float n = mix(
            mix(mix(hash31(i0 + vec3(0,0,0)), hash31(i0 + vec3(1,0,0)), u.x),
                mix(hash31(i0 + vec3(0,1,0)), hash31(i0 + vec3(1,1,0)), u.x), u.y),
            mix(mix(hash31(i0 + vec3(0,0,1)), hash31(i0 + vec3(1,0,1)), u.x),
                mix(hash31(i0 + vec3(0,1,1)), hash31(i0 + vec3(1,1,1)), u.x), u.y), u.z
          );
          v += a * n;
          p = p * 2.07 + vec3(11.3, 7.1, 5.7);
          a *= 0.5;
        }
        return v;
      }
      vec3 evalSky(vec3 rayDir, float night, vec3 sunDir) {
        float y = clamp(rayDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 daySky = mix(vec3(0.92, 0.95, 0.98), vec3(0.72, 0.82, 0.94), pow(y, 0.65)) * 1.45;
        vec3 nightSky = mix(vec3(0.08, 0.14, 0.24), vec3(0.02, 0.04, 0.09), pow(y, 0.7));
        vec3 sky = mix(daySky, nightSky, night);
        sky += vec3(1.0, 0.96, 0.90) * pow(max(0.0, dot(rayDir, sunDir)), 64.0) * 0.8 * (1.0 - night * 0.85);
        return sky;
      }
    `;

    const skyVS = `#version 300 es
      out vec2 vNdc;
      void main() {
        vec2 pos[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
        vNdc = pos[gl_VertexID];
        gl_Position = vec4(vNdc, 0.9999, 1.0);
      }
    `;

    const skyFS = `#version 300 es
      precision highp float;
      in vec2 vNdc;
      out vec4 fragColor;
      uniform mat4 uInvViewProj;
      uniform vec4 uCamPos;
      uniform vec4 uEnvParams;
      uniform vec3 uSunDir;
      ${commonGLSL}
      void main() {
        vec4 farW = uInvViewProj * vec4(vNdc, 1.0, 1.0);
        vec3 rayDir = normalize(farW.xyz / farW.w - uCamPos.xyz);
        vec3 c = evalSky(rayDir, uEnvParams.x, normalize(uSunDir));
        c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
        fragColor = vec4(pow(max(c, vec3(0.0)), vec3(1.0 / 2.2)), 1.0);
      }
    `;

    const meshVS = `#version 300 es
      layout(location = 0) in vec3 aPos;
      layout(location = 1) in vec3 aNorm;
      layout(location = 2) in vec2 aUV;
      layout(location = 3) in vec4 aColor;
      layout(location = 4) in vec4 aParams;

      uniform mat4 uViewProj;
      uniform mat4 uModel;
      uniform vec4 uTint;
      uniform float uExtraEmissive;

      out vec3 vWorldPos;
      out vec3 vWorldNorm;
      out vec2 vUV;
      out vec4 vColor;
      out vec4 vParams;

      void main() {
        vec4 wp = uModel * vec4(aPos, 1.0);
        gl_Position = uViewProj * wp;
        vWorldPos = wp.xyz;
        vWorldNorm = normalize((uModel * vec4(aNorm, 0.0)).xyz);
        vUV = aUV;
        vColor = aColor * uTint;
        vParams = vec4(aParams.x, aParams.y, aParams.z + uExtraEmissive, aParams.w);
      }
    `;

    const meshFS = `#version 300 es
      precision highp float;
      in vec3 vWorldPos;
      in vec3 vWorldNorm;
      in vec2 vUV;
      in vec4 vColor;
      in vec4 vParams;
      out vec4 fragColor;

      uniform vec4 uCamPos;
      uniform vec4 uEnvParams;
      uniform vec3 uSunDir;
      uniform vec4 uPointLightsPos[6];
      uniform vec4 uPointLightsCol[6];
      ${commonGLSL}

      float D_GGX(float ndoth, float rough) {
        float a = rough * rough;
        float a2 = a * a;
        float d = (ndoth * ndoth) * (a2 - 1.0) + 1.0;
        return a2 / max(3.14159265 * d * d, 0.0001);
      }
      float G_Smith(float ndotv, float ndotl, float rough) {
        float r = rough + 1.0;
        float k = (r * r) / 8.0;
        return (ndotv / (ndotv * (1.0 - k) + k)) * (ndotl / (ndotl * (1.0 - k) + k));
      }

      void main() {
        float night = uEnvParams.x;
        vec3 sunDir = normalize(uSunDir);
        vec3 toCam = uCamPos.xyz - vWorldPos;
        float viewDist = length(toCam);
        vec3 V = toCam / max(viewDist, 0.0001);
        vec3 N = normalize(vWorldNorm);
        if (dot(N, V) < 0.0) N = -N;

        vec3 albedo = vColor.rgb;
        float alpha = vColor.a;
        float metallic = vParams.x;
        float roughness = clamp(vParams.y, 0.05, 0.96);
        float emissive = vParams.z;
        float matType = vParams.w;

        float grime = fbm3(vWorldPos * 0.35);
        float micro = fbm3(vWorldPos * 2.4);

        if (matType < 0.5) {
          vec2 pUV = fract(vUV * 1.4);
          float seam = smoothstep(0.018, 0.038, pUV.x) * smoothstep(0.018, 0.038, 1.0 - pUV.x)
                     * smoothstep(0.018, 0.038, pUV.y) * smoothstep(0.018, 0.038, 1.0 - pUV.y);
          albedo *= (0.64 + 0.36 * seam) * (0.85 + 0.26 * grime);
          roughness = clamp(roughness + (1.0 - seam) * 0.20 + (grime - 0.5) * 0.14, 0.12, 0.88);
        } else if (matType > 2.5 && matType < 3.5) {
          float formJoint = smoothstep(0.012, 0.028, fract(vWorldPos.y * 0.25));
          albedo *= (0.92 + 0.08 * formJoint) * (0.90 + 0.16 * grime);
          roughness = clamp(0.55 + grime * 0.22, 0.42, 0.88);
        } else if (matType > 3.5 && matType < 4.5 && N.y > 0.8) {
          float wx = vWorldPos.x;
          float wz = vWorldPos.z;
          float gx = fract(wx / 5.5);
          float gz = fract(wz / 5.5);
          float joint = smoothstep(0.008, 0.020, gx) * smoothstep(0.008, 0.020, 1.0 - gx)
                      * smoothstep(0.008, 0.020, gz) * smoothstep(0.008, 0.020, 1.0 - gz);
          albedo = vec3(0.21, 0.23, 0.26) * (0.65 + 0.35 * joint) * (0.86 + 0.24 * grime);
          roughness = clamp(0.16 + grime * 0.20, 0.11, 0.48);
          metallic = 0.25;

          if (wx > -26.2 && wx < -14.5 && wz > -45.0 && wz < 39.0) {
            float localBayZ = fract((wz + 47.0) / 22.0) * 22.0;
            if (localBayZ > 2.2 && localBayZ < 19.8) {
              bool inInnerBox = (wx > -24.6 && wx < -16.1 && localBayZ > 4.0 && localBayZ < 18.0);
              vec3 redPaint = vec3(0.54, 0.14, 0.11);
              vec3 whitePaint = vec3(0.88, 0.90, 0.92);
              if (inInnerBox) {
                float diag = fract((wx + wz) * 0.55);
                albedo = mix(redPaint, whitePaint, smoothstep(0.46, 0.52, diag)) * (0.85 + 0.22 * grime);
              } else {
                albedo = redPaint * (0.85 + 0.22 * grime);
              }
              float borderDist = min(min(wx - (-26.2), (-14.5) - wx), min(localBayZ - 2.2, 19.8 - localBayZ));
              if (borderDist < 0.18) albedo = whitePaint;
              roughness = 0.22;
            }
          }

          float aisleLine = min(min(abs(abs(wx) - 14.0), abs(abs(wx) - 1.8)), abs(wz - (-48.5)));
          if (aisleLine < 0.14 && wx > -52.0 && wx < 54.0) {
            albedo = vec3(0.88, 0.68, 0.12);
            roughness = 0.28;
          }

          if (wx > 11.0 && wx < 58.0) {
            if (abs(fract(wz / 8.0) - 0.5) < 0.018 && abs(fract(wx / 10.0) - 0.5) < 0.28) {
              albedo = vec3(0.86, 0.94, 1.0);
              emissive += 2.6;
            }
          }
        } else if (matType > 4.5) {
          float wear = smoothstep(0.66, 0.86, micro * 0.65 + grime * 0.45);
          albedo = mix(albedo * (0.90 + 0.18 * grime), vec3(0.36, 0.39, 0.43), wear * 0.38);
          roughness = clamp(roughness + wear * 0.15, 0.12, 0.72);
        } else if (matType > 1.5 && matType < 2.5) {
          float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.2);
          vec3 skyCol = evalSky(reflect(-V, N), night, sunDir);
          vec3 glassGlow = mix(vec3(0.88, 0.94, 1.0) * 1.25, vec3(0.10, 0.16, 0.26), night);
          vec3 gCol = mix(glassGlow, skyCol, 0.45 + 0.45 * fresnel);
          gCol = (gCol * (2.51 * gCol + 0.03)) / (gCol * (2.43 * gCol + 0.59) + 0.14);
          fragColor = vec4(pow(max(gCol, vec3(0.0)), vec3(1.0 / 2.2)), clamp(alpha + fresnel * 0.35, 0.38, 0.92));
          return;
        }

        float ndotv = max(0.001, dot(N, V));
        vec3 f0 = mix(vec3(0.04), albedo, metallic);

        vec3 H1 = normalize(V + sunDir);
        float ndotl1 = max(0.0, dot(N, sunDir));
        vec3 F1 = f0 + (vec3(1.0) - f0) * pow(1.0 - max(0.0, dot(H1, V)), 5.0);
        vec3 spec1 = (D_GGX(max(0.0, dot(N, H1)), roughness) * G_Smith(ndotv, ndotl1, roughness) * F1)
                   / max(4.0 * ndotv * ndotl1, 0.001);
        vec3 kd = (vec3(1.0) - F1) * (1.0 - metallic);
        vec3 dayRadiance = mix(vec3(1.65, 1.72, 1.82), vec3(0.28, 0.38, 0.56), night);
        vec3 lo = (kd * albedo * 0.3183 + spec1) * dayRadiance * ndotl1;

        vec3 L2 = normalize(vec3(0.05, 0.98, 0.15));
        vec3 H2 = normalize(V + L2);
        float ndotl2 = max(0.0, dot(N, L2));
        vec3 spec2 = (D_GGX(max(0.0, dot(N, H2)), roughness) * G_Smith(ndotv, ndotl2, roughness) * f0)
                   / max(4.0 * ndotv * ndotl2, 0.002);
        lo += (kd * albedo * 0.3183 + spec2) * mix(vec3(1.25, 1.32, 1.40), vec3(0.62, 0.72, 0.88), night) * ndotl2;

        if (vWorldPos.x > 12.0 && vWorldPos.y < 16.5) {
          float upFactor = max(0.0, -N.y * 0.55 + 0.45) * exp(-max(0.0, vWorldPos.y - 1.6) * 0.16);
          lo += (albedo * 0.55 + f0 * 0.45) * vec3(1.0, 0.82, 0.52) * mix(0.65, 1.45, night) * upFactor;
        }

        float hemi = N.y * 0.5 + 0.5;
        vec3 ambient = mix(
          mix(vec3(0.18, 0.20, 0.23), vec3(0.05, 0.06, 0.08), night),
          mix(vec3(0.34, 0.39, 0.46), vec3(0.07, 0.10, 0.15), night),
          hemi
        ) * albedo;

        vec3 R = reflect(-V, N);
        float ceilGridX = smoothstep(0.65, 0.92, cos(vWorldPos.x * 0.55 + R.x * 4.0));
        float ceilGridZ = smoothstep(0.65, 0.92, cos(vWorldPos.z * 0.56 + R.z * 4.0));
        float fixtureSpec = max(0.0, R.y) * (0.35 + 0.85 * ceilGridX * ceilGridZ) * mix(1.1, 0.65, night);
        ambient += vec3(0.85, 0.92, 1.0) * fixtureSpec * f0 * (1.0 - roughness * 0.82);

        for (int i = 0; i < 6; i++) {
          vec4 lp = uPointLightsPos[i];
          if (lp.w > 0.1) {
            vec3 toL = lp.xyz - vWorldPos;
            float dist = length(toL);
            if (dist < lp.w) {
              vec3 lDir = toL / max(dist, 0.001);
              float atten = pow(1.0 - dist / lp.w, 2.0);
              lo += (kd * albedo * 0.45 + f0 * 0.75) * uPointLightsCol[i].rgb * max(0.0, dot(N, lDir)) * atten;
            }
          }
        }

        vec3 color = ambient + lo + albedo * emissive;
        float fogFactor = 1.0 - exp(-viewDist * 0.00095);
        vec3 fogCol = mix(vec3(0.58, 0.65, 0.74), vec3(0.05, 0.08, 0.13), night);
        color = mix(color, fogCol, clamp(fogFactor, 0.0, 0.42));

        color = (color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14);
        fragColor = vec4(pow(max(color, vec3(0.0)), vec3(1.0 / 2.2)), alpha);
      }
    `;

    this.glSkyProg = this._compileGLProgram(skyVS, skyFS);
    this.glMeshProg = this._compileGLProgram(meshVS, meshFS);
    this.glEmptyVAO = gl.createVertexArray();
  }

  _compileGLProgram(vsSrc, fsSrc) {
    const gl = this.gl;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(s));
      }
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(p));
    }
    return p;
  }

  _uploadWebGL2Mesh(key, data) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data.vertexData, gl.STATIC_DRAW);

    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indexData, gl.STATIC_DRAW);

    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, VERTEX_STRIDE, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, VERTEX_STRIDE, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, VERTEX_STRIDE, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, VERTEX_STRIDE, 32);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, VERTEX_STRIDE, 48);

    gl.bindVertexArray(null);
    this.gpuMeshes.set(key, { vao, indexCount: data.indexCount });
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (w === this.width && h === this.height && (this.depthTexture || this.gl)) return;

    this.width = w;
    this.height = h;
    this.canvas.width = w;
    this.canvas.height = h;

    if (this.device) {
      if (this.depthTexture) this.depthTexture.destroy();
      this.depthTexture = this.device.createTexture({
        size: [w, h],
        format: 'depth24plus',
        usage: GPUTextureUsage.RENDER_ATTACHMENT
      });
    } else if (this.gl) {
      this.gl.viewport(0, 0, w, h);
    }
  }

  render(camera, world, renderQueue) {
    this.resize();
    const aspect = this.width / Math.max(1, this.height);
    const fov = 62 * Math.PI / 180;
    const view = camera.getViewMatrix();
    const proj = this.device
      ? mat4PerspectiveZO(fov, aspect, 0.25, 1500.0)
      : mat4PerspectiveNO(fov, aspect, 0.25, 1500.0);
    const viewProj = mat4Mul(proj, view);
    const invViewProj = mat4Invert(viewProj);

    // West Clerestory Daylight angle streaming across Gunship Assembly Hall & Mech Skylights
    const sunDir = [-0.55, 0.76, 0.34];
    const pointPos = new Float32Array(24);
    const pointCol = new Float32Array(24);
    for (let i = 0; i < 6; i++) {
      const l = world.dynamicLights[i];
      if (l) {
        pointPos[i * 4 + 0] = l.pos[0];
        pointPos[i * 4 + 1] = l.pos[1];
        pointPos[i * 4 + 2] = l.pos[2];
        pointPos[i * 4 + 3] = l.radius;
        pointCol[i * 4 + 0] = l.color[0] * l.intensity;
        pointCol[i * 4 + 1] = l.color[1] * l.intensity;
        pointCol[i * 4 + 2] = l.color[2] * l.intensity;
        pointCol[i * 4 + 3] = 1.0;
      }
    }

    if (this.device) {
      this._renderWebGPU(camera, world, renderQueue, viewProj, invViewProj, sunDir, pointPos, pointCol, aspect);
    } else {
      this._renderWebGL2(camera, world, renderQueue, viewProj, invViewProj, sunDir, pointPos, pointCol, aspect);
    }
  }

  _renderWebGPU(camera, world, renderQueue, viewProj, invViewProj, sunDir, pointPos, pointCol, aspect) {
    const device = this.device;
    const sb = this.sceneBufferData;
    sb.set(viewProj, 0);
    sb.set(invViewProj, 16);
    sb[32] = camera.position[0];
    sb[33] = camera.position[1];
    sb[34] = camera.position[2];
    sb[35] = world.time;
    sb[36] = world.lightingBlend;
    sb[37] = world.productionSpeed;
    sb[38] = 0;
    sb[39] = aspect;
    sb[40] = sunDir[0];
    sb[41] = sunDir[1];
    sb[42] = sunDir[2];
    sb[43] = 0;
    sb.set(pointPos, 44);
    sb.set(pointCol, 68);
    device.queue.writeBuffer(this.sceneUniformBuffer, 0, sb);

    const allDraws = [...renderQueue.opaqueDraws, ...renderQueue.transparentDraws];
    const totalCount = Math.min(allDraws.length, this.maxInstances);
    const ib = this.instanceBufferData;
    for (let i = 0; i < totalCount; i++) {
      const d = allDraws[i];
      const base = i * this.instanceFloats;
      ib.set(d.modelMatrix, base);
      ib[base + 16] = d.tint[0];
      ib[base + 17] = d.tint[1];
      ib[base + 18] = d.tint[2];
      ib[base + 19] = d.tint[3];
      ib[base + 20] = d.extraEmissive || 0;
      ib[base + 21] = 0;
      ib[base + 22] = 0;
      ib[base + 23] = 0;
    }
    device.queue.writeBuffer(this.instanceStorageBuffer, 0, ib.subarray(0, totalCount * this.instanceFloats));

    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [{
        view: this.context.getCurrentTexture().createView(),
        clearValue: { r: 0.08, g: 0.10, b: 0.13, a: 1.0 },
        loadOp: 'clear',
        storeOp: 'store'
      }],
      depthStencilAttachment: {
        view: this.depthTexture.createView(),
        depthClearValue: 1.0,
        depthLoadOp: 'clear',
        depthStoreOp: 'store'
      }
    });

    pass.setBindGroup(0, this.bindGroup);
    pass.setPipeline(this.skyPipeline);
    pass.draw(3, 1, 0, 0);

    pass.setPipeline(this.opaquePipeline);
    const opaqueCount = Math.min(renderQueue.opaqueDraws.length, totalCount);
    for (let i = 0; i < opaqueCount; i++) {
      const m = this.gpuMeshes.get(renderQueue.opaqueDraws[i].meshKey);
      if (!m || m.indexCount === 0) continue;
      pass.setVertexBuffer(0, m.vbo);
      pass.setIndexBuffer(m.ibo, 'uint32');
      pass.drawIndexed(m.indexCount, 1, 0, 0, i);
    }

    pass.setPipeline(this.transparentPipeline);
    for (let i = opaqueCount; i < totalCount; i++) {
      const m = this.gpuMeshes.get(allDraws[i].meshKey);
      if (!m || m.indexCount === 0) continue;
      pass.setVertexBuffer(0, m.vbo);
      pass.setIndexBuffer(m.ibo, 'uint32');
      pass.drawIndexed(m.indexCount, 1, 0, 0, i);
    }

    pass.end();
    device.queue.submit([encoder.finish()]);
  }

  _renderWebGL2(camera, world, renderQueue, viewProj, invViewProj, sunDir, pointPos, pointCol, aspect) {
    const gl = this.gl;
    gl.clearColor(0.08, 0.10, 0.13, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);

    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(this.glSkyProg);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.glSkyProg, 'uInvViewProj'), false, invViewProj);
    gl.uniform4f(gl.getUniformLocation(this.glSkyProg, 'uCamPos'),
      camera.position[0], camera.position[1], camera.position[2], world.time);
    gl.uniform4f(gl.getUniformLocation(this.glSkyProg, 'uEnvParams'),
      world.lightingBlend, world.productionSpeed, 0, aspect);
    gl.uniform3f(gl.getUniformLocation(this.glSkyProg, 'uSunDir'), sunDir[0], sunDir[1], sunDir[2]);
    gl.bindVertexArray(this.glEmptyVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.useProgram(this.glMeshProg);

    gl.uniformMatrix4fv(gl.getUniformLocation(this.glMeshProg, 'uViewProj'), false, viewProj);
    gl.uniform4f(gl.getUniformLocation(this.glMeshProg, 'uCamPos'),
      camera.position[0], camera.position[1], camera.position[2], world.time);
    gl.uniform4f(gl.getUniformLocation(this.glMeshProg, 'uEnvParams'),
      world.lightingBlend, world.productionSpeed, 0, aspect);
    gl.uniform3f(gl.getUniformLocation(this.glMeshProg, 'uSunDir'), sunDir[0], sunDir[1], sunDir[2]);
    gl.uniform4fv(gl.getUniformLocation(this.glMeshProg, 'uPointLightsPos'), pointPos);
    gl.uniform4fv(gl.getUniformLocation(this.glMeshProg, 'uPointLightsCol'), pointCol);

    const locModel = gl.getUniformLocation(this.glMeshProg, 'uModel');
    const locTint = gl.getUniformLocation(this.glMeshProg, 'uTint');
    const locEmissive = gl.getUniformLocation(this.glMeshProg, 'uExtraEmissive');

    for (const d of renderQueue.opaqueDraws) {
      const m = this.gpuMeshes.get(d.meshKey);
      if (!m || m.indexCount === 0) continue;
      gl.uniformMatrix4fv(locModel, false, d.modelMatrix);
      gl.uniform4fv(locTint, d.tint);
      gl.uniform1f(locEmissive, d.extraEmissive || 0);
      gl.bindVertexArray(m.vao);
      gl.drawElements(gl.TRIANGLES, m.indexCount, gl.UNSIGNED_INT, 0);
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);

    for (const d of renderQueue.transparentDraws) {
      const m = this.gpuMeshes.get(d.meshKey);
      if (!m || m.indexCount === 0) continue;
      gl.uniformMatrix4fv(locModel, false, d.modelMatrix);
      gl.uniform4fv(locTint, d.tint);
      gl.uniform1f(locEmissive, d.extraEmissive || 0);
      gl.bindVertexArray(m.vao);
      gl.drawElements(gl.TRIANGLES, m.indexCount, gl.UNSIGNED_INT, 0);
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
}
