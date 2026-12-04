/*============================================================================================================================================
                                                      SOLIDARCMODULARPROPS.H
============================================================================================================================================*/
// 🧩 Parametric SolidArc B-rep CAD authoring suite for all modular architectural components and studio/garage procedural props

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

enum class ModularPropOrdinal : uint8_t
{
    ModularStair        = 0u,  // [-] - Configurable architectural stair with treads, risers, stringers, conditional railings & colour channels
    TetherWorkstation   = 1u,  // [-] - Hairpin-leg tether desk, calibration laptop, ribbed flight cases & coiled cable
    GripCasesPack       = 2u,  // [-] - Ribbed Pelican flight cases, upright carry case & coiled power cable
    StudioWindFan       = 3u,  // [-] - Wheeled industrial wind blower with hollow drum shroud, pitched blades, grilles & U-yoke
    HydraulicCarLift    = 4u,  // [-] - Four-post hydraulic car lift with columns, rams, runways, ramps & power pack
    DoubleBankToolChest = 5u,  // [-] - Double-bank cherry-red rolling tool chest, top hutch, chrome pulls & impact tools
    RollingToolCart     = 6u,  // [-] - Two-tier chrome service trolley, drawer toolbox, spare racing slicks & oil can
    MechanicWorkbench   = 7u,  // [-] - Butcher-block workbench, pegboard, overhead LED task hood, bench vise & banded oil drum
    AirCompressorCart   = 8u,  // [-] - Vertical domed 80-gallon air compressor, pump head, coiled hose & twin-bottle welding cart
    RacingTireRack      = 9u,  // [-] - Two-tier motorsport slick tire rack, hydraulic floor jack & pyramid jack stands
    DiagnosticCabinet   = 10u, // [-] - Rolling pit telemetry cabinet with backlit diagnostic display & wide drawers
    FloorCableRamp      = 11u, // [-] - Chamfered heavy-duty cable protector ramp with hinged safety lid & pneumatic hoses
    Count               = 12u, // [-] - Total count of modular prop & component CAD definitions
};

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct ModularPropDescriptor
{
    ModularPropOrdinal Ordinal               {};    // [-]   - Modular prop selector
    std::string_view   Identifier            {};    // [-]   - PascalCase identifier without suffix
    std::string_view   DisplayTitle          {};    // [-]   - Human-readable display title
    std::string_view   CategoryTitle         {};    // [-]   - Library folder category
    std::string_view   RelativeContainerPath {};    // [-]   - Path under Content/SolidArc/
    std::string_view   BuilderIdentifier     {};    // [-]   - Registered parametric builder key
    std::string_view   EngineeringSummary    {};    // [-]   - Concise B-rep CAD feature description
    double             OrbitYawRadians       {};    // [rad] - Preferred hero inspection azimuth
    double             OrbitPitchRadians     {};    // [rad] - Preferred hero inspection elevation
};

//------------------------------------------------------------------------------------------------------------------------
//                                                  FUNCTION PROTOTYPES
//------------------------------------------------------------------------------------------------------------------------

[[nodiscard]] const std::array<ModularPropDescriptor, static_cast<std::size_t>(ModularPropOrdinal::Count)>&
QueryModularPropDescriptors() noexcept;

[[nodiscard]] const ModularPropDescriptor&
RetrieveModularPropDescriptor(ModularPropOrdinal Ordinal) noexcept;

[[nodiscard]] SolidArcModularComponent
ConstructDefaultModularPropSchema(ModularPropOrdinal Ordinal);

[[nodiscard]] SketcherDocument
ConstructModularPropDocument(ModularPropOrdinal Ordinal, std::string& OutFailureDiagnostic);

[[nodiscard]] SketcherDocument
ConstructModularPropFromSchema(const SolidArcModularComponent& Schema, std::string& OutFailureDiagnostic);

// Registers all 12 built-in parametric B-rep builders so saved .solidarc modular components rebuild live on edit.
void RegisterBuiltInModularPropBuilders();

} // namespace Frontier::Workspaces::Sketcher
