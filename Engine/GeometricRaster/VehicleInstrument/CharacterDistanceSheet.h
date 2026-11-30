/*========================================================================================================================================
                                                       CHARACTERDISTANCESHEET.H
========================================================================================================================================*/
// 🧩 Multi-typeface signed distance character sheet builder using stb_truetype with deterministic analytical stroke fallback

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/GeometricRaster/VehicleInstrument/VehicleInstrumentTypes.h"

#include <array>
#include <cstdint>
#include <filesystem>
#include <string_view>
#include <vector>

namespace Frontier::GeometricRaster::VehicleInstrument
{

//------------------------------------------------------------------------------------------------------------------------
//                                                       CONSTANTS
//------------------------------------------------------------------------------------------------------------------------

inline constexpr uint32_t kFirstPrintableCodepoint = 32u;  // [ucs4] - ASCII space
inline constexpr uint32_t kLastPrintableCodepoint  = 126u; // [ucs4] - ASCII tilde
inline constexpr uint32_t kPrintableCharacterCount = (kLastPrintableCodepoint - kFirstPrintableCodepoint) + 1u;

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct CharacterMetricEntry
{
    float UvMinX       = 0.0f; // [0-1] - Left texture coordinate in distance sheet
    float UvMinY       = 0.0f; // [0-1] - Top texture coordinate in distance sheet
    float UvMaxX       = 0.0f; // [0-1] - Right texture coordinate in distance sheet
    float UvMaxY       = 0.0f; // [0-1] - Bottom texture coordinate in distance sheet
    float BearingLeftEm = 0.0f; // [em] - Horizontal offset from pen X to quad left edge
    float BearingTopEm  = 0.0f; // [em] - Vertical offset from baseline up to quad top edge
    float WidthEm      = 0.0f; // [em]  - Quad width in normalized cap-height em units
    float HeightEm     = 0.0f; // [em]  - Quad height in normalized cap-height em units
    float AdvanceEm    = 0.60f; // [em] - Horizontal pen advance to next character
    bool  VisualInk    = false; // [-]  - True when character emits a non-empty GPU quad
};

class CharacterDistanceSheet
{
public:
    CharacterDistanceSheet() = default;

    [[nodiscard]] bool ConstructSheet(const std::filesystem::path& RepositoryRootPath);

    [[nodiscard]] bool                  QueryReady() const noexcept { return SheetWidthPx > 0u && !DistanceTexelsR8.empty(); }
    [[nodiscard]] bool                  QueryTrueTypeLoaded() const noexcept { return TrueTypeLoaded; }
    [[nodiscard]] uint32_t              QueryWidthPx() const noexcept { return SheetWidthPx; }
    [[nodiscard]] uint32_t              QueryHeightPx() const noexcept { return SheetHeightPx; }
    [[nodiscard]] float                 QueryDistancePixelRange() const noexcept { return DistancePixelRange; }
    [[nodiscard]] const uint8_t*        InspectTexelsR8() const noexcept { return DistanceTexelsR8.data(); }
    [[nodiscard]] std::size_t           QueryTexelByteSize() const noexcept { return DistanceTexelsR8.size(); }

    [[nodiscard]] const CharacterMetricEntry& InspectCharacter(
        InstrumentTypefaceSlot Typeface,
        char                   AsciiChar) const noexcept;

    [[nodiscard]] float MeasureTextWidthEm(
        InstrumentTypefaceSlot Typeface,
        std::string_view       Text,
        float                  TrackingEm = 0.02f) const noexcept;

private:
    void ConstructAnalyticalFallbackTypeface(
        InstrumentTypefaceSlot Typeface,
        uint32_t               BandOriginY,
        uint32_t               CellWidthPx,
        uint32_t               CellHeightPx);

    static constexpr std::size_t kTypefaceCount = static_cast<std::size_t>(InstrumentTypefaceSlot::Count);

    uint32_t                                                                    SheetWidthPx       = 0u;
    uint32_t                                                                    SheetHeightPx      = 0u;
    float                                                                       DistancePixelRange = 10.0f;
    bool                                                                        TrueTypeLoaded     = false;
    std::vector<uint8_t>                                                        DistanceTexelsR8   {};
    std::array<std::array<CharacterMetricEntry, kPrintableCharacterCount>, kTypefaceCount> Metrics {};
};

} // namespace Frontier::GeometricRaster::VehicleInstrument
