/*============================================================================================================================================
                                                DASHBOARDWIDGETOVERLAYENCODER.JS
============================================================================================================================================*/
// 🧩 Modular GPU encoder for Surface 4: On-Screen Automotive Complication Widgets, Bento Cards & 1-5s Self-Destructing Popups

import { GaugeComponents } from "../Runtime/ModularGaugeComponents.js";

const kPi       = Math.PI;
const kDegToRad = Math.PI / 180.0;

export const WidgetLayoutMode = Object.freeze({
    CircularComplications: 0,
    BentoTelemetryCards:   1,
    HybridDriverDock:      2,
    TransientPopupsOnly:   3,
    Hidden:                4,
});

export const DashboardPopupKind = Object.freeze({
    FuelLowWarning:        0,
    CrewChatMessage:       1,
    HazardProximityAlert:  2,
    TirePressureWarning:   3,
    EmergencySosReady:     4,
    RangeForecastAdvisory: 5,
});

function appendAngledStroke(buf, x0, y0, x1, y1, thicknessPx, color, cornerRadiusPx = 1.0, haloRadiusPx = 0.0)
{
    const dx  = x1 - x0;
    const dy  = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 0.2) return;
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: 0.5 * (x0 + x1),
        centerY: 0.5 * (y0 + y1),
        widthPx: len,
        heightPx: thicknessPx,
        rotationRad: Math.atan2(dy, dx),
        cornerRadiusPx,
        haloRadiusPx,
        primaryColor: color,
        secondaryColor: color,
    });
}

function appendObsidianComplicationShell(buf, cx, cy, radiusPx, alpha)
{
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx, centerY: cy,
        widthPx: radiusPx * 2.0, heightPx: radiusPx * 2.0,
        cornerRadiusPx: radiusPx, borderThicknessPx: 1.5, gradientMode: 1.0,
        primaryColor:   [0.068, 0.075, 0.102, 0.94 * alpha],
        secondaryColor: [0.17,  0.19,  0.25,  0.88 * alpha],
    });
}

function encodeFuelLiquidComplication(buf, typeface, cx, cy, radiusPx, fuelFrac01, elapsedSec, alpha)
{
    appendObsidianComplicationShell(buf, cx, cy, radiusPx, alpha);

    const clampedFuel = Math.max(0.04, Math.min(1.0, fuelFrac01));
    const lowReserve  = fuelFrac01 <= 0.18;
    const innerR      = radiusPx - 4.0;
    const s           = radiusPx / 48.0;
    const sloshPx     = Math.sin(elapsedSec * 2.8) * 2.5 * s;
    const waveTopY    = cy + innerR * (0.72 - 1.32 * clampedFuel) + sloshPx;

    const waveBright = lowReserve ? [1.00, 0.64, 0.18, 0.92 * alpha] : [0.30, 0.80, 0.98, 0.88 * alpha];
    const waveDeep   = lowReserve ? [0.42, 0.14, 0.04, 0.92 * alpha] : [0.05, 0.22, 0.36, 0.90 * alpha];

    buf.pushClipRegion(cx - innerR, waveTopY, cx + innerR, cy + innerR);
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx, centerY: cy, widthPx: innerR * 2.0, heightPx: innerR * 2.0,
        cornerRadiusPx: innerR, gradientMode: 1.0,
        primaryColor: waveBright, secondaryColor: waveDeep,
    });
    buf.popClipRegion();

    const dy    = Math.max(-innerR + 2.0, Math.min(innerR - 2.0, waveTopY - cy));
    const chord = Math.sqrt(Math.max(4.0, innerR * innerR - dy * dy)) - 1.5;
    GaugeComponents.appendQuadraticBezier(
        buf,
        cx - chord, waveTopY,
        cx, waveTopY + Math.cos(elapsedSec * 3.1) * 4.5 * s,
        cx + chord, waveTopY,
        1.8 * s, waveBright, [0.82, 0.96, 1.0, 0.95 * alpha]);

    const dropCol = lowReserve ? [1.0, 0.78, 0.30, 0.98 * alpha] : [0.96, 0.99, 1.0, 0.98 * alpha];
    GaugeComponents.appendQuadraticBezier(buf, cx, cy - 31.0 * s, cx - 6.0 * s, cy - 21.0 * s, cx, cy - 18.0 * s, 2.2 * s, dropCol, dropCol);
    GaugeComponents.appendQuadraticBezier(buf, cx, cy - 31.0 * s, cx + 6.0 * s, cy - 21.0 * s, cx, cy - 18.0 * s, 2.2 * s, dropCol, dropCol);

    GaugeComponents.appendText(
        buf, typeface, `${(clampedFuel * 62.0).toFixed(1)}L`, cx, cy - 2.5 * s, 15.5 * s,
        [0.99, 1.0, 1.0, 0.99 * alpha], "center", 0.6, 0.03, 0.0, [0, 0, 0, 0], 0.92);
    GaugeComponents.appendText(
        buf, typeface, lowReserve ? "FUEL LOW" : "FUEL REM", cx, cy + 18.5 * s, 8.4 * s,
        lowReserve ? [1.0, 0.84, 0.42, 0.98 * alpha] : [0.80, 0.93, 1.0, 0.90 * alpha],
        "center", 0.7, 0.02, 0.0, [0, 0, 0, 0], 0.90);
}

function encodeRadarSweepComplication(buf, typeface, cx, cy, radiusPx, reading, alpha)
{
    appendObsidianComplicationShell(buf, cx, cy, radiusPx, alpha);
    const s       = radiusPx / 48.0;
    const originY = cy + 18.0 * s;

    for (let ring = 1; ring <= 3; ring++)
    {
        const r = 14.0 * ring * s;
        GaugeComponents.appendCircularArc(buf, {
            centerX: cx, centerY: originY, innerRadiusPx: r, outerRadiusPx: r + 1.1 * s,
            startAngleRad: -152.0 * kDegToRad, sweepAngleRad: 124.0 * kDegToRad,
            startColor: [0.34, 0.44, 0.38, 0.48 * alpha], endColor: [0.34, 0.44, 0.38, 0.48 * alpha],
        });
    }

    const sweepCenterDeg = -90.0 + Math.sin(reading.elapsedSeconds * 2.2) * 22.0;
    GaugeComponents.appendCircularArc(buf, {
        centerX: cx, centerY: originY, innerRadiusPx: 6.0 * s, outerRadiusPx: 46.0 * s,
        startAngleRad: (sweepCenterDeg - 32.0) * kDegToRad, sweepAngleRad: 64.0 * kDegToRad,
        haloRadiusPx: 4.0 * s,
        startColor: [0.18, 0.82, 0.38, 0.24 * alpha], endColor: [0.34, 0.98, 0.52, 0.66 * alpha],
    });

    const ar = reading.arHud || {};
    const hazardNow = Boolean(ar.oncomingThreatActive || ar.animalCrossingActive);
    if (ar.leadVehicleDetected || hazardNow)
    {
        const blipCol = hazardNow ? [1.0, 0.30, 0.32, alpha] : [0.55, 1.0, 0.68, alpha];
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: cx + (hazardNow ? -10.0 : 4.0) * s,
            centerY: originY - (hazardNow ? 26.0 : 33.0) * s,
            widthPx: 6.5 * s, heightPx: 6.5 * s, cornerRadiusPx: 3.25 * s, haloRadiusPx: 6.0 * s,
            primaryColor: blipCol, secondaryColor: blipCol,
        });
    }

    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx, centerY: originY, widthPx: 12.0 * s, heightPx: 12.0 * s,
        cornerRadiusPx: 6.0 * s, borderThicknessPx: 2.0 * s,
        primaryColor: [0.14, 0.34, 0.20, 0.95 * alpha], secondaryColor: [0.42, 0.98, 0.56, alpha],
    });

    GaugeComponents.appendText(
        buf, typeface, hazardNow ? "ALERT" : "LIDAR", cx, cy + 33.0 * s, 8.2 * s,
        hazardNow ? [1.0, 0.46, 0.44, 0.96 * alpha] : [0.56, 0.94, 0.66, 0.90 * alpha],
        "center", 0.8, 0.02, 0.0, [0, 0, 0, 0], 0.90);
}

function encodeThermalTickComplication(buf, typeface, cx, cy, radiusPx, tempCelsius, alpha)
{
    appendObsidianComplicationShell(buf, cx, cy, radiusPx, alpha);
    const s = radiusPx / 48.0;

    GaugeComponents.appendPolarTickRing(buf, {
        centerX: cx, centerY: cy, majorInnerRadiusPx: 34.0 * s, outerRadiusPx: 42.0 * s,
        startAngleRad: 145.0 * kDegToRad, sweepAngleRad: 250.0 * kDegToRad,
        totalTickCount: 21, majorTickStride: 1, tickHalfWidthPx: 1.6 * s,
        redlineStartFrac: 0.42,
        normalTickColor: [0.36, 0.64, 1.00, 0.95 * alpha],
        redlineTickColor: tempCelsius > 104.0 ? [0.98, 0.30, 0.28, 0.98 * alpha] : [0.88, 0.58, 0.40, 0.92 * alpha],
    });

    GaugeComponents.appendText(
        buf, typeface, `${Math.round(tempCelsius)}^`, cx + 2.0 * s, cy - 2.0 * s, 19.0 * s,
        [0.99, 0.99, 1.0, 0.99 * alpha], "center", 0.5, 0.03, 0.0, [0, 0, 0, 0], 0.94);

    const waveCol = [0.92, 0.58, 0.40, 0.94 * alpha];
    for (let idx = -1; idx <= 1; idx++)
    {
        const wx = cx + idx * 5.2 * s;
        GaugeComponents.appendQuadraticBezier(buf, wx - 1.4 * s, cy + 16.0 * s, wx + 2.6 * s, cy + 21.5 * s, wx, cy + 26.0 * s, 1.15 * s, waveCol, waveCol);
        GaugeComponents.appendQuadraticBezier(buf, wx, cy + 26.0 * s, wx - 2.6 * s, cy + 30.5 * s, wx + 1.4 * s, cy + 35.0 * s, 1.15 * s, waveCol, waveCol);
    }
}

function encodeV2xChatComplication(buf, typeface, cx, cy, radiusPx, chatActive, alpha)
{
    const s = radiusPx / 48.0;
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx, centerY: cy, widthPx: radiusPx * 2.0, heightPx: radiusPx * 2.0,
        cornerRadiusPx: radiusPx, borderThicknessPx: (chatActive ? 4.5 : 1.6) * s,
        haloRadiusPx: chatActive ? 10.0 * s : 0.0,
        primaryColor:   chatActive ? [0.04, 0.38, 0.86, 0.96 * alpha] : [0.068, 0.078, 0.108, 0.94 * alpha],
        secondaryColor: chatActive ? [0.14, 0.62, 1.00, alpha]        : [0.20,  0.42,  0.62,  0.90 * alpha],
    });

    for (let ring = 1; ring <= 2; ring++)
    {
        const rr = (24.0 + ring * 6.5) * s;
        const wc = chatActive
            ? [0.56, 0.86, 1.0, (0.75 - 0.2 * ring) * alpha]
            : [0.24, 0.78, 0.78, (0.78 - 0.22 * ring) * alpha];
        for (const baseDeg of [-34.0, 146.0])
        {
            GaugeComponents.appendCircularArc(buf, {
                centerX: cx, centerY: cy - 1.0 * s, innerRadiusPx: rr - 1.5 * s, outerRadiusPx: rr + 0.6 * s,
                startAngleRad: baseDeg * kDegToRad, sweepAngleRad: 68.0 * kDegToRad,
                startColor: wc, endColor: wc,
            });
        }
    }

    const whiteCol = [0.97, 0.99, 1.0, 0.98 * alpha];
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx, centerY: cy - 3.0 * s, widthPx: 34.0 * s, heightPx: 24.0 * s,
        cornerRadiusPx: 7.0 * s, primaryColor: whiteCol, secondaryColor: whiteCol,
    });
    appendAngledStroke(buf, cx - 9.0 * s, cy + 7.0 * s, cx - 13.0 * s, cy + 14.0 * s, 4.5 * s, whiteCol, 1.5 * s);

    const cutBlue = [0.06, 0.42, 0.88, 0.98 * alpha];
    appendAngledStroke(buf, cx - 8.5 * s, cy - 5.5 * s, cx + 8.5 * s, cy - 5.5 * s, 2.4 * s, cutBlue, 1.0 * s);
    appendAngledStroke(buf, cx - 8.5 * s, cy + 0.5 * s, cx + 4.5 * s, cy + 0.5 * s, 2.4 * s, cutBlue, 1.0 * s);

    GaugeComponents.appendText(
        buf, typeface, chatActive ? "CREW" : "5G V2X", cx, cy + 27.0 * s, 8.6 * s,
        [0.88, 0.96, 1.0, 0.94 * alpha], "center", 0.6, 0.02, 0.0, [0, 0, 0, 0], 0.90);
}

function encodeCompassEtaComplication(buf, typeface, cx, cy, radiusPx, headingDeg, alpha)
{
    appendObsidianComplicationShell(buf, cx, cy, radiusPx, alpha);
    const s = radiusPx / 48.0;
    const tCol = [0.72, 0.76, 0.82, 0.86 * alpha];

    GaugeComponents.appendPolarTickRing(buf, {
        centerX: cx, centerY: cy, majorInnerRadiusPx: 35.0 * s, outerRadiusPx: 42.0 * s,
        startAngleRad: 0.0, sweepAngleRad: 360.0 * kDegToRad,
        totalTickCount: 24, majorTickStride: 6, tickHalfWidthPx: 1.4 * s,
        redlineStartFrac: 0.995, normalTickColor: tCol, redlineTickColor: tCol,
    });

    GaugeComponents.appendCircularArc(buf, {
        centerX: cx, centerY: cy, innerRadiusPx: 42.5 * s, outerRadiusPx: 46.2 * s,
        startAngleRad: 35.0 * kDegToRad, sweepAngleRad: 110.0 * kDegToRad,
        startColor: [0.34, 0.28, 0.14, 0.65 * alpha], endColor: [0.98, 0.82, 0.20, 0.98 * alpha],
    });

    GaugeComponents.appendChevronSignal(buf, cx, cy - 35.0 * s, 4.8 * s, 2.0 * s, 3.6 * s, -0.5 * kPi, 3.0 * s, [0.98, 0.46, 0.16, alpha]);

    let normDeg = Math.round(((headingDeg || 149) % 360 + 360) % 360);
    if (normDeg === 0) normDeg = 149;
    const cardDirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    const dirStr   = cardDirs[Math.floor((normDeg + 22) / 45) % 8];

    GaugeComponents.appendText(
        buf, typeface, `${normDeg}^`, cx + 2.0 * s, cy - 4.0 * s, 16.5 * s,
        [0.99, 1.0, 1.0, 0.99 * alpha], "center", 0.4, 0.03, 0.0, [0, 0, 0, 0], 0.92);
    GaugeComponents.appendText(
        buf, typeface, dirStr, cx, cy + 15.0 * s, 10.5 * s,
        [0.78, 0.84, 0.92, 0.92 * alpha], "center", 0.8, 0.01, 0.0, [0, 0, 0, 0], 0.92);
}

function encodeBoostPsiDotComplication(buf, typeface, cx, cy, radiusPx, boostBar, lowTireAlert, alpha)
{
    appendObsidianComplicationShell(buf, cx, cy, radiusPx, alpha);
    const s = radiusPx / 48.0;

    for (let dotIdx = 0; dotIdx < 16; dotIdx++)
    {
        const ang       = (-90.0 + dotIdx * 22.5) * kDegToRad;
        const upperHalf = (dotIdx <= 4 || dotIdx >= 12);
        const fade      = (dotIdx === 4 || dotIdx === 12) ? 0.35 : 0.95;
        const dotCol    = lowTireAlert
            ? [0.98, 0.56, 0.18, fade * alpha]
            : (upperHalf ? [0.20, 0.72, 1.00, fade * alpha] : [0.22, 0.94, 0.54, fade * alpha]);

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: cx + Math.cos(ang) * 38.0 * s,
            centerY: cy + Math.sin(ang) * 38.0 * s,
            widthPx: 5.6 * s, heightPx: 5.6 * s, cornerRadiusPx: 2.8 * s,
            primaryColor: dotCol, secondaryColor: dotCol,
        });
    }

    const signStr = boostBar >= 0 ? `+${boostBar.toFixed(2)}` : boostBar.toFixed(2);
    GaugeComponents.appendText(buf, typeface, signStr, cx, cy - 12.0 * s, 11.5 * s, [0.98, 1.0, 1.0, 0.98 * alpha], "center", 0.4, 0.02, 0.0, [0, 0, 0, 0], 0.90);
    GaugeComponents.appendText(buf, typeface, "BAR/PSI", cx, cy + 1.0 * s, 7.6 * s, [0.56, 0.64, 0.74, 0.88 * alpha], "center", 0.4, 0.0, 0.0, [0, 0, 0, 0], 0.88);
    GaugeComponents.appendText(
        buf, typeface, lowTireAlert ? "24.0!" : "36.2", cx, cy + 14.0 * s, 11.5 * s,
        lowTireAlert ? [1.0, 0.66, 0.24, alpha] : [0.96, 1.0, 0.98, 0.98 * alpha], "center", 0.4, 0.02, 0.0, [0, 0, 0, 0], 0.90);
}

function encodeSosOctagonComplication(buf, typeface, cx, cy, radiusPx, alpha, pulsingGlow)
{
    const s = radiusPx / 46.0;
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx, centerY: cy, widthPx: radiusPx * 1.94, heightPx: radiusPx * 1.94,
        cornerRadiusPx: radiusPx * 0.56, chamferCorners: true,
        haloRadiusPx: (pulsingGlow ? 14.0 : 3.0) * s,
        primaryColor: [0.88, 0.22, 0.19, 0.96 * alpha], secondaryColor: [0.88, 0.22, 0.19, 0.96 * alpha],
    });
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx, centerY: cy, widthPx: radiusPx * 1.62, heightPx: radiusPx * 1.62,
        cornerRadiusPx: radiusPx * 0.46, borderThicknessPx: 2.0 * s, chamferCorners: true,
        primaryColor: [0.52, 0.12, 0.11, 0.98 * alpha], secondaryColor: [0.96, 0.42, 0.36, 0.92 * alpha],
    });
    GaugeComponents.appendText(buf, typeface, "SOS", cx, cy, 15.5 * s, [1.0, 0.99, 0.98, alpha], "center", 1.2, 0.035, 0.0, [0, 0, 0, 0], 0.96);
}

function encodeHazardTriangleComplication(buf, typeface, cx, cy, radiusPx, alpha)
{
    const s = radiusPx / 46.0;
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx, centerY: cy, widthPx: radiusPx * 2.0, heightPx: radiusPx * 2.0,
        cornerRadiusPx: radiusPx, borderThicknessPx: 5.0 * s, haloRadiusPx: 10.0 * s,
        primaryColor: [0.18, 0.05, 0.06, 0.96 * alpha], secondaryColor: [0.96, 0.18, 0.22, alpha],
    });
    const triWhite = [0.99, 0.99, 1.0, alpha];
    appendAngledStroke(buf, cx, cy - 17.0 * s, cx - 16.0 * s, cy + 13.0 * s, 3.4 * s, triWhite, 1.5 * s);
    appendAngledStroke(buf, cx, cy - 17.0 * s, cx + 16.0 * s, cy + 13.0 * s, 3.4 * s, triWhite, 1.5 * s);
    appendAngledStroke(buf, cx - 16.0 * s, cy + 13.0 * s, cx + 16.0 * s, cy + 13.0 * s, 3.4 * s, triWhite, 1.5 * s);
    GaugeComponents.appendText(buf, typeface, "!", cx, cy + 2.0 * s, 15.0 * s, [1.0, 0.68, 0.22, alpha], "center", 0.0, 0.04, 0.0, [0, 0, 0, 0], 1.0);
}

function appendBentoGlassCard(buf, cx, cy, widthPx, heightPx)
{
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx, centerY: cy, widthPx, heightPx,
        cornerRadiusPx: 22.0, borderThicknessPx: 1.3, gradientMode: 1.0,
        primaryColor: [0.068, 0.068, 0.095, 0.92], secondaryColor: [0.155, 0.160, 0.215, 0.88],
    });
}

export class DashboardWidgetOverlayEncoder
{
    constructor()
    {
        this.activePopups     = [];
        this.prevLowFuel      = false;
        this.prevHazard       = false;
        this.prevSlip         = false;
        this.pillBounds       = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
        this.lastWidthPx      = 1600;
        this.lastHeightPx     = 900;
        this.lastPopupCenterX = 800;
    }

    spawnPopup(kind, customHeadline = "", customDetail = "", lifetimeSec = 3.5)
    {
        const clampedLife = Math.max(1.0, Math.min(5.0, lifetimeSec));
        let defaultHead   = "FUEL LOW";
        let defaultSub    = "RESERVE 8% - 32 km RANGE - ROUTE READY";
        switch (kind)
        {
            case DashboardPopupKind.FuelLowWarning:
                defaultHead = "FUEL LOW";
                defaultSub  = "RESERVE 8% - 32 km RANGE - ROUTE READY";
                break;
            case DashboardPopupKind.CrewChatMessage:
                defaultHead = "CONVOY / CREW CHAT";
                defaultSub  = "LEAD CAR: SECTOR 2 CLEAR - APEX OPEN";
                break;
            case DashboardPopupKind.HazardProximityAlert:
                defaultHead = "HAZARD AHEAD";
                defaultSub  = "CLOSING ON OBSTACLE - CHECK LANE";
                break;
            case DashboardPopupKind.TirePressureWarning:
                defaultHead = "TIRE PRESSURE";
                defaultSub  = "REAR-RIGHT 24 PSI - LIMIT LATERAL G";
                break;
            case DashboardPopupKind.EmergencySosReady:
                defaultHead = "SOS TELEMATICS";
                defaultSub  = "E-CALL BEACON ARMED - 5G GPS LOCKED";
                break;
            case DashboardPopupKind.RangeForecastAdvisory:
            default:
                defaultHead = "ENERGY FORECAST";
                defaultSub  = "EFFICIENCY 71% - ACTIVE REGEN OPTIMAL";
                break;
        }

        for (const existing of this.activePopups)
        {
            if (existing.kind === kind)
            {
                existing.headline         = customHeadline || defaultHead;
                existing.detailLine       = customDetail || defaultSub;
                existing.totalDurationSec = clampedLife;
                existing.remainingSec     = clampedLife;
                existing.ageSec           = 0.0;
                return;
            }
        }
        if (this.activePopups.length >= 3)
        {
            this.activePopups.shift();
        }
        this.activePopups.push({
            kind,
            headline: customHeadline || defaultHead,
            detailLine: customDetail || defaultSub,
            totalDurationSec: clampedLife,
            remainingSec: clampedLife,
            ageSec: 0.0,
        });
    }

    dismissPopupAt(idx)
    {
        if (idx >= 0 && idx < this.activePopups.length)
        {
            this.activePopups.splice(idx, 1);
        }
    }

    advancePopupLifecycle(reading, config)
    {
        const dt       = Math.max(0.0, Math.min(0.25, reading.deltaSeconds || (1.0 / 60.0)));
        const lifetime = Math.max(1.0, Math.min(5.0, config.popupLifetimeSec || 3.5));

        // Count down & automatically DESTROY expired popups once remainingSec <= 0
        for (let i = this.activePopups.length - 1; i >= 0; i--)
        {
            const p = this.activePopups[i];
            p.ageSec       += dt;
            p.remainingSec -= dt;
            if (p.remainingSec <= 0.0)
            {
                this.activePopups.splice(i, 1);
            }
        }

        const lowFuelNow = (reading.fuelLevel01 <= 0.16);
        if (lowFuelNow && !this.prevLowFuel)
        {
            this.spawnPopup(DashboardPopupKind.FuelLowWarning, "", "", lifetime);
        }
        this.prevLowFuel = lowFuelNow;

        const ar = reading.arHud || {};
        const hazardNow = Boolean(ar.oncomingThreatActive || ar.animalCrossingActive);
        if (hazardNow && !this.prevHazard)
        {
            this.spawnPopup(
                DashboardPopupKind.HazardProximityAlert,
                ar.oncomingThreatActive ? "ONCOMING VEHICLE" : "ANIMAL CROSSING",
                ar.oncomingThreatActive ? "OPPOSING LANE THREAT - EVADE RIGHT" : "BIO-LIDAR TARGET ON ROADWAY AHEAD",
                lifetime);
        }
        this.prevHazard = hazardNow;

        const slipNow = Boolean(reading.escIntervening);
        if (slipNow && !this.prevSlip)
        {
            this.spawnPopup(DashboardPopupKind.TirePressureWarning, "TRACTION / TIRE LOAD", "ESC VECTORING STABILIZING REAR AXLE", lifetime);
        }
        this.prevSlip = slipNow;
    }

    encodeSurface(buf, typeface, reading, config)
    {
        buf.resetCycle();
        this.lastWidthPx  = buf.widthPx;
        this.lastHeightPx = buf.heightPx;
        this.pillBounds   = { minX: 0, minY: 0, maxX: 0, maxY: 0 };

        this.advancePopupLifecycle(reading, config);

        const layout = config.widgetLayout ?? WidgetLayoutMode.HybridDriverDock;
        if (layout === WidgetLayoutMode.Hidden)
        {
            return;
        }

        const w = this.lastWidthPx;
        const h = this.lastHeightPx;

        if (layout === WidgetLayoutMode.CircularComplications)
        {
            this.encodeCircularComplicationDock(buf, typeface, reading, false);
            this.encodeLayoutModePill(buf, typeface, layout, 0.5 * w, h - 148.0);
        }
        else if (layout === WidgetLayoutMode.BentoTelemetryCards)
        {
            this.encodeBentoTelemetryDeck(buf, typeface, reading, config, false);
            this.encodeLayoutModePill(buf, typeface, layout, w - 246.0, 684.0);
        }
        else if (layout === WidgetLayoutMode.HybridDriverDock)
        {
            this.encodeBentoTelemetryDeck(buf, typeface, reading, config, true);
            this.encodeCircularComplicationDock(buf, typeface, reading, true);
            this.encodeLayoutModePill(buf, typeface, layout, w - 246.0, 272.0);
        }
        else
        {
            this.encodeLayoutModePill(buf, typeface, layout, w - 138.0, 108.0);
        }

        this.encodeActivePopupStack(buf, typeface, reading, layout);
    }

    encodeActivePopupStack(buf, typeface, reading, layout)
    {
        if (this.activePopups.length === 0) return;

        const w = this.lastWidthPx;
        const rightBento = (layout === WidgetLayoutMode.BentoTelemetryCards) || (layout === WidgetLayoutMode.HybridDriverDock);
        const centerX = rightBento ? Math.max(270.0, Math.min(0.5 * w, w - 748.0)) : 0.5 * w;
        this.lastPopupCenterX = centerX;

        for (let idx = 0; idx < this.activePopups.length; idx++)
        {
            const p        = this.activePopups[idx];
            const totalSec = Math.max(0.5, p.totalDurationSec);
            const lifeFrac = Math.max(0.0, Math.min(1.0, p.remainingSec / totalSec));
            const enterT   = Math.max(0.0, Math.min(1.0, p.ageSec / 0.26));
            const exitT    = Math.max(0.0, Math.min(1.0, p.remainingSec / 0.28));
            const alpha    = (enterT * enterT * (3.0 - 2.0 * enterT)) * (exitT * exitT * (3.0 - 2.0 * exitT));
            const overshoot= 1.0 + 0.05 * Math.sin(enterT * kPi) * (1.0 - enterT * 0.5);
            const slideY   = (1.0 - enterT) * -28.0 + (1.0 - exitT) * -18.0;

            const cardW = 476.0 * overshoot;
            const cardH = 104.0 * overshoot;
            const cardY = 132.0 + idx * 116.0 + slideY;

            let accent = [1.00, 0.68, 0.20, alpha];
            if (p.kind === DashboardPopupKind.CrewChatMessage)
                accent = [0.18, 0.66, 1.00, alpha];
            else if (p.kind === DashboardPopupKind.HazardProximityAlert || p.kind === DashboardPopupKind.EmergencySosReady)
                accent = [0.98, 0.26, 0.28, alpha];
            else if (p.kind === DashboardPopupKind.RangeForecastAdvisory)
                accent = [0.68, 0.44, 1.00, alpha];

            GaugeComponents.appendRoundedPanel(buf, {
                centerX, centerY: cardY, widthPx: cardW, heightPx: cardH,
                cornerRadiusPx: 28.0, borderThicknessPx: 1.8, haloRadiusPx: 16.0, gradientMode: 1.0,
                primaryColor:   [0.062, 0.068, 0.096, 0.95 * alpha],
                secondaryColor: [accent[0], accent[1], accent[2], 0.78 * alpha],
            });

            const compCx = centerX - 0.5 * cardW + 56.0;
            switch (p.kind)
            {
                case DashboardPopupKind.FuelLowWarning:
                    encodeFuelLiquidComplication(buf, typeface, compCx, cardY, 37.0, 0.10, reading.elapsedSeconds, alpha);
                    break;
                case DashboardPopupKind.CrewChatMessage:
                    encodeV2xChatComplication(buf, typeface, compCx, cardY, 37.0, true, alpha);
                    break;
                case DashboardPopupKind.HazardProximityAlert:
                    encodeHazardTriangleComplication(buf, typeface, compCx, cardY, 37.0, alpha);
                    break;
                case DashboardPopupKind.TirePressureWarning:
                    encodeBoostPsiDotComplication(buf, typeface, compCx, cardY, 37.0, reading.turboBoostBar || 0.0, true, alpha);
                    break;
                case DashboardPopupKind.EmergencySosReady:
                    encodeSosOctagonComplication(buf, typeface, compCx, cardY, 36.0, alpha, true);
                    break;
                default:
                    encodeThermalTickComplication(buf, typeface, compCx, cardY, 37.0, reading.coolantCelsius || 90.0, alpha);
                    break;
            }

            GaugeComponents.appendCircularArc(buf, {
                centerX: compCx, centerY: cardY, innerRadiusPx: 39.5, outerRadiusPx: 42.5,
                startAngleRad: -90.0 * kDegToRad, sweepAngleRad: 360.0 * lifeFrac * kDegToRad,
                startColor: accent, endColor: [1.0, 0.98, 0.94, alpha],
            });

            const textLeftX = centerX - 0.5 * cardW + 114.0;
            GaugeComponents.appendText(buf, typeface, p.headline, textLeftX, cardY - 15.0, 17.5, [0.99, 0.99, 1.0, alpha], "left", 0.9, 0.035, 0.0, [0, 0, 0, 0], 0.94);
            GaugeComponents.appendText(buf, typeface, p.detailLine, textLeftX, cardY + 12.0, 12.0, [0.78, 0.84, 0.92, 0.94 * alpha], "left", 0.4, 0.0, 0.0, [0, 0, 0, 0], 0.90);
            GaugeComponents.appendText(buf, typeface, `${Math.max(0.0, p.remainingSec).toFixed(1)}s`, centerX + 0.5 * cardW - 22.0, cardY - 16.0, 12.0, accent, "right", 0.5, 0.025, 0.0, [0, 0, 0, 0], 0.90);

            const barMaxW = cardW - 138.0;
            const barCurW = Math.max(4.0, barMaxW * lifeFrac);
            appendAngledStroke(buf, textLeftX, cardY + 34.0, textLeftX + barMaxW, cardY + 34.0, 3.6, [0.18, 0.22, 0.30, 0.75 * alpha], 1.8);
            appendAngledStroke(buf, textLeftX, cardY + 34.0, textLeftX + barCurW, cardY + 34.0, 3.8, accent, 1.9, 4.0);
        }
    }

    encodeCircularComplicationDock(buf, typeface, reading, compactCornerMode)
    {
        const w = this.lastWidthPx;
        const h = this.lastHeightPx;
        const headingDeg = (reading.headingDegrees !== undefined) ? reading.headingDegrees : (149.0 + Math.sin(reading.elapsedSeconds * 0.3) * 18.0);

        if (compactCornerMode)
        {
            const baseY  = h - 92.0;
            const startX = w - 456.0;
            const stepX  = 106.0;
            const rad    = 44.0;

            encodeFuelLiquidComplication(buf, typeface, startX + 0 * stepX, baseY, rad, reading.fuelLevel01, reading.elapsedSeconds, 1.0);
            encodeRadarSweepComplication(buf, typeface, startX + 1 * stepX, baseY, rad, reading, 1.0);
            encodeThermalTickComplication(buf, typeface, startX + 2 * stepX, baseY, rad, reading.coolantCelsius || 89.0, 1.0);
            encodeV2xChatComplication(buf, typeface, startX + 3 * stepX, baseY, rad, false, 1.0);
            encodeSosOctagonComplication(buf, typeface, w - 62.0, 342.0, 33.0, 0.94, false);
            return;
        }

        const dockCy = h - 76.0;
        const stepX  = 114.0;
        const startX = 0.5 * w - 2.5 * stepX;
        const rad    = 47.0;

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 0.5 * w, centerY: dockCy, widthPx: 6.0 * stepX + 26.0, heightPx: 114.0,
            cornerRadiusPx: 57.0, borderThicknessPx: 1.4,
            primaryColor: [0.035, 0.038, 0.052, 0.80], secondaryColor: [0.16, 0.19, 0.26, 0.72],
        });

        encodeFuelLiquidComplication(buf, typeface, startX + 0 * stepX, dockCy, rad, reading.fuelLevel01, reading.elapsedSeconds, 1.0);
        encodeRadarSweepComplication(buf, typeface, startX + 1 * stepX, dockCy, rad, reading, 1.0);
        encodeThermalTickComplication(buf, typeface, startX + 2 * stepX, dockCy, rad, reading.coolantCelsius || 89.0, 1.0);
        encodeV2xChatComplication(buf, typeface, startX + 3 * stepX, dockCy, rad, false, 1.0);
        encodeCompassEtaComplication(buf, typeface, startX + 4 * stepX, dockCy, rad, headingDeg, 1.0);
        encodeBoostPsiDotComplication(buf, typeface, startX + 5 * stepX, dockCy, rad, reading.turboBoostBar || 0.0, Boolean(reading.escIntervening), 1.0);

        encodeSosOctagonComplication(buf, typeface, w - 74.0, 134.0, 38.0, 0.96, false);
    }

    encodeBentoTelemetryDeck(buf, typeface, reading, config, compactPairOnly)
    {
        const w       = this.lastWidthPx;
        const cardW   = 214.0;
        const cardH   = 148.0;
        const gap     = 14.0;
        const rightCx = w - 26.0 - 0.5 * cardW;
        const leftCx  = rightCx - cardW - gap;
        const row1Cy  = 156.0;
        const row2Cy  = row1Cy + cardH + gap;

        const headerWhite = [0.96, 0.97, 1.00, 0.96];
        const mutedGray   = [0.50, 0.52, 0.60, 0.88];

        // Card 1: FUEL FORECAST
        {
            appendBentoGlassCard(buf, leftCx, row1Cy, cardW, cardH);
            const lx = leftCx - 0.5 * cardW + 18.0;
            GaugeComponents.appendText(buf, typeface, "FUEL FORECAST", lx, row1Cy - 48.0, 11.5, headerWhite, "left", 0.7, 0.02, 0.0, [0, 0, 0, 0], 0.90);
            GaugeComponents.appendChevronSignal(buf, leftCx + 0.5 * cardW - 18.0, row1Cy - 48.0, 4.5, 1.2, 3.2, 0.0, 0.0, mutedGray);

            const coral = [0.95, 0.48, 0.32, 1.0];
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: lx + 7.0, centerY: row1Cy - 12.0, widthPx: 11.0, heightPx: 11.0,
                cornerRadiusPx: 5.5, haloRadiusPx: 6.0, primaryColor: coral, secondaryColor: coral,
            });
            const pct = Math.round(Math.max(0.0, Math.min(1.0, reading.fuelLevel01)) * 100.0);
            GaugeComponents.appendText(buf, typeface, `${pct}%`, lx + 24.0, row1Cy - 12.0, 25.0, headerWhite, "left", 0.6, 0.025, 0.0, [0, 0, 0, 0], 0.92);

            const graphY = row1Cy + 34.0;
            for (let tick = 0; tick < 5; tick++)
            {
                const tx = lx + 4.0 + tick * 42.0;
                appendAngledStroke(buf, tx, graphY - 16.0, tx, graphY + 18.0, 1.0, [0.24, 0.25, 0.32, 0.65], 0.4);
            }
            for (let dash = 0; dash < 4; dash++)
            {
                const dx0 = lx + 2.0 + dash * 21.0;
                appendAngledStroke(buf, dx0, graphY - 2.0 - dash * 0.8, dx0 + 12.0, graphY - 2.5 - dash * 0.8, 2.6, [0.66, 0.32, 0.28, 0.88], 1.3);
            }
            const nodeX = lx + 92.0;
            const nodeY = graphY - 5.0;
            GaugeComponents.appendQuadraticBezier(buf, nodeX + 7.0, nodeY + 1.0, nodeX + 52.0, nodeY + 6.0, leftCx + 0.5 * cardW - 14.0, graphY + 20.0, 2.8, coral, [0.96, 0.36, 0.46, 0.96]);
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: nodeX, centerY: nodeY, widthPx: 15.0, heightPx: 15.0,
                cornerRadiusPx: 7.5, borderThicknessPx: 3.2, haloRadiusPx: 7.0,
                primaryColor: [0.08, 0.07, 0.10, 1.0], secondaryColor: coral,
            });
        }

        // Card 2: TRACTION RISK
        {
            appendBentoGlassCard(buf, rightCx, row1Cy, cardW, cardH);
            const lx = rightCx - 0.5 * cardW + 18.0;
            GaugeComponents.appendText(buf, typeface, "TRACTION RISK", lx, row1Cy - 48.0, 11.5, headerWhite, "left", 0.7, 0.02, 0.0, [0, 0, 0, 0], 0.90);
            GaugeComponents.appendChevronSignal(buf, rightCx + 0.5 * cardW - 18.0, row1Cy - 48.0, 4.5, 1.2, 3.2, 0.0, 0.0, mutedGray);

            const gLoad    = Math.hypot(reading.lateralG || 0.0, reading.longitudinalG || 0.0);
            const riskTier = (reading.escIntervening || gLoad > 0.95) ? 3 : (gLoad > 0.55 ? 2 : 1);
            const tierStr  = riskTier === 3 ? "HIGH SLIP" : (riskTier === 2 ? "MODERATE" : "LOW");
            GaugeComponents.appendText(buf, typeface, tierStr, lx, row1Cy - 10.0, 21.5, headerWhite, "left", 0.8, 0.025, 0.0, [0, 0, 0, 0], 0.92);

            for (let seg = 0; seg < 3; seg++)
            {
                const segW = 54.0;
                const segH = 18.0 + seg * 4.0;
                const segX = lx + 0.5 * segW + seg * (segW + 7.5);
                const segY = row1Cy + 38.0 - seg * 2.0;
                const lit  = seg < riskTier;
                let actCol = [0.97, 0.68, 0.36, 1.0];
                if (seg === 1) actCol = [0.98, 0.50, 0.24, 1.0];
                if (seg === 2) actCol = [0.96, 0.28, 0.30, 1.0];
                GaugeComponents.appendRoundedPanel(buf, {
                    centerX: segX, centerY: segY, widthPx: segW, heightPx: segH,
                    cornerRadiusPx: 6.5, haloRadiusPx: lit ? 5.0 : 0.0, gradientMode: 2.0,
                    primaryColor:   lit ? actCol : [0.18, 0.19, 0.23, 0.90],
                    secondaryColor: lit ? [actCol[0], actCol[1] * 0.88, actCol[2] * 0.85, 1.0] : [0.18, 0.19, 0.23, 0.90],
                });
            }
        }

        if (compactPairOnly) return;

        // Card 3: BRAKE REACTION
        {
            appendBentoGlassCard(buf, leftCx, row2Cy, cardW, cardH);
            const lx = leftCx - 0.5 * cardW + 18.0;
            GaugeComponents.appendText(buf, typeface, "BRAKE REACTION", lx, row2Cy - 48.0, 11.5, headerWhite, "left", 0.7, 0.02, 0.0, [0, 0, 0, 0], 0.90);

            const lavCol = [0.66, 0.58, 0.98, 1.0];
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: lx + 8.0, centerY: row2Cy - 12.0, widthPx: 16.0, heightPx: 16.0,
                cornerRadiusPx: 8.0, borderThicknessPx: 2.2, primaryColor: [0.12, 0.10, 0.20, 1.0], secondaryColor: lavCol,
            });
            appendAngledStroke(buf, lx + 8.0, row2Cy - 12.0, lx + 13.0, row2Cy - 8.0, 2.0, lavCol, 0.8);

            const reactionMs = 195 + Math.round(Math.max(0.0, Math.min(1.0, reading.speedKph / 240.0)) * 58.0);
            GaugeComponents.appendText(buf, typeface, String(reactionMs), lx + 24.0, row2Cy - 12.0, 24.0, headerWhite, "left", 0.6, 0.025, 0.0, [0, 0, 0, 0], 0.92);
            GaugeComponents.appendText(buf, typeface, "ms", lx + 84.0, row2Cy - 8.0, 13.0, [0.78, 0.80, 0.88, 0.92], "left", 0.4, 0.0, 0.0, [0, 0, 0, 0], 0.90);

            const barY = row2Cy + 28.0;
            appendAngledStroke(buf, lx, barY, lx + 178.0, barY, 13.0, [0.18, 0.18, 0.23, 0.92], 6.5);
            for (let hIdx = 0; hIdx < 7; hIdx++)
            {
                const hx = lx + 96.0 + hIdx * 11.0;
                appendAngledStroke(buf, hx - 3.0, barY + 5.0, hx + 3.0, barY - 5.0, 1.4, [0.48, 0.40, 0.78, 0.65], 0.5);
            }
            const thumbX = lx + Math.max(0.1, Math.min(0.92, (reactionMs - 100.0) / 180.0)) * 178.0;
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: thumbX, centerY: barY, widthPx: 13.0, heightPx: 13.0,
                cornerRadiusPx: 6.5, borderThicknessPx: 3.0, haloRadiusPx: 6.0,
                primaryColor: [0.14, 0.10, 0.24, 1.0], secondaryColor: [0.84, 0.76, 1.0, 1.0],
            });
            GaugeComponents.appendText(buf, typeface, "100", lx, barY + 20.0, 9.5, mutedGray, "left");
            GaugeComponents.appendText(buf, typeface, "200", lx + 96.0, barY + 20.0, 9.5, mutedGray, "left");
        }

        // Card 4: REGEN RECOVERY
        {
            appendBentoGlassCard(buf, rightCx, row2Cy, cardW, cardH);
            const lx = rightCx - 0.5 * cardW + 18.0;
            GaugeComponents.appendText(buf, typeface, "REGEN RECOVERY", lx, row2Cy - 48.0, 11.5, headerWhite, "left", 0.7, 0.02, 0.0, [0, 0, 0, 0], 0.90);

            const mintCyan = [0.24, 0.88, 0.78, 1.0];
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: lx + 8.0, centerY: row2Cy - 12.0, widthPx: 14.0, heightPx: 14.0,
                rotationRad: 0.25 * kPi, cornerRadiusPx: 3.5, borderThicknessPx: 2.2,
                primaryColor: [0.06, 0.18, 0.20, 1.0], secondaryColor: mintCyan,
            });

            const recovPct = Math.max(0, Math.min(99, Math.round(61.0 + (reading.brake01 || 0.0) * 32.0 + (reading.throttle01 || 0.0) * 12.0)));
            GaugeComponents.appendText(buf, typeface, `${recovPct}%`, lx + 24.0, row2Cy - 12.0, 25.0, headerWhite, "left", 0.6, 0.025, 0.0, [0, 0, 0, 0], 0.92);

            const barY  = row2Cy + 28.0;
            const fillW = Math.max(20.0, 178.0 * (recovPct / 100.0));
            appendAngledStroke(buf, lx, barY, lx + 178.0, barY, 13.0, [0.16, 0.18, 0.22, 0.92], 6.5);
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: lx + 0.5 * fillW, centerY: barY, widthPx: fillW, heightPx: 13.0,
                cornerRadiusPx: 6.5, gradientMode: 2.0,
                primaryColor: [0.16, 0.68, 0.98, 1.0], secondaryColor: [0.30, 0.92, 0.68, 1.0],
            });
            GaugeComponents.appendText(buf, typeface, "0", lx, barY + 20.0, 9.5, mutedGray, "left");
            GaugeComponents.appendText(buf, typeface, "50", lx + 88.0, barY + 20.0, 9.5, mutedGray, "left");
        }

        // Card 5: POWERTRAIN STATE + Lightning Bolt
        {
            const wideW  = cardW * 2.0 + gap;
            const wideH  = 142.0;
            const wideCx = 0.5 * (leftCx + rightCx);
            const wideCy = row2Cy + 0.5 * cardH + gap + 0.5 * wideH;

            appendBentoGlassCard(buf, wideCx, wideCy, wideW, wideH);
            const lx = wideCx - 0.5 * wideW + 20.0;
            GaugeComponents.appendText(buf, typeface, "POWERTRAIN STATE", lx, wideCy - 42.0, 11.8, headerWhite, "left", 0.8, 0.02, 0.0, [0, 0, 0, 0], 0.92);

            const modeDescs = ["COMFORT - SMOOTH TOUR", "SPORT - TWIN-TURBO ARMED", "TRACK - MAX ATTACK", "DRIFT - REAR BIAS"];
            GaugeComponents.appendText(buf, typeface, modeDescs[config.driveProfile] || modeDescs[1], lx, wideCy + 10.0, 18.0, headerWhite, "left", 0.7, 0.025, 0.0, [0, 0, 0, 0], 0.90);
            GaugeComponents.appendText(buf, typeface, "ALL 4 GPU SURFACES SYNCHRONIZED", lx, wideCy + 35.0, 10.5, mutedGray, "left", 0.6, 0.0, 0.0, [0, 0, 0, 0], 0.90);

            const boltCx = wideCx + 0.5 * wideW - 56.0;
            const boltCy = wideCy + 6.0;
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: boltCx, centerY: boltCy + 12.0, widthPx: 110.0, heightPx: 110.0,
                cornerRadiusPx: 55.0, gradientMode: 3.0,
                primaryColor: [0.96, 0.58, 0.12, 0.28], secondaryColor: [0.08, 0.06, 0.04, 0.0],
            });
            const boltGold = [1.00, 0.68, 0.16, 1.0];
            appendAngledStroke(buf, boltCx + 10.0, boltCy - 36.0, boltCx - 16.0, boltCy + 2.0, 13.0, [0.42, 0.30, 0.18, 0.92], 4.0);
            appendAngledStroke(buf, boltCx - 18.0, boltCy + 2.0, boltCx + 18.0, boltCy + 2.0, 13.0, boltGold, 5.0, 6.0);
            appendAngledStroke(buf, boltCx + 14.0, boltCy + 2.0, boltCx - 6.0, boltCy + 42.0, 12.0, boltGold, 4.0, 6.0);
        }
    }

    encodeLayoutModePill(buf, typeface, layout, cx, cy)
    {
        const pillW = 204.0;
        const pillH = 38.0;
        this.pillBounds = { minX: cx - 0.5 * pillW, minY: cy - 0.5 * pillH, maxX: cx + 0.5 * pillW, maxY: cy + 0.5 * pillH };

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: cx, centerY: cy, widthPx: pillW, heightPx: pillH,
            cornerRadiusPx: 19.0, borderThicknessPx: 1.6, haloRadiusPx: 10.0, gradientMode: 1.0,
            primaryColor: [0.32, 0.20, 0.68, 0.88], secondaryColor: [0.68, 0.48, 1.00, 0.95],
        });

        const labels = ["UI: COMPLICATIONS", "UI: BENTO CARDS", "UI: HYBRID DOCK", "UI: POPUPS ONLY", "UI: HIDDEN"];
        GaugeComponents.appendText(buf, typeface, labels[layout] || labels[2], cx, cy, 11.5, [0.99, 0.98, 1.0, 0.98], "center", 0.8, 0.025, 0.0, [0, 0, 0, 0], 0.92);
    }

    evaluateScreenTouch(normU, normV)
    {
        const px = Math.max(0.0, Math.min(1.0, normU)) * this.lastWidthPx;
        const py = Math.max(0.0, Math.min(1.0, normV)) * this.lastHeightPx;
        const pb = this.pillBounds;

        if (px >= pb.minX && px <= pb.maxX && py >= pb.minY && py <= pb.maxY)
        {
            return { hitLayoutSwitcher: true, dismissedPopupIdx: -1 };
        }
        for (let idx = 0; idx < this.activePopups.length; idx++)
        {
            const cardY = 132.0 + idx * 116.0;
            if (Math.abs(px - this.lastPopupCenterX) <= 240.0 && Math.abs(py - cardY) <= 54.0)
            {
                return { hitLayoutSwitcher: false, dismissedPopupIdx: idx };
            }
        }
        return { hitLayoutSwitcher: false, dismissedPopupIdx: -1 };
    }
}
