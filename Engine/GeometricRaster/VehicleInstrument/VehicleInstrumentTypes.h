/*========================================================================================================================================
                                                       VEHICLEINSTRUMENTTYPES.H
========================================================================================================================================*/
// 🧩 Core GPU-aligned structures, surface specifications, telemetry readings, and spring dynamics for vehicle cockpit instruments

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/GeometricRaster/GlobalIllumination/TieredWorldRenderSequence.h"
#include "Engine/Mathematics/AxisCoordinates.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <string_view>

namespace Frontier::GeometricRaster::VehicleInstrument
{

//------------------------------------------------------------------------------------------------------------------------
//                                                       CONSTANTS
//------------------------------------------------------------------------------------------------------------------------

inline constexpr uint32_t kMaxInstrumentSurfaces = 4u;    // [count] - [0]=WindshieldHud, [1]=Cluster, [2]=HmiTablet, [3]=ViewportHud
inline constexpr uint32_t kMaxInstrumentQuads    = 4096u; // [count] - Per-tick instanced GPU vector/typography primitive budget

//------------------------------------------------------------------------------------------------------------------------
//                                                      ENUMERATIONS
//------------------------------------------------------------------------------------------------------------------------

enum class InstrumentSurfaceOrdinal : uint8_t
{
    WindshieldHud     = 0u,
    InstrumentCluster = 1u,
    HmiTablet         = 2u,
    ViewportHud       = 3u,
    Count             = 4u
};

enum class InstrumentShapeOrdinal : uint8_t
{
    RoundedRectangle  = 0u,
    RadialArcRing     = 1u,
    RadialTickComb    = 2u,
    TaperedCapsule    = 3u,
    SegmentedRibbon   = 4u,
    VectorSymbol      = 5u,
    DistanceCharacter = 6u
};

enum class VectorSymbolOrdinal : uint8_t
{
    NavigationChevron = 0u,
    CautionTriangle   = 1u,
    TopDownVehicle    = 2u,
    ReticleCrosshair  = 3u
};

enum class InstrumentBlendMode : uint8_t
{
    PremultipliedAlpha = 0u,
    AdditiveOptical    = 1u,
    PureAdditiveGlow   = 2u
};

enum class InstrumentTypefaceSlot : uint8_t
{
    DisplayBold = 0u, // SpaceGrotesk-Bold: speed, RPM, gear numerals, primary headings
    UiSemiBold  = 1u, // Archivo-SemiBold: HMI controls, labels, navigation prompts
    TabularMono = 2u, // JetBrainsMono-Bold: fixed-width telemetry & thermal readouts
    Count       = 3u
};

enum class ClusterVisualTheme : uint8_t
{
    TwinDialGt         = 0u, // Classic dual-ring GT tachometer + speedometer with spring needles
    MotorsportRibbon   = 1u, // Linear F1/GT3 overhead shift-light ribbon + giant central gear/speed
    MinimalistHalo     = 2u, // Concentric illuminated energy/RPM halo + clean autonomous road telemetry
    Count              = 3u
};

enum class HmiPageOrdinal : uint8_t
{
    DriveDynamics      = 0u, // Live tactical vehicle vector scope + drive mode / assist controls
    TrackTelemetry     = 1u, // G-force friction circle + 4-corner slip & brake/throttle traces
    ThermalPowertrain  = 2u, // 4-corner tyre temperatures, oil/coolant gauges, torque split
    NavigationOptics   = 3u, // Turn-by-turn route guidance, HUD brightness, render engine selector
    Count              = 4u
};

enum class HmiControlOrdinal : uint8_t
{
    None                   = 0u,
    SelectTabDynamics      = 1u,
    SelectTabTelemetry     = 2u,
    SelectTabThermal       = 3u,
    SelectTabNavigation    = 4u,
    CycleClusterTheme      = 5u,
    ToggleWindshieldHud    = 6u,
    ToggleTractionAssist   = 7u,
    ToggleTransmissionMode = 8u,
    CycleRenderEngine      = 9u,
    CycleScopeRange        = 10u,
    Count                  = 11u
};

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct RgbaColor
{
    float R = 1.0f; // [0-1] - Display-referred red channel
    float G = 1.0f; // [0-1] - Display-referred green channel
    float B = 1.0f; // [0-1] - Display-referred blue channel
    float A = 1.0f; // [0-1] - Opacity channel

    [[nodiscard]] constexpr uint32_t PackRgba8() const noexcept
    {
        const auto Quantize = [](float Channel) constexpr noexcept -> uint32_t
        {
            const float Clamped = Channel < 0.0f ? 0.0f : (Channel > 1.0f ? 1.0f : Channel);
            return static_cast<uint32_t>(Clamped * 255.0f + 0.5f) & 0xFFu;
        };
        return Quantize(R) | (Quantize(G) << 8u) | (Quantize(B) << 16u) | (Quantize(A) << 24u);
    }

    [[nodiscard]] constexpr RgbaColor ScaleOpacity(float Factor) const noexcept
    {
        return { R, G, B, A * Factor };
    }
};

struct InstrumentSurfacePlane
{
    bool                SurfaceActive      = false;                   // [-]   - Enables rasterization of primitives targeting this surface
    bool                ScreenSpaceOverlay = false;                   // [-]   - True for 2D normalized viewport overlay; false for 3D world plane
    bool                OpticalGlassDual   = false;                   // [-]   - True for collimated windshield glass projection
    Mathematics::Axis3D OriginWorld        { 0.0f, 0.0f, 0.0f };      // [m]   - Bottom-left world corner of oriented display rectangle
    Mathematics::Axis3D RightAxisWorld     { 1.0f, 0.0f, 0.0f };      // [-]   - Unit horizontal axis (u = 0 -> 1)
    Mathematics::Axis3D UpAxisWorld        { 0.0f, 0.0f, 1.0f };      // [-]   - Unit vertical axis (v = 0 -> 1)
    float               WidthMeters        = 0.36f;                   // [m]   - Physical width along RightAxisWorld (or virtual width for 2D HUD)
    float               HeightMeters       = 0.16f;                   // [m]   - Physical height along UpAxisWorld (or virtual height for 2D HUD)
    float               LuminanceGain      = 1.0f;                    // [-]   - Radiance / brightness multiplier
    float               DepthBiasMeters    = 0.006f;                  // [m]   - Forward depth tolerance against PrimaryVisDepthImage2D
};

struct alignas(16) GpuInstrumentQuad64
{
    float    BoundsUv[4]             {}; // [0-1] - (MinU, MinV, MaxU, MaxV) on target surface plane
    uint32_t PackedColorsMeta[4]     {}; // [bit] - [0]=PrimaryRgba8, [1]=SecondaryRgba8, [2]=Shape|Surface|Blend|Sub, [3]=Reserved
    float    ShapeParams0[4]         {}; // [-]   - Analytical SDF / UV parameters 0
    float    ShapeParams1[4]         {}; // [-]   - Analytical SDF / UV parameters 1
};
static_assert(sizeof(GpuInstrumentQuad64) == 64u, "GpuInstrumentQuad64 must equal 64 bytes.");

struct SpringScalarIntegrator
{
    float Position = 0.0f; // [-]   - Current integrated scalar reading
    float Velocity = 0.0f; // [1/s] - Current scalar rate of change
    float ω        = 24.0f; // [rad/s] - Natural angular frequency
    float ζ        = 0.82f; // [-]   - Damping ratio (<1 slight sporty overshoot, 1 critical)
    bool  Seeded   = false; // [-]   - True once initial reading has been latched

    void Reset(float InitialReading) noexcept
    {
        Position = InitialReading;
        Velocity = 0.0f;
        Seeded   = true;
    }

    float Advance(float TargetReading, float Δt) noexcept
    {
        if (!Seeded || Δt <= 0.0f || Δt > 0.5f)
        {
            Reset(TargetReading);
            return Position;
        }
        // Semi-implicit Euler sub-stepped for unconditional stability up to ω = 45 rad/s
        const uint32_t SubSteps = (Δt > 0.016f) ? 3u : 2u;
        const float    StepDt   = Δt / static_cast<float>(SubSteps);
        for (uint32_t Step = 0u; Step < SubSteps; ++Step)
        {
            const float Accel = ω * ω * (TargetReading - Position) - 2.0f * ζ * ω * Velocity;
            Velocity += Accel * StepDt;
            Position += Velocity * StepDt;
        }
        return Position;
    }
};

struct VehicleTelemetryReading
{
    float                  SpeedKph               = 0.0f;                    // [km/h] - Ground speed magnitude
    float                  EngineRpm              = 800.0f;                  // [rpm]  - Crankshaft speed
    float                  RedlineRpm             = 7800.0f;                 // [rpm]  - Redline ceiling
    int32_t                ActiveGear             = 1;                       // [-]    - -1=R, 0=N, 1..8=forward gears
    float                  ThrottleNormalized     = 0.0f;                    // [0-1]  - Accelerator pedal travel
    float                  BrakeNormalized        = 0.0f;                    // [0-1]  - Brake pedal travel
    float                  HandbrakeNormalized    = 0.0f;                    // [0-1]  - Rear mechanical lock
    float                  SteeringNormalized     = 0.0f;                    // [-1,1] - Steering input (-1 left, +1 right)
    float                  LateralAccelerationG   = 0.0f;                    // [g]    - Cornering lateral load
    float                  LongitudinalAccelG     = 0.0f;                    // [g]    - Braking / launch load
    float                  VehicleYawDegrees      = 0.0f;                    // [deg]  - World heading angle
    float                  PitchDegrees           = 0.0f;                    // [deg]  - Chassis pitch angle
    float                  RollDegrees            = 0.0f;                    // [deg]  - Chassis roll angle
    std::array<float, 4u>  WheelSlipNormalized    { 0.0f, 0.0f, 0.0f, 0.0f }; // [0-1] - FL, FR, RL, RR combined slip
    std::array<float, 4u>  TyreTemperatureCelsius { 68.0f, 68.0f, 74.0f, 74.0f }; // [C] - FL, FR, RL, RR tread temperature
    float                  CoolantCelsius         = 91.0f;                   // [C]    - Engine coolant temperature
    float                  OilPressureBar         = 4.6f;                    // [bar]  - Lubrication rail pressure
    float                  NavigationDistanceM    = 240.0f;                  // [m]    - Distance to next turn maneuver
    float                  NavigationTurnDegrees  = 35.0f;                   // [deg]  - Upcoming turn angle (+right, -left)
    bool                   AbsIntervening         = false;                   // [-]    - Anti-lock brake modulation active
    bool                   TractionAssistEnabled  = true;                    // [-]    - Stability / traction assist enabled
    bool                   AutomaticTransmission  = true;                    // [-]    - True for automatic D1..D8, false for manual M1..M8
    bool                   InteriorCameraActive   = false;                   // [-]    - True when viewing from Driver or HMI camera
    std::string_view       CameraTitle            { "COCKPIT" };             // [-]    - Active camera preset label
    WorldRenderEngine      ActiveRenderEngine     = WorldRenderEngine::SurfelGi; // [-] - Active primary world render engine
};

struct VehicleUiInteractionConfiguration
{
    ClusterVisualTheme ActiveClusterTheme     = ClusterVisualTheme::TwinDialGt;
    HmiPageOrdinal     ActiveHmiPage          = HmiPageOrdinal::DriveDynamics;
    HmiControlOrdinal  HoveredControl         = HmiControlOrdinal::None;
    HmiControlOrdinal  LastActivatedControl   = HmiControlOrdinal::None;
    float              ActivationPulseSeconds = 0.0f;  // [s]   - Remaining click highlight duration
    float              ScopeRangeMeters       = 28.0f; // [m]   - HMI tactical vehicle scope radius
    bool               WindshieldHudEnabled   = true;  // [-]   - Toggles windshield optical HUD
    bool               ViewportHudEnabled     = true;  // [-]   - Toggles 2D corner telemetry HUD in exterior views
};

struct SurfaceRayIntersectionResult
{
    bool              SurfaceHit      = false;                  // [-]   - True when cursor ray intersects the target 3D plane
    float             RayDistanceM    = 0.0f;                   // [m]   - Distance from camera eye to hit point
    float             SurfaceU        = 0.0f;                   // [0-1] - Horizontal normalized coordinate
    float             SurfaceV        = 0.0f;                   // [0-1] - Vertical normalized coordinate
    HmiControlOrdinal HoveredControl  = HmiControlOrdinal::None; // [-]  - Hit interactive HMI control (if any)
};

} // namespace Frontier::GeometricRaster::VehicleInstrument
