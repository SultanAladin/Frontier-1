/*============================================================================================================================================
                                                   CENTERCONSOLEHMIENCODER.CPP
============================================================================================================================================*/
// 🧩 Modular implementation of Surface 3: Full-bleed Android 14 Material You Tablet OS & Interactive Application Suite

#include "Engine/Components/Instrumentation/CenterConsoleHmiEncoder.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>

namespace Frontier::Components::Instrumentation
{

namespace
{

constexpr float PiConst = 3.14159265359f;

struct EditorialArticleMetadata
{
    const char* CategoryTag;
    const char* ReadTimeTag;
    const char* HeadlineText;
    const char* ShortListTitle;
    const char* SummaryLine0;
    const char* SummaryLine1;
    const char* SummaryLine2;
    const char* ExtendedLine0;
    const char* ExtendedLine1;
    const char* ExtendedLine2;
    uint32_t    BaseLikeCount;
};

constexpr std::array<EditorialArticleMetadata, 4u> kEditorialArticles {{
    {
        "Powertrain",
        "4 min read  |  Nov 30",
        "Inside the 800V Silicon-Carbide Twin Inverter",
        "800V Silicon-Carbide Inverter",
        "Dual-sided sintered silver cooling cuts switching losses by 38%",
        "under track load while enabling 350 kW peak DC fast charging.",
        "Torque vectoring updates every 1.2 ms across all four wheels.",
        "Hairpin copper stators and oil-immersed rotor sleeves sustain peak",
        "thermal output across twelve consecutive grand-prix laps without",
        "derating cabin climate capacity or regenerative braking.",
        248u
    },
    {
        "Aerodynamics",
        "5 min read  |  Nov 30",
        "Active Ground-Effect Diffuser & Venturi Tunnels",
        "Active Venturi Ground-Effect",
        "Underbody strakes pair with a twin-actuator wing to balance 420 kg",
        "of downforce without penalizing highway grand-touring efficiency.",
        "In cruise mode, motorized gill louvers seal flush in 180 ms.",
        "Under threshold braking above 140 km/h, the rear wing pitches to",
        "34 degrees as an airbrake that shifts aero balance four percent",
        "rearward to stabilize high-speed corner entry.",
        319u
    },
    {
        "Acoustics",
        "3 min read  |  Nov 29",
        "Spatial 24-Channel Beryllium Cabin Soundstage",
        "24-Channel Beryllium Audio",
        "Headrest near-field transducers isolate navigation prompts solely",
        "to the driver seat while passengers enjoy 24-bit studio masters.",
        "Road accelerometers cancel tyre cavity noise by 18 dB on tarmac.",
        "Wavefront synthesis reconstructs concert hall reflections matched",
        "to the exact seating recline angle chosen in Car Settings.",
        "Zero phase smear is maintained across all cabin seats.",
        194u
    },
    {
        "Graphics",
        "6 min read  |  Nov 28",
        "Zero-Readback GPU Slang Cockpit Rendering",
        "GPU Slang Cockpit Renderer",
        "Every dial, Material surface, Bezier route, and TrueType glyph draws",
        "from a compact 96-byte instanced SDF stream in under 20 microseconds.",
        "Analytic anti-aliasing keeps typography sharp at any viewing angle.",
        "All four cockpit displays share one unified C++20 and Slang pipeline,",
        "eliminating off-screen texture bloat while keeping instant touch",
        "response across 3D cockpit and HiDPI tablet views.",
        412u
    },
}};

struct MarketPackageListing
{
    const char*          TitleText;
    const char*          DeveloperText;
    const char*          RatingSizeText;
    uint8_t              CategoryGroup; // 1 = Driving, 2 = Media
    ApplicationIconMotif IconMotif;
};

constexpr std::array<MarketPackageListing, 6u> kMarketPackages {{
    { "Track Chrono Pro",     "Frontier Motorsport",  "4.9     |  48 MB",  1u, ApplicationIconMotif::ChronoGauge },
    { "Tidal Lossless HiFi",  "TIDAL Audio",          "4.8     |  64 MB",  2u, ApplicationIconMotif::HeadphoneAudio },
    { "Alpine Weather Radar", "MeteoSwiss Labs",      "4.7     |  39 MB",  1u, ApplicationIconMotif::WeatherSunCloud },
    { "Cinema Lounge HDR",    "Dolby Cabin Media",    "4.9     |  92 MB",  2u, ApplicationIconMotif::VideoCinema },
    { "PlugShare Route EV",   "Recargo Network",      "4.8     |  51 MB",  1u, ApplicationIconMotif::ChargingBolt },
    { "V2X Hazard Shield",    "Autotalks Safety",     "4.9     |  34 MB",  1u, ApplicationIconMotif::RadarShield },
}};

uint32_t AdvanceLinearCongruentialSeed(uint32_t Seed) noexcept
{
    return Seed * 1664525u + 1013904223u;
}

void AppendRowSettingContainer(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    float                              CenterX,
    float                              CenterY,
    float                              WidthPx,
    float                              HeightPx,
    std::string_view                   TitleText,
    std::string_view                   SubtitleText)
{
    SurfaceContainerDescriptor Row {};
    Row.CenterX        = CenterX;
    Row.CenterY        = CenterY;
    Row.WidthPx        = WidthPx;
    Row.HeightPx       = HeightPx;
    Row.CornerRadiusPx = 20.0f;
    Row.PrimaryTint    = { 0.102f, 0.122f, 0.168f, 0.96f };
    Row.SecondaryTint  = { 0.088f, 0.106f, 0.148f, 0.98f };
    Row.ElevatedShadow = false;
    GraphicalInterfaceWidgets::AppendSurfaceContainer(OutBuffer, Row);

    const float LeftTextX = CenterX - 0.5f * WidthPx + 22.0f;
    if (SubtitleText.empty())
    {
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, TitleText,
            LeftTextX, CenterY, 14.5f, { 0.94f, 0.96f, 1.00f, 1.0f }, TextHorizontalAlign::Left, 0.2f);
    }
    else
    {
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, TitleText,
            LeftTextX, CenterY - 9.0f, 14.5f, { 0.94f, 0.96f, 1.00f, 1.0f }, TextHorizontalAlign::Left, 0.2f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, SubtitleText,
            LeftTextX, CenterY + 11.0f, 12.0f, { 0.62f, 0.69f, 0.80f, 0.92f }, TextHorizontalAlign::Left, 0.2f);
    }
}

} // namespace

void CenterConsoleHmiEncoder::Initialize() noexcept
{
    PageSlideMotion_    = {};
    ArcadeLaneMotion_   = {};
    ArcadeLaneMotion_.Position = 1.0f;
    ArcadeLaneMotion_.Seeded   = true;
    HitRegions_.clear();
    SampleAccumSeconds_ = 0.0;
    RingSamples_.fill(0.5f);
    WaveformTexelsRgba8_.assign(WaveformSampleCount * WaveformChannelCount * 4u, 128u);
}

void CenterConsoleHmiEncoder::AdvanceWaveformSamples(const VehicleInstrumentReading& Reading) noexcept
{
    SampleAccumSeconds_ += static_cast<double>(std::max(0.0f, Reading.DeltaSeconds));
    if (SampleAccumSeconds_ < (1.0 / 30.0))
    {
        return;
    }
    SampleAccumSeconds_ = 0.0;

    for (uint32_t Row = 0u; Row < WaveformChannelCount; ++Row)
    {
        for (uint32_t Col = 0u; Col + 1u < WaveformSampleCount; ++Col)
        {
            RingSamples_[Row * WaveformSampleCount + Col] = RingSamples_[Row * WaveformSampleCount + Col + 1u];
        }
    }

    const float Rpm01   = std::clamp(Reading.EngineRpm / std::max(1000.0f, Reading.MaximumRpm), 0.0f, 1.0f);
    const float Speed01 = std::clamp(Reading.SpeedKph / 280.0f, 0.0f, 1.0f);
    const float LatG01  = std::clamp(0.5f + 0.35f * Reading.LateralG, 0.05f, 0.95f);
    const float Thr01   = std::clamp(Reading.Throttle01, 0.0f, 1.0f);

    const uint32_t LastCol = WaveformSampleCount - 1u;
    RingSamples_[0u * WaveformSampleCount + LastCol] = std::clamp(0.12f + 0.80f * Rpm01, 0.04f, 0.96f);
    RingSamples_[1u * WaveformSampleCount + LastCol] = std::clamp(0.10f + 0.82f * Speed01, 0.04f, 0.96f);
    RingSamples_[2u * WaveformSampleCount + LastCol] = LatG01;
    RingSamples_[3u * WaveformSampleCount + LastCol] = std::clamp(0.10f + 0.82f * Thr01, 0.04f, 0.96f);

    if (WaveformTexelsRgba8_.size() != WaveformSampleCount * WaveformChannelCount * 4u)
    {
        WaveformTexelsRgba8_.assign(WaveformSampleCount * WaveformChannelCount * 4u, 128u);
    }

    for (uint32_t Row = 0u; Row < WaveformChannelCount; ++Row)
    {
        for (uint32_t Col = 0u; Col < WaveformSampleCount; ++Col)
        {
            const uint8_t ByteSample = static_cast<uint8_t>(
                std::lround(std::clamp(RingSamples_[Row * WaveformSampleCount + Col], 0.0f, 1.0f) * 255.0f));
            const size_t Base = static_cast<size_t>((Row * WaveformSampleCount + Col) * 4u);
            WaveformTexelsRgba8_[Base + 0u] = ByteSample;
            WaveformTexelsRgba8_[Base + 1u] = ByteSample;
            WaveformTexelsRgba8_[Base + 2u] = ByteSample;
            WaveformTexelsRgba8_[Base + 3u] = 255u;
        }
    }
}

void CenterConsoleHmiEncoder::AdvanceApplicationTimeline(
    float                        DeltaSeconds,
    HmiInteractiveConfiguration& InOutConfiguration) noexcept
{
    const float Dt = std::clamp(DeltaSeconds, 0.0f, 0.10f);

    if (InOutConfiguration.TouchPulse01 > 0.0f)
    {
        InOutConfiguration.TouchPulse01 = std::max(0.0f, InOutConfiguration.TouchPulse01 - Dt * 3.2f);
    }

    // Live Play Store package download progression
    if (InOutConfiguration.MarketDownloadingSlot >= 0 && InOutConfiguration.MarketDownloadingSlot < 6)
    {
        InOutConfiguration.MarketDownloadProgress01 += Dt * 0.95f;
        if (InOutConfiguration.MarketDownloadProgress01 >= 1.0f)
        {
            const uint8_t Bit = static_cast<uint8_t>(1u << static_cast<uint8_t>(InOutConfiguration.MarketDownloadingSlot));
            InOutConfiguration.MarketInstalledMask     |= Bit;
            InOutConfiguration.MarketDownloadingSlot    = -1;
            InOutConfiguration.MarketDownloadProgress01 = 0.0f;
        }
    }

    // Live 60-FPS Apex GT Rush arcade highway simulation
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

        const float SpeedMul = (InOutConfiguration.ArcadeBoostRemainingSec > 0.0f) ? 1.75f : 1.0f;
        InOutConfiguration.ArcadeRoadScroll01 = std::fmod(InOutConfiguration.ArcadeRoadScroll01 + Dt * 1.9f * SpeedMul, 1.0f);
        InOutConfiguration.ArcadeScorePoints += static_cast<uint32_t>(std::max(1.0f, std::round(Dt * 85.0f * SpeedMul)));
        InOutConfiguration.ArcadeBestPoints   = std::max(InOutConfiguration.ArcadeBestPoints, InOutConfiguration.ArcadeScorePoints);

        // Bonus orb
        InOutConfiguration.ArcadeBonusOrbProgress01 += Dt * 0.50f * SpeedMul;
        if (InOutConfiguration.ArcadeBonusOrbProgress01 >= 0.84f && InOutConfiguration.ArcadeBonusOrbProgress01 <= 0.96f)
        {
            if (static_cast<int8_t>(InOutConfiguration.ArcadeBonusOrbLane) == InOutConfiguration.ArcadePlayerLane)
            {
                InOutConfiguration.ArcadeScorePoints += 150u;
                InOutConfiguration.ArcadeBestPoints   = std::max(InOutConfiguration.ArcadeBestPoints, InOutConfiguration.ArcadeScorePoints);
                InOutConfiguration.ArcadeBonusOrbProgress01 = 1.15f;
            }
        }
        if (InOutConfiguration.ArcadeBonusOrbProgress01 > 1.06f)
        {
            InOutConfiguration.ArcadeBonusOrbProgress01 = 0.0f;
            InOutConfiguration.ArcadeSpawnSeed          = AdvanceLinearCongruentialSeed(InOutConfiguration.ArcadeSpawnSeed);
            InOutConfiguration.ArcadeBonusOrbLane       = static_cast<uint8_t>((InOutConfiguration.ArcadeSpawnSeed >> 16u) % 3u);
        }

        // Traffic rivals
        for (size_t Idx = 0u; Idx < 3u; ++Idx)
        {
            const float LaneRate = (0.44f + 0.07f * static_cast<float>(Idx)) * SpeedMul;
            InOutConfiguration.ArcadeTrafficProgress01[Idx] += Dt * LaneRate;

            const float Prog = InOutConfiguration.ArcadeTrafficProgress01[Idx];
            if (Prog >= 0.82f && Prog <= 0.95f && InOutConfiguration.ArcadeHitCooldownSec <= 0.0f)
            {
                if (static_cast<int8_t>(InOutConfiguration.ArcadeTrafficLane[Idx]) == InOutConfiguration.ArcadePlayerLane)
                {
                    if (InOutConfiguration.ArcadeBoostRemainingSec > 0.0f)
                    {
                        InOutConfiguration.ArcadeScorePoints += 100u;
                        InOutConfiguration.ArcadeTrafficProgress01[Idx] = 1.15f;
                    }
                    else
                    {
                        InOutConfiguration.ArcadeHitCooldownSec = 0.85f;
                        if (InOutConfiguration.ArcadeShieldCount > 0u)
                        {
                            --InOutConfiguration.ArcadeShieldCount;
                        }
                        if (InOutConfiguration.ArcadeShieldCount == 0u)
                        {
                            InOutConfiguration.ArcadeRoundOver = true;
                        }
                    }
                }
            }

            if (InOutConfiguration.ArcadeTrafficProgress01[Idx] > 1.08f)
            {
                InOutConfiguration.ArcadeTrafficProgress01[Idx] = 0.0f;
                InOutConfiguration.ArcadeSpawnSeed              = AdvanceLinearCongruentialSeed(InOutConfiguration.ArcadeSpawnSeed);
                InOutConfiguration.ArcadeTrafficLane[Idx]       = static_cast<uint8_t>((InOutConfiguration.ArcadeSpawnSeed >> 12u) % 3u);
                InOutConfiguration.ArcadeScorePoints           += 25u;
                InOutConfiguration.ArcadeBestPoints             = std::max(InOutConfiguration.ArcadeBestPoints, InOutConfiguration.ArcadeScorePoints);
            }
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

    LastWidthPx_  = OutBuffer.QueryWidthPx();
    LastHeightPx_ = OutBuffer.QueryHeightPx();
    AdvanceWaveformSamples(Reading);

    const float Dt = std::clamp(Reading.DeltaSeconds, 1.0f / 240.0f, 0.05f);
    (void)PageSlideMotion_.AdvanceMotion(static_cast<float>(Configuration.ActivePage), 20.0f, 0.88f, Dt);
    (void)ArcadeLaneMotion_.AdvanceMotion(static_cast<float>(Configuration.ArcadePlayerLane), 22.0f, 0.86f, Dt);

    const float WidthF  = static_cast<float>(LastWidthPx_);
    const float HeightF = static_cast<float>(LastHeightPx_);
    const RgbaColor Accent = GraphicalInterfaceWidgets::QueryAmbientAccentTint(Configuration.CabinAmbientColorIndex);

    // Base full-bleed Android Material Dark canvas or Home Aurora Wallpaper
    if (Configuration.ActivePage == HmiPageCategory::AppLauncherHome ||
        Configuration.ActivePage == HmiPageCategory::RecentAppsOverview)
    {
        GraphicalInterfaceWidgets::AppendAuroraSilkWallpaper(OutBuffer, 0.0f, 0.0f, WidthF, HeightF, Accent);
    }
    else
    {
        PanelBoxParameters AppWallpaper {};
        AppWallpaper.CenterX        = 0.5f * WidthF;
        AppWallpaper.CenterY        = 0.5f * HeightF;
        AppWallpaper.WidthPx        = WidthF;
        AppWallpaper.HeightPx       = HeightF;
        AppWallpaper.CornerRadiusPx = 20.0f;
        AppWallpaper.Gradient       = BoxGradientDirection::VerticalLinear;
        AppWallpaper.PrimaryColor   = { 0.055f, 0.066f, 0.094f, 1.0f };
        AppWallpaper.SecondaryColor = { 0.038f, 0.045f, 0.066f, 1.0f };
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, AppWallpaper);
    }

    // Active full-bleed Android application body (y = 34..664)
    switch (Configuration.ActivePage)
    {
        case HmiPageCategory::AppLauncherHome:
            EncodeAppLauncherPage(OutBuffer, Typeface, Reading, Configuration);
            break;
        case HmiPageCategory::VehicleCustomizerApp:
            EncodeVehicleCustomizerPage(OutBuffer, Typeface, Reading, Configuration);
            break;
        case HmiPageCategory::EditorialFeedApp:
            EncodeEditorialFeedPage(OutBuffer, Typeface, Reading, Configuration);
            break;
        case HmiPageCategory::ApplicationMarketApp:
            EncodeApplicationMarketPage(OutBuffer, Typeface, Reading, Configuration);
            break;
        case HmiPageCategory::ArcadeRacerApp:
            EncodeArcadeRacerPage(OutBuffer, Typeface, Reading, Configuration);
            break;
        case HmiPageCategory::AppearanceThemeApp:
            EncodeAppearanceThemePage(OutBuffer, Typeface, Reading, Configuration);
            break;
        case HmiPageCategory::TelemetryStorageApp:
            EncodeTelemetryStoragePage(OutBuffer, Typeface, Reading, Configuration);
            break;
        case HmiPageCategory::RecentAppsOverview:
            EncodeRecentAppsOverviewPage(OutBuffer, Typeface, Reading, Configuration);
            break;
        case HmiPageCategory::RouteNavigation:
            EncodeRouteNavigationPage(OutBuffer, Typeface, Reading, Configuration);
            break;
        case HmiPageCategory::CabinClimate:
            EncodeCabinClimatePage(OutBuffer, Typeface, Reading, Configuration);
            break;
        case HmiPageCategory::CameraTelemetry:
            EncodeCameraTelemetryPage(OutBuffer, Typeface, Reading, Configuration);
            break;
        case HmiPageCategory::MediaAcoustics:
            EncodeMediaAcousticsPage(OutBuffer, Typeface, Reading, Configuration);
            break;
        case HmiPageCategory::VehicleDynamics:
        default:
            EncodeVehicleDynamicsPage(OutBuffer, Typeface, Reading, Configuration);
            break;
    }

    // Top Android 14 System Status Bar (y = 0..34)
    char CenterStatusBuf[40] {};
    if (Reading.SpeedKph < 0.5f && Reading.ActiveGear == 0)
    {
        std::snprintf(CenterStatusBuf, sizeof(CenterStatusBuf), "Parked  |  Neutral");
    }
    else
    {
        const char GearChar = (Reading.ActiveGear < 0)
            ? 'R'
            : ((Reading.ActiveGear == 0) ? 'N' : static_cast<char>('0' + std::clamp(Reading.ActiveGear, 1, 8)));
        std::snprintf(
            CenterStatusBuf, sizeof(CenterStatusBuf), "Gear %c  |  %d km/h",
            GearChar, std::max(0, static_cast<int>(std::lround(Reading.SpeedKph))));
    }

    TopStatusBarDescriptor StatusBar {};
    StatusBar.OriginX           = 0.0f;
    StatusBar.OriginY           = 0.0f;
    StatusBar.WidthPx           = WidthF;
    StatusBar.ClockText         = "10:24";
    StatusBar.DateText          = "Mon, Nov 30";
    StatusBar.CenterStatusText  = CenterStatusBuf;
    StatusBar.BatteryPercent    = static_cast<uint32_t>(std::clamp(std::lround(Reading.FuelFraction01 * 108.0f), 12L, 100L));
    StatusBar.WirelessConnected = true;
    StatusBar.CellularBars      = 4u;
    GraphicalInterfaceWidgets::AppendTopStatusHeaderBar(OutBuffer, Typeface, StatusBar);

    // Bottom Android 14 System Navigation & Climate Taskbar (y = 664..720)
    BottomNavigationBarDescriptor NavBar {};
    NavBar.OriginX              = 0.0f;
    NavBar.OriginY              = HeightF - 56.0f;
    NavBar.WidthPx              = WidthF;
    NavBar.HeightPx             = 56.0f;
    NavBar.DriverTempCelsius    = Configuration.DriverTempCelsius;
    NavBar.PassengerTempCelsius = Configuration.PassengerTempCelsius;
    NavBar.CabinFanLevel        = Configuration.CabinFanLevel;
    NavBar.HomeActive           = (Configuration.ActivePage == HmiPageCategory::AppLauncherHome);
    NavBar.RecentsActive        = (Configuration.ActivePage == HmiPageCategory::RecentAppsOverview);
    NavBar.BackHovered          = (Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack);
    NavBar.HomeHovered          = (Configuration.HoveredCommand == HmiTouchCommand::OpenAppLauncherGrid);
    NavBar.RecentsHovered       = (Configuration.HoveredCommand == HmiTouchCommand::OpenRecentAppsOverview);
    NavBar.DriverDownHovered    = (Configuration.HoveredCommand == HmiTouchCommand::DriverTempDown);
    NavBar.DriverUpHovered      = (Configuration.HoveredCommand == HmiTouchCommand::DriverTempUp);
    NavBar.PassengerDownHovered = (Configuration.HoveredCommand == HmiTouchCommand::PassengerTempDown);
    NavBar.PassengerUpHovered   = (Configuration.HoveredCommand == HmiTouchCommand::PassengerTempUp);
    NavBar.FanHovered           = (Configuration.HoveredCommand == HmiTouchCommand::FanSpeedStep);
    NavBar.AccentTint           = Accent;
    GraphicalInterfaceWidgets::AppendBottomNavigationDockBar(OutBuffer, HitRegions_, Typeface, NavBar);
}

//------------------------------------------------------------------------------------------------------------------------
//                      1. ANDROID 14 HOME SCREEN (3D CONTROLVEHICLE STAGE) & UNCLUTTERED APP DRAWER
//------------------------------------------------------------------------------------------------------------------------

void CenterConsoleHmiEncoder::EncodeAppLauncherPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration)
{
    const RgbaColor Accent = GraphicalInterfaceWidgets::QueryAmbientAccentTint(Configuration.CabinAmbientColorIndex);

    struct HomeIconEntry
    {
        ApplicationIconMotif Motif;
        const char*          Caption;
        HmiTouchCommand      Command;
        bool                 Notify;
    };

    static constexpr std::array<HomeIconEntry, 12u> kHomeApps {{
        // Row 0
        { ApplicationIconMotif::VehicleSliders,     "Car settings",    HmiTouchCommand::LaunchCarCustomizerApp,  false },
        { ApplicationIconMotif::RoutePin,           "Maps",            HmiTouchCommand::SelectPageNavigation,    false },
        { ApplicationIconMotif::PrismMarket,        "Play Store",      HmiTouchCommand::LaunchApplicationMarket, false },
        { ApplicationIconMotif::EditorialLayers,    "Discover",        HmiTouchCommand::LaunchEditorialFeedApp,  true  },
        { ApplicationIconMotif::ArcadeGamepad,      "Game center",     HmiTouchCommand::LaunchArcadeGameApp,     false },
        { ApplicationIconMotif::HeadphoneAudio,     "Bluetooth music", HmiTouchCommand::SelectPageMedia,         false },
        // Row 1
        { ApplicationIconMotif::ClimateBreeze,      "Climate",         HmiTouchCommand::SelectPageClimate,       false },
        { ApplicationIconMotif::RadioDial,          "Radio",           HmiTouchCommand::SelectPageMedia,         false },
        { ApplicationIconMotif::AppearanceSwatches, "Themes",          HmiTouchCommand::LaunchAppearanceApp,     false },
        { ApplicationIconMotif::FolderDirectory,    "Files",           HmiTouchCommand::LaunchStorageFilesApp,   false },
        { ApplicationIconMotif::CameraAperture,     "Cameras",         HmiTouchCommand::SelectPageCamera,        false },
        { ApplicationIconMotif::ChronoGauge,        "Performance",     HmiTouchCommand::SelectPageDynamics,      false },
    }};

    if (!Configuration.LauncherAllAppsOpen)
    {
        // --- SCREEN A: CLEAN, UNCLUTTERED ANDROID HOME SCREEN WITH 3D CONTROLVEHICLE CENTERPIECE ---
        // Seamless alpha-composited 3D ControlVehicle mesh showcase floating directly on the Android Home wallpaper
        ModularGaugeComponents::AppendStudioMeshViewport(
            OutBuffer, 640.0f, 294.0f, 1060.0f, 424.0f, 0.0f, true, 0.0f);

        // Minimal floating Android 14 "At a Glance" typography (upper-left, zero card clutter)
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "10:24",
            56.0f, 84.0f, 52.0f, { 0.98f, 0.99f, 1.00f, 1.0f }, TextHorizontalAlign::Left, 0.4f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "Monday, Nov 30  |  22.0 deg Clear sky",
            58.0f, 130.0f, 14.0f, { 0.76f, 0.84f, 0.95f, 0.92f }, TextHorizontalAlign::Left, 0.2f);

        // Minimal floating Google Search capsule (upper-right)
        GraphicalInterfaceWidgets::AppendSearchFieldCapsule(
            OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::OpenAllAppsDrawer,
            1068.0f, 82.0f, 316.0f, 42.0f, "Search apps & vehicle",
            Configuration.HoveredCommand == HmiTouchCommand::OpenAllAppsDrawer);

        // Unobtrusive single-line quick pills + live 3D vehicle status below the 3D ControlVehicle stage
        static constexpr std::array<const char*, 4u> kBeamShort {{
            "Lights: Off", "Lights: Low", "Lights: Matrix", "Lights: Laser"
        }};
        CommandCapsuleDescriptor LightPill {};
        LightPill.CenterX        = 248.0f;
        LightPill.CenterY        = 496.0f;
        LightPill.WidthPx        = 168.0f;
        LightPill.HeightPx       = 36.0f;
        LightPill.LabelText      = kBeamShort[static_cast<size_t>(Configuration.HeadlampMode) % 4u];
        LightPill.SelectedActive = (Configuration.HeadlampMode != ExteriorHeadlampMode::Off);
        LightPill.HoveredFocus   = (Configuration.HoveredCommand == HmiTouchCommand::CycleHeadlampMode);
        LightPill.AccentTint     = Accent;
        LightPill.TextScalePx    = 12.5f;
        GraphicalInterfaceWidgets::AppendCommandCapsule(
            OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::CycleHeadlampMode, LightPill);

        char StageCaption[64] {};
        if (Reading.SpeedKph < 0.5f && Reading.ActiveGear == 0)
        {
            std::snprintf(StageCaption, sizeof(StageCaption), "ControlVehicle GT  |  0 km/h  |  Neutral  |  360 Orbit");
        }
        else
        {
            std::snprintf(
                StageCaption, sizeof(StageCaption), "ControlVehicle GT  |  %d km/h  |  %d rpm",
                static_cast<int>(std::lround(Reading.SpeedKph)),
                static_cast<int>(std::lround(Reading.EngineRpm)));
        }
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, StageCaption,
            640.0f, 496.0f, 13.0f, { 0.74f, 0.82f, 0.94f, 0.90f }, TextHorizontalAlign::Center, 0.2f);

        static constexpr std::array<const char*, 3u> kMiniTracks {{
            "Midnight City", "Solaris Horizon", "Nightcall"
        }};
        char MediaMiniLabel[48] {};
        std::snprintf(
            MediaMiniLabel, sizeof(MediaMiniLabel), "%s  |  %s",
            Configuration.MediaPlaying ? "Playing" : "Paused",
            kMiniTracks[Configuration.MediaTrackIndex % 3u]);

        CommandCapsuleDescriptor MediaPill {};
        MediaPill.CenterX        = 1030.0f;
        MediaPill.CenterY        = 496.0f;
        MediaPill.WidthPx        = 244.0f;
        MediaPill.HeightPx       = 36.0f;
        MediaPill.LabelText      = MediaMiniLabel;
        MediaPill.SelectedActive = Configuration.MediaPlaying;
        MediaPill.HoveredFocus   = (Configuration.HoveredCommand == HmiTouchCommand::ToggleMediaPlayback);
        MediaPill.AccentTint     = { 0.76f, 0.62f, 1.00f, 1.0f };
        MediaPill.TextScalePx    = 12.0f;
        GraphicalInterfaceWidgets::AppendCommandCapsule(
            OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::ToggleMediaPlayback, MediaPill);

        // Interactive Home / All-Apps page indicator dots (y = 538)
        GraphicalInterfaceWidgets::RegisterInteractiveZone(
            &HitRegions_, HmiTouchCommand::OpenAndroidHomeScreen, 624.0f, 538.0f, 32.0f, 24.0f);
        GraphicalInterfaceWidgets::RegisterInteractiveZone(
            &HitRegions_, HmiTouchCommand::OpenAllAppsDrawer, 656.0f, 538.0f, 32.0f, 24.0f);

        PanelBoxParameters HomeDot {};
        HomeDot.CenterX        = 628.0f;
        HomeDot.CenterY        = 538.0f;
        HomeDot.WidthPx        = 22.0f;
        HomeDot.HeightPx       = 6.0f;
        HomeDot.CornerRadiusPx = 3.0f;
        HomeDot.PrimaryColor   = { 0.94f, 0.97f, 1.00f, 0.96f };
        HomeDot.SecondaryColor = HomeDot.PrimaryColor;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, HomeDot);

        PanelBoxParameters DrawerDot = HomeDot;
        DrawerDot.CenterX        = 652.0f;
        DrawerDot.WidthPx        = 7.0f;
        DrawerDot.HeightPx       = 7.0f;
        DrawerDot.CornerRadiusPx = 3.5f;
        DrawerDot.PrimaryColor   = { 0.52f, 0.62f, 0.78f, 0.72f };
        DrawerDot.SecondaryColor = DrawerDot.PrimaryColor;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, DrawerDot);

        // Floating Frosted Android Favorites Dock (5 favorite apps + 9-dot All Apps launcher button)
        SurfaceContainerDescriptor DockTray {};
        DockTray.CenterX            = 640.0f;
        DockTray.CenterY            = 602.0f;
        DockTray.WidthPx            = 616.0f;
        DockTray.HeightPx           = 84.0f;
        DockTray.CornerRadiusPx     = 30.0f;
        DockTray.PrimaryTint        = { 0.092f, 0.114f, 0.168f, 0.78f };
        DockTray.SecondaryTint      = { 0.064f, 0.080f, 0.124f, 0.86f };
        DockTray.OutlineThicknessPx = 1.0f;
        GraphicalInterfaceWidgets::AppendSurfaceContainer(OutBuffer, DockTray);

        struct DockEntry
        {
            ApplicationIconMotif Motif;
            HmiTouchCommand      Command;
            float                CenterX;
            bool                 Notify;
        };
        static constexpr std::array<DockEntry, 6u> kDockItems {{
            { ApplicationIconMotif::RoutePin,        HmiTouchCommand::SelectPageNavigation,    392.0f, false },
            { ApplicationIconMotif::VehicleSliders,  HmiTouchCommand::LaunchCarCustomizerApp,  482.0f, false },
            { ApplicationIconMotif::PrismMarket,     HmiTouchCommand::LaunchApplicationMarket, 572.0f, false },
            { ApplicationIconMotif::EditorialLayers, HmiTouchCommand::LaunchEditorialFeedApp,  662.0f, true  },
            { ApplicationIconMotif::HeadphoneAudio,  HmiTouchCommand::SelectPageMedia,         752.0f, false },
            { ApplicationIconMotif::AppDrawerDots,   HmiTouchCommand::OpenAllAppsDrawer,       876.0f, false },
        }};

        // Subtle dock divider before All-Apps drawer button
        ModularGaugeComponents::AppendOrientedBar(
            OutBuffer, 816.0f, 578.0f, 816.0f, 626.0f, 1.0f, { 0.42f, 0.52f, 0.68f, 0.36f }, 0.0f);

        for (const auto& Item : kDockItems)
        {
            SquircleIconDescriptor DockIcon {};
            DockIcon.CenterX         = Item.CenterX;
            DockIcon.CenterY         = 602.0f;
            DockIcon.DimensionPx     = 58.0f;
            DockIcon.Motif           = Item.Motif;
            DockIcon.CaptionText     = "";
            DockIcon.HoveredFocus    = (Configuration.HoveredCommand == Item.Command);
            DockIcon.NotificationDot = Item.Notify;
            GraphicalInterfaceWidgets::AppendSquircleApplicationIcon(
                OutBuffer, &HitRegions_, Typeface, Item.Command, DockIcon);
        }
        return;
    }

    // --- SCREEN B: UNCLUTTERED FULL-SCREEN ANDROID ALL-APPS DRAWER GRID ---
    GraphicalInterfaceWidgets::AppendSearchFieldCapsule(
        OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::LaunchApplicationMarket,
        640.0f, 84.0f, 440.0f, 44.0f, "Search applications",
        Configuration.HoveredCommand == HmiTouchCommand::LaunchApplicationMarket);

    for (size_t Idx = 0u; Idx < kHomeApps.size(); ++Idx)
    {
        const size_t Col = Idx % 6u;
        const size_t Row = Idx / 6u;
        SquircleIconDescriptor Icon {};
        Icon.CenterX         = 140.0f + static_cast<float>(Col) * 200.0f;
        Icon.CenterY         = 236.0f + static_cast<float>(Row) * 200.0f;
        Icon.DimensionPx     = 84.0f;
        Icon.Motif           = kHomeApps[Idx].Motif;
        Icon.CaptionText     = kHomeApps[Idx].Caption;
        Icon.HoveredFocus    = (Configuration.HoveredCommand == kHomeApps[Idx].Command);
        Icon.NotificationDot = kHomeApps[Idx].Notify;
        GraphicalInterfaceWidgets::AppendSquircleApplicationIcon(
            OutBuffer, &HitRegions_, Typeface, kHomeApps[Idx].Command, Icon);
    }

    // Interactive page indicator dots above bottom navigation bar (return to Home on left dot)
    GraphicalInterfaceWidgets::RegisterInteractiveZone(
        &HitRegions_, HmiTouchCommand::OpenAndroidHomeScreen, 624.0f, 616.0f, 32.0f, 24.0f);
    GraphicalInterfaceWidgets::RegisterInteractiveZone(
        &HitRegions_, HmiTouchCommand::OpenAllAppsDrawer, 656.0f, 616.0f, 32.0f, 24.0f);

    PanelBoxParameters FirstDot {};
    FirstDot.CenterX        = 626.0f;
    FirstDot.CenterY        = 616.0f;
    FirstDot.WidthPx        = 7.0f;
    FirstDot.HeightPx       = 7.0f;
    FirstDot.CornerRadiusPx = 3.5f;
    FirstDot.PrimaryColor   = { 0.52f, 0.62f, 0.78f, 0.72f };
    FirstDot.SecondaryColor = FirstDot.PrimaryColor;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, FirstDot);

    PanelBoxParameters ActiveDrawerDot = FirstDot;
    ActiveDrawerDot.CenterX        = 650.0f;
    ActiveDrawerDot.WidthPx        = 22.0f;
    ActiveDrawerDot.HeightPx       = 6.0f;
    ActiveDrawerDot.CornerRadiusPx = 3.0f;
    ActiveDrawerDot.PrimaryColor   = { 0.94f, 0.97f, 1.00f, 0.96f };
    ActiveDrawerDot.SecondaryColor = ActiveDrawerDot.PrimaryColor;
    ModularGaugeComponents::AppendRoundedPanel(OutBuffer, ActiveDrawerDot);
}

//------------------------------------------------------------------------------------------------------------------------
//                      2. ANDROID CAR SETTINGS APP (LIGHTS, AIR SUSPENSION & SEATING ARRANGEMENT)
//------------------------------------------------------------------------------------------------------------------------

void CenterConsoleHmiEncoder::EncodeVehicleCustomizerPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration)
{
    const RgbaColor Accent = GraphicalInterfaceWidgets::QueryAmbientAccentTint(Configuration.CabinAmbientColorIndex);

    // Left Material 3 Navigation Drawer (x = 24..284, y = 46..648)
    SurfaceContainerDescriptor NavDrawer {};
    NavDrawer.CenterX        = 154.0f;
    NavDrawer.CenterY        = 347.0f;
    NavDrawer.WidthPx        = 260.0f;
    NavDrawer.HeightPx       = 602.0f;
    NavDrawer.CornerRadiusPx = 26.0f;
    NavDrawer.PrimaryTint    = { 0.086f, 0.102f, 0.142f, 0.98f };
    NavDrawer.SecondaryTint  = { 0.072f, 0.086f, 0.120f, 0.98f };
    GraphicalInterfaceWidgets::AppendSurfaceContainer(OutBuffer, NavDrawer);

    GraphicalInterfaceWidgets::AppendApplicationTopBar(
        OutBuffer, HitRegions_, Typeface, 36.0f, 58.0f, 236.0f, "Car settings", "",
        Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack, Accent);

    struct DrawerTab
    {
        VehicleCustomizerSection Section;
        HmiTouchCommand          Command;
        const char*              Label;
    };
    static constexpr std::array<DrawerTab, 3u> kDrawerTabs {{
        { VehicleCustomizerSection::ExteriorCabinLighting, HmiTouchCommand::SelectCustomizerLighting,   "Lights & ambient" },
        { VehicleCustomizerSection::AdaptiveAirSuspension, HmiTouchCommand::SelectCustomizerSuspension, "Air suspension" },
        { VehicleCustomizerSection::CabinSeatingLayout,    HmiTouchCommand::SelectCustomizerSeating,    "Seats & cabin" },
    }};

    for (size_t Idx = 0u; Idx < kDrawerTabs.size(); ++Idx)
    {
        CommandCapsuleDescriptor NavTab {};
        NavTab.CenterX        = 154.0f;
        NavTab.CenterY        = 152.0f + static_cast<float>(Idx) * 58.0f;
        NavTab.WidthPx        = 228.0f;
        NavTab.HeightPx       = 48.0f;
        NavTab.LabelText      = kDrawerTabs[Idx].Label;
        NavTab.SelectedActive = (Configuration.CustomizerSection == kDrawerTabs[Idx].Section);
        NavTab.HoveredFocus   = (Configuration.HoveredCommand == kDrawerTabs[Idx].Command);
        NavTab.AccentTint     = Accent;
        NavTab.TextScalePx    = 14.0f;
        GraphicalInterfaceWidgets::AppendCommandCapsule(
            OutBuffer, &HitRegions_, Typeface, kDrawerTabs[Idx].Command, NavTab);
    }

    // Vehicle summary box at bottom of left navigation drawer
    SurfaceContainerDescriptor VehicleSummaryBox {};
    VehicleSummaryBox.CenterX        = 154.0f;
    VehicleSummaryBox.CenterY        = 552.0f;
    VehicleSummaryBox.WidthPx        = 228.0f;
    VehicleSummaryBox.HeightPx       = 154.0f;
    VehicleSummaryBox.CornerRadiusPx = 22.0f;
    VehicleSummaryBox.PrimaryTint    = { 0.11f, 0.13f, 0.18f, 0.95f };
    VehicleSummaryBox.SecondaryTint  = { 0.09f, 0.11f, 0.15f, 0.95f };
    VehicleSummaryBox.ElevatedShadow = false;
    GraphicalInterfaceWidgets::AppendSurfaceContainer(OutBuffer, VehicleSummaryBox);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "Frontier GT Coupe",
        58.0f, 504.0f, 14.0f, { 0.95f, 0.97f, 1.00f, 1.0f }, TextHorizontalAlign::Left, 0.2f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, (Reading.ActiveGear == 0) ? "Transmission: Neutral" : "Transmission: Engaged",
        58.0f, 534.0f, 12.0f, Accent, TextHorizontalAlign::Left, 0.2f);

    char RangeLine[40] {};
    std::snprintf(RangeLine, sizeof(RangeLine), "Range %d km  |  2.4 bar",
        static_cast<int>(std::lround(Reading.EstimatedRangeKm)));
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, RangeLine,
        58.0f, 560.0f, 11.5f, { 0.68f, 0.75f, 0.86f, 0.92f }, TextHorizontalAlign::Left, 0.2f);

    CommandCapsuleDescriptor ClusterBtn {};
    ClusterBtn.CenterX      = 154.0f;
    ClusterBtn.CenterY      = 600.0f;
    ClusterBtn.WidthPx      = 196.0f;
    ClusterBtn.HeightPx     = 34.0f;
    ClusterBtn.LabelText    = "Switch cluster dial";
    ClusterBtn.HoveredFocus = (Configuration.HoveredCommand == HmiTouchCommand::CycleClusterTheme);
    ClusterBtn.AccentTint   = Accent;
    ClusterBtn.TextScalePx  = 12.0f;
    GraphicalInterfaceWidgets::AppendCommandCapsule(
        OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::CycleClusterTheme, ClusterBtn);

    // Right Detail Pane (x = 304..1256, width = 952)
    const float RightCx = 780.0f;
    const float RightW  = 952.0f;

    if (Configuration.CustomizerSection == VehicleCustomizerSection::ExteriorCabinLighting)
    {
        ModularGaugeComponents::AppendStudioMeshViewport(
            OutBuffer, RightCx, 198.0f, RightW, 304.0f, 24.0f, false, 0.14f);

        static constexpr std::array<const char*, 4u> kLightingOverlayNames {{
            "3D ControlVehicle  |  Headlamps Off",
            "3D ControlVehicle  |  Low Beam LED",
            "3D ControlVehicle  |  Adaptive Matrix Beam",
            "3D ControlVehicle  |  Laser High-Throw"
        }};
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, kLightingOverlayNames[static_cast<size_t>(Configuration.HeadlampMode) % 4u],
            332.0f, 74.0f, 13.0f, { 0.86f, 0.92f, 1.00f, 0.92f }, TextHorizontalAlign::Left, 0.2f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "Drag 360 deg to inspect",
            1228.0f, 74.0f, 12.0f, Accent, TextHorizontalAlign::Right, 0.2f);

        // Segmented Headlamp Mode Selector Row
        AppendRowSettingContainer(
            OutBuffer, Typeface, RightCx, 404.0f, RightW, 74.0f,
            "Exterior headlamps", "Adaptive matrix & laser projection");

        struct BeamChip
        {
            ExteriorHeadlampMode Mode;
            HmiTouchCommand      Cmd;
            const char*          Text;
        };
        static constexpr std::array<BeamChip, 4u> kBeams {{
            { ExteriorHeadlampMode::Off,        HmiTouchCommand::SelectHeadlampOff,    "Off" },
            { ExteriorHeadlampMode::LowBeam,    HmiTouchCommand::SelectHeadlampLow,    "Low beam" },
            { ExteriorHeadlampMode::MatrixAuto, HmiTouchCommand::SelectHeadlampMatrix, "Matrix auto" },
            { ExteriorHeadlampMode::LaserHigh,  HmiTouchCommand::SelectHeadlampLaser,  "Laser high" },
        }};
        for (size_t Idx = 0u; Idx < kBeams.size(); ++Idx)
        {
            const bool Sel = (Configuration.HeadlampMode == kBeams[Idx].Mode);
            CommandCapsuleDescriptor Seg {};
            Seg.CenterX        = 756.0f + static_cast<float>(Idx) * 124.0f;
            Seg.CenterY        = 404.0f;
            Seg.WidthPx        = 114.0f;
            Seg.HeightPx       = 40.0f;
            Seg.LabelText      = kBeams[Idx].Text;
            Seg.FilledPrimary  = Sel;
            Seg.HoveredFocus   = (Configuration.HoveredCommand == kBeams[Idx].Cmd);
            Seg.AccentTint     = Accent;
            Seg.TextScalePx    = 12.5f;
            GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, kBeams[Idx].Cmd, Seg);
        }

        // Two Android Material Switch Cards side-by-side (y = 494)
        AppendRowSettingContainer(
            OutBuffer, Typeface, 534.0f, 494.0f, 460.0f, 76.0f,
            "Amber DRL signature", "Warm motorsport daytime light blades");
        ToggleSwitchDescriptor DrlSw {};
        DrlSw.CenterX         = 720.0f;
        DrlSw.CenterY         = 494.0f;
        DrlSw.EngagedActive   = Configuration.DaytimeSignatureAmber;
        DrlSw.HoveredFocus    = (Configuration.HoveredCommand == HmiTouchCommand::ToggleDaytimeSignature);
        DrlSw.ActiveTrackTint = Accent;
        GraphicalInterfaceWidgets::AppendToggleSwitch(
            OutBuffer, &HitRegions_, HmiTouchCommand::ToggleDaytimeSignature, DrlSw);

        AppendRowSettingContainer(
            OutBuffer, Typeface, 1026.0f, 494.0f, 460.0f, 76.0f,
            "Welcome light carpet", "Projected ground chevrons on approach");
        ToggleSwitchDescriptor CarpetSw {};
        CarpetSw.CenterX         = 1212.0f;
        CarpetSw.CenterY         = 494.0f;
        CarpetSw.EngagedActive   = Configuration.WelcomeLightCarpetActive;
        CarpetSw.HoveredFocus    = (Configuration.HoveredCommand == HmiTouchCommand::ToggleWelcomeCarpet);
        CarpetSw.ActiveTrackTint = Accent;
        GraphicalInterfaceWidgets::AppendToggleSwitch(
            OutBuffer, &HitRegions_, HmiTouchCommand::ToggleWelcomeCarpet, CarpetSw);

        // Cabin Ambient Color Swatch Row (y = 592)
        AppendRowSettingContainer(
            OutBuffer, Typeface, RightCx, 592.0f, RightW, 86.0f,
            "Cabin ambient lighting", "Syncs cabin fibre-optics & Material You accent");

        for (uint8_t Sw = 0u; Sw < 5u; ++Sw)
        {
            const HmiTouchCommand SwCmd = static_cast<HmiTouchCommand>(
                static_cast<uint8_t>(HmiTouchCommand::SelectAmbientSwatch0) + Sw);
            const RgbaColor SwTint = GraphicalInterfaceWidgets::QueryAmbientAccentTint(Sw);
            const float SwCx = 944.0f + static_cast<float>(Sw) * 62.0f;
            const bool  Sel  = (Configuration.CabinAmbientColorIndex == Sw);

            GraphicalInterfaceWidgets::RegisterInteractiveZone(&HitRegions_, SwCmd, SwCx, 592.0f, 52.0f, 52.0f);
            if (Sel)
            {
                RadialArcParameters Ring {};
                Ring.CenterX          = SwCx;
                Ring.CenterY          = 592.0f;
                Ring.InnerRadiusPx    = 20.5f;
                Ring.OuterRadiusPx    = 23.5f;
                Ring.StartAngleRad    = 0.0f;
                Ring.SweepAngleRad    = 2.0f * PiConst;
                Ring.RoundCapsEnabled = false;
                Ring.StartColor       = { 0.98f, 0.99f, 1.00f, 1.0f };
                Ring.EndColor         = Ring.StartColor;
                ModularGaugeComponents::AppendRadialArc(OutBuffer, Ring);
            }

            PanelBoxParameters Orb {};
            Orb.CenterX        = SwCx;
            Orb.CenterY        = 592.0f;
            Orb.WidthPx        = 34.0f;
            Orb.HeightPx       = 34.0f;
            Orb.CornerRadiusPx = 17.0f;
            Orb.PrimaryColor   = SwTint;
            Orb.SecondaryColor = SwTint;
            ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Orb);
        }
    }
    else if (Configuration.CustomizerSection == VehicleCustomizerSection::AdaptiveAirSuspension)
    {
        ModularGaugeComponents::AppendStudioMeshViewport(
            OutBuffer, RightCx, 198.0f, RightW, 304.0f, 24.0f, false, 0.14f);

        static constexpr std::array<const char*, 3u> kHeightOverlay {{
            "3D ControlVehicle  |  Track Stance  -20 mm",
            "3D ControlVehicle  |  Normal Road   0 mm",
            "3D ControlVehicle  |  Ramp Clearance  +30 mm"
        }};
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, kHeightOverlay[static_cast<size_t>(Configuration.RideHeightPreset) % 3u],
            332.0f, 74.0f, 13.0f, { 0.86f, 0.92f, 1.00f, 0.92f }, TextHorizontalAlign::Left, 0.2f);
        char DamperCaption[48] {};
        std::snprintf(DamperCaption, sizeof(DamperCaption), "Damper %d%%  |  Drag 360 deg",
            static_cast<int>(std::lround(Configuration.SuspensionStiffness01 * 100.0f)));
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, DamperCaption,
            1228.0f, 74.0f, 12.0f, Accent, TextHorizontalAlign::Right, 0.2f);

        // Ride Height Preset Row
        AppendRowSettingContainer(
            OutBuffer, Typeface, RightCx, 404.0f, RightW, 74.0f,
            "Air spring ride height", "Twin-chamber pneumatic axle leveling");

        struct HeightOpt
        {
            SuspensionHeightPreset Preset;
            HmiTouchCommand        Cmd;
            const char*            Label;
        };
        static constexpr std::array<HeightOpt, 3u> kHeights {{
            { SuspensionHeightPreset::TrackLowered, HmiTouchCommand::SelectRideHeightLow,    "Track  -20 mm" },
            { SuspensionHeightPreset::NormalRoad,   HmiTouchCommand::SelectRideHeightNormal, "Normal   0 mm" },
            { SuspensionHeightPreset::RampLift,     HmiTouchCommand::SelectRideHeightLift,   "Lift  +30 mm" },
        }};
        for (size_t Idx = 0u; Idx < kHeights.size(); ++Idx)
        {
            const bool Sel = (Configuration.RideHeightPreset == kHeights[Idx].Preset);
            CommandCapsuleDescriptor Btn {};
            Btn.CenterX       = 806.0f + static_cast<float>(Idx) * 168.0f;
            Btn.CenterY       = 404.0f;
            Btn.WidthPx       = 154.0f;
            Btn.HeightPx      = 40.0f;
            Btn.LabelText     = kHeights[Idx].Label;
            Btn.FilledPrimary = Sel;
            Btn.HoveredFocus  = (Configuration.HoveredCommand == kHeights[Idx].Cmd);
            Btn.AccentTint    = Accent;
            Btn.TextScalePx   = 13.0f;
            GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, kHeights[Idx].Cmd, Btn);
        }

        // Damper Stiffness Continuous Slider + Step Buttons (y = 494)
        AppendRowSettingContainer(
            OutBuffer, Typeface, 634.0f, 494.0f, 660.0f, 76.0f,
            "Adaptive dampers", "Magnetorheological stiffness");

        CommandCapsuleDescriptor SoftBtn {};
        SoftBtn.CenterX      = 662.0f;
        SoftBtn.CenterY      = 494.0f;
        SoftBtn.WidthPx      = 44.0f;
        SoftBtn.HeightPx     = 36.0f;
        SoftBtn.LabelText    = "-";
        SoftBtn.HoveredFocus = (Configuration.HoveredCommand == HmiTouchCommand::SuspensionSoften);
        SoftBtn.AccentTint   = Accent;
        SoftBtn.TextScalePx  = 17.0f;
        GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::SuspensionSoften, SoftBtn);

        ContinuousSliderDescriptor DamperSlider {};
        DamperSlider.CenterX              = 792.0f;
        DamperSlider.CenterY              = 494.0f;
        DamperSlider.TrackWidthPx         = 176.0f;
        DamperSlider.NormalizedFraction01 = Configuration.SuspensionStiffness01;
        DamperSlider.ActiveTrackTint      = Accent;
        GraphicalInterfaceWidgets::AppendContinuousSlider(OutBuffer, DamperSlider);

        CommandCapsuleDescriptor FirmBtn = SoftBtn;
        FirmBtn.CenterX      = 922.0f;
        FirmBtn.LabelText    = "+";
        FirmBtn.HoveredFocus = (Configuration.HoveredCommand == HmiTouchCommand::SuspensionStiffen);
        GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::SuspensionStiffen, FirmBtn);

        // Active 48V Anti-Roll Switch (y = 494 right)
        AppendRowSettingContainer(
            OutBuffer, Typeface, 1118.0f, 494.0f, 276.0f, 76.0f,
            "48V Anti-roll", "Active roll control");
        ToggleSwitchDescriptor RollSw {};
        RollSw.CenterX         = 1216.0f;
        RollSw.CenterY         = 494.0f;
        RollSw.EngagedActive   = Configuration.AntiRollFirmActive;
        RollSw.HoveredFocus    = (Configuration.HoveredCommand == HmiTouchCommand::ToggleAntiRollBar);
        RollSw.ActiveTrackTint = Accent;
        GraphicalInterfaceWidgets::AppendToggleSwitch(OutBuffer, &HitRegions_, HmiTouchCommand::ToggleAntiRollBar, RollSw);

        // Drive Mode Chips Row (y = 592)
        AppendRowSettingContainer(
            OutBuffer, Typeface, RightCx, 592.0f, RightW, 86.0f,
            "Chassis drive mode", "Throttle, steering & damper profile");
        struct DriveOpt
        {
            VehicleDriveProfile Prof;
            HmiTouchCommand     Cmd;
            const char*         Name;
        };
        static constexpr std::array<DriveOpt, 4u> kDrives {{
            { VehicleDriveProfile::Comfort, HmiTouchCommand::SelectDriveComfort, "Comfort" },
            { VehicleDriveProfile::Sport,   HmiTouchCommand::SelectDriveSport,   "Sport" },
            { VehicleDriveProfile::Track,   HmiTouchCommand::SelectDriveTrack,   "Track" },
            { VehicleDriveProfile::Drift,   HmiTouchCommand::SelectDriveDrift,   "Drift" },
        }};
        for (size_t Idx = 0u; Idx < kDrives.size(); ++Idx)
        {
            GraphicalInterfaceWidgets::AppendFilterChip(
                OutBuffer, &HitRegions_, Typeface, kDrives[Idx].Cmd,
                776.0f + static_cast<float>(Idx) * 120.0f, 592.0f, 108.0f, 38.0f,
                kDrives[Idx].Name,
                Configuration.DriveProfile == kDrives[Idx].Prof,
                Configuration.HoveredCommand == kDrives[Idx].Cmd,
                Accent);
        }
    }
    else
    {
        // Tab 3: Cabin Seating Arrangement (3D ControlVehicle X-Ray Canopy + Sculpted Cockpit Seats)
        ModularGaugeComponents::AppendStudioMeshViewport(
            OutBuffer, RightCx, 198.0f, RightW, 304.0f, 24.0f, false, 0.14f);

        char SeatCaption[64] {};
        std::snprintf(SeatCaption, sizeof(SeatCaption), "3D ControlVehicle X-Ray Cabin  |  %d deg Recline",
            static_cast<int>(std::lround(Configuration.SeatReclineDegrees)));
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, SeatCaption,
            332.0f, 74.0f, 13.0f, { 0.86f, 0.92f, 1.00f, 0.92f }, TextHorizontalAlign::Left, 0.2f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "Drag 360 deg to inspect",
            1228.0f, 74.0f, 12.0f, Accent, TextHorizontalAlign::Right, 0.2f);

        AppendRowSettingContainer(
            OutBuffer, Typeface, RightCx, 404.0f, RightW, 74.0f,
            "Cabin seating preset", "One-touch posture & cargo layout");

        struct SeatPresetOpt
        {
            CabinSeatingPreset Preset;
            HmiTouchCommand    Cmd;
            const char*        Label;
        };
        static constexpr std::array<SeatPresetOpt, 4u> kPresets {{
            { CabinSeatingPreset::DriverSport,     HmiTouchCommand::SelectSeatingSport,  "Driver sport" },
            { CabinSeatingPreset::ExecutiveLounge, HmiTouchCommand::SelectSeatingLounge, "Lounge recline" },
            { CabinSeatingPreset::CargoFlatFold,   HmiTouchCommand::SelectSeatingCargo,  "Cargo flat" },
            { CabinSeatingPreset::CampRelax,       HmiTouchCommand::SelectSeatingCamp,   "Camp relax" },
        }};
        for (size_t Idx = 0u; Idx < kPresets.size(); ++Idx)
        {
            CommandCapsuleDescriptor Btn {};
            Btn.CenterX       = 706.0f + static_cast<float>(Idx) * 144.0f;
            Btn.CenterY       = 404.0f;
            Btn.WidthPx       = 136.0f;
            Btn.HeightPx      = 40.0f;
            Btn.LabelText     = kPresets[Idx].Label;
            Btn.FilledPrimary = (Configuration.SeatingPreset == kPresets[Idx].Preset);
            Btn.HoveredFocus  = (Configuration.HoveredCommand == kPresets[Idx].Cmd);
            Btn.AccentTint    = Accent;
            Btn.TextScalePx   = 12.5f;
            GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, kPresets[Idx].Cmd, Btn);
        }

        // Backrest Recline & Fore/Aft Slide Sliders (y = 494)
        AppendRowSettingContainer(
            OutBuffer, Typeface, 534.0f, 494.0f, 460.0f, 76.0f,
            "Backrest recline", "14 to 46 deg tilt");

        CommandCapsuleDescriptor RecMinus {};
        RecMinus.CenterX      = 548.0f;
        RecMinus.CenterY      = 494.0f;
        RecMinus.WidthPx      = 40.0f;
        RecMinus.HeightPx     = 34.0f;
        RecMinus.LabelText    = "-";
        RecMinus.HoveredFocus = (Configuration.HoveredCommand == HmiTouchCommand::SeatReclineDecrease);
        RecMinus.AccentTint   = Accent;
        RecMinus.TextScalePx  = 16.0f;
        GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::SeatReclineDecrease, RecMinus);

        ContinuousSliderDescriptor ReclineSlider {};
        ReclineSlider.CenterX              = 640.0f;
        ReclineSlider.CenterY              = 494.0f;
        ReclineSlider.TrackWidthPx         = 112.0f;
        ReclineSlider.NormalizedFraction01 = (Configuration.SeatReclineDegrees - 14.0f) / 32.0f;
        ReclineSlider.ActiveTrackTint      = Accent;
        GraphicalInterfaceWidgets::AppendContinuousSlider(OutBuffer, ReclineSlider);

        CommandCapsuleDescriptor RecPlus = RecMinus;
        RecPlus.CenterX      = 732.0f;
        RecPlus.LabelText    = "+";
        RecPlus.HoveredFocus = (Configuration.HoveredCommand == HmiTouchCommand::SeatReclineIncrease);
        GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::SeatReclineIncrease, RecPlus);

        AppendRowSettingContainer(
            OutBuffer, Typeface, 1026.0f, 494.0f, 460.0f, 76.0f,
            "Fore & aft cushion", "Legroom travel");

        CommandCapsuleDescriptor SlideBack = RecMinus;
        SlideBack.CenterX      = 1040.0f;
        SlideBack.LabelText    = "<";
        SlideBack.HoveredFocus = (Configuration.HoveredCommand == HmiTouchCommand::SeatSlideForward);
        GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::SeatSlideForward, SlideBack);

        ContinuousSliderDescriptor SlideSlider {};
        SlideSlider.CenterX              = 1132.0f;
        SlideSlider.CenterY              = 494.0f;
        SlideSlider.TrackWidthPx         = 112.0f;
        SlideSlider.NormalizedFraction01 = Configuration.SeatSlideNormalized;
        SlideSlider.ActiveTrackTint      = Accent;
        GraphicalInterfaceWidgets::AppendContinuousSlider(OutBuffer, SlideSlider);

        CommandCapsuleDescriptor SlideFwd = SlideBack;
        SlideFwd.CenterX      = 1224.0f;
        SlideFwd.LabelText    = ">";
        SlideFwd.HoveredFocus = (Configuration.HoveredCommand == HmiTouchCommand::SeatSlideRearward);
        GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::SeatSlideRearward, SlideFwd);

        // Lumbar Massage & Seat Heating Row (y = 592)
        static constexpr std::array<const char*, 3u> kMassageLabels {{ "Massage: Off", "Massage: Wave", "Massage: Pulse" }};
        AppendRowSettingContainer(
            OutBuffer, Typeface, RightCx, 592.0f, RightW, 86.0f,
            "Lumbar massage & warmth", "10-cell pneumatic cushion");

        CommandCapsuleDescriptor MassageBtn {};
        MassageBtn.CenterX        = 856.0f;
        MassageBtn.CenterY        = 592.0f;
        MassageBtn.WidthPx        = 164.0f;
        MassageBtn.HeightPx       = 40.0f;
        MassageBtn.LabelText      = kMassageLabels[Configuration.SeatMassageMode % 3u];
        MassageBtn.SelectedActive = (Configuration.SeatMassageMode > 0u);
        MassageBtn.HoveredFocus   = (Configuration.HoveredCommand == HmiTouchCommand::CycleSeatMassageMode);
        MassageBtn.AccentTint     = Accent;
        MassageBtn.TextScalePx    = 12.5f;
        GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::CycleSeatMassageMode, MassageBtn);

        char LeftHeatBuf[24] {};
        std::snprintf(LeftHeatBuf, sizeof(LeftHeatBuf), "Driver heat %u", Configuration.LeftSeatHeatLevel);
        CommandCapsuleDescriptor LHeat = MassageBtn;
        LHeat.CenterX        = 1024.0f;
        LHeat.WidthPx        = 138.0f;
        LHeat.LabelText      = LeftHeatBuf;
        LHeat.SelectedActive = (Configuration.LeftSeatHeatLevel > 0u);
        LHeat.HoveredFocus   = (Configuration.HoveredCommand == HmiTouchCommand::ToggleSeatHeatLeft);
        LHeat.AccentTint     = { 1.00f, 0.52f, 0.36f, 1.0f };
        GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::ToggleSeatHeatLeft, LHeat);

        char RightHeatBuf[24] {};
        std::snprintf(RightHeatBuf, sizeof(RightHeatBuf), "Pass heat %u", Configuration.RightSeatHeatLevel);
        CommandCapsuleDescriptor RHeat = LHeat;
        RHeat.CenterX        = 1174.0f;
        RHeat.LabelText      = RightHeatBuf;
        RHeat.SelectedActive = (Configuration.RightSeatHeatLevel > 0u);
        RHeat.HoveredFocus   = (Configuration.HoveredCommand == HmiTouchCommand::ToggleSeatHeatRight);
        GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::ToggleSeatHeatRight, RHeat);
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                          3. ANDROID DISCOVER / EDITORIAL MAGAZINE & FEED READER APP
//------------------------------------------------------------------------------------------------------------------------

void CenterConsoleHmiEncoder::EncodeEditorialFeedPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    /*Reading*/,
    const HmiInteractiveConfiguration& Configuration)
{
    const RgbaColor Accent = GraphicalInterfaceWidgets::QueryAmbientAccentTint(Configuration.CabinAmbientColorIndex);
    const uint8_t StoryIdx = Configuration.FeedArticleIndex % 4u;
    const auto&   Article  = kEditorialArticles[StoryIdx];
    const uint8_t StoryBit = static_cast<uint8_t>(1u << StoryIdx);
    const bool    Liked    = (Configuration.FeedLikedMask & StoryBit) != 0u;
    const bool    Saved    = (Configuration.FeedSavedMask & StoryBit) != 0u;

    GraphicalInterfaceWidgets::AppendApplicationTopBar(
        OutBuffer, HitRegions_, Typeface, 28.0f, 48.0f, 1224.0f,
        "Discover", "Personalized engineering & automotive feed",
        Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack, Accent);

    // Left Featured Article Reader Container (x = 28..772, y = 104..648)
    SurfaceContainerDescriptor ArticleSheet {};
    ArticleSheet.CenterX        = 400.0f;
    ArticleSheet.CenterY        = 376.0f;
    ArticleSheet.WidthPx        = 744.0f;
    ArticleSheet.HeightPx       = 544.0f;
    ArticleSheet.CornerRadiusPx = 28.0f;
    ArticleSheet.PrimaryTint    = { 0.094f, 0.112f, 0.156f, 0.98f };
    ArticleSheet.SecondaryTint  = { 0.076f, 0.092f, 0.130f, 0.98f };
    GraphicalInterfaceWidgets::AppendSurfaceContainer(OutBuffer, ArticleSheet);

    const float CoverHeight = Configuration.FeedReaderExpanded ? 116.0f : 186.0f;
    const float CoverCy     = 104.0f + 16.0f + 0.5f * CoverHeight;
    GraphicalInterfaceWidgets::AppendEditorialCoverIllustration(
        OutBuffer, 400.0f, CoverCy, 712.0f, CoverHeight, StoryIdx, Accent);

    const float MetaY = CoverCy + 0.5f * CoverHeight + 26.0f;
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, Article.CategoryTag,
        56.0f, MetaY, 13.0f, Accent, TextHorizontalAlign::Left, 0.3f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, Article.ReadTimeTag,
        164.0f, MetaY, 12.5f, { 0.62f, 0.70f, 0.82f, 0.90f }, TextHorizontalAlign::Left, 0.2f);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, Article.HeadlineText,
        56.0f, MetaY + 34.0f, 20.5f, { 0.97f, 0.98f, 1.00f, 1.0f }, TextHorizontalAlign::Left, 0.2f);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, Article.SummaryLine0,
        56.0f, MetaY + 72.0f, 13.5f, { 0.82f, 0.86f, 0.94f, 0.95f }, TextHorizontalAlign::Left, 0.15f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, Article.SummaryLine1,
        56.0f, MetaY + 96.0f, 13.5f, { 0.82f, 0.86f, 0.94f, 0.95f }, TextHorizontalAlign::Left, 0.15f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, Article.SummaryLine2,
        56.0f, MetaY + 120.0f, 13.5f, { 0.74f, 0.80f, 0.90f, 0.92f }, TextHorizontalAlign::Left, 0.15f);

    if (Configuration.FeedReaderExpanded)
    {
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, Article.ExtendedLine0,
            56.0f, MetaY + 154.0f, 13.0f, { 0.76f, 0.83f, 0.94f, 0.94f }, TextHorizontalAlign::Left, 0.15f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, Article.ExtendedLine1,
            56.0f, MetaY + 178.0f, 13.0f, { 0.76f, 0.83f, 0.94f, 0.94f }, TextHorizontalAlign::Left, 0.15f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, Article.ExtendedLine2,
            56.0f, MetaY + 202.0f, 13.0f, { 0.76f, 0.83f, 0.94f, 0.94f }, TextHorizontalAlign::Left, 0.15f);
    }

    // Bottom Article Action Capsules (y = 614)
    char LikeBuf[24] {};
    std::snprintf(LikeBuf, sizeof(LikeBuf), Liked ? "Liked  %u" : "Like  %u", Article.BaseLikeCount + (Liked ? 1u : 0u));

    CommandCapsuleDescriptor LikeBtn {};
    LikeBtn.CenterX        = 118.0f;
    LikeBtn.CenterY        = 614.0f;
    LikeBtn.WidthPx        = 124.0f;
    LikeBtn.HeightPx       = 38.0f;
    LikeBtn.LabelText      = LikeBuf;
    LikeBtn.SelectedActive = Liked;
    LikeBtn.HoveredFocus   = (Configuration.HoveredCommand == HmiTouchCommand::FeedToggleLike);
    LikeBtn.AccentTint     = { 1.00f, 0.42f, 0.54f, 1.0f };
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::FeedToggleLike, LikeBtn);

    CommandCapsuleDescriptor SaveBtn = LikeBtn;
    SaveBtn.CenterX        = 252.0f;
    SaveBtn.WidthPx        = 116.0f;
    SaveBtn.LabelText      = Saved ? "Saved" : "Bookmark";
    SaveBtn.SelectedActive = Saved;
    SaveBtn.HoveredFocus   = (Configuration.HoveredCommand == HmiTouchCommand::FeedToggleBookmark);
    SaveBtn.AccentTint     = Accent;
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::FeedToggleBookmark, SaveBtn);

    CommandCapsuleDescriptor ReaderBtn = SaveBtn;
    ReaderBtn.CenterX       = 404.0f;
    ReaderBtn.WidthPx       = 152.0f;
    ReaderBtn.LabelText     = Configuration.FeedReaderExpanded ? "Compact view" : "Reader mode";
    ReaderBtn.FilledPrimary = Configuration.FeedReaderExpanded;
    ReaderBtn.HoveredFocus  = (Configuration.HoveredCommand == HmiTouchCommand::FeedToggleReader);
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::FeedToggleReader, ReaderBtn);

    CommandCapsuleDescriptor PrevBtn {};
    PrevBtn.CenterX      = 632.0f;
    PrevBtn.CenterY      = 614.0f;
    PrevBtn.WidthPx      = 56.0f;
    PrevBtn.HeightPx     = 38.0f;
    PrevBtn.LabelText    = "Prev";
    PrevBtn.HoveredFocus = (Configuration.HoveredCommand == HmiTouchCommand::FeedPreviousStory);
    PrevBtn.AccentTint   = Accent;
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::FeedPreviousStory, PrevBtn);

    CommandCapsuleDescriptor NextBtn = PrevBtn;
    NextBtn.CenterX      = 704.0f;
    NextBtn.LabelText    = "Next";
    NextBtn.HoveredFocus = (Configuration.HoveredCommand == HmiTouchCommand::FeedNextStory);
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::FeedNextStory, NextBtn);

    // Right Column: Directly-Clickable Story Stream (x = 792..1252, y = 104..648)
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "Top stories for you",
        798.0f, 120.0f, 15.0f, { 0.88f, 0.92f, 0.98f, 0.96f }, TextHorizontalAlign::Left, 0.2f);

    for (uint8_t Idx = 0u; Idx < 4u; ++Idx)
    {
        const HmiTouchCommand StoryCmd = static_cast<HmiTouchCommand>(
            static_cast<uint8_t>(HmiTouchCommand::FeedSelectStory0) + Idx);
        const float RowCy    = 200.0f + static_cast<float>(Idx) * 126.0f;
        const bool  Selected = (Idx == StoryIdx);
        const bool  Hovered  = (Configuration.HoveredCommand == StoryCmd);

        GraphicalInterfaceWidgets::RegisterInteractiveZone(&HitRegions_, StoryCmd, 1022.0f, RowCy, 460.0f, 112.0f);

        SurfaceContainerDescriptor StoryTile {};
        StoryTile.CenterX            = 1022.0f;
        StoryTile.CenterY            = RowCy;
        StoryTile.WidthPx            = 460.0f;
        StoryTile.HeightPx           = 112.0f;
        StoryTile.CornerRadiusPx     = 22.0f;
        StoryTile.OutlineThicknessPx = Selected ? 1.6f : (Hovered ? 1.0f : 0.0f);
        StoryTile.PrimaryTint        = Selected
            ? RgbaColor{ 0.13f, 0.18f, 0.28f, 0.98f }
            : (Hovered ? RgbaColor{ 0.12f, 0.15f, 0.22f, 0.98f } : RgbaColor{ 0.095f, 0.114f, 0.158f, 0.96f });
        StoryTile.SecondaryTint      = Selected ? Accent : StoryTile.PrimaryTint;
        StoryTile.ElevatedShadow     = Selected;
        GraphicalInterfaceWidgets::AppendSurfaceContainer(OutBuffer, StoryTile);

        GraphicalInterfaceWidgets::AppendEditorialCoverIllustration(
            OutBuffer, 850.0f, RowCy, 86.0f, 80.0f, Idx, Accent);

        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, kEditorialArticles[Idx].CategoryTag,
            908.0f, RowCy - 24.0f, 11.5f, Accent, TextHorizontalAlign::Left, 0.2f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, kEditorialArticles[Idx].ShortListTitle,
            908.0f, RowCy + 2.0f, 13.5f, { 0.95f, 0.97f, 1.00f, 1.0f }, TextHorizontalAlign::Left, 0.1f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, kEditorialArticles[Idx].ReadTimeTag,
            908.0f, RowCy + 26.0f, 11.5f, { 0.60f, 0.68f, 0.80f, 0.90f }, TextHorizontalAlign::Left, 0.1f);
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                           4. GOOGLE PLAY STORE / ANDROID APPLICATION MARKET
//------------------------------------------------------------------------------------------------------------------------

void CenterConsoleHmiEncoder::EncodeApplicationMarketPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    /*Reading*/,
    const HmiInteractiveConfiguration& Configuration)
{
    const RgbaColor Accent = GraphicalInterfaceWidgets::QueryAmbientAccentTint(Configuration.CabinAmbientColorIndex);

    GraphicalInterfaceWidgets::AppendApplicationTopBar(
        OutBuffer, HitRegions_, Typeface, 28.0f, 48.0f, 420.0f, "Play Store", "",
        Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack, Accent);

    GraphicalInterfaceWidgets::AppendSearchFieldCapsule(
        OutBuffer, nullptr, Typeface, HmiTouchCommand::None,
        494.0f, 72.0f, 368.0f, 40.0f, "Search Android apps & games", false);

    // Category Filter Chips on top right
    GraphicalInterfaceWidgets::AppendFilterChip(
        OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::MarketFilterAll,
        796.0f, 72.0f, 144.0f, 38.0f, "Top charts",
        Configuration.MarketCategoryIndex == 0u, Configuration.HoveredCommand == HmiTouchCommand::MarketFilterAll, Accent);
    GraphicalInterfaceWidgets::AppendFilterChip(
        OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::MarketFilterDriving,
        960.0f, 72.0f, 160.0f, 38.0f, "Driving & HUD",
        Configuration.MarketCategoryIndex == 1u, Configuration.HoveredCommand == HmiTouchCommand::MarketFilterDriving, Accent);
    GraphicalInterfaceWidgets::AppendFilterChip(
        OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::MarketFilterMedia,
        1140.0f, 72.0f, 168.0f, 38.0f, "Media & audio",
        Configuration.MarketCategoryIndex == 2u, Configuration.HoveredCommand == HmiTouchCommand::MarketFilterMedia, Accent);

    // Featured Spotlight Banner (x = 28..1252, y = 108..232)
    SurfaceContainerDescriptor Banner {};
    Banner.CenterX        = 640.0f;
    Banner.CenterY        = 170.0f;
    Banner.WidthPx        = 1224.0f;
    Banner.HeightPx       = 124.0f;
    Banner.CornerRadiusPx = 26.0f;
    Banner.PrimaryTint    = { 0.08f, 0.24f, 0.38f, 0.98f };
    Banner.SecondaryTint  = { 0.06f, 0.14f, 0.26f, 0.98f };
    GraphicalInterfaceWidgets::AppendSurfaceContainer(OutBuffer, Banner);

    SquircleIconDescriptor FeaturedIcon {};
    FeaturedIcon.CenterX     = 94.0f;
    FeaturedIcon.CenterY     = 170.0f;
    FeaturedIcon.DimensionPx = 76.0f;
    FeaturedIcon.Motif       = ApplicationIconMotif::HeadphoneAudio;
    GraphicalInterfaceWidgets::AppendSquircleApplicationIcon(OutBuffer, nullptr, Typeface, HmiTouchCommand::None, FeaturedIcon);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "Editors' Choice  |  Spatial Cabin Audio",
        152.0f, 142.0f, 12.5f, { 0.52f, 0.88f, 0.96f, 0.96f }, TextHorizontalAlign::Left, 0.2f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "Tidal Lossless HiFi  -  24-bit Studio Masters",
        152.0f, 170.0f, 19.5f, { 0.98f, 0.99f, 1.00f, 1.0f }, TextHorizontalAlign::Left, 0.2f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "Stream uncompressed FLAC & Dolby Atmos directly to the 24-channel soundstage.",
        152.0f, 198.0f, 13.0f, { 0.76f, 0.85f, 0.96f, 0.92f }, TextHorizontalAlign::Left, 0.15f);

    const bool Slot1Installed   = (Configuration.MarketInstalledMask & (1u << 1u)) != 0u;
    const bool Slot1Downloading = (Configuration.MarketDownloadingSlot == 1);
    CommandCapsuleDescriptor HeroCta {};
    HeroCta.CenterX       = 1152.0f;
    HeroCta.CenterY       = 170.0f;
    HeroCta.WidthPx       = 136.0f;
    HeroCta.HeightPx      = 42.0f;
    HeroCta.LabelText     = Slot1Downloading ? "Installing..." : (Slot1Installed ? "Open" : "Install");
    HeroCta.FilledPrimary = !Slot1Downloading;
    HeroCta.HoveredFocus  = (Configuration.HoveredCommand == HmiTouchCommand::MarketTriggerSlot1);
    HeroCta.AccentTint    = { 0.36f, 0.88f, 0.68f, 1.0f };
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::MarketTriggerSlot1, HeroCta);

    // 2 Columns x 3 Rows Application Grid (y = 250..648)
    uint32_t VisibleCount = 0u;
    for (uint8_t Slot = 0u; Slot < 6u; ++Slot)
    {
        const auto& Pkg = kMarketPackages[Slot];
        if (Configuration.MarketCategoryIndex != 0u && Pkg.CategoryGroup != Configuration.MarketCategoryIndex)
        {
            continue;
        }

        const uint32_t Col = VisibleCount % 2u;
        const uint32_t Row = VisibleCount / 2u;
        ++VisibleCount;

        const float TileCx = 330.0f + static_cast<float>(Col) * 620.0f;
        const float TileCy = 308.0f + static_cast<float>(Row) * 128.0f;

        SurfaceContainerDescriptor AppBox {};
        AppBox.CenterX        = TileCx;
        AppBox.CenterY        = TileCy;
        AppBox.WidthPx        = 600.0f;
        AppBox.HeightPx       = 112.0f;
        AppBox.CornerRadiusPx = 24.0f;
        AppBox.PrimaryTint    = { 0.095f, 0.114f, 0.158f, 0.96f };
        AppBox.SecondaryTint  = { 0.082f, 0.098f, 0.138f, 0.98f };
        AppBox.ElevatedShadow = false;
        GraphicalInterfaceWidgets::AppendSurfaceContainer(OutBuffer, AppBox);

        SquircleIconDescriptor AppIcon {};
        AppIcon.CenterX     = TileCx - 242.0f;
        AppIcon.CenterY     = TileCy;
        AppIcon.DimensionPx = 68.0f;
        AppIcon.Motif       = Pkg.IconMotif;
        GraphicalInterfaceWidgets::AppendSquircleApplicationIcon(OutBuffer, nullptr, Typeface, HmiTouchCommand::None, AppIcon);

        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, Pkg.TitleText,
            TileCx - 190.0f, TileCy - 20.0f, 15.5f, { 0.96f, 0.98f, 1.00f, 1.0f }, TextHorizontalAlign::Left, 0.2f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, Pkg.DeveloperText,
            TileCx - 190.0f, TileCy + 4.0f, 12.5f, { 0.64f, 0.72f, 0.84f, 0.92f }, TextHorizontalAlign::Left, 0.15f);

        const bool Installed   = (Configuration.MarketInstalledMask & (1u << Slot)) != 0u;
        const bool Downloading = (Configuration.MarketDownloadingSlot == static_cast<int8_t>(Slot));

        if (Downloading)
        {
            ContinuousSliderDescriptor DlBar {};
            DlBar.CenterX              = TileCx - 92.0f;
            DlBar.CenterY              = TileCy + 30.0f;
            DlBar.TrackWidthPx         = 190.0f;
            DlBar.NormalizedFraction01 = Configuration.MarketDownloadProgress01;
            DlBar.ActiveTrackTint      = { 0.36f, 0.88f, 0.68f, 1.0f };
            GraphicalInterfaceWidgets::AppendContinuousSlider(OutBuffer, DlBar);
        }
        else
        {
            GraphicalInterfaceWidgets::AppendRatingStarGraphic(
                OutBuffer, TileCx - 160.0f, TileCy + 28.0f, 6.2f, { 1.00f, 0.80f, 0.24f, 1.0f });
            ModularGaugeComponents::AppendCharacterRun(
                OutBuffer, Typeface, Pkg.RatingSizeText,
                TileCx - 190.0f, TileCy + 28.0f, 12.0f, { 0.76f, 0.82f, 0.92f, 0.92f }, TextHorizontalAlign::Left, 0.15f);
        }

        const HmiTouchCommand SlotCmd = static_cast<HmiTouchCommand>(
            static_cast<uint8_t>(HmiTouchCommand::MarketTriggerSlot0) + Slot);
        char BtnLabel[20] {};
        if (Downloading)
        {
            std::snprintf(BtnLabel, sizeof(BtnLabel), "%d%%", static_cast<int>(std::lround(Configuration.MarketDownloadProgress01 * 100.0f)));
        }
        else
        {
            std::snprintf(BtnLabel, sizeof(BtnLabel), "%s", Installed ? "Open" : "Install");
        }

        CommandCapsuleDescriptor InstallBtn {};
        InstallBtn.CenterX        = TileCx + 224.0f;
        InstallBtn.CenterY        = TileCy;
        InstallBtn.WidthPx        = 114.0f;
        InstallBtn.HeightPx       = 40.0f;
        InstallBtn.LabelText      = BtnLabel;
        InstallBtn.FilledPrimary  = !Installed && !Downloading;
        InstallBtn.SelectedActive = Installed;
        InstallBtn.HoveredFocus   = (Configuration.HoveredCommand == SlotCmd);
        InstallBtn.AccentTint     = Installed ? Accent : RgbaColor{ 0.36f, 0.88f, 0.68f, 1.0f };
        InstallBtn.TextScalePx    = 13.0f;
        GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, SlotCmd, InstallBtn);
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                           5. ANDROID GAME CENTER — APEX GT RUSH (PLAYABLE 60-FPS)
//------------------------------------------------------------------------------------------------------------------------

void CenterConsoleHmiEncoder::EncodeArcadeRacerPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    /*Reading*/,
    const HmiInteractiveConfiguration& Configuration)
{
    const RgbaColor Accent = GraphicalInterfaceWidgets::QueryAmbientAccentTint(Configuration.CabinAmbientColorIndex);

    // Full-screen 3D ControlVehicle Highway Chase Viewport (x = 24..1256, y = 44..652)
    ModularGaugeComponents::AppendStudioMeshViewport(
        OutBuffer, 640.0f, 348.0f, 1232.0f, 608.0f, 22.0f, false, 0.08f);

    // Direct touch zones on the 3 highway lanes so tapping any lane steers immediately!
    if (!Configuration.ArcadeRoundOver)
    {
        GraphicalInterfaceWidgets::RegisterInteractiveZone(&HitRegions_, HmiTouchCommand::ArcadeSelectLane0, 360.0f, 396.0f, 250.0f, 340.0f);
        GraphicalInterfaceWidgets::RegisterInteractiveZone(&HitRegions_, HmiTouchCommand::ArcadeSelectLane1, 640.0f, 396.0f, 250.0f, 340.0f);
        GraphicalInterfaceWidgets::RegisterInteractiveZone(&HitRegions_, HmiTouchCommand::ArcadeSelectLane2, 920.0f, 396.0f, 250.0f, 340.0f);
    }

    // Floating Android Game Dashboard Pill Header (y = 56..102)
    SurfaceContainerDescriptor HudOverlay {};
    HudOverlay.CenterX        = 640.0f;
    HudOverlay.CenterY        = 80.0f;
    HudOverlay.WidthPx        = 1192.0f;
    HudOverlay.HeightPx       = 52.0f;
    HudOverlay.CornerRadiusPx = 26.0f;
    HudOverlay.PrimaryTint    = { 0.07f, 0.09f, 0.14f, 0.88f };
    HudOverlay.SecondaryTint  = { 0.05f, 0.07f, 0.11f, 0.92f };
    GraphicalInterfaceWidgets::AppendSurfaceContainer(OutBuffer, HudOverlay);

    CommandCapsuleDescriptor ExitBtn {};
    ExitBtn.CenterX      = 98.0f;
    ExitBtn.CenterY      = 80.0f;
    ExitBtn.WidthPx      = 92.0f;
    ExitBtn.HeightPx     = 36.0f;
    ExitBtn.LabelText    = "Exit";
    ExitBtn.HoveredFocus = (Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack);
    ExitBtn.AccentTint   = Accent;
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::AndroidNavigateBack, ExitBtn);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "Apex GT Rush",
        166.0f, 80.0f, 17.5f, { 0.97f, 0.99f, 1.00f, 1.0f }, TextHorizontalAlign::Left, 0.2f);

    char ScoreBuf[64] {};
    std::snprintf(ScoreBuf, sizeof(ScoreBuf), "Score  %u     |     Best  %u",
        Configuration.ArcadeScorePoints, Configuration.ArcadeBestPoints);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, ScoreBuf,
        640.0f, 80.0f, 15.5f, { 0.98f, 0.86f, 0.38f, 1.0f }, TextHorizontalAlign::Center, 0.3f);

    // Shield pips on right of Game HUD
    for (uint8_t Sh = 0u; Sh < 3u; ++Sh)
    {
        const bool Intact = (Sh < Configuration.ArcadeShieldCount);
        PanelBoxParameters Pip {};
        Pip.CenterX        = 1126.0f + static_cast<float>(Sh) * 34.0f;
        Pip.CenterY        = 80.0f;
        Pip.WidthPx        = 24.0f;
        Pip.HeightPx       = 12.0f;
        Pip.CornerRadiusPx = 6.0f;
        Pip.PrimaryColor   = Intact ? RgbaColor{ 0.34f, 0.92f, 0.68f, 1.0f } : RgbaColor{ 0.22f, 0.26f, 0.34f, 0.7f };
        Pip.SecondaryColor = Pip.PrimaryColor;
        ModularGaugeComponents::AppendRoundedPanel(OutBuffer, Pip);
    }

    // Bottom Tactile Touch Controls
    CommandCapsuleDescriptor LeftPad {};
    LeftPad.CenterX      = 148.0f;
    LeftPad.CenterY      = 612.0f;
    LeftPad.WidthPx      = 156.0f;
    LeftPad.HeightPx     = 46.0f;
    LeftPad.LabelText    = "<  Steer left";
    LeftPad.HoveredFocus = (Configuration.HoveredCommand == HmiTouchCommand::ArcadeSteerLeft);
    LeftPad.AccentTint   = Accent;
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::ArcadeSteerLeft, LeftPad);

    CommandCapsuleDescriptor NitroPad = LeftPad;
    NitroPad.CenterX       = 1004.0f;
    NitroPad.WidthPx       = 144.0f;
    NitroPad.LabelText     = (Configuration.ArcadeBoostRemainingSec > 0.0f) ? "Nitro active!" : "Nitro boost";
    NitroPad.FilledPrimary = true;
    NitroPad.HoveredFocus  = (Configuration.HoveredCommand == HmiTouchCommand::ArcadeTriggerBoost);
    NitroPad.AccentTint    = { 0.36f, 0.86f, 1.00f, 1.0f };
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::ArcadeTriggerBoost, NitroPad);

    CommandCapsuleDescriptor RightPad = LeftPad;
    RightPad.CenterX      = 1164.0f;
    RightPad.WidthPx      = 152.0f;
    RightPad.LabelText    = "Steer right  >";
    RightPad.HoveredFocus = (Configuration.HoveredCommand == HmiTouchCommand::ArcadeSteerRight);
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::ArcadeSteerRight, RightPad);

    // Material 3 Game Over Modal Sheet
    if (Configuration.ArcadeRoundOver)
    {
        SurfaceContainerDescriptor Modal {};
        Modal.CenterX        = 640.0f;
        Modal.CenterY        = 356.0f;
        Modal.WidthPx        = 440.0f;
        Modal.HeightPx       = 228.0f;
        Modal.CornerRadiusPx = 28.0f;
        Modal.PrimaryTint    = { 0.10f, 0.12f, 0.18f, 0.98f };
        Modal.SecondaryTint  = { 0.07f, 0.09f, 0.14f, 0.99f };
        GraphicalInterfaceWidgets::AppendSurfaceContainer(OutBuffer, Modal);

        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, "Run complete",
            640.0f, 294.0f, 22.0f, { 0.98f, 0.99f, 1.00f, 1.0f }, TextHorizontalAlign::Center, 0.2f);
        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, ScoreBuf,
            640.0f, 336.0f, 15.0f, { 0.78f, 0.86f, 0.98f, 0.95f }, TextHorizontalAlign::Center, 0.2f);

        CommandCapsuleDescriptor PlayAgainBtn {};
        PlayAgainBtn.CenterX       = 640.0f;
        PlayAgainBtn.CenterY       = 408.0f;
        PlayAgainBtn.WidthPx       = 196.0f;
        PlayAgainBtn.HeightPx      = 46.0f;
        PlayAgainBtn.LabelText     = "Play again";
        PlayAgainBtn.FilledPrimary = true;
        PlayAgainBtn.HoveredFocus  = (Configuration.HoveredCommand == HmiTouchCommand::ArcadePlayAgain);
        PlayAgainBtn.AccentTint    = Accent;
        PlayAgainBtn.TextScalePx   = 15.0f;
        GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::ArcadePlayAgain, PlayAgainBtn);
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                      6. ANDROID RECENTS MULTITASKING APP SWITCHER (▢ BUTTON)
//------------------------------------------------------------------------------------------------------------------------

void CenterConsoleHmiEncoder::EncodeRecentAppsOverviewPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    /*Reading*/,
    const HmiInteractiveConfiguration& Configuration)
{
    const RgbaColor Accent = GraphicalInterfaceWidgets::QueryAmbientAccentTint(Configuration.CabinAmbientColorIndex);

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "Recent applications",
        64.0f, 78.0f, 19.0f, { 0.95f, 0.97f, 1.00f, 1.0f }, TextHorizontalAlign::Left, 0.2f);

    struct RecentEntry
    {
        ApplicationIconMotif Motif;
        const char*          Title;
        const char*          Caption;
        HmiTouchCommand      Command;
    };
    static constexpr std::array<RecentEntry, 4u> kRecents {{
        { ApplicationIconMotif::VehicleSliders,  "Car settings", "Lights, Air Suspension & Seats", HmiTouchCommand::LaunchCarCustomizerApp },
        { ApplicationIconMotif::EditorialLayers, "Discover",     "800V Inverter & Aero Magazine",  HmiTouchCommand::LaunchEditorialFeedApp },
        { ApplicationIconMotif::PrismMarket,     "Play Store",   "6 automotive apps & updates",    HmiTouchCommand::LaunchApplicationMarket },
        { ApplicationIconMotif::ArcadeGamepad,   "Apex GT Rush", "60-FPS 3-lane highway racer",    HmiTouchCommand::LaunchArcadeGameApp },
    }};

    for (size_t Idx = 0u; Idx < kRecents.size(); ++Idx)
    {
        const float Cx      = 186.0f + static_cast<float>(Idx) * 302.0f;
        const float Cy      = 338.0f;
        const bool  Hovered = (Configuration.HoveredCommand == kRecents[Idx].Command);

        GraphicalInterfaceWidgets::RegisterInteractiveZone(&HitRegions_, kRecents[Idx].Command, Cx, Cy, 276.0f, 388.0f);

        SquircleIconDescriptor HeaderIcon {};
        HeaderIcon.CenterX     = Cx - 106.0f;
        HeaderIcon.CenterY     = 136.0f;
        HeaderIcon.DimensionPx = 36.0f;
        HeaderIcon.Motif       = kRecents[Idx].Motif;
        GraphicalInterfaceWidgets::AppendSquircleApplicationIcon(OutBuffer, nullptr, Typeface, HmiTouchCommand::None, HeaderIcon);

        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, kRecents[Idx].Title,
            Cx - 76.0f, 136.0f, 14.5f, { 0.95f, 0.97f, 1.00f, 1.0f }, TextHorizontalAlign::Left, 0.2f);

        SurfaceContainerDescriptor PreviewSheet {};
        PreviewSheet.CenterX            = Cx;
        PreviewSheet.CenterY            = 358.0f;
        PreviewSheet.WidthPx            = 276.0f;
        PreviewSheet.HeightPx           = 356.0f;
        PreviewSheet.CornerRadiusPx     = 26.0f;
        PreviewSheet.OutlineThicknessPx = Hovered ? 1.8f : 0.0f;
        PreviewSheet.PrimaryTint        = { 0.10f, 0.12f, 0.18f, 0.96f };
        PreviewSheet.SecondaryTint      = Hovered ? Accent : RgbaColor{ 0.07f, 0.09f, 0.14f, 0.98f };
        GraphicalInterfaceWidgets::AppendSurfaceContainer(OutBuffer, PreviewSheet);

        GraphicalInterfaceWidgets::AppendEditorialCoverIllustration(
            OutBuffer, Cx, 316.0f, 244.0f, 210.0f, static_cast<uint8_t>(Idx), Accent);

        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, kRecents[Idx].Caption,
            Cx, 468.0f, 12.5f, { 0.72f, 0.80f, 0.92f, 0.92f }, TextHorizontalAlign::Center, 0.15f);
    }

    CommandCapsuleDescriptor ClearBtn {};
    ClearBtn.CenterX      = 640.0f;
    ClearBtn.CenterY      = 598.0f;
    ClearBtn.WidthPx      = 148.0f;
    ClearBtn.HeightPx     = 42.0f;
    ClearBtn.LabelText    = "Home screen";
    ClearBtn.HoveredFocus = (Configuration.HoveredCommand == HmiTouchCommand::OpenAppLauncherGrid);
    ClearBtn.AccentTint   = Accent;
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::OpenAppLauncherGrid, ClearBtn);
}

//------------------------------------------------------------------------------------------------------------------------
//                          7. BUILT-IN ANDROID APPS (MAPS, PERFORMANCE, CLIMATE, CAMERAS, MEDIA, THEMES, FILES)
//------------------------------------------------------------------------------------------------------------------------

void CenterConsoleHmiEncoder::EncodeRouteNavigationPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration)
{
    const RgbaColor Accent = GraphicalInterfaceWidgets::QueryAmbientAccentTint(Configuration.CabinAmbientColorIndex);

    // Full-screen vector route sheet
    SurfaceContainerDescriptor RouteCanvas {};
    RouteCanvas.CenterX        = 640.0f;
    RouteCanvas.CenterY        = 350.0f;
    RouteCanvas.WidthPx        = 1224.0f;
    RouteCanvas.HeightPx       = 596.0f;
    RouteCanvas.CornerRadiusPx = 28.0f;
    RouteCanvas.PrimaryTint    = { 0.065f, 0.088f, 0.130f, 0.98f };
    RouteCanvas.SecondaryTint  = { 0.045f, 0.062f, 0.095f, 1.00f };
    GraphicalInterfaceWidgets::AppendSurfaceContainer(OutBuffer, RouteCanvas);

    const ScissorRegionPx RouteClip { 28.0f, 52.0f, 1252.0f, 648.0f };
    OutBuffer.PushClipRegion(RouteClip);

    const float Zoom = std::clamp(Configuration.NavigationZoomLevel, 0.6f, 2.2f);
    for (int Grid = -4; Grid <= 4; ++Grid)
    {
        const float Off = static_cast<float>(Grid) * 96.0f * Zoom;
        ModularGaugeComponents::AppendOrientedBar(
            OutBuffer, 640.0f + Off, 52.0f, 640.0f + Off - 60.0f, 648.0f, 1.4f, { 0.14f, 0.20f, 0.30f, 0.65f }, 0.0f);
        ModularGaugeComponents::AppendOrientedBar(
            OutBuffer, 28.0f, 350.0f + Off * 0.65f, 1252.0f, 350.0f + Off * 0.65f + 35.0f, 1.4f, { 0.14f, 0.20f, 0.30f, 0.65f }, 0.0f);
    }

    // Glowing Google-Maps blue active Bezier route
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer, 660.0f, 610.0f, 690.0f, 360.0f, 920.0f, 148.0f,
        7.5f, { 0.26f, 0.68f, 1.00f, 0.96f }, { 0.38f, 0.90f, 0.78f, 0.96f });
    ModularGaugeComponents::AppendChevronSignal(
        OutBuffer, 672.0f, 520.0f, 14.0f, 4.0f, 10.0f, -0.45f * PiConst, 5.0f, { 0.98f, 0.99f, 1.00f, 1.0f });

    OutBuffer.PopClipRegion();

    // Floating Google-Maps Turn-by-Turn Card on Top-Left
    SurfaceContainerDescriptor TurnSheet {};
    TurnSheet.CenterX        = 238.0f;
    TurnSheet.CenterY        = 156.0f;
    TurnSheet.WidthPx        = 368.0f;
    TurnSheet.HeightPx       = 168.0f;
    TurnSheet.CornerRadiusPx = 26.0f;
    TurnSheet.PrimaryTint    = { 0.08f, 0.32f, 0.24f, 0.96f };
    TurnSheet.SecondaryTint  = { 0.06f, 0.22f, 0.18f, 0.98f };
    GraphicalInterfaceWidgets::AppendSurfaceContainer(OutBuffer, TurnSheet);

    char DistBuf[32] {};
    std::snprintf(DistBuf, sizeof(DistBuf), "In %d m", static_cast<int>(std::lround(Reading.Navigation.DistanceToTurnMeters)));
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, DistBuf, 84.0f, 114.0f, 24.0f, { 0.98f, 1.00f, 0.99f, 1.0f }, TextHorizontalAlign::Left, 0.2f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, Reading.Navigation.NextStreetLabel,
        84.0f, 154.0f, 15.0f, { 0.84f, 0.96f, 0.90f, 0.96f }, TextHorizontalAlign::Left, 0.2f);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, Reading.Navigation.EtaLabel,
        84.0f, 192.0f, 13.5f, { 0.56f, 0.92f, 0.74f, 0.95f }, TextHorizontalAlign::Left, 0.2f);

    // Zoom + Back capsules
    CommandCapsuleDescriptor BackCapsule {};
    BackCapsule.CenterX      = 106.0f;
    BackCapsule.CenterY      = 604.0f;
    BackCapsule.WidthPx      = 108.0f;
    BackCapsule.HeightPx     = 42.0f;
    BackCapsule.LabelText    = "Back";
    BackCapsule.HoveredFocus = (Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack);
    BackCapsule.AccentTint   = Accent;
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::AndroidNavigateBack, BackCapsule);

    CommandCapsuleDescriptor ZoomIn = BackCapsule;
    ZoomIn.CenterX      = 1144.0f;
    ZoomIn.WidthPx      = 64.0f;
    ZoomIn.LabelText    = "+";
    ZoomIn.HoveredFocus = (Configuration.HoveredCommand == HmiTouchCommand::RouteZoomIn);
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::RouteZoomIn, ZoomIn);

    CommandCapsuleDescriptor ZoomOut = ZoomIn;
    ZoomOut.CenterX      = 1216.0f;
    ZoomOut.LabelText    = "-";
    ZoomOut.HoveredFocus = (Configuration.HoveredCommand == HmiTouchCommand::RouteZoomOut);
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::RouteZoomOut, ZoomOut);
}

void CenterConsoleHmiEncoder::EncodeVehicleDynamicsPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration)
{
    const RgbaColor Accent = GraphicalInterfaceWidgets::QueryAmbientAccentTint(Configuration.CabinAmbientColorIndex);
    GraphicalInterfaceWidgets::AppendApplicationTopBar(
        OutBuffer, HitRegions_, Typeface, 28.0f, 48.0f, 1224.0f,
        "Performance", "Live powertrain telemetry & chassis stability",
        Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack, Accent);

    // Left Card: Live Powertrain Output (Speed, RPM, Gear, Power, Torque)
    SurfaceContainerDescriptor DynoBox {};
    DynoBox.CenterX        = 416.0f;
    DynoBox.CenterY        = 374.0f;
    DynoBox.WidthPx        = 776.0f;
    DynoBox.HeightPx       = 540.0f;
    DynoBox.CornerRadiusPx = 28.0f;
    DynoBox.PrimaryTint    = { 0.092f, 0.110f, 0.154f, 0.98f };
    DynoBox.SecondaryTint  = { 0.074f, 0.090f, 0.128f, 0.98f };
    GraphicalInterfaceWidgets::AppendSurfaceContainer(OutBuffer, DynoBox);

    char SpeedMetric[32] {};
    std::snprintf(SpeedMetric, sizeof(SpeedMetric), "%d km/h", static_cast<int>(std::lround(Reading.SpeedKph)));
    char RpmMetric[32] {};
    std::snprintf(RpmMetric, sizeof(RpmMetric), "%d rpm", static_cast<int>(std::lround(Reading.EngineRpm)));
    const char* GearTxt = (Reading.ActiveGear < 0) ? "Reverse (R)" : ((Reading.ActiveGear == 0) ? "Neutral (N)" : "Drive Gear");

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, SpeedMetric, 72.0f, 168.0f, 38.0f, { 0.98f, 0.99f, 1.00f, 1.0f }, TextHorizontalAlign::Left);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, RpmMetric, 340.0f, 168.0f, 28.0f, Accent, TextHorizontalAlign::Left);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, GearTxt, 580.0f, 168.0f, 18.0f, { 0.76f, 0.84f, 0.96f, 0.95f }, TextHorizontalAlign::Left);

    // 4-Channel Oscilloscope Strip
    for (uint32_t Ch = 0u; Ch < 4u; ++Ch)
    {
        const float RowY = 278.0f + static_cast<float>(Ch) * 74.0f;
        ModularGaugeComponents::AppendOscilloscopeStrip(
            OutBuffer, 416.0f, RowY, 696.0f, 54.0f,
            (static_cast<float>(Ch) + 0.5f) / 4.0f, 1.8f, 0.22f, 12.0f,
            Accent, { Accent.Red, Accent.Green, Accent.Blue, 0.22f });
    }

    // Drive Profile Filter Chips at bottom of Left Card
    struct DriveChip
    {
        VehicleDriveProfile Prof;
        HmiTouchCommand     Cmd;
        const char*         Label;
    };
    static constexpr std::array<DriveChip, 4u> kModes {{
        { VehicleDriveProfile::Comfort, HmiTouchCommand::SelectDriveComfort, "Comfort" },
        { VehicleDriveProfile::Sport,   HmiTouchCommand::SelectDriveSport,   "Sport" },
        { VehicleDriveProfile::Track,   HmiTouchCommand::SelectDriveTrack,   "Track" },
        { VehicleDriveProfile::Drift,   HmiTouchCommand::SelectDriveDrift,   "Drift" },
    }};
    for (size_t Idx = 0u; Idx < kModes.size(); ++Idx)
    {
        GraphicalInterfaceWidgets::AppendFilterChip(
            OutBuffer, &HitRegions_, Typeface, kModes[Idx].Cmd,
            162.0f + static_cast<float>(Idx) * 168.0f, 594.0f, 148.0f, 40.0f,
            kModes[Idx].Label,
            Configuration.DriveProfile == kModes[Idx].Prof,
            Configuration.HoveredCommand == kModes[Idx].Cmd,
            Accent);
    }

    // Right Column: Android Toggle Switch Rows for ESC, TCS & Active Aero
    AppendRowSettingContainer(OutBuffer, Typeface, 1038.0f, 164.0f, 428.0f, 104.0f, "Electronic stability (ESC)", "Yaw damping intervention");
    ToggleSwitchDescriptor EscSw { 1208.0f, 164.0f, Configuration.StabilityEscEnabled, Configuration.HoveredCommand == HmiTouchCommand::ToggleStabilityEsc, Accent };
    GraphicalInterfaceWidgets::AppendToggleSwitch(OutBuffer, &HitRegions_, HmiTouchCommand::ToggleStabilityEsc, EscSw);

    AppendRowSettingContainer(OutBuffer, Typeface, 1038.0f, 288.0f, 428.0f, 104.0f, "Traction slip control (TCS)", "Rear axle torque modulation");
    ToggleSwitchDescriptor TcsSw { 1208.0f, 288.0f, Configuration.TractionTcsEnabled, Configuration.HoveredCommand == HmiTouchCommand::ToggleTractionTcs, Accent };
    GraphicalInterfaceWidgets::AppendToggleSwitch(OutBuffer, &HitRegions_, HmiTouchCommand::ToggleTractionTcs, TcsSw);

    AppendRowSettingContainer(OutBuffer, Typeface, 1038.0f, 412.0f, 428.0f, 104.0f, "Active rear aero wing", "Auto downforce & airbrake");
    ToggleSwitchDescriptor AeroSw { 1208.0f, 412.0f, Configuration.ActiveAeroEnabled, Configuration.HoveredCommand == HmiTouchCommand::ToggleAeroWing, Accent };
    GraphicalInterfaceWidgets::AppendToggleSwitch(OutBuffer, &HitRegions_, HmiTouchCommand::ToggleAeroWing, AeroSw);

    AppendRowSettingContainer(OutBuffer, Typeface, 1038.0f, 536.0f, 428.0f, 104.0f, "Windshield optical HUD", "Collimated AR lane projection");
    ToggleSwitchDescriptor HudSw { 1208.0f, 536.0f, Configuration.WindshieldHudEnabled, Configuration.HoveredCommand == HmiTouchCommand::ToggleWindshieldHud, Accent };
    GraphicalInterfaceWidgets::AppendToggleSwitch(OutBuffer, &HitRegions_, HmiTouchCommand::ToggleWindshieldHud, HudSw);
}

void CenterConsoleHmiEncoder::EncodeCabinClimatePage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration)
{
    const RgbaColor Accent = GraphicalInterfaceWidgets::QueryAmbientAccentTint(Configuration.CabinAmbientColorIndex);
    GraphicalInterfaceWidgets::AppendApplicationTopBar(
        OutBuffer, HitRegions_, Typeface, 28.0f, 48.0f, 1224.0f,
        "Climate", "Dual-zone HEPA cabin airflow & seat comfort",
        Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack, Accent);

    // 3D ControlVehicle X-Ray Cabin Airflow Stage
    ModularGaugeComponents::AppendStudioMeshViewport(
        OutBuffer, 640.0f, 284.0f, 1224.0f, 348.0f, 28.0f, false, 0.16f);

    // Animated laminar Bezier cabin breeze streams
    for (int Stream = -2; Stream <= 2; ++Stream)
    {
        const float BaseY = 284.0f + static_cast<float>(Stream) * 42.0f;
        const float Wave  = 18.0f * static_cast<float>(std::sin(Reading.ElapsedSeconds * 2.4 + Stream * 0.8));
        ModularGaugeComponents::AppendQuadraticBezier(
            OutBuffer, 320.0f, BaseY, 640.0f, BaseY + Wave, 960.0f, BaseY - Wave * 0.6f,
            3.0f, { 0.42f, 0.82f, 1.00f, 0.60f }, { 1.00f, 0.64f, 0.48f, 0.45f });
    }

    GraphicalInterfaceWidgets::AppendDegreeTemperatureText(
        OutBuffer, Typeface, Configuration.DriverTempCelsius, 176.0f, 284.0f, 44.0f, { 0.96f, 0.98f, 1.00f, 1.0f });
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "Driver zone", 184.0f, 336.0f, 14.0f, { 0.68f, 0.78f, 0.92f, 0.92f }, TextHorizontalAlign::Center);

    GraphicalInterfaceWidgets::AppendDegreeTemperatureText(
        OutBuffer, Typeface, Configuration.PassengerTempCelsius, 1088.0f, 284.0f, 44.0f, { 0.96f, 0.98f, 1.00f, 1.0f });
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "Passenger zone", 1096.0f, 336.0f, 14.0f, { 0.68f, 0.78f, 0.92f, 0.92f }, TextHorizontalAlign::Center);

    // Bottom Climate Controls Row
    AppendRowSettingContainer(
        OutBuffer, Typeface, 640.0f, 556.0f, 1224.0f, 144.0f,
        "Seat warmth & blower intensity", "Tap temperature pills in the bottom bar or adjust fan & seat heaters");

    CommandCapsuleDescriptor HeatL {};
    HeatL.CenterX        = 756.0f;
    HeatL.CenterY        = 556.0f;
    HeatL.WidthPx        = 156.0f;
    HeatL.HeightPx       = 44.0f;
    HeatL.LabelText      = "Driver seat heat";
    HeatL.SelectedActive = (Configuration.LeftSeatHeatLevel > 0u);
    HeatL.HoveredFocus   = (Configuration.HoveredCommand == HmiTouchCommand::ToggleSeatHeatLeft);
    HeatL.AccentTint     = { 1.00f, 0.52f, 0.36f, 1.0f };
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::ToggleSeatHeatLeft, HeatL);

    CommandCapsuleDescriptor HeatR = HeatL;
    HeatR.CenterX        = 932.0f;
    HeatR.LabelText      = "Pass seat heat";
    HeatR.SelectedActive = (Configuration.RightSeatHeatLevel > 0u);
    HeatR.HoveredFocus   = (Configuration.HoveredCommand == HmiTouchCommand::ToggleSeatHeatRight);
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::ToggleSeatHeatRight, HeatR);

    CommandCapsuleDescriptor FanStep = HeatL;
    FanStep.CenterX       = 1122.0f;
    FanStep.WidthPx       = 176.0f;
    FanStep.LabelText     = "Step blower speed";
    FanStep.FilledPrimary = true;
    FanStep.HoveredFocus  = (Configuration.HoveredCommand == HmiTouchCommand::FanSpeedStep);
    FanStep.AccentTint    = Accent;
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::FanSpeedStep, FanStep);
}

void CenterConsoleHmiEncoder::EncodeCameraTelemetryPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration)
{
    const RgbaColor Accent = GraphicalInterfaceWidgets::QueryAmbientAccentTint(Configuration.CabinAmbientColorIndex);
    GraphicalInterfaceWidgets::AppendApplicationTopBar(
        OutBuffer, HitRegions_, Typeface, 28.0f, 48.0f, 1224.0f,
        "Cameras", "Zero-readback surround optics & trajectory guidelines",
        Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack, Accent);

    ModularGaugeComponents::AppendAuxiliaryCameraRegion(
        OutBuffer, 640.0f, 344.0f, 1224.0f, 456.0f, 26.0f, 0.25f);

    const float SteerOffset = Reading.SteeringNormalized * 140.0f;
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer, 420.0f, 546.0f, 470.0f + SteerOffset * 0.45f, 410.0f, 520.0f + SteerOffset, 290.0f,
        3.2f, { 0.28f, 0.92f, 0.64f, 0.88f }, { 0.98f, 0.84f, 0.26f, 0.65f });
    ModularGaugeComponents::AppendQuadraticBezier(
        OutBuffer, 860.0f, 546.0f, 810.0f + SteerOffset * 0.45f, 410.0f, 760.0f + SteerOffset, 290.0f,
        3.2f, { 0.28f, 0.92f, 0.64f, 0.88f }, { 0.98f, 0.84f, 0.26f, 0.65f });

    static constexpr std::array<const char*, 3u> kCamNames {{ "Rear reversing wide", "Front carbon splitter", "Quarter wheel curb" }};
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, kCamNames[static_cast<size_t>(Configuration.CameraSource) % 3u],
        64.0f, 616.0f, 16.0f, { 0.92f, 0.96f, 1.00f, 0.96f }, TextHorizontalAlign::Left);

    CommandCapsuleDescriptor SwitchCam {};
    SwitchCam.CenterX       = 1140.0f;
    SwitchCam.CenterY       = 616.0f;
    SwitchCam.WidthPx       = 216.0f;
    SwitchCam.HeightPx      = 44.0f;
    SwitchCam.LabelText     = "Switch camera angle";
    SwitchCam.FilledPrimary = true;
    SwitchCam.HoveredFocus  = (Configuration.HoveredCommand == HmiTouchCommand::CycleCameraSource);
    SwitchCam.AccentTint    = Accent;
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::CycleCameraSource, SwitchCam);
}

void CenterConsoleHmiEncoder::EncodeMediaAcousticsPage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration)
{
    const RgbaColor Accent = GraphicalInterfaceWidgets::QueryAmbientAccentTint(Configuration.CabinAmbientColorIndex);
    GraphicalInterfaceWidgets::AppendApplicationTopBar(
        OutBuffer, HitRegions_, Typeface, 28.0f, 48.0f, 1224.0f,
        "Media & Radio", "Bluetooth lossless player & FM digital tuner",
        Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack, Accent);

    SurfaceContainerDescriptor PlayerSheet {};
    PlayerSheet.CenterX        = 436.0f;
    PlayerSheet.CenterY        = 374.0f;
    PlayerSheet.WidthPx        = 816.0f;
    PlayerSheet.HeightPx       = 540.0f;
    PlayerSheet.CornerRadiusPx = 28.0f;
    PlayerSheet.PrimaryTint    = { 0.12f, 0.10f, 0.22f, 0.98f };
    PlayerSheet.SecondaryTint  = { 0.07f, 0.07f, 0.14f, 0.98f };
    GraphicalInterfaceWidgets::AppendSurfaceContainer(OutBuffer, PlayerSheet);

    // Vinyl disc + spectrum bars
    RadialArcParameters Vinyl {};
    Vinyl.CenterX          = 200.0f;
    Vinyl.CenterY          = 280.0f;
    Vinyl.InnerRadiusPx    = 34.0f;
    Vinyl.OuterRadiusPx    = 108.0f;
    Vinyl.StartAngleRad    = 0.0f;
    Vinyl.SweepAngleRad    = 2.0f * PiConst;
    Vinyl.RoundCapsEnabled = false;
    Vinyl.StartColor       = { 0.16f, 0.18f, 0.26f, 1.0f };
    Vinyl.EndColor         = { 0.08f, 0.10f, 0.16f, 1.0f };
    ModularGaugeComponents::AppendRadialArc(OutBuffer, Vinyl);

    static constexpr std::array<const char*, 3u> kTracks  {{ "Midnight City", "Solaris Horizon", "Nightcall" }};
    static constexpr std::array<const char*, 3u> kArtists {{ "M83  |  Hurry Up, We're Dreaming", "Bicep  |  Isles", "Kavinsky  |  OutRun" }};
    const size_t Trk = Configuration.MediaTrackIndex % 3u;

    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, kTracks[Trk], 344.0f, 238.0f, 28.0f, { 0.98f, 0.99f, 1.00f, 1.0f }, TextHorizontalAlign::Left);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, kArtists[Trk], 344.0f, 278.0f, 15.0f, { 0.76f, 0.74f, 0.92f, 0.94f }, TextHorizontalAlign::Left);

    for (int Band = 0; Band < 20; ++Band)
    {
        const float Bx = 352.0f + static_cast<float>(Band) * 22.0f;
        const float Anim = Configuration.MediaPlaying
            ? std::abs(static_cast<float>(std::sin(Reading.ElapsedSeconds * 5.0 + Band * 0.55)))
            : 0.18f;
        const float Bh = 10.0f + 44.0f * Anim;
        ModularGaugeComponents::AppendOrientedBar(
            OutBuffer, Bx, 412.0f, Bx, 412.0f - Bh, 4.0f, { 0.78f, 0.62f, 1.00f, 0.92f }, 2.0f);
    }

    CommandCapsuleDescriptor PlayBtn {};
    PlayBtn.CenterX       = 424.0f;
    PlayBtn.CenterY       = 548.0f;
    PlayBtn.WidthPx       = 156.0f;
    PlayBtn.HeightPx      = 46.0f;
    PlayBtn.LabelText     = Configuration.MediaPlaying ? "Pause" : "Play";
    PlayBtn.FilledPrimary = true;
    PlayBtn.HoveredFocus  = (Configuration.HoveredCommand == HmiTouchCommand::ToggleMediaPlayback);
    PlayBtn.AccentTint    = { 0.78f, 0.62f, 1.00f, 1.0f };
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::ToggleMediaPlayback, PlayBtn);

    CommandCapsuleDescriptor NextBtn = PlayBtn;
    NextBtn.CenterX       = 604.0f;
    NextBtn.LabelText     = "Next track";
    NextBtn.FilledPrimary = false;
    NextBtn.HoveredFocus  = (Configuration.HoveredCommand == HmiTouchCommand::NextMediaTrack);
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::NextMediaTrack, NextBtn);

    // Right Column: FM Digital Radio Tuner Container
    SurfaceContainerDescriptor RadioTunerSheet {};
    RadioTunerSheet.CenterX        = 1058.0f;
    RadioTunerSheet.CenterY        = 374.0f;
    RadioTunerSheet.WidthPx        = 388.0f;
    RadioTunerSheet.HeightPx       = 540.0f;
    RadioTunerSheet.CornerRadiusPx = 28.0f;
    RadioTunerSheet.PrimaryTint    = { 0.10f, 0.12f, 0.17f, 0.98f };
    RadioTunerSheet.SecondaryTint  = { 0.08f, 0.09f, 0.13f, 0.98f };
    GraphicalInterfaceWidgets::AppendSurfaceContainer(OutBuffer, RadioTunerSheet);

    char FmBuf[24] {};
    std::snprintf(FmBuf, sizeof(FmBuf), "%0.1f MHz", Configuration.RadioFrequencyMhz);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, "FM HD Radio", 1058.0f, 184.0f, 14.0f, Accent, TextHorizontalAlign::Center);
    ModularGaugeComponents::AppendCharacterRun(
        OutBuffer, Typeface, FmBuf, 1058.0f, 256.0f, 36.0f, { 0.98f, 0.99f, 1.00f, 1.0f }, TextHorizontalAlign::Center);

    ContinuousSliderDescriptor FmDial {};
    FmDial.CenterX              = 1058.0f;
    FmDial.CenterY              = 344.0f;
    FmDial.TrackWidthPx         = 300.0f;
    FmDial.NormalizedFraction01 = (Configuration.RadioFrequencyMhz - 88.0f) / 20.0f;
    FmDial.ActiveTrackTint      = { 1.00f, 0.56f, 0.26f, 1.0f };
    GraphicalInterfaceWidgets::AppendContinuousSlider(OutBuffer, FmDial);

    CommandCapsuleDescriptor TuneDown {};
    TuneDown.CenterX      = 972.0f;
    TuneDown.CenterY      = 456.0f;
    TuneDown.WidthPx      = 136.0f;
    TuneDown.HeightPx     = 44.0f;
    TuneDown.LabelText    = "<  Seek -";
    TuneDown.HoveredFocus = (Configuration.HoveredCommand == HmiTouchCommand::RadioStepStationDown);
    TuneDown.AccentTint   = Accent;
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::RadioStepStationDown, TuneDown);

    CommandCapsuleDescriptor TuneUp = TuneDown;
    TuneUp.CenterX      = 1144.0f;
    TuneUp.LabelText    = "Seek +  >";
    TuneUp.HoveredFocus = (Configuration.HoveredCommand == HmiTouchCommand::RadioStepStationUp);
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::RadioStepStationUp, TuneUp);
}

void CenterConsoleHmiEncoder::EncodeAppearanceThemePage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    /*Reading*/,
    const HmiInteractiveConfiguration& Configuration)
{
    const RgbaColor Accent = GraphicalInterfaceWidgets::QueryAmbientAccentTint(Configuration.CabinAmbientColorIndex);
    GraphicalInterfaceWidgets::AppendApplicationTopBar(
        OutBuffer, HitRegions_, Typeface, 28.0f, 48.0f, 1224.0f,
        "Themes & Cluster", "Personalize digital instrument cluster & Material You accent",
        Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack, Accent);

    static constexpr std::array<const char*, 5u> kThemeTitles {{
        "Sport Chrono G-Meter",
        "Apex Hockey Ribbon",
        "Luxury Filigree",
        "Cobalt Dual-Dial",
        "GT 10K Quad-Wing",
    }};

    for (uint8_t Idx = 0u; Idx < 5u; ++Idx)
    {
        const HmiTouchCommand Cmd = static_cast<HmiTouchCommand>(
            static_cast<uint8_t>(HmiTouchCommand::ThemeSelectCluster0) + Idx);
        const float Cx  = 148.0f + static_cast<float>(Idx) * 246.0f;
        const bool  Sel = (static_cast<uint8_t>(Configuration.ClusterTheme) == Idx);

        SurfaceContainerDescriptor Tile {};
        Tile.CenterX            = Cx;
        Tile.CenterY            = 274.0f;
        Tile.WidthPx            = 226.0f;
        Tile.HeightPx           = 264.0f;
        Tile.CornerRadiusPx     = 26.0f;
        Tile.OutlineThicknessPx = Sel ? 2.0f : 0.0f;
        Tile.PrimaryTint        = Sel ? RgbaColor{ 0.14f, 0.20f, 0.32f, 0.98f } : RgbaColor{ 0.095f, 0.114f, 0.158f, 0.96f };
        Tile.SecondaryTint      = Sel ? Accent : Tile.PrimaryTint;
        GraphicalInterfaceWidgets::AppendSurfaceContainer(OutBuffer, Tile);

        SquircleIconDescriptor DialIcon {};
        DialIcon.CenterX     = Cx;
        DialIcon.CenterY     = 218.0f;
        DialIcon.DimensionPx = 68.0f;
        DialIcon.Motif       = ApplicationIconMotif::ChronoGauge;
        GraphicalInterfaceWidgets::AppendSquircleApplicationIcon(OutBuffer, nullptr, Typeface, HmiTouchCommand::None, DialIcon);

        ModularGaugeComponents::AppendCharacterRun(
            OutBuffer, Typeface, kThemeTitles[Idx],
            Cx, 294.0f, 13.5f, { 0.96f, 0.98f, 1.00f, 1.0f }, TextHorizontalAlign::Center, 0.15f);

        CommandCapsuleDescriptor ApplyBtn {};
        ApplyBtn.CenterX       = Cx;
        ApplyBtn.CenterY       = 358.0f;
        ApplyBtn.WidthPx       = 148.0f;
        ApplyBtn.HeightPx      = 38.0f;
        ApplyBtn.LabelText     = Sel ? "Active" : "Apply";
        ApplyBtn.FilledPrimary = Sel;
        ApplyBtn.HoveredFocus  = (Configuration.HoveredCommand == Cmd);
        ApplyBtn.AccentTint    = Accent;
        GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, Cmd, ApplyBtn);
    }

    AppendRowSettingContainer(
        OutBuffer, Typeface, 640.0f, 526.0f, 1224.0f, 136.0f,
        "Passenger dashboard complication layout", "Cycle horological, EV dynamics & bento driver dock widgets");

    CommandCapsuleDescriptor CycleDash {};
    CycleDash.CenterX       = 1096.0f;
    CycleDash.CenterY       = 526.0f;
    CycleDash.WidthPx       = 228.0f;
    CycleDash.HeightPx      = 44.0f;
    CycleDash.LabelText     = "Cycle widget layout";
    CycleDash.FilledPrimary = true;
    CycleDash.HoveredFocus  = (Configuration.HoveredCommand == HmiTouchCommand::ThemeCycleDashWidgets);
    CycleDash.AccentTint    = Accent;
    GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, &HitRegions_, Typeface, HmiTouchCommand::ThemeCycleDashWidgets, CycleDash);
}

void CenterConsoleHmiEncoder::EncodeTelemetryStoragePage(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    /*Reading*/,
    const HmiInteractiveConfiguration& Configuration)
{
    const RgbaColor Accent = GraphicalInterfaceWidgets::QueryAmbientAccentTint(Configuration.CabinAmbientColorIndex);
    GraphicalInterfaceWidgets::AppendApplicationTopBar(
        OutBuffer, HitRegions_, Typeface, 28.0f, 48.0f, 1224.0f,
        "Files", "Internal NVMe drive recorder, telemetry logs & lossless audio",
        Configuration.HoveredCommand == HmiTouchCommand::AndroidNavigateBack, Accent);

    static constexpr std::array<const char*, 5u> kFileNames {{
        "Dashcam_Front4K_2026_11_30.mp4",
        "ECU_Telemetry_Log_Session04.csv",
        "M83_Midnight_City_24bit.flac",
        "Track_Chrono_SectorDelta.json",
        "Cabin_Lighting_Profile_GT.toml",
    }};
    static constexpr std::array<const char*, 5u> kFileSizes {{
        "1.42 GB  |  4K 60fps HDR10",
        "18.4 MB  |  200 Hz CAN-FD trace",
        "68.2 MB  |  96 kHz / 24-bit FLAC",
        "2.1 MB   |  GPS + Lateral-G replay",
        "48 KB    |  Material You preset",
    }};

    for (uint8_t Idx = 0u; Idx < 5u; ++Idx)
    {
        const HmiTouchCommand Cmd = static_cast<HmiTouchCommand>(
            static_cast<uint8_t>(HmiTouchCommand::StorageSelectSlot0) + Idx);
        const float Ry  = 152.0f + static_cast<float>(Idx) * 98.0f;
        const bool  Sel = (Configuration.StorageSelectedSlot == Idx);

        GraphicalInterfaceWidgets::RegisterInteractiveZone(&HitRegions_, Cmd, 640.0f, Ry, 1224.0f, 84.0f);
        AppendRowSettingContainer(OutBuffer, Typeface, 640.0f, Ry, 1224.0f, 84.0f, kFileNames[Idx], kFileSizes[Idx]);
        if (Sel)
        {
            CommandCapsuleDescriptor Tag {};
            Tag.CenterX       = 1156.0f;
            Tag.CenterY       = Ry;
            Tag.WidthPx       = 136.0f;
            Tag.HeightPx      = 36.0f;
            Tag.LabelText     = "Selected";
            Tag.FilledPrimary = true;
            Tag.AccentTint    = Accent;
            GraphicalInterfaceWidgets::AppendCommandCapsule(OutBuffer, nullptr, Typeface, HmiTouchCommand::None, Tag);
        }
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                        TOUCH HIT-TESTING & COMMAND ROUTING
//------------------------------------------------------------------------------------------------------------------------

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
            InOutConfiguration.ActivePage          = HmiPageCategory::RouteNavigation;
            InOutConfiguration.LauncherAllAppsOpen = false;
            break;
        case HmiTouchCommand::SelectPageDynamics:
            InOutConfiguration.ActivePage          = HmiPageCategory::VehicleDynamics;
            InOutConfiguration.LauncherAllAppsOpen = false;
            break;
        case HmiTouchCommand::SelectPageClimate:
            InOutConfiguration.ActivePage          = HmiPageCategory::CabinClimate;
            InOutConfiguration.LauncherAllAppsOpen = false;
            break;
        case HmiTouchCommand::SelectPageCamera:
            InOutConfiguration.ActivePage          = HmiPageCategory::CameraTelemetry;
            InOutConfiguration.LauncherAllAppsOpen = false;
            break;
        case HmiTouchCommand::SelectPageMedia:
            InOutConfiguration.ActivePage          = HmiPageCategory::MediaAcoustics;
            InOutConfiguration.LauncherAllAppsOpen = false;
            break;
        case HmiTouchCommand::OpenAppLauncherGrid:
        case HmiTouchCommand::OpenAndroidHomeScreen:
            InOutConfiguration.ActivePage          = HmiPageCategory::AppLauncherHome;
            InOutConfiguration.LauncherAllAppsOpen = false;
            break;
        case HmiTouchCommand::OpenAllAppsDrawer:
            InOutConfiguration.ActivePage          = HmiPageCategory::AppLauncherHome;
            InOutConfiguration.LauncherAllAppsOpen = true;
            break;
        case HmiTouchCommand::OpenRecentAppsOverview:
            InOutConfiguration.ActivePage          = HmiPageCategory::RecentAppsOverview;
            InOutConfiguration.LauncherAllAppsOpen = false;
            break;
        case HmiTouchCommand::AndroidNavigateBack:
            if (InOutConfiguration.ActivePage == HmiPageCategory::AppLauncherHome &&
                InOutConfiguration.LauncherAllAppsOpen)
            {
                InOutConfiguration.LauncherAllAppsOpen = false;
            }
            else
            {
                InOutConfiguration.ActivePage          = HmiPageCategory::AppLauncherHome;
                InOutConfiguration.LauncherAllAppsOpen = false;
            }
            break;
        case HmiTouchCommand::LaunchCarCustomizerApp:
            InOutConfiguration.ActivePage          = HmiPageCategory::VehicleCustomizerApp;
            InOutConfiguration.LauncherAllAppsOpen = false;
            break;
        case HmiTouchCommand::LaunchEditorialFeedApp:
            InOutConfiguration.ActivePage          = HmiPageCategory::EditorialFeedApp;
            InOutConfiguration.LauncherAllAppsOpen = false;
            break;
        case HmiTouchCommand::LaunchApplicationMarket:
            InOutConfiguration.ActivePage          = HmiPageCategory::ApplicationMarketApp;
            InOutConfiguration.LauncherAllAppsOpen = false;
            break;
        case HmiTouchCommand::LaunchArcadeGameApp:
            InOutConfiguration.ActivePage          = HmiPageCategory::ArcadeRacerApp;
            InOutConfiguration.LauncherAllAppsOpen = false;
            break;
        case HmiTouchCommand::LaunchAppearanceApp:
            InOutConfiguration.ActivePage          = HmiPageCategory::AppearanceThemeApp;
            InOutConfiguration.LauncherAllAppsOpen = false;
            break;
        case HmiTouchCommand::LaunchStorageFilesApp:
            InOutConfiguration.ActivePage          = HmiPageCategory::TelemetryStorageApp;
            InOutConfiguration.LauncherAllAppsOpen = false;
            break;

        case HmiTouchCommand::SelectDriveComfort:
            InOutConfiguration.DriveProfile          = VehicleDriveProfile::Comfort;
            InOutConfiguration.SuspensionStiffness01 = 0.32f;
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
            InOutConfiguration.StabilityEscEnabled   = false;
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
            InOutConfiguration.NavigationZoomLevel = std::max(0.6f, InOutConfiguration.NavigationZoomLevel - 0.25f);
            break;
        case HmiTouchCommand::ToggleMediaPlayback:
            InOutConfiguration.MediaPlaying = !InOutConfiguration.MediaPlaying;
            break;
        case HmiTouchCommand::NextMediaTrack:
            InOutConfiguration.MediaTrackIndex = (InOutConfiguration.MediaTrackIndex + 1u) % 3u;
            break;

        // Car Settings sections & controls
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
        case HmiTouchCommand::SelectHeadlampOff:
            InOutConfiguration.HeadlampMode = ExteriorHeadlampMode::Off;
            break;
        case HmiTouchCommand::SelectHeadlampLow:
            InOutConfiguration.HeadlampMode = ExteriorHeadlampMode::LowBeam;
            break;
        case HmiTouchCommand::SelectHeadlampMatrix:
            InOutConfiguration.HeadlampMode = ExteriorHeadlampMode::MatrixAuto;
            break;
        case HmiTouchCommand::SelectHeadlampLaser:
            InOutConfiguration.HeadlampMode = ExteriorHeadlampMode::LaserHigh;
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
        case HmiTouchCommand::SuspensionSoften:
            InOutConfiguration.SuspensionStiffness01 = std::max(0.10f, InOutConfiguration.SuspensionStiffness01 - 0.12f);
            break;
        case HmiTouchCommand::SuspensionStiffen:
            InOutConfiguration.SuspensionStiffness01 = std::min(1.00f, InOutConfiguration.SuspensionStiffness01 + 0.12f);
            break;
        case HmiTouchCommand::ToggleAntiRollBar:
            InOutConfiguration.AntiRollFirmActive = !InOutConfiguration.AntiRollFirmActive;
            break;

        case HmiTouchCommand::SelectSeatingSport:
            InOutConfiguration.SeatingPreset       = CabinSeatingPreset::DriverSport;
            InOutConfiguration.SeatReclineDegrees  = 18.0f;
            InOutConfiguration.SeatSlideNormalized = 0.45f;
            break;
        case HmiTouchCommand::SelectSeatingLounge:
            InOutConfiguration.SeatingPreset       = CabinSeatingPreset::ExecutiveLounge;
            InOutConfiguration.SeatReclineDegrees  = 42.0f;
            InOutConfiguration.SeatSlideNormalized = 0.82f;
            InOutConfiguration.SeatMassageMode     = 1u;
            break;
        case HmiTouchCommand::SelectSeatingCargo:
            InOutConfiguration.SeatingPreset       = CabinSeatingPreset::CargoFlatFold;
            InOutConfiguration.SeatReclineDegrees  = 20.0f;
            InOutConfiguration.SeatSlideNormalized = 0.40f;
            break;
        case HmiTouchCommand::SelectSeatingCamp:
            InOutConfiguration.SeatingPreset       = CabinSeatingPreset::CampRelax;
            InOutConfiguration.SeatReclineDegrees  = 46.0f;
            InOutConfiguration.SeatSlideNormalized = 0.90f;
            break;
        case HmiTouchCommand::SeatReclineDecrease:
            InOutConfiguration.SeatReclineDegrees = std::max(14.0f, InOutConfiguration.SeatReclineDegrees - 4.0f);
            break;
        case HmiTouchCommand::SeatReclineIncrease:
            InOutConfiguration.SeatReclineDegrees = std::min(46.0f, InOutConfiguration.SeatReclineDegrees + 4.0f);
            break;
        case HmiTouchCommand::SeatSlideForward:
            InOutConfiguration.SeatSlideNormalized = std::max(0.0f, InOutConfiguration.SeatSlideNormalized - 0.10f);
            break;
        case HmiTouchCommand::SeatSlideRearward:
            InOutConfiguration.SeatSlideNormalized = std::min(1.0f, InOutConfiguration.SeatSlideNormalized + 0.10f);
            break;
        case HmiTouchCommand::CycleSeatMassageMode:
            InOutConfiguration.SeatMassageMode = static_cast<uint8_t>((InOutConfiguration.SeatMassageMode + 1u) % 3u);
            break;

        // Discover Feed
        case HmiTouchCommand::FeedPreviousStory:
            InOutConfiguration.FeedArticleIndex = static_cast<uint8_t>((InOutConfiguration.FeedArticleIndex + 3u) % 4u);
            break;
        case HmiTouchCommand::FeedNextStory:
            InOutConfiguration.FeedArticleIndex = static_cast<uint8_t>((InOutConfiguration.FeedArticleIndex + 1u) % 4u);
            break;
        case HmiTouchCommand::FeedSelectStory0:
        case HmiTouchCommand::FeedSelectStory1:
        case HmiTouchCommand::FeedSelectStory2:
        case HmiTouchCommand::FeedSelectStory3:
            InOutConfiguration.FeedArticleIndex = static_cast<uint8_t>(
                static_cast<uint8_t>(Command) - static_cast<uint8_t>(HmiTouchCommand::FeedSelectStory0));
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

        // Play Store
        case HmiTouchCommand::MarketFilterAll:
            InOutConfiguration.MarketCategoryIndex = 0u;
            break;
        case HmiTouchCommand::MarketFilterDriving:
            InOutConfiguration.MarketCategoryIndex = 1u;
            break;
        case HmiTouchCommand::MarketFilterMedia:
            InOutConfiguration.MarketCategoryIndex = 2u;
            break;
        case HmiTouchCommand::MarketTriggerSlot0:
        case HmiTouchCommand::MarketTriggerSlot1:
        case HmiTouchCommand::MarketTriggerSlot2:
        case HmiTouchCommand::MarketTriggerSlot3:
        case HmiTouchCommand::MarketTriggerSlot4:
        case HmiTouchCommand::MarketTriggerSlot5:
        {
            const uint8_t Slot = static_cast<uint8_t>(
                static_cast<uint8_t>(Command) - static_cast<uint8_t>(HmiTouchCommand::MarketTriggerSlot0));
            const uint8_t Bit = static_cast<uint8_t>(1u << Slot);
            if ((InOutConfiguration.MarketInstalledMask & Bit) != 0u)
            {
                if (Slot == 0u)      InOutConfiguration.ActivePage = HmiPageCategory::VehicleDynamics;
                else if (Slot == 1u) InOutConfiguration.ActivePage = HmiPageCategory::MediaAcoustics;
                else if (Slot == 2u) InOutConfiguration.ActivePage = HmiPageCategory::CabinClimate;
                else                 InOutConfiguration.MarketInstalledMask &= static_cast<uint8_t>(~Bit);
            }
            else if (InOutConfiguration.MarketDownloadingSlot < 0)
            {
                InOutConfiguration.MarketDownloadingSlot    = static_cast<int8_t>(Slot);
                InOutConfiguration.MarketDownloadProgress01 = 0.08f;
            }
            break;
        }

        // Game Center
        case HmiTouchCommand::ArcadeSteerLeft:
            if (!InOutConfiguration.ArcadeRoundOver)
            {
                InOutConfiguration.ArcadePlayerLane = static_cast<int8_t>(std::max<int>(0, InOutConfiguration.ArcadePlayerLane - 1));
            }
            break;
        case HmiTouchCommand::ArcadeSteerRight:
            if (!InOutConfiguration.ArcadeRoundOver)
            {
                InOutConfiguration.ArcadePlayerLane = static_cast<int8_t>(std::min<int>(2, InOutConfiguration.ArcadePlayerLane + 1));
            }
            break;
        case HmiTouchCommand::ArcadeSelectLane0:
        case HmiTouchCommand::ArcadeSelectLane1:
        case HmiTouchCommand::ArcadeSelectLane2:
            if (!InOutConfiguration.ArcadeRoundOver)
            {
                InOutConfiguration.ArcadePlayerLane = static_cast<int8_t>(
                    static_cast<uint8_t>(Command) - static_cast<uint8_t>(HmiTouchCommand::ArcadeSelectLane0));
            }
            break;
        case HmiTouchCommand::ArcadeTriggerBoost:
            if (!InOutConfiguration.ArcadeRoundOver && InOutConfiguration.ArcadeBoostRemainingSec <= 0.05f)
            {
                InOutConfiguration.ArcadeBoostRemainingSec = 2.4f;
            }
            break;
        case HmiTouchCommand::ArcadePlayAgain:
            InOutConfiguration.ArcadeRoundOver          = false;
            InOutConfiguration.ArcadeScorePoints        = 0u;
            InOutConfiguration.ArcadeShieldCount        = 3u;
            InOutConfiguration.ArcadePlayerLane         = 1;
            InOutConfiguration.ArcadeTrafficProgress01  = { 0.08f, 0.44f, 0.76f };
            InOutConfiguration.ArcadeTrafficLane        = { 0u, 2u, 0u };
            InOutConfiguration.ArcadeBonusOrbProgress01 = 0.28f;
            InOutConfiguration.ArcadeBonusOrbLane       = 1u;
            InOutConfiguration.ArcadeBoostRemainingSec  = 0.0f;
            InOutConfiguration.ArcadeHitCooldownSec     = 0.0f;
            break;

        // Themes & Files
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
            InOutConfiguration.RadioFrequencyMhz = std::max(88.1f, InOutConfiguration.RadioFrequencyMhz - 0.4f);
            break;
        case HmiTouchCommand::RadioStepStationUp:
            InOutConfiguration.RadioFrequencyMhz = std::min(107.9f, InOutConfiguration.RadioFrequencyMhz + 0.4f);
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
