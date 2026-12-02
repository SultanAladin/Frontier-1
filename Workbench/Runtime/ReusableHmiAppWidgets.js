/*============================================================================================================================================
                                                  REUSABLEHMIAPPWIDGETS.JS
============================================================================================================================================*/
// 🧩 Modular reusable Android-Automotive Tablet HMI widgets mirroring ReusableHmiAppWidgets.{h,cpp}

import { GaugeComponents } from "./ModularGaugeComponents.js";

export const LauncherSquirclePictogram = Object.freeze({
    VehicleStudio:     0,  // Titanium-cobalt GT car + Matrix LED headlight beams
    EditorialBrowser:  1,  // Sky-blue-to-cobalt ring + mint orb (Feed / Magazine / Browser)
    MarketBag:         2,  // Coral-crimson shopping bag + white curved smile handle (Market)
    ArcadeGamepad:     3,  // Ceramic-white squircle + charcoal D-pad + 4 colored markers (Game center)
    RadioTuner:        4,  // Ceramic-white retro-modern FM tuner + dark scale + red needle + dial (Radio)
    BluetoothNote:     5,  // Warm sunset-orange squircle + 3D white eighth-note (Bluetooth music)
    VinylPlatter:      6,  // Ceramic-white squircle + black LP grooves + crimson label + glass sleeve (Media)
    ThemePencils:      7,  // Ceramic-white squircle + red/cobalt/violet pencils + frosted pocket (Theme)
    FolderFiles:       8,  // Golden-amber folder + white document sheets + ring (File)
    OpticalLens:       9,  // Ceramic-white squircle + concentric dark optical lens + sapphire glint (Image / Camera)
    NavigationCompass: 10, // Deep emerald-teal squircle + vector route & compass dart (Navigation)
    CabinAirflow:      11, // Ice-cyan-to-coral dual-zone cabin thermal wave squircle (Climate)
});

const TWO_PI = Math.PI * 2.0;

function appendFilledDisc(buf, cx, cy, radiusPx, fillColor, haloRadiusPx = 0.0)
{
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx,
        centerY: cy,
        widthPx: radiusPx * 2.0,
        heightPx: radiusPx * 2.0,
        cornerRadiusPx: radiusPx,
        haloRadiusPx,
        primaryColor: fillColor,
        secondaryColor: fillColor,
    });
}

function appendFullCircleStroke(buf, cx, cy, innerRadiusPx, outerRadiusPx, strokeColor)
{
    GaugeComponents.appendCircularArc(buf, {
        centerX: cx,
        centerY: cy,
        innerRadiusPx,
        outerRadiusPx,
        startAngleRad: 0.0,
        sweepAngleRad: TWO_PI,
        startColor: strokeColor,
        endColor: strokeColor,
    });
}

export const ReusableHmiAppWidgets = {
    queryCabinAmbientSwatch(swatchIndex)
    {
        switch ((swatchIndex | 0) % 5)
        {
            case 0: return [0.16, 0.86, 1.00, 1.0]; // Cyber Ice Cyan
            case 1: return [1.00, 0.36, 0.32, 1.0]; // Weissach Coral
            case 2: return [0.98, 0.78, 0.24, 1.0]; // Champagne Gold
            case 3: return [0.18, 0.94, 0.66, 1.0]; // Emerald Mint
            default:return [0.68, 0.38, 1.00, 1.0]; // Ultraviolet Studio
        }
    },

    appendLauncherAuroraBackdrop(buf, originX, originY, widthPx, heightPx)
    {
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: originX + 0.5 * widthPx,
            centerY: originY + 0.5 * heightPx,
            widthPx,
            heightPx,
            cornerRadiusPx: 22.0,
            borderThicknessPx: 1.0,
            gradientMode: 1.0,
            primaryColor: [0.055, 0.068, 0.088, 1.0],
            secondaryColor: [0.095, 0.145, 0.215, 0.96],
        });

        appendFilledDisc(buf, originX + 120.0, originY + 70.0, 185.0, [0.08, 0.42, 0.46, 0.22], 95.0);
        appendFilledDisc(buf, originX + widthPx - 140.0, originY + heightPx - 65.0, 210.0, [0.09, 0.32, 0.78, 0.26], 110.0);
    },

    appendLauncherSquircleIcon(buf, hitRegions, typeface, command, pictogram, centerX, centerY, squircleSizePx, appTitle, hoveredActive, elapsedSeconds)
    {
        const scale   = hoveredActive ? 1.06 : 1.0;
        const boxSize = squircleSizePx * scale;
        const radius  = boxSize * 0.255;

        hitRegions.push({
            command,
            minX: centerX - 0.58 * squircleSizePx,
            minY: centerY - 0.55 * squircleSizePx,
            maxX: centerX + 0.58 * squircleSizePx,
            maxY: centerY + 0.80 * squircleSizePx,
        });

        const shadowCol = hoveredActive ? [0.22, 0.78, 1.00, 0.38] : [0.01, 0.02, 0.04, 0.55];
        GaugeComponents.appendRoundedPanel(buf, {
            centerX,
            centerY: centerY + 5.0,
            widthPx: boxSize + (hoveredActive ? 6.0 : 2.0),
            heightPx: boxSize + (hoveredActive ? 6.0 : 2.0),
            cornerRadiusPx: radius + 2.0,
            haloRadiusPx: hoveredActive ? 16.0 : 9.0,
            primaryColor: shadowCol,
            secondaryColor: shadowCol,
        });

        let pCol = [0.98, 0.99, 1.00, 1.0];
        let sCol = [0.86, 0.89, 0.94, 1.0];
        switch (pictogram)
        {
            case LauncherSquirclePictogram.VehicleStudio:
                pCol = [0.14, 0.20, 0.30, 1.0]; sCol = [0.06, 0.09, 0.16, 1.0]; break;
            case LauncherSquirclePictogram.EditorialBrowser:
                pCol = [0.20, 0.62, 1.00, 1.0]; sCol = [0.02, 0.30, 0.88, 1.0]; break;
            case LauncherSquirclePictogram.MarketBag:
                pCol = [0.97, 0.98, 1.00, 1.0]; sCol = [0.90, 0.92, 0.96, 1.0]; break;
            case LauncherSquirclePictogram.BluetoothNote:
                pCol = [1.00, 0.58, 0.28, 1.0]; sCol = [0.98, 0.22, 0.14, 1.0]; break;
            case LauncherSquirclePictogram.FolderFiles:
                pCol = [0.98, 0.75, 0.22, 1.0]; sCol = [0.92, 0.58, 0.08, 1.0]; break;
            case LauncherSquirclePictogram.NavigationCompass:
                pCol = [0.10, 0.72, 0.64, 1.0]; sCol = [0.04, 0.36, 0.44, 1.0]; break;
            case LauncherSquirclePictogram.CabinAirflow:
                pCol = [0.12, 0.24, 0.38, 1.0]; sCol = [0.08, 0.12, 0.22, 1.0]; break;
            default: break;
        }

        GaugeComponents.appendRoundedPanel(buf, {
            centerX,
            centerY,
            widthPx: boxSize,
            heightPx: boxSize,
            cornerRadiusPx: radius,
            gradientMode: 1.0,
            primaryColor: pCol,
            secondaryColor: sCol,
        });

        const u = boxSize / 96.0;
        switch (pictogram)
        {
            case LauncherSquirclePictogram.VehicleStudio:
                GaugeComponents.appendOrientedBar(buf, centerX - 14 * u, centerY - 12 * u, centerX - 22 * u, centerY - 34 * u, 7 * u, [0.18, 0.90, 1.00, 0.55], 3 * u, 5 * u);
                GaugeComponents.appendOrientedBar(buf, centerX + 14 * u, centerY - 12 * u, centerX + 22 * u, centerY - 34 * u, 7 * u, [0.18, 0.90, 1.00, 0.55], 3 * u, 5 * u);
                GaugeComponents.appendRoundedPanel(buf, {
                    centerX, centerY: centerY + 6 * u, widthPx: 36 * u, heightPx: 50 * u,
                    cornerRadiusPx: 13 * u, gradientMode: 1.0,
                    primaryColor: [0.92, 0.96, 1.00, 1.0], secondaryColor: [0.72, 0.82, 0.94, 1.0],
                });
                GaugeComponents.appendRoundedPanel(buf, {
                    centerX, centerY: centerY + 8 * u, widthPx: 24 * u, heightPx: 24 * u,
                    cornerRadiusPx: 7 * u, primaryColor: [0.12, 0.18, 0.28, 0.95], secondaryColor: [0.12, 0.18, 0.28, 0.95],
                });
                break;

            case LauncherSquirclePictogram.EditorialBrowser:
                appendFullCircleStroke(buf, centerX, centerY, 21 * u, 30 * u, [0.94, 0.98, 1.00, 0.96]);
                appendFilledDisc(buf, centerX + 19 * u, centerY + 17 * u, 9 * u, [0.10, 0.96, 0.78, 1.0], 4 * u);
                break;

            case LauncherSquirclePictogram.MarketBag:
                GaugeComponents.appendRoundedPanel(buf, {
                    centerX, centerY: centerY + 8 * u, widthPx: boxSize, heightPx: boxSize - 16 * u,
                    cornerRadiusPx: radius * 0.88, gradientMode: 1.0,
                    primaryColor: [1.00, 0.32, 0.26, 1.0], secondaryColor: [0.84, 0.12, 0.12, 1.0],
                });
                appendFilledDisc(buf, centerX - 18 * u, centerY + 1 * u, 3.6 * u, [1, 1, 1, 0.96]);
                appendFilledDisc(buf, centerX + 18 * u, centerY + 1 * u, 3.6 * u, [1, 1, 1, 0.96]);
                GaugeComponents.appendQuadraticBezier(buf, centerX - 18 * u, centerY + 2 * u, centerX, centerY + 26 * u, centerX + 18 * u, centerY + 2 * u, 2.8 * u, [1, 1, 1, 0.98], [1, 1, 1, 0.98]);
                break;

            case LauncherSquirclePictogram.ArcadeGamepad:
                GaugeComponents.appendRoundedPanel(buf, {
                    centerX, centerY, widthPx: 24 * u, heightPx: 64 * u, cornerRadiusPx: 7 * u,
                    primaryColor: [0.20, 0.22, 0.27, 1.0], secondaryColor: [0.20, 0.22, 0.27, 1.0],
                });
                GaugeComponents.appendRoundedPanel(buf, {
                    centerX, centerY, widthPx: 64 * u, heightPx: 24 * u, cornerRadiusPx: 7 * u,
                    primaryColor: [0.20, 0.22, 0.27, 1.0], secondaryColor: [0.20, 0.22, 0.27, 1.0],
                });
                appendFilledDisc(buf, centerX, centerY - 21 * u, 4.2 * u, [1.00, 0.74, 0.14, 1.0]);
                appendFilledDisc(buf, centerX - 21 * u, centerY, 4.2 * u, [0.16, 0.86, 0.44, 1.0]);
                appendFilledDisc(buf, centerX + 21 * u, centerY, 4.2 * u, [0.18, 0.62, 1.00, 1.0]);
                appendFilledDisc(buf, centerX, centerY + 21 * u, 4.2 * u, [0.98, 0.28, 0.24, 1.0]);
                break;

            case LauncherSquirclePictogram.RadioTuner:
                GaugeComponents.appendRoundedPanel(buf, {
                    centerX, centerY: centerY - 18 * u, widthPx: 68 * u, heightPx: 22 * u, cornerRadiusPx: 8 * u,
                    primaryColor: [0.16, 0.18, 0.22, 1.0], secondaryColor: [0.16, 0.18, 0.22, 1.0],
                });
                for (let t = -3; t <= 3; t++)
                {
                    const tx = centerX + t * 8.2 * u;
                    GaugeComponents.appendOrientedBar(buf, tx, centerY - 22 * u, tx, centerY - 14 * u, 1.6 * u, [0.78, 0.82, 0.88, 0.85]);
                }
                GaugeComponents.appendOrientedBar(buf, centerX + 6 * u, centerY - 26 * u, centerX + 6 * u, centerY - 10 * u, 2.6 * u, [1.00, 0.24, 0.20, 1.0]);
                for (let r = 0; r < 3; r++)
                {
                    const ly = centerY + (6.0 + r * 8.5) * u;
                    GaugeComponents.appendOrientedBar(buf, centerX - 30 * u, ly, centerX - 4 * u, ly, 3.2 * u, [0.62, 0.66, 0.72, 1.0], 1.5 * u);
                }
                appendFilledDisc(buf, centerX + 19 * u, centerY + 15 * u, 14 * u, [0.76, 0.80, 0.86, 1.0]);
                appendFilledDisc(buf, centerX + 19 * u, centerY + 15 * u, 10.5 * u, [0.96, 0.98, 1.00, 1.0]);
                appendFilledDisc(buf, centerX + 24 * u, centerY + 12 * u, 2.2 * u, [1.00, 0.28, 0.22, 1.0]);
                break;

            case LauncherSquirclePictogram.BluetoothNote:
                appendFilledDisc(buf, centerX - 8 * u, centerY + 16 * u, 12.5 * u, [1, 1, 1, 0.98]);
                GaugeComponents.appendOrientedBar(buf, centerX + 1.5 * u, centerY + 16 * u, centerX + 1.5 * u, centerY - 24 * u, 6.5 * u, [1, 1, 1, 0.98], 3 * u);
                GaugeComponents.appendQuadraticBezier(buf, centerX + 1.5 * u, centerY - 23 * u, centerX + 22 * u, centerY - 19 * u, centerX + 18 * u, centerY - 3 * u, 4.2 * u, [1, 1, 1, 0.98], [1, 1, 1, 0.88]);
                break;

            case LauncherSquirclePictogram.VinylPlatter:
                appendFilledDisc(buf, centerX, centerY - 3 * u, 31 * u, [0.14, 0.15, 0.18, 1.0]);
                appendFullCircleStroke(buf, centerX, centerY - 3 * u, 21 * u, 22.2 * u, [0.30, 0.33, 0.38, 0.75]);
                appendFilledDisc(buf, centerX, centerY - 3 * u, 11.5 * u, [0.96, 0.26, 0.22, 1.0]);
                appendFilledDisc(buf, centerX, centerY - 3 * u, 3.2 * u, [0.98, 0.98, 1.00, 1.0]);
                GaugeComponents.appendRoundedPanel(buf, {
                    centerX, centerY: centerY + 22 * u, widthPx: boxSize - 8 * u, heightPx: 34 * u,
                    cornerRadiusPx: 14 * u, gradientMode: 1.0,
                    primaryColor: [0.96, 0.98, 1.00, 0.68], secondaryColor: [0.86, 0.90, 0.96, 0.82],
                });
                break;

            case LauncherSquirclePictogram.ThemePencils:
            {
                const tints = [[1.00, 0.34, 0.22, 1.0], [0.16, 0.54, 0.98, 1.0], [0.58, 0.30, 0.96, 1.0]];
                for (let idx = 0; idx < 3; idx++)
                {
                    const px = centerX + (idx - 1) * 19 * u;
                    GaugeComponents.appendOrientedBar(buf, px, centerY - 12 * u, px, centerY + 28 * u, 13.5 * u, tints[idx], 3 * u);
                    appendFilledDisc(buf, px, centerY - 16 * u, 5.5 * u, [0.98, 0.88, 0.72, 1.0]);
                    appendFilledDisc(buf, px, centerY - 21 * u, 2.8 * u, tints[idx]);
                }
                GaugeComponents.appendRoundedPanel(buf, {
                    centerX, centerY: centerY + 22 * u, widthPx: boxSize - 8 * u, heightPx: 34 * u,
                    cornerRadiusPx: 14 * u, primaryColor: [0.96, 0.98, 1.00, 0.66], secondaryColor: [0.96, 0.98, 1.00, 0.66],
                });
                break;
            }

            case LauncherSquirclePictogram.FolderFiles:
                GaugeComponents.appendRoundedPanel(buf, {
                    centerX, centerY: centerY - 14 * u, widthPx: 62 * u, heightPx: 28 * u, cornerRadiusPx: 7 * u,
                    primaryColor: [1, 1, 1, 0.78], secondaryColor: [1, 1, 1, 0.78],
                });
                GaugeComponents.appendRoundedPanel(buf, {
                    centerX, centerY: centerY - 7 * u, widthPx: 68 * u, heightPx: 28 * u, cornerRadiusPx: 7 * u,
                    primaryColor: [1, 1, 1, 0.98], secondaryColor: [1, 1, 1, 0.98],
                });
                GaugeComponents.appendRoundedPanel(buf, {
                    centerX, centerY: centerY + 14 * u, widthPx: boxSize, heightPx: 52 * u,
                    cornerRadiusPx: radius * 0.85, gradientMode: 1.0,
                    primaryColor: [1.00, 0.78, 0.24, 1.0], secondaryColor: [0.92, 0.60, 0.08, 1.0],
                });
                appendFullCircleStroke(buf, centerX, centerY + 14 * u, 8.5 * u, 12 * u, [1, 1, 1, 0.95]);
                break;

            case LauncherSquirclePictogram.OpticalLens:
                appendFilledDisc(buf, centerX, centerY, 31 * u, [0.76, 0.80, 0.86, 1.0]);
                appendFilledDisc(buf, centerX, centerY, 26.5 * u, [0.14, 0.16, 0.21, 1.0]);
                appendFilledDisc(buf, centerX, centerY, 17.5 * u, [0.08, 0.10, 0.16, 1.0]);
                appendFullCircleStroke(buf, centerX, centerY, 12 * u, 15.5 * u, [0.26, 0.52, 0.96, 0.85]);
                appendFilledDisc(buf, centerX - 5.5 * u, centerY - 5.5 * u, 4 * u, [0.56, 0.84, 1.00, 0.90]);
                appendFilledDisc(buf, centerX + 5 * u, centerY + 5 * u, 2.2 * u, [0.74, 0.44, 1.00, 0.85]);
                break;

            case LauncherSquirclePictogram.NavigationCompass:
            {
                appendFullCircleStroke(buf, centerX, centerY, 24 * u, 28 * u, [0.82, 1.00, 0.96, 0.45]);
                const pulse = 0.08 * Math.sin(elapsedSeconds * 2.4);
                GaugeComponents.appendChevronSignal(buf, centerX, centerY - 2 * u, 17 * u, 3.8 * u, -10 * u, -Math.PI * 0.5 + pulse, 4 * u, [0.96, 1.0, 1.0, 1.0]);
                appendFilledDisc(buf, centerX, centerY + 12 * u, 4.5 * u, [0.24, 1.00, 0.82, 1.0]);
                break;
            }

            default:
                GaugeComponents.appendQuadraticBezier(buf, centerX - 26 * u, centerY - 10 * u, centerX, centerY - 24 * u, centerX + 26 * u, centerY - 6 * u, 3.4 * u, [0.24, 0.86, 1.00, 1.0], [0.54, 0.94, 1.00, 1.0]);
                GaugeComponents.appendQuadraticBezier(buf, centerX - 26 * u, centerY + 12 * u, centerX, centerY + 26 * u, centerX + 26 * u, centerY + 8 * u, 3.4 * u, [1.00, 0.58, 0.26, 1.0], [1.00, 0.32, 0.28, 1.0]);
                break;
        }

        GaugeComponents.appendText(
            buf, typeface, appTitle, centerX, centerY + 0.5 * squircleSizePx + 20.0, 13.8,
            hoveredActive ? [0.52, 0.92, 1.00, 1.0] : [0.94, 0.97, 1.00, 0.96],
            "center", 0.9);
    },

    appendAndroidApplicationHeader(buf, hitRegions, typeface, backCmd, originX, originY, widthPx, titleText, subtitleText, accentColor, backHovered)
    {
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: originX + 0.5 * widthPx,
            centerY: originY + 26.0,
            widthPx,
            heightPx: 50.0,
            cornerRadiusPx: 15.0,
            borderThicknessPx: 1.0,
            primaryColor: [0.082, 0.096, 0.122, 0.96],
            secondaryColor: [accentColor[0] * 0.45, accentColor[1] * 0.45, accentColor[2] * 0.45, 0.70],
        });

        hitRegions.push({
            command: backCmd,
            minX: originX + 10.0, minY: originY + 8.0,
            maxX: originX + 118.0, maxY: originY + 44.0,
        });
        GaugeComponents.appendInteractiveButton(buf, typeface, originX + 64.0, originY + 26.0, 108.0, 36.0, "< APPS", "", false, backHovered, accentColor);

        GaugeComponents.appendText(buf, typeface, titleText, originX + 134.0, originY + 20.0, 15.5, [0.96, 0.98, 1.00, 1.0], "left", 1.2);
        GaugeComponents.appendText(buf, typeface, subtitleText, originX + 134.0, originY + 37.0, 10.5, accentColor, "left", 1.0);
    },

    appendVehicleLightingStudioDiagram(buf, typeface, centerX, centerY, widthPx, heightPx, headlampMode, daytimeAmber, welcomeCarpetActive, ambientColor, elapsedSeconds)
    {
        GaugeComponents.appendRoundedPanel(buf, {
            centerX, centerY, widthPx, heightPx, cornerRadiusPx: 18.0, borderThicknessPx: 1.0,
            primaryColor: [0.048, 0.058, 0.078, 0.98], secondaryColor: [0.16, 0.22, 0.30, 0.85],
        });

        const carCx = centerX;
        const carCy = centerY + 32.0;

        if (welcomeCarpetActive)
        {
            const pulse = 0.75 + 0.25 * Math.sin(elapsedSeconds * 2.6);
            for (const side of [-1, 1])
            {
                for (let wing = 0; wing < 3; wing++)
                {
                    const wy = carCy - 18.0 + wing * 26.0;
                    GaugeComponents.appendOrientedBar(
                        buf, carCx + side * 64.0, wy, carCx + side * 142.0, wy + 18.0, 9.0,
                        [ambientColor[0], ambientColor[1], ambientColor[2], 0.32 * pulse], 4.0, 8.0);
                }
            }
        }

        if (headlampMode !== 0)
        {
            const reachPx  = (headlampMode === 1) ? 85.0 : (headlampMode === 2 ? 142.0 : 186.0);
            const beamTint = (headlampMode === 3) ? [0.38, 0.92, 1.00, 0.44] : [0.82, 0.95, 1.00, 0.34];
            GaugeComponents.appendOrientedBar(buf, carCx - 38.0, carCy - 102.0, carCx - 66.0, carCy - 102.0 - reachPx, 34.0, beamTint, 12.0, 18.0);
            GaugeComponents.appendOrientedBar(buf, carCx + 38.0, carCy - 102.0, carCx + 66.0, carCy - 102.0 - reachPx, 34.0, beamTint, 12.0, 18.0);
        }

        GaugeComponents.appendChassisSilhouette(buf, carCx, carCy, 136.0, 224.0, [0.14, 0.18, 0.25, 1.0], [0.56, 0.68, 0.84, 0.95]);

        const drlColor = daytimeAmber ? [1.00, 0.68, 0.14, 1.0] : [0.46, 0.94, 1.00, 1.0];
        GaugeComponents.appendOrientedBar(buf, carCx - 44.0, carCy - 96.0, carCx - 22.0, carCy - 104.0, 4.5, drlColor, 2.0, 6.0);
        GaugeComponents.appendOrientedBar(buf, carCx + 44.0, carCy - 96.0, carCx + 22.0, carCy - 104.0, 4.5, drlColor, 2.0, 6.0);
        GaugeComponents.appendOrientedBar(buf, carCx - 44.0, carCy + 104.0, carCx + 44.0, carCy + 104.0, 4.5, [1.00, 0.18, 0.22, 0.98], 2.0, 8.0);

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: carCx, centerY: carCy + 6.0, widthPx: 76.0, heightPx: 104.0,
            cornerRadiusPx: 24.0, borderThicknessPx: 3.2, haloRadiusPx: 12.0,
            primaryColor: [ambientColor[0] * 0.20, ambientColor[1] * 0.20, ambientColor[2] * 0.20, 0.55],
            secondaryColor: ambientColor,
        });

        GaugeComponents.appendText(buf, typeface, "LIVE EXTERIOR & CABIN PHOTONICS", centerX, centerY + 0.5 * heightPx - 20.0, 11.5, [0.72, 0.82, 0.94, 0.90], "center", 1.2);
    },

    appendAdaptiveSuspensionSideRig(buf, typeface, centerX, centerY, widthPx, heightPx, heightPreset, stiffness01, aeroWingDeployed, elapsedSeconds)
    {
        GaugeComponents.appendRoundedPanel(buf, {
            centerX, centerY, widthPx, heightPx, cornerRadiusPx: 18.0, borderThicknessPx: 1.0,
            primaryColor: [0.048, 0.058, 0.078, 0.98], secondaryColor: [0.16, 0.22, 0.30, 0.85],
        });

        const groundY    = centerY + 86.0;
        const wheelBaseX = 142.0;
        const frontAxleX = centerX - wheelBaseX;
        const rearAxleX  = centerX + wheelBaseX;

        GaugeComponents.appendOrientedBar(buf, centerX - 0.44 * widthPx, groundY, centerX + 0.44 * widthPx, groundY, 2.5, [0.26, 0.36, 0.48, 0.90]);

        const rideDeltaPx = (heightPreset === 0) ? 12.0 : (heightPreset === 1 ? 0.0 : -16.0);
        const roadOsc     = 1.8 * (1.0 - 0.65 * stiffness01) * Math.sin(elapsedSeconds * 3.2);
        const bodyY       = groundY - 58.0 + rideDeltaPx + roadOsc;

        const coilTint = (stiffness01 > 0.80) ? [1.00, 0.36, 0.28, 1.0]
                       : (stiffness01 > 0.50 ? [1.00, 0.72, 0.20, 1.0] : [0.24, 0.90, 0.98, 1.0]);

        for (const axleX of [frontAxleX, rearAxleX])
        {
            for (let turn = 0; turn < 4; turn++)
            {
                const sy = bodyY - 8.0 + turn * 7.5;
                GaugeComponents.appendOrientedBar(buf, axleX - 10.0, sy, axleX + 10.0, sy + 4.0, 3.2, coilTint, 1.5, 4.0);
            }
        }

        GaugeComponents.appendRoundedPanel(buf, {
            centerX, centerY: bodyY, widthPx: 410.0, heightPx: 44.0, cornerRadiusPx: 18.0, gradientMode: 1.0,
            primaryColor: [0.24, 0.30, 0.40, 1.0], secondaryColor: [0.11, 0.15, 0.22, 1.0],
        });
        GaugeComponents.appendQuadraticBezier(buf, centerX - 168.0, bodyY - 18.0, centerX - 18.0, bodyY - 76.0, centerX + 178.0, bodyY - 18.0, 4.2, [0.62, 0.84, 1.00, 0.96], [0.38, 0.62, 0.88, 0.96]);

        if (aeroWingDeployed)
        {
            GaugeComponents.appendOrientedBar(buf, centerX + 166.0, bodyY - 22.0, centerX + 196.0, bodyY - 40.0, 4.5, [1.00, 0.68, 0.20, 1.0], 2.0, 5.0);
        }

        for (const axleX of [frontAxleX, rearAxleX])
        {
            appendFilledDisc(buf, axleX, groundY - 34.0, 34.0, [0.10, 0.12, 0.15, 1.0]);
            appendFullCircleStroke(buf, axleX, groundY - 34.0, 20.0, 25.0, [0.72, 0.78, 0.88, 0.95]);
            appendFilledDisc(buf, axleX, groundY - 34.0, 7.0, coilTint);
        }

        const heightMm = (heightPreset === 0) ? "-20" : (heightPreset === 1 ? "+0" : "+30");
        GaugeComponents.appendText(
            buf, typeface,
            `CHASSIS CLEARANCE ${heightMm} MM   |   DAMPER ${Math.round(stiffness01 * 100)}%   |   AERO ${aeroWingDeployed ? "DEPLOYED" : "STOWED"}`,
            centerX, centerY - 0.5 * heightPx + 28.0, 12.5, coilTint, "center", 1.1);
    },

    appendCabinSeatingLayoutRig(buf, typeface, centerX, centerY, widthPx, heightPx, preset, reclineDegrees, slideNormalized, massageMode, seatHeatLevel, elapsedSeconds)
    {
        GaugeComponents.appendRoundedPanel(buf, {
            centerX, centerY, widthPx, heightPx, cornerRadiusPx: 18.0, borderThicknessPx: 1.0,
            primaryColor: [0.048, 0.058, 0.078, 0.98], secondaryColor: [0.16, 0.22, 0.30, 0.85],
        });

        const slidePx  = (slideNormalized - 0.5) * 44.0;
        const pivotX   = centerX - 110.0 + slidePx;
        const pivotY   = centerY + 56.0;
        const seatTint = (seatHeatLevel > 0) ? [0.96, 0.48, 0.24, 1.0] : [0.28, 0.78, 0.98, 1.0];

        GaugeComponents.appendOrientedBar(buf, centerX - 172.0, pivotY + 22.0, centerX - 42.0, pivotY + 22.0, 4.0, [0.30, 0.38, 0.48, 0.90], 2.0);
        GaugeComponents.appendOrientedBar(buf, pivotX, pivotY, pivotX - 68.0, pivotY - 8.0, 18.0, [0.24, 0.29, 0.38, 1.0], 8.0);

        if (preset === 1 || preset === 3)
        {
            GaugeComponents.appendOrientedBar(buf, pivotX - 66.0, pivotY - 8.0, pivotX - 106.0, pivotY + 6.0, 13.0, seatTint, 6.0);
        }

        const tiltRad = reclineDegrees * (Math.PI / 180.0);
        const topX    = pivotX + Math.sin(tiltRad) * 108.0;
        const topY    = pivotY - Math.cos(tiltRad) * 108.0;
        GaugeComponents.appendOrientedBar(buf, pivotX, pivotY, topX, topY, 18.0, [0.28, 0.34, 0.44, 1.0], 8.0);
        appendFilledDisc(buf, topX + Math.sin(tiltRad) * 15.0, topY - Math.cos(tiltRad) * 15.0, 11.0, seatTint);

        if (massageMode > 0)
        {
            for (let zone = 0; zone < 3; zone++)
            {
                const frac  = 0.28 + zone * 0.25;
                const wave  = 0.55 + 0.45 * Math.sin(elapsedSeconds * (massageMode === 2 ? 6.5 : 3.2) + zone * 1.3);
                const cellX = pivotX + (topX - pivotX) * frac - 6.0;
                const cellY = pivotY + (topY - pivotY) * frac;
                appendFilledDisc(buf, cellX, cellY, 4.5 + 2.5 * wave, [0.20, 0.96, 0.76, 0.88], 4.0);
            }
        }

        const planCx = centerX + 126.0;
        const planCy = centerY + 12.0;
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: planCx, centerY: planCy, widthPx: 156.0, heightPx: 210.0,
            cornerRadiusPx: 32.0, borderThicknessPx: 1.5,
            primaryColor: [0.08, 0.10, 0.14, 0.95], secondaryColor: [0.34, 0.46, 0.62, 0.80],
        });

        const cargoFolded = (preset === 2);
        for (let row = 0; row < 2; row++)
        {
            for (let col = 0; col < 2; col++)
            {
                const sx = planCx + (col === 0 ? -34.0 : 34.0);
                const sy = planCy + (row === 0 ? -42.0 : 42.0);
                const primary = (row === 1 && cargoFolded) ? [0.16, 0.38, 0.34, 0.85] : [0.22, 0.28, 0.38, 1.0];
                GaugeComponents.appendRoundedPanel(buf, {
                    centerX: sx, centerY: sy, widthPx: 46.0, heightPx: (row === 1 && cargoFolded) ? 62.0 : 52.0,
                    cornerRadiusPx: 11.0,
                    borderThicknessPx: (row === 0 && col === 0) ? 2.0 : 0.0,
                    primaryColor: primary,
                    secondaryColor: (row === 0 && col === 0) ? seatTint : primary,
                });
            }
        }

        GaugeComponents.appendText(
            buf, typeface,
            `RECLINE ${Math.round(reclineDegrees)} DEG  |  RAIL ${Math.round(slideNormalized * 100)}%  |  TRUNK ${cargoFolded ? "1180 L FLAT" : "420 L"}`,
            centerX, centerY - 0.5 * heightPx + 26.0, 12.0, seatTint, "center", 1.1);
    },
};
