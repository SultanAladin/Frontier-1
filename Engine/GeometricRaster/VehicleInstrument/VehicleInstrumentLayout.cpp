/*========================================================================================================================================
                                                     VEHICLEINSTRUMENTLAYOUT.CPP
========================================================================================================================================*/
// 🧩 Implementation of animated Windshield HUD, 3-Theme Instrument Cluster, and 4-Page Interactive HMI Tablet layouts

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/GeometricRaster/VehicleInstrument/VehicleInstrumentLayout.h"

#include "Engine/Constants/MathConstants.h"
#include "Engine/Mathematics/CoordinateSpace.h"

#include <algorithm>
#include <cmath>
#include <cstdio>

namespace Frontier::GeometricRaster::VehicleInstrument
{

namespace
{

constexpr RgbaColor kCyanElectric   { 0.16f, 0.89f, 1.00f, 1.00f };
constexpr RgbaColor kEmeraldActive  { 0.18f, 0.92f, 0.56f, 1.00f };
constexpr RgbaColor kAmberWarning   { 1.00f, 0.70f, 0.18f, 1.00f };
constexpr RgbaColor kCrimsonRedline { 1.00f, 0.22f, 0.34f, 1.00f };
constexpr RgbaColor kCobaltAccent   { 0.24f, 0.56f, 1.00f, 1.00f };
constexpr RgbaColor kAlabasterInk   { 0.95f, 0.97f, 1.00f, 1.00f };
constexpr RgbaColor kMutedSlateInk  { 0.58f, 0.68f, 0.82f, 0.92f };

void FormatGearText(int32_t Gear, bool AutoTrans, char (&OutBuffer)[16]) noexcept
{
    if (Gear < 0)
    {
        std::snprintf(OutBuffer, sizeof(OutBuffer), "R");
    }
    else if (Gear == 0)
    {
        std::snprintf(OutBuffer, sizeof(OutBuffer), "N");
    }
    else
    {
        std::snprintf(OutBuffer, sizeof(OutBuffer), "%c%d", AutoTrans ? 'D' : 'M', std::clamp(Gear, 1, 9));
    }
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                    LIFECYCLE & QUERIES
//------------------------------------------------------------------------------------------------------------------------

VehicleInstrumentLayout::VehicleInstrumentLayout()
{
    RpmSpring.ω      = 26.0f;
    RpmSpring.ζ      = 0.78f; // Slight sporty tachometer needle liveliness
    SpeedSpring.ω    = 18.0f;
    SpeedSpring.ζ    = 0.92f;
    ThrottleSpring.ω = 30.0f;
    ThrottleSpring.ζ = 0.88f;
    BrakeSpring.ω    = 30.0f;
    BrakeSpring.ζ    = 0.88f;
    SteerSpring.ω    = 24.0f;
    SteerSpring.ζ    = 0.86f;
    ActiveHmiRegions.reserve(16u);
}

void VehicleInstrumentLayout::ResetAnimationIntegrators() noexcept
{
    RpmSpring.Seeded      = false;
    SpeedSpring.Seeded    = false;
    ThrottleSpring.Seeded = false;
    BrakeSpring.Seeded    = false;
    SteerSpring.Seeded    = false;
    PeakRpmNorm01         = 0.0f;
    PeakGForce            = 0.0f;
}

const char* VehicleInstrumentLayout::DescribeClusterTheme(ClusterVisualTheme Theme) noexcept
{
    switch (Theme)
    {
        case ClusterVisualTheme::TwinDialGt:       return "GT TWIN DIAL";
        case ClusterVisualTheme::MotorsportRibbon: return "GT3 SHIFT BAR";
        case ClusterVisualTheme::MinimalistHalo:   return "HALO PULSE";
        default:                                   return "GT TWIN DIAL";
    }
}

const char* VehicleInstrumentLayout::DescribeRenderEngineShort(WorldRenderEngine Engine) noexcept
{
    switch (Engine)
    {
        case WorldRenderEngine::MatCap:                 return "MATCAP";
        case WorldRenderEngine::OpenPbrDirect:          return "OPENPBR";
        case WorldRenderEngine::SurfelGi:               return "SURFEL GI";
        case WorldRenderEngine::RealTimeGiHighEnd:      return "CWBVH8 GI";
        case WorldRenderEngine::PathTracerGameRealtime:     return "PATHTRACE";
        case WorldRenderEngine::PathTracerSceneFinalRender: return "REF PT";
        default:                                        return "SURFEL GI";
    }
}

void VehicleInstrumentLayout::RegisterHmiHitRegion(
    HmiControlOrdinal Control,
    float             MinXMm,
    float             MinYMm,
    float             MaxXMm,
    float             MaxYMm)
{
    ActiveHmiRegions.push_back({ Control, MinXMm, MinYMm, MaxXMm, MaxYMm });
}

//------------------------------------------------------------------------------------------------------------------------
//                                             ANIMATION & QUAD ASSEMBLY ENTRY
//------------------------------------------------------------------------------------------------------------------------

void VehicleInstrumentLayout::AdvanceAndConstructQuads(
    float                                                             Δt,
    const VehicleTelemetryReading&                                    Telemetry,
    const VehicleUiInteractionConfiguration&                          Interaction,
    const std::array<InstrumentSurfacePlane, kMaxInstrumentSurfaces>& Surfaces,
    const CharacterDistanceSheet&                                     FontSheet,
    std::vector<GpuInstrumentQuad64>&                                 OutQuads)
{
    OutQuads.clear();
    if (!FontSheet.QueryReady())
    {
        return;
    }

    const float SafeDt = std::clamp(Δt, 0.0f, 0.1f);
    ElapsedSeconds += static_cast<double>(SafeDt);

    const float MaxRpm     = std::max(3000.0f, Telemetry.RedlineRpm);
    const float TargetRpmN = std::clamp(Telemetry.EngineRpm / MaxRpm, 0.0f, 1.0f);
    const float SmoothRpmN = std::clamp(RpmSpring.Advance(TargetRpmN, SafeDt), 0.0f, 1.03f);
    (void)SpeedSpring.Advance(std::max(0.0f, Telemetry.SpeedKph), SafeDt);
    (void)ThrottleSpring.Advance(std::clamp(Telemetry.ThrottleNormalized, 0.0f, 1.0f), SafeDt);
    (void)BrakeSpring.Advance(std::clamp(Telemetry.BrakeNormalized, 0.0f, 1.0f), SafeDt);
    (void)SteerSpring.Advance(std::clamp(Telemetry.SteeringNormalized, -1.0f, 1.0f), SafeDt);

    if (SmoothRpmN >= PeakRpmNorm01)
    {
        PeakRpmNorm01 = SmoothRpmN;
    }
    else
    {
        PeakRpmNorm01 = std::max(SmoothRpmN, PeakRpmNorm01 - 0.22f * SafeDt);
    }

    const float InstantG = std::hypot(Telemetry.LateralAccelerationG, Telemetry.LongitudinalAccelG);
    PeakGForce = std::max(InstantG, std::max(0.0f, PeakGForce - 0.12f * SafeDt));

    VehicleTelemetryReading AnimatedTel = Telemetry;
    AnimatedTel.EngineRpm          = SmoothRpmN * MaxRpm;
    AnimatedTel.SpeedKph           = std::max(0.0f, SpeedSpring.Position);
    AnimatedTel.ThrottleNormalized = std::clamp(ThrottleSpring.Position, 0.0f, 1.0f);
    AnimatedTel.BrakeNormalized    = std::clamp(BrakeSpring.Position, 0.0f, 1.0f);
    AnimatedTel.SteeringNormalized = std::clamp(SteerSpring.Position, -1.0f, 1.0f);

    // ① Surface 1: Dashboard Instrument Cluster (3D world plane)
    if (Surfaces[static_cast<std::size_t>(InstrumentSurfaceOrdinal::InstrumentCluster)].SurfaceActive)
    {
        const auto& Plane = Surfaces[static_cast<std::size_t>(InstrumentSurfaceOrdinal::InstrumentCluster)];
        InstrumentSurfaceCanvas ClusterCanvas(
            OutQuads,
            FontSheet,
            InstrumentSurfaceOrdinal::InstrumentCluster,
            Plane.WidthMeters * 1000.0f,
            Plane.HeightMeters * 1000.0f,
            InstrumentBlendMode::PremultipliedAlpha);
        ConstructInstrumentClusterSurface(ClusterCanvas, AnimatedTel, Interaction);
    }

    // ② Surface 2: Interactive Center-Console HMI Tablet (3D world plane)
    ActiveHmiRegions.clear();
    if (Surfaces[static_cast<std::size_t>(InstrumentSurfaceOrdinal::HmiTablet)].SurfaceActive)
    {
        const auto& Plane = Surfaces[static_cast<std::size_t>(InstrumentSurfaceOrdinal::HmiTablet)];
        InstrumentSurfaceCanvas HmiCanvas(
            OutQuads,
            FontSheet,
            InstrumentSurfaceOrdinal::HmiTablet,
            Plane.WidthMeters * 1000.0f,
            Plane.HeightMeters * 1000.0f,
            InstrumentBlendMode::PremultipliedAlpha);
        ConstructHmiTabletSurface(HmiCanvas, AnimatedTel, Interaction);
    }

    // ③ Surface 0: Collimated Optical Windshield HUD (3D world plane on windshield glass)
    if (Surfaces[static_cast<std::size_t>(InstrumentSurfaceOrdinal::WindshieldHud)].SurfaceActive &&
        Interaction.WindshieldHudEnabled)
    {
        const auto& Plane = Surfaces[static_cast<std::size_t>(InstrumentSurfaceOrdinal::WindshieldHud)];
        InstrumentSurfaceCanvas HudCanvas(
            OutQuads,
            FontSheet,
            InstrumentSurfaceOrdinal::WindshieldHud,
            Plane.WidthMeters * 1000.0f,
            Plane.HeightMeters * 1000.0f,
            InstrumentBlendMode::AdditiveOptical);
        ConstructWindshieldHudSurface(HudCanvas, AnimatedTel, Interaction);
    }

    // ④ Surface 3: Optional 2D Viewport Telemetry Overlay (for exterior Chase / Drift views)
    if (Surfaces[static_cast<std::size_t>(InstrumentSurfaceOrdinal::ViewportHud)].SurfaceActive &&
        Interaction.ViewportHudEnabled)
    {
        const auto& Plane = Surfaces[static_cast<std::size_t>(InstrumentSurfaceOrdinal::ViewportHud)];
        InstrumentSurfaceCanvas OverlayCanvas(
            OutQuads,
            FontSheet,
            InstrumentSurfaceOrdinal::ViewportHud,
            Plane.WidthMeters * 1000.0f,
            Plane.HeightMeters * 1000.0f,
            InstrumentBlendMode::PremultipliedAlpha);
        ConstructViewportCornerHud(OverlayCanvas, AnimatedTel, Interaction);
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                        ① WINDSHIELD OPTICAL HEAD-UP DISPLAY
//------------------------------------------------------------------------------------------------------------------------

void VehicleInstrumentLayout::ConstructWindshieldHudSurface(
    InstrumentSurfaceCanvas&                 Canvas,
    const VehicleTelemetryReading&           Telemetry,
    const VehicleUiInteractionConfiguration& /*Interaction*/)
{
    const float W = Canvas.WidthMm();  // ~380 mm
    const float H = Canvas.HeightMm(); // ~160 mm
    const float MaxRpm  = std::max(3000.0f, Telemetry.RedlineRpm);
    const float RpmNorm = std::clamp(Telemetry.EngineRpm / MaxRpm, 0.0f, 1.0f);
    const bool  ShiftFlash = (RpmNorm > 0.88f) && (std::sin(ElapsedSeconds * 22.0) > -0.2);

    // Subtle collimated optical framing brackets
    const RgbaColor BracketCol = kCyanElectric.ScaleOpacity(0.52f);
    Canvas.ConstructTaperedCapsule(14.0f, H - 14.0f, 52.0f, H - 14.0f, 0.55f, 0.55f, BracketCol, BracketCol, 1.5f, 0.30f, InstrumentBlendMode::AdditiveOptical);
    Canvas.ConstructTaperedCapsule(14.0f, H - 14.0f, 14.0f, H - 36.0f, 0.55f, 0.55f, BracketCol, BracketCol, 1.5f, 0.30f, InstrumentBlendMode::AdditiveOptical);
    Canvas.ConstructTaperedCapsule(W - 52.0f, H - 14.0f, W - 14.0f, H - 14.0f, 0.55f, 0.55f, BracketCol, BracketCol, 1.5f, 0.30f, InstrumentBlendMode::AdditiveOptical);
    Canvas.ConstructTaperedCapsule(W - 14.0f, H - 14.0f, W - 14.0f, H - 36.0f, 0.55f, 0.55f, BracketCol, BracketCol, 1.5f, 0.30f, InstrumentBlendMode::AdditiveOptical);

    // Top Optical Motorsport RPM Shift Ribbon + Peak Hold
    Canvas.ConstructSegmentedRibbon(
        64.0f,
        H - 24.0f,
        W - 64.0f,
        H - 13.0f,
        24u,
        2.1f,
        0.24f,
        RpmNorm,
        PeakRpmNorm01,
        kCyanElectric,
        ShiftFlash ? kCrimsonRedline : kAmberWarning,
        InstrumentBlendMode::AdditiveOptical);

    // Left Optical Block: Giant Digital Speed + Gear Indicator
    char SpeedStr[16] {};
    std::snprintf(SpeedStr, sizeof(SpeedStr), "%03.0f", Telemetry.SpeedKph);
    TextRunSpecification SpeedSpec {};
    SpeedSpec.Typeface    = InstrumentTypefaceSlot::DisplayBold;
    SpeedSpec.Alignment   = HorizontalTextAlignment::Left;
    SpeedSpec.CapHeightMm = 28.0f;
    SpeedSpec.TrackingEm  = 0.02f;
    SpeedSpec.HaloWidthPx = 2.4f;
    SpeedSpec.HaloOpacity = 0.45f;
    SpeedSpec.InkColor    = { 0.88f, 0.99f, 1.00f, 0.98f };
    SpeedSpec.HaloColor   = kCyanElectric.ScaleOpacity(0.55f);
    SpeedSpec.BlendMode   = InstrumentBlendMode::AdditiveOptical;
    Canvas.ConstructTextRun(24.0f, 44.0f, SpeedStr, SpeedSpec);

    TextRunSpecification UnitSpec = SpeedSpec;
    UnitSpec.Typeface    = InstrumentTypefaceSlot::UiSemiBold;
    UnitSpec.CapHeightMm = 6.8f;
    UnitSpec.TrackingEm  = 0.08f;
    UnitSpec.InkColor    = kCyanElectric;
    Canvas.ConstructTextRun(26.0f, 31.0f, "KM/H", UnitSpec);

    char GearStr[16] {};
    FormatGearText(Telemetry.ActiveGear, Telemetry.AutomaticTransmission, GearStr);
    Canvas.ConstructStatusSign(
        104.0f,
        42.0f,
        138.0f,
        74.0f,
        GearStr,
        ShiftFlash ? kCrimsonRedline : kEmeraldActive,
        true,
        InstrumentBlendMode::AdditiveOptical);

    char RpmHudStr[32] {};
    std::snprintf(RpmHudStr, sizeof(RpmHudStr), "%.0f RPM", Telemetry.EngineRpm);
    UnitSpec.Typeface    = InstrumentTypefaceSlot::TabularMono;
    UnitSpec.CapHeightMm = 6.4f;
    UnitSpec.InkColor    = ShiftFlash ? kCrimsonRedline : RgbaColor{ 0.72f, 0.96f, 1.00f, 0.92f };
    Canvas.ConstructTextRun(26.0f, 16.0f, RpmHudStr, UnitSpec);

    // Center Optical Block: Collimated Pitch/Roll Horizon Ladder
    Canvas.ConstructHorizonPitchLadder(
        0.52f * W,
        0.46f * H,
        82.0f,
        54.0f,
        Telemetry.PitchDegrees,
        Telemetry.RollDegrees,
        kCyanElectric.ScaleOpacity(0.88f),
        InstrumentBlendMode::AdditiveOptical);

    // Right Optical Block: AR Turn-by-Turn Navigation Guidance + Stability Signs
    const float TurnRad = -Telemetry.NavigationTurnDegrees * Constants::DegToRadFloat * 0.55f;
    Canvas.ConstructVectorSymbol(
        VectorSymbolOrdinal::NavigationChevron,
        W - 56.0f,
        86.0f,
        18.0f,
        TurnRad,
        2.4f,
        kEmeraldActive,
        kCyanElectric,
        2.6f,
        0.42f,
        InstrumentBlendMode::AdditiveOptical);

    char NavDistStr[32] {};
    std::snprintf(NavDistStr, sizeof(NavDistStr), "%.0f M", Telemetry.NavigationDistanceM);
    UnitSpec.Alignment   = HorizontalTextAlignment::Center;
    UnitSpec.Typeface    = InstrumentTypefaceSlot::DisplayBold;
    UnitSpec.CapHeightMm = 8.4f;
    UnitSpec.InkColor    = kEmeraldActive;
    Canvas.ConstructTextRun(W - 56.0f, 50.0f, NavDistStr, UnitSpec);

    Canvas.ConstructStatusSign(
        W - 96.0f,
        18.0f,
        W - 58.0f,
        34.0f,
        Telemetry.TractionAssistEnabled ? "TCS" : "DRIFT",
        Telemetry.TractionAssistEnabled ? kCyanElectric : kAmberWarning,
        true,
        InstrumentBlendMode::AdditiveOptical);

    Canvas.ConstructStatusSign(
        W - 54.0f,
        18.0f,
        W - 18.0f,
        34.0f,
        "ABS",
        kAmberWarning,
        Telemetry.AbsIntervening,
        InstrumentBlendMode::AdditiveOptical);
}

//------------------------------------------------------------------------------------------------------------------------
//                                      ② ANIMATED DASHBOARD INSTRUMENT CLUSTER
//------------------------------------------------------------------------------------------------------------------------

void VehicleInstrumentLayout::ConstructInstrumentClusterSurface(
    InstrumentSurfaceCanvas&                 Canvas,
    const VehicleTelemetryReading&           Telemetry,
    const VehicleUiInteractionConfiguration& Interaction)
{
    const float W = Canvas.WidthMm();  // ~360 mm
    const float H = Canvas.HeightMm(); // ~135 mm

    // Deep anti-glare automotive OLED chassis background
    PanelStyleSpecification Chassis {};
    Chassis.FillColor           = { 0.022f, 0.030f, 0.048f, 0.98f };
    Chassis.SecondaryColor      = { 0.14f, 0.36f, 0.58f, 0.90f };
    Chassis.CornerRadiusMm      = 8.5f;
    Chassis.BorderThicknessMm   = 1.10f;
    Chassis.TopSheenStrength    = 0.16f;
    Chassis.MicroGridPitchMm    = 12.0f;
    Chassis.MicroGridOpacity    = 0.12f;
    Canvas.ConstructRoundedPanel(1.5f, 1.5f, W - 1.5f, H - 1.5f, Chassis);

    const float MaxRpm      = std::max(3000.0f, Telemetry.RedlineRpm);
    const float RpmNorm01   = std::clamp(Telemetry.EngineRpm / MaxRpm, 0.0f, 1.0f);
    const float SpeedNorm01 = std::clamp(Telemetry.SpeedKph / 300.0f, 0.0f, 1.0f);

    char GearStr[16] {};
    FormatGearText(Telemetry.ActiveGear, Telemetry.AutomaticTransmission, GearStr);

    switch (Interaction.ActiveClusterTheme)
    {
        case ClusterVisualTheme::MotorsportRibbon:
            ConstructClusterMotorsportRibbon(Canvas, Telemetry, RpmNorm01, GearStr);
            break;
        case ClusterVisualTheme::MinimalistHalo:
            ConstructClusterMinimalistHalo(Canvas, Telemetry, RpmNorm01, SpeedNorm01, GearStr);
            break;
        case ClusterVisualTheme::TwinDialGt:
        default:
            ConstructClusterTwinDialGt(Canvas, Telemetry, RpmNorm01, SpeedNorm01, GearStr);
            break;
    }
}

void VehicleInstrumentLayout::ConstructClusterTwinDialGt(
    InstrumentSurfaceCanvas&       Canvas,
    const VehicleTelemetryReading& Telemetry,
    float                          RpmNorm01,
    float                          SpeedNorm01,
    const char*                    GearString)
{
    const float W = Canvas.WidthMm();
    const float H = Canvas.HeightMm();

    const float LeftX     = 76.0f;
    const float RightX    = W - 76.0f;
    const float DialY     = 65.0f;
    const float DialRad   = 51.0f;
    const float StartAng  = 215.0f * Constants::DegToRadFloat;
    const float FullSweep = -250.0f * Constants::DegToRadFloat;

    // --- Left Dial: Animated GT Tachometer (0..8 x1000 RPM) ---
    {
        RadialArcSpecification Bezel {};
        Bezel.CenterXMm     = LeftX;
        Bezel.CenterYMm     = DialY;
        Bezel.MeanRadiusMm  = DialRad + 3.0f;
        Bezel.ThicknessMm   = 1.4f;
        Bezel.StartAngleRad = 0.0f;
        Bezel.SweepAngleRad = Constants::TauFloat;
        Bezel.StartColor    = { 0.16f, 0.28f, 0.44f, 0.85f };
        Bezel.EndColor      = { 0.16f, 0.28f, 0.44f, 0.85f };
        Bezel.GlowRadiusMm  = 0.0f;
        Canvas.ConstructRadialArc(Bezel);

        // Redline sector band (82%..100%)
        RadialArcSpecification RedZone {};
        RedZone.CenterXMm     = LeftX;
        RedZone.CenterYMm     = DialY;
        RedZone.MeanRadiusMm  = DialRad - 4.0f;
        RedZone.ThicknessMm   = 4.8f;
        RedZone.StartAngleRad = StartAng + FullSweep * 0.82f;
        RedZone.SweepAngleRad = FullSweep * 0.18f;
        RedZone.StartColor    = kAmberWarning.ScaleOpacity(0.55f);
        RedZone.EndColor      = kCrimsonRedline.ScaleOpacity(0.85f);
        RedZone.FlatEndCaps   = true;
        Canvas.ConstructRadialArc(RedZone);

        // Live animated RPM sweep arc
        RadialArcSpecification RpmArc {};
        RpmArc.CenterXMm     = LeftX;
        RpmArc.CenterYMm     = DialY;
        RpmArc.MeanRadiusMm  = DialRad - 4.0f;
        RpmArc.ThicknessMm   = 5.2f;
        RpmArc.StartAngleRad = StartAng;
        RpmArc.SweepAngleRad = FullSweep * std::max(0.02f, RpmNorm01);
        RpmArc.StartColor    = kCyanElectric;
        RpmArc.EndColor      = (RpmNorm01 > 0.82f) ? kCrimsonRedline : ((RpmNorm01 > 0.62f) ? kAmberWarning : kCobaltAccent);
        RpmArc.GlowRadiusMm  = 2.8f;
        RpmArc.GlowIntensity = 0.42f;
        Canvas.ConstructRadialArc(RpmArc);

        // 41-Tick Radial Tachometer Comb (0..8 major marks every 5 minor ticks)
        RadialTickCombSpecification Ticks {};
        Ticks.CenterXMm        = LeftX;
        Ticks.CenterYMm        = DialY;
        Ticks.InnerRadiusMm    = DialRad - 10.5f;
        Ticks.OuterRadiusMm    = DialRad - 1.2f;
        Ticks.StartAngleRad    = StartAng;
        Ticks.SweepAngleRad    = FullSweep;
        Ticks.TickCount        = 41u;
        Ticks.MajorTickStride  = 5u;
        Ticks.TickThicknessMm  = 0.95f;
        Ticks.ActiveFraction01 = RpmNorm01;
        Ticks.InactiveColor    = { 0.44f, 0.56f, 0.72f, 0.82f };
        Ticks.ActiveColor      = (RpmNorm01 > 0.82f) ? kCrimsonRedline : kCyanElectric;
        Canvas.ConstructRadialTickComb(Ticks);

        // Major numeral ring 0..8
        TextRunSpecification NumSpec {};
        NumSpec.Typeface    = InstrumentTypefaceSlot::DisplayBold;
        NumSpec.Alignment   = HorizontalTextAlignment::Center;
        NumSpec.CapHeightMm = 5.4f;
        for (uint32_t Mark = 0u; Mark <= 8u; ++Mark)
        {
            const float Frac = static_cast<float>(Mark) / 8.0f;
            const float Ang  = StartAng + FullSweep * Frac;
            const float Nr   = DialRad - 18.0f;
            char MarkBuf[4] { static_cast<char>('0' + Mark), '\0', '\0', '\0' };
            NumSpec.InkColor = (Mark >= 7u) ? kCrimsonRedline : kAlabasterInk;
            Canvas.ConstructTextRun(LeftX + std::cos(Ang) * Nr, DialY + std::sin(Ang) * Nr - 2.4f, MarkBuf, NumSpec);
        }

        // Spring-animated Tachometer Needle
        const float NeedleAngle = StartAng + FullSweep * RpmNorm01;
        Canvas.ConstructGaugeNeedle(
            LeftX,
            DialY,
            NeedleAngle,
            -6.0f,
            DialRad - 3.5f,
            1.65f,
            0.48f,
            (RpmNorm01 > 0.84f) ? kCrimsonRedline : RgbaColor{ 1.00f, 0.42f, 0.24f, 1.00f },
            { 0.14f, 0.20f, 0.30f, 1.00f });

        // Digital RPM Sub-Readout
        char RpmText[24] {};
        std::snprintf(RpmText, sizeof(RpmText), "%4.0f", Telemetry.EngineRpm);
        NumSpec.Typeface    = InstrumentTypefaceSlot::TabularMono;
        NumSpec.CapHeightMm = 8.2f;
        NumSpec.InkColor    = kAlabasterInk;
        Canvas.ConstructTextRun(LeftX, DialY - 24.0f, RpmText, NumSpec);

        NumSpec.Typeface    = InstrumentTypefaceSlot::UiSemiBold;
        NumSpec.CapHeightMm = 4.2f;
        NumSpec.InkColor    = kMutedSlateInk;
        Canvas.ConstructTextRun(LeftX, DialY - 31.5f, "RPM X1000", NumSpec);
    }

    // --- Center Column: Gear Indicator + Shift Bar + 4-Tyre Telemetry ---
    {
        const float MidX = 0.5f * W;
        Canvas.ConstructSegmentedRibbon(
            MidX - 42.0f,
            H - 18.0f,
            MidX + 42.0f,
            H - 9.5f,
            14u,
            1.6f,
            0.18f,
            RpmNorm01,
            PeakRpmNorm01,
            kEmeraldActive,
            kCrimsonRedline);

        PanelStyleSpecification GearBox {};
        GearBox.FillColor         = { 0.05f, 0.08f, 0.13f, 0.96f };
        GearBox.SecondaryColor    = (RpmNorm01 > 0.86f) ? kCrimsonRedline : kCyanElectric;
        GearBox.CornerRadiusMm    = 6.0f;
        GearBox.BorderThicknessMm = 1.0f;
        GearBox.GlowRadiusMm      = 2.2f;
        GearBox.GlowIntensity     = 0.28f;
        Canvas.ConstructRoundedPanel(MidX - 22.0f, 58.0f, MidX + 22.0f, 104.0f, GearBox);

        TextRunSpecification GearSpec {};
        GearSpec.Typeface    = InstrumentTypefaceSlot::DisplayBold;
        GearSpec.Alignment   = HorizontalTextAlignment::Center;
        GearSpec.CapHeightMm = 23.0f;
        GearSpec.InkColor    = (RpmNorm01 > 0.86f) ? kCrimsonRedline : kAlabasterInk;
        Canvas.ConstructTextRun(MidX, 69.0f, GearString, GearSpec);

        // 4-Corner Tyre Slip/Temp Bars
        static constexpr const char* kCornerNames[4] = { "FL", "FR", "RL", "RR" };
        for (uint32_t C = 0u; C < 4u; ++C)
        {
            const float ColX = (C % 2u == 0u) ? (MidX - 42.0f) : (MidX + 4.0f);
            const float RowY = (C < 2u) ? 38.0f : 23.0f;
            TextRunSpecification Lbl {};
            Lbl.Typeface    = InstrumentTypefaceSlot::TabularMono;
            Lbl.CapHeightMm = 4.2f;
            Lbl.InkColor    = kMutedSlateInk;
            Canvas.ConstructTextRun(ColX, RowY + 1.0f, kCornerNames[C], Lbl);

            const float Slip = std::clamp(Telemetry.WheelSlipNormalized[C], 0.0f, 1.0f);
            const float Temp = std::clamp((Telemetry.TyreTemperatureCelsius[C] - 40.0f) / 80.0f, 0.12f, 1.0f);
            Canvas.ConstructTelemetryBar(
                ColX + 11.0f,
                RowY + 0.8f,
                ColX + 38.0f,
                RowY + 5.8f,
                 std::max(Slip, Temp * 0.65f),
                { 0.06f, 0.09f, 0.14f, 0.90f },
                kCyanElectric,
                (Slip > 0.45f) ? kCrimsonRedline : kAmberWarning);
        }

        Canvas.ConstructStatusSign(MidX - 42.0f, 6.5f, MidX - 3.0f, 18.0f, Telemetry.TractionAssistEnabled ? "TCS ON" : "DRIFT", kCyanElectric, Telemetry.TractionAssistEnabled);
        Canvas.ConstructStatusSign(MidX + 3.0f, 6.5f, MidX + 42.0f, 18.0f, "ABS", kAmberWarning, Telemetry.AbsIntervening);
    }

    // --- Right Dial: Speedometer (0..300 KM/H) + Throttle/Brake Arcs ---
    {
        RadialArcSpecification Bezel {};
        Bezel.CenterXMm     = RightX;
        Bezel.CenterYMm     = DialY;
        Bezel.MeanRadiusMm  = DialRad + 3.0f;
        Bezel.ThicknessMm   = 1.4f;
        Bezel.StartAngleRad = 0.0f;
        Bezel.SweepAngleRad = Constants::TauFloat;
        Bezel.StartColor    = { 0.16f, 0.28f, 0.44f, 0.85f };
        Bezel.EndColor      = { 0.16f, 0.28f, 0.44f, 0.85f };
        Bezel.GlowRadiusMm  = 0.0f;
        Canvas.ConstructRadialArc(Bezel);

        RadialArcSpecification SpdArc {};
        SpdArc.CenterXMm     = RightX;
        SpdArc.CenterYMm     = DialY;
        SpdArc.MeanRadiusMm  = DialRad - 4.0f;
        SpdArc.ThicknessMm   = 5.0f;
        SpdArc.StartAngleRad = StartAng;
        SpdArc.SweepAngleRad = FullSweep * std::max(0.015f, SpeedNorm01);
        SpdArc.StartColor    = kCobaltAccent;
        SpdArc.EndColor      = kCyanElectric;
        SpdArc.GlowRadiusMm  = 2.6f;
        SpdArc.GlowIntensity = 0.38f;
        Canvas.ConstructRadialArc(SpdArc);

        RadialTickCombSpecification Ticks {};
        Ticks.CenterXMm        = RightX;
        Ticks.CenterYMm        = DialY;
        Ticks.InnerRadiusMm    = DialRad - 10.5f;
        Ticks.OuterRadiusMm    = DialRad - 1.2f;
        Ticks.StartAngleRad    = StartAng;
        Ticks.SweepAngleRad    = FullSweep;
        Ticks.TickCount        = 31u;
        Ticks.MajorTickStride  = 5u;
        Ticks.TickThicknessMm  = 0.90f;
        Ticks.ActiveFraction01 = SpeedNorm01;
        Ticks.InactiveColor    = { 0.44f, 0.56f, 0.72f, 0.80f };
        Ticks.ActiveColor      = kCyanElectric;
        Canvas.ConstructRadialTickComb(Ticks);

        // Inner Throttle (emerald) & Brake (crimson) modulation arcs
        if (Telemetry.ThrottleNormalized > 0.02f)
        {
            RadialArcSpecification ThrArc {};
            ThrArc.CenterXMm     = RightX;
            ThrArc.CenterYMm     = DialY;
            ThrArc.MeanRadiusMm  = DialRad - 15.0f;
            ThrArc.ThicknessMm   = 2.8f;
            ThrArc.StartAngleRad = StartAng;
            ThrArc.SweepAngleRad = FullSweep * 0.5f * Telemetry.ThrottleNormalized;
            ThrArc.StartColor    = kEmeraldActive;
            ThrArc.EndColor      = kCyanElectric;
            Canvas.ConstructRadialArc(ThrArc);
        }
        if (Telemetry.BrakeNormalized > 0.02f)
        {
            RadialArcSpecification BrkArc {};
            BrkArc.CenterXMm     = RightX;
            BrkArc.CenterYMm     = DialY;
            BrkArc.MeanRadiusMm  = DialRad - 15.0f;
            BrkArc.ThicknessMm   = 2.8f;
            BrkArc.StartAngleRad = StartAng + FullSweep;
            BrkArc.SweepAngleRad = -FullSweep * 0.5f * Telemetry.BrakeNormalized;
            BrkArc.StartColor    = kCrimsonRedline;
            BrkArc.EndColor      = kAmberWarning;
            Canvas.ConstructRadialArc(BrkArc);
        }

        const float SpeedAngle = StartAng + FullSweep * SpeedNorm01;
        Canvas.ConstructGaugeNeedle(
            RightX,
            DialY,
            SpeedAngle,
            -5.0f,
            DialRad - 12.0f,
            1.45f,
            0.45f,
            kCyanElectric,
            { 0.14f, 0.20f, 0.30f, 1.00f });

        char SpeedBuf[16] {};
        std::snprintf(SpeedBuf, sizeof(SpeedBuf), "%03.0f", Telemetry.SpeedKph);
        TextRunSpecification SpdTxt {};
        SpdTxt.Typeface    = InstrumentTypefaceSlot::DisplayBold;
        SpdTxt.Alignment   = HorizontalTextAlignment::Center;
        SpdTxt.CapHeightMm = 14.5f;
        SpdTxt.InkColor    = kAlabasterInk;
        Canvas.ConstructTextRun(RightX, DialY - 22.0f, SpeedBuf, SpdTxt);

        SpdTxt.Typeface    = InstrumentTypefaceSlot::UiSemiBold;
        SpdTxt.CapHeightMm = 4.2f;
        SpdTxt.InkColor    = kCyanElectric;
        Canvas.ConstructTextRun(RightX, DialY - 31.5f, "KM/H", SpdTxt);
    }
}

void VehicleInstrumentLayout::ConstructClusterMotorsportRibbon(
    InstrumentSurfaceCanvas&       Canvas,
    const VehicleTelemetryReading& Telemetry,
    float                          RpmNorm01,
    const char*                    GearString)
{
    const float W = Canvas.WidthMm();
    const float H = Canvas.HeightMm();

    // Overhead Full-Width 30-Segment F1 / GT3 Shift Ribbon
    Canvas.ConstructSegmentedRibbon(
        14.0f,
        H - 25.0f,
        W - 14.0f,
        H - 9.0f,
        30u,
        1.8f,
        0.26f,
        RpmNorm01,
        PeakRpmNorm01,
        kEmeraldActive,
        kCrimsonRedline);

    // Central Giant Gear Box
    const float MidX = 0.5f * W;
    PanelStyleSpecification CenterBox {};
    CenterBox.FillColor         = { 0.05f, 0.08f, 0.14f, 0.96f };
    CenterBox.SecondaryColor    = (RpmNorm01 > 0.86f) ? kCrimsonRedline : kAmberWarning;
    CenterBox.CornerRadiusMm    = 7.0f;
    CenterBox.BorderThicknessMm = 1.3f;
    CenterBox.GlowRadiusMm      = 3.0f;
    CenterBox.GlowIntensity     = 0.35f;
    Canvas.ConstructRoundedPanel(MidX - 34.0f, 18.0f, MidX + 34.0f, 96.0f, CenterBox);

    TextRunSpecification GearTxt {};
    GearTxt.Typeface    = InstrumentTypefaceSlot::DisplayBold;
    GearTxt.Alignment   = HorizontalTextAlignment::Center;
    GearTxt.CapHeightMm = 36.0f;
    GearTxt.InkColor    = (RpmNorm01 > 0.86f) ? kCrimsonRedline : kAlabasterInk;
    Canvas.ConstructTextRun(MidX, 42.0f, GearString, GearTxt);

    GearTxt.Typeface    = InstrumentTypefaceSlot::UiSemiBold;
    GearTxt.CapHeightMm = 5.0f;
    GearTxt.InkColor    = kAmberWarning;
    Canvas.ConstructTextRun(MidX, 24.0f, "GT3 TELEMETRY", GearTxt);

    // Left Wing: Large Speed + Tabular RPM
    char SpeedBuf[16] {};
    std::snprintf(SpeedBuf, sizeof(SpeedBuf), "%03.0f", Telemetry.SpeedKph);
    GearTxt.Typeface    = InstrumentTypefaceSlot::DisplayBold;
    GearTxt.Alignment   = HorizontalTextAlignment::Left;
    GearTxt.CapHeightMm = 28.0f;
    GearTxt.InkColor    = kAlabasterInk;
    Canvas.ConstructTextRun(18.0f, 56.0f, SpeedBuf, GearTxt);

    GearTxt.Typeface    = InstrumentTypefaceSlot::UiSemiBold;
    GearTxt.CapHeightMm = 5.6f;
    GearTxt.InkColor    = kCyanElectric;
    Canvas.ConstructTextRun(104.0f, 60.0f, "KM/H", GearTxt);

    char RpmBuf[32] {};
    std::snprintf(RpmBuf, sizeof(RpmBuf), "RPM  %5.0f", Telemetry.EngineRpm);
    GearTxt.Typeface    = InstrumentTypefaceSlot::TabularMono;
    GearTxt.CapHeightMm = 8.4f;
    GearTxt.InkColor    = (RpmNorm01 > 0.85f) ? kCrimsonRedline : kEmeraldActive;
    Canvas.ConstructTextRun(18.0f, 34.0f, RpmBuf, GearTxt);

    Canvas.ConstructStatusSign(18.0f, 12.0f, 74.0f, 26.0f, Telemetry.TractionAssistEnabled ? "TCS SPORT" : "TCS OFF", kCyanElectric, true);
    Canvas.ConstructStatusSign(80.0f, 12.0f, 132.0f, 26.0f, "ABS", kAmberWarning, Telemetry.AbsIntervening);

    // Right Wing: Live Pedal & Thermal Bars
    const auto TelemetryRow = [&](float RowY, const char* Name, float Frac01, RgbaColor ColA, RgbaColor ColB)
    {
        TextRunSpecification Lbl {};
        Lbl.Typeface    = InstrumentTypefaceSlot::TabularMono;
        Lbl.CapHeightMm = 5.2f;
        Lbl.InkColor    = kMutedSlateInk;
        Canvas.ConstructTextRun(MidX + 44.0f, RowY + 1.0f, Name, Lbl);
        Canvas.ConstructTelemetryBar(MidX + 74.0f, RowY, W - 16.0f, RowY + 8.5f, Frac01, { 0.06f, 0.09f, 0.14f, 0.92f }, ColA, ColB);
    };
    const float MaxSlip = std::max({ Telemetry.WheelSlipNormalized[0], Telemetry.WheelSlipNormalized[1], Telemetry.WheelSlipNormalized[2], Telemetry.WheelSlipNormalized[3] });
    TelemetryRow(82.0f, "THR", Telemetry.ThrottleNormalized, kEmeraldActive, kCyanElectric);
    TelemetryRow(64.0f, "BRK", Telemetry.BrakeNormalized, kAmberWarning, kCrimsonRedline);
    TelemetryRow(46.0f, "SLP", MaxSlip, kCyanElectric, kCrimsonRedline);
    TelemetryRow(28.0f, "TMP", std::clamp((Telemetry.CoolantCelsius - 50.0f) / 70.0f, 0.0f, 1.0f), kCobaltAccent, kAmberWarning);
}

void VehicleInstrumentLayout::ConstructClusterMinimalistHalo(
    InstrumentSurfaceCanvas&       Canvas,
    const VehicleTelemetryReading& Telemetry,
    float                          RpmNorm01,
    float                          SpeedNorm01,
    const char*                    GearString)
{
    const float W    = Canvas.WidthMm();
    const float H    = Canvas.HeightMm();
    const float MidX = 0.5f * W;
    const float MidY = 0.5f * H;

    // Concentric Dual Illuminated Halo Rings
    RadialArcSpecification OuterTrack {};
    OuterTrack.CenterXMm     = MidX;
    OuterTrack.CenterYMm     = MidY;
    OuterTrack.MeanRadiusMm  = 52.0f;
    OuterTrack.ThicknessMm   = 6.5f;
    OuterTrack.StartAngleRad = 225.0f * Constants::DegToRadFloat;
    OuterTrack.SweepAngleRad = -270.0f * Constants::DegToRadFloat;
    OuterTrack.StartColor    = { 0.08f, 0.14f, 0.22f, 0.90f };
    OuterTrack.EndColor      = { 0.08f, 0.14f, 0.22f, 0.90f };
    Canvas.ConstructRadialArc(OuterTrack);

    RadialArcSpecification OuterRpm = OuterTrack;
    OuterRpm.SweepAngleRad = -270.0f * Constants::DegToRadFloat * std::max(0.02f, RpmNorm01);
    OuterRpm.StartColor    = kCyanElectric;
    OuterRpm.EndColor      = (RpmNorm01 > 0.82f) ? kCrimsonRedline : kEmeraldActive;
    OuterRpm.GlowRadiusMm  = 4.0f;
    OuterRpm.GlowIntensity = 0.48f;
    Canvas.ConstructRadialArc(OuterRpm);

    RadialArcSpecification InnerSpeed = OuterTrack;
    InnerSpeed.MeanRadiusMm  = 42.0f;
    InnerSpeed.ThicknessMm   = 3.4f;
    InnerSpeed.SweepAngleRad = -270.0f * Constants::DegToRadFloat * std::max(0.02f, SpeedNorm01);
    InnerSpeed.StartColor    = kCobaltAccent;
    InnerSpeed.EndColor      = kCyanElectric;
    InnerSpeed.GlowRadiusMm  = 2.4f;
    InnerSpeed.GlowIntensity = 0.35f;
    Canvas.ConstructRadialArc(InnerSpeed);

    char SpeedBuf[16] {};
    std::snprintf(SpeedBuf, sizeof(SpeedBuf), "%.0f", Telemetry.SpeedKph);
    TextRunSpecification Txt {};
    Txt.Typeface    = InstrumentTypefaceSlot::DisplayBold;
    Txt.Alignment   = HorizontalTextAlignment::Center;
    Txt.CapHeightMm = 24.0f;
    Txt.InkColor    = kAlabasterInk;
    Canvas.ConstructTextRun(MidX, MidY + 1.0f, SpeedBuf, Txt);

    Txt.CapHeightMm = 5.0f;
    Txt.Typeface    = InstrumentTypefaceSlot::UiSemiBold;
    Txt.InkColor    = kCyanElectric;
    Canvas.ConstructTextRun(MidX, MidY - 10.0f, "KM/H", Txt);

    Txt.CapHeightMm = 11.0f;
    Txt.Typeface    = InstrumentTypefaceSlot::DisplayBold;
    Txt.InkColor    = kEmeraldActive;
    Canvas.ConstructTextRun(MidX, MidY - 27.0f, GearString, Txt);

    // Left Card: Powertrain RPM & Temp
    PanelStyleSpecification LeftPanel {};
    LeftPanel.FillColor         = { 0.04f, 0.06f, 0.10f, 0.90f };
    LeftPanel.SecondaryColor    = { 0.16f, 0.30f, 0.46f, 0.80f };
    LeftPanel.CornerRadiusMm    = 6.0f;
    LeftPanel.BorderThicknessMm = 0.7f;
    Canvas.ConstructRoundedPanel(12.0f, 14.0f, MidX - 68.0f, H - 14.0f, LeftPanel);

    Txt.Alignment   = HorizontalTextAlignment::Left;
    Txt.Typeface    = InstrumentTypefaceSlot::UiSemiBold;
    Txt.CapHeightMm = 5.0f;
    Txt.InkColor    = kMutedSlateInk;
    Canvas.ConstructTextRun(20.0f, H - 28.0f, "POWERTRAIN", Txt);

    char RpmLine[32] {};
    std::snprintf(RpmLine, sizeof(RpmLine), "%.0f RPM", Telemetry.EngineRpm);
    Txt.Typeface    = InstrumentTypefaceSlot::TabularMono;
    Txt.CapHeightMm = 9.2f;
    Txt.InkColor    = kAlabasterInk;
    Canvas.ConstructTextRun(20.0f, H - 48.0f, RpmLine, Txt);

    Canvas.ConstructSegmentedRibbon(20.0f, 38.0f, MidX - 76.0f, 50.0f, 12u, 1.5f, 0.15f, RpmNorm01, PeakRpmNorm01, kCyanElectric, kCrimsonRedline);

    // Right Card: G-Load & Assist Status
    Canvas.ConstructRoundedPanel(MidX + 68.0f, 14.0f, W - 12.0f, H - 14.0f, LeftPanel);
    Txt.Typeface    = InstrumentTypefaceSlot::UiSemiBold;
    Txt.CapHeightMm = 5.0f;
    Txt.InkColor    = kMutedSlateInk;
    Canvas.ConstructTextRun(MidX + 76.0f, H - 28.0f, "CHASSIS VECTOR", Txt);

    char GLine[32] {};
    std::snprintf(GLine, sizeof(GLine), "PEAK %.2f G", PeakGForce);
    Txt.Typeface    = InstrumentTypefaceSlot::TabularMono;
    Txt.CapHeightMm = 8.4f;
    Txt.InkColor    = kCyanElectric;
    Canvas.ConstructTextRun(MidX + 76.0f, H - 48.0f, GLine, Txt);

    Canvas.ConstructStatusSign(MidX + 76.0f, 24.0f, W - 20.0f, 42.0f, Telemetry.TractionAssistEnabled ? "STABILITY ACTIVE" : "DRIFT UNLOCKED", kEmeraldActive, true);
}

//------------------------------------------------------------------------------------------------------------------------
//                                    ③ INTERACTIVE CENTER-CONSOLE HMI TABLET
//------------------------------------------------------------------------------------------------------------------------

void VehicleInstrumentLayout::ConstructHmiTabletSurface(
    InstrumentSurfaceCanvas&                 Canvas,
    const VehicleTelemetryReading&           Telemetry,
    const VehicleUiInteractionConfiguration& Interaction)
{
    const float W = Canvas.WidthMm();  // ~370 mm
    const float H = Canvas.HeightMm(); // ~210 mm

    // Sleek Automotive Glass Tablet Chassis
    PanelStyleSpecification TabletBg {};
    TabletBg.FillColor           = { 0.026f, 0.036f, 0.058f, 0.98f };
    TabletBg.SecondaryColor      = { 0.18f, 0.42f, 0.68f, 0.94f };
    TabletBg.CornerRadiusMm      = 9.0f;
    TabletBg.BorderThicknessMm   = 1.25f;
    TabletBg.TopSheenStrength    = 0.18f;
    Canvas.ConstructRoundedPanel(1.5f, 1.5f, W - 1.5f, H - 1.5f, TabletBg);

    // Top Status Header Bar
    PanelStyleSpecification HeaderBg {};
    HeaderBg.FillColor         = { 0.045f, 0.064f, 0.102f, 0.96f };
    HeaderBg.SecondaryColor    = { 0.14f, 0.28f, 0.44f, 0.85f };
    HeaderBg.CornerRadiusMm    = 5.5f;
    HeaderBg.BorderThicknessMm = 0.65f;
    Canvas.ConstructRoundedPanel(6.0f, H - 24.0f, W - 6.0f, H - 5.5f, HeaderBg);

    TextRunSpecification HeaderTxt {};
    HeaderTxt.Typeface    = InstrumentTypefaceSlot::DisplayBold;
    HeaderTxt.Alignment   = HorizontalTextAlignment::Left;
    HeaderTxt.CapHeightMm = 5.8f;
    HeaderTxt.TrackingEm  = 0.06f;
    HeaderTxt.InkColor    = kAlabasterInk;
    Canvas.ConstructTextRun(13.0f, H - 17.5f, "AUTOSPACE HMI", HeaderTxt);

    char StatusRight[96] {};
    std::snprintf(
        StatusRight,
        sizeof(StatusRight),
        "%s  |  %.0fC  |  %.*s",
        DescribeRenderEngineShort(Telemetry.ActiveRenderEngine),
        Telemetry.CoolantCelsius,
        static_cast<int>(Telemetry.CameraTitle.size()),
        Telemetry.CameraTitle.data());
    HeaderTxt.Typeface    = InstrumentTypefaceSlot::TabularMono;
    HeaderTxt.Alignment   = HorizontalTextAlignment::Right;
    HeaderTxt.CapHeightMm = 5.0f;
    HeaderTxt.InkColor    = kCyanElectric;
    Canvas.ConstructTextRun(W - 13.0f, H - 17.2f, StatusRight, HeaderTxt);

    const auto EmitInteractiveBtn = [&](
        HmiControlOrdinal Control,
        float             MinX,
        float             MinY,
        float             MaxX,
        float             MaxY,
        std::string_view  Label,
        std::string_view  SubStatus,
        RgbaColor         Accent,
        bool              Selected)
    {
        RegisterHmiHitRegion(Control, MinX, MinY, MaxX, MaxY);
        const bool Hovered = (Interaction.HoveredControl == Control);
        const bool Pulsed  = (Interaction.LastActivatedControl == Control) && (Interaction.ActivationPulseSeconds > 0.0f);
        Canvas.ConstructInteractiveButton(MinX, MinY, MaxX, MaxY, Label, SubStatus, Accent, Selected, Hovered, Pulsed);
    };

    // Persistent Left Page Selector Rail (4 modular HMI pages)
    EmitInteractiveBtn(HmiControlOrdinal::SelectTabDynamics,   7.0f, 142.0f, 78.0f, 178.0f, "DYNAMICS",  "VECTOR",  kCyanElectric,  Interaction.ActiveHmiPage == HmiPageOrdinal::DriveDynamics);
    EmitInteractiveBtn(HmiControlOrdinal::SelectTabTelemetry,  7.0f, 100.0f, 78.0f, 136.0f, "TELEMETRY", "G-METER", kEmeraldActive, Interaction.ActiveHmiPage == HmiPageOrdinal::TrackTelemetry);
    EmitInteractiveBtn(HmiControlOrdinal::SelectTabThermal,    7.0f,  58.0f, 78.0f,  94.0f, "THERMALS",  "4-TYRE",  kAmberWarning,  Interaction.ActiveHmiPage == HmiPageOrdinal::ThermalPowertrain);
    EmitInteractiveBtn(HmiControlOrdinal::SelectTabNavigation, 7.0f,  10.0f, 78.0f,  52.0f, "OPTICS",    "HUD / GI",kCobaltAccent,  Interaction.ActiveHmiPage == HmiPageOrdinal::NavigationOptics);

    // Persistent Right Quick-Control Column (5 vehicle & display controls)
    const float RightColMinX = W - 106.0f;
    const float RightColMaxX = W - 7.0f;
    EmitInteractiveBtn(
        HmiControlOrdinal::CycleClusterTheme,
        RightColMinX, 146.0f, RightColMaxX, 178.0f,
        "CLUSTER UI",
        DescribeClusterTheme(Interaction.ActiveClusterTheme),
        kCyanElectric,
        true);
    EmitInteractiveBtn(
        HmiControlOrdinal::ToggleWindshieldHud,
        RightColMinX, 111.0f, RightColMaxX, 142.0f,
        "GLASS HUD",
        Interaction.WindshieldHudEnabled ? "PROJECTED" : "HIDDEN",
        kEmeraldActive,
        Interaction.WindshieldHudEnabled);
    EmitInteractiveBtn(
        HmiControlOrdinal::ToggleTractionAssist,
        RightColMinX, 76.0f, RightColMaxX, 107.0f,
        "STABILITY",
        Telemetry.TractionAssistEnabled ? "SPORT TCS" : "DRIFT OFF",
        Telemetry.TractionAssistEnabled ? kCyanElectric : kAmberWarning,
        Telemetry.TractionAssistEnabled);
    EmitInteractiveBtn(
        HmiControlOrdinal::ToggleTransmissionMode,
        RightColMinX, 41.0f, RightColMaxX, 72.0f,
        "GEARBOX",
        Telemetry.AutomaticTransmission ? "AUTO SHIFT" : "MANUAL SEQ",
        kCobaltAccent,
        Telemetry.AutomaticTransmission);
    EmitInteractiveBtn(
        HmiControlOrdinal::CycleRenderEngine,
        RightColMinX, 8.0f, RightColMaxX, 37.0f,
        "VIEWPORT GI",
        DescribeRenderEngineShort(Telemetry.ActiveRenderEngine),
        kEmeraldActive,
        true);

    // Center Modular Workspace Pane (x = 84 .. W - 112, y = 8 .. 178)
    const float PaneMinX = 84.0f;
    const float PaneMaxX = W - 112.0f;
    const float PaneMinY = 8.0f;
    const float PaneMaxY = 178.0f;

    if (Interaction.ActiveHmiPage == HmiPageOrdinal::DriveDynamics)
    {
        Canvas.ConstructTacticalVehicleScope(
            PaneMinX,
            PaneMinY + 30.0f,
            PaneMaxX,
            PaneMaxY,
            Telemetry,
            Interaction.ScopeRangeMeters,
            ElapsedSeconds);

        // Live Speed / Gear / RPM summary strip + Scope Range button below scope
        PanelStyleSpecification Strip {};
        Strip.FillColor         = { 0.045f, 0.068f, 0.110f, 0.95f };
        Strip.SecondaryColor    = { 0.16f, 0.36f, 0.56f, 0.85f };
        Strip.CornerRadiusMm    = 4.5f;
        Strip.BorderThicknessMm = 0.65f;
        Canvas.ConstructRoundedPanel(PaneMinX, PaneMinY, PaneMaxX - 54.0f, PaneMinY + 26.0f, Strip);

        char SummaryBuf[64] {};
        char GearBuf[16] {};
        FormatGearText(Telemetry.ActiveGear, Telemetry.AutomaticTransmission, GearBuf);
        std::snprintf(SummaryBuf, sizeof(SummaryBuf), "%3.0f KM/H   %s   %4.0f RPM", Telemetry.SpeedKph, GearBuf, Telemetry.EngineRpm);
        TextRunSpecification SumTxt {};
        SumTxt.Typeface    = InstrumentTypefaceSlot::TabularMono;
        SumTxt.CapHeightMm = 5.6f;
        SumTxt.InkColor    = kAlabasterInk;
        Canvas.ConstructTextRun(PaneMinX + 6.0f, PaneMinY + 9.5f, SummaryBuf, SumTxt);

        char RangeBuf[24] {};
        std::snprintf(RangeBuf, sizeof(RangeBuf), "%.0f M", Interaction.ScopeRangeMeters);
        EmitInteractiveBtn(
            HmiControlOrdinal::CycleScopeRange,
            PaneMaxX - 50.0f, PaneMinY, PaneMaxX, PaneMinY + 26.0f,
            "RANGE",
            RangeBuf,
            kCyanElectric,
            false);
    }
    else if (Interaction.ActiveHmiPage == HmiPageOrdinal::TrackTelemetry)
    {
        PanelStyleSpecification Bg {};
        Bg.FillColor         = { 0.032f, 0.048f, 0.080f, 0.96f };
        Bg.SecondaryColor    = { 0.16f, 0.44f, 0.68f, 0.88f };
        Bg.CornerRadiusMm    = 6.0f;
        Bg.BorderThicknessMm = 0.80f;
        Bg.MicroGridPitchMm  = 10.0f;
        Bg.MicroGridOpacity  = 0.20f;
        Canvas.ConstructRoundedPanel(PaneMinX, PaneMinY, PaneMaxX, PaneMaxY, Bg);

        const float GCenterX = 0.5f * (PaneMinX + PaneMaxX);
        const float GCenterY = PaneMinY + 108.0f;
        const float GRadius  = 46.0f;
        Canvas.ConstructVectorSymbol(
            VectorSymbolOrdinal::ReticleCrosshair,
            GCenterX, GCenterY, GRadius, 0.0f, 0.65f,
            kEmeraldActive.ScaleOpacity(0.70f), kCyanElectric.ScaleOpacity(0.35f));

        // Live G-Force Vector Puck
        const float PuckX = GCenterX + std::clamp(Telemetry.LateralAccelerationG / 1.5f, -1.0f, 1.0f) * GRadius;
        const float PuckY = GCenterY + std::clamp(Telemetry.LongitudinalAccelG / 1.5f, -1.0f, 1.0f) * GRadius;
        Canvas.ConstructTaperedCapsule(GCenterX, GCenterY, PuckX, PuckY, 1.0f, 2.8f, kCyanElectric, kCrimsonRedline, 2.4f, 0.45f);

        char GHeader[64] {};
        std::snprintf(GHeader, sizeof(GHeader), "FRICTION CIRCLE   PEAK %.2f G", PeakGForce);
        TextRunSpecification Txt {};
        Txt.Typeface    = InstrumentTypefaceSlot::UiSemiBold;
        Txt.CapHeightMm = 4.6f;
        Txt.InkColor    = kEmeraldActive;
        Canvas.ConstructTextRun(PaneMinX + 6.0f, PaneMaxY - 9.0f, GHeader, Txt);

        // Pedal & Rear Slip Ribbons
        Txt.Typeface    = InstrumentTypefaceSlot::TabularMono;
        Txt.CapHeightMm = 4.6f;
        Txt.InkColor    = kAlabasterInk;
        Canvas.ConstructTextRun(PaneMinX + 7.0f, PaneMinY + 38.0f, "THR", Txt);
        Canvas.ConstructSegmentedRibbon(PaneMinX + 26.0f, PaneMinY + 36.0f, PaneMaxX - 8.0f, PaneMinY + 46.0f, 18u, 1.4f, 0.16f, Telemetry.ThrottleNormalized, 0.0f, kEmeraldActive, kCyanElectric);

        Canvas.ConstructTextRun(PaneMinX + 7.0f, PaneMinY + 22.0f, "BRK", Txt);
        Canvas.ConstructSegmentedRibbon(PaneMinX + 26.0f, PaneMinY + 20.0f, PaneMaxX - 8.0f, PaneMinY + 30.0f, 18u, 1.4f, 0.16f, Telemetry.BrakeNormalized, 0.0f, kAmberWarning, kCrimsonRedline);

        const float RearSlip = std::max(Telemetry.WheelSlipNormalized[2], Telemetry.WheelSlipNormalized[3]);
        Canvas.ConstructTextRun(PaneMinX + 7.0f, PaneMinY + 6.0f, "SLP", Txt);
        Canvas.ConstructSegmentedRibbon(PaneMinX + 26.0f, PaneMinY + 4.0f, PaneMaxX - 8.0f, PaneMinY + 14.0f, 18u, 1.4f, 0.16f, RearSlip, 0.0f, kCyanElectric, kCrimsonRedline);
    }
    else if (Interaction.ActiveHmiPage == HmiPageOrdinal::ThermalPowertrain)
    {
        PanelStyleSpecification Bg {};
        Bg.FillColor         = { 0.032f, 0.046f, 0.076f, 0.96f };
        Bg.SecondaryColor    = { 0.24f, 0.38f, 0.56f, 0.85f };
        Bg.CornerRadiusMm    = 6.0f;
        Bg.BorderThicknessMm = 0.80f;
        Canvas.ConstructRoundedPanel(PaneMinX, PaneMinY, PaneMaxX, PaneMaxY, Bg);

        static constexpr const char* kWheelTitles[4] = { "FRONT LEFT", "FRONT RIGHT", "REAR LEFT", "REAR RIGHT" };
        const float HalfW = 0.5f * (PaneMaxX - PaneMinX - 14.0f);
        for (uint32_t WIdx = 0u; WIdx < 4u; ++WIdx)
        {
            const float BoxX0 = (WIdx % 2u == 0u) ? (PaneMinX + 5.0f) : (PaneMinX + 9.0f + HalfW);
            const float BoxY0 = (WIdx < 2u) ? (PaneMinY + 94.0f) : (PaneMinY + 38.0f);
            PanelStyleSpecification Cell {};
            Cell.FillColor         = { 0.05f, 0.075f, 0.12f, 0.94f };
            Cell.SecondaryColor    = kAmberWarning.ScaleOpacity(0.75f);
            Cell.CornerRadiusMm    = 4.5f;
            Cell.BorderThicknessMm = 0.65f;
            Canvas.ConstructRoundedPanel(BoxX0, BoxY0, BoxX0 + HalfW, BoxY0 + 50.0f, Cell);

            TextRunSpecification T {};
            T.Typeface    = InstrumentTypefaceSlot::UiSemiBold;
            T.CapHeightMm = 4.0f;
            T.InkColor    = kMutedSlateInk;
            Canvas.ConstructTextRun(BoxX0 + 5.0f, BoxY0 + 40.0f, kWheelTitles[WIdx], T);

            char TempStr[32] {};
            std::snprintf(TempStr, sizeof(TempStr), "%.0f C", Telemetry.TyreTemperatureCelsius[WIdx]);
            T.Typeface    = InstrumentTypefaceSlot::DisplayBold;
            T.CapHeightMm = 10.5f;
            T.InkColor    = (Telemetry.TyreTemperatureCelsius[WIdx] > 95.0f) ? kCrimsonRedline : kAlabasterInk;
            Canvas.ConstructTextRun(BoxX0 + 5.0f, BoxY0 + 21.0f, TempStr, T);

            const float NormT = std::clamp((Telemetry.TyreTemperatureCelsius[WIdx] - 35.0f) / 85.0f, 0.08f, 1.0f);
            Canvas.ConstructTelemetryBar(BoxX0 + 5.0f, BoxY0 + 7.0f, BoxX0 + HalfW - 5.0f, BoxY0 + 14.0f, NormT, { 0.06f, 0.09f, 0.14f, 0.9f }, kCyanElectric, kCrimsonRedline);
        }

        char OilCoolant[64] {};
        std::snprintf(OilCoolant, sizeof(OilCoolant), "COOLANT %.0f C    OIL %.1f BAR", Telemetry.CoolantCelsius, Telemetry.OilPressureBar);
        TextRunSpecification Foot {};
        Foot.Typeface    = InstrumentTypefaceSlot::TabularMono;
        Foot.CapHeightMm = 5.2f;
        Foot.InkColor    = kCyanElectric;
        Canvas.ConstructTextRun(PaneMinX + 7.0f, PaneMinY + 14.0f, OilCoolant, Foot);
    }
    else
    {
        // NavigationOptics: AR Guidance Preview + HUD & Render Engine Optics Summary
        PanelStyleSpecification Bg {};
        Bg.FillColor         = { 0.030f, 0.046f, 0.078f, 0.96f };
        Bg.SecondaryColor    = kCobaltAccent;
        Bg.CornerRadiusMm    = 6.0f;
        Bg.BorderThicknessMm = 0.85f;
        Bg.MicroGridPitchMm  = 11.0f;
        Bg.MicroGridOpacity  = 0.22f;
        Canvas.ConstructRoundedPanel(PaneMinX, PaneMinY, PaneMaxX, PaneMaxY, Bg);

        const float MidPaneX = 0.5f * (PaneMinX + PaneMaxX);
        Canvas.ConstructVectorSymbol(
            VectorSymbolOrdinal::NavigationChevron,
            MidPaneX,
            PaneMinY + 114.0f,
            26.0f,
            -Telemetry.NavigationTurnDegrees * Constants::DegToRadFloat * 0.55f,
            3.0f,
            kEmeraldActive,
            kCyanElectric,
            3.2f,
            0.45f);

        char RouteBuf[64] {};
        std::snprintf(RouteBuf, sizeof(RouteBuf), "APEX TURN IN %.0f M", Telemetry.NavigationDistanceM);
        TextRunSpecification Txt {};
        Txt.Typeface    = InstrumentTypefaceSlot::DisplayBold;
        Txt.Alignment   = HorizontalTextAlignment::Center;
        Txt.CapHeightMm = 7.6f;
        Txt.InkColor    = kAlabasterInk;
        Canvas.ConstructTextRun(MidPaneX, PaneMinY + 62.0f, RouteBuf, Txt);

        Txt.Typeface    = InstrumentTypefaceSlot::UiSemiBold;
        Txt.CapHeightMm = 4.6f;
        Txt.InkColor    = kCyanElectric;
        Canvas.ConstructTextRun(MidPaneX, PaneMinY + 46.0f, "GPU SDF INSTRUMENT RASTERIZER ACTIVE", Txt);
        Canvas.ConstructTextRun(MidPaneX, PaneMinY + 32.0f, "ZERO GLOBAL ILLUMINATION COUPLING", Txt);

        EmitInteractiveBtn(
            HmiControlOrdinal::CycleScopeRange,
            PaneMinX + 14.0f, PaneMinY + 6.0f, PaneMaxX - 14.0f, PaneMinY + 24.0f,
            "RADAR RANGE",
            "",
            kCobaltAccent,
            false);
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      ④ EXTERIOR 2D VIEWPORT TELEMETRY OVERLAY
//------------------------------------------------------------------------------------------------------------------------

void VehicleInstrumentLayout::ConstructViewportCornerHud(
    InstrumentSurfaceCanvas&                 Canvas,
    const VehicleTelemetryReading&           Telemetry,
    const VehicleUiInteractionConfiguration& /*Interaction*/)
{
    // Compact bottom-right motorsport telemetry pod when driving in exterior Chase / Drift views
    const float W = Canvas.WidthMm();
    const float PodW = 108.0f;
    const float PodH = 38.0f;
    const float X0   = W - PodW - 8.0f;
    const float Y0   = 8.0f;

    PanelStyleSpecification Pod {};
    Pod.FillColor         = { 0.025f, 0.036f, 0.060f, 0.86f };
    Pod.SecondaryColor    = kCyanElectric.ScaleOpacity(0.80f);
    Pod.CornerRadiusMm    = 5.5f;
    Pod.BorderThicknessMm = 0.75f;
    Canvas.ConstructRoundedPanel(X0, Y0, X0 + PodW, Y0 + PodH, Pod);

    const float RpmNorm = std::clamp(Telemetry.EngineRpm / std::max(3000.0f, Telemetry.RedlineRpm), 0.0f, 1.0f);
    Canvas.ConstructSegmentedRibbon(X0 + 5.0f, Y0 + PodH - 9.5f, X0 + PodW - 5.0f, Y0 + PodH - 3.5f, 18u, 1.2f, 0.22f, RpmNorm, PeakRpmNorm01, kCyanElectric, kCrimsonRedline);

    char SpeedBuf[16] {};
    std::snprintf(SpeedBuf, sizeof(SpeedBuf), "%03.0f", Telemetry.SpeedKph);
    TextRunSpecification Txt {};
    Txt.Typeface    = InstrumentTypefaceSlot::DisplayBold;
    Txt.CapHeightMm = 14.0f;
    Txt.InkColor    = kAlabasterInk;
    Canvas.ConstructTextRun(X0 + 6.0f, Y0 + 9.0f, SpeedBuf, Txt);

    Txt.Typeface    = InstrumentTypefaceSlot::UiSemiBold;
    Txt.CapHeightMm = 4.0f;
    Txt.InkColor    = kCyanElectric;
    Canvas.ConstructTextRun(X0 + 44.0f, Y0 + 16.5f, "KM/H", Txt);

    char RpmBuf[24] {};
    std::snprintf(RpmBuf, sizeof(RpmBuf), "%.0f RPM", Telemetry.EngineRpm);
    Txt.Typeface = InstrumentTypefaceSlot::TabularMono;
    Txt.InkColor = kMutedSlateInk;
    Canvas.ConstructTextRun(X0 + 44.0f, Y0 + 9.0f, RpmBuf, Txt);

    char GearBuf[16] {};
    FormatGearText(Telemetry.ActiveGear, Telemetry.AutomaticTransmission, GearBuf);
    Canvas.ConstructStatusSign(X0 + PodW - 26.0f, Y0 + 6.5f, X0 + PodW - 5.5f, Y0 + 24.5f, GearBuf, kEmeraldActive, true);
}

//------------------------------------------------------------------------------------------------------------------------
//                                           3D RAY-PLANE HMI POINTER HIT-TEST
//------------------------------------------------------------------------------------------------------------------------

SurfaceRayIntersectionResult VehicleInstrumentLayout::EvaluateHmiRayIntersection(
    const PerspectiveCameraBasis& Camera,
    float                         NormalizedCursorX,
    float                         NormalizedCursorY,
    const InstrumentSurfacePlane& HmiSurface) const noexcept
{
    SurfaceRayIntersectionResult Result {};
    if (!HmiSurface.SurfaceActive || HmiSurface.ScreenSpaceOverlay ||
        Camera.ViewportWidthPx == 0u || Camera.ViewportHeightPx == 0u)
    {
        return Result;
    }

    Mathematics::Axis3D CamRight {};
    Mathematics::Axis3D CamUp {};
    Mathematics::Axis3D CamForward {};
    Mathematics::EvaluateOrthonormalCameraBasis(
        Camera.CameraOrigin,
        Camera.TargetPoint,
        Camera.WorldUpAxis,
        CamRight,
        CamUp,
        CamForward);

    const float Aspect   = static_cast<float>(Camera.ViewportWidthPx) / static_cast<float>(Camera.ViewportHeightPx);
    const float TanHalfY = std::tan(0.5f * Camera.VerticalFovRadians);
    const float TanHalfX = TanHalfY * Aspect;
    const float NdcX     = NormalizedCursorX * 2.0f - 1.0f;
    const float NdcY     = 1.0f - NormalizedCursorY * 2.0f;

    const Mathematics::Axis3D RayDir = Mathematics::NormalizeAxis(
        CamForward + CamRight * (NdcX * TanHalfX) + CamUp * (NdcY * TanHalfY),
        CamForward);

    const Mathematics::Axis3D PlaneNormal = Mathematics::NormalizeAxis(
        Mathematics::EvaluateCross(HmiSurface.RightAxisWorld, HmiSurface.UpAxisWorld),
        { 0.0f, 0.0f, 1.0f });

    const float Denom = Mathematics::EvaluateDot(RayDir, PlaneNormal);
    if (Denom >= -1.0e-4f)
    {
        return Result; // Ray approaching from behind screen or parallel
    }

    const float RayT = Mathematics::EvaluateDot(HmiSurface.OriginWorld - Camera.CameraOrigin, PlaneNormal) / Denom;
    if (RayT <= 0.02f || RayT > 8.0f)
    {
        return Result;
    }

    const Mathematics::Axis3D HitWorld = Camera.CameraOrigin + RayDir * RayT;
    const Mathematics::Axis3D Rel      = HitWorld - HmiSurface.OriginWorld;
    const float U = Mathematics::EvaluateDot(Rel, HmiSurface.RightAxisWorld) / std::max(1.0e-3f, HmiSurface.WidthMeters);
    const float V = Mathematics::EvaluateDot(Rel, HmiSurface.UpAxisWorld) / std::max(1.0e-3f, HmiSurface.HeightMeters);
    if (U < 0.0f || U > 1.0f || V < 0.0f || V > 1.0f)
    {
        return Result;
    }

    Result.SurfaceHit   = true;
    Result.RayDistanceM = RayT;
    Result.SurfaceU     = U;
    Result.SurfaceV     = V;

    const float HitXMm = U * HmiSurface.WidthMeters * 1000.0f;
    const float HitYMm = V * HmiSurface.HeightMeters * 1000.0f;
    for (const auto& Region : ActiveHmiRegions)
    {
        if (HitXMm >= Region.MinXMm && HitXMm <= Region.MaxXMm &&
            HitYMm >= Region.MinYMm && HitYMm <= Region.MaxYMm)
        {
            Result.HoveredControl = Region.Control;
            break;
        }
    }
    return Result;
}

} // namespace Frontier::GeometricRaster::VehicleInstrument
