/*==========================================================================================================================================
                                                       TERRAINLANDFORMS.JS
==========================================================================================================================================*/
// Phase L1 · Universal Parametric SDF Macro-Landform Primitives ("Generate Any Landform" foundation)
//
// Every landform archetype is an analytic signed elevation profile h(x, z) (metres, + uplift / − carve) with a smooth
// support weight w(x, z) in [0..1]. A few archetypes (slot canyon, cenote, sea-cliff headland) additionally expose a
// true-3D carve SDF f(x, y, z) that the sparse volumetric brick tier in TerrainLayerStack.js meshes with Dual Surface Nets
// (undercut walls, overhang lips and wave-cut notches that a heightfield cannot represent).
//
// Each 'landform' layer = 1 archetype + 1 placement generator:
//   single  : one gizmo-placed instance (centre / radius / height / azimuth / length handles)
//   chain   : 3D Catmull-Rom path — linear archetypes sweep the whole path (per-knot width & depth), radial ones repeat along it
//   range   : A → B ridge-range array (count + spacing / height / radius / lateral jitter + end taper)
//   scatter : seeded Poisson-disc field inside a circular footprint (count / min spacing / jitter)
//
// Instances inside one layer merge with a value-aware smooth max (uplift) / smooth min (carve) so overlapping peaks don't
// double up, then the merged field composes onto the stack with 7 CSG combine modes (Add, Subtract, Smooth Union,
// Smooth Subtract, Max, Min, Lerp) against a selectable anchor surface (base slab, current surface, sea level, absolute Y).
//
// This module is dependency-free on purpose (no import cycle with TerrainLayerStack.js) and runs headless in Node.

/*==========================================================================================================================================
                                                     SCALAR HELPERS, HASH NOISE & PRNG
==========================================================================================================================================*/
const DEG = Math.PI / 180.0;
const TAU = Math.PI * 2.0;
const Sat = X => (X < 0.0 ? 0.0 : X > 1.0 ? 1.0 : X);
const Clp = (V, Lo, Hi) => (V < Lo ? Lo : V > Hi ? Hi : V);
const Lerp = (A, B, T) => A + (B - A) * T;
const SStep = (E0, E1, X) =>
{
    const T = Sat((X - E0) / ((E1 - E0) || 1e-6));
    return T * T * (3.0 - 2.0 * T);
};
const Num = (V, Def) => (V !== null && V !== "" && Number.isFinite(Number(V)) ? Number(V) : Def);

function LfHash(Ix, Iz, Seed)
{
    let H = (Math.imul(Ix | 0, 374761393) + Math.imul(Iz | 0, 668265263) + Math.imul(Seed | 0, 2147483647)) | 0;
    H = Math.imul(H ^ (H >>> 13), 1274126177);
    H ^= H >>> 16;
    return (H >>> 0) / 4294967296.0;
}

/** Smooth quintic value noise in [-1, 1]. */
export function LfNoise(X, Z, Seed = 911)
{
    const Ix = Math.floor(X), Iz = Math.floor(Z);
    const Fx = X - Ix, Fz = Z - Iz;
    const Ux = Fx * Fx * Fx * (Fx * (Fx * 6.0 - 15.0) + 10.0);
    const Uz = Fz * Fz * Fz * (Fz * (Fz * 6.0 - 15.0) + 10.0);
    const A = LfHash(Ix, Iz, Seed), B = LfHash(Ix + 1, Iz, Seed);
    const C = LfHash(Ix, Iz + 1, Seed), D = LfHash(Ix + 1, Iz + 1, Seed);
    return (Lerp(Lerp(A, B, Ux), Lerp(C, D, Ux), Uz)) * 2.0 - 1.0;
}

/** Fractal value noise, approximately in [-1, 1]. */
export function LfFbm(X, Z, Octaves = 4, Seed = 911)
{
    let Sum = 0.0, Amp = 0.5, Norm = 0.0, F = 1.0;
    for (let O = 0; O < Octaves; ++O)
    {
        Sum += LfNoise(X * F + O * 17.13, Z * F - O * 9.71, Seed + O * 131) * Amp;
        Norm += Amp;
        Amp *= 0.5;
        F *= 2.03;
    }
    return Sum / Math.max(1e-6, Norm);
}

/** Deterministic Mulberry32 PRNG in [0, 1). */
export function LfRng(Seed)
{
    let A = (Seed | 0) ^ 0x9e3779b9;
    return () =>
    {
        A = (A + 0x6d2b79f5) | 0;
        let T = Math.imul(A ^ (A >>> 15), 1 | A);
        T = (T + Math.imul(T ^ (T >>> 7), 61 | T)) ^ T;
        return ((T ^ (T >>> 14)) >>> 0) / 4294967296.0;
    };
}

/** Polynomial smooth min / max (k in metres). */
export function LfSmin(A, B, K)
{
    if (K <= 1e-6) return Math.min(A, B);
    const H = Sat(0.5 + (0.5 * (B - A)) / K);
    return B + (A - B) * H - K * H * (1.0 - H);
}
export function LfSmax(A, B, K)
{
    return -LfSmin(-A, -B, K);
}

const Superellipse = (U, V, N) => Math.pow(Math.pow(Math.abs(U), N) + Math.pow(Math.abs(V), N), 1.0 / N);
const WrapAngle = A => Math.atan2(Math.sin(A), Math.cos(A));
const Fract = X => X - Math.floor(X);

/*==========================================================================================================================================
                                               CATALOG: FAMILIES, MODES & PARAMETER SCHEMAS
==========================================================================================================================================*/
export const LANDFORM_FAMILIES = [
    { id: 'peaks',    label: 'Peaks, Cones & Volcanoes',               glyph: 'Mountain', accent: '#e8c27a' },
    { id: 'plateaus', label: 'Plateaus, Mesas, Buttes & Terraces',     glyph: 'Columns',  accent: '#d9a066' },
    { id: 'valleys',  label: 'Valleys, Canyons, Fjords & Grabens',     glyph: 'Spline',   accent: '#5ac8fa' },
    { id: 'ridges',   label: 'Linear Ridges, Fault Scarps & Fold Belts', glyph: 'Activity', accent: '#f0935b' },
    { id: 'aeolian',  label: 'Aeolian, Karst & Impact Forms',          glyph: 'Sparkles', accent: '#a3d977' },
    { id: 'coastal',  label: 'Coastal & Island Forms',                 glyph: 'Water',    accent: '#4fb3d9' }
];

export const LANDFORM_PLACEMENT_MODES = [
    ['Single Gizmo (1 Instance)', 'single'],
    ['3D Spline Chain (Path / Repeat Along Knots)', 'chain'],
    ['Ridge Range Array (A → B)', 'range'],
    ['Scatter Field (Seeded Poisson Disc)', 'scatter']
];

export const LANDFORM_COMBINE_MODES = [
    ['Add (Uplift / Carve by Sign)', 'add'],
    ['Subtract / Carve (|h| Down)', 'sub'],
    ['Smooth Union (Alluvial Blend k)', 'smooth_union'],
    ['Smooth Subtract (Cirque / Caldera Carve k)', 'smooth_sub'],
    ['Max (Bedrock Pierces Sediment)', 'max'],
    ['Min (Clip Under Surface)', 'min'],
    ['Lerp (Replace Toward Anchor + h)', 'lerp']
];

export const LANDFORM_ANCHOR_MODES = [
    ['Base Slab Top', 'base'],
    ['Current Surface @ Instance', 'surface'],
    ['Sea Level', 'sea'],
    ['Absolute Elevation Y', 'absolute']
];

const N = (key, label, min, max, step, def, unit = '', dec = 2, extra = {}) => ({ key, label, min, max, step, def, unit, dec, type: 'number', ...extra });
const S = (key, label, options, def, extra = {}) => ({ key, label, options, def, type: 'select', ...extra });
const WATER_OPTS = [['Off', 0], ['On (Water Tint)', 1]];
const When = (Key, Min = 1e-6) => P => Number(P[Key]) >= Min;

/*==========================================================================================================================================
                                         ANALYTIC ARCHETYPE PROFILES  h(x, z)  (Out.h metres, Out.w, Out.water)
   Radial  L: { x, y (local metres), u, v (normalised by R & R·aspect), r, th, R, H, seed, wx, wz }
   Linear  L: { t (along, metres, centred), s (across, metres), tn (0..1 along), len, R, H, env (end taper), seed, wx, wz }
==========================================================================================================================================*/
function RadialWeight(R0)
{
    return 1.0 - SStep(0.94, 1.0, R0);
}

// ---------------------------------------------------------------- PEAKS, CONES & VOLCANOES ----------------------------------------------
function FnMountainMassif(L, P, O)
{
    const R = L.r;
    if (R >= 1.0) { O.h = 0; O.w = 0; return; }
    let Pf = Math.pow(1.0 - R, P.profileGamma);
    if (P.summitPlateau > 0.0) Pf = Math.min(1.0, Pf / (1.0 - 0.95 * P.summitPlateau));
    if (P.spurCount >= 1 && P.spurStrength > 0.0)
    {
        const A = L.th * P.spurCount * 0.5 + LfNoise(R * 2.4, L.th * 1.3, L.seed + 7) * 0.55;
        const Spur = Math.pow(Math.abs(Math.cos(A)), 3.0);
        const Flank = SStep(0.04, 0.42, R) * (1.0 - SStep(0.82, 1.0, R));
        Pf *= 1.0 + P.spurStrength * 0.6 * (Spur - 0.42) * Flank;
    }
    O.h = L.H * Math.max(0.0, Pf);
    O.w = RadialWeight(R);
}

function FnHornPeak(L, P, O)
{
    const Nf = Math.round(Clp(P.faceCount, 3, 6));
    const A0 = P.faceTwistDeg * DEG;
    let Dp = 0.0, BestI = 0;
    for (let I = 0; I < Nf; ++I)
    {
        const Ai = A0 + (I * TAU) / Nf;
        const D = L.u * Math.cos(Ai) + L.v * Math.sin(Ai);
        if (D > Dp) { Dp = D; BestI = I; }
    }
    Dp /= Math.cos(Math.PI / Nf);
    const D = Lerp(L.r, Dp, P.areteSharpness);
    if (D >= 1.0 || L.r >= 1.0) { O.h = 0; O.w = 0; return; }
    let Pf = Math.pow(1.0 - D, P.flankGamma);
    if (P.cirqueDepth > 0.0)
    {
        const Ai = A0 + (BestI * TAU) / Nf;
        const Cu = Math.cos(Ai) * P.cirqueRadius, Cv = Math.sin(Ai) * P.cirqueRadius;
        const Dist = Math.hypot(L.u - Cu, L.v - Cv);
        const Bowl = Math.exp(-(Dist * Dist) / (0.075 + 0.05 * P.cirqueRadius));
        Pf -= P.cirqueDepth * 0.42 * Bowl * SStep(0.0, 0.25, 1.0 - D);
    }
    O.h = L.H * Math.max(0.0, Pf);
    O.w = RadialWeight(L.r);
}

function FnStratovolcano(L, P, O)
{
    const R = L.r;
    if (R >= 1.0) { O.h = 0; O.w = 0; return; }
    const Cr = P.craterRadius;
    let Pf = Math.pow(1.0 - Math.max(R, Cr), P.flankGamma);
    if (Cr > 0.001)
    {
        const Q = R / Cr;
        Pf -= P.craterDepth * Sat(1.0 - Q * Q) * (1.0 - SStep(0.85, 1.05, Q));
        Pf += P.rimLip * Math.exp(-Math.pow((R - Cr) / 0.045, 2.0));
        if (P.craterLake >= 1 && Q < 0.72) O.water = 1.0;
    }
    if (P.gullyCount >= 1 && P.gullyDepth > 0.0)
    {
        const Ph = L.th * P.gullyCount * 0.5 + LfNoise(R * 4.0, L.th * 2.0, L.seed + 19) * 0.7;
        const Gv = Math.abs(Math.sin(Ph));
        const Incise = (1.0 - SStep(0.0, 0.32, Gv)) * P.gullyDepth * SStep(Cr + 0.05, 0.5, R) * (1.0 - SStep(0.84, 1.0, R));
        Pf *= 1.0 - Incise;
    }
    O.h = L.H * Math.max(0.0, Pf);
    O.w = RadialWeight(R);
}

function FnShieldVolcano(L, P, O)
{
    const Lobe = P.lobeAmp * LfNoise(Math.cos(L.th) * 1.8 + 3.1, Math.sin(L.th) * 1.8 - 1.7, L.seed + 23);
    const R = L.r * (1.0 + Lobe);
    if (R >= 1.0 || L.r >= 1.0) { O.h = 0; O.w = 0; return; }
    let Pf = 1.0 - Math.pow(R, P.shieldPow);
    if (P.riftCount >= 1 && P.riftHeight > 0.0)
    {
        const Nr = Math.round(P.riftCount);
        for (let K = 0; K < Nr; ++K)
        {
            const Ak = P.riftAzimuthDeg * DEG + (K * TAU) / Nr;
            const Dth = WrapAngle(L.th - Ak);
            if (Math.cos(Dth) <= 0.0) continue;
            const Perp = L.r * Math.abs(Math.sin(Dth));
            Pf += P.riftHeight * Math.exp(-Math.pow(Perp / 0.05, 2.0)) * (1.0 - R);
        }
    }
    if (P.calderaRadius > 0.001)
    {
        Pf -= P.calderaDepth * (1.0 - SStep(P.calderaRadius * 0.72, P.calderaRadius, L.r));
    }
    O.h = L.H * Math.max(0.0, Pf);
    O.w = RadialWeight(L.r);
}

function FnCaldera(L, P, O)
{
    const R = L.r;
    if (R >= 1.0) { O.h = 0; O.w = 0; return; }
    const RimR = P.rimRadius;
    const WallW = Lerp(0.3, 0.03, P.wallSteepness) * RimR;
    let Pf;
    if (R >= RimR)
    {
        Pf = Math.pow(Sat(1.0 - (R - RimR) / Math.max(1e-3, 1.0 - RimR)), P.outerGamma);
    }
    else
    {
        const T = SStep(RimR - WallW, RimR, R);
        Pf = Lerp(-P.floorDepth, 1.0, T);
        if (P.domeHeight > 0.0)
        {
            const Dome = P.domeHeight * (1.0 + P.floorDepth) * Math.pow(Sat(1.0 - R / Math.max(0.02, P.domeRadius * RimR)), 1.5);
            Pf += Dome * (1.0 - T);
        }
        if (P.lake >= 1 && R < RimR - WallW * 0.6 && Pf < -P.floorDepth + 0.22 * (1.0 + P.floorDepth)) O.water = 1.0;
    }
    O.h = L.H * Pf;
    O.w = RadialWeight(R);
}

function FnCinderCone(L, P, O)
{
    const R = L.r;
    if (R >= 1.0) { O.h = 0; O.w = 0; return; }
    const Cr = P.craterRadius;
    const TopR = Math.min(0.95, Cr * 1.12);
    let Pf = Sat((1.0 - R) / Math.max(1e-3, 1.0 - TopR));
    Pf = Lerp(Pf, SStep(0.0, 1.0, Pf), P.toeSoft);
    if (R < TopR)
    {
        const Q = R / Math.max(1e-3, Cr);
        Pf = 1.0 - P.craterDepth * (1.0 - SStep(0.5, 1.0, Q));
    }
    if (P.breachWidthDeg > 0.5)
    {
        const Dth = Math.abs(WrapAngle(L.th - P.breachAzimuthDeg * DEG));
        const Half = P.breachWidthDeg * DEG * 0.5;
        const InBreach = 1.0 - SStep(Half, Half + 0.3, Dth);
        const BreachFloor = (1.0 - P.craterDepth) * Sat((1.0 - R) / Math.max(1e-3, 1.0 - Cr * 0.5));
        Pf = Lerp(Pf, Math.min(Pf, BreachFloor), InBreach);
    }
    O.h = L.H * Pf;
    O.w = RadialWeight(R);
}

function FnGraniteDome(L, P, O)
{
    if (L.r >= 1.0) { O.h = 0; O.w = 0; return; }
    const Rs = Superellipse(L.u, L.v, P.squareness);
    if (Rs >= 1.0) { O.h = 0; O.w = RadialWeight(L.r); return; }
    let Pf = Math.pow(Sat(1.0 - Math.pow(Rs, P.domeExp)), P.bulge);
    if (P.sheetCount >= 1 && P.sheetStrength > 0.0)
    {
        const Q = Pf * P.sheetCount;
        const F = Math.floor(Q);
        const Stepped = (F + SStep(0.55, 0.95, Q - F)) / P.sheetCount;
        Pf = Lerp(Pf, Stepped, P.sheetStrength);
    }
    if (P.halfCut > 0.0)
    {
        const C = 1.0 - 1.6 * P.halfCut;
        Pf *= 1.0 - SStep(C, C + 0.035, L.u);
    }
    O.h = L.H * Pf;
    O.w = RadialWeight(L.r);
}

function FnDrumlin(L, P, O)
{
    const C = Clp(P.crestOffset, -0.6, 0.6);
    const U = L.u;
    if (L.r >= 1.0 && Math.abs(U) >= 1.0) { O.h = 0; O.w = 0; return; }
    let E;
    if (U < C) E = Math.pow(Sat(1.0 - Math.pow((C - U) / (1.0 + C), 2.0)), 0.5 * P.bluntness);
    else E = Math.pow(Sat(1.0 - (U - C) / (1.0 - C)), P.leeTaper);
    const HalfW = Math.max(0.02, U < C ? Math.sqrt(Sat(1.0 - Math.pow((C - U) / (1.0 + C), 2.0))) : Math.pow(Sat(1.0 - (U - C) / (1.0 - C)), 0.6));
    const Nv = L.v / HalfW;
    const Pf = Math.pow(Sat(1.0 - Nv * Nv), 0.75) * E;
    O.h = L.H * Pf;
    O.w = 1.0 - SStep(0.94, 1.0, Math.max(Math.abs(U), Math.abs(L.v)));
}

// ---------------------------------------------------------------- PLATEAUS, MESAS, BUTTES & TERRACES ---------------------------------
function ErodedSuperRadius(L, P, Squareness)
{
    let Rs = Superellipse(L.u, L.v, Squareness);
    if (P.edgeErosion > 0.0)
    {
        const Nz = LfFbm(L.x / (L.R * 0.32) + 5.3, L.y / (L.R * 0.32) - 2.1, 4, L.seed + 41);
        Rs *= 1.0 + P.edgeErosion * 0.32 * Math.max(0.0, Nz + 0.15);
    }
    return Rs;
}

function FnMesa(L, P, O)
{
    if (L.r >= 1.0) { O.h = 0; O.w = 0; return; }
    const Rs = ErodedSuperRadius(L, P, P.squareness);
    const CapR = P.capRadius;
    const CliffW = Lerp(0.18, 0.012, P.cliffSteepness);
    const TalusH = P.talusHeight;
    const ApronM = (TalusH * L.H) / Math.tan(Clp(P.talusAngleDeg, 20, 45) * DEG);
    const ApronW = Math.max(0.01, Math.min(Math.max(0.01, 1.0 - CapR - CliffW), ApronM / Math.max(1.0, L.R)));
    let Pf;
    if (Rs <= CapR) Pf = 1.0;
    else if (Rs <= CapR + CliffW) Pf = Lerp(1.0, TalusH, SStep(CapR, CapR + CliffW, Rs));
    else Pf = TalusH * Math.pow(Sat(1.0 - (Rs - CapR - CliffW) / ApronW), 1.25);
    if (Math.abs(P.capDipDeg) > 0.01)
    {
        Pf += (Math.tan(P.capDipDeg * DEG) * L.x / Math.max(1.0, L.H)) * SStep(TalusH, 1.0, Pf);
    }
    O.h = L.H * Pf;
    O.w = RadialWeight(L.r);
}

function FnSteppedButte(L, P, O)
{
    if (L.r >= 1.0) { O.h = 0; O.w = 0; return; }
    const Rs = ErodedSuperRadius(L, P, P.squareness);
    const E = Sat((Rs - P.topRadius) / Math.max(1e-3, 1.0 - P.topRadius));
    const Steps = Math.max(1, Math.round(P.stepCount));
    const Q = E * Steps;
    const F = Math.min(Steps - 1, Math.floor(Q));
    const Fr = Q - F;
    const RiserLen = (1.0 - P.benchRatio) * Lerp(1.0, 0.15, P.riserSteepness);
    const RiserT = SStep(P.benchRatio, Math.min(1.0, P.benchRatio + RiserLen), Fr);
    let Pf = E >= 1.0 ? 0.0 : 1.0 - (F + RiserT) / Steps;
    Pf = Lerp(Pf, 1.0 - E, P.weathering);
    O.h = L.H * Math.max(0.0, Pf);
    O.w = RadialWeight(L.r);
}

function FnCuesta(L, P, O)
{
    const Sp = L.s - P.scarpSinuosity * L.R * 0.6 * LfNoise(L.t / (L.R * 0.9), 3.7, L.seed + 53);
    const TanDip = Math.tan(Clp(P.dipDeg, 1, 60) * DEG);
    let Pf;
    if (Sp >= 0.0)
    {
        Pf = Sat((L.H - Sp * TanDip) / Math.max(1.0, L.H)) * (1.0 - SStep(0.82 * L.R, L.R, Sp));
    }
    else
    {
        const ScarpW = Lerp(0.5, 0.03, P.scarpSteepness) * L.R;
        let T = SStep(0.0, ScarpW, -Sp);
        if (P.strataBenches >= 1)
        {
            const Q = T * P.strataBenches;
            T = Lerp(T, (Math.floor(Q) + SStep(0.4, 1.0, Q - Math.floor(Q))) / P.strataBenches, 0.65);
        }
        Pf = 1.0 - T;
    }
    if (P.crestRound > 0.0) Pf *= 1.0 - P.crestRound * 0.22 * Math.exp(-Math.pow(Sp / (0.12 * L.R), 2.0));
    O.h = L.H * Math.max(0.0, Pf) * L.env;
    O.w = (1.0 - SStep(0.92, 1.0, Math.abs(L.s) / L.R)) * L.env;
}

function FnAlluvialFan(L, P, O)
{
    const R = L.r;
    if (R >= 1.0) { O.h = 0; O.w = 0; return; }
    const Spread = Math.max(0.05, P.spreadDeg * DEG * 0.5);
    const Ang = Math.abs(L.th);
    const AngMask = 1.0 - SStep(Spread * 0.72, Spread, Ang);
    if (AngMask <= 0.0) { O.h = 0; O.w = 0; return; }
    let Pf = Math.pow(1.0 - R, P.concavity) * AngMask;
    Pf *= Lerp(1.0, Math.pow(Math.max(0.0, Math.cos((Ang / Spread) * Math.PI * 0.5)), 0.5), P.crossConvexity);
    if (P.channelCount >= 1 && P.channelDepth > 0.0)
    {
        const Ph = (L.th / Spread) * P.channelCount * Math.PI * 0.5 + LfNoise(R * 3.0, L.th, L.seed + 61) * 0.6;
        const Incise = (1.0 - SStep(0.0, 0.25, Math.abs(Math.sin(Ph)))) * P.channelDepth * SStep(0.12, 0.45, R);
        Pf *= 1.0 - Incise;
    }
    O.h = L.H * Pf;
    O.w = RadialWeight(R) * SStep(0.0, 0.12, AngMask);
}

// ---------------------------------------------------------------- VALLEYS, CANYONS, FJORDS & GRABENS -----------------------------------
function FnVValley(L, P, O)
{
    const RSide = L.R * (L.s < 0.0 ? 1.0 - 0.5 * P.asymmetry : 1.0 + 0.5 * P.asymmetry);
    const A = Math.abs(L.s) / Math.max(1.0, RSide);
    if (A >= 1.0) { O.h = 0; O.w = 0; return; }
    const Q = Sat((A - P.floorWidth) / Math.max(1e-3, 1.0 - P.floorWidth));
    let Pf = -Math.pow(1.0 - Q, P.sideGamma);
    Pf *= Lerp(1.0 - P.gradient, 1.0, L.tn);
    if (P.river >= 1 && A < P.floorWidth + 0.06) O.water = L.env;
    O.h = L.H * Pf * L.env;
    O.w = RadialWeight(A) * L.env;
}

function FnUValley(L, P, O)
{
    const A = Math.abs(L.s) / L.R;
    if (A >= 1.0) { O.h = 0; O.w = 0; return; }
    const TroughFrac = 1.0 - P.shoulderWidth;
    const Trough = Sat(1.0 - Math.pow(A / Math.max(0.05, TroughFrac), P.uPow));
    const Shoulder = P.shoulderWidth > 0.0 ? P.shoulderLevel * (1.0 - SStep(TroughFrac, 1.0, A)) : 0.0;
    let Pf = -(Trough * (1.0 - Shoulder) + Shoulder);
    Pf *= Lerp(1.0 - P.gradient, 1.0, L.tn);
    if (P.river >= 1 && Trough > 0.92) O.water = L.env;
    O.h = L.H * Pf * L.env;
    O.w = RadialWeight(A) * L.env;
}

function FnFjord(L, P, O)
{
    const Rm = L.R * (1.0 + P.mouthFlare * L.tn * L.tn);
    const A = Math.abs(L.s) / Rm;
    if (A >= 1.0) { O.h = 0; O.w = 0; return; }
    const Trough = Sat(1.0 - Math.pow(A, P.uPow));
    const Sill = 1.0 - P.sillHeight * Math.exp(-Math.pow((L.tn - 0.9) / 0.06, 2.0));
    const Pf = -Trough * Sill * Lerp(0.55, 1.0, L.tn);
    if (P.waterline >= 1 && Trough > 0.25) O.water = L.env;
    O.h = L.H * Pf * L.env;
    O.w = RadialWeight(A) * L.env;
}

function SlotCanyonAcross(L, P)
{
    return L.s - P.sinuosity * L.R * 3.0 * LfNoise(L.t / (L.R * 3.2), 1.9, L.seed + 71);
}

function FnSlotCanyon(L, P, O)
{
    const Sp = SlotCanyonAcross(L, P);
    const Reach = 1.0 + 2.0 * P.rimFlare;
    const A = Math.abs(Sp) / L.R;
    if (A >= Reach) { O.h = 0; O.w = 0; return; }
    let Pf = -(1.0 - SStep(0.8, 1.0, A));
    if (P.rimFlare > 0.0) Pf = Math.min(Pf, -0.12 * (1.0 - SStep(1.0, Reach, A)));
    Pf *= Lerp(1.0 - P.gradient, 1.0, L.tn);
    O.h = L.H * Pf * L.env;
    O.w = (1.0 - SStep(0.94 * Reach, Reach, A)) * L.env;
}

function VolSlotCanyon(L, P, Py, SurfHere, _SurfCenter)
{
    const Sp = SlotCanyonAcross(L, P);
    const Depth = L.H * Lerp(1.0 - P.gradient, 1.0, L.tn) * L.env;
    if (Depth < 2.0) return 1e3;
    const Lip = Math.min(P.lipThicknessM, Depth * 0.6);
    const D = SurfHere - Py;
    const Below = Math.max(0.0, D - Lip);
    const Q = Sat(Below / Math.max(1.0, Depth - Lip));
    const HalfW = L.R * 0.8 + Below * Math.tan(P.wallSlantDeg * DEG) * (1.0 - 0.55 * Q) + P.chamberBulge * L.R * Math.sin(Math.PI * Q);
    return Math.max(Math.abs(Sp) - HalfW, Py - (SurfHere - Lip), (SurfHere - Depth * 0.97) - Py);
}

function FnRiftGraben(L, P, O)
{
    const A = L.s / L.R;
    const Aa = Math.abs(A);
    if (Aa >= 1.0) { O.h = 0; O.w = 0; return; }
    const Fp = P.grabenWidth;
    const Tw = Lerp(0.12, 0.012, P.faultSteepness);
    const Steps = Math.max(1, Math.round(P.stepCount));
    let Drop = 0.0;
    for (let K = 0; K < Steps; ++K)
    {
        const Fk = Fp * (1.0 - K * 0.16);
        Drop += (1.0 / Steps) * (1.0 - SStep(Fk - Tw, Fk + Tw, Aa));
    }
    Drop *= Math.max(0.0, 1.0 + P.halfGrabenTilt * (A / Math.max(0.05, Fp)) * 0.5);
    let Pf = -Drop + P.shoulderUplift * Math.exp(-Math.pow((Aa - Fp - 0.14) / 0.16, 2.0));
    Pf *= 1.0 - SStep(0.82, 1.0, Aa);
    O.h = L.H * Pf * L.env;
    O.w = RadialWeight(Aa) * L.env;
}

function FnRiverChannel(L, P, O)
{
    const Lam = Math.max(20.0, P.meanderWavelengthM);
    const Phase = (TAU * L.t) / Lam + P.meanderIrregularity * 2.5 * LfNoise(L.t / Lam, 4.4, L.seed + 83);
    const Sp = L.s - P.meanderAmpM * Math.sin(Phase);
    const Fw = Math.max(1.0, P.floodplainWidth) * L.R;
    const Reach = Math.max(L.R, Fw);
    const Ab = Math.abs(Sp);
    if (Ab >= Reach) { O.h = 0; O.w = 0; return; }
    const A = Ab / L.R;
    let Pf = 0.0;
    if (A < 1.0)
    {
        Pf = -Math.pow(Sat(1.0 - A * A), 0.8);
        const Curv = Math.cos(Phase);
        Pf *= 1.0 + P.pointBarAsym * 0.6 * Math.sign(Sp) * Curv * A;
        if (A < 0.8) O.water = L.env;
    }
    if (P.floodplainWidth > 0.0 && P.floodplainDepth > 0.0)
    {
        const Fp = 1.0 - SStep(Fw - L.R * 0.6, Fw, Ab);
        Pf = Math.min(Pf, -P.floodplainDepth * Fp);
    }
    O.h = L.H * Pf * L.env;
    O.w = (1.0 - SStep(0.94 * Reach, Reach, Ab)) * L.env;
}

// ---------------------------------------------------------------- LINEAR RIDGES, FAULT SCARPS & FOLD BELTS -----------------------------
function FnFaultScarp(L, P, O)
{
    const Sp = L.s - P.traceSinuosity * L.R * 0.6 * LfNoise(L.t / (L.R * 1.4), 2.2, L.seed + 97);
    const Aa = Math.abs(L.s) / L.R;
    if (Aa >= 1.0) { O.h = 0; O.w = 0; return; }
    const Sw = Lerp(0.02, 0.4, P.degradation) * L.R;
    const Step = SStep(-Sw, Sw, Sp);
    let Pf = Step * P.footwallShare - (1.0 - Step) * (1.0 - P.footwallShare);
    if (Sp < 0.0) Pf += P.rollover * Math.exp(-Math.pow((Sp + 0.35 * L.R) / (0.22 * L.R), 2.0));
    else Pf -= Math.tan(P.backTiltDeg * DEG) * Sp / Math.max(1.0, L.H) * Step;
    Pf *= 1.0 - SStep(0.6, 1.0, Aa);
    O.h = L.H * Pf * L.env;
    O.w = RadialWeight(Aa) * L.env;
}

function FnFoldBelt(L, P, O)
{
    const Aa = Math.abs(L.s) / L.R;
    if (Aa >= 1.0) { O.h = 0; O.w = 0; return; }
    const Phi = (TAU * L.s) / Math.max(10.0, P.wavelengthM) + P.phaseDeg * DEG;
    const PhiSkew = Phi + P.asymmetry * Math.sin(Phi) * 0.9;
    const Base = Math.cos(PhiSkew);
    const Chev = Math.sign(Base) * Math.pow(Math.abs(Base), Lerp(1.0, 0.3, P.tightness));
    const Plunge = Lerp(1.0, 1.0 - P.plunge, L.tn);
    const Pf = 0.5 * (Chev + P.anticlineBias) * Plunge * (1.0 - SStep(0.7, 1.0, Aa));
    O.h = L.H * Pf * L.env;
    O.w = RadialWeight(Aa) * L.env;
}

function FnHogback(L, P, O)
{
    const Aa = Math.abs(L.s) / L.R;
    if (Aa >= 1.0) { O.h = 0; O.w = 0; return; }
    const TanDip = Math.tan(Clp(P.dipDeg, 5, 75) * DEG);
    const Hc = L.H * (1.0 - P.crestUndulation * 0.5 * (1.0 + LfNoise(L.t / (L.R * 1.5), 6.1, L.seed + 101)));
    let Pf;
    if (L.s >= 0.0)
    {
        Pf = Sat((Hc - L.s * TanDip) / Math.max(1.0, L.H));
        if (P.flatironCount >= 1 && P.notchDepth > 0.0)
        {
            const DipRun = Math.max(1.0, Hc / TanDip);
            const SN = Sat(L.s / DipRun);
            const F = Fract((L.t / Math.max(1.0, L.len)) * P.flatironCount + 0.5);
            const Dd = Math.min(F, 1.0 - F) * 2.0;
            const Gully = 1.0 - SStep(0.0, 0.12 + 0.55 * SN, Dd);
            Pf *= 1.0 - Gully * P.notchDepth * SStep(0.0, 0.25, SN);
        }
    }
    else
    {
        const ScarpW = Lerp(0.6, 0.08, P.scarpSteepness) * L.R;
        Pf = (Hc / Math.max(1.0, L.H)) * (1.0 - SStep(0.0, ScarpW, -L.s));
    }
    O.h = L.H * Math.max(0.0, Pf) * L.env;
    O.w = RadialWeight(Aa) * L.env;
}

function FnAreteRidge(L, P, O)
{
    const RSide = L.R * (L.s < 0.0 ? 1.0 - 0.5 * P.flankAsymmetry : 1.0 + 0.5 * P.flankAsymmetry);
    const A = Math.abs(L.s) / Math.max(1.0, RSide);
    if (A >= 1.0) { O.h = 0; O.w = 0; return; }
    let Pf = Math.pow(1.0 - A, 1.0 + 1.8 * P.crestSharpness);
    if (P.undulationAmp > 0.0)
    {
        Pf *= 1.0 - P.undulationAmp * 0.5 * (1.0 + LfFbm(L.t / Math.max(10.0, P.undulationWaveM), 2.7, 3, L.seed + 109));
    }
    if (P.gendarmes > 0.0)
    {
        const G = Math.pow(Math.max(0.0, LfNoise(L.t / (L.R * 0.22), 8.3, L.seed + 113)), 3.0);
        Pf += P.gendarmes * G * Math.exp(-Math.pow(A / 0.1, 2.0));
    }
    O.h = L.H * Pf * L.env;
    O.w = RadialWeight(A) * L.env;
}

// ---------------------------------------------------------------- AEOLIAN, KARST & IMPACT -----------------------------------------------
function FnBarchanDune(L, P, O)
{
    const W = Math.max(4.0, L.R);
    const Yn = L.v; // across-wind span normalised by R · aspect (aspect = horn-to-horn spread)
    if (Math.abs(Yn) >= 1.0) { O.h = 0; O.w = 0; return; }
    const Hs = L.H * Math.sqrt(Sat(1.0 - Yn * Yn));
    const Xc = P.hornLength * W * Yn * Yn * (1.0 + P.hornCurl * Yn * Yn);
    const Xi = L.x - Xc;
    const TanW = Math.tan(Clp(P.windwardDeg, 2, 25) * DEG);
    const TanL = Math.tan(Clp(P.slipfaceDeg, 20, 40) * DEG);
    const K = P.crestRound * L.H * 0.35;
    const Hh = LfSmin(Hs + Xi * TanW, Hs - Xi * TanL, K);
    O.h = Math.max(0.0, Hh);
    O.w = 1.0 - SStep(0.9, 1.0, Math.abs(Yn));
}

function FnStarDune(L, P, O)
{
    if (L.r >= 1.0) { O.h = 0; O.w = 0; return; }
    const Na = Math.round(Clp(P.armCount, 3, 7));
    let Pf = Math.pow(Sat(1.0 - L.r / 0.32), 1.4);
    const Gamma = Lerp(0.8, 2.4, P.armSharpness);
    for (let I = 0; I < Na; ++I)
    {
        const Ai = P.spiralTwist * L.r + (I * TAU) / Na;
        const Ca = Math.cos(Ai), Sa = Math.sin(Ai);
        const Along = L.u * Ca + L.v * Sa;
        if (Along <= 0.0 || Along >= P.armLength) continue;
        const Perp = Math.abs(-L.u * Sa + L.v * Ca);
        const Wd = P.armWidth * (1.0 - 0.55 * Along / P.armLength);
        const Arm = Math.pow(Sat(1.0 - Along / P.armLength), 0.8) * Math.pow(Sat(1.0 - Perp / Math.max(0.01, Wd)), Gamma);
        Pf = LfSmax(Pf, Arm, 0.06 * Math.min(Pf, Arm));
    }
    O.h = L.H * Pf;
    O.w = RadialWeight(L.r);
}

function FnTransverseDunes(L, P, O)
{
    if (L.r >= 1.0) { O.h = 0; O.w = 0; return; }
    const Lam = Math.max(10.0, P.wavelengthM);
    const Xp = L.x + P.sinuosity * Lam * 0.45 * LfNoise(L.y / (Lam * 1.6), 2.3, L.seed + 127);
    const F = Fract(Xp / Lam);
    const TanW = Math.tan(Clp(P.windwardDeg, 2, 25) * DEG);
    const TanL = Math.tan(Clp(P.slipfaceDeg, 20, 40) * DEG);
    const Fw = TanL / (TanL + TanW);
    const Prof = F < Fw ? F / Fw : (1.0 - F) / (1.0 - Fw);
    const Mod = 1.0 - P.defects * 0.65 * (0.5 + 0.5 * LfNoise(L.x / (Lam * 2.1), L.y / (Lam * 2.1), L.seed + 131));
    O.h = L.H * Prof * Mod * (1.0 - SStep(0.72, 1.0, L.r));
    O.w = RadialWeight(L.r);
}

function FnImpactCrater(L, P, O)
{
    const R = L.r;
    if (R >= 1.0) { O.h = 0; O.w = 0; return; }
    const RimR = P.rimRadius;
    const Q = R / RimR;
    let Pf;
    if (Q < 1.0)
    {
        let Qw = Q;
        if (P.terraceCount >= 1 && Q > 0.55)
        {
            const T = (Q - 0.55) / 0.45 * P.terraceCount;
            Qw = 0.55 + ((Math.floor(T) + SStep(0.45, 1.0, Fract(T))) / P.terraceCount) * 0.45;
        }
        Pf = -1.0 + (1.0 + P.rimHeight) * Math.pow(Qw, P.bowlExp);
        if (P.centralPeak > 0.0) Pf += P.centralPeak * Math.pow(Sat(1.0 - Q / 0.22), 1.5);
    }
    else
    {
        Pf = P.rimHeight * Math.pow(Sat(1.0 - (R - RimR) / Math.max(1e-3, 1.0 - RimR)), P.ejectaDecay);
        if (P.rayCount >= 1 && P.rayStrength > 0.0)
        {
            const Ray = Math.pow(Math.abs(Math.cos(P.rayCount * L.th * 0.5 + LfNoise(R * 2.0, L.th, L.seed + 137) * 0.4)), 8.0);
            Pf *= 1.0 + P.rayStrength * (Ray * 1.6 - 0.35);
        }
    }
    O.h = L.H * Pf;
    O.w = RadialWeight(R);
}

function FnCenote(L, P, O)
{
    const Outer = 1.0 + P.dolineFunnel;
    if (L.r >= Outer) { O.h = 0; O.w = 0; return; }
    const Tw = Lerp(0.6, 0.05, P.wallSteepness);
    let Pf = -(1.0 - SStep(1.0 - Tw, 1.0, L.r));
    if (P.rubbleCone > 0.0) Pf += P.rubbleCone * Math.pow(Sat(1.0 - L.r / (1.0 - Tw * 0.5)), 1.3);
    if (P.dolineFunnel > 0.0 && P.funnelDepth > 0.0) Pf = Math.min(Pf, -P.funnelDepth * (1.0 - SStep(0.9, Outer, L.r)));
    if (P.waterFill >= 1 && L.r < 1.0 - Tw * 0.7) O.water = 1.0;
    O.h = L.H * Pf;
    O.w = 1.0 - SStep(0.94 * Outer, Outer, L.r);
}

function VolCenote(L, P, Py, _SurfHere, SurfCenter)
{
    const Lip = Math.min(P.lipThicknessM, L.H * 0.6);
    const Top = SurfCenter - Lip;
    const Floor = SurfCenter - L.H * 0.96;
    const Q = Sat((Top - Py) / Math.max(1.0, Top - Floor));
    const Rc = L.R * Lerp(0.8, 1.0 + P.overhangLip, Math.sin(Math.PI * Lerp(0.15, 1.0, Q)));
    const Rad = Math.hypot(L.x, L.y);
    return Math.max(Rad - Rc, Py - Top, Floor - Py);
}

function FnKarstTowers(L, P, O)
{
    if (L.r >= 1.0) { O.h = 0; O.w = 0; return; }
    const Cell = L.R / Math.max(1.0, P.density);
    const Gx = L.x / Cell, Gy = L.y / Cell;
    const Ix = Math.floor(Gx), Iy = Math.floor(Gy);
    let Best = 0.0;
    const Exp = Lerp(1.5, 7.5, P.steepness);
    for (let Oy = -1; Oy <= 1; ++Oy)
    {
        for (let Ox = -1; Ox <= 1; ++Ox)
        {
            const Cx = Ix + Ox, Cy = Iy + Oy;
            if (LfHash(Cx, Cy, L.seed + 3) > P.coverage) continue;
            const Jx = Cx + 0.5 + (LfHash(Cx, Cy, L.seed + 5) - 0.5) * 0.5;
            const Jy = Cy + 0.5 + (LfHash(Cx, Cy, L.seed + 9) - 0.5) * 0.5;
            const Tr = P.towerRadius * (0.7 + 0.6 * LfHash(Cx, Cy, L.seed + 13));
            const D = Math.hypot(Gx - Jx, Gy - Jy) / Math.max(0.05, Tr);
            if (D >= 1.0) continue;
            const Ht = 1.0 - P.heightVariance * LfHash(Cx, Cy, L.seed + 17);
            const Prof = Math.pow(Sat(1.0 - Math.pow(D, Exp)), 0.6);
            Best = Math.max(Best, Ht * Prof);
        }
    }
    O.h = L.H * Best * (1.0 - SStep(0.8, 1.0, L.r));
    O.w = RadialWeight(L.r);
}

// ---------------------------------------------------------------- COASTAL & ISLAND FORMS -------------------------------------------------
function FnAtoll(L, P, O)
{
    const R = L.r;
    if (R >= 1.0) { O.h = 0; O.w = 0; return; }
    const Dr = (R - P.ringRadius) / Math.max(0.01, P.ringWidth);
    let Reef = Math.pow(Sat(1.0 - Math.abs(Dr)), 0.6);
    if (P.passCount >= 1)
    {
        const Cut = Math.pow(Math.abs(Math.cos(P.passCount * L.th * 0.5 + 1.3)), 40.0);
        Reef *= 1.0 - Cut;
    }
    let Hm = L.H * Reef;
    if (P.islandCount >= 1 && P.islandHeight > 0.0)
    {
        const Motu = Math.pow(Math.abs(Math.cos(P.islandCount * L.th * 0.5 + LfNoise(Math.cos(L.th) * 2.0, Math.sin(L.th) * 2.0, L.seed + 149) * 0.5)), 10.0);
        Hm += L.H * P.islandHeight * Motu * Reef;
    }
    const InnerEdge = P.ringRadius - P.ringWidth;
    const Lagoon = 1.0 - SStep(InnerEdge - 0.06, InnerEdge + 0.02, R);
    Hm -= P.lagoonDepthM * Lagoon * (1.0 - Reef);
    const OuterEdge = P.ringRadius + P.ringWidth;
    Hm -= P.outerDepthM * SStep(OuterEdge - 0.02, OuterEdge + 0.12, R) * (1.0 - Reef);
    if (Lagoon > 0.5 && Reef < 0.2) O.water = 1.0;
    O.h = Hm;
    O.w = RadialWeight(R);
}

function HeadlandRadius(L, P)
{
    let Rs = Superellipse(L.u, L.v, 2.4);
    if (P.edgeErosion > 0.0)
    {
        Rs *= 1.0 + P.edgeErosion * 0.22 * LfFbm(L.x / (L.R * 0.28) + 1.7, L.y / (L.R * 0.28) + 4.9, 4, L.seed + 157);
    }
    return Rs;
}

function FnSeaCliffHeadland(L, P, O)
{
    if (L.r >= 1.0) { O.h = 0; O.w = 0; return; }
    const Rs = HeadlandRadius(L, P);
    const CapR = P.capRadius;
    const CliffW = Lerp(0.12, 0.008, P.cliffSteepness);
    const PlatEnd = CapR + CliffW + P.platformWidth;
    let Hm;
    if (Rs <= CapR) Hm = L.H * (1.0 + P.plateauDome * (1.0 - Rs / CapR));
    else if (Rs <= CapR + CliffW) Hm = Lerp(L.H, 0.6, SStep(CapR, CapR + CliffW, Rs));
    else if (Rs <= PlatEnd) Hm = 0.6 - 0.4 * (Rs - CapR - CliffW) / Math.max(1e-3, P.platformWidth);
    else Hm = 0.2 - P.seabedDepthM * SStep(PlatEnd, Math.min(1.0, PlatEnd + 0.15), Rs);
    if (P.stackCount >= 1)
    {
        const Ns = Math.round(P.stackCount);
        for (let K = 0; K < Ns; ++K)
        {
            const Su = CapR + CliffW + 0.06 + K * 0.07;
            const Sv = (LfHash(K, 3, L.seed + 163) - 0.5) * 0.25;
            const D = Math.hypot(L.u - Su, L.v - Sv) / (0.035 + 0.02 * LfHash(K, 7, L.seed + 167));
            if (D < 1.0)
            {
                const StackH = L.H * (0.85 - 0.12 * K) * Math.pow(Sat(1.0 - Math.pow(D, 6.0)), 0.5);
                Hm = Math.max(Hm, StackH);
            }
        }
    }
    O.h = Hm;
    O.w = RadialWeight(L.r);
}

function VolSeaCliffHeadland(L, P, Py, _SurfHere, _SurfCenter, Inst)
{
    const Rs = HeadlandRadius(L, P);
    const CliffBase = P.capRadius + Lerp(0.12, 0.008, P.cliffSteepness);
    const RsM = Rs * L.R;
    const BaseM = CliffBase * L.R;
    const CenterY = Inst.refY + 0.6 + P.notchHeightM * 0.5;
    return Math.max(BaseM - P.notchDepthM - RsM, Math.abs(Py - CenterY) - P.notchHeightM * 0.5, RsM - BaseM - L.R * 0.08);
}

function FnBarrierSpit(L, P, O)
{
    const Hook = P.hookCurl * L.R * 4.0 * Math.pow(Sat((L.tn - 0.72) / 0.28), 2.0);
    const Sp = L.s - Hook;
    const LagoonW = P.lagoonWidth * L.R;
    const ReachIn = L.R + LagoonW, ReachOut = L.R * 2.0;
    if (Sp > ReachIn || Sp < -ReachOut) { O.h = 0; O.w = 0; return; }
    const Hum = 1.0 - P.duneHummocks * 0.5 * (1.0 + LfNoise(L.t / (L.R * 1.2), 5.5, L.seed + 173));
    let Hm = L.H * Hum * Math.pow(Sat(1.0 - Math.abs(Sp) / L.R), 1.3);
    if (Sp > L.R * 0.8 && LagoonW > 0.0)
    {
        const Lg = SStep(L.R * 0.8, L.R * 1.3, Sp) * (1.0 - SStep(ReachIn - L.R * 0.5, ReachIn, Sp));
        Hm -= P.lagoonDepthM * Lg;
        if (Lg > 0.5) O.water = L.env;
    }
    if (Sp < -L.R * 0.8) Hm -= P.shorefaceDepthM * SStep(-L.R * 0.8, -ReachOut * 0.8, Sp);
    const Edge = Sp >= 0.0 ? Sp / ReachIn : -Sp / ReachOut;
    O.h = Hm * L.env;
    O.w = RadialWeight(Edge) * L.env;
}

/*==========================================================================================================================================
                                                       ARCHETYPE REGISTRY (31 LANDFORMS)
==========================================================================================================================================*/
const WATER = { channel: 'water' };
const VOL = { vol: true };

export const LANDFORM_ARCHETYPES = [
    // ---------------------------------------------- Peaks, Cones & Volcanoes ----------------------------------------------
    {
        id: 'mountain_massif', family: 'peaks', kind: 'radial', label: 'Mountain Massif / Peak', badge: 'PEAK',
        desc: 'General mountain with γ concave↔convex flanks, summit plateau and radial spurs',
        defaults: { radiusM: 360, heightM: 190, aspect: 1.0 },
        params: [
            N('profileGamma', 'Slope Profile γ (convex ↔ concave)', 0.35, 3.5, 0.05, 1.6, 'γ'),
            N('summitPlateau', 'Summit Plateau', 0.0, 0.7, 0.01, 0.0, 'w'),
            N('spurCount', 'Radial Spur Ridges', 0, 16, 1, 7, 'n', 0),
            N('spurStrength', 'Spur Relief Strength', 0.0, 1.0, 0.01, 0.55, 'w', 2, { when: When('spurCount', 1) })
        ],
        fn: FnMountainMassif
    },
    {
        id: 'horn_peak', family: 'peaks', kind: 'radial', label: 'Alpine Pyramidal Horn', badge: 'HORN',
        desc: 'Matterhorn-style N-faced pyramid with knife arêtes and glacial cirque scoops',
        defaults: { radiusM: 320, heightM: 240, aspect: 1.0 },
        params: [
            N('faceCount', 'Pyramid Faces (Arêtes)', 3, 6, 1, 4, 'n', 0),
            N('faceTwistDeg', 'Face Twist', 0, 120, 1, 0, '°', 0),
            N('areteSharpness', 'Arête Sharpness', 0.0, 1.0, 0.01, 0.8, 'w'),
            N('flankGamma', 'Flank Concavity γ', 0.6, 3.0, 0.05, 1.7, 'γ'),
            N('cirqueDepth', 'Glacial Cirque Scoop Depth', 0.0, 1.0, 0.01, 0.6, 'w'),
            N('cirqueRadius', 'Cirque Position (Radius)', 0.2, 0.8, 0.01, 0.5, 'r', 2, { when: When('cirqueDepth') })
        ],
        fn: FnHornPeak
    },
    {
        id: 'stratovolcano', family: 'peaks', kind: 'radial', label: 'Stratovolcano + Summit Crater', badge: 'VOLCANO',
        desc: 'Concave composite cone, summit crater with rim lip, radial lahar gullies and optional crater lake',
        defaults: { radiusM: 420, heightM: 230, aspect: 1.0 },
        params: [
            N('flankGamma', 'Flank Concavity γ', 1.0, 3.5, 0.05, 2.1, 'γ'),
            N('craterRadius', 'Summit Crater Radius', 0.0, 0.35, 0.005, 0.12, 'r', 3),
            N('craterDepth', 'Crater Depth', 0.0, 0.5, 0.01, 0.18, 'w', 2, { when: When('craterRadius', 0.0015) }),
            N('rimLip', 'Crater Rim Lip', 0.0, 0.15, 0.005, 0.04, 'w', 3, { when: When('craterRadius', 0.0015) }),
            N('gullyCount', 'Radial Gullies (N Flutes)', 0, 48, 1, 18, 'n', 0),
            N('gullyDepth', 'Gully Incision Depth', 0.0, 0.4, 0.01, 0.14, 'w', 2, { when: When('gullyCount', 1) }),
            S('craterLake', 'Crater Lake', WATER_OPTS, 0, { ...WATER, when: When('craterRadius', 0.0015) })
        ],
        fn: FnStratovolcano
    },
    {
        id: 'shield_volcano', family: 'peaks', kind: 'radial', label: 'Shield Volcano', badge: 'SHIELD',
        desc: 'Broad low convex Hawaiian shield with lava lobes, rift-zone ridges and summit pit caldera',
        defaults: { radiusM: 620, heightM: 120, aspect: 1.0 },
        params: [
            N('shieldPow', 'Shield Flatness (Edge Steepness)', 1.2, 5.0, 0.05, 2.2, 'p'),
            N('lobeAmp', 'Lava Flow Lobes', 0.0, 0.4, 0.01, 0.12, 'w'),
            N('riftCount', 'Rift Zones', 0, 4, 1, 2, 'n', 0),
            N('riftAzimuthDeg', 'Rift Azimuth', 0, 360, 1, 30, '°', 0, { when: When('riftCount', 1) }),
            N('riftHeight', 'Rift Ridge Height', 0.0, 0.3, 0.01, 0.1, 'w', 2, { when: When('riftCount', 1) }),
            N('calderaRadius', 'Summit Pit Caldera Radius', 0.0, 0.3, 0.005, 0.08, 'r', 3),
            N('calderaDepth', 'Pit Caldera Depth', 0.0, 0.25, 0.005, 0.06, 'w', 3, { when: When('calderaRadius', 0.0015) })
        ],
        fn: FnShieldVolcano
    },
    {
        id: 'caldera', family: 'peaks', kind: 'radial', label: 'Caldera + Resurgent Dome', badge: 'CALDERA',
        desc: 'Collapsed volcano: ring rim, steep inner walls, flat floor, central resurgent dome & crater lake',
        defaults: { radiusM: 520, heightM: 150, aspect: 1.0 },
        params: [
            N('rimRadius', 'Crater Rim Radius', 0.35, 0.9, 0.01, 0.62, 'r'),
            N('wallSteepness', 'Inner Wall Steepness', 0.0, 1.0, 0.01, 0.7, 'w'),
            N('floorDepth', 'Caldera Floor Depth (× H)', 0.0, 1.0, 0.01, 0.35, 'w'),
            N('outerGamma', 'Outer Flank γ', 0.6, 3.0, 0.05, 1.6, 'γ'),
            N('domeHeight', 'Resurgent Dome Height', 0.0, 0.8, 0.01, 0.25, 'w'),
            N('domeRadius', 'Resurgent Dome Radius', 0.1, 0.6, 0.01, 0.3, 'r', 2, { when: When('domeHeight') }),
            S('lake', 'Caldera Lake', WATER_OPTS, 1, WATER)
        ],
        fn: FnCaldera
    },
    {
        id: 'cinder_cone', family: 'peaks', kind: 'radial', label: 'Cinder Cone (Breached)', badge: 'CINDER',
        desc: 'Straight 30–34° scoria flanks, wide summit crater and optional breached horseshoe side',
        defaults: { radiusM: 170, heightM: 70, aspect: 1.0 },
        params: [
            N('craterRadius', 'Crater Radius', 0.1, 0.5, 0.01, 0.28, 'r'),
            N('craterDepth', 'Crater Depth', 0.0, 0.8, 0.01, 0.35, 'w'),
            N('toeSoft', 'Toe Softening', 0.0, 1.0, 0.01, 0.5, 'w'),
            N('breachWidthDeg', 'Breach Width', 0, 140, 1, 0, '°', 0),
            N('breachAzimuthDeg', 'Breach Azimuth', 0, 360, 1, 120, '°', 0, { when: When('breachWidthDeg', 0.6) })
        ],
        fn: FnCinderCone
    },
    {
        id: 'granite_dome', family: 'peaks', kind: 'radial', label: 'Granite Batholith Dome', badge: 'DOME',
        desc: 'Superellipse exfoliation dome with onion-sheet steps and optional Half-Dome planar cliff cut',
        defaults: { radiusM: 300, heightM: 160, aspect: 1.0 },
        params: [
            N('squareness', 'Footprint Squareness', 1.6, 8.0, 0.1, 2.0, 'n', 1),
            N('domeExp', 'Flat-Top Exponent', 1.2, 6.0, 0.05, 2.4, 'p'),
            N('bulge', 'Side Bulge (Steep Walls)', 0.25, 1.5, 0.01, 0.6, 'b'),
            N('sheetCount', 'Exfoliation Sheets', 0, 10, 1, 4, 'n', 0),
            N('sheetStrength', 'Sheet Step Strength', 0.0, 1.0, 0.01, 0.45, 'w', 2, { when: When('sheetCount', 1) }),
            N('halfCut', 'Half-Dome Cliff Cut', 0.0, 0.6, 0.01, 0.0, 'w')
        ],
        fn: FnGraniteDome
    },
    {
        id: 'drumlin', family: 'peaks', kind: 'radial', label: 'Drumlin / Whaleback Hill', badge: 'HILL',
        desc: 'Glacial teardrop hill: blunt stoss end into the ice-flow azimuth, tapered lee tail',
        defaults: { radiusM: 260, heightM: 38, aspect: 0.42 },
        params: [
            N('bluntness', 'Stoss Bluntness', 0.2, 2.0, 0.02, 0.6, 'b'),
            N('leeTaper', 'Lee Tail Taper', 0.5, 3.0, 0.05, 1.4, 't'),
            N('crestOffset', 'Crest Offset (Stoss ↔ Lee)', -0.5, 0.5, 0.01, -0.25, 'u')
        ],
        fn: FnDrumlin
    },

    // ---------------------------------------------- Plateaus, Mesas, Buttes & Terraces ----------------------------------------------
    {
        id: 'mesa', family: 'plateaus', kind: 'radial', label: 'Flat-Topped Mesa / Tepui', badge: 'MESA',
        desc: 'Superellipse caprock table, sheer caprock cliff and a 32–38° talus apron with eroded re-entrants',
        defaults: { radiusM: 340, heightM: 120, aspect: 0.8, combine: 'max', anchorMode: 'base' },
        params: [
            N('squareness', 'Footprint Squareness', 1.5, 8.0, 0.1, 2.6, 'n', 1),
            N('capRadius', 'Caprock Table Radius', 0.3, 0.92, 0.01, 0.62, 'r'),
            N('cliffSteepness', 'Caprock Cliff Steepness', 0.0, 1.0, 0.01, 0.82, 'w'),
            N('talusHeight', 'Talus Apron Height (× H)', 0.0, 0.75, 0.01, 0.4, 'w'),
            N('talusAngleDeg', 'Talus Apron Angle', 25, 40, 0.5, 34, '°', 1, { when: When('talusHeight', 0.01) }),
            N('edgeErosion', 'Rim Re-entrant Erosion', 0.0, 1.0, 0.01, 0.45, 'w'),
            N('capDipDeg', 'Caprock Dip Tilt', -8, 8, 0.1, 0.0, '°', 1)
        ],
        fn: FnMesa
    },
    {
        id: 'stepped_butte', family: 'plateaus', kind: 'radial', label: 'Stepped Grand-Canyon Butte', badge: 'BUTTE',
        desc: 'Stacked strata ledges: alternating benches and risers with weathering control',
        defaults: { radiusM: 260, heightM: 140, aspect: 1.0 },
        params: [
            N('squareness', 'Footprint Squareness', 1.5, 8.0, 0.1, 3.0, 'n', 1),
            N('topRadius', 'Summit Table Radius', 0.05, 0.7, 0.01, 0.28, 'r'),
            N('stepCount', 'Strata Ledge Count', 1, 8, 1, 4, 'n', 0),
            N('benchRatio', 'Bench Width Ratio', 0.15, 0.85, 0.01, 0.5, 'w'),
            N('riserSteepness', 'Riser Cliff Steepness', 0.0, 1.0, 0.01, 0.8, 'w'),
            N('weathering', 'Weathering (Steps → Cone)', 0.0, 1.0, 0.01, 0.15, 'w'),
            N('edgeErosion', 'Ledge Edge Erosion', 0.0, 1.0, 0.01, 0.3, 'w')
        ],
        fn: FnSteppedButte
    },
    {
        id: 'cuesta', family: 'plateaus', kind: 'linear', label: 'Tilted Cuesta / Escarpment', badge: 'CUESTA',
        desc: 'Gentle dip slope + steep retreating scarp along a strike line (with stepped strata benches)',
        defaults: { radiusM: 300, heightM: 90, lengthM: 900 },
        params: [
            N('dipDeg', 'Dip-Slope Angle', 2, 35, 0.5, 9, '°', 1),
            N('scarpSteepness', 'Scarp Steepness', 0.0, 1.0, 0.01, 0.8, 'w'),
            N('scarpSinuosity', 'Scarp Retreat Sinuosity', 0.0, 0.6, 0.01, 0.2, 'w'),
            N('crestRound', 'Crest Rounding', 0.0, 1.0, 0.01, 0.3, 'w'),
            N('strataBenches', 'Scarp Strata Benches', 0, 8, 1, 0, 'n', 0)
        ],
        fn: FnCuesta
    },
    {
        id: 'alluvial_fan', family: 'plateaus', kind: 'radial', label: 'Alluvial Fan / Bench', badge: 'FAN',
        desc: 'Cone of deposition radiating from the apex down the flow azimuth with distributary channels',
        defaults: { radiusM: 380, heightM: 45, aspect: 1.0, combine: 'smooth_union', anchorMode: 'surface', blendK: 14 },
        params: [
            N('spreadDeg', 'Fan Spread Angle', 30, 220, 1, 110, '°', 0),
            N('concavity', 'Radial Concavity', 0.6, 3.0, 0.05, 1.6, 'γ'),
            N('crossConvexity', 'Cross-Fan Convexity', 0.0, 1.0, 0.01, 0.5, 'w'),
            N('channelCount', 'Distributary Channels', 0, 16, 1, 5, 'n', 0),
            N('channelDepth', 'Channel Depth', 0.0, 0.4, 0.01, 0.12, 'w', 2, { when: When('channelCount', 1) })
        ],
        fn: FnAlluvialFan
    },

    // ---------------------------------------------- Valleys, Canyons, Fjords & Grabens ----------------------------------------------
    {
        id: 'v_valley', family: 'valleys', kind: 'linear', label: 'V-Shaped Fluvial Gorge', badge: 'V-VALLEY',
        desc: 'River-cut V gorge with thalweg gradient, cut-bank vs point-bar asymmetry and river water',
        defaults: { radiusM: 150, heightM: 85, lengthM: 1000, hostLiftM: 70 },
        params: [
            N('sideGamma', 'Wall Profile γ (convex ↔ concave)', 0.5, 3.0, 0.05, 1.15, 'γ'),
            N('floorWidth', 'Valley Floor Width', 0.0, 0.5, 0.01, 0.06, 'w'),
            N('asymmetry', 'Cut-Bank ↔ Point-Bar Asymmetry', -0.9, 0.9, 0.01, 0.0, 'a'),
            N('gradient', 'Thalweg Gradient (Deeper Downstream)', 0.0, 1.0, 0.01, 0.35, 'w'),
            S('river', 'River Water', WATER_OPTS, 1, WATER)
        ],
        fn: FnVValley
    },
    {
        id: 'u_valley', family: 'valleys', kind: 'linear', label: 'U-Shaped Glacial Trough', badge: 'U-VALLEY',
        desc: 'Glacial trough with flat floor, steep walls and hanging trim-line shoulder benches',
        defaults: { radiusM: 230, heightM: 110, lengthM: 1100, hostLiftM: 95 },
        params: [
            N('uPow', 'Trough Flatness (U Power)', 1.5, 10, 0.1, 4.0, 'p', 1),
            N('shoulderWidth', 'Shoulder Bench Width', 0.0, 0.45, 0.01, 0.22, 'w'),
            N('shoulderLevel', 'Shoulder Bench Level', 0.0, 0.6, 0.01, 0.3, 'w', 2, { when: When('shoulderWidth', 0.005) }),
            N('gradient', 'Thalweg Gradient', 0.0, 1.0, 0.01, 0.2, 'w'),
            S('river', 'Valley-Floor Stream', WATER_OPTS, 0, WATER)
        ],
        fn: FnUValley
    },
    {
        id: 'fjord', family: 'valleys', kind: 'linear', label: 'Fjord (Drowned Glacial Trough)', badge: 'FJORD',
        desc: 'Over-deepened U trough flaring to the sea with a terminal-moraine sill',
        defaults: { radiusM: 200, heightM: 130, lengthM: 1200 },
        params: [
            N('uPow', 'Trough Flatness (U Power)', 2.0, 12, 0.1, 5.0, 'p', 1),
            N('mouthFlare', 'Mouth Flare', 0.0, 1.5, 0.01, 0.6, 'w'),
            N('sillHeight', 'Moraine Sill Height', 0.0, 0.8, 0.01, 0.35, 'w'),
            S('waterline', 'Fjord Water', WATER_OPTS, 1, WATER)
        ],
        fn: FnFjord
    },
    {
        id: 'slot_canyon', family: 'valleys', kind: 'linear', label: 'Slot Canyon (True-3D Undercut)', badge: '3D SLOT',
        desc: 'Narrow sinuous slot whose walls lean past 90° into true-3D undercut chambers (volumetric bricks)',
        defaults: { radiusM: 24, heightM: 72, lengthM: 420, volumetric: true, hostLiftM: 80 },
        volumetric: true,
        params: [
            N('sinuosity', 'Slot Sinuosity', 0.0, 1.0, 0.01, 0.45, 'w'),
            N('rimFlare', 'Rim Flare Bevel', 0.0, 1.0, 0.01, 0.3, 'w'),
            N('gradient', 'Floor Gradient', 0.0, 1.0, 0.01, 0.25, 'w'),
            N('wallSlantDeg', 'Wall Slant (> 90° Undercut)', 0, 35, 0.5, 18, '°', 1, VOL),
            N('chamberBulge', 'Undercut Chamber Bulge', 0.0, 1.2, 0.01, 0.6, 'w', 2, VOL),
            N('lipThicknessM', 'Overhang Lip Thickness', 2, 30, 0.5, 8, 'm', 1, VOL)
        ],
        fn: FnSlotCanyon,
        volFn: VolSlotCanyon
    },
    {
        id: 'rift_graben', family: 'valleys', kind: 'linear', label: 'Tectonic Rift Graben', badge: 'GRABEN',
        desc: 'Down-dropped block between stepped normal faults with half-graben tilt and uplifted rift shoulders',
        defaults: { radiusM: 360, heightM: 70, lengthM: 1200 },
        params: [
            N('grabenWidth', 'Graben Width', 0.2, 0.85, 0.01, 0.5, 'r'),
            N('faultSteepness', 'Fault Scarp Steepness', 0.0, 1.0, 0.01, 0.8, 'w'),
            N('stepCount', 'Step Faults', 1, 4, 1, 2, 'n', 0),
            N('halfGrabenTilt', 'Half-Graben Tilt', -1.0, 1.0, 0.01, 0.25, 'a'),
            N('shoulderUplift', 'Rift Shoulder Uplift', 0.0, 0.6, 0.01, 0.25, 'w')
        ],
        fn: FnRiftGraben
    },
    {
        id: 'river_channel', family: 'valleys', kind: 'linear', label: 'Meandering River Channel', badge: 'RIVER',
        desc: 'Sinuous meander belt: cut-bank/point-bar asymmetry, floodplain and channel water',
        defaults: { radiusM: 26, heightM: 9, lengthM: 1300 },
        params: [
            N('meanderAmpM', 'Meander Amplitude', 0, 400, 1, 90, 'm', 0),
            N('meanderWavelengthM', 'Meander Wavelength', 80, 1600, 5, 420, 'm', 0, { when: When('meanderAmpM', 0.5) }),
            N('meanderIrregularity', 'Meander Irregularity', 0.0, 1.0, 0.01, 0.35, 'w', 2, { when: When('meanderAmpM', 0.5) }),
            N('pointBarAsym', 'Cut-Bank / Point-Bar Asymmetry', 0.0, 1.0, 0.01, 0.5, 'w', 2, { when: When('meanderAmpM', 0.5) }),
            N('floodplainWidth', 'Floodplain Width (× R)', 0.0, 8.0, 0.1, 3.5, '×', 1),
            N('floodplainDepth', 'Floodplain Lowering (× H)', 0.0, 0.8, 0.01, 0.3, 'w', 2, { when: When('floodplainWidth', 1.05) })
        ],
        fn: FnRiverChannel
    },

    // ---------------------------------------------- Linear Ridges, Fault Scarps & Fold Belts ----------------------------------------------
    {
        id: 'fault_scarp', family: 'ridges', kind: 'linear', label: 'Tectonic Fault Scarp', badge: 'SCARP',
        desc: 'Footwall uplift vs hanging-wall drop along a strike line with degradation, rollover and back-tilt',
        defaults: { radiusM: 320, heightM: 60, lengthM: 1100 },
        params: [
            N('footwallShare', 'Footwall Share of Throw', 0.0, 1.0, 0.01, 0.65, 'w'),
            N('degradation', 'Scarp Degradation', 0.0, 1.0, 0.01, 0.25, 'w'),
            N('rollover', 'Hanging-Wall Rollover', 0.0, 0.5, 0.01, 0.15, 'w'),
            N('backTiltDeg', 'Footwall Back-Tilt', 0, 12, 0.1, 2, '°', 1),
            N('traceSinuosity', 'Fault Trace Sinuosity', 0.0, 1.0, 0.01, 0.3, 'w')
        ],
        fn: FnFaultScarp
    },
    {
        id: 'fold_belt', family: 'ridges', kind: 'linear', label: 'Anticline / Syncline Fold Belt', badge: 'FOLDS',
        desc: 'Folded strata ridges & troughs with wavelength, vergence asymmetry, chevron tightness and plunge',
        defaults: { radiusM: 520, heightM: 80, lengthM: 1200 },
        params: [
            N('wavelengthM', 'Fold Wavelength', 60, 1200, 5, 260, 'm', 0),
            N('asymmetry', 'Vergence Asymmetry', -0.9, 0.9, 0.01, 0.35, 'a'),
            N('tightness', 'Chevron Tightness', 0.0, 1.0, 0.01, 0.4, 'w'),
            N('plunge', 'Fold Plunge (Along Strike)', 0.0, 1.0, 0.01, 0.4, 'w'),
            N('anticlineBias', 'Anticline ↔ Syncline Bias', -1.0, 1.0, 0.01, 0.3, 'a'),
            N('phaseDeg', 'Fold Phase', 0, 360, 1, 0, '°', 0)
        ],
        fn: FnFoldBelt
    },
    {
        id: 'hogback', family: 'ridges', kind: 'linear', label: 'Hogback / Flatiron Range', badge: 'HOGBACK',
        desc: 'Steep dip-slope ridge with notched triangular flatiron facets and crest undulation',
        defaults: { radiusM: 160, heightM: 85, lengthM: 900 },
        params: [
            N('dipDeg', 'Dip-Slope Angle', 12, 65, 0.5, 32, '°', 1),
            N('scarpSteepness', 'Scarp Face Steepness', 0.0, 1.0, 0.01, 0.7, 'w'),
            N('flatironCount', 'Flatiron Facets', 0, 24, 1, 7, 'n', 0),
            N('notchDepth', 'Flatiron Notch Depth', 0.0, 0.8, 0.01, 0.45, 'w', 2, { when: When('flatironCount', 1) }),
            N('crestUndulation', 'Crest Undulation', 0.0, 0.5, 0.01, 0.12, 'w')
        ],
        fn: FnHogback
    },
    {
        id: 'arete_ridge', family: 'ridges', kind: 'linear', label: 'Knife-Edge Arête Ridge', badge: 'ARÊTE',
        desc: 'Concave knife-edge crest with peaks & cols undulation, asymmetric flanks and gendarme pinnacles',
        defaults: { radiusM: 220, heightM: 150, lengthM: 1000 },
        params: [
            N('crestSharpness', 'Crest Sharpness', 0.0, 1.0, 0.01, 0.7, 'w'),
            N('flankAsymmetry', 'Flank Asymmetry', -0.8, 0.8, 0.01, 0.2, 'a'),
            N('undulationAmp', 'Peaks & Cols Undulation', 0.0, 0.8, 0.01, 0.35, 'w'),
            N('undulationWaveM', 'Undulation Wavelength', 60, 900, 5, 260, 'm', 0, { when: When('undulationAmp', 0.005) }),
            N('gendarmes', 'Gendarme Pinnacles', 0.0, 0.4, 0.01, 0.12, 'w')
        ],
        fn: FnAreteRidge
    },

    // ---------------------------------------------- Aeolian, Karst & Impact ----------------------------------------------
    {
        id: 'barchan_dune', family: 'aeolian', kind: 'radial', label: 'Crescent Barchan Dune', badge: 'BARCHAN',
        desc: 'Wind-azimuth crescent: 12° windward stoss, 34° leeward slipface and downwind horns',
        defaults: { radiusM: 120, heightM: 22, aspect: 1.0, combine: 'smooth_union', anchorMode: 'surface', blendK: 4 },
        params: [
            N('windwardDeg', 'Windward Stoss Angle', 5, 20, 0.5, 11, '°', 1),
            N('slipfaceDeg', 'Leeward Slipface Angle', 26, 36, 0.5, 33, '°', 1),
            N('hornLength', 'Horn Length', 0.0, 2.5, 0.01, 1.1, 'w'),
            N('hornCurl', 'Horn Curl', 0.0, 1.0, 0.01, 0.3, 'w', 2, { when: When('hornLength', 0.01) }),
            N('crestRound', 'Crest Brink Rounding', 0.0, 1.0, 0.01, 0.25, 'w')
        ],
        fn: FnBarchanDune,
        reach: (Lyr, R, H, P) => Math.max(R * (1.0 + P.hornLength * (1.0 + P.hornCurl)), H / Math.tan(Clp(P.windwardDeg, 2, 25) * DEG)) + 6.0
    },
    {
        id: 'star_dune', family: 'aeolian', kind: 'radial', label: 'Star Dune', badge: 'STAR',
        desc: 'Multi-directional wind pyramid with 3–7 sinuous radiating arms and spiral twist',
        defaults: { radiusM: 240, heightM: 70, aspect: 1.0, combine: 'smooth_union', anchorMode: 'surface', blendK: 6 },
        params: [
            N('armCount', 'Arm Count', 3, 7, 1, 4, 'n', 0),
            N('armLength', 'Arm Length', 0.4, 1.0, 0.01, 0.95, 'r'),
            N('armWidth', 'Arm Width', 0.08, 0.4, 0.01, 0.2, 'r'),
            N('armSharpness', 'Arm Crest Sharpness', 0.0, 1.0, 0.01, 0.6, 'w'),
            N('spiralTwist', 'Spiral Twist', -2.0, 2.0, 0.02, 0.6, 'rad')
        ],
        fn: FnStarDune
    },
    {
        id: 'transverse_dunes', family: 'aeolian', kind: 'radial', label: 'Transverse Dune Field', badge: 'ERG',
        desc: 'Sinuous asymmetric dune ridges perpendicular to the wind azimuth with crest defects',
        defaults: { radiusM: 520, heightM: 16, aspect: 0.8, combine: 'add' },
        params: [
            N('wavelengthM', 'Dune Wavelength', 30, 400, 1, 120, 'm', 0),
            N('windwardDeg', 'Windward Angle', 5, 20, 0.5, 10, '°', 1),
            N('slipfaceDeg', 'Slipface Angle', 26, 36, 0.5, 32, '°', 1),
            N('sinuosity', 'Crest Sinuosity', 0.0, 1.0, 0.01, 0.45, 'w'),
            N('defects', 'Crest Defects / Bifurcation', 0.0, 1.0, 0.01, 0.35, 'w')
        ],
        fn: FnTransverseDunes
    },
    {
        id: 'impact_crater', family: 'aeolian', kind: 'radial', label: 'Impact / Maar Crater', badge: 'CRATER',
        desc: 'Bowl + raised rim + ejecta blanket with rays; complex craters gain wall terraces and a central peak',
        defaults: { radiusM: 380, heightM: 80, aspect: 1.0 },
        params: [
            N('rimRadius', 'Crater Rim Radius', 0.25, 0.75, 0.01, 0.5, 'r'),
            N('rimHeight', 'Raised Rim Height', 0.0, 0.6, 0.01, 0.25, 'w'),
            N('bowlExp', 'Bowl Flatness Exponent', 1.3, 8.0, 0.05, 2.2, 'p'),
            N('centralPeak', 'Central Peak Uplift', 0.0, 0.9, 0.01, 0.0, 'w'),
            N('terraceCount', 'Wall Slump Terraces', 0, 5, 1, 0, 'n', 0),
            N('ejectaDecay', 'Ejecta Blanket Decay', 1.0, 6.0, 0.05, 2.5, 'p'),
            N('rayCount', 'Ejecta Rays', 0, 24, 1, 9, 'n', 0),
            N('rayStrength', 'Ray Strength', 0.0, 1.0, 0.01, 0.4, 'w', 2, { when: When('rayCount', 1) })
        ],
        fn: FnImpactCrater
    },
    {
        id: 'cenote', family: 'aeolian', kind: 'radial', label: 'Karst Sinkhole / Cenote (True-3D Shaft)', badge: '3D CENOTE',
        desc: 'Collapse doline funnel into a vertical shaft whose overhanging lip opens into a true-3D chamber',
        defaults: { radiusM: 40, heightM: 46, aspect: 1.0, volumetric: true, hostLiftM: 52 },
        volumetric: true,
        params: [
            N('wallSteepness', 'Shaft Wall Steepness', 0.0, 1.0, 0.01, 0.9, 'w'),
            N('dolineFunnel', 'Doline Collapse Funnel (× R)', 0.0, 2.0, 0.01, 0.6, '×'),
            N('funnelDepth', 'Funnel Depth (× H)', 0.0, 0.35, 0.005, 0.1, 'w', 3, { when: When('dolineFunnel', 0.01) }),
            N('rubbleCone', 'Floor Rubble Cone', 0.0, 0.5, 0.01, 0.15, 'w'),
            S('waterFill', 'Cenote Water', WATER_OPTS, 1, WATER),
            N('overhangLip', 'Overhang Chamber Widening', 0.0, 1.4, 0.01, 0.7, 'w', 2, VOL),
            N('lipThicknessM', 'Overhang Lip Thickness', 2, 30, 0.5, 7, 'm', 1, VOL)
        ],
        fn: FnCenote,
        volFn: VolCenote,
        reach: (Lyr, R, H, P) => R * (1.0 + P.dolineFunnel) * 1.04 + 4.0
    },
    {
        id: 'karst_towers', family: 'aeolian', kind: 'radial', label: 'Karst Tower Field (Fenglin)', badge: 'KARST',
        desc: 'Guilin-style field of steep rounded limestone towers with coverage & height variance',
        defaults: { radiusM: 420, heightM: 110, aspect: 1.0, combine: 'max', anchorMode: 'surface' },
        params: [
            N('density', 'Towers per Radius', 1.5, 10, 0.1, 4.5, 'n', 1),
            N('towerRadius', 'Tower Radius (× Cell)', 0.15, 0.5, 0.01, 0.36, 'r'),
            N('coverage', 'Tower Coverage', 0.1, 1.0, 0.01, 0.75, 'w'),
            N('heightVariance', 'Height Variance', 0.0, 0.9, 0.01, 0.45, 'w'),
            N('steepness', 'Tower Wall Steepness', 0.0, 1.0, 0.01, 0.8, 'w')
        ],
        fn: FnKarstTowers
    },

    // ---------------------------------------------- Coastal & Island Forms ----------------------------------------------
    {
        id: 'atoll', family: 'coastal', kind: 'radial', label: 'Atoll Ring + Lagoon', badge: 'ATOLL',
        desc: 'Coral reef ring with motu islets and passes enclosing a lagoon, steep outer drop-off',
        defaults: { radiusM: 440, heightM: 3.5, aspect: 1.0, combine: 'lerp', anchorMode: 'sea' },
        params: [
            N('ringRadius', 'Reef Ring Radius', 0.35, 0.9, 0.01, 0.68, 'r'),
            N('ringWidth', 'Reef Flat Width', 0.04, 0.3, 0.005, 0.12, 'r', 3),
            N('lagoonDepthM', 'Lagoon Floor Depth', 0, 40, 0.5, 5, 'm', 1),
            N('outerDepthM', 'Outer Drop-Off Depth', 0, 60, 0.5, 6, 'm', 1),
            N('islandCount', 'Motu Islets', 0, 14, 1, 5, 'n', 0),
            N('islandHeight', 'Motu Height (× H)', 0.0, 6.0, 0.05, 2.5, '×', 2, { when: When('islandCount', 1) }),
            N('passCount', 'Reef Passes', 0, 4, 1, 2, 'n', 0)
        ],
        fn: FnAtoll
    },
    {
        id: 'sea_cliff_headland', family: 'coastal', kind: 'radial', label: 'Sea-Cliff Headland + Wave Notch', badge: '3D HEADLAND',
        desc: 'Promontory plateau with sheer sea cliffs, wave-cut platform, sea stacks and a true-3D wave-notch undercut',
        defaults: { radiusM: 360, heightM: 55, aspect: 0.62, combine: 'lerp', anchorMode: 'sea', volumetric: true },
        volumetric: true,
        params: [
            N('capRadius', 'Plateau Radius', 0.4, 0.85, 0.01, 0.62, 'r'),
            N('cliffSteepness', 'Sea-Cliff Steepness', 0.0, 1.0, 0.01, 0.92, 'w'),
            N('platformWidth', 'Wave-Cut Platform Width', 0.0, 0.3, 0.005, 0.12, 'r', 3),
            N('seabedDepthM', 'Seabed Depth', 0, 30, 0.5, 6, 'm', 1),
            N('plateauDome', 'Plateau Doming', 0.0, 0.4, 0.01, 0.12, 'w'),
            N('stackCount', 'Sea Stacks', 0, 6, 1, 3, 'n', 0),
            N('edgeErosion', 'Cliff-Line Erosion (Coves)', 0.0, 1.0, 0.01, 0.5, 'w'),
            N('notchDepthM', 'Wave-Notch Undercut Depth', 1, 25, 0.5, 9, 'm', 1, VOL),
            N('notchHeightM', 'Wave-Notch Height', 1, 18, 0.5, 6, 'm', 1, VOL)
        ],
        fn: FnSeaCliffHeadland,
        volFn: VolSeaCliffHeadland
    },
    {
        id: 'barrier_spit', family: 'coastal', kind: 'linear', label: 'Barrier Spit / Tombolo', badge: 'SPIT',
        desc: 'Low dune barrier with recurved hook, back-barrier lagoon and seaward shoreface',
        defaults: { radiusM: 60, heightM: 7, lengthM: 900, combine: 'lerp', anchorMode: 'sea' },
        params: [
            N('hookCurl', 'Recurved Hook Curl', 0.0, 1.0, 0.01, 0.5, 'w'),
            N('lagoonWidth', 'Back-Barrier Lagoon Width (× R)', 0.0, 6.0, 0.05, 2.5, '×', 2),
            N('lagoonDepthM', 'Lagoon Depth', 0, 20, 0.25, 3, 'm', 2, { when: When('lagoonWidth', 0.01) }),
            N('shorefaceDepthM', 'Shoreface Depth', 0, 20, 0.25, 4, 'm', 2),
            N('duneHummocks', 'Dune Hummocks', 0.0, 1.0, 0.01, 0.35, 'w')
        ],
        fn: FnBarrierSpit,
        reach: (Lyr, R, H, P) => R * (2.0 + P.lagoonWidth) + P.hookCurl * R * 4.0 + 8.0
    }
];

const ARCHETYPE_MAP = new Map(LANDFORM_ARCHETYPES.map(A => [A.id, A]));

export function GetLandformArchetype(Id)
{
    return ARCHETYPE_MAP.get(Id) || ARCHETYPE_MAP.get('mountain_massif');
}

export function GetLandformFamily(Id)
{
    return LANDFORM_FAMILIES.find(F => F.id === Id) || LANDFORM_FAMILIES[0];
}

/** Default archetype parameter record from the schema. */
export function CreateDefaultLandformParams(ArchetypeId)
{
    const Arch = GetLandformArchetype(ArchetypeId);
    const Out = {};
    for (const Spec of Arch.params) Out[Spec.key] = Spec.def;
    return Out;
}

/** True when a schema parameter currently has an effect (drives contextual Inspector visibility & the zero-dead-control suite). */
export function IsLandformParamVisible(Layer, Spec)
{
    if (Spec.vol && !Layer.volumetric) return false;
    if (typeof Spec.when === 'function') return !!Spec.when(Layer.params || {}, Layer);
    return true;
}

/** Which generic transform/placement controls apply to the layer (contextual, zero dead controls). */
export function GetLandformControlVisibility(Layer)
{
    const Arch = GetLandformArchetype(Layer.archetype);
    const Pl = Layer.placement || 'single';
    const Linear = Arch.kind === 'linear';
    const PathSwept = Linear && Pl === 'chain';
    const Combine = Layer.combine || 'add';
    return {
        linear: Linear,
        aspect: !Linear,
        length: Linear && !PathSwept,
        endTaper: Linear,
        center: Pl === 'single' || Pl === 'scatter',
        yaw: !PathSwept,
        chainSpacing: Pl === 'chain' && !Linear,
        blendK: Combine === 'smooth_union' || Combine === 'smooth_sub' || (Pl !== 'single' && !PathSwept),
        anchor: Combine !== 'add' && Combine !== 'sub',
        anchorY: Combine !== 'add' && Combine !== 'sub' && Layer.anchorMode === 'absolute',
        detailScale: (Number(Layer.detailAmp) || 0) > 1e-4,
        volumetric: !!Arch.volumetric
    };
}

/*==========================================================================================================================================
                                                  LANDFORM LAYER STATE FACTORY & HELPERS
==========================================================================================================================================*/
export function CreateLandformLayerFields(Overrides = {})
{
    const ArchId = ARCHETYPE_MAP.has(Overrides.archetype) ? Overrides.archetype : 'mountain_massif';
    const Arch = GetLandformArchetype(ArchId);
    const D = Arch.defaults || {};
    const Cx = Num(Overrides.centerX, 0.0), Cz = Num(Overrides.centerZ, 0.0);
    const RadiusM = Num(Overrides.radiusM, D.radiusM ?? 300);
    const Span = Math.max(RadiusM * 2.2, 400.0);
    return {
        archetype: ArchId,
        placement: Overrides.placement || 'single',
        centerX: Cx,
        centerZ: Cz,
        yawDeg: Num(Overrides.yawDeg, 0.0),
        radiusM: RadiusM,
        heightM: Num(Overrides.heightM, D.heightM ?? 150),
        aspect: Num(Overrides.aspect, D.aspect ?? 1.0),
        lengthM: Num(Overrides.lengthM, D.lengthM ?? 900),
        endTaper: Num(Overrides.endTaper, 0.25),
        hostLiftM: Num(Overrides.hostLiftM, D.hostLiftM ?? 0.0),
        anchorMode: Overrides.anchorMode || D.anchorMode || 'base',
        anchorY: Num(Overrides.anchorY, 60.0),
        blendK: Num(Overrides.blendK, D.blendK ?? 18.0),
        detailAmp: Num(Overrides.detailAmp, 0.06),
        detailScaleM: Num(Overrides.detailScaleM, 140.0),
        edgeWarp: Num(Overrides.edgeWarp, 0.12),
        volumetric: Overrides.volumetric ?? (!!Arch.volumetric && D.volumetric !== false),
        chainSpacing: Num(Overrides.chainSpacing, 1.5),
        params: { ...CreateDefaultLandformParams(ArchId), ...(Overrides.params || {}) },
        pathPoints: (Overrides.pathPoints || [
            [Cx - Span * 0.5, Cz - Span * 0.18, 1, 1],
            [Cx, Cz + Span * 0.12, 1, 1],
            [Cx + Span * 0.5, Cz - Span * 0.1, 1, 1]
        ]).map(P => [Number(P[0]), Number(P[1]), Num(P[2], 1), Num(P[3], 1)]),
        range: {
            ax: Num(Overrides.range?.ax, Cx - Span * 0.9),
            az: Num(Overrides.range?.az, Cz),
            bx: Num(Overrides.range?.bx, Cx + Span * 0.9),
            bz: Num(Overrides.range?.bz, Cz),
            count: Math.round(Num(Overrides.range?.count, 5)),
            spacingJitter: Num(Overrides.range?.spacingJitter, 0.25),
            heightJitter: Num(Overrides.range?.heightJitter, 0.3),
            radiusJitter: Num(Overrides.range?.radiusJitter, 0.2),
            lateralJitter: Num(Overrides.range?.lateralJitter, 0.15),
            endTaper: Num(Overrides.range?.endTaper, 0.45)
        },
        scatter: {
            count: Math.round(Num(Overrides.scatter?.count, 9)),
            fieldRadiusM: Num(Overrides.scatter?.fieldRadiusM, Math.max(420.0, RadiusM * 3.2)),
            minSpacingM: Num(Overrides.scatter?.minSpacingM, RadiusM * 1.1),
            heightJitter: Num(Overrides.scatter?.heightJitter, 0.35),
            radiusJitter: Num(Overrides.scatter?.radiusJitter, 0.3),
            yawJitter: Num(Overrides.scatter?.yawJitter, 1.0)
        }
    };
}

/** Archetype defaults that override the generic layer base (combine/falloff) when not explicitly supplied. */
export function GetLandformLayerBaseDefaults(ArchetypeId)
{
    const Arch = GetLandformArchetype(ArchetypeId);
    return {
        combine: Arch.defaults?.combine || 'add',
        name: Arch.label
    };
}

/** Swap the archetype of an existing landform layer, resetting its shape schema (& size/combine defaults when requested). */
export function SetLandformArchetype(Layer, ArchetypeId, ResetSize = true)
{
    const Arch = GetLandformArchetype(ArchetypeId);
    Layer.archetype = Arch.id;
    Layer.params = CreateDefaultLandformParams(Arch.id);
    const D = Arch.defaults || {};
    if (ResetSize)
    {
        Layer.radiusM = D.radiusM ?? Layer.radiusM;
        Layer.heightM = D.heightM ?? Layer.heightM;
        Layer.aspect = D.aspect ?? 1.0;
        if (D.lengthM) Layer.lengthM = D.lengthM;
        Layer.combine = D.combine || 'add';
        Layer.anchorMode = D.anchorMode || 'base';
        if (D.blendK) Layer.blendK = D.blendK;
        Layer.hostLiftM = D.hostLiftM ?? 0.0;
    }
    Layer.volumetric = !!Arch.volumetric && D.volumetric !== false;
    Layer.name = Arch.label;
    return Layer;
}

/** Structural hash input so ComputeRegionBaseSignature flags stale erosion when any landform control changes. */
export function LandformSignatureString(Layer)
{
    return JSON.stringify([
        Layer.archetype, Layer.placement, Layer.centerX, Layer.centerZ, Layer.yawDeg, Layer.radiusM, Layer.heightM, Layer.aspect,
        Layer.lengthM, Layer.endTaper, Layer.hostLiftM, Layer.anchorMode, Layer.anchorY, Layer.blendK, Layer.detailAmp, Layer.detailScaleM,
        Layer.edgeWarp, Layer.volumetric, Layer.chainSpacing, Layer.params, Layer.pathPoints, Layer.range, Layer.scatter
    ]);
}

/*==========================================================================================================================================
                                   VIEWPORT GIZMO HANDLES (CENTRE · CHAIN KNOTS · RANGE A/B · HEIGHT ↕)
   Every landform layer exposes draggable XZ handles plus a vertical "lift" value per handle so the viewport's XYZ gizmo can edit it:
     single / scatter → 1 centre handle  (Y ↕ = Peak Height H)
     chain            → N path knots     (Y ↕ = per-knot depth scale × H)
     range            → A & B endpoints  (Y ↕ = Peak Height H)
==========================================================================================================================================*/
export function GetLandformGizmoHandles(Layer)
{
    const Pl = Layer.placement || 'single';
    if (Pl === 'chain')
    {
        return (Layer.pathPoints || []).map((P, I) => ({ x: Number(P[0]), z: Number(P[1]), kind: 'knot', label: String(I + 1) }));
    }
    if (Pl === 'range')
    {
        const Rg = Layer.range || {};
        return [
            { x: Num(Rg.ax, 0), z: Num(Rg.az, 0), kind: 'rangeA', label: 'A' },
            { x: Num(Rg.bx, 0), z: Num(Rg.bz, 0), kind: 'rangeB', label: 'B' }
        ];
    }
    return [{ x: Num(Layer.centerX, 0), z: Num(Layer.centerZ, 0), kind: 'center', label: Pl === 'scatter' ? 'S' : 'C' }];
}

/** Vertical gizmo value (metres) for a handle: Peak Height for centre / range handles, depth-scale × H for chain knots. */
export function GetLandformHandleLift(Layer, Index)
{
    const H = Num(Layer.heightM, 150);
    if ((Layer.placement || 'single') === 'chain')
    {
        const P = (Layer.pathPoints || [])[Index];
        return P ? Num(P[3], 1) * H : H;
    }
    return H;
}

/** Writes a dragged handle back into the layer (X/Z metres, optional Lift metres from GetLandformHandleLift semantics). */
export function SetLandformGizmoHandle(Layer, Index, X, Z, Lift = null)
{
    const Pl = Layer.placement || 'single';
    const H = Math.max(1e-3, Math.abs(Num(Layer.heightM, 150)));
    if (Pl === 'chain')
    {
        const P = (Layer.pathPoints || [])[Index];
        if (!P) return false;
        if (Number.isFinite(X)) P[0] = Math.round(X);
        if (Number.isFinite(Z)) P[1] = Math.round(Z);
        if (Number.isFinite(Lift)) P[3] = Math.round(Clp(Lift / H, 0.0, 3.0) * 100) / 100;
        return true;
    }
    if (Pl === 'range')
    {
        Layer.range = Layer.range || {};
        const Key = Index === 0 ? 'a' : 'b';
        if (Number.isFinite(X)) Layer.range[Key + 'x'] = Math.round(X);
        if (Number.isFinite(Z)) Layer.range[Key + 'z'] = Math.round(Z);
    }
    else
    {
        if (Number.isFinite(X)) Layer.centerX = Math.round(X);
        if (Number.isFinite(Z)) Layer.centerZ = Math.round(Z);
    }
    if (Number.isFinite(Lift)) Layer.heightM = Math.round(Clp(Lift, 0.5, 1600.0) * 10) / 10;
    return true;
}

/*==========================================================================================================================================
                                         PATH SAMPLING (CATMULL-ROM WITH PER-KNOT WIDTH & DEPTH SCALES)
==========================================================================================================================================*/
function CatmullScalar(V0, V1, V2, V3, T)
{
    const T2 = T * T, T3 = T2 * T;
    return 0.5 * ((2 * V1) + (-V0 + V2) * T + (2 * V0 - 5 * V1 + 4 * V2 - V3) * T2 + (-V0 + 3 * V1 - 3 * V2 + V3) * T3);
}

export function SampleLandformPath(Knots, Subdivs = 10)
{
    const Pts = [];
    const K = (Knots || []).filter(P => Number.isFinite(P[0]) && Number.isFinite(P[1]));
    if (K.length < 2) return null;
    for (let I = 0; I < K.length - 1; ++I)
    {
        const P0 = K[Math.max(0, I - 1)], P1 = K[I], P2 = K[I + 1], P3 = K[Math.min(K.length - 1, I + 2)];
        const Steps = I === K.length - 2 ? Subdivs : Subdivs - 1;
        for (let S2 = 0; S2 <= Steps; ++S2)
        {
            const T = S2 / Subdivs;
            Pts.push([
                CatmullScalar(P0[0], P1[0], P2[0], P3[0], T),
                CatmullScalar(P0[1], P1[1], P2[1], P3[1], T),
                Lerp(Num(P1[2], 1), Num(P2[2], 1), T),
                Lerp(Num(P1[3], 1), Num(P2[3], 1), T)
            ]);
        }
    }
    const Cum = new Float64Array(Pts.length);
    for (let I = 1; I < Pts.length; ++I) Cum[I] = Cum[I - 1] + Math.hypot(Pts[I][0] - Pts[I - 1][0], Pts[I][1] - Pts[I - 1][1]);
    return { pts: Pts, cum: Cum, total: Math.max(1e-3, Cum[Pts.length - 1]) };
}

function PointAtArc(Path, Arc)
{
    const Pts = Path.pts, Cum = Path.cum;
    let I = 1;
    while (I < Pts.length - 1 && Cum[I] < Arc) ++I;
    const Seg = Math.max(1e-6, Cum[I] - Cum[I - 1]);
    const T = Clp((Arc - Cum[I - 1]) / Seg, 0, 1);
    const A = Pts[I - 1], B = Pts[I];
    return { x: Lerp(A[0], B[0], T), z: Lerp(A[1], B[1], T), w: Lerp(A[2], B[2], T), d: Lerp(A[3], B[3], T), yaw: Math.atan2(B[1] - A[1], B[0] - A[0]) };
}

/** Nearest-point query on a sampled path: signed across distance, along arc, overshoot past ends and interpolated knot scales. */
function QueryPath(Path, Wx, Wz, Q)
{
    const Pts = Path.pts;
    let BestSq = 1e30, BestI = 0, BestT = 0;
    for (let I = 0; I < Pts.length - 1; ++I)
    {
        const Ax = Pts[I][0], Az = Pts[I][1];
        const Ex = Pts[I + 1][0] - Ax, Ez = Pts[I + 1][1] - Az;
        const L2 = Math.max(1e-6, Ex * Ex + Ez * Ez);
        const T = Clp(((Wx - Ax) * Ex + (Wz - Az) * Ez) / L2, 0, 1);
        const Dx = Wx - (Ax + Ex * T), Dz = Wz - (Az + Ez * T);
        const D2 = Dx * Dx + Dz * Dz;
        if (D2 < BestSq) { BestSq = D2; BestI = I; BestT = T; }
    }
    const A = Pts[BestI], B = Pts[BestI + 1];
    const Ex = B[0] - A[0], Ez = B[1] - A[1];
    const Len = Math.max(1e-6, Math.hypot(Ex, Ez));
    const Tx = Ex / Len, Tz = Ez / Len;
    const Rx = Wx - A[0], Rz = Wz - A[1];
    let Along = Path.cum[BestI] + BestT * Len;
    let Across = Tx * Rz - Tz * Rx;
    let Over = 0.0;
    if (BestI === 0 && BestT <= 0.0)
    {
        const Proj = Rx * Tx + Rz * Tz;
        if (Proj < 0.0) { Over = -Proj; Along = Proj; }
    }
    else if (BestI === Pts.length - 2 && BestT >= 1.0)
    {
        const Proj = (Wx - B[0]) * Tx + (Wz - B[1]) * Tz;
        if (Proj > 0.0) { Over = Proj; Along = Path.total + Proj; }
        Across = Tx * (Wz - B[1]) - Tz * (Wx - B[0]);
    }
    Q.s = Across;
    Q.along = Along;
    Q.over = Over;
    Q.w = Lerp(A[2], B[2], BestT);
    Q.d = Lerp(A[3], B[3], BestT);
}

/*==========================================================================================================================================
                                       PLACEMENT GENERATORS → INSTANCE LIST (SINGLE · CHAIN · RANGE · SCATTER)
==========================================================================================================================================*/
/** Un-warped footprint reach (metres) of an archetype instance. */
// Host plateau lift footprint (multiples of the un-warped landform reach): full lift inside INNER, smooth shoulder to OUTER
const HOST_LIFT_INNER = 1.05;
const HOST_LIFT_OUTER = 1.65;

function ArchetypeCoreReach(Arch, Layer, R, H, Aspect)
{
    const P = Layer.params || {};
    const Base = Arch.reach ? Arch.reach(Layer, R, Math.abs(H), P) : R * Math.max(1.0, Aspect);
    const Extra = Arch.id === 'river_channel'
        ? Num(P.meanderAmpM, 0) + R * Math.max(1.0, Num(P.floodplainWidth, 1))
        : (Arch.id === 'slot_canyon' ? R * (1.0 + 2.0 * Num(P.rimFlare, 0)) + Num(P.sinuosity, 0) * R * 3.0 : 0.0);
    return Math.max(Base, Extra);
}

function ArchetypeReach(Arch, Layer, R, H, Aspect)
{
    const LiftPad = Num(Layer.hostLiftM, 0) > 1e-3 ? HOST_LIFT_OUTER : 1.0;
    return ArchetypeCoreReach(Arch, Layer, R, H, Aspect) * LiftPad * (1.0 + Math.max(0.0, Num(Layer.edgeWarp, 0))) + 4.0;
}

/**
 * Expands the layer placement generator into concrete instances.
 * `Ctx = { sampleHeight(x, z), baseTop, seaLevel }` (sampleHeight reads the pre-layer surface for 'surface' anchoring).
 */
export function BuildLandformInstances(Layer, Ctx = {})
{
    const Arch = GetLandformArchetype(Layer.archetype);
    const Linear = Arch.kind === 'linear';
    const Pl = Layer.placement || 'single';
    const R0 = Math.max(2.0, Num(Layer.radiusM, 300));
    const H0 = Num(Layer.heightM, 150);
    const Aspect = Clp(Num(Layer.aspect, 1), 0.1, 6);
    const Len0 = Math.max(10.0, Num(Layer.lengthM, 900));
    const Yaw0 = Num(Layer.yawDeg, 0) * DEG;
    const Seed = (Layer.seed | 0) || 4029;
    const Rng = LfRng(Seed * 7 + 11);
    const Out = [];

    const RefFor = (X, Z) =>
    {
        switch (Layer.anchorMode)
        {
            case 'surface': return Ctx.sampleHeight ? Ctx.sampleHeight(X, Z) : (Ctx.baseTop ?? 0);
            case 'sea': return Ctx.seaLevel ?? 0;
            case 'absolute': return Num(Layer.anchorY, 0);
            default: return Ctx.baseTop ?? 0;
        }
    };

    const Push = (Cx, Cz, Yaw, R, H, Len, ISeed) =>
    {
        const Reach = ArchetypeReach(Arch, Layer, R, H, Aspect);
        const Ext = Linear ? Math.hypot(Len * 0.5 + Reach, Reach) : Reach;
        Out.push({
            kind: Linear ? 'segment' : 'radial',
            cx: Cx, cz: Cz, yaw: Yaw, cos: Math.cos(Yaw), sin: Math.sin(Yaw),
            R, H, len: Len, aspect: Aspect, seed: ISeed, reach: Reach,
            core: Math.max(1.0, ArchetypeCoreReach(Arch, Layer, R, H, Linear ? 1.0 : Aspect)),
            refY: RefFor(Cx, Cz),
            surfY: Ctx.sampleHeight ? Ctx.sampleHeight(Cx, Cz) : (Ctx.baseTop ?? 0),
            bounds: [Cx - Ext, Cz - Ext, Cx + Ext, Cz + Ext]
        });
    };

    if (Pl === 'chain')
    {
        const Path = SampleLandformPath(Layer.pathPoints, 10);
        if (!Path) return Out;
        if (Linear)
        {
            let MaxW = 1.0, MinX = 1e30, MinZ = 1e30, MaxX = -1e30, MaxZ = -1e30;
            for (const P of Path.pts)
            {
                MaxW = Math.max(MaxW, P[2]);
                MinX = Math.min(MinX, P[0]); MaxX = Math.max(MaxX, P[0]);
                MinZ = Math.min(MinZ, P[1]); MaxZ = Math.max(MaxZ, P[1]);
            }
            const Reach = ArchetypeReach(Arch, Layer, R0 * MaxW, H0, 1.0) + R0 * 0.6;
            const Mid = PointAtArc(Path, Path.total * 0.5);
            Out.push({
                kind: 'path', path: Path, cx: Mid.x, cz: Mid.z, yaw: Mid.yaw, cos: Math.cos(Mid.yaw), sin: Math.sin(Mid.yaw),
                R: R0, H: H0, len: Path.total, aspect: 1.0, seed: Seed, reach: Reach,
                core: Math.max(1.0, ArchetypeCoreReach(Arch, Layer, R0, H0, 1.0)),
                refY: RefFor(Mid.x, Mid.z),
                surfY: Ctx.sampleHeight ? Ctx.sampleHeight(Mid.x, Mid.z) : (Ctx.baseTop ?? 0),
                bounds: [MinX - Reach, MinZ - Reach, MaxX + Reach, MaxZ + Reach]
            });
            return Out;
        }
        // One instance anchored ON every knot (so every knot's width/depth scale is live) + evenly spaced fill per segment
        const Spacing = Math.max(R0 * 0.25, R0 * Num(Layer.chainSpacing, 1.5));
        const KnotCount = Math.round((Path.pts.length - 1) / 10) + 1;
        const Arcs = [];
        for (let K = 0; K < KnotCount - 1; ++K)
        {
            const A0 = Path.cum[K * 10], A1 = Path.cum[Math.min(Path.pts.length - 1, (K + 1) * 10)];
            const Fill = Math.max(1, Math.round((A1 - A0) / Spacing));
            for (let J = 0; J < Fill; ++J) Arcs.push(A0 + ((A1 - A0) * J) / Fill);
        }
        Arcs.push(Path.total);
        const Count = Math.min(Arcs.length, 96);
        for (let I = 0; I < Count; ++I)
        {
            const P = PointAtArc(Path, Arcs[I]);
            Push(P.x, P.z, Yaw0 + P.yaw, R0 * P.w, H0 * P.d, Len0, Seed + I * 101);
        }
        return Out;
    }

    if (Pl === 'range')
    {
        const Rg = Layer.range || {};
        const Ax = Num(Rg.ax, -400), Az = Num(Rg.az, 0), Bx = Num(Rg.bx, 400), Bz = Num(Rg.bz, 0);
        const Count = Clp(Math.round(Num(Rg.count, 5)), 1, 48);
        const Dx = Bx - Ax, Dz = Bz - Az;
        const L = Math.max(1e-3, Math.hypot(Dx, Dz));
        const Px = -Dz / L, Pz = Dx / L;
        const Step = Count > 1 ? 1.0 / (Count - 1) : 0.0;
        for (let I = 0; I < Count; ++I)
        {
            let T = Count === 1 ? 0.5 : I * Step;
            T = Clp(T + (Rng() - 0.5) * Step * Num(Rg.spacingJitter, 0), 0, 1);
            const Lat = (Rng() - 0.5) * 2.0 * Num(Rg.lateralJitter, 0) * R0;
            const Taper = 1.0 - Num(Rg.endTaper, 0) * Math.pow(Math.abs(T - 0.5) * 2.0, 2.0);
            const Hs = Taper * (1.0 + (Rng() - 0.5) * 2.0 * Num(Rg.heightJitter, 0));
            const Rs = (0.6 + 0.4 * Taper) * (1.0 + (Rng() - 0.5) * 2.0 * Num(Rg.radiusJitter, 0));
            Push(Ax + Dx * T + Px * Lat, Az + Dz * T + Pz * Lat, Yaw0, R0 * Math.max(0.15, Rs), H0 * Math.max(0.05, Hs), Len0, Seed + I * 131);
        }
        return Out;
    }

    if (Pl === 'scatter')
    {
        const Sc = Layer.scatter || {};
        const Count = Clp(Math.round(Num(Sc.count, 9)), 1, 96);
        const Field = Math.max(R0, Num(Sc.fieldRadiusM, 600));
        const MinSp = Math.max(0.0, Num(Sc.minSpacingM, R0));
        const Cx0 = Num(Layer.centerX, 0), Cz0 = Num(Layer.centerZ, 0);
        const Placed = [];
        for (let Attempt = 0; Attempt < Count * 40 && Placed.length < Count; ++Attempt)
        {
            const Ang = Rng() * TAU;
            const Rad = Math.sqrt(Rng()) * Field;
            const X = Cx0 + Math.cos(Ang) * Rad, Z = Cz0 + Math.sin(Ang) * Rad;
            let Ok = true;
            for (const P of Placed) if (Math.hypot(P[0] - X, P[1] - Z) < MinSp) { Ok = false; break; }
            if (!Ok) continue;
            Placed.push([X, Z]);
        }
        for (let I = 0; I < Placed.length; ++I)
        {
            const Hs = 1.0 + (Rng() - 0.5) * 2.0 * Num(Sc.heightJitter, 0);
            const Rs = 1.0 + (Rng() - 0.5) * 2.0 * Num(Sc.radiusJitter, 0);
            const Yaw = Yaw0 + (Rng() - 0.5) * TAU * Num(Sc.yawJitter, 0);
            Push(Placed[I][0], Placed[I][1], Yaw, R0 * Math.max(0.15, Rs), H0 * Math.max(0.05, Hs), Len0 * Math.max(0.3, Rs), Seed + I * 151);
        }
        return Out;
    }

    Push(Num(Layer.centerX, 0), Num(Layer.centerZ, 0), Yaw0, R0, H0, Len0, Seed);
    return Out;
}

/*==========================================================================================================================================
                                                PER-SAMPLE INSTANCE EVALUATION  h(x, z), w, water
==========================================================================================================================================*/
const _Q = { s: 0, along: 0, over: 0, w: 1, d: 1 };

/** Fills `L` local coordinates for an instance. Returns false when the sample lies outside the instance reach. */
function FillLocalCoords(Arch, Layer, Inst, Wx, Wz, L)
{
    const Dx = Wx - Inst.cx, Dz = Wz - Inst.cz;
    const Warp = Num(Layer.edgeWarp, 0);
    let WarpX = 0.0, WarpZ = 0.0;
    if (Warp > 1e-4)
    {
        // Domain warp is sampled in the instance's own rotated frame (radial / segment) so the organic edge
        // travels and rotates WITH the landform when it is moved or yawed; chain paths warp in world space.
        const F = 1.0 / Math.max(10.0, Inst.R * 0.8);
        if (Inst.kind === 'path')
        {
            WarpX = LfFbm(Wx * F + 3.3, Wz * F - 7.1, 3, Inst.seed + 211) * Warp * Inst.R;
            WarpZ = LfFbm(Wx * F - 5.9, Wz * F + 2.4, 3, Inst.seed + 223) * Warp * Inst.R;
        }
        else
        {
            const U0 = Dx * Inst.cos + Dz * Inst.sin, V0 = -Dx * Inst.sin + Dz * Inst.cos;
            const Wu = LfFbm(U0 * F + 3.3, V0 * F - 7.1, 3, Inst.seed + 211) * Warp * Inst.R;
            const Wv = LfFbm(U0 * F - 5.9, V0 * F + 2.4, 3, Inst.seed + 223) * Warp * Inst.R;
            // Rotate the local warp vector back to world so the shared transform below stays unchanged
            WarpX = Wu * Inst.cos - Wv * Inst.sin;
            WarpZ = Wu * Inst.sin + Wv * Inst.cos;
        }
    }
    L.seed = Inst.seed;
    L.wx = Wx;
    L.wz = Wz;
    L.H = Inst.H;
    L.R = Inst.R;

    if (Inst.kind === 'radial')
    {
        const Lx = (Dx + WarpX) * Inst.cos + (Dz + WarpZ) * Inst.sin;
        const Ly = -(Dx + WarpX) * Inst.sin + (Dz + WarpZ) * Inst.cos;
        L.x = Lx;
        L.y = Ly;
        L.u = Lx / Inst.R;
        L.v = Ly / (Inst.R * Inst.aspect);
        L.r = Math.hypot(L.u, L.v);
        L.th = Math.atan2(L.v, L.u);
        L.env = 1.0;
        return true;
    }

    const Taper = Clp(Num(Layer.endTaper, 0.25), 0, 1);
    if (Inst.kind === 'segment')
    {
        const T = (Dx + WarpX) * Inst.cos + (Dz + WarpZ) * Inst.sin;
        const Sd = -(Dx + WarpX) * Inst.sin + (Dz + WarpZ) * Inst.cos;
        const Half = Inst.len * 0.5;
        const Cap = Math.max(Inst.R * 0.5, 4.0);
        if (Math.abs(T) > Half + Cap) return false;
        L.t = T;
        L.s = Sd;
        L.len = Inst.len;
        L.tn = Clp((T + Half) / Inst.len, 0, 1);
        const TaperLen = Taper * Half;
        L.env = 1.0 - SStep(Half - TaperLen, Half + Cap, Math.abs(T));
        L.u = Sd / Inst.R;
        L.x = T;
        L.y = Sd;
        return L.env > 0.0;
    }

    // 'path' — sweep along the 3D spline chain with per-knot width (w) & depth (d) multipliers
    const Px = Wx + WarpX, Pz = Wz + WarpZ;
    QueryPath(Inst.path, Px, Pz, _Q);
    const Cap = Math.max(Inst.R * 0.5, 4.0);
    if (_Q.over > Cap) return false;
    L.R = Inst.R * Math.max(0.05, _Q.w);
    L.H = Inst.H * Math.max(0.0, _Q.d);
    L.s = _Q.s;
    L.t = _Q.along - Inst.path.total * 0.5;
    L.len = Inst.path.total;
    L.tn = Clp(_Q.along / Inst.path.total, 0, 1);
    // Signed distance to the nearest path end (negative past the end caps) → smooth end taper / rounded cap
    const DistToEnd = Math.min(_Q.along, Inst.path.total - _Q.along);
    const TaperLen = Math.max(1e-3, Taper * Inst.path.total * 0.5);
    L.env = SStep(-Cap, TaperLen, DistToEnd);
    L.u = L.s / L.R;
    L.x = L.t;
    L.y = L.s;
    return L.env > 0.0;
}

/** Evaluates one instance at a world sample; returns false when outside reach. Out = { h, w, water }. */
export function EvaluateLandformInstanceAt(Layer, Inst, Wx, Wz, Out, L = {})
{
    const Arch = GetLandformArchetype(Layer.archetype);
    Out.h = 0.0;
    Out.w = 0.0;
    Out.water = 0.0;
    if (!FillLocalCoords(Arch, Layer, Inst, Wx, Wz, L)) return false;
    Arch.fn(L, Layer.params, Out);
    // Host Plateau Lift: soft-edged uplift under the whole footprint so carve-type landforms (valleys, cenotes, craters)
    // have relief to cut into even on a flat thin-slab base (the slab floor otherwise clamps carving depth).
    const Lift = Num(Layer.hostLiftM, 0);
    if (Lift > 1e-3)
    {
        const Scale = Inst.kind === 'path' ? L.R / Math.max(1.0, Inst.R) : 1.0;
        const Afoot = Inst.kind === 'radial'
            ? Math.hypot(L.x, L.y / Inst.aspect) / Inst.core
            : Math.abs(L.s) / (Inst.core * Scale);
        const LiftW = (1.0 - SStep(HOST_LIFT_INNER, HOST_LIFT_OUTER, Afoot)) * L.env;
        Out.h += Lift * LiftW;
        Out.w = Math.max(Out.w, (1.0 - SStep(HOST_LIFT_OUTER * 0.96, HOST_LIFT_OUTER, Afoot)) * L.env);
    }
    const DetailAmp = Num(Layer.detailAmp, 0);
    if (DetailAmp > 1e-4 && Out.w > 0.0 && Out.h !== 0.0)
    {
        // Surface detail lives in the landform's local frame (moves / rotates with the gizmo)
        const F = 1.0 / Math.max(5.0, Num(Layer.detailScaleM, 140));
        const Nz = LfFbm(L.x * F + 11.7, L.y * F - 4.3, 4, Inst.seed + 307);
        Out.h += DetailAmp * Math.abs(L.H) * Nz * Out.w * SStep(0.0, 0.15, Math.abs(Out.h) / Math.max(1.0, Math.abs(L.H)));
    }
    if (!Number.isFinite(Out.h)) { Out.h = 0.0; Out.w = 0.0; }
    return true;
}

/*==========================================================================================================================================
                              LAYER FIELD EVALUATION OVER A REGION GRID (+ TRUE-3D VOLUMETRIC CARVE PRIMITIVES)
==========================================================================================================================================*/
/**
 * Evaluates the merged landform field of one layer over the region grid.
 * `G = { bx, bz, nx, nz, stepX, stepZ, heights (pre-layer surface), baseTop, seaLevel, slabBottom }`
 * Returns `{ pos, neg, w, ref, water, instances, volumes, touched }` (Float32Array per cell).
 */
export function EvaluateLandformLayerField(Layer, G)
{
    const Count = G.nx * G.nz;
    const Pos = new Float32Array(Count);
    const Neg = new Float32Array(Count);
    const W = new Float32Array(Count);
    const RefSum = new Float32Array(Count);
    const WSum = new Float32Array(Count);
    const Water = new Float32Array(Count);
    const Arch = GetLandformArchetype(Layer.archetype);
    const Pre = G.heights;

    const SampleBilinear = (Arr, X, Z) =>
    {
        const U = Clp((X - G.bx) / G.stepX, 0, G.nx - 1.0001);
        const V = Clp((Z - G.bz) / G.stepZ, 0, G.nz - 1.0001);
        const X0 = Math.floor(U), Z0 = Math.floor(V);
        const Tx = U - X0, Tz = V - Z0;
        const I00 = Z0 * G.nx + X0;
        return Lerp(Lerp(Arr[I00], Arr[I00 + 1], Tx), Lerp(Arr[I00 + G.nx], Arr[I00 + G.nx + 1], Tx), Tz);
    };

    const Instances = BuildLandformInstances(Layer, {
        sampleHeight: (X, Z) => SampleBilinear(Pre, X, Z),
        baseTop: G.baseTop,
        seaLevel: G.seaLevel
    });

    const K = Math.max(0.0, Num(Layer.blendK, 18));
    const Out = { h: 0, w: 0, water: 0 };
    const L = {};
    let Touched = 0;

    for (const Inst of Instances)
    {
        const Gx0 = Clp(Math.floor((Inst.bounds[0] - G.bx) / G.stepX), 0, G.nx - 1);
        const Gx1 = Clp(Math.ceil((Inst.bounds[2] - G.bx) / G.stepX), 0, G.nx - 1);
        const Gz0 = Clp(Math.floor((Inst.bounds[1] - G.bz) / G.stepZ), 0, G.nz - 1);
        const Gz1 = Clp(Math.ceil((Inst.bounds[3] - G.bz) / G.stepZ), 0, G.nz - 1);
        if (Gx1 < Gx0 || Gz1 < Gz0) continue;
        for (let Z = Gz0; Z <= Gz1; ++Z)
        {
            const Wz = G.bz + Z * G.stepZ;
            for (let X = Gx0; X <= Gx1; ++X)
            {
                const Idx = Z * G.nx + X;
                if (G.skip && G.skip(Idx)) continue;
                const Wx = G.bx + X * G.stepX;
                if (!EvaluateLandformInstanceAt(Layer, Inst, Wx, Wz, Out, L)) continue;
                if (Out.w <= 1e-5) continue;
                Touched++;
                const H = Out.h;
                if (H > 0.0)
                {
                    const Cur = Pos[Idx];
                    Pos[Idx] = Cur > 0.0 ? LfSmax(Cur, H, Math.min(K, Cur, H)) : H;
                }
                else if (H < 0.0)
                {
                    const Cur = Neg[Idx];
                    Neg[Idx] = Cur < 0.0 ? LfSmin(Cur, H, Math.min(K, -Cur, -H)) : H;
                }
                if (Out.w > W[Idx]) W[Idx] = Out.w;
                RefSum[Idx] += Inst.refY * Out.w;
                WSum[Idx] += Out.w;
                if (Out.water > Water[Idx]) Water[Idx] = Out.water;
            }
        }
    }

    for (let I = 0; I < Count; ++I)
    {
        RefSum[I] = WSum[I] > 1e-6 ? RefSum[I] / WSum[I] : G.baseTop;
    }

    // ---- True-3D volumetric carve primitives (only for volumetric-capable archetypes with the toggle ON) ----
    const Volumes = [];
    if (Layer.volumetric && Arch.volFn)
    {
        for (const Inst of Instances)
        {
            let MinY = 1e9, MaxY = -1e9;
            const Bx0 = Inst.bounds[0], Bz0 = Inst.bounds[1], Bx1 = Inst.bounds[2], Bz1 = Inst.bounds[3];
            for (let Sz = 0; Sz <= 6; ++Sz)
            {
                for (let Sx = 0; Sx <= 6; ++Sx)
                {
                    const Hs = SampleBilinear(Pre, Lerp(Bx0, Bx1, Sx / 6), Lerp(Bz0, Bz1, Sz / 6));
                    MinY = Math.min(MinY, Hs);
                    MaxY = Math.max(MaxY, Hs);
                }
            }
            const Depth = Math.abs(Inst.H) * (Inst.kind === 'path' ? 2.0 : 1.0);
            const LocalL = {};
            const VolFn = Arch.volFn;
            Volumes.push({
                layerId: Layer.id,
                archetype: Arch.id,
                minX: Bx0, maxX: Bx1, minZ: Bz0, maxZ: Bz1,
                minY: Math.min(MinY, Inst.refY) - Depth - 6.0,
                maxY: Math.max(MaxY, Inst.refY + 30.0) + 6.0,
                blend: Math.max(1.5, Math.min(6.0, Inst.R * 0.12)),
                eval: (Px, Py, Pz) =>
                {
                    if (!FillLocalCoords(Arch, Layer, Inst, Px, Pz, LocalL)) return 1e3;
                    return VolFn(LocalL, Layer.params, Py, SampleBilinear(Pre, Px, Pz), Inst.surfY, Inst);
                }
            });
        }
    }

    return { pos: Pos, neg: Neg, w: W, ref: RefSum, water: Water, instances: Instances, volumes: Volumes, touched: Touched };
}

/** Composes the merged landform field onto the current surface height with the layer combine mode. */
export function ComposeLandformHeight(Combine, Cur, Pos, Neg, Ref, K)
{
    const Delta = Pos + Neg;
    switch (Combine)
    {
        case 'sub': return Cur - (Pos - Neg);
        case 'max': return Math.max(Cur, Ref + Delta);
        case 'min': return Math.min(Cur, Ref + Delta);
        case 'smooth_union': return LfSmax(Cur, Ref + Delta, K);
        case 'smooth_sub': return LfSmin(Cur, Ref - Pos + Neg, K);
        case 'lerp': return Ref + Delta;
        default: return Cur + Delta;
    }
}

/*==========================================================================================================================================
                                     STARTER LANDSCAPE RECIPES (COMPOSED FROM BASIC LANDFORM PRIMITIVES)
==========================================================================================================================================*/
export const LANDFORM_RECIPES = [
    { id: 'volcanic-arc', label: 'Volcanic Arc', desc: 'Stratovolcano range + caldera lake + scattered breached cinder cones' },
    { id: 'desert-mesas', label: 'Desert Mesa Country', desc: 'Mesa field + stepped butte + barchan dunes + transverse erg' },
    { id: 'alpine-glacial', label: 'Alpine Glacial Valley', desc: 'Pyramidal horn range + arête + U-shaped trough chain' },
    { id: 'karst-coast', label: 'Karst Coast', desc: 'Tower karst field + 3D cenotes + sea-cliff headland with wave notch' },
    { id: 'rift-folds', label: 'Rift & Fold Belt', desc: 'Rift graben + fault scarp + folded strata + hogback flatirons' },
    { id: 'canyon-lands', label: 'Canyon Lands', desc: 'Cuesta escarpment + V gorge chain + true-3D slot canyon + alluvial fan' }
];

/**
 * Returns `CreateTerrainLayer('landform', …)` override records for a starter recipe sized to the region bounds.
 * Positions are expressed as fractions of the bounds so the same recipe fits any region.
 */
export function BuildLandformRecipeLayerOverrides(RecipeId, Bounds, Seed = 4029)
{
    const B = Bounds || { x: -800, z: -800, width: 1600, depth: 1600 };
    const At = (Fx, Fz) => [B.x + B.width * Fx, B.z + B.depth * Fz];
    const Sz = Math.min(B.width, B.depth);
    const Mk = (Arch, Fx, Fz, Extra = {}) =>
    {
        const [Cx, Cz] = At(Fx, Fz);
        return { archetype: Arch, centerX: Cx, centerZ: Cz, seed: Seed + Math.round(Fx * 1000 + Fz * 100), ...Extra };
    };
    const Rng2 = (Fa, Fb) => { const [Ax, Az] = At(Fa[0], Fa[1]); const [Bx, Bz] = At(Fb[0], Fb[1]); return { ax: Ax, az: Az, bx: Bx, bz: Bz }; };
    const Path = Pts => Pts.map(([Fx, Fz, W = 1, D = 1]) => { const [X, Z] = At(Fx, Fz); return [X, Z, W, D]; });

    switch (RecipeId)
    {
        case 'volcanic-arc':
            return [
                Mk('stratovolcano', 0.5, 0.5, { name: 'Arc Stratovolcanoes', placement: 'range', radiusM: Sz * 0.16, heightM: 210, range: { ...Rng2([0.2, 0.62], [0.8, 0.38]), count: 4, heightJitter: 0.25, radiusJitter: 0.2, lateralJitter: 0.2, endTaper: 0.35, spacingJitter: 0.2 } }),
                Mk('caldera', 0.3, 0.3, { name: 'Caldera Lake', radiusM: Sz * 0.15, heightM: 90 }),
                Mk('cinder_cone', 0.62, 0.68, { name: 'Breached Cinder Cones', placement: 'scatter', radiusM: Sz * 0.05, heightM: 45, params: { breachWidthDeg: 60 }, scatter: { count: 7, fieldRadiusM: Sz * 0.22, minSpacingM: Sz * 0.08, heightJitter: 0.35, radiusJitter: 0.3, yawJitter: 1 } })
            ];
        case 'desert-mesas':
            return [
                Mk('mesa', 0.38, 0.4, { name: 'Mesa Field', placement: 'scatter', radiusM: Sz * 0.1, heightM: 95, scatter: { count: 6, fieldRadiusM: Sz * 0.26, minSpacingM: Sz * 0.16, heightJitter: 0.2, radiusJitter: 0.35, yawJitter: 1 } }),
                Mk('stepped_butte', 0.7, 0.32, { name: 'Stepped Butte', radiusM: Sz * 0.1, heightM: 130 }),
                Mk('transverse_dunes', 0.55, 0.72, { name: 'Transverse Erg', radiusM: Sz * 0.22, heightM: 12, yawDeg: 20 }),
                Mk('barchan_dune', 0.25, 0.75, { name: 'Barchan Swarm', placement: 'scatter', radiusM: Sz * 0.045, heightM: 16, yawDeg: 20, scatter: { count: 8, fieldRadiusM: Sz * 0.16, minSpacingM: Sz * 0.08, heightJitter: 0.3, radiusJitter: 0.25, yawJitter: 0.08 } })
            ];
        case 'alpine-glacial':
            return [
                Mk('horn_peak', 0.5, 0.3, { name: 'Horn Peak Range', placement: 'range', radiusM: Sz * 0.15, heightM: 230, range: { ...Rng2([0.18, 0.26], [0.82, 0.3]), count: 4, heightJitter: 0.25, radiusJitter: 0.15, lateralJitter: 0.1, endTaper: 0.3, spacingJitter: 0.15 } }),
                Mk('arete_ridge', 0.5, 0.78, { name: 'Southern Arête', radiusM: Sz * 0.1, heightM: 140, lengthM: Sz * 0.6, yawDeg: 8 }),
                Mk('u_valley', 0.5, 0.55, { name: 'Glacial Trough Chain', placement: 'chain', radiusM: Sz * 0.11, heightM: 95, pathPoints: Path([[0.1, 0.5, 0.8, 0.7], [0.38, 0.56, 1.0, 1.0], [0.64, 0.5, 1.1, 1.1], [0.92, 0.58, 1.3, 1.25]]) })
            ];
        case 'karst-coast':
            return [
                Mk('karst_towers', 0.42, 0.42, { name: 'Tower Karst Field', radiusM: Sz * 0.24, heightM: 95 }),
                Mk('cenote', 0.7, 0.62, { name: '3D Cenote Sinkholes', placement: 'scatter', radiusM: Math.max(26, Sz * 0.022), heightM: 42, scatter: { count: 3, fieldRadiusM: Sz * 0.1, minSpacingM: Sz * 0.06, heightJitter: 0.2, radiusJitter: 0.2, yawJitter: 1 } }),
                Mk('sea_cliff_headland', 0.78, 0.25, { name: 'Sea-Cliff Headland', radiusM: Sz * 0.16, heightM: 52, yawDeg: -35 })
            ];
        case 'rift-folds':
            return [
                Mk('rift_graben', 0.5, 0.5, { name: 'Central Rift Graben', radiusM: Sz * 0.2, heightM: 60, lengthM: Sz * 0.9, yawDeg: 75 }),
                Mk('fault_scarp', 0.22, 0.5, { name: 'Border Fault Scarp', radiusM: Sz * 0.14, heightM: 48, lengthM: Sz * 0.75, yawDeg: 80 }),
                Mk('fold_belt', 0.78, 0.5, { name: 'Fold-and-Thrust Belt', radiusM: Sz * 0.16, heightM: 55, lengthM: Sz * 0.8, yawDeg: 78 }),
                Mk('hogback', 0.36, 0.2, { name: 'Flatiron Hogback', radiusM: Sz * 0.07, heightM: 70, lengthM: Sz * 0.45, yawDeg: 5 })
            ];
        case 'canyon-lands':
        default:
            return [
                Mk('cuesta', 0.5, 0.3, { name: 'Cuesta Escarpment', radiusM: Sz * 0.2, heightM: 90, lengthM: Sz * 0.85, yawDeg: 4 }),
                Mk('v_valley', 0.5, 0.6, { name: 'Fluvial Gorge Chain', placement: 'chain', radiusM: Sz * 0.07, heightM: 70, pathPoints: Path([[0.1, 0.42, 0.8, 0.6], [0.35, 0.56, 1.0, 0.9], [0.6, 0.62, 1.1, 1.1], [0.9, 0.74, 1.25, 1.2]]) }),
                Mk('slot_canyon', 0.4, 0.82, { name: 'True-3D Slot Canyon', radiusM: Math.max(20, Sz * 0.016), heightM: 60, lengthM: Sz * 0.26, yawDeg: 12 }),
                Mk('alluvial_fan', 0.82, 0.44, { name: 'Alluvial Fan', radiusM: Sz * 0.13, heightM: 30, yawDeg: 100 })
            ];
    }
}
