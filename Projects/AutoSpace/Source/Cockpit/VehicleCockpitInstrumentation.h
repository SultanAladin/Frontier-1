/*========================================================================================================================================
                                                 VEHICLECOCKPITINSTRUMENTATION.H
========================================================================================================================================*/
// 🧩 AutoSpace 3D cockpit surface anchor adapter driving the modular GPU VehicleInstrumentRasterization unit (zero GI coupling)

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/GeometricRaster/VehicleInstrument/VehicleInstrumentLayout.h"
#include "Engine/GeometricRaster/VehicleInstrument/VehicleInstrumentRasterization.h"
#include "Source/Geometry/StudioProceduralSurface.h"

#include <array>
#include <cstdint>
#include <filesystem>
#include <span>
#include <vector>

namespace AutoSpace
{

//------------------------------------------------------------------------------------------------------------------------
//                                               COCKPIT INSTRUMENT ADAPTER
//------------------------------------------------------------------------------------------------------------------------

class VehicleCockpitInstrumentation
{
public:
    using InstrumentSurfacePlane            = Frontier::GeometricRaster::VehicleInstrument::InstrumentSurfacePlane;
    using InstrumentViewportRequest         = Frontier::GeometricRaster::VehicleInstrument::InstrumentViewportRequest;
    using InstrumentViewportResult          = Frontier::GeometricRaster::VehicleInstrument::InstrumentViewportResult;
    using VehicleTelemetryReading           = Frontier::GeometricRaster::VehicleInstrument::VehicleTelemetryReading;
    using VehicleUiInteractionConfiguration = Frontier::GeometricRaster::VehicleInstrument::VehicleUiInteractionConfiguration;
    using SurfaceRayIntersectionResult      = Frontier::GeometricRaster::VehicleInstrument::SurfaceRayIntersectionResult;
    using GpuInstrumentQuad64               = Frontier::GeometricRaster::VehicleInstrument::GpuInstrumentQuad64;

    VehicleCockpitInstrumentation() = default;

    [[nodiscard]] bool InitializeGpuInstrumentation(
        Frontier::GeometricRaster::VulkanInterchange* BoundDevice,
        const std::filesystem::path&                  RepositoryRootPath,
        const std::filesystem::path&                  CompiledShaderDirectory);

    void TeardownGpuInstrumentation() noexcept;

    [[nodiscard]] bool QueryGpuReady() const noexcept { return GpuRasterizer.QueryReady(); }

    [[nodiscard]] std::array<InstrumentSurfacePlane, Frontier::GeometricRaster::VehicleInstrument::kMaxInstrumentSurfaces>
    ConstructWorldSurfaces(
        const Frontier::Mathematics::Axis3D&           VehiclePositionWorld,
        float                                          VehicleYawDegrees,
        const VehicleUiInteractionConfiguration&       Interaction,
        bool                                           IncludeInteriorDisplays,
        bool                                           IncludeExteriorViewportHud) const noexcept;

    void AdvanceAndConstructQuads(
        float                                          Δt,
        const VehicleTelemetryReading&                 Telemetry,
        const VehicleUiInteractionConfiguration&       Interaction,
        const Frontier::Mathematics::Axis3D&           VehiclePositionWorld,
        float                                          VehicleYawDegrees,
        bool                                           IncludeInteriorDisplays,
        bool                                           IncludeExteriorViewportHud);

    [[nodiscard]] SurfaceRayIntersectionResult EvaluateHmiCursorIntersection(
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
        InstrumentViewportResult&                                OutResult);

    [[nodiscard]] bool ReadbackLatestTargetRgba8(
        std::vector<uint8_t>& OutRgba8,
        uint32_t&             OutWidthPx,
        uint32_t&             OutHeightPx);

    [[nodiscard]] std::span<const GpuInstrumentQuad64> InspectConstructedQuads() const noexcept { return ConstructedQuads; }
    [[nodiscard]] const auto& InspectActiveSurfaces() const noexcept { return ActiveSurfaces; }

private:
    Frontier::GeometricRaster::VehicleInstrument::VehicleInstrumentRasterization GpuRasterizer    {};
    Frontier::GeometricRaster::VehicleInstrument::VehicleInstrumentLayout        LayoutComposer   {};
    std::array<InstrumentSurfacePlane, Frontier::GeometricRaster::VehicleInstrument::kMaxInstrumentSurfaces> ActiveSurfaces {};
    std::vector<GpuInstrumentQuad64>                                             ConstructedQuads {};
    float                                                                        AccumulatedSeconds = 0.0f;
};

} // namespace AutoSpace
