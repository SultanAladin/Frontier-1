/*============================================================================================================================================
                                                   REUSABLEHMIAPPWIDGETS.CPP
============================================================================================================================================*/
// 🧩 Implementation of modular reusable Android-Automotive Tablet HMI widgets & Car Studio visualizers

#include "Engine/Components/Instrumentation/ReusableHmiAppWidgets.h"

#include <algorithm>
#include <cmath>
#include <cstdio>

namespace Frontier::Components::Instrumentation
{

namespace
{

constexpr float TwoPiConstant = 6.283185307f;

void AppendFilledDisc(
    InstrumentPrimitiveBuffer& Buffer,
    float                      CenterX,
    float                      CenterY,
    float                      RadiusPx,
    const RgbaColor&           FillColor,
    float                      HaloPx = 0.0f)
{
    PanelBoxParameters Disc {};
    Disc.CenterX        = CenterX;
    Disc.CenterY        = CenterY;
    Disc.WidthPx        = RadiusPx * 2.0f;
    Disc.HeightPx       = RadiusPx * 2.0f;
    Disc.CornerRadiusPx = RadiusPx;
    Disc.HaloRadiusPx   = HaloPx;
    Disc.PrimaryColor   = FillColor;
    Disc.SecondaryColor = FillColor;
    ModularGaugeComponents::AppendRoundedPanel(Buffer, Disc);
}

void AppendFullCircleStroke(
    InstrumentPrimitiveBuffer& Buffer,
    float                      CenterX,
    float                      CenterY,
    float                      InnerRadiusPx,
    float                      OuterRadiusPx,
    const RgbaColor&           StrokeColor)
{
    RadialArcParameters Ring {};
    Ring.CenterX       = CenterX;
    Ring.CenterY       = CenterY;
    Ring.InnerRadiusPx = InnerRadiusPx;
    Ring.OuterRadiusPx = OuterRadiusPx;
    Ring.StartAngleRad = 0.0f;
    Ring.SweepAngleRad = TwoPiConstant;
    Ring.StartColor    = StrokeColor;
    Ring.EndColor      = StrokeColor;
    ModularGaugeComponents::AppendRadialArc(Buffer, Ring);
}

} // namespace

RgbaColor ReusableHmiAppWidgets::QueryCabinAmbientSwatch(uint8_t SwatchIndex) noexcept
{
    switch (SwatchIndex % 5u)
    {
        case 0u: return { 0.16f, 0.86f, 1.00f, 1.0f }; // Cyber Ice Cyan
        case 1u: return { 1.00f, 0.36f, 0.32f, 1.0f }; // Weissach Coral
        case 2u: return { 0.98f, 0.78f, 0.24f, 1.0f }; // Champagne Gold
        case 3u: return { 0.18f, 0.94f, 0.66f, 1.0f }; // Emerald Mint
        default: return { 0.68f, 0.38f, 1.00f, 1.0f }; // Ultraviolet Studio
    }
}

void ReusableHmiAppWidgets::AppendLauncherAuroraBackdrop(
    InstrumentPrimitiveBuffer& Buffer,
    float                      OriginX,
    float                      OriginY,
    float                      WidthPx,
    float                      HeightPx)
{
    // Deep midnight obsidian canvas matching Android Automotive reference backdrop
    PanelBoxParameters BaseCanvas {};
    BaseCanvas.CenterX           = OriginX + 0.5f * WidthPx;
    BaseCanvas.CenterY           = OriginY + 0.5f * HeightPx;
    BaseCanvas.WidthPx           = WidthPx;
    BaseCanvas.HeightPx          = HeightPx;
    BaseCanvas.CornerRadiusPx    = 22.0f;
    BaseCanvas.BorderThicknessPx = 1.0f;
    BaseCanvas.Gradient          = BoxGradientDirection::VerticalLinear;
    BaseCanvas.PrimaryColor      = { 0.055f, 0.068f, 0.088f, 1.0f };
    BaseCanvas.SecondaryColor    = { 0.13f, 0.22f, 0.32f, 0.55f };
    ModularGaugeComponents::AppendRoundedPanel(Buffer, BaseCanvas);

    // Top-left soft emerald-teal aurora glow (matching reference image top-left glow)
    AppendFilledDisc(
        Buffer, OriginX + 120.0f, OriginY + 70.0f, 185.0f,
        { 0.08f, 0.42f, 0.46f, 0.22f }, 95.0f);

    // Bottom-right rich cobalt-sapphire aurora glow (matching reference image bottom-right glow)
    AppendFilledDisc(
        Buffer, OriginX + WidthPx - 140.0f, OriginY + HeightPx - 65.0f, 210.0f,
        { 0.09f, 0.32f, 0.78f, 0.26f }, 110.0f);
}

void ReusableHmiAppWidgets::AppendLauncherSquircleIcon(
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
    float                          ElapsedSeconds)
{
    const float Scale   = HoveredActive ? 1.06f : 1.0f;
    const float BoxSize = SquircleSizePx * Scale;
    const float Radius  = BoxSize * 0.255f;

    OutHitRegions.push_back({
        Command,
        CenterX - 0.58f * SquircleSizePx,
        CenterY - 0.55f * SquircleSizePx,
        CenterX + 0.58f * SquircleSizePx,
        CenterY + 0.80f * SquircleSizePx,
    });

    // Soft drop shadow / hover glow underneath squircle
    PanelBoxParameters Shadow {};
    Shadow.CenterX        = CenterX;
    Shadow.CenterY        = CenterY + 5.0f;
    Shadow.WidthPx        = BoxSize + (HoveredActive ? 6.0f : 2.0f);
    Shadow.HeightPx       = BoxSize + (HoveredActive ? 6.0f : 2.0f);
    Shadow.CornerRadiusPx = Radius + 2.0f;
    Shadow.HaloRadiusPx   = HoveredActive ? 16.0f : 9.0f;
    Shadow.PrimaryColor   = HoveredActive
        ? RgbaColor { 0.22f, 0.78f, 1.00f, 0.38f }
        : RgbaColor { 0.01f, 0.02f, 0.04f, 0.55f };
    Shadow.SecondaryColor = Shadow.PrimaryColor;
    ModularGaugeComponents::AppendRoundedPanel(Buffer, Shadow);

    // Determine squircle base fill per app motif
    PanelBoxParameters Squircle {};
    Squircle.CenterX        = CenterX;
    Squircle.CenterY        = CenterY;
    Squircle.WidthPx        = BoxSize;
    Squircle.HeightPx       = BoxSize;
    Squircle.CornerRadiusPx = Radius;
    Squircle.Gradient       = BoxGradientDirection::VerticalLinear;

    switch (Pictogram)
    {
        case LauncherSquirclePictogram::VehicleStudio:
            Squircle.PrimaryColor   = { 0.14f, 0.20f, 0.30f, 1.0f };
            Squircle.SecondaryColor = { 0.06f, 0.09f, 0.16f, 1.0f };
            break;
        case LauncherSquirclePictogram::EditorialBrowser:
            Squircle.PrimaryColor   = { 0.20f, 0.62f, 1.00f, 1.0f };
            Squircle.SecondaryColor = { 0.02f, 0.30f, 0.88f, 1.0f };
            break;
        case LauncherSquirclePictogram::MarketBag:
            Squircle.PrimaryColor   = { 0.97f, 0.98f, 1.00f, 1.0f };
            Squircle.SecondaryColor = { 0.90f, 0.92f, 0.96f, 1.0f };
            break;
        case LauncherSquirclePictogram::BluetoothNote:
            Squircle.PrimaryColor   = { 1.00f, 0.58f, 0.28f, 1.0f };
            Squircle.SecondaryColor = { 0.98f, 0.22f, 0.14f, 1.0f };
            break;
        case LauncherSquirclePictogram::FolderFiles:
            Squircle.PrimaryColor   = { 0.98f, 0.75f, 0.22f, 1.0f };
            Squircle.SecondaryColor = { 0.92f, 0.58f, 0.08f, 1.0f };
            break;
        case LauncherSquirclePictogram::NavigationCompass:
            Squircle.PrimaryColor   = { 0.10f, 0.72f, 0.64f, 1.0f };
            Squircle.SecondaryColor = { 0.04f, 0.36f, 0.44f, 1.0f };
            break;
        case LauncherSquirclePictogram::CabinAirflow:
            Squircle.PrimaryColor   = { 0.12f, 0.24f, 0.38f, 1.0f };
            Squircle.SecondaryColor = { 0.08f, 0.12f, 0.22f, 1.0f };
            break;
        default: // White ceramic tactile squircles (Radio, Vinyl Media, Theme, Camera, Game center)
            Squircle.PrimaryColor   = { 0.98f, 0.99f, 1.00f, 1.0f };
            Squircle.SecondaryColor = { 0.86f, 0.89f, 0.94f, 1.0f };
            break;
    }
    ModularGaugeComponents::AppendRoundedPanel(Buffer, Squircle);

    const float U = BoxSize / 96.0f; // Normalized icon unit relative to 96px reference

    switch (Pictogram)
    {
        case LauncherSquirclePictogram::VehicleStudio:
        {
            // Twin cyan Matrix LED headlight cones + sculpted white GT car + amber air-spring arc
            ModularGaugeComponents::AppendOrientedBar(
                Buffer, CenterX - 14.0f * U, CenterY - 12.0f * U, CenterX - 22.0f * U, CenterY - 34.0f * U,
                7.0f * U, { 0.18f, 0.90f, 1.00f, 0.55f }, 3.0f * U, 5.0f * U);
            ModularGaugeComponents::AppendOrientedBar(
                Buffer, CenterX + 14.0f * U, CenterY - 12.0f * U, CenterX + 22.0f * U, CenterY - 34.0f * U,
                7.0f * U, { 0.18f, 0.90f, 1.00f, 0.55f }, 3.0f * U, 5.0f * U);

            PanelBoxParameters CarBody {};
            CarBody.CenterX        = CenterX;
            CarBody.CenterY        = CenterY + 6.0f * U;
            CarBody.WidthPx        = 36.0f * U;
            CarBody.HeightPx       = 50.0f * U;
            CarBody.CornerRadiusPx = 13.0f * U;
            CarBody.PrimaryColor   = { 0.92f, 0.96f, 1.00f, 1.0f };
            CarBody.SecondaryColor = { 0.72f, 0.82f, 0.94f, 1.0f };
            CarBody.Gradient       = BoxGradientDirection::VerticalLinear;
            ModularGaugeComponents::AppendRoundedPanel(Buffer, CarBody);

            PanelBoxParameters GlassRoof {};
            GlassRoof.CenterX        = CenterX;
            GlassRoof.CenterY        = CenterY + 8.0f * U;
            GlassRoof.WidthPx        = 24.0f * U;
            GlassRoof.HeightPx       = 24.0f * U;
            GlassRoof.CornerRadiusPx = 7.0f * U;
            GlassRoof.PrimaryColor   = { 0.12f, 0.18f, 0.28f, 0.95f };
            GlassRoof.SecondaryColor = GlassRoof.PrimaryColor;
            ModularGaugeComponents::AppendRoundedPanel(Buffer, GlassRoof);
            break;
        }

        case LauncherSquirclePictogram::EditorialBrowser:
        {
            // Signature glowing ice-white ring + bright mint-turquoise orb at lower-right (Browser / Feed icon)
            AppendFullCircleStroke(
                Buffer, CenterX, CenterY, 21.0f * U, 30.0f * U,
                { 0.94f, 0.98f, 1.00f, 0.96f });
            AppendFilledDisc(
                Buffer, CenterX + 19.0f * U, CenterY + 17.0f * U, 9.0f * U,
                { 0.10f, 0.96f, 0.78f, 1.0f }, 4.0f * U);
            break;
        }

        case LauncherSquirclePictogram::MarketBag:
        {
            // Coral-crimson lower shopping bag over white squircle top lip + white curved smile handle
            PanelBoxParameters RedBag {};
            RedBag.CenterX        = CenterX;
            RedBag.CenterY        = CenterY + 8.0f * U;
            RedBag.WidthPx        = BoxSize;
            RedBag.HeightPx       = BoxSize - 16.0f * U;
            RedBag.CornerRadiusPx = Radius * 0.88f;
            RedBag.Gradient       = BoxGradientDirection::VerticalLinear;
            RedBag.PrimaryColor   = { 1.00f, 0.32f, 0.26f, 1.0f };
            RedBag.SecondaryColor = { 0.84f, 0.12f, 0.12f, 1.0f };
            ModularGaugeComponents::AppendRoundedPanel(Buffer, RedBag);

            AppendFilledDisc(Buffer, CenterX - 18.0f * U, CenterY + 1.0f * U, 3.6f * U, { 1.0f, 1.0f, 1.0f, 0.96f });
            AppendFilledDisc(Buffer, CenterX + 18.0f * U, CenterY + 1.0f * U, 3.6f * U, { 1.0f, 1.0f, 1.0f, 0.96f });
            ModularGaugeComponents::AppendQuadraticBezier(
                Buffer,
                CenterX - 18.0f * U, CenterY + 2.0f * U,
                CenterX,             CenterY + 26.0f * U,
                CenterX + 18.0f * U, CenterY + 2.0f * U,
                2.8f * U,
                { 1.0f, 1.0f, 1.0f, 0.98f },
                { 1.0f, 1.0f, 1.0f, 0.98f });
            break;
        }

        case LauncherSquirclePictogram::ArcadeGamepad:
        {
            // Dark charcoal rounded D-pad cross + 4 colored directional chevrons (Amber/Green/Blue/Red)
            PanelBoxParameters VertArm {};
            VertArm.CenterX        = CenterX;
            VertArm.CenterY        = CenterY;
            VertArm.WidthPx        = 24.0f * U;
            VertArm.HeightPx       = 64.0f * U;
            VertArm.CornerRadiusPx = 7.0f * U;
            VertArm.PrimaryColor   = { 0.20f, 0.22f, 0.27f, 1.0f };
            VertArm.SecondaryColor = VertArm.PrimaryColor;
            ModularGaugeComponents::AppendRoundedPanel(Buffer, VertArm);

            PanelBoxParameters HorzArm = VertArm;
            HorzArm.WidthPx  = 64.0f * U;
            HorzArm.HeightPx = 24.0f * U;
            ModularGaugeComponents::AppendRoundedPanel(Buffer, HorzArm);

            AppendFilledDisc(Buffer, CenterX,             CenterY - 21.0f * U, 4.2f * U, { 1.00f, 0.74f, 0.14f, 1.0f }); // Amber Up
            AppendFilledDisc(Buffer, CenterX - 21.0f * U, CenterY,             4.2f * U, { 0.16f, 0.86f, 0.44f, 1.0f }); // Emerald Left
            AppendFilledDisc(Buffer, CenterX + 21.0f * U, CenterY,             4.2f * U, { 0.18f, 0.62f, 1.00f, 1.0f }); // Sky Right
            AppendFilledDisc(Buffer, CenterX,             CenterY + 21.0f * U, 4.2f * U, { 0.98f, 0.28f, 0.24f, 1.0f }); // Crimson Down
            break;
        }

        case LauncherSquirclePictogram::RadioTuner:
        {
            // Dark frequency window at top + red tuner needle + speaker louvers + silver rotary dial
            PanelBoxParameters FreqWin {};
            FreqWin.CenterX        = CenterX;
            FreqWin.CenterY        = CenterY - 18.0f * U;
            FreqWin.WidthPx        = 68.0f * U;
            FreqWin.HeightPx       = 22.0f * U;
            FreqWin.CornerRadiusPx = 8.0f * U;
            FreqWin.PrimaryColor   = { 0.16f, 0.18f, 0.22f, 1.0f };
            FreqWin.SecondaryColor = FreqWin.PrimaryColor;
            ModularGaugeComponents::AppendRoundedPanel(Buffer, FreqWin);

            for (int Tick = -3; Tick <= 3; ++Tick)
            {
                const float Tx = CenterX + static_cast<float>(Tick) * 8.2f * U;
                ModularGaugeComponents::AppendOrientedBar(
                    Buffer, Tx, CenterY - 22.0f * U, Tx, CenterY - 14.0f * U,
                    1.6f * U, { 0.78f, 0.82f, 0.88f, 0.85f });
            }
            ModularGaugeComponents::AppendOrientedBar(
                Buffer, CenterX + 6.0f * U, CenterY - 26.0f * U, CenterX + 6.0f * U, CenterY - 10.0f * U,
                2.6f * U, { 1.00f, 0.24f, 0.20f, 1.0f });

            for (int Row = 0; Row < 3; ++Row)
            {
                const float Ly = CenterY + (6.0f + static_cast<float>(Row) * 8.5f) * U;
                ModularGaugeComponents::AppendOrientedBar(
                    Buffer, CenterX - 30.0f * U, Ly, CenterX - 4.0f * U, Ly,
                    3.2f * U, { 0.62f, 0.66f, 0.72f, 1.0f }, 1.5f * U);
            }
            AppendFilledDisc(Buffer, CenterX + 19.0f * U, CenterY + 15.0f * U, 14.0f * U, { 0.76f, 0.80f, 0.86f, 1.0f });
            AppendFilledDisc(Buffer, CenterX + 19.0f * U, CenterY + 15.0f * U, 10.5f * U, { 0.96f, 0.98f, 1.00f, 1.0f });
            AppendFilledDisc(Buffer, CenterX + 24.0f * U, CenterY + 12.0f * U, 2.2f * U,  { 1.00f, 0.28f, 0.22f, 1.0f });
            break;
        }

        case LauncherSquirclePictogram::BluetoothNote:
        {
            // Crisp white 3D eighth-note over warm sunset-orange squircle
            AppendFilledDisc(Buffer, CenterX - 8.0f * U, CenterY + 16.0f * U, 12.5f * U, { 1.0f, 1.0f, 1.0f, 0.98f });
            ModularGaugeComponents::AppendOrientedBar(
                Buffer, CenterX + 1.5f * U, CenterY + 16.0f * U, CenterX + 1.5f * U, CenterY - 24.0f * U,
                6.5f * U, { 1.0f, 1.0f, 1.0f, 0.98f }, 3.0f * U);
            ModularGaugeComponents::AppendQuadraticBezier(
                Buffer,
                CenterX + 1.5f * U,  CenterY - 23.0f * U,
                CenterX + 22.0f * U, CenterY - 19.0f * U,
                CenterX + 18.0f * U, CenterY - 3.0f * U,
                4.2f * U,
                { 1.0f, 1.0f, 1.0f, 0.98f },
                { 1.0f, 1.0f, 1.0f, 0.88f });
            break;
        }

        case LauncherSquirclePictogram::VinylPlatter:
        {
            // Spinning black vinyl LP + crimson center label + frosted lower sleeve
            AppendFilledDisc(Buffer, CenterX, CenterY - 3.0f * U, 31.0f * U, { 0.14f, 0.15f, 0.18f, 1.0f });
            AppendFullCircleStroke(Buffer, CenterX, CenterY - 3.0f * U, 21.0f * U, 22.2f * U, { 0.30f, 0.33f, 0.38f, 0.75f });
            AppendFilledDisc(Buffer, CenterX, CenterY - 3.0f * U, 11.5f * U, { 0.96f, 0.26f, 0.22f, 1.0f });
            AppendFilledDisc(Buffer, CenterX, CenterY - 3.0f * U, 3.2f * U,  { 0.98f, 0.98f, 1.00f, 1.0f });

            PanelBoxParameters Sleeve {};
            Sleeve.CenterX        = CenterX;
            Sleeve.CenterY        = CenterY + 22.0f * U;
            Sleeve.WidthPx        = BoxSize - 8.0f * U;
            Sleeve.HeightPx       = 34.0f * U;
            Sleeve.CornerRadiusPx = 14.0f * U;
            Sleeve.PrimaryColor   = { 0.96f, 0.98f, 1.00f, 0.68f };
            Sleeve.SecondaryColor = { 0.86f, 0.90f, 0.96f, 0.82f };
            Sleeve.Gradient       = BoxGradientDirection::VerticalLinear;
            ModularGaugeComponents::AppendRoundedPanel(Buffer, Sleeve);
            break;
        }

        case LauncherSquirclePictogram::ThemePencils:
        {
            // Three vertical colored pencils (Red-Orange, Cobalt-Blue, Violet-Purple) + frosted pocket
            const RgbaColor PencilTints[3] {
                { 1.00f, 0.34f, 0.22f, 1.0f },
                { 0.16f, 0.54f, 0.98f, 1.0f },
                { 0.58f, 0.30f, 0.96f, 1.0f },
            };
            for (int Idx = 0; Idx < 3; ++Idx)
            {
                const float Px = CenterX + static_cast<float>(Idx - 1) * 19.0f * U;
                ModularGaugeComponents::AppendOrientedBar(
                    Buffer, Px, CenterY - 12.0f * U, Px, CenterY + 28.0f * U,
                    13.5f * U, PencilTints[Idx], 3.0f * U);
                AppendFilledDisc(Buffer, Px, CenterY - 16.0f * U, 5.5f * U, { 0.98f, 0.88f, 0.72f, 1.0f });
                AppendFilledDisc(Buffer, Px, CenterY - 21.0f * U, 2.8f * U, PencilTints[Idx]);
            }

            PanelBoxParameters Pocket {};
            Pocket.CenterX        = CenterX;
            Pocket.CenterY        = CenterY + 22.0f * U;
            Pocket.WidthPx        = BoxSize - 8.0f * U;
            Pocket.HeightPx       = 34.0f * U;
            Pocket.CornerRadiusPx = 14.0f * U;
            Pocket.PrimaryColor   = { 0.96f, 0.98f, 1.00f, 0.66f };
            Pocket.SecondaryColor = Pocket.PrimaryColor;
            ModularGaugeComponents::AppendRoundedPanel(Buffer, Pocket);
            break;
        }

        case LauncherSquirclePictogram::FolderFiles:
        {
            // White document sheets tucked inside golden folder + white center ring
            PanelBoxParameters BackSheet {};
            BackSheet.CenterX        = CenterX;
            BackSheet.CenterY        = CenterY - 14.0f * U;
            BackSheet.WidthPx        = 62.0f * U;
            BackSheet.HeightPx       = 28.0f * U;
            BackSheet.CornerRadiusPx = 7.0f * U;
            BackSheet.PrimaryColor   = { 1.0f, 1.0f, 1.0f, 0.78f };
            BackSheet.SecondaryColor = BackSheet.PrimaryColor;
            ModularGaugeComponents::AppendRoundedPanel(Buffer, BackSheet);

            PanelBoxParameters FrontSheet = BackSheet;
            FrontSheet.CenterY      = CenterY - 7.0f * U;
            FrontSheet.WidthPx      = 68.0f * U;
            FrontSheet.PrimaryColor = { 1.0f, 1.0f, 1.0f, 0.98f };
            ModularGaugeComponents::AppendRoundedPanel(Buffer, FrontSheet);

            PanelBoxParameters GoldFront {};
            GoldFront.CenterX        = CenterX;
            GoldFront.CenterY        = CenterY + 14.0f * U;
            GoldFront.WidthPx        = BoxSize;
            GoldFront.HeightPx       = 52.0f * U;
            GoldFront.CornerRadiusPx = Radius * 0.85f;
            GoldFront.Gradient       = BoxGradientDirection::VerticalLinear;
            GoldFront.PrimaryColor   = { 1.00f, 0.78f, 0.24f, 1.0f };
            GoldFront.SecondaryColor = { 0.92f, 0.60f, 0.08f, 1.0f };
            ModularGaugeComponents::AppendRoundedPanel(Buffer, GoldFront);

            AppendFullCircleStroke(Buffer, CenterX, CenterY + 14.0f * U, 8.5f * U, 12.0f * U, { 1.0f, 1.0f, 1.0f, 0.95f });
            break;
        }

        case LauncherSquirclePictogram::OpticalLens:
        {
            // Concentric multi-coated camera optical lens (Image / Camera squircle)
            AppendFilledDisc(Buffer, CenterX, CenterY, 31.0f * U, { 0.76f, 0.80f, 0.86f, 1.0f });
            AppendFilledDisc(Buffer, CenterX, CenterY, 26.5f * U, { 0.14f, 0.16f, 0.21f, 1.0f });
            AppendFilledDisc(Buffer, CenterX, CenterY, 17.5f * U, { 0.08f, 0.10f, 0.16f, 1.0f });
            AppendFullCircleStroke(Buffer, CenterX, CenterY, 12.0f * U, 15.5f * U, { 0.26f, 0.52f, 0.96f, 0.85f });
            AppendFilledDisc(Buffer, CenterX - 5.5f * U, CenterY - 5.5f * U, 4.0f * U, { 0.56f, 0.84f, 1.00f, 0.90f });
            AppendFilledDisc(Buffer, CenterX + 5.0f * U, CenterY + 5.0f * U, 2.2f * U, { 0.74f, 0.44f, 1.00f, 0.85f });
            break;
        }

        case LauncherSquirclePictogram::NavigationCompass:
        {
            AppendFullCircleStroke(Buffer, CenterX, CenterY, 24.0f * U, 28.0f * U, { 0.82f, 1.00f, 0.96f, 0.45f });
            const float Pulse = 0.08f * std::sin(ElapsedSeconds * 2.4f);
            ModularGaugeComponents::AppendChevronSignal(
                Buffer, CenterX, CenterY - 2.0f * U, 17.0f * U, 3.8f * U, -10.0f * U,
                -1.5707963f + Pulse, 4.0f * U, { 0.96f, 1.00f, 1.00f, 1.0f });
            AppendFilledDisc(Buffer, CenterX, CenterY + 12.0f * U, 4.5f * U, { 0.24f, 1.00f, 0.82f, 1.0f });
            break;
        }

        case LauncherSquirclePictogram::CabinAirflow:
        default:
        {
            ModularGaugeComponents::AppendQuadraticBezier(
                Buffer,
                CenterX - 26.0f * U, CenterY - 10.0f * U,
                CenterX,             CenterY - 24.0f * U,
                CenterX + 26.0f * U, CenterY - 6.0f * U,
                3.4f * U,
                { 0.24f, 0.86f, 1.00f, 1.0f },
                { 0.54f, 0.94f, 1.00f, 1.0f });
            ModularGaugeComponents::AppendQuadraticBezier(
                Buffer,
                CenterX - 26.0f * U, CenterY + 12.0f * U,
                CenterX,             CenterY + 26.0f * U,
                CenterX + 26.0f * U, CenterY + 8.0f * U,
                3.4f * U,
                { 1.00f, 0.58f, 0.26f, 1.0f },
                { 1.00f, 0.32f, 0.28f, 1.0f });
            break;
        }
    }

    // Crisp centered white Android app title below squircle
    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, AppTitle, CenterX, CenterY + 0.5f * SquircleSizePx + 20.0f, 13.8f,
        HoveredActive ? RgbaColor { 0.52f, 0.92f, 1.00f, 1.0f } : RgbaColor { 0.94f, 0.97f, 1.00f, 0.96f },
        TextHorizontalAlign::Center, 0.9f);
}

void ReusableHmiAppWidgets::AppendAndroidApplicationHeader(
    InstrumentPrimitiveBuffer&     Buffer,
    std::vector<TouchHitRegion>&   OutHitRegions,
    const ProceduralTypefaceSheet& Typeface,
    float                          OriginX,
    float                          OriginY,
    float                          WidthPx,
    std::string_view               TitleText,
    std::string_view               SubtitleText,
    const RgbaColor&               AccentColor,
    bool                           BackHovered)
{
    PanelBoxParameters Bar {};
    Bar.CenterX           = OriginX + 0.5f * WidthPx;
    Bar.CenterY           = OriginY + 26.0f;
    Bar.WidthPx           = WidthPx;
    Bar.HeightPx          = 50.0f;
    Bar.CornerRadiusPx    = 15.0f;
    Bar.BorderThicknessPx = 1.0f;
    Bar.PrimaryColor      = { 0.082f, 0.096f, 0.122f, 0.96f };
    Bar.SecondaryColor    = { AccentColor.Red * 0.45f, AccentColor.Green * 0.45f, AccentColor.Blue * 0.45f, 0.70f };
    ModularGaugeComponents::AppendRoundedPanel(Buffer, Bar);

    ModularGaugeComponents::AppendInteractiveTouchTile(
        Buffer, OutHitRegions, Typeface, HmiTouchCommand::AndroidNavigateBack,
        OriginX + 64.0f, OriginY + 26.0f, 108.0f, 36.0f, "< APPS", "",
        false, BackHovered, AccentColor);

    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, TitleText, OriginX + 134.0f, OriginY + 20.0f, 15.5f,
        { 0.96f, 0.98f, 1.00f, 1.0f }, TextHorizontalAlign::Left, 1.2f);
    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, SubtitleText, OriginX + 134.0f, OriginY + 37.0f, 10.5f,
        AccentColor, TextHorizontalAlign::Left, 1.0f);
}

void ReusableHmiAppWidgets::AppendVehicleLightingStudioDiagram(
    InstrumentPrimitiveBuffer&     Buffer,
    const ProceduralTypefaceSheet& Typeface,
    float                          CenterX,
    float                          CenterY,
    float                          WidthPx,
    float                          HeightPx,
    ExteriorHeadlampMode           HeadlampMode,
    bool                           DaytimeAmber,
    bool                           WelcomeCarpetActive,
    const RgbaColor&               AmbientColor,
    float                          ElapsedSeconds)
{
    PanelBoxParameters DiagramBox {};
    DiagramBox.CenterX           = CenterX;
    DiagramBox.CenterY           = CenterY;
    DiagramBox.WidthPx           = WidthPx;
    DiagramBox.HeightPx          = HeightPx;
    DiagramBox.CornerRadiusPx    = 18.0f;
    DiagramBox.BorderThicknessPx = 1.0f;
    DiagramBox.PrimaryColor      = { 0.048f, 0.058f, 0.078f, 0.98f };
    DiagramBox.SecondaryColor    = { 0.16f, 0.22f, 0.30f, 0.85f };
    ModularGaugeComponents::AppendRoundedPanel(Buffer, DiagramBox);

    const float CarCx = CenterX;
    const float CarCy = CenterY + 32.0f;

    // Welcome Light Carpet flanking left/right doors
    if (WelcomeCarpetActive)
    {
        const float Pulse = 0.75f + 0.25f * std::sin(ElapsedSeconds * 2.6f);
        for (int Side = -1; Side <= 1; Side += 2)
        {
            const float S = static_cast<float>(Side);
            for (int Wing = 0; Wing < 3; ++Wing)
            {
                const float Wy = CarCy - 18.0f + static_cast<float>(Wing) * 26.0f;
                ModularGaugeComponents::AppendOrientedBar(
                    Buffer,
                    CarCx + S * 64.0f,  Wy,
                    CarCx + S * 142.0f, Wy + 18.0f,
                    9.0f,
                    { AmbientColor.Red, AmbientColor.Green, AmbientColor.Blue, 0.32f * Pulse },
                    4.0f, 8.0f);
            }
        }
    }

    // Exterior Headlamp Beam Cones (Off / Low / Matrix Auto / Laser High)
    if (HeadlampMode != ExteriorHeadlampMode::Off)
    {
        const float ReachPx = (HeadlampMode == ExteriorHeadlampMode::LowBeam)    ? 85.0f
                            : (HeadlampMode == ExteriorHeadlampMode::MatrixAuto) ? 142.0f
                                                                                 : 186.0f;
        const RgbaColor BeamTint = (HeadlampMode == ExteriorHeadlampMode::LaserHigh)
            ? RgbaColor { 0.38f, 0.92f, 1.00f, 0.44f }
            : RgbaColor { 0.82f, 0.95f, 1.00f, 0.34f };

        ModularGaugeComponents::AppendOrientedBar(
            Buffer, CarCx - 38.0f, CarCy - 102.0f, CarCx - 66.0f, CarCy - 102.0f - ReachPx,
            34.0f, BeamTint, 12.0f, 18.0f);
        ModularGaugeComponents::AppendOrientedBar(
            Buffer, CarCx + 38.0f, CarCy - 102.0f, CarCx + 66.0f, CarCy - 102.0f - ReachPx,
            34.0f, BeamTint, 12.0f, 18.0f);
    }

    // Top-down sculpted GT Coupe silhouette
    ModularGaugeComponents::AppendChassisThermalZone(
        Buffer, CarCx, CarCy, 136.0f, 224.0f,
        { 0.14f, 0.18f, 0.25f, 1.0f },
        { 0.56f, 0.68f, 0.84f, 0.95f });

    // DRL Signature Bars at front corners
    const RgbaColor DrlColor = DaytimeAmber
        ? RgbaColor { 1.00f, 0.68f, 0.14f, 1.0f }
        : RgbaColor { 0.46f, 0.94f, 1.00f, 1.0f };
    ModularGaugeComponents::AppendOrientedBar(
        Buffer, CarCx - 44.0f, CarCy - 96.0f, CarCx - 22.0f, CarCy - 104.0f, 4.5f, DrlColor, 2.0f, 6.0f);
    ModularGaugeComponents::AppendOrientedBar(
        Buffer, CarCx + 44.0f, CarCy - 96.0f, CarCx + 22.0f, CarCy - 104.0f, 4.5f, DrlColor, 2.0f, 6.0f);

    // Full-width Crimson Rear Taillight Blade
    ModularGaugeComponents::AppendOrientedBar(
        Buffer, CarCx - 44.0f, CarCy + 104.0f, CarCx + 44.0f, CarCy + 104.0f,
        4.5f, { 1.00f, 0.18f, 0.22f, 0.98f }, 2.0f, 8.0f);

    // 64-Color Interior Cabin Ambient Halo Ring inside greenhouse
    PanelBoxParameters CabinGlow {};
    CabinGlow.CenterX           = CarCx;
    CabinGlow.CenterY           = CarCy + 6.0f;
    CabinGlow.WidthPx           = 76.0f;
    CabinGlow.HeightPx          = 104.0f;
    CabinGlow.CornerRadiusPx    = 24.0f;
    CabinGlow.BorderThicknessPx = 3.2f;
    CabinGlow.HaloRadiusPx      = 12.0f;
    CabinGlow.PrimaryColor      = { AmbientColor.Red * 0.20f, AmbientColor.Green * 0.20f, AmbientColor.Blue * 0.20f, 0.55f };
    CabinGlow.SecondaryColor    = AmbientColor;
    ModularGaugeComponents::AppendRoundedPanel(Buffer, CabinGlow);

    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, "LIVE EXTERIOR & CABIN PHOTONICS",
        CenterX, CenterY + 0.5f * HeightPx - 20.0f, 11.5f,
        { 0.72f, 0.82f, 0.94f, 0.90f }, TextHorizontalAlign::Center, 1.2f);
}

void ReusableHmiAppWidgets::AppendAdaptiveSuspensionSideRig(
    InstrumentPrimitiveBuffer&     Buffer,
    const ProceduralTypefaceSheet& Typeface,
    float                          CenterX,
    float                          CenterY,
    float                          WidthPx,
    float                          HeightPx,
    SuspensionHeightPreset         HeightPreset,
    float                          Stiffness01,
    bool                           AeroWingDeployed,
    float                          ElapsedSeconds)
{
    PanelBoxParameters RigBackdrop {};
    RigBackdrop.CenterX           = CenterX;
    RigBackdrop.CenterY           = CenterY;
    RigBackdrop.WidthPx           = WidthPx;
    RigBackdrop.HeightPx          = HeightPx;
    RigBackdrop.CornerRadiusPx    = 18.0f;
    RigBackdrop.BorderThicknessPx = 1.0f;
    RigBackdrop.PrimaryColor      = { 0.048f, 0.058f, 0.078f, 0.98f };
    RigBackdrop.SecondaryColor    = { 0.16f, 0.22f, 0.30f, 0.85f };
    ModularGaugeComponents::AppendRoundedPanel(Buffer, RigBackdrop);

    const float GroundY    = CenterY + 86.0f;
    const float WheelBaseX = 142.0f;
    const float FrontAxleX = CenterX - WheelBaseX;
    const float RearAxleX  = CenterX + WheelBaseX;

    // Ground datum line
    ModularGaugeComponents::AppendOrientedBar(
        Buffer, CenterX - 0.44f * WidthPx, GroundY, CenterX + 0.44f * WidthPx, GroundY,
        2.5f, { 0.26f, 0.36f, 0.48f, 0.90f });

    // Ride-height vertical offset (-20mm lowered, 0mm normal, +30mm lift) + subtle road breathing
    const float RideDeltaPx = (HeightPreset == SuspensionHeightPreset::TrackLowered) ?  12.0f
                            : (HeightPreset == SuspensionHeightPreset::NormalRoad)   ?   0.0f
                                                                                     : -16.0f;
    const float RoadOsc = 1.8f * (1.0f - 0.65f * Stiffness01) * std::sin(ElapsedSeconds * 3.2f);
    const float BodyY   = GroundY - 58.0f + RideDeltaPx + RoadOsc;

    const RgbaColor CoilTint = (Stiffness01 > 0.80f)
        ? RgbaColor { 1.00f, 0.36f, 0.28f, 1.0f }
        : (Stiffness01 > 0.50f ? RgbaColor { 1.00f, 0.72f, 0.20f, 1.0f }
                               : RgbaColor { 0.24f, 0.90f, 0.98f, 1.0f });

    // Visible adaptive air-spring / damper struts above front & rear axles
    for (float AxleX : { FrontAxleX, RearAxleX })
    {
        for (int Turn = 0; Turn < 4; ++Turn)
        {
            const float Sy = BodyY - 8.0f + static_cast<float>(Turn) * 7.5f;
            ModularGaugeComponents::AppendOrientedBar(
                Buffer, AxleX - 10.0f, Sy, AxleX + 10.0f, Sy + 4.0f, 3.2f, CoilTint, 1.5f, 4.0f);
        }
    }

    // Side-profile sculpted GT bodywork + fastback roofline
    PanelBoxParameters LowerSill {};
    LowerSill.CenterX        = CenterX;
    LowerSill.CenterY        = BodyY;
    LowerSill.WidthPx        = 410.0f;
    LowerSill.HeightPx       = 44.0f;
    LowerSill.CornerRadiusPx = 18.0f;
    LowerSill.Gradient       = BoxGradientDirection::VerticalLinear;
    LowerSill.PrimaryColor   = { 0.24f, 0.30f, 0.40f, 1.0f };
    LowerSill.SecondaryColor = { 0.11f, 0.15f, 0.22f, 1.0f };
    ModularGaugeComponents::AppendRoundedPanel(Buffer, LowerSill);

    ModularGaugeComponents::AppendQuadraticBezier(
        Buffer,
        CenterX - 168.0f, BodyY - 18.0f,
        CenterX - 18.0f,  BodyY - 76.0f,
        CenterX + 178.0f, BodyY - 18.0f,
        4.2f,
        { 0.62f, 0.84f, 1.00f, 0.96f },
        { 0.38f, 0.62f, 0.88f, 0.96f });

    // Active Rear Aero Wing
    if (AeroWingDeployed)
    {
        ModularGaugeComponents::AppendOrientedBar(
            Buffer, CenterX + 166.0f, BodyY - 22.0f, CenterX + 196.0f, BodyY - 40.0f,
            4.5f, { 1.00f, 0.68f, 0.20f, 1.0f }, 2.0f, 5.0f);
    }

    // Front & Rear forged alloy wheels
    for (float AxleX : { FrontAxleX, RearAxleX })
    {
        AppendFilledDisc(Buffer, AxleX, GroundY - 34.0f, 34.0f, { 0.10f, 0.12f, 0.15f, 1.0f });
        AppendFullCircleStroke(Buffer, AxleX, GroundY - 34.0f, 20.0f, 25.0f, { 0.72f, 0.78f, 0.88f, 0.95f });
        AppendFilledDisc(Buffer, AxleX, GroundY - 34.0f, 7.0f, CoilTint);
    }

    const int32_t HeightMm = (HeightPreset == SuspensionHeightPreset::TrackLowered) ? -20
                           : (HeightPreset == SuspensionHeightPreset::NormalRoad)   ?   0
                                                                                    :  30;
    char StanceReadout[72] {};
    std::snprintf(
        StanceReadout, sizeof(StanceReadout),
        "CHASSIS CLEARANCE %+d MM   |   DAMPER %0.0f%%   |   AERO %s",
        HeightMm, Stiffness01 * 100.0f, AeroWingDeployed ? "DEPLOYED" : "STOWED");
    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, StanceReadout,
        CenterX, CenterY - 0.5f * HeightPx + 28.0f, 12.5f,
        CoilTint, TextHorizontalAlign::Center, 1.1f);
}

void ReusableHmiAppWidgets::AppendCabinSeatingLayoutRig(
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
    float                          ElapsedSeconds)
{
    PanelBoxParameters SeatingBackdrop {};
    SeatingBackdrop.CenterX           = CenterX;
    SeatingBackdrop.CenterY           = CenterY;
    SeatingBackdrop.WidthPx           = WidthPx;
    SeatingBackdrop.HeightPx          = HeightPx;
    SeatingBackdrop.CornerRadiusPx    = 18.0f;
    SeatingBackdrop.BorderThicknessPx = 1.0f;
    SeatingBackdrop.PrimaryColor      = { 0.048f, 0.058f, 0.078f, 0.98f };
    SeatingBackdrop.SecondaryColor    = { 0.16f, 0.22f, 0.30f, 0.85f };
    ModularGaugeComponents::AppendRoundedPanel(Buffer, SeatingBackdrop);

    // Left half: Articulated Side-Profile Driver Seat Rig (Recline + Fore-Aft Rail + Massage + Thermal)
    const float SlidePx = (SlideNormalized - 0.5f) * 44.0f;
    const float PivotX  = CenterX - 110.0f + SlidePx;
    const float PivotY  = CenterY + 56.0f;

    // Seat rail track
    ModularGaugeComponents::AppendOrientedBar(
        Buffer, CenterX - 172.0f, PivotY + 22.0f, CenterX - 42.0f, PivotY + 22.0f,
        4.0f, { 0.30f, 0.38f, 0.48f, 0.90f }, 2.0f);

    const RgbaColor SeatTint = (SeatHeatLevel > 0u)
        ? RgbaColor { 0.96f, 0.48f, 0.24f, 1.0f }
        : RgbaColor { 0.28f, 0.78f, 0.98f, 1.0f };

    // Seat cushion base
    ModularGaugeComponents::AppendOrientedBar(
        Buffer, PivotX, PivotY, PivotX - 68.0f, PivotY - 8.0f,
        18.0f, { 0.24f, 0.29f, 0.38f, 1.0f }, 8.0f);

    // Executive Lounge leg-rest extension
    if (Preset == CabinSeatingPreset::ExecutiveLounge || Preset == CabinSeatingPreset::CampRelax)
    {
        ModularGaugeComponents::AppendOrientedBar(
            Buffer, PivotX - 66.0f, PivotY - 8.0f, PivotX - 106.0f, PivotY + 6.0f,
            13.0f, SeatTint, 6.0f);
    }

    // Articulated backrest tilted by ReclineDegrees
    const float TiltRad = ReclineDegrees * (3.14159265f / 180.0f);
    const float TopX    = PivotX + std::sin(TiltRad) * 108.0f;
    const float TopY    = PivotY - std::cos(TiltRad) * 108.0f;
    ModularGaugeComponents::AppendOrientedBar(
        Buffer, PivotX, PivotY, TopX, TopY,
        18.0f, { 0.28f, 0.34f, 0.44f, 1.0f }, 8.0f);

    // Integrated headrest
    AppendFilledDisc(Buffer, TopX + std::sin(TiltRad) * 15.0f, TopY - std::cos(TiltRad) * 15.0f, 11.0f, SeatTint);

    // Pneumatic lumbar/back massage nodes
    if (MassageMode > 0u)
    {
        for (int Zone = 0; Zone < 3; ++Zone)
        {
            const float Frac  = 0.28f + static_cast<float>(Zone) * 0.25f;
            const float Wave  = 0.55f + 0.45f * std::sin(ElapsedSeconds * (MassageMode == 2u ? 6.5f : 3.2f) + Zone * 1.3f);
            const float CellX = PivotX + (TopX - PivotX) * Frac - 6.0f;
            const float CellY = PivotY + (TopY - PivotY) * Frac;
            AppendFilledDisc(Buffer, CellX, CellY, 4.5f + 2.5f * Wave, { 0.20f, 0.96f, 0.76f, 0.88f }, 4.0f);
        }
    }

    // Right half: Top-Down 4-Seat Cabin Arrangement Plan
    const float PlanCx = CenterX + 126.0f;
    const float PlanCy = CenterY + 12.0f;
    PanelBoxParameters CabinShell {};
    CabinShell.CenterX           = PlanCx;
    CabinShell.CenterY           = PlanCy;
    CabinShell.WidthPx           = 156.0f;
    CabinShell.HeightPx          = 210.0f;
    CabinShell.CornerRadiusPx    = 32.0f;
    CabinShell.BorderThicknessPx = 1.5f;
    CabinShell.PrimaryColor      = { 0.08f, 0.10f, 0.14f, 0.95f };
    CabinShell.SecondaryColor    = { 0.34f, 0.46f, 0.62f, 0.80f };
    ModularGaugeComponents::AppendRoundedPanel(Buffer, CabinShell);

    const bool CargoFolded = (Preset == CabinSeatingPreset::CargoFlatFold);
    for (int Row = 0; Row < 2; ++Row)
    {
        for (int Col = 0; Col < 2; ++Col)
        {
            const float Sx = PlanCx + (Col == 0 ? -34.0f : 34.0f);
            const float Sy = PlanCy + (Row == 0 ? -42.0f : 42.0f);
            PanelBoxParameters SeatCell {};
            SeatCell.CenterX        = Sx;
            SeatCell.CenterY        = Sy;
            SeatCell.WidthPx        = 46.0f;
            SeatCell.HeightPx       = (Row == 1 && CargoFolded) ? 62.0f : 52.0f;
            SeatCell.CornerRadiusPx = 11.0f;
            SeatCell.PrimaryColor   = (Row == 1 && CargoFolded)
                ? RgbaColor { 0.16f, 0.38f, 0.34f, 0.85f }
                : RgbaColor { 0.22f, 0.28f, 0.38f, 1.0f };
            SeatCell.SecondaryColor = (Row == 0 && Col == 0) ? SeatTint : SeatCell.PrimaryColor;
            SeatCell.BorderThicknessPx = (Row == 0 && Col == 0) ? 2.0f : 0.0f;
            ModularGaugeComponents::AppendRoundedPanel(Buffer, SeatCell);
        }
    }

    char SeatSummary[80] {};
    std::snprintf(
        SeatSummary, sizeof(SeatSummary),
        "RECLINE %0.0f DEG  |  RAIL %0.0f%%  |  TRUNK %s",
        ReclineDegrees, SlideNormalized * 100.0f, CargoFolded ? "1180 L FLAT" : "420 L");
    ModularGaugeComponents::AppendCharacterRun(
        Buffer, Typeface, SeatSummary,
        CenterX, CenterY - 0.5f * HeightPx + 26.0f, 12.0f,
        SeatTint, TextHorizontalAlign::Center, 1.1f);
}

} // namespace Frontier::Components::Instrumentation
