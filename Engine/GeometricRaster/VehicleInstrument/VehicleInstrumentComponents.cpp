/*========================================================================================================================================
                                                   VEHICLEINSTRUMENTCOMPONENTS.CPP
========================================================================================================================================*/
// 🧩 Implementation of modular GPU vehicle instrument components emitting 64-byte analytical SDF & typography quads

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/GeometricRaster/VehicleInstrument/VehicleInstrumentComponents.h"

#include "Engine/Constants/MathConstants.h"

#include <algorithm>
#include <cmath>
#include <cstdio>

namespace Frontier::GeometricRaster::VehicleInstrument
{

//------------------------------------------------------------------------------------------------------------------------
//                                                   CANVAS PRIMITIVE BUILDERS
//------------------------------------------------------------------------------------------------------------------------

InstrumentSurfaceCanvas::InstrumentSurfaceCanvas(
    std::vector<GpuInstrumentQuad64>& TargetQuadBuffer,
    const CharacterDistanceSheet&     TypographySheet,
    InstrumentSurfaceOrdinal          TargetSurface,
    float                             SurfaceWidthMm,
    float                             SurfaceHeightMm,
    InstrumentBlendMode               DefaultBlend) noexcept
    : Quads(TargetQuadBuffer)
    , FontSheet(TypographySheet)
    , Surface(TargetSurface)
    , WidthMillimeters(std::max(1.0f, SurfaceWidthMm))
    , HeightMillimeters(std::max(1.0f, SurfaceHeightMm))
    , BaseBlendMode(DefaultBlend)
{
}

void InstrumentSurfaceCanvas::AppendQuad(const GpuInstrumentQuad64& Quad)
{
    if (Quads.size() < kMaxInstrumentQuads)
    {
        Quads.push_back(Quad);
    }
}

uint32_t InstrumentSurfaceCanvas::PackMetaWord(
    InstrumentShapeOrdinal Shape,
    InstrumentBlendMode    Blend,
    uint8_t                SubVariant) const noexcept
{
    return static_cast<uint32_t>(Shape) |
           (static_cast<uint32_t>(Surface) << 8u) |
           (static_cast<uint32_t>(Blend) << 16u) |
           (static_cast<uint32_t>(SubVariant) << 24u);
}

void InstrumentSurfaceCanvas::ConstructRoundedPanel(
    float                          MinXMm,
    float                          MinYMm,
    float                          MaxXMm,
    float                          MaxYMm,
    const PanelStyleSpecification& Style)
{
    const float PadMm = std::max(0.0f, Style.GlowRadiusMm) + 0.75f;
    GpuInstrumentQuad64 Quad {};
    Quad.BoundsUv[0]         = (MinXMm - PadMm) / WidthMillimeters;
    Quad.BoundsUv[1]         = (MinYMm - PadMm) / HeightMillimeters;
    Quad.BoundsUv[2]         = (MaxXMm + PadMm) / WidthMillimeters;
    Quad.BoundsUv[3]         = (MaxYMm + PadMm) / HeightMillimeters;
    Quad.PackedColorsMeta[0] = Style.FillColor.PackRgba8();
    Quad.PackedColorsMeta[1] = Style.SecondaryColor.PackRgba8();
    Quad.PackedColorsMeta[2] = PackMetaWord(
        InstrumentShapeOrdinal::RoundedRectangle,
        Style.BlendMode,
        Style.VerticalGradientMix > 0.001f ? 1u : 0u);
    Quad.PackedColorsMeta[3] = static_cast<uint32_t>(PadMm * 100.0f + 0.5f);
    Quad.ShapeParams0[0]     = Style.CornerRadiusMm;
    Quad.ShapeParams0[1]     = Style.BorderThicknessMm;
    Quad.ShapeParams0[2]     = Style.VerticalGradientMix;
    Quad.ShapeParams0[3]     = Style.TopSheenStrength;
    Quad.ShapeParams1[0]     = Style.GlowRadiusMm;
    Quad.ShapeParams1[1]     = Style.GlowIntensity;
    Quad.ShapeParams1[2]     = Style.MicroGridPitchMm;
    Quad.ShapeParams1[3]     = Style.MicroGridOpacity;
    AppendQuad(Quad);
}

void InstrumentSurfaceCanvas::ConstructRadialArc(const RadialArcSpecification& Spec)
{
    if (std::fabs(Spec.SweepAngleRad) < 1.0e-4f || Spec.MeanRadiusMm <= 0.1f)
    {
        return;
    }
    const float HalfThick = 0.5f * std::max(0.25f, Spec.ThicknessMm);
    const float ExtentMm  = Spec.MeanRadiusMm + HalfThick + std::max(1.0f, Spec.GlowRadiusMm) + 1.2f;

    GpuInstrumentQuad64 Quad {};
    Quad.BoundsUv[0]         = (Spec.CenterXMm - ExtentMm) / WidthMillimeters;
    Quad.BoundsUv[1]         = (Spec.CenterYMm - ExtentMm) / HeightMillimeters;
    Quad.BoundsUv[2]         = (Spec.CenterXMm + ExtentMm) / WidthMillimeters;
    Quad.BoundsUv[3]         = (Spec.CenterYMm + ExtentMm) / HeightMillimeters;
    Quad.PackedColorsMeta[0] = Spec.StartColor.PackRgba8();
    Quad.PackedColorsMeta[1] = Spec.EndColor.PackRgba8();
    Quad.PackedColorsMeta[2] = PackMetaWord(
        InstrumentShapeOrdinal::RadialArcRing,
        Spec.BlendMode,
        Spec.FlatEndCaps ? 1u : 0u);
    Quad.ShapeParams0[0]     = Spec.MeanRadiusMm;
    Quad.ShapeParams0[1]     = HalfThick;
    Quad.ShapeParams0[2]     = Spec.StartAngleRad;
    Quad.ShapeParams0[3]     = Spec.SweepAngleRad;
    Quad.ShapeParams1[0]     = Spec.GlowRadiusMm;
    Quad.ShapeParams1[1]     = Spec.GlowIntensity;
    AppendQuad(Quad);
}

void InstrumentSurfaceCanvas::ConstructRadialTickComb(const RadialTickCombSpecification& Spec)
{
    if (Spec.TickCount < 2u || Spec.OuterRadiusMm <= Spec.InnerRadiusMm)
    {
        return;
    }
    const float ExtentMm = Spec.OuterRadiusMm + 2.5f;
    GpuInstrumentQuad64 Quad {};
    Quad.BoundsUv[0]         = (Spec.CenterXMm - ExtentMm) / WidthMillimeters;
    Quad.BoundsUv[1]         = (Spec.CenterYMm - ExtentMm) / HeightMillimeters;
    Quad.BoundsUv[2]         = (Spec.CenterXMm + ExtentMm) / WidthMillimeters;
    Quad.BoundsUv[3]         = (Spec.CenterYMm + ExtentMm) / HeightMillimeters;
    Quad.PackedColorsMeta[0] = Spec.InactiveColor.PackRgba8();
    Quad.PackedColorsMeta[1] = Spec.ActiveColor.PackRgba8();
    Quad.PackedColorsMeta[2] = PackMetaWord(InstrumentShapeOrdinal::RadialTickComb, Spec.BlendMode, 0u);
    Quad.ShapeParams0[0]     = Spec.InnerRadiusMm;
    Quad.ShapeParams0[1]     = Spec.OuterRadiusMm;
    Quad.ShapeParams0[2]     = Spec.StartAngleRad;
    Quad.ShapeParams0[3]     = Spec.SweepAngleRad;
    Quad.ShapeParams1[0]     = static_cast<float>(Spec.TickCount);
    Quad.ShapeParams1[1]     = static_cast<float>(Spec.MajorTickStride);
    Quad.ShapeParams1[2]     = 0.5f * std::max(0.25f, Spec.TickThicknessMm);
    Quad.ShapeParams1[3]     = std::clamp(Spec.ActiveFraction01, 0.0f, 1.0f);
    AppendQuad(Quad);
}

void InstrumentSurfaceCanvas::ConstructTaperedCapsule(
    float               AxMm,
    float               AyMm,
    float               BxMm,
    float               ByMm,
    float               RadiusAMm,
    float               RadiusBMm,
    RgbaColor           ColorA,
    RgbaColor           ColorB,
    float               GlowRadiusMm,
    float               GlowIntensity,
    InstrumentBlendMode BlendMode)
{
    const float Margin = std::max(RadiusAMm, RadiusBMm) + std::max(0.5f, GlowRadiusMm) + 1.0f;
    const float MinX   = std::min(AxMm, BxMm) - Margin;
    const float MinY   = std::min(AyMm, ByMm) - Margin;
    const float MaxX   = std::max(AxMm, BxMm) + Margin;
    const float MaxY   = std::max(AyMm, ByMm) + Margin;
    const float MidX   = 0.5f * (MinX + MaxX);
    const float MidY   = 0.5f * (MinY + MaxY);

    GpuInstrumentQuad64 Quad {};
    Quad.BoundsUv[0]         = MinX / WidthMillimeters;
    Quad.BoundsUv[1]         = MinY / HeightMillimeters;
    Quad.BoundsUv[2]         = MaxX / WidthMillimeters;
    Quad.BoundsUv[3]         = MaxY / HeightMillimeters;
    Quad.PackedColorsMeta[0] = ColorA.PackRgba8();
    Quad.PackedColorsMeta[1] = ColorB.PackRgba8();
    Quad.PackedColorsMeta[2] = PackMetaWord(InstrumentShapeOrdinal::TaperedCapsule, BlendMode, 0u);
    Quad.ShapeParams0[0]     = AxMm - MidX;
    Quad.ShapeParams0[1]     = AyMm - MidY;
    Quad.ShapeParams0[2]     = BxMm - MidX;
    Quad.ShapeParams0[3]     = ByMm - MidY;
    Quad.ShapeParams1[0]     = std::max(0.15f, RadiusAMm);
    Quad.ShapeParams1[1]     = std::max(0.10f, RadiusBMm);
    Quad.ShapeParams1[2]     = GlowRadiusMm;
    Quad.ShapeParams1[3]     = GlowIntensity;
    AppendQuad(Quad);
}

void InstrumentSurfaceCanvas::ConstructGaugeNeedle(
    float               CenterXMm,
    float               CenterYMm,
    float               AngleRad,
    float               InnerTailMm,
    float               TipRadiusMm,
    float               BaseHalfWidthMm,
    float               TipHalfWidthMm,
    RgbaColor           NeedleColor,
    RgbaColor           HubColor,
    InstrumentBlendMode BlendMode)
{
    const float DirX = std::cos(AngleRad);
    const float DirY = std::sin(AngleRad);
    ConstructTaperedCapsule(
        CenterXMm + DirX * InnerTailMm,
        CenterYMm + DirY * InnerTailMm,
        CenterXMm + DirX * TipRadiusMm,
        CenterYMm + DirY * TipRadiusMm,
        BaseHalfWidthMm,
        TipHalfWidthMm,
        NeedleColor,
        { 1.0f, 0.96f, 0.92f, NeedleColor.A },
        2.4f,
        0.42f,
        BlendMode);

    if (InnerTailMm < 2.0f)
    {
        RadialArcSpecification Hub {};
        Hub.CenterXMm     = CenterXMm;
        Hub.CenterYMm     = CenterYMm;
        Hub.MeanRadiusMm  = 2.6f;
        Hub.ThicknessMm   = 5.2f;
        Hub.StartAngleRad = 0.0f;
        Hub.SweepAngleRad = Constants::TauFloat;
        Hub.StartColor    = HubColor;
        Hub.EndColor      = HubColor;
        Hub.GlowRadiusMm  = 1.2f;
        Hub.GlowIntensity = 0.25f;
        Hub.BlendMode     = BlendMode;
        ConstructRadialArc(Hub);
    }
}

void InstrumentSurfaceCanvas::ConstructSegmentedRibbon(
    float               MinXMm,
    float               MinYMm,
    float               MaxXMm,
    float               MaxYMm,
    uint32_t            SegmentCount,
    float               GapMm,
    float               SkewSlope,
    float               ActiveFraction01,
    float               PeakFraction01,
    RgbaColor           LowColor,
    RgbaColor           HighColor,
    InstrumentBlendMode BlendMode)
{
    const float PadMm = 1.6f;
    GpuInstrumentQuad64 Quad {};
    Quad.BoundsUv[0]         = (MinXMm - PadMm) / WidthMillimeters;
    Quad.BoundsUv[1]         = (MinYMm - PadMm) / HeightMillimeters;
    Quad.BoundsUv[2]         = (MaxXMm + PadMm) / WidthMillimeters;
    Quad.BoundsUv[3]         = (MaxYMm + PadMm) / HeightMillimeters;
    Quad.PackedColorsMeta[0] = LowColor.PackRgba8();
    Quad.PackedColorsMeta[1] = HighColor.PackRgba8();
    Quad.PackedColorsMeta[2] = PackMetaWord(InstrumentShapeOrdinal::SegmentedRibbon, BlendMode, 0u);
    Quad.PackedColorsMeta[3] = static_cast<uint32_t>(PadMm * 100.0f + 0.5f);
    Quad.ShapeParams0[0]     = static_cast<float>(std::max(2u, SegmentCount));
    Quad.ShapeParams0[1]     = GapMm;
    Quad.ShapeParams0[2]     = 0.85f;
    Quad.ShapeParams0[3]     = SkewSlope;
    Quad.ShapeParams1[0]     = std::clamp(ActiveFraction01, 0.0f, 1.0f);
    Quad.ShapeParams1[1]     = std::clamp(PeakFraction01, 0.0f, 1.0f);
    Quad.ShapeParams1[2]     = 1.5f;
    Quad.ShapeParams1[3]     = 0.30f;
    AppendQuad(Quad);
}

void InstrumentSurfaceCanvas::ConstructTelemetryBar(
    float               MinXMm,
    float               MinYMm,
    float               MaxXMm,
    float               MaxYMm,
    float               FillFraction01,
    RgbaColor           TrackColor,
    RgbaColor           FillStartColor,
    RgbaColor           FillEndColor,
    InstrumentBlendMode BlendMode)
{
    const float Height = std::max(1.0f, MaxYMm - MinYMm);
    PanelStyleSpecification Track {};
    Track.FillColor         = TrackColor;
    Track.SecondaryColor    = { TrackColor.R * 1.6f + 0.08f, TrackColor.G * 1.6f + 0.10f, TrackColor.B * 1.6f + 0.14f, TrackColor.A };
    Track.CornerRadiusMm    = 0.5f * Height;
    Track.BorderThicknessMm = 0.45f;
    Track.TopSheenStrength  = 0.0f;
    Track.BlendMode         = BlendMode;
    ConstructRoundedPanel(MinXMm, MinYMm, MaxXMm, MaxYMm, Track);

    const float Clamped = std::clamp(FillFraction01, 0.0f, 1.0f);
    if (Clamped > 0.015f)
    {
        const float FillMaxX = std::max(MinXMm + Height, MinXMm + (MaxXMm - MinXMm) * Clamped);
        PanelStyleSpecification Fill {};
        Fill.FillColor           = {
            FillStartColor.R + (FillEndColor.R - FillStartColor.R) * Clamped,
            FillStartColor.G + (FillEndColor.G - FillStartColor.G) * Clamped,
            FillStartColor.B + (FillEndColor.B - FillStartColor.B) * Clamped,
            FillStartColor.A
        };
        Fill.SecondaryColor      = FillEndColor;
        Fill.CornerRadiusMm      = 0.5f * Height;
        Fill.BorderThicknessMm   = 0.0f;
        Fill.TopSheenStrength    = 0.20f;
        Fill.GlowRadiusMm        = 1.2f;
        Fill.GlowIntensity       = 0.22f;
        Fill.BlendMode           = BlendMode;
        ConstructRoundedPanel(MinXMm, MinYMm, std::min(MaxXMm, FillMaxX), MaxYMm, Fill);
    }
}

void InstrumentSurfaceCanvas::ConstructVectorSymbol(
    VectorSymbolOrdinal Symbol,
    float               CenterXMm,
    float               CenterYMm,
    float               HalfExtentMm,
    float               RotationRad,
    float               StrokeWidthMm,
    RgbaColor           PrimaryColor,
    RgbaColor           SecondaryColor,
    float               GlowRadiusMm,
    float               GlowIntensity,
    InstrumentBlendMode BlendMode)
{
    const float Bound = HalfExtentMm + std::max(0.5f, GlowRadiusMm) + 1.5f;
    GpuInstrumentQuad64 Quad {};
    Quad.BoundsUv[0]         = (CenterXMm - Bound) / WidthMillimeters;
    Quad.BoundsUv[1]         = (CenterYMm - Bound) / HeightMillimeters;
    Quad.BoundsUv[2]         = (CenterXMm + Bound) / WidthMillimeters;
    Quad.BoundsUv[3]         = (CenterYMm + Bound) / HeightMillimeters;
    Quad.PackedColorsMeta[0] = PrimaryColor.PackRgba8();
    Quad.PackedColorsMeta[1] = SecondaryColor.PackRgba8();
    Quad.PackedColorsMeta[2] = PackMetaWord(
        InstrumentShapeOrdinal::VectorSymbol,
        BlendMode,
        static_cast<uint8_t>(Symbol));
    Quad.ShapeParams0[0]     = std::max(0.35f, StrokeWidthMm);
    Quad.ShapeParams0[1]     = std::max(1.0f, HalfExtentMm);
    Quad.ShapeParams0[2]     = RotationRad;
    Quad.ShapeParams0[3]     = SecondaryColor.A;
    Quad.ShapeParams1[0]     = GlowRadiusMm;
    Quad.ShapeParams1[1]     = GlowIntensity;
    AppendQuad(Quad);
}

void InstrumentSurfaceCanvas::ConstructTextRun(
    float                       AnchorXMm,
    float                       BaselineYMm,
    std::string_view            Text,
    const TextRunSpecification& Style)
{
    if (Text.empty() || !FontSheet.QueryReady() || Style.CapHeightMm <= 0.25f)
    {
        return;
    }

    const float TotalWidthMm = FontSheet.MeasureTextWidthEm(Style.Typeface, Text, Style.TrackingEm) * Style.CapHeightMm;
    float CursorXMm = AnchorXMm;
    if (Style.Alignment == HorizontalTextAlignment::Center)
    {
        CursorXMm -= 0.5f * TotalWidthMm;
    }
    else if (Style.Alignment == HorizontalTextAlignment::Right)
    {
        CursorXMm -= TotalWidthMm;
    }

    const float SdfRange = FontSheet.QueryDistancePixelRange();
    for (std::size_t Idx = 0u; Idx < Text.size(); ++Idx)
    {
        const CharacterMetricEntry& Entry = FontSheet.InspectCharacter(Style.Typeface, Text[Idx]);
        if (Entry.VisualInk && Entry.WidthEm > 0.0f && Entry.HeightEm > 0.0f)
        {
            const float LeftMm   = CursorXMm + Entry.BearingLeftEm * Style.CapHeightMm;
            const float TopMm    = BaselineYMm + Entry.BearingTopEm * Style.CapHeightMm;
            const float RightMm  = LeftMm + Entry.WidthEm * Style.CapHeightMm;
            const float BottomMm = TopMm - Entry.HeightEm * Style.CapHeightMm;

            GpuInstrumentQuad64 Quad {};
            Quad.BoundsUv[0]         = LeftMm / WidthMillimeters;
            Quad.BoundsUv[1]         = BottomMm / HeightMillimeters;
            Quad.BoundsUv[2]         = RightMm / WidthMillimeters;
            Quad.BoundsUv[3]         = TopMm / HeightMillimeters;
            Quad.PackedColorsMeta[0] = Style.InkColor.PackRgba8();
            Quad.PackedColorsMeta[1] = Style.HaloColor.PackRgba8();
            Quad.PackedColorsMeta[2] = PackMetaWord(
                InstrumentShapeOrdinal::DistanceCharacter,
                Style.BlendMode,
                static_cast<uint8_t>(Style.Typeface));
            Quad.ShapeParams0[0]     = Entry.UvMinX;
            Quad.ShapeParams0[1]     = Entry.UvMinY;
            Quad.ShapeParams0[2]     = Entry.UvMaxX;
            Quad.ShapeParams0[3]     = Entry.UvMaxY;
            Quad.ShapeParams1[0]     = SdfRange;
            Quad.ShapeParams1[1]     = Style.WeightBias;
            Quad.ShapeParams1[2]     = Style.HaloWidthPx;
            Quad.ShapeParams1[3]     = Style.HaloOpacity;
            AppendQuad(Quad);
        }
        CursorXMm += (Entry.AdvanceEm + Style.TrackingEm) * Style.CapHeightMm;
    }
}

void InstrumentSurfaceCanvas::ConstructInteractiveButton(
    float            MinXMm,
    float            MinYMm,
    float            MaxXMm,
    float            MaxYMm,
    std::string_view PrimaryLabel,
    std::string_view SecondaryStatus,
    RgbaColor        AccentColor,
    bool             Selected,
    bool             Hovered,
    bool             ActivatedPulse)
{
    PanelStyleSpecification Panel {};
    if (ActivatedPulse)
    {
        Panel.FillColor      = { AccentColor.R * 0.52f + 0.14f, AccentColor.G * 0.52f + 0.14f, AccentColor.B * 0.52f + 0.16f, 0.98f };
        Panel.SecondaryColor = { 1.0f, 1.0f, 1.0f, 1.0f };
        Panel.GlowRadiusMm   = 3.0f;
        Panel.GlowIntensity  = 0.45f;
    }
    else if (Selected)
    {
        Panel.FillColor      = { AccentColor.R * 0.24f + 0.05f, AccentColor.G * 0.24f + 0.07f, AccentColor.B * 0.24f + 0.11f, 0.96f };
        Panel.SecondaryColor = AccentColor;
        Panel.GlowRadiusMm   = Hovered ? 2.4f : 1.4f;
        Panel.GlowIntensity  = Hovered ? 0.36f : 0.20f;
    }
    else if (Hovered)
    {
        Panel.FillColor      = { 0.11f, 0.15f, 0.22f, 0.96f };
        Panel.SecondaryColor = { AccentColor.R * 0.85f + 0.15f, AccentColor.G * 0.85f + 0.15f, AccentColor.B * 0.85f + 0.15f, 0.95f };
        Panel.GlowRadiusMm   = 2.0f;
        Panel.GlowIntensity  = 0.28f;
    }
    else
    {
        Panel.FillColor      = { 0.062f, 0.084f, 0.125f, 0.93f };
        Panel.SecondaryColor = { 0.19f, 0.26f, 0.36f, 0.88f };
    }
    Panel.CornerRadiusMm    = 4.2f;
    Panel.BorderThicknessMm = (Selected || Hovered) ? 1.05f : 0.65f;
    Panel.TopSheenStrength  = 0.18f;
    ConstructRoundedPanel(MinXMm, MinYMm, MaxXMm, MaxYMm, Panel);

    const float MidX   = 0.5f * (MinXMm + MaxXMm);
    const float Height = MaxYMm - MinYMm;

    if (SecondaryStatus.empty())
    {
        TextRunSpecification LabelSpec {};
        LabelSpec.Typeface    = InstrumentTypefaceSlot::UiSemiBold;
        LabelSpec.Alignment   = HorizontalTextAlignment::Center;
        LabelSpec.CapHeightMm = std::clamp(Height * 0.36f, 4.2f, 7.0f);
        LabelSpec.TrackingEm  = 0.04f;
        LabelSpec.InkColor    = Selected ? RgbaColor{ 0.98f, 0.99f, 1.0f, 1.0f } : RgbaColor{ 0.80f, 0.87f, 0.96f, 0.96f };
        ConstructTextRun(MidX, MinYMm + Height * 0.34f, PrimaryLabel, LabelSpec);
    }
    else
    {
        // Active accent bar along left edge
        PanelStyleSpecification AccentBar {};
        AccentBar.FillColor         = Selected ? AccentColor : RgbaColor{ 0.26f, 0.34f, 0.46f, 0.85f };
        AccentBar.SecondaryColor    = AccentBar.FillColor;
        AccentBar.CornerRadiusMm    = 1.2f;
        AccentBar.BorderThicknessMm = 0.0f;
        AccentBar.TopSheenStrength  = 0.0f;
        ConstructRoundedPanel(MinXMm + 2.6f, MinYMm + 3.2f, MinXMm + 4.8f, MaxYMm - 3.2f, AccentBar);

        TextRunSpecification TitleSpec {};
        TitleSpec.Typeface    = InstrumentTypefaceSlot::UiSemiBold;
        TitleSpec.Alignment   = HorizontalTextAlignment::Left;
        TitleSpec.CapHeightMm = std::clamp(Height * 0.24f, 3.8f, 5.4f);
        TitleSpec.TrackingEm  = 0.05f;
        TitleSpec.InkColor    = { 0.62f, 0.72f, 0.86f, 0.95f };
        ConstructTextRun(MinXMm + 7.6f, MaxYMm - Height * 0.38f, PrimaryLabel, TitleSpec);

        TextRunSpecification StatusSpec {};
        StatusSpec.Typeface    = InstrumentTypefaceSlot::DisplayBold;
        StatusSpec.Alignment   = HorizontalTextAlignment::Left;
        StatusSpec.CapHeightMm = std::clamp(Height * 0.31f, 4.8f, 6.8f);
        StatusSpec.TrackingEm  = 0.03f;
        StatusSpec.InkColor    = Selected ? AccentColor : RgbaColor{ 0.93f, 0.96f, 1.0f, 1.0f };
        ConstructTextRun(MinXMm + 7.6f, MinYMm + Height * 0.20f, SecondaryStatus, StatusSpec);
    }
}

void InstrumentSurfaceCanvas::ConstructStatusSign(
    float               MinXMm,
    float               MinYMm,
    float               MaxXMm,
    float               MaxYMm,
    std::string_view    SignText,
    RgbaColor           AccentColor,
    bool                Illuminated,
    InstrumentBlendMode BlendMode)
{
    const float Height = MaxYMm - MinYMm;
    PanelStyleSpecification Box {};
    Box.FillColor         = Illuminated
        ? RgbaColor{ AccentColor.R * 0.26f + 0.03f, AccentColor.G * 0.26f + 0.04f, AccentColor.B * 0.26f + 0.05f, 0.92f }
        : RgbaColor{ 0.05f, 0.07f, 0.10f, 0.65f };
    Box.SecondaryColor    = Illuminated ? AccentColor : RgbaColor{ 0.18f, 0.24f, 0.32f, 0.55f };
    Box.CornerRadiusMm    = 0.45f * Height;
    Box.BorderThicknessMm = Illuminated ? 0.85f : 0.50f;
    Box.TopSheenStrength  = 0.10f;
    Box.GlowRadiusMm      = Illuminated ? 1.6f : 0.0f;
    Box.GlowIntensity     = Illuminated ? 0.28f : 0.0f;
    Box.BlendMode         = BlendMode;
    ConstructRoundedPanel(MinXMm, MinYMm, MaxXMm, MaxYMm, Box);

    TextRunSpecification Txt {};
    Txt.Typeface    = InstrumentTypefaceSlot::DisplayBold;
    Txt.Alignment   = HorizontalTextAlignment::Center;
    Txt.CapHeightMm = std::clamp(Height * 0.48f, 3.4f, 6.8f);
    Txt.TrackingEm  = 0.05f;
    Txt.InkColor    = Illuminated ? AccentColor : RgbaColor{ 0.42f, 0.50f, 0.60f, 0.68f };
    Txt.BlendMode   = BlendMode;
    ConstructTextRun(0.5f * (MinXMm + MaxXMm), MinYMm + Height * 0.28f, SignText, Txt);
}

void InstrumentSurfaceCanvas::ConstructHorizonPitchLadder(
    float               CenterXMm,
    float               CenterYMm,
    float               SpanWidthMm,
    float               SpanHeightMm,
    float               PitchDegrees,
    float               RollDegrees,
    RgbaColor           HudColor,
    InstrumentBlendMode BlendMode)
{
    const float RollRad = -RollDegrees * Constants::DegToRadFloat;
    const float CosR    = std::cos(RollRad);
    const float SinR    = std::sin(RollRad);
    const float PitchOffsetMm = std::clamp(PitchDegrees * 1.15f, -0.35f * SpanHeightMm, 0.35f * SpanHeightMm);

    const auto EmitRotatedBar = [&](float LocalX0, float LocalY0, float LocalX1, float LocalY1, float RadiusMm, float AlphaScale)
    {
        const float X0 = CenterXMm + LocalX0 * CosR - (LocalY0 + PitchOffsetMm) * SinR;
        const float Y0 = CenterYMm + LocalX0 * SinR + (LocalY0 + PitchOffsetMm) * CosR;
        const float X1 = CenterXMm + LocalX1 * CosR - (LocalY1 + PitchOffsetMm) * SinR;
        const float Y1 = CenterYMm + LocalX1 * SinR + (LocalY1 + PitchOffsetMm) * CosR;
        const RgbaColor Col = HudColor.ScaleOpacity(AlphaScale);
        ConstructTaperedCapsule(X0, Y0, X1, Y1, RadiusMm, RadiusMm, Col, Col, 1.4f, 0.25f, BlendMode);
    };

    const float HalfW = 0.5f * SpanWidthMm;
    const float GapW  = 0.16f * SpanWidthMm;
    // Main horizon split bars + inward wing ticks
    EmitRotatedBar(-HalfW, 0.0f, -GapW, 0.0f, 0.55f, 0.92f);
    EmitRotatedBar( GapW,  0.0f,  HalfW, 0.0f, 0.55f, 0.92f);
    EmitRotatedBar(-GapW,  0.0f, -GapW, -3.2f, 0.50f, 0.92f);
    EmitRotatedBar( GapW,  0.0f,  GapW, -3.2f, 0.50f, 0.92f);

    // Upper/lower pitch reference rungs
    EmitRotatedBar(-0.28f * SpanWidthMm,  10.5f, -0.11f * SpanWidthMm,  10.5f, 0.38f, 0.58f);
    EmitRotatedBar( 0.11f * SpanWidthMm,  10.5f,  0.28f * SpanWidthMm,  10.5f, 0.38f, 0.58f);
    EmitRotatedBar(-0.24f * SpanWidthMm, -10.5f, -0.11f * SpanWidthMm, -10.5f, 0.38f, 0.58f);
    EmitRotatedBar( 0.11f * SpanWidthMm, -10.5f,  0.24f * SpanWidthMm, -10.5f, 0.38f, 0.58f);
}

void InstrumentSurfaceCanvas::ConstructTacticalVehicleScope(
    float                          MinXMm,
    float                          MinYMm,
    float                          MaxXMm,
    float                          MaxYMm,
    const VehicleTelemetryReading& Telemetry,
    float                          ScopeRangeMeters,
    double                         ElapsedSeconds)
{
    PanelStyleSpecification ScopeBg {};
    ScopeBg.FillColor         = { 0.028f, 0.044f, 0.072f, 0.97f };
    ScopeBg.SecondaryColor    = { 0.12f, 0.58f, 0.86f, 0.88f };
    ScopeBg.CornerRadiusMm    = 6.0f;
    ScopeBg.BorderThicknessMm = 0.90f;
    ScopeBg.TopSheenStrength  = 0.10f;
    ScopeBg.MicroGridPitchMm  = 9.5f;
    ScopeBg.MicroGridOpacity  = 0.24f;
    ConstructRoundedPanel(MinXMm, MinYMm, MaxXMm, MaxYMm, ScopeBg);

    const float CenterX = 0.5f * (MinXMm + MaxXMm);
    const float CenterY = 0.5f * (MinYMm + MaxYMm) - 2.0f;
    const float Radius  = 0.44f * std::min(MaxXMm - MinXMm, MaxYMm - MinYMm);

    // Concentric radar range rings + crosshair
    ConstructVectorSymbol(
        VectorSymbolOrdinal::ReticleCrosshair,
        CenterX,
        CenterY,
        Radius,
        Telemetry.VehicleYawDegrees * Constants::DegToRadFloat,
        0.55f,
        { 0.16f, 0.56f, 0.82f, 0.55f },
        { 0.20f, 0.85f, 1.00f, 0.30f },
        1.2f,
        0.18f);

    // Animated radar sweep arc
    {
        RadialArcSpecification Sweep {};
        Sweep.CenterXMm     = CenterX;
        Sweep.CenterYMm     = CenterY;
        Sweep.MeanRadiusMm  = Radius * 0.96f;
        Sweep.ThicknessMm   = 1.8f;
        Sweep.StartAngleRad = static_cast<float>(std::fmod(ElapsedSeconds * 2.1, Constants::Tau));
        Sweep.SweepAngleRad = 0.95f;
        Sweep.StartColor    = { 0.10f, 0.82f, 1.00f, 0.05f };
        Sweep.EndColor      = { 0.22f, 0.95f, 1.00f, 0.78f };
        Sweep.GlowRadiusMm  = 2.2f;
        Sweep.GlowIntensity = 0.35f;
        ConstructRadialArc(Sweep);
    }

    // Dynamic trajectory prediction & slip heading vector
    const float SteerAngleRad = -Telemetry.SteeringNormalized * 0.52f;
    const float SpeedNorm     = std::clamp(Telemetry.SpeedKph / 180.0f, 0.08f, 1.0f);
    const float VecLen        = Radius * (0.34f + 0.56f * SpeedNorm);
    const float HeadingRad    = Constants::HalfPiFloat + SteerAngleRad * 0.65f;
    ConstructTaperedCapsule(
        CenterX,
        CenterY + 6.0f,
        CenterX + std::cos(HeadingRad) * VecLen,
        CenterY + std::sin(HeadingRad) * VecLen,
        1.4f,
        0.55f,
        { 0.16f, 0.90f, 1.00f, 0.88f },
        { 0.22f, 1.00f, 0.66f, 0.96f },
        2.2f,
        0.38f);

    // 4-Corner Tyre Thermal + Slip Status Pads around vehicle silhouette
    const float HalfTrackMm = Radius * 0.24f;
    const float HalfBaseMm  = Radius * 0.34f;
    const std::array<std::pair<float, float>, 4u> WheelOffsets {{
        { -HalfTrackMm,  HalfBaseMm }, // FL
        {  HalfTrackMm,  HalfBaseMm }, // FR
        { -HalfTrackMm, -HalfBaseMm }, // RL
        {  HalfTrackMm, -HalfBaseMm }, // RR
    }};
    for (uint32_t W = 0u; W < 4u; ++W)
    {
        const float Slip  = std::clamp(Telemetry.WheelSlipNormalized[W], 0.0f, 1.0f);
        const float TempN = std::clamp((Telemetry.TyreTemperatureCelsius[W] - 45.0f) / 75.0f, 0.0f, 1.0f);
        const RgbaColor WheelCol {
            std::clamp(0.16f + 0.84f * std::max(Slip, TempN), 0.0f, 1.0f),
            std::clamp(0.88f - 0.55f * Slip, 0.18f, 1.0f),
            std::clamp(0.96f - 0.82f * std::max(Slip, TempN), 0.12f, 1.0f),
            0.95f
        };
        const float Wx = CenterX + WheelOffsets[W].first;
        const float Wy = CenterY + WheelOffsets[W].second;
        const float WheelYaw = (W < 2u) ? (Constants::HalfPiFloat + SteerAngleRad) : Constants::HalfPiFloat;
        const float Dx = std::cos(WheelYaw) * 3.4f;
        const float Dy = std::sin(WheelYaw) * 3.4f;
        ConstructTaperedCapsule(Wx - Dx, Wy - Dy, Wx + Dx, Wy + Dy, 1.85f, 1.85f, WheelCol, WheelCol, 1.8f + 2.2f * Slip, 0.30f + 0.40f * Slip);
    }

    // Sculpted Top-Down GT Vehicle Vector Silhouette
    ConstructVectorSymbol(
        VectorSymbolOrdinal::TopDownVehicle,
        CenterX,
        CenterY,
        Radius * 0.42f,
        0.0f,
        0.95f,
        { 0.86f, 0.94f, 1.00f, 0.96f },
        { 0.14f, 0.52f, 0.82f, 0.36f },
        2.0f,
        0.28f);

    // Scope Header & Range Readout
    char ScopeHeader[64] {};
    std::snprintf(ScopeHeader, sizeof(ScopeHeader), "TACTICAL VECTOR SCOPE  %.0fM", ScopeRangeMeters);
    TextRunSpecification Hdr {};
    Hdr.Typeface    = InstrumentTypefaceSlot::UiSemiBold;
    Hdr.Alignment   = HorizontalTextAlignment::Left;
    Hdr.CapHeightMm = 4.2f;
    Hdr.TrackingEm  = 0.06f;
    Hdr.InkColor    = { 0.56f, 0.82f, 0.98f, 0.92f };
    ConstructTextRun(MinXMm + 5.5f, MaxYMm - 7.5f, ScopeHeader, Hdr);

    char YawLabel[48] {};
    std::snprintf(YawLabel, sizeof(YawLabel), "HDG %03.0f DEG", std::fmod(Telemetry.VehicleYawDegrees + 360.0f, 360.0f));
    Hdr.Alignment = HorizontalTextAlignment::Right;
    Hdr.Typeface  = InstrumentTypefaceSlot::TabularMono;
    ConstructTextRun(MaxXMm - 5.5f, MaxYMm - 7.5f, YawLabel, Hdr);
}

} // namespace Frontier::GeometricRaster::VehicleInstrument
