/*============================================================================================================================================
                                                     SOLIDARCMODULARPROPS.CPP
============================================================================================================================================*/
// 🧩 Parametric SolidArc B-rep CAD authoring suite for modular architectural components and all studio/garage procedural props

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcModularProps.h"

#include "Engine/Workspaces/ParametricSketcher/Document/SketcherScene.h"

#include <algorithm>
#include <cmath>
#include <mutex>
#include <numbers>
#include <string>
#include <utility>
#include <vector>

namespace Frontier::Workspaces::Sketcher
{

namespace
{

using namespace Frontier::GeometrySpace::Parametric;

constexpr double PiReading    = std::numbers::pi;
constexpr double TwoPiReading = 2.0 * std::numbers::pi;
constexpr double DegToRad     = std::numbers::pi / 180.0;

//------------------------------------------------------------------------------------------------------------------------
//                                               DESCRIPTOR REPOSITORY
//------------------------------------------------------------------------------------------------------------------------

constexpr std::array<ModularPropDescriptor, static_cast<std::size_t>(ModularPropOrdinal::Count)> ModularPropDescriptors {{
    {
        ModularPropOrdinal::ModularStair,
        "ModularStair",
        "Modular Stair",
        "Architectural",
        "ModularComponents/ModularStair.solidarc",
        "SolidArc.ModularStair",
        "Configurable B-rep stair with rounded treads, optional risers, sloped steel stringers, conditional tubular railings & 4 colour channels",
        -0.96,
        0.38
    },
    {
        ModularPropOrdinal::TetherWorkstation,
        "TetherWorkstation",
        "Tether Workstation",
        "CrewEquipment",
        "Props/TetherWorkstation.solidarc",
        "SolidArc.TetherWorkstation",
        "Hairpin-leg studio tether desk, CNC calibration laptop, ribbed Pelican flight cases & coiled floor cable",
        -0.92,
        0.40
    },
    {
        ModularPropOrdinal::GripCasesPack,
        "GripCasesPack",
        "Grip Cases Pack",
        "CrewEquipment",
        "Props/GripCasesPack.solidarc",
        "SolidArc.GripCasesPack",
        "Molded-rib Pelican flight cases, upright grip equipment case with chrome handle & coiled power cable",
        -0.86,
        0.44
    },
    {
        ModularPropOrdinal::StudioWindFan,
        "StudioWindFan",
        "Studio Wind Fan",
        "CrewEquipment",
        "Props/StudioWindFan.solidarc",
        "SolidArc.StudioWindFan",
        "Wheeled cinema wind blower with hollow revolved drum shroud, 5 pitched impeller blades, safety grilles, U-yoke & DMX pack",
        -0.98,
        0.28
    },
    {
        ModularPropOrdinal::HydraulicCarLift,
        "HydraulicCarLift",
        "Hydraulic 4-Post Car Lift",
        "GarageEquipment",
        "Props/HydraulicCarLift.solidarc",
        "SolidArc.HydraulicCarLift",
        "Four-post hydraulic motorsport lift with flanged columns, chrome rams, dual runway decks, approach ramps & hydraulic power unit",
        -0.92,
        0.34
    },
    {
        ModularPropOrdinal::DoubleBankToolChest,
        "DoubleBankToolChest",
        "Double-Bank Tool Chest",
        "GarageEquipment",
        "Props/DoubleBankToolChest.solidarc",
        "SolidArc.DoubleBankToolChest",
        "Rolling 10-drawer double-bank cherry-red cabinet, rubber top mat, open-lid machinist hutch, socket rail & pneumatic impact wrench",
        -1.02,
        0.34
    },
    {
        ModularPropOrdinal::RollingToolCart,
        "RollingToolCart",
        "Rolling Tool Cart",
        "GarageEquipment",
        "Props/RollingToolCart.solidarc",
        "SolidArc.RollingToolCart",
        "Two-tier chrome service trolley, casters, tubular push handle, 4-drawer upper chest, stacked spare racing slicks & oil can",
        -0.96,
        0.34
    },
    {
        ModularPropOrdinal::MechanicWorkbench,
        "MechanicWorkbench",
        "Mechanic Workbench",
        "GarageEquipment",
        "Props/MechanicWorkbench.solidarc",
        "SolidArc.MechanicWorkbench",
        "Laminated butcher-block workbench, perforated pegboard, overhead LED hood, hanging tools, cast bench vise & banded oil drum",
        -1.04,
        0.32
    },
    {
        ModularPropOrdinal::AirCompressorCart,
        "AirCompressorCart",
        "Air Compressor & Welding Cart",
        "GarageEquipment",
        "Props/AirCompressorCart.solidarc",
        "SolidArc.AirCompressorCart",
        "Domed 80-gallon vertical steel pressure tank, twin-cylinder pump head, coiled air hose & twin-cylinder welding bottle cart",
        -0.94,
        0.30
    },
    {
        ModularPropOrdinal::RacingTireRack,
        "RacingTireRack",
        "Racing Slick Tire Rack",
        "GarageEquipment",
        "Props/RacingTireRack.solidarc",
        "SolidArc.RacingTireRack",
        "Two-tier tubular motorsport tire rack, 10 thick-rimmed racing slicks, low-profile hydraulic floor jack & pyramid jack stands",
        -0.98,
        0.32
    },
    {
        ModularPropOrdinal::DiagnosticCabinet,
        "DiagnosticCabinet",
        "Diagnostic Telemetry Cabinet",
        "GarageEquipment",
        "Props/DiagnosticCabinet.solidarc",
        "SolidArc.DiagnosticCabinet",
        "Rolling motorsport pit telemetry cabinet with hooded diagnostic display screen, 4 full-width chrome drawer pulls & swivel casters",
        -1.02,
        0.32
    },
    {
        ModularPropOrdinal::FloorCableRamp,
        "FloorCableRamp",
        "Floor Cable Ramp",
        "GarageEquipment",
        "Props/FloorCableRamp.solidarc",
        "SolidArc.FloorCableRamp",
        "Trapezoidal chamfered rubber cable protector ramp with hinged safety-yellow tread lids & routed shop air hoses",
        -0.88,
        0.48
    },
}};

//------------------------------------------------------------------------------------------------------------------------
//                                           SCHEMA BUILDER HELPERS
//------------------------------------------------------------------------------------------------------------------------

[[nodiscard]] ModularControlSpecification ConstructScalarControl(
    std::string Identifier,
    std::string Label,
    std::string GroupLabel,
    std::string UnitLabel,
    double      DefaultReading,
    double      MinimumReading,
    double      MaximumReading,
    double      StepIncrement,
    std::string ConditionIdentifier = {},
    bool        ConditionToggle     = true)
{
    ModularControlSpecification Spec {};
    Spec.Identifier                 = std::move(Identifier);
    Spec.Label                      = std::move(Label);
    Spec.GroupLabel                 = std::move(GroupLabel);
    Spec.UnitLabel                  = std::move(UnitLabel);
    Spec.Category                   = ModularControlCategory::Scalar;
    Spec.NumericReading             = DefaultReading;
    Spec.DefaultReading             = DefaultReading;
    Spec.MinimumReading             = MinimumReading;
    Spec.MaximumReading             = MaximumReading;
    Spec.StepIncrement              = StepIncrement;
    Spec.ConditionControlIdentifier = std::move(ConditionIdentifier);
    Spec.ConditionRequiredToggle    = ConditionToggle;
    return Spec;
}

[[nodiscard]] ModularControlSpecification ConstructIntegerControl(
    std::string Identifier,
    std::string Label,
    std::string GroupLabel,
    int32_t     DefaultReading,
    int32_t     MinimumReading,
    int32_t     MaximumReading,
    std::string ConditionIdentifier = {},
    bool        ConditionToggle     = true)
{
    ModularControlSpecification Spec {};
    Spec.Identifier                 = std::move(Identifier);
    Spec.Label                      = std::move(Label);
    Spec.GroupLabel                 = std::move(GroupLabel);
    Spec.Category                   = ModularControlCategory::Integer;
    Spec.NumericReading             = static_cast<double>(DefaultReading);
    Spec.DefaultReading             = static_cast<double>(DefaultReading);
    Spec.MinimumReading             = static_cast<double>(MinimumReading);
    Spec.MaximumReading             = static_cast<double>(MaximumReading);
    Spec.StepIncrement              = 1.0;
    Spec.ConditionControlIdentifier = std::move(ConditionIdentifier);
    Spec.ConditionRequiredToggle    = ConditionToggle;
    return Spec;
}

[[nodiscard]] ModularControlSpecification ConstructToggleControl(
    std::string Identifier,
    std::string Label,
    std::string GroupLabel,
    bool        DefaultToggle,
    std::string ConditionIdentifier = {},
    bool        ConditionToggle     = true)
{
    ModularControlSpecification Spec {};
    Spec.Identifier                 = std::move(Identifier);
    Spec.Label                      = std::move(Label);
    Spec.GroupLabel                 = std::move(GroupLabel);
    Spec.Category                   = ModularControlCategory::Toggle;
    Spec.ToggleEnabled              = DefaultToggle;
    Spec.DefaultToggle              = DefaultToggle;
    Spec.ConditionControlIdentifier = std::move(ConditionIdentifier);
    Spec.ConditionRequiredToggle    = ConditionToggle;
    return Spec;
}

[[nodiscard]] ModularControlSpecification ConstructChoiceControl(
    std::string              Identifier,
    std::string              Label,
    std::string              GroupLabel,
    std::vector<std::string> ChoiceLabels,
    int32_t                  DefaultChoiceIndex,
    std::string              ConditionIdentifier = {},
    bool                     ConditionToggle     = true)
{
    ModularControlSpecification Spec {};
    Spec.Identifier                 = std::move(Identifier);
    Spec.Label                      = std::move(Label);
    Spec.GroupLabel                 = std::move(GroupLabel);
    Spec.Category                   = ModularControlCategory::Choice;
    Spec.ChoiceLabels               = std::move(ChoiceLabels);
    Spec.ChoiceIndex                = DefaultChoiceIndex;
    Spec.DefaultChoiceIndex         = DefaultChoiceIndex;
    Spec.ConditionControlIdentifier = std::move(ConditionIdentifier);
    Spec.ConditionRequiredToggle    = ConditionToggle;
    return Spec;
}

[[nodiscard]] ModularColourChannelSpecification ConstructColourChannel(
    std::string              Identifier,
    std::string              Label,
    std::array<float, 4>     SrgbColour,
    float                    MetallicFactor,
    float                    RoughnessFactor,
    float                    ClearcoatFactor,
    std::string              MatcapFallback,
    std::vector<std::string> TargetBodyCaptions)
{
    ModularColourChannelSpecification Channel {};
    Channel.Identifier         = std::move(Identifier);
    Channel.Label              = std::move(Label);
    Channel.SrgbColour         = SrgbColour;
    Channel.MetallicFactor     = MetallicFactor;
    Channel.RoughnessFactor    = RoughnessFactor;
    Channel.ClearcoatFactor    = ClearcoatFactor;
    Channel.MatcapFallback     = std::move(MatcapFallback);
    Channel.TargetBodyCaptions = std::move(TargetBodyCaptions);
    return Channel;
}

//------------------------------------------------------------------------------------------------------------------------
//                                         ORTHONORMAL SKETCH BASIS CONSTRUCTORS
//------------------------------------------------------------------------------------------------------------------------

[[nodiscard]] OrthonormalBasis ConstructBasisXY(Vector3 Origin) noexcept
{
    OrthonormalBasis Basis {};
    Basis.Origin = Origin;
    Basis.XAxis  = { 1.0, 0.0, 0.0 };
    Basis.YAxis  = { 0.0, 1.0, 0.0 };
    Basis.ZAxis  = { 0.0, 0.0, 1.0 };
    return Basis;
}

[[nodiscard]] OrthonormalBasis ConstructBasisXZ(Vector3 Origin) noexcept
{
    OrthonormalBasis Basis {};
    Basis.Origin = Origin;
    Basis.XAxis  = { 1.0, 0.0, 0.0 };
    Basis.YAxis  = { 0.0, 0.0, 1.0 };
    Basis.ZAxis  = { 0.0, -1.0, 0.0 };
    return Basis;
}

[[nodiscard]] OrthonormalBasis ConstructBasisYZ(Vector3 Origin) noexcept
{
    OrthonormalBasis Basis {};
    Basis.Origin = Origin;
    Basis.XAxis  = { 0.0, 1.0, 0.0 };
    Basis.YAxis  = { 0.0, 0.0, 1.0 };
    Basis.ZAxis  = { 1.0, 0.0, 0.0 };
    return Basis;
}

[[nodiscard]] OrthonormalBasis ConstructCustomBasis(Vector3 Origin, Vector3 AxisX, Vector3 AxisY) noexcept
{
    OrthonormalBasis Basis {};
    Basis.Origin = Origin;
    Basis.XAxis  = Normalize(AxisX);
    Basis.YAxis  = Normalize(AxisY - Basis.XAxis * Dot(AxisY, Basis.XAxis));
    Basis.ZAxis  = Normalize(Cross(Basis.XAxis, Basis.YAxis));
    return Basis;
}

//------------------------------------------------------------------------------------------------------------------------
//                                            ATOMIC B-REP AUTHORING RECORDER
//------------------------------------------------------------------------------------------------------------------------

struct ModularPropRecorder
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

    [[nodiscard]] FeatureCombination ResolveCombination(FeatureCombination Requested) const noexcept
    {
        const bool AnySolidPresent = std::any_of(
            Document.Summary.Bodies.begin(),
            Document.Summary.Bodies.end(),
            [](const SketcherBodyFigures& Entry) { return !Entry.SheetCondition; });
        if (!AnySolidPresent && Requested == FeatureCombination::Separate)
        {
            return FeatureCombination::New;
        }
        if (AnySolidPresent && Requested == FeatureCombination::New)
        {
            return FeatureCombination::Separate;
        }
        return Requested;
    }

    void CaptionBody(const std::string& BodyKey, const std::string& CaptionText, const std::string& FallbackMatcap = "GunmetalAnodized")
    {
        if (!HealthyCondition || BodyKey.empty())
        {
            return;
        }
        Document.Captions[BodyKey] = CaptionText;
        for (SketcherBodyFigures& Entry : Document.Summary.Bodies)
        {
            if (Entry.Key == BodyKey)
            {
                Entry.Caption = CaptionText;
            }
        }
        if (!FallbackMatcap.empty() && SketcherMatcapKnownCondition(Document.Appearance, FallbackMatcap))
        {
            Document.Appearance.BodyMatcaps[BodyKey] = FallbackMatcap;
        }
    }

    std::string ExtrudeRect(
        const OrthonormalBasis& Plane,
        double                  CenterU,
        double                  CenterV,
        double                  SpanU,
        double                  SpanV,
        double                  CornerRadius,
        SketchCornerShape       CornerShape,
        double                  Distance,
        FeatureCombination      Combination,
        const std::string&      TargetBody,
        const char*             ContextLabel)
    {
        if (!HealthyCondition)
        {
            return {};
        }
        SketcherDrawingRequest SketchReq {};
        SketchReq.Kind            = SketcherDrawingCategory::Rectangle;
        SketchReq.PlaneCondition  = true;
        SketchReq.Plane           = Plane;
        SketchReq.CentreCondition = true;
        SketchReq.FillCondition   = true;
        SketchReq.Points          = {
            { CenterU, CenterV },
            { CenterU + 0.5 * SpanU, CenterV + 0.5 * SpanV },
        };
        if (!RecordOutcome(DrawSketcherSketch(Document, SketchReq), ContextLabel))
        {
            return {};
        }
        const std::string SketchLabel = LatestStepLabel();
        const double SafeCorner = std::min(CornerRadius, 0.42 * std::min(SpanU, SpanV));
        if (SafeCorner > 1.0e-4)
        {
            SketcherCornerRequest CornerReq {};
            CornerReq.Sketches = { SketchLabel };
            CornerReq.Size     = SafeCorner;
            CornerReq.Shape    = CornerShape;
            if (!RecordOutcome(CutSketcherSketchCorners(Document, CornerReq), ContextLabel))
            {
                return {};
            }
        }
        const FeatureCombination Effective = ResolveCombination(Combination);
        const std::string EffectiveTarget  = (Effective == FeatureCombination::New || Effective == FeatureCombination::Separate)
                                               ? std::string{}
                                               : TargetBody;
        if (!RecordOutcome(ExtrudeSketcherSketch(Document, SketchLabel, Distance, Effective, EffectiveTarget), ContextLabel))
        {
            return {};
        }
        return (Effective == FeatureCombination::New || Effective == FeatureCombination::Separate) ? LatestBodyKey() : TargetBody;
    }

    std::string ExtrudeCircle(
        const OrthonormalBasis& Plane,
        double                  CenterU,
        double                  CenterV,
        double                  Radius,
        double                  Distance,
        FeatureCombination      Combination,
        const std::string&      TargetBody,
        const char*             ContextLabel)
    {
        if (!HealthyCondition)
        {
            return {};
        }
        SketcherDrawingRequest SketchReq {};
        SketchReq.Kind            = SketcherDrawingCategory::Circle;
        SketchReq.PlaneCondition  = true;
        SketchReq.Plane           = Plane;
        SketchReq.CentreCondition = true;
        SketchReq.FillCondition   = true;
        SketchReq.Points          = {
            { CenterU, CenterV },
            { CenterU + Radius, CenterV },
        };
        if (!RecordOutcome(DrawSketcherSketch(Document, SketchReq), ContextLabel))
        {
            return {};
        }
        const std::string SketchLabel      = LatestStepLabel();
        const FeatureCombination Effective = ResolveCombination(Combination);
        const std::string EffectiveTarget  = (Effective == FeatureCombination::New || Effective == FeatureCombination::Separate)
                                               ? std::string{}
                                               : TargetBody;
        if (!RecordOutcome(ExtrudeSketcherSketch(Document, SketchLabel, Distance, Effective, EffectiveTarget), ContextLabel))
        {
            return {};
        }
        return (Effective == FeatureCombination::New || Effective == FeatureCombination::Separate) ? LatestBodyKey() : TargetBody;
    }

    std::string ExtrudeCylinderBetween(
        Vector3            StartPoint,
        Vector3            EndPoint,
        double             Radius,
        FeatureCombination Combination,
        const std::string& TargetBody,
        const char*        ContextLabel)
    {
        if (!HealthyCondition)
        {
            return {};
        }
        const Vector3 Delta = EndPoint - StartPoint;
        const double  Len   = Length(Delta);
        if (Len < 1.0e-5)
        {
            return TargetBody;
        }
        const Vector3 AxisZ = Delta * (1.0 / Len);
        const Vector3 Seed  = (std::fabs(AxisZ.Z) < 0.9) ? Vector3{ 0.0, 0.0, 1.0 } : Vector3{ 1.0, 0.0, 0.0 };
        const Vector3 AxisX = Normalize(Cross(Seed, AxisZ));
        const Vector3 AxisY = Normalize(Cross(AxisZ, AxisX));
        OrthonormalBasis Plane {};
        Plane.Origin = StartPoint;
        Plane.XAxis  = AxisX;
        Plane.YAxis  = AxisY;
        Plane.ZAxis  = AxisZ;
        return ExtrudeCircle(Plane, 0.0, 0.0, Radius, Len, Combination, TargetBody, ContextLabel);
    }

    std::string ExtrudePolygon(
        const OrthonormalBasis&     Plane,
        const std::vector<Vector2>& Contour,
        double                      CornerRadius,
        SketchCornerShape           CornerShape,
        double                      Distance,
        FeatureCombination          Combination,
        const std::string&          TargetBody,
        const char*                 ContextLabel)
    {
        if (!HealthyCondition)
        {
            return {};
        }
        SketcherDrawingRequest SketchReq {};
        SketchReq.Kind            = SketcherDrawingCategory::Line;
        SketchReq.PlaneCondition  = true;
        SketchReq.Plane           = Plane;
        SketchReq.ClosedCondition = true;
        SketchReq.FillCondition   = true;
        SketchReq.Points          = Contour;
        if (!RecordOutcome(DrawSketcherSketch(Document, SketchReq), ContextLabel))
        {
            return {};
        }
        const std::string SketchLabel = LatestStepLabel();
        if (CornerRadius > 1.0e-4)
        {
            SketcherCornerRequest CornerReq {};
            CornerReq.Sketches = { SketchLabel };
            CornerReq.Size     = CornerRadius;
            CornerReq.Shape    = CornerShape;
            if (!RecordOutcome(CutSketcherSketchCorners(Document, CornerReq), ContextLabel))
            {
                return {};
            }
        }
        const FeatureCombination Effective = ResolveCombination(Combination);
        const std::string EffectiveTarget  = (Effective == FeatureCombination::New || Effective == FeatureCombination::Separate)
                                               ? std::string{}
                                               : TargetBody;
        if (!RecordOutcome(ExtrudeSketcherSketch(Document, SketchLabel, Distance, Effective, EffectiveTarget), ContextLabel))
        {
            return {};
        }
        return (Effective == FeatureCombination::New || Effective == FeatureCombination::Separate) ? LatestBodyKey() : TargetBody;
    }

    std::string RevolveMeridian(
        const OrthonormalBasis&     MeridianPlane,
        const std::vector<Vector2>& MeridianPoints,
        double                      AngleRadians,
        FeatureCombination          Combination,
        const std::string&          TargetBody,
        const char*                 ContextLabel)
    {
        if (!HealthyCondition)
        {
            return {};
        }
        SketcherDrawingRequest SketchReq {};
        SketchReq.Kind            = SketcherDrawingCategory::Line;
        SketchReq.PlaneCondition  = true;
        SketchReq.Plane           = MeridianPlane;
        SketchReq.ClosedCondition = true;
        SketchReq.FillCondition   = true;
        SketchReq.Points          = MeridianPoints;
        if (!RecordOutcome(DrawSketcherSketch(Document, SketchReq), ContextLabel))
        {
            return {};
        }
        const std::string SketchLabel = LatestStepLabel();
        SketcherRevolveAxis Axis {};
        Axis.Line      = -1;
        Axis.Origin    = { 0.0, 0.0 };
        Axis.Direction = { 0.0, 1.0 };

        const FeatureCombination Effective = ResolveCombination(Combination);
        const std::string EffectiveTarget  = (Effective == FeatureCombination::New || Effective == FeatureCombination::Separate)
                                               ? std::string{}
                                               : TargetBody;
        if (!RecordOutcome(RevolveSketcherSketch(Document, SketchLabel, Axis, AngleRadians, Effective, EffectiveTarget), ContextLabel))
        {
            return {};
        }
        return (Effective == FeatureCombination::New || Effective == FeatureCombination::Separate) ? LatestBodyKey() : TargetBody;
    }

    std::string RevolveTorusRing(
        const OrthonormalBasis& MeridianPlane,
        double                  MajorRadius,
        double                  AxialOffset,
        double                  TubeRadius,
        double                  AngleRadians,
        FeatureCombination      Combination,
        const std::string&      TargetBody,
        const char*             ContextLabel)
    {
        if (!HealthyCondition)
        {
            return {};
        }
        SketcherDrawingRequest SketchReq {};
        SketchReq.Kind            = SketcherDrawingCategory::Circle;
        SketchReq.PlaneCondition  = true;
        SketchReq.Plane           = MeridianPlane;
        SketchReq.CentreCondition = true;
        SketchReq.FillCondition   = true;
        SketchReq.Points          = {
            { MajorRadius, AxialOffset },
            { MajorRadius + TubeRadius, AxialOffset },
        };
        if (!RecordOutcome(DrawSketcherSketch(Document, SketchReq), ContextLabel))
        {
            return {};
        }
        const std::string SketchLabel = LatestStepLabel();
        SketcherRevolveAxis Axis {};
        Axis.Line      = -1;
        Axis.Origin    = { 0.0, 0.0 };
        Axis.Direction = { 0.0, 1.0 };

        const FeatureCombination Effective = ResolveCombination(Combination);
        const std::string EffectiveTarget  = (Effective == FeatureCombination::New || Effective == FeatureCombination::Separate)
                                               ? std::string{}
                                               : TargetBody;
        if (!RecordOutcome(RevolveSketcherSketch(Document, SketchLabel, Axis, AngleRadians, Effective, EffectiveTarget), ContextLabel))
        {
            return {};
        }
        return (Effective == FeatureCombination::New || Effective == FeatureCombination::Separate) ? LatestBodyKey() : TargetBody;
    }

    std::string SweepBentPipe(
        const OrthonormalBasis&     PathPlane,
        const std::vector<Vector2>& Waypoints,
        double                      ElbowBendRadius,
        double                      TubeRadius,
        FeatureCombination          Combination,
        const std::string&          TargetBody,
        const char*                 ContextLabel)
    {
        if (!HealthyCondition || Waypoints.size() < 2u)
        {
            return {};
        }

        std::vector<Vector2> DenseChain {};
        DenseChain.push_back(Waypoints.front());
        const double SafeBend = std::max(ElbowBendRadius, 3.4 * TubeRadius);

        for (std::size_t Idx = 1u; Idx + 1u < Waypoints.size(); ++Idx)
        {
            const Vector2 Prev = Waypoints[Idx - 1u];
            const Vector2 Curr = Waypoints[Idx];
            const Vector2 Next = Waypoints[Idx + 1u];
            const Vector2 DirA = Prev - Curr;
            const Vector2 DirB = Next - Curr;
            const double  LenA = std::hypot(DirA.X, DirA.Y);
            const double  LenB = std::hypot(DirB.X, DirB.Y);
            if (LenA > 1.0e-6 && LenB > 1.0e-6)
            {
                const Vector2 UnitA    = DirA * (1.0 / LenA);
                const Vector2 UnitB    = DirB * (1.0 / LenB);
                const double  CosHalf  = std::clamp(0.5 * (1.0 + (UnitA.X * UnitB.X + UnitA.Y * UnitB.Y)), 1.0e-4, 0.9999);
                const double  SinHalf  = std::sqrt(std::max(1.0e-6, 1.0 - CosHalf));
                const double  TanHalf  = SinHalf / std::sqrt(CosHalf);
                const double  MaxTrim  = 0.44 * std::min(LenA, LenB);
                const double  TrimDist = std::min(MaxTrim, SafeBend / std::max(TanHalf, 0.15));
                const double  ActualR  = TrimDist * TanHalf;
                const Vector2 StartTan = Curr + UnitA * TrimDist;
                const Vector2 EndTan   = Curr + UnitB * TrimDist;
                const Vector2 Bisector = UnitA + UnitB;
                const double  BisLen   = std::hypot(Bisector.X, Bisector.Y);
                if (BisLen > 1.0e-6 && ActualR > 1.0e-4)
                {
                    const Vector2 Center = Curr + Bisector * ((ActualR / SinHalf) / BisLen);
                    const double  Ang0   = std::atan2(StartTan.Y - Center.Y, StartTan.X - Center.X);
                    double        DeltaA = std::atan2(EndTan.Y - Center.Y, EndTan.X - Center.X) - Ang0;
                    while (DeltaA > PiReading)  DeltaA -= TwoPiReading;
                    while (DeltaA < -PiReading) DeltaA += TwoPiReading;
                    for (int Step = 0; Step <= 6; ++Step)
                    {
                        const double Ang = Ang0 + DeltaA * (double(Step) / 6.0);
                        DenseChain.push_back({ Center.X + ActualR * std::cos(Ang), Center.Y + ActualR * std::sin(Ang) });
                    }
                }
                else
                {
                    DenseChain.push_back(Curr);
                }
            }
            else
            {
                DenseChain.push_back(Curr);
            }
        }
        DenseChain.push_back(Waypoints.back());

        std::vector<double> CumArc(DenseChain.size(), 0.0);
        for (std::size_t Idx = 1u; Idx < DenseChain.size(); ++Idx)
        {
            CumArc[Idx] = CumArc[Idx - 1u] + std::hypot(
                DenseChain[Idx].X - DenseChain[Idx - 1u].X,
                DenseChain[Idx].Y - DenseChain[Idx - 1u].Y);
        }
        const double TotalLen = CumArc.back();
        if (TotalLen < 1.0e-5)
        {
            return {};
        }

        constexpr int SampleCount = 11;
        std::vector<Vector2> UniformPts {};
        UniformPts.reserve(SampleCount);
        for (int S = 0; S < SampleCount; ++S)
        {
            const double TargetArc = TotalLen * (double(S) / double(SampleCount - 1));
            std::size_t Seg = 0u;
            while (Seg + 1u < CumArc.size() && CumArc[Seg + 1u] < TargetArc)
            {
                ++Seg;
            }
            if (Seg + 1u >= DenseChain.size())
            {
                UniformPts.push_back(DenseChain.back());
            }
            else
            {
                const double SegLen = std::max(1.0e-9, CumArc[Seg + 1u] - CumArc[Seg]);
                const double T      = std::clamp((TargetArc - CumArc[Seg]) / SegLen, 0.0, 1.0);
                UniformPts.push_back(DenseChain[Seg] * (1.0 - T) + DenseChain[Seg + 1u] * T);
            }
        }

        SketcherDrawingRequest SketchReq {};
        SketchReq.Kind            = (Waypoints.size() == 2u) ? SketcherDrawingCategory::Line : SketcherDrawingCategory::Curve;
        SketchReq.PlaneCondition  = true;
        SketchReq.Plane           = PathPlane;
        SketchReq.ClosedCondition = false;
        SketchReq.FillCondition   = false;
        SketchReq.Points          = (Waypoints.size() == 2u) ? Waypoints : std::move(UniformPts);
        if (!RecordOutcome(DrawSketcherSketch(Document, SketchReq), ContextLabel))
        {
            return {};
        }
        const std::string PathLabel        = LatestStepLabel();
        const FeatureCombination Effective = ResolveCombination(Combination);
        const std::string EffectiveTarget  = (Effective == FeatureCombination::New || Effective == FeatureCombination::Separate)
                                               ? std::string{}
                                               : TargetBody;
        if (!RecordOutcome(PipeSketcherPath(Document, PathLabel, TubeRadius, Effective, EffectiveTarget), ContextLabel))
        {
            return {};
        }
        return (Effective == FeatureCombination::New || Effective == FeatureCombination::Separate) ? LatestBodyKey() : TargetBody;
    }
};

void ResetDocumentForRebuild(SketcherDocument& Document, std::string_view Title)
{
    SketcherDocument Fresh = CreateSketcherDocument(std::string(Title));
    Fresh.ModularComponent = Document.ModularComponent;
    Document               = std::move(Fresh);
}

//------------------------------------------------------------------------------------------------------------------------
//                                  1. MODULAR STAIR (FLAGSHIP PARAMETRIC COMPONENT)
//------------------------------------------------------------------------------------------------------------------------

bool BuildModularStairDocument(SketcherDocument& Document, std::string& OutDiagnostic)
{
    const SolidArcModularComponent Schema = Document.ModularComponent;
    ResetDocumentForRebuild(Document, Schema.DisplayTitle.empty() ? "ModularStair" : Schema.DisplayTitle);
    ModularPropRecorder Rec { Document, OutDiagnostic };

    const double  StepLength          = RetrieveModularScalarReading(Schema, "StepLength", 1.20);
    const double  StepWidth           = RetrieveModularScalarReading(Schema, "StepWidth", 0.30);
    const double  StepThickness       = RetrieveModularScalarReading(Schema, "StepThickness", 0.055);
    const double  RiserHeight         = RetrieveModularScalarReading(Schema, "RiserHeight", 0.185);
    const int32_t StepCount           = std::clamp(RetrieveModularIntegerReading(Schema, "StepCount", 10), 2, 28);
    const bool    ClosedRisersEnabled = RetrieveModularToggleEnabled(Schema, "ClosedRisersEnabled", false);
    const bool    StringerEnabled     = RetrieveModularToggleEnabled(Schema, "StringerEnabled", true);
    const double  StringerWidth       = RetrieveModularScalarReading(Schema, "StringerWidth", 0.065);
    const double  StringerHeight      = RetrieveModularScalarReading(Schema, "StringerHeight", 0.24);
    const bool    RailingEnabled      = RetrieveModularToggleEnabled(Schema, "RailingEnabled", true);
    const double  RailingHeight       = RetrieveModularScalarReading(Schema, "RailingHeight", 0.95);
    const int32_t RailingSide         = RetrieveModularChoiceIndex(Schema, "RailingSide", 2); // 0=Left, 1=Right, 2=Both
    const double  PostRadius          = RetrieveModularScalarReading(Schema, "PostRadius", 0.020);
    const double  HandrailRadius      = RetrieveModularScalarReading(Schema, "HandrailRadius", 0.024);
    const bool    MidRailEnabled      = RetrieveModularToggleEnabled(Schema, "MidRailEnabled", true);

    const double TotalRun  = static_cast<double>(StepCount) * StepWidth;
    const double TotalRise = static_cast<double>(StepCount) * RiserHeight;
    const double HalfLen   = 0.5 * StepLength;
    const double Nosing    = std::min(0.024, 0.10 * StepWidth);

    // 1. Solid stair treads with rounded architectural nosings (each step rises cleanly in +Y / +Z)
    for (int32_t StepIdx = 0; StepIdx < StepCount; ++StepIdx)
    {
        const double RunStartY  = static_cast<double>(StepIdx) * StepWidth;
        const double TreadTopZ  = static_cast<double>(StepIdx + 1) * RiserHeight;
        const double TreadBaseZ = std::max(0.0, TreadTopZ - StepThickness);
        const double EffThick   = TreadTopZ - TreadBaseZ;
        const double EffDepth   = StepWidth + Nosing;
        const double CenterY    = RunStartY + 0.5 * StepWidth - 0.5 * Nosing;

        const std::string TreadKey = Rec.ExtrudeRect(
            ConstructBasisXY({ 0.0, CenterY, TreadBaseZ }),
            0.0,
            0.0,
            StepLength,
            EffDepth,
            std::min(0.012, 0.22 * EffThick),
            SketchCornerShape::Fillet,
            EffThick,
            FeatureCombination::Separate,
            {},
            "StairTread");
        Rec.CaptionBody(TreadKey, "StairTread_" + std::to_string(StepIdx + 1), "Clay");

        // Optional closed riser plates between consecutive treads
        if (ClosedRisersEnabled)
        {
            const double RiserBottomZ = static_cast<double>(StepIdx) * RiserHeight;
            const double RiserSpanZ   = std::max(0.02, TreadBaseZ - RiserBottomZ);
            const double RiserThick   = std::min(0.028, 0.12 * StepWidth);
            const std::string RiserKey = Rec.ExtrudeRect(
                ConstructBasisXY({ 0.0, RunStartY + 0.5 * RiserThick, RiserBottomZ }),
                0.0,
                0.0,
                StepLength - 0.008,
                RiserThick,
                0.0,
                SketchCornerShape::Chamfer,
                RiserSpanZ,
                FeatureCombination::Separate,
                {},
                "StairRiser");
            Rec.CaptionBody(RiserKey, "StairRiser_" + std::to_string(StepIdx + 1), "GunmetalAnodized");
        }
    }

    // 2. Structural side steel stringers (sloped carriage beams + floor/landing anchor gusset plates)
    if (StringerEnabled)
    {
        const double SlopeAngle = std::atan2(TotalRise, TotalRun);
        const double BeamDropZ  = StringerHeight / std::max(0.25, std::cos(SlopeAngle));
        const double InsetX     = std::min(0.08, 0.12 * StepLength);
        const double StringerX  = std::max(0.05, HalfLen - InsetX - 0.5 * StringerWidth);

        for (int SideIdx = 0; SideIdx < 2; ++SideIdx)
        {
            const double SignX = (SideIdx == 0) ? -1.0 : 1.0;
            const double X0    = SignX * StringerX - 0.5 * StringerWidth;
            const double StartTopZ = std::max(0.02, RiserHeight - StepThickness);
            const double EndTopZ   = std::max(StartTopZ + 0.05, TotalRise - StepThickness);
            const double EndBotZ   = std::max(0.0, EndTopZ - BeamDropZ);
            const double FootY     = std::max(0.02, (BeamDropZ - StartTopZ) / std::max(0.15, std::tan(SlopeAngle)));

            std::vector<Vector2> Profile {};
            Profile.push_back({ 0.0, 0.0 });
            Profile.push_back({ std::min(FootY, TotalRun - 0.04), 0.0 });
            Profile.push_back({ TotalRun, EndBotZ });
            Profile.push_back({ TotalRun, EndTopZ });
            Profile.push_back({ 0.0, StartTopZ });

            const std::string StrKey = Rec.ExtrudePolygon(
                ConstructBasisYZ({ X0, 0.0, 0.0 }),
                Profile,
                0.0,
                SketchCornerShape::Chamfer,
                StringerWidth,
                FeatureCombination::Separate,
                {},
                "StairStringer");
            Rec.CaptionBody(StrKey, SideIdx == 0 ? "StairStringer_Left" : "StairStringer_Right", "GunmetalAnodized");

            // Floor mounting anchor plate
            const std::string AnchorKey = Rec.ExtrudeRect(
                ConstructBasisXY({ SignX * StringerX, 0.10, 0.0 }),
                0.0,
                0.0,
                StringerWidth + 0.06,
                0.22,
                0.010,
                SketchCornerShape::Fillet,
                0.018,
                FeatureCombination::Separate,
                {},
                "StairAnchorPlate");
            Rec.CaptionBody(AnchorKey, SideIdx == 0 ? "StairHardware_FloorLeft" : "StairHardware_FloorRight", "CncAluminium");
        }
    }

    // 3. Conditional balustrade & tubular handrails (unlocked when RailingEnabled == true)
    if (RailingEnabled)
    {
        const bool BuildLeft  = (RailingSide == 0 || RailingSide == 2);
        const bool BuildRight = (RailingSide == 1 || RailingSide == 2);
        const double RailOffsetX = HalfLen - std::max(PostRadius + 0.018, 0.040);

        // Pick 3..6 evenly spaced baluster posts along the flight (always first & last tread)
        const int32_t PostCount = std::clamp(2 + StepCount / 3, 2, 7);

        for (int SideIdx = 0; SideIdx < 2; ++SideIdx)
        {
            if ((SideIdx == 0 && !BuildLeft) || (SideIdx == 1 && !BuildRight))
            {
                continue;
            }
            const double SideX = (SideIdx == 0) ? -RailOffsetX : RailOffsetX;
            const std::string SideTag = (SideIdx == 0) ? "Left" : "Right";

            double FirstPostY = 0.0, FirstPostTopZ = 0.0;
            double LastPostY  = 0.0, LastPostTopZ  = 0.0;

            for (int32_t P = 0; P < PostCount; ++P)
            {
                const double Frac = (PostCount > 1) ? (double(P) / double(PostCount - 1)) : 0.0;
                const int32_t HostStep = std::clamp(static_cast<int32_t>(std::llround(Frac * double(StepCount - 1))), 0, StepCount - 1);
                const double PostY     = (double(HostStep) + 0.5) * StepWidth;
                const double BaseZ     = double(HostStep + 1) * RiserHeight;
                const double TopZ      = BaseZ + RailingHeight;

                if (P == 0)
                {
                    FirstPostY    = PostY;
                    FirstPostTopZ = TopZ;
                }
                if (P == PostCount - 1)
                {
                    LastPostY    = PostY;
                    LastPostTopZ = TopZ;
                }

                // Machined base flange collar seated flush on tread top
                const std::string FlangeKey = Rec.ExtrudeCircle(
                    ConstructBasisXY({ SideX, PostY, BaseZ }),
                    0.0,
                    0.0,
                    PostRadius * 1.85,
                    0.018,
                    FeatureCombination::Separate,
                    {},
                    "StairPostFlange");
                Rec.CaptionBody(FlangeKey, "StairHardware_Flange_" + SideTag + "_" + std::to_string(P + 1), "CncAluminium");

                // Vertical balustrade post
                const std::string PostKey = Rec.ExtrudeCircle(
                    ConstructBasisXY({ SideX, PostY, BaseZ + 0.016 }),
                    0.0,
                    0.0,
                    PostRadius,
                    RailingHeight - 0.016,
                    FeatureCombination::Separate,
                    {},
                    "StairBalusterPost");
                Rec.CaptionBody(PostKey, "StairRailing_Post_" + SideTag + "_" + std::to_string(P + 1), "BrushedSteel");
            }

            // Continuous sloped tubular handrail with curved horizontal start/end returns
            const std::vector<Vector2> HandrailWaypoints {
                { std::max(0.0, FirstPostY - 0.14), FirstPostTopZ },
                { FirstPostY,                        FirstPostTopZ },
                { LastPostY,                         LastPostTopZ },
                { LastPostY + 0.14,                  LastPostTopZ },
            };
            const std::string HandrailKey = Rec.SweepBentPipe(
                ConstructBasisYZ({ SideX, 0.0, 0.0 }),
                HandrailWaypoints,
                std::max(0.10, 3.8 * HandrailRadius),
                HandrailRadius,
                FeatureCombination::Separate,
                {},
                "StairHandrail");
            Rec.CaptionBody(HandrailKey, "StairRailing_Handrail_" + SideTag, "BrushedSteel");

            // Optional parallel mid-rail guard tube
            if (MidRailEnabled)
            {
                const double MidRadius = std::max(0.008, HandrailRadius * 0.58);
                const double MidDrop   = RailingHeight * 0.48;
                const std::string MidKey = Rec.ExtrudeCylinderBetween(
                    { SideX, FirstPostY, FirstPostTopZ - MidDrop },
                    { SideX, LastPostY,  LastPostTopZ - MidDrop },
                    MidRadius,
                    FeatureCombination::Separate,
                    {},
                    "StairMidRail");
                Rec.CaptionBody(MidKey, "StairRailing_MidRail_" + SideTag, "BrushedSteel");
            }
        }
    }

    return Rec.HealthyCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                        2. TETHER WORKSTATION & DESK
//------------------------------------------------------------------------------------------------------------------------

bool BuildTetherWorkstationDocument(SketcherDocument& Document, std::string& OutDiagnostic)
{
    const SolidArcModularComponent Schema = Document.ModularComponent;
    ResetDocumentForRebuild(Document, Schema.DisplayTitle.empty() ? "TetherWorkstation" : Schema.DisplayTitle);
    ModularPropRecorder Rec { Document, OutDiagnostic };

    const double DeskWidth          = RetrieveModularScalarReading(Schema, "DeskWidth", 1.48);
    const double DeskDepth          = RetrieveModularScalarReading(Schema, "DeskDepth", 0.72);
    const double DeskHeight         = RetrieveModularScalarReading(Schema, "DeskHeight", 0.78);
    const bool   LaptopEnabled      = RetrieveModularToggleEnabled(Schema, "LaptopEnabled", true);
    const bool   FlightCasesEnabled = RetrieveModularToggleEnabled(Schema, "FlightCasesEnabled", true);
    const bool   CoiledCableEnabled = RetrieveModularToggleEnabled(Schema, "CoiledCableEnabled", true);

    // Chamfered tabletop slab at DeskHeight
    const std::string TopKey = Rec.ExtrudeRect(
        ConstructBasisXY({ 0.0, 0.0, DeskHeight - 0.044 }),
        0.0,
        0.0,
        DeskWidth,
        DeskDepth,
        0.020,
        SketchCornerShape::Fillet,
        0.044,
        FeatureCombination::Separate,
        {},
        "WorkstationTop");
    Rec.CaptionBody(TopKey, "WorkstationDesktop", "GunmetalAnodized");

    // 4 twin-rod steel hairpin legs resting on Z = 0
    for (int Ix = 0; Ix < 2; ++Ix)
    {
        const double Sx = (Ix == 0) ? -1.0 : 1.0;
        for (int Iy = 0; Iy < 2; ++Iy)
        {
            const double Sy = (Iy == 0) ? -1.0 : 1.0;
            const double TopX = Sx * (DeskWidth * 0.44);
            const double TopY = Sy * (DeskDepth * 0.40);
            const double FootX = Sx * (DeskWidth * 0.49);
            const double FootY = Sy * (DeskDepth * 0.46);
            const std::string LegA = Rec.ExtrudeCylinderBetween(
                { FootX, FootY, 0.008 },
                { TopX, TopY, DeskHeight - 0.042 },
                0.009,
                FeatureCombination::Separate,
                {},
                "WorkstationLegA");
            Rec.CaptionBody(LegA, "WorkstationFrame_LegA_" + std::to_string(Ix * 2 + Iy), "GunmetalAnodized");

            const std::string LegB = Rec.ExtrudeCylinderBetween(
                { FootX, FootY, 0.008 },
                { TopX - Sx * 0.045, TopY, DeskHeight - 0.042 },
                0.0085,
                FeatureCombination::Separate,
                {},
                "WorkstationLegB");
            Rec.CaptionBody(LegB, "WorkstationFrame_LegB_" + std::to_string(Ix * 2 + Iy), "GunmetalAnodized");

            const std::string Pad = Rec.ExtrudeCircle(
                ConstructBasisXY({ FootX, FootY, 0.0 }),
                0.0,
                0.0,
                0.018,
                0.012,
                FeatureCombination::Separate,
                {},
                "WorkstationFoot");
            Rec.CaptionBody(Pad, "WorkstationCable_Foot_" + std::to_string(Ix * 2 + Iy), "Rubber");
        }
    }

    // Open calibration laptop & portable RAID SSD on desk
    if (LaptopEnabled)
    {
        const std::string BaseKey = Rec.ExtrudeRect(
            ConstructBasisXY({ -0.12, -0.02, DeskHeight }),
            0.0,
            0.0,
            0.40,
            0.27,
            0.012,
            SketchCornerShape::Fillet,
            0.016,
            FeatureCombination::Separate,
            {},
            "LaptopBase");
        Rec.CaptionBody(BaseKey, "WorkstationFrame_LaptopBase", "CncAluminium");

        // Angled laptop display lid tilted backward
        const double TiltRad = 18.0 * DegToRad;
        const OrthonormalBasis LidBasis = ConstructCustomBasis(
            { -0.12, 0.115, DeskHeight + 0.014 },
            { 1.0, 0.0, 0.0 },
            { 0.0, std::sin(TiltRad), std::cos(TiltRad) });
        const std::string LidKey = Rec.ExtrudeRect(
            LidBasis,
            0.0,
            0.135,
            0.40,
            0.26,
            0.010,
            SketchCornerShape::Fillet,
            0.012,
            FeatureCombination::Separate,
            {},
            "LaptopLid");
        Rec.CaptionBody(LidKey, "WorkstationFrame_LaptopLid", "GunmetalAnodized");

        // Glowing calibration telemetry screen inset on front of lid
        const OrthonormalBasis ScreenBasis = ConstructCustomBasis(
            { -0.12, 0.115 - 0.004 * std::cos(TiltRad), DeskHeight + 0.014 + 0.004 * std::sin(TiltRad) },
            { 1.0, 0.0, 0.0 },
            { 0.0, std::sin(TiltRad), std::cos(TiltRad) });
        const std::string ScreenKey = Rec.ExtrudeRect(
            ScreenBasis,
            0.0,
            0.138,
            0.365,
            0.225,
            0.004,
            SketchCornerShape::Fillet,
            0.006,
            FeatureCombination::Separate,
            {},
            "LaptopScreen");
        Rec.CaptionBody(ScreenKey, "WorkstationScreen", "BluePaint");

        // Portable tether SSD drive enclosure
        const std::string SsdKey = Rec.ExtrudeRect(
            ConstructBasisXY({ 0.36, -0.06, DeskHeight }),
            0.0,
            0.0,
            0.21,
            0.15,
            0.012,
            SketchCornerShape::Fillet,
            0.044,
            FeatureCombination::Separate,
            {},
            "TetherDrive");
        Rec.CaptionBody(SsdKey, "WorkstationCase_TetherBox", "SatinPlastic");
    }

    // Optional ribbed Pelican flight cases beside desk
    if (FlightCasesEnabled)
    {
        const double CaseX = DeskWidth * 0.52 + 0.28;
        const double CaseY = 0.12;
        const std::string MainCase = Rec.ExtrudeRect(
            ConstructBasisXY({ CaseX, CaseY, 0.0 }),
            0.0,
            0.0,
            0.68,
            0.48,
            0.024,
            SketchCornerShape::Fillet,
            0.36,
            FeatureCombination::Separate,
            {},
            "WorkstationPelican");
        Rec.CaptionBody(MainCase, "WorkstationCase_Primary", "SatinPlastic");

        for (int R = -2; R <= 2; ++R)
        {
            const std::string Rib = Rec.ExtrudeRect(
                ConstructBasisXY({ CaseX + double(R) * 0.11, CaseY, 0.36 }),
                0.0,
                0.0,
                0.032,
                0.42,
                0.006,
                SketchCornerShape::Fillet,
                0.016,
                FeatureCombination::Separate,
                {},
                "WorkstationPelicanRib");
            Rec.CaptionBody(Rib, "WorkstationFrame_Rib_" + std::to_string(R + 3), "GunmetalAnodized");
        }

        const std::string StandCase = Rec.ExtrudeRect(
            ConstructBasisXY({ CaseX - 0.44, CaseY + 0.22, 0.0 }),
            0.0,
            0.0,
            0.32,
            0.40,
            0.020,
            SketchCornerShape::Fillet,
            0.52,
            FeatureCombination::Separate,
            {},
            "WorkstationStandingCase");
        Rec.CaptionBody(StandCase, "WorkstationCase_Standing", "SatinPlastic");
    }

    // Optional coiled power cable on floor
    if (CoiledCableEnabled)
    {
        const double CoilX = -DeskWidth * 0.48;
        const double CoilY = -0.38;
        const std::string CoilKey = Rec.RevolveTorusRing(
            ConstructBasisXZ({ CoilX, CoilY, 0.0 }),
            0.24,
            0.015,
            0.014,
            TwoPiReading,
            FeatureCombination::Separate,
            {},
            "WorkstationCableCoil");
        Rec.CaptionBody(CoilKey, "WorkstationCable_Coil", "Rubber");

        const std::string LeadKey = Rec.ExtrudeCylinderBetween(
            { CoilX - 0.24, CoilY, 0.015 },
            { CoilX - 1.02, CoilY + 0.56, 0.015 },
            0.012,
            FeatureCombination::Separate,
            {},
            "WorkstationCableLead");
        Rec.CaptionBody(LeadKey, "WorkstationCable_Lead", "Rubber");
    }

    return Rec.HealthyCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                           3. GRIP CASES PACK
//------------------------------------------------------------------------------------------------------------------------

bool BuildGripCasesPackDocument(SketcherDocument& Document, std::string& OutDiagnostic)
{
    const SolidArcModularComponent Schema = Document.ModularComponent;
    ResetDocumentForRebuild(Document, Schema.DisplayTitle.empty() ? "GripCasesPack" : Schema.DisplayTitle);
    ModularPropRecorder Rec { Document, OutDiagnostic };

    const double  PrimaryLen          = RetrieveModularScalarReading(Schema, "PrimaryLength", 0.68);
    const double  PrimaryWid          = RetrieveModularScalarReading(Schema, "PrimaryWidth", 0.48);
    const double  PrimaryH            = RetrieveModularScalarReading(Schema, "PrimaryHeight", 0.36);
    const int32_t RibCount            = std::clamp(RetrieveModularIntegerReading(Schema, "RibCount", 5), 2, 9);
    const bool    StandingCaseEnabled = RetrieveModularToggleEnabled(Schema, "StandingCaseEnabled", true);
    const bool    CoiledCableEnabled  = RetrieveModularToggleEnabled(Schema, "CoiledCableEnabled", true);

    const std::string MainCase = Rec.ExtrudeRect(
        ConstructBasisXY({ 0.0, 0.0, 0.0 }),
        0.0,
        0.0,
        PrimaryLen,
        PrimaryWid,
        0.024,
        SketchCornerShape::Fillet,
        PrimaryH,
        FeatureCombination::Separate,
        {},
        "GripCaseMain");
    Rec.CaptionBody(MainCase, "GripCase_Primary", "SatinPlastic");

    for (int32_t R = 0; R < RibCount; ++R)
    {
        const double Frac = (RibCount > 1) ? (double(R) / double(RibCount - 1) - 0.5) : 0.0;
        const double RibX = Frac * (PrimaryLen * 0.72);
        const std::string RibKey = Rec.ExtrudeRect(
            ConstructBasisXY({ RibX, 0.0, PrimaryH }),
            0.0,
            0.0,
            0.030,
            PrimaryWid * 0.86,
            0.005,
            SketchCornerShape::Fillet,
            0.016,
            FeatureCombination::Separate,
            {},
            "GripCaseRib");
        Rec.CaptionBody(RibKey, "GripRib_" + std::to_string(R + 1), "GunmetalAnodized");
    }

    // Front double compression latches
    for (int L = 0; L < 2; ++L)
    {
        const double LatchX = (L == 0 ? -1.0 : 1.0) * (PrimaryLen * 0.24);
        const std::string LatchKey = Rec.ExtrudeRect(
            ConstructBasisXY({ LatchX, -0.5 * PrimaryWid - 0.012, PrimaryH * 0.52 }),
            0.0,
            0.0,
            0.068,
            0.024,
            0.004,
            SketchCornerShape::Fillet,
            0.095,
            FeatureCombination::Separate,
            {},
            "GripLatch");
        Rec.CaptionBody(LatchKey, "GripRib_Latch_" + std::to_string(L + 1), "GunmetalAnodized");
    }

    if (StandingCaseEnabled)
    {
        const double StandX = -0.5 * PrimaryLen - 0.22;
        const double StandY = 0.18;
        const std::string StandKey = Rec.ExtrudeRect(
            ConstructBasisXY({ StandX, StandY, 0.0 }),
            0.0,
            0.0,
            0.32,
            0.40,
            0.020,
            SketchCornerShape::Fillet,
            0.52,
            FeatureCombination::Separate,
            {},
            "GripStandingCase");
        Rec.CaptionBody(StandKey, "GripCase_Standing", "SatinPlastic");

        const std::vector<Vector2> HandlePts {
            { StandY - 0.09, 0.51 },
            { StandY - 0.09, 0.57 },
            { StandY + 0.09, 0.57 },
            { StandY + 0.09, 0.51 },
        };
        const std::string HandleKey = Rec.SweepBentPipe(
            ConstructBasisYZ({ StandX, 0.0, 0.0 }),
            HandlePts,
            0.042,
            0.011,
            FeatureCombination::Separate,
            {},
            "GripHandle");
        Rec.CaptionBody(HandleKey, "GripHandle_Chrome", "Chrome");
    }

    if (CoiledCableEnabled)
    {
        const double CoilX = 0.5 * PrimaryLen + 0.28;
        const double CoilY = -0.22;
        const std::string CoilKey = Rec.RevolveTorusRing(
            ConstructBasisXZ({ CoilX, CoilY, 0.0 }),
            0.22,
            0.015,
            0.014,
            TwoPiReading,
            FeatureCombination::Separate,
            {},
            "GripCableCoil");
        Rec.CaptionBody(CoilKey, "GripCable_Coil", "Rubber");
    }

    return Rec.HealthyCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                           4. STUDIO WIND FAN (BLOWER)
//------------------------------------------------------------------------------------------------------------------------

bool BuildStudioWindFanDocument(SketcherDocument& Document, std::string& OutDiagnostic)
{
    const SolidArcModularComponent Schema = Document.ModularComponent;
    ResetDocumentForRebuild(Document, Schema.DisplayTitle.empty() ? "StudioWindFan" : Schema.DisplayTitle);
    ModularPropRecorder Rec { Document, OutDiagnostic };

    const double  StandHeight         = RetrieveModularScalarReading(Schema, "StandHeight", 1.28);
    const double  DrumRadius          = RetrieveModularScalarReading(Schema, "DrumRadius", 0.52);
    const double  DrumDepth           = RetrieveModularScalarReading(Schema, "DrumDepth", 0.36);
    const int32_t BladeCount          = std::clamp(RetrieveModularIntegerReading(Schema, "BladeCount", 5), 3, 9);
    const bool    SafetyGrilleEnabled = RetrieveModularToggleEnabled(Schema, "SafetyGrilleEnabled", true);
    const int32_t GrilleRingCount     = std::clamp(RetrieveModularIntegerReading(Schema, "GrilleRingCount", 3), 1, 5);
    const bool    ControlBoxEnabled   = RetrieveModularToggleEnabled(Schema, "ControlBoxEnabled", true);

    // 1. 4-leg wheeled base hub & casters
    const std::string HubKey = Rec.ExtrudeRect(
        ConstructBasisXY({ 0.0, 0.0, 0.075 }),
        0.0,
        0.0,
        0.22,
        0.22,
        0.020,
        SketchCornerShape::Fillet,
        0.090,
        FeatureCombination::Separate,
        {},
        "FanBaseHub");
    Rec.CaptionBody(HubKey, "FanMotor_BaseHub", "GunmetalAnodized");

    for (int L = 0; L < 4; ++L)
    {
        const double Ang = (double(L) / 4.0) * TwoPiReading + 0.25 * PiReading;
        const double Ex  = std::cos(Ang) * 0.44;
        const double Ey  = std::sin(Ang) * 0.44;

        const std::string LegKey = Rec.ExtrudeCylinderBetween(
            { 0.0, 0.0, 0.12 },
            { Ex, Ey, 0.072 },
            0.020,
            FeatureCombination::Separate,
            {},
            "FanBaseLeg");
        Rec.CaptionBody(LegKey, "FanMotor_Leg_" + std::to_string(L + 1), "GunmetalAnodized");

        const std::string CasterKey = Rec.ExtrudeCircle(
            ConstructBasisXY({ Ex, Ey, 0.0 }),
            0.0,
            0.0,
            0.028,
            0.072,
            FeatureCombination::Separate,
            {},
            "FanCaster");
        Rec.CaptionBody(CasterKey, "FanCaster_" + std::to_string(L + 1), "Rubber");
    }

    // 2. Telescoping chrome stand column & collar
    const double YokeBaseZ = std::max(0.28, StandHeight - DrumRadius - 0.10);
    const std::string StandKey = Rec.ExtrudeCircle(
        ConstructBasisXY({ 0.0, 0.0, 0.14 }),
        0.0,
        0.0,
        0.028,
        YokeBaseZ - 0.14,
        FeatureCombination::Separate,
        {},
        "FanColumn");
    Rec.CaptionBody(StandKey, "FanChrome_Column", "Chrome");

    const std::string CollarKey = Rec.ExtrudeCircle(
        ConstructBasisXY({ 0.0, 0.0, YokeBaseZ - 0.06 }),
        0.0,
        0.0,
        0.040,
        0.085,
        FeatureCombination::Separate,
        {},
        "FanCollar");
    Rec.CaptionBody(CollarKey, "FanMotor_Collar", "GunmetalAnodized");

    // 3. Industrial steel U-yoke & dual trunnion knobs
    const double YokeHalfW = DrumRadius + 0.085;
    const std::string YokeCross = Rec.ExtrudeRect(
        ConstructBasisXY({ 0.0, 0.0, YokeBaseZ }),
        0.0,
        0.0,
        2.0 * YokeHalfW + 0.044,
        0.056,
        0.008,
        SketchCornerShape::Fillet,
        0.040,
        FeatureCombination::Separate,
        {},
        "FanYokeCross");
    Rec.CaptionBody(YokeCross, "FanShroud_YokeCross", "Gunmetal");

    for (int Side = 0; Side < 2; ++Side)
    {
        const double Sx = (Side == 0) ? -1.0 : 1.0;
        const std::string ArmKey = Rec.ExtrudeRect(
            ConstructBasisXY({ Sx * YokeHalfW, 0.0, YokeBaseZ + 0.036 }),
            0.0,
            0.0,
            0.044,
            0.056,
            0.008,
            SketchCornerShape::Fillet,
            (StandHeight - YokeBaseZ) + 0.015,
            FeatureCombination::Separate,
            {},
            "FanYokeArm");
        Rec.CaptionBody(ArmKey, Side == 0 ? "FanShroud_YokeLeft" : "FanShroud_YokeRight", "Gunmetal");

        const std::string KnobKey = Rec.ExtrudeCircle(
            ConstructBasisYZ({ Sx * (YokeHalfW + 0.022), 0.0, StandHeight }),
            0.0,
            0.0,
            0.042,
            Sx * 0.048,
            FeatureCombination::Separate,
            {},
            "FanTrunnionKnob");
        Rec.CaptionBody(KnobKey, Side == 0 ? "FanMotor_KnobLeft" : "FanMotor_KnobRight", "GunmetalAnodized");
    }

    // 4. Hollow revolved steel cylindrical blower drum (axis along Y, front facing -Y)
    const double HalfD = 0.5 * DrumDepth;
    const double WallT = 0.018;
    const OrthonormalBasis DrumMeridian = ConstructCustomBasis(
        { 0.0, 0.0, StandHeight },
        { 1.0, 0.0, 0.0 },
        { 0.0, 1.0, 0.0 });
    const std::vector<Vector2> ShroudProfile {
        { DrumRadius - WallT, -HalfD },
        { DrumRadius + 0.010, -HalfD },
        { DrumRadius + 0.010, -HalfD + 0.028 },
        { DrumRadius,         -HalfD + 0.036 },
        { DrumRadius,          HalfD - 0.036 },
        { DrumRadius + 0.010,  HalfD - 0.028 },
        { DrumRadius + 0.010,  HalfD },
        { DrumRadius - WallT,  HalfD },
    };
    const std::string ShroudKey = Rec.RevolveMeridian(
        DrumMeridian,
        ShroudProfile,
        TwoPiReading,
        FeatureCombination::Separate,
        {},
        "FanDrumShroud");
    Rec.CaptionBody(ShroudKey, "FanShroud_Drum", "Gunmetal");

    // 5. Rear electric motor barrel, spinner nose & DMX speed controller
    const std::string MotorKey = Rec.ExtrudeCircle(
        ConstructBasisXZ({ 0.0, HalfD + 0.22, StandHeight }),
        0.0,
        0.0,
        0.115,
        HalfD + 0.25,
        FeatureCombination::Separate,
        {},
        "FanMotorBarrel");
    Rec.CaptionBody(MotorKey, "FanMotor_Housing", "GunmetalAnodized");

    if (ControlBoxEnabled)
    {
        const std::string DmxKey = Rec.ExtrudeRect(
            ConstructBasisXY({ 0.0, HalfD + 0.12, StandHeight - 0.21 }),
            0.0,
            0.0,
            0.15,
            0.13,
            0.012,
            SketchCornerShape::Fillet,
            0.11,
            FeatureCombination::Separate,
            {},
            "FanDmxBox");
        Rec.CaptionBody(DmxKey, "FanMotor_ControlBox", "SatinPlastic");
    }

    // 6. Pitched aluminum impeller blades around hub
    for (int32_t B = 0; B < BladeCount; ++B)
    {
        const double Theta = (double(B) / double(BladeCount)) * TwoPiReading;
        const Vector3 RadDir { std::cos(Theta), 0.0, std::sin(Theta) };
        const Vector3 TanDir { -std::sin(Theta), 0.0, std::cos(Theta) };
        const Vector3 PitchY = Normalize(TanDir * std::cos(26.0 * DegToRad) + Vector3{ 0.0, 1.0, 0.0 } * std::sin(26.0 * DegToRad));
        const OrthonormalBasis BladeBasis = ConstructCustomBasis(
            { 0.0, 0.0, StandHeight },
            RadDir,
            PitchY);

        const std::string BladeKey = Rec.ExtrudeRect(
            BladeBasis,
            0.08 + 0.40 * (DrumRadius - 0.12),
            0.0,
            (DrumRadius - 0.12) * 0.82,
            0.14,
            0.020,
            SketchCornerShape::Fillet,
            0.014,
            FeatureCombination::Separate,
            {},
            "FanImpellerBlade");
        Rec.CaptionBody(BladeKey, "FanBlade_" + std::to_string(B + 1), "SatinAluminium");
    }

    // 7. Optional concentric safety grille rings & radial spider spokes
    if (SafetyGrilleEnabled)
    {
        for (int FaceIdx = 0; FaceIdx < 2; ++FaceIdx)
        {
            const double YFace = (FaceIdx == 0) ? (-HalfD - 0.016) : (HalfD + 0.016);
            for (int32_t RingIdx = 0; RingIdx < GrilleRingCount; ++RingIdx)
            {
                const double Frac = double(RingIdx + 1) / double(GrilleRingCount + 1);
                const double RingR = DrumRadius * (0.28 + 0.68 * Frac);
                const std::string RingKey = Rec.RevolveTorusRing(
                    DrumMeridian,
                    RingR,
                    YFace,
                    0.0055,
                    TwoPiReading,
                    FeatureCombination::Separate,
                    {},
                    "FanGrilleRing");
                Rec.CaptionBody(RingKey, "FanChrome_GrilleRing_" + std::to_string(FaceIdx * 8 + RingIdx), "Chrome");
            }
            for (int Spoke = 0; Spoke < 4; ++Spoke)
            {
                const double Ang = (double(Spoke) / 4.0) * TwoPiReading;
                const std::string SpokeKey = Rec.ExtrudeCylinderBetween(
                    { -std::cos(Ang) * (DrumRadius - 0.01), YFace, StandHeight - std::sin(Ang) * (DrumRadius - 0.01) },
                    {  std::cos(Ang) * (DrumRadius - 0.01), YFace, StandHeight + std::sin(Ang) * (DrumRadius - 0.01) },
                    0.006,
                    FeatureCombination::Separate,
                    {},
                    "FanGrilleSpoke");
                Rec.CaptionBody(SpokeKey, "FanChrome_Spoke_" + std::to_string(FaceIdx * 4 + Spoke), "Chrome");
            }
        }
    }

    return Rec.HealthyCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                        5. HYDRAULIC 4-POST CAR LIFT
//------------------------------------------------------------------------------------------------------------------------

bool BuildHydraulicCarLiftDocument(SketcherDocument& Document, std::string& OutDiagnostic)
{
    const SolidArcModularComponent Schema = Document.ModularComponent;
    ResetDocumentForRebuild(Document, Schema.DisplayTitle.empty() ? "HydraulicCarLift" : Schema.DisplayTitle);
    ModularPropRecorder Rec { Document, OutDiagnostic };

    const double LiftHeight           = RetrieveModularScalarReading(Schema, "LiftHeight", 2.12);
    const double PostHeight           = RetrieveModularScalarReading(Schema, "PostHeight", 3.85);
    const double DeckLength           = RetrieveModularScalarReading(Schema, "DeckLength", 4.75);
    const double DeckWidth            = RetrieveModularScalarReading(Schema, "DeckWidth", 2.48);
    const bool   ApproachRampsEnabled = RetrieveModularToggleEnabled(Schema, "ApproachRampsEnabled", true);
    const bool   PowerUnitEnabled     = RetrieveModularToggleEnabled(Schema, "PowerUnitEnabled", true);

    const double PostX  = DeckLength * 0.44;
    const double PostY  = DeckWidth * 0.54;
    const double TrackY = 0.78;

    // Floor basepad & safety-yellow curb strips
    const std::string BasePad = Rec.ExtrudeRect(
        ConstructBasisXY({ 0.0, 0.0, 0.0 }),
        0.0,
        0.0,
        DeckLength * 1.12,
        DeckWidth * 1.36,
        0.04,
        SketchCornerShape::Chamfer,
        0.024,
        FeatureCombination::Separate,
        {},
        "LiftBasePad");
    Rec.CaptionBody(BasePad, "LiftRunway_BasePad", "GunmetalAnodized");

    for (int SyIdx = 0; SyIdx < 2; ++SyIdx)
    {
        const double Sy = (SyIdx == 0) ? -1.0 : 1.0;
        const std::string Curb = Rec.ExtrudeRect(
            ConstructBasisXY({ 0.0, Sy * (PostY + 0.18), 0.024 }),
            0.0,
            0.0,
            DeckLength * 1.12,
            0.16,
            0.0,
            SketchCornerShape::Chamfer,
            0.016,
            FeatureCombination::Separate,
            {},
            "LiftSafetyCurb");
        Rec.CaptionBody(Curb, SyIdx == 0 ? "LiftSafety_CurbNeg" : "LiftSafety_CurbPos", "Brass");
    }

    // 4 upright structural columns, foot plates, chrome hydraulic rams & lifting carriages
    for (int Ix = 0; Ix < 2; ++Ix)
    {
        const double Sx = (Ix == 0) ? -1.0 : 1.0;
        for (int Iy = 0; Iy < 2; ++Iy)
        {
            const double Sy = (Iy == 0) ? -1.0 : 1.0;
            const double Px = Sx * PostX;
            const double Py = Sy * PostY;
            const std::string Tag = std::to_string(Ix * 2 + Iy + 1);

            const std::string Foot = Rec.ExtrudeRect(
                ConstructBasisXY({ Px, Py, 0.024 }),
                0.0,
                0.0,
                0.44,
                0.44,
                0.02,
                SketchCornerShape::Chamfer,
                0.075,
                FeatureCombination::Separate,
                {},
                "LiftPostFoot");
            Rec.CaptionBody(Foot, "LiftSafety_Foot_" + Tag, "Brass");

            const std::string Col = Rec.ExtrudeRect(
                ConstructBasisXY({ Px, Py, 0.098 }),
                0.0,
                0.0,
                0.22,
                0.24,
                0.015,
                SketchCornerShape::Chamfer,
                PostHeight - 0.098,
                FeatureCombination::Separate,
                {},
                "LiftColumn");
            Rec.CaptionBody(Col, "LiftColumn_" + Tag, "Gunmetal");

            const std::string Ram = Rec.ExtrudeCircle(
                ConstructBasisXY({ Px - Sx * 0.135, Py, 0.10 }),
                0.0,
                0.0,
                0.036,
                LiftHeight + 0.04,
                FeatureCombination::Separate,
                {},
                "LiftHydraulicRam");
            Rec.CaptionBody(Ram, "LiftHydraulic_Ram_" + Tag, "Chrome");

            const std::string Carriage = Rec.ExtrudeRect(
                ConstructBasisXY({ Px, Py, LiftHeight - 0.28 }),
                0.0,
                0.0,
                0.32,
                0.34,
                0.012,
                SketchCornerShape::Chamfer,
                0.44,
                FeatureCombination::Separate,
                {},
                "LiftCarriage");
            Rec.CaptionBody(Carriage, "LiftSafety_Carriage_" + Tag, "Brass");
        }

        // Overhead bridge crossbeam & lift carriage crossbeam
        const std::string TopBeam = Rec.ExtrudeRect(
            ConstructBasisXY({ Sx * PostX, 0.0, PostHeight - 0.22 }),
            0.0,
            0.0,
            0.20,
            2.0 * PostY + 0.24,
            0.012,
            SketchCornerShape::Chamfer,
            0.22,
            FeatureCombination::Separate,
            {},
            "LiftTopBeam");
        Rec.CaptionBody(TopBeam, Ix == 0 ? "LiftColumn_TopBeamNeg" : "LiftColumn_TopBeamPos", "Gunmetal");

        const std::string CrossBeam = Rec.ExtrudeRect(
            ConstructBasisXY({ Sx * PostX, 0.0, LiftHeight - 0.23 }),
            0.0,
            0.0,
            0.24,
            2.0 * PostY + 0.16,
            0.012,
            SketchCornerShape::Chamfer,
            0.22,
            FeatureCombination::Separate,
            {},
            "LiftCrossBeam");
        Rec.CaptionBody(CrossBeam, Ix == 0 ? "LiftSafety_CrossBeamNeg" : "LiftSafety_CrossBeamPos", "Brass");
    }

    // Dual heavy steel runway decks, yellow side rails & front wheel stops
    for (int Iy = 0; Iy < 2; ++Iy)
    {
        const double Sy = (Iy == 0) ? -1.0 : 1.0;
        const std::string Tag = (Iy == 0) ? "Neg" : "Pos";

        const std::string Runway = Rec.ExtrudeRect(
            ConstructBasisXY({ 0.0, Sy * TrackY, LiftHeight - 0.10 }),
            0.0,
            0.0,
            DeckLength,
            0.64,
            0.012,
            SketchCornerShape::Chamfer,
            0.10,
            FeatureCombination::Separate,
            {},
            "LiftRunway");
        Rec.CaptionBody(Runway, "LiftRunway_Deck_" + Tag, "Gunmetal");

        const std::string SideRail = Rec.ExtrudeRect(
            ConstructBasisXY({ 0.0, Sy * (TrackY + 0.31), LiftHeight }),
            0.0,
            0.0,
            DeckLength * 0.98,
            0.052,
            0.008,
            SketchCornerShape::Chamfer,
            0.062,
            FeatureCombination::Separate,
            {},
            "LiftSideRail");
        Rec.CaptionBody(SideRail, "LiftSafety_SideRail_" + Tag, "Brass");

        const std::string Chock = Rec.ExtrudeRect(
            ConstructBasisXY({ DeckLength * 0.47, Sy * TrackY, LiftHeight }),
            0.0,
            0.0,
            0.12,
            0.52,
            0.010,
            SketchCornerShape::Chamfer,
            0.12,
            FeatureCombination::Separate,
            {},
            "LiftWheelStop");
        Rec.CaptionBody(Chock, "LiftPowerPack_Chock_" + Tag, "RedPlastic");

        if (ApproachRampsEnabled)
        {
            const std::vector<Vector2> RampProfile {
                { -DeckLength * 0.50 - 0.72, LiftHeight - 0.34 },
                { -DeckLength * 0.50,        LiftHeight - 0.10 },
                { -DeckLength * 0.50,        LiftHeight },
                { -DeckLength * 0.50 - 0.72, LiftHeight - 0.28 },
            };
            const std::string RampKey = Rec.ExtrudePolygon(
                ConstructBasisXZ({ 0.0, Sy * TrackY + 0.29, 0.0 }),
                RampProfile,
                0.0,
                SketchCornerShape::Chamfer,
                0.58,
                FeatureCombination::Separate,
                {},
                "LiftApproachRamp");
            Rec.CaptionBody(RampKey, "LiftSafety_Ramp_" + Tag, "Brass");
        }
    }

    // Center rolling jack bridge tray
    const std::string JackTray = Rec.ExtrudeRect(
        ConstructBasisXY({ 0.35, 0.0, LiftHeight - 0.12 }),
        0.0,
        0.0,
        0.84,
        2.0 * (TrackY - 0.28),
        0.015,
        SketchCornerShape::Chamfer,
        0.08,
        FeatureCombination::Separate,
        {},
        "LiftJackTray");
    Rec.CaptionBody(JackTray, "LiftPowerPack_JackTray", "RedPlastic");

    // Optional column-mounted hydraulic power-pack unit
    if (PowerUnitEnabled)
    {
        const std::string PackBox = Rec.ExtrudeRect(
            ConstructBasisXY({ PostX + 0.24, -PostY, 1.07 }),
            0.0,
            0.0,
            0.28,
            0.28,
            0.018,
            SketchCornerShape::Fillet,
            0.56,
            FeatureCombination::Separate,
            {},
            "LiftPowerPack");
        Rec.CaptionBody(PackBox, "LiftPowerPack_Tank", "RedPlastic");

        const std::string MotorCyl = Rec.ExtrudeCircle(
            ConstructBasisXY({ PostX + 0.24, -PostY, 1.63 }),
            0.0,
            0.0,
            0.082,
            0.38,
            FeatureCombination::Separate,
            {},
            "LiftPowerMotor");
        Rec.CaptionBody(MotorCyl, "LiftColumn_Motor", "GunmetalAnodized");
    }

    return Rec.HealthyCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                       6. DOUBLE-BANK CHERRY-RED TOOL CHEST
//------------------------------------------------------------------------------------------------------------------------

bool BuildDoubleBankToolChestDocument(SketcherDocument& Document, std::string& OutDiagnostic)
{
    const SolidArcModularComponent Schema = Document.ModularComponent;
    ResetDocumentForRebuild(Document, Schema.DisplayTitle.empty() ? "DoubleBankToolChest" : Schema.DisplayTitle);
    ModularPropRecorder Rec { Document, OutDiagnostic };

    const double  Width              = RetrieveModularScalarReading(Schema, "CabinetWidth", 1.86);
    const double  Depth              = RetrieveModularScalarReading(Schema, "CabinetDepth", 0.68);
    const double  BaseHeight         = RetrieveModularScalarReading(Schema, "BaseHeight", 0.96);
    const int32_t DrawerRows         = std::clamp(RetrieveModularIntegerReading(Schema, "DrawerRows", 5), 2, 7);
    const bool    TopHutchEnabled    = RetrieveModularToggleEnabled(Schema, "TopHutchEnabled", true);
    const bool    ImpactToolsEnabled = RetrieveModularToggleEnabled(Schema, "ImpactToolsEnabled", true);

    // Main double-bank steel cabinet body & top rubber work mat
    const std::string BodyKey = Rec.ExtrudeRect(
        ConstructBasisXY({ 0.0, 0.0, 0.14 }),
        0.0,
        0.0,
        Width,
        Depth,
        0.016,
        SketchCornerShape::Chamfer,
        BaseHeight - 0.14,
        FeatureCombination::Separate,
        {},
        "ToolChestBody");
    Rec.CaptionBody(BodyKey, "ToolChestCabinet_Main", "RedPlastic");

    const std::string MatKey = Rec.ExtrudeRect(
        ConstructBasisXY({ 0.0, 0.0, BaseHeight }),
        0.0,
        0.0,
        Width * 0.98,
        Depth * 0.96,
        0.010,
        SketchCornerShape::Fillet,
        0.026,
        FeatureCombination::Separate,
        {},
        "ToolChestMat");
    Rec.CaptionBody(MatKey, "ToolChestMat_Top", "Rubber");

    // 4 heavy swivel rubber casters
    for (int Ix = 0; Ix < 2; ++Ix)
    {
        const double Sx = (Ix == 0) ? -1.0 : 1.0;
        for (int Iy = 0; Iy < 2; ++Iy)
        {
            const double Sy = (Iy == 0) ? -1.0 : 1.0;
            const double Cx = Sx * (Width * 0.43);
            const double Cy = Sy * (Depth * 0.38);
            const std::string Caster = Rec.ExtrudeCircle(
                ConstructBasisXY({ Cx, Cy, 0.0 }),
                0.0,
                0.0,
                0.062,
                0.14,
                FeatureCombination::Separate,
                {},
                "ToolChestCaster");
            Rec.CaptionBody(Caster, "ToolChestCaster_" + std::to_string(Ix * 2 + Iy + 1), "Rubber");
        }
    }

    // Chrome tubular side push bar
    const std::vector<Vector2> PushBarPts {
        { -Depth * 0.36, 0.0 },
        { -Depth * 0.36, 0.068 },
        {  Depth * 0.36, 0.068 },
        {  Depth * 0.36, 0.0 },
    };
    const OrthonormalBasis PushPlane = ConstructCustomBasis(
        { 0.5 * Width, 0.0, BaseHeight - 0.06 },
        { 0.0, 1.0, 0.0 },
        { 1.0, 0.0, 0.0 });
    const std::string PushBar = Rec.SweepBentPipe(
        PushPlane,
        PushBarPts,
        0.045,
        0.014,
        FeatureCombination::Separate,
        {},
        "ToolChestPushBar");
    Rec.CaptionBody(PushBar, "ToolChestPull_SideHandle", "Chrome");

    // Double-bank chrome drawer pulls on front (-Y face)
    const double BankSpan = (Width - 0.16) * 0.5;
    const double DrawerStepZ = (BaseHeight - 0.24) / double(DrawerRows);
    for (int Bank = 0; Bank < 2; ++Bank)
    {
        const double ColX = (Bank == 0 ? -1.0 : 1.0) * (Width * 0.245);
        for (int32_t Dr = 0; Dr < DrawerRows; ++Dr)
        {
            const double PullZ = 0.21 + double(Dr) * DrawerStepZ;
            const std::string PullKey = Rec.ExtrudeRect(
                ConstructBasisXY({ ColX, -0.5 * Depth - 0.014, PullZ }),
                0.0,
                0.0,
                BankSpan * 0.90,
                0.026,
                0.004,
                SketchCornerShape::Chamfer,
                0.028,
                FeatureCombination::Separate,
                {},
                "ToolChestDrawerPull");
            Rec.CaptionBody(PullKey, "ToolChestPull_B" + std::to_string(Bank) + "_D" + std::to_string(Dr), "Chrome");
        }
    }

    // Optional top machinist hutch with 3 drawers & angled open lid
    if (TopHutchEnabled)
    {
        const std::string HutchKey = Rec.ExtrudeRect(
            ConstructBasisXY({ -Width * 0.22, 0.02, BaseHeight + 0.026 }),
            0.0,
            0.0,
            Width * 0.49,
            Depth * 0.85,
            0.012,
            SketchCornerShape::Chamfer,
            0.50,
            FeatureCombination::Separate,
            {},
            "ToolChestHutch");
        Rec.CaptionBody(HutchKey, "ToolChestCabinet_Hutch", "RedPlastic");

        for (int Dr = 0; Dr < 3; ++Dr)
        {
            const std::string PullKey = Rec.ExtrudeRect(
                ConstructBasisXY({ -Width * 0.22, 0.02 - Depth * 0.425 - 0.012, BaseHeight + 0.10 + double(Dr) * 0.115 }),
                0.0,
                0.0,
                Width * 0.42,
                0.022,
                0.004,
                SketchCornerShape::Chamfer,
                0.024,
                FeatureCombination::Separate,
                {},
                "ToolChestHutchPull");
            Rec.CaptionBody(PullKey, "ToolChestPull_Hutch_" + std::to_string(Dr), "Chrome");
        }

        const OrthonormalBasis LidPlane = ConstructCustomBasis(
            { -Width * 0.22, 0.02 + Depth * 0.42, BaseHeight + 0.526 },
            { 1.0, 0.0, 0.0 },
            { 0.0, -std::cos(22.0 * DegToRad), std::sin(22.0 * DegToRad) });
        const std::string LidKey = Rec.ExtrudeRect(
            LidPlane,
            0.0,
            Depth * 0.42,
            Width * 0.495,
            Depth * 0.84,
            0.008,
            SketchCornerShape::Chamfer,
            0.042,
            FeatureCombination::Separate,
            {},
            "ToolChestHutchLid");
        Rec.CaptionBody(LidKey, "ToolChestCabinet_HutchLid", "RedPlastic");
    }

    // Optional socket organizer rail & pneumatic impact wrench on right workbench deck
    if (ImpactToolsEnabled)
    {
        const std::string TrayKey = Rec.ExtrudeRect(
            ConstructBasisXY({ Width * 0.20, -0.04, BaseHeight + 0.026 }),
            0.0,
            0.0,
            0.46,
            0.26,
            0.010,
            SketchCornerShape::Fillet,
            0.040,
            FeatureCombination::Separate,
            {},
            "ToolChestSocketTray");
        Rec.CaptionBody(TrayKey, "ToolChestMat_SocketTray", "GunmetalAnodized");

        for (int Sk = 0; Sk < 7; ++Sk)
        {
            const double Sx = Width * 0.20 - 0.18 + double(Sk) * 0.06;
            const std::string SockKey = Rec.ExtrudeCircle(
                ConstructBasisXY({ Sx, -0.04, BaseHeight + 0.066 }),
                0.0,
                0.0,
                0.014,
                0.056,
                FeatureCombination::Separate,
                {},
                "ToolChestSocket");
            Rec.CaptionBody(SockKey, "ToolChestPull_Socket_" + std::to_string(Sk), "Chrome");
        }

        const std::string GunBody = Rec.ExtrudeRect(
            ConstructBasisXY({ Width * 0.36, 0.08, BaseHeight + 0.026 }),
            0.0,
            0.0,
            0.22,
            0.084,
            0.014,
            SketchCornerShape::Fillet,
            0.084,
            FeatureCombination::Separate,
            {},
            "ImpactWrenchBody");
        Rec.CaptionBody(GunBody, "ToolChestCabinet_ImpactGun", "RedPlastic");

        const std::string Anvil = Rec.ExtrudeCircle(
            ConstructBasisYZ({ Width * 0.36 + 0.11, 0.08, BaseHeight + 0.068 }),
            0.0,
            0.0,
            0.024,
            0.095,
            FeatureCombination::Separate,
            {},
            "ImpactWrenchAnvil");
        Rec.CaptionBody(Anvil, "ToolChestPull_ImpactAnvil", "Chrome");
    }

    return Rec.HealthyCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                           7. ROLLING TOOL CART
//------------------------------------------------------------------------------------------------------------------------

bool BuildRollingToolCartDocument(SketcherDocument& Document, std::string& OutDiagnostic)
{
    const SolidArcModularComponent Schema = Document.ModularComponent;
    ResetDocumentForRebuild(Document, Schema.DisplayTitle.empty() ? "RollingToolCart" : Schema.DisplayTitle);
    ModularPropRecorder Rec { Document, OutDiagnostic };

    const double CartWidth         = RetrieveModularScalarReading(Schema, "CartWidth", 1.55);
    const double CartDepth         = RetrieveModularScalarReading(Schema, "CartDepth", 0.72);
    const double CartHeight        = RetrieveModularScalarReading(Schema, "CartHeight", 0.94);
    const bool   TopToolboxEnabled = RetrieveModularToggleEnabled(Schema, "TopToolboxEnabled", true);
    const bool   SpareTiresEnabled = RetrieveModularToggleEnabled(Schema, "SpareTiresEnabled", true);
    const bool   OilCanEnabled     = RetrieveModularToggleEnabled(Schema, "OilCanEnabled", true);

    // Lower & upper steel trolley decks
    const std::string LowerDeck = Rec.ExtrudeRect(
        ConstructBasisXY({ 0.0, 0.0, 0.175 }),
        0.0,
        0.0,
        CartWidth,
        CartDepth,
        0.020,
        SketchCornerShape::Fillet,
        0.050,
        FeatureCombination::Separate,
        {},
        "CartLowerDeck");
    Rec.CaptionBody(LowerDeck, "CartFrame_LowerDeck", "Chrome");

    const std::string UpperDeck = Rec.ExtrudeRect(
        ConstructBasisXY({ 0.0, 0.0, CartHeight - 0.028 }),
        0.0,
        0.0,
        CartWidth,
        CartDepth,
        0.020,
        SketchCornerShape::Fillet,
        0.056,
        FeatureCombination::Separate,
        {},
        "CartUpperDeck");
    Rec.CaptionBody(UpperDeck, "CartFrame_UpperDeck", "Chrome");

    // 4 chrome corner uprights & rubber swivel casters
    for (int Ix = 0; Ix < 2; ++Ix)
    {
        const double Sx = (Ix == 0) ? -1.0 : 1.0;
        for (int Iy = 0; Iy < 2; ++Iy)
        {
            const double Sy = (Iy == 0) ? -1.0 : 1.0;
            const double Cx = Sx * (CartWidth * 0.47);
            const double Cy = Sy * (CartDepth * 0.45);
            const std::string Tag = std::to_string(Ix * 2 + Iy + 1);

            const std::string Post = Rec.ExtrudeCircle(
                ConstructBasisXY({ Cx, Cy, 0.12 }),
                0.0,
                0.0,
                0.022,
                CartHeight - 0.12,
                FeatureCombination::Separate,
                {},
                "CartPost");
            Rec.CaptionBody(Post, "CartFrame_Post_" + Tag, "Chrome");

            const std::string Caster = Rec.ExtrudeCircle(
                ConstructBasisXY({ Cx, Cy, 0.0 }),
                0.0,
                0.0,
                0.048,
                0.12,
                FeatureCombination::Separate,
                {},
                "CartCaster");
            Rec.CaptionBody(Caster, "CartCaster_" + Tag, "Rubber");
        }
    }

    // Tubular push handle on +X side
    const std::vector<Vector2> PushPts {
        { -CartDepth * 0.38, 0.0 },
        { -CartDepth * 0.38, 0.085 },
        {  CartDepth * 0.38, 0.085 },
        {  CartDepth * 0.38, 0.0 },
    };
    const OrthonormalBasis PushPlane = ConstructCustomBasis(
        { 0.5 * CartWidth, 0.0, CartHeight + 0.05 },
        { 0.0, 1.0, 0.0 },
        { 1.0, 0.0, 0.0 });
    const std::string PushBar = Rec.SweepBentPipe(
        PushPlane,
        PushPts,
        0.048,
        0.015,
        FeatureCombination::Separate,
        {},
        "CartPushHandle");
    Rec.CaptionBody(PushBar, "CartFrame_PushHandle", "Chrome");

    // Top 4-drawer red toolbox & companion side box
    if (TopToolboxEnabled)
    {
        const std::string MainBox = Rec.ExtrudeRect(
            ConstructBasisXY({ 0.22, 0.0, CartHeight + 0.028 }),
            0.0,
            0.0,
            0.96,
            0.62,
            0.014,
            SketchCornerShape::Chamfer,
            0.52,
            FeatureCombination::Separate,
            {},
            "CartMainToolbox");
        Rec.CaptionBody(MainBox, "CartToolbox_Main", "RedPlastic");

        for (int Dr = 0; Dr < 4; ++Dr)
        {
            const std::string Pull = Rec.ExtrudeRect(
                ConstructBasisXY({ 0.22, -0.322, CartHeight + 0.10 + double(Dr) * 0.115 }),
                0.0,
                0.0,
                0.84,
                0.026,
                0.004,
                SketchCornerShape::Chamfer,
                0.026,
                FeatureCombination::Separate,
                {},
                "CartDrawerPull");
            Rec.CaptionBody(Pull, "CartFrame_Pull_" + std::to_string(Dr), "Chrome");
        }

        const std::string SideBox = Rec.ExtrudeRect(
            ConstructBasisXY({ -0.48, -0.02, CartHeight + 0.028 }),
            0.0,
            0.0,
            0.48,
            0.52,
            0.012,
            SketchCornerShape::Chamfer,
            0.28,
            FeatureCombination::Separate,
            {},
            "CartSideToolbox");
        Rec.CaptionBody(SideBox, "CartToolbox_Side", "RedPlastic");
    }

    // Stacked spare racing slicks on lower trolley shelf
    if (SpareTiresEnabled)
    {
        for (int Tr = 0; Tr < 2; ++Tr)
        {
            const double ZBase = 0.225 + double(Tr) * 0.22;
            const std::string TireKey = Rec.ExtrudeCircle(
                ConstructBasisXY({ -0.24, 0.0, ZBase }),
                0.0,
                0.0,
                0.31,
                0.20,
                FeatureCombination::Separate,
                {},
                "CartSpareTire");
            Rec.CaptionBody(TireKey, "CartTire_" + std::to_string(Tr + 1), "VulcanRubber");

            const std::string RimKey = Rec.ExtrudeCircle(
                ConstructBasisXY({ -0.24, 0.0, ZBase + 0.015 }),
                0.0,
                0.0,
                0.175,
                0.175,
                FeatureCombination::Separate,
                {},
                "CartSpareRim");
            Rec.CaptionBody(RimKey, "CartRim_" + std::to_string(Tr + 1), "SatinAluminium");
        }
    }

    // Silver race-oil jerrycan beside cart
    if (OilCanEnabled)
    {
        const double CanX = 0.5 * CartWidth + 0.28;
        const std::string CanBody = Rec.ExtrudeRect(
            ConstructBasisXY({ CanX, -0.08, 0.0 }),
            0.0,
            0.0,
            0.26,
            0.36,
            0.022,
            SketchCornerShape::Fillet,
            0.44,
            FeatureCombination::Separate,
            {},
            "CartOilCan");
        Rec.CaptionBody(CanBody, "CartRim_OilCan", "SatinAluminium");

        const std::string Cap = Rec.ExtrudeCircle(
            ConstructBasisXY({ CanX, -0.02, 0.44 }),
            0.0,
            0.0,
            0.042,
            0.065,
            FeatureCombination::Separate,
            {},
            "CartOilCap");
        Rec.CaptionBody(Cap, "CartToolbox_OilCap", "RedPlastic");
    }

    return Rec.HealthyCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                           8. MECHANIC WORKBENCH & PEGBOARD
//------------------------------------------------------------------------------------------------------------------------

bool BuildMechanicWorkbenchDocument(SketcherDocument& Document, std::string& OutDiagnostic)
{
    const SolidArcModularComponent Schema = Document.ModularComponent;
    ResetDocumentForRebuild(Document, Schema.DisplayTitle.empty() ? "MechanicWorkbench" : Schema.DisplayTitle);
    ModularPropRecorder Rec { Document, OutDiagnostic };

    const double BenchWidth       = RetrieveModularScalarReading(Schema, "BenchWidth", 2.25);
    const double BenchDepth       = RetrieveModularScalarReading(Schema, "BenchDepth", 0.82);
    const double BenchHeight      = RetrieveModularScalarReading(Schema, "BenchHeight", 0.94);
    const bool   PegboardEnabled  = RetrieveModularToggleEnabled(Schema, "PegboardEnabled", true);
    const bool   TaskLightEnabled = RetrieveModularToggleEnabled(Schema, "TaskLightEnabled", true);
    const bool   BenchViseEnabled = RetrieveModularToggleEnabled(Schema, "BenchViseEnabled", true);
    const bool   OilDrumEnabled   = RetrieveModularToggleEnabled(Schema, "OilDrumEnabled", true);

    // Butcher-block timber benchtop
    const std::string TopSlab = Rec.ExtrudeRect(
        ConstructBasisXY({ 0.0, 0.0, BenchHeight - 0.072 }),
        0.0,
        0.0,
        BenchWidth,
        BenchDepth,
        0.012,
        SketchCornerShape::Chamfer,
        0.072,
        FeatureCombination::Separate,
        {},
        "BenchTimberTop");
    Rec.CaptionBody(TopSlab, "BenchTimber_Top", "Clay");

    // Lower steel storage shelf & 4 square structural steel legs
    const std::string LowerShelf = Rec.ExtrudeRect(
        ConstructBasisXY({ 0.0, 0.0, 0.22 }),
        0.0,
        0.0,
        BenchWidth * 0.96,
        BenchDepth * 0.90,
        0.008,
        SketchCornerShape::Chamfer,
        0.044,
        FeatureCombination::Separate,
        {},
        "BenchLowerShelf");
    Rec.CaptionBody(LowerShelf, "BenchFrame_LowerShelf", "Gunmetal");

    for (int Ix = 0; Ix < 2; ++Ix)
    {
        const double Sx = (Ix == 0) ? -1.0 : 1.0;
        for (int Iy = 0; Iy < 2; ++Iy)
        {
            const double Sy = (Iy == 0) ? -1.0 : 1.0;
            const std::string Leg = Rec.ExtrudeRect(
                ConstructBasisXY({ Sx * (BenchWidth * 0.47), Sy * (BenchDepth * 0.44), 0.0 }),
                0.0,
                0.0,
                0.064,
                0.064,
                0.006,
                SketchCornerShape::Chamfer,
                BenchHeight - 0.072,
                FeatureCombination::Separate,
                {},
                "BenchLeg");
            Rec.CaptionBody(Leg, "BenchFrame_Leg_" + std::to_string(Ix * 2 + Iy + 1), "GunmetalAnodized");
        }
    }

    // Optional perforated pegboard back panel, hanging tools & overhead LED task lamp
    if (PegboardEnabled)
    {
        for (int Ix = 0; Ix < 2; ++Ix)
        {
            const double Sx = (Ix == 0) ? -1.0 : 1.0;
            const std::string Upright = Rec.ExtrudeRect(
                ConstructBasisXY({ Sx * (BenchWidth * 0.47), BenchDepth * 0.44, BenchHeight }),
                0.0,
                0.0,
                0.052,
                0.052,
                0.004,
                SketchCornerShape::Chamfer,
                1.10,
                FeatureCombination::Separate,
                {},
                "BenchPegUpright");
            Rec.CaptionBody(Upright, "BenchFrame_Upright_" + std::to_string(Ix + 1), "GunmetalAnodized");
        }

        const std::string PegPanel = Rec.ExtrudeRect(
            ConstructBasisXY({ 0.0, BenchDepth * 0.43, BenchHeight + 0.08 }),
            0.0,
            0.0,
            BenchWidth * 0.94,
            0.036,
            0.006,
            SketchCornerShape::Chamfer,
            0.92,
            FeatureCombination::Separate,
            {},
            "BenchPegboard");
        Rec.CaptionBody(PegPanel, "BenchFrame_Pegboard", "Gunmetal");

        // Hanging chrome combination wrenches
        for (int Wr = 0; Wr < 8; ++Wr)
        {
            const double Wx  = -0.78 + double(Wr) * 0.13;
            const double Len = 0.22 + double(Wr % 4) * 0.06;
            const std::string Wrench = Rec.ExtrudeRect(
                ConstructBasisXY({ Wx, BenchDepth * 0.40 - 0.015, BenchHeight + 0.62 - Len }),
                0.0,
                0.0,
                0.030,
                0.018,
                0.004,
                SketchCornerShape::Fillet,
                Len,
                FeatureCombination::Separate,
                {},
                "BenchWrench");
            Rec.CaptionBody(Wrench, "BenchChrome_Wrench_" + std::to_string(Wr + 1), "Chrome");
        }

        // Hanging red-handled screwdrivers
        for (int Sd = 0; Sd < 5; ++Sd)
        {
            const double Sx = 0.35 + double(Sd) * 0.11;
            const std::string Handle = Rec.ExtrudeCircle(
                ConstructBasisXY({ Sx, BenchDepth * 0.40 - 0.015, BenchHeight + 0.66 }),
                0.0,
                0.0,
                0.018,
                0.12,
                FeatureCombination::Separate,
                {},
                "BenchDriverHandle");
            Rec.CaptionBody(Handle, "BenchTool_DriverHandle_" + std::to_string(Sd + 1), "RedPlastic");

            const std::string Shaft = Rec.ExtrudeCircle(
                ConstructBasisXY({ Sx, BenchDepth * 0.40 - 0.015, BenchHeight + 0.46 }),
                0.0,
                0.0,
                0.007,
                0.20,
                FeatureCombination::Separate,
                {},
                "BenchDriverShaft");
            Rec.CaptionBody(Shaft, "BenchChrome_DriverShaft_" + std::to_string(Sd + 1), "Chrome");
        }

        if (TaskLightEnabled)
        {
            const std::string Hood = Rec.ExtrudeRect(
                ConstructBasisXY({ 0.0, BenchDepth * 0.22, BenchHeight + 1.03 }),
                0.0,
                0.0,
                BenchWidth * 0.92,
                0.28,
                0.010,
                SketchCornerShape::Chamfer,
                0.070,
                FeatureCombination::Separate,
                {},
                "BenchTaskHood");
            Rec.CaptionBody(Hood, "BenchFrame_TaskHood", "GunmetalAnodized");

            const std::string Diffuser = Rec.ExtrudeRect(
                ConstructBasisXY({ 0.0, BenchDepth * 0.22, BenchHeight + 1.008 }),
                0.0,
                0.0,
                BenchWidth * 0.84,
                0.14,
                0.006,
                SketchCornerShape::Fillet,
                0.022,
                FeatureCombination::Separate,
                {},
                "BenchTaskDiffuser");
            Rec.CaptionBody(Diffuser, "BenchLight_Diffuser", "Ceramic");
        }
    }

    // Optional cast-iron bench vise & portable carry toolbox
    if (BenchViseEnabled)
    {
        const double ViseX = -BenchWidth * 0.36;
        const double ViseY = -BenchDepth * 0.32;
        const std::string ViseBody = Rec.ExtrudeRect(
            ConstructBasisXY({ ViseX, ViseY, BenchHeight }),
            0.0,
            0.0,
            0.22,
            0.28,
            0.016,
            SketchCornerShape::Fillet,
            0.18,
            FeatureCombination::Separate,
            {},
            "BenchVise");
        Rec.CaptionBody(ViseBody, "BenchTool_Vise", "RedPlastic");

        const std::string TommyBar = Rec.ExtrudeCylinderBetween(
            { ViseX - 0.16, ViseY - 0.16, BenchHeight + 0.10 },
            { ViseX + 0.16, ViseY - 0.16, BenchHeight + 0.10 },
            0.012,
            FeatureCombination::Separate,
            {},
            "BenchViseBar");
        Rec.CaptionBody(TommyBar, "BenchChrome_ViseBar", "Chrome");

        const std::string CarryBox = Rec.ExtrudeRect(
            ConstructBasisXY({ 0.52, -0.05, BenchHeight }),
            0.0,
            0.0,
            0.54,
            0.30,
            0.014,
            SketchCornerShape::Chamfer,
            0.26,
            FeatureCombination::Separate,
            {},
            "BenchCarryBox");
        Rec.CaptionBody(CarryBox, "BenchTool_CarryBox", "RedPlastic");
    }

    // Optional banded 55-gallon steel oil drum beside bench
    if (OilDrumEnabled)
    {
        const double DrumX = -0.5 * BenchWidth - 0.42;
        const std::string DrumBody = Rec.ExtrudeCircle(
            ConstructBasisXY({ DrumX, 0.05, 0.0 }),
            0.0,
            0.0,
            0.29,
            0.88,
            FeatureCombination::Separate,
            {},
            "BenchOilDrum");
        Rec.CaptionBody(DrumBody, "BenchTool_OilDrum", "RedPlastic");

        for (int B = 0; B < 2; ++B)
        {
            const double BandZ = (B == 0) ? 0.28 : 0.58;
            const std::string Band = Rec.ExtrudeCircle(
                ConstructBasisXY({ DrumX, 0.05, BandZ }),
                0.0,
                0.0,
                0.305,
                0.034,
                FeatureCombination::Separate,
                {},
                "BenchOilDrumBand");
            Rec.CaptionBody(Band, "BenchSafety_DrumBand_" + std::to_string(B + 1), "Brass");
        }
    }

    return Rec.HealthyCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                      9. AIR COMPRESSOR & WELDING BOTTLE CART
//------------------------------------------------------------------------------------------------------------------------

bool BuildAirCompressorCartDocument(SketcherDocument& Document, std::string& OutDiagnostic)
{
    const SolidArcModularComponent Schema = Document.ModularComponent;
    ResetDocumentForRebuild(Document, Schema.DisplayTitle.empty() ? "AirCompressorCart" : Schema.DisplayTitle);
    ModularPropRecorder Rec { Document, OutDiagnostic };

    const double TankRadius            = RetrieveModularScalarReading(Schema, "TankRadius", 0.28);
    const double TankHeight            = RetrieveModularScalarReading(Schema, "TankHeight", 1.34);
    const bool   CoiledHoseEnabled     = RetrieveModularToggleEnabled(Schema, "CoiledHoseEnabled", true);
    const bool   WeldingCartEnabled    = RetrieveModularToggleEnabled(Schema, "WeldingCartEnabled", true);
    const bool   DualGasBottlesEnabled = RetrieveModularToggleEnabled(Schema, "DualGasBottlesEnabled", true);

    const double TankX = -0.35;

    // Skid base plate under vertical pressure tank
    const std::string BasePlate = Rec.ExtrudeRect(
        ConstructBasisXY({ TankX, 0.0, 0.0 }),
        0.0,
        0.0,
        TankRadius * 2.45,
        TankRadius * 2.45,
        0.024,
        SketchCornerShape::Fillet,
        0.14,
        FeatureCombination::Separate,
        {},
        "CompressorBase");
    Rec.CaptionBody(BasePlate, "CompressorPump_Base", "GunmetalAnodized");

    // Revolved domed 80-gallon pressure vessel meridian
    const std::vector<Vector2> TankMeridian {
        { 0.0,               0.14 },
        { TankRadius,        0.14 },
        { TankRadius,        0.14 + TankHeight },
        { TankRadius * 0.86, 0.14 + TankHeight + TankRadius * 0.45 },
        { TankRadius * 0.50, 0.14 + TankHeight + TankRadius * 0.82 },
        { 0.0,               0.14 + TankHeight + TankRadius * 0.96 },
    };
    const std::string TankKey = Rec.RevolveMeridian(
        ConstructBasisXZ({ TankX, 0.0, 0.0 }),
        TankMeridian,
        TwoPiReading,
        FeatureCombination::Separate,
        {},
        "CompressorTank");
    Rec.CaptionBody(TankKey, "CompressorTank_Vessel", "RedPlastic");

    // Top pump mounting plate, electric drive motor & cast twin-cylinder compressor head
    const double DeckZ = 0.14 + TankHeight + TankRadius * 0.96;
    const std::string DeckKey = Rec.ExtrudeRect(
        ConstructBasisXY({ TankX, 0.0, DeckZ }),
        0.0,
        0.0,
        0.64,
        0.44,
        0.018,
        SketchCornerShape::Fillet,
        0.048,
        FeatureCombination::Separate,
        {},
        "CompressorDeck");
    Rec.CaptionBody(DeckKey, "CompressorPump_Deck", "GunmetalAnodized");

    const std::string MotorCyl = Rec.ExtrudeCircle(
        ConstructBasisYZ({ TankX - 0.24, 0.0, DeckZ + 0.15 }),
        0.0,
        0.0,
        0.11,
        0.26,
        FeatureCombination::Separate,
        {},
        "CompressorMotor");
    Rec.CaptionBody(MotorCyl, "CompressorPump_Motor", "Gunmetal");

    const std::string PumpHead = Rec.ExtrudeRect(
        ConstructBasisXY({ TankX + 0.18, 0.0, DeckZ + 0.048 }),
        0.0,
        0.0,
        0.22,
        0.22,
        0.014,
        SketchCornerShape::Chamfer,
        0.28,
        FeatureCombination::Separate,
        {},
        "CompressorPumpHead");
    Rec.CaptionBody(PumpHead, "CompressorPump_Head", "GunmetalAnodized");

    const std::string GaugeDial = Rec.ExtrudeCircle(
        ConstructBasisYZ({ TankX + TankRadius + 0.01, -0.10, 0.14 + TankHeight * 0.85 }),
        0.0,
        0.0,
        0.044,
        0.065,
        FeatureCombination::Separate,
        {},
        "CompressorGauge");
    Rec.CaptionBody(GaugeDial, "CompressorChrome_Gauge", "Chrome");

    // Optional coiled safety-yellow pneumatic hose loops
    if (CoiledHoseEnabled)
    {
        for (int C = 0; C < 4; ++C)
        {
            const double LoopZ = 0.72 + double(C) * 0.065;
            const std::string LoopKey = Rec.RevolveTorusRing(
                ConstructBasisXZ({ TankX + TankRadius + 0.05, -0.16, 0.0 }),
                0.095,
                LoopZ,
                0.013,
                TwoPiReading,
                FeatureCombination::Separate,
                {},
                "CompressorHoseLoop");
            Rec.CaptionBody(LoopKey, "CompressorHose_" + std::to_string(C + 1), "Brass");
        }
    }

    // Optional welding bottle cart with domed argon/acetylene gas cylinders
    if (WeldingCartEnabled)
    {
        const double CartX = 0.52;
        const std::string CartBase = Rec.ExtrudeRect(
            ConstructBasisXY({ CartX, 0.0, 0.0 }),
            0.0,
            0.0,
            0.64,
            0.48,
            0.018,
            SketchCornerShape::Fillet,
            0.056,
            FeatureCombination::Separate,
            {},
            "WeldingCartBase");
        Rec.CaptionBody(CartBase, "CompressorPump_CartBase", "GunmetalAnodized");

        const std::vector<Vector2> FramePts {
            { CartX - 0.28, 0.05 },
            { CartX - 0.28, 1.38 },
            { CartX + 0.28, 1.38 },
            { CartX + 0.28, 0.05 },
        };
        const std::string CartFrame = Rec.SweepBentPipe(
            ConstructBasisXZ({ 0.0, 0.18, 0.0 }),
            FramePts,
            0.08,
            0.018,
            FeatureCombination::Separate,
            {},
            "WeldingCartFrame");
        Rec.CaptionBody(CartFrame, "CompressorPump_CartFrame", "GunmetalAnodized");

        // Primary blue shielding-gas bottle
        const std::vector<Vector2> BlueBottleMeridian {
            { 0.0,   0.056 },
            { 0.115, 0.056 },
            { 0.115, 1.38 },
            { 0.095, 1.47 },
            { 0.045, 1.54 },
            { 0.0,   1.55 },
        };
        const std::string BlueBottle = Rec.RevolveMeridian(
            ConstructBasisXZ({ CartX - 0.14, -0.02, 0.0 }),
            BlueBottleMeridian,
            TwoPiReading,
            FeatureCombination::Separate,
            {},
            "GasBottleBlue");
        Rec.CaptionBody(BlueBottle, "CompressorGasBlue_Cylinder", "BluePaint");

        const std::string BlueValve = Rec.ExtrudeCircle(
            ConstructBasisXY({ CartX - 0.14, -0.02, 1.54 }),
            0.0,
            0.0,
            0.028,
            0.12,
            FeatureCombination::Separate,
            {},
            "GasValveBlue");
        Rec.CaptionBody(BlueValve, "CompressorChrome_ValveBlue", "Chrome");

        if (DualGasBottlesEnabled)
        {
            const std::vector<Vector2> YellowBottleMeridian {
                { 0.0,   0.056 },
                { 0.110, 0.056 },
                { 0.110, 1.30 },
                { 0.090, 1.39 },
                { 0.042, 1.46 },
                { 0.0,   1.47 },
            };
            const std::string YellowBottle = Rec.RevolveMeridian(
                ConstructBasisXZ({ CartX + 0.14, -0.02, 0.0 }),
                YellowBottleMeridian,
                TwoPiReading,
                FeatureCombination::Separate,
                {},
                "GasBottleYellow");
            Rec.CaptionBody(YellowBottle, "CompressorGasYellow_Cylinder", "Brass");

            const std::string YellowValve = Rec.ExtrudeCircle(
                ConstructBasisXY({ CartX + 0.14, -0.02, 1.46 }),
                0.0,
                0.0,
                0.026,
                0.12,
                FeatureCombination::Separate,
                {},
                "GasValveYellow");
            Rec.CaptionBody(YellowValve, "CompressorChrome_ValveYellow", "Chrome");
        }
    }

    return Rec.HealthyCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                      10. RACING SLICK TIRE RACK & FLOOR JACK
//------------------------------------------------------------------------------------------------------------------------

bool BuildRacingTireRackDocument(SketcherDocument& Document, std::string& OutDiagnostic)
{
    const SolidArcModularComponent Schema = Document.ModularComponent;
    ResetDocumentForRebuild(Document, Schema.DisplayTitle.empty() ? "RacingTireRack" : Schema.DisplayTitle);
    ModularPropRecorder Rec { Document, OutDiagnostic };

    const double  RackWidth         = RetrieveModularScalarReading(Schema, "RackWidth", 2.40);
    const double  RackHeight        = RetrieveModularScalarReading(Schema, "RackHeight", 1.95);
    const int32_t TiresPerTier      = std::clamp(RetrieveModularIntegerReading(Schema, "TiresPerTier", 5), 2, 7);
    const bool    FloorJackEnabled  = RetrieveModularToggleEnabled(Schema, "FloorJackEnabled", true);
    const bool    JackStandsEnabled = RetrieveModularToggleEnabled(Schema, "JackStandsEnabled", true);

    // 4 upright tubular steel rack posts
    for (int Ix = 0; Ix < 2; ++Ix)
    {
        const double Sx = (Ix == 0) ? -1.0 : 1.0;
        for (int Iy = 0; Iy < 2; ++Iy)
        {
            const double Sy = (Iy == 0) ? -1.0 : 1.0;
            const std::string Post = Rec.ExtrudeCircle(
                ConstructBasisXY({ Sx * (0.5 * RackWidth), Sy * 0.34, 0.0 }),
                0.0,
                0.0,
                0.028,
                RackHeight,
                FeatureCombination::Separate,
                {},
                "TireRackPost");
            Rec.CaptionBody(Post, "TireRackFrame_Post_" + std::to_string(Ix * 2 + Iy + 1), "Gunmetal");
        }
    }

    // 2 tiers of safety-yellow tire support crossbars + seated racing slick tires with recessed alloy rims
    const std::array<double, 2> TierZ { 0.55, std::min(RackHeight - 0.52, 1.38) };
    const double TireSpacing = (RackWidth - 0.44) / double(std::max(1, TiresPerTier - 1));
    for (std::size_t TierIdx = 0u; TierIdx < TierZ.size(); ++TierIdx)
    {
        const double Rz = TierZ[TierIdx];
        for (int SyIdx = 0; SyIdx < 2; ++SyIdx)
        {
            const double Sy = (SyIdx == 0) ? -1.0 : 1.0;
            const std::string Bar = Rec.ExtrudeRect(
                ConstructBasisXY({ 0.0, Sy * 0.28, Rz }),
                0.0,
                0.0,
                RackWidth,
                0.068,
                0.006,
                SketchCornerShape::Chamfer,
                0.068,
                FeatureCombination::Separate,
                {},
                "TireRackBar");
            Rec.CaptionBody(Bar, "TireRackCrossbar_T" + std::to_string(TierIdx) + "_" + std::to_string(SyIdx), "Brass");
        }

        for (int32_t T = 0; T < TiresPerTier; ++T)
        {
            const double Tx = (TiresPerTier > 1) ? (-0.5 * (RackWidth - 0.44) + double(T) * TireSpacing) : 0.0;
            const std::string TireKey = Rec.ExtrudeCircle(
                ConstructBasisYZ({ Tx - 0.155, 0.0, Rz + 0.34 }),
                0.0,
                0.0,
                0.335,
                0.31,
                FeatureCombination::Separate,
                {},
                "RacingSlickTire");
            Rec.CaptionBody(TireKey, "TireRackTire_T" + std::to_string(TierIdx) + "_" + std::to_string(T), "VulcanRubber");

            const std::string RimKey = Rec.ExtrudeCircle(
                ConstructBasisYZ({ Tx - 0.165, 0.0, Rz + 0.34 }),
                0.0,
                0.0,
                0.18,
                0.33,
                FeatureCombination::Separate,
                {},
                "RacingSlickRim");
            Rec.CaptionBody(RimKey, "TireRackRim_T" + std::to_string(TierIdx) + "_" + std::to_string(T), "SatinAluminium");
        }
    }

    // Optional low-profile cherry-red hydraulic trolley floor jack
    if (FloorJackEnabled)
    {
        const std::string JackBody = Rec.ExtrudeRect(
            ConstructBasisXY({ -0.45, -0.92, 0.02 }),
            0.0,
            0.0,
            0.72,
            0.36,
            0.024,
            SketchCornerShape::Chamfer,
            0.12,
            FeatureCombination::Separate,
            {},
            "FloorJackBody");
        Rec.CaptionBody(JackBody, "TireRackJack_Chassis", "RedPlastic");

        const std::string PumpHandle = Rec.ExtrudeCylinderBetween(
            { -0.75, -1.02, 0.12 },
            { -1.35, -1.25, 0.96 },
            0.017,
            FeatureCombination::Separate,
            {},
            "FloorJackHandle");
        Rec.CaptionBody(PumpHandle, "TireRackRim_JackHandle", "Chrome");
    }

    // Optional pair of pyramid ratchet jack stands
    if (JackStandsEnabled)
    {
        for (int J = 0; J < 2; ++J)
        {
            const double Jx = (J == 0) ? 0.42 : 0.86;
            const std::vector<Vector2> StandMeridian {
                { 0.0,   0.0 },
                { 0.145, 0.0 },
                { 0.052, 0.36 },
                { 0.0,   0.36 },
            };
            const std::string StandKey = Rec.RevolveMeridian(
                ConstructBasisXZ({ Jx, -0.88, 0.0 }),
                StandMeridian,
                TwoPiReading,
                FeatureCombination::Separate,
                {},
                "JackStandBody");
            Rec.CaptionBody(StandKey, "TireRackCrossbar_Stand_" + std::to_string(J + 1), "Brass");

            const std::string Saddle = Rec.ExtrudeRect(
                ConstructBasisXY({ Jx, -0.88, 0.36 }),
                0.0,
                0.0,
                0.12,
                0.08,
                0.008,
                SketchCornerShape::Chamfer,
                0.048,
                FeatureCombination::Separate,
                {},
                "JackStandSaddle");
            Rec.CaptionBody(Saddle, "TireRackFrame_Saddle_" + std::to_string(J + 1), "GunmetalAnodized");
        }
    }

    return Rec.HealthyCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                      11. DIAGNOSTIC TELEMETRY CABINET
//------------------------------------------------------------------------------------------------------------------------

bool BuildDiagnosticCabinetDocument(SketcherDocument& Document, std::string& OutDiagnostic)
{
    const SolidArcModularComponent Schema = Document.ModularComponent;
    ResetDocumentForRebuild(Document, Schema.DisplayTitle.empty() ? "DiagnosticCabinet" : Schema.DisplayTitle);
    ModularPropRecorder Rec { Document, OutDiagnostic };

    const double  Width                   = RetrieveModularScalarReading(Schema, "CabinetWidth", 1.16);
    const double  Depth                   = RetrieveModularScalarReading(Schema, "CabinetDepth", 0.84);
    const double  Height                  = RetrieveModularScalarReading(Schema, "CabinetHeight", 1.64);
    const int32_t DrawerCount             = std::clamp(RetrieveModularIntegerReading(Schema, "DrawerCount", 4), 2, 6);
    const bool    TelemetryDisplayEnabled = RetrieveModularToggleEnabled(Schema, "TelemetryDisplayEnabled", true);
    const bool    CastersEnabled          = RetrieveModularToggleEnabled(Schema, "CastersEnabled", true);

    const double BaseZ = CastersEnabled ? 0.09 : 0.0;

    // Tall pit telemetry cabinet body
    const std::string CabinetKey = Rec.ExtrudeRect(
        ConstructBasisXY({ 0.0, 0.0, BaseZ }),
        0.0,
        0.0,
        Width,
        Depth,
        0.020,
        SketchCornerShape::Chamfer,
        Height - BaseZ,
        FeatureCombination::Separate,
        {},
        "DiagCabinetBody");
    Rec.CaptionBody(CabinetKey, "DiagCabinet_Main", "RedPlastic");

    // Full-width chrome drawer pulls
    const double LowerSpan = (Height - BaseZ) * 0.52;
    const double StepZ     = LowerSpan / double(DrawerCount);
    for (int32_t Dr = 0; Dr < DrawerCount; ++Dr)
    {
        const double Z = BaseZ + 0.14 + double(Dr) * StepZ;
        const std::string PullKey = Rec.ExtrudeRect(
            ConstructBasisXY({ 0.0, -0.5 * Depth - 0.015, Z }),
            0.0,
            0.0,
            Width * 0.84,
            0.030,
            0.005,
            SketchCornerShape::Chamfer,
            0.032,
            FeatureCombination::Separate,
            {},
            "DiagDrawerPull");
        Rec.CaptionBody(PullKey, "DiagPull_" + std::to_string(Dr + 1), "Chrome");
    }

    // Backlit telemetry display bay on upper front face
    if (TelemetryDisplayEnabled)
    {
        const std::string Bezel = Rec.ExtrudeRect(
            ConstructBasisXY({ 0.0, -0.5 * Depth - 0.012, Height - 0.60 }),
            0.0,
            0.0,
            Width * 0.86,
            0.024,
            0.012,
            SketchCornerShape::Chamfer,
            0.52,
            FeatureCombination::Separate,
            {},
            "DiagBezel");
        Rec.CaptionBody(Bezel, "DiagCaster_Bezel", "GunmetalAnodized");

        const std::string Screen = Rec.ExtrudeRect(
            ConstructBasisXY({ 0.0, -0.5 * Depth - 0.022, Height - 0.56 }),
            0.0,
            0.0,
            Width * 0.78,
            0.018,
            0.006,
            SketchCornerShape::Fillet,
            0.44,
            FeatureCombination::Separate,
            {},
            "DiagDisplayScreen");
        Rec.CaptionBody(Screen, "DiagDisplay_Screen", "BluePaint");
    }

    // 4 rubber swivel casters
    if (CastersEnabled)
    {
        for (int Ix = 0; Ix < 2; ++Ix)
        {
            const double Sx = (Ix == 0) ? -1.0 : 1.0;
            for (int Iy = 0; Iy < 2; ++Iy)
            {
                const double Sy = (Iy == 0) ? -1.0 : 1.0;
                const std::string Caster = Rec.ExtrudeCircle(
                    ConstructBasisXY({ Sx * (Width * 0.39), Sy * (Depth * 0.38), 0.0 }),
                    0.0,
                    0.0,
                    0.048,
                    BaseZ,
                    FeatureCombination::Separate,
                    {},
                    "DiagCaster");
                Rec.CaptionBody(Caster, "DiagCaster_" + std::to_string(Ix * 2 + Iy + 1), "Rubber");
            }
        }
    }

    return Rec.HealthyCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                      12. FLOOR CABLE PROTECTOR RAMP & HOSES
//------------------------------------------------------------------------------------------------------------------------

bool BuildFloorCableRampDocument(SketcherDocument& Document, std::string& OutDiagnostic)
{
    const SolidArcModularComponent Schema = Document.ModularComponent;
    ResetDocumentForRebuild(Document, Schema.DisplayTitle.empty() ? "FloorCableRamp" : Schema.DisplayTitle);
    ModularPropRecorder Rec { Document, OutDiagnostic };

    const double  RampLength            = RetrieveModularScalarReading(Schema, "RampLength", 2.80);
    const double  RampWidth             = RetrieveModularScalarReading(Schema, "RampWidth", 0.48);
    const double  RampHeight            = RetrieveModularScalarReading(Schema, "RampHeight", 0.068);
    const int32_t ChannelCount          = std::clamp(RetrieveModularIntegerReading(Schema, "ChannelCount", 3), 1, 5);
    const bool    PneumaticHosesEnabled = RetrieveModularToggleEnabled(Schema, "PneumaticHosesEnabled", true);

    // Trapezoidal chamfered heavy-duty rubber ramp body extruded along X
    const double HalfW = 0.5 * RampWidth;
    const double TopHalfW = HalfW * 0.62;
    const std::vector<Vector2> RampSection {
        { -HalfW,    0.0 },
        {  HalfW,    0.0 },
        {  TopHalfW, RampHeight },
        { -TopHalfW, RampHeight },
    };
    const std::string RampBase = Rec.ExtrudePolygon(
        ConstructBasisYZ({ -0.5 * RampLength, 0.0, 0.0 }),
        RampSection,
        0.008,
        SketchCornerShape::Fillet,
        RampLength,
        FeatureCombination::Separate,
        {},
        "CableRampBase");
    Rec.CaptionBody(RampBase, "CableRampBase_Rubber", "Rubber");

    // Safety-yellow hinged tread lid sections along top of ramp
    const double LidSegmentLen = (RampLength - 0.10) / double(ChannelCount);
    for (int32_t C = 0; C < ChannelCount; ++C)
    {
        const double SegX = -0.5 * RampLength + 0.05 + (double(C) + 0.5) * LidSegmentLen;
        const std::string Lid = Rec.ExtrudeRect(
            ConstructBasisXY({ SegX, 0.0, RampHeight }),
            0.0,
            0.0,
            LidSegmentLen - 0.035,
            TopHalfW * 1.82,
            0.010,
            SketchCornerShape::Chamfer,
            0.014,
            FeatureCombination::Separate,
            {},
            "CableRampLid");
        Rec.CaptionBody(Lid, "CableRampLid_" + std::to_string(C + 1), "Brass");
    }

    // Optional routed pneumatic rubber & safety-yellow shop air hoses extending out from the ramp
    if (PneumaticHosesEnabled)
    {
        const std::vector<Vector2> HosePathA {
            { -0.5 * RampLength - 1.40, -0.55 },
            { -0.5 * RampLength - 0.45, -0.14 },
            {  0.5 * RampLength + 0.45, -0.14 },
            {  0.5 * RampLength + 1.55,  0.65 },
        };
        const std::string HoseA = Rec.SweepBentPipe(
            ConstructBasisXY({ 0.0, 0.0, 0.018 }),
            HosePathA,
            0.22,
            0.016,
            FeatureCombination::Separate,
            {},
            "PneumaticHosePrimary");
        Rec.CaptionBody(HoseA, "CableRampHosePrimary", "Rubber");

        const std::vector<Vector2> HosePathB {
            { -0.5 * RampLength - 1.25,  0.62 },
            { -0.5 * RampLength - 0.35,  0.14 },
            {  0.5 * RampLength + 0.35,  0.14 },
            {  0.5 * RampLength + 1.35, -0.58 },
        };
        const std::string HoseB = Rec.SweepBentPipe(
            ConstructBasisXY({ 0.0, 0.0, 0.016 }),
            HosePathB,
            0.22,
            0.014,
            FeatureCombination::Separate,
            {},
            "PneumaticHoseSecondary");
        Rec.CaptionBody(HoseB, "CableRampHoseSecondary", "Brass");
    }

    return Rec.HealthyCondition;
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                  PUBLIC FUNCTIONS
//------------------------------------------------------------------------------------------------------------------------

const std::array<ModularPropDescriptor, static_cast<std::size_t>(ModularPropOrdinal::Count)>&
QueryModularPropDescriptors() noexcept
{
    return ModularPropDescriptors;
}

const ModularPropDescriptor&
RetrieveModularPropDescriptor(ModularPropOrdinal Ordinal) noexcept
{
    const std::size_t Idx = static_cast<std::size_t>(Ordinal);
    return ModularPropDescriptors[Idx < ModularPropDescriptors.size() ? Idx : 0u];
}

SolidArcModularComponent ConstructDefaultModularPropSchema(ModularPropOrdinal Ordinal)
{
    const ModularPropDescriptor& Desc = RetrieveModularPropDescriptor(Ordinal);

    SolidArcModularComponent Schema {};
    Schema.ActiveCondition     = true;
    Schema.SchemaVersion       = 1u;
    Schema.ComponentIdentifier = std::string(Desc.Identifier);
    Schema.DisplayTitle        = std::string(Desc.DisplayTitle);
    Schema.CategoryTitle       = std::string(Desc.CategoryTitle);
    Schema.BuilderIdentifier   = std::string(Desc.BuilderIdentifier);

    switch (Ordinal)
    {
    case ModularPropOrdinal::ModularStair:
        Schema.Controls = {
            ConstructScalarControl("StepLength",    "Step Length",    "Steps", "m", 1.20,  0.50, 3.50, 0.02),
            ConstructScalarControl("StepWidth",     "Step Width",     "Steps", "m", 0.30,  0.18, 0.60, 0.01),
            ConstructScalarControl("StepThickness", "Step Thickness", "Steps", "m", 0.055, 0.025, 0.14, 0.005),
            ConstructScalarControl("RiserHeight",   "Riser Height",   "Steps", "m", 0.185, 0.12, 0.28, 0.005),
            ConstructIntegerControl("StepCount",    "Step Count",     "Steps", 10, 2, 28),
            ConstructToggleControl("ClosedRisersEnabled", "Closed Risers", "Steps", false),

            ConstructToggleControl("StringerEnabled", "Include Stringers", "Stringers", true),
            ConstructScalarControl("StringerWidth",  "Stringer Width",  "Stringers", "m", 0.065, 0.03, 0.16, 0.005, "StringerEnabled", true),
            ConstructScalarControl("StringerHeight", "Stringer Height", "Stringers", "m", 0.24,  0.12, 0.45, 0.01,  "StringerEnabled", true),

            ConstructToggleControl("RailingEnabled", "Include Railing", "Railing", true),
            ConstructScalarControl("RailingHeight",  "Railing Height",  "Railing", "m", 0.95, 0.65, 1.35, 0.02, "RailingEnabled", true),
            ConstructChoiceControl("RailingSide",    "Railing Side",    "Railing", { "Left", "Right", "Both" }, 2, "RailingEnabled", true),
            ConstructScalarControl("PostRadius",     "Post Radius",     "Railing", "m", 0.020, 0.010, 0.045, 0.002, "RailingEnabled", true),
            ConstructScalarControl("HandrailRadius", "Handrail Radius", "Railing", "m", 0.024, 0.012, 0.050, 0.002, "RailingEnabled", true),
            ConstructToggleControl("MidRailEnabled", "Include Mid-Rail","Railing", true, "RailingEnabled", true),
        };
        Schema.ColourChannels = {
            ConstructColourChannel("TreadFinish",    "Tread Finish",    { 0.62f, 0.43f, 0.26f, 1.0f }, 0.00f, 0.46f, 0.10f, "TimberBench",  { "StairTread_*" }),
            ConstructColourChannel("StringerFinish", "Stringer Frame",  { 0.19f, 0.21f, 0.25f, 1.0f }, 0.78f, 0.34f, 0.00f, "FanHousing",   { "StairStringer_*", "StairRiser_*" }),
            ConstructColourChannel("RailingFinish",  "Railing Tube",    { 0.84f, 0.86f, 0.89f, 1.0f }, 0.95f, 0.18f, 0.00f, "Chrome",       { "StairRailing_*" }),
            ConstructColourChannel("HardwareFinish", "Anchor Hardware", { 0.32f, 0.34f, 0.38f, 1.0f }, 0.85f, 0.30f, 0.00f, "DarkMetal",    { "StairHardware_*" }),
        };
        break;

    case ModularPropOrdinal::TetherWorkstation:
        Schema.Controls = {
            ConstructScalarControl("DeskWidth",  "Desk Width",  "Dimensions", "m", 1.48, 0.90, 2.40, 0.02),
            ConstructScalarControl("DeskDepth",  "Desk Depth",  "Dimensions", "m", 0.72, 0.45, 1.20, 0.02),
            ConstructScalarControl("DeskHeight", "Desk Height", "Dimensions", "m", 0.78, 0.62, 1.05, 0.01),
            ConstructToggleControl("LaptopEnabled",      "Calibration Laptop", "Equipment", true),
            ConstructToggleControl("FlightCasesEnabled", "Pelican Flight Cases","Equipment", true),
            ConstructToggleControl("CoiledCableEnabled", "Coiled Power Cable",  "Equipment", true),
        };
        Schema.ColourChannels = {
            ConstructColourChannel("DesktopFinish", "Desktop Slab",  { 0.14f, 0.15f, 0.18f, 1.0f }, 0.25f, 0.36f, 0.00f, "DarkMetal",    { "WorkstationDesktop" }),
            ConstructColourChannel("FrameFinish",   "Steel Frame",   { 0.18f, 0.20f, 0.24f, 1.0f }, 0.80f, 0.28f, 0.00f, "DarkMetal",    { "WorkstationFrame_*" }),
            ConstructColourChannel("ScreenFinish",  "Tether Display",{ 0.22f, 0.54f, 0.86f, 1.0f }, 0.00f, 0.14f, 0.40f, "TetherScreen", { "WorkstationScreen" }),
            ConstructColourChannel("CaseFinish",    "Flight Cases",  { 0.22f, 0.24f, 0.28f, 1.0f }, 0.05f, 0.56f, 0.00f, "PelicanCase",  { "WorkstationCase_*" }),
            ConstructColourChannel("CableFinish",   "Rubber Cable",  { 0.09f, 0.09f, 0.10f, 1.0f }, 0.00f, 0.78f, 0.00f, "Rubber",       { "WorkstationCable_*" }),
        };
        break;

    case ModularPropOrdinal::GripCasesPack:
        Schema.Controls = {
            ConstructScalarControl("PrimaryLength", "Primary Length", "Dimensions", "m", 0.68, 0.40, 1.10, 0.02),
            ConstructScalarControl("PrimaryWidth",  "Primary Width",  "Dimensions", "m", 0.48, 0.30, 0.80, 0.02),
            ConstructScalarControl("PrimaryHeight", "Primary Height", "Dimensions", "m", 0.36, 0.20, 0.60, 0.02),
            ConstructIntegerControl("RibCount",     "Reinforcing Ribs", "Details", 5, 2, 9),
            ConstructToggleControl("StandingCaseEnabled", "Standing Case",     "Equipment", true),
            ConstructToggleControl("CoiledCableEnabled",  "Coiled Power Cable","Equipment", true),
        };
        Schema.ColourChannels = {
            ConstructColourChannel("CaseFinish",   "Case Polymer",  { 0.22f, 0.24f, 0.29f, 1.0f }, 0.05f, 0.56f, 0.00f, "PelicanCase", { "GripCase_*" }),
            ConstructColourChannel("RibFinish",    "Ribs & Latches",{ 0.12f, 0.13f, 0.16f, 1.0f }, 0.35f, 0.42f, 0.00f, "DarkMetal",   { "GripRib_*" }),
            ConstructColourChannel("HandleFinish", "Chrome Handle", { 0.88f, 0.90f, 0.92f, 1.0f }, 0.96f, 0.14f, 0.00f, "Chrome",      { "GripHandle_*" }),
            ConstructColourChannel("CableFinish",  "Power Cable",   { 0.09f, 0.09f, 0.10f, 1.0f }, 0.00f, 0.78f, 0.00f, "Rubber",      { "GripCable_*" }),
        };
        break;

    case ModularPropOrdinal::StudioWindFan:
        Schema.Controls = {
            ConstructScalarControl("StandHeight", "Hub Height",  "Dimensions", "m", 1.28, 0.85, 2.10, 0.02),
            ConstructScalarControl("DrumRadius",  "Drum Radius", "Dimensions", "m", 0.52, 0.32, 0.78, 0.02),
            ConstructScalarControl("DrumDepth",   "Drum Depth",  "Dimensions", "m", 0.36, 0.22, 0.58, 0.02),
            ConstructIntegerControl("BladeCount", "Impeller Blades", "Rotor", 5, 3, 9),
            ConstructToggleControl("SafetyGrilleEnabled", "Safety Grilles",   "Safety", true),
            ConstructIntegerControl("GrilleRingCount",    "Grille Rings",     "Safety", 3, 1, 5, "SafetyGrilleEnabled", true),
            ConstructToggleControl("ControlBoxEnabled",   "DMX Speed Control","Electronics", true),
        };
        Schema.ColourChannels = {
            ConstructColourChannel("ShroudFinish", "Blower Shroud",  { 0.25f, 0.28f, 0.33f, 1.0f }, 0.72f, 0.38f, 0.00f, "FanHousing", { "FanShroud_*" }),
            ConstructColourChannel("BladeFinish",  "Impeller Blades",{ 0.74f, 0.78f, 0.84f, 1.0f }, 0.90f, 0.22f, 0.00f, "FanBlade",   { "FanBlade_*" }),
            ConstructColourChannel("ChromeFinish", "Stand & Grilles",{ 0.90f, 0.92f, 0.94f, 1.0f }, 0.98f, 0.12f, 0.00f, "Chrome",     { "FanChrome_*" }),
            ConstructColourChannel("MotorFinish",  "Motor & Base",   { 0.14f, 0.15f, 0.18f, 1.0f }, 0.65f, 0.36f, 0.00f, "DarkMetal",  { "FanMotor_*" }),
            ConstructColourChannel("CasterFinish", "Rubber Casters", { 0.10f, 0.10f, 0.11f, 1.0f }, 0.00f, 0.80f, 0.00f, "Rubber",     { "FanCaster_*" }),
        };
        break;

    case ModularPropOrdinal::HydraulicCarLift:
        Schema.Controls = {
            ConstructScalarControl("LiftHeight", "Deck Lift Height", "Elevation",  "m", 2.12, 0.30, 2.65, 0.05),
            ConstructScalarControl("PostHeight", "Column Height",    "Elevation",  "m", 3.85, 2.80, 4.60, 0.05),
            ConstructScalarControl("DeckLength", "Runway Length",    "Dimensions", "m", 4.75, 3.80, 5.80, 0.05),
            ConstructScalarControl("DeckWidth",  "Span Width",       "Dimensions", "m", 2.48, 2.10, 3.10, 0.04),
            ConstructToggleControl("ApproachRampsEnabled", "Approach Ramps",     "Attachments", true),
            ConstructToggleControl("PowerUnitEnabled",     "Hydraulic Power Pack","Attachments", true),
        };
        Schema.ColourChannels = {
            ConstructColourChannel("ColumnFinish",    "Steel Columns",  { 0.26f, 0.29f, 0.34f, 1.0f }, 0.76f, 0.36f, 0.00f, "FanHousing",    { "LiftColumn_*" }),
            ConstructColourChannel("SafetyFinish",    "Safety Accents", { 0.90f, 0.70f, 0.12f, 1.0f }, 0.10f, 0.26f, 0.55f, "SafetyYellow",  { "LiftSafety_*" }),
            ConstructColourChannel("RunwayFinish",    "Runway Decks",   { 0.22f, 0.24f, 0.28f, 1.0f }, 0.70f, 0.44f, 0.00f, "DarkMetal",     { "LiftRunway_*" }),
            ConstructColourChannel("HydraulicFinish", "Chrome Rams",    { 0.92f, 0.93f, 0.95f, 1.0f }, 0.98f, 0.08f, 0.00f, "Chrome",        { "LiftHydraulic_*" }),
            ConstructColourChannel("PowerPackFinish", "Power Unit Red", { 0.78f, 0.12f, 0.14f, 1.0f }, 0.12f, 0.22f, 0.70f, "CherryRedTool", { "LiftPowerPack_*" }),
        };
        break;

    case ModularPropOrdinal::DoubleBankToolChest:
        Schema.Controls = {
            ConstructScalarControl("CabinetWidth", "Cabinet Width", "Dimensions", "m", 1.86, 1.10, 2.50, 0.02),
            ConstructScalarControl("CabinetDepth", "Cabinet Depth", "Dimensions", "m", 0.68, 0.48, 0.95, 0.02),
            ConstructScalarControl("BaseHeight",   "Base Height",   "Dimensions", "m", 0.96, 0.75, 1.25, 0.02),
            ConstructIntegerControl("DrawerRows",  "Drawer Rows",   "Drawers", 5, 2, 7),
            ConstructToggleControl("TopHutchEnabled",    "Top Machinist Hutch", "Attachments", true),
            ConstructToggleControl("ImpactToolsEnabled", "Sockets & Impact Gun","Attachments", true),
        };
        Schema.ColourChannels = {
            ConstructColourChannel("CabinetFinish",    "Cherry-Red Enamel", { 0.78f, 0.11f, 0.13f, 1.0f }, 0.14f, 0.20f, 0.80f, "CherryRedTool", { "ToolChestCabinet_*" }),
            ConstructColourChannel("DrawerPullFinish", "Chrome Trim",       { 0.90f, 0.92f, 0.94f, 1.0f }, 0.96f, 0.12f, 0.00f, "Chrome",        { "ToolChestPull_*" }),
            ConstructColourChannel("MatFinish",        "Top Rubber Mat",    { 0.12f, 0.12f, 0.14f, 1.0f }, 0.00f, 0.78f, 0.00f, "Rubber",        { "ToolChestMat_*" }),
            ConstructColourChannel("CasterFinish",     "Swivel Casters",    { 0.09f, 0.09f, 0.10f, 1.0f }, 0.00f, 0.82f, 0.00f, "Rubber",        { "ToolChestCaster_*" }),
        };
        break;

    case ModularPropOrdinal::RollingToolCart:
        Schema.Controls = {
            ConstructScalarControl("CartWidth",  "Cart Width",  "Dimensions", "m", 1.55, 0.95, 2.10, 0.02),
            ConstructScalarControl("CartDepth",  "Cart Depth",  "Dimensions", "m", 0.72, 0.50, 1.00, 0.02),
            ConstructScalarControl("CartHeight", "Cart Height", "Dimensions", "m", 0.94, 0.74, 1.18, 0.02),
            ConstructToggleControl("TopToolboxEnabled", "Top Drawer Toolbox", "Loadout", true),
            ConstructToggleControl("SpareTiresEnabled", "Spare Racing Slicks","Loadout", true),
            ConstructToggleControl("OilCanEnabled",     "Race-Oil Jerrycan",  "Loadout", true),
        };
        Schema.ColourChannels = {
            ConstructColourChannel("FrameFinish",   "Chrome Frame",  { 0.88f, 0.90f, 0.93f, 1.0f }, 0.96f, 0.14f, 0.00f, "Chrome",            { "CartFrame_*" }),
            ConstructColourChannel("ToolboxFinish", "Toolbox Red",   { 0.78f, 0.11f, 0.13f, 1.0f }, 0.14f, 0.22f, 0.75f, "CherryRedTool",     { "CartToolbox_*" }),
            ConstructColourChannel("TireFinish",    "Slick Rubber",  { 0.11f, 0.11f, 0.12f, 1.0f }, 0.00f, 0.76f, 0.00f, "VehicleTireRubber", { "CartTire_*" }),
            ConstructColourChannel("RimFinish",     "Forged Alloy",  { 0.78f, 0.80f, 0.84f, 1.0f }, 0.92f, 0.20f, 0.00f, "VehicleRimAlloy",   { "CartRim_*" }),
            ConstructColourChannel("CasterFinish",  "Caster Rubber", { 0.09f, 0.09f, 0.10f, 1.0f }, 0.00f, 0.82f, 0.00f, "Rubber",            { "CartCaster_*" }),
        };
        break;

    case ModularPropOrdinal::MechanicWorkbench:
        Schema.Controls = {
            ConstructScalarControl("BenchWidth",  "Bench Width",  "Dimensions", "m", 2.25, 1.40, 3.20, 0.04),
            ConstructScalarControl("BenchDepth",  "Bench Depth",  "Dimensions", "m", 0.82, 0.60, 1.15, 0.02),
            ConstructScalarControl("BenchHeight", "Bench Height", "Dimensions", "m", 0.94, 0.78, 1.12, 0.02),
            ConstructToggleControl("PegboardEnabled",  "Tool Pegboard",     "Backboard", true),
            ConstructToggleControl("TaskLightEnabled", "Overhead LED Hood", "Backboard", true, "PegboardEnabled", true),
            ConstructToggleControl("BenchViseEnabled", "Vise & Carry Box",  "Tools",     true),
            ConstructToggleControl("OilDrumEnabled",   "55-Gal Oil Drum",   "Tools",     true),
        };
        Schema.ColourChannels = {
            ConstructColourChannel("TimberFinish",        "Butcher Block",  { 0.64f, 0.45f, 0.26f, 1.0f }, 0.00f, 0.50f, 0.10f, "TimberBench",      { "BenchTimber_*" }),
            ConstructColourChannel("FrameFinish",         "Steel Frame",    { 0.22f, 0.25f, 0.29f, 1.0f }, 0.72f, 0.40f, 0.00f, "FanHousing",       { "BenchFrame_*" }),
            ConstructColourChannel("ToolAccentFinish",    "Tool Red",       { 0.76f, 0.12f, 0.14f, 1.0f }, 0.14f, 0.24f, 0.65f, "CherryRedTool",    { "BenchTool_*" }),
            ConstructColourChannel("ChromeFinish",        "Chrome Tools",   { 0.90f, 0.92f, 0.94f, 1.0f }, 0.96f, 0.12f, 0.00f, "Chrome",           { "BenchChrome_*" }),
            ConstructColourChannel("SafetyBandFinish",    "Drum Bands",     { 0.90f, 0.70f, 0.12f, 1.0f }, 0.12f, 0.28f, 0.45f, "SafetyYellow",     { "BenchSafety_*" }),
            ConstructColourChannel("LightDiffuserFinish", "LED Diffuser",   { 0.96f, 0.97f, 0.99f, 1.0f }, 0.00f, 0.20f, 0.00f, "EmissiveDiffuser", { "BenchLight_*" }),
        };
        break;

    case ModularPropOrdinal::AirCompressorCart:
        Schema.Controls = {
            ConstructScalarControl("TankRadius", "Tank Radius", "Vessel", "m", 0.28, 0.18, 0.42, 0.01),
            ConstructScalarControl("TankHeight", "Tank Height", "Vessel", "m", 1.34, 0.85, 1.85, 0.02),
            ConstructToggleControl("CoiledHoseEnabled",     "Coiled Air Hose",   "Pneumatics", true),
            ConstructToggleControl("WeldingCartEnabled",    "Welding Cart",      "Welding",    true),
            ConstructToggleControl("DualGasBottlesEnabled", "Dual Gas Cylinders","Welding",    true, "WeldingCartEnabled", true),
        };
        Schema.ColourChannels = {
            ConstructColourChannel("TankFinish",      "Tank Enamel",       { 0.78f, 0.11f, 0.13f, 1.0f }, 0.15f, 0.20f, 0.80f, "CherryRedTool",  { "CompressorTank_*" }),
            ConstructColourChannel("PumpFinish",      "Pump & Cart Steel", { 0.20f, 0.22f, 0.26f, 1.0f }, 0.74f, 0.38f, 0.00f, "DarkMetal",      { "CompressorPump_*" }),
            ConstructColourChannel("HoseFinish",      "Pneumatic Hose",    { 0.92f, 0.72f, 0.12f, 1.0f }, 0.00f, 0.45f, 0.00f, "SafetyYellow",   { "CompressorHose_*" }),
            ConstructColourChannel("GasBlueFinish",   "Shield Gas Blue",   { 0.18f, 0.44f, 0.78f, 1.0f }, 0.18f, 0.24f, 0.60f, "StadiumSkyBlue", { "CompressorGasBlue_*" }),
            ConstructColourChannel("GasYellowFinish", "Fuel Gas Yellow",   { 0.90f, 0.70f, 0.14f, 1.0f }, 0.18f, 0.24f, 0.60f, "SafetyYellow",   { "CompressorGasYellow_*" }),
            ConstructColourChannel("ChromeFinish",    "Gauges & Valves",   { 0.90f, 0.92f, 0.94f, 1.0f }, 0.96f, 0.12f, 0.00f, "Chrome",         { "CompressorChrome_*" }),
        };
        break;

    case ModularPropOrdinal::RacingTireRack:
        Schema.Controls = {
            ConstructScalarControl("RackWidth",    "Rack Width",     "Dimensions", "m", 2.40, 1.40, 3.60, 0.05),
            ConstructScalarControl("RackHeight",   "Rack Height",    "Dimensions", "m", 1.95, 1.50, 2.50, 0.05),
            ConstructIntegerControl("TiresPerTier","Tires Per Tier", "Loadout", 5, 2, 7),
            ConstructToggleControl("FloorJackEnabled",  "Hydraulic Floor Jack", "Service", true),
            ConstructToggleControl("JackStandsEnabled", "Pyramid Jack Stands",  "Service", true),
        };
        Schema.ColourChannels = {
            ConstructColourChannel("FrameFinish",    "Steel Posts",     { 0.25f, 0.28f, 0.33f, 1.0f }, 0.74f, 0.38f, 0.00f, "FanHousing",        { "TireRackFrame_*" }),
            ConstructColourChannel("CrossbarFinish", "Safety Crossbars",{ 0.90f, 0.70f, 0.12f, 1.0f }, 0.10f, 0.26f, 0.50f, "SafetyYellow",      { "TireRackCrossbar_*" }),
            ConstructColourChannel("TireFinish",     "Slick Rubber",    { 0.10f, 0.10f, 0.11f, 1.0f }, 0.00f, 0.76f, 0.00f, "VehicleTireRubber", { "TireRackTire_*" }),
            ConstructColourChannel("RimFinish",      "Forged Alloy",    { 0.80f, 0.82f, 0.86f, 1.0f }, 0.94f, 0.18f, 0.00f, "VehicleRimAlloy",   { "TireRackRim_*" }),
            ConstructColourChannel("JackFinish",     "Floor Jack Red",  { 0.78f, 0.11f, 0.13f, 1.0f }, 0.14f, 0.22f, 0.70f, "CherryRedTool",     { "TireRackJack_*" }),
        };
        break;

    case ModularPropOrdinal::DiagnosticCabinet:
        Schema.Controls = {
            ConstructScalarControl("CabinetWidth",  "Cabinet Width",  "Dimensions", "m", 1.16, 0.75, 1.80, 0.02),
            ConstructScalarControl("CabinetDepth",  "Cabinet Depth",  "Dimensions", "m", 0.84, 0.55, 1.20, 0.02),
            ConstructScalarControl("CabinetHeight", "Cabinet Height", "Dimensions", "m", 1.64, 1.20, 2.10, 0.02),
            ConstructIntegerControl("DrawerCount",  "Drawer Count",   "Drawers", 4, 2, 6),
            ConstructToggleControl("TelemetryDisplayEnabled", "Telemetry Display", "Electronics", true),
            ConstructToggleControl("CastersEnabled",          "Swivel Casters",    "Mobility",    true),
        };
        Schema.ColourChannels = {
            ConstructColourChannel("CabinetFinish", "Cabinet Enamel",    { 0.78f, 0.11f, 0.13f, 1.0f }, 0.14f, 0.20f, 0.80f, "CherryRedTool", { "DiagCabinet_*" }),
            ConstructColourChannel("DisplayFinish", "Telemetry Screen",  { 0.22f, 0.56f, 0.88f, 1.0f }, 0.00f, 0.12f, 0.40f, "TetherScreen",  { "DiagDisplay_*" }),
            ConstructColourChannel("PullFinish",    "Chrome Pulls",      { 0.90f, 0.92f, 0.94f, 1.0f }, 0.96f, 0.12f, 0.00f, "Chrome",        { "DiagPull_*" }),
            ConstructColourChannel("CasterFinish",  "Casters & Bezel",   { 0.10f, 0.10f, 0.11f, 1.0f }, 0.00f, 0.80f, 0.00f, "Rubber",        { "DiagCaster_*" }),
        };
        break;

    case ModularPropOrdinal::FloorCableRamp:
        Schema.Controls = {
            ConstructScalarControl("RampLength", "Ramp Length", "Dimensions", "m", 2.80, 1.00, 6.00, 0.10),
            ConstructScalarControl("RampWidth",  "Ramp Width",  "Dimensions", "m", 0.48, 0.30, 0.80, 0.02),
            ConstructScalarControl("RampHeight", "Ramp Height", "Dimensions", "m", 0.068, 0.04, 0.12, 0.004),
            ConstructIntegerControl("ChannelCount", "Lid Sections", "Protection", 3, 1, 5),
            ConstructToggleControl("PneumaticHosesEnabled", "Shop Air Hoses", "Hoses", true),
        };
        Schema.ColourChannels = {
            ConstructColourChannel("BaseRubberFinish",    "Ramp Base Rubber", { 0.10f, 0.10f, 0.11f, 1.0f }, 0.00f, 0.82f, 0.00f, "Rubber",       { "CableRampBase_*" }),
            ConstructColourChannel("SafetyLidFinish",     "Safety Tread Lid", { 0.92f, 0.72f, 0.12f, 1.0f }, 0.05f, 0.32f, 0.30f, "SafetyYellow", { "CableRampLid_*" }),
            ConstructColourChannel("PrimaryHoseFinish",   "Black Air Hose",   { 0.11f, 0.11f, 0.12f, 1.0f }, 0.00f, 0.75f, 0.00f, "Rubber",       { "CableRampHosePrimary" }),
            ConstructColourChannel("SecondaryHoseFinish", "Yellow Air Hose",  { 0.90f, 0.70f, 0.14f, 1.0f }, 0.00f, 0.45f, 0.00f, "SafetyYellow", { "CableRampHoseSecondary" }),
        };
        break;

    case ModularPropOrdinal::Count:
        break;
    }

    return Schema;
}

void RegisterBuiltInModularPropBuilders()
{
    static std::once_flag RegistrationOnce {};
    std::call_once(RegistrationOnce, []()
    {
        RegisterModularComponentBuilder("SolidArc.ModularStair",        BuildModularStairDocument);
        RegisterModularComponentBuilder("SolidArc.TetherWorkstation",   BuildTetherWorkstationDocument);
        RegisterModularComponentBuilder("SolidArc.GripCasesPack",       BuildGripCasesPackDocument);
        RegisterModularComponentBuilder("SolidArc.StudioWindFan",       BuildStudioWindFanDocument);
        RegisterModularComponentBuilder("SolidArc.HydraulicCarLift",    BuildHydraulicCarLiftDocument);
        RegisterModularComponentBuilder("SolidArc.DoubleBankToolChest", BuildDoubleBankToolChestDocument);
        RegisterModularComponentBuilder("SolidArc.RollingToolCart",     BuildRollingToolCartDocument);
        RegisterModularComponentBuilder("SolidArc.MechanicWorkbench",   BuildMechanicWorkbenchDocument);
        RegisterModularComponentBuilder("SolidArc.AirCompressorCart",   BuildAirCompressorCartDocument);
        RegisterModularComponentBuilder("SolidArc.RacingTireRack",      BuildRacingTireRackDocument);
        RegisterModularComponentBuilder("SolidArc.DiagnosticCabinet",   BuildDiagnosticCabinetDocument);
        RegisterModularComponentBuilder("SolidArc.FloorCableRamp",      BuildFloorCableRampDocument);
    });
}

SketcherDocument ConstructModularPropFromSchema(const SolidArcModularComponent& Schema, std::string& OutFailureDiagnostic)
{
    RegisterBuiltInModularPropBuilders();
    SketcherDocument Document = CreateSketcherDocument(Schema.DisplayTitle.empty() ? Schema.ComponentIdentifier : Schema.DisplayTitle);
    Document.ModularComponent = Schema;
    Document.ModularComponent.ActiveCondition = true;
    (void)RebuildModularComponentDocument(Document, OutFailureDiagnostic);
    return Document;
}

SketcherDocument ConstructModularPropDocument(ModularPropOrdinal Ordinal, std::string& OutFailureDiagnostic)
{
    const SolidArcModularComponent Schema = ConstructDefaultModularPropSchema(Ordinal);
    return ConstructModularPropFromSchema(Schema, OutFailureDiagnostic);
}

} // namespace Frontier::Workspaces::Sketcher
