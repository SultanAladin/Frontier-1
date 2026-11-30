/*========================================================================================================================================
                                                    VEHICLEINSTRUMENTCOMPONENTS.H
========================================================================================================================================*/
// 🧩 Modular zero-allocation GPU vehicle instrument components authored in physical surface millimeters

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/GeometricRaster/VehicleInstrument/CharacterDistanceSheet.h"
#include "Engine/GeometricRaster/VehicleInstrument/VehicleInstrumentTypes.h"

#include <cstdint>
#include <span>
#include <string_view>
#include <vector>

namespace Frontier::GeometricRaster::VehicleInstrument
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
    RgbaColor           FillColor           { 0.045f, 0.062f, 0.095f, 0.94f }; // [0-1] - Primary interior tint
    RgbaColor           SecondaryColor      { 0.140f, 0.220f, 0.340f, 0.90f }; // [0-1] - Border stroke or top gradient tint
    float               CornerRadiusMm      = 5.0f;                            // [mm]  - Isotropic rounded corner radius
    float               BorderThicknessMm   = 0.85f;                           // [mm]  - Analytical stroke width
    float               VerticalGradientMix = 0.0f;                            // [0-1] - Blend toward SecondaryColor along +Y
    float               TopSheenStrength    = 0.14f;                           // [0-1] - Subtle glass bevel highlight
    float               GlowRadiusMm        = 0.0f;                            // [mm]  - Outer soft halo falloff
    float               GlowIntensity       = 0.0f;                            // [0-1] - Outer halo strength
    float               MicroGridPitchMm    = 0.0f;                            // [mm]  - Background tactical grid pitch (0=off)
    float               MicroGridOpacity    = 0.0f;                            // [0-1] - Background tactical grid contrast
    InstrumentBlendMode BlendMode           = InstrumentBlendMode::PremultipliedAlpha;
};

struct RadialArcSpecification
{
    float               CenterXMm        = 0.0f;  // [mm]  - Arc center X on surface
    float               CenterYMm        = 0.0f;  // [mm]  - Arc center Y on surface
    float               MeanRadiusMm     = 40.0f; // [mm]  - Centerline radius
    float               ThicknessMm      = 4.5f;  // [mm]  - Radial stroke thickness
    float               StartAngleRad    = 0.0f;  // [rad] - Starting angle (0 = +X, pi/2 = +Y)
    float               SweepAngleRad    = 0.0f;  // [rad] - Signed angular sweep (- for clockwise)
    RgbaColor           StartColor       {};      // [0-1] - Color at StartAngleRad
    RgbaColor           EndColor         {};      // [0-1] - Color at StartAngleRad + SweepAngleRad
    float               GlowRadiusMm     = 2.2f;  // [mm]  - Outer emissive glow spread
    float               GlowIntensity    = 0.30f; // [0-1] - Outer emissive glow gain
    bool                FlatEndCaps      = false; // [-]   - True for flat motorsport butt caps; false for round caps
    InstrumentBlendMode BlendMode        = InstrumentBlendMode::PremultipliedAlpha;
};

struct RadialTickCombSpecification
{
    float               CenterXMm        = 0.0f;  // [mm]  - Dial center X on surface
    float               CenterYMm        = 0.0f;  // [mm]  - Dial center Y on surface
    float               InnerRadiusMm    = 34.0f; // [mm]  - Minor tick inner radius
    float               OuterRadiusMm    = 40.0f; // [mm]  - Tick outer radius
    float               StartAngleRad    = 0.0f;  // [rad] - Tick 0 angle
    float               SweepAngleRad    = 0.0f;  // [rad] - Signed total sweep angle
    uint32_t            TickCount        = 41u;   // [cnt] - Total radial ticks (>= 2)
    uint32_t            MajorTickStride  = 5u;    // [cnt] - Every Nth tick extends inward & thickens
    float               TickThicknessMm  = 0.90f; // [mm]  - Minor tick full thickness
    float               ActiveFraction01 = 0.0f;  // [0-1] - Illuminated progress fraction
    RgbaColor           InactiveColor    {};      // [0-1] - Unlit tick color
    RgbaColor           ActiveColor      {};      // [0-1] - Lit tick color
    InstrumentBlendMode BlendMode        = InstrumentBlendMode::PremultipliedAlpha;
};

struct TextRunSpecification
{
    InstrumentTypefaceSlot  Typeface      = InstrumentTypefaceSlot::DisplayBold;
    HorizontalTextAlignment Alignment     = HorizontalTextAlignment::Left;
    float                   CapHeightMm   = 8.0f;  // [mm]  - Physical cap height on display surface
    float                   TrackingEm    = 0.03f; // [em]  - Extra inter-character spacing
    float                   WeightBias    = 0.0f;  // [-]   - Signed SDF threshold bias (+ bolder)
    float                   HaloWidthPx   = 0.0f;  // [px]  - Soft halo / outline spread in screen pixels
    float                   HaloOpacity   = 0.0f;  // [0-1] - Halo / outline opacity
    RgbaColor               InkColor      { 0.95f, 0.97f, 1.00f, 1.00f };
    RgbaColor               HaloColor     { 0.05f, 0.78f, 1.00f, 0.55f };
    InstrumentBlendMode     BlendMode     = InstrumentBlendMode::PremultipliedAlpha;
};

class InstrumentSurfaceCanvas
{
public:
    InstrumentSurfaceCanvas(
        std::vector<GpuInstrumentQuad64>& TargetQuadBuffer,
        const CharacterDistanceSheet&     TypographySheet,
        InstrumentSurfaceOrdinal          TargetSurface,
        float                             SurfaceWidthMm,
        float                             SurfaceHeightMm,
        InstrumentBlendMode               DefaultBlend = InstrumentBlendMode::PremultipliedAlpha) noexcept;

    [[nodiscard]] float WidthMm() const noexcept { return WidthMillimeters; }
    [[nodiscard]] float HeightMm() const noexcept { return HeightMillimeters; }
    [[nodiscard]] InstrumentBlendMode DefaultBlend() const noexcept { return BaseBlendMode; }

    void ConstructRoundedPanel(
        float                           MinXMm,
        float                           MinYMm,
        float                           MaxXMm,
        float                           MaxYMm,
        const PanelStyleSpecification&  Style);

    void ConstructRadialArc(const RadialArcSpecification& Spec);

    void ConstructRadialTickComb(const RadialTickCombSpecification& Spec);

    void ConstructTaperedCapsule(
        float               AxMm,
        float               AyMm,
        float               BxMm,
        float               ByMm,
        float               RadiusAMm,
        float               RadiusBMm,
        RgbaColor           ColorA,
        RgbaColor           ColorB,
        float               GlowRadiusMm  = 1.6f,
        float               GlowIntensity = 0.28f,
        InstrumentBlendMode BlendMode     = InstrumentBlendMode::PremultipliedAlpha);

    void ConstructGaugeNeedle(
        float               CenterXMm,
        float               CenterYMm,
        float               AngleRad,
        float               InnerTailMm,
        float               TipRadiusMm,
        float               BaseHalfWidthMm,
        float               TipHalfWidthMm,
        RgbaColor           NeedleColor,
        RgbaColor           HubColor,
        InstrumentBlendMode BlendMode = InstrumentBlendMode::PremultipliedAlpha);

    void ConstructSegmentedRibbon(
        float               MinXMm,
        float               MinYMm,
        float               MaxXMm,
        float               MaxYMm,
        uint32_t            SegmentCount,
        float               GapMm,
        float               SkewSlope,
        float               ActiveFraction01,
        float               PeakFraction01,
        RgbaColor           LowColor,
        RgbaColor           HighColor,
        InstrumentBlendMode BlendMode = InstrumentBlendMode::PremultipliedAlpha);

    void ConstructTelemetryBar(
        float               MinXMm,
        float               MinYMm,
        float               MaxXMm,
        float               MaxYMm,
        float               FillFraction01,
        RgbaColor           TrackColor,
        RgbaColor           FillStartColor,
        RgbaColor           FillEndColor,
        InstrumentBlendMode BlendMode = InstrumentBlendMode::PremultipliedAlpha);

    void ConstructVectorSymbol(
        VectorSymbolOrdinal Symbol,
        float               CenterXMm,
        float               CenterYMm,
        float               HalfExtentMm,
        float               RotationRad,
        float               StrokeWidthMm,
        RgbaColor           PrimaryColor,
        RgbaColor           SecondaryColor,
        float               GlowRadiusMm  = 1.8f,
        float               GlowIntensity = 0.25f,
        InstrumentBlendMode BlendMode     = InstrumentBlendMode::PremultipliedAlpha);

    void ConstructTextRun(
        float                        AnchorXMm,
        float                        BaselineYMm,
        std::string_view             Text,
        const TextRunSpecification&  Style);

    void ConstructInteractiveButton(
        float               MinXMm,
        float               MinYMm,
        float               MaxXMm,
        float               MaxYMm,
        std::string_view    PrimaryLabel,
        std::string_view    SecondaryStatus,
        RgbaColor           AccentColor,
        bool                Selected,
        bool                Hovered,
        bool                ActivatedPulse);

    void ConstructStatusSign(
        float               MinXMm,
        float               MinYMm,
        float               MaxXMm,
        float               MaxYMm,
        std::string_view    SignText,
        RgbaColor           AccentColor,
        bool                Illuminated,
        InstrumentBlendMode BlendMode = InstrumentBlendMode::PremultipliedAlpha);

    void ConstructHorizonPitchLadder(
        float               CenterXMm,
        float               CenterYMm,
        float               SpanWidthMm,
        float               SpanHeightMm,
        float               PitchDegrees,
        float               RollDegrees,
        RgbaColor           HudColor,
        InstrumentBlendMode BlendMode = InstrumentBlendMode::AdditiveOptical);

    void ConstructTacticalVehicleScope(
        float                         MinXMm,
        float                         MinYMm,
        float                         MaxXMm,
        float                         MaxYMm,
        const VehicleTelemetryReading& Telemetry,
        float                         ScopeRangeMeters,
        double                        ElapsedSeconds);

private:
    void AppendQuad(const GpuInstrumentQuad64& Quad);

    [[nodiscard]] uint32_t PackMetaWord(
        InstrumentShapeOrdinal Shape,
        InstrumentBlendMode    Blend,
        uint8_t                SubVariant = 0u) const noexcept;

    std::vector<GpuInstrumentQuad64>& Quads;
    const CharacterDistanceSheet&     FontSheet;
    InstrumentSurfaceOrdinal          Surface;
    float                             WidthMillimeters  = 360.0f;
    float                             HeightMillimeters = 160.0f;
    InstrumentBlendMode               BaseBlendMode     = InstrumentBlendMode::PremultipliedAlpha;
};

} // namespace Frontier::GeometricRaster::VehicleInstrument
