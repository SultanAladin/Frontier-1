/*============================================================================================================================================
                                                    REUSABLEHMIAPPWIDGETS.H
============================================================================================================================================*/
// 🧩 Modular reusable Android-Automotive Tablet HMI widgets: tactile squircle app icons, headers, lighting/suspension/seating visualizers

#pragma once

#include "Engine/Components/Instrumentation/InstrumentPrimitiveBuffer.h"
#include "Engine/Components/Instrumentation/ModularGaugeComponents.h"
#include "Engine/Components/Instrumentation/VehicleInstrumentReading.h"

#include <cstdint>
#include <string_view>
#include <vector>

namespace Frontier::Components::Instrumentation
{

enum class LauncherSquirclePictogram : uint8_t
{
    VehicleStudio     = 0u,  // Titanium-cobalt GT car + Matrix LED headlight beams & coil
    EditorialBrowser  = 1u,  // Sky-blue-to-cobalt ring + mint orb (Feed / Browser / Magazine)
    MarketBag         = 2u,  // Coral-crimson shopping bag + white curved smile handle (Market)
    ArcadeGamepad     = 3u,  // Ceramic-white squircle + charcoal D-pad + 4 colored directional markers (Game center)
    RadioTuner        = 4u,  // Ceramic-white retro-modern FM tuner + dark scale + red needle + dial (Radio)
    BluetoothNote     = 5u,  // Warm sunset-orange squircle + 3D white eighth-note (Bluetooth music)
    VinylPlatter      = 6u,  // Ceramic-white squircle + black LP grooves + crimson label + glass sleeve (Media)
    ThemePencils      = 7u,  // Ceramic-white squircle + red/cobalt/violet pencils + frosted pocket (Theme)
    FolderFiles       = 8u,  // Golden-amber folder + white document sheets + ring (File)
    OpticalLens       = 9u,  // Ceramic-white squircle + concentric dark optical lens + sapphire glint (Image / Camera)
    NavigationCompass = 10u, // Deep emerald-teal squircle + vector route & compass dart (Navigation)
    CabinAirflow      = 11u, // Ice-cyan-to-coral dual-zone cabin thermal wave squircle (Climate)
};

class ReusableHmiAppWidgets
{
public:
    static void AppendLauncherAuroraBackdrop(
        InstrumentPrimitiveBuffer& Buffer,
        float                      OriginX,
        float                      OriginY,
        float                      WidthPx,
        float                      HeightPx);

    static void AppendLauncherSquircleIcon(
        InstrumentPrimitiveBuffer&     Buffer,
        std::vector<TouchHitRegion>&   OutHitRegions,
        const ProceduralTypefaceSheet& Typeface,
        HmiTouchCommand                Command,
        LauncherSquirclePictogram      Pictogram,
        float                          CenterX,
        float                          CenterY,
        float                          SquircleSizePx,
        std::string_view               AppTitle,
        bool                           HoveredActive,
        float                          ElapsedSeconds);

    static void AppendAndroidApplicationHeader(
        InstrumentPrimitiveBuffer&     Buffer,
        std::vector<TouchHitRegion>&   OutHitRegions,
        const ProceduralTypefaceSheet& Typeface,
        float                          OriginX,
        float                          OriginY,
        float                          WidthPx,
        std::string_view               TitleText,
        std::string_view               SubtitleText,
        const RgbaColor&               AccentColor,
        bool                           BackHovered);

    static void AppendVehicleLightingStudioDiagram(
        InstrumentPrimitiveBuffer& Buffer,
        const ProceduralTypefaceSheet& Typeface,
        float                      CenterX,
        float                      CenterY,
        float                      WidthPx,
        float                      HeightPx,
        ExteriorHeadlampMode       HeadlampMode,
        bool                       DaytimeAmber,
        bool                       WelcomeCarpetActive,
        const RgbaColor&           AmbientColor,
        float                      ElapsedSeconds);

    static void AppendAdaptiveSuspensionSideRig(
        InstrumentPrimitiveBuffer&     Buffer,
        const ProceduralTypefaceSheet& Typeface,
        float                          CenterX,
        float                          CenterY,
        float                          WidthPx,
        float                          HeightPx,
        SuspensionHeightPreset         HeightPreset,
        float                          Stiffness01,
        bool                           AeroWingDeployed,
        float                          ElapsedSeconds);

    static void AppendCabinSeatingLayoutRig(
        InstrumentPrimitiveBuffer&     Buffer,
        const ProceduralTypefaceSheet& Typeface,
        float                          CenterX,
        float                          CenterY,
        float                          WidthPx,
        float                          HeightPx,
        CabinSeatingPreset             Preset,
        float                          ReclineDegrees,
        float                          SlideNormalized,
        uint8_t                        MassageMode,
        uint32_t                       SeatHeatLevel,
        float                          ElapsedSeconds);

    [[nodiscard]] static RgbaColor QueryCabinAmbientSwatch(uint8_t SwatchIndex) noexcept;
};

} // namespace Frontier::Components::Instrumentation
