/*========================================================================================================================================
                                                      COCKPITDISPLAYLAYOUT.CPP
========================================================================================================================================*/
// 🧩 Implementation of AutoSpace 3D cockpit HUD, 3-theme Cluster, and 4-page interactive HMI Tablet using generic SurfaceCanvas units

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Source/Cockpit/CockpitDisplayLayout.h"

#include "Engine/Constants/MathConstants.h"
#include "Engine/Mathematics/CoordinateSpace.h"

#include <algorithm>
#include <cmath>
#include <cstdio>

namespace AutoSpace
{

namespace
{

using namespace Frontier::GeometricRaster::SurfaceCanvas;

constexpr RgbaColor kCyanElectric   { 0.16f, 0.89f, 1.00f, 1.00f };
constexpr RgbaColor kEmeraldActive  { 0.18f, 0.92f, 0.56f, 1.00f };
constexpr RgbaColor kAmberWarning   { 1.00f, 0.70f, 0.18f, 1.00f };
constexpr RgbaColor kCrimsonRedline { 1.00f, 0.22f, 0.34f, 1.00f };
constexpr RgbaColor kCobaltAccent   { 0.24f, 0.56f, 1.00f, 1.00f };
constexpr RgbaColor kAlabasterInk   { 0.95f, 0.97f, 1.00f, 1.00f };
constexpr RgbaColor kMutedSlateInk  { 0.58f, 0.68f, 0.82f, 0.92f };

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
        LocalAxis);
}

[[nodiscard]] Frontier::Mathematics::Axis3D TransformLocalPointZ(
    const Frontier::Mathematics::Axis3D& OriginWorld,
    const Frontier::Mathematics::Axis3D& LocalPoint,
    float                                CosYaw,
    float                                SinYaw) noexcept
{
    return {
        OriginWorld.X + LocalPoint.X * CosYaw - LocalPoint.Y * SinYaw,
        OriginWorld.Y + LocalPoint.X * SinYaw + LocalPoint.Y * CosYaw,
        OriginWorld.Z + LocalPoint.Z
    };
}

void FormatGearText(int32_t Gear, bool AutoTrans, char (&OutBuffer)[16]) noexcept
{
    if (Gear < 0)
    {
        std::snprintf(OutBuffer, sizeof(OutBuffer), "R");
    }
    else if (Gear == 0)
    {
        std::snprintf(OutBuffer, sizeof(OutBuffer), "N");
    }
    else
    {
        std::snprintf(OutBuffer, sizeof(OutBuffer), "%c%d", AutoTrans ? 'D' : 'M', std::clamp(Gear, 1, 9));
    }
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                    LIFECYCLE & QUERIES
//------------------------------------------------------------------------------------------------------------------------

CockpitDisplayLayout::CockpitDisplayLayout()
{
    RpmSpring.Omega      = 26.0f;
    RpmSpring.Zeta       = 0.78f;
    SpeedSpring.Omega    = 18.0f;
    SpeedSpring.Zeta     = 0.92f;
    ThrottleSpring.Omega = 30.0f;
    ThrottleSpring.Zeta  = 0.88f;
    BrakeSpring.Omega    = 30.0f;
    BrakeSpring.Zeta     = 0.88f;
    SteerSpring.Omega    = 24.0f;
    SteerSpring.Zeta     = 0.86f;
    ActiveHmiRegions.reserve(16u);
}

bool CockpitDisplayLayout::InitializeGpuDisplays(
    Frontier::GeometricRaster::VulkanInterchange* BoundDevice,
    const std::filesystem::path&                  RepositoryRootPath,
    const std::filesystem::path&                  CompiledShaderDirectory)
{
    ConstructedQuads.reserve(kMaxSurfaceQuads);
    ResetAnimationIntegrators();
    ElapsedSeconds = 0.0;
    return GpuRasterizer.InitializeRasterizer(BoundDevice, RepositoryRootPath, CompiledShaderDirectory);
}

void CockpitDisplayLayout::TeardownGpuDisplays() noexcept
{
    GpuRasterizer.TeardownRasterizer();
    ConstructedQuads.clear();
    ActiveHmiRegions.clear();
}

void CockpitDisplayLayout::ResetAnimationIntegrators() noexcept
{
    RpmSpring.Seeded      = false;
    SpeedSpring.Seeded    = false;
    ThrottleSpring.Seeded = false;
    BrakeSpring.Seeded    = false;
    SteerSpring.Seeded    = false;
    PeakRpmNorm01         = 0.0f;
    PeakGForce            = 0.0f;
}

const char* CockpitDisplayLayout::DescribeClusterTheme(ClusterVisualTheme Theme) noexcept
{
    switch (Theme)
    {
        case ClusterVisualTheme::TwinDialGt:       return "GT TWIN DIAL";
        case ClusterVisualTheme::MotorsportRibbon: return "GT3 SHIFT BAR";
        case ClusterVisualTheme::MinimalistHalo:   return "HALO PULSE";
        default:                                   return "GT TWIN DIAL";
    }
}

const char* CockpitDisplayLayout::DescribeRenderEngineShort(Frontier::GeometricRaster::WorldRenderEngine Engine) noexcept
{
    using Frontier::GeometricRaster::WorldRenderEngine;
    switch (Engine)
    {
        case WorldRenderEngine::MatCap:                     return "MATCAP";
        case WorldRenderEngine::OpenPbrDirect:              return "OPENPBR";
        case WorldRenderEngine::SurfelGi:                   return "SURFEL GI";
        case WorldRenderEngine::RealTimeGiHighEnd:          return "CWBVH8 GI";
        case WorldRenderEngine::PathTracerGameRealtime:     return "PATHTRACE";
        case WorldRenderEngine::PathTracerSceneFinalRender: return "REF PT";
        default:                                            return "SURFEL GI";
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                         3D COCKPIT SURFACE ANCHOR TRANSFORMATION
//------------------------------------------------------------------------------------------------------------------------

std::array<CockpitDisplayLayout::PlanarSurfacePlane, kMaxPlanarSurfaces>
CockpitDisplayLayout::ConstructWorldSurfaces(
    const Frontier::Mathematics::Axis3D&   ChassisPositionWorld,
    float                                  ChassisYawDegrees,
    const CockpitInteractionConfiguration& Interaction,
    bool                                   IncludeInteriorDisplays,
    bool                                   IncludeExteriorViewportHud) const noexcept
{
    std::array<PlanarSurfacePlane, kMaxPlanarSurfaces> Surfaces {};
    const auto Anchor = QueryControlVehicleCockpitLayout();
    const float YawRad = ChassisYawDegrees * Frontier::Constants::DegToRadFloat;
    const float CosY   = std::cos(YawRad);
    const float SinY   = std::sin(YawRad);

    // [0] Collimated Optical Windshield HUD (60-deg optical combiner plane above dash binnacle)
    {
        auto& Hud = Surfaces[static_cast<std::size_t>(CockpitSurfaceSlot::WindshieldOpticalHud)];
        Hud.SurfaceActive      = IncludeInteriorDisplays && Interaction.WindshieldHudEnabled;
        Hud.ScreenSpaceOverlay = false;
        Hud.CollimatedOptical  = true;
        const Frontier::Mathematics::Axis3D CollimatedOriginLocal { 0.66f, 0.52f, 1.290f };
        const Frontier::Mathematics::Axis3D CollimatedUpLocal     { -0.50000f, 0.0f, 0.86603f };
        Hud.RightAxisWorld     = RotateLocalAxisZ(Anchor.WindshieldRightLocal, CosY, SinY);
        Hud.UpAxisWorld        = RotateLocalAxisZ(CollimatedUpLocal, CosY, SinY);
        Hud.OriginWorld        = TransformLocalPointZ(ChassisPositionWorld, CollimatedOriginLocal, CosY, SinY);
        Hud.WidthMeters        = Anchor.WindshieldWidthMeters;
        Hud.HeightMeters       = 0.148f;
        Hud.LuminanceGain      = 1.22f;
        Hud.DepthBiasMeters    = 0.008f;
    }

    // [1] Recessed Dashboard Cluster (+6.5 mm along normal, 2.5 mm proud of dark backing bezel)
    {
        auto& Cluster = Surfaces[static_cast<std::size_t>(CockpitSurfaceSlot::DashboardCluster)];
        Cluster.SurfaceActive      = IncludeInteriorDisplays;
        Cluster.ScreenSpaceOverlay = false;
        Cluster.CollimatedOptical  = false;
        Cluster.RightAxisWorld     = RotateLocalAxisZ(Anchor.ClusterRightLocal, CosY, SinY);
        Cluster.UpAxisWorld        = RotateLocalAxisZ(Anchor.ClusterUpLocal, CosY, SinY);
        const auto ClusterNormal   = Frontier::Mathematics::NormalizeAxis(
            Frontier::Mathematics::EvaluateCross(Cluster.RightAxisWorld, Cluster.UpAxisWorld),
            { 0.0f, 0.0f, 1.0f });
        Cluster.OriginWorld        = TransformLocalPointZ(ChassisPositionWorld, Anchor.ClusterOriginLocal, CosY, SinY) + ClusterNormal * 0.0065f;
        Cluster.WidthMeters        = Anchor.ClusterWidthMeters;
        Cluster.HeightMeters       = Anchor.ClusterHeightMeters;
        Cluster.LuminanceGain      = 1.05f;
        Cluster.DepthBiasMeters    = 0.007f;
    }

    // [2] Center-Console Interactive HMI Touchscreen (+6.5 mm along normal, 2.5 mm proud of dark backing bezel)
    {
        auto& Hmi = Surfaces[static_cast<std::size_t>(CockpitSurfaceSlot::ConsoleHmiTablet)];
        Hmi.SurfaceActive      = IncludeInteriorDisplays;
        Hmi.ScreenSpaceOverlay = false;
        Hmi.CollimatedOptical  = false;
        Hmi.RightAxisWorld     = RotateLocalAxisZ(Anchor.HmiRightLocal, CosY, SinY);
        Hmi.UpAxisWorld        = RotateLocalAxisZ(Anchor.HmiUpLocal, CosY, SinY);
        const auto HmiNormal   = Frontier::Mathematics::NormalizeAxis(
            Frontier::Mathematics::EvaluateCross(Hmi.RightAxisWorld, Hmi.UpAxisWorld),
            { 0.0f, 0.0f, 1.0f });
        Hmi.OriginWorld        = TransformLocalPointZ(ChassisPositionWorld, Anchor.HmiOriginLocal, CosY, SinY) + HmiNormal * 0.0065f;
        Hmi.WidthMeters        = Anchor.HmiWidthMeters;
        Hmi.HeightMeters       = Anchor.HmiHeightMeters;
        Hmi.LuminanceGain      = 1.05f;
        Hmi.DepthBiasMeters    = 0.007f;
    }

    // [3] Exterior 2D Viewport Telemetry Overlay (320 x 180 virtual mm normalized grid)
    {
        auto& Overlay = Surfaces[static_cast<std::size_t>(CockpitSurfaceSlot::ExteriorCornerHud)];
        Overlay.SurfaceActive      = IncludeExteriorViewportHud && Interaction.ViewportHudEnabled;
        Overlay.ScreenSpaceOverlay = true;
        Overlay.CollimatedOptical  = false;
        Overlay.WidthMeters        = 0.320f;
        Overlay.HeightMeters       = 0.180f;
        Overlay.LuminanceGain      = 1.0f;
    }

    return Surfaces;
}

//------------------------------------------------------------------------------------------------------------------------
//                                             ANIMATION & QUAD CONSTRUCTION
//------------------------------------------------------------------------------------------------------------------------

void CockpitDisplayLayout::ConstructAnimatedSurfaceQuads(
    float                                  DeltaSeconds,
    const CockpitTelemetryReading&         Telemetry,
    const CockpitInteractionConfiguration& Interaction,
    const Frontier::Mathematics::Axis3D&   ChassisPositionWorld,
    float                                  ChassisYawDegrees,
    bool                                   IncludeInteriorDisplays,
    bool                                   IncludeExteriorViewportHud)
{
    ConstructedQuads.clear();
    ActiveSurfaces = ConstructWorldSurfaces(
        ChassisPositionWorld,
        ChassisYawDegrees,
        Interaction,
        IncludeInteriorDisplays,
        IncludeExteriorViewportHud);

    const TypefaceDistanceSheet& FontSheet = GpuRasterizer.InspectTypefaceSheet();
    if (!FontSheet.QueryReady())
    {
        return;
    }

    const float SafeDt = std::clamp(DeltaSeconds, 0.0f, 0.1f);
    ElapsedSeconds += static_cast<double>(SafeDt);

    const float MaxRpm     = std::max(3000.0f, Telemetry.RedlineRpm);
    const float TargetRpmN = std::clamp(Telemetry.EngineRpm / MaxRpm, 0.0f, 1.0f);
    const float SmoothRpmN = std::clamp(RpmSpring.Advance(TargetRpmN, SafeDt), 0.0f, 1.03f);
    (void)SpeedSpring.Advance(std::max(0.0f, Telemetry.SpeedKph), SafeDt);
    (void)ThrottleSpring.Advance(std::clamp(Telemetry.ThrottleNormalized, 0.0f, 1.0f), SafeDt);
    (void)BrakeSpring.Advance(std::clamp(Telemetry.BrakeNormalized, 0.0f, 1.0f), SafeDt);
    (void)SteerSpring.Advance(std::clamp(Telemetry.SteeringNormalized, -1.0f, 1.0f), SafeDt);

    if (SmoothRpmN >= PeakRpmNorm01)
    {
        PeakRpmNorm01 = SmoothRpmN;
    }
    else
    {
        PeakRpmNorm01 = std::max(SmoothRpmN, PeakRpmNorm01 - 0.22f * SafeDt);
    }

    const float InstantG = std::hypot(Telemetry.LateralAccelerationG, Telemetry.LongitudinalAccelG);
    PeakGForce = std::max(InstantG, std::max(0.0f, PeakGForce - 0.12f * SafeDt));

    CockpitTelemetryReading AnimatedTel = Telemetry;
    AnimatedTel.EngineRpm          = SmoothRpmN * MaxRpm;
    AnimatedTel.SpeedKph           = std::max(0.0f, SpeedSpring.Position);
    AnimatedTel.ThrottleNormalized = std::clamp(ThrottleSpring.Position, 0.0f, 1.0f);
    AnimatedTel.BrakeNormalized    = std::clamp(BrakeSpring.Position, 0.0f, 1.0f);
    AnimatedTel.SteeringNormalized = std::clamp(SteerSpring.Position, -1.0f, 1.0f);

    const auto ClusterIdx = static_cast<uint8_t>(CockpitSurfaceSlot::DashboardCluster);
    if (ActiveSurfaces[ClusterIdx].SurfaceActive)
    {
        PlanarSurfaceBuilder ClusterBuilder(
            ConstructedQuads,
            FontSheet,
            ClusterIdx,
            ActiveSurfaces[ClusterIdx].WidthMeters * 1000.0f,
            ActiveSurfaces[ClusterIdx].HeightMeters * 1000.0f,
            SurfaceBlendMode::PremultipliedAlpha);
        ConstructDashboardClusterSurface(ClusterBuilder, AnimatedTel, Interaction);
    }

    ActiveHmiRegions.clear();
    const auto HmiIdx = static_cast<uint8_t>(CockpitSurfaceSlot::ConsoleHmiTablet);
    if (ActiveSurfaces[HmiIdx].SurfaceActive)
    {
        PlanarSurfaceBuilder HmiBuilder(
            ConstructedQuads,
            FontSheet,
            HmiIdx,
            ActiveSurfaces[HmiIdx].WidthMeters * 1000.0f,
            ActiveSurfaces[HmiIdx].HeightMeters * 1000.0f,
            SurfaceBlendMode::PremultipliedAlpha,
            &ActiveHmiRegions);
        ConstructHmiTabletSurface(HmiBuilder, AnimatedTel, Interaction);
    }

    const auto HudIdx = static_cast<uint8_t>(CockpitSurfaceSlot::WindshieldOpticalHud);
    if (ActiveSurfaces[HudIdx].SurfaceActive && Interaction.WindshieldHudEnabled)
    {
        PlanarSurfaceBuilder HudBuilder(
            ConstructedQuads,
            FontSheet,
            HudIdx,
            ActiveSurfaces[HudIdx].WidthMeters * 1000.0f,
            ActiveSurfaces[HudIdx].HeightMeters * 1000.0f,
            SurfaceBlendMode::CollimatedOptical);
        ConstructWindshieldHudSurface(HudBuilder, AnimatedTel);
    }

    const auto CornerIdx = static_cast<uint8_t>(CockpitSurfaceSlot::ExteriorCornerHud);
    if (ActiveSurfaces[CornerIdx].SurfaceActive && Interaction.ViewportHudEnabled)
    {
        PlanarSurfaceBuilder CornerBuilder(
            ConstructedQuads,
            FontSheet,
            CornerIdx,
            ActiveSurfaces[CornerIdx].WidthMeters * 1000.0f,
            ActiveSurfaces[CornerIdx].HeightMeters * 1000.0f,
            SurfaceBlendMode::PremultipliedAlpha);
        ConstructExteriorCornerHud(CornerBuilder, AnimatedTel);
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                        ① WINDSHIELD OPTICAL HEAD-UP DISPLAY
//------------------------------------------------------------------------------------------------------------------------

void CockpitDisplayLayout::ConstructWindshieldHudSurface(
    PlanarSurfaceBuilder&          Builder,
    const CockpitTelemetryReading& Telemetry) const
{
    const float W          = Builder.WidthMm();
    const float H          = Builder.HeightMm();
    const float MaxRpm     = std::max(3000.0f, Telemetry.RedlineRpm);
    const float RpmNorm    = std::clamp(Telemetry.EngineRpm / MaxRpm, 0.0f, 1.0f);
    const bool  ShiftFlash = (RpmNorm > 0.88f) && (std::sin(ElapsedSeconds * 22.0) > -0.2);

    const RgbaColor BracketCol = kCyanElectric.ScaleOpacity(0.52f);
    Builder.ConstructTaperedCapsule(14.0f, H - 14.0f, 52.0f, H - 14.0f, 0.55f, 0.55f, BracketCol, BracketCol, 1.5f, 0.30f, SurfaceBlendMode::CollimatedOptical);
    Builder.ConstructTaperedCapsule(14.0f, H - 14.0f, 14.0f, H - 36.0f, 0.55f, 0.55f, BracketCol, BracketCol, 1.5f, 0.30f, SurfaceBlendMode::CollimatedOptical);
    Builder.ConstructTaperedCapsule(W - 52.0f, H - 14.0f, W - 14.0f, H - 14.0f, 0.55f, 0.55f, BracketCol, BracketCol, 1.5f, 0.30f, SurfaceBlendMode::CollimatedOptical);
    Builder.ConstructTaperedCapsule(W - 14.0f, H - 14.0f, W - 14.0f, H - 36.0f, 0.55f, 0.55f, BracketCol, BracketCol, 1.5f, 0.30f, SurfaceBlendMode::CollimatedOptical);

    Builder.ConstructSegmentedRibbon(
        64.0f,
        H - 24.0f,
        W - 64.0f,
        H - 13.0f,
        24u,
        2.1f,
        0.24f,
        RpmNorm,
        PeakRpmNorm01,
        kCyanElectric,
        ShiftFlash ? kCrimsonRedline : kAmberWarning,
        SurfaceBlendMode::CollimatedOptical);

    char SpeedStr[16] {};
    std::snprintf(SpeedStr, sizeof(SpeedStr), "%03.0f", Telemetry.SpeedKph);
    TextRunSpecification SpeedSpec {};
    SpeedSpec.Typeface    = TypefaceSlotOrdinal::DisplayBold;
    SpeedSpec.Alignment   = HorizontalTextAlignment::Left;
    SpeedSpec.CapHeightMm = 28.0f;
    SpeedSpec.TrackingEm  = 0.02f;
    SpeedSpec.HaloWidthPx = 2.4f;
    SpeedSpec.HaloOpacity = 0.45f;
    SpeedSpec.InkColor    = { 0.88f, 0.99f, 1.00f, 0.98f };
    SpeedSpec.HaloColor   = kCyanElectric.ScaleOpacity(0.55f);
    SpeedSpec.BlendMode   = SurfaceBlendMode::CollimatedOptical;
    Builder.ConstructTextRun(24.0f, 44.0f, SpeedStr, SpeedSpec);

    TextRunSpecification UnitSpec = SpeedSpec;
    UnitSpec.Typeface    = TypefaceSlotOrdinal::UiSemiBold;
    UnitSpec.CapHeightMm = 6.8f;
    UnitSpec.TrackingEm  = 0.08f;
    UnitSpec.InkColor    = kCyanElectric;
    Builder.ConstructTextRun(26.0f, 31.0f, "KM/H", UnitSpec);

    char GearStr[16] {};
    FormatGearText(Telemetry.ActiveGear, Telemetry.AutomaticTransmission, GearStr);
    Builder.ConstructStatusSign(
        104.0f,
        42.0f,
        138.0f,
        74.0f,
        GearStr,
        ShiftFlash ? kCrimsonRedline : kEmeraldActive,
        true,
        SurfaceBlendMode::CollimatedOptical);

    char RpmHudStr[32] {};
    std::snprintf(RpmHudStr, sizeof(RpmHudStr), "%.0f RPM", Telemetry.EngineRpm);
    UnitSpec.Typeface    = TypefaceSlotOrdinal::TabularMono;
    UnitSpec.CapHeightMm = 6.4f;
    UnitSpec.InkColor    = ShiftFlash ? kCrimsonRedline : RgbaColor{ 0.72f, 0.96f, 1.00f, 0.92f };
    Builder.ConstructTextRun(26.0f, 16.0f, RpmHudStr, UnitSpec);

    Builder.ConstructAttitudeLadder(
        0.52f * W,
        0.46f * H,
        82.0f,
        54.0f,
        Telemetry.PitchDegrees,
        Telemetry.RollDegrees,
        kCyanElectric.ScaleOpacity(0.88f),
        SurfaceBlendMode::CollimatedOptical);

    const float TurnRad = -Telemetry.NavigationTurnDegrees * Frontier::Constants::DegToRadFloat * 0.55f;
    Builder.ConstructVectorSymbol(
        VectorSymbolOrdinal::DirectionalChevron,
        W - 56.0f,
        86.0f,
        18.0f,
        TurnRad,
        2.4f,
        kEmeraldActive,
        kCyanElectric,
        2.6f,
        0.42f,
        SurfaceBlendMode::CollimatedOptical);

    char NavDistStr[32] {};
    std::snprintf(NavDistStr, sizeof(NavDistStr), "%.0f M", Telemetry.NavigationDistanceM);
    UnitSpec.Alignment   = HorizontalTextAlignment::Center;
    UnitSpec.Typeface    = TypefaceSlotOrdinal::DisplayBold;
    UnitSpec.CapHeightMm = 8.4f;
    UnitSpec.InkColor    = kEmeraldActive;
    Builder.ConstructTextRun(W - 56.0f, 50.0f, NavDistStr, UnitSpec);

    Builder.ConstructStatusSign(
        W - 96.0f,
        18.0f,
        W - 58.0f,
        34.0f,
        Telemetry.TractionAssistEnabled ? "TCS" : "DRIFT",
        Telemetry.TractionAssistEnabled ? kCyanElectric : kAmberWarning,
        true,
        SurfaceBlendMode::CollimatedOptical);

    Builder.ConstructStatusSign(
        W - 54.0f,
        18.0f,
        W - 18.0f,
        34.0f,
        "ABS",
        kAmberWarning,
        Telemetry.AbsIntervening,
        SurfaceBlendMode::CollimatedOptical);
}

//------------------------------------------------------------------------------------------------------------------------
//                                      ② ANIMATED DASHBOARD CLUSTER DISPLAY
//------------------------------------------------------------------------------------------------------------------------

void CockpitDisplayLayout::ConstructDashboardClusterSurface(
    PlanarSurfaceBuilder&                  Builder,
    const CockpitTelemetryReading&         Telemetry,
    const CockpitInteractionConfiguration& Interaction) const
{
    const float W = Builder.WidthMm();
    const float H = Builder.HeightMm();

    PanelStyleSpecification Housing {};
    Housing.FillColor         = { 0.022f, 0.030f, 0.048f, 0.98f };
    Housing.SecondaryColor    = { 0.14f, 0.36f, 0.58f, 0.90f };
    Housing.CornerRadiusMm    = 8.5f;
    Housing.BorderThicknessMm = 1.10f;
    Housing.TopSheenStrength  = 0.16f;
    Housing.MicroGridPitchMm  = 12.0f;
    Housing.MicroGridOpacity  = 0.12f;
    Builder.ConstructRoundedPanel(1.5f, 1.5f, W - 1.5f, H - 1.5f, Housing);

    const float MaxRpm      = std::max(3000.0f, Telemetry.RedlineRpm);
    const float RpmNorm01   = std::clamp(Telemetry.EngineRpm / MaxRpm, 0.0f, 1.0f);
    const float SpeedNorm01 = std::clamp(Telemetry.SpeedKph / 300.0f, 0.0f, 1.0f);

    char GearStr[16] {};
    FormatGearText(Telemetry.ActiveGear, Telemetry.AutomaticTransmission, GearStr);

    switch (Interaction.ActiveClusterTheme)
    {
        case ClusterVisualTheme::MotorsportRibbon:
            ConstructClusterMotorsportRibbon(Builder, Telemetry, RpmNorm01, GearStr);
            break;
        case ClusterVisualTheme::MinimalistHalo:
            ConstructClusterMinimalistHalo(Builder, Telemetry, RpmNorm01, SpeedNorm01, GearStr);
            break;
        case ClusterVisualTheme::TwinDialGt:
        default:
            ConstructClusterTwinDialGt(Builder, Telemetry, RpmNorm01, SpeedNorm01, GearStr);
            break;
    }
}

void CockpitDisplayLayout::ConstructClusterTwinDialGt(
    PlanarSurfaceBuilder&          Builder,
    const CockpitTelemetryReading& Telemetry,
    float                          RpmNorm01,
    float                          SpeedNorm01,
    const char*                    GearString) const
{
    const float W         = Builder.WidthMm();
    const float H         = Builder.HeightMm();
    const float LeftX     = 76.0f;
    const float RightX    = W - 76.0f;
    const float DialY     = 65.0f;
    const float DialRad   = 51.0f;
    const float StartAng  = 215.0f * Frontier::Constants::DegToRadFloat;
    const float FullSweep = -250.0f * Frontier::Constants::DegToRadFloat;

    char RpmReadout[16] {};
    std::snprintf(RpmReadout, sizeof(RpmReadout), "%4.0f", Telemetry.EngineRpm);
    CircularDialSpecification TachDial {};
    TachDial.CenterXMm           = LeftX;
    TachDial.CenterYMm           = DialY;
    TachDial.OuterRadiusMm       = DialRad;
    TachDial.StartAngleRad       = StartAng;
    TachDial.SweepAngleRad       = FullSweep;
    TachDial.NormalizedFraction  = RpmNorm01;
    TachDial.AlertZoneStart01    = 0.82f;
    TachDial.MajorSteps          = 8u;
    TachDial.SubdivisionsPerStep = 5u;
    TachDial.ScaleLabelStep      = 1.0f;
    TachDial.AccentColor         = kCyanElectric;
    TachDial.AlertColor          = kCrimsonRedline;
    TachDial.NeedleColor         = kCrimsonRedline;
    TachDial.EnableNeedle        = true;
    TachDial.PrimaryReadout      = RpmReadout;
    TachDial.UnitCaption         = "RPM";
    Builder.ConstructCircularDial(TachDial);

    const float MidX = 0.5f * W;
    Builder.ConstructSegmentedRibbon(
        MidX - 42.0f,
        H - 18.0f,
        MidX + 42.0f,
        H - 9.0f,
        14u,
        1.4f,
        0.20f,
        RpmNorm01,
        PeakRpmNorm01,
        kEmeraldActive,
        kCrimsonRedline);

    PanelStyleSpecification GearBox {};
    GearBox.FillColor         = { 0.05f, 0.08f, 0.13f, 0.96f };
    GearBox.SecondaryColor    = (RpmNorm01 > 0.86f) ? kCrimsonRedline : kCyanElectric;
    GearBox.CornerRadiusMm    = 6.0f;
    GearBox.BorderThicknessMm = 1.0f;
    GearBox.HaloRadiusMm      = 2.2f;
    GearBox.HaloIntensity     = 0.28f;
    Builder.ConstructRoundedPanel(MidX - 22.0f, 58.0f, MidX + 22.0f, 104.0f, GearBox);

    TextRunSpecification GearSpec {};
    GearSpec.Typeface    = TypefaceSlotOrdinal::DisplayBold;
    GearSpec.Alignment   = HorizontalTextAlignment::Center;
    GearSpec.CapHeightMm = 23.0f;
    GearSpec.InkColor    = (RpmNorm01 > 0.86f) ? kCrimsonRedline : kAlabasterInk;
    Builder.ConstructTextRun(MidX, 69.0f, GearString, GearSpec);

    static constexpr const char* kCornerNames[4] = { "FL", "FR", "RL", "RR" };
    for (uint32_t C = 0u; C < 4u; ++C)
    {
        const float ColX = (C % 2u == 0u) ? (MidX - 42.0f) : (MidX + 4.0f);
        const float RowY = (C < 2u) ? 38.0f : 23.0f;
        TextRunSpecification Lbl {};
        Lbl.Typeface    = TypefaceSlotOrdinal::TabularMono;
        Lbl.CapHeightMm = 4.2f;
        Lbl.InkColor    = kMutedSlateInk;
        Builder.ConstructTextRun(ColX, RowY + 1.0f, kCornerNames[C], Lbl);

        const float Slip = std::clamp(Telemetry.WheelSlipNormalized[C], 0.0f, 1.0f);
        const float Temp = std::clamp((Telemetry.TyreTemperatureCelsius[C] - 40.0f) / 80.0f, 0.12f, 1.0f);
        Builder.ConstructLinearProgressBar(
            ColX + 11.0f,
            RowY + 0.8f,
            ColX + 38.0f,
            RowY + 5.8f,
            std::max(Slip, Temp * 0.65f),
            { 0.06f, 0.09f, 0.14f, 0.90f },
            kCyanElectric,
            (Slip > 0.45f) ? kCrimsonRedline : kAmberWarning);
    }

    Builder.ConstructStatusSign(MidX - 42.0f, 6.5f, MidX - 3.0f, 18.0f, Telemetry.TractionAssistEnabled ? "TCS ON" : "DRIFT", kCyanElectric, Telemetry.TractionAssistEnabled);
    Builder.ConstructStatusSign(MidX + 3.0f, 6.5f, MidX + 42.0f, 18.0f, "ABS", kAmberWarning, Telemetry.AbsIntervening);

    char SpeedReadout[16] {};
    std::snprintf(SpeedReadout, sizeof(SpeedReadout), "%03.0f", Telemetry.SpeedKph);
    CircularDialSpecification SpeedDial {};
    SpeedDial.CenterXMm           = RightX;
    SpeedDial.CenterYMm           = DialY;
    SpeedDial.OuterRadiusMm       = DialRad;
    SpeedDial.StartAngleRad       = StartAng;
    SpeedDial.SweepAngleRad       = FullSweep;
    SpeedDial.NormalizedFraction  = SpeedNorm01;
    SpeedDial.AlertZoneStart01    = 1.01f;
    SpeedDial.MajorSteps          = 6u;
    SpeedDial.SubdivisionsPerStep = 5u;
    SpeedDial.ScaleLabelStep      = 50.0f;
    SpeedDial.AccentColor         = kCobaltAccent;
    SpeedDial.NeedleColor         = kCyanElectric;
    SpeedDial.EnableNeedle        = true;
    SpeedDial.PrimaryReadout      = SpeedReadout;
    SpeedDial.UnitCaption         = "KM/H";
    Builder.ConstructCircularDial(SpeedDial);

    if (Telemetry.ThrottleNormalized > 0.02f)
    {
        RadialArcSpecification ThrArc {};
        ThrArc.CenterXMm     = RightX;
        ThrArc.CenterYMm     = DialY;
        ThrArc.MeanRadiusMm  = DialRad - 17.5f;
        ThrArc.ThicknessMm   = 2.6f;
        ThrArc.StartAngleRad = StartAng;
        ThrArc.SweepAngleRad = FullSweep * 0.5f * Telemetry.ThrottleNormalized;
        ThrArc.StartColor    = kEmeraldActive;
        ThrArc.EndColor      = kCyanElectric;
        Builder.ConstructRadialArc(ThrArc);
    }
    if (Telemetry.BrakeNormalized > 0.02f)
    {
        RadialArcSpecification BrkArc {};
        BrkArc.CenterXMm     = RightX;
        BrkArc.CenterYMm     = DialY;
        BrkArc.MeanRadiusMm  = DialRad - 17.5f;
        BrkArc.ThicknessMm   = 2.6f;
        BrkArc.StartAngleRad = StartAng + FullSweep;
        BrkArc.SweepAngleRad = -FullSweep * 0.5f * Telemetry.BrakeNormalized;
        BrkArc.StartColor    = kCrimsonRedline;
        BrkArc.EndColor      = kAmberWarning;
        Builder.ConstructRadialArc(BrkArc);
    }
}

void CockpitDisplayLayout::ConstructClusterMotorsportRibbon(
    PlanarSurfaceBuilder&          Builder,
    const CockpitTelemetryReading& Telemetry,
    float                          RpmNorm01,
    const char*                    GearString) const
{
    const float W = Builder.WidthMm();
    const float H = Builder.HeightMm();

    Builder.ConstructSegmentedRibbon(
        14.0f,
        H - 25.0f,
        W - 14.0f,
        H - 9.0f,
        26u,
        1.8f,
        0.26f,
        RpmNorm01,
        PeakRpmNorm01,
        kEmeraldActive,
        kCrimsonRedline);

    const float MidX = 0.5f * W;
    PanelStyleSpecification CenterBox {};
    CenterBox.FillColor         = { 0.05f, 0.08f, 0.14f, 0.96f };
    CenterBox.SecondaryColor    = (RpmNorm01 > 0.86f) ? kCrimsonRedline : kAmberWarning;
    CenterBox.CornerRadiusMm    = 7.0f;
    CenterBox.BorderThicknessMm = 1.3f;
    CenterBox.HaloRadiusMm      = 3.0f;
    CenterBox.HaloIntensity     = 0.35f;
    Builder.ConstructRoundedPanel(MidX - 34.0f, 18.0f, MidX + 34.0f, 96.0f, CenterBox);

    TextRunSpecification GearTxt {};
    GearTxt.Typeface    = TypefaceSlotOrdinal::DisplayBold;
    GearTxt.Alignment   = HorizontalTextAlignment::Center;
    GearTxt.CapHeightMm = 36.0f;
    GearTxt.InkColor    = (RpmNorm01 > 0.86f) ? kCrimsonRedline : kAlabasterInk;
    Builder.ConstructTextRun(MidX, 42.0f, GearString, GearTxt);

    GearTxt.Typeface    = TypefaceSlotOrdinal::UiSemiBold;
    GearTxt.CapHeightMm = 5.0f;
    GearTxt.InkColor    = kAmberWarning;
    Builder.ConstructTextRun(MidX, 24.0f, "GT3 TELEMETRY", GearTxt);

    char SpeedBuf[16] {};
    std::snprintf(SpeedBuf, sizeof(SpeedBuf), "%03.0f", Telemetry.SpeedKph);
    GearTxt.Typeface    = TypefaceSlotOrdinal::DisplayBold;
    GearTxt.Alignment   = HorizontalTextAlignment::Left;
    GearTxt.CapHeightMm = 28.0f;
    GearTxt.InkColor    = kAlabasterInk;
    Builder.ConstructTextRun(18.0f, 56.0f, SpeedBuf, GearTxt);

    GearTxt.Typeface    = TypefaceSlotOrdinal::UiSemiBold;
    GearTxt.CapHeightMm = 5.6f;
    GearTxt.InkColor    = kCyanElectric;
    Builder.ConstructTextRun(104.0f, 60.0f, "KM/H", GearTxt);

    char RpmBuf[32] {};
    std::snprintf(RpmBuf, sizeof(RpmBuf), "RPM  %5.0f", Telemetry.EngineRpm);
    GearTxt.Typeface    = TypefaceSlotOrdinal::TabularMono;
    GearTxt.CapHeightMm = 8.4f;
    GearTxt.InkColor    = (RpmNorm01 > 0.85f) ? kCrimsonRedline : kEmeraldActive;
    Builder.ConstructTextRun(18.0f, 34.0f, RpmBuf, GearTxt);

    Builder.ConstructStatusSign(18.0f, 12.0f, 74.0f, 26.0f, Telemetry.TractionAssistEnabled ? "TCS SPORT" : "TCS OFF", kCyanElectric, true);
    Builder.ConstructStatusSign(80.0f, 12.0f, 132.0f, 26.0f, "ABS", kAmberWarning, Telemetry.AbsIntervening);

    const auto TelemetryRow = [&](float RowY, const char* Name, float Frac01, RgbaColor ColA, RgbaColor ColB)
    {
        TextRunSpecification Lbl {};
        Lbl.Typeface    = TypefaceSlotOrdinal::TabularMono;
        Lbl.CapHeightMm = 5.2f;
        Lbl.InkColor    = kMutedSlateInk;
        Builder.ConstructTextRun(MidX + 44.0f, RowY + 1.0f, Name, Lbl);
        Builder.ConstructLinearProgressBar(MidX + 74.0f, RowY, W - 16.0f, RowY + 8.5f, Frac01, { 0.06f, 0.09f, 0.14f, 0.92f }, ColA, ColB);
    };
    const float MaxSlip = std::max({
        Telemetry.WheelSlipNormalized[0],
        Telemetry.WheelSlipNormalized[1],
        Telemetry.WheelSlipNormalized[2],
        Telemetry.WheelSlipNormalized[3]
    });
    TelemetryRow(82.0f, "THR", Telemetry.ThrottleNormalized, kEmeraldActive, kCyanElectric);
    TelemetryRow(64.0f, "BRK", Telemetry.BrakeNormalized, kAmberWarning, kCrimsonRedline);
    TelemetryRow(46.0f, "SLP", MaxSlip, kCyanElectric, kCrimsonRedline);
    TelemetryRow(28.0f, "TMP", std::clamp((Telemetry.CoolantCelsius - 50.0f) / 70.0f, 0.0f, 1.0f), kCobaltAccent, kAmberWarning);
}

void CockpitDisplayLayout::ConstructClusterMinimalistHalo(
    PlanarSurfaceBuilder&          Builder,
    const CockpitTelemetryReading& Telemetry,
    float                          RpmNorm01,
    float                          SpeedNorm01,
    const char*                    GearString) const
{
    const float W    = Builder.WidthMm();
    const float H    = Builder.HeightMm();
    const float MidX = 0.5f * W;
    const float MidY = 0.5f * H;

    RadialArcSpecification OuterTrack {};
    OuterTrack.CenterXMm     = MidX;
    OuterTrack.CenterYMm     = MidY;
    OuterTrack.MeanRadiusMm  = 52.0f;
    OuterTrack.ThicknessMm   = 6.5f;
    OuterTrack.StartAngleRad = 225.0f * Frontier::Constants::DegToRadFloat;
    OuterTrack.SweepAngleRad = -270.0f * Frontier::Constants::DegToRadFloat;
    OuterTrack.StartColor    = { 0.08f, 0.14f, 0.22f, 0.90f };
    OuterTrack.EndColor      = { 0.08f, 0.14f, 0.22f, 0.90f };
    Builder.ConstructRadialArc(OuterTrack);

    RadialArcSpecification OuterRpm = OuterTrack;
    OuterRpm.SweepAngleRad = -270.0f * Frontier::Constants::DegToRadFloat * std::max(0.02f, RpmNorm01);
    OuterRpm.StartColor    = kCyanElectric;
    OuterRpm.EndColor      = (RpmNorm01 > 0.82f) ? kCrimsonRedline : kEmeraldActive;
    OuterRpm.HaloRadiusMm  = 4.0f;
    OuterRpm.HaloIntensity = 0.48f;
    Builder.ConstructRadialArc(OuterRpm);

    RadialArcSpecification InnerSpeed = OuterTrack;
    InnerSpeed.MeanRadiusMm  = 42.0f;
    InnerSpeed.ThicknessMm   = 3.4f;
    InnerSpeed.SweepAngleRad = -270.0f * Frontier::Constants::DegToRadFloat * std::max(0.02f, SpeedNorm01);
    InnerSpeed.StartColor    = kCobaltAccent;
    InnerSpeed.EndColor      = kCyanElectric;
    InnerSpeed.HaloRadiusMm  = 2.4f;
    InnerSpeed.HaloIntensity = 0.35f;
    Builder.ConstructRadialArc(InnerSpeed);

    char SpeedBuf[16] {};
    std::snprintf(SpeedBuf, sizeof(SpeedBuf), "%.0f", Telemetry.SpeedKph);
    TextRunSpecification Txt {};
    Txt.Typeface    = TypefaceSlotOrdinal::DisplayBold;
    Txt.Alignment   = HorizontalTextAlignment::Center;
    Txt.CapHeightMm = 24.0f;
    Txt.InkColor    = kAlabasterInk;
    Builder.ConstructTextRun(MidX, MidY + 1.0f, SpeedBuf, Txt);

    Txt.CapHeightMm = 5.0f;
    Txt.Typeface    = TypefaceSlotOrdinal::UiSemiBold;
    Txt.InkColor    = kCyanElectric;
    Builder.ConstructTextRun(MidX, MidY - 10.0f, "KM/H", Txt);

    Txt.CapHeightMm = 11.0f;
    Txt.Typeface    = TypefaceSlotOrdinal::DisplayBold;
    Txt.InkColor    = kEmeraldActive;
    Builder.ConstructTextRun(MidX, MidY - 27.0f, GearString, Txt);

    PanelStyleSpecification SidePanel {};
    SidePanel.FillColor         = { 0.04f, 0.06f, 0.10f, 0.90f };
    SidePanel.SecondaryColor    = { 0.16f, 0.30f, 0.46f, 0.80f };
    SidePanel.CornerRadiusMm    = 6.0f;
    SidePanel.BorderThicknessMm = 0.7f;
    Builder.ConstructRoundedPanel(12.0f, 14.0f, MidX - 68.0f, H - 14.0f, SidePanel);

    Txt.Alignment   = HorizontalTextAlignment::Left;
    Txt.Typeface    = TypefaceSlotOrdinal::UiSemiBold;
    Txt.CapHeightMm = 5.0f;
    Txt.InkColor    = kMutedSlateInk;
    Builder.ConstructTextRun(20.0f, H - 28.0f, "POWERTRAIN", Txt);

    char RpmLine[32] {};
    std::snprintf(RpmLine, sizeof(RpmLine), "%.0f RPM", Telemetry.EngineRpm);
    Txt.Typeface    = TypefaceSlotOrdinal::TabularMono;
    Txt.CapHeightMm = 9.2f;
    Txt.InkColor    = kAlabasterInk;
    Builder.ConstructTextRun(20.0f, H - 48.0f, RpmLine, Txt);

    Builder.ConstructSegmentedRibbon(20.0f, 38.0f, MidX - 76.0f, 50.0f, 12u, 1.5f, 0.15f, RpmNorm01, PeakRpmNorm01, kCyanElectric, kCrimsonRedline);

    Builder.ConstructRoundedPanel(MidX + 68.0f, 14.0f, W - 12.0f, H - 14.0f, SidePanel);
    Txt.Typeface    = TypefaceSlotOrdinal::UiSemiBold;
    Txt.CapHeightMm = 5.0f;
    Txt.InkColor    = kMutedSlateInk;
    Builder.ConstructTextRun(MidX + 76.0f, H - 28.0f, "CHASSIS VECTOR", Txt);

    char GLine[32] {};
    std::snprintf(GLine, sizeof(GLine), "PEAK %.2f G", PeakGForce);
    Txt.Typeface    = TypefaceSlotOrdinal::TabularMono;
    Txt.CapHeightMm = 8.4f;
    Txt.InkColor    = kCyanElectric;
    Builder.ConstructTextRun(MidX + 76.0f, H - 48.0f, GLine, Txt);

    Builder.ConstructStatusSign(MidX + 76.0f, 24.0f, W - 20.0f, 42.0f, Telemetry.TractionAssistEnabled ? "STABILITY ACTIVE" : "DRIFT UNLOCKED", kEmeraldActive, true);
}

//------------------------------------------------------------------------------------------------------------------------
//                                    ③ INTERACTIVE CENTER-CONSOLE HMI TABLET
//------------------------------------------------------------------------------------------------------------------------

void CockpitDisplayLayout::ConstructHmiTabletSurface(
    PlanarSurfaceBuilder&                  Builder,
    const CockpitTelemetryReading&         Telemetry,
    const CockpitInteractionConfiguration& Interaction)
{
    const float W = Builder.WidthMm();
    const float H = Builder.HeightMm();

    PanelStyleSpecification TabletBg {};
    TabletBg.FillColor         = { 0.026f, 0.036f, 0.058f, 0.98f };
    TabletBg.SecondaryColor    = { 0.18f, 0.42f, 0.68f, 0.94f };
    TabletBg.CornerRadiusMm    = 9.0f;
    TabletBg.BorderThicknessMm = 1.25f;
    TabletBg.TopSheenStrength  = 0.18f;
    Builder.ConstructRoundedPanel(1.5f, 1.5f, W - 1.5f, H - 1.5f, TabletBg);

    PanelStyleSpecification HeaderBg {};
    HeaderBg.FillColor         = { 0.045f, 0.064f, 0.102f, 0.96f };
    HeaderBg.SecondaryColor    = { 0.14f, 0.28f, 0.44f, 0.85f };
    HeaderBg.CornerRadiusMm    = 5.5f;
    HeaderBg.BorderThicknessMm = 0.65f;
    Builder.ConstructRoundedPanel(6.0f, H - 24.0f, W - 6.0f, H - 5.5f, HeaderBg);

    TextRunSpecification HeaderTxt {};
    HeaderTxt.Typeface    = TypefaceSlotOrdinal::DisplayBold;
    HeaderTxt.Alignment   = HorizontalTextAlignment::Left;
    HeaderTxt.CapHeightMm = 5.8f;
    HeaderTxt.TrackingEm  = 0.06f;
    HeaderTxt.InkColor    = kAlabasterInk;
    Builder.ConstructTextRun(13.0f, H - 17.5f, "AUTOSPACE HMI", HeaderTxt);

    char StatusRight[96] {};
    std::snprintf(
        StatusRight,
        sizeof(StatusRight),
        "%s  |  %.0fC  |  %.*s",
        DescribeRenderEngineShort(Telemetry.ActiveRenderEngine),
        Telemetry.CoolantCelsius,
        static_cast<int>(Telemetry.CameraTitle.size()),
        Telemetry.CameraTitle.data());
    HeaderTxt.Typeface    = TypefaceSlotOrdinal::TabularMono;
    HeaderTxt.Alignment   = HorizontalTextAlignment::Right;
    HeaderTxt.CapHeightMm = 5.0f;
    HeaderTxt.InkColor    = kCyanElectric;
    Builder.ConstructTextRun(W - 13.0f, H - 17.2f, StatusRight, HeaderTxt);

    const auto ConstructInteractiveTile = [&](
        HmiControlOrdinal Control,
        float             MinX,
        float             MinY,
        float             MaxX,
        float             MaxY,
        std::string_view  Label,
        std::string_view  Caption,
        RgbaColor         Accent,
        bool              Selected)
    {
        const bool Hovered = (Interaction.HoveredControl == Control);
        const bool Pulsed  = (Interaction.LastActivatedControl == Control) && (Interaction.ActivationPulseSeconds > 0.0f);
        Builder.ConstructControlTile(
            MinX,
            MinY,
            MaxX,
            MaxY,
            Label,
            Caption,
            Accent,
            Selected,
            Hovered,
            Pulsed,
            static_cast<uint32_t>(Control));
    };

    ConstructInteractiveTile(HmiControlOrdinal::SelectTabDynamics,   7.0f, 142.0f, 78.0f, 178.0f, "DYNAMICS",  "VECTOR",   kCyanElectric,  Interaction.ActiveHmiPage == HmiPageOrdinal::DriveDynamics);
    ConstructInteractiveTile(HmiControlOrdinal::SelectTabTelemetry,  7.0f, 100.0f, 78.0f, 136.0f, "TELEMETRY", "G-METER",  kEmeraldActive, Interaction.ActiveHmiPage == HmiPageOrdinal::TrackTelemetry);
    ConstructInteractiveTile(HmiControlOrdinal::SelectTabThermal,    7.0f,  58.0f, 78.0f,  94.0f, "THERMALS",  "4-CORNER", kAmberWarning,  Interaction.ActiveHmiPage == HmiPageOrdinal::ThermalPowertrain);
    ConstructInteractiveTile(HmiControlOrdinal::SelectTabNavigation, 7.0f,  10.0f, 78.0f,  52.0f, "OPTICS",    "HUD / GI", kCobaltAccent,  Interaction.ActiveHmiPage == HmiPageOrdinal::NavigationOptics);

    const float RightColMinX = W - 106.0f;
    const float RightColMaxX = W - 7.0f;
    ConstructInteractiveTile(
        HmiControlOrdinal::CycleClusterTheme,
        RightColMinX, 146.0f, RightColMaxX, 178.0f,
        "CLUSTER UI",
        DescribeClusterTheme(Interaction.ActiveClusterTheme),
        kCyanElectric,
        true);
    ConstructInteractiveTile(
        HmiControlOrdinal::ToggleWindshieldHud,
        RightColMinX, 111.0f, RightColMaxX, 142.0f,
        "GLASS HUD",
        Interaction.WindshieldHudEnabled ? "PROJECTED" : "HIDDEN",
        kEmeraldActive,
        Interaction.WindshieldHudEnabled);
    ConstructInteractiveTile(
        HmiControlOrdinal::ToggleTractionAssist,
        RightColMinX, 76.0f, RightColMaxX, 107.0f,
        "STABILITY",
        Telemetry.TractionAssistEnabled ? "SPORT TCS" : "DRIFT OFF",
        Telemetry.TractionAssistEnabled ? kCyanElectric : kAmberWarning,
        Telemetry.TractionAssistEnabled);
    ConstructInteractiveTile(
        HmiControlOrdinal::ToggleTransmissionMode,
        RightColMinX, 41.0f, RightColMaxX, 72.0f,
        "GEARBOX",
        Telemetry.AutomaticTransmission ? "AUTO SHIFT" : "MANUAL SEQ",
        kCobaltAccent,
        Telemetry.AutomaticTransmission);
    ConstructInteractiveTile(
        HmiControlOrdinal::CycleRenderEngine,
        RightColMinX, 8.0f, RightColMaxX, 37.0f,
        "VIEWPORT GI",
        DescribeRenderEngineShort(Telemetry.ActiveRenderEngine),
        kEmeraldActive,
        true);

    const float PaneMinX = 84.0f;
    const float PaneMaxX = W - 112.0f;
    const float PaneMinY = 8.0f;
    const float PaneMaxY = 178.0f;

    if (Interaction.ActiveHmiPage == HmiPageOrdinal::DriveDynamics)
    {
        char ScopeTitle[64] {};
        std::snprintf(ScopeTitle, sizeof(ScopeTitle), "TACTICAL VECTOR SCOPE  %.0fM", Interaction.ScopeRangeMeters);
        PolarVectorScopeSpecification ScopeSpec {};
        ScopeSpec.HeaderTitle       = ScopeTitle;
        ScopeSpec.HeadingDegrees    = Telemetry.ChassisYawDegrees;
        ScopeSpec.SteeringAngleRad  = -Telemetry.SteeringNormalized * 0.52f;
        ScopeSpec.VectorMagnitude01 = std::clamp(Telemetry.SpeedKph / 180.0f, 0.08f, 1.0f);
        ScopeSpec.CornerLoad01      = Telemetry.WheelSlipNormalized;
        for (uint32_t Q = 0u; Q < 4u; ++Q)
        {
            ScopeSpec.CornerThermal01[Q] = std::clamp((Telemetry.TyreTemperatureCelsius[Q] - 45.0f) / 75.0f, 0.0f, 1.0f);
        }
        ScopeSpec.ElapsedSeconds    = ElapsedSeconds;
        ScopeSpec.EnableHullOutline = true;
        Builder.ConstructPolarVectorScope(PaneMinX, PaneMinY + 30.0f, PaneMaxX, PaneMaxY, ScopeSpec);

        PanelStyleSpecification Strip {};
        Strip.FillColor         = { 0.045f, 0.068f, 0.110f, 0.95f };
        Strip.SecondaryColor    = { 0.16f, 0.36f, 0.56f, 0.85f };
        Strip.CornerRadiusMm    = 4.5f;
        Strip.BorderThicknessMm = 0.65f;
        Builder.ConstructRoundedPanel(PaneMinX, PaneMinY, PaneMaxX - 54.0f, PaneMinY + 26.0f, Strip);

        char SummaryBuf[64] {};
        char GearBuf[16] {};
        FormatGearText(Telemetry.ActiveGear, Telemetry.AutomaticTransmission, GearBuf);
        std::snprintf(SummaryBuf, sizeof(SummaryBuf), "%3.0f KM/H   %s   %4.0f RPM", Telemetry.SpeedKph, GearBuf, Telemetry.EngineRpm);
        TextRunSpecification SumTxt {};
        SumTxt.Typeface    = TypefaceSlotOrdinal::TabularMono;
        SumTxt.CapHeightMm = 5.6f;
        SumTxt.InkColor    = kAlabasterInk;
        Builder.ConstructTextRun(PaneMinX + 6.0f, PaneMinY + 9.5f, SummaryBuf, SumTxt);

        char RangeBuf[24] {};
        std::snprintf(RangeBuf, sizeof(RangeBuf), "%.0f M", Interaction.ScopeRangeMeters);
        ConstructInteractiveTile(
            HmiControlOrdinal::CycleScopeRange,
            PaneMaxX - 50.0f, PaneMinY, PaneMaxX, PaneMinY + 26.0f,
            "RANGE",
            RangeBuf,
            kCyanElectric,
            false);
    }
    else if (Interaction.ActiveHmiPage == HmiPageOrdinal::TrackTelemetry)
    {
        PanelStyleSpecification Bg {};
        Bg.FillColor         = { 0.032f, 0.048f, 0.080f, 0.96f };
        Bg.SecondaryColor    = { 0.16f, 0.44f, 0.68f, 0.88f };
        Bg.CornerRadiusMm    = 6.0f;
        Bg.BorderThicknessMm = 0.80f;
        Bg.MicroGridPitchMm  = 10.0f;
        Bg.MicroGridOpacity  = 0.20f;
        Builder.ConstructRoundedPanel(PaneMinX, PaneMinY, PaneMaxX, PaneMaxY, Bg);

        const float GCenterX = 0.5f * (PaneMinX + PaneMaxX);
        const float GCenterY = PaneMinY + 108.0f;
        const float GRadius  = 46.0f;
        Builder.ConstructVectorSymbol(
            VectorSymbolOrdinal::PolarReticle,
            GCenterX, GCenterY, GRadius, 0.0f, 0.65f,
            kEmeraldActive.ScaleOpacity(0.70f), kCyanElectric.ScaleOpacity(0.35f));

        const float PuckX = GCenterX + std::clamp(Telemetry.LateralAccelerationG / 1.5f, -1.0f, 1.0f) * GRadius;
        const float PuckY = GCenterY + std::clamp(Telemetry.LongitudinalAccelG / 1.5f, -1.0f, 1.0f) * GRadius;
        Builder.ConstructTaperedCapsule(GCenterX, GCenterY, PuckX, PuckY, 1.0f, 2.8f, kCyanElectric, kCrimsonRedline, 2.4f, 0.45f);

        char GHeader[64] {};
        std::snprintf(GHeader, sizeof(GHeader), "FRICTION CIRCLE   PEAK %.2f G", PeakGForce);
        TextRunSpecification Txt {};
        Txt.Typeface    = TypefaceSlotOrdinal::UiSemiBold;
        Txt.CapHeightMm = 4.6f;
        Txt.InkColor    = kEmeraldActive;
        Builder.ConstructTextRun(PaneMinX + 6.0f, PaneMaxY - 9.0f, GHeader, Txt);

        Txt.Typeface    = TypefaceSlotOrdinal::TabularMono;
        Txt.CapHeightMm = 4.6f;
        Txt.InkColor    = kAlabasterInk;
        Builder.ConstructTextRun(PaneMinX + 7.0f, PaneMinY + 38.0f, "THR", Txt);
        Builder.ConstructSegmentedRibbon(PaneMinX + 26.0f, PaneMinY + 36.0f, PaneMaxX - 8.0f, PaneMinY + 46.0f, 18u, 1.4f, 0.16f, Telemetry.ThrottleNormalized, 0.0f, kEmeraldActive, kCyanElectric);

        Builder.ConstructTextRun(PaneMinX + 7.0f, PaneMinY + 22.0f, "BRK", Txt);
        Builder.ConstructSegmentedRibbon(PaneMinX + 26.0f, PaneMinY + 20.0f, PaneMaxX - 8.0f, PaneMinY + 30.0f, 18u, 1.4f, 0.16f, Telemetry.BrakeNormalized, 0.0f, kAmberWarning, kCrimsonRedline);

        const float RearSlip = std::max(Telemetry.WheelSlipNormalized[2], Telemetry.WheelSlipNormalized[3]);
        Builder.ConstructTextRun(PaneMinX + 7.0f, PaneMinY + 6.0f, "SLP", Txt);
        Builder.ConstructSegmentedRibbon(PaneMinX + 26.0f, PaneMinY + 4.0f, PaneMaxX - 8.0f, PaneMinY + 14.0f, 18u, 1.4f, 0.16f, RearSlip, 0.0f, kCyanElectric, kCrimsonRedline);
    }
    else if (Interaction.ActiveHmiPage == HmiPageOrdinal::ThermalPowertrain)
    {
        PanelStyleSpecification Bg {};
        Bg.FillColor         = { 0.032f, 0.046f, 0.076f, 0.96f };
        Bg.SecondaryColor    = { 0.24f, 0.38f, 0.56f, 0.85f };
        Bg.CornerRadiusMm    = 6.0f;
        Bg.BorderThicknessMm = 0.80f;
        Builder.ConstructRoundedPanel(PaneMinX, PaneMinY, PaneMaxX, PaneMaxY, Bg);

        static constexpr const char* kCornerTitles[4] = { "FRONT LEFT", "FRONT RIGHT", "REAR LEFT", "REAR RIGHT" };
        const float HalfW = 0.5f * (PaneMaxX - PaneMinX - 14.0f);
        for (uint32_t WIdx = 0u; WIdx < 4u; ++WIdx)
        {
            const float BoxX0 = (WIdx % 2u == 0u) ? (PaneMinX + 5.0f) : (PaneMinX + 9.0f + HalfW);
            const float BoxY0 = (WIdx < 2u) ? (PaneMinY + 94.0f) : (PaneMinY + 38.0f);
            PanelStyleSpecification Cell {};
            Cell.FillColor         = { 0.05f, 0.075f, 0.12f, 0.94f };
            Cell.SecondaryColor    = kAmberWarning.ScaleOpacity(0.75f);
            Cell.CornerRadiusMm    = 4.5f;
            Cell.BorderThicknessMm = 0.65f;
            Builder.ConstructRoundedPanel(BoxX0, BoxY0, BoxX0 + HalfW, BoxY0 + 50.0f, Cell);

            TextRunSpecification T {};
            T.Typeface    = TypefaceSlotOrdinal::UiSemiBold;
            T.CapHeightMm = 4.0f;
            T.InkColor    = kMutedSlateInk;
            Builder.ConstructTextRun(BoxX0 + 5.0f, BoxY0 + 40.0f, kCornerTitles[WIdx], T);

            char TempStr[32] {};
            std::snprintf(TempStr, sizeof(TempStr), "%.0f C", Telemetry.TyreTemperatureCelsius[WIdx]);
            T.Typeface    = TypefaceSlotOrdinal::DisplayBold;
            T.CapHeightMm = 10.5f;
            T.InkColor    = (Telemetry.TyreTemperatureCelsius[WIdx] > 95.0f) ? kCrimsonRedline : kAlabasterInk;
            Builder.ConstructTextRun(BoxX0 + 5.0f, BoxY0 + 21.0f, TempStr, T);

            const float NormT = std::clamp((Telemetry.TyreTemperatureCelsius[WIdx] - 35.0f) / 85.0f, 0.08f, 1.0f);
            Builder.ConstructLinearProgressBar(BoxX0 + 5.0f, BoxY0 + 7.0f, BoxX0 + HalfW - 5.0f, BoxY0 + 14.0f, NormT, { 0.06f, 0.09f, 0.14f, 0.9f }, kCyanElectric, kCrimsonRedline);
        }

        char OilCoolant[64] {};
        std::snprintf(OilCoolant, sizeof(OilCoolant), "COOLANT %.0f C    OIL %.1f BAR", Telemetry.CoolantCelsius, Telemetry.OilPressureBar);
        TextRunSpecification Foot {};
        Foot.Typeface    = TypefaceSlotOrdinal::TabularMono;
        Foot.CapHeightMm = 5.2f;
        Foot.InkColor    = kCyanElectric;
        Builder.ConstructTextRun(PaneMinX + 7.0f, PaneMinY + 14.0f, OilCoolant, Foot);
    }
    else
    {
        PanelStyleSpecification Bg {};
        Bg.FillColor         = { 0.030f, 0.046f, 0.078f, 0.96f };
        Bg.SecondaryColor    = kCobaltAccent;
        Bg.CornerRadiusMm    = 6.0f;
        Bg.BorderThicknessMm = 0.85f;
        Bg.MicroGridPitchMm  = 11.0f;
        Bg.MicroGridOpacity  = 0.22f;
        Builder.ConstructRoundedPanel(PaneMinX, PaneMinY, PaneMaxX, PaneMaxY, Bg);

        const float MidPaneX = 0.5f * (PaneMinX + PaneMaxX);
        Builder.ConstructVectorSymbol(
            VectorSymbolOrdinal::DirectionalChevron,
            MidPaneX,
            PaneMinY + 114.0f,
            26.0f,
            -Telemetry.NavigationTurnDegrees * Frontier::Constants::DegToRadFloat * 0.55f,
            3.0f,
            kEmeraldActive,
            kCyanElectric,
            3.2f,
            0.45f);

        char RouteBuf[64] {};
        std::snprintf(RouteBuf, sizeof(RouteBuf), "TURN IN %.0f M", Telemetry.NavigationDistanceM);
        TextRunSpecification Txt {};
        Txt.Typeface    = TypefaceSlotOrdinal::DisplayBold;
        Txt.Alignment   = HorizontalTextAlignment::Center;
        Txt.CapHeightMm = 7.6f;
        Txt.InkColor    = kAlabasterInk;
        Builder.ConstructTextRun(MidPaneX, PaneMinY + 62.0f, RouteBuf, Txt);

        Txt.Typeface    = TypefaceSlotOrdinal::UiSemiBold;
        Txt.CapHeightMm = 4.6f;
        Txt.InkColor    = kCyanElectric;
        Builder.ConstructTextRun(MidPaneX, PaneMinY + 46.0f, "GPU SDF SURFACE CANVAS ACTIVE", Txt);
        Builder.ConstructTextRun(MidPaneX, PaneMinY + 32.0f, "ZERO GLOBAL ILLUMINATION COUPLING", Txt);

        ConstructInteractiveTile(
            HmiControlOrdinal::CycleScopeRange,
            PaneMinX + 14.0f, PaneMinY + 6.0f, PaneMaxX - 14.0f, PaneMinY + 24.0f,
            "SCOPE RANGE",
            "",
            kCobaltAccent,
            false);
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      ④ EXTERIOR 2D VIEWPORT TELEMETRY OVERLAY
//------------------------------------------------------------------------------------------------------------------------

void CockpitDisplayLayout::ConstructExteriorCornerHud(
    PlanarSurfaceBuilder&          Builder,
    const CockpitTelemetryReading& Telemetry) const
{
    const float W    = Builder.WidthMm();
    const float PodW = 108.0f;
    const float PodH = 38.0f;
    const float X0   = W - PodW - 8.0f;
    const float Y0   = 8.0f;

    PanelStyleSpecification Pod {};
    Pod.FillColor         = { 0.025f, 0.036f, 0.060f, 0.86f };
    Pod.SecondaryColor    = kCyanElectric.ScaleOpacity(0.80f);
    Pod.CornerRadiusMm    = 5.5f;
    Pod.BorderThicknessMm = 0.75f;
    Builder.ConstructRoundedPanel(X0, Y0, X0 + PodW, Y0 + PodH, Pod);

    const float RpmNorm = std::clamp(Telemetry.EngineRpm / std::max(3000.0f, Telemetry.RedlineRpm), 0.0f, 1.0f);
    Builder.ConstructSegmentedRibbon(X0 + 5.0f, Y0 + PodH - 9.5f, X0 + PodW - 5.0f, Y0 + PodH - 3.5f, 18u, 1.2f, 0.22f, RpmNorm, PeakRpmNorm01, kCyanElectric, kCrimsonRedline);

    char SpeedBuf[16] {};
    std::snprintf(SpeedBuf, sizeof(SpeedBuf), "%03.0f", Telemetry.SpeedKph);
    TextRunSpecification Txt {};
    Txt.Typeface    = TypefaceSlotOrdinal::DisplayBold;
    Txt.CapHeightMm = 14.0f;
    Txt.InkColor    = kAlabasterInk;
    Builder.ConstructTextRun(X0 + 6.0f, Y0 + 9.0f, SpeedBuf, Txt);

    Txt.Typeface    = TypefaceSlotOrdinal::UiSemiBold;
    Txt.CapHeightMm = 4.0f;
    Txt.InkColor    = kCyanElectric;
    Builder.ConstructTextRun(X0 + 44.0f, Y0 + 16.5f, "KM/H", Txt);

    char RpmBuf[24] {};
    std::snprintf(RpmBuf, sizeof(RpmBuf), "%.0f RPM", Telemetry.EngineRpm);
    Txt.Typeface = TypefaceSlotOrdinal::TabularMono;
    Txt.InkColor = kMutedSlateInk;
    Builder.ConstructTextRun(X0 + 44.0f, Y0 + 9.0f, RpmBuf, Txt);

    char GearBuf[16] {};
    FormatGearText(Telemetry.ActiveGear, Telemetry.AutomaticTransmission, GearBuf);
    Builder.ConstructStatusSign(X0 + PodW - 26.0f, Y0 + 6.5f, X0 + PodW - 5.5f, Y0 + 24.5f, GearBuf, kEmeraldActive, true);
}

//------------------------------------------------------------------------------------------------------------------------
//                                           3D RAY-PLANE HMI POINTER HIT-TEST
//------------------------------------------------------------------------------------------------------------------------

HmiCursorHitReading CockpitDisplayLayout::EvaluateHmiCursorIntersection(
    const Frontier::GeometricRaster::PerspectiveCameraBasis& Camera,
    float                                                    NormalizedCursorX,
    float                                                    NormalizedCursorY) const noexcept
{
    HmiCursorHitReading Out {};
    if (Camera.ViewportWidthPx == 0u || Camera.ViewportHeightPx == 0u)
    {
        return Out;
    }

    const float Aspect = static_cast<float>(Camera.ViewportWidthPx) / static_cast<float>(Camera.ViewportHeightPx);
    const SurfaceCameraBasis SurfCam = ConstructSurfaceCameraFromLookAt(
        Camera.CameraOrigin,
        Camera.TargetPoint,
        Camera.WorldUpAxis,
        Camera.VerticalFovRadians,
        Aspect,
        Camera.NearClipMeters,
        Camera.FarClipMeters);

    const auto HmiIdx = static_cast<std::size_t>(CockpitSurfaceSlot::ConsoleHmiTablet);
    const PlanarRayIntersection Hit = EvaluateViewportCursorRayIntersection(
        ActiveSurfaces[HmiIdx],
        SurfCam,
        NormalizedCursorX,
        NormalizedCursorY,
        ActiveHmiRegions);

    Out.SurfaceHit        = Hit.SurfaceHit;
    Out.RayDistanceMeters = Hit.RayDistanceMeters;
    Out.SurfaceU          = Hit.SurfaceU;
    Out.SurfaceV          = Hit.SurfaceV;
    if (Hit.HoveredRegionToken < static_cast<uint32_t>(HmiControlOrdinal::Count))
    {
        Out.HoveredControl = static_cast<HmiControlOrdinal>(Hit.HoveredRegionToken);
    }
    return Out;
}

//------------------------------------------------------------------------------------------------------------------------
//                                           VIEWPORT RASTERIZATION & READBACK
//------------------------------------------------------------------------------------------------------------------------

bool CockpitDisplayLayout::RasterizeOntoViewport(
    VkImageView                                              WorldSourceView,
    VkImageView                                              SceneDepthView,
    bool                                                     DepthOcclusionReady,
    float                                                    DepthNearMeters,
    float                                                    DepthFarMeters,
    uint32_t                                                 TargetWidthPx,
    uint32_t                                                 TargetHeightPx,
    const Frontier::GeometricRaster::PerspectiveCameraBasis& Camera,
    SurfaceCanvasViewportResult&                             OutResult)
{
    if (TargetWidthPx == 0u || TargetHeightPx == 0u)
    {
        return false;
    }
    const float Aspect = static_cast<float>(TargetWidthPx) / static_cast<float>(TargetHeightPx);
    SurfaceCanvasViewportRequest Req {};
    Req.WorldSourceView     = WorldSourceView;
    Req.SceneDepthView      = SceneDepthView;
    Req.DepthOcclusionReady = DepthOcclusionReady;
    Req.DepthNearMeters     = DepthNearMeters;
    Req.DepthFarMeters      = DepthFarMeters;
    Req.TargetWidthPx       = TargetWidthPx;
    Req.TargetHeightPx      = TargetHeightPx;
    Req.ElapsedSeconds      = static_cast<float>(ElapsedSeconds);
    Req.Camera              = ConstructSurfaceCameraFromLookAt(
        Camera.CameraOrigin,
        Camera.TargetPoint,
        Camera.WorldUpAxis,
        Camera.VerticalFovRadians,
        Aspect,
        Camera.NearClipMeters,
        Camera.FarClipMeters);
    Req.Surfaces            = ActiveSurfaces;
    Req.Quads               = ConstructedQuads;
    return GpuRasterizer.RasterizeOntoGpuViewport(Req, OutResult);
}

bool CockpitDisplayLayout::ReadbackLatestTargetRgba8(
    std::vector<uint8_t>& OutRgba8,
    uint32_t&             OutWidthPx,
    uint32_t&             OutHeightPx)
{
    return GpuRasterizer.ReadbackLatestTargetRgba8(OutRgba8, OutWidthPx, OutHeightPx);
}

} // namespace AutoSpace
