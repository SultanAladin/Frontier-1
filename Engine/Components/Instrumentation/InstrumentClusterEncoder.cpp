/*============================================================================================================================================
                                                   INSTRUMENTCLUSTERENCODER.CPP
============================================================================================================================================*/
// 🧩 Three animated automotive digital cluster themes composed from modular GPU SDF/MSDF primitive components

#include "Engine/Components/Instrumentation/InstrumentClusterEncoder.h"
#include "Engine/Components/Instrumentation/ModularGaugeComponents.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <string>

namespace Frontier::Components::Instrumentation
{

namespace
{

constexpr float PiConst = 3.14159265359f;

void AppendStraightBar(
    InstrumentPrimitiveBuffer& Buffer,
    float                      X0,
    float                      Y0,
    float                      X1,
    float                      Y1,
    float                      ThicknessPx,
    const RgbaColor&           Color,
    float                      CornerRadiusPx = 1.0f,
    float                      HaloRadiusPx   = 0.0f)
{
    const float Dx  = X1 - X0;
    const float Dy  = Y1 - Y0;
    const float Len = std::hypot(Dx, Dy);
    if (Len < 0.25f)
    {
        return;
    }
    PanelBoxParameters Bar {};
    Bar.CenterX        = 0.5f * (X0 + X1);
    Bar.CenterY        = 0.5f * (Y0 + Y1);
    Bar.WidthPx        = Len;
    Bar.HeightPx       = ThicknessPx;
    Bar.CornerRadiusPx = CornerRadiusPx;
    Bar.RotationRadians= std::atan2(Dy, Dx);
    Bar.HaloRadiusPx   = HaloRadiusPx;
    Bar.PrimaryColor   = Color;
    Bar.SecondaryColor = Color;
    ModularGaugeComponents::AppendRoundedPanel(Buffer, Bar);
}

void AppendFuelDispenserIcon(
    InstrumentPrimitiveBuffer& Buffer,
    float                      CenterX,
    float                      CenterY,
    float                      Scale,
    const RgbaColor&           IconColor,
    const RgbaColor&           CutoutColor,
    bool                       IncludeLeftTankArrow)
{
    if (IncludeLeftTankArrow)
    {
        // Small left-pointing triangle indicating fuel filler door side
        ModularGaugeComponents::AppendChevronSignal(
            Buffer, CenterX - 15.5f * Scale, CenterY + 1.0f * Scale,
            4.2f * Scale, 1.5f * Scale, 2.8f * Scale, PiConst, 0.0f, IconColor);
    }

    // Pump cabinet body
    PanelBoxParameters Body {};
    Body.CenterX        = CenterX;
    Body.CenterY        = CenterY;
    Body.WidthPx        = 15.0f * Scale;
    Body.HeightPx       = 22.0f * Scale;
    Body.CornerRadiusPx = 2.4f * Scale;
    Body.PrimaryColor   = IconColor;
    Body.SecondaryColor = IconColor;
    ModularGaugeComponents::AppendRoundedPanel(Buffer, Body);

    // Upper display window cutout
    PanelBoxParameters Win {};
    Win.CenterX        = CenterX;
    Win.CenterY        = CenterY - 5.2f * Scale;
    Win.WidthPx        = 10.2f * Scale;
    Win.HeightPx       = 6.6f * Scale;
    Win.CornerRadiusPx = 1.2f * Scale;
    Win.PrimaryColor   = CutoutColor;
    Win.SecondaryColor = CutoutColor;
    ModularGaugeComponents::AppendRoundedPanel(Buffer, Win);

    // Bottom plinth
    PanelBoxParameters Base {};
    Base.CenterX        = CenterX;
    Base.CenterY        = CenterY + 11.6f * Scale;
    Base.WidthPx        = 19.0f * Scale;
    Base.HeightPx       = 2.6f * Scale;
    Base.CornerRadiusPx = 1.0f * Scale;
    Base.PrimaryColor   = IconColor;
    Base.SecondaryColor = IconColor;
    ModularGaugeComponents::AppendRoundedPanel(Buffer, Base);

    // Right hose loop + angled nozzle
    ModularGaugeComponents::AppendQuadraticBezier(
        Buffer,
        CenterX + 7.2f * Scale, CenterY - 1.5f * Scale,
        CenterX + 14.5f * Scale, CenterY + 8.5f * Scale,
        CenterX + 12.2f * Scale, CenterY - 6.5f * Scale,
        1.15f * Scale, IconColor, IconColor);
    AppendStraightBar(
        Buffer,
        CenterX + 12.2f * Scale, CenterY - 6.5f * Scale,
        CenterX + 9.2f * Scale, CenterY - 10.2f * Scale,
        2.1f * Scale, IconColor, 0.8f * Scale);
}

void AppendCoolantThermometerIcon(
    InstrumentPrimitiveBuffer& Buffer,
    float                      CenterX,
    float                      CenterY,
    float                      Scale,
    const RgbaColor&           IconColor)
{
    // Vertical thermometer stem & bulb
    AppendStraightBar(
        Buffer, CenterX, CenterY - 11.5f * Scale, CenterX, CenterY + 2.5f * Scale,
        2.6f * Scale, IconColor, 1.2f * Scale);
    PanelBoxParameters Bulb {};
    Bulb.CenterX        = CenterX;
    Bulb.CenterY        = CenterY + 3.2f * Scale;
    Bulb.WidthPx        = 6.4f * Scale;
    Bulb.HeightPx       = 6.4f * Scale;
    Bulb.CornerRadiusPx = 3.2f * Scale;
    Bulb.PrimaryColor   = IconColor;
    Bulb.SecondaryColor = IconColor;
    ModularGaugeComponents::AppendRoundedPanel(Buffer, Bulb);

    // Three graduation ticks on right of stem
    for (int TickIdx = 0; TickIdx < 3; ++TickIdx)
    {
        const float Ty = CenterY - (9.5f - static_cast<float>(TickIdx) * 3.8f) * Scale;
        AppendStraightBar(Buffer, CenterX + 1.2f * Scale, Ty, CenterX + 5.8f * Scale, Ty, 1.6f * Scale, IconColor, 0.6f * Scale);
    }

    // Twin wavy liquid lines underneath
    for (int WaveRow = 0; WaveRow < 2; ++WaveRow)
    {
        const float Wy = CenterY + (7.8f + static_cast<float>(WaveRow) * 4.2f) * Scale;
        ModularGaugeComponents::AppendQuadraticBezier(
            Buffer, CenterX - 11.5f * Scale, Wy, CenterX - 5.8f * Scale, Wy - 2.4f * Scale, CenterX, Wy,
            1.05f * Scale, IconColor, IconColor);
        ModularGaugeComponents::AppendQuadraticBezier(
            Buffer, CenterX, Wy, CenterX + 5.8f * Scale, Wy + 2.4f * Scale, CenterX + 11.5f * Scale, Wy,
            1.05f * Scale, IconColor, IconColor);
    }
}

[[nodiscard]] std::string ConvertToChiseledText(std::string_view AsciiDigits)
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

void AppendGiantOctagonalGear(
    InstrumentPrimitiveBuffer& Buffer,
    int32_t                    ActiveGear,
    float                      CenterX,
    float                      CenterY,
    float                      HalfWidthPx,
    float                      HalfHeightPx,
    float                      StrokePx,
    const RgbaColor&           Color)
{
    const float Ht  = 0.5f * StrokePx;
    const float Bev = StrokePx * 1.15f;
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
        // Extend endpoints slightly by 0.36 * StrokePx so chamfered corners meet cleanly
        const float Ext = StrokePx * 0.36f;
        AppendStraightBar(Buffer, X0 - Ux * Ext, Y0 - Uy * Ext, X1 + Ux * Ext, Y1 + Uy * Ext, StrokePx, Color, 2.2f, 0.0f);
    };

    if (ActiveGear < 0) // 'R'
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
    if (ActiveGear == 0) // 'N'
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
        default: // 8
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

void EvaluateHockeyRibbonRails(
    float  StationU,
    float& OutTopX,
    float& OutTopY,
    float& OutBotX,
    float& OutBotY) noexcept
{
    const float U = std::clamp(StationU, 0.0f, 7.0f);
    if (U <= 2.5f)
    {
        const float T = U / 2.5f;
        OutTopX = 62.0f  + (227.0f - 62.0f)  * T;
        OutTopY = 382.0f + (172.0f - 382.0f) * T;
        OutBotX = 88.0f  + (278.0f - 88.0f)  * T;
        OutBotY = 404.0f + (224.0f - 404.0f) * T;
    }
    else if (U <= 4.0f)
    {
        const float T  = (U - 2.5f) / 1.5f;
        const float Om = 1.0f - T;
        OutTopX = Om * Om * 227.0f + 2.0f * Om * T * 325.0f + T * T * 434.0f;
        OutTopY = Om * Om * 172.0f + 2.0f * Om * T * 48.0f  + T * T * 48.0f;
        OutBotX = Om * Om * 278.0f + 2.0f * Om * T * 350.0f + T * T * 434.0f;
        OutBotY = Om * Om * 224.0f + 2.0f * Om * T * 156.0f + T * T * 156.0f;
    }
    else
    {
        const float Dx = (U - 4.0f) * 204.0f;
        OutTopX = 434.0f + Dx;
        OutTopY = 48.0f;
        OutBotX = 434.0f + Dx;
        OutBotY = 156.0f;
    }
}

[[nodiscard]] const char* ResolveDriveProfileTitle(VehicleDriveProfile Profile) noexcept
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

[[nodiscard]] RgbaColor ResolveDriveProfileAccent(VehicleDriveProfile Profile) noexcept
{
    switch (Profile)
    {
        case VehicleDriveProfile::Comfort: return { 0.36f, 0.78f, 0.98f, 1.0f };
        case VehicleDriveProfile::Sport:   return { 0.24f, 0.92f, 0.72f, 1.0f };
        case VehicleDriveProfile::Track:   return { 1.00f, 0.68f, 0.18f, 1.0f };
        case VehicleDriveProfile::Drift:   return { 0.98f, 0.34f, 0.42f, 1.0f };
        default:                           return { 0.24f, 0.92f, 0.72f, 1.0f };
    }
}

void FormatGearText(int32_t Gear, char OutBuf[8]) noexcept
{
    if (Gear < 0)
    {
        std::snprintf(OutBuf, 8u, "R");
    }
    else if (Gear == 0)
    {
        std::snprintf(OutBuf, 8u, "N");
    }
    else
    {
        std::snprintf(OutBuf, 8u, "%d", std::clamp(Gear, 1, 99));
    }
}

} // namespace

void InstrumentClusterEncoder::Initialize() noexcept
{
    SmoothedRpm_           = {};
    SmoothedSpeedKph_      = {};
    SmoothedBoostBar_      = {};
    SmoothedLateralG_      = {};
    SmoothedLongitudinalG_ = {};
    GearScalePulse_        = {};
    PeakRpmTracker_        = {};
    PeakCombinedGTracker_  = {};
    PreviousGear_          = 1;
}

void InstrumentClusterEncoder::EncodeSurface(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration)
{
    OutBuffer.ResetEntries();

    const float WidthF  = static_cast<float>(OutBuffer.QueryWidthPx());
    const float HeightF = static_cast<float>(OutBuffer.QueryHeightPx());
    const float Dt      = std::clamp(Reading.DeltaSeconds, 1.0f / 240.0f, 0.05f);

    const float SmoothedRpm   = SmoothedRpm_.AdvanceMotion(Reading.EngineRpm, 32.0f, 0.78f, Dt);
    const float NeedleVelRpmS = SmoothedRpm_.Velocity;
    const float PeakHeldRpm   = PeakRpmTracker_.AdvancePeak(SmoothedRpm, 1.15f, 1450.0f, Dt);
    const float SmoothedSpeed = SmoothedSpeedKph_.AdvanceMotion(Reading.SpeedKph, 22.0f, 0.90f, Dt);
    const float SmoothedBoost = SmoothedBoostBar_.AdvanceMotion(Reading.TurboBoostBar, 24.0f, 0.84f, Dt);
    const float SmoothedLatG  = SmoothedLateralG_.AdvanceMotion(Reading.LateralG, 18.0f, 0.82f, Dt);
    const float SmoothedLonG  = SmoothedLongitudinalG_.AdvanceMotion(Reading.LongitudinalG, 18.0f, 0.82f, Dt);
    const float InstantCombG  = std::hypot(SmoothedLatG, SmoothedLonG);
    const float PeakCombinedG = PeakCombinedGTracker_.AdvancePeak(InstantCombG, 2.40f, 0.35f, Dt);

    if (Reading.ActiveGear != PreviousGear_)
    {
        GearScalePulse_.Position = 1.28f;
        GearScalePulse_.Velocity = 0.0f;
        GearScalePulse_.Seeded   = true;
        PreviousGear_            = Reading.ActiveGear;
    }
    (void)GearScalePulse_.AdvanceMotion(1.0f, 26.0f, 0.62f, Dt);

    const bool RedlineFlash =
        (SmoothedRpm >= Reading.RedlineRpm) &&
        (std::sin(static_cast<float>(Reading.ElapsedSeconds) * 32.0f) > -0.10f);

    if (Configuration.ClusterTheme == ClusterDesignTheme::SportChronoGForce)
    {
        EncodeSportChronoGForce(
            OutBuffer, Typeface, Reading, Configuration,
            SmoothedRpm, SmoothedSpeed, SmoothedLatG, SmoothedLonG, PeakCombinedG);
        return;
    }
    if (Configuration.ClusterTheme == ClusterDesignTheme::ApexHockeyRibbon)
    {
        EncodeApexHockeyRibbon(
            OutBuffer, Typeface, Reading, Configuration,
            SmoothedRpm, SmoothedSpeed, RedlineFlash);
        return;
    }
    if (Configuration.ClusterTheme == ClusterDesignTheme::LuxuryFiligreeMedallion)
    {
        EncodeLuxuryFiligreeMedallion(OutBuffer, Typeface, SmoothedRpm, SmoothedSpeed);
        return;
    }
    if (Configuration.ClusterTheme == ClusterDesignTheme::CobaltDualDialShowcase)
    {
        EncodeCobaltDualDialShowcase(OutBuffer, Typeface, Reading, SmoothedRpm, SmoothedSpeed);
        return;
    }

    // Cluster deep OLED binnacle background + subtle ambient accent top sheen
    const RgbaColor ProfileAccent = ResolveDriveProfileAccent(Configuration.DriveProfile);
    PanelBoxParameters Bg {};
    Bg.CenterX        = 0.5f * WidthF;
    Bg.CenterY        = 0.5f * HeightF;
    Bg.WidthPx        = WidthF;
    Bg.HeightPx       = HeightF;
    Bg.CornerRadiusPx = 28.0f;
    Bg.Gradient       = BoxGradientDirection::VerticalLinear;
    Bg.PrimaryColor   = RedlineFlash
        ? RgbaColor{ 0.16f, 0.045f, 0.055f, 1.0f }
        : RgbaColor{ 0.055f, 0.065f, 0.082f, 1.0f };
    Bg.SecondaryColor = { 0.025f, 0.030f, 0.038f, 1.0f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Bg);

    // Top status header ribbon (Drive Profile, Telltale Indicators, Odometer, Fuel Range)
    PanelBoxParameters TopBar {};
    TopBar.CenterX           = 0.5f * WidthF;
    TopBar.CenterY           = 26.0f;
    TopBar.WidthPx           = WidthF - 80.0f;
    TopBar.HeightPx          = 34.0f;
    TopBar.CornerRadiusPx    = 17.0f;
    TopBar.BorderThicknessPx = 1.0f;
    TopBar.PrimaryColor      = { 0.085f, 0.098f, 0.122f, 0.92f };
    TopBar.SecondaryColor    = { 0.20f, 0.24f, 0.30f, 0.70f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, TopBar);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, ResolveDriveProfileTitle(Configuration.DriveProfile),
        84.0f, 26.0f, 14.0f, ProfileAccent, TextHorizontalAlign::Left, 1.8f);

    // Active chassis assist indicators (ESC / TCS / ABS)
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, Configuration.StabilityEscEnabled ? "ESC ON" : "ESC OFF",
        244.0f, 26.0f, 12.5f,
        Reading.EscIntervening ? RgbaColor{ 1.0f, 0.72f, 0.18f, 1.0f }
                               : (Configuration.StabilityEscEnabled ? RgbaColor{ 0.56f, 0.66f, 0.76f, 0.9f }
                                                                    : RgbaColor{ 0.98f, 0.42f, 0.30f, 0.95f }),
        TextHorizontalAlign::Left, 1.2f);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, Configuration.TractionTcsEnabled ? "TCS SPORT" : "TCS DRIFT",
        356.0f, 26.0f, 12.5f,
        Reading.TcsIntervening ? RgbaColor{ 1.0f, 0.72f, 0.18f, 1.0f } : RgbaColor{ 0.56f, 0.66f, 0.76f, 0.9f },
        TextHorizontalAlign::Left, 1.2f);

    if (Reading.AbsIntervening)
    {
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "ABS", 492.0f, 26.0f, 13.0f,
            { 1.0f, 0.68f, 0.16f, 1.0f }, TextHorizontalAlign::Left, 1.4f);
    }

    // Live glowing ISO vehicle informational lamps in central header crown
    {
        const RgbaColor LampBlue  = Configuration.WindshieldHudEnabled
            ? RgbaColor{ 0.22f, 0.66f, 1.00f, 1.0f } : RgbaColor{ 0.24f, 0.30f, 0.38f, 0.55f };
        const RgbaColor LampGreen = Reading.AugmentedHud.RoadCarpetEnabled
            ? RgbaColor{ 0.18f, 0.90f, 0.36f, 1.0f } : RgbaColor{ 0.24f, 0.30f, 0.38f, 0.55f };
        const RgbaColor LampAbs   = Reading.AbsIntervening
            ? RgbaColor{ 1.00f, 0.66f, 0.12f, 1.0f } : RgbaColor{ 0.38f, 0.34f, 0.26f, 0.58f };
        const RgbaColor LampEsc   = (Reading.EscIntervening || !Configuration.StabilityEscEnabled)
            ? RgbaColor{ 1.00f, 0.64f, 0.12f, 1.0f } : RgbaColor{ 0.38f, 0.34f, 0.26f, 0.58f };
        const RgbaColor LampHot   = (Reading.CoolantTempCelsius > 104.0f)
            ? RgbaColor{ 0.98f, 0.24f, 0.20f, 1.0f } : RgbaColor{ 0.36f, 0.26f, 0.28f, 0.55f };

        ModularGaugeComponents::AppendComplicationMotif(
            OutBuffer, 28u, 566.0f, 26.0f, 28.0f, 28.0f, LampBlue, LampBlue, 0.0f,
            Configuration.WindshieldHudEnabled ? 0.78f : 0.15f, 14.0f, 0.0f);
        ModularGaugeComponents::AppendComplicationMotif(
            OutBuffer, 28u, 608.0f, 26.0f, 28.0f, 28.0f, LampGreen, LampGreen, 0.0f,
            Reading.AugmentedHud.RoadCarpetEnabled ? 0.82f : 0.15f, 22.0f, 0.0f);
        ModularGaugeComponents::AppendComplicationMotif(
            OutBuffer, 28u, 650.0f, 26.0f, 28.0f, 28.0f, LampGreen, LampGreen, 0.0f,
            (Reading.SpeedKph > 40.0f) ? 0.78f : 0.20f, 24.0f, 0.0f);
        ModularGaugeComponents::AppendComplicationMotif(
            OutBuffer, 28u, 692.0f, 26.0f, 28.0f, 28.0f, LampAbs, LampAbs, 0.0f,
            Reading.AbsIntervening ? 0.95f : 0.20f, 0.0f, 2.0f);
        ModularGaugeComponents::AppendComplicationMotif(
            OutBuffer, 28u, 734.0f, 26.0f, 28.0f, 28.0f, LampEsc, LampEsc, 0.0f,
            (Reading.EscIntervening || !Configuration.StabilityEscEnabled) ? 0.92f : 0.20f, 11.0f, 1.0f);
        ModularGaugeComponents::AppendComplicationMotif(
            OutBuffer, 28u, 776.0f, 26.0f, 28.0f, 28.0f, LampHot, LampHot, 0.0f,
            (Reading.CoolantTempCelsius > 104.0f) ? 0.95f : 0.20f, 6.0f, 0.0f);
    }

    char RangeOdoBuf[64] {};
    std::snprintf(RangeOdoBuf, sizeof(RangeOdoBuf), "RANGE %3.0f KM   |   ODO %06.1f KM", Reading.EstimatedRangeKm, Reading.OdometerKm);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, RangeOdoBuf, WidthF - 84.0f, 26.0f, 12.5f,
        { 0.74f, 0.80f, 0.88f, 0.92f }, TextHorizontalAlign::Right, 1.1f);

    switch (Configuration.ClusterTheme)
    {
        case ClusterDesignTheme::HorizontalRibbonTach:
            EncodeHorizontalRibbonTach(
                OutBuffer, Typeface, Reading, Configuration,
                SmoothedRpm, PeakHeldRpm, SmoothedSpeed, SmoothedBoost, RedlineFlash);
            break;
        case ClusterDesignTheme::MinimalistPerformanceHalo:
            EncodeMinimalistPerformanceHalo(
                OutBuffer, Typeface, Reading, Configuration,
                SmoothedRpm, SmoothedSpeed, SmoothedBoost, RedlineFlash);
            break;
        case ClusterDesignTheme::ChronoDualDial:
        default:
            EncodeChronoDualDial(
                OutBuffer, Typeface, Reading, Configuration,
                SmoothedRpm, NeedleVelRpmS, PeakHeldRpm, SmoothedSpeed, SmoothedBoost, RedlineFlash);
            break;
    }

    // Bottom fluid/fuel bar across all themes
    const float FooterY = HeightF - 24.0f;
    char TempFooter[64] {};
    std::snprintf(TempFooter, sizeof(TempFooter), "WATER %2.0fC   OIL %3.0fC", Reading.CoolantTempCelsius, Reading.OilTempCelsius);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, TempFooter, 84.0f, FooterY, 12.5f,
        { 0.62f, 0.70f, 0.80f, 0.90f }, TextHorizontalAlign::Left, 1.1f);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "FUEL", WidthF - 252.0f, FooterY, 12.0f,
        { 0.62f, 0.70f, 0.80f, 0.90f }, TextHorizontalAlign::Right, 1.1f);
    ModularGaugeComponents::AppendSegmentedMeter(
        OutBuffer, WidthF - 156.0f, FooterY, 160.0f, 10.0f, 12u, Reading.FuelFraction01, 2.5f, 2.5f, false,
        (Reading.FuelFraction01 < 0.18f) ? RgbaColor{ 0.98f, 0.30f, 0.26f, 1.0f } : RgbaColor{ 0.24f, 0.82f, 0.96f, 1.0f },
        ProfileAccent);
}

void InstrumentClusterEncoder::EncodeChronoDualDial(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration,
    float                              SmoothedRpm,
    float                              NeedleVelocityRpmS,
    float                              PeakHeldRpm,
    float                              SmoothedSpeedKph,
    float                              SmoothedBoostBar,
    bool                               RedlineFlashActive)
{
    const RgbaColor Accent      = ResolveDriveProfileAccent(Configuration.DriveProfile);
    const RgbaColor CrimsonRed  { 1.00f, 0.24f, 0.28f, 1.0f };
    const float     MaxRpm      = std::max(1000.0f, Reading.MaximumRpm);
    const float     RpmFrac     = std::clamp(SmoothedRpm / MaxRpm, 0.0f, 1.0f);
    const float     PeakFrac    = std::clamp(PeakHeldRpm / MaxRpm, 0.0f, 1.0f);
    const float     RedlineFrac = std::clamp(Reading.RedlineRpm / MaxRpm, 0.50f, 0.98f);

    // Center Hero Tachometer (X = 640, Y = 258, OuterR = 186)
    constexpr float TachX      = 640.0f;
    constexpr float TachY      = 258.0f;
    constexpr float StartAngle = 2.268928f;  // +130 deg (bottom-left in Y-down screen space)
    constexpr float FullSweep  = 4.886922f;  // 280 deg clockwise sweep

    // Dial recessed inner disc
    RadialArcParameters BezelRing {};
    BezelRing.CenterX       = TachX;
    BezelRing.CenterY       = TachY;
    BezelRing.InnerRadiusPx = 0.0f;
    BezelRing.OuterRadiusPx = 192.0f;
    BezelRing.StartAngleRad = 0.0f;
    BezelRing.SweepAngleRad = 6.2830f;
    BezelRing.StartColor    = { 0.075f, 0.088f, 0.112f, 0.98f };
    BezelRing.EndColor      = { 0.045f, 0.052f, 0.068f, 0.98f };
    ModularGaugeComponents::AppendRadialArc(OutBuffer, BezelRing);

    // Inactive background arc + Redline warning zone arc
    RadialArcParameters BaseTrack {};
    BaseTrack.CenterX          = TachX;
    BaseTrack.CenterY          = TachY;
    BaseTrack.InnerRadiusPx    = 166.0f;
    BaseTrack.OuterRadiusPx    = 184.0f;
    BaseTrack.StartAngleRad    = StartAngle;
    BaseTrack.SweepAngleRad    = FullSweep;
    BaseTrack.RoundCapsEnabled = false;
    BaseTrack.StartColor       = { 0.14f, 0.17f, 0.22f, 0.90f };
    BaseTrack.EndColor         = { 0.18f, 0.21f, 0.27f, 0.90f };
    ModularGaugeComponents::AppendRadialArc(OutBuffer, BaseTrack);

    RadialArcParameters RedZone = BaseTrack;
    RedZone.InnerRadiusPx = 170.0f;
    RedZone.OuterRadiusPx = 184.0f;
    RedZone.StartAngleRad = StartAngle + FullSweep * RedlineFrac;
    RedZone.SweepAngleRad = FullSweep * (1.0f - RedlineFrac);
    RedZone.StartColor    = { 0.85f, 0.18f, 0.22f, 0.55f };
    RedZone.EndColor      = CrimsonRed;
    ModularGaugeComponents::AppendRadialArc(OutBuffer, RedZone);

    // Live illuminated RPM sweep arc
    RadialArcParameters ActiveArc = BaseTrack;
    ActiveArc.InnerRadiusPx    = 168.0f;
    ActiveArc.OuterRadiusPx    = 184.0f;
    ActiveArc.SweepAngleRad    = std::max(0.02f, FullSweep * RpmFrac);
    ActiveArc.HaloRadiusPx     = RedlineFlashActive ? 14.0f : 8.0f;
    ActiveArc.RoundCapsEnabled = false;
    ActiveArc.StartColor       = { 0.18f, 0.78f, 0.98f, 0.96f };
    ActiveArc.EndColor         = (RpmFrac >= RedlineFrac) ? CrimsonRed : Accent;
    ModularGaugeComponents::AppendRadialArc(OutBuffer, ActiveArc);

    // Peak-hold RPM glowing marker tick
    RadialArcParameters PeakMarker {};
    PeakMarker.CenterX          = TachX;
    PeakMarker.CenterY          = TachY;
    PeakMarker.InnerRadiusPx    = 156.0f;
    PeakMarker.OuterRadiusPx    = 187.0f;
    PeakMarker.StartAngleRad    = StartAngle + FullSweep * PeakFrac - 0.014f;
    PeakMarker.SweepAngleRad    = 0.028f;
    PeakMarker.HaloRadiusPx     = 6.0f;
    PeakMarker.RoundCapsEnabled = false;
    PeakMarker.StartColor       = { 1.0f, 0.86f, 0.28f, 0.98f };
    PeakMarker.EndColor         = { 1.0f, 0.86f, 0.28f, 0.98f };
    ModularGaugeComponents::AppendRadialArc(OutBuffer, PeakMarker);

    // 86-tick PolarTickRing in ONE single GPU instance!
    PolarTickRingParameters Ticks {};
    Ticks.CenterX          = TachX;
    Ticks.CenterY          = TachY;
    Ticks.MajorInnerRadius = 148.0f;
    Ticks.OuterRadius      = 164.0f;
    Ticks.StartAngleRad    = StartAngle;
    Ticks.SweepAngleRad    = FullSweep;
    Ticks.TotalTickCount   = 86u;
    Ticks.MajorTickStride  = 10u;
    Ticks.MajorHalfWidthPx = 1.65f;
    Ticks.RedlineStartFrac = RedlineFrac;
    Ticks.NormalColor      = { 0.88f, 0.92f, 0.97f, 0.94f };
    Ticks.RedlineColor     = CrimsonRed;
    ModularGaugeComponents::AppendPolarTickRing(OutBuffer, Ticks);

    // Major numeral labels 0..8 around dial
    for (int RpmK = 0; RpmK <= 8; ++RpmK)
    {
        const float Frac = (static_cast<float>(RpmK) * 1000.0f) / MaxRpm;
        if (Frac > 1.02f)
        {
            break;
        }
        const float Ang = StartAngle + FullSweep * Frac;
        const float Nx  = TachX + std::cos(Ang) * 127.0f;
        const float Ny  = TachY + std::sin(Ang) * 127.0f;
        char LabelBuf[4] {};
        std::snprintf(LabelBuf, sizeof(LabelBuf), "%d", RpmK);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, LabelBuf, Nx, Ny, 18.0f,
            (Frac >= RedlineFrac - 0.01f) ? CrimsonRed : RgbaColor{ 0.88f, 0.92f, 0.96f, 0.96f },
            TextHorizontalAlign::Center, 0.0f);
    }

    // Center Gear & Rolling Speed inside Tachometer
    char GearStr[8] {};
    FormatGearText(Reading.ActiveGear, GearStr);
    const float GearScale = std::clamp(GearScalePulse_.Position, 0.90f, 1.35f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, GearStr, TachX, TachY - 26.0f, 56.0f * GearScale,
        RedlineFlashActive ? CrimsonRed : Accent, TextHorizontalAlign::Center, 0.0f, 0.03f, 0.35f, Accent);

    ModularGaugeComponents::AppendRollingSpeedReadout(
        OutBuffer, Typeface, SmoothedSpeedKph, TachX, TachY + 52.0f, 40.0f,
        { 0.96f, 0.98f, 1.0f, 1.0f }, 0.22f, Accent);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "KM/H  x1000 RPM", TachX, TachY + 86.0f, 11.5f,
        { 0.56f, 0.64f, 0.74f, 0.92f }, TextHorizontalAlign::Center, 1.2f);

    // Dynamic Tapered Needle + Velocity Motion Trail
    TaperedNeedleParameters Needle {};
    Needle.CenterX           = TachX;
    Needle.CenterY           = TachY;
    Needle.AngleRadians      = StartAngle + FullSweep * RpmFrac;
    Needle.InnerStartRadius  = 34.0f;
    Needle.TipRadius         = 180.0f;
    Needle.RootHalfWidthPx   = 4.0f;
    Needle.TipHalfWidthPx    = 1.1f;
    Needle.BossRadiusPx      = 0.0f;
    Needle.TrailSweepRadians = std::clamp((NeedleVelocityRpmS / MaxRpm) * FullSweep * 0.085f, -0.55f, 0.55f);
    Needle.NeedleColor       = { 1.00f, 0.34f, 0.26f, 1.0f };
    Needle.TrailColor        = Accent;
    ModularGaugeComponents::AppendTaperedNeedle(OutBuffer, Needle);

    // Left Auxiliary Dial: Powertrain Torque, Turbo Boost & Pedals (X = 236, Y = 258)
    constexpr float LeftX = 236.0f;
    PanelBoxParameters LeftPod {};
    LeftPod.CenterX           = LeftX;
    LeftPod.CenterY           = TachY;
    LeftPod.WidthPx           = 312.0f;
    LeftPod.HeightPx          = 312.0f;
    LeftPod.CornerRadiusPx    = 24.0f;
    LeftPod.BorderThicknessPx = 1.2f;
    LeftPod.PrimaryColor      = { 0.072f, 0.084f, 0.106f, 0.95f };
    LeftPod.SecondaryColor    = { 0.18f, 0.22f, 0.28f, 0.85f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, LeftPod);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "TURBO BOOST & OUTPUT", LeftX, TachY - 122.0f, 13.0f,
        { 0.62f, 0.72f, 0.84f, 0.95f }, TextHorizontalAlign::Center, 1.3f);

    RadialArcParameters BoostTrack {};
    BoostTrack.CenterX       = LeftX;
    BoostTrack.CenterY       = TachY - 10.0f;
    BoostTrack.InnerRadiusPx = 86.0f;
    BoostTrack.OuterRadiusPx = 100.0f;
    BoostTrack.StartAngleRad = 2.45f;
    BoostTrack.SweepAngleRad = 4.52f;
    BoostTrack.StartColor    = { 0.14f, 0.17f, 0.22f, 0.9f };
    BoostTrack.EndColor      = { 0.14f, 0.17f, 0.22f, 0.9f };
    ModularGaugeComponents::AppendRadialArc(OutBuffer, BoostTrack);

    const float BoostNorm = std::clamp((SmoothedBoostBar + 0.4f) / 2.0f, 0.0f, 1.0f);
    RadialArcParameters BoostFill = BoostTrack;
    BoostFill.SweepAngleRad = std::max(0.03f, 4.52f * BoostNorm);
    BoostFill.HaloRadiusPx  = 6.0f;
    BoostFill.StartColor    = { 0.22f, 0.76f, 0.98f, 1.0f };
    BoostFill.EndColor      = Accent;
    ModularGaugeComponents::AppendRadialArc(OutBuffer, BoostFill);

    char BoostStr[24] {};
    std::snprintf(BoostStr, sizeof(BoostStr), "%+0.2f", SmoothedBoostBar);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, BoostStr, LeftX, TachY - 18.0f, 30.0f,
        { 0.95f, 0.98f, 1.0f, 1.0f }, TextHorizontalAlign::Center, 0.8f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "BAR", LeftX, TachY + 12.0f, 12.0f, Accent, TextHorizontalAlign::Center, 1.4f);

    char PowerStr[40] {};
    std::snprintf(PowerStr, sizeof(PowerStr), "%3.0f KW   %3.0f NM", Reading.EnginePowerKw, Reading.EngineTorqueNm);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, PowerStr, LeftX, TachY + 66.0f, 14.5f,
        { 0.84f, 0.90f, 0.96f, 0.95f }, TextHorizontalAlign::Center, 1.1f);

    // Throttle & Brake live telemetry bars
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "THR", LeftX - 122.0f, TachY + 104.0f, 11.0f,
        { 0.56f, 0.66f, 0.76f, 0.9f }, TextHorizontalAlign::Left, 1.0f);
    ModularGaugeComponents::AppendSegmentedMeter(
        OutBuffer, LeftX + 18.0f, TachY + 104.0f, 200.0f, 9.0f, 16u, Reading.Throttle01, 2.0f, 2.0f, false,
        { 0.22f, 0.86f, 0.62f, 1.0f }, Accent);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "BRK", LeftX - 122.0f, TachY + 126.0f, 11.0f,
        { 0.56f, 0.66f, 0.76f, 0.9f }, TextHorizontalAlign::Left, 1.0f);
    ModularGaugeComponents::AppendSegmentedMeter(
        OutBuffer, LeftX + 18.0f, TachY + 126.0f, 200.0f, 9.0f, 16u, Reading.Brake01, 2.0f, 2.0f, false,
        { 0.98f, 0.46f, 0.22f, 1.0f }, CrimsonRed);

    // Right Auxiliary Pod: 4-Corner Tyre Thermal & Slip + G-Meter (X = 1044, Y = 258)
    constexpr float RightX = 1044.0f;
    PanelBoxParameters RightPod = LeftPod;
    RightPod.CenterX = RightX;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, RightPod);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "TYRE THERMAL & G-LOAD", RightX, TachY - 122.0f, 13.0f,
        { 0.62f, 0.72f, 0.84f, 0.95f }, TextHorizontalAlign::Center, 1.3f);

    ModularGaugeComponents::AppendChassisThermalZone(
        OutBuffer, RightX - 58.0f, TachY + 8.0f, 84.0f, 168.0f,
        { 0.11f, 0.13f, 0.17f, 0.95f }, { 0.34f, 0.46f, 0.60f, 0.85f });

    static constexpr float WheelDx[4] { -46.0f, 46.0f, -46.0f, 46.0f };
    static constexpr float WheelDy[4] { -48.0f, -48.0f, 52.0f, 52.0f };
    for (std::size_t Idx = 0u; Idx < 4u; ++Idx)
    {
        const auto& Corner = Reading.Corners[Idx];
        PanelBoxParameters TyrePad {};
        TyrePad.CenterX           = (RightX - 58.0f) + WheelDx[Idx];
        TyrePad.CenterY           = (TachY + 8.0f) + WheelDy[Idx];
        TyrePad.WidthPx           = 20.0f;
        TyrePad.HeightPx          = 36.0f;
        TyrePad.CornerRadiusPx    = 5.0f;
        TyrePad.HaloRadiusPx      = (Corner.CombinedSlipRatio > 0.20f) ? 6.0f : 0.0f;
        TyrePad.PrimaryColor      = ModularGaugeComponents::EvaluateThermalGradientColor(Corner.TreadTemperatureCelsius);
        TyrePad.SecondaryColor    = TyrePad.PrimaryColor;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, TyrePad);

        char TempBuf[16] {};
        std::snprintf(TempBuf, sizeof(TempBuf), "%2.0fC", Corner.TreadTemperatureCelsius);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, TempBuf,
            TyrePad.CenterX + ((Idx & 1u) != 0u ? 26.0f : -26.0f), TyrePad.CenterY,
            11.0f, { 0.84f, 0.90f, 0.96f, 0.92f },
            ((Idx & 1u) != 0u) ? TextHorizontalAlign::Left : TextHorizontalAlign::Right, 0.6f);
    }

    ModularGaugeComponents::AppendCollimatedReticle(
        OutBuffer, RightX + 82.0f, TachY - 4.0f, 48.0f, 1.3f,
        std::clamp(Reading.LateralG * 28.0f, -40.0f, 40.0f),
        std::clamp(-Reading.LongitudinalG * 28.0f, -40.0f, 40.0f),
        5.5f, { 0.28f, 0.42f, 0.56f, 0.75f }, Accent);

    char GText[24] {};
    std::snprintf(GText, sizeof(GText), "%0.2f G", std::hypot(Reading.LateralG, Reading.LongitudinalG));
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, GText, RightX + 82.0f, TachY + 68.0f, 15.0f,
        Accent, TextHorizontalAlign::Center, 1.0f);
}

void InstrumentClusterEncoder::EncodeHorizontalRibbonTach(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration,
    float                              SmoothedRpm,
    float                              PeakHeldRpm,
    float                              SmoothedSpeedKph,
    float                              SmoothedBoostBar,
    bool                               RedlineFlashActive)
{
    const float     WidthF     = static_cast<float>(OutBuffer.QueryWidthPx());
    const RgbaColor Accent     = ResolveDriveProfileAccent(Configuration.DriveProfile);
    const RgbaColor CrimsonRed { 1.00f, 0.24f, 0.28f, 1.0f };
    const float     MaxRpm     = std::max(1000.0f, Reading.MaximumRpm);
    const float     RpmFrac    = std::clamp(SmoothedRpm / MaxRpm, 0.0f, 1.0f);
    const float     PeakFrac   = std::clamp(PeakHeldRpm / MaxRpm, 0.0f, 1.0f);

    // Wide GT3 Segmented LED Ribbon across upper binnacle (X = 100..1180, Y = 108)
    PanelBoxParameters RibbonFrame {};
    RibbonFrame.CenterX           = 0.5f * WidthF;
    RibbonFrame.CenterY           = 112.0f;
    RibbonFrame.WidthPx           = 1096.0f;
    RibbonFrame.HeightPx          = 64.0f;
    RibbonFrame.CornerRadiusPx    = 14.0f;
    RibbonFrame.BorderThicknessPx = 1.5f;
    RibbonFrame.HaloRadiusPx      = RedlineFlashActive ? 12.0f : 0.0f;
    RibbonFrame.PrimaryColor      = { 0.072f, 0.082f, 0.105f, 0.96f };
    RibbonFrame.SecondaryColor    = RedlineFlashActive ? CrimsonRed : RgbaColor{ 0.22f, 0.28f, 0.36f, 0.9f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, RibbonFrame);

    ModularGaugeComponents::AppendSegmentedMeter(
        OutBuffer, 0.5f * WidthF, 108.0f, 1052.0f, 34.0f, 44u, RpmFrac, 3.5f, 3.0f, false,
        { 0.18f, 0.84f, 0.98f, 1.0f }, RedlineFlashActive ? CrimsonRed : RgbaColor{ 1.0f, 0.36f, 0.24f, 1.0f });

    // Peak-hold vertical cursor bar on ribbon
    PanelBoxParameters PeakCursor {};
    PeakCursor.CenterX        = (0.5f * WidthF - 526.0f) + 1052.0f * PeakFrac;
    PeakCursor.CenterY        = 108.0f;
    PeakCursor.WidthPx        = 5.0f;
    PeakCursor.HeightPx       = 42.0f;
    PeakCursor.CornerRadiusPx = 2.0f;
    PeakCursor.HaloRadiusPx   = 5.0f;
    PeakCursor.PrimaryColor   = { 1.0f, 0.88f, 0.26f, 1.0f };
    PeakCursor.SecondaryColor = PeakCursor.PrimaryColor;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, PeakCursor);

    // Scale numerals 0..8 beneath ribbon
    for (int RpmK = 0; RpmK <= 8; ++RpmK)
    {
        const float Frac = (static_cast<float>(RpmK) * 1000.0f) / MaxRpm;
        if (Frac > 1.01f)
        {
            break;
        }
        const float TickX = (0.5f * WidthF - 526.0f) + 1052.0f * Frac;
        char Buf[4] {};
        std::snprintf(Buf, sizeof(Buf), "%d", RpmK);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, Buf, TickX, 156.0f, 14.0f,
            (RpmK >= 7) ? CrimsonRed : RgbaColor{ 0.68f, 0.76f, 0.86f, 0.9f },
            TextHorizontalAlign::Center, 0.0f);
    }

    // Giant Center Motorsport Gear Box + Left Speed + Right Telemetry Matrix
    PanelBoxParameters CenterGearTile {};
    CenterGearTile.CenterX           = 0.5f * WidthF;
    CenterGearTile.CenterY           = 296.0f;
    CenterGearTile.WidthPx           = 176.0f;
    CenterGearTile.HeightPx          = 188.0f;
    CenterGearTile.CornerRadiusPx    = 22.0f;
    CenterGearTile.BorderThicknessPx = 2.4f;
    CenterGearTile.HaloRadiusPx      = RedlineFlashActive ? 14.0f : 7.0f;
    CenterGearTile.PrimaryColor      = { 0.08f, 0.095f, 0.12f, 0.96f };
    CenterGearTile.SecondaryColor    = RedlineFlashActive ? CrimsonRed : Accent;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, CenterGearTile);

    char GearStr[8] {};
    FormatGearText(Reading.ActiveGear, GearStr);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, GearStr, 0.5f * WidthF, 286.0f, 96.0f,
        RedlineFlashActive ? CrimsonRed : RgbaColor{ 0.98f, 0.99f, 1.0f, 1.0f },
        TextHorizontalAlign::Center, 0.0f, 0.03f, 0.35f, Accent);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "GEAR", 0.5f * WidthF, 366.0f, 14.0f, Accent, TextHorizontalAlign::Center, 2.2f);

    // Left: Speed & Digital RPM
    ModularGaugeComponents::AppendRollingSpeedReadout(
        OutBuffer, Typeface, SmoothedSpeedKph, 312.0f, 276.0f, 76.0f,
        { 0.96f, 0.99f, 1.0f, 1.0f }, 0.30f, Accent);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "KM/H GROUND SPEED", 312.0f, 336.0f, 13.5f,
        Accent, TextHorizontalAlign::Center, 1.4f);

    char ExactRpmBuf[32] {};
    std::snprintf(ExactRpmBuf, sizeof(ExactRpmBuf), "%4.0f RPM", SmoothedRpm);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, ExactRpmBuf, 312.0f, 374.0f, 22.0f,
        { 0.80f, 0.88f, 0.96f, 0.95f }, TextHorizontalAlign::Center, 1.2f);

    // Right: Boost, Downforce & Pedal Split
    const float RightColX = 968.0f;
    char RightLine1[40] {};
    std::snprintf(RightLine1, sizeof(RightLine1), "BOOST  %+0.2f BAR", SmoothedBoostBar);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, RightLine1, RightColX, 232.0f, 18.0f, Accent, TextHorizontalAlign::Center, 1.1f);

    char RightLine2[40] {};
    std::snprintf(RightLine2, sizeof(RightLine2), "AERO   %4.0f N", Reading.AeroDownforceNewtons);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, RightLine2, RightColX, 268.0f, 16.0f,
        { 0.82f, 0.89f, 0.96f, 0.95f }, TextHorizontalAlign::Center, 1.1f);

    char RightLine3[40] {};
    std::snprintf(RightLine3, sizeof(RightLine3), "LAT G  %+0.2f G", Reading.LateralG);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, RightLine3, RightColX, 304.0f, 16.0f,
        { 0.82f, 0.89f, 0.96f, 0.95f }, TextHorizontalAlign::Center, 1.1f);

    ModularGaugeComponents::AppendSegmentedMeter(
        OutBuffer, RightColX, 352.0f, 310.0f, 14.0f, 20u, Reading.Throttle01, 2.5f, 3.0f, false,
        { 0.20f, 0.88f, 0.62f, 1.0f }, Accent);
    ModularGaugeComponents::AppendSegmentedMeter(
        OutBuffer, RightColX, 378.0f, 310.0f, 14.0f, 20u, Reading.Brake01, 2.5f, 3.0f, false,
        { 0.98f, 0.42f, 0.22f, 1.0f }, CrimsonRed);
}

void InstrumentClusterEncoder::EncodeMinimalistPerformanceHalo(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration,
    float                              SmoothedRpm,
    float                              SmoothedSpeedKph,
    float                              SmoothedBoostBar,
    bool                               RedlineFlashActive)
{
    const RgbaColor Accent     = ResolveDriveProfileAccent(Configuration.DriveProfile);
    const RgbaColor CyanGlow   { 0.22f, 0.88f, 1.00f, 1.0f };
    const RgbaColor CrimsonRed { 1.00f, 0.26f, 0.30f, 1.0f };
    const float     RpmFrac    = std::clamp(SmoothedRpm / std::max(1000.0f, Reading.MaximumRpm), 0.0f, 1.0f);
    const float     SpeedFrac  = std::clamp(SmoothedSpeedKph / 320.0f, 0.0f, 1.0f);

    // Twin Symmetric Luminous Performance Halos (Left = Speed Halo at X=390, Right = RPM Halo at X=890)
    auto EncodeHaloRing = [&](float Cx, float Cy, float Frac, const RgbaColor& StartC, const RgbaColor& EndC)
    {
        RadialArcParameters Base {};
        Base.CenterX       = Cx;
        Base.CenterY       = Cy;
        Base.InnerRadiusPx = 148.0f;
        Base.OuterRadiusPx = 160.0f;
        Base.StartAngleRad = 2.18f;
        Base.SweepAngleRad = 5.06f;
        Base.StartColor    = { 0.12f, 0.15f, 0.20f, 0.85f };
        Base.EndColor      = { 0.12f, 0.15f, 0.20f, 0.85f };
        ModularGaugeComponents::AppendRadialArc(OutBuffer, Base);

        RadialArcParameters Glow = Base;
        Glow.InnerRadiusPx = 146.0f;
        Glow.OuterRadiusPx = 162.0f;
        Glow.SweepAngleRad = std::max(0.03f, 5.06f * Frac);
        Glow.HaloRadiusPx  = 11.0f;
        Glow.StartColor    = StartC;
        Glow.EndColor      = EndC;
        ModularGaugeComponents::AppendRadialArc(OutBuffer, Glow);
    };

    EncodeHaloRing(380.0f, 256.0f, SpeedFrac, CyanGlow, Accent);
    EncodeHaloRing(900.0f, 256.0f, RpmFrac, Accent, RedlineFlashActive ? CrimsonRed : RgbaColor{ 1.0f, 0.62f, 0.20f, 1.0f });

    ModularGaugeComponents::AppendRollingSpeedReadout(
        OutBuffer, Typeface, SmoothedSpeedKph, 380.0f, 244.0f, 62.0f,
        { 0.96f, 0.99f, 1.0f, 1.0f }, 0.32f, CyanGlow);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "KM/H", 380.0f, 298.0f, 14.0f, CyanGlow, TextHorizontalAlign::Center, 1.8f);

    char RpmDigits[24] {};
    std::snprintf(RpmDigits, sizeof(RpmDigits), "%4.0f", SmoothedRpm);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, RpmDigits, 900.0f, 244.0f, 54.0f,
        RedlineFlashActive ? CrimsonRed : RgbaColor{ 0.96f, 0.99f, 1.0f, 1.0f },
        TextHorizontalAlign::Center, 1.0f, 0.02f, 0.30f, Accent);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "RPM", 900.0f, 298.0f, 14.0f, Accent, TextHorizontalAlign::Center, 1.8f);

    // Center Floating Bridge: Active Gear + Boost + Power Output
    char GearStr[8] {};
    FormatGearText(Reading.ActiveGear, GearStr);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, GearStr, 640.0f, 224.0f, 68.0f,
        Accent, TextHorizontalAlign::Center, 0.0f, 0.03f, 0.35f, Accent);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "ACTIVE GEAR", 640.0f, 276.0f, 12.0f,
        { 0.58f, 0.68f, 0.78f, 0.9f }, TextHorizontalAlign::Center, 1.4f);

    char BoostPwr[32] {};
    std::snprintf(BoostPwr, sizeof(BoostPwr), "%+0.2f BAR  |  %3.0f KW", SmoothedBoostBar, Reading.EnginePowerKw);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, BoostPwr, 640.0f, 326.0f, 14.5f,
        { 0.84f, 0.92f, 0.98f, 0.95f }, TextHorizontalAlign::Center, 1.0f);
}

//------------------------------------------------------------------------------------------------------------------------
//                      THEME 3: SPORT CHRONO & G-METER CLUSTER (SINGLE SPORT DIAL + DEDICATED G-METER)
//------------------------------------------------------------------------------------------------------------------------

void InstrumentClusterEncoder::EncodeSportChronoGForce(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration,
    float                              SmoothedRpm,
    float                              SmoothedSpeedKph,
    float                              SmoothedLateralG,
    float                              SmoothedLongitudinalG,
    float                              PeakCombinedG)
{
    const float WidthF  = static_cast<float>(OutBuffer.QueryWidthPx());
    const float HeightF = static_cast<float>(OutBuffer.QueryHeightPx());
    constexpr float DegToRad = PiConst / 180.0f;

    // 1. Matte Charcoal-Obsidian Full-Bleed Canvas + Soft Left Dial Vignette
    PanelBoxParameters Backdrop {};
    Backdrop.CenterX        = 0.5f * WidthF;
    Backdrop.CenterY        = 0.5f * HeightF;
    Backdrop.WidthPx        = WidthF;
    Backdrop.HeightPx       = HeightF;
    Backdrop.CornerRadiusPx = 18.0f;
    Backdrop.Gradient       = BoxGradientDirection::VerticalLinear;
    Backdrop.PrimaryColor   = { 0.068f, 0.078f, 0.096f, 1.0f };
    Backdrop.SecondaryColor = { 0.044f, 0.050f, 0.064f, 1.0f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Backdrop);

    const float DialCx = 294.0f;
    const float DialCy = 248.0f;

    PanelBoxParameters DialGlow {};
    DialGlow.CenterX        = DialCx;
    DialGlow.CenterY        = DialCy;
    DialGlow.WidthPx        = 464.0f;
    DialGlow.HeightPx       = 464.0f;
    DialGlow.CornerRadiusPx = 232.0f;
    DialGlow.Gradient       = BoxGradientDirection::RadialCenter;
    DialGlow.PrimaryColor   = { 0.125f, 0.155f, 0.192f, 0.65f };
    DialGlow.SecondaryColor = { 0.050f, 0.058f, 0.072f, 0.0f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, DialGlow);

    // 2. Left Concentric Sport Dial: Outer Hairline Halo Ring + Recessed Inner Face + Ice-Slate Gauge Ring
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
    ModularGaugeComponents::AppendRadialArc(OutBuffer, OuterHairline);

    // Subtle terminal ticks on outer hairline ring
    for (float EndDeg : { 142.0f, 398.0f })
    {
        const float Rad = EndDeg * DegToRad;
        AppendStraightBar(
            OutBuffer,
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
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, InnerDisc);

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
    ModularGaugeComponents::AppendRadialArc(OutBuffer, MainTrack);

    // Inward hook end-caps on main ice-slate ring
    for (float EndDeg : { 136.0f, 404.0f })
    {
        const float Rad = EndDeg * DegToRad;
        AppendStraightBar(
            OutBuffer,
            DialCx + std::cos(Rad) * 158.0f, DialCy + std::sin(Rad) * 158.0f,
            DialCx + std::cos(Rad) * 172.5f, DialCy + std::sin(Rad) * 172.5f,
            2.4f, SlateRingColor, 0.8f);
    }

    // Thick slate-blue idle rim sector pad at bottom-left (114 deg .. 135 deg)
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
    ModularGaugeComponents::AppendRadialArc(OutBuffer, IdleSectorPad);

    // Active RPM sweep + Floating Coral-Red Sport Needle
    const float MaxRpm       = std::max(1000.0f, Reading.MaximumRpm);
    const float RpmEffective = std::clamp((SmoothedRpm - 750.0f) / std::max(MaxRpm - 750.0f, 1000.0f), 0.0f, 1.0f);
    const float StartNeedleRad = 135.5f * DegToRad;
    const float SweepSpanRad   = 268.5f * DegToRad;
    const float NeedleRad      = StartNeedleRad + SweepSpanRad * RpmEffective;
    const RgbaColor SportCoral { 0.95f, 0.31f, 0.21f, 1.0f };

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
        ModularGaugeComponents::AppendRadialArc(OutBuffer, ActiveArc);
    }

    // 12 o'clock tiny red reference pip + condensed SPORT mode badge
    PanelBoxParameters TopPip {};
    TopPip.CenterX        = DialCx;
    TopPip.CenterY        = DialCy - 157.0f;
    TopPip.WidthPx        = 4.2f;
    TopPip.HeightPx       = 4.2f;
    TopPip.CornerRadiusPx = 2.1f;
    TopPip.PrimaryColor   = SportCoral;
    TopPip.SecondaryColor = SportCoral;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, TopPip);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, ResolveDriveProfileTitle(Configuration.DriveProfile),
        DialCx, DialCy - 134.0f, 21.0f, SportCoral,
        TextHorizontalAlign::Center, 1.0f, 0.03f, 0.28f, SportCoral, 0.72f);

    // Subtle interior framing brackets & horizontal hairlines flanking digital speed
    const RgbaColor BracketTint { 0.22f, 0.27f, 0.33f, 0.88f };
    AppendStraightBar(OutBuffer, DialCx - 58.0f, DialCy - 86.0f, DialCx + 58.0f, DialCy - 86.0f, 1.5f, BracketTint, 0.5f);
    AppendStraightBar(OutBuffer, DialCx - 58.0f, DialCy - 86.0f, DialCx - 58.0f, DialCy - 79.0f, 1.5f, BracketTint, 0.5f);
    AppendStraightBar(OutBuffer, DialCx + 58.0f, DialCy - 86.0f, DialCx + 58.0f, DialCy - 79.0f, 1.5f, BracketTint, 0.5f);

    AppendStraightBar(OutBuffer, DialCx - 58.0f, DialCy + 70.0f, DialCx + 58.0f, DialCy + 70.0f, 1.5f, BracketTint, 0.5f);
    AppendStraightBar(OutBuffer, DialCx - 58.0f, DialCy + 63.0f, DialCx - 58.0f, DialCy + 70.0f, 1.5f, BracketTint, 0.5f);
    AppendStraightBar(OutBuffer, DialCx + 58.0f, DialCy + 63.0f, DialCx + 58.0f, DialCy + 70.0f, 1.5f, BracketTint, 0.5f);

    AppendStraightBar(OutBuffer, DialCx - 142.0f, DialCy - 2.0f, DialCx - 86.0f, DialCy - 2.0f, 1.5f, BracketTint, 0.5f);
    AppendStraightBar(OutBuffer, DialCx + 86.0f, DialCy - 2.0f, DialCx + 142.0f, DialCy - 2.0f, 1.5f, BracketTint, 0.5f);

    // Giant condensed center digital speed + km/h
    char SpeedText[16] {};
    std::snprintf(SpeedText, sizeof(SpeedText), "%d", std::max(0, static_cast<int>(std::lround(SmoothedSpeedKph))));
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, SpeedText,
        DialCx, DialCy - 16.0f, 96.0f, { 0.98f, 0.99f, 1.0f, 1.0f },
        TextHorizontalAlign::Center, 1.5f, 0.038f, 0.16f, { 0.75f, 0.86f, 0.98f, 0.5f }, 0.66f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "km/h",
        DialCx, DialCy + 46.0f, 17.5f, { 0.84f, 0.88f, 0.93f, 0.94f },
        TextHorizontalAlign::Center, 1.8f, 0.0f, 0.0f, {}, 0.82f);

    // Bottom Gear Carousel (PrevGear  ActiveGear  NextGear, e.g. R  N  1)
    char PrevGearStr[8] = "";
    char CurGearStr[8]  = "";
    char NextGearStr[8] = "";
    FormatGearText(Reading.ActiveGear, CurGearStr);
    if (Reading.ActiveGear == 0)
    {
        std::snprintf(PrevGearStr, sizeof(PrevGearStr), "R");
        std::snprintf(NextGearStr, sizeof(NextGearStr), "1");
    }
    else if (Reading.ActiveGear < 0)
    {
        std::snprintf(NextGearStr, sizeof(NextGearStr), "N");
    }
    else
    {
        FormatGearText(Reading.ActiveGear - 1, PrevGearStr);
        if (Reading.ActiveGear < 8)
        {
            FormatGearText(Reading.ActiveGear + 1, NextGearStr);
        }
    }

    const RgbaColor AdjGearColor { 0.34f, 0.40f, 0.47f, 0.88f };
    if (PrevGearStr[0] != '\0')
    {
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, PrevGearStr, DialCx - 38.0f, DialCy + 145.0f, 18.0f,
            AdjGearColor, TextHorizontalAlign::Center, 0.0f, 0.0f, 0.0f, {}, 0.72f);
    }
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, CurGearStr, DialCx, DialCy + 143.0f, 34.0f,
        { 0.98f, 0.99f, 1.0f, 1.0f }, TextHorizontalAlign::Center, 0.0f, 0.04f, 0.0f, {}, 0.72f);
    if (NextGearStr[0] != '\0')
    {
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, NextGearStr, DialCx + 38.0f, DialCy + 145.0f, 18.0f,
            AdjGearColor, TextHorizontalAlign::Center, 0.0f, 0.0f, 0.0f, {}, 0.72f);
    }

    // Floating Perimeter Coral-Red Sport Needle (R = 130 .. 205 px so center speedo stays unobstructed)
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
    Needle.TrailColor       = { 0.95f, 0.31f, 0.21f, 0.28f };
    ModularGaugeComponents::AppendTaperedNeedle(OutBuffer, Needle);

    // 3. Flanking Concentric Curved Gauges (Left = Coolant Bar, Right = Fuel Bar + F/E + Pump Icon)
    const RgbaColor FlankTrackColor { 0.35f, 0.41f, 0.48f, 0.88f };
    const RgbaColor FlankFillColor  { 0.97f, 0.98f, 1.00f, 0.98f };

    // Left curved bar (bowing rightward ')' near far-left edge, matching reference photo curvature)
    const float LeftArcCx    = -258.0f;
    const float LeftArcR     =  292.0f;
    const float LeftTopRad   = -19.5f * DegToRad;
    const float LeftBotRad   =  19.5f * DegToRad;
    const float LeftSpanRad  =  39.0f * DegToRad;
    RadialArcParameters LeftTrack {};
    LeftTrack.CenterX          = LeftArcCx;
    LeftTrack.CenterY          = DialCy;
    LeftTrack.InnerRadiusPx    = LeftArcR - 1.5f;
    LeftTrack.OuterRadiusPx    = LeftArcR + 1.5f;
    LeftTrack.StartAngleRad    = LeftTopRad;
    LeftTrack.SweepAngleRad    = LeftSpanRad;
    LeftTrack.RoundCapsEnabled = false;
    LeftTrack.StartColor       = FlankTrackColor;
    LeftTrack.EndColor         = FlankTrackColor;
    ModularGaugeComponents::AppendRadialArc(OutBuffer, LeftTrack);

    for (float EndRad : { LeftTopRad, LeftBotRad })
    {
        const float Ex = LeftArcCx + std::cos(EndRad) * LeftArcR;
        const float Ey = DialCy + std::sin(EndRad) * LeftArcR;
        AppendStraightBar(OutBuffer, Ex - 6.0f, Ey, Ex + 2.0f, Ey, 2.0f, FlankTrackColor, 0.6f);
    }

    const float CoolantFrac = std::clamp((Reading.CoolantTempCelsius - 40.0f) / 80.0f, 0.06f, 1.0f);
    RadialArcParameters LeftFill = LeftTrack;
    LeftFill.InnerRadiusPx = LeftArcR - 2.6f;
    LeftFill.OuterRadiusPx = LeftArcR + 2.6f;
    LeftFill.StartAngleRad = LeftBotRad;
    LeftFill.SweepAngleRad = -LeftSpanRad * CoolantFrac;
    LeftFill.HaloRadiusPx  = 3.0f;
    LeftFill.StartColor    = FlankFillColor;
    LeftFill.EndColor      = FlankFillColor;
    ModularGaugeComponents::AppendRadialArc(OutBuffer, LeftFill);

    // Right curved Fuel gauge (-21.5 deg top 'F' .. +21.5 deg bottom 'E')
    const float RightArcR  = 292.0f;
    const float FuelTopRad = -21.5f * DegToRad;
    const float FuelBotRad =  21.5f * DegToRad;
    const float FuelSpanRad=  43.0f * DegToRad;

    RadialArcParameters RightTrack {};
    RightTrack.CenterX          = DialCx;
    RightTrack.CenterY          = DialCy;
    RightTrack.InnerRadiusPx    = RightArcR - 1.5f;
    RightTrack.OuterRadiusPx    = RightArcR + 1.5f;
    RightTrack.StartAngleRad    = FuelTopRad;
    RightTrack.SweepAngleRad    = FuelSpanRad;
    RightTrack.RoundCapsEnabled = false;
    RightTrack.StartColor       = FlankTrackColor;
    RightTrack.EndColor         = FlankTrackColor;
    ModularGaugeComponents::AppendRadialArc(OutBuffer, RightTrack);

    for (float EndRad : { FuelTopRad, FuelBotRad })
    {
        const float Ex = DialCx + std::cos(EndRad) * RightArcR;
        const float Ey = DialCy + std::sin(EndRad) * RightArcR;
        AppendStraightBar(OutBuffer, Ex - 2.0f, Ey, Ex + 8.0f, Ey, 2.0f, FlankTrackColor, 0.6f);
    }

    const float ClampedFuel = std::clamp(Reading.FuelFraction01, 0.0f, 1.0f);
    if (ClampedFuel > 0.01f)
    {
        RadialArcParameters RightFill {};
        RightFill.CenterX          = DialCx;
        RightFill.CenterY          = DialCy;
        RightFill.InnerRadiusPx    = RightArcR - 2.8f;
        RightFill.OuterRadiusPx    = RightArcR + 2.8f;
        RightFill.StartAngleRad    = FuelBotRad;
        RightFill.SweepAngleRad    = -FuelSpanRad * ClampedFuel;
        RightFill.HaloRadiusPx     = 3.5f;
        RightFill.RoundCapsEnabled = false;
        RightFill.StartColor       = (ClampedFuel <= 0.15f) ? SportCoral : FlankFillColor;
        RightFill.EndColor         = RightFill.StartColor;
        ModularGaugeComponents::AppendRadialArc(OutBuffer, RightFill);
    }

    const RgbaColor FuelLabelTint { 0.42f, 0.49f, 0.56f, 0.92f };
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "F",
        DialCx + std::cos(FuelTopRad) * RightArcR + 18.0f, DialCy + std::sin(FuelTopRad) * RightArcR + 2.0f,
        16.5f, FuelLabelTint, TextHorizontalAlign::Left, 0.0f, 0.0f, 0.0f, {}, 0.76f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "E",
        DialCx + std::cos(FuelBotRad) * RightArcR + 18.0f, DialCy + std::sin(FuelBotRad) * RightArcR - 2.0f,
        16.5f, FuelLabelTint, TextHorizontalAlign::Left, 0.0f, 0.0f, 0.0f, {}, 0.76f);

    AppendFuelDispenserIcon(
        OutBuffer, DialCx + RightArcR + 46.0f, DialCy - 14.0f, 1.32f,
        { 0.44f, 0.52f, 0.60f, 0.95f }, { 0.06f, 0.07f, 0.09f, 1.0f }, false);

    // 4. Right Module: Dedicated G METER
    const float GCenterX = 992.0f;
    const float GCenterY = 248.0f;
    const float OuterGR  = 104.0f;

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "G METER",
        790.0f, 114.0f, 27.0f, { 0.96f, 0.98f, 1.0f, 1.0f },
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
        ModularGaugeComponents::AppendRadialArc(OutBuffer, WebRing);
    }

    const RgbaColor AxisColor { 0.32f, 0.38f, 0.45f, 0.88f };
    AppendStraightBar(OutBuffer, GCenterX - OuterGR - 12.0f, GCenterY, GCenterX + OuterGR + 12.0f, GCenterY, 1.3f, AxisColor, 0.5f);
    AppendStraightBar(OutBuffer, GCenterX, GCenterY - OuterGR - 12.0f, GCenterX, GCenterY + OuterGR + 12.0f, 1.3f, AxisColor, 0.5f);

    auto FormatCommaOneDecimal = [](float Value, char Out[16]) noexcept
    {
        const int Tenths = std::clamp(static_cast<int>(std::lround(std::fabs(Value) * 10.0f)), 0, 99);
        std::snprintf(Out, 16u, "%d,%d", Tenths / 10, Tenths % 10);
    };

    char TopGBuf[16] {}, BotGBuf[16] {}, LeftGBuf[16] {}, RightGBuf[16] {};
    FormatCommaOneDecimal(std::max(0.0f, -SmoothedLongitudinalG), TopGBuf);
    FormatCommaOneDecimal(std::max(0.0f,  SmoothedLongitudinalG), BotGBuf);
    FormatCommaOneDecimal(std::max(0.0f, -SmoothedLateralG),      LeftGBuf);
    FormatCommaOneDecimal(std::max(0.0f,  SmoothedLateralG),      RightGBuf);

    const RgbaColor DimGText { 0.43f, 0.49f, 0.56f, 0.92f };
    ModularGaugeComponents::AppendCharacterRun(OutBuffer, Typeface, TopGBuf,   GCenterX, GCenterY - OuterGR - 28.0f, 17.5f, DimGText, TextHorizontalAlign::Center, 0.6f, 0.0f, 0.0f, {}, 0.76f);
    ModularGaugeComponents::AppendCharacterRun(OutBuffer, Typeface, BotGBuf,   GCenterX, GCenterY + OuterGR + 28.0f, 17.5f, DimGText, TextHorizontalAlign::Center, 0.6f, 0.0f, 0.0f, {}, 0.76f);
    ModularGaugeComponents::AppendCharacterRun(OutBuffer, Typeface, LeftGBuf,  GCenterX - OuterGR - 20.0f, GCenterY, 17.5f, DimGText, TextHorizontalAlign::Right,  0.6f, 0.0f, 0.0f, {}, 0.76f);
    ModularGaugeComponents::AppendCharacterRun(OutBuffer, Typeface, RightGBuf, GCenterX + OuterGR + 20.0f, GCenterY, 17.5f, DimGText, TextHorizontalAlign::Left,   0.6f, 0.0f, 0.0f, {}, 0.76f);

    // Live Coral-Red G-Vector Puck (Outer Ring + Glowing Solid Core)
    const float PuckX = GCenterX + std::clamp(SmoothedLateralG, -1.5f, 1.5f) * (OuterGR / 1.5f);
    const float PuckY = GCenterY - std::clamp(SmoothedLongitudinalG, -1.5f, 1.5f) * (OuterGR / 1.5f);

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
    ModularGaugeComponents::AppendRadialArc(OutBuffer, PuckRing);

    PanelBoxParameters PuckCore {};
    PuckCore.CenterX        = PuckX;
    PuckCore.CenterY        = PuckY;
    PuckCore.WidthPx        = 23.0f;
    PuckCore.HeightPx       = 23.0f;
    PuckCore.CornerRadiusPx = 11.5f;
    PuckCore.HaloRadiusPx   = 9.0f;
    PuckCore.PrimaryColor   = SportCoral;
    PuckCore.SecondaryColor = SportCoral;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, PuckCore);

    // Bottom MAX 0,00 G Readout
    const int PeakHundredths = std::clamp(static_cast<int>(std::lround(PeakCombinedG * 100.0f)), 0, 999);
    char MaxGBuf[24] {};
    std::snprintf(MaxGBuf, sizeof(MaxGBuf), "%d,%02d G", PeakHundredths / 100, PeakHundredths % 100);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "MAX",
        GCenterX - 38.0f, 434.0f, 18.0f, SportCoral,
        TextHorizontalAlign::Right, 1.4f, 0.025f, 0.0f, {}, 0.76f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, MaxGBuf,
        GCenterX - 22.0f, 431.0f, 27.5f, { 0.97f, 0.98f, 1.0f, 1.0f },
        TextHorizontalAlign::Left, 1.6f, 0.035f, 0.0f, {}, 0.74f);

    // Far-right 3-dot vertical page carousel indicator
    for (int DotIdx = 0; DotIdx < 3; ++DotIdx)
    {
        const bool ActiveDot = (DotIdx == 1);
        PanelBoxParameters Dot {};
        Dot.CenterX        = WidthF - 46.0f;
        Dot.CenterY        = GCenterY + static_cast<float>(DotIdx - 1) * 26.0f;
        Dot.WidthPx        = ActiveDot ? 8.5f : 7.0f;
        Dot.HeightPx       = ActiveDot ? 8.5f : 7.0f;
        Dot.CornerRadiusPx = 4.5f;
        Dot.HaloRadiusPx   = ActiveDot ? 4.0f : 0.0f;
        Dot.PrimaryColor   = ActiveDot
            ? RgbaColor{ 0.98f, 0.99f, 1.0f, 1.0f }
            : RgbaColor{ 0.36f, 0.42f, 0.48f, 0.85f };
        Dot.SecondaryColor = Dot.PrimaryColor;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Dot);
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                 THEME 4: APEX HOCKEY-STICK RIBBON CLUSTER (CURVED DOT-MATRIX TACH + OCTAGONAL GEAR)
//------------------------------------------------------------------------------------------------------------------------

void InstrumentClusterEncoder::EncodeApexHockeyRibbon(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration,
    float                              SmoothedRpm,
    float                              SmoothedSpeedKph,
    bool                               RedlineFlashActive)
{
    const float WidthF  = static_cast<float>(OutBuffer.QueryWidthPx());
    const float HeightF = static_cast<float>(OutBuffer.QueryHeightPx());

    // 1. Pure Pitch-Black OLED Backdrop + Subtle Warm Amber Dot-Matrix Floor Glow
    PanelBoxParameters BlackOled {};
    BlackOled.CenterX        = 0.5f * WidthF;
    BlackOled.CenterY        = 0.5f * HeightF;
    BlackOled.WidthPx        = WidthF;
    BlackOled.HeightPx       = HeightF;
    BlackOled.CornerRadiusPx = 14.0f;
    BlackOled.PrimaryColor   = { 0.014f, 0.014f, 0.018f, 1.0f };
    BlackOled.SecondaryColor = BlackOled.PrimaryColor;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, BlackOled);

    PanelBoxParameters FloorGlow {};
    FloorGlow.CenterX          = 638.0f;
    FloorGlow.CenterY          = 456.0f;
    FloorGlow.WidthPx          = 680.0f;
    FloorGlow.HeightPx         = 112.0f;
    FloorGlow.CornerRadiusPx   = 56.0f;
    FloorGlow.DotMatrixPitchPx = 4.8f;
    FloorGlow.Gradient         = BoxGradientDirection::RadialCenter;
    FloorGlow.PrimaryColor     = { 0.26f, 0.11f, 0.03f, 0.42f };
    FloorGlow.SecondaryColor   = { 0.02f, 0.01f, 0.01f, 0.0f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, FloorGlow);

    // 2. Top-Left Dual Telemetry Stack: Fuel Range (mi) & Coolant Temperature (deg F)
    const RgbaColor IconSilver  { 0.72f, 0.76f, 0.81f, 0.96f };
    const RgbaColor ValueWhite  { 0.95f, 0.97f, 0.99f, 1.00f };
    const RgbaColor BarLitWhite { 0.84f, 0.87f, 0.91f, 0.98f };
    const RgbaColor BarDimGrey  { 0.24f, 0.26f, 0.30f, 0.90f };

    AppendFuelDispenserIcon(OutBuffer, 80.0f, 68.0f, 1.04f, IconSilver, { 0.02f, 0.02f, 0.03f, 1.0f }, true);
    const int RangeMiles = std::max(0, static_cast<int>(std::lround(Reading.EstimatedRangeKm * 0.621371f)));
    char RangeNumBuf[16] {};
    std::snprintf(RangeNumBuf, sizeof(RangeNumBuf), "%d", RangeMiles);
    const std::string ChiseledRange = ConvertToChiseledText(RangeNumBuf);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, ChiseledRange, 222.0f, 68.0f, 29.0f,
        ValueWhite, TextHorizontalAlign::Right, 2.6f, -0.010f, 0.0f, {}, 1.04f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "mi", 226.0f, 72.0f, 20.0f,
        IconSilver, TextHorizontalAlign::Left, 0.8f, -0.010f, 0.0f, {}, 0.96f);

    // 4-segment Fuel Progress Bar + Red Reserve Underline
    const float FuelClamped = std::clamp(Reading.FuelFraction01, 0.0f, 1.0f);
    for (int SegIdx = 0; SegIdx < 4; ++SegIdx)
    {
        const float SegCx = 82.0f + static_cast<float>(SegIdx) * 48.0f;
        const bool  Lit   = (FuelClamped * 4.0f > static_cast<float>(SegIdx) + 0.15f);
        PanelBoxParameters Seg {};
        Seg.CenterX        = SegCx;
        Seg.CenterY        = 95.0f;
        Seg.WidthPx        = 43.0f;
        Seg.HeightPx       = 5.5f;
        Seg.CornerRadiusPx = 1.0f;
        Seg.PrimaryColor   = Lit ? BarLitWhite : BarDimGrey;
        Seg.SecondaryColor = Seg.PrimaryColor;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Seg);
    }
    AppendStraightBar(OutBuffer, 60.5f, 103.0f, 82.5f, 103.0f, 3.2f, { 0.80f, 0.16f, 0.16f, 0.96f }, 0.8f);

    // Coolant Row: Thermometer Icon + 200 deg F + 4-Segment Bar + Blue/Red End Markers
    AppendCoolantThermometerIcon(OutBuffer, 78.0f, 128.0f, 1.04f, IconSilver);
    const int CoolantFahrenheit = static_cast<int>(std::lround(Reading.CoolantTempCelsius * 1.8f + 32.0f));
    char TempNumBuf[16] {};
    std::snprintf(TempNumBuf, sizeof(TempNumBuf), "%d^", CoolantFahrenheit);
    const std::string ChiseledTemp = ConvertToChiseledText(TempNumBuf);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, ChiseledTemp, 248.0f, 128.0f, 29.0f,
        ValueWhite, TextHorizontalAlign::Right, 2.6f, -0.010f, 0.0f, {}, 1.04f);

    const float CoolantNorm = std::clamp((Reading.CoolantTempCelsius - 40.0f) / 80.0f, 0.0f, 1.0f);
    for (int SegIdx = 0; SegIdx < 4; ++SegIdx)
    {
        const float SegCx = 82.0f + static_cast<float>(SegIdx) * 48.0f;
        const bool  Lit   = (CoolantNorm * 4.0f > static_cast<float>(SegIdx) + 0.15f);
        PanelBoxParameters Seg {};
        Seg.CenterX        = SegCx;
        Seg.CenterY        = 155.0f;
        Seg.WidthPx        = 43.0f;
        Seg.HeightPx       = 5.5f;
        Seg.CornerRadiusPx = 1.0f;
        Seg.PrimaryColor   = Lit ? BarLitWhite : BarDimGrey;
        Seg.SecondaryColor = Seg.PrimaryColor;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Seg);
    }
    AppendStraightBar(OutBuffer, 60.5f, 163.0f, 82.5f, 163.0f, 3.2f, { 0.12f, 0.56f, 0.96f, 0.96f }, 0.8f);
    AppendStraightBar(OutBuffer, 226.5f, 163.0f, 248.5f, 163.0f, 3.2f, { 0.82f, 0.16f, 0.16f, 0.96f }, 0.8f);

    // 3. Signature Hockey-Stick Curved-to-Horizontal RPM Ribbon (0 .. 7.0k + Digital RPM Redline Box)
    const float RpmUnits      = std::clamp(SmoothedRpm / 1000.0f, 0.0f, 7.0f);
    const RgbaColor OrangeRail { 0.90f, 0.45f, 0.17f, 0.98f };
    const RgbaColor DimRampRail{ 0.36f, 0.20f, 0.10f, 0.72f };
    const RgbaColor GreyCell   { 0.45f, 0.47f, 0.51f, 0.90f };

    // 3a. Inactive Horizontal Cell Outlines (4..5, 5..6, 6..7) with crisp corner breaks
    for (int Cell = 4; Cell < 7; ++Cell)
    {
        const float XLeft  = 434.0f + static_cast<float>(Cell - 4) * 204.0f + 4.0f;
        const float XRight = 434.0f + static_cast<float>(Cell - 3) * 204.0f - 4.0f;
        AppendStraightBar(OutBuffer, XLeft, 48.0f,  XRight, 48.0f,  1.6f, GreyCell, 0.5f);
        AppendStraightBar(OutBuffer, XLeft, 156.0f, XRight, 156.0f, 1.6f, GreyCell, 0.5f);
        AppendStraightBar(OutBuffer, XLeft, 48.0f,  XLeft,  156.0f, 1.5f, GreyCell, 0.5f);
        AppendStraightBar(OutBuffer, XRight,48.0f,  XRight, 156.0f, 1.5f, GreyCell, 0.5f);
    }

    // 3b. Active Dot-Matrix Interior Fill along Ramp, Knee & Horizontal Bar up to RpmUnits
    if (RpmUnits > 0.04f)
    {
        const float CurvedEnd = std::min(RpmUnits, 4.0f);
        constexpr int CurvedSlices = 24;
        for (int SliceIdx = 0; SliceIdx < CurvedSlices; ++SliceIdx)
        {
            const float U0 = CurvedEnd * (static_cast<float>(SliceIdx) / static_cast<float>(CurvedSlices));
            const float U1 = CurvedEnd * (static_cast<float>(SliceIdx + 1) / static_cast<float>(CurvedSlices));
            if (U1 - U0 < 0.01f) continue;

            float Tx0 = 0.0f, Ty0 = 0.0f, Bx0 = 0.0f, By0 = 0.0f;
            float Tx1 = 0.0f, Ty1 = 0.0f, Bx1 = 0.0f, By1 = 0.0f;
            EvaluateHockeyRibbonRails(U0, Tx0, Ty0, Bx0, By0);
            EvaluateHockeyRibbonRails(U1, Tx1, Ty1, Bx1, By1);

            const float Mx0 = 0.5f * (Tx0 + Bx0), My0 = 0.5f * (Ty0 + By0);
            const float Mx1 = 0.5f * (Tx1 + Bx1), My1 = 0.5f * (Ty1 + By1);
            const float SegDx = Mx1 - Mx0;
            const float SegDy = My1 - My0;
            const float SpanLen = std::hypot(SegDx, SegDy) + 1.5f;
            const float RotAng  = std::atan2(SegDy, SegDx);
            const float Nx      = -std::sin(RotAng);
            const float Ny      =  std::cos(RotAng);
            const float Perp0   = std::fabs((Bx0 - Tx0) * Nx + (By0 - Ty0) * Ny);
            const float Perp1   = std::fabs((Bx1 - Tx1) * Nx + (By1 - Ty1) * Ny);
            const float BandH   = std::min(Perp0, Perp1) - 8.0f;
            const float RampFade= std::clamp((U1 - 0.8f) / 2.8f, 0.08f, 1.0f);

            PanelBoxParameters DotSlice {};
            DotSlice.CenterX          = 0.5f * (Mx0 + Mx1);
            DotSlice.CenterY          = 0.5f * (My0 + My1);
            DotSlice.WidthPx          = SpanLen;
            DotSlice.HeightPx         = std::max(6.0f, BandH);
            DotSlice.CornerRadiusPx   = 2.0f;
            DotSlice.RotationRadians  = RotAng;
            DotSlice.DotMatrixPitchPx = 4.5f;
            DotSlice.PrimaryColor     = {
                0.42f * RampFade,
                0.28f * RampFade,
                0.16f * RampFade,
                0.90f * RampFade
            };
            DotSlice.SecondaryColor   = DotSlice.PrimaryColor;
            ModularGaugeComponents::AppendRoundedPanel(OutBuffer, DotSlice);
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
            ModularGaugeComponents::AppendRoundedPanel(OutBuffer, HorizDots);
        }
    }

    // 3c. Segmented Upper & Lower Rails (Progressive ramp fade into bright orange, with breaks at integer thousands)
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
            EvaluateHockeyRibbonRails(U0, Tx0, Ty0, Bx0, By0);
            EvaluateHockeyRibbonRails(U1, Tx1, Ty1, Bx1, By1);

            const float MidU = 0.5f * (U0 + U1);
            const bool SegActive = (MidU <= RpmUnits);
            if (SegActive)
            {
                const float RailWarmth = std::clamp((MidU - 0.2f) / 2.8f, 0.26f, 1.0f);
                const RgbaColor ProgOrange {
                    OrangeRail.Red * RailWarmth,
                    OrangeRail.Green * RailWarmth,
                    OrangeRail.Blue * RailWarmth,
                    0.55f + 0.45f * RailWarmth
                };
                AppendStraightBar(OutBuffer, Tx0, Ty0, Tx1, Ty1, 1.6f + 1.1f * RailWarmth, ProgOrange, 1.0f, 2.5f * RailWarmth);
                AppendStraightBar(OutBuffer, Bx0, By0, Bx1, By1, 1.6f + 1.1f * RailWarmth, ProgOrange, 1.0f, 2.5f * RailWarmth);
            }
            else if (Band < 4)
            {
                AppendStraightBar(OutBuffer, Tx0, Ty0, Tx1, Ty1, 1.5f, DimRampRail, 0.6f);
                AppendStraightBar(OutBuffer, Bx0, By0, Bx1, By1, 1.5f, DimRampRail, 0.6f);
            }
        }

        // Subtle dotted vertical thousand-RPM divider inside active sweep
        const float DivU = static_cast<float>(Band + 1);
        if (DivU < 6.9f && DivU < RpmUnits - 0.04f)
        {
            float Dtx = 0.0f, Dty = 0.0f, Dbx = 0.0f, Dby = 0.0f;
            EvaluateHockeyRibbonRails(DivU, Dtx, Dty, Dbx, Dby);
            AppendStraightBar(OutBuffer, Dtx, Dty + 5.0f, Dbx, Dby - 5.0f, 2.2f, { 0.05f, 0.04f, 0.04f, 0.88f }, 0.5f);
        }
    }

    // 3d. Blazing White-Hot Frontier RPM Cursor Bar + Golden-Amber Halo Bracket
    {
        float Ctx = 0.0f, Cty = 0.0f, Cbx = 0.0f, Cby = 0.0f;
        EvaluateHockeyRibbonRails(RpmUnits, Ctx, Cty, Cbx, Cby);
        const float BarMidX = 0.5f * (Ctx + Cbx);
        const float BarMidY = 0.5f * (Cty + Cby);
        const float BarLen  = std::hypot(Cbx - Ctx, Cby - Cty);
        const float BarAng  = std::atan2(Cby - Cty, Cbx - Ctx) - 0.5f * PiConst;

        // Soft amber bloom behind cursor
        PanelBoxParameters CursorBloom {};
        CursorBloom.CenterX         = BarMidX - 3.0f;
        CursorBloom.CenterY         = BarMidY;
        CursorBloom.WidthPx         = 26.0f;
        CursorBloom.HeightPx        = BarLen + 10.0f;
        CursorBloom.CornerRadiusPx  = 6.0f;
        CursorBloom.RotationRadians = BarAng;
        CursorBloom.HaloRadiusPx    = 20.0f;
        CursorBloom.PrimaryColor    = { 1.0f, 0.56f, 0.16f, 0.44f };
        CursorBloom.SecondaryColor  = CursorBloom.PrimaryColor;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, CursorBloom);

        // Left-hooking bright amber bracket caps
        const float HookDx = -std::cos(BarAng) * 20.0f;
        const float HookDy = -std::sin(BarAng) * 20.0f;
        AppendStraightBar(OutBuffer, Ctx + HookDx, Cty + HookDy, Ctx + 4.0f, Cty, 3.2f, { 1.0f, 0.72f, 0.32f, 0.98f }, 1.0f, 6.0f);
        AppendStraightBar(OutBuffer, Cbx + HookDx, Cby + HookDy, Cbx + 4.0f, Cby, 3.2f, { 1.0f, 0.72f, 0.32f, 0.98f }, 1.0f, 6.0f);

        // Pure white-hot solid cursor core
        AppendStraightBar(OutBuffer, Ctx, Cty, Cbx, Cby, 11.5f, { 1.0f, 0.99f, 0.96f, 1.0f }, 1.6f, 11.0f);
    }

    // 3e. Thousand-RPM Scale Numerals (1 .. 6 + Red 7) below lower rail
    for (int ScaleIdx = 1; ScaleIdx <= 7; ++ScaleIdx)
    {
        float Tx = 0.0f, Ty = 0.0f, Bx = 0.0f, By = 0.0f;
        EvaluateHockeyRibbonRails(static_cast<float>(ScaleIdx), Tx, Ty, Bx, By);
        char NumStr[4] = { static_cast<char>('0' + ScaleIdx), '\0' };
        const std::string ChiseledDigit = ConvertToChiseledText(NumStr);

        RgbaColor NumCol { 0.85f, 0.87f, 0.91f, 0.96f };
        if (ScaleIdx == 1)      NumCol = { 0.30f, 0.32f, 0.36f, 0.90f };
        else if (ScaleIdx == 2) NumCol = { 0.45f, 0.48f, 0.52f, 0.92f };
        else if (ScaleIdx == 3) NumCol = { 0.66f, 0.69f, 0.74f, 0.95f };
        else if (ScaleIdx == 7) NumCol = { 0.82f, 0.18f, 0.18f, 1.00f };

        const float OffsetX = (ScaleIdx <= 3) ? -8.0f : 0.0f;
        const float OffsetY = (ScaleIdx <= 2) ? 28.0f : 26.0f;
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, ChiseledDigit,
            Bx + OffsetX, By + OffsetY, (ScaleIdx <= 2) ? 22.0f : 25.0f,
            NumCol, TextHorizontalAlign::Center, 0.0f, 0.01f, 0.0f, {}, 1.04f);
    }

    // 4. Top-Right Crimson Dot-Matrix Digital RPM Box (X = 1054..1238, Y = 48..156)
    PanelBoxParameters RpmBox {};
    RpmBox.CenterX           = 1146.0f;
    RpmBox.CenterY           = 102.0f;
    RpmBox.WidthPx           = 184.0f;
    RpmBox.HeightPx          = 108.0f;
    RpmBox.CornerRadiusPx    = 1.5f;
    RpmBox.BorderThicknessPx = 2.0f;
    RpmBox.DotMatrixPitchPx  = 4.4f;
    RpmBox.HaloRadiusPx      = RedlineFlashActive ? 14.0f : 0.0f;
    RpmBox.PrimaryColor      = RedlineFlashActive
        ? RgbaColor{ 0.78f, 0.14f, 0.16f, 0.98f }
        : RgbaColor{ 0.38f, 0.07f, 0.08f, 0.96f };
    RpmBox.SecondaryColor    = RedlineFlashActive
        ? RgbaColor{ 1.00f, 0.26f, 0.24f, 1.00f }
        : RgbaColor{ 0.66f, 0.13f, 0.14f, 0.98f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, RpmBox);

    const int RoundedRpm = std::max(0, static_cast<int>(std::lround(SmoothedRpm / 10.0f)) * 10);
    char RpmBoxText[16] {};
    std::snprintf(RpmBoxText, sizeof(RpmBoxText), "%d", RoundedRpm);
    const std::string ChiseledRpm = ConvertToChiseledText(RpmBoxText);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, ChiseledRpm,
        1224.0f, 84.0f, 36.0f, { 0.96f, 0.97f, 0.99f, 1.0f },
        TextHorizontalAlign::Right, 2.8f, -0.010f, 0.0f, {}, 1.02f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "RPM",
        1224.0f, 130.0f, 21.0f, { 0.88f, 0.90f, 0.94f, 0.96f },
        TextHorizontalAlign::Right, 2.0f, -0.010f, 0.0f, {}, 1.06f);

    // 5. Left-Center Vertical Elliptical Drive-Mode Drum (N / [S] / T) — 4-quadrant C1 smooth oval
    const float DrumCx = 348.0f;
    const float DrumCy = 318.0f;
    const float DrumRx = 20.0f;
    const float DrumRy = 76.0f;
    const RgbaColor DrumWire { 0.45f, 0.47f, 0.52f, 0.88f };
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer, DrumCx, DrumCy - DrumRy, DrumCx - DrumRx, DrumCy - DrumRy, DrumCx - DrumRx, DrumCy, 1.25f, DrumWire, DrumWire);
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer, DrumCx - DrumRx, DrumCy, DrumCx - DrumRx, DrumCy + DrumRy, DrumCx, DrumCy + DrumRy, 1.25f, DrumWire, DrumWire);
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer, DrumCx, DrumCy - DrumRy, DrumCx + DrumRx, DrumCy - DrumRy, DrumCx + DrumRx, DrumCy, 1.25f, DrumWire, DrumWire);
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer, DrumCx + DrumRx, DrumCy, DrumCx + DrumRx, DrumCy + DrumRy, DrumCx, DrumCy + DrumRy, 1.25f, DrumWire, DrumWire);

    const char* UpperMode = "N";
    const char* MainMode  = "S";
    const char* LowerMode = "T";
    switch (Configuration.DriveProfile)
    {
        case VehicleDriveProfile::Comfort: UpperMode = "D"; MainMode = "N"; LowerMode = "S"; break;
        case VehicleDriveProfile::Sport:   UpperMode = "N"; MainMode = "S"; LowerMode = "T"; break;
        case VehicleDriveProfile::Track:   UpperMode = "S"; MainMode = "T"; LowerMode = "D"; break;
        case VehicleDriveProfile::Drift:   UpperMode = "T"; MainMode = "D"; LowerMode = "N"; break;
        default: break;
    }

    AppendStraightBar(OutBuffer, DrumCx - 24.0f, DrumCy - 48.0f, DrumCx - 15.0f, DrumCy - 48.0f, 2.0f, DrumWire, 0.5f);
    AppendStraightBar(OutBuffer, DrumCx - 24.0f, DrumCy + 48.0f, DrumCx - 15.0f, DrumCy + 48.0f, 2.0f, DrumWire, 0.5f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, UpperMode, DrumCx + 2.0f, DrumCy - 48.0f, 22.0f,
        { 0.48f, 0.50f, 0.55f, 0.90f }, TextHorizontalAlign::Center, 0.0f, -0.01f, 0.0f, {}, 1.05f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, LowerMode, DrumCx + 2.0f, DrumCy + 48.0f, 22.0f,
        { 0.48f, 0.50f, 0.55f, 0.90f }, TextHorizontalAlign::Center, 0.0f, -0.01f, 0.0f, {}, 1.05f);

    PanelBoxParameters ModeBadge {};
    ModeBadge.CenterX           = DrumCx + 2.0f;
    ModeBadge.CenterY           = DrumCy;
    ModeBadge.WidthPx           = 66.0f;
    ModeBadge.HeightPx          = 56.0f;
    ModeBadge.CornerRadiusPx    = 11.0f;
    ModeBadge.BorderThicknessPx = 2.2f;
    ModeBadge.DotMatrixPitchPx  = 4.2f;
    ModeBadge.ChamferCorners    = true;
    ModeBadge.PrimaryColor      = { 0.42f, 0.20f, 0.07f, 0.96f };
    ModeBadge.SecondaryColor    = { 0.82f, 0.42f, 0.16f, 0.98f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, ModeBadge);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, MainMode, DrumCx + 2.0f, DrumCy, 32.0f,
        { 0.98f, 0.99f, 1.0f, 1.0f }, TextHorizontalAlign::Center, 0.0f, 0.03f, 0.0f, {}, 1.08f);

    // 6. Flanking Dotted Horizon Lines + Center Giant Laser-Cut Octagonal Gear + GEAR Label
    const RgbaColor HorizonWhite { 0.78f, 0.81f, 0.86f, 0.94f };
    PanelBoxParameters LeftAnchor {};
    LeftAnchor.CenterX        = 394.0f;
    LeftAnchor.CenterY        = 318.0f;
    LeftAnchor.WidthPx        = 5.5f;
    LeftAnchor.HeightPx       = 5.5f;
    LeftAnchor.CornerRadiusPx = 0.8f;
    LeftAnchor.PrimaryColor   = { 0.96f, 0.97f, 0.99f, 1.0f };
    LeftAnchor.SecondaryColor = LeftAnchor.PrimaryColor;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, LeftAnchor);

    ModularGaugeComponents::AppendSegmentedMeter(
        OutBuffer, 468.0f, 318.0f, 134.0f, 2.2f, 24u, 1.0f, 3.2f, 0.8f, false, HorizonWhite, HorizonWhite);
    ModularGaugeComponents::AppendSegmentedMeter(
        OutBuffer, 822.0f, 318.0f, 152.0f, 2.2f, 27u, 1.0f, 3.2f, 0.8f, false, HorizonWhite, HorizonWhite);

    PanelBoxParameters RightAnchor = LeftAnchor;
    RightAnchor.CenterX = 906.0f;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, RightAnchor);

    AppendGiantOctagonalGear(
        OutBuffer, Reading.ActiveGear, 638.0f, 314.0f, 66.0f, 92.0f, 21.5f,
        { 0.99f, 0.99f, 1.0f, 1.0f });

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "GEAR",
        638.0f, 444.0f, 24.0f, { 0.35f, 0.37f, 0.40f, 0.92f },
        TextHorizontalAlign::Center, 7.5f, -0.025f, 0.0f, {}, 1.18f);

    // 7. Bottom-Left PRNDM Transmission Strip
    const char* PrndmLetters[5] = { "P", "R", "N", "D", "M" };
    const int ActiveTransIdx = (Reading.ActiveGear < 0) ? 1 : ((Reading.ActiveGear == 0) ? 2 : 4);
    for (int Idx = 0; Idx < 5; ++Idx)
    {
        const bool Selected = (Idx == ActiveTransIdx);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, PrndmLetters[Idx],
            64.0f + static_cast<float>(Idx) * 48.0f, 444.0f,
            Selected ? 33.0f : 30.0f,
            Selected ? RgbaColor{ 0.99f, 0.99f, 1.0f, 1.0f } : RgbaColor{ 0.30f, 0.32f, 0.36f, 0.90f },
            TextHorizontalAlign::Center, 0.0f, Selected ? 0.035f : -0.02f, 0.0f, {}, 1.04f);
    }

    // 8. Bottom-Right Digital Speedometer (MPH) + Live Odometer (mi)
    const int SpeedMph = std::max(0, static_cast<int>(std::lround(SmoothedSpeedKph * 0.621371f)));
    char MphDigits[16] {};
    std::snprintf(MphDigits, sizeof(MphDigits), "%d", SpeedMph);
    const std::string ChiseledMph = ConvertToChiseledText(MphDigits);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, ChiseledMph,
        1224.0f, 308.0f, 92.0f, { 0.85f, 0.87f, 0.91f, 0.98f },
        TextHorizontalAlign::Right, 6.0f, -0.008f, 0.0f, {}, 1.04f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "MPH",
        1224.0f, 390.0f, 25.0f, { 0.34f, 0.36f, 0.40f, 0.92f },
        TextHorizontalAlign::Right, 6.5f, -0.025f, 0.0f, {}, 1.16f);

    const float OdoMiles = Reading.OdometerKm * 0.621371f;
    char OdoNumBuf[24] {};
    std::snprintf(OdoNumBuf, sizeof(OdoNumBuf), "%0.1f", OdoMiles);
    const std::string ChiseledOdo = ConvertToChiseledText(OdoNumBuf);
    const float MiSuffixWidth = ModularGaugeComponents::MeasureCharacterRunWidth(Typeface, "mi", 21.0f, 0.8f, 0.96f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, ChiseledOdo,
        1224.0f - MiSuffixWidth - 4.0f, 444.0f, 28.0f,
        { 0.80f, 0.83f, 0.87f, 0.96f }, TextHorizontalAlign::Right, 2.4f, -0.008f, 0.0f, {}, 1.04f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "mi",
        1224.0f, 447.0f, 21.0f,
        { 0.74f, 0.77f, 0.82f, 0.94f }, TextHorizontalAlign::Right, 0.8f, -0.008f, 0.0f, {}, 0.96f);
}

//------------------------------------------------------------------------------------------------------------------------
//             THEME 5: LUXURY FILIGREE MEDALLION (18K CHAMPAGNE-GOLD & MIDNIGHT HOROLOGICAL MANDALA)
//------------------------------------------------------------------------------------------------------------------------

void InstrumentClusterEncoder::EncodeLuxuryFiligreeMedallion(
    InstrumentPrimitiveBuffer&     OutBuffer,
    const ProceduralTypefaceSheet& Typeface,
    float                          SmoothedRpm,
    float                          SmoothedSpeedKph)
{
    const float WidthF  = static_cast<float>(OutBuffer.QueryWidthPx());
    const float HeightF = static_cast<float>(OutBuffer.QueryHeightPx());
    constexpr float DegToRad = PiConst / 180.0f;

    // 1. Deep Obsidian-Espresso Leather Canvas + Top-Left Warm Golden Leather Spotlight
    PanelBoxParameters Backdrop {};
    Backdrop.CenterX        = 0.5f * WidthF;
    Backdrop.CenterY        = 0.5f * HeightF;
    Backdrop.WidthPx        = WidthF;
    Backdrop.HeightPx       = HeightF;
    Backdrop.CornerRadiusPx = 18.0f;
    Backdrop.Gradient       = BoxGradientDirection::VerticalLinear;
    Backdrop.PrimaryColor   = { 0.042f, 0.038f, 0.046f, 1.0f };
    Backdrop.SecondaryColor = { 0.014f, 0.013f, 0.016f, 1.0f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Backdrop);

    // Smooth warm golden ambient spotlight sheen on upper-left leather quadrant
    PanelBoxParameters LeatherSpotlight {};
    LeatherSpotlight.CenterX        = 460.0f;
    LeatherSpotlight.CenterY        = 48.0f;
    LeatherSpotlight.WidthPx        = 580.0f;
    LeatherSpotlight.HeightPx       = 380.0f;
    LeatherSpotlight.CornerRadiusPx = 190.0f;
    LeatherSpotlight.Gradient       = BoxGradientDirection::RadialCenter;
    LeatherSpotlight.PrimaryColor   = { 0.18f, 0.14f, 0.09f, 0.38f };
    LeatherSpotlight.SecondaryColor = { 0.02f, 0.02f, 0.02f, 0.0f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, LeatherSpotlight);

    const float DialCx    = 640.0f;
    const float DialCy    = 264.0f;
    const float InnerR    = 110.0f;
    const float OuterR    = 216.0f;
    const float StartRad  = 142.0f * DegToRad;
    const float FullSweep = 256.0f * DegToRad;

    // 2. Recessed Watch-Case Bezel Shadow (tapered above the bottom velvet fade)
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
    ModularGaugeComponents::AppendRadialArc(OutBuffer, CaseBezel);

    // 3. Full 256-deg Unlit Midnight-Sapphire Embossed Mandala Guilloche + Golden Diamond Pips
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
    ModularGaugeComponents::AppendRadialArc(OutBuffer, UnlitMandala);

    // 4. Illuminated 18k Champagne-Gold Mandala Guilloche Swept up to Active Needle
    const float SpeedSweep01 = SmoothedSpeedKph / 240.0f;
    const float RpmIdleSweep = (SmoothedSpeedKph < 4.0f)
        ? ((SmoothedRpm - 750.0f) / 7200.0f)
        : 0.0f;
    const float ActiveFrac   = std::clamp(std::max(SpeedSweep01, RpmIdleSweep), 0.015f, 1.0f);
    const float ActiveSweep  = FullSweep * ActiveFrac;
    const float NeedleRad    = StartRad + ActiveSweep;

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
    ModularGaugeComponents::AppendRadialArc(OutBuffer, LitMandala);

    // 5. Outer Champagne-to-Diamond-White Rim Arc meeting the Outer Tip of the Jeweler's Needle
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
    ModularGaugeComponents::AppendRadialArc(OutBuffer, LitOuterRim);

    // 6. Central Velvet-Black Pool + Slender Inward-Piercing Diamond-White Needle
    PanelBoxParameters VelvetCenter {};
    VelvetCenter.CenterX        = DialCx;
    VelvetCenter.CenterY        = DialCy;
    VelvetCenter.WidthPx        = InnerR * 2.0f + 2.0f;
    VelvetCenter.HeightPx       = InnerR * 2.0f + 2.0f;
    VelvetCenter.CornerRadiusPx = InnerR + 1.0f;
    VelvetCenter.Gradient       = BoxGradientDirection::RadialCenter;
    VelvetCenter.PrimaryColor   = { 0.035f, 0.030f, 0.032f, 1.0f };
    VelvetCenter.SecondaryColor = { 0.012f, 0.010f, 0.014f, 1.0f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, VelvetCenter);

    AppendStraightBar(
        OutBuffer,
        DialCx + std::cos(NeedleRad) * (InnerR - 16.0f),
        DialCy + std::sin(NeedleRad) * (InnerR - 16.0f),
        DialCx + std::cos(NeedleRad) * (OuterR + 4.2f),
        DialCy + std::sin(NeedleRad) * (OuterR + 4.2f),
        3.2f, { 1.00f, 0.99f, 0.96f, 1.0f }, 1.2f, 7.0f);

    // 7. Ultra-Slender Hairline Champagne-Ivory Speed Numerals & Muted Bronze km/h
    char SpeedDigits[16] {};
    std::snprintf(SpeedDigits, sizeof(SpeedDigits), "%d", std::max(0, static_cast<int>(std::lround(SmoothedSpeedKph))));
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, SpeedDigits,
        DialCx, DialCy - 18.0f, 88.0f, { 0.94f, 0.88f, 0.78f, 0.98f },
        TextHorizontalAlign::Center, 7.5f, -0.175f, 0.08f, { 0.88f, 0.72f, 0.48f, 0.35f }, 0.93f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "km/h",
        DialCx, DialCy + 52.0f, 16.5f, { 0.52f, 0.44f, 0.34f, 0.92f },
        TextHorizontalAlign::Center, 2.8f, -0.075f, 0.0f, {}, 0.96f);
}

//------------------------------------------------------------------------------------------------------------------------
//         THEME 6: COBALT DUAL-DIAL SHOWCASE (ELECTRIC BLUE RADAR FANS + CENTER GT WIREFRAME SILHOUETTE)
//------------------------------------------------------------------------------------------------------------------------

void InstrumentClusterEncoder::EncodeCobaltDualDialShowcase(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    float                              SmoothedRpm,
    float                              SmoothedSpeedKph)
{
    const float WidthF  = static_cast<float>(OutBuffer.QueryWidthPx());
    const float HeightF = static_cast<float>(OutBuffer.QueryHeightPx());
    constexpr float DegToRad = PiConst / 180.0f;

    // 1. Dark Chamfered Cockpit Binnacle + Deep Midnight-Cobalt Interior
    PanelBoxParameters OuterShell {};
    OuterShell.CenterX        = 0.5f * WidthF;
    OuterShell.CenterY        = 0.5f * HeightF;
    OuterShell.WidthPx        = WidthF;
    OuterShell.HeightPx       = HeightF;
    OuterShell.CornerRadiusPx = 16.0f;
    OuterShell.PrimaryColor   = { 0.024f, 0.034f, 0.050f, 1.0f };
    OuterShell.SecondaryColor = OuterShell.PrimaryColor;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, OuterShell);

    PanelBoxParameters Binnacle {};
    Binnacle.CenterX           = 0.5f * WidthF;
    Binnacle.CenterY           = 0.5f * HeightF;
    Binnacle.WidthPx           = WidthF - 24.0f;
    Binnacle.HeightPx          = HeightF - 20.0f;
    Binnacle.CornerRadiusPx    = 68.0f;
    Binnacle.BorderThicknessPx = 2.0f;
    Binnacle.ChamferCorners    = true;
    Binnacle.Gradient          = BoxGradientDirection::VerticalLinear;
    Binnacle.PrimaryColor      = { 0.042f, 0.068f, 0.102f, 0.98f };
    Binnacle.SecondaryColor    = { 0.11f, 0.17f, 0.25f, 0.90f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Binnacle);

    // 2. Top Status Strip: Emerald Turn Arrows + Date / Time / Ambient Temperature
    const RgbaColor TurnLit  { 0.14f, 0.92f, 0.52f, 1.0f };
    const RgbaColor TurnIdle { 0.16f, 0.30f, 0.30f, 0.78f };
    const bool LeftOn  = true; // Reference displays left turn indicator illuminated
    const bool RightOn = Reading.EscIntervening;

    AppendStraightBar(OutBuffer, 424.0f, 28.0f, 437.0f, 28.0f, 6.0f, LeftOn ? TurnLit : TurnIdle, 1.0f);
    ModularGaugeComponents::AppendChevronSignal(OutBuffer, 421.0f, 28.0f, 7.5f, 2.4f, 4.8f, PiConst, LeftOn ? 5.0f : 0.0f, LeftOn ? TurnLit : TurnIdle);

    AppendStraightBar(OutBuffer, 843.0f, 28.0f, 856.0f, 28.0f, 2.0f, RightOn ? TurnLit : TurnIdle, 0.8f);
    ModularGaugeComponents::AppendChevronSignal(OutBuffer, 859.0f, 28.0f, 7.5f, 1.8f, 4.8f, 0.0f, RightOn ? 5.0f : 0.0f, RightOn ? TurnLit : TurnIdle);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "2018.01.31    12:36       16^C",
        640.0f, 28.0f, 13.0f, { 0.58f, 0.68f, 0.78f, 0.94f },
        TextHorizontalAlign::Center, 0.9f, -0.008f, 0.0f, {}, 0.92f);
    // Tiny vector weather cloud icon right before 16^C
    ModularGaugeComponents::AppendQuadraticBezier(OutBuffer, 696.0f, 31.0f, 703.0f, 21.0f, 711.0f, 31.0f, 1.1f, { 0.58f, 0.68f, 0.78f, 0.9f }, { 0.58f, 0.68f, 0.78f, 0.9f });
    AppendStraightBar(OutBuffer, 696.0f, 31.5f, 711.0f, 31.5f, 1.4f, { 0.58f, 0.68f, 0.78f, 0.9f }, 0.5f);

    // 3. Shared Dual-Dial Geometry Parameters
    const float LeftCx    = 258.0f;
    const float RightCx   = 1022.0f;
    const float DialCy    = 246.0f;
    const float StartRad  = 140.0f * DegToRad;
    const float FullSweep = 260.0f * DegToRad;
    const RgbaColor CobaltNeon   { 0.08f, 0.52f, 1.00f, 1.0f };
    const RgbaColor CyanElectric { 0.16f, 0.88f, 1.00f, 1.0f };
    const RgbaColor CrimsonNeon  { 0.90f, 0.15f, 0.30f, 1.0f };

    auto EncodeCobaltDialShell = [&](float Cx, float ActiveFrac01, bool RedlineTail)
    {
        // Recessed dark metallic outer bezel + dial background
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
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, DialDisc);

        // Swept Cyan-Blue Radar Fan Sector (0 -> Active Value)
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
            ModularGaugeComponents::AppendRadialArc(OutBuffer, RadarFan);
        }

        // Intense Electric Cobalt-Blue Neon Ring (with Crimson Redline Sector on Tachometer)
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
        ModularGaugeComponents::AppendRadialArc(OutBuffer, BlueNeon);

        if (RedlineTail)
        {
            RadialArcParameters RedNeon = BlueNeon;
            RedNeon.StartAngleRad = StartRad + FullSweep * 0.73f;
            RedNeon.SweepAngleRad = FullSweep * 0.27f;
            RedNeon.StartColor    = { 0.62f, 0.22f, 0.58f, 1.0f };
            RedNeon.EndColor      = CrimsonNeon;
            ModularGaugeComponents::AppendRadialArc(OutBuffer, RedNeon);
        }

        // Crisp Bright White Outer Rim Progress Arc (0 -> Needle)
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
            ModularGaugeComponents::AppendRadialArc(OutBuffer, WhiteOuter);
        }

        // Polar Tick Ring (46 ticks = 9 intervals * 5 + 1)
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
        ModularGaugeComponents::AppendPolarTickRing(OutBuffer, Ticks);

        // Sharp White-Cyan Needle extending from Inner Hub to Outer Rim
        const float NeedleAngle = StartRad + FullSweep * ActiveFrac01;
        AppendStraightBar(
            OutBuffer,
            Cx + std::cos(NeedleAngle) * 73.0f, DialCy + std::sin(NeedleAngle) * 73.0f,
            Cx + std::cos(NeedleAngle) * 176.5f, DialCy + std::sin(NeedleAngle) * 176.5f,
            2.8f, { 0.95f, 0.99f, 1.00f, 1.0f }, 1.0f, 6.5f);

        // Recessed Dark Center Boss
        PanelBoxParameters CenterBoss {};
        CenterBoss.CenterX           = Cx;
        CenterBoss.CenterY           = DialCy;
        CenterBoss.WidthPx           = 148.0f;
        CenterBoss.HeightPx          = 148.0f;
        CenterBoss.CornerRadiusPx    = 74.0f;
        CenterBoss.BorderThicknessPx = 6.0f;
        CenterBoss.PrimaryColor      = { 0.038f, 0.062f, 0.095f, 1.0f };
        CenterBoss.SecondaryColor    = { 0.068f, 0.105f, 0.155f, 0.96f };
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, CenterBoss);
    };

    // 4. Left Speedometer (0 .. 180 Km/h)
    const float SpeedFrac = std::clamp(SmoothedSpeedKph / 180.0f, 0.0f, 1.0f);
    EncodeCobaltDialShell(LeftCx, SpeedFrac, false);

    for (int Idx = 0; Idx <= 9; ++Idx)
    {
        const int   SpeedMark = Idx * 20;
        const float Frac      = static_cast<float>(Idx) / 9.0f;
        const float Ang       = StartRad + FullSweep * Frac;
        const bool  Lit       = (static_cast<float>(SpeedMark) <= SmoothedSpeedKph + 1.5f);
        char MarkBuf[8] {};
        std::snprintf(MarkBuf, sizeof(MarkBuf), "%d", SpeedMark);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, MarkBuf,
            LeftCx + std::cos(Ang) * 126.0f, DialCy + std::sin(Ang) * 126.0f, 15.5f,
            Lit ? RgbaColor{ 0.96f, 0.99f, 1.0f, 1.0f } : RgbaColor{ 0.27f, 0.34f, 0.43f, 0.90f },
            TextHorizontalAlign::Center, 0.4f, Lit ? 0.02f : 0.0f, 0.0f, {}, 0.88f);
    }

    char SpdCenterBuf[16] {};
    std::snprintf(SpdCenterBuf, sizeof(SpdCenterBuf), "%d", std::max(0, static_cast<int>(std::lround(SmoothedSpeedKph))));
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, SpdCenterBuf, LeftCx, DialCy - 10.0f, 38.0f,
        { 0.99f, 1.0f, 1.0f, 1.0f }, TextHorizontalAlign::Center, 1.0f, 0.035f, 0.0f, {}, 0.90f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "Km/h", LeftCx, DialCy + 23.0f, 14.5f,
        { 0.82f, 0.90f, 0.97f, 0.94f }, TextHorizontalAlign::Center, 0.8f, 0.0f, 0.0f, {}, 0.90f);

    char OdoKmBuf[24] {};
    std::snprintf(OdoKmBuf, sizeof(OdoKmBuf), "%d Km", std::max(0, static_cast<int>(std::lround(Reading.OdometerKm))));
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, OdoKmBuf, LeftCx, DialCy + 137.0f, 13.5f,
        CyanElectric, TextHorizontalAlign::Center, 0.6f, 0.01f, 0.0f, {}, 0.88f);
    AppendStraightBar(OutBuffer, LeftCx - 48.0f, DialCy + 153.0f, LeftCx + 48.0f, DialCy + 153.0f, 1.6f, { 0.12f, 0.68f, 0.96f, 0.82f }, 0.6f, 4.0f);

    // Outer Bottom-Left 4-Segment Curved Fuel Bar + Cyan Fuel Pump Icon
    const float FuelRatio = std::clamp(Reading.FuelFraction01, 0.0f, 1.0f);
    for (int Seg = 0; Seg < 4; ++Seg)
    {
        // Bottom-most segment is Seg=0 (118 deg) climbing up-left to Seg=3 (150 deg)
        const float A0  = (126.0f + static_cast<float>(Seg) * 8.2f) * DegToRad;
        const bool  Lit = (FuelRatio * 4.0f > static_cast<float>(Seg) + 0.15f);
        RadialArcParameters FSeg {};
        FSeg.CenterX          = LeftCx;
        FSeg.CenterY          = DialCy;
        FSeg.InnerRadiusPx    = 189.0f;
        FSeg.OuterRadiusPx    = 196.0f;
        FSeg.StartAngleRad    = A0;
        FSeg.SweepAngleRad    = 6.4f * DegToRad;
        FSeg.HaloRadiusPx     = Lit ? 4.0f : 0.0f;
        FSeg.RoundCapsEnabled = false;
        FSeg.StartColor       = Lit ? RgbaColor{ 0.24f, 0.86f, 0.74f, 0.98f } : RgbaColor{ 0.12f, 0.20f, 0.26f, 0.85f };
        FSeg.EndColor         = FSeg.StartColor;
        ModularGaugeComponents::AppendRadialArc(OutBuffer, FSeg);
    }
    AppendFuelDispenserIcon(OutBuffer, 198.0f, 438.0f, 0.72f, { 0.22f, 0.78f, 0.92f, 0.95f }, { 0.04f, 0.07f, 0.10f, 1.0f }, false);

    // 5. Right Tachometer (0 .. 9 x 1000rmp)
    const float RpmThousands = std::clamp(SmoothedRpm / 1000.0f, 0.0f, 9.0f);
    const float RpmFrac      = RpmThousands / 9.0f;
    EncodeCobaltDialShell(RightCx, RpmFrac, true);

    for (int Idx = 0; Idx <= 9; ++Idx)
    {
        const float Frac = static_cast<float>(Idx) / 9.0f;
        const float Ang  = StartRad + FullSweep * Frac;
        const bool  Red  = (Idx >= 7);
        const bool  Lit  = (static_cast<float>(Idx) <= RpmThousands + 0.08f);
        RgbaColor NumCol = Red
            ? CrimsonNeon
            : (Lit ? RgbaColor{ 0.96f, 0.99f, 1.0f, 1.0f } : RgbaColor{ 0.27f, 0.34f, 0.43f, 0.90f });
        char MarkBuf[4] = { static_cast<char>('0' + Idx), '\0' };
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, MarkBuf,
            RightCx + std::cos(Ang) * 126.0f, DialCy + std::sin(Ang) * 126.0f, 16.0f,
            NumCol, TextHorizontalAlign::Center, 0.0f, (Lit || Red) ? 0.02f : 0.0f, 0.0f, {}, 0.90f);
    }

    char RpmCenterBuf[16] {};
    std::snprintf(RpmCenterBuf, sizeof(RpmCenterBuf), "%0.1f", RpmThousands);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, RpmCenterBuf, RightCx, DialCy - 10.0f, 38.0f,
        { 0.99f, 1.0f, 1.0f, 1.0f }, TextHorizontalAlign::Center, 1.0f, 0.035f, 0.0f, {}, 0.90f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "x 1000rmp", RightCx, DialCy + 23.0f, 13.5f,
        { 0.82f, 0.90f, 0.97f, 0.94f }, TextHorizontalAlign::Center, 0.6f, 0.0f, 0.0f, {}, 0.88f);

    // Bottom Curved PRND Selector Arc inside Right Tachometer
    const char* PrndLabels[4] = { "P", "R", "N", "D" };
    const int ActivePrnd = (Reading.ActiveGear < 0) ? 1 : ((Reading.ActiveGear == 0) ? 2 : 3);
    for (int Slot = 0; Slot < 4; ++Slot)
    {
        const float SlotCenterDeg = 115.5f - static_cast<float>(Slot) * 17.0f;
        const float SlotStartRad  = (SlotCenterDeg - 7.0f) * DegToRad;
        const float SlotMidRad    = SlotCenterDeg * DegToRad;
        const bool  Selected      = (Slot == ActivePrnd);

        RadialArcParameters GSlot {};
        GSlot.CenterX          = RightCx;
        GSlot.CenterY          = DialCy;
        GSlot.InnerRadiusPx    = 148.0f;
        GSlot.OuterRadiusPx    = 155.5f;
        GSlot.StartAngleRad    = SlotStartRad;
        GSlot.SweepAngleRad    = 14.0f * DegToRad;
        GSlot.HaloRadiusPx     = Selected ? 5.0f : 0.0f;
        GSlot.RoundCapsEnabled = false;
        GSlot.StartColor       = Selected ? CyanElectric : RgbaColor{ 0.14f, 0.22f, 0.30f, 0.88f };
        GSlot.EndColor         = GSlot.StartColor;
        ModularGaugeComponents::AppendRadialArc(OutBuffer, GSlot);

        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, PrndLabels[Slot],
            RightCx + std::cos(SlotMidRad) * 133.0f, DialCy + std::sin(SlotMidRad) * 133.0f, 12.5f,
            Selected ? CyanElectric : RgbaColor{ 0.28f, 0.36f, 0.46f, 0.88f },
            TextHorizontalAlign::Center, 0.0f, Selected ? 0.025f : 0.0f, 0.0f, {}, 0.88f);
    }

    // Outer Bottom-Right 4-Segment Curved Coolant Bar + Cyan Coolant Thermometer Icon
    const float CoolantFrac = std::clamp((Reading.CoolantTempCelsius - 40.0f) / 80.0f, 0.0f, 1.0f);
    for (int Seg = 0; Seg < 4; ++Seg)
    {
        const float A0  = (54.0f - static_cast<float>(Seg + 1) * 8.2f) * DegToRad;
        const bool  Lit = (CoolantFrac * 4.0f > static_cast<float>(Seg) + 0.15f);
        RadialArcParameters CSeg {};
        CSeg.CenterX          = RightCx;
        CSeg.CenterY          = DialCy;
        CSeg.InnerRadiusPx    = 189.0f;
        CSeg.OuterRadiusPx    = 196.0f;
        CSeg.StartAngleRad    = A0;
        CSeg.SweepAngleRad    = 6.4f * DegToRad;
        CSeg.HaloRadiusPx     = Lit ? 4.0f : 0.0f;
        CSeg.RoundCapsEnabled = false;
        CSeg.StartColor       = Lit ? RgbaColor{ 0.22f, 0.82f, 0.66f, 0.98f } : RgbaColor{ 0.12f, 0.20f, 0.26f, 0.85f };
        CSeg.EndColor         = CSeg.StartColor;
        ModularGaugeComponents::AppendRadialArc(OutBuffer, CSeg);
    }
    AppendCoolantThermometerIcon(OutBuffer, 1082.0f, 438.0f, 0.72f, { 0.22f, 0.78f, 0.92f, 0.95f });

    // 6. Center Showcase: Perspective Lane Rays + Cyan-Hologram Front GT Coupe + Blazing Xenon Flares
    const float CarCx = 640.0f;
    const float CarCy = 250.0f;
    const RgbaColor HoloCyan    { 0.22f, 0.76f, 0.98f, 0.92f };
    const RgbaColor HoloSoft    { 0.12f, 0.44f, 0.72f, 0.68f };
    const RgbaColor RoadLineCol { 0.08f, 0.26f, 0.46f, 0.55f };

    // Converging perspective road lines & sweeping bottom cyan arch
    AppendStraightBar(OutBuffer, CarCx - 146.0f, 384.0f, CarCx - 66.0f, 268.0f, 2.0f, RoadLineCol, 0.8f);
    AppendStraightBar(OutBuffer, CarCx + 146.0f, 384.0f, CarCx + 66.0f, 268.0f, 2.0f, RoadLineCol, 0.8f);
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer, 444.0f, 418.0f, 640.0f, 392.0f, 836.0f, 418.0f, 1.2f,
        { 0.08f, 0.34f, 0.58f, 0.25f }, { 0.16f, 0.62f, 0.92f, 0.55f });

    // Ground contact shadow + left/right front tyres
    PanelBoxParameters CarShadow {};
    CarShadow.CenterX        = CarCx;
    CarShadow.CenterY        = CarCy + 42.0f;
    CarShadow.WidthPx        = 196.0f;
    CarShadow.HeightPx       = 22.0f;
    CarShadow.CornerRadiusPx = 11.0f;
    CarShadow.Gradient       = BoxGradientDirection::RadialCenter;
    CarShadow.PrimaryColor   = { 0.02f, 0.04f, 0.07f, 0.90f };
    CarShadow.SecondaryColor = { 0.04f, 0.10f, 0.18f, 0.0f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, CarShadow);

    for (float Side : { -1.0f, 1.0f })
    {
        PanelBoxParameters Tyre {};
        Tyre.CenterX           = CarCx + Side * 74.0f;
        Tyre.CenterY           = CarCy + 28.0f;
        Tyre.WidthPx           = 22.0f;
        Tyre.HeightPx          = 30.0f;
        Tyre.CornerRadiusPx    = 5.0f;
        Tyre.BorderThicknessPx = 1.4f;
        Tyre.PrimaryColor      = { 0.04f, 0.07f, 0.11f, 0.96f };
        Tyre.SecondaryColor    = HoloSoft;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Tyre);
    }

    // Main lower sculpted bumper & wide fender body shell
    PanelBoxParameters LowerBody {};
    LowerBody.CenterX           = CarCx;
    LowerBody.CenterY           = CarCy + 14.0f;
    LowerBody.WidthPx           = 172.0f;
    LowerBody.HeightPx          = 46.0f;
    LowerBody.CornerRadiusPx    = 14.0f;
    LowerBody.BorderThicknessPx = 1.8f;
    LowerBody.Gradient          = BoxGradientDirection::VerticalLinear;
    LowerBody.PrimaryColor      = { 0.07f, 0.16f, 0.28f, 0.94f };
    LowerBody.SecondaryColor    = HoloCyan;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, LowerBody);

    // Greenhouse roofline, A-pillars, hood power-dome creases, fender arches & side mirrors
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer, CarCx - 64.0f, CarCy - 8.0f, CarCx, CarCy - 46.0f, CarCx + 64.0f, CarCy - 8.0f, 1.6f, HoloCyan, HoloCyan);
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer, CarCx - 54.0f, CarCy - 8.0f, CarCx, CarCy - 36.0f, CarCx + 54.0f, CarCy - 8.0f, 1.1f, HoloSoft, HoloSoft);
    // Muscular front fender flares over the headlights
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer, CarCx - 86.0f, CarCy + 8.0f, CarCx - 74.0f, CarCy - 11.0f, CarCx - 44.0f, CarCy - 6.0f, 1.4f, HoloCyan, HoloSoft);
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer, CarCx + 44.0f, CarCy - 6.0f, CarCx + 74.0f, CarCy - 11.0f, CarCx + 86.0f, CarCy + 8.0f, 1.4f, HoloSoft, HoloCyan);
    // Hood power-dome lines converging to the hexagonal grille
    AppendStraightBar(OutBuffer, CarCx - 48.0f, CarCy - 7.0f, CarCx - 30.0f, CarCy + 5.0f, 1.2f, HoloSoft, 0.5f);
    AppendStraightBar(OutBuffer, CarCx + 48.0f, CarCy - 7.0f, CarCx + 30.0f, CarCy + 5.0f, 1.2f, HoloSoft, 0.5f);
    AppendStraightBar(OutBuffer, CarCx - 74.0f, CarCy - 6.0f, CarCx + 74.0f, CarCy - 6.0f, 1.4f, HoloCyan, 0.6f);

    // Side mirrors
    AppendStraightBar(OutBuffer, CarCx - 80.0f, CarCy - 13.0f, CarCx - 64.0f, CarCy - 10.0f, 4.0f, HoloCyan, 2.0f);
    AppendStraightBar(OutBuffer, CarCx + 64.0f, CarCy - 10.0f, CarCx + 80.0f, CarCy - 13.0f, 4.0f, HoloCyan, 2.0f);

    // Hexagonal Single-Frame 4-Slat Front Grille + Lower Side Air Intakes + Splitter
    PanelBoxParameters Grille {};
    Grille.CenterX           = CarCx;
    Grille.CenterY           = CarCy + 19.0f;
    Grille.WidthPx           = 68.0f;
    Grille.HeightPx          = 25.0f;
    Grille.CornerRadiusPx    = 6.0f;
    Grille.BorderThicknessPx = 1.6f;
    Grille.ChamferCorners    = true;
    Grille.PrimaryColor      = { 0.03f, 0.07f, 0.12f, 0.96f };
    Grille.SecondaryColor    = HoloCyan;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Grille);
    for (int Slat = -1; Slat <= 1; ++Slat)
    {
        const float Sy = CarCy + 19.0f + static_cast<float>(Slat) * 6.0f;
        AppendStraightBar(OutBuffer, CarCx - 28.0f, Sy, CarCx + 28.0f, Sy, 1.1f, HoloSoft, 0.4f);
    }
    for (float Side : { -1.0f, 1.0f })
    {
        PanelBoxParameters Intake {};
        Intake.CenterX           = CarCx + Side * 60.0f;
        Intake.CenterY           = CarCy + 24.0f;
        Intake.WidthPx           = 32.0f;
        Intake.HeightPx          = 13.0f;
        Intake.CornerRadiusPx    = 4.0f;
        Intake.BorderThicknessPx = 1.2f;
        Intake.ChamferCorners    = true;
        Intake.PrimaryColor      = { 0.03f, 0.06f, 0.10f, 0.92f };
        Intake.SecondaryColor    = HoloSoft;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Intake);
    }
    AppendStraightBar(OutBuffer, CarCx - 78.0f, CarCy + 36.0f, CarCx + 78.0f, CarCy + 36.0f, 1.8f, HoloCyan, 0.8f);

    // Blazing Xenon Headlight Projectors + Squinting DRL Eyebrows + Anamorphic Cyan Lens Flares
    for (float Side : { -1.0f, 1.0f })
    {
        const float Hx = CarCx + Side * 58.0f;
        const float Hy = CarCy + 8.0f;
        AppendStraightBar(OutBuffer, Hx - Side * 14.0f, Hy - 3.5f, Hx + Side * 16.0f, Hy - 6.0f, 1.8f, CyanElectric, 0.8f, 4.0f);
        AppendStraightBar(OutBuffer, Hx - 28.0f, Hy, Hx + 28.0f, Hy, 2.2f, { 0.24f, 0.88f, 1.0f, 0.85f }, 1.0f, 10.0f);
        PanelBoxParameters FlareCore {};
        FlareCore.CenterX        = Hx;
        FlareCore.CenterY        = Hy;
        FlareCore.WidthPx        = 20.0f;
        FlareCore.HeightPx       = 9.0f;
        FlareCore.CornerRadiusPx = 4.5f;
        FlareCore.HaloRadiusPx   = 16.0f;
        FlareCore.PrimaryColor   = { 0.96f, 0.99f, 1.00f, 1.0f };
        FlareCore.SecondaryColor = CyanElectric;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, FlareCore);
    }

    // Bottom glowing ISO automotive telltale strip
    {
        struct ClusterLamp { uint8_t Kind; float Sub; RgbaColor Col; float Glow; };
        const ClusterLamp Lamps[8] = {
            {  0u, 2.0f, { 0.98f, 0.24f, 0.20f, 0.92f }, 0.62f }, // (!) Brake
            {  3u, 0.0f, { 0.98f, 0.24f, 0.20f, 0.88f }, 0.52f }, // Battery
            {  5u, 0.0f, { 1.00f, 0.64f, 0.12f, 0.92f }, 0.58f }, // Oil
            {  6u, 0.0f, { 0.98f, 0.24f, 0.20f, 0.96f }, 0.85f }, // Coolant
            {  0u, 0.0f, { 1.00f, 0.64f, 0.12f, 0.96f }, 0.85f }, // (ABS)
            { 11u, 1.0f, { 1.00f, 0.64f, 0.12f, 0.90f }, 0.58f }, // ESC
            { 22u, 0.0f, { 0.18f, 0.88f, 0.34f, 0.96f }, 0.78f }, // Lane Keep
            { 14u, 0.0f, { 0.20f, 0.62f, 1.00f, 0.96f }, 0.78f }, // High-Beam
        };
        for (int TIdx = 0; TIdx < 8; ++TIdx)
        {
            const float Tx = 416.0f + static_cast<float>(TIdx) * 64.0f;
            ModularGaugeComponents::AppendComplicationMotif(
                OutBuffer, 28u, Tx, 444.0f, 32.0f, 32.0f,
                Lamps[TIdx].Col, Lamps[TIdx].Col, 0.0f, Lamps[TIdx].Glow, static_cast<float>(Lamps[TIdx].Kind), Lamps[TIdx].Sub);
            if (TIdx == 4)
            {
                ModularGaugeComponents::AppendCharacterRun(
                    OutBuffer, Typeface, "ABS", Tx, 444.5f, 6.2f, Lamps[TIdx].Col, TextHorizontalAlign::Center, 0.4f);
            }
        }
    }
}

} // namespace Frontier::Components::Instrumentation
