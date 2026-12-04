/*============================================================================================================================================
                                                  SOLIDARCMODULARPROPSVALIDATION.CPP
============================================================================================================================================*/
// 🧩 End-to-end validation, .solidarc baking, conditional parameter testing & GPU MatCap contact sheets for all 12 modular props

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Codecs/SolidArcContainerCodec.h"
#include "Engine/GeometricRaster/VulkanInterchange.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SketcherDocumentCodec.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SketcherMatcap.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SketcherScene.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcModularComponent.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcModularProps.h"
#include "Engine/Workspaces/ParametricSketcher/Viewport/SketcherPortableImage.h"
#include "Engine/Workspaces/ParametricSketcher/Viewport/SketcherRasterization.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <filesystem>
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

bool RenderDocumentViewToBuffer(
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
    const SketcherMatcapLibrary Matcaps = AssembleSketcherMatcaps(Document.Appearance);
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

    const std::vector<uint32_t> FaceLayers = ComposeSketcherMatcapLayers(Scene, Document.Appearance, Matcaps);
    const std::vector<uint32_t> EdgeStates(Scene.Edges.size(), 0u);
    Raster.AssignStates(FaceLayers, EdgeStates);

    SketcherViewportStyle Style {};
    Style.GridEnabled     = true;
    Style.EdgesEnabled    = true;
    Style.SurfacesEnabled = true;
    Style.EdgeStroke      = 1.35f;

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

void BlitTile(
    std::vector<uint32_t>&       Canvas,
    uint32_t                     CanvasW,
    uint32_t                     CanvasH,
    const std::vector<uint32_t>& Tile,
    uint32_t                     TileW,
    uint32_t                     TileH,
    uint32_t                     DestX,
    uint32_t                     DestY) noexcept
{
    for (uint32_t Y = 0u; Y < TileH; ++Y)
    {
        if (DestY + Y >= CanvasH) break;
        for (uint32_t X = 0u; X < TileW; ++X)
        {
            if (DestX + X >= CanvasW) break;
            Canvas[static_cast<std::size_t>(DestY + Y) * CanvasW + (DestX + X)] =
                Tile[static_cast<std::size_t>(Y) * TileW + X];
        }
    }
}

bool WriteRgba32Png(
    const std::filesystem::path& OutPath,
    uint32_t                     Width,
    uint32_t                     Height,
    const std::vector<uint32_t>& Pixels)
{
    std::error_code Ec {};
    std::filesystem::create_directories(OutPath.parent_path(), Ec);
    return WriteSketcherPng(OutPath.string(), Width, Height, Pixels.data());
}

} // namespace

int main()
{
    bool AllPassed = true;
    RegisterBuiltInModularPropBuilders();

    const std::filesystem::path RepoRoot     { FRONTIER_REPO_ROOT_DIR };
    const std::filesystem::path ShaderDir    { FRONTIER_COMPILED_SHADER_DIR };
    const std::filesystem::path SolidArcRoot = RepoRoot / "Content" / "SolidArc";
    const std::filesystem::path ImagesDir    = RepoRoot / "Exhibits" / "Images";

    // Initialize headless Vulkan rasterizer (SwiftShader or hardware GPU) for contact sheet generation
    GeometricRaster::VulkanInterchange Device {};
    std::string VulkanDiag {};
    const bool VulkanAvailable = Device.InitializeInterchange(RepoRoot, &VulkanDiag);
    SketcherRasterization Raster {};
    std::string RasterRefusal {};
    const bool RasterReady = VulkanAvailable && Raster.Create(Device, ShaderDir, RasterRefusal);
    if (!RasterReady)
    {
        std::fprintf(stderr, "[SolidArcModularPropsValidation] WARNING: Vulkan raster unavailable (%s %s); skipping GPU renders.\n",
                     VulkanDiag.c_str(), RasterRefusal.c_str());
    }

    // --------------------------------------------------------------------------------------------------------------------
    // 1. Author, manifold-audit, save .solidarc, roundtrip-decode & render ALL 12 modular props/components
    // --------------------------------------------------------------------------------------------------------------------
    constexpr uint32_t TileW   = 480u;
    constexpr uint32_t TileH   = 360u;
    constexpr uint32_t Cols    = 4u;
    constexpr uint32_t Rows    = 3u;
    constexpr uint32_t SheetW  = TileW * Cols;
    constexpr uint32_t SheetH  = TileH * Rows;
    std::vector<uint32_t> SuiteCanvas(static_cast<std::size_t>(SheetW) * SheetH, 0xFF1E1E22u);

    const auto& Descriptors = QueryModularPropDescriptors();
    std::printf("\n=== SolidArc Modular Props & Components Validation (12 Assets) ===\n");
    for (std::size_t Idx = 0u; Idx < Descriptors.size(); ++Idx)
    {
        const ModularPropDescriptor& Desc = Descriptors[Idx];
        std::string FailureDiag {};
        SketcherDocument Doc = ConstructModularPropDocument(Desc.Ordinal, FailureDiag);

        if (!VerifyCondition(FailureDiag.empty(), Desc.Identifier.data()))
        {
            std::fprintf(stderr, "   Builder failure: %s\n", FailureDiag.c_str());
            AllPassed = false;
            continue;
        }
        AllPassed &= VerifyCondition(Doc.ModularComponent.ActiveCondition, "ModularComponent active");
        AllPassed &= VerifyCondition(!Doc.ModularComponent.Controls.empty(), "Controls populated");
        AllPassed &= VerifyCondition(!Doc.ModularComponent.ColourChannels.empty(), "ColourChannels populated");
        AllPassed &= VerifyCondition(!Doc.Summary.Bodies.empty(), "Non-empty B-rep bodies");

        // Verify colour channels bound into Appearance.ColourChannelFinishes
        AllPassed &= VerifyCondition(
            Doc.Appearance.ColourChannelFinishes.size() == Doc.ModularComponent.ColourChannels.size(),
            "ColourChannelFinishes synchronized");

        const SketcherScene Scene = BuildSketcherScene(Doc, 2.0e-3, false);
        const std::size_t TriCount = Scene.Corners.size() / 3u;
        AllPassed &= VerifyCondition(TriCount > 24u, "Valid tessellated triangle count");

        // Save unified Tier 2 .solidarc container into Content/SolidArc/{ModularComponents,Props}/
        const std::filesystem::path AssetPath = SolidArcRoot / std::string(Desc.RelativeContainerPath);
        std::string SaveDiag {};
        const bool Saved = SaveModularComponentDocument(Doc, AssetPath.string(), SaveDiag);
        if (!VerifyCondition(Saved, "SaveModularComponentDocument"))
        {
            std::fprintf(stderr, "   Save error: %s\n", SaveDiag.c_str());
            AllPassed = false;
            continue;
        }

        // Roundtrip decode via SketcherDocumentCodec AND SolidArcContainerDecoder
        const SketcherDocumentFile ReloadedToml = LoadSketcherDocumentFile(AssetPath.string());
        AllPassed &= VerifyCondition(ReloadedToml.Refusal.empty(), "LoadSketcherDocumentFile succeeded");
        AllPassed &= VerifyCondition(ReloadedToml.ModularComponent.ActiveCondition, "Decoded ModularComponent active");
        AllPassed &= VerifyCondition(
            ReloadedToml.ModularComponent.Controls.size() == Doc.ModularComponent.Controls.size(),
            "Decoded control count preserved");
        AllPassed &= VerifyCondition(
            ReloadedToml.ModularComponent.ColourChannels.size() == Doc.ModularComponent.ColourChannels.size(),
            "Decoded colour channel count preserved");
        AllPassed &= VerifyCondition(
            ReloadedToml.Appearance.ColourChannelFinishes.size() == Doc.Appearance.ColourChannelFinishes.size(),
            "Decoded ColourChannelFinishes preserved");

        SolidArcRuntimeDocument RuntimeDoc {};
        std::string DecodeDiag {};
        const bool DecodedRuntime = SolidArcContainerDecoder::DecodeFromFile(AssetPath, RuntimeDoc, DecodeDiag);
        AllPassed &= VerifyCondition(DecodedRuntime, "SolidArcContainerDecoder::DecodeFromFile");
        AllPassed &= VerifyCondition(RuntimeDoc.GeometryPresent && !RuntimeDoc.Geometry.Network.Faces.empty(), "Tier 2 B-rep mesh present");
        AllPassed &= VerifyCondition(RuntimeDoc.ModularComponent.ActiveCondition, "RuntimeDoc ModularComponent parsed");

        const auto FileBytes = std::filesystem::file_size(AssetPath);
        std::printf(
            "  [%02zu] %-22s | bodies=%2zu | tris=%5zu | ctrls=%2zu | channels=%zu | %6.1f KB | %s\n",
            Idx + 1u,
            Desc.Identifier.data(),
            Doc.Summary.Bodies.size(),
            TriCount,
            Doc.ModularComponent.Controls.size(),
            Doc.ModularComponent.ColourChannels.size(),
            double(FileBytes) / 1024.0,
            Desc.RelativeContainerPath.data());

        if (RasterReady)
        {
            std::vector<uint32_t> TilePx {};
            uint32_t Foreground = 0u;
            const bool Rendered = RenderDocumentViewToBuffer(
                Device,
                Raster,
                Doc,
                Scene,
                Desc.OrbitYawRadians,
                Desc.OrbitPitchRadians,
                0.96,
                TileW,
                TileH,
                TilePx,
                Foreground);
            AllPassed &= VerifyCondition(Rendered && Foreground > 200u, "GPU MatCap tile rendered");
            const uint32_t Col = static_cast<uint32_t>(Idx % Cols);
            const uint32_t Row = static_cast<uint32_t>(Idx / Cols);
            BlitTile(SuiteCanvas, SheetW, SheetH, TilePx, TileW, TileH, Col * TileW, Row * TileH);
        }
    }

    if (RasterReady)
    {
        const std::filesystem::path SuitePng = ImagesDir / "ModularPropsSuiteSheet.png";
        AllPassed &= VerifyCondition(WriteRgba32Png(SuitePng, SheetW, SheetH, SuiteCanvas), "Write ModularPropsSuiteSheet.png");
        std::printf("  Saved GPU suite contact sheet: %s\n", SuitePng.string().c_str());
    }

    // --------------------------------------------------------------------------------------------------------------------
    // 2. Modular Stair Dynamic Variants + Conditional Railing Visibility + Live Colour Channels Proof
    // --------------------------------------------------------------------------------------------------------------------
    std::printf("\n=== Modular Stair Parametric & Conditional Variants Proof ===\n");
    constexpr uint32_t VarTileW = 640u;
    constexpr uint32_t VarTileH = 480u;
    std::vector<uint32_t> StairSheet(static_cast<std::size_t>(VarTileW * 2u) * (VarTileH * 2u), 0xFF1E1E22u);

    auto VerifyVisibilityCount = [](const SolidArcModularComponent& Comp) -> std::size_t
    {
        std::size_t Count = 0u;
        for (const ModularControlSpecification& Ctrl : Comp.Controls)
        {
            if (QueryModularControlVisibleCondition(Comp, Ctrl))
            {
                ++Count;
            }
        }
        return Count;
    };

    // Variant A: Default stair (RailingEnabled = true -> all 15 controls visible)
    std::string DiagA {};
    SketcherDocument StairA = ConstructModularPropDocument(ModularPropOrdinal::ModularStair, DiagA);
    AllPassed &= VerifyCondition(DiagA.empty(), "Stair Variant A built");
    const std::size_t VisWithRailing = VerifyVisibilityCount(StairA.ModularComponent);
    AllPassed &= VerifyCondition(VisWithRailing == 15u, "All 15 stair controls visible when RailingEnabled=true");

    // Variant B: Floating open stair (RailingEnabled = false -> 5 dependent railing controls dynamically hidden!)
    SketcherDocument StairB = CloneSketcherDocument(StairA);
    AllPassed &= VerifyCondition(AssignModularToggleControl(StairB.ModularComponent, "RailingEnabled", false), "Disable RailingEnabled");
    AllPassed &= VerifyCondition(AssignModularIntegerControl(StairB.ModularComponent, "StepCount", 7), "Set StepCount=7");
    AllPassed &= VerifyCondition(AssignModularScalarControl(StairB.ModularComponent, "StepLength", 1.65), "Set StepLength=1.65");
    // Customize colour channels: Slate blue treads + Warm brass stringers
    for (auto& Ch : StairB.ModularComponent.ColourChannels)
    {
        if (Ch.Identifier == "TreadFinish")    { Ch.SrgbColour = { 0.24f, 0.36f, 0.48f, 1.0f }; Ch.RoughnessFactor = 0.32f; }
        if (Ch.Identifier == "StringerFinish") { Ch.SrgbColour = { 0.78f, 0.62f, 0.28f, 1.0f }; Ch.MetallicFactor = 0.88f; }
    }
    const std::size_t VisWithoutRailing = VerifyVisibilityCount(StairB.ModularComponent);
    AllPassed &= VerifyCondition(VisWithoutRailing == 10u, "5 railing controls dynamically hidden when RailingEnabled=false");
    std::string DiagB {};
    AllPassed &= VerifyCondition(RebuildModularComponentDocument(StairB, DiagB), "Rebuild Stair Variant B");
    AllPassed &= VerifyCondition(StairB.Summary.Bodies.size() < StairA.Summary.Bodies.size(), "Variant B removed railing bodies");

    // Variant C: Tall enclosed industrial flight (ClosedRisers = true, Left railing only, 14 steps, crimson treads)
    SketcherDocument StairC = CloneSketcherDocument(StairA);
    AllPassed &= VerifyCondition(AssignModularIntegerControl(StairC.ModularComponent, "StepCount", 14), "Set StepCount=14");
    AllPassed &= VerifyCondition(AssignModularScalarControl(StairC.ModularComponent, "StepWidth", 0.27), "Set StepWidth=0.27");
    AllPassed &= VerifyCondition(AssignModularToggleControl(StairC.ModularComponent, "ClosedRisersEnabled", true), "Enable ClosedRisers");
    AllPassed &= VerifyCondition(AssignModularChoiceControl(StairC.ModularComponent, "RailingSide", 0), "Set RailingSide=Left");
    for (auto& Ch : StairC.ModularComponent.ColourChannels)
    {
        if (Ch.Identifier == "TreadFinish")    { Ch.SrgbColour = { 0.72f, 0.16f, 0.18f, 1.0f }; Ch.RoughnessFactor = 0.26f; }
        if (Ch.Identifier == "StringerFinish") { Ch.SrgbColour = { 0.14f, 0.16f, 0.19f, 1.0f }; }
        if (Ch.Identifier == "RailingFinish")  { Ch.SrgbColour = { 0.92f, 0.74f, 0.18f, 1.0f }; Ch.MetallicFactor = 0.35f; }
    }
    std::string DiagC {};
    AllPassed &= VerifyCondition(RebuildModularComponentDocument(StairC, DiagC), "Rebuild Stair Variant C");

    // Verify saving & reloading customized Variant C preserves custom parameters + toggles + custom colour channels!
    const std::filesystem::path TempVariantPath = std::filesystem::temp_directory_path() / "ModularStairVariantC_Test.solidarc";
    std::string SaveVarDiag {};
    AllPassed &= VerifyCondition(SaveModularComponentDocument(StairC, TempVariantPath.string(), SaveVarDiag), "Save customized Stair Variant C");
    const SketcherDocumentFile LoadedVarC = LoadSketcherDocumentFile(TempVariantPath.string());
    AllPassed &= VerifyCondition(LoadedVarC.Refusal.empty(), "Reload customized Stair Variant C");
    AllPassed &= VerifyCondition(RetrieveModularIntegerReading(LoadedVarC.ModularComponent, "StepCount", 0) == 14, "Reloaded StepCount == 14");
    AllPassed &= VerifyCondition(RetrieveModularToggleEnabled(LoadedVarC.ModularComponent, "ClosedRisersEnabled", false), "Reloaded ClosedRisers == true");
    AllPassed &= VerifyCondition(RetrieveModularChoiceIndex(LoadedVarC.ModularComponent, "RailingSide", -1) == 0, "Reloaded RailingSide == Left");
    bool CustomRedPreserved = false;
    for (const auto& Ch : LoadedVarC.ModularComponent.ColourChannels)
    {
        if (Ch.Identifier == "TreadFinish" && std::fabs(Ch.SrgbColour[0] - 0.72f) < 0.01f)
        {
            CustomRedPreserved = true;
        }
    }
    AllPassed &= VerifyCondition(CustomRedPreserved, "Reloaded custom colour channel RGB preserved");
    std::error_code RmEc {};
    std::filesystem::remove(TempVariantPath, RmEc);

    // Variant D: Wide gallery stair (6 wide thick treads, emerald treads, satin gold handrails, no mid-rail)
    SketcherDocument StairD = CloneSketcherDocument(StairA);
    AllPassed &= VerifyCondition(AssignModularIntegerControl(StairD.ModularComponent, "StepCount", 6), "Set StepCount=6");
    AllPassed &= VerifyCondition(AssignModularScalarControl(StairD.ModularComponent, "StepLength", 2.20), "Set StepLength=2.20");
    AllPassed &= VerifyCondition(AssignModularScalarControl(StairD.ModularComponent, "StepThickness", 0.085), "Set StepThickness=0.085");
    AllPassed &= VerifyCondition(AssignModularToggleControl(StairD.ModularComponent, "MidRailEnabled", false), "Disable MidRailEnabled");
    for (auto& Ch : StairD.ModularComponent.ColourChannels)
    {
        if (Ch.Identifier == "TreadFinish")    { Ch.SrgbColour = { 0.16f, 0.44f, 0.34f, 1.0f }; Ch.RoughnessFactor = 0.24f; }
        if (Ch.Identifier == "RailingFinish")  { Ch.SrgbColour = { 0.88f, 0.72f, 0.36f, 1.0f }; Ch.MetallicFactor = 0.92f; }
    }
    std::string DiagD {};
    AllPassed &= VerifyCondition(RebuildModularComponentDocument(StairD, DiagD), "Rebuild Stair Variant D");

    std::printf("  Variant A (Default 10 steps, both rails):   bodies=%zu, visible controls=%zu\n", StairA.Summary.Bodies.size(), VisWithRailing);
    std::printf("  Variant B (Floating 7 steps, NO rail):      bodies=%zu, visible controls=%zu\n", StairB.Summary.Bodies.size(), VisWithoutRailing);
    std::printf("  Variant C (14 steps, closed risers, L rail):bodies=%zu\n", StairC.Summary.Bodies.size());
    std::printf("  Variant D (6 wide gallery steps, gold rail):bodies=%zu\n", StairD.Summary.Bodies.size());

    if (RasterReady)
    {
        const std::array<const SketcherDocument*, 4> Variants { &StairA, &StairB, &StairC, &StairD };
        for (std::size_t V = 0u; V < 4u; ++V)
        {
            const SketcherScene VarScene = BuildSketcherScene(*Variants[V], 2.0e-3, false);
            std::vector<uint32_t> TilePx {};
            uint32_t Fg = 0u;
            const bool Ok = RenderDocumentViewToBuffer(Device, Raster, *Variants[V], VarScene, -0.96, 0.36, 0.96, VarTileW, VarTileH, TilePx, Fg);
            AllPassed &= VerifyCondition(Ok && Fg > 300u, "Stair variant GPU tile rendered");
            BlitTile(StairSheet, VarTileW * 2u, VarTileH * 2u, TilePx, VarTileW, VarTileH, uint32_t(V % 2u) * VarTileW, uint32_t(V / 2u) * VarTileH);
        }
        const std::filesystem::path VariantsPng = ImagesDir / "ModularStairVariantsSheet.png";
        AllPassed &= VerifyCondition(WriteRgba32Png(VariantsPng, VarTileW * 2u, VarTileH * 2u, StairSheet), "Write ModularStairVariantsSheet.png");
        std::printf("  Saved stair variants contact sheet: %s\n", VariantsPng.string().c_str());
    }

    // --------------------------------------------------------------------------------------------------------------------
    // 3. Generic User-Authored Document Promotion Test ("SolidArc.ParameterBound")
    // --------------------------------------------------------------------------------------------------------------------
    SketcherDocument CustomDoc = CreateSketcherDocument("CustomBlockComponent");
    FeatureParameter SlabParam {};
    SlabParam.Name  = "SlabHeight";
    SlabParam.Value = 0.35;
    SlabParam.Low   = 0.05;
    SlabParam.High  = 2.00;
    CustomDoc.Tree.Parameters.push_back(SlabParam);

    SketcherDrawingRequest RectReq {};
    RectReq.Kind            = SketcherDrawingCategory::Rectangle;
    RectReq.PlaneCondition  = true;
    RectReq.Plane           = { { 0.0, 0.0, 0.0 }, { 1.0, 0.0, 0.0 }, { 0.0, 1.0, 0.0 }, { 0.0, 0.0, 1.0 } };
    RectReq.CentreCondition = true;
    RectReq.FillCondition   = true;
    RectReq.Points          = { { 0.0, 0.0 }, { 0.40, 0.25 } };
    AllPassed &= VerifyCondition(DrawSketcherSketch(CustomDoc, RectReq).AcceptedCondition, "Custom sketch created");
    AllPassed &= VerifyCondition(
        ExtrudeSketcherSketch(CustomDoc, CustomDoc.Tree.Steps.back().Label, 0.35, FeatureCombination::New, {}).AcceptedCondition,
        "Custom extrude created");

    PromoteDocumentToModularComponent(CustomDoc, "CustomBlock", "Custom Block", "UserCustom");
    AllPassed &= VerifyCondition(CustomDoc.ModularComponent.ActiveCondition, "Promoted document active");
    AllPassed &= VerifyCondition(CustomDoc.ModularComponent.BuilderIdentifier == "SolidArc.ParameterBound", "Promoted builder id");
    AllPassed &= VerifyCondition(!CustomDoc.ModularComponent.Controls.empty(), "Promoted parameter controls");
    AllPassed &= VerifyCondition(!CustomDoc.ModularComponent.ColourChannels.empty(), "Promoted colour channels");
    AllPassed &= VerifyCondition(AssignModularScalarControl(CustomDoc.ModularComponent, "SlabHeight", 0.70), "Mutated promoted parameter");
    std::string CustomDiag {};
    AllPassed &= VerifyCondition(RebuildModularComponentDocument(CustomDoc, CustomDiag), "Rebuilt promoted component");
    AllPassed &= VerifyCondition(std::fabs(CustomDoc.Tree.Parameters.front().Value - 0.70) < 1.0e-6, "Promoted parameter propagated to FeatureTree");

    if (RasterReady)
    {
        Raster.Destroy();
    }
    if (VulkanAvailable)
    {
        Device.TeardownInterchange();
    }

    std::printf("\n=== SolidArcModularPropsValidation: %s ===\n", AllPassed ? "PASSED" : "FAILED");
    return AllPassed ? 0 : 1;
}
