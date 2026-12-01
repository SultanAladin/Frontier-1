/*========================================================================================================================================
                                                       COCKPITDISPLAYLAYOUT.H
========================================================================================================================================*/
// 🧩 AutoSpace 3D cockpit display layout composing generic SurfaceCanvas GPU components for HUD, Cluster, and HMI surfaces

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/GeometricRaster/GlobalIllumination/TieredWorldRenderSequence.h"
#include "Engine/GeometricRaster/SurfaceCanvas/SurfaceCanvasComponents.h"
#include "Engine/GeometricRaster/SurfaceCanvas/SurfaceCanvasRasterization.h"
#include "Source/Geometry/StudioProceduralSurface.h"

#include <array>
#include <cstdint>
#include <filesystem>
#include <span>
#include <string_view>
#include <vector>

namespace AutoSpace
{

//------------------------------------------------------------------------------------------------------------------------
//                                                      ENUMERATIONS
//------------------------------------------------------------------------------------------------------------------------

enum class CockpitSurfaceSlot : uint8_t
{
    WindshieldOpticalHud = 0u,
    DashboardCluster     = 1u,
    ConsoleHmiTablet     = 2u,
    ExteriorCornerHud    = 3u
};

enum class ClusterVisualTheme : uint8_t
{
    TwinDialGt       = 0u,
    MotorsportRibbon = 1u,
    MinimalistHalo   = 2u,
    Count            = 3u
};

enum class HmiPageOrdinal : uint8_t
{
    DriveDynamics     = 0u,
    TrackTelemetry    = 1u,
    ThermalPowertrain = 2u,
    NavigationOptics  = 3u,
    Count             = 4u
};

enum class HmiControlOrdinal : uint32_t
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

struct CockpitTelemetryReading
{
    float                                        SpeedKph               = 0.0f;
    float                                        EngineRpm              = 800.0f;
    float                                        RedlineRpm             = 7800.0f;
    int32_t                                      ActiveGear             = 1;
    float                                        ThrottleNormalized     = 0.0f;
    float                                        BrakeNormalized        = 0.0f;
    float                                        HandbrakeNormalized    = 0.0f;
    float                                        SteeringNormalized     = 0.0f;
    float                                        LateralAccelerationG   = 0.0f;
    float                                        LongitudinalAccelG     = 0.0f;
    float                                        ChassisYawDegrees      = 0.0f;
    float                                        PitchDegrees           = 0.0f;
    float                                        RollDegrees            = 0.0f;
    std::array<float, 4u>                        WheelSlipNormalized    { 0.0f, 0.0f, 0.0f, 0.0f };
    std::array<float, 4u>                        TyreTemperatureCelsius { 68.0f, 68.0f, 74.0f, 74.0f };
    float                                        CoolantCelsius         = 91.0f;
    float                                        OilPressureBar         = 4.6f;
    float                                        NavigationDistanceM    = 240.0f;
    float                                        NavigationTurnDegrees  = 35.0f;
    bool                                         AbsIntervening         = false;
    bool                                         TractionAssistEnabled  = true;
    bool                                         AutomaticTransmission  = true;
    bool                                         InteriorCameraActive   = false;
    std::string_view                             CameraTitle            { "COCKPIT" };
    Frontier::GeometricRaster::WorldRenderEngine ActiveRenderEngine     = Frontier::GeometricRaster::WorldRenderEngine::SurfelGi;
};

struct CockpitInteractionConfiguration
{
    ClusterVisualTheme ActiveClusterTheme     = ClusterVisualTheme::TwinDialGt;
    HmiPageOrdinal     ActiveHmiPage          = HmiPageOrdinal::DriveDynamics;
    HmiControlOrdinal  HoveredControl         = HmiControlOrdinal::None;
    HmiControlOrdinal  LastActivatedControl   = HmiControlOrdinal::None;
    float              ActivationPulseSeconds = 0.0f;
    float              ScopeRangeMeters       = 28.0f;
    bool               WindshieldHudEnabled   = true;
    bool               ViewportHudEnabled     = true;
};

struct HmiCursorHitReading
{
    bool              SurfaceHit        = false;
    float             RayDistanceMeters = 0.0f;
    float             SurfaceU          = 0.0f;
    float             SurfaceV          = 0.0f;
    HmiControlOrdinal HoveredControl    = HmiControlOrdinal::None;
};

//------------------------------------------------------------------------------------------------------------------------
//                                                 COCKPIT DISPLAY LAYOUT
//------------------------------------------------------------------------------------------------------------------------

class CockpitDisplayLayout
{
public:
    using PlanarSurfacePlane          = Frontier::GeometricRaster::SurfaceCanvas::PlanarSurfacePlane;
    using GpuSurfaceQuad64            = Frontier::GeometricRaster::SurfaceCanvas::GpuSurfaceQuad64;
    using SurfaceCanvasViewportResult = Frontier::GeometricRaster::SurfaceCanvas::SurfaceCanvasViewportResult;

    CockpitDisplayLayout();

    [[nodiscard]] bool InitializeGpuDisplays(
        Frontier::GeometricRaster::VulkanInterchange* BoundDevice,
        const std::filesystem::path&                  RepositoryRootPath,
        const std::filesystem::path&                  CompiledShaderDirectory);

    void TeardownGpuDisplays() noexcept;

    [[nodiscard]] bool QueryGpuReady() const noexcept { return GpuRasterizer.QueryReady(); }

    void ResetAnimationIntegrators() noexcept;

    [[nodiscard]] std::array<PlanarSurfacePlane, Frontier::GeometricRaster::SurfaceCanvas::kMaxPlanarSurfaces>
    ConstructWorldSurfaces(
        const Frontier::Mathematics::Axis3D&           ChassisPositionWorld,
        float                                          ChassisYawDegrees,
        const CockpitInteractionConfiguration&         Interaction,
        bool                                           IncludeInteriorDisplays,
        bool                                           IncludeExteriorViewportHud) const noexcept;

    void ConstructAnimatedSurfaceQuads(
        float                                          DeltaSeconds,
        const CockpitTelemetryReading&                 Telemetry,
        const CockpitInteractionConfiguration&         Interaction,
        const Frontier::Mathematics::Axis3D&           ChassisPositionWorld,
        float                                          ChassisYawDegrees,
        bool                                           IncludeInteriorDisplays,
        bool                                           IncludeExteriorViewportHud);

    [[nodiscard]] HmiCursorHitReading EvaluateHmiCursorIntersection(
        const Frontier::GeometricRaster::PerspectiveCameraBasis& Camera,
        float                                                    NormalizedCursorX,
        float                                                    NormalizedCursorY) const noexcept;

    [[nodiscard]] bool RasterizeOntoViewport(
        VkImageView                                              WorldSourceView,
        VkImageView                                              SceneDepthView,
        bool                                                     DepthOcclusionReady,
        float                                                    DepthNearMeters,
        float                                                    DepthFarMeters,
        uint32_t                                                 TargetWidthPx,
        uint32_t                                                 TargetHeightPx,
        const Frontier::GeometricRaster::PerspectiveCameraBasis& Camera,
        SurfaceCanvasViewportResult&                             OutResult);

    [[nodiscard]] bool ReadbackLatestTargetRgba8(
        std::vector<uint8_t>& OutRgba8,
        uint32_t&             OutWidthPx,
        uint32_t&             OutHeightPx);

    [[nodiscard]] std::span<const GpuSurfaceQuad64> InspectConstructedQuads() const noexcept { return ConstructedQuads; }
    [[nodiscard]] const auto& InspectActiveSurfaces() const noexcept { return ActiveSurfaces; }
    [[nodiscard]] const Frontier::GeometricRaster::SurfaceCanvas::TypefaceDistanceSheet& InspectTypefaceSheet() const noexcept
    {
        return GpuRasterizer.InspectTypefaceSheet();
    }

    [[nodiscard]] static const char* DescribeClusterTheme(ClusterVisualTheme Theme) noexcept;
    [[nodiscard]] static const char* DescribeRenderEngineShort(Frontier::GeometricRaster::WorldRenderEngine Engine) noexcept;

private:
    void ConstructWindshieldHudSurface(
        Frontier::GeometricRaster::SurfaceCanvas::PlanarSurfaceBuilder& Builder,
        const CockpitTelemetryReading&                                  Telemetry) const;

    void ConstructDashboardClusterSurface(
        Frontier::GeometricRaster::SurfaceCanvas::PlanarSurfaceBuilder& Builder,
        const CockpitTelemetryReading&                                  Telemetry,
        const CockpitInteractionConfiguration&                          Interaction) const;

    void ConstructClusterTwinDialGt(
        Frontier::GeometricRaster::SurfaceCanvas::PlanarSurfaceBuilder& Builder,
        const CockpitTelemetryReading&                                  Telemetry,
        float                                                           RpmNorm01,
        float                                                           SpeedNorm01,
        const char*                                                     GearString) const;

    void ConstructClusterMotorsportRibbon(
        Frontier::GeometricRaster::SurfaceCanvas::PlanarSurfaceBuilder& Builder,
        const CockpitTelemetryReading&                                  Telemetry,
        float                                                           RpmNorm01,
        const char*                                                     GearString) const;

    void ConstructClusterMinimalistHalo(
        Frontier::GeometricRaster::SurfaceCanvas::PlanarSurfaceBuilder& Builder,
        const CockpitTelemetryReading&                                  Telemetry,
        float                                                           RpmNorm01,
        float                                                           SpeedNorm01,
        const char*                                                     GearString) const;

    void ConstructHmiTabletSurface(
        Frontier::GeometricRaster::SurfaceCanvas::PlanarSurfaceBuilder& Builder,
        const CockpitTelemetryReading&                                  Telemetry,
        const CockpitInteractionConfiguration&                          Interaction);

    void ConstructExteriorCornerHud(
        Frontier::GeometricRaster::SurfaceCanvas::PlanarSurfaceBuilder& Builder,
        const CockpitTelemetryReading&                                  Telemetry) const;

    Frontier::GeometricRaster::SurfaceCanvas::SurfaceCanvasRasterization GpuRasterizer {};
    Frontier::GeometricRaster::SurfaceCanvas::SpringScalarIntegrator     RpmSpring {};
    Frontier::GeometricRaster::SurfaceCanvas::SpringScalarIntegrator     SpeedSpring {};
    Frontier::GeometricRaster::SurfaceCanvas::SpringScalarIntegrator     ThrottleSpring {};
    Frontier::GeometricRaster::SurfaceCanvas::SpringScalarIntegrator     BrakeSpring {};
    Frontier::GeometricRaster::SurfaceCanvas::SpringScalarIntegrator     SteerSpring {};
    std::array<PlanarSurfacePlane, Frontier::GeometricRaster::SurfaceCanvas::kMaxPlanarSurfaces> ActiveSurfaces {};
    std::vector<GpuSurfaceQuad64>                                        ConstructedQuads {};
    std::vector<Frontier::GeometricRaster::SurfaceCanvas::SurfaceHitRegion> ActiveHmiRegions {};
    double                                                               ElapsedSeconds = 0.0;
    float                                                                PeakRpmNorm01  = 0.0f;
    float                                                                PeakGForce     = 0.0f;
};

} // namespace AutoSpace
