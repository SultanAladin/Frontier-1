/*============================================================================================================================================
                                                 DASHBOARDWIDGETOVERLAYENCODER.CPP
============================================================================================================================================*/
// 🧩 Modular GPU encoder for Surface 4: On-Screen Automotive Complication Widgets, Bento Cards & 1-5s Self-Destructing Popups

#include "Engine/Components/Instrumentation/DashboardWidgetOverlayEncoder.h"
#include "Engine/Components/Instrumentation/ModularGaugeComponents.h"
#include <algorithm>
#include <cmath>
#include <cstdio>

namespace Frontier::Components::Instrumentation
{
namespace
{

constexpr float PiVal    = 3.14159265358979323846f;
constexpr float DegToRad = PiVal / 180.0f;

void AppendAngledStroke(
    InstrumentPrimitiveBuffer& OutBuffer,
    float                      X0,
    float                      Y0,
    float                      X1,
    float                      Y1,
    float                      ThicknessPx,
    const RgbaColor&           PrimaryColor,
    float                      CornerRadiusPx = 1.0f,
    float                      HaloRadiusPx   = 0.0f)
{
    const float Dx  = X1 - X0;
    const float Dy  = Y1 - Y0;
    const float Len = std::hypot(Dx, Dy);
    if (Len < 0.2f)
    {
        return;
    }

    PanelBoxParameters Seg {};
    Seg.CenterX         = 0.5f * (X0 + X1);
    Seg.CenterY         = 0.5f * (Y0 + Y1);
    Seg.WidthPx         = Len;
    Seg.HeightPx        = ThicknessPx;
    Seg.RotationRadians = std::atan2(Dy, Dx);
    Seg.CornerRadiusPx  = CornerRadiusPx;
    Seg.HaloRadiusPx   = HaloRadiusPx;
    Seg.PrimaryColor   = PrimaryColor;
    Seg.SecondaryColor = PrimaryColor;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Seg);
}

void AppendObsidianComplicationShell(
    InstrumentPrimitiveBuffer& OutBuffer,
    float                      Cx,
    float                      Cy,
    float                      RadiusPx,
    float                      AlphaScale)
{
    PanelBoxParameters Shell {};
    Shell.CenterX           = Cx;
    Shell.CenterY           = Cy;
    Shell.WidthPx           = RadiusPx * 2.0f;
    Shell.HeightPx          = RadiusPx * 2.0f;
    Shell.CornerRadiusPx    = RadiusPx;
    Shell.BorderThicknessPx = 1.5f;
    Shell.Gradient          = BoxGradientDirection::VerticalLinear;
    Shell.PrimaryColor      = { 0.068f, 0.075f, 0.102f, 0.94f * AlphaScale };
    Shell.SecondaryColor    = { 0.17f, 0.19f, 0.25f, 0.88f * AlphaScale };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Shell);
}

// 1. Liquid-Wave Fuel Complication (Redesigned from Image 2 '1.2L' droplet + sloshing liquid sphere)
void EncodeFuelLiquidComplication(
    InstrumentPrimitiveBuffer&     OutBuffer,
    const ProceduralTypefaceSheet& Typeface,
    float                          Cx,
    float                          Cy,
    float                          RadiusPx,
    float                          FuelFraction01,
    double                         ElapsedSec,
    float                          AlphaScale)
{
    AppendObsidianComplicationShell(OutBuffer, Cx, Cy, RadiusPx, AlphaScale);

    const float ClampedFuel = std::clamp(FuelFraction01, 0.04f, 1.0f);
    const bool  LowReserve  = (FuelFraction01 <= 0.18f);
    const float InnerR      = RadiusPx - 4.0f;
    const float SloshPx     = std::sin(static_cast<float>(ElapsedSec) * 2.8f) * 2.5f * (RadiusPx / 48.0f);
    const float WaveTopY    = Cy + InnerR * (0.72f - 1.32f * ClampedFuel) + SloshPx;

    const RgbaColor WaveBright = LowReserve
        ? RgbaColor{ 1.00f, 0.64f, 0.18f, 0.92f * AlphaScale }
        : RgbaColor{ 0.30f, 0.80f, 0.98f, 0.88f * AlphaScale };
    const RgbaColor WaveDeep   = LowReserve
        ? RgbaColor{ 0.42f, 0.14f, 0.04f, 0.92f * AlphaScale }
        : RgbaColor{ 0.05f, 0.22f, 0.36f, 0.90f * AlphaScale };

    // Scissor-clipped lower liquid hemisphere
    OutBuffer.PushClipRegion({ Cx - InnerR, WaveTopY, Cx + InnerR, Cy + InnerR });
    PanelBoxParameters LiquidBody {};
    LiquidBody.CenterX        = Cx;
    LiquidBody.CenterY        = Cy;
    LiquidBody.WidthPx        = InnerR * 2.0f;
    LiquidBody.HeightPx       = InnerR * 2.0f;
    LiquidBody.CornerRadiusPx = InnerR;
    LiquidBody.Gradient       = BoxGradientDirection::VerticalLinear;
    LiquidBody.PrimaryColor   = WaveBright;
    LiquidBody.SecondaryColor = WaveDeep;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, LiquidBody);
    OutBuffer.PopClipRegion();

    // Luminous sloshing meniscus Bezier wave across the chord
    const float Dy    = std::clamp(WaveTopY - Cy, -InnerR + 2.0f, InnerR - 2.0f);
    const float Chord = std::sqrt(std::max(4.0f, InnerR * InnerR - Dy * Dy)) - 1.5f;
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer,
        Cx - Chord, WaveTopY,
        Cx, WaveTopY + std::cos(static_cast<float>(ElapsedSec) * 3.1f) * 4.5f,
        Cx + Chord, WaveTopY,
        1.8f, WaveBright, { 0.82f, 0.96f, 1.0f, 0.95f * AlphaScale });

    // Top white/amber teardrop fuel droplet
    const float DropScale = RadiusPx / 48.0f;
    const RgbaColor DropCol = LowReserve
        ? RgbaColor{ 1.0f, 0.78f, 0.30f, 0.98f * AlphaScale }
        : RgbaColor{ 0.96f, 0.99f, 1.00f, 0.98f * AlphaScale };
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer, Cx, Cy - 31.0f * DropScale, Cx - 6.0f * DropScale, Cy - 21.0f * DropScale, Cx, Cy - 18.0f * DropScale, 2.2f * DropScale, DropCol, DropCol);
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer, Cx, Cy - 31.0f * DropScale, Cx + 6.0f * DropScale, Cy - 21.0f * DropScale, Cx, Cy - 18.0f * DropScale, 2.2f * DropScale, DropCol, DropCol);

    char LitersBuf[16] {};
    std::snprintf(LitersBuf, sizeof(LitersBuf), "%0.1fL", ClampedFuel * 62.0f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, LitersBuf, Cx, Cy - 2.5f * DropScale, 15.5f * DropScale,
        { 0.99f, 1.0f, 1.0f, 0.99f * AlphaScale }, TextHorizontalAlign::Center, 0.6f, 0.03f, 0.0f, {}, 0.92f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, LowReserve ? "FUEL LOW" : "FUEL REM", Cx, Cy + 18.5f * DropScale, 8.4f * DropScale,
        LowReserve ? RgbaColor{ 1.0f, 0.84f, 0.42f, 0.98f * AlphaScale } : RgbaColor{ 0.80f, 0.93f, 1.0f, 0.90f * AlphaScale },
        TextHorizontalAlign::Center, 0.7f, 0.02f, 0.0f, {}, 0.90f);
}

// 2. LiDAR / Blind-Spot Radar Sweep Complication (Image 1 Row 2 Col 1 green radar cone)
void EncodeRadarSweepComplication(
    InstrumentPrimitiveBuffer&     OutBuffer,
    const ProceduralTypefaceSheet& Typeface,
    float                          Cx,
    float                          Cy,
    float                          RadiusPx,
    const VehicleInstrumentReading& Reading,
    float                          AlphaScale)
{
    AppendObsidianComplicationShell(OutBuffer, Cx, Cy, RadiusPx, AlphaScale);
    const float S = RadiusPx / 48.0f;
    const float OriginY = Cy + 18.0f * S;

    // Concentric range arcs
    for (int Ring = 1; Ring <= 3; ++Ring)
    {
        RadialArcParameters RangeArc {};
        RangeArc.CenterX          = Cx;
        RangeArc.CenterY          = OriginY;
        RangeArc.InnerRadiusPx    = (14.0f * static_cast<float>(Ring)) * S;
        RangeArc.OuterRadiusPx    = (14.0f * static_cast<float>(Ring) + 1.1f) * S;
        RangeArc.StartAngleRad    = -152.0f * DegToRad;
        RangeArc.SweepAngleRad    = 124.0f * DegToRad;
        RangeArc.RoundCapsEnabled = false;
        RangeArc.StartColor       = { 0.34f, 0.44f, 0.38f, 0.48f * AlphaScale };
        RangeArc.EndColor         = RangeArc.StartColor;
        ModularGaugeComponents::AppendRadialArc(OutBuffer, RangeArc);
    }

    // Sweeping translucent emerald radar fan
    const float SweepCenterDeg = -90.0f + std::sin(static_cast<float>(Reading.ElapsedSeconds) * 2.2f) * 22.0f;
    RadialArcParameters Cone {};
    Cone.CenterX          = Cx;
    Cone.CenterY          = OriginY;
    Cone.InnerRadiusPx    = 6.0f * S;
    Cone.OuterRadiusPx    = 46.0f * S;
    Cone.StartAngleRad    = (SweepCenterDeg - 32.0f) * DegToRad;
    Cone.SweepAngleRad    = 64.0f * DegToRad;
    Cone.HaloRadiusPx     = 4.0f * S;
    Cone.RoundCapsEnabled = false;
    Cone.StartColor       = { 0.18f, 0.82f, 0.38f, 0.24f * AlphaScale };
    Cone.EndColor         = { 0.34f, 0.98f, 0.52f, 0.66f * AlphaScale };
    ModularGaugeComponents::AppendRadialArc(OutBuffer, Cone);

    // Tracked target blip (lead car / hazard)
    const bool HazardNow = Reading.AugmentedHud.OncomingLaneThreatActive || Reading.AugmentedHud.AnimalCrossingActive;
    if (Reading.AugmentedHud.LeadVehicleDetected || HazardNow)
    {
        PanelBoxParameters Blip {};
        Blip.CenterX        = Cx + (HazardNow ? -10.0f : 4.0f) * S;
        Blip.CenterY        = OriginY - (HazardNow ? 26.0f : 33.0f) * S;
        Blip.WidthPx        = 6.5f * S;
        Blip.HeightPx       = 6.5f * S;
        Blip.CornerRadiusPx = 3.25f * S;
        Blip.HaloRadiusPx   = 6.0f * S;
        Blip.PrimaryColor   = HazardNow
            ? RgbaColor{ 1.0f, 0.30f, 0.32f, 1.0f * AlphaScale }
            : RgbaColor{ 0.55f, 1.0f, 0.68f, 1.0f * AlphaScale };
        Blip.SecondaryColor = Blip.PrimaryColor;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Blip);
    }

    // Glowing emerald origin bullseye
    PanelBoxParameters OriginRing {};
    OriginRing.CenterX           = Cx;
    OriginRing.CenterY           = OriginY;
    OriginRing.WidthPx           = 12.0f * S;
    OriginRing.HeightPx          = 12.0f * S;
    OriginRing.CornerRadiusPx    = 6.0f * S;
    OriginRing.BorderThicknessPx = 2.0f * S;
    OriginRing.PrimaryColor      = { 0.14f, 0.34f, 0.20f, 0.95f * AlphaScale };
    OriginRing.SecondaryColor    = { 0.42f, 0.98f, 0.56f, 1.0f * AlphaScale };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, OriginRing);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, HazardNow ? "ALERT" : "LIDAR", Cx, Cy + 33.0f * S, 8.2f * S,
        HazardNow ? RgbaColor{ 1.0f, 0.46f, 0.44f, 0.96f * AlphaScale } : RgbaColor{ 0.56f, 0.94f, 0.66f, 0.90f * AlphaScale },
        TextHorizontalAlign::Center, 0.8f, 0.02f, 0.0f, {}, 0.90f);
}

// 3. Thermal Tick-Ring + Wavy Heat-Convection Complication (Image 1 Row 2 Col 2 '20° SSS')
void EncodeThermalTickComplication(
    InstrumentPrimitiveBuffer&     OutBuffer,
    const ProceduralTypefaceSheet& Typeface,
    float                          Cx,
    float                          Cy,
    float                          RadiusPx,
    float                          TempCelsius,
    float                          AlphaScale)
{
    AppendObsidianComplicationShell(OutBuffer, Cx, Cy, RadiusPx, AlphaScale);
    const float S = RadiusPx / 48.0f;

    PolarTickRingParameters Ticks {};
    Ticks.CenterX          = Cx;
    Ticks.CenterY          = Cy;
    Ticks.MajorInnerRadius = 34.0f * S;
    Ticks.OuterRadius      = 42.0f * S;
    Ticks.StartAngleRad    = 145.0f * DegToRad;
    Ticks.SweepAngleRad    = 250.0f * DegToRad;
    Ticks.TotalTickCount   = 21u;
    Ticks.MajorTickStride  = 1u;
    Ticks.MajorHalfWidthPx = 1.6f * S;
    Ticks.RedlineStartFrac = 0.42f;
    Ticks.NormalColor      = { 0.36f, 0.64f, 1.00f, 0.95f * AlphaScale };
    Ticks.RedlineColor     = (TempCelsius > 104.0f)
        ? RgbaColor{ 0.98f, 0.30f, 0.28f, 0.98f * AlphaScale }
        : RgbaColor{ 0.88f, 0.58f, 0.40f, 0.92f * AlphaScale };
    ModularGaugeComponents::AppendPolarTickRing(OutBuffer, Ticks);

    char TempStr[16] {};
    std::snprintf(TempStr, sizeof(TempStr), "%d^", static_cast<int>(std::lround(TempCelsius)));
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, TempStr, Cx + 2.0f * S, Cy - 2.0f * S, 19.0f * S,
        { 0.99f, 0.99f, 1.0f, 0.99f * AlphaScale }, TextHorizontalAlign::Center, 0.5f, 0.03f, 0.0f, {}, 0.94f);

    // 3 vertical wavy heat-convection curves (SSS) at 6 o'clock
    const RgbaColor WaveCol { 0.92f, 0.58f, 0.40f, 0.94f * AlphaScale };
    for (int Idx = -1; Idx <= 1; ++Idx)
    {
        const float Wx = Cx + static_cast<float>(Idx) * 5.2f * S;
        ModularGaugeComponents::AppendQuadraticBezier(
            OutBuffer, Wx - 1.4f * S, Cy + 16.0f * S, Wx + 2.6f * S, Cy + 21.5f * S, Wx, Cy + 26.0f * S, 1.15f * S, WaveCol, WaveCol);
        ModularGaugeComponents::AppendQuadraticBezier(
            OutBuffer, Wx, Cy + 26.0f * S, Wx - 2.6f * S, Cy + 30.5f * S, Wx + 1.4f * S, Cy + 35.0f * S, 1.15f * S, WaveCol, WaveCol);
    }
}

// 4. Cobalt Speech-Bubble & 5G V2X Chat Complication (Image 3 Row 1 Col 1 + Image 2 '5G (((o)))')
void EncodeV2xChatComplication(
    InstrumentPrimitiveBuffer&     OutBuffer,
    const ProceduralTypefaceSheet& Typeface,
    float                          Cx,
    float                          Cy,
    float                          RadiusPx,
    bool                           ChatActive,
    float                          AlphaScale)
{
    const float S = RadiusPx / 48.0f;
    // Cobalt double-bezel circle when active, deep obsidian with cyan waves otherwise
    PanelBoxParameters Outer {};
    Outer.CenterX           = Cx;
    Outer.CenterY           = Cy;
    Outer.WidthPx           = RadiusPx * 2.0f;
    Outer.HeightPx          = RadiusPx * 2.0f;
    Outer.CornerRadiusPx    = RadiusPx;
    Outer.BorderThicknessPx = ChatActive ? (4.5f * S) : (1.6f * S);
    Outer.HaloRadiusPx      = ChatActive ? (10.0f * S) : 0.0f;
    Outer.PrimaryColor      = ChatActive
        ? RgbaColor{ 0.04f, 0.38f, 0.86f, 0.96f * AlphaScale }
        : RgbaColor{ 0.068f, 0.078f, 0.108f, 0.94f * AlphaScale };
    Outer.SecondaryColor    = ChatActive
        ? RgbaColor{ 0.14f, 0.62f, 1.00f, 1.00f * AlphaScale }
        : RgbaColor{ 0.20f, 0.42f, 0.62f, 0.90f * AlphaScale };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Outer);

    // Concentric left/right V2X wave arcs
    for (int Ring = 1; Ring <= 2; ++Ring)
    {
        const float Rr = (24.0f + static_cast<float>(Ring) * 6.5f) * S;
        const RgbaColor WaveC = ChatActive
            ? RgbaColor{ 0.56f, 0.86f, 1.0f, (0.75f - 0.2f * Ring) * AlphaScale }
            : RgbaColor{ 0.24f, 0.78f, 0.78f, (0.78f - 0.22f * Ring) * AlphaScale };
        for (float BaseDeg : { -34.0f, 146.0f })
        {
            RadialArcParameters WArc {};
            WArc.CenterX          = Cx;
            WArc.CenterY          = Cy - 1.0f * S;
            WArc.InnerRadiusPx    = Rr - 1.5f * S;
            WArc.OuterRadiusPx    = Rr + 0.6f * S;
            WArc.StartAngleRad    = BaseDeg * DegToRad;
            WArc.SweepAngleRad    = 68.0f * DegToRad;
            WArc.RoundCapsEnabled = true;
            WArc.StartColor       = WaveC;
            WArc.EndColor         = WaveC;
            ModularGaugeComponents::AppendRadialArc(OutBuffer, WArc);
        }
    }

    // Crisp white rounded speech-bubble card + speech tail + '+' / message bars
    PanelBoxParameters Bubble {};
    Bubble.CenterX        = Cx;
    Bubble.CenterY        = Cy - 3.0f * S;
    Bubble.WidthPx        = 34.0f * S;
    Bubble.HeightPx       = 24.0f * S;
    Bubble.CornerRadiusPx = 7.0f * S;
    Bubble.PrimaryColor   = { 0.97f, 0.99f, 1.00f, 0.98f * AlphaScale };
    Bubble.SecondaryColor = Bubble.PrimaryColor;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Bubble);

    AppendAngledStroke(OutBuffer, Cx - 9.0f * S, Cy + 7.0f * S, Cx - 13.0f * S, Cy + 14.0f * S, 4.5f * S, Bubble.PrimaryColor, 1.5f * S);

    const RgbaColor CutBlue { 0.06f, 0.42f, 0.88f, 0.98f * AlphaScale };
    AppendAngledStroke(OutBuffer, Cx - 8.5f * S, Cy - 5.5f * S, Cx + 8.5f * S, Cy - 5.5f * S, 2.4f * S, CutBlue, 1.0f * S);
    AppendAngledStroke(OutBuffer, Cx - 8.5f * S, Cy + 0.5f * S, Cx + 4.5f * S, Cy + 0.5f * S, 2.4f * S, CutBlue, 1.0f * S);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, ChatActive ? "CREW" : "5G V2X", Cx, Cy + 27.0f * S, 8.6f * S,
        { 0.88f, 0.96f, 1.0f, 0.94f * AlphaScale }, TextHorizontalAlign::Center, 0.6f, 0.02f, 0.0f, {}, 0.90f);
}

// 5. Compass & Route Progress Complication (Image 1 '149° SE' + 'SFO -> JFK' yellow arc)
void EncodeCompassEtaComplication(
    InstrumentPrimitiveBuffer&     OutBuffer,
    const ProceduralTypefaceSheet& Typeface,
    float                          Cx,
    float                          Cy,
    float                          RadiusPx,
    float                          HeadingDegrees,
    float                          AlphaScale)
{
    AppendObsidianComplicationShell(OutBuffer, Cx, Cy, RadiusPx, AlphaScale);
    const float S = RadiusPx / 48.0f;

    PolarTickRingParameters Ticks {};
    Ticks.CenterX          = Cx;
    Ticks.CenterY          = Cy;
    Ticks.MajorInnerRadius = 35.0f * S;
    Ticks.OuterRadius      = 42.0f * S;
    Ticks.StartAngleRad    = 0.0f;
    Ticks.SweepAngleRad    = 360.0f * DegToRad;
    Ticks.TotalTickCount   = 24u;
    Ticks.MajorTickStride  = 6u;
    Ticks.MajorHalfWidthPx = 1.4f * S;
    Ticks.RedlineStartFrac = 1.0f;
    Ticks.NormalColor      = { 0.72f, 0.76f, 0.82f, 0.86f * AlphaScale };
    Ticks.RedlineColor     = Ticks.NormalColor;
    ModularGaugeComponents::AppendPolarTickRing(OutBuffer, Ticks);

    // Swept golden route progress arc along bottom
    RadialArcParameters RouteArc {};
    RouteArc.CenterX          = Cx;
    RouteArc.CenterY          = Cy;
    RouteArc.InnerRadiusPx    = 42.5f * S;
    RouteArc.OuterRadiusPx    = 46.2f * S;
    RouteArc.StartAngleRad    = 35.0f * DegToRad;
    RouteArc.SweepAngleRad    = 110.0f * DegToRad;
    RouteArc.RoundCapsEnabled = true;
    RouteArc.StartColor       = { 0.34f, 0.28f, 0.14f, 0.65f * AlphaScale };
    RouteArc.EndColor         = { 0.98f, 0.82f, 0.20f, 0.98f * AlphaScale };
    ModularGaugeComponents::AppendRadialArc(OutBuffer, RouteArc);

    // Orange 12-o'clock heading indicator pip
    ModularGaugeComponents::AppendChevronSignal(
        OutBuffer, Cx, Cy - 35.0f * S, 4.8f * S, 2.0f * S, 3.6f * S, -0.5f * PiVal, 3.0f * S,
        { 0.98f, 0.46f, 0.16f, 1.0f * AlphaScale });

    int NormDeg = static_cast<int>(std::lround(std::fmod(HeadingDegrees, 360.0f)));
    if (NormDeg < 0) NormDeg += 360;
    if (NormDeg == 0) NormDeg = 149;
    const char* CardDirs[8] = { "N", "NE", "E", "SE", "S", "SW", "W", "NW" };
    const char* DirStr = CardDirs[((NormDeg + 22) / 45) % 8];

    char DegStr[16] {};
    std::snprintf(DegStr, sizeof(DegStr), "%d^", NormDeg);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, DegStr, Cx + 2.0f * S, Cy - 4.0f * S, 16.5f * S,
        { 0.99f, 1.0f, 1.0f, 0.99f * AlphaScale }, TextHorizontalAlign::Center, 0.4f, 0.03f, 0.0f, {}, 0.92f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, DirStr, Cx, Cy + 15.0f * S, 10.5f * S,
        { 0.78f, 0.84f, 0.92f, 0.92f * AlphaScale }, TextHorizontalAlign::Center, 0.8f, 0.01f, 0.0f, {}, 0.92f);
}

// 6. Cyan/Emerald Dot-Ring Boost & Tire PSI Complication (Image 1 Row 4 Col 3 '96.17 / 54.12')
void EncodeBoostPsiDotComplication(
    InstrumentPrimitiveBuffer&     OutBuffer,
    const ProceduralTypefaceSheet& Typeface,
    float                          Cx,
    float                          Cy,
    float                          RadiusPx,
    float                          BoostBar,
    bool                           LowTireAlert,
    float                          AlphaScale)
{
    AppendObsidianComplicationShell(OutBuffer, Cx, Cy, RadiusPx, AlphaScale);
    const float S = RadiusPx / 48.0f;

    for (int DotIdx = 0; DotIdx < 16; ++DotIdx)
    {
        const float Ang = (-90.0f + static_cast<float>(DotIdx) * 22.5f) * DegToRad;
        const bool UpperHalf = (DotIdx <= 4 || DotIdx >= 12);
        const float Fade = (DotIdx == 4 || DotIdx == 12) ? 0.35f : 0.95f;
        RgbaColor DotCol = LowTireAlert
            ? RgbaColor{ 0.98f, 0.56f, 0.18f, Fade * AlphaScale }
            : (UpperHalf
                ? RgbaColor{ 0.20f, 0.72f, 1.00f, Fade * AlphaScale }
                : RgbaColor{ 0.22f, 0.94f, 0.54f, Fade * AlphaScale });

        PanelBoxParameters Dot {};
        Dot.CenterX        = Cx + std::cos(Ang) * 38.0f * S;
        Dot.CenterY        = Cy + std::sin(Ang) * 38.0f * S;
        Dot.WidthPx        = 5.6f * S;
        Dot.HeightPx       = 5.6f * S;
        Dot.CornerRadiusPx = 2.8f * S;
        Dot.PrimaryColor   = DotCol;
        Dot.SecondaryColor = DotCol;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Dot);
    }

    char TopStr[16] {};
    std::snprintf(TopStr, sizeof(TopStr), "%+0.2f", BoostBar);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, TopStr, Cx, Cy - 12.0f * S, 11.5f * S,
        { 0.98f, 1.0f, 1.0f, 0.98f * AlphaScale }, TextHorizontalAlign::Center, 0.4f, 0.02f, 0.0f, {}, 0.90f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "BAR/PSI", Cx, Cy + 1.0f * S, 7.6f * S,
        { 0.56f, 0.64f, 0.74f, 0.88f * AlphaScale }, TextHorizontalAlign::Center, 0.4f, 0.0f, 0.0f, {}, 0.88f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, LowTireAlert ? "24.0!" : "36.2", Cx, Cy + 14.0f * S, 11.5f * S,
        LowTireAlert ? RgbaColor{ 1.0f, 0.66f, 0.24f, 1.0f * AlphaScale } : RgbaColor{ 0.96f, 1.0f, 0.98f, 0.98f * AlphaScale },
        TextHorizontalAlign::Center, 0.4f, 0.02f, 0.0f, {}, 0.90f);
}

// 7. Chamfered Double-Border Crimson SOS Octagon (Image 1 Row 2 Col 3 'SOS')
void EncodeSosOctagonComplication(
    InstrumentPrimitiveBuffer&     OutBuffer,
    const ProceduralTypefaceSheet& Typeface,
    float                          Cx,
    float                          Cy,
    float                          RadiusPx,
    float                          AlphaScale,
    bool                           PulsingGlow)
{
    const float S = RadiusPx / 46.0f;
    PanelBoxParameters OuterOct {};
    OuterOct.CenterX        = Cx;
    OuterOct.CenterY        = Cy;
    OuterOct.WidthPx        = RadiusPx * 1.94f;
    OuterOct.HeightPx       = RadiusPx * 1.94f;
    OuterOct.CornerRadiusPx = RadiusPx * 0.56f;
    OuterOct.ChamferCorners = true;
    OuterOct.HaloRadiusPx   = PulsingGlow ? (14.0f * S) : (3.0f * S);
    OuterOct.PrimaryColor   = { 0.88f, 0.22f, 0.19f, 0.96f * AlphaScale };
    OuterOct.SecondaryColor = OuterOct.PrimaryColor;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, OuterOct);

    PanelBoxParameters InnerOct {};
    InnerOct.CenterX           = Cx;
    InnerOct.CenterY           = Cy;
    InnerOct.WidthPx           = RadiusPx * 1.62f;
    InnerOct.HeightPx          = RadiusPx * 1.62f;
    InnerOct.CornerRadiusPx    = RadiusPx * 0.46f;
    InnerOct.BorderThicknessPx = 2.0f * S;
    InnerOct.ChamferCorners    = true;
    InnerOct.PrimaryColor      = { 0.52f, 0.12f, 0.11f, 0.98f * AlphaScale };
    InnerOct.SecondaryColor    = { 0.96f, 0.42f, 0.36f, 0.92f * AlphaScale };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, InnerOct);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "SOS", Cx, Cy, 15.5f * S,
        { 1.0f, 0.99f, 0.98f, 1.0f * AlphaScale }, TextHorizontalAlign::Center, 1.2f, 0.035f, 0.0f, {}, 0.96f);
}

// 8. Crimson Ring + White Warning Triangle Hazard Complication (Image 3 Row 1 Col 3)
void EncodeHazardTriangleComplication(
    InstrumentPrimitiveBuffer&     OutBuffer,
    const ProceduralTypefaceSheet& Typeface,
    float                          Cx,
    float                          Cy,
    float                          RadiusPx,
    float                          AlphaScale)
{
    const float S = RadiusPx / 46.0f;
    PanelBoxParameters CrimsonRing {};
    CrimsonRing.CenterX           = Cx;
    CrimsonRing.CenterY           = Cy;
    CrimsonRing.WidthPx           = RadiusPx * 2.0f;
    CrimsonRing.HeightPx          = RadiusPx * 2.0f;
    CrimsonRing.CornerRadiusPx    = RadiusPx;
    CrimsonRing.BorderThicknessPx = 5.0f * S;
    CrimsonRing.HaloRadiusPx      = 10.0f * S;
    CrimsonRing.PrimaryColor      = { 0.18f, 0.05f, 0.06f, 0.96f * AlphaScale };
    CrimsonRing.SecondaryColor    = { 0.96f, 0.18f, 0.22f, 1.00f * AlphaScale };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, CrimsonRing);

    const RgbaColor TriWhite { 0.99f, 0.99f, 1.0f, 1.0f * AlphaScale };
    AppendAngledStroke(OutBuffer, Cx, Cy - 17.0f * S, Cx - 16.0f * S, Cy + 13.0f * S, 3.4f * S, TriWhite, 1.5f * S);
    AppendAngledStroke(OutBuffer, Cx, Cy - 17.0f * S, Cx + 16.0f * S, Cy + 13.0f * S, 3.4f * S, TriWhite, 1.5f * S);
    AppendAngledStroke(OutBuffer, Cx - 16.0f * S, Cy + 13.0f * S, Cx + 16.0f * S, Cy + 13.0f * S, 3.4f * S, TriWhite, 1.5f * S);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "!", Cx, Cy + 2.0f * S, 15.0f * S,
        { 1.0f, 0.68f, 0.22f, 1.0f * AlphaScale }, TextHorizontalAlign::Center, 0.0f, 0.04f, 0.0f, {}, 1.0f);
}

void AppendBentoGlassCard(
    InstrumentPrimitiveBuffer& OutBuffer,
    float                      Cx,
    float                      Cy,
    float                      WidthPx,
    float                      HeightPx)
{
    PanelBoxParameters Card {};
    Card.CenterX           = Cx;
    Card.CenterY           = Cy;
    Card.WidthPx           = WidthPx;
    Card.HeightPx          = HeightPx;
    Card.CornerRadiusPx    = 22.0f;
    Card.BorderThicknessPx = 1.3f;
    Card.Gradient          = BoxGradientDirection::VerticalLinear;
    Card.PrimaryColor      = { 0.068f, 0.068f, 0.095f, 0.92f };
    Card.SecondaryColor    = { 0.155f, 0.160f, 0.215f, 0.88f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Card);
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                        PUBLIC LIFECYCLE & POPUP QUEUE MANAGEMENT
//------------------------------------------------------------------------------------------------------------------------

void DashboardWidgetOverlayEncoder::Initialize() noexcept
{
    ActivePopups_.clear();
    PrevLowFuelLatched_  = false;
    PrevHazardLatched_   = false;
    PrevSlipLatched_     = false;
    LastSurfaceWidthPx_  = DefaultWidthPx;
    LastSurfaceHeightPx_ = DefaultHeightPx;
}

void DashboardWidgetOverlayEncoder::SpawnPopup(
    DashboardPopupKind Kind,
    std::string_view   CustomHeadline,
    std::string_view   CustomDetailLine,
    float              LifetimeSeconds)
{
    const float ClampedLifetime = std::clamp(LifetimeSeconds, 1.0f, 5.0f);

    std::string DefaultHead = "FUEL LOW";
    std::string DefaultSub  = "RESERVE 8% - 32 km RANGE - OASIS 168 m";
    switch (Kind)
    {
        case DashboardPopupKind::FuelLowWarning:
            DefaultHead = "FUEL LOW";
            DefaultSub  = "RESERVE 8% - 32 km RANGE - ROUTE READY";
            break;
        case DashboardPopupKind::CrewChatMessage:
            DefaultHead = "CONVOY / CREW CHAT";
            DefaultSub  = "LEAD CAR: SECTOR 2 CLEAR - APEX OPEN";
            break;
        case DashboardPopupKind::HazardProximityAlert:
            DefaultHead = "HAZARD AHEAD";
            DefaultSub  = "CLOSING ON OBSTACLE - CHECK LANE";
            break;
        case DashboardPopupKind::TirePressureWarning:
            DefaultHead = "TIRE PRESSURE";
            DefaultSub  = "REAR-RIGHT 24 PSI - LIMIT LATERAL G";
            break;
        case DashboardPopupKind::EmergencySosReady:
            DefaultHead = "SOS TELEMATICS";
            DefaultSub  = "E-CALL BEACON ARMED - 5G GPS LOCKED";
            break;
        case DashboardPopupKind::RangeForecastAdvisory:
        default:
            DefaultHead = "ENERGY FORECAST";
            DefaultSub  = "EFFICIENCY 71% - ACTIVE REGEN OPTIMAL";
            break;
    }

    // Refresh existing popup of same kind if already onscreen, otherwise push (cap at 3 simultaneous)
    for (TransientDashboardPopup& Existing : ActivePopups_)
    {
        if (Existing.Kind == Kind)
        {
            Existing.Headline             = CustomHeadline.empty() ? DefaultHead : std::string(CustomHeadline);
            Existing.DetailLine           = CustomDetailLine.empty() ? DefaultSub : std::string(CustomDetailLine);
            Existing.TotalDurationSeconds = ClampedLifetime;
            Existing.RemainingSeconds     = ClampedLifetime;
            Existing.AgeSeconds           = 0.0f;
            return;
        }
    }

    if (ActivePopups_.size() >= 3u)
    {
        ActivePopups_.erase(ActivePopups_.begin());
    }

    TransientDashboardPopup Entry {};
    Entry.Kind                 = Kind;
    Entry.Headline             = CustomHeadline.empty() ? DefaultHead : std::string(CustomHeadline);
    Entry.DetailLine           = CustomDetailLine.empty() ? DefaultSub : std::string(CustomDetailLine);
    Entry.TotalDurationSeconds = ClampedLifetime;
    Entry.RemainingSeconds     = ClampedLifetime;
    Entry.AgeSeconds           = 0.0f;
    ActivePopups_.push_back(std::move(Entry));
}

void DashboardWidgetOverlayEncoder::ClearTransientPopups() noexcept
{
    ActivePopups_.clear();
}

uint32_t DashboardWidgetOverlayEncoder::InspectActivePopupCount() const noexcept
{
    return static_cast<uint32_t>(ActivePopups_.size());
}

void DashboardWidgetOverlayEncoder::AdvancePopupLifecycle(
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration)
{
    const float Dt       = std::clamp(Reading.DeltaSeconds, 0.0f, 0.25f);
    const float Lifetime = std::clamp(Configuration.PopupLifetimeSeconds, 1.0f, 5.0f);

    // 1. Advance timers & automatically DESTROY expired popups once their 1-5s window elapses
    for (TransientDashboardPopup& Item : ActivePopups_)
    {
        Item.AgeSeconds       += Dt;
        Item.RemainingSeconds -= Dt;
    }
    std::erase_if(ActivePopups_, [](const TransientDashboardPopup& Item)
    {
        return Item.RemainingSeconds <= 0.0f;
    });

    // 2. Edge-triggered automatic dashboard warnings from live vehicle telemetry
    const bool LowFuelNow = (Reading.FuelFraction01 <= 0.16f);
    if (LowFuelNow && !PrevLowFuelLatched_)
    {
        SpawnPopup(DashboardPopupKind::FuelLowWarning, {}, {}, Lifetime);
    }
    PrevLowFuelLatched_ = LowFuelNow;

    const bool HazardNow = Reading.AugmentedHud.OncomingLaneThreatActive || Reading.AugmentedHud.AnimalCrossingActive;
    if (HazardNow && !PrevHazardLatched_)
    {
        SpawnPopup(
            DashboardPopupKind::HazardProximityAlert,
            Reading.AugmentedHud.OncomingLaneThreatActive ? "ONCOMING VEHICLE" : "ANIMAL CROSSING",
            Reading.AugmentedHud.OncomingLaneThreatActive ? "OPPOSING LANE THREAT - EVADE RIGHT" : "BIO-LIDAR TARGET ON ROADWAY AHEAD",
            Lifetime);
    }
    PrevHazardLatched_ = HazardNow;

    const bool SlipNow = Reading.EscIntervening;
    if (SlipNow && !PrevSlipLatched_)
    {
        SpawnPopup(DashboardPopupKind::TirePressureWarning, "TRACTION / TIRE LOAD", "ESC VECTORING STABILIZING REAR AXLE", Lifetime);
    }
    PrevSlipLatched_ = SlipNow;
}

//------------------------------------------------------------------------------------------------------------------------
//                                              MAIN SURFACE ENCODING
//------------------------------------------------------------------------------------------------------------------------

void DashboardWidgetOverlayEncoder::EncodeSurface(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration)
{
    OutBuffer.ResetEntries();
    LastSurfaceWidthPx_  = OutBuffer.QueryWidthPx();
    LastSurfaceHeightPx_ = OutBuffer.QueryHeightPx();
    PillMinX_ = PillMinY_ = PillMaxX_ = PillMaxY_ = 0.0f;

    AdvancePopupLifecycle(Reading, Configuration);

    if (Configuration.WidgetLayout == DashboardWidgetLayout::Hidden)
    {
        return;
    }

    const float WidthF  = static_cast<float>(LastSurfaceWidthPx_);
    const float HeightF = static_cast<float>(LastSurfaceHeightPx_);

    switch (Configuration.WidgetLayout)
    {
        case DashboardWidgetLayout::CircularComplications:
            EncodeCircularComplicationDock(OutBuffer, Typeface, Reading, false);
            EncodeLayoutModePill(OutBuffer, Typeface, Configuration, 0.5f * WidthF, HeightF - 148.0f);
            break;

        case DashboardWidgetLayout::BentoTelemetryCards:
            EncodeBentoTelemetryDeck(OutBuffer, Typeface, Reading, Configuration, false);
            EncodeLayoutModePill(OutBuffer, Typeface, Configuration, WidthF - 238.0f, 706.0f);
            break;

        case DashboardWidgetLayout::HybridDriverDock:
            EncodeBentoTelemetryDeck(OutBuffer, Typeface, Reading, Configuration, true);
            EncodeCircularComplicationDock(OutBuffer, Typeface, Reading, true);
            EncodeLayoutModePill(OutBuffer, Typeface, Configuration, WidthF - 238.0f, 266.0f);
            break;

        case DashboardWidgetLayout::TransientPopupsOnly:
        default:
            EncodeLayoutModePill(OutBuffer, Typeface, Configuration, WidthF - 134.0f, 108.0f);
            break;
    }

    // Transient 1-5s animated popups ALWAYS render on top and self-destruct at 0.0s
    EncodeActivePopupStack(OutBuffer, Typeface, Reading, Configuration);
}

void DashboardWidgetOverlayEncoder::EncodeActivePopupStack(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration)
{
    if (ActivePopups_.empty())
    {
        return;
    }

    const float WidthF = static_cast<float>(LastSurfaceWidthPx_);
    const bool RightBentoActive =
        (Configuration.WidgetLayout == DashboardWidgetLayout::BentoTelemetryCards) ||
        (Configuration.WidgetLayout == DashboardWidgetLayout::HybridDriverDock);
    const float CenterX = RightBentoActive
        ? std::max(270.0f, std::min(0.5f * WidthF, WidthF - 748.0f))
        : (0.5f * WidthF);

    for (size_t Idx = 0u; Idx < ActivePopups_.size(); ++Idx)
    {
        const TransientDashboardPopup& Popup = ActivePopups_[Idx];
        const float TotalSec = std::max(0.5f, Popup.TotalDurationSeconds);
        const float LifeFrac = std::clamp(Popup.RemainingSeconds / TotalSec, 0.0f, 1.0f);

        // Spring pop-in (first 0.28s) + smooth upward dissolve (last 0.28s before destruction)
        const float EnterT   = std::clamp(Popup.AgeSeconds / 0.26f, 0.0f, 1.0f);
        const float ExitT    = std::clamp(Popup.RemainingSeconds / 0.28f, 0.0f, 1.0f);
        const float Alpha    = EnterT * EnterT * (3.0f - 2.0f * EnterT) * (ExitT * ExitT * (3.0f - 2.0f * ExitT));
        const float Overshoot= 1.0f + 0.05f * std::sin(EnterT * PiVal) * (1.0f - EnterT * 0.5f);
        const float SlideY   = (1.0f - EnterT) * -28.0f + (1.0f - ExitT) * -18.0f;

        const float CardW = 476.0f * Overshoot;
        const float CardH = 104.0f * Overshoot;
        const float CardY = 132.0f + static_cast<float>(Idx) * 116.0f + SlideY;

        RgbaColor Accent { 1.00f, 0.68f, 0.20f, Alpha };
        if (Popup.Kind == DashboardPopupKind::CrewChatMessage)
            Accent = { 0.18f, 0.66f, 1.00f, Alpha };
        else if (Popup.Kind == DashboardPopupKind::HazardProximityAlert || Popup.Kind == DashboardPopupKind::EmergencySosReady)
            Accent = { 0.98f, 0.26f, 0.28f, Alpha };
        else if (Popup.Kind == DashboardPopupKind::RangeForecastAdvisory)
            Accent = { 0.68f, 0.44f, 1.00f, Alpha };

        // Sleek dark-glass toast capsule + outer ambient halo
        PanelBoxParameters ToastBg {};
        ToastBg.CenterX           = CenterX;
        ToastBg.CenterY           = CardY;
        ToastBg.WidthPx           = CardW;
        ToastBg.HeightPx          = CardH;
        ToastBg.CornerRadiusPx    = 28.0f;
        ToastBg.BorderThicknessPx = 1.8f;
        ToastBg.HaloRadiusPx      = 16.0f;
        ToastBg.Gradient          = BoxGradientDirection::VerticalLinear;
        ToastBg.PrimaryColor      = { 0.062f, 0.068f, 0.096f, 0.95f * Alpha };
        ToastBg.SecondaryColor    = { Accent.Red, Accent.Green, Accent.Blue, 0.78f * Alpha };
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, ToastBg);

        // Left-side embedded Complication Ring + Draining Countdown Halo
        const float CompCx = CenterX - 0.5f * CardW + 56.0f;
        switch (Popup.Kind)
        {
            case DashboardPopupKind::FuelLowWarning:
                EncodeFuelLiquidComplication(OutBuffer, Typeface, CompCx, CardY, 37.0f, 0.10f, Reading.ElapsedSeconds, Alpha);
                break;
            case DashboardPopupKind::CrewChatMessage:
                EncodeV2xChatComplication(OutBuffer, Typeface, CompCx, CardY, 37.0f, true, Alpha);
                break;
            case DashboardPopupKind::HazardProximityAlert:
                EncodeHazardTriangleComplication(OutBuffer, Typeface, CompCx, CardY, 37.0f, Alpha);
                break;
            case DashboardPopupKind::TirePressureWarning:
                EncodeBoostPsiDotComplication(OutBuffer, Typeface, CompCx, CardY, 37.0f, Reading.TurboBoostBar, true, Alpha);
                break;
            case DashboardPopupKind::EmergencySosReady:
                EncodeSosOctagonComplication(OutBuffer, Typeface, CompCx, CardY, 36.0f, Alpha, true);
                break;
            case DashboardPopupKind::RangeForecastAdvisory:
            default:
                EncodeThermalTickComplication(OutBuffer, Typeface, CompCx, CardY, 37.0f, Reading.CoolantTempCelsius, Alpha);
                break;
        }

        // Draining circular countdown ring around the complication (visibly counts down to destruction!)
        RadialArcParameters DrainRing {};
        DrainRing.CenterX          = CompCx;
        DrainRing.CenterY          = CardY;
        DrainRing.InnerRadiusPx    = 39.5f;
        DrainRing.OuterRadiusPx    = 42.5f;
        DrainRing.StartAngleRad    = -90.0f * DegToRad;
        DrainRing.SweepAngleRad    = 360.0f * LifeFrac * DegToRad;
        DrainRing.RoundCapsEnabled = true;
        DrainRing.StartColor       = Accent;
        DrainRing.EndColor         = { 1.0f, 0.98f, 0.94f, Alpha };
        ModularGaugeComponents::AppendRadialArc(OutBuffer, DrainRing);

        // Headline, detail line & live remaining-seconds badge
        const float TextLeftX = CenterX - 0.5f * CardW + 114.0f;
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, Popup.Headline, TextLeftX, CardY - 15.0f, 17.5f,
            { 0.99f, 0.99f, 1.0f, Alpha }, TextHorizontalAlign::Left, 0.9f, 0.035f, 0.0f, {}, 0.94f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, Popup.DetailLine, TextLeftX, CardY + 12.0f, 12.2f,
            { 0.78f, 0.84f, 0.92f, 0.94f * Alpha }, TextHorizontalAlign::Left, 0.4f, 0.0f, 0.0f, {}, 0.90f);

        char TimerText[16] {};
        std::snprintf(TimerText, sizeof(TimerText), "%0.1fs", std::max(0.0f, Popup.RemainingSeconds));
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, TimerText, CenterX + 0.5f * CardW - 22.0f, CardY - 16.0f, 12.0f,
            Accent, TextHorizontalAlign::Right, 0.5f, 0.025f, 0.0f, {}, 0.90f);

        // Draining bottom progress bar inside the toast
        const float BarMaxW = CardW - 138.0f;
        const float BarCurW = std::max(4.0f, BarMaxW * LifeFrac);
        AppendAngledStroke(OutBuffer, TextLeftX, CardY + 34.0f, TextLeftX + BarMaxW, CardY + 34.0f, 3.6f, { 0.18f, 0.22f, 0.30f, 0.75f * Alpha }, 1.8f);
        AppendAngledStroke(OutBuffer, TextLeftX, CardY + 34.0f, TextLeftX + BarCurW, CardY + 34.0f, 3.8f, Accent, 1.9f, 4.0f);
    }
}

void DashboardWidgetOverlayEncoder::EncodeCircularComplicationDock(
    InstrumentPrimitiveBuffer&     OutBuffer,
    const ProceduralTypefaceSheet& Typeface,
    const VehicleInstrumentReading& Reading,
    bool                           CompactCornerMode)
{
    const float WidthF  = static_cast<float>(LastSurfaceWidthPx_);
    const float HeightF = static_cast<float>(LastSurfaceHeightPx_);

    if (CompactCornerMode)
    {
        // Clean bottom-right 4-complication cluster + permanent SOS octagon
        const float BaseY  = HeightF - 96.0f;
        const float StartX = WidthF - 456.0f;
        const float StepX  = 106.0f;
        const float Rad    = 44.0f;

        EncodeFuelLiquidComplication(OutBuffer, Typeface, StartX + 0.0f * StepX, BaseY, Rad, Reading.FuelFraction01, Reading.ElapsedSeconds, 1.0f);
        EncodeRadarSweepComplication(OutBuffer, Typeface, StartX + 1.0f * StepX, BaseY, Rad, Reading, 1.0f);
        EncodeThermalTickComplication(OutBuffer, Typeface, StartX + 2.0f * StepX, BaseY, Rad, Reading.CoolantTempCelsius, 1.0f);
        EncodeV2xChatComplication(OutBuffer, Typeface, StartX + 3.0f * StepX, BaseY, Rad, false, 1.0f);
        EncodeSosOctagonComplication(OutBuffer, Typeface, WidthF - 64.0f, 336.0f, 34.0f, 0.94f, false);
        return;
    }

    // Full 6-Complication Watch-Ultra Dock along bottom center + top-right SOS octagon
    const float DockCy = HeightF - 76.0f;
    const float StepX  = 114.0f;
    const float StartX = 0.5f * WidthF - 2.5f * StepX;
    const float Rad    = 47.0f;

    PanelBoxParameters DockTray {};
    DockTray.CenterX           = 0.5f * WidthF;
    DockTray.CenterY           = DockCy;
    DockTray.WidthPx           = 6.0f * StepX + 26.0f;
    DockTray.HeightPx          = 114.0f;
    DockTray.CornerRadiusPx    = 57.0f;
    DockTray.BorderThicknessPx = 1.4f;
    DockTray.PrimaryColor      = { 0.035f, 0.038f, 0.052f, 0.80f };
    DockTray.SecondaryColor    = { 0.16f, 0.19f, 0.26f, 0.72f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, DockTray);

    EncodeFuelLiquidComplication(OutBuffer, Typeface, StartX + 0.0f * StepX, DockCy, Rad, Reading.FuelFraction01, Reading.ElapsedSeconds, 1.0f);
    EncodeRadarSweepComplication(OutBuffer, Typeface, StartX + 1.0f * StepX, DockCy, Rad, Reading, 1.0f);
    EncodeThermalTickComplication(OutBuffer, Typeface, StartX + 2.0f * StepX, DockCy, Rad, Reading.CoolantTempCelsius, 1.0f);
    EncodeV2xChatComplication(OutBuffer, Typeface, StartX + 3.0f * StepX, DockCy, Rad, false, 1.0f);
    EncodeCompassEtaComplication(OutBuffer, Typeface, StartX + 4.0f * StepX, DockCy, Rad, Reading.HeadingDegrees, 1.0f);
    EncodeBoostPsiDotComplication(OutBuffer, Typeface, StartX + 5.0f * StepX, DockCy, Rad, Reading.TurboBoostBar, Reading.EscIntervening, 1.0f);

    EncodeSosOctagonComplication(OutBuffer, Typeface, WidthF - 74.0f, 128.0f, 40.0f, 0.96f, false);
}

void DashboardWidgetOverlayEncoder::EncodeBentoTelemetryDeck(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration,
    bool                               CompactPairOnly)
{
    const float WidthF = static_cast<float>(LastSurfaceWidthPx_);
    const float CardW  = 214.0f;
    const float CardH  = 152.0f;
    const float Gap    = 14.0f;
    const float RightCx= WidthF - 26.0f - 0.5f * CardW;
    const float LeftCx = RightCx - CardW - Gap;
    const float Row1Cy = 162.0f;
    const float Row2Cy = Row1Cy + CardH + Gap;

    const RgbaColor HeaderWhite { 0.96f, 0.97f, 1.00f, 0.96f };
    const RgbaColor MutedGray   { 0.50f, 0.52f, 0.60f, 0.88f };

    // CARD 1 (Top-Left): Fuel & Range Forecast Curve (Redesigned from Image 4 'Energy Forecast 71%')
    {
        AppendBentoGlassCard(OutBuffer, LeftCx, Row1Cy, CardW, CardH);
        const float Lx = LeftCx - 0.5f * CardW + 18.0f;
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "FUEL FORECAST", Lx, Row1Cy - 50.0f, 11.5f, HeaderWhite, TextHorizontalAlign::Left, 0.7f, 0.02f, 0.0f, {}, 0.90f);
        ModularGaugeComponents::AppendChevronSignal(
            OutBuffer, LeftCx + 0.5f * CardW - 18.0f, Row1Cy - 50.0f, 4.5f, 1.2f, 3.2f, 0.0f, 0.0f, MutedGray);

        // Coral glowing status dot + percentage
        const RgbaColor CoralAccent { 0.95f, 0.48f, 0.32f, 1.0f };
        PanelBoxParameters CoralDot {};
        CoralDot.CenterX        = Lx + 7.0f;
        CoralDot.CenterY        = Row1Cy - 12.0f;
        CoralDot.WidthPx        = 11.0f;
        CoralDot.HeightPx       = 11.0f;
        CoralDot.CornerRadiusPx = 5.5f;
        CoralDot.HaloRadiusPx   = 6.0f;
        CoralDot.PrimaryColor   = CoralAccent;
        CoralDot.SecondaryColor = CoralAccent;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, CoralDot);

        char PctStr[16] {};
        std::snprintf(PctStr, sizeof(PctStr), "%d%%", static_cast<int>(std::lround(std::clamp(Reading.FuelFraction01, 0.0f, 1.0f) * 100.0f)));
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, PctStr, Lx + 24.0f, Row1Cy - 12.0f, 25.0f, HeaderWhite, TextHorizontalAlign::Left, 0.6f, 0.025f, 0.0f, {}, 0.92f);

        // Subtle vertical time ticks + coral dashed history + glowing ring node + Bezier depletion curve
        const float GraphY = Row1Cy + 34.0f;
        for (int Tick = 0; Tick < 5; ++Tick)
        {
            const float Tx = Lx + 4.0f + static_cast<float>(Tick) * 42.0f;
            AppendAngledStroke(OutBuffer, Tx, GraphY - 16.0f, Tx, GraphY + 18.0f, 1.0f, { 0.24f, 0.25f, 0.32f, 0.65f }, 0.4f);
        }
        for (int Dash = 0; Dash < 4; ++Dash)
        {
            const float Dx0 = Lx + 2.0f + static_cast<float>(Dash) * 21.0f;
            AppendAngledStroke(OutBuffer, Dx0, GraphY - 2.0f - Dash * 0.8f, Dx0 + 12.0f, GraphY - 2.5f - Dash * 0.8f, 2.6f, { 0.66f, 0.32f, 0.28f, 0.88f }, 1.3f);
        }
        const float NodeX = Lx + 92.0f;
        const float NodeY = GraphY - 5.0f;
        ModularGaugeComponents::AppendQuadraticBezier(
            OutBuffer, NodeX + 7.0f, NodeY + 1.0f, NodeX + 52.0f, NodeY + 6.0f, LeftCx + 0.5f * CardW - 14.0f, GraphY + 20.0f,
            2.8f, CoralAccent, { 0.96f, 0.36f, 0.46f, 0.96f });

        PanelBoxParameters RingNode {};
        RingNode.CenterX           = NodeX;
        RingNode.CenterY           = NodeY;
        RingNode.WidthPx           = 15.0f;
        RingNode.HeightPx          = 15.0f;
        RingNode.CornerRadiusPx    = 7.5f;
        RingNode.BorderThicknessPx = 3.2f;
        RingNode.HaloRadiusPx      = 7.0f;
        RingNode.PrimaryColor      = { 0.08f, 0.07f, 0.10f, 1.0f };
        RingNode.SecondaryColor    = CoralAccent;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, RingNode);
    }

    // CARD 2 (Top-Right): Traction & Fatigue Risk 3-Wedge Card (Redesigned from Image 4 'Fatigue Risk Low')
    {
        AppendBentoGlassCard(OutBuffer, RightCx, Row1Cy, CardW, CardH);
        const float Lx = RightCx - 0.5f * CardW + 18.0f;
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "TRACTION RISK", Lx, Row1Cy - 50.0f, 11.5f, HeaderWhite, TextHorizontalAlign::Left, 0.7f, 0.02f, 0.0f, {}, 0.90f);
        ModularGaugeComponents::AppendChevronSignal(
            OutBuffer, RightCx + 0.5f * CardW - 18.0f, Row1Cy - 50.0f, 4.5f, 1.2f, 3.2f, 0.0f, 0.0f, MutedGray);

        const float GLoad = std::hypot(Reading.LateralG, Reading.LongitudinalG);
        const int RiskTier = (Reading.EscIntervening || GLoad > 0.95f) ? 3 : ((GLoad > 0.55f) ? 2 : 1);
        const char* TierLabel = (RiskTier == 3) ? "HIGH SLIP" : ((RiskTier == 2) ? "MODERATE" : "LOW");

        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, TierLabel, Lx, Row1Cy - 10.0f, 21.5f, HeaderWhite, TextHorizontalAlign::Left, 0.8f, 0.025f, 0.0f, {}, 0.92f);

        // 3 progressive stepped rounded bars
        for (int Seg = 0; Seg < 3; ++Seg)
        {
            const float SegW = 54.0f;
            const float SegH = 18.0f + static_cast<float>(Seg) * 4.0f;
            const float SegX = Lx + 0.5f * SegW + static_cast<float>(Seg) * (SegW + 7.5f);
            const float SegY = Row1Cy + 40.0f - static_cast<float>(Seg) * 2.0f;
            const bool  Lit  = (Seg < RiskTier);

            RgbaColor ActiveCol { 0.97f, 0.68f, 0.36f, 1.0f };
            if (Seg == 1) ActiveCol = { 0.98f, 0.50f, 0.24f, 1.0f };
            if (Seg == 2) ActiveCol = { 0.96f, 0.28f, 0.30f, 1.0f };

            PanelBoxParameters Wedge {};
            Wedge.CenterX        = SegX;
            Wedge.CenterY        = SegY;
            Wedge.WidthPx        = SegW;
            Wedge.HeightPx       = SegH;
            Wedge.CornerRadiusPx = 6.5f;
            Wedge.HaloRadiusPx   = Lit ? 5.0f : 0.0f;
            Wedge.Gradient       = BoxGradientDirection::HorizontalLinear;
            Wedge.PrimaryColor   = Lit ? ActiveCol : RgbaColor{ 0.18f, 0.19f, 0.23f, 0.90f };
            Wedge.SecondaryColor = Lit ? RgbaColor{ ActiveCol.Red, ActiveCol.Green * 0.88f, ActiveCol.Blue * 0.85f, 1.0f } : Wedge.PrimaryColor;
            ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Wedge);
        }
    }

    if (CompactPairOnly)
    {
        return;
    }

    // CARD 3 (Row 2 Left): Brake Reaction / Headway Gap (Image 4 'Reaction Time 245 ms')
    {
        AppendBentoGlassCard(OutBuffer, LeftCx, Row2Cy, CardW, CardH);
        const float Lx = LeftCx - 0.5f * CardW + 18.0f;
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "BRAKE REACTION", Lx, Row2Cy - 50.0f, 11.5f, HeaderWhite, TextHorizontalAlign::Left, 0.7f, 0.02f, 0.0f, {}, 0.90f);

        const RgbaColor LavCol { 0.66f, 0.58f, 0.98f, 1.0f };
        PanelBoxParameters MiniDial {};
        MiniDial.CenterX           = Lx + 8.0f;
        MiniDial.CenterY           = Row2Cy - 12.0f;
        MiniDial.WidthPx           = 16.0f;
        MiniDial.HeightPx          = 16.0f;
        MiniDial.CornerRadiusPx    = 8.0f;
        MiniDial.BorderThicknessPx = 2.2f;
        MiniDial.PrimaryColor      = { 0.12f, 0.10f, 0.20f, 1.0f };
        MiniDial.SecondaryColor    = LavCol;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, MiniDial);
        AppendAngledStroke(OutBuffer, Lx + 8.0f, Row2Cy - 12.0f, Lx + 13.0f, Row2Cy - 8.0f, 2.0f, LavCol, 0.8f);

        const int ReactionMs = 195 + static_cast<int>(std::lround(std::clamp(Reading.SpeedKph / 240.0f, 0.0f, 1.0f) * 58.0f));
        char MsStr[16] {};
        std::snprintf(MsStr, sizeof(MsStr), "%d", ReactionMs);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, MsStr, Lx + 24.0f, Row2Cy - 12.0f, 24.0f, HeaderWhite, TextHorizontalAlign::Left, 0.6f, 0.025f, 0.0f, {}, 0.92f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "ms", Lx + 84.0f, Row2Cy - 8.0f, 13.0f, { 0.78f, 0.80f, 0.88f, 0.92f }, TextHorizontalAlign::Left, 0.4f, 0.0f, 0.0f, {}, 0.90f);

        // Dark track + hatched lavender zone + glowing ring thumb
        const float BarY = Row2Cy + 28.0f;
        AppendAngledStroke(OutBuffer, Lx, BarY, Lx + 178.0f, BarY, 13.0f, { 0.18f, 0.18f, 0.23f, 0.92f }, 6.5f);
        for (int Hatch = 0; Hatch < 7; ++Hatch)
        {
            const float Hx = Lx + 96.0f + static_cast<float>(Hatch) * 11.0f;
            AppendAngledStroke(OutBuffer, Hx - 3.0f, BarY + 5.0f, Hx + 3.0f, BarY - 5.0f, 1.4f, { 0.48f, 0.40f, 0.78f, 0.65f }, 0.5f);
        }
        const float ThumbX = Lx + std::clamp((static_cast<float>(ReactionMs) - 100.0f) / 180.0f, 0.1f, 0.92f) * 178.0f;
        PanelBoxParameters Thumb {};
        Thumb.CenterX           = ThumbX;
        Thumb.CenterY           = BarY;
        Thumb.WidthPx           = 13.0f;
        Thumb.HeightPx          = 13.0f;
        Thumb.CornerRadiusPx    = 6.5f;
        Thumb.BorderThicknessPx = 3.0f;
        Thumb.HaloRadiusPx      = 6.0f;
        Thumb.PrimaryColor      = { 0.14f, 0.10f, 0.24f, 1.0f };
        Thumb.SecondaryColor    = { 0.84f, 0.76f, 1.00f, 1.0f };
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Thumb);

        ModularGaugeComponents::AppendCharacterRun(OutBuffer, Typeface, "100", Lx, BarY + 20.0f, 9.5f, MutedGray, TextHorizontalAlign::Left);
        ModularGaugeComponents::AppendCharacterRun(OutBuffer, Typeface, "200", Lx + 96.0f, BarY + 20.0f, 9.5f, MutedGray, TextHorizontalAlign::Left);
    }

    // CARD 4 (Row 2 Right): Regen & Boost Recovery (Image 4 'Recovery 61%' cyan-emerald gradient bar)
    {
        AppendBentoGlassCard(OutBuffer, RightCx, Row2Cy, CardW, CardH);
        const float Lx = RightCx - 0.5f * CardW + 18.0f;
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "REGEN RECOVERY", Lx, Row2Cy - 50.0f, 11.5f, HeaderWhite, TextHorizontalAlign::Left, 0.7f, 0.02f, 0.0f, {}, 0.90f);

        const RgbaColor MintCyan { 0.24f, 0.88f, 0.78f, 1.0f };
        PanelBoxParameters DiamondPlaque {};
        DiamondPlaque.CenterX           = Lx + 8.0f;
        DiamondPlaque.CenterY           = Row2Cy - 12.0f;
        DiamondPlaque.WidthPx           = 14.0f;
        DiamondPlaque.HeightPx          = 14.0f;
        DiamondPlaque.RotationRadians   = 0.25f * PiVal;
        DiamondPlaque.CornerRadiusPx    = 3.5f;
        DiamondPlaque.BorderThicknessPx = 2.2f;
        DiamondPlaque.PrimaryColor      = { 0.06f, 0.18f, 0.20f, 1.0f };
        DiamondPlaque.SecondaryColor    = MintCyan;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, DiamondPlaque);

        const int RecovPct = std::clamp(static_cast<int>(std::lround(61.0f + Reading.Brake01 * 32.0f + Reading.Throttle01 * 12.0f)), 0, 99);
        char RecStr[16] {};
        std::snprintf(RecStr, sizeof(RecStr), "%d%%", RecovPct);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, RecStr, Lx + 24.0f, Row2Cy - 12.0f, 25.0f, HeaderWhite, TextHorizontalAlign::Left, 0.6f, 0.025f, 0.0f, {}, 0.92f);

        const float BarY   = Row2Cy + 28.0f;
        const float FillW  = std::max(20.0f, 178.0f * (static_cast<float>(RecovPct) / 100.0f));
        AppendAngledStroke(OutBuffer, Lx, BarY, Lx + 178.0f, BarY, 13.0f, { 0.16f, 0.18f, 0.22f, 0.92f }, 6.5f);

        PanelBoxParameters GradBar {};
        GradBar.CenterX        = Lx + 0.5f * FillW;
        GradBar.CenterY        = BarY;
        GradBar.WidthPx        = FillW;
        GradBar.HeightPx       = 13.0f;
        GradBar.CornerRadiusPx = 6.5f;
        GradBar.Gradient       = BoxGradientDirection::HorizontalLinear;
        GradBar.PrimaryColor   = { 0.16f, 0.68f, 0.98f, 1.0f };
        GradBar.SecondaryColor = { 0.30f, 0.92f, 0.68f, 1.0f };
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, GradBar);

        ModularGaugeComponents::AppendCharacterRun(OutBuffer, Typeface, "0", Lx, BarY + 20.0f, 9.5f, MutedGray, TextHorizontalAlign::Left);
        ModularGaugeComponents::AppendCharacterRun(OutBuffer, Typeface, "50", Lx + 88.0f, BarY + 20.0f, 9.5f, MutedGray, TextHorizontalAlign::Left);
    }

    // CARD 5 (Row 3 Wide): Powertrain Feeling + Glowing Golden Lightning Bolt (Image 4 'Energy Feeling')
    {
        const float WideW  = CardW * 2.0f + Gap;
        const float WideH  = 146.0f;
        const float WideCx = 0.5f * (LeftCx + RightCx);
        const float WideCy = Row2Cy + 0.5f * CardH + Gap + 0.5f * WideH;

        AppendBentoGlassCard(OutBuffer, WideCx, WideCy, WideW, WideH);
        const float Lx = WideCx - 0.5f * WideW + 20.0f;
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "POWERTRAIN STATE", Lx, WideCy - 44.0f, 11.8f, HeaderWhite, TextHorizontalAlign::Left, 0.8f, 0.02f, 0.0f, {}, 0.92f);

        const char* ModeDesc = "SPORT - TWIN-TURBO ARMED";
        if (Configuration.DriveProfile == VehicleDriveProfile::Comfort) ModeDesc = "COMFORT - SMOOTH TOUR";
        else if (Configuration.DriveProfile == VehicleDriveProfile::Track) ModeDesc = "TRACK - MAX ATTACK";
        else if (Configuration.DriveProfile == VehicleDriveProfile::Drift) ModeDesc = "DRIFT - REAR BIAS";

        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, ModeDesc, Lx, WideCy + 10.0f, 18.0f, HeaderWhite, TextHorizontalAlign::Left, 0.7f, 0.025f, 0.0f, {}, 0.90f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "ALL 4 GPU SURFACES SYNCHRONIZED", Lx, WideCy + 36.0f, 10.5f, MutedGray, TextHorizontalAlign::Left, 0.6f, 0.0f, 0.0f, {}, 0.90f);

        // Warm golden radial glow + sculpted 2-stroke lightning bolt on the right
        const float BoltCx = WideCx + 0.5f * WideW - 56.0f;
        const float BoltCy = WideCy + 6.0f;
        PanelBoxParameters BoltGlow {};
        BoltGlow.CenterX        = BoltCx;
        BoltGlow.CenterY        = BoltCy + 12.0f;
        BoltGlow.WidthPx        = 110.0f;
        BoltGlow.HeightPx       = 110.0f;
        BoltGlow.CornerRadiusPx = 55.0f;
        BoltGlow.Gradient       = BoxGradientDirection::RadialCenter;
        BoltGlow.PrimaryColor   = { 0.96f, 0.58f, 0.12f, 0.28f };
        BoltGlow.SecondaryColor = { 0.08f, 0.06f, 0.04f, 0.0f };
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, BoltGlow);

        const RgbaColor BoltGold { 1.00f, 0.68f, 0.16f, 1.0f };
        const RgbaColor BoltDim  { 0.42f, 0.30f, 0.18f, 0.92f };
        AppendAngledStroke(OutBuffer, BoltCx + 10.0f, BoltCy - 36.0f, BoltCx - 16.0f, BoltCy + 2.0f, 13.0f, BoltDim, 4.0f);
        AppendAngledStroke(OutBuffer, BoltCx - 18.0f, BoltCy + 2.0f, BoltCx + 18.0f, BoltCy + 2.0f, 13.0f, BoltGold, 5.0f, 6.0f);
        AppendAngledStroke(OutBuffer, BoltCx + 14.0f, BoltCy + 2.0f, BoltCx - 6.0f, BoltCy + 42.0f, 12.0f, BoltGold, 4.0f, 6.0f);
    }
}

void DashboardWidgetOverlayEncoder::EncodeLayoutModePill(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const HmiInteractiveConfiguration& Configuration,
    float                              CenterX,
    float                              CenterY)
{
    // Glowing Violet-Magenta Capsule Mode Switcher (inspired by Image 4 bottom glowing purple pill)
    const float PillW = 198.0f;
    const float PillH = 38.0f;
    PillMinX_ = CenterX - 0.5f * PillW;
    PillMinY_ = CenterY - 0.5f * PillH;
    PillMaxX_ = CenterX + 0.5f * PillW;
    PillMaxY_ = CenterY + 0.5f * PillH;

    PanelBoxParameters Pill {};
    Pill.CenterX           = CenterX;
    Pill.CenterY           = CenterY;
    Pill.WidthPx           = PillW;
    Pill.HeightPx          = PillH;
    Pill.CornerRadiusPx    = 19.0f;
    Pill.BorderThicknessPx = 1.6f;
    Pill.HaloRadiusPx      = 10.0f;
    Pill.Gradient          = BoxGradientDirection::VerticalLinear;
    Pill.PrimaryColor      = { 0.32f, 0.20f, 0.68f, 0.88f };
    Pill.SecondaryColor    = { 0.68f, 0.48f, 1.00f, 0.95f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Pill);

    const char* LayoutLabel = "UI: HYBRID DOCK";
    switch (Configuration.WidgetLayout)
    {
        case DashboardWidgetLayout::CircularComplications: LayoutLabel = "UI: COMPLICATIONS"; break;
        case DashboardWidgetLayout::BentoTelemetryCards:   LayoutLabel = "UI: BENTO CARDS";   break;
        case DashboardWidgetLayout::HybridDriverDock:      LayoutLabel = "UI: HYBRID DOCK";   break;
        case DashboardWidgetLayout::TransientPopupsOnly:   LayoutLabel = "UI: POPUPS ONLY";   break;
        default: break;
    }

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, LayoutLabel, CenterX, CenterY, 11.5f,
        { 0.99f, 0.98f, 1.00f, 0.98f }, TextHorizontalAlign::Center, 0.8f, 0.025f, 0.0f, {}, 0.92f);
}

WidgetOverlayHitResult DashboardWidgetOverlayEncoder::EvaluateScreenTouch(
    float NormalizedU,
    float NormalizedV) const noexcept
{
    WidgetOverlayHitResult Out {};
    const float Px = std::clamp(NormalizedU, 0.0f, 1.0f) * static_cast<float>(LastSurfaceWidthPx_);
    const float Py = std::clamp(NormalizedV, 0.0f, 1.0f) * static_cast<float>(LastSurfaceHeightPx_);

    if (Px >= PillMinX_ && Px <= PillMaxX_ && Py >= PillMinY_ && Py <= PillMaxY_)
    {
        Out.HitLayoutSwitcher = true;
        return Out;
    }

    const float CenterX = 0.5f * static_cast<float>(LastSurfaceWidthPx_);
    for (size_t Idx = 0u; Idx < ActivePopups_.size(); ++Idx)
    {
        const float CardY = 132.0f + static_cast<float>(Idx) * 116.0f;
        if (std::fabs(Px - CenterX) <= 240.0f && std::fabs(Py - CardY) <= 54.0f)
        {
            Out.DismissedPopupIdx = static_cast<uint32_t>(Idx);
            return Out;
        }
    }
    return Out;
}

} // namespace Frontier::Components::Instrumentation
