/*========================================================================================================================================
                                            VEHICLEINSTRUMENTRASTERIZATIONVALIDATION.CPP
========================================================================================================================================*/
// 🧩 End-to-end validation of modular GPU VehicleInstrumentRasterization: 3 displays, SDF typography, ray hit-test, depth occlusion, FPS

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/GeometricRaster/ComponentEditor/ComponentViewportRenderer.h"
#include "Engine/GeometricRaster/GlobalIllumination/VulkanWorldRenderSequence.h"
#include "Engine/GeometricRaster/VehicleInstrument/VehicleInstrumentLayout.h"
#include "Engine/GeometricRaster/VehicleInstrument/VehicleInstrumentRasterization.h"
#include "Engine/Mathematics/CoordinateSpace.h"
#include "Source/Cockpit/VehicleCockpitInstrumentation.h"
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
using namespace Frontier::GeometricRaster::VehicleInstrument;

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

} // namespace

int main(int Argc, char** Argv)
{
    const std::filesystem::path RepoRoot(FRONTIER_REPO_ROOT_DIR);
    const std::filesystem::path ExeDir = (Argc > 0 && Argv != nullptr && Argv[0] != nullptr)
        ? std::filesystem::weakly_canonical(std::filesystem::path(Argv[0])).parent_path()
        : std::filesystem::current_path();
    std::filesystem::path ShaderDir = ExeDir / "CompiledShaders";
    if (!std::filesystem::exists(ShaderDir / "VehicleInstrumentRasterization.frag.spv"))
    {
        ShaderDir = std::filesystem::current_path() / "CompiledShaders";
    }
    const std::filesystem::path OutputDir = ExeDir / "ValidationRenders";
    std::error_code DirEc {};
    std::filesystem::create_directories(OutputDir, DirEc);

    std::cout << "[VehicleInstrumentValidation] RepoRoot=" << RepoRoot.generic_string()
              << " ShaderDir=" << ShaderDir.generic_string() << "\n";

    // Initialize AutoSpace session BEFORE VulkanInterchange so volk global device table stays bound to VulkanDevice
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
    // 1. Standalone Modular GPU Rasterizer + TrueType SDF Sheet + 240-Tick High-FPS Throughput Validation
    // -----------------------------------------------------------------------------------------------------------------
    VehicleInstrumentRasterization StandaloneRasterizer {};
    if (!StandaloneRasterizer.InitializeRasterizer(&VulkanDevice, RepoRoot, ShaderDir))
    {
        std::cerr << "[FAIL] VehicleInstrumentRasterization::InitializeRasterizer failed.\n";
        return 2;
    }
    if (!StandaloneRasterizer.InspectCharacterSheet().QueryReady() ||
        !StandaloneRasterizer.InspectCharacterSheet().QueryTrueTypeLoaded())
    {
        std::cerr << "[FAIL] CharacterDistanceSheet TrueType SDF loading failed.\n";
        return 3;
    }

    VehicleInstrumentLayout StandaloneLayout {};
    PerspectiveCameraBasis OrthoLikeCam {};
    OrthoLikeCam.CameraOrigin       = { 0.0f, -0.68f, 0.0f };
    OrthoLikeCam.TargetPoint        = { 0.0f,  0.00f, 0.0f };
    OrthoLikeCam.WorldUpAxis        = { 0.0f,  0.00f, 1.0f };
    OrthoLikeCam.VerticalFovRadians = 42.0f * Frontier::Constants::DegToRadFloat;
    OrthoLikeCam.NearClipMeters     = 0.05f;
    OrthoLikeCam.FarClipMeters      = 100.0f;
    OrthoLikeCam.ViewportWidthPx    = 1440u;
    OrthoLikeCam.ViewportHeightPx   = 900u;

    std::array<InstrumentSurfacePlane, kMaxInstrumentSurfaces> ShowcaseSurfaces {};
    // Top-left: Windshield Optical HUD
    ShowcaseSurfaces[0].SurfaceActive    = true;
    ShowcaseSurfaces[0].OpticalGlassDual = true;
    ShowcaseSurfaces[0].OriginWorld      = { -0.41f, 0.0f, 0.03f };
    ShowcaseSurfaces[0].RightAxisWorld   = { 1.0f, 0.0f, 0.0f };
    ShowcaseSurfaces[0].UpAxisWorld      = { 0.0f, 0.0f, 1.0f };
    ShowcaseSurfaces[0].WidthMeters      = 0.38f;
    ShowcaseSurfaces[0].HeightMeters     = 0.16f;
    ShowcaseSurfaces[0].LuminanceGain    = 1.18f;

    // Bottom-left: Dashboard Instrument Cluster
    ShowcaseSurfaces[1].SurfaceActive    = true;
    ShowcaseSurfaces[1].OriginWorld      = { -0.41f, 0.0f, -0.19f };
    ShowcaseSurfaces[1].RightAxisWorld   = { 1.0f, 0.0f, 0.0f };
    ShowcaseSurfaces[1].UpAxisWorld      = { 0.0f, 0.0f, 1.0f };
    ShowcaseSurfaces[1].WidthMeters      = 0.38f;
    ShowcaseSurfaces[1].HeightMeters     = 0.145f;
    ShowcaseSurfaces[1].LuminanceGain    = 1.06f;

    // Right: Interactive 4-Page HMI Tablet
    ShowcaseSurfaces[2].SurfaceActive    = true;
    ShowcaseSurfaces[2].OriginWorld      = { 0.01f, 0.0f, -0.15f };
    ShowcaseSurfaces[2].RightAxisWorld   = { 1.0f, 0.0f, 0.0f };
    ShowcaseSurfaces[2].UpAxisWorld      = { 0.0f, 0.0f, 1.0f };
    ShowcaseSurfaces[2].WidthMeters      = 0.40f;
    ShowcaseSurfaces[2].HeightMeters     = 0.23f;
    ShowcaseSurfaces[2].LuminanceGain    = 1.06f;

    std::vector<GpuInstrumentQuad64> Quads {};
    VehicleTelemetryReading Tel {};
    VehicleUiInteractionConfiguration UiCfg {};
    UiCfg.ActiveClusterTheme   = ClusterVisualTheme::MinimalistHalo;
    UiCfg.ActiveHmiPage        = HmiPageOrdinal::TrackTelemetry;
    UiCfg.HoveredControl       = HmiControlOrdinal::CycleClusterTheme;
    UiCfg.WindshieldHudEnabled = true;

    const uint32_t kBenchFrames =
        (std::string_view(VulkanDevice.QueryAdapterName()).find("SwiftShader") == std::string_view::npos) ? 240u : 24u;
    InstrumentViewportResult BenchOut {};
    const auto BenchStart = std::chrono::steady_clock::now();
    for (uint32_t Step = 0u; Step < kBenchFrames; ++Step)
    {
        const float Phase = static_cast<float>(Step) / static_cast<float>(kBenchFrames - 1u);
        Tel.EngineRpm              = 1100.0f + 6450.0f * std::sin(Phase * 1.5707963f);
        Tel.SpeedKph               = 236.0f * Phase;
        Tel.ActiveGear             = 1 + static_cast<int32_t>(Phase * 5.0f);
        Tel.ThrottleNormalized     = 0.88f;
        Tel.BrakeNormalized        = (Phase > 0.78f) ? 0.45f : 0.0f;
        Tel.SteeringNormalized     = 0.42f * std::sin(Phase * 6.28318f);
        Tel.LateralAccelerationG   = 0.94f * std::sin(Phase * 3.14159f);
        Tel.LongitudinalAccelG     = 0.62f * std::cos(Phase * 2.2f);
        Tel.WheelSlipNormalized    = { 0.14f, 0.18f, 0.52f, 0.58f };
        Tel.TyreTemperatureCelsius = { 78.0f, 81.0f, 96.0f, 99.0f };
        Tel.PitchDegrees           = -1.8f;
        Tel.RollDegrees            = 3.4f;

        StandaloneLayout.AdvanceAndConstructQuads(
            1.0f / 120.0f,
            Tel,
            UiCfg,
            ShowcaseSurfaces,
            StandaloneRasterizer.InspectCharacterSheet(),
            Quads);

        InstrumentViewportRequest Req {};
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
    const double AvgFrameMs   = TotalBenchMs / static_cast<double>(kBenchFrames);
    const double EffectiveFps = 1000.0 / std::max(1.0e-3, AvgFrameMs);

    std::cout << "[BENCHMARK] " << kBenchFrames << " Animated 3-Surface GPU UI Ticks @ 1280x720 ("
              << BenchOut.QuadCount << " instanced quads/tick): Avg="
              << AvgFrameMs << " ms/tick (" << EffectiveFps << " FPS) on "
              << VulkanDevice.QueryAdapterName() << "\n";

    // Render 1440x900 Showcase Sheet of all 3 modular displays
    {
        InstrumentViewportRequest ShowcaseReq {};
        ShowcaseReq.TargetWidthPx  = 1440u;
        ShowcaseReq.TargetHeightPx = 900u;
        ShowcaseReq.ElapsedSeconds = 2.0f;
        ShowcaseReq.Camera         = OrthoLikeCam;
        ShowcaseReq.Surfaces       = ShowcaseSurfaces;
        ShowcaseReq.Quads          = Quads;
        InstrumentViewportResult ShowcaseRes {};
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
        const auto MetricsHud     = AnalyzeImageRegion(ShowcaseRgba, W, H,  40u,  60u,  680u, 420u);
        const auto MetricsCluster = AnalyzeImageRegion(ShowcaseRgba, W, H,  40u, 470u,  680u, 850u);
        const auto MetricsHmi     = AnalyzeImageRegion(ShowcaseRgba, W, H, 720u, 220u, 1400u, 820u);
        std::cout << "[SHOWCASE METRICS] HUD bright=" << MetricsHud.BrightPixelCount
                  << " | Cluster bright=" << MetricsCluster.BrightPixelCount
                  << " | HMI bright=" << MetricsHmi.BrightPixelCount << "\n";
        if (MetricsHud.BrightPixelCount < 400u || MetricsCluster.BrightPixelCount < 800u || MetricsHmi.BrightPixelCount < 1500u)
        {
            std::cerr << "[FAIL] Insufficient rasterized ink on one or more vehicle surfaces.\n";
            return 7;
        }
        (void)ComponentEditor::ComponentViewportRenderer::WritePngFile(
            OutputDir / "Standalone_Three_Display_Showcase.png", W, H, ShowcaseRgba);
    }

    // Verify 3D Ray-Plane HMI Control Hit-Testing on Showcase HMI plane
    {
        uint32_t VerifiedControls = 0u;
        for (uint32_t Py = 0u; Py < 40u; ++Py)
        {
            for (uint32_t Px = 0u; Px < 60u; ++Px)
            {
                const float Nx = (static_cast<float>(Px) + 0.5f) / 60.0f;
                const float Ny = (static_cast<float>(Py) + 0.5f) / 40.0f;
                const auto Hit = StandaloneLayout.EvaluateHmiRayIntersection(OrthoLikeCam, Nx, Ny, ShowcaseSurfaces[2]);
                if (Hit.SurfaceHit && Hit.HoveredControl != HmiControlOrdinal::None)
                {
                    ++VerifiedControls;
                }
            }
        }
        std::cout << "[HIT-TEST] Interactive 3D HMI ray samples hitting registered buttons: " << VerifiedControls << "\n";
        if (VerifiedControls < 12u)
        {
            std::cerr << "[FAIL] 3D ray-plane HMI control hit-test failed.\n";
            return 8;
        }
    }
    StandaloneRasterizer.TeardownRasterizer();

    // -----------------------------------------------------------------------------------------------------------------
    // 2. Full 3D AutoSpace Cockpit Integration + Reversed-Z Hardware Depth Occlusion Across All 3 Displays
    // -----------------------------------------------------------------------------------------------------------------
    auto& Lobby = Session.AccessLobbyLifecycle();

    VulkanWorldRenderSequence WorldRenderer {};
    if (!WorldRenderer.InitializeSequence(VulkanDevice, ShaderDir))
    {
        std::cerr << "[FAIL] VulkanWorldRenderSequence init failed.\n";
        return 10;
    }

    AutoSpace::VehicleCockpitInstrumentation CockpitUi {};
    if (!CockpitUi.InitializeGpuInstrumentation(&VulkanDevice, RepoRoot, ShaderDir))
    {
        std::cerr << "[FAIL] VehicleCockpitInstrumentation init failed.\n";
        return 11;
    }

    auto& Scene = Lobby.AccessWorldScene();
    Lobby.TickSimulation(1.0 / 60.0);
    Frontier::Mathematics::Axis3D HeroPos {};
    float HeroYawDeg = 0.0f;
    Lobby.QueryHeroVehicleWorldPose(HeroPos, HeroYawDeg);
    std::cout << "[COCKPIT SCENE] Surfaces=" << Lobby.InspectTelemetry().SurfaceInstanceCount
              << " HeroPos=(" << HeroPos.X << "," << HeroPos.Y << "," << HeroPos.Z << ")"
              << " Yaw=" << HeroYawDeg << "\n";

    // Mount soft interior roof fill light so sculpted steering wheel, carbon dash & console bezels read clearly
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

    const bool HardwareGpu = (std::string_view(VulkanDevice.QueryAdapterName()).find("SwiftShader") == std::string_view::npos);
    const uint32_t RenderW = HardwareGpu ? 1280u : 640u;
    const uint32_t RenderH = HardwareGpu ? 720u  : 360u;

    WorldRenderConfiguration WorldCfg {};
    WorldCfg.Engine                = WorldRenderEngine::OpenPbrDirect;
    WorldCfg.ShadowAlgorithm       = HardwareGpu ? SolarShadowAlgorithm::WideTreeRayQuery : SolarShadowAlgorithm::ContactPcss;
    WorldCfg.ReflectionSource      = SpecularReflectionSource::WideTreeRaytrace;
    WorldCfg.LightingMode          = UnifiedLightingMode::ExactReference;
    WorldCfg.AutoBakeStaticClipmap = false;
    WorldCfg.ReflectionsEnabled    = HardwareGpu;
    WorldCfg.RaytracingEnabled     = HardwareGpu;
    WorldCfg.ExposureGain          = 1.12f;

    uint32_t ShotCycleIndex = 0u;
    const auto RenderCockpitShot = [&](
        const PerspectiveCameraBasis&             Cam,
        const VehicleTelemetryReading&            ShotTel,
        const VehicleUiInteractionConfiguration&  ShotUi,
        const char*                               Filename) -> bool
    {
        for (uint32_t Warm = 0u; Warm < 6u; ++Warm)
        {
            CockpitUi.AdvanceAndConstructQuads(0.033f, ShotTel, ShotUi, HeroPos, HeroYawDeg, true, false);
        }

        VkImageView WorldView = VK_NULL_HANDLE;
        uint32_t OutW = 0u, OutH = 0u;
        if (!WorldRenderer.RenderWorldViewportToGpuImage(WorldCfg, ShotCycleIndex++, Cam, Scene, WorldView, OutW, OutH) ||
            WorldView == VK_NULL_HANDLE)
        {
            std::cerr << "[FAIL] RenderWorldViewportToGpuImage failed for " << Filename << "\n";
            return false;
        }

        InstrumentViewportResult UiRes {};
        if (!CockpitUi.RasterizeOntoViewport(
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
        if (!CockpitUi.ReadbackLatestTargetRgba8(Pixels, CapW, CapH))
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

    // Shot 1: Driver Cockpit View (Windshield HUD + Twin-Dial GT Cluster + HMI Tablet)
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

        VehicleTelemetryReading ShotTel = Tel;
        ShotTel.SpeedKph              = 186.0f;
        ShotTel.EngineRpm             = 6680.0f;
        ShotTel.ActiveGear            = 4;
        ShotTel.AutomaticTransmission = true;
        ShotTel.ThrottleNormalized    = 0.84f;
        ShotTel.BrakeNormalized       = 0.0f;
        ShotTel.NavigationDistanceM   = 180.0f;
        ShotTel.NavigationTurnDegrees = 32.0f;

        VehicleUiInteractionConfiguration ShotUi {};
        ShotUi.ActiveClusterTheme   = ClusterVisualTheme::TwinDialGt;
        ShotUi.ActiveHmiPage        = HmiPageOrdinal::DriveDynamics;
        ShotUi.WindshieldHudEnabled = true;

        if (!RenderCockpitShot(DriverCam, ShotTel, ShotUi, "Cockpit_Driver_HUD_TwinDial_HMI.png"))
        {
            return 12;
        }
    }

    // Shot 2: Cluster & HUD Focus with GT3 Linear Shift Ribbon at Redline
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

        VehicleTelemetryReading ShotTel = Tel;
        ShotTel.SpeedKph              = 228.0f;
        ShotTel.EngineRpm             = 7380.0f;
        ShotTel.ActiveGear            = 5;
        ShotTel.AutomaticTransmission = false;
        ShotTel.ThrottleNormalized    = 0.96f;
        ShotTel.AbsIntervening        = true;
        ShotTel.TractionAssistEnabled = false;

        VehicleUiInteractionConfiguration ShotUi {};
        ShotUi.ActiveClusterTheme   = ClusterVisualTheme::MotorsportRibbon;
        ShotUi.WindshieldHudEnabled = true;

        if (!RenderCockpitShot(ClusterCam, ShotTel, ShotUi, "Cockpit_Cluster_GT3_Ribbon_HUD.png"))
        {
            return 13;
        }
    }

    // Shot 3: Interactive Center-Console HMI Tablet Focus (Tactical Vector Scope + Controls)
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

        VehicleTelemetryReading ShotTel = Tel;
        ShotTel.SpeedKph              = 142.0f;
        ShotTel.EngineRpm             = 5420.0f;
        ShotTel.ActiveGear            = 3;
        ShotTel.SteeringNormalized    = 0.48f;
        ShotTel.WheelSlipNormalized   = { 0.12f, 0.16f, 0.64f, 0.68f };

        VehicleUiInteractionConfiguration ShotUi {};
        ShotUi.ActiveClusterTheme     = ClusterVisualTheme::TwinDialGt;
        ShotUi.ActiveHmiPage          = HmiPageOrdinal::DriveDynamics;
        ShotUi.HoveredControl         = HmiControlOrdinal::ToggleWindshieldHud;
        ShotUi.LastActivatedControl   = HmiControlOrdinal::SelectTabDynamics;
        ShotUi.ActivationPulseSeconds = 0.20f;

        if (!RenderCockpitShot(HmiCam, ShotTel, ShotUi, "Cockpit_HMI_Tablet_Interactive_Focus.png"))
        {
            return 14;
        }
    }

    CockpitUi.TeardownGpuInstrumentation();
    WorldRenderer.TeardownSequence();
    VulkanDevice.TeardownInterchange();
    Session.Finalize();

    std::cout << "[PASS] VehicleInstrumentRasterizationValidation succeeded.\n";
    return 0;
}
