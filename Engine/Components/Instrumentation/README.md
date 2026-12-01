# 🧩 `Engine/Components/Instrumentation/`

> **TL;DR**: Modular, zero-pixel-loop CPU primitive encoders emitting contiguous `96 B` `InstrumentPrimitiveEntry` buffers for GPU vertex-dilated SDF & MSDF rasterization (`11` header/source files).

---

## Units

| Unit | Responsibility |
| :--- | :--- |
| `InstrumentPrimitiveBuffer` | `96 B` GPU instance layout (`static_assert`), scissor clip stack, and procedural geometric distance-field typeface sheet |
| `InstrumentSpringMotion` | Sub-stepped 2nd-order spring-damper solver (`Position` + `Velocity` for needle trails) and `PeakHoldIndicator` |
| `ModularGaugeComponents` | Reusable composable primitives: `RoundedPanel`, `RadialArc`, `PolarTickRing`, `TaperedNeedle`, `ChevronSignal`, `QuadraticBezier`, `CharacterRun`, `RollingSpeedReadout`, `SegmentedMeter`, `CollimatedReticle`, `OscilloscopeStrip`, `AuxiliaryCameraRegion`, `ChassisThermalZone`, and `InteractiveTouchTile` |
| `WindshieldOpticalHudEncoder` | Surface 1 (`1024x512`): Panoramic interactive AR HUD projecting 3D road carpets, curved Fuel Station routes, `75m` lead-vehicle radar locks, oncoming-lane collision shields, Bio-LiDAR animal crossing trackers, and interactive Low/Out-of-Fuel HUD touch actions |
| `InstrumentClusterEncoder` | Surface 2 (`1280x480`): Digital cluster supporting 7 live-switchable themes: `ChronoDualDial`, `HorizontalRibbonTach`, `MinimalistPerformanceHalo`, `SportChronoGForce`, `ApexHockeyRibbon`, `LuxuryFiligreeMedallion` (18k champagne-gold & midnight horological mandala guilloche), and `CobaltDualDialShowcase` (electric cobalt-blue dual dials + swept cyan radar fans & center GT coupe silhouette) |
| `CenterConsoleHmiEncoder` | Surface 3 (`1280x720`): 5-page touch-interactive automotive OS (`Navigation`, `Dynamics`, `Climate`, `CameraTelemetry`, `Media`) |
| `DashboardWidgetOverlayEncoder` | Surface 4 (`1920x1080`): Switchable on-screen Watch-Ultra circular complications (`FuelLiquid`, `LidarRadar`, `ThermalTick`, `V2xChat`, `CompassEta`, `BoostPsi`, `SosOctagon`), dark-glass Bento telemetry cards (`FuelForecast`, `TractionRisk`, `BrakeReaction`, `RegenRecovery`, `PowertrainState`), and `1.0–5.0s` spring-animated auto-destroying dashboard popups |
