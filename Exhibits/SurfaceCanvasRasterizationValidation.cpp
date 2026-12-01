/*========================================================================================================================================
                                               SURFACECANVASRASTERIZATIONVALIDATION.CPP
========================================================================================================================================*/
// 🧩 End-to-end validation of generic GPU SurfaceCanvasRasterization: domain-neutral components, SDF typefaces, 3D ray hit-test, cockpit

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Constants/MathConstants.h"
#include "Engine/GeometricRaster/ComponentEditor/ComponentViewportRenderer.h"
#include "Engine/GeometricRaster/GlobalIllumination/VulkanWorldRenderSequence.h"
#include "Engine/GeometricRaster/SurfaceCanvas/SurfaceCanvasComponents.h"
#include "Engine/GeometricRaster/SurfaceCanvas/SurfaceCanvasRasterization.h"
#include "Engine/Mathematics/CoordinateSpace.h"
#include "Source/Cockpit/CockpitDisplayLayout.h"
#include "Source/Gameplay/AutoSpaceLifecycle.h"

#include <chrono>
#include <cmath>
#include <cstdio>
#include <filesystem>
#include <iostream>
#include <vector>

namespace
{

using namespace Frontier::GeometricRaster;
using namespace Frontier::GeometricRaster::SurfaceCanvas;

struct RegionColorMetrics
{
    uint32_t BrightPixelCount   = 0u;
    uint32_t DistinctColorCount = 0u;
    float    MaxLuminance       = 0.0f;
};

[[nodiscard]] RegionColorMetrics AnalyzeImageRegion(
    const std::vector<uint8_t>& Rgba,
    uint32_t                    ImgW,
    uint32_t                    ImgH,
    uint32_t                    X0,
    uint32_t                    Y0,
    uint32_t                    X1,
    uint32_t                    Y1)
{
    RegionColorMetrics Out {};
    if (Rgba.size() < static_cast<std::size_t>(ImgW) * ImgH * 4u)
    {
        return Out;
    }
    X1 = std::min(X1, ImgW);
    Y1 = std::min(Y1, ImgH);
    std::array<bool, 4096u> BucketSeen {};
    for (uint32_t Y = Y0; Y < Y1; ++Y)
    {
        for (uint32_t X = X0; X < X1; ++X)
        {
            const std::size_t Off = (static_cast<std::size_t>(Y) * ImgW + X) * 4u;
            const uint8_t R = Rgba[Off + 0u];
            const uint8_t G = Rgba[Off + 1u];
            const uint8_t B = Rgba[Off + 2u];
            const float Lum = (0.2126f * static_cast<float>(R) + 0.7152f * static_cast<float>(G) + 0.0722f * static_cast<float>(B)) / 255.0f;
            Out.MaxLuminance = std::max(Out.MaxLuminance, Lum);
            if (Lum > 0.22f)
            {
                ++Out.BrightPixelCount;
            }
            const uint32_t Bucket = ((static_cast<uint32_t>(R) >> 4u) << 8u) |
                                    ((static_cast<uint32_t>(G) >> 4u) << 4u) |
                                    (static_cast<uint32_t>(B) >> 4u);
            if (!BucketSeen[Bucket])
            {
                BucketSeen[Bucket] = true;
                ++Out.DistinctColorCount;
            }
        }
    }
    return Out;
}

void ConstructGenericWorkstationShowcase(
    const TypefaceDistanceSheet&                         FontSheet,
    const std::array<PlanarSurfacePlane, kMaxPlanarSurfaces>& Surfaces,
    float                                                Phase01,
    std::vector<GpuSurfaceQuad64>&                       OutQuads,
    std::vector<SurfaceHitRegion>&                       OutConsoleRegions)
{
    OutQuads.clear();
    OutConsoleRegions.clear();

    // Surface 0 (Top-Left): Collimated Optical Attitude & Sensor Combiner
    {
        PlanarSurfaceBuilder Optical(
            OutQuads,
            FontSheet,
            0u,
            Surfaces[0].WidthMeters * 1000.0f,
            Surfaces[0].HeightMeters * 1000.0f,
            SurfaceBlendMode::CollimatedOptical);

        Optical.ConstructSegmentedRibbon(
            42.0f, 134.0f, 338.0f, 146.0f,
            22u, 2.0f, 0.22f,
            0.35f + 0.58f * Phase01, 0.94f,
            { 0.16f, 0.89f, 1.00f, 1.00f },
            { 1.00f, 0.70f, 0.18f, 1.00f },
            SurfaceBlendMode::CollimatedOptical);

        Optical.ConstructAttitudeLadder(
            190.0f, 74.0f, 84.0f, 54.0f,
            3.2f * std::sin(Phase01 * 6.28318f),
            6.5f * std::cos(Phase01 * 3.14159f),
            { 0.18f, 0.92f, 1.00f, 0.90f },
            SurfaceBlendMode::CollimatedOptical);

        TextRunSpecification Readout {};
        Readout.Typeface    = TypefaceSlotOrdinal::DisplayBold;
        Readout.CapHeightMm = 22.0f;
        Readout.InkColor    = { 0.90f, 0.99f, 1.00f, 0.98f };
        Readout.HaloWidthPx = 2.2f;
        Readout.HaloOpacity = 0.42f;
        Readout.BlendMode   = SurfaceBlendMode::CollimatedOptical;
        char FreqBuf[32] {};
        std::snprintf(FreqBuf, sizeof(FreqBuf), "%.1f", 120.0f + 360.0f * Phase01);
        Optical.ConstructTextRun(18.0f, 52.0f, FreqBuf, Readout);

        Readout.Typeface    = TypefaceSlotOrdinal::UiSemiBold;
        Readout.CapHeightMm = 6.2f;
        Readout.InkColor    = { 0.18f, 0.92f, 0.56f, 1.00f };
        Optical.ConstructTextRun(20.0f, 36.0f, "HZ SPECTRUM", Readout);

        Optical.ConstructStatusSign(
            300.0f, 22.0f, 364.0f, 44.0f,
            "LOCKED",
            { 0.18f, 0.92f, 0.56f, 1.00f },
            true,
            SurfaceBlendMode::CollimatedOptical);
    }

    // Surface 1 (Bottom-Left): Dual Precision Circular Dials + Progress Bars
    {
        PlanarSurfaceBuilder Gauges(
            OutQuads,
            FontSheet,
            1u,
            Surfaces[1].WidthMeters * 1000.0f,
            Surfaces[1].HeightMeters * 1000.0f,
            SurfaceBlendMode::PremultipliedAlpha);

        PanelStyleSpecification Frame {};
        Frame.FillColor         = { 0.024f, 0.034f, 0.054f, 0.98f };
        Frame.SecondaryColor    = { 0.16f, 0.40f, 0.64f, 0.92f };
        Frame.CornerRadiusMm    = 8.0f;
        Frame.BorderThicknessMm = 1.1f;
        Frame.MicroGridPitchMm  = 11.0f;
        Frame.MicroGridOpacity  = 0.14f;
        Gauges.ConstructRoundedPanel(1.5f, 1.5f, 378.5f, 143.5f, Frame);

        CircularDialSpecification LeftDial {};
        LeftDial.CenterXMm           = 82.0f;
        LeftDial.CenterYMm           = 70.0f;
        LeftDial.OuterRadiusMm       = 52.0f;
        LeftDial.StartAngleRad       = 215.0f * Frontier::Constants::DegToRadFloat;
        LeftDial.SweepAngleRad       = -250.0f * Frontier::Constants::DegToRadFloat;
        LeftDial.NormalizedFraction  = 0.20f + 0.72f * Phase01;
        LeftDial.AlertZoneStart01    = 0.82f;
        LeftDial.MajorSteps          = 8u;
        LeftDial.SubdivisionsPerStep = 5u;
        LeftDial.ScaleLabelStep      = 10.0f;
        LeftDial.PrimaryReadout      = "74.2";
        LeftDial.UnitCaption         = "KPA";
        Gauges.ConstructCircularDial(LeftDial);

        CircularDialSpecification RightDial = LeftDial;
        RightDial.CenterXMm          = 298.0f;
        RightDial.NormalizedFraction = 0.15f + 0.68f * std::sin(Phase01 * 1.5707963f);
        RightDial.AlertZoneStart01   = 1.01f;
        RightDial.MajorSteps         = 6u;
        RightDial.ScaleLabelStep     = 50.0f;
        RightDial.AccentColor        = { 0.24f, 0.56f, 1.00f, 1.00f };
        RightDial.NeedleColor        = { 0.16f, 0.89f, 1.00f, 1.00f };
        RightDial.PrimaryReadout     = "248";
        RightDial.UnitCaption        = "KW";
        Gauges.ConstructCircularDial(RightDial);

        Gauges.ConstructLinearProgressBar(
            148.0f, 88.0f, 232.0f, 98.0f,
            0.78f,
            { 0.06f, 0.09f, 0.14f, 0.92f },
            { 0.18f, 0.92f, 0.56f, 1.00f },
            { 0.16f, 0.89f, 1.00f, 1.00f });
        Gauges.ConstructStatusSign(148.0f, 22.0f, 232.0f, 42.0f, "NOMINAL", { 0.18f, 0.92f, 0.56f, 1.00f }, true);
    }

    // Surface 2 (Right): Interactive 3D Control Console + Polar Vector Scope
    {
        PlanarSurfaceBuilder Console(
            OutQuads,
            FontSheet,
            2u,
            Surfaces[2].WidthMeters * 1000.0f,
            Surfaces[2].HeightMeters * 1000.0f,
            SurfaceBlendMode::PremultipliedAlpha,
            &OutConsoleRegions);

        PanelStyleSpecification ConsoleBg {};
        ConsoleBg.FillColor         = { 0.026f, 0.036f, 0.058f, 0.98f };
        ConsoleBg.SecondaryColor    = { 0.18f, 0.42f, 0.68f, 0.94f };
        ConsoleBg.CornerRadiusMm    = 9.0f;
        ConsoleBg.BorderThicknessMm = 1.25f;
        Console.ConstructRoundedPanel(1.5f, 1.5f, 398.5f, 228.5f, ConsoleBg);

        Console.ConstructControlTile(8.0f, 174.0f, 88.0f, 214.0f, "CHANNEL A", "VECTOR",  { 0.16f, 0.89f, 1.00f, 1.0f }, true,  false, false, 101u);
        Console.ConstructControlTile(8.0f, 126.0f, 88.0f, 166.0f, "CHANNEL B", "SPECTRUM",{ 0.18f, 0.92f, 0.56f, 1.0f }, false, true,  false, 102u);
        Console.ConstructControlTile(8.0f,  78.0f, 88.0f, 118.0f, "CHANNEL C", "THERMAL", { 1.00f, 0.70f, 0.18f, 1.0f }, false, false, false, 103u);
        Console.ConstructControlTile(8.0f,  20.0f, 88.0f,  70.0f, "ACTUATOR",  "ENGAGED", { 0.24f, 0.56f, 1.00f, 1.0f }, true,  false, true,  104u);

        PolarVectorScopeSpecification Scope {};
        Scope.HeaderTitle       = "SPATIAL FIELD VECTOR  40M";
        Scope.HeadingDegrees    = Phase01 * 180.0f;
        Scope.SteeringAngleRad  = 0.32f * std::sin(Phase01 * 6.28318f);
        Scope.VectorMagnitude01 = 0.76f;
        Scope.CornerLoad01      = { 0.24f, 0.30f, 0.62f, 0.68f };
        Scope.CornerThermal01   = { 0.45f, 0.48f, 0.72f, 0.76f };
        Scope.ElapsedSeconds    = static_cast<double>(Phase01) * 2.5;
        Scope.EnableHullOutline = true;
        Console.ConstructPolarVectorScope(96.0f, 20.0f, 390.0f, 214.0f, Scope);
    }
}

} // namespace

int main(int Argc, char** Argv)
{
    const std::filesystem::path RepoRoot(FRONTIER_REPO_ROOT_DIR);
    const std::filesystem::path ExeDir = (Argc > 0 && Argv != nullptr && Argv[0] != nullptr)
        ? std::filesystem::weakly_canonical(std::filesystem::path(Argv[0])).parent_path()
        : std::filesystem::current_path();
    std::filesystem::path ShaderDir = ExeDir / "CompiledShaders";
    if (!std::filesystem::exists(ShaderDir / "SurfaceCanvasRasterization.frag.spv"))
    {
        ShaderDir = std::filesystem::current_path() / "CompiledShaders";
    }
    const std::filesystem::path OutputDir = ExeDir / "ValidationRenders";
    std::error_code DirEc {};
    std::filesystem::create_directories(OutputDir, DirEc);

    std::cout << "[SurfaceCanvasValidation] RepoRoot=" << RepoRoot.generic_string()
              << " ShaderDir=" << ShaderDir.generic_string() << "\n";

    // Initialize AutoSpace session prior to VulkanInterchange so global volk table stays bound to VulkanDevice
    AutoSpace::AutoSpaceLifecycle Session {};
    std::string LobbyDiag {};
    if (!Session.Initialize(
            RepoRoot / "Projects" / "AutoSpace",
            /*HeadlessWindow=*/true,
            LobbyDiag,
            AutoSpace::StudioLobbyId::StudioLobby4TrainingGround))
    {
        std::cerr << "[FAIL] AutoSpace Lobby 4 init failed: " << LobbyDiag << "\n";
        return 9;
    }

    VulkanInterchange VulkanDevice {};
    std::string VkDiag {};
    if (!VulkanDevice.InitializeInterchange(RepoRoot, &VkDiag))
    {
        std::cerr << "[FAIL] VulkanInterchange failed: " << VkDiag << "\n";
        Session.Finalize();
        return 1;
    }

    // -----------------------------------------------------------------------------------------------------------------
    // 1. Domain-Neutral Generic SurfaceCanvas + TrueType SDF Sheet + Multi-Tick GPU Throughput Validation
    // -----------------------------------------------------------------------------------------------------------------
    SurfaceCanvasRasterization StandaloneRasterizer {};
    if (!StandaloneRasterizer.InitializeRasterizer(&VulkanDevice, RepoRoot, ShaderDir))
    {
        std::cerr << "[FAIL] SurfaceCanvasRasterization::InitializeRasterizer failed.\n";
        return 2;
    }
    if (!StandaloneRasterizer.InspectTypefaceSheet().QueryReady() ||
        !StandaloneRasterizer.InspectTypefaceSheet().QueryTrueTypeLoaded())
    {
        std::cerr << "[FAIL] TypefaceDistanceSheet TrueType SDF loading failed.\n";
        return 3;
    }

    const SurfaceCameraBasis OrthoLikeCam = ConstructSurfaceCameraFromLookAt(
        { 0.0f, -0.68f, 0.0f },
        { 0.0f,  0.00f, 0.0f },
        { 0.0f,  0.00f, 1.0f },
        42.0f * Frontier::Constants::DegToRadFloat,
        1440.0f / 900.0f,
        0.05f,
        100.0f);

    std::array<PlanarSurfacePlane, kMaxPlanarSurfaces> ShowcaseSurfaces {};
    ShowcaseSurfaces[0].SurfaceActive     = true;
    ShowcaseSurfaces[0].CollimatedOptical = true;
    ShowcaseSurfaces[0].OriginWorld       = { -0.41f, 0.0f, 0.03f };
    ShowcaseSurfaces[0].RightAxisWorld    = { 1.0f, 0.0f, 0.0f };
    ShowcaseSurfaces[0].UpAxisWorld       = { 0.0f, 0.0f, 1.0f };
    ShowcaseSurfaces[0].WidthMeters       = 0.38f;
    ShowcaseSurfaces[0].HeightMeters      = 0.16f;
    ShowcaseSurfaces[0].LuminanceGain     = 1.18f;

    ShowcaseSurfaces[1].SurfaceActive     = true;
    ShowcaseSurfaces[1].OriginWorld       = { -0.41f, 0.0f, -0.19f };
    ShowcaseSurfaces[1].RightAxisWorld    = { 1.0f, 0.0f, 0.0f };
    ShowcaseSurfaces[1].UpAxisWorld       = { 0.0f, 0.0f, 1.0f };
    ShowcaseSurfaces[1].WidthMeters       = 0.38f;
    ShowcaseSurfaces[1].HeightMeters      = 0.145f;
    ShowcaseSurfaces[1].LuminanceGain     = 1.06f;

    ShowcaseSurfaces[2].SurfaceActive     = true;
    ShowcaseSurfaces[2].OriginWorld       = { 0.01f, 0.0f, -0.15f };
    ShowcaseSurfaces[2].RightAxisWorld    = { 1.0f, 0.0f, 0.0f };
    ShowcaseSurfaces[2].UpAxisWorld       = { 0.0f, 0.0f, 1.0f };
    ShowcaseSurfaces[2].WidthMeters       = 0.40f;
    ShowcaseSurfaces[2].HeightMeters      = 0.23f;
    ShowcaseSurfaces[2].LuminanceGain     = 1.06f;

    std::vector<GpuSurfaceQuad64> Quads {};
    std::vector<SurfaceHitRegion> ConsoleRegions {};

    const bool HardwareGpu = (std::string_view(VulkanDevice.QueryAdapterName()).find("SwiftShader") == std::string_view::npos);
    const uint32_t BenchTicks = HardwareGpu ? 240u : 24u;
    SurfaceCanvasViewportResult BenchOut {};
    const auto BenchStart = std::chrono::steady_clock::now();
    for (uint32_t Step = 0u; Step < BenchTicks; ++Step)
    {
        const float Phase = static_cast<float>(Step) / static_cast<float>(BenchTicks - 1u);
        ConstructGenericWorkstationShowcase(
            StandaloneRasterizer.InspectTypefaceSheet(),
            ShowcaseSurfaces,
            Phase,
            Quads,
            ConsoleRegions);

        SurfaceCanvasViewportRequest Req {};
        Req.TargetWidthPx  = 1280u;
        Req.TargetHeightPx = 720u;
        Req.ElapsedSeconds = Phase * 2.0f;
        Req.Camera         = OrthoLikeCam;
        Req.Surfaces       = ShowcaseSurfaces;
        Req.Quads          = Quads;
        if (!StandaloneRasterizer.RasterizeOntoGpuViewport(Req, BenchOut))
        {
            std::cerr << "[FAIL] Standalone RasterizeOntoGpuViewport failed at step " << Step << "\n";
            return 4;
        }
    }
    (void)VulkanDevice.AwaitTimelineTick(BenchOut.TimelineSignal, 180000000000ull);
    const auto BenchEnd = std::chrono::steady_clock::now();
    const double TotalBenchMs = std::chrono::duration<double, std::milli>(BenchEnd - BenchStart).count();
    const double AvgTickMs    = TotalBenchMs / static_cast<double>(BenchTicks);
    const double EffectiveFps = 1000.0 / std::max(1.0e-3, AvgTickMs);

    std::cout << "[BENCHMARK] " << BenchTicks << " Animated 3-Surface GPU Canvas Ticks @ 1280x720 ("
              << BenchOut.QuadCount << " instanced quads/tick): Avg="
              << AvgTickMs << " ms/tick (" << EffectiveFps << " FPS) on "
              << VulkanDevice.QueryAdapterName() << "\n";

    {
        SurfaceCanvasViewportRequest ShowcaseReq {};
        ShowcaseReq.TargetWidthPx  = 1440u;
        ShowcaseReq.TargetHeightPx = 900u;
        ShowcaseReq.ElapsedSeconds = 2.0f;
        ShowcaseReq.Camera         = OrthoLikeCam;
        ShowcaseReq.Surfaces       = ShowcaseSurfaces;
        ShowcaseReq.Quads          = Quads;
        SurfaceCanvasViewportResult ShowcaseRes {};
        if (!StandaloneRasterizer.RasterizeOntoGpuViewport(ShowcaseReq, ShowcaseRes))
        {
            return 5;
        }
        std::vector<uint8_t> ShowcaseRgba {};
        uint32_t W = 0u, H = 0u;
        if (!StandaloneRasterizer.ReadbackLatestTargetRgba8(ShowcaseRgba, W, H))
        {
            return 6;
        }
        const auto MetricsOptical = AnalyzeImageRegion(ShowcaseRgba, W, H,  40u,  60u,  680u, 420u);
        const auto MetricsGauges  = AnalyzeImageRegion(ShowcaseRgba, W, H,  40u, 470u,  680u, 850u);
        const auto MetricsConsole = AnalyzeImageRegion(ShowcaseRgba, W, H, 720u, 220u, 1400u, 820u);
        std::cout << "[SHOWCASE METRICS] Optical bright=" << MetricsOptical.BrightPixelCount
                  << " | Gauges bright=" << MetricsGauges.BrightPixelCount
                  << " | Console bright=" << MetricsConsole.BrightPixelCount << "\n";
        if (MetricsOptical.BrightPixelCount < 250u || MetricsGauges.BrightPixelCount < 700u || MetricsConsole.BrightPixelCount < 1400u)
        {
            std::cerr << "[FAIL] Insufficient rasterized ink on one or more generic planar surfaces.\n";
            return 7;
        }
        (void)ComponentEditor::ComponentViewportRenderer::WritePngFile(
            OutputDir / "DomainNeutral_MultiSurface_Showcase.png", W, H, ShowcaseRgba);
    }

    // Verify generic 3D Ray-Plane Interactive Control Hit-Testing on Surface 2
    {
        uint32_t HitControlSamples = 0u;
        for (uint32_t Py = 0u; Py < 40u; ++Py)
        {
            for (uint32_t Px = 0u; Px < 60u; ++Px)
            {
                const float Nx = (static_cast<float>(Px) + 0.5f) / 60.0f;
                const float Ny = (static_cast<float>(Py) + 0.5f) / 40.0f;
                const auto Hit = EvaluateViewportCursorRayIntersection(ShowcaseSurfaces[2], OrthoLikeCam, Nx, Ny, ConsoleRegions);
                if (Hit.SurfaceHit && Hit.HoveredRegionToken != 0u)
                {
                    ++HitControlSamples;
                }
            }
        }
        std::cout << "[HIT-TEST] Generic 3D planar ray samples hitting registered control regions: " << HitControlSamples << "\n";
        if (HitControlSamples < 8u)
        {
            std::cerr << "[FAIL] 3D ray-plane interactive region hit-test failed.\n";
            return 8;
        }
    }
    StandaloneRasterizer.TeardownRasterizer();

    // -----------------------------------------------------------------------------------------------------------------
    // 2. Full 3D AutoSpace Cockpit Consumer + Reversed-Z Hardware Depth Occlusion Across All 3 Displays
    // -----------------------------------------------------------------------------------------------------------------
    auto& Lobby = Session.AccessLobbyLifecycle();

    VulkanWorldRenderSequence WorldRenderer {};
    if (!WorldRenderer.InitializeSequence(VulkanDevice, ShaderDir))
    {
        std::cerr << "[FAIL] VulkanWorldRenderSequence init failed.\n";
        return 10;
    }

    AutoSpace::CockpitDisplayLayout CockpitDisplays {};
    if (!CockpitDisplays.InitializeGpuDisplays(&VulkanDevice, RepoRoot, ShaderDir))
    {
        std::cerr << "[FAIL] CockpitDisplayLayout init failed.\n";
        return 11;
    }

    auto& Scene = Lobby.AccessWorldScene();
    Lobby.TickSimulation(1.0 / 60.0);
    Frontier::Mathematics::Axis3D HeroPos {};
    float HeroYawDeg = 0.0f;
    Lobby.QueryHeroVehicleWorldPose(HeroPos, HeroYawDeg);

    {
        const float YawRad = HeroYawDeg * Frontier::Constants::DegToRadFloat;
        const float Cy = std::cos(YawRad), Sy = std::sin(YawRad);
        auto Xf = [&](float Lx, float Ly, float Lz) -> Frontier::Mathematics::Axis3D
        {
            return { HeroPos.X + Lx * Cy - Ly * Sy, HeroPos.Y + Lx * Sy + Ly * Cy, HeroPos.Z + Lz };
        };
        Scene.AreaLights.resize(1u);
        Scene.AreaLights[0u] = AutoSpace::MakeAimedAreaQuadLight(
            Xf(0.28f, 0.14f, 1.54f),
            Xf(0.65f, 0.14f, 1.02f),
            0.55f,
            0.40f,
            { 2.80f, 2.95f, 3.25f },
            false);
    }
    TieredWorldRenderSequence CpuSkySynchronizer {};
    if (Scene.Atmosphere.Medium.AtmosphereEnabled)
    {
        CpuSkySynchronizer.SynchronizeWorldAtmosphere(Scene);
    }
    WorldRenderer.SynchronizeSceneResources(Scene, true);

    const auto CockpitAnchor = AutoSpace::QueryControlVehicleCockpitLayout();
    const float YawRad = HeroYawDeg * Frontier::Constants::DegToRadFloat;
    const float Cy = std::cos(YawRad), Sy = std::sin(YawRad);
    const auto XfLocal = [&](const Frontier::Mathematics::Axis3D& L) -> Frontier::Mathematics::Axis3D
    {
        return { HeroPos.X + L.X * Cy - L.Y * Sy, HeroPos.Y + L.X * Sy + L.Y * Cy, HeroPos.Z + L.Z };
    };

    const uint32_t RenderW = HardwareGpu ? 1280u : 640u;
    const uint32_t RenderH = HardwareGpu ? 720u  : 360u;

    WorldRenderConfiguration WorldSpec {};
    WorldSpec.Engine                = WorldRenderEngine::OpenPbrDirect;
    WorldSpec.ShadowAlgorithm       = HardwareGpu ? SolarShadowAlgorithm::WideTreeRayQuery : SolarShadowAlgorithm::ContactPcss;
    WorldSpec.ReflectionSource      = SpecularReflectionSource::WideTreeRaytrace;
    WorldSpec.LightingMode          = UnifiedLightingMode::ExactReference;
    WorldSpec.AutoBakeStaticClipmap = false;
    WorldSpec.ReflectionsEnabled    = HardwareGpu;
    WorldSpec.RaytracingEnabled     = HardwareGpu;
    WorldSpec.ExposureGain          = 1.12f;

    uint32_t ShotCycleIndex = 0u;
    const auto RenderCockpitShot = [&](
        const PerspectiveCameraBasis&                  Cam,
        const AutoSpace::CockpitTelemetryReading&      ShotTel,
        const AutoSpace::CockpitInteractionConfiguration& ShotUi,
        const char*                                    Filename) -> bool
    {
        for (uint32_t Warm = 0u; Warm < 6u; ++Warm)
        {
            CockpitDisplays.ConstructAnimatedSurfaceQuads(0.033f, ShotTel, ShotUi, HeroPos, HeroYawDeg, true, false);
        }

        VkImageView WorldView = VK_NULL_HANDLE;
        uint32_t OutW = 0u, OutH = 0u;
        if (!WorldRenderer.RenderWorldViewportToGpuImage(WorldSpec, ShotCycleIndex++, Cam, Scene, WorldView, OutW, OutH) ||
            WorldView == VK_NULL_HANDLE)
        {
            std::cerr << "[FAIL] RenderWorldViewportToGpuImage failed for " << Filename << "\n";
            return false;
        }

        SurfaceCanvasViewportResult UiRes {};
        if (!CockpitDisplays.RasterizeOntoViewport(
                WorldView,
                WorldRenderer.QueryPrimaryDepthView(),
                WorldRenderer.QueryPrimaryDepthReady(),
                WorldRenderer.QueryPrimaryDepthNearMeters(),
                WorldRenderer.QueryPrimaryDepthFarMeters(),
                OutW,
                OutH,
                Cam,
                UiRes))
        {
            std::cerr << "[FAIL] RasterizeOntoViewport failed for " << Filename << "\n";
            return false;
        }

        std::vector<uint8_t> Pixels {};
        uint32_t CapW = 0u, CapH = 0u;
        if (!CockpitDisplays.ReadbackLatestTargetRgba8(Pixels, CapW, CapH))
        {
            return false;
        }
        const auto FullMetrics = AnalyzeImageRegion(Pixels, CapW, CapH, 0u, 0u, CapW, CapH);
        std::cout << "[COCKPIT SHOT] " << Filename
                  << " Out=" << OutW << "x" << OutH
                  << " Quads=" << UiRes.QuadCount
                  << " DepthReady=" << WorldRenderer.QueryPrimaryDepthReady()
                  << " DistinctColors=" << FullMetrics.DistinctColorCount
                  << " BrightPixels=" << FullMetrics.BrightPixelCount
                  << " MaxLum=" << FullMetrics.MaxLuminance << "\n";
        (void)ComponentEditor::ComponentViewportRenderer::WritePngFile(OutputDir / Filename, CapW, CapH, Pixels);
        if (FullMetrics.DistinctColorCount < 32u || FullMetrics.BrightPixelCount < 250u)
        {
            std::cerr << "[FAIL] Degenerate cockpit render for " << Filename << "\n";
            return false;
        }
        return true;
    };

    AutoSpace::CockpitTelemetryReading BaseTel {};
    BaseTel.WheelSlipNormalized    = { 0.14f, 0.18f, 0.52f, 0.58f };
    BaseTel.TyreTemperatureCelsius = { 78.0f, 81.0f, 96.0f, 99.0f };
    BaseTel.PitchDegrees           = -1.8f;
    BaseTel.RollDegrees            = 3.4f;

    // Shot 1: Interior Cockpit View (Optical HUD + Twin-Dial Cluster + HMI Tablet)
    {
        PerspectiveCameraBasis DriverCam {};
        DriverCam.CameraOrigin       = XfLocal(CockpitAnchor.DriverEyeLocal);
        DriverCam.TargetPoint        = XfLocal(CockpitAnchor.DriverLookLocal);
        DriverCam.WorldUpAxis        = { 0.0f, 0.0f, 1.0f };
        DriverCam.VerticalFovRadians = 64.0f * Frontier::Constants::DegToRadFloat;
        DriverCam.NearClipMeters     = 0.04f;
        DriverCam.FarClipMeters      = 600.0f;
        DriverCam.ViewportWidthPx    = RenderW;
        DriverCam.ViewportHeightPx   = RenderH;

        AutoSpace::CockpitTelemetryReading ShotTel = BaseTel;
        ShotTel.SpeedKph              = 186.0f;
        ShotTel.EngineRpm             = 6680.0f;
        ShotTel.ActiveGear            = 4;
        ShotTel.AutomaticTransmission = true;
        ShotTel.ThrottleNormalized    = 0.84f;
        ShotTel.NavigationDistanceM   = 180.0f;
        ShotTel.NavigationTurnDegrees = 32.0f;

        AutoSpace::CockpitInteractionConfiguration ShotUi {};
        ShotUi.ActiveClusterTheme   = AutoSpace::ClusterVisualTheme::TwinDialGt;
        ShotUi.ActiveHmiPage        = AutoSpace::HmiPageOrdinal::DriveDynamics;
        ShotUi.WindshieldHudEnabled = true;

        if (!RenderCockpitShot(DriverCam, ShotTel, ShotUi, "Cockpit_Driver_HUD_TwinDial_HMI.png"))
        {
            return 12;
        }
    }

    // Shot 2: Cluster & HUD Focus with GT3 Linear Shift Ribbon
    {
        PerspectiveCameraBasis ClusterCam {};
        ClusterCam.CameraOrigin       = XfLocal({ 0.08f, 0.34f, 1.32f });
        ClusterCam.TargetPoint        = XfLocal({ 0.86f, 0.34f, 1.22f });
        ClusterCam.WorldUpAxis        = { 0.0f, 0.0f, 1.0f };
        ClusterCam.VerticalFovRadians = 46.0f * Frontier::Constants::DegToRadFloat;
        ClusterCam.NearClipMeters     = 0.04f;
        ClusterCam.FarClipMeters      = 600.0f;
        ClusterCam.ViewportWidthPx    = RenderW;
        ClusterCam.ViewportHeightPx   = RenderH;

        AutoSpace::CockpitTelemetryReading ShotTel = BaseTel;
        ShotTel.SpeedKph              = 228.0f;
        ShotTel.EngineRpm             = 7380.0f;
        ShotTel.ActiveGear            = 5;
        ShotTel.AutomaticTransmission = false;
        ShotTel.ThrottleNormalized    = 0.96f;
        ShotTel.AbsIntervening        = true;
        ShotTel.TractionAssistEnabled = false;

        AutoSpace::CockpitInteractionConfiguration ShotUi {};
        ShotUi.ActiveClusterTheme   = AutoSpace::ClusterVisualTheme::MotorsportRibbon;
        ShotUi.WindshieldHudEnabled = true;

        if (!RenderCockpitShot(ClusterCam, ShotTel, ShotUi, "Cockpit_Cluster_GT3_Ribbon_HUD.png"))
        {
            return 13;
        }
    }

    // Shot 3: Interactive Center-Console HMI Tablet Focus
    {
        PerspectiveCameraBasis HmiCam {};
        HmiCam.CameraOrigin       = XfLocal(CockpitAnchor.HmiFocusEyeLocal);
        HmiCam.TargetPoint        = XfLocal(CockpitAnchor.HmiFocusLookLocal);
        HmiCam.WorldUpAxis        = { 0.0f, 0.0f, 1.0f };
        HmiCam.VerticalFovRadians = 44.0f * Frontier::Constants::DegToRadFloat;
        HmiCam.NearClipMeters     = 0.04f;
        HmiCam.FarClipMeters      = 600.0f;
        HmiCam.ViewportWidthPx    = RenderW;
        HmiCam.ViewportHeightPx   = RenderH;

        AutoSpace::CockpitTelemetryReading ShotTel = BaseTel;
        ShotTel.SpeedKph            = 142.0f;
        ShotTel.EngineRpm           = 5420.0f;
        ShotTel.ActiveGear          = 3;
        ShotTel.SteeringNormalized  = 0.48f;
        ShotTel.WheelSlipNormalized = { 0.12f, 0.16f, 0.64f, 0.68f };

        AutoSpace::CockpitInteractionConfiguration ShotUi {};
        ShotUi.ActiveClusterTheme     = AutoSpace::ClusterVisualTheme::TwinDialGt;
        ShotUi.ActiveHmiPage          = AutoSpace::HmiPageOrdinal::DriveDynamics;
        ShotUi.HoveredControl         = AutoSpace::HmiControlOrdinal::ToggleWindshieldHud;
        ShotUi.LastActivatedControl   = AutoSpace::HmiControlOrdinal::SelectTabDynamics;
        ShotUi.ActivationPulseSeconds = 0.20f;

        if (!RenderCockpitShot(HmiCam, ShotTel, ShotUi, "Cockpit_HMI_Tablet_Interactive_Focus.png"))
        {
            return 14;
        }
    }

    CockpitDisplays.TeardownGpuDisplays();
    WorldRenderer.TeardownSequence();
    VulkanDevice.TeardownInterchange();
    Session.Finalize();

    std::cout << "[PASS] SurfaceCanvasRasterizationValidation succeeded.\n";
    return 0;
}
