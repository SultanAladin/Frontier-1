/*============================================================================================================================================
                                                   SOLIDARCMODULARCOMPONENT.CPP
============================================================================================================================================*/
// 🧩 Modular parametric component evaluation, conditional control visibility, colour channel management, and live B-rep rebuild

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcModularComponent.h"

#include "Engine/Workspaces/ParametricSketcher/Document/SketcherDocument.h"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <mutex>
#include <unordered_map>

namespace Frontier::Workspaces::Sketcher
{

namespace
{

std::mutex& QueryGeneratorRegistryMutex()
{
    static std::mutex RegistryMutex {};
    return RegistryMutex;
}

std::unordered_map<std::string, ModularGeneratorCallback>& QueryGeneratorRegistry()
{
    static std::unordered_map<std::string, ModularGeneratorCallback> Registry {};
    return Registry;
}

[[nodiscard]] ModularGeneratorCallback FindModularGeneratorCallback(std::string_view GeneratorKey)
{
    std::lock_guard<std::mutex> Guard(QueryGeneratorRegistryMutex());
    const auto&                 Registry = QueryGeneratorRegistry();
    const auto                  Found    = Registry.find(std::string(GeneratorKey));
    return (Found != Registry.end()) ? Found->second : nullptr;
}

[[nodiscard]] SketcherHistoryEntry CaptureHistoryEntry(
    const SketcherDocument& Document,
    const std::string&      Label,
    bool                    AppearanceOnlyCondition)
{
    SketcherHistoryEntry Entry {};
    Entry.Tree                = Document.Tree;
    Entry.Captions            = Document.Captions;
    Entry.Label               = Label;
    Entry.Appearance          = Document.Appearance;
    Entry.AppearanceCondition = AppearanceOnlyCondition;
    Entry.Replay              = std::make_shared<const GeometrySpace::Parametric::RegenerationCache>(Document.Replay);
    Entry.SummaryCheckpoint   = Document.SummaryCheckpoint;
    Entry.Summary             = Document.Summary;
    Entry.Dimensions          = Document.Dimensions;
    Entry.ModularComponent    = Document.ModularComponent;
    return Entry;
}

[[nodiscard]] double MeasureElapsedMilliseconds(std::chrono::steady_clock::time_point StartPoint) noexcept
{
    return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - StartPoint).count();
}

[[nodiscard]] int DecodeHexNibble(char Character) noexcept
{
    if (Character >= '0' && Character <= '9')
    {
        return Character - '0';
    }
    if (Character >= 'a' && Character <= 'f')
    {
        return 10 + (Character - 'a');
    }
    if (Character >= 'A' && Character <= 'F')
    {
        return 10 + (Character - 'A');
    }
    return -1;
}

[[nodiscard]] bool QueryControlVisibleRecursive(
    const ModularComponentSpecification& Specification,
    const ModularControlDefinition&      Control,
    int                                  RemainingDepth) noexcept
{
    if (Control.VisibilityControl.empty())
    {
        return true;
    }
    if (RemainingDepth <= 0)
    {
        return false;
    }
    const ModularControlDefinition* Gate = FindModularControl(Specification, Control.VisibilityControl);
    if (Gate == nullptr)
    {
        return true;
    }
    if (!QueryControlVisibleRecursive(Specification, *Gate, RemainingDepth - 1))
    {
        return false;
    }
    if (Gate->Category == ModularControlCategory::Toggle)
    {
        return Gate->ToggleEnabled == Control.VisibilityRequiredToggle;
    }
    if (Gate->Category == ModularControlCategory::Choice && Control.VisibilityRequiredChoice >= 0)
    {
        return static_cast<int32_t>(std::llround(Gate->ScalarReading)) == Control.VisibilityRequiredChoice;
    }
    return true;
}

[[nodiscard]] bool ApplyCustomFeatureParameterControls(
    SketcherDocument& Document,
    std::string&      OutDiagnostic)
{
    const ModularComponentSpecification& Spec = Document.ModularComponent;

    // 1. Propagate bound Scalar / Integer / Choice controls to FeatureTree parameters
    for (const ModularControlDefinition& Control : Spec.Controls)
    {
        if (Control.BoundParameterName.empty())
        {
            continue;
        }
        const bool Active = QueryControlVisibleCondition(Spec, Control);
        for (GeometrySpace::Parametric::FeatureParameter& Param : Document.Tree.Parameters)
        {
            if (Param.Name == Control.BoundParameterName)
            {
                if (Control.Category == ModularControlCategory::Toggle)
                {
                    Param.Value = (Active && Control.ToggleEnabled) ? 1.0 : 0.0;
                }
                else if (Active)
                {
                    Param.Value = std::clamp(Control.ScalarReading, Control.MinimumLimit, Control.MaximumLimit);
                }
            }
        }
    }

    // 2. Propagate Toggle controls to ControlledBodyKeys (visibility) & ControlledModifierLabels (modifier enable)
    for (const ModularControlDefinition& Control : Spec.Controls)
    {
        if (Control.Category != ModularControlCategory::Toggle)
        {
            continue;
        }
        const bool Active = QueryControlVisibleCondition(Spec, Control) && Control.ToggleEnabled;
        for (const std::string& BodyKey : Control.ControlledBodyKeys)
        {
            if (Active)
            {
                Document.Appearance.HiddenBodies.erase(BodyKey);
            }
            else
            {
                Document.Appearance.HiddenBodies.insert(BodyKey);
            }
        }
        for (const std::string& ModifierLabel : Control.ControlledModifierLabels)
        {
            for (GeometrySpace::Parametric::FeatureModifier& Modifier : Document.Tree.Modifiers)
            {
                if (Modifier.Label == ModifierLabel)
                {
                    Modifier.EnabledCondition = Active;
                }
            }
        }
    }

    RegenerateSketcherDocument(Document, false);
    SynchronizeModularFallbackMatcaps(Document);
    OutDiagnostic.clear();
    return true;
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                GENERATOR REGISTRY
//------------------------------------------------------------------------------------------------------------------------

void RegisterModularGeneratorCallback(std::string_view GeneratorKey, ModularGeneratorCallback Callback)
{
    if (GeneratorKey.empty() || Callback == nullptr)
    {
        return;
    }
    std::lock_guard<std::mutex> Guard(QueryGeneratorRegistryMutex());
    QueryGeneratorRegistry()[std::string(GeneratorKey)] = Callback;
}

bool QueryModularGeneratorRegistered(std::string_view GeneratorKey)
{
    return FindModularGeneratorCallback(GeneratorKey) != nullptr;
}

//------------------------------------------------------------------------------------------------------------------------
//                                               FORMATTING & QUERIES
//------------------------------------------------------------------------------------------------------------------------

std::string FormatChannelMatcapKey(std::string_view ChannelName)
{
    return std::string("Channel:") + std::string(ChannelName);
}

std::string FormatSrgbHex(const std::array<float, 3>& Srgb)
{
    const auto ByteFromChannel = [](float Scalar) noexcept -> unsigned int
    {
        return static_cast<unsigned int>(std::lround(std::clamp(Scalar, 0.0f, 1.0f) * 255.0f));
    };
    char Buffer[16] {};
    std::snprintf(
        Buffer,
        sizeof(Buffer),
        "#%02X%02X%02X",
        ByteFromChannel(Srgb[0]),
        ByteFromChannel(Srgb[1]),
        ByteFromChannel(Srgb[2]));
    return std::string(Buffer);
}

bool ParseSrgbHex(std::string_view HexText, std::array<float, 3>& OutSrgb) noexcept
{
    if (!HexText.empty() && HexText.front() == '#')
    {
        HexText.remove_prefix(1u);
    }
    if (HexText.size() != 6u)
    {
        return false;
    }
    int Nibbles[6] {};
    for (std::size_t Idx = 0u; Idx < 6u; ++Idx)
    {
        Nibbles[Idx] = DecodeHexNibble(HexText[Idx]);
        if (Nibbles[Idx] < 0)
        {
            return false;
        }
    }
    OutSrgb[0] = static_cast<float>((Nibbles[0] << 4) | Nibbles[1]) / 255.0f;
    OutSrgb[1] = static_cast<float>((Nibbles[2] << 4) | Nibbles[3]) / 255.0f;
    OutSrgb[2] = static_cast<float>((Nibbles[4] << 4) | Nibbles[5]) / 255.0f;
    return true;
}

const char* QueryControlCategoryLabel(ModularControlCategory Category) noexcept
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

const ModularControlDefinition* FindModularControl(
    const ModularComponentSpecification& Specification,
    std::string_view                     ControlName) noexcept
{
    for (const ModularControlDefinition& Entry : Specification.Controls)
    {
        if (Entry.Name == ControlName)
        {
            return &Entry;
        }
    }
    return nullptr;
}

ModularControlDefinition* FindModularControlMutable(
    ModularComponentSpecification& Specification,
    std::string_view               ControlName) noexcept
{
    for (ModularControlDefinition& Entry : Specification.Controls)
    {
        if (Entry.Name == ControlName)
        {
            return &Entry;
        }
    }
    return nullptr;
}

const ModularColourChannel* FindModularColourChannel(
    const ModularComponentSpecification& Specification,
    std::string_view                     ChannelName) noexcept
{
    for (const ModularColourChannel& Entry : Specification.ColourChannels)
    {
        if (Entry.ChannelName == ChannelName)
        {
            return &Entry;
        }
    }
    return nullptr;
}

ModularColourChannel* FindModularColourChannelMutable(
    ModularComponentSpecification& Specification,
    std::string_view               ChannelName) noexcept
{
    for (ModularColourChannel& Entry : Specification.ColourChannels)
    {
        if (Entry.ChannelName == ChannelName)
        {
            return &Entry;
        }
    }
    return nullptr;
}

bool QueryControlVisibleCondition(
    const ModularComponentSpecification& Specification,
    const ModularControlDefinition&      Control) noexcept
{
    return QueryControlVisibleRecursive(Specification, Control, 12);
}

bool QueryColourChannelVisibleCondition(
    const ModularComponentSpecification& Specification,
    const ModularColourChannel&          Channel) noexcept
{
    if (Channel.VisibilityControl.empty())
    {
        return true;
    }
    const ModularControlDefinition* Gate = FindModularControl(Specification, Channel.VisibilityControl);
    if (Gate == nullptr)
    {
        return true;
    }
    if (!QueryControlVisibleCondition(Specification, *Gate))
    {
        return false;
    }
    if (Gate->Category == ModularControlCategory::Toggle)
    {
        return Gate->ToggleEnabled == Channel.VisibilityRequiredToggle;
    }
    return true;
}

double QueryControlScalar(
    const ModularComponentSpecification& Specification,
    std::string_view                     ControlName,
    double                               Fallback) noexcept
{
    const ModularControlDefinition* Entry = FindModularControl(Specification, ControlName);
    if (Entry == nullptr)
    {
        return Fallback;
    }
    return std::clamp(Entry->ScalarReading, Entry->MinimumLimit, Entry->MaximumLimit);
}

int32_t QueryControlInteger(
    const ModularComponentSpecification& Specification,
    std::string_view                     ControlName,
    int32_t                              Fallback) noexcept
{
    const ModularControlDefinition* Entry = FindModularControl(Specification, ControlName);
    if (Entry == nullptr)
    {
        return Fallback;
    }
    const double Clamped = std::clamp(Entry->ScalarReading, Entry->MinimumLimit, Entry->MaximumLimit);
    return static_cast<int32_t>(std::llround(Clamped));
}

bool QueryControlToggle(
    const ModularComponentSpecification& Specification,
    std::string_view                     ControlName,
    bool                                 Fallback) noexcept
{
    const ModularControlDefinition* Entry = FindModularControl(Specification, ControlName);
    return (Entry != nullptr) ? Entry->ToggleEnabled : Fallback;
}

int32_t QueryControlChoice(
    const ModularComponentSpecification& Specification,
    std::string_view                     ControlName,
    int32_t                              Fallback) noexcept
{
    const ModularControlDefinition* Entry = FindModularControl(Specification, ControlName);
    if (Entry == nullptr)
    {
        return Fallback;
    }
    const int32_t RawIndex = static_cast<int32_t>(std::llround(Entry->ScalarReading));
    const int32_t Limit    = Entry->ChoiceLabels.empty()
                                 ? static_cast<int32_t>(std::llround(Entry->MaximumLimit))
                                 : static_cast<int32_t>(Entry->ChoiceLabels.size()) - 1;
    return std::clamp(RawIndex, 0, std::max(0, Limit));
}

bool AssignControlScalar(
    ModularComponentSpecification& Specification,
    std::string_view               ControlName,
    double                         Reading) noexcept
{
    ModularControlDefinition* Entry = FindModularControlMutable(Specification, ControlName);
    if (Entry == nullptr)
    {
        return false;
    }
    Entry->ScalarReading = std::clamp(Reading, Entry->MinimumLimit, Entry->MaximumLimit);
    return true;
}

bool AssignControlInteger(
    ModularComponentSpecification& Specification,
    std::string_view               ControlName,
    int32_t                        Reading) noexcept
{
    ModularControlDefinition* Entry = FindModularControlMutable(Specification, ControlName);
    if (Entry == nullptr)
    {
        return false;
    }
    const double Rounded = static_cast<double>(Reading);
    Entry->ScalarReading = std::round(std::clamp(Rounded, Entry->MinimumLimit, Entry->MaximumLimit));
    return true;
}

bool AssignControlToggle(
    ModularComponentSpecification& Specification,
    std::string_view               ControlName,
    bool                           Enabled) noexcept
{
    ModularControlDefinition* Entry = FindModularControlMutable(Specification, ControlName);
    if (Entry == nullptr)
    {
        return false;
    }
    Entry->ToggleEnabled = Enabled;
    return true;
}

bool AssignControlChoice(
    ModularComponentSpecification& Specification,
    std::string_view               ControlName,
    int32_t                        ChoiceIndex) noexcept
{
    ModularControlDefinition* Entry = FindModularControlMutable(Specification, ControlName);
    if (Entry == nullptr)
    {
        return false;
    }
    const int32_t Limit = Entry->ChoiceLabels.empty()
                              ? static_cast<int32_t>(std::llround(Entry->MaximumLimit))
                              : static_cast<int32_t>(Entry->ChoiceLabels.size()) - 1;
    Entry->ScalarReading = static_cast<double>(std::clamp(ChoiceIndex, 0, std::max(0, Limit)));
    return true;
}

std::string ResolveBodyColourChannelName(
    const ModularComponentSpecification& Specification,
    std::string_view                     BodyKey)
{
    if (!Specification.ActiveCondition || BodyKey.empty())
    {
        return {};
    }
    const auto Found = Specification.BodyChannelAssignments.find(std::string(BodyKey));
    if (Found != Specification.BodyChannelAssignments.end() &&
        FindModularColourChannel(Specification, Found->second) != nullptr)
    {
        return Found->second;
    }
    return {};
}

std::string ResolveFaceColourChannelName(
    const ModularComponentSpecification& Specification,
    std::string_view                     BodyKey,
    std::string_view                     FaceName)
{
    if (!Specification.ActiveCondition)
    {
        return {};
    }
    if (!FaceName.empty())
    {
        const auto FoundFace = Specification.FaceChannelAssignments.find(std::string(FaceName));
        if (FoundFace != Specification.FaceChannelAssignments.end() &&
            FindModularColourChannel(Specification, FoundFace->second) != nullptr)
        {
            return FoundFace->second;
        }
    }
    return ResolveBodyColourChannelName(Specification, BodyKey);
}

void SynchronizeModularFallbackMatcaps(SketcherDocument& Document)
{
    const ModularComponentSpecification& Spec = Document.ModularComponent;
    if (!Spec.ActiveCondition)
    {
        return;
    }
    for (const auto& [BodyKey, ChannelName] : Spec.BodyChannelAssignments)
    {
        const ModularColourChannel* Channel = FindModularColourChannel(Spec, ChannelName);
        if (Channel != nullptr && !Channel->MatcapName.empty())
        {
            Document.Appearance.BodyMatcaps[BodyKey] = Channel->MatcapName;
        }
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                              LIVE REBUILD & COMMANDS
//------------------------------------------------------------------------------------------------------------------------

bool RebuildModularComponentDocument(
    SketcherDocument& Document,
    std::string&      OutDiagnostic)
{
    OutDiagnostic.clear();
    if (!Document.ModularComponent.ActiveCondition)
    {
        OutDiagnostic = "Document does not have an active ModularComponent specification";
        return false;
    }

    const std::string& GeneratorKey = Document.ModularComponent.GeneratorKey;
    if (ModularGeneratorCallback Callback = FindModularGeneratorCallback(GeneratorKey))
    {
        if (!Callback(Document, OutDiagnostic))
        {
            return false;
        }
        SynchronizeModularFallbackMatcaps(Document);
        return true;
    }

    return ApplyCustomFeatureParameterControls(Document, OutDiagnostic);
}

SketcherCommandOutcome EnableModularComponentOnDocument(
    SketcherDocument&  Document,
    const std::string& ComponentTitle,
    const std::string& CategoryLabel)
{
    const auto StartPoint = std::chrono::steady_clock::now();
    SketcherCommandOutcome Outcome {};
    Outcome.Label = "Enable modular component";

    SketcherHistoryEntry Before = CaptureHistoryEntry(Document, Outcome.Label, true);

    ModularComponentSpecification& Spec = Document.ModularComponent;
    Spec.ActiveCondition = true;
    if (Spec.ComponentTitle.empty())
    {
        Spec.ComponentTitle = ComponentTitle.empty() ? Document.Title : ComponentTitle;
    }
    if (Spec.ComponentIdentifier.empty())
    {
        std::string CleanId;
        for (char Ch : Spec.ComponentTitle)
        {
            if ((Ch >= 'A' && Ch <= 'Z') || (Ch >= 'a' && Ch <= 'z') || (Ch >= '0' && Ch <= '9'))
            {
                CleanId.push_back(Ch);
            }
        }
        Spec.ComponentIdentifier = CleanId.empty() ? std::string("CustomModularComponent") : CleanId;
    }
    if (!CategoryLabel.empty())
    {
        Spec.CategoryLabel = CategoryLabel;
    }
    if (Spec.GeneratorKey.empty())
    {
        Spec.GeneratorKey = "CustomFeatureParameters";
    }

    // Seed controls from existing user-created FeatureParameters if none are defined yet
    if (Spec.Controls.empty())
    {
        for (const GeometrySpace::Parametric::FeatureParameter& Param : Document.Tree.Parameters)
        {
            if (!SketcherUserVariableCondition(Param))
            {
                continue;
            }
            ModularControlDefinition Ctrl {};
            Ctrl.Name               = Param.Name;
            Ctrl.Caption            = Param.Name;
            Ctrl.GroupCaption       = "Dimensions";
            Ctrl.UnitSuffix         = "m";
            Ctrl.Category           = ModularControlCategory::Scalar;
            Ctrl.ScalarReading      = Param.Value;
            Ctrl.DefaultScalar      = Param.Value;
            Ctrl.MinimumLimit       = Param.Low;
            Ctrl.MaximumLimit       = Param.High;
            Ctrl.StepIncrement      = 0.01;
            Ctrl.BoundParameterName = Param.Name;
            Ctrl.Description        = Param.Description;
            Spec.Controls.push_back(std::move(Ctrl));
        }
    }

    // Seed a primary colour channel if none are defined yet
    if (Spec.ColourChannels.empty())
    {
        ModularColourChannel Primary {};
        Primary.ChannelName  = "PrimaryFinish";
        Primary.Caption      = "Primary Finish";
        Primary.DefaultSrgb  = { 0.32f, 0.36f, 0.42f };
        Primary.CurrentSrgb  = Primary.DefaultSrgb;
        Primary.Metallic     = 0.45f;
        Primary.Roughness    = 0.36f;
        Primary.MatcapName   = "GunmetalAnodized";
        Spec.ColourChannels.push_back(Primary);
        for (const SketcherBodyFigures& Body : Document.Summary.Bodies)
        {
            if (!Spec.BodyChannelAssignments.contains(Body.Key))
            {
                Spec.BodyChannelAssignments[Body.Key] = Primary.ChannelName;
            }
        }
    }

    SynchronizeModularFallbackMatcaps(Document);
    Document.UndoEntries.push_back(std::move(Before));
    Document.RedoEntries.clear();
    Outcome.AcceptedCondition = true;
    Outcome.Milliseconds      = MeasureElapsedMilliseconds(StartPoint);
    return Outcome;
}

SketcherCommandOutcome ApplyModularControlScalar(
    SketcherDocument&  Document,
    const std::string& ControlName,
    double             Reading)
{
    const auto StartPoint = std::chrono::steady_clock::now();
    SketcherCommandOutcome Outcome {};
    Outcome.Label = "Modular · " + ControlName;

    if (!Document.ModularComponent.ActiveCondition)
    {
        Outcome.Refusal = "Document is not a modular component";
        return Outcome;
    }

    SketcherHistoryEntry Before = CaptureHistoryEntry(Document, Outcome.Label, false);
    if (!AssignControlScalar(Document.ModularComponent, ControlName, Reading))
    {
        Outcome.Refusal = "Unknown modular control: " + ControlName;
        return Outcome;
    }

    std::string Diagnostic {};
    if (!RebuildModularComponentDocument(Document, Diagnostic))
    {
        Document.Tree             = std::move(Before.Tree);
        Document.Captions         = std::move(Before.Captions);
        Document.Appearance       = std::move(Before.Appearance);
        Document.ModularComponent = std::move(Before.ModularComponent);
        RegenerateSketcherDocument(Document, false);
        Outcome.Refusal      = Diagnostic;
        Outcome.Milliseconds = MeasureElapsedMilliseconds(StartPoint);
        return Outcome;
    }

    Document.UndoEntries.push_back(std::move(Before));
    Document.RedoEntries.clear();
    Outcome.AcceptedCondition = true;
    Outcome.Milliseconds      = MeasureElapsedMilliseconds(StartPoint);
    return Outcome;
}

SketcherCommandOutcome ApplyModularControlInteger(
    SketcherDocument&  Document,
    const std::string& ControlName,
    int32_t            Reading)
{
    const auto StartPoint = std::chrono::steady_clock::now();
    SketcherCommandOutcome Outcome {};
    Outcome.Label = "Modular · " + ControlName;

    if (!Document.ModularComponent.ActiveCondition)
    {
        Outcome.Refusal = "Document is not a modular component";
        return Outcome;
    }

    SketcherHistoryEntry Before = CaptureHistoryEntry(Document, Outcome.Label, false);
    if (!AssignControlInteger(Document.ModularComponent, ControlName, Reading))
    {
        Outcome.Refusal = "Unknown modular control: " + ControlName;
        return Outcome;
    }

    std::string Diagnostic {};
    if (!RebuildModularComponentDocument(Document, Diagnostic))
    {
        Document.Tree             = std::move(Before.Tree);
        Document.Captions         = std::move(Before.Captions);
        Document.Appearance       = std::move(Before.Appearance);
        Document.ModularComponent = std::move(Before.ModularComponent);
        RegenerateSketcherDocument(Document, false);
        Outcome.Refusal      = Diagnostic;
        Outcome.Milliseconds = MeasureElapsedMilliseconds(StartPoint);
        return Outcome;
    }

    Document.UndoEntries.push_back(std::move(Before));
    Document.RedoEntries.clear();
    Outcome.AcceptedCondition = true;
    Outcome.Milliseconds      = MeasureElapsedMilliseconds(StartPoint);
    return Outcome;
}

SketcherCommandOutcome ApplyModularControlToggle(
    SketcherDocument&  Document,
    const std::string& ControlName,
    bool               Enabled)
{
    const auto StartPoint = std::chrono::steady_clock::now();
    SketcherCommandOutcome Outcome {};
    Outcome.Label = "Modular · " + ControlName;

    if (!Document.ModularComponent.ActiveCondition)
    {
        Outcome.Refusal = "Document is not a modular component";
        return Outcome;
    }

    SketcherHistoryEntry Before = CaptureHistoryEntry(Document, Outcome.Label, false);
    if (!AssignControlToggle(Document.ModularComponent, ControlName, Enabled))
    {
        Outcome.Refusal = "Unknown modular toggle: " + ControlName;
        return Outcome;
    }

    std::string Diagnostic {};
    if (!RebuildModularComponentDocument(Document, Diagnostic))
    {
        Document.Tree             = std::move(Before.Tree);
        Document.Captions         = std::move(Before.Captions);
        Document.Appearance       = std::move(Before.Appearance);
        Document.ModularComponent = std::move(Before.ModularComponent);
        RegenerateSketcherDocument(Document, false);
        Outcome.Refusal      = Diagnostic;
        Outcome.Milliseconds = MeasureElapsedMilliseconds(StartPoint);
        return Outcome;
    }

    Document.UndoEntries.push_back(std::move(Before));
    Document.RedoEntries.clear();
    Outcome.AcceptedCondition = true;
    Outcome.Milliseconds      = MeasureElapsedMilliseconds(StartPoint);
    return Outcome;
}

SketcherCommandOutcome ApplyModularControlChoice(
    SketcherDocument&  Document,
    const std::string& ControlName,
    int32_t            ChoiceIndex)
{
    const auto StartPoint = std::chrono::steady_clock::now();
    SketcherCommandOutcome Outcome {};
    Outcome.Label = "Modular · " + ControlName;

    if (!Document.ModularComponent.ActiveCondition)
    {
        Outcome.Refusal = "Document is not a modular component";
        return Outcome;
    }

    SketcherHistoryEntry Before = CaptureHistoryEntry(Document, Outcome.Label, false);
    if (!AssignControlChoice(Document.ModularComponent, ControlName, ChoiceIndex))
    {
        Outcome.Refusal = "Unknown modular choice: " + ControlName;
        return Outcome;
    }

    std::string Diagnostic {};
    if (!RebuildModularComponentDocument(Document, Diagnostic))
    {
        Document.Tree             = std::move(Before.Tree);
        Document.Captions         = std::move(Before.Captions);
        Document.Appearance       = std::move(Before.Appearance);
        Document.ModularComponent = std::move(Before.ModularComponent);
        RegenerateSketcherDocument(Document, false);
        Outcome.Refusal      = Diagnostic;
        Outcome.Milliseconds = MeasureElapsedMilliseconds(StartPoint);
        return Outcome;
    }

    Document.UndoEntries.push_back(std::move(Before));
    Document.RedoEntries.clear();
    Outcome.AcceptedCondition = true;
    Outcome.Milliseconds      = MeasureElapsedMilliseconds(StartPoint);
    return Outcome;
}

SketcherCommandOutcome ApplyModularColourChannel(
    SketcherDocument&           Document,
    const std::string&          ChannelName,
    const std::array<float, 3>& Srgb,
    float                       Metallic,
    float                       Roughness,
    float                       EmissiveStrength)
{
    const auto StartPoint = std::chrono::steady_clock::now();
    SketcherCommandOutcome Outcome {};
    Outcome.Label = "Colour channel · " + ChannelName;

    ModularColourChannel* Channel = FindModularColourChannelMutable(Document.ModularComponent, ChannelName);
    if (Channel == nullptr)
    {
        Outcome.Refusal = "Unknown colour channel: " + ChannelName;
        return Outcome;
    }

    SketcherHistoryEntry Before = CaptureHistoryEntry(Document, Outcome.Label, true);
    Channel->CurrentSrgb[0]     = std::clamp(Srgb[0], 0.0f, 1.0f);
    Channel->CurrentSrgb[1]     = std::clamp(Srgb[1], 0.0f, 1.0f);
    Channel->CurrentSrgb[2]     = std::clamp(Srgb[2], 0.0f, 1.0f);
    Channel->Metallic           = std::clamp(Metallic, 0.0f, 1.0f);
    Channel->Roughness          = std::clamp(Roughness, 0.02f, 1.0f);
    Channel->EmissiveStrength   = std::clamp(EmissiveStrength, 0.0f, 20.0f);

    Document.UndoEntries.push_back(std::move(Before));
    Document.RedoEntries.clear();
    Outcome.AcceptedCondition = true;
    Outcome.Milliseconds      = MeasureElapsedMilliseconds(StartPoint);
    return Outcome;
}

SketcherCommandOutcome AssignModularChannelToSelection(
    SketcherDocument&  Document,
    const std::string& ChannelName)
{
    const auto StartPoint = std::chrono::steady_clock::now();
    SketcherCommandOutcome Outcome {};
    Outcome.Label = "Assign channel · " + ChannelName;

    if (!Document.ModularComponent.ActiveCondition)
    {
        Outcome.Refusal = "Enable modular component first";
        return Outcome;
    }
    if (FindModularColourChannel(Document.ModularComponent, ChannelName) == nullptr)
    {
        Outcome.Refusal = "Unknown colour channel: " + ChannelName;
        return Outcome;
    }

    SketcherHistoryEntry Before = CaptureHistoryEntry(Document, Outcome.Label, true);
    if (!Document.Selection.Faces.empty())
    {
        for (const std::string& FaceName : Document.Selection.Faces)
        {
            Document.ModularComponent.FaceChannelAssignments[FaceName] = ChannelName;
        }
    }
    else if (!Document.Selection.Bodies.empty())
    {
        for (const std::string& BodyKey : Document.Selection.Bodies)
        {
            Document.ModularComponent.BodyChannelAssignments[BodyKey] = ChannelName;
        }
    }
    else if (!Document.Summary.Bodies.empty())
    {
        for (const SketcherBodyFigures& Body : Document.Summary.Bodies)
        {
            Document.ModularComponent.BodyChannelAssignments[Body.Key] = ChannelName;
        }
    }
    else
    {
        Outcome.Refusal = "No body or face available for channel assignment";
        return Outcome;
    }

    SynchronizeModularFallbackMatcaps(Document);
    Document.UndoEntries.push_back(std::move(Before));
    Document.RedoEntries.clear();
    Outcome.AcceptedCondition = true;
    Outcome.Milliseconds      = MeasureElapsedMilliseconds(StartPoint);
    return Outcome;
}

SketcherCommandOutcome AddModularControlToDocument(
    SketcherDocument&               Document,
    const ModularControlDefinition& Control)
{
    const auto StartPoint = std::chrono::steady_clock::now();
    SketcherCommandOutcome Outcome {};
    Outcome.Label = "Add modular control · " + Control.Name;

    if (Control.Name.empty())
    {
        Outcome.Refusal = "Control name must not be empty";
        return Outcome;
    }
    if (FindModularControl(Document.ModularComponent, Control.Name) != nullptr)
    {
        Outcome.Refusal = "Control already exists: " + Control.Name;
        return Outcome;
    }

    SketcherHistoryEntry Before = CaptureHistoryEntry(Document, Outcome.Label, true);
    if (!Document.ModularComponent.ActiveCondition)
    {
        Document.ModularComponent.ActiveCondition = true;
        if (Document.ModularComponent.ComponentTitle.empty())
        {
            Document.ModularComponent.ComponentTitle = Document.Title;
        }
    }
    ModularControlDefinition Entry = Control;
    if (Entry.Caption.empty())
    {
        Entry.Caption = Entry.Name;
    }
    if (Entry.GroupCaption.empty())
    {
        Entry.GroupCaption = "Parameters";
    }
    if (Entry.MaximumLimit < Entry.MinimumLimit)
    {
        std::swap(Entry.MinimumLimit, Entry.MaximumLimit);
    }
    Entry.ScalarReading = std::clamp(Entry.ScalarReading, Entry.MinimumLimit, Entry.MaximumLimit);
    Entry.DefaultScalar = std::clamp(Entry.DefaultScalar, Entry.MinimumLimit, Entry.MaximumLimit);
    Document.ModularComponent.Controls.push_back(std::move(Entry));

    Document.UndoEntries.push_back(std::move(Before));
    Document.RedoEntries.clear();
    Outcome.AcceptedCondition = true;
    Outcome.Milliseconds      = MeasureElapsedMilliseconds(StartPoint);
    return Outcome;
}

SketcherCommandOutcome RemoveModularControlFromDocument(
    SketcherDocument&  Document,
    const std::string& ControlName)
{
    const auto StartPoint = std::chrono::steady_clock::now();
    SketcherCommandOutcome Outcome {};
    Outcome.Label = "Remove modular control · " + ControlName;

    auto& Controls = Document.ModularComponent.Controls;
    const auto Found = std::find_if(
        Controls.begin(),
        Controls.end(),
        [&](const ModularControlDefinition& Entry) { return Entry.Name == ControlName; });
    if (Found == Controls.end())
    {
        Outcome.Refusal = "Control not found: " + ControlName;
        return Outcome;
    }

    SketcherHistoryEntry Before = CaptureHistoryEntry(Document, Outcome.Label, true);
    Controls.erase(Found);
    for (ModularControlDefinition& Other : Controls)
    {
        if (Other.VisibilityControl == ControlName)
        {
            Other.VisibilityControl.clear();
        }
    }
    for (ModularColourChannel& Channel : Document.ModularComponent.ColourChannels)
    {
        if (Channel.VisibilityControl == ControlName)
        {
            Channel.VisibilityControl.clear();
        }
    }

    Document.UndoEntries.push_back(std::move(Before));
    Document.RedoEntries.clear();
    Outcome.AcceptedCondition = true;
    Outcome.Milliseconds      = MeasureElapsedMilliseconds(StartPoint);
    return Outcome;
}

SketcherCommandOutcome AddModularColourChannelToDocument(
    SketcherDocument&           Document,
    const ModularColourChannel& Channel)
{
    const auto StartPoint = std::chrono::steady_clock::now();
    SketcherCommandOutcome Outcome {};
    Outcome.Label = "Add colour channel · " + Channel.ChannelName;

    if (Channel.ChannelName.empty())
    {
        Outcome.Refusal = "Colour channel name must not be empty";
        return Outcome;
    }
    if (FindModularColourChannel(Document.ModularComponent, Channel.ChannelName) != nullptr)
    {
        Outcome.Refusal = "Colour channel already exists: " + Channel.ChannelName;
        return Outcome;
    }

    SketcherHistoryEntry Before = CaptureHistoryEntry(Document, Outcome.Label, true);
    if (!Document.ModularComponent.ActiveCondition)
    {
        Document.ModularComponent.ActiveCondition = true;
        if (Document.ModularComponent.ComponentTitle.empty())
        {
            Document.ModularComponent.ComponentTitle = Document.Title;
        }
    }
    ModularColourChannel Entry = Channel;
    if (Entry.Caption.empty())
    {
        Entry.Caption = Entry.ChannelName;
    }
    Document.ModularComponent.ColourChannels.push_back(std::move(Entry));

    Document.UndoEntries.push_back(std::move(Before));
    Document.RedoEntries.clear();
    Outcome.AcceptedCondition = true;
    Outcome.Milliseconds      = MeasureElapsedMilliseconds(StartPoint);
    return Outcome;
}

SketcherCommandOutcome RemoveModularColourChannelFromDocument(
    SketcherDocument&  Document,
    const std::string& ChannelName)
{
    const auto StartPoint = std::chrono::steady_clock::now();
    SketcherCommandOutcome Outcome {};
    Outcome.Label = "Remove colour channel · " + ChannelName;

    auto& Channels = Document.ModularComponent.ColourChannels;
    const auto Found = std::find_if(
        Channels.begin(),
        Channels.end(),
        [&](const ModularColourChannel& Entry) { return Entry.ChannelName == ChannelName; });
    if (Found == Channels.end())
    {
        Outcome.Refusal = "Colour channel not found: " + ChannelName;
        return Outcome;
    }

    SketcherHistoryEntry Before = CaptureHistoryEntry(Document, Outcome.Label, true);
    Channels.erase(Found);
    for (auto It = Document.ModularComponent.BodyChannelAssignments.begin();
         It != Document.ModularComponent.BodyChannelAssignments.end();)
    {
        It = (It->second == ChannelName)
                 ? Document.ModularComponent.BodyChannelAssignments.erase(It)
                 : std::next(It);
    }
    for (auto It = Document.ModularComponent.FaceChannelAssignments.begin();
         It != Document.ModularComponent.FaceChannelAssignments.end();)
    {
        It = (It->second == ChannelName)
                 ? Document.ModularComponent.FaceChannelAssignments.erase(It)
                 : std::next(It);
    }

    Document.UndoEntries.push_back(std::move(Before));
    Document.RedoEntries.clear();
    Outcome.AcceptedCondition = true;
    Outcome.Milliseconds      = MeasureElapsedMilliseconds(StartPoint);
    return Outcome;
}

SketcherCommandOutcome ResetModularComponentDefaults(SketcherDocument& Document)
{
    const auto StartPoint = std::chrono::steady_clock::now();
    SketcherCommandOutcome Outcome {};
    Outcome.Label = "Reset modular defaults";

    if (!Document.ModularComponent.ActiveCondition)
    {
        Outcome.Refusal = "Document is not a modular component";
        return Outcome;
    }

    SketcherHistoryEntry Before = CaptureHistoryEntry(Document, Outcome.Label, false);
    for (ModularControlDefinition& Control : Document.ModularComponent.Controls)
    {
        Control.ScalarReading = Control.DefaultScalar;
        Control.ToggleEnabled = Control.DefaultToggle;
    }
    for (ModularColourChannel& Channel : Document.ModularComponent.ColourChannels)
    {
        Channel.CurrentSrgb = Channel.DefaultSrgb;
    }

    std::string Diagnostic {};
    if (!RebuildModularComponentDocument(Document, Diagnostic))
    {
        Document.Tree             = std::move(Before.Tree);
        Document.Captions         = std::move(Before.Captions);
        Document.Appearance       = std::move(Before.Appearance);
        Document.ModularComponent = std::move(Before.ModularComponent);
        RegenerateSketcherDocument(Document, false);
        Outcome.Refusal      = Diagnostic;
        Outcome.Milliseconds = MeasureElapsedMilliseconds(StartPoint);
        return Outcome;
    }

    Document.UndoEntries.push_back(std::move(Before));
    Document.RedoEntries.clear();
    Outcome.AcceptedCondition = true;
    Outcome.Milliseconds      = MeasureElapsedMilliseconds(StartPoint);
    return Outcome;
}

} // namespace Frontier::Workspaces::Sketcher
