/*========================================================================================================================================
                                                      VEHICLEINSTRUMENTLAYOUT.H
========================================================================================================================================*/
// 🧩 Animated three-surface vehicle UI layout composer (Windshield HUD, 3-Theme Cluster, 4-Page Interactive HMI Tablet) + 3D ray hit-test

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/GeometricRaster/VehicleInstrument/CharacterDistanceSheet.h"
#include "Engine/GeometricRaster/VehicleInstrument/VehicleInstrumentComponents.h"
#include "Engine/GeometricRaster/VehicleInstrument/VehicleInstrumentTypes.h"

#include <array>
#include <cstdint>
#include <vector>

namespace Frontier::GeometricRaster::VehicleInstrument
{

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct HmiControlHitRegion
{
    HmiControlOrdinal Control = HmiControlOrdinal::None;
    float             MinXMm  = 0.0f; // [mm] - Left bound on HMI surface
    float             MinYMm  = 0.0f; // [mm] - Bottom bound on HMI surface
    float             MaxXMm  = 0.0f; // [mm] - Right bound on HMI surface
    float             MaxYMm  = 0.0f; // [mm] - Top bound on HMI surface
};

class VehicleInstrumentLayout
{
public:
    VehicleInstrumentLayout();

    void ResetAnimationIntegrators() noexcept;

    void AdvanceAndConstructQuads(
        float                                                             Δt,
        const VehicleTelemetryReading&                                    Telemetry,
        const VehicleUiInteractionConfiguration&                          Interaction,
        const std::array<InstrumentSurfacePlane, kMaxInstrumentSurfaces>& Surfaces,
        const CharacterDistanceSheet&                                     FontSheet,
        std::vector<GpuInstrumentQuad64>&                                 OutQuads);

    [[nodiscard]] SurfaceRayIntersectionResult EvaluateHmiRayIntersection(
        const PerspectiveCameraBasis&  Camera,
        float                          NormalizedCursorX,
        float                          NormalizedCursorY,
        const InstrumentSurfacePlane&  HmiSurface) const noexcept;

    [[nodiscard]] static const char* DescribeClusterTheme(ClusterVisualTheme Theme) noexcept;
    [[nodiscard]] static const char* DescribeRenderEngineShort(WorldRenderEngine Engine) noexcept;

private:
    void ConstructWindshieldHudSurface(
        InstrumentSurfaceCanvas&                 Canvas,
        const VehicleTelemetryReading&           Telemetry,
        const VehicleUiInteractionConfiguration& Interaction);

    void ConstructInstrumentClusterSurface(
        InstrumentSurfaceCanvas&                 Canvas,
        const VehicleTelemetryReading&           Telemetry,
        const VehicleUiInteractionConfiguration& Interaction);

    void ConstructClusterTwinDialGt(
        InstrumentSurfaceCanvas&       Canvas,
        const VehicleTelemetryReading& Telemetry,
        float                          RpmNorm01,
        float                          SpeedNorm01,
        const char*                    GearString);

    void ConstructClusterMotorsportRibbon(
        InstrumentSurfaceCanvas&       Canvas,
        const VehicleTelemetryReading& Telemetry,
        float                          RpmNorm01,
        const char*                    GearString);

    void ConstructClusterMinimalistHalo(
        InstrumentSurfaceCanvas&       Canvas,
        const VehicleTelemetryReading& Telemetry,
        float                          RpmNorm01,
        float                          SpeedNorm01,
        const char*                    GearString);

    void ConstructHmiTabletSurface(
        InstrumentSurfaceCanvas&                 Canvas,
        const VehicleTelemetryReading&           Telemetry,
        const VehicleUiInteractionConfiguration& Interaction);

    void ConstructViewportCornerHud(
        InstrumentSurfaceCanvas&                 Canvas,
        const VehicleTelemetryReading&           Telemetry,
        const VehicleUiInteractionConfiguration& Interaction);

    void RegisterHmiHitRegion(
        HmiControlOrdinal Control,
        float             MinXMm,
        float             MinYMm,
        float             MaxXMm,
        float             MaxYMm);

    SpringScalarIntegrator           RpmSpring      {};
    SpringScalarIntegrator           SpeedSpring    {};
    SpringScalarIntegrator           ThrottleSpring {};
    SpringScalarIntegrator           BrakeSpring    {};
    SpringScalarIntegrator           SteerSpring    {};
    float                            PeakRpmNorm01  = 0.0f;
    float                            PeakGForce     = 0.0f;
    double                           ElapsedSeconds = 0.0;
    std::vector<HmiControlHitRegion> ActiveHmiRegions {};
};

} // namespace Frontier::GeometricRaster::VehicleInstrument
