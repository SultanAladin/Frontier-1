/*============================================================================================================================================
                                                    SOLIDARCMODULARCOMPONENT.H
============================================================================================================================================*/
// 🧩 Modular parametric SolidArc component schema: typed controls, conditional boolean sub-controls, colour channels, and live rebuild

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include <array>
#include <cstdint>
#include <functional>
#include <string>
#include <string_view>
#include <vector>

namespace Frontier::Workspaces::Sketcher
{

struct SketcherDocument;

//------------------------------------------------------------------------------------------------------------------------
//                                                      ENUMERATIONS
//------------------------------------------------------------------------------------------------------------------------

enum class ModularControlCategory : uint8_t
{
    Scalar  = 0u, // [-] - Continuous floating-point dimension or angle control
    Integer = 1u, // [-] - Discrete whole-number count control (e.g. step count, drawer rows)
    Toggle  = 2u, // [-] - Boolean toggle capable of gating conditional dependent controls & sub-assemblies
    Choice  = 3u, // [-] - Enumerated option selector (e.g. Left / Right / Both)
};

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct ModularControlSpecification
{
    std::string              Identifier                 {};                                // [-]   - Stable key ("StepLength", "RailingEnabled")
    std::string              Label                      {};                                // [-]   - Display title ("Step Length", "Include Railing")
    std::string              GroupLabel                 {};                                // [-]   - Inspector group heading ("Steps", "Railing")
    std::string              UnitLabel                  {};                                // [-]   - Display unit suffix ("m", "mm", "deg", "")
    ModularControlCategory   Category                   = ModularControlCategory::Scalar;  // [-]   - Control type
    double                   NumericReading             = 0.0;                             // [len] - Active scalar or integer reading
    double                   DefaultReading             = 0.0;                             // [len] - Factory reset reading
    double                   MinimumReading             = 0.0;                             // [len] - Lower slider clamp
    double                   MaximumReading             = 1.0;                             // [len] - Upper slider clamp
    double                   StepIncrement              = 0.01;                            // [len] - Interactive drag step
    bool                     ToggleEnabled              = false;                           // [-]   - Active boolean condition
    bool                     DefaultToggle              = false;                           // [-]   - Factory reset boolean condition
    std::vector<std::string> ChoiceLabels               {};                                // [-]   - Enumerated choice labels
    int32_t                  ChoiceIndex                = 0;                               // [idx] - Active choice index
    int32_t                  DefaultChoiceIndex         = 0;                               // [idx] - Factory reset choice index
    std::string              ConditionControlIdentifier {};                                // [-]   - Controlling toggle/choice identifier (empty = always shown)
    bool                     ConditionRequiredToggle    = true;                            // [-]   - Required toggle polarity when gating on a Toggle control
    int32_t                  ConditionRequiredChoice    = -1;                              // [idx] - Required choice index when >= 0 (overrides toggle check)
    std::string              BoundParameterName         {};                                // [-]   - Optional FeatureParameter name for parameter-bound user components
    std::vector<std::string> ControlledBodyKeys         {};                                // [-]   - Optional body keys shown/hidden by a Toggle in parameter-bound mode
};

struct ModularColourChannelSpecification
{
    std::string              Identifier         {};                                        // [-]   - Channel key ("TreadFinish", "RailingFinish")
    std::string              Label              {};                                        // [-]   - Display label ("Tread Finish", "Railing Tube")
    std::array<float, 4>     SrgbColour         { 0.72f, 0.72f, 0.74f, 1.0f };             // [0-1] - Display sRGB RGBA channel
    float                    MetallicFactor     = 0.0f;                                    // [0-1] - 0 dielectric, 1 conductor
    float                    RoughnessFactor    = 0.42f;                                   // [0-1] - Surface microfacet roughness
    float                    ClearcoatFactor    = 0.0f;                                    // [0-1] - Optional clearcoat lacquer weight
    std::string              MatcapFallback     { "Studio" };                              // [-]   - Semantic matcap hint for external material resolvers
    std::vector<std::string> TargetBodyCaptions {};                                        // [-]   - Body captions or prefixes styled by this colour channel
};

struct SolidArcModularComponent
{
    bool                                           ActiveCondition     = false;            // [-] - True when this document is a parametric modular component
    uint32_t                                       SchemaVersion       = 1u;               // [-] - Modular component schema version
    std::string                                    ComponentIdentifier {};                 // [-] - PascalCase identifier ("ModularStair", "HydraulicCarLift")
    std::string                                    DisplayTitle        {};                 // [-] - Human-readable title ("Modular Stair")
    std::string                                    CategoryTitle       {};                 // [-] - Library category ("Architectural", "GarageEquipment", "CrewEquipment")
    std::string                                    BuilderIdentifier   {};                 // [-] - Registered builder key ("SolidArc.ModularStair" or "SolidArc.ParameterBound")
    std::vector<ModularControlSpecification>       Controls            {};                 // [-] - Ordered parametric controls
    std::vector<ModularColourChannelSpecification> ColourChannels      {};                 // [-] - Editable colour & finish channels
};

using ModularComponentRebuildCallback = std::function<bool(SketcherDocument&, std::string&)>;

//------------------------------------------------------------------------------------------------------------------------
//                                                  FUNCTION PROTOTYPES
//------------------------------------------------------------------------------------------------------------------------

inline constexpr std::string_view ModularParameterBoundBuilderKey = "SolidArc.ParameterBound";

[[nodiscard]] const char* QueryModularControlCategoryLabel(ModularControlCategory Category) noexcept;
[[nodiscard]] bool        ParseModularControlCategoryLabel(std::string_view Text, ModularControlCategory& OutCategory) noexcept;

[[nodiscard]] const ModularControlSpecification* FindModularControl(
    const SolidArcModularComponent& Component,
    std::string_view                Identifier) noexcept;

[[nodiscard]] ModularControlSpecification* AccessModularControl(
    SolidArcModularComponent& Component,
    std::string_view          Identifier) noexcept;

[[nodiscard]] const ModularColourChannelSpecification* FindModularColourChannel(
    const SolidArcModularComponent& Component,
    std::string_view                Identifier) noexcept;

[[nodiscard]] ModularColourChannelSpecification* AccessModularColourChannel(
    SolidArcModularComponent& Component,
    std::string_view          Identifier) noexcept;

// Evaluates conditional visibility chains (e.g. RailingHeight visible only when RailingEnabled == true).
[[nodiscard]] bool QueryModularControlVisibleCondition(
    const SolidArcModularComponent&    Component,
    const ModularControlSpecification& Control) noexcept;

[[nodiscard]] double  RetrieveModularScalarReading(
    const SolidArcModularComponent& Component,
    std::string_view                Identifier,
    double                          FallbackReading = 0.0) noexcept;

[[nodiscard]] int32_t RetrieveModularIntegerReading(
    const SolidArcModularComponent& Component,
    std::string_view                Identifier,
    int32_t                         FallbackReading = 0) noexcept;

[[nodiscard]] bool    RetrieveModularToggleEnabled(
    const SolidArcModularComponent& Component,
    std::string_view                Identifier,
    bool                            FallbackCondition = false) noexcept;

[[nodiscard]] int32_t RetrieveModularChoiceIndex(
    const SolidArcModularComponent& Component,
    std::string_view                Identifier,
    int32_t                         FallbackIndex = 0) noexcept;

[[nodiscard]] std::string ConstructModularChannelMatcapName(std::string_view ChannelIdentifier);

bool AssignModularScalarControl(SolidArcModularComponent& Component, std::string_view Identifier, double Reading) noexcept;
bool AssignModularIntegerControl(SolidArcModularComponent& Component, std::string_view Identifier, int32_t Reading) noexcept;
bool AssignModularToggleControl(SolidArcModularComponent& Component, std::string_view Identifier, bool Enabled) noexcept;
bool AssignModularChoiceControl(SolidArcModularComponent& Component, std::string_view Identifier, int32_t ChoiceIndex) noexcept;
bool AssignModularColourChannel(
    SolidArcModularComponent& Component,
    std::string_view          Identifier,
    std::array<float, 4>      SrgbColour,
    float                     MetallicFactor,
    float                     RoughnessFactor,
    float                     ClearcoatFactor = 0.0f) noexcept;

void ResetModularComponentToDefaults(SolidArcModularComponent& Component) noexcept;

// Registers a named parametric B-rep builder so opening any .solidarc modular component can live-regenerate its geometry.
void RegisterModularComponentBuilder(
    std::string                     BuilderIdentifier,
    ModularComponentRebuildCallback Callback);

// Syncs all ColourChannels into Document.Appearance.ColourChannelFinishes and applies them to matching bodies.
void ApplyModularColourChannelsToDocument(SketcherDocument& Document);

// Rebuilds Document's B-rep FeatureTree from Document.ModularComponent (either registered builder or ParameterBound mode).
[[nodiscard]] bool RebuildModularComponentDocument(
    SketcherDocument& Document,
    std::string&      OutDiagnostic);

// Promotes any regular SolidArc document into a saveable ParameterBound modular component (discovering parameters & bodies).
void PromoteDocumentToModularComponent(
    SketcherDocument& Document,
    std::string_view  ComponentIdentifier,
    std::string_view  DisplayTitle,
    std::string_view  CategoryTitle = "CustomModular");

// Saves a modular component to a unified .solidarc container (TOML [ModularComponent] + FeatureTree + compiled GeometrySpace).
[[nodiscard]] bool SaveModularComponentDocument(
    const SketcherDocument& Document,
    const std::string&      TargetPath,
    std::string&            OutDiagnostic);

} // namespace Frontier::Workspaces::Sketcher
