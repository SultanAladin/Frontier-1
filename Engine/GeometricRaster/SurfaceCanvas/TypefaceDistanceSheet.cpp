/*========================================================================================================================================
                                                      TYPEFACEDISTANCESHEET.CPP
========================================================================================================================================*/
// 🧩 TrueType SDF typeface sheet builder (SpaceGrotesk-Bold, Archivo-SemiBold, JetBrainsMono-Bold) with vector stroke SDF fallback

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/GeometricRaster/SurfaceCanvas/TypefaceDistanceSheet.h"

#include <algorithm>
#include <cmath>
#include <cstring>
#include <fstream>

#if defined(__GNUC__) || defined(__clang__)
#pragma GCC diagnostic push
#pragma GCC diagnostic ignored "-Wunused-function"
#endif

#define STBTT_STATIC
#define STB_TRUETYPE_IMPLEMENTATION
#include <stb_truetype.h>

#if defined(__GNUC__) || defined(__clang__)
#pragma GCC diagnostic pop
#endif

namespace Frontier::GeometricRaster::SurfaceCanvas
{

namespace
{

[[nodiscard]] std::vector<uint8_t> ReadFontBinaryFile(const std::filesystem::path& FilePath)
{
    std::error_code Ec {};
    if (!std::filesystem::exists(FilePath, Ec))
    {
        return {};
    }
    std::ifstream Stream(FilePath, std::ios::binary | std::ios::ate);
    if (!Stream)
    {
        return {};
    }
    const auto ByteCount = Stream.tellg();
    if (ByteCount <= 64)
    {
        return {};
    }
    std::vector<uint8_t> Buffer(static_cast<std::size_t>(ByteCount));
    Stream.seekg(0, std::ios::beg);
    if (!Stream.read(reinterpret_cast<char*>(Buffer.data()), ByteCount))
    {
        return {};
    }
    return Buffer;
}

[[nodiscard]] float EvaluateSegmentDistance(float Px, float Py, float Ax, float Ay, float Bx, float By) noexcept
{
    const float Vx    = Bx - Ax;
    const float Vy    = By - Ay;
    const float Wx    = Px - Ax;
    const float Wy    = Py - Ay;
    const float LenSq = Vx * Vx + Vy * Vy;
    const float T     = (LenSq > 1.0e-6f) ? std::clamp((Wx * Vx + Wy * Vy) / LenSq, 0.0f, 1.0f) : 0.0f;
    const float Dx    = Wx - Vx * T;
    const float Dy    = Wy - Vy * T;
    return std::sqrt(Dx * Dx + Dy * Dy);
}

struct VectorStrokeSegment
{
    float Ax;
    float Ay;
    float Bx;
    float By;
};

void CollectAnalyticalCodepointSegments(uint32_t Codepoint, std::vector<VectorStrokeSegment>& Out)
{
    Out.clear();
    const auto Seg = [&](float Ax, float Ay, float Bx, float By)
    {
        Out.push_back({ Ax, Ay, Bx, By });
    };

    const uint32_t Upper = (Codepoint >= static_cast<uint32_t>('a') && Codepoint <= static_cast<uint32_t>('z'))
        ? (Codepoint - static_cast<uint32_t>('a') + static_cast<uint32_t>('A'))
        : Codepoint;

    switch (static_cast<char>(Upper))
    {
        case '0': Seg(0.18f,0.12f,0.18f,0.88f); Seg(0.82f,0.12f,0.82f,0.88f); Seg(0.18f,0.88f,0.82f,0.88f); Seg(0.18f,0.12f,0.82f,0.12f); Seg(0.24f,0.20f,0.76f,0.80f); break;
        case '1': Seg(0.52f,0.08f,0.52f,0.92f); Seg(0.28f,0.74f,0.52f,0.92f); Seg(0.26f,0.08f,0.76f,0.08f); break;
        case '2': Seg(0.18f,0.78f,0.34f,0.92f); Seg(0.34f,0.92f,0.74f,0.92f); Seg(0.74f,0.92f,0.84f,0.74f); Seg(0.84f,0.74f,0.16f,0.08f); Seg(0.16f,0.08f,0.86f,0.08f); break;
        case '3': Seg(0.18f,0.90f,0.80f,0.90f); Seg(0.80f,0.90f,0.52f,0.54f); Seg(0.52f,0.54f,0.84f,0.38f); Seg(0.84f,0.38f,0.76f,0.10f); Seg(0.76f,0.10f,0.20f,0.10f); break;
        case '4': Seg(0.68f,0.08f,0.68f,0.92f); Seg(0.68f,0.92f,0.14f,0.34f); Seg(0.14f,0.34f,0.88f,0.34f); break;
        case '5': Seg(0.80f,0.90f,0.20f,0.90f); Seg(0.20f,0.90f,0.18f,0.54f); Seg(0.18f,0.54f,0.76f,0.54f); Seg(0.76f,0.54f,0.82f,0.16f); Seg(0.82f,0.16f,0.20f,0.10f); break;
        case '6': Seg(0.76f,0.90f,0.24f,0.90f); Seg(0.24f,0.90f,0.16f,0.12f); Seg(0.16f,0.12f,0.82f,0.12f); Seg(0.82f,0.12f,0.82f,0.50f); Seg(0.82f,0.50f,0.18f,0.50f); break;
        case '7': Seg(0.16f,0.90f,0.84f,0.90f); Seg(0.84f,0.90f,0.38f,0.08f); break;
        case '8': Seg(0.20f,0.50f,0.80f,0.50f); Seg(0.20f,0.90f,0.80f,0.90f); Seg(0.20f,0.10f,0.80f,0.10f); Seg(0.20f,0.10f,0.20f,0.90f); Seg(0.80f,0.10f,0.80f,0.90f); break;
        case '9': Seg(0.18f,0.50f,0.82f,0.50f); Seg(0.18f,0.50f,0.18f,0.90f); Seg(0.18f,0.90f,0.82f,0.90f); Seg(0.82f,0.90f,0.76f,0.10f); Seg(0.76f,0.10f,0.24f,0.10f); break;
        case 'A': Seg(0.14f,0.08f,0.50f,0.92f); Seg(0.86f,0.08f,0.50f,0.92f); Seg(0.26f,0.36f,0.74f,0.36f); break;
        case 'B': Seg(0.18f,0.08f,0.18f,0.92f); Seg(0.18f,0.92f,0.74f,0.92f); Seg(0.74f,0.92f,0.82f,0.70f); Seg(0.82f,0.70f,0.72f,0.52f); Seg(0.18f,0.52f,0.76f,0.52f); Seg(0.76f,0.52f,0.84f,0.28f); Seg(0.84f,0.28f,0.74f,0.08f); Seg(0.74f,0.08f,0.18f,0.08f); break;
        case 'C': Seg(0.82f,0.84f,0.28f,0.90f); Seg(0.28f,0.90f,0.16f,0.50f); Seg(0.16f,0.50f,0.28f,0.10f); Seg(0.28f,0.10f,0.82f,0.16f); break;
        case 'D': Seg(0.18f,0.08f,0.18f,0.92f); Seg(0.18f,0.92f,0.68f,0.92f); Seg(0.68f,0.92f,0.84f,0.50f); Seg(0.84f,0.50f,0.68f,0.08f); Seg(0.68f,0.08f,0.18f,0.08f); break;
        case 'E': Seg(0.20f,0.08f,0.20f,0.92f); Seg(0.20f,0.92f,0.82f,0.92f); Seg(0.20f,0.52f,0.72f,0.52f); Seg(0.20f,0.08f,0.82f,0.08f); break;
        case 'F': Seg(0.20f,0.08f,0.20f,0.92f); Seg(0.20f,0.92f,0.82f,0.92f); Seg(0.20f,0.52f,0.72f,0.52f); break;
        case 'G': Seg(0.82f,0.86f,0.24f,0.90f); Seg(0.24f,0.90f,0.16f,0.12f); Seg(0.16f,0.12f,0.82f,0.12f); Seg(0.82f,0.12f,0.82f,0.48f); Seg(0.50f,0.48f,0.82f,0.48f); break;
        case 'H': Seg(0.18f,0.08f,0.18f,0.92f); Seg(0.82f,0.08f,0.82f,0.92f); Seg(0.18f,0.50f,0.82f,0.50f); break;
        case 'I': Seg(0.50f,0.08f,0.50f,0.92f); Seg(0.28f,0.92f,0.72f,0.92f); Seg(0.28f,0.08f,0.72f,0.08f); break;
        case 'J': Seg(0.74f,0.92f,0.74f,0.22f); Seg(0.74f,0.22f,0.54f,0.08f); Seg(0.54f,0.08f,0.22f,0.20f); break;
        case 'K': Seg(0.20f,0.08f,0.20f,0.92f); Seg(0.82f,0.92f,0.22f,0.48f); Seg(0.32f,0.56f,0.84f,0.08f); break;
        case 'L': Seg(0.20f,0.92f,0.20f,0.08f); Seg(0.20f,0.08f,0.82f,0.08f); break;
        case 'M': Seg(0.14f,0.08f,0.14f,0.92f); Seg(0.86f,0.08f,0.86f,0.92f); Seg(0.14f,0.92f,0.50f,0.36f); Seg(0.86f,0.92f,0.50f,0.36f); break;
        case 'N': Seg(0.18f,0.08f,0.18f,0.92f); Seg(0.82f,0.08f,0.82f,0.92f); Seg(0.18f,0.92f,0.82f,0.08f); break;
        case 'O': Seg(0.20f,0.14f,0.20f,0.86f); Seg(0.80f,0.14f,0.80f,0.86f); Seg(0.20f,0.86f,0.80f,0.86f); Seg(0.20f,0.14f,0.80f,0.14f); break;
        case 'P': Seg(0.20f,0.08f,0.20f,0.92f); Seg(0.20f,0.92f,0.78f,0.92f); Seg(0.78f,0.92f,0.82f,0.52f); Seg(0.82f,0.52f,0.20f,0.52f); break;
        case 'Q': Seg(0.20f,0.16f,0.20f,0.88f); Seg(0.80f,0.16f,0.80f,0.88f); Seg(0.20f,0.88f,0.80f,0.88f); Seg(0.20f,0.16f,0.80f,0.16f); Seg(0.56f,0.34f,0.88f,0.04f); break;
        case 'R': Seg(0.20f,0.08f,0.20f,0.92f); Seg(0.20f,0.92f,0.78f,0.92f); Seg(0.78f,0.92f,0.82f,0.52f); Seg(0.82f,0.52f,0.20f,0.52f); Seg(0.52f,0.52f,0.84f,0.08f); break;
        case 'S': Seg(0.80f,0.86f,0.22f,0.90f); Seg(0.22f,0.90f,0.18f,0.54f); Seg(0.18f,0.54f,0.82f,0.46f); Seg(0.82f,0.46f,0.78f,0.10f); Seg(0.78f,0.10f,0.20f,0.14f); break;
        case 'T': Seg(0.50f,0.08f,0.50f,0.92f); Seg(0.14f,0.92f,0.86f,0.92f); break;
        case 'U': Seg(0.18f,0.92f,0.18f,0.16f); Seg(0.82f,0.92f,0.82f,0.16f); Seg(0.18f,0.16f,0.82f,0.16f); break;
        case 'V': Seg(0.16f,0.92f,0.50f,0.08f); Seg(0.84f,0.92f,0.50f,0.08f); break;
        case 'W': Seg(0.10f,0.92f,0.28f,0.08f); Seg(0.28f,0.08f,0.50f,0.56f); Seg(0.50f,0.56f,0.72f,0.08f); Seg(0.72f,0.08f,0.90f,0.92f); break;
        case 'X': Seg(0.16f,0.08f,0.84f,0.92f); Seg(0.16f,0.92f,0.84f,0.08f); break;
        case 'Y': Seg(0.16f,0.92f,0.50f,0.48f); Seg(0.84f,0.92f,0.50f,0.48f); Seg(0.50f,0.48f,0.50f,0.08f); break;
        case 'Z': Seg(0.16f,0.92f,0.84f,0.92f); Seg(0.84f,0.92f,0.16f,0.08f); Seg(0.16f,0.08f,0.84f,0.08f); break;
        case '-': Seg(0.22f,0.50f,0.78f,0.50f); break;
        case '+': Seg(0.22f,0.50f,0.78f,0.50f); Seg(0.50f,0.22f,0.50f,0.78f); break;
        case '.': Seg(0.48f,0.10f,0.52f,0.14f); break;
        case ':': Seg(0.48f,0.26f,0.52f,0.30f); Seg(0.48f,0.68f,0.52f,0.72f); break;
        case '/': Seg(0.20f,0.08f,0.80f,0.92f); break;
        case '%': Seg(0.20f,0.10f,0.80f,0.90f); Seg(0.24f,0.78f,0.32f,0.78f); Seg(0.68f,0.22f,0.76f,0.22f); break;
        case '(': Seg(0.64f,0.92f,0.36f,0.50f); Seg(0.36f,0.50f,0.64f,0.08f); break;
        case ')': Seg(0.36f,0.92f,0.64f,0.50f); Seg(0.64f,0.50f,0.36f,0.08f); break;
        default: break;
    }
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                               TYPEFACE DISTANCE SHEET BUILDER
//------------------------------------------------------------------------------------------------------------------------

bool TypefaceDistanceSheet::ConstructSheet(const std::filesystem::path& RepositoryRootPath)
{
    SheetWidthPx       = 1024u;
    SheetHeightPx      = 1024u;
    DistancePixelRange = 12.0f;
    DistanceTexelsR8.assign(static_cast<std::size_t>(SheetWidthPx) * SheetHeightPx, 0u);
    for (auto& TypefaceMetrics : Metrics)
    {
        TypefaceMetrics.fill(CodepointMetricEntry{});
    }

    const std::array<std::filesystem::path, kTypefaceCount> CandidatePaths {{
        RepositoryRootPath / "EngineContent/FontsArchives/SpaceGrotesk/SpaceGrotesk-Bold.ttf",
        RepositoryRootPath / "EngineContent/FontsArchives/Archivo/Archivo-SemiBold.ttf",
        RepositoryRootPath / "EngineContent/FontsArchives/JetBrainsMono/JetBrainsMono-Bold.ttf",
    }};

    uint32_t CursorX   = 4u;
    uint32_t CursorY   = 4u;
    uint32_t RowHeight = 0u;
    bool     AnyLoaded = false;

    const float   PixelHeight    = 46.0f;
    const int     PaddingPx      = 7;
    const uint8_t OnEdgeLevel    = 128u;
    const float   PixelDistScale = 128.0f / (DistancePixelRange * 0.5f); // +/-6 px spread -> 12 px full range

    for (std::size_t SlotIdx = 0u; SlotIdx < kTypefaceCount; ++SlotIdx)
    {
        const auto FontBytes = ReadFontBinaryFile(CandidatePaths[SlotIdx]);
        stbtt_fontinfo Font {};
        const bool FontOk = !FontBytes.empty() &&
            (stbtt_InitFont(&Font, FontBytes.data(), stbtt_GetFontOffsetForIndex(FontBytes.data(), 0)) != 0);

        if (!FontOk)
        {
            const uint32_t FallbackBandY = 720u + static_cast<uint32_t>(SlotIdx) * 96u;
            ConstructAnalyticalFallbackTypeface(static_cast<TypefaceSlotOrdinal>(SlotIdx), FallbackBandY, 28u, 36u);
            continue;
        }

        AnyLoaded = true;
        const float Scale = stbtt_ScaleForPixelHeight(&Font, PixelHeight);
        int AscentUnscaled = 0, DescentUnscaled = 0, LineGapUnscaled = 0;
        stbtt_GetFontVMetrics(&Font, &AscentUnscaled, &DescentUnscaled, &LineGapUnscaled);
        const float CapEmPixels = std::max(16.0f, static_cast<float>(AscentUnscaled) * Scale * 0.78f);

        for (uint32_t CodeIdx = 0u; CodeIdx < kPrintableCodepointCount; ++CodeIdx)
        {
            const int Codepoint = static_cast<int>(kFirstPrintableCodepoint + CodeIdx);
            int AdvanceUnscaled = 0, LeftBearingUnscaled = 0;
            stbtt_GetCodepointHMetrics(&Font, Codepoint, &AdvanceUnscaled, &LeftBearingUnscaled);

            CodepointMetricEntry Entry {};
            Entry.AdvanceEm = (static_cast<float>(AdvanceUnscaled) * Scale) / CapEmPixels;

            int SdfW = 0, SdfH = 0, XOff = 0, YOff = 0;
            unsigned char* SdfBitmap = stbtt_GetCodepointSDF(
                &Font,
                Scale,
                Codepoint,
                PaddingPx,
                OnEdgeLevel,
                PixelDistScale,
                &SdfW,
                &SdfH,
                &XOff,
                &YOff);

            if (SdfBitmap != nullptr && SdfW > 0 && SdfH > 0)
            {
                if (CursorX + static_cast<uint32_t>(SdfW) + 4u >= SheetWidthPx)
                {
                    CursorX   = 4u;
                    CursorY  += RowHeight + 4u;
                    RowHeight = 0u;
                }
                if (CursorY + static_cast<uint32_t>(SdfH) + 4u < SheetHeightPx)
                {
                    for (int Row = 0; Row < SdfH; ++Row)
                    {
                        std::memcpy(
                            DistanceTexelsR8.data() + static_cast<std::size_t>(CursorY + static_cast<uint32_t>(Row)) * SheetWidthPx + CursorX,
                            SdfBitmap + static_cast<std::size_t>(Row) * static_cast<std::size_t>(SdfW),
                            static_cast<std::size_t>(SdfW));
                    }
                    const float InvW = 1.0f / static_cast<float>(SheetWidthPx);
                    const float InvH = 1.0f / static_cast<float>(SheetHeightPx);
                    Entry.UvMinX        = static_cast<float>(CursorX) * InvW;
                    Entry.UvMinY        = static_cast<float>(CursorY) * InvH;
                    Entry.UvMaxX        = static_cast<float>(CursorX + static_cast<uint32_t>(SdfW)) * InvW;
                    Entry.UvMaxY        = static_cast<float>(CursorY + static_cast<uint32_t>(SdfH)) * InvH;
                    Entry.BearingLeftEm = static_cast<float>(XOff) / CapEmPixels;
                    Entry.BearingTopEm  = static_cast<float>(-YOff) / CapEmPixels;
                    Entry.WidthEm       = static_cast<float>(SdfW) / CapEmPixels;
                    Entry.HeightEm      = static_cast<float>(SdfH) / CapEmPixels;
                    Entry.VisualInk     = true;

                    CursorX  += static_cast<uint32_t>(SdfW) + 3u;
                    RowHeight = std::max(RowHeight, static_cast<uint32_t>(SdfH));
                }
            }
            if (SdfBitmap != nullptr)
            {
                stbtt_FreeSDF(SdfBitmap, nullptr);
            }
            Metrics[SlotIdx][CodeIdx] = Entry;
        }
    }

    TrueTypeLoaded = AnyLoaded;
    return true;
}

void TypefaceDistanceSheet::ConstructAnalyticalFallbackTypeface(
    TypefaceSlotOrdinal Typeface,
    uint32_t            BandOriginY,
    uint32_t            CellWidthPx,
    uint32_t            CellHeightPx)
{
    const std::size_t SlotIdx        = static_cast<std::size_t>(Typeface);
    const uint32_t    Cols           = SheetWidthPx / (CellWidthPx + 2u);
    const float       Spread         = DistancePixelRange * 0.5f;
    const float       StrokeRadiusPx = (Typeface == TypefaceSlotOrdinal::DisplayBold) ? 2.15f : 1.75f;
    std::vector<VectorStrokeSegment> Segments {};

    for (uint32_t CodeIdx = 0u; CodeIdx < kPrintableCodepointCount; ++CodeIdx)
    {
        const uint32_t Codepoint = kFirstPrintableCodepoint + CodeIdx;
        CodepointMetricEntry Entry {};
        Entry.AdvanceEm = (Typeface == TypefaceSlotOrdinal::TabularMono) ? 0.64f : 0.62f;

        CollectAnalyticalCodepointSegments(Codepoint, Segments);
        if (!Segments.empty())
        {
            const uint32_t Col = CodeIdx % Cols;
            const uint32_t Row = CodeIdx / Cols;
            const uint32_t X0  = 2u + Col * (CellWidthPx + 2u);
            const uint32_t Y0  = BandOriginY + Row * (CellHeightPx + 2u);
            if (Y0 + CellHeightPx < SheetHeightPx)
            {
                const float PadPx  = 5.0f;
                const float InnerW = static_cast<float>(CellWidthPx) - 2.0f * PadPx;
                const float InnerH = static_cast<float>(CellHeightPx) - 2.0f * PadPx;

                for (uint32_t Py = 0u; Py < CellHeightPx; ++Py)
                {
                    for (uint32_t Px = 0u; Px < CellWidthPx; ++Px)
                    {
                        const float NormX = (static_cast<float>(Px) + 0.5f - PadPx) / InnerW;
                        const float NormY = 1.0f - (static_cast<float>(Py) + 0.5f - PadPx) / InnerH;
                        float MinDistPx = 1.0e6f;
                        for (const auto& Seg : Segments)
                        {
                            const float Dist = EvaluateSegmentDistance(
                                NormX * InnerW,
                                NormY * InnerH,
                                Seg.Ax * InnerW,
                                Seg.Ay * InnerH,
                                Seg.Bx * InnerW,
                                Seg.By * InnerH);
                            MinDistPx = std::min(MinDistPx, Dist);
                        }
                        const float SignedInsidePx = StrokeRadiusPx - MinDistPx;
                        const float Encoded01      = std::clamp(0.5f + SignedInsidePx / (2.0f * Spread), 0.0f, 1.0f);
                        DistanceTexelsR8[static_cast<std::size_t>(Y0 + Py) * SheetWidthPx + (X0 + Px)] =
                            static_cast<uint8_t>(Encoded01 * 255.0f + 0.5f);
                    }
                }

                const float InvW = 1.0f / static_cast<float>(SheetWidthPx);
                const float InvH = 1.0f / static_cast<float>(SheetHeightPx);
                Entry.UvMinX        = static_cast<float>(X0) * InvW;
                Entry.UvMinY        = static_cast<float>(Y0) * InvH;
                Entry.UvMaxX        = static_cast<float>(X0 + CellWidthPx) * InvW;
                Entry.UvMaxY        = static_cast<float>(Y0 + CellHeightPx) * InvH;
                Entry.BearingLeftEm = -PadPx / InnerH;
                Entry.BearingTopEm  = 1.0f + PadPx / InnerH;
                Entry.WidthEm       = static_cast<float>(CellWidthPx) / InnerH;
                Entry.HeightEm      = static_cast<float>(CellHeightPx) / InnerH;
                Entry.VisualInk     = true;
            }
        }
        Metrics[SlotIdx][CodeIdx] = Entry;
    }
}

const CodepointMetricEntry& TypefaceDistanceSheet::InspectCodepoint(
    TypefaceSlotOrdinal Typeface,
    uint32_t            AsciiCodepoint) const noexcept
{
    const std::size_t SlotIdx = std::min<std::size_t>(
        static_cast<std::size_t>(Typeface),
        kTypefaceCount - 1u);
    if (AsciiCodepoint < kFirstPrintableCodepoint || AsciiCodepoint > kLastPrintableCodepoint)
    {
        return Metrics[SlotIdx][0u];
    }
    return Metrics[SlotIdx][AsciiCodepoint - kFirstPrintableCodepoint];
}

float TypefaceDistanceSheet::MeasureTextWidthEm(
    TypefaceSlotOrdinal Typeface,
    std::string_view    Text,
    float               TrackingEm) const noexcept
{
    if (Text.empty())
    {
        return 0.0f;
    }
    float TotalEm = 0.0f;
    for (std::size_t Idx = 0u; Idx < Text.size(); ++Idx)
    {
        TotalEm += InspectCodepoint(Typeface, static_cast<uint8_t>(Text[Idx])).AdvanceEm;
        if (Idx + 1u < Text.size())
        {
            TotalEm += TrackingEm;
        }
    }
    return TotalEm;
}

} // namespace Frontier::GeometricRaster::SurfaceCanvas
