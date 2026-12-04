/*============================================================================================================================================
                                                     SOLIDARCPROPLIBRARY.CPP
============================================================================================================================================*/
// 🧩 Parametric SolidArc B-rep modular prop library: 14 configurable studio, garage, and architectural .solidarc components

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcPropLibrary.h"

#include "Engine/Workspaces/ParametricSketcher/Document/SketcherScene.h"

#include <algorithm>
#include <cmath>
#include <numbers>
#include <string>
#include <utility>
#include <vector>

namespace Frontier::Workspaces::Sketcher
{

namespace
{

using namespace Frontier::GeometrySpace::Parametric;

constexpr double PiValue    = std::numbers::pi;
constexpr double TwoPiValue = 2.0 * std::numbers::pi;
constexpr double DegToRad   = std::numbers::pi / 180.0;

//------------------------------------------------------------------------------------------------------------------------
//                                           MODULAR SPEC BUILDER HELPERS
//------------------------------------------------------------------------------------------------------------------------

[[nodiscard]] ModularControlDefinition ConstructScalarControl(
    std::string Name,
    std::string Caption,
    std::string GroupCaption,
    std::string UnitSuffix,
    double      DefaultReading,
    double      MinimumLimit,
    double      MaximumLimit,
    double      StepIncrement,
    std::string VisibilityControl        = {},
    bool        VisibilityRequiredToggle = true,
    std::string Description              = {})
{
    ModularControlDefinition Ctrl {};
    Ctrl.Name                     = std::move(Name);
    Ctrl.Caption                  = std::move(Caption);
    Ctrl.GroupCaption             = std::move(GroupCaption);
    Ctrl.UnitSuffix               = std::move(UnitSuffix);
    Ctrl.Category                 = ModularControlCategory::Scalar;
    Ctrl.ScalarReading            = DefaultReading;
    Ctrl.DefaultScalar            = DefaultReading;
    Ctrl.MinimumLimit             = MinimumLimit;
    Ctrl.MaximumLimit             = MaximumLimit;
    Ctrl.StepIncrement            = StepIncrement;
    Ctrl.VisibilityControl        = std::move(VisibilityControl);
    Ctrl.VisibilityRequiredToggle = VisibilityRequiredToggle;
    Ctrl.Description              = std::move(Description);
    return Ctrl;
}

[[nodiscard]] ModularControlDefinition ConstructIntegerControl(
    std::string Name,
    std::string Caption,
    std::string GroupCaption,
    int32_t     DefaultReading,
    int32_t     MinimumLimit,
    int32_t     MaximumLimit,
    std::string VisibilityControl        = {},
    bool        VisibilityRequiredToggle = true,
    std::string Description              = {})
{
    ModularControlDefinition Ctrl {};
    Ctrl.Name                     = std::move(Name);
    Ctrl.Caption                  = std::move(Caption);
    Ctrl.GroupCaption             = std::move(GroupCaption);
    Ctrl.Category                 = ModularControlCategory::Integer;
    Ctrl.ScalarReading            = static_cast<double>(DefaultReading);
    Ctrl.DefaultScalar            = static_cast<double>(DefaultReading);
    Ctrl.MinimumLimit             = static_cast<double>(MinimumLimit);
    Ctrl.MaximumLimit             = static_cast<double>(MaximumLimit);
    Ctrl.StepIncrement            = 1.0;
    Ctrl.VisibilityControl        = std::move(VisibilityControl);
    Ctrl.VisibilityRequiredToggle = VisibilityRequiredToggle;
    Ctrl.Description              = std::move(Description);
    return Ctrl;
}

[[nodiscard]] ModularControlDefinition ConstructToggleControl(
    std::string Name,
    std::string Caption,
    std::string GroupCaption,
    bool        DefaultEnabled,
    std::string VisibilityControl        = {},
    bool        VisibilityRequiredToggle = true,
    std::string Description              = {})
{
    ModularControlDefinition Ctrl {};
    Ctrl.Name                     = std::move(Name);
    Ctrl.Caption                  = std::move(Caption);
    Ctrl.GroupCaption             = std::move(GroupCaption);
    Ctrl.Category                 = ModularControlCategory::Toggle;
    Ctrl.ToggleEnabled            = DefaultEnabled;
    Ctrl.DefaultToggle            = DefaultEnabled;
    Ctrl.VisibilityControl        = std::move(VisibilityControl);
    Ctrl.VisibilityRequiredToggle = VisibilityRequiredToggle;
    Ctrl.Description              = std::move(Description);
    return Ctrl;
}

[[nodiscard]] ModularControlDefinition ConstructChoiceControl(
    std::string              Name,
    std::string              Caption,
    std::string              GroupCaption,
    int32_t                  DefaultIndex,
    std::vector<std::string> ChoiceLabels,
    std::string              VisibilityControl        = {},
    bool                     VisibilityRequiredToggle = true,
    std::string              Description              = {})
{
    ModularControlDefinition Ctrl {};
    Ctrl.Name                     = std::move(Name);
    Ctrl.Caption                  = std::move(Caption);
    Ctrl.GroupCaption             = std::move(GroupCaption);
    Ctrl.Category                 = ModularControlCategory::Choice;
    Ctrl.ScalarReading            = static_cast<double>(DefaultIndex);
    Ctrl.DefaultScalar            = static_cast<double>(DefaultIndex);
    Ctrl.MinimumLimit             = 0.0;
    Ctrl.MaximumLimit             = static_cast<double>(std::max<std::size_t>(1u, ChoiceLabels.size()) - 1u);
    Ctrl.StepIncrement            = 1.0;
    Ctrl.ChoiceLabels             = std::move(ChoiceLabels);
    Ctrl.VisibilityControl        = std::move(VisibilityControl);
    Ctrl.VisibilityRequiredToggle = VisibilityRequiredToggle;
    Ctrl.Description              = std::move(Description);
    return Ctrl;
}

[[nodiscard]] ModularColourChannel ConstructColourChannel(
    std::string          ChannelName,
    std::string          Caption,
    std::array<float, 3> DefaultSrgb,
    float                Metallic,
    float                Roughness,
    float                EmissiveStrength,
    std::string          MatcapName,
    std::string          VisibilityControl        = {},
    bool                 VisibilityRequiredToggle = true)
{
    ModularColourChannel Ch {};
    Ch.ChannelName              = std::move(ChannelName);
    Ch.Caption                  = std::move(Caption);
    Ch.DefaultSrgb              = DefaultSrgb;
    Ch.CurrentSrgb              = DefaultSrgb;
    Ch.Metallic                 = Metallic;
    Ch.Roughness                = Roughness;
    Ch.EmissiveStrength         = EmissiveStrength;
    Ch.MatcapName               = std::move(MatcapName);
    Ch.VisibilityControl        = std::move(VisibilityControl);
    Ch.VisibilityRequiredToggle = VisibilityRequiredToggle;
    return Ch;
}

//------------------------------------------------------------------------------------------------------------------------
//                                        ORTHONORMAL BASIS & B-REP ACCUMULATOR
//------------------------------------------------------------------------------------------------------------------------

[[nodiscard]] OrthonormalBasis ConstructBasisFromZAxis(Vector3 Origin, Vector3 AxisZ) noexcept
{
    OrthonormalBasis Basis {};
    Basis.Origin = Origin;
    Basis.ZAxis  = Normalize(AxisZ);
    const Vector3 Seed = (std::fabs(Basis.ZAxis.Z) < 0.90) ? Vector3{ 0.0, 0.0, 1.0 } : Vector3{ 1.0, 0.0, 0.0 };
    Basis.XAxis        = Normalize(Cross(Seed, Basis.ZAxis));
    Basis.YAxis        = Normalize(Cross(Basis.ZAxis, Basis.XAxis));
    return Basis;
}

[[nodiscard]] OrthonormalBasis ConstructRotatedBasis(
    Vector3 Center,
    double  YawRadians,
    double  PitchRadians,
    double  RollRadians) noexcept
{
    const auto RotateVec = [&](Vector3 V) noexcept -> Vector3
    {
        if (std::fabs(RollRadians) > 1.0e-7)
        {
            const double C = std::cos(RollRadians), S = std::sin(RollRadians);
            V = { V.X * C - V.Z * S, V.Y, V.X * S + V.Z * C };
        }
        if (std::fabs(PitchRadians) > 1.0e-7)
        {
            const double C = std::cos(PitchRadians), S = std::sin(PitchRadians);
            V = { V.X, V.Y * C - V.Z * S, V.Y * S + V.Z * C };
        }
        if (std::fabs(YawRadians) > 1.0e-7)
        {
            const double C = std::cos(YawRadians), S = std::sin(YawRadians);
            V = { V.X * C - V.Y * S, V.X * S + V.Y * C, V.Z };
        }
        return V;
    };
    OrthonormalBasis Basis {};
    Basis.Origin = Center;
    Basis.XAxis  = Normalize(RotateVec({ 1.0, 0.0, 0.0 }));
    Basis.YAxis  = Normalize(RotateVec({ 0.0, 1.0, 0.0 }));
    Basis.ZAxis  = Normalize(Cross(Basis.XAxis, Basis.YAxis));
    return Basis;
}

struct PropBuildRecorder
{
    SketcherDocument& Document;
    std::string&      Diagnostic;
    bool              HealthyCondition = true;

    bool RecordOutcome(const SketcherCommandOutcome& Outcome, const char* ContextLabel)
    {
        if (!HealthyCondition)
        {
            return false;
        }
        if (!Outcome.AcceptedCondition)
        {
            HealthyCondition = false;
            Diagnostic       = std::string(ContextLabel) + ": " + Outcome.Refusal;
            return false;
        }
        return true;
    }

    [[nodiscard]] std::string LatestStepLabel() const
    {
        return Document.Tree.Steps.empty() ? std::string{} : Document.Tree.Steps.back().Label;
    }

    [[nodiscard]] std::string LatestBodyKey() const
    {
        return Document.Summary.Bodies.empty() ? std::string{} : Document.Summary.Bodies.back().Key;
    }

    [[nodiscard]] FeatureCombination ResolveNewOrSeparate() const noexcept
    {
        return Document.Summary.Bodies.empty() ? FeatureCombination::New : FeatureCombination::Separate;
    }

    void AssignBodyMetadata(
        const std::string& BodyKey,
        const std::string& CaptionText,
        const std::string& ChannelName)
    {
        if (!HealthyCondition || BodyKey.empty())
        {
            return;
        }
        Document.Captions[BodyKey] = CaptionText;
        for (SketcherBodyFigures& BodyEntry : Document.Summary.Bodies)
        {
            if (BodyEntry.Key == BodyKey)
            {
                BodyEntry.Caption = CaptionText;
            }
        }
        if (!ChannelName.empty())
        {
            Document.ModularComponent.BodyChannelAssignments[BodyKey] = ChannelName;
            if (const ModularColourChannel* Ch = FindModularColourChannel(Document.ModularComponent, ChannelName))
            {
                if (!Ch->MatcapName.empty())
                {
                    Document.Appearance.BodyMatcaps[BodyKey] = Ch->MatcapName;
                }
            }
        }
    }

    std::string ExtrudeBox(
        Vector3            Center,
        Vector3            Size,
        const std::string& Caption,
        const std::string& ChannelName,
        double             CornerRadius = 0.0,
        double             YawRad       = 0.0,
        double             PitchRad     = 0.0,
        double             RollRad      = 0.0)
    {
        if (!HealthyCondition || Size.X <= 1.0e-4 || Size.Y <= 1.0e-4 || Size.Z <= 1.0e-4)
        {
            return {};
        }
        OrthonormalBasis Plane = ConstructRotatedBasis(Center, YawRad, PitchRad, RollRad);
        Plane.Origin           = Center - Plane.ZAxis * (0.5 * Size.Z);

        SketcherDrawingRequest SketchReq {};
        SketchReq.Kind            = SketcherDrawingCategory::Rectangle;
        SketchReq.PlaneCondition  = true;
        SketchReq.Plane           = Plane;
        SketchReq.CentreCondition = true;
        SketchReq.FillCondition   = true;
        SketchReq.Points          = { { 0.0, 0.0 }, { 0.5 * Size.X, 0.5 * Size.Y } };
        if (!RecordOutcome(DrawSketcherSketch(Document, SketchReq), Caption.c_str()))
        {
            return {};
        }
        const std::string SketchLabel = LatestStepLabel();
        const double SafeRadius       = std::min({ CornerRadius, 0.42 * Size.X, 0.42 * Size.Y });
        if (SafeRadius > 1.0e-4)
        {
            SketcherCornerRequest CornerReq {};
            CornerReq.Sketches = { SketchLabel };
            CornerReq.Size     = SafeRadius;
            CornerReq.Shape    = SketchCornerShape::Fillet;
            if (!RecordOutcome(CutSketcherSketchCorners(Document, CornerReq), Caption.c_str()))
            {
                return {};
            }
        }
        if (!RecordOutcome(
                ExtrudeSketcherSketch(Document, SketchLabel, Size.Z, ResolveNewOrSeparate(), {}, 0.0, false),
                Caption.c_str()))
        {
            return {};
        }
        const std::string BodyKey = LatestBodyKey();
        AssignBodyMetadata(BodyKey, Caption, ChannelName);
        return BodyKey;
    }

    std::string ExtrudeCylinderBetween(
        Vector3            StartPoint,
        Vector3            EndPoint,
        double             Radius,
        const std::string& Caption,
        const std::string& ChannelName)
    {
        if (!HealthyCondition || Radius <= 1.0e-4)
        {
            return {};
        }
        const Vector3 Delta    = EndPoint - StartPoint;
        const double  SegmentL = Length(Delta);
        if (SegmentL <= 1.0e-4)
        {
            return {};
        }
        const OrthonormalBasis Plane = ConstructBasisFromZAxis(StartPoint, Delta);

        SketcherDrawingRequest SketchReq {};
        SketchReq.Kind            = SketcherDrawingCategory::Circle;
        SketchReq.PlaneCondition  = true;
        SketchReq.Plane           = Plane;
        SketchReq.CentreCondition = true;
        SketchReq.FillCondition   = true;
        SketchReq.Points          = { { 0.0, 0.0 }, { Radius, 0.0 } };
        if (!RecordOutcome(DrawSketcherSketch(Document, SketchReq), Caption.c_str()))
        {
            return {};
        }
        const std::string SketchLabel = LatestStepLabel();
        if (!RecordOutcome(
                ExtrudeSketcherSketch(Document, SketchLabel, SegmentL, ResolveNewOrSeparate(), {}, 0.0, false),
                Caption.c_str()))
        {
            return {};
        }
        const std::string BodyKey = LatestBodyKey();
        AssignBodyMetadata(BodyKey, Caption, ChannelName);
        return BodyKey;
    }

    std::string ExtrudeHollowTubeBetween(
        Vector3            StartPoint,
        Vector3            EndPoint,
        double             OuterRadius,
        double             InnerRadius,
        const std::string& Caption,
        const std::string& ChannelName)
    {
        if (!HealthyCondition || OuterRadius <= InnerRadius + 1.0e-4 || InnerRadius <= 1.0e-4)
        {
            return ExtrudeCylinderBetween(StartPoint, EndPoint, OuterRadius, Caption, ChannelName);
        }
        const Vector3 Delta    = EndPoint - StartPoint;
        const double  SegmentL = Length(Delta);
        if (SegmentL <= 1.0e-4)
        {
            return {};
        }
        const OrthonormalBasis Plane = ConstructBasisFromZAxis(StartPoint, Delta);

        SketcherConstructRequest TubeReq {};
        TubeReq.Kind           = SketcherConstructCategory::Tube;
        TubeReq.Combination    = ResolveNewOrSeparate();
        TubeReq.PlaneCondition = true;
        TubeReq.Plane          = Plane;
        TubeReq.Radius         = OuterRadius;
        TubeReq.Inner          = InnerRadius;
        TubeReq.Height         = SegmentL;
        if (!RecordOutcome(ConstructSketcherPrimitive(Document, TubeReq), Caption.c_str()))
        {
            return {};
        }
        const std::string BodyKey = LatestBodyKey();
        AssignBodyMetadata(BodyKey, Caption, ChannelName);
        return BodyKey;
    }

    std::string ConstructSphereSolid(
        Vector3            Center,
        double             Radius,
        const std::string& Caption,
        const std::string& ChannelName)
    {
        if (!HealthyCondition || Radius <= 1.0e-4)
        {
            return {};
        }
        SketcherConstructRequest Req {};
        Req.Kind        = SketcherConstructCategory::Sphere;
        Req.Combination = ResolveNewOrSeparate();
        Req.Position    = Center;
        Req.Radius      = Radius;
        if (!RecordOutcome(ConstructSketcherPrimitive(Document, Req), Caption.c_str()))
        {
            return {};
        }
        const std::string BodyKey = LatestBodyKey();
        AssignBodyMetadata(BodyKey, Caption, ChannelName);
        return BodyKey;
    }

    std::string ConstructTorusSolid(
        Vector3            Center,
        double             MajorRadius,
        double             MinorRadius,
        const std::string& Caption,
        const std::string& ChannelName)
    {
        if (!HealthyCondition || MajorRadius <= MinorRadius + 1.0e-4 || MinorRadius <= 1.0e-4)
        {
            return {};
        }
        SketcherConstructRequest Req {};
        Req.Kind        = SketcherConstructCategory::Torus;
        Req.Combination = ResolveNewOrSeparate();
        Req.Position    = Center;
        Req.Major       = MajorRadius;
        Req.Minor       = MinorRadius;
        if (!RecordOutcome(ConstructSketcherPrimitive(Document, Req), Caption.c_str()))
        {
            return {};
        }
        const std::string BodyKey = LatestBodyKey();
        AssignBodyMetadata(BodyKey, Caption, ChannelName);
        return BodyKey;
    }

    std::string ConstructConeSolid(
        Vector3            BaseCenter,
        double             BaseRadius,
        double             Height,
        const std::string& Caption,
        const std::string& ChannelName)
    {
        if (!HealthyCondition || BaseRadius <= 1.0e-4 || std::fabs(Height) <= 1.0e-4)
        {
            return {};
        }
        SketcherConstructRequest Req {};
        Req.Kind        = SketcherConstructCategory::Cone;
        Req.Combination = ResolveNewOrSeparate();
        Req.Position    = BaseCenter;
        Req.Radius      = BaseRadius;
        Req.Height      = Height;
        if (!RecordOutcome(ConstructSketcherPrimitive(Document, Req), Caption.c_str()))
        {
            return {};
        }
        const std::string BodyKey = LatestBodyKey();
        AssignBodyMetadata(BodyKey, Caption, ChannelName);
        return BodyKey;
    }
};

void ResetDocumentGeometryPreservingModularSpec(SketcherDocument& Document)
{
    ModularComponentSpecification PreservedSpec = Document.ModularComponent;
    PreservedSpec.BodyChannelAssignments.clear();
    PreservedSpec.FaceChannelAssignments.clear();

    const std::string Title = PreservedSpec.ComponentTitle.empty() ? Document.Title : PreservedSpec.ComponentTitle;
    SketcherDocument Fresh  = CreateSketcherDocument(Title);
    Fresh.ModularComponent  = std::move(PreservedSpec);
    Document                = std::move(Fresh);
}

//------------------------------------------------------------------------------------------------------------------------
//                                      1. MODULAR INDUSTRIAL STAIRCASE GENERATOR
//------------------------------------------------------------------------------------------------------------------------

bool BuildModularStaircase(SketcherDocument& Document, std::string& OutDiagnostic)
{
    ResetDocumentGeometryPreservingModularSpec(Document);
    const ModularComponentSpecification& Spec = Document.ModularComponent;

    const double  StepLength          = QueryControlScalar(Spec, "StepLength", 0.33);
    const double  StepWidth           = QueryControlScalar(Spec, "StepWidth", 1.28);
    const double  StepThickness       = QueryControlScalar(Spec, "StepThickness", 0.056);
    const double  StepRise            = QueryControlScalar(Spec, "StepRise", 0.215);
    const int32_t StepCount           = std::clamp(QueryControlInteger(Spec, "StepCount", 15), 2, 28);
    const bool    SafetyNosingEnabled = QueryControlToggle(Spec, "SafetyNosingEnabled", true);
    const double  NosingDepth         = QueryControlScalar(Spec, "NosingDepth", 0.032);
    const bool    StringersEnabled    = QueryControlToggle(Spec, "StringersEnabled", true);
    const double  StringerWidth       = QueryControlScalar(Spec, "StringerWidth", 0.068);
    const double  StringerDepth       = QueryControlScalar(Spec, "StringerDepth", 0.22);
    const bool    RailingEnabled      = QueryControlToggle(Spec, "RailingEnabled", true);
    const double  RailingHeight       = QueryControlScalar(Spec, "RailingHeight", 1.02);
    const double  HandrailRadius      = QueryControlScalar(Spec, "HandrailRadius", 0.024);
    const double  PostRadius          = QueryControlScalar(Spec, "PostRadius", 0.018);
    const bool    MidRailEnabled      = QueryControlToggle(Spec, "MidRailEnabled", true);
    const int32_t RailingSide         = QueryControlChoice(Spec, "RailingSide", 0); // 0=Both, 1=Left(-X), 2=Right(+X)
    const int32_t PostSpacingSteps    = std::clamp(QueryControlInteger(Spec, "PostSpacingSteps", 3), 1, 8);

    const double TotalRun   = static_cast<double>(StepCount) * StepLength;
    const double TotalRise  = static_cast<double>(StepCount) * StepRise;
    const double SlopeAngle = std::atan2(TotalRise, TotalRun);
    const double HalfW      = 0.5 * StepWidth;

    PropBuildRecorder Rec { Document, OutDiagnostic };

    // 1. Steps (ascending along +Y from Y=0 to Y=TotalRun, Z=StepRise to Z=TotalRise)
    for (int32_t StepIdx = 0; StepIdx < StepCount; ++StepIdx)
    {
        const double TreadTopZ = static_cast<double>(StepIdx + 1) * StepRise;
        const double TreadCenterY = (static_cast<double>(StepIdx) + 0.5) * StepLength;
        const double TreadCenterZ = TreadTopZ - 0.5 * StepThickness;

        Rec.ExtrudeBox(
            { 0.0, TreadCenterY, TreadCenterZ },
            { StepWidth, StepLength * 0.98, StepThickness },
            "StepTread_" + std::to_string(StepIdx + 1),
            "TreadFinish",
            0.004);

        if (SafetyNosingEnabled)
        {
            const double NosingH = std::min(StepThickness * 0.42, 0.020);
            const double NosingY = static_cast<double>(StepIdx) * StepLength + 0.5 * NosingDepth;
            Rec.ExtrudeBox(
                { 0.0, NosingY, TreadTopZ + 0.5 * NosingH * 0.45 },
                { StepWidth - 0.03, NosingDepth, NosingH },
                "StepNosing_" + std::to_string(StepIdx + 1),
                "NosingFinish",
                0.002);
        }
    }

    // 2. Structural side stringers + floor anchor plates
    if (StringersEnabled)
    {
        const double StringerLen = std::hypot(TotalRun, TotalRise);
        for (const double SideSign : { -1.0, 1.0 })
        {
            const double Sx = SideSign * (HalfW + 0.5 * StringerWidth);
            Rec.ExtrudeBox(
                { Sx, 0.5 * TotalRun, 0.5 * TotalRise - 0.04 },
                { StringerWidth, StringerLen, StringerDepth },
                SideSign < 0.0 ? "LeftStringerBeam" : "RightStringerBeam",
                "StringerFinish",
                0.004,
                0.0,
                SlopeAngle,
                0.0);

            // Base anchor plate resting flush on Z = 0
            Rec.ExtrudeBox(
                { Sx, 0.08, 0.020 },
                { StringerWidth + 0.10, 0.24, 0.040 },
                SideSign < 0.0 ? "LeftAnchorFoot" : "RightAnchorFoot",
                "NosingFinish",
                0.006);
        }
    }

    // 3. Conditional Railing System (only authored when RailingEnabled == true!)
    if (RailingEnabled)
    {
        const double RailOffsetX = HalfW + (StringersEnabled ? (0.5 * StringerWidth) : -0.04);
        const auto BuildSideRailing = [&](double SideSign, const char* Prefix)
        {
            const double Rx = SideSign * RailOffsetX;
            const Vector3 TopRailStart { Rx, 0.05, RailingHeight };
            const Vector3 TopRailEnd   { Rx, TotalRun, TotalRise + RailingHeight };
            Rec.ExtrudeCylinderBetween(TopRailStart, TopRailEnd, HandrailRadius, std::string(Prefix) + "Handrail", "RailingFinish");

            if (MidRailEnabled)
            {
                const double MidH = RailingHeight * 0.52;
                Rec.ExtrudeCylinderBetween(
                    { Rx, 0.05, MidH },
                    { Rx, TotalRun, TotalRise + MidH },
                    HandrailRadius * 0.72,
                    std::string(Prefix) + "MidRail",
                    "RailingFinish");
            }

            // Upright stanchion posts spaced every PostSpacingSteps plus guaranteed bottom & top posts
            int32_t PostOrdinal = 0;
            for (int32_t StepIdx = 0; StepIdx <= StepCount; StepIdx += PostSpacingSteps)
            {
                const double U      = static_cast<double>(StepIdx) / static_cast<double>(StepCount);
                const double Py     = 0.05 + U * (TotalRun - 0.05);
                const double BaseZ  = U * TotalRise;
                const double TopZ   = BaseZ + RailingHeight;
                Rec.ExtrudeCylinderBetween(
                    { Rx, Py, BaseZ },
                    { Rx, Py, TopZ },
                    PostRadius,
                    std::string(Prefix) + "Post_" + std::to_string(++PostOrdinal),
                    "RailingFinish");
            }
            if ((StepCount % PostSpacingSteps) != 0)
            {
                Rec.ExtrudeCylinderBetween(
                    { Rx, TotalRun, TotalRise },
                    { Rx, TotalRun, TotalRise + RailingHeight },
                    PostRadius,
                    std::string(Prefix) + "PostTop",
                    "RailingFinish");
            }
        };

        if (RailingSide == 0 || RailingSide == 1) BuildSideRailing(-1.0, "Left");
        if (RailingSide == 0 || RailingSide == 2) BuildSideRailing(+1.0, "Right");
    }

    return Rec.HealthyCondition && Document.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                       2. TETHER WORKSTATION & DESK GENERATOR
//------------------------------------------------------------------------------------------------------------------------

bool BuildTetherWorkstation(SketcherDocument& Document, std::string& OutDiagnostic)
{
    ResetDocumentGeometryPreservingModularSpec(Document);
    const ModularComponentSpecification& Spec = Document.ModularComponent;

    const double DeskWidth          = QueryControlScalar(Spec, "DeskWidth", 1.48);
    const double DeskDepth          = QueryControlScalar(Spec, "DeskDepth", 0.72);
    const double DeskHeight         = QueryControlScalar(Spec, "DeskHeight", 0.78);
    const bool   MonitorRigEnabled  = QueryControlToggle(Spec, "MonitorRigEnabled", true);
    const double ScreenTiltRad      = QueryControlScalar(Spec, "ScreenTiltDeg", 14.0) * DegToRad;
    const bool   FlightCasesEnabled = QueryControlToggle(Spec, "FlightCasesEnabled", true);
    const bool   CoiledCableEnabled = QueryControlToggle(Spec, "CoiledCableEnabled", true);

    PropBuildRecorder Rec { Document, OutDiagnostic };

    // Tabletop slab
    Rec.ExtrudeBox({ 0.0, 0.0, DeskHeight }, { DeskWidth, DeskDepth, 0.048 }, "WorkstationDeck", "DeskSurface", 0.014);

    // 4 twin-rod hairpin legs
    for (const double Sx : { -1.0, 1.0 })
    {
        for (const double Sy : { -1.0, 1.0 })
        {
            const double Tx = Sx * (DeskWidth * 0.44);
            const double Ty = Sy * (DeskDepth * 0.40);
            const double Fx = Sx * (DeskWidth * 0.49);
            const double Fy = Sy * (DeskDepth * 0.46);
            Rec.ExtrudeCylinderBetween({ Tx, Ty, DeskHeight - 0.02 }, { Fx, Fy, 0.01 }, 0.009, "HairpinLegOuter", "FrameMetal");
            Rec.ExtrudeCylinderBetween({ Tx - Sx * 0.04, Ty, DeskHeight - 0.02 }, { Fx, Fy, 0.01 }, 0.0085, "HairpinLegInner", "FrameMetal");
        }
    }

    // Calibration tether laptop & accessory brick
    if (MonitorRigEnabled)
    {
        Rec.ExtrudeBox({ -0.12, -0.02, DeskHeight + 0.033 }, { 0.44, 0.30, 0.018 }, "LaptopChassis", "FrameMetal", 0.008, -0.18, 0.0, 0.0);
        Rec.ExtrudeBox({ -0.14,  0.13, DeskHeight + 0.155 }, { 0.44, 0.016, 0.27 }, "LaptopLid", "FrameMetal", 0.006, -0.18, -ScreenTiltRad, 0.0);
        Rec.ExtrudeBox({ -0.135, 0.118, DeskHeight + 0.155 }, { 0.40, 0.008, 0.236 }, "TetherDisplayPanel", "MonitorScreen", 0.002, -0.18, -ScreenTiltRad, 0.0);
        Rec.ExtrudeBox({  0.36, -0.06, DeskHeight + 0.049 }, { 0.22, 0.16, 0.050 }, "ColorimeterDock", "FlightCaseBody", 0.006, 0.22, 0.0, 0.0);
    }

    if (FlightCasesEnabled)
    {
        const double Cx = DeskWidth * 0.52 + 0.28;
        const double Cy = 0.12;
        Rec.ExtrudeBox({ Cx, Cy, 0.18 }, { 0.68, 0.48, 0.36 }, "PrimaryPelicanCase", "FlightCaseBody", 0.022, 0.15, 0.0, 0.0);
        for (int R = -2; R <= 2; ++R)
        {
            Rec.ExtrudeBox({ Cx + static_cast<double>(R) * 0.11, Cy, 0.368 }, { 0.036, 0.44, 0.018 }, "CaseRib", "FrameMetal", 0.002, 0.15, 0.0, 0.0);
        }
        Rec.ExtrudeBox({ Cx - 0.44, Cy + 0.22, 0.26 }, { 0.32, 0.40, 0.52 }, "UprightPelicanCase", "FlightCaseBody", 0.018, -0.24, 0.0, 0.0);
        Rec.ExtrudeCylinderBetween({ Cx - 0.44, Cy + 0.28, 0.53 }, { Cx - 0.44, Cy + 0.16, 0.53 }, 0.012, "CaseCarryHandle", "ChromeHardware");
    }

    if (CoiledCableEnabled)
    {
        const double Cx = -DeskWidth * 0.48;
        const double Cy = -0.38;
        Rec.ConstructTorusSolid({ Cx, Cy, 0.014 }, 0.26, 0.013, "TetherCableCoil", "CableRubber");
        Rec.ExtrudeCylinderBetween({ Cx - 0.26, Cy, 0.014 }, { Cx - 1.05, Cy + 0.55, 0.014 }, 0.011, "TetherCableRunout", "CableRubber");
    }

    return Rec.HealthyCondition && Document.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                        3. FLIGHT CASE STACK GENERATOR
//------------------------------------------------------------------------------------------------------------------------

bool BuildFlightCaseStack(SketcherDocument& Document, std::string& OutDiagnostic)
{
    ResetDocumentGeometryPreservingModularSpec(Document);
    const ModularComponentSpecification& Spec = Document.ModularComponent;

    const double  CaseWidth            = QueryControlScalar(Spec, "CaseWidth", 0.68);
    const double  CaseDepth            = QueryControlScalar(Spec, "CaseDepth", 0.48);
    const double  CaseHeight           = QueryControlScalar(Spec, "CaseHeight", 0.36);
    const int32_t RibCount             = std::clamp(QueryControlInteger(Spec, "RibCount", 5), 2, 8);
    const bool    SecondaryCaseEnabled = QueryControlToggle(Spec, "SecondaryCaseEnabled", true);
    const bool    HandleExtended       = QueryControlToggle(Spec, "HandleExtended", true);
    const bool    CoiledCableEnabled   = QueryControlToggle(Spec, "CoiledCableEnabled", true);

    PropBuildRecorder Rec { Document, OutDiagnostic };

    Rec.ExtrudeBox({ 0.0, 0.0, 0.5 * CaseHeight }, { CaseWidth, CaseDepth, CaseHeight }, "MainFlightCase", "CasePolymer", 0.022, 0.14, 0.0, 0.0);
    for (int32_t R = 0; R < RibCount; ++R)
    {
        const double U = (RibCount == 1) ? 0.0 : (static_cast<double>(R) / static_cast<double>(RibCount - 1) - 0.5);
        Rec.ExtrudeBox(
            { U * (CaseWidth * 0.72), 0.0, CaseHeight + 0.009 },
            { 0.032, CaseDepth * 0.88, 0.018 },
            "CaseLidRib_" + std::to_string(R + 1),
            "LatchTrim",
            0.002,
            0.14,
            0.0,
            0.0);
    }

    if (SecondaryCaseEnabled)
    {
        const double Sx = -0.5 * CaseWidth - 0.14;
        const double Sy = 0.20;
        const double Sh = 0.52;
        Rec.ExtrudeBox({ Sx, Sy, 0.5 * Sh }, { 0.32, 0.40, Sh }, "UprightRollerCase", "CasePolymer", 0.018, -0.22, 0.0, 0.0);
        const double HandleTopZ = HandleExtended ? (Sh + 0.24) : (Sh + 0.04);
        Rec.ExtrudeCylinderBetween({ Sx, Sy - 0.08, Sh }, { Sx, Sy - 0.08, HandleTopZ }, 0.010, "TelescopingRailL", "ChromeHandle");
        Rec.ExtrudeCylinderBetween({ Sx, Sy + 0.08, Sh }, { Sx, Sy + 0.08, HandleTopZ }, 0.010, "TelescopingRailR", "ChromeHandle");
        Rec.ExtrudeCylinderBetween({ Sx, Sy - 0.09, HandleTopZ }, { Sx, Sy + 0.09, HandleTopZ }, 0.013, "TelescopingGrip", "ChromeHandle");
    }

    if (CoiledCableEnabled)
    {
        Rec.ConstructTorusSolid({ 0.44, -0.26, 0.014 }, 0.23, 0.012, "FloorPowerCoil", "CableRubber");
    }

    return Rec.HealthyCondition && Document.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                           4. STUDIO WIND FAN GENERATOR
//------------------------------------------------------------------------------------------------------------------------

bool BuildStudioWindFan(SketcherDocument& Document, std::string& OutDiagnostic)
{
    ResetDocumentGeometryPreservingModularSpec(Document);
    const ModularComponentSpecification& Spec = Document.ModularComponent;

    const double  StandHeight       = QueryControlScalar(Spec, "StandHeight", 1.28);
    const double  FanRadius         = QueryControlScalar(Spec, "FanRadius", 0.52);
    const double  ShroudDepth       = QueryControlScalar(Spec, "ShroudDepth", 0.36);
    const int32_t BladeCount        = std::clamp(QueryControlInteger(Spec, "BladeCount", 5), 3, 8);
    const double  TiltRad           = QueryControlScalar(Spec, "TiltDegrees", -4.0) * DegToRad;
    const bool    SafetyCageEnabled = QueryControlToggle(Spec, "SafetyCageEnabled", true);
    const int32_t CageRingCount     = std::clamp(QueryControlInteger(Spec, "CageRingCount", 3), 2, 5);
    const bool    CastersEnabled    = QueryControlToggle(Spec, "CastersEnabled", true);

    PropBuildRecorder Rec { Document, OutDiagnostic };

    // 4-leg spider base + casters
    Rec.ExtrudeBox({ 0.0, 0.0, 0.12 }, { 0.22, 0.22, 0.09 }, "BaseSpiderHub", "StandFrame", 0.015);
    for (int L = 0; L < 4; ++L)
    {
        const double A  = static_cast<double>(L) * (0.5 * PiValue) + 0.25 * PiValue;
        const double Ex = std::cos(A) * 0.44;
        const double Ey = std::sin(A) * 0.44;
        Rec.ExtrudeCylinderBetween({ 0.0, 0.0, 0.12 }, { Ex, Ey, 0.075 }, 0.020, "SpiderLeg_" + std::to_string(L + 1), "StandFrame");
        if (CastersEnabled)
        {
            Rec.ExtrudeCylinderBetween({ Ex, Ey, 0.075 }, { Ex, Ey, 0.005 }, 0.024, "CasterWheel_" + std::to_string(L + 1), "ControlBox");
        }
    }

    // Chrome mast & locking collar
    const double MastTopZ = std::max(0.35, StandHeight - FanRadius - 0.10);
    Rec.ExtrudeCylinderBetween({ 0.0, 0.0, 0.14 }, { 0.0, 0.0, MastTopZ }, 0.026, "ChromeMast", "ChromeGuard");
    Rec.ExtrudeCylinderBetween({ 0.0, 0.0, MastTopZ - 0.06 }, { 0.0, 0.0, MastTopZ + 0.04 }, 0.036, "MastLockCollar", "StandFrame");

    // Stirrup yoke + trunnion knobs
    const double YokeHalfW = FanRadius + 0.09;
    Rec.ExtrudeBox({ 0.0, 0.0, MastTopZ + 0.02 }, { 2.0 * YokeHalfW, 0.056, 0.040 }, "YokeCrossbar", "ShroudHousing", 0.005);
    const double ArmH = StandHeight - MastTopZ;
    for (const double Sx : { -1.0, 1.0 })
    {
        Rec.ExtrudeBox({ Sx * YokeHalfW, 0.0, MastTopZ + 0.5 * ArmH }, { 0.042, 0.056, ArmH + 0.04 }, "YokeArm", "ShroudHousing", 0.005);
        Rec.ExtrudeCylinderBetween({ Sx * (YokeHalfW - 0.02), 0.0, StandHeight }, { Sx * (YokeHalfW + 0.05), 0.0, StandHeight }, 0.038, "TrunnionKnob", "StandFrame");
    }

    // Tilted fan axis (blowing along -Y)
    const double CosT = std::cos(TiltRad);
    const double SinT = std::sin(TiltRad);
    const auto DrumPt = [&](double Lx, double Ly, double Lz) noexcept -> Vector3
    {
        return { Lx, Ly * CosT - Lz * SinT, StandHeight + Ly * SinT + Lz * CosT };
    };

    const double HalfD = 0.5 * ShroudDepth;
    Rec.ExtrudeHollowTubeBetween(
        DrumPt(0.0, +HalfD, 0.0),
        DrumPt(0.0, -HalfD, 0.0),
        FanRadius,
        FanRadius - 0.022,
        "TurbineShroud",
        "ShroudHousing");

    // Motor housing + speed control box + nose spinner
    Rec.ExtrudeCylinderBetween(DrumPt(0.0, +HalfD + 0.24, 0.0), DrumPt(0.0, -0.04, 0.0), 0.105, "RearMotorPod", "StandFrame");
    Rec.ExtrudeBox(DrumPt(0.0, +HalfD + 0.14, -0.15), { 0.14, 0.12, 0.11 }, "SpeedControlBox", "ControlBox", 0.008, 0.0, TiltRad, 0.0);
    Rec.ExtrudeCylinderBetween(DrumPt(0.0, +0.02, 0.0), DrumPt(0.0, -0.09, 0.0), 0.064, "NoseSpinner", "ChromeGuard");

    // Angled turbine blades
    for (int32_t K = 0; K < BladeCount; ++K)
    {
        const double Ang   = (static_cast<double>(K) / static_cast<double>(BladeCount)) * TwoPiValue;
        const double MidR  = 0.50 * FanRadius;
        const double SpanR = 0.76 * FanRadius;
        const Vector3 Center = DrumPt(std::cos(Ang) * MidR, 0.0, std::sin(Ang) * MidR);
        Rec.ExtrudeBox(Center, { SpanR, 0.026, 0.13 }, "TurbineBlade_" + std::to_string(K + 1), "FanBlades", 0.008, 0.0, TiltRad + 0.32, Ang);
    }

    // Concentric wire safety guard rings & cross struts
    if (SafetyCageEnabled)
    {
        for (const double YFace : { -HalfD - 0.020, +HalfD + 0.015 })
        {
            for (int32_t RingIdx = 1; RingIdx <= CageRingCount; ++RingIdx)
            {
                const double Ratio = static_cast<double>(RingIdx) / static_cast<double>(CageRingCount) * 0.94;
                const double RingR = FanRadius * Ratio;
                Rec.ExtrudeHollowTubeBetween(
                    DrumPt(0.0, YFace - 0.005, 0.0),
                    DrumPt(0.0, YFace + 0.005, 0.0),
                    RingR,
                    std::max(0.005, RingR - 0.009),
                    "SafetyCageRing",
                    "ChromeGuard");
            }
            for (int Strut = 0; Strut < 4; ++Strut)
            {
                const double Ang = static_cast<double>(Strut) * (0.25 * PiValue);
                Rec.ExtrudeCylinderBetween(
                    DrumPt(-std::cos(Ang) * FanRadius * 0.95, YFace, -std::sin(Ang) * FanRadius * 0.95),
                    DrumPt(+std::cos(Ang) * FanRadius * 0.95, YFace, +std::sin(Ang) * FanRadius * 0.95),
                    0.0055,
                    "SafetyCageStrut",
                    "ChromeGuard");
            }
        }
    }

    return Rec.HealthyCondition && Document.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                           5. STUDIO FLAG STAND GENERATOR
//------------------------------------------------------------------------------------------------------------------------

bool BuildStudioFlagStand(SketcherDocument& Document, std::string& OutDiagnostic)
{
    ResetDocumentGeometryPreservingModularSpec(Document);
    const ModularComponentSpecification& Spec = Document.ModularComponent;

    const double FlagWidth         = QueryControlScalar(Spec, "FlagWidth", 3.10);
    const double FlagHeight        = QueryControlScalar(Spec, "FlagHeight", 3.70);
    const double MountHeight       = QueryControlScalar(Spec, "MountHeight", 3.15);
    const bool   TripodBaseEnabled = QueryControlToggle(Spec, "TripodBaseEnabled", true);
    const double LegSpreadRadius   = QueryControlScalar(Spec, "LegSpreadRadius", 0.52);

    PropBuildRecorder Rec { Document, OutDiagnostic };

    const double BottomZ = std::max(0.40, MountHeight - 0.5 * FlagHeight);
    const double TopZ    = BottomZ + FlagHeight;
    const double MidZ    = 0.5 * (BottomZ + TopZ);

    // Matte black Duvetyne flag cloth + perimeter chrome frame
    Rec.ExtrudeBox({ 0.0, 0.0, MidZ }, { 0.036, FlagWidth, FlagHeight - 0.06 }, "FlagClothPanel", "FlagFabric", 0.004);
    Rec.ExtrudeBox({ 0.0, 0.0, TopZ }, { 0.052, FlagWidth + 0.04, 0.046 }, "FlagTopRail", "ChromeFrame", 0.006);
    Rec.ExtrudeBox({ 0.0, 0.0, BottomZ }, { 0.052, FlagWidth + 0.04, 0.046 }, "FlagBottomRail", "ChromeFrame", 0.006);
    Rec.ExtrudeCylinderBetween({ 0.0, -0.5 * FlagWidth, BottomZ }, { 0.0, -0.5 * FlagWidth, TopZ }, 0.018, "FlagSideRailL", "ChromeFrame");
    Rec.ExtrudeCylinderBetween({ 0.0, +0.5 * FlagWidth, BottomZ }, { 0.0, +0.5 * FlagWidth, TopZ }, 0.018, "FlagSideRailR", "ChromeFrame");

    // Vertical riser stand
    Rec.ExtrudeCylinderBetween({ 0.0, 0.0, 0.04 }, { 0.0, 0.0, BottomZ }, 0.025, "CStandRiserColumn", "ChromeFrame");

    if (TripodBaseEnabled)
    {
        for (int L = 0; L < 3; ++L)
        {
            const double Ang = (static_cast<double>(L) / 3.0) * TwoPiValue + 0.4;
            Rec.ExtrudeCylinderBetween(
                { 0.0, 0.0, 0.34 },
                { std::cos(Ang) * LegSpreadRadius, std::sin(Ang) * LegSpreadRadius, 0.015 },
                0.015,
                "CStandLeg_" + std::to_string(L + 1),
                "BaseMetal");
        }
    }

    return Rec.HealthyCondition && Document.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                           6. FOUR-POST CAR LIFT GENERATOR
//------------------------------------------------------------------------------------------------------------------------

bool BuildFourPostCarLift(SketcherDocument& Document, std::string& OutDiagnostic)
{
    ResetDocumentGeometryPreservingModularSpec(Document);
    const ModularComponentSpecification& Spec = Document.ModularComponent;

    const double LiftHeight           = QueryControlScalar(Spec, "LiftHeight", 2.12);
    const double PostHeight           = QueryControlScalar(Spec, "PostHeight", 3.85);
    const double DeckLength           = QueryControlScalar(Spec, "DeckLength", 4.75);
    const double DeckWidth            = QueryControlScalar(Spec, "DeckWidth", 2.48);
    const bool   ApproachRampsEnabled = QueryControlToggle(Spec, "ApproachRampsEnabled", true);
    const bool   HydraulicUnitEnabled = QueryControlToggle(Spec, "HydraulicUnitEnabled", true);

    const double PostX  = DeckLength * 0.44;
    const double PostY  = DeckWidth * 0.54;
    const double TrackY = 0.78;

    PropBuildRecorder Rec { Document, OutDiagnostic };

    // Base floor plate + yellow perimeter safety strips
    Rec.ExtrudeBox({ 0.0, 0.0, 0.012 }, { DeckLength * 1.12, DeckWidth * 1.36, 0.024 }, "LiftFloorPad", "BasePlate", 0.02);
    Rec.ExtrudeBox({ 0.0, +(PostY + 0.18), 0.016 }, { DeckLength * 1.12, 0.16, 0.020 }, "SafetyBorderPos", "SafetyAccent");
    Rec.ExtrudeBox({ 0.0, -(PostY + 0.18), 0.016 }, { DeckLength * 1.12, 0.16, 0.020 }, "SafetyBorderNeg", "SafetyAccent");

    // 4 upright hydraulic columns + anchor feet + chrome rams + safety lock collars + crossbeams
    for (const double Sx : { -1.0, 1.0 })
    {
        for (const double Sy : { -1.0, 1.0 })
        {
            const double Px = Sx * PostX;
            const double Py = Sy * PostY;
            Rec.ExtrudeBox({ Px, Py, 0.05 }, { 0.44, 0.44, 0.10 }, "PostFootPlate", "SafetyAccent", 0.015);
            Rec.ExtrudeBox({ Px, Py, 0.5 * PostHeight }, { 0.22, 0.24, PostHeight }, "HydraulicColumn", "PostStructure", 0.010);
            Rec.ExtrudeCylinderBetween({ Px - Sx * 0.11, Py, 0.12 }, { Px - Sx * 0.11, Py, LiftHeight + 0.12 }, 0.036, "ChromeRamRod", "ChromeRam");
            Rec.ExtrudeBox({ Px, Py, LiftHeight - 0.06 }, { 0.32, 0.34, 0.44 }, "CarriageCollar", "SafetyAccent", 0.012);
        }
        Rec.ExtrudeBox({ Sx * PostX, 0.0, PostHeight - 0.10 }, { 0.20, 2.0 * PostY + 0.24, 0.24 }, "TopCrossBeam", "PostStructure", 0.008);
        Rec.ExtrudeBox({ Sx * PostX, 0.0, LiftHeight - 0.12 }, { 0.24, 2.0 * PostY + 0.16, 0.22 }, "LiftCrossBeam", "SafetyAccent", 0.008);
    }

    // Side hydraulic power pack
    if (HydraulicUnitEnabled)
    {
        Rec.ExtrudeBox({ PostX + 0.24, -PostY, 1.35 }, { 0.28, 0.28, 0.56 }, "HydraulicPumpBox", "HydraulicRed", 0.014);
        Rec.ExtrudeCylinderBetween({ PostX + 0.24, -PostY, 1.64 }, { PostX + 0.24, -PostY, 2.04 }, 0.082, "FluidReservoir", "BasePlate");
    }

    // Twin vehicle runways + safety curb rails + wheel chocks + optional approach ramps
    for (const double Sy : { -1.0, 1.0 })
    {
        Rec.ExtrudeBox({ 0.0, Sy * TrackY, LiftHeight - 0.05 }, { DeckLength, 0.64, 0.10 }, "LiftRunwayDeck", "PostStructure", 0.006);
        Rec.ExtrudeBox({ 0.0, Sy * (TrackY + 0.31), LiftHeight + 0.025 }, { DeckLength * 0.98, 0.05, 0.064 }, "RunwaySafetyCurb", "SafetyAccent", 0.004);
        Rec.ExtrudeBox({ DeckLength * 0.47, Sy * TrackY, LiftHeight + 0.06 }, { 0.12, 0.52, 0.12 }, "FrontWheelChock", "HydraulicRed", 0.008);

        if (ApproachRampsEnabled)
        {
            Rec.ExtrudeBox(
                { -0.5 * DeckLength - 0.34, Sy * TrackY, LiftHeight - 0.18 },
                { 0.76, 0.58, 0.070 },
                "ApproachRamp",
                "SafetyAccent",
                0.006,
                0.0,
                0.0,
                0.36);
        }
    }
    Rec.ExtrudeBox({ 0.35, 0.0, LiftHeight - 0.08 }, { 0.84, 2.0 * TrackY - 0.58, 0.08 }, "RollingJackBridge", "HydraulicRed", 0.008);

    return Rec.HealthyCondition && Document.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                          7. ROLLING TOOL CHEST GENERATOR
//------------------------------------------------------------------------------------------------------------------------

bool BuildRollingToolChest(SketcherDocument& Document, std::string& OutDiagnostic)
{
    ResetDocumentGeometryPreservingModularSpec(Document);
    const ModularComponentSpecification& Spec = Document.ModularComponent;

    const double  W              = QueryControlScalar(Spec, "CabinetWidth", 1.86);
    const double  D              = QueryControlScalar(Spec, "CabinetDepth", 0.68);
    const double  BaseH          = QueryControlScalar(Spec, "CabinetHeight", 0.96);
    const int32_t DrawerCount    = std::clamp(QueryControlInteger(Spec, "DrawerCount", 5), 3, 8);
    const bool    TopHutchEnabled = QueryControlToggle(Spec, "TopHutchEnabled", true);
    const int32_t TopDrawerCount = std::clamp(QueryControlInteger(Spec, "TopDrawerCount", 3), 2, 5);
    const double  LidOpenRad     = QueryControlScalar(Spec, "LidOpenDegrees", 20.0) * DegToRad;
    const bool    SocketTrayOn   = QueryControlToggle(Spec, "SocketTrayEnabled", true);

    PropBuildRecorder Rec { Document, OutDiagnostic };

    // Main cherry-red roller cabinet + rubber top mat
    Rec.ExtrudeBox({ 0.0, 0.0, 0.14 + 0.5 * (BaseH - 0.14) }, { W, D, BaseH - 0.14 }, "CabinetLowerBody", "CabinetPaint", 0.014);
    Rec.ExtrudeBox({ 0.0, 0.0, BaseH + 0.015 }, { W * 0.98, D * 0.96, 0.030 }, "TopRubberMat", "TopRubberMat", 0.008);

    // 4 heavy-duty swivel casters
    for (const double Sx : { -1.0, 1.0 })
    {
        for (const double Sy : { -1.0, 1.0 })
        {
            const double Cx = Sx * (W * 0.43);
            const double Cy = Sy * (D * 0.38);
            Rec.ExtrudeCylinderBetween({ Cx, Cy, 0.14 }, { Cx, Cy, 0.005 }, 0.060, "CabinetCaster", "CasterRubber");
            Rec.ExtrudeBox({ Cx, Cy, 0.13 }, { 0.08, 0.08, 0.045 }, "CasterBracket", "DrawerPullChrome", 0.005);
        }
    }

    // Side tubular push handle
    Rec.ExtrudeCylinderBetween({ 0.5 * W + 0.055, -0.36 * D, BaseH - 0.06 }, { 0.5 * W + 0.055, +0.36 * D, BaseH - 0.06 }, 0.018, "PushHandleBar", "DrawerPullChrome");
    for (const double Sy : { -1.0, 1.0 })
    {
        Rec.ExtrudeCylinderBetween({ 0.5 * W, Sy * 0.36 * D, BaseH - 0.06 }, { 0.5 * W + 0.055, Sy * 0.36 * D, BaseH - 0.06 }, 0.014, "PushHandlePost", "DrawerPullChrome");
    }

    // Twin-column chrome drawer pulls on front (-Y)
    const double DrawerStepZ = (BaseH - 0.24) / static_cast<double>(DrawerCount);
    for (const double ColX : { -0.24 * W, +0.24 * W })
    {
        for (int32_t Dr = 0; Dr < DrawerCount; ++Dr)
        {
            const double Dz = 0.22 + (static_cast<double>(Dr) + 0.5) * DrawerStepZ;
            Rec.ExtrudeBox({ ColX, -0.5 * D - 0.014, Dz }, { 0.42 * W, 0.028, 0.028 }, "DrawerPull", "DrawerPullChrome", 0.004);
        }
    }

    if (TopHutchEnabled)
    {
        const double HutchW = 0.50 * W;
        const double HutchD = 0.85 * D;
        const double HutchH = 0.50;
        const double Hx     = -0.23 * W;
        Rec.ExtrudeBox({ Hx, 0.02, BaseH + 0.02 + 0.5 * HutchH }, { HutchW, HutchD, HutchH }, "TopHutchCabinet", "CabinetPaint", 0.012);
        const double TopStepZ = (HutchH - 0.12) / static_cast<double>(TopDrawerCount);
        for (int32_t Dr = 0; Dr < TopDrawerCount; ++Dr)
        {
            Rec.ExtrudeBox(
                { Hx, -0.5 * HutchD + 0.005, BaseH + 0.09 + (static_cast<double>(Dr) + 0.5) * TopStepZ },
                { HutchW * 0.84, 0.024, 0.024 },
                "HutchDrawerPull",
                "DrawerPullChrome",
                0.003);
        }
        const double LidHalfD   = 0.48 * HutchD;
        const double LidPivotY  = 0.02 + 0.5 * HutchD;
        const double LidPivotZ  = BaseH + 0.02 + HutchH;
        const double LidCenterY = LidPivotY - LidHalfD * std::cos(LidOpenRad);
        const double LidCenterZ = LidPivotZ + LidHalfD * std::sin(LidOpenRad) + 0.024;
        Rec.ExtrudeBox({ Hx, LidCenterY, LidCenterZ }, { HutchW + 0.01, HutchD * 0.96, 0.048 }, "HutchHingedLid", "CabinetPaint", 0.008, 0.0, -LidOpenRad, 0.0);
    }

    if (SocketTrayOn)
    {
        const double Tx = 0.20 * W;
        Rec.ExtrudeBox({ Tx, -0.04, BaseH + 0.055 }, { 0.48, 0.28, 0.045 }, "SocketOrganizerTray", "TopRubberMat", 0.008);
        for (int Sk = 0; Sk < 7; ++Sk)
        {
            const double Sx = Tx - 0.18 + static_cast<double>(Sk) * 0.060;
            Rec.ExtrudeCylinderBetween({ Sx, -0.04, BaseH + 0.075 }, { Sx, -0.04, BaseH + 0.135 }, 0.015, "ChromeSocket", "DrawerPullChrome");
        }
        Rec.ExtrudeBox({ Tx + 0.30, 0.08, BaseH + 0.080 }, { 0.22, 0.084, 0.084 }, "ImpactWrenchBody", "ToolAccent", 0.010, 0.42, 0.0, 0.0);
    }

    return Rec.HealthyCondition && Document.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                            8. PIT TOOL CART GENERATOR
//------------------------------------------------------------------------------------------------------------------------

bool BuildPitToolCart(SketcherDocument& Document, std::string& OutDiagnostic)
{
    ResetDocumentGeometryPreservingModularSpec(Document);
    const ModularComponentSpecification& Spec = Document.ModularComponent;

    const double W               = QueryControlScalar(Spec, "CartWidth", 1.55);
    const double D               = QueryControlScalar(Spec, "CartDepth", 0.72);
    const double H               = QueryControlScalar(Spec, "CartHeight", 0.94);
    const bool   TopToolboxOn    = QueryControlToggle(Spec, "TopToolboxEnabled", true);
    const bool   SpareTiresOn    = QueryControlToggle(Spec, "SpareTiresEnabled", true);
    const bool   FuelCanOn       = QueryControlToggle(Spec, "FuelCanEnabled", true);

    PropBuildRecorder Rec { Document, OutDiagnostic };

    Rec.ExtrudeBox({ 0.0, 0.0, 0.20 }, { W, D, 0.048 }, "LowerDeckTray", "FrameChrome", 0.012);
    Rec.ExtrudeBox({ 0.0, 0.0, H }, { W, D, 0.054 }, "UpperDeckTray", "FrameChrome", 0.012);

    for (const double Sx : { -1.0, 1.0 })
    {
        for (const double Sy : { -1.0, 1.0 })
        {
            const double Cx = Sx * (0.47 * W);
            const double Cy = Sy * (0.45 * D);
            Rec.ExtrudeCylinderBetween({ Cx, Cy, 0.12 }, { Cx, Cy, H }, 0.022, "CartCornerPost", "FrameChrome");
            Rec.ExtrudeCylinderBetween({ Cx, Cy, 0.12 }, { Cx, Cy, 0.005 }, 0.048, "CartCaster", "TireRubber");
        }
    }
    Rec.ExtrudeCylinderBetween({ 0.54 * W, -0.38 * D, H + 0.08 }, { 0.54 * W, +0.38 * D, H + 0.08 }, 0.018, "CartPushHandle", "FrameChrome");

    if (TopToolboxOn)
    {
        Rec.ExtrudeBox({ 0.22, 0.0, H + 0.28 }, { 0.94, 0.60, 0.50 }, "LargeRedToolbox", "ToolboxRed", 0.014);
        for (int Dr = 0; Dr < 4; ++Dr)
        {
            Rec.ExtrudeBox({ 0.22, -0.312, H + 0.10 + static_cast<double>(Dr) * 0.115 }, { 0.82, 0.026, 0.026 }, "ToolboxHandle", "FrameChrome", 0.003);
        }
        Rec.ExtrudeBox({ -0.48, -0.02, H + 0.16 }, { 0.48, 0.50, 0.28 }, "SmallRedToolbox", "ToolboxRed", 0.010);
        Rec.ExtrudeBox({ -0.48, -0.282, H + 0.16 }, { 0.38, 0.024, 0.024 }, "SmallBoxHandle", "FrameChrome", 0.003);
    }

    if (SpareTiresOn)
    {
        for (int Tr = 0; Tr < 2; ++Tr)
        {
            const double Z0 = 0.23 + static_cast<double>(Tr) * 0.22;
            Rec.ExtrudeHollowTubeBetween({ -0.24, 0.0, Z0 }, { -0.24, 0.0, Z0 + 0.20 }, 0.31, 0.17, "StackedSlickTire", "TireRubber");
            Rec.ExtrudeCylinderBetween({ -0.24, 0.0, Z0 + 0.03 }, { -0.24, 0.0, Z0 + 0.17 }, 0.168, "StackedWheelRim", "WheelRim");
        }
    }

    if (FuelCanOn)
    {
        Rec.ExtrudeBox({ 0.5 * W + 0.28, -0.08, 0.22 }, { 0.26, 0.36, 0.44 }, "AlloyFuelJug", "FuelCanSilver", 0.018, -0.25, 0.0, 0.0);
        Rec.ExtrudeBox({ 0.5 * W + 0.28, -0.02, 0.46 }, { 0.08, 0.08, 0.07 }, "FuelJugCap", "ToolboxRed", 0.008);
    }

    return Rec.HealthyCondition && Document.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                             9. PIT WORKBENCH GENERATOR
//------------------------------------------------------------------------------------------------------------------------

bool BuildPitWorkbench(SketcherDocument& Document, std::string& OutDiagnostic)
{
    ResetDocumentGeometryPreservingModularSpec(Document);
    const ModularComponentSpecification& Spec = Document.ModularComponent;

    const double W               = QueryControlScalar(Spec, "BenchWidth", 2.25);
    const double D               = QueryControlScalar(Spec, "BenchDepth", 0.82);
    const double H               = QueryControlScalar(Spec, "BenchHeight", 0.94);
    const bool   PegboardEnabled = QueryControlToggle(Spec, "PegboardEnabled", true);
    const bool   LightHoodOn     = QueryControlToggle(Spec, "OverheadLightEnabled", true);
    const bool   BenchViseOn     = QueryControlToggle(Spec, "BenchViseEnabled", true);
    const bool   OilDrumOn       = QueryControlToggle(Spec, "OilDrumEnabled", true);

    PropBuildRecorder Rec { Document, OutDiagnostic };

    Rec.ExtrudeBox({ 0.0, 0.0, H }, { W, D, 0.072 }, "TimberWorktop", "TimberTop", 0.012);
    Rec.ExtrudeBox({ 0.0, 0.0, 0.24 }, { W * 0.96, D * 0.90, 0.044 }, "LowerSteelShelf", "SteelFrame", 0.006);

    for (const double Sx : { -1.0, 1.0 })
    {
        for (const double Sy : { -1.0, 1.0 })
        {
            Rec.ExtrudeBox({ Sx * (0.47 * W), Sy * (0.44 * D), 0.5 * H }, { 0.064, 0.064, H }, "BenchSteelLeg", "SteelFrame", 0.004);
        }
    }

    if (PegboardEnabled)
    {
        for (const double Sx : { -1.0, 1.0 })
        {
            Rec.ExtrudeBox({ Sx * (0.47 * W), 0.44 * D, H + 0.55 }, { 0.052, 0.052, 1.10 }, "PegboardPost", "SteelFrame", 0.004);
        }
        Rec.ExtrudeBox({ 0.0, 0.43 * D, H + 0.54 }, { W * 0.94, 0.036, 0.92 }, "ToolPegboardPanel", "SteelFrame", 0.006);

        if (LightHoodOn)
        {
            Rec.ExtrudeBox({ 0.0, 0.22 * D, H + 1.06 }, { W * 0.92, 0.28, 0.070 }, "BenchLightHood", "SteelFrame", 0.008);
            Rec.ExtrudeBox({ 0.0, 0.22 * D, H + 1.02 }, { W * 0.84, 0.14, 0.024 }, "BenchLedStrip", "LightDiffuser", 0.004);
        }

        for (int Wr = 0; Wr < 8; ++Wr)
        {
            const double Wx  = -0.78 + static_cast<double>(Wr) * 0.13;
            const double Len = 0.22 + static_cast<double>(Wr % 4) * 0.06;
            Rec.ExtrudeBox({ Wx, 0.40 * D, H + 0.62 - 0.35 * Len }, { 0.030, 0.020, Len }, "HangingWrench", "ChromeHardware", 0.004);
        }
        for (int Sd = 0; Sd < 5; ++Sd)
        {
            const double Sx = 0.35 + static_cast<double>(Sd) * 0.11;
            Rec.ExtrudeBox({ Sx, 0.40 * D, H + 0.72 }, { 0.034, 0.034, 0.12 }, "ScrewdriverHandle", "ToolRed", 0.008);
            Rec.ExtrudeCylinderBetween({ Sx, 0.40 * D, H + 0.66 }, { Sx, 0.40 * D, H + 0.46 }, 0.007, "ScrewdriverShaft", "ChromeHardware");
        }
    }

    if (BenchViseOn)
    {
        Rec.ExtrudeBox({ -0.36 * W, -0.32 * D, H + 0.12 }, { 0.22, 0.28, 0.18 }, "BenchViseCastBody", "ToolRed", 0.012);
        Rec.ExtrudeCylinderBetween({ -0.36 * W - 0.16, -0.48 * D, H + 0.11 }, { -0.36 * W + 0.16, -0.48 * D, H + 0.11 }, 0.012, "ViseHandleBar", "ChromeHardware");
        Rec.ExtrudeBox({ 0.52, -0.05, H + 0.16 }, { 0.56, 0.32, 0.26 }, "PortableToolbox", "ToolRed", 0.012, -0.18, 0.0, 0.0);
        Rec.ExtrudeCylinderBetween({ 0.42, -0.05, H + 0.31 }, { 0.62, -0.05, H + 0.31 }, 0.012, "PortableBoxHandle", "ChromeHardware");
    }

    if (OilDrumOn)
    {
        const double Dx = -0.5 * W - 0.42;
        Rec.ExtrudeCylinderBetween({ Dx, 0.05, 0.0 }, { Dx, 0.05, 0.88 }, 0.29, "ShopOilDrum", "ToolRed");
        Rec.ExtrudeHollowTubeBetween({ Dx, 0.05, 0.28 }, { Dx, 0.05, 0.31 }, 0.306, 0.288, "DrumBandLower", "DrumAccent");
        Rec.ExtrudeHollowTubeBetween({ Dx, 0.05, 0.58 }, { Dx, 0.05, 0.61 }, 0.306, 0.288, "DrumBandUpper", "DrumAccent");
    }

    return Rec.HealthyCondition && Document.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                        10. AIR COMPRESSOR CART GENERATOR
//------------------------------------------------------------------------------------------------------------------------

bool BuildAirCompressorCart(SketcherDocument& Document, std::string& OutDiagnostic)
{
    ResetDocumentGeometryPreservingModularSpec(Document);
    const ModularComponentSpecification& Spec = Document.ModularComponent;

    const double TankHeight        = QueryControlScalar(Spec, "TankHeight", 1.48);
    const double TankRadius        = QueryControlScalar(Spec, "TankRadius", 0.28);
    const bool   CoiledHoseEnabled = QueryControlToggle(Spec, "CoiledHoseEnabled", true);
    const bool   WeldingCartOn     = QueryControlToggle(Spec, "WeldingBottleCartEnabled", true);

    PropBuildRecorder Rec { Document, OutDiagnostic };

    // Vertical compressor tank + domed cap + floor pedestal + motor pump deck
    Rec.ExtrudeBox({ -0.35, 0.0, 0.07 }, { 0.68, 0.68, 0.14 }, "CompressorPedestal", "MotorHousing", 0.020);
    Rec.ExtrudeCylinderBetween({ -0.35, 0.0, 0.14 }, { -0.35, 0.0, TankHeight }, TankRadius, "PressureVesselTank", "TankPaint");
    Rec.ConstructSphereSolid({ -0.35, 0.0, TankHeight }, TankRadius * 0.99, "TankDomedHead", "TankPaint");
    Rec.ExtrudeBox({ -0.35, 0.0, TankHeight + TankRadius + 0.02 }, { 0.64, 0.44, 0.05 }, "MotorMountDeck", "MotorHousing", 0.012);
    Rec.ExtrudeCylinderBetween({ -0.54, 0.0, TankHeight + TankRadius + 0.14 }, { -0.24, 0.0, TankHeight + TankRadius + 0.14 }, 0.11, "ElectricMotor", "MotorHousing");
    Rec.ExtrudeBox({ -0.14, 0.0, TankHeight + TankRadius + 0.19 }, { 0.22, 0.22, 0.30 }, "TwinPistonHead", "MotorHousing", 0.012);
    Rec.ExtrudeCylinderBetween({ -0.06, -0.12, 1.32 }, { 0.06, -0.12, 1.32 }, 0.042, "PressureGauge", "ChromeFittings");

    if (CoiledHoseEnabled)
    {
        for (int C = 0; C < 5; ++C)
        {
            const double Cz = 0.72 + static_cast<double>(C) * 0.068;
            Rec.ConstructTorusSolid({ -0.04, -0.18, Cz }, 0.105, 0.014, "PneumaticHoseLoop", "HoseAccent");
        }
    }

    if (WeldingCartOn)
    {
        Rec.ExtrudeBox({ 0.52, 0.0, 0.04 }, { 0.64, 0.48, 0.05 }, "GasBottleCartBase", "MotorHousing", 0.012);
        Rec.ExtrudeCylinderBetween({ 0.22, 0.18, 0.06 }, { 0.22, 0.18, 1.38 }, 0.018, "BottleCartPostL", "MotorHousing");
        Rec.ExtrudeCylinderBetween({ 0.82, 0.18, 0.06 }, { 0.82, 0.18, 1.38 }, 0.018, "BottleCartPostR", "MotorHousing");
        Rec.ExtrudeCylinderBetween({ 0.22, 0.18, 1.38 }, { 0.82, 0.18, 1.38 }, 0.018, "BottleCartHandle", "MotorHousing");

        // Nitrogen cylinder (blue)
        Rec.ExtrudeCylinderBetween({ 0.38, -0.02, 0.06 }, { 0.38, -0.02, 1.44 }, 0.115, "NitrogenBottle", "NitrogenCylinder");
        Rec.ConstructSphereSolid({ 0.38, -0.02, 1.44 }, 0.114, "NitrogenDome", "NitrogenCylinder");
        Rec.ExtrudeCylinderBetween({ 0.38, -0.02, 1.54 }, { 0.38, -0.02, 1.66 }, 0.030, "NitrogenValve", "ChromeFittings");

        // Argon cylinder (yellow)
        Rec.ExtrudeCylinderBetween({ 0.66, -0.02, 0.06 }, { 0.66, -0.02, 1.36 }, 0.110, "ArgonBottle", "ArgonCylinder");
        Rec.ConstructSphereSolid({ 0.66, -0.02, 1.36 }, 0.109, "ArgonDome", "ArgonCylinder");
        Rec.ExtrudeCylinderBetween({ 0.66, -0.02, 1.46 }, { 0.66, -0.02, 1.58 }, 0.028, "ArgonValve", "ChromeFittings");
    }

    return Rec.HealthyCondition && Document.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                        11. MOTORSPORT TIRE RACK GENERATOR
//------------------------------------------------------------------------------------------------------------------------

bool BuildMotorsportTireRack(SketcherDocument& Document, std::string& OutDiagnostic)
{
    ResetDocumentGeometryPreservingModularSpec(Document);
    const ModularComponentSpecification& Spec = Document.ModularComponent;

    const double  RackWidth      = QueryControlScalar(Spec, "RackWidth", 2.40);
    const double  RackHeight     = QueryControlScalar(Spec, "RackHeight", 1.95);
    const int32_t TierCount      = std::clamp(QueryControlInteger(Spec, "TierCount", 2), 1, 3);
    const int32_t TiresPerTier   = std::clamp(QueryControlInteger(Spec, "TiresPerTier", 5), 2, 7);
    const bool    FloorJackOn    = QueryControlToggle(Spec, "FloorJackEnabled", true);

    PropBuildRecorder Rec { Document, OutDiagnostic };

    for (const double Sx : { -1.0, 1.0 })
    {
        for (const double Sy : { -1.0, 1.0 })
        {
            Rec.ExtrudeCylinderBetween({ Sx * 0.5 * RackWidth, Sy * 0.34, 0.0 }, { Sx * 0.5 * RackWidth, Sy * 0.34, RackHeight }, 0.026, "RackUprightPost", "FrameSteel");
        }
    }

    const double FirstTierZ = 0.55;
    const double TierStepZ  = (TierCount > 1) ? ((RackHeight - 0.55 - 0.35) / static_cast<double>(TierCount - 1)) : 0.0;
    const double TireSpanX  = std::max(0.40, RackWidth - 0.44);
    for (int32_t Tier = 0; Tier < TierCount; ++Tier)
    {
        const double Tz = FirstTierZ + static_cast<double>(Tier) * TierStepZ;
        Rec.ExtrudeBox({ 0.0, -0.28, Tz }, { RackWidth, 0.070, 0.070 }, "TierRailFront", "RailAccent", 0.005);
        Rec.ExtrudeBox({ 0.0, +0.28, Tz }, { RackWidth, 0.070, 0.070 }, "TierRailRear", "RailAccent", 0.005);

        for (int32_t T = 0; T < TiresPerTier; ++T)
        {
            const double U  = (TiresPerTier == 1) ? 0.0 : (static_cast<double>(T) / static_cast<double>(TiresPerTier - 1) - 0.5);
            const double Tx = U * TireSpanX;
            Rec.ExtrudeHollowTubeBetween({ Tx - 0.14, 0.0, Tz + 0.34 }, { Tx + 0.14, 0.0, Tz + 0.34 }, 0.33, 0.18, "MotorsportSlick", "TireRubber");
            Rec.ExtrudeCylinderBetween({ Tx - 0.13, 0.0, Tz + 0.34 }, { Tx + 0.13, 0.0, Tz + 0.34 }, 0.175, "MotorsportRim", "RimAlloy");
        }
    }

    if (FloorJackOn)
    {
        Rec.ExtrudeBox({ -0.45, -0.92, 0.08 }, { 0.72, 0.36, 0.12 }, "LowProfileFloorJack", "JackPaint", 0.015, 0.32, 0.0, 0.0);
        Rec.ExtrudeCylinderBetween({ -0.75, -1.02, 0.12 }, { -1.35, -1.25, 0.95 }, 0.017, "FloorJackHandle", "RimAlloy");
        for (const double Jx : { 0.42, 0.86 })
        {
            Rec.ConstructConeSolid({ Jx, -0.88, 0.0 }, 0.14, 0.36, "JackStandPyramid", "RailAccent");
            Rec.ExtrudeBox({ Jx, -0.88, 0.38 }, { 0.12, 0.08, 0.05 }, "JackStandSaddle", "FrameSteel", 0.004);
        }
    }

    return Rec.HealthyCondition && Document.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                      12. TELEMETRY DIAGNOSTICS CABINET GENERATOR
//------------------------------------------------------------------------------------------------------------------------

bool BuildTelemetryDiagCabinet(SketcherDocument& Document, std::string& OutDiagnostic)
{
    ResetDocumentGeometryPreservingModularSpec(Document);
    const ModularComponentSpecification& Spec = Document.ModularComponent;

    const double  W            = QueryControlScalar(Spec, "CabinetWidth", 1.16);
    const double  D            = QueryControlScalar(Spec, "CabinetDepth", 0.84);
    const double  H            = QueryControlScalar(Spec, "CabinetHeight", 1.64);
    const int32_t DrawerCount  = std::clamp(QueryControlInteger(Spec, "DrawerCount", 4), 2, 6);
    const bool    ScreenOn     = QueryControlToggle(Spec, "TelemetryScreenEnabled", true);

    PropBuildRecorder Rec { Document, OutDiagnostic };

    Rec.ExtrudeBox({ 0.0, 0.0, 0.09 + 0.5 * H }, { W, D, H }, "DiagCabinetTower", "CabinetPaint", 0.018);

    if (ScreenOn)
    {
        Rec.ExtrudeBox({ 0.0, -0.5 * D - 0.015, 0.09 + H * 0.75 }, { W * 0.82, 0.030, H * 0.34 }, "TelemetryDisplay", "ScreenDisplay", 0.008);
    }

    const double LowerSpan = H * 0.52;
    const double StepZ     = LowerSpan / static_cast<double>(DrawerCount);
    for (int32_t Dr = 0; Dr < DrawerCount; ++Dr)
    {
        Rec.ExtrudeBox(
            { 0.0, -0.5 * D - 0.016, 0.18 + (static_cast<double>(Dr) + 0.5) * StepZ },
            { W * 0.82, 0.032, 0.032 },
            "DiagDrawerPull",
            "ChromeHandles",
            0.004);
    }

    for (const double Sx : { -0.40 * W, +0.40 * W })
    {
        for (const double Sy : { -0.38 * D, +0.38 * D })
        {
            Rec.ExtrudeCylinderBetween({ Sx, Sy, 0.09 }, { Sx, Sy, 0.005 }, 0.045, "DiagCaster", "CasterRubber");
        }
    }

    return Rec.HealthyCondition && Document.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                         13. CABLE PROTECTOR RAMP GENERATOR
//------------------------------------------------------------------------------------------------------------------------

bool BuildCableProtectorRamp(SketcherDocument& Document, std::string& OutDiagnostic)
{
    ResetDocumentGeometryPreservingModularSpec(Document);
    const ModularComponentSpecification& Spec = Document.ModularComponent;

    const double  RampLength    = QueryControlScalar(Spec, "RampLength", 1.90);
    const double  RampWidth     = QueryControlScalar(Spec, "RampWidth", 0.52);
    const double  RampHeight    = QueryControlScalar(Spec, "RampHeight", 0.068);
    const int32_t ChannelCount  = std::clamp(QueryControlInteger(Spec, "ChannelCount", 3), 1, 5);
    const bool    HighVisLidOn  = QueryControlToggle(Spec, "HighVisLidEnabled", true);

    PropBuildRecorder Rec { Document, OutDiagnostic };

    // Heavy rubber base ramp + side beveled approach wings
    Rec.ExtrudeBox({ 0.0, 0.0, 0.5 * RampHeight }, { RampLength, RampWidth * 0.60, RampHeight }, "CableRampCore", "RampRubber", 0.012);
    for (const double Sy : { -1.0, 1.0 })
    {
        Rec.ExtrudeBox(
            { 0.0, Sy * RampWidth * 0.40, RampHeight * 0.30 },
            { RampLength, RampWidth * 0.24, RampHeight * 0.45 },
            "RampApproachSlope",
            "RampRubber",
            0.006,
            0.0,
            Sy * 0.22,
            0.0);
    }

    // Safety yellow top hinged cover with embossed channel ribs
    if (HighVisLidOn)
    {
        Rec.ExtrudeBox({ 0.0, 0.0, RampHeight + 0.010 }, { RampLength * 0.94, RampWidth * 0.52, 0.020 }, "SafetyCoverLid", "LidSafetyYellow", 0.008);
        const double TrackSpan = RampWidth * 0.38;
        for (int32_t C = 0; C < ChannelCount; ++C)
        {
            const double U = (ChannelCount == 1) ? 0.0 : (static_cast<double>(C) / static_cast<double>(ChannelCount - 1) - 0.5);
            Rec.ExtrudeBox({ 0.0, U * TrackSpan, RampHeight + 0.024 }, { RampLength * 0.90, 0.024, 0.010 }, "LidTreadRib", "LidSafetyYellow", 0.002);
        }
    }

    return Rec.HealthyCondition && Document.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                        14. MODULAR CEILING BOX TRUSS GENERATOR
//------------------------------------------------------------------------------------------------------------------------

bool BuildModularCeilingTruss(SketcherDocument& Document, std::string& OutDiagnostic)
{
    ResetDocumentGeometryPreservingModularSpec(Document);
    const ModularComponentSpecification& Spec = Document.ModularComponent;

    const double  SpanLength      = QueryControlScalar(Spec, "SpanLength", 4.00);
    const double  TrussWidth      = QueryControlScalar(Spec, "TrussWidth", 0.38);
    const double  TrussHeight     = QueryControlScalar(Spec, "TrussHeight", 0.38);
    const int32_t BayCount        = std::clamp(QueryControlInteger(Spec, "BayCount", 6), 2, 16);
    const double  ChordRadius     = QueryControlScalar(Spec, "ChordRadius", 0.024);
    const bool    DiagonalBracing = QueryControlToggle(Spec, "DiagonalBracingEnabled", true);

    const double HalfSpan = 0.5 * SpanLength;
    const double HalfW    = 0.5 * TrussWidth;
    const double BraceR   = std::max(0.008, ChordRadius * 0.55);

    PropBuildRecorder Rec { Document, OutDiagnostic };

    // 4 main longitudinal aluminum chords (resting on Z = ChordRadius)
    for (const double Sy : { -1.0, 1.0 })
    {
        for (const double Zc : { ChordRadius, TrussHeight - ChordRadius })
        {
            Rec.ExtrudeCylinderBetween({ -HalfSpan, Sy * HalfW, Zc }, { +HalfSpan, Sy * HalfW, Zc }, ChordRadius, "MainTrussChord", "TrussAlloy");
        }
    }

    // End coupler plates
    for (const double Sx : { -1.0, 1.0 })
    {
        for (const double Sy : { -1.0, 1.0 })
        {
            for (const double Zc : { ChordRadius, TrussHeight - ChordRadius })
            {
                Rec.ExtrudeCylinderBetween(
                    { Sx * (HalfSpan - 0.02), Sy * HalfW, Zc },
                    { Sx * (HalfSpan + 0.04), Sy * HalfW, Zc },
                    ChordRadius * 1.25,
                    "SpigotCoupler",
                    "CouplerChrome");
            }
        }
    }

    // Bay vertical & transverse frames + optional Warren diagonals
    const double BayLen = SpanLength / static_cast<double>(BayCount);
    for (int32_t B = 0; B <= BayCount; ++B)
    {
        const double Bx = -HalfSpan + static_cast<double>(B) * BayLen;
        for (const double Sy : { -1.0, 1.0 })
        {
            Rec.ExtrudeCylinderBetween({ Bx, Sy * HalfW, ChordRadius }, { Bx, Sy * HalfW, TrussHeight - ChordRadius }, BraceR, "BayVerticalStrut", "TrussAlloy");
        }
        Rec.ExtrudeCylinderBetween({ Bx, -HalfW, ChordRadius }, { Bx, +HalfW, ChordRadius }, BraceR, "BayBottomRung", "TrussAlloy");
        Rec.ExtrudeCylinderBetween({ Bx, -HalfW, TrussHeight - ChordRadius }, { Bx, +HalfW, TrussHeight - ChordRadius }, BraceR, "BayTopRung", "TrussAlloy");

        if (DiagonalBracing && B < BayCount)
        {
            const double NextX = Bx + BayLen;
            const bool   Flip  = (B % 2) == 1;
            const double Z0    = Flip ? (TrussHeight - ChordRadius) : ChordRadius;
            const double Z1    = Flip ? ChordRadius : (TrussHeight - ChordRadius);
            for (const double Sy : { -1.0, 1.0 })
            {
                Rec.ExtrudeCylinderBetween({ Bx, Sy * HalfW, Z0 }, { NextX, Sy * HalfW, Z1 }, BraceR * 0.90, "WarrenDiagonal", "TrussAlloy");
            }
        }
    }

    return Rec.HealthyCondition && Document.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                            PROP DESCRIPTOR TABLE
//------------------------------------------------------------------------------------------------------------------------

constexpr std::array<SolidArcPropDescriptor, static_cast<std::size_t>(SolidArcPropOrdinal::Count)> PropDescriptors { {
    {
        SolidArcPropOrdinal::ModularStaircase,
        "ModularStaircase",
        "Modular Industrial Staircase",
        "Architectural",
        "ModularStaircase.solidarc",
        "Configurable step length/width/thickness/rise/count, conditional railing & stringer controls, 4 colour channels",
        -0.55,
        0.26
    },
    {
        SolidArcPropOrdinal::TetherWorkstation,
        "TetherWorkstation",
        "DIT Tether Workstation",
        "StudioProps",
        "TetherWorkstation.solidarc",
        "Hairpin desk, calibration tether laptop, Pelican flight cases, coiled cable, 6 colour channels",
        -0.78,
        0.38
    },
    {
        SolidArcPropOrdinal::FlightCaseStack,
        "FlightCaseStack",
        "Pelican Flight Case Stack",
        "StudioProps",
        "FlightCaseStack.solidarc",
        "Ribbed hard-shell flight case, upright rolling case with telescoping handle, coiled cable, 4 colour channels",
        -0.76,
        0.36
    },
    {
        SolidArcPropOrdinal::StudioWindFan,
        "StudioWindFan",
        "Studio Turbine Wind Fan",
        "StudioProps",
        "StudioWindFan.solidarc",
        "Rolling 4-leg stand, telescopic mast, yoke stirrup, shrouded 5-blade fan, safety cage, 5 colour channels",
        -0.72,
        0.30
    },
    {
        SolidArcPropOrdinal::StudioFlagStand,
        "StudioFlagStand",
        "Studio Cutter Flag Stand",
        "StudioProps",
        "StudioFlagStand.solidarc",
        "Heavy C-stand tripod base, chrome riser column, framed Duvetyne cutter flag, 3 colour channels",
        -0.78,
        0.28
    },
    {
        SolidArcPropOrdinal::FourPostCarLift,
        "FourPostCarLift",
        "Four-Post Hydraulic Car Lift",
        "GarageProps",
        "FourPostCarLift.solidarc",
        "Four hydraulic posts, chrome rams, twin runways, approach ramps, wheel chocks, pump unit, 5 colour channels",
        -0.82,
        0.40
    },
    {
        SolidArcPropOrdinal::RollingToolChest,
        "RollingToolChest",
        "Rolling Mechanic Tool Chest",
        "GarageProps",
        "RollingToolChest.solidarc",
        "Multi-drawer roller cabinet, chrome pulls, rubber mat, hinged top hutch, socket rail, 5 colour channels",
        -0.84,
        0.34
    },
    {
        SolidArcPropOrdinal::PitToolCart,
        "PitToolCart",
        "Two-Tier Pit Tool Cart",
        "GarageProps",
        "PitToolCart.solidarc",
        "Chrome 2-tier rolling cart, dual toolboxes, stacked racing slicks, alloy fuel jug, 5 colour channels",
        -0.82,
        0.34
    },
    {
        SolidArcPropOrdinal::PitWorkbench,
        "PitWorkbench",
        "Heavy Pit Garage Workbench",
        "GarageProps",
        "PitWorkbench.solidarc",
        "Timber worktop, steel frame, pegboard with hanging tools, overhead LED hood, bench vise, oil drum, 6 colour channels",
        -0.82,
        0.34
    },
    {
        SolidArcPropOrdinal::AirCompressorCart,
        "AirCompressorCart",
        "Air Compressor & Gas Cart",
        "GarageProps",
        "AirCompressorCart.solidarc",
        "Vertical domed air compressor, coiled pneumatic hose, twin nitrogen/argon bottle cart, 6 colour channels",
        -0.76,
        0.32
    },
    {
        SolidArcPropOrdinal::MotorsportTireRack,
        "MotorsportTireRack",
        "Motorsport Tire Rack & Jack",
        "GarageProps",
        "MotorsportTireRack.solidarc",
        "Multi-tier steel tire rack with spare racing slicks, low-profile floor jack, twin jack stands, 5 colour channels",
        -0.80,
        0.34
    },
    {
        SolidArcPropOrdinal::TelemetryDiagCabinet,
        "TelemetryDiagCabinet",
        "Telemetry Diagnostics Cabinet",
        "GarageProps",
        "TelemetryDiagCabinet.solidarc",
        "Rolling pit telemetry tower with recessed glowing screen and chrome-pull drawers, 4 colour channels",
        -0.88,
        0.32
    },
    {
        SolidArcPropOrdinal::CableProtectorRamp,
        "CableProtectorRamp",
        "Heavy Cable Protector Ramp",
        "GarageProps",
        "CableProtectorRamp.solidarc",
        "Beveled heavy rubber cable ramp with multi-channel safety yellow hinged top cover, 2 colour channels",
        -0.78,
        0.44
    },
    {
        SolidArcPropOrdinal::ModularCeilingTruss,
        "ModularCeilingTruss",
        "Modular Box Truss Span",
        "Architectural",
        "ModularCeilingTruss.solidarc",
        "Configurable aluminum box truss with 4 tubular chords, spigot couplers, Warren diagonals, 2 colour channels",
        -0.74,
        0.38
    },
} };

struct StaticPropGeneratorRegistrar
{
    StaticPropGeneratorRegistrar()
    {
        RegisterAllSolidArcPropGenerators();
    }
};

const StaticPropGeneratorRegistrar AutoRegistrar {};

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                PUBLIC IMPLEMENTATION
//------------------------------------------------------------------------------------------------------------------------

void RegisterAllSolidArcPropGenerators()
{
    RegisterModularGeneratorCallback("ModularStaircase",     &BuildModularStaircase);
    RegisterModularGeneratorCallback("TetherWorkstation",    &BuildTetherWorkstation);
    RegisterModularGeneratorCallback("FlightCaseStack",      &BuildFlightCaseStack);
    RegisterModularGeneratorCallback("StudioWindFan",        &BuildStudioWindFan);
    RegisterModularGeneratorCallback("StudioFlagStand",      &BuildStudioFlagStand);
    RegisterModularGeneratorCallback("FourPostCarLift",      &BuildFourPostCarLift);
    RegisterModularGeneratorCallback("RollingToolChest",     &BuildRollingToolChest);
    RegisterModularGeneratorCallback("PitToolCart",          &BuildPitToolCart);
    RegisterModularGeneratorCallback("PitWorkbench",         &BuildPitWorkbench);
    RegisterModularGeneratorCallback("AirCompressorCart",    &BuildAirCompressorCart);
    RegisterModularGeneratorCallback("MotorsportTireRack",   &BuildMotorsportTireRack);
    RegisterModularGeneratorCallback("TelemetryDiagCabinet", &BuildTelemetryDiagCabinet);
    RegisterModularGeneratorCallback("CableProtectorRamp",   &BuildCableProtectorRamp);
    RegisterModularGeneratorCallback("ModularCeilingTruss",  &BuildModularCeilingTruss);
}

const std::array<SolidArcPropDescriptor, static_cast<std::size_t>(SolidArcPropOrdinal::Count)>&
QuerySolidArcPropDescriptors() noexcept
{
    return PropDescriptors;
}

const SolidArcPropDescriptor&
RetrieveSolidArcPropDescriptor(SolidArcPropOrdinal Ordinal) noexcept
{
    const std::size_t Index = std::min<std::size_t>(
        static_cast<std::size_t>(Ordinal),
        static_cast<std::size_t>(SolidArcPropOrdinal::Count) - 1u);
    return PropDescriptors[Index];
}

ModularComponentSpecification ConstructDefaultPropSpecification(SolidArcPropOrdinal Ordinal)
{
    const SolidArcPropDescriptor& Desc = RetrieveSolidArcPropDescriptor(Ordinal);
    ModularComponentSpecification Spec {};
    Spec.ActiveCondition     = true;
    Spec.ComponentIdentifier = std::string(Desc.Identifier);
    Spec.ComponentTitle      = std::string(Desc.Title);
    Spec.CategoryLabel       = std::string(Desc.CategoryLabel);
    Spec.GeneratorKey        = std::string(Desc.Identifier);

    switch (Ordinal)
    {
    case SolidArcPropOrdinal::ModularStaircase:
        Spec.Controls = {
            ConstructScalarControl("StepLength", "Step Length (Tread Depth)", "Steps", "m", 0.265, 0.18, 0.60, 0.01, {}, true, "Horizontal tread depth along the stair run"),
            ConstructScalarControl("StepWidth", "Step Width", "Steps", "m", 1.28, 0.55, 3.00, 0.02, {}, true, "Clear lateral width across each tread"),
            ConstructScalarControl("StepThickness", "Step Thickness", "Steps", "m", 0.056, 0.020, 0.150, 0.004, {}, true, "Vertical plate thickness of each tread"),
            ConstructScalarControl("StepRise", "Step Rise", "Steps", "m", 0.223, 0.120, 0.320, 0.005, {}, true, "Vertical climb per step"),
            ConstructIntegerControl("StepCount", "Number of Steps", "Steps", 15, 2, 28, {}, true, "Total count of stair treads"),
            ConstructToggleControl("SafetyNosingEnabled", "Safety Nosing Strips", "Steps", true, {}, true, "Add high-visibility front nosing strips on every tread"),
            ConstructScalarControl("NosingDepth", "Nosing Depth", "Steps", "m", 0.032, 0.015, 0.080, 0.002, "SafetyNosingEnabled", true, "Front safety strip depth"),
            ConstructToggleControl("StringersEnabled", "Side Stringer Beams", "Stringers", true, {}, true, "Include structural side stringer beams and anchor plates"),
            ConstructScalarControl("StringerWidth", "Stringer Width", "Stringers", "m", 0.068, 0.030, 0.180, 0.005, "StringersEnabled", true, "Lateral thickness of each side stringer"),
            ConstructScalarControl("StringerDepth", "Stringer Depth", "Stringers", "m", 0.22, 0.12, 0.45, 0.01, "StringersEnabled", true, "Cross-section height of each stringer"),
            ConstructToggleControl("RailingEnabled", "Include Railing", "Railing", true, {}, true, "Enable handrail, posts, and mid-rail controls"),
            ConstructScalarControl("RailingHeight", "Railing Height", "Railing", "m", 1.02, 0.75, 1.40, 0.02, "RailingEnabled", true, "Handrail elevation above tread line"),
            ConstructScalarControl("HandrailRadius", "Handrail Radius", "Railing", "m", 0.024, 0.012, 0.048, 0.002, "RailingEnabled", true, "Tubular top handrail radius"),
            ConstructScalarControl("PostRadius", "Stanchion Post Radius", "Railing", "m", 0.018, 0.010, 0.036, 0.002, "RailingEnabled", true, "Vertical railing post radius"),
            ConstructToggleControl("MidRailEnabled", "Include Mid-Rail", "Railing", true, "RailingEnabled", true, "Add intermediate safety guard rail"),
            ConstructChoiceControl("RailingSide", "Railing Placement", "Railing", 0, { "Both Sides", "Left Only", "Right Only" }, "RailingEnabled", true, "Choose railing side configuration"),
            ConstructIntegerControl("PostSpacingSteps", "Post Spacing (Steps)", "Railing", 3, 1, 8, "RailingEnabled", true, "Number of steps between vertical stanchions"),
        };
        Spec.ColourChannels = {
            ConstructColourChannel("TreadFinish", "Step Treads", { 0.34f, 0.38f, 0.44f }, 0.60f, 0.36f, 0.0f, "GunmetalAnodized"),
            ConstructColourChannel("NosingFinish", "Safety Nosing", { 0.94f, 0.74f, 0.12f }, 0.12f, 0.30f, 0.0f, "SatinPlastic", "SafetyNosingEnabled", true),
            ConstructColourChannel("StringerFinish", "Side Stringers", { 0.24f, 0.27f, 0.32f }, 0.72f, 0.34f, 0.0f, "GunmetalAnodized", "StringersEnabled", true),
            ConstructColourChannel("RailingFinish", "Railing & Posts", { 0.94f, 0.74f, 0.12f }, 0.22f, 0.28f, 0.0f, "TurnedBrass", "RailingEnabled", true),
        };
        break;

    case SolidArcPropOrdinal::TetherWorkstation:
        Spec.Controls = {
            ConstructScalarControl("DeskWidth", "Desk Width", "Desk", "m", 1.48, 0.90, 2.40, 0.02),
            ConstructScalarControl("DeskDepth", "Desk Depth", "Desk", "m", 0.72, 0.45, 1.20, 0.02),
            ConstructScalarControl("DeskHeight", "Desk Height", "Desk", "m", 0.78, 0.65, 1.10, 0.01),
            ConstructToggleControl("MonitorRigEnabled", "Calibration Laptop Rig", "Accessories", true),
            ConstructScalarControl("ScreenTiltDeg", "Screen Tilt Angle", "Accessories", "deg", 14.0, -10.0, 35.0, 1.0, "MonitorRigEnabled", true),
            ConstructToggleControl("FlightCasesEnabled", "Companion Flight Cases", "Accessories", true),
            ConstructToggleControl("CoiledCableEnabled", "Floor Tether Cable Coil", "Accessories", true),
        };
        Spec.ColourChannels = {
            ConstructColourChannel("DeskSurface", "Workstation Tabletop", { 0.16f, 0.17f, 0.20f }, 0.30f, 0.42f, 0.0f, "GunmetalAnodized"),
            ConstructColourChannel("FrameMetal", "Hairpin Legs & Chassis", { 0.14f, 0.15f, 0.18f }, 0.75f, 0.30f, 0.0f, "GunmetalAnodized"),
            ConstructColourChannel("MonitorScreen", "Calibration Display", { 0.16f, 0.56f, 0.92f }, 0.05f, 0.12f, 1.35f, "CarFlakeBlue", "MonitorRigEnabled", true),
            ConstructColourChannel("FlightCaseBody", "Pelican Case Shell", { 0.20f, 0.22f, 0.26f }, 0.08f, 0.48f, 0.0f, "SatinPlastic", "FlightCasesEnabled", true),
            ConstructColourChannel("ChromeHardware", "Chrome Handles", { 0.85f, 0.87f, 0.90f }, 0.95f, 0.14f, 0.0f, "ClassAChrome", "FlightCasesEnabled", true),
            ConstructColourChannel("CableRubber", "Rubber Tether Cable", { 0.10f, 0.10f, 0.11f }, 0.02f, 0.78f, 0.0f, "VulcanRubber", "CoiledCableEnabled", true),
        };
        break;

    case SolidArcPropOrdinal::FlightCaseStack:
        Spec.Controls = {
            ConstructScalarControl("CaseWidth", "Primary Case Width", "Main Case", "m", 0.68, 0.40, 1.20, 0.02),
            ConstructScalarControl("CaseDepth", "Primary Case Depth", "Main Case", "m", 0.48, 0.30, 0.90, 0.02),
            ConstructScalarControl("CaseHeight", "Primary Case Height", "Main Case", "m", 0.36, 0.20, 0.65, 0.02),
            ConstructIntegerControl("RibCount", "Lid Stiffener Ribs", "Main Case", 5, 2, 8),
            ConstructToggleControl("SecondaryCaseEnabled", "Upright Roller Case", "Companion", true),
            ConstructToggleControl("HandleExtended", "Extend Telescoping Handle", "Companion", true, "SecondaryCaseEnabled", true),
            ConstructToggleControl("CoiledCableEnabled", "Floor Cable Coil", "Companion", true),
        };
        Spec.ColourChannels = {
            ConstructColourChannel("CasePolymer", "Pelican Hard Shell", { 0.21f, 0.23f, 0.27f }, 0.08f, 0.46f, 0.0f, "SatinPlastic"),
            ConstructColourChannel("LatchTrim", "Stiffener Ribs & Trim", { 0.13f, 0.14f, 0.17f }, 0.45f, 0.38f, 0.0f, "GunmetalAnodized"),
            ConstructColourChannel("ChromeHandle", "Telescoping Handle", { 0.86f, 0.88f, 0.91f }, 0.95f, 0.15f, 0.0f, "ClassAChrome", "SecondaryCaseEnabled", true),
            ConstructColourChannel("CableRubber", "Floor Power Coil", { 0.10f, 0.10f, 0.11f }, 0.02f, 0.78f, 0.0f, "VulcanRubber", "CoiledCableEnabled", true),
        };
        break;

    case SolidArcPropOrdinal::StudioWindFan:
        Spec.Controls = {
            ConstructScalarControl("StandHeight", "Hub Elevation", "Turbine", "m", 1.28, 0.80, 2.10, 0.02),
            ConstructScalarControl("FanRadius", "Shroud Radius", "Turbine", "m", 0.52, 0.28, 0.80, 0.02),
            ConstructScalarControl("ShroudDepth", "Shroud Depth", "Turbine", "m", 0.36, 0.20, 0.55, 0.02),
            ConstructIntegerControl("BladeCount", "Turbine Blade Count", "Turbine", 5, 3, 8),
            ConstructScalarControl("TiltDegrees", "Head Tilt Angle", "Turbine", "deg", -4.0, -30.0, 30.0, 1.0),
            ConstructToggleControl("SafetyCageEnabled", "Wire Safety Guard", "Guards", true),
            ConstructIntegerControl("CageRingCount", "Guard Ring Count", "Guards", 3, 2, 5, "SafetyCageEnabled", true),
            ConstructToggleControl("CastersEnabled", "Rolling Casters", "Stand", true),
        };
        Spec.ColourChannels = {
            ConstructColourChannel("ShroudHousing", "Fan Drum & Yoke", { 0.26f, 0.30f, 0.36f }, 0.70f, 0.32f, 0.0f, "GunmetalAnodized"),
            ConstructColourChannel("FanBlades", "Turbine Impeller Blades", { 0.78f, 0.20f, 0.16f }, 0.35f, 0.26f, 0.0f, "CarFlakeRuby"),
            ConstructColourChannel("ChromeGuard", "Wire Guard & Mast", { 0.86f, 0.88f, 0.92f }, 0.94f, 0.14f, 0.0f, "ClassAChrome"),
            ConstructColourChannel("StandFrame", "Base & Motor Pod", { 0.15f, 0.16f, 0.19f }, 0.65f, 0.38f, 0.0f, "GunmetalAnodized"),
            ConstructColourChannel("ControlBox", "Speed Box & Casters", { 0.12f, 0.12f, 0.14f }, 0.08f, 0.68f, 0.0f, "VulcanRubber"),
        };
        break;

    case SolidArcPropOrdinal::StudioFlagStand:
        Spec.Controls = {
            ConstructScalarControl("FlagWidth", "Flag Width", "Flag", "m", 3.10, 1.20, 4.50, 0.05),
            ConstructScalarControl("FlagHeight", "Flag Height", "Flag", "m", 3.70, 1.20, 4.80, 0.05),
            ConstructScalarControl("MountHeight", "Center Elevation", "Flag", "m", 3.15, 1.40, 4.50, 0.05),
            ConstructToggleControl("TripodBaseEnabled", "Tripod C-Stand Base", "Base", true),
            ConstructScalarControl("LegSpreadRadius", "Leg Spread Radius", "Base", "m", 0.52, 0.30, 0.90, 0.02, "TripodBaseEnabled", true),
        };
        Spec.ColourChannels = {
            ConstructColourChannel("FlagFabric", "Duvetyne Black Flag", { 0.08f, 0.08f, 0.09f }, 0.02f, 0.90f, 0.0f, "VelvetSuede"),
            ConstructColourChannel("ChromeFrame", "Frame & Riser Tube", { 0.86f, 0.88f, 0.91f }, 0.95f, 0.15f, 0.0f, "ClassAChrome"),
            ConstructColourChannel("BaseMetal", "Tripod Base Legs", { 0.16f, 0.17f, 0.20f }, 0.72f, 0.34f, 0.0f, "GunmetalAnodized", "TripodBaseEnabled", true),
        };
        break;

    case SolidArcPropOrdinal::FourPostCarLift:
        Spec.Controls = {
            ConstructScalarControl("LiftHeight", "Runway Lift Elevation", "Lift", "m", 2.12, 0.20, 2.60, 0.04),
            ConstructScalarControl("PostHeight", "Column Height", "Lift", "m", 3.85, 2.80, 4.80, 0.05),
            ConstructScalarControl("DeckLength", "Runway Length", "Lift", "m", 4.75, 3.60, 5.80, 0.05),
            ConstructScalarControl("DeckWidth", "Post Span Width", "Lift", "m", 2.48, 2.00, 3.00, 0.04),
            ConstructToggleControl("ApproachRampsEnabled", "Inclined Approach Ramps", "Accessories", true),
            ConstructToggleControl("HydraulicUnitEnabled", "Side Hydraulic Power Unit", "Accessories", true),
        };
        Spec.ColourChannels = {
            ConstructColourChannel("PostStructure", "Columns & Runways", { 0.26f, 0.30f, 0.36f }, 0.72f, 0.34f, 0.0f, "GunmetalAnodized"),
            ConstructColourChannel("SafetyAccent", "Safety Yellow Trim", { 0.92f, 0.73f, 0.10f }, 0.18f, 0.28f, 0.0f, "TurnedBrass"),
            ConstructColourChannel("HydraulicRed", "Pump Unit & Chocks", { 0.78f, 0.12f, 0.13f }, 0.28f, 0.24f, 0.0f, "CarFlakeRuby"),
            ConstructColourChannel("ChromeRam", "Hydraulic Ram Rods", { 0.90f, 0.92f, 0.94f }, 0.96f, 0.10f, 0.0f, "ClassAChrome"),
            ConstructColourChannel("BasePlate", "Floor Pad & Reservoir", { 0.15f, 0.16f, 0.19f }, 0.55f, 0.42f, 0.0f, "GunmetalAnodized"),
        };
        break;

    case SolidArcPropOrdinal::RollingToolChest:
        Spec.Controls = {
            ConstructScalarControl("CabinetWidth", "Cabinet Width", "Cabinet", "m", 1.86, 1.00, 2.40, 0.02),
            ConstructScalarControl("CabinetDepth", "Cabinet Depth", "Cabinet", "m", 0.68, 0.45, 0.95, 0.02),
            ConstructScalarControl("CabinetHeight", "Base Height", "Cabinet", "m", 0.96, 0.75, 1.20, 0.02),
            ConstructIntegerControl("DrawerCount", "Lower Drawer Rows", "Cabinet", 5, 3, 8),
            ConstructToggleControl("TopHutchEnabled", "Upper Hinged Hutch", "Top Hutch", true),
            ConstructIntegerControl("TopDrawerCount", "Hutch Drawer Rows", "Top Hutch", 3, 2, 5, "TopHutchEnabled", true),
            ConstructScalarControl("LidOpenDegrees", "Hutch Lid Open Angle", "Top Hutch", "deg", 20.0, 0.0, 75.0, 2.0, "TopHutchEnabled", true),
            ConstructToggleControl("SocketTrayEnabled", "Socket Rail & Impact Wrench", "Tools", true),
        };
        Spec.ColourChannels = {
            ConstructColourChannel("CabinetPaint", "Cherry Red Enamel", { 0.76f, 0.11f, 0.12f }, 0.30f, 0.22f, 0.0f, "CarFlakeRuby"),
            ConstructColourChannel("DrawerPullChrome", "Chrome Pulls & Handle", { 0.88f, 0.90f, 0.93f }, 0.95f, 0.12f, 0.0f, "ClassAChrome"),
            ConstructColourChannel("TopRubberMat", "Work Mat & Tray", { 0.11f, 0.11f, 0.13f }, 0.04f, 0.76f, 0.0f, "VulcanRubber"),
            ConstructColourChannel("CasterRubber", "Swivel Casters", { 0.10f, 0.10f, 0.11f }, 0.02f, 0.80f, 0.0f, "VulcanRubber"),
            ConstructColourChannel("ToolAccent", "Impact Wrench Housing", { 0.84f, 0.15f, 0.14f }, 0.22f, 0.28f, 0.0f, "CarFlakeRuby", "SocketTrayEnabled", true),
        };
        break;

    case SolidArcPropOrdinal::PitToolCart:
        Spec.Controls = {
            ConstructScalarControl("CartWidth", "Cart Width", "Frame", "m", 1.55, 0.95, 2.20, 0.02),
            ConstructScalarControl("CartDepth", "Cart Depth", "Frame", "m", 0.72, 0.45, 1.00, 0.02),
            ConstructScalarControl("CartHeight", "Cart Height", "Frame", "m", 0.94, 0.72, 1.15, 0.02),
            ConstructToggleControl("TopToolboxEnabled", "Top Deck Toolboxes", "Loadout", true),
            ConstructToggleControl("SpareTiresEnabled", "Stacked Spare Tires", "Loadout", true),
            ConstructToggleControl("FuelCanEnabled", "Side Alloy Fuel Jug", "Loadout", true),
        };
        Spec.ColourChannels = {
            ConstructColourChannel("FrameChrome", "Chrome Cart Frame", { 0.86f, 0.88f, 0.91f }, 0.94f, 0.15f, 0.0f, "ClassAChrome"),
            ConstructColourChannel("ToolboxRed", "Mechanic Toolboxes", { 0.77f, 0.11f, 0.12f }, 0.28f, 0.24f, 0.0f, "CarFlakeRuby", "TopToolboxEnabled", true),
            ConstructColourChannel("TireRubber", "Motorsport Slicks", { 0.10f, 0.10f, 0.11f }, 0.02f, 0.82f, 0.0f, "VulcanRubber"),
            ConstructColourChannel("WheelRim", "Forged Alloy Rims", { 0.74f, 0.76f, 0.80f }, 0.90f, 0.20f, 0.0f, "CncAluminium", "SpareTiresEnabled", true),
            ConstructColourChannel("FuelCanSilver", "Alloy Race Fuel Jug", { 0.78f, 0.80f, 0.83f }, 0.85f, 0.24f, 0.0f, "BrushedSteel", "FuelCanEnabled", true),
        };
        break;

    case SolidArcPropOrdinal::PitWorkbench:
        Spec.Controls = {
            ConstructScalarControl("BenchWidth", "Bench Width", "Bench", "m", 2.25, 1.20, 3.20, 0.04),
            ConstructScalarControl("BenchDepth", "Bench Depth", "Bench", "m", 0.82, 0.55, 1.15, 0.02),
            ConstructScalarControl("BenchHeight", "Worktop Height", "Bench", "m", 0.94, 0.78, 1.12, 0.02),
            ConstructToggleControl("PegboardEnabled", "Tool Pegboard & Rack", "Pegboard", true),
            ConstructToggleControl("OverheadLightEnabled", "Overhead LED Worklight", "Pegboard", true, "PegboardEnabled", true),
            ConstructToggleControl("BenchViseEnabled", "Cast Vise & Carry Box", "Accessories", true),
            ConstructToggleControl("OilDrumEnabled", "Side 55-Gallon Oil Drum", "Accessories", true),
        };
        Spec.ColourChannels = {
            ConstructColourChannel("TimberTop", "Butcher-Block Timber", { 0.62f, 0.42f, 0.24f }, 0.04f, 0.54f, 0.0f, "Clay"),
            ConstructColourChannel("SteelFrame", "Heavy Steel Frame", { 0.20f, 0.23f, 0.27f }, 0.72f, 0.36f, 0.0f, "GunmetalAnodized"),
            ConstructColourChannel("ToolRed", "Vise, Drum & Handles", { 0.76f, 0.12f, 0.12f }, 0.28f, 0.24f, 0.0f, "CarFlakeRuby"),
            ConstructColourChannel("ChromeHardware", "Wrenches & Vise Bar", { 0.86f, 0.88f, 0.92f }, 0.94f, 0.14f, 0.0f, "ClassAChrome"),
            ConstructColourChannel("DrumAccent", "Oil Drum Safety Bands", { 0.91f, 0.72f, 0.10f }, 0.18f, 0.28f, 0.0f, "TurnedBrass", "OilDrumEnabled", true),
            ConstructColourChannel("LightDiffuser", "LED Worklight Strip", { 0.96f, 0.97f, 1.00f }, 0.02f, 0.18f, 1.60f, "Ceramic", "OverheadLightEnabled", true),
        };
        break;

    case SolidArcPropOrdinal::AirCompressorCart:
        Spec.Controls = {
            ConstructScalarControl("TankHeight", "Tank Height", "Compressor", "m", 1.48, 0.90, 1.95, 0.02),
            ConstructScalarControl("TankRadius", "Tank Radius", "Compressor", "m", 0.28, 0.18, 0.40, 0.01),
            ConstructToggleControl("CoiledHoseEnabled", "Pneumatic Air Hose", "Compressor", true),
            ConstructToggleControl("WeldingBottleCartEnabled", "Twin Gas Cylinder Cart", "Gas Cart", true),
        };
        Spec.ColourChannels = {
            ConstructColourChannel("TankPaint", "Pressure Tank Paint", { 0.77f, 0.12f, 0.13f }, 0.32f, 0.22f, 0.0f, "CarFlakeRuby"),
            ConstructColourChannel("MotorHousing", "Motor & Frame Steel", { 0.18f, 0.20f, 0.24f }, 0.70f, 0.36f, 0.0f, "GunmetalAnodized"),
            ConstructColourChannel("HoseAccent", "Pneumatic Coiled Hose", { 0.92f, 0.74f, 0.11f }, 0.08f, 0.38f, 0.0f, "TurnedBrass", "CoiledHoseEnabled", true),
            ConstructColourChannel("NitrogenCylinder", "Nitrogen Bottle Blue", { 0.18f, 0.52f, 0.86f }, 0.30f, 0.24f, 0.0f, "CarFlakeBlue", "WeldingBottleCartEnabled", true),
            ConstructColourChannel("ArgonCylinder", "Argon Bottle Yellow", { 0.90f, 0.70f, 0.12f }, 0.30f, 0.24f, 0.0f, "TurnedBrass", "WeldingBottleCartEnabled", true),
            ConstructColourChannel("ChromeFittings", "Valves & Gauges", { 0.88f, 0.90f, 0.93f }, 0.95f, 0.14f, 0.0f, "ClassAChrome"),
        };
        break;

    case SolidArcPropOrdinal::MotorsportTireRack:
        Spec.Controls = {
            ConstructScalarControl("RackWidth", "Rack Width", "Rack", "m", 2.40, 1.40, 3.60, 0.05),
            ConstructScalarControl("RackHeight", "Rack Height", "Rack", "m", 1.95, 1.20, 2.60, 0.05),
            ConstructIntegerControl("TierCount", "Storage Tiers", "Rack", 2, 1, 3),
            ConstructIntegerControl("TiresPerTier", "Tires Per Tier", "Rack", 5, 2, 7),
            ConstructToggleControl("FloorJackEnabled", "Racing Jack & Stands", "Accessories", true),
        };
        Spec.ColourChannels = {
            ConstructColourChannel("FrameSteel", "Steel Upright Posts", { 0.24f, 0.27f, 0.32f }, 0.72f, 0.35f, 0.0f, "GunmetalAnodized"),
            ConstructColourChannel("RailAccent", "Safety Rails & Stands", { 0.91f, 0.72f, 0.10f }, 0.18f, 0.28f, 0.0f, "TurnedBrass"),
            ConstructColourChannel("TireRubber", "Racing Slick Rubber", { 0.10f, 0.10f, 0.11f }, 0.02f, 0.82f, 0.0f, "VulcanRubber"),
            ConstructColourChannel("RimAlloy", "Forged Alloy Rims", { 0.76f, 0.78f, 0.82f }, 0.90f, 0.18f, 0.0f, "CncAluminium"),
            ConstructColourChannel("JackPaint", "Low-Profile Jack Body", { 0.78f, 0.12f, 0.12f }, 0.32f, 0.22f, 0.0f, "CarFlakeRuby", "FloorJackEnabled", true),
        };
        break;

    case SolidArcPropOrdinal::TelemetryDiagCabinet:
        Spec.Controls = {
            ConstructScalarControl("CabinetWidth", "Tower Width", "Cabinet", "m", 1.16, 0.75, 1.60, 0.02),
            ConstructScalarControl("CabinetDepth", "Tower Depth", "Cabinet", "m", 0.84, 0.55, 1.15, 0.02),
            ConstructScalarControl("CabinetHeight", "Tower Height", "Cabinet", "m", 1.64, 1.10, 2.10, 0.02),
            ConstructIntegerControl("DrawerCount", "Storage Drawers", "Cabinet", 4, 2, 6),
            ConstructToggleControl("TelemetryScreenEnabled", "Recessed Telemetry Screen", "Display", true),
        };
        Spec.ColourChannels = {
            ConstructColourChannel("CabinetPaint", "Cabinet Red Enamel", { 0.76f, 0.11f, 0.12f }, 0.30f, 0.22f, 0.0f, "CarFlakeRuby"),
            ConstructColourChannel("ScreenDisplay", "Telemetry Screen Glow", { 0.15f, 0.62f, 0.94f }, 0.05f, 0.12f, 1.40f, "CarFlakeBlue", "TelemetryScreenEnabled", true),
            ConstructColourChannel("ChromeHandles", "Drawer Pulls", { 0.88f, 0.90f, 0.93f }, 0.95f, 0.14f, 0.0f, "ClassAChrome"),
            ConstructColourChannel("CasterRubber", "Swivel Casters", { 0.10f, 0.10f, 0.11f }, 0.02f, 0.80f, 0.0f, "VulcanRubber"),
        };
        break;

    case SolidArcPropOrdinal::CableProtectorRamp:
        Spec.Controls = {
            ConstructScalarControl("RampLength", "Ramp Length", "Ramp", "m", 1.90, 0.80, 4.00, 0.05),
            ConstructScalarControl("RampWidth", "Ramp Width", "Ramp", "m", 0.52, 0.32, 0.85, 0.02),
            ConstructScalarControl("RampHeight", "Ramp Height", "Ramp", "m", 0.068, 0.040, 0.120, 0.004),
            ConstructIntegerControl("ChannelCount", "Cable Channel Ribs", "Ramp", 3, 1, 5),
            ConstructToggleControl("HighVisLidEnabled", "Safety Yellow Hinged Lid", "Lid", true),
        };
        Spec.ColourChannels = {
            ConstructColourChannel("RampRubber", "Heavy Vulcanized Base", { 0.11f, 0.11f, 0.12f }, 0.02f, 0.80f, 0.0f, "VulcanRubber"),
            ConstructColourChannel("LidSafetyYellow", "Safety Yellow Lid", { 0.92f, 0.74f, 0.10f }, 0.10f, 0.34f, 0.0f, "TurnedBrass", "HighVisLidEnabled", true),
        };
        break;

    case SolidArcPropOrdinal::ModularCeilingTruss:
        Spec.Controls = {
            ConstructScalarControl("SpanLength", "Truss Span Length", "Truss", "m", 4.00, 1.00, 12.00, 0.20),
            ConstructScalarControl("TrussWidth", "Cross-Section Width", "Truss", "m", 0.38, 0.22, 0.60, 0.02),
            ConstructScalarControl("TrussHeight", "Cross-Section Height", "Truss", "m", 0.38, 0.22, 0.60, 0.02),
            ConstructIntegerControl("BayCount", "Structural Bays", "Truss", 6, 2, 16),
            ConstructScalarControl("ChordRadius", "Main Chord Radius", "Truss", "m", 0.024, 0.014, 0.042, 0.002),
            ConstructToggleControl("DiagonalBracingEnabled", "Warren Diagonal Bracing", "Truss", true),
        };
        Spec.ColourChannels = {
            ConstructColourChannel("TrussAlloy", "Brushed Aluminum Truss", { 0.76f, 0.78f, 0.82f }, 0.92f, 0.20f, 0.0f, "CncAluminium"),
            ConstructColourChannel("CouplerChrome", "Spigot Couplers", { 0.88f, 0.90f, 0.94f }, 0.96f, 0.12f, 0.0f, "ClassAChrome"),
        };
        break;

    case SolidArcPropOrdinal::Count:
        break;
    }

    return Spec;
}

SketcherDocument ConstructSolidArcPropDocumentWithSpec(
    const ModularComponentSpecification& Specification,
    std::string&                         OutFailureDiagnostic)
{
    RegisterAllSolidArcPropGenerators();
    SketcherDocument Document = CreateSketcherDocument(
        Specification.ComponentTitle.empty() ? Specification.ComponentIdentifier : Specification.ComponentTitle);
    Document.ModularComponent = Specification;
    Document.ModularComponent.ActiveCondition = true;

    if (!RebuildModularComponentDocument(Document, OutFailureDiagnostic))
    {
        if (OutFailureDiagnostic.empty())
        {
            OutFailureDiagnostic = "Failed to build modular SolidArc prop: " + Specification.GeneratorKey;
        }
    }
    return Document;
}

SketcherDocument ConstructSolidArcPropDocument(SolidArcPropOrdinal Ordinal, std::string& OutFailureDiagnostic)
{
    return ConstructSolidArcPropDocumentWithSpec(ConstructDefaultPropSpecification(Ordinal), OutFailureDiagnostic);
}

} // namespace Frontier::Workspaces::Sketcher
