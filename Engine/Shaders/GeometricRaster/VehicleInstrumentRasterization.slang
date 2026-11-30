/*========================================================================================================================================
                                                 VEHICLEINSTRUMENTRASTERIZATION.SLANG
========================================================================================================================================*/
// 🧩 Instanced 3D planar & screen-space GPU vector SDF + signed-distance character shader for vehicle HUD, Cluster, and HMI surfaces

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct GpuInstrumentSurface64
{
    float4 OriginWidth;     // xyz = OriginWorld [m],     w = WidthMeters [m]
    float4 RightHeight;     // xyz = RightAxisWorld [-],  w = HeightMeters [m]
    float4 UpLuminance;     // xyz = UpAxisWorld [-],     w = LuminanceGain [-]
    float4 SurfaceControl;  // x = DepthBiasMeters [m],   y = Active (0/1), z = ScreenOverlay (0/1), w = OpticalGlassDual (0/1)
};

struct GpuInstrumentUniformBlock
{
    float4                 CamOriginTanX;       // xyz = CameraOrigin [m],  w = TanHalfFovX [-]
    float4                 CamRightTanY;        // xyz = CameraRight [-],   w = TanHalfFovY [-]
    float4                 CamUpNearZ;          // xyz = CameraUp [-],      w = ClipNearMeters [m]
    float4                 CamForwardFarZ;      // xyz = CameraForward [-], w = ClipFarMeters [m]
    float4                 ViewportSheetExtent; // xy = ViewportSizePx,     zw = CharacterSheetSizePx
    float4                 DepthOcclusionRange; // x = DepthNearMeters,     y = DepthFarMeters, z = DepthActive (0/1), w = ElapsedSec
    GpuInstrumentSurface64 Surfaces[4];         // [0]=WindshieldHud, [1]=Cluster, [2]=HmiTablet, [3]=ViewportHud
};

struct GpuInstrumentQuad64
{
    float4 BoundsUv;         // (MinU, MinV, MaxU, MaxV)
    uint4  PackedColorsMeta; // x = PrimaryRgba8, y = SecondaryRgba8, z = Shape|Surface|Blend|SubVariant, w = PadMmX100
    float4 ShapeParams0;
    float4 ShapeParams1;
};

//------------------------------------------------------------------------------------------------------------------------
//                                                   SHADER BINDINGS
//------------------------------------------------------------------------------------------------------------------------

[[vk::binding(0, 0)]] ConstantBuffer<GpuInstrumentUniformBlock> InstrumentUniforms;
[[vk::binding(1, 0)]] StructuredBuffer<GpuInstrumentQuad64>     InstrumentQuads;
[[vk::binding(2, 0)]] Sampler2D<float>                          CharacterDistanceTexture;
[[vk::binding(3, 0)]] Sampler2D<float>                          SceneDepthTexture;
[[vk::binding(4, 0)]] Sampler2D<float4>                         WorldColorTexture;

//------------------------------------------------------------------------------------------------------------------------
//                                              FULLSCREEN WORLD VIEWPORT BLIT
//------------------------------------------------------------------------------------------------------------------------

struct WorldBlitVarying
{
    float4 ClipPosition : SV_Position;
    float2 TexCoord     : TEXCOORD0;
};

[shader("vertex")]
WorldBlitVarying BlitVertexEntry(uint VertexOrdinal : SV_VulkanVertexID)
{
    WorldBlitVarying Out;
    float2 Uv        = float2(float((VertexOrdinal << 1u) & 2u), float(VertexOrdinal & 2u));
    Out.ClipPosition = float4(Uv * 2.0 - 1.0, 0.0, 1.0);
    Out.TexCoord     = Uv;
    return Out;
}

[shader("fragment")]
float4 BlitFragmentEntry(WorldBlitVarying In) : SV_Target0
{
    float4 WorldSample = WorldColorTexture.SampleLevel(In.TexCoord, 0.0);
    return float4(WorldSample.rgb, 1.0);
}

//------------------------------------------------------------------------------------------------------------------------
//                                         INSTANCED VEHICLE INSTRUMENT VERTEX SHADER
//------------------------------------------------------------------------------------------------------------------------

struct InstrumentVarying
{
    float4               ClipPosition     : SV_Position;
    float2               CornerUv         : TEXCOORD0;
    float2               QuadLocalMm      : TEXCOORD1;
    float2               QuadHalfExtentMm : TEXCOORD2;
    float3               WorldPosition    : TEXCOORD3;
    float                ViewDepthMeters  : TEXCOORD4;
    nointerpolation uint InstanceOrdinal  : TEXCOORD5;
};

float4 UnpackRgba8Color(uint Packed)
{
    return float4(
        float(Packed & 0xFFu) * (1.0 / 255.0),
        float((Packed >> 8u) & 0xFFu) * (1.0 / 255.0),
        float((Packed >> 16u) & 0xFFu) * (1.0 / 255.0),
        float((Packed >> 24u) & 0xFFu) * (1.0 / 255.0));
}

[shader("vertex")]
InstrumentVarying InstrumentVertexEntry(
    uint VertexOrdinal   : SV_VulkanVertexID,
    uint InstanceOrdinal : SV_VulkanInstanceID)
{
    static const float2 kQuadCorners[6] = {
        float2(0.0, 0.0),
        float2(1.0, 0.0),
        float2(1.0, 1.0),
        float2(0.0, 0.0),
        float2(1.0, 1.0),
        float2(0.0, 1.0)
    };

    InstrumentVarying Out;
    Out.InstanceOrdinal = InstanceOrdinal;

    GpuInstrumentQuad64 Quad = InstrumentQuads[InstanceOrdinal];
    uint SurfaceIdx = (Quad.PackedColorsMeta.z >> 8u) & 0xFFu;
    if (SurfaceIdx >= 4u)
    {
        Out.ClipPosition     = float4(2.0, 2.0, 2.0, 1.0);
        Out.CornerUv         = float2(0.0, 0.0);
        Out.QuadLocalMm      = float2(0.0, 0.0);
        Out.QuadHalfExtentMm = float2(0.0, 0.0);
        Out.WorldPosition    = float3(0.0, 0.0, 0.0);
        Out.ViewDepthMeters  = 0.0;
        return Out;
    }

    GpuInstrumentSurface64 Surf = InstrumentUniforms.Surfaces[SurfaceIdx];
    if (Surf.SurfaceControl.y < 0.5)
    {
        Out.ClipPosition     = float4(2.0, 2.0, 2.0, 1.0);
        Out.CornerUv         = float2(0.0, 0.0);
        Out.QuadLocalMm      = float2(0.0, 0.0);
        Out.QuadHalfExtentMm = float2(0.0, 0.0);
        Out.WorldPosition    = float3(0.0, 0.0, 0.0);
        Out.ViewDepthMeters  = 0.0;
        return Out;
    }

    float2 CornerUv      = kQuadCorners[VertexOrdinal % 6u];
    float2 SurfaceUv     = lerp(Quad.BoundsUv.xy, Quad.BoundsUv.zw, CornerUv);
    float2 SurfaceSizeMm = float2(Surf.OriginWidth.w, Surf.RightHeight.w) * 1000.0;
    float2 QuadSizeMm    = max(float2(0.01, 0.01), (Quad.BoundsUv.zw - Quad.BoundsUv.xy) * SurfaceSizeMm);

    Out.CornerUv         = CornerUv;
    Out.QuadHalfExtentMm = 0.5 * QuadSizeMm;
    Out.QuadLocalMm      = (CornerUv - float2(0.5, 0.5)) * QuadSizeMm;

    if (Surf.SurfaceControl.z > 0.5)
    {
        // 2D Screen-Normalized Viewport Overlay (u: 0->1 left-to-right, v: 0->1 bottom-to-top)
        Out.ClipPosition    = float4(SurfaceUv.x * 2.0 - 1.0, 1.0 - SurfaceUv.y * 2.0, 0.5, 1.0);
        Out.WorldPosition   = float3(0.0, 0.0, 0.0);
        Out.ViewDepthMeters = 0.0;
        return Out;
    }

    float3 WorldPos =
        Surf.OriginWidth.xyz +
        Surf.RightHeight.xyz * (SurfaceUv.x * Surf.OriginWidth.w) +
        Surf.UpLuminance.xyz * (SurfaceUv.y * Surf.RightHeight.w);

    float3 Rel   = WorldPos - InstrumentUniforms.CamOriginTanX.xyz;
    float  Vx    = dot(Rel, InstrumentUniforms.CamRightTanY.xyz);
    float  Vy    = dot(Rel, InstrumentUniforms.CamUpNearZ.xyz);
    float  Vz    = dot(Rel, InstrumentUniforms.CamForwardFarZ.xyz);
    float  TanX  = max(1.0e-5, InstrumentUniforms.CamOriginTanX.w);
    float  TanY  = max(1.0e-5, InstrumentUniforms.CamRightTanY.w);
    float  ZNear = max(0.02, InstrumentUniforms.CamUpNearZ.w);
    float  ZFar  = max(ZNear + 10.0, InstrumentUniforms.CamForwardFarZ.w);

    float ClipX =  Vx / TanX;
    float ClipY = -Vy / TanY;
    float ClipZ = (ZNear * (ZFar - Vz)) / (ZFar - ZNear);

    Out.ClipPosition    = float4(ClipX, ClipY, ClipZ, Vz);
    Out.WorldPosition   = WorldPos;
    Out.ViewDepthMeters = Vz;
    return Out;
}

//------------------------------------------------------------------------------------------------------------------------
//                                           ANALYTICAL 2D SIGNED DISTANCE HELPERS
//------------------------------------------------------------------------------------------------------------------------

float EvaluateRoundedBoxSdf(float2 P, float2 HalfExtent, float Radius)
{
    float ClampedR = min(Radius, min(HalfExtent.x, HalfExtent.y));
    float2 Q = abs(P) - HalfExtent + float2(ClampedR, ClampedR);
    return length(max(Q, float2(0.0, 0.0))) + min(max(Q.x, Q.y), 0.0) - ClampedR;
}

float EvaluateUnevenCapsuleSdf(float2 P, float2 A, float2 B, float Ra, float Rb, out float OutAlong01)
{
    float2 Pa = P - A;
    float2 Ba = B - A;
    float  LenSq = dot(Ba, Ba);
    float  H = (LenSq > 1.0e-6) ? saturate(dot(Pa, Ba) / LenSq) : 0.0;
    OutAlong01 = H;
    return length(Pa - Ba * H) - lerp(Ra, Rb, H);
}

float EvaluateSegmentSdf(float2 P, float2 A, float2 B)
{
    float2 Pa = P - A;
    float2 Ba = B - A;
    float  LenSq = dot(Ba, Ba);
    float  H = (LenSq > 1.0e-6) ? saturate(dot(Pa, Ba) / LenSq) : 0.0;
    return length(Pa - Ba * H);
}

float2 Rotate2D(float2 P, float AngleRad)
{
    float C = cos(AngleRad);
    float S = sin(AngleRad);
    return float2(C * P.x - S * P.y, S * P.x + C * P.y);
}

//------------------------------------------------------------------------------------------------------------------------
//                                       INSTANCED VEHICLE INSTRUMENT FRAGMENT SHADER
//------------------------------------------------------------------------------------------------------------------------

[shader("fragment")]
float4 InstrumentFragmentEntry(InstrumentVarying In) : SV_Target0
{
    GpuInstrumentQuad64 Quad = InstrumentQuads[In.InstanceOrdinal];
    uint ShapeOrdinal   = Quad.PackedColorsMeta.z & 0xFFu;
    uint SurfaceIdx     = (Quad.PackedColorsMeta.z >> 8u) & 0xFFu;
    uint BlendCategory  = (Quad.PackedColorsMeta.z >> 16u) & 0xFFu;
    uint SubVariant     = (Quad.PackedColorsMeta.z >> 24u) & 0xFFu;

    GpuInstrumentSurface64 Surf = InstrumentUniforms.Surfaces[min(SurfaceIdx, 3u)];
    bool ScreenOverlay = (Surf.SurfaceControl.z > 0.5);

    float OrientationFactor = 1.0;
    if (!ScreenOverlay)
    {
        float3 SurfaceNormal = normalize(cross(Surf.RightHeight.xyz, Surf.UpLuminance.xyz));
        float3 ViewDir       = normalize(InstrumentUniforms.CamOriginTanX.xyz - In.WorldPosition);
        float  NdotV         = dot(SurfaceNormal, ViewDir);
        if (Surf.SurfaceControl.w > 0.5)
        {
            // Optical Windshield HUD: full luminance from driver side, subtle optical ghost from exterior
            OrientationFactor = (NdotV >= 0.0) ? saturate(NdotV * 6.0) : (0.38 * saturate(-NdotV * 4.0));
        }
        else
        {
            if (NdotV <= 0.015)
            {
                discard;
            }
            OrientationFactor = saturate(NdotV * 8.0);
        }
    }

    float4 PrimaryCol   = UnpackRgba8Color(Quad.PackedColorsMeta.x);
    float4 SecondaryCol = UnpackRgba8Color(Quad.PackedColorsMeta.y);
    float2 P            = In.QuadLocalMm;
    float  AaScaleMm    = clamp(length(float2(fwidth(P.x), fwidth(P.y))) * 0.72, 0.06, 2.50);
    float2 dCharDx      = fwidth(float2(
        lerp(Quad.ShapeParams0.x, Quad.ShapeParams0.z, In.CornerUv.x),
        lerp(Quad.ShapeParams0.w, Quad.ShapeParams0.y, In.CornerUv.y)));

    float3 FinalRgb   = PrimaryCol.rgb;
    float  FinalAlpha = 0.0;

    if (ShapeOrdinal == 0u)
    {
        // RoundedRectangle: fill + subtle bevel/grid + border stroke + soft outer glow
        float PadMm     = float(Quad.PackedColorsMeta.w) * 0.01;
        float2 BoxHalf  = max(float2(0.2, 0.2), In.QuadHalfExtentMm - float2(PadMm, PadMm));
        float DistMm    = EvaluateRoundedBoxSdf(P, BoxHalf, Quad.ShapeParams0.x);
        float FillMask  = 1.0 - smoothstep(-AaScaleMm, AaScaleMm, DistMm);

        float2 NormUv = saturate((P + BoxHalf) / (2.0 * BoxHalf));
        float3 FillRgb = PrimaryCol.rgb;
        if (SubVariant == 1u)
        {
            FillRgb = lerp(PrimaryCol.rgb, SecondaryCol.rgb, NormUv.y * Quad.ShapeParams0.z);
        }
        // Subtle automotive glass top sheen
        FillRgb += float3(0.85, 0.92, 1.00) * (Quad.ShapeParams0.w * pow(NormUv.y, 3.0) * 0.28);

        // Optional tactical micro-grid inside panel
        float GridPitch = Quad.ShapeParams1.z;
        if (GridPitch > 1.0 && FillMask > 0.01)
        {
            float2 GridCell = abs( frac(P / GridPitch + 0.5) - 0.5 ) * GridPitch;
            float  GridDist = min(GridCell.x, GridCell.y);
            float  GridLine = 1.0 - smoothstep(0.0, AaScaleMm * 1.35, GridDist - 0.12);
            FillRgb = lerp(FillRgb, SecondaryCol.rgb * 0.65, GridLine * Quad.ShapeParams1.w);
        }

        float3 Rgb   = FillRgb;
        float  Alpha = FillMask * PrimaryCol.a;

        float BorderThick = Quad.ShapeParams0.y;
        if (BorderThick > 0.05)
        {
            float BorderDist = abs(DistMm + 0.5 * BorderThick) - 0.5 * BorderThick;
            float BorderMask = 1.0 - smoothstep(-AaScaleMm, AaScaleMm, BorderDist);
            float StrokeMix  = saturate(BorderMask * SecondaryCol.a);
            Rgb   = lerp(Rgb, SecondaryCol.rgb, StrokeMix);
            Alpha = max(Alpha, BorderMask * SecondaryCol.a);
        }

        float GlowRad = Quad.ShapeParams1.x;
        if (GlowRad > 0.1 && DistMm > 0.0)
        {
            float Glow = exp(-DistMm / GlowRad) * Quad.ShapeParams1.y;
            Rgb   = lerp(SecondaryCol.rgb, Rgb, saturate(Alpha * 4.0));
            Alpha = max(Alpha, Glow * SecondaryCol.a);
        }

        FinalRgb   = Rgb;
        FinalAlpha = Alpha;
    }
    else if (ShapeOrdinal == 1u)
    {
        // RadialArcRing: fast annulus early-cull + signed sweep angle + rounded/flat motorsport end-caps
        float MeanR    = Quad.ShapeParams0.x;
        float HalfTh   = Quad.ShapeParams0.y;
        float RadLen   = length(P);
        float MaxReach = HalfTh + max(0.0, Quad.ShapeParams1.x) * 4.5 + AaScaleMm * 1.5;
        if (abs(RadLen - MeanR) > MaxReach)
        {
            discard;
        }
        float StartAng = Quad.ShapeParams0.z;
        float SweepAng = Quad.ShapeParams0.w;
        float HalfSpan = min(3.14159265, 0.5 * abs(SweepAng));
        float MidAng   = StartAng + 0.5 * SweepAng;

        float2 Q     = Rotate2D(P, 1.5707963268 - MidAng);
        float  Delta = atan2(-Q.x, Q.y);
        float  Span  = max(1.0e-4, 2.0 * HalfSpan);
        float  ArcT  = (SweepAng >= 0.0) ? saturate((Delta + HalfSpan) / Span) : saturate((HalfSpan - Delta) / Span);

        float2 AbsQ  = float2(abs(Q.x), Q.y);
        float2 Sc    = float2(sin(HalfSpan), cos(HalfSpan));
        float  DistArc;
        if (HalfSpan >= 3.135)
        {
            DistArc = abs(RadLen - MeanR) - HalfTh;
        }
        else if (Sc.y * AbsQ.x > Sc.x * AbsQ.y)
        {
            if (SubVariant == 1u)
            {
                float ClampedR = clamp(dot(AbsQ, Sc), MeanR - HalfTh, MeanR + HalfTh);
                DistArc = length(AbsQ - Sc * ClampedR);
            }
            else
            {
                DistArc = length(AbsQ - Sc * MeanR) - HalfTh;
            }
        }
        else
        {
            DistArc = abs(RadLen - MeanR) - HalfTh;
        }

        float4 GradCol = lerp(PrimaryCol, SecondaryCol, ArcT);
        float  Core    = 1.0 - smoothstep(-AaScaleMm, AaScaleMm, DistArc);
        float  Glow    = 0.0;
        if (Quad.ShapeParams1.x > 0.1 && DistArc > -HalfTh)
        {
            Glow = exp(-max(0.0, DistArc) / Quad.ShapeParams1.x) * Quad.ShapeParams1.y;
        }
        float CenterSpine = exp(-abs(RadLen - MeanR) / max(0.35, HalfTh * 0.55)) * 0.22 * Core;
        FinalRgb   = saturate(GradCol.rgb + float3(CenterSpine, CenterSpine, CenterSpine));
        FinalAlpha = saturate(max(Core * GradCol.a, Glow * GradCol.a));
    }
    else if (ShapeOrdinal == 2u)
    {
        // RadialTickComb: fast annulus early-cull + O(1) polar repetition comb
        float InnerR    = Quad.ShapeParams0.x;
        float OuterR    = Quad.ShapeParams0.y;
        float RadLen    = length(P);
        if (RadLen < InnerR - 5.0 || RadLen > OuterR + 3.0)
        {
            discard;
        }
        float StartAng  = Quad.ShapeParams0.z;
        float SweepAng  = Quad.ShapeParams0.w;
        float TickCount = max(2.0, Quad.ShapeParams1.x);
        float MajStride = Quad.ShapeParams1.y;
        float HalfW     = Quad.ShapeParams1.z;
        float Active01  = Quad.ShapeParams1.w;

        float HalfSpan  = min(3.14159265, 0.5 * abs(SweepAng));
        float MidAng    = StartAng + 0.5 * SweepAng;
        float2 Q        = Rotate2D(P, 1.5707963268 - MidAng);
        float  Delta    = atan2(-Q.x, Q.y);
        float  Span     = max(1.0e-4, 2.0 * HalfSpan);
        float  RawFrac  = (SweepAng >= 0.0) ? ((Delta + HalfSpan) / Span) : ((HalfSpan - Delta) / Span);
        float  Idx      = round(saturate(RawFrac) * (TickCount - 1.0));
        float  TickFrac = Idx / (TickCount - 1.0);
        float  TickAng  = StartAng + SweepAng * TickFrac;
        float2 Dir      = float2(cos(TickAng), sin(TickAng));

        bool   Major    = (MajStride >= 1.0) && (abs(Idx - round(Idx / MajStride) * MajStride) < 0.25);
        float  R0       = Major ? (InnerR - 2.4) : InnerR;
        float  ThW      = Major ? (HalfW * 1.48) : HalfW;
        float  DistMm   = EvaluateSegmentSdf(P, Dir * R0, Dir * OuterR) - ThW;

        bool   Lit      = (TickFrac <= Active01 + 1.0e-3);
        float4 Col      = Lit ? SecondaryCol : PrimaryCol;
        if (!Major && !Lit)
        {
            Col.a *= 0.68;
        }
        float Mask = 1.0 - smoothstep(-AaScaleMm, AaScaleMm, DistMm);
        float Glow = Lit ? (exp(-max(0.0, DistMm) / 1.4) * 0.25) : 0.0;
        FinalRgb   = Col.rgb;
        FinalAlpha = saturate(max(Mask * Col.a, Glow * Col.a));
    }
    else if (ShapeOrdinal == 3u)
    {
        // TaperedCapsule: gauge needles, pitch ladder bars, vector velocity arrows
        float Along = 0.0;
        float DistMm = EvaluateUnevenCapsuleSdf(
            P,
            Quad.ShapeParams0.xy,
            Quad.ShapeParams0.zw,
            Quad.ShapeParams1.x,
            Quad.ShapeParams1.y,
            Along);
        float4 Col  = lerp(PrimaryCol, SecondaryCol, Along);
        float  Core = 1.0 - smoothstep(-AaScaleMm, AaScaleMm, DistMm);
        float  Glow = (Quad.ShapeParams1.z > 0.1)
            ? (exp(-max(0.0, DistMm) / Quad.ShapeParams1.z) * Quad.ShapeParams1.w)
            : 0.0;
        FinalRgb   = Col.rgb;
        FinalAlpha = saturate(max(Core * Col.a, Glow * Col.a));
    }
    else if (ShapeOrdinal == 4u)
    {
        // SegmentedRibbon: slanted motorsport shift-light / battery / slip blocks + peak marker
        float PadMm     = float(Quad.PackedColorsMeta.w) * 0.01;
        float2 BoxHalf  = max(float2(1.0, 0.5), In.QuadHalfExtentMm - float2(PadMm, PadMm));
        float SegCount  = max(2.0, Quad.ShapeParams0.x);
        float GapMm     = Quad.ShapeParams0.y;
        float CornerR   = Quad.ShapeParams0.z;
        float Skew      = Quad.ShapeParams0.w;
        float Active01  = Quad.ShapeParams1.x;
        float Peak01    = Quad.ShapeParams1.y;

        float SkewedX   = P.x - P.y * Skew;
        float FullW     = 2.0 * BoxHalf.x;
        float Pitch     = FullW / SegCount;
        float SegIdx    = clamp(floor((SkewedX + BoxHalf.x) / Pitch), 0.0, SegCount - 1.0);
        float SegMidX   = -BoxHalf.x + (SegIdx + 0.5) * Pitch;
        float2 CellP    = float2(SkewedX - SegMidX, P.y);
        float2 CellHalf = float2(max(0.25, 0.5 * (Pitch - GapMm)), BoxHalf.y);

        float DistMm    = EvaluateRoundedBoxSdf(CellP, CellHalf, CornerR);
        float SegFrac   = (SegIdx + 0.5) / SegCount;
        bool  Lit       = (SegFrac <= Active01 + (0.25 / SegCount));
        bool  PeakCell  = (Peak01 > 0.04) && (abs(SegFrac - Peak01) < (0.55 / SegCount));

        float4 ActiveCol = lerp(PrimaryCol, SecondaryCol, saturate(SegFrac * 1.12));
        if (SegFrac > 0.84)
        {
            ActiveCol = float4(1.00, 0.22, 0.34, 1.0);
        }
        float4 CellCol = Lit
            ? ActiveCol
            : (PeakCell ? float4(1.0, 0.88, 0.42, 0.95) : float4(PrimaryCol.rgb * 0.16 + float3(0.03, 0.04, 0.06), 0.62));

        float Mask = 1.0 - smoothstep(-AaScaleMm, AaScaleMm, DistMm);
        float Glow = (Lit || PeakCell) ? (exp(-max(0.0, DistMm) / max(0.5, Quad.ShapeParams1.z)) * Quad.ShapeParams1.w) : 0.0;
        FinalRgb   = CellCol.rgb;
        FinalAlpha = saturate(max(Mask * CellCol.a, Glow * CellCol.a));
    }
    else if (ShapeOrdinal == 5u)
    {
        // VectorSymbol: 0=NavigationChevron, 1=CautionTriangle, 2=TopDownVehicle, 3=ReticleCrosshair
        float HalfTh  = 0.5 * Quad.ShapeParams0.x;
        float ScaleMm = max(1.0, Quad.ShapeParams0.y);
        float2 Q      = Rotate2D(P, -Quad.ShapeParams0.z);
        float2 Np     = Q / ScaleMm; // Normalized [-1, 1] symbol coordinates

        float StrokeDistMm = 1.0e5;
        float FillMask     = 0.0;

        if (SubVariant == 0u)
        {
            // Double AR Navigation Chevron
            float2 C0 = float2(abs(Np.x), Np.y);
            float D0 = EvaluateSegmentSdf(C0, float2(0.0, 0.58), float2(0.62, -0.04)) * ScaleMm - HalfTh * 1.35;
            float D1 = EvaluateSegmentSdf(C0, float2(0.0, 0.06), float2(0.62, -0.56)) * ScaleMm - HalfTh * 1.15;
            StrokeDistMm = min(D0, D1);
        }
        else if (SubVariant == 1u)
        {
            // Caution Triangle + Exclamation
            float2 A = float2(0.0, 0.72), B = float2(-0.72, -0.58), C = float2(0.72, -0.58);
            float DTri = min(min(EvaluateSegmentSdf(Np, A, B), EvaluateSegmentSdf(Np, B, C)), EvaluateSegmentSdf(Np, C, A));
            float DBar = EvaluateSegmentSdf(Np, float2(0.0, 0.24), float2(0.0, -0.14));
            float DDot = length(Np - float2(0.0, -0.36)) - 0.04;
            StrokeDistMm = min(min(DTri, DBar), DDot) * ScaleMm - HalfTh;
        }
        else if (SubVariant == 2u)
        {
            // Sculpted Top-Down GT Coupe Silhouette (symmetric in X)
            float2 S = float2(abs(Np.x), Np.y);
            float BodySdf = EvaluateRoundedBoxSdf(Np, float2(0.42, 0.86), 0.18) * ScaleMm;
            FillMask = (1.0 - smoothstep(-AaScaleMm, AaScaleMm, BodySdf)) * SecondaryCol.a;

            float Nose  = EvaluateSegmentSdf(S, float2(0.0, 0.88), float2(0.38, 0.72));
            float Front = EvaluateSegmentSdf(S, float2(0.38, 0.72), float2(0.44, 0.30));
            float Waist = EvaluateSegmentSdf(S, float2(0.44, 0.30), float2(0.39, -0.10));
            float Haunch= EvaluateSegmentSdf(S, float2(0.39, -0.10), float2(0.46, -0.68));
            float Tail  = EvaluateSegmentSdf(S, float2(0.46, -0.68), float2(0.0, -0.86));
            float GlassF= EvaluateSegmentSdf(S, float2(0.0, 0.34), float2(0.28, 0.12));
            float GlassS= EvaluateSegmentSdf(S, float2(0.28, 0.12), float2(0.24, -0.36));
            float GlassR= EvaluateSegmentSdf(S, float2(0.24, -0.36), float2(0.0, -0.46));
            float MinN  = min(min(min(Nose, Front), min(Waist, Haunch)), min(Tail, min(GlassF, min(GlassS, GlassR))));
            StrokeDistMm = MinN * ScaleMm - HalfTh;
        }
        else
        {
            // Concentric Tactical Reticle Rings + Rotating Cardinal Ticks
            float R = length(P);
            float DOuter = abs(R - ScaleMm) - HalfTh;
            float DMid   = abs(R - ScaleMm * 0.66) - HalfTh * 0.75;
            float DInner = abs(R - ScaleMm * 0.33) - HalfTh * 0.75;
            float2 Cross = abs(Q);
            float DAxisX = max(Cross.y - HalfTh * 0.7, abs(Cross.x - ScaleMm * 0.52) - ScaleMm * 0.44);
            float DAxisY = max(Cross.x - HalfTh * 0.7, abs(Cross.y - ScaleMm * 0.52) - ScaleMm * 0.44);
            StrokeDistMm = min(min(DOuter, min(DMid, DInner)), min(DAxisX, DAxisY));
        }

        float StrokeMask = 1.0 - smoothstep(-AaScaleMm, AaScaleMm, StrokeDistMm);
        float Glow = (Quad.ShapeParams1.x > 0.1)
            ? (exp(-max(0.0, StrokeDistMm) / Quad.ShapeParams1.x) * Quad.ShapeParams1.y)
            : 0.0;
        FinalRgb   = lerp(SecondaryCol.rgb, PrimaryCol.rgb, saturate(StrokeMask + Glow * 0.65));
        FinalAlpha = saturate(max(FillMask, max(StrokeMask * PrimaryCol.a, Glow * PrimaryCol.a)));
    }
    else
    {
        // DistanceCharacter: resolution-independent TrueType / vector signed distance field sampling
        float2 CharUv = float2(
            lerp(Quad.ShapeParams0.x, Quad.ShapeParams0.z, In.CornerUv.x),
            lerp(Quad.ShapeParams0.w, Quad.ShapeParams0.y, In.CornerUv.y));

        float  SampledDist   = CharacterDistanceTexture.SampleLevel(CharUv, 0.0).r;
        float2 UnitRange     = float2(Quad.ShapeParams1.x, Quad.ShapeParams1.x) / max(float2(64.0, 64.0), InstrumentUniforms.ViewportSheetExtent.zw);
        float2 ScreenTexSize = float2(1.0, 1.0) / max(dCharDx, float2(1.0e-5, 1.0e-5));
        float  ScreenPxRange = max(1.15, 0.5 * dot(UnitRange, ScreenTexSize));

        float  SignedPx = (SampledDist - 0.5 + Quad.ShapeParams1.y) * ScreenPxRange;
        float  BodyMask = saturate(SignedPx + 0.5);

        float3 Rgb   = PrimaryCol.rgb;
        float  Alpha = BodyMask * PrimaryCol.a;

        float HaloWidthPx = Quad.ShapeParams1.z;
        float HaloOpacity = Quad.ShapeParams1.w;
        if (HaloWidthPx > 0.1 && HaloOpacity > 0.01)
        {
            float HaloMask = saturate((SignedPx + HaloWidthPx) / max(1.0, HaloWidthPx)) * HaloOpacity * SecondaryCol.a;
            Rgb   = lerp(SecondaryCol.rgb, PrimaryCol.rgb, BodyMask);
            Alpha = max(Alpha, HaloMask);
        }

        FinalRgb   = Rgb;
        FinalAlpha = Alpha;
    }

    FinalAlpha *= OrientationFactor;
    if (FinalAlpha <= 1.0e-3)
    {
        discard;
    }

    // Hardware Reversed-Z Scene Depth Occlusion (evaluated only on surviving non-transparent UI fragments)
    if (!ScreenOverlay && InstrumentUniforms.DepthOcclusionRange.z > 0.5)
    {
        float2 ScreenUv  = In.ClipPosition.xy / max(float2(1.0, 1.0), InstrumentUniforms.ViewportSheetExtent.xy);
        float  SceneRevZ = SceneDepthTexture.SampleLevel(ScreenUv, 0.0).r;
        if (SceneRevZ > 1.0e-6)
        {
            float DNear   = InstrumentUniforms.DepthOcclusionRange.x;
            float DFar    = InstrumentUniforms.DepthOcclusionRange.y;
            float SceneVz = (DNear * DFar) / max(1.0e-5, DNear + SceneRevZ * (DFar - DNear));
            float DepthVisibility = saturate((SceneVz + Surf.SurfaceControl.x - In.ViewDepthMeters) / 0.003);
            FinalAlpha *= DepthVisibility;
            if (FinalAlpha <= 1.0e-3)
            {
                discard;
            }
        }
    }

    float LuminanceGain = max(0.1, Surf.UpLuminance.w);
    if (BlendCategory == 1u)
    {
        // Collimated Optical Windshield HUD: bright additive projection + subtle 14% contrast backing
        return float4(saturate(FinalRgb * LuminanceGain) * FinalAlpha, FinalAlpha * 0.14);
    }
    if (BlendCategory == 2u)
    {
        // Pure Additive Glow
        return float4(saturate(FinalRgb * LuminanceGain) * FinalAlpha, 0.0);
    }
    return float4(saturate(FinalRgb * LuminanceGain) * FinalAlpha, FinalAlpha);
}
