/*============================================================================================================================================
                                                   WINDSHIELDOPTICALHUDENCODER.H
============================================================================================================================================*/
// 🧩 Modular GPU primitive encoder for Surface 1: Collimated Windshield Optical Head-Up Display (speed, shift chevrons, AR nav & G-reticle)

#pragma once

#include "Engine/Components/Instrumentation/InstrumentPrimitiveBuffer.h"
#include "Engine/Components/Instrumentation/InstrumentSpringMotion.h"
#include "Engine/Components/Instrumentation/VehicleInstrumentReading.h"

namespace Frontier::Components::Instrumentation
{

class WindshieldOpticalHudEncoder
{
public:
    static constexpr uint32_t DefaultWidthPx  = 1024u;
    static constexpr uint32_t DefaultHeightPx = 512u;

    void Initialize() noexcept;

    void EncodeSurface(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration);

private:
    DampedScalarMotion SmoothedSpeedKph_ {};
    DampedScalarMotion SmoothedRpm_      {};
    DampedScalarMotion SmoothedPitchDeg_ {};
    DampedScalarMotion SmoothedRollDeg_  {};
    DampedScalarMotion SmoothedLatG_     {};
    DampedScalarMotion SmoothedLongG_    {};
};

} // namespace Frontier::Components::Instrumentation
