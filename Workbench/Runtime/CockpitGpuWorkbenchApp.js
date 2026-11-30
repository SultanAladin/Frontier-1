/*============================================================================================================================================
                                                COCKPITGPUWORKBENCHAPP.JS
============================================================================================================================================*/
// 🧩 WebGL2 GPU Vehicle Instrumentation Workbench orchestrating 4 persistent FBOs, instanced SDF/MSDF shaders & 3D ControlVehicle cockpit

import { InstrumentPrimitiveVertexGlsl, InstrumentPrimitiveFragmentGlsl } from "../Shaders/InstrumentPrimitiveShaders.js";
import { WorldGeometryVertexGlsl, WorldGeometryFragmentGlsl, CockpitSurfaceVertexGlsl, CockpitSurfaceFragmentGlsl } from "../Shaders/CockpitWorldShaders.js";
import { InstrumentPrimitiveBuffer, ProceduralTypefaceSheet } from "./ProceduralTypefaceBuilder.js";
import { WindshieldOpticalHudEncoder } from "../Units/WindshieldOpticalHudEncoder.js";
import { InstrumentClusterEncoder } from "../Units/InstrumentClusterEncoder.js";
import { CenterConsoleHmiEncoder, HmiCommand } from "../Units/CenterConsoleHmiEncoder.js";
import { AxleMounts, loadControlVehicleGeometry } from "./VehicleGeometryLoader.js";
import { ControlVehicleSurfaces, DriverEyeLocal, buildWorldSurfaceDescriptors, intersectRayWithHmiSurface, VehicleDynamicsSimulator } from "./VehicleDynamicsSimulator.js";

//------------------------------------------------------------------------------------------------------------------------
//                                           MINIMAL COLUMN-MAJOR MAT4 ALGEBRA
//------------------------------------------------------------------------------------------------------------------------

function mat4Identity()
{
    const m = new Float32Array(16);
    m[0] = m[5] = m[10] = m[15] = 1.0;
    return m;
}

function mat4Multiply(a, b)
{
    const out = new Float32Array(16);
    for (let col = 0; col < 4; col++)
    {
        for (let row = 0; row < 4; row++)
        {
            out[col * 4 + row] =
                a[0 * 4 + row] * b[col * 4 + 0] +
                a[1 * 4 + row] * b[col * 4 + 1] +
                a[2 * 4 + row] * b[col * 4 + 2] +
                a[3 * 4 + row] * b[col * 4 + 3];
        }
    }
    return out;
}

function mat4Translate(x, y, z)
{
    const m = mat4Identity();
    m[12] = x; m[13] = y; m[14] = z;
    return m;
}

function mat4RotateX(rad)
{
    const m = mat4Identity(), c = Math.cos(rad), s = Math.sin(rad);
    m[5] = c; m[6] = s; m[9] = -s; m[10] = c;
    return m;
}

function mat4RotateY(rad)
{
    const m = mat4Identity(), c = Math.cos(rad), s = Math.sin(rad);
    m[0] = c; m[2] = -s; m[8] = s; m[10] = c;
    return m;
}

function mat4RotateZ(rad)
{
    const m = mat4Identity(), c = Math.cos(rad), s = Math.sin(rad);
    m[0] = c; m[1] = s; m[4] = -s; m[5] = c;
    return m;
}

function mat4Perspective(fovYRad, aspect, near, far)
{
    const f = 1.0 / Math.tan(0.5 * fovYRad);
    const nf = 1.0 / (near - far);
    const m = new Float32Array(16);
    m[0]  = f / aspect;
    m[5]  = f;
    m[10] = (far + near) * nf;
    m[11] = -1.0;
    m[14] = (2.0 * far * near) * nf;
    return m;
}

function mat4LookAt(eye, center, up)
{
    let fx = center[0] - eye[0], fy = center[1] - eye[1], fz = center[2] - eye[2];
    const fl = Math.hypot(fx, fy, fz) || 1.0;
    fx /= fl; fy /= fl; fz /= fl;

    let sx = fy * up[2] - fz * up[1];
    let sy = fz * up[0] - fx * up[2];
    let sz = fx * up[1] - fy * up[0];
    const sl = Math.hypot(sx, sy, sz) || 1.0;
    sx /= sl; sy /= sl; sz /= sl;

    const ux = sy * fz - sz * fy;
    const uy = sz * fx - sx * fz;
    const uz = sx * fy - sy * fx;

    const m = mat4Identity();
    m[0] = sx;  m[4] = sy;  m[8]  = sz;  m[12] = -(sx * eye[0] + sy * eye[1] + sz * eye[2]);
    m[1] = ux;  m[5] = uy;  m[9]  = uz;  m[13] = -(ux * eye[0] + uy * eye[1] + uz * eye[2]);
    m[2] = -fx; m[6] = -fy; m[10] = -fz; m[14] =  (fx * eye[0] + fy * eye[1] + fz * eye[2]);
    return m;
}

function mat4Invert(m)
{
    const inv = new Float32Array(16);
    inv[0] = m[5]  * m[10] * m[15] - m[5]  * m[11] * m[14] - m[9]  * m[6]  * m[15] + m[9]  * m[7]  * m[14] + m[13] * m[6]  * m[11] - m[13] * m[7]  * m[10];
    inv[4] = -m[4] * m[10] * m[15] + m[4]  * m[11] * m[14] + m[8]  * m[6]  * m[15] - m[8]  * m[7]  * m[14] - m[12] * m[6]  * m[11] + m[12] * m[7]  * m[10];
    inv[8] = m[4]  * m[9]  * m[15] - m[4]  * m[11] * m[13] - m[8]  * m[5]  * m[15] + m[8]  * m[7]  * m[13] + m[12] * m[5]  * m[11] - m[12] * m[7]  * m[9];
    inv[12]= -m[4] * m[9]  * m[14] + m[4]  * m[10] * m[13] + m[8]  * m[5]  * m[14] - m[8]  * m[6]  * m[13] - m[12] * m[5]  * m[10] + m[12] * m[6]  * m[9];
    inv[1] = -m[1] * m[10] * m[15] + m[1]  * m[11] * m[14] + m[9]  * m[2]  * m[15] - m[9]  * m[3]  * m[14] - m[13] * m[2]  * m[11] + m[13] * m[3]  * m[10];
    inv[5] = m[0]  * m[10] * m[15] - m[0]  * m[11] * m[14] - m[8]  * m[2]  * m[15] + m[8]  * m[3]  * m[14] + m[12] * m[2]  * m[11] - m[12] * m[3]  * m[10];
    inv[9] = -m[0] * m[9]  * m[15] + m[0]  * m[11] * m[13] + m[8]  * m[1]  * m[15] - m[8]  * m[3]  * m[13] - m[12] * m[1]  * m[11] + m[12] * m[3]  * m[9];
    inv[13]= m[0]  * m[9]  * m[14] - m[0]  * m[10] * m[13] - m[8]  * m[1]  * m[14] + m[8]  * m[2]  * m[13] + m[12] * m[1]  * m[10] - m[12] * m[2]  * m[9];
    inv[2] = m[1]  * m[6]  * m[15] - m[1]  * m[7]  * m[14] - m[5]  * m[2]  * m[15] + m[5]  * m[3]  * m[14] + m[13] * m[2]  * m[7]  - m[13] * m[3]  * m[6];
    inv[6] = -m[0] * m[6]  * m[15] + m[0]  * m[7]  * m[14] + m[4]  * m[2]  * m[15] - m[4]  * m[3]  * m[14] - m[12] * m[2]  * m[7]  + m[12] * m[3]  * m[6];
    inv[10]= m[0]  * m[5]  * m[15] - m[0]  * m[7]  * m[13] - m[4]  * m[1]  * m[15] + m[4]  * m[3]  * m[13] + m[12] * m[1]  * m[7]  - m[12] * m[3]  * m[5];
    inv[14]= -m[0] * m[5]  * m[14] + m[0]  * m[6]  * m[13] + m[4]  * m[1]  * m[14] - m[4]  * m[2]  * m[13] - m[12] * m[1]  * m[6]  + m[12] * m[2]  * m[5];
    inv[3] = -m[1] * m[6]  * m[11] + m[1]  * m[7]  * m[10] + m[5]  * m[2]  * m[11] - m[5]  * m[3]  * m[10] - m[9]  * m[2]  * m[7]  + m[9]  * m[3]  * m[6];
    inv[7] = m[0]  * m[6]  * m[11] - m[0]  * m[7]  * m[10] - m[4]  * m[2]  * m[11] + m[4]  * m[3]  * m[10] + m[8]  * m[2]  * m[7]  - m[8]  * m[3]  * m[6];
    inv[11]= -m[0] * m[5]  * m[11] + m[0]  * m[7]  * m[9]  + m[4]  * m[1]  * m[11] - m[4]  * m[3]  * m[9]  - m[8]  * m[1]  * m[7]  + m[8]  * m[3]  * m[5];
    inv[15]= m[0]  * m[5]  * m[10] - m[0]  * m[6]  * m[9]  - m[4]  * m[1]  * m[10] + m[4]  * m[2]  * m[9]  + m[8]  * m[1]  * m[6]  - m[8]  * m[2]  * m[5];
    let det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];
    if (Math.abs(det) < 1e-12) return mat4Identity();
    det = 1.0 / det;
    for (let i = 0; i < 16; i++) inv[i] *= det;
    return inv;
}

function unprojectScreenRay(normX, normY, invViewProj)
{
    const unproj = (zNdc) => {
        const x = normX * 2.0 - 1.0;
        const y = 1.0 - normY * 2.0;
        const w = invViewProj[3] * x + invViewProj[7] * y + invViewProj[11] * zNdc + invViewProj[15];
        const iw = 1.0 / (Math.abs(w) > 1e-7 ? w : 1e-7);
        return [
            (invViewProj[0] * x + invViewProj[4] * y + invViewProj[8]  * zNdc + invViewProj[12]) * iw,
            (invViewProj[1] * x + invViewProj[5] * y + invViewProj[9]  * zNdc + invViewProj[13]) * iw,
            (invViewProj[2] * x + invViewProj[6] * y + invViewProj[10] * zNdc + invViewProj[14]) * iw,
        ];
    };
    const pNear = unproj(-1.0);
    const pFar  = unproj( 1.0);
    return {
        origin: pNear,
        dir: [pFar[0] - pNear[0], pFar[1] - pNear[1], pFar[2] - pNear[2]],
    };
}

//------------------------------------------------------------------------------------------------------------------------
//                                              WEBGL2 RESOURCE BUILDERS
//------------------------------------------------------------------------------------------------------------------------

function compileProgram(gl, vsSrc, fsSrc)
{
    const compile = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
            throw new Error(gl.getShaderInfoLog(s));
        return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
        throw new Error(gl.getProgramInfoLog(prog));
    return prog;
}

function createRenderTarget(gl, width, height, withDepth = false)
{
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

    if (withDepth)
    {
        const rbo = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, rbo);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rbo);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, width, height };
}

function createStaticMeshVao(gl, interleavedFloats)
{
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, interleavedFloats, gl.STATIC_DRAW);
    const stride = 10 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 24);
    gl.bindVertexArray(null);
    return { vao, vertexCount: interleavedFloats.length / 10 };
}

//------------------------------------------------------------------------------------------------------------------------
//                                        TRI-SURFACE 2D STUDIO BLIT SHADER
//------------------------------------------------------------------------------------------------------------------------

const StudioBlitVs = `#version 300 es
precision highp float;
uniform vec4 uRectNdc; // minX, minY, maxX, maxY
out vec2 vUv;
void main() {
    const vec2 kC[6] = vec2[6](vec2(0,0), vec2(1,0), vec2(1,1), vec2(0,0), vec2(1,1), vec2(0,1));
    vec2 c = kC[gl_VertexID % 6];
    vUv = c;
    gl_Position = vec4(mix(uRectNdc.xy, uRectNdc.zw, c), 0.0, 1.0);
}`;

const StudioBlitFs = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec3 uBackdrop;
out vec4 oCol;
void main() {
    vec4 t = texture(uTex, vUv);
    vec2 e = min(vUv, 1.0 - vUv);
    float border = smoothstep(0.008, 0.004, min(e.x, e.y));
    vec3 rgb = uBackdrop * (1.0 - t.a) + t.rgb + vec3(0.14, 0.24, 0.22) * border;
    oCol = vec4(rgb, 1.0);
}`;

//------------------------------------------------------------------------------------------------------------------------
//                                              MAIN WORKBENCH APPLICATION
//------------------------------------------------------------------------------------------------------------------------

class CockpitGpuWorkbench
{
    constructor()
    {
        this.canvas = document.getElementById("GpuViewportCanvas");
        this.gl = this.canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
        if (!this.gl) throw new Error("WebGL2 required");

        this.typeface   = new ProceduralTypefaceSheet();
        this.hudEncoder = new WindshieldOpticalHudEncoder();
        this.cluEncoder = new InstrumentClusterEncoder();
        this.hmiEncoder = new CenterConsoleHmiEncoder();
        this.simulator  = new VehicleDynamicsSimulator();

        this.hudBuffer = new InstrumentPrimitiveBuffer(512);
        this.cluBuffer = new InstrumentPrimitiveBuffer(1024);
        this.hmiBuffer = new InstrumentPrimitiveBuffer(2048);
        this.hudBuffer.configureSurface(1024, 512);
        this.cluBuffer.configureSurface(1280, 480);
        this.hmiBuffer.configureSurface(1280, 720);

        this.config = {
            clusterTheme: 0,
            activePage: 1,      // Default to Dynamics + Dyno + Pacejka page for rich immediate telemetry!
            driveProfile: 1,    // Sport (#3dd68c)
            driverCabinCelsius: 20.5,
            passengerCabinCelsius: 21.5,
            blowerFanLevel: 4,
            driverSeatHeatLevel: 2,
            passengerSeatHeatLevel: 1,
            windshieldHudEnabled: true,
            hudBrightness: 1.15,
            stabilityControlEnabled: true,
            tractionControlEnabled: true,
            activeAeroEnabled: true,
            mediaPlaying: true,
            mediaTrackIndex: 0,
            cabinBalanceX: 0.0,
            cabinFadeY: -0.1,
            navigationZoom: 1.0,
            hoveredCommand: HmiCommand.None,
        };

        this.cameraMode   = 0; // 0: Driver Cockpit, 1: HMI Focus, 2: HUD Collimation, 3: Exterior Chase, 4: Tri-Surface Studio
        this.lookYawOff   = 0.0;
        this.lookPitchOff = 0.0;
        this.orbitYaw     = 0.58;
        this.orbitPitch   = 0.24;
        this.dragging     = false;
        this.lastMouse    = [0, 0];
        this.curInvVP     = mat4Identity();
        this.worldSurfaces= [];
        this.studioHmiRect= { x0: 0, y0: 0, x1: 1, y1: 1 };

        // Telemetry smoothing for top bar
        this.fpsAccum     = 0;
        this.frameCount   = 0;
        this.cpuEncodeUs  = 0.0;
        this.lastTimeMs   = performance.now();
    }

    async initialize()
    {
        const gl = this.gl;

        // Compile Shaders
        this.primProg    = compileProgram(gl, InstrumentPrimitiveVertexGlsl, InstrumentPrimitiveFragmentGlsl);
        this.worldProg   = compileProgram(gl, WorldGeometryVertexGlsl, WorldGeometryFragmentGlsl);
        this.surfaceProg = compileProgram(gl, CockpitSurfaceVertexGlsl, CockpitSurfaceFragmentGlsl);
        this.blitProg    = compileProgram(gl, StudioBlitVs, StudioBlitFs);

        // Create 4 Persistent Offscreen Render Targets (Zero Reallocation!)
        this.auxRearFbo = createRenderTarget(gl, 512, 288, true);
        this.hudFbo     = createRenderTarget(gl, 1024, 512, false);
        this.cluFbo     = createRenderTarget(gl, 1280, 480, false);
        this.hmiFbo     = createRenderTarget(gl, 1280, 720, false);

        // Upload Procedural 512x512 Typeface Texture
        this.typefaceTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.typefaceTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 512, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.typeface.rgba8Texels);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

        // Create 64x4 Waveform Texture
        this.waveformTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.waveformTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 64, 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.hmiEncoder.waveformRgba8);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

        // Instanced Primitive VAO + Dynamic Instance VBO (96 bytes = 24 floats per instance)
        this.primVao = gl.createVertexArray();
        this.primVbo = gl.createBuffer();
        gl.bindVertexArray(this.primVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.primVbo);
        gl.bufferData(gl.ARRAY_BUFFER, 2048 * 96, gl.DYNAMIC_DRAW);
        for (let loc = 0; loc < 6; loc++)
        {
            gl.enableVertexAttribArray(loc);
            gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 96, loc * 16);
            gl.vertexAttribDivisor(loc, 1);
        }
        gl.bindVertexArray(null);
        this.emptyVao = gl.createVertexArray();

        // Load Authentic 25,068-Triangle ControlVehicle FCT1 + Cockpit + Track Geometry
        const geom = await loadControlVehicleGeometry();
        this.meshes = {
            bodyOpaque:    createStaticMeshVao(gl, geom.bodyOpaque),
            bodyCanopy:    createStaticMeshVao(gl, geom.bodyCanopy),
            wheelLeft:     createStaticMeshVao(gl, geom.wheelLeft),
            wheelRight:    createStaticMeshVao(gl, geom.wheelRight),
            cockpit:       createStaticMeshVao(gl, geom.cockpitMesh),
            steeringWheel: createStaticMeshVao(gl, geom.steeringWheel),
            trackFloor:    createStaticMeshVao(gl, geom.trackFloor),
            trackGantries: createStaticMeshVao(gl, geom.trackGantries),
        };

        this.bindDomControls();
        this.handleResize();
        window.addEventListener("resize", () => this.handleResize());
        requestAnimationFrame(ts => this.tick(ts));
    }

    handleResize()
    {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w   = Math.max(1, Math.floor(window.innerWidth * dpr));
        const h   = Math.max(1, Math.floor(window.innerHeight * dpr));
        if (this.canvas.width !== w || this.canvas.height !== h)
        {
            this.canvas.width  = w;
            this.canvas.height = h;
        }
    }

    bindDomControls()
    {
        // Camera Mode Buttons
        document.querySelectorAll("[data-camera]").forEach(btn => {
            btn.addEventListener("click", () => {
                this.cameraMode = Number(btn.dataset.camera);
                this.lookYawOff = 0.0;
                this.lookPitchOff = 0.0;
                this.syncUiButtons();
            });
        });

        // Cluster Design Buttons
        document.querySelectorAll("[data-cluster]").forEach(btn => {
            btn.addEventListener("click", () => {
                this.config.clusterTheme = Number(btn.dataset.cluster);
                this.syncUiButtons();
            });
        });

        // HMI Page Buttons
        document.querySelectorAll("[data-hmipage]").forEach(btn => {
            btn.addEventListener("click", () => {
                this.config.activePage = Number(btn.dataset.hmipage);
                this.syncUiButtons();
            });
        });

        // Drive Mode Toggle (Auto Lap vs Manual WASD)
        document.getElementById("BtnAutoLap")?.addEventListener("click", () => {
            this.simulator.autoPilot = true;
            this.syncUiButtons();
        });
        document.getElementById("BtnManualDrive")?.addEventListener("click", () => {
            this.simulator.autoPilot = false;
            this.syncUiButtons();
        });

        // HUD Focal Depth & Luminance Sliders
        const focalSlider = document.getElementById("SliderHudFocal");
        const focalVal    = document.getElementById("ValHudFocal");
        focalSlider?.addEventListener("input", () => {
            const d = parseFloat(focalSlider.value);
            ControlVehicleSurfaces[0].focalDistanceMeters = d;
            ControlVehicleSurfaces[0].virtualScale = 2.35 * (d / 2.40);
            if (focalVal) focalVal.textContent = `${d.toFixed(1)} m`;
        });

        const lumSlider = document.getElementById("SliderHudGain");
        const lumVal    = document.getElementById("ValHudGain");
        lumSlider?.addEventListener("input", () => {
            const g = parseFloat(lumSlider.value);
            this.config.hudBrightness = g;
            if (lumVal) lumVal.textContent = `${Math.round(g * 100)}%`;
        });

        // Collapse Inspector Dock
        const dock = document.getElementById("InspectorDock");
        document.getElementById("DockToggleHeader")?.addEventListener("click", () => {
            dock?.classList.toggle("collapsed");
        });

        // Keyboard Driving & Shortcuts
        window.addEventListener("keydown", e => {
            this.simulator.keys.add(e.code);
            if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code))
            {
                if (this.simulator.autoPilot)
                {
                    this.simulator.autoPilot = false;
                    this.syncUiButtons();
                }
            }
            if (e.code === "Digit1") { this.config.clusterTheme = 0; this.syncUiButtons(); }
            if (e.code === "Digit2") { this.config.clusterTheme = 1; this.syncUiButtons(); }
            if (e.code === "Digit3") { this.config.clusterTheme = 2; this.syncUiButtons(); }
        });
        window.addEventListener("keyup", e => this.simulator.keys.delete(e.code));

        // Pointer Hover & Touch on 3D / 2D Center-Console HMI Surface + Camera Look Drag
        const resolvePointerHmiUv = (clientX, clientY) => {
            const rect = this.canvas.getBoundingClientRect();
            const nx   = (clientX - rect.left) / Math.max(1, rect.width);
            const ny   = (clientY - rect.top) / Math.max(1, rect.height);

            if (this.cameraMode === 4)
            {
                const r = this.studioHmiRect;
                if (nx >= r.x0 && nx <= r.x1 && ny >= r.y0 && ny <= r.y1)
                {
                    return { u: (nx - r.x0) / (r.x1 - r.x0), v: (ny - r.y0) / (r.y1 - r.y0) };
                }
                return null;
            }
            const ray = unprojectScreenRay(nx, ny, this.curInvVP);
            return intersectRayWithHmiSurface(ray.origin, ray.dir, this.worldSurfaces);
        };

        this.canvas.addEventListener("pointerdown", e => {
            const uv = resolvePointerHmiUv(e.clientX, e.clientY);
            if (uv)
            {
                const hit = this.hmiEncoder.resolveTouch(uv.u, uv.v);
                if (hit.command !== HmiCommand.None)
                {
                    CenterConsoleHmiEncoder.applyTouchResult(hit, this.config);
                    this.syncUiButtons();
                    return;
                }
            }
            this.dragging  = true;
            this.lastMouse = [e.clientX, e.clientY];
        });

        window.addEventListener("pointermove", e => {
            const uv = resolvePointerHmiUv(e.clientX, e.clientY);
            if (uv)
            {
                const hit = this.hmiEncoder.resolveTouch(uv.u, uv.v);
                this.config.hoveredCommand = hit.command;
                this.canvas.classList.toggle("interactive-touch", hit.command !== HmiCommand.None);
            }
            else
            {
                this.config.hoveredCommand = HmiCommand.None;
                this.canvas.classList.remove("interactive-touch");
            }

            if (this.dragging)
            {
                const dx = e.clientX - this.lastMouse[0];
                const dy = e.clientY - this.lastMouse[1];
                this.lastMouse = [e.clientX, e.clientY];
                if (this.cameraMode === 3)
                {
                    this.orbitYaw   -= dx * 0.006;
                    this.orbitPitch  = Math.max(0.05, Math.min(1.15, this.orbitPitch + dy * 0.005));
                }
                else if (this.cameraMode < 3)
                {
                    this.lookYawOff   = Math.max(-0.75, Math.min(0.75, this.lookYawOff - dx * 0.0035));
                    this.lookPitchOff = Math.max(-0.45, Math.min(0.45, this.lookPitchOff - dy * 0.0035));
                }
            }
        });

        window.addEventListener("pointerup", () => { this.dragging = false; });
        this.syncUiButtons();
    }

    syncUiButtons()
    {
        document.querySelectorAll("[data-camera]").forEach(b => b.classList.toggle("active", Number(b.dataset.camera) === this.cameraMode));
        document.querySelectorAll("[data-cluster]").forEach(b => b.classList.toggle("active", Number(b.dataset.cluster) === this.config.clusterTheme));
        document.querySelectorAll("[data-hmipage]").forEach(b => b.classList.toggle("active", Number(b.dataset.hmipage) === this.config.activePage));
        document.getElementById("BtnAutoLap")?.classList.toggle("active", this.simulator.autoPilot);
        document.getElementById("BtnManualDrive")?.classList.toggle("active", !this.simulator.autoPilot);
    }

    renderInstrumentFbo(targetFbo, primitiveBuffer, clearAlpha)
    {
        const gl = this.gl;
        gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo.fbo);
        gl.viewport(0, 0, targetFbo.width, targetFbo.height);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.clearColor(0.0, 0.0, 0.0, clearAlpha);
        gl.clear(gl.COLOR_BUFFER_BIT);

        if (primitiveBuffer.count > 0)
        {
            gl.useProgram(this.primProg);
            gl.uniform2f(gl.getUniformLocation(this.primProg, "uSurfaceSizePx"), targetFbo.width, targetFbo.height);
            gl.uniform1f(gl.getUniformLocation(this.primProg, "uElapsedSeconds"), this.simulator.reading.elapsedSeconds);
            gl.uniform1f(gl.getUniformLocation(this.primProg, "uDistanceRangePx"), ProceduralTypefaceSheet.DistanceRangePx);

            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, this.typefaceTex);
            gl.uniform1i(gl.getUniformLocation(this.primProg, "uTypefaceSheet"), 0);

            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, this.waveformTex);
            gl.uniform1i(gl.getUniformLocation(this.primProg, "uWaveformStrip"), 1);

            gl.activeTexture(gl.TEXTURE2);
            gl.bindTexture(gl.TEXTURE_2D, this.auxRearFbo.tex);
            gl.uniform1i(gl.getUniformLocation(this.primProg, "uAuxCameraFeed"), 2);

            gl.bindVertexArray(this.primVao);
            gl.bindBuffer(gl.ARRAY_BUFFER, this.primVbo);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, primitiveBuffer.activeSubarray());
            gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, primitiveBuffer.count);
            gl.bindVertexArray(null);
        }
    }

    renderWorldScene(viewProj, cameraPos, interiorView)
    {
        const gl  = this.gl;
        const sim = this.simulator;
        const vehOrigin = [sim.posX, sim.posY, 0.0];
        const vehModel  = mat4Multiply(mat4Translate(vehOrigin[0], vehOrigin[1], 0.0), mat4RotateZ(sim.yaw));

        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.useProgram(this.worldProg);
        gl.uniformMatrix4fv(gl.getUniformLocation(this.worldProg, "uViewProj"), false, viewProj);
        gl.uniform3fv(gl.getUniformLocation(this.worldProg, "uCameraWorldPos"), cameraPos);

        const uModelLoc = gl.getUniformLocation(this.worldProg, "uModel");
        const uFloorLoc = gl.getUniformLocation(this.worldProg, "uIsTrackFloor");

        // 1. Procedural Endless Track Floor centered at snapped X
        const snapX = Math.floor(sim.posX / 40.0) * 40.0;
        gl.uniform1i(uFloorLoc, 1);
        gl.uniformMatrix4fv(uModelLoc, false, mat4Translate(snapX, 0.0, 0.0));
        gl.bindVertexArray(this.meshes.trackFloor.vao);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.trackFloor.vertexCount);

        // 2. Track Gantries & Brake Markers
        gl.uniform1i(uFloorLoc, 0);
        gl.uniformMatrix4fv(uModelLoc, false, mat4Translate(snapX, 0.0, 0.0));
        gl.bindVertexArray(this.meshes.trackGantries.vao);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.trackGantries.vertexCount);

        // 3. ControlVehicle Opaque Body + Cockpit Interior
        gl.uniformMatrix4fv(uModelLoc, false, vehModel);
        gl.bindVertexArray(this.meshes.bodyOpaque.vao);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.bodyOpaque.vertexCount);

        gl.bindVertexArray(this.meshes.cockpit.vao);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.cockpit.vertexCount);

        if (!interiorView)
        {
            gl.bindVertexArray(this.meshes.bodyCanopy.vao);
            gl.drawArrays(gl.TRIANGLES, 0, this.meshes.bodyCanopy.vertexCount);
        }

        // 4. Rotating Flat-Bottom Steering Wheel at (0.41, 0.34, 1.02) with 18-deg column tilt
        const steerAngle = sim.reading.steeringNormalized * 3.6;
        let swModel = mat4Multiply(vehModel, mat4Translate(0.41, 0.34, 1.02));
        swModel = mat4Multiply(swModel, mat4RotateY(-18.0 * Math.PI / 180.0));
        swModel = mat4Multiply(swModel, mat4RotateX(steerAngle));
        gl.uniformMatrix4fv(uModelLoc, false, swModel);
        gl.bindVertexArray(this.meshes.steeringWheel.vao);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.steeringWheel.vertexCount);

        // 5. Four Spinning & Front-Steered ControlVehicle Alloy Rims + Tyres
        for (const axle of AxleMounts)
        {
            let wModel = mat4Multiply(vehModel, mat4Translate(axle.mount[0], axle.mount[1], axle.mount[2]));
            if (axle.front) wModel = mat4Multiply(wModel, mat4RotateZ(sim.reading.steeringNormalized * 0.42));
            wModel = mat4Multiply(wModel, mat4RotateY(sim.wheelSpin));
            gl.uniformMatrix4fv(uModelLoc, false, wModel);
            const mesh = axle.mirror ? this.meshes.wheelRight : this.meshes.wheelLeft;
            gl.bindVertexArray(mesh.vao);
            gl.drawArrays(gl.TRIANGLES, 0, mesh.vertexCount);
        }
        gl.bindVertexArray(null);
    }

    render3DCockpitDisplays(viewProj, cameraPos)
    {
        const gl = this.gl;
        gl.useProgram(this.surfaceProg);
        gl.uniformMatrix4fv(gl.getUniformLocation(this.surfaceProg, "uViewProj"), false, viewProj);
        gl.uniform3fv(gl.getUniformLocation(this.surfaceProg, "uCameraWorldPos"), cameraPos);
        gl.bindVertexArray(this.emptyVao);

        const texBySlot = {
            windshieldHud:     this.hudFbo.tex,
            instrumentCluster: this.cluFbo.tex,
            centerConsoleHmi:  this.hmiFbo.tex,
        };

        // Render opaque LCD panels first, then additive collimated Windshield HUD combiner glass!
        const ordered = [this.worldSurfaces[1], this.worldSurfaces[2], this.worldSurfaces[0]];
        for (const s of ordered)
        {
            if (s.slot === "windshieldHud" && !this.config.windshieldHudEnabled) continue;

            if (s.collimated)
            {
                gl.enable(gl.BLEND);
                gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
                gl.depthMask(false);
            }
            else
            {
                gl.disable(gl.BLEND);
                gl.depthMask(true);
            }

            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, texBySlot[s.slot]);
            gl.uniform1i(gl.getUniformLocation(this.surfaceProg, "uDisplayTex"), 0);

            gl.uniform3fv(gl.getUniformLocation(this.surfaceProg, "uQuadCenter"), s.worldCenter);
            gl.uniform3fv(gl.getUniformLocation(this.surfaceProg, "uQuadRight"), s.worldRight);
            gl.uniform3fv(gl.getUniformLocation(this.surfaceProg, "uQuadUp"), s.worldUp);
            gl.uniform2fv(gl.getUniformLocation(this.surfaceProg, "uHalfSizeMeters"), s.halfSizeMeters);
            gl.uniform3fv(gl.getUniformLocation(this.surfaceProg, "uSurfaceNormal"), s.worldNormal);
            gl.uniform1i(gl.getUniformLocation(this.surfaceProg, "uCollimatedMode"), s.collimated ? 1 : 0);
            gl.uniform3fv(gl.getUniformLocation(this.surfaceProg, "uVirtualOrigin"), s.virtualOrigin);
            gl.uniform3fv(gl.getUniformLocation(this.surfaceProg, "uVirtualRight"), s.virtualRight);
            gl.uniform3fv(gl.getUniformLocation(this.surfaceProg, "uVirtualUp"), s.virtualUp);
            gl.uniform3fv(gl.getUniformLocation(this.surfaceProg, "uVirtualNormal"), s.virtualNormal);
            gl.uniform2fv(gl.getUniformLocation(this.surfaceProg, "uVirtualHalfMeters"), s.virtualHalfMeters);
            gl.uniform1f(gl.getUniformLocation(this.surfaceProg, "uLuminanceGain"), s.luminanceGain);
            gl.uniform1f(gl.getUniformLocation(this.surfaceProg, "uGlassTintOpacity"), s.glassTintOpacity);

            gl.drawArrays(gl.TRIANGLES, 0, 6);
        }
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        gl.bindVertexArray(null);
    }

    renderTriSurfaceStudioGrid()
    {
        const gl = this.gl;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.clearColor(0.03, 0.035, 0.042, 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.useProgram(this.blitProg);
        gl.bindVertexArray(this.emptyVao);

        const drawPanel = (minX, minY, maxX, maxY, tex, bg) => {
            // Input in screen normalized [0..1] top-left -> NDC [-1..1]
            const ndcMinX = minX * 2.0 - 1.0;
            const ndcMaxX = maxX * 2.0 - 1.0;
            const ndcMinY = 1.0 - maxY * 2.0;
            const ndcMaxY = 1.0 - minY * 2.0;
            gl.uniform4f(gl.getUniformLocation(this.blitProg, "uRectNdc"), ndcMinX, ndcMinY, ndcMaxX, ndcMaxY);
            gl.uniform3fv(gl.getUniformLocation(this.blitProg, "uBackdrop"), bg);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.uniform1i(gl.getUniformLocation(this.blitProg, "uTex"), 0);
            gl.drawArrays(gl.TRIANGLES, 0, 6);
        };

        // Left Top: Windshield Optical HUD, Left Bottom: Instrument Cluster, Right: Interactive HMI Tablet
        drawPanel(0.24, 0.09, 0.56, 0.50, this.hudFbo.tex, [0.03, 0.055, 0.085]);
        drawPanel(0.24, 0.53, 0.56, 0.91, this.cluFbo.tex, [0.02, 0.024, 0.030]);
        drawPanel(0.58, 0.09, 0.985, 0.91, this.hmiFbo.tex, [0.02, 0.024, 0.030]);
        this.studioHmiRect = { x0: 0.58, y0: 0.09, x1: 0.985, y1: 0.91 };
        gl.bindVertexArray(null);
    }

    computeCamera(aspect)
    {
        const sim = this.simulator;
        const c = Math.cos(sim.yaw), s = Math.sin(sim.yaw);
        const toWorld = (lx, ly, lz) => [
            sim.posX + lx * c - ly * s,
            sim.posY + lx * s + ly * c,
            lz,
        ];

        let eye, look, fovDeg = 54.0, interior = true;

        if (this.cameraMode === 0)
        {
            // Wide Driver Cockpit: frames Windshield HUD + Cluster + Angled Center HMI Tablet simultaneously
            eye = toWorld(DriverEyeLocal[0] - 0.14, DriverEyeLocal[1] - 0.06, DriverEyeLocal[2] - 0.02);
            const dirX = Math.cos(this.lookYawOff) * Math.cos(this.lookPitchOff);
            const dirY = Math.sin(this.lookYawOff) * Math.cos(this.lookPitchOff) - 0.14;
            const dirZ = Math.sin(this.lookPitchOff) - 0.15;
            look = toWorld(eye[0] - sim.posX + dirX * 2.0, eye[1] - sim.posY + dirY * 2.0, eye[2] + dirZ * 2.0);
            // Recompute look cleanly in vehicle local frame:
            const lx = -0.32 + Math.cos(this.lookYawOff - 0.14) * 2.2;
            const ly =  0.28 + Math.sin(this.lookYawOff - 0.14) * 2.2;
            const lz =  1.38 + Math.sin(this.lookPitchOff - 0.13) * 2.2;
            look = toWorld(lx, ly, lz);
            fovDeg = 58.0;
        }
        else if (this.cameraMode === 1)
        {
            // HMI Touch Focus Cam: ergonomic close-up on Center HMI Tablet & Cluster
            eye  = toWorld(0.06, 0.06, 1.24);
            look = toWorld(0.66 + Math.sin(this.lookYawOff) * 0.2, -0.05 + this.lookYawOff * 0.3, 1.11 + this.lookPitchOff * 0.25);
            fovDeg = 44.0;
        }
        else if (this.cameraMode === 2)
        {
            // HUD Optical Collimation Parallax Test: sways driver eye +/- 6.5 cm laterally & +/- 3.5 cm vertically!
            const t = sim.reading.elapsedSeconds;
            const swayY = 0.065 * Math.sin(t * 1.9);
            const swayZ = 0.032 * Math.cos(t * 1.3);
            eye  = toWorld(DriverEyeLocal[0], DriverEyeLocal[1] + swayY, DriverEyeLocal[2] + swayZ);
            look = toWorld(4.5, DriverEyeLocal[1], 1.25);
            fovDeg = 38.0;
        }
        else
        {
            // Exterior Proving-Ground Orbit / Chase Camera
            interior = false;
            const dist = 5.4;
            const ox = Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * dist;
            const oy = Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * dist;
            const oz = Math.sin(this.orbitPitch) * dist + 0.65;
            eye  = [sim.posX + ox, sim.posY + oy, oz];
            look = [sim.posX + 0.15, sim.posY, 0.88];
            fovDeg = 46.0;
        }

        const proj = mat4Perspective(fovDeg * Math.PI / 180.0, aspect, 0.08, 450.0);
        const view = mat4LookAt(eye, look, [0, 0, 1]);
        const vp   = mat4Multiply(proj, view);
        return { eye, vp, interior };
    }

    tick(nowMs)
    {
        const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastTimeMs) * 0.001));
        this.lastTimeMs = nowMs;

        // 1. Advance Vehicle Physics & World Surface Descriptors
        this.simulator.advance(dt, this.config);
        const sim = this.simulator;
        this.worldSurfaces = buildWorldSurfaceDescriptors([sim.posX, sim.posY, 0.0], sim.yaw);

        // 2. Render Live GPU Auxiliary Rear-View Camera FBO (512x288, ZERO Readback!) when Camera Page active
        if (this.config.activePage === 3)
        {
            const gl = this.gl;
            gl.bindFramebuffer(gl.FRAMEBUFFER, this.auxRearFbo.fbo);
            gl.viewport(0, 0, this.auxRearFbo.width, this.auxRearFbo.height);
            gl.clearColor(0.03, 0.045, 0.07, 1.0);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            const c = Math.cos(sim.yaw), s = Math.sin(sim.yaw);
            const rearEye  = [sim.posX - 2.25 * c, sim.posY - 2.25 * s, 0.84];
            const rearLook = [sim.posX - 18.0 * c, sim.posY - 18.0 * s, 0.42];
            const rearVP   = mat4Multiply(mat4Perspective(65.0 * Math.PI / 180.0, 512 / 288, 0.2, 240.0), mat4LookAt(rearEye, rearLook, [0, 0, 1]));
            this.renderWorldScene(rearVP, rearEye, false);
        }

        // 3. Encode All 3 Vehicle Displays into Contiguous 96-Byte GPU Instance Buffers (Timed!)
        const t0 = performance.now();
        if (this.hmiEncoder.advanceWaveformSamples(sim.reading))
        {
            this.gl.bindTexture(this.gl.TEXTURE_2D, this.waveformTex);
            this.gl.texSubImage2D(this.gl.TEXTURE_2D, 0, 0, 0, 64, 4, this.gl.RGBA, this.gl.UNSIGNED_BYTE, this.hmiEncoder.waveformRgba8);
        }
        this.hudEncoder.encodeSurface(this.hudBuffer, this.typeface, sim.reading, this.config);
        this.cluEncoder.encodeSurface(this.cluBuffer, this.typeface, sim.reading, this.config);
        this.hmiEncoder.encodeSurface(this.hmiBuffer, this.typeface, sim.reading, this.config);
        const encodeUs = (performance.now() - t0) * 1000.0;
        this.cpuEncodeUs = this.cpuEncodeUs * 0.9 + encodeUs * 0.1;

        // 4. Rasterize All 3 Persistent Offscreen Instrument FBOs via Instanced SDF/MSDF Shaders (3 Draw Calls Total!)
        this.renderInstrumentFbo(this.hudFbo, this.hudBuffer, 0.0);
        this.renderInstrumentFbo(this.cluFbo, this.cluBuffer, 1.0);
        this.renderInstrumentFbo(this.hmiFbo, this.hmiBuffer, 1.0);

        // 5. Render Primary Viewport (3D World + Diegetic/Collimated Displays OR 2D Studio Grid)
        if (this.cameraMode === 4)
        {
            this.renderTriSurfaceStudioGrid();
        }
        else
        {
            const gl = this.gl;
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.viewport(0, 0, this.canvas.width, this.canvas.height);
            gl.clearColor(0.025, 0.032, 0.046, 1.0);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

            const aspect = this.canvas.width / Math.max(1, this.canvas.height);
            const cam    = this.computeCamera(aspect);
            this.curInvVP = mat4Invert(cam.vp);

            this.renderWorldScene(cam.vp, cam.eye, cam.interior);
            this.render3DCockpitDisplays(cam.vp, cam.eye);
        }

        // 6. Update Top-Right Live Performance Telemetry Strip every 12 frames
        this.fpsAccum += 1.0 / dt;
        this.frameCount++;
        if (this.frameCount >= 12)
        {
            const avgFps   = Math.round(this.fpsAccum / this.frameCount);
            const totalInst= this.hudBuffer.count + this.cluBuffer.count + this.hmiBuffer.count;
            const totalKb  = ((totalInst * 96) / 1024.0).toFixed(1);
            this.fpsAccum  = 0;
            this.frameCount= 0;

            const elFps = document.getElementById("MetricFps");
            const elCpu = document.getElementById("MetricCpuEncode");
            const elIns = document.getElementById("MetricInstances");
            const elMem = document.getElementById("MetricPcieUpload");
            if (elFps) elFps.textContent = `${avgFps} FPS`;
            if (elCpu) elCpu.textContent = `${Math.round(this.cpuEncodeUs)} us`;
            if (elIns) elIns.textContent = `${totalInst} (3 draws)`;
            if (elMem) elMem.textContent = `${totalKb} KB`;
        }

        requestAnimationFrame(ts => this.tick(ts));
    }
}

window.addEventListener("DOMContentLoaded", () => {
    const app = new CockpitGpuWorkbench();
    app.initialize().catch(err => console.error("[CockpitGpuWorkbench] Initialization error:", err));
});
