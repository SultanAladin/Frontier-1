/*============================================================================================================================================
                                                    SOLIDARCMODULARCOMPONENT.H
============================================================================================================================================*/
// 🧩 Modular parametric component definitions: typed controls, conditional toggle visibility, colour channels, and live B-rep rebuild

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include <array>
#include <cstdint>
#include <map>
#include <string>
#include <string_view>
#include <vector>

namespace Frontier::Workspaces::Sketcher
{

struct SketcherDocument;
struct SketcherCommandOutcome;

//------------------------------------------------------------------------------------------------------------------------
//                                                      ENUMERATIONS
//------------------------------------------------------------------------------------------------------------------------

enum class ModularControlCategory : uint8_t
{
    Scalar  = 0u, // [-] - Continuous floating-point parameter (length, width, thickness, angle)
    Integer = 1u, // [-] - Discrete integral count (step count, rib count, tier count)
    Toggle  = 2u, // [-] - Boolean switch that can also reveal or hide dependent controls & geometry
    Choice  = 3u, // [-] - Discrete option selector backed by ChoiceLabels
};

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct ModularControlDefinition
{
    std::string              Name                     {};                              // [-] - Unique PascalCase key ("StepLength", "RailingEnabled")
    std::string              Caption                  {};                              // [-] - Display label ("Step Length", "Include Railing")
    std::string              GroupCaption             = "Parameters";                  // [-] - Collapsible Inspector group ("Steps", "Railing")
    std::string              UnitSuffix               {};                              // [-] - Physical unit suffix ("m", "deg", "")
    ModularControlCategory   Category                 = ModularControlCategory::Scalar;// [-] - Control representation
    double                   ScalarReading            = 0.0;                           // [-] - Current numeric / integer / choice index reading
    double                   DefaultScalar            = 0.0;                           // [-] - Default numeric reading for reset
    double                   MinimumLimit             = 0.0;                           // [-] - Lower bound
    double                   MaximumLimit             = 10.0;                          // [-] - Upper bound
    double                   StepIncrement            = 0.01;                          // [-] - UI drag / stepper increment
    bool                     ToggleEnabled            = false;                         // [-] - Current boolean condition (Toggle category)
    bool                     DefaultToggle            = false;                         // [-] - Default boolean condition for reset
    std::vector<std::string> ChoiceLabels             {};                              // [-] - Option captions when Category == Choice
    std::string              VisibilityControl        {};                              // [-] - Optional gating control name (empty = always visible)
    bool                     VisibilityRequiredToggle = true;                          // [-] - Required ToggleEnabled when gating control is Toggle
    int32_t                  VisibilityRequiredChoice = -1;                            // [-] - Required choice index when gating control is Choice (>= 0)
    std::string              BoundParameterName       {};                              // [-] - Custom document link to FeatureParameter name
    std::vector<std::string> ControlledBodyKeys       {};                              // [-] - Custom document link: Toggle hides/shows these body keys
    std::vector<std::string> ControlledModifierLabels {};                              // [-] - Custom document link: Toggle enables/disables these modifiers
    std::string              Description              {};                              // [-] - Short engineering tooltip

    [[nodiscard]] bool operator==(const ModularControlDefinition&) const = default;
};

struct ModularColourChannel
{
    std::string          ChannelName              {};                                  // [-]   - Unique PascalCase key ("TreadFinish", "RailingFinish")
    std::string          Caption                  {};                                  // [-]   - Human display label ("Step Treads", "Railing & Posts")
    std::array<float, 3> DefaultSrgb              { 0.55f, 0.58f, 0.62f };             // [0-1] - Default display sRGB triple
    std::array<float, 3> CurrentSrgb              { 0.55f, 0.58f, 0.62f };             // [0-1] - Active editable display sRGB triple
    float                Metallic                 = 0.20f;                             // [0-1] - Conductor metalness for SolidArc & World PBR
    float                Roughness                = 0.42f;                             // [0-1] - Microfacet roughness for SolidArc & World PBR
    float                EmissiveStrength         = 0.0f;                              // [-]   - Self-illumination scale (screens, diffusers)
    std::string          MatcapName               = "SatinPlastic";                    // [-]   - Fallback SolidArc MatCap name
    std::string          VisibilityControl        {};                                  // [-]   - Optional gating Toggle control (empty = always visible)
    bool                 VisibilityRequiredToggle = true;                              // [-]   - Required gating Toggle condition

    [[nodiscard]] bool operator==(const ModularColourChannel&) const = default;
};

struct ModularComponentSpecification
{
    bool                                  ActiveCondition        = false;                      // [-] - True when document carries a modular definition
    std::string                           ComponentIdentifier    {};                           // [-] - PascalCase identifier ("ModularStaircase")
    std::string                           ComponentTitle         {};                           // [-] - Display title ("Modular Industrial Staircase")
    std::string                           CategoryLabel          = "Props";                    // [-] - Library category ("Architectural", "GarageProps", "StudioProps")
    std::string                           GeneratorKey           = "CustomFeatureParameters";  // [-] - Parametric generator key or custom document mode
    std::vector<ModularControlDefinition> Controls               {};                           // [-] - Ordered typed controls with optional conditional visibility
    std::vector<ModularColourChannel>     ColourChannels         {};                           // [-] - Named editable colour & finish channels
    std::map<std::string, std::string>    BodyChannelAssignments {};                           // [-] - Body key -> ChannelName
    std::map<std::string, std::string>    FaceChannelAssignments {};                           // [-] - Persistent face name -> ChannelName

    [[nodiscard]] bool operator==(const ModularComponentSpecification&) const = default;
};

using ModularGeneratorCallback = bool (*)(SketcherDocument& Document, std::string& OutDiagnostic);

//------------------------------------------------------------------------------------------------------------------------
//                                                  FUNCTION PROTOTYPES
//------------------------------------------------------------------------------------------------------------------------

void RegisterModularGeneratorCallback(std::string_view GeneratorKey, ModularGeneratorCallback Callback);

[[nodiscard]] bool QueryModularGeneratorRegistered(std::string_view GeneratorKey);

[[nodiscard]] std::string FormatChannelMatcapKey(std::string_view ChannelName);

[[nodiscard]] std::string FormatSrgbHex(const std::array<float, 3>& Srgb);

[[nodiscard]] bool ParseSrgbHex(std::string_view HexText, std::array<float, 3>& OutSrgb) noexcept;

[[nodiscard]] const char* QueryControlCategoryLabel(ModularControlCategory Category) noexcept;

[[nodiscard]] const ModularControlDefinition* FindModularControl(
    const ModularComponentSpecification& Specification,
    std::string_view                     ControlName) noexcept;

[[nodiscard]] ModularControlDefinition* FindModularControlMutable(
    ModularComponentSpecification& Specification,
    std::string_view               ControlName) noexcept;

[[nodiscard]] const ModularColourChannel* FindModularColourChannel(
    const ModularComponentSpecification& Specification,
    std::string_view                     ChannelName) noexcept;

[[nodiscard]] ModularColourChannel* FindModularColourChannelMutable(
    ModularComponentSpecification& Specification,
    std::string_view               ChannelName) noexcept;

[[nodiscard]] bool QueryControlVisibleCondition(
    const ModularComponentSpecification& Specification,
    const ModularControlDefinition&      Control) noexcept;

[[nodiscard]] bool QueryColourChannelVisibleCondition(
    const ModularComponentSpecification& Specification,
    const ModularColourChannel&          Channel) noexcept;

[[nodiscard]] double QueryControlScalar(
    const ModularComponentSpecification& Specification,
    std::string_view                     ControlName,
    double                               Fallback = 0.0) noexcept;

[[nodiscard]] int32_t QueryControlInteger(
    const ModularComponentSpecification& Specification,
    std::string_view                     ControlName,
    int32_t                              Fallback = 0) noexcept;

[[nodiscard]] bool QueryControlToggle(
    const ModularComponentSpecification& Specification,
    std::string_view                     ControlName,
    bool                                 Fallback = false) noexcept;

[[nodiscard]] int32_t QueryControlChoice(
    const ModularComponentSpecification& Specification,
    std::string_view                     ControlName,
    int32_t                              Fallback = 0) noexcept;

bool AssignControlScalar(
    ModularComponentSpecification& Specification,
    std::string_view               ControlName,
    double                         Reading) noexcept;

bool AssignControlInteger(
    ModularComponentSpecification& Specification,
    std::string_view               ControlName,
    int32_t                        Reading) noexcept;

bool AssignControlToggle(
    ModularComponentSpecification& Specification,
    std::string_view               ControlName,
    bool                           Enabled) noexcept;

bool AssignControlChoice(
    ModularComponentSpecification& Specification,
    std::string_view               ControlName,
    int32_t                        ChoiceIndex) noexcept;

[[nodiscard]] std::string ResolveBodyColourChannelName(
    const ModularComponentSpecification& Specification,
    std::string_view                     BodyKey);

[[nodiscard]] std::string ResolveFaceColourChannelName(
    const ModularComponentSpecification& Specification,
    std::string_view                     BodyKey,
    std::string_view                     FaceName);

void SynchronizeModularFallbackMatcaps(SketcherDocument& Document);

[[nodiscard]] bool RebuildModularComponentDocument(
    SketcherDocument& Document,
    std::string&      OutDiagnostic);

[[nodiscard]] SketcherCommandOutcome EnableModularComponentOnDocument(
    SketcherDocument&  Document,
    const std::string& ComponentTitle,
    const std::string& CategoryLabel = "Custom");

[[nodiscard]] SketcherCommandOutcome ApplyModularControlScalar(
    SketcherDocument&  Document,
    const std::string& ControlName,
    double             Reading);

[[nodiscard]] SketcherCommandOutcome ApplyModularControlInteger(
    SketcherDocument&  Document,
    const std::string& ControlName,
    int32_t            Reading);

[[nodiscard]] SketcherCommandOutcome ApplyModularControlToggle(
    SketcherDocument&  Document,
    const std::string& ControlName,
    bool               Enabled);

[[nodiscard]] SketcherCommandOutcome ApplyModularControlChoice(
    SketcherDocument&  Document,
    const std::string& ControlName,
    int32_t            ChoiceIndex);

[[nodiscard]] SketcherCommandOutcome ApplyModularColourChannel(
    SketcherDocument&           Document,
    const std::string&          ChannelName,
    const std::array<float, 3>& Srgb,
    float                       Metallic,
    float                       Roughness,
    float                       EmissiveStrength);

[[nodiscard]] SketcherCommandOutcome AssignModularChannelToSelection(
    SketcherDocument&  Document,
    const std::string& ChannelName);

[[nodiscard]] SketcherCommandOutcome AddModularControlToDocument(
    SketcherDocument&               Document,
    const ModularControlDefinition& Control);

[[nodiscard]] SketcherCommandOutcome RemoveModularControlFromDocument(
    SketcherDocument&  Document,
    const std::string& ControlName);

[[nodiscard]] SketcherCommandOutcome AddModularColourChannelToDocument(
    SketcherDocument&           Document,
    const ModularColourChannel& Channel);

[[nodiscard]] SketcherCommandOutcome RemoveModularColourChannelFromDocument(
    SketcherDocument&  Document,
    const std::string& ChannelName);

[[nodiscard]] SketcherCommandOutcome ResetModularComponentDefaults(SketcherDocument& Document);

} // namespace Frontier::Workspaces::Sketcher
