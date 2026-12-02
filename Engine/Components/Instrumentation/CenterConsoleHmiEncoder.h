/*============================================================================================================================================
                                                    CENTERCONSOLEHMIENCODER.H
============================================================================================================================================*/
// 🧩 Modular GPU primitive encoder for Surface 3: Touch-interactive Android-Automotive Center-Console Tablet HMI OS & App Suite

#pragma once

#include "Engine/Components/Instrumentation/InstrumentPrimitiveBuffer.h"
#include "Engine/Components/Instrumentation/InstrumentSpringMotion.h"
#include "Engine/Components/Instrumentation/ModularGaugeComponents.h"
#include "Engine/Components/Instrumentation/ReusableHmiAppWidgets.h"
#include "Engine/Components/Instrumentation/VehicleInstrumentReading.h"

#include <array>
#include <cstdint>
#include <span>
#include <vector>

namespace Frontier::Components::Instrumentation
{

class CenterConsoleHmiEncoder
{
public:
    static constexpr uint32_t DefaultWidthPx       = 1280u;
    static constexpr uint32_t DefaultHeightPx      = 720u;
    static constexpr uint32_t WaveformSampleCount  = 64u;
    static constexpr uint32_t WaveformChannelCount = 4u;

    void Initialize() noexcept;

    void AdvanceWaveformSamples(const VehicleInstrumentReading& Reading) noexcept;

    static void AdvanceApplicationTimeline(
        float                        DeltaSeconds,
        HmiInteractiveConfiguration& InOutConfiguration) noexcept;

    void EncodeSurface(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration);

    [[nodiscard]] HmiTouchCommand ResolveTouchCommand(float NormalizedU, float NormalizedV) const noexcept;

    static void ApplyTouchCommand(
        HmiTouchCommand              Command,
        HmiInteractiveConfiguration& InOutConfiguration) noexcept;

    [[nodiscard]] std::span<const uint8_t> InspectWaveformTexelsRgba8() const noexcept;

private:
    void EncodeRouteNavigationPage(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration,
        float                              OriginX,
        float                              OriginY);

    void EncodeVehicleDynamicsPage(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration,
        float                              OriginX,
        float                              OriginY);

    void EncodeCabinClimatePage(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration,
        float                              OriginX,
        float                              OriginY);

    void EncodeCameraTelemetryPage(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration,
        float                              OriginX,
        float                              OriginY);

    void EncodeMediaAcousticsPage(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration,
        float                              OriginX,
        float                              OriginY);

    void EncodeAppLauncherPage(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration,
        float                              OriginX,
        float                              OriginY);

    void EncodeVehicleCustomizerPage(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration,
        float                              OriginX,
        float                              OriginY);

    void EncodeEditorialFeedPage(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration,
        float                              OriginX,
        float                              OriginY);

    void EncodeApplicationMarketPage(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration,
        float                              OriginX,
        float                              OriginY);

    void EncodeArcadeRacerPage(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration,
        float                              OriginX,
        float                              OriginY);

    void EncodeThemeStudioPage(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration,
        float                              OriginX,
        float                              OriginY);

    void EncodeTelemetryStoragePage(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration,
        float                              OriginX,
        float                              OriginY);

    DampedScalarMotion          PageSlideMotion_     {};
    DampedScalarMotion          ArcadeLaneMotion_    {};
    std::vector<TouchHitRegion> HitRegions_          {};
    uint32_t                    LastWidthPx_         = DefaultWidthPx;
    uint32_t                    LastHeightPx_        = DefaultHeightPx;
    double                      SampleAccumSeconds_  = 0.0;
    std::array<float, 256u>     RingSamples_         {}; // 4 rows x 64 columns normalized [0..1]
    std::vector<uint8_t>        WaveformTexelsRgba8_ {}; // 64 x 4 RGBA8 texture for OscilloscopeStrip
};

} // namespace Frontier::Components::Instrumentation
