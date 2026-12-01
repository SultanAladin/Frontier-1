/*============================================================================================================================================
                                                              VIEWPORTPANEL.CPP
============================================================================================================================================*/
// 🧩 Workspace Viewport pane with Edit/Simulate/Play-Pause strip, Construct sheet, Split Viewport, Diagnostics, and Settings

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Components/Panes/ViewportPanel.h"
#include "Engine/Components/Controls/DropdownSelector.h"
#include "Engine/Components/Controls/ExclusiveSelector.h"
#include "Engine/Components/Controls/ExecutionModeStrip.h"
#include "Engine/Components/Diagnostics/DiagnosticsOverlay.h"
#include "Engine/Components/VectorIcons/VectorIconRepository.h"

#include <imgui.h>

#include <algorithm>
#include <array>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <numeric>
#include <span>
#include <vector>

namespace Frontier
{

namespace
{

//------------------------------------------------------------------------------------------------------------------------
//                                                    INTERNAL HELPERS
//------------------------------------------------------------------------------------------------------------------------

[[nodiscard]] bool CaseInsensitiveMatch(std::string_view Haystack, std::string_view Needle) noexcept
{
    if (Needle.empty())
    {
        return true;
    }
    if (Haystack.size() < Needle.size())
    {
        return false;
    }

    for (std::size_t Offset = 0u; Offset + Needle.size() <= Haystack.size(); ++Offset)
    {
        bool Match = true;
        for (std::size_t Index = 0u; Index < Needle.size(); ++Index)
        {
            const auto Left  = static_cast<unsigned char>(Haystack[Offset + Index]);
            const auto Right = static_cast<unsigned char>(Needle[Index]);
            if (std::tolower(Left) != std::tolower(Right))
            {
                Match = false;
                break;
            }
        }
        if (Match)
        {
            return true;
        }
    }
    return false;
}

[[nodiscard]] const char* QueryQualityTierName(uint32_t Tier) noexcept
{
    constexpr std::array<const char*, 5> Names = {{ "Low", "Medium", "Standard", "High", "Ultra" }};
    return Names[std::min<std::size_t>(Tier, Names.size() - 1u)];
}

struct DebugDropdownEntry
{
    uint32_t    ChannelId   = 0u;
    const char* ShortLabel  = "Off";
    const char* HeaderLabel = "00 · Lit (Off)";
    const char* SheetLabel  = "Debug View: Off";
};

constexpr std::array<DebugDropdownEntry, 28u> kDebugDropdownEntries = {{
    {  0u, "Off",                    "Lit (Off)",                            "Debug View: Off" },
    { 28u, "Hi-Z GTAO",              "Hi-Z GTAO · Occlusion",                "Debug View: Hi-Z GTAO Occlusion" },
    { 29u, "GTAO Bent Nrm",          "Hi-Z GTAO · Bent Normals",             "Debug View: Hi-Z GTAO Bent Normals" },
    { 30u, "GI Only (Clay)",         "GI · Indirect GI (Clay)",              "Debug View: Indirect GI (Clay)" },
    { 31u, "Shadows (Clay)",         "GI · Shadows Only (Clay)",             "Debug View: Shadows Only (Clay)" },
    { 32u, "Direct Only",            "GI · Direct Only (GI Off)",            "Debug View: Direct Only (GI Off)" },
    { 33u, "GI Radiosity",           "GI · Surfel Discs / GI Field",         "Debug View: Surfel Discs / GI Radiosity" },
    { 34u, "Glossy Refl",            "GI · Glossy Reflections",              "Debug View: Glossy Reflections" },
    { 35u, "Coverage / SVGF",        "GI · Coverage / SVGF Audit",           "Debug View: Coverage / SVGF Heatmap" },
    { 36u, "GI Split View",          "GI · GI On / Off Split",               "Debug View: GI On / Off Split" },
    { 37u, "GI LOD Tiers",           "GI · Adaptive LOD Levels",             "Debug View: Adaptive GI LOD Tiers" },
    {  1u, "Depth",                  "G-Buffer · Depth",                     "Debug View: Depth" },
    {  2u, "Albedo",                 "G-Buffer · Albedo",                    "Debug View: Albedo" },
    {  3u, "Shading Nrm",            "G-Buffer · Shading Normal",            "Debug View: Shading Normal" },
    {  4u, "Roughness",              "G-Buffer · Roughness",                 "Debug View: Roughness" },
    {  5u, "Metalness",              "G-Buffer · Metalness",                 "Debug View: Metalness" },
    {  6u, "Cluster ID",             "G-Buffer · Material / Cluster ID",     "Debug View: Material / Cluster ID" },
    {  7u, "Geom Nrm",               "G-Buffer · Geometric Normal",          "Debug View: Geometric Normal" },
    {  8u, "Direct Shadow",          "Lighting · Direct Shadow",             "Debug View: Direct Shadow" },
    {  9u, "Ambient Occl",           "Lighting · Ambient Occlusion",         "Debug View: Ambient Occlusion" },
    { 10u, "Direct Lit",             "Lighting · Direct Lighting",           "Debug View: Direct Lighting" },
    { 11u, "Specular",               "Lighting · Specular & Reflections",    "Debug View: Specular & Reflections" },
    { 17u, "Nanite LOD Level",       "Nanite · LOD Level",                   "Debug View: Nanite LOD Level" },
    { 18u, "Nanite Clusters",        "Nanite · Clusters",                    "Debug View: Nanite Clusters" },
    { 19u, "Nanite Groups",          "Nanite · Groups",                      "Debug View: Nanite Groups" },
    { 20u, "Nanite Triangles",       "Nanite · Triangles",                   "Debug View: Nanite Triangles" },
    { 21u, "Nanite Error",           "Nanite · Error",                       "Debug View: Nanite Error" },
    { 22u, "Nanite UV Seams",        "Nanite · UV Seams",                    "Debug View: Nanite UV Seams" },
}};

[[nodiscard]] bool QueryDebugChannelSupportedForEngine(uint32_t EngineIdx, uint32_t ChannelId) noexcept
{
    if (ChannelId == 0u)
    {
        return true;
    }
    const bool IsGBufferBasic = (ChannelId == 1u || ChannelId == 2u || ChannelId == 3u || ChannelId == 6u || ChannelId == 7u);
    const bool IsGBufferFull  = (ChannelId >= 1u && ChannelId <= 7u);
    const bool IsLighting     = (ChannelId >= 8u && ChannelId <= 11u);
    const bool IsNanite       = (ChannelId >= 17u && ChannelId <= 22u);
    const bool IsHiZGtao      = (ChannelId == 28u || ChannelId == 29u);
    const bool IsGiMode       = (ChannelId >= 30u && ChannelId <= 37u);

    switch (EngineIdx)
    {
    case 0u: // MatCap — geometry, normals & Nanite only (no shadows, reflections, GTAO, or GI)
        return IsGBufferBasic || IsNanite;
    case 1u: // OpenPBR Direct — G-Buffer, direct lighting, Hi-Z GTAO, Nanite (no GI modes)
        return IsGBufferFull || IsLighting || IsHiZGtao || IsNanite;
    case 2u: // 3D Surfel GI — native Surfel GI modes, Hi-Z GTAO, G-Buffer, Direct/Shadow/Specular
        return IsGBufferFull || IsLighting || IsHiZGtao || IsGiMode;
    case 3u: // HighEnd CWBVH8 GI — full GI modes, Hi-Z GTAO, G-Buffer, Lighting, Nanite
        return IsGBufferFull || IsLighting || IsHiZGtao || IsGiMode || IsNanite;
    case 4u: // Path Tracer Realtime — G-Buffer inspection only
    case 5u: // Path Tracer Final
        return IsGBufferFull;
    default:
        return IsGBufferFull;
    }
}

[[nodiscard]] std::vector<const DebugDropdownEntry*> CollectDebugEntriesForEngine(uint32_t EngineIdx)
{
    std::vector<const DebugDropdownEntry*> Entries;
    Entries.reserve(kDebugDropdownEntries.size());
    for (const DebugDropdownEntry& Entry : kDebugDropdownEntries)
    {
        if (QueryDebugChannelSupportedForEngine(EngineIdx, Entry.ChannelId))
        {
            Entries.push_back(&Entry);
        }
    }
    return Entries;
}

[[nodiscard]] uint32_t FindDebugDropdownRowForChannel(uint32_t Channel) noexcept
{
    for (uint32_t I = 0u; I < static_cast<uint32_t>(kDebugDropdownEntries.size()); ++I)
    {
        if (kDebugDropdownEntries[I].ChannelId == Channel)
        {
            return I;
        }
    }
    return 0u;
}

[[nodiscard]] const char* QueryDebugChannelName(uint32_t Channel) noexcept
{
    return kDebugDropdownEntries[FindDebugDropdownRowForChannel(Channel)].ShortLabel;
}

[[nodiscard]] const char* QueryRenderEngineName(uint32_t EngineIdx) noexcept
{
    constexpr std::array<const char*, 6> Names = {{
        "MatCap",
        "OpenPBR Direct",
        "Surfel GI",
        "HighEnd CWBVH8 GI",
        "Path Tracer (Real-Time)",
        "Path Tracer (Final)",
    }};
    return Names[std::min<std::size_t>(EngineIdx, Names.size() - 1u)];
}

[[nodiscard]] const char* QueryShadowAlgorithmName(uint32_t AlgIdx) noexcept
{
    constexpr std::array<const char*, 5> Names = {{ "Contact PCSS", "PCSS + Filter", "SMRT", "PCF 3x3", "CWBVH8 Ray" }};
    return Names[std::min<std::size_t>(AlgIdx, Names.size() - 1u)];
}

[[nodiscard]] const char* QuerySurfelGiTierName(uint32_t ModeIdx) noexcept
{
    constexpr std::array<const char*, 3> Names = {{
        "Low (Baked .Irradiance)",
        "Mid (Dynamic + Hi-Z GTAO)",
        "High (Full Dynamic + Specular GI)",
    }};
    return Names[std::min<std::size_t>(ModeIdx, Names.size() - 1u)];
}

//------------------------------------------------------------------------------------------------------------------------
//                                      AUTHORING WORKSPACE CATALOGUE & VECTOR SYMBOLS
//------------------------------------------------------------------------------------------------------------------------

enum class AuthoringVectorSymbol : uint8_t
{
    CursorArrow    = 0,
    MoveFourWay    = 1,
    RotateArc      = 2,
    ScaleDiagonal  = 3,
    MagnetSnap     = 4,
    PivotReticle   = 5,
    AlignBars      = 6,
    DuplicateTwin  = 7,
    EyeOutline     = 8,
    HandOutline    = 9,
    VertexQuad     = 10,
    EdgeDiagonal   = 11,
    FaceCube       = 12,
    ExtrudeArrow   = 13,
    LoopGrid       = 14,
    KnifeBlade     = 15,
    BrushStroke    = 16,
    CheckerGrid    = 17,
    EraserBlock    = 18,
    PipetteDrop    = 19,
    SymmetryAxis   = 20,
    MountainPeak   = 21,
    FlattenBar     = 22,
    TerraceSteps   = 23,
    ErosionWave    = 24,
    FoliageSprout  = 25,
    SplineCurve    = 26,
};

struct AuthoringToolDescriptor
{
    const char*           Identifier   = "";
    const char*           DisplayLabel = "";
    const char*           ShortcutHint = "";
    AuthoringVectorSymbol Symbol       = AuthoringVectorSymbol::CursorArrow;
    bool                  BreakBefore  = false;
};

struct AuthoringWorkspaceRegistryEntry
{
    AuthoringWorkspaceOrdinal                 Ordinal                = AuthoringWorkspaceOrdinal::Placement;
    const char*                            DisplayLabel        = "Object";
    const char*                            ShortcutText        = "Alt+1";
    std::span<const AuthoringToolDescriptor> Tools             {};
    std::span<const char* const>           OptionChoices       {};
    std::span<const char* const>           DebugChoices        {};
    uint32_t                               DefaultToolIndex    = 0u;
    bool                                   SupportsColorSwatch = false;
};

constexpr std::array<AuthoringToolDescriptor, 10> PlacementWorkspaceTools = {{
    { "select",    "Select",         "Q",      AuthoringVectorSymbol::CursorArrow,   false },
    { "move",      "Move",           "W",      AuthoringVectorSymbol::MoveFourWay,   false },
    { "rotate",    "Rotate",         "E",      AuthoringVectorSymbol::RotateArc,     false },
    { "scale",     "Scale",          "R",      AuthoringVectorSymbol::ScaleDiagonal, false },
    { "snap",      "Snap",           "S",      AuthoringVectorSymbol::MagnetSnap,    true  },
    { "pivot",     "Pivot",          "P",      AuthoringVectorSymbol::PivotReticle,  false },
    { "align",     "Align",          "A",      AuthoringVectorSymbol::AlignBars,     false },
    { "duplicate", "Duplicate",      "Ctrl+D", AuthoringVectorSymbol::DuplicateTwin, true  },
    { "isolate",   "Isolate",        "/",      AuthoringVectorSymbol::EyeOutline,    false },
    { "measure",   "Measure",        "M",      AuthoringVectorSymbol::HandOutline,   false },
}};

constexpr std::array<AuthoringToolDescriptor, 12> PolygonWorkspaceTools = {{
    { "select",    "Select",         "Q",      AuthoringVectorSymbol::CursorArrow,   false },
    { "vertex",    "Vertex",         "1",      AuthoringVectorSymbol::VertexQuad,    false },
    { "edge",      "Edge",           "2",      AuthoringVectorSymbol::EdgeDiagonal,  false },
    { "face",      "Face",           "3",      AuthoringVectorSymbol::FaceCube,      false },
    { "extrude",   "Extrude",        "E",      AuthoringVectorSymbol::ExtrudeArrow,  true  },
    { "inset",     "Inset",          "I",      AuthoringVectorSymbol::ScaleDiagonal, false },
    { "bevel",     "Bevel",          "Ctrl+B", AuthoringVectorSymbol::DuplicateTwin, false },
    { "loopcut",   "Loop Cut",       "Ctrl+R", AuthoringVectorSymbol::LoopGrid,      false },
    { "knife",     "Knife",          "K",      AuthoringVectorSymbol::KnifeBlade,    false },
    { "merge",     "Merge",          "M",      AuthoringVectorSymbol::AlignBars,     true  },
    { "bridge",    "Bridge",         "B",      AuthoringVectorSymbol::DuplicateTwin, false },
    { "normals",   "Smooth Normals", "N",      AuthoringVectorSymbol::BrushStroke,   false },
}};

constexpr std::array<AuthoringToolDescriptor, 12> UvWorkspaceTools = {{
    { "select",    "Select",         "Q",      AuthoringVectorSymbol::CursorArrow,   false },
    { "vertex",    "UV Vertex",      "1",      AuthoringVectorSymbol::VertexQuad,    false },
    { "edge",      "UV Edge",        "2",      AuthoringVectorSymbol::EdgeDiagonal,  false },
    { "face",      "UV Face",        "3",      AuthoringVectorSymbol::FaceCube,      false },
    { "island",    "Island",         "4",      AuthoringVectorSymbol::LoopGrid,      false },
    { "seam",      "Mark Seam",      "S",      AuthoringVectorSymbol::KnifeBlade,    true  },
    { "unwrap",    "Unwrap",         "U",      AuthoringVectorSymbol::CheckerGrid,   false },
    { "pack",      "Pack Islands",   "P",      AuthoringVectorSymbol::ScaleDiagonal, false },
    { "align",     "Straighten",     "A",      AuthoringVectorSymbol::AlignBars,     false },
    { "relax",     "Relax",          "R",      AuthoringVectorSymbol::BrushStroke,   true  },
    { "pin",       "Pin",            "X",      AuthoringVectorSymbol::MagnetSnap,    false },
    { "stitch",    "Stitch",         "V",      AuthoringVectorSymbol::KnifeBlade,    false },
}};

constexpr std::array<AuthoringToolDescriptor, 11> PaintWorkspaceTools = {{
    { "brush",     "Brush",          "B",      AuthoringVectorSymbol::BrushStroke,   false },
    { "stamp",     "Pattern Stamp",  "S",      AuthoringVectorSymbol::LoopGrid,      false },
    { "projection","Projection",     "P",      AuthoringVectorSymbol::PipetteDrop,   false },
    { "fill",      "Flood Fill",     "G",      AuthoringVectorSymbol::FaceCube,      false },
    { "gradient",  "Gradient",       "D",      AuthoringVectorSymbol::AlignBars,     false },
    { "smudge",    "Smudge",         "M",      AuthoringVectorSymbol::HandOutline,   true  },
    { "clone",     "Clone",          "C",      AuthoringVectorSymbol::DuplicateTwin, false },
    { "eraser",    "Eraser",         "E",      AuthoringVectorSymbol::EraserBlock,   false },
    { "eyedropper","Eyedropper",     "I",      AuthoringVectorSymbol::KnifeBlade,    false },
    { "mask",      "Mask",           "K",      AuthoringVectorSymbol::EyeOutline,    true  },
    { "symmetry",  "Symmetry",       "X",      AuthoringVectorSymbol::SymmetryAxis,  false },
}};

constexpr std::array<AuthoringToolDescriptor, 11> TerrainWorkspaceTools = {{
    { "raise",     "Raise / Lower",  "B",      AuthoringVectorSymbol::MountainPeak,  false },
    { "smooth",    "Smooth",         "S",      AuthoringVectorSymbol::BrushStroke,   false },
    { "flatten",   "Flatten",        "F",      AuthoringVectorSymbol::FlattenBar,    false },
    { "ramp",      "Slope Ramp",     "R",      AuthoringVectorSymbol::EdgeDiagonal,  false },
    { "terrace",   "Terrace",        "T",      AuthoringVectorSymbol::TerraceSteps,  false },
    { "erosion",   "Erosion",        "E",      AuthoringVectorSymbol::ErosionWave,   true  },
    { "noise",     "Noise",          "N",      AuthoringVectorSymbol::LoopGrid,      false },
    { "biome",     "Paint Layer",    "L",      AuthoringVectorSymbol::BrushStroke,   true  },
    { "foliage",   "Foliage",        "G",      AuthoringVectorSymbol::FoliageSprout, false },
    { "spline",    "Road Spline",    "P",      AuthoringVectorSymbol::SplineCurve,   false },
    { "hole",      "Cut Visibility", "H",      AuthoringVectorSymbol::EyeOutline,    false },
}};

constexpr std::array<const char*, 4> PlacementOptionChoices  = {{ "Space: World", "Space: Local", "Space: Normal", "Space: Gimbal" }};
constexpr std::array<const char*, 6> PlacementDebugChoices   = {{ "Lit PBR", "Clay", "MatCap", "Wireframe", "Normals", "Roughness" }};

constexpr std::array<const char*, 4> PolygonOptionChoices    = {{ "Pivot: Median", "Pivot: Active", "Pivot: Cursor", "Pivot: Individual" }};
constexpr std::array<const char*, 5> PolygonDebugChoices     = {{ "Shaded", "Wireframe", "Face Orientation", "Non-Manifold", "Creases" }};

constexpr std::array<const char*, 4> UvOptionChoices      = {{ "Proj: Smart", "Proj: Angle", "Proj: Conformal", "Proj: Box" }};
constexpr std::array<const char*, 5> UvDebugChoices       = {{ "Lit", "Checker", "UV Stretch", "Texel Density", "Overlaps" }};

constexpr std::array<const char*, 6> PaintOptionChoices   = {{ "Base Colour", "Roughness", "Metallic", "Normal", "Height", "Emissive" }};
constexpr std::array<const char*, 4> PaintDebugChoices    = {{ "Composite", "Solo Channel", "Mask Overlay", "Unlit Albedo" }};

constexpr std::array<const char*, 4> TerrainOptionChoices = {{ "Falloff: Smooth", "Falloff: Sphere", "Falloff: Linear", "Falloff: Tip" }};
constexpr std::array<const char*, 5> TerrainDebugChoices  = {{ "Lit Terrain", "Slope", "Height", "Layer Weights", "Contours" }};

constexpr std::array<AuthoringWorkspaceRegistryEntry, 5> AuthoringWorkspaceRegistry = {{
    { AuthoringWorkspaceOrdinal::Placement,  "Object",  "Alt+1", PlacementWorkspaceTools,  PlacementOptionChoices,  PlacementDebugChoices,  1u, false },
    { AuthoringWorkspaceOrdinal::Polygon,    "Mesh",    "Alt+2", PolygonWorkspaceTools,    PolygonOptionChoices,    PolygonDebugChoices,    0u, false },
    { AuthoringWorkspaceOrdinal::Uv,      "UV",      "Alt+3", UvWorkspaceTools,      UvOptionChoices,      UvDebugChoices,      0u, false },
    { AuthoringWorkspaceOrdinal::Paint,   "Paint",   "Alt+4", PaintWorkspaceTools,   PaintOptionChoices,   PaintDebugChoices,   0u, true  },
    { AuthoringWorkspaceOrdinal::Terrain, "Terrain", "Alt+5", TerrainWorkspaceTools, TerrainOptionChoices, TerrainDebugChoices, 0u, false },
}};

constexpr std::array<ColorRgba, 8> AuthoringPaintSwatches = {{
    { 232u, 130u,  98u, 255u },
    { 238u, 188u,  92u, 255u },
    { 138u, 204u, 146u, 255u },
    { 104u, 196u, 212u, 255u },
    { 112u, 152u, 236u, 255u },
    { 178u, 132u, 232u, 255u },
    { 234u, 236u, 240u, 255u },
    {  54u,  58u,  66u, 255u },
}};

[[nodiscard]] const AuthoringWorkspaceRegistryEntry& QueryWorkspaceRegistryEntry(AuthoringWorkspaceOrdinal Ordinal) noexcept
{
    const std::size_t Idx = std::min<std::size_t>(
        static_cast<std::size_t>(Ordinal),
        AuthoringWorkspaceRegistry.size() - 1u);
    return AuthoringWorkspaceRegistry[Idx];
}

void ConstructAuthoringSymbol(
    PixelSpace&           Surface,
    Point2D               Center,
    float                 Extent,
    AuthoringVectorSymbol Symbol,
    ColorRgba             Ink) noexcept
{
    const float R  = Extent * 0.42f;
    const float Sw = 1.45f;
    switch (Symbol)
    {
        case AuthoringVectorSymbol::CursorArrow:
        {
            const std::array<Point2D, 4> Poly = {{
                { Center.X - R * 0.65f, Center.Y - R * 0.85f },
                { Center.X - R * 0.55f, Center.Y + R * 0.78f },
                { Center.X - R * 0.05f, Center.Y + R * 0.28f },
                { Center.X + R * 0.68f, Center.Y + R * 0.12f },
            }};
            Surface.StrokePolyline(Poly, Ink, Sw, true);
            break;
        }
        case AuthoringVectorSymbol::MoveFourWay:
        {
            Surface.StrokeLine({ Center.X - R, Center.Y }, { Center.X + R, Center.Y }, Ink, Sw);
            Surface.StrokeLine({ Center.X, Center.Y - R }, { Center.X, Center.Y + R }, Ink, Sw);
            const float A = R * 0.34f;
            Surface.StrokeLine({ Center.X - R, Center.Y }, { Center.X - R + A, Center.Y - A * 0.8f }, Ink, 1.3f);
            Surface.StrokeLine({ Center.X - R, Center.Y }, { Center.X - R + A, Center.Y + A * 0.8f }, Ink, 1.3f);
            Surface.StrokeLine({ Center.X + R, Center.Y }, { Center.X + R - A, Center.Y - A * 0.8f }, Ink, 1.3f);
            Surface.StrokeLine({ Center.X + R, Center.Y }, { Center.X + R - A, Center.Y + A * 0.8f }, Ink, 1.3f);
            Surface.StrokeLine({ Center.X, Center.Y - R }, { Center.X - A * 0.8f, Center.Y - R + A }, Ink, 1.3f);
            Surface.StrokeLine({ Center.X, Center.Y - R }, { Center.X + A * 0.8f, Center.Y - R + A }, Ink, 1.3f);
            Surface.StrokeLine({ Center.X, Center.Y + R }, { Center.X - A * 0.8f, Center.Y + R - A }, Ink, 1.3f);
            Surface.StrokeLine({ Center.X, Center.Y + R }, { Center.X + A * 0.8f, Center.Y + R - A }, Ink, 1.3f);
            break;
        }
        case AuthoringVectorSymbol::RotateArc:
        {
            std::array<Point2D, 11> Arc{};
            for (std::size_t I = 0u; I < Arc.size(); ++I)
            {
                const float T   = -2.35f + static_cast<float>(I) * (4.35f / 10.0f);
                Arc[I]          = { Center.X + std::cos(T) * (R * 0.84f), Center.Y + std::sin(T) * (R * 0.84f) };
            }
            Surface.StrokePolyline(Arc, Ink, Sw, false);
            const Point2D Tip = Arc.back();
            Surface.StrokeLine(Tip, { Tip.X - 3.2f, Tip.Y - 1.4f }, Ink, 1.35f);
            Surface.StrokeLine(Tip, { Tip.X + 0.6f, Tip.Y - 3.6f }, Ink, 1.35f);
            break;
        }
        case AuthoringVectorSymbol::ScaleDiagonal:
        {
            Surface.StrokeLine({ Center.X - R * 0.78f, Center.Y + R * 0.78f }, { Center.X + R * 0.78f, Center.Y - R * 0.78f }, Ink, Sw);
            const float A = R * 0.48f;
            Surface.StrokeLine({ Center.X + R * 0.78f, Center.Y - R * 0.78f }, { Center.X + R * 0.78f - A, Center.Y - R * 0.78f }, Ink, Sw);
            Surface.StrokeLine({ Center.X + R * 0.78f, Center.Y - R * 0.78f }, { Center.X + R * 0.78f, Center.Y - R * 0.78f + A }, Ink, Sw);
            Surface.StrokeLine({ Center.X - R * 0.78f, Center.Y + R * 0.78f }, { Center.X - R * 0.78f + A, Center.Y + R * 0.78f }, Ink, Sw);
            Surface.StrokeLine({ Center.X - R * 0.78f, Center.Y + R * 0.78f }, { Center.X - R * 0.78f, Center.Y + R * 0.78f - A }, Ink, Sw);
            break;
        }
        case AuthoringVectorSymbol::MagnetSnap:
        {
            const float W = R * 0.68f;
            Surface.StrokeLine({ Center.X - W, Center.Y - R * 0.75f }, { Center.X - W, Center.Y + R * 0.12f }, Ink, Sw);
            Surface.StrokeLine({ Center.X + W, Center.Y - R * 0.75f }, { Center.X + W, Center.Y + R * 0.12f }, Ink, Sw);
            std::array<Point2D, 7> Arch{};
            for (std::size_t I = 0u; I < Arch.size(); ++I)
            {
                const float T = 3.14159f - static_cast<float>(I) * (3.14159f / 6.0f);
                Arch[I]       = { Center.X + std::cos(T) * W, Center.Y + R * 0.12f + std::sin(T) * (R * 0.68f) };
            }
            Surface.StrokePolyline(Arch, Ink, Sw, false);
            break;
        }
        case AuthoringVectorSymbol::PivotReticle:
        {
            Surface.StrokeCircle(Center, R * 0.48f, Ink, Sw);
            Surface.StrokeLine({ Center.X - R, Center.Y }, { Center.X - R * 0.62f, Center.Y }, Ink, Sw);
            Surface.StrokeLine({ Center.X + R * 0.62f, Center.Y }, { Center.X + R, Center.Y }, Ink, Sw);
            Surface.StrokeLine({ Center.X, Center.Y - R }, { Center.X, Center.Y - R * 0.62f }, Ink, Sw);
            Surface.StrokeLine({ Center.X, Center.Y + R * 0.62f }, { Center.X, Center.Y + R }, Ink, Sw);
            break;
        }
        case AuthoringVectorSymbol::AlignBars:
        {
            Surface.StrokeLine({ Center.X - R * 0.80f, Center.Y - R * 0.82f }, { Center.X - R * 0.80f, Center.Y + R * 0.82f }, Ink, Sw);
            Surface.StrokeRectangle({ Center.X - R * 0.42f, Center.Y - R * 0.56f, R * 1.24f, R * 0.42f }, Ink, 1.5f, 1.3f);
            Surface.StrokeRectangle({ Center.X - R * 0.42f, Center.Y + R * 0.14f, R * 0.82f, R * 0.42f }, Ink, 1.5f, 1.3f);
            break;
        }
        case AuthoringVectorSymbol::DuplicateTwin:
        {
            Surface.StrokeRectangle({ Center.X - R * 0.78f, Center.Y - R * 0.78f, R * 1.05f, R * 1.05f }, Ink, 2.0f, 1.3f);
            Surface.StrokeRectangle({ Center.X - R * 0.26f, Center.Y - R * 0.26f, R * 1.05f, R * 1.05f }, Ink, 2.0f, 1.35f);
            break;
        }
        case AuthoringVectorSymbol::EyeOutline:
        {
            std::array<Point2D, 7> TopArc{};
            std::array<Point2D, 7> BotArc{};
            for (std::size_t I = 0u; I < 7u; ++I)
            {
                const float U  = static_cast<float>(I) / 6.0f;
                const float X  = Center.X + (U * 2.0f - 1.0f) * (R * 0.95f);
                const float Dy = std::sin(U * 3.14159f) * (R * 0.58f);
                TopArc[I]      = { X, Center.Y - Dy };
                BotArc[I]      = { X, Center.Y + Dy };
            }
            Surface.StrokePolyline(TopArc, Ink, 1.35f, false);
            Surface.StrokePolyline(BotArc, Ink, 1.35f, false);
            Surface.StrokeCircle(Center, R * 0.24f, Ink, 1.3f);
            break;
        }
        case AuthoringVectorSymbol::HandOutline:
        {
            Surface.StrokeRectangle({ Center.X - R * 0.58f, Center.Y - R * 0.15f, R * 1.18f, R * 0.95f }, Ink, 3.0f, 1.35f);
            for (int Finger = -1; Finger <= 2; ++Finger)
            {
                const float Fx = Center.X + static_cast<float>(Finger) * (R * 0.30f) - R * 0.14f;
                Surface.StrokeLine({ Fx, Center.Y - R * 0.15f }, { Fx, Center.Y - R * 0.78f }, Ink, 1.3f);
            }
            break;
        }
        case AuthoringVectorSymbol::VertexQuad:
        {
            const float S = R * 0.58f;
            Surface.StrokeRectangle({ Center.X - S, Center.Y - S, S * 2.0f, S * 2.0f }, Ink, 0.0f, 1.15f);
            Surface.FillCircle({ Center.X - S, Center.Y - S }, 1.8f, Ink);
            Surface.FillCircle({ Center.X + S, Center.Y - S }, 1.8f, Ink);
            Surface.FillCircle({ Center.X - S, Center.Y + S }, 1.8f, Ink);
            Surface.FillCircle({ Center.X + S, Center.Y + S }, 1.8f, Ink);
            break;
        }
        case AuthoringVectorSymbol::EdgeDiagonal:
        {
            Surface.StrokeLine({ Center.X - R * 0.72f, Center.Y + R * 0.72f }, { Center.X + R * 0.72f, Center.Y - R * 0.72f }, Ink, Sw);
            Surface.FillCircle({ Center.X - R * 0.72f, Center.Y + R * 0.72f }, 2.0f, Ink);
            Surface.FillCircle({ Center.X + R * 0.72f, Center.Y - R * 0.72f }, 2.0f, Ink);
            break;
        }
        case AuthoringVectorSymbol::FaceCube:
        {
            const std::array<Point2D, 6> Hex = {{
                { Center.X,            Center.Y - R * 0.88f },
                { Center.X + R * 0.78f, Center.Y - R * 0.42f },
                { Center.X + R * 0.78f, Center.Y + R * 0.44f },
                { Center.X,            Center.Y + R * 0.88f },
                { Center.X - R * 0.78f, Center.Y + R * 0.44f },
                { Center.X - R * 0.78f, Center.Y - R * 0.42f },
            }};
            Surface.StrokePolyline(Hex, Ink, 1.35f, true);
            Surface.StrokeLine(Center, Hex[1], Ink, 1.15f);
            Surface.StrokeLine(Center, Hex[3], Ink, 1.15f);
            Surface.StrokeLine(Center, Hex[5], Ink, 1.15f);
            break;
        }
        case AuthoringVectorSymbol::ExtrudeArrow:
        {
            Surface.StrokeLine({ Center.X, Center.Y + R * 0.35f }, { Center.X, Center.Y - R * 0.82f }, Ink, Sw);
            Surface.StrokeLine({ Center.X, Center.Y - R * 0.82f }, { Center.X - R * 0.38f, Center.Y - R * 0.42f }, Ink, Sw);
            Surface.StrokeLine({ Center.X, Center.Y - R * 0.82f }, { Center.X + R * 0.38f, Center.Y - R * 0.42f }, Ink, Sw);
            Surface.StrokeRectangle({ Center.X - R * 0.68f, Center.Y + R * 0.32f, R * 1.36f, R * 0.46f }, Ink, 1.5f, 1.3f);
            break;
        }
        case AuthoringVectorSymbol::LoopGrid:
        case AuthoringVectorSymbol::CheckerGrid:
        {
            const float G = R * 0.76f;
            Surface.StrokeRectangle({ Center.X - G, Center.Y - G, G * 2.0f, G * 2.0f }, Ink, 2.0f, 1.3f);
            Surface.StrokeLine({ Center.X - G * 0.33f, Center.Y - G }, { Center.X - G * 0.33f, Center.Y + G }, Ink, 1.1f);
            Surface.StrokeLine({ Center.X + G * 0.33f, Center.Y - G }, { Center.X + G * 0.33f, Center.Y + G }, Ink, 1.1f);
            Surface.StrokeLine({ Center.X - G, Center.Y - G * 0.33f }, { Center.X + G, Center.Y - G * 0.33f }, Ink, 1.1f);
            Surface.StrokeLine({ Center.X - G, Center.Y + G * 0.33f }, { Center.X + G, Center.Y + G * 0.33f }, Ink, 1.1f);
            break;
        }
        case AuthoringVectorSymbol::KnifeBlade:
        case AuthoringVectorSymbol::PipetteDrop:
        {
            Surface.StrokeLine({ Center.X - R * 0.75f, Center.Y + R * 0.75f }, { Center.X + R * 0.68f, Center.Y - R * 0.68f }, Ink, 1.6f);
            Surface.StrokeLine({ Center.X + R * 0.18f, Center.Y - R * 0.58f }, { Center.X + R * 0.58f, Center.Y - R * 0.18f }, Ink, 1.35f);
            break;
        }
        case AuthoringVectorSymbol::BrushStroke:
        {
            Surface.StrokeLine({ Center.X - R * 0.22f, Center.Y + R * 0.22f }, { Center.X + R * 0.78f, Center.Y - R * 0.78f }, Ink, 1.65f);
            Surface.StrokeCircle({ Center.X - R * 0.45f, Center.Y + R * 0.45f }, R * 0.34f, Ink, 1.35f);
            break;
        }
        case AuthoringVectorSymbol::EraserBlock:
        {
            const std::array<Point2D, 4> Quad = {{
                { Center.X - R * 0.78f, Center.Y + R * 0.24f },
                { Center.X + R * 0.12f, Center.Y - R * 0.68f },
                { Center.X + R * 0.76f, Center.Y - R * 0.04f },
                { Center.X - R * 0.14f, Center.Y + R * 0.78f },
            }};
            Surface.StrokePolyline(Quad, Ink, 1.35f, true);
            break;
        }
        case AuthoringVectorSymbol::SymmetryAxis:
        {
            Surface.StrokeLine({ Center.X, Center.Y - R * 0.88f }, { Center.X, Center.Y + R * 0.88f }, Ink, 1.3f);
            const std::array<Point2D, 3> LeftTri = {{
                { Center.X - R * 0.22f, Center.Y - R * 0.54f },
                { Center.X - R * 0.82f, Center.Y + R * 0.54f },
                { Center.X - R * 0.22f, Center.Y + R * 0.54f },
            }};
            const std::array<Point2D, 3> RightTri = {{
                { Center.X + R * 0.22f, Center.Y - R * 0.54f },
                { Center.X + R * 0.82f, Center.Y + R * 0.54f },
                { Center.X + R * 0.22f, Center.Y + R * 0.54f },
            }};
            Surface.StrokePolyline(LeftTri, Ink, 1.25f, true);
            Surface.StrokePolyline(RightTri, Ink, 1.25f, true);
            break;
        }
        case AuthoringVectorSymbol::MountainPeak:
        {
            const std::array<Point2D, 5> Peaks = {{
                { Center.X - R * 0.88f, Center.Y + R * 0.68f },
                { Center.X - R * 0.24f, Center.Y - R * 0.68f },
                { Center.X + R * 0.18f, Center.Y + R * 0.14f },
                { Center.X + R * 0.48f, Center.Y - R * 0.34f },
                { Center.X + R * 0.88f, Center.Y + R * 0.68f },
            }};
            Surface.StrokePolyline(Peaks, Ink, 1.45f, true);
            break;
        }
        case AuthoringVectorSymbol::FlattenBar:
        {
            Surface.StrokeLine({ Center.X - R * 0.85f, Center.Y - R * 0.32f }, { Center.X + R * 0.85f, Center.Y - R * 0.32f }, Ink, 1.6f);
            Surface.StrokeLine({ Center.X, Center.Y + R * 0.68f }, { Center.X, Center.Y - R * 0.14f }, Ink, 1.4f);
            Surface.StrokeLine({ Center.X, Center.Y - R * 0.14f }, { Center.X - R * 0.32f, Center.Y + R * 0.18f }, Ink, 1.35f);
            Surface.StrokeLine({ Center.X, Center.Y - R * 0.14f }, { Center.X + R * 0.32f, Center.Y + R * 0.18f }, Ink, 1.35f);
            break;
        }
        case AuthoringVectorSymbol::TerraceSteps:
        {
            const std::array<Point2D, 6> Steps = {{
                { Center.X - R * 0.82f, Center.Y + R * 0.68f },
                { Center.X - R * 0.28f, Center.Y + R * 0.68f },
                { Center.X - R * 0.28f, Center.Y + R * 0.08f },
                { Center.X + R * 0.26f, Center.Y + R * 0.08f },
                { Center.X + R * 0.26f, Center.Y - R * 0.56f },
                { Center.X + R * 0.82f, Center.Y - R * 0.56f },
            }};
            Surface.StrokePolyline(Steps, Ink, 1.45f, false);
            break;
        }
        case AuthoringVectorSymbol::ErosionWave:
        {
            std::array<Point2D, 9> Wave1{};
            std::array<Point2D, 9> Wave2{};
            for (std::size_t I = 0u; I < 9u; ++I)
            {
                const float U = static_cast<float>(I) / 8.0f;
                const float X = Center.X + (U * 2.0f - 1.0f) * (R * 0.85f);
                const float Y = std::sin(U * 6.28318f) * (R * 0.22f);
                Wave1[I]      = { X, Center.Y - R * 0.28f + Y };
                Wave2[I]      = { X, Center.Y + R * 0.32f + Y };
            }
            Surface.StrokePolyline(Wave1, Ink, 1.35f, false);
            Surface.StrokePolyline(Wave2, Ink, 1.35f, false);
            break;
        }
        case AuthoringVectorSymbol::FoliageSprout:
        {
            Surface.StrokeLine({ Center.X, Center.Y + R * 0.78f }, { Center.X, Center.Y - R * 0.35f }, Ink, 1.4f);
            Surface.StrokeCircle({ Center.X - R * 0.34f, Center.Y - R * 0.22f }, R * 0.32f, Ink, 1.3f);
            Surface.StrokeCircle({ Center.X + R * 0.34f, Center.Y - R * 0.42f }, R * 0.32f, Ink, 1.3f);
            break;
        }
        case AuthoringVectorSymbol::SplineCurve:
        {
            std::array<Point2D, 9> Curve{};
            for (std::size_t I = 0u; I < 9u; ++I)
            {
                const float U = static_cast<float>(I) / 8.0f;
                Curve[I]      = {
                    Center.X + (U * 2.0f - 1.0f) * (R * 0.78f),
                    Center.Y + std::cos(U * 3.14159f) * (R * 0.62f),
                };
            }
            Surface.StrokePolyline(Curve, Ink, 1.45f, false);
            Surface.FillCircle(Curve.front(), 2.0f, Ink);
            Surface.FillCircle(Curve.back(), 2.0f, Ink);
            break;
        }
    }
}

void ConstructSmallChevron(PixelSpace& Surface, Point2D Center, bool PointUp, ColorRgba Ink) noexcept
{
    const float Dy = PointUp ? -1.8f : 1.8f;
    Surface.StrokeLine({ Center.X - 3.4f, Center.Y - Dy }, { Center.X, Center.Y + Dy }, Ink, 1.35f);
    Surface.StrokeLine({ Center.X, Center.Y + Dy }, { Center.X + 3.4f, Center.Y - Dy }, Ink, 1.35f);
}

void ConstructSettingsGearIcon(PixelSpace& Surface, Point2D Center, float Extent, ColorRgba Ink) noexcept
{
    const float OuterR = Extent * 0.40f;
    const float InnerR = Extent * 0.18f;
    Surface.StrokeCircle(Center, OuterR * 0.76f, Ink, 1.4f);
    Surface.StrokeCircle(Center, InnerR, Ink, 1.25f);
    for (int Tooth = 0; Tooth < 6; ++Tooth)
    {
        const float Angle = static_cast<float>(Tooth) * (3.14159265f / 3.0f);
        const float C     = std::cos(Angle);
        const float S     = std::sin(Angle);
        Surface.StrokeLine(
            { Center.X + C * (OuterR * 0.72f), Center.Y + S * (OuterR * 0.72f) },
            { Center.X + C * OuterR,           Center.Y + S * OuterR },
            Ink,
            1.6f);
    }
}

void ConstructDockPlacementIcon(
    PixelSpace&          Surface,
    Point2D              Center,
    float                Extent,
    ToolbarDockPlacement Placement,
    ColorRgba            Ink) noexcept
{
    const float W = Extent * 0.84f;
    const float H = Extent * 0.68f;
    const Rectangle2D Box{ Center.X - W * 0.5f, Center.Y - H * 0.5f, W, H };
    Surface.StrokeRectangle(Box, Ink, 2.5f, 1.35f);
    const float BarY = (Placement == ToolbarDockPlacement::Bottom)
        ? (Box.Bottom() - 3.2f)
        : (Box.Y + 3.2f);
    Surface.StrokeLine({ Box.X + 2.2f, BarY }, { Box.Right() - 2.2f, BarY }, Ink, 1.6f);
}

[[nodiscard]] std::string FormatCompactTriangleCount(uint64_t Count)
{
    char Buffer[32]{};
    if (Count >= 1000000ull)
    {
        std::snprintf(Buffer, sizeof(Buffer), "%.1fM tris", static_cast<double>(Count) / 1000000.0);
    }
    else if (Count >= 1000ull)
    {
        const double K = static_cast<double>(Count) / 1000.0;
        if (Count >= 10000ull)
        {
            std::snprintf(Buffer, sizeof(Buffer), "%.0fk tris", std::round(K));
        }
        else
        {
            std::snprintf(Buffer, sizeof(Buffer), "%.1fk tris", K);
        }
    }
    else
    {
        std::snprintf(Buffer, sizeof(Buffer), "%llu tris", static_cast<unsigned long long>(Count));
    }
    return std::string(Buffer);
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                             LIFECYCLE & MODE CONFIGURATION
//------------------------------------------------------------------------------------------------------------------------

ViewportPanel::ViewportPanel() noexcept
{
    AuthoringSelections[static_cast<std::size_t>(AuthoringWorkspaceOrdinal::Placement)].ActiveToolIndex = 1u;
    for (std::size_t Index = 0u; Index < IntervalHistoryMs.size(); ++Index)
    {
        const float Phase         = static_cast<float>(Index) * 0.19f;
        IntervalHistoryMs[Index] = 16.67f + 0.75f * std::sin(Phase) + 0.28f * std::cos(Phase * 2.3f);
    }
}

ViewportPanel::~ViewportPanel() noexcept
{
    CanvasRasterTexture.DestroyPixels();
    WorkspaceAppearance::ReleasePanePointerOwnership(this);
}

void ViewportPanel::AdvanceDebugChannelCycle() noexcept
{
    const auto Entries = CollectDebugEntriesForEngine(DisplaySettings.RenderEngineIndex);
    if (Entries.empty())
    {
        DisplaySettings.DebugChannelIndex = 0u;
        return;
    }
    uint32_t Row = 0u;
    for (uint32_t I = 0u; I < static_cast<uint32_t>(Entries.size()); ++I)
    {
        if (Entries[I]->ChannelId == DisplaySettings.DebugChannelIndex)
        {
            Row = I;
            break;
        }
    }
    const uint32_t Next = (Row + 1u) % static_cast<uint32_t>(Entries.size());
    DisplaySettings.DebugChannelIndex = Entries[Next]->ChannelId;
}

void ViewportPanel::AssignCanvasRasterImage(const uint8_t* RgbaPixels, uint32_t WidthPx, uint32_t HeightPx)
{
    if (RgbaPixels == nullptr || WidthPx == 0u || HeightPx == 0u)
    {
        return;
    }

    CanvasGpuTextureHandle = 0ull;
    CanvasGpuWidthPx       = 0u;
    CanvasGpuHeightPx      = 0u;

    const bool NeedsCreate =
        CanvasRasterTexture.Width != static_cast<int>(WidthPx) ||
        CanvasRasterTexture.Height != static_cast<int>(HeightPx) ||
        CanvasRasterTexture.Pixels == nullptr;
    if (NeedsCreate)
    {
        CanvasRasterTexture.DestroyPixels();
        CanvasRasterTexture.SetStatus(ImTextureStatus_Destroyed);
        CanvasRasterTexture.Create(ImTextureFormat_RGBA32, static_cast<int>(WidthPx), static_cast<int>(HeightPx));
    }

    std::memcpy(
        CanvasRasterTexture.Pixels,
        RgbaPixels,
        static_cast<std::size_t>(WidthPx) * static_cast<std::size_t>(HeightPx) * 4u);

    if (!NeedsCreate && CanvasRasterTexture.Status == ImTextureStatus_OK)
    {
        CanvasRasterTexture.UpdateRect = {
            0u,
            0u,
            static_cast<unsigned short>(WidthPx),
            static_cast<unsigned short>(HeightPx),
        };
        CanvasRasterTexture.SetStatus(ImTextureStatus_WantUpdates);
    }
}

void ViewportPanel::AssignCanvasGpuTexture(uint64_t NativeTextureHandle, uint32_t WidthPx, uint32_t HeightPx) noexcept
{
    CanvasGpuTextureHandle = NativeTextureHandle;
    CanvasGpuWidthPx       = (NativeTextureHandle != 0ull) ? WidthPx : 0u;
    CanvasGpuHeightPx      = (NativeTextureHandle != 0ull) ? HeightPx : 0u;
}

void ViewportPanel::ClearCanvasRasterImage() noexcept
{
    CanvasGpuTextureHandle = 0ull;
    CanvasGpuWidthPx       = 0u;
    CanvasGpuHeightPx      = 0u;
    CanvasRasterTexture.DestroyPixels();
    CanvasRasterTexture.SetStatus(ImTextureStatus_Destroyed);
}

void ViewportPanel::ConfigureSceneTitle(std::string_view Title)
{
    SceneTitle.assign(Title.begin(), Title.end());
}

void ViewportPanel::ConfigureSceneEyebrowPrefix(std::string_view Prefix)
{
    SceneEyebrowPrefix.assign(Prefix.begin(), Prefix.end());
}

void ViewportPanel::ConfigureSceneLibraryEntries(std::vector<SceneLibraryEntry> Entries, uint32_t ActiveIndex)
{
    SceneLibraryEntries = std::move(Entries);
    if (!SceneLibraryEntries.empty())
    {
        ActiveSceneLibraryIndex = std::min<uint32_t>(ActiveIndex, static_cast<uint32_t>(SceneLibraryEntries.size() - 1u));
        SceneTitle              = SceneLibraryEntries[ActiveSceneLibraryIndex].DisplayTitle;
    }
    else
    {
        ActiveSceneLibraryIndex = 0u;
    }
}

void ViewportPanel::ConfigureDefaultShowcaseLobbyRegistry(uint32_t ActiveIndex)
{
    std::vector<SceneLibraryEntry> Registry = {
        {
            "lobby-1",
            "Lobby 1 \xC2\xB7 Cyclorama",
            "Photographic cyclorama \xC2\xB7 studio lighting",
            SceneLibrarySectionCategory::ShowcaseCollection,
            SceneLibraryAccentTone::Showcase,
            false,
        },
        {
            "lobby-2",
            "Lobby 2 \xC2\xB7 Forest Stage",
            "Forest soundstage \xC2\xB7 rocks, ferns and wind",
            SceneLibrarySectionCategory::ShowcaseCollection,
            SceneLibraryAccentTone::Showcase,
            false,
        },
        {
            "lobby-3",
            "Lobby 3 \xC2\xB7 Racing Garage",
            "Racing garage \xC2\xB7 grandstands and pit equipment",
            SceneLibrarySectionCategory::ShowcaseCollection,
            SceneLibraryAccentTone::Showcase,
            false,
        },
        {
            "lobby-4",
            "Lobby 4 \xC2\xB7 Training Ground",
            "Driving practice \xC2\xB7 ramps, slalom and multi-world portal",
            SceneLibrarySectionCategory::InteractiveCollection,
            SceneLibraryAccentTone::Drivable,
            false,
        },
    };
    SceneEyebrowPrefix = "STUDIO LOBBY";
    ConfigureSceneLibraryEntries(std::move(Registry), ActiveIndex);
}

void ViewportPanel::ConfigureActiveSceneLibraryIndex(uint32_t ActiveIndex) noexcept
{
    if (!SceneLibraryEntries.empty())
    {
        ActiveSceneLibraryIndex = std::min<uint32_t>(ActiveIndex, static_cast<uint32_t>(SceneLibraryEntries.size() - 1u));
        SceneTitle              = SceneLibraryEntries[ActiveSceneLibraryIndex].DisplayTitle;
    }
}

void ViewportPanel::ConfigureAuthoringWorkspace(AuthoringWorkspaceOrdinal Workspace) noexcept
{
    if (Workspace < AuthoringWorkspaceOrdinal::Count)
    {
        AuthoringWorkspace      = Workspace;
        WorkspaceSheetOpen    = false;
        WorkspaceOptionSheetOpen = false;
        WorkspaceDebugSheetOpen  = false;
        PaintSwatchSheetOpen  = false;
    }
}

void ViewportPanel::ConfigureActiveToolIndex(AuthoringWorkspaceOrdinal Workspace, uint32_t ToolIndex) noexcept
{
    if (Workspace >= AuthoringWorkspaceOrdinal::Count)
    {
        return;
    }
    const auto& Registry = QueryWorkspaceRegistryEntry(Workspace);
    if (!Registry.Tools.empty())
    {
        AuthoringSelections[static_cast<std::size_t>(Workspace)].ActiveToolIndex =
            std::min<uint32_t>(ToolIndex, static_cast<uint32_t>(Registry.Tools.size() - 1u));
    }
}

void ViewportPanel::ConfigureActiveOptionIndex(AuthoringWorkspaceOrdinal Workspace, uint32_t OptionIndex) noexcept
{
    if (Workspace >= AuthoringWorkspaceOrdinal::Count)
    {
        return;
    }
    const auto& Registry = QueryWorkspaceRegistryEntry(Workspace);
    if (!Registry.OptionChoices.empty())
    {
        AuthoringSelections[static_cast<std::size_t>(Workspace)].ActiveOptionIndex =
            std::min<uint32_t>(OptionIndex, static_cast<uint32_t>(Registry.OptionChoices.size() - 1u));
    }
}

void ViewportPanel::ConfigureActiveDebugIndex(AuthoringWorkspaceOrdinal Workspace, uint32_t DebugIndex) noexcept
{
    if (Workspace >= AuthoringWorkspaceOrdinal::Count)
    {
        return;
    }
    const auto& Registry = QueryWorkspaceRegistryEntry(Workspace);
    if (!Registry.DebugChoices.empty())
    {
        const uint32_t Clamped = std::min<uint32_t>(DebugIndex, static_cast<uint32_t>(Registry.DebugChoices.size() - 1u));
        AuthoringSelections[static_cast<std::size_t>(Workspace)].ActiveDebugIndex = Clamped;
        if (Workspace == AuthoringWorkspaceOrdinal::Placement)
        {
            DisplaySettings.ClusterWireframeOverlay = (Clamped == 3u);
            if (Clamped == 0u)
            {
                DisplaySettings.DebugChannelIndex = 0u;
            }
            else if (Clamped == 1u)
            {
                DisplaySettings.RenderEngineIndex  = 0u;
                DisplaySettings.MatcapChannelIndex = 0u;
                DisplaySettings.DebugChannelIndex  = 0u;
            }
            else if (Clamped == 2u)
            {
                DisplaySettings.RenderEngineIndex  = 0u;
                DisplaySettings.MatcapChannelIndex = 1u;
                DisplaySettings.DebugChannelIndex  = 0u;
            }
            else if (Clamped == 4u)
            {
                DisplaySettings.DebugChannelIndex = 1u;
            }
            else if (Clamped == 5u)
            {
                DisplaySettings.DebugChannelIndex = 4u;
            }
        }
    }
}

const AuthoringWorkspaceSelection& ViewportPanel::QueryAuthoringSelection(AuthoringWorkspaceOrdinal Workspace) const noexcept
{
    const std::size_t Idx = std::min<std::size_t>(
        static_cast<std::size_t>(Workspace),
        AuthoringSelections.size() - 1u);
    return AuthoringSelections[Idx];
}

void ViewportPanel::ConfigureConstructCanvasDropCallback(ConstructCanvasDropCallback Callback)
{
    OnConstructCanvasDrop = std::move(Callback);
}

void ViewportPanel::ConfigureOpenContentBrowserCallback(std::function<void()> Callback)
{
    OpenContentBrowserCallback = std::move(Callback);
}

void ViewportPanel::ConfigureExecutionMode(ViewportExecutionMode Mode, bool Paused) noexcept
{
    ExecutionMode = Mode;
    PlayPaused    = (Mode == ViewportExecutionMode::Play) ? Paused : false;
}

void ViewportPanel::TogglePlayPause() noexcept
{
    if (ExecutionMode != ViewportExecutionMode::Play)
    {
        ExecutionMode = ViewportExecutionMode::Play;
        PlayPaused    = false;
    }
    else
    {
        PlayPaused = !PlayPaused;
    }
}

void ViewportPanel::ConfigureSplitViewport(bool SplitEnabled) noexcept
{
    SplitViewportEnabled = SplitEnabled;
    if (!SplitViewportEnabled)
    {
        ActivePaneIndex = 0u;
    }
}

void ViewportPanel::ConfigureDiagnosticsVisible(bool Visible) noexcept
{
    DiagnosticsVisible = Visible;
}

void ViewportPanel::ConfigureRenderSettingsSheetOpen(bool Open) noexcept
{
    RenderSettingsSheetOpen = Open;
    if (Open)
    {
        ConstructSheetOpen      = false;
        ProjectionDropdownOpen  = false;
        HeaderDebugDropdownOpen = false;
    }
}

void ViewportPanel::ConfigureConstructSheetOpen(bool Open) noexcept
{
    ConstructSheetOpen = Open;
    if (Open)
    {
        RenderSettingsSheetOpen = false;
        ProjectionDropdownOpen  = false;
        HeaderDebugDropdownOpen = false;
        ConstructStage          = ConstructModalStage::Entities;
        ConstructSelectedKey.clear();
        ConstructGridScrollY    = 0.0f;
        ConstructSearchEditor.Active = false;
        ConstructTitleEditor.Active  = false;
    }
}

void ViewportPanel::ConfigureConstructRegistry(std::vector<ConstructRegistryEntry> Entries)
{
    ConstructRegistry = std::move(Entries);
}

void ViewportPanel::ConfigureConstructApplyCallback(ConstructApplyCallback Callback)
{
    OnConstructApply = std::move(Callback);
}

void ViewportPanel::ConfigureConstructRail(ConstructCategoryRail Rail) noexcept
{
    ConstructRail        = Rail;
    ConstructGridScrollY = 0.0f;
}

void ViewportPanel::SelectConstructPreviewEntry(std::string_view RegistryKey)
{
    for (const ConstructRegistryEntry& Entry : ConstructRegistry)
    {
        if (Entry.RegistryKey == RegistryKey && !Entry.Disabled)
        {
            ConstructSelectedKey = Entry.RegistryKey;
            const std::string& InitialName = Entry.DefaultTitle.empty() ? Entry.Title : Entry.DefaultTitle;
            ConstructTitleEditor.Begin(InitialName.c_str());
            ConstructTitleEditor.Active = false;
            ConstructStage              = ConstructModalStage::Properties;
            return;
        }
    }
}

void ViewportPanel::ConfigureRasterCallback(ViewportPaneRasterCallback Callback)
{
    RasterCallback = std::move(Callback);
}

void ViewportPanel::ConfigureInteractionCallback(ViewportPaneInteractionCallback Callback)
{
    InteractionCallback = std::move(Callback);
}

void ViewportPanel::ConfigureViewportTimingBreakdown(const ViewportTimingBreakdown& Breakdown) noexcept
{
    LastViewportTiming = Breakdown;
}

void ViewportPanel::ConfigurePhysicsTelemetry(const PhysicsTelemetryReading& Reading)
{
    LastPhysicsTelemetry = Reading;
    if (!DiagnosticsPaused)
    {
        PhysicsStepHistoryMs[PhysicsHistoryCursor % PhysicsStepHistoryMs.size()] =
            std::clamp(Reading.StepComputeMs, 0.0f, 33.3f);
        PhysicsHistoryCursor = (PhysicsHistoryCursor + 1u) % static_cast<uint32_t>(PhysicsStepHistoryMs.size());
    }
}

void ViewportPanel::ConfigureProbeReadoutText(std::string_view ReadoutText)
{
    ProbeReadoutText.assign(ReadoutText.begin(), ReadoutText.end());
}

void ViewportPanel::ConfigurePrimaryProjection(ViewportProjectionPreset Preset) noexcept
{
    PrimaryProjection = Preset;
}

void ViewportPanel::ConfigureSecondaryProjection(ViewportProjectionPreset Preset) noexcept
{
    SecondaryProjection = Preset;
}

void ViewportPanel::PushDiagnosticsSample(double Δt) noexcept
{
    if (DiagnosticsPaused)
    {
        return;
    }

    const float MeasuredWorkMs = (LastViewportTiming.TotalFrameMs > 0.01f)
        ? LastViewportTiming.TotalFrameMs
        : ((Δt > 1.0e-5) ? static_cast<float>(Δt * 1000.0) : 16.67f);
    const float SampleDurationMs = std::clamp(MeasuredWorkMs, 0.05f, 250.0f);
    IntervalHistoryMs[HistoryWriteCursor % IntervalHistoryMs.size()] = SampleDurationMs;
    ++HistoryWriteCursor;
    HistoryPendingMs      = SampleDurationMs;
    HistoryPendingSeconds = 0.0f;
    HistoryPendingFrames  = std::min<uint32_t>(HistoryWriteCursor, static_cast<uint32_t>(IntervalHistoryMs.size()));
}

//------------------------------------------------------------------------------------------------------------------------
//                                      CANVAS, DIAGNOSTICS & OVERLAY SUB-RENDERERS
//------------------------------------------------------------------------------------------------------------------------

void ViewportPanel::RenderCanvasPane(
    PixelSpace&              Surface,
    Rectangle2D              PaneBounds,
    ViewportProjectionPreset Projection,
    uint32_t                 PaneIndex,
    uint32_t                 ConstructedCount,
    const PaneInputReading&  Input,
    bool                     OverlayCoversCanvas)
{
    if (PaneBounds.Width <= 4.0f || PaneBounds.Height <= 4.0f)
    {
        return;
    }

    const Point2D Cursor{ Input.PrimaryPointer.X, Input.PrimaryPointer.Y };
    Surface.PushClip(PaneBounds);

    bool RenderedLiveSurface = false;
    if (RasterCallback)
    {
        ViewportPaneSurfaceSpecification Spec{};
        Spec.PaneIndex     = PaneIndex;
        Spec.WidthPx       = static_cast<uint32_t>(std::max(1.0f, std::round(PaneBounds.Width)));
        Spec.HeightPx      = static_cast<uint32_t>(std::max(1.0f, std::round(PaneBounds.Height)));
        Spec.Projection    = Projection;
        Spec.ExecutionMode = ExecutionMode;
        Spec.PlayPaused    = PlayPaused;
        Spec.Display       = DisplaySettings;

        const ViewportRasterSurface LiveSurface = RasterCallback(Spec);
        if (LiveSurface.SoftwareTextureData != nullptr || LiveSurface.NativeTextureHandle != 0ull)
        {
            Surface.FillTexturedRectangle(
                PaneBounds,
                LiveSurface.SoftwareTextureData,
                LiveSurface.NativeTextureHandle,
                ColorRgba{ 255u, 255u, 255u, 255u });
            RenderedLiveSurface = true;
        }
    }

    if (!RenderedLiveSurface && CanvasGpuTextureHandle != 0ull && CanvasGpuWidthPx > 0u && CanvasGpuHeightPx > 0u)
    {
        Surface.FillRectangle(PaneBounds, ColorRgba{ 14, 15, 18, 255 });
        const float SourceAspect = static_cast<float>(CanvasGpuWidthPx) / static_cast<float>(CanvasGpuHeightPx);
        const float TargetAspect = PaneBounds.Width / std::max(1.0f, PaneBounds.Height);
        Point2D     UvMin{ 0.0f, 0.0f };
        Point2D     UvMax{ 1.0f, 1.0f };
        if (TargetAspect > SourceAspect)
        {
            const float CropH = SourceAspect / TargetAspect;
            UvMin.Y           = 0.5f * (1.0f - CropH);
            UvMax.Y           = 1.0f - UvMin.Y;
        }
        else if (SourceAspect > TargetAspect)
        {
            const float CropW = TargetAspect / SourceAspect;
            UvMin.X           = 0.5f * (1.0f - CropW);
            UvMax.X           = 1.0f - UvMin.X;
        }
        Surface.FillTexturedRectangle(
            PaneBounds,
            nullptr,
            CanvasGpuTextureHandle,
            ColorRgba{ 255u, 255u, 255u, 255u },
            UvMin,
            UvMax);
        RenderedLiveSurface = true;
    }

    if (!RenderedLiveSurface && CanvasRasterTexture.Pixels != nullptr && CanvasRasterTexture.Width > 0 && CanvasRasterTexture.Height > 0)
    {
        Surface.FillRectangle(PaneBounds, ColorRgba{ 14, 15, 18, 255 });
        const float SourceAspect = static_cast<float>(CanvasRasterTexture.Width) / static_cast<float>(CanvasRasterTexture.Height);
        const float TargetAspect = PaneBounds.Width / std::max(1.0f, PaneBounds.Height);
        Point2D     UvMin{ 0.0f, 0.0f };
        Point2D     UvMax{ 1.0f, 1.0f };
        if (TargetAspect > SourceAspect)
        {
            const float CropH = SourceAspect / TargetAspect;
            UvMin.Y           = 0.5f * (1.0f - CropH);
            UvMax.Y           = 1.0f - UvMin.Y;
        }
        else if (SourceAspect > TargetAspect)
        {
            const float CropW = TargetAspect / SourceAspect;
            UvMin.X           = 0.5f * (1.0f - CropW);
            UvMax.X           = 1.0f - UvMin.X;
        }
        Surface.FillTexturedRectangle(PaneBounds, &CanvasRasterTexture, UvMin, UvMax);
        RenderedLiveSurface = true;
    }

    if (!RenderedLiveSurface)
    {
        // Subtle dark checker canvas matching reference layout (#161616 / #1B1B1B)
        Surface.FillRectangle(PaneBounds, ColorRgba{ 22, 22, 22, 255 });
        constexpr float CellSize = 24.0f;
        const int       Cols     = static_cast<int>(std::ceil(PaneBounds.Width / CellSize)) + 1;
        const int       Rows     = static_cast<int>(std::ceil(PaneBounds.Height / CellSize)) + 1;
        for (int Row = 0; Row < Rows; ++Row)
        {
            for (int Col = (Row & 1); Col < Cols; Col += 2)
            {
                const float CellX = PaneBounds.X + static_cast<float>(Col) * CellSize;
                const float CellY = PaneBounds.Y + static_cast<float>(Row) * CellSize;
                Surface.FillRectangle(
                    { CellX, CellY, std::min(CellSize, PaneBounds.Right() - CellX), std::min(CellSize, PaneBounds.Bottom() - CellY) },
                    ColorRgba{ 27, 27, 27, 255 });
            }
        }
    }

    bool ProjectionChipConsumed = false;
    if (SplitViewportEnabled)
    {
        // Active pane perimeter & top-left projection chip (shown strictly in Split View mode)
        if (SplitViewportEnabled && ActivePaneIndex == PaneIndex)
        {
            Surface.StrokeRectangle(PaneBounds.Inset(0.5f), ColorRgba{ 191, 162, 122, 115 }, 0.0f, 1.0f);
        }

        const char*       ProjName = WorkspaceAppearance::QueryProjectionPresetLabel(Projection);
        const float       ChipW    = std::max(122.0f, WorkspaceAppearance::MeasureWeightedTextWidth(Surface, FontWeightClass::Regular, 11.0f, ProjName) + 52.0f);
        const Rectangle2D ProjChip{ PaneBounds.X + 10.0f, PaneBounds.Y + 10.0f, ChipW, 28.0f };

        const ControlContact ChipHit = DropdownSelector::ConstructButton(Surface, ProjChip, ProjName, ProjectionDropdownOpen, Input.PrimaryPointer);
        if (ChipHit.Pressed)
        {
            ProjectionChipConsumed       = true;
            ActivePaneIndex              = PaneIndex;
            ActiveProjectionAnchorBounds = ProjChip;
            ProjectionDropdownOpen       = !ProjectionDropdownOpen;
            ConstructSheetOpen           = false;
            RenderSettingsSheetOpen      = false;
            DebugDropdownOpen            = false;
        }
        else if (!OverlayCoversCanvas && PaneBounds.Contains(Cursor) &&
                 (Input.PrimaryPointer.Pressed || Input.SecondaryPressed))
        {
            ActivePaneIndex = PaneIndex;
        }
    }

    const bool ImGuiMouseActive =
        (ImGui::GetCurrentContext() != nullptr) &&
        (ImGui::IsMouseDown(ImGuiMouseButton_Left) ||
         ImGui::IsMouseDown(ImGuiMouseButton_Right) ||
         ImGui::IsMouseDown(ImGuiMouseButton_Middle));
    const bool AnyMouseHeld = ImGuiMouseActive || Input.PrimaryPointer.Down;

    if (CapturedInteractionPaneIndex < 0 &&
        !OverlayCoversCanvas &&
        !ProjectionChipConsumed &&
        PaneBounds.Contains(Cursor) &&
        AnyMouseHeld)
    {
        CapturedInteractionPaneIndex = static_cast<int32_t>(PaneIndex);
        ActivePaneIndex              = PaneIndex;
    }

    const bool CapturedHere = (CapturedInteractionPaneIndex == static_cast<int32_t>(PaneIndex));
    if (InteractionCallback &&
        ((!OverlayCoversCanvas && !ProjectionChipConsumed && PaneBounds.Contains(Cursor)) || CapturedHere))
    {
        InteractionCallback(PaneIndex, PaneBounds, Input);
    }
    if (CapturedHere && !AnyMouseHeld)
    {
        CapturedInteractionPaneIndex = -1;
    }

    if (!RenderedLiveSurface)
    {
        // Center quiet empty-scene prompt when 0 constructed (exact reference layout)
        if (ConstructedCount == 0u)
        {
            const char* LineOne = "No constructed entries";
            const char* LineTwo = "Ctrl+A to construct";
            const float W1      = WorkspaceAppearance::MeasureWeightedTextWidth(Surface, FontWeightClass::Regular, 12.5f, LineOne);
            const float W2      = WorkspaceAppearance::MeasureWeightedTextWidth(Surface, FontWeightClass::Regular, 10.5f, LineTwo);
            const float MidY    = PaneBounds.Center().Y;

            WorkspaceAppearance::ConstructWeightedText(
                Surface,
                FontWeightClass::Regular,
                { PaneBounds.Center().X - W1 * 0.5f, MidY - 12.0f },
                12.5f,
                ColorRgba{ 118, 118, 118, 255 },
                LineOne);
            WorkspaceAppearance::ConstructWeightedText(
                Surface,
                FontWeightClass::Regular,
                { PaneBounds.Center().X - W2 * 0.5f, MidY + 8.0f },
                10.5f,
                ColorRgba{ 86, 86, 86, 255 },
                LineTwo);
        }
        else
        {
            char SummaryLine[96]{};
            std::snprintf(
                SummaryLine,
                sizeof(SummaryLine),
                "%u constructed %s in workspace",
                ConstructedCount,
                (ConstructedCount == 1u) ? "entry" : "entries");
            const float SumW = WorkspaceAppearance::MeasureWeightedTextWidth(Surface, FontWeightClass::Regular, 11.5f, SummaryLine);
            WorkspaceAppearance::ConstructWeightedText(
                Surface,
                FontWeightClass::Regular,
                { PaneBounds.Center().X - SumW * 0.5f, PaneBounds.Center().Y - 6.0f },
                11.5f,
                ColorRgba{ 118, 118, 118, 255 },
                SummaryLine);
        }

        // Bottom-left analytical caption (matching reference layout)
        if (PaneIndex == 0u)
        {
            WorkspaceAppearance::ConstructWeightedText(
                Surface,
                FontWeightClass::Regular,
                { PaneBounds.X + 12.0f, PaneBounds.Bottom() - 20.0f },
                8.5f,
                ColorRgba{ 92, 92, 92, 255 },
                "NATIVE VIEWPORT  -  ANALYTICAL MARKERS");
        }
    }
    else if (PaneIndex == 0u)
    {
        WorkspaceAppearance::ConstructWeightedText(
            Surface,
            FontWeightClass::Regular,
            { PaneBounds.X + 12.0f, PaneBounds.Bottom() - 20.0f },
            8.5f,
            ColorRgba{ 138, 148, 160, 210 },
            "VULKAN 1.3 (+Z UP)  -  GPU ANALYTICAL RASTER");
    }

    // Bottom-right reusable + | - | Fit navigation capsule above 3D X/Y/Z orientation triad sign
    if (!SplitViewportEnabled || ActivePaneIndex == PaneIndex)
    {
        LastCanvasPaneBounds = PaneBounds;
        const Point2D Origin = Surface.QueryOrigin();
        const float   Scale  = std::max(0.25f, Surface.QueryScale());
        LastCanvasPhysicalBounds = {
            Origin.X + PaneBounds.X * Scale,
            Origin.Y + PaneBounds.Y * Scale,
            PaneBounds.Width * Scale,
            PaneBounds.Height * Scale,
        };
    }
    if (PaneBounds.Width >= 140.0f && PaneBounds.Height >= 186.0f &&
        (!SplitViewportEnabled || ActivePaneIndex == PaneIndex))
    {
        ControlPointer NavPointer = Input.PrimaryPointer;
        if (ConstructSheetOpen || RenderSettingsSheetOpen)
        {
            NavPointer = {};
        }
        const ViewportNavigationDirective NavDirective =
            CapsuleButton::ConstructViewportNavigationCapsule(
                Surface,
                PaneBounds,
                NavPointer,
                ViewportNavigationCapsuleSpec{
                    "Zoom viewport in.",
                    "Zoom viewport out.",
                    "Fit active scene view.",
                    12.0f,
                    68.0f,
                });
        if (NavDirective == ViewportNavigationDirective::ZoomIn)
        {
            ViewportZoomScale = std::clamp(ViewportZoomScale * 1.15f, 0.25f, 4.0f);
        }
        else if (NavDirective == ViewportNavigationDirective::ZoomOut)
        {
            ViewportZoomScale = std::clamp(ViewportZoomScale / 1.15f, 0.25f, 4.0f);
        }
        else if (NavDirective == ViewportNavigationDirective::FitView)
        {
            ViewportZoomScale = 1.0f;
        }
        if (NavDirective != ViewportNavigationDirective::None && OnNavigationDirective)
        {
            OnNavigationDirective(NavDirective);
        }
    }

    // Bottom-right 3D X/Y/Z orientation triad sign
    WorkspaceAppearance::ConstructOrientationAxesSign(Surface, PaneBounds, Projection);

    Surface.PopClip();
}

void ViewportPanel::RenderDiagnosticsPanel(
    PixelSpace&             Surface,
    Rectangle2D             CanvasBounds,
    uint32_t                ConstructedCount,
    uint32_t                VisibleCount,
    const PaneInputReading& Input)
{
    const std::size_t ActiveSampleCount = (HistoryPendingFrames > 0u)
        ? std::min<std::size_t>(HistoryPendingFrames, IntervalHistoryMs.size())
        : IntervalHistoryMs.size();
    std::vector<float> Sorted {};
    Sorted.reserve(ActiveSampleCount);
    const std::size_t RingSize = IntervalHistoryMs.size();
    for (std::size_t Step = 0u; Step < ActiveSampleCount; ++Step)
    {
        Sorted.push_back(IntervalHistoryMs[(HistoryWriteCursor + RingSize - 1u - Step) % RingSize]);
    }
    std::sort(Sorted.begin(), Sorted.end());
    const float MinMs = Sorted.front();
    const float MaxMs = Sorted.back();
    const float AvgMs = std::accumulate(Sorted.begin(), Sorted.end(), 0.0f) / static_cast<float>(Sorted.size());
    const float P95Ms = Sorted[static_cast<std::size_t>(Sorted.size() * 95u / 100u)];
    const float CurMs = (LastViewportTiming.TotalFrameMs > 0.01f && !DiagnosticsPaused)
        ? LastViewportTiming.TotalFrameMs
        : IntervalHistoryMs[(HistoryWriteCursor + RingSize - 1u) % RingSize];

    auto FormatMs = [](float V) -> std::string
    {
        char Buf[24]{};
        std::snprintf(Buf, sizeof(Buf), "%.2f ms", V);
        return std::string(Buf);
    };

    char WholeMs[16]{};
    char FracMs[16]{};
    const int WholeInt = static_cast<int>(CurMs);
    const int Tenths   = std::clamp(static_cast<int>(std::round((CurMs - static_cast<float>(WholeInt)) * 10.0f)), 0, 9);
    std::snprintf(WholeMs, sizeof(WholeMs), "%d", WholeInt);
    std::snprintf(FracMs, sizeof(FracMs), ".%d", Tenths);

    const uint32_t WindowSamples = std::clamp(DiagnosticsSession.HistorySeconds, 15u, 60u) * 10u;
    std::vector<float> OrderedSamples(WindowSamples);
    for (std::size_t Step = 0u; Step < OrderedSamples.size(); ++Step)
    {
        const std::size_t Back = OrderedSamples.size() - 1u - Step;
        OrderedSamples[Step] = IntervalHistoryMs[(HistoryWriteCursor + RingSize - 1u - (Back % RingSize)) % RingSize];
    }

    auto FormatCount = [](uint32_t V) -> std::string
    {
        char Buf[24]{};
        std::snprintf(Buf, sizeof(Buf), "%u", V);
        return std::string(Buf);
    };

    char BigCnt[24]{};
    std::snprintf(BigCnt, sizeof(BigCnt), "%u", ConstructedCount);
    char VisSummary[64]{};
    std::snprintf(VisSummary, sizeof(VisSummary), "Visible: %u   Hidden: %u", VisibleCount, ConstructedCount - VisibleCount);

    char ResolutionText[32]{};
    std::snprintf(ResolutionText, sizeof(ResolutionText), "%u x %u", LastViewportTiming.RenderWidthPx, LastViewportTiming.RenderHeightPx);

    char ScaleText[48]{};
    std::snprintf(ScaleText, sizeof(ScaleText), "%.0f", DisplaySettings.RenderScalePercent);

    char FpsText[24]{};
    std::snprintf(FpsText, sizeof(FpsText), "%.1f fps", 1000.0f / std::max(0.05f, AvgMs));
    const float RealFps = 1000.0f / std::max(0.05f, CurMs);
    char FpsUnitBuf[32]{};
    std::snprintf(FpsUnitBuf, sizeof(FpsUnitBuf), "ms  (%.1f fps)", RealFps);

    const float ProfMs = (LastViewportTiming.TotalFrameMs > 0.0f)
        ? LastViewportTiming.TotalFrameMs
        : CurMs;
    char ProfWhole[16]{};
    char ProfFrac[16]{};
    const int ProfWholeInt = static_cast<int>(ProfMs);
    const int ProfTenths   = std::clamp(static_cast<int>(std::round((ProfMs - static_cast<float>(ProfWholeInt)) * 10.0f)), 0, 9);
    std::snprintf(ProfWhole, sizeof(ProfWhole), "%d", ProfWholeInt);
    std::snprintf(ProfFrac, sizeof(ProfFrac), ".%d", ProfTenths);

    char ProfSub[64]{};
    std::snprintf(
        ProfSub,
        sizeof(ProfSub),
        "%ux%u  |  %s / %s",
        LastViewportTiming.RenderWidthPx,
        LastViewportTiming.RenderHeightPx,
        QueryEngineShortLabel(LastViewportTiming.EngineMode),
        QueryEngineShadowShortLabel(LastViewportTiming.EngineMode, LastViewportTiming.ShadowAlgorithm));

    char ProfDebug[80]{};
    std::snprintf(
        ProfDebug,
        sizeof(ProfDebug),
        "Log: FrontierTiming.log  |  Scene sync: %.2f ms",
        LastViewportTiming.SceneSyncGpuMs);

    // Physics & Vehicle F3 telemetry formatting
    const auto& Phys = LastPhysicsTelemetry;
    char PhysWhole[16]{};
    char PhysFrac[16]{};
    const int PhysWholeInt = static_cast<int>(Phys.StepComputeMs);
    const int PhysHundred  = std::clamp(static_cast<int>(std::round((Phys.StepComputeMs - static_cast<float>(PhysWholeInt)) * 100.0f)), 0, 99);
    std::snprintf(PhysWhole, sizeof(PhysWhole), "%d", PhysWholeInt);
    std::snprintf(PhysFrac, sizeof(PhysFrac), ".%02d", PhysHundred);

    char PhysUnit[32]{};
    std::snprintf(PhysUnit, sizeof(PhysUnit), "ms  (@ %.0f Hz)", Phys.FixedStepHz);
    char PhysSub[80]{};
    std::snprintf(
        PhysSub,
        sizeof(PhysSub),
        "Jolt: %u bodies  |  %u constraints  |  %u triggers",
        Phys.ActiveBodies,
        Phys.ActiveConstraints,
        Phys.ActiveTriggerOverlaps);

    std::vector<float> OrderedPhysSamples(PhysicsStepHistoryMs.size());
    for (std::size_t Step = 0u; Step < OrderedPhysSamples.size(); ++Step)
    {
        const std::size_t Back = OrderedPhysSamples.size() - 1u - Step;
        OrderedPhysSamples[Step] = PhysicsStepHistoryMs[(PhysicsHistoryCursor + PhysicsStepHistoryMs.size() - 1u - (Back % PhysicsStepHistoryMs.size())) % PhysicsStepHistoryMs.size()];
    }

    char PhysBodiesBuf[40]{};
    std::snprintf(PhysBodiesBuf, sizeof(PhysBodiesBuf), "%u / %u", Phys.ActiveBodies, Phys.ActiveConstraints);
    char PhysStepsBuf[40]{};
    std::snprintf(PhysStepsBuf, sizeof(PhysStepsBuf), "%llu  (%llu logs)", static_cast<unsigned long long>(Phys.CompletedSteps), static_cast<unsigned long long>(Phys.DebugLogSequence));

    std::vector<DiagnosticsStatRow> PhysRows {
        { "Bodies / Constraints", PhysBodiesBuf },
        { "Trigger Overlaps",     FormatCount(Phys.ActiveTriggerOverlaps) },
        { "Materials",            FormatCount(Phys.RegisteredMaterials) },
        { "Sim Steps / Logs",     PhysStepsBuf },
    };
    const std::size_t MaxLogRows = std::min<std::size_t>(Phys.RecentLogLines.size(), 3u);
    for (std::size_t L = 0u; L < MaxLogRows; ++L)
    {
        char TagBuf[16]{};
        std::snprintf(TagBuf, sizeof(TagBuf), "Log #%zu", L + 1u);
        PhysRows.push_back({ TagBuf, Phys.RecentLogLines[Phys.RecentLogLines.size() - 1u - L] });
    }

    char VehWhole[16]{};
    char VehFrac[16]{};
    const int VehWholeInt = static_cast<int>(Phys.SpeedKmh);
    const int VehTenths   = std::clamp(static_cast<int>(std::round((Phys.SpeedKmh - static_cast<float>(VehWholeInt)) * 10.0f)), 0, 9);
    std::snprintf(VehWhole, sizeof(VehWhole), "%d", VehWholeInt);
    std::snprintf(VehFrac, sizeof(VehFrac), ".%d", VehTenths);

    char VehSub[80]{};
    std::snprintf(
        VehSub,
        sizeof(VehSub),
        "G%d  |  %.0f RPM  |  %+.2f bar  |  %u/4 wheels",
        Phys.ActiveGear,
        Phys.EngineRpm,
        Phys.BoostBar,
        Phys.WheelsInContact);
    char VehDebug[96]{};
    std::snprintf(
        VehDebug,
        sizeof(VehDebug),
        "Contact: %s  |  Surface: %s (%.2fx)",
        Phys.WheelContactModeLabel.c_str(),
        Phys.ActiveSurfaceLabel.c_str(),
        Phys.AvgSurfaceGrip);
    char VehEngBuf[48]{};
    std::snprintf(VehEngBuf, sizeof(VehEngBuf), "%.0f RPM  (%+.2f bar)", Phys.EngineRpm, Phys.BoostBar);
    char VehSurfBuf[48]{};
    std::snprintf(VehSurfBuf, sizeof(VehSurfBuf), "%s  (%.2fx)", Phys.ActiveSurfaceLabel.c_str(), Phys.AvgSurfaceGrip);
    char VehDfBuf[32]{};
    std::snprintf(VehDfBuf, sizeof(VehDfBuf), "%.0f N", Phys.DownforceNewtons);
    char VehFuelBuf[36]{};
    std::snprintf(VehFuelBuf, sizeof(VehFuelBuf), "%.1f / %.0f L", Phys.FuelLiters, Phys.FuelCapacityLiters);
    char VehTempBuf[28]{};
    std::snprintf(VehTempBuf, sizeof(VehTempBuf), "%.1f C", Phys.AvgTreadTempC);
    char VehAssistBuf[32]{};
    std::snprintf(
        VehAssistBuf,
        sizeof(VehAssistBuf),
        "%s / %s / %s",
        Phys.AbsActive ? "ABS" : "--",
        Phys.TcsActive ? "TCS" : "--",
        Phys.EscActive ? "ESC" : "--");

    const std::array<DiagnosticsMetricChannel, 6> Channels = {{
        DiagnosticsMetricChannel{
            "Frame time",
            "Timing",
            WholeMs,
            FracMs,
            FpsUnitBuf,
            "",
            "",
            OrderedSamples,
            0.0f,
            33.3f,
            16.67f,
            true,
            true,
            ColorRgba{ 142, 198, 152, 240 },
            {
                { "Current",  FormatMs(CurMs) },
                { "Average",  FormatMs(AvgMs) },
                { "FPS (avg)", FpsText },
                { "Minimum",  FormatMs(MinMs) },
                { "95th pct", FormatMs(P95Ms) },
                { "Maximum",  FormatMs(MaxMs) },
            }
        },
        DiagnosticsMetricChannel{
            "Scene inventory",
            "Scene",
            BigCnt,
            "",
            "slots",
            VisSummary,
            "",
            {},
            0.0f,
            1.0f,
            0.0f,
            false,
            false,
            ColorRgba{ 142, 198, 152, 240 },
            {
                { "Constructed", FormatCount(ConstructedCount) },
                { "Visible",     FormatCount(VisibleCount) },
                { "Hidden",      FormatCount(ConstructedCount - VisibleCount) },
            }
        },
        DiagnosticsMetricChannel{
            "Render configuration",
            "Render",
            ScaleText,
            "",
            "%",
            QueryQualityTierName(DisplaySettings.QualityTier),
            "",
            {},
            0.0f,
            1.0f,
            0.0f,
            false,
            false,
            ColorRgba{ 142, 198, 152, 240 },
            {
                { "Engine",      QueryRenderEngineName(DisplaySettings.RenderEngineIndex) },
                { "Debug View",  QueryDebugChannelName(DisplaySettings.DebugChannelIndex) },
                { "Quality",     QueryQualityTierName(DisplaySettings.QualityTier) },
                { "Resolution",  ResolutionText },
            }
        },
        DiagnosticsMetricChannel{
            "Stage profiler",
            "Profiler",
            ProfWhole,
            ProfFrac,
            "ms  (frame)",
            ProfSub,
            ProfDebug,
            {},
            0.0f,
            1.0f,
            0.0f,
            false,
            false,
            ColorRgba{ 142, 198, 152, 240 },
            {
                { "GPU World",      FormatMs(LastViewportTiming.GpuPrimaryTraceMs) },
                { "GPU Denoise",    FormatMs(LastViewportTiming.GpuDenoiseMs) },
                { "GPU Clouds+Sky", FormatMs(LastViewportTiming.GpuCloudsMs + LastViewportTiming.GpuSkyLutMs) },
                { "GPU Readback",   FormatMs(LastViewportTiming.GpuReadbackCopyMs) },
                { "GPU Frame Total",FormatMs(LastViewportTiming.GpuTotalPassMs) },
                { "OS Event Poll",  FormatMs(LastViewportTiming.DesktopEventPollMs) },
                { "UI + Gizmo",     FormatMs(LastViewportTiming.DesktopPollAndUiMs + LastViewportTiming.GizmoOverlayMs) },
                { "Present / Swap", FormatMs(LastViewportTiming.SwapchainPresentMs) },
                { "P99 / 1% Low",   FormatMs(LastViewportTiming.P99FrameMs) },
            }
        },
        DiagnosticsMetricChannel{
            "Jolt physics",
            "Physics",
            PhysWhole,
            PhysFrac,
            PhysUnit,
            PhysSub,
            Phys.LatestLogSummary.empty() ? "PhysicsDebugLog: idle" : Phys.LatestLogSummary,
            OrderedPhysSamples,
            0.0f,
            8.33f,
            2.0f,
            true,
            true,
            ColorRgba{ 118, 196, 232, 240 },
            std::move(PhysRows)
        },
        DiagnosticsMetricChannel{
            "Vehicle dynamics",
            "Vehicle",
            VehWhole,
            VehFrac,
            "km/h",
            VehSub,
            VehDebug,
            {},
            0.0f,
            1.0f,
            0.0f,
            false,
            false,
            ColorRgba{ 238, 178, 96, 240 },
            {
                { "Engine / Boost", VehEngBuf },
                { "Contact Mode",   Phys.WheelContactModeLabel },
                { "Surface / Grip", VehSurfBuf },
                { "Aero Downforce", VehDfBuf },
                { "Fuel Remaining", VehFuelBuf },
                { "Tire Tread",     VehTempBuf },
                { "Assists",        VehAssistBuf },
            }
        },
    }};

    DiagnosticsSession.Visible            = DiagnosticsVisible;
    DiagnosticsSession.Paused             = DiagnosticsPaused;
    DiagnosticsSession.ActiveChannelIndex = static_cast<uint32_t>(DiagnosticsCategory);

    DiagnosticsOverlaySpec Spec {};
    Spec.Title                   = "Diagnostics";
    Spec.ShortcutBadge           = "F3";
    Spec.FooterSampleLabel       = "Live per-tick";
    Spec.AllowDragResize         = false;
    Spec.ShowViewSpanControls    = true;
    Spec.DefaultWidthPx          = 388.0f;
    Spec.DefaultHeightPx         = 468.0f;
    Spec.Channels                = Channels;

    ControlPointer Pointer {};
    Pointer.X        = Input.PrimaryPointer.X;
    Pointer.Y        = Input.PrimaryPointer.Y;
    Pointer.Down     = Input.PrimaryPointer.Down;
    Pointer.Pressed  = Input.PrimaryPointer.Pressed;
    Pointer.Released = Input.PrimaryPointer.Released;

    const DiagnosticsOverlayResult OverlayOut = DiagnosticsOverlay::Construct(Surface, CanvasBounds, Spec, DiagnosticsSession, Pointer);
    DiagnosticsVisible  = DiagnosticsSession.Visible;
    DiagnosticsPaused   = DiagnosticsSession.Paused;
    DiagnosticsCategory = static_cast<DiagnosticsTabCategory>(OverlayOut.SelectedChannel);
}

Rectangle2D ViewportPanel::QueryConstructDialogBounds(Rectangle2D Bounds) const noexcept
{
    if (!ConstructRegistry.empty())
    {
        const float DialogW = std::min(880.0f, std::max(460.0f, Bounds.Width - 48.0f));
        const float DialogH = std::min(760.0f, std::max(380.0f, Bounds.Height - 48.0f));
        return {
            Bounds.Center().X - DialogW * 0.5f,
            Bounds.Center().Y - DialogH * 0.5f,
            DialogW,
            DialogH,
        };
    }
    const float DialogW = std::min(532.0f, std::max(300.0f, Bounds.Width - 36.0f));
    const float DialogH = std::min(346.0f, std::max(240.0f, Bounds.Height - 70.0f));
    return { Bounds.Center().X - DialogW * 0.5f, Bounds.Y + 94.0f, DialogW, DialogH };
}

void ViewportPanel::RenderConstructDialog(
    PixelSpace&             Overlay,
    Rectangle2D             Bounds,
    const PaneInputReading& Input,
    double                  Δt)
{
    const Rectangle2D Dialog = QueryConstructDialogBounds(Bounds);
    const Point2D     Cursor{ Input.PrimaryPointer.X, Input.PrimaryPointer.Y };

    // 1:1 HTML ProjectZeroEditor Construct Modal when ConstructRegistry is populated
    if (!ConstructRegistry.empty())
    {
        // Translucent dark backdrop behind the centered modal
        Overlay.FillRectangle(Bounds, ColorRgba{ 8u, 8u, 10u, 158u }, 0.0f);

        // Modal shell: #171718, 1px #36363A, 12px radius (02-ConstructModalAll.png / 05-ConstructStep2Properties.png)
        Overlay.FillRectangle(Dialog, ColorRgba{ 23u, 23u, 24u, 255u }, 12.0f);
        Overlay.StrokeRectangle(Dialog, ColorRgba{ 54u, 54u, 58u, 255u }, 12.0f, 1.0f);

        Overlay.PushClip(Dialog);

        // 1. Top modal title bar (36px height): "Construct" + borderless CloseCross
        const float TitleBarH = 36.0f;
        WorkspaceAppearance::ConstructWeightedText(
            Overlay,
            FontWeightClass::Medium,
            { Dialog.X + 16.0f, Dialog.Y + 11.5f },
            11.5f,
            ColorRgba{ 226u, 226u, 230u, 255u },
            "Construct");

        const Rectangle2D CloseBtn{ Dialog.Right() - 36.0f, Dialog.Y + 5.0f, 26.0f, 26.0f };
        const bool        CloseHov = CloseBtn.Contains(Cursor);
        if (CloseHov)
        {
            Overlay.FillRectangle(CloseBtn, ColorRgba{ 42u, 42u, 46u, 255u }, 6.0f);
        }
        VectorIconRepository::ConstructControl(
            Overlay,
            ControlIcon::CloseCross,
            VectorIconPlacement{
                CloseBtn.X + 6.5f,
                CloseBtn.Y + 6.5f,
                13.0f,
                CloseHov ? ColorRgba{ 242u, 242u, 246u, 255u } : ColorRgba{ 176u, 176u, 182u, 255u },
                1.75f });
        if (CloseHov && Input.PrimaryPointer.Pressed)
        {
            ConstructSheetOpen = false;
        }
        Overlay.StrokeLine(
            { Dialog.X, Dialog.Y + TitleBarH },
            { Dialog.Right(), Dialog.Y + TitleBarH },
            ColorRgba{ 40u, 40u, 44u, 255u },
            1.0f);

        // 2. Sub-header band (42px height): "CONSTRUCT / FRONTIER   01 Entities > 02 Properties" ... "Ctrl+A"
        const float SubBarY = Dialog.Y + TitleBarH;
        const float SubBarH = 42.0f;
        const bool  InStepTwo = (ConstructStage == ConstructModalStage::Properties);

        WorkspaceAppearance::ConstructWeightedText(
            Overlay,
            FontWeightClass::SemiBold,
            { Dialog.X + 18.0f, SubBarY + 14.5f },
            11.0f,
            ColorRgba{ 234u, 234u, 238u, 255u },
            "CONSTRUCT / FRONTIER");
        const float BrandW = WorkspaceAppearance::MeasureWeightedTextWidth(
            Overlay, FontWeightClass::SemiBold, 11.0f, "CONSTRUCT / FRONTIER");

        const float StepOneX = Dialog.X + 18.0f + BrandW + 22.0f;
        const float StepOneW = WorkspaceAppearance::MeasureWeightedTextWidth(
            Overlay, FontWeightClass::Regular, 11.0f, "01 Entities");
        const Rectangle2D StepOneBtn{ StepOneX - 6.0f, SubBarY + 8.0f, StepOneW + 12.0f, 26.0f };
        const bool        StepOneHover = InStepTwo && StepOneBtn.Contains(Cursor);
        if (StepOneHover)
        {
            Overlay.FillRectangle(StepOneBtn, ColorRgba{ 36u, 36u, 40u, 255u }, 6.0f);
        }
        WorkspaceAppearance::ConstructWeightedText(
            Overlay,
            !InStepTwo ? FontWeightClass::Medium : FontWeightClass::Regular,
            { StepOneX, SubBarY + 14.5f },
            11.0f,
            !InStepTwo ? ColorRgba{ 242u, 242u, 246u, 255u }
                       : (StepOneHover ? ColorRgba{ 220u, 220u, 226u, 255u } : ColorRgba{ 146u, 146u, 152u, 255u }),
            "01 Entities");
        if (StepOneHover && Input.PrimaryPointer.Pressed)
        {
            ConstructStage              = ConstructModalStage::Entities;
            ConstructTitleEditor.Active = false;
        }

        const float ChevX = StepOneX + StepOneW + 10.0f;
        WorkspaceAppearance::ConstructWeightedText(
            Overlay,
            FontWeightClass::Regular,
            { ChevX, SubBarY + 14.5f },
            11.0f,
            ColorRgba{ 98u, 98u, 104u, 255u },
            ">");

        WorkspaceAppearance::ConstructWeightedText(
            Overlay,
            InStepTwo ? FontWeightClass::Medium : FontWeightClass::Regular,
            { ChevX + 16.0f, SubBarY + 14.5f },
            11.0f,
            InStepTwo ? ColorRgba{ 242u, 242u, 246u, 255u } : ColorRgba{ 126u, 126u, 132u, 255u },
            "02 Properties");

        // Right-aligned "Ctrl+A" shortcut caption (+ optional Content Browser pill)
        const float ShortcutW = WorkspaceAppearance::MeasureWeightedTextWidth(
            Overlay, FontWeightClass::Regular, 10.5f, "Ctrl+A");
        const float ShortcutX = Dialog.Right() - 18.0f - ShortcutW;
        WorkspaceAppearance::ConstructWeightedText(
            Overlay,
            FontWeightClass::Regular,
            { ShortcutX, SubBarY + 15.0f },
            10.5f,
            ColorRgba{ 138u, 138u, 144u, 255u },
            "Ctrl+A");

        if (OpenContentBrowserCallback)
        {
            const Rectangle2D BrowserBtn{ ShortcutX - 134.0f, SubBarY + 8.0f, 122.0f, 26.0f };
            const bool        BrowserHov = BrowserBtn.Contains(Cursor);
            Overlay.FillRectangle(BrowserBtn, BrowserHov ? ColorRgba{ 42u, 42u, 46u, 255u } : ColorRgba{ 30u, 30u, 34u, 255u }, 13.0f);
            Overlay.StrokeRectangle(BrowserBtn, BrowserHov ? ColorRgba{ 96u, 96u, 104u, 255u } : ColorRgba{ 56u, 56u, 62u, 255u }, 13.0f, 1.0f);
            WorkspaceAppearance::ConstructWeightedText(
                Overlay,
                FontWeightClass::Medium,
                { BrowserBtn.X + 14.0f, BrowserBtn.Y + 6.5f },
                10.0f,
                BrowserHov ? ColorRgba{ 244u, 244u, 248u, 255u } : ColorRgba{ 204u, 204u, 210u, 255u },
                "Content Browser");
            if (BrowserHov && Input.PrimaryPointer.Pressed)
            {
                ConstructSheetOpen = false;
                OpenContentBrowserCallback();
            }
        }

        const float HeaderBottomY = SubBarY + SubBarH;
        Overlay.StrokeLine(
            { Dialog.X, HeaderBottomY },
            { Dialog.Right(), HeaderBottomY },
            ColorRgba{ 40u, 40u, 44u, 255u },
            1.0f);

        if (!InStepTwo)
        {
            // Step 01: Full-width Search input across top + 7-category left rail + 4-column entity grid + 48px footer
            WorkspaceAppearance::ForwardInputToTextBuffer(ConstructSearchEditor, Input, Δt);

            const float PadX = 18.0f;
            const Rectangle2D SearchBox{
                Dialog.X + PadX,
                HeaderBottomY + 14.0f,
                std::max(200.0f, Dialog.Width - PadX * 2.0f),
                36.0f,
            };
            Overlay.FillRectangle(SearchBox, ColorRgba{ 20u, 20u, 22u, 255u }, 6.0f);
            Overlay.StrokeRectangle(
                SearchBox,
                ConstructSearchEditor.Active ? ColorRgba{ 196u, 198u, 206u, 255u } : ColorRgba{ 52u, 52u, 58u, 255u },
                6.0f,
                1.0f);
            VectorIconRepository::ConstructControl(
                Overlay,
                ControlIcon::SearchGlass,
                VectorIconPlacement{ SearchBox.X + 11.0f, SearchBox.Y + 10.5f, 14.5f, ColorRgba{ 132u, 132u, 138u, 255u }, 1.75f });
            Overlay.StrokeLine(
                { SearchBox.X + 34.0f, SearchBox.Y + 5.0f },
                { SearchBox.X + 34.0f, SearchBox.Bottom() - 5.0f },
                ColorRgba{ 52u, 52u, 58u, 255u },
                1.0f);

            if (Input.PrimaryPointer.Pressed)
            {
                if (SearchBox.Contains(Cursor))
                {
                    if (!ConstructSearchEditor.Active)
                    {
                        ConstructSearchEditor.Active          = true;
                        ConstructSearchEditor.Caret           = ConstructSearchEditor.Length;
                        ConstructSearchEditor.SelectionAnchor = ConstructSearchEditor.Caret;
                    }
                }
                else if (ConstructSearchEditor.Active)
                {
                    ConstructSearchEditor.Finalize();
                }
            }

            const std::string_view SearchView(ConstructSearchEditor.Text, ConstructSearchEditor.Length);
            if (SearchView.empty() && !ConstructSearchEditor.Active)
            {
                WorkspaceAppearance::ConstructWeightedText(
                    Overlay,
                    FontWeightClass::Regular,
                    { SearchBox.X + 44.0f, SearchBox.Y + 11.0f },
                    11.5f,
                    ColorRgba{ 118u, 118u, 124u, 255u },
                    "Search existing engine entities...");
            }
            else
            {
                WorkspaceAppearance::ConstructTruncatedText(
                    Overlay,
                    FontWeightClass::Regular,
                    { SearchBox.X + 44.0f, SearchBox.Y + 11.0f },
                    SearchBox.Width - 58.0f,
                    11.5f,
                    WorkspaceSurfaceColors::PrimaryInk,
                    SearchView);
            }

            const float FooterH  = 48.0f;
            const float FooterY  = Dialog.Bottom() - FooterH;
            const float BodyTopY = SearchBox.Bottom() + 14.0f;
            const float RailW    = 148.0f;

            const std::array<std::pair<const char*, ConstructCategoryRail>, 7> Rails = {{
                { "All",         ConstructCategoryRail::All         },
                { "Environment", ConstructCategoryRail::Environment },
                { "Weather",     ConstructCategoryRail::Weather     },
                { "Cameras",     ConstructCategoryRail::Cameras     },
                { "Geometry",    ConstructCategoryRail::Geometry    },
                { "Lighting",    ConstructCategoryRail::Lighting    },
                { "Vehicle",     ConstructCategoryRail::Vehicle     },
            }};

            for (std::size_t Idx = 0u; Idx < Rails.size(); ++Idx)
            {
                const Rectangle2D RailRow{
                    Dialog.X + PadX,
                    BodyTopY + static_cast<float>(Idx) * 35.0f,
                    RailW - 12.0f,
                    30.0f,
                };
                const bool Active  = (ConstructRail == Rails[Idx].second);
                const bool Hovered = RailRow.Contains(Cursor);
                if (Active)
                {
                    Overlay.FillRectangle(RailRow, ColorRgba{ 48u, 48u, 52u, 255u }, 6.0f);
                }
                else if (Hovered)
                {
                    Overlay.FillRectangle(RailRow, ColorRgba{ 33u, 33u, 37u, 255u }, 6.0f);
                }

                WorkspaceAppearance::ConstructWeightedText(
                    Overlay,
                    Active ? FontWeightClass::Medium : FontWeightClass::Regular,
                    { RailRow.X + 11.0f, RailRow.Y + 8.0f },
                    11.5f,
                    Active ? ColorRgba{ 244u, 244u, 248u, 255u } : ColorRgba{ 176u, 176u, 182u, 255u },
                    Rails[Idx].first);

                if (Hovered && Input.PrimaryPointer.Pressed)
                {
                    ConstructRail        = Rails[Idx].second;
                    ConstructGridScrollY = 0.0f;
                }
            }

            // Filter registry entries by active rail & search query
            std::vector<const ConstructRegistryEntry*> Filtered{};
            Filtered.reserve(ConstructRegistry.size());
            for (const ConstructRegistryEntry& Entry : ConstructRegistry)
            {
                if (ConstructRail != ConstructCategoryRail::All && Entry.Rail != ConstructRail)
                {
                    continue;
                }
                if (!SearchView.empty() &&
                    !CaseInsensitiveMatch(Entry.Title, SearchView) &&
                    !CaseInsensitiveMatch(Entry.CategoryLabel, SearchView))
                {
                    continue;
                }
                Filtered.push_back(&Entry);
            }

            const float ContentX = Dialog.X + PadX + RailW + 6.0f;
            const float ContentW = std::max(180.0f, Dialog.Right() - PadX - ContentX);
            const Rectangle2D GridViewport{
                ContentX,
                BodyTopY,
                ContentW,
                std::max(80.0f, FooterY - 10.0f - BodyTopY),
            };

            const float    CellGap = 10.0f;
            const uint32_t Columns = (GridViewport.Width >= 560.0f)
                                         ? 4u
                                         : std::max(1u, static_cast<uint32_t>((GridViewport.Width + CellGap) / (150.0f + CellGap)));
            const float    TileW    = std::floor((GridViewport.Width - static_cast<float>(Columns - 1u) * CellGap) / static_cast<float>(Columns));
            const float    TileH    = 108.0f;
            const uint32_t RowCount = (static_cast<uint32_t>(Filtered.size()) + Columns - 1u) / Columns;
            const float    ContentH = static_cast<float>(RowCount) * TileH +
                                      static_cast<float>(RowCount > 0u ? RowCount - 1u : 0u) * CellGap;
            const float    MaxScroll = std::max(0.0f, ContentH - GridViewport.Height);

            if (GridViewport.Contains(Cursor) && std::fabs(Input.WheelDeltaY) > 1.0e-4f)
            {
                ConstructGridScrollY -= Input.WheelDeltaY * 40.0f;
            }
            ConstructGridScrollY = std::clamp(ConstructGridScrollY, 0.0f, MaxScroll);

            const char* HoveredDisabledTip = nullptr;

            Overlay.PushClip(GridViewport);
            for (std::size_t Idx = 0u; Idx < Filtered.size(); ++Idx)
            {
                const ConstructRegistryEntry& Entry = *Filtered[Idx];
                const uint32_t Col   = static_cast<uint32_t>(Idx) % Columns;
                const uint32_t Row   = static_cast<uint32_t>(Idx) / Columns;
                const float    CellX = GridViewport.X + static_cast<float>(Col) * (TileW + CellGap);
                const float    CellY = GridViewport.Y + static_cast<float>(Row) * (TileH + CellGap) - ConstructGridScrollY;

                if (CellY + TileH < GridViewport.Y || CellY > GridViewport.Bottom())
                {
                    continue;
                }

                const Rectangle2D Cell{ CellX, CellY, TileW, TileH };
                const bool        Hovered   = GridViewport.Contains(Cursor) && Cell.Contains(Cursor);
                const float       TileAlpha = Entry.Disabled ? 0.42f : 1.0f;

                if (Entry.Disabled)
                {
                    Overlay.FillRectangle(Cell, ColorRgba{ 27u, 27u, 29u, 255u }, 9.0f);
                    Overlay.StrokeRectangle(Cell, ColorRgba{ 42u, 42u, 46u, 255u }, 9.0f, 1.0f);
                    if (Hovered && !Entry.DisabledReason.empty())
                    {
                        HoveredDisabledTip = Entry.DisabledReason.c_str();
                    }
                }
                else
                {
                    Overlay.FillRectangle(Cell, Hovered ? ColorRgba{ 41u, 41u, 45u, 255u } : ColorRgba{ 32u, 32u, 35u, 255u }, 9.0f);
                    Overlay.StrokeRectangle(
                        Cell,
                        Hovered ? ColorRgba{ 86u, 86u, 94u, 255u } : ColorRgba{ 49u, 49u, 54u, 255u },
                        9.0f,
                        1.0f);
                }

                // Centered 44px vector icon in upper tile half
                const float   IconSide = 44.0f;
                const Point2D IconPos{ Cell.Center().X - IconSide * 0.5f, Cell.Y + 16.0f };
                if (Entry.Symbol != EnvironmentSymbolCategory::None)
                {
                    WorkspaceAppearance::ConstructEnvironmentSymbolIcon(Overlay, Entry.Symbol, IconPos, IconSide, TileAlpha);
                }
                else
                {
                    WorkspaceAppearance::ConstructSlotCategoryIcon(
                        Overlay,
                        Entry.FallbackIcon,
                        IconPos,
                        IconSide,
                        WorkspaceSurfaceColors::SageCollection,
                        TileAlpha);
                }

                // Optional top-right status pill ("Added", "1 / 6", "Soon")
                if (!Entry.TagText.empty())
                {
                    const float TagTextW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Medium, 8.5f, Entry.TagText);
                    const Rectangle2D TagRect{
                        Cell.Right() - TagTextW - 16.0f,
                        Cell.Y + 7.0f,
                        TagTextW + 10.0f,
                        15.0f,
                    };
                    Overlay.FillRectangle(
                        TagRect,
                        Entry.Disabled ? ColorRgba{ 36u, 36u, 39u, 255u } : ColorRgba{ 43u, 45u, 51u, 255u },
                        7.5f);
                    WorkspaceAppearance::ConstructWeightedText(
                        Overlay,
                        FontWeightClass::Medium,
                        { TagRect.X + 5.0f, TagRect.Y + 2.5f },
                        8.5f,
                        Entry.Disabled ? ColorRgba{ 138u, 138u, 144u, 255u } : ColorRgba{ 196u, 206u, 224u, 255u },
                        Entry.TagText);
                }

                // Left-aligned tile title at bottom-left (1:1 HTML 02-ConstructModalAll.png)
                const float MaxTitleW = Cell.Width - 22.0f;
                WorkspaceAppearance::ConstructTruncatedText(
                    Overlay,
                    FontWeightClass::Regular,
                    { Cell.X + 11.0f, Cell.Bottom() - 23.0f },
                    MaxTitleW,
                    11.5f,
                    Entry.Disabled ? ColorRgba{ 126u, 126u, 132u, 255u } : WorkspaceSurfaceColors::PrimaryInk,
                    Entry.Title);

                if (!Entry.Disabled && Hovered && Input.PrimaryPointer.Pressed)
                {
                    SelectConstructPreviewEntry(Entry.RegistryKey);
                }
            }
            Overlay.PopClip();

            // Step 01 Footer bar (48px height): entity count on left + Cancel button on right
            Overlay.StrokeLine(
                { Dialog.X, FooterY },
                { Dialog.Right(), FooterY },
                ColorRgba{ 40u, 40u, 44u, 255u },
                1.0f);

            char FooterCountBuf[96]{};
            std::snprintf(
                FooterCountBuf,
                sizeof(FooterCountBuf),
                "%zu %s · Native workspace",
                Filtered.size(),
                (Filtered.size() == 1u) ? "entity" : "entities");
            WorkspaceAppearance::ConstructWeightedText(
                Overlay,
                FontWeightClass::Regular,
                { Dialog.X + PadX, FooterY + 18.0f },
                11.0f,
                ColorRgba{ 138u, 138u, 144u, 255u },
                FooterCountBuf);

            const Rectangle2D StepOneCancelBtn{ Dialog.Right() - PadX - 72.0f, FooterY + 9.0f, 72.0f, 30.0f };
            const bool        StepOneCancelHov = StepOneCancelBtn.Contains(Cursor);
            Overlay.FillRectangle(StepOneCancelBtn, StepOneCancelHov ? ColorRgba{ 45u, 45u, 50u, 255u } : ColorRgba{ 35u, 35u, 39u, 255u }, 7.0f);
            Overlay.StrokeRectangle(StepOneCancelBtn, ColorRgba{ 62u, 62u, 68u, 255u }, 7.0f, 1.0f);
            const float CancelTextW = WorkspaceAppearance::MeasureWeightedTextWidth(
                Overlay, FontWeightClass::Medium, 11.0f, "Cancel");
            WorkspaceAppearance::ConstructWeightedText(
                Overlay,
                FontWeightClass::Medium,
                { StepOneCancelBtn.Center().X - CancelTextW * 0.5f, StepOneCancelBtn.Y + 8.5f },
                11.0f,
                ColorRgba{ 232u, 232u, 236u, 255u },
                "Cancel");
            if (StepOneCancelHov && Input.PrimaryPointer.Pressed)
            {
                ConstructSheetOpen = false;
            }

            // Hover tooltip for disabled Construct tiles
            if (HoveredDisabledTip != nullptr && HoveredDisabledTip[0] != '\0')
            {
                const float TipTextW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 10.0f, HoveredDisabledTip);
                const float TipW     = std::clamp(TipTextW + 18.0f, 96.0f, 260.0f);
                const Rectangle2D TipRect{
                    std::clamp(Cursor.X + 12.0f, Dialog.X + 8.0f, Dialog.Right() - TipW - 8.0f),
                    std::clamp(Cursor.Y + 14.0f, Dialog.Y + 8.0f, Dialog.Bottom() - 32.0f),
                    TipW,
                    24.0f,
                };
                Overlay.FillRectangle(TipRect, ColorRgba{ 16u, 16u, 18u, 248u }, 6.0f);
                Overlay.StrokeRectangle(TipRect, ColorRgba{ 68u, 68u, 74u, 255u }, 6.0f, 1.0f);
                WorkspaceAppearance::ConstructWeightedText(
                    Overlay,
                    FontWeightClass::Regular,
                    { TipRect.X + 9.0f, TipRect.Y + 6.5f },
                    10.0f,
                    ColorRgba{ 196u, 196u, 202u, 255u },
                    HoveredDisabledTip);
            }
        }
        else
        {
            // Step 02: 1:1 HTML Properties bar ("< Entities" + icon + inline Name input) + Inspector Preview + right-grouped Cancel / Add to scene +
            WorkspaceAppearance::ForwardInputToTextBuffer(ConstructTitleEditor, Input, Δt);

            const ConstructRegistryEntry* SelectedEntry = nullptr;
            for (const ConstructRegistryEntry& Entry : ConstructRegistry)
            {
                if (Entry.RegistryKey == ConstructSelectedKey)
                {
                    SelectedEntry = &Entry;
                    break;
                }
            }

            if (SelectedEntry == nullptr)
            {
                ConstructStage = ConstructModalStage::Entities;
            }
            else
            {
                const float PadX = 20.0f;

                // Top Step-02 identity row: "< Entities" pill + 22px icon + inline Name input box
                const float IdentityRowY = HeaderBottomY + 12.0f;
                const Rectangle2D BackBtn{ Dialog.X + PadX, IdentityRowY, 88.0f, 30.0f };
                const bool        BackHov = BackBtn.Contains(Cursor);
                Overlay.FillRectangle(BackBtn, BackHov ? ColorRgba{ 42u, 42u, 47u, 255u } : ColorRgba{ 32u, 32u, 36u, 255u }, 15.0f);
                Overlay.StrokeRectangle(BackBtn, ColorRgba{ 58u, 58u, 64u, 255u }, 15.0f, 1.0f);
                VectorIconRepository::ConstructNavigation(
                    Overlay,
                    NavigationIcon::ChevronLeft,
                    VectorIconPlacement{ BackBtn.X + 11.0f, BackBtn.Y + 9.5f, 11.0f, ColorRgba{ 212u, 212u, 218u, 255u }, 1.8f });
                WorkspaceAppearance::ConstructWeightedText(
                    Overlay,
                    FontWeightClass::Medium,
                    { BackBtn.X + 27.0f, BackBtn.Y + 8.5f },
                    11.0f,
                    ColorRgba{ 232u, 232u, 238u, 255u },
                    "Entities");
                if (BackHov && Input.PrimaryPointer.Pressed)
                {
                    ConstructStage              = ConstructModalStage::Entities;
                    ConstructTitleEditor.Active = false;
                }

                const Point2D SmallIconPos{ BackBtn.Right() + 12.0f, IdentityRowY + 4.0f };
                if (SelectedEntry->Symbol != EnvironmentSymbolCategory::None)
                {
                    WorkspaceAppearance::ConstructEnvironmentSymbolIcon(Overlay, SelectedEntry->Symbol, SmallIconPos, 22.0f, 1.0f);
                }
                else
                {
                    WorkspaceAppearance::ConstructSlotCategoryIcon(Overlay, SelectedEntry->FallbackIcon, SmallIconPos, 22.0f);
                }

                const float NameBoxX = SmallIconPos.X + 32.0f;
                const Rectangle2D NameBox{
                    NameBoxX,
                    IdentityRowY,
                    std::max(140.0f, Dialog.Right() - PadX - NameBoxX),
                    30.0f,
                };
                Overlay.FillRectangle(NameBox, ColorRgba{ 19u, 19u, 21u, 255u }, 6.0f);
                Overlay.StrokeRectangle(
                    NameBox,
                    ConstructTitleEditor.Active ? ColorRgba{ 186u, 190u, 200u, 255u } : ColorRgba{ 48u, 48u, 54u, 255u },
                    6.0f,
                    1.0f);

                if (Input.PrimaryPointer.Pressed)
                {
                    if (NameBox.Contains(Cursor))
                    {
                        if (!ConstructTitleEditor.Active)
                        {
                            ConstructTitleEditor.Active          = true;
                            ConstructTitleEditor.Caret           = ConstructTitleEditor.Length;
                            ConstructTitleEditor.SelectionAnchor = ConstructTitleEditor.Caret;
                        }
                    }
                    else if (ConstructTitleEditor.Active)
                    {
                        ConstructTitleEditor.Finalize();
                    }
                }

                const std::string_view NameView(ConstructTitleEditor.Text, ConstructTitleEditor.Length);
                const std::string_view ResolvedDisplayTitle =
                    NameView.empty() ? std::string_view(SelectedEntry->Title) : NameView;
                WorkspaceAppearance::ConstructTruncatedText(
                    Overlay,
                    FontWeightClass::Regular,
                    { NameBox.X + 12.0f, NameBox.Y + 8.5f },
                    NameBox.Width - 24.0f,
                    11.5f,
                    WorkspaceSurfaceColors::PrimaryInk,
                    ResolvedDisplayTitle);

                Overlay.StrokeLine(
                    { Dialog.X, IdentityRowY + 42.0f },
                    { Dialog.Right(), IdentityRowY + 42.0f },
                    ColorRgba{ 36u, 36u, 40u, 255u },
                    1.0f);

                // Inspector-style preview pane inside Step 02 (matching 05-ConstructStep2Properties.png)
                const float FooterH    = 52.0f;
                const float FooterY    = Dialog.Bottom() - FooterH;
                const float PreviewTop = IdentityRowY + 58.0f;
                const float InnerX     = Dialog.X + PadX + 2.0f;
                const float InnerW     = std::max(180.0f, Dialog.Width - (PadX + 2.0f) * 2.0f);

                const std::string Crumb = "Inspector / " + SelectedEntry->CategoryLabel;
                WorkspaceAppearance::ConstructWeightedText(
                    Overlay,
                    FontWeightClass::Regular,
                    { InnerX, PreviewTop },
                    10.0f,
                    ColorRgba{ 132u, 132u, 138u, 255u },
                    Crumb);

                WorkspaceAppearance::ConstructTruncatedText(
                    Overlay,
                    FontWeightClass::Light,
                    { InnerX, PreviewTop + 20.0f },
                    InnerW,
                    24.0f,
                    WorkspaceSurfaceColors::PrimaryInk,
                    ResolvedDisplayTitle);

                const std::string Subtitle = SelectedEntry->FolderCaption.empty()
                                                 ? SelectedEntry->CategoryLabel
                                                 : (SelectedEntry->CategoryLabel + " · Folder: " + SelectedEntry->FolderCaption);
                WorkspaceAppearance::ConstructWeightedText(
                    Overlay,
                    FontWeightClass::Regular,
                    { InnerX, PreviewTop + 52.0f },
                    11.0f,
                    ColorRgba{ 142u, 142u, 148u, 255u },
                    Subtitle);

                // Stepper preview pill ("1 Overview") matching HTML inspector shell
                const Rectangle2D StepCapsuleTrack{ InnerX, PreviewTop + 76.0f, InnerW, 32.0f };
                Overlay.FillRectangle(StepCapsuleTrack, ColorRgba{ 18u, 18u, 20u, 255u }, 16.0f);
                Overlay.StrokeRectangle(StepCapsuleTrack, ColorRgba{ 42u, 42u, 46u, 255u }, 16.0f, 1.0f);
                const Rectangle2D ActiveStepChip{ StepCapsuleTrack.X + 4.0f, StepCapsuleTrack.Y + 3.0f, 98.0f, 26.0f };
                Overlay.FillRectangle(ActiveStepChip, ColorRgba{ 44u, 44u, 50u, 255u }, 13.0f);
                Overlay.FillCircle({ ActiveStepChip.X + 14.0f, ActiveStepChip.Center().Y }, 8.0f, ColorRgba{ 242u, 242u, 246u, 255u });
                WorkspaceAppearance::ConstructWeightedText(
                    Overlay,
                    FontWeightClass::SemiBold,
                    { ActiveStepChip.X + 11.5f, ActiveStepChip.Y + 7.5f },
                    9.5f,
                    ColorRgba{ 20u, 20u, 22u, 255u },
                    "1");
                WorkspaceAppearance::ConstructWeightedText(
                    Overlay,
                    FontWeightClass::Medium,
                    { ActiveStepChip.X + 28.0f, ActiveStepChip.Y + 7.0f },
                    11.0f,
                    ColorRgba{ 238u, 238u, 244u, 255u },
                    "Overview");

                // Large rounded overview preview card
                const float PanelTopY = StepCapsuleTrack.Bottom() + 14.0f;
                const Rectangle2D OverviewPanel{
                    InnerX,
                    PanelTopY,
                    InnerW,
                    std::max(120.0f, FooterY - 14.0f - PanelTopY),
                };
                Overlay.FillRectangle(OverviewPanel, ColorRgba{ 29u, 29u, 32u, 255u }, 18.0f);
                Overlay.StrokeRectangle(OverviewPanel, ColorRgba{ 46u, 46u, 52u, 255u }, 18.0f, 1.0f);

                WorkspaceAppearance::ConstructWeightedText(
                    Overlay,
                    FontWeightClass::Regular,
                    { OverviewPanel.X + 18.0f, OverviewPanel.Y + 16.0f },
                    12.0f,
                    ColorRgba{ 218u, 218u, 224u, 255u },
                    SelectedEntry->Title + " overview");

                const Rectangle2D BannerWell{
                    OverviewPanel.X + 18.0f,
                    OverviewPanel.Y + 42.0f,
                    std::max(80.0f, OverviewPanel.Width - 36.0f),
                    std::max(72.0f, OverviewPanel.Height - 60.0f),
                };
                Overlay.FillRectangle(BannerWell, ColorRgba{ 21u, 24u, 31u, 255u }, 12.0f);
                Overlay.StrokeRectangle(BannerWell, ColorRgba{ 48u, 54u, 68u, 255u }, 12.0f, 1.0f);

                const Point2D BigIconPos{ BannerWell.Center().X - 32.0f, BannerWell.Center().Y - 46.0f };
                if (SelectedEntry->Symbol != EnvironmentSymbolCategory::None)
                {
                    WorkspaceAppearance::ConstructEnvironmentSymbolIcon(Overlay, SelectedEntry->Symbol, BigIconPos, 64.0f, 1.0f);
                }
                else
                {
                    WorkspaceAppearance::ConstructSlotCategoryIcon(Overlay, SelectedEntry->FallbackIcon, BigIconPos, 64.0f);
                }

                if (!SelectedEntry->Description.empty())
                {
                    const float DescW = std::min(
                        BannerWell.Width - 40.0f,
                        WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 11.5f, SelectedEntry->Description));
                    WorkspaceAppearance::ConstructTruncatedText(
                        Overlay,
                        FontWeightClass::Regular,
                        { BannerWell.Center().X - DescW * 0.5f, BannerWell.Center().Y + 28.0f },
                        BannerWell.Width - 40.0f,
                        11.5f,
                        ColorRgba{ 186u, 192u, 204u, 255u },
                        SelectedEntry->Description);
                }

                // Step 02 Footer action bar (52px height): caption left + right-grouped Cancel & Add to scene +
                Overlay.StrokeLine(
                    { Dialog.X, FooterY },
                    { Dialog.Right(), FooterY },
                    ColorRgba{ 40u, 40u, 44u, 255u },
                    1.0f);

                WorkspaceAppearance::ConstructWeightedText(
                    Overlay,
                    FontWeightClass::Regular,
                    { Dialog.X + PadX, FooterY + 20.0f },
                    11.0f,
                    ColorRgba{ 136u, 136u, 142u, 255u },
                    "Ready to construct native entity into active scene");

                const Rectangle2D AddBtn{ Dialog.Right() - PadX - 122.0f, FooterY + 10.0f, 122.0f, 32.0f };
                const Rectangle2D CancelBtn{ AddBtn.X - 8.0f - 74.0f, FooterY + 10.0f, 74.0f, 32.0f };

                const bool CancelHov = CancelBtn.Contains(Cursor);
                Overlay.FillRectangle(CancelBtn, CancelHov ? ColorRgba{ 45u, 45u, 50u, 255u } : ColorRgba{ 35u, 35u, 39u, 255u }, 7.0f);
                Overlay.StrokeRectangle(CancelBtn, ColorRgba{ 62u, 62u, 68u, 255u }, 7.0f, 1.0f);
                const float CancelW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Medium, 11.0f, "Cancel");
                WorkspaceAppearance::ConstructWeightedText(
                    Overlay,
                    FontWeightClass::Medium,
                    { CancelBtn.Center().X - CancelW * 0.5f, CancelBtn.Y + 9.5f },
                    11.0f,
                    ColorRgba{ 232u, 232u, 236u, 255u },
                    "Cancel");

                const bool AddHov = AddBtn.Contains(Cursor);
                const ColorRgba AccentStroke = ControlAppearance::Colors().Accent.Faded(AddHov ? 0.85f : 0.55f).ToRgba8();
                Overlay.FillRectangle(AddBtn, AddHov ? ColorRgba{ 50u, 52u, 58u, 255u } : ColorRgba{ 38u, 40u, 46u, 255u }, 7.0f);
                Overlay.StrokeRectangle(AddBtn, AccentStroke, 7.0f, 1.0f);
                WorkspaceAppearance::ConstructWeightedText(
                    Overlay,
                    FontWeightClass::Medium,
                    { AddBtn.X + 16.0f, AddBtn.Y + 9.5f },
                    11.0f,
                    ColorRgba{ 244u, 244u, 248u, 255u },
                    "Add to scene   +");

                if (CancelHov && Input.PrimaryPointer.Pressed)
                {
                    ConstructStage              = ConstructModalStage::Entities;
                    ConstructTitleEditor.Active = false;
                }
                else if ((AddHov && Input.PrimaryPointer.Pressed) || (Input.EnterPressed && ConstructStage == ConstructModalStage::Properties))
                {
                    const std::string_view FinalTitle = NameView.empty()
                                                            ? std::string_view(SelectedEntry->DefaultTitle.empty() ? SelectedEntry->Title : SelectedEntry->DefaultTitle)
                                                            : NameView;
                    const std::string KeyCopy(SelectedEntry->RegistryKey);
                    const std::string TitleCopy(FinalTitle);
                    ConstructSheetOpen          = false;
                    ConstructStage              = ConstructModalStage::Entities;
                    ConstructTitleEditor.Active = false;
                    if (OnConstructApply)
                    {
                        OnConstructApply(KeyCopy, TitleCopy);
                    }
                }
            }
        }

        Overlay.PopClip();
        return;
    }

    Overlay.FillRectangle(Dialog, ColorRgba{ 23, 23, 23, 254 }, 14.0f);
    Overlay.StrokeRectangle(Dialog, ColorRgba{ 58, 58, 58, 255 }, 14.0f, 1.0f);

    Overlay.PushClip(Dialog);

    // Header
    WorkspaceAppearance::ConstructConstructIcon(Overlay, { Dialog.X + 18.0f, Dialog.Y + 16.0f }, 18.0f, WorkspaceSurfaceColors::PrimaryInk);
    WorkspaceAppearance::ConstructWeightedText(Overlay, FontWeightClass::Regular, { Dialog.X + 44.0f, Dialog.Y + 16.0f }, 14.0f, WorkspaceSurfaceColors::PrimaryInk, "Construct");
    WorkspaceAppearance::ConstructWeightedText(Overlay, FontWeightClass::Regular, { Dialog.X + 118.0f, Dialog.Y + 19.0f }, 9.5f, WorkspaceSurfaceColors::FaintInk, "Ctrl+A");

    const Rectangle2D CloseBtn{ Dialog.Right() - 38.0f, Dialog.Y + 12.0f, 26.0f, 26.0f };
    if (CloseBtn.Contains(Cursor))
    {
        Overlay.FillCircle(CloseBtn.Center(), 13.0f, ColorRgba{ 44, 44, 44, 255 });
    }
    VectorIconRepository::ConstructControl(Overlay, ControlIcon::CloseCross, VectorIconPlacement{ CloseBtn.X + 6.5f, CloseBtn.Y + 6.5f, 13.0f, ColorRgba{ 168, 168, 168, 255 }, 1.85f });
    if (CloseBtn.Contains(Cursor) && Input.PrimaryPointer.Pressed)
    {
        ConstructSheetOpen = false;
    }

    if (OpenContentBrowserCallback)
    {
        const Rectangle2D BrowserBtn{ CloseBtn.X - 134.0f, Dialog.Y + 12.0f, 124.0f, 26.0f };
        const bool        BrowserHov = BrowserBtn.Contains(Cursor);
        Overlay.FillRectangle(BrowserBtn, BrowserHov ? ColorRgba{ 46, 42, 34, 255 } : ColorRgba{ 32, 32, 34, 255 }, 13.0f);
        Overlay.StrokeRectangle(BrowserBtn, BrowserHov ? WorkspaceSurfaceColors::SelectionAmber : ColorRgba{ 62, 62, 66, 255 }, 13.0f, 1.0f);
        WorkspaceAppearance::ConstructWeightedText(
            Overlay,
            FontWeightClass::Medium,
            { BrowserBtn.X + 14.0f, BrowserBtn.Y + 6.5f },
            10.5f,
            BrowserHov ? WorkspaceSurfaceColors::SelectionAmber : ColorRgba{ 214, 214, 218, 255 },
            "Content Browser");
        if (BrowserHov && Input.PrimaryPointer.Pressed)
        {
            ConstructSheetOpen = false;
            OpenContentBrowserCallback();
        }
    }

    Overlay.StrokeLine({ Dialog.X, Dialog.Y + 48.0f }, { Dialog.Right(), Dialog.Y + 48.0f }, WorkspaceSurfaceColors::HairlineLight, 1.0f);

    {
        // Generic minimal layout preserved 1:1 for WorkspacePanesValidation
        const float RailW = 128.0f;
        Overlay.StrokeLine({ Dialog.X + RailW, Dialog.Y + 48.0f }, { Dialog.X + RailW, Dialog.Bottom() }, WorkspaceSurfaceColors::HairlineLight, 1.0f);

        const std::array<std::pair<const char*, ConstructCategoryRail>, 3> Rails = {{
            { "All",          ConstructCategoryRail::All          },
            { "Items",        ConstructCategoryRail::ScenePrimitives },
            { "Organization", ConstructCategoryRail::Organization },
        }};
        for (std::size_t Idx = 0u; Idx < Rails.size(); ++Idx)
        {
            const Rectangle2D RailRow{ Dialog.X + 10.0f, Dialog.Y + 60.0f + static_cast<float>(Idx) * 32.0f, RailW - 20.0f, 28.0f };
            const bool        Active = (ConstructRail == Rails[Idx].second);
            if (Active || RailRow.Contains(Cursor))
            {
                Overlay.FillRectangle(RailRow, Active ? ColorRgba{ 44, 44, 44, 255 } : ColorRgba{ 33, 33, 33, 255 }, 8.0f);
            }
            WorkspaceAppearance::ConstructWeightedText(
                Overlay,
                FontWeightClass::Regular,
                { RailRow.X + 10.0f, RailRow.Y + 7.5f },
                11.0f,
                Active ? WorkspaceSurfaceColors::PrimaryInk : ColorRgba{ 158, 158, 158, 255 },
                Rails[Idx].first);
            if (RailRow.Contains(Cursor) && Input.PrimaryPointer.Pressed)
            {
                ConstructRail = Rails[Idx].second;
            }
        }

        const float    GridX    = Dialog.X + RailW + 14.0f;
        const float    GridW    = std::max(96.0f, Dialog.Right() - 14.0f - GridX);
        const float    CellGap  = 10.0f;
        const uint32_t Columns  = std::max(1u, static_cast<uint32_t>((GridW + CellGap) / (108.0f + CellGap)));
        const float    TileSide = std::floor((GridW - static_cast<float>(Columns - 1u) * CellGap) / static_cast<float>(Columns));

        struct ConstructEntryView
        {
            std::string_view      Label;
            std::string_view      Caption;
            ConstructSlotCategory Category;
            int32_t               TemplateIndex;
        };
        std::vector<ConstructEntryView> Choices{};

        if (ConstructRail != ConstructCategoryRail::Organization)
        {
            if (AttachedOutliner != nullptr)
            {
                const auto Templates = AttachedOutliner->QueryConstructTemplates();
                for (std::size_t Idx = 0u; Idx < Templates.size(); ++Idx)
                {
                    if (CaseInsensitiveMatch(Templates[Idx].DropdownLabel, std::string_view(ConstructSearchEditor.Text, ConstructSearchEditor.Length)))
                    {
                        Choices.push_back({ Templates[Idx].DropdownLabel, Templates[Idx].CategoryTitle, Templates[Idx].Category, static_cast<int32_t>(Idx) });
                    }
                }
            }
            else
            {
                Choices.push_back({ "Add Item 1", "Type 1", ConstructSlotCategory::GeometryVolume, 0 });
                Choices.push_back({ "Add Item 2", "Type 2", ConstructSlotCategory::LayerGroup, 1 });
                Choices.push_back({ "Add Item 3", "Type 3", ConstructSlotCategory::PointLuminaire, 2 });
                Choices.push_back({ "Add Item 4", "Type 4", ConstructSlotCategory::OpticsCamera, 3 });
            }
        }
        if (ConstructRail != ConstructCategoryRail::ScenePrimitives)
        {
            Choices.push_back({ "+ Add Folder", "Collection", ConstructSlotCategory::Folder, -1 });
        }

        for (std::size_t Idx = 0u; Idx < Choices.size(); ++Idx)
        {
            const uint32_t Col   = static_cast<uint32_t>(Idx) % Columns;
            const uint32_t Row   = static_cast<uint32_t>(Idx) / Columns;
            const float    CellX = GridX + static_cast<float>(Col) * (TileSide + CellGap);
            const float    CellY = Dialog.Y + 60.0f + static_cast<float>(Row) * (TileSide + CellGap);
            if (CellY + TileSide > Dialog.Bottom() - 8.0f)
            {
                break;
            }
            const Rectangle2D Cell{ CellX, CellY, TileSide, TileSide };
            const bool        Hovered = Cell.Contains(Cursor);

            Overlay.FillRectangle(Cell, Hovered ? ColorRgba{ 43, 43, 43, 255 } : ColorRgba{ 32, 32, 32, 255 }, 12.0f);
            Overlay.StrokeRectangle(Cell, Hovered ? WorkspaceSurfaceColors::SelectionAmber : ColorRgba{ 58, 58, 58, 255 }, 12.0f, 1.0f);

            const float IconSide = std::clamp(TileSide * 0.38f, 28.0f, 46.0f);
            WorkspaceAppearance::ConstructSlotCategoryIcon(
                Overlay,
                Choices[Idx].Category,
                { Cell.Center().X - IconSide * 0.5f, Cell.Y + TileSide * 0.16f },
                IconSide);

            const float LabelMaxW = TileSide - 14.0f;
            const float LabelW    = std::min(
                LabelMaxW,
                WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 11.5f, Choices[Idx].Label));
            WorkspaceAppearance::ConstructTruncatedText(
                Overlay,
                FontWeightClass::Regular,
                { Cell.Center().X - LabelW * 0.5f, Cell.Bottom() - 34.0f },
                LabelMaxW,
                11.5f,
                WorkspaceSurfaceColors::PrimaryInk,
                Choices[Idx].Label);

            const float CapW = std::min(
                LabelMaxW,
                WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 9.0f, Choices[Idx].Caption));
            WorkspaceAppearance::ConstructTruncatedText(
                Overlay,
                FontWeightClass::Regular,
                { Cell.Center().X - CapW * 0.5f, Cell.Bottom() - 18.0f },
                LabelMaxW,
                9.0f,
                WorkspaceSurfaceColors::MutedInk,
                Choices[Idx].Caption);

            if (Hovered && Input.PrimaryPointer.Pressed)
            {
                if (AttachedOutliner != nullptr)
                {
                    if (Choices[Idx].TemplateIndex >= 0)
                    {
                        AttachedOutliner->ConstructFromTemplate(static_cast<uint32_t>(Choices[Idx].TemplateIndex));
                    }
                    else
                    {
                        AttachedOutliner->ConstructFolder("Folder");
                    }
                }
                ConstructSheetOpen = false;
            }
        }

        Overlay.PopClip();
        return;
    }
}

void ViewportPanel::RenderSettingsSheet(
    PixelSpace&             Overlay,
    Rectangle2D             Bounds,
    Point2D                 GearButtonRightBottom,
    const PaneInputReading& Input)
{
    const float SheetW = 286.0f;
    // Dedicated Render Settings panel: height adapts cleanly to both active section and active render engine.
    const uint32_t ActiveEngine = DisplaySettings.RenderEngineIndex;
    const float RenderSecH = (ActiveEngine == 0u) ? 356.0f
                           : (ActiveEngine >= 4u) ? 344.0f
                           : (ActiveEngine == 2u) ? 592.0f
                           : 560.0f;
    const float LightsSecH = (ActiveEngine == 2u) ? 236.0f
                           : (ActiveEngine == 1u || ActiveEngine == 3u) ? 168.0f
                           : 146.0f;
    const std::array<float, 5> SectionHeights = {{ RenderSecH, LightsSecH, 240.0f, 360.0f, 380.0f }};
    const float SheetH = std::min(
        SectionHeights[std::min(4u, RenderSettingsSection)],
        std::max(146.0f, Bounds.Height - 22.0f));
    const float SheetX = std::clamp(GearButtonRightBottom.X - SheetW, Bounds.X + 10.0f, std::max(Bounds.X + 10.0f, Bounds.Right() - SheetW - 10.0f));
    const float SheetY = GearButtonRightBottom.Y + 6.0f;
    const Rectangle2D Sheet{ SheetX, SheetY, SheetW, SheetH };

    const Point2D Cursor{ Input.PrimaryPointer.X, Input.PrimaryPointer.Y };
    Overlay.FillRectangle(Sheet, WorkspaceSurfaceColors::OverlaySheet, 16.0f);
    Overlay.StrokeRectangle(Sheet, ColorRgba{ 255, 255, 255, 30 }, 16.0f, 1.0f);

    WorkspaceAppearance::ConstructWeightedText(
        Overlay,
        FontWeightClass::Medium,
        { Sheet.X + 16.0f, Sheet.Y + 14.0f },
        9.5f,
        ColorRgba{ 138, 138, 138, 255 },
        "RENDER SETTINGS");

    // Section pills mirror the Render header menu (switch sections without reopening it)
    {
        constexpr std::array<const char*, 5> SectionLabels = {{ "Render", "Lights", "PT", "Nanite", "Sky" }};
        const float PillW = (SheetW - 32.0f - 16.0f) / 5.0f;
        for (uint32_t SecIdx = 0u; SecIdx < 5u; ++SecIdx)
        {
            const Rectangle2D Pill{ Sheet.X + 16.0f + static_cast<float>(SecIdx) * (PillW + 4.0f), Sheet.Y + 32.0f, PillW, 20.0f };
            const bool Active = (RenderSettingsSection == SecIdx);
            Overlay.FillRectangle(Pill, Active ? ColorRgba{ 62, 62, 62, 255 } : ColorRgba{ 36, 36, 36, 255 }, 10.0f);
            Overlay.StrokeRectangle(Pill, Active ? WorkspaceSurfaceColors::PreviewGoldInk : ColorRgba{ 255, 255, 255, 16 }, 10.0f, 1.0f);
            const float TW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 8.5f, SectionLabels[SecIdx]);
            WorkspaceAppearance::ConstructWeightedText(
                Overlay, FontWeightClass::Regular, { Pill.Center().X - TW * 0.5f, Pill.Y + 5.0f }, 8.5f,
                Active ? WorkspaceSurfaceColors::PrimaryInk : ColorRgba{ 150, 150, 150, 255 }, SectionLabels[SecIdx]);
            if (Pill.Contains(Cursor) && Input.PrimaryPointer.Pressed)
            {
                RenderSettingsSection = SecIdx;
            }
        }
    }

    // Quality tier capsules (Low / Med / Std / High / Ultra) [Section: Renderer]
    float RowY = Sheet.Y + 62.0f;
    if (RenderSettingsSection == 0u)
    {
        constexpr std::array<const char*, 5> ShortLabels = {{ "Low", "Med", "Std", "High", "Ultra" }};
        const float CapsuleW = (Sheet.Width - 32.0f - 16.0f) / 5.0f;
        for (uint32_t Tier = 0u; Tier < 5u; ++Tier)
        {
            const Rectangle2D Capsule{ Sheet.X + 16.0f + static_cast<float>(Tier) * (CapsuleW + 4.0f), RowY, CapsuleW, 24.0f };
            const bool        Active = (DisplaySettings.QualityTier == Tier);
            Overlay.FillRectangle(Capsule, Active ? ColorRgba{ 62, 62, 62, 255 } : ColorRgba{ 36, 36, 36, 255 }, 12.0f);
            Overlay.StrokeRectangle(Capsule, Active ? WorkspaceSurfaceColors::PreviewGoldInk : ColorRgba{ 255, 255, 255, 16 }, 12.0f, 1.0f);
            const float TW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 9.5f, ShortLabels[Tier]);
            WorkspaceAppearance::ConstructWeightedText(
                Overlay,
                FontWeightClass::Regular,
                { Capsule.Center().X - TW * 0.5f, Capsule.Y + 6.0f },
                9.5f,
                Active ? WorkspaceSurfaceColors::PrimaryInk : ColorRgba{ 162, 162, 162, 255 },
                ShortLabels[Tier]);
            if (Capsule.Contains(Cursor) && Input.PrimaryPointer.Pressed)
            {
                DisplaySettings.QualityTier = Tier;
            }
        }
        RowY += 36.0f;
    }

    const bool AnyDropdownOpen = (EngineDropdownOpen || ShadowDropdownOpen || SurfelTierDropdownOpen || DebugDropdownOpen);

    // ExclusiveSelector rows for Global Illumination, Reflections, Anti-Aliasing, Raytracing
    auto ConstructToggleRow = [&](const char* Label, bool& ToggleRef)
    {
        WorkspaceAppearance::ConstructWeightedText(
            Overlay,
            FontWeightClass::Regular,
            { Sheet.X + 16.0f, RowY + 5.0f },
            11.5f,
            WorkspaceSurfaceColors::SecondaryInk,
            Label);
        const Rectangle2D SwitchRect{ Sheet.Right() - 16.0f - 44.0f, RowY + 1.0f, 44.0f, 22.0f };
        ControlPointer Ptr = Input.PrimaryPointer;
        if (AnyDropdownOpen) Ptr.Enabled = false;
        if (ExclusiveSelector::ConstructCompact(Overlay, SwitchRect, ToggleRef, Ptr, 1.0f).Clicked)
        {
            ToggleRef = !ToggleRef;
        }
        RowY += 32.0f;
    };

    if (RenderSettingsSection == 0u)
    {
    const bool IsMatCap      = (DisplaySettings.RenderEngineIndex == 0u);
    const bool IsSurfelGi    = (DisplaySettings.RenderEngineIndex == 2u);
    const bool IsPathTracer  = (DisplaySettings.RenderEngineIndex >= 4u);
    const bool IsDirectOrHi  = (DisplaySettings.RenderEngineIndex == 1u || DisplaySettings.RenderEngineIndex == 3u);

    if (IsMatCap)
    {
        // MatCap only uses studio clay/ceramic/metallic/normal shading (no lighting/shadows/GI/GTAO/reflections)
        WorkspaceAppearance::ConstructWeightedText(
            Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 5.0f }, 11.5f,
            WorkspaceSurfaceColors::SecondaryInk, "MatCap");
        constexpr std::array<const char*, 4> MatcapLabels = {{ "Clay", "Ceram", "Metal", "Norm" }};
        const float GroupW   = 176.0f;
        const float CapsuleW = (GroupW - 12.0f) / 4.0f;
        const float GroupX   = Sheet.Right() - 16.0f - GroupW;
        for (uint32_t Idx = 0u; Idx < 4u; ++Idx)
        {
            const Rectangle2D Capsule{ GroupX + static_cast<float>(Idx) * (CapsuleW + 4.0f), RowY + 1.0f, CapsuleW, 22.0f };
            const bool        Active = ((DisplaySettings.MatcapChannelIndex % 4u) == Idx);
            Overlay.FillRectangle(Capsule, Active ? ColorRgba{ 62, 62, 62, 255 } : ColorRgba{ 36, 36, 36, 255 }, 11.0f);
            Overlay.StrokeRectangle(Capsule, Active ? WorkspaceSurfaceColors::PreviewGoldInk : ColorRgba{ 255, 255, 255, 16 }, 11.0f, 1.0f);
            const float TW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 8.8f, MatcapLabels[Idx]);
            WorkspaceAppearance::ConstructWeightedText(
                Overlay, FontWeightClass::Regular, { Capsule.Center().X - TW * 0.5f, Capsule.Y + 5.5f }, 8.8f,
                Active ? WorkspaceSurfaceColors::PrimaryInk : ColorRgba{ 162, 162, 162, 255 }, MatcapLabels[Idx]);
            if (!AnyDropdownOpen && Capsule.Contains(Cursor) && Input.PrimaryPointer.Pressed)
            {
                DisplaySettings.MatcapChannelIndex = Idx;
            }
        }
        RowY += 32.0f;
    }
    else if (IsSurfelGi)
    {
        // 3D Surfel GI native controls only (no unused OpenPBR AA/Raytracing switches)
        ConstructToggleRow("Reflections", DisplaySettings.ReflectionsEnabled);

        WorkspaceAppearance::ConstructWeightedText(
            Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 5.0f }, 11.5f,
            WorkspaceSurfaceColors::SecondaryInk, "Refl Method");
        constexpr std::array<const char*, 3> ReflLabels = {{ "GI 1/2", "BVH Full", "GI Fast" }};
        const float GroupW   = 156.0f;
        const float CapsuleW = (GroupW - 8.0f) / 3.0f;
        const float GroupX   = Sheet.Right() - 16.0f - GroupW;
        for (uint32_t ModeIdx = 0u; ModeIdx < 3u; ++ModeIdx)
        {
            const Rectangle2D Capsule{ GroupX + static_cast<float>(ModeIdx) * (CapsuleW + 4.0f), RowY + 1.0f, CapsuleW, 22.0f };
            const bool        Active = ((DisplaySettings.SurfelReflectionMethodIndex % 3u) == ModeIdx);
            Overlay.FillRectangle(Capsule, Active ? ColorRgba{ 62, 62, 62, 255 } : ColorRgba{ 36, 36, 36, 255 }, 11.0f);
            Overlay.StrokeRectangle(Capsule, Active ? WorkspaceSurfaceColors::PreviewGoldInk : ColorRgba{ 255, 255, 255, 16 }, 11.0f, 1.0f);
            const float TW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 9.0f, ReflLabels[ModeIdx]);
            WorkspaceAppearance::ConstructWeightedText(
                Overlay, FontWeightClass::Regular, { Capsule.Center().X - TW * 0.5f, Capsule.Y + 5.5f }, 9.0f,
                Active ? WorkspaceSurfaceColors::PrimaryInk : ColorRgba{ 162, 162, 162, 255 }, ReflLabels[ModeIdx]);
            if (!AnyDropdownOpen && Capsule.Contains(Cursor) && Input.PrimaryPointer.Pressed)
            {
                DisplaySettings.SurfelReflectionMethodIndex = ModeIdx;
            }
        }
        RowY += 32.0f;

        WorkspaceAppearance::ConstructWeightedText(
            Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 5.0f }, 11.5f,
            WorkspaceSurfaceColors::SecondaryInk, "Direct Light");
        constexpr std::array<const char*, 3> DirectLabels = {{ "4-Tier", "Exact", "Fast" }};
        for (uint32_t ModeIdx = 0u; ModeIdx < 3u; ++ModeIdx)
        {
            const Rectangle2D Capsule{ GroupX + static_cast<float>(ModeIdx) * (CapsuleW + 4.0f), RowY + 1.0f, CapsuleW, 22.0f };
            const bool        Active = ((DisplaySettings.SurfelDirectLightingIndex % 3u) == ModeIdx);
            Overlay.FillRectangle(Capsule, Active ? ColorRgba{ 62, 62, 62, 255 } : ColorRgba{ 36, 36, 36, 255 }, 11.0f);
            Overlay.StrokeRectangle(Capsule, Active ? WorkspaceSurfaceColors::PreviewGoldInk : ColorRgba{ 255, 255, 255, 16 }, 11.0f, 1.0f);
            const float TW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 9.0f, DirectLabels[ModeIdx]);
            WorkspaceAppearance::ConstructWeightedText(
                Overlay, FontWeightClass::Regular, { Capsule.Center().X - TW * 0.5f, Capsule.Y + 5.5f }, 9.0f,
                Active ? WorkspaceSurfaceColors::PrimaryInk : ColorRgba{ 162, 162, 162, 255 }, DirectLabels[ModeIdx]);
            if (!AnyDropdownOpen && Capsule.Contains(Cursor) && Input.PrimaryPointer.Pressed)
            {
                DisplaySettings.SurfelDirectLightingIndex = ModeIdx;
            }
        }
        RowY += 32.0f;

        ConstructToggleRow("Hi-Z GTAO", DisplaySettings.HiZGtaoEnabled);
        if (DisplaySettings.HiZGtaoEnabled)
        {
            WorkspaceAppearance::ConstructWeightedText(
                Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 5.0f }, 11.5f,
                WorkspaceSurfaceColors::SecondaryInk, "GTAO Strength");
            constexpr std::array<const char*, 4> StrLabels = {{ "0.5", "1.0", "1.5", "2.0" }};
            constexpr std::array<float, 4>       StrValues = {{ 0.5f, 1.0f, 1.5f, 2.0f }};
            const float StrGroupW   = 172.0f;
            const float StrCapsuleW = (StrGroupW - 12.0f) / 4.0f;
            const float StrGroupX   = Sheet.Right() - 16.0f - StrGroupW;
            for (uint32_t Idx = 0u; Idx < 4u; ++Idx)
            {
                const Rectangle2D Capsule{ StrGroupX + static_cast<float>(Idx) * (StrCapsuleW + 4.0f), RowY + 1.0f, StrCapsuleW, 22.0f };
                const bool        Active = (std::fabs(DisplaySettings.HiZGtaoStrength - StrValues[Idx]) < 0.01f);
                Overlay.FillRectangle(Capsule, Active ? ColorRgba{ 62, 62, 62, 255 } : ColorRgba{ 36, 36, 36, 255 }, 11.0f);
                Overlay.StrokeRectangle(Capsule, Active ? WorkspaceSurfaceColors::PreviewGoldInk : ColorRgba{ 255, 255, 255, 16 }, 11.0f, 1.0f);
                const float TW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 9.0f, StrLabels[Idx]);
                WorkspaceAppearance::ConstructWeightedText(
                    Overlay, FontWeightClass::Regular, { Capsule.Center().X - TW * 0.5f, Capsule.Y + 5.0f }, 9.0f,
                    Active ? WorkspaceSurfaceColors::PrimaryInk : ColorRgba{ 162, 162, 162, 255 }, StrLabels[Idx]);
                if (!AnyDropdownOpen && Capsule.Contains(Cursor) && Input.PrimaryPointer.Pressed)
                {
                    DisplaySettings.HiZGtaoStrength = StrValues[Idx];
                }
            }
            RowY += 32.0f;
        }
        ConstructToggleRow("Contact Crevice Ray", DisplaySettings.SurfelContactRayEnabled);
        ConstructToggleRow("Freeze GI (0 ms)",    DisplaySettings.SurfelFreezeRadiosity);
    }
    else if (IsDirectOrHi)
    {
        ConstructToggleRow("Reflections",         DisplaySettings.ReflectionsEnabled);
        ConstructToggleRow("Anti-aliasing",       DisplaySettings.AntiAliasingEnabled);
        ConstructToggleRow("Raytracing",          DisplaySettings.RaytracingEnabled);
        ConstructToggleRow("Hi-Z GTAO",           DisplaySettings.HiZGtaoEnabled);
        if (DisplaySettings.HiZGtaoEnabled)
        {
            WorkspaceAppearance::ConstructWeightedText(
                Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 5.0f }, 11.5f,
                WorkspaceSurfaceColors::SecondaryInk, "GTAO Strength");
            constexpr std::array<const char*, 4> StrLabels = {{ "0.5", "1.0", "1.5", "2.0" }};
            constexpr std::array<float, 4>       StrValues = {{ 0.5f, 1.0f, 1.5f, 2.0f }};
            const float StrGroupW   = 172.0f;
            const float StrCapsuleW = (StrGroupW - 12.0f) / 4.0f;
            const float StrGroupX   = Sheet.Right() - 16.0f - StrGroupW;
            for (uint32_t Idx = 0u; Idx < 4u; ++Idx)
            {
                const Rectangle2D Capsule{ StrGroupX + static_cast<float>(Idx) * (StrCapsuleW + 4.0f), RowY + 1.0f, StrCapsuleW, 22.0f };
                const bool        Active = (std::fabs(DisplaySettings.HiZGtaoStrength - StrValues[Idx]) < 0.01f);
                Overlay.FillRectangle(Capsule, Active ? ColorRgba{ 62, 62, 62, 255 } : ColorRgba{ 36, 36, 36, 255 }, 11.0f);
                Overlay.StrokeRectangle(Capsule, Active ? WorkspaceSurfaceColors::PreviewGoldInk : ColorRgba{ 255, 255, 255, 16 }, 11.0f, 1.0f);
                const float TW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 9.0f, StrLabels[Idx]);
                WorkspaceAppearance::ConstructWeightedText(
                    Overlay, FontWeightClass::Regular, { Capsule.Center().X - TW * 0.5f, Capsule.Y + 5.0f }, 9.0f,
                    Active ? WorkspaceSurfaceColors::PrimaryInk : ColorRgba{ 162, 162, 162, 255 }, StrLabels[Idx]);
                if (!AnyDropdownOpen && Capsule.Contains(Cursor) && Input.PrimaryPointer.Pressed)
                {
                    DisplaySettings.HiZGtaoStrength = StrValues[Idx];
                }
            }
            RowY += 32.0f;
        }

        bool BvhRefl = (DisplaySettings.ReflectionSourceIndex == 0u);
        WorkspaceAppearance::ConstructWeightedText(
            Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 5.0f }, 11.5f,
            WorkspaceSurfaceColors::SecondaryInk, "CWBVH8 Specular Trace");
        const Rectangle2D SwitchRect{ Sheet.Right() - 16.0f - 44.0f, RowY + 1.0f, 44.0f, 22.0f };
        ControlPointer Ptr = Input.PrimaryPointer;
        if (AnyDropdownOpen) Ptr.Enabled = false;
        if (ExclusiveSelector::ConstructCompact(Overlay, SwitchRect, BvhRefl, Ptr, 1.0f).Clicked)
        {
            DisplaySettings.ReflectionSourceIndex = BvhRefl ? 1u : 0u;
        }
        RowY += 32.0f;
    }
    else if (IsPathTracer)
    {
        WorkspaceAppearance::ConstructWeightedText(
            Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 4.0f }, 10.0f,
            ColorRgba{ 152, 156, 164, 255 }, "Physical MIS PT active (SPP & bounces in PT tab).");
        RowY += 24.0f;
    }

    // Trace Resolution capsules (Full / 1/2 / 1/4) for all render engines
    {
        WorkspaceAppearance::ConstructWeightedText(
            Overlay,
            FontWeightClass::Regular,
            { Sheet.X + 16.0f, RowY + 5.0f },
            11.5f,
            WorkspaceSurfaceColors::SecondaryInk,
            "Trace Res");

        constexpr std::array<const char*, 3> TraceLabels = {{ "Full", "1/2", "1/4" }};
        const float GroupW   = 138.0f;
        const float CapsuleW = (GroupW - 8.0f) / 3.0f;
        const float GroupX   = Sheet.Right() - 16.0f - GroupW;
        for (uint32_t ResIdx = 0u; ResIdx < 3u; ++ResIdx)
        {
            const Rectangle2D Capsule{ GroupX + static_cast<float>(ResIdx) * (CapsuleW + 4.0f), RowY + 1.0f, CapsuleW, 22.0f };
            const bool        Active = ((DisplaySettings.TraceResolutionIndex % 3u) == ResIdx);
            Overlay.FillRectangle(Capsule, Active ? ColorRgba{ 62, 62, 62, 255 } : ColorRgba{ 36, 36, 36, 255 }, 11.0f);
            Overlay.StrokeRectangle(Capsule, Active ? WorkspaceSurfaceColors::PreviewGoldInk : ColorRgba{ 255, 255, 255, 16 }, 11.0f, 1.0f);
            const float TW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 9.5f, TraceLabels[ResIdx]);
            WorkspaceAppearance::ConstructWeightedText(
                Overlay,
                FontWeightClass::Regular,
                { Capsule.Center().X - TW * 0.5f, Capsule.Y + 5.0f },
                9.5f,
                Active ? WorkspaceSurfaceColors::PrimaryInk : ColorRgba{ 162, 162, 162, 255 },
                TraceLabels[ResIdx]);
            if (!AnyDropdownOpen && Capsule.Contains(Cursor) && Input.PrimaryPointer.Pressed)
            {
                DisplaySettings.TraceResolutionIndex = ResIdx;
            }
        }
        RowY += 32.0f;
    }

    } // Section: Renderer (toggles)

    if (RenderSettingsSection == 2u)
    {
    // Progressive PT convergence (only on Path Tracer engines): target spp + per-frame batch
    if (DisplaySettings.RenderEngineIndex == 4u || DisplaySettings.RenderEngineIndex == 5u)
    {
        auto ConstructSppRow = [&](const char* Label, const char* const* Labels, const uint32_t* Values, uint32_t Count, uint32_t& Target)
        {
            WorkspaceAppearance::ConstructWeightedText(
                Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 5.0f }, 11.5f,
                WorkspaceSurfaceColors::SecondaryInk, Label);
            const float GroupW   = 204.0f;
            const float CapsuleW = (GroupW - static_cast<float>(Count - 1u) * 4.0f) / static_cast<float>(Count);
            const float GroupX   = Sheet.Right() - 16.0f - GroupW;
            for (uint32_t Idx = 0u; Idx < Count; ++Idx)
            {
                const Rectangle2D Capsule{ GroupX + static_cast<float>(Idx) * (CapsuleW + 4.0f), RowY + 1.0f, CapsuleW, 22.0f };
                const bool        Active = (Target == Values[Idx]);
                Overlay.FillRectangle(Capsule, Active ? ColorRgba{ 62, 62, 62, 255 } : ColorRgba{ 36, 36, 36, 255 }, 11.0f);
                Overlay.StrokeRectangle(Capsule, Active ? WorkspaceSurfaceColors::PreviewGoldInk : ColorRgba{ 255, 255, 255, 16 }, 11.0f, 1.0f);
                const float TW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 9.0f, Labels[Idx]);
                WorkspaceAppearance::ConstructWeightedText(
                    Overlay, FontWeightClass::Regular, { Capsule.Center().X - TW * 0.5f, Capsule.Y + 5.0f }, 9.0f,
                    Active ? WorkspaceSurfaceColors::PrimaryInk : ColorRgba{ 162, 162, 162, 255 }, Labels[Idx]);
                if (!AnyDropdownOpen && Capsule.Contains(Cursor) && Input.PrimaryPointer.Pressed)
                {
                    Target = Values[Idx];
                }
            }
            RowY += 32.0f;
        };
        constexpr std::array<const char*, 6> TargetLabels = {{ "64", "128", "256", "512", "1024", "Inf" }};
        constexpr std::array<uint32_t, 6>    TargetValues = {{ 64u, 128u, 256u, 512u, 1024u, 0u }};
        ConstructSppRow("PT Target SPP", TargetLabels.data(), TargetValues.data(), 6u, DisplaySettings.PathTraceTargetSpp);
        constexpr std::array<const char*, 4> BatchLabels = {{ "1", "2", "4", "8" }};
        constexpr std::array<uint32_t, 4>    BatchValues = {{ 1u, 2u, 4u, 8u }};
        ConstructSppRow("PT Batch / Frame", BatchLabels.data(), BatchValues.data(), 4u, DisplaySettings.PathTraceBatchSpp);
    }

    if (DisplaySettings.RenderEngineIndex != 4u && DisplaySettings.RenderEngineIndex != 5u)
    {
        WorkspaceAppearance::ConstructWeightedText(
            Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 5.0f }, 10.5f,
            WorkspaceSurfaceColors::SecondaryInk, "Select a Path Tracer engine");
        WorkspaceAppearance::ConstructWeightedText(
            Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 22.0f }, 10.5f,
            WorkspaceSurfaceColors::SecondaryInk, "(Renderer section) for SPP controls.");
        RowY += 48.0f;
    }
    } // Section: Path Tracing

    if (RenderSettingsSection == 3u)
    {
    // Nanite-like cluster LOD: viewport traces the per-camera LOD cut instead of full-res geometry
    {
        WorkspaceAppearance::ConstructWeightedText(
            Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 5.0f }, 11.5f,
            WorkspaceSurfaceColors::SecondaryInk, "Nanite LOD");
        constexpr std::array<const char*, 2> LodLabels = {{ "Off", "On" }};
        const float GroupW   = 102.0f;
        const float CapsuleW = (GroupW - 4.0f) / 2.0f;
        const float GroupX   = Sheet.Right() - 16.0f - GroupW;
        for (uint32_t Idx = 0u; Idx < 2u; ++Idx)
        {
            const Rectangle2D Capsule{ GroupX + static_cast<float>(Idx) * (CapsuleW + 4.0f), RowY + 1.0f, CapsuleW, 22.0f };
            const bool        Active = (DisplaySettings.ClusterLodEnabled == (Idx == 1u));
            Overlay.FillRectangle(Capsule, Active ? ColorRgba{ 62, 62, 62, 255 } : ColorRgba{ 36, 36, 36, 255 }, 11.0f);
            Overlay.StrokeRectangle(Capsule, Active ? WorkspaceSurfaceColors::PreviewGoldInk : ColorRgba{ 255, 255, 255, 16 }, 11.0f, 1.0f);
            const float TW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 9.0f, LodLabels[Idx]);
            WorkspaceAppearance::ConstructWeightedText(
                Overlay, FontWeightClass::Regular, { Capsule.Center().X - TW * 0.5f, Capsule.Y + 5.0f }, 9.0f,
                Active ? WorkspaceSurfaceColors::PrimaryInk : ColorRgba{ 162, 162, 162, 255 }, LodLabels[Idx]);
            if (!AnyDropdownOpen && Capsule.Contains(Cursor) && Input.PrimaryPointer.Pressed)
            {
                DisplaySettings.ClusterLodEnabled = (Idx == 1u);
            }
        }
        RowY += 32.0f;

        if (DisplaySettings.ClusterLodEnabled)
        {
            WorkspaceAppearance::ConstructWeightedText(
                Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 5.0f }, 11.5f,
                WorkspaceSurfaceColors::SecondaryInk, "LOD Error (px)");
            constexpr std::array<const char*, 4> ErrLabels = {{ "0.5", "1.25", "2.5", "5" }};
            constexpr std::array<float, 4>       ErrValues = {{ 0.5f, 1.25f, 2.5f, 5.0f }};
            const float ErrGroupW   = 204.0f;
            const float ErrCapsuleW = (ErrGroupW - 12.0f) / 4.0f;
            const float ErrGroupX   = Sheet.Right() - 16.0f - ErrGroupW;
            for (uint32_t Idx = 0u; Idx < 4u; ++Idx)
            {
                const Rectangle2D Capsule{ ErrGroupX + static_cast<float>(Idx) * (ErrCapsuleW + 4.0f), RowY + 1.0f, ErrCapsuleW, 22.0f };
                const bool        Active = (std::fabs(DisplaySettings.ClusterLodPixelError - ErrValues[Idx]) < 0.01f);
                Overlay.FillRectangle(Capsule, Active ? ColorRgba{ 62, 62, 62, 255 } : ColorRgba{ 36, 36, 36, 255 }, 11.0f);
                Overlay.StrokeRectangle(Capsule, Active ? WorkspaceSurfaceColors::PreviewGoldInk : ColorRgba{ 255, 255, 255, 16 }, 11.0f, 1.0f);
                const float TW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 9.0f, ErrLabels[Idx]);
                WorkspaceAppearance::ConstructWeightedText(
                    Overlay, FontWeightClass::Regular, { Capsule.Center().X - TW * 0.5f, Capsule.Y + 5.0f }, 9.0f,
                    Active ? WorkspaceSurfaceColors::PrimaryInk : ColorRgba{ 162, 162, 162, 255 }, ErrLabels[Idx]);
                if (!AnyDropdownOpen && Capsule.Contains(Cursor) && Input.PrimaryPointer.Pressed)
                {
                    DisplaySettings.ClusterLodPixelError = ErrValues[Idx];
                }
            }
            RowY += 32.0f;

            WorkspaceAppearance::ConstructWeightedText(
                Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 5.0f }, 11.5f,
                WorkspaceSurfaceColors::SecondaryInk, "Force LOD");
            constexpr std::array<const char*, 6> ForceLabels = {{ "Auto", "L0", "L1", "L2", "L3", "L4" }};
            constexpr std::array<int32_t, 6>     ForceLevels = {{ -1, 0, 1, 2, 3, 4 }};
            const float ForceGroupW   = 186.0f;
            const float ForceCapsuleW = (ForceGroupW - 20.0f) / 6.0f;
            const float ForceGroupX   = Sheet.Right() - 16.0f - ForceGroupW;
            for (uint32_t Idx = 0u; Idx < 6u; ++Idx)
            {
                const Rectangle2D Capsule{ ForceGroupX + static_cast<float>(Idx) * (ForceCapsuleW + 4.0f), RowY + 1.0f, ForceCapsuleW, 22.0f };
                const bool        Active = (DisplaySettings.ClusterForcedLodLevel == ForceLevels[Idx]);
                Overlay.FillRectangle(Capsule, Active ? ColorRgba{ 62, 62, 62, 255 } : ColorRgba{ 36, 36, 36, 255 }, 11.0f);
                Overlay.StrokeRectangle(Capsule, Active ? WorkspaceSurfaceColors::PreviewGoldInk : ColorRgba{ 255, 255, 255, 16 }, 11.0f, 1.0f);
                const float TW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 8.5f, ForceLabels[Idx]);
                WorkspaceAppearance::ConstructWeightedText(
                    Overlay, FontWeightClass::Regular, { Capsule.Center().X - TW * 0.5f, Capsule.Y + 5.5f }, 8.5f,
                    Active ? WorkspaceSurfaceColors::PrimaryInk : ColorRgba{ 162, 162, 162, 255 }, ForceLabels[Idx]);
                if (!AnyDropdownOpen && Capsule.Contains(Cursor) && Input.PrimaryPointer.Pressed)
                {
                    DisplaySettings.ClusterForcedLodLevel = ForceLevels[Idx];
                }
            }
            RowY += 32.0f;
        }

        WorkspaceAppearance::ConstructWeightedText(
            Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 5.0f }, 11.5f,
            WorkspaceSurfaceColors::SecondaryInk, "Wireframe");
        constexpr std::array<const char*, 2> WireLabels = {{ "Off", "On" }};
        const float WireGroupW   = 102.0f;
        const float WireCapsuleW = (WireGroupW - 4.0f) / 2.0f;
        const float WireGroupX   = Sheet.Right() - 16.0f - WireGroupW;
        for (uint32_t Idx = 0u; Idx < 2u; ++Idx)
        {
            const Rectangle2D Capsule{ WireGroupX + static_cast<float>(Idx) * (WireCapsuleW + 4.0f), RowY + 1.0f, WireCapsuleW, 22.0f };
            const bool        Active = (DisplaySettings.ClusterWireframeOverlay == (Idx == 1u));
            Overlay.FillRectangle(Capsule, Active ? ColorRgba{ 62, 62, 62, 255 } : ColorRgba{ 36, 36, 36, 255 }, 11.0f);
            Overlay.StrokeRectangle(Capsule, Active ? WorkspaceSurfaceColors::PreviewGoldInk : ColorRgba{ 255, 255, 255, 16 }, 11.0f, 1.0f);
            const float TW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 9.0f, WireLabels[Idx]);
            WorkspaceAppearance::ConstructWeightedText(
                Overlay, FontWeightClass::Regular, { Capsule.Center().X - TW * 0.5f, Capsule.Y + 5.0f }, 9.0f,
                Active ? WorkspaceSurfaceColors::PrimaryInk : ColorRgba{ 162, 162, 162, 255 }, WireLabels[Idx]);
            if (!AnyDropdownOpen && Capsule.Contains(Cursor) && Input.PrimaryPointer.Pressed)
            {
                DisplaySettings.ClusterWireframeOverlay = (Idx == 1u);
            }
        }
        RowY += 34.0f;

        WorkspaceAppearance::ConstructWeightedText(
            Overlay, FontWeightClass::Medium, { Sheet.X + 16.0f, RowY }, 9.5f,
            ColorRgba{ 138, 138, 138, 255 }, "NANITE DEBUG VIEW");
        RowY += 18.0f;

        struct NaniteViewChoice
        {
            const char* Label   = "";
            uint32_t    Channel = 0u;
        };
        constexpr std::array<NaniteViewChoice, 7> NaniteViews = {{
            { "Shaded",    0u  },
            { "Clusters",  18u },
            { "Groups",    19u },
            { "LOD Level", 17u },
            { "Triangles", 20u },
            { "Error",     21u },
            { "UV Seams",  22u },
        }};
        const float GridW = Sheet.Width - 32.0f;
        const float ColW3 = (GridW - 8.0f) / 3.0f;
        const float ColW4 = (GridW - 12.0f) / 4.0f;
        for (uint32_t Idx = 0u; Idx < 7u; ++Idx)
        {
            const bool  FirstRow = (Idx < 3u);
            const float CellW    = FirstRow ? ColW3 : ColW4;
            const float CellX    = Sheet.X + 16.0f + static_cast<float>(FirstRow ? Idx : (Idx - 3u)) * (CellW + 4.0f);
            const float CellY    = FirstRow ? RowY : (RowY + 28.0f);
            const Rectangle2D Capsule{ CellX, CellY, CellW, 22.0f };
            const bool Active = (DisplaySettings.DebugChannelIndex == NaniteViews[Idx].Channel);
            Overlay.FillRectangle(Capsule, Active ? ColorRgba{ 62, 62, 62, 255 } : ColorRgba{ 36, 36, 36, 255 }, 11.0f);
            Overlay.StrokeRectangle(Capsule, Active ? WorkspaceSurfaceColors::PreviewGoldInk : ColorRgba{ 255, 255, 255, 16 }, 11.0f, 1.0f);
            const float TW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 8.5f, NaniteViews[Idx].Label);
            WorkspaceAppearance::ConstructWeightedText(
                Overlay, FontWeightClass::Regular, { Capsule.Center().X - TW * 0.5f, Capsule.Y + 5.5f }, 8.5f,
                Active ? WorkspaceSurfaceColors::PrimaryInk : ColorRgba{ 162, 162, 162, 255 }, NaniteViews[Idx].Label);
            if (!AnyDropdownOpen && Capsule.Contains(Cursor) && Input.PrimaryPointer.Pressed)
            {
                DisplaySettings.DebugChannelIndex = NaniteViews[Idx].Channel;
            }
        }
        RowY += 60.0f;
    }

    } // Section: Nanite

    if (RenderSettingsSection == 0u)
    {
    // Render Scale slider (50% .. 200%)
    RowY += 4.0f;
    WorkspaceAppearance::ConstructWeightedText(Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 4.0f }, 11.0f, WorkspaceSurfaceColors::SecondaryInk, "Render Scale");
    char ScaleLabel[24]{};
    std::snprintf(ScaleLabel, sizeof(ScaleLabel), "%.0f%%", DisplaySettings.RenderScalePercent);
    const float SW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 10.5f, ScaleLabel);
    WorkspaceAppearance::ConstructWeightedText(Overlay, FontWeightClass::Regular, { Sheet.Right() - 16.0f - SW, RowY + 4.0f }, 10.5f, WorkspaceSurfaceColors::PrimaryInk, ScaleLabel);

    const Rectangle2D ScaleTrack{ Sheet.X + 16.0f, RowY + 24.0f, Sheet.Width - 32.0f, 14.0f };
    const float       NormScale = std::clamp((DisplaySettings.RenderScalePercent - 50.0f) / 150.0f, 0.0f, 1.0f);
    Overlay.FillRectangle(ScaleTrack, ColorRgba{ 38, 38, 38, 255 }, 7.0f);
    Overlay.FillRectangle({ ScaleTrack.X, ScaleTrack.Y, std::max(10.0f, ScaleTrack.Width * NormScale), ScaleTrack.Height }, ColorRgba{ 82, 82, 82, 255 }, 7.0f);
    Overlay.FillCircle({ ScaleTrack.X + 7.0f + (ScaleTrack.Width - 14.0f) * NormScale, ScaleTrack.Center().Y }, 6.5f, WorkspaceSurfaceColors::PrimaryInk);
    if (!AnyDropdownOpen && ScaleTrack.Contains(Cursor) && Input.PrimaryPointer.Down)
    {
        const float NextT                  = std::clamp((Cursor.X - ScaleTrack.X) / ScaleTrack.Width, 0.0f, 1.0f);
        DisplaySettings.RenderScalePercent = std::round((50.0f + NextT * 150.0f) / 5.0f) * 5.0f;
    }
    RowY += 46.0f;

    // 1. Render Engine Dropdown Button
    const Rectangle2D EngineBtn{ Sheet.X + 16.0f, RowY - 2.0f, Sheet.Width - 32.0f, 28.0f };
    EngineButtonBounds      = EngineBtn;
    std::string EngineLabel = "Engine: ";
    EngineLabel += QueryRenderEngineName(DisplaySettings.RenderEngineIndex);
    {
        ControlPointer Ptr = Input.PrimaryPointer;
        if (AnyDropdownOpen) Ptr.Enabled = EngineBtn.Contains(Cursor);
        if (DropdownSelector::ConstructButton(Overlay, EngineBtn, EngineLabel.c_str(), EngineDropdownOpen, Ptr).Pressed)
        {
            EngineDropdownOpen      = !EngineDropdownOpen;
            ShadowDropdownOpen      = false;
            SurfelTierDropdownOpen  = false;
            DebugDropdownOpen       = false;
        }
    }
    RowY += 34.0f;

    } // Section: Renderer (scale, engine)

    if (RenderSettingsSection == 1u)
    {
    const uint32_t LightEng = DisplaySettings.RenderEngineIndex;
    if (LightEng == 0u)
    {
        WorkspaceAppearance::ConstructWeightedText(
            Overlay, FontWeightClass::Medium, { Sheet.X + 16.0f, RowY + 4.0f }, 11.0f,
            WorkspaceSurfaceColors::PrimaryInk, "MatCap Studio Shading");
        RowY += 20.0f;
        WorkspaceAppearance::ConstructWeightedText(
            Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 4.0f }, 9.8f,
            ColorRgba{ 148, 152, 160, 255 }, "Uses normal/rim shading (no shadows or GI).");
        RowY += 24.0f;
        ShadowDropdownOpen     = false;
        SurfelTierDropdownOpen = false;
    }
    else if (LightEng == 1u || LightEng == 3u)
    {
        // Solar Shadow Algorithm Dropdown Button (OpenPBR Direct & High-End CWBVH8 GI)
        const Rectangle2D ShadowBtn{ Sheet.X + 16.0f, RowY - 2.0f, Sheet.Width - 32.0f, 28.0f };
        ShadowButtonBounds      = ShadowBtn;
        std::string ShadowLabel = "Shadow: ";
        ShadowLabel += QueryShadowAlgorithmName(DisplaySettings.ShadowAlgorithmIndex);
        {
            ControlPointer Ptr = Input.PrimaryPointer;
            if (AnyDropdownOpen) Ptr.Enabled = ShadowBtn.Contains(Cursor);
            if (DropdownSelector::ConstructButton(Overlay, ShadowBtn, ShadowLabel.c_str(), ShadowDropdownOpen, Ptr).Pressed)
            {
                ShadowDropdownOpen      = !ShadowDropdownOpen;
                EngineDropdownOpen      = false;
                SurfelTierDropdownOpen  = false;
                DebugDropdownOpen       = false;
            }
        }
        RowY += 34.0f;
        SurfelTierDropdownOpen = false;
        WorkspaceAppearance::ConstructWeightedText(
            Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 4.0f }, 9.6f,
            ColorRgba{ 144, 148, 156, 255 },
            (LightEng == 3u) ? "CWBVH8 Stokes GI + Temporal SVGF active."
                             : "Direct solar shading (no indirect GI).");
        RowY += 22.0f;
    }
    else if (LightEng == 2u)
    {
        // 3D Surfel GI uses 4-Tier Deterministic Direct Lighting + 3-Step SVGF Denoiser (zero ReSTIR)
        ShadowDropdownOpen = false;
        const Rectangle2D SurfelTierBtn{ Sheet.X + 16.0f, RowY - 2.0f, Sheet.Width - 32.0f, 28.0f };
        SurfelTierButtonBounds      = SurfelTierBtn;
        std::string SurfelTierLabel = "Surfel Tier: ";
        SurfelTierLabel += QuerySurfelGiTierName(DisplaySettings.SurfelGiTierIndex);
        {
            ControlPointer Ptr = Input.PrimaryPointer;
            if (AnyDropdownOpen) Ptr.Enabled = SurfelTierBtn.Contains(Cursor);
            if (DropdownSelector::ConstructButton(Overlay, SurfelTierBtn, SurfelTierLabel.c_str(), SurfelTierDropdownOpen, Ptr).Pressed)
            {
                SurfelTierDropdownOpen  = !SurfelTierDropdownOpen;
                EngineDropdownOpen      = false;
                ShadowDropdownOpen      = false;
                DebugDropdownOpen       = false;
            }
        }
        RowY += 36.0f;

        auto ConstructScaleCapsules = [&](const char* Label, float& TargetRef)
        {
            WorkspaceAppearance::ConstructWeightedText(
                Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 5.0f }, 11.0f,
                WorkspaceSurfaceColors::SecondaryInk, Label);
            constexpr std::array<const char*, 4> CapsLabels = {{ "0.5", "1.0", "1.5", "2.0" }};
            constexpr std::array<float, 4>       CapsValues = {{ 0.5f, 1.0f, 1.5f, 2.0f }};
            const float GroupW   = 152.0f;
            const float CapsuleW = (GroupW - 12.0f) / 4.0f;
            const float GroupX   = Sheet.Right() - 16.0f - GroupW;
            for (uint32_t Idx = 0u; Idx < 4u; ++Idx)
            {
                const Rectangle2D Capsule{ GroupX + static_cast<float>(Idx) * (CapsuleW + 4.0f), RowY + 1.0f, CapsuleW, 22.0f };
                const bool        Active = (std::fabs(TargetRef - CapsValues[Idx]) < 0.05f);
                Overlay.FillRectangle(Capsule, Active ? ColorRgba{ 62, 62, 62, 255 } : ColorRgba{ 36, 36, 36, 255 }, 11.0f);
                Overlay.StrokeRectangle(Capsule, Active ? WorkspaceSurfaceColors::PreviewGoldInk : ColorRgba{ 255, 255, 255, 16 }, 11.0f, 1.0f);
                const float TW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 9.0f, CapsLabels[Idx]);
                WorkspaceAppearance::ConstructWeightedText(
                    Overlay, FontWeightClass::Regular, { Capsule.Center().X - TW * 0.5f, Capsule.Y + 5.0f }, 9.0f,
                    Active ? WorkspaceSurfaceColors::PrimaryInk : ColorRgba{ 162, 162, 162, 255 }, CapsLabels[Idx]);
                if (!AnyDropdownOpen && Capsule.Contains(Cursor) && Input.PrimaryPointer.Pressed)
                {
                    TargetRef = CapsValues[Idx];
                }
            }
            RowY += 32.0f;
        };
        ConstructScaleCapsules("Shadow Soft", DisplaySettings.SurfelShadowSoftness);
        ConstructScaleCapsules("GI Bounce",   DisplaySettings.SurfelGiIntensity);

        WorkspaceAppearance::ConstructWeightedText(
            Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 4.0f }, 9.6f,
            ColorRgba{ 144, 148, 156, 255 }, "4-Tier Deterministic Direct + SVGF active.");
        RowY += 22.0f;
    }
    else
    {
        WorkspaceAppearance::ConstructWeightedText(
            Overlay, FontWeightClass::Medium, { Sheet.X + 16.0f, RowY + 4.0f }, 11.0f,
            WorkspaceSurfaceColors::PrimaryInk, "Path Tracer Physical Lighting");
        RowY += 20.0f;
        WorkspaceAppearance::ConstructWeightedText(
            Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 4.0f }, 9.8f,
            ColorRgba{ 148, 152, 160, 255 }, "Exact MIS shadows & GI (configure in PT tab).");
        RowY += 24.0f;
        ShadowDropdownOpen     = false;
        SurfelTierDropdownOpen = false;
    }

    } // Section: Lighting

    if (RenderSettingsSection == 0u)
    {
    // 3. Debug View Dropdown Button
    const Rectangle2D DebugBtn{ Sheet.X + 16.0f, RowY - 2.0f, Sheet.Width - 32.0f, 28.0f };
    DebugButtonBounds      = DebugBtn;
    std::string DebugLabel = "Debug View: ";
    DebugLabel += QueryDebugChannelName(DisplaySettings.DebugChannelIndex);
    {
        ControlPointer Ptr = Input.PrimaryPointer;
        if (AnyDropdownOpen) Ptr.Enabled = DebugBtn.Contains(Cursor);
        if (DropdownSelector::ConstructButton(Overlay, DebugBtn, DebugLabel.c_str(), DebugDropdownOpen, Ptr).Pressed)
        {
            DebugDropdownOpen       = !DebugDropdownOpen;
            EngineDropdownOpen      = false;
            ShadowDropdownOpen      = false;
            SurfelTierDropdownOpen  = false;
        }
    }
    RowY += 36.0f;

    } // Section: Renderer (debug)

    if (RenderSettingsSection == 4u)
    {
    // 4. Atmosphere, Celestials & Volumetric Clouds Quick Controls
    if (RowY + 120.0f <= Sheet.Bottom())
    {
        WorkspaceAppearance::ConstructWeightedText(
            Overlay,
            FontWeightClass::Medium,
            { Sheet.X + 16.0f, RowY },
            9.5f,
            ColorRgba{ 138, 138, 138, 255 },
            "ATMOSPHERE & CLOUDS");
        RowY += 18.0f;

        if (RowY + 30.0f <= Sheet.Bottom()) ConstructToggleRow("Physical Sky",       DisplaySettings.AtmosphereSkyEnabled);
        if (RowY + 30.0f <= Sheet.Bottom()) ConstructToggleRow("Volumetric Clouds",  DisplaySettings.VolumetricCloudsEnabled);
        if (RowY + 30.0f <= Sheet.Bottom()) ConstructToggleRow("Cloud Shadows",      DisplaySettings.CloudShadowsEnabled);
        if (RowY + 30.0f <= Sheet.Bottom()) ConstructToggleRow("Sun, Moons & Stars", DisplaySettings.CelestialStarsEnabled);
        if (RowY + 30.0f <= Sheet.Bottom()) ConstructToggleRow("Day Cycle",          DisplaySettings.DayCyclePlaying);

        // Time of Day slider [0..24h]
        if (RowY + 36.0f <= Sheet.Bottom())
        {
            WorkspaceAppearance::ConstructWeightedText(Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 2.0f }, 10.5f, WorkspaceSurfaceColors::SecondaryInk, "Time of Day");
            const uint32_t TotalMins = static_cast<uint32_t>(std::round(std::clamp(DisplaySettings.SolarTimeOfDayHours, 0.0f, 24.0f) * 60.0f)) % 1440u;
            char TimeLabel[24]{};
            std::snprintf(TimeLabel, sizeof(TimeLabel), "%02u:%02u", TotalMins / 60u, TotalMins % 60u);
            const float TW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 10.0f, TimeLabel);
            WorkspaceAppearance::ConstructWeightedText(Overlay, FontWeightClass::Regular, { Sheet.Right() - 16.0f - TW, RowY + 2.0f }, 10.0f, WorkspaceSurfaceColors::PrimaryInk, TimeLabel);

            const Rectangle2D Track{ Sheet.X + 16.0f, RowY + 20.0f, Sheet.Width - 32.0f, 12.0f };
            const float NormT = std::clamp(DisplaySettings.SolarTimeOfDayHours / 24.0f, 0.0f, 1.0f);
            Overlay.FillRectangle(Track, ColorRgba{ 38, 38, 38, 255 }, 6.0f);
            Overlay.FillRectangle({ Track.X, Track.Y, std::max(8.0f, Track.Width * NormT), Track.Height }, ColorRgba{ 82, 82, 82, 255 }, 6.0f);
            Overlay.FillCircle({ Track.X + 6.0f + (Track.Width - 12.0f) * NormT, Track.Center().Y }, 5.5f, WorkspaceSurfaceColors::PrimaryInk);
            if (!AnyDropdownOpen && Track.Contains(Cursor) && Input.PrimaryPointer.Down)
            {
                const float NextT = std::clamp((Cursor.X - Track.X) / Track.Width, 0.0f, 1.0f);
                DisplaySettings.SolarTimeOfDayHours = std::round(NextT * 240.0f) / 10.0f;
            }
            RowY += 38.0f;
        }

        // Cloud Cover slider [0..100%]
        if (RowY + 36.0f <= Sheet.Bottom())
        {
            WorkspaceAppearance::ConstructWeightedText(Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 2.0f }, 10.5f, WorkspaceSurfaceColors::SecondaryInk, "Cloud Cover");
            char CovLabel[24]{};
            std::snprintf(CovLabel, sizeof(CovLabel), "%.0f%%", std::clamp(DisplaySettings.CloudFraction, 0.0f, 1.0f) * 100.0f);
            const float CW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 10.0f, CovLabel);
            WorkspaceAppearance::ConstructWeightedText(Overlay, FontWeightClass::Regular, { Sheet.Right() - 16.0f - CW, RowY + 2.0f }, 10.0f, WorkspaceSurfaceColors::PrimaryInk, CovLabel);

            const Rectangle2D Track{ Sheet.X + 16.0f, RowY + 20.0f, Sheet.Width - 32.0f, 12.0f };
            const float NormC = std::clamp(DisplaySettings.CloudFraction, 0.0f, 1.0f);
            Overlay.FillRectangle(Track, ColorRgba{ 38, 38, 38, 255 }, 6.0f);
            Overlay.FillRectangle({ Track.X, Track.Y, std::max(8.0f, Track.Width * NormC), Track.Height }, ColorRgba{ 82, 82, 82, 255 }, 6.0f);
            Overlay.FillCircle({ Track.X + 6.0f + (Track.Width - 12.0f) * NormC, Track.Center().Y }, 5.5f, WorkspaceSurfaceColors::PrimaryInk);
            if (!AnyDropdownOpen && Track.Contains(Cursor) && Input.PrimaryPointer.Down)
            {
                const float NextT = std::clamp((Cursor.X - Track.X) / Track.Width, 0.0f, 1.0f);
                DisplaySettings.CloudFraction = std::round(NextT * 100.0f) / 100.0f;
            }
            RowY += 38.0f;
        }

        // Wind Speed slider [0..35 m/s]
        if (RowY + 36.0f <= Sheet.Bottom())
        {
            WorkspaceAppearance::ConstructWeightedText(Overlay, FontWeightClass::Regular, { Sheet.X + 16.0f, RowY + 2.0f }, 10.5f, WorkspaceSurfaceColors::SecondaryInk, "Wind Speed");
            char WindLabel[24]{};
            std::snprintf(WindLabel, sizeof(WindLabel), "%.0f m/s", std::clamp(DisplaySettings.CloudWindSpeedMps, 0.0f, 35.0f));
            const float WW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 10.0f, WindLabel);
            WorkspaceAppearance::ConstructWeightedText(Overlay, FontWeightClass::Regular, { Sheet.Right() - 16.0f - WW, RowY + 2.0f }, 10.5f, WorkspaceSurfaceColors::PrimaryInk, WindLabel);

            const Rectangle2D Track{ Sheet.X + 16.0f, RowY + 20.0f, Sheet.Width - 32.0f, 12.0f };
            const float NormW = std::clamp(DisplaySettings.CloudWindSpeedMps / 35.0f, 0.0f, 1.0f);
            Overlay.FillRectangle(Track, ColorRgba{ 38, 38, 38, 255 }, 6.0f);
            Overlay.FillRectangle({ Track.X, Track.Y, std::max(8.0f, Track.Width * NormW), Track.Height }, ColorRgba{ 82, 82, 82, 255 }, 6.0f);
            Overlay.FillCircle({ Track.X + 6.0f + (Track.Width - 12.0f) * NormW, Track.Center().Y }, 5.5f, WorkspaceSurfaceColors::PrimaryInk);
            if (!AnyDropdownOpen && Track.Contains(Cursor) && Input.PrimaryPointer.Down)
            {
                const float NextT = std::clamp((Cursor.X - Track.X) / Track.Width, 0.0f, 1.0f);
                DisplaySettings.CloudWindSpeedMps = std::round(NextT * 35.0f);
            }
        }
    }

    } // Section: Atmosphere

    // Active Option Sheet rendered last for clean z-ordering
    if (EngineDropdownOpen)
    {
        constexpr std::array<const char*, 6> EngineOptions = {{
            "Engine: MatCap",
            "Engine: OpenPBR Direct",
            "Engine: 3D Surfel GI",
            "Engine: HighEnd CWBVH8 GI",
            "Engine: Path Tracer (Real-Time)",
            "Engine: Path Tracer (Final)",
        }};
        const Rectangle2D DropBounds = DropdownSelector::QuerySheetBounds(
            Overlay, EngineButtonBounds, EngineOptions.data(), static_cast<uint32_t>(EngineOptions.size()));
        const uint32_t    CurIdx     = DisplaySettings.RenderEngineIndex % static_cast<uint32_t>(EngineOptions.size());
        uint32_t          ChosenIdx  = CurIdx;
        if (DropdownSelector::ConstructOptionSheet(
                Overlay, EngineButtonBounds, EngineOptions.data(), static_cast<uint32_t>(EngineOptions.size()),
                CurIdx, Input.PrimaryPointer, ChosenIdx).Clicked)
        {
            DisplaySettings.RenderEngineIndex = ChosenIdx;
            if (!QueryDebugChannelSupportedForEngine(ChosenIdx, DisplaySettings.DebugChannelIndex))
            {
                DisplaySettings.DebugChannelIndex = 0u;
            }
            EngineDropdownOpen     = false;
            ShadowDropdownOpen     = false;
            SurfelTierDropdownOpen = false;
        }
        else if (Input.PrimaryPointer.Pressed && !DropBounds.Contains(Cursor) && !EngineButtonBounds.Contains(Cursor))
        {
            EngineDropdownOpen = false;
        }
    }
    else if (ShadowDropdownOpen)
    {
        constexpr std::array<const char*, 5> ShadowOptions = {{
            "Shadow: Contact PCSS",
            "Shadow: PCSS + Filter",
            "Shadow: SMRT",
            "Shadow: PCF 3x3",
            "Shadow: CWBVH8 Ray",
        }};
        const Rectangle2D DropBounds = DropdownSelector::QuerySheetBounds(
            Overlay, ShadowButtonBounds, ShadowOptions.data(), static_cast<uint32_t>(ShadowOptions.size()));
        const uint32_t    CurIdx     = DisplaySettings.ShadowAlgorithmIndex % 5u;
        uint32_t          ChosenIdx  = CurIdx;
        if (DropdownSelector::ConstructOptionSheet(
                Overlay, ShadowButtonBounds, ShadowOptions.data(), static_cast<uint32_t>(ShadowOptions.size()),
                CurIdx, Input.PrimaryPointer, ChosenIdx).Clicked)
        {
            DisplaySettings.ShadowAlgorithmIndex = ChosenIdx;
            ShadowDropdownOpen                   = false;
        }
        else if (Input.PrimaryPointer.Pressed && !DropBounds.Contains(Cursor) && !ShadowButtonBounds.Contains(Cursor))
        {
            ShadowDropdownOpen = false;
        }
    }
    else if (SurfelTierDropdownOpen)
    {
        constexpr std::array<const char*, 3> TierOptions = {{
            "0. Low (Baked .Irradiance Surfels)",
            "1. Mid (Dynamic Surfels + Hi-Z GTAO)",
            "2. High (Full Dynamic + Specular GI)",
        }};
        const Rectangle2D DropBounds = DropdownSelector::QuerySheetBounds(
            Overlay, SurfelTierButtonBounds, TierOptions.data(), static_cast<uint32_t>(TierOptions.size()));
        const uint32_t    CurIdx     = DisplaySettings.SurfelGiTierIndex % static_cast<uint32_t>(TierOptions.size());
        uint32_t          ChosenIdx  = CurIdx;
        if (DropdownSelector::ConstructOptionSheet(
                Overlay, SurfelTierButtonBounds, TierOptions.data(), static_cast<uint32_t>(TierOptions.size()),
                CurIdx, Input.PrimaryPointer, ChosenIdx).Clicked)
        {
            DisplaySettings.SurfelGiTierIndex = ChosenIdx;
            SurfelTierDropdownOpen            = false;
        }
        else if (Input.PrimaryPointer.Pressed && !DropBounds.Contains(Cursor) && !SurfelTierButtonBounds.Contains(Cursor))
        {
            SurfelTierDropdownOpen = false;
        }
    }
    else if (DebugDropdownOpen)
    {
        const auto Filtered = CollectDebugEntriesForEngine(DisplaySettings.RenderEngineIndex);
        std::vector<const char*> DebugOptions;
        DebugOptions.reserve(Filtered.size());
        uint32_t CurrentRow = 0u;
        for (uint32_t I = 0u; I < static_cast<uint32_t>(Filtered.size()); ++I)
        {
            DebugOptions.push_back(Filtered[I]->SheetLabel);
            if (Filtered[I]->ChannelId == DisplaySettings.DebugChannelIndex)
            {
                CurrentRow = I;
            }
        }
        const Rectangle2D DropBounds = DropdownSelector::QuerySheetBounds(
            Overlay, DebugButtonBounds, DebugOptions.data(), static_cast<uint32_t>(DebugOptions.size()));
        uint32_t ChosenRow = CurrentRow;
        if (DropdownSelector::ConstructOptionSheet(
                Overlay,
                DebugButtonBounds,
                DebugOptions.data(),
                static_cast<uint32_t>(DebugOptions.size()),
                CurrentRow,
                Input.PrimaryPointer,
                ChosenRow).Clicked)
        {
            if (!Filtered.empty())
            {
                DisplaySettings.DebugChannelIndex = Filtered[ChosenRow % Filtered.size()]->ChannelId;
            }
            DebugDropdownOpen = false;
        }
        else if (Input.PrimaryPointer.Pressed && !DropBounds.Contains(Cursor) && !DebugButtonBounds.Contains(Cursor))
        {
            DebugDropdownOpen = false;
        }
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      SCENE LIBRARY & WORKSPACE POPOVER OVERLAYS
//------------------------------------------------------------------------------------------------------------------------

void ViewportPanel::ConstructSceneLibrarySheet(
    PixelSpace&             Overlay,
    Rectangle2D             Bounds,
    Rectangle2D             TriggerBounds,
    const PaneInputReading& Input)
{
    const Point2D Cursor{ Input.PrimaryPointer.X, Input.PrimaryPointer.Y };
    const float   SheetW = std::clamp(404.0f, 260.0f, std::max(260.0f, Bounds.Width - 24.0f));
    const float   SheetX = std::clamp(TriggerBounds.X, Bounds.X + 12.0f, std::max(Bounds.X + 12.0f, Bounds.Right() - SheetW - 12.0f));
    const float   SheetY = TriggerBounds.Bottom() + 6.0f;

    std::vector<SceneLibraryEntry> EffectiveEntries = SceneLibraryEntries;
    if (EffectiveEntries.empty())
    {
        EffectiveEntries.push_back(SceneLibraryEntry{
            "default-scene",
            SceneTitle.empty() ? "Scene" : SceneTitle,
            "Active workspace level \xC2\xB7 studio lighting",
            SceneLibrarySectionCategory::ShowcaseCollection,
            SceneLibraryAccentTone::Showcase,
            false,
        });
    }

    auto CountSection = [&](SceneLibrarySectionCategory Ordinal) -> uint32_t
    {
        uint32_t Total = 0u;
        for (const auto& Entry : EffectiveEntries)
        {
            if (Entry.Section == Ordinal)
            {
                ++Total;
            }
        }
        return Total;
    };

    const uint32_t ShowcaseCount      = CountSection(SceneLibrarySectionCategory::ShowcaseCollection);
    const uint32_t InteractiveCount = CountSection(SceneLibrarySectionCategory::InteractiveCollection);
    const uint32_t CustomCount      = CountSection(SceneLibrarySectionCategory::CustomCollection);

    float ContentH = 68.0f + 10.0f;
    if (ShowcaseCount > 0u)
    {
        ContentH += 22.0f + static_cast<float>(ShowcaseCount) * 52.0f + 8.0f;
    }
    if (InteractiveCount > 0u)
    {
        ContentH += 22.0f + static_cast<float>(InteractiveCount) * 52.0f + 8.0f;
    }
    if (CustomCount > 0u)
    {
        ContentH += 22.0f + static_cast<float>(CustomCount) * 52.0f + 8.0f;
    }
    ContentH += 38.0f;

    const float       SheetH = std::min(ContentH, std::max(220.0f, Bounds.Bottom() - SheetY - 12.0f));
    const Rectangle2D Sheet{ SheetX, SheetY, SheetW, SheetH };

    Overlay.FillRectangle(Sheet, ColorRgba{ 23u, 28u, 33u, 252u }, 15.0f);
    Overlay.StrokeRectangle(Sheet, ColorRgba{ 72u, 83u, 92u, 255u }, 15.0f, 1.0f);
    Overlay.PushClip(Sheet);

    // Header: YOUR WORLD / LEVELS + Scene library + "+ New" button
    WorkspaceAppearance::ConstructWeightedText(
        Overlay,
        FontWeightClass::SemiBold,
        { Sheet.X + 16.0f, Sheet.Y + 13.0f },
        8.5f,
        ColorRgba{ 127u, 184u, 185u, 235u },
        "YOUR WORLD / LEVELS");
    WorkspaceAppearance::ConstructWeightedText(
        Overlay,
        FontWeightClass::SemiBold,
        { Sheet.X + 16.0f, Sheet.Y + 26.0f },
        16.0f,
        ColorRgba{ 243u, 245u, 244u, 255u },
        "Scene library");
    WorkspaceAppearance::ConstructWeightedText(
        Overlay,
        FontWeightClass::Regular,
        { Sheet.X + 16.0f, Sheet.Y + 47.0f },
        10.0f,
        ColorRgba{ 138u, 148u, 158u, 235u },
        "Each level saves its own edits");

    const Rectangle2D NewBtn{ Sheet.Right() - 16.0f - 64.0f, Sheet.Y + 20.0f, 64.0f, 28.0f };
    const bool        NewHover = NewBtn.Contains(Cursor);
    Overlay.FillRectangle(
        NewBtn,
        NewHover ? ColorRgba{ 174u, 234u, 218u, 255u } : ColorRgba{ 158u, 224u, 207u, 255u },
        8.0f);
    WorkspaceAppearance::ConstructWeightedText(
        Overlay,
        FontWeightClass::SemiBold,
        { NewBtn.X + 13.0f, NewBtn.Y + 7.5f },
        11.0f,
        ColorRgba{ 18u, 35u, 34u, 255u },
        "+ New");
    if (NewHover && Input.PrimaryPointer.Pressed)
    {
        if (SceneLibraryEntries.empty())
        {
            SceneLibraryEntries = EffectiveEntries;
        }
        char TitleBuf[48]{};
        std::snprintf(TitleBuf, sizeof(TitleBuf), "Custom Stage %u", CustomSceneCounter++);
        SceneLibraryEntries.push_back(SceneLibraryEntry{
            "custom-stage",
            TitleBuf,
            "Custom scene \xC2\xB7 local workspace edits",
            SceneLibrarySectionCategory::CustomCollection,
            SceneLibraryAccentTone::Custom,
            true,
        });
        ActiveSceneLibraryIndex = static_cast<uint32_t>(SceneLibraryEntries.size() - 1u);
        SceneTitle              = SceneLibraryEntries[ActiveSceneLibraryIndex].DisplayTitle;
        Overlay.PopClip();
        return;
    }

    Overlay.StrokeLine(
        { Sheet.X + 14.0f, Sheet.Y + 68.0f },
        { Sheet.Right() - 14.0f, Sheet.Y + 68.0f },
        ColorRgba{ 255u, 255u, 255u, 18u },
        1.0f);

    float RowY = Sheet.Y + 76.0f;

    auto RenderSectionGroup = [&](SceneLibrarySectionCategory Ordinal, const char* HeadingText, bool IncludeBottomRule)
    {
        bool AnyInGroup = false;
        for (const auto& Entry : EffectiveEntries)
        {
            if (Entry.Section == Ordinal)
            {
                AnyInGroup = true;
                break;
            }
        }
        if (!AnyInGroup)
        {
            return;
        }

        WorkspaceAppearance::ConstructWeightedText(
            Overlay,
            FontWeightClass::SemiBold,
            { Sheet.X + 16.0f, RowY + 3.0f },
            9.0f,
            ColorRgba{ 132u, 144u, 152u, 225u },
            HeadingText);
        RowY += 21.0f;

        for (std::size_t Idx = 0u; Idx < EffectiveEntries.size(); ++Idx)
        {
            const auto& Entry = EffectiveEntries[Idx];
            if (Entry.Section != Ordinal)
            {
                continue;
            }
            const bool        RowActive = (Idx == ActiveSceneLibraryIndex);
            const Rectangle2D ChoiceRect{ Sheet.X + 10.0f, RowY, Sheet.Width - 20.0f, 48.0f };
            const bool        ChoiceHover = ChoiceRect.Contains(Cursor);

            if (RowActive)
            {
                Overlay.FillRectangle(ChoiceRect, ColorRgba{ 42u, 57u, 56u, 255u }, 10.0f);
                Overlay.StrokeRectangle(ChoiceRect, ColorRgba{ 75u, 114u, 107u, 255u }, 10.0f, 1.0f);
            }
            else if (ChoiceHover)
            {
                Overlay.FillRectangle(ChoiceRect, ColorRgba{ 255u, 255u, 255u, 12u }, 10.0f);
            }

            // 34x34 rounded icon tile
            const Rectangle2D Tile{ ChoiceRect.X + 8.0f, ChoiceRect.Y + 7.0f, 34.0f, 34.0f };
            ColorRgba         TileBg{ 53u, 64u, 68u, 255u };
            ColorRgba         TileInk{ 176u, 214u, 208u, 255u };
            if (Entry.Accent == SceneLibraryAccentTone::Drivable)
            {
                TileBg  = { 52u, 61u, 81u, 255u };
                TileInk = { 172u, 194u, 240u, 255u };
            }
            else if (Entry.Accent == SceneLibraryAccentTone::Scene)
            {
                TileBg  = { 73u, 62u, 53u, 255u };
                TileInk = { 226u, 196u, 158u, 255u };
            }
            else if (Entry.Accent == SceneLibraryAccentTone::Custom)
            {
                TileBg  = { 64u, 57u, 84u, 255u };
                TileInk = { 204u, 184u, 242u, 255u };
            }
            Overlay.FillRectangle(Tile, TileBg, 9.0f);
            if (Entry.Accent == SceneLibraryAccentTone::Drivable)
            {
                const Point2D C = Tile.Center();
                Overlay.StrokeRectangle({ C.X - 6.5f, C.Y - 1.0f, 13.0f, 4.5f }, TileInk, 1.5f, 1.3f);
                Overlay.StrokeLine({ C.X - 4.5f, C.Y - 1.0f }, { C.X - 2.8f, C.Y - 4.2f }, TileInk, 1.3f);
                Overlay.StrokeLine({ C.X - 2.8f, C.Y - 4.2f }, { C.X + 2.8f, C.Y - 4.2f }, TileInk, 1.3f);
                Overlay.StrokeLine({ C.X + 2.8f, C.Y - 4.2f }, { C.X + 4.5f, C.Y - 1.0f }, TileInk, 1.3f);
                Overlay.FillCircle({ C.X - 4.0f, C.Y + 4.0f }, 1.6f, TileInk);
                Overlay.FillCircle({ C.X + 4.0f, C.Y + 4.0f }, 1.6f, TileInk);
            }
            else
            {
                ConstructAuthoringSymbol(Overlay, Tile.Center(), 15.0f, AuthoringVectorSymbol::FaceCube, TileInk);
            }

            const float TextMaxW = ChoiceRect.Width - 84.0f;
            WorkspaceAppearance::ConstructTruncatedText(
                Overlay,
                FontWeightClass::SemiBold,
                { Tile.Right() + 11.0f, ChoiceRect.Y + 8.5f },
                TextMaxW,
                12.0f,
                ColorRgba{ 238u, 241u, 240u, 255u },
                Entry.DisplayTitle);
            WorkspaceAppearance::ConstructTruncatedText(
                Overlay,
                FontWeightClass::Regular,
                { Tile.Right() + 11.0f, ChoiceRect.Y + 26.0f },
                TextMaxW,
                10.0f,
                ColorRgba{ 146u, 158u, 162u, 240u },
                Entry.SubtitleText);

            bool DeleteClicked = false;
            if (Entry.Removable && ChoiceHover && Idx < SceneLibraryEntries.size())
            {
                const Rectangle2D DelBtn{ ChoiceRect.Right() - 34.0f, ChoiceRect.Y + 13.0f, 22.0f, 22.0f };
                const bool        DelHover = DelBtn.Contains(Cursor);
                if (DelHover)
                {
                    Overlay.FillRectangle(DelBtn, ColorRgba{ 180u, 62u, 58u, 90u }, 6.0f);
                }
                const Point2D Dc = DelBtn.Center();
                const ColorRgba DelInk = DelHover ? ColorRgba{ 248u, 132u, 128u, 255u } : ColorRgba{ 156u, 164u, 170u, 220u };
                Overlay.StrokeLine({ Dc.X - 3.5f, Dc.Y - 3.5f }, { Dc.X + 3.5f, Dc.Y + 3.5f }, DelInk, 1.35f);
                Overlay.StrokeLine({ Dc.X + 3.5f, Dc.Y - 3.5f }, { Dc.X - 3.5f, Dc.Y + 3.5f }, DelInk, 1.35f);
                if (DelHover && Input.PrimaryPointer.Pressed)
                {
                    DeleteClicked = true;
                    SceneLibraryEntries.erase(SceneLibraryEntries.begin() + static_cast<std::ptrdiff_t>(Idx));
                    if (ActiveSceneLibraryIndex >= SceneLibraryEntries.size() && !SceneLibraryEntries.empty())
                    {
                        ActiveSceneLibraryIndex = static_cast<uint32_t>(SceneLibraryEntries.size() - 1u);
                        SceneTitle              = SceneLibraryEntries[ActiveSceneLibraryIndex].DisplayTitle;
                    }
                }
            }
            else if (RowActive)
            {
                const Point2D CheckC{ ChoiceRect.Right() - 18.0f, ChoiceRect.Center().Y };
                Overlay.StrokeLine({ CheckC.X - 4.2f, CheckC.Y + 0.2f }, { CheckC.X - 1.2f, CheckC.Y + 3.2f }, ColorRgba{ 158u, 224u, 207u, 255u }, 1.5f);
                Overlay.StrokeLine({ CheckC.X - 1.2f, CheckC.Y + 3.2f }, { CheckC.X + 4.6f, CheckC.Y - 3.2f }, ColorRgba{ 158u, 224u, 207u, 255u }, 1.5f);
            }

            if (DeleteClicked)
            {
                Overlay.PopClip();
                return;
            }
            if (ChoiceHover && Input.PrimaryPointer.Pressed)
            {
                ActiveSceneLibraryIndex = static_cast<uint32_t>(Idx);
                SceneTitle              = Entry.DisplayTitle;
                SceneLibrarySheetOpen = false;
                if (SceneLibrarySelectCallback)
                {
                    SceneLibrarySelectCallback(ActiveSceneLibraryIndex);
                }
                Overlay.PopClip();
                return;
            }

            RowY += 52.0f;
        }

        if (IncludeBottomRule)
        {
            Overlay.StrokeLine(
                { Sheet.X + 14.0f, RowY + 3.0f },
                { Sheet.Right() - 14.0f, RowY + 3.0f },
                ColorRgba{ 255u, 255u, 255u, 16u },
                1.0f);
            RowY += 8.0f;
        }
    };

    RenderSectionGroup(
        SceneLibrarySectionCategory::ShowcaseCollection,
        "STUDIO STAGES",
        InteractiveCount > 0u || CustomCount > 0u);
    RenderSectionGroup(
        SceneLibrarySectionCategory::InteractiveCollection,
        "INTERACTIVE & SIMS",
        CustomCount > 0u);
    RenderSectionGroup(
        SceneLibrarySectionCategory::CustomCollection,
        "YOUR LEVELS",
        false);

    // Footer: Project Browser link + PROJECT LOCAL badge
    const float FooterTopY = Sheet.Bottom() - 36.0f;
    Overlay.FillRectangle({ Sheet.X + 1.0f, FooterTopY, Sheet.Width - 2.0f, 35.0f }, ColorRgba{ 20u, 24u, 28u, 255u }, 14.0f);
    Overlay.StrokeLine(
        { Sheet.X + 14.0f, FooterTopY },
        { Sheet.Right() - 14.0f, FooterTopY },
        ColorRgba{ 255u, 255u, 255u, 16u },
        1.0f);

    const Rectangle2D ProjLink{ Sheet.X + 14.0f, FooterTopY + 5.0f, 132.0f, 26.0f };
    const bool        ProjHover = ProjLink.Contains(Cursor);
    const ColorRgba   ProjInk   = ProjHover ? ColorRgba{ 238u, 242u, 244u, 255u } : ColorRgba{ 168u, 178u, 184u, 240u };
    WorkspaceAppearance::ConstructWeightedText(
        Overlay,
        FontWeightClass::Medium,
        { ProjLink.X + 2.0f, ProjLink.Y + 6.5f },
        10.5f,
        ProjInk,
        "Project Browser");
    const float ProjLabelW = WorkspaceAppearance::MeasureWeightedTextWidth(
        Overlay, FontWeightClass::Medium, 10.5f, "Project Browser");
    const Point2D ArrowShaftEnd{ ProjLink.X + 2.0f + ProjLabelW + 5.5f, ProjLink.Y + 15.0f };
    Overlay.StrokeLine(ArrowShaftEnd, { ArrowShaftEnd.X + 6.5f, ArrowShaftEnd.Y - 6.5f }, ProjInk, 1.35f);
    Overlay.StrokeLine({ ArrowShaftEnd.X + 2.0f, ArrowShaftEnd.Y - 6.5f }, { ArrowShaftEnd.X + 6.5f, ArrowShaftEnd.Y - 6.5f }, ProjInk, 1.35f);
    Overlay.StrokeLine({ ArrowShaftEnd.X + 6.5f, ArrowShaftEnd.Y - 2.0f }, { ArrowShaftEnd.X + 6.5f, ArrowShaftEnd.Y - 6.5f }, ProjInk, 1.35f);
    if (ProjHover && Input.PrimaryPointer.Pressed)
    {
        SceneLibrarySheetOpen = false;
        if (OpenProjectBrowserCallback)
        {
            OpenProjectBrowserCallback();
        }
    }

    const char* LocalTag  = "PROJECT LOCAL";
    const float LocalTagW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::SemiBold, 8.5f, LocalTag);
    WorkspaceAppearance::ConstructWeightedText(
        Overlay,
        FontWeightClass::SemiBold,
        { Sheet.Right() - 16.0f - LocalTagW, FooterTopY + 13.0f },
        8.5f,
        ColorRgba{ 112u, 124u, 132u, 220u },
        LocalTag);

    Overlay.PopClip();

    if (Input.PrimaryPointer.Pressed && !Sheet.Contains(Cursor) && !TriggerBounds.Contains(Cursor))
    {
        SceneLibrarySheetOpen = false;
    }
}

void ViewportPanel::ConstructAuthoringWorkspaceSheet(
    PixelSpace&             Overlay,
    Rectangle2D             Bounds,
    Rectangle2D             TriggerBounds,
    bool                    FlipAboveTrigger,
    const PaneInputReading& Input)
{
    const Point2D Cursor{ Input.PrimaryPointer.X, Input.PrimaryPointer.Y };
    const auto&   ThemeColors = ControlAppearance::Colors();
    const ColorRgba AccentFill   = ColorQuad::Blend(ColorQuad::FromHex(0x1B1D22u), ThemeColors.Accent, 0.24f).ToRgba8();
    const ColorRgba AccentBorder = ThemeColors.Accent.Faded(0.52f).ToRgba8();
    const ColorRgba AccentText   = ColorQuad::Blend(ThemeColors.Accent, ColorQuad{ 1.0f, 1.0f, 1.0f, 1.0f }, 0.66f).ToRgba8();

    constexpr float SheetW = 312.0f;
    constexpr float SheetH = 248.0f;
    const float SheetX = std::clamp(
        TriggerBounds.Right() - SheetW,
        Bounds.X + 12.0f,
        std::max(Bounds.X + 12.0f, Bounds.Right() - SheetW - 12.0f));
    const float SheetY = FlipAboveTrigger
        ? std::max(Bounds.Y + 12.0f, TriggerBounds.Y - SheetH - 8.0f)
        : std::min(Bounds.Bottom() - SheetH - 12.0f, TriggerBounds.Bottom() + 8.0f);
    const Rectangle2D Sheet{ SheetX, SheetY, SheetW, SheetH };

    Overlay.FillRectangle(Sheet, ColorRgba{ 22u, 23u, 27u, 252u }, 16.0f);
    Overlay.StrokeRectangle(Sheet, ColorRgba{ 255u, 255u, 255u, 28u }, 16.0f, 1.0f);
    Overlay.PushClip(Sheet);

    // Header: WORKSPACES + Top | Bottom segmented switch
    WorkspaceAppearance::ConstructWeightedText(
        Overlay,
        FontWeightClass::SemiBold,
        { Sheet.X + 16.0f, Sheet.Y + 16.5f },
        9.5f,
        ColorRgba{ 142u, 146u, 154u, 230u },
        "WORKSPACES");

    const Rectangle2D SegWell{ Sheet.Right() - 14.0f - 104.0f, Sheet.Y + 10.0f, 104.0f, 26.0f };
    Overlay.FillRectangle(SegWell, ColorRgba{ 11u, 12u, 15u, 255u }, 8.0f);
    Overlay.StrokeRectangle(SegWell, ColorRgba{ 255u, 255u, 255u, 18u }, 8.0f, 1.0f);

    const Rectangle2D TopSeg{ SegWell.X + 2.0f, SegWell.Y + 2.0f, 44.0f, 22.0f };
    const Rectangle2D BotSeg{ TopSeg.Right() + 2.0f, SegWell.Y + 2.0f, 54.0f, 22.0f };
    const bool        TopActive = (WorkspaceDockPlacement == ToolbarDockPlacement::Top);

    if (TopActive)
    {
        Overlay.FillRectangle(TopSeg, ColorRgba{ 44u, 47u, 54u, 255u }, 6.0f);
    }
    else
    {
        Overlay.FillRectangle(BotSeg, ColorRgba{ 44u, 47u, 54u, 255u }, 6.0f);
    }
    WorkspaceAppearance::ConstructWeightedText(
        Overlay,
        FontWeightClass::Medium,
        { TopSeg.X + 11.5f, TopSeg.Y + 4.5f },
        10.5f,
        TopActive ? ColorRgba{ 238u, 240u, 244u, 255u } : ColorRgba{ 148u, 152u, 160u, 235u },
        "Top");
    WorkspaceAppearance::ConstructWeightedText(
        Overlay,
        FontWeightClass::Medium,
        { BotSeg.X + 8.5f, BotSeg.Y + 4.5f },
        10.5f,
        !TopActive ? ColorRgba{ 238u, 240u, 244u, 255u } : ColorRgba{ 148u, 152u, 160u, 235u },
        "Bottom");

    if (TopSeg.Contains(Cursor) && Input.PrimaryPointer.Pressed)
    {
        WorkspaceDockPlacement = ToolbarDockPlacement::Top;
    }
    else if (BotSeg.Contains(Cursor) && Input.PrimaryPointer.Pressed)
    {
        WorkspaceDockPlacement = ToolbarDockPlacement::Bottom;
    }

    Overlay.StrokeLine(
        { Sheet.X + 12.0f, Sheet.Y + 44.0f },
        { Sheet.Right() - 12.0f, Sheet.Y + 44.0f },
        ColorRgba{ 255u, 255u, 255u, 16u },
        1.0f);

    float RowY = Sheet.Y + 52.0f;
    for (const auto& Entry : AuthoringWorkspaceRegistry)
    {
        const bool        RowActive = (Entry.Ordinal == AuthoringWorkspace);
        const Rectangle2D RowRect{ Sheet.X + 10.0f, RowY, Sheet.Width - 20.0f, 36.0f };
        const bool        RowHover = RowRect.Contains(Cursor);

        if (RowActive)
        {
            Overlay.FillRectangle(RowRect, AccentFill, 9.0f);
            Overlay.StrokeRectangle(RowRect, AccentBorder, 9.0f, 1.0f);
        }
        else if (RowHover)
        {
            Overlay.FillRectangle(RowRect, ColorRgba{ 255u, 255u, 255u, 14u }, 9.0f);
        }

        WorkspaceAppearance::ConstructWeightedText(
            Overlay,
            RowActive ? FontWeightClass::SemiBold : FontWeightClass::Medium,
            { RowRect.X + 12.0f, RowRect.Y + 10.0f },
            12.0f,
            RowActive ? AccentText : ColorRgba{ 228u, 230u, 234u, 255u },
            Entry.DisplayLabel);

        const float HintW = WorkspaceAppearance::MeasureWeightedTextWidth(Overlay, FontWeightClass::Regular, 10.5f, Entry.ShortcutText);
        WorkspaceAppearance::ConstructWeightedText(
            Overlay,
            FontWeightClass::Regular,
            { RowRect.Right() - 12.0f - HintW, RowRect.Y + 11.0f },
            10.5f,
            RowActive ? AccentText : ColorRgba{ 132u, 136u, 144u, 225u },
            Entry.ShortcutText);

        if (RowHover && Input.PrimaryPointer.Pressed)
        {
            ConfigureAuthoringWorkspace(Entry.Ordinal);
            Overlay.PopClip();
            return;
        }

        RowY += 38.0f;
    }

    Overlay.PopClip();

    if (Input.PrimaryPointer.Pressed && !Sheet.Contains(Cursor) && !TriggerBounds.Contains(Cursor))
    {
        WorkspaceSheetOpen = false;
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                            TOP-LEVEL VIEWPORT PRESENTATION
//------------------------------------------------------------------------------------------------------------------------

void ViewportPanel::Render(
    PixelSpace&             Surface,
    Rectangle2D             Bounds,
    const PaneInputReading& Input,
    double                  Δt,
    PixelSpace*             OverlaySurface)
{
    if (Bounds.Width <= 4.0f || Bounds.Height <= 4.0f)
    {
        return;
    }

    PixelSpace&   ActiveOverlay = (OverlaySurface != nullptr) ? *OverlaySurface : Surface;
    const Point2D Cursor        = { Input.PrimaryPointer.X, Input.PrimaryPointer.Y };
    const bool    OverlayOpenBefore =
        ConstructSheetOpen ||
        RenderSettingsSheetOpen ||
        RenderMenuOpen ||
        ProjectionDropdownOpen ||
        HeaderDebugDropdownOpen ||
        SceneLibrarySheetOpen ||
        WorkspaceSheetOpen ||
        WorkspaceOptionSheetOpen ||
        WorkspaceDebugSheetOpen ||
        PaintSwatchSheetOpen;

    PushDiagnosticsSample(Δt);
    WorkspaceAppearance::ForwardInputToTextBuffer(ConstructSearchEditor, Input, Δt);

    if (Input.ShortcutWorkspaceIndex >= 0 &&
        Input.ShortcutWorkspaceIndex < static_cast<int32_t>(AuthoringWorkspaceOrdinal::Count))
    {
        ConfigureAuthoringWorkspace(static_cast<AuthoringWorkspaceOrdinal>(Input.ShortcutWorkspaceIndex));
    }

    if (Input.ShortcutAll)
    {
        ConfigureConstructSheetOpen(!ConstructSheetOpen);
    }
    if (Input.EscapePressed)
    {
        ConstructSheetOpen           = false;
        RenderSettingsSheetOpen      = false;
        RenderMenuOpen               = false;
        ProjectionDropdownOpen       = false;
        HeaderDebugDropdownOpen      = false;
        SceneLibrarySheetOpen      = false;
        WorkspaceSheetOpen         = false;
        WorkspaceOptionSheetOpen      = false;
        WorkspaceDebugSheetOpen       = false;
        PaintSwatchSheetOpen       = false;
        ConstructSearchEditor.Active = false;
    }

    const uint32_t ConstructedCount = (AttachedOutliner != nullptr) ? AttachedOutliner->QueryTotalCount() : 0u;
    const uint32_t VisibleCount     = (AttachedOutliner != nullptr) ? AttachedOutliner->QueryVisibleCount() : 0u;

    const auto&     ThemeColors  = ControlAppearance::Colors();
    const ColorRgba AccentFill   = ColorQuad::Blend(ColorQuad::FromHex(0x1B1D22u), ThemeColors.Accent, 0.24f).ToRgba8();
    const ColorRgba AccentBorder = ThemeColors.Accent.Faded(0.52f).ToRgba8();
    const ColorRgba AccentInk    = ColorQuad::Blend(ThemeColors.Accent, ColorQuad{ 1.0f, 1.0f, 1.0f, 1.0f }, 0.66f).ToRgba8();

    Surface.PushClip(Bounds);
    Surface.FillRectangle(Bounds, WorkspaceAppearance::QueryDockedPaneBackground());

    //====================================================================================================================
    // 1. BAND 1: DOCUMENT HEADER (.viewport-heading-row: 52px height, 16px horizontal padding)
    //====================================================================================================================
    constexpr float Band1Height = 52.0f;
    constexpr float OuterInsetX = 16.0f;
    const float     HeaderLeft  = Bounds.X + OuterInsetX;
    const float     HeaderRight = Bounds.Right() - OuterInsetX;
    const float     HeadingY    = Bounds.Y;

    // 1a. Left Scene / Lobby Switcher Trigger
    {
        const char* Prefix = !SceneEyebrowPrefix.empty()
            ? SceneEyebrowPrefix.c_str()
            : (!SceneLibraryEntries.empty() ? "STUDIO LOBBY" : "SCENE");
        char EyebrowBuf[96]{};
        std::snprintf(EyebrowBuf, sizeof(EyebrowBuf), "%s \xC2\xB7 %u OBJECTS", Prefix, ConstructedCount);
        WorkspaceAppearance::ConstructWeightedText(
            Surface,
            FontWeightClass::SemiBold,
            { HeaderLeft, HeadingY + 9.0f },
            9.0f,
            ColorRgba{ 132u, 136u, 144u, 220u },
            EyebrowBuf);

        const std::string& EffectiveTitle = SceneTitle.empty() ? std::string("Scene") : SceneTitle;
        const float TitleW = WorkspaceAppearance::MeasureWeightedTextWidth(
            Surface, FontWeightClass::SemiBold, 13.0f, EffectiveTitle);
        const float TriggerW = std::min(std::max(118.0f, 22.0f + TitleW + 22.0f), std::max(118.0f, HeaderRight - HeaderLeft - 310.0f));
        const Rectangle2D TriggerRect{ HeaderLeft - 4.0f, HeadingY + 21.0f, TriggerW, 26.0f };
        SceneLibraryTriggerBounds = TriggerRect;

        const bool TriggerHover = (!OverlayOpenBefore || SceneLibrarySheetOpen) && TriggerRect.Contains(Cursor);
        if (TriggerHover || SceneLibrarySheetOpen)
        {
            Surface.FillRectangle(TriggerRect, ColorRgba{ 255u, 255u, 255u, static_cast<uint8_t>(SceneLibrarySheetOpen ? 18u : 11u) }, 7.0f);
        }

        // Crisp 14px stroke folder icon
        const Point2D FolderPos{ HeaderLeft, HeadingY + 27.5f };
        const ColorRgba FolderInk{ 154u, 188u, 182u, 245u };
        Surface.StrokeRectangle({ FolderPos.X, FolderPos.Y + 2.5f, 13.5f, 9.5f }, FolderInk, 2.0f, 1.3f);
        Surface.StrokeLine({ FolderPos.X + 1.0f, FolderPos.Y + 2.5f }, { FolderPos.X + 5.5f, FolderPos.Y + 0.5f }, FolderInk, 1.3f);
        Surface.StrokeLine({ FolderPos.X + 5.5f, FolderPos.Y + 0.5f }, { FolderPos.X + 7.5f, FolderPos.Y + 2.5f }, FolderInk, 1.3f);

        const float TruncatedTitleW = std::max(40.0f, TriggerRect.Width - 42.0f);
        WorkspaceAppearance::ConstructTruncatedText(
            Surface,
            FontWeightClass::SemiBold,
            { HeaderLeft + 20.0f, HeadingY + 26.0f },
            TruncatedTitleW,
            13.0f,
            ColorRgba{ 238u, 240u, 242u, 255u },
            EffectiveTitle);

        const float ActualDrawnW = std::min(TitleW, TruncatedTitleW);
        ConstructSmallChevron(
            Surface,
            { HeaderLeft + 20.0f + ActualDrawnW + 10.0f, HeadingY + 34.0f },
            SceneLibrarySheetOpen,
            ColorRgba{ 152u, 158u, 166u, 235u });

        if (TriggerHover && Input.PrimaryPointer.Pressed)
        {
            SceneLibrarySheetOpen = !SceneLibrarySheetOpen;
            WorkspaceSheetOpen    = false;
            WorkspaceOptionSheetOpen = false;
            WorkspaceDebugSheetOpen  = false;
            PaintSwatchSheetOpen  = false;
            ProjectionDropdownOpen  = false;
            ConstructSheetOpen      = false;
            RenderSettingsSheetOpen = false;
            RenderMenuOpen          = false;
        }
    }

    // 1b. Right Live FPS · Tris Readout + [ Edit | Sim | Play ] Segmented Mode Well
    {
        const ExecutionModeStripReading ModeReading{
            static_cast<ExecutionStripPhase>(ExecutionMode),
            PlayPaused,
            true,
            false,
            OverlayOpenBefore,
            "Edit",
            "Sim",
            "Play",
            "Pause",
        };

        constexpr float EditBtnW = 58.0f;
        constexpr float SimBtnW  = 54.0f;
        constexpr float PlayBtnW = 60.0f;
        constexpr float WellW    = 6.0f + EditBtnW + 2.0f + SimBtnW + 2.0f + PlayBtnW;
        constexpr float WellH    = 31.0f;
        const Rectangle2D ModeWell{ HeaderRight - WellW, HeadingY + 10.5f, WellW, WellH };

        Surface.FillRectangle(ModeWell, ColorRgba{ 11u, 12u, 15u, 255u }, 10.0f);
        Surface.StrokeRectangle(ModeWell, ColorRgba{ 255u, 255u, 255u, 17u }, 10.0f, 1.0f);

        auto RenderModeSegment = [&](Rectangle2D Seg, const char* Label, bool Active, int IconOrdinal) -> bool
        {
            const bool Hovered = !ModeReading.OverlayBlockingInput && Seg.Contains(Cursor);
            if (Active)
            {
                Surface.FillRectangle(Seg, ColorRgba{ 44u, 47u, 54u, 255u }, 7.0f);
                Surface.StrokeRectangle(Seg, ColorRgba{ 255u, 255u, 255u, 22u }, 7.0f, 1.0f);
            }
            else if (Hovered)
            {
                Surface.FillRectangle(Seg, ColorRgba{ 28u, 30u, 35u, 255u }, 7.0f);
            }

            const ColorRgba Ink = Active
                ? ColorRgba{ 238u, 240u, 244u, 255u }
                : (Hovered ? ColorRgba{ 212u, 216u, 222u, 255u } : ColorRgba{ 148u, 152u, 160u, 240u });

            const Point2D Ic{ Seg.X + 13.0f, Seg.Center().Y };
            if (IconOrdinal == 0)
            {
                // Pencil icon
                Surface.StrokeLine({ Ic.X - 3.6f, Ic.Y + 3.6f }, { Ic.X + 3.4f, Ic.Y - 3.4f }, Ink, 1.45f);
                Surface.StrokeLine({ Ic.X + 1.4f, Ic.Y - 3.8f }, { Ic.X + 3.8f, Ic.Y - 1.4f }, Ink, 1.25f);
            }
            else if (IconOrdinal == 1)
            {
                // Flask/beaker icon
                Surface.StrokeLine({ Ic.X - 2.2f, Ic.Y - 4.0f }, { Ic.X + 2.2f, Ic.Y - 4.0f }, Ink, 1.3f);
                Surface.StrokeLine({ Ic.X - 1.2f, Ic.Y - 4.0f }, { Ic.X - 1.2f, Ic.Y - 1.4f }, Ink, 1.25f);
                Surface.StrokeLine({ Ic.X + 1.2f, Ic.Y - 4.0f }, { Ic.X + 1.2f, Ic.Y - 1.4f }, Ink, 1.25f);
                Surface.StrokeLine({ Ic.X - 1.2f, Ic.Y - 1.4f }, { Ic.X - 4.0f, Ic.Y + 3.8f }, Ink, 1.25f);
                Surface.StrokeLine({ Ic.X + 1.2f, Ic.Y - 1.4f }, { Ic.X + 4.0f, Ic.Y + 3.8f }, Ink, 1.25f);
                Surface.StrokeLine({ Ic.X - 4.0f, Ic.Y + 3.8f }, { Ic.X + 4.0f, Ic.Y + 3.8f }, Ink, 1.3f);
            }
            else if (IconOrdinal == 2)
            {
                // Play triangle
                const std::array<Point2D, 3> Tri = {{
                    { Ic.X - 3.0f, Ic.Y - 4.0f },
                    { Ic.X + 4.0f, Ic.Y },
                    { Ic.X - 3.0f, Ic.Y + 4.0f },
                }};
                Surface.StrokePolyline(Tri, Ink, 1.35f, true);
            }
            else
            {
                // Pause bars
                Surface.StrokeLine({ Ic.X - 2.2f, Ic.Y - 3.8f }, { Ic.X - 2.2f, Ic.Y + 3.8f }, Ink, 1.6f);
                Surface.StrokeLine({ Ic.X + 2.2f, Ic.Y - 3.8f }, { Ic.X + 2.2f, Ic.Y + 3.8f }, Ink, 1.6f);
            }

            WorkspaceAppearance::ConstructWeightedText(
                Surface,
                Active ? FontWeightClass::SemiBold : FontWeightClass::Medium,
                { Seg.X + 23.0f, Seg.Y + 5.5f },
                11.0f,
                Ink,
                Label);
            return Hovered && Input.PrimaryPointer.Pressed;
        };

        const Rectangle2D EditSeg{ ModeWell.X + 3.0f, ModeWell.Y + 3.0f, EditBtnW, 25.0f };
        const Rectangle2D SimSeg{ EditSeg.Right() + 2.0f, ModeWell.Y + 3.0f, SimBtnW, 25.0f };
        const Rectangle2D PlaySeg{ SimSeg.Right() + 2.0f, ModeWell.Y + 3.0f, PlayBtnW, 25.0f };

        if (RenderModeSegment(EditSeg, "Edit", ExecutionMode == ViewportExecutionMode::Edit, 0))
        {
            ConfigureExecutionMode(ViewportExecutionMode::Edit, false);
        }
        if (RenderModeSegment(SimSeg, "Sim", ExecutionMode == ViewportExecutionMode::Simulate, 1))
        {
            ConfigureExecutionMode(ViewportExecutionMode::Simulate, false);
        }
        const bool ActivelyPlaying = (ExecutionMode == ViewportExecutionMode::Play && !PlayPaused);
        if (RenderModeSegment(PlaySeg, ActivelyPlaying ? "Pause" : "Play", ExecutionMode == ViewportExecutionMode::Play, ActivelyPlaying ? 3 : 2))
        {
            TogglePlayPause();
        }

        float TelemetryRightX = ModeWell.X - 14.0f;

        // Play/Pause/Step/Stop runtime pills when Simulate or Play is active
        if (ExecutionMode != ViewportExecutionMode::Edit)
        {
            const Rectangle2D StopBtn{ TelemetryRightX - 52.0f, ModeWell.Y + 2.0f, 52.0f, 27.0f };
            const bool        StopHover = !OverlayOpenBefore && StopBtn.Contains(Cursor);
            Surface.FillRectangle(
                StopBtn,
                StopHover ? ColorRgba{ 165u, 52u, 48u, 235u } : ColorRgba{ 46u, 30u, 32u, 225u },
                8.0f);
            Surface.StrokeRectangle(StopBtn, ColorRgba{ 235u, 110u, 100u, 110u }, 8.0f, 1.0f);
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Medium, { StopBtn.X + 13.0f, StopBtn.Y + 6.5f }, 11.0f,
                ColorRgba{ 245u, 228u, 225u, 255u }, "Stop");
            if (StopHover && Input.PrimaryPointer.Pressed)
            {
                ConfigureExecutionMode(ViewportExecutionMode::Edit, false);
            }
            TelemetryRightX = StopBtn.X - 8.0f;

            if (PlayPaused)
            {
                const Rectangle2D StepBtn{ TelemetryRightX - 52.0f, ModeWell.Y + 2.0f, 52.0f, 27.0f };
                const bool        StepHover = !OverlayOpenBefore && StepBtn.Contains(Cursor);
                Surface.FillRectangle(
                    StepBtn,
                    StepHover ? ColorRgba{ 58u, 92u, 138u, 235u } : ColorRgba{ 30u, 38u, 52u, 225u },
                    8.0f);
                Surface.StrokeRectangle(StepBtn, ColorRgba{ 130u, 185u, 245u, 115u }, 8.0f, 1.0f);
                WorkspaceAppearance::ConstructWeightedText(
                    Surface, FontWeightClass::Medium, { StepBtn.X + 13.0f, StepBtn.Y + 6.5f }, 11.0f,
                    ColorRgba{ 225u, 238u, 255u, 255u }, "Step");
                if (StepHover && Input.PrimaryPointer.Pressed)
                {
                    RequestSimulationStep();
                }
                TelemetryRightX = StepBtn.X - 8.0f;
            }
        }

        const float CurMs = (LastViewportTiming.TotalFrameMs > 0.05f)
            ? LastViewportTiming.TotalFrameMs
            : IntervalHistoryMs[(HistoryWriteCursor + IntervalHistoryMs.size() - 1u) % IntervalHistoryMs.size()];
        const uint32_t LiveFps = static_cast<uint32_t>(std::clamp(std::round(1000.0f / std::max(1.0f, CurMs)), 1.0f, 999.0f));
        const std::string TrisText = FormatCompactTriangleCount(SceneTriangleCount);
        char FpsTrisBuf[80]{};
        std::snprintf(FpsTrisBuf, sizeof(FpsTrisBuf), "%u FPS \xC2\xB7 %s", LiveFps, TrisText.c_str());
        const float ReadoutW = WorkspaceAppearance::MeasureWeightedTextWidth(
            Surface, FontWeightClass::Medium, 10.5f, FpsTrisBuf);
        if (TelemetryRightX - ReadoutW > SceneLibraryTriggerBounds.Right() + 12.0f)
        {
            WorkspaceAppearance::ConstructWeightedText(
                Surface,
                FontWeightClass::Medium,
                { TelemetryRightX - ReadoutW, HeadingY + 19.5f },
                10.5f,
                ColorRgba{ 138u, 142u, 150u, 225u },
                FpsTrisBuf);
        }
    }

    //====================================================================================================================
    // 2. COMPUTE BAND 2 FLOATING DOCK GEOMETRY & VIEWPORT CANVAS BOUNDS
    //====================================================================================================================
    constexpr float FooterHeight = 46.0f;
    constexpr float DockHeight   = 48.0f;
    const bool      ShowEditDock = (ExecutionMode == ViewportExecutionMode::Edit);
    const ToolbarDockPlacement EffectiveDock = QueryEffectiveToolbarDockPlacement();

    Rectangle2D InsetToolbarBounds{};
    float       CanvasTopY    = HeadingY + Band1Height;
    float       CanvasBottomY = Bounds.Bottom() - FooterHeight;

    if (ShowEditDock)
    {
        if (EffectiveDock == ToolbarDockPlacement::Top)
        {
            InsetToolbarBounds = {
                HeaderLeft,
                HeadingY + Band1Height,
                std::max(40.0f, HeaderRight - HeaderLeft),
                DockHeight,
            };
            CanvasTopY = InsetToolbarBounds.Bottom() + 10.0f;
        }
        else
        {
            InsetToolbarBounds = {
                HeaderLeft,
                Bounds.Bottom() - FooterHeight - DockHeight,
                std::max(40.0f, HeaderRight - HeaderLeft),
                DockHeight,
            };
            CanvasBottomY = InsetToolbarBounds.Y - 10.0f;
        }
    }

    const Rectangle2D CanvasBounds{
        HeaderLeft,
        CanvasTopY,
        std::max(20.0f, HeaderRight - HeaderLeft),
        std::max(20.0f, CanvasBottomY - CanvasTopY),
    };

    //====================================================================================================================
    // 3. RENDER 3D VIEWPORT CANVAS & DIAGNOSTICS OVERLAY
    //====================================================================================================================
    if (!SplitViewportEnabled)
    {
        RenderCanvasPane(Surface, CanvasBounds, PrimaryProjection, 0u, ConstructedCount, Input, OverlayOpenBefore);
    }
    else
    {
        const float       PaneGap = 2.0f;
        const float       HalfW   = (CanvasBounds.Width - PaneGap) * 0.5f;
        const Rectangle2D LeftPane{ CanvasBounds.X, CanvasBounds.Y, HalfW, CanvasBounds.Height };
        const Rectangle2D RightPane{ LeftPane.Right() + PaneGap, CanvasBounds.Y, HalfW, CanvasBounds.Height };

        Surface.FillRectangle(CanvasBounds, ColorRgba{ 38u, 38u, 38u, 255u });
        RenderCanvasPane(Surface, LeftPane, PrimaryProjection, 0u, ConstructedCount, Input, OverlayOpenBefore);
        RenderCanvasPane(Surface, RightPane, SecondaryProjection, 1u, ConstructedCount, Input, OverlayOpenBefore);
    }

    if (DiagnosticsVisible)
    {
        RenderDiagnosticsPanel(Surface, CanvasBounds, ConstructedCount, VisibleCount, Input);
    }

    //====================================================================================================================
    // 4. BAND 2: SINGLE DATA-DRIVEN FLOATING DOCK CAPSULE (.vp-tools-bar)
    //====================================================================================================================
    Rectangle2D ConstructControlWellBtn{};
    Rectangle2D ProjectionCapsuleBounds{};
    if (ShowEditDock)
    {
        const bool CompactDock = (InsetToolbarBounds.Width <= 1180.0f);
        const bool TightDock   = (InsetToolbarBounds.Width <= 980.0f);
        const bool BottomDocked    = (EffectiveDock == ToolbarDockPlacement::Bottom);

        Surface.FillRectangle(
            InsetToolbarBounds,
            BottomDocked ? ColorRgba{ 20u, 22u, 26u, 218u } : ColorRgba{ 23u, 24u, 28u, 255u },
            16.0f);
        Surface.StrokeRectangle(
            InsetToolbarBounds,
            BottomDocked ? ColorRgba{ 255u, 255u, 255u, 26u } : ColorRgba{ 255u, 255u, 255u, 20u },
            16.0f,
            1.0f);

        Surface.PushClip(InsetToolbarBounds);

        const auto& RegistryEntry = QueryWorkspaceRegistryEntry(AuthoringWorkspace);
        auto&       Selection    = AuthoringSelections[static_cast<std::size_t>(AuthoringWorkspace)];
        const float PadX         = TightDock ? 6.0f : (CompactDock ? 7.0f : 8.0f);
        const float CapsuleH        = TightDock ? 28.0f : (CompactDock ? 30.0f : 32.0f);
        const float CapsuleY        = InsetToolbarBounds.Center().Y - CapsuleH * 0.5f;

        // 4a. Right Fixed Tail (laid out right-to-left so Left Flex Zone clips cleanly before it)
        float TailRightX = InsetToolbarBounds.Right() - PadX;

        // Recessed 999px Utility Well (6 borderless ghost icons)
        const float UtilIconD = TightDock ? 25.0f : 28.0f;
        const float UtilGap   = TightDock ? 1.0f : 2.0f;
        const float UtilWellH = UtilIconD + 4.0f;
        const float UtilWellW = 4.0f + 6.0f * UtilIconD + 5.0f * UtilGap;
        const Rectangle2D ControlWell{
            TailRightX - UtilWellW,
            InsetToolbarBounds.Center().Y - UtilWellH * 0.5f,
            UtilWellW,
            UtilWellH,
        };
        Surface.FillRectangle(ControlWell, ColorRgba{ 9u, 10u, 13u, 172u }, UtilWellH * 0.5f);
        Surface.StrokeRectangle(ControlWell, ColorRgba{ 255u, 255u, 255u, 19u }, UtilWellH * 0.5f, 1.0f);

        auto ConstructGhostControlIcon = [&](uint32_t SlotIdx, bool ToggledOn, auto ConstructIconFn) -> Rectangle2D
        {
            const Rectangle2D Btn{
                ControlWell.X + 2.0f + static_cast<float>(SlotIdx) * (UtilIconD + UtilGap),
                ControlWell.Y + 2.0f,
                UtilIconD,
                UtilIconD,
            };
            const bool Hovered = !OverlayOpenBefore && Btn.Contains(Cursor);
            if (ToggledOn)
            {
                Surface.FillRectangle(Btn, AccentFill, UtilIconD * 0.5f);
            }
            else if (Hovered)
            {
                Surface.FillRectangle(Btn, ColorRgba{ 255u, 255u, 255u, 18u }, UtilIconD * 0.5f);
            }
            const ColorRgba Ink = ToggledOn
                ? AccentInk
                : (Hovered ? ColorRgba{ 234u, 236u, 240u, 255u } : ColorRgba{ 160u, 164u, 172u, 240u });
            ConstructIconFn(Btn, Ink);
            return Btn;
        };

        // [0] Dock Top/Bottom toggle
        const Rectangle2D DockUtilBtn = ConstructGhostControlIcon(
            0u,
            WorkspaceDockPlacement == ToolbarDockPlacement::Bottom,
            [&](Rectangle2D Btn, ColorRgba Ink)
            { ConstructDockPlacementIcon(Surface, Btn.Center(), 14.5f, WorkspaceDockPlacement, Ink); });
        if (!OverlayOpenBefore && DockUtilBtn.Contains(Cursor) && Input.PrimaryPointer.Pressed)
        {
            WorkspaceDockPlacement = (WorkspaceDockPlacement == ToolbarDockPlacement::Top)
                ? ToolbarDockPlacement::Bottom
                : ToolbarDockPlacement::Top;
        }

        // [1] Construct (+ crosshair icon matching HTML .vp-utility-well)
        ConstructControlWellBtn = ConstructGhostControlIcon(
            1u,
            ConstructSheetOpen,
            [&](Rectangle2D Btn, ColorRgba Ink)
            {
                const Point2D C = Btn.Center();
                Surface.StrokeLine({ C.X - 5.2f, C.Y }, { C.X + 5.2f, C.Y }, Ink, 1.5f);
                Surface.StrokeLine({ C.X, C.Y - 5.2f }, { C.X, C.Y + 5.2f }, Ink, 1.5f);
            });
        if ((!OverlayOpenBefore || ConstructSheetOpen) && ConstructControlWellBtn.Contains(Cursor) && Input.PrimaryPointer.Pressed)
        {
            ConfigureConstructSheetOpen(!ConstructSheetOpen);
        }

        // [2] Frame Selection
        const float UtilIconOff = (UtilIconD - 15.0f) * 0.5f;
        const Rectangle2D FitSelectionBtn = ConstructGhostControlIcon(
            2u,
            false,
            [&](Rectangle2D Btn, ColorRgba Ink)
            { WorkspaceAppearance::ConstructFocusIcon(Surface, { Btn.X + UtilIconOff, Btn.Y + UtilIconOff }, 15.0f, Ink); });
        if (!OverlayOpenBefore && FitSelectionBtn.Contains(Cursor) && Input.PrimaryPointer.Pressed)
        {
            ViewportZoomScale = 1.0f;
            if (OnNavigationDirective)
            {
                OnNavigationDirective(ViewportNavigationDirective::FitView);
            }
        }

        // [3] Split View
        const Rectangle2D SplitUtilBtn = ConstructGhostControlIcon(
            3u,
            SplitViewportEnabled,
            [&](Rectangle2D Btn, ColorRgba Ink)
            {
                WorkspaceAppearance::ConstructSplitViewportIcon(
                    Surface,
                    { Btn.X + UtilIconOff, Btn.Y + UtilIconOff },
                    15.0f,
                    Ink,
                    SplitViewportEnabled ? AccentFill : ColorRgba{ 16u, 17u, 20u, 255u });
            });
        if (!OverlayOpenBefore && SplitUtilBtn.Contains(Cursor) && Input.PrimaryPointer.Pressed)
        {
            ConfigureSplitViewport(!SplitViewportEnabled);
        }

        // [4] Diagnostics
        const Rectangle2D DiagUtilBtn = ConstructGhostControlIcon(
            4u,
            DiagnosticsVisible,
            [&](Rectangle2D Btn, ColorRgba Ink)
            { WorkspaceAppearance::ConstructDiagnosticsIcon(Surface, { Btn.X + UtilIconOff, Btn.Y + UtilIconOff }, 15.0f, Ink); });
        if (!OverlayOpenBefore && DiagUtilBtn.Contains(Cursor) && Input.PrimaryPointer.Pressed)
        {
            DiagnosticsVisible = !DiagnosticsVisible;
        }

        // [5] Render Settings (opens the untouched RenderSettingsSheet)
        SettingsGearBounds = ConstructGhostControlIcon(
            5u,
            RenderSettingsSheetOpen || RenderMenuOpen,
            [&](Rectangle2D Btn, ColorRgba Ink)
            { ConstructSettingsGearIcon(Surface, Btn.Center(), 15.0f, Ink); });
        RenderMenuButtonBounds = SettingsGearBounds;
        if ((!OverlayOpenBefore || RenderSettingsSheetOpen) && SettingsGearBounds.Contains(Cursor) && Input.PrimaryPointer.Pressed)
        {
            ConfigureRenderSettingsSheetOpen(!RenderSettingsSheetOpen);
        }

        TailRightX = ControlWell.X - 6.0f;

        // Projection Capsule (Camera icon + Perspective/Ortho/Top/Front/Right/2D Map + chevron)
        {
            const ViewportProjectionPreset ActivePreset =
                (SplitViewportEnabled && ActivePaneIndex == 1u) ? SecondaryProjection : PrimaryProjection;
            const char* ProjLabel = WorkspaceAppearance::QueryProjectionPresetLabel(ActivePreset);
            const float ProjTextW = WorkspaceAppearance::MeasureWeightedTextWidth(
                Surface, FontWeightClass::Medium, 11.0f, ProjLabel);
            const float ProjW = std::max(108.0f, 28.0f + ProjTextW + 24.0f);
            ProjectionCapsuleBounds = { TailRightX - ProjW, CapsuleY, ProjW, CapsuleH };

            const bool ProjHover = (!OverlayOpenBefore || ProjectionDropdownOpen) && ProjectionCapsuleBounds.Contains(Cursor);
            Surface.FillRectangle(
                ProjectionCapsuleBounds,
                ProjectionDropdownOpen
                    ? ColorRgba{ 42u, 45u, 52u, 255u }
                    : (ProjHover ? ColorRgba{ 36u, 38u, 44u, 255u } : ColorRgba{ 30u, 32u, 37u, 255u }),
                CapsuleH * 0.5f);
            Surface.StrokeRectangle(
                ProjectionCapsuleBounds,
                ColorRgba{ 255u, 255u, 255u, static_cast<uint8_t>(ProjectionDropdownOpen ? 36u : 22u) },
                CapsuleH * 0.5f,
                1.0f);

            // Small camera body outline
            const Point2D CamC{ ProjectionCapsuleBounds.X + 14.5f, ProjectionCapsuleBounds.Center().Y };
            const ColorRgba ProjInk{ 216u, 220u, 226u, 255u };
            Surface.StrokeRectangle({ CamC.X - 4.8f, CamC.Y - 3.2f, 7.2f, 6.4f }, ProjInk, 1.5f, 1.3f);
            const std::array<Point2D, 3> Lens = {{
                { CamC.X + 2.4f, CamC.Y },
                { CamC.X + 5.2f, CamC.Y - 2.4f },
                { CamC.X + 5.2f, CamC.Y + 2.4f },
            }};
            Surface.StrokePolyline(Lens, ProjInk, 1.25f, true);

            WorkspaceAppearance::ConstructWeightedText(
                Surface,
                FontWeightClass::Medium,
                { ProjectionCapsuleBounds.X + 25.5f, ProjectionCapsuleBounds.Y + (CapsuleH - 12.0f) * 0.5f },
                11.0f,
                ProjInk,
                ProjLabel);
            ConstructSmallChevron(
                Surface,
                { ProjectionCapsuleBounds.Right() - 12.0f, ProjectionCapsuleBounds.Center().Y + 0.5f },
                ProjectionDropdownOpen,
                ColorRgba{ 152u, 156u, 164u, 235u });

            if (ProjHover && Input.PrimaryPointer.Pressed)
            {
                ActiveProjectionAnchorBounds = ProjectionCapsuleBounds;
                ProjectionDropdownOpen       = !ProjectionDropdownOpen;
                WorkspaceSheetOpen         = false;
                WorkspaceOptionSheetOpen      = false;
                WorkspaceDebugSheetOpen       = false;
                PaintSwatchSheetOpen       = false;
                SceneLibrarySheetOpen      = false;
                ConstructSheetOpen           = false;
                RenderSettingsSheetOpen      = false;
            }
            TailRightX = ProjectionCapsuleBounds.X - 6.0f;
        }

        // Workspace Picker Capsule ("Object v" neutral / "Mesh v", "UV v", "Paint v", "Terrain v" theme-accented)
        {
            const bool  FocusedWorkspaceActive = (AuthoringWorkspace != AuthoringWorkspaceOrdinal::Placement);
            const float WsTextW = WorkspaceAppearance::MeasureWeightedTextWidth(
                Surface, FontWeightClass::SemiBold, 11.0f, RegistryEntry.DisplayLabel);
            const float WsW = std::max(72.0f, 14.0f + WsTextW + 24.0f);
            WorkspacePickerBounds = { TailRightX - WsW, CapsuleY, WsW, CapsuleH };

            const bool WsHover = (!OverlayOpenBefore || WorkspaceSheetOpen) && WorkspacePickerBounds.Contains(Cursor);
            const ColorRgba WsFill = FocusedWorkspaceActive
                ? AccentFill
                : (WsHover || WorkspaceSheetOpen ? ColorRgba{ 36u, 38u, 44u, 255u } : ColorRgba{ 30u, 32u, 37u, 255u });
            const ColorRgba WsStroke = FocusedWorkspaceActive
                ? AccentBorder
                : ColorRgba{ 255u, 255u, 255u, static_cast<uint8_t>(WorkspaceSheetOpen ? 36u : 22u) };
            const ColorRgba WsInk = FocusedWorkspaceActive ? AccentInk : ColorRgba{ 226u, 228u, 234u, 255u };

            Surface.FillRectangle(WorkspacePickerBounds, WsFill, CapsuleH * 0.5f);
            Surface.StrokeRectangle(WorkspacePickerBounds, WsStroke, CapsuleH * 0.5f, 1.0f);
            WorkspaceAppearance::ConstructWeightedText(
                Surface,
                FocusedWorkspaceActive ? FontWeightClass::SemiBold : FontWeightClass::Medium,
                { WorkspacePickerBounds.X + 13.0f, WorkspacePickerBounds.Y + (CapsuleH - 12.0f) * 0.5f },
                11.0f,
                WsInk,
                RegistryEntry.DisplayLabel);
            ConstructSmallChevron(
                Surface,
                { WorkspacePickerBounds.Right() - 12.0f, WorkspacePickerBounds.Center().Y + 0.5f },
                WorkspaceSheetOpen,
                FocusedWorkspaceActive ? AccentInk : ColorRgba{ 152u, 156u, 164u, 235u });

            if (WsHover && Input.PrimaryPointer.Pressed)
            {
                WorkspaceSheetOpen    = !WorkspaceSheetOpen;
                WorkspaceOptionSheetOpen = false;
                WorkspaceDebugSheetOpen  = false;
                PaintSwatchSheetOpen  = false;
                ProjectionDropdownOpen  = false;
                SceneLibrarySheetOpen = false;
                ConstructSheetOpen      = false;
                RenderSettingsSheetOpen = false;
            }
            TailRightX = WorkspacePickerBounds.X - 6.0f;
        }

        // Quiet neutral "Done" button when in a focused sub-workspace (Mesh / UV / Paint / Terrain)
        if (AuthoringWorkspace != AuthoringWorkspaceOrdinal::Placement)
        {
            const float     DoneW = 54.0f;
            const Rectangle2D DoneBtn{ TailRightX - DoneW, CapsuleY, DoneW, CapsuleH };
            const bool      DoneHover = !OverlayOpenBefore && DoneBtn.Contains(Cursor);
            Surface.FillRectangle(
                DoneBtn,
                DoneHover ? ColorRgba{ 255u, 255u, 255u, 22u } : ColorRgba{ 255u, 255u, 255u, 12u },
                CapsuleH * 0.5f);
            Surface.StrokeRectangle(DoneBtn, ColorRgba{ 255u, 255u, 255u, 24u }, CapsuleH * 0.5f, 1.0f);
            WorkspaceAppearance::ConstructWeightedText(
                Surface,
                FontWeightClass::Medium,
                { DoneBtn.X + 13.0f, DoneBtn.Y + (CapsuleH - 12.0f) * 0.5f },
                11.0f,
                ColorRgba{ 216u, 220u, 226u, 255u },
                "Done");
            if (DoneHover && Input.PrimaryPointer.Pressed)
            {
                ConfigureAuthoringWorkspace(AuthoringWorkspaceOrdinal::Placement);
            }
            TailRightX = DoneBtn.X - 8.0f;
        }

        // 4b. Left Flex Zone: Circular Tools + Sub-group Micro-dividers + Main Divider + Option + Debug + Swatch
        const Rectangle2D LeftZoneClip{
            InsetToolbarBounds.X + PadX,
            InsetToolbarBounds.Y,
            std::max(10.0f, TailRightX - (InsetToolbarBounds.X + PadX)),
            InsetToolbarBounds.Height,
        };
        Surface.PushClip(LeftZoneClip);

        const float ToolD   = TightDock ? 28.0f : (CompactDock ? 32.0f : 34.0f);
        const float ToolGap = TightDock ? 2.0f : (CompactDock ? 3.0f : 4.0f);
        const float ToolY   = InsetToolbarBounds.Center().Y - ToolD * 0.5f;
        float       CursorX = LeftZoneClip.X;

        for (uint32_t ToolIdx = 0u; ToolIdx < static_cast<uint32_t>(RegistryEntry.Tools.size()); ++ToolIdx)
        {
            const auto& ToolDesc = RegistryEntry.Tools[ToolIdx];
            if (ToolDesc.BreakBefore && ToolIdx > 0u)
            {
                CursorX += TightDock ? 2.0f : 3.0f;
                Surface.StrokeLine(
                    { CursorX, InsetToolbarBounds.Center().Y - 7.5f },
                    { CursorX, InsetToolbarBounds.Center().Y + 7.5f },
                    ColorRgba{ 255u, 255u, 255u, 20u },
                    1.0f);
                CursorX += (TightDock ? 2.5f : 4.0f) + ToolGap * 0.5f;
            }

            const Rectangle2D ToolBtn{ CursorX, ToolY, ToolD, ToolD };
            if (ToolBtn.Right() > LeftZoneClip.Right())
            {
                break;
            }

            const bool RowActive = (Selection.ActiveToolIndex == ToolIdx);
            const bool Hovered  = !OverlayOpenBefore && ToolBtn.Contains(Cursor);

            Surface.FillCircle(
                ToolBtn.Center(),
                ToolD * 0.5f,
                RowActive
                    ? AccentFill
                    : (Hovered ? ColorRgba{ 38u, 40u, 46u, 255u } : ColorRgba{ 28u, 30u, 35u, 255u }));
            Surface.StrokeCircle(
                ToolBtn.Center(),
                ToolD * 0.5f,
                RowActive
                    ? AccentBorder
                    : ColorRgba{ 255u, 255u, 255u, static_cast<uint8_t>(Hovered ? 32u : 19u) },
                1.0f);

            ConstructAuthoringSymbol(
                Surface,
                ToolBtn.Center(),
                TightDock ? 14.5f : 16.0f,
                ToolDesc.Symbol,
                RowActive
                    ? AccentInk
                    : (Hovered ? ColorRgba{ 238u, 240u, 244u, 255u } : ColorRgba{ 196u, 200u, 208u, 255u }));

            if (Hovered)
            {
                char TipTitle[64]{};
                std::snprintf(TipTitle, sizeof(TipTitle), "%s (%s)", ToolDesc.DisplayLabel, ToolDesc.ShortcutHint);
                ControlAppearance::RecordHoveredTooltip(ToolBtn, OptionalTooltip::FromText(TipTitle));
            }
            if (Hovered && Input.PrimaryPointer.Pressed)
            {
                Selection.ActiveToolIndex = ToolIdx;
                if (AuthoringToolChangedCallback)
                {
                    AuthoringToolChangedCallback(AuthoringWorkspace, ToolIdx);
                }
            }

            CursorX += ToolD + ToolGap;
        }

        // Main 1x20px cluster divider before Option & Debug dropdown capsules
        CursorX += TightDock ? 2.0f : 4.0f;
        if (CursorX + 8.0f < LeftZoneClip.Right())
        {
            Surface.StrokeLine(
                { CursorX, InsetToolbarBounds.Center().Y - 10.0f },
                { CursorX, InsetToolbarBounds.Center().Y + 10.0f },
                ColorRgba{ 255u, 255u, 255u, 28u },
                1.0f);
            CursorX += TightDock ? 5.0f : 9.0f;
        }

        // Single Option Dropdown Capsule
        if (!RegistryEntry.OptionChoices.empty())
        {
            const uint32_t OptIdx = std::min<uint32_t>(
                Selection.ActiveOptionIndex,
                static_cast<uint32_t>(RegistryEntry.OptionChoices.size() - 1u));
            const char* OptLabel = RegistryEntry.OptionChoices[OptIdx];
            const float OptTextW = WorkspaceAppearance::MeasureWeightedTextWidth(
                Surface, FontWeightClass::Medium, TightDock ? 10.5f : 11.0f, OptLabel);
            const float OptW = std::max(TightDock ? 74.0f : 94.0f, (TightDock ? 10.0f : 13.0f) + OptTextW + (TightDock ? 20.0f : 24.0f));
            if (CursorX + OptW <= LeftZoneClip.Right())
            {
                WorkspaceOptionBounds = { CursorX, CapsuleY, OptW, CapsuleH };
                const bool OptHover = (!OverlayOpenBefore || WorkspaceOptionSheetOpen) && WorkspaceOptionBounds.Contains(Cursor);
                Surface.FillRectangle(
                    WorkspaceOptionBounds,
                    WorkspaceOptionSheetOpen || OptHover ? ColorRgba{ 36u, 38u, 44u, 255u } : ColorRgba{ 30u, 32u, 37u, 255u },
                    CapsuleH * 0.5f);
                Surface.StrokeRectangle(
                    WorkspaceOptionBounds,
                    ColorRgba{ 255u, 255u, 255u, static_cast<uint8_t>(WorkspaceOptionSheetOpen ? 36u : 22u) },
                    CapsuleH * 0.5f,
                    1.0f);
                WorkspaceAppearance::ConstructWeightedText(
                    Surface,
                    FontWeightClass::Medium,
                    { WorkspaceOptionBounds.X + (TightDock ? 10.0f : 12.5f), WorkspaceOptionBounds.Y + (CapsuleH - 12.0f) * 0.5f },
                    TightDock ? 10.5f : 11.0f,
                    ColorRgba{ 222u, 224u, 230u, 255u },
                    OptLabel);
                ConstructSmallChevron(
                    Surface,
                    { WorkspaceOptionBounds.Right() - 10.5f, WorkspaceOptionBounds.Center().Y + 0.5f },
                    WorkspaceOptionSheetOpen,
                    ColorRgba{ 152u, 156u, 164u, 235u });

                if (OptHover && Input.PrimaryPointer.Pressed)
                {
                    WorkspaceOptionSheetOpen = !WorkspaceOptionSheetOpen;
                    WorkspaceDebugSheetOpen  = false;
                    PaintSwatchSheetOpen  = false;
                    WorkspaceSheetOpen    = false;
                    ProjectionDropdownOpen  = false;
                    SceneLibrarySheetOpen = false;
                }
                CursorX += OptW + (TightDock ? 4.0f : 6.0f);
            }
        }

        // Single Consolidated Debug Dropdown Capsule (accented ONLY when ActiveDebugIndex != 0)
        if (!RegistryEntry.DebugChoices.empty())
        {
            const uint32_t DbgIdx = std::min<uint32_t>(
                Selection.ActiveDebugIndex,
                static_cast<uint32_t>(RegistryEntry.DebugChoices.size() - 1u));
            const bool  DbgNonDefault = (DbgIdx != 0u);
            const char* DbgLabel      = RegistryEntry.DebugChoices[DbgIdx];
            const float DbgTextW      = WorkspaceAppearance::MeasureWeightedTextWidth(
                Surface, DbgNonDefault ? FontWeightClass::SemiBold : FontWeightClass::Medium, TightDock ? 10.5f : 11.0f, DbgLabel);
            const float DbgW = std::max(TightDock ? 66.0f : 84.0f, (TightDock ? 10.0f : 13.0f) + DbgTextW + (TightDock ? 20.0f : 24.0f));
            if (CursorX + DbgW <= LeftZoneClip.Right())
            {
                WorkspaceDebugBounds = { CursorX, CapsuleY, DbgW, CapsuleH };
                const bool DbgHover = (!OverlayOpenBefore || WorkspaceDebugSheetOpen) && WorkspaceDebugBounds.Contains(Cursor);
                Surface.FillRectangle(
                    WorkspaceDebugBounds,
                    DbgNonDefault
                        ? AccentFill
                        : (WorkspaceDebugSheetOpen || DbgHover ? ColorRgba{ 36u, 38u, 44u, 255u } : ColorRgba{ 30u, 32u, 37u, 255u }),
                    CapsuleH * 0.5f);
                Surface.StrokeRectangle(
                    WorkspaceDebugBounds,
                    DbgNonDefault
                        ? AccentBorder
                        : ColorRgba{ 255u, 255u, 255u, static_cast<uint8_t>(WorkspaceDebugSheetOpen ? 36u : 22u) },
                    CapsuleH * 0.5f,
                    1.0f);
                WorkspaceAppearance::ConstructWeightedText(
                    Surface,
                    DbgNonDefault ? FontWeightClass::SemiBold : FontWeightClass::Medium,
                    { WorkspaceDebugBounds.X + (TightDock ? 10.0f : 12.5f), WorkspaceDebugBounds.Y + (CapsuleH - 12.0f) * 0.5f },
                    TightDock ? 10.5f : 11.0f,
                    DbgNonDefault ? AccentInk : ColorRgba{ 222u, 224u, 230u, 255u },
                    DbgLabel);
                ConstructSmallChevron(
                    Surface,
                    { WorkspaceDebugBounds.Right() - 10.5f, WorkspaceDebugBounds.Center().Y + 0.5f },
                    WorkspaceDebugSheetOpen,
                    DbgNonDefault ? AccentInk : ColorRgba{ 152u, 156u, 164u, 235u });

                if (DbgHover && Input.PrimaryPointer.Pressed)
                {
                    WorkspaceDebugSheetOpen  = !WorkspaceDebugSheetOpen;
                    WorkspaceOptionSheetOpen = false;
                    PaintSwatchSheetOpen  = false;
                    WorkspaceSheetOpen    = false;
                    ProjectionDropdownOpen  = false;
                    SceneLibrarySheetOpen = false;
                }
                CursorX += DbgW + (TightDock ? 4.0f : 6.0f);
            }
        }

        // Circular Paint Colour Swatch (shown exclusively in Paint workspace)
        if (RegistryEntry.SupportsColorSwatch && CursorX + CapsuleH <= LeftZoneClip.Right())
        {
            PaintSwatchBounds = { CursorX, CapsuleY, CapsuleH, CapsuleH };
            const bool SwatchHover = (!OverlayOpenBefore || PaintSwatchSheetOpen) && PaintSwatchBounds.Contains(Cursor);
            Surface.FillCircle(PaintSwatchBounds.Center(), CapsuleH * 0.5f, Selection.PaintSwatchColor);
            Surface.StrokeCircle(
                PaintSwatchBounds.Center(),
                CapsuleH * 0.5f,
                ColorRgba{ 255u, 255u, 255u, static_cast<uint8_t>(SwatchHover || PaintSwatchSheetOpen ? 130u : 72u) },
                2.0f);
            if (SwatchHover && Input.PrimaryPointer.Pressed)
            {
                PaintSwatchSheetOpen  = !PaintSwatchSheetOpen;
                WorkspaceOptionSheetOpen = false;
                WorkspaceDebugSheetOpen  = false;
                WorkspaceSheetOpen    = false;
            }
        }

        Surface.PopClip();
        Surface.PopClip();
    }

    //====================================================================================================================
    // 5. VIEWPORT FOOTER (.viewport-footer: 46px height)
    //====================================================================================================================
    const Rectangle2D FooterBounds{ HeaderLeft, Bounds.Bottom() - FooterHeight, CanvasBounds.Width, FooterHeight };
    {
        float       FootX = FooterBounds.X + 2.0f;
        const float FootY = FooterBounds.Y + 17.0f;

        const char* StatusWord = "READY";
        ColorRgba   StatusInk  = WorkspaceSurfaceColors::StatusGreen;
        if (ExecutionMode == ViewportExecutionMode::Simulate)
        {
            StatusWord = "SIMULATING";
            StatusInk  = WorkspaceSurfaceColors::PreviewGoldInk;
        }
        else if (ExecutionMode == ViewportExecutionMode::Play)
        {
            StatusWord = PlayPaused ? "PAUSED" : "PLAYING";
            StatusInk  = PlayPaused ? WorkspaceSurfaceColors::SelectionAmber : WorkspaceSurfaceColors::StatusGreen;
        }

        WorkspaceAppearance::ConstructWeightedText(Surface, FontWeightClass::SemiBold, { FootX, FootY }, 10.0f, StatusInk, StatusWord);
        FootX += WorkspaceAppearance::MeasureWeightedTextWidth(Surface, FontWeightClass::SemiBold, 10.0f, StatusWord) + 7.0f;

        char TailSummary[256]{};
        std::snprintf(
            TailSummary,
            sizeof(TailSummary),
            "\xC2\xB7  CONSTRUCTED %u  \xC2\xB7  %u visible  \xC2\xB7  %s%s%s%s",
            ConstructedCount,
            VisibleCount,
            QueryQualityTierName(DisplaySettings.QualityTier),
            SplitViewportEnabled ? "  \xC2\xB7  SPLIT VIEW" : "",
            ProbeReadoutText.empty() ? "" : "  \xC2\xB7  ",
            ProbeReadoutText.c_str());

        const char* RightHint = (AuthoringWorkspace != AuthoringWorkspaceOrdinal::Placement)
            ? ((EffectiveDock == ToolbarDockPlacement::Bottom)
                   ? "Alt+1..5 Workspaces \xC2\xB7 Bottom Glass Dock"
                   : "Alt+1..5 Workspaces")
            : "";
        const float RightHintW = (RightHint[0] != '\0')
            ? WorkspaceAppearance::MeasureWeightedTextWidth(Surface, FontWeightClass::Regular, 10.0f, RightHint) + 16.0f
            : 0.0f;

        WorkspaceAppearance::ConstructTruncatedText(
            Surface,
            FontWeightClass::Regular,
            { FootX, FootY },
            std::max(20.0f, FooterBounds.Right() - RightHintW - FootX),
            10.0f,
            ColorRgba{ 122u, 126u, 134u, 255u },
            TailSummary);

        if (RightHintW > 0.0f && FooterBounds.Width > 420.0f)
        {
            WorkspaceAppearance::ConstructWeightedText(
                Surface,
                FontWeightClass::Regular,
                { FooterBounds.Right() - (RightHintW - 16.0f), FootY },
                10.0f,
                ColorRgba{ 112u, 116u, 124u, 230u },
                RightHint);
        }
    }

    Surface.PopClip();

    //====================================================================================================================
    // 6. FOREGROUND POPOVERS & MODAL SHEETS
    //====================================================================================================================
    if (SceneLibrarySheetOpen)
    {
        ConstructSceneLibrarySheet(ActiveOverlay, Bounds, SceneLibraryTriggerBounds, Input);
    }

    if (WorkspaceSheetOpen && ShowEditDock)
    {
        ConstructAuthoringWorkspaceSheet(
            ActiveOverlay,
            Bounds,
            WorkspacePickerBounds,
            EffectiveDock == ToolbarDockPlacement::Bottom,
            Input);
    }

    if (WorkspaceOptionSheetOpen && ShowEditDock)
    {
        const auto& RegistryEntry = QueryWorkspaceRegistryEntry(AuthoringWorkspace);
        if (!RegistryEntry.OptionChoices.empty())
        {
            auto&       Selection  = AuthoringSelections[static_cast<std::size_t>(AuthoringWorkspace)];
            const uint32_t CurIdx  = std::min<uint32_t>(Selection.ActiveOptionIndex, static_cast<uint32_t>(RegistryEntry.OptionChoices.size() - 1u));
            uint32_t    ChosenIdx  = CurIdx;
            const Rectangle2D DropSheet = DropdownSelector::QuerySheetBounds(
                ActiveOverlay, WorkspaceOptionBounds, RegistryEntry.OptionChoices.data(), static_cast<uint32_t>(RegistryEntry.OptionChoices.size()));
            if (DropdownSelector::ConstructOptionSheet(
                    ActiveOverlay,
                    WorkspaceOptionBounds,
                    RegistryEntry.OptionChoices.data(),
                    static_cast<uint32_t>(RegistryEntry.OptionChoices.size()),
                    CurIdx,
                    Input.PrimaryPointer,
                    ChosenIdx).Clicked)
            {
                ConfigureActiveOptionIndex(AuthoringWorkspace, ChosenIdx);
                WorkspaceOptionSheetOpen = false;
            }
            else if (OverlayOpenBefore && Input.PrimaryPointer.Pressed &&
                     !DropSheet.Contains(Cursor) && !WorkspaceOptionBounds.Contains(Cursor))
            {
                WorkspaceOptionSheetOpen = false;
            }
        }
    }

    if (WorkspaceDebugSheetOpen && ShowEditDock)
    {
        const auto& RegistryEntry = QueryWorkspaceRegistryEntry(AuthoringWorkspace);
        if (!RegistryEntry.DebugChoices.empty())
        {
            auto&       Selection  = AuthoringSelections[static_cast<std::size_t>(AuthoringWorkspace)];
            const uint32_t CurIdx  = std::min<uint32_t>(Selection.ActiveDebugIndex, static_cast<uint32_t>(RegistryEntry.DebugChoices.size() - 1u));
            uint32_t    ChosenIdx  = CurIdx;
            const Rectangle2D DropSheet = DropdownSelector::QuerySheetBounds(
                ActiveOverlay, WorkspaceDebugBounds, RegistryEntry.DebugChoices.data(), static_cast<uint32_t>(RegistryEntry.DebugChoices.size()));
            if (DropdownSelector::ConstructOptionSheet(
                    ActiveOverlay,
                    WorkspaceDebugBounds,
                    RegistryEntry.DebugChoices.data(),
                    static_cast<uint32_t>(RegistryEntry.DebugChoices.size()),
                    CurIdx,
                    Input.PrimaryPointer,
                    ChosenIdx).Clicked)
            {
                ConfigureActiveDebugIndex(AuthoringWorkspace, ChosenIdx);
                WorkspaceDebugSheetOpen = false;
            }
            else if (OverlayOpenBefore && Input.PrimaryPointer.Pressed &&
                     !DropSheet.Contains(Cursor) && !WorkspaceDebugBounds.Contains(Cursor))
            {
                WorkspaceDebugSheetOpen = false;
            }
        }
    }

    if (PaintSwatchSheetOpen && ShowEditDock)
    {
        constexpr float SwatchBarW = 8.0f * 26.0f + 7.0f * 6.0f + 16.0f;
        constexpr float SwatchBarH = 40.0f;
        const float SwatchX = std::clamp(PaintSwatchBounds.X, Bounds.X + 12.0f, std::max(Bounds.X + 12.0f, Bounds.Right() - SwatchBarW - 12.0f));
        const float SwatchY = (EffectiveDock == ToolbarDockPlacement::Bottom)
            ? (PaintSwatchBounds.Y - SwatchBarH - 8.0f)
            : (PaintSwatchBounds.Bottom() + 8.0f);
        const Rectangle2D SwatchSheet{ SwatchX, SwatchY, SwatchBarW, SwatchBarH };
        ActiveOverlay.FillRectangle(SwatchSheet, ColorRgba{ 22u, 23u, 27u, 252u }, 12.0f);
        ActiveOverlay.StrokeRectangle(SwatchSheet, ColorRgba{ 255u, 255u, 255u, 28u }, 12.0f, 1.0f);
        auto& Selection = AuthoringSelections[static_cast<std::size_t>(AuthoringWorkspaceOrdinal::Paint)];
        for (std::size_t Idx = 0u; Idx < AuthoringPaintSwatches.size(); ++Idx)
        {
            const Point2D SwCenter{
                SwatchSheet.X + 8.0f + 13.0f + static_cast<float>(Idx) * 32.0f,
                SwatchSheet.Center().Y,
            };
            const Rectangle2D Hit{ SwCenter.X - 13.0f, SwCenter.Y - 13.0f, 26.0f, 26.0f };
            ActiveOverlay.FillCircle(SwCenter, 11.5f, AuthoringPaintSwatches[Idx]);
            ActiveOverlay.StrokeCircle(SwCenter, 11.5f, ColorRgba{ 255u, 255u, 255u, static_cast<uint8_t>(Hit.Contains(Cursor) ? 180u : 70u) }, 1.5f);
            if (Hit.Contains(Cursor) && Input.PrimaryPointer.Pressed)
            {
                Selection.PaintSwatchColor = AuthoringPaintSwatches[Idx];
                PaintSwatchSheetOpen     = false;
            }
        }
        if (OverlayOpenBefore && Input.PrimaryPointer.Pressed &&
            !SwatchSheet.Contains(Cursor) && !PaintSwatchBounds.Contains(Cursor))
        {
            PaintSwatchSheetOpen = false;
        }
    }

    if (ProjectionDropdownOpen)
    {
        const Rectangle2D ProjAnchor =
            (ActiveProjectionAnchorBounds.Width > 1.0f && ActiveProjectionAnchorBounds.Height > 1.0f)
                ? ActiveProjectionAnchorBounds
                : ProjectionCapsuleBounds;
        constexpr std::array<const char*, 6> ProjectionOptions = {{
            "Perspective",
            "Orthographic",
            "Top",
            "Front",
            "Right",
            "2D Map",
        }};
        const ViewportProjectionPreset Current    =
            (SplitViewportEnabled && ActivePaneIndex == 1u) ? SecondaryProjection : PrimaryProjection;
        const uint32_t    CurrentIdx = static_cast<uint32_t>(Current);
        uint32_t          ChosenIdx  = CurrentIdx;
        const Rectangle2D DropSheet  = DropdownSelector::QuerySheetBounds(
            ActiveOverlay, ProjAnchor, ProjectionOptions.data(), static_cast<uint32_t>(ProjectionOptions.size()));

        if (DropdownSelector::ConstructOptionSheet(
                ActiveOverlay,
                ProjAnchor,
                ProjectionOptions.data(),
                static_cast<uint32_t>(ProjectionOptions.size()),
                CurrentIdx,
                Input.PrimaryPointer,
                ChosenIdx).Clicked)
        {
            const auto SelectedPreset = static_cast<ViewportProjectionPreset>(ChosenIdx);
            if (SplitViewportEnabled && ActivePaneIndex == 1u)
            {
                SecondaryProjection = SelectedPreset;
            }
            else
            {
                PrimaryProjection = SelectedPreset;
            }
            ProjectionDropdownOpen = false;
        }
        else if (OverlayOpenBefore && Input.PrimaryPointer.Pressed &&
                 !DropSheet.Contains(Cursor) && !ProjAnchor.Contains(Cursor) && !ProjectionCapsuleBounds.Contains(Cursor))
        {
            ProjectionDropdownOpen = false;
        }
    }

    if (ConstructSheetOpen)
    {
        RenderConstructDialog(ActiveOverlay, Bounds, Input, Δt);
        if (OverlayOpenBefore && Input.PrimaryPointer.Pressed && !ConstructControlWellBtn.Contains(Cursor) && !ConstructDragActive)
        {
            const Rectangle2D DialogRect = QueryConstructDialogBounds(Bounds);
            if (!DialogRect.Contains(Cursor))
            {
                ConstructSheetOpen = false;
            }
        }
    }

    if (RenderSettingsSheetOpen)
    {
        const Point2D GearAnchor = (SettingsGearBounds.Width > 1.0f)
            ? Point2D{ SettingsGearBounds.Right(), SettingsGearBounds.Bottom() }
            : Point2D{ Bounds.Right() - OuterInsetX, HeadingY + Band1Height };
        RenderSettingsSheet(ActiveOverlay, Bounds, GearAnchor, Input);
        if (OverlayOpenBefore && Input.PrimaryPointer.Pressed && !SettingsGearBounds.Contains(Cursor))
        {
            const float SheetW = 286.0f;
            const float SheetH = std::min(796.0f, std::max(426.0f, Bounds.Height - 22.0f));
            const float SheetX = std::clamp(GearAnchor.X - SheetW, Bounds.X + 10.0f, std::max(Bounds.X + 10.0f, Bounds.Right() - SheetW - 10.0f));
            const Rectangle2D SheetRect{ SheetX, GearAnchor.Y + 6.0f, SheetW, SheetH };
            const uint32_t    FilteredDebugCnt    = static_cast<uint32_t>(CollectDebugEntriesForEngine(DisplaySettings.RenderEngineIndex).size());
            const Rectangle2D EngineSheetRect     = DropdownSelector::QuerySheetBounds(EngineButtonBounds, 6u);
            const Rectangle2D ShadowSheetRect     = DropdownSelector::QuerySheetBounds(ShadowButtonBounds, 5u);
            const Rectangle2D SurfelTierSheetRect = DropdownSelector::QuerySheetBounds(SurfelTierButtonBounds, 3u);
            const Rectangle2D DebugSheetRect      = DropdownSelector::QuerySheetBounds(DebugButtonBounds, std::max(1u, FilteredDebugCnt));
            const bool InDropdown =
                (EngineDropdownOpen     && EngineSheetRect.Contains(Cursor)) ||
                (ShadowDropdownOpen     && ShadowSheetRect.Contains(Cursor)) ||
                (SurfelTierDropdownOpen && SurfelTierSheetRect.Contains(Cursor)) ||
                (DebugDropdownOpen      && DebugSheetRect.Contains(Cursor));
            if (!SheetRect.Contains(Cursor) && !InDropdown)
            {
                RenderSettingsSheetOpen = false;
                EngineDropdownOpen      = false;
                ShadowDropdownOpen      = false;
                SurfelTierDropdownOpen  = false;
                DebugDropdownOpen       = false;
            }
        }
    }
}

void ViewportPanel::PresentInImGuiPane(double Δt, float ScaleFactor)
{
    if (ImGui::GetCurrentContext() == nullptr)
    {
        return;
    }

    const float  SafeScale = std::max(0.25f, ScaleFactor);
    const ImVec2 WinPos    = ImGui::GetWindowPos();
    const ImVec2 WinSize   = ImGui::GetWindowSize();
    const ImVec2 CursorPos = ImGui::GetCursorScreenPos();
    const float  TopY      = CursorPos.y - ImGui::GetStyle().WindowPadding.y;
    const float  PaneH     = std::max(1.0f, (WinPos.y + WinSize.y) - TopY);

    ImGui::InvisibleButton("##FrontierViewportCanvas", ImVec2(std::max(1.0f, ImGui::GetContentRegionAvail().x), std::max(1.0f, ImGui::GetContentRegionAvail().y)));

    const Rectangle2D ScreenBounds{ WinPos.x, TopY, WinSize.x, PaneH };
    const Rectangle2D LogicalBounds{ 0.0f, 0.0f, WinSize.x / SafeScale, PaneH / SafeScale };

    PixelSpace WindowSurface(ImGui::GetWindowDrawList(), { ScreenBounds.X, ScreenBounds.Y }, SafeScale);
    PixelSpace ForegroundSurface(ImGui::GetForegroundDrawList(), { ScreenBounds.X, ScreenBounds.Y }, SafeScale);

    PaneInputReading Input = WorkspaceAppearance::CaptureImGuiPaneInput(ScreenBounds, SafeScale);
    WorkspaceAppearance::EnforcePanePointerOwnership(this, Input);
    Render(WindowSurface, LogicalBounds, Input, Δt, &ForegroundSurface);
    WorkspaceAppearance::UpdatePanePointerOwnership(this, ScreenBounds, SafeScale, Input, false);
}

} // namespace Frontier
