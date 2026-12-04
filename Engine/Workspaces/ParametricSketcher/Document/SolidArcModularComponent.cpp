/*============================================================================================================================================
                                                   SOLIDARCMODULARCOMPONENT.CPP
============================================================================================================================================*/
// 🧩 Implementation of modular parametric SolidArc components: typed controls, conditional boolean visibility, colour channels, and rebuild

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcModularComponent.h"

#include "Engine/Codecs/SolidArcContainerCodec.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SketcherDocument.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SketcherDocumentCodec.h"

#include <algorithm>
#include <cmath>
#include <filesystem>
#include <map>
#include <mutex>
#include <set>
#include <string>
#include <utility>

namespace Frontier::Workspaces::Sketcher
{

namespace
{

struct ModularBuilderRegistry
{
    std::mutex                                          AccessLock {};
    std::map<std::string, ModularComponentRebuildCallback> Builders   {};
};

[[nodiscard]] ModularBuilderRegistry& AccessModularBuilderRegistry()
{
    static ModularBuilderRegistry Registry {};
    return Registry;
}

[[nodiscard]] bool MatchesCaptionRule(std::string_view BodyCaption, std::string_view BodyKey, std::string_view Pattern) noexcept
{
    if (Pattern.empty())
    {
        return false;
    }
    if (Pattern.back() == '*')
    {
        const std::string_view Prefix = Pattern.substr(0u, Pattern.size() - 1u);
        return BodyCaption.rfind(Prefix, 0u) == 0u || BodyKey.rfind(Prefix, 0u) == 0u;
    }
    return BodyCaption == Pattern || BodyKey == Pattern;
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                 CATEGORY CONVERSION
//------------------------------------------------------------------------------------------------------------------------

const char* QueryModularControlCategoryLabel(ModularControlCategory Category) noexcept
{
    switch (Category)
    {
    case ModularControlCategory::Scalar:  return "Scalar";
    case ModularControlCategory::Integer: return "Integer";
    case ModularControlCategory::Toggle:  return "Toggle";
    case ModularControlCategory::Choice:  return "Choice";
    }
    return "Scalar";
}

bool ParseModularControlCategoryLabel(std::string_view Text, ModularControlCategory& OutCategory) noexcept
{
    if (Text == "Scalar")  { OutCategory = ModularControlCategory::Scalar;  return true; }
    if (Text == "Integer") { OutCategory = ModularControlCategory::Integer; return true; }
    if (Text == "Toggle")  { OutCategory = ModularControlCategory::Toggle;  return true; }
    if (Text == "Choice")  { OutCategory = ModularControlCategory::Choice;  return true; }
    return false;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  CONTROL LOOKUP
//------------------------------------------------------------------------------------------------------------------------

const ModularControlSpecification* FindModularControl(
    const SolidArcModularComponent& Component,
    std::string_view                Identifier) noexcept
{
    for (const ModularControlSpecification& Control : Component.Controls)
    {
        if (Control.Identifier == Identifier)
        {
            return &Control;
        }
    }
    return nullptr;
}

ModularControlSpecification* AccessModularControl(
    SolidArcModularComponent& Component,
    std::string_view          Identifier) noexcept
{
    for (ModularControlSpecification& Control : Component.Controls)
    {
        if (Control.Identifier == Identifier)
        {
            return &Control;
        }
    }
    return nullptr;
}

const ModularColourChannelSpecification* FindModularColourChannel(
    const SolidArcModularComponent& Component,
    std::string_view                Identifier) noexcept
{
    for (const ModularColourChannelSpecification& Channel : Component.ColourChannels)
    {
        if (Channel.Identifier == Identifier)
        {
            return &Channel;
        }
    }
    return nullptr;
}

ModularColourChannelSpecification* AccessModularColourChannel(
    SolidArcModularComponent& Component,
    std::string_view          Identifier) noexcept
{
    for (ModularColourChannelSpecification& Channel : Component.ColourChannels)
    {
        if (Channel.Identifier == Identifier)
        {
            return &Channel;
        }
    }
    return nullptr;
}

//------------------------------------------------------------------------------------------------------------------------
//                                              CONDITIONAL VISIBILITY
//------------------------------------------------------------------------------------------------------------------------

bool QueryModularControlVisibleCondition(
    const SolidArcModularComponent&    Component,
    const ModularControlSpecification& Control) noexcept
{
    const ModularControlSpecification* Current = &Control;
    for (uint32_t Depth = 0u; Depth < 8u; ++Depth)
    {
        if (Current->ConditionControlIdentifier.empty())
        {
            return true;
        }
        const ModularControlSpecification* Gate = FindModularControl(Component, Current->ConditionControlIdentifier);
        if (Gate == nullptr)
        {
            return true;
        }
        if (Gate->Category == ModularControlCategory::Choice && Current->ConditionRequiredChoice >= 0)
        {
            if (Gate->ChoiceIndex != Current->ConditionRequiredChoice)
            {
                return false;
            }
        }
        else if (Gate->Category == ModularControlCategory::Toggle)
        {
            if (Gate->ToggleEnabled != Current->ConditionRequiredToggle)
            {
                return false;
            }
        }
        Current = Gate;
    }
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  CONTROL READERS
//------------------------------------------------------------------------------------------------------------------------

double RetrieveModularScalarReading(
    const SolidArcModularComponent& Component,
    std::string_view                Identifier,
    double                          FallbackReading) noexcept
{
    const ModularControlSpecification* Control = FindModularControl(Component, Identifier);
    if (Control == nullptr)
    {
        return FallbackReading;
    }
    return std::clamp(Control->NumericReading, Control->MinimumReading, Control->MaximumReading);
}

int32_t RetrieveModularIntegerReading(
    const SolidArcModularComponent& Component,
    std::string_view                Identifier,
    int32_t                         FallbackReading) noexcept
{
    const ModularControlSpecification* Control = FindModularControl(Component, Identifier);
    if (Control == nullptr)
    {
        return FallbackReading;
    }
    const double Clamped = std::clamp(Control->NumericReading, Control->MinimumReading, Control->MaximumReading);
    return static_cast<int32_t>(std::llround(Clamped));
}

bool RetrieveModularToggleEnabled(
    const SolidArcModularComponent& Component,
    std::string_view                Identifier,
    bool                            FallbackCondition) noexcept
{
    const ModularControlSpecification* Control = FindModularControl(Component, Identifier);
    return (Control != nullptr) ? Control->ToggleEnabled : FallbackCondition;
}

int32_t RetrieveModularChoiceIndex(
    const SolidArcModularComponent& Component,
    std::string_view                Identifier,
    int32_t                         FallbackIndex) noexcept
{
    const ModularControlSpecification* Control = FindModularControl(Component, Identifier);
    if (Control == nullptr || Control->ChoiceLabels.empty())
    {
        return FallbackIndex;
    }
    return std::clamp(Control->ChoiceIndex, 0, static_cast<int32_t>(Control->ChoiceLabels.size()) - 1);
}

std::string ConstructModularChannelMatcapName(std::string_view ChannelIdentifier)
{
    return std::string("Channel:") + std::string(ChannelIdentifier);
}

//------------------------------------------------------------------------------------------------------------------------
//                                                 CONTROL MUTATORS
//------------------------------------------------------------------------------------------------------------------------

bool AssignModularScalarControl(SolidArcModularComponent& Component, std::string_view Identifier, double Reading) noexcept
{
    ModularControlSpecification* Control = AccessModularControl(Component, Identifier);
    if (Control == nullptr || !std::isfinite(Reading))
    {
        return false;
    }
    Control->NumericReading = std::clamp(Reading, Control->MinimumReading, Control->MaximumReading);
    return true;
}

bool AssignModularIntegerControl(SolidArcModularComponent& Component, std::string_view Identifier, int32_t Reading) noexcept
{
    ModularControlSpecification* Control = AccessModularControl(Component, Identifier);
    if (Control == nullptr)
    {
        return false;
    }
    const double Clamped = std::clamp(static_cast<double>(Reading), Control->MinimumReading, Control->MaximumReading);
    Control->NumericReading = std::round(Clamped);
    return true;
}

bool AssignModularToggleControl(SolidArcModularComponent& Component, std::string_view Identifier, bool Enabled) noexcept
{
    ModularControlSpecification* Control = AccessModularControl(Component, Identifier);
    if (Control == nullptr)
    {
        return false;
    }
    Control->ToggleEnabled = Enabled;
    return true;
}

bool AssignModularChoiceControl(SolidArcModularComponent& Component, std::string_view Identifier, int32_t ChoiceIndex) noexcept
{
    ModularControlSpecification* Control = AccessModularControl(Component, Identifier);
    if (Control == nullptr || Control->ChoiceLabels.empty())
    {
        return false;
    }
    Control->ChoiceIndex = std::clamp(ChoiceIndex, 0, static_cast<int32_t>(Control->ChoiceLabels.size()) - 1);
    return true;
}

bool AssignModularColourChannel(
    SolidArcModularComponent& Component,
    std::string_view          Identifier,
    std::array<float, 4>      SrgbColour,
    float                     MetallicFactor,
    float                     RoughnessFactor,
    float                     ClearcoatFactor) noexcept
{
    ModularColourChannelSpecification* Channel = AccessModularColourChannel(Component, Identifier);
    if (Channel == nullptr)
    {
        return false;
    }
    for (std::size_t C = 0u; C < 4u; ++C)
    {
        Channel->SrgbColour[C] = std::clamp(SrgbColour[C], 0.0f, 1.0f);
    }
    Channel->MetallicFactor  = std::clamp(MetallicFactor, 0.0f, 1.0f);
    Channel->RoughnessFactor = std::clamp(RoughnessFactor, 0.02f, 1.0f);
    Channel->ClearcoatFactor = std::clamp(ClearcoatFactor, 0.0f, 1.0f);
    return true;
}

void ResetModularComponentToDefaults(SolidArcModularComponent& Component) noexcept
{
    for (ModularControlSpecification& Control : Component.Controls)
    {
        Control.NumericReading = Control.DefaultReading;
        Control.ToggleEnabled  = Control.DefaultToggle;
        Control.ChoiceIndex    = Control.DefaultChoiceIndex;
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                           BUILDER REGISTRY & LIVE REBUILD
//------------------------------------------------------------------------------------------------------------------------

void RegisterModularComponentBuilder(
    std::string                     BuilderIdentifier,
    ModularComponentRebuildCallback Callback)
{
    if (BuilderIdentifier.empty() || !Callback)
    {
        return;
    }
    ModularBuilderRegistry& Registry = AccessModularBuilderRegistry();
    std::scoped_lock Lock(Registry.AccessLock);
    Registry.Builders[std::move(BuilderIdentifier)] = std::move(Callback);
}

void ApplyModularColourChannelsToDocument(SketcherDocument& Document)
{
    if (!Document.ModularComponent.ActiveCondition)
    {
        return;
    }

    // Remove stale Channel:* finishes while keeping any non-modular user finishes intact
    auto& Finishes = Document.Appearance.ColourChannelFinishes;
    Finishes.erase(
        std::remove_if(
            Finishes.begin(),
            Finishes.end(),
            [](const SketcherColourChannelFinish& Entry)
            {
                return Entry.Name.rfind("Channel:", 0u) == 0u;
            }),
        Finishes.end());

    for (const ModularColourChannelSpecification& Channel : Document.ModularComponent.ColourChannels)
    {
        if (Channel.Identifier.empty())
        {
            continue;
        }
        SketcherColourChannelFinish Finish {};
        Finish.Name      = ConstructModularChannelMatcapName(Channel.Identifier);
        Finish.Red       = Channel.SrgbColour[0];
        Finish.Green     = Channel.SrgbColour[1];
        Finish.Blue      = Channel.SrgbColour[2];
        Finish.Metallic  = Channel.MetallicFactor;
        Finish.Roughness = Channel.RoughnessFactor;
        Finish.Clearcoat = Channel.ClearcoatFactor;
        Finishes.push_back(std::move(Finish));
    }

    for (const SketcherBodyFigures& Body : Document.Summary.Bodies)
    {
        const auto CaptionIt = Document.Captions.find(Body.Key);
        const std::string_view CaptionView = (CaptionIt != Document.Captions.end())
            ? std::string_view(CaptionIt->second)
            : std::string_view(Body.Caption);

        for (const ModularColourChannelSpecification& Channel : Document.ModularComponent.ColourChannels)
        {
            if (Channel.Identifier.empty())
            {
                continue;
            }
            bool Matched = false;
            for (const std::string& Pattern : Channel.TargetBodyCaptions)
            {
                if (MatchesCaptionRule(CaptionView, Body.Key, Pattern))
                {
                    Matched = true;
                    break;
                }
            }
            if (Matched)
            {
                Document.Appearance.BodyMatcaps[Body.Key] = ConstructModularChannelMatcapName(Channel.Identifier);
                break;
            }
        }
    }
}

bool RebuildModularComponentDocument(
    SketcherDocument& Document,
    std::string&      OutDiagnostic)
{
    OutDiagnostic.clear();
    if (!Document.ModularComponent.ActiveCondition)
    {
        OutDiagnostic = "document has no active modular component schema";
        return false;
    }

    // 1. Registered parametric B-rep builder
    ModularComponentRebuildCallback Builder {};
    {
        ModularBuilderRegistry& Registry = AccessModularBuilderRegistry();
        std::scoped_lock Lock(Registry.AccessLock);
        const auto Found = Registry.Builders.find(Document.ModularComponent.BuilderIdentifier);
        if (Found != Registry.Builders.end())
        {
            Builder = Found->second;
        }
    }

    if (Builder)
    {
        SolidArcModularComponent PreservedSchema = Document.ModularComponent;
        if (!Builder(Document, OutDiagnostic))
        {
            Document.ModularComponent = std::move(PreservedSchema);
            return false;
        }
        Document.ModularComponent = std::move(PreservedSchema);
        ApplyModularColourChannelsToDocument(Document);
        ++Document.Revision;
        return true;
    }

    // 2. Generic ParameterBound user modular component
    if (Document.ModularComponent.BuilderIdentifier.empty() ||
        Document.ModularComponent.BuilderIdentifier == ModularParameterBoundBuilderKey)
    {
        bool TreeMutated = false;
        for (const ModularControlSpecification& Control : Document.ModularComponent.Controls)
        {
            const bool Visible = QueryModularControlVisibleCondition(Document.ModularComponent, Control);
            if ((Control.Category == ModularControlCategory::Scalar || Control.Category == ModularControlCategory::Integer) &&
                !Control.BoundParameterName.empty())
            {
                for (GeometrySpace::Parametric::FeatureParameter& Param : Document.Tree.Parameters)
                {
                    if (Param.Name == Control.BoundParameterName)
                    {
                        const double TargetReading = std::clamp(Control.NumericReading, Control.MinimumReading, Control.MaximumReading);
                        if (std::fabs(Param.Value - TargetReading) > 1.0e-12)
                        {
                            Param.Value = TargetReading;
                            TreeMutated = true;
                        }
                    }
                }
            }
            else if (Control.Category == ModularControlCategory::Toggle && !Control.ControlledBodyKeys.empty())
            {
                const bool ShowBodies = Visible && Control.ToggleEnabled;
                for (const std::string& BodyKey : Control.ControlledBodyKeys)
                {
                    if (ShowBodies)
                    {
                        Document.Appearance.HiddenBodies.erase(BodyKey);
                    }
                    else
                    {
                        Document.Appearance.HiddenBodies.insert(BodyKey);
                    }
                }
            }
        }
        if (TreeMutated)
        {
            RegenerateSketcherDocument(Document, false);
        }
        ApplyModularColourChannelsToDocument(Document);
        ++Document.Revision;
        return true;
    }

    OutDiagnostic = "unknown modular component builder: " + Document.ModularComponent.BuilderIdentifier;
    return false;
}

void PromoteDocumentToModularComponent(
    SketcherDocument& Document,
    std::string_view  ComponentIdentifier,
    std::string_view  DisplayTitle,
    std::string_view  CategoryTitle)
{
    SolidArcModularComponent& Component = Document.ModularComponent;
    Component.ActiveCondition     = true;
    Component.SchemaVersion       = 1u;
    Component.ComponentIdentifier = ComponentIdentifier.empty() ? std::string("CustomModular") : std::string(ComponentIdentifier);
    Component.DisplayTitle        = DisplayTitle.empty() ? Document.Title : std::string(DisplayTitle);
    Component.CategoryTitle       = CategoryTitle.empty() ? std::string("CustomModular") : std::string(CategoryTitle);
    if (Component.BuilderIdentifier.empty())
    {
        Component.BuilderIdentifier = std::string(ModularParameterBoundBuilderKey);
    }

    // Auto-discover user FeatureParameters that are not yet bound to a modular control
    for (const GeometrySpace::Parametric::FeatureParameter& Param : Document.Tree.Parameters)
    {
        if (!SketcherUserVariableCondition(Param))
        {
            continue;
        }
        if (FindModularControl(Component, Param.Name) != nullptr)
        {
            continue;
        }
        ModularControlSpecification Control {};
        Control.Identifier         = Param.Name;
        Control.Label              = Param.Name;
        Control.GroupLabel         = "Parameters";
        Control.UnitLabel          = "m";
        Control.Category           = ModularControlCategory::Scalar;
        Control.NumericReading     = Param.Value;
        Control.DefaultReading     = Param.Value;
        Control.MinimumReading     = Param.Low;
        Control.MaximumReading     = (Param.High > Param.Low) ? Param.High : (Param.Low + 10.0);
        Control.StepIncrement      = 0.01;
        Control.BoundParameterName = Param.Name;
        Component.Controls.push_back(std::move(Control));
    }

    // Seed a primary colour channel if none exist yet
    if (Component.ColourChannels.empty())
    {
        ModularColourChannelSpecification Primary {};
        Primary.Identifier      = "PrimaryFinish";
        Primary.Label           = "Primary Finish";
        Primary.SrgbColour      = { 0.72f, 0.74f, 0.78f, 1.0f };
        Primary.MetallicFactor  = 0.20f;
        Primary.RoughnessFactor = 0.35f;
        Primary.MatcapFallback  = "SatinAluminium";
        for (const SketcherBodyFigures& Body : Document.Summary.Bodies)
        {
            Primary.TargetBodyCaptions.push_back(Body.Caption.empty() ? Body.Key : Body.Caption);
        }
        Component.ColourChannels.push_back(std::move(Primary));
    }

    ApplyModularColourChannelsToDocument(Document);
    ++Document.Revision;
}

bool SaveModularComponentDocument(
    const SketcherDocument& Document,
    const std::string&      TargetPath,
    std::string&            OutDiagnostic)
{
    OutDiagnostic.clear();
    if (TargetPath.empty())
    {
        OutDiagnostic = "target path is empty";
        return false;
    }

    std::filesystem::path ResolvedPath(TargetPath);
    std::string LowerExt = ResolvedPath.extension().string();
    std::transform(
        LowerExt.begin(),
        LowerExt.end(),
        LowerExt.begin(),
        [](unsigned char Ch) { return static_cast<char>(std::tolower(Ch)); });
    if (LowerExt != ".solidarc")
    {
        ResolvedPath.replace_extension(".solidarc");
    }

    std::error_code DirEc {};
    if (ResolvedPath.has_parent_path())
    {
        std::filesystem::create_directories(ResolvedPath.parent_path(), DirEc);
    }

    GeometrySpace::Parametric::SolidArcCompileSettings CompactSettings {};
    CompactSettings.TessellationSagRatio     = 1.8e-2;
    CompactSettings.BakeSurfaceDistanceField = false;
    CompactSettings.BuildSpatialStructures   = false;
    CompactSettings.BakeVoxelVolume          = false;

    if (!Codecs::SolidArcContainerEncoder::EncodeDocumentToFile(
            Document,
            ResolvedPath,
            CompactSettings,
            {},
            nullptr,
            OutDiagnostic))
    {
        if (OutDiagnostic.empty())
        {
            OutDiagnostic = "failed to write modular .solidarc container: " + ResolvedPath.string();
        }
        return false;
    }
    return true;
}

} // namespace Frontier::Workspaces::Sketcher
