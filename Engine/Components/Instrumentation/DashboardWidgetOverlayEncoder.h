/*============================================================================================================================================
                                                  DASHBOARDWIDGETOVERLAYENCODER.H
============================================================================================================================================*/
// 🧩 Modular GPU encoder for Surface 4: On-Screen Automotive Complication Widgets, Bento Cards & 1-5s Self-Destructing Popups

#pragma once

#include "Engine/Components/Instrumentation/InstrumentPrimitiveBuffer.h"
#include "Engine/Components/Instrumentation/VehicleInstrumentReading.h"
#include <cstdint>
#include <string>
#include <string_view>
#include <vector>

namespace Frontier::Components::Instrumentation
{

struct TransientDashboardPopup
{
    DashboardPopupKind Kind                 = DashboardPopupKind::FuelLowWarning;
    std::string        Headline             {};
    std::string        DetailLine           {};
    float              TotalDurationSeconds = 3.5f; // [1.0..5.0 s]
    float              RemainingSeconds     = 3.5f; // Destroyed automatically once <= 0.0f
    float              AgeSeconds           = 0.0f;
};

struct WidgetOverlayHitResult
{
    bool                  HitLayoutSwitcher = false;
    uint32_t              DismissedPopupIdx = 0xFFFFFFFFu;
};

class DashboardWidgetOverlayEncoder final
{
public:
    static constexpr uint32_t DefaultWidthPx  = 1920u;
    static constexpr uint32_t DefaultHeightPx = 1080u;

    void Initialize() noexcept;

    // Spawns a transient animated popup that lives for [1.0, 5.0] seconds and then self-destructs
    void SpawnPopup(
        DashboardPopupKind Kind,
        std::string_view   CustomHeadline   = {},
        std::string_view   CustomDetailLine = {},
        float              LifetimeSeconds  = 3.5f);

    void ClearTransientPopups() noexcept;

    [[nodiscard]] uint32_t InspectActivePopupCount() const noexcept;

    void EncodeSurface(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration);

    [[nodiscard]] WidgetOverlayHitResult EvaluateScreenTouch(
        float NormalizedU,
        float NormalizedV) const noexcept;

private:
    void AdvancePopupLifecycle(
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration);

    void EncodeActivePopupStack(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration);

    void EncodeCircularComplicationDock(
        InstrumentPrimitiveBuffer&     OutBuffer,
        const ProceduralTypefaceSheet& Typeface,
        const VehicleInstrumentReading& Reading,
        bool                           CompactCornerMode);

    void EncodeBentoTelemetryDeck(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration,
        bool                               CompactPairOnly);

    void EncodeLayoutModePill(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const HmiInteractiveConfiguration& Configuration,
        float                              CenterX,
        float                              CenterY);

    std::vector<TransientDashboardPopup> ActivePopups_        {};
    bool                                 PrevLowFuelLatched_  = false;
    bool                                 PrevHazardLatched_   = false;
    bool                                 PrevSlipLatched_     = false;
    float                                PillMinX_            = 0.0f;
    float                                PillMinY_            = 0.0f;
    float                                PillMaxX_            = 0.0f;
    float                                PillMaxY_            = 0.0f;
    uint32_t                             LastSurfaceWidthPx_  = DefaultWidthPx;
    uint32_t                             LastSurfaceHeightPx_ = DefaultHeightPx;
};

} // namespace Frontier::Components::Instrumentation
