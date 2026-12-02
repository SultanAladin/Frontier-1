/*============================================================================================================================================
                                                CENTERCONSOLEHMIENCODER.JS
============================================================================================================================================*/
// 🧩 Full-bleed Android 14 / Material You Tablet OS & Application Suite Encoder for Surface 3 (1280x720)
//    1:1 WebGL2 mirror of Engine/Components/Instrumentation/CenterConsoleHmiEncoder.{h,cpp}

import { GaugeComponents, SpringDamperSolver } from "../Runtime/ModularGaugeComponents.js";
import { ApplicationIconMotif, GraphicalInterfaceWidgets } from "../Runtime/GraphicalInterfaceWidgets.js";

const kPi = Math.PI;

export const HmiPageId = Object.freeze({
    RouteNavigation:      0,
    VehicleDynamics:      1,
    CabinClimate:         2,
    CameraTelemetry:      3,
    MediaAcoustics:       4,
    AppLauncherHome:      5,
    VehicleCustomizerApp: 6,
    EditorialFeedApp:     7,
    ApplicationMarketApp: 8,
    ArcadeRacerApp:       9,
    AppearanceThemeApp:   10,
    ThemeStudioApp:       10, // Alias for UI compatibility
    TelemetryStorageApp:  11,
    RecentAppsOverview:   12,
});

export const HmiCommand = Object.freeze({
    None:                       0,
    SelectPageNavigation:       1,
    SelectPageDynamics:         2,
    SelectPageClimate:          3,
    SelectPageCamera:           4,
    SelectPageMedia:            5,
    SelectDriveComfort:         6,
    SelectProfileComfort:       6,
    SelectDriveSport:           7,
    SelectProfileSport:         7,
    SelectDriveTrack:           8,
    SelectProfileTrack:         8,
    SelectDriveDrift:           9,
    SelectProfileDrift:         9,
    CycleClusterTheme:          10,
    ToggleStabilityEsc:         11,
    ToggleTractionTcs:          12,
    ToggleAeroWing:             13,
    ToggleWindshieldHud:        14,
    DriverTempUp:               15,
    DriverTempDown:             16,
    PassengerTempUp:            17,
    PassengerTempDown:          18,
    FanSpeedStep:               19,
    FanSpeedCycle:              19,
    ToggleSeatHeatLeft:         20,
    ToggleSeatHeatRight:        21,
    MediaPlayPause:             22,
    MediaNextTrack:             23,
    NavigationZoomIn:           24,
    NavigationZoomOut:          25,
    SoundstagePadTouch:         26,
    OpenAppLauncherGrid:        27,
    AndroidNavigateBack:        28,
    OpenRecentAppsOverview:     29,
    LaunchCarCustomizerApp:     30,
    LaunchEditorialFeedApp:     31,
    LaunchApplicationMarket:    32,
    LaunchAppMarketStore:       32,
    LaunchArcadeGameApp:        33,
    LaunchAppearanceApp:        34,
    LaunchThemeStudioApp:       34,
    LaunchStorageFilesApp:      35,
    SelectCustomizerLighting:   36,
    SelectCustomizerSuspension: 37,
    SelectCustomizerSeating:    38,
    CycleHeadlampMode:          39,
    SelectHeadlampOff:          40,
    SelectHeadlampLow:          41,
    SelectHeadlampMatrix:       42,
    SelectHeadlampLaser:        43,
    ToggleDaytimeSignature:     44,
    ToggleWelcomeCarpet:        45,
    SelectAmbientSwatch0:       46,
    SelectAmbientSwatch1:       47,
    SelectAmbientSwatch2:       48,
    SelectAmbientSwatch3:       49,
    SelectAmbientSwatch4:       50,
    SelectRideHeightLow:        51,
    SelectRideHeightNormal:     52,
    SelectRideHeightLift:       53,
    SuspensionSoften:           54,
    SuspensionStiffen:          55,
    ToggleAntiRollBar:          56,
    SelectSeatingSport:         57,
    SelectSeatingLounge:        58,
    SelectSeatingCargo:         59,
    SelectSeatingCamp:          60,
    SeatReclineDecrease:        61,
    SeatReclineIncrease:        62,
    SeatSlideForward:           63,
    SeatSlideRearward:          64,
    CycleSeatMassageMode:       65,
    FeedPreviousStory:          66,
    FeedNextStory:              67,
    FeedSelectStory0:           68,
    FeedSelectStory1:           69,
    FeedSelectStory2:           70,
    FeedSelectStory3:           71,
    FeedToggleLike:             72,
    FeedToggleBookmark:         73,
    FeedToggleReader:           74,
    MarketFilterAll:            75,
    MarketFilterDriving:        76,
    MarketFilterMedia:          77,
    MarketTriggerSlot0:         78,
    MarketTriggerSlot1:         79,
    MarketTriggerSlot2:         80,
    MarketTriggerSlot3:         81,
    MarketTriggerSlot4:         82,
    MarketTriggerSlot5:         83,
    ArcadeSteerLeft:            84,
    ArcadeSteerRight:           85,
    ArcadeSelectLane0:          86,
    ArcadeSelectLane1:          87,
    ArcadeSelectLane2:          88,
    ArcadeTriggerBoost:         89,
    ArcadePlayAgain:            90,
    ThemeSelectCluster0:        91,
    ThemeSelectCluster1:        92,
    ThemeSelectCluster2:        93,
    ThemeSelectCluster3:        94,
    ThemeSelectCluster4:        95,
    ThemeCycleDashWidgets:      96,
    RadioStepStationDown:       97,
    RadioStepStationUp:         98,
    StorageSelectSlot0:         99,
    StorageSelectSlot1:         100,
    StorageSelectSlot2:         101,
    StorageSelectSlot3:         102,
    StorageSelectSlot4:         103,
    CameraSourceFront:          104,
    CameraSourceRear:           105,
    CameraSourceBirdsEye:       106,
    // Interactive continuous slider scrubbing zones (WebGL2 pointer enhancement)
    SliderDamperScrub:          107,
    SliderSeatReclineScrub:     108,
    SliderSeatSlideScrub:       109,
    SliderMediaProgressScrub:   110,
    OpenAndroidHomeScreen:      111,
    OpenAllAppsDrawer:          112,
});

const kEditorialArticles = [
    {
        categoryTag:    "Powertrain",
        readTimeTag:    "4 min read  |  Nov 30",
        headlineText:   "Inside the 800V Silicon-Carbide Twin Inverter",
        shortListTitle: "800V Silicon-Carbide Inverter",
        summaryLine0:   "Dual-sided sintered silver cooling cuts switching losses by 38%",
        summaryLine1:   "under track load while enabling 350 kW peak DC fast charging.",
        summaryLine2:   "Torque vectoring updates every 1.2 ms across all four wheels.",
        extendedLine0:  "Hairpin copper stators and oil-immersed rotor sleeves sustain peak",
        extendedLine1:  "thermal output across twelve consecutive grand-prix laps without",
        extendedLine2:  "derating cabin climate capacity or regenerative braking.",
        baseLikeCount:  248,
    },
    {
        categoryTag:    "Aerodynamics",
        readTimeTag:    "5 min read  |  Nov 30",
        headlineText:   "Active Ground-Effect Diffuser & Venturi Tunnels",
        shortListTitle: "Active Venturi Ground-Effect",
        summaryLine0:   "Underbody strakes pair with a twin-actuator wing to balance 420 kg",
        summaryLine1:   "of downforce without penalizing highway grand-touring efficiency.",
        summaryLine2:   "In cruise mode, motorized gill louvers seal flush in 180 ms.",
        extendedLine0:  "Under threshold braking above 140 km/h, the rear wing pitches to",
        extendedLine1:  "34 degrees as an airbrake that shifts aero balance four percent",
        extendedLine2:  "rearward to stabilize high-speed corner entry.",
        baseLikeCount:  319,
    },
    {
        categoryTag:    "Acoustics",
        readTimeTag:    "3 min read  |  Nov 29",
        headlineText:   "Spatial 24-Channel Beryllium Cabin Soundstage",
        shortListTitle: "24-Channel Beryllium Audio",
        summaryLine0:   "Headrest near-field transducers isolate navigation prompts solely",
        summaryLine1:   "to the driver seat while passengers enjoy 24-bit studio masters.",
        summaryLine2:   "Road accelerometers cancel tyre cavity noise by 18 dB on tarmac.",
        extendedLine0:  "Wavefront synthesis reconstructs concert hall reflections matched",
        extendedLine1:  "to the exact seating recline angle chosen in Car Settings.",
        extendedLine2:  "Zero phase smear is maintained across all cabin seats.",
        baseLikeCount:  194,
    },
    {
        categoryTag:    "Graphics",
        readTimeTag:    "6 min read  |  Nov 28",
        headlineText:   "Zero-Readback GPU Slang Cockpit Rendering",
        shortListTitle: "GPU Slang Cockpit Renderer",
        summaryLine0:   "Every dial, Material surface, Bezier route, and TrueType glyph draws",
        summaryLine1:   "from a compact 96-byte instanced SDF stream in under 20 microseconds.",
        summaryLine2:   "Analytic anti-aliasing keeps typography sharp at any viewing angle.",
        extendedLine0:  "All four cockpit displays share one unified C++20 and Slang pipeline,",
        extendedLine1:  "eliminating off-screen texture bloat while keeping instant touch",
        extendedLine2:  "response across 3D cockpit and HiDPI tablet views.",
        baseLikeCount:  412,
    },
];

const kMarketPackages = [
    { titleText: "Track Chrono Pro",     developerText: "Frontier Motorsport", ratingSizeText: "4.9     |  48 MB", categoryGroup: 1, iconMotif: ApplicationIconMotif.ChronoGauge },
    { titleText: "Tidal Lossless HiFi",  developerText: "TIDAL Audio",         ratingSizeText: "4.8     |  64 MB", categoryGroup: 2, iconMotif: ApplicationIconMotif.HeadphoneAudio },
    { titleText: "Alpine Weather Radar", developerText: "MeteoSwiss Labs",     ratingSizeText: "4.7     |  39 MB", categoryGroup: 1, iconMotif: ApplicationIconMotif.WeatherSunCloud },
    { titleText: "Cinema Lounge HDR",    developerText: "Dolby Cabin Media",   ratingSizeText: "4.9     |  92 MB", categoryGroup: 2, iconMotif: ApplicationIconMotif.VideoCinema },
    { titleText: "PlugShare Route EV",   developerText: "Recargo Network",     ratingSizeText: "4.8     |  51 MB", categoryGroup: 1, iconMotif: ApplicationIconMotif.ChargingBolt },
    { titleText: "V2X Hazard Shield",    developerText: "Autotalks Safety",    ratingSizeText: "4.9     |  34 MB", categoryGroup: 1, iconMotif: ApplicationIconMotif.RadarShield },
];

const kAudioPlaylist = [
    { title: "Midnight City",    artist: "M83",              codec: "Lossless" },
    { title: "Nightcall",        artist: "Kavinsky",         codec: "24-bit FLAC" },
    { title: "Veridis Quo",      artist: "Daft Punk",        codec: "Dolby Atmos" },
    { title: "Genesis",          artist: "Justice",          codec: "Hi-Res PCM" },
];

function nextLcgSeed(seed)
{
    return (Math.imul(seed >>> 0, 1664525) + 1013904223) >>> 0;
}

function appendRowSettingContainer(buf, typeface, cx, cy, widthPx, heightPx, titleText, subtitleText)
{
    GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
        centerX: cx, centerY: cy, widthPx, heightPx,
        cornerRadiusPx: 20.0,
        primaryTint: [0.105, 0.125, 0.172, 0.96],
        secondaryTint: [0.090, 0.108, 0.148, 0.96],
        elevatedShadow: false,
    });

    const leftTextX = cx - 0.5 * widthPx + 24.0;
    if (subtitleText)
    {
        GaugeComponents.appendText(buf, typeface, titleText, leftTextX, cy - 10.0, 15.0, [0.95, 0.97, 1.00, 1.0], "left", 0.2);
        GaugeComponents.appendText(buf, typeface, subtitleText, leftTextX, cy + 13.0, 12.0, [0.60, 0.68, 0.80, 0.92], "left", 0.15);
    }
    else
    {
        GaugeComponents.appendText(buf, typeface, titleText, leftTextX, cy, 15.0, [0.95, 0.97, 1.00, 1.0], "left", 0.2);
    }
}

function navigateToPage(config, nextPage)
{
    if (!Array.isArray(config.navigationBackStack))
        config.navigationBackStack = [];
    if (nextPage !== HmiPageId.AppLauncherHome)
        config.launcherAllAppsOpen = false;
    if (config.activePage !== nextPage)
    {
        if (nextPage === HmiPageId.AppLauncherHome)
        {
            config.navigationBackStack.length = 0;
        }
        else if (config.activePage !== HmiPageId.RecentAppsOverview)
        {
            config.navigationBackStack.push(config.activePage);
            if (config.navigationBackStack.length > 12)
                config.navigationBackStack.shift();
        }
        config.activePage = nextPage;
    }
}

export class CenterConsoleHmiEncoder
{
    static WidthPx          = 1280;
    static HeightPx         = 720;
    static WaveformSamples  = 64;
    static WaveformChannels = 4;

    constructor()
    {
        this.waveformRgba8 = new Uint8Array(64 * 4 * 4);
        for (let i = 0; i < 64 * 4; i++)
        {
            this.waveformRgba8[i * 4]     = 128;
            this.waveformRgba8[i * 4 + 1] = 128;
            this.waveformRgba8[i * 4 + 2] = 128;
            this.waveformRgba8[i * 4 + 3] = 255;
        }
        this.sampleAccumSec   = 0.0;
        this.hitRegions       = [];
        this.arcadeLaneSpring = new SpringDamperSolver(26.0, 0.88, 1.0);
    }

    static ensureAppConfigDefaults(config)
    {
        if (config.clusterTheme === undefined)               config.clusterTheme = 2;
        if (config.activePage === undefined)                 config.activePage = HmiPageId.AppLauncherHome;
        if (config.driveProfile === undefined)               config.driveProfile = 1;
        if (config.widgetLayout === undefined)               config.widgetLayout = 2;
        if (config.driverCabinCelsius === undefined)         config.driverCabinCelsius = 20.5;
        if (config.passengerCabinCelsius === undefined)      config.passengerCabinCelsius = 21.5;
        if (config.blowerFanLevel === undefined)             config.blowerFanLevel = 3;
        if (config.driverSeatHeatLevel === undefined)        config.driverSeatHeatLevel = 1;
        if (config.passengerSeatHeatLevel === undefined)     config.passengerSeatHeatLevel = 0;
        if (config.windshieldHudEnabled === undefined)       config.windshieldHudEnabled = true;
        if (config.stabilityControlEnabled === undefined)    config.stabilityControlEnabled = true;
        if (config.tractionControlEnabled === undefined)     config.tractionControlEnabled = true;
        if (config.activeAeroEnabled === undefined)          config.activeAeroEnabled = true;
        if (config.mediaPlaying === undefined)               config.mediaPlaying = true;
        if (config.mediaTrackIndex === undefined)            config.mediaTrackIndex = 0;
        if (config.mediaTrackProgress01 === undefined)       config.mediaTrackProgress01 = 0.38;
        if (config.cabinBalanceX === undefined)              config.cabinBalanceX = 0.0;
        if (config.cabinFadeY === undefined)                 config.cabinFadeY = -0.08;
        if (config.navigationZoom === undefined)             config.navigationZoom = 1.0;
        if (config.cameraSource === undefined)               config.cameraSource = 1;
        if (config.hoveredCommand === undefined)             config.hoveredCommand = HmiCommand.None;
        if (config.launcherAllAppsOpen === undefined)        config.launcherAllAppsOpen = false;
        if (config.vehicleStudioYawRad === undefined)        config.vehicleStudioYawRad = 0.0;
        if (config.vehicleStudioPitchRad === undefined)      config.vehicleStudioPitchRad = 0.0;

        if (config.customizerSection === undefined)          config.customizerSection = 0; // 0=Lights, 1=Suspension, 2=Seating
        if (config.headlampMode === undefined)               config.headlampMode = 2;      // 0=Off, 1=Low, 2=Matrix, 3=Laser
        if (config.daytimeSignatureAmber === undefined)      config.daytimeSignatureAmber = false;
        if (config.welcomeLightCarpetActive === undefined)   config.welcomeLightCarpetActive = true;
        if (config.cabinAmbientColorIndex === undefined)     config.cabinAmbientColorIndex = 0;
        if (config.rideHeightPreset === undefined)           config.rideHeightPreset = 1;  // 0=-20mm, 1=0mm, 2=+30mm
        if (config.suspensionStiffness01 === undefined)      config.suspensionStiffness01 = 0.62;
        if (config.antiRollFirmActive === undefined)         config.antiRollFirmActive = true;
        if (config.seatingPreset === undefined)              config.seatingPreset = 0;     // 0=Sport, 1=Lounge, 2=Cargo, 3=Camp
        if (config.seatReclineDegrees === undefined)         config.seatReclineDegrees = 22.0;
        if (config.seatSlideNormalized === undefined)        config.seatSlideNormalized = 0.50;
        if (config.seatMassageMode === undefined)            config.seatMassageMode = 1;
        if (config.feedArticleIndex === undefined)           config.feedArticleIndex = 0;
        if (config.feedReaderExpanded === undefined)         config.feedReaderExpanded = false;
        if (config.feedLikedMask === undefined)              config.feedLikedMask = 0x02;
        if (config.feedSavedMask === undefined)              config.feedSavedMask = 0x01;
        if (config.marketCategoryIndex === undefined)        config.marketCategoryIndex = 0;
        if (config.marketInstalledMask === undefined)        config.marketInstalledMask = 0x05;
        if (config.marketDownloadingSlot === undefined)      config.marketDownloadingSlot = -1;
        if (config.marketDownloadProgress01 === undefined)   config.marketDownloadProgress01 = 0.0;
        if (config.arcadePlayerLane === undefined)           config.arcadePlayerLane = 1;
        if (config.arcadeShieldCount === undefined)          config.arcadeShieldCount = 3;
        if (config.arcadeRoundOver === undefined)            config.arcadeRoundOver = false;
        if (config.arcadeScorePoints === undefined)          config.arcadeScorePoints = 0;
        if (config.arcadeHighScorePoints === undefined)      config.arcadeHighScorePoints = 1280;
        if (config.arcadeRoadScrollPhase === undefined)      config.arcadeRoadScrollPhase = 0.0;
        if (config.arcadeBoostRemainingSec === undefined)    config.arcadeBoostRemainingSec = 0.0;
        if (config.arcadeRandomSeed === undefined)           config.arcadeRandomSeed = 0xA341316C;
        if (!Array.isArray(config.arcadeObstacleLane))       config.arcadeObstacleLane = [0, 2, 1];
        if (!Array.isArray(config.arcadeObstacleProgress))   config.arcadeObstacleProgress = [0.12, 0.46, 0.78];
        if (config.arcadeEnergyOrbLane === undefined)        config.arcadeEnergyOrbLane = 1;
        if (config.arcadeEnergyOrbProgress === undefined)    config.arcadeEnergyOrbProgress = 0.62;
        if (config.radioFrequencyMhz === undefined)          config.radioFrequencyMhz = 98.4;
        if (config.storageSelectedIndex === undefined)       config.storageSelectedIndex = 0;
        if (!Array.isArray(config.navigationBackStack))      config.navigationBackStack = [];
    }

    advanceWaveformSamples(reading)
    {
        const dt = reading.deltaSeconds ?? (1.0 / 60.0);
        this.sampleAccumSec += dt;
        if (this.sampleAccumSec < (1.0 / 30.0)) return false;
        this.sampleAccumSec = 0.0;

        for (let row = 0; row < 4; row++)
        {
            for (let x = 0; x < 63; x++)
            {
                const dst = (row * 64 + x) * 4;
                const src = (row * 64 + x + 1) * 4;
                this.waveformRgba8[dst]     = this.waveformRgba8[src];
                this.waveformRgba8[dst + 1] = this.waveformRgba8[src + 1];
                this.waveformRgba8[dst + 2] = this.waveformRgba8[src + 2];
                this.waveformRgba8[dst + 3] = 255;
            }
        }

        const ch = [
            Math.max(0, Math.min(1, (reading.speedKph ?? 0.0) / 300.0)),
            Math.max(0, Math.min(1, reading.throttle01 ?? 0.0)),
            Math.max(0, Math.min(1, 0.5 + 0.35 * (reading.lateralG ?? 0.0))),
            Math.max(0, Math.min(1, 0.5 + 0.35 * (reading.longitudinalG ?? 0.0))),
        ];
        for (let row = 0; row < 4; row++)
        {
            const q = Math.round(ch[row] * 255.0);
            const dst = (row * 64 + 63) * 4;
            this.waveformRgba8[dst]     = q;
            this.waveformRgba8[dst + 1] = q;
            this.waveformRgba8[dst + 2] = q;
            this.waveformRgba8[dst + 3] = 255;
        }
        return true;
    }

    resolveTouch(normU, normV)
    {
        const px = Math.max(0.0, Math.min(1280.0, normU * 1280.0));
        const py = Math.max(0.0, Math.min(720.0, normV * 720.0));
        for (let i = this.hitRegions.length - 1; i >= 0; i--)
        {
            const r = this.hitRegions[i];
            if (px >= r.minX && px <= r.maxX && py >= r.minY && py <= r.maxY)
            {
                const localU = Math.max(0.0, Math.min(1.0, (px - r.minX) / Math.max(1.0, r.maxX - r.minX)));
                const localV = Math.max(0.0, Math.min(1.0, (py - r.minY) / Math.max(1.0, r.maxY - r.minY)));
                return { command: r.command, u: normU, v: normV, px, py, localU, localV };
            }
        }
        return { command: HmiCommand.None, u: normU, v: normV, px, py, localU: 0.5, localV: 0.5 };
    }

    static advanceApplicationTimeline(dt, config)
    {
        this.ensureAppConfigDefaults(config);
        const clampedDt = Math.max(0.0, Math.min(0.1, dt));

        if (config.mediaPlaying)
        {
            config.mediaTrackProgress01 += clampedDt * 0.012;
            if (config.mediaTrackProgress01 > 1.0)
            {
                config.mediaTrackProgress01 -= 1.0;
                config.mediaTrackIndex = (config.mediaTrackIndex + 1) % kAudioPlaylist.length;
            }
        }

        if (config.marketDownloadingSlot >= 0 && config.marketDownloadingSlot < 6)
        {
            config.marketDownloadProgress01 += clampedDt * 1.15;
            if (config.marketDownloadProgress01 >= 1.0)
            {
                config.marketInstalledMask |= (1 << config.marketDownloadingSlot);
                config.marketDownloadingSlot    = -1;
                config.marketDownloadProgress01 = 0.0;
            }
        }

        if (config.activePage === HmiPageId.ArcadeRacerApp && !config.arcadeRoundOver)
        {
            const boostActive = config.arcadeBoostRemainingSec > 0.0;
            if (boostActive)
                config.arcadeBoostRemainingSec = Math.max(0.0, config.arcadeBoostRemainingSec - clampedDt);

            const speedUnits = boostActive ? 0.92 : 0.56;
            config.arcadeRoadScrollPhase = (config.arcadeRoadScrollPhase + clampedDt * speedUnits * 2.8) % 1.0;
            config.arcadeScorePoints += Math.max(1, Math.round(clampedDt * (boostActive ? 190.0 : 95.0)));
            if (config.arcadeScorePoints > config.arcadeHighScorePoints)
                config.arcadeHighScorePoints = config.arcadeScorePoints;

            for (let i = 0; i < 3; i++)
            {
                config.arcadeObstacleProgress[i] += clampedDt * speedUnits;
                if (config.arcadeObstacleProgress[i] >= 0.84 && config.arcadeObstacleProgress[i] <= 0.95)
                {
                    if (config.arcadeObstacleLane[i] === config.arcadePlayerLane)
                    {
                        config.arcadeObstacleProgress[i] = 1.22;
                        if (!boostActive)
                        {
                            if (config.arcadeShieldCount > 0) config.arcadeShieldCount -= 1;
                            if (config.arcadeShieldCount === 0) config.arcadeRoundOver = true;
                        }
                    }
                }
                if (config.arcadeObstacleProgress[i] > 1.12)
                {
                    config.arcadeObstacleProgress[i] -= 1.18;
                    config.arcadeRandomSeed = nextLcgSeed(config.arcadeRandomSeed);
                    config.arcadeObstacleLane[i] = (config.arcadeRandomSeed >>> 16) % 3;
                }
            }

            config.arcadeEnergyOrbProgress += clampedDt * speedUnits * 0.90;
            if (config.arcadeEnergyOrbProgress >= 0.82 && config.arcadeEnergyOrbProgress <= 0.96 &&
                config.arcadeEnergyOrbLane === config.arcadePlayerLane)
            {
                config.arcadeScorePoints += 150;
                if (config.arcadeScorePoints > config.arcadeHighScorePoints)
                    config.arcadeHighScorePoints = config.arcadeScorePoints;
                config.arcadeEnergyOrbProgress = 1.25;
            }
            if (config.arcadeEnergyOrbProgress > 1.15)
            {
                config.arcadeEnergyOrbProgress = -0.10;
                config.arcadeRandomSeed = nextLcgSeed(config.arcadeRandomSeed);
                config.arcadeEnergyOrbLane = (config.arcadeRandomSeed >>> 18) % 3;
            }
        }
    }

    static applyTouchResult(hitOrCommand, config)
    {
        this.ensureAppConfigDefaults(config);
        const cmd    = (typeof hitOrCommand === "number") ? hitOrCommand : (hitOrCommand?.command ?? HmiCommand.None);
        const localU = (typeof hitOrCommand === "object" && hitOrCommand !== null) ? (hitOrCommand.localU ?? 0.5) : 0.5;
        const localV = (typeof hitOrCommand === "object" && hitOrCommand !== null) ? (hitOrCommand.localV ?? 0.5) : 0.5;

        const triggerMarketSlot = slot => {
            const bit = 1 << slot;
            if ((config.marketInstalledMask & bit) !== 0)
            {
                const targets = [
                    HmiPageId.VehicleDynamics,
                    HmiPageId.MediaAcoustics,
                    HmiPageId.CabinClimate,
                    HmiPageId.MediaAcoustics,
                    HmiPageId.RouteNavigation,
                    HmiPageId.CameraTelemetry,
                ];
                navigateToPage(config, targets[slot % 6]);
            }
            else if (config.marketDownloadingSlot === slot)
            {
                config.marketDownloadingSlot    = -1;
                config.marketDownloadProgress01 = 0.0;
            }
            else
            {
                config.marketDownloadingSlot    = slot;
                config.marketDownloadProgress01 = 0.06;
            }
        };

        switch (cmd)
        {
            case HmiCommand.OpenAppLauncherGrid:
            case HmiCommand.OpenAndroidHomeScreen:
                config.launcherAllAppsOpen = false;
                navigateToPage(config, HmiPageId.AppLauncherHome);
                break;
            case HmiCommand.OpenAllAppsDrawer:
                config.launcherAllAppsOpen = true;
                navigateToPage(config, HmiPageId.AppLauncherHome);
                break;
            case HmiCommand.OpenRecentAppsOverview:   navigateToPage(config, HmiPageId.RecentAppsOverview); break;
            case HmiCommand.AndroidNavigateBack:
                if (config.activePage === HmiPageId.AppLauncherHome && config.launcherAllAppsOpen)
                {
                    config.launcherAllAppsOpen = false;
                }
                else if (Array.isArray(config.navigationBackStack) && config.navigationBackStack.length > 0)
                {
                    config.activePage = config.navigationBackStack.pop();
                }
                else
                {
                    config.activePage          = HmiPageId.AppLauncherHome;
                    config.launcherAllAppsOpen = false;
                }
                break;

            case HmiCommand.SelectPageNavigation:     navigateToPage(config, HmiPageId.RouteNavigation); break;
            case HmiCommand.SelectPageDynamics:       navigateToPage(config, HmiPageId.VehicleDynamics); break;
            case HmiCommand.SelectPageClimate:        navigateToPage(config, HmiPageId.CabinClimate); break;
            case HmiCommand.SelectPageCamera:         navigateToPage(config, HmiPageId.CameraTelemetry); break;
            case HmiCommand.SelectPageMedia:          navigateToPage(config, HmiPageId.MediaAcoustics); break;
            case HmiCommand.LaunchCarCustomizerApp:   navigateToPage(config, HmiPageId.VehicleCustomizerApp); break;
            case HmiCommand.LaunchEditorialFeedApp:   navigateToPage(config, HmiPageId.EditorialFeedApp); break;
            case HmiCommand.LaunchApplicationMarket:  navigateToPage(config, HmiPageId.ApplicationMarketApp); break;
            case HmiCommand.LaunchArcadeGameApp:      navigateToPage(config, HmiPageId.ArcadeRacerApp); break;
            case HmiCommand.LaunchAppearanceApp:      navigateToPage(config, HmiPageId.AppearanceThemeApp); break;
            case HmiCommand.LaunchStorageFilesApp:    navigateToPage(config, HmiPageId.TelemetryStorageApp); break;

            case HmiCommand.SelectDriveComfort:       config.driveProfile = 0; break;
            case HmiCommand.SelectDriveSport:         config.driveProfile = 1; break;
            case HmiCommand.SelectDriveTrack:         config.driveProfile = 2; break;
            case HmiCommand.SelectDriveDrift:         config.driveProfile = 3; break;

            case HmiCommand.CycleClusterTheme:        config.clusterTheme = (config.clusterTheme + 1) % 5; break;
            case HmiCommand.ToggleStabilityEsc:       config.stabilityControlEnabled = !config.stabilityControlEnabled; break;
            case HmiCommand.ToggleTractionTcs:        config.tractionControlEnabled  = !config.tractionControlEnabled; break;
            case HmiCommand.ToggleAeroWing:           config.activeAeroEnabled       = !config.activeAeroEnabled; break;
            case HmiCommand.ToggleWindshieldHud:      config.windshieldHudEnabled    = !config.windshieldHudEnabled; break;

            case HmiCommand.DriverTempUp:             config.driverCabinCelsius    = Math.min(28.0, config.driverCabinCelsius + 0.5); break;
            case HmiCommand.DriverTempDown:           config.driverCabinCelsius    = Math.max(16.0, config.driverCabinCelsius - 0.5); break;
            case HmiCommand.PassengerTempUp:          config.passengerCabinCelsius = Math.min(28.0, config.passengerCabinCelsius + 0.5); break;
            case HmiCommand.PassengerTempDown:        config.passengerCabinCelsius = Math.max(16.0, config.passengerCabinCelsius - 0.5); break;
            case HmiCommand.FanSpeedStep:             config.blowerFanLevel        = (config.blowerFanLevel + 1) % 8; break;
            case HmiCommand.ToggleSeatHeatLeft:       config.driverSeatHeatLevel    = (config.driverSeatHeatLevel + 1) % 4; break;
            case HmiCommand.ToggleSeatHeatRight:      config.passengerSeatHeatLevel = (config.passengerSeatHeatLevel + 1) % 4; break;

            case HmiCommand.MediaPlayPause:           config.mediaPlaying = !config.mediaPlaying; break;
            case HmiCommand.MediaNextTrack:
                config.mediaTrackIndex      = (config.mediaTrackIndex + 1) % kAudioPlaylist.length;
                config.mediaTrackProgress01 = 0.08;
                break;
            case HmiCommand.SliderMediaProgressScrub:
                config.mediaTrackProgress01 = Math.max(0.0, Math.min(1.0, localU));
                break;

            case HmiCommand.NavigationZoomIn:         config.navigationZoom = Math.min(2.5, config.navigationZoom + 0.25); break;
            case HmiCommand.NavigationZoomOut:        config.navigationZoom = Math.max(0.5, config.navigationZoom - 0.25); break;
            case HmiCommand.SoundstagePadTouch:
                config.cabinBalanceX = Math.max(-1.0, Math.min(1.0, (localU - 0.5) * 2.0));
                config.cabinFadeY    = Math.max(-1.0, Math.min(1.0, (localV - 0.5) * 2.0));
                break;

            case HmiCommand.SelectCustomizerLighting:   config.customizerSection = 0; break;
            case HmiCommand.SelectCustomizerSuspension: config.customizerSection = 1; break;
            case HmiCommand.SelectCustomizerSeating:    config.customizerSection = 2; break;

            case HmiCommand.CycleHeadlampMode:          config.headlampMode = (config.headlampMode + 1) % 4; break;
            case HmiCommand.SelectHeadlampOff:          config.headlampMode = 0; break;
            case HmiCommand.SelectHeadlampLow:          config.headlampMode = 1; break;
            case HmiCommand.SelectHeadlampMatrix:       config.headlampMode = 2; break;
            case HmiCommand.SelectHeadlampLaser:        config.headlampMode = 3; break;
            case HmiCommand.ToggleDaytimeSignature:     config.daytimeSignatureAmber    = !config.daytimeSignatureAmber; break;
            case HmiCommand.ToggleWelcomeCarpet:        config.welcomeLightCarpetActive = !config.welcomeLightCarpetActive; break;
            case HmiCommand.SelectAmbientSwatch0:       config.cabinAmbientColorIndex = 0; break;
            case HmiCommand.SelectAmbientSwatch1:       config.cabinAmbientColorIndex = 1; break;
            case HmiCommand.SelectAmbientSwatch2:       config.cabinAmbientColorIndex = 2; break;
            case HmiCommand.SelectAmbientSwatch3:       config.cabinAmbientColorIndex = 3; break;
            case HmiCommand.SelectAmbientSwatch4:       config.cabinAmbientColorIndex = 4; break;

            case HmiCommand.SelectRideHeightLow:
                config.rideHeightPreset      = 0;
                config.suspensionStiffness01 = 0.84;
                break;
            case HmiCommand.SelectRideHeightNormal:
                config.rideHeightPreset      = 1;
                config.suspensionStiffness01 = 0.54;
                break;
            case HmiCommand.SelectRideHeightLift:
                config.rideHeightPreset      = 2;
                config.suspensionStiffness01 = 0.36;
                break;
            case HmiCommand.SuspensionSoften:
                config.suspensionStiffness01 = Math.max(0.10, config.suspensionStiffness01 - 0.12);
                break;
            case HmiCommand.SuspensionStiffen:
                config.suspensionStiffness01 = Math.min(1.00, config.suspensionStiffness01 + 0.12);
                break;
            case HmiCommand.SliderDamperScrub:
                config.suspensionStiffness01 = Math.max(0.05, Math.min(1.0, localU));
                break;
            case HmiCommand.ToggleAntiRollBar:
                config.antiRollFirmActive = !config.antiRollFirmActive;
                break;

            case HmiCommand.SelectSeatingSport:
                config.seatingPreset       = 0;
                config.seatReclineDegrees  = 18.0;
                config.seatSlideNormalized = 0.44;
                break;
            case HmiCommand.SelectSeatingLounge:
                config.seatingPreset       = 1;
                config.seatReclineDegrees  = 42.0;
                config.seatSlideNormalized = 0.82;
                break;
            case HmiCommand.SelectSeatingCargo:
                config.seatingPreset       = 2;
                config.seatReclineDegrees  = 20.0;
                config.seatSlideNormalized = 0.36;
                break;
            case HmiCommand.SelectSeatingCamp:
                config.seatingPreset       = 3;
                config.seatReclineDegrees  = 64.0;
                config.seatSlideNormalized = 0.92;
                break;
            case HmiCommand.SeatReclineDecrease:
                config.seatReclineDegrees = Math.max(14.0, config.seatReclineDegrees - 4.0);
                break;
            case HmiCommand.SeatReclineIncrease:
                config.seatReclineDegrees = Math.min(64.0, config.seatReclineDegrees + 4.0);
                break;
            case HmiCommand.SliderSeatReclineScrub:
                config.seatReclineDegrees = 14.0 + Math.max(0.0, Math.min(1.0, localU)) * 50.0;
                break;
            case HmiCommand.SeatSlideForward:
                config.seatSlideNormalized = Math.max(0.0, config.seatSlideNormalized - 0.10);
                break;
            case HmiCommand.SeatSlideRearward:
                config.seatSlideNormalized = Math.min(1.0, config.seatSlideNormalized + 0.10);
                break;
            case HmiCommand.SliderSeatSlideScrub:
                config.seatSlideNormalized = Math.max(0.0, Math.min(1.0, localU));
                break;
            case HmiCommand.CycleSeatMassageMode:
                config.seatMassageMode = (config.seatMassageMode + 1) % 3;
                break;

            case HmiCommand.FeedPreviousStory:  config.feedArticleIndex = (config.feedArticleIndex + 3) % 4; break;
            case HmiCommand.FeedNextStory:      config.feedArticleIndex = (config.feedArticleIndex + 1) % 4; break;
            case HmiCommand.FeedSelectStory0:   config.feedArticleIndex = 0; break;
            case HmiCommand.FeedSelectStory1:   config.feedArticleIndex = 1; break;
            case HmiCommand.FeedSelectStory2:   config.feedArticleIndex = 2; break;
            case HmiCommand.FeedSelectStory3:   config.feedArticleIndex = 3; break;
            case HmiCommand.FeedToggleLike:     config.feedLikedMask ^= (1 << (config.feedArticleIndex % 4)); break;
            case HmiCommand.FeedToggleBookmark: config.feedSavedMask ^= (1 << (config.feedArticleIndex % 4)); break;
            case HmiCommand.FeedToggleReader:   config.feedReaderExpanded = !config.feedReaderExpanded; break;

            case HmiCommand.MarketFilterAll:     config.marketCategoryIndex = 0; break;
            case HmiCommand.MarketFilterDriving: config.marketCategoryIndex = 1; break;
            case HmiCommand.MarketFilterMedia:   config.marketCategoryIndex = 2; break;
            case HmiCommand.MarketTriggerSlot0:  triggerMarketSlot(0); break;
            case HmiCommand.MarketTriggerSlot1:  triggerMarketSlot(1); break;
            case HmiCommand.MarketTriggerSlot2:  triggerMarketSlot(2); break;
            case HmiCommand.MarketTriggerSlot3:  triggerMarketSlot(3); break;
            case HmiCommand.MarketTriggerSlot4:  triggerMarketSlot(4); break;
            case HmiCommand.MarketTriggerSlot5:  triggerMarketSlot(5); break;

            case HmiCommand.ArcadeSteerLeft:
                if (!config.arcadeRoundOver && config.arcadePlayerLane > 0) config.arcadePlayerLane -= 1;
                break;
            case HmiCommand.ArcadeSteerRight:
                if (!config.arcadeRoundOver && config.arcadePlayerLane < 2) config.arcadePlayerLane += 1;
                break;
            case HmiCommand.ArcadeSelectLane0:
                if (!config.arcadeRoundOver) config.arcadePlayerLane = 0;
                break;
            case HmiCommand.ArcadeSelectLane1:
                if (!config.arcadeRoundOver) config.arcadePlayerLane = 1;
                break;
            case HmiCommand.ArcadeSelectLane2:
                if (!config.arcadeRoundOver) config.arcadePlayerLane = 2;
                break;
            case HmiCommand.ArcadeTriggerBoost:
                if (!config.arcadeRoundOver) config.arcadeBoostRemainingSec = 2.4;
                break;
            case HmiCommand.ArcadePlayAgain:
                config.arcadeRoundOver          = false;
                config.arcadeShieldCount        = 3;
                config.arcadeScorePoints        = 0;
                config.arcadePlayerLane         = 1;
                config.arcadeBoostRemainingSec  = 0.0;
                config.arcadeObstacleLane       = [0, 2, 1];
                config.arcadeObstacleProgress   = [0.05, 0.42, 0.76];
                config.arcadeEnergyOrbLane      = 1;
                config.arcadeEnergyOrbProgress  = 0.58;
                break;

            case HmiCommand.ThemeSelectCluster0:   config.clusterTheme = 0; break;
            case HmiCommand.ThemeSelectCluster1:   config.clusterTheme = 1; break;
            case HmiCommand.ThemeSelectCluster2:   config.clusterTheme = 2; break;
            case HmiCommand.ThemeSelectCluster3:   config.clusterTheme = 3; break;
            case HmiCommand.ThemeSelectCluster4:   config.clusterTheme = 4; break;
            case HmiCommand.ThemeCycleDashWidgets: config.widgetLayout = (config.widgetLayout + 1) % 6; break;

            case HmiCommand.RadioStepStationDown:
                config.radioFrequencyMhz -= 0.4;
                if (config.radioFrequencyMhz < 88.0) config.radioFrequencyMhz = 107.6;
                break;
            case HmiCommand.RadioStepStationUp:
                config.radioFrequencyMhz += 0.4;
                if (config.radioFrequencyMhz > 107.8) config.radioFrequencyMhz = 88.4;
                break;

            case HmiCommand.StorageSelectSlot0: config.storageSelectedIndex = 0; break;
            case HmiCommand.StorageSelectSlot1: config.storageSelectedIndex = 1; break;
            case HmiCommand.StorageSelectSlot2: config.storageSelectedIndex = 2; break;
            case HmiCommand.StorageSelectSlot3: config.storageSelectedIndex = 3; break;
            case HmiCommand.StorageSelectSlot4: config.storageSelectedIndex = 4; break;

            case HmiCommand.CameraSourceFront:    config.cameraSource = 0; break;
            case HmiCommand.CameraSourceRear:     config.cameraSource = 1; break;
            case HmiCommand.CameraSourceBirdsEye: config.cameraSource = 2; break;
            default: break;
        }
    }

    encodeSurface(buf, typeface, reading, config)
    {
        CenterConsoleHmiEncoder.ensureAppConfigDefaults(config);
        buf.resetCycle();
        this.hitRegions.length = 0;

        const accent = GraphicalInterfaceWidgets.queryAmbientAccentTint(config.cabinAmbientColorIndex);
        const dt = Math.max(0.001, Math.min(0.1, reading.deltaSeconds ?? (1.0 / 60.0)));
        this.arcadeLaneSpring.advance(config.arcadePlayerLane, dt);

        // 1. Full-bleed Android 14 silk wallpaper
        GraphicalInterfaceWidgets.appendAuroraSilkWallpaper(buf, 0.0, 0.0, 1280.0, 720.0, accent);

        // 2. Active full-bleed application page (y = 34..664)
        switch (config.activePage)
        {
            case HmiPageId.AppLauncherHome:      this.encodeAndroidHomeLauncher(buf, typeface, reading, config, accent); break;
            case HmiPageId.VehicleCustomizerApp: this.encodeVehicleCustomizerPage(buf, typeface, reading, config, accent); break;
            case HmiPageId.EditorialFeedApp:     this.encodeEditorialFeedPage(buf, typeface, config, accent); break;
            case HmiPageId.ApplicationMarketApp: this.encodeApplicationMarketPage(buf, typeface, config, accent); break;
            case HmiPageId.ArcadeRacerApp:       this.encodeArcadeRacerPage(buf, typeface, config, accent); break;
            case HmiPageId.RecentAppsOverview:   this.encodeRecentAppsOverviewPage(buf, typeface, config, accent); break;
            case HmiPageId.RouteNavigation:      this.encodeRouteNavigationPage(buf, typeface, reading, config, accent); break;
            case HmiPageId.VehicleDynamics:      this.encodeVehicleDynamicsPage(buf, typeface, reading, config, accent); break;
            case HmiPageId.CabinClimate:         this.encodeCabinClimatePage(buf, typeface, reading, config, accent); break;
            case HmiPageId.CameraTelemetry:      this.encodeCameraTelemetryPage(buf, typeface, reading, config, accent); break;
            case HmiPageId.MediaAcoustics:       this.encodeMediaAcousticsPage(buf, typeface, reading, config, accent); break;
            case HmiPageId.AppearanceThemeApp:   this.encodeAppearanceThemePage(buf, typeface, config, accent); break;
            case HmiPageId.TelemetryStorageApp:  this.encodeTelemetryStoragePage(buf, typeface, reading, config, accent); break;
            default:                             this.encodeAndroidHomeLauncher(buf, typeface, reading, config, accent); break;
        }

        // 3. Top Android 14 System Status Bar
        const speedKph = reading.speedKph ?? 0.0;
        const gear     = reading.activeGear ?? 0;
        let centerPill = "Parked  |  Neutral";
        if (speedKph >= 0.5 || gear !== 0)
        {
            const gearStr = gear < 0 ? "R" : (gear === 0 ? "N" : `D${gear}`);
            centerPill = `${Math.round(speedKph)} km/h  |  ${gearStr}`;
        }
        GraphicalInterfaceWidgets.appendTopStatusHeaderBar(buf, typeface, {
            originX: 0.0, originY: 0.0, widthPx: 1280.0,
            clockText: "10:24",
            dateText: "Mon, Nov 30",
            centerStatusText: centerPill,
            batteryPercent: Math.round(Math.max(5.0, Math.min(100.0, (reading.fuelLevel01 ?? 0.84) * 100.0))),
            wifiConnected: true,
        });

        // 4. Bottom Android 14 Taskbar & 3-Button System Navigation (◁ ○ ▢)
        GraphicalInterfaceWidgets.appendBottomNavigationDockBar(buf, this.hitRegions, typeface, {
            originX: 0.0, originY: 664.0, widthPx: 1280.0, heightPx: 56.0,
            driverTempCelsius: config.driverCabinCelsius,
            passengerTempCelsius: config.passengerCabinCelsius,
            cabinFanLevel: config.blowerFanLevel,
            homeActive: config.activePage === HmiPageId.AppLauncherHome,
            recentsActive: config.activePage === HmiPageId.RecentAppsOverview,
            backHovered: config.hoveredCommand === HmiCommand.AndroidNavigateBack,
            homeHovered: config.hoveredCommand === HmiCommand.OpenAppLauncherGrid,
            recentsHovered: config.hoveredCommand === HmiCommand.OpenRecentAppsOverview,
            driverDownHovered: config.hoveredCommand === HmiCommand.DriverTempDown,
            driverUpHovered: config.hoveredCommand === HmiCommand.DriverTempUp,
            passengerDownHovered: config.hoveredCommand === HmiCommand.PassengerTempDown,
            passengerUpHovered: config.hoveredCommand === HmiCommand.PassengerTempUp,
            fanHovered: config.hoveredCommand === HmiCommand.FanSpeedStep,
            accentTint: accent,
        }, HmiCommand);
    }

    encodeAndroidHomeLauncher(buf, typeface, reading, config, accent)
    {
        const homeApps = [
            { motif: ApplicationIconMotif.VehicleSliders,     cmd: HmiCommand.LaunchCarCustomizerApp,  label: "Car settings",    notify: false },
            { motif: ApplicationIconMotif.RoutePin,           cmd: HmiCommand.SelectPageNavigation,    label: "Maps",            notify: false },
            { motif: ApplicationIconMotif.PrismMarket,        cmd: HmiCommand.LaunchApplicationMarket, label: "Play Store",      notify: false },
            { motif: ApplicationIconMotif.EditorialLayers,    cmd: HmiCommand.LaunchEditorialFeedApp,  label: "Discover",        notify: true  },
            { motif: ApplicationIconMotif.ArcadeGamepad,      cmd: HmiCommand.LaunchArcadeGameApp,     label: "Game center",     notify: false },
            { motif: ApplicationIconMotif.HeadphoneAudio,     cmd: HmiCommand.SelectPageMedia,         label: "Bluetooth music", notify: false },
            { motif: ApplicationIconMotif.ClimateBreeze,      cmd: HmiCommand.SelectPageClimate,       label: "Climate",         notify: false },
            { motif: ApplicationIconMotif.RadioDial,          cmd: HmiCommand.SelectPageMedia,         label: "Radio",           notify: false },
            { motif: ApplicationIconMotif.AppearanceSwatches, cmd: HmiCommand.LaunchAppearanceApp,     label: "Themes",          notify: false },
            { motif: ApplicationIconMotif.FolderDirectory,    cmd: HmiCommand.LaunchStorageFilesApp,   label: "Files",           notify: false },
            { motif: ApplicationIconMotif.CameraAperture,     cmd: HmiCommand.SelectPageCamera,        label: "Cameras",         notify: false },
            { motif: ApplicationIconMotif.ChronoGauge,        cmd: HmiCommand.SelectPageDynamics,      label: "Performance",     notify: false },
        ];

        if (!config.launcherAllAppsOpen)
        {
            // --- SCREEN A: CLEAN, UNCLUTTERED ANDROID HOME SCREEN WITH 3D CONTROLVEHICLE CENTERPIECE ---
            GaugeComponents.appendStudioMeshViewport(buf, 640.0, 294.0, 1060.0, 424.0, 0.0, true, 0.0);

            // Floating Android 14 "At a Glance" typography (upper-left, zero card clutter)
            GaugeComponents.appendText(buf, typeface, "10:24", 56.0, 84.0, 52.0, [0.98, 0.99, 1.0, 1.0], "left", 0.4);
            GaugeComponents.appendText(
                buf, typeface, "Monday, Nov 30  |  22.0 deg Clear sky",
                58.0, 130.0, 14.0, [0.76, 0.84, 0.95, 0.92], "left", 0.2);

            // Minimal floating Google Search capsule (upper-right)
            GraphicalInterfaceWidgets.appendSearchFieldCapsule(
                buf, this.hitRegions, typeface, HmiCommand.OpenAllAppsDrawer,
                1068.0, 82.0, 316.0, 42.0, "Search apps & vehicle",
                config.hoveredCommand === HmiCommand.OpenAllAppsDrawer);

            // Minimal single-line quick pills + live 3D vehicle status below the 3D ControlVehicle stage
            const beamShort = ["Lights: Off", "Lights: Low", "Lights: Matrix", "Lights: Laser"];
            GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.CycleHeadlampMode, {
                centerX: 248.0, centerY: 496.0, widthPx: 168.0, heightPx: 36.0,
                labelText: beamShort[(config.headlampMode ?? 2) % 4],
                selectedActive: (config.headlampMode ?? 2) > 0,
                hoveredFocus: config.hoveredCommand === HmiCommand.CycleHeadlampMode,
                accentTint: accent, textScalePx: 12.5,
            });

            const speedKph = reading.speedKph ?? 0.0;
            const gear     = reading.activeGear ?? 0;
            const stageCaption = (speedKph < 0.5 && gear === 0)
                ? "ControlVehicle GT  |  0 km/h  |  Neutral  |  Drag 360 deg"
                : `ControlVehicle GT  |  ${Math.round(speedKph)} km/h  |  ${Math.round(reading.engineRpm ?? 0)} rpm`;
            GaugeComponents.appendText(buf, typeface, stageCaption, 640.0, 496.0, 13.0, [0.74, 0.82, 0.94, 0.90], "center", 0.2);

            const track = kAudioPlaylist[(config.mediaTrackIndex ?? 0) % kAudioPlaylist.length];
            GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.MediaPlayPause, {
                centerX: 1030.0, centerY: 496.0, widthPx: 244.0, heightPx: 36.0,
                labelText: `${config.mediaPlaying ? "Playing" : "Paused"}  |  ${track.title}`,
                selectedActive: config.mediaPlaying,
                hoveredFocus: config.hoveredCommand === HmiCommand.MediaPlayPause,
                accentTint: [0.76, 0.62, 1.00, 1.0], textScalePx: 12.0,
            });

            // Interactive Home / All-Apps pagination dots
            GraphicalInterfaceWidgets.registerInteractiveZone(this.hitRegions, HmiCommand.OpenAndroidHomeScreen, 624.0, 538.0, 32.0, 24.0);
            GraphicalInterfaceWidgets.registerInteractiveZone(this.hitRegions, HmiCommand.OpenAllAppsDrawer, 656.0, 538.0, 32.0, 24.0);
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: 628.0, centerY: 538.0, widthPx: 22.0, heightPx: 6.0, cornerRadiusPx: 3.0,
                primaryColor: [0.94, 0.97, 1.0, 0.96], secondaryColor: [0.94, 0.97, 1.0, 0.96],
            });
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: 652.0, centerY: 538.0, widthPx: 7.0, heightPx: 7.0, cornerRadiusPx: 3.5,
                primaryColor: [0.52, 0.62, 0.78, 0.72], secondaryColor: [0.52, 0.62, 0.78, 0.72],
            });

            // Floating Frosted Android Favorites Dock (5 favorite apps + 9-dot All Apps launcher button)
            GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
                centerX: 640.0, centerY: 602.0, widthPx: 616.0, heightPx: 84.0, cornerRadiusPx: 30.0,
                outlineThicknessPx: 1.0,
                primaryTint: [0.092, 0.114, 0.168, 0.78], secondaryTint: [0.064, 0.080, 0.124, 0.86],
            });
            GaugeComponents.appendOrientedBar(buf, 816.0, 578.0, 816.0, 626.0, 1.0, [0.42, 0.52, 0.68, 0.36], 0.0);

            const dockItems = [
                { motif: ApplicationIconMotif.RoutePin,        cmd: HmiCommand.SelectPageNavigation,    cx: 392.0, notify: false },
                { motif: ApplicationIconMotif.VehicleSliders,  cmd: HmiCommand.LaunchCarCustomizerApp,  cx: 482.0, notify: false },
                { motif: ApplicationIconMotif.PrismMarket,     cmd: HmiCommand.LaunchApplicationMarket, cx: 572.0, notify: false },
                { motif: ApplicationIconMotif.EditorialLayers, cmd: HmiCommand.LaunchEditorialFeedApp,  cx: 662.0, notify: true  },
                { motif: ApplicationIconMotif.HeadphoneAudio,  cmd: HmiCommand.SelectPageMedia,         cx: 752.0, notify: false },
                { motif: ApplicationIconMotif.AppDrawerDots,   cmd: HmiCommand.OpenAllAppsDrawer,       cx: 876.0, notify: false },
            ];
            for (const item of dockItems)
            {
                GraphicalInterfaceWidgets.appendSquircleApplicationIcon(buf, this.hitRegions, typeface, item.cmd, {
                    centerX: item.cx, centerY: 602.0, dimensionPx: 58.0,
                    motif: item.motif, captionText: "",
                    hoveredFocus: config.hoveredCommand === item.cmd,
                    notificationDot: item.notify,
                });
            }
            return;
        }

        // --- SCREEN B: UNCLUTTERED FULL-SCREEN ANDROID ALL-APPS DRAWER GRID ---
        GraphicalInterfaceWidgets.appendSearchFieldCapsule(
            buf, this.hitRegions, typeface, HmiCommand.LaunchApplicationMarket,
            640.0, 84.0, 440.0, 44.0, "Search applications",
            config.hoveredCommand === HmiCommand.LaunchApplicationMarket);

        for (let i = 0; i < homeApps.length; i++)
        {
            const col = i % 6;
            const row = Math.floor(i / 6);
            const app = homeApps[i];
            GraphicalInterfaceWidgets.appendSquircleApplicationIcon(buf, this.hitRegions, typeface, app.cmd, {
                centerX: 140.0 + col * 200.0,
                centerY: 236.0 + row * 200.0,
                dimensionPx: 84.0,
                motif: app.motif,
                captionText: app.label,
                hoveredFocus: config.hoveredCommand === app.cmd,
                notificationDot: app.notify,
            });
        }

        // Interactive pagination dots (left dot returns to Android Home)
        GraphicalInterfaceWidgets.registerInteractiveZone(this.hitRegions, HmiCommand.OpenAndroidHomeScreen, 624.0, 616.0, 32.0, 24.0);
        GraphicalInterfaceWidgets.registerInteractiveZone(this.hitRegions, HmiCommand.OpenAllAppsDrawer, 656.0, 616.0, 32.0, 24.0);
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 626.0, centerY: 616.0, widthPx: 7.0, heightPx: 7.0, cornerRadiusPx: 3.5,
            primaryColor: [0.52, 0.62, 0.78, 0.72], secondaryColor: [0.52, 0.62, 0.78, 0.72],
        });
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 650.0, centerY: 616.0, widthPx: 22.0, heightPx: 6.0, cornerRadiusPx: 3.0,
            primaryColor: [0.94, 0.97, 1.0, 0.96], secondaryColor: [0.94, 0.97, 1.0, 0.96],
        });
    }

    encodeVehicleCustomizerPage(buf, typeface, reading, config, accent)
    {
        // Left Android Settings Navigation Drawer
        GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
            centerX: 154.0, centerY: 347.0, widthPx: 260.0, heightPx: 602.0, cornerRadiusPx: 26.0,
            primaryTint: [0.086, 0.102, 0.142, 0.98], secondaryTint: [0.072, 0.086, 0.120, 0.98],
        });
        GraphicalInterfaceWidgets.appendApplicationTopBar(
            buf, this.hitRegions, typeface, 36.0, 58.0, 236.0, "Car settings", "",
            config.hoveredCommand === HmiCommand.AndroidNavigateBack, HmiCommand.AndroidNavigateBack);

        const drawerTabs = [
            { sec: 0, cmd: HmiCommand.SelectCustomizerLighting,   label: "Lights & ambient" },
            { sec: 1, cmd: HmiCommand.SelectCustomizerSuspension, label: "Air suspension" },
            { sec: 2, cmd: HmiCommand.SelectCustomizerSeating,    label: "Seats & cabin" },
        ];
        for (let i = 0; i < drawerTabs.length; i++)
        {
            const tab = drawerTabs[i];
            GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, tab.cmd, {
                centerX: 154.0, centerY: 152.0 + i * 58.0, widthPx: 228.0, heightPx: 48.0,
                labelText: tab.label,
                selectedActive: config.customizerSection === tab.sec,
                hoveredFocus: config.hoveredCommand === tab.cmd,
                accentTint: accent, textScalePx: 14.0,
            });
        }

        // Vehicle Summary Box at bottom of left drawer
        GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
            centerX: 154.0, centerY: 552.0, widthPx: 228.0, heightPx: 154.0, cornerRadiusPx: 22.0,
            primaryTint: [0.11, 0.13, 0.18, 0.95], secondaryTint: [0.09, 0.11, 0.15, 0.95], elevatedShadow: false,
        });
        GaugeComponents.appendText(buf, typeface, "Frontier GT Coupe", 58.0, 504.0, 14.0, [0.95, 0.97, 1.0, 1.0], "left", 0.2);
        const gear = reading.activeGear ?? 0;
        GaugeComponents.appendText(
            buf, typeface,
            gear === 0 ? "Transmission: Neutral" : "Transmission: Engaged",
            58.0, 534.0, 12.0, accent, "left", 0.2);
        GaugeComponents.appendText(
            buf, typeface,
            `Range ${Math.round(reading.estimatedRangeKm ?? 342)} km  |  2.4 bar`,
            58.0, 560.0, 11.5, [0.68, 0.75, 0.86, 0.92], "left", 0.2);

        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.CycleClusterTheme, {
            centerX: 154.0, centerY: 600.0, widthPx: 196.0, heightPx: 34.0,
            labelText: "Switch cluster dial",
            hoveredFocus: config.hoveredCommand === HmiCommand.CycleClusterTheme,
            accentTint: accent, textScalePx: 12.0,
        });

        const rightCx = 780.0;
        const rightW  = 952.0;

        if (config.customizerSection === 0)
        {
            GaugeComponents.appendStudioMeshViewport(buf, rightCx, 198.0, rightW, 304.0, 24.0, false, 0.14);
            const lightingNames = [
                "3D ControlVehicle  |  Headlamps Off",
                "3D ControlVehicle  |  Low Beam LED",
                "3D ControlVehicle  |  Adaptive Matrix Beam",
                "3D ControlVehicle  |  Laser High-Throw",
            ];
            GaugeComponents.appendText(
                buf, typeface, lightingNames[(config.headlampMode ?? 2) % 4],
                332.0, 74.0, 13.0, [0.86, 0.92, 1.0, 0.92], "left", 0.2);
            GaugeComponents.appendText(
                buf, typeface, "Drag 360 deg to inspect",
                1228.0, 74.0, 12.0, accent, "right", 0.2);

            appendRowSettingContainer(buf, typeface, rightCx, 404.0, rightW, 74.0, "Exterior headlamps", "Adaptive matrix & laser projection");
            const beams = [
                { mode: 0, cmd: HmiCommand.SelectHeadlampOff,    text: "Off" },
                { mode: 1, cmd: HmiCommand.SelectHeadlampLow,    text: "Low beam" },
                { mode: 2, cmd: HmiCommand.SelectHeadlampMatrix, text: "Matrix auto" },
                { mode: 3, cmd: HmiCommand.SelectHeadlampLaser,  text: "Laser high" },
            ];
            for (let i = 0; i < beams.length; i++)
            {
                const b = beams[i];
                GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, b.cmd, {
                    centerX: 756.0 + i * 124.0, centerY: 404.0, widthPx: 114.0, heightPx: 40.0,
                    labelText: b.text, filledPrimary: config.headlampMode === b.mode,
                    hoveredFocus: config.hoveredCommand === b.cmd, accentTint: accent, textScalePx: 12.5,
                });
            }

            appendRowSettingContainer(buf, typeface, 534.0, 494.0, 460.0, 76.0, "Amber DRL signature", "Warm motorsport daytime light blades");
            GraphicalInterfaceWidgets.appendToggleSwitch(buf, this.hitRegions, HmiCommand.ToggleDaytimeSignature, {
                centerX: 720.0, centerY: 494.0,
                engagedActive: config.daytimeSignatureAmber,
                hoveredFocus: config.hoveredCommand === HmiCommand.ToggleDaytimeSignature,
                activeTrackTint: accent,
            });

            appendRowSettingContainer(buf, typeface, 1026.0, 494.0, 460.0, 76.0, "Welcome light carpet", "Projected ground chevrons on approach");
            GraphicalInterfaceWidgets.appendToggleSwitch(buf, this.hitRegions, HmiCommand.ToggleWelcomeCarpet, {
                centerX: 1212.0, centerY: 494.0,
                engagedActive: config.welcomeLightCarpetActive,
                hoveredFocus: config.hoveredCommand === HmiCommand.ToggleWelcomeCarpet,
                activeTrackTint: accent,
            });

            appendRowSettingContainer(buf, typeface, rightCx, 592.0, rightW, 86.0, "Cabin ambient lighting", "Syncs cabin fibre-optics & Material You accent");
            for (let sw = 0; sw < 5; sw++)
            {
                const swCmd  = HmiCommand.SelectAmbientSwatch0 + sw;
                const swTint = GraphicalInterfaceWidgets.queryAmbientAccentTint(sw);
                const swCx   = 944.0 + sw * 62.0;
                GraphicalInterfaceWidgets.registerInteractiveZone(this.hitRegions, swCmd, swCx, 592.0, 52.0, 52.0);
                if (config.cabinAmbientColorIndex === sw)
                {
                    GaugeComponents.appendCircularArc(buf, {
                        centerX: swCx, centerY: 592.0, innerRadiusPx: 20.5, outerRadiusPx: 23.5,
                        startAngleRad: 0.0, sweepAngleRad: 2.0 * kPi, roundCaps: false,
                        startColor: [0.96, 0.98, 1.0, 1.0], endColor: [0.96, 0.98, 1.0, 1.0],
                    });
                }
                GaugeComponents.appendRoundedPanel(buf, {
                    centerX: swCx, centerY: 592.0, widthPx: 34.0, heightPx: 34.0, cornerRadiusPx: 17.0,
                    primaryColor: swTint, secondaryColor: swTint,
                });
            }
        }
        else if (config.customizerSection === 1)
        {
            GaugeComponents.appendStudioMeshViewport(buf, rightCx, 198.0, rightW, 304.0, 24.0, false, 0.14);
            const heightOverlay = [
                "3D ControlVehicle  |  Track Stance  -20 mm",
                "3D ControlVehicle  |  Normal Road   0 mm",
                "3D ControlVehicle  |  Ramp Clearance  +30 mm",
            ];
            GaugeComponents.appendText(
                buf, typeface, heightOverlay[(config.rideHeightPreset ?? 1) % 3],
                332.0, 74.0, 13.0, [0.86, 0.92, 1.0, 0.92], "left", 0.2);
            GaugeComponents.appendText(
                buf, typeface, `Damper ${Math.round((config.suspensionStiffness01 ?? 0.62) * 100)}%  |  Drag 360 deg`,
                1228.0, 74.0, 12.0, accent, "right", 0.2);

            appendRowSettingContainer(buf, typeface, rightCx, 404.0, rightW, 74.0, "Air spring ride height", "Twin-chamber pneumatic axle leveling");
            const heights = [
                { preset: 0, cmd: HmiCommand.SelectRideHeightLow,    label: "Track  -20 mm" },
                { preset: 1, cmd: HmiCommand.SelectRideHeightNormal, label: "Normal   0 mm" },
                { preset: 2, cmd: HmiCommand.SelectRideHeightLift,   label: "Lift  +30 mm" },
            ];
            for (let i = 0; i < heights.length; i++)
            {
                const h = heights[i];
                GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, h.cmd, {
                    centerX: 806.0 + i * 168.0, centerY: 404.0, widthPx: 154.0, heightPx: 40.0,
                    labelText: h.label, filledPrimary: config.rideHeightPreset === h.preset,
                    hoveredFocus: config.hoveredCommand === h.cmd, accentTint: accent, textScalePx: 13.0,
                });
            }

            appendRowSettingContainer(buf, typeface, 634.0, 494.0, 660.0, 76.0, "Adaptive dampers", "Magnetorheological stiffness");
            GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.SuspensionSoften, {
                centerX: 662.0, centerY: 494.0, widthPx: 44.0, heightPx: 36.0,
                labelText: "-", hoveredFocus: config.hoveredCommand === HmiCommand.SuspensionSoften, accentTint: accent, textScalePx: 17.0,
            });
            GraphicalInterfaceWidgets.registerInteractiveZone(this.hitRegions, HmiCommand.SliderDamperScrub, 792.0, 494.0, 176.0, 36.0);
            GraphicalInterfaceWidgets.appendContinuousSlider(buf, {
                centerX: 792.0, centerY: 494.0, trackWidthPx: 176.0,
                normalizedFraction01: config.suspensionStiffness01, activeTrackTint: accent,
            });
            GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.SuspensionStiffen, {
                centerX: 922.0, centerY: 494.0, widthPx: 44.0, heightPx: 36.0,
                labelText: "+", hoveredFocus: config.hoveredCommand === HmiCommand.SuspensionStiffen, accentTint: accent, textScalePx: 17.0,
            });

            appendRowSettingContainer(buf, typeface, 1118.0, 494.0, 276.0, 76.0, "48V Anti-roll", "Active roll control");
            GraphicalInterfaceWidgets.appendToggleSwitch(buf, this.hitRegions, HmiCommand.ToggleAntiRollBar, {
                centerX: 1216.0, centerY: 494.0,
                engagedActive: config.antiRollFirmActive,
                hoveredFocus: config.hoveredCommand === HmiCommand.ToggleAntiRollBar,
                activeTrackTint: accent,
            });

            appendRowSettingContainer(buf, typeface, rightCx, 592.0, rightW, 86.0, "Chassis drive mode", "Throttle, steering & damper profile");
            const drives = [
                { prof: 0, cmd: HmiCommand.SelectDriveComfort, name: "Comfort" },
                { prof: 1, cmd: HmiCommand.SelectDriveSport,   name: "Sport" },
                { prof: 2, cmd: HmiCommand.SelectDriveTrack,   name: "Track" },
                { prof: 3, cmd: HmiCommand.SelectDriveDrift,   name: "Drift" },
            ];
            for (let i = 0; i < drives.length; i++)
            {
                const d = drives[i];
                GraphicalInterfaceWidgets.appendFilterChip(
                    buf, this.hitRegions, typeface, d.cmd,
                    776.0 + i * 120.0, 592.0, 108.0, 38.0, d.name,
                    config.driveProfile === d.prof, config.hoveredCommand === d.cmd, accent);
            }
        }
        else
        {
            GaugeComponents.appendStudioMeshViewport(buf, rightCx, 198.0, rightW, 304.0, 24.0, false, 0.14);
            GaugeComponents.appendText(
                buf, typeface, `3D ControlVehicle X-Ray Cabin  |  ${Math.round(config.seatReclineDegrees ?? 22)} deg Recline`,
                332.0, 74.0, 13.0, [0.86, 0.92, 1.0, 0.92], "left", 0.2);
            GaugeComponents.appendText(
                buf, typeface, "Drag 360 deg to inspect",
                1228.0, 74.0, 12.0, accent, "right", 0.2);

            appendRowSettingContainer(buf, typeface, rightCx, 404.0, rightW, 74.0, "Cabin seating preset", "One-touch posture & cargo layout");
            const presets = [
                { p: 0, cmd: HmiCommand.SelectSeatingSport,  label: "Driver sport" },
                { p: 1, cmd: HmiCommand.SelectSeatingLounge, label: "Lounge recline" },
                { p: 2, cmd: HmiCommand.SelectSeatingCargo,  label: "Cargo flat" },
                { p: 3, cmd: HmiCommand.SelectSeatingCamp,   label: "Camp relax" },
            ];
            for (let i = 0; i < presets.length; i++)
            {
                const pr = presets[i];
                GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, pr.cmd, {
                    centerX: 706.0 + i * 144.0, centerY: 404.0, widthPx: 136.0, heightPx: 40.0,
                    labelText: pr.label, filledPrimary: config.seatingPreset === pr.p,
                    hoveredFocus: config.hoveredCommand === pr.cmd, accentTint: accent, textScalePx: 12.5,
                });
            }

            appendRowSettingContainer(buf, typeface, 534.0, 494.0, 460.0, 76.0, "Backrest recline", "14 to 64 deg tilt");
            GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.SeatReclineDecrease, {
                centerX: 548.0, centerY: 494.0, widthPx: 40.0, heightPx: 34.0,
                labelText: "-", hoveredFocus: config.hoveredCommand === HmiCommand.SeatReclineDecrease, accentTint: accent, textScalePx: 16.0,
            });
            GraphicalInterfaceWidgets.registerInteractiveZone(this.hitRegions, HmiCommand.SliderSeatReclineScrub, 640.0, 494.0, 112.0, 34.0);
            GraphicalInterfaceWidgets.appendContinuousSlider(buf, {
                centerX: 640.0, centerY: 494.0, trackWidthPx: 112.0,
                normalizedFraction01: (config.seatReclineDegrees - 14.0) / 50.0, activeTrackTint: accent,
            });
            GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.SeatReclineIncrease, {
                centerX: 732.0, centerY: 494.0, widthPx: 40.0, heightPx: 34.0,
                labelText: "+", hoveredFocus: config.hoveredCommand === HmiCommand.SeatReclineIncrease, accentTint: accent, textScalePx: 16.0,
            });

            appendRowSettingContainer(buf, typeface, 1026.0, 494.0, 460.0, 76.0, "Fore & aft cushion", "Legroom travel");
            GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.SeatSlideForward, {
                centerX: 1040.0, centerY: 494.0, widthPx: 40.0, heightPx: 34.0,
                labelText: "<", hoveredFocus: config.hoveredCommand === HmiCommand.SeatSlideForward, accentTint: accent, textScalePx: 16.0,
            });
            GraphicalInterfaceWidgets.registerInteractiveZone(this.hitRegions, HmiCommand.SliderSeatSlideScrub, 1132.0, 494.0, 112.0, 34.0);
            GraphicalInterfaceWidgets.appendContinuousSlider(buf, {
                centerX: 1132.0, centerY: 494.0, trackWidthPx: 112.0,
                normalizedFraction01: config.seatSlideNormalized, activeTrackTint: accent,
            });
            GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.SeatSlideRearward, {
                centerX: 1224.0, centerY: 494.0, widthPx: 40.0, heightPx: 34.0,
                labelText: ">", hoveredFocus: config.hoveredCommand === HmiCommand.SeatSlideRearward, accentTint: accent, textScalePx: 16.0,
            });

            const massageLabels = ["Massage: Off", "Massage: Wave", "Massage: Pulse"];
            appendRowSettingContainer(buf, typeface, rightCx, 592.0, rightW, 86.0, "Lumbar massage & warmth", "10-cell pneumatic cushion");
            GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.CycleSeatMassageMode, {
                centerX: 856.0, centerY: 592.0, widthPx: 164.0, heightPx: 40.0,
                labelText: massageLabels[config.seatMassageMode % 3],
                selectedActive: config.seatMassageMode > 0,
                hoveredFocus: config.hoveredCommand === HmiCommand.CycleSeatMassageMode,
                accentTint: accent, textScalePx: 12.5,
            });
            GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.ToggleSeatHeatLeft, {
                centerX: 1024.0, centerY: 592.0, widthPx: 138.0, heightPx: 40.0,
                labelText: `Driver heat ${config.driverSeatHeatLevel}`,
                selectedActive: config.driverSeatHeatLevel > 0,
                hoveredFocus: config.hoveredCommand === HmiCommand.ToggleSeatHeatLeft,
                accentTint: [1.00, 0.52, 0.36, 1.0], textScalePx: 12.5,
            });
            GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.ToggleSeatHeatRight, {
                centerX: 1174.0, centerY: 592.0, widthPx: 138.0, heightPx: 40.0,
                labelText: `Pass heat ${config.passengerSeatHeatLevel}`,
                selectedActive: config.passengerSeatHeatLevel > 0,
                hoveredFocus: config.hoveredCommand === HmiCommand.ToggleSeatHeatRight,
                accentTint: [1.00, 0.52, 0.36, 1.0], textScalePx: 12.5,
            });
        }
    }

    encodeEditorialFeedPage(buf, typeface, config, accent)
    {
        const storyIdx = config.feedArticleIndex % 4;
        const article  = kEditorialArticles[storyIdx];
        const bit      = 1 << storyIdx;
        const liked    = (config.feedLikedMask & bit) !== 0;
        const saved    = (config.feedSavedMask & bit) !== 0;

        GraphicalInterfaceWidgets.appendApplicationTopBar(
            buf, this.hitRegions, typeface, 28.0, 48.0, 1224.0,
            "Discover", "Personalized engineering & automotive feed",
            config.hoveredCommand === HmiCommand.AndroidNavigateBack, HmiCommand.AndroidNavigateBack, accent);

        GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
            centerX: 400.0, centerY: 376.0, widthPx: 744.0, heightPx: 544.0, cornerRadiusPx: 28.0,
            primaryTint: [0.094, 0.112, 0.156, 0.98], secondaryTint: [0.076, 0.092, 0.130, 0.98],
        });

        const coverH  = config.feedReaderExpanded ? 116.0 : 186.0;
        const coverCy = 120.0 + 0.5 * coverH;
        GraphicalInterfaceWidgets.appendEditorialCoverIllustration(buf, 400.0, coverCy, 712.0, coverH, storyIdx, accent);

        const metaY = coverCy + 0.5 * coverH + 26.0;
        GaugeComponents.appendText(buf, typeface, article.categoryTag, 56.0, metaY, 13.0, accent, "left", 0.3);
        GaugeComponents.appendText(buf, typeface, article.readTimeTag, 164.0, metaY, 12.5, [0.62, 0.70, 0.82, 0.90], "left", 0.2);
        GaugeComponents.appendText(buf, typeface, article.headlineText, 56.0, metaY + 34.0, 20.5, [0.97, 0.98, 1.0, 1.0], "left", 0.2);

        GaugeComponents.appendText(buf, typeface, article.summaryLine0, 56.0, metaY + 72.0, 13.5, [0.82, 0.86, 0.94, 0.95], "left", 0.15);
        GaugeComponents.appendText(buf, typeface, article.summaryLine1, 56.0, metaY + 96.0, 13.5, [0.82, 0.86, 0.94, 0.95], "left", 0.15);
        GaugeComponents.appendText(buf, typeface, article.summaryLine2, 56.0, metaY + 120.0, 13.5, [0.74, 0.80, 0.90, 0.92], "left", 0.15);

        if (config.feedReaderExpanded)
        {
            GaugeComponents.appendText(buf, typeface, article.extendedLine0, 56.0, metaY + 154.0, 13.0, [0.76, 0.83, 0.94, 0.94], "left", 0.15);
            GaugeComponents.appendText(buf, typeface, article.extendedLine1, 56.0, metaY + 178.0, 13.0, [0.76, 0.83, 0.94, 0.94], "left", 0.15);
            GaugeComponents.appendText(buf, typeface, article.extendedLine2, 56.0, metaY + 202.0, 13.0, [0.76, 0.83, 0.94, 0.94], "left", 0.15);
        }

        const likeCount = article.baseLikeCount + (liked ? 1 : 0);
        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.FeedToggleLike, {
            centerX: 118.0, centerY: 614.0, widthPx: 124.0, heightPx: 38.0,
            labelText: liked ? `Liked  ${likeCount}` : `Like  ${likeCount}`,
            selectedActive: liked, hoveredFocus: config.hoveredCommand === HmiCommand.FeedToggleLike,
            accentTint: [1.00, 0.42, 0.54, 1.0],
        });
        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.FeedToggleBookmark, {
            centerX: 252.0, centerY: 614.0, widthPx: 116.0, heightPx: 38.0,
            labelText: saved ? "Saved" : "Bookmark",
            selectedActive: saved, hoveredFocus: config.hoveredCommand === HmiCommand.FeedToggleBookmark,
            accentTint: accent,
        });
        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.FeedToggleReader, {
            centerX: 404.0, centerY: 614.0, widthPx: 152.0, heightPx: 38.0,
            labelText: config.feedReaderExpanded ? "Compact view" : "Reader mode",
            filledPrimary: config.feedReaderExpanded, hoveredFocus: config.hoveredCommand === HmiCommand.FeedToggleReader,
            accentTint: accent,
        });
        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.FeedPreviousStory, {
            centerX: 632.0, centerY: 614.0, widthPx: 56.0, heightPx: 38.0,
            labelText: "Prev", hoveredFocus: config.hoveredCommand === HmiCommand.FeedPreviousStory, accentTint: accent,
        });
        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.FeedNextStory, {
            centerX: 704.0, centerY: 614.0, widthPx: 56.0, heightPx: 38.0,
            labelText: "Next", hoveredFocus: config.hoveredCommand === HmiCommand.FeedNextStory, accentTint: accent,
        });

        // Right Column: Directly-Clickable Story Stream
        GaugeComponents.appendText(buf, typeface, "Top stories for you", 798.0, 120.0, 15.0, [0.88, 0.92, 0.98, 0.96], "left", 0.2);
        for (let idx = 0; idx < 4; idx++)
        {
            const storyCmd = HmiCommand.FeedSelectStory0 + idx;
            const rowCy    = 200.0 + idx * 126.0;
            const selected = (idx === storyIdx);
            const hovered  = (config.hoveredCommand === storyCmd);

            GraphicalInterfaceWidgets.registerInteractiveZone(this.hitRegions, storyCmd, 1022.0, rowCy, 460.0, 112.0);
            GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
                centerX: 1022.0, centerY: rowCy, widthPx: 460.0, heightPx: 112.0, cornerRadiusPx: 22.0,
                outlineThicknessPx: selected ? 1.6 : (hovered ? 1.0 : 0.0),
                primaryTint: selected ? [0.13, 0.18, 0.28, 0.98] : (hovered ? [0.12, 0.15, 0.22, 0.98] : [0.095, 0.114, 0.158, 0.96]),
                secondaryTint: selected ? accent : [0.095, 0.114, 0.158, 0.96],
                elevatedShadow: selected,
            });
            GraphicalInterfaceWidgets.appendEditorialCoverIllustration(buf, 850.0, rowCy, 86.0, 80.0, idx, accent);
            GaugeComponents.appendText(buf, typeface, kEditorialArticles[idx].categoryTag, 908.0, rowCy - 24.0, 11.5, accent, "left", 0.2);
            GaugeComponents.appendText(buf, typeface, kEditorialArticles[idx].shortListTitle, 908.0, rowCy + 2.0, 13.5, [0.95, 0.97, 1.0, 1.0], "left", 0.1);
            GaugeComponents.appendText(buf, typeface, kEditorialArticles[idx].readTimeTag, 908.0, rowCy + 26.0, 11.5, [0.60, 0.68, 0.80, 0.90], "left", 0.1);
        }
    }

    encodeApplicationMarketPage(buf, typeface, config, accent)
    {
        GraphicalInterfaceWidgets.appendApplicationTopBar(
            buf, this.hitRegions, typeface, 28.0, 48.0, 420.0, "Play Store", "",
            config.hoveredCommand === HmiCommand.AndroidNavigateBack, HmiCommand.AndroidNavigateBack, accent);

        GraphicalInterfaceWidgets.appendSearchFieldCapsule(
            buf, null, typeface, HmiCommand.None, 494.0, 72.0, 368.0, 40.0, "Search Android apps & games", false);

        GraphicalInterfaceWidgets.appendFilterChip(
            buf, this.hitRegions, typeface, HmiCommand.MarketFilterAll,
            796.0, 72.0, 144.0, 38.0, "Top charts",
            config.marketCategoryIndex === 0, config.hoveredCommand === HmiCommand.MarketFilterAll, accent);
        GraphicalInterfaceWidgets.appendFilterChip(
            buf, this.hitRegions, typeface, HmiCommand.MarketFilterDriving,
            960.0, 72.0, 160.0, 38.0, "Driving & HUD",
            config.marketCategoryIndex === 1, config.hoveredCommand === HmiCommand.MarketFilterDriving, accent);
        GraphicalInterfaceWidgets.appendFilterChip(
            buf, this.hitRegions, typeface, HmiCommand.MarketFilterMedia,
            1140.0, 72.0, 168.0, 38.0, "Media & audio",
            config.marketCategoryIndex === 2, config.hoveredCommand === HmiCommand.MarketFilterMedia, accent);

        // Featured Editors' Choice Banner
        GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
            centerX: 640.0, centerY: 170.0, widthPx: 1224.0, heightPx: 124.0, cornerRadiusPx: 26.0,
            primaryTint: [0.08, 0.24, 0.38, 0.98], secondaryTint: [0.06, 0.14, 0.26, 0.98],
        });
        GraphicalInterfaceWidgets.appendSquircleApplicationIcon(buf, null, typeface, HmiCommand.None, {
            centerX: 94.0, centerY: 170.0, dimensionPx: 76.0, motif: ApplicationIconMotif.HeadphoneAudio,
        });
        GaugeComponents.appendText(buf, typeface, "Editors' Choice  |  Spatial Cabin Audio", 152.0, 136.0, 12.5, [0.44, 0.88, 0.98, 0.96], "left", 0.3);
        GaugeComponents.appendText(buf, typeface, "Tidal Lossless HiFi  —  24-bit Studio Masters", 152.0, 168.0, 20.0, [0.97, 0.99, 1.0, 1.0], "left", 0.2);
        GaugeComponents.appendText(buf, typeface, "Stream uncompressed FLAC & Dolby Atmos directly to the 24-channel soundstage.", 152.0, 198.0, 13.0, [0.76, 0.85, 0.95, 0.92], "left", 0.15);

        const tidalInstalled   = (config.marketInstalledMask & (1 << 1)) !== 0;
        const tidalDownloading = (config.marketDownloadingSlot === 1);
        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.MarketTriggerSlot1, {
            centerX: 1154.0, centerY: 170.0, widthPx: 132.0, heightPx: 44.0,
            labelText: tidalInstalled ? "Open" : (tidalDownloading ? "Installing..." : "Install"),
            filledPrimary: !tidalDownloading,
            hoveredFocus: config.hoveredCommand === HmiCommand.MarketTriggerSlot1,
            accentTint: tidalInstalled ? accent : [0.22, 0.84, 0.62, 1.0],
        });

        // 6-Package Grid
        const visibleSlots = [];
        for (let s = 0; s < 6; s++)
        {
            if (config.marketCategoryIndex === 0 || kMarketPackages[s].categoryGroup === config.marketCategoryIndex)
                visibleSlots.push(s);
        }

        for (let idx = 0; idx < visibleSlots.length; idx++)
        {
            const slot    = visibleSlots[idx];
            const pkg     = kMarketPackages[slot];
            const col     = idx % 2;
            const row     = Math.floor(idx / 2);
            const cardCx  = 326.0 + col * 628.0;
            const cardCy  = 306.0 + row * 128.0;
            const slotCmd = HmiCommand.MarketTriggerSlot0 + slot;

            const installed   = (config.marketInstalledMask & (1 << slot)) !== 0;
            const downloading = (config.marketDownloadingSlot === slot);

            GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
                centerX: cardCx, centerY: cardCy, widthPx: 596.0, heightPx: 110.0, cornerRadiusPx: 24.0,
                primaryTint: [0.096, 0.116, 0.162, 0.97], secondaryTint: [0.080, 0.098, 0.138, 0.97],
            });
            GraphicalInterfaceWidgets.appendSquircleApplicationIcon(buf, this.hitRegions, typeface, slotCmd, {
                centerX: cardCx - 240.0, centerY: cardCy, dimensionPx: 68.0, motif: pkg.iconMotif,
            });
            GaugeComponents.appendText(buf, typeface, pkg.titleText, cardCx - 186.0, cardCy - 20.0, 16.0, [0.96, 0.98, 1.0, 1.0], "left", 0.2);
            GaugeComponents.appendText(buf, typeface, pkg.developerText, cardCx - 186.0, cardCy + 4.0, 12.5, [0.64, 0.72, 0.84, 0.92], "left", 0.15);

            if (downloading)
            {
                GraphicalInterfaceWidgets.appendContinuousSlider(buf, {
                    centerX: cardCx - 92.0, centerY: cardCy + 30.0, trackWidthPx: 184.0,
                    normalizedFraction01: config.marketDownloadProgress01,
                    activeTrackTint: [0.24, 0.86, 0.64, 1.0],
                });
            }
            else
            {
                GaugeComponents.appendText(buf, typeface, pkg.ratingSizeText, cardCx - 186.0, cardCy + 28.0, 12.0, [0.74, 0.80, 0.90, 0.92], "left", 0.15);
                GraphicalInterfaceWidgets.appendRatingStarGraphic(buf, cardCx - 157.0, cardCy + 28.0, 5.6, [1.00, 0.78, 0.22, 1.0]);
            }

            GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, slotCmd, {
                centerX: cardCx + 224.0, centerY: cardCy, widthPx: 114.0, heightPx: 40.0,
                labelText: installed ? "Open" : (downloading ? `${Math.round(config.marketDownloadProgress01 * 100)}%` : "Install"),
                filledPrimary: !installed && !downloading,
                selectedActive: installed,
                hoveredFocus: config.hoveredCommand === slotCmd,
                accentTint: installed ? accent : [0.20, 0.82, 0.58, 1.0],
                textScalePx: 13.0,
            });
        }
    }

    encodeArcadeRacerPage(buf, typeface, config, accent)
    {
        GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
            centerX: 640.0, centerY: 350.0, widthPx: 1224.0, heightPx: 596.0, cornerRadiusPx: 28.0,
            primaryTint: [0.18, 0.08, 0.28, 1.0], secondaryTint: [0.05, 0.05, 0.10, 1.0],
        });

        const arenaLeft = 28.0, arenaTop = 52.0, arenaRight = 1252.0, arenaBottom = 648.0;
        buf.pushClipRegion(arenaLeft, arenaTop, arenaRight, arenaBottom);

        // Synthwave sun + dusk asphalt
        const horizonY = 192.0;
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 640.0, centerY: horizonY - 12.0, widthPx: 120.0, heightPx: 120.0, cornerRadiusPx: 60.0, gradientMode: 1.0,
            primaryColor: [1.00, 0.72, 0.24, 0.92], secondaryColor: [0.96, 0.24, 0.48, 0.88],
        });
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 640.0, centerY: 420.0, widthPx: 1224.0, heightPx: 456.0, cornerRadiusPx: 20.0, gradientMode: 1.0,
            primaryColor: [0.06, 0.07, 0.10, 1.0], secondaryColor: [0.04, 0.05, 0.08, 1.0],
        });

        // Perspective 3-lane highway + direct tap-a-lane hit zones
        const roadHalfTop = 148.0;
        const roadHalfBot = 408.0;
        for (let lane = 0; lane < 3; lane++)
        {
            const laneCx = 640.0 + (lane - 1.0) * 240.0;
            GraphicalInterfaceWidgets.registerInteractiveZone(this.hitRegions, HmiCommand.ArcadeSelectLane0 + lane, laneCx, 430.0, 232.0, 390.0);
        }

        GaugeComponents.appendOrientedBar(buf, 640.0 - roadHalfTop, horizonY, 640.0 - roadHalfBot, arenaBottom, 3.5, [0.36, 0.84, 1.00, 0.90], 4.0);
        GaugeComponents.appendOrientedBar(buf, 640.0 + roadHalfTop, horizonY, 640.0 + roadHalfBot, arenaBottom, 3.5, [0.36, 0.84, 1.00, 0.90], 4.0);

        for (let div = 1; div <= 2; div++)
        {
            const f = div / 3.0;
            for (let seg = 0; seg < 7; seg++)
            {
                const t0 = (seg + config.arcadeRoadScrollPhase) / 7.0;
                const t1 = Math.min(1.0, t0 + 0.07);
                if (t0 >= 1.0) continue;
                const p0 = t0 * t0, p1 = t1 * t1;
                const hw0 = roadHalfTop + (roadHalfBot - roadHalfTop) * p0;
                const hw1 = roadHalfTop + (roadHalfBot - roadHalfTop) * p1;
                const x0 = (640.0 - hw0) + 2.0 * hw0 * f;
                const x1 = (640.0 - hw1) + 2.0 * hw1 * f;
                const y0 = horizonY + (arenaBottom - horizonY) * p0;
                const y1 = horizonY + (arenaBottom - horizonY) * p1;
                GaugeComponents.appendOrientedBar(buf, x0, y0, x1, y1, 2.4, [0.78, 0.84, 0.96, 0.72], 0.0);
            }
        }

        const projectLanePoint = (laneIdx, progress01) => {
            const p    = Math.max(0.0, Math.min(1.15, progress01));
            const pers = p * p;
            const hw   = roadHalfTop + (roadHalfBot - roadHalfTop) * pers;
            const lf   = (laneIdx + 0.5) / 3.0;
            return {
                x: (640.0 - hw) + 2.0 * hw * lf,
                y: horizonY + (arenaBottom - 70.0 - horizonY) * pers,
                scale: 0.34 + 0.76 * pers,
            };
        };

        // Golden bonus orb
        if (config.arcadeEnergyOrbProgress >= 0.0 && config.arcadeEnergyOrbProgress <= 1.05)
        {
            const orb = projectLanePoint(config.arcadeEnergyOrbLane, config.arcadeEnergyOrbProgress);
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: orb.x, centerY: orb.y, widthPx: 30.0 * orb.scale, heightPx: 30.0 * orb.scale,
                cornerRadiusPx: 15.0 * orb.scale, haloRadiusPx: 8.0,
                primaryColor: [1.00, 0.84, 0.24, 1.0], secondaryColor: [1.00, 0.56, 0.14, 1.0],
            });
        }

        // Traffic rivals
        const rivalTints = [
            [0.92, 0.26, 0.32, 1.0],
            [0.94, 0.62, 0.18, 1.0],
            [0.68, 0.34, 0.94, 1.0],
        ];
        for (let i = 0; i < 3; i++)
        {
            const prog = config.arcadeObstacleProgress[i];
            if (prog < 0.0 || prog > 1.08) continue;
            const pt = projectLanePoint(config.arcadeObstacleLane[i], prog);
            GraphicalInterfaceWidgets.appendTopDownSportsCoupe(buf, pt.x, pt.y, 64.0 * pt.scale, 110.0 * pt.scale, rivalTints[i], false, true);
        }

        // Player GT Coupe
        const smoothLane = this.arcadeLaneSpring.pos;
        const playerX = (640.0 - roadHalfBot) + 2.0 * roadHalfBot * ((smoothLane + 0.5) / 3.0);
        const playerY = 548.0;
        if (config.arcadeBoostRemainingSec > 0.0)
        {
            for (const ex of [-14.0, 14.0])
            {
                GaugeComponents.appendTaperedNeedle(buf, {
                    centerX: playerX + ex, centerY: playerY + 48.0,
                    angleRad: 0.5 * kPi, innerStartRadiusPx: 0.0, tipRadiusPx: 48.0,
                    rootHalfWidthPx: 5.5, tipHalfWidthPx: 1.0, bossRadiusPx: 0.0,
                    needleColor: [0.36, 0.88, 1.00, 0.92], trailColor: [0.36, 0.88, 1.00, 0.92],
                });
            }
        }
        GraphicalInterfaceWidgets.appendTopDownSportsCoupe(buf, playerX, playerY, 68.0, 118.0, [0.22, 0.68, 1.00, 1.0], true, true);
        buf.popClipRegion();

        // Top Floating Arcade HUD Pill
        GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
            centerX: 640.0, centerY: 88.0, widthPx: 1184.0, heightPx: 50.0, cornerRadiusPx: 25.0,
            primaryTint: [0.06, 0.08, 0.13, 0.86], secondaryTint: [0.06, 0.08, 0.13, 0.86], elevatedShadow: false,
        });
        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.AndroidNavigateBack, {
            centerX: 98.0, centerY: 88.0, widthPx: 88.0, heightPx: 36.0,
            labelText: "Exit", hoveredFocus: config.hoveredCommand === HmiCommand.AndroidNavigateBack,
            accentTint: accent, textScalePx: 12.5,
        });
        GaugeComponents.appendText(buf, typeface, "Apex GT Rush", 164.0, 88.0, 17.5, [0.97, 0.99, 1.0, 1.0], "left", 0.3);
        GaugeComponents.appendText(
            buf, typeface, `Score  ${config.arcadeScorePoints}      Best  ${config.arcadeHighScorePoints}`,
            640.0, 88.0, 16.0, [1.00, 0.84, 0.34, 1.0], "center", 0.3);

        for (let sh = 0; sh < 3; sh++)
        {
            const intact = sh < config.arcadeShieldCount;
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: 1126.0 + sh * 34.0, centerY: 88.0, widthPx: 24.0, heightPx: 10.0, cornerRadiusPx: 5.0,
                primaryColor: intact ? [0.28, 0.92, 0.68, 1.0] : [0.22, 0.26, 0.34, 0.7],
                secondaryColor: intact ? [0.28, 0.92, 0.68, 1.0] : [0.22, 0.26, 0.34, 0.7],
            });
        }

        // Bottom On-Screen Touch Controls
        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.ArcadeSteerLeft, {
            centerX: 148.0, centerY: 604.0, widthPx: 156.0, heightPx: 48.0,
            labelText: "<  Steer left", hoveredFocus: config.hoveredCommand === HmiCommand.ArcadeSteerLeft,
            accentTint: accent, textScalePx: 14.0,
        });
        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.ArcadeTriggerBoost, {
            centerX: 1004.0, centerY: 604.0, widthPx: 144.0, heightPx: 48.0,
            labelText: config.arcadeBoostRemainingSec > 0.0 ? "Nitro active!" : "Nitro boost",
            filledPrimary: true, hoveredFocus: config.hoveredCommand === HmiCommand.ArcadeTriggerBoost,
            accentTint: [0.36, 0.84, 1.00, 1.0], textScalePx: 13.5,
        });
        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.ArcadeSteerRight, {
            centerX: 1164.0, centerY: 604.0, widthPx: 144.0, heightPx: 48.0,
            labelText: "Steer right  >", hoveredFocus: config.hoveredCommand === HmiCommand.ArcadeSteerRight,
            accentTint: accent, textScalePx: 14.0,
        });

        if (config.arcadeRoundOver)
        {
            GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
                centerX: 640.0, centerY: 348.0, widthPx: 480.0, heightPx: 232.0, cornerRadiusPx: 28.0,
                primaryTint: [0.08, 0.10, 0.15, 0.97], secondaryTint: [0.06, 0.08, 0.12, 0.98],
            });
            GaugeComponents.appendText(buf, typeface, "Round complete", 640.0, 286.0, 24.0, [0.98, 0.99, 1.0, 1.0], "center", 0.3);
            GaugeComponents.appendText(
                buf, typeface, `Final score: ${config.arcadeScorePoints}   |   High score: ${config.arcadeHighScorePoints}`,
                640.0, 336.0, 14.5, [0.76, 0.84, 0.96, 0.95], "center", 0.2);
            GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.ArcadePlayAgain, {
                centerX: 640.0, centerY: 406.0, widthPx: 196.0, heightPx: 48.0,
                labelText: "Play again", filledPrimary: true,
                hoveredFocus: config.hoveredCommand === HmiCommand.ArcadePlayAgain,
                accentTint: [0.28, 0.88, 0.64, 1.0], textScalePx: 15.0,
            });
        }
    }

    encodeRecentAppsOverviewPage(buf, typeface, config, accent)
    {
        GaugeComponents.appendText(buf, typeface, "Recent applications", 640.0, 82.0, 19.0, [0.95, 0.97, 1.0, 1.0], "center", 0.2);

        const recents = [
            { cmd: HmiCommand.LaunchCarCustomizerApp,  motif: ApplicationIconMotif.VehicleSliders,  title: "Car settings", subtitle: "Lights, air suspension & cabin seats" },
            { cmd: HmiCommand.LaunchEditorialFeedApp,  motif: ApplicationIconMotif.EditorialLayers, title: "Discover",     subtitle: "Engineering & automotive magazine" },
            { cmd: HmiCommand.LaunchApplicationMarket, motif: ApplicationIconMotif.PrismMarket,     title: "Play Store",   subtitle: "Android automotive apps & media" },
            { cmd: HmiCommand.LaunchArcadeGameApp,     motif: ApplicationIconMotif.ArcadeGamepad,   title: "Apex GT Rush", subtitle: "3-lane highway arcade racer" },
        ];
        for (let i = 0; i < 4; i++)
        {
            const col   = i % 2;
            const row   = Math.floor(i / 2);
            const cx    = 360.0 + col * 560.0;
            const cy    = 236.0 + row * 224.0;
            const r     = recents[i];
            const hover = config.hoveredCommand === r.cmd;

            GraphicalInterfaceWidgets.registerInteractiveZone(this.hitRegions, r.cmd, cx, cy, 520.0, 196.0);
            GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
                centerX: cx, centerY: cy, widthPx: 520.0, heightPx: 196.0, cornerRadiusPx: 26.0,
                outlineThicknessPx: hover ? 1.6 : 0.0,
                primaryTint: hover ? [0.13, 0.16, 0.23, 0.98] : [0.098, 0.118, 0.165, 0.96],
                secondaryTint: hover ? accent : [0.080, 0.096, 0.136, 0.98],
            });
            GraphicalInterfaceWidgets.appendSquircleApplicationIcon(buf, null, typeface, HmiCommand.None, {
                centerX: cx - 206.0, centerY: cy - 38.0, dimensionPx: 58.0, motif: r.motif,
            });
            GaugeComponents.appendText(buf, typeface, r.title, cx - 160.0, cy - 48.0, 18.0, [0.97, 0.98, 1.0, 1.0], "left", 0.2);
            GaugeComponents.appendText(buf, typeface, r.subtitle, cx - 160.0, cy - 22.0, 13.0, [0.66, 0.74, 0.86, 0.92], "left", 0.15);

            GaugeComponents.appendRoundedPanel(buf, {
                centerX: cx, centerY: cy + 44.0, widthPx: 472.0, heightPx: 72.0, cornerRadiusPx: 16.0, gradientMode: 1.0,
                primaryColor: [0.13 + 0.03 * i, 0.18, 0.28, 0.90], secondaryColor: [0.07, 0.10, 0.16, 0.92],
            });
            GaugeComponents.appendText(buf, typeface, "Tap to resume", cx + 212.0, cy + 44.0, 12.5, accent, "right", 0.2);
        }

        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.OpenAppLauncherGrid, {
            centerX: 640.0, centerY: 608.0, widthPx: 168.0, heightPx: 42.0,
            labelText: "Return Home", hoveredFocus: config.hoveredCommand === HmiCommand.OpenAppLauncherGrid, accentTint: accent,
        });
    }

    encodeRouteNavigationPage(buf, typeface, reading, config, accent)
    {
        GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
            centerX: 640.0, centerY: 350.0, widthPx: 1224.0, heightPx: 596.0, cornerRadiusPx: 28.0,
            primaryTint: [0.065, 0.088, 0.130, 0.98], secondaryTint: [0.045, 0.062, 0.095, 1.0],
        });

        buf.pushClipRegion(28.0, 52.0, 1252.0, 648.0);
        const gridStep = 84.0 * (config.navigationZoom ?? 1.0);
        for (let x = 80.0; x < 1240.0; x += gridStep)
            GaugeComponents.appendOrientedBar(buf, x, 52.0, x + 28.0, 648.0, 1.6, [0.14, 0.19, 0.28, 0.65], 0.0);
        for (let y = 90.0; y < 640.0; y += gridStep * 0.82)
            GaugeComponents.appendOrientedBar(buf, 28.0, y, 1252.0, y - 18.0, 1.6, [0.14, 0.19, 0.28, 0.65], 0.0);

        GaugeComponents.appendOrientedBar(buf, 140.0, 580.0, 1180.0, 160.0, 16.0, [0.16, 0.21, 0.30, 0.90], 0.0);
        GaugeComponents.appendOrientedBar(buf, 480.0, 640.0, 820.0, 60.0, 14.0, [0.16, 0.21, 0.30, 0.90], 0.0);
        GaugeComponents.appendQuadraticBezier(
            buf, 660.0, 610.0, 690.0, 360.0, 920.0, 148.0,
            7.5, [0.26, 0.68, 1.00, 0.96], [0.38, 0.90, 0.78, 0.96]);
        GaugeComponents.appendChevronSignal(buf, 672.0, 520.0, 14.0, 4.0, 10.0, -0.45 * kPi, 5.0, [0.98, 0.99, 1.0, 1.0]);
        buf.popClipRegion();

        // Floating Turn-by-Turn Card (Top-Left)
        GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
            centerX: 254.0, centerY: 162.0, widthPx: 412.0, heightPx: 184.0, cornerRadiusPx: 26.0,
            primaryTint: [0.08, 0.26, 0.20, 0.96], secondaryTint: [0.06, 0.18, 0.15, 0.98],
        });
        GaugeComponents.appendChevronSignal(buf, 94.0, 130.0, 16.0, 4.2, 10.0, -0.25 * kPi, 0.0, [0.46, 0.98, 0.74, 1.0]);
        GaugeComponents.appendText(buf, typeface, "350 m", 136.0, 118.0, 26.0, [0.98, 1.0, 0.99, 1.0], "left", 0.3);
        GaugeComponents.appendText(buf, typeface, "Keep right onto Alpine Pass E35", 136.0, 152.0, 15.0, [0.84, 0.96, 0.90, 0.96], "left", 0.2);

        const etaMin = Math.max(8, Math.round((reading.estimatedRangeKm ?? 342) * 0.06));
        GaugeComponents.appendText(
            buf, typeface, `${etaMin} min  |  18.4 km  |  Arrival 10:42`,
            72.0, 214.0, 13.5, [0.64, 0.92, 0.78, 0.95], "left", 0.2);

        GraphicalInterfaceWidgets.appendSearchFieldCapsule(
            buf, this.hitRegions, typeface, HmiCommand.OpenAppLauncherGrid,
            1026.0, 96.0, 412.0, 46.0, "Search destination or charging", false);

        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.AndroidNavigateBack, {
            centerX: 106.0, centerY: 604.0, widthPx: 108.0, heightPx: 42.0,
            labelText: "Back", hoveredFocus: config.hoveredCommand === HmiCommand.AndroidNavigateBack, accentTint: accent,
        });
        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.NavigationZoomIn, {
            centerX: 1144.0, centerY: 604.0, widthPx: 54.0, heightPx: 42.0,
            labelText: "+", hoveredFocus: config.hoveredCommand === HmiCommand.NavigationZoomIn, accentTint: accent, textScalePx: 18.0,
        });
        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.NavigationZoomOut, {
            centerX: 1208.0, centerY: 604.0, widthPx: 54.0, heightPx: 42.0,
            labelText: "-", hoveredFocus: config.hoveredCommand === HmiCommand.NavigationZoomOut, accentTint: accent, textScalePx: 18.0,
        });
    }

    encodeVehicleDynamicsPage(buf, typeface, reading, config, accent)
    {
        GraphicalInterfaceWidgets.appendApplicationTopBar(
            buf, this.hitRegions, typeface, 28.0, 48.0, 1224.0,
            "Performance & dynamics", "Live chassis telemetry & drive profile",
            config.hoveredCommand === HmiCommand.AndroidNavigateBack, HmiCommand.AndroidNavigateBack, accent);

        const drives = [
            { prof: 0, cmd: HmiCommand.SelectDriveComfort, label: "Comfort" },
            { prof: 1, cmd: HmiCommand.SelectDriveSport,   label: "Sport" },
            { prof: 2, cmd: HmiCommand.SelectDriveTrack,   label: "Track" },
            { prof: 3, cmd: HmiCommand.SelectDriveDrift,   label: "Drift" },
        ];
        for (let i = 0; i < 4; i++)
        {
            const d = drives[i];
            GraphicalInterfaceWidgets.appendFilterChip(
                buf, this.hitRegions, typeface, d.cmd,
                114.0 + i * 144.0, 134.0, 132.0, 40.0, d.label,
                config.driveProfile === d.prof, config.hoveredCommand === d.cmd, accent);
        }

        GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
            centerX: 416.0, centerY: 368.0, widthPx: 776.0, heightPx: 384.0, cornerRadiusPx: 26.0,
            primaryTint: [0.09, 0.11, 0.16, 0.98], secondaryTint: [0.07, 0.09, 0.13, 0.98],
        });
        GaugeComponents.appendText(
            buf, typeface,
            `Power ${Math.round(reading.enginePowerKw ?? 0)} kW    Torque ${Math.round(reading.engineTorqueNm ?? 0)} Nm    Boost ${(reading.turboBoostBar ?? 0).toFixed(2)} bar`,
            64.0, 212.0, 16.0, [0.95, 0.97, 1.0, 1.0], "left", 0.2);

        for (let ch = 0; ch < 4; ch++)
        {
            const rowY = 278.0 + ch * 74.0;
            GaugeComponents.appendOscilloscopeStrip(
                buf, 416.0, rowY, 696.0, 54.0, (ch + 0.5) / 4.0, 1.8, 0.22,
                accent, [accent[0], accent[1], accent[2], 0.22]);
        }

        GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
            centerX: 1038.0, centerY: 368.0, widthPx: 428.0, heightPx: 384.0, cornerRadiusPx: 26.0,
            primaryTint: [0.09, 0.11, 0.16, 0.98], secondaryTint: [0.07, 0.09, 0.13, 0.98],
        });
        GaugeComponents.appendCollimatedReticle(
            buf, 1038.0, 344.0, 108.0, 1.8,
            (reading.lateralG ?? 0.0) * 56.0, -(reading.longitudinalG ?? 0.0) * 56.0, 9.0,
            [0.34, 0.44, 0.60, 0.75], accent);
        GaugeComponents.appendText(buf, typeface, "Friction circle  (1.5 G)", 1038.0, 504.0, 14.0, [0.76, 0.84, 0.94, 0.94], "center", 0.2);

        const chassisSw = [
            { cmd: HmiCommand.ToggleStabilityEsc, label: "Stability ESC", val: config.stabilityControlEnabled, cx: 224.0 },
            { cmd: HmiCommand.ToggleTractionTcs,  label: "Traction TCS",  val: config.tractionControlEnabled,  cx: 640.0 },
            { cmd: HmiCommand.ToggleAeroWing,     label: "Active aero",   val: config.activeAeroEnabled,       cx: 1056.0 },
        ];
        for (const cs of chassisSw)
        {
            appendRowSettingContainer(buf, typeface, cs.cx, 608.0, 392.0, 62.0, cs.label, "");
            GraphicalInterfaceWidgets.appendToggleSwitch(buf, this.hitRegions, cs.cmd, {
                centerX: cs.cx + 148.0, centerY: 608.0,
                engagedActive: cs.val, hoveredFocus: config.hoveredCommand === cs.cmd, activeTrackTint: accent,
            });
        }
    }

    encodeCabinClimatePage(buf, typeface, reading, config, accent)
    {
        GraphicalInterfaceWidgets.appendApplicationTopBar(
            buf, this.hitRegions, typeface, 28.0, 48.0, 1224.0,
            "Cabin climate", "Dual-zone HEPA laminar airflow & seat comfort",
            config.hoveredCommand === HmiCommand.AndroidNavigateBack, HmiCommand.AndroidNavigateBack, accent);

        GaugeComponents.appendStudioMeshViewport(buf, 640.0, 284.0, 1224.0, 348.0, 28.0, false, 0.16);

        const tSec = reading.elapsedSeconds ?? 0.0;
        for (let st = -2; st <= 2; st++)
        {
            const baseY = 284.0 + st * 42.0;
            const wave  = 18.0 * Math.sin(tSec * 2.4 + st * 0.8);
            GaugeComponents.appendQuadraticBezier(
                buf, 320.0, baseY, 640.0, baseY + wave, 960.0, baseY - wave * 0.6,
                3.0, [0.42, 0.82, 1.00, 0.60], [1.00, 0.64, 0.48, 0.45]);
        }

        GaugeComponents.appendText(buf, typeface, "Driver zone", 180.0, 196.0, 15.0, [0.70, 0.80, 0.94, 0.95], "center", 0.2);
        GraphicalInterfaceWidgets.appendDegreeTemperatureText(buf, typeface, config.driverCabinCelsius, 180.0, 266.0, 56.0, [0.97, 0.99, 1.0, 1.0]);

        GaugeComponents.appendText(buf, typeface, "Passenger zone", 1100.0, 196.0, 15.0, [0.70, 0.80, 0.94, 0.95], "center", 0.2);
        GraphicalInterfaceWidgets.appendDegreeTemperatureText(buf, typeface, config.passengerCabinCelsius, 1100.0, 266.0, 56.0, [0.97, 0.99, 1.0, 1.0]);

        const controls = [
            { cmd: HmiCommand.ToggleSeatHeatLeft,  cx: 234.0,  label: `Driver seat heat  (${config.driverSeatHeatLevel})`,    on: config.driverSeatHeatLevel > 0 },
            { cmd: HmiCommand.FanSpeedStep,        cx: 640.0,  label: `Cabin blower speed  (${config.blowerFanLevel})`,       on: config.blowerFanLevel > 0 },
            { cmd: HmiCommand.ToggleSeatHeatRight, cx: 1046.0, label: `Passenger seat heat  (${config.passengerSeatHeatLevel})`, on: config.passengerSeatHeatLevel > 0 },
        ];
        for (const c of controls)
        {
            GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, c.cmd, {
                centerX: c.cx, centerY: 548.0, widthPx: 376.0, heightPx: 68.0,
                labelText: c.label, selectedActive: c.on,
                hoveredFocus: config.hoveredCommand === c.cmd, accentTint: accent, textScalePx: 15.0,
            });
        }
    }

    encodeCameraTelemetryPage(buf, typeface, reading, config, accent)
    {
        GraphicalInterfaceWidgets.appendApplicationTopBar(
            buf, this.hitRegions, typeface, 28.0, 48.0, 1224.0,
            "Surround cameras", "HDR wide-angle park assist & trajectory guide",
            config.hoveredCommand === HmiCommand.AndroidNavigateBack, HmiCommand.AndroidNavigateBack, accent);

        GaugeComponents.appendAuxiliaryCameraRegion(buf, 640.0, 344.0, 1224.0, 456.0, 26.0, true);
        const steerOff = (reading.steeringNormalized ?? 0.0) * 140.0;
        GaugeComponents.appendQuadraticBezier(
            buf, 420.0, 546.0, 470.0 + steerOff * 0.45, 410.0, 520.0 + steerOff, 290.0,
            3.2, [0.28, 0.92, 0.64, 0.88], [0.98, 0.84, 0.26, 0.65]);
        GaugeComponents.appendQuadraticBezier(
            buf, 860.0, 546.0, 810.0 + steerOff * 0.45, 410.0, 760.0 + steerOff, 290.0,
            3.2, [0.28, 0.92, 0.64, 0.88], [0.98, 0.84, 0.26, 0.65]);

        const views = [
            { src: 0, cmd: HmiCommand.CameraSourceFront,    label: "Front wide" },
            { src: 1, cmd: HmiCommand.CameraSourceRear,     label: "Rear trajectory" },
            { src: 2, cmd: HmiCommand.CameraSourceBirdsEye, label: "360 Top-down" },
        ];
        for (let i = 0; i < 3; i++)
        {
            const v = views[i];
            GraphicalInterfaceWidgets.appendFilterChip(
                buf, this.hitRegions, typeface, v.cmd,
                420.0 + i * 220.0, 612.0, 196.0, 42.0, v.label,
                config.cameraSource === v.src, config.hoveredCommand === v.cmd, accent);
        }
    }

    encodeMediaAcousticsPage(buf, typeface, reading, config, accent)
    {
        GraphicalInterfaceWidgets.appendApplicationTopBar(
            buf, this.hitRegions, typeface, 28.0, 48.0, 1224.0,
            "Bluetooth music & radio", "24-channel Dolby Atmos & FM digital tuner",
            config.hoveredCommand === HmiCommand.AndroidNavigateBack, HmiCommand.AndroidNavigateBack, accent);

        const track = kAudioPlaylist[config.mediaTrackIndex % kAudioPlaylist.length];

        // Left: Lossless Streaming Player
        GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
            centerX: 436.0, centerY: 374.0, widthPx: 816.0, heightPx: 540.0, cornerRadiusPx: 28.0,
            primaryTint: [0.11, 0.10, 0.19, 0.98], secondaryTint: [0.08, 0.08, 0.14, 0.98],
        });
        GraphicalInterfaceWidgets.appendSquircleApplicationIcon(buf, null, typeface, HmiCommand.None, {
            centerX: 138.0, centerY: 214.0, dimensionPx: 112.0, motif: ApplicationIconMotif.HeadphoneAudio,
        });
        GaugeComponents.appendText(buf, typeface, track.title, 224.0, 186.0, 26.0, [0.98, 0.99, 1.0, 1.0], "left", 0.2);
        GaugeComponents.appendText(buf, typeface, `${track.artist}  |  ${track.codec}`, 224.0, 224.0, 15.0, [0.74, 0.76, 0.92, 0.94], "left", 0.2);

        GraphicalInterfaceWidgets.registerInteractiveZone(this.hitRegions, HmiCommand.SliderMediaProgressScrub, 436.0, 304.0, 720.0, 32.0);
        GraphicalInterfaceWidgets.appendContinuousSlider(buf, {
            centerX: 436.0, centerY: 304.0, trackWidthPx: 720.0,
            normalizedFraction01: config.mediaTrackProgress01, activeTrackTint: accent,
        });

        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.MediaPlayPause, {
            centerX: 364.0, centerY: 368.0, widthPx: 148.0, heightPx: 48.0,
            labelText: config.mediaPlaying ? "Pause" : "Play", filledPrimary: true,
            hoveredFocus: config.hoveredCommand === HmiCommand.MediaPlayPause, accentTint: accent, textScalePx: 15.0,
        });
        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.MediaNextTrack, {
            centerX: 528.0, centerY: 368.0, widthPx: 148.0, heightPx: 48.0,
            labelText: "Next track", hoveredFocus: config.hoveredCommand === HmiCommand.MediaNextTrack,
            accentTint: accent, textScalePx: 15.0,
        });

        // Interactive 2D Soundstage Balance Pad
        GraphicalInterfaceWidgets.registerInteractiveZone(this.hitRegions, HmiCommand.SoundstagePadTouch, 436.0, 524.0, 720.0, 176.0);
        GaugeComponents.appendCollimatedReticle(
            buf, 436.0, 524.0, 72.0, 1.6,
            (config.cabinBalanceX ?? 0.0) * 52.0, (config.cabinFadeY ?? -0.08) * 52.0, 8.5,
            [0.36, 0.44, 0.62, 0.72], accent);
        GaugeComponents.appendText(buf, typeface, "Cabin soundstage focus  (tap to position)", 436.0, 622.0, 12.5, [0.68, 0.76, 0.88, 0.9], "center", 0.2);

        // Right: FM Digital Radio Tuner
        GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
            centerX: 1058.0, centerY: 374.0, widthPx: 388.0, heightPx: 540.0, cornerRadiusPx: 28.0,
            primaryTint: [0.10, 0.12, 0.17, 0.98], secondaryTint: [0.08, 0.09, 0.13, 0.98],
        });
        GraphicalInterfaceWidgets.appendSquircleApplicationIcon(buf, null, typeface, HmiCommand.None, {
            centerX: 1058.0, centerY: 196.0, dimensionPx: 76.0, motif: ApplicationIconMotif.RadioDial,
        });
        GaugeComponents.appendText(
            buf, typeface, `${config.radioFrequencyMhz.toFixed(1)} MHz`,
            1058.0, 294.0, 38.0, [0.98, 0.99, 1.0, 1.0], "center", 0.4);
        GaugeComponents.appendText(buf, typeface, "DAB+ Digital  |  Frontier Lounge FM", 1058.0, 344.0, 13.5, accent, "center", 0.2);

        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.RadioStepStationDown, {
            centerX: 974.0, centerY: 424.0, widthPx: 138.0, heightPx: 46.0,
            labelText: "<  Seek", hoveredFocus: config.hoveredCommand === HmiCommand.RadioStepStationDown, accentTint: accent,
        });
        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.RadioStepStationUp, {
            centerX: 1142.0, centerY: 424.0, widthPx: 138.0, heightPx: 46.0,
            labelText: "Seek  >", hoveredFocus: config.hoveredCommand === HmiCommand.RadioStepStationUp, accentTint: accent,
        });
    }

    encodeAppearanceThemePage(buf, typeface, config, accent)
    {
        GraphicalInterfaceWidgets.appendApplicationTopBar(
            buf, this.hitRegions, typeface, 28.0, 48.0, 1224.0,
            "Wallpaper & style", "Material You dynamic palette & instrument cluster dial",
            config.hoveredCommand === HmiCommand.AndroidNavigateBack, HmiCommand.AndroidNavigateBack, accent);

        const clusterNames = ["Sport Chrono", "Apex Ribbon", "Luxury Filigree", "Cobalt Dual-Dial", "Grand Tourer"];
        for (let i = 0; i < 5; i++)
        {
            const cmd = HmiCommand.ThemeSelectCluster0 + i;
            const cx  = 164.0 + i * 238.0;
            const sel = config.clusterTheme === i;
            GraphicalInterfaceWidgets.registerInteractiveZone(this.hitRegions, cmd, cx, 260.0, 220.0, 240.0);
            GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
                centerX: cx, centerY: 260.0, widthPx: 220.0, heightPx: 240.0, cornerRadiusPx: 24.0,
                outlineThicknessPx: sel ? 2.0 : 0.0,
                primaryTint: sel ? [0.14, 0.19, 0.29, 0.98] : [0.095, 0.115, 0.16, 0.96],
                secondaryTint: sel ? accent : [0.08, 0.095, 0.135, 0.96],
            });
            GraphicalInterfaceWidgets.appendSquircleApplicationIcon(buf, null, typeface, HmiCommand.None, {
                centerX: cx, centerY: 218.0, dimensionPx: 68.0, motif: ApplicationIconMotif.ChronoGauge,
            });
            GaugeComponents.appendText(buf, typeface, clusterNames[i], cx, 296.0, 14.5, [0.96, 0.98, 1.0, 1.0], "center", 0.2);
            GaugeComponents.appendText(
                buf, typeface, sel ? "Active cluster" : "Tap to apply",
                cx, 326.0, 12.5, sel ? accent : [0.60, 0.68, 0.80, 0.9], "center", 0.2);
        }

        appendRowSettingContainer(buf, typeface, 640.0, 468.0, 1224.0, 92.0, "Material You dynamic color", "Applies across Android status pills, switches, sliders & cabin LEDs");
        for (let sw = 0; sw < 5; sw++)
        {
            const swCmd  = HmiCommand.SelectAmbientSwatch0 + sw;
            const swTint = GraphicalInterfaceWidgets.queryAmbientAccentTint(sw);
            const swCx   = 920.0 + sw * 68.0;
            GraphicalInterfaceWidgets.registerInteractiveZone(this.hitRegions, swCmd, swCx, 468.0, 54.0, 54.0);
            if (config.cabinAmbientColorIndex === sw)
            {
                GaugeComponents.appendCircularArc(buf, {
                    centerX: swCx, centerY: 468.0, innerRadiusPx: 21.0, outerRadiusPx: 24.0,
                    startAngleRad: 0.0, sweepAngleRad: 2.0 * kPi, roundCaps: false,
                    startColor: [0.97, 0.99, 1.0, 1.0], endColor: [0.97, 0.99, 1.0, 1.0],
                });
            }
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: swCx, centerY: 468.0, widthPx: 36.0, heightPx: 36.0, cornerRadiusPx: 18.0,
                primaryColor: swTint, secondaryColor: swTint,
            });
        }

        GraphicalInterfaceWidgets.appendCommandCapsule(buf, this.hitRegions, typeface, HmiCommand.ThemeCycleDashWidgets, {
            centerX: 640.0, centerY: 598.0, widthPx: 320.0, heightPx: 46.0,
            labelText: "Cycle passenger dashboard complication",
            hoveredFocus: config.hoveredCommand === HmiCommand.ThemeCycleDashWidgets, accentTint: accent,
        });
    }

    encodeTelemetryStoragePage(buf, typeface, reading, config, accent)
    {
        GraphicalInterfaceWidgets.appendApplicationTopBar(
            buf, this.hitRegions, typeface, 28.0, 48.0, 1224.0,
            "Files & drive recorder", "NVMe dashcam clips & telemetry logs  (164 GB free of 256 GB)",
            config.hoveredCommand === HmiCommand.AndroidNavigateBack, HmiCommand.AndroidNavigateBack, accent);

        const files = [
            { name: "Alpine_Pass_HDR_FrontCam.mp4",    meta: "4K 60fps HEVC  |  1.84 GB  |  Today 10:18" },
            { name: "Telemetry_Session_Stint01.csv",   meta: "100 Hz CAN-FD  |  42 MB    |  Today 09:54" },
            { name: "Lossless_Cabin_Playlist.flac",    meta: "24-bit 96 kHz  |  612 MB   |  Nov 29" },
            { name: "Surround_Sentry_Event_04.mp4",    meta: "4-Cam Ring     |  920 MB   |  Nov 28" },
            { name: "Custom_Cluster_Profile_GT.json",  meta: "Theme Preset   |  18 KB    |  Nov 27" },
        ];
        for (let i = 0; i < 5; i++)
        {
            const cmd = HmiCommand.StorageSelectSlot0 + i;
            const cy  = 160.0 + i * 96.0;
            const sel = (config.storageSelectedIndex % 5) === i;
            GraphicalInterfaceWidgets.registerInteractiveZone(this.hitRegions, cmd, 434.0, cy, 812.0, 82.0);
            GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
                centerX: 434.0, centerY: cy, widthPx: 812.0, heightPx: 82.0, cornerRadiusPx: 20.0,
                outlineThicknessPx: sel ? 1.6 : 0.0,
                primaryTint: sel ? [0.13, 0.18, 0.28, 0.98] : [0.095, 0.115, 0.16, 0.96],
                secondaryTint: sel ? accent : [0.08, 0.095, 0.135, 0.96],
                elevatedShadow: false,
            });
            GraphicalInterfaceWidgets.appendSquircleApplicationIcon(buf, null, typeface, HmiCommand.None, {
                centerX: 82.0, centerY: cy, dimensionPx: 50.0, motif: ApplicationIconMotif.FolderDirectory,
            });
            GaugeComponents.appendText(buf, typeface, files[i].name, 126.0, cy - 12.0, 15.0, [0.96, 0.98, 1.0, 1.0], "left", 0.2);
            GaugeComponents.appendText(buf, typeface, files[i].meta, 126.0, cy + 14.0, 12.0, [0.64, 0.72, 0.84, 0.92], "left", 0.15);
        }

        const selIdx = config.storageSelectedIndex % 5;
        GraphicalInterfaceWidgets.appendSurfaceContainer(buf, {
            centerX: 1056.0, centerY: 352.0, widthPx: 392.0, heightPx: 468.0, cornerRadiusPx: 26.0,
            primaryTint: [0.095, 0.115, 0.162, 0.98], secondaryTint: [0.075, 0.092, 0.132, 0.98],
        });
        GraphicalInterfaceWidgets.appendSquircleApplicationIcon(buf, null, typeface, HmiCommand.None, {
            centerX: 1056.0, centerY: 208.0, dimensionPx: 84.0, motif: ApplicationIconMotif.FolderDirectory,
        });
        GaugeComponents.appendText(buf, typeface, files[selIdx].name, 1056.0, 286.0, 14.0, [0.96, 0.98, 1.0, 1.0], "center", 0.15);
        GaugeComponents.appendText(buf, typeface, files[selIdx].meta, 1056.0, 318.0, 12.0, accent, "center", 0.15);
        GraphicalInterfaceWidgets.appendContinuousSlider(buf, {
            centerX: 1056.0, centerY: 424.0, trackWidthPx: 312.0,
            normalizedFraction01: 0.36, activeTrackTint: accent,
        });
        GaugeComponents.appendText(buf, typeface, "NVMe storage: 92 GB used  |  164 GB free", 1056.0, 462.0, 12.5, [0.68, 0.76, 0.88, 0.92], "center", 0.15);
    }
}
