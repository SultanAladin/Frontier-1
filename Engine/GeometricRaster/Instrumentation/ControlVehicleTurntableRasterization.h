/*==========================================================================================================================================
                                                   CONTROLVEHICLETURNTABLERASTERIZATION.H
==========================================================================================================================================*/
// 🧩 2x2 SSAA ISO C++20 3D ControlVehicle turntable rasterizer feeding the tablet HMI AuxiliaryCameraRegion (Workbench turntable parity)

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Components/Instrumentation/VehicleInstrumentReading.h"

#include <cmath>
#include <cstdint>
#include <filesystem>
#include <vector>

namespace Frontier::GeometricRaster::Instrumentation
{

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct TurntableVector3
{
    float X = 0.0f; // [m]
    float Y = 0.0f; // [m]
    float Z = 0.0f; // [m]
};

struct TurntableTriangle
{
    TurntableVector3 P[3]   {};   // [m]   - Vehicle-local corner positions
    TurntableVector3 N[3]   {};   // [-]   - Unit corner normals
    uint32_t         MaterialCode = 0u; // [idx] - Material code (.face material channel)
};

struct TurntableSurface
{
    std::vector<TurntableTriangle> Triangles {};
};

// Decoded ControlVehicle body / rim / tyre .face surfaces plus procedural cabin seat, tub & component boxes
struct ControlVehicleTurntableSurfaces
{
    TurntableSurface Body         {};
    TurntableSurface Rim          {};
    TurntableSurface Tyre         {};
    TurntableSurface SeatCushion  {};
    TurntableSurface SeatBackrest {};
    TurntableSurface CabinTub     {};
    TurntableSurface UnitBoxMetal {};
    TurntableSurface UnitBoxEmber {};

    // Loads Content/Geometry/Vehicles/ControlVehicle{Body,Rim,Tyre}.face relative to RepositoryRoot
    bool LoadFromRepositoryRoot(const std::filesystem::path& RepositoryRoot);

    [[nodiscard]] bool QueryLoaded() const noexcept { return !Body.Triangles.empty(); }
};

//------------------------------------------------------------------------------------------------------------------------
//                                                  FUNCTION PROTOTYPES
//------------------------------------------------------------------------------------------------------------------------

// Rasterizes the page-dependent 3D ControlVehicle turntable (Home / Car Settings / Climate / Arcade) into OutW x OutH RGBA8
void RasterizeControlVehicleTurntableRgba8(
    const ControlVehicleTurntableSurfaces&                                     Assets,
    const Frontier::Components::Instrumentation::VehicleInstrumentReading&    Reading,
    const Frontier::Components::Instrumentation::HmiInteractiveConfiguration& Interactive,
    uint32_t                                                                  OutW,
    uint32_t                                                                  OutH,
    std::vector<uint8_t>&                                                     OutRgba8);

// True when the active HMI page samples the 3D turntable viewport (Workbench runtime parity)
[[nodiscard]] bool QueryTurntableViewportRequired(
    const Frontier::Components::Instrumentation::HmiInteractiveConfiguration& Interactive) noexcept;

} // namespace Frontier::GeometricRaster::Instrumentation
