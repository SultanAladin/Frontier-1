/*============================================================================================================================================
                                                  SOLIDARCMODULARPROPSVALIDATION.CPP
============================================================================================================================================*/
// 🧩 Validation exhibit authoring all 14 modular SolidArc props, verifying conditional controls & colour channels, and rendering GPU proofs

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Codecs/SolidArcContainerCodec.h"
#include "Engine/GeometricRaster/VulkanInterchange.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SketcherDocumentCodec.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SketcherMatcap.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SketcherScene.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcModularComponent.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcPropLibrary.h"
#include "Engine/Workspaces/ParametricSketcher/Viewport/SketcherPortableImage.h"
#include "Engine/Workspaces/ParametricSketcher/Viewport/SketcherRasterization.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <string>
#include <vector>

namespace
{

using namespace Frontier;
using namespace Frontier::Codecs;
using namespace Frontier::GeometrySpace::Parametric;
using namespace Frontier::Workspaces::Sketcher;

bool VerifyCondition(bool Condition, const char* Label)
{
    if (!Condition)
    {
        std::fprintf(stderr, "[SolidArcModularPropsValidation] FAILED: %s\n", Label);
        return false;
    }
    return true;
}

void ComputeSceneBounds(
    const SketcherScene&   Scene,
    std::array<double, 3>& OutLow,
    std::array<double, 3>& OutHigh) noexcept
{
    if (Scene.Corners.empty())
    {
        OutLow  = { -0.5, -0.5, -0.5 };
        OutHigh = { +0.5, +0.5, +0.5 };
        return;
    }
    OutLow  = { +1.0e30, +1.0e30, +1.0e30 };
    OutHigh = { -1.0e30, -1.0e30, -1.0e30 };
    for (const SketcherSceneCorner& Corner : Scene.Corners)
    {
        for (std::size_t Axis = 0u; Axis < 3u; ++Axis)
        {
            const double Coord = static_cast<double>(Corner.Position[Axis]);
            OutLow[Axis]       = std::min(OutLow[Axis], Coord);
            OutHigh[Axis]      = std::max(OutHigh[Axis], Coord);
        }
    }
}

bool RenderModularDocumentView(
    GeometricRaster::VulkanInterchange& Device,
    SketcherRasterization&              Raster,
    const SketcherDocument&             Document,
    const SketcherScene&                Scene,
    double                              AzimuthRadians,
    double                              ElevationRadians,
    double                              DistanceScale,
    uint32_t                            WidthPx,
    uint32_t                            HeightPx,
    std::vector<uint32_t>&              OutPixels,
    uint32_t&                           OutForegroundTexels)
{
    // Synthesize MatCap library including all active ModularColourChannels for authentic channel shading!
    const SketcherMatcapLibrary Matcaps = AssembleSketcherMatcaps(Document.Appearance, &Document.ModularComponent);
    Raster.UploadMatcaps(Matcaps.Pictures);

    std::array<double, 3> Low {};
    std::array<double, 3> High {};
    ComputeSceneBounds(Scene, Low, High);

    OrbitCamera Cam {};
    Cam.Azimuth     = AzimuthRadians;
    Cam.Elevation   = ElevationRadians;
    Cam.FieldOfView = 0.62;
    FitOrbitCamera(Cam, Low, High);
    Cam.Distance *= DistanceScale;

    const OrbitCameraBasis Basis = FrameOrbitCamera(Cam, static_cast<double>(WidthPx), static_cast<double>(HeightPx));

    Raster.Resize(WidthPx, HeightPx);
    Raster.UploadScene(Scene);

    const std::vector<uint32_t> FaceLayers = ComposeSketcherMatcapLayers(Scene, Document.Appearance, Matcaps, &Document.ModularComponent);
    const std::vector<uint32_t> EdgeStates(Scene.Edges.size(), 0u);
    Raster.AssignStates(FaceLayers, EdgeStates);

    SketcherViewportStyle Style {};
    Style.GridEnabled     = true;
    Style.EdgesEnabled    = true;
    Style.SurfacesEnabled = true;
    Style.EdgeStroke      = 1.40f;

    VkCommandBuffer Cmd = Device.BeginSingleTimeCommands();
    Raster.Record(Cmd, Basis, Style, true, static_cast<int>(WidthPx / 2u), static_cast<int>(HeightPx / 2u));
    vkEndCommandBuffer(Cmd);

    const uint64_t Tick = Device.DispatchCommandBufferAsync(Cmd);
    if (!Device.AwaitTimelineTick(Tick))
    {
        Device.FreeCommandBuffer(Cmd);
        return false;
    }
    Device.FreeCommandBuffer(Cmd);

    const uint32_t* ColourPtr   = Raster.ReadbackColour();
    const uint32_t* IdentityPtr = Raster.ReadbackIdentity();
    if (ColourPtr == nullptr || IdentityPtr == nullptr)
    {
        return false;
    }

    const std::size_t TotalPx = static_cast<std::size_t>(WidthPx) * static_cast<std::size_t>(HeightPx);
    OutPixels.assign(ColourPtr, ColourPtr + TotalPx);

    OutForegroundTexels = 0u;
    for (std::size_t Idx = 0u; Idx < TotalPx; ++Idx)
    {
        if (IdentityPtr[Idx] != 0u)
        {
            ++OutForegroundTexels;
        }
    }
    return true;
}

bool WriteRgba32ToPngFile(
    const std::filesystem::path& OutputPath,
    uint32_t                     WidthPx,
    uint32_t                     HeightPx,
    const std::vector<uint32_t>& Pixels)
{
    if (!WriteSketcherPng(OutputPath.string(), WidthPx, HeightPx, Pixels.data()))
    {
        std::fprintf(stderr, "PNG write failed for %s\n", OutputPath.string().c_str());
        return false;
    }
    return true;
}

bool ReadFileBytes(const std::filesystem::path& InputPath, std::vector<uint8_t>& OutBytes)
{
    std::ifstream In(InputPath, std::ios::binary | std::ios::ate);
    if (!In)
    {
        return false;
    }
    const std::streamsize Size = In.tellg();
    if (Size <= 0)
    {
        return false;
    }
    OutBytes.resize(static_cast<std::size_t>(Size));
    In.seekg(0, std::ios::beg);
    return static_cast<bool>(In.read(reinterpret_cast<char*>(OutBytes.data()), Size));
}

bool ValidateCustomModularComponentRoundtrip(const std::filesystem::path& TempPath)
{
    SketcherDocument CustomDoc = CreateSketcherDocument("CustomModularBracket");

    SketcherConstructRequest BaseReq {};
    BaseReq.Kind        = SketcherConstructCategory::Block;
    BaseReq.Combination = FeatureCombination::New;
    BaseReq.Position    = { -0.40, -0.30, 0.0 };
    BaseReq.Width       = 0.80;
    BaseReq.Depth       = 0.60;
    BaseReq.Height      = 0.12;
    const auto BaseOut  = ConstructSketcherPrimitive(CustomDoc, BaseReq);
    if (!VerifyCondition(BaseOut.AcceptedCondition, "Custom modular base block builds"))
    {
        return false;
    }
    const std::string BaseKey = CustomDoc.Summary.Bodies.back().Key;

    SketcherConstructRequest BossReq {};
    BossReq.Kind        = SketcherConstructCategory::Cylinder;
    BossReq.Combination = FeatureCombination::Separate;
    BossReq.Position    = { 0.0, 0.0, 0.12 };
    BossReq.Radius      = 0.16;
    BossReq.Height      = 0.35;
    const auto BossOut  = ConstructSketcherPrimitive(CustomDoc, BossReq);
    if (!VerifyCondition(BossOut.AcceptedCondition, "Custom modular boss cylinder builds"))
    {
        return false;
    }
    const std::string BossKey = CustomDoc.Summary.Bodies.back().Key;

    if (!VerifyCondition(EnableModularComponentOnDocument(CustomDoc, "Custom Modular Bracket", "Custom").AcceptedCondition,
                         "EnableModularComponentOnDocument accepts"))
    {
        return false;
    }

    // Add a Toggle control that hides/shows the boss body AND gates a conditional scalar control
    ModularControlDefinition BossToggle {};
    BossToggle.Name               = "BossEnabled";
    BossToggle.Caption            = "Include Mounting Boss";
    BossToggle.GroupCaption       = "Boss";
    BossToggle.Category           = ModularControlCategory::Toggle;
    BossToggle.ToggleEnabled      = true;
    BossToggle.DefaultToggle      = true;
    BossToggle.ControlledBodyKeys = { BossKey };
    if (!VerifyCondition(AddModularControlToDocument(CustomDoc, BossToggle).AcceptedCondition, "Add BossEnabled toggle"))
    {
        return false;
    }

    ModularControlDefinition BossHeightCtrl {};
    BossHeightCtrl.Name                     = "BossHeight";
    BossHeightCtrl.Caption                  = "Boss Height";
    BossHeightCtrl.GroupCaption             = "Boss";
    BossHeightCtrl.UnitSuffix               = "m";
    BossHeightCtrl.Category                 = ModularControlCategory::Scalar;
    BossHeightCtrl.ScalarReading            = 0.35;
    BossHeightCtrl.DefaultScalar            = 0.35;
    BossHeightCtrl.MinimumLimit             = 0.10;
    BossHeightCtrl.MaximumLimit             = 1.20;
    BossHeightCtrl.VisibilityControl        = "BossEnabled";
    BossHeightCtrl.VisibilityRequiredToggle = true;
    if (!VerifyCondition(AddModularControlToDocument(CustomDoc, BossHeightCtrl).AcceptedCondition, "Add conditional BossHeight control"))
    {
        return false;
    }

    ModularColourChannel AccentChannel {};
    AccentChannel.ChannelName              = "BossAccent";
    AccentChannel.Caption                  = "Boss Finish";
    AccentChannel.DefaultSrgb              = { 0.88f, 0.42f, 0.14f };
    AccentChannel.CurrentSrgb              = { 0.88f, 0.42f, 0.14f };
    AccentChannel.Metallic                 = 0.70f;
    AccentChannel.Roughness                = 0.25f;
    AccentChannel.MatcapName               = "TurnedBrass";
    AccentChannel.VisibilityControl        = "BossEnabled";
    AccentChannel.VisibilityRequiredToggle = true;
    if (!VerifyCondition(AddModularColourChannelToDocument(CustomDoc, AccentChannel).AcceptedCondition, "Add conditional BossAccent channel"))
    {
        return false;
    }

    CustomDoc.Selection.Bodies = { BossKey };
    if (!VerifyCondition(AssignModularChannelToSelection(CustomDoc, "BossAccent").AcceptedCondition, "Assign BossAccent to Boss body"))
    {
        return false;
    }

    // Verify visibility toggles dynamically
    if (!VerifyCondition(
            QueryControlVisibleCondition(CustomDoc.ModularComponent, *FindModularControl(CustomDoc.ModularComponent, "BossHeight")),
            "BossHeight visible when BossEnabled == true"))
    {
        return false;
    }

    if (!VerifyCondition(ApplyModularControlToggle(CustomDoc, "BossEnabled", false).AcceptedCondition, "Toggle BossEnabled -> false"))
    {
        return false;
    }
    if (!VerifyCondition(
            !QueryControlVisibleCondition(CustomDoc.ModularComponent, *FindModularControl(CustomDoc.ModularComponent, "BossHeight")) &&
            !QueryColourChannelVisibleCondition(CustomDoc.ModularComponent, *FindModularColourChannel(CustomDoc.ModularComponent, "BossAccent")) &&
            CustomDoc.Appearance.HiddenBodies.contains(BossKey),
            "BossHeight & BossAccent hidden and BossKey hidden when BossEnabled == false"))
    {
        return false;
    }

    if (!VerifyCondition(ApplyModularControlToggle(CustomDoc, "BossEnabled", true).AcceptedCondition, "Toggle BossEnabled -> true"))
    {
        return false;
    }
    if (!VerifyCondition(!CustomDoc.Appearance.HiddenBodies.contains(BossKey), "BossKey visible again when BossEnabled == true"))
    {
        return false;
    }

    // Save as unified .solidarc & verify lossless roundtrip through BOTH SolidArcContainerDecoder AND LoadSketcherDocumentFile
    SolidArcCompileSettings CompileSettings {};
    CompileSettings.AuditSampleCount         = 0u;
    CompileSettings.BakeSurfaceDistanceField = false;
    std::string Diag {};
    if (!VerifyCondition(
            SolidArcContainerEncoder::EncodeDocumentToFile(CustomDoc, TempPath, CompileSettings, {}, nullptr, Diag),
            "Encode custom modular component to .solidarc"))
    {
        std::fprintf(stderr, "Custom encode diagnostic: %s\n", Diag.c_str());
        return false;
    }

    SolidArcRuntimeDocument Runtime {};
    if (!VerifyCondition(
            SolidArcContainerDecoder::DecodeFromFile(TempPath, Runtime, Diag) &&
            Runtime.ModularComponentPresent &&
            Runtime.ModularComponent.ActiveCondition &&
            Runtime.ModularComponent.Controls.size() == CustomDoc.ModularComponent.Controls.size() &&
            Runtime.ModularComponent.ColourChannels.size() == CustomDoc.ModularComponent.ColourChannels.size() &&
            Runtime.ModularComponent.BodyChannelAssignments.at(BossKey) == "BossAccent",
            "Custom modular component decodes losslessly from .solidarc"))
    {
        return false;
    }

    const SketcherDocumentFile LoadedFile = LoadSketcherDocumentFile(TempPath.string());
    if (!VerifyCondition(
            LoadedFile.Refusal.empty() &&
            LoadedFile.ModularComponent.ActiveCondition &&
            FindModularControl(LoadedFile.ModularComponent, "BossHeight")->VisibilityControl == "BossEnabled",
            "LoadSketcherDocumentFile preserves custom modular component visibility rules"))
    {
        return false;
    }

    std::error_code RmErr {};
    std::filesystem::remove(TempPath, RmErr);
    std::printf("[CustomModular] PASSED: custom controls + conditional toggle visibility + colour channels roundtripped via .solidarc\n");
    return true;
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                      ENTRY POINT
//------------------------------------------------------------------------------------------------------------------------

int main()
{
    RegisterAllSolidArcPropGenerators();

    const std::filesystem::path RepoRoot     = FRONTIER_REPO_ROOT_DIR;
    const std::filesystem::path ShaderDir    = FRONTIER_COMPILED_SHADER_DIR;
    const std::filesystem::path ContainerDir = RepoRoot / "Content/SolidArc/Props";
    const std::filesystem::path ImageDir     = RepoRoot / "Exhibits/Images/SolidArcModularProps";

    std::filesystem::create_directories(ContainerDir);
    std::filesystem::create_directories(ImageDir);

    // 1. Validate custom user-authored modular component roundtrip first
    if (!ValidateCustomModularComponentRoundtrip(ContainerDir / "_TempCustomModularCheck.solidarc"))
    {
        return 1;
    }

    GeometricRaster::VulkanInterchange Device {};
    std::string VulkanDiag {};
    if (!Device.InitializeInterchange(RepoRoot, &VulkanDiag))
    {
        std::fprintf(stderr, "[SolidArcModularPropsValidation] FAILED Vulkan init: %s\n", VulkanDiag.c_str());
        return 1;
    }

    SketcherRasterization Raster {};
    std::string RasterRefusal {};
    if (!VerifyCondition(Raster.Create(Device, ShaderDir, RasterRefusal), "Initialize SketcherRasterization SPIR-V pipelines"))
    {
        std::fprintf(stderr, "Raster refusal: %s\n", RasterRefusal.c_str());
        return 1;
    }

    // 2. Build, audit, save .solidarc, and render all 14 Modular SolidArc Props
    constexpr uint32_t TileW  = 480u;
    constexpr uint32_t TileH  = 320u;
    constexpr uint32_t SheetCols = 4u;
    constexpr uint32_t SheetRows = 4u;
    constexpr uint32_t SheetW = TileW * SheetCols;
    constexpr uint32_t SheetH = TileH * SheetRows;
    std::vector<uint32_t> ContactSheetPixels(static_cast<std::size_t>(SheetW) * static_cast<std::size_t>(SheetH), 0xFF181A1Eu);

    const auto& Descriptors = QuerySolidArcPropDescriptors();
    uint32_t ValidatedCount = 0u;

    for (std::size_t Index = 0u; Index < Descriptors.size(); ++Index)
    {
        const SolidArcPropDescriptor& Desc = Descriptors[Index];
        std::string BuildDiag {};
        SketcherDocument Document = ConstructSolidArcPropDocument(Desc.Ordinal, BuildDiag);
        if (!BuildDiag.empty())
        {
            std::fprintf(stderr, "[%s] Build failure: %s\n", std::string(Desc.Identifier).c_str(), BuildDiag.c_str());
            return 1;
        }
        if (!VerifyCondition(
                Document.Summary.PresentCondition &&
                Document.Summary.SoundCondition &&
                Document.ModularComponent.ActiveCondition &&
                !Document.ModularComponent.Controls.empty() &&
                !Document.ModularComponent.ColourChannels.empty(),
                "Manifold B-rep SoundCondition + active ModularComponent"))
        {
            return 1;
        }

        // Verify deterministic TOML roundtrip including [ModularComponent]
        const std::string          EncodedToml = EncodeSketcherDocument(Document);
        const SketcherDocumentFile Parsed      = DecodeSketcherDocument(EncodedToml);
        if (!VerifyCondition(
                Parsed.Refusal.empty() &&
                Parsed.Tree.Steps.size() == Document.Tree.Steps.size() &&
                Parsed.ModularComponent.ActiveCondition &&
                Parsed.ModularComponent.Controls.size() == Document.ModularComponent.Controls.size() &&
                Parsed.ModularComponent.ColourChannels.size() == Document.ModularComponent.ColourChannels.size(),
                "Modular TOML FeatureTree + Controls + ColourChannels roundtrip cleanly"))
        {
            std::fprintf(stderr, "[%s] TOML parse refusal: %s\n", std::string(Desc.Identifier).c_str(), Parsed.Refusal.c_str());
            return 1;
        }

        const SketcherScene Scene = BuildSketcherScene(Document);
        if (!VerifyCondition(!Scene.Corners.empty() && !Scene.Faces.empty() && !Scene.Edges.empty(),
                             "BuildSketcherScene produces non-empty faces and curves"))
        {
            return 1;
        }

        // Render 480x320 GPU MatCap preview (using Colour Channel MatCaps!) for ContactSheet & embedded thumbnail
        std::vector<uint32_t> TilePixels {};
        uint32_t TileHits = 0u;
        if (!VerifyCondition(
                RenderModularDocumentView(
                    Device,
                    Raster,
                    Document,
                    Scene,
                    Desc.OrbitYawRadians,
                    Desc.OrbitPitchRadians,
                    0.94,
                    TileW,
                    TileH,
                    TilePixels,
                    TileHits) && TileHits > 400u,
                "Render GPU Colour-Channel MatCap preview tile"))
        {
            return 1;
        }

        const uint32_t TileCol = static_cast<uint32_t>(Index % SheetCols);
        const uint32_t TileRow = static_cast<uint32_t>(Index / SheetCols);
        for (uint32_t Row = 0u; Row < TileH; ++Row)
        {
            std::memcpy(
                &ContactSheetPixels[(static_cast<std::size_t>(TileRow * TileH + Row) * SheetW) + TileCol * TileW],
                &TilePixels[static_cast<std::size_t>(Row) * TileW],
                static_cast<std::size_t>(TileW) * sizeof(uint32_t));
        }

        // Write per-prop preview PNG and embed its bytes directly into the .solidarc container thumbnail
        const std::filesystem::path PropPreviewPath = ImageDir / (std::string(Desc.Identifier) + "_Preview.png");
        if (WriteRgba32ToPngFile(PropPreviewPath, TileW, TileH, TilePixels))
        {
            (void)ReadFileBytes(PropPreviewPath, Document.PreviewPngBytes);
        }

        // Render hero close-ups for primary props
        if (Desc.Ordinal == SolidArcPropOrdinal::ModularStaircase ||
            Desc.Ordinal == SolidArcPropOrdinal::FourPostCarLift ||
            Desc.Ordinal == SolidArcPropOrdinal::RollingToolChest ||
            Desc.Ordinal == SolidArcPropOrdinal::StudioWindFan ||
            Desc.Ordinal == SolidArcPropOrdinal::TetherWorkstation ||
            Desc.Ordinal == SolidArcPropOrdinal::PitWorkbench ||
            Desc.Ordinal == SolidArcPropOrdinal::MotorsportTireRack)
        {
            std::vector<uint32_t> HeroPixels {};
            uint32_t HeroHits = 0u;
            if (RenderModularDocumentView(Device, Raster, Document, Scene, Desc.OrbitYawRadians, Desc.OrbitPitchRadians, 0.92, 800u, 560u, HeroPixels, HeroHits))
            {
                (void)WriteRgba32ToPngFile(ImageDir / (std::string(Desc.Identifier) + "_Hero.png"), 800u, 560u, HeroPixels);
            }
        }

        // Encode compact unified .solidarc container to Content/SolidArc/Props/ (matching ProductionEquipment budget)
        SolidArcCompileSettings CompileSettings {};
        CompileSettings.TessellationSagRatio     = 1.8e-2;
        CompileSettings.TargetMacroGridBudget    = 96u;
        CompileSettings.AuditSampleCount         = 0u;
        CompileSettings.BakeSurfaceDistanceField = false;
        CompileSettings.BuildSpatialStructures   = false;
        CompileSettings.BakeVoxelVolume          = false;
        SolidArcFieldAuditMetrics AuditMetrics {};
        std::string               EncodeDiag {};
        const std::filesystem::path ContainerPath = ContainerDir / std::string(Desc.ContainerFilename);
        if (!VerifyCondition(
                SolidArcContainerEncoder::EncodeDocumentToFile(Document, ContainerPath, CompileSettings, {}, &AuditMetrics, EncodeDiag),
                "Encode modular prop to unified .solidarc container"))
        {
            std::fprintf(stderr, "[%s] Encode failure: %s\n", std::string(Desc.Identifier).c_str(), EncodeDiag.c_str());
            return 1;
        }

        // Verify binary decode roundtrip including ModularComponent
        SolidArcRuntimeDocument Decoded {};
        std::string             DecodeDiag {};
        if (!VerifyCondition(
                SolidArcContainerDecoder::DecodeFromFile(ContainerPath, Decoded, DecodeDiag) &&
                Decoded.GeometryPresent &&
                !Decoded.Geometry.Network.Faces.empty() &&
                Decoded.ModularComponentPresent &&
                Decoded.ModularComponent.ColourChannels.size() == Document.ModularComponent.ColourChannels.size(),
                "Decode unified modular .solidarc container"))
        {
            std::fprintf(stderr, "[%s] Decode failure: %s\n", std::string(Desc.Identifier).c_str(), DecodeDiag.c_str());
            return 1;
        }

        std::array<double, 3> SceneLow {};
        std::array<double, 3> SceneHigh {};
        ComputeSceneBounds(Scene, SceneLow, SceneHigh);

        const std::uintmax_t ContainerSizeBytes = std::filesystem::file_size(ContainerPath);
        std::printf(
            "[%02zu/14] %-20s | Ctrl=%2zu Ch=%zu | Bodies=%2zu Faces=%4d Tris=%5zu | Size=%6.1f KB | Ext=[%.2f x %.2f x %.2f]m\n",
            Index + 1u,
            std::string(Desc.Identifier).c_str(),
            Document.ModularComponent.Controls.size(),
            Document.ModularComponent.ColourChannels.size(),
            Document.Summary.Bodies.size(),
            Document.Summary.Faces,
            Decoded.Geometry.Network.Faces.size(),
            static_cast<double>(ContainerSizeBytes) / 1024.0,
            SceneHigh[0] - SceneLow[0],
            SceneHigh[1] - SceneLow[1],
            SceneHigh[2] - SceneLow[2]);
        ++ValidatedCount;
    }

    if (!VerifyCondition(WriteRgba32ToPngFile(ImageDir / "ModularPropsSuiteSheet.png", SheetW, SheetH, ContactSheetPixels),
                         "Write ModularPropsSuiteSheet.png"))
    {
        return 1;
    }

    // 3. Dedicated ModularStaircase 3-variant live parameterization + conditional railing + colour channel proof!
    {
        std::string BuildDiag {};
        // Variant A: Default Industrial Stair (15 steps, Railing ON, Safety Yellow)
        SketcherDocument StairA = ConstructSolidArcPropDocument(SolidArcPropOrdinal::ModularStaircase, BuildDiag);
        if (!VerifyCondition(BuildDiag.empty() && StairA.Summary.SoundCondition, "Stair Variant A builds sound"))
        {
            return 1;
        }
        const std::size_t BodiesWithRailing = StairA.Summary.Bodies.size();
        if (!VerifyCondition(
                QueryControlVisibleCondition(StairA.ModularComponent, *FindModularControl(StairA.ModularComponent, "RailingHeight")) &&
                QueryControlVisibleCondition(StairA.ModularComponent, *FindModularControl(StairA.ModularComponent, "HandrailRadius")) &&
                QueryColourChannelVisibleCondition(StairA.ModularComponent, *FindModularColourChannel(StairA.ModularComponent, "RailingFinish")),
                "Stair Variant A: Railing controls & RailingFinish channel visible when RailingEnabled == true"))
        {
            return 1;
        }

        // Variant B: Compact Stair with Railing OFF (8 steps, 0.90 m wide, RailingEnabled = false)
        SketcherDocument StairB = CloneSketcherDocument(StairA);
        if (!VerifyCondition(
                ApplyModularControlInteger(StairB, "StepCount", 8).AcceptedCondition &&
                ApplyModularControlScalar(StairB, "StepWidth", 0.90).AcceptedCondition &&
                ApplyModularControlScalar(StairB, "StepLength", 0.28).AcceptedCondition &&
                ApplyModularControlScalar(StairB, "StepThickness", 0.045).AcceptedCondition &&
                ApplyModularControlToggle(StairB, "RailingEnabled", false).AcceptedCondition &&
                StairB.Summary.SoundCondition,
                "Stair Variant B live modular rebuild without railing"))
        {
            return 1;
        }
        if (!VerifyCondition(
                !QueryControlVisibleCondition(StairB.ModularComponent, *FindModularControl(StairB.ModularComponent, "RailingHeight")) &&
                !QueryControlVisibleCondition(StairB.ModularComponent, *FindModularControl(StairB.ModularComponent, "HandrailRadius")) &&
                !QueryControlVisibleCondition(StairB.ModularComponent, *FindModularControl(StairB.ModularComponent, "MidRailEnabled")) &&
                !QueryColourChannelVisibleCondition(StairB.ModularComponent, *FindModularColourChannel(StairB.ModularComponent, "RailingFinish")) &&
                StairB.Summary.Bodies.size() < BodiesWithRailing,
                "Stair Variant B: Railing controls hidden & railing bodies omitted when RailingEnabled == false"))
        {
            return 1;
        }

        // Variant C: Wide Architectural Stair (12 steps, 2.00 m wide, Railing ON, Warm Oak + Charcoal + Brushed Brass + Crimson Nosing)
        SketcherDocument StairC = CloneSketcherDocument(StairA);
        if (!VerifyCondition(
                ApplyModularControlInteger(StairC, "StepCount", 12).AcceptedCondition &&
                ApplyModularControlScalar(StairC, "StepWidth", 2.00).AcceptedCondition &&
                ApplyModularControlScalar(StairC, "StepLength", 0.36).AcceptedCondition &&
                ApplyModularControlScalar(StairC, "StepThickness", 0.072).AcceptedCondition &&
                ApplyModularControlScalar(StairC, "RailingHeight", 1.12).AcceptedCondition &&
                ApplyModularColourChannel(StairC, "TreadFinish", { 0.65f, 0.43f, 0.24f }, 0.05f, 0.52f, 0.0f).AcceptedCondition &&
                ApplyModularColourChannel(StairC, "StringerFinish", { 0.14f, 0.15f, 0.18f }, 0.72f, 0.34f, 0.0f).AcceptedCondition &&
                ApplyModularColourChannel(StairC, "RailingFinish", { 0.84f, 0.68f, 0.24f }, 0.90f, 0.18f, 0.0f).AcceptedCondition &&
                ApplyModularColourChannel(StairC, "NosingFinish", { 0.78f, 0.14f, 0.14f }, 0.22f, 0.28f, 0.0f).AcceptedCondition &&
                StairC.Summary.SoundCondition,
                "Stair Variant C wide architectural custom colour channels"))
        {
            return 1;
        }

        // Render 3-panel side-by-side proof strip (3 x 560x420 = 1680x420)
        constexpr uint32_t PanelW = 560u;
        constexpr uint32_t PanelH = 420u;
        std::vector<uint32_t> StripPixels(static_cast<std::size_t>(PanelW * 3u) * static_cast<std::size_t>(PanelH), 0xFF181A1Eu);
        const std::array<const SketcherDocument*, 3> Variants { &StairA, &StairB, &StairC };
        for (std::size_t V = 0u; V < 3u; ++V)
        {
            const SketcherScene VarScene = BuildSketcherScene(*Variants[V]);
            std::vector<uint32_t> PanelPixels {};
            uint32_t Hits = 0u;
            if (!VerifyCondition(
                    RenderModularDocumentView(Device, Raster, *Variants[V], VarScene, -0.55, 0.26, 0.94, PanelW, PanelH, PanelPixels, Hits) && Hits > 400u,
                    "Render ModularStaircase variant panel"))
            {
                return 1;
            }
            for (uint32_t Row = 0u; Row < PanelH; ++Row)
            {
                std::memcpy(
                    &StripPixels[(static_cast<std::size_t>(Row) * (PanelW * 3u)) + V * PanelW],
                    &PanelPixels[static_cast<std::size_t>(Row) * PanelW],
                    static_cast<std::size_t>(PanelW) * sizeof(uint32_t));
            }
        }
        if (!VerifyCondition(WriteRgba32ToPngFile(ImageDir / "ModularStairVariantsProof.png", PanelW * 3u, PanelH, StripPixels),
                             "Write ModularStairVariantsProof.png"))
        {
            return 1;
        }
        std::printf("[ModularStairVariants] PASSED: Default (%zu bodies) vs NoRailing (%zu bodies) vs WideCustomColours (%zu bodies)\n",
                    StairA.Summary.Bodies.size(), StairB.Summary.Bodies.size(), StairC.Summary.Bodies.size());
    }

    Raster.Destroy();
    Device.TeardownInterchange();

    std::printf("[SolidArcModularPropsValidation] ALL %u / 14 MODULAR SOLIDARC PROPS PASSED!\n", ValidatedCount);
    return (ValidatedCount == static_cast<uint32_t>(SolidArcPropOrdinal::Count)) ? 0 : 1;
}
