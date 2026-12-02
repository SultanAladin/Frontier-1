/*============================================================================================================================================
                                                   REUSABLECLUSTERWIDGETS.CPP
============================================================================================================================================*/
// 🧩 Implementation of modular reusable C++20 automotive gauge, dial, ribbon, gear, status & telemetry UI widgets

#include "Engine/Components/Instrumentation/ReusableClusterWidgets.h"

#include <algorithm>
#include <cmath>
#include <cstdio>

namespace Frontier::Components::Instrumentation
{

namespace
{

constexpr float PiConst  = 3.14159265359f;
constexpr float DegToRad = PiConst / 180.0f;

} // namespace

const char* ReusableClusterWidgets::ResolveDriveProfileTitle(VehicleDriveProfile Profile) noexcept
{
    switch (Profile)
    {
        case VehicleDriveProfile::Comfort: return "COMFORT";
        case VehicleDriveProfile::Sport:   return "SPORT";
        case VehicleDriveProfile::Track:   return "TRACK";
        case VehicleDriveProfile::Drift:   return "DRIFT";
        default:                           return "SPORT";
    }
}

void ReusableClusterWidgets::FormatTransmissionGearLabel(int32_t ActiveGear, char OutLabel[8]) noexcept
{
    if (ActiveGear < 0)
    {
        std::snprintf(OutLabel, 8u, "R");
    }
    else if (ActiveGear == 0)
    {
        std::snprintf(OutLabel, 8u, "N");
    }
    else
    {
        std::snprintf(OutLabel, 8u, "%d", std::clamp(ActiveGear, 1, 99));
    }
}

std::string ReusableClusterWidgets::ConvertDigitsToChiseledCodes(std::string_view AsciiDigits)
{
    std::string Out {};
    Out.reserve(AsciiDigits.size());
    for (char Ch : AsciiDigits)
    {
        if (Ch >= '0' && Ch <= '9')
        {
            Out.push_back(static_cast<char>(16 + (Ch - '0')));
        }
        else if (Ch == 'R')
        {
            Out.push_back(static_cast<char>(26));
        }
        else if (Ch == 'N')
        {
            Out.push_back(static_cast<char>(27));
        }
        else
        {
            Out.push_back(Ch);
        }
    }
    return Out;
}

void ReusableClusterWidgets::AppendFuelDispenserIcon(
    InstrumentPrimitiveBuffer& Buffer,
    float                      CenterX,
    float                      CenterY,
    float                      ScaleFactor,
    const RgbaColor&           ForegroundTint,
    const RgbaColor&           CutoutTint,
    bool                       EnableLeftDoorArrow)
{
    if (EnableLeftDoorArrow)
    {
        ModularGaugeComponents::AppendChevronSignal(
            Buffer, CenterX - 15.5f * ScaleFactor, CenterY + 1.0f * ScaleFactor,
            4.2f * ScaleFactor, 1.5f * ScaleFactor, 2.8f * ScaleFactor, PiConst, 0.0f, ForegroundTint);
    }

    PanelBoxParameters Body {};
    Body.CenterX        = CenterX;
    Body.CenterY        = CenterY;
    Body.WidthPx        = 15.0f * ScaleFactor;
    Body.HeightPx       = 22.0f * ScaleFactor;
    Body.CornerRadiusPx = 2.4f * ScaleFactor;
    Body.PrimaryColor   = ForegroundTint;
    Body.SecondaryColor = ForegroundTint;
    ModularGaugeComponents::AppendRoundedPanel(Buffer, Body);

    PanelBoxParameters Win {};
    Win.CenterX        = CenterX;
    Win.CenterY        = CenterY - 5.2f * ScaleFactor;
    Win.WidthPx        = 10.2f * ScaleFactor;
    Win.HeightPx       = 6.6f * ScaleFactor;
    Win.CornerRadiusPx = 1.2f * ScaleFactor;
    Win.PrimaryColor   = CutoutTint;
    Win.SecondaryColor = CutoutTint;
    ModularGaugeComponents::AppendRoundedPanel(Buffer, Win);

    PanelBoxParameters Plinth {};
    Plinth.CenterX        = CenterX;
    Plinth.CenterY        = CenterY + 11.6f * ScaleFactor;
    Plinth.WidthPx        = 19.0f * ScaleFactor;
    Plinth.HeightPx       = 2.6f * ScaleFactor;
    Plinth.CornerRadiusPx = 1.0f * ScaleFactor;
    Plinth.PrimaryColor   = ForegroundTint;
    Plinth.SecondaryColor = ForegroundTint;
    ModularGaugeComponents::AppendRoundedPanel(Buffer, Plinth);

    ModularGaugeComponents::AppendQuadraticBezier(
        Buffer,
        CenterX + 7.2f * ScaleFactor, CenterY - 1.5f * ScaleFactor,
        CenterX + 14.5f * ScaleFactor, CenterY + 8.5f * ScaleFactor,
        CenterX + 12.2f * ScaleFactor, CenterY - 6.5f * ScaleFactor,
        1.15f * ScaleFactor, ForegroundTint, ForegroundTint);
    ModularGaugeComponents::AppendOrientedBar(
        Buffer,
        CenterX + 12.2f * ScaleFactor, CenterY - 6.5f * ScaleFactor,
        CenterX + 9.2f * ScaleFactor, CenterY - 10.2f * ScaleFactor,
        2.1f * ScaleFactor, ForegroundTint, 0.8f * ScaleFactor);
}

void ReusableClusterWidgets::AppendCoolantThermometerIcon(
    InstrumentPrimitiveBuffer& Buffer,
    float                      CenterX,
    float                      CenterY,
    float                      ScaleFactor,
    const RgbaColor&           ForegroundTint)
{
    ModularGaugeComponents::AppendOrientedBar(
        Buffer, CenterX, CenterY - 11.5f * ScaleFactor, CenterX, CenterY + 2.5f * ScaleFactor,
        2.6f * ScaleFactor, ForegroundTint, 1.2f * ScaleFactor);

    PanelBoxParameters Bulb {};
    Bulb.CenterX        = CenterX;
    Bulb.CenterY        = CenterY + 3.2f * ScaleFactor;
    Bulb.WidthPx        = 6.4f * ScaleFactor;
    Bulb.HeightPx       = 6.4f * ScaleFactor;
    Bulb.CornerRadiusPx = 3.2f * ScaleFactor;
    Bulb.PrimaryColor   = ForegroundTint;
    Bulb.SecondaryColor = ForegroundTint;
    ModularGaugeComponents::AppendRoundedPanel(Buffer, Bulb);

    for (int TickIdx = 0; TickIdx < 3; ++TickIdx)
    {
        const float Ty = CenterY - (9.5f - static_cast<float>(TickIdx) * 3.8f) * ScaleFactor;
        ModularGaugeComponents::AppendOrientedBar(
            Buffer, CenterX + 1.2f * ScaleFactor, Ty, CenterX + 5.8f * ScaleFactor, Ty,
            1.6f * ScaleFactor, ForegroundTint, 0.6f * ScaleFactor);
    }

    for (int WaveRow = 0; WaveRow < 2; ++WaveRow)
    {
        const float Wy = CenterY + (7.8f + static_cast<float>(WaveRow) * 4.2f) * ScaleFactor;
        ModularGaugeComponents::AppendQuadraticBezier(
            Buffer, CenterX - 11.5f * ScaleFactor, Wy, CenterX - 5.8f * ScaleFactor, Wy - 2.4f * ScaleFactor, CenterX, Wy,
            1.05f * ScaleFactor, ForegroundTint, ForegroundTint);
        ModularGaugeComponents::AppendQuadraticBezier(
            Buffer, CenterX, Wy, CenterX + 5.8f * ScaleFactor, Wy + 2.4f * ScaleFactor, CenterX + 11.5f * ScaleFactor, Wy,
            1.05f * ScaleFactor, ForegroundTint, ForegroundTint);
    }
}

void ReusableClusterWidgets::AppendSegmentedLevelBar(
    InstrumentPrimitiveBuffer&         Buffer,
    const SegmentedLevelBarDescriptor& Descriptor)
{
    const float ClampedFill = std::clamp(Descriptor.NormalizedFill01, 0.0f, 1.0f);
    for (uint32_t SegIdx = 0u; SegIdx < Descriptor.SegmentCount; ++SegIdx)
    {
        const float SegCx = Descriptor.OriginX + static_cast<float>(SegIdx) * Descriptor.SegmentPitchPx;
        const bool  Lit   = (ClampedFill * static_cast<float>(Descriptor.SegmentCount) > static_cast<float>(SegIdx) + 0.15f);
        PanelBoxParameters Seg {};
        Seg.CenterX        = SegCx;
        Seg.CenterY        = Descriptor.CenterY;
        Seg.WidthPx        = Descriptor.SegmentWidthPx;
        Seg.HeightPx       = Descriptor.SegmentHeightPx;
        Seg.CornerRadiusPx = 1.0f;
        Seg.PrimaryColor   = Lit ? Descriptor.ActiveTint : Descriptor.InactiveTint;
        Seg.SecondaryColor = Seg.PrimaryColor;
        ModularGaugeComponents::AppendRoundedPanel(Buffer, Seg);
    }

    const float UnderlineY = Descriptor.CenterY + Descriptor.UnderlineOffsetY;
    if (Descriptor.EnableLeftUnderline)
    {
        ModularGaugeComponents::AppendOrientedBar(
            Buffer, Descriptor.LeftUnderlineStartX, UnderlineY, Descriptor.LeftUnderlineEndX, UnderlineY,
            3.2f, Descriptor.LeftUnderlineTint, 0.8f);
    }
    if (Descriptor.EnableRightUnderline)
    {
        ModularGaugeComponents::AppendOrientedBar(
            Buffer, Descriptor.RightUnderlineStartX, UnderlineY, Descriptor.RightUnderlineEndX, UnderlineY,
            3.2f, Descriptor.RightUnderlineTint, 0.8f);
    }
}

void ReusableClusterWidgets::AppendCurvedFlankGauge(
    InstrumentPrimitiveBuffer&        Buffer,
    const CurvedFlankGaugeDescriptor& Descriptor)
{
    const float SpanRad = Descriptor.BottomAngleRad - Descriptor.TopAngleRad;

    RadialArcParameters Track {};
    Track.CenterX          = Descriptor.ArcCenterX;
    Track.CenterY          = Descriptor.ArcCenterY;
    Track.InnerRadiusPx    = Descriptor.ArcRadiusPx - 1.5f;
    Track.OuterRadiusPx    = Descriptor.ArcRadiusPx + 1.5f;
    Track.StartAngleRad    = Descriptor.TopAngleRad;
    Track.SweepAngleRad    = SpanRad;
    Track.RoundCapsEnabled = false;
    Track.StartColor       = Descriptor.TrackTint;
    Track.EndColor         = Descriptor.TrackTint;
    ModularGaugeComponents::AppendRadialArc(Buffer, Track);

    for (float EndRad : { Descriptor.TopAngleRad, Descriptor.BottomAngleRad })
    {
        const float Ex = Descriptor.ArcCenterX + std::cos(EndRad) * Descriptor.ArcRadiusPx;
        const float Ey = Descriptor.ArcCenterY + std::sin(EndRad) * Descriptor.ArcRadiusPx;
        ModularGaugeComponents::AppendOrientedBar(
            Buffer, Ex + Descriptor.TickLeftOffsetPx, Ey, Ex + Descriptor.TickRightOffsetPx, Ey,
            2.0f, Descriptor.TrackTint, 0.6f);
    }

    if (!Descriptor.SuppressNearZero || Descriptor.NormalizedFill01 > 0.01f)
    {
        RadialArcParameters Fill {};
        Fill.CenterX          = Descriptor.ArcCenterX;
        Fill.CenterY          = Descriptor.ArcCenterY;
        Fill.InnerRadiusPx    = Descriptor.ArcRadiusPx - Descriptor.FillHalfWidthPx;
        Fill.OuterRadiusPx    = Descriptor.ArcRadiusPx + Descriptor.FillHalfWidthPx;
        Fill.StartAngleRad    = Descriptor.BottomAngleRad;
        Fill.SweepAngleRad    = -SpanRad * Descriptor.NormalizedFill01;
        Fill.HaloRadiusPx     = Descriptor.FillGlareRadiusPx;
        Fill.RoundCapsEnabled = false;
        Fill.StartColor       = Descriptor.ActiveFillTint;
        Fill.EndColor         = Descriptor.ActiveFillTint;
        ModularGaugeComponents::AppendRadialArc(Buffer, Fill);
    }
}

void ReusableClusterWidgets::AppendCurvedSegmentArc(
    InstrumentPrimitiveBuffer&        Buffer,
    const CurvedSegmentArcDescriptor& Descriptor)
{
    const float ClampedRatio = std::clamp(Descriptor.NormalizedFill01, 0.0f, 1.0f);
    for (uint32_t Seg = 0u; Seg < Descriptor.SegmentCount; ++Seg)
    {
        const float AngleRad = (Descriptor.OriginAngleDeg + static_cast<float>(Seg) * Descriptor.StepAngleDeg) * DegToRad;
        const bool  Lit      = (ClampedRatio * static_cast<float>(Descriptor.SegmentCount) > static_cast<float>(Seg) + 0.15f);
        RadialArcParameters SegArc {};
        SegArc.CenterX          = Descriptor.CenterX;
        SegArc.CenterY          = Descriptor.CenterY;
        SegArc.InnerRadiusPx    = Descriptor.InnerRadiusPx;
        SegArc.OuterRadiusPx    = Descriptor.OuterRadiusPx;
        SegArc.StartAngleRad    = AngleRad;
        SegArc.SweepAngleRad    = Descriptor.SegmentSweepDeg * DegToRad;
        SegArc.HaloRadiusPx     = Lit ? 4.0f : 0.0f;
        SegArc.RoundCapsEnabled = false;
        SegArc.StartColor       = Lit ? Descriptor.ActiveTint : Descriptor.InactiveTint;
        SegArc.EndColor         = SegArc.StartColor;
        ModularGaugeComponents::AppendRadialArc(Buffer, SegArc);
    }
}

void ReusableClusterWidgets::AppendAdjacentGearRow(
    InstrumentPrimitiveBuffer&     Buffer,
    const ProceduralTypefaceSheet& Typeface,
    int32_t                        ActiveGear,
    float                          CenterX,
    float                          CenterY,
    const RgbaColor&               ActiveTint,
    const RgbaColor&               AdjacentTint)
{
    char PrevGearStr[8] = "";
    char CurGearStr[8]  = "";
    char NextGearStr[8] = "";
    FormatTransmissionGearLabel(ActiveGear, CurGearStr);
    if (ActiveGear == 0)
    {
        std::snprintf(PrevGearStr, sizeof(PrevGearStr), "R");
        std::snprintf(NextGearStr, sizeof(NextGearStr), "1");
    }
    else if (ActiveGear < 0)
    {
        std::snprintf(NextGearStr, sizeof(NextGearStr), "N");
    }
    else
    {
        FormatTransmissionGearLabel(ActiveGear - 1, PrevGearStr);
        if (ActiveGear < 8)
        {
            FormatTransmissionGearLabel(ActiveGear + 1, NextGearStr);
        }
    }

    if (PrevGearStr[0] != '\0')
    {
        ModularGaugeComponents::AppendCharacterRun(
            Buffer, Typeface, PrevGearStr, CenterX - 38.0f, CenterY + 2.0f, 18.0f,
            AdjacentTint, TextHorizontalAlign::Center, 0.0f, 0.0f, 0.0f, {}, 0.72f);
    }
    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, CurGearStr, CenterX, CenterY, 34.0f,
        ActiveTint, TextHorizontalAlign::Center, 0.0f, 0.04f, 0.0f, {}, 0.72f);
    if (NextGearStr[0] != '\0')
    {
        ModularGaugeComponents::AppendCharacterRun(
            Buffer, Typeface, NextGearStr, CenterX + 38.0f, CenterY + 2.0f, 18.0f,
            AdjacentTint, TextHorizontalAlign::Center, 0.0f, 0.0f, 0.0f, {}, 0.72f);
    }
}

void ReusableClusterWidgets::AppendConcentricSportDial(
    InstrumentPrimitiveBuffer&           Buffer,
    const ProceduralTypefaceSheet&       Typeface,
    const ConcentricSportDialDescriptor& Descriptor)
{
    const float DialCx = Descriptor.CenterX;
    const float DialCy = Descriptor.CenterY;

    PanelBoxParameters DialGlow {};
    DialGlow.CenterX        = DialCx;
    DialGlow.CenterY        = DialCy;
    DialGlow.WidthPx        = 464.0f;
    DialGlow.HeightPx       = 464.0f;
    DialGlow.CornerRadiusPx = 232.0f;
    DialGlow.Gradient       = BoxGradientDirection::RadialCenter;
    DialGlow.PrimaryColor   = { 0.125f, 0.155f, 0.192f, 0.65f };
    DialGlow.SecondaryColor = { 0.050f, 0.058f, 0.072f, 0.0f };
    ModularGaugeComponents::AppendRoundedPanel(Buffer, DialGlow);

    RadialArcParameters OuterHairline {};
    OuterHairline.CenterX          = DialCx;
    OuterHairline.CenterY          = DialCy;
    OuterHairline.InnerRadiusPx    = 216.0f;
    OuterHairline.OuterRadiusPx    = 218.0f;
    OuterHairline.StartAngleRad    = 142.0f * DegToRad;
    OuterHairline.SweepAngleRad    = 256.0f * DegToRad;
    OuterHairline.RoundCapsEnabled = false;
    OuterHairline.StartColor       = { 0.25f, 0.31f, 0.38f, 0.80f };
    OuterHairline.EndColor         = { 0.25f, 0.31f, 0.38f, 0.80f };
    ModularGaugeComponents::AppendRadialArc(Buffer, OuterHairline);

    for (float EndDeg : { 142.0f, 398.0f })
    {
        const float Rad = EndDeg * DegToRad;
        ModularGaugeComponents::AppendOrientedBar(
            Buffer,
            DialCx + std::cos(Rad) * 209.0f, DialCy + std::sin(Rad) * 209.0f,
            DialCx + std::cos(Rad) * 218.0f, DialCy + std::sin(Rad) * 218.0f,
            1.6f, { 0.27f, 0.34f, 0.41f, 0.82f }, 0.6f);
    }

    PanelBoxParameters InnerDisc {};
    InnerDisc.CenterX           = DialCx;
    InnerDisc.CenterY           = DialCy;
    InnerDisc.WidthPx           = 372.0f;
    InnerDisc.HeightPx          = 372.0f;
    InnerDisc.CornerRadiusPx    = 186.0f;
    InnerDisc.BorderThicknessPx = 1.6f;
    InnerDisc.Gradient          = BoxGradientDirection::RadialCenter;
    InnerDisc.PrimaryColor      = { 0.094f, 0.114f, 0.142f, 0.96f };
    InnerDisc.SecondaryColor    = { 0.15f, 0.19f, 0.24f, 0.72f };
    ModularGaugeComponents::AppendRoundedPanel(Buffer, InnerDisc);

    const RgbaColor SlateRingColor { 0.45f, 0.55f, 0.63f, 0.95f };
    RadialArcParameters MainTrack {};
    MainTrack.CenterX          = DialCx;
    MainTrack.CenterY          = DialCy;
    MainTrack.InnerRadiusPx    = 168.5f;
    MainTrack.OuterRadiusPx    = 172.5f;
    MainTrack.StartAngleRad    = 136.0f * DegToRad;
    MainTrack.SweepAngleRad    = 268.0f * DegToRad;
    MainTrack.RoundCapsEnabled = false;
    MainTrack.StartColor       = SlateRingColor;
    MainTrack.EndColor         = SlateRingColor;
    ModularGaugeComponents::AppendRadialArc(Buffer, MainTrack);

    for (float EndDeg : { 136.0f, 404.0f })
    {
        const float Rad = EndDeg * DegToRad;
        ModularGaugeComponents::AppendOrientedBar(
            Buffer,
            DialCx + std::cos(Rad) * 158.0f, DialCy + std::sin(Rad) * 158.0f,
            DialCx + std::cos(Rad) * 172.5f, DialCy + std::sin(Rad) * 172.5f,
            2.4f, SlateRingColor, 0.8f);
    }

    RadialArcParameters IdleSectorPad {};
    IdleSectorPad.CenterX          = DialCx;
    IdleSectorPad.CenterY          = DialCy;
    IdleSectorPad.InnerRadiusPx    = 175.0f;
    IdleSectorPad.OuterRadiusPx    = 194.0f;
    IdleSectorPad.StartAngleRad    = 114.0f * DegToRad;
    IdleSectorPad.SweepAngleRad    = 21.0f * DegToRad;
    IdleSectorPad.RoundCapsEnabled = false;
    IdleSectorPad.StartColor       = { 0.45f, 0.54f, 0.62f, 0.92f };
    IdleSectorPad.EndColor         = { 0.49f, 0.58f, 0.66f, 0.95f };
    ModularGaugeComponents::AppendRadialArc(Buffer, IdleSectorPad);

    const float MaxRpm         = std::max(1000.0f, Descriptor.MaximumRpm);
    const float RpmEffective   = std::clamp((Descriptor.SmoothedRpm - 750.0f) / std::max(MaxRpm - 750.0f, 1000.0f), 0.0f, 1.0f);
    const float StartNeedleRad = 135.5f * DegToRad;
    const float SweepSpanRad   = 268.5f * DegToRad;
    const float NeedleRad      = StartNeedleRad + SweepSpanRad * RpmEffective;
    const RgbaColor SportCoral = Descriptor.AccentTint;

    if (RpmEffective > 0.012f)
    {
        RadialArcParameters ActiveArc {};
        ActiveArc.CenterX          = DialCx;
        ActiveArc.CenterY          = DialCy;
        ActiveArc.InnerRadiusPx    = 166.5f;
        ActiveArc.OuterRadiusPx    = 174.0f;
        ActiveArc.StartAngleRad    = StartNeedleRad;
        ActiveArc.SweepAngleRad    = SweepSpanRad * RpmEffective;
        ActiveArc.HaloRadiusPx     = 6.0f;
        ActiveArc.RoundCapsEnabled = false;
        ActiveArc.StartColor       = { 0.56f, 0.72f, 0.86f, 0.92f };
        ActiveArc.EndColor         = SportCoral;
        ModularGaugeComponents::AppendRadialArc(Buffer, ActiveArc);
    }

    PanelBoxParameters TopPip {};
    TopPip.CenterX        = DialCx;
    TopPip.CenterY        = DialCy - 157.0f;
    TopPip.WidthPx        = 4.2f;
    TopPip.HeightPx       = 4.2f;
    TopPip.CornerRadiusPx = 2.1f;
    TopPip.PrimaryColor   = SportCoral;
    TopPip.SecondaryColor = SportCoral;
    ModularGaugeComponents::AppendRoundedPanel(Buffer, TopPip);

    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, ResolveDriveProfileTitle(Descriptor.DriveProfile),
        DialCx, DialCy - 134.0f, 21.0f, SportCoral,
        TextHorizontalAlign::Center, 1.0f, 0.03f, 0.28f, SportCoral, 0.72f);

    const RgbaColor BracketTint { 0.22f, 0.27f, 0.33f, 0.88f };
    ModularGaugeComponents::AppendOrientedBar(Buffer, DialCx - 58.0f, DialCy - 86.0f, DialCx + 58.0f, DialCy - 86.0f, 1.5f, BracketTint, 0.5f);
    ModularGaugeComponents::AppendOrientedBar(Buffer, DialCx - 58.0f, DialCy - 86.0f, DialCx - 58.0f, DialCy - 79.0f, 1.5f, BracketTint, 0.5f);
    ModularGaugeComponents::AppendOrientedBar(Buffer, DialCx + 58.0f, DialCy - 86.0f, DialCx + 58.0f, DialCy - 79.0f, 1.5f, BracketTint, 0.5f);

    ModularGaugeComponents::AppendOrientedBar(Buffer, DialCx - 58.0f, DialCy + 70.0f, DialCx + 58.0f, DialCy + 70.0f, 1.5f, BracketTint, 0.5f);
    ModularGaugeComponents::AppendOrientedBar(Buffer, DialCx - 58.0f, DialCy + 63.0f, DialCx - 58.0f, DialCy + 70.0f, 1.5f, BracketTint, 0.5f);
    ModularGaugeComponents::AppendOrientedBar(Buffer, DialCx + 58.0f, DialCy + 63.0f, DialCx + 58.0f, DialCy + 70.0f, 1.5f, BracketTint, 0.5f);

    ModularGaugeComponents::AppendOrientedBar(Buffer, DialCx - 142.0f, DialCy - 2.0f, DialCx - 86.0f, DialCy - 2.0f, 1.5f, BracketTint, 0.5f);
    ModularGaugeComponents::AppendOrientedBar(Buffer, DialCx + 86.0f, DialCy - 2.0f, DialCx + 142.0f, DialCy - 2.0f, 1.5f, BracketTint, 0.5f);

    char SpeedText[16] {};
    std::snprintf(SpeedText, sizeof(SpeedText), "%d", std::max(0, static_cast<int>(std::lround(Descriptor.SmoothedSpeedKph))));
    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, SpeedText,
        DialCx, DialCy - 16.0f, 96.0f, { 0.98f, 0.99f, 1.0f, 1.0f },
        TextHorizontalAlign::Center, 1.5f, 0.038f, 0.16f, { 0.75f, 0.86f, 0.98f, 0.5f }, 0.66f);
    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, "km/h",
        DialCx, DialCy + 46.0f, 17.5f, { 0.84f, 0.88f, 0.93f, 0.94f },
        TextHorizontalAlign::Center, 1.8f, 0.0f, 0.0f, {}, 0.82f);

    AppendAdjacentGearRow(
        Buffer, Typeface, Descriptor.ActiveGear, DialCx, DialCy + 143.0f,
        { 0.98f, 0.99f, 1.0f, 1.0f }, { 0.34f, 0.40f, 0.47f, 0.88f });

    TaperedNeedleParameters Needle {};
    Needle.CenterX          = DialCx;
    Needle.CenterY          = DialCy;
    Needle.AngleRadians     = NeedleRad;
    Needle.InnerStartRadius = 130.0f;
    Needle.TipRadius        = 205.0f;
    Needle.RootHalfWidthPx  = 3.4f;
    Needle.TipHalfWidthPx   = 2.2f;
    Needle.BossRadiusPx     = 0.0f;
    Needle.NeedleColor      = SportCoral;
    Needle.TrailColor       = { SportCoral.Red, SportCoral.Green, SportCoral.Blue, 0.28f };
    ModularGaugeComponents::AppendTaperedNeedle(Buffer, Needle);
}

void ReusableClusterWidgets::AppendLateralLoadTarget(
    InstrumentPrimitiveBuffer&         Buffer,
    const ProceduralTypefaceSheet&     Typeface,
    const LateralLoadTargetDescriptor& Descriptor)
{
    const float GCenterX = Descriptor.CenterX;
    const float GCenterY = Descriptor.CenterY;
    const float OuterGR  = Descriptor.OuterRadiusPx;
    const RgbaColor SportCoral = Descriptor.AccentTint;

    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, "G METER",
        Descriptor.TitleAnchorX, Descriptor.TitleCenterY, 27.0f, { 0.96f, 0.98f, 1.0f, 1.0f },
        TextHorizontalAlign::Left, 2.2f, 0.025f, 0.0f, {}, 0.75f);

    for (float RingR : { OuterGR, OuterGR * 0.67f, OuterGR * 0.34f })
    {
        RadialArcParameters WebRing {};
        WebRing.CenterX          = GCenterX;
        WebRing.CenterY          = GCenterY;
        WebRing.InnerRadiusPx    = RingR - 0.7f;
        WebRing.OuterRadiusPx    = RingR + 0.7f;
        WebRing.StartAngleRad    = 0.0f;
        WebRing.SweepAngleRad    = 6.2830f;
        WebRing.RoundCapsEnabled = true;
        WebRing.StartColor       = { 0.18f, 0.22f, 0.27f, 0.88f };
        WebRing.EndColor         = WebRing.StartColor;
        ModularGaugeComponents::AppendRadialArc(Buffer, WebRing);
    }

    const RgbaColor AxisColor { 0.32f, 0.38f, 0.45f, 0.88f };
    ModularGaugeComponents::AppendOrientedBar(Buffer, GCenterX - OuterGR - 12.0f, GCenterY, GCenterX + OuterGR + 12.0f, GCenterY, 1.3f, AxisColor, 0.5f);
    ModularGaugeComponents::AppendOrientedBar(Buffer, GCenterX, GCenterY - OuterGR - 12.0f, GCenterX, GCenterY + OuterGR + 12.0f, 1.3f, AxisColor, 0.5f);

    auto FormatCommaOneDecimal = [](float Magnitude, char Out[16]) noexcept
    {
        const int Tenths = std::clamp(static_cast<int>(std::lround(std::fabs(Magnitude) * 10.0f)), 0, 99);
        std::snprintf(Out, 16u, "%d,%d", Tenths / 10, Tenths % 10);
    };

    char TopGBuf[16] {}, BotGBuf[16] {}, LeftGBuf[16] {}, RightGBuf[16] {};
    FormatCommaOneDecimal(std::max(0.0f, -Descriptor.SmoothedLongitudinalG), TopGBuf);
    FormatCommaOneDecimal(std::max(0.0f,  Descriptor.SmoothedLongitudinalG), BotGBuf);
    FormatCommaOneDecimal(std::max(0.0f, -Descriptor.SmoothedLateralG),      LeftGBuf);
    FormatCommaOneDecimal(std::max(0.0f,  Descriptor.SmoothedLateralG),      RightGBuf);

    const RgbaColor DimGText { 0.43f, 0.49f, 0.56f, 0.92f };
    ModularGaugeComponents::AppendCharacterRun(Buffer, Typeface, TopGBuf,   GCenterX, GCenterY - OuterGR - 28.0f, 17.5f, DimGText, TextHorizontalAlign::Center, 0.6f, 0.0f, 0.0f, {}, 0.76f);
    ModularGaugeComponents::AppendCharacterRun(Buffer, Typeface, BotGBuf,   GCenterX, GCenterY + OuterGR + 28.0f, 17.5f, DimGText, TextHorizontalAlign::Center, 0.6f, 0.0f, 0.0f, {}, 0.76f);
    ModularGaugeComponents::AppendCharacterRun(Buffer, Typeface, LeftGBuf,  GCenterX - OuterGR - 20.0f, GCenterY, 17.5f, DimGText, TextHorizontalAlign::Right,  0.6f, 0.0f, 0.0f, {}, 0.76f);
    ModularGaugeComponents::AppendCharacterRun(Buffer, Typeface, RightGBuf, GCenterX + OuterGR + 20.0f, GCenterY, 17.5f, DimGText, TextHorizontalAlign::Left,   0.6f, 0.0f, 0.0f, {}, 0.76f);

    const float PuckX = GCenterX + std::clamp(Descriptor.SmoothedLateralG, -1.5f, 1.5f) * (OuterGR / 1.5f);
    const float PuckY = GCenterY - std::clamp(Descriptor.SmoothedLongitudinalG, -1.5f, 1.5f) * (OuterGR / 1.5f);

    RadialArcParameters PuckRing {};
    PuckRing.CenterX          = PuckX;
    PuckRing.CenterY          = PuckY;
    PuckRing.InnerRadiusPx    = 16.5f;
    PuckRing.OuterRadiusPx    = 18.4f;
    PuckRing.StartAngleRad    = 0.0f;
    PuckRing.SweepAngleRad    = 6.2830f;
    PuckRing.RoundCapsEnabled = true;
    PuckRing.StartColor       = SportCoral;
    PuckRing.EndColor         = SportCoral;
    ModularGaugeComponents::AppendRadialArc(Buffer, PuckRing);

    PanelBoxParameters PuckCore {};
    PuckCore.CenterX        = PuckX;
    PuckCore.CenterY        = PuckY;
    PuckCore.WidthPx        = 23.0f;
    PuckCore.HeightPx       = 23.0f;
    PuckCore.CornerRadiusPx = 11.5f;
    PuckCore.HaloRadiusPx   = 9.0f;
    PuckCore.PrimaryColor   = SportCoral;
    PuckCore.SecondaryColor = SportCoral;
    ModularGaugeComponents::AppendRoundedPanel(Buffer, PuckCore);

    const int PeakHundredths = std::clamp(static_cast<int>(std::lround(Descriptor.PeakCombinedG * 100.0f)), 0, 999);
    char MaxGBuf[24] {};
    std::snprintf(MaxGBuf, sizeof(MaxGBuf), "%d,%02d G", PeakHundredths / 100, PeakHundredths % 100);
    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, "MAX",
        GCenterX - 38.0f, Descriptor.PeakReadoutCenterY, 18.0f, SportCoral,
        TextHorizontalAlign::Right, 1.4f, 0.025f, 0.0f, {}, 0.76f);
    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, MaxGBuf,
        GCenterX - 22.0f, Descriptor.PeakReadoutCenterY - 3.0f, 27.5f, { 0.97f, 0.98f, 1.0f, 1.0f },
        TextHorizontalAlign::Left, 1.6f, 0.035f, 0.0f, {}, 0.74f);
}

void ReusableClusterWidgets::AppendVerticalIndicatorColumn(
    InstrumentPrimitiveBuffer&               Buffer,
    const VerticalIndicatorColumnDescriptor& Descriptor)
{
    const float MidIdx = 0.5f * static_cast<float>(Descriptor.TotalCount > 0u ? Descriptor.TotalCount - 1u : 0u);
    for (uint32_t DotIdx = 0u; DotIdx < Descriptor.TotalCount; ++DotIdx)
    {
        const bool ActiveDot = (DotIdx == Descriptor.ActiveIndex);
        PanelBoxParameters Dot {};
        Dot.CenterX        = Descriptor.CenterX;
        Dot.CenterY        = Descriptor.CenterY + (static_cast<float>(DotIdx) - MidIdx) * Descriptor.VerticalStepPx;
        Dot.WidthPx        = ActiveDot ? 8.5f : 7.0f;
        Dot.HeightPx       = ActiveDot ? 8.5f : 7.0f;
        Dot.CornerRadiusPx = 4.5f;
        Dot.HaloRadiusPx   = ActiveDot ? 4.0f : 0.0f;
        Dot.PrimaryColor   = ActiveDot
            ? RgbaColor{ 0.98f, 0.99f, 1.0f, 1.0f }
            : RgbaColor{ 0.36f, 0.42f, 0.48f, 0.85f };
        Dot.SecondaryColor = Dot.PrimaryColor;
        ModularGaugeComponents::AppendRoundedPanel(Buffer, Dot);
    }
}

void ReusableClusterWidgets::EvaluateCurvedRibbonRails(
    float  StationUnits,
    float& OutTopX,
    float& OutTopY,
    float& OutBottomX,
    float& OutBottomY) noexcept
{
    const float U = std::clamp(StationUnits, 0.0f, 7.0f);
    if (U <= 2.5f)
    {
        const float T = U / 2.5f;
        OutTopX    = 62.0f  + (227.0f - 62.0f)  * T;
        OutTopY    = 382.0f + (172.0f - 382.0f) * T;
        OutBottomX = 88.0f  + (278.0f - 88.0f)  * T;
        OutBottomY = 404.0f + (224.0f - 404.0f) * T;
    }
    else if (U <= 4.0f)
    {
        const float T  = (U - 2.5f) / 1.5f;
        const float Om = 1.0f - T;
        OutTopX    = Om * Om * 227.0f + 2.0f * Om * T * 325.0f + T * T * 434.0f;
        OutTopY    = Om * Om * 172.0f + 2.0f * Om * T * 48.0f  + T * T * 48.0f;
        OutBottomX = Om * Om * 278.0f + 2.0f * Om * T * 350.0f + T * T * 434.0f;
        OutBottomY = Om * Om * 224.0f + 2.0f * Om * T * 156.0f + T * T * 156.0f;
    }
    else
    {
        const float Dx = (U - 4.0f) * 204.0f;
        OutTopX    = 434.0f + Dx;
        OutTopY    = 48.0f;
        OutBottomX = 434.0f + Dx;
        OutBottomY = 156.0f;
    }
}

void ReusableClusterWidgets::AppendCurvedRibbonTachometer(
    InstrumentPrimitiveBuffer&              Buffer,
    const ProceduralTypefaceSheet&          Typeface,
    const CurvedRibbonTachometerDescriptor& Descriptor)
{
    const float RpmUnits       = std::clamp(Descriptor.SmoothedRpm / 1000.0f, 0.0f, 7.0f);
    const RgbaColor OrangeRail { 0.90f, 0.45f, 0.17f, 0.98f };
    const RgbaColor DimRampRail{ 0.36f, 0.20f, 0.10f, 0.72f };
    const RgbaColor GreyCell   { 0.45f, 0.47f, 0.51f, 0.90f };

    for (int Cell = 4; Cell < 7; ++Cell)
    {
        const float XLeft  = 434.0f + static_cast<float>(Cell - 4) * 204.0f + 4.0f;
        const float XRight = 434.0f + static_cast<float>(Cell - 3) * 204.0f - 4.0f;
        ModularGaugeComponents::AppendOrientedBar(Buffer, XLeft, 48.0f,  XRight, 48.0f,  1.6f, GreyCell, 0.5f);
        ModularGaugeComponents::AppendOrientedBar(Buffer, XLeft, 156.0f, XRight, 156.0f, 1.6f, GreyCell, 0.5f);
        ModularGaugeComponents::AppendOrientedBar(Buffer, XLeft, 48.0f,  XLeft,  156.0f, 1.5f, GreyCell, 0.5f);
        ModularGaugeComponents::AppendOrientedBar(Buffer, XRight,48.0f,  XRight, 156.0f, 1.5f, GreyCell, 0.5f);
    }

    if (RpmUnits > 0.04f)
    {
        const float CurvedEnd = std::min(RpmUnits, 4.0f);
        constexpr int CurvedSteps = 24;
        for (int StepIdx = 0; StepIdx < CurvedSteps; ++StepIdx)
        {
            const float U0 = CurvedEnd * (static_cast<float>(StepIdx) / static_cast<float>(CurvedSteps));
            const float U1 = CurvedEnd * (static_cast<float>(StepIdx + 1) / static_cast<float>(CurvedSteps));
            if (U1 - U0 < 0.01f) continue;

            float Tx0 = 0.0f, Ty0 = 0.0f, Bx0 = 0.0f, By0 = 0.0f;
            float Tx1 = 0.0f, Ty1 = 0.0f, Bx1 = 0.0f, By1 = 0.0f;
            EvaluateCurvedRibbonRails(U0, Tx0, Ty0, Bx0, By0);
            EvaluateCurvedRibbonRails(U1, Tx1, Ty1, Bx1, By1);

            const float Mx0     = 0.5f * (Tx0 + Bx0), My0 = 0.5f * (Ty0 + By0);
            const float Mx1     = 0.5f * (Tx1 + Bx1), My1 = 0.5f * (Ty1 + By1);
            const float SegDx   = Mx1 - Mx0;
            const float SegDy   = My1 - My0;
            const float SpanLen = std::hypot(SegDx, SegDy) + 1.5f;
            const float RotAng  = std::atan2(SegDy, SegDx);
            const float Nx      = -std::sin(RotAng);
            const float Ny      =  std::cos(RotAng);
            const float Perp0   = std::fabs((Bx0 - Tx0) * Nx + (By0 - Ty0) * Ny);
            const float Perp1   = std::fabs((Bx1 - Tx1) * Nx + (By1 - Ty1) * Ny);
            const float BandH   = std::min(Perp0, Perp1) - 8.0f;
            const float RampFade= std::clamp((U1 - 0.8f) / 2.8f, 0.08f, 1.0f);

            PanelBoxParameters DotBand {};
            DotBand.CenterX          = 0.5f * (Mx0 + Mx1);
            DotBand.CenterY          = 0.5f * (My0 + My1);
            DotBand.WidthPx          = SpanLen;
            DotBand.HeightPx         = std::max(6.0f, BandH);
            DotBand.CornerRadiusPx   = 2.0f;
            DotBand.RotationRadians  = RotAng;
            DotBand.DotMatrixPitchPx = 4.5f;
            DotBand.PrimaryColor     = {
                0.42f * RampFade,
                0.28f * RampFade,
                0.16f * RampFade,
                0.90f * RampFade
            };
            DotBand.SecondaryColor   = DotBand.PrimaryColor;
            ModularGaugeComponents::AppendRoundedPanel(Buffer, DotBand);
        }

        if (RpmUnits > 4.0f)
        {
            const float HorizRightX = 434.0f + (RpmUnits - 4.0f) * 204.0f;
            const float HorizW      = std::max(2.0f, HorizRightX - 434.0f);
            PanelBoxParameters HorizDots {};
            HorizDots.CenterX          = 434.0f + 0.5f * HorizW;
            HorizDots.CenterY          = 102.0f;
            HorizDots.WidthPx          = HorizW;
            HorizDots.HeightPx         = 102.0f;
            HorizDots.CornerRadiusPx   = 1.5f;
            HorizDots.DotMatrixPitchPx = 4.5f;
            HorizDots.PrimaryColor     = { 0.44f, 0.30f, 0.17f, 0.95f };
            HorizDots.SecondaryColor   = HorizDots.PrimaryColor;
            ModularGaugeComponents::AppendRoundedPanel(Buffer, HorizDots);
        }
    }

    for (int Band = 0; Band < 7; ++Band)
    {
        const float BandStart = static_cast<float>(Band) + 0.035f;
        const float BandEnd   = static_cast<float>(Band + 1) - 0.035f;
        constexpr int SubSteps = 6;
        for (int Step = 0; Step < SubSteps; ++Step)
        {
            const float U0 = BandStart + (BandEnd - BandStart) * (static_cast<float>(Step) / static_cast<float>(SubSteps));
            const float U1 = BandStart + (BandEnd - BandStart) * (static_cast<float>(Step + 1) / static_cast<float>(SubSteps));
            float Tx0 = 0.0f, Ty0 = 0.0f, Bx0 = 0.0f, By0 = 0.0f;
            float Tx1 = 0.0f, Ty1 = 0.0f, Bx1 = 0.0f, By1 = 0.0f;
            EvaluateCurvedRibbonRails(U0, Tx0, Ty0, Bx0, By0);
            EvaluateCurvedRibbonRails(U1, Tx1, Ty1, Bx1, By1);

            const float MidU      = 0.5f * (U0 + U1);
            const bool  SegActive = (MidU <= RpmUnits);
            if (SegActive)
            {
                const float RailWarmth = std::clamp((MidU - 0.2f) / 2.8f, 0.26f, 1.0f);
                const RgbaColor ProgOrange {
                    OrangeRail.Red * RailWarmth,
                    OrangeRail.Green * RailWarmth,
                    OrangeRail.Blue * RailWarmth,
                    0.55f + 0.45f * RailWarmth
                };
                ModularGaugeComponents::AppendOrientedBar(Buffer, Tx0, Ty0, Tx1, Ty1, 1.6f + 1.1f * RailWarmth, ProgOrange, 1.0f, 2.5f * RailWarmth);
                ModularGaugeComponents::AppendOrientedBar(Buffer, Bx0, By0, Bx1, By1, 1.6f + 1.1f * RailWarmth, ProgOrange, 1.0f, 2.5f * RailWarmth);
            }
            else if (Band < 4)
            {
                ModularGaugeComponents::AppendOrientedBar(Buffer, Tx0, Ty0, Tx1, Ty1, 1.5f, DimRampRail, 0.6f);
                ModularGaugeComponents::AppendOrientedBar(Buffer, Bx0, By0, Bx1, By1, 1.5f, DimRampRail, 0.6f);
            }
        }

        const float DivU = static_cast<float>(Band + 1);
        if (DivU < 6.9f && DivU < RpmUnits - 0.04f)
        {
            float Dtx = 0.0f, Dty = 0.0f, Dbx = 0.0f, Dby = 0.0f;
            EvaluateCurvedRibbonRails(DivU, Dtx, Dty, Dbx, Dby);
            ModularGaugeComponents::AppendOrientedBar(Buffer, Dtx, Dty + 5.0f, Dbx, Dby - 5.0f, 2.2f, { 0.05f, 0.04f, 0.04f, 0.88f }, 0.5f);
        }
    }

    {
        float Ctx = 0.0f, Cty = 0.0f, Cbx = 0.0f, Cby = 0.0f;
        EvaluateCurvedRibbonRails(RpmUnits, Ctx, Cty, Cbx, Cby);
        const float BarMidX = 0.5f * (Ctx + Cbx);
        const float BarMidY = 0.5f * (Cty + Cby);
        const float BarLen  = std::hypot(Cbx - Ctx, Cby - Cty);
        const float BarAng  = std::atan2(Cby - Cty, Cbx - Ctx) - 0.5f * PiConst;

        PanelBoxParameters CursorGlare {};
        CursorGlare.CenterX         = BarMidX - 3.0f;
        CursorGlare.CenterY         = BarMidY;
        CursorGlare.WidthPx         = 26.0f;
        CursorGlare.HeightPx        = BarLen + 10.0f;
        CursorGlare.CornerRadiusPx  = 6.0f;
        CursorGlare.RotationRadians = BarAng;
        CursorGlare.HaloRadiusPx    = 20.0f;
        CursorGlare.PrimaryColor    = { 1.0f, 0.56f, 0.16f, 0.44f };
        CursorGlare.SecondaryColor  = CursorGlare.PrimaryColor;
        ModularGaugeComponents::AppendRoundedPanel(Buffer, CursorGlare);

        const float CapDx = -std::cos(BarAng) * 20.0f;
        const float CapDy = -std::sin(BarAng) * 20.0f;
        ModularGaugeComponents::AppendOrientedBar(Buffer, Ctx + CapDx, Cty + CapDy, Ctx + 4.0f, Cty, 3.2f, { 1.0f, 0.72f, 0.32f, 0.98f }, 1.0f, 6.0f);
        ModularGaugeComponents::AppendOrientedBar(Buffer, Cbx + CapDx, Cby + CapDy, Cbx + 4.0f, Cby, 3.2f, { 1.0f, 0.72f, 0.32f, 0.98f }, 1.0f, 6.0f);

        ModularGaugeComponents::AppendOrientedBar(Buffer, Ctx, Cty, Cbx, Cby, 11.5f, { 1.0f, 0.99f, 0.96f, 1.0f }, 1.6f, 11.0f);
    }

    for (int ScaleIdx = 1; ScaleIdx <= 7; ++ScaleIdx)
    {
        float Tx = 0.0f, Ty = 0.0f, Bx = 0.0f, By = 0.0f;
        EvaluateCurvedRibbonRails(static_cast<float>(ScaleIdx), Tx, Ty, Bx, By);
        char NumStr[4] = { static_cast<char>('0' + ScaleIdx), '\0' };
        const std::string ChiseledDigit = ConvertDigitsToChiseledCodes(NumStr);

        RgbaColor NumCol { 0.85f, 0.87f, 0.91f, 0.96f };
        if (ScaleIdx == 1)      NumCol = { 0.30f, 0.32f, 0.36f, 0.90f };
        else if (ScaleIdx == 2) NumCol = { 0.45f, 0.48f, 0.52f, 0.92f };
        else if (ScaleIdx == 3) NumCol = { 0.66f, 0.69f, 0.74f, 0.95f };
        else if (ScaleIdx == 7) NumCol = { 0.82f, 0.18f, 0.18f, 1.00f };

        const float OffsetX = (ScaleIdx <= 3) ? -8.0f : 0.0f;
        const float OffsetY = (ScaleIdx <= 2) ? 28.0f : 26.0f;
        ModularGaugeComponents::AppendCharacterRun(
            Buffer, Typeface, ChiseledDigit,
            Bx + OffsetX, By + OffsetY, (ScaleIdx <= 2) ? 22.0f : 25.0f,
            NumCol, TextHorizontalAlign::Center, 0.0f, 0.01f, 0.0f, {}, 1.04f);
    }

    PanelBoxParameters RpmBox {};
    RpmBox.CenterX           = 1146.0f;
    RpmBox.CenterY           = 102.0f;
    RpmBox.WidthPx           = 184.0f;
    RpmBox.HeightPx          = 108.0f;
    RpmBox.CornerRadiusPx    = 1.5f;
    RpmBox.BorderThicknessPx = 2.0f;
    RpmBox.DotMatrixPitchPx  = 4.4f;
    RpmBox.HaloRadiusPx      = Descriptor.RedlineAlertActive ? 14.0f : 0.0f;
    RpmBox.PrimaryColor      = Descriptor.RedlineAlertActive
        ? RgbaColor{ 0.78f, 0.14f, 0.16f, 0.98f }
        : RgbaColor{ 0.38f, 0.07f, 0.08f, 0.96f };
    RpmBox.SecondaryColor    = Descriptor.RedlineAlertActive
        ? RgbaColor{ 1.00f, 0.26f, 0.24f, 1.00f }
        : RgbaColor{ 0.66f, 0.13f, 0.14f, 0.98f };
    ModularGaugeComponents::AppendRoundedPanel(Buffer, RpmBox);

    const int RoundedRpm = std::max(0, static_cast<int>(std::lround(Descriptor.SmoothedRpm / 10.0f)) * 10);
    char RpmBoxText[16] {};
    std::snprintf(RpmBoxText, sizeof(RpmBoxText), "%d", RoundedRpm);
    const std::string ChiseledRpm = ConvertDigitsToChiseledCodes(RpmBoxText);
    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, ChiseledRpm,
        1224.0f, 84.0f, 36.0f, { 0.96f, 0.97f, 0.99f, 1.0f },
        TextHorizontalAlign::Right, 2.8f, -0.010f, 0.0f, {}, 1.02f);
    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, "RPM",
        1224.0f, 130.0f, 21.0f, { 0.88f, 0.90f, 0.94f, 0.96f },
        TextHorizontalAlign::Right, 2.0f, -0.010f, 0.0f, {}, 1.06f);
}

void ReusableClusterWidgets::AppendEllipticalProfileSelector(
    InstrumentPrimitiveBuffer&                 Buffer,
    const ProceduralTypefaceSheet&             Typeface,
    const EllipticalProfileSelectorDescriptor& Descriptor)
{
    const float DrumCx = Descriptor.CenterX;
    const float DrumCy = Descriptor.CenterY;
    const float DrumRx = Descriptor.RadiusX;
    const float DrumRy = Descriptor.RadiusY;
    const RgbaColor DrumWire { 0.45f, 0.47f, 0.52f, 0.88f };

    ModularGaugeComponents::AppendQuadraticBezier(
        Buffer, DrumCx, DrumCy - DrumRy, DrumCx - DrumRx, DrumCy - DrumRy, DrumCx - DrumRx, DrumCy, 1.25f, DrumWire, DrumWire);
    ModularGaugeComponents::AppendQuadraticBezier(
        Buffer, DrumCx - DrumRx, DrumCy, DrumCx - DrumRx, DrumCy + DrumRy, DrumCx, DrumCy + DrumRy, 1.25f, DrumWire, DrumWire);
    ModularGaugeComponents::AppendQuadraticBezier(
        Buffer, DrumCx, DrumCy - DrumRy, DrumCx + DrumRx, DrumCy - DrumRy, DrumCx + DrumRx, DrumCy, 1.25f, DrumWire, DrumWire);
    ModularGaugeComponents::AppendQuadraticBezier(
        Buffer, DrumCx + DrumRx, DrumCy, DrumCx + DrumRx, DrumCy + DrumRy, DrumCx, DrumCy + DrumRy, 1.25f, DrumWire, DrumWire);

    const char* UpperMode = "N";
    const char* MainMode  = "S";
    const char* LowerMode = "T";
    switch (Descriptor.DriveProfile)
    {
        case VehicleDriveProfile::Comfort: UpperMode = "D"; MainMode = "N"; LowerMode = "S"; break;
        case VehicleDriveProfile::Sport:   UpperMode = "N"; MainMode = "S"; LowerMode = "T"; break;
        case VehicleDriveProfile::Track:   UpperMode = "S"; MainMode = "T"; LowerMode = "D"; break;
        case VehicleDriveProfile::Drift:   UpperMode = "T"; MainMode = "D"; LowerMode = "N"; break;
        default: break;
    }

    ModularGaugeComponents::AppendOrientedBar(Buffer, DrumCx - 24.0f, DrumCy - 48.0f, DrumCx - 15.0f, DrumCy - 48.0f, 2.0f, DrumWire, 0.5f);
    ModularGaugeComponents::AppendOrientedBar(Buffer, DrumCx - 24.0f, DrumCy + 48.0f, DrumCx - 15.0f, DrumCy + 48.0f, 2.0f, DrumWire, 0.5f);
    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, UpperMode, DrumCx + 2.0f, DrumCy - 48.0f, 22.0f,
        { 0.48f, 0.50f, 0.55f, 0.90f }, TextHorizontalAlign::Center, 0.0f, -0.01f, 0.0f, {}, 1.05f);
    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, LowerMode, DrumCx + 2.0f, DrumCy + 48.0f, 22.0f,
        { 0.48f, 0.50f, 0.55f, 0.90f }, TextHorizontalAlign::Center, 0.0f, -0.01f, 0.0f, {}, 1.05f);

    PanelBoxParameters ActiveSlot {};
    ActiveSlot.CenterX           = DrumCx + 2.0f;
    ActiveSlot.CenterY           = DrumCy;
    ActiveSlot.WidthPx           = 66.0f;
    ActiveSlot.HeightPx          = 56.0f;
    ActiveSlot.CornerRadiusPx    = 11.0f;
    ActiveSlot.BorderThicknessPx = 2.2f;
    ActiveSlot.DotMatrixPitchPx  = 4.2f;
    ActiveSlot.ChamferCorners    = true;
    ActiveSlot.PrimaryColor      = { 0.42f, 0.20f, 0.07f, 0.96f };
    ActiveSlot.SecondaryColor    = { 0.82f, 0.42f, 0.16f, 0.98f };
    ModularGaugeComponents::AppendRoundedPanel(Buffer, ActiveSlot);

    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, MainMode, DrumCx + 2.0f, DrumCy, 32.0f,
        { 0.98f, 0.99f, 1.0f, 1.0f }, TextHorizontalAlign::Center, 0.0f, 0.03f, 0.0f, {}, 1.08f);
}

void ReusableClusterWidgets::AppendOctagonalGearGraphic(
    InstrumentPrimitiveBuffer& Buffer,
    int32_t                    ActiveGear,
    float                      CenterX,
    float                      CenterY,
    float                      HalfWidthPx,
    float                      HalfHeightPx,
    float                      StrokeWidthPx,
    const RgbaColor&           PrimaryTint)
{
    const float Ht  = 0.5f * StrokeWidthPx;
    const float Bev = StrokeWidthPx * 1.15f;
    const float L   = CenterX - HalfWidthPx + Ht;
    const float R   = CenterX + HalfWidthPx - Ht;
    const float T   = CenterY - HalfHeightPx + Ht;
    const float B   = CenterY + HalfHeightPx - Ht;
    const float M   = CenterY - 4.0f;

    auto Seg = [&](float X0, float Y0, float X1, float Y1)
    {
        const float Dx  = X1 - X0;
        const float Dy  = Y1 - Y0;
        const float Len = std::hypot(Dx, Dy);
        if (Len < 0.25f) return;
        const float Ux  = Dx / Len;
        const float Uy  = Dy / Len;
        const float Ext = StrokeWidthPx * 0.36f;
        ModularGaugeComponents::AppendOrientedBar(
            Buffer, X0 - Ux * Ext, Y0 - Uy * Ext, X1 + Ux * Ext, Y1 + Uy * Ext,
            StrokeWidthPx, PrimaryTint, 2.2f, 0.0f);
    };

    if (ActiveGear < 0)
    {
        Seg(L, B, L, T);
        Seg(L, T, R - Bev, T);
        Seg(R - Bev, T, R, T + Bev);
        Seg(R, T + Bev, R, M - Bev * 0.65f);
        Seg(R, M - Bev * 0.65f, R - Bev, M);
        Seg(R - Bev, M, L, M);
        Seg(CenterX + 4.0f, M, R, B);
        return;
    }
    if (ActiveGear == 0)
    {
        Seg(L, B, L, T);
        Seg(L, T, R, B);
        Seg(R, B, R, T);
        return;
    }

    switch (std::clamp(ActiveGear, 1, 8))
    {
        case 1:
            Seg(CenterX - HalfWidthPx * 0.38f, T + 2.0f, CenterX + 8.0f, T);
            Seg(CenterX + 8.0f, T, CenterX + 8.0f, B);
            Seg(L + 8.0f, B, R - 4.0f, B);
            break;
        case 2:
            Seg(L, T + Bev, L + Bev, T);
            Seg(L + Bev, T, R - Bev, T);
            Seg(R - Bev, T, R, T + Bev);
            Seg(R, T + Bev, R, M - 4.0f);
            Seg(R, M - 4.0f, L, B - Bev * 0.65f);
            Seg(L, B - Bev * 0.65f, L, B);
            Seg(L, B, R, B);
            break;
        case 3:
            Seg(L, T + Bev, L + Bev, T);
            Seg(L + Bev, T, R - Bev, T);
            Seg(R - Bev, T, R, T + Bev);
            Seg(R, T + Bev, R, M - Bev * 0.6f);
            Seg(R, M - Bev * 0.6f, R - Bev * 0.8f, M);
            Seg(CenterX - 14.0f, M, R - Bev * 0.8f, M);
            Seg(R - Bev * 0.8f, M, R, M + Bev * 0.6f);
            Seg(R, M + Bev * 0.6f, R, B - Bev);
            Seg(R, B - Bev, R - Bev, B);
            Seg(R - Bev, B, L + Bev, B);
            Seg(L + Bev, B, L, B - Bev);
            break;
        case 4:
            Seg(R - 14.0f, B, R - 14.0f, T);
            Seg(R - 14.0f, T, L, M + 22.0f);
            Seg(L, M + 22.0f, R + 6.0f, M + 22.0f);
            break;
        case 5:
            Seg(R - 2.0f, T, L, T);
            Seg(L, T, L, M);
            Seg(L, M, R - Bev, M);
            Seg(R - Bev, M, R, M + Bev);
            Seg(R, M + Bev, R, B - Bev);
            Seg(R, B - Bev, R - Bev, B);
            Seg(R - Bev, B, L + Bev, B);
            Seg(L + Bev, B, L, B - Bev * 0.85f);
            break;
        case 6:
            Seg(R - 6.0f, T + Bev * 0.8f, R - Bev, T);
            Seg(R - Bev, T, L + Bev, T);
            Seg(L + Bev, T, L, T + Bev);
            Seg(L, T + Bev, L, B - Bev);
            Seg(L, B - Bev, L + Bev, B);
            Seg(L + Bev, B, R - Bev, B);
            Seg(R - Bev, B, R, B - Bev);
            Seg(R, B - Bev, R, M + Bev);
            Seg(R, M + Bev, R - Bev, M);
            Seg(R - Bev, M, L, M);
            break;
        case 7:
            Seg(L, T + 14.0f, L, T);
            Seg(L, T, R, T);
            Seg(R, T, CenterX - 10.0f, B);
            break;
        default:
            Seg(L + Bev, T, R - Bev, T);
            Seg(R - Bev, T, R, T + Bev);
            Seg(R, T + Bev, R, M - Bev * 0.6f);
            Seg(R, M - Bev * 0.6f, R - Bev, M);
            Seg(R - Bev, M, L + Bev, M);
            Seg(L + Bev, M, L, M - Bev * 0.6f);
            Seg(L, M - Bev * 0.6f, L, T + Bev);
            Seg(L, T + Bev, L + Bev, T);
            Seg(R - Bev, M, R, M + Bev * 0.6f);
            Seg(R, M + Bev * 0.6f, R, B - Bev);
            Seg(R, B - Bev, R - Bev, B);
            Seg(R - Bev, B, L + Bev, B);
            Seg(L + Bev, B, L, B - Bev);
            Seg(L, B - Bev, L, M + Bev * 0.6f);
            Seg(L, M + Bev * 0.6f, L + Bev, M);
            break;
    }
}

void ReusableClusterWidgets::AppendOctagonalGearReadout(
    InstrumentPrimitiveBuffer&            Buffer,
    const ProceduralTypefaceSheet&        Typeface,
    const OctagonalGearReadoutDescriptor& Descriptor)
{
    const RgbaColor GuideTint { 0.78f, 0.81f, 0.86f, 0.94f };
    PanelBoxParameters LeftAnchor {};
    LeftAnchor.CenterX        = 394.0f;
    LeftAnchor.CenterY        = Descriptor.GuideLineY;
    LeftAnchor.WidthPx        = 5.5f;
    LeftAnchor.HeightPx       = 5.5f;
    LeftAnchor.CornerRadiusPx = 0.8f;
    LeftAnchor.PrimaryColor   = { 0.96f, 0.97f, 0.99f, 1.0f };
    LeftAnchor.SecondaryColor = LeftAnchor.PrimaryColor;
    ModularGaugeComponents::AppendRoundedPanel(Buffer, LeftAnchor);

    ModularGaugeComponents::AppendSegmentedMeter(
        Buffer, 468.0f, Descriptor.GuideLineY, 134.0f, 2.2f, 24u, 1.0f, 3.2f, 0.8f, false, GuideTint, GuideTint);
    ModularGaugeComponents::AppendSegmentedMeter(
        Buffer, 822.0f, Descriptor.GuideLineY, 152.0f, 2.2f, 27u, 1.0f, 3.2f, 0.8f, false, GuideTint, GuideTint);

    PanelBoxParameters RightAnchor = LeftAnchor;
    RightAnchor.CenterX = 906.0f;
    ModularGaugeComponents::AppendRoundedPanel(Buffer, RightAnchor);

    if (Typeface.QueryCustomTypefaceActive())
    {
        char GearText[8] {};
        FormatTransmissionGearLabel(Descriptor.ActiveGear, GearText);
        ModularGaugeComponents::AppendCharacterRun(
            Buffer, Typeface, GearText,
            Descriptor.CenterX, Descriptor.CenterY, 168.0f,
            { 0.99f, 0.99f, 1.0f, 1.0f }, TextHorizontalAlign::Center, 0.0f, 0.02f, 0.0f, {}, 1.0f);
    }
    else
    {
        AppendOctagonalGearGraphic(
            Buffer, Descriptor.ActiveGear, Descriptor.CenterX, Descriptor.CenterY, 66.0f, 92.0f, 21.5f,
            { 0.99f, 0.99f, 1.0f, 1.0f });
    }

    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, "GEAR",
        Descriptor.CenterX, Descriptor.CaptionY, 24.0f, { 0.35f, 0.37f, 0.40f, 0.92f },
        TextHorizontalAlign::Center, 7.5f, -0.025f, 0.0f, {}, 1.18f);
}

void ReusableClusterWidgets::AppendLinearGearRow(
    InstrumentPrimitiveBuffer&     Buffer,
    const ProceduralTypefaceSheet& Typeface,
    int32_t                        ActiveGear,
    float                          OriginX,
    float                          CenterY,
    float                          StepPx)
{
    const char* PrndmLetters[5] = { "P", "R", "N", "D", "M" };
    const int ActiveTransIdx = (ActiveGear < 0) ? 1 : ((ActiveGear == 0) ? 2 : 4);
    for (int Idx = 0; Idx < 5; ++Idx)
    {
        const bool Selected = (Idx == ActiveTransIdx);
        ModularGaugeComponents::AppendCharacterRun(
            Buffer, Typeface, PrndmLetters[Idx],
            OriginX + static_cast<float>(Idx) * StepPx, CenterY,
            Selected ? 33.0f : 30.0f,
            Selected ? RgbaColor{ 0.99f, 0.99f, 1.0f, 1.0f } : RgbaColor{ 0.30f, 0.32f, 0.36f, 0.90f },
            TextHorizontalAlign::Center, 0.0f, Selected ? 0.035f : -0.02f, 0.0f, {}, 1.04f);
    }
}

void ReusableClusterWidgets::AppendHorologicalMedallion(
    InstrumentPrimitiveBuffer&            Buffer,
    const ProceduralTypefaceSheet&        Typeface,
    const HorologicalMedallionDescriptor& Descriptor)
{
    const float DialCx    = Descriptor.CenterX;
    const float DialCy    = Descriptor.CenterY;
    const float InnerR    = Descriptor.InnerRadiusPx;
    const float OuterR    = Descriptor.OuterRadiusPx;
    const float StartRad  = 142.0f * DegToRad;
    const float FullSweep = 256.0f * DegToRad;

    RadialArcParameters CaseBezel {};
    CaseBezel.CenterX          = DialCx;
    CaseBezel.CenterY          = DialCy;
    CaseBezel.InnerRadiusPx    = OuterR + 1.0f;
    CaseBezel.OuterRadiusPx    = OuterR + 5.5f;
    CaseBezel.StartAngleRad    = 156.0f * DegToRad;
    CaseBezel.SweepAngleRad    = 228.0f * DegToRad;
    CaseBezel.RoundCapsEnabled = true;
    CaseBezel.StartColor       = { 0.09f, 0.09f, 0.11f, 0.78f };
    CaseBezel.EndColor         = { 0.07f, 0.07f, 0.09f, 0.78f };
    ModularGaugeComponents::AppendRadialArc(Buffer, CaseBezel);

    RadialArcParameters UnlitMandala {};
    UnlitMandala.CenterX          = DialCx;
    UnlitMandala.CenterY          = DialCy;
    UnlitMandala.InnerRadiusPx    = InnerR;
    UnlitMandala.OuterRadiusPx    = OuterR;
    UnlitMandala.StartAngleRad    = StartRad;
    UnlitMandala.SweepAngleRad    = FullSweep;
    UnlitMandala.FiligreeMode     = 1.0f;
    UnlitMandala.RoundCapsEnabled = false;
    UnlitMandala.StartColor       = { 0.14f, 0.17f, 0.25f, 0.98f };
    UnlitMandala.EndColor         = { 0.20f, 0.24f, 0.35f, 0.98f };
    ModularGaugeComponents::AppendRadialArc(Buffer, UnlitMandala);

    const float SpeedSweep01 = Descriptor.SmoothedSpeedKph / 240.0f;
    const float RpmIdleSweep = (Descriptor.SmoothedSpeedKph < 4.0f)
        ? ((Descriptor.SmoothedRpm - 750.0f) / 7200.0f)
        : 0.0f;
    const float ActiveFrac  = std::clamp(std::max(SpeedSweep01, RpmIdleSweep), 0.015f, 1.0f);
    const float ActiveSweep = FullSweep * ActiveFrac;
    const float NeedleRad   = StartRad + ActiveSweep;

    RadialArcParameters LitMandala {};
    LitMandala.CenterX          = DialCx;
    LitMandala.CenterY          = DialCy;
    LitMandala.InnerRadiusPx    = InnerR;
    LitMandala.OuterRadiusPx    = OuterR;
    LitMandala.StartAngleRad    = StartRad;
    LitMandala.SweepAngleRad    = ActiveSweep;
    LitMandala.FiligreeMode     = 2.0f;
    LitMandala.RoundCapsEnabled = false;
    LitMandala.StartColor       = { 0.66f, 0.52f, 0.35f, 1.0f };
    LitMandala.EndColor         = { 1.00f, 0.90f, 0.74f, 1.0f };
    ModularGaugeComponents::AppendRadialArc(Buffer, LitMandala);

    RadialArcParameters LitOuterRim {};
    LitOuterRim.CenterX          = DialCx;
    LitOuterRim.CenterY          = DialCy;
    LitOuterRim.InnerRadiusPx    = OuterR + 1.5f;
    LitOuterRim.OuterRadiusPx    = OuterR + 4.5f;
    LitOuterRim.StartAngleRad    = StartRad + 10.0f * DegToRad;
    LitOuterRim.SweepAngleRad    = std::max(0.02f, ActiveSweep - 10.0f * DegToRad);
    LitOuterRim.HaloRadiusPx     = 5.5f;
    LitOuterRim.RoundCapsEnabled = false;
    LitOuterRim.StartColor       = { 0.52f, 0.41f, 0.27f, 0.45f };
    LitOuterRim.EndColor         = { 1.00f, 0.99f, 0.96f, 1.00f };
    ModularGaugeComponents::AppendRadialArc(Buffer, LitOuterRim);

    PanelBoxParameters VelvetCenter {};
    VelvetCenter.CenterX        = DialCx;
    VelvetCenter.CenterY        = DialCy;
    VelvetCenter.WidthPx        = InnerR * 2.0f + 2.0f;
    VelvetCenter.HeightPx       = InnerR * 2.0f + 2.0f;
    VelvetCenter.CornerRadiusPx = InnerR + 1.0f;
    VelvetCenter.Gradient       = BoxGradientDirection::RadialCenter;
    VelvetCenter.PrimaryColor   = { 0.035f, 0.030f, 0.032f, 1.0f };
    VelvetCenter.SecondaryColor = { 0.012f, 0.010f, 0.014f, 1.0f };
    ModularGaugeComponents::AppendRoundedPanel(Buffer, VelvetCenter);

    ModularGaugeComponents::AppendOrientedBar(
        Buffer,
        DialCx + std::cos(NeedleRad) * (InnerR - 16.0f),
        DialCy + std::sin(NeedleRad) * (InnerR - 16.0f),
        DialCx + std::cos(NeedleRad) * (OuterR + 4.2f),
        DialCy + std::sin(NeedleRad) * (OuterR + 4.2f),
        3.2f, { 1.00f, 0.99f, 0.96f, 1.0f }, 1.2f, 7.0f);

    char SpeedDigits[16] {};
    std::snprintf(SpeedDigits, sizeof(SpeedDigits), "%d", std::max(0, static_cast<int>(std::lround(Descriptor.SmoothedSpeedKph))));
    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, SpeedDigits,
        DialCx, DialCy - 18.0f, 88.0f, { 0.94f, 0.88f, 0.78f, 0.98f },
        TextHorizontalAlign::Center, 7.5f, -0.175f, 0.08f, { 0.88f, 0.72f, 0.48f, 0.35f }, 0.93f);
    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, "km/h",
        DialCx, DialCy + 52.0f, 16.5f, { 0.52f, 0.44f, 0.34f, 0.92f },
        TextHorizontalAlign::Center, 2.8f, -0.075f, 0.0f, {}, 0.96f);
}

void ReusableClusterWidgets::AppendNeonRadarDial(
    InstrumentPrimitiveBuffer&     Buffer,
    const NeonRadarDialDescriptor& Descriptor)
{
    const float Cx           = Descriptor.CenterX;
    const float DialCy       = Descriptor.CenterY;
    const float ActiveFrac01 = Descriptor.NormalizedSweep01;
    const bool  RedlineTail  = Descriptor.EnableRedlineSector;
    const float StartRad     = 140.0f * DegToRad;
    const float FullSweep    = 260.0f * DegToRad;
    const RgbaColor CobaltNeon  { 0.08f, 0.52f, 1.00f, 1.0f };
    const RgbaColor CrimsonNeon { 0.90f, 0.15f, 0.30f, 1.0f };

    PanelBoxParameters DialDisc {};
    DialDisc.CenterX           = Cx;
    DialDisc.CenterY           = DialCy;
    DialDisc.WidthPx           = 354.0f;
    DialDisc.HeightPx          = 354.0f;
    DialDisc.CornerRadiusPx    = 177.0f;
    DialDisc.BorderThicknessPx = 4.0f;
    DialDisc.Gradient          = BoxGradientDirection::RadialCenter;
    DialDisc.PrimaryColor      = { 0.055f, 0.088f, 0.132f, 0.98f };
    DialDisc.SecondaryColor    = { 0.12f, 0.17f, 0.24f, 0.92f };
    ModularGaugeComponents::AppendRoundedPanel(Buffer, DialDisc);

    if (ActiveFrac01 > 0.008f)
    {
        RadialArcParameters RadarFan {};
        RadarFan.CenterX          = Cx;
        RadarFan.CenterY          = DialCy;
        RadarFan.InnerRadiusPx    = 74.0f;
        RadarFan.OuterRadiusPx    = 162.0f;
        RadarFan.StartAngleRad    = StartRad;
        RadarFan.SweepAngleRad    = FullSweep * ActiveFrac01;
        RadarFan.RoundCapsEnabled = false;
        RadarFan.StartColor       = { 0.04f, 0.28f, 0.78f, 0.34f };
        RadarFan.EndColor         = (RedlineTail && ActiveFrac01 > 0.78f)
            ? RgbaColor{ 0.92f, 0.20f, 0.36f, 0.68f }
            : RgbaColor{ 0.14f, 0.84f, 1.00f, 0.68f };
        ModularGaugeComponents::AppendRadialArc(Buffer, RadarFan);
    }

    RadialArcParameters BlueNeon {};
    BlueNeon.CenterX          = Cx;
    BlueNeon.CenterY          = DialCy;
    BlueNeon.InnerRadiusPx    = 162.0f;
    BlueNeon.OuterRadiusPx    = 167.5f;
    BlueNeon.StartAngleRad    = StartRad;
    BlueNeon.SweepAngleRad    = RedlineTail ? (FullSweep * 0.73f) : FullSweep;
    BlueNeon.HaloRadiusPx     = 14.0f;
    BlueNeon.RoundCapsEnabled = false;
    BlueNeon.StartColor       = CobaltNeon;
    BlueNeon.EndColor         = { 0.14f, 0.66f, 1.00f, 1.0f };
    ModularGaugeComponents::AppendRadialArc(Buffer, BlueNeon);

    if (RedlineTail)
    {
        RadialArcParameters RedNeon = BlueNeon;
        RedNeon.StartAngleRad = StartRad + FullSweep * 0.73f;
        RedNeon.SweepAngleRad = FullSweep * 0.27f;
        RedNeon.StartColor    = { 0.62f, 0.22f, 0.58f, 1.0f };
        RedNeon.EndColor      = CrimsonNeon;
        ModularGaugeComponents::AppendRadialArc(Buffer, RedNeon);
    }

    if (ActiveFrac01 > 0.008f)
    {
        RadialArcParameters WhiteOuter {};
        WhiteOuter.CenterX          = Cx;
        WhiteOuter.CenterY          = DialCy;
        WhiteOuter.InnerRadiusPx    = 175.0f;
        WhiteOuter.OuterRadiusPx    = 177.8f;
        WhiteOuter.StartAngleRad    = StartRad;
        WhiteOuter.SweepAngleRad    = FullSweep * ActiveFrac01;
        WhiteOuter.HaloRadiusPx     = 3.5f;
        WhiteOuter.RoundCapsEnabled = false;
        WhiteOuter.StartColor       = { 0.88f, 0.96f, 1.00f, 0.92f };
        WhiteOuter.EndColor         = { 1.00f, 1.00f, 1.00f, 1.00f };
        ModularGaugeComponents::AppendRadialArc(Buffer, WhiteOuter);
    }

    PolarTickRingParameters Ticks {};
    Ticks.CenterX          = Cx;
    Ticks.CenterY          = DialCy;
    Ticks.MajorInnerRadius = 148.0f;
    Ticks.OuterRadius      = 160.5f;
    Ticks.StartAngleRad    = StartRad;
    Ticks.SweepAngleRad    = FullSweep;
    Ticks.TotalTickCount   = 46u;
    Ticks.MajorTickStride  = 5u;
    Ticks.MajorHalfWidthPx = 1.45f;
    Ticks.RedlineStartFrac = RedlineTail ? 0.74f : 1.0f;
    Ticks.NormalColor      = { 0.16f, 0.58f, 1.00f, 0.95f };
    Ticks.RedlineColor     = RedlineTail ? CrimsonNeon : Ticks.NormalColor;
    ModularGaugeComponents::AppendPolarTickRing(Buffer, Ticks);

    const float NeedleAngle = StartRad + FullSweep * ActiveFrac01;
    ModularGaugeComponents::AppendOrientedBar(
        Buffer,
        Cx + std::cos(NeedleAngle) * 73.0f, DialCy + std::sin(NeedleAngle) * 73.0f,
        Cx + std::cos(NeedleAngle) * 176.5f, DialCy + std::sin(NeedleAngle) * 176.5f,
        2.8f, { 0.95f, 0.99f, 1.00f, 1.0f }, 1.0f, 6.5f);

    PanelBoxParameters CenterBoss {};
    CenterBoss.CenterX           = Cx;
    CenterBoss.CenterY           = DialCy;
    CenterBoss.WidthPx           = 148.0f;
    CenterBoss.HeightPx          = 148.0f;
    CenterBoss.CornerRadiusPx    = 74.0f;
    CenterBoss.BorderThicknessPx = 6.0f;
    CenterBoss.PrimaryColor      = { 0.038f, 0.062f, 0.095f, 1.0f };
    CenterBoss.SecondaryColor    = { 0.068f, 0.105f, 0.155f, 0.96f };
    ModularGaugeComponents::AppendRoundedPanel(Buffer, CenterBoss);
}

void ReusableClusterWidgets::AppendCurvedGearArc(
    InstrumentPrimitiveBuffer&     Buffer,
    const ProceduralTypefaceSheet& Typeface,
    float                          CenterX,
    float                          CenterY,
    int32_t                        ActiveGear)
{
    const RgbaColor CyanElectric { 0.16f, 0.88f, 1.00f, 1.0f };
    const char* PrndLabels[4] = { "P", "R", "N", "D" };
    const int ActivePrnd = (ActiveGear < 0) ? 1 : ((ActiveGear == 0) ? 2 : 3);
    for (int Slot = 0; Slot < 4; ++Slot)
    {
        const float SlotCenterDeg = 115.5f - static_cast<float>(Slot) * 17.0f;
        const float SlotStartRad  = (SlotCenterDeg - 7.0f) * DegToRad;
        const float SlotMidRad    = SlotCenterDeg * DegToRad;
        const bool  Selected      = (Slot == ActivePrnd);

        RadialArcParameters GSlot {};
        GSlot.CenterX          = CenterX;
        GSlot.CenterY          = CenterY;
        GSlot.InnerRadiusPx    = 148.0f;
        GSlot.OuterRadiusPx    = 155.5f;
        GSlot.StartAngleRad    = SlotStartRad;
        GSlot.SweepAngleRad    = 14.0f * DegToRad;
        GSlot.HaloRadiusPx     = Selected ? 5.0f : 0.0f;
        GSlot.RoundCapsEnabled = false;
        GSlot.StartColor       = Selected ? CyanElectric : RgbaColor{ 0.14f, 0.22f, 0.30f, 0.88f };
        GSlot.EndColor         = GSlot.StartColor;
        ModularGaugeComponents::AppendRadialArc(Buffer, GSlot);

        ModularGaugeComponents::AppendCharacterRun(
            Buffer, Typeface, PrndLabels[Slot],
            CenterX + std::cos(SlotMidRad) * 133.0f, CenterY + std::sin(SlotMidRad) * 133.0f, 12.5f,
            Selected ? CyanElectric : RgbaColor{ 0.28f, 0.36f, 0.46f, 0.88f },
            TextHorizontalAlign::Center, 0.0f, Selected ? 0.025f : 0.0f, 0.0f, {}, 0.88f);
    }
}

void ReusableClusterWidgets::AppendDirectionalHeaderStrip(
    InstrumentPrimitiveBuffer&              Buffer,
    const ProceduralTypefaceSheet&          Typeface,
    const DirectionalHeaderStripDescriptor& Descriptor)
{
    const RgbaColor TurnLit  { 0.14f, 0.92f, 0.52f, 1.0f };
    const RgbaColor TurnIdle { 0.16f, 0.30f, 0.30f, 0.78f };

    ModularGaugeComponents::AppendOrientedBar(
        Buffer, Descriptor.CenterX - 216.0f, Descriptor.CenterY, Descriptor.CenterX - 203.0f, Descriptor.CenterY,
        6.0f, Descriptor.LeftTurnLit ? TurnLit : TurnIdle, 1.0f);
    ModularGaugeComponents::AppendChevronSignal(
        Buffer, Descriptor.CenterX - 219.0f, Descriptor.CenterY, 7.5f, 2.4f, 4.8f, PiConst,
        Descriptor.LeftTurnLit ? 5.0f : 0.0f, Descriptor.LeftTurnLit ? TurnLit : TurnIdle);

    ModularGaugeComponents::AppendOrientedBar(
        Buffer, Descriptor.CenterX + 203.0f, Descriptor.CenterY, Descriptor.CenterX + 216.0f, Descriptor.CenterY,
        2.0f, Descriptor.RightTurnLit ? TurnLit : TurnIdle, 0.8f);
    ModularGaugeComponents::AppendChevronSignal(
        Buffer, Descriptor.CenterX + 219.0f, Descriptor.CenterY, 7.5f, 1.8f, 4.8f, 0.0f,
        Descriptor.RightTurnLit ? 5.0f : 0.0f, Descriptor.RightTurnLit ? TurnLit : TurnIdle);

    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, Descriptor.StatusHeadline,
        Descriptor.CenterX, Descriptor.CenterY, 13.0f, { 0.58f, 0.68f, 0.78f, 0.94f },
        TextHorizontalAlign::Center, 0.9f, -0.008f, 0.0f, {}, 0.92f);
    ModularGaugeComponents::AppendQuadraticBezier(
        Buffer, Descriptor.CenterX + 56.0f, Descriptor.CenterY + 3.0f, Descriptor.CenterX + 63.0f, Descriptor.CenterY - 7.0f, Descriptor.CenterX + 71.0f, Descriptor.CenterY + 3.0f,
        1.1f, { 0.58f, 0.68f, 0.78f, 0.9f }, { 0.58f, 0.68f, 0.78f, 0.9f });
    ModularGaugeComponents::AppendOrientedBar(
        Buffer, Descriptor.CenterX + 56.0f, Descriptor.CenterY + 3.5f, Descriptor.CenterX + 71.0f, Descriptor.CenterY + 3.5f,
        1.4f, { 0.58f, 0.68f, 0.78f, 0.9f }, 0.5f);
}

void ReusableClusterWidgets::AppendIsoTelltaleStrip(
    InstrumentPrimitiveBuffer&     Buffer,
    const ProceduralTypefaceSheet& Typeface,
    float                          OriginX,
    float                          CenterY,
    float                          StepPx)
{
    struct ClusterLampSpec
    {
        uint8_t   PictogramCode;
        float     SubVariant;
        RgbaColor LampTint;
        float     GlareIntensity;
    };
    const ClusterLampSpec Lamps[8] = {
        {  0u, 2.0f, { 0.98f, 0.24f, 0.20f, 0.92f }, 0.62f },
        {  3u, 0.0f, { 0.98f, 0.24f, 0.20f, 0.88f }, 0.52f },
        {  5u, 0.0f, { 1.00f, 0.64f, 0.12f, 0.92f }, 0.58f },
        {  6u, 0.0f, { 0.98f, 0.24f, 0.20f, 0.96f }, 0.85f },
        {  0u, 0.0f, { 1.00f, 0.64f, 0.12f, 0.96f }, 0.85f },
        { 11u, 1.0f, { 1.00f, 0.64f, 0.12f, 0.90f }, 0.58f },
        { 22u, 0.0f, { 0.18f, 0.88f, 0.34f, 0.96f }, 0.78f },
        { 14u, 0.0f, { 0.20f, 0.62f, 1.00f, 0.96f }, 0.78f },
    };
    for (int TIdx = 0; TIdx < 8; ++TIdx)
    {
        const float Tx = OriginX + static_cast<float>(TIdx) * StepPx;
        ModularGaugeComponents::AppendComplicationMotif(
            Buffer, 28u, Tx, CenterY, 32.0f, 32.0f,
            Lamps[TIdx].LampTint, Lamps[TIdx].LampTint, 0.0f, Lamps[TIdx].GlareIntensity,
            static_cast<float>(Lamps[TIdx].PictogramCode), Lamps[TIdx].SubVariant);
        if (TIdx == 4)
        {
            ModularGaugeComponents::AppendCharacterRun(
                Buffer, Typeface, "ABS", Tx, CenterY + 0.5f, 6.2f, Lamps[TIdx].LampTint, TextHorizontalAlign::Center, 0.4f);
        }
    }
}

namespace
{

float EvaluateSmoothStep01(float Edge0, float Edge1, float X) noexcept
{
    const float Span = std::max(Edge1 - Edge0, 1.0e-5f);
    const float T    = std::clamp((X - Edge0) / Span, 0.0f, 1.0f);
    return T * T * (3.0f - 2.0f * T);
}

float EvaluateEaseInOutQuint(float X) noexcept
{
    const float T = std::clamp(X, 0.0f, 1.0f);
    return (T < 0.5f)
        ? (16.0f * T * T * T * T * T)
        : (1.0f - std::pow(-2.0f * T + 2.0f, 5.0f) * 0.5f);
}

RgbaColor ScaleTintAlpha(const RgbaColor& Tint, float AlphaScale) noexcept
{
    return { Tint.Red, Tint.Green, Tint.Blue, std::clamp(Tint.Alpha * AlphaScale, 0.0f, 1.0f) };
}

} // namespace

ClusterBootThemeColors ReusableClusterWidgets::ResolveBootThemeColors(
    ClusterDesignTheme ThemeVariant) noexcept
{
    ClusterBootThemeColors Colors {};
    switch (ThemeVariant)
    {
        case ClusterDesignTheme::SportChronoGForce:
            Colors.PrimaryAccentTint    = { 0.95f, 0.31f, 0.21f, 1.00f };
            Colors.SecondaryAccentTint  = { 0.18f, 0.90f, 0.56f, 1.00f };
            Colors.PanelSurfaceTint     = { 0.036f, 0.044f, 0.058f, 0.94f };
            Colors.PanelBorderTint      = { 0.38f, 0.46f, 0.56f, 0.80f };
            Colors.TopBannerCenterY     = 38.0f;
            Colors.EnableChamferCorners = false;
            break;

        case ClusterDesignTheme::ApexHockeyRibbon:
            Colors.PrimaryAccentTint    = { 0.98f, 0.38f, 0.14f, 1.00f };
            Colors.SecondaryAccentTint  = { 0.20f, 0.92f, 0.56f, 1.00f };
            Colors.PanelSurfaceTint     = { 0.022f, 0.022f, 0.028f, 0.95f };
            Colors.PanelBorderTint      = { 0.62f, 0.28f, 0.16f, 0.84f };
            Colors.TopBannerCenterY     = 38.0f;
            Colors.EnableChamferCorners = true;
            break;

        case ClusterDesignTheme::LuxuryFiligreeMedallion:
            Colors.PrimaryAccentTint    = { 0.92f, 0.76f, 0.44f, 1.00f };
            Colors.SecondaryAccentTint  = { 0.34f, 0.76f, 0.96f, 1.00f };
            Colors.PanelSurfaceTint     = { 0.034f, 0.030f, 0.040f, 0.94f };
            Colors.PanelBorderTint      = { 0.74f, 0.58f, 0.32f, 0.82f };
            Colors.TopBannerCenterY     = 38.0f;
            Colors.EnableChamferCorners = false;
            break;

        case ClusterDesignTheme::CobaltDualDialShowcase:
        default:
            Colors.PrimaryAccentTint    = { 0.16f, 0.88f, 1.00f, 1.00f };
            Colors.SecondaryAccentTint  = { 0.20f, 0.92f, 0.62f, 1.00f };
            Colors.PanelSurfaceTint     = { 0.028f, 0.048f, 0.078f, 0.94f };
            Colors.PanelBorderTint      = { 0.18f, 0.72f, 0.96f, 0.86f };
            Colors.TopBannerCenterY     = 68.0f;
            Colors.EnableChamferCorners = true;
            break;
    }
    return Colors;
}

ClusterBootCalibrationReading ReusableClusterWidgets::ComputeBootCalibrationReading(
    float                              ElapsedBootSeconds,
    float                              TotalBootDurationSeconds,
    ClusterDesignTheme                 ThemeVariant,
    const VehicleInstrumentReading&    LiveReading,
    const HmiInteractiveConfiguration& LiveConfiguration,
    float                              LiveSmoothedRpm,
    float                              LiveSmoothedSpeedKph,
    float                              LiveSmoothedLateralG,
    float                              LiveSmoothedLongitudinalG,
    float                              LivePeakCombinedG) noexcept
{
    ClusterBootCalibrationReading Out {};
    const float Duration = std::max(TotalBootDurationSeconds, 0.5f);

    if (ElapsedBootSeconds < 0.0f || ElapsedBootSeconds >= Duration)
    {
        Out.ActivePhase              = ClusterBootPhase::Inactive;
        Out.BootSequenceActive       = false;
        Out.ElapsedBootSeconds       = Duration;
        Out.OverallProgress01        = 1.0f;
        Out.ApertureOpen01           = 1.0f;
        Out.SweepEnvelope01          = 0.0f;
        Out.LiveBlend01              = 1.0f;
        Out.CalibratedRpm            = LiveSmoothedRpm;
        Out.CalibratedSpeedKph       = LiveSmoothedSpeedKph;
        Out.CalibratedCoolantCelsius = LiveReading.CoolantTempCelsius;
        Out.CalibratedFuel01         = std::clamp(LiveReading.FuelFraction01, 0.0f, 1.0f);
        Out.CalibratedLateralG       = LiveSmoothedLateralG;
        Out.CalibratedLongitudinalG  = LiveSmoothedLongitudinalG;
        Out.CalibratedPeakG          = LivePeakCombinedG;
        Out.CalibratedGear           = LiveReading.ActiveGear;
        Out.CalibratedDriveProfile   = LiveConfiguration.DriveProfile;
        Out.CalibrationRedlineAlert  = false;
        Out.BulbCheckIlluminated     = false;
        return Out;
    }

    const float T = ElapsedBootSeconds;
    Out.BootSequenceActive = true;
    Out.ElapsedBootSeconds = T;
    Out.OverallProgress01  = std::clamp(T / Duration, 0.0f, 1.0f);
    Out.ApertureOpen01     = EvaluateSmoothStep01(0.00f, 0.46f, T);

    if (T < 0.46f)
    {
        Out.ActivePhase = ClusterBootPhase::DisplayApertureWake;
    }
    else if (T < 1.66f)
    {
        Out.ActivePhase = ClusterBootPhase::DiagnosticChecklist;
    }
    else if (T < 2.84f)
    {
        Out.ActivePhase = ClusterBootPhase::ActuatorCalibrationSweep;
    }
    else
    {
        Out.ActivePhase = ClusterBootPhase::TelemetryReadyBanner;
    }

    // Full-scale needle & ribbon sweep ceremony: 0 -> Peak (1.64..2.20s) -> Return (2.20..2.80s)
    float Sweep01 = 0.0f;
    if (T >= 1.62f && T < 2.20f)
    {
        Sweep01 = EvaluateEaseInOutQuint((T - 1.62f) / 0.58f);
    }
    else if (T >= 2.20f && T < 2.82f)
    {
        Sweep01 = 1.0f - EvaluateEaseInOutQuint((T - 2.20f) / 0.62f);
    }
    Out.SweepEnvelope01 = Sweep01;

    // Cross-fade smoothly into live telemetry across [2.24..2.86s]
    const float LiveBlend = EvaluateSmoothStep01(2.24f, 2.86f, T);
    Out.LiveBlend01       = LiveBlend;

    const float MaxDialRpm = (ThemeVariant == ClusterDesignTheme::ApexHockeyRibbon ||
                              ThemeVariant == ClusterDesignTheme::CobaltDualDialShowcase)
        ? 9000.0f
        : ((ThemeVariant == ClusterDesignTheme::LuxuryFiligreeMedallion) ? 8000.0f : std::max(8000.0f, LiveReading.MaximumRpm));

    const float MaxDialSpeedKph = (ThemeVariant == ClusterDesignTheme::CobaltDualDialShowcase)
        ? 180.0f
        : ((ThemeVariant == ClusterDesignTheme::ApexHockeyRibbon) ? 299.0f : 260.0f);

    const float SweepRpm      = Sweep01 * MaxDialRpm;
    const float SweepSpeedKph = Sweep01 * MaxDialSpeedKph;

    Out.CalibratedRpm      = SweepRpm * (1.0f - LiveBlend) + LiveSmoothedRpm * LiveBlend;
    Out.CalibratedSpeedKph = SweepSpeedKph * (1.0f - LiveBlend) + LiveSmoothedSpeedKph * LiveBlend;

    // Auxiliary thermal & fuel bar diagnostic verification ramp during checklist + sweep
    float SensorBar01 = 0.0f;
    if (T >= 0.56f && T < 1.38f)
    {
        SensorBar01 = EvaluateSmoothStep01(0.56f, 1.24f, T);
    }
    else if (T >= 1.38f && T < 2.24f)
    {
        SensorBar01 = 1.0f;
    }
    else if (T >= 2.24f)
    {
        SensorBar01 = 1.0f - LiveBlend;
    }

    const float TestCoolantC     = 40.0f + SensorBar01 * 74.0f; // Sweeps 40^C -> 114^C (verifying high-temp warning tint)
    const float LiveFuelClamped  = std::clamp(LiveReading.FuelFraction01, 0.0f, 1.0f);
    Out.CalibratedCoolantCelsius = TestCoolantC * (1.0f - LiveBlend) + LiveReading.CoolantTempCelsius * LiveBlend;
    Out.CalibratedFuel01         = SensorBar01 * (1.0f - LiveBlend) + LiveFuelClamped * LiveBlend;

    // Inertial G-Meter 360-degree circular calibration trace during sweep phase
    float OrbitLatG  = 0.0f;
    float OrbitLonG  = 0.0f;
    float OrbitPeakG = 0.0f;
    if (T >= 1.66f && T < 2.72f)
    {
        const float OrbitPhase = (T - 1.66f) / 1.06f;
        const float OrbitAmp   = std::sin(OrbitPhase * PiConst);
        const float OrbitAngle = -0.5f * PiConst + OrbitPhase * 2.0f * PiConst;
        OrbitLatG  = std::cos(OrbitAngle) * OrbitAmp;
        OrbitLonG  = std::sin(OrbitAngle) * OrbitAmp;
        OrbitPeakG = EvaluateSmoothStep01(1.66f, 2.18f, T);
    }
    Out.CalibratedLateralG      = OrbitLatG * (1.0f - LiveBlend) + LiveSmoothedLateralG * LiveBlend;
    Out.CalibratedLongitudinalG = OrbitLonG * (1.0f - LiveBlend) + LiveSmoothedLongitudinalG * LiveBlend;
    Out.CalibratedPeakG         = OrbitPeakG * (1.0f - LiveBlend) + LivePeakCombinedG * LiveBlend;

    // Sequential transmission gear & drive-profile verification step
    if (T < 0.62f)
    {
        Out.CalibratedGear = 0;
    }
    else if (T < 2.48f)
    {
        constexpr int32_t GearSteps[8] = { -1, 0, 1, 2, 3, 4, 5, 6 };
        const int StepIdx  = std::clamp(static_cast<int>((T - 0.62f) / 0.23f), 0, 7);
        Out.CalibratedGear = GearSteps[StepIdx];
    }
    else
    {
        Out.CalibratedGear = LiveReading.ActiveGear;
    }

    if (T >= 0.72f && T < 1.68f)
    {
        const int ProfileStep = std::clamp(static_cast<int>((T - 0.72f) / 0.24f), 0, 3);
        Out.CalibratedDriveProfile = static_cast<VehicleDriveProfile>(ProfileStep);
    }
    else
    {
        Out.CalibratedDriveProfile = LiveConfiguration.DriveProfile;
    }

    Out.CalibrationRedlineAlert = (T >= 2.08f && T <= 2.30f);
    Out.BulbCheckIlluminated    = (T >= 0.28f && T <= 1.68f);
    return Out;
}

void ReusableClusterWidgets::AppendCheckSymbol(
    InstrumentPrimitiveBuffer& Buffer,
    float                      CenterX,
    float                      CenterY,
    float                      ExtentPx,
    const RgbaColor&           SymbolTint)
{
    const float S  = ExtentPx;
    const float X0 = CenterX - 0.42f * S;
    const float Y0 = CenterY + 0.04f * S;
    const float X1 = CenterX - 0.10f * S;
    const float Y1 = CenterY + 0.36f * S;
    const float X2 = CenterX + 0.46f * S;
    const float Y2 = CenterY - 0.34f * S;
    const float W  = std::max(1.5f, 0.19f * S);

    ModularGaugeComponents::AppendOrientedBar(Buffer, X0, Y0, X1, Y1, W, SymbolTint, W * 0.45f, 2.0f);
    ModularGaugeComponents::AppendOrientedBar(Buffer, X1, Y1, X2, Y2, W, SymbolTint, W * 0.45f, 2.0f);
}

void ReusableClusterWidgets::AppendBootDiagnosticOverlay(
    InstrumentPrimitiveBuffer&             Buffer,
    const ProceduralTypefaceSheet&         Typeface,
    const BootDiagnosticOverlayDescriptor& Descriptor)
{
    if (Descriptor.ActivePhase == ClusterBootPhase::Inactive)
    {
        return;
    }

    const float WidthF  = static_cast<float>(Buffer.QueryWidthPx());
    const float HeightF = static_cast<float>(Buffer.QueryHeightPx());
    const float T       = Descriptor.ElapsedBootSeconds;
    const ClusterBootThemeColors Colors = ResolveBootThemeColors(Descriptor.ThemeVariant);

    // Subtle full-binnacle obsidian dim veil during POST checklist [0.05..1.78s] so wake rings & diagnostic text pop cleanly
    if (T < 1.78f)
    {
        const float VeilAlpha = 0.68f * (1.0f - EvaluateSmoothStep01(1.48f, 1.78f, T));
        PanelBoxParameters PostVeil {};
        PostVeil.CenterX        = 0.5f * WidthF;
        PostVeil.CenterY        = 0.5f * HeightF;
        PostVeil.WidthPx        = WidthF;
        PostVeil.HeightPx       = HeightF;
        PostVeil.CornerRadiusPx = 16.0f;
        PostVeil.PrimaryColor   = { 0.006f, 0.008f, 0.014f, VeilAlpha };
        PostVeil.SecondaryColor = PostVeil.PrimaryColor;
        ModularGaugeComponents::AppendRoundedPanel(Buffer, PostVeil);
    }

    // 1. Bespoke per-theme radial / ribbon wake trace rings during cold power-on & diagnostics [0.06..1.86s]
    if (T >= 0.05f && T < 1.88f)
    {
        const float WakeFade  = EvaluateSmoothStep01(0.05f, 0.22f, T) * (1.0f - EvaluateSmoothStep01(1.48f, 1.88f, T));
        const float WakeSweep = EvaluateSmoothStep01(0.06f, 1.18f, T);

        if (Descriptor.ThemeVariant == ClusterDesignTheme::SportChronoGForce)
        {
            RadialArcParameters DialTrace {};
            DialTrace.CenterX          = 376.0f;
            DialTrace.CenterY          = 248.0f;
            DialTrace.InnerRadiusPx    = 233.0f;
            DialTrace.OuterRadiusPx    = 236.0f;
            DialTrace.StartAngleRad    = -0.5f * PiConst;
            DialTrace.SweepAngleRad    = 2.0f * PiConst * WakeSweep;
            DialTrace.HaloRadiusPx     = 6.0f;
            DialTrace.RoundCapsEnabled = true;
            DialTrace.StartColor       = ScaleTintAlpha(Colors.PrimaryAccentTint, 0.35f * WakeFade);
            DialTrace.EndColor         = ScaleTintAlpha(Colors.PrimaryAccentTint, 0.95f * WakeFade);
            ModularGaugeComponents::AppendRadialArc(Buffer, DialTrace);

            RadialArcParameters LoadTrace {};
            LoadTrace.CenterX          = 1004.0f;
            LoadTrace.CenterY          = 248.0f;
            LoadTrace.InnerRadiusPx    = 110.5f;
            LoadTrace.OuterRadiusPx    = 113.0f;
            LoadTrace.StartAngleRad    = 0.5f * PiConst - T * 2.6f;
            LoadTrace.SweepAngleRad    = 1.45f * PiConst * WakeSweep;
            LoadTrace.HaloRadiusPx     = 5.0f;
            LoadTrace.RoundCapsEnabled = true;
            LoadTrace.StartColor       = ScaleTintAlpha(Colors.SecondaryAccentTint, 0.25f * WakeFade);
            LoadTrace.EndColor         = ScaleTintAlpha(Colors.PrimaryAccentTint, 0.90f * WakeFade);
            ModularGaugeComponents::AppendRadialArc(Buffer, LoadTrace);
        }
        else if (Descriptor.ThemeVariant == ClusterDesignTheme::ApexHockeyRibbon)
        {
            const float MaxStation = WakeSweep * 9.0f;
            float PrevTx = 0.0f, PrevTy = 0.0f, PrevBx = 0.0f, PrevBy = 0.0f;
            EvaluateCurvedRibbonRails(0.0f, PrevTx, PrevTy, PrevBx, PrevBy);
            for (int Seg = 1; Seg <= 18; ++Seg)
            {
                const float St = MaxStation * (static_cast<float>(Seg) / 18.0f);
                float CurTx = 0.0f, CurTy = 0.0f, CurBx = 0.0f, CurBy = 0.0f;
                EvaluateCurvedRibbonRails(St, CurTx, CurTy, CurBx, CurBy);
                ModularGaugeComponents::AppendOrientedBar(
                    Buffer, PrevTx, PrevTy, CurTx, CurTy, 2.2f,
                    ScaleTintAlpha(Colors.PrimaryAccentTint, 0.85f * WakeFade), 0.8f, 5.0f);
                PrevTx = CurTx;
                PrevTy = CurTy;
            }
        }
        else if (Descriptor.ThemeVariant == ClusterDesignTheme::LuxuryFiligreeMedallion)
        {
            RadialArcParameters OuterGold {};
            OuterGold.CenterX          = 640.0f;
            OuterGold.CenterY          = 264.0f;
            OuterGold.InnerRadiusPx    = 222.5f;
            OuterGold.OuterRadiusPx    = 225.0f;
            OuterGold.StartAngleRad    = -0.5f * PiConst + T * 1.4f;
            OuterGold.SweepAngleRad    = 2.0f * PiConst * WakeSweep;
            OuterGold.HaloRadiusPx     = 6.0f;
            OuterGold.RoundCapsEnabled = true;
            OuterGold.StartColor       = ScaleTintAlpha(Colors.SecondaryAccentTint, 0.35f * WakeFade);
            OuterGold.EndColor         = ScaleTintAlpha(Colors.PrimaryAccentTint, 0.95f * WakeFade);
            ModularGaugeComponents::AppendRadialArc(Buffer, OuterGold);

            RadialArcParameters InnerSapphire {};
            InnerSapphire.CenterX          = 640.0f;
            InnerSapphire.CenterY          = 264.0f;
            InnerSapphire.InnerRadiusPx    = 230.0f;
            InnerSapphire.OuterRadiusPx    = 231.8f;
            InnerSapphire.StartAngleRad    = 0.5f * PiConst - T * 1.8f;
            InnerSapphire.SweepAngleRad    = -1.65f * PiConst * WakeSweep;
            InnerSapphire.HaloRadiusPx     = 4.5f;
            InnerSapphire.RoundCapsEnabled = true;
            InnerSapphire.StartColor       = ScaleTintAlpha(Colors.PrimaryAccentTint, 0.25f * WakeFade);
            InnerSapphire.EndColor         = ScaleTintAlpha(Colors.SecondaryAccentTint, 0.88f * WakeFade);
            ModularGaugeComponents::AppendRadialArc(Buffer, InnerSapphire);
        }
        else
        {
            const float DialCentersX[2] = { 258.0f, 1022.0f };
            for (int DIdx = 0; DIdx < 2; ++DIdx)
            {
                const float Dir = (DIdx == 0) ? 1.0f : -1.0f;
                RadialArcParameters RadarSweep {};
                RadarSweep.CenterX          = DialCentersX[DIdx];
                RadarSweep.CenterY          = 246.0f;
                RadarSweep.InnerRadiusPx    = 201.0f;
                RadarSweep.OuterRadiusPx    = 203.8f;
                RadarSweep.StartAngleRad    = -0.5f * PiConst + Dir * T * 2.2f;
                RadarSweep.SweepAngleRad    = Dir * 1.75f * PiConst * WakeSweep;
                RadarSweep.HaloRadiusPx     = 6.0f;
                RadarSweep.RoundCapsEnabled = true;
                RadarSweep.StartColor       = ScaleTintAlpha(Colors.PrimaryAccentTint, 0.25f * WakeFade);
                RadarSweep.EndColor         = ScaleTintAlpha(Colors.PrimaryAccentTint, 0.96f * WakeFade);
                ModularGaugeComponents::AppendRadialArc(Buffer, RadarSweep);
            }
        }
    }

    // 2. Photonic OLED Aperture Wake Curtains & Horizontal Ignition Scanlines [0.00..0.52s]
    if (T < 0.54f)
    {
        const float OpenFrac    = Descriptor.ApertureOpen01;
        const float HalfGapPx   = 2.0f + OpenFrac * (0.5f * HeightF + 6.0f);
        const float CurtainH    = std::max(0.0f, 0.5f * HeightF - HalfGapPx);
        const float ScanFade    = 1.0f - EvaluateSmoothStep01(0.36f, 0.54f, T);

        if (CurtainH > 0.5f)
        {
            PanelBoxParameters TopCurtain {};
            TopCurtain.CenterX      = 0.5f * WidthF;
            TopCurtain.CenterY      = 0.5f * CurtainH;
            TopCurtain.WidthPx      = WidthF;
            TopCurtain.HeightPx     = CurtainH;
            TopCurtain.PrimaryColor = { 0.006f, 0.008f, 0.012f, 0.99f };
            TopCurtain.SecondaryColor = TopCurtain.PrimaryColor;
            ModularGaugeComponents::AppendRoundedPanel(Buffer, TopCurtain);

            PanelBoxParameters BotCurtain = TopCurtain;
            BotCurtain.CenterY            = HeightF - 0.5f * CurtainH;
            ModularGaugeComponents::AppendRoundedPanel(Buffer, BotCurtain);
        }

        const float TopScanY = std::clamp(0.5f * HeightF - HalfGapPx, 4.0f, HeightF - 4.0f);
        const float BotScanY = std::clamp(0.5f * HeightF + HalfGapPx, 4.0f, HeightF - 4.0f);
        const RgbaColor ScanTint = ScaleTintAlpha(Colors.PrimaryAccentTint, 0.92f * ScanFade);
        ModularGaugeComponents::AppendOrientedBar(Buffer, 40.0f, TopScanY, WidthF - 40.0f, TopScanY, 2.2f, ScanTint, 0.8f, 7.0f);
        ModularGaugeComponents::AppendOrientedBar(Buffer, 40.0f, BotScanY, WidthF - 40.0f, BotScanY, 2.2f, ScanTint, 0.8f, 7.0f);
    }

    // 3. Center 6-Channel ECU Diagnostic Self-Check Panel [0.14..1.78s]
    if (T >= 0.14f && T < 1.78f)
    {
        const float PanelAlpha = EvaluateSmoothStep01(0.14f, 0.30f, T) * (1.0f - EvaluateSmoothStep01(1.56f, 1.78f, T));
        const float EntryLift  = (1.0f - EvaluateSmoothStep01(0.14f, 0.34f, T)) * 14.0f
                               - EvaluateSmoothStep01(1.54f, 1.78f, T) * 28.0f;

        const float PanelCx = 0.5f * WidthF;
        const float PanelCy = 246.0f + EntryLift;
        const float PanelW  = 512.0f;
        const float PanelH  = 296.0f;
        const float LeftX   = PanelCx - 0.5f * PanelW;
        const float RightX  = PanelCx + 0.5f * PanelW;
        const float TopY    = PanelCy - 0.5f * PanelH;

        PanelBoxParameters DiagPanel {};
        DiagPanel.CenterX           = PanelCx;
        DiagPanel.CenterY           = PanelCy;
        DiagPanel.WidthPx           = PanelW;
        DiagPanel.HeightPx          = PanelH;
        DiagPanel.CornerRadiusPx    = Colors.EnableChamferCorners ? 20.0f : 16.0f;
        DiagPanel.BorderThicknessPx = 1.6f;
        DiagPanel.ChamferCorners    = Colors.EnableChamferCorners;
        DiagPanel.HaloRadiusPx      = 10.0f;
        DiagPanel.Gradient          = BoxGradientDirection::VerticalLinear;
        DiagPanel.PrimaryColor      = ScaleTintAlpha(Colors.PanelSurfaceTint, PanelAlpha);
        DiagPanel.SecondaryColor    = ScaleTintAlpha(Colors.PanelBorderTint, PanelAlpha);
        ModularGaugeComponents::AppendRoundedPanel(Buffer, DiagPanel);

        // Glowing top header accent bar
        ModularGaugeComponents::AppendOrientedBar(
            Buffer, LeftX + 26.0f, TopY + 1.5f, RightX - 26.0f, TopY + 1.5f,
            2.4f, ScaleTintAlpha(Colors.PrimaryAccentTint, 0.96f * PanelAlpha), 0.6f, 5.5f);

        const char* HeaderTitle = "CHRONO TELEMETRY ECU v4.2";
        if (Descriptor.ThemeVariant == ClusterDesignTheme::ApexHockeyRibbon)
        {
            HeaderTitle = "TRACK RIBBON ECU v4.2";
        }
        else if (Descriptor.ThemeVariant == ClusterDesignTheme::LuxuryFiligreeMedallion)
        {
            HeaderTitle = "HOROLOGICAL CALIBRE v4.2";
        }
        else if (Descriptor.ThemeVariant == ClusterDesignTheme::CobaltDualDialShowcase)
        {
            HeaderTitle = "COBALT DUAL-BUS ECU v4.2";
        }

        const float CheckProgress01 = EvaluateSmoothStep01(0.24f, 1.48f, T);
        char PctBuf[16] {};
        std::snprintf(PctBuf, sizeof(PctBuf), "POST %02d%%", static_cast<int>(std::lround(CheckProgress01 * 100.0f)));

        ModularGaugeComponents::AppendCharacterRun(
            Buffer, Typeface, HeaderTitle, LeftX + 24.0f, TopY + 25.0f, 15.0f,
            ScaleTintAlpha({ 0.96f, 0.98f, 1.00f, 1.00f }, PanelAlpha),
            TextHorizontalAlign::Left, 1.2f, 0.01f, 0.0f, {}, 0.90f);
        ModularGaugeComponents::AppendCharacterRun(
            Buffer, Typeface, PctBuf, RightX - 24.0f, TopY + 25.0f, 14.0f,
            ScaleTintAlpha(Colors.PrimaryAccentTint, PanelAlpha),
            TextHorizontalAlign::Right, 1.0f, 0.01f, 0.0f, {}, 0.90f);

        ModularGaugeComponents::AppendCharacterRun(
            Buffer, Typeface, "POWER-ON DIAGNOSTICS  //  CAN-FD 8.0M  //  ASIL-D CRC",
            LeftX + 24.0f, TopY + 45.0f, 10.5f,
            ScaleTintAlpha({ 0.56f, 0.64f, 0.74f, 0.92f }, PanelAlpha),
            TextHorizontalAlign::Left, 0.9f, 0.0f, 0.0f, {}, 0.88f);

        // Progress track & active fill bar
        const float BarLeftX  = LeftX + 24.0f;
        const float BarRightX = RightX - 24.0f;
        const float BarY      = TopY + 61.0f;
        ModularGaugeComponents::AppendOrientedBar(
            Buffer, BarLeftX, BarY, BarRightX, BarY, 3.4f,
            ScaleTintAlpha({ 0.16f, 0.20f, 0.26f, 0.90f }, PanelAlpha), 1.6f, 0.0f);
        if (CheckProgress01 > 0.01f)
        {
            const float FillEndX = BarLeftX + (BarRightX - BarLeftX) * CheckProgress01;
            ModularGaugeComponents::AppendOrientedBar(
                Buffer, BarLeftX, BarY, FillEndX, BarY, 3.4f,
                ScaleTintAlpha(Colors.PrimaryAccentTint, PanelAlpha), 1.6f, 4.5f);
        }

        struct DiagnosticRowSpec
        {
            const char* ChannelTitle;
            const char* NominalDetail;
            uint8_t     IsoPictogramCode;
            float       IsoSubVariant;
        };
        constexpr DiagnosticRowSpec Rows[6] = {
            { "01  POWERTRAIN CAN-FD",  "8.0M SYNC",  3u, 0.0f },
            { "02  IGNITION INJECTION", "ECU LOCK",   5u, 0.0f },
            { "03  THERMAL OIL CIRCUIT","90^C NOM",   6u, 0.0f },
            { "04  FUEL BOOST RAIL",    "4.2 BAR",    0u, 2.0f },
            { "05  ABS ESC DYNAMICS",   "4CH ARMED",  0u, 0.0f },
            { "06  OPTICAL ACTUATORS",  "SWEEP RDY", 11u, 1.0f },
        };

        const RgbaColor VerifiedEmerald { 0.18f, 0.92f, 0.56f, 1.00f };
        const RgbaColor ScanningAmber   { 1.00f, 0.68f, 0.18f, 1.00f };

        for (int RIdx = 0; RIdx < 6; ++RIdx)
        {
            const float RowStartT = 0.28f + static_cast<float>(RIdx) * 0.18f;
            const float RowEndT   = RowStartT + 0.20f;
            const float RowProg   = std::clamp((T - RowStartT) / (RowEndT - RowStartT), 0.0f, 1.0f);
            const float RowY      = TopY + 86.0f + static_cast<float>(RIdx) * 26.5f;
            const float IconCx    = LeftX + 34.0f;

            if (RowProg >= 1.0f)
            {
                PanelBoxParameters OkDisc {};
                OkDisc.CenterX        = IconCx;
                OkDisc.CenterY        = RowY;
                OkDisc.WidthPx        = 16.0f;
                OkDisc.HeightPx       = 16.0f;
                OkDisc.CornerRadiusPx = 8.0f;
                OkDisc.HaloRadiusPx   = 3.5f;
                OkDisc.PrimaryColor   = ScaleTintAlpha({ 0.10f, 0.42f, 0.28f, 0.95f }, PanelAlpha);
                OkDisc.SecondaryColor = OkDisc.PrimaryColor;
                ModularGaugeComponents::AppendRoundedPanel(Buffer, OkDisc);
                AppendCheckSymbol(Buffer, IconCx, RowY, 9.5f, ScaleTintAlpha(VerifiedEmerald, PanelAlpha));
            }
            else if (RowProg > 0.0f)
            {
                RadialArcParameters SpinArc {};
                SpinArc.CenterX          = IconCx;
                SpinArc.CenterY          = RowY;
                SpinArc.InnerRadiusPx    = 5.6f;
                SpinArc.OuterRadiusPx    = 7.8f;
                SpinArc.StartAngleRad    = T * 11.0f;
                SpinArc.SweepAngleRad    = 4.2f;
                SpinArc.HaloRadiusPx     = 3.0f;
                SpinArc.RoundCapsEnabled = true;
                SpinArc.StartColor       = ScaleTintAlpha(ScanningAmber, 0.35f * PanelAlpha);
                SpinArc.EndColor         = ScaleTintAlpha(ScanningAmber, PanelAlpha);
                ModularGaugeComponents::AppendRadialArc(Buffer, SpinArc);
            }
            else
            {
                RadialArcParameters IdleRing {};
                IdleRing.CenterX       = IconCx;
                IdleRing.CenterY       = RowY;
                IdleRing.InnerRadiusPx = 5.8f;
                IdleRing.OuterRadiusPx = 7.2f;
                IdleRing.StartAngleRad = 0.0f;
                IdleRing.SweepAngleRad = 2.0f * PiConst;
                IdleRing.StartColor    = ScaleTintAlpha({ 0.28f, 0.34f, 0.42f, 0.72f }, PanelAlpha);
                IdleRing.EndColor      = IdleRing.StartColor;
                ModularGaugeComponents::AppendRadialArc(Buffer, IdleRing);
            }

            const RgbaColor TitleTint = (RowProg >= 1.0f)
                ? RgbaColor{ 0.92f, 0.96f, 1.00f, 0.98f }
                : ((RowProg > 0.0f) ? RgbaColor{ 1.00f, 0.88f, 0.62f, 0.98f } : RgbaColor{ 0.44f, 0.50f, 0.58f, 0.82f });

            ModularGaugeComponents::AppendCharacterRun(
                Buffer, Typeface, Rows[RIdx].ChannelTitle, LeftX + 54.0f, RowY, 12.8f,
                ScaleTintAlpha(TitleTint, PanelAlpha), TextHorizontalAlign::Left, 0.7f, 0.0f, 0.0f, {}, 0.88f);

            ModularGaugeComponents::AppendCharacterRun(
                Buffer, Typeface, Rows[RIdx].NominalDetail, RightX - 78.0f, RowY, 11.8f,
                ScaleTintAlpha({ 0.56f, 0.65f, 0.76f, 0.90f }, PanelAlpha),
                TextHorizontalAlign::Right, 0.6f, 0.0f, 0.0f, {}, 0.86f);

            const char* StatusWord = (RowProg >= 1.0f) ? "OK" : ((RowProg > 0.0f) ? "TEST" : "WAIT");
            const RgbaColor StatusTint = (RowProg >= 1.0f)
                ? VerifiedEmerald
                : ((RowProg > 0.0f) ? ScanningAmber : RgbaColor{ 0.36f, 0.42f, 0.50f, 0.78f });
            ModularGaugeComponents::AppendCharacterRun(
                Buffer, Typeface, StatusWord, RightX - 24.0f, RowY, 12.4f,
                ScaleTintAlpha(StatusTint, PanelAlpha), TextHorizontalAlign::Right, 0.8f, 0.01f, 0.0f, {}, 0.88f);

            // Bottom ISO Warning Lamp Self-Check Strip: lights amber/crimson during bulb-check, extinguishes once verified OK
            const float LampX    = PanelCx - 135.0f + static_cast<float>(RIdx) * 54.0f;
            const float LampY    = TopY + PanelH - 25.0f;
            const bool  Verified = (RowProg >= 1.0f);
            const RgbaColor LampTint = Verified
                ? ScaleTintAlpha(VerifiedEmerald, 0.36f * PanelAlpha)
                : ScaleTintAlpha((RIdx % 2 == 0) ? RgbaColor{ 0.98f, 0.32f, 0.22f, 0.96f } : ScanningAmber, PanelAlpha);
            ModularGaugeComponents::AppendComplicationMotif(
                Buffer, 28u, LampX, LampY, 22.0f, 22.0f,
                LampTint, LampTint, 0.0f, Verified ? 0.15f : 0.72f,
                static_cast<float>(Rows[RIdx].IsoPictogramCode), Rows[RIdx].IsoSubVariant);
        }
    }

    // 4. Compact Top Calibration Sweep & Telemetry Ready Banner [1.62..3.40s] — keeps all dials 100% unobstructed!
    if (T >= 1.62f)
    {
        const float BannerAlpha = EvaluateSmoothStep01(1.62f, 1.82f, T) * (1.0f - EvaluateSmoothStep01(3.04f, 3.40f, T));
        const float SlideUpPx   = EvaluateSmoothStep01(3.02f, 3.40f, T) * 18.0f;
        const float BannerCx    = 0.5f * WidthF;
        const float BannerCy    = Colors.TopBannerCenterY - SlideUpPx;
        const float BannerW     = 476.0f;
        const float BannerH     = 44.0f;
        const bool  SweepDone   = (T >= 2.82f);

        const RgbaColor VerifiedEmerald { 0.18f, 0.92f, 0.56f, 1.00f };
        const RgbaColor BannerAccent = SweepDone ? VerifiedEmerald : Colors.PrimaryAccentTint;

        PanelBoxParameters TopBanner {};
        TopBanner.CenterX           = BannerCx;
        TopBanner.CenterY           = BannerCy;
        TopBanner.WidthPx           = BannerW;
        TopBanner.HeightPx          = BannerH;
        TopBanner.CornerRadiusPx    = Colors.EnableChamferCorners ? 14.0f : 22.0f;
        TopBanner.BorderThicknessPx = 1.4f;
        TopBanner.ChamferCorners    = Colors.EnableChamferCorners;
        TopBanner.HaloRadiusPx      = 6.0f;
        TopBanner.Gradient          = BoxGradientDirection::VerticalLinear;
        TopBanner.PrimaryColor      = ScaleTintAlpha(Colors.PanelSurfaceTint, BannerAlpha);
        TopBanner.SecondaryColor    = ScaleTintAlpha(BannerAccent, 0.78f * BannerAlpha);
        ModularGaugeComponents::AppendRoundedPanel(Buffer, TopBanner);

        const float SymbolCenterX = BannerCx - 0.5f * BannerW + 26.0f;
        if (SweepDone)
        {
            PanelBoxParameters ReadyDisc {};
            ReadyDisc.CenterX        = SymbolCenterX;
            ReadyDisc.CenterY        = BannerCy - 3.0f;
            ReadyDisc.WidthPx        = 17.0f;
            ReadyDisc.HeightPx       = 17.0f;
            ReadyDisc.CornerRadiusPx = 8.5f;
            ReadyDisc.HaloRadiusPx   = 4.0f;
            ReadyDisc.PrimaryColor   = ScaleTintAlpha({ 0.10f, 0.44f, 0.28f, 0.96f }, BannerAlpha);
            ReadyDisc.SecondaryColor = ReadyDisc.PrimaryColor;
            ModularGaugeComponents::AppendRoundedPanel(Buffer, ReadyDisc);
            AppendCheckSymbol(Buffer, SymbolCenterX, BannerCy - 3.0f, 10.0f, ScaleTintAlpha(VerifiedEmerald, BannerAlpha));
        }
        else
        {
            RadialArcParameters SweepSpin {};
            SweepSpin.CenterX          = SymbolCenterX;
            SweepSpin.CenterY          = BannerCy - 3.0f;
            SweepSpin.InnerRadiusPx    = 5.8f;
            SweepSpin.OuterRadiusPx    = 8.2f;
            SweepSpin.StartAngleRad    = T * 9.5f;
            SweepSpin.SweepAngleRad    = 4.4f;
            SweepSpin.HaloRadiusPx     = 3.5f;
            SweepSpin.RoundCapsEnabled = true;
            SweepSpin.StartColor       = ScaleTintAlpha(Colors.PrimaryAccentTint, 0.30f * BannerAlpha);
            SweepSpin.EndColor         = ScaleTintAlpha(Colors.PrimaryAccentTint, BannerAlpha);
            ModularGaugeComponents::AppendRadialArc(Buffer, SweepSpin);
        }

        const char* BannerText = SweepDone
            ? "ALL 6 DIAGNOSTICS NOMINAL  //  READY"
            : "GAUGE CALIBRATION SWEEP  //  6/6 OK";
        ModularGaugeComponents::AppendCharacterRun(
            Buffer, Typeface, BannerText, SymbolCenterX + 18.0f, BannerCy - 3.5f, 12.8f,
            ScaleTintAlpha({ 0.95f, 0.98f, 1.00f, 1.00f }, BannerAlpha),
            TextHorizontalAlign::Left, 0.8f, 0.01f, 0.0f, {}, 0.88f);

        const float SweepPct01 = SweepDone ? 1.0f : EvaluateSmoothStep01(1.62f, 2.82f, T);
        char SweepPctBuf[12] {};
        std::snprintf(SweepPctBuf, sizeof(SweepPctBuf), "%d%%", static_cast<int>(std::lround(SweepPct01 * 100.0f)));
        ModularGaugeComponents::AppendCharacterRun(
            Buffer, Typeface, SweepPctBuf, BannerCx + 0.5f * BannerW - 20.0f, BannerCy - 3.5f, 12.4f,
            ScaleTintAlpha(BannerAccent, BannerAlpha),
            TextHorizontalAlign::Right, 0.6f, 0.01f, 0.0f, {}, 0.88f);

        // Bottom thin progress strip inside top banner
        const float StripX0 = BannerCx - 0.5f * BannerW + 22.0f;
        const float StripX1 = BannerCx + 0.5f * BannerW - 22.0f;
        const float StripY  = BannerCy + 13.5f;
        ModularGaugeComponents::AppendOrientedBar(
            Buffer, StripX0, StripY, StripX1, StripY, 2.2f,
            ScaleTintAlpha({ 0.16f, 0.20f, 0.26f, 0.85f }, BannerAlpha), 1.0f, 0.0f);
        ModularGaugeComponents::AppendOrientedBar(
            Buffer, StripX0, StripY, StripX0 + (StripX1 - StripX0) * SweepPct01, StripY, 2.2f,
            ScaleTintAlpha(BannerAccent, BannerAlpha), 1.0f, 3.5f);
    }
}

} // namespace Frontier::Components::Instrumentation
