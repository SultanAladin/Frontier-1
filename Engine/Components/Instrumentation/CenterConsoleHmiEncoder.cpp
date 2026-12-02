/*============================================================================================================================================
                                                   CENTERCONSOLEHMIENCODER.CPP
============================================================================================================================================*/
// 🧩 Implementation of 5-page touch-interactive Center-Console Automotive HMI OS using modular GPU SDF/MSDF primitives

#include "Engine/Components/Instrumentation/CenterConsoleHmiEncoder.h"

#include <algorithm>
#include <cmath>
#include <cstdio>

namespace Frontier::Components::Instrumentation
{

namespace
{

[[nodiscard]] RgbaColor QueryProfileAccent(VehicleDriveProfile Profile) noexcept
{
    switch (Profile)
    {
        case VehicleDriveProfile::Comfort: return { 0.34f, 0.78f, 0.98f, 1.0f };
        case VehicleDriveProfile::Sport:   return { 0.24f, 0.92f, 0.72f, 1.0f };
        case VehicleDriveProfile::Track:   return { 1.00f, 0.68f, 0.20f, 1.0f };
        case VehicleDriveProfile::Drift:   return { 0.98f, 0.34f, 0.44f, 1.0f };
        default:                           return { 0.24f, 0.92f, 0.72f, 1.0f };
    }
}

[[nodiscard]] const char* QueryClusterThemeLabel(ClusterDesignTheme Theme) noexcept
{
    switch (Theme)
    {
        case ClusterDesignTheme::SportChronoGForce:       return "SPORT G-MTR";
        case ClusterDesignTheme::ApexHockeyRibbon:        return "APEX HOCKEY";
        case ClusterDesignTheme::LuxuryFiligreeMedallion: return "GOLD MANDALA";
        case ClusterDesignTheme::CobaltDualDialShowcase:  return "COBALT DUAL";
        case ClusterDesignTheme::GrandTourerQuadWing:     return "GT 10K WING";
        default:                                          return "SPORT G-MTR";
    }
}

[[nodiscard]] const char* QueryCameraSourceLabel(CameraViewpointSource Source) noexcept
{
    switch (Source)
    {
        case CameraViewpointSource::RearReverse:   return "REAR WIDE CAM";
        case CameraViewpointSource::FrontSplitter: return "FRONT SPLITTER CAM";
        case CameraViewpointSource::QuarterWheel:  return "DRIFT QUARTER CAM";
        default:                                   return "REAR WIDE CAM";
    }
}

} // namespace

void CenterConsoleHmiEncoder::Initialize() noexcept
{
    PageSlideMotion_  = {};
    ArcadeLaneMotion_ = {};
    HitRegions_.clear();
    SampleAccumSeconds_ = 0.0;
    RingSamples_.fill(0.25f);
    WaveformTexelsRgba8_.assign(static_cast<std::size_t>(WaveformSampleCount) * WaveformChannelCount * 4u, 64u);
}

void CenterConsoleHmiEncoder::AdvanceApplicationTimeline(
    float                        DeltaSeconds,
    HmiInteractiveConfiguration& InOutConfiguration) noexcept
{
    const float Dt = std::clamp(DeltaSeconds, 0.0f, 0.05f);

    // 1. App Market live asynchronous package download & installation progression
    if (InOutConfiguration.MarketDownloadingSlot >= 0 && InOutConfiguration.MarketDownloadingSlot < 6)
    {
        InOutConfiguration.MarketDownloadProgress01 += Dt * 0.68f;
        if (InOutConfiguration.MarketDownloadProgress01 >= 1.0f)
        {
            const uint8_t BitMask = static_cast<uint8_t>(1u << static_cast<uint8_t>(InOutConfiguration.MarketDownloadingSlot));
            InOutConfiguration.MarketInstalledMask |= BitMask;
            InOutConfiguration.MarketDownloadingSlot    = -1;
            InOutConfiguration.MarketDownloadProgress01 = 0.0f;
        }
    }

    // 2. Playable 60-FPS Neon Highway Racer simulation when Game Center app is open
    if (InOutConfiguration.ActivePage == HmiPageCategory::ArcadeRacerApp && !InOutConfiguration.ArcadeRoundOver)
    {
        if (InOutConfiguration.ArcadeBoostRemainingSec > 0.0f)
        {
            InOutConfiguration.ArcadeBoostRemainingSec = std::max(0.0f, InOutConfiguration.ArcadeBoostRemainingSec - Dt);
        }
        if (InOutConfiguration.ArcadeHitCooldownSec > 0.0f)
        {
            InOutConfiguration.ArcadeHitCooldownSec = std::max(0.0f, InOutConfiguration.ArcadeHitCooldownSec - Dt);
        }

        const float SpeedScale = (InOutConfiguration.ArcadeBoostRemainingSec > 0.0f) ? 0.78f : 0.44f;
        InOutConfiguration.ArcadeRoadScroll01 = std::fmod(InOutConfiguration.ArcadeRoadScroll01 + Dt * SpeedScale * 3.4f, 1.0f);

        auto NextLaneRng = [&]() noexcept -> uint8_t
        {
            InOutConfiguration.ArcadeSpawnSeed = InOutConfiguration.ArcadeSpawnSeed * 1664525u + 1013904223u;
            return static_cast<uint8_t>((InOutConfiguration.ArcadeSpawnSeed >> 16u) % 3u);
        };

        for (std::size_t Slot = 0u; Slot < 3u; ++Slot)
        {
            float& Prog = InOutConfiguration.ArcadeTrafficProgress01[Slot];
            Prog += Dt * SpeedScale * (0.72f + 0.14f * static_cast<float>(Slot));

            // Player bumper zone [0.79 .. 0.89]
            if (Prog >= 0.79f && Prog <= 0.89f &&
                static_cast<int8_t>(InOutConfiguration.ArcadeTrafficLane[Slot]) == InOutConfiguration.ArcadePlayerLane)
            {
                if (InOutConfiguration.ArcadeBoostRemainingSec > 0.0f)
                {
                    InOutConfiguration.ArcadeScorePoints += 75u;
                    Prog = 1.18f;
                }
                else if (InOutConfiguration.ArcadeHitCooldownSec <= 0.0f)
                {
                    InOutConfiguration.ArcadeHitCooldownSec = 0.85f;
                    if (InOutConfiguration.ArcadeShieldCount > 0u)
                    {
                        --InOutConfiguration.ArcadeShieldCount;
                    }
                    if (InOutConfiguration.ArcadeShieldCount == 0u)
                    {
                        InOutConfiguration.ArcadeRoundOver  = true;
                        InOutConfiguration.ArcadeBestPoints = std::max(
                            InOutConfiguration.ArcadeBestPoints, InOutConfiguration.ArcadeScorePoints);
                    }
                }
            }

            if (Prog > 1.12f)
            {
                Prog = -0.08f;
                uint8_t CandidateLane = NextLaneRng();
                const uint8_t OtherA  = InOutConfiguration.ArcadeTrafficLane[(Slot + 1u) % 3u];
                const uint8_t OtherB  = InOutConfiguration.ArcadeTrafficLane[(Slot + 2u) % 3u];
                if (OtherA != OtherB && CandidateLane != OtherA && CandidateLane != OtherB)
                {
                    CandidateLane = OtherA; // Guarantee at least one open lane for fair skill play
                }
                InOutConfiguration.ArcadeTrafficLane[Slot] = CandidateLane;
                InOutConfiguration.ArcadeScorePoints += 30u;
                InOutConfiguration.ArcadeBestPoints = std::max(
                    InOutConfiguration.ArcadeBestPoints, InOutConfiguration.ArcadeScorePoints);
            }
        }

        InOutConfiguration.ArcadeBonusOrbProgress01 += Dt * SpeedScale * 0.82f;
        if (InOutConfiguration.ArcadeBonusOrbProgress01 >= 0.77f &&
            InOutConfiguration.ArcadeBonusOrbProgress01 <= 0.91f &&
            static_cast<int8_t>(InOutConfiguration.ArcadeBonusOrbLane) == InOutConfiguration.ArcadePlayerLane)
        {
            InOutConfiguration.ArcadeScorePoints       += 150u;
            InOutConfiguration.ArcadeBoostRemainingSec  = 2.5f;
            InOutConfiguration.ArcadeBonusOrbProgress01 = -0.22f;
            InOutConfiguration.ArcadeBonusOrbLane       = NextLaneRng();
            InOutConfiguration.ArcadeBestPoints         = std::max(
                InOutConfiguration.ArcadeBestPoints, InOutConfiguration.ArcadeScorePoints);
        }
        else if (InOutConfiguration.ArcadeBonusOrbProgress01 > 1.14f)
        {
            InOutConfiguration.ArcadeBonusOrbProgress01 = -0.18f;
            InOutConfiguration.ArcadeBonusOrbLane       = NextLaneRng();
        }
    }
}

void CenterConsoleHmiEncoder::AdvanceWaveformSamples(const VehicleInstrumentReading& Reading) noexcept
{
    if (WaveformTexelsRgba8_.empty())
    {
        Initialize();
    }

    SampleAccumSeconds_ += std::clamp(static_cast<double>(Reading.DeltaSeconds), 0.0, 0.1);
    if (SampleAccumSeconds_ < (1.0 / 30.0))
    {
        return;
    }
    SampleAccumSeconds_ = 0.0;

    const float NormRpm   = std::clamp(Reading.EngineRpm / std::max(1000.0f, Reading.MaximumRpm), 0.0f, 1.0f);
    const float NormSpeed = std::clamp(Reading.SpeedKph / 280.0f, 0.0f, 1.0f);
    const float NormBoost = std::clamp((Reading.TurboBoostBar + 0.4f) / 2.0f, 0.0f, 1.0f);
    const float NormLatG  = std::clamp(0.5f + Reading.LateralG * 0.32f, 0.0f, 1.0f);
    const float Fresh[4]  { NormRpm, NormSpeed, NormBoost, NormLatG };

    for (uint32_t Row = 0u; Row < WaveformChannelCount; ++Row)
    {
        const uint32_t Base = Row * WaveformSampleCount;
        for (uint32_t Col = 0u; Col + 1u < WaveformSampleCount; ++Col)
        {
            RingSamples_[Base + Col] = RingSamples_[Base + Col + 1u];
        }
        RingSamples_[Base + WaveformSampleCount - 1u] = Fresh[Row];

        for (uint32_t Col = 0u; Col < WaveformSampleCount; ++Col)
        {
            const uint8_t Quant = static_cast<uint8_t>(std::lround(RingSamples_[Base + Col] * 255.0f));
            const std::size_t Idx = (static_cast<std::size_t>(Row) * WaveformSampleCount + Col) * 4u;
            WaveformTexelsRgba8_[Idx + 0u] = Quant;
            WaveformTexelsRgba8_[Idx + 1u] = Quant;
            WaveformTexelsRgba8_[Idx + 2u] = Quant;
            WaveformTexelsRgba8_[Idx + 3u] = 255u;
        }
    }
}

void CenterConsoleHmiEncoder::EncodeSurface(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration)
{
    OutBuffer.ResetEntries();
    HitRegions_.clear();

    LastWidthPx_        = OutBuffer.QueryWidthPx();
    LastHeightPx_       = OutBuffer.QueryHeightPx();
    const float WidthF  = static_cast<float>(LastWidthPx_);
    const float HeightF = static_cast<float>(LastHeightPx_);
    const float Dt      = std::clamp(Reading.DeltaSeconds, 1.0f / 240.0f, 0.05f);

    const RgbaColor Accent = QueryProfileAccent(Configuration.DriveProfile);

    // 1. Deep Automotive OLED Tablet Canvas
    PanelBoxParameters ScreenBg {};
    ScreenBg.CenterX        = 0.5f * WidthF;
    ScreenBg.CenterY        = 0.5f * HeightF;
    ScreenBg.WidthPx        = WidthF;
    ScreenBg.HeightPx       = HeightF;
    ScreenBg.CornerRadiusPx = 24.0f;
    ScreenBg.Gradient       = BoxGradientDirection::VerticalLinear;
    ScreenBg.PrimaryColor   = { 0.055f, 0.064f, 0.080f, 1.0f };
    ScreenBg.SecondaryColor = { 0.030f, 0.035f, 0.045f, 1.0f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, ScreenBg);

    // 2. Top Status Header Bar (Y = 0..54)
    PanelBoxParameters HeaderBar {};
    HeaderBar.CenterX           = 0.5f * WidthF;
    HeaderBar.CenterY           = 28.0f;
    HeaderBar.WidthPx           = WidthF - 24.0f;
    HeaderBar.HeightPx          = 40.0f;
    HeaderBar.CornerRadiusPx    = 14.0f;
    HeaderBar.BorderThicknessPx = 1.0f;
    HeaderBar.PrimaryColor      = { 0.082f, 0.095f, 0.118f, 0.96f };
    HeaderBar.SecondaryColor    = { 0.18f, 0.22f, 0.28f, 0.80f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, HeaderBar);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "FRONTIER VEHICLE OS  2.4", 34.0f, 28.0f, 14.0f,
        Accent, TextHorizontalAlign::Left, 1.4f);

    char TelemetryHeader[80] {};
    std::snprintf(
        TelemetryHeader, sizeof(TelemetryHeader),
        "%3.0f KM/H   |   %4.0f RPM   |   CABIN %0.1fC   |   5G GPS",
        Reading.SpeedKph, Reading.EngineRpm, Configuration.DriverTempCelsius);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, TelemetryHeader, WidthF - 34.0f, 28.0f, 13.0f,
        { 0.78f, 0.85f, 0.94f, 0.94f }, TextHorizontalAlign::Right, 1.1f);

    // 3. Persistent Left Navigation Dock Rail (X = 14..188, Y = 58..636)
    PanelBoxParameters LeftRail {};
    LeftRail.CenterX           = 100.0f;
    LeftRail.CenterY           = 348.0f;
    LeftRail.WidthPx           = 172.0f;
    LeftRail.HeightPx          = 576.0f;
    LeftRail.CornerRadiusPx    = 18.0f;
    LeftRail.BorderThicknessPx = 1.0f;
    LeftRail.PrimaryColor      = { 0.074f, 0.085f, 0.105f, 0.96f };
    LeftRail.SecondaryColor    = { 0.17f, 0.20f, 0.25f, 0.85f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, LeftRail);

    struct RailPageSpec
    {
        HmiPageCategory Page;
        HmiTouchCommand Cmd;
        const char*     Title;
        const char*     Sub;
    };
    static constexpr RailPageSpec Pages[5] {
        { HmiPageCategory::RouteNavigation, HmiTouchCommand::SelectPageNavigation, "NAVIGATION", "VECTOR ROUTE" },
        { HmiPageCategory::VehicleDynamics, HmiTouchCommand::SelectPageDynamics,   "DYNAMICS",   "CHASSIS & DYNO" },
        { HmiPageCategory::CabinClimate,    HmiTouchCommand::SelectPageClimate,    "CLIMATE",    "AIR & SEATS" },
        { HmiPageCategory::CameraTelemetry, HmiTouchCommand::SelectPageCamera,     "CAMERAS",    "FEED & SCOPE" },
        { HmiPageCategory::MediaAcoustics,  HmiTouchCommand::SelectPageMedia,      "MEDIA",      "AUDIO STAGE" },
    };

    for (int Idx = 0; Idx < 5; ++Idx)
    {
        const float BtnY = 112.0f + static_cast<float>(Idx) * 82.0f;
        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, Pages[Idx].Cmd,
            100.0f, BtnY, 150.0f, 68.0f, Pages[Idx].Title, Pages[Idx].Sub,
            Configuration.ActivePage == Pages[Idx].Page,
            Configuration.HoveredCommand == Pages[Idx].Cmd,
            Accent);
    }

    // Quick Android App Suite Launcher & Cluster-Design Switcher at bottom of Left Rail
    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::OpenAppLauncherGrid,
        100.0f, 526.0f, 150.0f, 54.0f, "ALL APPS", "ANDROID GRID",
        Configuration.ActivePage >= HmiPageCategory::AppLauncherHome,
        Configuration.HoveredCommand == HmiTouchCommand::OpenAppLauncherGrid, Accent);

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::CycleClusterTheme,
        100.0f, 592.0f, 150.0f, 50.0f, "CLUSTER UI", QueryClusterThemeLabel(Configuration.ClusterTheme),
        false, Configuration.HoveredCommand == HmiTouchCommand::CycleClusterTheme, Accent);

    // 4. Persistent Bottom Climate & Android OS Navigation Bar (Y = 648..708)
    PanelBoxParameters BottomDock {};
    BottomDock.CenterX           = 0.5f * WidthF;
    BottomDock.CenterY           = 678.0f;
    BottomDock.WidthPx           = WidthF - 24.0f;
    BottomDock.HeightPx          = 56.0f;
    BottomDock.CornerRadiusPx    = 16.0f;
    BottomDock.BorderThicknessPx = 1.0f;
    BottomDock.PrimaryColor      = { 0.080f, 0.092f, 0.114f, 0.96f };
    BottomDock.SecondaryColor    = { 0.19f, 0.23f, 0.29f, 0.85f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, BottomDock);

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::DriverTempDown,
        58.0f, 678.0f, 50.0f, 40.0f, "-", "", false,
        Configuration.HoveredCommand == HmiTouchCommand::DriverTempDown, Accent);

    char DrvTemp[24] {};
    std::snprintf(DrvTemp, sizeof(DrvTemp), "DRV %0.1fC", Configuration.DriverTempCelsius);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, DrvTemp, 152.0f, 678.0f, 14.5f,
        { 0.94f, 0.97f, 1.0f, 1.0f }, TextHorizontalAlign::Center, 0.9f);

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::DriverTempUp,
        246.0f, 678.0f, 50.0f, 40.0f, "+", "", false,
        Configuration.HoveredCommand == HmiTouchCommand::DriverTempUp, Accent);

    // Center Android Automotive System Navigation Trio (< BACK | APPS HOME | CAR STUDIO) + Fan
    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::AndroidNavigateBack,
        366.0f, 678.0f, 118.0f, 40.0f, "< BACK", "", false,
        Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack, Accent);

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::OpenAppLauncherGrid,
        516.0f, 678.0f, 148.0f, 40.0f, "APPS HOME", "",
        Configuration.ActivePage == HmiPageCategory::AppLauncherHome,
        Configuration.HoveredCommand == HmiTouchCommand::OpenAppLauncherGrid, Accent);

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::LaunchCarCustomizerApp,
        694.0f, 678.0f, 156.0f, 40.0f, "CAR STUDIO", "",
        Configuration.ActivePage == HmiPageCategory::VehicleCustomizerApp,
        Configuration.HoveredCommand == HmiTouchCommand::LaunchCarCustomizerApp, Accent);

    char FanBuf[24] {};
    std::snprintf(FanBuf, sizeof(FanBuf), "FAN %u/7", Configuration.CabinFanLevel);
    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::FanSpeedStep,
        872.0f, 678.0f, 132.0f, 40.0f, FanBuf, "", Configuration.CabinFanLevel > 0u,
        Configuration.HoveredCommand == HmiTouchCommand::FanSpeedStep, Accent);

    // Passenger Temp Controls on right of dock
    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::PassengerTempDown,
        1030.0f, 678.0f, 50.0f, 40.0f, "-", "", false,
        Configuration.HoveredCommand == HmiTouchCommand::PassengerTempDown, Accent);

    char PasTemp[24] {};
    std::snprintf(PasTemp, sizeof(PasTemp), "PAS %0.1fC", Configuration.PassengerTempCelsius);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, PasTemp, 1126.0f, 678.0f, 14.5f,
        { 0.94f, 0.97f, 1.0f, 1.0f }, TextHorizontalAlign::Center, 0.9f);

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::PassengerTempUp,
        1222.0f, 678.0f, 50.0f, 40.0f, "+", "", false,
        Configuration.HoveredCommand == HmiTouchCommand::PassengerTempUp, Accent);

    // 5. Main Interactive Page Viewport (X = 200..1266, Y = 60..636) with smooth Android spring slide
    const float TargetPageIdx = static_cast<float>(Configuration.ActivePage);
    const float SmoothPageIdx = PageSlideMotion_.AdvanceMotion(TargetPageIdx, 24.0f, 0.88f, Dt);
    const float SlideOffsetX  = std::clamp((TargetPageIdx - SmoothPageIdx) * 48.0f, -96.0f, 96.0f);

    OutBuffer.PushClipRegion({ 198.0f, 58.0f, 1266.0f, 638.0f });

    switch (Configuration.ActivePage)
    {
        case HmiPageCategory::RouteNavigation:
            EncodeRouteNavigationPage(OutBuffer, Typeface, Reading, Configuration, 202.0f + SlideOffsetX, 62.0f);
            break;
        case HmiPageCategory::CabinClimate:
            EncodeCabinClimatePage(OutBuffer, Typeface, Reading, Configuration, 202.0f + SlideOffsetX, 62.0f);
            break;
        case HmiPageCategory::CameraTelemetry:
            EncodeCameraTelemetryPage(OutBuffer, Typeface, Reading, Configuration, 202.0f + SlideOffsetX, 62.0f);
            break;
        case HmiPageCategory::MediaAcoustics:
            EncodeMediaAcousticsPage(OutBuffer, Typeface, Reading, Configuration, 202.0f + SlideOffsetX, 62.0f);
            break;
        case HmiPageCategory::AppLauncherHome:
            EncodeAppLauncherPage(OutBuffer, Typeface, Reading, Configuration, 202.0f + SlideOffsetX, 62.0f);
            break;
        case HmiPageCategory::VehicleCustomizerApp:
            EncodeVehicleCustomizerPage(OutBuffer, Typeface, Reading, Configuration, 202.0f + SlideOffsetX, 62.0f);
            break;
        case HmiPageCategory::EditorialFeedApp:
            EncodeEditorialFeedPage(OutBuffer, Typeface, Reading, Configuration, 202.0f + SlideOffsetX, 62.0f);
            break;
        case HmiPageCategory::ApplicationMarketApp:
            EncodeApplicationMarketPage(OutBuffer, Typeface, Reading, Configuration, 202.0f + SlideOffsetX, 62.0f);
            break;
        case HmiPageCategory::ArcadeRacerApp:
            EncodeArcadeRacerPage(OutBuffer, Typeface, Reading, Configuration, 202.0f + SlideOffsetX, 62.0f);
            break;
        case HmiPageCategory::ThemeStudioApp:
            EncodeThemeStudioPage(OutBuffer, Typeface, Reading, Configuration, 202.0f + SlideOffsetX, 62.0f);
            break;
        case HmiPageCategory::TelemetryStorageApp:
            EncodeTelemetryStoragePage(OutBuffer, Typeface, Reading, Configuration, 202.0f + SlideOffsetX, 62.0f);
            break;
        case HmiPageCategory::VehicleDynamics:
        default:
            EncodeVehicleDynamicsPage(OutBuffer, Typeface, Reading, Configuration, 202.0f + SlideOffsetX, 62.0f);
            break;
    }

    OutBuffer.PopClipRegion();
}

void CenterConsoleHmiEncoder::EncodeRouteNavigationPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration,
    float                              OriginX,
    float                              OriginY)
{
    const RgbaColor Accent = QueryProfileAccent(Configuration.DriveProfile);

    // Vector Road Chart Surface
    PanelBoxParameters ChartPanel {};
    ChartPanel.CenterX           = OriginX + 530.0f;
    ChartPanel.CenterY           = OriginY + 286.0f;
    ChartPanel.WidthPx           = 1056.0f;
    ChartPanel.HeightPx          = 568.0f;
    ChartPanel.CornerRadiusPx    = 20.0f;
    ChartPanel.BorderThicknessPx = 1.2f;
    ChartPanel.Gradient          = BoxGradientDirection::RadialCenter;
    ChartPanel.PrimaryColor      = { 0.068f, 0.092f, 0.125f, 0.98f };
    ChartPanel.SecondaryColor    = { 0.042f, 0.054f, 0.074f, 0.98f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, ChartPanel);

    const float Zoom = std::clamp(Configuration.NavigationZoomLevel, 0.5f, 2.2f);
    const float ScrollShift = std::fmod(static_cast<float>(Reading.ElapsedSeconds) * (12.0f + Reading.SpeedKph * 0.45f), 110.0f);

    // Secondary vector road grid curves
    const RgbaColor RoadMinor { 0.15f, 0.20f, 0.27f, 0.85f };
    for (int GridIdx = -2; GridIdx <= 3; ++GridIdx)
    {
        const float Gy = OriginY + 280.0f + (static_cast<float>(GridIdx) * 110.0f + ScrollShift - 55.0f) * Zoom;
        ModularGaugeComponents::AppendQuadraticBezier(
            OutBuffer,
            OriginX + 40.0f, Gy + 24.0f,
            OriginX + 520.0f, Gy - 18.0f,
            OriginX + 1020.0f, Gy + 32.0f,
            4.5f, RoadMinor, RoadMinor);
    }

    // Main Circuit / Highway Loop + Active Highlighted Navigation Route
    const float Cx = OriginX + 580.0f;
    const float Cy = OriginY + 320.0f;
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer, Cx - 280.0f * Zoom, Cy + 210.0f, Cx - 110.0f * Zoom, Cy + 40.0f, Cx, Cy,
        11.0f, { 0.16f, 0.22f, 0.30f, 0.95f }, { 0.16f, 0.22f, 0.30f, 0.95f });
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer, Cx, Cy, Cx + 135.0f * Zoom, Cy - 55.0f, Cx + 290.0f * Zoom, Cy - 210.0f,
        11.0f, { 0.16f, 0.22f, 0.30f, 0.95f }, { 0.16f, 0.22f, 0.30f, 0.95f });

    // Glowing Cyan-to-Mint Active Navigation Polyline
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer, Cx - 240.0f * Zoom, Cy + 185.0f, Cx - 95.0f * Zoom, Cy + 36.0f, Cx, Cy,
        5.0f, { 0.18f, 0.78f, 1.0f, 0.55f }, Accent);
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer, Cx, Cy, Cx + 135.0f * Zoom, Cy - 55.0f, Cx + 280.0f * Zoom, Cy - 200.0f,
        5.5f, Accent, { 0.26f, 0.96f, 1.0f, 1.0f });

    // Vehicle Live Position & Heading Chevron + Radar Range Ring
    ModularGaugeComponents::AppendCollimatedReticle(
        OutBuffer, Cx, Cy, 58.0f, 1.2f, 0.0f, 0.0f, 4.0f,
        { 0.24f, 0.84f, 0.98f, 0.38f }, Accent);
    ModularGaugeComponents::AppendChevronSignal(
        OutBuffer, Cx, Cy, 16.0f, 4.0f, 10.0f, -0.52f + Reading.SteeringNormalized * 0.35f, 9.0f,
        { 0.96f, 1.0f, 1.0f, 1.0f });

    // Floating Left Turn-by-Turn Guidance Panel
    PanelBoxParameters TurnTile {};
    TurnTile.CenterX           = OriginX + 190.0f;
    TurnTile.CenterY           = OriginY + 150.0f;
    TurnTile.WidthPx           = 328.0f;
    TurnTile.HeightPx          = 220.0f;
    TurnTile.CornerRadiusPx    = 18.0f;
    TurnTile.BorderThicknessPx = 1.5f;
    TurnTile.PrimaryColor      = { 0.075f, 0.090f, 0.115f, 0.94f };
    TurnTile.SecondaryColor    = Accent;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, TurnTile);

    ModularGaugeComponents::AppendChevronSignal(
        OutBuffer, OriginX + 86.0f, OriginY + 114.0f, 22.0f, 4.5f, 12.0f, -0.35f, 7.0f, Accent);

    char DistStr[32] {};
    std::snprintf(DistStr, sizeof(DistStr), "%3.0f M", Reading.Navigation.DistanceToTurnMeters);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, DistStr, OriginX + 138.0f, OriginY + 106.0f, 32.0f,
        { 0.98f, 1.0f, 1.0f, 1.0f }, TextHorizontalAlign::Left, 1.0f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, Reading.Navigation.NextStreetLabel, OriginX + 52.0f, OriginY + 166.0f, 14.5f,
        Accent, TextHorizontalAlign::Left, 1.1f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, Reading.Navigation.EtaLabel, OriginX + 52.0f, OriginY + 206.0f, 13.5f,
        { 0.68f, 0.78f, 0.88f, 0.92f }, TextHorizontalAlign::Left, 1.1f);

    // Map Zoom +/- Touch Controls
    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::RouteZoomIn,
        OriginX + 990.0f, OriginY + 452.0f, 72.0f, 52.0f, "ZOOM +", "",
        false, Configuration.HoveredCommand == HmiTouchCommand::RouteZoomIn, Accent);
    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::RouteZoomOut,
        OriginX + 990.0f, OriginY + 518.0f, 72.0f, 52.0f, "ZOOM -", "",
        false, Configuration.HoveredCommand == HmiTouchCommand::RouteZoomOut, Accent);
}

void CenterConsoleHmiEncoder::EncodeVehicleDynamicsPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration,
    float                              OriginX,
    float                              OriginY)
{
    const RgbaColor Accent = QueryProfileAccent(Configuration.DriveProfile);

    // Top Row: 4 Drive Mode Interactive Tiles
    struct ModeBtn
    {
        VehicleDriveProfile Mode;
        HmiTouchCommand     Cmd;
        const char*         Name;
        const char*         Detail;
    };
    static constexpr ModeBtn Modes[4] {
        { VehicleDriveProfile::Comfort, HmiTouchCommand::SelectDriveComfort, "COMFORT", "PLUSH DAMPER" },
        { VehicleDriveProfile::Sport,   HmiTouchCommand::SelectDriveSport,   "SPORT",   "SHARP THROTTLE" },
        { VehicleDriveProfile::Track,   HmiTouchCommand::SelectDriveTrack,   "TRACK",   "MAX AERO + RACE" },
        { VehicleDriveProfile::Drift,   HmiTouchCommand::SelectDriveDrift,   "DRIFT",   "REAR BIAS SLIP" },
    };
    for (int Idx = 0; Idx < 4; ++Idx)
    {
        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, Modes[Idx].Cmd,
            OriginX + 136.0f + static_cast<float>(Idx) * 262.0f, OriginY + 46.0f,
            246.0f, 78.0f, Modes[Idx].Name, Modes[Idx].Detail,
            Configuration.DriveProfile == Modes[Idx].Mode,
            Configuration.HoveredCommand == Modes[Idx].Cmd,
            QueryProfileAccent(Modes[Idx].Mode));
    }

    // Left Pod: Live 4-Corner Chassis Thermal, Load & Assist Toggles
    PanelBoxParameters ChassisPanel {};
    ChassisPanel.CenterX           = OriginX + 260.0f;
    ChassisPanel.CenterY           = OriginY + 336.0f;
    ChassisPanel.WidthPx           = 496.0f;
    ChassisPanel.HeightPx          = 464.0f;
    ChassisPanel.CornerRadiusPx    = 20.0f;
    ChassisPanel.BorderThicknessPx = 1.2f;
    ChassisPanel.PrimaryColor      = { 0.072f, 0.084f, 0.106f, 0.96f };
    ChassisPanel.SecondaryColor    = { 0.18f, 0.22f, 0.28f, 0.85f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, ChassisPanel);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "PACEJKA MF6.1 TYRE & CHASSIS TELEMETRY", OriginX + 260.0f, OriginY + 132.0f, 14.0f,
        Accent, TextHorizontalAlign::Center, 1.2f);

    const float CarCx = OriginX + 260.0f;
    const float CarCy = OriginY + 294.0f;
    ModularGaugeComponents::AppendChassisThermalZone(
        OutBuffer, CarCx, CarCy, 120.0f, 236.0f,
        { 0.11f, 0.13f, 0.17f, 0.96f }, Accent);

    static constexpr const char* CornerNames[4] { "FL", "FR", "RL", "RR" };
    static constexpr float       Dx[4]          { -70.0f, 70.0f, -70.0f, 70.0f };
    static constexpr float       Dy[4]          { -68.0f, -68.0f, 72.0f, 72.0f };
    for (std::size_t Idx = 0u; Idx < 4u; ++Idx)
    {
        const auto& C = Reading.Corners[Idx];
        PanelBoxParameters Pad {};
        Pad.CenterX        = CarCx + Dx[Idx];
        Pad.CenterY        = CarCy + Dy[Idx];
        Pad.WidthPx        = 28.0f;
        Pad.HeightPx       = 50.0f;
        Pad.CornerRadiusPx = 7.0f;
        Pad.HaloRadiusPx   = (C.CombinedSlipRatio > 0.18f) ? 8.0f : 2.0f;
        Pad.PrimaryColor   = ModularGaugeComponents::EvaluateThermalGradientColor(C.TreadTemperatureCelsius);
        Pad.SecondaryColor = Pad.PrimaryColor;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Pad);

        const float TextX = CarCx + ((Idx & 1u) != 0u ? 104.0f : -104.0f);
        const auto  Align = ((Idx & 1u) != 0u) ? TextHorizontalAlign::Left : TextHorizontalAlign::Right;
        char LineA[32] {};
        std::snprintf(LineA, sizeof(LineA), "%s %2.0fC  %0.2fB", CornerNames[Idx], C.TreadTemperatureCelsius, C.PressureBar);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, LineA, TextX, Pad.CenterY - 10.0f, 12.5f,
            { 0.92f, 0.96f, 1.0f, 0.95f }, Align, 0.8f);

        char LineB[32] {};
        std::snprintf(LineB, sizeof(LineB), "%4.0fN SLIP %2.0f%%", C.VerticalLoadNewtons, C.CombinedSlipRatio * 100.0f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, LineB, TextX, Pad.CenterY + 10.0f, 11.0f,
            { 0.58f, 0.68f, 0.80f, 0.9f }, Align, 0.7f);
    }

    // Chassis Assist Toggles along bottom of Left Pod
    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::ToggleStabilityEsc,
        OriginX + 108.0f, OriginY + 516.0f, 148.0f, 56.0f, "ESC", Configuration.StabilityEscEnabled ? "ENGAGED" : "OFF",
        Configuration.StabilityEscEnabled, Configuration.HoveredCommand == HmiTouchCommand::ToggleStabilityEsc, Accent);
    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::ToggleTractionTcs,
        OriginX + 260.0f, OriginY + 516.0f, 148.0f, 56.0f, "TCS", Configuration.TractionTcsEnabled ? "SPORT" : "DRIFT",
        Configuration.TractionTcsEnabled, Configuration.HoveredCommand == HmiTouchCommand::ToggleTractionTcs, Accent);
    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::ToggleAeroWing,
        OriginX + 412.0f, OriginY + 516.0f, 148.0f, 56.0f, "ACTIVE AERO", Configuration.ActiveAeroEnabled ? "DEPLOYED" : "STOWED",
        Configuration.ActiveAeroEnabled, Configuration.HoveredCommand == HmiTouchCommand::ToggleAeroWing, Accent);

    // Right Pod: Analytical GPU Bezier Powertrain Dyno Curve + Live Operating Point
    PanelBoxParameters DynoPanel = ChassisPanel;
    DynoPanel.CenterX = OriginX + 794.0f;
    DynoPanel.WidthPx = 536.0f;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, DynoPanel);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "POWERTRAIN DYNO CURVE | LIVE OPERATING POINT", OriginX + 794.0f, OriginY + 132.0f, 14.0f,
        Accent, TextHorizontalAlign::Center, 1.2f);

    const float PlotLeft   = OriginX + 566.0f;
    const float PlotRight  = OriginX + 1022.0f;
    const float PlotBottom = OriginY + 420.0f;
    const float PlotTop    = OriginY + 180.0f;

    // Torque curve (two smooth quadratic Bezier spans)
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer,
        PlotLeft, PlotBottom - 70.0f,
        PlotLeft + 140.0f, PlotTop + 18.0f,
        PlotLeft + 260.0f, PlotTop + 28.0f,
        3.2f, { 0.22f, 0.82f, 1.0f, 0.95f }, Accent);
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer,
        PlotLeft + 260.0f, PlotTop + 28.0f,
        PlotLeft + 370.0f, PlotTop + 38.0f,
        PlotRight, PlotBottom - 92.0f,
        3.2f, Accent, { 1.0f, 0.36f, 0.28f, 0.95f });

    // Power curve (rising to redline peak)
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer,
        PlotLeft, PlotBottom - 20.0f,
        PlotLeft + 250.0f, PlotBottom - 110.0f,
        PlotRight, PlotTop + 16.0f,
        2.6f, { 0.98f, 0.72f, 0.20f, 0.75f }, { 1.0f, 0.30f, 0.30f, 1.0f });

    // Live RPM cursor along dyno plot
    const float RpmNorm = std::clamp(Reading.EngineRpm / std::max(1000.0f, Reading.MaximumRpm), 0.0f, 1.0f);
    const float LiveX   = PlotLeft + (PlotRight - PlotLeft) * RpmNorm;
    PanelBoxParameters CursorLine {};
    CursorLine.CenterX        = LiveX;
    CursorLine.CenterY        = 0.5f * (PlotTop + PlotBottom);
    CursorLine.WidthPx        = 2.5f;
    CursorLine.HeightPx       = PlotBottom - PlotTop;
    CursorLine.CornerRadiusPx = 1.2f;
    CursorLine.HaloRadiusPx   = 5.0f;
    CursorLine.PrimaryColor   = Accent;
    CursorLine.SecondaryColor = Accent;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, CursorLine);

    const float OneMinusR = 1.0f - RpmNorm;
    const float LivePowerY =
        OneMinusR * OneMinusR * (PlotBottom - 20.0f) +
        2.0f * OneMinusR * RpmNorm * (PlotBottom - 110.0f) +
        RpmNorm * RpmNorm * (PlotTop + 16.0f);
    PanelBoxParameters PowerDot {};
    PowerDot.CenterX           = LiveX;
    PowerDot.CenterY           = LivePowerY;
    PowerDot.WidthPx           = 13.0f;
    PowerDot.HeightPx          = 13.0f;
    PowerDot.CornerRadiusPx    = 6.5f;
    PowerDot.BorderThicknessPx = 2.0f;
    PowerDot.HaloRadiusPx      = 9.0f;
    PowerDot.PrimaryColor      = { 1.0f, 0.42f, 0.28f, 1.0f };
    PowerDot.SecondaryColor    = { 1.0f, 1.0f, 1.0f, 1.0f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, PowerDot);

    char DynoReadout[80] {};
    std::snprintf(
        DynoReadout, sizeof(DynoReadout),
        "%4.0f RPM   |   %3.0f NM TORQUE   |   %3.0f KW POWER   |   %+0.2f BAR",
        Reading.EngineRpm, Reading.EngineTorqueNm, Reading.EnginePowerKw, Reading.TurboBoostBar);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, DynoReadout, OriginX + 794.0f, OriginY + 472.0f, 13.5f,
        { 0.90f, 0.95f, 1.0f, 0.96f }, TextHorizontalAlign::Center, 1.0f);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "DAMPER STIFFNESS", OriginX + 640.0f, OriginY + 524.0f, 12.0f,
        { 0.62f, 0.72f, 0.84f, 0.9f }, TextHorizontalAlign::Left, 1.0f);
    ModularGaugeComponents::AppendSegmentedMeter(
        OutBuffer, OriginX + 895.0f, OriginY + 524.0f, 240.0f, 14.0f, 14u,
        Configuration.SuspensionStiffness01, 2.5f, 3.0f, false,
        { 0.22f, 0.80f, 0.98f, 1.0f }, Accent);
}

void CenterConsoleHmiEncoder::EncodeCabinClimatePage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration,
    float                              OriginX,
    float                              OriginY)
{
    PanelBoxParameters CabinBox {};
    CabinBox.CenterX           = OriginX + 530.0f;
    CabinBox.CenterY           = OriginY + 286.0f;
    CabinBox.WidthPx           = 1056.0f;
    CabinBox.HeightPx          = 568.0f;
    CabinBox.CornerRadiusPx    = 20.0f;
    CabinBox.BorderThicknessPx = 1.2f;
    CabinBox.PrimaryColor      = { 0.068f, 0.082f, 0.104f, 0.98f };
    CabinBox.SecondaryColor    = { 0.18f, 0.22f, 0.28f, 0.85f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, CabinBox);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "DUAL-ZONE CABIN CLIMATE & LAMINAR AIR STREAMLINES",
        OriginX + 530.0f, OriginY + 42.0f, 16.0f,
        { 0.86f, 0.93f, 1.0f, 0.96f }, TextHorizontalAlign::Center, 1.4f);

    // Cabin Top-Down Silhouette in center
    const float Cx = OriginX + 530.0f;
    const float Cy = OriginY + 306.0f;
    ModularGaugeComponents::AppendChassisThermalZone(
        OutBuffer, Cx, Cy, 230.0f, 410.0f,
        { 0.10f, 0.12f, 0.16f, 0.96f }, { 0.30f, 0.44f, 0.58f, 0.90f });

    // Animated GPU Bezier Air-Streams colored by Driver/Passenger target temperature
    auto TempToStreamColor = [](float TempC) -> RgbaColor
    {
        const float WarmT = std::clamp((TempC - 17.0f) / 10.0f, 0.0f, 1.0f);
        return {
            0.20f + 0.80f * WarmT,
            0.88f - 0.36f * WarmT,
            1.00f - 0.72f * WarmT,
            0.92f,
        };
    };

    const RgbaColor LeftCol  = TempToStreamColor(Configuration.DriverTempCelsius);
    const RgbaColor RightCol = TempToStreamColor(Configuration.PassengerTempCelsius);
    const float     Wave     = std::sin(static_cast<float>(Reading.ElapsedSeconds) * 3.4f) * 18.0f;

    if (Configuration.CabinFanLevel > 0u)
    {
        for (int Lane = 0; Lane < 3; ++Lane)
        {
            const float Offset = (static_cast<float>(Lane) - 1.0f) * 26.0f;
            ModularGaugeComponents::AppendQuadraticBezier(
                OutBuffer,
                Cx - 48.0f + Offset * 0.4f, Cy - 115.0f,
                Cx - 58.0f + Offset + Wave, Cy + 10.0f,
                Cx - 44.0f + Offset * 0.8f, Cy + 135.0f,
                3.2f, LeftCol, { LeftCol.Red, LeftCol.Green, LeftCol.Blue, 0.18f });

            ModularGaugeComponents::AppendQuadraticBezier(
                OutBuffer,
                Cx + 48.0f + Offset * 0.4f, Cy - 115.0f,
                Cx + 58.0f + Offset - Wave, Cy + 10.0f,
                Cx + 44.0f + Offset * 0.8f, Cy + 135.0f,
                3.2f, RightCol, { RightCol.Red, RightCol.Green, RightCol.Blue, 0.18f });
        }
    }

    // Left & Right Zone Large Temperature Readout Pods
    char LeftTempBig[16] {};
    std::snprintf(LeftTempBig, sizeof(LeftTempBig), "%0.1fC", Configuration.DriverTempCelsius);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "DRIVER ZONE", OriginX + 190.0f, OriginY + 190.0f, 14.0f,
        LeftCol, TextHorizontalAlign::Center, 1.4f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, LeftTempBig, OriginX + 190.0f, OriginY + 252.0f, 52.0f,
        { 0.98f, 1.0f, 1.0f, 1.0f }, TextHorizontalAlign::Center, 0.8f, 0.02f, 0.30f, LeftCol);

    char RightTempBig[16] {};
    std::snprintf(RightTempBig, sizeof(RightTempBig), "%0.1fC", Configuration.PassengerTempCelsius);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "PASSENGER ZONE", OriginX + 870.0f, OriginY + 190.0f, 14.0f,
        RightCol, TextHorizontalAlign::Center, 1.4f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, RightTempBig, OriginX + 870.0f, OriginY + 252.0f, 52.0f,
        { 0.98f, 1.0f, 1.0f, 1.0f }, TextHorizontalAlign::Center, 0.8f, 0.02f, 0.30f, RightCol);
}

void CenterConsoleHmiEncoder::EncodeCameraTelemetryPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration,
    float                              OriginX,
    float                              OriginY)
{
    const RgbaColor Accent = QueryProfileAccent(Configuration.DriveProfile);

    // Left: Zero-Readback GPU Auxiliary Camera Viewport + Dynamic Ackermann Trajectory Guidelines
    const float CamCx = OriginX + 310.0f;
    const float CamCy = OriginY + 258.0f;
    const float CamW  = 576.0f;
    const float CamH  = 360.0f;

    ModularGaugeComponents::AppendAuxiliaryCameraRegion(
        OutBuffer, CamCx, CamCy, CamW, CamH, 18.0f, 0.45f);

    // Dynamic steering-bent Ackermann guidelines overlaid directly in the same instanced pass
    const float SteerBend = Reading.SteeringNormalized * 115.0f;
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer,
        CamCx - 170.0f, CamCy + 158.0f,
        CamCx - 125.0f + SteerBend * 0.45f, CamCy + 42.0f,
        CamCx - 76.0f + SteerBend, CamCy - 46.0f,
        3.2f, { 0.24f, 0.96f, 0.68f, 0.92f }, { 1.0f, 0.78f, 0.20f, 0.92f });
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer,
        CamCx + 170.0f, CamCy + 158.0f,
        CamCx + 125.0f + SteerBend * 0.45f, CamCy + 42.0f,
        CamCx + 76.0f + SteerBend, CamCy - 46.0f,
        3.2f, { 0.24f, 0.96f, 0.68f, 0.92f }, { 1.0f, 0.78f, 0.20f, 0.92f });

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, QueryCameraSourceLabel(Configuration.CameraSource),
        CamCx - 262.0f, CamCy - 152.0f, 14.0f, Accent, TextHorizontalAlign::Left, 1.3f);

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::CycleCameraSource,
        CamCx, OriginY + 496.0f, 320.0f, 56.0f, "SWITCH CAMERA FEED", QueryCameraSourceLabel(Configuration.CameraSource),
        true, Configuration.HoveredCommand == HmiTouchCommand::CycleCameraSource, Accent);

    // Right: 4-Channel Real-Time GPU Oscilloscope Strips (RPM, Speed, Boost, Lateral G)
    struct ScopeRow
    {
        const char* Label;
        float       RowUv;
        RgbaColor   Color;
    };
    static constexpr ScopeRow Rows[4] {
        { "ENGINE RPM",   0.125f, { 0.26f, 0.88f, 1.00f, 1.0f } },
        { "SPEED KM/H",   0.375f, { 0.30f, 0.96f, 0.68f, 1.0f } },
        { "TURBO BOOST",  0.625f, { 1.00f, 0.72f, 0.22f, 1.0f } },
        { "LATERAL G",    0.875f, { 0.98f, 0.38f, 0.50f, 1.0f } },
    };

    const float ScopeX = OriginX + 834.0f;
    for (int Idx = 0; Idx < 4; ++Idx)
    {
        const float Sy = OriginY + 86.0f + static_cast<float>(Idx) * 134.0f;
        PanelBoxParameters Bg {};
        Bg.CenterX           = ScopeX;
        Bg.CenterY           = Sy;
        Bg.WidthPx           = 416.0f;
        Bg.HeightPx          = 114.0f;
        Bg.CornerRadiusPx    = 14.0f;
        Bg.BorderThicknessPx = 1.0f;
        Bg.PrimaryColor      = { 0.068f, 0.080f, 0.102f, 0.96f };
        Bg.SecondaryColor    = { 0.18f, 0.22f, 0.28f, 0.80f };
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Bg);

        ModularGaugeComponents::AppendOscilloscopeStrip(
            OutBuffer, ScopeX, Sy + 10.0f, 396.0f, 78.0f, Rows[Idx].RowUv, 1.8f, 0.28f, 10.0f,
            Rows[Idx].Color, Rows[Idx].Color);

        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, Rows[Idx].Label, ScopeX - 192.0f, Sy - 38.0f, 12.0f,
            Rows[Idx].Color, TextHorizontalAlign::Left, 1.1f);
    }
}

void CenterConsoleHmiEncoder::EncodeMediaAcousticsPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration,
    float                              OriginX,
    float                              OriginY)
{
    const RgbaColor Accent = QueryProfileAccent(Configuration.DriveProfile);

    static constexpr const char* TrackTitles[3] {
        "HORIZON TELEMETRY  -  SYNTHESIS STAGE",
        "APEX VELOCITY  -  MIDNIGHT RUN",
        "SOLAR TRANSIT  -  ORBITAL SUITE",
    };

    PanelBoxParameters MediaPod {};
    MediaPod.CenterX           = OriginX + 340.0f;
    MediaPod.CenterY           = OriginY + 286.0f;
    MediaPod.WidthPx           = 636.0f;
    MediaPod.HeightPx          = 520.0f;
    MediaPod.CornerRadiusPx    = 20.0f;
    MediaPod.BorderThicknessPx = 1.2f;
    MediaPod.PrimaryColor      = { 0.072f, 0.084f, 0.106f, 0.96f };
    MediaPod.SecondaryColor    = { 0.18f, 0.22f, 0.28f, 0.85f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, MediaPod);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "LOSSLESS CABIN AUDIO STREAM", OriginX + 340.0f, OriginY + 76.0f, 13.0f,
        Accent, TextHorizontalAlign::Center, 1.4f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, TrackTitles[Configuration.MediaTrackIndex % 3u],
        OriginX + 340.0f, OriginY + 118.0f, 17.5f,
        { 0.96f, 0.99f, 1.0f, 1.0f }, TextHorizontalAlign::Center, 1.0f);

    // 20-Band Dynamic GPU Spectrum Analyzer
    const float TimeS = static_cast<float>(Reading.ElapsedSeconds);
    for (int Band = 0; Band < 20; ++Band)
    {
        const float Phase = TimeS * 5.2f + static_cast<float>(Band) * 0.55f;
        const float Level = Configuration.MediaPlaying
            ? (0.22f + 0.68f * std::fabs(std::sin(Phase) * std::cos(Phase * 0.43f + static_cast<float>(Band))))
            : 0.08f;
        const float Bx = OriginX + 82.0f + static_cast<float>(Band) * 27.0f;
        ModularGaugeComponents::AppendSegmentedMeter(
            OutBuffer, Bx, OriginY + 284.0f, 18.0f, 196.0f, 14u, Level, 3.0f, 2.5f, true,
            { 0.20f, 0.82f, 1.0f, 1.0f }, Accent);
    }

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::ToggleMediaPlayback,
        OriginX + 168.0f, OriginY + 468.0f, 152.0f, 54.0f,
        Configuration.MediaPlaying ? "PAUSE" : "PLAY", "VINYL / BT",
        Configuration.MediaPlaying, Configuration.HoveredCommand == HmiTouchCommand::ToggleMediaPlayback, Accent);

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::NextMediaTrack,
        OriginX + 338.0f, OriginY + 468.0f, 152.0f, 54.0f,
        "NEXT TRACK", "SKIP >>",
        false, Configuration.HoveredCommand == HmiTouchCommand::NextMediaTrack, Accent);

    char FmFreqText[32] {};
    std::snprintf(FmFreqText, sizeof(FmFreqText), "%0.1f MHZ", Configuration.RadioFrequencyMhz);
    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::RadioStepStationUp,
        OriginX + 518.0f, OriginY + 468.0f, 174.0f, 54.0f,
        FmFreqText, "FM / DAB TUNER",
        true, Configuration.HoveredCommand == HmiTouchCommand::RadioStepStationUp,
        { 1.00f, 0.48f, 0.24f, 1.0f });

    // Right Pod: 3D Cabin Soundstage Focus Balance Reticle
    PanelBoxParameters AcousticPod = MediaPod;
    AcousticPod.CenterX = OriginX + 868.0f;
    AcousticPod.WidthPx = 368.0f;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, AcousticPod);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "CABIN SOUNDSTAGE FOCUS", OriginX + 868.0f, OriginY + 76.0f, 14.0f,
        Accent, TextHorizontalAlign::Center, 1.2f);
    ModularGaugeComponents::AppendChassisThermalZone(
        OutBuffer, OriginX + 868.0f, OriginY + 300.0f, 156.0f, 300.0f,
        { 0.11f, 0.13f, 0.17f, 0.96f }, { 0.28f, 0.42f, 0.56f, 0.85f });
    ModularGaugeComponents::AppendCollimatedReticle(
        OutBuffer, OriginX + 868.0f, OriginY + 300.0f, 92.0f, 1.3f,
        Configuration.SoundstageBalanceX * 56.0f,
        Configuration.SoundstageFadeY * 72.0f,
        8.0f, { 0.26f, 0.50f, 0.68f, 0.70f }, Accent);
}

void CenterConsoleHmiEncoder::EncodeAppLauncherPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration,
    float                              OriginX,
    float                              OriginY)
{
    constexpr float CanvasWidth  = 1054.0f;
    constexpr float CanvasHeight = 568.0f;

    ReusableHmiAppWidgets::AppendLauncherAuroraBackdrop(
        OutBuffer, OriginX + 4.0f, OriginY + 2.0f, CanvasWidth, CanvasHeight);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "ANDROID AUTOMOTIVE SUITE  //  SELECT APPLICATION",
        OriginX + 34.0f, OriginY + 28.0f, 12.5f,
        { 0.68f, 0.84f, 0.96f, 0.92f }, TextHorizontalAlign::Left, 1.4f);

    // Top-right pagination indicator matching reference tablet launcher
    PanelBoxParameters ActiveDot {};
    ActiveDot.CenterX        = OriginX + CanvasWidth - 46.0f;
    ActiveDot.CenterY        = OriginY + 28.0f;
    ActiveDot.WidthPx        = 16.0f;
    ActiveDot.HeightPx       = 7.0f;
    ActiveDot.CornerRadiusPx = 3.5f;
    ActiveDot.PrimaryColor   = { 0.94f, 0.98f, 1.00f, 0.95f };
    ActiveDot.SecondaryColor = ActiveDot.PrimaryColor;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, ActiveDot);

    PanelBoxParameters SecondDot = ActiveDot;
    SecondDot.CenterX      = OriginX + CanvasWidth - 26.0f;
    SecondDot.WidthPx      = 7.0f;
    SecondDot.PrimaryColor = { 0.52f, 0.64f, 0.78f, 0.55f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, SecondDot);

    struct LauncherSlotSpec
    {
        LauncherSquirclePictogram Pictogram;
        HmiTouchCommand           Command;
        const char*               Title;
    };

    static constexpr LauncherSlotSpec LauncherSlotGrid[12] {
        // Row 1: New Interactive Android Apps & Car Configuration Studio
        { LauncherSquirclePictogram::VehicleStudio,     HmiTouchCommand::LaunchCarCustomizerApp, "CAR CONFIG" },
        { LauncherSquirclePictogram::EditorialBrowser,  HmiTouchCommand::LaunchEditorialFeedApp, "FEED MAGAZINE" },
        { LauncherSquirclePictogram::MarketBag,         HmiTouchCommand::LaunchAppMarketStore,   "MARKET STORE" },
        { LauncherSquirclePictogram::ArcadeGamepad,     HmiTouchCommand::LaunchArcadeGameApp,    "GAME CENTER" },
        // Row 2: Reference Car Theme Icon Suite (Radio, Bluetooth Music, Media, Theme)
        { LauncherSquirclePictogram::RadioTuner,        HmiTouchCommand::SelectPageMedia,        "RADIO" },
        { LauncherSquirclePictogram::BluetoothNote,     HmiTouchCommand::SelectPageMedia,        "BT MUSIC" },
        { LauncherSquirclePictogram::VinylPlatter,      HmiTouchCommand::SelectPageMedia,        "MEDIA" },
        { LauncherSquirclePictogram::ThemePencils,      HmiTouchCommand::LaunchThemeStudioApp,   "THEME" },
        // Row 3: Files, Image/Camera, Navigation & Cabin Climate
        { LauncherSquirclePictogram::FolderFiles,       HmiTouchCommand::LaunchStorageFilesApp,  "FILE" },
        { LauncherSquirclePictogram::OpticalLens,       HmiTouchCommand::SelectPageCamera,       "CAMERA IMAGE" },
        { LauncherSquirclePictogram::NavigationCompass, HmiTouchCommand::SelectPageNavigation,   "BROWSER NAV" },
        { LauncherSquirclePictogram::CabinAirflow,      HmiTouchCommand::SelectPageClimate,      "CLIMATE" },
    };

    const float ElapsedS = static_cast<float>(Reading.ElapsedSeconds);
    for (int Index = 0; Index < 12; ++Index)
    {
        const int   Col = Index % 4;
        const int   Row = Index / 4;
        const float Cx  = OriginX + 166.0f + static_cast<float>(Col) * 242.0f;
        const float Cy  = OriginY + 124.0f + static_cast<float>(Row) * 170.0f;
        ReusableHmiAppWidgets::AppendLauncherSquircleIcon(
            OutBuffer, HitRegions_, Typeface,
            LauncherSlotGrid[Index].Command,
            LauncherSlotGrid[Index].Pictogram,
            Cx, Cy, 90.0f,
            LauncherSlotGrid[Index].Title,
            Configuration.HoveredCommand == LauncherSlotGrid[Index].Command,
            ElapsedS);
    }
}

void CenterConsoleHmiEncoder::EncodeVehicleCustomizerPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration,
    float                              OriginX,
    float                              OriginY)
{
    const RgbaColor AmbientTint = ReusableHmiAppWidgets::QueryCabinAmbientSwatch(Configuration.CabinAmbientColorIndex);
    const float     ElapsedS    = static_cast<float>(Reading.ElapsedSeconds);

    ReusableHmiAppWidgets::AppendAndroidApplicationHeader(
        OutBuffer, HitRegions_, Typeface, OriginX + 6.0f, OriginY + 2.0f, 1048.0f,
        "CAR CONFIGURATION STUDIO", "LIGHTS  |  ADAPTIVE AIR SUSPENSION  |  SEATING ARRANGEMENT",
        AmbientTint, Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack);

    // 3 Section Tabs inside header right half
    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::SelectCustomizerLighting,
        OriginX + 654.0f, OriginY + 28.0f, 122.0f, 36.0f, "LIGHTS", "",
        Configuration.CustomizerSection == VehicleCustomizerSection::ExteriorCabinLighting,
        Configuration.HoveredCommand == HmiTouchCommand::SelectCustomizerLighting, AmbientTint);

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::SelectCustomizerSuspension,
        OriginX + 788.0f, OriginY + 28.0f, 134.0f, 36.0f, "SUSPENSION", "",
        Configuration.CustomizerSection == VehicleCustomizerSection::AdaptiveAirSuspension,
        Configuration.HoveredCommand == HmiTouchCommand::SelectCustomizerSuspension, AmbientTint);

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::SelectCustomizerSeating,
        OriginX + 934.0f, OriginY + 28.0f, 122.0f, 36.0f, "SEATING", "",
        Configuration.CustomizerSection == VehicleCustomizerSection::CabinSeatingLayout,
        Configuration.HoveredCommand == HmiTouchCommand::SelectCustomizerSeating, AmbientTint);

    // Right Control Deck Container
    PanelBoxParameters RightDeck {};
    RightDeck.CenterX           = OriginX + 798.0f;
    RightDeck.CenterY           = OriginY + 318.0f;
    RightDeck.WidthPx           = 508.0f;
    RightDeck.HeightPx          = 496.0f;
    RightDeck.CornerRadiusPx    = 18.0f;
    RightDeck.BorderThicknessPx = 1.0f;
    RightDeck.PrimaryColor      = { 0.068f, 0.080f, 0.104f, 0.96f };
    RightDeck.SecondaryColor    = { 0.18f, 0.22f, 0.30f, 0.82f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, RightDeck);

    if (Configuration.CustomizerSection == VehicleCustomizerSection::ExteriorCabinLighting)
    {
        ReusableHmiAppWidgets::AppendVehicleLightingStudioDiagram(
            OutBuffer, Typeface, OriginX + 268.0f, OriginY + 318.0f, 520.0f, 496.0f,
            Configuration.HeadlampMode, Configuration.DaytimeSignatureAmber,
            Configuration.WelcomeLightCarpetActive, AmbientTint, ElapsedS);

        static constexpr const char* BeamLabels[4] {
            "OFF", "LOW BEAM", "MATRIX AUTO", "LASER HIGH"
        };
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "EXTERIOR MATRIX PHOTONICS", OriginX + 568.0f, OriginY + 98.0f, 13.5f,
            AmbientTint, TextHorizontalAlign::Left, 1.2f);

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::CycleHeadlampMode,
            OriginX + 798.0f, OriginY + 154.0f, 460.0f, 64.0f,
            BeamLabels[static_cast<uint8_t>(Configuration.HeadlampMode) % 4u], "TAP TO STEP HEADLIGHT BEAM",
            Configuration.HeadlampMode != ExteriorHeadlampMode::Off,
            Configuration.HoveredCommand == HmiTouchCommand::CycleHeadlampMode, AmbientTint);

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::ToggleDaytimeSignature,
            OriginX + 680.0f, OriginY + 242.0f, 224.0f, 62.0f,
            Configuration.DaytimeSignatureAmber ? "AMBER GT DRL" : "ICE CYAN DRL", "DAYTIME SIGNATURE",
            Configuration.DaytimeSignatureAmber,
            Configuration.HoveredCommand == HmiTouchCommand::ToggleDaytimeSignature,
            { 1.00f, 0.72f, 0.18f, 1.0f });

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::ToggleWelcomeCarpet,
            OriginX + 916.0f, OriginY + 242.0f, 224.0f, 62.0f,
            Configuration.WelcomeLightCarpetActive ? "CARPET ON" : "CARPET OFF", "DOOR LIGHT WINGS",
            Configuration.WelcomeLightCarpetActive,
            Configuration.HoveredCommand == HmiTouchCommand::ToggleWelcomeCarpet, AmbientTint);

        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "64-COLOR CABIN AMBIENT MOOD", OriginX + 568.0f, OriginY + 324.0f, 13.5f,
            AmbientTint, TextHorizontalAlign::Left, 1.2f);

        static constexpr HmiTouchCommand SwatchCmds[5] {
            HmiTouchCommand::SelectAmbientSwatch0,
            HmiTouchCommand::SelectAmbientSwatch1,
            HmiTouchCommand::SelectAmbientSwatch2,
            HmiTouchCommand::SelectAmbientSwatch3,
            HmiTouchCommand::SelectAmbientSwatch4,
        };
        static constexpr const char* SwatchNames[5] { "CYAN", "CORAL", "GOLD", "MINT", "VIOLET" };

        for (uint8_t Sw = 0u; Sw < 5u; ++Sw)
        {
            const float     Sx    = OriginX + 614.0f + static_cast<float>(Sw) * 92.0f;
            const float     Sy    = OriginY + 398.0f;
            const RgbaColor Color = ReusableHmiAppWidgets::QueryCabinAmbientSwatch(Sw);
            const bool      Picked = (Configuration.CabinAmbientColorIndex % 5u) == Sw;

            HitRegions_.push_back({ SwatchCmds[Sw], Sx - 40.0f, Sy - 40.0f, Sx + 40.0f, Sy + 54.0f });

            PanelBoxParameters SwatchBox {};
            SwatchBox.CenterX           = Sx;
            SwatchBox.CenterY           = Sy;
            SwatchBox.WidthPx           = Picked ? 66.0f : 56.0f;
            SwatchBox.HeightPx          = Picked ? 66.0f : 56.0f;
            SwatchBox.CornerRadiusPx    = 18.0f;
            SwatchBox.BorderThicknessPx = Picked ? 3.0f : 1.0f;
            SwatchBox.HaloRadiusPx      = Picked ? 12.0f : 0.0f;
            SwatchBox.PrimaryColor      = Color;
            SwatchBox.SecondaryColor    = { 1.0f, 1.0f, 1.0f, 0.95f };
            ModularGaugeComponents::AppendRoundedPanel(OutBuffer, SwatchBox);

            ModularGaugeComponents::AppendCharacterRun(
                OutBuffer, Typeface, SwatchNames[Sw], Sx, Sy + 48.0f, 10.5f,
                Picked ? Color : RgbaColor { 0.78f, 0.84f, 0.92f, 0.85f },
                TextHorizontalAlign::Center, 0.8f);
        }

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::ToggleWindshieldHud,
            OriginX + 798.0f, OriginY + 512.0f, 460.0f, 52.0f,
            Configuration.WindshieldHudEnabled ? "WINDSHIELD AR PROJECTION: ACTIVE" : "WINDSHIELD AR PROJECTION: MUTED", "",
            Configuration.WindshieldHudEnabled,
            Configuration.HoveredCommand == HmiTouchCommand::ToggleWindshieldHud, AmbientTint);
    }
    else if (Configuration.CustomizerSection == VehicleCustomizerSection::AdaptiveAirSuspension)
    {
        ReusableHmiAppWidgets::AppendAdaptiveSuspensionSideRig(
            OutBuffer, Typeface, OriginX + 268.0f, OriginY + 318.0f, 520.0f, 496.0f,
            Configuration.RideHeightPreset, Configuration.SuspensionStiffness01,
            Configuration.ActiveAeroEnabled, ElapsedS);

        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "AIR SPRING RIDE HEIGHT", OriginX + 568.0f, OriginY + 96.0f, 13.5f,
            AmbientTint, TextHorizontalAlign::Left, 1.2f);

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::SelectRideHeightLow,
            OriginX + 644.0f, OriginY + 150.0f, 146.0f, 62.0f, "LOW -20MM", "AERO TRACK",
            Configuration.RideHeightPreset == SuspensionHeightPreset::TrackLowered,
            Configuration.HoveredCommand == HmiTouchCommand::SelectRideHeightLow,
            { 1.00f, 0.44f, 0.28f, 1.0f });

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::SelectRideHeightNormal,
            OriginX + 798.0f, OriginY + 150.0f, 146.0f, 62.0f, "NORMAL 0MM", "GRAND TOUR",
            Configuration.RideHeightPreset == SuspensionHeightPreset::NormalRoad,
            Configuration.HoveredCommand == HmiTouchCommand::SelectRideHeightNormal, AmbientTint);

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::SelectRideHeightLift,
            OriginX + 952.0f, OriginY + 150.0f, 146.0f, 62.0f, "LIFT +30MM", "NOSE RAMP",
            Configuration.RideHeightPreset == SuspensionHeightPreset::RampLift,
            Configuration.HoveredCommand == HmiTouchCommand::SelectRideHeightLift,
            { 0.24f, 0.94f, 0.72f, 1.0f });

        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "ADAPTIVE MAGNETORHEOLOGICAL DAMPERS", OriginX + 568.0f, OriginY + 218.0f, 13.0f,
            AmbientTint, TextHorizontalAlign::Left, 1.1f);

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::SelectDriveComfort,
            OriginX + 644.0f, OriginY + 270.0f, 146.0f, 60.0f, "COMFORT", "30% PLUSH",
            Configuration.DriveProfile == VehicleDriveProfile::Comfort,
            Configuration.HoveredCommand == HmiTouchCommand::SelectDriveComfort,
            { 0.34f, 0.80f, 1.00f, 1.0f });

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::SelectDriveSport,
            OriginX + 798.0f, OriginY + 270.0f, 146.0f, 60.0f, "SPORT", "68% TAUT",
            Configuration.DriveProfile == VehicleDriveProfile::Sport,
            Configuration.HoveredCommand == HmiTouchCommand::SelectDriveSport,
            { 0.24f, 0.92f, 0.72f, 1.0f });

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::SelectDriveTrack,
            OriginX + 952.0f, OriginY + 270.0f, 146.0f, 60.0f, "TRACK", "92% RIGID",
            Configuration.DriveProfile == VehicleDriveProfile::Track,
            Configuration.HoveredCommand == HmiTouchCommand::SelectDriveTrack,
            { 1.00f, 0.68f, 0.20f, 1.0f });

        ModularGaugeComponents::AppendSegmentedMeter(
            OutBuffer, OriginX + 798.0f, OriginY + 344.0f, 456.0f, 22.0f, 18u,
            Configuration.SuspensionStiffness01, 4.0f, 4.0f, false,
            { 0.20f, 0.86f, 0.98f, 1.0f }, { 1.00f, 0.44f, 0.24f, 1.0f });

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::ToggleAntiRollBar,
            OriginX + 680.0f, OriginY + 426.0f, 224.0f, 64.0f,
            Configuration.AntiRollFirmActive ? "48V ROLL: FIRM" : "48V ROLL: SOFT", "ANTI-ROLL SWAY",
            Configuration.AntiRollFirmActive,
            Configuration.HoveredCommand == HmiTouchCommand::ToggleAntiRollBar, AmbientTint);

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::ToggleAeroWing,
            OriginX + 916.0f, OriginY + 426.0f, 224.0f, 64.0f,
            Configuration.ActiveAeroEnabled ? "REAR WING: UP" : "REAR WING: DOWN", "ACTIVE DOWNFORCE",
            Configuration.ActiveAeroEnabled,
            Configuration.HoveredCommand == HmiTouchCommand::ToggleAeroWing,
            { 1.00f, 0.68f, 0.20f, 1.0f });
    }
    else
    {
        ReusableHmiAppWidgets::AppendCabinSeatingLayoutRig(
            OutBuffer, Typeface, OriginX + 268.0f, OriginY + 318.0f, 520.0f, 496.0f,
            Configuration.SeatingPreset, Configuration.SeatReclineDegrees,
            Configuration.SeatSlideNormalized, Configuration.SeatMassageMode,
            Configuration.LeftSeatHeatLevel, ElapsedS);

        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "CABIN SEATING ARRANGEMENT PRESETS", OriginX + 568.0f, OriginY + 96.0f, 13.0f,
            AmbientTint, TextHorizontalAlign::Left, 1.1f);

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::SelectSeatingSport,
            OriginX + 680.0f, OriginY + 148.0f, 224.0f, 58.0f, "DRIVE SPORT", "18 DEG BOLSTERED",
            Configuration.SeatingPreset == CabinSeatingPreset::DriverSport,
            Configuration.HoveredCommand == HmiTouchCommand::SelectSeatingSport, AmbientTint);

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::SelectSeatingLounge,
            OriginX + 916.0f, OriginY + 148.0f, 224.0f, 58.0f, "EXEC LOUNGE", "42 DEG ZERO-G",
            Configuration.SeatingPreset == CabinSeatingPreset::ExecutiveLounge,
            Configuration.HoveredCommand == HmiTouchCommand::SelectSeatingLounge, AmbientTint);

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::SelectSeatingCargo,
            OriginX + 680.0f, OriginY + 218.0f, 224.0f, 58.0f, "CARGO FOLD", "1180 L FLAT DECK",
            Configuration.SeatingPreset == CabinSeatingPreset::CargoFlatFold,
            Configuration.HoveredCommand == HmiTouchCommand::SelectSeatingCargo,
            { 0.22f, 0.94f, 0.72f, 1.0f });

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::SelectSeatingCamp,
            OriginX + 916.0f, OriginY + 218.0f, 224.0f, 58.0f, "CAMP RELAX", "DUAL-ROW LOUNGE",
            Configuration.SeatingPreset == CabinSeatingPreset::CampRelax,
            Configuration.HoveredCommand == HmiTouchCommand::SelectSeatingCamp,
            { 0.98f, 0.74f, 0.24f, 1.0f });

        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "ARTICULATED POSTURE & MASSAGE", OriginX + 568.0f, OriginY + 286.0f, 13.0f,
            AmbientTint, TextHorizontalAlign::Left, 1.1f);

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::SeatReclineDecrease,
            OriginX + 680.0f, OriginY + 338.0f, 224.0f, 54.0f, "UPRIGHT -4^", "BACKREST ANGLE",
            false, Configuration.HoveredCommand == HmiTouchCommand::SeatReclineDecrease, AmbientTint);

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::SeatReclineIncrease,
            OriginX + 916.0f, OriginY + 338.0f, 224.0f, 54.0f, "RECLINE +4^", "BACKREST ANGLE",
            false, Configuration.HoveredCommand == HmiTouchCommand::SeatReclineIncrease, AmbientTint);

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::SeatSlideForward,
            OriginX + 680.0f, OriginY + 404.0f, 224.0f, 54.0f, "< SLIDE FWD", "FORE-AFT RAIL",
            false, Configuration.HoveredCommand == HmiTouchCommand::SeatSlideForward, AmbientTint);

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::SeatSlideRearward,
            OriginX + 916.0f, OriginY + 404.0f, 224.0f, 54.0f, "SLIDE AFT >", "FORE-AFT RAIL",
            false, Configuration.HoveredCommand == HmiTouchCommand::SeatSlideRearward, AmbientTint);

        static constexpr const char* MassageLabels[3] { "MASSAGE: OFF", "LUMBAR WAVE", "DEEP PULSE" };
        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::CycleSeatMassageMode,
            OriginX + 680.0f, OriginY + 486.0f, 224.0f, 58.0f,
            MassageLabels[Configuration.SeatMassageMode % 3u], "PNEUMATIC ZONES",
            Configuration.SeatMassageMode > 0u,
            Configuration.HoveredCommand == HmiTouchCommand::CycleSeatMassageMode,
            { 0.20f, 0.94f, 0.76f, 1.0f });

        char SeatHeatText[28] {};
        std::snprintf(SeatHeatText, sizeof(SeatHeatText), "THERMAL LVL %u/3", Configuration.LeftSeatHeatLevel);
        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::ToggleSeatHeatLeft,
            OriginX + 916.0f, OriginY + 486.0f, 224.0f, 58.0f,
            SeatHeatText, "SEAT WARMER",
            Configuration.LeftSeatHeatLevel > 0u,
            Configuration.HoveredCommand == HmiTouchCommand::ToggleSeatHeatLeft,
            { 1.00f, 0.50f, 0.24f, 1.0f });
    }
}

void CenterConsoleHmiEncoder::EncodeEditorialFeedPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration,
    float                              OriginX,
    float                              OriginY)
{
    const RgbaColor EditorialAccent { 0.22f, 0.78f, 1.00f, 1.0f };
    ReusableHmiAppWidgets::AppendAndroidApplicationHeader(
        OutBuffer, HitRegions_, Typeface, OriginX + 6.0f, OriginY + 2.0f, 1048.0f,
        "FRONTIER FEED & GT MAGAZINE", "CURATED AUTOMOTIVE JOURNALISM  |  TAP TO READ, LIKE & SAVE",
        EditorialAccent, Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack);

    struct MagazineStorySpec
    {
        const char* CategoryTag;
        const char* Headline;
        const char* DeckLine;
        const char* BodyLineA;
        const char* BodyLineB;
        const char* BodyLineC;
        uint32_t    BaseLikes;
        RgbaColor   BannerPrimary;
        RgbaColor   BannerSecondary;
    };

    static constexpr MagazineStorySpec Stories[4] {
        {
            "ISSUE 01  //  POWERTRAIN ATELIER",
            "ATMOS 10K: TITANIUM FLAT-SIX",
            "HOW FORGED TITANIUM CON-RODS UNLOCK 10,000 RPM BREATHING",
            "INDIVIDUAL THROTTLE BODIES DELIVER INSTANTANEOUS THROTTLE RESPONSE",
            "ACROSS ALL SIX CYLINDERS WITH ZERO TURBOCHARGER INERTIA.",
            "DRY-SUMP SCAVENGING SUSTAINS OIL PRESSURE ABOVE 1.6 LATERAL G.",
            418u,
            { 0.14f, 0.24f, 0.42f, 1.0f },
            { 0.06f, 0.10f, 0.20f, 1.0f },
        },
        {
            "ISSUE 02  //  GRAND TOUR DISPATCH",
            "STELVIO DAWN: 48 HAIRPINS",
            "TELEMETRY NOTES FROM AN ALPINE SUNRISE ASCENT AT 2,757 METERS",
            "CARBON-CERAMIC ROTORS HELD 340C THROUGH TWELVE KILOMETERS OF DESCENT",
            "WHILE 48-VOLT ACTIVE ROLL CONTROL KEPT CABIN ROLL UNDER 0.8 DEG.",
            "MATRIX LASER PROJECTION ILLUMINATED EVERY APEX BEFORE TURN-IN.",
            692u,
            { 0.08f, 0.34f, 0.38f, 1.0f },
            { 0.04f, 0.14f, 0.22f, 1.0f },
        },
        {
            "ISSUE 03  //  DIGITAL COCKPIT DESIGN",
            "ZERO-READBACK GPU INSTRUMENTS",
            "WHY PURE SDF SHADERS OUTPERFORM BITMAP DASHBOARDS AT 240 HZ",
            "ANALYTIC SIGNED DISTANCE FIELDS RENDER RAZOR-SHARP ARCS AND TYPOGRAPHY",
            "AT ANY VIEWING DISTANCE WITHOUT TEXTURE BLUR OR CPU FRAMEBUFFER COPIES.",
            "SPRING-DAMPER NEEDLE DYNAMICS PRESERVE MECHANICAL HOROLOGICAL SOUL.",
            534u,
            { 0.26f, 0.16f, 0.44f, 1.0f },
            { 0.08f, 0.06f, 0.18f, 1.0f },
        },
        {
            "ISSUE 04  //  FUTURE ARCHITECTURE",
            "900V SOLID-STATE HYPER GT",
            "ULTRA-DENSE CELLS ADD 320 KM OF RANGE IN NINE MINUTES FLAT",
            "DIRECT REFRIGERANT CELL COOLING ENABLES REPEATED TRACK SESSIONS",
            "WITHOUT THERMAL DERATING, PAIRED WITH TORQUE-VECTORING TWIN MOTORS.",
            "LOW-SLUNG BATTERY PACKAGING DROPS CENTER OF MASS BY 42 MILLIMETERS.",
            815u,
            { 0.36f, 0.20f, 0.12f, 1.0f },
            { 0.14f, 0.07f, 0.06f, 1.0f },
        },
    };

    const uint8_t ActiveIdx   = Configuration.FeedArticleIndex % 4u;
    const auto&   ActiveStory = Stories[ActiveIdx];
    const bool    StoryLiked  = (Configuration.FeedLikedMask & (1u << ActiveIdx)) != 0u;
    const bool    StorySaved  = (Configuration.FeedSavedMask & (1u << ActiveIdx)) != 0u;

    // Left Hero Magazine Spread
    PanelBoxParameters HeroPanel {};
    HeroPanel.CenterX           = OriginX + 356.0f;
    HeroPanel.CenterY           = OriginY + 318.0f;
    HeroPanel.WidthPx           = 692.0f;
    HeroPanel.HeightPx          = 496.0f;
    HeroPanel.CornerRadiusPx    = 18.0f;
    HeroPanel.BorderThicknessPx = 1.2f;
    HeroPanel.PrimaryColor      = { 0.064f, 0.076f, 0.098f, 0.98f };
    HeroPanel.SecondaryColor    = { 0.20f, 0.28f, 0.38f, 0.85f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, HeroPanel);

    // Illustrated Magazine Cover Banner
    PanelBoxParameters CoverArt {};
    CoverArt.CenterX        = OriginX + 356.0f;
    CoverArt.CenterY        = OriginY + 178.0f;
    CoverArt.WidthPx        = 656.0f;
    CoverArt.HeightPx       = Configuration.FeedReaderExpanded ? 128.0f : 186.0f;
    CoverArt.CornerRadiusPx = 14.0f;
    CoverArt.Gradient       = BoxGradientDirection::VerticalLinear;
    CoverArt.PrimaryColor   = ActiveStory.BannerPrimary;
    CoverArt.SecondaryColor = ActiveStory.BannerSecondary;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, CoverArt);

    // Procedural magazine cover vector horizon & animated telemetry wave
    const float Phase = static_cast<float>(Reading.ElapsedSeconds) * 1.4f + static_cast<float>(ActiveIdx);
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer,
        OriginX + 52.0f,  OriginY + 216.0f,
        OriginX + 340.0f, OriginY + 116.0f + 18.0f * std::sin(Phase),
        OriginX + 660.0f, OriginY + 212.0f,
        3.2f, EditorialAccent, { 0.98f, 0.62f, 0.26f, 0.92f });

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, ActiveStory.CategoryTag, OriginX + 48.0f, OriginY + 110.0f, 11.5f,
        EditorialAccent, TextHorizontalAlign::Left, 1.3f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, ActiveStory.Headline, OriginX + 48.0f, OriginY + 148.0f, 22.0f,
        { 0.98f, 0.99f, 1.00f, 1.0f }, TextHorizontalAlign::Left, 1.1f);

    const float TextStartY = Configuration.FeedReaderExpanded ? (OriginY + 266.0f) : (OriginY + 302.0f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, ActiveStory.DeckLine, OriginX + 48.0f, TextStartY, 12.5f,
        { 0.84f, 0.92f, 1.00f, 0.96f }, TextHorizontalAlign::Left, 0.8f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, ActiveStory.BodyLineA, OriginX + 48.0f, TextStartY + 34.0f, 11.2f,
        { 0.68f, 0.76f, 0.88f, 0.92f }, TextHorizontalAlign::Left, 0.7f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, ActiveStory.BodyLineB, OriginX + 48.0f, TextStartY + 58.0f, 11.2f,
        { 0.68f, 0.76f, 0.88f, 0.92f }, TextHorizontalAlign::Left, 0.7f);

    if (Configuration.FeedReaderExpanded)
    {
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, ActiveStory.BodyLineC, OriginX + 48.0f, TextStartY + 82.0f, 11.2f,
            { 0.68f, 0.76f, 0.88f, 0.92f }, TextHorizontalAlign::Left, 0.7f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "PUBLISHED BY FRONTIER MOTORING PRESS  //  VERIFIED IN-VEHICLE EDITION",
            OriginX + 48.0f, TextStartY + 114.0f, 10.5f,
            EditorialAccent, TextHorizontalAlign::Left, 1.0f);
    }

    // Bottom interactive reader action bar (< PREV | NEXT > | LIKE | SAVE | READ MODE)
    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::FeedPreviousStory,
        OriginX + 94.0f, OriginY + 518.0f, 112.0f, 50.0f, "< PREV", "",
        false, Configuration.HoveredCommand == HmiTouchCommand::FeedPreviousStory, EditorialAccent);

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::FeedNextStory,
        OriginX + 218.0f, OriginY + 518.0f, 112.0f, 50.0f, "NEXT >", "",
        false, Configuration.HoveredCommand == HmiTouchCommand::FeedNextStory, EditorialAccent);

    char LikeLabel[28] {};
    std::snprintf(LikeLabel, sizeof(LikeLabel), "LIKE %u", ActiveStory.BaseLikes + (StoryLiked ? 1u : 0u));
    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::FeedToggleLike,
        OriginX + 354.0f, OriginY + 518.0f, 134.0f, 50.0f, LikeLabel, "",
        StoryLiked, Configuration.HoveredCommand == HmiTouchCommand::FeedToggleLike,
        { 1.00f, 0.36f, 0.48f, 1.0f });

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::FeedToggleBookmark,
        OriginX + 498.0f, OriginY + 518.0f, 124.0f, 50.0f, StorySaved ? "SAVED *" : "SAVE", "",
        StorySaved, Configuration.HoveredCommand == HmiTouchCommand::FeedToggleBookmark,
        { 1.00f, 0.78f, 0.22f, 1.0f });

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::FeedToggleReader,
        OriginX + 632.0f, OriginY + 518.0f, 118.0f, 50.0f,
        Configuration.FeedReaderExpanded ? "SUMMARY" : "EXPAND", "",
        Configuration.FeedReaderExpanded, Configuration.HoveredCommand == HmiTouchCommand::FeedToggleReader, EditorialAccent);

    // Right Column: Live Feed Queue (4 Issues)
    for (uint8_t Idx = 0u; Idx < 4u; ++Idx)
    {
        const float Ry = OriginY + 122.0f + static_cast<float>(Idx) * 124.0f;
        const bool  Selected = (Idx == ActiveIdx);
        PanelBoxParameters QueueRow {};
        QueueRow.CenterX           = OriginX + 884.0f;
        QueueRow.CenterY           = Ry;
        QueueRow.WidthPx           = 336.0f;
        QueueRow.HeightPx          = 108.0f;
        QueueRow.CornerRadiusPx    = 15.0f;
        QueueRow.BorderThicknessPx = Selected ? 2.0f : 1.0f;
        QueueRow.PrimaryColor      = Selected
            ? RgbaColor { 0.11f, 0.17f, 0.25f, 0.98f }
            : RgbaColor { 0.068f, 0.080f, 0.104f, 0.94f };
        QueueRow.SecondaryColor    = Selected ? EditorialAccent : RgbaColor { 0.18f, 0.22f, 0.30f, 0.78f };
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, QueueRow);

        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, Stories[Idx].CategoryTag, OriginX + 734.0f, Ry - 24.0f, 10.0f,
            EditorialAccent, TextHorizontalAlign::Left, 0.8f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, Stories[Idx].Headline, OriginX + 734.0f, Ry + 4.0f, 12.5f,
            { 0.96f, 0.98f, 1.00f, 1.0f }, TextHorizontalAlign::Left, 0.7f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, Selected ? "READING NOW" : "TAP NEXT/PREV TO OPEN",
            OriginX + 734.0f, Ry + 30.0f, 10.0f,
            Selected ? RgbaColor { 0.24f, 0.94f, 0.72f, 1.0f } : RgbaColor { 0.58f, 0.68f, 0.80f, 0.85f },
            TextHorizontalAlign::Left, 0.8f);
    }
}

void CenterConsoleHmiEncoder::EncodeApplicationMarketPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration,
    float                              OriginX,
    float                              OriginY)
{
    (void)Reading;
    const RgbaColor StoreAccent { 1.00f, 0.38f, 0.32f, 1.0f };

    ReusableHmiAppWidgets::AppendAndroidApplicationHeader(
        OutBuffer, HitRegions_, Typeface, OriginX + 6.0f, OriginY + 2.0f, 1048.0f,
        "FRONTIER AUTOMOTIVE MARKET", "IN-VEHICLE ANDROID APP STORE  |  TAP GET TO DOWNLOAD & OPEN",
        StoreAccent, Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack);

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::MarketFilterAll,
        OriginX + 678.0f, OriginY + 28.0f, 114.0f, 36.0f, "ALL APPS", "",
        Configuration.MarketCategoryIndex == 0u,
        Configuration.HoveredCommand == HmiTouchCommand::MarketFilterAll, StoreAccent);

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::MarketFilterDriving,
        OriginX + 804.0f, OriginY + 28.0f, 118.0f, 36.0f, "DRIVING", "",
        Configuration.MarketCategoryIndex == 1u,
        Configuration.HoveredCommand == HmiTouchCommand::MarketFilterDriving, StoreAccent);

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::MarketFilterMedia,
        OriginX + 934.0f, OriginY + 28.0f, 118.0f, 36.0f, "MEDIA & AI", "",
        Configuration.MarketCategoryIndex == 2u,
        Configuration.HoveredCommand == HmiTouchCommand::MarketFilterMedia, StoreAccent);

    struct MarketCatalogEntry
    {
        const char*     Title;
        const char*     Subtitle;
        const char*     RatingSize;
        uint8_t         CategoryGroup; // 1=Driving, 2=Media
        RgbaColor       TileTint;
        HmiTouchCommand ActionCmd;
    };

    static constexpr MarketCatalogEntry Catalog[6] {
        { "APEX LAP CHRONO",  "GPS SECTOR TELEMETRY",   "4.9 *  |  42 MB",  1u, { 1.00f, 0.44f, 0.24f, 1.0f }, HmiTouchCommand::MarketActionSlot0 },
        { "TIDAL MASTER FLAC","24-BIT STUDIO STREAM",   "4.8 *  |  68 MB",  2u, { 0.18f, 0.78f, 1.00f, 1.0f }, HmiTouchCommand::MarketActionSlot1 },
        { "HYPERCHARGE MAP",  "900V LIVE STALL RADAR",  "4.9 *  |  31 MB",  1u, { 0.16f, 0.90f, 0.66f, 1.0f }, HmiTouchCommand::MarketActionSlot2 },
        { "WEATHER LIDAR 3D", "DOPPLER GRIP FORECAST",  "4.7 *  |  54 MB",  1u, { 0.36f, 0.56f, 1.00f, 1.0f }, HmiTouchCommand::MarketActionSlot3 },
        { "CINEMA LOUNGE",    "PARKED OLED HDR STREAM", "4.8 *  |  95 MB",  2u, { 0.88f, 0.30f, 0.58f, 1.0f }, HmiTouchCommand::MarketActionSlot4 },
        { "VOICE COPILOT AI", "OFFLINE CABIN ASSISTANT","4.9 *  |  112 MB", 2u, { 0.66f, 0.42f, 1.00f, 1.0f }, HmiTouchCommand::MarketActionSlot5 },
    };

    for (uint8_t Slot = 0u; Slot < 6u; ++Slot)
    {
        const uint8_t Col = Slot % 2u;
        const uint8_t Row = Slot / 2u;
        const float   Cx  = OriginX + 270.0f + static_cast<float>(Col) * 522.0f;
        const float   Cy  = OriginY + 142.0f + static_cast<float>(Row) * 164.0f;

        const bool CategoryMatch = (Configuration.MarketCategoryIndex == 0u) ||
                                   (Configuration.MarketCategoryIndex == Catalog[Slot].CategoryGroup);
        const float OpacityScale = CategoryMatch ? 1.0f : 0.38f;
        const bool  Installed    = (Configuration.MarketInstalledMask & (1u << Slot)) != 0u;
        const bool  Downloading  = (Configuration.MarketDownloadingSlot == static_cast<int8_t>(Slot));

        PanelBoxParameters ListingPod {};
        ListingPod.CenterX           = Cx;
        ListingPod.CenterY           = Cy;
        ListingPod.WidthPx           = 502.0f;
        ListingPod.HeightPx          = 144.0f;
        ListingPod.CornerRadiusPx    = 18.0f;
        ListingPod.BorderThicknessPx = CategoryMatch ? 1.2f : 0.8f;
        ListingPod.PrimaryColor      = { 0.068f, 0.080f, 0.104f, 0.96f * OpacityScale };
        ListingPod.SecondaryColor    = Installed
            ? RgbaColor { 0.18f, 0.72f, 0.54f, 0.75f * OpacityScale }
            : RgbaColor { 0.20f, 0.25f, 0.34f, 0.75f * OpacityScale };
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, ListingPod);

        // Mini Squircle App Icon inside store card
        PanelBoxParameters MiniIcon {};
        MiniIcon.CenterX        = Cx - 196.0f;
        MiniIcon.CenterY        = Cy;
        MiniIcon.WidthPx        = 76.0f;
        MiniIcon.HeightPx       = 76.0f;
        MiniIcon.CornerRadiusPx = 20.0f;
        MiniIcon.Gradient       = BoxGradientDirection::VerticalLinear;
        MiniIcon.PrimaryColor   = { Catalog[Slot].TileTint.Red, Catalog[Slot].TileTint.Green, Catalog[Slot].TileTint.Blue, OpacityScale };
        MiniIcon.SecondaryColor = { Catalog[Slot].TileTint.Red * 0.45f, Catalog[Slot].TileTint.Green * 0.45f, Catalog[Slot].TileTint.Blue * 0.45f, OpacityScale };
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, MiniIcon);

        char InitialStr[4] { Catalog[Slot].Title[0], Catalog[Slot].Title[1], '\0', '\0' };
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, InitialStr, Cx - 196.0f, Cy, 22.0f,
            { 1.0f, 1.0f, 1.0f, OpacityScale }, TextHorizontalAlign::Center, 1.0f);

        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, Catalog[Slot].Title, Cx - 140.0f, Cy - 24.0f, 14.5f,
            { 0.96f, 0.98f, 1.00f, OpacityScale }, TextHorizontalAlign::Left, 0.9f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, Catalog[Slot].Subtitle, Cx - 140.0f, Cy + 2.0f, 11.0f,
            { 0.64f, 0.74f, 0.86f, OpacityScale }, TextHorizontalAlign::Left, 0.7f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, Catalog[Slot].RatingSize, Cx - 140.0f, Cy + 28.0f, 10.5f,
            { 1.00f, 0.78f, 0.24f, OpacityScale }, TextHorizontalAlign::Left, 0.7f);

        if (Downloading)
        {
            char PctBuf[24] {};
            std::snprintf(PctBuf, sizeof(PctBuf), "%0.0f%%", Configuration.MarketDownloadProgress01 * 100.0f);
            ModularGaugeComponents::AppendInteractiveTouchTile(
                OutBuffer, HitRegions_, Typeface, Catalog[Slot].ActionCmd,
                Cx + 174.0f, Cy - 10.0f, 126.0f, 44.0f, PctBuf, "INSTALLING",
                true, Configuration.HoveredCommand == Catalog[Slot].ActionCmd,
                { 0.22f, 0.84f, 1.00f, 1.0f });
            ModularGaugeComponents::AppendSegmentedMeter(
                OutBuffer, Cx + 174.0f, Cy + 28.0f, 122.0f, 12.0f, 10u,
                Configuration.MarketDownloadProgress01, 2.5f, 2.0f, false,
                { 0.20f, 0.84f, 1.00f, 1.0f }, { 0.20f, 0.96f, 0.68f, 1.0f });
        }
        else
        {
            ModularGaugeComponents::AppendInteractiveTouchTile(
                OutBuffer, HitRegions_, Typeface, Catalog[Slot].ActionCmd,
                Cx + 174.0f, Cy, 126.0f, 52.0f,
                Installed ? "OPEN" : "GET",
                Installed ? "INSTALLED" : "FREE APK",
                Installed, Configuration.HoveredCommand == Catalog[Slot].ActionCmd,
                Installed ? RgbaColor { 0.18f, 0.92f, 0.66f, 1.0f } : StoreAccent);
        }
    }
}

void CenterConsoleHmiEncoder::EncodeArcadeRacerPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration,
    float                              OriginX,
    float                              OriginY)
{
    const float     Dt          = std::clamp(Reading.DeltaSeconds, 1.0f / 240.0f, 0.05f);
    const RgbaColor ArcadeNeon  { 0.18f, 0.94f, 0.78f, 1.0f };
    const bool      BoostActive = (Configuration.ArcadeBoostRemainingSec > 0.0f);

    ReusableHmiAppWidgets::AppendAndroidApplicationHeader(
        OutBuffer, HitRegions_, Typeface, OriginX + 6.0f, OriginY + 2.0f, 1048.0f,
        "GAME CENTER  //  APEX NEON RUNNER",
        "DODGE TRAFFIC, COLLECT GOLDEN TURBO ORBS & TAP PLAY AGAIN ANYTIME",
        ArcadeNeon, Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack);

    // Center Playable 3-Lane Synthwave Highway Viewport
    const float ArenaCx = OriginX + 530.0f;
    const float ArenaCy = OriginY + 318.0f;
    PanelBoxParameters RoadArena {};
    RoadArena.CenterX           = ArenaCx;
    RoadArena.CenterY           = ArenaCy;
    RoadArena.WidthPx           = 548.0f;
    RoadArena.HeightPx          = 496.0f;
    RoadArena.CornerRadiusPx    = 20.0f;
    RoadArena.BorderThicknessPx = 1.5f;
    RoadArena.Gradient          = BoxGradientDirection::VerticalLinear;
    RoadArena.PrimaryColor      = { 0.05f, 0.03f, 0.12f, 1.0f };
    RoadArena.SecondaryColor    = { 0.03f, 0.06f, 0.10f, 1.0f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, RoadArena);

    // Retro synthwave horizon sun + mountain ridge
    const float HorizonY = OriginY + 156.0f;
    PanelBoxParameters HorizonSun {};
    HorizonSun.CenterX        = ArenaCx;
    HorizonSun.CenterY        = HorizonY - 14.0f;
    HorizonSun.WidthPx        = 92.0f;
    HorizonSun.HeightPx       = 92.0f;
    HorizonSun.CornerRadiusPx = 46.0f;
    HorizonSun.HaloRadiusPx   = 18.0f;
    HorizonSun.Gradient       = BoxGradientDirection::VerticalLinear;
    HorizonSun.PrimaryColor   = { 1.00f, 0.72f, 0.18f, 0.88f };
    HorizonSun.SecondaryColor = { 0.98f, 0.22f, 0.54f, 0.88f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, HorizonSun);

    ModularGaugeComponents::AppendOrientedBar(
        OutBuffer, ArenaCx - 264.0f, HorizonY, ArenaCx + 264.0f, HorizonY,
        2.5f, { 0.98f, 0.34f, 0.68f, 0.90f }, 1.0f, 6.0f);

    const float RoadBottomY = OriginY + 554.0f;
    auto EvaluateLaneCenterX = [&](float LaneIdx, float Depth01) noexcept -> float
    {
        const float Spread = 48.0f + Depth01 * 108.0f;
        return ArenaCx + (LaneIdx - 1.0f) * Spread;
    };

    // Perspective highway outer shoulders
    ModularGaugeComponents::AppendOrientedBar(
        OutBuffer, ArenaCx - 74.0f, HorizonY, ArenaCx - 238.0f, RoadBottomY,
        3.2f, BoostActive ? RgbaColor { 1.00f, 0.78f, 0.22f, 0.95f } : ArcadeNeon, 1.5f, 5.0f);
    ModularGaugeComponents::AppendOrientedBar(
        OutBuffer, ArenaCx + 74.0f, HorizonY, ArenaCx + 238.0f, RoadBottomY,
        3.2f, BoostActive ? RgbaColor { 1.00f, 0.78f, 0.22f, 0.95f } : ArcadeNeon, 1.5f, 5.0f);

    // Animated scrolling lane dividers
    for (int Divider = 0; Divider < 2; ++Divider)
    {
        const float DivOffset = (Divider == 0) ? -0.5f : 0.5f;
        for (int Seg = 0; Seg < 6; ++Seg)
        {
            const float T0 = std::fmod(static_cast<float>(Seg) / 6.0f + Configuration.ArcadeRoadScroll01, 1.0f);
            const float T1 = std::min(1.0f, T0 + 0.09f);
            const float X0 = ArenaCx + DivOffset * (48.0f + T0 * 108.0f);
            const float Y0 = HorizonY + T0 * (RoadBottomY - HorizonY);
            const float X1 = ArenaCx + DivOffset * (48.0f + T1 * 108.0f);
            const float Y1 = HorizonY + T1 * (RoadBottomY - HorizonY);
            ModularGaugeComponents::AppendOrientedBar(
                OutBuffer, X0, Y0, X1, Y1, 1.6f + T0 * 2.2f,
                { 0.74f, 0.88f, 1.00f, 0.35f + 0.55f * T0 });
        }
    }

    // Golden Turbo Orb collectible
    if (Configuration.ArcadeBonusOrbProgress01 >= 0.0f && Configuration.ArcadeBonusOrbProgress01 <= 1.02f)
    {
        const float OrbT = Configuration.ArcadeBonusOrbProgress01;
        const float OrbX = EvaluateLaneCenterX(static_cast<float>(Configuration.ArcadeBonusOrbLane), OrbT);
        const float OrbY = HorizonY + OrbT * (RoadBottomY - HorizonY);
        const float Rad  = 8.0f + OrbT * 14.0f;
        PanelBoxParameters Orb {};
        Orb.CenterX        = OrbX;
        Orb.CenterY        = OrbY;
        Orb.WidthPx        = Rad * 2.0f;
        Orb.HeightPx       = Rad * 2.0f;
        Orb.CornerRadiusPx = Rad;
        Orb.HaloRadiusPx   = 10.0f;
        Orb.PrimaryColor   = { 1.00f, 0.84f, 0.18f, 1.0f };
        Orb.SecondaryColor = { 1.00f, 0.52f, 0.10f, 1.0f };
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Orb);
    }

    // Oncoming traffic vehicles across 3 lanes
    for (std::size_t Slot = 0u; Slot < 3u; ++Slot)
    {
        const float Prog = Configuration.ArcadeTrafficProgress01[Slot];
        if (Prog < 0.0f || Prog > 1.05f)
        {
            continue;
        }
        const float CarX  = EvaluateLaneCenterX(static_cast<float>(Configuration.ArcadeTrafficLane[Slot]), Prog);
        const float CarY  = HorizonY + Prog * (RoadBottomY - HorizonY);
        const float Scale = 0.42f + Prog * 0.72f;

        PanelBoxParameters TrafficBody {};
        TrafficBody.CenterX        = CarX;
        TrafficBody.CenterY        = CarY;
        TrafficBody.WidthPx        = 54.0f * Scale;
        TrafficBody.HeightPx       = 74.0f * Scale;
        TrafficBody.CornerRadiusPx = 14.0f * Scale;
        TrafficBody.HaloRadiusPx   = 6.0f * Scale;
        TrafficBody.PrimaryColor   = { 0.96f, 0.26f, 0.36f, 1.0f };
        TrafficBody.SecondaryColor = { 0.44f, 0.08f, 0.16f, 1.0f };
        TrafficBody.Gradient       = BoxGradientDirection::VerticalLinear;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, TrafficBody);
    }

    // Player GT Coupe at bottom with smooth spring lane steering
    const float SmoothLane = ArcadeLaneMotion_.AdvanceMotion(
        static_cast<float>(Configuration.ArcadePlayerLane), 26.0f, 0.86f, Dt);
    const float PlayerX = EvaluateLaneCenterX(SmoothLane, 0.84f);
    const float PlayerY = HorizonY + 0.84f * (RoadBottomY - HorizonY);

    PanelBoxParameters PlayerCar {};
    PlayerCar.CenterX           = PlayerX;
    PlayerCar.CenterY           = PlayerY;
    PlayerCar.WidthPx           = 62.0f;
    PlayerCar.HeightPx          = 88.0f;
    PlayerCar.CornerRadiusPx    = 18.0f;
    PlayerCar.BorderThicknessPx = 2.0f;
    PlayerCar.HaloRadiusPx      = BoostActive ? 18.0f : 8.0f;
    PlayerCar.Gradient          = BoxGradientDirection::VerticalLinear;
    PlayerCar.PrimaryColor      = BoostActive ? RgbaColor { 1.00f, 0.84f, 0.24f, 1.0f } : ArcadeNeon;
    PlayerCar.SecondaryColor    = { 0.08f, 0.28f, 0.42f, 1.0f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, PlayerCar);

    // Twin glowing crimson taillights on player car
    ModularGaugeComponents::AppendOrientedBar(
        OutBuffer, PlayerX - 22.0f, PlayerY + 38.0f, PlayerX - 8.0f, PlayerY + 38.0f,
        5.0f, { 1.00f, 0.18f, 0.24f, 1.0f }, 2.0f, 7.0f);
    ModularGaugeComponents::AppendOrientedBar(
        OutBuffer, PlayerX + 8.0f, PlayerY + 38.0f, PlayerX + 22.0f, PlayerY + 38.0f,
        5.0f, { 1.00f, 0.18f, 0.24f, 1.0f }, 2.0f, 7.0f);

    // Left Telemetry & Scoreboard Column
    PanelBoxParameters ScoreBoard {};
    ScoreBoard.CenterX           = OriginX + 124.0f;
    ScoreBoard.CenterY           = ArenaCy;
    ScoreBoard.WidthPx           = 232.0f;
    ScoreBoard.HeightPx          = 496.0f;
    ScoreBoard.CornerRadiusPx    = 18.0f;
    ScoreBoard.BorderThicknessPx = 1.0f;
    ScoreBoard.PrimaryColor      = { 0.068f, 0.080f, 0.104f, 0.96f };
    ScoreBoard.SecondaryColor    = { 0.18f, 0.24f, 0.32f, 0.82f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, ScoreBoard);

    char ScoreText[32] {};
    std::snprintf(ScoreText, sizeof(ScoreText), "%u PTS", Configuration.ArcadeScorePoints);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "CURRENT SCORE", OriginX + 124.0f, OriginY + 108.0f, 12.0f,
        ArcadeNeon, TextHorizontalAlign::Center, 1.2f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, ScoreText, OriginX + 124.0f, OriginY + 144.0f, 24.0f,
        { 0.98f, 0.99f, 1.00f, 1.0f }, TextHorizontalAlign::Center, 1.0f);

    char BestText[32] {};
    std::snprintf(BestText, sizeof(BestText), "BEST %u", Configuration.ArcadeBestPoints);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, BestText, OriginX + 124.0f, OriginY + 184.0f, 13.0f,
        { 1.00f, 0.78f, 0.24f, 1.0f }, TextHorizontalAlign::Center, 1.0f);

    char ShieldText[32] {};
    std::snprintf(ShieldText, sizeof(ShieldText), "SHIELDS: %u / 3", Configuration.ArcadeShieldCount);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, ShieldText, OriginX + 124.0f, OriginY + 236.0f, 13.5f,
        Configuration.ArcadeShieldCount > 1u ? ArcadeNeon : RgbaColor { 1.00f, 0.34f, 0.34f, 1.0f },
        TextHorizontalAlign::Center, 1.0f);

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::ArcadeSteerLeft,
        OriginX + 124.0f, OriginY + 356.0f, 198.0f, 84.0f, "< STEER LEFT", "LANE LEFT",
        Configuration.ArcadePlayerLane == 0,
        Configuration.HoveredCommand == HmiTouchCommand::ArcadeSteerLeft, ArcadeNeon);

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::ArcadePlayAgain,
        OriginX + 124.0f, OriginY + 478.0f, 198.0f, 68.0f, "PLAY AGAIN", "FRESH ROUND",
        Configuration.ArcadeRoundOver,
        Configuration.HoveredCommand == HmiTouchCommand::ArcadePlayAgain,
        { 1.00f, 0.74f, 0.20f, 1.0f });

    // Right Arcade Controls Column
    PanelBoxParameters RightControls = ScoreBoard;
    RightControls.CenterX = OriginX + 936.0f;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, RightControls);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, BoostActive ? "NITRO OVERDRIVE!" : "ARCADE CONTROLS",
        OriginX + 936.0f, OriginY + 114.0f, 13.0f,
        BoostActive ? RgbaColor { 1.00f, 0.78f, 0.22f, 1.0f } : ArcadeNeon,
        TextHorizontalAlign::Center, 1.1f);

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::ArcadeTriggerBoost,
        OriginX + 936.0f, OriginY + 220.0f, 198.0f, 84.0f,
        BoostActive ? "BOOSTING!" : "NITRO BOOST", "SMASH TRAFFIC",
        BoostActive, Configuration.HoveredCommand == HmiTouchCommand::ArcadeTriggerBoost,
        { 1.00f, 0.74f, 0.18f, 1.0f });

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::ArcadeSteerRight,
        OriginX + 936.0f, OriginY + 356.0f, 198.0f, 84.0f, "STEER RIGHT >", "LANE RIGHT",
        Configuration.ArcadePlayerLane == 2,
        Configuration.HoveredCommand == HmiTouchCommand::ArcadeSteerRight, ArcadeNeon);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "KEYS: A / D / SPACE", OriginX + 936.0f, OriginY + 482.0f, 11.5f,
        { 0.68f, 0.78f, 0.90f, 0.88f }, TextHorizontalAlign::Center, 0.9f);

    // Game Over Replay Overlay inside Arena
    if (Configuration.ArcadeRoundOver)
    {
        PanelBoxParameters OverBanner {};
        OverBanner.CenterX           = ArenaCx;
        OverBanner.CenterY           = ArenaCy;
        OverBanner.WidthPx           = 392.0f;
        OverBanner.HeightPx          = 208.0f;
        OverBanner.CornerRadiusPx    = 20.0f;
        OverBanner.BorderThicknessPx = 2.0f;
        OverBanner.PrimaryColor      = { 0.04f, 0.05f, 0.08f, 0.96f };
        OverBanner.SecondaryColor    = { 1.00f, 0.42f, 0.36f, 0.95f };
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, OverBanner);

        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "RUN COMPLETE // SHIELDS DEPLETED", ArenaCx, ArenaCy - 56.0f, 14.0f,
            { 1.00f, 0.44f, 0.38f, 1.0f }, TextHorizontalAlign::Center, 1.1f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, ScoreText, ArenaCx, ArenaCy - 14.0f, 26.0f,
            { 1.0f, 1.0f, 1.0f, 1.0f }, TextHorizontalAlign::Center, 1.2f);

        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, HmiTouchCommand::ArcadePlayAgain,
            ArenaCx, ArenaCy + 54.0f, 248.0f, 62.0f, "PLAY AGAIN", "START NEW RUN",
            true, Configuration.HoveredCommand == HmiTouchCommand::ArcadePlayAgain, ArcadeNeon);
    }
}

void CenterConsoleHmiEncoder::EncodeThemeStudioPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration,
    float                              OriginX,
    float                              OriginY)
{
    (void)Reading;
    const RgbaColor StudioAccent { 0.68f, 0.46f, 1.00f, 1.0f };

    ReusableHmiAppWidgets::AppendAndroidApplicationHeader(
        OutBuffer, HitRegions_, Typeface, OriginX + 6.0f, OriginY + 2.0f, 1048.0f,
        "COCKPIT THEME STUDIO", "LIVE INSTRUMENT CLUSTER ARCHITECTURE & DASHBOARD WIDGET SUITE",
        StudioAccent, Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack);

    struct ClusterOptionSpec
    {
        ClusterDesignTheme Theme;
        HmiTouchCommand    Cmd;
        const char*        Title;
        const char*        Subtitle;
        RgbaColor          Accent;
    };

    static constexpr ClusterOptionSpec Options[5] {
        { ClusterDesignTheme::SportChronoGForce,       HmiTouchCommand::ThemeSelectCluster0, "01 // SPORT CHRONO G",    "TWIN DIAL + MIRRORED FLANKS",  { 0.16f, 0.90f, 0.98f, 1.0f } },
        { ClusterDesignTheme::ApexHockeyRibbon,        HmiTouchCommand::ThemeSelectCluster1, "02 // APEX HOCKEY RIBBON","CURVED SWEPT RPM TRACK BAR",   { 1.00f, 0.54f, 0.20f, 1.0f } },
        { ClusterDesignTheme::LuxuryFiligreeMedallion, HmiTouchCommand::ThemeSelectCluster2, "03 // GOLD MANDALA",      "24K HOROLOGICAL FILIGREE",     { 0.98f, 0.78f, 0.24f, 1.0f } },
        { ClusterDesignTheme::CobaltDualDialShowcase,  HmiTouchCommand::ThemeSelectCluster3, "04 // COBALT DUAL DIAL",  "CLEAN SYMMETRIC CHRONOGRAPH", { 0.28f, 0.62f, 1.00f, 1.0f } },
        { ClusterDesignTheme::GrandTourerQuadWing,     HmiTouchCommand::ThemeSelectCluster4, "05 // GT 10K QUAD-WING",  "TITANIUM 10,000 RPM + 4 ARCS", { 0.92f, 0.34f, 0.28f, 1.0f } },
    };

    for (int Idx = 0; Idx < 5; ++Idx)
    {
        const int   Col = Idx % 3;
        const int   Row = Idx / 3;
        const float Cx  = OriginX + 186.0f + static_cast<float>(Col) * 344.0f;
        const float Cy  = OriginY + 186.0f + static_cast<float>(Row) * 214.0f;
        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, Options[Idx].Cmd,
            Cx, Cy, 322.0f, 176.0f, Options[Idx].Title, Options[Idx].Subtitle,
            Configuration.ClusterTheme == Options[Idx].Theme,
            Configuration.HoveredCommand == Options[Idx].Cmd, Options[Idx].Accent);
    }

    ModularGaugeComponents::AppendInteractiveTouchTile(
        OutBuffer, HitRegions_, Typeface, HmiTouchCommand::ThemeCycleDashWidgets,
        OriginX + 874.0f, OriginY + 400.0f, 322.0f, 176.0f,
        "3D DASH WIDGETS", "TAP TO STEP RIGHT DISPLAY",
        true, Configuration.HoveredCommand == HmiTouchCommand::ThemeCycleDashWidgets, StudioAccent);
}

void CenterConsoleHmiEncoder::EncodeTelemetryStoragePage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration,
    float                              OriginX,
    float                              OriginY)
{
    (void)Reading;
    const RgbaColor GoldAccent { 0.98f, 0.76f, 0.22f, 1.0f };

    ReusableHmiAppWidgets::AppendAndroidApplicationHeader(
        OutBuffer, HitRegions_, Typeface, OriginX + 6.0f, OriginY + 2.0f, 1048.0f,
        "VEHICLE FILE & TELEMETRY VAULT", "NVME BLACKBOX STORAGE  |  48.6 GB OF 128 GB USED",
        GoldAccent, Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack);

    static constexpr const char* FileNames[5] {
        "ECU_DYNO_LOG_10K.CSV",
        "STELVIO_DASHCAM_4K.MP4",
        "MICHROMA_CLUSTER.TTF",
        "WEISSACH_SUSPENSION.CFG",
        "CABIN_MASTER_AUDIO.FLAC",
    };
    static constexpr const char* FileDetails[5] {
        "14.2 MB  |  4-CHANNEL 100HZ CAN-FD CAPTURE",
        "1.84 GB  |  HDR SURROUND DASHCAM RECORDING",
        "284 KB   |  SIGNED DISTANCE FIELD TYPEFACE",
        "64 KB    |  RIDE HEIGHT -20MM & DAMPER MAP",
        "612 MB   |  96KHZ / 24-BIT LOSSLESS ALBUM",
    };
    static constexpr HmiTouchCommand SlotCmds[5] {
        HmiTouchCommand::StorageSelectSlot0,
        HmiTouchCommand::StorageSelectSlot1,
        HmiTouchCommand::StorageSelectSlot2,
        HmiTouchCommand::StorageSelectSlot3,
        HmiTouchCommand::StorageSelectSlot4,
    };

    for (uint8_t Slot = 0u; Slot < 5u; ++Slot)
    {
        const float Sy = OriginY + 114.0f + static_cast<float>(Slot) * 94.0f;
        ModularGaugeComponents::AppendInteractiveTouchTile(
            OutBuffer, HitRegions_, Typeface, SlotCmds[Slot],
            OriginX + 318.0f, Sy, 608.0f, 78.0f, FileNames[Slot], FileDetails[Slot],
            (Configuration.StorageSelectedSlot % 5u) == Slot,
            Configuration.HoveredCommand == SlotCmds[Slot], GoldAccent);
    }

    // Right Storage Inspector & Live Trace Preview
    PanelBoxParameters Inspector {};
    Inspector.CenterX           = OriginX + 844.0f;
    Inspector.CenterY           = OriginY + 318.0f;
    Inspector.WidthPx           = 396.0f;
    Inspector.HeightPx          = 488.0f;
    Inspector.CornerRadiusPx    = 18.0f;
    Inspector.BorderThicknessPx = 1.0f;
    Inspector.PrimaryColor      = { 0.068f, 0.080f, 0.104f, 0.96f };
    Inspector.SecondaryColor    = { 0.22f, 0.26f, 0.34f, 0.85f };
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Inspector);

    const uint8_t Picked = Configuration.StorageSelectedSlot % 5u;
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "SELECTED ARTIFACT PREVIEW", OriginX + 844.0f, OriginY + 112.0f, 12.5f,
        GoldAccent, TextHorizontalAlign::Center, 1.2f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, FileNames[Picked], OriginX + 844.0f, OriginY + 150.0f, 15.0f,
        { 0.98f, 0.99f, 1.00f, 1.0f }, TextHorizontalAlign::Center, 0.9f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, FileDetails[Picked], OriginX + 844.0f, OriginY + 180.0f, 10.5f,
        { 0.68f, 0.78f, 0.90f, 0.92f }, TextHorizontalAlign::Center, 0.7f);

    ModularGaugeComponents::AppendOscilloscopeStrip(
        OutBuffer, OriginX + 844.0f, OriginY + 320.0f, 344.0f, 168.0f,
        0.125f + 0.25f * static_cast<float>(Picked % 4u), 2.0f, 0.30f, 12.0f,
        GoldAccent, GoldAccent);

    ModularGaugeComponents::AppendSegmentedMeter(
        OutBuffer, OriginX + 844.0f, OriginY + 488.0f, 340.0f, 22.0f, 16u,
        0.38f, 3.5f, 3.0f, false, GoldAccent, { 0.20f, 0.90f, 0.72f, 1.0f });
}

HmiTouchCommand CenterConsoleHmiEncoder::ResolveTouchCommand(float NormalizedU, float NormalizedV) const noexcept
{
    const float Px = NormalizedU * static_cast<float>(LastWidthPx_);
    const float Py = NormalizedV * static_cast<float>(LastHeightPx_);
    for (auto It = HitRegions_.rbegin(); It != HitRegions_.rend(); ++It)
    {
        if (Px >= It->MinX && Px <= It->MaxX && Py >= It->MinY && Py <= It->MaxY)
        {
            return It->Command;
        }
    }
    return HmiTouchCommand::None;
}

void CenterConsoleHmiEncoder::ApplyTouchCommand(
    HmiTouchCommand              Command,
    HmiInteractiveConfiguration& InOutConfiguration) noexcept
{
    switch (Command)
    {
        case HmiTouchCommand::SelectPageNavigation:
            InOutConfiguration.ActivePage = HmiPageCategory::RouteNavigation;
            break;
        case HmiTouchCommand::SelectPageDynamics:
            InOutConfiguration.ActivePage = HmiPageCategory::VehicleDynamics;
            break;
        case HmiTouchCommand::SelectPageClimate:
            InOutConfiguration.ActivePage = HmiPageCategory::CabinClimate;
            break;
        case HmiTouchCommand::SelectPageCamera:
            InOutConfiguration.ActivePage = HmiPageCategory::CameraTelemetry;
            break;
        case HmiTouchCommand::SelectPageMedia:
            InOutConfiguration.ActivePage = HmiPageCategory::MediaAcoustics;
            break;
        case HmiTouchCommand::SelectDriveComfort:
            InOutConfiguration.DriveProfile          = VehicleDriveProfile::Comfort;
            InOutConfiguration.SuspensionStiffness01 = 0.30f;
            break;
        case HmiTouchCommand::SelectDriveSport:
            InOutConfiguration.DriveProfile          = VehicleDriveProfile::Sport;
            InOutConfiguration.SuspensionStiffness01 = 0.68f;
            break;
        case HmiTouchCommand::SelectDriveTrack:
            InOutConfiguration.DriveProfile          = VehicleDriveProfile::Track;
            InOutConfiguration.SuspensionStiffness01 = 0.92f;
            break;
        case HmiTouchCommand::SelectDriveDrift:
            InOutConfiguration.DriveProfile          = VehicleDriveProfile::Drift;
            InOutConfiguration.TractionTcsEnabled    = false;
            InOutConfiguration.SuspensionStiffness01 = 0.78f;
            break;
        case HmiTouchCommand::ToggleStabilityEsc:
            InOutConfiguration.StabilityEscEnabled = !InOutConfiguration.StabilityEscEnabled;
            break;
        case HmiTouchCommand::ToggleTractionTcs:
            InOutConfiguration.TractionTcsEnabled = !InOutConfiguration.TractionTcsEnabled;
            break;
        case HmiTouchCommand::ToggleAeroWing:
            InOutConfiguration.ActiveAeroEnabled = !InOutConfiguration.ActiveAeroEnabled;
            break;
        case HmiTouchCommand::CycleClusterTheme:
            InOutConfiguration.ClusterTheme = static_cast<ClusterDesignTheme>(
                (static_cast<uint8_t>(InOutConfiguration.ClusterTheme) + 1u) %
                static_cast<uint8_t>(ClusterDesignTheme::Count));
            break;
        case HmiTouchCommand::DriverTempUp:
            InOutConfiguration.DriverTempCelsius = std::min(28.0f, InOutConfiguration.DriverTempCelsius + 0.5f);
            break;
        case HmiTouchCommand::DriverTempDown:
            InOutConfiguration.DriverTempCelsius = std::max(16.0f, InOutConfiguration.DriverTempCelsius - 0.5f);
            break;
        case HmiTouchCommand::PassengerTempUp:
            InOutConfiguration.PassengerTempCelsius = std::min(28.0f, InOutConfiguration.PassengerTempCelsius + 0.5f);
            break;
        case HmiTouchCommand::PassengerTempDown:
            InOutConfiguration.PassengerTempCelsius = std::max(16.0f, InOutConfiguration.PassengerTempCelsius - 0.5f);
            break;
        case HmiTouchCommand::FanSpeedStep:
            InOutConfiguration.CabinFanLevel = (InOutConfiguration.CabinFanLevel + 1u) % 8u;
            break;
        case HmiTouchCommand::ToggleSeatHeatLeft:
            InOutConfiguration.LeftSeatHeatLevel = (InOutConfiguration.LeftSeatHeatLevel + 1u) % 4u;
            break;
        case HmiTouchCommand::ToggleSeatHeatRight:
            InOutConfiguration.RightSeatHeatLevel = (InOutConfiguration.RightSeatHeatLevel + 1u) % 4u;
            break;
        case HmiTouchCommand::ToggleWindshieldHud:
            InOutConfiguration.WindshieldHudEnabled = !InOutConfiguration.WindshieldHudEnabled;
            break;
        case HmiTouchCommand::CycleCameraSource:
            InOutConfiguration.CameraSource = static_cast<CameraViewpointSource>(
                (static_cast<uint8_t>(InOutConfiguration.CameraSource) + 1u) %
                static_cast<uint8_t>(CameraViewpointSource::Count));
            break;
        case HmiTouchCommand::RouteZoomIn:
            InOutConfiguration.NavigationZoomLevel = std::min(2.2f, InOutConfiguration.NavigationZoomLevel + 0.25f);
            break;
        case HmiTouchCommand::RouteZoomOut:
            InOutConfiguration.NavigationZoomLevel = std::max(0.5f, InOutConfiguration.NavigationZoomLevel - 0.25f);
            break;
        case HmiTouchCommand::ToggleMediaPlayback:
            InOutConfiguration.MediaPlaying = !InOutConfiguration.MediaPlaying;
            break;
        case HmiTouchCommand::NextMediaTrack:
            InOutConfiguration.MediaTrackIndex = (InOutConfiguration.MediaTrackIndex + 1u) % 3u;
            break;
        case HmiTouchCommand::OpenAppLauncherGrid:
            InOutConfiguration.ActivePage = HmiPageCategory::AppLauncherHome;
            break;
        case HmiTouchCommand::AndroidNavigateBack:
            if (InOutConfiguration.ActivePage == HmiPageCategory::EditorialFeedApp &&
                InOutConfiguration.FeedReaderExpanded)
            {
                InOutConfiguration.FeedReaderExpanded = false;
            }
            else
            {
                InOutConfiguration.ActivePage = HmiPageCategory::AppLauncherHome;
            }
            break;
        case HmiTouchCommand::LaunchCarCustomizerApp:
            InOutConfiguration.ActivePage = HmiPageCategory::VehicleCustomizerApp;
            break;
        case HmiTouchCommand::LaunchEditorialFeedApp:
            InOutConfiguration.ActivePage = HmiPageCategory::EditorialFeedApp;
            break;
        case HmiTouchCommand::LaunchAppMarketStore:
            InOutConfiguration.ActivePage = HmiPageCategory::ApplicationMarketApp;
            break;
        case HmiTouchCommand::LaunchArcadeGameApp:
            InOutConfiguration.ActivePage = HmiPageCategory::ArcadeRacerApp;
            break;
        case HmiTouchCommand::LaunchThemeStudioApp:
            InOutConfiguration.ActivePage = HmiPageCategory::ThemeStudioApp;
            break;
        case HmiTouchCommand::LaunchStorageFilesApp:
            InOutConfiguration.ActivePage = HmiPageCategory::TelemetryStorageApp;
            break;
        case HmiTouchCommand::SelectCustomizerLighting:
            InOutConfiguration.CustomizerSection = VehicleCustomizerSection::ExteriorCabinLighting;
            break;
        case HmiTouchCommand::SelectCustomizerSuspension:
            InOutConfiguration.CustomizerSection = VehicleCustomizerSection::AdaptiveAirSuspension;
            break;
        case HmiTouchCommand::SelectCustomizerSeating:
            InOutConfiguration.CustomizerSection = VehicleCustomizerSection::CabinSeatingLayout;
            break;
        case HmiTouchCommand::CycleHeadlampMode:
            InOutConfiguration.HeadlampMode = static_cast<ExteriorHeadlampMode>(
                (static_cast<uint8_t>(InOutConfiguration.HeadlampMode) + 1u) %
                static_cast<uint8_t>(ExteriorHeadlampMode::Count));
            break;
        case HmiTouchCommand::ToggleDaytimeSignature:
            InOutConfiguration.DaytimeSignatureAmber = !InOutConfiguration.DaytimeSignatureAmber;
            break;
        case HmiTouchCommand::ToggleWelcomeCarpet:
            InOutConfiguration.WelcomeLightCarpetActive = !InOutConfiguration.WelcomeLightCarpetActive;
            break;
        case HmiTouchCommand::SelectAmbientSwatch0:
        case HmiTouchCommand::SelectAmbientSwatch1:
        case HmiTouchCommand::SelectAmbientSwatch2:
        case HmiTouchCommand::SelectAmbientSwatch3:
        case HmiTouchCommand::SelectAmbientSwatch4:
            InOutConfiguration.CabinAmbientColorIndex = static_cast<uint8_t>(
                static_cast<uint8_t>(Command) - static_cast<uint8_t>(HmiTouchCommand::SelectAmbientSwatch0));
            break;
        case HmiTouchCommand::SelectRideHeightLow:
            InOutConfiguration.RideHeightPreset = SuspensionHeightPreset::TrackLowered;
            break;
        case HmiTouchCommand::SelectRideHeightNormal:
            InOutConfiguration.RideHeightPreset = SuspensionHeightPreset::NormalRoad;
            break;
        case HmiTouchCommand::SelectRideHeightLift:
            InOutConfiguration.RideHeightPreset = SuspensionHeightPreset::RampLift;
            break;
        case HmiTouchCommand::ToggleAntiRollBar:
            InOutConfiguration.AntiRollFirmActive = !InOutConfiguration.AntiRollFirmActive;
            break;
        case HmiTouchCommand::SelectSeatingSport:
            InOutConfiguration.SeatingPreset       = CabinSeatingPreset::DriverSport;
            InOutConfiguration.SeatReclineDegrees  = 18.0f;
            InOutConfiguration.SeatSlideNormalized = 0.42f;
            break;
        case HmiTouchCommand::SelectSeatingLounge:
            InOutConfiguration.SeatingPreset       = CabinSeatingPreset::ExecutiveLounge;
            InOutConfiguration.SeatReclineDegrees  = 42.0f;
            InOutConfiguration.SeatSlideNormalized = 0.78f;
            InOutConfiguration.SeatMassageMode     = 1u;
            break;
        case HmiTouchCommand::SelectSeatingCargo:
            InOutConfiguration.SeatingPreset       = CabinSeatingPreset::CargoFlatFold;
            InOutConfiguration.SeatReclineDegrees  = 22.0f;
            InOutConfiguration.SeatSlideNormalized = 0.50f;
            break;
        case HmiTouchCommand::SelectSeatingCamp:
            InOutConfiguration.SeatingPreset       = CabinSeatingPreset::CampRelax;
            InOutConfiguration.SeatReclineDegrees  = 45.0f;
            InOutConfiguration.SeatSlideNormalized = 0.85f;
            InOutConfiguration.SeatMassageMode     = 2u;
            break;
        case HmiTouchCommand::SeatReclineDecrease:
            InOutConfiguration.SeatReclineDegrees = std::max(14.0f, InOutConfiguration.SeatReclineDegrees - 4.0f);
            break;
        case HmiTouchCommand::SeatReclineIncrease:
            InOutConfiguration.SeatReclineDegrees = std::min(46.0f, InOutConfiguration.SeatReclineDegrees + 4.0f);
            break;
        case HmiTouchCommand::SeatSlideForward:
            InOutConfiguration.SeatSlideNormalized = std::max(0.0f, InOutConfiguration.SeatSlideNormalized - 0.12f);
            break;
        case HmiTouchCommand::SeatSlideRearward:
            InOutConfiguration.SeatSlideNormalized = std::min(1.0f, InOutConfiguration.SeatSlideNormalized + 0.12f);
            break;
        case HmiTouchCommand::CycleSeatMassageMode:
            InOutConfiguration.SeatMassageMode = static_cast<uint8_t>((InOutConfiguration.SeatMassageMode + 1u) % 3u);
            break;
        case HmiTouchCommand::FeedPreviousStory:
            InOutConfiguration.FeedArticleIndex = static_cast<uint8_t>((InOutConfiguration.FeedArticleIndex + 3u) % 4u);
            break;
        case HmiTouchCommand::FeedNextStory:
            InOutConfiguration.FeedArticleIndex = static_cast<uint8_t>((InOutConfiguration.FeedArticleIndex + 1u) % 4u);
            break;
        case HmiTouchCommand::FeedToggleLike:
            InOutConfiguration.FeedLikedMask ^= static_cast<uint8_t>(1u << (InOutConfiguration.FeedArticleIndex % 4u));
            break;
        case HmiTouchCommand::FeedToggleBookmark:
            InOutConfiguration.FeedSavedMask ^= static_cast<uint8_t>(1u << (InOutConfiguration.FeedArticleIndex % 4u));
            break;
        case HmiTouchCommand::FeedToggleReader:
            InOutConfiguration.FeedReaderExpanded = !InOutConfiguration.FeedReaderExpanded;
            break;
        case HmiTouchCommand::MarketFilterAll:
            InOutConfiguration.MarketCategoryIndex = 0u;
            break;
        case HmiTouchCommand::MarketFilterDriving:
            InOutConfiguration.MarketCategoryIndex = 1u;
            break;
        case HmiTouchCommand::MarketFilterMedia:
            InOutConfiguration.MarketCategoryIndex = 2u;
            break;
        case HmiTouchCommand::MarketActionSlot0:
        case HmiTouchCommand::MarketActionSlot1:
        case HmiTouchCommand::MarketActionSlot2:
        case HmiTouchCommand::MarketActionSlot3:
        case HmiTouchCommand::MarketActionSlot4:
        case HmiTouchCommand::MarketActionSlot5:
        {
            const uint8_t Slot = static_cast<uint8_t>(
                static_cast<uint8_t>(Command) - static_cast<uint8_t>(HmiTouchCommand::MarketActionSlot0));
            const uint8_t BitMask = static_cast<uint8_t>(1u << Slot);
            if ((InOutConfiguration.MarketInstalledMask & BitMask) != 0u)
            {
                // Installed app: launch linked automotive experience (or toggle reinstall on utility slots)
                if (Slot == 0u)      InOutConfiguration.ActivePage = HmiPageCategory::VehicleDynamics;
                else if (Slot == 1u) InOutConfiguration.ActivePage = HmiPageCategory::MediaAcoustics;
                else if (Slot == 2u) InOutConfiguration.ActivePage = HmiPageCategory::RouteNavigation;
                else                 InOutConfiguration.MarketInstalledMask &= static_cast<uint8_t>(~BitMask);
            }
            else if (InOutConfiguration.MarketDownloadingSlot != static_cast<int8_t>(Slot))
            {
                InOutConfiguration.MarketDownloadingSlot    = static_cast<int8_t>(Slot);
                InOutConfiguration.MarketDownloadProgress01 = 0.04f;
            }
            break;
        }
        case HmiTouchCommand::ArcadeSteerLeft:
            InOutConfiguration.ArcadePlayerLane = std::max<int8_t>(0, static_cast<int8_t>(InOutConfiguration.ArcadePlayerLane - 1));
            break;
        case HmiTouchCommand::ArcadeSteerRight:
            InOutConfiguration.ArcadePlayerLane = std::min<int8_t>(2, static_cast<int8_t>(InOutConfiguration.ArcadePlayerLane + 1));
            break;
        case HmiTouchCommand::ArcadeTriggerBoost:
            if (!InOutConfiguration.ArcadeRoundOver)
            {
                InOutConfiguration.ArcadeBoostRemainingSec = 2.2f;
            }
            break;
        case HmiTouchCommand::ArcadePlayAgain:
            InOutConfiguration.ArcadeRoundOver          = false;
            InOutConfiguration.ArcadeShieldCount        = 3u;
            InOutConfiguration.ArcadeScorePoints        = 0u;
            InOutConfiguration.ArcadePlayerLane         = 1;
            InOutConfiguration.ArcadeTrafficProgress01  = { 0.06f, 0.42f, 0.74f };
            InOutConfiguration.ArcadeTrafficLane        = { 0u, 2u, 0u };
            InOutConfiguration.ArcadeBonusOrbProgress01 = 0.26f;
            InOutConfiguration.ArcadeBonusOrbLane       = 1u;
            InOutConfiguration.ArcadeBoostRemainingSec  = 0.0f;
            InOutConfiguration.ArcadeHitCooldownSec     = 0.0f;
            break;
        case HmiTouchCommand::ThemeSelectCluster0:
        case HmiTouchCommand::ThemeSelectCluster1:
        case HmiTouchCommand::ThemeSelectCluster2:
        case HmiTouchCommand::ThemeSelectCluster3:
        case HmiTouchCommand::ThemeSelectCluster4:
            InOutConfiguration.ClusterTheme = static_cast<ClusterDesignTheme>(
                static_cast<uint8_t>(Command) - static_cast<uint8_t>(HmiTouchCommand::ThemeSelectCluster0));
            break;
        case HmiTouchCommand::ThemeCycleDashWidgets:
            InOutConfiguration.WidgetLayout = static_cast<DashboardWidgetLayout>(
                (static_cast<uint8_t>(InOutConfiguration.WidgetLayout) + 1u) %
                static_cast<uint8_t>(DashboardWidgetLayout::Count));
            break;
        case HmiTouchCommand::RadioStepStationDown:
            InOutConfiguration.RadioFrequencyMhz -= 2.3f;
            if (InOutConfiguration.RadioFrequencyMhz < 88.1f) InOutConfiguration.RadioFrequencyMhz = 107.7f;
            break;
        case HmiTouchCommand::RadioStepStationUp:
            InOutConfiguration.RadioFrequencyMhz += 2.3f;
            if (InOutConfiguration.RadioFrequencyMhz > 107.9f) InOutConfiguration.RadioFrequencyMhz = 88.5f;
            break;
        case HmiTouchCommand::StorageSelectSlot0:
        case HmiTouchCommand::StorageSelectSlot1:
        case HmiTouchCommand::StorageSelectSlot2:
        case HmiTouchCommand::StorageSelectSlot3:
        case HmiTouchCommand::StorageSelectSlot4:
            InOutConfiguration.StorageSelectedSlot = static_cast<uint8_t>(
                static_cast<uint8_t>(Command) - static_cast<uint8_t>(HmiTouchCommand::StorageSelectSlot0));
            break;
        case HmiTouchCommand::None:
        default:
            break;
    }
    if (Command != HmiTouchCommand::None)
    {
        InOutConfiguration.TouchPulse01 = 1.0f;
    }
}

std::span<const uint8_t> CenterConsoleHmiEncoder::InspectWaveformTexelsRgba8() const noexcept
{
    return WaveformTexelsRgba8_;
}

} // namespace Frontier::Components::Instrumentation
