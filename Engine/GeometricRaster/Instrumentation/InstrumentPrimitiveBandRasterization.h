/*==========================================================================================================================================
                                                   INSTRUMENTPRIMITIVEBANDRASTERIZATION.H
==========================================================================================================================================*/
// 🧩 Band-parallel ISO C++20 port of InstrumentPrimitiveRasterization.slang: 96 B instrument primitives -> RGBA8 display surfaces

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Components/Instrumentation/InstrumentPrimitiveBuffer.h"

#include <atomic>
#include <condition_variable>
#include <cstdint>
#include <mutex>
#include <span>
#include <thread>
#include <vector>

namespace Frontier::GeometricRaster::Instrumentation
{

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

// Auxiliary texel inputs sampled by OscilloscopeStrip (9) and AuxiliaryCameraRegion (10) primitives
struct InstrumentRasterSources
{
    std::span<const uint8_t> WaveformTexelsRgba8  {};   // [-]  - 64 x 4 RGBA8 oscilloscope ring (CenterConsoleHmiEncoder)
    std::span<const uint8_t> AuxiliaryTexelsRgba8 {};   // [-]  - RGBA8 live camera feed or 3D turntable viewport
    uint32_t                 AuxiliaryWidthPx     = 0u; // [px] - Auxiliary viewport width
    uint32_t                 AuxiliaryHeightPx    = 0u; // [px] - Auxiliary viewport height
};

//------------------------------------------------------------------------------------------------------------------------
//                                                  FUNCTION PROTOTYPES
//------------------------------------------------------------------------------------------------------------------------

// 🔴 Rasterizes rows [RowBegin, RowEnd) of the primitive stream into OutRgba8 (W x H x 4, full surface).
//    Every pixel evaluates the same ordered primitive sequence as the full-surface evaluation, so any band split is bit-identical.
void RasterizeInstrumentPrimitiveRows(
    const Frontier::Components::Instrumentation::InstrumentPrimitiveBuffer& Buffer,
    const Frontier::Components::Instrumentation::ProceduralTypefaceSheet&   Typeface,
    const InstrumentRasterSources&                                         Sources,
    const Frontier::Components::Instrumentation::RgbaColor&                BackdropClear,
    uint32_t                                                               RowBegin,
    uint32_t                                                               RowEnd,
    std::vector<float>&                                                    BandAccumulation,
    std::span<uint8_t>                                                     OutRgba8);

//------------------------------------------------------------------------------------------------------------------------
//                                              BAND-PARALLEL RASTERIZATION
//------------------------------------------------------------------------------------------------------------------------

// Persistent band threads + calling thread pull 16-row bands from an atomic cursor (dynamic load balance, deterministic output)
class InstrumentPrimitiveBandRasterization
{
public:
    static constexpr uint32_t BandRowCount = 16u; // [px] - Rows per dispatched band

    // BandThreadCount = 0 -> std::thread::hardware_concurrency() - 1 helper threads (calling thread always participates)
    explicit InstrumentPrimitiveBandRasterization(uint32_t BandThreadCount = 0u);
    ~InstrumentPrimitiveBandRasterization();

    InstrumentPrimitiveBandRasterization(const InstrumentPrimitiveBandRasterization&)            = delete;
    InstrumentPrimitiveBandRasterization& operator=(const InstrumentPrimitiveBandRasterization&) = delete;

    void RasterizeRgba8(
        const Frontier::Components::Instrumentation::InstrumentPrimitiveBuffer& Buffer,
        const Frontier::Components::Instrumentation::ProceduralTypefaceSheet&   Typeface,
        const InstrumentRasterSources&                                         Sources,
        const Frontier::Components::Instrumentation::RgbaColor&                BackdropClear,
        std::vector<uint8_t>&                                                  OutRgba8);

    [[nodiscard]] uint32_t QueryParticipantCount() const noexcept;

private:
    struct BandDispatch
    {
        const Frontier::Components::Instrumentation::InstrumentPrimitiveBuffer* Buffer        = nullptr;
        const Frontier::Components::Instrumentation::ProceduralTypefaceSheet*   Typeface      = nullptr;
        const InstrumentRasterSources*                                         Sources       = nullptr;
        Frontier::Components::Instrumentation::RgbaColor                       BackdropClear {};
        std::span<uint8_t>                                                     OutRgba8      {};
        uint32_t                                                               SurfaceRows   = 0u;
    };

    void RunBandThread(uint32_t ParticipantIndex);
    void DrainBands(uint32_t ParticipantIndex);

    std::vector<std::thread>        BandThreads_       {};
    std::vector<std::vector<float>> BandAccumulations_ {};
    std::mutex                      DispatchMutex_     {};
    std::condition_variable         DispatchSignal_    {};
    std::condition_variable         CompletionSignal_  {};
    BandDispatch                    ActiveDispatch_    {};
    std::atomic<uint32_t>           NextBandRow_       { 0u };
    uint64_t                        DispatchSerial_    = 0ull;
    uint32_t                        ParticipantsBusy_  = 0u;
    bool                            ShutdownRequested_ = false;
};

} // namespace Frontier::GeometricRaster::Instrumentation
