//============================================================================================================================================
//                                                     PARTICLEENGINEHOST.JS
//        Exact Original Particle Studio WebGPU Engine Host Inside Fluid Studio — Composites Fluid WebGL2 Backdrop
//       With 100% Unmodified Original PE Compute/Render Shaders, Fibres, Molecular LJ/Chemicals, Transitions,
//                            Swarms, Black Hole / Heat Shimmer Lensing, Wind Lattice & Lightning
//============================================================================================================================================

import { PE, syncParticleNode, createParticleEnvironment } from './ParticleCatalog.js';
import { SoftwareParticleFallback } from './ParticleCore/softwareFallback.js';

const Clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const FlowKinds = ['prevailing', 'gust', 'tornado', 'outflow'];

function multiplyMat4(a, b)
{
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c += 1)
        for (let r = 0; r < 4; r += 1)
        {
            let sum = 0;
            for (let i = 0; i < 4; i += 1) sum += a[i * 4 + r] * b[c * 4 + i];
            out[c * 4 + r] = sum;
        }
    return out;
}

function lookAtMat4(eye, centre, up)
{
    const fx = centre[0] - eye[0], fy = centre[1] - eye[1], fz = centre[2] - eye[2];
    const fl = Math.hypot(fx, fy, fz) || 1;
    const F = [fx / fl, fy / fl, fz / fl];
    const sx = F[1] * up[2] - F[2] * up[1];
    const sy = F[2] * up[0] - F[0] * up[2];
    const sz = F[0] * up[1] - F[1] * up[0];
    const sl = Math.hypot(sx, sy, sz) || 1;
    const S = [sx / sl, sy / sl, sz / sl];
    const U = [S[1] * F[2] - S[2] * F[1], S[2] * F[0] - S[0] * F[2], S[0] * F[1] - S[1] * F[0]];
    const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    return Float32Array.of(
        S[0], U[0], -F[0], 0,
        S[1], U[1], -F[1], 0,
        S[2], U[2], -F[2], 0,
        -dot(S, eye), -dot(U, eye), dot(F, eye), 1
    );
}

/** WebGPU perspective matrix (clip-space Z in [0, 1]), matching ParticleEditor.js ConstructPerspective. */
function perspectiveWebGpu(fovY, aspect, near, far)
{
    const k = 1 / Math.tan(fovY * 0.5);
    return Float32Array.of(
        k / aspect, 0, 0, 0,
        0, k, 0, 0,
        0, 0, far / (near - far), -1,
        0, 0, (near * far) / (near - far), 0
    );
}

export class ParticleEngineHost
{
    constructor(fluidCanvas)
    {
        this.fluidCanvas = fluidCanvas;
        this.hostElement = fluidCanvas ? fluidCanvas.parentElement : null;
        this.canvas = null;
        this.engine = null;
        this.isFallback = false;
        this.adapterName = 'Initialising…';
        this.ready = false;
        this.initFailed = false;
        this.records = new Map(); // node.Id -> runtime record
        this.nextNumber = 1;
        this.time = 0;
        this.step = 0;
        this.pendingDelta = 0;
        this.lightning = new PE.Lightning();
        this.lightning.auto = false;
        this.webNextAt = 0;
        this.floorY = 0;
        this.statistics = { systems: 0, particles: 0, alive: 0, adapter: 'Initialising…', fallback: false, ready: false };
        this.onReady = null;

        if (this.hostElement && typeof document !== 'undefined')
        {
            this.canvas = this.createOverlayCanvas();
            this.bootEngine();
        }
    }

    createOverlayCanvas()
    {
        const canvas = document.createElement('canvas');
        canvas.id = 'particle-canvas';
        canvas.className = 'particle-overlay-canvas';
        canvas.style.display = 'none';
        if (this.hostElement) this.hostElement.appendChild(canvas);
        return canvas;
    }

    async bootEngine()
    {
        try
        {
            const gpuEngine = new PE.Engine(this.canvas);
            gpuEngine.onLost = (info) => console.warn('[ParticleEngineHost] WebGPU device lost:', info);
            const info = await gpuEngine.init();
            this.engine = gpuEngine;
            this.isFallback = false;
            this.adapterName = info.adapter || 'WebGPU';
            this.ready = true;
            this.statistics.adapter = this.adapterName;
            this.statistics.fallback = false;
            this.statistics.ready = true;
        }
        catch (err)
        {
            console.warn('[ParticleEngineHost] WebGPU unavailable, using transparent software fallback:', err && err.message ? err.message : err);
            // Replace canvas so 2D context acquisition cannot collide with a prior webgpu context.
            if (this.canvas && this.canvas.parentElement) this.canvas.parentElement.removeChild(this.canvas);
            this.canvas = this.createOverlayCanvas();
            const fallback = new SoftwareParticleFallback(this.canvas);
            const info = await fallback.init();
            this.engine = fallback;
            this.isFallback = true;
            this.adapterName = info.adapter;
            this.ready = true;
            this.statistics.adapter = this.adapterName;
            this.statistics.fallback = true;
            this.statistics.ready = true;
        }
        if (this.onReady) this.onReady();
    }

    /** Computes Fluid Studio's floor Y so Particle Studio's y=0 sits flush on the Fluid floor. */
    computeFloorY(solver)
    {
        if (!solver) return 0;
        if (solver.sparse) return 0;
        const c = solver.domainCentre || [0, 0, 0];
        const h = solver.domainHalfExtent || [0, 0, 0];
        return c[1] - h[1];
    }

    ensureEnvironment(scene)
    {
        if (!scene) return createParticleEnvironment();
        if (!scene.ParticleEnvironment) scene.ParticleEnvironment = createParticleEnvironment();
        return scene.ParticleEnvironment;
    }

    applyWindLink(scene, link)
    {
        if (!scene || !link) return;
        const env = this.ensureEnvironment(scene);
        const kind = FlowKinds[link.type];
        if (!kind) return;
        let field = env.Forces.find((f) => f.Kind === kind);
        if (!field)
        {
            const flowCount = env.Forces.filter((f) => (PE.Forces.KindById(f.Kind) || {}).Give === PE.Forces.Contribution.Flow).length;
            if (flowCount >= PE.WIND.maxComps) return;
            field = {
                ...PE.Forces.BaseField(kind),
                Name: link.name,
                Enabled: false,
                Centre: [0, 0, 0],
                Radius: 2,
                Strength: 4,
                Rate: 0,
                Direction: PE.Forces.Along(0),
            };
            env.Forces.push(field);
        }
        const ch = link.set || {};
        if (ch.radius !== undefined) field.Radius = ch.radius;
        if (ch.strength !== undefined) field.Strength = ch.strength;
        if (ch.bearing !== undefined) field.Direction = PE.Forces.Along(ch.bearing);
        if (ch.freq !== undefined) field.Rate = ch.freq;
        if (link.local && link.origin)
        {
            field.Centre[0] = link.origin[0];
            field.Centre[2] = link.origin[2];
        }
        field.Enabled = true;
    }

    ensureRecord(node)
    {
        if (!this.ready || !this.engine) return null;
        syncParticleNode(node);
        const p = node.Params;
        const wantedCap = Math.max(64, Math.floor(p.capacity || 64));
        const wantedKind = p.kind | 0;
        let rec = this.records.get(node.Id);
        if (rec && (rec.cap !== wantedCap || rec.kind !== wantedKind))
        {
            if (rec.gpu) this.engine.destroySystem(rec.gpu);
            rec = null;
            this.records.delete(node.Id);
        }
        if (!rec)
        {
            const gpu = this.engine.createSystem(p);
            rec = {
                id: node.Id,
                number: this.nextNumber++,
                cap: gpu.cap,
                kind: wantedKind,
                gpu,
                accumulated: 0,
                pendingBurst: 0,
                overrideOrigin: null,
                needFill: true,
                head: 0,
                burstTimer: undefined,
            };
            this.records.set(node.Id, rec);
        }
        else if (this.isFallback && rec.gpu)
        {
            rec.gpu.P = p;
        }
        return rec;
    }

    prune(scene)
    {
        const aliveIds = new Set((scene && scene.Particles ? scene.Particles : []).map((node) => node.Id));
        for (const [id, rec] of this.records)
        {
            if (!aliveIds.has(id))
            {
                if (this.engine && rec.gpu) this.engine.destroySystem(rec.gpu);
                this.records.delete(id);
            }
        }
    }

    reset(nodeId)
    {
        const rec = this.records.get(nodeId);
        if (!rec) return;
        if (this.engine && rec.gpu) this.engine.destroySystem(rec.gpu);
        this.records.delete(nodeId);
    }

    resetAll()
    {
        if (this.engine)
        {
            for (const rec of this.records.values())
            {
                if (rec.gpu) this.engine.destroySystem(rec.gpu);
            }
        }
        this.records.clear();
        this.time = 0;
        this.step = 0;
        this.pendingDelta = 0;
        this.lightning.bolts = [];
        this.lightning.flash = 0;
        this.lightning.nextAt = 1.5;
        this.webNextAt = 0;
    }

    burst(nodeId, countOverride = null)
    {
        const rec = this.records.get(nodeId);
        if (!rec) return false;
        const count = countOverride ?? Math.min(rec.cap, Math.max(120, Math.round(rec.cap * 0.4)));
        rec.pendingBurst += count;
        return true;
    }

    burstNode(node)
    {
        if (!node || !node.Params) return false;
        const rec = this.ensureRecord(node);
        if (!rec) return false;
        const p = node.Params;
        const count = p.burstCount > 0 ? p.burstCount : Math.min(rec.cap, Math.max(120, Math.round(rec.cap * 0.5)));
        rec.pendingBurst += count;
        if (p.kind === 5 && p.transition)
        {
            // Transitions restart their whole surface wave on burst.
            rec.head = 0;
            rec.pendingBurst = rec.cap;
        }
        return true;
    }

    strikeLightning(scene)
    {
        const hit = this.lightning.strike(this.time);
        this.receiveStrike(scene, hit);
        return hit;
    }

    receiveStrike(scene, hit)
    {
        if (!scene || !hit) return;
        for (const node of scene.Particles || [])
        {
            if (node.Template === 'strikeSparks' && node.Enabled && node.Visible)
            {
                const rec = this.records.get(node.Id);
                if (rec)
                {
                    rec.overrideOrigin = [hit[0], 0.08, hit[2]];
                    rec.pendingBurst += 500;
                }
            }
        }
    }

    statsFor(nodeId)
    {
        const rec = this.records.get(nodeId);
        if (!rec || !rec.gpu) return null;
        const s = rec.gpu.stats_;
        return {
            alive: s ? s.alive : 0,
            A: s ? s.A : 0,
            B: s ? s.B : 0,
            C: s ? s.C : 0,
            energy: s ? s.energy : 0,
            cap: rec.cap,
            readbackMs: rec.gpu.readbackMs || 0,
        };
    }

    /** Records the simulation step delta; actual GPU compute + render runs right after Fluid WebGL2 renders. */
    update(scene, deltaTime)
    {
        if (!scene) return;
        this.prune(scene);
        const dt = Math.max(0, Math.min(0.05, Number(deltaTime) || 0));
        this.pendingDelta += dt;
    }

    /** Packs ParticleEnvironment forces + Fluid Studio scene.Forces into PE's 3D wind lattice and accelerate field buffer. */
    packForcesAndWind(scene, env, floorY)
    {
        const gpu = PE.Forces.ForGpu(env.Forces, this.time);
        const flowList = gpu.Lattice.slice(0, PE.WIND.maxComps);

        // Bridge Fluid Studio scene.Forces into PE wind lattice (Flow) and fieldBuf (Accelerate)
        const fluidAccel = [];
        for (const f of scene.Forces || [])
        {
            if (!f.Enabled) continue;
            const pos = [f.Position[0], f.Position[1] - floorY, f.Position[2]];
            const dir = f.Direction || [1, 0, 0];
            const bearingDeg = (Math.atan2(dir[0], dir[2]) * 180) / Math.PI;
            const t = f.Type;
            if ((t === 'UniformWind' || t === 'WindGust' || t === 'DirectionalWind') && flowList.length < PE.WIND.maxComps)
            {
                flowList.push({
                    x: pos[0], z: pos[2], radius: Math.max(1, f.Radius || 6),
                    type: t === 'WindGust' ? 1 : 0,
                    strength: f.Strength || 0,
                    bearing: bearingDeg,
                    freq: f.Frequency || 0.3,
                    enabled: true,
                });
            }
            else if ((t === 'VortexColumn' || t === 'Tornado') && flowList.length < PE.WIND.maxComps)
            {
                flowList.push({
                    x: pos[0], z: pos[2], radius: Math.max(0.5, f.Radius || 2),
                    type: 2,
                    strength: f.Strength || 0,
                    bearing: 0,
                    freq: 0,
                    enabled: true,
                });
            }
            else if (t === 'RadialBlast' && flowList.length < PE.WIND.maxComps)
            {
                flowList.push({
                    x: pos[0], z: pos[2], radius: Math.max(0.5, f.Radius || 3),
                    type: 3,
                    strength: f.Strength || 0,
                    bearing: 0,
                    freq: 0,
                    enabled: true,
                });
            }
            else if (t === 'PointAttractor' || t === 'Attractor')
            {
                fluidAccel.push({ type: 0, pos, radius: f.Radius || 4, strength: Math.abs(f.Strength || 0), swirl: f.Secondary || 0, swallow: 0, t0: 0, duration: 1e9, period: 0 });
            }
            else if (t === 'PointRepeller' || t === 'Repeller')
            {
                fluidAccel.push({ type: 0, pos, radius: f.Radius || 4, strength: -Math.abs(f.Strength || 0), swirl: 0, swallow: 0, t0: 0, duration: 1e9, period: 0 });
            }
            else if (t === 'BuoyancyPlume' || t === 'Updraft')
            {
                fluidAccel.push({ type: 2, pos, radius: f.Radius || 3, strength: f.Strength || 0, swirl: 0, swallow: 0, t0: 0, duration: 1e9, period: 0 });
            }
        }

        const components = new Float32Array(PE.WIND.maxComps * 8);
        flowList.slice(0, PE.WIND.maxComps).forEach((comp, i) =>
        {
            components.set([
                comp.x, comp.z, Math.max(0.5, comp.radius), comp.type, comp.strength,
                (comp.bearing * Math.PI) / 180, comp.freq || 0, comp.enabled ? 1 : 0,
            ], i * 8);
        });

        // Pack fieldBuf (512 bytes = 128 floats): count/time, then up to 8 fields (3 vec4 each)
        const fields = new Float32Array(128);
        let count = 0;
        const put = (type, pos, f) =>
        {
            if (count >= 8) return;
            const o = (1 + 3 * count) * 4;
            fields.set([pos[0], pos[1], pos[2], f.radius], o);
            fields.set([type, f.strength, f.swirl || 0, f.swallow || 0], o + 4);
            fields.set([f.t0 || 0, f.duration ?? 1e9, f.period || 0, 0], o + 8);
            count += 1;
        };
        for (const node of scene.Particles || [])
        {
            if (!node.Visible || !node.Enabled || !node.Params) continue;
            const a = node.Params.attractor;
            if (a && a.enabled) put(0, node.Params.origin, { radius: a.radius, strength: a.strength, swirl: a.swirl, swallow: a.swallow, t0: 0, duration: 1e9, period: 0 });
        }
        for (const node of scene.Particles || [])
        {
            if (!node.Visible || !node.Enabled || !node.Params) continue;
            const m = node.Params.magneticField;
            if (m) put(3, node.Params.origin, { radius: m.radius, strength: m.strength, swirl: m.guide, swallow: 0, t0: 0, duration: 1e9, period: 0 });
        }
        for (const entry of gpu.Forces) put(entry.type, entry.pos, entry);
        for (const entry of fluidAccel) put(entry.type, entry.pos, entry);
        fields[0] = count;
        fields[1] = this.time;

        return { components, flowCount: flowList.length, fields };
    }

    packLens(scene, viewProj, eye, aspect, fovY)
    {
        const out = new Float32Array(32);
        let holes = 0, shimmers = 0;
        const scale = 0.5 / Math.tan(fovY * 0.5);
        const project = (origin) =>
        {
            const clip = [0, 1, 2, 3].map((r) => viewProj[r] * origin[0] + viewProj[4 + r] * origin[1] + viewProj[8 + r] * origin[2] + viewProj[12 + r]);
            if (clip[3] <= 0.01) return null;
            const dist = Math.hypot(origin[0] - eye[0], origin[1] - eye[1], origin[2] - eye[2]);
            return { u: (clip[0] / clip[3]) * 0.5 + 0.5, v: 0.5 - (clip[1] / clip[3]) * 0.5, k: scale / Math.max(dist, 0.01) };
        };
        for (const node of scene.Particles || [])
        {
            if (!node.Visible || !node.Enabled || !node.Params) continue;
            const hole = node.Params.blackHole;
            if (!hole || holes >= 2) continue;
            const pt = project(node.Params.origin);
            if (!pt) continue;
            out.set([pt.u, pt.v, hole.horizon * (hole.einstein || 0) * pt.k, hole.horizon * pt.k], holes * 4);
            holes += 1;
        }
        for (const node of scene.Particles || [])
        {
            if (!node.Visible || !node.Enabled || !node.Params) continue;
            const sh = node.Params.heatShimmer;
            if (!sh || shimmers >= 2) continue;
            const pt = project(node.Params.origin);
            if (!pt) continue;
            out.set([pt.u, pt.v, sh.radius * pt.k, sh.strength], 12 + shimmers * 8);
            out.set([this.time * sh.rate, sh.freq, 0, 0], 16 + shimmers * 8);
            shimmers += 1;
        }
        out[8] = holes;
        out[9] = aspect;
        out[10] = 0.35;
        out[11] = shimmers;
        return { count: holes + shimmers, packed: out };
    }

    /** Executes the exact original Particle Studio WebGPU compute + render frame composited with Fluid's backdrop. */
    render(scene, camera, solver, playing = true)
    {
        if (!scene || !this.canvas) return;
        const env = this.ensureEnvironment(scene);
        const activeNodes = (scene.Particles || []).filter((n) => n && n.Visible && n.Enabled && n.Params);
        const hasLightning = Boolean(env.LightningAuto || env.WebArcsEnabled || this.lightning.bolts.length > 0);
        const active = activeNodes.length > 0 || hasLightning || Boolean(env.ShowWindArrows);

        if (!active)
        {
            if (this.canvas.style.display !== 'none') this.canvas.style.display = 'none';
            this.pendingDelta = 0;
            this.statistics.systems = 0;
            this.statistics.particles = 0;
            this.statistics.alive = 0;
            return;
        }

        if (!this.ready || !this.engine) return;

        // Match Fluid canvas dimensions pixel-for-pixel so backdrop blit and camera aspect align 1:1.
        const targetW = Math.max(1, this.fluidCanvas.width);
        const targetH = Math.max(1, this.fluidCanvas.height);
        if (this.canvas.width !== targetW || this.canvas.height !== targetH)
        {
            this.canvas.width = targetW;
            this.canvas.height = targetH;
            this.engine.resize(targetW, targetH);
        }
        if (this.canvas.style.display !== 'block') this.canvas.style.display = 'block';

        const dt = playing ? Math.min(0.05, this.pendingDelta) : 0;
        this.pendingDelta = 0;
        this.time += dt;
        this.step += 1;

        this.floorY = this.computeFloorY(solver);

        // Lightning & web arcs
        this.lightning.auto = Boolean(env.LightningAuto);
        this.lightning.intervalMin = env.LightningIntervalMin ?? 3;
        this.lightning.intervalMax = env.LightningIntervalMax ?? 9;
        this.lightning.amp = env.LightningAmp ?? 2.0;
        this.lightning.branchChance = env.LightningBranchChance ?? 0.35;
        if (dt > 0)
        {
            for (const hit of this.lightning.update(dt, this.time)) this.receiveStrike(scene, hit);
            if (env.WebArcsEnabled && this.time >= this.webNextAt)
            {
                const origins = activeNodes.map((n) => [n.Params.origin[0], n.Params.origin[1], n.Params.origin[2]]);
                if (origins.length >= 2) this.lightning.web(this.time, origins, { k: env.WebArcsLinks || 2, life: (env.WebArcsInterval || 0.6) * 0.9 });
                this.webNextAt = this.time + Math.max(0.1, env.WebArcsInterval || 0.6);
            }
        }

        // Camera shifted by -floorY so particle y=0 sits flush on Fluid's floor
        const aspect = targetW / Math.max(1, targetH);
        const camPos = camera.position;
        const eye = [camPos[0], camPos[1] - this.floorY, camPos[2]];
        const target = [camera.target[0], camera.target[1] - this.floorY, camera.target[2]];
        const view = lookAtMat4(eye, target, [0, 1, 0]);
        const proj = perspectiveWebGpu(camera.fovY, aspect, camera.near, camera.far);
        const viewProj = multiplyMat4(proj, view);
        const camRight = camera.right;
        const camUp = camera.up;

        const { components, flowCount, fields } = this.packForcesAndWind(scene, env, this.floorY);

        const globalU = new Float32Array(52);
        const off = PE.GLOB_OFF;
        globalU.set(viewProj, off.viewProj);
        globalU.set([camRight[0], camRight[1], camRight[2], 0], off.camRight);
        globalU.set([camUp[0], camUp[1], camUp[2], 0], off.camUp);
        globalU.set([eye[0], eye[1], eye[2], 1], off.camPos);
        globalU.set([PE.WIND.min[0], PE.WIND.min[1], PE.WIND.min[2], 0], off.windMin);
        globalU.set([PE.WIND.size[0], PE.WIND.size[1], PE.WIND.size[2], 0], off.windSize);
        globalU.set([PE.WIND.dim[0], PE.WIND.dim[1], PE.WIND.dim[2], flowCount], off.windDim);
        globalU.set([this.time, dt, this.step, env.WindScale ?? 1], off.timing);
        globalU.set([env.ArrowRef ?? 6, 0.012, this.lightning.flash, env.Turbulence ?? 0.35], off.viz);
        globalU.set([env.Swirl ?? 1.2, 0.45, 0.22, env.ArrowStride ?? 3], off.swirl);

        const tanHalfFov = Math.tan(camera.fovY * 0.5);
        const jobs = [];
        let totalBudget = 0;
        let totalAlive = 0;

        for (const node of activeNodes)
        {
            const rec = this.ensureRecord(node);
            if (!rec) continue;
            const p = node.Params;
            const gpu = rec.gpu;
            totalBudget += p.kind === 7 && p.fibre ? (p.fibre.strands || 64) : rec.cap;
            totalAlive += gpu.stats_ ? gpu.stats_.alive : (p.kind === 7 && p.fibre ? (p.fibre.strands || 64) : 0);

            if (p.kind === 7 && p.fibre)
            {
                const fibre = p.fibre;
                const key = fibre.pathShape + '|' + fibre.pathSize;
                let pathData = null;
                if (gpu.pathKey !== key)
                {
                    gpu.pathKey = key;
                    pathData = PE.samplePath(fibre.pathShape, fibre.pathSize, PE.PATH_SAMPLES);
                }
                PE.fillFibre(gpu.fibreCpu, p, {
                    lf: (this.time / Math.max(0.1, fibre.loopSeconds || 8)) % 1,
                    projScale: (0.5 * targetH) / tanHalfFov,
                    viewW: targetW,
                    viewH: targetH,
                });
                jobs.push({
                    gpu, cpu: gpu.fibreCpu, path: pathData, fibre: true,
                    simulate: false, draw: false,
                    strands: fibre.strands, segments: fibre.segments, sparks: fibre.sparks > 0,
                    alpha: false, mol: false, emitN: 0, steps: 0, gd: 1,
                });
                continue;
            }

            const molecular = p.kind === 3 || p.kind === 4;
            const simulate = playing && dt > 0;
            let release = 0;
            let steps = 0;
            let stepDelta = dt;
            let head = rec.head;
            let origin = p.origin;

            if (simulate)
            {
                if (p.burstEvery > 0)
                {
                    rec.burstTimer = (rec.burstTimer ?? 0) - dt;
                    if (rec.burstTimer <= 0)
                    {
                        rec.burstTimer = p.burstEvery * (0.7 + 0.6 * Math.random());
                        rec.pendingBurst += p.burstCount;
                        rec.overrideOrigin = p.burstAtOrigin
                            ? null
                            : [-3 + 6 * Math.random(), 3.5 + 2.5 * Math.random(), -3 + 6 * Math.random()];
                    }
                }
                if (rec.overrideOrigin) { origin = rec.overrideOrigin; rec.overrideOrigin = null; }
                if (molecular)
                {
                    steps = Clamp(Math.round(dt / p.simDt), 1, 8);
                    stepDelta = Math.min(dt / steps, p.simDt * 1.25);
                    if (rec.needFill) { release = gpu.cap; rec.needFill = false; head = 0; }
                }
                else
                {
                    rec.accumulated += (p.rate || 0) * dt;
                    release = Math.floor(rec.accumulated);
                    rec.accumulated -= release;
                    release = Math.min(gpu.cap, release + rec.pendingBurst);
                    rec.pendingBurst = 0;
                    rec.head = (head + release) % gpu.cap;
                }
            }

            const half = p.boxHalf[0];
            const cutoff = 2.5 * p.sigma;
            const gridDim = molecular ? Clamp(Math.floor((2 * half) / cutoff), 1, PE.MAX_GD) : 1;

            PE.fillSys(gpu.cpu, p, {
                origin,
                dt: stepDelta,
                time: this.time,
                frame: this.step,
                cap: gpu.cap,
                emitN: release,
                head,
                seed: (this.step * 7919 + rec.number * 104729) >>> 0,
                mol: molecular,
                gd: gridDim,
                cellSize: molecular ? (2 * half) / gridDim : 1,
            });

            jobs.push({
                gpu,
                cpu: gpu.cpu,
                simulate,
                mol: molecular,
                emitN: release,
                steps,
                gd: gridDim,
                swarm: p.kind === 6,
                readStats: simulate && this.step % 3 === 0,
                draw: true,
                alpha: p.blend === 'alpha',
                cube: p.shape === 4,
                shatter: Boolean(p.transition && p.transition.fragment),
                fly: Boolean(p.transition && p.transition.after === 'butterfly'),
            });
        }

        const segCount = this.lightning.pack(this.time);
        const lens = this.packLens(scene, viewProj, eye, aspect, camera.fovY);

        this.engine.render({
            glob: globalU,
            fields,
            lensCount: lens.count,
            lens: lens.packed,
            comps: components,
            clear: [0.035 + this.lightning.flash * 0.22, 0.037 + this.lightning.flash * 0.22, 0.045 + this.lightning.flash * 0.22],
            floor: false,
            arrows: Boolean(env.ShowWindArrows),
            lines: null,
            lineCount: 0,
            segCount,
            segData: this.lightning.dataBuf,
            jobs,
            probe: null,
            backdropCanvas: this.isFallback ? null : this.fluidCanvas,
        });

        this.statistics.systems = activeNodes.length;
        this.statistics.particles = totalAlive || totalBudget;
        this.statistics.alive = totalAlive;
    }
}
