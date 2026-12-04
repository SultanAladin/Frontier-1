/*============================================================================================================================================
                                                      SOLIDARCPROPLIBRARY.H
============================================================================================================================================*/
// 🧩 Parametric SolidArc B-rep modular prop library: 14 configurable studio, garage, and architectural .solidarc components

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Workspaces/ParametricSketcher/Document/SketcherDocument.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcModularComponent.h"

#include <array>
#include <cstdint>
#include <string>
#include <string_view>

namespace Frontier::Workspaces::Sketcher
{

//------------------------------------------------------------------------------------------------------------------------
//                                                      ENUMERATIONS
//------------------------------------------------------------------------------------------------------------------------

enum class SolidArcPropOrdinal : uint8_t
{
    ModularStaircase     = 0u,  // [-] - Configurable stair: step length/width/thickness/rise/count, conditional railing, stringers, nosing, colour channels
    TetherWorkstation    = 1u,  // [-] - DIT hairpin tether desk, angled calibration laptop, companion flight cases, coiled cable
    FlightCaseStack      = 2u,  // [-] - Ribbed hard-shell Pelican case, upright rolling companion case with handle, floor cable coil
    StudioWindFan        = 3u,  // [-] - Rolling 4-leg stand, telescopic mast, stirrup yoke, shrouded 5-blade turbine fan, safety guard
    StudioFlagStand      = 4u,  // [-] - Studio C-stand tripod base, chrome riser column, framed matte black cutter flag
    FourPostCarLift      = 5u,  // [-] - Four-post hydraulic motorsport car lift, twin runways, approach ramps, hydraulic pump unit
    RollingToolChest     = 6u,  // [-] - Heavy mechanic rolling tool cabinet, multi-drawer chrome pulls, hinged top hutch, socket tray
    PitToolCart          = 7u,  // [-] - Two-tier chrome service cart, dual red toolboxes, stacked motorsport tires, alloy fuel jug
    PitWorkbench         = 8u,  // [-] - Heavy timber-top pit workbench, rear pegboard with tools, LED hood, bench vise, oil drum
    AirCompressorCart    = 9u,  // [-] - Vertical domed air compressor tank, motor head, coiled pneumatic hose, twin gas bottle cart
    MotorsportTireRack   = 10u, // [-] - Multi-tier steel motorsport tire rack with spare slicks, floor racing jack, twin jack stands
    TelemetryDiagCabinet = 11u, // [-] - Rolling pit telemetry diagnostics cabinet, recessed display screen, multi-drawer front
    CableProtectorRamp   = 12u, // [-] - Heavy beveled rubber floor cable protector ramp with hinged safety yellow top cover
    ModularCeilingTruss  = 13u, // [-] - Configurable aluminum box-truss span with 4 tubular chords, bay frames, diagonal bracing
    Count                = 14u, // [-] - Total count of modular SolidArc prop generators
};

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct SolidArcPropDescriptor
{
    SolidArcPropOrdinal Ordinal             {}; // [-]   - Prop library selector
    std::string_view    Identifier          {}; // [-]   - PascalCase generator & document stem
    std::string_view    Title               {}; // [-]   - Human display title
    std::string_view    CategoryLabel       {}; // [-]   - Library category ("Architectural", "StudioProps", "GarageProps")
    std::string_view    ContainerFilename   {}; // [-]   - Target .solidarc filename under Content/SolidArc/Props/
    std::string_view    EngineeringSummary  {}; // [-]   - Concise B-rep & modular capability summary
    double              OrbitYawRadians     {}; // [rad] - Preferred hero inspection azimuth
    double              OrbitPitchRadians   {}; // [rad] - Preferred hero inspection elevation
};

//------------------------------------------------------------------------------------------------------------------------
//                                                  FUNCTION PROTOTYPES
//------------------------------------------------------------------------------------------------------------------------

void RegisterAllSolidArcPropGenerators();

[[nodiscard]] const std::array<SolidArcPropDescriptor, static_cast<std::size_t>(SolidArcPropOrdinal::Count)>&
QuerySolidArcPropDescriptors() noexcept;

[[nodiscard]] const SolidArcPropDescriptor&
RetrieveSolidArcPropDescriptor(SolidArcPropOrdinal Ordinal) noexcept;

[[nodiscard]] ModularComponentSpecification
ConstructDefaultPropSpecification(SolidArcPropOrdinal Ordinal);

[[nodiscard]] SketcherDocument
ConstructSolidArcPropDocument(SolidArcPropOrdinal Ordinal, std::string& OutFailureDiagnostic);

[[nodiscard]] SketcherDocument
ConstructSolidArcPropDocumentWithSpec(
    const ModularComponentSpecification& Specification,
    std::string&                         OutFailureDiagnostic);

} // namespace Frontier::Workspaces::Sketcher
