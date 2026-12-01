/*========================================================================================================================================
                                                     SURFACECANVASCOMPONENTS.H
========================================================================================================================================*/
// 🧩 Domain-neutral modular GPU surface UI components authored in physical millimeters for 3D planar surfaces and 2D overlays

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/GeometricRaster/SurfaceCanvas/SurfaceCanvasTypes.h"
#include "Engine/GeometricRaster/SurfaceCanvas/TypefaceDistanceSheet.h"

#include <array>
#include <cstdint>
#include <string_view>
#include <vector>

namespace Frontier::GeometricRaster::SurfaceCanvas
{

//------------------------------------------------------------------------------------------------------------------------
//                                                      ENUMERATIONS
//------------------------------------------------------------------------------------------------------------------------

enum class HorizontalTextAlignment : uint8_t
{
    Left   = 0u,
    Center = 1u,
    Right  = 2u
};

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct PanelStyleSpecification
{
    RgbaColor        FillColor           { 0.045f, 0.062f, 0.095f, 0.94f }; // [0-1] - Primary interior tint
    RgbaColor        SecondaryColor      { 0.140f, 0.220f, 0.340f, 0.90f }; // [0-1] - Border stroke or top gradient tint
    float            CornerRadiusMm      = 5.0f;                            // [mm]  - Isotropic rounded corner radius
    float            BorderThicknessMm   = 0.85f;                           // [mm]  - Analytical stroke width
    float            VerticalGradientMix = 0.0f;                            // [0-1] - Blend toward SecondaryColor along +Y
    float            TopSheenStrength    = 0.14f;                           // [0-1] - Specular top bevel highlight
    float            HaloRadiusMm        = 0.0f;                            // [mm]  - Outer soft halo falloff
    float            HaloIntensity       = 0.0f;                            // [0-1] - Outer halo strength
    float            MicroGridPitchMm    = 0.0f;                            // [mm]  - Background engineering grid pitch (0=off)
    float            MicroGridOpacity    = 0.0f;                            // [0-1] - Background engineering grid contrast
    SurfaceBlendMode BlendMode           = SurfaceBlendMode::PremultipliedAlpha;
};

struct RadialArcSpecification
{
    float            CenterXMm     = 0.0f;  // [mm]  - Arc center X on surface
    float            CenterYMm     = 0.0f;  // [mm]  - Arc center Y on surface
    float            MeanRadiusMm  = 40.0f; // [mm]  - Centerline radius
    float            ThicknessMm   = 4.5f;  // [mm]  - Radial stroke thickness
    float            StartAngleRad = 0.0f;  // [rad] - Starting angle (0 = +X, pi/2 = +Y)
    float            SweepAngleRad = 0.0f;  // [rad] - Signed angular sweep (- for clockwise)
    RgbaColor        StartColor    {};      // [0-1] - Color at StartAngleRad
    RgbaColor        EndColor      {};      // [0-1] - Color at StartAngleRad + SweepAngleRad
    float            HaloRadiusMm  = 2.2f;  // [mm]  - Outer luminance halo spread
    float            HaloIntensity = 0.30f; // [0-1] - Outer luminance halo gain
    bool             FlatEndCaps   = false; // [-]   - True for flat butt caps; false for round caps
    SurfaceBlendMode BlendMode     = SurfaceBlendMode::PremultipliedAlpha;
};

struct RadialTickRingSpecification
{
    float            CenterXMm        = 0.0f;  // [mm]  - Ring center X on surface
    float            CenterYMm        = 0.0f;  // [mm]  - Ring center Y on surface
    float            InnerRadiusMm    = 34.0f; // [mm]  - Minor tick inner radius
    float            OuterRadiusMm    = 40.0f; // [mm]  - Tick outer radius
    float            StartAngleRad    = 0.0f;  // [rad] - Tick 0 angle
    float            SweepAngleRad    = 0.0f;  // [rad] - Signed total sweep angle
    uint32_t         TickCount        = 41u;   // [cnt] - Total radial ticks (>= 2)
    uint32_t         MajorTickStride  = 5u;    // [cnt] - Every Nth tick extends inward & thickens
    float            TickThicknessMm  = 0.90f; // [mm]  - Minor tick full thickness
    float            ActiveFraction01 = 0.0f;  // [0-1] - Illuminated progress fraction
    RgbaColor        InactiveColor    {};      // [0-1] - Unlit tick color
    RgbaColor        ActiveColor      {};      // [0-1] - Lit tick color
    SurfaceBlendMode BlendMode        = SurfaceBlendMode::PremultipliedAlpha;
};

struct TextRunSpecification
{
    TypefaceSlotOrdinal     Typeface    = TypefaceSlotOrdinal::DisplayBold;
    HorizontalTextAlignment Alignment   = HorizontalTextAlignment::Left;
    float                   CapHeightMm = 8.0f;  // [mm]  - Physical cap height on surface
    float                   TrackingEm  = 0.03f; // [em]  - Extra inter-codepoint spacing
    float                   WeightBias  = 0.0f;  // [-]   - Signed SDF threshold bias (+ bolder)
    float                   HaloWidthPx = 0.0f;  // [px]  - Soft halo / outline spread in screen pixels
    float                   HaloOpacity = 0.0f;  // [0-1] - Halo / outline opacity
    RgbaColor               InkColor    { 0.95f, 0.97f, 1.00f, 1.00f };
    RgbaColor               HaloColor   { 0.05f, 0.78f, 1.00f, 0.55f };
    SurfaceBlendMode        BlendMode   = SurfaceBlendMode::PremultipliedAlpha;
};

struct CircularDialSpecification
{
    float            CenterXMm          = 0.0f;   // [mm]  - Dial center X on surface
    float            CenterYMm          = 0.0f;   // [mm]  - Dial center Y on surface
    float            OuterRadiusMm      = 58.0f;  // [mm]  - Outer ring radius
    float            StartAngleRad      = 3.927f; // [rad] - Zero-fraction angle
    float            SweepAngleRad      = -4.712f;// [rad] - Total angular sweep
    float            NormalizedFraction = 0.0f;   // [0-1] - Current dial fraction
    float            AlertZoneStart01   = 0.85f;  // [0-1] - Threshold where alert arc begins (>=1 disables)
    uint32_t         MajorSteps         = 8u;     // [cnt] - Major scale divisions
    uint32_t         SubdivisionsPerStep= 5u;     // [cnt] - Minor ticks per major step
    float            ScaleLabelStep     = 1.0f;   // [-]   - Numeric label multiplier per major step (0 disables labels)
    RgbaColor        AccentColor        { 0.14f, 0.86f, 1.00f, 0.98f };
    RgbaColor        AlertColor         { 1.00f, 0.22f, 0.34f, 0.98f };
    RgbaColor        NeedleColor        { 1.00f, 0.34f, 0.24f, 0.98f };
    bool             EnableNeedle       = true;
    std::string_view PrimaryReadout     {};
    std::string_view UnitCaption        {};
    SurfaceBlendMode BlendMode          = SurfaceBlendMode::PremultipliedAlpha;
};

struct PolarVectorScopeSpecification
{
    std::string_view       HeaderTitle        { "POLAR VECTOR SCOPE" };
    float                  HeadingDegrees     = 0.0f;  // [deg]   - World or frame azimuth angle
    float                  SteeringAngleRad   = 0.0f;  // [rad]   - Directional deflection angle
    float                  VectorMagnitude01  = 0.35f; // [0-1]   - Normalized primary vector magnitude
    std::array<float, 4u>  CornerLoad01       { 0.0f, 0.0f, 0.0f, 0.0f }; // [0-1] - FL, FR, RL, RR channel intensity
    std::array<float, 4u>  CornerThermal01    { 0.3f, 0.3f, 0.3f, 0.3f }; // [0-1] - FL, FR, RL, RR thermal fraction
    double                 ElapsedSeconds     = 0.0;   // [s]     - Animation clock for sweep arc
    bool                   EnableHullOutline  = true;  // [-]     - Draws central directional hull outline
};

class PlanarSurfaceBuilder
{
public:
    PlanarSurfaceBuilder(
        std::vector<GpuSurfaceQuad64>& TargetQuadBuffer,
        const TypefaceDistanceSheet&   TypographySheet,
        uint8_t                        SurfaceSlotIndex,
        float                          SurfaceWidthMm,
        float                          SurfaceHeightMm,
        SurfaceBlendMode               DefaultBlend    = SurfaceBlendMode::PremultipliedAlpha,
        std::vector<SurfaceHitRegion>* OptionalRegions = nullptr) noexcept;

    [[nodiscard]] float            WidthMm() const noexcept { return WidthMillimeters; }
    [[nodiscard]] float            HeightMm() const noexcept { return HeightMillimeters; }
    [[nodiscard]] uint8_t          SurfaceSlot() const noexcept { return TargetSurfaceSlot; }
    [[nodiscard]] SurfaceBlendMode DefaultBlend() const noexcept { return DefaultBlendCategory; }

    void RegisterInteractiveRegion(
        uint32_t RegionToken,
        float    MinXMm,
        float    MinYMm,
        float    MaxXMm,
        float    MaxYMm);

    void ConstructRoundedPanel(
        float                          MinXMm,
        float                          MinYMm,
        float                          MaxXMm,
        float                          MaxYMm,
        const PanelStyleSpecification& Style);

    void ConstructRadialArc(const RadialArcSpecification& Spec);

    void ConstructRadialTickRing(const RadialTickRingSpecification& Spec);

    void ConstructCircularDial(const CircularDialSpecification& Spec);

    void ConstructTaperedCapsule(
        float            AxMm,
        float            AyMm,
        float            BxMm,
        float            ByMm,
        float            RadiusAMm,
        float            RadiusBMm,
        RgbaColor        ColorA,
        RgbaColor        ColorB,
        float            HaloRadiusMm  = 1.6f,
        float            HaloIntensity = 0.28f,
        SurfaceBlendMode BlendMode     = SurfaceBlendMode::PremultipliedAlpha);

    void ConstructDialNeedle(
        float            CenterXMm,
        float            CenterYMm,
        float            AngleRad,
        float            InnerTailMm,
        float            TipRadiusMm,
        float            BaseHalfWidthMm,
        float            TipHalfWidthMm,
        RgbaColor        NeedleColor,
        RgbaColor        PivotCapColor,
        SurfaceBlendMode BlendMode = SurfaceBlendMode::PremultipliedAlpha);

    void ConstructSegmentedRibbon(
        float            MinXMm,
        float            MinYMm,
        float            MaxXMm,
        float            MaxYMm,
        uint32_t         SegmentCount,
        float            GapMm,
        float            SkewSlope,
        float            ActiveFraction01,
        float            PeakFraction01,
        RgbaColor        LowColor,
        RgbaColor        HighColor,
        SurfaceBlendMode BlendMode = SurfaceBlendMode::PremultipliedAlpha);

    void ConstructLinearProgressBar(
        float            MinXMm,
        float            MinYMm,
        float            MaxXMm,
        float            MaxYMm,
        float            FillFraction01,
        RgbaColor        TrackColor,
        RgbaColor        FillStartColor,
        RgbaColor        FillEndColor,
        SurfaceBlendMode BlendMode = SurfaceBlendMode::PremultipliedAlpha);

    void ConstructVectorSymbol(
        VectorSymbolOrdinal Symbol,
        float               CenterXMm,
        float               CenterYMm,
        float               HalfExtentMm,
        float               RotationRad,
        float               StrokeWidthMm,
        RgbaColor           PrimaryColor,
        RgbaColor           SecondaryColor,
        float               HaloRadiusMm  = 1.8f,
        float               HaloIntensity = 0.25f,
        SurfaceBlendMode    BlendMode     = SurfaceBlendMode::PremultipliedAlpha);

    void ConstructTextRun(
        float                       AnchorXMm,
        float                       BaselineYMm,
        std::string_view            Text,
        const TextRunSpecification& Style);

    void ConstructControlTile(
        float            MinXMm,
        float            MinYMm,
        float            MaxXMm,
        float            MaxYMm,
        std::string_view PrimaryLabel,
        std::string_view SecondaryCaption,
        RgbaColor        AccentColor,
        bool             Selected,
        bool             Hovered,
        bool             ActivationHighlight,
        uint32_t         OptionalRegionToken = 0u);

    void ConstructStatusSign(
        float            MinXMm,
        float            MinYMm,
        float            MaxXMm,
        float            MaxYMm,
        std::string_view SignText,
        RgbaColor        AccentColor,
        bool             Illuminated,
        SurfaceBlendMode BlendMode = SurfaceBlendMode::PremultipliedAlpha);

    void ConstructAttitudeLadder(
        float            CenterXMm,
        float            CenterYMm,
        float            SpanWidthMm,
        float            SpanHeightMm,
        float            PitchDegrees,
        float            RollDegrees,
        RgbaColor        LadderColor,
        SurfaceBlendMode BlendMode = SurfaceBlendMode::CollimatedOptical);

    void ConstructPolarVectorScope(
        float                                MinXMm,
        float                                MinYMm,
        float                                MaxXMm,
        float                                MaxYMm,
        const PolarVectorScopeSpecification& Spec);

private:
    void AppendQuad(const GpuSurfaceQuad64& Quad);

    [[nodiscard]] uint32_t PackMetaWord(
        SurfaceShapeOrdinal Shape,
        SurfaceBlendMode    Blend,
        uint8_t             SubVariant = 0u) const noexcept;

    std::vector<GpuSurfaceQuad64>& Quads;
    const TypefaceDistanceSheet&   FontSheet;
    std::vector<SurfaceHitRegion>* HitRegions           = nullptr;
    uint8_t                        TargetSurfaceSlot    = 0u;
    float                          WidthMillimeters     = 360.0f;
    float                          HeightMillimeters    = 160.0f;
    SurfaceBlendMode               DefaultBlendCategory = SurfaceBlendMode::PremultipliedAlpha;
};

} // namespace Frontier::GeometricRaster::SurfaceCanvas
