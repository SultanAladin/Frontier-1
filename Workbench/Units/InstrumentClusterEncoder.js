/*============================================================================================================================================
                                                INSTRUMENTCLUSTERENCODER.JS
============================================================================================================================================*/
// 🧩 Modular GPU primitive encoder for Surface 2: Animated Digital Instrument Cluster (1280x480) with 5 switchable themes

import { GaugeComponents, PeakHoldTracker, SpringDamperSolver, resolveProfileAccent } from "../Runtime/ModularGaugeComponents.js";

const kPi = Math.PI;
const kDegToRad = Math.PI / 180.0;

function evaluateThermalColor(tempC)
{
    if (tempC < 65.0) return [0.26, 0.74, 0.98, 0.95];
    if (tempC < 95.0) return [0.24, 0.86, 0.54, 0.95];
    if (tempC < 110.0) return [0.98, 0.72, 0.20, 0.96];
    return [0.98, 0.28, 0.28, 0.98];
}

function appendStraightBar(buf, x0, y0, x1, y1, thicknessPx, color, cornerRadiusPx = 1.0, haloRadiusPx = 0.0)
{
    const dx  = x1 - x0;
    const dy  = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 0.25) return;
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: 0.5 * (x0 + x1),
        centerY: 0.5 * (y0 + y1),
        widthPx: len,
        heightPx: thicknessPx,
        cornerRadiusPx,
        rotationRad: Math.atan2(dy, dx),
        haloRadiusPx,
        primaryColor: color,
        secondaryColor: color,
    });
}

function appendFuelDispenserIcon(buf, cx, cy, scale, iconCol, cutoutCol, includeLeftArrow)
{
    if (includeLeftArrow)
    {
        GaugeComponents.appendChevronSignal(
            buf, cx - 15.5 * scale, cy + 1.0 * scale,
            4.2 * scale, 1.5 * scale, 2.8 * scale, kPi, 0.0, iconCol);
    }
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx, centerY: cy,
        widthPx: 15.0 * scale, heightPx: 22.0 * scale,
        cornerRadiusPx: 2.4 * scale,
        primaryColor: iconCol, secondaryColor: iconCol,
    });
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx, centerY: cy - 5.2 * scale,
        widthPx: 10.2 * scale, heightPx: 6.6 * scale,
        cornerRadiusPx: 1.2 * scale,
        primaryColor: cutoutCol, secondaryColor: cutoutCol,
    });
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx, centerY: cy + 11.6 * scale,
        widthPx: 19.0 * scale, heightPx: 2.6 * scale,
        cornerRadiusPx: 1.0 * scale,
        primaryColor: iconCol, secondaryColor: iconCol,
    });
    GaugeComponents.appendQuadraticBezier(
        buf,
        cx + 7.2 * scale, cy - 1.5 * scale,
        cx + 14.5 * scale, cy + 8.5 * scale,
        cx + 12.2 * scale, cy - 6.5 * scale,
        1.15 * scale, iconCol, iconCol);
    appendStraightBar(
        buf,
        cx + 12.2 * scale, cy - 6.5 * scale,
        cx + 9.2 * scale, cy - 10.2 * scale,
        2.1 * scale, iconCol, 0.8 * scale);
}

function appendCoolantThermometerIcon(buf, cx, cy, scale, iconCol)
{
    appendStraightBar(buf, cx, cy - 11.5 * scale, cx, cy + 2.5 * scale, 2.6 * scale, iconCol, 1.2 * scale);
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx, centerY: cy + 3.2 * scale,
        widthPx: 6.4 * scale, heightPx: 6.4 * scale,
        cornerRadiusPx: 3.2 * scale,
        primaryColor: iconCol, secondaryColor: iconCol,
    });
    for (let i = 0; i < 3; i++)
    {
        const ty = cy - (9.5 - i * 3.8) * scale;
        appendStraightBar(buf, cx + 1.2 * scale, ty, cx + 5.8 * scale, ty, 1.6 * scale, iconCol, 0.6 * scale);
    }
    for (let row = 0; row < 2; row++)
    {
        const wy = cy + (7.8 + row * 4.2) * scale;
        GaugeComponents.appendQuadraticBezier(buf, cx - 11.5 * scale, wy, cx - 5.8 * scale, wy - 2.4 * scale, cx, wy, 1.05 * scale, iconCol, iconCol);
        GaugeComponents.appendQuadraticBezier(buf, cx, wy, cx + 5.8 * scale, wy + 2.4 * scale, cx + 11.5 * scale, wy, 1.05 * scale, iconCol, iconCol);
    }
}

function convertToChiseledText(str)
{
    let out = "";
    for (let i = 0; i < str.length; i++)
    {
        const ch = str[i];
        const code = ch.charCodeAt(0);
        if (code >= 48 && code <= 57) out += String.fromCharCode(16 + (code - 48));
        else if (ch === "R") out += String.fromCharCode(26);
        else if (ch === "N") out += String.fromCharCode(27);
        else out += ch;
    }
    return out;
}

function appendGiantOctagonalGear(buf, activeGear, cx, cy, hw, hh, strokePx, color)
{
    const ht  = 0.5 * strokePx;
    const bev = strokePx * 1.15;
    const L   = cx - hw + ht;
    const R   = cx + hw - ht;
    const T   = cy - hh + ht;
    const B   = cy + hh - ht;
    const M   = cy - 4.0;
    const seg = (x0, y0, x1, y1) => {
        const dx  = x1 - x0;
        const dy  = y1 - y0;
        const len = Math.hypot(dx, dy);
        if (len < 0.25) return;
        const ux  = dx / len;
        const uy  = dy / len;
        const ext = strokePx * 0.36;
        appendStraightBar(buf, x0 - ux * ext, y0 - uy * ext, x1 + ux * ext, y1 + uy * ext, strokePx, color, 2.2, 0.0);
    };

    if (activeGear < 0)
    {
        seg(L, B, L, T); seg(L, T, R - bev, T); seg(R - bev, T, R, T + bev);
        seg(R, T + bev, R, M - bev * 0.65); seg(R, M - bev * 0.65, R - bev, M);
        seg(R - bev, M, L, M); seg(cx + 4.0, M, R, B);
        return;
    }
    if (activeGear === 0)
    {
        seg(L, B, L, T); seg(L, T, R, B); seg(R, B, R, T);
        return;
    }

    switch (Math.max(1, Math.min(8, Math.round(activeGear))))
    {
        case 1:
            seg(cx - hw * 0.38, T + 2.0, cx + 8.0, T);
            seg(cx + 8.0, T, cx + 8.0, B);
            seg(L + 8.0, B, R - 4.0, B);
            break;
        case 2:
            seg(L, T + bev, L + bev, T); seg(L + bev, T, R - bev, T); seg(R - bev, T, R, T + bev);
            seg(R, T + bev, R, M - 4.0); seg(R, M - 4.0, L, B - bev * 0.65);
            seg(L, B - bev * 0.65, L, B); seg(L, B, R, B);
            break;
        case 3:
            seg(L, T + bev, L + bev, T); seg(L + bev, T, R - bev, T); seg(R - bev, T, R, T + bev);
            seg(R, T + bev, R, M - bev * 0.6); seg(R, M - bev * 0.6, R - bev * 0.8, M);
            seg(cx - 14.0, M, R - bev * 0.8, M); seg(R - bev * 0.8, M, R, M + bev * 0.6);
            seg(R, M + bev * 0.6, R, B - bev); seg(R, B - bev, R - bev, B);
            seg(R - bev, B, L + bev, B); seg(L + bev, B, L, B - bev);
            break;
        case 4:
            seg(R - 14.0, B, R - 14.0, T);
            seg(R - 14.0, T, L, M + 22.0);
            seg(L, M + 22.0, R + 6.0, M + 22.0);
            break;
        case 5:
            seg(R - 2.0, T, L, T); seg(L, T, L, M); seg(L, M, R - bev, M);
            seg(R - bev, M, R, M + bev); seg(R, M + bev, R, B - bev);
            seg(R, B - bev, R - bev, B); seg(R - bev, B, L + bev, B);
            seg(L + bev, B, L, B - bev * 0.85);
            break;
        case 6:
            seg(R - 6.0, T + bev * 0.8, R - bev, T); seg(R - bev, T, L + bev, T);
            seg(L + bev, T, L, T + bev); seg(L, T + bev, L, B - bev);
            seg(L, B - bev, L + bev, B); seg(L + bev, B, R - bev, B);
            seg(R - bev, B, R, B - bev); seg(R, B - bev, R, M + bev);
            seg(R, M + bev, R - bev, M); seg(R - bev, M, L, M);
            break;
        case 7:
            seg(L, T + 14.0, L, T); seg(L, T, R, T); seg(R, T, cx - 10.0, B);
            break;
        default:
            seg(L + bev, T, R - bev, T); seg(R - bev, T, R, T + bev);
            seg(R, T + bev, R, M - bev * 0.6); seg(R, M - bev * 0.6, R - bev, M);
            seg(R - bev, M, L + bev, M); seg(L + bev, M, L, M - bev * 0.6);
            seg(L, M - bev * 0.6, L, T + bev); seg(L, T + bev, L + bev, T);
            seg(R - bev, M, R, M + bev * 0.6); seg(R, M + bev * 0.6, R, B - bev);
            seg(R, B - bev, R - bev, B); seg(R - bev, B, L + bev, B);
            seg(L + bev, B, L, B - bev); seg(L, B - bev, L, M + bev * 0.6);
            seg(L, M + bev * 0.6, L + bev, M);
            break;
    }
}

function evaluateHockeyRibbonRails(uRaw)
{
    const u = Math.max(0.0, Math.min(7.0, uRaw));
    if (u <= 2.5)
    {
        const t = u / 2.5;
        return {
            tx: 62.0  + (227.0 - 62.0)  * t,
            ty: 382.0 + (172.0 - 382.0) * t,
            bx: 88.0  + (278.0 - 88.0)  * t,
            by: 404.0 + (224.0 - 404.0) * t,
        };
    }
    if (u <= 4.0)
    {
        const t  = (u - 2.5) / 1.5;
        const om = 1.0 - t;
        return {
            tx: om * om * 227.0 + 2.0 * om * t * 325.0 + t * t * 434.0,
            ty: om * om * 172.0 + 2.0 * om * t * 48.0  + t * t * 48.0,
            bx: om * om * 278.0 + 2.0 * om * t * 350.0 + t * t * 434.0,
            by: om * om * 224.0 + 2.0 * om * t * 156.0 + t * t * 156.0,
        };
    }
    const dx = (u - 4.0) * 204.0;
    return { tx: 434.0 + dx, ty: 48.0, bx: 434.0 + dx, by: 156.0 };
}

export class InstrumentClusterEncoder
{
    static WidthPx  = 1280;
    static HeightPx = 480;

    constructor()
    {
        this.rpmSpring   = new SpringDamperSolver(25.0, 0.76, 850.0);
        this.speedSpring = new SpringDamperSolver(18.0, 0.86, 0.0);
        this.boostSpring = new SpringDamperSolver(19.0, 0.80, 0.0);
        this.gLatSpring  = new SpringDamperSolver(16.0, 0.78, 0.0);
        this.gLonSpring  = new SpringDamperSolver(16.0, 0.78, 0.0);
        this.rpmPeak     = new PeakHoldTracker(1.30, 1100.0);
        this.gPeak       = new PeakHoldTracker(2.40, 0.35);
    }

    encodeSurface(buf, typeface, reading, config)
    {
        buf.resetCycle();
        const dt       = reading.deltaSeconds;
        const sRpm     = Math.max(0.0, this.rpmSpring.advance(reading.engineRpm, dt));
        const sSpd     = Math.max(0.0, this.speedSpring.advance(reading.speedKph, dt));
        const sBoost   = this.boostSpring.advance(reading.turboBoostBar, dt);
        const sGLat    = this.gLatSpring.advance(reading.lateralG, dt);
        const sGLon    = this.gLonSpring.advance(reading.longitudinalG, dt);
        const pRpm     = this.rpmPeak.advance(sRpm, dt);
        const pGComb   = this.gPeak.advance(Math.hypot(sGLat, sGLon), dt);
        const shiftCue = sRpm >= reading.redlineRpm * 0.95;

        if (config.clusterTheme === 3)
        {
            this.encodeSportChronoGForce(buf, typeface, reading, config, sRpm, sSpd, sGLat, sGLon, pGComb);
            return;
        }
        if (config.clusterTheme === 4)
        {
            this.encodeApexHockeyRibbon(buf, typeface, reading, config, sRpm, sSpd, shiftCue);
            return;
        }
        if (config.clusterTheme === 5)
        {
            this.encodeLuxuryFiligreeMedallion(buf, typeface, sRpm, sSpd);
            return;
        }
        if (config.clusterTheme === 6)
        {
            this.encodeCobaltDualDialShowcase(buf, typeface, reading, sRpm, sSpd);
            return;
        }

        // Deep OLED Glass Backdrop
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 640.0, centerY: 240.0, widthPx: 1276.0, heightPx: 476.0,
            cornerRadiusPx: 26.0, borderThicknessPx: 2.0, gradientMode: 1.0,
            primaryColor: [0.035, 0.040, 0.050, 0.99], secondaryColor: [0.065, 0.072, 0.088, 0.99],
        });

        const accent = resolveProfileAccent(config.driveProfile);

        // Top Header Bar
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 640.0, centerY: 26.0, widthPx: 1200.0, heightPx: 34.0,
            cornerRadiusPx: 14.0, borderThicknessPx: 1.0,
            primaryColor: [0.07, 0.08, 0.10, 0.92], secondaryColor: [0.18, 0.21, 0.26, 0.85],
        });
        const modeLabels = ["COMFORT", "SPORT", "TRACK", "DRIFT"];
        GaugeComponents.appendText(buf, typeface, modeLabels[config.driveProfile] || "SPORT", 84.0, 26.0, 15.0, accent, "left", 1.2, 0.03);
        GaugeComponents.appendText(buf, typeface, config.stabilityControlEnabled ? "ESC ON" : "ESC OFF", 240.0, 26.0, 13.0,
            config.stabilityControlEnabled ? [0.68, 0.74, 0.82, 0.90] : [0.98, 0.68, 0.20, 0.98], "left", 1.0);
        GaugeComponents.appendText(buf, typeface, config.tractionControlEnabled ? "TCS SPORT" : "TCS OFF", 356.0, 26.0, 13.0,
            config.tractionControlEnabled ? [0.68, 0.74, 0.82, 0.90] : [0.98, 0.40, 0.30, 0.98], "left", 1.0);

        if (reading.leftSignalActive || (shiftCue && Math.sin(reading.elapsedSeconds * 28.0) > 0.0))
            GaugeComponents.appendChevronSignal(buf, 522.0, 26.0, 9.0, 2.5, 5.5, Math.PI, 6.0, [0.24, 0.94, 0.56, 1.0]);
        if (reading.rightSignalActive || (shiftCue && Math.sin(reading.elapsedSeconds * 28.0) > 0.0))
            GaugeComponents.appendChevronSignal(buf, 804.0, 26.0, 9.0, 2.5, 5.5, 0.0, 6.0, [0.24, 0.94, 0.56, 1.0]);

        {
            const hudOn   = config.windshieldHudEnabled !== false;
            const laneOn  = reading.augmentedHud?.roadCarpetEnabled !== false;
            const absOn   = Boolean(reading.absIntervening);
            const escWarn = Boolean(reading.escIntervening) || config.stabilityControlEnabled === false;
            const hotCool = (reading.coolantTempCelsius ?? 89.0) > 104.0;
            const lBlue   = hudOn   ? [0.22, 0.66, 1.00, 1.0] : [0.24, 0.30, 0.38, 0.55];
            const lGreen  = laneOn  ? [0.18, 0.90, 0.36, 1.0] : [0.24, 0.30, 0.38, 0.55];
            const lAbs    = absOn   ? [1.00, 0.66, 0.12, 1.0] : [0.38, 0.34, 0.26, 0.58];
            const lEsc    = escWarn ? [1.00, 0.64, 0.12, 1.0] : [0.38, 0.34, 0.26, 0.58];
            const lHot    = hotCool ? [0.98, 0.24, 0.20, 1.0] : [0.36, 0.26, 0.28, 0.55];
            GaugeComponents.appendComplicationGlyph(buf, 28, 566.0, 26.0, 28.0, 28.0, lBlue,  lBlue,  0.0, hudOn   ? 0.78 : 0.15, 14.0, 0.0);
            GaugeComponents.appendComplicationGlyph(buf, 28, 606.0, 26.0, 28.0, 28.0, lGreen, lGreen, 0.0, laneOn  ? 0.82 : 0.15, 22.0, 0.0);
            GaugeComponents.appendComplicationGlyph(buf, 28, 646.0, 26.0, 28.0, 28.0, lGreen, lGreen, 0.0, sSpd > 40.0 ? 0.78 : 0.20, 24.0, 0.0);
            GaugeComponents.appendComplicationGlyph(buf, 28, 686.0, 26.0, 28.0, 28.0, lAbs,   lAbs,   0.0, absOn   ? 0.95 : 0.20,  0.0, 2.0);
            GaugeComponents.appendComplicationGlyph(buf, 28, 726.0, 26.0, 28.0, 28.0, lEsc,   lEsc,   0.0, escWarn ? 0.92 : 0.20, 11.0, 1.0);
            GaugeComponents.appendComplicationGlyph(buf, 28, 766.0, 26.0, 28.0, 28.0, lHot,   lHot,   0.0, hotCool ? 0.95 : 0.20,  6.0, 0.0);
        }

        GaugeComponents.appendText(
            buf, typeface, `RANGE ${Math.round(reading.estimatedRangeKm)} KM   |   ODO ${reading.odometerKm.toFixed(1)} KM`,
            1198.0, 26.0, 13.0, [0.76, 0.80, 0.86, 0.92], "right", 0.9);

        // Theme Content
        if (config.clusterTheme === 0)
            this.encodeChronoDualDial(buf, typeface, reading, config, sRpm, pRpm, sSpd, sBoost, sGLat, sGLon, shiftCue);
        else if (config.clusterTheme === 1)
            this.encodeHorizontalRibbonTach(buf, typeface, reading, config, sRpm, pRpm, sSpd, sBoost, shiftCue);
        else
            this.encodeMinimalistHalo(buf, typeface, reading, config, sRpm, sSpd, sBoost, shiftCue);

        // Footer
        GaugeComponents.appendText(
            buf, typeface, `WATER ${Math.round(reading.coolantCelsius)}C   OIL ${Math.round(reading.oilCelsius)}C`,
            84.0, 454.0, 13.0, [0.70, 0.75, 0.82, 0.92], "left", 0.8);
        GaugeComponents.appendText(buf, typeface, "FUEL", 1028.0, 454.0, 12.5, [0.70, 0.75, 0.82, 0.92], "right", 0.8);
        GaugeComponents.appendSegmentedMeter(buf, 1122.0, 454.0, 156.0, 10.0, 12, reading.fuelLevel01, 3.0, 2.5, false, [0.22, 0.82, 0.94, 0.95], accent);
    }

    encodeChronoDualDial(buf, typeface, reading, config, sRpm, pRpm, sSpd, sBoost, sGLat, sGLon, shiftCue)
    {
        const accent   = resolveProfileAccent(config.driveProfile);
        const tachX    = 640.0, tachY = 258.0;
        const startAng = 135.0 * (Math.PI / 180.0);
        const fullSwp  = 270.0 * (Math.PI / 180.0);
        const maxRpm   = Math.max(1000.0, reading.maximumRpm);
        const rpmFrac  = Math.max(0.0, Math.min(1.0, sRpm / maxRpm));
        const peakFrac = Math.max(0.0, Math.min(1.0, pRpm / maxRpm));
        const redFrac  = Math.max(0.0, Math.min(0.98, reading.redlineRpm / maxRpm));

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: tachX, centerY: tachY, widthPx: 384.0, heightPx: 384.0,
            cornerRadiusPx: 192.0, borderThicknessPx: 2.0, gradientMode: 3.0,
            primaryColor: [0.055, 0.062, 0.078, 0.96], secondaryColor: [0.025, 0.028, 0.035, 0.98],
        });
        GaugeComponents.appendCircularArc(buf, {
            centerX: tachX, centerY: tachY, innerRadiusPx: 168.0, outerRadiusPx: 184.0,
            startAngleRad: startAng, sweepAngleRad: fullSwp,
            startColor: [0.12, 0.15, 0.20, 0.88], endColor: [0.16, 0.18, 0.24, 0.88],
        });
        GaugeComponents.appendCircularArc(buf, {
            centerX: tachX, centerY: tachY, innerRadiusPx: 168.0, outerRadiusPx: 184.0,
            startAngleRad: startAng + fullSwp * redFrac, sweepAngleRad: fullSwp * (1.0 - redFrac),
            haloRadiusPx: 5.0, startColor: [0.86, 0.20, 0.22, 0.72], endColor: [1.0, 0.24, 0.24, 0.96],
        });
        if (rpmFrac > 0.005)
        {
            const hi = rpmFrac >= redFrac ? [1.0, 0.26, 0.24, 1.0] : accent;
            GaugeComponents.appendCircularArc(buf, {
                centerX: tachX, centerY: tachY, innerRadiusPx: 167.0, outerRadiusPx: 185.0,
                startAngleRad: startAng, sweepAngleRad: fullSwp * rpmFrac,
                haloRadiusPx: 10.0, startColor: [0.18, 0.76, 0.98, 0.98], endColor: hi,
            });
        }
        if (peakFrac > 0.02)
        {
            GaugeComponents.appendCircularArc(buf, {
                centerX: tachX, centerY: tachY, innerRadiusPx: 164.0, outerRadiusPx: 188.0,
                startAngleRad: startAng + fullSwp * peakFrac - 0.012, sweepAngleRad: 0.024,
                haloRadiusPx: 6.0, startColor: [1.0, 0.84, 0.28, 1.0], endColor: [1.0, 0.84, 0.28, 1.0],
            });
        }

        GaugeComponents.appendPolarTickRing(buf, {
            centerX: tachX, centerY: tachY, majorInnerRadiusPx: 148.0, outerRadiusPx: 165.0,
            tickHalfWidthPx: 1.4, startAngleRad: startAng, sweepAngleRad: fullSwp,
            totalTickCount: 46, majorTickStride: 5, redlineStartFrac: redFrac,
        });

        for (let k = 0; k <= 8; k++)
        {
            const f   = k / 8.5;
            const ang = startAng + fullSwp * f;
            const col = k >= 8 ? [1.0, 0.34, 0.32, 1.0] : [0.88, 0.92, 0.96, 0.96];
            GaugeComponents.appendText(buf, typeface, String(k), tachX + Math.cos(ang) * 129.0, tachY + Math.sin(ang) * 129.0, 18.0, col, "center", 0.0, 0.03);
        }

        const needleAng = startAng + fullSwp * rpmFrac;
        const trailRad  = Math.max(-0.42, Math.min(0.42, this.rpmSpring.vel / maxRpm * 0.22));
        GaugeComponents.appendTaperedNeedle(buf, {
            centerX: tachX, centerY: tachY, innerStartRadiusPx: 44.0, tipRadiusPx: 176.0,
            rootHalfWidthPx: 4.5, tipHalfWidthPx: 1.1, angleRad: needleAng, trailSweepRad: trailRad,
            bossRadiusPx: 0.0, needleColor: [1.0, 0.34, 0.26, 1.0], trailColor: [accent[0], accent[1], accent[2], 0.32],
        });

        const gearText = reading.activeGear < 0 ? "R" : (reading.activeGear === 0 ? "N" : String(Math.min(99, reading.activeGear)));
        GaugeComponents.appendText(buf, typeface, gearText, tachX, tachY - 26.0, 56.0, shiftCue ? [1.0, 0.32, 0.28, 1.0] : accent, "center", 0.0, 0.06, 0.55, accent);
        GaugeComponents.appendRollingSpeed(buf, typeface, sSpd, tachX, tachY + 46.0, 44.0, [0.96, 0.98, 1.0, 1.0], 0.25, accent);
        GaugeComponents.appendText(buf, typeface, "KM/H  x1000 RPM", tachX, tachY + 84.0, 12.0, [0.64, 0.70, 0.78, 0.92], "center", 1.1);

        // Left Pod: Turbo Boost & Output
        const leftX = 236.0;
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: leftX, centerY: tachY, widthPx: 310.0, heightPx: 304.0,
            cornerRadiusPx: 22.0, borderThicknessPx: 1.5,
            primaryColor: [0.06, 0.07, 0.09, 0.90], secondaryColor: [0.16, 0.19, 0.24, 0.85],
        });
        GaugeComponents.appendText(buf, typeface, "TURBO BOOST & OUTPUT", leftX, tachY - 122.0, 13.0, [0.68, 0.74, 0.82, 0.92], "center", 1.1);

        const boostNorm = Math.max(0.0, Math.min(1.0, (sBoost + 0.5) / 2.3));
        GaugeComponents.appendCircularArc(buf, {
            centerX: leftX, centerY: tachY - 10.0, innerRadiusPx: 82.0, outerRadiusPx: 96.0,
            startAngleRad: 140.0 * Math.PI / 180.0, sweepAngleRad: 260.0 * Math.PI / 180.0,
            startColor: [0.13, 0.16, 0.21, 0.90], endColor: [0.13, 0.16, 0.21, 0.90],
        });
        GaugeComponents.appendCircularArc(buf, {
            centerX: leftX, centerY: tachY - 10.0, innerRadiusPx: 82.0, outerRadiusPx: 96.0,
            startAngleRad: 140.0 * Math.PI / 180.0, sweepAngleRad: (260.0 * Math.PI / 180.0) * boostNorm,
            haloRadiusPx: 7.0, startColor: [0.22, 0.78, 0.98, 1.0], endColor: accent,
        });
        const bSign = sBoost >= 0 ? "+" : "";
        GaugeComponents.appendText(buf, typeface, `${bSign}${sBoost.toFixed(2)}`, leftX, tachY - 18.0, 30.0, [0.95, 0.98, 1.0, 1.0], "center", 0.5, 0.03);
        GaugeComponents.appendText(buf, typeface, "BAR", leftX, tachY + 14.0, 13.0, accent, "center", 1.2);
        GaugeComponents.appendText(buf, typeface, `${Math.round(reading.enginePowerKw)} KW   ${Math.round(reading.engineTorqueNm)} NM`, leftX, tachY + 68.0, 15.0, [0.86, 0.90, 0.95, 0.95], "center", 0.9);

        GaugeComponents.appendText(buf, typeface, "THR", leftX - 122.0, tachY + 106.0, 11.5, [0.62, 0.68, 0.75, 0.90], "left");
        GaugeComponents.appendSegmentedMeter(buf, leftX + 18.0, tachY + 106.0, 196.0, 9.0, 16, reading.throttle01, 2.5, 2.0, false, [0.20, 0.84, 0.56, 0.96], [0.24, 0.96, 0.76, 1.0]);
        GaugeComponents.appendText(buf, typeface, "BRK", leftX - 122.0, tachY + 128.0, 11.5, [0.62, 0.68, 0.75, 0.90], "left");
        GaugeComponents.appendSegmentedMeter(buf, leftX + 18.0, tachY + 128.0, 196.0, 9.0, 16, reading.brake01, 2.5, 2.0, false, [0.95, 0.34, 0.28, 0.96], [1.0, 0.20, 0.20, 1.0]);

        // Right Pod: Tyre Thermal & G-Load
        const rightX = 1044.0;
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: rightX, centerY: tachY, widthPx: 310.0, heightPx: 304.0,
            cornerRadiusPx: 22.0, borderThicknessPx: 1.5,
            primaryColor: [0.06, 0.07, 0.09, 0.90], secondaryColor: [0.16, 0.19, 0.24, 0.85],
        });
        GaugeComponents.appendText(buf, typeface, "TYRE THERMAL & G-LOAD", rightX, tachY - 122.0, 13.0, [0.68, 0.74, 0.82, 0.92], "center", 1.1);

        const carX = rightX - 62.0, carY = tachY + 8.0;
        GaugeComponents.appendChassisSilhouette(buf, carX, carY, 86.0, 168.0, [0.11, 0.14, 0.18, 0.88], [0.34, 0.44, 0.56, 0.92]);
        const cOff = [[-42, -52], [42, -52], [-42, 52], [42, 52]];
        for (let i = 0; i < 4; i++)
        {
            const tc  = reading.corners[i].tyreSurfaceCelsius;
            const col = evaluateThermalColor(tc);
            const px  = carX + cOff[i][0], py = carY + cOff[i][1];
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: px, centerY: py, widthPx: 20.0, heightPx: 36.0,
                cornerRadiusPx: 5.0, haloRadiusPx: 5.0, primaryColor: col, secondaryColor: col,
            });
            GaugeComponents.appendText(buf, typeface, `${Math.round(tc)}C`, px + ((i & 1) ? 26.0 : -26.0), py, 12.0, [0.86, 0.90, 0.95, 0.95], (i & 1) ? "left" : "right", 0.6);
        }

        const gX = rightX + 82.0, gY = tachY + 4.0;
        GaugeComponents.appendCollimatedReticle(
            buf, gX, gY, 48.0, 1.3,
            Math.max(-40.0, Math.min(40.0, sGLat * 28.0)),
            Math.max(-40.0, Math.min(40.0, -sGLon * 28.0)),
            5.8, [0.30, 0.38, 0.48, 0.78], accent);
        GaugeComponents.appendText(buf, typeface, `${Math.hypot(sGLat, sGLon).toFixed(2)} G`, gX, gY + 68.0, 15.0, accent, "center", 0.8);
    }

    encodeHorizontalRibbonTach(buf, typeface, reading, config, sRpm, pRpm, sSpd, sBoost, shiftCue)
    {
        const accent   = resolveProfileAccent(config.driveProfile);
        const maxRpm   = Math.max(1000.0, reading.maximumRpm);
        const rpmFrac  = Math.max(0.0, Math.min(1.0, sRpm / maxRpm));
        const peakFrac = Math.max(0.0, Math.min(1.0, pRpm / maxRpm));

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 640.0, centerY: 112.0, widthPx: 1096.0, heightPx: 62.0,
            cornerRadiusPx: 14.0, borderThicknessPx: 1.5,
            primaryColor: [0.06, 0.07, 0.09, 0.95], secondaryColor: [0.20, 0.24, 0.30, 0.90],
        });
        GaugeComponents.appendSegmentedMeter(
            buf, 640.0, 112.0, 1056.0, 36.0, 44, rpmFrac, 4.0, 3.0, false,
            [0.18, 0.84, 0.98, 1.0], rpmFrac > 0.84 ? [1.0, 0.24, 0.24, 1.0] : accent);

        if (peakFrac > 0.02)
        {
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: 112.0 + 1056.0 * peakFrac, centerY: 112.0, widthPx: 5.0, heightPx: 42.0,
                cornerRadiusPx: 2.0, haloRadiusPx: 6.0,
                primaryColor: [1.0, 0.86, 0.28, 1.0], secondaryColor: [1.0, 0.86, 0.28, 1.0],
            });
        }
        for (let k = 0; k <= 8; k++)
        {
            const tx = 112.0 + 1056.0 * (k / 8.5);
            GaugeComponents.appendText(buf, typeface, String(k), tx, 158.0, 14.0, k >= 7 ? [1.0, 0.36, 0.32, 0.98] : [0.72, 0.78, 0.85, 0.92], "center");
        }

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 640.0, centerY: 298.0, widthPx: 176.0, heightPx: 188.0,
            cornerRadiusPx: 24.0, borderThicknessPx: 2.5, haloRadiusPx: shiftCue ? 16.0 : 8.0,
            primaryColor: [0.07, 0.09, 0.12, 0.96], secondaryColor: shiftCue ? [1.0, 0.28, 0.26, 1.0] : accent,
        });
        const gearText = reading.activeGear < 0 ? "R" : (reading.activeGear === 0 ? "N" : String(Math.min(99, reading.activeGear)));
        GaugeComponents.appendText(buf, typeface, gearText, 640.0, 282.0, 96.0, [0.98, 1.0, 1.0, 1.0], "center", 0.0, 0.06, 0.45, accent);
        GaugeComponents.appendText(buf, typeface, "GEAR", 640.0, 362.0, 14.0, accent, "center", 2.0);

        GaugeComponents.appendRollingSpeed(buf, typeface, sSpd, 310.0, 276.0, 74.0, [0.96, 0.98, 1.0, 1.0], 0.35, accent);
        GaugeComponents.appendText(buf, typeface, "KM/H GROUND SPEED", 310.0, 336.0, 14.0, accent, "center", 1.4);
        GaugeComponents.appendText(buf, typeface, `${Math.round(sRpm)} RPM`, 310.0, 372.0, 22.0, [0.84, 0.90, 0.96, 0.96], "center", 1.0);

        const bSign = sBoost >= 0 ? "+" : "";
        GaugeComponents.appendText(buf, typeface, `BOOST  ${bSign}${sBoost.toFixed(2)} BAR`, 968.0, 238.0, 18.0, accent, "center", 1.0);
        GaugeComponents.appendText(buf, typeface, `AERO   ${Math.round(reading.aeroDownforceNewtons)} N`, 968.0, 272.0, 16.0, [0.84, 0.90, 0.96, 0.95], "center", 1.0);
        const lSign = reading.lateralG >= 0 ? "+" : "";
        GaugeComponents.appendText(buf, typeface, `LAT G  ${lSign}${reading.lateralG.toFixed(2)} G`, 968.0, 306.0, 16.0, [0.84, 0.90, 0.96, 0.95], "center", 1.0);

        GaugeComponents.appendSegmentedMeter(buf, 968.0, 348.0, 310.0, 12.0, 20, reading.throttle01, 3.0, 2.5, false, [0.22, 0.88, 0.56, 1.0], accent);
        GaugeComponents.appendSegmentedMeter(buf, 968.0, 372.0, 310.0, 12.0, 20, reading.brake01, 3.0, 2.5, false, [0.98, 0.32, 0.28, 1.0], [1.0, 0.18, 0.18, 1.0]);
    }

    encodeMinimalistHalo(buf, typeface, reading, config, sRpm, sSpd, sBoost, shiftCue)
    {
        const accent  = resolveProfileAccent(config.driveProfile);
        const startA  = 130.0 * (Math.PI / 180.0);
        const sweepA  = 280.0 * (Math.PI / 180.0);
        const spdFrac = Math.max(0.0, Math.min(1.0, sSpd / 320.0));
        const rpmFrac = Math.max(0.0, Math.min(1.0, sRpm / Math.max(1000.0, reading.maximumRpm)));

        // Left Speed Halo
        GaugeComponents.appendCircularArc(buf, {
            centerX: 380.0, centerY: 256.0, innerRadiusPx: 150.0, outerRadiusPx: 162.0,
            startAngleRad: startA, sweepAngleRad: sweepA,
            startColor: [0.12, 0.15, 0.20, 0.85], endColor: [0.12, 0.15, 0.20, 0.85],
        });
        GaugeComponents.appendCircularArc(buf, {
            centerX: 380.0, centerY: 256.0, innerRadiusPx: 148.0, outerRadiusPx: 164.0,
            startAngleRad: startA, sweepAngleRad: sweepA * spdFrac,
            haloRadiusPx: 12.0, startColor: [0.20, 0.82, 0.98, 1.0], endColor: accent,
        });
        GaugeComponents.appendRollingSpeed(buf, typeface, sSpd, 380.0, 248.0, 58.0, [0.96, 0.99, 1.0, 1.0], 0.35, accent);
        GaugeComponents.appendText(buf, typeface, "KM/H", 380.0, 304.0, 15.0, accent, "center", 1.6);

        // Right RPM Halo
        GaugeComponents.appendCircularArc(buf, {
            centerX: 900.0, centerY: 256.0, innerRadiusPx: 150.0, outerRadiusPx: 162.0,
            startAngleRad: startA, sweepAngleRad: sweepA,
            startColor: [0.12, 0.15, 0.20, 0.85], endColor: [0.12, 0.15, 0.20, 0.85],
        });
        GaugeComponents.appendCircularArc(buf, {
            centerX: 900.0, centerY: 256.0, innerRadiusPx: 148.0, outerRadiusPx: 164.0,
            startAngleRad: startA, sweepAngleRad: sweepA * rpmFrac,
            haloRadiusPx: 12.0, startColor: accent, endColor: shiftCue ? [1.0, 0.26, 0.24, 1.0] : [0.98, 0.70, 0.22, 1.0],
        });
        GaugeComponents.appendText(buf, typeface, `${Math.round(sRpm)}`, 900.0, 248.0, 50.0, [0.96, 0.99, 1.0, 1.0], "center", 0.5, 0.04);
        GaugeComponents.appendText(buf, typeface, "RPM", 900.0, 304.0, 15.0, accent, "center", 1.6);

        // Center Gear Summary
        const gearText = reading.activeGear < 0 ? "R" : (reading.activeGear === 0 ? "N" : String(Math.min(99, reading.activeGear)));
        GaugeComponents.appendText(buf, typeface, gearText, 640.0, 224.0, 64.0, shiftCue ? [1.0, 0.30, 0.28, 1.0] : accent, "center", 0.0, 0.06, 0.45, accent);
        GaugeComponents.appendText(buf, typeface, "ACTIVE GEAR", 640.0, 276.0, 12.5, [0.64, 0.70, 0.78, 0.92], "center", 1.4);
        const bSign = sBoost >= 0 ? "+" : "";
        GaugeComponents.appendText(buf, typeface, `${bSign}${sBoost.toFixed(2)} BAR  |  ${Math.round(reading.enginePowerKw)} KW`, 640.0, 316.0, 14.0, [0.84, 0.89, 0.95, 0.94], "center", 0.8);
    }

    //--------------------------------------------------------------------------------------------------------------------
    //             THEME 3: SPORT CHRONO & G-METER CLUSTER (SINGLE SPORT DIAL + CURVED FLANKS + G METER)
    //--------------------------------------------------------------------------------------------------------------------
    encodeSportChronoGForce(buf, typeface, reading, config, sRpm, sSpd, sGLat, sGLon, peakCombinedG)
    {
        // 1. Matte Charcoal-Obsidian Full-Bleed Canvas + Soft Left Dial Vignette
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 640.0, centerY: 240.0, widthPx: 1280.0, heightPx: 480.0,
            cornerRadiusPx: 18.0, gradientMode: 1.0,
            primaryColor: [0.068, 0.078, 0.096, 1.0], secondaryColor: [0.044, 0.050, 0.064, 1.0],
        });

        const dialCx = 294.0, dialCy = 248.0;
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: dialCx, centerY: dialCy, widthPx: 464.0, heightPx: 464.0,
            cornerRadiusPx: 232.0, gradientMode: 3.0,
            primaryColor: [0.125, 0.155, 0.192, 0.65], secondaryColor: [0.050, 0.058, 0.072, 0.0],
        });

        // 2. Left Concentric Sport Dial
        GaugeComponents.appendCircularArc(buf, {
            centerX: dialCx, centerY: dialCy, innerRadiusPx: 216.0, outerRadiusPx: 218.0,
            startAngleRad: 142.0 * kDegToRad, sweepAngleRad: 256.0 * kDegToRad,
            startColor: [0.25, 0.31, 0.38, 0.80], endColor: [0.25, 0.31, 0.38, 0.80],
        });
        for (const endDeg of [142.0, 398.0])
        {
            const rad = endDeg * kDegToRad;
            appendStraightBar(
                buf,
                dialCx + Math.cos(rad) * 209.0, dialCy + Math.sin(rad) * 209.0,
                dialCx + Math.cos(rad) * 218.0, dialCy + Math.sin(rad) * 218.0,
                1.6, [0.27, 0.34, 0.41, 0.82], 0.6);
        }

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: dialCx, centerY: dialCy, widthPx: 372.0, heightPx: 372.0,
            cornerRadiusPx: 186.0, borderThicknessPx: 1.6, gradientMode: 3.0,
            primaryColor: [0.094, 0.114, 0.142, 0.96], secondaryColor: [0.15, 0.19, 0.24, 0.72],
        });

        const slateRing = [0.45, 0.55, 0.63, 0.95];
        GaugeComponents.appendCircularArc(buf, {
            centerX: dialCx, centerY: dialCy, innerRadiusPx: 168.5, outerRadiusPx: 172.5,
            startAngleRad: 136.0 * kDegToRad, sweepAngleRad: 268.0 * kDegToRad,
            startColor: slateRing, endColor: slateRing,
        });
        for (const endDeg of [136.0, 404.0])
        {
            const rad = endDeg * kDegToRad;
            appendStraightBar(
                buf,
                dialCx + Math.cos(rad) * 158.0, dialCy + Math.sin(rad) * 158.0,
                dialCx + Math.cos(rad) * 172.5, dialCy + Math.sin(rad) * 172.5,
                2.4, slateRing, 0.8);
        }

        // Thick slate-blue idle rim sector pad at bottom-left
        GaugeComponents.appendCircularArc(buf, {
            centerX: dialCx, centerY: dialCy, innerRadiusPx: 175.0, outerRadiusPx: 194.0,
            startAngleRad: 114.0 * kDegToRad, sweepAngleRad: 21.0 * kDegToRad,
            startColor: [0.45, 0.54, 0.62, 0.92], endColor: [0.49, 0.58, 0.66, 0.95],
        });

        const maxRpm      = Math.max(1000.0, reading.maximumRpm);
        const rpmEff      = Math.max(0.0, Math.min(1.0, (sRpm - 750.0) / Math.max(1000.0, maxRpm - 750.0)));
        const startRad    = 135.5 * kDegToRad;
        const sweepRad    = 268.5 * kDegToRad;
        const needleRad   = startRad + sweepRad * rpmEff;
        const sportCoral  = [0.95, 0.31, 0.21, 1.0];

        if (rpmEff > 0.012)
        {
            GaugeComponents.appendCircularArc(buf, {
                centerX: dialCx, centerY: dialCy, innerRadiusPx: 166.5, outerRadiusPx: 174.0,
                startAngleRad: startRad, sweepAngleRad: sweepRad * rpmEff, haloRadiusPx: 6.0,
                startColor: [0.56, 0.72, 0.86, 0.92], endColor: sportCoral,
            });
        }

        // 12 o'clock red pip + condensed SPORT mode badge
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: dialCx, centerY: dialCy - 157.0, widthPx: 4.2, heightPx: 4.2,
            cornerRadiusPx: 2.1, primaryColor: sportCoral, secondaryColor: sportCoral,
        });
        const modeTitles = ["COMFORT", "SPORT", "TRACK", "DRIFT"];
        GaugeComponents.appendText(
            buf, typeface, modeTitles[config.driveProfile] || "SPORT",
            dialCx, dialCy - 134.0, 21.0, sportCoral, "center", 1.0, 0.03, 0.28, sportCoral, 0.72);

        // Framing brackets & horizontal mid-lines flanking digital speed
        const brkTint = [0.22, 0.27, 0.33, 0.88];
        appendStraightBar(buf, dialCx - 58.0, dialCy - 86.0, dialCx + 58.0, dialCy - 86.0, 1.5, brkTint, 0.5);
        appendStraightBar(buf, dialCx - 58.0, dialCy - 86.0, dialCx - 58.0, dialCy - 79.0, 1.5, brkTint, 0.5);
        appendStraightBar(buf, dialCx + 58.0, dialCy - 86.0, dialCx + 58.0, dialCy - 79.0, 1.5, brkTint, 0.5);

        appendStraightBar(buf, dialCx - 58.0, dialCy + 70.0, dialCx + 58.0, dialCy + 70.0, 1.5, brkTint, 0.5);
        appendStraightBar(buf, dialCx - 58.0, dialCy + 63.0, dialCx - 58.0, dialCy + 70.0, 1.5, brkTint, 0.5);
        appendStraightBar(buf, dialCx + 58.0, dialCy + 63.0, dialCx + 58.0, dialCy + 70.0, 1.5, brkTint, 0.5);

        appendStraightBar(buf, dialCx - 142.0, dialCy - 2.0, dialCx - 86.0, dialCy - 2.0, 1.5, brkTint, 0.5);
        appendStraightBar(buf, dialCx + 86.0, dialCy - 2.0, dialCx + 142.0, dialCy - 2.0, 1.5, brkTint, 0.5);

        // Condensed giant speed + km/h
        GaugeComponents.appendText(
            buf, typeface, String(Math.max(0, Math.round(sSpd))),
            dialCx, dialCy - 16.0, 96.0, [0.98, 0.99, 1.0, 1.0],
            "center", 1.5, 0.038, 0.16, [0.75, 0.86, 0.98, 0.5], 0.66);
        GaugeComponents.appendText(
            buf, typeface, "km/h",
            dialCx, dialCy + 46.0, 17.5, [0.84, 0.88, 0.93, 0.94],
            "center", 1.8, 0.0, 0.0, [0, 0, 0, 0], 0.82);

        // Bottom Gear Carousel (R  N  1)
        const fmtGear = g => (g < 0 ? "R" : (g === 0 ? "N" : String(Math.min(99, g))));
        let prevG = "", curG = fmtGear(reading.activeGear), nextG = "";
        if (reading.activeGear === 0) { prevG = "R"; nextG = "1"; }
        else if (reading.activeGear < 0) { nextG = "N"; }
        else { prevG = fmtGear(reading.activeGear - 1); if (reading.activeGear < 8) nextG = fmtGear(reading.activeGear + 1); }

        const adjCol = [0.34, 0.40, 0.47, 0.88];
        if (prevG) GaugeComponents.appendText(buf, typeface, prevG, dialCx - 38.0, dialCy + 145.0, 18.0, adjCol, "center", 0.0, 0.0, 0.0, [0, 0, 0, 0], 0.72);
        GaugeComponents.appendText(buf, typeface, curG, dialCx, dialCy + 143.0, 34.0, [0.98, 0.99, 1.0, 1.0], "center", 0.0, 0.04, 0.0, [0, 0, 0, 0], 0.72);
        if (nextG) GaugeComponents.appendText(buf, typeface, nextG, dialCx + 38.0, dialCy + 145.0, 18.0, adjCol, "center", 0.0, 0.0, 0.0, [0, 0, 0, 0], 0.72);

        // Floating Perimeter Coral-Red Sport Needle
        GaugeComponents.appendTaperedNeedle(buf, {
            centerX: dialCx, centerY: dialCy, angleRad: needleRad,
            innerStartRadiusPx: 130.0, tipRadiusPx: 205.0,
            rootHalfWidthPx: 3.4, tipHalfWidthPx: 2.2, bossRadiusPx: 0.0,
            needleColor: sportCoral, trailColor: [0.95, 0.31, 0.21, 0.0],
        });

        // 3. Flanking Curved Gauges (Left Coolant Bar + Right Fuel Bar + F/E + Pump Icon)
        const flankTrack = [0.35, 0.41, 0.48, 0.88];
        const flankFill  = [0.97, 0.98, 1.00, 0.98];

        const leftArcCx   = -258.0, leftArcR = 292.0;
        const leftTopRad  = -19.5 * kDegToRad, leftBotRad = 19.5 * kDegToRad, leftSpanRad = 39.0 * kDegToRad;
        GaugeComponents.appendCircularArc(buf, {
            centerX: leftArcCx, centerY: dialCy, innerRadiusPx: leftArcR - 1.5, outerRadiusPx: leftArcR + 1.5,
            startAngleRad: leftTopRad, sweepAngleRad: leftSpanRad,
            startColor: flankTrack, endColor: flankTrack,
        });
        for (const er of [leftTopRad, leftBotRad])
        {
            const ex = leftArcCx + Math.cos(er) * leftArcR;
            const ey = dialCy + Math.sin(er) * leftArcR;
            appendStraightBar(buf, ex - 6.0, ey, ex + 2.0, ey, 2.0, flankTrack, 0.6);
        }
        const coolantFrac = Math.max(0.06, Math.min(1.0, (reading.coolantCelsius - 40.0) / 80.0));
        GaugeComponents.appendCircularArc(buf, {
            centerX: leftArcCx, centerY: dialCy, innerRadiusPx: leftArcR - 2.6, outerRadiusPx: leftArcR + 2.6,
            startAngleRad: leftBotRad, sweepAngleRad: -leftSpanRad * coolantFrac, haloRadiusPx: 3.0,
            startColor: flankFill, endColor: flankFill,
        });

        const rightArcR   = 292.0;
        const fuelTopRad  = -21.5 * kDegToRad, fuelBotRad = 21.5 * kDegToRad, fuelSpanRad = 43.0 * kDegToRad;
        GaugeComponents.appendCircularArc(buf, {
            centerX: dialCx, centerY: dialCy, innerRadiusPx: rightArcR - 1.5, outerRadiusPx: rightArcR + 1.5,
            startAngleRad: fuelTopRad, sweepAngleRad: fuelSpanRad,
            startColor: flankTrack, endColor: flankTrack,
        });
        for (const er of [fuelTopRad, fuelBotRad])
        {
            const ex = dialCx + Math.cos(er) * rightArcR;
            const ey = dialCy + Math.sin(er) * rightArcR;
            appendStraightBar(buf, ex - 2.0, ey, ex + 8.0, ey, 2.0, flankTrack, 0.6);
        }
        const clampedFuel = Math.max(0.0, Math.min(1.0, reading.fuelLevel01));
        if (clampedFuel > 0.01)
        {
            const fCol = clampedFuel <= 0.15 ? sportCoral : flankFill;
            GaugeComponents.appendCircularArc(buf, {
                centerX: dialCx, centerY: dialCy, innerRadiusPx: rightArcR - 2.8, outerRadiusPx: rightArcR + 2.8,
                startAngleRad: fuelBotRad, sweepAngleRad: -fuelSpanRad * clampedFuel, haloRadiusPx: 3.5,
                startColor: fCol, endColor: fCol,
            });
        }
        const fuelLblTint = [0.42, 0.49, 0.56, 0.92];
        GaugeComponents.appendText(buf, typeface, "F", dialCx + Math.cos(fuelTopRad) * rightArcR + 18.0, dialCy + Math.sin(fuelTopRad) * rightArcR + 2.0, 16.5, fuelLblTint, "left", 0.0, 0.0, 0.0, [0, 0, 0, 0], 0.76);
        GaugeComponents.appendText(buf, typeface, "E", dialCx + Math.cos(fuelBotRad) * rightArcR + 18.0, dialCy + Math.sin(fuelBotRad) * rightArcR - 2.0, 16.5, fuelLblTint, "left", 0.0, 0.0, 0.0, [0, 0, 0, 0], 0.76);
        appendFuelDispenserIcon(buf, dialCx + rightArcR + 46.0, dialCy - 14.0, 1.32, [0.44, 0.52, 0.60, 0.95], [0.06, 0.07, 0.09, 1.0], false);

        // 4. Right Module: Dedicated G METER
        const gCx = 992.0, gCy = 248.0, outerGR = 104.0;
        GaugeComponents.appendText(buf, typeface, "G METER", 790.0, 114.0, 27.0, [0.96, 0.98, 1.0, 1.0], "left", 2.2, 0.025, 0.0, [0, 0, 0, 0], 0.75);

        for (const r of [outerGR, outerGR * 0.67, outerGR * 0.34])
        {
            GaugeComponents.appendCircularArc(buf, {
                centerX: gCx, centerY: gCy, innerRadiusPx: r - 0.7, outerRadiusPx: r + 0.7,
                startAngleRad: 0.0, sweepAngleRad: 6.2830,
                startColor: [0.18, 0.22, 0.27, 0.88], endColor: [0.18, 0.22, 0.27, 0.88],
            });
        }
        const axisCol = [0.32, 0.38, 0.45, 0.88];
        appendStraightBar(buf, gCx - outerGR - 12.0, gCy, gCx + outerGR + 12.0, gCy, 1.3, axisCol, 0.5);
        appendStraightBar(buf, gCx, gCy - outerGR - 12.0, gCx, gCy + outerGR + 12.0, 1.3, axisCol, 0.5);

        const fmtComma1 = v => {
            const tenths = Math.max(0, Math.min(99, Math.round(Math.abs(v) * 10)));
            return `${Math.floor(tenths / 10)},${tenths % 10}`;
        };
        const dimG = [0.43, 0.49, 0.56, 0.92];
        GaugeComponents.appendText(buf, typeface, fmtComma1(Math.max(0.0, -sGLon)), gCx, gCy - outerGR - 28.0, 17.5, dimG, "center", 0.6, 0.0, 0.0, [0, 0, 0, 0], 0.76);
        GaugeComponents.appendText(buf, typeface, fmtComma1(Math.max(0.0,  sGLon)), gCx, gCy + outerGR + 28.0, 17.5, dimG, "center", 0.6, 0.0, 0.0, [0, 0, 0, 0], 0.76);
        GaugeComponents.appendText(buf, typeface, fmtComma1(Math.max(0.0, -sGLat)), gCx - outerGR - 20.0, gCy, 17.5, dimG, "right",  0.6, 0.0, 0.0, [0, 0, 0, 0], 0.76);
        GaugeComponents.appendText(buf, typeface, fmtComma1(Math.max(0.0,  sGLat)), gCx + outerGR + 20.0, gCy, 17.5, dimG, "left",   0.6, 0.0, 0.0, [0, 0, 0, 0], 0.76);

        const puckX = gCx + Math.max(-1.5, Math.min(1.5, sGLat)) * (outerGR / 1.5);
        const puckY = gCy - Math.max(-1.5, Math.min(1.5, sGLon)) * (outerGR / 1.5);
        GaugeComponents.appendCircularArc(buf, {
            centerX: puckX, centerY: puckY, innerRadiusPx: 16.5, outerRadiusPx: 18.4,
            startAngleRad: 0.0, sweepAngleRad: 6.2830,
            startColor: sportCoral, endColor: sportCoral,
        });
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: puckX, centerY: puckY, widthPx: 23.0, heightPx: 23.0,
            cornerRadiusPx: 11.5, haloRadiusPx: 9.0,
            primaryColor: sportCoral, secondaryColor: sportCoral,
        });

        const peakHund = Math.max(0, Math.min(999, Math.round(peakCombinedG * 100)));
        const maxGStr  = `${Math.floor(peakHund / 100)},${String(peakHund % 100).padStart(2, "0")} G`;
        GaugeComponents.appendText(buf, typeface, "MAX", gCx - 38.0, 434.0, 18.0, sportCoral, "right", 1.4, 0.025, 0.0, [0, 0, 0, 0], 0.76);
        GaugeComponents.appendText(buf, typeface, maxGStr, gCx - 22.0, 431.0, 27.5, [0.97, 0.98, 1.0, 1.0], "left", 1.6, 0.035, 0.0, [0, 0, 0, 0], 0.74);

        for (let d = 0; d < 3; d++)
        {
            const active = (d === 1);
            const col = active ? [0.98, 0.99, 1.0, 1.0] : [0.36, 0.42, 0.48, 0.85];
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: 1234.0, centerY: gCy + (d - 1) * 26.0,
                widthPx: active ? 8.5 : 7.0, heightPx: active ? 8.5 : 7.0,
                cornerRadiusPx: 4.5, haloRadiusPx: active ? 4.0 : 0.0,
                primaryColor: col, secondaryColor: col,
            });
        }
    }

    //--------------------------------------------------------------------------------------------------------------------
    //            THEME 4: APEX HOCKEY-STICK RIBBON CLUSTER (CURVED DOT-MATRIX TACH + OCTAGONAL GEAR)
    //--------------------------------------------------------------------------------------------------------------------
    encodeApexHockeyRibbon(buf, typeface, reading, config, sRpm, sSpd, redlineFlash)
    {
        // 1. Pitch-Black OLED Backdrop + Subtle Warm Amber Dot-Matrix Floor Glow
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 640.0, centerY: 240.0, widthPx: 1280.0, heightPx: 480.0,
            cornerRadiusPx: 14.0,
            primaryColor: [0.014, 0.014, 0.018, 1.0], secondaryColor: [0.014, 0.014, 0.018, 1.0],
        });
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 638.0, centerY: 456.0, widthPx: 680.0, heightPx: 112.0,
            cornerRadiusPx: 56.0, dotMatrixPitchPx: 4.8, gradientMode: 3.0,
            primaryColor: [0.26, 0.11, 0.03, 0.42], secondaryColor: [0.02, 0.01, 0.01, 0.0],
        });

        // 2. Top-Left Dual Telemetry Stack: Fuel Range (mi) & Coolant Temp (deg F)
        const iconSilver  = [0.72, 0.76, 0.81, 0.96];
        const valueWhite  = [0.95, 0.97, 0.99, 1.00];
        const barLitWhite = [0.84, 0.87, 0.91, 0.98];
        const barDimGrey  = [0.24, 0.26, 0.30, 0.90];

        appendFuelDispenserIcon(buf, 80.0, 68.0, 1.04, iconSilver, [0.02, 0.02, 0.03, 1.0], true);
        const rangeMiles = Math.max(0, Math.round(reading.estimatedRangeKm * 0.621371));
        GaugeComponents.appendText(
            buf, typeface, convertToChiseledText(String(rangeMiles)),
            222.0, 68.0, 29.0, valueWhite, "right", 2.6, -0.010, 0.0, [0, 0, 0, 0], 1.04);
        GaugeComponents.appendText(
            buf, typeface, "mi", 226.0, 72.0, 20.0, iconSilver, "left", 0.8, -0.010, 0.0, [0, 0, 0, 0], 0.96);

        const fuelClamped = Math.max(0.0, Math.min(1.0, reading.fuelLevel01));
        for (let i = 0; i < 4; i++)
        {
            const lit = (fuelClamped * 4.0 > i + 0.15);
            const col = lit ? barLitWhite : barDimGrey;
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: 82.0 + i * 48.0, centerY: 95.0, widthPx: 43.0, heightPx: 5.5,
                cornerRadiusPx: 1.0, primaryColor: col, secondaryColor: col,
            });
        }
        appendStraightBar(buf, 60.5, 103.0, 82.5, 103.0, 3.2, [0.80, 0.16, 0.16, 0.96], 0.8);

        appendCoolantThermometerIcon(buf, 78.0, 128.0, 1.04, iconSilver);
        const coolantF = Math.round(reading.coolantCelsius * 1.8 + 32.0);
        GaugeComponents.appendText(
            buf, typeface, convertToChiseledText(`${coolantF}^`),
            248.0, 128.0, 29.0, valueWhite, "right", 2.6, -0.010, 0.0, [0, 0, 0, 0], 1.04);

        const coolantNorm = Math.max(0.0, Math.min(1.0, (reading.coolantCelsius - 40.0) / 80.0));
        for (let i = 0; i < 4; i++)
        {
            const lit = (coolantNorm * 4.0 > i + 0.15);
            const col = lit ? barLitWhite : barDimGrey;
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: 82.0 + i * 48.0, centerY: 155.0, widthPx: 43.0, heightPx: 5.5,
                cornerRadiusPx: 1.0, primaryColor: col, secondaryColor: col,
            });
        }
        appendStraightBar(buf, 60.5, 163.0, 82.5, 163.0, 3.2, [0.12, 0.56, 0.96, 0.96], 0.8);
        appendStraightBar(buf, 226.5, 163.0, 248.5, 163.0, 3.2, [0.82, 0.16, 0.16, 0.96], 0.8);

        // 3. Signature Hockey-Stick Curved-to-Horizontal RPM Ribbon
        const rpmUnits    = Math.max(0.0, Math.min(7.0, sRpm / 1000.0));
        const orangeRail  = [0.90, 0.45, 0.17, 0.98];
        const dimRampRail = [0.36, 0.20, 0.10, 0.72];
        const greyCell    = [0.45, 0.47, 0.51, 0.90];

        for (let cell = 4; cell < 7; cell++)
        {
            const xl = 434.0 + (cell - 4) * 204.0 + 4.0;
            const xr = 434.0 + (cell - 3) * 204.0 - 4.0;
            appendStraightBar(buf, xl, 48.0,  xr, 48.0,  1.6, greyCell, 0.5);
            appendStraightBar(buf, xl, 156.0, xr, 156.0, 1.6, greyCell, 0.5);
            appendStraightBar(buf, xl, 48.0,  xl, 156.0, 1.5, greyCell, 0.5);
            appendStraightBar(buf, xr, 48.0,  xr, 156.0, 1.5, greyCell, 0.5);
        }

        if (rpmUnits > 0.04)
        {
            const curvedEnd = Math.min(rpmUnits, 4.0);
            const slices    = 24;
            for (let s = 0; s < slices; s++)
            {
                const u0 = curvedEnd * (s / slices);
                const u1 = curvedEnd * ((s + 1) / slices);
                if (u1 - u0 < 0.01) continue;
                const p0 = evaluateHockeyRibbonRails(u0);
                const p1 = evaluateHockeyRibbonRails(u1);
                const mx0 = 0.5 * (p0.tx + p0.bx), my0 = 0.5 * (p0.ty + p0.by);
                const mx1 = 0.5 * (p1.tx + p1.bx), my1 = 0.5 * (p1.ty + p1.by);
                const sdx = mx1 - mx0, sdy = my1 - my0;
                const spanLen = Math.hypot(sdx, sdy) + 1.5;
                const rotAng  = Math.atan2(sdy, sdx);
                const nx      = -Math.sin(rotAng), ny = Math.cos(rotAng);
                const perp0   = Math.abs((p0.bx - p0.tx) * nx + (p0.by - p0.ty) * ny);
                const perp1   = Math.abs((p1.bx - p1.tx) * nx + (p1.by - p1.ty) * ny);
                const bandH   = Math.max(6.0, Math.min(perp0, perp1) - 8.0);
                const fade    = Math.max(0.08, Math.min(1.0, (u1 - 0.8) / 2.8));
                const col     = [0.42 * fade, 0.28 * fade, 0.16 * fade, 0.90 * fade];

                GaugeComponents.appendRoundedPanel(buf, {
                    centerX: 0.5 * (mx0 + mx1), centerY: 0.5 * (my0 + my1),
                    widthPx: spanLen, heightPx: bandH, cornerRadiusPx: 2.0,
                    rotationRad: rotAng, dotMatrixPitchPx: 4.5,
                    primaryColor: col, secondaryColor: col,
                });
            }

            if (rpmUnits > 4.0)
            {
                const hw = Math.max(2.0, (rpmUnits - 4.0) * 204.0);
                const col = [0.44, 0.30, 0.17, 0.95];
                GaugeComponents.appendRoundedPanel(buf, {
                    centerX: 434.0 + 0.5 * hw, centerY: 102.0,
                    widthPx: hw, heightPx: 102.0, cornerRadiusPx: 1.5,
                    dotMatrixPitchPx: 4.5, primaryColor: col, secondaryColor: col,
                });
            }
        }

        for (let band = 0; band < 7; band++)
        {
            const b0 = band + 0.035, b1 = band + 1.0 - 0.035;
            const subSteps = 6;
            for (let st = 0; st < subSteps; st++)
            {
                const u0 = b0 + (b1 - b0) * (st / subSteps);
                const u1 = b0 + (b1 - b0) * ((st + 1) / subSteps);
                const p0 = evaluateHockeyRibbonRails(u0);
                const p1 = evaluateHockeyRibbonRails(u1);
                const midU = 0.5 * (u0 + u1);
                if (midU <= rpmUnits)
                {
                    const w = Math.max(0.26, Math.min(1.0, (midU - 0.2) / 2.8));
                    const pCol = [orangeRail[0] * w, orangeRail[1] * w, orangeRail[2] * w, 0.55 + 0.45 * w];
                    appendStraightBar(buf, p0.tx, p0.ty, p1.tx, p1.ty, 1.6 + 1.1 * w, pCol, 1.0, 2.5 * w);
                    appendStraightBar(buf, p0.bx, p0.by, p1.bx, p1.by, 1.6 + 1.1 * w, pCol, 1.0, 2.5 * w);
                }
                else if (band < 4)
                {
                    appendStraightBar(buf, p0.tx, p0.ty, p1.tx, p1.ty, 1.5, dimRampRail, 0.6);
                    appendStraightBar(buf, p0.bx, p0.by, p1.bx, p1.by, 1.5, dimRampRail, 0.6);
                }
            }
            const divU = band + 1.0;
            if (divU < 6.9 && divU < rpmUnits - 0.04)
            {
                const dp = evaluateHockeyRibbonRails(divU);
                appendStraightBar(buf, dp.tx, dp.ty + 5.0, dp.bx, dp.by - 5.0, 2.2, [0.05, 0.04, 0.04, 0.88], 0.5);
            }
        }

        // Blazing White-Hot Frontier RPM Cursor Bar + Amber Halo Bracket
        {
            const cp = evaluateHockeyRibbonRails(rpmUnits);
            const midX = 0.5 * (cp.tx + cp.bx), midY = 0.5 * (cp.ty + cp.by);
            const barLen = Math.hypot(cp.bx - cp.tx, cp.by - cp.ty);
            const barAng = Math.atan2(cp.by - cp.ty, cp.bx - cp.tx) - 0.5 * kPi;

            GaugeComponents.appendRoundedPanel(buf, {
                centerX: midX - 3.0, centerY: midY,
                widthPx: 26.0, heightPx: barLen + 10.0,
                cornerRadiusPx: 6.0, rotationRad: barAng, haloRadiusPx: 20.0,
                primaryColor: [1.0, 0.56, 0.16, 0.44], secondaryColor: [1.0, 0.56, 0.16, 0.44],
            });
            const hdx = -Math.cos(barAng) * 20.0, hdy = -Math.sin(barAng) * 20.0;
            appendStraightBar(buf, cp.tx + hdx, cp.ty + hdy, cp.tx + 4.0, cp.ty, 3.2, [1.0, 0.72, 0.32, 0.98], 1.0, 6.0);
            appendStraightBar(buf, cp.bx + hdx, cp.by + hdy, cp.bx + 4.0, cp.by, 3.2, [1.0, 0.72, 0.32, 0.98], 1.0, 6.0);
            appendStraightBar(buf, cp.tx, cp.ty, cp.bx, cp.by, 11.5, [1.0, 0.99, 0.96, 1.0], 1.6, 11.0);
        }

        for (let sc = 1; sc <= 7; sc++)
        {
            const sp = evaluateHockeyRibbonRails(sc);
            let nCol = [0.85, 0.87, 0.91, 0.96];
            if (sc === 1)      nCol = [0.30, 0.32, 0.36, 0.90];
            else if (sc === 2) nCol = [0.45, 0.48, 0.52, 0.92];
            else if (sc === 3) nCol = [0.66, 0.69, 0.74, 0.95];
            else if (sc === 7) nCol = [0.82, 0.18, 0.18, 1.00];
            GaugeComponents.appendText(
                buf, typeface, convertToChiseledText(String(sc)),
                sp.bx + (sc <= 3 ? -8.0 : 0.0), sp.by + (sc <= 2 ? 28.0 : 26.0),
                sc <= 2 ? 22.0 : 25.0, nCol, "center", 0.0, 0.01, 0.0, [0, 0, 0, 0], 1.04);
        }

        // 4. Top-Right Crimson Dot-Matrix Digital RPM Box
        const flashOn = redlineFlash && (Math.sin(reading.elapsedSeconds * 30.0) > -0.1);
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 1146.0, centerY: 102.0, widthPx: 184.0, heightPx: 108.0,
            cornerRadiusPx: 1.5, borderThicknessPx: 2.0, dotMatrixPitchPx: 4.4,
            haloRadiusPx: flashOn ? 14.0 : 0.0,
            primaryColor: flashOn ? [0.78, 0.14, 0.16, 0.98] : [0.38, 0.07, 0.08, 0.96],
            secondaryColor: flashOn ? [1.00, 0.26, 0.24, 1.00] : [0.66, 0.13, 0.14, 0.98],
        });
        const roundedRpm = Math.max(0, Math.round(sRpm / 10.0) * 10);
        GaugeComponents.appendText(
            buf, typeface, convertToChiseledText(String(roundedRpm)),
            1224.0, 84.0, 36.0, [0.96, 0.97, 0.99, 1.0], "right", 2.8, -0.010, 0.0, [0, 0, 0, 0], 1.02);
        GaugeComponents.appendText(
            buf, typeface, "RPM", 1224.0, 130.0, 21.0, [0.88, 0.90, 0.94, 0.96], "right", 2.0, -0.010, 0.0, [0, 0, 0, 0], 1.06);

        // 5. Left-Center Vertical Elliptical Drive-Mode Drum (N / [S] / T)
        const drumCx = 348.0, drumCy = 318.0, drumRx = 20.0, drumRy = 76.0;
        const drumWire = [0.45, 0.47, 0.52, 0.88];
        GaugeComponents.appendQuadraticBezier(buf, drumCx, drumCy - drumRy, drumCx - drumRx, drumCy - drumRy, drumCx - drumRx, drumCy, 1.25, drumWire, drumWire);
        GaugeComponents.appendQuadraticBezier(buf, drumCx - drumRx, drumCy, drumCx - drumRx, drumCy + drumRy, drumCx, drumCy + drumRy, 1.25, drumWire, drumWire);
        GaugeComponents.appendQuadraticBezier(buf, drumCx, drumCy - drumRy, drumCx + drumRx, drumCy - drumRy, drumCx + drumRx, drumCy, 1.25, drumWire, drumWire);
        GaugeComponents.appendQuadraticBezier(buf, drumCx + drumRx, drumCy, drumCx + drumRx, drumCy + drumRy, drumCx, drumCy + drumRy, 1.25, drumWire, drumWire);

        const drumTriplets = [
            ["D", "N", "S"],
            ["N", "S", "T"],
            ["S", "T", "D"],
            ["T", "D", "N"],
        ];
        const [upperM, mainM, lowerM] = drumTriplets[config.driveProfile] || drumTriplets[1];
        appendStraightBar(buf, drumCx - 24.0, drumCy - 48.0, drumCx - 15.0, drumCy - 48.0, 2.0, drumWire, 0.5);
        appendStraightBar(buf, drumCx - 24.0, drumCy + 48.0, drumCx - 15.0, drumCy + 48.0, 2.0, drumWire, 0.5);
        GaugeComponents.appendText(buf, typeface, upperM, drumCx + 2.0, drumCy - 48.0, 22.0, [0.48, 0.50, 0.55, 0.90], "center", 0.0, -0.01, 0.0, [0, 0, 0, 0], 1.05);
        GaugeComponents.appendText(buf, typeface, lowerM, drumCx + 2.0, drumCy + 48.0, 22.0, [0.48, 0.50, 0.55, 0.90], "center", 0.0, -0.01, 0.0, [0, 0, 0, 0], 1.05);

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: drumCx + 2.0, centerY: drumCy, widthPx: 66.0, heightPx: 56.0,
            cornerRadiusPx: 11.0, borderThicknessPx: 2.2, dotMatrixPitchPx: 4.2, chamferCorners: true,
            primaryColor: [0.42, 0.20, 0.07, 0.96], secondaryColor: [0.82, 0.42, 0.16, 0.98],
        });
        GaugeComponents.appendText(buf, typeface, mainM, drumCx + 2.0, drumCy, 32.0, [0.98, 0.99, 1.0, 1.0], "center", 0.0, 0.03, 0.0, [0, 0, 0, 0], 1.08);

        // 6. Flanking Dotted Horizon Lines + Center Giant Octagonal Gear + GEAR Label
        const horizonWhite = [0.78, 0.81, 0.86, 0.94];
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 394.0, centerY: 318.0, widthPx: 5.5, heightPx: 5.5, cornerRadiusPx: 0.8,
            primaryColor: [0.96, 0.97, 0.99, 1.0], secondaryColor: [0.96, 0.97, 0.99, 1.0],
        });
        GaugeComponents.appendSegmentedMeter(buf, 468.0, 318.0, 134.0, 2.2, 24, 1.0, 3.2, 0.8, false, horizonWhite, horizonWhite);
        GaugeComponents.appendSegmentedMeter(buf, 822.0, 318.0, 152.0, 2.2, 27, 1.0, 3.2, 0.8, false, horizonWhite, horizonWhite);
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 906.0, centerY: 318.0, widthPx: 5.5, heightPx: 5.5, cornerRadiusPx: 0.8,
            primaryColor: [0.96, 0.97, 0.99, 1.0], secondaryColor: [0.96, 0.97, 0.99, 1.0],
        });

        appendGiantOctagonalGear(buf, reading.activeGear, 638.0, 314.0, 66.0, 92.0, 21.5, [0.99, 0.99, 1.0, 1.0]);
        GaugeComponents.appendText(buf, typeface, "GEAR", 638.0, 444.0, 24.0, [0.35, 0.37, 0.40, 0.92], "center", 7.5, -0.025, 0.0, [0, 0, 0, 0], 1.18);

        // 7. Bottom-Left PRNDM Strip
        const prndm = ["P", "R", "N", "D", "M"];
        const activeIdx = reading.activeGear < 0 ? 1 : (reading.activeGear === 0 ? 2 : 4);
        for (let i = 0; i < 5; i++)
        {
            const sel = (i === activeIdx);
            GaugeComponents.appendText(
                buf, typeface, prndm[i],
                64.0 + i * 48.0, 444.0, sel ? 33.0 : 30.0,
                sel ? [0.99, 0.99, 1.0, 1.0] : [0.30, 0.32, 0.36, 0.90],
                "center", 0.0, sel ? 0.035 : -0.02, 0.0, [0, 0, 0, 0], 1.04);
        }

        // 8. Bottom-Right Digital Speedometer (MPH) + Live Odometer (mi)
        const speedMph = Math.max(0, Math.round(sSpd * 0.621371));
        GaugeComponents.appendText(
            buf, typeface, convertToChiseledText(String(speedMph)),
            1224.0, 308.0, 92.0, [0.85, 0.87, 0.91, 0.98], "right", 6.0, -0.008, 0.0, [0, 0, 0, 0], 1.04);
        GaugeComponents.appendText(
            buf, typeface, "MPH", 1224.0, 390.0, 25.0, [0.34, 0.36, 0.40, 0.92], "right", 6.5, -0.025, 0.0, [0, 0, 0, 0], 1.16);

        const odoMiStr = convertToChiseledText((reading.odometerKm * 0.621371).toFixed(1));
        const miW = GaugeComponents.measureTextWidth(typeface, "mi", 21.0, 0.8, 0.96);
        GaugeComponents.appendText(
            buf, typeface, odoMiStr, 1224.0 - miW - 4.0, 444.0, 28.0,
            [0.80, 0.83, 0.87, 0.96], "right", 2.4, -0.008, 0.0, [0, 0, 0, 0], 1.04);
        GaugeComponents.appendText(
            buf, typeface, "mi", 1224.0, 447.0, 21.0,
            [0.74, 0.77, 0.82, 0.94], "right", 0.8, -0.008, 0.0, [0, 0, 0, 0], 0.96);
    }

    //--------------------------------------------------------------------------------------------------------------------
    //             THEME 5: LUXURY FILIGREE MEDALLION (18K CHAMPAGNE-GOLD & MIDNIGHT HOROLOGICAL MANDALA)
    //--------------------------------------------------------------------------------------------------------------------
    encodeLuxuryFiligreeMedallion(buf, typeface, sRpm, sSpd)
    {
        const dialCx    = 640.0;
        const dialCy    = 264.0;
        const innerR    = 110.0;
        const outerR    = 216.0;
        const startRad  = 142.0 * kDegToRad;
        const fullSweep = 256.0 * kDegToRad;

        // 1. Deep Obsidian-Espresso Leather Canvas + Smooth Warm Top-Left Leather Spotlight
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 640.0, centerY: 240.0, widthPx: 1280.0, heightPx: 480.0,
            cornerRadiusPx: 18.0, gradientMode: 1.0,
            primaryColor: [0.042, 0.038, 0.046, 1.0], secondaryColor: [0.014, 0.013, 0.016, 1.0],
        });
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 460.0, centerY: 48.0, widthPx: 580.0, heightPx: 380.0,
            cornerRadiusPx: 190.0, gradientMode: 3.0,
            primaryColor: [0.18, 0.14, 0.09, 0.38], secondaryColor: [0.02, 0.02, 0.02, 0.0],
        });

        // 2. Recessed Watch-Case Bezel Shadow
        GaugeComponents.appendCircularArc(buf, {
            centerX: dialCx, centerY: dialCy, innerRadiusPx: outerR + 1.0, outerRadiusPx: outerR + 5.5,
            startAngleRad: 156.0 * kDegToRad, sweepAngleRad: 228.0 * kDegToRad,
            startColor: [0.09, 0.09, 0.11, 0.78], endColor: [0.07, 0.07, 0.09, 0.78],
        });

        // 3. Full 256-deg Unlit Midnight-Sapphire Embossed Mandala Guilloche + Golden Diamond Pips
        GaugeComponents.appendCircularArc(buf, {
            centerX: dialCx, centerY: dialCy, innerRadiusPx: innerR, outerRadiusPx: outerR,
            startAngleRad: startRad, sweepAngleRad: fullSweep, filigreeMode: 1.0,
            startColor: [0.14, 0.17, 0.25, 0.98], endColor: [0.20, 0.24, 0.35, 0.98],
        });

        // 4. Illuminated 18k Champagne-Gold Mandala Guilloche Swept up to Active Needle
        const speedSweep01 = sSpd / 240.0;
        const rpmIdleSweep = (sSpd < 4.0) ? ((sRpm - 750.0) / 7200.0) : 0.0;
        const activeFrac   = Math.max(0.015, Math.min(1.0, Math.max(speedSweep01, rpmIdleSweep)));
        const activeSweep  = fullSweep * activeFrac;
        const needleRad    = startRad + activeSweep;

        GaugeComponents.appendCircularArc(buf, {
            centerX: dialCx, centerY: dialCy, innerRadiusPx: innerR, outerRadiusPx: outerR,
            startAngleRad: startRad, sweepAngleRad: activeSweep, filigreeMode: 2.0,
            startColor: [0.66, 0.52, 0.35, 1.0], endColor: [1.00, 0.90, 0.74, 1.0],
        });

        // 5. Outer Champagne-to-Diamond-White Rim Arc
        GaugeComponents.appendCircularArc(buf, {
            centerX: dialCx, centerY: dialCy, innerRadiusPx: outerR + 1.5, outerRadiusPx: outerR + 4.5,
            startAngleRad: startRad + 10.0 * kDegToRad, sweepAngleRad: Math.max(0.02, activeSweep - 10.0 * kDegToRad),
            haloRadiusPx: 5.5,
            startColor: [0.52, 0.41, 0.27, 0.45], endColor: [1.00, 0.99, 0.96, 1.0],
        });

        // 6. Central Velvet-Black Pool + Slender Inward-Piercing Diamond-White Needle
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: dialCx, centerY: dialCy, widthPx: innerR * 2.0 + 2.0, heightPx: innerR * 2.0 + 2.0,
            cornerRadiusPx: innerR + 1.0, gradientMode: 3.0,
            primaryColor: [0.035, 0.030, 0.032, 1.0], secondaryColor: [0.012, 0.010, 0.014, 1.0],
        });
        appendStraightBar(
            buf,
            dialCx + Math.cos(needleRad) * (innerR - 16.0),
            dialCy + Math.sin(needleRad) * (innerR - 16.0),
            dialCx + Math.cos(needleRad) * (outerR + 4.2),
            dialCy + Math.sin(needleRad) * (outerR + 4.2),
            3.2, [1.00, 0.99, 0.96, 1.0], 1.2, 7.0);

        // 7. Ultra-Slender Hairline Champagne-Ivory Speed Numerals & Muted Bronze km/h
        const spdStr = String(Math.max(0, Math.round(sSpd)));
        GaugeComponents.appendText(
            buf, typeface, spdStr, dialCx, dialCy - 18.0, 88.0,
            [0.94, 0.88, 0.78, 0.98], "center", 7.5, -0.175, 0.08, [0.88, 0.72, 0.48, 0.35], 0.93);
        GaugeComponents.appendText(
            buf, typeface, "km/h", dialCx, dialCy + 52.0, 16.5,
            [0.52, 0.44, 0.34, 0.92], "center", 2.8, -0.075, 0.0, [0, 0, 0, 0], 0.96);
    }

    //--------------------------------------------------------------------------------------------------------------------
    //         THEME 6: COBALT DUAL-DIAL SHOWCASE (ELECTRIC BLUE RADAR FANS + CENTER GT WIREFRAME SILHOUETTE)
    //--------------------------------------------------------------------------------------------------------------------
    encodeCobaltDualDialShowcase(buf, typeface, reading, sRpm, sSpd)
    {
        const leftCx    = 258.0;
        const rightCx   = 1022.0;
        const dialCy    = 246.0;
        const startRad  = 140.0 * kDegToRad;
        const fullSweep = 260.0 * kDegToRad;
        const cobaltNeon   = [0.08, 0.52, 1.00, 1.0];
        const cyanElectric = [0.16, 0.88, 1.00, 1.0];
        const crimsonNeon  = [0.90, 0.15, 0.30, 1.0];

        // 1. Dark Chamfered Cockpit Binnacle + Deep Midnight-Cobalt Interior
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 640.0, centerY: 240.0, widthPx: 1280.0, heightPx: 480.0,
            cornerRadiusPx: 16.0, primaryColor: [0.024, 0.034, 0.050, 1.0], secondaryColor: [0.024, 0.034, 0.050, 1.0],
        });
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 640.0, centerY: 240.0, widthPx: 1256.0, heightPx: 460.0,
            cornerRadiusPx: 68.0, borderThicknessPx: 2.0, chamferCorners: true, gradientMode: 1.0,
            primaryColor: [0.042, 0.068, 0.102, 0.98], secondaryColor: [0.11, 0.17, 0.25, 0.90],
        });

        // 2. Top Status Strip: Emerald Turn Arrows + Date / Time / Ambient Temperature
        const turnLit  = [0.14, 0.92, 0.52, 1.0];
        const turnIdle = [0.16, 0.30, 0.30, 0.78];
        const leftOn   = (reading.leftSignalActive !== undefined) ? reading.leftSignalActive || true : true;
        const rightOn  = Boolean(reading.rightSignalActive);

        appendStraightBar(buf, 424.0, 28.0, 437.0, 28.0, 6.0, leftOn ? turnLit : turnIdle, 1.0);
        GaugeComponents.appendChevronSignal(buf, 421.0, 28.0, 7.5, 2.4, 4.8, Math.PI, leftOn ? 5.0 : 0.0, leftOn ? turnLit : turnIdle);

        appendStraightBar(buf, 843.0, 28.0, 856.0, 28.0, 2.0, rightOn ? turnLit : turnIdle, 0.8);
        GaugeComponents.appendChevronSignal(buf, 859.0, 28.0, 7.5, 1.8, 4.8, 0.0, rightOn ? 5.0 : 0.0, rightOn ? turnLit : turnIdle);

        GaugeComponents.appendText(
            buf, typeface, "2018.01.31    12:36       16^C",
            640.0, 28.0, 13.0, [0.58, 0.68, 0.78, 0.94], "center", 0.9, -0.008, 0.0, [0, 0, 0, 0], 0.92);
        GaugeComponents.appendQuadraticBezier(buf, 696.0, 31.0, 703.0, 21.0, 711.0, 31.0, 1.1, [0.58, 0.68, 0.78, 0.9], [0.58, 0.68, 0.78, 0.9]);
        appendStraightBar(buf, 696.0, 31.5, 711.0, 31.5, 1.4, [0.58, 0.68, 0.78, 0.9], 0.5);

        const encodeCobaltDialShell = (cx, activeFrac01, redlineTail) => {
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: cx, centerY: dialCy, widthPx: 354.0, heightPx: 354.0,
                cornerRadiusPx: 177.0, borderThicknessPx: 4.0, gradientMode: 3.0,
                primaryColor: [0.055, 0.088, 0.132, 0.98], secondaryColor: [0.12, 0.17, 0.24, 0.92],
            });

            if (activeFrac01 > 0.008)
            {
                GaugeComponents.appendCircularArc(buf, {
                    centerX: cx, centerY: dialCy, innerRadiusPx: 74.0, outerRadiusPx: 162.0,
                    startAngleRad: startRad, sweepAngleRad: fullSweep * activeFrac01,
                    startColor: [0.04, 0.28, 0.78, 0.34],
                    endColor: (redlineTail && activeFrac01 > 0.78) ? [0.92, 0.20, 0.36, 0.68] : [0.14, 0.84, 1.00, 0.68],
                });
            }

            GaugeComponents.appendCircularArc(buf, {
                centerX: cx, centerY: dialCy, innerRadiusPx: 162.0, outerRadiusPx: 167.5,
                startAngleRad: startRad, sweepAngleRad: redlineTail ? (fullSweep * 0.73) : fullSweep,
                haloRadiusPx: 14.0, startColor: cobaltNeon, endColor: [0.14, 0.66, 1.00, 1.0],
            });
            if (redlineTail)
            {
                GaugeComponents.appendCircularArc(buf, {
                    centerX: cx, centerY: dialCy, innerRadiusPx: 162.0, outerRadiusPx: 167.5,
                    startAngleRad: startRad + fullSweep * 0.73, sweepAngleRad: fullSweep * 0.27,
                    haloRadiusPx: 14.0, startColor: [0.62, 0.22, 0.58, 1.0], endColor: crimsonNeon,
                });
            }

            if (activeFrac01 > 0.008)
            {
                GaugeComponents.appendCircularArc(buf, {
                    centerX: cx, centerY: dialCy, innerRadiusPx: 175.0, outerRadiusPx: 177.8,
                    startAngleRad: startRad, sweepAngleRad: fullSweep * activeFrac01,
                    haloRadiusPx: 3.5, startColor: [0.88, 0.96, 1.00, 0.92], endColor: [1.00, 1.00, 1.00, 1.0],
                });
            }

            const tickBlue = [0.16, 0.58, 1.00, 0.95];
            GaugeComponents.appendPolarTickRing(buf, {
                centerX: cx, centerY: dialCy, majorInnerRadiusPx: 148.0, outerRadiusPx: 160.5,
                startAngleRad: startRad, sweepAngleRad: fullSweep,
                totalTickCount: 46, majorTickStride: 5, tickHalfWidthPx: 1.45,
                redlineStartFrac: redlineTail ? 0.74 : 0.995,
                normalTickColor: tickBlue, redlineTickColor: redlineTail ? crimsonNeon : tickBlue,
            });

            const needleAng = startRad + fullSweep * activeFrac01;
            appendStraightBar(
                buf,
                cx + Math.cos(needleAng) * 73.0, dialCy + Math.sin(needleAng) * 73.0,
                cx + Math.cos(needleAng) * 176.5, dialCy + Math.sin(needleAng) * 176.5,
                2.8, [0.95, 0.99, 1.00, 1.0], 1.0, 6.5);

            GaugeComponents.appendRoundedPanel(buf, {
                centerX: cx, centerY: dialCy, widthPx: 148.0, heightPx: 148.0,
                cornerRadiusPx: 74.0, borderThicknessPx: 6.0,
                primaryColor: [0.038, 0.062, 0.095, 1.0], secondaryColor: [0.068, 0.105, 0.155, 0.96],
            });
        };

        // 3. Left Speedometer (0 .. 180 Km/h)
        const speedFrac = Math.max(0.0, Math.min(1.0, sSpd / 180.0));
        encodeCobaltDialShell(leftCx, speedFrac, false);

        for (let idx = 0; idx <= 9; idx++)
        {
            const speedMark = idx * 20;
            const ang       = startRad + fullSweep * (idx / 9.0);
            const lit       = speedMark <= sSpd + 1.5;
            GaugeComponents.appendText(
                buf, typeface, String(speedMark),
                leftCx + Math.cos(ang) * 126.0, dialCy + Math.sin(ang) * 126.0, 15.5,
                lit ? [0.96, 0.99, 1.0, 1.0] : [0.27, 0.34, 0.43, 0.90],
                "center", 0.4, lit ? 0.02 : 0.0, 0.0, [0, 0, 0, 0], 0.88);
        }

        GaugeComponents.appendText(
            buf, typeface, String(Math.max(0, Math.round(sSpd))), leftCx, dialCy - 10.0, 38.0,
            [0.99, 1.0, 1.0, 1.0], "center", 1.0, 0.035, 0.0, [0, 0, 0, 0], 0.90);
        GaugeComponents.appendText(
            buf, typeface, "Km/h", leftCx, dialCy + 23.0, 14.5,
            [0.82, 0.90, 0.97, 0.94], "center", 0.8, 0.0, 0.0, [0, 0, 0, 0], 0.90);

        const odoKm = Math.max(0, Math.round(reading.odometerKm || 15874));
        GaugeComponents.appendText(
            buf, typeface, `${odoKm} Km`, leftCx, dialCy + 137.0, 13.5,
            cyanElectric, "center", 0.6, 0.01, 0.0, [0, 0, 0, 0], 0.88);
        appendStraightBar(buf, leftCx - 48.0, dialCy + 153.0, leftCx + 48.0, dialCy + 153.0, 1.6, [0.12, 0.68, 0.96, 0.82], 0.6, 4.0);

        const fuelRatio = Math.max(0.0, Math.min(1.0, reading.fuelLevel01));
        for (let seg = 0; seg < 4; seg++)
        {
            const a0  = (126.0 + seg * 8.2) * kDegToRad;
            const lit = (fuelRatio * 4.0 > seg + 0.15);
            const col = lit ? [0.24, 0.86, 0.74, 0.98] : [0.12, 0.20, 0.26, 0.85];
            GaugeComponents.appendCircularArc(buf, {
                centerX: leftCx, centerY: dialCy, innerRadiusPx: 189.0, outerRadiusPx: 196.0,
                startAngleRad: a0, sweepAngleRad: 6.4 * kDegToRad, haloRadiusPx: lit ? 4.0 : 0.0,
                startColor: col, endColor: col,
            });
        }
        appendFuelDispenserIcon(buf, 198.0, 438.0, 0.72, [0.22, 0.78, 0.92, 0.95], [0.04, 0.07, 0.10, 1.0], false);

        // 4. Right Tachometer (0 .. 9 x 1000rmp)
        const rpmThousands = Math.max(0.0, Math.min(9.0, sRpm / 1000.0));
        encodeCobaltDialShell(rightCx, rpmThousands / 9.0, true);

        for (let idx = 0; idx <= 9; idx++)
        {
            const ang = startRad + fullSweep * (idx / 9.0);
            const red = idx >= 7;
            const lit = idx <= rpmThousands + 0.08;
            const col = red ? crimsonNeon : (lit ? [0.96, 0.99, 1.0, 1.0] : [0.27, 0.34, 0.43, 0.90]);
            GaugeComponents.appendText(
                buf, typeface, String(idx),
                rightCx + Math.cos(ang) * 126.0, dialCy + Math.sin(ang) * 126.0, 16.0,
                col, "center", 0.0, (lit || red) ? 0.02 : 0.0, 0.0, [0, 0, 0, 0], 0.90);
        }

        GaugeComponents.appendText(
            buf, typeface, rpmThousands.toFixed(1), rightCx, dialCy - 10.0, 38.0,
            [0.99, 1.0, 1.0, 1.0], "center", 1.0, 0.035, 0.0, [0, 0, 0, 0], 0.90);
        GaugeComponents.appendText(
            buf, typeface, "x 1000rmp", rightCx, dialCy + 23.0, 13.5,
            [0.82, 0.90, 0.97, 0.94], "center", 0.6, 0.0, 0.0, [0, 0, 0, 0], 0.88);

        const prndLabels = ["P", "R", "N", "D"];
        const activePrnd = (reading.activeGear < 0) ? 1 : (reading.activeGear === 0 ? 2 : 3);
        for (let slot = 0; slot < 4; slot++)
        {
            const slotCenterDeg = 115.5 - slot * 17.0;
            const slotStartRad  = (slotCenterDeg - 7.0) * kDegToRad;
            const slotMidRad    = slotCenterDeg * kDegToRad;
            const selected      = (slot === activePrnd);
            const col           = selected ? cyanElectric : [0.14, 0.22, 0.30, 0.88];
            GaugeComponents.appendCircularArc(buf, {
                centerX: rightCx, centerY: dialCy, innerRadiusPx: 148.0, outerRadiusPx: 155.5,
                startAngleRad: slotStartRad, sweepAngleRad: 14.0 * kDegToRad, haloRadiusPx: selected ? 5.0 : 0.0,
                startColor: col, endColor: col,
            });
            GaugeComponents.appendText(
                buf, typeface, prndLabels[slot],
                rightCx + Math.cos(slotMidRad) * 133.0, dialCy + Math.sin(slotMidRad) * 133.0, 12.5,
                selected ? cyanElectric : [0.28, 0.36, 0.46, 0.88],
                "center", 0.0, selected ? 0.025 : 0.0, 0.0, [0, 0, 0, 0], 0.88);
        }

        const coolantFrac = Math.max(0.0, Math.min(1.0, ((reading.coolantCelsius || 90.0) - 40.0) / 80.0));
        for (let seg = 0; seg < 4; seg++)
        {
            const a0  = (54.0 - (seg + 1) * 8.2) * kDegToRad;
            const lit = (coolantFrac * 4.0 > seg + 0.15);
            const col = lit ? [0.22, 0.82, 0.66, 0.98] : [0.12, 0.20, 0.26, 0.85];
            GaugeComponents.appendCircularArc(buf, {
                centerX: rightCx, centerY: dialCy, innerRadiusPx: 189.0, outerRadiusPx: 196.0,
                startAngleRad: a0, sweepAngleRad: 6.4 * kDegToRad, haloRadiusPx: lit ? 4.0 : 0.0,
                startColor: col, endColor: col,
            });
        }
        appendCoolantThermometerIcon(buf, 1082.0, 438.0, 0.72, [0.22, 0.78, 0.92, 0.95]);

        // 5. Center Showcase: Perspective Lane Rays + Cyan-Hologram Front GT Coupe + Blazing Xenon Flares
        const carCx       = 640.0;
        const carCy       = 250.0;
        const holoCyan    = [0.22, 0.76, 0.98, 0.92];
        const holoSoft    = [0.12, 0.44, 0.72, 0.68];
        const roadLineCol = [0.08, 0.26, 0.46, 0.55];

        appendStraightBar(buf, carCx - 146.0, 384.0, carCx - 66.0, 268.0, 2.0, roadLineCol, 0.8);
        appendStraightBar(buf, carCx + 146.0, 384.0, carCx + 66.0, 268.0, 2.0, roadLineCol, 0.8);
        GaugeComponents.appendQuadraticBezier(buf, 444.0, 418.0, 640.0, 392.0, 836.0, 418.0, 1.2, [0.08, 0.34, 0.58, 0.25], [0.16, 0.62, 0.92, 0.55]);

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: carCx, centerY: carCy + 42.0, widthPx: 196.0, heightPx: 22.0,
            cornerRadiusPx: 11.0, gradientMode: 3.0,
            primaryColor: [0.02, 0.04, 0.07, 0.90], secondaryColor: [0.04, 0.10, 0.18, 0.0],
        });
        for (const side of [-1.0, 1.0])
        {
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: carCx + side * 74.0, centerY: carCy + 28.0, widthPx: 22.0, heightPx: 30.0,
                cornerRadiusPx: 5.0, borderThicknessPx: 1.4,
                primaryColor: [0.04, 0.07, 0.11, 0.96], secondaryColor: holoSoft,
            });
        }

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: carCx, centerY: carCy + 14.0, widthPx: 172.0, heightPx: 46.0,
            cornerRadiusPx: 14.0, borderThicknessPx: 1.8, gradientMode: 1.0,
            primaryColor: [0.07, 0.16, 0.28, 0.94], secondaryColor: holoCyan,
        });

        GaugeComponents.appendQuadraticBezier(buf, carCx - 64.0, carCy - 8.0, carCx, carCy - 46.0, carCx + 64.0, carCy - 8.0, 1.6, holoCyan, holoCyan);
        GaugeComponents.appendQuadraticBezier(buf, carCx - 54.0, carCy - 8.0, carCx, carCy - 36.0, carCx + 54.0, carCy - 8.0, 1.1, holoSoft, holoSoft);
        GaugeComponents.appendQuadraticBezier(buf, carCx - 86.0, carCy + 8.0, carCx - 74.0, carCy - 11.0, carCx - 44.0, carCy - 6.0, 1.4, holoCyan, holoSoft);
        GaugeComponents.appendQuadraticBezier(buf, carCx + 44.0, carCy - 6.0, carCx + 74.0, carCy - 11.0, carCx + 86.0, carCy + 8.0, 1.4, holoSoft, holoCyan);
        appendStraightBar(buf, carCx - 48.0, carCy - 7.0, carCx - 30.0, carCy + 5.0, 1.2, holoSoft, 0.5);
        appendStraightBar(buf, carCx + 48.0, carCy - 7.0, carCx + 30.0, carCy + 5.0, 1.2, holoSoft, 0.5);
        appendStraightBar(buf, carCx - 74.0, carCy - 6.0, carCx + 74.0, carCy - 6.0, 1.4, holoCyan, 0.6);

        appendStraightBar(buf, carCx - 80.0, carCy - 13.0, carCx - 64.0, carCy - 10.0, 4.0, holoCyan, 2.0);
        appendStraightBar(buf, carCx + 64.0, carCy - 10.0, carCx + 80.0, carCy - 13.0, 4.0, holoCyan, 2.0);

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: carCx, centerY: carCy + 19.0, widthPx: 68.0, heightPx: 25.0,
            cornerRadiusPx: 6.0, borderThicknessPx: 1.6, chamferCorners: true,
            primaryColor: [0.03, 0.07, 0.12, 0.96], secondaryColor: holoCyan,
        });
        for (let slat = -1; slat <= 1; slat++)
        {
            const sy = carCy + 19.0 + slat * 6.0;
            appendStraightBar(buf, carCx - 28.0, sy, carCx + 28.0, sy, 1.1, holoSoft, 0.4);
        }
        for (const side of [-1.0, 1.0])
        {
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: carCx + side * 60.0, centerY: carCy + 24.0, widthPx: 32.0, heightPx: 13.0,
                cornerRadiusPx: 4.0, borderThicknessPx: 1.2, chamferCorners: true,
                primaryColor: [0.03, 0.06, 0.10, 0.92], secondaryColor: holoSoft,
            });
        }
        appendStraightBar(buf, carCx - 78.0, carCy + 36.0, carCx + 78.0, carCy + 36.0, 1.8, holoCyan, 0.8);

        for (const side of [-1.0, 1.0])
        {
            const hx = carCx + side * 58.0;
            const hy = carCy + 8.0;
            appendStraightBar(buf, hx - side * 14.0, hy - 3.5, hx + side * 16.0, hy - 6.0, 1.8, cyanElectric, 0.8, 4.0);
            appendStraightBar(buf, hx - 28.0, hy, hx + 28.0, hy, 2.2, [0.24, 0.88, 1.0, 0.85], 1.0, 10.0);
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: hx, centerY: hy, widthPx: 20.0, heightPx: 9.0,
                cornerRadiusPx: 4.5, haloRadiusPx: 16.0,
                primaryColor: [0.96, 0.99, 1.00, 1.0], secondaryColor: cyanElectric,
            });
        }

        const clusterLamps = [
            { kind:  0, sub: 2.0, col: [0.98, 0.24, 0.20, 0.92], glow: 0.62, txt: "" },
            { kind:  3, sub: 0.0, col: [0.98, 0.24, 0.20, 0.88], glow: 0.52, txt: "" },
            { kind:  5, sub: 0.0, col: [1.00, 0.64, 0.12, 0.92], glow: 0.58, txt: "" },
            { kind:  6, sub: 0.0, col: [0.98, 0.24, 0.20, 0.96], glow: 0.85, txt: "" },
            { kind:  0, sub: 0.0, col: [1.00, 0.64, 0.12, 0.96], glow: 0.85, txt: "ABS" },
            { kind: 11, sub: 1.0, col: [1.00, 0.64, 0.12, 0.90], glow: 0.58, txt: "" },
            { kind: 22, sub: 0.0, col: [0.18, 0.88, 0.34, 0.96], glow: 0.78, txt: "" },
            { kind: 14, sub: 0.0, col: [0.20, 0.62, 1.00, 0.96], glow: 0.78, txt: "" },
        ];
        for (let tIdx = 0; tIdx < clusterLamps.length; tIdx++)
        {
            const L  = clusterLamps[tIdx];
            const tx = 416.0 + tIdx * 64.0;
            GaugeComponents.appendComplicationGlyph(buf, 28, tx, 444.0, 32.0, 32.0, L.col, L.col, 0.0, L.glow, L.kind, L.sub);
            if (L.txt)
            {
                GaugeComponents.appendText(buf, typeface, L.txt, tx, 444.5, 6.2, L.col, "center", 0.4);
            }
        }
    }
}
