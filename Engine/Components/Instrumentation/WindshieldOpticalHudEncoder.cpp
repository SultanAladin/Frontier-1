/*============================================================================================================================================
                                                  WINDSHIELDOPTICALHUDENCODER.CPP
============================================================================================================================================*/
// 🧩 Collimated Windshield Optical HUD layout: progressive shift-light chevrons, rolling speed, gear, pitch/G ladder & AR turn navigation

#include "Engine/Components/Instrumentation/WindshieldOpticalHudEncoder.h"
#include "Engine/Components/Instrumentation/ModularGaugeComponents.h"

#include <algorithm>
#include <cmath>
#include <cstdio>

namespace Frontier::Components::Instrumentation
{

void WindshieldOpticalHudEncoder::Initialize() noexcept
{
    SmoothedSpeedKph_ = {};
    SmoothedRpm_      = {};
    SmoothedPitchDeg_ = {};
    SmoothedRollDeg_  = {};
    SmoothedLatG_     = {};
    SmoothedLongG_    = {};
}

void WindshieldOpticalHudEncoder::EncodeSurface(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration)
{
    OutBuffer.ResetEntries();
    if (!Configuration.WindshieldHudEnabled)
    {
        return;
    }

    const float WidthF  = static_cast<float>(OutBuffer.QueryWidthPx());
    const float HeightF = static_cast<float>(OutBuffer.QueryHeightPx());
    const float Dt      = std::clamp(Reading.DeltaSeconds, 1.0f / 240.0f, 0.05f);

    const float SpeedKph = SmoothedSpeedKph_.AdvanceMotion(Reading.SpeedKph, 22.0f, 0.92f, Dt);
    const float Rpm      = SmoothedRpm_.AdvanceMotion(Reading.EngineRpm, 28.0f, 0.86f, Dt);
    const float PitchDeg = SmoothedPitchDeg_.AdvanceMotion(Reading.ChassisPitchDegrees, 16.0f, 0.90f, Dt);
    const float RollDeg  = SmoothedRollDeg_.AdvanceMotion(Reading.ChassisRollDegrees, 16.0f, 0.90f, Dt);
    const float LatG     = SmoothedLatG_.AdvanceMotion(Reading.LateralG, 18.0f, 0.88f, Dt);
    const float LongG    = SmoothedLongG_.AdvanceMotion(Reading.LongitudinalG, 18.0f, 0.88f, Dt);

    const float ElevShiftPx = (Configuration.HudElevationOffset01 - 0.5f) * -56.0f;
    const float AlphaGain   = std::clamp(0.45f + 0.55f * Configuration.HudBrightness01, 0.25f, 1.0f);

    const RgbaColor CyanOptical   { 0.24f, 0.94f, 1.00f, 0.96f * AlphaGain };
    const RgbaColor MintOptical   { 0.30f, 0.98f, 0.68f, 0.95f * AlphaGain };
    const RgbaColor AmberOptical  { 1.00f, 0.76f, 0.22f, 0.96f * AlphaGain };
    const RgbaColor RedOptical    { 1.00f, 0.26f, 0.28f, 0.98f * AlphaGain };
    const RgbaColor FaintOptical  { 0.22f, 0.82f, 0.95f, 0.34f * AlphaGain };

    // 1. Subtle collimated optical horizon frame brackets
    ModularGaugeComponents::AppendChevronSignal(
        OutBuffer, 64.0f, HeightF * 0.52f + ElevShiftPx, 86.0f, 2.0f, -18.0f, 0.0f, 5.0f, FaintOptical);
    ModularGaugeComponents::AppendChevronSignal(
        OutBuffer, WidthF - 64.0f, HeightF * 0.52f + ElevShiftPx, 86.0f, 2.0f, -18.0f, 3.14159265f, 5.0f, FaintOptical);

    // 2. Top Converging Dual-Side Progressive Shift-Light Chevron Strip (6 pairs converging toward center)
    const float RpmFrac       = std::clamp(Rpm / std::max(1000.0f, Reading.MaximumRpm), 0.0f, 1.0f);
    const float RedlineFrac   = std::clamp(Reading.RedlineRpm / std::max(1000.0f, Reading.MaximumRpm), 0.5f, 0.98f);
    const bool  ShiftStrobeOn = (Rpm >= Reading.RedlineRpm) &&
                                (std::sin(static_cast<float>(Reading.ElapsedSeconds) * 34.0f) > -0.15f);

    constexpr int PairCount = 6;
    for (int PairIdx = 0; PairIdx < PairCount; ++PairIdx)
    {
        const float Threshold = 0.36f + (static_cast<float>(PairIdx) / static_cast<float>(PairCount - 1)) * (RedlineFrac - 0.34f);
        const bool  Active    = (RpmFrac >= Threshold);
        RgbaColor   SegColor  = (PairIdx < 2) ? MintOptical : ((PairIdx < 4) ? AmberOptical : RedOptical);
        if (ShiftStrobeOn)
        {
            SegColor = RedOptical;
        }
        else if (!Active)
        {
            SegColor = { 0.18f, 0.54f, 0.66f, 0.18f * AlphaGain };
        }

        const float OffsetFromCenter = 248.0f - static_cast<float>(PairIdx) * 38.0f;
        const float TopY             = 56.0f + ElevShiftPx;
        const float HaloPx           = Active ? 8.0f : 0.0f;
        ModularGaugeComponents::AppendChevronSignal(
            OutBuffer, WidthF * 0.5f - OffsetFromCenter, TopY, 13.0f, 2.8f, 7.5f, 0.0f, HaloPx, SegColor);
        ModularGaugeComponents::AppendChevronSignal(
            OutBuffer, WidthF * 0.5f + OffsetFromCenter, TopY, 13.0f, 2.8f, 7.5f, 3.14159265f, HaloPx, SegColor);
    }

    // Continuous swept thin optical RPM arc beneath shift chevrons
    RadialArcParameters HudRpmTrack {};
    HudRpmTrack.CenterX       = WidthF * 0.5f;
    HudRpmTrack.CenterY       = 510.0f + ElevShiftPx;
    HudRpmTrack.InnerRadiusPx = 414.0f;
    HudRpmTrack.OuterRadiusPx = 420.0f;
    HudRpmTrack.StartAngleRad = -1.96f;
    HudRpmTrack.SweepAngleRad = 0.78f;
    HudRpmTrack.StartColor    = { 0.14f, 0.52f, 0.64f, 0.24f * AlphaGain };
    HudRpmTrack.EndColor      = { 0.14f, 0.52f, 0.64f, 0.24f * AlphaGain };
    ModularGaugeComponents::AppendRadialArc(OutBuffer, HudRpmTrack);

    RadialArcParameters HudRpmFill = HudRpmTrack;
    HudRpmFill.OuterRadiusPx = 422.0f;
    HudRpmFill.SweepAngleRad = std::max(0.01f, 0.78f * RpmFrac);
    HudRpmFill.HaloRadiusPx  = 7.0f;
    HudRpmFill.StartColor    = CyanOptical;
    HudRpmFill.EndColor      = (RpmFrac >= RedlineFrac) ? RedOptical : MintOptical;
    ModularGaugeComponents::AppendRadialArc(OutBuffer, HudRpmFill);

    // 3. Center Collimated Speed Readout + Gear Capsule + ADAS Lead-Vehicle Horizon Ladder
    const float CenterX = WidthF * 0.5f;
    const float MainY   = 252.0f + ElevShiftPx;

    ModularGaugeComponents::AppendRollingSpeedReadout(
        OutBuffer, Typeface, SpeedKph, CenterX - 36.0f, MainY, 84.0f, CyanOptical, 0.42f, CyanOptical);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "KM/H", CenterX - 36.0f, MainY + 62.0f, 16.0f,
        MintOptical, TextHorizontalAlign::Center, 2.2f, 0.0f, 0.25f, MintOptical);

    // Gear badge right of speed
    PanelBoxParameters GearBox {};
    GearBox.CenterX           = CenterX + 118.0f;
    GearBox.CenterY           = MainY - 4.0f;
    GearBox.WidthPx           = 74.0f;
    GearBox.HeightPx          = 88.0f;
    GearBox.CornerRadiusPx    = 14.0f;
    GearBox.BorderThicknessPx = 2.2f;
    GearBox.HaloRadiusPx      = ShiftStrobeOn ? 11.0f : 5.0f;
    GearBox.PrimaryColor      = { 0.04f, 0.16f, 0.22f, 0.36f * AlphaGain };
    GearBox.SecondaryColor    = ShiftStrobeOn ? RedOptical : CyanOptical;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, GearBox);

    char GearText[8] {};
    if (Reading.ActiveGear < 0)
    {
        std::snprintf(GearText, sizeof(GearText), "R");
    }
    else if (Reading.ActiveGear == 0)
    {
        std::snprintf(GearText, sizeof(GearText), "N");
    }
    else
    {
        std::snprintf(GearText, sizeof(GearText), "%d", std::clamp(Reading.ActiveGear, 1, 99));
    }
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, GearText, GearBox.CenterX, GearBox.CenterY - 6.0f, 52.0f,
        ShiftStrobeOn ? RedOptical : RgbaColor{ 0.94f, 1.0f, 1.0f, AlphaGain },
        TextHorizontalAlign::Center, 0.0f, 0.03f, 0.35f, CyanOptical);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "GEAR", GearBox.CenterX, GearBox.CenterY + 31.0f, 11.5f,
        CyanOptical, TextHorizontalAlign::Center, 1.4f);

    // Digital RPM + Boost strip below speed
    char RpmLine[48] {};
    std::snprintf(RpmLine, sizeof(RpmLine), "%4.0f RPM   %+0.2f BAR", Rpm, Reading.TurboBoostBar);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, RpmLine, CenterX + 18.0f, MainY + 102.0f, 15.0f,
        { 0.72f, 0.96f, 1.0f, 0.88f * AlphaGain }, TextHorizontalAlign::Center, 1.4f);

    // 4. Left Zone: AR Turn-by-Turn Navigation Vector + Distance Countdown + Posted Speed Limit Ring
    const float NavX = 196.0f;
    const float NavY = 236.0f + ElevShiftPx;
    const float TurnDirSign = (Reading.Navigation.TurnAngleDegrees >= 0.0f) ? 1.0f : -1.0f;

    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer,
        NavX - 28.0f * TurnDirSign, NavY + 34.0f,
        NavX - 28.0f * TurnDirSign, NavY - 18.0f,
        NavX + 30.0f * TurnDirSign, NavY - 26.0f,
        4.2f, CyanOptical, MintOptical);

    ModularGaugeComponents::AppendChevronSignal(
        OutBuffer,
        NavX + 32.0f * TurnDirSign, NavY - 26.0f,
        15.0f, 3.4f, 8.0f,
        (TurnDirSign > 0.0f) ? -0.15f : 3.29f,
        6.0f, MintOptical);

    char TurnDistBuf[32] {};
    std::snprintf(TurnDistBuf, sizeof(TurnDistBuf), "%3.0f M", std::max(0.0f, Reading.Navigation.DistanceToTurnMeters));
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, TurnDistBuf, NavX, NavY + 64.0f, 24.0f,
        { 0.92f, 1.0f, 0.98f, AlphaGain }, TextHorizontalAlign::Center, 1.2f, 0.02f, 0.30f, MintOptical);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, Reading.Navigation.NextStreetLabel, NavX, NavY + 94.0f, 12.5f,
        CyanOptical, TextHorizontalAlign::Center, 1.0f);

    // Speed-limit optical sign ring
    RadialArcParameters LimitRing {};
    LimitRing.CenterX       = 134.0f;
    LimitRing.CenterY       = 396.0f + ElevShiftPx;
    LimitRing.InnerRadiusPx = 28.0f;
    LimitRing.OuterRadiusPx = 34.0f;
    LimitRing.StartAngleRad = 0.0f;
    LimitRing.SweepAngleRad = 6.2830f;
    LimitRing.HaloRadiusPx  = (SpeedKph > static_cast<float>(Reading.Navigation.SpeedLimitKph) + 3.0f) ? 8.0f : 3.0f;
    LimitRing.StartColor    = RedOptical;
    LimitRing.EndColor      = RedOptical;
    ModularGaugeComponents::AppendRadialArc(OutBuffer, LimitRing);

    char LimitBuf[16] {};
    std::snprintf(LimitBuf, sizeof(LimitBuf), "%u", Reading.Navigation.SpeedLimitKph);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, LimitBuf, LimitRing.CenterX, LimitRing.CenterY, 20.0f,
        { 0.98f, 1.0f, 1.0f, AlphaGain }, TextHorizontalAlign::Center, 0.6f);

    // 5. Right Zone: Collimated G-Force Reticle & Pitch/Roll Horizon Bar
    const float RetX = WidthF - 186.0f;
    const float RetY = 250.0f + ElevShiftPx;
    const float DotX = std::clamp(LatG * 32.0f, -46.0f, 46.0f);
    const float DotY = std::clamp(-LongG * 32.0f, -46.0f, 46.0f);

    ModularGaugeComponents::AppendCollimatedReticle(
        OutBuffer, RetX, RetY, 54.0f, 1.4f, DotX, DotY, 6.0f, FaintOptical, MintOptical);

    // Artificial roll/pitch attitude wing bar
    PanelBoxParameters HorizonBar {};
    HorizonBar.CenterX        = RetX;
    HorizonBar.CenterY        = RetY + std::clamp(PitchDeg * 3.0f, -24.0f, 24.0f);
    HorizonBar.WidthPx        = 92.0f;
    HorizonBar.HeightPx       = 2.5f;
    HorizonBar.CornerRadiusPx = 1.2f;
    HorizonBar.RotationRadians= RollDeg * (3.14159265f / 180.0f);
    HorizonBar.PrimaryColor   = CyanOptical;
    HorizonBar.SecondaryColor = CyanOptical;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, HorizonBar);

    char GReadout[32] {};
    std::snprintf(GReadout, sizeof(GReadout), "%0.2f G", std::hypot(LatG, LongG));
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, GReadout, RetX, RetY + 76.0f, 16.0f,
        CyanOptical, TextHorizontalAlign::Center, 1.1f);

    char HeadwayBuf[32] {};
    std::snprintf(HeadwayBuf, sizeof(HeadwayBuf), "ADAS %2.0fM", Reading.Navigation.LeadVehicleMeters);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, HeadwayBuf, RetX, RetY + 100.0f, 12.5f,
        MintOptical, TextHorizontalAlign::Center, 1.1f);
}

} // namespace Frontier::Components::Instrumentation
