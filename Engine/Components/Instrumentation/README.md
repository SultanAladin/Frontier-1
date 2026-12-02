# 🧩 `Engine/Components/Instrumentation/`

> **TL;DR**: Modular, zero-pixel-loop C++20 primitive & widget encoders emitting contiguous `96 B` `InstrumentPrimitiveEntry` buffers for GPU vertex-dilated SDF & TrueType SDF rasterization (`13` header/source files).

---

## Units

| Unit | Responsibility |
| :--- | :--- |
| `InstrumentPrimitiveBuffer` | `96 B` GPU instance layout (`static_assert`), scissor clip stack, procedural `512x512` geometric SDF typeface sheet (`InitializeGeometricTypeface`), and zero-dependency C++20 TrueType (`.ttf`) `1024x1024` signed-distance font loader (`LoadTrueTypeFile`, `LoadTrueTypeMemory`) |
| `InstrumentSpringMotion` | Sub-stepped 2nd-order spring-damper solver (`Position` + `Velocity` for needle trails) and `PeakHoldIndicator` |
| `ModularGaugeComponents` | Reusable low-level SDF primitives: `RoundedPanel`, `OrientedBar`, `RadialArc`, `PolarTickRing`, `TaperedNeedle`, `ChevronSignal`, `QuadraticBezier`, `CharacterRun`, `RollingSpeedReadout`, `SegmentedMeter`, `CollimatedReticle`, `OscilloscopeStrip`, `AuxiliaryCameraRegion`, `ChassisThermalZone`, `InteractiveTouchTile`, and `ComplicationMotif` |
| `ReusableClusterWidgets` | Composable high-level C++20 automotive UI widgets: `ConcentricSportDial`, `CurvedFlankGauge`, `CurvedSegmentArc`, `SegmentedLevelBar`, `LateralLoadTarget`, `VerticalIndicatorColumn`, `CurvedRibbonTachometer`, `EllipticalProfileSelector`, `OctagonalGearReadout`, `HorologicalMedallion`, `NeonRadarDial`, `CurvedGearArc`, `LinearGearRow`, `DirectionalHeaderStrip`, `IsoTelltaleStrip`, `BrushedCentralTachometer`, `ConcentricWingGauge`, `FuelDispenserIcon`, `CoolantThermometerIcon`, and `OilTemperatureIcon` |
| `ReusableHmiAppWidgets` | Modular Android-Automotive Tablet HMI widgets: `LauncherAuroraBackdrop`, `LauncherSquircleIcon` (12 tactile squircle pictograms), `AndroidApplicationHeader`, `VehicleLightingStudioDiagram`, `AdaptiveSuspensionSideRig`, and `CabinSeatingLayoutRig` |
| `WindshieldOpticalHudEncoder` | Surface 1 (`1024x512`): Panoramic interactive AR HUD projecting 3D road carpets, curved Fuel Station routes, `75m` lead-vehicle radar locks, oncoming-lane collision shields, Bio-LiDAR animal crossing trackers, and interactive Low/Out-of-Fuel HUD touch actions |
| `InstrumentClusterEncoder` | Surface 2 (`1280x480`): Modular digital cluster composing `ReusableClusterWidgets` across 5 live-switchable themes: `SportChronoGForce`, `ApexHockeyRibbon`, `LuxuryFiligreeMedallion`, `CobaltDualDialShowcase`, and `GrandTourerQuadWing` |
| `CenterConsoleHmiEncoder` | Surface 3 (`1280x720`): Touch-interactive Android-Automotive Tablet HMI OS featuring a 12-icon Squircle App Launcher plus playable Android apps (`Car Configuration Studio` [Lights, Air Suspension, Seating Arrangement], `Feed & GT Magazine`, `Automotive Market App Store` with live download progress, playable 60-FPS `Game Center: Apex Neon Runner` with `Play Again` loop, `Theme Studio`, `File & Telemetry Vault`, `Navigation`, `Dynamics`, `Climate`, `CameraTelemetry`, and `Media / FM Radio`) |
| `DashboardWidgetOverlayEncoder` | Surface 4 (`1920x1080`): Switchable on-screen Watch-Ultra circular complications (`FuelLiquid`, `LidarRadar`, `ThermalTick`, `V2xChat`, `CompassEta`, `BoostPsi`, `SosOctagon`), dark-glass Bento telemetry cards (`FuelForecast`, `TractionRisk`, `BrakeReaction`, `RegenRecovery`, `PowertrainState`), and `1.0–5.0s` spring-animated auto-destroying dashboard popups |
