//============================================================================================================================================
//                                                        PARTICLECATALOG.JS
//        Original Particle Studio Catalog — Exact 1:1 Port of All 52 Original PE.Presets, Parameter Schema,
//                                    Colour Conversion Helpers, and Scene Node Factory
//============================================================================================================================================

import { PE } from './ParticleCore/pe.js';
import './ParticleCore/fibres.js';
import './ParticleCore/presets.js';
import './ParticleCore/shaders.js';
import './ParticleCore/forcefields.js';
import './ParticleCore/lightning.js';
import './ParticleCore/engine.js';

import { allocateNodeId } from './ForceGeneratorCatalog.js';
import { readTracks } from './KeyTracks.js';

export { PE };

export const MaximumParticleSystems = Infinity;
export const HaltedParticleSystems = new WeakSet();

export const ParticleKindLabels = Object.freeze({
    0: 'Streak / Point',
    1: 'Wind-driven',
    3: 'Molecular · LJ',
    4: 'Molecular · Reactive',
    5: 'VFX / Transition',
    6: 'Swarm · Flocking',
    7: 'Light Fibres',
});

export const ParticleShapeLabels = Object.freeze([
    'Streak',
    'Sphere',
    'Leaf / Paper',
    'Soft Glow',
    'Cube',
    'Coin',
    'Bubble',
]);

export const ParticleEmitShapeLabels = Object.freeze([
    'Point',
    'Sphere',
    'Disc',
    'Box',
    'Cube Surface',
]);

export const ParticleCategories = Object.freeze([
    'VFX',
    'Transitions',
    'Light fibres',
    'Wind-blown',
    'Weather',
    'Water',
    'Effects',
    'Physics',
    'Fields',
    'Ground',
    'Ambient',
    'Storms',
    'Aircraft',
    'Space',
]);

export function linearChannelToSrgb(c)
{
    const clamped = Math.max(0, Math.min(1, Number(c) || 0));
    return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

export function linearToHex(rgba)
{
    if (!Array.isArray(rgba) || rgba.length < 3) return '#ffffff';
    return '#' + [0, 1, 2]
        .map((ch) => Math.round(Math.max(0, Math.min(1, linearChannelToSrgb(rgba[ch]))) * 255).toString(16).padStart(2, '0'))
        .join('');
}

export function hexToLinear(hex, alpha = 1)
{
    const clean = typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#ffffff';
    const lin = PE.hexLinear(clean);
    lin[3] = Math.max(0, Math.min(1, Number(alpha ?? 1)));
    return lin;
}

function deepClone(value)
{
    return JSON.parse(JSON.stringify(value));
}

function presetSwatches(p)
{
    if (p.kind === 7 && p.fibre && Array.isArray(p.fibre.stops) && p.fibre.stops.length)
    {
        return p.fibre.stops.slice(0, 4).map((stop) => linearToHex(stop.col));
    }
    const list = [linearToHex(p.colA), linearToHex(p.colB)];
    if (p.kind === 4 || (p.colC && (p.colC[0] !== 1 || p.colC[1] !== 1 || p.colC[2] !== 0.3)))
    {
        list.push(linearToHex(p.colC));
    }
    return list;
}

/** All 52 original Particle Studio presets, verbatim from ParticleCore/presets.js. */
export const ParticleTemplates = Object.freeze(PE.Presets.map((preset) => Object.freeze({
    Id: preset.id,
    Name: preset.name,
    Category: preset.group,
    Summary: preset.blurb,
    Kind: preset.p.kind,
    KindLabel: ParticleKindLabels[preset.p.kind] || 'Particles',
    Palette: Object.freeze(presetSwatches(preset.p)),
    WindLink: preset.windLink || null,
    Preset: preset,
    Defaults: preset.p,
})));

export const ParticleTemplateById = Object.freeze(
    Object.fromEntries(ParticleTemplates.map((template) => [template.Id, template]))
);

function mergeDeepParams(base, patch)
{
    if (!patch || typeof patch !== 'object') return base;
    for (const [key, value] of Object.entries(patch))
    {
        if (value === undefined) continue;
        if (value && typeof value === 'object' && !Array.isArray(value) && base[key] && typeof base[key] === 'object' && !Array.isArray(base[key]))
        {
            mergeDeepParams(base[key], value);
        }
        else
        {
            base[key] = deepClone(value);
        }
    }
    return base;
}

/**
 * Creates a Fluid Studio particle node holding the exact original Particle Studio parameter block (`node.Params`).
 * `node.Position` is kept in sync with `node.Params.origin` so viewport gizmo picking/dragging and scene saving work seamlessly.
 */
export function createParticleSystem(templateId, overrides = {})
{
    const template = ParticleTemplateById[templateId] || ParticleTemplates[0];
    const params = deepClone(template.Preset.p);
    if (overrides.Params && typeof overrides.Params === 'object')
    {
        mergeDeepParams(params, overrides.Params);
    }
    if (Array.isArray(overrides.Origin) && overrides.Origin.length === 3)
    {
        params.origin = [Number(overrides.Origin[0]) || 0, Number(overrides.Origin[1]) || 0, Number(overrides.Origin[2]) || 0];
    }
    else if (Array.isArray(overrides.Position) && overrides.Position.length === 3)
    {
        params.origin = [Number(overrides.Position[0]) || 0, Number(overrides.Position[1]) || 0, Number(overrides.Position[2]) || 0];
    }
    if (overrides.Visible !== undefined) params.visible = Boolean(overrides.Visible);

    const node = {
        Id: overrides.Id || allocateNodeId('particles'),
        Kind: 'Particles',
        Template: template.Id,
        Name: overrides.Name || template.Name,
        Enabled: overrides.Enabled ?? true,
        Visible: overrides.Visible ?? true,
        Position: [...params.origin],
        Count: Math.max(64, Math.floor(params.capacity || 64)),
        Mode: ParticleKindLabels[params.kind] || 'Particles',
        Params: params,
        WindLink: template.WindLink ? deepClone(template.WindLink) : null,
        StartTime: overrides.StartTime ?? 0,
        Duration: overrides.Duration ?? 0,
        Fade: overrides.Fade ?? 0.15,
        Repeat: overrides.Repeat ?? 0,
        Tracks: readTracks(overrides.Tracks || overrides.Track),
    };
    return node;
}

/** Synchronizes top-level convenience fields (`Position`, `Count`, `Mode`, `Params.visible`) from `node.Params`. */
export function syncParticleNode(node)
{
    if (!node || !node.Params) return node;
    const p = node.Params;
    if (!Array.isArray(p.origin) || p.origin.length !== 3) p.origin = [0, 0.5, 0];
    node.Position = [p.origin[0], p.origin[1], p.origin[2]];
    node.Count = p.kind === 7 && p.fibre ? Math.max(1, Math.round(p.fibre.strands || 64)) : Math.max(64, Math.floor(p.capacity || 64));
    node.Mode = ParticleKindLabels[p.kind] || 'Particles';
    p.visible = Boolean(node.Visible && node.Enabled);
    return node;
}

/** Default original Particle Studio environment (wind + lightning + web arcs) stored on `scene.ParticleEnvironment`. */
export function createParticleEnvironment(overrides = {})
{
    const baseWind = PE.defaultWind();
    const base = {
        WindScale: overrides.WindScale ?? baseWind.windScale,
        Turbulence: overrides.Turbulence ?? baseWind.turbulence,
        Swirl: overrides.Swirl ?? baseWind.swirl,
        ShowWindArrows: overrides.ShowWindArrows ?? false,
        ArrowStride: overrides.ArrowStride ?? 3,
        ArrowRef: overrides.ArrowRef ?? baseWind.arrowRef,
        Forces: overrides.Forces ? deepClone(overrides.Forces) : PE.Forces.DefaultForces(),
        LightningAuto: overrides.LightningAuto ?? false,
        LightningIntervalMin: overrides.LightningIntervalMin ?? 3,
        LightningIntervalMax: overrides.LightningIntervalMax ?? 9,
        LightningAmp: overrides.LightningAmp ?? 2.0,
        LightningBranchChance: overrides.LightningBranchChance ?? 0.35,
        WebArcsEnabled: overrides.WebArcsEnabled ?? false,
        WebArcsInterval: overrides.WebArcsInterval ?? 0.6,
        WebArcsLinks: overrides.WebArcsLinks ?? 2,
    };
    return base;
}
