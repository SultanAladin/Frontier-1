/*========================================================================================================================================
                                                VEHICLECOCKPITINSTRUMENTATION.CPP
========================================================================================================================================*/
// 🧩 Implementation of AutoSpace 3D cockpit surface anchor adapter driving GPU VehicleInstrumentRasterization

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Source/Cockpit/VehicleCockpitInstrumentation.h"

#include "Engine/Constants/MathConstants.h"
#include "Engine/Mathematics/CoordinateSpace.h"

#include <cmath>

namespace AutoSpace
{

namespace
{

[[nodiscard]] Frontier::Mathematics::Axis3D RotateLocalAxisZ(
    const Frontier::Mathematics::Axis3D& LocalAxis,
    float                                CosYaw,
    float                                SinYaw) noexcept
{
    return Frontier::Mathematics::NormalizeAxis(
        {
            LocalAxis.X * CosYaw - LocalAxis.Y * SinYaw,
            LocalAxis.X * SinYaw + LocalAxis.Y * CosYaw,
            LocalAxis.Z
        },
        { 0.0f, 0.0f, 1.0f });
}

[[nodiscard]] Frontier::Mathematics::Axis3D TransformLocalPointZ(
    const Frontier::Mathematics::Axis3D& VehicleOriginWorld,
    const Frontier::Mathematics::Axis3D& LocalPoint,
    float                                CosYaw,
    float                                SinYaw) noexcept
{
    return {
        VehicleOriginWorld.X + LocalPoint.X * CosYaw - LocalPoint.Y * SinYaw,
        VehicleOriginWorld.Y + LocalPoint.X * SinYaw + LocalPoint.Y * CosYaw,
        VehicleOriginWorld.Z + LocalPoint.Z
    };
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                      LIFECYCLE
//------------------------------------------------------------------------------------------------------------------------

bool VehicleCockpitInstrumentation::InitializeGpuInstrumentation(
    Frontier::GeometricRaster::VulkanInterchange* BoundDevice,
    const std::filesystem::path&                  RepositoryRootPath,
    const std::filesystem::path&                  CompiledShaderDirectory)
{
    ConstructedQuads.reserve(Frontier::GeometricRaster::VehicleInstrument::kMaxInstrumentQuads);
    LayoutComposer.ResetAnimationIntegrators();
    AccumulatedSeconds = 0.0f;
    return GpuRasterizer.InitializeRasterizer(BoundDevice, RepositoryRootPath, CompiledShaderDirectory);
}

void VehicleCockpitInstrumentation::TeardownGpuInstrumentation() noexcept
{
    GpuRasterizer.TeardownRasterizer();
    ConstructedQuads.clear();
}

//------------------------------------------------------------------------------------------------------------------------
//                                         3D COCKPIT SURFACE ANCHOR TRANSFORMATION
//------------------------------------------------------------------------------------------------------------------------

std::array<VehicleCockpitInstrumentation::InstrumentSurfacePlane, Frontier::GeometricRaster::VehicleInstrument::kMaxInstrumentSurfaces>
VehicleCockpitInstrumentation::ConstructWorldSurfaces(
    const Frontier::Mathematics::Axis3D&     VehiclePositionWorld,
    float                                    VehicleYawDegrees,
    const VehicleUiInteractionConfiguration& Interaction,
    bool                                     IncludeInteriorDisplays,
    bool                                     IncludeExteriorViewportHud) const noexcept
{
    using Frontier::GeometricRaster::VehicleInstrument::InstrumentSurfaceOrdinal;
    using Frontier::GeometricRaster::VehicleInstrument::kMaxInstrumentSurfaces;

    std::array<InstrumentSurfacePlane, kMaxInstrumentSurfaces> Surfaces {};
    const VehicleCockpitAnchorLayout Anchor = QueryControlVehicleCockpitLayout();
    const float YawRad = VehicleYawDegrees * Frontier::Constants::DegToRadFloat;
    const float CosY   = std::cos(YawRad);
    const float SinY   = std::sin(YawRad);

    // [0] Collimated Optical Windshield HUD (60-deg optical combiner plane above dash binnacle)
    {
        auto& Hud = Surfaces[static_cast<std::size_t>(InstrumentSurfaceOrdinal::WindshieldHud)];
        Hud.SurfaceActive      = IncludeInteriorDisplays && Interaction.WindshieldHudEnabled;
        Hud.ScreenSpaceOverlay = false;
        Hud.OpticalGlassDual   = true;
        const Frontier::Mathematics::Axis3D CollimatedOriginLocal { 0.66f, 0.52f, 1.290f };
        const Frontier::Mathematics::Axis3D CollimatedUpLocal     { -0.50000f, 0.0f, 0.86603f };
        Hud.RightAxisWorld     = RotateLocalAxisZ(Anchor.WindshieldRightLocal, CosY, SinY);
        Hud.UpAxisWorld        = RotateLocalAxisZ(CollimatedUpLocal, CosY, SinY);
        Hud.OriginWorld        = TransformLocalPointZ(VehiclePositionWorld, CollimatedOriginLocal, CosY, SinY);
        Hud.WidthMeters        = Anchor.WindshieldWidthMeters;
        Hud.HeightMeters       = 0.148f;
        Hud.LuminanceGain      = 1.22f;
        Hud.DepthBiasMeters    = 0.008f;
    }

    // [1] Recessed Dashboard Instrument Cluster (+6.5 mm along normal, 2.5 mm proud of dark backing bezel)
    {
        auto& Cluster = Surfaces[static_cast<std::size_t>(InstrumentSurfaceOrdinal::InstrumentCluster)];
        Cluster.SurfaceActive      = IncludeInteriorDisplays;
        Cluster.ScreenSpaceOverlay = false;
        Cluster.OpticalGlassDual   = false;
        Cluster.RightAxisWorld     = RotateLocalAxisZ(Anchor.ClusterRightLocal, CosY, SinY);
        Cluster.UpAxisWorld        = RotateLocalAxisZ(Anchor.ClusterUpLocal, CosY, SinY);
        const auto ClusterNormal   = Frontier::Mathematics::NormalizeAxis(
            Frontier::Mathematics::EvaluateCross(Cluster.RightAxisWorld, Cluster.UpAxisWorld),
            { 0.0f, 0.0f, 1.0f });
        Cluster.OriginWorld        = TransformLocalPointZ(VehiclePositionWorld, Anchor.ClusterOriginLocal, CosY, SinY) + ClusterNormal * 0.0065f;
        Cluster.WidthMeters        = Anchor.ClusterWidthMeters;
        Cluster.HeightMeters       = Anchor.ClusterHeightMeters;
        Cluster.LuminanceGain      = 1.05f;
        Cluster.DepthBiasMeters    = 0.007f;
    }

    // [2] Center-Console Interactive HMI Touchscreen (+6.5 mm along normal, 2.5 mm proud of dark backing bezel)
    {
        auto& Hmi = Surfaces[static_cast<std::size_t>(InstrumentSurfaceOrdinal::HmiTablet)];
        Hmi.SurfaceActive      = IncludeInteriorDisplays;
        Hmi.ScreenSpaceOverlay = false;
        Hmi.OpticalGlassDual   = false;
        Hmi.RightAxisWorld     = RotateLocalAxisZ(Anchor.HmiRightLocal, CosY, SinY);
        Hmi.UpAxisWorld        = RotateLocalAxisZ(Anchor.HmiUpLocal, CosY, SinY);
        const auto HmiNormal   = Frontier::Mathematics::NormalizeAxis(
            Frontier::Mathematics::EvaluateCross(Hmi.RightAxisWorld, Hmi.UpAxisWorld),
            { 0.0f, 0.0f, 1.0f });
        Hmi.OriginWorld        = TransformLocalPointZ(VehiclePositionWorld, Anchor.HmiOriginLocal, CosY, SinY) + HmiNormal * 0.0065f;
        Hmi.WidthMeters        = Anchor.HmiWidthMeters;
        Hmi.HeightMeters       = Anchor.HmiHeightMeters;
        Hmi.LuminanceGain      = 1.05f;
        Hmi.DepthBiasMeters    = 0.007f;
    }

    // [3] Exterior 2D Viewport Telemetry Overlay (320 x 180 virtual mm normalized grid)
    {
        auto& Overlay = Surfaces[static_cast<std::size_t>(InstrumentSurfaceOrdinal::ViewportHud)];
        Overlay.SurfaceActive      = IncludeExteriorViewportHud && Interaction.ViewportHudEnabled;
        Overlay.ScreenSpaceOverlay = true;
        Overlay.OpticalGlassDual   = false;
        Overlay.WidthMeters        = 0.320f;
        Overlay.HeightMeters       = 0.180f;
        Overlay.LuminanceGain      = 1.0f;
    }

    return Surfaces;
}

//------------------------------------------------------------------------------------------------------------------------
//                                          QUAD ASSEMBLY & VIEWPORT RASTERIZATION
//------------------------------------------------------------------------------------------------------------------------

void VehicleCockpitInstrumentation::AdvanceAndConstructQuads(
    float                                    Δt,
    const VehicleTelemetryReading&           Telemetry,
    const VehicleUiInteractionConfiguration& Interaction,
    const Frontier::Mathematics::Axis3D&     VehiclePositionWorld,
    float                                    VehicleYawDegrees,
    bool                                     IncludeInteriorDisplays,
    bool                                     IncludeExteriorViewportHud)
{
    AccumulatedSeconds += Δt;
    ActiveSurfaces = ConstructWorldSurfaces(
        VehiclePositionWorld,
        VehicleYawDegrees,
        Interaction,
        IncludeInteriorDisplays,
        IncludeExteriorViewportHud);

    if (!GpuRasterizer.QueryReady())
    {
        ConstructedQuads.clear();
        return;
    }

    LayoutComposer.AdvanceAndConstructQuads(
        Δt,
        Telemetry,
        Interaction,
        ActiveSurfaces,
        GpuRasterizer.InspectCharacterSheet(),
        ConstructedQuads);
}

VehicleCockpitInstrumentation::SurfaceRayIntersectionResult
VehicleCockpitInstrumentation::EvaluateHmiCursorIntersection(
    const Frontier::GeometricRaster::PerspectiveCameraBasis& Camera,
    float                                                    NormalizedCursorX,
    float                                                    NormalizedCursorY) const noexcept
{
    const auto HmiIdx = static_cast<std::size_t>(
        Frontier::GeometricRaster::VehicleInstrument::InstrumentSurfaceOrdinal::HmiTablet);
    return LayoutComposer.EvaluateHmiRayIntersection(
        Camera,
        NormalizedCursorX,
        NormalizedCursorY,
        ActiveSurfaces[HmiIdx]);
}

bool VehicleCockpitInstrumentation::RasterizeOntoViewport(
    VkImageView                                              WorldSourceView,
    VkImageView                                              SceneDepthView,
    bool                                                     DepthOcclusionReady,
    float                                                    DepthNearMeters,
    float                                                    DepthFarMeters,
    uint32_t                                                 TargetWidthPx,
    uint32_t                                                 TargetHeightPx,
    const Frontier::GeometricRaster::PerspectiveCameraBasis& Camera,
    InstrumentViewportResult&                                OutResult)
{
    InstrumentViewportRequest Req {};
    Req.WorldSourceView     = WorldSourceView;
    Req.SceneDepthView      = SceneDepthView;
    Req.DepthOcclusionReady = DepthOcclusionReady;
    Req.DepthNearMeters     = DepthNearMeters;
    Req.DepthFarMeters      = DepthFarMeters;
    Req.TargetWidthPx       = TargetWidthPx;
    Req.TargetHeightPx      = TargetHeightPx;
    Req.ElapsedSeconds      = AccumulatedSeconds;
    Req.Camera              = Camera;
    Req.Surfaces            = ActiveSurfaces;
    Req.Quads               = ConstructedQuads;
    return GpuRasterizer.RasterizeOntoGpuViewport(Req, OutResult);
}

bool VehicleCockpitInstrumentation::ReadbackLatestTargetRgba8(
    std::vector<uint8_t>& OutRgba8,
    uint32_t&             OutWidthPx,
    uint32_t&             OutHeightPx)
{
    return GpuRasterizer.ReadbackLatestTargetRgba8(OutRgba8, OutWidthPx, OutHeightPx);
}

} // namespace AutoSpace
