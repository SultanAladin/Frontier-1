/*============================================================================================================================================
                                                CENTERCONSOLEHMIENCODER.JS
============================================================================================================================================*/
// 🧩 Modular GPU primitive encoder & touch hit-tester for Surface 3: Android-Automotive Tablet HMI OS & App Suite (1280x720)

import { GaugeComponents, SpringDamperSolver, resolveProfileAccent } from "../Runtime/ModularGaugeComponents.js";
import { LauncherSquirclePictogram, ReusableHmiAppWidgets } from "../Runtime/ReusableHmiAppWidgets.js";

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
    ThemeStudioApp:       10,
    TelemetryStorageApp:  11,
});

export const HmiCommand = Object.freeze({
    None:                       0,
    SelectPageNavigation:       1,
    SelectPageDynamics:         2,
    SelectPageClimate:          3,
    SelectPageCamera:           4,
    SelectPageMedia:            5,
    SelectProfileComfort:       6,
    SelectProfileSport:         7,
    SelectProfileTrack:         8,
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
    FanSpeedCycle:              19,
    SeatHeatLeftCycle:          20,
    SeatHeatRightCycle:         21,
    MediaPlayPause:             22,
    MediaNextTrack:             23,
    MapZoomIn:                  24,
    MapZoomOut:                 25,
    SoundstagePadTouch:         26,
    OpenAppLauncherGrid:        27,
    AndroidNavigateBack:        28,
    LaunchCarCustomizerApp:     29,
    LaunchEditorialFeedApp:     30,
    LaunchAppMarketStore:       31,
    LaunchArcadeGameApp:        32,
    LaunchThemeStudioApp:       33,
    LaunchStorageFilesApp:      34,
    SelectCustomizerLighting:   35,
    SelectCustomizerSuspension: 36,
    SelectCustomizerSeating:    37,
    CycleHeadlampMode:          38,
    ToggleDaytimeSignature:     39,
    ToggleWelcomeCarpet:        40,
    SelectAmbientSwatch0:       41,
    SelectAmbientSwatch1:       42,
    SelectAmbientSwatch2:       43,
    SelectAmbientSwatch3:       44,
    SelectAmbientSwatch4:       45,
    SelectRideHeightLow:        46,
    SelectRideHeightNormal:     47,
    SelectRideHeightLift:       48,
    ToggleAntiRollBar:          49,
    SelectSeatingSport:         50,
    SelectSeatingLounge:        51,
    SelectSeatingCargo:         52,
    SelectSeatingCamp:          53,
    SeatReclineDecrease:        54,
    SeatReclineIncrease:        55,
    SeatSlideForward:           56,
    SeatSlideRearward:          57,
    CycleSeatMassageMode:       58,
    FeedPreviousStory:          59,
    FeedNextStory:              60,
    FeedToggleLike:             61,
    FeedToggleBookmark:         62,
    FeedToggleReader:           63,
    MarketFilterAll:            64,
    MarketFilterDriving:        65,
    MarketFilterMedia:          66,
    MarketActionSlot0:          67,
    MarketActionSlot1:          68,
    MarketActionSlot2:          69,
    MarketActionSlot3:          70,
    MarketActionSlot4:          71,
    MarketActionSlot5:          72,
    ArcadeSteerLeft:            73,
    ArcadeSteerRight:           74,
    ArcadeTriggerBoost:         75,
    ArcadePlayAgain:            76,
    ThemeSelectCluster0:        77,
    ThemeSelectCluster1:        78,
    ThemeSelectCluster2:        79,
    ThemeSelectCluster3:        80,
    ThemeSelectCluster4:        81,
    ThemeCycleDashWidgets:      82,
    RadioStepStationDown:       83,
    RadioStepStationUp:         84,
    StorageSelectSlot0:         85,
    StorageSelectSlot1:         86,
    StorageSelectSlot2:         87,
    StorageSelectSlot3:         88,
    StorageSelectSlot4:         89,
});

function tempHeatColor(c)
{
    if (c < 70.0) return [0.24, 0.76, 0.98, 0.95];
    if (c < 98.0) return [0.24, 0.88, 0.54, 0.95];
    if (c < 112.0) return [0.98, 0.72, 0.20, 0.96];
    return [0.98, 0.30, 0.28, 0.98];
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
            this.waveformRgba8[i * 4]     = 40;
            this.waveformRgba8[i * 4 + 1] = 40;
            this.waveformRgba8[i * 4 + 2] = 40;
            this.waveformRgba8[i * 4 + 3] = 255;
        }
        this.sampleAccumSec   = 0.0;
        this.hitRegions       = [];
        this.pageSlideSpring  = new SpringDamperSolver(24.0, 0.88, HmiPageId.AppLauncherHome);
        this.arcadeLaneSpring = new SpringDamperSolver(26.0, 0.86, 1.0);
    }

    static ensureAppConfigDefaults(config)
    {
        if (config.customizerSection === undefined)        config.customizerSection = 0; // 0=Lights, 1=Suspension, 2=Seating
        if (config.headlampMode === undefined)             config.headlampMode = 2;      // 0=Off, 1=Low, 2=Matrix, 3=Laser
        if (config.daytimeSignatureAmber === undefined)    config.daytimeSignatureAmber = false;
        if (config.welcomeLightCarpetActive === undefined) config.welcomeLightCarpetActive = true;
        if (config.cabinAmbientColorIndex === undefined)   config.cabinAmbientColorIndex = 0;
        if (config.rideHeightPreset === undefined)         config.rideHeightPreset = 1;  // 0=-20mm, 1=0mm, 2=+30mm
        if (config.antiRollFirmActive === undefined)       config.antiRollFirmActive = true;
        if (config.seatingPreset === undefined)            config.seatingPreset = 0;     // 0=Sport, 1=Lounge, 2=Cargo, 3=Camp
        if (config.seatReclineDegrees === undefined)       config.seatReclineDegrees = 20.0;
        if (config.seatSlideNormalized === undefined)      config.seatSlideNormalized = 0.50;
        if (config.seatMassageMode === undefined)          config.seatMassageMode = 1;
        if (config.feedArticleIndex === undefined)         config.feedArticleIndex = 0;
        if (config.feedReaderExpanded === undefined)       config.feedReaderExpanded = false;
        if (config.feedLikedMask === undefined)            config.feedLikedMask = 0x02;
        if (config.feedSavedMask === undefined)            config.feedSavedMask = 0x01;
        if (config.marketCategoryIndex === undefined)      config.marketCategoryIndex = 0;
        if (config.marketInstalledMask === undefined)      config.marketInstalledMask = 0x05;
        if (config.marketDownloadingSlot === undefined)    config.marketDownloadingSlot = -1;
        if (config.marketDownloadProgress01 === undefined) config.marketDownloadProgress01 = 0.0;
        if (config.arcadePlayerLane === undefined)         config.arcadePlayerLane = 1;
        if (config.arcadeRoundOver === undefined)          config.arcadeRoundOver = false;
        if (config.arcadeScorePoints === undefined)        config.arcadeScorePoints = 0;
        if (config.arcadeBestPoints === undefined)         config.arcadeBestPoints = 1280;
        if (config.arcadeShieldCount === undefined)        config.arcadeShieldCount = 3;
        if (!Array.isArray(config.arcadeTrafficProgress01))config.arcadeTrafficProgress01 = [0.10, 0.46, 0.78];
        if (!Array.isArray(config.arcadeTrafficLane))      config.arcadeTrafficLane = [0, 2, 0];
        if (config.arcadeBonusOrbProgress01 === undefined) config.arcadeBonusOrbProgress01 = 0.30;
        if (config.arcadeBonusOrbLane === undefined)       config.arcadeBonusOrbLane = 1;
        if (config.arcadeRoadScroll01 === undefined)       config.arcadeRoadScroll01 = 0.0;
        if (config.arcadeBoostRemainingSec === undefined)  config.arcadeBoostRemainingSec = 0.0;
        if (config.arcadeHitCooldownSec === undefined)     config.arcadeHitCooldownSec = 0.0;
        if (config.arcadeSpawnSeed === undefined)          config.arcadeSpawnSeed = 0x5A17C3;
        if (config.radioFrequencyMhz === undefined)        config.radioFrequencyMhz = 98.4;
        if (config.storageSelectedSlot === undefined)      config.storageSelectedSlot = 0;
    }

    static advanceApplicationTimeline(deltaSeconds, config)
    {
        CenterConsoleHmiEncoder.ensureAppConfigDefaults(config);
        const dt = Math.min(0.05, Math.max(0.0, deltaSeconds));

        if (config.marketDownloadingSlot >= 0 && config.marketDownloadingSlot < 6)
        {
            config.marketDownloadProgress01 += dt * 0.68;
            if (config.marketDownloadProgress01 >= 1.0)
            {
                config.marketInstalledMask |= (1 << config.marketDownloadingSlot);
                config.marketDownloadingSlot    = -1;
                config.marketDownloadProgress01 = 0.0;
            }
        }

        if (config.activePage === HmiPageId.ArcadeRacerApp && !config.arcadeRoundOver)
        {
            if (config.arcadeBoostRemainingSec > 0.0)
                config.arcadeBoostRemainingSec = Math.max(0.0, config.arcadeBoostRemainingSec - dt);
            if (config.arcadeHitCooldownSec > 0.0)
                config.arcadeHitCooldownSec = Math.max(0.0, config.arcadeHitCooldownSec - dt);

            const speedScale = (config.arcadeBoostRemainingSec > 0.0) ? 0.78 : 0.44;
            config.arcadeRoadScroll01 = (config.arcadeRoadScroll01 + dt * speedScale * 3.4) % 1.0;

            const nextLaneRng = () => {
                config.arcadeSpawnSeed = (Math.imul(config.arcadeSpawnSeed, 1664525) + 1013904223) >>> 0;
                return ((config.arcadeSpawnSeed >>> 16) % 3);
            };

            for (let slot = 0; slot < 3; slot++)
            {
                let prog = config.arcadeTrafficProgress01[slot] + dt * speedScale * (0.72 + 0.14 * slot);

                if (prog >= 0.79 && prog <= 0.89 && config.arcadeTrafficLane[slot] === config.arcadePlayerLane)
                {
                    if (config.arcadeBoostRemainingSec > 0.0)
                    {
                        config.arcadeScorePoints += 75;
                        prog = 1.18;
                    }
                    else if (config.arcadeHitCooldownSec <= 0.0)
                    {
                        config.arcadeHitCooldownSec = 0.85;
                        if (config.arcadeShieldCount > 0) config.arcadeShieldCount--;
                        if (config.arcadeShieldCount === 0)
                        {
                            config.arcadeRoundOver  = true;
                            config.arcadeBestPoints = Math.max(config.arcadeBestPoints, config.arcadeScorePoints);
                        }
                    }
                }

                if (prog > 1.12)
                {
                    prog = -0.08;
                    let candidate = nextLaneRng();
                    const otherA  = config.arcadeTrafficLane[(slot + 1) % 3];
                    const otherB  = config.arcadeTrafficLane[(slot + 2) % 3];
                    if (otherA !== otherB && candidate !== otherA && candidate !== otherB)
                        candidate = otherA;
                    config.arcadeTrafficLane[slot] = candidate;
                    config.arcadeScorePoints += 30;
                    config.arcadeBestPoints = Math.max(config.arcadeBestPoints, config.arcadeScorePoints);
                }
                config.arcadeTrafficProgress01[slot] = prog;
            }

            config.arcadeBonusOrbProgress01 += dt * speedScale * 0.82;
            if (config.arcadeBonusOrbProgress01 >= 0.77 &&
                config.arcadeBonusOrbProgress01 <= 0.91 &&
                config.arcadeBonusOrbLane === config.arcadePlayerLane)
            {
                config.arcadeScorePoints       += 150;
                config.arcadeBoostRemainingSec  = 2.5;
                config.arcadeBonusOrbProgress01 = -0.22;
                config.arcadeBonusOrbLane       = nextLaneRng();
                config.arcadeBestPoints         = Math.max(config.arcadeBestPoints, config.arcadeScorePoints);
            }
            else if (config.arcadeBonusOrbProgress01 > 1.14)
            {
                config.arcadeBonusOrbProgress01 = -0.18;
                config.arcadeBonusOrbLane       = nextLaneRng();
            }
        }
    }

    advanceWaveformSamples(reading)
    {
        this.sampleAccumSec += reading.deltaSeconds;
        if (this.sampleAccumSec < 0.030) return false;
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

        const samples = [
            Math.max(0, Math.min(1, reading.speedKph / 300.0)),
            Math.max(0, Math.min(1, reading.engineRpm / Math.max(1000.0, reading.maximumRpm))),
            Math.max(0, Math.min(1, 0.5 + 0.35 * reading.lateralG)),
            Math.max(0, Math.min(1, reading.throttle01 * 0.75 + reading.brake01 * 0.25)),
        ];
        for (let row = 0; row < 4; row++)
        {
            const q   = Math.round(samples[row] * 255.0);
            const dst = (row * 64 + 63) * 4;
            this.waveformRgba8[dst]     = q;
            this.waveformRgba8[dst + 1] = q;
            this.waveformRgba8[dst + 2] = q;
            this.waveformRgba8[dst + 3] = 255;
        }
        return true;
    }

    registerButton(buf, typeface, cx, cy, w, h, label, sublabel, active, cmd, config, accent)
    {
        this.hitRegions.push({
            minX: cx - 0.5 * w, minY: cy - 0.5 * h,
            maxX: cx + 0.5 * w, maxY: cy + 0.5 * h,
            command: cmd,
        });
        GaugeComponents.appendInteractiveButton(buf, typeface, cx, cy, w, h, label, sublabel, active, config.hoveredCommand === cmd, accent);
    }

    resolveTouch(normU, normV)
    {
        const px = Math.max(0, Math.min(1, normU)) * 1280.0;
        const py = Math.max(0, Math.min(1, normV)) * 720.0;
        for (let i = this.hitRegions.length - 1; i >= 0; i--)
        {
            const r = this.hitRegions[i];
            if (px >= r.minX && px <= r.maxX && py >= r.minY && py <= r.maxY)
            {
                return { command: r.command, region: r, px, py };
            }
        }
        return { command: HmiCommand.None, region: null, px, py };
    }

    static applyTouchResult(hit, config)
    {
        CenterConsoleHmiEncoder.ensureAppConfigDefaults(config);
        const cmd = typeof hit === "number" ? hit : hit.command;

        switch (cmd)
        {
            case HmiCommand.SelectPageNavigation: config.activePage = HmiPageId.RouteNavigation; break;
            case HmiCommand.SelectPageDynamics:   config.activePage = HmiPageId.VehicleDynamics; break;
            case HmiCommand.SelectPageClimate:    config.activePage = HmiPageId.CabinClimate; break;
            case HmiCommand.SelectPageCamera:     config.activePage = HmiPageId.CameraTelemetry; break;
            case HmiCommand.SelectPageMedia:      config.activePage = HmiPageId.MediaAcoustics; break;
            case HmiCommand.SelectProfileComfort: config.driveProfile = 0; break;
            case HmiCommand.SelectProfileSport:   config.driveProfile = 1; break;
            case HmiCommand.SelectProfileTrack:   config.driveProfile = 2; break;
            case HmiCommand.SelectProfileDrift:   config.driveProfile = 3; break;
            case HmiCommand.CycleClusterTheme:    config.clusterTheme = (config.clusterTheme + 1) % 5; break;
            case HmiCommand.ToggleStabilityEsc:   config.stabilityControlEnabled = !config.stabilityControlEnabled; break;
            case HmiCommand.ToggleTractionTcs:    config.tractionControlEnabled = !config.tractionControlEnabled; break;
            case HmiCommand.ToggleAeroWing:       config.activeAeroEnabled = !config.activeAeroEnabled; break;
            case HmiCommand.ToggleWindshieldHud:  config.windshieldHudEnabled = !config.windshieldHudEnabled; break;
            case HmiCommand.DriverTempUp:         config.driverCabinCelsius = Math.min(28.0, config.driverCabinCelsius + 0.5); break;
            case HmiCommand.DriverTempDown:       config.driverCabinCelsius = Math.max(16.0, config.driverCabinCelsius - 0.5); break;
            case HmiCommand.PassengerTempUp:      config.passengerCabinCelsius = Math.min(28.0, config.passengerCabinCelsius + 0.5); break;
            case HmiCommand.PassengerTempDown:    config.passengerCabinCelsius = Math.max(16.0, config.passengerCabinCelsius - 0.5); break;
            case HmiCommand.FanSpeedCycle:        config.blowerFanLevel = (config.blowerFanLevel % 7) + 1; break;
            case HmiCommand.SeatHeatLeftCycle:    config.driverSeatHeatLevel = (config.driverSeatHeatLevel + 1) % 4; break;
            case HmiCommand.SeatHeatRightCycle:   config.passengerSeatHeatLevel = (config.passengerSeatHeatLevel + 1) % 4; break;
            case HmiCommand.MediaPlayPause:       config.mediaPlaying = !config.mediaPlaying; break;
            case HmiCommand.MediaNextTrack:       config.mediaTrackIndex = (config.mediaTrackIndex + 1) % 4; break;
            case HmiCommand.MapZoomIn:            config.navigationZoom = Math.min(1.85, config.navigationZoom + 0.20); break;
            case HmiCommand.MapZoomOut:           config.navigationZoom = Math.max(0.65, config.navigationZoom - 0.20); break;
            case HmiCommand.SoundstagePadTouch:
                if (hit && hit.region)
                {
                    const u = (hit.px - hit.region.minX) / Math.max(1.0, hit.region.maxX - hit.region.minX);
                    const v = (hit.py - hit.region.minY) / Math.max(1.0, hit.region.maxY - hit.region.minY);
                    config.cabinBalanceX = Math.max(-0.85, Math.min(0.85, (u - 0.5) * 2.0));
                    config.cabinFadeY    = Math.max(-0.85, Math.min(0.85, (v - 0.5) * 2.0));
                }
                break;

            case HmiCommand.OpenAppLauncherGrid:
                config.activePage = HmiPageId.AppLauncherHome;
                break;
            case HmiCommand.AndroidNavigateBack:
                if (config.activePage === HmiPageId.EditorialFeedApp && config.feedReaderExpanded)
                    config.feedReaderExpanded = false;
                else
                    config.activePage = HmiPageId.AppLauncherHome;
                break;
            case HmiCommand.LaunchCarCustomizerApp: config.activePage = HmiPageId.VehicleCustomizerApp; break;
            case HmiCommand.LaunchEditorialFeedApp: config.activePage = HmiPageId.EditorialFeedApp; break;
            case HmiCommand.LaunchAppMarketStore:   config.activePage = HmiPageId.ApplicationMarketApp; break;
            case HmiCommand.LaunchArcadeGameApp:    config.activePage = HmiPageId.ArcadeRacerApp; break;
            case HmiCommand.LaunchThemeStudioApp:   config.activePage = HmiPageId.ThemeStudioApp; break;
            case HmiCommand.LaunchStorageFilesApp:  config.activePage = HmiPageId.TelemetryStorageApp; break;

            case HmiCommand.SelectCustomizerLighting:   config.customizerSection = 0; break;
            case HmiCommand.SelectCustomizerSuspension: config.customizerSection = 1; break;
            case HmiCommand.SelectCustomizerSeating:    config.customizerSection = 2; break;
            case HmiCommand.CycleHeadlampMode:          config.headlampMode = (config.headlampMode + 1) % 4; break;
            case HmiCommand.ToggleDaytimeSignature:     config.daytimeSignatureAmber = !config.daytimeSignatureAmber; break;
            case HmiCommand.ToggleWelcomeCarpet:        config.welcomeLightCarpetActive = !config.welcomeLightCarpetActive; break;
            case HmiCommand.SelectAmbientSwatch0:
            case HmiCommand.SelectAmbientSwatch1:
            case HmiCommand.SelectAmbientSwatch2:
            case HmiCommand.SelectAmbientSwatch3:
            case HmiCommand.SelectAmbientSwatch4:
                config.cabinAmbientColorIndex = cmd - HmiCommand.SelectAmbientSwatch0;
                break;

            case HmiCommand.SelectRideHeightLow:    config.rideHeightPreset = 0; break;
            case HmiCommand.SelectRideHeightNormal: config.rideHeightPreset = 1; break;
            case HmiCommand.SelectRideHeightLift:   config.rideHeightPreset = 2; break;
            case HmiCommand.ToggleAntiRollBar:      config.antiRollFirmActive = !config.antiRollFirmActive; break;

            case HmiCommand.SelectSeatingSport:
                config.seatingPreset       = 0;
                config.seatReclineDegrees  = 18.0;
                config.seatSlideNormalized = 0.42;
                break;
            case HmiCommand.SelectSeatingLounge:
                config.seatingPreset       = 1;
                config.seatReclineDegrees  = 42.0;
                config.seatSlideNormalized = 0.78;
                config.seatMassageMode     = 1;
                break;
            case HmiCommand.SelectSeatingCargo:
                config.seatingPreset       = 2;
                config.seatReclineDegrees  = 22.0;
                config.seatSlideNormalized = 0.50;
                break;
            case HmiCommand.SelectSeatingCamp:
                config.seatingPreset       = 3;
                config.seatReclineDegrees  = 45.0;
                config.seatSlideNormalized = 0.85;
                config.seatMassageMode     = 2;
                break;
            case HmiCommand.SeatReclineDecrease:
                config.seatReclineDegrees = Math.max(14.0, config.seatReclineDegrees - 4.0);
                break;
            case HmiCommand.SeatReclineIncrease:
                config.seatReclineDegrees = Math.min(46.0, config.seatReclineDegrees + 4.0);
                break;
            case HmiCommand.SeatSlideForward:
                config.seatSlideNormalized = Math.max(0.0, config.seatSlideNormalized - 0.12);
                break;
            case HmiCommand.SeatSlideRearward:
                config.seatSlideNormalized = Math.min(1.0, config.seatSlideNormalized + 0.12);
                break;
            case HmiCommand.CycleSeatMassageMode:
                config.seatMassageMode = (config.seatMassageMode + 1) % 3;
                break;

            case HmiCommand.FeedPreviousStory:  config.feedArticleIndex = (config.feedArticleIndex + 3) % 4; break;
            case HmiCommand.FeedNextStory:      config.feedArticleIndex = (config.feedArticleIndex + 1) % 4; break;
            case HmiCommand.FeedToggleLike:     config.feedLikedMask ^= (1 << (config.feedArticleIndex % 4)); break;
            case HmiCommand.FeedToggleBookmark: config.feedSavedMask ^= (1 << (config.feedArticleIndex % 4)); break;
            case HmiCommand.FeedToggleReader:   config.feedReaderExpanded = !config.feedReaderExpanded; break;

            case HmiCommand.MarketFilterAll:     config.marketCategoryIndex = 0; break;
            case HmiCommand.MarketFilterDriving: config.marketCategoryIndex = 1; break;
            case HmiCommand.MarketFilterMedia:   config.marketCategoryIndex = 2; break;
            case HmiCommand.MarketActionSlot0:
            case HmiCommand.MarketActionSlot1:
            case HmiCommand.MarketActionSlot2:
            case HmiCommand.MarketActionSlot3:
            case HmiCommand.MarketActionSlot4:
            case HmiCommand.MarketActionSlot5:
            {
                const slot = cmd - HmiCommand.MarketActionSlot0;
                const bit  = (1 << slot);
                if ((config.marketInstalledMask & bit) !== 0)
                {
                    if (slot === 0)      config.activePage = HmiPageId.VehicleDynamics;
                    else if (slot === 1) config.activePage = HmiPageId.MediaAcoustics;
                    else if (slot === 2) config.activePage = HmiPageId.RouteNavigation;
                    else                 config.marketInstalledMask &= ~bit;
                }
                else if (config.marketDownloadingSlot !== slot)
                {
                    config.marketDownloadingSlot    = slot;
                    config.marketDownloadProgress01 = 0.04;
                }
                break;
            }

            case HmiCommand.ArcadeSteerLeft:
                config.arcadePlayerLane = Math.max(0, config.arcadePlayerLane - 1);
                break;
            case HmiCommand.ArcadeSteerRight:
                config.arcadePlayerLane = Math.min(2, config.arcadePlayerLane + 1);
                break;
            case HmiCommand.ArcadeTriggerBoost:
                if (!config.arcadeRoundOver) config.arcadeBoostRemainingSec = 2.2;
                break;
            case HmiCommand.ArcadePlayAgain:
                config.arcadeRoundOver          = false;
                config.arcadeShieldCount        = 3;
                config.arcadeScorePoints        = 0;
                config.arcadePlayerLane         = 1;
                config.arcadeTrafficProgress01  = [0.06, 0.42, 0.74];
                config.arcadeTrafficLane        = [0, 2, 0];
                config.arcadeBonusOrbProgress01 = 0.26;
                config.arcadeBonusOrbLane       = 1;
                config.arcadeBoostRemainingSec  = 0.0;
                config.arcadeHitCooldownSec     = 0.0;
                break;

            case HmiCommand.ThemeSelectCluster0:
            case HmiCommand.ThemeSelectCluster1:
            case HmiCommand.ThemeSelectCluster2:
            case HmiCommand.ThemeSelectCluster3:
            case HmiCommand.ThemeSelectCluster4:
                config.clusterTheme = cmd - HmiCommand.ThemeSelectCluster0;
                break;
            case HmiCommand.ThemeCycleDashWidgets:
                config.widgetLayout = ((config.widgetLayout || 0) + 1) % 8;
                break;

            case HmiCommand.RadioStepStationDown:
                config.radioFrequencyMhz -= 2.3;
                if (config.radioFrequencyMhz < 88.1) config.radioFrequencyMhz = 107.7;
                break;
            case HmiCommand.RadioStepStationUp:
                config.radioFrequencyMhz += 2.3;
                if (config.radioFrequencyMhz > 107.9) config.radioFrequencyMhz = 88.5;
                break;

            case HmiCommand.StorageSelectSlot0:
            case HmiCommand.StorageSelectSlot1:
            case HmiCommand.StorageSelectSlot2:
            case HmiCommand.StorageSelectSlot3:
            case HmiCommand.StorageSelectSlot4:
                config.storageSelectedSlot = cmd - HmiCommand.StorageSelectSlot0;
                break;

            default: break;
        }
    }

    encodeSurface(buf, typeface, reading, config)
    {
        CenterConsoleHmiEncoder.ensureAppConfigDefaults(config);
        buf.resetCycle();
        this.hitRegions.length = 0;

        const dt     = Math.min(0.05, Math.max(0.004, reading.deltaSeconds || 0.016));
        const accent = resolveProfileAccent(config.driveProfile);

        // 1. OS Frame
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 640.0, centerY: 360.0, widthPx: 1276.0, heightPx: 716.0,
            cornerRadiusPx: 24.0, borderThicknessPx: 2.0, gradientMode: 1.0,
            primaryColor: [0.055, 0.062, 0.074, 0.99], secondaryColor: [0.082, 0.090, 0.108, 0.99],
        });

        // 2. Top Status Bar
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 640.0, centerY: 28.0, widthPx: 1248.0, heightPx: 40.0,
            cornerRadiusPx: 12.0, borderThicknessPx: 1.0,
            primaryColor: [0.08, 0.09, 0.11, 0.95], secondaryColor: [0.18, 0.21, 0.26, 0.85],
        });
        GaugeComponents.appendText(buf, typeface, "FRONTIER VEHICLE OS  2.4", 34.0, 28.0, 15.0, accent, "left", 1.1, 0.03);
        GaugeComponents.appendText(
            buf, typeface, `${Math.round(reading.speedKph)} KM/H   |   ${Math.round(reading.engineRpm)} RPM   |   CABIN ${config.driverCabinCelsius.toFixed(1)}C   |   5G GPS`,
            1244.0, 28.0, 13.5, [0.80, 0.84, 0.90, 0.94], "right", 0.9);

        // 3. Left App Dock
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 100.0, centerY: 348.0, widthPx: 172.0, heightPx: 576.0,
            cornerRadiusPx: 18.0, borderThicknessPx: 1.2,
            primaryColor: [0.075, 0.082, 0.098, 0.95], secondaryColor: [0.18, 0.20, 0.25, 0.88],
        });
        const navSpecs = [
            [0, HmiCommand.SelectPageNavigation, "NAVIGATION", "VECTOR ROUTE"],
            [1, HmiCommand.SelectPageDynamics,   "DYNAMICS",   "CHASSIS & DYNO"],
            [2, HmiCommand.SelectPageClimate,    "CLIMATE",    "AIR & SEATS"],
            [3, HmiCommand.SelectPageCamera,     "CAMERAS",    "FEED & SCOPE"],
            [4, HmiCommand.SelectPageMedia,      "MEDIA",      "AUDIO STAGE"],
        ];
        for (let i = 0; i < 5; i++)
        {
            const s = navSpecs[i];
            this.registerButton(buf, typeface, 100.0, 112.0 + i * 82.0, 150.0, 68.0, s[2], s[3], config.activePage === s[0], s[1], config, accent);
        }

        const themeNames = ["SPORT G-MTR", "APEX HOCKEY", "GOLD MANDALA", "COBALT DUAL", "GT 10K WING"];
        this.registerButton(buf, typeface, 100.0, 526.0, 150.0, 54.0, "ALL APPS", "ANDROID GRID", config.activePage >= HmiPageId.AppLauncherHome, HmiCommand.OpenAppLauncherGrid, config, accent);
        this.registerButton(buf, typeface, 100.0, 592.0, 150.0, 50.0, "CLUSTER UI", themeNames[config.clusterTheme] || "SPORT G-MTR", false, HmiCommand.CycleClusterTheme, config, accent);

        // 4. Bottom Climate & Android OS Navigation Dock
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 640.0, centerY: 678.0, widthPx: 1248.0, heightPx: 56.0,
            cornerRadiusPx: 16.0, borderThicknessPx: 1.2,
            primaryColor: [0.075, 0.082, 0.098, 0.96], secondaryColor: [0.19, 0.22, 0.28, 0.90],
        });
        this.registerButton(buf, typeface, 58.0, 678.0, 50.0, 40.0, "-", "", false, HmiCommand.DriverTempDown, config, accent);
        GaugeComponents.appendText(buf, typeface, `DRV ${config.driverCabinCelsius.toFixed(1)}C`, 152.0, 678.0, 14.5, [0.94, 0.97, 1.0, 1.0], "center", 0.8, 0.03);
        this.registerButton(buf, typeface, 246.0, 678.0, 50.0, 40.0, "+", "", false, HmiCommand.DriverTempUp, config, accent);

        this.registerButton(buf, typeface, 366.0, 678.0, 118.0, 40.0, "< BACK", "", false, HmiCommand.AndroidNavigateBack, config, accent);
        this.registerButton(buf, typeface, 516.0, 678.0, 148.0, 40.0, "APPS HOME", "", config.activePage === HmiPageId.AppLauncherHome, HmiCommand.OpenAppLauncherGrid, config, accent);
        this.registerButton(buf, typeface, 694.0, 678.0, 156.0, 40.0, "CAR STUDIO", "", config.activePage === HmiPageId.VehicleCustomizerApp, HmiCommand.LaunchCarCustomizerApp, config, accent);
        this.registerButton(buf, typeface, 872.0, 678.0, 132.0, 40.0, `FAN ${config.blowerFanLevel}/7`, "", config.blowerFanLevel >= 4, HmiCommand.FanSpeedCycle, config, accent);

        this.registerButton(buf, typeface, 1030.0, 678.0, 50.0, 40.0, "-", "", false, HmiCommand.PassengerTempDown, config, accent);
        GaugeComponents.appendText(buf, typeface, `PAS ${config.passengerCabinCelsius.toFixed(1)}C`, 1126.0, 678.0, 14.5, [0.94, 0.97, 1.0, 1.0], "center", 0.8, 0.03);
        this.registerButton(buf, typeface, 1222.0, 678.0, 50.0, 40.0, "+", "", false, HmiCommand.PassengerTempUp, config, accent);

        // 5. Active Workspace (X = 198..1266, Y = 58..638) with smooth Android spring slide
        const smoothPage   = this.pageSlideSpring.advance(config.activePage, dt);
        const slideOffsetX = Math.max(-96.0, Math.min(96.0, (config.activePage - smoothPage) * 48.0));
        const ox = 202.0 + slideOffsetX;
        const oy = 62.0;

        buf.pushClipRegion(198.0, 58.0, 1266.0, 638.0);
        switch (config.activePage)
        {
            case HmiPageId.RouteNavigation:      this.encodeNavigationPage(buf, typeface, reading, config, accent, ox - 4.0, oy - 4.0); break;
            case HmiPageId.VehicleDynamics:      this.encodeDynamicsPage(buf, typeface, reading, config, accent, ox - 4.0, oy - 4.0); break;
            case HmiPageId.CabinClimate:         this.encodeClimatePage(buf, typeface, reading, config, accent, ox - 4.0, oy - 4.0); break;
            case HmiPageId.CameraTelemetry:      this.encodeCameraPage(buf, typeface, reading, config, accent, ox - 4.0, oy - 4.0); break;
            case HmiPageId.MediaAcoustics:       this.encodeMediaPage(buf, typeface, reading, config, accent, ox - 4.0, oy - 4.0); break;
            case HmiPageId.AppLauncherHome:      this.encodeAppLauncherPage(buf, typeface, reading, config, ox, oy); break;
            case HmiPageId.VehicleCustomizerApp: this.encodeVehicleCustomizerPage(buf, typeface, reading, config, ox, oy); break;
            case HmiPageId.EditorialFeedApp:     this.encodeEditorialFeedPage(buf, typeface, reading, config, ox, oy); break;
            case HmiPageId.ApplicationMarketApp: this.encodeApplicationMarketPage(buf, typeface, reading, config, ox, oy); break;
            case HmiPageId.ArcadeRacerApp:       this.encodeArcadeRacerPage(buf, typeface, reading, config, ox, oy, dt); break;
            case HmiPageId.ThemeStudioApp:       this.encodeThemeStudioPage(buf, typeface, reading, config, ox, oy); break;
            case HmiPageId.TelemetryStorageApp:  this.encodeTelemetryStoragePage(buf, typeface, reading, config, ox, oy); break;
            default:                             this.encodeAppLauncherPage(buf, typeface, reading, config, ox, oy); break;
        }
        buf.popClipRegion();
    }

    encodeAppLauncherPage(buf, typeface, reading, config, ox, oy)
    {
        const canvasW = 1054.0;
        const canvasH = 568.0;
        ReusableHmiAppWidgets.appendLauncherAuroraBackdrop(buf, ox + 4.0, oy + 2.0, canvasW, canvasH);

        GaugeComponents.appendText(
            buf, typeface, "ANDROID AUTOMOTIVE SUITE  //  SELECT APPLICATION",
            ox + 34.0, oy + 28.0, 12.5, [0.68, 0.84, 0.96, 0.92], "left", 1.4);

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: ox + canvasW - 46.0, centerY: oy + 28.0, widthPx: 16.0, heightPx: 7.0,
            cornerRadiusPx: 3.5, primaryColor: [0.94, 0.98, 1.00, 0.95], secondaryColor: [0.94, 0.98, 1.00, 0.95],
        });
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: ox + canvasW - 26.0, centerY: oy + 28.0, widthPx: 7.0, heightPx: 7.0,
            cornerRadiusPx: 3.5, primaryColor: [0.52, 0.64, 0.78, 0.55], secondaryColor: [0.52, 0.64, 0.78, 0.55],
        });

        const slots = [
            [LauncherSquirclePictogram.VehicleStudio,     HmiCommand.LaunchCarCustomizerApp, "CAR CONFIG"],
            [LauncherSquirclePictogram.EditorialBrowser,  HmiCommand.LaunchEditorialFeedApp, "FEED MAGAZINE"],
            [LauncherSquirclePictogram.MarketBag,         HmiCommand.LaunchAppMarketStore,   "MARKET STORE"],
            [LauncherSquirclePictogram.ArcadeGamepad,     HmiCommand.LaunchArcadeGameApp,    "GAME CENTER"],
            [LauncherSquirclePictogram.RadioTuner,        HmiCommand.SelectPageMedia,        "RADIO"],
            [LauncherSquirclePictogram.BluetoothNote,     HmiCommand.SelectPageMedia,        "BT MUSIC"],
            [LauncherSquirclePictogram.VinylPlatter,      HmiCommand.SelectPageMedia,        "MEDIA"],
            [LauncherSquirclePictogram.ThemePencils,      HmiCommand.LaunchThemeStudioApp,   "THEME"],
            [LauncherSquirclePictogram.FolderFiles,       HmiCommand.LaunchStorageFilesApp,  "FILE"],
            [LauncherSquirclePictogram.OpticalLens,       HmiCommand.SelectPageCamera,       "CAMERA IMAGE"],
            [LauncherSquirclePictogram.NavigationCompass, HmiCommand.SelectPageNavigation,   "BROWSER NAV"],
            [LauncherSquirclePictogram.CabinAirflow,      HmiCommand.SelectPageClimate,      "CLIMATE"],
        ];

        for (let i = 0; i < 12; i++)
        {
            const col = i % 4;
            const row = Math.floor(i / 4);
            const cx  = ox + 166.0 + col * 242.0;
            const cy  = oy + 124.0 + row * 170.0;
            ReusableHmiAppWidgets.appendLauncherSquircleIcon(
                buf, this.hitRegions, typeface,
                slots[i][1], slots[i][0], cx, cy, 90.0, slots[i][2],
                config.hoveredCommand === slots[i][1], reading.elapsedSeconds || 0.0);
        }
    }

    encodeVehicleCustomizerPage(buf, typeface, reading, config, ox, oy)
    {
        const ambientTint = ReusableHmiAppWidgets.queryCabinAmbientSwatch(config.cabinAmbientColorIndex);
        const elapsedS    = reading.elapsedSeconds || 0.0;

        ReusableHmiAppWidgets.appendAndroidApplicationHeader(
            buf, this.hitRegions, typeface, HmiCommand.AndroidNavigateBack,
            ox + 6.0, oy + 2.0, 1048.0,
            "CAR CONFIGURATION STUDIO", "LIGHTS  |  ADAPTIVE AIR SUSPENSION  |  SEATING ARRANGEMENT",
            ambientTint, config.hoveredCommand === HmiCommand.AndroidNavigateBack);

        this.registerButton(buf, typeface, ox + 654.0, oy + 28.0, 122.0, 36.0, "LIGHTS", "", config.customizerSection === 0, HmiCommand.SelectCustomizerLighting, config, ambientTint);
        this.registerButton(buf, typeface, ox + 788.0, oy + 28.0, 134.0, 36.0, "SUSPENSION", "", config.customizerSection === 1, HmiCommand.SelectCustomizerSuspension, config, ambientTint);
        this.registerButton(buf, typeface, ox + 934.0, oy + 28.0, 122.0, 36.0, "SEATING", "", config.customizerSection === 2, HmiCommand.SelectCustomizerSeating, config, ambientTint);

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: ox + 798.0, centerY: oy + 318.0, widthPx: 508.0, heightPx: 496.0,
            cornerRadiusPx: 18.0, borderThicknessPx: 1.0,
            primaryColor: [0.068, 0.080, 0.104, 0.96], secondaryColor: [0.18, 0.22, 0.30, 0.82],
        });

        if (config.customizerSection === 0)
        {
            ReusableHmiAppWidgets.appendVehicleLightingStudioDiagram(
                buf, typeface, ox + 268.0, oy + 318.0, 520.0, 496.0,
                config.headlampMode, config.daytimeSignatureAmber, config.welcomeLightCarpetActive, ambientTint, elapsedS);

            const beamLabels = ["OFF", "LOW BEAM", "MATRIX AUTO", "LASER HIGH"];
            GaugeComponents.appendText(buf, typeface, "EXTERIOR MATRIX PHOTONICS", ox + 568.0, oy + 98.0, 13.5, ambientTint, "left", 1.2);

            this.registerButton(buf, typeface, ox + 798.0, oy + 154.0, 460.0, 64.0, beamLabels[config.headlampMode % 4], "TAP TO STEP HEADLIGHT BEAM", config.headlampMode !== 0, HmiCommand.CycleHeadlampMode, config, ambientTint);
            this.registerButton(buf, typeface, ox + 680.0, oy + 242.0, 224.0, 62.0, config.daytimeSignatureAmber ? "AMBER GT DRL" : "ICE CYAN DRL", "DAYTIME SIGNATURE", config.daytimeSignatureAmber, HmiCommand.ToggleDaytimeSignature, config, [1.00, 0.72, 0.18, 1.0]);
            this.registerButton(buf, typeface, ox + 916.0, oy + 242.0, 224.0, 62.0, config.welcomeLightCarpetActive ? "CARPET ON" : "CARPET OFF", "DOOR LIGHT WINGS", config.welcomeLightCarpetActive, HmiCommand.ToggleWelcomeCarpet, config, ambientTint);

            GaugeComponents.appendText(buf, typeface, "64-COLOR CABIN AMBIENT MOOD", ox + 568.0, oy + 324.0, 13.5, ambientTint, "left", 1.2);

            const swatchNames = ["CYAN", "CORAL", "GOLD", "MINT", "VIOLET"];
            for (let sw = 0; sw < 5; sw++)
            {
                const sx     = ox + 614.0 + sw * 92.0;
                const sy     = oy + 398.0;
                const col    = ReusableHmiAppWidgets.queryCabinAmbientSwatch(sw);
                const picked = (config.cabinAmbientColorIndex % 5) === sw;
                const cmd    = HmiCommand.SelectAmbientSwatch0 + sw;

                this.hitRegions.push({ command: cmd, minX: sx - 40.0, minY: sy - 40.0, maxX: sx + 40.0, maxY: sy + 54.0 });
                GaugeComponents.appendRoundedPanel(buf, {
                    centerX: sx, centerY: sy,
                    widthPx: picked ? 66.0 : 56.0, heightPx: picked ? 66.0 : 56.0,
                    cornerRadiusPx: 18.0, borderThicknessPx: picked ? 3.0 : 1.0,
                    haloRadiusPx: picked ? 12.0 : 0.0,
                    primaryColor: col, secondaryColor: [1, 1, 1, 0.95],
                });
                GaugeComponents.appendText(buf, typeface, swatchNames[sw], sx, sy + 48.0, 10.5, picked ? col : [0.78, 0.84, 0.92, 0.85], "center", 0.8);
            }

            this.registerButton(buf, typeface, ox + 798.0, oy + 512.0, 460.0, 52.0, config.windshieldHudEnabled ? "WINDSHIELD AR PROJECTION: ACTIVE" : "WINDSHIELD AR PROJECTION: MUTED", "", config.windshieldHudEnabled, HmiCommand.ToggleWindshieldHud, config, ambientTint);
        }
        else if (config.customizerSection === 1)
        {
            const stiff01 = 0.30 + 0.22 * (config.driveProfile || 0);
            ReusableHmiAppWidgets.appendAdaptiveSuspensionSideRig(
                buf, typeface, ox + 268.0, oy + 318.0, 520.0, 496.0,
                config.rideHeightPreset, stiff01, config.activeAeroEnabled, elapsedS);

            GaugeComponents.appendText(buf, typeface, "AIR SPRING RIDE HEIGHT", ox + 568.0, oy + 96.0, 13.5, ambientTint, "left", 1.2);
            this.registerButton(buf, typeface, ox + 644.0, oy + 150.0, 146.0, 62.0, "LOW -20MM", "AERO TRACK", config.rideHeightPreset === 0, HmiCommand.SelectRideHeightLow, config, [1.00, 0.44, 0.28, 1.0]);
            this.registerButton(buf, typeface, ox + 798.0, oy + 150.0, 146.0, 62.0, "NORMAL 0MM", "GRAND TOUR", config.rideHeightPreset === 1, HmiCommand.SelectRideHeightNormal, config, ambientTint);
            this.registerButton(buf, typeface, ox + 952.0, oy + 150.0, 146.0, 62.0, "LIFT +30MM", "NOSE RAMP", config.rideHeightPreset === 2, HmiCommand.SelectRideHeightLift, config, [0.24, 0.94, 0.72, 1.0]);

            GaugeComponents.appendText(buf, typeface, "ADAPTIVE MAGNETORHEOLOGICAL DAMPERS", ox + 568.0, oy + 218.0, 13.0, ambientTint, "left", 1.1);
            this.registerButton(buf, typeface, ox + 644.0, oy + 270.0, 146.0, 60.0, "COMFORT", "30% PLUSH", config.driveProfile === 0, HmiCommand.SelectProfileComfort, config, [0.34, 0.80, 1.00, 1.0]);
            this.registerButton(buf, typeface, ox + 798.0, oy + 270.0, 146.0, 60.0, "SPORT", "68% TAUT", config.driveProfile === 1, HmiCommand.SelectProfileSport, config, [0.24, 0.92, 0.72, 1.0]);
            this.registerButton(buf, typeface, ox + 952.0, oy + 270.0, 146.0, 60.0, "TRACK", "92% RIGID", config.driveProfile === 2, HmiCommand.SelectProfileTrack, config, [1.00, 0.68, 0.20, 1.0]);

            GaugeComponents.appendSegmentedMeter(buf, ox + 798.0, oy + 344.0, 456.0, 22.0, 18, stiff01, 4.0, 4.0, false, [0.20, 0.86, 0.98, 1.0], [1.00, 0.44, 0.24, 1.0]);
            this.registerButton(buf, typeface, ox + 680.0, oy + 426.0, 224.0, 64.0, config.antiRollFirmActive ? "48V ROLL: FIRM" : "48V ROLL: SOFT", "ANTI-ROLL SWAY", config.antiRollFirmActive, HmiCommand.ToggleAntiRollBar, config, ambientTint);
            this.registerButton(buf, typeface, ox + 916.0, oy + 426.0, 224.0, 64.0, config.activeAeroEnabled ? "REAR WING: UP" : "REAR WING: DOWN", "ACTIVE DOWNFORCE", config.activeAeroEnabled, HmiCommand.ToggleAeroWing, config, [1.00, 0.68, 0.20, 1.0]);
        }
        else
        {
            ReusableHmiAppWidgets.appendCabinSeatingLayoutRig(
                buf, typeface, ox + 268.0, oy + 318.0, 520.0, 496.0,
                config.seatingPreset, config.seatReclineDegrees, config.seatSlideNormalized,
                config.seatMassageMode, config.driverSeatHeatLevel || 0, elapsedS);

            GaugeComponents.appendText(buf, typeface, "CABIN SEATING ARRANGEMENT PRESETS", ox + 568.0, oy + 96.0, 13.0, ambientTint, "left", 1.1);
            this.registerButton(buf, typeface, ox + 680.0, oy + 148.0, 224.0, 58.0, "DRIVE SPORT", "18 DEG BOLSTERED", config.seatingPreset === 0, HmiCommand.SelectSeatingSport, config, ambientTint);
            this.registerButton(buf, typeface, ox + 916.0, oy + 148.0, 224.0, 58.0, "EXEC LOUNGE", "42 DEG ZERO-G", config.seatingPreset === 1, HmiCommand.SelectSeatingLounge, config, ambientTint);
            this.registerButton(buf, typeface, ox + 680.0, oy + 218.0, 224.0, 58.0, "CARGO FOLD", "1180 L FLAT DECK", config.seatingPreset === 2, HmiCommand.SelectSeatingCargo, config, [0.22, 0.94, 0.72, 1.0]);
            this.registerButton(buf, typeface, ox + 916.0, oy + 218.0, 224.0, 58.0, "CAMP RELAX", "DUAL-ROW LOUNGE", config.seatingPreset === 3, HmiCommand.SelectSeatingCamp, config, [0.98, 0.74, 0.24, 1.0]);

            GaugeComponents.appendText(buf, typeface, "ARTICULATED POSTURE & MASSAGE", ox + 568.0, oy + 286.0, 13.0, ambientTint, "left", 1.1);
            this.registerButton(buf, typeface, ox + 680.0, oy + 338.0, 224.0, 54.0, "UPRIGHT -4^", "BACKREST ANGLE", false, HmiCommand.SeatReclineDecrease, config, ambientTint);
            this.registerButton(buf, typeface, ox + 916.0, oy + 338.0, 224.0, 54.0, "RECLINE +4^", "BACKREST ANGLE", false, HmiCommand.SeatReclineIncrease, config, ambientTint);
            this.registerButton(buf, typeface, ox + 680.0, oy + 404.0, 224.0, 54.0, "< SLIDE FWD", "FORE-AFT RAIL", false, HmiCommand.SeatSlideForward, config, ambientTint);
            this.registerButton(buf, typeface, ox + 916.0, oy + 404.0, 224.0, 54.0, "SLIDE AFT >", "FORE-AFT RAIL", false, HmiCommand.SeatSlideRearward, config, ambientTint);

            const massageLabels = ["MASSAGE: OFF", "LUMBAR WAVE", "DEEP PULSE"];
            this.registerButton(buf, typeface, ox + 680.0, oy + 486.0, 224.0, 58.0, massageLabels[config.seatMassageMode % 3], "PNEUMATIC ZONES", config.seatMassageMode > 0, HmiCommand.CycleSeatMassageMode, config, [0.20, 0.94, 0.76, 1.0]);
            this.registerButton(buf, typeface, ox + 916.0, oy + 486.0, 224.0, 58.0, `THERMAL LVL ${config.driverSeatHeatLevel}/3`, "SEAT WARMER", config.driverSeatHeatLevel > 0, HmiCommand.SeatHeatLeftCycle, config, [1.00, 0.50, 0.24, 1.0]);
        }
    }

    encodeEditorialFeedPage(buf, typeface, reading, config, ox, oy)
    {
        const editorialAccent = [0.22, 0.78, 1.00, 1.0];
        ReusableHmiAppWidgets.appendAndroidApplicationHeader(
            buf, this.hitRegions, typeface, HmiCommand.AndroidNavigateBack,
            ox + 6.0, oy + 2.0, 1048.0,
            "FRONTIER FEED & GT MAGAZINE", "CURATED AUTOMOTIVE JOURNALISM  |  TAP TO READ, LIKE & SAVE",
            editorialAccent, config.hoveredCommand === HmiCommand.AndroidNavigateBack);

        const stories = [
            {
                tag: "ISSUE 01  //  POWERTRAIN ATELIER",
                headline: "ATMOS 10K: TITANIUM FLAT-SIX",
                deck: "HOW FORGED TITANIUM CON-RODS UNLOCK 10,000 RPM BREATHING",
                lineA: "INDIVIDUAL THROTTLE BODIES DELIVER INSTANTANEOUS THROTTLE RESPONSE",
                lineB: "ACROSS ALL SIX CYLINDERS WITH ZERO TURBOCHARGER INERTIA.",
                lineC: "DRY-SUMP SCAVENGING SUSTAINS OIL PRESSURE ABOVE 1.6 LATERAL G.",
                likes: 418,
                pCol: [0.14, 0.24, 0.42, 1.0],
                sCol: [0.06, 0.10, 0.20, 1.0],
            },
            {
                tag: "ISSUE 02  //  GRAND TOUR DISPATCH",
                headline: "STELVIO DAWN: 48 HAIRPINS",
                deck: "TELEMETRY NOTES FROM AN ALPINE SUNRISE ASCENT AT 2,757 METERS",
                lineA: "CARBON-CERAMIC ROTORS HELD 340C THROUGH TWELVE KILOMETERS OF DESCENT",
                lineB: "WHILE 48-VOLT ACTIVE ROLL CONTROL KEPT CABIN ROLL UNDER 0.8 DEG.",
                lineC: "MATRIX LASER PROJECTION ILLUMINATED EVERY APEX BEFORE TURN-IN.",
                likes: 692,
                pCol: [0.08, 0.34, 0.38, 1.0],
                sCol: [0.04, 0.14, 0.22, 1.0],
            },
            {
                tag: "ISSUE 03  //  DIGITAL COCKPIT DESIGN",
                headline: "ZERO-READBACK GPU INSTRUMENTS",
                deck: "WHY PURE SDF SHADERS OUTPERFORM BITMAP DASHBOARDS AT 240 HZ",
                lineA: "ANALYTIC SIGNED DISTANCE FIELDS RENDER RAZOR-SHARP ARCS AND TYPOGRAPHY",
                lineB: "AT ANY VIEWING DISTANCE WITHOUT TEXTURE BLUR OR CPU COPIES.",
                lineC: "SPRING-DAMPER NEEDLE DYNAMICS PRESERVE MECHANICAL HOROLOGICAL SOUL.",
                likes: 534,
                pCol: [0.26, 0.16, 0.44, 1.0],
                sCol: [0.08, 0.06, 0.18, 1.0],
            },
            {
                tag: "ISSUE 04  //  FUTURE ARCHITECTURE",
                headline: "900V SOLID-STATE HYPER GT",
                deck: "ULTRA-DENSE CELLS ADD 320 KM OF RANGE IN NINE MINUTES FLAT",
                lineA: "DIRECT REFRIGERANT CELL COOLING ENABLES REPEATED TRACK SESSIONS",
                lineB: "WITHOUT THERMAL DERATING, PAIRED WITH TORQUE-VECTORING TWIN MOTORS.",
                lineC: "LOW-SLUNG BATTERY PACKAGING DROPS CENTER OF MASS BY 42 MILLIMETERS.",
                likes: 815,
                pCol: [0.36, 0.20, 0.12, 1.0],
                sCol: [0.14, 0.07, 0.06, 1.0],
            },
        ];

        const activeIdx   = config.feedArticleIndex % 4;
        const activeStory = stories[activeIdx];
        const liked       = (config.feedLikedMask & (1 << activeIdx)) !== 0;
        const saved       = (config.feedSavedMask & (1 << activeIdx)) !== 0;

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: ox + 356.0, centerY: oy + 318.0, widthPx: 692.0, heightPx: 496.0,
            cornerRadiusPx: 18.0, borderThicknessPx: 1.2,
            primaryColor: [0.064, 0.076, 0.098, 0.98], secondaryColor: [0.20, 0.28, 0.38, 0.85],
        });
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: ox + 356.0, centerY: oy + 178.0, widthPx: 656.0,
            heightPx: config.feedReaderExpanded ? 128.0 : 186.0,
            cornerRadiusPx: 14.0, gradientMode: 1.0,
            primaryColor: activeStory.pCol, secondaryColor: activeStory.sCol,
        });

        const phase = (reading.elapsedSeconds || 0.0) * 1.4 + activeIdx;
        GaugeComponents.appendQuadraticBezier(buf, ox + 52.0, oy + 216.0, ox + 340.0, oy + 116.0 + 18.0 * Math.sin(phase), ox + 660.0, oy + 212.0, 3.2, editorialAccent, [0.98, 0.62, 0.26, 0.92]);

        GaugeComponents.appendText(buf, typeface, activeStory.tag, ox + 48.0, oy + 110.0, 11.5, editorialAccent, "left", 1.3);
        GaugeComponents.appendText(buf, typeface, activeStory.headline, ox + 48.0, oy + 148.0, 22.0, [0.98, 0.99, 1.00, 1.0], "left", 1.1);

        const textStartY = config.feedReaderExpanded ? (oy + 266.0) : (oy + 302.0);
        GaugeComponents.appendText(buf, typeface, activeStory.deck, ox + 48.0, textStartY, 12.5, [0.84, 0.92, 1.00, 0.96], "left", 0.8);
        GaugeComponents.appendText(buf, typeface, activeStory.lineA, ox + 48.0, textStartY + 34.0, 11.2, [0.68, 0.76, 0.88, 0.92], "left", 0.7);
        GaugeComponents.appendText(buf, typeface, activeStory.lineB, ox + 48.0, textStartY + 58.0, 11.2, [0.68, 0.76, 0.88, 0.92], "left", 0.7);

        if (config.feedReaderExpanded)
        {
            GaugeComponents.appendText(buf, typeface, activeStory.lineC, ox + 48.0, textStartY + 82.0, 11.2, [0.68, 0.76, 0.88, 0.92], "left", 0.7);
            GaugeComponents.appendText(buf, typeface, "PUBLISHED BY FRONTIER MOTORING PRESS  //  VERIFIED IN-VEHICLE EDITION", ox + 48.0, textStartY + 114.0, 10.5, editorialAccent, "left", 1.0);
        }

        this.registerButton(buf, typeface, ox + 94.0, oy + 518.0, 112.0, 50.0, "< PREV", "", false, HmiCommand.FeedPreviousStory, config, editorialAccent);
        this.registerButton(buf, typeface, ox + 218.0, oy + 518.0, 112.0, 50.0, "NEXT >", "", false, HmiCommand.FeedNextStory, config, editorialAccent);
        this.registerButton(buf, typeface, ox + 354.0, oy + 518.0, 134.0, 50.0, `LIKE ${activeStory.likes + (liked ? 1 : 0)}`, "", liked, HmiCommand.FeedToggleLike, config, [1.00, 0.36, 0.48, 1.0]);
        this.registerButton(buf, typeface, ox + 498.0, oy + 518.0, 124.0, 50.0, saved ? "SAVED" : "SAVE", "", saved, HmiCommand.FeedToggleBookmark, config, [1.00, 0.78, 0.22, 1.0]);
        this.registerButton(buf, typeface, ox + 632.0, oy + 518.0, 118.0, 50.0, config.feedReaderExpanded ? "SUMMARY" : "EXPAND", "", config.feedReaderExpanded, HmiCommand.FeedToggleReader, config, editorialAccent);

        for (let idx = 0; idx < 4; idx++)
        {
            const ry       = oy + 122.0 + idx * 124.0;
            const selected = (idx === activeIdx);
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: ox + 884.0, centerY: ry, widthPx: 336.0, heightPx: 108.0,
                cornerRadiusPx: 15.0, borderThicknessPx: selected ? 2.0 : 1.0,
                primaryColor: selected ? [0.11, 0.17, 0.25, 0.98] : [0.068, 0.080, 0.104, 0.94],
                secondaryColor: selected ? editorialAccent : [0.18, 0.22, 0.30, 0.78],
            });
            GaugeComponents.appendText(buf, typeface, stories[idx].tag, ox + 734.0, ry - 24.0, 10.0, editorialAccent, "left", 0.8);
            GaugeComponents.appendText(buf, typeface, stories[idx].headline, ox + 734.0, ry + 4.0, 12.5, [0.96, 0.98, 1.00, 1.0], "left", 0.7);
            GaugeComponents.appendText(buf, typeface, selected ? "READING NOW" : "TAP NEXT/PREV TO OPEN", ox + 734.0, ry + 30.0, 10.0, selected ? [0.24, 0.94, 0.72, 1.0] : [0.58, 0.68, 0.80, 0.85], "left", 0.8);
        }
    }

    encodeApplicationMarketPage(buf, typeface, _reading, config, ox, oy)
    {
        const storeAccent = [1.00, 0.38, 0.32, 1.0];
        ReusableHmiAppWidgets.appendAndroidApplicationHeader(
            buf, this.hitRegions, typeface, HmiCommand.AndroidNavigateBack,
            ox + 6.0, oy + 2.0, 1048.0,
            "FRONTIER AUTOMOTIVE MARKET", "IN-VEHICLE ANDROID APP STORE  |  TAP GET TO DOWNLOAD & OPEN",
            storeAccent, config.hoveredCommand === HmiCommand.AndroidNavigateBack);

        this.registerButton(buf, typeface, ox + 678.0, oy + 28.0, 114.0, 36.0, "ALL APPS", "", config.marketCategoryIndex === 0, HmiCommand.MarketFilterAll, config, storeAccent);
        this.registerButton(buf, typeface, ox + 804.0, oy + 28.0, 118.0, 36.0, "DRIVING", "", config.marketCategoryIndex === 1, HmiCommand.MarketFilterDriving, config, storeAccent);
        this.registerButton(buf, typeface, ox + 934.0, oy + 28.0, 118.0, 36.0, "MEDIA & AI", "", config.marketCategoryIndex === 2, HmiCommand.MarketFilterMedia, config, storeAccent);

        const catalog = [
            ["APEX LAP CHRONO",   "GPS SECTOR TELEMETRY",    "4.9   |  42 MB",  1, [1.00, 0.44, 0.24, 1.0], HmiCommand.MarketActionSlot0],
            ["TIDAL MASTER FLAC", "24-BIT STUDIO STREAM",    "4.8   |  68 MB",  2, [0.18, 0.78, 1.00, 1.0], HmiCommand.MarketActionSlot1],
            ["HYPERCHARGE MAP",   "900V LIVE STALL RADAR",   "4.9   |  31 MB",  1, [0.16, 0.90, 0.66, 1.0], HmiCommand.MarketActionSlot2],
            ["WEATHER LIDAR 3D",  "DOPPLER GRIP FORECAST",   "4.7   |  54 MB",  1, [0.36, 0.56, 1.00, 1.0], HmiCommand.MarketActionSlot3],
            ["CINEMA LOUNGE",     "PARKED OLED HDR STREAM",  "4.8   |  95 MB",  2, [0.88, 0.30, 0.58, 1.0], HmiCommand.MarketActionSlot4],
            ["VOICE COPILOT AI",  "OFFLINE CABIN ASSISTANT", "4.9   |  112 MB", 2, [0.66, 0.42, 1.00, 1.0], HmiCommand.MarketActionSlot5],
        ];

        for (let slot = 0; slot < 6; slot++)
        {
            const col   = slot % 2;
            const row   = Math.floor(slot / 2);
            const cx    = ox + 270.0 + col * 522.0;
            const cy    = oy + 142.0 + row * 164.0;
            const entry = catalog[slot];

            const match        = (config.marketCategoryIndex === 0) || (config.marketCategoryIndex === entry[3]);
            const opacityScale = match ? 1.0 : 0.38;
            const installed    = (config.marketInstalledMask & (1 << slot)) !== 0;
            const downloading  = (config.marketDownloadingSlot === slot);
            const tint         = entry[4];

            GaugeComponents.appendRoundedPanel(buf, {
                centerX: cx, centerY: cy, widthPx: 502.0, heightPx: 144.0,
                cornerRadiusPx: 18.0, borderThicknessPx: match ? 1.2 : 0.8,
                primaryColor: [0.068, 0.080, 0.104, 0.96 * opacityScale],
                secondaryColor: installed ? [0.18, 0.72, 0.54, 0.75 * opacityScale] : [0.20, 0.25, 0.34, 0.75 * opacityScale],
            });

            GaugeComponents.appendRoundedPanel(buf, {
                centerX: cx - 196.0, centerY: cy, widthPx: 76.0, heightPx: 76.0,
                cornerRadiusPx: 20.0, gradientMode: 1.0,
                primaryColor: [tint[0], tint[1], tint[2], opacityScale],
                secondaryColor: [tint[0] * 0.45, tint[1] * 0.45, tint[2] * 0.45, opacityScale],
            });
            GaugeComponents.appendText(buf, typeface, entry[0].slice(0, 2), cx - 196.0, cy, 22.0, [1, 1, 1, opacityScale], "center", 1.0);
            GaugeComponents.appendText(buf, typeface, entry[0], cx - 140.0, cy - 24.0, 14.5, [0.96, 0.98, 1.00, opacityScale], "left", 0.9);
            GaugeComponents.appendText(buf, typeface, entry[1], cx - 140.0, cy + 2.0, 11.0, [0.64, 0.74, 0.86, opacityScale], "left", 0.7);
            GaugeComponents.appendText(buf, typeface, entry[2], cx - 140.0, cy + 28.0, 10.5, [1.00, 0.78, 0.24, opacityScale], "left", 0.7);

            if (downloading)
            {
                const pct = `${Math.round(config.marketDownloadProgress01 * 100)}%`;
                this.registerButton(buf, typeface, cx + 174.0, cy - 10.0, 126.0, 44.0, pct, "INSTALLING", true, entry[5], config, [0.22, 0.84, 1.00, 1.0]);
                GaugeComponents.appendSegmentedMeter(buf, cx + 174.0, cy + 28.0, 122.0, 12.0, 10, config.marketDownloadProgress01, 2.5, 2.0, false, [0.20, 0.84, 1.00, 1.0], [0.20, 0.96, 0.68, 1.0]);
            }
            else
            {
                this.registerButton(buf, typeface, cx + 174.0, cy, 126.0, 52.0, installed ? "OPEN" : "GET", installed ? "INSTALLED" : "FREE APK", installed, entry[5], config, installed ? [0.18, 0.92, 0.66, 1.0] : storeAccent);
            }
        }
    }

    encodeArcadeRacerPage(buf, typeface, _reading, config, ox, oy, dt)
    {
        const arcadeNeon  = [0.18, 0.94, 0.78, 1.0];
        const boostActive = config.arcadeBoostRemainingSec > 0.0;

        ReusableHmiAppWidgets.appendAndroidApplicationHeader(
            buf, this.hitRegions, typeface, HmiCommand.AndroidNavigateBack,
            ox + 6.0, oy + 2.0, 1048.0,
            "GAME CENTER  //  APEX NEON RUNNER",
            "DODGE TRAFFIC, COLLECT GOLDEN TURBO ORBS & TAP PLAY AGAIN ANYTIME",
            arcadeNeon, config.hoveredCommand === HmiCommand.AndroidNavigateBack);

        const arenaCx = ox + 530.0;
        const arenaCy = oy + 318.0;
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: arenaCx, centerY: arenaCy, widthPx: 548.0, heightPx: 496.0,
            cornerRadiusPx: 20.0, borderThicknessPx: 1.5, gradientMode: 1.0,
            primaryColor: [0.05, 0.03, 0.12, 1.0], secondaryColor: [0.03, 0.06, 0.10, 1.0],
        });

        const horizonY    = oy + 156.0;
        const roadBottomY = oy + 554.0;
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: arenaCx, centerY: horizonY - 14.0, widthPx: 92.0, heightPx: 92.0,
            cornerRadiusPx: 46.0, haloRadiusPx: 18.0, gradientMode: 1.0,
            primaryColor: [1.00, 0.72, 0.18, 0.88], secondaryColor: [0.98, 0.22, 0.54, 0.88],
        });
        GaugeComponents.appendOrientedBar(buf, arenaCx - 264.0, horizonY, arenaCx + 264.0, horizonY, 2.5, [0.98, 0.34, 0.68, 0.90], 1.0, 6.0);

        const laneX = (laneIdx, depth01) => arenaCx + (laneIdx - 1.0) * (48.0 + depth01 * 108.0);
        const shoulderCol = boostActive ? [1.00, 0.78, 0.22, 0.95] : arcadeNeon;
        GaugeComponents.appendOrientedBar(buf, arenaCx - 74.0, horizonY, arenaCx - 238.0, roadBottomY, 3.2, shoulderCol, 1.5, 5.0);
        GaugeComponents.appendOrientedBar(buf, arenaCx + 74.0, horizonY, arenaCx + 238.0, roadBottomY, 3.2, shoulderCol, 1.5, 5.0);

        for (const divOffset of [-0.5, 0.5])
        {
            for (let seg = 0; seg < 6; seg++)
            {
                const t0 = (seg / 6.0 + config.arcadeRoadScroll01) % 1.0;
                const t1 = Math.min(1.0, t0 + 0.09);
                const x0 = arenaCx + divOffset * (48.0 + t0 * 108.0);
                const y0 = horizonY + t0 * (roadBottomY - horizonY);
                const x1 = arenaCx + divOffset * (48.0 + t1 * 108.0);
                const y1 = horizonY + t1 * (roadBottomY - horizonY);
                GaugeComponents.appendOrientedBar(buf, x0, y0, x1, y1, 1.6 + t0 * 2.2, [0.74, 0.88, 1.00, 0.35 + 0.55 * t0]);
            }
        }

        if (config.arcadeBonusOrbProgress01 >= 0.0 && config.arcadeBonusOrbProgress01 <= 1.02)
        {
            const orbT = config.arcadeBonusOrbProgress01;
            const orbX = laneX(config.arcadeBonusOrbLane, orbT);
            const orbY = horizonY + orbT * (roadBottomY - horizonY);
            const rad  = 8.0 + orbT * 14.0;
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: orbX, centerY: orbY, widthPx: rad * 2.0, heightPx: rad * 2.0,
                cornerRadiusPx: rad, haloRadiusPx: 10.0,
                primaryColor: [1.00, 0.84, 0.18, 1.0], secondaryColor: [1.00, 0.52, 0.10, 1.0],
            });
        }

        for (let slot = 0; slot < 3; slot++)
        {
            const prog = config.arcadeTrafficProgress01[slot];
            if (prog < 0.0 || prog > 1.05) continue;
            const carX  = laneX(config.arcadeTrafficLane[slot], prog);
            const carY  = horizonY + prog * (roadBottomY - horizonY);
            const scale = 0.42 + prog * 0.72;
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: carX, centerY: carY, widthPx: 54.0 * scale, heightPx: 74.0 * scale,
                cornerRadiusPx: 14.0 * scale, haloRadiusPx: 6.0 * scale, gradientMode: 1.0,
                primaryColor: [0.96, 0.26, 0.36, 1.0], secondaryColor: [0.44, 0.08, 0.16, 1.0],
            });
        }

        const smoothLane = this.arcadeLaneSpring.advance(config.arcadePlayerLane, dt);
        const playerX    = laneX(smoothLane, 0.84);
        const playerY    = horizonY + 0.84 * (roadBottomY - horizonY);
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: playerX, centerY: playerY, widthPx: 62.0, heightPx: 88.0,
            cornerRadiusPx: 18.0, borderThicknessPx: 2.0, haloRadiusPx: boostActive ? 18.0 : 8.0, gradientMode: 1.0,
            primaryColor: boostActive ? [1.00, 0.84, 0.24, 1.0] : arcadeNeon,
            secondaryColor: [0.08, 0.28, 0.42, 1.0],
        });
        GaugeComponents.appendOrientedBar(buf, playerX - 22.0, playerY + 38.0, playerX - 8.0, playerY + 38.0, 5.0, [1.00, 0.18, 0.24, 1.0], 2.0, 7.0);
        GaugeComponents.appendOrientedBar(buf, playerX + 8.0, playerY + 38.0, playerX + 22.0, playerY + 38.0, 5.0, [1.00, 0.18, 0.24, 1.0], 2.0, 7.0);

        // Direct lane tap targets inside the highway arena for natural touchscreen play!
        this.hitRegions.push({ command: HmiCommand.ArcadeSteerLeft,  minX: arenaCx - 270.0, minY: horizonY, maxX: arenaCx - 60.0,  maxY: roadBottomY });
        this.hitRegions.push({ command: HmiCommand.ArcadeTriggerBoost,minX: arenaCx - 60.0, minY: horizonY, maxX: arenaCx + 60.0,  maxY: roadBottomY });
        this.hitRegions.push({ command: HmiCommand.ArcadeSteerRight, minX: arenaCx + 60.0,  minY: horizonY, maxX: arenaCx + 270.0, maxY: roadBottomY });

        // Left Scoreboard
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: ox + 124.0, centerY: arenaCy, widthPx: 232.0, heightPx: 496.0,
            cornerRadiusPx: 18.0, borderThicknessPx: 1.0,
            primaryColor: [0.068, 0.080, 0.104, 0.96], secondaryColor: [0.18, 0.24, 0.32, 0.82],
        });
        const scoreText = `${config.arcadeScorePoints} PTS`;
        GaugeComponents.appendText(buf, typeface, "CURRENT SCORE", ox + 124.0, oy + 108.0, 12.0, arcadeNeon, "center", 1.2);
        GaugeComponents.appendText(buf, typeface, scoreText, ox + 124.0, oy + 144.0, 24.0, [0.98, 0.99, 1.00, 1.0], "center", 1.0);
        GaugeComponents.appendText(buf, typeface, `BEST ${config.arcadeBestPoints}`, ox + 124.0, oy + 184.0, 13.0, [1.00, 0.78, 0.24, 1.0], "center", 1.0);
        GaugeComponents.appendText(buf, typeface, `SHIELDS: ${config.arcadeShieldCount} / 3`, ox + 124.0, oy + 236.0, 13.5, config.arcadeShieldCount > 1 ? arcadeNeon : [1.00, 0.34, 0.34, 1.0], "center", 1.0);

        this.registerButton(buf, typeface, ox + 124.0, oy + 356.0, 198.0, 84.0, "< STEER LEFT", "LANE LEFT", config.arcadePlayerLane === 0, HmiCommand.ArcadeSteerLeft, config, arcadeNeon);
        this.registerButton(buf, typeface, ox + 124.0, oy + 478.0, 198.0, 68.0, "PLAY AGAIN", "FRESH ROUND", config.arcadeRoundOver, HmiCommand.ArcadePlayAgain, config, [1.00, 0.74, 0.20, 1.0]);

        // Right Controls
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: ox + 936.0, centerY: arenaCy, widthPx: 232.0, heightPx: 496.0,
            cornerRadiusPx: 18.0, borderThicknessPx: 1.0,
            primaryColor: [0.068, 0.080, 0.104, 0.96], secondaryColor: [0.18, 0.24, 0.32, 0.82],
        });
        GaugeComponents.appendText(buf, typeface, boostActive ? "NITRO OVERDRIVE!" : "ARCADE CONTROLS", ox + 936.0, oy + 114.0, 13.0, boostActive ? [1.00, 0.78, 0.22, 1.0] : arcadeNeon, "center", 1.1);
        this.registerButton(buf, typeface, ox + 936.0, oy + 220.0, 198.0, 84.0, boostActive ? "BOOSTING!" : "NITRO BOOST", "SMASH TRAFFIC", boostActive, HmiCommand.ArcadeTriggerBoost, config, [1.00, 0.74, 0.18, 1.0]);
        this.registerButton(buf, typeface, ox + 936.0, oy + 356.0, 198.0, 84.0, "STEER RIGHT >", "LANE RIGHT", config.arcadePlayerLane === 2, HmiCommand.ArcadeSteerRight, config, arcadeNeon);
        GaugeComponents.appendText(buf, typeface, "KEYS: A / D / SPACE", ox + 936.0, oy + 482.0, 11.5, [0.68, 0.78, 0.90, 0.88], "center", 0.9);

        if (config.arcadeRoundOver)
        {
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: arenaCx, centerY: arenaCy, widthPx: 392.0, heightPx: 208.0,
                cornerRadiusPx: 20.0, borderThicknessPx: 2.0,
                primaryColor: [0.04, 0.05, 0.08, 0.96], secondaryColor: [1.00, 0.42, 0.36, 0.95],
            });
            GaugeComponents.appendText(buf, typeface, "RUN COMPLETE // SHIELDS DEPLETED", arenaCx, arenaCy - 56.0, 14.0, [1.00, 0.44, 0.38, 1.0], "center", 1.1);
            GaugeComponents.appendText(buf, typeface, scoreText, arenaCx, arenaCy - 14.0, 26.0, [1, 1, 1, 1], "center", 1.2);
            this.registerButton(buf, typeface, arenaCx, arenaCy + 54.0, 248.0, 62.0, "PLAY AGAIN", "START NEW RUN", true, HmiCommand.ArcadePlayAgain, config, arcadeNeon);
        }
    }

    encodeThemeStudioPage(buf, typeface, _reading, config, ox, oy)
    {
        const studioAccent = [0.68, 0.46, 1.00, 1.0];
        ReusableHmiAppWidgets.appendAndroidApplicationHeader(
            buf, this.hitRegions, typeface, HmiCommand.AndroidNavigateBack,
            ox + 6.0, oy + 2.0, 1048.0,
            "COCKPIT THEME STUDIO", "LIVE INSTRUMENT CLUSTER ARCHITECTURE & DASHBOARD WIDGET SUITE",
            studioAccent, config.hoveredCommand === HmiCommand.AndroidNavigateBack);

        const options = [
            [0, HmiCommand.ThemeSelectCluster0, "01 // SPORT CHRONO G",     "TWIN DIAL + MIRRORED FLANKS",   [0.16, 0.90, 0.98, 1.0]],
            [1, HmiCommand.ThemeSelectCluster1, "02 // APEX HOCKEY RIBBON", "CURVED SWEPT RPM TRACK BAR",    [1.00, 0.54, 0.20, 1.0]],
            [2, HmiCommand.ThemeSelectCluster2, "03 // GOLD MANDALA",       "24K HOROLOGICAL FILIGREE",      [0.98, 0.78, 0.24, 1.0]],
            [3, HmiCommand.ThemeSelectCluster3, "04 // COBALT DUAL DIAL",   "CLEAN SYMMETRIC CHRONOGRAPH",   [0.28, 0.62, 1.00, 1.0]],
            [4, HmiCommand.ThemeSelectCluster4, "05 // GT 10K QUAD-WING",   "TITANIUM 10,000 RPM + 4 ARCS",  [0.92, 0.34, 0.28, 1.0]],
        ];

        for (let idx = 0; idx < 5; idx++)
        {
            const col = idx % 3;
            const row = Math.floor(idx / 3);
            const cx  = ox + 186.0 + col * 344.0;
            const cy  = oy + 186.0 + row * 214.0;
            const o   = options[idx];
            this.registerButton(buf, typeface, cx, cy, 322.0, 176.0, o[2], o[3], config.clusterTheme === o[0], o[1], config, o[4]);
        }

        this.registerButton(buf, typeface, ox + 874.0, oy + 400.0, 322.0, 176.0, "3D DASH WIDGETS", "TAP TO STEP RIGHT DISPLAY", true, HmiCommand.ThemeCycleDashWidgets, config, studioAccent);
    }

    encodeTelemetryStoragePage(buf, typeface, _reading, config, ox, oy)
    {
        const goldAccent = [0.98, 0.76, 0.22, 1.0];
        ReusableHmiAppWidgets.appendAndroidApplicationHeader(
            buf, this.hitRegions, typeface, HmiCommand.AndroidNavigateBack,
            ox + 6.0, oy + 2.0, 1048.0,
            "VEHICLE FILE & TELEMETRY VAULT", "NVME BLACKBOX STORAGE  |  48.6 GB OF 128 GB USED",
            goldAccent, config.hoveredCommand === HmiCommand.AndroidNavigateBack);

        const files = [
            ["ECU_DYNO_LOG_10K.CSV",    "14.2 MB  |  4-CHANNEL 100HZ CAN-FD CAPTURE"],
            ["STELVIO_DASHCAM_4K.MP4",  "1.84 GB  |  HDR SURROUND DASHCAM RECORDING"],
            ["MICHROMA_CLUSTER.TTF",    "284 KB   |  SIGNED DISTANCE FIELD TYPEFACE"],
            ["WEISSACH_SUSPENSION.CFG", "64 KB    |  RIDE HEIGHT -20MM & DAMPER MAP"],
            ["CABIN_MASTER_AUDIO.FLAC", "612 MB   |  96KHZ / 24-BIT LOSSLESS ALBUM"],
        ];

        for (let slot = 0; slot < 5; slot++)
        {
            const sy  = oy + 114.0 + slot * 94.0;
            const cmd = HmiCommand.StorageSelectSlot0 + slot;
            this.registerButton(buf, typeface, ox + 318.0, sy, 608.0, 78.0, files[slot][0], files[slot][1], (config.storageSelectedSlot % 5) === slot, cmd, config, goldAccent);
        }

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: ox + 844.0, centerY: oy + 318.0, widthPx: 396.0, heightPx: 488.0,
            cornerRadiusPx: 18.0, borderThicknessPx: 1.0,
            primaryColor: [0.068, 0.080, 0.104, 0.96], secondaryColor: [0.22, 0.26, 0.34, 0.85],
        });

        const picked = config.storageSelectedSlot % 5;
        GaugeComponents.appendText(buf, typeface, "SELECTED ARTIFACT PREVIEW", ox + 844.0, oy + 112.0, 12.5, goldAccent, "center", 1.2);
        GaugeComponents.appendText(buf, typeface, files[picked][0], ox + 844.0, oy + 150.0, 15.0, [0.98, 0.99, 1.00, 1.0], "center", 0.9);
        GaugeComponents.appendText(buf, typeface, files[picked][1], ox + 844.0, oy + 180.0, 10.5, [0.68, 0.78, 0.90, 0.92], "center", 0.7);
        GaugeComponents.appendOscilloscopeStrip(buf, ox + 844.0, oy + 320.0, 344.0, 168.0, 0.125 + 0.25 * (picked % 4), 2.0, 0.30, goldAccent, goldAccent);
        GaugeComponents.appendSegmentedMeter(buf, ox + 844.0, oy + 488.0, 340.0, 22.0, 16, 0.38, 3.5, 3.0, false, goldAccent, [0.20, 0.90, 0.72, 1.0]);
    }

    encodeNavigationPage(buf, typeface, reading, config, accent, ox = 198.0, oy = 58.0)
    {
        const w = 1064.0, h = 578.0;
        const zoom = config.navigationZoom;

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: ox + 0.5 * w, centerY: oy + 0.5 * h, widthPx: w, heightPx: h,
            cornerRadiusPx: 20.0, borderThicknessPx: 1.5, gradientMode: 1.0,
            primaryColor: [0.05, 0.07, 0.10, 0.98], secondaryColor: [0.07, 0.10, 0.14, 0.98],
        });

        const step = 76.0 * zoom;
        const scroll = (reading.elapsedSeconds * reading.speedKph * 0.35) % step;
        for (let x = ox + 40.0; x < ox + w - 20.0; x += step)
            GaugeComponents.appendRoundedPanel(buf, { centerX: x, centerY: oy + 0.5 * h, widthPx: 1.2, heightPx: h - 24.0, cornerRadiusPx: 0.5, primaryColor: [0.14, 0.20, 0.26, 0.45] });
        for (let y = oy + 24.0 + scroll; y < oy + h - 20.0; y += step)
            GaugeComponents.appendRoundedPanel(buf, { centerX: ox + 0.5 * w, centerY: y, widthPx: w - 24.0, heightPx: 1.2, cornerRadiusPx: 0.5, primaryColor: [0.14, 0.20, 0.26, 0.45] });

        const cx = ox + 580.0, cy = oy + 320.0;
        GaugeComponents.appendQuadraticBezier(buf, cx - 340 * zoom, cy - 160, cx - 40, cy - 80, cx + 310 * zoom, cy + 160, 7.0, [0.12, 0.17, 0.24, 0.85], [0.12, 0.17, 0.24, 0.85]);
        GaugeComponents.appendQuadraticBezier(buf, cx - 280 * zoom, cy + 210, cx - 110 * zoom, cy + 40, cx, cy, 12.0, [0.16, 0.22, 0.30, 0.95], [0.16, 0.22, 0.30, 0.95]);
        GaugeComponents.appendQuadraticBezier(buf, cx, cy, cx + 135 * zoom, cy - 55, cx + 290 * zoom, cy - 210, 12.0, [0.16, 0.22, 0.30, 0.95], [0.16, 0.22, 0.30, 0.95]);
        GaugeComponents.appendQuadraticBezier(buf, cx - 240 * zoom, cy + 185, cx - 95 * zoom, cy + 36, cx, cy, 5.0, [0.18, 0.78, 1.0, 0.55], accent);
        GaugeComponents.appendQuadraticBezier(buf, cx, cy, cx + 135 * zoom, cy - 55, cx + 280 * zoom, cy - 200, 5.5, accent, [0.26, 0.96, 1.0, 1.0]);

        GaugeComponents.appendCollimatedReticle(buf, cx, cy, 58.0, 1.2, 0.0, 0.0, 4.0, [0.24, 0.84, 0.98, 0.38], accent);
        GaugeComponents.appendChevronSignal(buf, cx, cy, 16.0, 4.0, 10.0, -0.52 + reading.steeringNormalized * 0.35, 9.0, [0.96, 1.0, 1.0, 1.0]);

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: ox + 190.0, centerY: oy + 150.0, widthPx: 328.0, heightPx: 220.0,
            cornerRadiusPx: 18.0, borderThicknessPx: 1.5, haloRadiusPx: 8.0,
            primaryColor: [0.075, 0.090, 0.115, 0.94], secondaryColor: accent,
        });
        GaugeComponents.appendChevronSignal(buf, ox + 86.0, oy + 112.0, 20.0, 4.8, 11.0, 0.0, 8.0, accent);
        GaugeComponents.appendText(buf, typeface, `${Math.round(reading.navDistanceMeters)} M`, ox + 136.0, oy + 104.0, 34.0, [0.96, 0.99, 1.0, 1.0], "left", 0.8, 0.04);
        GaugeComponents.appendText(buf, typeface, "APEX HAIRPIN TURN 4", ox + 136.0, oy + 140.0, 14.0, accent, "left", 0.9);
        GaugeComponents.appendText(buf, typeface, `ETA 14:28   |   REM ${(reading.estimatedRangeKm * 0.12).toFixed(1)} KM`, ox + 190.0, oy + 206.0, 13.5, [0.76, 0.82, 0.89, 0.94], "center", 0.8);

        this.registerButton(buf, typeface, ox + w - 58.0, oy + 62.0, 68.0, 48.0, "ZOOM+", "", false, HmiCommand.MapZoomIn, config, accent);
        this.registerButton(buf, typeface, ox + w - 58.0, oy + 120.0, 68.0, 48.0, "ZOOM-", "", false, HmiCommand.MapZoomOut, config, accent);
    }

    encodeDynamicsPage(buf, typeface, reading, config, accent, ox = 198.0, oy = 58.0)
    {
        const modes = [
            [0, HmiCommand.SelectProfileComfort, "COMFORT", "PLUSH DAMPER"],
            [1, HmiCommand.SelectProfileSport,   "SPORT",   "SHARP THROTTLE"],
            [2, HmiCommand.SelectProfileTrack,   "TRACK",   "MAX AERO + RACE"],
            [3, HmiCommand.SelectProfileDrift,   "DRIFT",   "REAR BIAS SLIP"],
        ];
        for (let i = 0; i < 4; i++)
        {
            const m = modes[i];
            this.registerButton(buf, typeface, ox + 140.0 + i * 262.0, oy + 42.0, 244.0, 66.0, m[2], m[3], config.driveProfile === m[0], m[1], config, accent);
        }

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: ox + 260.0, centerY: oy + 356.0, widthPx: 496.0, heightPx: 428.0,
            cornerRadiusPx: 18.0, borderThicknessPx: 1.4,
            primaryColor: [0.07, 0.08, 0.10, 0.95], secondaryColor: [0.18, 0.21, 0.27, 0.90],
        });
        GaugeComponents.appendText(buf, typeface, "PACEJKA MF6.1 TYRE & CHASSIS TELEMETRY", ox + 260.0, oy + 132.0, 14.0, accent, "center", 1.2);

        const carX = ox + 260.0, carY = oy + 318.0;
        GaugeComponents.appendChassisSilhouette(buf, carX, carY, 118.0, 240.0, [0.10, 0.13, 0.17, 0.92], accent);
        const offsets = [[-68, -76, "FL"], [68, -76, "FR"], [-68, 76, "RL"], [68, 76, "RR"]];
        for (let i = 0; i < 4; i++)
        {
            const c   = reading.corners[i];
            const col = tempHeatColor(c.tyreSurfaceCelsius);
            const wx  = carX + offsets[i][0], wy = carY + offsets[i][1];
            GaugeComponents.appendRoundedPanel(buf, { centerX: wx, centerY: wy, widthPx: 28.0, heightPx: 48.0, cornerRadiusPx: 6.0, haloRadiusPx: 6.0, primaryColor: col, secondaryColor: col });
            const tx = carX + ((i & 1) ? 104.0 : -104.0);
            const al = (i & 1) ? "left" : "right";
            GaugeComponents.appendText(buf, typeface, `${offsets[i][2]} ${Math.round(c.tyreSurfaceCelsius)}C  ${c.pressureBar.toFixed(2)}B`, tx, wy - 10.0, 13.0, [0.92, 0.96, 1.0, 0.98], al, 0.6);
            GaugeComponents.appendText(buf, typeface, `${Math.round(c.verticalLoadNewtons)}N SLIP ${Math.round(c.slipRatio01 * 100)}%`, tx, wy + 10.0, 11.5, [0.64, 0.72, 0.80, 0.92], al, 0.5);
        }

        this.registerButton(buf, typeface, ox + 110.0, oy + 528.0, 148.0, 56.0, "ESC", config.stabilityControlEnabled ? "ENGAGED" : "OFF", config.stabilityControlEnabled, HmiCommand.ToggleStabilityEsc, config, accent);
        this.registerButton(buf, typeface, ox + 264.0, oy + 528.0, 148.0, 56.0, "TCS", config.tractionControlEnabled ? "SPORT" : "OFF", config.tractionControlEnabled, HmiCommand.ToggleTractionTcs, config, accent);
        this.registerButton(buf, typeface, ox + 418.0, oy + 528.0, 148.0, 56.0, "ACTIVE AERO", config.activeAeroEnabled ? "DEPLOYED" : "STOWED", config.activeAeroEnabled, HmiCommand.ToggleAeroWing, config, accent);

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: ox + 794.0, centerY: oy + 356.0, widthPx: 536.0, heightPx: 428.0,
            cornerRadiusPx: 18.0, borderThicknessPx: 1.4,
            primaryColor: [0.07, 0.08, 0.10, 0.95], secondaryColor: [0.18, 0.21, 0.27, 0.90],
        });
        GaugeComponents.appendText(buf, typeface, "POWERTRAIN DYNO CURVE | LIVE OPERATING POINT", ox + 794.0, oy + 132.0, 14.0, accent, "center", 1.2);

        const pL = ox + 566.0, pR = ox + 1022.0, pB = oy + 420.0, pT = oy + 180.0;
        GaugeComponents.appendQuadraticBezier(buf, pL, pB - 70, pL + 140, pT + 18, pL + 260, pT + 28, 3.2, [0.22, 0.82, 1.0, 0.95], accent);
        GaugeComponents.appendQuadraticBezier(buf, pL + 260, pT + 28, pL + 370, pT + 38, pR, pB - 92, 3.2, accent, [1.0, 0.36, 0.28, 0.95]);
        GaugeComponents.appendQuadraticBezier(buf, pL, pB - 20, pL + 250, pB - 110, pR, pT + 16, 2.6, [0.98, 0.72, 0.20, 0.75], [1.0, 0.30, 0.30, 1.0]);

        const rpmNorm = Math.max(0.0, Math.min(1.0, reading.engineRpm / Math.max(1000.0, reading.maximumRpm)));
        const liveX   = pL + (pR - pL) * rpmNorm;
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: liveX, centerY: 0.5 * (pT + pB), widthPx: 2.5, heightPx: pB - pT,
            cornerRadiusPx: 1.2, haloRadiusPx: 5.0, primaryColor: accent, secondaryColor: accent,
        });
        const om = 1.0 - rpmNorm;
        const livePowerY = om * om * (pB - 20) + 2.0 * om * rpmNorm * (pB - 110) + rpmNorm * rpmNorm * (pT + 16);
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: liveX, centerY: livePowerY, widthPx: 13.0, heightPx: 13.0,
            cornerRadiusPx: 6.5, borderThicknessPx: 2.0, haloRadiusPx: 9.0,
            primaryColor: [1.0, 0.42, 0.28, 1.0], secondaryColor: [1.0, 1.0, 1.0, 1.0],
        });

        const bSign = reading.turboBoostBar >= 0 ? "+" : "";
        GaugeComponents.appendText(
            buf, typeface, `${Math.round(reading.engineRpm)} RPM   |   ${Math.round(reading.engineTorqueNm)} NM TORQUE   |   ${Math.round(reading.enginePowerKw)} KW POWER   |   ${bSign}${reading.turboBoostBar.toFixed(2)} BAR`,
            ox + 794.0, oy + 476.0, 14.5, [0.90, 0.94, 0.98, 0.96], "center", 0.8);
        GaugeComponents.appendText(buf, typeface, "DAMPER STIFFNESS", ox + 650.0, oy + 528.0, 13.0, [0.66, 0.72, 0.80, 0.92], "left", 0.9);
        const stiff = 0.30 + 0.22 * config.driveProfile;
        GaugeComponents.appendSegmentedMeter(buf, ox + 900.0, oy + 528.0, 236.0, 14.0, 14, stiff, 3.0, 3.0, false, [0.22, 0.78, 0.98, 0.96], accent);
    }

    encodeClimatePage(buf, typeface, reading, config, accent, ox = 198.0, oy = 58.0)
    {
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: ox + 532.0, centerY: oy + 289.0, widthPx: 1044.0, heightPx: 558.0,
            cornerRadiusPx: 20.0, borderThicknessPx: 1.4,
            primaryColor: [0.065, 0.075, 0.095, 0.96], secondaryColor: [0.18, 0.22, 0.28, 0.90],
        });
        GaugeComponents.appendText(buf, typeface, "DUAL-ZONE CABIN CLIMATE & LAMINAR AIR STREAMLINES", ox + 532.0, oy + 42.0, 16.0, accent, "center", 1.3);

        const cabX = ox + 532.0, cabY = oy + 296.0;
        GaugeComponents.appendChassisSilhouette(buf, cabX, cabY, 210.0, 360.0, [0.10, 0.13, 0.18, 0.94], [0.34, 0.46, 0.58, 0.92]);

        const fanPhase = Math.sin(reading.elapsedSeconds * (1.8 + config.blowerFanLevel * 0.7)) * 18.0;
        const drvCol = config.driverCabinCelsius > 22.0 ? [0.98, 0.56, 0.24, 0.88] : [0.24, 0.84, 0.98, 0.88];
        const pasCol = config.passengerCabinCelsius > 22.0 ? [0.98, 0.56, 0.24, 0.88] : [0.24, 0.84, 0.98, 0.88];

        for (let s = -1; s <= 1; s++)
        {
            const yOff = s * 42.0;
            GaugeComponents.appendQuadraticBezier(buf, cabX - 42, cabY - 118 + yOff * 0.25, cabX - 66 + fanPhase, cabY - 10 + yOff * 0.6, cabX - 46, cabY + 112 + yOff * 0.4, 3.0, drvCol, [drvCol[0], drvCol[1], drvCol[2], 0.15]);
            GaugeComponents.appendQuadraticBezier(buf, cabX + 42, cabY - 118 + yOff * 0.25, cabX + 66 - fanPhase, cabY - 10 + yOff * 0.6, cabX + 46, cabY + 112 + yOff * 0.4, 3.0, pasCol, [pasCol[0], pasCol[1], pasCol[2], 0.15]);
        }

        for (let z = 0; z < 2; z++)
        {
            const zx   = z === 0 ? ox + 190.0 : ox + 874.0;
            const temp = z === 0 ? config.driverCabinCelsius : config.passengerCabinCelsius;
            const zCol = z === 0 ? drvCol : pasCol;
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: zx, centerY: oy + 278.0, widthPx: 268.0, heightPx: 320.0,
                cornerRadiusPx: 20.0, borderThicknessPx: 1.8, haloRadiusPx: 8.0,
                primaryColor: [0.08, 0.10, 0.13, 0.95], secondaryColor: zCol,
            });
            GaugeComponents.appendText(buf, typeface, z === 0 ? "DRIVER ZONE" : "PASSENGER ZONE", zx, oy + 158.0, 14.0, zCol, "center", 1.2);
            GaugeComponents.appendText(buf, typeface, `${temp.toFixed(1)}C`, zx, oy + 268.0, 52.0, [0.97, 0.99, 1.0, 1.0], "center", 0.5, 0.05);
            GaugeComponents.appendText(buf, typeface, "AUTO HEPA IONIZER", zx, oy + 344.0, 12.0, [0.64, 0.72, 0.80, 0.92], "center", 0.9);
        }
    }

    encodeCameraPage(buf, typeface, reading, _config, accent, ox = 198.0, oy = 58.0)
    {
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: ox + 290.0, centerY: oy + 289.0, widthPx: 548.0, heightPx: 548.0,
            cornerRadiusPx: 18.0, borderThicknessPx: 1.5,
            primaryColor: [0.065, 0.075, 0.095, 0.96], secondaryColor: [0.18, 0.22, 0.28, 0.90],
        });
        GaugeComponents.appendText(buf, typeface, "SURROUND GPU CAMERA (ZERO PCIe READBACK)", ox + 290.0, oy + 42.0, 14.5, accent, "center", 1.1);
        GaugeComponents.appendAuxiliaryCameraRegion(buf, ox + 290.0, oy + 284.0, 508.0, 416.0, 14.0, true);
        GaugeComponents.appendText(
            buf, typeface, `STEER ${(reading.steeringNormalized * 450.0).toFixed(1)} DEG   |   TRAJECTORY OVERLAY ACTIVE`,
            ox + 290.0, oy + 522.0, 13.0, [0.80, 0.86, 0.92, 0.94], "center", 0.8);

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: ox + 816.0, centerY: oy + 289.0, widthPx: 472.0, heightPx: 548.0,
            cornerRadiusPx: 18.0, borderThicknessPx: 1.5,
            primaryColor: [0.065, 0.075, 0.095, 0.96], secondaryColor: [0.18, 0.22, 0.28, 0.90],
        });
        GaugeComponents.appendText(buf, typeface, "REAL-TIME GPU TELEMETRY OSCILLOSCOPE", ox + 816.0, oy + 42.0, 14.5, accent, "center", 1.1);

        const traces = [
            ["VEHICLE SPEED",  `${Math.round(reading.speedKph)} KPH`,      0.125, [0.20, 0.84, 0.98, 1.0], accent],
            ["ENGINE RPM",     `${Math.round(reading.engineRpm)} RPM`,     0.375, [0.24, 0.90, 0.58, 1.0], [1.0, 0.34, 0.28, 1.0]],
            ["LATERAL G",      `${reading.lateralG.toFixed(2)} G`,         0.625, [0.98, 0.72, 0.22, 1.0], [1.0, 0.42, 0.28, 1.0]],
            ["THROTTLE / BRK", `${Math.round(reading.throttle01 * 100)}%`, 0.875, [0.64, 0.56, 0.98, 1.0], accent],
        ];
        for (let i = 0; i < 4; i++)
        {
            const tr = traces[i];
            const sy = oy + 124.0 + i * 116.0;
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: ox + 816.0, centerY: sy, widthPx: 432.0, heightPx: 92.0,
                cornerRadiusPx: 10.0, borderThicknessPx: 1.0,
                primaryColor: [0.045, 0.052, 0.065, 0.95], secondaryColor: [0.14, 0.17, 0.22, 0.85],
            });
            GaugeComponents.appendOscilloscopeStrip(buf, ox + 816.0, sy + 8.0, 412.0, 62.0, tr[2], 1.6, 0.28, tr[3], tr[4]);
            GaugeComponents.appendText(buf, typeface, tr[0], ox + 612.0, sy - 28.0, 11.5, [0.70, 0.76, 0.84, 0.92], "left", 0.8);
            GaugeComponents.appendText(buf, typeface, tr[1], ox + 1020.0, sy - 28.0, 12.5, tr[3], "right", 0.8);
        }
    }

    encodeMediaPage(buf, typeface, reading, config, accent, ox = 198.0, oy = 58.0)
    {
        const tracks = [
            ["FRONTIER SYNTHESIS", "MIDNIGHT PROVING GROUND  |  FLAC 96KHZ"],
            ["SOLAR TELEMETRY",    "APEX HORIZON DRIVE  |  DOLBY ATMOS"],
            ["KINETIC VECTORS",    "COLLIMATED LIGHTWAVES  |  24-BIT PCM"],
            ["SURFEL NOCTURNE",    "CLEAN RADIANCE SUITE  |  STUDIO MASTER"],
        ];
        const cur = tracks[config.mediaTrackIndex % 4];

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: ox + 300.0, centerY: oy + 289.0, widthPx: 568.0, heightPx: 548.0,
            cornerRadiusPx: 18.0, borderThicknessPx: 1.5,
            primaryColor: [0.065, 0.075, 0.095, 0.96], secondaryColor: [0.18, 0.22, 0.28, 0.90],
        });
        GaugeComponents.appendText(buf, typeface, "STUDIO ACOUSTICS, VINYL & FM/DAB TUNER", ox + 300.0, oy + 42.0, 14.5, accent, "center", 1.1);
        GaugeComponents.appendText(buf, typeface, cur[0], ox + 300.0, oy + 102.0, 26.0, [0.96, 0.99, 1.0, 1.0], "center", 1.1, 0.04);
        GaugeComponents.appendText(buf, typeface, cur[1], ox + 300.0, oy + 138.0, 13.0, accent, "center", 0.9);

        for (let b = 0; b < 24; b++)
        {
            const bx = ox + 58.0 + b * 21.0;
            const ph = reading.elapsedSeconds * (3.2 + b * 0.27) + b * 0.65;
            const lv = config.mediaPlaying
                ? Math.max(0.08, Math.min(0.98, 0.42 + 0.34 * Math.sin(ph) + 0.18 * Math.cos(ph * 1.7)))
                : 0.08;
            GaugeComponents.appendSegmentedMeter(buf, bx, oy + 290.0, 13.0, 196.0, 16, lv, 2.5, 2.0, true, [0.20, 0.80, 0.98, 0.96], accent);
        }

        this.registerButton(buf, typeface, ox + 124.0, oy + 478.0, 152.0, 56.0, config.mediaPlaying ? "PAUSE" : "PLAY", "VINYL / BT", config.mediaPlaying, HmiCommand.MediaPlayPause, config, accent);
        this.registerButton(buf, typeface, ox + 294.0, oy + 478.0, 152.0, 56.0, "NEXT TRACK", "SKIP >>", false, HmiCommand.MediaNextTrack, config, accent);
        this.registerButton(buf, typeface, ox + 470.0, oy + 478.0, 164.0, 56.0, `${config.radioFrequencyMhz.toFixed(1)} MHZ`, "FM / DAB TUNER", true, HmiCommand.RadioStepStationUp, config, [1.00, 0.48, 0.24, 1.0]);

        const sx = ox + 826.0, sy = oy + 289.0;
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: sx, centerY: sy, widthPx: 452.0, heightPx: 548.0,
            cornerRadiusPx: 18.0, borderThicknessPx: 1.5,
            primaryColor: [0.065, 0.075, 0.095, 0.96], secondaryColor: [0.18, 0.22, 0.28, 0.90],
        });
        GaugeComponents.appendText(buf, typeface, "CABIN 3D SOUNDSTAGE FOCUS (TOUCH TO AIM)", sx, oy + 42.0, 14.0, accent, "center", 1.0);

        const padY = oy + 300.0;
        this.hitRegions.push({ minX: sx - 150.0, minY: padY - 170.0, maxX: sx + 150.0, maxY: padY + 170.0, command: HmiCommand.SoundstagePadTouch });
        GaugeComponents.appendChassisSilhouette(buf, sx, padY, 196.0, 332.0, [0.10, 0.13, 0.18, 0.92], [0.32, 0.42, 0.54, 0.90]);
        GaugeComponents.appendCollimatedReticle(
            buf, sx, padY, 128.0, 1.4,
            config.cabinBalanceX * 92.0, config.cabinFadeY * 118.0, 9.5,
            [0.26, 0.68, 0.84, 0.55], accent);
        GaugeComponents.appendText(
            buf, typeface, `BAL ${(config.cabinBalanceX >= 0 ? "+" : "") + config.cabinBalanceX.toFixed(2)}   |   FADE ${(config.cabinFadeY >= 0 ? "+" : "") + config.cabinFadeY.toFixed(2)}`,
            sx, oy + 516.0, 14.0, [0.84, 0.90, 0.96, 0.95], "center", 0.9);
    }
}
